// The small language inside the quotes of @PreAuthorize: hasRole('STAFF') and #name == authentication.name.
const WORDS = { and: '&&', or: '||', not: '!', eq: '==', ne: '!=', lt: '<', gt: '>', le: '<=', ge: '>=' }
const TOKEN = /\s*(?:('(?:[^']|'')*'|"[^"]*")|(\d+)|([#@]?[A-Za-z_]\w*)|(&&|\|\||==|!=|<=|>=|\?\.|[!<>().,[\]?:+-]))/y

/** Turns the text into a tree. Throws an Error with what's wrong. */
export function readSpel(text) {
  const tokens = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(text)
    if (!m) throw new Error(`nobody can read this from “${text.slice(at).trim()}” on`)
    const [, quoted, number, word, sign] = m
    tokens.push(quoted !== undefined ? { value: quoted[0] === '\'' ? quoted.slice(1, -1).replaceAll('\'\'', '\'') : quoted.slice(1, -1) } : number !== undefined ? { value: Number(number) } : word !== undefined && !(word in WORDS) ? { word } : { sign: WORDS[word] ?? sign })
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
  const not = () => (eat('!') ? { t: 'not', of: not() } : chain())
  const either = row(['||'], row(['&&'], row(['==', '!=', '<', '>', '<=', '>='], not)))
  function whole() { return either() }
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
      case 'part': case 'method': case 'at': {
        const on = get(n.on)
        if (on === null && n.safe) return null
        return n.t === 'part' ? scope.part(on, n.name) : n.t === 'method' ? scope.method(on, n.name, n.args.map(get)) : scope.at(on, get(n.key))
      }
      default: {
        if (n.sign === '&&') return get(n.left) && get(n.right)
        if (n.sign === '||') return get(n.left) || get(n.right)
        const [a, b] = [get(n.left), get(n.right)]
        if (n.sign === '==') return scope.equals(a, b)
        if (n.sign === '!=') return !scope.equals(a, b)
        const c = scope.compare(a, b)
        return n.sign === '<' ? c < 0 : n.sign === '>' ? c > 0 : n.sign === '<=' ? c <= 0 : c >= 0
      }
    }
  }
  return get(tree)
}
