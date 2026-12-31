// Reads what stands in @Query: the language of JPA, which looks like SQL but speaks of classes
// and fields. Each part becomes two things: a function that works it out, and its text in SQL.
import { JavaError } from '../java/parser.js'
import { Dbl, didYouMean, JObj, num } from '../java/values.js'

const TOKEN = /\s*(?:('(?:[^']|'')*')|(\d+(?:\.\d+)?)|([:?]\w+)|([A-Za-z_][\w]*(?:\.[A-Za-z_]\w*)*)|(<>|!=|<=|>=|\|\||[=<>+\-*/(),]))/y
const WORDS = new Set('select distinct new from join left inner outer fetch update delete set where and or not is null between in like exists order group by having asc desc as count sum min max avg true false'.split(' '))
const NUMBERS = ['count', 'sum', 'min', 'max', 'avg'] // They tell something about many rows.
const GROUP = Symbol('the rows of a group')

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
 * @param db what a query needs to know: entity(name), describe(cls), path(cls, name), same(a, b), all(cls), and rt
 * @returns { kind, cls, joins, rows(all, args), … }. A row is { t: trip, b: booking }, by the short names.
 */
export function readQuery(text, method, line, { rt, entity, describe, path, same, all }) {
  const tokens = cut(text, line)
  let i = 0
  const wrong = (message, hint = null) => { throw new JavaError(`${message} in the query of ${method.name}`, line, hint) }
  const next = () => tokens[i]?.is
  const took = is => (next() === is ? tokens[i++] : null)
  const found = () => (tokens[i] ? `“${tokens[i].text}”` : 'the end')
  const need = (is, what = is.toUpperCase()) => took(is) ?? wrong(`Expected ${what}, but found ${found()}`)

  let cls
  let alias
  const names = {} // short name → class
  const joins = []
  const through = []
  const within = [] // the entities that a question inside the question asks for
  const fieldsOf = c => describe(c).names
  const from = () => {
    const name = need('name', 'the name of an entity').text
    cls = entity(name) ?? wrong(`There’s no entity called ${name}`, 'A query speaks of classes, not of tables. Write the name of your @Entity class, with its capital letter.')
    took('as')
    alias = took('name')?.text ?? ''
    names[alias] = cls
  }
  const joined = () => {
    while (['join', 'left', 'inner'].includes(next())) {
      const left = took('left')
      if (left) took('outer'); else took('inner')
      need('join')
      const fetch = Boolean(took('fetch'))
      const [start, ...rest] = need('name', 'what to join').text.split('.')
      if (!(start in names) || rest.length !== 1) wrong(`${[start, ...rest].join('.')} can’t be joined`, `Start with the short name: ${alias || 't'}.${fieldsOf(cls).at(-1)}.`)
      const field = describe(names[start]).byName.get(rest[0]) ?? wrong(`${names[start].name} has no ${rest[0]}`, `${didYouMean(rest[0], fieldsOf(names[start])) ?? ''} It has: ${fieldsOf(names[start]).join(', ')}.`.trim())
      if (field.kind === 'value') wrong(`${rest[0]} is no link to another entity, so it can’t be joined`)
      took('as')
      const as = took('name')?.text ?? `${start}.${rest[0]}`
      names[as] = field.to
      joins.push({ from: start, field, as, left: Boolean(left), fetch })
    }
  }
  /** Where a field stands: the row, the way from there, and its text in SQL. */
  const fieldAt = ({ text: said }) => {
    const [first, ...rest] = said.split('.')
    const start = first in names ? first : alias
    const steps = first in names ? rest : [first, ...rest] // The short name may be left out.
    const home = names[start]
    if (!steps.length) return { name: null, whole: start, get: row => row[start], sql: ({ at, nodes }) => at([], nodes[start]) }
    const way = path(home, steps.join('.')) ?? wrong(`${home.name} has no ${steps.join('.')}`, `${didYouMean(steps[0], fieldsOf(home)) ?? ''} It has: ${fieldsOf(home).join(', ')}.`.trim())
    // Whoever goes on from a link joins its table, and rows without the link drop out.
    for (let [n, from] = [0, home]; n < way.steps.length - 1; n++) {
      const link = describe(from).byName.get(way.steps[n])
      if (n === way.steps.length - 2 && way.steps[n + 1] === describe(link.to).id.name) break
      const upTo = way.steps.slice(0, n + 1)
      through.push(row => row[start] !== null && upTo.reduce((at, step) => at?.f[step] ?? null, row[start]) !== null)
      from = link.to
    }
    return { name: steps.join('.'), type: way.type, field: way.field, get: row => (row[start] === null ? null : way.get(row[start])), sql: ({ at, nodes }) => at(way.steps, nodes[start], 'join') }
  }

  // ---- Values: each can be worked out from a row and the arguments ----
  /** WAITING, one of the values of an enum. Which enum it is shows only the field on the other side: j.state = WAITING. */
  const isConstant = said => /^([A-Z]\w*\.)?[A-Z][A-Z0-9_]*$/.test(said) && !(said.split('.')[0] in names) && !path(names[alias], said)
  function meant(it, by) {
    if (!it.constant) return it
    const cls = rt.classes.get(by.type)
    const name = it.constant.split('.').at(-1)
    if (cls?.kind !== 'enum') wrong(`${names[alias].name} has no ${it.constant}`, `${didYouMean(it.constant, fieldsOf(names[alias])) ?? ''} It has: ${fieldsOf(names[alias]).join(', ')}.`.trim())
    const at = cls.constants.findIndex(c => c.name === name)
    if (at < 0) wrong(`${cls.name} has no ${name}`, `It has: ${cls.constants.map(c => c.name).join(', ')}.`)
    return { type: by.type, get: () => { rt.ready(cls); return cls.statics[name] }, sql: () => (by.field?.asText ? `'${name}'` : `${at}`) }
  }
  const given = method.params.map(p => p.annotations?.find(a => a.name === 'Param')?.args.value?.value ?? p.name)
  const used = new Set()
  // In HAVING, a line stands for a whole group, and numbers about it can be compared.
  let ofGroups = false
  function single() {
    if (ofGroups && NUMBERS.includes(next())) { const about = choice(); return { get: (row, args) => about.about(row[GROUP], args), sql: about.sql } }
    if (took('(')) { const inner = sum(); need(')'); return { ...inner, sql: q => `(${inner.sql(q)})` } }
    if (took('-')) { const inner = single(); return { get: (row, args) => { const v = inner.get(row, args); return v === null ? null : rt.arithmetic('-', 0, v, line) }, sql: q => `-${inner.sql(q)}` } }
    const value = took('value')
    if (value) return { get: () => value.value, sql: () => value.text }
    for (const [word, v] of [['null', null], ['true', true], ['false', false]]) if (took(word)) return { get: () => v, sql: () => word }
    const param = took('param')
    if (param) {
      const at = /^\d+$/.test(param.name) ? Number(param.name) - 1 : given.indexOf(param.name)
      if (at < 0 || at >= given.length) wrong(`${param.text} is none of the parameters`, `${method.name} has: ${given.join(', ') || 'none'}.`)
      used.add(at)
      return { get: (_, args) => args[at], sql: (_, args) => { const list = args?.[at]; return list?.items ? rt.library.itemsOf(list).map(() => '?').join(',') : '?' } }
    }
    const name = took('name')
    if (!name) wrong(`Expected a value, but found ${found()}`)
    if (next() === '(') {
      if (name.text.toLowerCase() === 'coalesce') {
        const parts = []
        i++
        do parts.push(sum()); while (took(','))
        need(')')
        return { get: (row, args) => parts.map(p => p.get(row, args)).find(v => v !== null) ?? null, sql: (q, args) => `coalesce(${parts.map(p => p.sql(q, args)).join(',')})` }
      }
      const work = { upper: v => v.toUpperCase(), lower: v => v.toLowerCase(), length: v => v.length, trim: v => v.trim() }[name.text.toLowerCase()] ?? wrong(`${name.text}() isn’t one of the functions that CodeSage knows`)
      i++
      const inner = sum()
      need(')')
      return { get: (row, args) => { const v = inner.get(row, args); return v === null ? null : work(v) }, sql: (q, args) => `${name.text.toLowerCase().replace('length', 'character_length')}(${inner.sql(q, args)})` }
    }
    return isConstant(name.text) ? { constant: name.text } : fieldAt(name)
  }
  /**
   * A question inside the question: (SELECT w.jobId FROM Wait w WHERE …). It may speak of the row outside.
   * `one` is what it chooses, `rows(row, args)` are its rows for one row outside.
   */
  function inner() {
    need('select')
    const start = i
    while (tokens[i] && next() !== 'from') i++
    need('from')
    const about = entity(need('name', 'the name of an entity').text) ?? wrong(`There’s no entity called ${tokens[i - 1].text}`)
    took('as')
    const as = need('name', 'a short name').text
    if (as in names) wrong(`There are two things called ${as}`, 'The question inside needs a short name of its own.')
    names[as] = about
    within.push(about)
    const rest = i
    i = start
    const one = sum()
    if (next() !== 'from') wrong(`Expected FROM, but found ${found()}`)
    i = rest
    const test = where()
    delete names[as]
    return {
      one,
      rows: (row, args) => all(about).map(x => ({ ...row, [as]: x })).filter(r => !test || test.get(r, args) === true),
      sql(q, args) {
        const node = q.also(about)
        const own = { ...q, nodes: { ...q.nodes, [as]: node } }
        const [what, by] = [one.sql(own, args), test?.sql(own, args)]
        return `(select ${what} from ${node.of.table} ${node.as}${by ? ` where ${by}` : ''})`
      },
    }
  }
  const chain = (inner, signs) => () => {
    let left = inner()
    for (let sign = signs.find(took); sign; sign = signs.find(took)) {
      const [a, b, op] = [left, inner(), sign]
      left = { get: (row, args) => { const [x, y] = [a.get(row, args), b.get(row, args)]; return x === null || y === null ? null : op === '||' ? rt.str(x) + rt.str(y) : rt.arithmetic(op, x, y, line) }, sql: (q, args) => `(${a.sql(q, args)}${op}${b.sql(q, args)})` }
    }
    return left
  }
  const sum = chain(chain(single, ['*', '/']), ['+', '-', '||'])

  // ---- Conditions. As in SQL, a comparison with null is neither true nor false. ----
  const TESTS = { '=': n => n === 0, '<>': n => n !== 0, '!=': n => n !== 0, '<': n => n < 0, '<=': n => n <= 0, '>': n => n > 0, '>=': n => n >= 0 }
  const compared = (x, y) => (x === null || y === null ? null : typeof x === 'number' || x instanceof Dbl ? num(x) - num(y) : same(x, y) ? 0 : x instanceof JObj ? 1 : rt.compare(x, y) || 1)
  const not = v => (v === null ? null : !v)
  const likeness = pattern => new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('%', '[\\s\\S]*').replaceAll('_', '[\\s\\S]')}$`)
  function condition() {
    if (took('exists')) { need('('); const asked = inner(); need(')'); return { get: (row, args) => asked.rows(row, args).length > 0, sql: (q, args) => `exists${asked.sql(q, args)}`, bare: true } }
    if (took('not')) { const inner = condition(); return { get: (row, args) => not(inner.get(row, args)), sql: (q, args) => (inner.bare ? `not ${inner.sql(q, args)}` : `not(${inner.sql(q, args)})`) } }
    if (next() === '(') { // brackets around a condition, or around a sum
      const start = i
      try { i++; const inner = either(); need(')'); if (!['=', '<>', '!=', '<', '<=', '>', '>=', '+', '-', '*', '/', 'is', 'in', 'between', 'like'].includes(next())) return { ...inner, sql: (q, args) => `(${inner.sql(q, args)})` } } catch (e) { if (!(e instanceof JavaError)) throw e }
      i = start
    }
    let left = sum()
    if (took('is')) { const off = took('not'); need('null'); return { get: (row, args) => (left.get(row, args) === null) !== Boolean(off), sql: (q, args) => `${left.sql(q, args)} is ${off ? 'not ' : ''}null` } }
    const off = Boolean(took('not'))
    const no = off ? ' not' : ''
    if (took('between')) { const a = sum(); need('and'); const b = sum(); return { get: (row, args) => { const [v, x, y] = [left, a, b].map(f => f.get(row, args)); const [n, m] = [compared(v, x), compared(v, y)]; return n === null || m === null ? null : (n >= 0 && m <= 0) !== off }, sql: (q, args) => `${left.sql(q, args)}${no} between ${a.sql(q, args)} and ${b.sql(q, args)}` } }
    if (took('like')) { const like = sum(); return { get: (row, args) => { const [v, p] = [left.get(row, args), like.get(row, args)]; return v === null || p === null ? null : likeness(p).test(v) !== off }, sql: (q, args) => `${left.sql(q, args)}${no} like ${like.sql(q, args)} escape ''` } }
    if (took('in')) {
      const open = took('(')
      if (open && next() === 'select') {
        const asked = inner()
        need(')')
        return {
          get(row, args) {
            const v = left.get(row, args)
            const some = asked.rows(row, args).map(r => asked.one.get(r, args))
            if (some.some(x => x !== null && v !== null && same(x, v))) return !off
            return some.length && (v === null || some.includes(null)) ? null : off // As in SQL: if there's a null among them, nobody knows.
          },
          sql: (q, args) => `${left.sql(q, args)}${no} in ${asked.sql(q, args)}`,
        }
      }
      const list = [meant(sum(), left)]
      while (open && took(',')) list.push(meant(sum(), left))
      if (open) need(')')
      return { get: (row, args) => { const v = left.get(row, args); if (v === null) return null; const all = list.flatMap(f => { const x = f.get(row, args); return x?.items ? rt.library.itemsOf(x) : [x] }); return all.some(x => same(x, v)) !== off }, sql: (q, args) => `${left.sql(q, args)}${no} in (${list.map(f => f.sql(q, args)).join(',')})` }
    }
    const sign = Object.keys(TESTS).find(s => next() === s) ?? wrong(`Expected a comparison, but found ${found()}`, 'CodeSage knows =, <>, <, <=, >, >=, IS NULL, IN, LIKE and BETWEEN here.')
    i++
    let right = sum()
    ;[left, right] = [meant(left, right), meant(right, left)]
    return { get: (row, args) => { const n = compared(left.get(row, args), right.get(row, args)); return n === null ? null : TESTS[sign](n) }, sql: (q, args) => `${left.sql(q, args)}${sign === '!=' ? '<>' : sign}${right.sql(q, args)}` }
  }
  const linked = (inner, word, ends) => () => {
    let left = inner()
    while (took(word)) { const [a, b] = [left, inner()]; left = { get: (r, x) => { const [p, q] = [a.get(r, x), b.get(r, x)]; return p === ends || q === ends ? ends : p === null || q === null ? null : !ends }, sql: (q, x) => `${a.sql(q, x)} ${word} ${b.sql(q, x)}` } }
    return left
  }
  const both = linked(condition, 'and', false)
  const either = linked(both, 'or', true)
  const where = () => (took('where') ? either() : null)

  // ---- What's chosen: whole objects, some of their fields, or numbers about them ----
  function choice() {
    // COALESCE(SUM(b.pages), 0): what to say if there are no rows to add up.
    if (tokens[i]?.text.toLowerCase() === 'coalesce' && NUMBERS.includes(tokens[i + 2]?.text.toLowerCase())) {
      i++
      need('(')
      const about = choice()
      need(',')
      const instead = sum()
      need(')')
      return { ...about, about: (rows, args) => about.about(rows, args) ?? instead.get(rows[0], args), sql: (q, args) => `coalesce(${about.sql(q, args)},${instead.sql(q, args)})` }
    }
    const word = NUMBERS.find(took)
    if (!word) return sum()
    need('(')
    const once = Boolean(took('distinct'))
    const inner = took('*') ? null : sum()
    need(')')
    const work = all => {
      const values = all.filter(v => v !== null)
      const some = once ? values.filter((v, at) => values.findIndex(x => same(x, v)) === at) : values
      if (word === 'count') return some.length
      if (!some.length) return null
      if (word === 'min' || word === 'max') return some.reduce((a, b) => (rt.compare(b, a) < 0 === (word === 'min') ? b : a))
      const total = some.reduce((a, b) => rt.arithmetic('+', a, b, line))
      return word === 'sum' ? total : new Dbl(num(total) / some.length)
    }
    const shown = (q, args) => (!inner ? '*' : word === 'avg' && !/double/i.test(inner.type) ? `cast(${inner.sql(q, args)} as float(53))` : inner.sql(q, args))
    return { whole64: word === 'count' || (word === 'sum' && !/double/i.test(inner.type)), about: (rows, args) => work(rows.map(r => (inner ? inner.get(r, args) : true))), sql: (q, args) => `${word}(${once ? 'distinct ' : ''}${shown(q, args)})` }
  }

  // ---- The kinds of queries ----
  const done = query => {
    if (i < tokens.length) wrong(`“${tokens[i].text}” comes unexpectedly`)
    const extra = method.params.findIndex((p, at) => !used.has(at) && !['Pageable', 'PageRequest', 'Sort'].includes(p.type.name))
    if (extra >= 0) wrong(`The parameter ${given[extra]} isn’t used`, `Write :${given[extra]} where its value belongs.`)
    return { cls, alias, joins, within, ...query }
  }
  const chosenBy = test => (all, args) => all.filter(row => through.every(there => there(row)) && (!test || test.get(row, args) === true))
  if (took('update')) {
    from()
    need('set')
    const changes = []
    do {
      const field = fieldAt(need('name', 'a field to change'))
      need('=')
      changes.push([field, meant(sum(), field)])
    } while (took(','))
    const test = where()
    return done({ kind: 'update', test, rows: chosenBy(test), changes: changes.map(([f]) => f.name), change: (row, args) => Object.fromEntries(changes.map(([{ name }, value]) => [name, value.get(row, args)])), set: (q, args) => changes.map(([f, v]) => `${f.sql(q, args).split('.')[1]}=${v.sql(q, args)}`).join(',') })
  }
  if (took('delete')) {
    took('from')
    from()
    const test = where()
    return done({ kind: 'delete', test, rows: chosenBy(test) })
  }
  const chosen = took('select') // FROM Book is short for SELECT b FROM Book b
  if (!chosen && next() !== 'from') wrong('A query starts with SELECT, UPDATE or DELETE')
  // What's chosen speaks of names that only come after FROM, so that's read first.
  const distinct = Boolean(chosen && took('distinct'))
  const start = i
  while (tokens[i] && next() !== 'from') i++
  need('from')
  from()
  joined()
  const rest = i
  i = start
  let what = null
  let made = null
  if (chosen) {
    if (took('new')) {
      const name = need('name', 'the name of a record').text
      made = name.split('.').at(-1)
      if (made === name) wrong(`Could not resolve class '${name}' named for instantiation`, `Leave out NEW ${name}(…), and only choose the values. Spring puts them into the record that the method returns. With NEW, it would have to be the whole name, like com.example.${name}.`)
      need('(')
    }
    what = []
    do what.push(choice()); while (took(','))
    if (made) need(')')
    if (next() !== 'from') wrong(`Expected FROM, but found ${found()}`)
    if (!alias) wrong(`${cls.name} needs a short name`, `Write FROM ${cls.name} ${cls.name[0].toLowerCase()}.`)
  }
  i = rest
  const test = where()
  const groups = []
  if (took('group')) { need('by'); do groups.push(fieldAt(need('name', 'a field to group by'))); while (took(',')) }
  ofGroups = Boolean(took('having'))
  const having = ofGroups ? either() : null
  ofGroups = false
  if (having && !groups.length) wrong('HAVING needs a GROUP BY before it', 'For single rows, use WHERE.')
  const orders = []
  if (took('order')) { need('by'); do { const field = NUMBERS.includes(next()) ? choice() : fieldAt(need('name', 'a field to sort by')); orders.push([field, took('desc') ? -1 : (took('asc'), 1)]) } while (took(',')) }
  const whole = !what || (what.length === 1 && what[0].whole !== undefined && !made)
  if (whole && what && what[0].whole !== alias) wrong('CodeSage can only select the object that stands after FROM', `Write SELECT ${alias} FROM ${cls.name} ${alias}.`)
  return done({ kind: whole ? 'objects' : 'values', what, made, distinct, test, groups, having: having && { test: (group, args) => having.get({ ...group[0], [GROUP]: group }, args) === true, sql: having.sql }, orders, rows: chosenBy(test) })
}
