// The slice of Java's standard library that the lessons use.
import { Chr, ClassRef, Dbl, JArray, JEntry, JList, JMap, JOptional, JSet, JStream, JObj, Native, num } from './values.js'

/** `rt` gives the library Java equality, printing, comparison and exceptions. */
export function createLibrary(rt) {
  const { raise, str, equals, key, compare, fn } = rt
  const D = v => new Dbl(v)
  const list = items => new JList(items)
  const opt = v => new JOptional(v ?? null)
  const itemsOf = v => {
    if (v instanceof JSet) return setItems(v)
    if (v === null) raise('NullPointerException', 'The list is null')
    return v.items
  }
  const sortedBy = by => [...by].sort(compare)
  const setItems = s => (s.sorted ? sortedBy(s.data.values()) : [...s.data.values()])
  const mapEntries = m => { const all = [...m.data.values()]; return m.sorted ? all.sort((a, b) => compare(a.key, b.key)) : all }
  const canChange = c => { if (c.fixed) raise('UnsupportedOperationException', null, 'List.of and Map.of make collections that can’t be changed. Use new ArrayList<>() or new HashMap<>().') }
  const makeSet = (items, sorted, fixed) => { const s = new JSet(sorted, fixed); for (const v of items) s.data.set(key(v), v); return s }
  const makeMap = (entries, sorted, fixed) => { const m = new JMap(sorted, fixed); for (const [k, v] of entries) m.data.set(key(k), new JEntry(k, v)); return m }
  const inRange = (l, i) => { if (i < 0 || i >= l.items.length) raise('IndexOutOfBoundsException', `Index ${i} out of bounds for length ${l.items.length}`); return i }
  const byComparator = c => (c ? (a, b) => num(fn(c)(a, b)) : compare)
  const first = (v, message) => (v === undefined ? raise('NoSuchElementException', message) : v)
  const total = items => items.reduce((n, v) => n + num(v), 0)
  const same = (items, value) => (items.some(v => v instanceof Dbl) ? D(value) : value)

  function format(pattern, args) {
    let at = 0
    return pattern.replace(/%(-?0?,?\d*)(?:\.(\d+))?([sdfn%bx])/g, (_, flags, places, kind) => {
      if (kind === 'n') return '\n'
      if (kind === '%') return '%'
      const v = args[at++]
      if (kind === 'd' && typeof v !== 'number') raise('IllegalFormatConversionException', `d != ${typeof v === 'string' ? 'java.lang.String' : 'java.lang.Double'}`)
      if (kind === 'f' && !(v instanceof Dbl)) raise('IllegalFormatConversionException', 'f != java.lang.Integer')
      let out = kind === 'f' ? v.v.toFixed(places ?? 6) : str(v)
      if (flags.includes(',')) out = out.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      const width = parseInt(flags.replace(/[-,]/g, ''), 10) || 0
      return flags.startsWith('-') ? out.padEnd(width) : out.padStart(width, /^0/.test(flags) ? '0' : ' ')
    })
  }

  const parseWhole = s => (/^[+-]?\d+$/.test(s ?? '') ? Number(s) : raise('NumberFormatException', `For input string: "${s}"`))

  const collection = {
    size: c => (c.items ?? [...c.data]).length,
    isEmpty: c => (c.items?.length ?? c.data.size) === 0,
    stream: c => new JStream([...itemsOf(c)]),
    forEach: (c, f) => { itemsOf(c).forEach(v => fn(f)(v)) },
    contains: (c, v) => itemsOf(c).some(x => equals(x, v)),
    containsAll: (c, other) => itemsOf(other).every(v => itemsOf(c).some(x => equals(x, v))),
    toArray: c => new JArray([...itemsOf(c)]),
  }

  const methods = {
    String: {
      length: s => s.length, isEmpty: s => s === '', isBlank: s => s.trim() === '',
      toUpperCase: s => s.toUpperCase(), toLowerCase: s => s.toLowerCase(), trim: s => s.trim(), strip: s => s.trim(),
      contains: (s, x) => s.includes(str(x)), startsWith: (s, x) => s.startsWith(x), endsWith: (s, x) => s.endsWith(x),
      equalsIgnoreCase: (s, x) => s.toLowerCase() === x?.toLowerCase(), indexOf: (s, x) => s.indexOf(str(x)), lastIndexOf: (s, x) => s.lastIndexOf(str(x)),
      replace: (s, a, b) => s.replaceAll(str(a), () => str(b)), replaceAll: (s, a, b) => s.replace(new RegExp(a, 'g'), b),
      matches: (s, x) => new RegExp(`^(?:${x})$`).test(s), repeat: (s, n) => s.repeat(n), concat: (s, x) => s + x,
      substring: (s, a, b = s.length) => (a < 0 || b > s.length || a > b ? raise('IndexOutOfBoundsException', `begin ${a}, end ${b}, length ${s.length}`) : s.slice(a, b)),
      charAt: (s, i) => (i < 0 || i >= s.length ? raise('IndexOutOfBoundsException', `Index ${i} out of bounds for length ${s.length}`) : new Chr(s[i])),
      split: (s, x) => { const parts = s.split(new RegExp(x)); while (parts.length > 1 && parts.at(-1) === '') parts.pop(); return new JArray(parts) },
      formatted: (s, ...a) => format(s, a), compareTo: (s, x) => compare(s, x), lines: s => new JStream(s.split('\n')),
    },
    number: {
      intValue: n => Math.trunc(num(n)), longValue: n => Math.trunc(num(n)), doubleValue: n => D(num(n)), compareTo: (n, x) => compare(n, x),
    },
    Boolean: { booleanValue: b => b },
    List: {
      ...collection,
      get: (l, i) => l.items[inRange(l, i)],
      add: (l, ...a) => { canChange(l); if (a.length === 1) { l.items.push(a[0]); return true } l.items.splice(a[0], 0, a[1]); return undefined },
      addAll: (l, c) => { canChange(l); l.items.push(...itemsOf(c)); return true },
      set: (l, i, v) => { canChange(l); const old = l.items[inRange(l, i)]; l.items[i] = v; return old },
      remove: (l, x) => { canChange(l); if (typeof x === 'number') return l.items.splice(inRange(l, x), 1)[0]; const at = l.items.findIndex(v => equals(v, x)); if (at >= 0) l.items.splice(at, 1); return at >= 0 },
      removeIf: (l, f) => { canChange(l); const before = l.items.length; l.items = l.items.filter(v => !fn(f)(v)); return l.items.length < before },
      clear: l => { canChange(l); l.items.length = 0 },
      indexOf: (l, v) => l.items.findIndex(x => equals(x, v)),
      sort: (l, c) => { canChange(l); l.items.sort(byComparator(c)) },
      reversed: l => list([...l.items].reverse()), subList: (l, a, b) => list(l.items.slice(a, b)),
      getFirst: l => first(l.items[0]), getLast: l => first(l.items.at(-1)),
      removeFirst: l => { canChange(l); first(l.items[0]); return l.items.shift() }, removeLast: l => { canChange(l); first(l.items[0]); return l.items.pop() },
    },
    Set: {
      ...collection,
      add: (s, v) => { canChange(s); const k = key(v); if (s.data.has(k)) return false; s.data.set(k, v); return true },
      addAll: (s, c) => { canChange(s); itemsOf(c).forEach(v => s.data.set(key(v), v)); return true },
      contains: (s, v) => s.data.has(key(v)),
      remove: (s, v) => { canChange(s); return s.data.delete(key(v)) }, clear: s => { canChange(s); s.data.clear() },
    },
    Map: {
      size: m => m.data.size, isEmpty: m => m.data.size === 0,
      get: (m, k) => m.data.get(key(k))?.value ?? null,
      getOrDefault: (m, k, d) => (m.data.has(key(k)) ? m.data.get(key(k)).value : d),
      containsKey: (m, k) => m.data.has(key(k)), containsValue: (m, v) => mapEntries(m).some(e => equals(e.value, v)),
      put: (m, k, v) => { canChange(m); const old = m.data.get(key(k)); if (old) { const was = old.value; old.value = v; return was } m.data.set(key(k), new JEntry(k, v)); return null },
      putIfAbsent: (m, k, v) => { canChange(m); const old = m.data.get(key(k)); if (old) return old.value; m.data.set(key(k), new JEntry(k, v)); return null },
      putAll: (m, o) => { canChange(m); mapEntries(o).forEach(e => methods.Map.put(m, e.key, e.value)) },
      computeIfAbsent: (m, k, f) => { canChange(m); if (!m.data.has(key(k))) m.data.set(key(k), new JEntry(k, fn(f)(k))); return m.data.get(key(k)).value },
      computeIfPresent: (m, k, f) => { canChange(m); const e = m.data.get(key(k)); if (!e) return null; e.value = fn(f)(k, e.value); return e.value },
      merge: (m, k, v, f) => { canChange(m); const e = m.data.get(key(k)); if (e) e.value = fn(f)(e.value, v); else m.data.set(key(k), new JEntry(k, v)); return m.data.get(key(k)).value },
      remove: (m, k) => { canChange(m); const old = m.data.get(key(k)); m.data.delete(key(k)); return old?.value ?? null },
      clear: m => { canChange(m); m.data.clear() },
      keySet: m => makeSet(mapEntries(m).map(e => e.key)), values: m => list(mapEntries(m).map(e => e.value)),
      entrySet: m => { const s = new JSet(); mapEntries(m).forEach(e => s.data.set(key(e.key), e)); return s },
      forEach: (m, f) => { mapEntries(m).forEach(e => fn(f)(e.key, e.value)) },
    },
    Entry: { getKey: e => e.key, getValue: e => e.value },
    Optional: {
      isPresent: o => o.value !== null, isEmpty: o => o.value === null,
      get: o => o.value ?? raise('NoSuchElementException', 'No value present'),
      orElse: (o, d) => o.value ?? d, orElseGet: (o, f) => o.value ?? fn(f)(),
      orElseThrow: (o, f) => o.value ?? (f ? rt.throwObject(fn(f)()) : raise('NoSuchElementException', 'No value present')),
      map: (o, f) => (o.value === null ? o : opt(fn(f)(o.value))), flatMap: (o, f) => (o.value === null ? o : fn(f)(o.value)),
      filter: (o, f) => (o.value !== null && fn(f)(o.value) ? o : opt(null)),
      ifPresent: (o, f) => { if (o.value !== null) fn(f)(o.value) },
      ifPresentOrElse: (o, f, g) => { if (o.value !== null) fn(f)(o.value); else fn(g)() },
      or: (o, f) => (o.value === null ? fn(f)() : o), stream: o => new JStream(o.value === null ? [] : [o.value]),
      getAsInt: o => methods.Optional.get(o), getAsLong: o => methods.Optional.get(o), getAsDouble: o => methods.Optional.get(o),
    },
    Stream: {
      filter: (s, f) => new JStream(s.items.filter(v => fn(f)(v)), s.kind),
      map: (s, f) => new JStream(s.items.map(v => fn(f)(v)), s.kind), mapToObj: (s, f) => new JStream(s.items.map(v => fn(f)(v))),
      mapToInt: (s, f) => new JStream(s.items.map(v => fn(f)(v)), 'int'), mapToLong: (s, f) => new JStream(s.items.map(v => fn(f)(v)), 'int'),
      mapToDouble: (s, f) => new JStream(s.items.map(v => D(num(fn(f)(v)))), 'double'), asDoubleStream: s => new JStream(s.items.map(v => D(num(v))), 'double'),
      boxed: s => new JStream(s.items), flatMap: (s, f) => new JStream(s.items.flatMap(v => fn(f)(v).items)),
      sorted: (s, c) => new JStream([...s.items].sort(byComparator(c)), s.kind),
      distinct: s => new JStream([...makeSet(s.items).data.values()], s.kind),
      limit: (s, n) => new JStream(s.items.slice(0, n), s.kind), skip: (s, n) => new JStream(s.items.slice(n), s.kind),
      peek: (s, f) => { s.items.forEach(v => fn(f)(v)); return s }, forEach: (s, f) => { s.items.forEach(v => fn(f)(v)) },
      toList: s => new JList([...s.items], true), collect: (s, c) => c.collect(s.items), count: s => s.items.length, toArray: s => new JArray([...s.items]),
      sum: s => (s.kind === 'double' ? D(total(s.items)) : total(s.items)),
      average: s => opt(s.items.length ? D(total(s.items) / s.items.length) : null),
      max: (s, c) => opt([...s.items].sort(byComparator(c)).at(-1)), min: (s, c) => opt([...s.items].sort(byComparator(c))[0]),
      reduce: (s, ...a) => (a.length === 1 ? opt(s.items.length ? s.items.reduce((x, y) => fn(a[0])(x, y)) : null) : s.items.reduce((x, y) => fn(a[1])(x, y), a[0])),
      anyMatch: (s, f) => s.items.some(v => fn(f)(v)), allMatch: (s, f) => s.items.every(v => fn(f)(v)), noneMatch: (s, f) => !s.items.some(v => fn(f)(v)),
      findFirst: s => opt(s.items[0]), findAny: s => opt(s.items[0]),
    },
    AtomicLong: {
      get: a => a.value, set: (a, v) => { a.value = v }, incrementAndGet: a => ++a.value, getAndIncrement: a => a.value++,
      decrementAndGet: a => --a.value, getAndDecrement: a => a.value--, addAndGet: (a, n) => (a.value += n), getAndAdd: (a, n) => { const v = a.value; a.value += n; return v },
    },
    StringBuilder: { append: (b, v) => { b.text += str(v); return b }, toString: b => b.text, length: b => b.text.length, reverse: b => { b.text = [...b.text].reverse().join(''); return b } },
    PrintStream: { println: (o, v = '') => rt.log(o.level, str(v)), print: (o, v) => rt.log(o.level, str(v)), printf: (o, p, ...a) => rt.log(o.level, format(p, a).replace(/\n$/, '')) },
    Logger: Object.fromEntries([['info', 'log'], ['debug', 'log'], ['warn', 'warn'], ['error', 'error']].map(([name, level]) => [name, (_, text, ...a) => {
      if (name === 'debug') return // hidden unless it's turned on, as in a real app
      let at = 0
      rt.log(level, str(text).replace(/\{\}/g, () => str(a[at++])))
    }])),
  }
  methods.AtomicInteger = methods.AtomicLong

  const collector = collect => new Native('Collector', { collect })
  const C = {
    toList: () => collector(v => list([...v])), toSet: () => collector(v => makeSet(v)), counting: () => collector(v => v.length),
    joining: (gap = '', open = '', close = '') => collector(v => open + v.map(str).join(gap) + close),
    summingInt: f => collector(v => total(v.map(x => fn(f)(x)))), summingLong: f => C.summingInt(f), summingDouble: f => collector(v => D(total(v.map(x => fn(f)(x))))),
    averagingInt: f => collector(v => D(v.length ? total(v.map(x => fn(f)(x))) / v.length : 0)), averagingDouble: f => C.averagingInt(f), averagingLong: f => C.averagingInt(f),
    mapping: (f, down) => collector(v => down.collect(v.map(x => fn(f)(x)))), filtering: (f, down) => collector(v => down.collect(v.filter(x => fn(f)(x)))),
    maxBy: c => collector(v => methods.Stream.max({ items: v }, c)), minBy: c => collector(v => methods.Stream.min({ items: v }, c)),
    groupingBy: (f, ...rest) => {
      const down = rest.at(-1) ?? C.toList()
      return collector(v => {
        const groups = new Map()
        for (const x of v) { const k = fn(f)(x); const id = key(k); if (!groups.has(id)) groups.set(id, [k, []]); groups.get(id)[1].push(x) }
        const out = rest.length === 2 ? fn(rest[0])() : new JMap()
        for (const [id, [k, items]] of groups) out.data.set(id, new JEntry(k, down.collect(items)))
        return out
      })
    },
    partitioningBy: (f, down = C.toList()) => collector(v => makeMap([[false, down.collect(v.filter(x => !fn(f)(x)))], [true, down.collect(v.filter(x => fn(f)(x)))]])),
    toMap: (k, value, merge) => collector(v => {
      const m = new JMap()
      for (const x of v) {
        const id = fn(k)(x)
        const old = m.data.get(key(id))
        if (old && !merge) raise('IllegalStateException', `Duplicate key ${str(id)}`)
        if (old) old.value = fn(merge)(old.value, fn(value)(x)); else m.data.set(key(id), new JEntry(id, fn(value)(x)))
      }
      return m
    }),
  }

  const comparator = compareFn => Object.assign((a, b) => compareFn(a, b), { comparator: true })
  const comparing = (f, c) => comparator((a, b) => byComparator(c)(fn(f)(a), fn(f)(b)))
  /** Methods on lambdas: Comparator.reversed, Predicate.negate and so on. */
  const lambdaMethods = {
    reversed: f => comparator((a, b) => -num(f(a, b))),
    thenComparing: (f, g, c) => { const next = fn(g).length === 2 || fn(g).comparator ? fn(g) : comparing(g, c); return comparator((a, b) => num(f(a, b)) || num(next(a, b))) },
    thenComparingInt: (f, g) => comparator((a, b) => num(f(a, b)) || compare(fn(g)(a), fn(g)(b))),
    negate: f => v => !f(v), and: (f, g) => v => f(v) && fn(g)(v), or: (f, g) => v => f(v) || fn(g)(v),
    andThen: (f, g) => (...a) => { const v = f(...a); return v === undefined ? fn(g)(...a) : fn(g)(v) },
  }

  const collectionOf = make => (...a) => { if (a.includes(null)) raise('NullPointerException', 'List.of, Set.of and Map.of don’t allow null'); return make(a.length === 1 && a[0] instanceof JArray ? a[0].items : a) }
  const wrap = { parseInt: parseWhole, parseLong: parseWhole, valueOf: v => (typeof v === 'string' ? parseWhole(v) : v), compare, toString: v => str(v), max: (a, b) => Math.max(a, b), min: (a, b) => Math.min(a, b), sum: (a, b) => a + b }
  const statics = {
    List: { of: collectionOf(a => new JList([...a], true)), copyOf: c => new JList([...itemsOf(c)], true) },
    Set: { of: collectionOf(a => makeSet(a, false, true)), copyOf: c => makeSet(itemsOf(c), false, true) },
    Map: {
      of: (...a) => { if (a.includes(null)) raise('NullPointerException', 'Map.of doesn’t allow null'); return makeMap(Array.from({ length: a.length / 2 }, (_, i) => [a[2 * i], a[2 * i + 1]]), false, true) },
      entry: (k, v) => new JEntry(k, v), ofEntries: (...a) => makeMap(a.map(e => [e.key, e.value]), false, true), copyOf: m => makeMap(mapEntries(m).map(e => [e.key, e.value]), false, true),
    },
    Arrays: { asList: (...a) => list(a.length === 1 && a[0] instanceof JArray ? a[0].items : a), stream: a => new JStream([...a.items]), toString: a => `[${a.items.map(str).join(', ')}]` },
    Stream: { of: (...a) => new JStream(a.length === 1 && a[0] instanceof JArray ? a[0].items : a), empty: () => new JStream([]) },
    IntStream: { range: (a, b) => new JStream(Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i), 'int'), rangeClosed: (a, b) => new JStream(Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i), 'int') },
    Collections: { emptyList: () => new JList([], true), unmodifiableList: l => new JList(l.items, true), sort: (l, c) => methods.List.sort(l, c), max: l => first([...itemsOf(l)].sort(compare).at(-1)), min: l => first([...itemsOf(l)].sort(compare)[0]), reverse: l => { l.items.reverse() } },
    Optional: { of: v => (v === null ? raise('NullPointerException', 'Optional.of needs a value. Use Optional.ofNullable.') : opt(v)), ofNullable: v => opt(v), empty: () => opt(null) },
    Collectors: C,
    Comparator: { comparing, comparingInt: comparing, comparingLong: comparing, comparingDouble: comparing, naturalOrder: () => comparator(compare), reverseOrder: () => comparator((a, b) => compare(b, a)) },
    Function: { identity: () => v => v },
    Objects: { equals, toString: v => str(v), isNull: v => v === null, nonNull: v => v !== null, hash: (...a) => [...a.map(key).join('|')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 1), requireNonNull: (v, message = null) => v ?? raise('NullPointerException', message), requireNonNullElse: (v, d) => v ?? d },
    Math: {
      ...Object.fromEntries(['max', 'min'].map(n => [n, (a, b) => same([a, b], Math[n](num(a), num(b)))])), abs: a => same([a], Math.abs(num(a))),
      round: a => Math.round(num(a)), floor: a => D(Math.floor(num(a))), ceil: a => D(Math.ceil(num(a))), sqrt: a => D(Math.sqrt(num(a))), pow: (a, b) => D(num(a) ** num(b)), random: () => D(Math.random()),
    },
    Integer: wrap, Long: wrap,
    Double: { parseDouble: s => (Number.isNaN(Number(s)) || !s?.trim() ? raise('NumberFormatException', `For input string: "${s}"`) : D(Number(s))), valueOf: v => D(num(typeof v === 'string' ? Number(v) : v)), compare, toString: v => str(v) },
    Boolean: { parseBoolean: s => s?.toLowerCase() === 'true', valueOf: s => s === true || s === 'true' },
    String: { valueOf: v => str(v), format: (p, ...a) => format(p, a), join: (gap, ...a) => (a.length === 1 && typeof a[0] !== 'string' ? itemsOf(a[0]) : a).map(str).join(gap) },
    Character: { isDigit: c => /\d/.test(c.v), isLetter: c => /\p{L}/u.test(c.v), isUpperCase: c => c.v !== c.v.toLowerCase() },
    LoggerFactory: { getLogger: () => new Native('Logger') },
    System: { currentTimeMillis: () => Date.now(), nanoTime: () => Date.now() * 1e6, lineSeparator: () => '\n' },
    Thread: { sleep: () => undefined },
  }
  const constants = {
    Integer: { MAX_VALUE: 2147483647, MIN_VALUE: -2147483648 }, Long: { MAX_VALUE: Number.MAX_SAFE_INTEGER, MIN_VALUE: Number.MIN_SAFE_INTEGER },
    Math: { PI: D(Math.PI) }, System: { out: new Native('PrintStream', { level: 'log' }), err: new Native('PrintStream', { level: 'error' }) },
    Boolean: { TRUE: true, FALSE: false }, String: { CASE_INSENSITIVE_ORDER: comparator((a, b) => compare(a.toLowerCase(), b.toLowerCase())) },
  }

  const listFrom = c => list(c && typeof c === 'object' ? [...itemsOf(c)] : [])
  const setFrom = sorted => c => makeSet(c && typeof c === 'object' ? itemsOf(c) : [], sorted)
  const mapFrom = sorted => m => makeMap(m && typeof m === 'object' ? mapEntries(m).map(e => [e.key, e.value]) : [], sorted)
  const construct = {
    ArrayList: listFrom, LinkedList: listFrom, CopyOnWriteArrayList: listFrom,
    HashSet: setFrom(false), LinkedHashSet: setFrom(false), TreeSet: setFrom(true),
    HashMap: mapFrom(false), LinkedHashMap: mapFrom(false), ConcurrentHashMap: mapFrom(false), TreeMap: mapFrom(true),
    AtomicLong: (v = 0) => new Native('AtomicLong', { value: v }), AtomicInteger: (v = 0) => new Native('AtomicInteger', { value: v }),
    StringBuilder: (v = '') => new Native('StringBuilder', { text: str(v) }), Object: () => new JObj({ name: 'Object', kind: 'class', supers: [] }),
  }

  const kindOf = v => {
    if (typeof v === 'string') return 'String'
    if (typeof v === 'boolean') return 'Boolean'
    if (v instanceof Native) return v.type
    if (v instanceof JList) return 'List'
    if (v instanceof JMap) return 'Map'
    if (v instanceof JSet) return 'Set'
    if (v instanceof JStream) return 'Stream'
    if (v instanceof JOptional) return 'Optional'
    if (v instanceof JEntry) return 'Entry'
    return 'number'
  }

  return { methods, statics, constants, construct, lambdaMethods, kindOf, itemsOf, mapEntries, makeMap, ClassRef }
}

// Names the checker accepts even though no code declares them.
export const LIBRARY_TYPES = new Set(`Object String Integer Long Double Float Boolean Character Short Byte Number Void Iterable Collection List Set Map Optional Stream IntStream
  LongStream DoubleStream ArrayList LinkedList HashSet LinkedHashSet TreeSet HashMap LinkedHashMap TreeMap ConcurrentHashMap ConcurrentMap CopyOnWriteArrayList Arrays Collections Collectors Comparator Comparable
  Function BiFunction Supplier Callable Consumer BiConsumer Predicate UnaryOperator BinaryOperator Runnable Objects Math System Thread AtomicLong AtomicInteger StringBuilder
  Logger LoggerFactory Override Record Enum Entry`.split(/\s+/))
