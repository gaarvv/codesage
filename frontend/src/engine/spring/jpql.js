// Reads what stands in @Query: the language of JPA, which looks like SQL but speaks
// of classes and fields. Knows UPDATE, DELETE, and SELECT of whole objects or their number.
import { JavaError } from '../java/parser.js'
import { Dbl, didYouMean, num } from '../java/values.js'

const TOKEN = /\s*(?:('(?:[^']|'')*')|(\d+(?:\.\d+)?)|([:?]\w+)|([A-Za-z_][\w]*(?:\.[A-Za-z_]\w*)*)|(<>|!=|<=|>=|[=<>+\-*/(),]))/y
const WORDS = new Set('select from update delete set where and or not is null between in order by asc desc as count true false'.split(' '))

function cut(text, line) {
  const out = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(text)
    if (!m) throw new JavaError(`This query can’t be read from “${text.slice(at).trim().slice(0, 20)}” on`, line)
    const [, quoted, number, param, name, sign] = m
    if (quoted) out.push({ is: 'value', value: quoted.slice(1, -1).replaceAll("''", "'"), text: quoted })
    else if (number) out.push({ is: 'value', value: number.includes('.') ? new Dbl(Number(number)) : Number(number), text: number })
    else if (param) out.push({ is: 'param', name: param.slice(1), text: param })
    else if (name && WORDS.has(name.toLowerCase())) out.push({ is: name.toLowerCase(), text: name })
    else if (name) out.push({ is: 'name', text: name })
    else out.push({ is: sign, text: sign })
  }
  return out
}

/**
 * @param text what stands in @Query
 * @param method the method below it, whose parameters it may use
 * @param db what a query needs to know: entity(name), path(cls, name), fieldsOf(cls), and rt
 * @returns { kind: 'select' | 'count' | 'update' | 'delete', cls, rows(all, args), change(row, args) }
 */
export function readQuery(text, method, line, { rt, entity, path, fieldsOf }) {
  const tokens = cut(text, line)
  let i = 0
  const wrong = (message, hint = null) => { throw new JavaError(`${message} in the query of ${method.name}`, line, hint) }
  const next = () => tokens[i]?.is
  const took = is => (next() === is ? tokens[i++] : null)
  const need = (is, what = is.toUpperCase()) => took(is) ?? wrong(`Expected ${what}, but found ${tokens[i] ? `“${tokens[i].text}”` : 'the end'}`)

  let cls
  let alias
  const from = () => {
    const name = need('name', 'the name of an entity').text
    cls = entity(name) ?? wrong(`There’s no entity called ${name}`, 'A query speaks of classes, not of tables. Write the name of your @Entity class, with its capital letter.')
    took('as')
    alias = took('name')?.text ?? null
  }
  const fieldAt = ({ text: said }) => {
    const [first, ...rest] = said.split('.')
    if (first === alias && !rest.length) return { name: null, get: row => row }
    const name = first === alias ? rest.join('.') : said // The short name may be left out.
    const found = path(cls, name) ?? wrong(`${cls.name} has no ${name}`, `${didYouMean(name.split('.')[0], fieldsOf(cls)) ?? ''} It has: ${fieldsOf(cls).join(', ')}.`.trim())
    return { name, get: found.get }
  }

  // ---- Values: each becomes a function of a row and the arguments ----
  const names = method.params.map(p => p.annotations?.find(a => a.name === 'Param')?.args.value?.value ?? p.name)
  const used = new Set()
  function single() {
    if (took('(')) { const inner = sum(); need(')'); return inner }
    if (took('-')) { const inner = single(); return (row, args) => { const v = inner(row, args); return v === null ? null : rt.arithmetic('-', 0, v, line) } }
    const value = took('value')
    if (value) return () => value.value
    if (took('null')) return () => null
    if (took('true')) return () => true
    if (took('false')) return () => false
    const param = took('param')
    if (param) {
      const at = /^\d+$/.test(param.name) ? Number(param.name) - 1 : names.indexOf(param.name)
      if (at < 0 || at >= names.length) wrong(`${param.text} is none of the parameters`, `${method.name} has: ${names.join(', ') || 'none'}.`)
      used.add(at)
      return (_, args) => args[at]
    }
    const name = took('name')
    if (!name) wrong(`Expected a value, but found ${tokens[i] ? `“${tokens[i].text}”` : 'the end'}`)
    if (tokens[i]?.is === '(') wrong(`${name.text}() isn’t one of the functions that CodeSage knows`)
    return fieldAt(name).get
  }
  const chain = (inner, signs) => () => {
    let left = inner()
    for (let sign = signs.find(took); sign; sign = signs.find(took)) {
      const [a, b, op] = [left, inner(), sign]
      left = (row, args) => { const [x, y] = [a(row, args), b(row, args)]; return x === null || y === null ? null : rt.arithmetic(op, x, y, line) }
    }
    return left
  }
  const sum = chain(chain(single, ['*', '/']), ['+', '-'])

  // ---- Conditions. As in SQL, a comparison with null is neither true nor false. ----
  const TESTS = { '=': n => n === 0, '<>': n => n !== 0, '!=': n => n !== 0, '<': n => n < 0, '<=': n => n <= 0, '>': n => n > 0, '>=': n => n >= 0 }
  const compared = (x, y) => (x === null || y === null ? null : typeof x === 'object' && !(x instanceof Dbl) && !x.compareTo ? (rt.equals(x, y) ? 0 : rt.compare(x, y) || 1) : typeof x === 'number' || x instanceof Dbl ? num(x) - num(y) : rt.equals(x, y) ? 0 : rt.compare(x, y))
  const not = v => (v === null ? null : !v)
  function condition() {
    if (took('not')) { const inner = condition(); return (row, args) => not(inner(row, args)) }
    if (next() === '(') { // brackets around a condition, or around a sum
      const start = i
      try { i++; const inner = either(); need(')'); if (!['=', '<>', '!=', '<', '<=', '>', '>=', '+', '-', '*', '/', 'is', 'in', 'between'].includes(next())) return inner } catch (e) { if (!(e instanceof JavaError)) throw e }
      i = start
    }
    const left = sum()
    if (took('is')) { const off = took('not'); need('null'); return (row, args) => (left(row, args) === null) !== Boolean(off) }
    const off = took('not')
    if (took('between')) { const a = sum(); need('and'); const b = sum(); return (row, args) => { const [v, x, y] = [left, a, b].map(f => f(row, args)); const [n, m] = [compared(v, x), compared(v, y)]; return n === null || m === null ? null : (n >= 0 && m <= 0) !== Boolean(off) } }
    if (took('in')) {
      const open = took('(')
      const list = [sum()]
      while (open && took(',')) list.push(sum())
      if (open) need(')')
      return (row, args) => { const v = left(row, args); if (v === null) return null; const all = list.flatMap(f => { const x = f(row, args); return x?.items ? rt.library.itemsOf(x) : [x] }); return all.some(x => rt.equals(x, v)) !== Boolean(off) }
    }
    const sign = Object.keys(TESTS).find(s => next() === s) ?? wrong(`Expected a comparison, but found ${tokens[i] ? `“${tokens[i].text}”` : 'the end'}`, 'CodeSage knows =, <>, <, <=, >, >=, IS NULL, IN and BETWEEN here.')
    i++
    const right = sum()
    return (row, args) => { const n = compared(left(row, args), right(row, args)); return n === null ? null : TESTS[sign](n) }
  }
  function both() { let left = condition(); while (took('and')) { const [a, b] = [left, condition()]; left = (r, x) => { const [p, q] = [a(r, x), b(r, x)]; return p === false || q === false ? false : p === null || q === null ? null : true } } return left }
  function either() { let left = both(); while (took('or')) { const [a, b] = [left, both()]; left = (r, x) => { const [p, q] = [a(r, x), b(r, x)]; return p === true || q === true ? true : p === null || q === null ? null : false } } return left }
  const where = () => (took('where') ? either() : () => true)

  // ---- The four kinds ----
  const done = query => {
    if (i < tokens.length) wrong(`“${tokens[i].text}” comes unexpectedly`)
    const extra = method.params.findIndex((p, at) => !used.has(at) && !['Pageable', 'PageRequest', 'Sort'].includes(p.type.name))
    if (extra >= 0) wrong(`The parameter ${names[extra]} isn’t used`, `Write :${names[extra]} where its value belongs.`)
    return { cls, ...query }
  }
  if (took('update')) {
    from()
    need('set')
    const changes = []
    do {
      const { name } = fieldAt(need('name', 'a field to change'))
      need('=')
      changes.push([name, sum()])
    } while (took(','))
    const test = where()
    return done({ kind: 'update', rows: (all, args) => all.filter(r => test(r, args) === true), change: (row, args) => Object.fromEntries(changes.map(([name, value]) => [name, value(row, args)])) })
  }
  if (took('delete')) {
    took('from')
    from()
    const test = where()
    return done({ kind: 'delete', rows: (all, args) => all.filter(r => test(r, args) === true) })
  }
  const chosen = took('select') // FROM Book is short for SELECT b FROM Book b
  if (!chosen && next() !== 'from') wrong('A query starts with SELECT, UPDATE or DELETE')
  const count = chosen && took('count')
  if (count) need('(')
  const what = chosen && need('name', 'the short name of the entity')
  if (count) need(')')
  need('from')
  from()
  if (chosen && !alias) wrong(`${cls.name} needs a short name`, `Write FROM ${cls.name} ${what.text}.`)
  if (chosen && what.text !== alias) wrong(`CodeSage can only select whole objects here`, `Write SELECT ${count ? `COUNT(${alias})` : alias} FROM ${cls.name} ${alias}.`)
  const test = where()
  const orders = []
  if (took('order')) { need('by'); do { const { get } = fieldAt(need('name', 'a field to sort by')); orders.push([get, took('desc') ? -1 : (took('asc'), 1)]) } while (took(',')) }
  return done({ kind: count ? 'count' : 'select', rows: (all, args) => { const rows = all.filter(r => test(r, args) === true); return orders.length ? rows.sort((a, b) => orders.reduce((n, [get, way]) => n || way * rt.compare(get(a), get(b)), 0)) : rows } })
}

