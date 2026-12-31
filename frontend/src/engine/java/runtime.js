// Runs a parsed Java program by walking its tree.
import { JavaError } from './parser.js'
import { createLibrary } from './library.js'
import { CRYPTO_TYPES, installCrypto } from './crypto.js'
import { installReflect, REFLECT_TYPES } from './reflect.js'
import { installStreams, STREAM_TYPES } from './streams.js'
import { installSteps } from './steps.js'
import { installThreads, THREAD_TYPES } from './threads.js'
import { installTime, TIME_TYPES } from './time.js'
import { ABOVE, FACES, under } from './types.js'
import { called, Chr, ClassRef, Dbl, didYouMean, exact, EXCEPTIONS, isNumber, JArray, JEntry, JList, JMap, JObj, JOptional, JSet, JStream, JView, LONG_MAX, Native, num, SHARED, showType, Thrown, typeName } from './values.js'

const SMALL = { int: 32, Integer: 32, short: 16, Short: 16, byte: 8, Byte: 8 }
const WHOLE = new Set([...Object.keys(SMALL), 'long', 'Long'])
const PRIMITIVE = new Set(['int', 'long', 'short', 'byte', 'double', 'float', 'boolean', 'char'])
const LIBRARY_OBJECTS = new Set([...TIME_TYPES, ...CRYPTO_TYPES, ...THREAD_TYPES, ...STREAM_TYPES, ...REFLECT_TYPES.filter(n => n !== 'InvocationHandler' && n !== 'Type'), 'ResponseEntity', 'ObjectError', 'HttpStatus', 'ProblemDetail', 'URI', 'AtomicLong', 'AtomicInteger', 'AtomicBoolean', 'AtomicReference', 'LongAdder', 'Random', 'StringBuilder', 'Logger', 'Lock', 'ReadWriteLock', 'ReentrantLock', 'ReentrantReadWriteLock', 'Semaphore'])
const HELD = { Optional: JOptional, Stream: JStream, IntStream: JStream, LongStream: JStream, DoubleStream: JStream, OptionalInt: JOptional, OptionalLong: JOptional, OptionalDouble: JOptional, Entry: JEntry, Class: ClassRef }
const FUNCTIONS = new Set(Object.keys(FACES).filter(n => !['Comparable', 'Iterable', 'Iterator', 'CommandLineRunner'].includes(n)))
const DOUBLES = new Set(['DoubleSupplier', 'ToDoubleFunction', 'ToDoubleBiFunction', 'DoubleUnaryOperator', 'DoubleBinaryOperator'])
const PACKAGE = {
  'org.opentest4j.': ['AssertionFailedError', 'MultipleFailuresError'],
  'java.lang.': ['Throwable', 'Error', 'AssertionError', 'IllegalThreadStateException', 'Exception', 'RuntimeException', 'IllegalArgumentException', 'IllegalStateException', 'NullPointerException', 'UnsupportedOperationException', 'ArithmeticException', 'ClassCastException', 'IndexOutOfBoundsException', 'ArrayIndexOutOfBoundsException', 'StringIndexOutOfBoundsException', 'NegativeArraySizeException', 'NumberFormatException', 'IllegalMonitorStateException', 'StackOverflowError', 'InterruptedException', 'CloneNotSupportedException'],
  'java.util.': ['NoSuchElementException', 'ConcurrentModificationException', 'EmptyStackException'], 'java.util.concurrent.': ['TimeoutException', 'ExecutionException', 'CompletionException', 'CancellationException', 'RejectedExecutionException'], 'java.time.': ['DateTimeException'], 'java.time.format.': ['DateTimeParseException'], 'java.io.': ['IOException', 'EOFException', 'UnsupportedEncodingException'], 'java.net.': ['ConnectException'], 'java.security.': ['GeneralSecurityException', 'NoSuchAlgorithmException', 'InvalidKeyException'], 'java.net.http.': ['HttpTimeoutException', 'HttpConnectTimeoutException'],
  'org.springframework.web.accept.': ['MissingApiVersionException', 'InvalidApiVersionException', 'NotAcceptableApiVersionException'], 'org.springframework.web.servlet.resource.': ['NoResourceFoundException'],
  'org.springframework.web.context.request.async.': ['AsyncRequestNotUsableException'],
  'jakarta.servlet.': ['ServletException'], 'jakarta.validation.': ['ValidationException', 'ConstraintDefinitionException'],
  'org.springframework.kafka.': ['KafkaException'], 'org.springframework.kafka.listener.': ['ListenerExecutionFailedException', 'BatchListenerFailedException'], 'org.springframework.kafka.support.converter.': ['ConversionException'],
  'org.springframework.kafka.support.serializer.': ['DeserializationException'], 'org.apache.kafka.common.errors.': ['SerializationException'], 'org.springframework.messaging.': ['MessageHandlingException'], 'org.springframework.messaging.converter.': ['MessageConversionException'],
  'org.springframework.web.client.': Object.keys(EXCEPTIONS).filter(n => /^(RestClient|ResourceAccess|UnknownContentType|HttpStatusCode|HttpClientError|HttpServerError)/.test(n)),
}
const packageOf = name => Object.keys(PACKAGE).find(p => PACKAGE[p].includes(name)) ?? ''
const NO = Symbol('no such method')
const IN_LANG = ['String', 'Integer', 'Long', 'Double', 'Boolean', 'Character', 'Object']
/** The full name of a value's class, or of a class itself: java.lang.String. A class of the learner's has no package here. */
function nameOf(v) {
  if (v instanceof ClassRef) return v.cls ? (v.home ?? packageOf(v.cls.name)) + called(v.cls) : IN_LANG.includes(v.name) ? 'java.lang.' + v.name : packageOf(v.name) + v.name
  if (v instanceof JObj) return (v.home ?? packageOf(v.cls.name)) + called(v.cls)
  if (v instanceof JList && v.fixed === true) return 'java.util.ImmutableCollections$' + (v.items.length === 1 || v.items.length === 2 ? 'List12' : 'ListN')
  if (v instanceof JList) return 'java.util.' + (v.fixed ? 'Arrays$ArrayList' : v.type === 'List' ? 'ArrayList' : v.type)
  if (v instanceof JMap || v instanceof JSet) return 'java.util.' + v.type
  if (v instanceof JOptional) return 'java.util.Optional'
  const simple = { string: 'String', number: 'Integer', boolean: 'Boolean' }[typeof v] ?? { Dbl: 'Double', Chr: 'Character' }[v?.constructor.name]
  if (simple) return 'java.lang.' + simple
  return v instanceof Native && /^(Local|Instant|Duration|Period)/.test(v.type) ? 'java.time.' + v.type : typeName(v)
}
const HOMES = { 'java.lang.': IN_LANG, 'java.util.': ['List', 'Map', 'Set', 'Collection', 'Optional', 'UUID'], 'java.time.': ['Instant', 'Duration', 'LocalDate', 'LocalTime', 'LocalDateTime', 'ZonedDateTime'] }
/** A type as Java's own messages write it: java.util.List<Order>. */
const fullType = t => `${Object.keys(HOMES).find(h => HOMES[h].includes(t.name)) ?? packageOf(t.name)}${t.name}${t.args?.length ? `<${t.args.map(fullType).join(', ')}>` : ''}${'[]'.repeat(t.dims ?? 0)}`
/** What a stand-in answers if the method that it stands in for should run after all. */
const REAL = Symbol('do the real work')

export function createRuntime(program) {
  const logs = []
  const classes = new Map()
  const rt = { logs, classes, intercept: null, turns: null, extraMethods: {}, extraStatics: {}, extraConstants: {}, extraConstruct: {}, extraCalls: {}, also: {}, now: () => Date.now(), pass: () => {}, setTime: () => {} }
  let made = 0

  // ---- Classes ----
  const once = (cls, what, find) => (Object.hasOwn(cls, what) ? cls[what] : (cls[what] = find()))
  for (const [name, parent] of Object.entries({ ...EXCEPTIONS, IllegalFormatException: 'IllegalArgumentException', IllegalFormatConversionException: 'IllegalFormatException', MissingFormatArgumentException: 'IllegalFormatException', UnknownFormatConversionException: 'IllegalFormatException' })) {
    classes.set(name, { name, kind: 'class', parentName: parent, supers: [], annotations: [], mods: new Set(['public']), fields: [], methods: [], constructors: [], constants: [], setup: [], nested: [], native: true })
  }
  /** Classes without a name, and the bodies of enum constants, only need this. */
  function prepare(cls) {
    if (cls.statics) return cls
    cls.parentName = cls.parent?.name ?? null
    cls.statics = Object.create(null)
    cls.staticNames = new Set([...cls.constants, ...cls.fields.filter(f => f.mods.has('static') || cls.kind === 'interface')].map(x => x.name))
    cls.constants.forEach(c => c.body && prepare(c.body))
    cls.nested.forEach(declare)
    return cls
  }
  function declare(cls) {
    const clash = classes.get(cls.name)
    if (clash && clash !== cls && !clash.native) throw new JavaError(`There are two classes called ${cls.name}`, cls.line)
    classes.set(cls.name, cls)
    prepare(cls)
  }
  program.types.forEach(declare)

  /** In @Column(length = MOST_LETTERS), the constant counts, not its name. */
  function settled(v, cls) {
    if (v?.t === 'array') { v.items = v.items.map(x => settled(x, cls)); return v }
    if (v?.t === 'annotation') { settleAll(v.value, cls); return v }
    if (v?.t === 'binary') return { ...v, left: settled(v.left, cls), right: settled(v.right, cls) }
    if (v?.t !== 'name' && (v?.t !== 'field' || v.on?.t !== 'name')) return v
    for (let home = v.t === 'name' ? cls : classes.get(v.on.name); home && !home.native; home = v.t === 'name' ? home.outer : null) {
      const field = home.fields.find(f => f.name === v.name && f.mods.has('final') && (f.mods.has('static') || home.kind === 'interface'))
      const value = field && settled(home.setup.find(part => part.name === v.name)?.value, home)
      if (['literal', 'double', 'binary', 'unary'].includes(value?.t)) return value
    }
    return v
  }
  const settleAll = (annotation, cls) => { for (const key of Object.keys(annotation.args)) annotation.args[key] = settled(annotation.args[key], cls) }
  for (const cls of [...classes.values()].filter(c => !c.native)) {
    const all = [cls, ...cls.fields, ...(cls.components ?? []), ...[...cls.methods, ...cls.constructors].flatMap(m => [m, ...m.params])]
    for (const x of all) x.annotations?.forEach(a => settleAll(a, cls))
  }

  const parentOf = cls => (cls.parentName ? classes.get(cls.parentName) ?? null : null)
  const chain = cls => once(cls, 'chained', () => { const out = []; for (let c = cls; c; c = parentOf(c)) out.push(c); return out })
  const interfacesOf = cls => once(cls, 'faces', () => chain(cls).flatMap(c => c.supers ?? []).flatMap(t => { const i = classes.get(t.name); return i ? [i, ...interfacesOf(i)] : [{ name: t.name, methods: [], supers: [] }] }))
  const isA = (cls, name) => name === 'Object' || chain(cls).some(c => c.name === name || (c.parentName && under(c.parentName, name))) || interfacesOf(cls).some(i => under(i.name, name))
  const top = cls => { let c = cls; while (c?.outer) c = c.outer; return c }
  /** Objects of an inner class belong to an object of the class around them. */
  const isInner = cls => Boolean(cls.outer && cls.kind === 'class' && !cls.local && !cls.mods.has('static') && cls.outer.kind !== 'interface')
  /** Each class has one of these, so that getClass() == other.getClass() works. */
  const refs = new Map()
  const refOf = (name, cls = null) => { const id = cls ?? name; if (!refs.has(id)) refs.set(id, new ClassRef(name, cls)); return refs.get(id) }
  /** Two exceptions with the same short name can come from different packages: Java's TimeoutException, and Kafka's. */
  const homed = (ref, home) => { const id = home + ref.name; if (!refs.has(id)) refs.set(id, Object.assign(new ClassRef(ref.name, ref.cls), { home })); return refs.get(id) }

  // ---- Exceptions ----
  function makeException(name, message = null, more = {}) {
    const obj = new JObj(classes.get(name))
    return Object.assign(obj, { message, cause: null }, more)
  }
  const throwObject = (obj, line) => { throw new Thrown(obj ?? makeException('NullPointerException'), line ?? rt.line) }
  /** Something went wrong by itself, unlike with throwObject, where somebody wrote `throw`. */
  const raise = (name, message = null, hint = null) => throwObject(makeException(name, message, { hint, raised: true }))
  const messageOf = e => { const own = findMethods(e.cls, 'getMessage').find(m => !m.params.length); return own ? invokeMethod(e, own, []) : e.message ?? null }

  // ---- Java equality, order, printing ----
  function equals(a, b) {
    if (a === b) return true
    if (a === null || b === null || a === undefined || b === undefined) return false
    if (a instanceof Dbl && b instanceof Dbl) return Object.is(a.v, b.v)
    if (a instanceof Chr && b instanceof Chr) return a.v === b.v
    if (a instanceof JObj && a.isProxy) return a.handler('equals', [b])
    if (a instanceof JObj) {
      const own = findMethods(a.cls, 'equals').find(m => m.params.length === 1 && m.params[0].type.name === 'Object')
      if (own) return invokeMethod(a, own, [b])
      if (a.base) return equals(a.base, library.bare(b))
      return a.cls.kind === 'record' && b instanceof JObj && a.cls === b.cls && a.cls.components.every(c => equals(a.f[c.name], b.f[c.name]))
    }
    const other = b instanceof JObj ? library.bare(b) : b
    if (a instanceof JList) return other instanceof JList && !['ArrayDeque', 'PriorityQueue'].includes(a.type) && a.items.length === other.items.length && a.items.every((v, i) => equals(v, other.items[i]))
    if (isSet(a)) return isSet(other) && library.methods.Collection.size(a) === library.methods.Collection.size(other) && [...library.itemsOf(a)].every(v => (other instanceof JSet ? library.methods.Set.contains(other, v) : library.itemsOf(other).some(x => equals(x, v))))
    if (a instanceof JMap) return other instanceof JMap && a.data.size === other.data.size && library.mapEntries(a).every(e => library.methods.Map.containsKey(other, e.key) && equals(e.value, library.methods.Map.get(other, e.key)))
    if (a.constructor !== b.constructor) return false
    if (a instanceof Native) return a.same !== undefined && a.same === b.same
    if (a instanceof JOptional) return equals(a.value, b.value)
    if (a instanceof JEntry) return equals(a.key, b.key) && equals(a.value, b.value)
    return false
  }
  const isSet = v => v instanceof JSet || (v instanceof JView && v.part === 'entries')
  /** What hashCode() gives for an object that has none of its own: a number that says nothing about it. */
  const identity = v => (v.id ??= Math.imul(++made, 0x9e3779b1) >>> 4)
  /** Text that is the same for equal values. Maps and sets file things under it. */
  function key(v) {
    if (v === null || v === undefined) return 'null'
    if (typeof v !== 'object') return typeof v === 'function' ? `@${identity(v)}` : `${typeof v}:${v}`
    if (v instanceof Dbl || v instanceof Chr) return `${v.constructor.name}:${v.v}`
    if (v instanceof JList && !['ArrayDeque', 'PriorityQueue'].includes(v.type)) return `[${v.items.map(key)}]`
    if (isSet(v)) return `{${library.itemsOf(v).map(key).sort()}}`
    if (v instanceof JMap) return `{${library.mapEntries(v).map(key).sort()}}`
    if (v instanceof JEntry) return `${key(v.key)}=${key(v.value)}`
    if (v instanceof JOptional) return `?${key(v.value)}`
    if (v instanceof Native && v.same !== undefined) return typeof v.same === 'object' ? `@${identity(v.same)}` : v.same
    if (v instanceof JObj) {
      const own = findMethods(v.cls, 'hashCode').find(m => !m.params.length)
      if (own) return `${v.cls.name}#${invokeMethod(v, own, [])}`
      if (v.cls.kind === 'record') return `${v.cls.name}(${v.cls.components.map(c => key(v.f[c.name]))})`
      if (v.base) return key(v.base)
    }
    return `@${identity(v)}`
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
    if (Number.isNaN(v)) return 'NaN'
    if (!Number.isFinite(v)) return v > 0 ? 'Infinity' : '-Infinity'
    if (v === 0) return Object.is(v, -0) ? '-0.0' : '0.0'
    if (Math.abs(v) >= 1e7 || Math.abs(v) < 1e-3) { const [m, e] = v.toExponential().split('e'); return `${m.includes('.') ? m : `${m}.0`}E${Number(e)}` }
    return Number.isInteger(v) ? v.toFixed(1) : String(v)
  }
  function str(v) {
    if (v === undefined) throw new JavaError('A void method gives back nothing, so there is no value to use here', rt.line)
    if (v === null) return 'null'
    if (v instanceof Dbl) return showDouble(v.v)
    if (v instanceof Chr) return v.v
    if (v instanceof JList || v instanceof JSet || v instanceof JView) return `[${library.itemsOf(v).map(x => (x === v ? '(this Collection)' : str(x))).join(', ')}]`
    if (v instanceof JMap) return `{${library.mapEntries(v).map(str).join(', ')}}`
    if (v instanceof JEntry) return `${str(v.key)}=${str(v.value)}`
    if (v instanceof JOptional) { const name = { int: 'OptionalInt', long: 'OptionalLong', double: 'OptionalDouble' }[v.kind] ?? 'Optional'; return v.value === null ? `${name}.empty` : `${name}[${str(v.value)}]` }
    if (v instanceof ClassRef) return `${v.cls?.kind === 'interface' ? 'interface' : 'class'} ${v.name}`
    if (v instanceof JObj && v.isProxy) return String(v.handler('toString', []))
    if (v instanceof JObj && v.standIn) return str(v.standIn.wake())
    if (v instanceof JObj) {
      const own = findMethods(v.cls, 'toString').find(m => !m.params.length)
      return own ? invokeMethod(v, own, []) : plainText(v)
    }
    if (v instanceof Native) return v.text ?? v.show?.() ?? (('value' in v) ? str(v.value) : v.type)
    if (typeof v === 'object' || typeof v === 'function') return `${typeName(v)}@${identity(v).toString(16)}`
    return typeof v === 'number' && !Number.isSafeInteger(v) ? String(exact(v)) : String(v)
  }
  /** What toString() gives when nobody wrote one. */
  function plainText(v) {
    if (v.cls.kind === 'enum') return v.name
    if (v.cls.kind === 'record') return `${called(v.cls)}[${v.cls.components.map(c => `${c.name}=${str(v.f[c.name])}`).join(', ')}]`
    if (isA(v.cls, 'Throwable')) { const message = messageOf(v); return `${v.home ?? packageOf(v.cls.name)}${called(v.cls).replace('.', '$')}${message === null ? '' : `: ${message}`}` }
    if (v.base) return str(v.base)
    return `${called(v.cls)}@${identity(v).toString(16)}`
  }
  /** Which method of a class does the work, when its object is used like a lambda. */
  function jobOf(cls, count) {
    for (const i of interfacesOf(cls)) {
      const listed = FACES[i.name]?.map(j => j.split('/')).find(([, n]) => Number(n) === count)
      const found = listed?.[0] ?? i.methods.find(m => !m.body && m.params.length === count)?.name
      if (found) return found
    }
    return chain(cls).flatMap(c => c.methods).find(m => m.params.length === count && m.body && !m.mods.has('static'))?.name
  }
  /** Anything that can be called like a lambda. */
  function fn(v) {
    if (typeof v === 'function') return v
    if (v === null) raise('NullPointerException', 'The function is null')
    if (v instanceof JObj) {
      const run = (...a) => { const job = jobOf(v.cls, a.length); if (!job) throw new JavaError(`${typeName(v)} can’t be used as a function here`, rt.line); return invoke(v, job, a) }
      return Object.assign(run, isA(v.cls, 'Comparator') && { comparator: true })
    }
    throw new JavaError(`${typeName(v)} can’t be used as a function here`, rt.line)
  }
  const valuesOf = v => { const cls = v instanceof ClassRef ? v.cls : classes.get(v.cls.name); ready(cls); return cls.constants.map(c => cls.statics[c.name]) }
  const blankLike = a => (a.of ? blank(a.of) : typeof a.items[0] === 'number' ? 0 : a.items[0] instanceof Dbl ? new Dbl(0) : typeof a.items[0] === 'boolean' ? false : a.items[0] instanceof Chr ? new Chr('\0') : null)

  Object.assign(rt, { fullName: nameOf, fullType, raise, throwObject, makeException, messageOf, equals, key, compare, str, fn, isA, chain, interfacesOf, identity, long, valuesOf, blankLike, blank: type => blank(type), findMethods, fits, classes, log: (level, text, more) => { if (logs.length < 200) logs.push({ level, text, ...more }) } })
  /** A call that comes from outside, so it passes through whatever stands in front of the object. */
  const passThrough = (target, method, args) => { const go = () => invokeMethod(target, method, args, rt.line); return rt.intercept && target instanceof JObj ? rt.intercept(target, method, go, args) : go() }
  /** An object with all of its fields, for which no constructor ever ran. */
  const hollow = cls => { const obj = new JObj(prepare(cls)); layOut(obj); return Object.assign(obj, { ready: true }) }
  Object.assign(rt, { invoke, invokeMethod, passThrough, plainText, nameOf, hollow, REAL, valueIn: (node, cls) => evaluate(node, inside(null, cls)) })
  const library = (rt.library = createLibrary(rt))
  rt.time = installTime(rt)
  installCrypto(rt)
  installThreads(rt)
  installStreams(rt)
  installReflect(rt, { NO, refOf, prepare, coerce, evaluate: (node, cls) => evaluate(node, inside(null, cls)) })
  const tableOf = kind => rt.extraMethods[kind] ?? library.methods[kind] ?? {}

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
    if (t === 'Object') return true
    if (WHOLE.has(t)) return typeof v === 'number' || (v instanceof Chr && t !== 'Integer' && t !== 'Long')
    if (t === 'double' || t === 'float') return isNumber(v)
    if (t === 'Double' || t === 'Float') return v instanceof Dbl
    if (t === 'Number') return typeof v === 'number' || v instanceof Dbl
    if (t === 'boolean' || t === 'Boolean') return typeof v === 'boolean'
    if (t === 'String') return typeof v === 'string'
    if (t === 'char' || t === 'Character') return v instanceof Chr
    const cls = classes.get(t)
    if (cls) return v instanceof JObj ? isA(v.cls, t) : typeof v === 'function' && cls.kind === 'interface'
    if (HELD[t]) return v instanceof HELD[t]
    if (v instanceof JObj && (t in ABOVE || FUNCTIONS.has(t) || LIBRARY_OBJECTS.has(t) || rt.libraryTypes?.has(t))) return isA(v.cls, t)
    if (LIBRARY_OBJECTS.has(t) || rt.libraryTypes?.has(t)) return v instanceof Native ? under(v.type, t) || Boolean(rt.also[v.type]?.includes(t)) : typeof v === 'function' && Boolean(rt.functional?.has(t))
    if (t in ABOVE && !FUNCTIONS.has(t)) return typeof v === 'function' ? t === 'Iterable' : typeof v === 'object' && typeof v.type === 'string' && under(v.type, t)
    if (FUNCTIONS.has(t)) return typeof v === 'function'
    return true
  }
  /** Past its biggest value, a whole number starts again at the bottom. */
  const wrap = (v, name) => { const spare = 32 - (SMALL[name] ?? 32); return !(name in SMALL) ? v : v === LONG_MAX ? -1 : ((v | 0) << spare) >> spare }
  /** So does a long, only much later. Few numbers beyond 2^53 can be held here, and a wrong one would be worse than none. */
  function long(big, line = rt.line) {
    const v = BigInt.asIntN(64, big)
    if (v === exact(LONG_MAX)) return LONG_MAX
    if (BigInt(Number(v)) !== v) throw new JavaError('This number is too big for the small Java in here', line, 'A real long goes up to 9,223,372,036,854,775,807. This one is only exact up to 9,007,199,254,740,991.')
    return Number(v)
  }
  function coerce(v, type, line) {
    if (!type || type.name === 'var') return v
    if (v === undefined) throw new JavaError('A void method gives back nothing, so there is no value to use here', line)
    if (v === null) { if (PRIMITIVE.has(type.name) && !type.dims) raise('NullPointerException', `Can’t turn null into ${type.name}`); return v }
    if (!fits(v, type)) {
      if (v instanceof Dbl && WHOLE.has(type.name)) throw new JavaError(`A double can’t go into ${type.name} without losing its decimals`, line, `Convert it on purpose with (${type.name}), or declare a double.`)
      mismatch(v, type, line)
    }
    if (type.dims) return v
    if (typeof v === 'number') return type.name === 'double' || type.name === 'float' ? new Dbl(v) : wrap(v, type.name)
    if (v instanceof Chr) return type.name === 'double' || type.name === 'float' ? new Dbl(num(v)) : WHOLE.has(type.name) ? num(v) : v
    if (typeof v === 'function') return DOUBLES.has(type.name) ? (...a) => coerce(v(...a), { name: 'double' }, line) : asObject(v, classes.get(type.name))
    return v
  }
  /** A cast, which may cut something off. */
  function cast(v, type, line) {
    if (v === null) return coerce(v, type, line)
    if (isNumber(v) && !type.dims) {
      const { name } = type
      const n = num(v)
      if (WHOLE.has(name)) {
        if (!(v instanceof Dbl)) return wrap(n, name)
        if (Number.isNaN(n)) return 0
        const whole = Math.trunc(n) + 0
        return name in SMALL ? wrap(Math.min(2147483647, Math.max(-2147483648, whole)), name) : Math.min(LONG_MAX, Math.max(-LONG_MAX, whole))
      }
      if (name === 'char') return new Chr(String.fromCharCode(Math.trunc(n) & 0xffff))
    }
    if (!fits(v, type)) raise('ClassCastException', `class ${typeName(v)} cannot be cast to class ${showType(type)}`)
    return coerce(v, type, line)
  }
  /** The one method without a body that a lambda stands in for. */
  function openMethod(face) {
    const all = [face, ...interfacesOf(face)]
    const own = all.flatMap(i => i.methods).find(m => !m.body && !(['equals', 'toString', 'hashCode'].includes(m.name)))
    if (own) return own
    const [job] = all.flatMap(i => FACES[i.name] ?? [])
    if (!job) return null
    const [name, count] = job.split('/')
    return { name, params: Array.from({ length: Number(count) }, (_, i) => ({ name: `v${i}`, type: { name: '?', args: [], dims: 0 }, annotations: [] })), returns: { name: '?', args: [], dims: 0 }, generics: [], mods: new Set(['public']), annotations: [], throws: [] }
  }
  /** A lambda for one of the learner's interfaces becomes an object with that interface's methods. */
  function asObject(f, face) {
    const open = face?.kind === 'interface' ? openMethod(face) : null
    if (!open) return f
    const cls = prepare({ name: `${called(face)}$$Lambda`, kind: 'class', parent: null, supers: [{ name: face.name, args: [] }], annotations: [], mods: new Set(), fields: [], constructors: [], constants: [], setup: [], nested: [], methods: [], ready: true })
    cls.methods.push({ ...open, owner: cls, body: { t: 'block', body: [] }, run: f })
    return Object.assign(new JObj(cls), { ready: true })
  }
  const blank = type => {
    if (type.dims) return null
    if (WHOLE.has(type.name) && PRIMITIVE.has(type.name)) return 0
    return { double: new Dbl(0), float: new Dbl(0), boolean: false, char: new Chr('\0') }[type.name] ?? null
  }

  // ---- Which method? ----
  const sameTypes = (a, b) => a.params.length === b.params.length && a.params.every((p, i) => showType(p.type) === showType(b.params[i].type))
  /** All versions of a method an object has, the nearest class first. */
  function findMethods(cls, name) {
    const found = once(cls, 'found', () => new Map())
    if (found.has(name)) return found.get(name)
    const out = []
    for (const c of [...chain(cls), ...interfacesOf(cls)]) for (const m of c.methods) if (m.name === name && (m.body || c.kind === 'interface') && !out.some(o => sameTypes(o, m))) out.push(m)
    found.set(name, out)
    return out
  }
  /** What code inside `from` means by a name: its own private methods come first, and it can't see those of others. */
  function visible(cls, name, from) {
    const all = findMethods(cls, name)
    const mine = from && isA(cls, from.name) ? from.methods.filter(m => m.name === name && m.body && m.mods.has('private')) : []
    return mine.length || all.some(m => m.mods.has('private')) ? [...mine, ...all.filter(m => !mine.includes(m) && (!m.mods.has('private') || top(m.owner) === top(from)))] : all
  }
  const takes = (m, args) => (m.params.at(-1)?.many ? args.length >= m.params.length - 1 : m.params.length === args.length)
  const WIDER = { byte: 1, short: 2, int: 3, long: 4, float: 5, double: 6 }
  const isUnder = (a, b) => a.name === b.name || b.name === 'Object' || (a.name in WIDER && b.name in WIDER ? WIDER[a.name] < WIDER[b.name] : classes.has(a.name) ? !classes.has(b.name) && !(b.name in ABOVE) && !PRIMITIVE.has(b.name) || isA(classes.get(a.name), b.name) : under(a.name, b.name))
  /** Is this one the more exact choice? */
  const beats = (a, b) => (b.params.at(-1)?.many && !a.params.at(-1)?.many) || (a.params.length === b.params.length && a.params.every((p, i) => isUnder(p.type, b.params[i].type)) && !b.params.every((p, i) => isUnder(p.type, a.params[i].type)))
  /** `meant` is the one the checker settled on. Then all that's open is whose version of it runs. */
  function pick(options, args, what, line, meant = null) {
    const same = meant && options.find(m => m === meant || sameTypes(m, meant))
    if (same && (same.body || options.length === 1)) return same
    const sized = options.filter(m => takes(m, args))
    if (!sized.length) {
      const wanted = options[0].params.map(p => `${showType(p.type)} ${p.name}`).join(', ')
      throw new JavaError(`${what} needs ${options[0].params.length ? `(${wanted})` : 'no values'}, but was given ${args.length}`, line)
    }
    const good = sized.filter(m => m.params.every((p, i) => p.many || fits(args[i], p.type)))
    const real = good.filter(m => m.body)
    if (good.length) return (real.length ? real : good).reduce((a, b) => (beats(b, a) ? b : a))
    const at = sized[0].params.findIndex((p, i) => !fits(args[i], p.type))
    throw new JavaError(`${what} needs ${showType(sized[0].params[at].type)} for ${sized[0].params[at].name}, but was given ${typeName(args[at])}`, line)
  }

  // ---- Running a method ----
  function bind(params, args, env, line) {
    params.forEach((p, i) => {
      const value = p.many ? (args.length === params.length && args[i] instanceof JArray ? args[i] : Object.assign(new JArray(args.slice(i)), { of: { ...p.type, dims: p.type.dims - 1 } })) : coerce(args[i], p.type, line)
      env.vars.set(p.name, { value, type: p.type })
    })
  }
  /** `outer` is what's around the class whose code runs: the object it belongs to, or the method it was written in. */
  const scope = (parent, over = {}) => ({ vars: new Map(), parent, self: parent?.self ?? null, cls: parent?.cls ?? null, outer: parent?.outer ?? null, ...over })
  const inside = (self, cls) => scope(null, { self, cls, outer: self?.around?.get(cls) ?? null })
  /** Only one caller at a time gets past a lock. `rt.turns` plays several callers through. */
  const keys = [] // the locks that somebody is inside of: { lock, thread }
  function alone(lock, go) {
    rt.turns?.enter(lock)
    keys.push({ lock, thread: rt.thread() })
    try { return go() } finally { keys.pop(); rt.turns?.leave(lock) }
  }
  /** wait() and notifyAll(): whoever waits gives the lock back, until somebody calls, or until time is up. */
  const waiting = new Map() // the lock -> all who wait
  const SIGNALS = new Set(['wait', 'notify', 'notifyAll'])
  function signal(lock, name, args) {
    if (args.length > (name === 'wait' ? 1 : 0) || (args.length && typeof args[0] !== 'number')) return NO
    if (!keys.some(k => k.lock === lock && k.thread === rt.thread())) throwObject(makeException('IllegalMonitorStateException', 'current thread is not owner', { hint: `Only whoever has the lock may call ${name}(). Put it into a synchronized method, or into synchronized (…) { … } with the same object.` }))
    const all = waiting.get(lock) ?? []
    if (name !== 'wait') { for (const w of name === 'notify' ? all.slice(0, 1) : [...all]) { w.called = true; all.splice(all.indexOf(w), 1) } return undefined }
    if (args[0] < 0) raise('IllegalArgumentException', 'timeout value is negative')
    const limit = args[0] || undefined
    const me = { called: false }
    const { line } = rt
    waiting.set(lock, all)
    all.push(me)
    const times = rt.turns?.letGo(lock)
    rt.turns?.pause(0)
    if (!me.called) rt.whileWaiting?.(limit ?? Infinity)
    if (!me.called && rt.waitUntil) rt.waitUntil(() => me.called, limit)
    else if (!me.called && limit) rt.pass(limit)
    if (!me.called) all.splice(all.indexOf(me), 1)
    rt.line = line
    if (!me.called && !limit) throw new JavaError('This waits for a notifyAll() that never comes', line, 'Whoever changes something that others wait for has to call notifyAll() afterwards, with the same lock.')
    if (times) rt.turns.enter(lock, times)
    return undefined
  }

  let depth = 0
  const tooDeep = () => raise('StackOverflowError', null, 'A method keeps calling itself and never stops.')
  /** The browser's own stack ran out before the counter did. */
  const isTooDeep = e => (e instanceof RangeError && e.message.includes('call stack')) || e?.name === 'InternalError' // the second is Firefox
  function invokeMethod(self, method, args, line) {
    if (self?.isProxy && !method.mods.has('static') && !method.mods.has('private')) { const out = self.handler(method.name, args, method); if (out !== REAL) return out }
    if (self?.standIn && !method.mods.has('static')) { const known = self.standIn.quick(method, args); if (known !== undefined) return known; self = self.standIn.wake() }
    if (!method.body) {
      if (self?.cls.kind === 'record' && method.name in self.f) return self.f[method.name]
      if (self?.handler) return self.handler(method.name, args, method)
      throw new JavaError(`${method.name} has no body to run`, line ?? method.line)
    }
    const free = method.generics.includes(method.returns.name)
    if (method.run) { const out = method.run(...method.params.map((p, i) => coerce(args[i], p.type, line))); return method.returns.name === 'void' ? undefined : free ? out : coerce(out, method.returns, line) }
    if (depth > 1000) tooDeep()
    const isStatic = method.mods.has('static')
    if (isStatic) ready(method.owner)
    const env = inside(isStatic ? null : self, method.owner)
    bind(method.params, args, env, line)
    const before = rt.line
    const run = () => exec(method.body, env)
    depth++
    try {
      const done = method.mods.has('synchronized') ? alone(isStatic ? method.owner : self, run) : run()
      if (method.returns.name === 'void') return undefined
      const value = done?.k === 'return' ? done.v : undefined
      return free ? value : coerce(value, method.returns, done?.line ?? method.line)
    } catch (e) {
      if (isTooDeep(e)) tooDeep()
      if (e instanceof Thrown) e.passes(before)
      throw e
    } finally { depth--; rt.line = before }
  }

  // ---- Fields ----
  /** Where each field is kept. A child may have a field called like one of its parent's, and then there are two. */
  function spotsOf(cls) {
    return once(cls, 'spots$', () => {
      const parent = parentOf(cls)
      const above = parent ? spotsOf(parent) : null
      const out = Object.create(above)
      for (const decl of [...cls.fields.filter(f => !cls.staticNames?.has(f.name)), ...(cls.components ?? [])]) out[decl.name] = { key: above && decl.name in above ? `${cls.name}.${decl.name}` : decl.name, decl, home: cls }
      return out
    })
  }
  /** The field that code in this place means. Inside a class, that's the class's own one. */
  const spotIn = (obj, name, env) => (env?.cls && chain(obj.cls).includes(env.cls) ? spotsOf(env.cls)[name] : null) ?? spotsOf(obj.cls)[name] ?? null
  const read = (obj, spot) => { if (rt.turns && !spot.decl.mods?.has('final')) rt.turns.at(obj, spot.key, false, spot.decl); return obj.f[spot.key] }

  /** Gives a class's own fields their first values, and runs its { } blocks, from top to bottom. */
  function initFields(obj, cls, env) {
    for (const part of cls.setup ?? []) {
      if (part.mods.has('static') || cls.kind === 'interface') continue
      if (part.t === 'setup') exec(part.body, env)
      else if (part.value) obj.f[spotsOf(cls)[part.name].key] = coerce(evaluate(part.value, env), part.type, part.line)
    }
  }

  // ---- Making objects ----
  function construct(cls, args, line = rt.line, env = null) {
    if (cls.native) return makeNativeException(cls, args)
    if (cls.kind === 'interface') throw new JavaError(`${called(cls)} is an interface, so it can’t be created with new`, line)
    if (cls.mods.has('abstract')) throw new JavaError(`${called(cls)} is abstract, so it can’t be created with new`, line)
    for (const c of [...chain(cls)].reverse()) ready(c)
    return finish(new JObj(cls), args, line, env)
  }
  const layOut = obj => { for (const c of chain(obj.cls)) for (const name of Object.keys(c.native ? {} : spotsOf(c))) obj.f[spotsOf(c)[name].key] = blank(spotsOf(c)[name].decl.type) }
  function finish(obj, args, line, env) {
    rt.turns?.made(obj)
    layOut(obj)
    build(obj, obj.cls, args, line, env)
    obj.ready = true
    return obj
  }
  function makeNativeException(cls, args) {
    const special = rt.extraConstruct[cls.name]
    if (special) return special(...args)
    const [message = null, cause = null] = args[0] instanceof JObj ? [str(args[0]), args[0]] : args
    return makeException(cls.name, message, { cause })
  }
  /** What the code of a class can see besides its own: the method it stands in, or the object it belongs to. */
  function surroundings(cls, env, line) {
    if (!env || (cls.spot && !cls.local)) return null
    if (cls.spot) return env
    if (cls.local) { for (let at = env; at; at = at.outer) for (let e = at; e; e = e.parent) if (e.locals?.has(cls)) return e; return null }
    if (!isInner(cls)) return null
    for (let at = env; at; at = at.outer) if (at.self && isA(at.self.cls, cls.outer.name)) return inside(at.self, cls.outer)
    throw new JavaError(`${called(cls)} belongs to an object of ${called(cls.outer)}, so it can’t be created without one`, line, `Write static in front of class ${called(cls)}.`)
  }
  function build(obj, cls, args, line, env) {
    if (cls.native) { const base = makeNativeException(cls, args); Object.assign(obj, { message: base.message, cause: base.cause, status: base.status }); return }
    const around = surroundings(cls, env, line)
    if (around) (obj.around ??= new Map()).set(cls, around)
    const own = inside(obj, cls)
    const parent = parentOf(cls)
    const above = values => {
      if (parent) build(obj, parent, values, line, own)
      else if (cls.parentName && cls.parentName !== 'Object') obj.base = libraryPart(obj, cls.parentName, values, line)
    }
    if (cls.spot) { above(args); initFields(obj, cls, own); return }
    const canonical = cls.kind === 'record' ? { params: cls.components, compact: true, body: { t: 'block', body: [] }, name: cls.name } : null
    const options = cls.constructors.length ? [...cls.constructors] : canonical ? [] : [{ params: [], body: { t: 'block', body: [] }, name: cls.name }]
    if (canonical && !options.some(c => c.compact || c.params.length === cls.components.length)) options.push(canonical)
    const chosen = pick(options, args, `new ${called(cls)}`, line)
    bind(chosen.params, args, own, line)
    const [first, ...rest] = chosen.body.body
    const call = first?.t === 'expression' && first.value.t === 'call' && !first.value.on && ['this', 'super'].includes(first.value.name) ? first.value : null
    if (call?.name === 'this') build(obj, cls, call.args.map(a => evaluate(a, own)), call.line, env)
    else {
      above(call ? call.args.map(a => evaluate(a, own)) : [])
      initFields(obj, cls, own)
    }
    exec({ t: 'block', body: call ? rest : chosen.body.body }, own)
    if (chosen.compact) for (const c of cls.components) obj.f[c.name] = own.vars.get(c.name).value
  }
  /** A class that extends ArrayList or HashMap keeps a real one inside. */
  function libraryPart(obj, name, args, line) {
    if (name === 'Clock') return rt.clockOf(obj)
    const make = rt.extraConstruct[name] ?? library.construct[name]
    if (!make) throw new JavaError(`${name} can’t be extended here`, line)
    const base = make(...args)
    if (base instanceof JMap && findMethods(obj.cls, 'removeEldestEntry').length) base.self = obj
    return base
  }

  /** Static fields and enum constants are filled in the first time a class is used. */
  function ready(cls) {
    if (cls.ready || cls.native || !cls.statics) return
    cls.ready = true
    const env = inside(null, cls)
    const isStatic = f => f.mods.has('static') || cls.kind === 'interface'
    for (const f of cls.fields) if (isStatic(f)) cls.statics[f.name] = blank(f.type)
    cls.constants.forEach((c, ordinal) => {
      const obj = Object.assign(new JObj(c.body ? prepare(c.body) : cls), { name: c.name, ordinal })
      cls.statics[c.name] = obj
      finish(obj, c.args.map(a => evaluate(a, env)), c.line, env)
    })
    for (const part of cls.setup ?? []) {
      if (!isStatic(part)) continue
      if (part.t === 'setup') exec(part.body, env)
      else if (part.value) cls.statics[part.name] = coerce(evaluate(part.value, env), part.type, part.line)
    }
  }

  // ---- Calls ----
  function checkAccess(member, owner, env, name, line) {
    if (member.mods?.has('private') && top(owner) !== top(env?.cls)) throw new JavaError(`${name} is private to ${called(owner)}`, line, 'Call one of its public methods instead.')
  }
  /** While one caller changes an entry of a ConcurrentHashMap, everybody else who wants to change it has to wait. */
  const BY_KEY = new Set(['put', 'putIfAbsent', 'compute', 'computeIfAbsent', 'computeIfPresent', 'merge', 'replace', 'remove'])
  /** Runs a method of the library. */
  function callLibrary(target, name, args, node) {
    const kind = library.kindOf(target)
    const lock = rt.turns && (target.map ?? target).guarded
    if (lock && !rt.turns.has(lock)) return alone(lock, () => callLibrary(target, name, args, node))
    if (rt.turns) rt.turns.call(target, kind, name, args)
    const extra = name === 'remove' && args.length === 1 && node?.byValue !== undefined && ['List', 'LinkedList', 'Stack'].includes(kind) ? [node.byValue] : []
    const run = () => tableOf(kind)[name](target, ...args, ...extra)
    return rt.turns && SHARED.has(target.type) && BY_KEY.has(name) ? alone(rt.turns.entry(target, library.slot(target, args[0])), run) : run()
  }
  /** Methods an object has without anybody writing them. */
  function builtIn(target, name, args, node) {
    const { cls } = target
    if (target.handler?.knows(name)) return target.handler(name, args, null)
    if (cls.kind === 'record' && !args.length && cls.components.some(c => c.name === name)) return target.f[name]
    if (cls.kind === 'enum') {
      if (name === 'name') return target.name
      if (name === 'ordinal') return target.ordinal
      if (name === 'compareTo') return compare(target, args[0])
      if (name === 'getDeclaringClass') return refOf(called(classes.get(cls.name)), classes.get(cls.name))
    }
    if (isA(cls, 'Throwable')) {
      if (name === 'getMessage' || name === 'getLocalizedMessage') return target.message ?? null
      if (name === 'getCause') return target.cause ?? null
      if (name === 'initCause') { target.cause = args[0]; return target }
      if (name === 'addSuppressed') { (target.suppressed ??= []).push(args[0]); return undefined }
      if (name === 'getSuppressed') return new JArray([...(target.suppressed ?? [])])
      if (name === 'getStackTrace') return new JArray([])
      if (name === 'printStackTrace') return void rt.log('error', str(target))
      const more = chain(cls).map(c => rt.extraMethods[c.name]?.[name]).find(Boolean)
      if (more) return more(target, ...args)
    }
    if (target.base && Object.hasOwn(tableOf(library.kindOf(target.base)), name)) return callLibrary(target.base, name, args, node)
    if (Object.hasOwn(library.lambdaMethods, name) && interfacesOf(cls).some(i => i.name in FACES)) return library.lambdaMethods[name](fn(target), ...args)
    if (name === 'forEach' && isA(cls, 'Iterable')) { for (const w = rt.walk(target); w.more();) fn(args[0])(w.next()); return undefined }
    if (isA(cls, 'Iterator')) {
      if (name === 'forEachRemaining') { while (invoke(target, 'hasNext', [])) fn(args[0])(invoke(target, 'next', [])); return undefined }
      if (name === 'remove') return raise('UnsupportedOperationException', 'remove')
    }
    return NO
  }
  /** What every single object can do. */
  function anyObject(target, name, args) {
    if (name === 'equals' && args.length === 1) return equals(target, args[0])
    if (name === 'toString' && !args.length) return str(target)
    if (name === 'hashCode' && !args.length) return rt.hash(target)
    if (SIGNALS.has(name)) return signal(target, name, args)
    if (name === 'getClass' && !args.length) return target.home ? homed(refOf(typeName(target), target.cls), target.home) : refOf(typeName(target), target.cls ?? null)
    return NO
  }

  function invoke(target, name, args, line = rt.line, env = null, node = null) {
    rt.line = line
    if (target === undefined) throw new JavaError(`A void method gives back nothing, so .${name}() has nothing to run on`, line)
    if (target === null) raise('NullPointerException', `Can’t call ${name}() because the value is null`)
    if (target instanceof ClassRef) return invokeStatic(target, name, args, line, env, node)
    if (typeof target === 'function') return Object.hasOwn(library.lambdaMethods, name) ? library.lambdaMethods[name](target, ...args) : name in Object.prototype && anyObject(target, name, args) !== NO ? anyObject(target, name, args) : target(...args)
    if (target instanceof JObj) {
      const options = visible(target.cls, name, env?.cls)
      const all = options.length ? options : findMethods(target.cls, name)
      if (all.length) {
        const method = pick(all, args, `${called(target.cls)}.${name}`, line, node?.meant)
        checkAccess(method, method.owner, env, `${name}()`, line)
        const go = () => invokeMethod(target, method, args, line)
        // A bean's own call to itself skips Spring, exactly as it does in real life.
        return rt.intercept && env?.self !== target ? rt.intercept(target, method, go, args) : go()
      }
      const out = builtIn(target, name, args, node)
      if (out !== NO) return out
    }
    const basic = anyObject(target, name, args)
    if (basic !== NO) return basic
    if (target instanceof JObj) {
      const known = [...chain(target.cls).flatMap(c => c.methods.map(m => m.name)), ...(target.cls.components ?? []).map(c => c.name), ...(target.handler?.names ?? [])]
      const field = chain(target.cls).some(c => c.fields.some(f => f.name === name))
      const part = /^get[A-Z]/.test(name) && target.cls.components?.find(c => c.name.toLowerCase() === name.slice(3).toLowerCase())
      if (part) throw new JavaError(`${called(target.cls)} has no method ${name}()`, line, `It’s a record, so the method is called ${part.name}(), without get.`)
      throw new JavaError(`${called(target.cls)} has no method ${name}()`, line, field ? `${name} is a field. Give the class a method that returns it.` : didYouMean(name, known))
    }
    if (target instanceof JArray) {
      if (name === 'clone') return Object.assign(new JArray([...target.items]), { of: target.of })
      throw new JavaError(`An array has no method ${name}()`, line, name === 'size' || name === 'length' ? 'Write .length without brackets.' : 'Arrays.stream( … ) and Arrays.toString( … ) can help.')
    }
    const kind = library.kindOf(target)
    if (!Object.hasOwn(tableOf(kind), name)) throw new JavaError(`${typeName(target)} has no method ${name}() here`, line, library.hint(kind, name) ?? didYouMean(name, Object.keys(tableOf(kind))) ?? 'It may exist in real Java, but this small version doesn’t have it.')
    return callLibrary(target, name, args, node)
  }

  function invokeStatic(ref, name, args, line, env, node) {
    const { cls } = ref
    const own = cls ? findMethods(cls, name) : []
    if (!own.length) {
      if (name === 'getName') { const id = cls?.name ?? ref.name; const home = ref.home ?? (IN_LANG.includes(id) ? 'java.lang.' : packageOf(id)); return home + (home ? id.replace('.', '$') : id) }
      if (name === 'isInstance') return args[0] !== null && fits(args[0], { name: cls?.name ?? ref.name, args: [], dims: 0 })
      if (name === 'cast') return cast(args[0], { name: cls?.name ?? ref.name, args: [], dims: 0 }, line)
      if (name === 'getEnumConstants' && cls?.kind === 'enum') return new JArray(valuesOf(ref))
      const found = rt.askClass(ref, name, args)
      if (found !== NO) return found
    }
    if (!cls) {
      const table = rt.extraStatics[ref.name] ?? library.statics[ref.name]
      if (table && Object.hasOwn(table, name)) return /Exact$/.test(name) && ref.name === 'Math' ? table[name](args[0], args[1], node?.long) : table[name](...args)
      const basic = anyObject(ref, name, args)
      if (basic !== NO) return basic
      if (!table) throw new JavaError(`${ref.name} isn’t available here`, line)
      throw new JavaError(`${ref.name} has no method ${name}() here`, line, didYouMean(name, Object.keys(table)))
    }
    if (cls.kind === 'enum' && !own.length) {
      if (name === 'values') return new JArray(valuesOf(ref))
      if (name === 'valueOf') { ready(cls); return cls.constants.some(c => c.name === args[0]) ? cls.statics[args[0]] : raise('IllegalArgumentException', args[0] === null ? 'Name is null' : `No enum constant ${called(cls)}.${args[0]}`) }
    }
    if (!own.length) {
      const basic = anyObject(ref, name, args)
      if (basic !== NO) return basic
      throw new JavaError(`${called(cls)} has no method ${name}()`, line, didYouMean(name, cls.methods.map(m => m.name)))
    }
    const method = pick(own, args, `${called(cls)}.${name}`, line, node?.meant)
    if (!method.mods.has('static')) throw new JavaError(`${name}() belongs to an object, not to the class ${called(cls)}`, line, rt.beanHint?.(cls) ?? `Call it on a ${called(cls)} you have been given or created.`)
    checkAccess(method, method.owner, env, `${name}()`, line)
    return invokeMethod(null, method, args, line)
  }

  function callNode(node, env) {
    const above = node.on?.t === 'super'
    const on = node.on && !above ? evaluate(node.on, env) : null
    const args = node.args.map(a => evaluate(a, env))
    return above ? callAbove(node, args, env) : callWith(node, on, args, env)
  }
  /** The method of this name that belongs to `at`, and whose it is. */
  function ownIn({ self, cls }, { line, name, meant }, args) {
    const home = self && cls && isA(self.cls, cls.name) ? self.cls : cls // the object's own version wins
    const options = home ? visible(home, name, cls) : []
    if (!options.length) return null
    const method = pick(options, args, name, line, meant)
    const isStatic = method.mods.has('static')
    if (!isStatic && !self) throw new JavaError(`${name}() belongs to an object, so a static method can’t call it`, line)
    return { self: isStatic ? null : self, method }
  }
  function callWith(node, on, args, env) {
    const { line, name } = node
    if (node.on) return invoke(on, name, args, line, env, node)
    // The class itself first, then what's around it.
    for (let at = env; at; at = at.outer) {
      const { self, cls } = at
      const own = ownIn(at, node, args)
      if (own) { rt.line = line; return invokeMethod(own.self, own.method, args, line) }
      if (cls?.kind === 'enum' && ['values', 'valueOf'].includes(name)) return invokeStatic(refOf(called(classes.get(cls.name)), classes.get(cls.name)), name, args, line, env, node)
      rt.line = line
      const out = self ? builtIn(self, name, args, node) : NO
      if (out !== NO) return out
    }
    for (let c = env.cls?.outer; c; c = c.outer) {
      const options = visible(c, name, c).filter(m => m.mods.has('static'))
      if (options.length) return invokeMethod(null, pick(options, args, name, line, node.meant), args, line)
    }
    if (Object.hasOwn(rt.extraCalls, name)) { rt.line = line; return rt.extraCalls[name](...args) }
    if (env.self) return invoke(env.self, name, args, line, env, node)
    throw new JavaError(`There is no method called ${name}() here`, line)
  }
  /** super.greet(), or Greeter.super.greet() for a method of an interface. */
  function callAbove({ line, name, on, meant }, args, env) {
    const { self } = env
    const parent = on.of ? classes.get(on.of) : parentOf(env.cls)
    const options = parent ? findMethods(parent, name).filter(m => m.body) : []
    if (options.length) return invokeMethod(self, pick(options, args, name, line, meant), args, line)
    rt.line = line
    const out = builtIn(self, name, args, null)
    if (out !== NO) return out
    if (name === 'toString') return plainText(self)
    if (name === 'equals') return self.base ? equals(self.base, args[0]) : self === args[0]
    if (name === 'hashCode') return self.base ? rt.hash(self.base) : identity(self)
    return invoke(self, name, args, line, env)
  }

  // ---- Names ----
  function findVar(name, env) {
    for (let e = env; e; e = e.parent) if (e.vars.has(name)) return e.vars.get(name)
    return null
  }
  /** The class or interface that has a static field with this name. */
  function staticHome(name, cls) {
    if (!cls) return null
    for (const k of [...chain(cls), ...interfacesOf(cls)]) if (k.staticNames?.has(name)) { ready(k); return k }
    return null
  }
  /** Follows a name: a variable, a field of the object, a field of the class. Then the same for what's around the class. */
  function find(name, env) {
    for (let at = env; at; at = at.outer) {
      const found = findVar(name, at)
      if (found) return found
      const spot = at.self && at.cls && spotsOf(at.cls)[name]
      if (spot) return { obj: at.self, spot }
      const home = staticHome(name, at.cls)
      if (home) return { home }
    }
    for (let c = env.cls?.outer; c; c = c.outer) { const home = staticHome(name, c); if (home) return { home } }
    return null
  }
  const readStatic = (home, name) => { if (rt.turns) { const decl = home.fields.find(f => f.name === name); if (decl && !decl.mods.has('final')) rt.turns.at(home, name, false, decl) } return home.statics[name] }
  const classRef = name => {
    if (classes.has(name)) return refOf(called(classes.get(name)), classes.get(name).native ? null : classes.get(name))
    return name in library.statics || name in library.constants || name in rt.extraStatics || name in rt.extraConstants || name in library.construct || WHOLE.has(name) || PRIMITIVE.has(name) || name === 'Object' || name === 'Class' || REFLECT_TYPES.includes(name) || name in ABOVE || rt.libraryTypes?.has(name) ? refOf(name) : null
  }
  function lookup(name, env, line) {
    const found = find(name, env)
    if (found) return found.spot ? read(found.obj, found.spot) : found.home ? readStatic(found.home, name) : found.value
    const ref = classRef(name)
    if (ref) return ref
    if (!env.self && env.cls && chain(env.cls).some(c => c.fields?.some(f => f.name === name))) throw new JavaError(`${name} belongs to an object, so a static method can’t use it`, line)
    throw new JavaError(`There is nothing called ${name} here`, line)
  }
  /** Finds obj.name, and makes sure this code may use it. */
  function memberOf(target, name, line, env) {
    const spot = target instanceof JObj ? spotIn(target, name, env) : null
    if (!spot) throw new JavaError(`${typeName(target)} has nothing called ${name}`, line, name === 'length' ? 'Use length() for text and size() for a list.' : null)
    if (spot.home.kind === 'record' && top(spot.home) !== top(env?.cls)) throw new JavaError(`${name} is private to ${called(spot.home)}`, line, `Records are read with a method: .${name}()`)
    checkAccess(spot.decl, spot.home, env, name, line)
    return spot
  }
  function field(target, name, line, env) {
    if (target === null) raise('NullPointerException', `Can’t read ${name} because the value is null`)
    if (target instanceof JArray && name === 'length') return target.items.length
    if (target instanceof ClassRef) {
      if (target.cls) {
        const inner = target.cls.nested.find(n => called(n) === name)
        if (inner) return refOf(name, inner)
        const home = staticHome(name, target.cls)
        if (home) { const decl = home.fields.find(f => f.name === name); if (decl) checkAccess(decl, home, env, name, line); return readStatic(home, name) }
      }
      const table = rt.extraConstants[target.name] ?? library.constants[target.name] ?? {}
      if (Object.hasOwn(table, name)) return table[name]
      if (name === 'Entry' || name === 'SimpleEntry') return refOf(name)
      throw new JavaError(`${target.name} has nothing called ${name}`, line, didYouMean(name, target.cls ? [...target.cls.staticNames] : Object.keys(table)))
    }
    return read(target, memberOf(target, name, line, env))
  }

  // ---- Giving values. `reads` says that the old value matters, as in x += 1. ----
  function assign(target, make, env, line, reads) {
    if (target.t === 'index') {
      const array = evaluate(target.on, env)
      const at = num(evaluate(target.at, env))
      if (array === null) raise('NullPointerException', 'Can’t store into null')
      if (!(array instanceof JArray)) throw new JavaError('Only arrays use [ ]. A list has set(index, value).', line)
      const there = () => { if (at < 0 || at >= array.items.length) raise('ArrayIndexOutOfBoundsException', `Index ${at} out of bounds for length ${array.items.length}`) }
      if (reads) { there(); rt.turns?.at(array, at, false) }
      const v = make(array.items[at], array.of)
      there()
      rt.turns?.at(array, at, true)
      return (array.items[at] = array.of ? coerce(v, array.of, line) : v)
    }
    if (target.t === 'name') {
      const found = find(target.name, env)
      if (!found) throw new JavaError(`There is no variable called ${target.name} here`, line)
      if (found.spot) return setField(found.obj, found.spot, make, line, reads)
      if (found.home) return setStatic(found.home, target.name, make, line, reads)
      return (found.value = coerce(make(found.value, found.type), found.type, line))
    }
    const on = target.on.t === 'super' ? env.self : evaluate(target.on, env)
    if (on === null) raise('NullPointerException', `Can’t set ${target.name} because the value is null`)
    if (on instanceof ClassRef && on.cls) {
      const home = staticHome(target.name, on.cls)
      if (home) return setStatic(home, target.name, make, line, reads)
    }
    if (on instanceof JArray) throw new JavaError('An array keeps the length it was made with', line)
    return setField(on, memberOf(on, target.name, line, env), make, line, reads)
  }
  function setField(obj, { key: at, decl, home }, make, line, reads) {
    if (home.kind === 'record' && obj.ready) throw new JavaError(`A record can’t be changed, so ${decl.name} is fixed`, line, 'Create a new record with the new value.')
    if (decl.mods?.has('final') && obj.ready) throw new JavaError(`${decl.name} is final, so it can’t be given a new value`, line)
    if (reads) rt.turns?.at(obj, at, false, decl)
    const v = coerce(make(obj.f[at], decl.type), decl.type, line)
    rt.turns?.at(obj, at, true, decl)
    return (obj.f[at] = v)
  }
  function setStatic(home, name, make, line, reads) {
    const decl = home.fields.find(f => f.name === name)
    if (reads) rt.turns?.at(home, name, false, decl)
    const v = coerce(make(home.statics[name], decl?.type), decl?.type, line)
    rt.turns?.at(home, name, true, decl)
    return (home.statics[name] = v)
  }

  // ---- Arithmetic ----
  const big = (x, y, work) => long(work(exact(x), exact(y)))
  const IN_FULL = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b }
  const fits32 = (...v) => v.every(n => n === (n | 0))
  /** Shifts and bits. int has 32 of them, long has 64. */
  function bits(op, x, y, isLong) {
    const n = isLong ? y & 63 : y & 31
    if (op === '<<') return isLong ? big(x, n, (a, b) => a << b) : x << n
    if (op === '>>') return isLong ? big(x, n, (a, b) => a >> b) : x >> n
    if (op === '>>>') return isLong ? big(x, n, (a, b) => BigInt.asUintN(64, a) >> b) : (x >>> n) | 0
    if (fits32(x, y)) return { '&': x & y, '|': x | y, '^': x ^ y }[op]
    return big(x, y, { '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b }[op])
  }
  /** `kind` is what the checker knows about the result: int, long or double. */
  function arithmetic(op, a, b, line, kind = null) {
    if (op === '+' && (typeof a === 'string' || typeof b === 'string')) return str(a) + str(b)
    if (typeof a === 'boolean' && typeof b === 'boolean' && '&|^'.includes(op)) return { '&': a && b, '|': a || b, '^': a !== b }[op]
    if (a === null || b === null) raise('NullPointerException', `Can’t use null with ${op}`)
    if (!isNumber(a) || !isNumber(b)) throw new JavaError(`${op} can’t be used with ${typeName(a)} and ${typeName(b)}`, line)
    const [x, y] = [num(a), num(b)]
    switch (op) { case '<': return x < y; case '>': return x > y; case '<=': return x <= y; case '>=': return x >= y }
    const whole = !(a instanceof Dbl) && !(b instanceof Dbl)
    if ('&|^'.includes(op) || op[0] === '<' || op[0] === '>') return bits(op, x, y, kind === 'long' || !fits32(x))
    if (whole && y === 0 && (op === '/' || op === '%')) raise('ArithmeticException', '/ by zero')
    if (whole && kind === 'int' && op === '*') return Math.imul(x, y)
    const value = { '+': x + y, '-': x - y, '*': x * y, '/': whole ? Math.trunc(x / y) : x / y, '%': x % y }[op]
    if (!whole) return new Dbl(value)
    if (kind === 'int') return value | 0
    return Number.isSafeInteger(value) || !IN_FULL[op] ? value + 0 : big(x, y, IN_FULL[op])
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
    return node.text ? str(a) + str(b) : arithmetic(op, a, b, line, node.whole)
  }
  function truth(v, line) {
    if (typeof v !== 'boolean') throw new JavaError(`Expected true or false, but this is ${typeName(v)}`, line, typeof v === 'number' ? 'Compare it with something, like count > 0.' : null)
    return v
  }

  // ---- Expressions ----
  function lambda(node, env) {
    const run = (...args) => {
      const inner = scope(env)
      node.names.forEach((n, i) => inner.vars.set(n, { value: args[i] ?? null, type: null }))
      if (node.body.t !== 'block') return evaluate(node.body, inner)
      const done = exec(node.body, inner)
      return done?.k === 'return' ? done.v : undefined
    }
    return Object.assign(Object.defineProperty(run, 'length', { value: node.names.length }), { code: { node, env } })
  }
  function methodRef(node, env) {
    const named = (run, length) => Object.defineProperty(run, 'length', { value: length })
    if (node.on.array) return size => makeArray([num(size ?? 0)], { name: node.on.name, args: [], dims: node.on.array - 1 })
    if (node.on.t === 'super') return (...args) => callAbove(node, args, env)
    const on = evaluate(node.on, env)
    const { line, name } = node
    if (name === 'new') return (...args) => create(on.cls?.name ?? on.name, args, line, env)
    if (!(on instanceof ClassRef)) { if (on === null) raise('NullPointerException', `Can’t use ${name} of null`); return Object.assign(named((...args) => invoke(on, name, args, line, env), on instanceof JObj ? visible(on.cls, name, env.cls)[0]?.params.length ?? 1 : 1), on instanceof JObj && { code: { on, name, line, env } }) }
    const own = on.cls ? visible(on.cls, name, env.cls) : null
    const isStatic = own ? own.some(m => m.mods.has('static')) : Object.hasOwn((rt.extraStatics[on.name] ?? library.statics[on.name]) ?? {}, name) && !(on.name === 'String' && name !== 'valueOf')
    if (isStatic) return named((...args) => invoke(on, name, args, line, env), own ? own[0].params.length : ['compare', 'max', 'min', 'sum'].includes(name) ? 2 : 1)
    return named((self, ...args) => invoke(self, name, args, line, env), own?.length ? own[0].params.length + 1 : 1)
  }
  function create(name, args, line, env) {
    const cls = classes.get(name)
    if (cls) return construct(cls, args, line, env)
    const make = rt.extraConstruct[name] ?? library.construct[name]
    if (!make) throw new JavaError(`${name} can’t be created here`, line, name in USUAL ? `${name} is an interface. Use new ${USUAL[name]}<>().` : null)
    return make(...args)
  }
  const USUAL = { List: 'ArrayList', Map: 'HashMap', Set: 'HashSet', Deque: 'ArrayDeque', Queue: 'ArrayDeque', Collection: 'ArrayList' }
  function makeArray([size, ...inner], type) {
    if (size < 0) raise('NegativeArraySizeException', String(size))
    const of = { ...type, dims: type.dims + inner.length }
    return Object.assign(new JArray(Array.from({ length: size }, () => (inner.length ? makeArray(inner, type) : blank(type)))), { of })
  }

  /** Does the value look like this? If so, its parts get their names. `whole` is the declared type of the part. */
  function matches(p, v, env, whole = null) {
    const { type } = p
    const anything = type.name === 'var' || (whole && !p.parts && (type.name === whole.name || (classes.has(whole.name) && isA(classes.get(whole.name), type.name))))
    if (!anything && (v === null || !fits(v, type) || (v instanceof Chr && type.name !== 'char' && type.name !== 'Character' && classes.get(type.name) === undefined && WHOLE.has(type.name)))) return false
    if (p.parts && !p.parts.every((part, i) => matches(part, v.f[v.cls.components[i].name], env, v.cls.components[i].type))) return false
    if (p.bind) env.vars.set(p.bind, { value: type.name === 'var' ? v : coerce(v, type), type })
    return true
  }

  // One small function for each kind, because one big function would use up the stack much sooner.
  const VALUES = {
    literal: node => node.value,
    double: node => new Dbl(node.value),
    char: node => new Chr(node.value),
    name: (node, env) => (node.array ? refOf(node.name) : lookup(node.name, env, node.line)),
    this(node, env) {
      if (node.of) for (let at = env; at; at = at.outer) if (at.self && at.cls && chain(at.cls).some(c => called(c) === node.of || c.name === node.of)) return at.self
      return env.self
    },
    super: (node, env) => env.self,
    field(node, env) {
      if (node.on.t === 'super') { const spot = parentOf(env.cls) && spotsOf(parentOf(env.cls))[node.name]; if (spot) return read(env.self, spot) }
      return field(evaluate(node.on, env), node.name, node.line, env)
    },
    classLiteral: node => {
      const cls = classes.get(node.name)
      if (node.array) return new ClassRef(node.name, cls ?? null, node.array)
      return cls?.native && rt.isA(cls, 'Throwable') ? refOf(called(cls), cls) : classRef(node.name) ?? refOf(node.name) // The same one that getClass() gives.
    },
    lambda: (node, env) => (node.face ? asObject(lambda(node, env), classes.get(node.face)) : lambda(node, env)),
    methodRef: (node, env) => (node.face ? asObject(methodRef(node, env), classes.get(node.face)) : methodRef(node, env)),
    binary,
    ternary(node, env) {
      const v = truth(evaluate(node.test, env), node.line) ? evaluate(node.yes, env) : evaluate(node.no, env)
      return node.wide ? coerce(v, { name: node.wide, args: [], dims: 0 }, node.line) : v
    },
    cast: (node, env) => cast(evaluate(node.value, env), node.type, node.line),
    instanceof: (node, env) => matches(node, evaluate(node.value, env), env),
    unary(node, env) {
      const v = evaluate(node.value, env)
      if (node.op === '!') return !truth(v, node.line)
      if (v === null) raise('NullPointerException', `Can’t use null with ${node.op}`)
      if (!isNumber(v)) throw new JavaError(`${node.op} needs a number, not ${typeName(v)}`, node.line)
      if (node.op === '~') return -num(v) - 1
      return v instanceof Dbl ? (node.op === '-' ? new Dbl(-v.v) : v) : node.op === '-' ? 0 - num(v) : num(v)
    },
    step(node, env) {
      let old
      const now = assign(node.target, (v, type) => { old = v; return like(v, arithmetic(node.op[0], v, 1, node.line, isLong(type))) }, env, node.line, true)
      return node.before ? now : old
    },
    assign(node, env) {
      const { line } = node
      if (node.op === '=') return assign(node.target, () => evaluate(node.value, env), env, line, false)
      return assign(node.target, (old, type) => together(node, old, evaluate(node.value, env), type), env, line, true)
    },
    index(node, env) {
      const on = evaluate(node.on, env)
      const at = num(evaluate(node.at, env))
      if (on === null) raise('NullPointerException', 'Can’t read from null')
      if (!(on instanceof JArray)) throw new JavaError('Only arrays use [ ]. A list has get(index).', node.line)
      if (at < 0 || at >= on.items.length) raise('ArrayIndexOutOfBoundsException', `Index ${at} out of bounds for length ${on.items.length}`)
      rt.turns?.at(on, at, false)
      return on.items[at]
    },
    newArray(node, env) {
      if (node.sizes) return makeArray(node.sizes.map(s => num(evaluate(s, env))), node.type)
      return Object.assign(new JArray(node.items.map(v => coerce(evaluate(v, env), node.type, node.line))), { of: node.type })
    },
    new(node, env) {
      const args = node.args.map(a => evaluate(a, env))
      return node.body ? construct(prepare(node.body), args, node.line, env) : create(node.type.name, args, node.line, env)
    },
    switch: (node, env) => runSwitch(node, env)?.v,
    call: callNode,
  }
  const isLong = type => (type?.name === 'long' || type?.name === 'Long' ? 'long' : null)
  /** What x += 2 puts into x. */
  function together({ op, line }, old, value, type) {
    if (op === '+=' && type?.name === 'String') return str(old) + str(value)
    const small = type && type.name in SMALL && '+-*'.includes(op[0]) ? 'int' : null // Only the last 32 bits are kept anyway.
    const v = arithmetic(op.slice(0, -1), old, value, line, isLong(type) ?? small)
    return type && isNumber(v) && (WHOLE.has(type.name) || type.name === 'char') ? cast(v, type, line) : like(old, v)
  }
  function evaluate(node, env) {
    if (node.line) rt.line = node.line
    return VALUES[node.t](node, env)
  }
  /** c++ on a char gives a char again. */
  const like = (old, v) => (old instanceof Chr && typeof v === 'number' ? new Chr(String.fromCharCode(v)) : v)

  // ---- Statements. Each returns null, or how it left: return, break, continue or yield. ----
  function runSwitch(node, env) {
    const [at, inner] = caseOf(node, evaluate(node.value, env), env)
    for (let i = at; i >= 0 && i < node.cases.length; i++) {
      const c = node.cases[i]
      const done = c.body.bare ? { k: 'yield', v: evaluate(c.body.value, inner), bare: true } : exec(c.body, inner)
      if (done?.k === 'break' && !done.label) return null
      if (done || c.arrow) return done
    }
    return null
  }
  /** Which case of a switch it is, -1 if none, and the names that are known in there. */
  function caseOf(node, value, env) {
    const isNull = l => l.t === 'literal' && l.value === null
    if (value === null && !node.cases.some(c => c.labels?.some(isNull))) raise('NullPointerException', null, 'The value of this switch is null. Add case null, or check before.')
    const hit = (l, inner) => (l.t === 'default' ? false : l.t === 'pattern' ? matches(l, value, inner) : isNull(l) ? value === null : value instanceof JObj && value.cls.kind === 'enum' ? value.name === l.name : equals(sameKind(evaluate(l, env), value), value))
    let at = -1
    let inner = env
    for (let i = 0; i < node.cases.length && at < 0; i++) {
      const c = node.cases[i]
      for (const l of c.labels ?? []) {
        const own = scope(env)
        if (hit(l, own) && (!c.when || truth(evaluate(c.when, own), c.when.line))) { at = i; inner = own; break }
      }
    }
    return [at < 0 ? node.cases.findIndex(c => !c.labels || c.labels.some(l => l.t === 'default')) : at, inner]
  }
  /** case 'a' can stand for an int. */
  const sameKind = (l, v) => (l instanceof Chr && typeof v === 'number' ? num(l) : l)

  /** Runs a loop once. Gives back null to go on, or how the loop ended. */
  function round(body, env, label) {
    const done = exec(body, env)
    if (!done || (done.k === 'continue' && (!done.label || done.label === label))) return null
    return done.k === 'break' && (!done.label || done.label === label) ? { k: 'over' } : done
  }
  const over = done => (done.k === 'over' ? null : done)

  const STATEMENTS = {
    block(node, env) {
      const inner = scope(env)
      for (const s of node.body) { const done = exec(s, inner); if (done) return done }
      return null
    },
    variables(node, env) {
      for (const v of node.vars) env.vars.set(v.name, { value: v.value ? coerce(evaluate(v.value, env), node.type, node.line) : undefined, type: node.type })
      return null
    },
    expression(node, env) {
      if (node.value.t !== 'switch') { evaluate(node.value, env); return null }
      const done = runSwitch(node.value, env)
      return done?.bare ? null : done
    },
    if: (node, env) => (truth(evaluate(node.test, env), node.line) ? exec(node.then, env) : node.otherwise ? exec(node.otherwise, env) : null),
    while(node, env, label) {
      while (truth(evaluate(node.test, env), node.line)) { const done = round(node.body, env, label); if (done) return over(done) }
      return null
    },
    do(node, env, label) {
      do { const done = round(node.body, env, label); if (done) return over(done) } while (truth(evaluate(node.test, env), node.line))
      return null
    },
    for(node, env, label) {
      const inner = scope(env)
      if (node.start) exec(node.start, inner)
      while (!node.test || truth(evaluate(node.test, inner), node.line)) {
        const done = round(node.body, inner, label)
        if (done) return over(done)
        for (const s of node.step) evaluate(s, inner)
      }
      return null
    },
    forEach(node, env, label) {
      for (const w = walkOver(evaluate(node.items, env), node.line); w.more();) {
        const inner = scope(env)
        inner.vars.set(node.name, { value: coerce(w.next(), node.type, node.line), type: node.type })
        const done = round(node.body, inner, label)
        if (done) return over(done)
      }
      return null
    },
    label(node, env) { const done = exec(node.body, env, node.name); return done?.k === 'break' && done.label === node.name ? null : done },
    return: (node, env) => ({ k: 'return', v: node.value ? evaluate(node.value, env) : undefined, line: node.line }),
    yield: (node, env) => ({ k: 'yield', v: evaluate(node.value, env) }),
    break: node => ({ k: 'break', label: node.label }),
    continue: node => ({ k: 'continue', label: node.label }),
    throw(node, env) {
      const v = evaluate(node.value, env)
      if (v !== null && !(v instanceof JObj && isA(v.cls, 'Throwable'))) throw new JavaError(`Only exceptions can be thrown, not ${typeName(v)}`, node.line)
      return throwObject(v, node.line)
    },
    try: runTry,
    /** try (…): what was opened is closed at the end, whatever happens. */
    using(node, env) {
      const inner = scope(env)
      exec(node.decl, inner)
      const thing = find(node.name, inner).value
      const close = () => { if (thing !== null) thing instanceof JObj ? invoke(thing, 'close', []) : callLibrary(thing, 'close', []) }
      let done
      try { done = exec(node.body, inner) } catch (e) {
        if (!(e instanceof Thrown)) throw e
        try { close() } catch (x) { if (!(x instanceof Thrown)) throw x; (e.obj.suppressed ??= []).push(x.obj) }
        throw e
      }
      close()
      return done
    },
    synchronized(node, env) {
      const lock = evaluate(node.on, env)
      if (lock === null) raise('NullPointerException', 'There is nothing to lock, because this is null')
      return alone(lock, () => exec(node.body, env))
    },
    localClass(node, env) { declare(node.cls); (env.locals ??= new Set()).add(node.cls); return null },
  }
  function exec(node, env, label = null) {
    if (node.line) rt.line = node.line
    return STATEMENTS[node.t](node, env, label)
  }
  /** What a for loop goes through. */
  function walkOver(items, line) {
    if (items === null) raise('NullPointerException', 'Can’t loop over null')
    const from = library.bare(items instanceof Native && items.rows ? new JList(items.rows()) : items)
    if (typeof from === 'function') return rt.walk(asIterable(from))
    if (from instanceof JObj && isA(from.cls, 'Iterable')) return rt.walk(items)
    if (!(from instanceof JList || from instanceof JSet || from instanceof JView || from instanceof JArray)) throw new JavaError(`for can’t loop over ${typeName(items)}`, line, from instanceof JMap ? 'Loop over map.entrySet() or map.values().' : typeof items === 'string' ? 'Loop over text.toCharArray().' : null)
    const w = rt.walk(items instanceof Native ? from : items)
    if (!rt.turns) return w
    const look = name => rt.turns?.call(from, library.kindOf(from), name, [])
    look('iterator')
    return { more: () => { look('hasNext'); return w.more() }, next: () => w.next() }
  }
  const asIterable = f => asObject(f, { name: 'Iterable', kind: 'interface', methods: [], supers: [] })
  /** Mistakes in the code and stopped callers get past here. Only what Java throws can be caught. */
  function runTry(node, env) {
    let done = null
    let failed = null
    const attempt = go => { try { done = go() } catch (e) { if (!(e instanceof Thrown || e instanceof JavaError)) throw e; failed = e } }
    attempt(() => exec(node.body, env))
    const c = failed instanceof Thrown && node.catches.find(k => k.types.some(t => isA(failed.obj.cls, t.name)))
    if (c) {
      const inner = scope(env)
      inner.vars.set(c.name, { value: failed.obj, type: c.types[0] })
      failed = null
      attempt(() => exec(c.body, inner))
    }
    const last = node.last && exec(node.last, env)
    if (last) return last // Java's finally wins too
    if (failed) throw failed
    return done
  }

  installSteps(rt, {
    exec, evaluate, callWith, invokeMethod, assign, together, caseOf, find, scope, inside, bind, truth, walkOver, coerce, visible, pick,
    findOwn(node, args, env) { for (let at = env; at; at = at.outer) { const own = ownIn(at, node, args); if (own) return own } return null },
  })
  return Object.assign(rt, { construct, fits, coerce, evaluate, field, ready, scope, arithmetic })
}
