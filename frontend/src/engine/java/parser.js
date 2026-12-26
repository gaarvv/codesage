// Reads the part of Java that the Spring line teaches and turns it into a tree.
// Written by hand so that mistakes get a plain message and a line number.

import { didYouMean } from './values.js'

export class JavaError extends Error {
  constructor(message, line, hint = null) {
    super(message)
    this.line = line
    this.hint = hint
  }
}

const PRIMITIVES = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void'])
const MODIFIERS = new Set(['public', 'private', 'protected', 'static', 'final', 'abstract', 'default', 'synchronized', 'transient', 'volatile', 'sealed'])
const KEYWORDS = new Set([...PRIMITIVES, ...MODIFIERS, 'class', 'interface', 'enum', 'extends', 'implements', 'return', 'if', 'else', 'for', 'while', 'do', 'new', 'throw', 'throws', 'try', 'catch', 'finally', 'switch', 'case', 'break', 'continue', 'this', 'super', 'null', 'true', 'false', 'instanceof', 'import', 'package'])
const OPERATORS = ['>>>=', '<<=', '>>=', '...', '->', '::', '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '?', ':', '&', '|', '^', '(', ')', '{', '}', '[', ']', ';', ',', '.', '@']
const ESCAPES = { n: '\n', t: '\t', r: '\r', s: ' ', 0: '\0', '"': '"', "'": "'", '\\': '\\' }

function tokenize(code, line = 1) {
  const out = []
  let i = 0
  const text = end => {
    let s = ''
    while (code[i] !== end) {
      if (i >= code.length || code[i] === '\n') throw new JavaError(end === '"' ? 'This text never ends. Add a closing "' : "Use double quotes for text. Single quotes hold one character, like 'a'.", line)
      if (code[i] === '\\') { const e = code[i + 1]; if (!(e in ESCAPES)) throw new JavaError(`Unknown escape \\${e}`, line); s += ESCAPES[e]; i += 2 } else s += code[i++]
    }
    i++
    return s
  }
  while (i < code.length) {
    const c = code[i]
    if (c === '\n') { line++; i++; continue }
    if (/\s/.test(c)) { i++; continue }
    if (code.startsWith('//', i)) { while (i < code.length && code[i] !== '\n') i++; continue }
    if (code.startsWith('/*', i)) {
      const end = code.indexOf('*/', i + 2)
      if (end < 0) throw new JavaError('This comment never ends. Add */', line)
      line += code.slice(i, end).split('\n').length - 1
      i = end + 2
      continue
    }
    if (code.startsWith('"""', i)) {
      const end = code.indexOf('"""', i + 3)
      if (end < 0) throw new JavaError('This text block never ends. Add """', line)
      const rows = code.slice(code.indexOf('\n', i) + 1, end).split('\n')
      const indent = Math.min(...rows.filter((r, n) => r.trim() || n === rows.length - 1).map(r => r.match(/^\s*/)[0].length))
      out.push({ k: 'string', v: rows.map(r => r.slice(indent)).join('\n'), line })
      line += code.slice(i, end).split('\n').length - 1
      i = end + 3
      continue
    }
    if (c === '"') { i++; out.push({ k: 'string', v: text('"'), line }); continue }
    if (c === "'") {
      i++
      const v = text("'")
      if (v.length !== 1) throw new JavaError('Use double quotes for text. Single quotes hold exactly one character.', line)
      out.push({ k: 'char', v, line })
      continue
    }
    if (/[0-9]/.test(c)) {
      const m = /^(\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)([lLdDfF]?)/.exec(code.slice(i))
      const v = Number(m[1].replaceAll('_', ''))
      out.push({ k: /[.eE]/.test(m[1]) || /[dDfF]/.test(m[2]) ? 'double' : 'int', v, long: /[lL]/.test(m[2]), line })
      i += m[0].length
      continue
    }
    if (/[A-Za-z_$]/.test(c)) {
      const [v] = /^[\w$]+/.exec(code.slice(i))
      out.push({ k: KEYWORDS.has(v) ? 'keyword' : 'name', v, line })
      i += v.length
      continue
    }
    const op = OPERATORS.find(o => code.startsWith(o, i))
    if (!op) throw new JavaError(`Unexpected character ${c}`, line, /[“”‘’]/.test(c) ? 'Those are curly quotes. Java needs straight ones.' : null)
    out.push({ k: 'op', v: op, line })
    i += op.length
  }
  out.push({ k: 'end', v: 'the end of the code', line })
  return out
}

const BINARY = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>=', 'instanceof'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']]
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '|=', '&=', '^='])

/** `firstLine` is the number of the first line, for code that follows other files. */
export function parse(code, firstLine = 1) {
  const tokens = tokenize(code, firstLine)
  let p = 0

  const peek = (n = 0) => tokens[Math.min(p + n, tokens.length - 1)]
  const is = (v, n = 0) => peek(n).v === v && (peek(n).k === 'op' || peek(n).k === 'keyword')
  const isName = (n = 0) => peek(n).k === 'name'
  const word = v => peek().k === 'name' && peek().v === v
  const accept = v => (is(v) ? tokens[p++] : null)
  // A missing ; or ) belongs to the line before, where the learner forgot it.
  const lastLine = () => tokens[Math.max(p - 1, 0)].line
  const fail = (message, line = peek().line, hint) => { throw new JavaError(message, line, hint) }
  const expect = (v, where = '') => accept(v) ?? fail(`Expected ${v}${where}${peek().line === lastLine() ? ` before ${peek().v}` : ' at the end of this line'}`, lastLine(), v === ';' && isName() && tokens[p - 1]?.k === 'name' && peek().line === lastLine() ? 'If this is text, put it in double quotes.' : null)
  const name = what => {
    if (isName()) return tokens[p++].v
    return fail(peek().k === 'keyword' ? `${peek().v} is a Java keyword, so it can’t be ${what}` : `Expected ${what}, but found ${peek().v}`)
  }
  const attempt = fn => {
    const at = p
    try { return fn() } catch (e) { if (!(e instanceof JavaError)) throw e; p = at; return null }
  }
  const list = (end, item) => {
    const items = []
    if (accept(end)) return items
    do items.push(item()); while (accept(','))
    expect(end)
    return items
  }

  // Types: name, type arguments, and how many [] follow.
  function type() {
    const { line } = peek()
    let base
    if (peek().k === 'keyword' && PRIMITIVES.has(peek().v)) base = tokens[p++].v
    else {
      base = name('a type')
      while (is('.') && isName(1)) { p++; base = name('a type') }
    }
    const args = is('<') ? typeArgs() : []
    let dims = 0
    while (is('[') && is(']', 1)) { p += 2; dims++ }
    return { name: base, args, dims, line }
  }
  function typeArgs() {
    expect('<')
    const args = []
    if (accept('>')) return args
    do {
      const annotations = [] // List<@Valid Seat>
      while (is('@')) annotations.push(annotation())
      if (accept('?')) args.push(accept('extends') || accept('super') ? type() : { name: 'Object', args: [], dims: 0 })
      else args.push(annotations.length ? { ...type(), annotations } : type())
      if (accept('extends')) { type(); while (accept('&')) type() }
    } while (accept(','))
    expect('>')
    return args
  }

  function annotation() {
    const { line } = expect('@')
    let id = name('an annotation name')
    while (accept('.')) id = name('an annotation name')
    const args = {}
    if (accept('(') && !accept(')')) {
      do {
        const key = isName() && is('=', 1) ? tokens[(p += 2) - 2].v : 'value'
        args[key] = annotationValue()
      } while (accept(','))
      expect(')', ` to close @${id}`)
    }
    return { name: id, args, line }
  }
  function annotationValue() {
    if (is('@')) return { t: 'annotation', value: annotation() }
    if (accept('{')) return { t: 'array', items: list('}', annotationValue) }
    return ternary()
  }

  function modifiers() {
    const mods = new Set()
    const annotations = []
    for (;;) {
      if (is('@') && !is('interface', 1)) annotations.push(annotation())
      else if (peek().k === 'keyword' && MODIFIERS.has(peek().v)) mods.add(tokens[p++].v)
      else return { mods, annotations }
    }
  }

  function params() {
    expect('(')
    return list(')', () => {
      const { annotations } = modifiers()
      const t = type()
      const many = Boolean(accept('...'))
      return { name: name('a parameter name'), type: many ? { ...t, dims: t.dims + 1 } : t, many, annotations, line: t.line }
    })
  }

  function typeDeclaration({ mods, annotations }, outer = null) {
    const { line, v: kind } = tokens[p++]
    const cls = { t: 'class', kind, name: name(`the ${kind} name`), mods, annotations, outer, line, supers: [], parent: null, fields: [], methods: [], constructors: [], nested: [], components: null, constants: [] }
    if (is('<')) cls.typeParams = typeArgs().map(t => t.name)
    if (kind === 'record') cls.components = params()
    if (accept('extends')) {
      if (kind === 'interface') do cls.supers.push(type()); while (accept(','))
      else cls.parent = type()
    }
    if (accept('implements')) do cls.supers.push(type()); while (accept(','))
    expect('{', ` to open ${cls.name}`)
    if (kind === 'enum') {
      while (isName()) {
        cls.constants.push({ line: peek().line, name: name('a constant'), args: accept('(') ? list(')', expression) : [] })
        if (!accept(',')) break
      }
      if (!is('}')) expect(';')
    }
    while (!is('}')) {
      if (peek().k === 'end') fail(`${cls.name} is never closed. Add a } at the end.`, line)
      member(cls)
    }
    p++
    return cls
  }

  const startsType = () => is('class') || is('interface') || is('enum') || (word('record') && isName(1) && (is('(', 2) || is('<', 2)))

  function member(cls) {
    if (accept(';')) return
    const marks = modifiers()
    const { line } = peek()
    if (startsType()) { cls.nested.push(typeDeclaration(marks, cls)); return }
    const generics = is('<') ? typeArgs().map(t => t.name) : []
    if (isName() && peek().v === cls.name && (is('(', 1) || (cls.kind === 'record' && is('{', 1)))) {
      p++
      const compact = is('{')
      const args = compact ? cls.components : params()
      if (accept('throws')) do type(); while (accept(','))
      cls.constructors.push({ name: cls.name, params: args, compact, body: block(), ...marks, line })
      return
    }
    if (isName() && is('(', 1)) fail(`${peek().v} has no return type`, line, `Write the type it gives back before the name, like String ${peek().v}( … ), or void if it gives back nothing.`)
    const returns = type()
    const id = name(is('(', 0) ? 'a name' : 'a method or field name')
    if (is('(')) {
      const method = { name: id, returns, params: params(), generics, ...marks, line, body: null, owner: cls }
      if (accept('throws')) do type(); while (accept(','))
      if (is('{')) method.body = block()
      else {
        if (cls.kind !== 'interface' && !marks.mods.has('abstract')) fail(`${id} needs a body in { }`, lastLine())
        expect(';')
      }
      cls.methods.push(method)
      return
    }
    let field = id
    do {
      if (field === null) field = name('a field name')
      cls.fields.push({ name: field, type: returns, value: accept('=') ? initial(returns) : null, ...marks, line })
      field = null
    } while (accept(','))
    expect(';')
  }

  const initial = t => (is('{') ? arrayValues(t) : expression())
  function arrayValues(t) {
    const { line } = expect('{')
    return { t: 'newArray', type: { ...t, dims: 0 }, items: list('}', () => (is('{') ? arrayValues(t) : expression())), line }
  }

  function block() {
    const open = expect('{')
    const body = []
    while (!is('}')) {
      if (peek().k === 'end') fail('This { is never closed. Add a matching }', open.line)
      body.push(statement())
    }
    p++
    return { t: 'block', body, line: open.line }
  }

  // "Trip trip" or "List<Trip> trips" starts a variable; anything else is an expression.
  function localType() {
    return attempt(() => {
      const t = type()
      if (!isName() || !(is('=', 1) || is(';', 1) || is(':', 1) || is(',', 1))) {
        if (isName() && t.name !== 'return' && peek().line === t.line && (peek(1).line > t.line || peek(1).k === 'end')) return t // "int x" with no semicolon
        throw new JavaError('not a variable', t.line)
      }
      return t
    })
  }

  function statement() {
    const { line } = peek()
    if (is('{')) return block()
    if (accept(';')) return { t: 'block', body: [], line }
    if (accept('if')) {
      expect('(', ' after if')
      const test = expression()
      expect(')')
      return { t: 'if', test, then: statement(), otherwise: accept('else') ? statement() : null, line }
    }
    if (accept('while')) { expect('('); const test = expression(); expect(')'); return { t: 'while', test, body: statement(), line } }
    if (accept('do')) { const body = statement(); expect('while'); expect('('); const test = expression(); expect(')'); expect(';'); return { t: 'do', test, body, line } }
    if (accept('for')) return forLoop(line)
    if (accept('return')) { const value = is(';') || is('}') ? null : expression(); expect(';'); return { t: 'return', value, line } }
    if (accept('throw')) { const value = expression(); expect(';'); return { t: 'throw', value, line } }
    if (accept('break')) { expect(';'); return { t: 'break', line } }
    if (accept('continue')) { expect(';'); return { t: 'continue', line } }
    if (word('yield') && !is('=', 1) && !is('.', 1)) { p++; const value = expression(); expect(';'); return { t: 'yield', value, line } }
    if (accept('try')) return tryStatement(line)
    if (is('switch')) { const s = switchTree(); accept(';'); return { t: 'expression', value: s, line } }
    const marks = modifiers()
    if (startsType()) return { t: 'localClass', cls: typeDeclaration(marks), line }
    const t = localType()
    if (t) return variables(t, line)
    const value = expression()
    if (!['call', 'assign', 'step', 'new'].includes(value.t)) {
      if (isName()) fail(`Unexpected ${peek().v}. Is an operator or a ; missing before it?`)
      fail('This line works out a value but does nothing with it', line, 'Store it in a variable, return it, or call a method on it.')
    }
    expect(';')
    return { t: 'expression', value, line }
  }

  function variables(t, line) {
    const vars = []
    do vars.push({ name: name('a variable name'), value: accept('=') ? initial(t) : null }); while (accept(','))
    expect(';')
    return { t: 'variables', type: t, vars, line }
  }

  function forLoop(line) {
    expect('(', ' after for')
    modifiers()
    const t = localType()
    if (t && is(':', 1)) {
      const id = name('a variable name')
      expect(':')
      const items = expression()
      expect(')')
      return { t: 'forEach', name: id, type: t, items, body: statement(), line }
    }
    const start = t ? variables(t, line) : is(';') ? (p++, null) : { t: 'expression', value: expression(), line, semi: expect(';') }
    const test = is(';') ? null : expression()
    expect(';')
    const step = list(')', expression)
    return { t: 'for', start, test, step, body: statement(), line }
  }

  function tryStatement(line) {
    if (is('(')) fail('try with resources isn’t available here. Use a plain try { }.')
    const body = block()
    const catches = []
    while (accept('catch')) {
      expect('(')
      modifiers()
      const types = [type()]
      while (accept('|')) types.push(type())
      const id = name('a name for the exception')
      expect(')')
      catches.push({ types, name: id, body: block() })
    }
    const last = accept('finally') ? block() : null
    if (!catches.length && !last) fail('try needs a catch or a finally after it', line)
    return { t: 'try', body, catches, last, line }
  }

  function switchTree() {
    const { line } = expect('switch')
    expect('(')
    const value = expression()
    expect(')')
    expect('{')
    const cases = []
    while (!accept('}')) {
      const at = peek().line
      let labels = null
      if (!accept('default')) { expect('case'); labels = [caseLabel()]; while (accept(',')) labels.push(caseLabel()) }
      if (accept('->')) {
        const body = is('{') ? block() : is('throw') ? statement() : (() => { const v = expression(); expect(';'); return { t: 'yield', value: v, line: at, bare: true } })()
        cases.push({ labels, body, arrow: true })
      } else {
        expect(':')
        const body = []
        while (!is('case') && !is('default') && !is('}')) body.push(statement())
        cases.push({ labels, body: { t: 'block', body, line: at }, arrow: false })
      }
    }
    return { t: 'switch', value, cases, line }
  }
  const caseLabel = () => (accept('default') ? { t: 'default' } : ternary())

  function expression() {
    if (isLambda()) return lambda()
    const left = ternary()
    if (peek().k === 'op' && ASSIGN.has(peek().v)) {
      const { v: op, line } = tokens[p++]
      if (!['name', 'field', 'index'].includes(left.t)) fail('The left side of = must be a variable or a field', line)
      return { t: 'assign', op, target: left, value: expression(), line }
    }
    return left
  }

  function isLambda() {
    if (isName() && is('->', 1)) return true
    if (!is('(')) return false
    let depth = 0
    for (let i = p; i < tokens.length; i++) {
      if (tokens[i].k !== 'op') continue
      if (tokens[i].v === '(') depth++
      if (tokens[i].v === ')' && --depth === 0) return tokens[i + 1].v === '->' && tokens[i + 1].k === 'op'
    }
    return false
  }
  function lambda() {
    const { line } = peek()
    let names
    if (accept('(')) {
      names = list(')', () => {
        if (isName() && (is(',', 1) || is(')', 1))) return name('a name')
        type()
        return name('a name')
      })
    } else names = [name('a name')]
    expect('->')
    return { t: 'lambda', names, body: is('{') ? block() : expression(), line }
  }

  function ternary() {
    const test = binary(0)
    if (!is('?')) return test
    const { line } = tokens[p++]
    const yes = isLambda() ? lambda() : ternary()
    expect(':')
    const no = isLambda() ? lambda() : ternary()
    return { t: 'ternary', test, yes, no, line }
  }

  function binary(level) {
    if (level === BINARY.length) return unary()
    let left = binary(level + 1)
    for (;;) {
      const op = peek()
      if (!BINARY[level].includes(op.v) || op.k === 'name' || op.k === 'string') return left
      p++
      if (op.v === 'instanceof') {
        accept('final')
        const target = type()
        left = { t: 'instanceof', value: left, type: target, bind: isName() ? name('a name') : null, line: op.line }
      } else left = { t: 'binary', op: op.v, left, right: binary(level + 1), line: op.line }
    }
  }

  function unary() {
    const { line, v } = peek()
    if (peek().k === 'op') {
      if (v === '!' || v === '-' || v === '+') { p++; return { t: 'unary', op: v, value: unary(), line } }
      if (v === '++' || v === '--') { p++; const target = unary(); return { t: 'step', op: v, target, before: true, line } }
      if (v === '(') {
        const cast = attempt(() => {
          p++
          const t = type()
          expect(')')
          const next = peek()
          const primitive = PRIMITIVES.has(t.name) && !t.dims
          const starts = next.k === 'name' || next.k === 'string' || next.k === 'int' || next.k === 'double' || next.k === 'char' || (next.k === 'op' && (next.v === '(' || next.v === '!')) || (next.k === 'keyword' && ['this', 'new', 'null', 'true', 'false', 'super', 'switch'].includes(next.v))
          if (!starts && !(primitive && (next.v === '-' || next.v === '+'))) throw new JavaError('not a cast', line)
          return { t: 'cast', type: t, value: unary(), line }
        })
        if (cast) return cast
      }
    }
    return postfix(primary())
  }

  const args = () => { expect('('); return list(')', expression) }

  function postfix(start) {
    let node = start
    for (;;) {
      const { line } = peek()
      if (accept('.')) {
        if (is('<')) typeArgs()
        if (accept('class')) { node = { t: 'classLiteral', name: node.name, line }; continue }
        if (accept('new')) fail('Inner class creation isn’t available here')
        const id = accept('this') ? 'this' : name('a method or field name')
        node = is('(') ? { t: 'call', on: node, name: id, args: args(), line: tokens[p - 1].line === line ? line : line } : { t: 'field', on: node, name: id, line }
      } else if (is('[')) { p++; const at = expression(); expect(']'); node = { t: 'index', on: node, at, line } }
      else if (is('++') || is('--')) node = { t: 'step', op: tokens[p++].v, target: node, before: false, line }
      else if (accept('::')) node = { t: 'methodRef', on: node, name: accept('new') ? 'new' : name('a method name'), line }
      else return node
    }
  }

  function primary() {
    const token = peek()
    const { line, k, v } = token
    if (k === 'string') { p++; return { t: 'literal', value: v, line } }
    if (k === 'char') { p++; return { t: 'char', value: v, line } }
    if (k === 'int') {
      p++
      if (!token.long && v > 2147483648) fail(`${v} is too big for an int. Add an L to make it a long.`, line)
      return { t: 'literal', value: v, line }
    }
    if (k === 'double') { p++; return { t: 'double', value: v, line } }
    if (k === 'keyword') {
      if (v === 'true' || v === 'false') { p++; return { t: 'literal', value: v === 'true', line } }
      if (v === 'null') { p++; return { t: 'literal', value: null, line } }
      if (v === 'this') { p++; return is('(') ? { t: 'call', on: null, name: 'this', args: args(), line } : { t: 'this', line } }
      if (v === 'super') { p++; return is('(') ? { t: 'call', on: null, name: 'super', args: args(), line } : { t: 'super', line } }
      if (v === 'switch') return switchTree()
      if (v === 'new') return creation()
      if (PRIMITIVES.has(v)) {
        const t = type()
        if (is('::')) return { t: 'name', name: t.name, array: t.dims, line }
        fail(`Expected a value, but found the type ${v}`, line)
      }
    }
    if (accept('(')) { const inner = expression(); expect(')'); return inner }
    if (k === 'name') {
      // List<String>::new and Trip[]::new are the only places a type stands alone.
      const ref = is('<', 1) || is('[', 1) ? attempt(() => { const t = type(); if (!is('::')) throw new JavaError('no', line); return { t: 'name', name: t.name, array: t.dims, line } }) : null
      if (ref) return ref
      p++
      return is('(') ? { t: 'call', on: null, name: v, args: args(), line } : { t: 'name', name: v, line }
    }
    if (k === 'end') fail('The code stops too early. Is a } missing?', line)
    return fail(is('}') || is(')') || is(';') ? `Something is missing before ${v}` : `Unexpected ${v}`, line)
  }

  function creation() {
    const { line } = expect('new')
    const start = p
    let base = tokens[p++].v
    while (accept('.')) base = name('a class name')
    p = start
    const t = attempt(type) ?? fail(`Expected a class name after new, but found ${peek().v}`, line)
    if (is('[')) {
      p++
      const size = expression()
      expect(']')
      return { t: 'newArray', type: t, size, line }
    }
    if (t.dims) return arrayValues(t)
    if (!is('(')) fail(`Expected ( after new ${base}`, line)
    const values = args()
    if (is('{')) fail('Creating a class on the spot with new … { } isn’t available here. Use a lambda or a named class.')
    return { t: 'new', type: t, args: values, line }
  }

  const imports = []
  const types = []
  if (is('package')) { while (!accept(';')) p++ }
  while (peek().k !== 'end') {
    if (accept(';')) continue
    if (is('import')) {
      const { line } = tokens[p++]
      let path = ''
      while (!is(';')) { if (peek().line !== line) fail('Expected ; at the end of this line', line); path += tokens[p++].v + (is('static') ? ' ' : '') }
      p++
      imports.push(path)
      continue
    }
    const marks = modifiers()
    if (!startsType()) {
      const { k, v } = peek()
      if (k === 'end') fail('An annotation has nothing after it', lastLine())
      if (is('}')) fail('There is one } too many here')
      const meant = k === 'name' && didYouMean(v, ['class', 'record', 'interface', 'enum'])
      fail(isName() || PRIMITIVES.has(v) ? 'Methods and variables must live inside a class' : `Expected a class, but found ${v}`, undefined, meant || (isName() || PRIMITIVES.has(v) ? 'Is there one } too many above this line?' : null))
    }
    types.push(typeDeclaration(marks))
  }
  return { imports, types }
}
