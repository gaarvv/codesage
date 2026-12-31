// Reads the part of Java that the Spring line teaches and turns it into a tree.
// Written by hand so that mistakes get a plain message and a line number.

import { didYouMean } from './values.js'

export class JavaError extends Error {
  constructor(message, line, hint = null) {
    // The parser tries things out, and throws a lot. Nobody ever looks at where in our code that was.
    const limit = Error.stackTraceLimit
    Error.stackTraceLimit = 0
    super(message)
    Error.stackTraceLimit = limit
    this.line = line
    this.hint = hint
  }
}

const PRIMITIVES = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void'])
const MODIFIERS = new Set(['public', 'private', 'protected', 'static', 'final', 'abstract', 'default', 'synchronized', 'transient', 'volatile', 'sealed'])
/** Library classes with others inside, which are only known by both names. */
const WITH_PARTS = new Set(['HttpClientErrorException', 'HttpServerErrorException'])
const KEYWORDS = new Set([...PRIMITIVES, ...MODIFIERS, 'class', 'interface', 'enum', 'extends', 'implements', 'return', 'if', 'else', 'for', 'while', 'do', 'new', 'throw', 'throws', 'try', 'catch', 'finally', 'switch', 'case', 'break', 'continue', 'this', 'super', 'null', 'true', 'false', 'instanceof', 'import', 'package'])
// >> isn't here: in List<List<String>> the same two signs close two lists.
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
      const other = /^0([xX][\da-fA-F_]+|[bB][01_]+)([lL]?)/.exec(code.slice(i)) // 0xff and 0b101. They fill all bits, so big ones are negative.
      if (other) {
        const v = BigInt(`0${other[1].replaceAll('_', '')}`)
        out.push({ k: 'int', v: Number(BigInt.asIntN(other[2] ? 64 : 32, v)), long: !!other[2], line })
        i += other[0].length
        continue
      }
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
    out.push({ k: 'op', v: op, line, at: i })
    i += op.length
  }
  out.push({ k: 'end', v: 'the end of the code', line })
  return out
}

const BINARY = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>=', 'instanceof'], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%']]
const SHIFTS = BINARY.findIndex(ops => ops.includes('<<'))
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '|=', '&=', '^=', '<<=', '>>=', '>>>='])

/** `firstLine` is the number of the first line, for code that follows other files. */
export function parse(code, firstLine = 1) {
  const tokens = tokenize(code, firstLine)
  let p = 0
  let inside = null // the class whose body is being read
  const inner = [] // classes inside classes and methods, and where their names count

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
    let within = null
    if (peek().k === 'keyword' && PRIMITIVES.has(peek().v)) base = tokens[p++].v
    else {
      base = name('a type')
      while (is('.') && isName(1)) { p++; within = base; base = name('a type') }
      if (WITH_PARTS.has(within)) { base = `${within}.${base}`; within = null } // HttpClientErrorException.NotFound
    }
    const args = is('<') ? typeArgs() : []
    let dims = 0
    while (is('[') && is(']', 1)) { p += 2; dims++ }
    return { name: base, args, dims, line, ...(within && { within }) }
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
      if (accept('extends')) { args.at(-1).bound = type(); while (accept('&')) type() }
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
      else if (word('non') && is('-', 1) && is('sealed', 2)) { p += 3; mods.add('non-sealed') }
      else return { mods, annotations }
    }
  }

  function params() {
    expect('(')
    return list(')', () => {
      const { mods, annotations } = modifiers()
      const t = type()
      const many = Boolean(accept('...'))
      return { name: name('a parameter name'), type: many ? { ...t, dims: t.dims + 1 } : t, many, annotations, fixed: mods.has('final'), line: t.line }
    })
  }

  const newClass = (kind, id, more) => ({ t: 'class', kind, name: id, mods: new Set(), annotations: [], outer: inside, supers: [], parent: null, fields: [], methods: [], constructors: [], nested: [], components: null, constants: [], setup: [], ...more })
  const throwing = () => { const out = []; if (accept('throws')) do out.push(type()); while (accept(',')); return out }

  function typeDeclaration({ mods, annotations }) {
    const label = Boolean(accept('@')) // @interface Timed { }
    const { line, v: kind } = tokens[p++]
    const cls = newClass(kind, name(label ? 'the annotation’s name' : `the ${kind} name`), { mods, annotations, line, ...(label && { label }) })
    if (is('<')) { cls.bounds = typeArgs(); cls.typeParams = cls.bounds.map(t => t.name) }
    if (kind === 'record') cls.components = params()
    if (accept('extends')) {
      if (kind === 'interface') do cls.supers.push(type()); while (accept(','))
      else cls.parent = type()
    }
    if (accept('implements')) do cls.supers.push(type()); while (accept(','))
    if (word('permits')) { p++; cls.permits = []; do cls.permits.push(type()); while (accept(',')) }
    classBody(cls, () => {
      if (kind !== 'enum') return
      while (isName()) {
        const constant = { line: peek().line, name: name('a constant'), args: accept('(') ? list(')', expression) : [] }
        // A constant with a body of its own is an object of a small class that extends the enum.
        if (is('{')) constant.body = classBody(newClass('enum', cls.name, { line: constant.line, outer: cls, parent: { name: cls.name, args: [], dims: 0 }, spot: true }))
        cls.constants.push(constant)
        if (!accept(',')) break
      }
      if (!is('}')) expect(';')
    })
    return cls
  }

  function classBody(cls, first = () => {}) {
    expect('{', ` to open ${cls.name}`)
    const before = inside
    inside = cls
    first()
    while (!is('}')) {
      if (peek().k === 'end') fail(`${cls.name} is never closed. Add a } at the end.`, cls.line)
      member(cls)
    }
    p++
    inside = before
    return cls
  }

  const startsType = () => is('class') || is('interface') || is('enum') || (is('@') && is('interface', 1)) || (word('record') && isName(1) && (is('(', 2) || is('<', 2)))

  function member(cls) {
    if (accept(';')) return
    const marks = modifiers()
    const { line } = peek()
    if (startsType()) { const made = typeDeclaration(marks); cls.nested.push(made); inner.push({ cls: made, within: cls }); return }
    if (is('{')) { cls.setup.push({ t: 'setup', mods: marks.mods, body: block(), line }); return }
    const generics = is('<') ? typeArgs().map(t => t.name) : []
    if (isName() && peek().v === cls.name && (is('(', 1) || (cls.kind === 'record' && is('{', 1)))) {
      p++
      const compact = is('{')
      const args = compact ? cls.components : params()
      cls.constructors.push({ name: cls.name, params: args, compact, throws: throwing(), body: block(), ...marks, line })
      return
    }
    if (isName() && is('(', 1)) fail(`${peek().v} has no return type`, line, `Write the type it gives back before the name, like String ${peek().v}( … ), or void if it gives back nothing.`)
    const returns = type()
    const id = name(is('(', 0) ? 'a name' : 'a method or field name')
    if (is('(')) {
      const method = { name: id, returns, params: params(), generics, ...marks, line, body: null, owner: cls }
      method.throws = throwing()
      if (cls.label && accept('default')) method.fallback = annotationValue()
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
      const made = { name: field, type: returns, value: accept('=') ? initial(returns) : null, ...marks, line }
      cls.fields.push(made)
      cls.setup.push(made)
      field = null
    } while (accept(','))
    expect(';')
  }

  const initial = t => (is('{') ? arrayValues(t) : expression())
  /** { 1, 2, 3 }, where `t` is the type of the whole array. */
  function arrayValues(t) {
    const { line } = expect('{')
    const each = { ...t, dims: Math.max(0, t.dims - 1) }
    return { t: 'newArray', type: each, items: list('}', () => (is('{') ? arrayValues(each) : expression())), line }
  }

  function block() {
    const open = expect('{')
    const body = []
    while (!is('}')) {
      if (peek().k === 'end') fail('This { is never closed. Add a matching }', open.line)
      body.push(statement())
    }
    p++
    const made = { t: 'block', body, line: open.line }
    for (const s of body) if (s.t === 'localClass') inner.push({ cls: s.cls, within: made })
    return made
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
    if (is('break') || is('continue')) { const { v } = tokens[p++]; const label = isName() ? tokens[p++].v : null; expect(';'); return { t: v, label, line } }
    if (isName() && is(':', 1)) { const label = name('a label'); p++; return { t: 'label', name: label, body: statement(), line } }
    if (word('yield') && !is('=', 1) && !is('.', 1)) { p++; const value = expression(); expect(';'); return { t: 'yield', value, line } }
    if (accept('try')) return tryStatement(line)
    if (is('switch')) { const s = switchTree(); s.alone = true; accept(';'); return { t: 'expression', value: s, line } }
    if (is('synchronized')) {
      p++
      expect('(', ' after synchronized')
      const on = expression()
      expect(')')
      return { t: 'synchronized', on, body: block(), line }
    }
    const marks = modifiers()
    if (startsType()) return { t: 'localClass', cls: Object.assign(typeDeclaration(marks), { local: true }), line }
    const t = localType()
    if (t) return variables(t, line, marks.mods.has('final'))
    const value = expression()
    if (!['call', 'assign', 'step', 'new'].includes(value.t)) {
      if (isName()) fail(`Unexpected ${peek().v}. Is an operator or a ; missing before it?`)
      fail('This line works out a value but does nothing with it', line, 'Store it in a variable, return it, or call a method on it.')
    }
    expect(';')
    return { t: 'expression', value, line }
  }

  /** `fixed` means that they were written with final. */
  function variables(t, line, fixed) {
    const vars = []
    do vars.push({ name: name('a variable name'), value: accept('=') ? initial(t) : null }); while (accept(','))
    expect(';')
    return { t: 'variables', type: t, vars, fixed, line }
  }

  function forLoop(line) {
    expect('(', ' after for')
    const { mods } = modifiers()
    const t = localType()
    if (t && is(':', 1)) {
      const id = name('a variable name')
      expect(':')
      const items = expression()
      expect(')')
      return { t: 'forEach', name: id, type: t, items, fixed: mods.has('final'), body: statement(), line }
    }
    const start = t ? variables(t, line) : is(';') ? (p++, null) : { t: 'expression', value: expression(), line, semi: expect(';') }
    const test = is(';') ? null : expression()
    expect(';')
    const step = list(')', expression)
    return { t: 'for', start, test, step, body: statement(), line }
  }

  function tryStatement(line) {
    const opened = []
    if (accept('(')) {
      do {
        modifiers()
        const at = peek().line
        const t = localType()
        if (!t) fail('Open something in the brackets of try, like var pool = …')
        const id = name('a name for what you open')
        expect('=')
        opened.push({ t: 'using', name: id, decl: { t: 'variables', type: t, vars: [{ name: id, value: expression() }], fixed: true, line: at }, line: at })
      } while (accept(';') && !is(')'))
      expect(')')
    }
    const inside = block()
    const body = opened.reduceRight((within, u) => ({ t: 'block', body: [{ ...u, body: within }], line }), inside)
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
    if (!catches.length && !last && !opened.length) fail('try needs a catch or a finally after it', line)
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
      let when = null
      if (!accept('default')) {
        expect('case')
        labels = [caseLabel()]
        while (accept(',')) labels.push(caseLabel())
        if (word('when')) { p++; when = ternary() }
      }
      if (accept('->')) {
        const body = is('{') ? block() : is('throw') ? statement() : (() => { const v = expression(); expect(';'); return { t: 'yield', value: v, line: at, bare: true } })()
        cases.push({ labels, when, body, arrow: true })
      } else {
        expect(':')
        const body = []
        while (!is('case') && !is('default') && !is('}')) body.push(statement())
        cases.push({ labels, when, body: { t: 'block', body, line: at }, arrow: false })
      }
    }
    return { t: 'switch', value, cases, line }
  }
  const caseLabel = () => (accept('default') ? { t: 'default' } : attempt(() => { const found = pattern(); if (!found.bind && !found.parts) throw new JavaError('a plain value', found.line); return found }) ?? ternary())
  /** Circle c, or Circle(double r): is it one, and what is in it? */
  function pattern() {
    accept('final')
    const t = type()
    const parts = is('(') ? (p++, list(')', pattern)) : null
    return { t: 'pattern', type: t, parts, bind: isName() && !word('when') ? name('a name') : null, line: t.line }
  }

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

  /** Two or three > in a row, without a space between them. */
  const shift = () => { let n = 0; while (is('>', n) && peek(n).at === peek().at + n) n++; return n > 1 ? '>'.repeat(n) : null }
  function binary(level) {
    if (level === BINARY.length) return unary()
    let left = binary(level + 1)
    for (;;) {
      const { k, v, line } = peek()
      const op = level === SHIFTS ? shift() ?? v : v
      if (!BINARY[level].includes(op) || k === 'name' || k === 'string') return left
      p += level === SHIFTS && op[0] === '>' ? op.length : 1
      if (op === 'instanceof') left = { ...pattern(), t: 'instanceof', value: left, line }
      else left = { t: 'binary', op, left, right: binary(level + 1), line }
    }
  }

  function unary() {
    const { line, v } = peek()
    if (peek().k === 'op') {
      if (v === '!' || v === '-' || v === '+' || v === '~') { p++; return { t: 'unary', op: v, value: unary(), line } }
      if (v === '++' || v === '--') { p++; const target = unary(); return { t: 'step', op: v, target, before: true, line } }
      if (v === '(') {
        const cast = attempt(() => {
          p++
          const t = type()
          expect(')')
          const next = peek()
          const primitive = PRIMITIVES.has(t.name) && !t.dims
          const starts = next.k === 'name' || next.k === 'string' || next.k === 'int' || next.k === 'double' || next.k === 'char' || (next.k === 'op' && (next.v === '(' || next.v === '!' || next.v === '~')) || (next.k === 'keyword' && ['this', 'new', 'null', 'true', 'false', 'super', 'switch'].includes(next.v))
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
        if (accept('class')) { node = { t: 'classLiteral', name: WITH_PARTS.has(node.on?.name) ? `${node.on.name}.${node.name}` : node.name, line }; continue }
        if (accept('new')) fail('Inner class creation isn’t available here')
        if (is('this') || is('super')) { node = { t: tokens[p++].v, of: node.name, line }; continue } // Outer.this, Greeter.super
        const id = name('a method or field name')
        node = is('(') ? { t: 'call', on: node, name: id, args: args(), line } : { t: 'field', on: node, name: id, line }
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
      return { t: 'literal', value: v, long: token.long, line }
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
        if (is('.') && is('class', 1)) { p += 2; return { t: 'classLiteral', name: t.name, array: t.dims, line } }
        fail(`Expected a value, but found the type ${v}`, line)
      }
    }
    if (accept('(')) { const inner = expression(); expect(')'); return inner }
    if (k === 'name') {
      // List<String>::new and Trip[]::new are the only places a type stands alone.
      const ref = is('<', 1) || is('[', 1) ? attempt(() => { const t = type(); if (is('.') && is('class', 1)) { p += 2; return { t: 'classLiteral', name: t.name, array: t.dims, line } } if (!is('::')) throw new JavaError('no', line); return { t: 'name', name: t.name, array: t.dims, line } }) : null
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
      const sizes = []
      let open = 0
      while (accept('[')) if (accept(']')) open++; else { sizes.push(expression()); expect(']') }
      return { t: 'newArray', type: { ...t, dims: open }, sizes, line }
    }
    if (t.dims) return arrayValues(t)
    if (!is('(')) fail(`Expected ( after new ${base}`, line)
    const values = args()
    if (!is('{')) return { t: 'new', type: t, args: values, line }
    const at = inside ?? { spots: 0, name: '' }
    at.spots = (at.spots ?? 0) + 1
    return { t: 'new', type: t, args: values, body: classBody(newClass('class', `${at.name}$${at.spots}`, { line, parent: t, spot: true, local: true })), line }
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
  return { imports, types, inner }
}

/** Reads several files as one program. Each knows the number of its first line. */
export function parseAll(files) {
  const all = files.map(f => parse(f.code, f.line))
  const program = { imports: all.flatMap(a => a.imports), types: all.flatMap(a => a.types) }
  separate(program.types, all.flatMap(a => a.inner))
  for (const [outer, made] of Object.entries(BUILDERS)) if (files.some(f => f.code.includes(`${outer}.Builder`)) && !program.types.some(c => c.name === outer)) partOf(program.types, outer, made)
  return program
}
/** Health.Builder and the like, which come from a library: they go by a name of their own in here. */
const BUILDERS = { Health: 'HealthBuilder', RestClient: 'RestClientBuilder' }
function partOf(types, outer, made) {
  const seen = new Set()
  const walk = n => {
    if (!n || typeof n !== 'object' || seen.has(n)) return
    seen.add(n)
    if (n.within === outer && n.name === 'Builder' && 'dims' in n) Object.assign(n, { name: made, within: undefined })
    for (const [k, v] of Object.entries(n)) if (k !== 'outer' && k !== 'owner') walk(v)
  }
  walk(types)
}

/**
 * Two classes may each have a Node of their own. Everything after this finds classes by
 * name, so the second Node gets another name, wherever that one is meant. `shown` keeps the old one.
 * An Entry always gets one, because Map has an Entry, too.
 */
function separate(types, inner) {
  const taken = new Set([...types.map(c => c.name), 'Entry'])
  const rename = (root, from, to, fits) => {
    const seen = new Set()
    const walk = n => {
      if (!n || typeof n !== 'object' || n instanceof Set || seen.has(n)) return
      seen.add(n)
      if (n.name === from && fits(n)) n.name = to
      for (const [k, v] of Object.entries(n)) if (k !== 'outer' && k !== 'owner') walk(v)
    }
    walk(root)
  }
  for (const { cls, within } of inner) {
    const { name } = cls
    if (!taken.has(name)) { taken.add(name); continue }
    let n = 2
    while (taken.has(`${name}$${n}`)) n++
    const other = `${name}$${n}`
    taken.add(other)
    const isType = x => 'dims' in x || x.t === 'name' || x.t === 'classLiteral'
    rename(within, name, other, x => x === cls || (isType(x) && (!x.within || x.within === within.name)))
    if (within.t === 'class') rename(types, name, other, x => 'dims' in x && x.within === within.name)
    Object.assign(cls, { name: other, shown: name })
    for (const c of cls.constructors) c.name = other
  }
}
