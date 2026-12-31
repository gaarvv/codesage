// The small language inside the quotes of annotations such as @PreAuthorize, @Cacheable and @EventListener:
// hasRole('STAFF'), #name == authentication.name, #user.id + '-' + #page.
import { Dbl, JList, JObj, JOptional, num } from '../java/values.js'

const WORDS = { and: '&&', or: '||', not: '!', eq: '==', ne: '!=', lt: '<', gt: '>', le: '<=', ge: '>=' }
const TOKEN = /\s*(?:('(?:[^']|'')*'|"[^"]*")|(\d+(?:\.\d+)?)|([#@]?[A-Za-z_]\w*)|(&&|\|\||==|!=|<=|>=|\?\.|\?:|[!<>().,[\]{}?:+*/%-]))/y

/** Turns the text into a tree. Throws an Error with what's wrong. */
export function readSpel(text) {
  const tokens = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(text)
    if (!m) throw new Error(`nobody can read this from “${text.slice(at).trim()}” on`)
    const [, quoted, number, word, sign] = m
    tokens.push(quoted !== undefined ? { value: quoted[0] === '\'' ? quoted.slice(1, -1).replaceAll('\'\'', '\'') : quoted.slice(1, -1) } : number !== undefined ? { value: number.includes('.') ? new Dbl(Number(number)) : Number(number) } : word !== undefined && !(word in WORDS) ? { word } : { sign: WORDS[word] ?? sign })
  }
  let p = 0
  const is = s => tokens[p]?.sign === s
  const eat = s => (is(s) ? (p++, true) : false)
  const need = s => { if (!eat(s)) throw new Error(`a ${s} is missing${tokens[p] ? ` before ${tokens[p].word ?? tokens[p].sign ?? tokens[p].value}` : ' at the end'}`) }
  const row = (signs, below) => () => { let left = below(); while (signs.some(is)) { const { sign } = tokens[p++]; left = { t: 'pair', sign, left, right: below() } } return left }
  function given() {
    const list = []
    if (!eat(')')) { do list.push(whole()); while (eat(',')); need(')') }
    return list
  }
  function single() {
    if (eat('(')) { const inside = whole(); need(')'); return inside }
    if (eat('{')) { const items = []; if (!eat('}')) { do items.push(whole()); while (eat(',')); need('}') } return { t: 'list', items } }
    const token = tokens[p++]
    if (!token) throw new Error('something is missing at the end')
    if ('value' in token) return { t: 'value', value: token.value }
    if (!token.word) throw new Error(`${token.sign} can’t stand there`)
    if (token.word[0] === '#') return { t: 'given', name: token.word.slice(1) }
    if (token.word[0] === '@') return { t: 'bean', name: token.word.slice(1) }
    if (['true', 'false', 'null'].includes(token.word)) return { t: 'value', value: { true: true, false: false, null: null }[token.word] }
    return eat('(') ? { t: 'call', name: token.word, args: given() } : { t: 'name', name: token.word }
  }
  function chain() {
    let on = single()
    for (;;) {
      const safe = is('?.')
      if (eat('.') || eat('?.')) {
        const { word } = tokens[p++] ?? {}
        if (!word) throw new Error('a name is missing after the dot')
        on = eat('(') ? { t: 'method', on, name: word, args: given(), safe } : { t: 'part', on, name: word, safe }
      } else if (eat('[')) { on = { t: 'at', on, key: whole() }; need(']') } else return on
    }
  }
  const not = () => (eat('!') ? { t: 'not', of: not() } : eat('-') ? { t: 'pair', sign: '-', left: { t: 'value', value: 0 }, right: not() } : chain())
  const either = row(['||'], row(['&&'], row(['==', '!=', '<', '>', '<=', '>='], row(['+', '-'], row(['*', '/', '%'], not)))))
  function whole() {
    const test = either()
    if (eat('?:')) return { t: 'else', value: test, otherwise: whole() }
    if (!eat('?')) return test
    const then = whole()
    need(':')
    return { t: 'choice', test, then, otherwise: whole() }
  }
  const tree = whole()
  if (p < tokens.length) throw new Error(`${tokens[p].word ?? tokens[p].sign ?? tokens[p].value} is too much there`)
  return tree
}

/**
 * Works the tree out. `scope` knows the names: given(name), bean(name), name(name), call(name, args),
 * part(value, name), method(value, name, args), at(value, key), equals(a, b) and compare(a, b).
 */
export function work(tree, scope) {
  const get = n => {
    switch (n.t) {
      case 'value': return n.value
      case 'given': case 'bean': case 'name': return scope[n.t](n.name)
      case 'call': return scope.call(n.name, n.args.map(get))
      case 'not': return !get(n.of)
      case 'list': return new JList(n.items.map(get), true)
      case 'choice': return get(get(n.test) ? n.then : n.otherwise)
      case 'else': { const v = get(n.value); return v === null || v === '' ? get(n.otherwise) : v }
      case 'part': case 'method': case 'at': {
        const on = get(n.on)
        if (on === null && n.safe) return null
        return n.t === 'part' ? scope.part(on, n.name) : n.t === 'method' ? scope.method(on, n.name, n.args.map(get)) : scope.at(on, get(n.key))
      }
      default: {
        if (n.sign === '&&') return get(n.left) && get(n.right)
        if (n.sign === '||') return get(n.left) || get(n.right)
        const [a, b] = [get(n.left), get(n.right)]
        if ('+-*/%'.includes(n.sign)) return scope.calc(n.sign, a, b)
        if (n.sign === '==') return scope.equals(a, b)
        if (n.sign === '!=') return !scope.equals(a, b)
        const c = scope.compare(a, b)
        return n.sign === '<' ? c < 0 : n.sign === '>' ? c > 0 : n.sign === '<=' ? c <= 0 : c >= 0
      }
    }
  }
  return get(tree)
}

const isNumber = v => typeof v === 'number' || v instanceof Dbl
/**
 * What the values in an expression can do, whatever it's written for. `fail(message, hint)` ends it: the messages
 * are Spring's own. `mine` can say more than Spring does, for a rule that's read by a beginner.
 */
export function basics(rt, fail) {
  const big = name => name[0].toUpperCase() + name.slice(1)
  const typeOf = v => (v instanceof JObj ? v.cls.shown ?? v.cls.name : v?.type ?? rt.nameOf(v))
  return {
    part(v, name) {
      if (v === null) return fail(`EL1007E: Property or field '${name}' cannot be found on null`, `.${name} was asked of null.`)
      const getters = [`get${big(name)}`, `is${big(name)}`]
      const lost = hint => fail(`EL1008E: Property or field '${name}' cannot be found on object of type '${typeOf(v)}' - maybe not public or not valid?`, hint)
      if (!(v instanceof JObj)) {
        if (v?.parts && name in v.parts) return v.parts[name]
        const m = getters.concat(name).find(g => Object.hasOwn(rt.extraMethods[v.type] ?? {}, g))
        return m ? rt.invoke(v, m, []) : lost(`Nothing called ${name} was found.`)
      }
      const m = v.cls.kind === 'record' && v.cls.components.some(c => c.name === name) ? name : getters.find(g => rt.findMethods(v.cls, g).some(x => x.mods.has('public')))
      return m ? rt.invoke(v, m, []) : lost(`${v.cls.name} has no public method ${getters[0]}().`)
    },
    method(v, name, args) {
      if (v === null) return fail(`EL1011E: Method call: Attempted to call method ${name}() on null context object`, `.${name}() was asked of null.`)
      const mine = v instanceof JObj ? rt.findMethods(v.cls, name) : []
      if (mine.length && !mine.some(m => m.mods.has('public'))) return fail(`EL1004E: Method call: Method ${name}() cannot be found on type ${typeOf(v)}`, `An expression in quotes can only call public methods, and ${v.cls.name}.${name} isn’t.`)
      return rt.invoke(v, name, args)
    },
    at: (v, key) => (v instanceof JList || v?.items ? (v.items[num(key)] ?? null) : rt.invoke(v, 'get', [key])),
    equals: (x, y) => (isNumber(x) && isNumber(y) ? num(x) === num(y) : rt.equals(x, y)), compare: (x, y) => (isNumber(x) && isNumber(y) ? num(x) - num(y) : rt.compare(x, y)),
    calc(sign, a, b) {
      if (sign === '+' && !(isNumber(a) && isNumber(b))) return rt.str(a) + rt.str(b)
      if (!isNumber(a) || !isNumber(b)) return fail(`EL1030E: The operator '${{ '+': 'ADD', '-': 'SUBTRACT', '*': 'MULTIPLY', '/': 'DIVIDE', '%': 'MODULUS' }[sign]}' is not supported between objects of type '${typeOf(a)}' and '${typeOf(b)}'`)
      const [x, y] = [num(a), num(b)]
      const whole = typeof a === 'number' && typeof b === 'number'
      if (whole && y === 0 && '/%'.includes(sign)) rt.raise('ArithmeticException', '/ by zero')
      const n = sign === '+' ? x + y : sign === '-' ? x - y : sign === '*' ? x * y : sign === '/' ? x / y : x % y
      return whole ? Math.trunc(n) : new Dbl(n)
    },
  }
}

/** Reads and works out expressions in annotations, for all but security. Each text is only read once. */
export function createExpressions(rt, { bean }) {
  const trees = new Map()
  /** `given` has the names behind a #, and `root` is what a name without one belongs to. */
  return function evaluate(text, { given = {}, root = null }) {
    if (!trees.has(text)) try { trees.set(text, readSpel(text)) } catch (e) { rt.raise('SpelParseException', `Expression [${text}]: ${e.message}`, 'This stands in quotes in an annotation. A parameter is written #name, and a text inside it goes into single quotes.') }
    const fail = (message, hint) => rt.raise('SpelEvaluationException', message, hint)
    const base = basics(rt, fail)
    const scope = {
      ...base,
      given: name => (name === 'root' ? root : Object.hasOwn(given, name) ? given[name] : null),
      name: name => base.part(root, name),
      bean: name => bean(name) ?? fail(`EL1057E: No bean resolver registered in the context to resolve access to bean '${name}'`, `There is no bean called ${name}.`),
      call: (name, args) => base.method(root, name, args),
    }
    const out = work(trees.get(text), scope)
    return out instanceof JOptional ? out : out ?? null
  }
}
/** The names that parameters have in an expression: #user, and #a0 or #p0 for the first one. */
export const namesOf = (method, args) => Object.fromEntries(method.params.flatMap((p, i) => [[p.name, args[i] ?? null], [`a${i}`, args[i] ?? null], [`p${i}`, args[i] ?? null]]))
