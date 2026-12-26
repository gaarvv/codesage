// Runs a parsed Java program by walking its tree.
import { JavaError } from './parser.js'
import { createLibrary } from './library.js'
import { installTime, TIME_TYPES } from './time.js'
import { Chr, ClassRef, Dbl, didYouMean, EXCEPTIONS, isNumber, JArray, JEntry, JList, JMap, JObj, JOptional, JSet, JStream, Native, num, showType, Thrown, typeName } from './values.js'

const WHOLE = new Set(['int', 'long', 'short', 'byte', 'Integer', 'Long', 'Short', 'Byte'])
const PRIMITIVE = new Set(['int', 'long', 'short', 'byte', 'double', 'float', 'boolean', 'char'])
const LIBRARY_OBJECTS = new Set([...TIME_TYPES, 'ResponseEntity', 'HttpStatus', 'ProblemDetail', 'URI', 'AtomicLong', 'AtomicInteger', 'StringBuilder', 'Logger'])
const COLLECTIONS = { List: JList, ArrayList: JList, Set: JSet, HashSet: JSet, Map: JMap, HashMap: JMap, Optional: JOptional, Stream: JStream, Entry: JEntry }
const JAVA_LANG = new Set(['Throwable', 'Exception', 'RuntimeException', 'IllegalArgumentException', 'IllegalStateException', 'NullPointerException', 'UnsupportedOperationException', 'ArithmeticException', 'ClassCastException', 'IndexOutOfBoundsException', 'NumberFormatException'])

export function createRuntime(program) {
  const logs = []
  const classes = new Map()
  const rt = { logs, classes, intercept: null, extraMethods: {}, extraStatics: {}, extraConstants: {}, extraConstruct: {}, extraCalls: {}, also: {} }
  let hashes = 0

  // ---- Classes ----
  for (const [name, parent] of Object.entries({ ...EXCEPTIONS, IllegalFormatConversionException: 'IllegalArgumentException' })) {
    classes.set(name, { name, kind: 'class', parentName: parent, supers: [], annotations: [], mods: new Set(['public']), fields: [], methods: [], constructors: [], constants: [], native: true })
  }
  const declare = cls => {
    const clash = classes.get(cls.name)
    if (clash && !clash.native) throw new JavaError(`There are two classes called ${cls.name}`, cls.line)
    classes.set(cls.name, cls)
    cls.parentName = cls.parent?.name ?? null
    cls.statics = Object.create(null)
    cls.nested.forEach(declare)
  }
  program.types.forEach(declare)

  const parentOf = cls => (cls.parentName ? classes.get(cls.parentName) : null)
  const chain = cls => { const out = []; for (let c = cls; c; c = parentOf(c)) out.push(c); return out }
  const interfacesOf = cls => chain(cls).flatMap(c => c.supers ?? []).flatMap(t => { const i = classes.get(t.name); return i ? [i, ...interfacesOf(i)] : [{ name: t.name, methods: [], supers: [] }] })
  const isA = (cls, name) => name === 'Object' || chain(cls).some(c => c.name === name) || interfacesOf(cls).some(i => i.name === name)
  const top = cls => { let c = cls; while (c?.outer) c = c.outer; return c }

  // ---- Exceptions ----
  function makeException(name, message = null, more = {}) {
    const obj = new JObj(classes.get(name))
    return Object.assign(obj, { message, cause: null }, more)
  }
  const throwObject = (obj, line) => { throw new Thrown(obj ?? makeException('NullPointerException'), line ?? rt.line) }
  const raise = (name, message, hint = null) => throwObject(makeException(name, message, { hint }))

  // ---- Java equality, order, printing ----
  function equals(a, b) {
    if (a === b) return true
    if (a === null || b === null || a === undefined || b === undefined) return false
    if (a instanceof Dbl && b instanceof Dbl) return a.v === b.v
    if (a instanceof Chr && b instanceof Chr) return a.v === b.v
    if (a instanceof JObj) {
      const own = findMethods(a.cls, 'equals').find(m => m.params.length === 1)
      if (own) return invokeMethod(a, own, [b])
      return a.cls.kind === 'record' && b instanceof JObj && a.cls === b.cls && a.cls.components.every(c => equals(a.f[c.name], b.f[c.name]))
    }
    if (a.constructor !== b.constructor) return false
    if (a instanceof Native) return a.same !== undefined && a.same === b.same
    if (a instanceof JList) return a.items.length === b.items.length && a.items.every((v, i) => equals(v, b.items[i]))
    if (a instanceof JOptional) return equals(a.value, b.value)
    if (a instanceof JEntry) return equals(a.key, b.key) && equals(a.value, b.value)
    if (a instanceof JSet) return a.data.size === b.data.size && [...a.data.keys()].every(k => b.data.has(k))
    if (a instanceof JMap) return a.data.size === b.data.size && [...a.data].every(([k, e]) => b.data.has(k) && equals(e.value, b.data.get(k).value))
    return false
  }
  /** Text that is the same for equal values. Maps and sets use it like a hash code. */
  function key(v) {
    if (v === null) return 'null'
    if (typeof v !== 'object') return `${typeof v}:${v}`
    if (v instanceof Dbl || v instanceof Chr) return `${v.constructor.name}:${v.v}`
    if (v instanceof JList) return `[${v.items.map(key)}]`
    if (v instanceof Native && v.same !== undefined) return v.same
    if (v instanceof JObj) {
      const own = findMethods(v.cls, 'hashCode')[0]
      if (own) return `${v.cls.name}#${invokeMethod(v, own, [])}`
      if (v.cls.kind === 'record') return `${v.cls.name}(${v.cls.components.map(c => key(v.f[c.name]))})`
    }
    return `@${(v.hash ??= ++hashes)}`
  }
  function compare(a, b) {
    if (a === null || b === null) raise('NullPointerException', 'Can’t compare with null')
    if (isNumber(a) && isNumber(b)) return Math.sign(num(a) - num(b))
    if (typeof a === 'string') return a < b ? -1 : a > b ? 1 : 0
    if (typeof a === 'boolean') return Number(a) - Number(b)
    if (a instanceof JObj && a.cls.kind === 'enum') return a.ordinal - b.ordinal
    if (a instanceof Native && a.rank !== undefined) return Math.sign(a.rank - b.rank)
    if (a instanceof JObj && findMethods(a.cls, 'compareTo').length) return num(invoke(a, 'compareTo', [b]))
    return raise('ClassCastException', `class ${typeName(a)} cannot be cast to class java.lang.Comparable`)
  }
  function showDouble(v) {
    if (Number.isInteger(v) && Math.abs(v) < 1e7) return v.toFixed(1)
    if (Number.isNaN(v)) return 'NaN'
    if (!Number.isFinite(v)) return v > 0 ? 'Infinity' : '-Infinity'
    if (Math.abs(v) >= 1e7) { const [m, e] = v.toExponential().split('e'); return `${m.includes('.') ? m : `${m}.0`}E${Number(e)}` }
    return String(v)
  }
  function str(v) {
    if (v === undefined) throw new JavaError('A void method gives back nothing, so there is no value to use here', rt.line)
    if (v === null) return 'null'
    if (v instanceof Dbl) return showDouble(v.v)
    if (v instanceof Chr) return v.v
    if (v instanceof JList || v instanceof JSet) return `[${library.itemsOf(v).map(str).join(', ')}]`
    if (v instanceof JMap) return `{${library.mapEntries(v).map(str).join(', ')}}`
    if (v instanceof JEntry) return `${str(v.key)}=${str(v.value)}`
    if (v instanceof JOptional) return v.value === null ? 'Optional.empty' : `Optional[${str(v.value)}]`
    if (v instanceof JObj) {
      const own = findMethods(v.cls, 'toString')[0]
      if (own) return invokeMethod(v, own, [])
      if (v.cls.kind === 'enum') return v.name
      if (v.cls.kind === 'record') return `${v.cls.name}[${v.cls.components.map(c => `${c.name}=${str(v.f[c.name])}`).join(', ')}]`
      if (isA(v.cls, 'Throwable')) return `${JAVA_LANG.has(v.cls.name) ? 'java.lang.' : ''}${v.cls.name}${v.message == null ? '' : `: ${v.message}`}`
      return `${v.cls.name}@${(v.hash ??= ++hashes).toString(16)}`
    }
    if (v instanceof Native) return v.text ?? v.show?.() ?? (('value' in v) ? str(v.value) : v.type)
    if (typeof v === 'object') return `${typeName(v)}@1f`
    return String(v)
  }
  /** Anything that can be called like a lambda. */
  function fn(v) {
    if (typeof v === 'function') return v
    if (v === null) raise('NullPointerException', 'The function is null')
    if (v instanceof JObj) return (...a) => invokeMethod(v, v.cls.methods.find(m => m.params.length === a.length && m.body), a)
    throw new JavaError(`${typeName(v)} can’t be used as a function here`, rt.line)
  }

  Object.assign(rt, { raise, throwObject, makeException, equals, key, compare, str, fn, isA, chain, interfacesOf, log: (level, text) => { if (logs.length < 200) logs.push({ level, text }) } })
  const library = (rt.library = createLibrary(rt))
  rt.time = installTime(rt)

  // ---- Types ----
  function mismatch(v, type, line) {
    if (v instanceof Native && v.type === 'BodyBuilder') throw new JavaError('This ResponseEntity isn’t finished', line, 'End it with .build(), or .body( … ) to send something.')
    if (type.name === 'ResponseEntity') throw new JavaError(`${typeName(v)} can’t be used where ${showType(type)} is needed`, line, 'Wrap it: ResponseEntity.ok( … ).')
    throw new JavaError(`${typeName(v)} can’t be used where ${showType(type)} is needed`, line, 'Java checks that every value has the declared type.')
  }
  function fits(v, type) {
    if (type.dims) return v === null || v instanceof JArray
    const t = type.name
    if (v === null) return !PRIMITIVE.has(t)
    if (WHOLE.has(t)) return typeof v === 'number' || (v instanceof Chr && t === 'int')
    if (t === 'double' || t === 'float') return isNumber(v)
    if (t === 'Double' || t === 'Float') return v instanceof Dbl
    if (t === 'boolean' || t === 'Boolean') return typeof v === 'boolean'
    if (t === 'String') return typeof v === 'string'
    if (t === 'char' || t === 'Character') return v instanceof Chr
    if (COLLECTIONS[t]) return v instanceof COLLECTIONS[t]
    const cls = classes.get(t)
    if (!cls && (LIBRARY_OBJECTS.has(t) || rt.libraryTypes?.has(t))) {
      if (v instanceof Native) return v.type === t || Boolean(rt.also[v.type]?.includes(t))
      return v instanceof JObj ? isA(v.cls, t) : typeof v === 'function' && Boolean(rt.functional?.has(t))
    }
    if (cls) return v instanceof JObj ? isA(v.cls, t) : typeof v === 'function' && cls.kind === 'interface'
    return true
  }
  function coerce(v, type, line) {
    if (!type || type.name === 'var') return v
    if (v === undefined) throw new JavaError('A void method gives back nothing, so there is no value to use here', line)
    if (v === null && PRIMITIVE.has(type.name) && !type.dims) raise('NullPointerException', `Can’t turn null into ${type.name}`)
    if (!fits(v, type)) {
      if (v instanceof Dbl && WHOLE.has(type.name)) throw new JavaError(`A double can’t go into ${type.name} without losing its decimals`, line, `Convert it on purpose with (${type.name}), or declare a double.`)
      mismatch(v, type, line)
    }
    if ((type.name === 'double' || type.name === 'float') && !type.dims && !(v instanceof Dbl)) return new Dbl(num(v))
    if (typeof v === 'function') return withDefaults(v, classes.get(type.name))
    if (type.name === 'int' && v instanceof Chr) return num(v)
    if (type.name === 'int' && typeof v === 'number') return v | 0 // past 2147483647 an int starts again at the bottom
    return v
  }
  /** A lambda for one of the learner's interfaces also gets that interface's default methods. */
  function withDefaults(f, face) {
    const abstract = face?.kind === 'interface' && [face, ...interfacesOf(face)].flatMap(i => i.methods).find(m => !m.body)
    if (!abstract || !findMethods(face, abstract.name).length || ![face, ...interfacesOf(face)].some(i => i.methods.some(m => m.body && !m.mods?.has('static')))) return f
    const cls = { name: `${face.name}Lambda`, kind: 'class', supers: [{ name: face.name, args: [] }], annotations: [], mods: new Set(), fields: [], constructors: [], constants: [], nested: [], methods: [], statics: {}, ready: true }
    cls.methods.push({ ...abstract, owner: cls, body: { t: 'block', body: [] }, run: f })
    return new JObj(cls)
  }
  const blank = type => {
    if (type.dims) return null
    if (WHOLE.has(type.name) && PRIMITIVE.has(type.name)) return 0
    return { double: new Dbl(0), float: new Dbl(0), boolean: false, char: new Chr('\0') }[type.name] ?? null
  }

  // ---- Methods and construction ----
  function findMethods(cls, name) {
    const out = []
    for (const c of [...chain(cls), ...interfacesOf(cls)]) for (const m of c.methods) if (m.name === name && (m.body || c.kind === 'interface') && !out.some(o => o.params.length === m.params.length && o.params.every((p, i) => showType(p.type) === showType(m.params[i].type)))) out.push(m)
    return out
  }
  const takes = (m, args) => (m.params.at(-1)?.many ? args.length >= m.params.length - 1 : m.params.length === args.length)
  function pick(options, args, what, line) {
    const sized = options.filter(m => takes(m, args))
    if (!sized.length) {
      const wanted = options[0].params.map(p => `${showType(p.type)} ${p.name}`).join(', ')
      throw new JavaError(`${what} needs ${options[0].params.length ? `(${wanted})` : 'no values'}, but was given ${args.length}`, line)
    }
    const match = sized.find(m => m.params.every((p, i) => p.many || fits(args[i], p.type)))
    if (match) return match
    const at = sized[0].params.findIndex((p, i) => !fits(args[i], p.type))
    throw new JavaError(`${what} needs ${showType(sized[0].params[at].type)} for ${sized[0].params[at].name}, but was given ${typeName(args[at])}`, line)
  }
  function bind(params, args, env, line) {
    params.forEach((p, i) => {
      const value = p.many ? (args.length === params.length && args[i] instanceof JArray ? args[i] : new JArray(args.slice(i))) : coerce(args[i], p.type, line)
      env.vars.set(p.name, { value, type: p.type })
    })
  }
  const scope = (parent, over = {}) => ({ vars: new Map(), parent, self: parent?.self ?? null, cls: parent?.cls ?? null, ...over })

  let depth = 0
  function invokeMethod(self, method, args, line) {
    if (!method.body) {
      if (self?.cls.kind === 'record' && method.name in self.f) return self.f[method.name]
      if (self?.handler) return self.handler(method.name, args, method)
      throw new JavaError(`${method.name} has no body to run`, line ?? method.line)
    }
    if (method.run) return method.run(...args)
    if (++depth > 250) { depth = 0; raise('StackOverflowError', null, 'A method keeps calling itself and never stops.') }
    const env = scope(null, { self, cls: method.owner })
    bind(method.params, args, env, line)
    const before = rt.line
    try {
      const done = exec(method.body, env)
      const value = done?.k === 'return' ? done.v : undefined
      if (method.returns.name === 'void') return undefined
      return method.generics.includes(method.returns.name) ? value : coerce(value, method.returns, done?.line ?? method.line)
    } finally { depth--; rt.line = before }
  }

  function initFields(obj, cls, env) {
    for (const f of cls.fields) if (!f.mods.has('static') && cls.kind !== 'interface') obj.f[f.name] = f.value ? undefined : blank(f.type)
    for (const f of cls.fields) if (!f.mods.has('static') && f.value) obj.f[f.name] = coerce(evaluate(f.value, env, f.type), f.type, f.line)
  }
  function construct(cls, args, line = rt.line) {
    if (cls.native) return makeNativeException(cls, args)
    if (cls.kind === 'interface') throw new JavaError(`${cls.name} is an interface, so it can’t be created with new`, line)
    if (cls.mods.has('abstract')) throw new JavaError(`${cls.name} is abstract, so it can’t be created with new`, line)
    const obj = new JObj(cls)
    build(obj, cls, args, line)
    return obj
  }
  function makeNativeException(cls, args) {
    const special = rt.extraConstruct[cls.name]
    if (special) return special(...args)
    const [message = null, cause = null] = args[0] instanceof JObj ? [str(args[0]), args[0]] : args
    return makeException(cls.name, message, { cause })
  }
  function build(obj, cls, args, line) {
    if (cls.native) { const base = makeNativeException(cls, args); Object.assign(obj, { message: base.message, cause: base.cause, status: base.status }); return }
    const env = scope(null, { self: obj, cls })
    const parent = parentOf(cls)
    const canonical = cls.kind === 'record' ? { params: cls.components, compact: true, body: { t: 'block', body: [] }, name: cls.name } : null
    const options = cls.constructors.length ? [...cls.constructors] : canonical ? [] : [{ params: [], body: { t: 'block', body: [] }, name: cls.name }]
    if (canonical && !options.some(c => c.compact || c.params.length === cls.components.length)) options.push(canonical)
    const chosen = pick(options, args, `new ${cls.name}`, line)
    bind(chosen.params, args, env, line)
    const [first, ...rest] = chosen.body.body
    const call = first?.t === 'expression' && first.value.t === 'call' && !first.value.on && ['this', 'super'].includes(first.value.name) ? first.value : null
    if (call?.name === 'this') build(obj, cls, call.args.map(a => evaluate(a, env)), call.line)
    else {
      if (parent) build(obj, parent, call ? call.args.map(a => evaluate(a, env)) : [], line)
      initFields(obj, cls, env)
    }
    exec({ t: 'block', body: call ? rest : chosen.body.body }, env)
    if (chosen.compact) for (const c of cls.components) obj.f[c.name] = env.vars.get(c.name).value
    if (cls.kind !== 'record') obj.ready = true
  }

  function checkAccess(member, owner, env, name, line) {
    if (member.mods.has('private') && top(owner) !== top(env?.cls)) throw new JavaError(`${name} is private to ${owner.name}`, line, 'Call one of its public methods instead.')
  }

  function invoke(target, name, args, line = rt.line, env = null) {
    rt.line = line
    if (target === undefined) throw new JavaError(`A void method gives back nothing, so .${name}() has nothing to run on`, line)
    if (target === null) raise('NullPointerException', `Can’t call ${name}() because the value is null`)
    if (target instanceof ClassRef) return invokeStatic(target, name, args, line, env)
    if (typeof target === 'function') return name in library.lambdaMethods ? library.lambdaMethods[name](target, ...args) : target(...args)
    if (target instanceof JObj) {
      const options = findMethods(target.cls, name)
      if (options.length) {
        const method = pick(options, args, `${target.cls.name}.${name}`, line)
        checkAccess(method, method.owner, env, `${name}()`, line)
        const go = () => invokeMethod(target, method, args, line)
        // A bean's own call to itself skips Spring, exactly as it does in real life.
        return rt.intercept && env?.self !== target ? rt.intercept(target, method, go, args) : go()
      }
      if (target.handler?.knows(name)) return target.handler(name, args, null)
      if (target.cls.kind === 'record' && !args.length && target.cls.components.some(c => c.name === name)) return target.f[name]
      if (target.cls.kind === 'enum') { if (name === 'name') return target.name; if (name === 'ordinal') return target.ordinal; if (name === 'compareTo') return compare(target, args[0]) }
      if (isA(target.cls, 'Throwable')) {
        if (name === 'getMessage' || name === 'getLocalizedMessage') return target.message ?? null
        if (name === 'getCause') return target.cause ?? null
        if (name === 'printStackTrace') return void rt.log('error', str(target))
        const more = rt.extraMethods[target.cls.name]?.[name]
        if (more) return more(target, ...args)
      }
    }
    if (name === 'equals') return equals(target, args[0])
    if (name === 'toString') return str(target)
    if (name === 'hashCode') return [...key(target)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0)
    if (name === 'getClass') return new ClassRef(typeName(target), target.cls)
    if (target instanceof JObj) {
      const known = [...chain(target.cls).flatMap(c => c.methods.map(m => m.name)), ...(target.cls.components ?? []).map(c => c.name), ...(target.handler?.names ?? [])]
      const field = chain(target.cls).some(c => c.fields.some(f => f.name === name))
      const part = /^get[A-Z]/.test(name) && target.cls.components?.find(c => c.name.toLowerCase() === name.slice(3).toLowerCase())
      if (part) throw new JavaError(`${target.cls.name} has no method ${name}()`, line, `It’s a record, so the method is called ${part.name}(), without get.`)
      throw new JavaError(`${target.cls.name} has no method ${name}()`, line, field ? `${name} is a field. Give the class a method that returns it.` : didYouMean(name, known))
    }
    const kind = library.kindOf(target)
    const table = rt.extraMethods[kind] ?? library.methods[kind] ?? {}
    if (!Object.hasOwn(table, name)) throw new JavaError(`${typeName(target)} has no method ${name}() here`, line, didYouMean(name, Object.keys(table)) ?? 'It may exist in real Java, but this small version doesn’t have it.')
    return table[name](target, ...args)
  }

  function invokeStatic(ref, name, args, line, env) {
    const cls = ref.cls
    if (!cls) {
      if (name === 'getSimpleName' || name === 'getName') return ref.name
      const table = rt.extraStatics[ref.name] ?? library.statics[ref.name]
      if (!table) throw new JavaError(`${ref.name} isn’t available here`, line)
      if (!Object.hasOwn(table, name)) throw new JavaError(`${ref.name} has no method ${name}() here`, line, didYouMean(name, Object.keys(table)))
      return table[name](...args)
    }
    if (name === 'getSimpleName' || name === 'getName') return cls.name
    if (cls.kind === 'enum') {
      ready(cls)
      if (name === 'values') return new JArray(cls.constants.map(c => cls.statics[c.name]))
      if (name === 'valueOf') return cls.constants.some(c => c.name === args[0]) ? cls.statics[args[0]] : raise('IllegalArgumentException', `No enum constant ${cls.name}.${args[0]}`)
    }
    const options = findMethods(cls, name)
    if (!options.length) throw new JavaError(`${cls.name} has no method ${name}()`, line, didYouMean(name, cls.methods.map(m => m.name)))
    const method = pick(options, args, `${cls.name}.${name}`, line)
    if (!method.mods.has('static')) throw new JavaError(`${name}() belongs to an object, not to the class ${cls.name}`, line, rt.beanHint?.(cls) ?? `Call it on a ${cls.name} you have been given or created.`)
    checkAccess(method, method.owner, env, `${name}()`, line)
    return invokeMethod(null, method, args, line)
  }

  /** Static fields and enum constants are filled in the first time a class is used. */
  function ready(cls) {
    if (cls.ready || cls.native) return
    cls.ready = true
    const env = scope(null, { cls })
    cls.constants.forEach((c, ordinal) => {
      const obj = Object.assign(new JObj(cls), { name: c.name, ordinal })
      cls.statics[c.name] = obj
      build(obj, cls, c.args.map(a => evaluate(a, env)), c.line)
    })
    for (const f of cls.fields) if (f.mods.has('static') || cls.kind === 'interface') cls.statics[f.name] = blank(f.type)
    for (const f of cls.fields) if ((f.mods.has('static') || cls.kind === 'interface') && f.value) cls.statics[f.name] = coerce(evaluate(f.value, env, f.type), f.type, f.line)
  }

  // ---- Names ----
  function findVar(name, env) {
    for (let e = env; e; e = e.parent) if (e.vars.has(name)) return e.vars.get(name)
    return null
  }
  function staticHome(name, cls) {
    for (let c = cls; c; c = c.outer) for (const k of [...chain(c), ...interfacesOf(c)]) {
      if (k.native || !k.statics) continue
      ready(k)
      if (name in k.statics) return k
    }
    return null
  }
  const classRef = name => {
    if (classes.has(name)) return new ClassRef(name, classes.get(name).native ? null : classes.get(name))
    return name in library.statics || name in library.constants || name in rt.extraStatics || name in rt.extraConstants || name in library.construct || WHOLE.has(name) || name === 'double' || name === 'Object' ? new ClassRef(name) : null
  }
  function lookup(name, env, line) {
    const found = findVar(name, env)
    if (found) return found.value
    if (env.self && name in env.self.f) return env.self.f[name]
    const home = staticHome(name, env.cls)
    if (home) return home.statics[name]
    const ref = classRef(name)
    if (ref) return ref
    if (!env.self && env.cls && chain(env.cls).some(c => c.fields?.some(f => f.name === name))) throw new JavaError(`${name} belongs to an object, so a static method can’t use it`, line)
    throw new JavaError(`There is nothing called ${name} here`, line)
  }
  function field(target, name, line, env) {
    if (target === null) raise('NullPointerException', `Can’t read ${name} because the value is null`)
    if (target instanceof JArray && name === 'length') return target.items.length
    if (target instanceof ClassRef) {
      if (target.cls) {
        ready(target.cls)
        const inner = target.cls.nested.find(n => n.name === name)
        if (inner) return new ClassRef(name, inner)
        if (name in target.cls.statics) return target.cls.statics[name]
      }
      const table = rt.extraConstants[target.name] ?? library.constants[target.name] ?? {}
      if (Object.hasOwn(table, name)) return table[name]
      if (target.name === 'Map' && name === 'Entry') return new ClassRef('Entry')
      throw new JavaError(`${target.name} has nothing called ${name}`, line, didYouMean(name, target.cls ? Object.keys(target.cls.statics) : Object.keys(table)))
    }
    if (target instanceof JObj && name in target.f) {
      const owner = chain(target.cls).find(c => c.fields.some(f => f.name === name) || c.components?.some(k => k.name === name))
      if (owner.kind === 'record' && top(owner) !== top(env.cls)) throw new JavaError(`${name} is private to ${owner.name}`, line, `Records are read with a method: .${name}()`)
      if (owner.kind !== 'record') checkAccess(owner.fields.find(f => f.name === name), owner, env, name, line)
      return target.f[name]
    }
    throw new JavaError(`${typeName(target)} has nothing called ${name}`, line, name === 'length' ? 'Use length() for text and size() for a list.' : null)
  }

  function assign(target, make, env, line) {
    if (target.t === 'name') {
      const found = findVar(target.name, env)
      if (found) return (found.value = coerce(make(found.value, found.type), found.type, line))
      if (env.self && target.name in env.self.f) return setField(env.self, target.name, make, env, line)
      const home = staticHome(target.name, env.cls)
      if (home) { const type = home.fields.find(f => f.name === target.name)?.type; return (home.statics[target.name] = coerce(make(home.statics[target.name], type), type, line)) }
      throw new JavaError(`There is no variable called ${target.name} here`, line)
    }
    if (target.t === 'index') {
      const array = evaluate(target.on, env)
      const at = num(evaluate(target.at, env))
      if (!(array instanceof JArray)) throw new JavaError('Only arrays use [ ]. A list has set(index, value).', line)
      if (at < 0 || at >= array.items.length) raise('IndexOutOfBoundsException', `Index ${at} out of bounds for length ${array.items.length}`)
      return (array.items[at] = make(array.items[at]))
    }
    const on = evaluate(target.on, env)
    if (on instanceof ClassRef && on.cls) { ready(on.cls); return (on.cls.statics[target.name] = make(on.cls.statics[target.name])) }
    field(on, target.name, line, env)
    return setField(on, target.name, make, env, line)
  }
  function setField(obj, name, make, env, line) {
    if (obj.cls.kind === 'record') throw new JavaError(`A record can’t be changed, so ${name} is fixed`, line, 'Create a new record with the new value.')
    const decl = chain(obj.cls).flatMap(c => c.fields).find(f => f.name === name)
    if (decl.mods.has('final') && obj.ready) throw new JavaError(`${name} is final, so it can’t be given a new value`, line)
    return (obj.f[name] = coerce(make(obj.f[name], decl.type), decl.type, line))
  }

  // ---- Expressions ----
  /** c++ on a char gives a char again. */
  const like = (old, v) => (old instanceof Chr && typeof v === 'number' ? new Chr(String.fromCharCode(v)) : v)
  function arithmetic(op, a, b, line) {
    if (op === '+' && (typeof a === 'string' || typeof b === 'string')) return str(a) + str(b)
    if (a === null || b === null) raise('NullPointerException', `Can’t use null with ${op}`)
    if (!isNumber(a) || !isNumber(b)) throw new JavaError(`${op} can’t be used with ${typeName(a)} and ${typeName(b)}`, line)
    const [x, y] = [num(a), num(b)]
    if (['<', '>', '<=', '>='].includes(op)) return { '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y }[op]
    const whole = !(a instanceof Dbl) && !(b instanceof Dbl)
    if (whole && y === 0 && (op === '/' || op === '%')) raise('ArithmeticException', '/ by zero')
    const value = { '+': x + y, '-': x - y, '*': x * y, '/': whole ? Math.trunc(x / y) : x / y, '%': x % y, '&': x & y, '|': x | y, '^': x ^ y, '<<': x << y, '>>': x >> y }[op]
    return whole ? value + 0 : new Dbl(value)
  }
  function binary(node, env) {
    const { op, line } = node
    if (op === '&&' || op === '||') {
      const left = truth(evaluate(node.left, env), line)
      return op === '&&' ? left && truth(evaluate(node.right, env), line) : left || truth(evaluate(node.right, env), line)
    }
    const a = evaluate(node.left, env)
    const b = evaluate(node.right, env)
    if (op === '==' || op === '!=') {
      if (typeof a === 'string' && typeof b === 'string') throw new JavaError(`${op} doesn’t compare text in Java`, line, `It asks whether both are the very same object. Use ${op === '!=' ? '!' : ''}a.equals(b).`)
      const same = isNumber(a) && isNumber(b) ? num(a) === num(b) : a === b
      return op === '==' ? same : !same
    }
    if (typeof a === 'boolean' && typeof b === 'boolean' && '&|^'.includes(op)) return { '&': a && b, '|': a || b, '^': a !== b }[op]
    if (op === '+' && (a === null || b === null) && (isText(node.left, env) || isText(node.right, env))) return str(a) + str(b)
    return arithmetic(op, a, b, line)
  }
  /** Was this declared as a String? Matters only when its value is null, as null + 1 is an error but text + 1 isn't. */
  function isText(node, env) {
    if (node.t === 'literal') return typeof node.value === 'string'
    if (node.t === 'binary') return node.op === '+' && (isText(node.left, env) || isText(node.right, env))
    if (node.t === 'name') return (findVar(node.name, env)?.type ?? chain(env.cls).flatMap(c => c.fields).find(f => f.name === node.name)?.type)?.name === 'String'
    if (node.t === 'field') return [...classes.values()].some(c => c.fields.some(f => f.name === node.name && f.type.name === 'String'))
    if (node.t === 'call') return [...classes.values()].some(c => c.methods.some(m => m.name === node.name && m.returns.name === 'String') || c.components?.some(k => k.name === node.name && k.type.name === 'String'))
    return false
  }
  function truth(v, line) {
    if (typeof v !== 'boolean') throw new JavaError(`Expected true or false, but this is ${typeName(v)}`, line, typeof v === 'number' ? 'Compare it with something, like count > 0.' : null)
    return v
  }

  function lambda(node, env) {
    const run = (...args) => {
      const inner = scope(env)
      node.names.forEach((n, i) => inner.vars.set(n, { value: args[i] ?? null, type: null }))
      if (node.body.t !== 'block') return evaluate(node.body, inner)
      const done = exec(node.body, inner)
      return done?.k === 'return' ? done.v : undefined
    }
    Object.defineProperty(run, 'length', { value: node.names.length })
    return run
  }
  function methodRef(node, env) {
    if (node.array) return size => new JArray(Array(size ?? 0).fill(null))
    const on = evaluate(node.on, env)
    if (node.name === 'new') return (...args) => create(on.name, args, node.line)
    if (!(on instanceof ClassRef)) return (...args) => invoke(on, node.name, args, node.line, env)
    const own = on.cls ? findMethods(on.cls, node.name) : null
    const isStatic = own ? own.some(m => m.mods.has('static')) : Object.hasOwn((rt.extraStatics[on.name] ?? library.statics[on.name]) ?? {}, node.name) && !(on.name === 'String' && node.name !== 'valueOf')
    const run = isStatic ? (...args) => invoke(on, node.name, args, node.line, env) : (self, ...args) => invoke(self, node.name, args, node.line, env)
    return Object.defineProperty(run, 'length', { value: isStatic && ['compare', 'max', 'min', 'sum'].includes(node.name) ? 2 : 1 })
  }
  function create(name, args, line) {
    const cls = classes.get(name)
    if (cls) return construct(cls, args, line)
    const make = rt.extraConstruct[name] ?? library.construct[name]
    if (!make) throw new JavaError(`${name} can’t be created here`, line, ['List', 'Map', 'Set'].includes(name) ? `${name} is an interface. Use new ${{ List: 'ArrayList', Map: 'HashMap', Set: 'HashSet' }[name]}<>().` : null)
    return make(...args)
  }

  function evaluate(node, env, want = null) {
    const { line } = node
    if (line) rt.line = line
    switch (node.t) {
      case 'literal': return node.value
      case 'double': return new Dbl(node.value)
      case 'char': return new Chr(node.value)
      case 'name': return node.array ? new ClassRef(node.name) : lookup(node.name, env, line)
      case 'this': return env.self
      case 'super': return env.self
      case 'field': return field(evaluate(node.on, env), node.name, line, env)
      case 'classLiteral': return new ClassRef(node.name, classes.get(node.name))
      case 'lambda': return lambda(node, env)
      case 'methodRef': return methodRef(node, env)
      case 'binary': return binary(node, env)
      case 'ternary': return truth(evaluate(node.test, env), line) ? evaluate(node.yes, env) : evaluate(node.no, env)
      case 'cast': {
        const v = evaluate(node.value, env)
        if (WHOLE.has(node.type.name) && isNumber(v)) return Math.trunc(num(v))
        if (v !== null && !fits(v, node.type)) raise('ClassCastException', `class ${typeName(v)} cannot be cast to class ${showType(node.type)}`)
        return coerce(v, node.type, line)
      }
      case 'instanceof': {
        const v = evaluate(node.value, env)
        const yes = v !== null && fits(v, node.type)
        if (yes && node.bind) env.vars.set(node.bind, { value: v, type: node.type })
        return yes
      }
      case 'unary': {
        const v = evaluate(node.value, env)
        if (node.op === '!') return !truth(v, line)
        if (!isNumber(v)) throw new JavaError(`${node.op} needs a number, not ${typeName(v)}`, line)
        return node.op === '-' ? (v instanceof Dbl ? new Dbl(-v.v) : 0 - num(v)) : v
      }
      case 'step': {
        let old
        const now = assign(node.target, v => { old = v; return like(v, arithmetic(node.op[0], v, 1, line)) }, env, line)
        return node.before ? now : old
      }
      case 'assign': {
        if (node.op === '=') return assign(node.target, (_, type) => evaluate(node.value, env, type), env, line)
        return assign(node.target, (old, type) => {
          const v = arithmetic(node.op.slice(0, -1), old, evaluate(node.value, env), line)
          return WHOLE.has(type?.name) && v instanceof Dbl ? Math.trunc(v.v) : like(old, v)
        }, env, line)
      }
      case 'index': {
        const on = evaluate(node.on, env)
        const at = num(evaluate(node.at, env))
        if (!(on instanceof JArray)) throw new JavaError('Only arrays use [ ]. A list has get(index).', line)
        return at < 0 || at >= on.items.length ? raise('IndexOutOfBoundsException', `Index ${at} out of bounds for length ${on.items.length}`) : on.items[at]
      }
      case 'newArray': return new JArray(node.items ? node.items.map(v => coerce(evaluate(v, env), node.type, line)) : Array.from({ length: num(evaluate(node.size, env)) }, () => blank(node.type)))
      case 'new': return create(node.type.name, node.args.map(a => evaluate(a, env)), line)
      case 'switch': return runSwitch(node, env, want)?.v
      case 'call': return callNode(node, env)
      default: throw new JavaError(`${node.t} isn’t available here`, line)
    }
  }
  function callNode(node, env) {
    const { line, name } = node
    if (node.on?.t === 'super') {
      const args = node.args.map(a => evaluate(a, env))
      const options = parentOf(env.cls) ? findMethods(parentOf(env.cls), name) : []
      if (options.length) return invokeMethod(env.self, pick(options, args, name, line), args, line)
      return name === 'toString' ? `${env.self.cls.name}@1f` : invoke({ ...env.self }, name, args, line, env)
    }
    if (node.on) {
      const on = evaluate(node.on, env)
      return invoke(on, name, node.args.map(a => evaluate(a, env)), line, env)
    }
    const args = node.args.map(a => evaluate(a, env))
    for (let c = env.cls; c; c = c.outer) {
      const home = env.self && isA(env.self.cls, c.name) ? env.self.cls : c // the object's own version wins
      const options = findMethods(home, name)
      if (!options.length) continue
      const method = pick(options, args, name, line)
      if (!method.mods.has('static') && !env.self) throw new JavaError(`${name}() belongs to an object, so a static method can’t call it`, line)
      rt.line = line
      return invokeMethod(method.mods.has('static') ? null : env.self, method, args, line)
    }
    if (Object.hasOwn(rt.extraCalls, name)) { rt.line = line; return rt.extraCalls[name](...args) }
    if (env.self) return invoke(env.self, name, args, line, env)
    throw new JavaError(`There is no method called ${name}() here`, line)
  }

  // ---- Statements. Each returns null, or how it left: return, break, continue or yield. ----
  function runSwitch(node, env) {
    const value = evaluate(node.value, env)
    const hit = c => !c.labels || c.labels.some(l => l.t === 'default' || (l.t === 'name' && value instanceof JObj && value.cls.kind === 'enum' ? value.name === l.name : equals(evaluate(l, env), value)))
    let at = node.cases.findIndex(c => c.labels && hit(c))
    if (at < 0) at = node.cases.findIndex(c => !c.labels)
    if (at < 0) return null
    for (let i = at; i < node.cases.length; i++) {
      const c = node.cases[i]
      const done = c.body.bare ? { k: 'yield', v: evaluate(c.body.value, env) } : exec(c.body, env)
      if (done?.k === 'break') return null
      if (done || c.arrow) return done
    }
    return null
  }
  function loop(body, env) {
    const done = exec(body, env)
    return done && (done.k === 'break' || done.k === 'return' || done.k === 'yield') ? done : null
  }
  function exec(node, env) {
    if (node.line) rt.line = node.line
    switch (node.t) {
      case 'block': {
        const inner = scope(env)
        for (const s of node.body) { const done = exec(s, inner); if (done) return done }
        return null
      }
      case 'variables':
        for (const v of node.vars) env.vars.set(v.name, { value: v.value ? coerce(evaluate(v.value, env, node.type), node.type, node.line) : undefined, type: node.type })
        return null
      case 'expression': {
        if (node.value.t !== 'switch') { evaluate(node.value, env); return null }
        const done = runSwitch(node.value, env)
        return done?.k === 'return' ? done : null
      }
      case 'if': return truth(evaluate(node.test, env), node.line) ? exec(node.then, env) : node.otherwise ? exec(node.otherwise, env) : null
      case 'while':
        while (truth(evaluate(node.test, env), node.line)) { const done = loop(node.body, env); if (done) return done.k === 'break' ? null : done }
        return null
      case 'do':
        do { const done = loop(node.body, env); if (done) return done.k === 'break' ? null : done } while (truth(evaluate(node.test, env), node.line))
        return null
      case 'for': {
        const inner = scope(env)
        if (node.start) exec(node.start, inner)
        while (!node.test || truth(evaluate(node.test, inner), node.line)) {
          const done = loop(node.body, inner)
          if (done) return done.k === 'break' ? null : done
          node.step.forEach(s => evaluate(s, inner))
        }
        return null
      }
      case 'forEach': {
        const items = evaluate(node.items, env)
        if (items === null) raise('NullPointerException', 'Can’t loop over null')
        if (!(items instanceof JList || items instanceof JSet || items instanceof JArray)) throw new JavaError(`for can’t loop over ${typeName(items)}`, node.line, items instanceof JMap ? 'Loop over map.entrySet() or map.values().' : null)
        const all = [...library.itemsOf(items)]
        const size = items.items?.length
        for (const v of all) {
          const inner = scope(env)
          inner.vars.set(node.name, { value: coerce(v, node.type, node.line), type: node.type })
          const done = loop(node.body, inner)
          if (done) return done.k === 'break' ? null : done
          if (items instanceof JList && items.items.length !== size) raise('IllegalStateException', 'The list changed while a for loop was reading it. Use removeIf, or loop over a copy.')
        }
        return null
      }
      case 'return': return { k: 'return', v: node.value ? evaluate(node.value, env) : undefined, line: node.line }
      case 'yield': return { k: 'yield', v: evaluate(node.value, env) }
      case 'break': return { k: 'break' }
      case 'continue': return { k: 'continue' }
      case 'throw': {
        const v = evaluate(node.value, env)
        if (v !== null && !(v instanceof JObj && isA(v.cls, 'Throwable'))) throw new JavaError(`Only exceptions can be thrown, not ${typeName(v)}`, node.line)
        return throwObject(v, node.line)
      }
      case 'try': return runTry(node, env)
      case 'localClass': declare(node.cls); return null
      default: throw new JavaError(`${node.t} isn’t available here`, node.line)
    }
  }
  function runTry(node, env) {
    let done = null
    try {
      done = exec(node.body, env)
    } catch (e) {
      const c = e instanceof Thrown && node.catches.find(k => k.types.some(t => isA(e.obj.cls, t.name)))
      if (!c) throw e
      const inner = scope(env)
      inner.vars.set(c.name, { value: e.obj, type: c.types[0] })
      done = exec(c.body, inner)
    } finally {
      const last = node.last && exec(node.last, env)
      // eslint-disable-next-line no-unsafe-finally -- Java's finally wins too.
      if (last) return last
    }
    return done
  }

  return Object.assign(rt, { construct, invoke, invokeMethod, findMethods, fits, coerce, evaluate, field, ready, scope })
}
