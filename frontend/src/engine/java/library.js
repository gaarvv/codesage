// The slice of Java's standard library that the lessons use.
import { STREAM_TYPES } from './streams.js'
import { THREAD_TYPES } from './threads.js'
import { Chr, ClassRef, Dbl, exact, JArray, JEntry, JList, JMap, JOptional, JSet, JStream, JObj, JView, LONG_MAX, Native, num, SHARED, typeName } from './values.js'
import { JavaError } from './parser.js'
import { REFLECT_TYPES } from './reflect.js'
import { UNITS } from './steps.js'

/** `rt` gives the library Java equality, printing, comparison and exceptions. */
export function createLibrary(rt) {
  const { raise, str, equals, key, compare, fn } = rt
  const D = v => new Dbl(v)
  const list = (items = [], type = 'ArrayList') => new JList(items, false, type)
  const opt = (v, kind = null) => new JOptional(v ?? null, kind)
  /** An array knows what it was made for, because an int[] starts with zeros and an Object[] with nulls. */
  const array = (items, of = 'Object') => Object.assign(new JArray(items), { of: { name: of, args: [], dims: 0 } })
  const none = (message = null) => raise('NoSuchElementException', message)
  const first = (v, message) => (v === undefined ? none(message) : v)
  const total = items => items.reduce((n, v) => n + num(v), 0)
  const same = (items, value) => (items.some(v => v instanceof Dbl) ? D(value) : value)
  const byComparator = c => (c ? (a, b) => num(fn(c)(a, b)) : compare)
  const power = n => { let p = 1; while (p < n) p *= 2; return p }
  /** An object of a class that extends a collection holds a real one inside. */
  const bare = v => (v instanceof JObj && v.base ? v.base : v)

  // ---- hashCode, exactly as Java works it out, because the order of a HashMap follows from it ----
  function hash(v) {
    if (v === null || v === undefined) return 0
    if (typeof v === 'string') { let h = 0; for (let i = 0; i < v.length; i++) h = (Math.imul(h, 31) + v.charCodeAt(i)) | 0; return h }
    if (typeof v === 'number') { if (v === (v | 0)) return v; const b = exact(v); return Number(BigInt.asIntN(32, b ^ (BigInt.asUintN(64, b) >> 32n))) }
    if (typeof v === 'boolean') return v ? 1231 : 1237
    if (v instanceof Chr) return v.v.charCodeAt(0)
    if (v instanceof Dbl) { const bits = new DataView(new ArrayBuffer(8)); bits.setFloat64(0, v.v); return bits.getInt32(0) ^ bits.getInt32(4) }
    const plain = bare(v)
    if (plain instanceof JList && !IDENTITY.has(plain.type)) return combine(plain.items, 1)
    if (plain instanceof JSet) return total(itemsOf(plain).map(hash)) | 0
    if (plain instanceof JMap) return total(mapEntries(plain).map(hash)) | 0
    if (v instanceof JEntry) return hash(v.key) ^ hash(v.value)
    if (v instanceof JOptional) return hash(v.value)
    if (v instanceof Native && v.same !== undefined) return typeof v.same === 'object' ? rt.identity(v.same) : hash(v.same)
    if (v instanceof JObj) {
      const own = rt.findMethods(v.cls, 'hashCode').find(m => !m.params.length)
      if (own) return rt.invokeMethod(v, own, [])
      if (v.cls.kind === 'record') return combine(v.cls.components.map(c => v.f[c.name]), 0)
    }
    return rt.identity(v)
  }
  const combine = (items, start) => items.reduce((h, v) => (Math.imul(h, 31) + hash(v)) | 0, start)

  // ---- Maps, and the sets made of them ----
  const newMap = (order, type, room = null, by = null) => Object.assign(new JMap(order, type), { room, by })
  const orderOf = m => byComparator(m.by)
  const canChange = c => { if (c.fixed) raise('UnsupportedOperationException', null, 'List.of and Map.of make collections that can’t be changed. Use new ArrayList<>() or new HashMap<>().') }
  /** The place an entry has or would get. Two different keys may have the same hashCode, so equals has the last word. */
  function slot(m, k) {
    const base = key(k)
    if (!(k instanceof JObj) || !rt.findMethods(k.cls, 'hashCode').length) return base
    let free = null
    for (let i = 0; i <= (m.clashes ?? 0) + 1; i++) {
      const at = i ? `${base}~${i}` : base
      const there = m.data.get(at)
      if (!there) free ??= at
      else if (there.key === k || equals(k, there.key)) return at
      else m.clashes = Math.max(m.clashes ?? 0, i)
    }
    return free
  }
  const asks = (m, k) => m.order === 'sorted' && (m.by || (k instanceof JObj && k.cls.kind !== 'enum'))
  function find(m, k) {
    if (k === null && (m.type === 'ConcurrentHashMap' || (m.order === 'sorted' && !m.by))) raise('NullPointerException', null, `A ${m.type} can’t have null as a key.`)
    if (!asks(m, k)) return m.data.get(slot(m, k))
    const by = orderOf(m)
    for (const e of m.data.values()) if (num(by(k, e.key)) === 0) return e
    return undefined
  }
  function add(m, k, v) {
    if (v === null && SHARED.has(m.type)) raise('NullPointerException', null, `A ${m.type} can’t hold null.`)
    const e = new JEntry(k, v)
    e.at = asks(m, k) ? `#${(m.added = (m.added ?? 0) + 1)}` : slot(m, k)
    if (m.order === 'hash') {
      e.hash = hash(k)
      m.room ??= 16
      if (m.data.size + 1 > m.room * 0.75 - (m.type === 'ConcurrentHashMap' ? 1 : 0)) m.room *= 2
    }
    m.data.set(e.at, e)
    m.mod++
    if (m.self && rt.invoke(m.self, 'removeEldestEntry', [m.data.values().next().value])) drop(m, m.data.values().next().value)
    return e
  }
  function drop(m, e) { if (m.data.delete(e.at)) m.mod++ }
  /** A LinkedHashMap can keep the entry that was used last at its end. */
  const used = (m, e) => { if (m.byUse && e) { m.data.delete(e.at); m.data.set(e.at, e); m.mod++ } return e }
  function put(m, k, v) {
    canChange(m)
    const e = find(m, k)
    if (!e) { add(m, k, v); return null }
    if (v === null && SHARED.has(m.type)) raise('NullPointerException')
    const was = e.value
    e.value = v
    used(m, e)
    return was
  }
  function mapEntries(map) {
    const m = bare(map)
    const all = [...m.data.values()]
    if (m.order === 'sorted') { const by = orderOf(m); return all.sort((a, b) => by(a.key, b.key)) }
    if (m.order !== 'hash') return all
    const place = e => (e.hash ^ (e.hash >>> 16)) & (m.room - 1)
    return all.sort((a, b) => place(a) - place(b))
  }
  /** Before many entries are added at once, a HashMap makes room for them. */
  const makeRoom = (m, count) => { if (m.order !== 'hash' || !count) return; if (m.room === null) m.room = power(Math.trunc(count / 0.75 + 1)); else while (count > m.room * 0.75) m.room *= 2 }
  const makeMap = (entries, m = new JMap()) => { for (const [k, v] of entries) put(m, k, v); return m }
  const makeSet = (items, map = new JMap(), type = 'Set') => { for (const v of items) if (!find(map, v)) add(map, v, true); return new JSet(map, type) }
  /** The same collection, but nobody can change it through this one. */
  const locked = (c, type) => { const under = bare(c); if (under instanceof JSet) return new JSet(locked(under.map), 'Set'); return Object.create(under, { fixed: { value: true }, type: { value: type ?? under.type } }) }

  // ---- Lists, queues and what they have in common ----
  /** Everything in it, in the order a loop would find it. */
  function itemsOf(c) {
    const v = bare(c)
    if (v === null) raise('NullPointerException', 'The list is null')
    if (v instanceof JSet) return mapEntries(v.map).map(e => e.key)
    if (v instanceof JView) return v.part === 'values' ? mapEntries(v.map).map(e => e.value) : mapEntries(v.map)
    if (v instanceof JObj) { const out = []; for (const w = walk(v); w.more();) out.push(w.next()); return out }
    return v.items
  }
  /** Changes the items of a list. A part made with subList passes the change on. */
  function change(l, action) {
    canChange(l)
    const items = l.items
    const before = items.length
    const out = action(items)
    if (l.whole) { if (items.length !== before && l.whole.length === before) l.length = items.length; l.write(items, before) }
    if (items.length !== before) l.mod++
    return out
  }
  /** Each kind of list says it in words of its own. */
  function inRange(l, i, adding = false) {
    const n = l.items.length
    if (i >= 0 && i < n) return i
    const own = l.fixed === true && Object.hasOwn(l, 'items') // made by List.of or toList()
    if (adding || l.type === 'LinkedList') raise('IndexOutOfBoundsException', `Index: ${i}, Size: ${n}`)
    if (l.type === 'Stack') raise('ArrayIndexOutOfBoundsException', `Array index out of range: ${i}`)
    if (own && !l.streamed && (n === 1 || n === 2)) raise('IndexOutOfBoundsException', `Index: ${i} Size: ${n}`)
    return raise(own || l.fixed === 'size' || l.type === 'CopyOnWriteArrayList' ? 'ArrayIndexOutOfBoundsException' : 'IndexOutOfBoundsException', `Index ${i} out of bounds for length ${n}`)
  }
  const some = (l, v) => { if (v === null && l.type === 'ArrayDeque') raise('NullPointerException', null, 'An ArrayDeque can’t hold null.'); return v }
  const changed = () => raise('ConcurrentModificationException', null, 'It changed while a loop was still reading it. Use removeIf, or loop over a copy.')

  /** Goes through a collection like Java's iterators do, which notice changes made by somebody else. */
  function walk(c) {
    const v = bare(c)
    if (v === null) raise('NullPointerException', 'The list is null')
    if (v instanceof JObj) {
      const it = rt.invoke(v, 'iterator', [])
      return it instanceof Native ? it.walk : { more: () => rt.invoke(it, 'hasNext', []), next: () => rt.invoke(it, 'next', []), remove: () => rt.invoke(it, 'remove', []) }
    }
    let last = null
    const illegal = () => raise('IllegalStateException', null, 'Call next() before remove(), once for each.')
    if (v instanceof JSet || v instanceof JView) {
      const m = v.map
      const all = mapEntries(m)
      const calm = SHARED.has(m.type)
      let [i, mod] = [0, m.mod]
      const skip = () => { while (calm && i < all.length && m.data.get(all[i].at) !== all[i]) i++ }
      return {
        more: () => { skip(); return i < all.length },
        next: () => { skip(); if (!calm && m.mod !== mod) changed(); last = i < all.length ? all[i++] : none(); return v instanceof JSet ? last.key : v.part === 'values' ? last.value : last },
        remove: () => { canChange(m); if (!last) illegal(); drop(m, last); last = null; mod = m.mod },
      }
    }
    // These two let you go on: they show what was there when the loop began.
    if (v instanceof JArray || v.type === 'CopyOnWriteArrayList') {
      const all = [...v.items]
      let i = 0
      return { more: () => i < all.length, next: () => (last = { v: i < all.length ? all[i++] : none() }).v, remove: () => { if (!last) illegal(); const at = v.items.indexOf(last.v); if (at >= 0) v.items.splice(at, 1); last = null } }
    }
    let [i, mod] = [0, v.mod]
    return {
      more: () => i !== v.items.length,
      next: () => { if (v.mod !== mod) changed(); if (i >= v.items.length) none(); last = i; return v.items[i++] },
      remove: () => { canChange(v); if (last === null) illegal(); if (v.mod !== mod) changed(); if (v.type === 'PriorityQueue') takeAt(v, last); else change(v, items => items.splice(last, 1)); i = last; last = null; mod = v.mod },
    }
  }
  const iterator = w => new Native('Iterator', { walk: w })

  /** Keeps what `test` wants, in any collection. */
  function keep(c, test) {
    if (c instanceof JList) {
      canChange(c)
      const left = c.items.filter(v => test(v))
      const went = left.length < c.items.length
      if (went) change(c, items => { items.splice(0, items.length, ...left) })
      if (went && c.type === 'PriorityQueue') heapify(c)
      return went
    }
    canChange(c.map)
    const out = mapEntries(c.map).filter(e => !test(c instanceof JSet ? e.key : c.part === 'values' ? e.value : e))
    out.forEach(e => drop(c.map, e))
    return out.length > 0
  }
  const has = (c, v) => (c instanceof JSet ? Boolean(find(c.map, v)) : itemsOf(c).some(x => equals(x, v)))
  /** What forEach goes through, one by one. In steps.js, others may get a turn after each of them. */
  const rounds = {
    *collection(c) {
      const mod = c.mod
      for (const v of [...itemsOf(c)]) { yield [v]; if (c instanceof JList && c.mod !== mod && c.type !== 'CopyOnWriteArrayList') changed() }
    },
    *map(m) {
      const mod = m.mod
      for (const e of mapEntries(m)) { yield [e.key, e.value]; if (m.order === 'sorted' && m.mod !== mod) changed() }
      if (!SHARED.has(m.type) && m.mod !== mod) changed()
    },
    *stream(s) { for (const v of take(s)) yield [v] },
    of: c => (c instanceof JMap ? rounds.map(c) : c instanceof JStream ? rounds.stream(c) : c instanceof JList || c instanceof JSet || c instanceof JView ? rounds.collection(c) : null),
  }
  const collection = {
    size: c => (c instanceof JList ? c.items.length : c.map.data.size),
    isEmpty: c => collection.size(c) === 0,
    stream: c => new JStream(itemsOf(c)), parallelStream: c => collection.stream(c),
    forEach: (c, f) => { for (const a of rounds.collection(c)) fn(f)(...a) },
    contains: has,
    containsAll: (c, other) => itemsOf(other).every(v => has(c, v)),
    toArray: c => array([...itemsOf(c)]),
    iterator: c => iterator(walk(c)),
    removeIf: (c, f) => keep(c, v => !fn(f)(v)),
    removeAll: (c, other) => { const o = bare(other); return keep(c, v => !has(o, v)) },
    retainAll: (c, other) => { const o = bare(other); return keep(c, v => has(o, v)) },
    clear: c => { keep(c, () => false) },
  }
  const removeFrom = (l, v) => { const at = l.items.findIndex(x => equals(v, x)); if (at >= 0) change(l, items => items.splice(at, 1)); return at >= 0 }
  const queue = {
    ...collection,
    add: (l, v) => { some(l, v); change(l, items => items.push(v)); return true },
    addAll: (l, c) => { const more = itemsOf(c); more.forEach(v => some(l, v)); change(l, items => items.push(...more)); return more.length > 0 },
    offer: (l, v) => queue.add(l, v),
    poll: l => (l.items.length ? change(l, items => items.shift()) : null), peek: l => l.items[0] ?? null,
    element: l => first(l.items[0]), remove: (l, ...a) => (a.length ? removeFrom(l, a[0]) : l.items.length ? queue.poll(l) : none()),
  }
  const deque = {
    ...queue,
    addFirst: (l, v) => { some(l, v); change(l, items => items.unshift(v)) }, addLast: (l, v) => { queue.add(l, v) }, push: (l, v) => deque.addFirst(l, v),
    offerFirst: (l, v) => { deque.addFirst(l, v); return true }, offerLast: (l, v) => queue.add(l, v),
    pollFirst: l => queue.poll(l), pollLast: l => (l.items.length ? change(l, items => items.pop()) : null), peekFirst: l => queue.peek(l), peekLast: l => l.items.at(-1) ?? null,
    removeFirst: l => (l.items.length ? queue.poll(l) : none()), removeLast: l => (l.items.length ? deque.pollLast(l) : none()), pop: l => deque.removeFirst(l),
    getFirst: l => first(l.items[0]), getLast: l => first(l.items.at(-1)), descendingIterator: l => iterator(walk(new JArray([...l.items].reverse()))),
    removeFirstOccurrence: (l, v) => removeFrom(l, v), reversed: l => list([...l.items].reverse(), l.type),
  }
  const listTable = {
    ...collection,
    get: (l, i) => l.items[inRange(l, i)],
    add: (l, ...a) => { if (l.bag?.asleep && a.length === 1) return l.bag.later(a[0]); if (a.length === 1) { change(l, items => items.push(a[0])); return true } canChange(l); if (a[0] !== l.items.length) inRange(l, a[0], true); change(l, items => { items.splice(a[0], 0, a[1]) }); return undefined },
    addAll: (l, ...a) => { const more = [...itemsOf(a.at(-1))]; change(l, items => { items.splice(a.length === 2 ? a[0] : items.length, 0, ...more) }); return more.length > 0 },
    addIfAbsent: (l, v) => !has(l, v) && listTable.add(l, v),
    set: (l, i, v) => { if (l.fixed !== 'size') canChange(l); const old = l.items[inRange(l, i)]; if (l.whole) change(l, items => { items[i] = v }); else l.items[i] = v; return old },
    remove: (l, x, byValue = typeof x !== 'number') => (canChange(l), byValue ? removeFrom(l, x) : change(l, items => items.splice(inRange(l, x), 1)[0])),
    indexOf: (l, v) => l.items.findIndex(x => equals(v, x)), lastIndexOf: (l, v) => l.items.findLastIndex(x => equals(v, x)),
    sort: (l, c) => { canChange(l); change(l, items => { items.sort(byComparator(c)) }); l.mod++ }, replaceAll: (l, f) => { change(l, items => { items.forEach((v, i) => { items[i] = fn(f)(v) }) }) },
    reversed: l => list([...l.items].reverse()), subList: (l, a, b) => { if (a < 0 || b > l.items.length || a > b) raise('IndexOutOfBoundsException', a < 0 ? `fromIndex = ${a}` : b > l.items.length ? `toIndex = ${b}` : `fromIndex(${a}) > toIndex(${b})`); return new Part(l, a, b - a) },
    getFirst: l => first(l.items[0]), getLast: l => first(l.items.at(-1)), addFirst: (l, v) => { change(l, items => items.unshift(v)) }, addLast: (l, v) => { change(l, items => items.push(v)) },
    removeFirst: l => { canChange(l); first(l.items[0]); return change(l, items => items.shift()) }, removeLast: l => { canChange(l); first(l.items[0]); return change(l, items => items.pop()) },
  }
  const emptyStack = l => { if (!l.items.length) raise('EmptyStackException') }

  // A PriorityQueue is a heap: only its first place is sorted, and printing it shows that.
  const before = l => byComparator(l.by)
  function rise(l, k, v) { const by = before(l); while (k > 0) { const up = (k - 1) >>> 1; if (by(v, l.items[up]) >= 0) break; l.items[k] = l.items[up]; k = up } l.items[k] = v }
  function sink(l, k, v) {
    const by = before(l)
    const n = l.items.length
    while (k < n >>> 1) { let child = 2 * k + 1; if (child + 1 < n && by(l.items[child], l.items[child + 1]) > 0) child++; if (by(v, l.items[child]) <= 0) break; l.items[k] = l.items[child]; k = child }
    l.items[k] = v
  }
  const heapify = l => { for (let i = (l.items.length >>> 1) - 1; i >= 0; i--) sink(l, i, l.items[i]) }
  function takeAt(l, i) {
    const out = l.items[i]
    const moved = l.items.pop()
    l.mod++
    if (i < l.items.length) { sink(l, i, moved); if (l.items[i] === moved) rise(l, i, moved) }
    return out
  }
  const priority = {
    ...collection,
    add: (l, v) => { if (v === null) raise('NullPointerException'); l.mod++; l.items.push(v); if (l.items.length === 1) before(l)(v, v); else rise(l, l.items.length - 1, v); return true },
    offer: (l, v) => priority.add(l, v), addAll: (l, c) => { [...itemsOf(c)].forEach(v => priority.add(l, v)); return true },
    poll: l => (l.items.length ? takeAt(l, 0) : null), peek: l => l.items[0] ?? null, element: l => first(l.items[0]),
    remove: (l, ...a) => { if (!a.length) return l.items.length ? takeAt(l, 0) : none(); const at = l.items.findIndex(x => equals(a[0], x)); if (at >= 0) takeAt(l, at); return at >= 0 },
  }

  const setTable = {
    ...collection,
    add: (s, v) => { if (s.view) raise('UnsupportedOperationException'); canChange(s); if (find(s.map, v)) return false; add(s.map, v, true); return true },
    addAll: (s, c) => itemsOf(c).map(v => setTable.add(s, v)).includes(true),
    remove: (s, v) => { canChange(s); const e = find(s.map, v); if (e) drop(s.map, e); return Boolean(e) },
  }
  /** The nearest entry on one side of a key, in a sorted map. */
  const near = (m, k, side, orSame) => { const by = orderOf(m); const all = mapEntries(m); const good = e => { const c = num(by(e.key, k)) * side; return c > 0 || (orSame && c === 0) }; return (side > 0 ? all.find(good) : all.findLast(good)) ?? null }
  const NEAR = { floor: [-1, true], ceiling: [1, true], lower: [-1, false], higher: [1, false] }
  const cut = (m, good) => { const out = newMap('sorted', m.type, null, m.by); for (const e of mapEntries(m)) if (good(e.key)) add(out, e.key, e.value); return out }
  const upTo = (m, k, orSame = false) => cut(m, x => { const c = num(orderOf(m)(x, k)); return c < 0 || (orSame && c === 0) })
  const from = (m, k, orSame = true) => cut(m, x => { const c = num(orderOf(m)(x, k)); return c > 0 || (orSame && c === 0) })
  const backwards = m => { const by = orderOf(m); const out = newMap('sorted', m.type, null, comparator((a, b) => num(by(b, a)))); for (const e of mapEntries(m)) add(out, e.key, e.value); return out }
  const asSet = m => new JSet(m, 'TreeSet')
  const sortedSet = {
    ...setTable,
    first: s => first(itemsOf(s)[0]), last: s => first(itemsOf(s).at(-1)),
    ...Object.fromEntries(Object.entries(NEAR).map(([name, how]) => [name, (s, v) => near(s.map, v, ...how)?.key ?? null])),
    pollFirst: s => { const [e] = mapEntries(s.map); if (e) drop(s.map, e); return e?.key ?? null }, pollLast: s => { const e = mapEntries(s.map).at(-1); if (e) drop(s.map, e); return e?.key ?? null },
    headSet: (s, v, orSame) => asSet(upTo(s.map, v, orSame)), tailSet: (s, v, orSame) => asSet(from(s.map, v, orSame)), subSet: (s, a, b) => asSet(upTo(from(s.map, a), b)), descendingSet: s => asSet(backwards(s.map)),
    getFirst: s => sortedSet.first(s), getLast: s => sortedSet.last(s), descendingIterator: s => iterator(walk(asSet(backwards(s.map)))),
  }

  /** Works out a new value for a key; null takes the entry out. */
  const settle = (m, k, e, v) => {
    if (v === null) { if (e) drop(m, e); return null }
    if (e) { e.value = v; used(m, e) } else add(m, k, v)
    return v
  }
  /** Runs a function that must not change the map itself. */
  const undisturbed = (m, action) => { const mod = m.mod; const v = action(); if (m.mod !== mod && !(rt.turns && SHARED.has(m.type))) changed(); return v }
  const mapTable = {
    size: m => m.data.size, isEmpty: m => m.data.size === 0,
    get: (m, k) => used(m, find(m, k))?.value ?? null,
    getOrDefault: (m, k, d) => { const e = find(m, k); return e ? used(m, e).value : d },
    containsKey: (m, k) => Boolean(find(m, k)), containsValue: (m, v) => mapEntries(m).some(e => equals(e.value, v)),
    put, putIfAbsent: (m, k, v) => { canChange(m); const e = find(m, k); if (e && e.value !== null) return used(m, e).value; settle(m, k, e, v); if (v === null) add(m, k, v); return null },
    putAll: (m, o) => { canChange(m); const all = mapEntries(o); makeRoom(m, all.length); all.forEach(e => put(m, e.key, e.value)) },
    compute: (m, k, f) => { canChange(m); const e = find(m, k); return settle(m, k, e, undisturbed(m, () => fn(f)(k, e?.value ?? null))) },
    computeIfAbsent: (m, k, f) => { canChange(m); const e = find(m, k); if (e && e.value !== null) return used(m, e).value; return settle(m, k, e, undisturbed(m, () => fn(f)(k))) },
    computeIfPresent: (m, k, f) => { canChange(m); const e = find(m, k); return e && e.value !== null ? settle(m, k, e, undisturbed(m, () => fn(f)(k, e.value))) : null },
    merge: (m, k, v, f) => { canChange(m); if (v === null) raise('NullPointerException'); const e = find(m, k); return settle(m, k, e, e && e.value !== null ? undisturbed(m, () => fn(f)(e.value, v)) : v) },
    replace: (m, k, ...a) => { canChange(m); const e = find(m, k); if (a.length === 2) { if (!e || !equals(e.value, a[0])) return false; e.value = a[1]; return true } if (!e) return null; const was = e.value; e.value = a[0]; return was },
    replaceAll: (m, f) => { canChange(m); mapEntries(m).forEach(e => { e.value = fn(f)(e.key, e.value) }) },
    remove: (m, k, ...a) => { canChange(m); const e = find(m, k); if (a.length) { if (!e || !equals(e.value, a[0])) return false; drop(m, e); return true } if (e) drop(m, e); return e?.value ?? null },
    clear: m => { canChange(m); m.data.clear(); m.mod++ },
    keySet: m => new JSet(m, 'Set', true), values: m => new JView(m, 'values'), entrySet: m => new JView(m, 'entries'),
    forEach: (m, f) => { for (const a of rounds.map(m)) fn(f)(...a) },
  }
  const keyOf = e => (e ? e.key : null)
  const copyOf = e => (e ? new JEntry(e.key, e.value) : null)
  const ends = { firstEntry: m => copyOf(mapEntries(m)[0]), lastEntry: m => copyOf(mapEntries(m).at(-1)), pollFirstEntry: m => { const [e] = mapEntries(m); if (e) drop(m, e); return e ?? null }, pollLastEntry: m => { const e = mapEntries(m).at(-1); if (e) drop(m, e); return e ?? null } }
  /** Puts an entry in front of all others, or behind them, wherever it was before. */
  const placed = (inFront, was) => (m, k, v) => {
    const e = find(m, k)
    const old = was(e)
    if (e) { e.value = v; m.data.delete(e.at); m.data.set(e.at, e); m.mod++ } else add(m, k, v)
    if (inFront) { const [last] = [...m.data.values()].slice(-1); const others = [...m.data].slice(0, -1); m.data.clear(); m.data.set(last.at, last); for (const [at, o] of others) m.data.set(at, o) }
    return old
  }
  const linkedMap = { ...mapTable, ...ends, putFirst: placed(true, e => e?.value ?? null), putLast: placed(false, e => e?.value ?? null) }
  const linkedSet = {
    ...setTable,
    getFirst: s => first(itemsOf(s)[0]), getLast: s => first(itemsOf(s).at(-1)),
    removeFirst: s => first(ends.pollFirstEntry(s.map)?.key), removeLast: s => first(ends.pollLastEntry(s.map)?.key),
    addFirst: (s, v) => { placed(true, () => undefined)(s.map, v, true) }, addLast: (s, v) => { placed(false, () => undefined)(s.map, v, true) },
  }
  const sortedMap = {
    ...mapTable, ...ends,
    firstKey: m => first(mapEntries(m)[0]?.key), lastKey: m => first(mapEntries(m).at(-1)?.key),
    ...Object.fromEntries(Object.entries(NEAR).flatMap(([name, how]) => [[`${name}Key`, (m, k) => keyOf(near(m, k, ...how))], [`${name}Entry`, (m, k) => copyOf(near(m, k, ...how))]])),
    headMap: upTo, tailMap: from, subMap: (m, a, b) => upTo(from(m, a), b), descendingMap: backwards, descendingKeySet: m => new JSet(backwards(m), 'Set', true), navigableKeySet: m => new JSet(m, 'TreeSet', true),
  }

  // ---- Text and numbers ----
  /** Rounds the digits that Java would print, half up. */
  function fixed(v, places) {
    const [digits, power = 0] = String(Math.abs(v)).split('e')
    const [whole, rest = ''] = digits.split('.')
    let scale = rest.length - Number(power)
    let n = BigInt(whole + rest)
    if (scale > places) { const unit = 10n ** BigInt(scale - places); n = (n + unit / 2n) / unit; scale = places }
    n *= 10n ** BigInt(places - scale)
    const text = String(n).padStart(places + 1, '0')
    return (v < 0 || Object.is(v, -0) ? '-' : '') + (places ? `${text.slice(0, -places)}.${text.slice(-places)}` : text)
  }
  const longName = v => (typeof v === 'string' ? 'java.lang.String' : v instanceof Dbl ? 'java.lang.Double' : v instanceof Chr ? 'java.lang.Character' : typeof v === 'boolean' ? 'java.lang.Boolean' : typeof v === 'number' ? 'java.lang.Integer' : typeName(v))
  function format(pattern, args) {
    let at = 0
    return pattern.replace(/%([-+0, (]*)(\d*)(?:\.(\d+))?([a-zA-Z%])/g, (all, flags, width, places, kind) => {
      if (kind === 'n') return '\n'
      const pad = text => { const w = Number(width) || 0; return flags.includes('-') ? text.padEnd(w) : flags.includes('0') ? (/^[-+]/.test(text) ? text[0] + text.slice(1).padStart(w - 1, '0') : text.padStart(w, '0')) : text.padStart(w) }
      if (kind === '%') return pad('%')
      if (at >= args.length) raise('MissingFormatArgumentException', `Format specifier '${all}'`)
      const v = args[at++]
      const wrong = () => raise('IllegalFormatConversionException', `${kind} != ${longName(v)}`)
      const sign = text => (flags.includes('+') && !text.startsWith('-') ? `+${text}` : text)
      const group = text => (flags.includes(',') ? text.replace(/^-?\d+/, n => n.replace(/\B(?=(\d{3})+(?!\d))/g, ',')) : text)
      if (v === null && 'dfxc'.includes(kind)) return pad('null')
      switch (kind) {
        case 'd': return pad(typeof v === 'number' ? sign(group(str(v))) : wrong())
        case 'f': return pad(v instanceof Dbl ? sign(group(fixed(v.v, Number(places ?? 6)))) : wrong())
        case 'x': case 'X': { if (typeof v !== 'number') wrong(); const text = (v < 0 ? BigInt.asUintN(v < -2147483648 ? 64 : 32, BigInt(v)) : BigInt(v)).toString(16); return pad(kind === 'X' ? text.toUpperCase() : text) }
        case 'c': return pad(v instanceof Chr ? v.v : typeof v === 'number' ? String.fromCharCode(v) : wrong())
        case 'b': return pad(String(typeof v === 'boolean' ? v : v !== null))
        case 's': case 'S': { const text = places === undefined ? str(v) : str(v).slice(0, Number(places)); return pad(kind === 'S' ? text.toUpperCase() : text) }
        default: return raise('UnknownFormatConversionException', `Conversion = '${kind}'`)
      }
    })
  }
  const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'
  /** With another base than ten, as in parseInt("ff", 16). */
  const parseIn = (s, base, big) => {
    const [, sign, digits] = /^([+-]?)(.+)$/.exec(s ?? '') ?? []
    const all = [...(digits ?? '').toLowerCase()].map(d => DIGITS.indexOf(d))
    const n = all.reduce((sum, d) => sum * base + d, 0) * (sign === '-' ? -1 : 1)
    if (!all.length || all.some(d => d < 0 || d >= base) || (!big && (n > 2147483647 || n < -2147483648))) raise('NumberFormatException', s === null ? 'Cannot parse null string: null' : `For input string: "${s}" under radix ${base}`)
    return n || 0
  }
  const parseWhole = (s, big = false) => (/^[+-]?\d+$/.test(s ?? '') && (big || (Number(s) <= 2147483647 && Number(s) >= -2147483648)) ? Number(s) : raise('NumberFormatException', s === null ? 'Cannot parse null string: null' : `For input string: "${s}"`))
  const text = i => raise('StringIndexOutOfBoundsException', i)
  /** Java writes $1 for a group, as JavaScript does, but a plain & means nothing there. */
  const pattern = (x, flags = '') => {
    const [all, told = ''] = /^\(\?([ims]+)\)/.exec(x) ?? [''] // (?i) at the front is for the whole pattern. JavaScript has it behind.
    return new RegExp(x.slice(all.length), flags + told)
  }

  // ---- Streams take one value at a time, so they can be endless ----
  const take = s => { if (s.used) raise('IllegalStateException', 'stream has already been operated upon or closed', 'A stream can be used once. Call stream() again.'); s.used = true; return s.items }
  const all = s => [...take(s)]
  const flow = (s, make, kind = s.kind) => new JStream(make(take(s)), kind)
  const mapped = kind => (s, f) => flow(s, function* (items) { const g = fn(f); for (const v of items) yield kind === 'double' ? D(num(g(v))) : g(v) }, kind)
  const anyStream = {
    filter: (s, f) => flow(s, function* (items) { for (const v of items) if (fn(f)(v)) yield v }),
    distinct: s => flow(s, function* (items) { const seen = new JMap(); for (const v of items) if (!find(seen, v)) { add(seen, v, true); yield v } }),
    limit: (s, n) => flow(s, function* (items) { let i = 0; if (n > 0) for (const v of items) { yield v; if (++i >= n) return } }),
    skip: (s, n) => flow(s, function* (items) { let i = 0; for (const v of items) if (i++ >= n) yield v }),
    peek: (s, f) => flow(s, function* (items) { for (const v of items) { fn(f)(v); yield v } }),
    takeWhile: (s, f) => flow(s, function* (items) { for (const v of items) { if (!fn(f)(v)) return; yield v } }),
    dropWhile: (s, f) => flow(s, function* (items) { let on = false; for (const v of items) { on ||= !fn(f)(v); if (on) yield v } }),
    forEach: (s, f) => { for (const a of rounds.stream(s)) fn(f)(...a) }, forEachOrdered: (s, f) => anyStream.forEach(s, f), count: s => all(s).length, toArray: s => array(all(s), s.kind ?? 'Object'), iterator: s => collection.iterator(new JArray(all(s))),
    anyMatch: (s, f) => { for (const v of take(s)) if (fn(f)(v)) return true; return false }, allMatch: (s, f) => { for (const v of take(s)) if (!fn(f)(v)) return false; return true }, noneMatch: (s, f) => !anyStream.anyMatch(s, f),
    findFirst: s => { for (const v of take(s)) return opt(v, s.kind); return opt(null, s.kind) }, findAny: s => anyStream.findFirst(s),
    reduce: (s, ...a) => { const items = all(s); return a.length === 1 ? opt(items.length ? items.reduce((x, y) => fn(a[0])(x, y)) : null, s.kind) : items.reduce((x, y) => fn(a[1])(x, y), a[0]) },
    parallel: s => s, sequential: s => s,
  }
  const best = (items, by, side) => items.reduce((x, y) => (num(by(y, x)) * side > 0 || (side > 0 && num(by(y, x)) === 0) ? y : x))
  const streamTable = {
    ...anyStream,
    map: mapped(null), mapToInt: mapped('int'), mapToLong: mapped('long'), mapToDouble: mapped('double'),
    flatMap: (s, f) => flow(s, function* (items) { for (const v of items) { const more = fn(f)(v); if (more !== null) yield* take(more) } }),
    sorted: (s, c) => flow(s, function* (items) { yield* [...items].sort(byComparator(c)) }),
    toList: s => Object.assign(new JList(all(s), true), { streamed: true }), collect: (s, c) => c.collect(all(s)),
    max: (s, c) => { const items = all(s); return opt(items.length ? best(items, byComparator(c), 1) : null) }, min: (s, c) => { const items = all(s); return opt(items.length ? best(items, byComparator(c), -1) : null) },
  }
  const numberStream = {
    ...anyStream,
    map: (s, f) => mapped(s.kind)(s, f), mapToObj: mapped(null), boxed: s => flow(s, items => items, null), mapToInt: mapped('int'), mapToLong: mapped('long'), mapToDouble: mapped('double'),
    asDoubleStream: s => mapped('double')(s, v => v), asLongStream: s => flow(s, items => items, 'long'), sorted: s => flow(s, function* (items) { yield* [...items].sort(compare) }),
    sum: s => (s.kind === 'double' ? D(total(all(s))) : s.kind === 'int' ? total(all(s)) | 0 : total(all(s))), average: s => { const items = all(s); return opt(items.length ? D(total(items) / items.length) : null, 'double') },
    max: s => { const items = all(s); return opt(items.length ? best(items, compare, 1) : null, s.kind) }, min: s => { const items = all(s); return opt(items.length ? best(items, compare, -1) : null, s.kind) },
    summaryStatistics: s => { const items = all(s); return new Native('Statistics', { items, kind: s.kind }) },
  }

  const optional = {
    isPresent: o => o.value !== null, isEmpty: o => o.value === null,
    orElse: (o, d) => o.value ?? d, orElseGet: (o, f) => o.value ?? fn(f)(),
    orElseThrow: (o, f) => o.value ?? (f ? rt.throwObject(fn(f)()) : none('No value present')),
    ifPresent: (o, f) => { if (o.value !== null) fn(f)(o.value) },
    ifPresentOrElse: (o, f, g) => { if (o.value !== null) fn(f)(o.value); else fn(g)() },
  }

  // ---- Counters and locks. `rt.turns` watches them when several callers are played through. ----
  /** Every call takes the lock of what came out, so `synchronized (map)` means the same one. */
  const guarded = c => { const under = bare(c); Object.assign(under instanceof JSet ? under.map : under, { guarded: c }); return c }
  const held = l => { if (!l.holds) raise('IllegalMonitorStateException', null, 'This lock isn’t held right now, so it can’t be unlocked.') }
  /** If somebody else changed the value in the meantime, the step begins again, as it does in Java. */
  const step = (get, set) => (a, ...rest) => { let old, next; do { old = a.value; next = get(old, ...rest) } while (a.value !== old); a.value = a.type === 'AtomicInteger' && typeof next === 'number' ? next | 0 : next; return set ? a.value : old }
  const cell = {
    get: a => a.value, set: (a, v) => { a.value = v }, getAndSet: step((_, v) => v, false), compareAndSet: (a, was, v) => { const same = a.type === 'AtomicReference' ? a.value === was || (typeof was !== 'object' && equals(a.value, was)) : a.value === was; if (same) a.value = v; return same },
  }
  const changing = { updateAndGet: step((v, f) => fn(f)(v), true), getAndUpdate: step((v, f) => fn(f)(v), false), accumulateAndGet: step((v, x, f) => fn(f)(v, x), true), getAndAccumulate: step((v, x, f) => fn(f)(v, x), false) }
  const counter = {
    ...cell, ...changing,
    incrementAndGet: step(v => v + 1, true), getAndIncrement: step(v => v + 1, false), decrementAndGet: step(v => v - 1, true), getAndDecrement: step(v => v - 1, false), addAndGet: step((v, n) => v + n, true), getAndAdd: step((v, n) => v + n, false),
    intValue: a => a.value, longValue: a => a.value,
  }
  /** Tries it, and if that says no and a time was given, once more after that time. Nobody who gives it back meanwhile is overtaken. */
  const patiently = (take, { time, args }) => take(...args) || (time > 0 && (statics.Thread.sleep(time), take(...args)))
  /** What stands before (3, TimeUnit.SECONDS), and how long that is. */
  const patience = given => (given.at(-1)?.type === 'TimeUnit' ? { args: given.slice(0, -2), time: num(given.at(-2)) * UNITS[given.at(-1).name] } : { args: given, time: 0 })
  const lock = {
    lock: l => { rt.turns?.enter(l); l.holds++ }, lockInterruptibly: l => lock.lock(l),
    unlock: l => { held(l); l.holds--; rt.turns?.leave(l) },
    tryLock: (l, ...given) => patiently(() => { if (rt.turns && !rt.turns.tryEnter(l)) return false; l.holds++; return true }, patience(given)),
    isLocked: l => l.holds > 0, isHeldByCurrentThread: l => l.holds > 0, getHoldCount: l => l.holds,
  }
  const places = n => { if (n < 0) raise('IllegalArgumentException', null); return n }
  const semaphore = {
    acquire: (s, n = 1) => {
      if (rt.turns ? !rt.turns.enter(s, places(n)) : s.permits < places(n)) throw new JavaError('No place is free here, and nobody is going to give one back. So this waits for ever', rt.line, 'Give it back with release() in a finally block, or ask with tryAcquire(), which doesn’t wait.')
      s.permits -= n
    },
    acquireUninterruptibly: (s, n) => semaphore.acquire(s, n),
    tryAcquire: (s, ...given) => patiently((n = 1) => { if (rt.turns ? !rt.turns.tryEnter(s, places(n)) : s.permits < places(n)) return false; s.permits -= n; return true }, patience(given)),
    release: (s, n = 1) => { s.permits += places(n); rt.turns?.leave(s, n) },
    availablePermits: s => s.permits, drainPermits: s => { const all = s.permits; s.permits = 0; rt.turns?.tryEnter(s, 0); return all },
  }

  const builder = {
    append: (b, v) => { b.text += str(v); return b }, toString: b => b.text, length: b => b.text.length, isEmpty: b => b.text === '', reverse: b => { b.text = [...b.text].reverse().join(''); return b },
    insert: (b, i, v) => { b.text = b.text.slice(0, i) + str(v) + b.text.slice(i); return b }, charAt: (b, i) => (i < 0 || i >= b.text.length ? text(`index ${i},length ${b.text.length}`) : new Chr(b.text[i])),
    deleteCharAt: (b, i) => { if (i < 0 || i >= b.text.length) text(`index ${i},length ${b.text.length}`); b.text = b.text.slice(0, i) + b.text.slice(i + 1); return b }, setCharAt: (b, i, c) => { b.text = b.text.slice(0, i) + c.v + b.text.slice(i + 1) },
    setLength: (b, n) => { b.text = b.text.slice(0, n).padEnd(n, '\0') }, delete: (b, i, j) => { b.text = b.text.slice(0, i) + b.text.slice(j); return b }, replace: (b, i, j, s) => { b.text = b.text.slice(0, i) + s + b.text.slice(j); return b },
    indexOf: (b, s) => b.text.indexOf(s), substring: (b, i, j) => b.text.slice(i, j),
  }
  /** nextInt of java.util.Random, so that a seed gives the same numbers as in real Java. */
  const MASK = (1n << 48n) - 1n
  const bits = (r, n) => { r.seed = (r.seed * 0x5DEECE66Dn + 0xBn) & MASK; return Number(BigInt.asIntN(32, r.seed >> BigInt(48 - n))) }
  const below = (r, n) => { if (n <= 0) raise('IllegalArgumentException', 'bound must be positive'); if ((n & -n) === n) return Number((BigInt(n) * BigInt(bits(r, 31))) >> 31n); let b, v; do { b = bits(r, 31); v = b % n } while (b - v + (n - 1) > 2147483647); return v }
  const between = (r, a, b) => { const n = b - a; if (n <= 0) raise('IllegalArgumentException', 'bound must be greater than origin'); const x = bits(r, 32); if ((n & (n - 1)) === 0) return (x & (n - 1)) + a; let u = x >>> 1; while (u + n - 1 - (u % n) > 2147483647) u = bits(r, 32) >>> 1; return (u % n) + a }
  /** Not the very numbers that a seed gives in real Java, only as many of them. */
  const wide = (r, from, to) => { if (from >= to) raise('IllegalArgumentException', from ? 'bound must be greater than origin' : 'bound must be positive'); return from + Math.floor(((bits(r, 26) * 2 ** 27 + bits(r, 27)) * 2 ** -53) * (to - from)) }
  const random = { nextInt: (r, ...a) => (a.length === 2 ? between(r, a[0], a[1]) : a.length ? below(r, a[0]) : bits(r, 32)), nextBoolean: r => bits(r, 1) !== 0, nextLong: (r, ...a) => (a.length ? wide(r, a.length === 2 ? num(a[0]) : 0, num(a.at(-1))) : raise('UnsupportedOperationException', null, 'nextLong() without a limit gives numbers that are too big for the small Java in here. Say nextLong(1L << 48).')), nextDouble: r => { const high = bits(r, 26); return D((high * 2 ** 27 + bits(r, 27)) * 2 ** -53) } }

  const methods = {
    String: {
      length: s => s.length, isEmpty: s => s === '', isBlank: s => s.trim() === '',
      toUpperCase: s => s.toUpperCase(), toLowerCase: s => s.toLowerCase(), trim: s => s.trim(), strip: s => s.trim(), stripLeading: s => s.trimStart(), stripTrailing: s => s.trimEnd(),
      contains: (s, x) => s.includes(str(x)), startsWith: (s, x, at = 0) => at >= 0 && at <= s.length && s.startsWith(x, at), endsWith: (s, x) => s.endsWith(x),
      equalsIgnoreCase: (s, x) => s.toLowerCase() === x?.toLowerCase(), indexOf: (s, x, at) => s.indexOf(typeof x === 'number' ? String.fromCharCode(x) : str(x), at), lastIndexOf: (s, x) => s.lastIndexOf(typeof x === 'number' ? String.fromCharCode(x) : str(x)),
      replace: (s, a, b) => s.replaceAll(str(a), () => str(b)), replaceAll: (s, a, b) => s.replace(pattern(a, 'g'), b), replaceFirst: (s, a, b) => s.replace(pattern(a), b),
      matches: (s, x) => { const p = pattern(x); return new RegExp(`^(?:${p.source})$`, p.flags).test(s) }, repeat: (s, n) => (n < 0 ? raise('IllegalArgumentException', `count is negative: ${n}`) : s.repeat(n)), concat: (s, x) => s + x,
      substring: (s, a, b = s.length) => (a < 0 || b > s.length || a > b ? text(`begin ${a}, end ${b}, length ${s.length}`) : s.slice(a, b)),
      charAt: (s, i) => (i < 0 || i >= s.length ? text(`Index ${i} out of bounds for length ${s.length}`) : new Chr(s[i])),
      split: (s, x, most) => { const parts = s.split(pattern(x)); if (most > 0 && parts.length > most) { let rest = s; for (let i = 0; i < most - 1; i++) rest = rest.replace(pattern(x), '\0').split('\0').slice(1).join('\0'); return array([...parts.slice(0, most - 1), rest], 'String') } if (!most) while (parts.length > 1 && parts.at(-1) === '') parts.pop(); return array(parts, 'String') },
      formatted: (s, ...a) => format(s, a), compareTo: (s, x) => gap(s, x), compareToIgnoreCase: (s, x) => gap(s.toLowerCase(), x.toLowerCase()), lines: s => new JStream(s === '' ? [] : s.replace(/(\r\n|\r|\n)$/, '').split(/\r\n|\r|\n/)),
      chars: s => new JStream([...s].map(c => c.charCodeAt(0)), 'int'), toCharArray: s => array([...s].map(c => new Chr(c)), 'char'), codePointAt: (s, i) => s.codePointAt(i), getBytes: s => rt.bytesOf(s),
    },
    number: {
      intValue: n => Math.trunc(num(n)) | 0, longValue: n => Math.trunc(num(n)), doubleValue: n => D(num(n)), compareTo: (n, x) => compare(n, x), charValue: n => n, isNaN: n => Number.isNaN(num(n)),
    },
    Boolean: { booleanValue: b => b, compareTo: (a, b) => compare(a, b) },
    List: listTable, Queue: queue, Deque: deque, PriorityQueue: priority, LinkedList: { ...deque, ...listTable, remove: (l, ...a) => (a.length ? listTable.remove(l, ...a) : deque.removeFirst(l)) },
    Stack: { ...listTable, push: (l, v) => { change(l, items => items.push(v)); return v }, pop: l => { emptyStack(l); return change(l, items => items.pop()) }, peek: l => { emptyStack(l); return l.items.at(-1) }, empty: l => !l.items.length, search: (l, v) => { const at = l.items.findLastIndex(x => equals(v, x)); return at < 0 ? -1 : l.items.length - at } },
    Collection: { ...collection, remove: (c, v) => { const e = mapEntries(c.map).find(x => equals(v, c.part === 'values' ? x.value : x)); if (e) drop(c.map, e); return Boolean(e) } },
    Set: setTable, LinkedSet: linkedSet, SortedSet: sortedSet, Map: mapTable, LinkedMap: linkedMap, SortedMap: sortedMap,
    Iterator: { hasNext: i => i.walk.more(), next: i => i.walk.next(), remove: i => i.walk.remove(), forEachRemaining: (i, f) => { while (i.walk.more()) fn(f)(i.walk.next()) } },
    Entry: { getKey: e => e.key, getValue: e => e.value, setValue: (e, v) => { const was = e.value; e.value = v; return was } },
    Optional: {
      ...optional, get: o => o.value ?? none('No value present'),
      map: (o, f) => (o.value === null ? o : opt(fn(f)(o.value))), flatMap: (o, f) => (o.value === null ? o : fn(f)(o.value)),
      filter: (o, f) => (o.value !== null && fn(f)(o.value) ? o : opt(null)),
      or: (o, f) => (o.value === null ? fn(f)() : o), stream: o => new JStream(o.value === null ? [] : [o.value]),
    },
    OptionalNumber: { ...optional, getAsInt: o => o.value ?? none('No value present'), getAsLong: o => o.value ?? none('No value present'), getAsDouble: o => o.value ?? none('No value present') },
    Stream: streamTable, NumberStream: numberStream,
    Statistics: { getSum: s => same(s.items, total(s.items)), getCount: s => s.items.length, getAverage: s => D(s.items.length ? total(s.items) / s.items.length : 0), getMax: s => (s.items.length ? best(s.items, compare, 1) : -2147483648), getMin: s => (s.items.length ? best(s.items, compare, -1) : 2147483647) },
    AtomicLong: counter, AtomicInteger: counter, AtomicBoolean: cell, AtomicReference: { ...cell, ...changing },
    LongAdder: { increment: a => { a.value++ }, decrement: a => { a.value-- }, add: (a, n) => { a.value += n }, sum: a => a.value, reset: a => { a.value = 0 }, intValue: a => a.value, longValue: a => a.value },
    ReentrantLock: lock, Semaphore: semaphore, ReadWriteLock: { readLock: l => l.read, writeLock: l => l.write },
    StringBuilder: builder, Random: random,
    PrintStream: { println: (o, v = '') => rt.log(o.level, v instanceof JArray && v.items[0] instanceof Chr ? v.items.map(str).join('') : str(v)), print: (o, v) => rt.log(o.level, str(v)), printf: (o, p, ...a) => rt.log(o.level, format(p, a).replace(/\n$/, '')) },
    Logger: Object.fromEntries([['info', 'log'], ['debug', 'log'], ['warn', 'warn'], ['error', 'error']].map(([name, level]) => [name, (_, message, ...a) => {
      if (name === 'debug') return // hidden unless it's turned on, as in a real app
      let at = 0
      rt.log(level, str(message).replace(/\{\}/g, () => str(a[at++])))
    }])),
    Thread: { getName: () => 'main', interrupt: () => undefined, isInterrupted: () => false },
  }
  /** Java compares text by the first letter that differs, and says how far apart the two are. */
  const gap = (a, b) => { if (b === null) raise('NullPointerException'); const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a.charCodeAt(i) - b.charCodeAt(i); return a.length - b.length }

  const collector = collect => new Native('Collector', { collect })
  const hashMap = () => newMap('hash', 'HashMap')
  const C = {
    toList: () => collector(v => list([...v])), toSet: () => collector(v => makeSet(v, hashMap(), 'HashSet')), counting: () => collector(v => v.length),
    toUnmodifiableList: () => collector(v => new JList([...v], true)), toUnmodifiableSet: () => collector(v => locked(makeSet(v))),
    toCollection: f => collector(v => { const c = fn(f)(); v.forEach(x => methods[kindOf(c)].add(c, x)); return c }), collectingAndThen: (down, f) => collector(v => fn(f)(down.collect(v))),
    joining: (gap = '', open = '', close = '') => collector(v => open + v.map(str).join(gap) + close),
    summingInt: f => collector(v => total(v.map(x => fn(f)(x)))), summingLong: f => C.summingInt(f), summingDouble: f => collector(v => D(total(v.map(x => fn(f)(x))))),
    averagingInt: f => collector(v => D(v.length ? total(v.map(x => fn(f)(x))) / v.length : 0)), averagingDouble: f => C.averagingInt(f), averagingLong: f => C.averagingInt(f),
    mapping: (f, down) => collector(v => down.collect(v.map(x => fn(f)(x)))), filtering: (f, down) => collector(v => down.collect(v.filter(x => fn(f)(x)))), flatMapping: (f, down) => collector(v => down.collect(v.flatMap(x => all(fn(f)(x))))),
    maxBy: c => collector(v => streamTable.max(new JStream(v), c)), minBy: c => collector(v => streamTable.min(new JStream(v), c)), reducing: (start, f) => collector(v => v.reduce((a, b) => fn(f)(a, b), start)),
    groupingBy: (f, ...rest) => {
      const down = rest.at(-1) ?? C.toList()
      return collector(v => {
        const out = rest.length === 2 ? fn(rest[0])() : hashMap()
        for (const x of v) { const k = fn(f)(x); if (k === null) raise('NullPointerException', 'element cannot be mapped to a null key'); const e = find(out, k); if (e) e.value.push(x); else add(out, k, [x]) }
        for (const e of out.data.values()) e.value = down.collect(e.value)
        return out
      })
    },
    partitioningBy: (f, down = C.toList()) => collector(v => makeMap([[false, down.collect(v.filter(x => !fn(f)(x)))], [true, down.collect(v.filter(x => fn(f)(x)))]])),
    toMap: (k, value, merge, make) => collector(v => {
      const m = make ? fn(make)() : hashMap()
      for (const x of v) {
        const id = fn(k)(x)
        const old = find(m, id)
        if (old && !merge) raise('IllegalStateException', `Duplicate key ${str(id)} (attempted merging values ${str(old.value)} and ${str(fn(value)(x))})`)
        if (old) old.value = fn(merge)(old.value, fn(value)(x)); else add(m, id, fn(value)(x))
      }
      return m
    }),
  }

  const comparator = compareFn => Object.assign((a, b) => compareFn(a, b), { comparator: true })
  const comparing = (f, c) => comparator((a, b) => byComparator(c)(fn(f)(a), fn(f)(b)))
  /** Methods on lambdas: Comparator.reversed, Predicate.negate and so on. */
  const lambdaMethods = {
    reversed: f => comparator((a, b) => num(f(b, a))),
    thenComparing: (f, g, c) => { const next = fn(g).length === 2 || fn(g).comparator ? fn(g) : comparing(g, c); return comparator((a, b) => num(f(a, b)) || num(next(a, b))) },
    thenComparingInt: (f, g) => comparator((a, b) => num(f(a, b)) || compare(fn(g)(a), fn(g)(b))),
    negate: f => v => !f(v), and: (f, g) => (...v) => f(...v) && fn(g)(...v), or: (f, g) => (...v) => f(...v) || fn(g)(...v),
    andThen: (f, g) => (...a) => { const v = f(...a); return v === undefined ? fn(g)(...a) : fn(g)(v) }, compose: (f, g) => v => f(fn(g)(v)),
  }
  lambdaMethods.thenComparingLong = lambdaMethods.thenComparingDouble = lambdaMethods.thenComparingInt

  const collectionOf = make => (...a) => { const items = a.length === 1 && a[0] instanceof JArray ? a[0].items : a; if (items.includes(null)) raise('NullPointerException', null, 'List.of, Set.of and Map.of don’t allow null'); return make(items) }
  const unique = (items, what) => { const m = new JMap(); for (const v of items) { if (find(m, v)) raise('IllegalArgumentException', `duplicate ${what}: ${str(v)}`); add(m, v, true) } return m }
  const fixedMap = pairs => { const m = new JMap('linked', 'Map', false); unique(pairs.map(p => p[0]), 'key'); for (const [k, v] of pairs) add(m, k, v); m.fixed = true; return m }
  const wrap = big => ({
    parseInt: (s, base = 10) => (base === 10 ? parseWhole(s) : parseIn(s, base, false)), parseLong: (s, base = 10) => (base === 10 ? parseWhole(s, true) : parseIn(s, base, true)), valueOf: (v, base = 10) => (base !== 10 ? parseIn(v, base, big) : typeof v === 'string' ? parseWhole(v, big) : v instanceof Chr ? num(v) : v), compare, toString: (v, radix) => (radix ? v.toString(radix) : str(v)), max: (a, b) => Math.max(a, b), min: (a, b) => Math.min(a, b), sum: (a, b) => (big ? a + b : (a + b) | 0), signum: v => Math.sign(v),
    ...Object.fromEntries(Object.entries({ toBinaryString: 2, toOctalString: 8, toHexString: 16 }).map(([name, base]) => [name, v => BigInt.asUintN(big ? 64 : 32, BigInt(v)).toString(base)])),
    hashCode: v => hash(v), bitCount: v => [...(v >>> 0).toString(2)].filter(b => b === '1').length,
  })
  /** Complains instead of running over. */
  const strictly = work => (a, b, isLong) => {
    const v = work(exact(a), exact(b ?? 0))
    if (BigInt.asIntN(isLong ? 64 : 32, v) !== v) raise('ArithmeticException', `${isLong ? 'long' : 'integer'} overflow`)
    return rt.long(v)
  }
  const range = (a, b) => (function* () { for (let i = a; i < b; i++) yield i })()
  const letter = (test, all = false) => c => test.test(all ? String(str(c)) : c instanceof Chr ? c.v : String.fromCharCode(c))
  const statics = {
    List: { of: collectionOf(a => new JList([...a], true)), copyOf: c => new JList([...itemsOf(c)], true) },
    Set: { of: collectionOf(a => { const m = unique(a, 'element'); m.fixed = true; return new JSet(m) }), copyOf: c => locked(makeSet(itemsOf(c))) },
    Map: {
      of: (...a) => { if (a.includes(null)) raise('NullPointerException', null, 'Map.of doesn’t allow null'); return fixedMap(Array.from({ length: a.length / 2 }, (_, i) => [a[2 * i], a[2 * i + 1]])) },
      entry: (k, v) => new JEntry(k, v), ofEntries: (...a) => fixedMap((a.length === 1 && a[0] instanceof JArray ? a[0].items : a).map(e => [e.key, e.value])), copyOf: m => fixedMap(mapEntries(m).map(e => [e.key, e.value])),
    },
    Entry: { comparingByKey: c => comparator((a, b) => byComparator(c)(a.key, b.key)), comparingByValue: c => comparator((a, b) => byComparator(c)(a.value, b.value)) },
    Arrays: {
      asList: (...a) => Object.assign(list(a.length === 1 && a[0] instanceof JArray ? a[0].items : a, 'List'), { fixed: 'size' }), stream: (a, from = 0, to = a.items.length) => new JStream(a.items.slice(from, to), a.of && !a.of.dims && ['int', 'long', 'double'].includes(a.of.name) ? a.of.name : null), toString: a => (a === null ? 'null' : `[${a.items.map(str).join(', ')}]`),
      sort: (a, ...rest) => { const by = byComparator(rest.length === 3 ? null : rest.at(-1) ?? null); if (rest.length >= 2) a.items.splice(rest[0], rest[1] - rest[0], ...a.items.slice(rest[0], rest[1]).sort(by)); else a.items.sort(by) }, fill: (a, ...rest) => { if (rest.length === 3) a.items.fill(rest[2], rest[0], rest[1]); else a.items.fill(rest[0]) },
      equals: (a, b) => a === b || (a !== null && b !== null && a.items.length === b.items.length && a.items.every((v, i) => equals(v, b.items[i]))), copyOf: (a, n) => statics.Arrays.copyOfRange(a, 0, n), copyOfRange: (a, from, to) => Object.assign(new JArray(Array.from({ length: to - from }, (_, i) => a.items[from + i] ?? rt.blankLike(a))), { of: a.of }), hashCode: a => combine(a.items, 1),
      deepToString: a => { const deep = v => (v instanceof JArray ? `[${v.items.map(deep).join(', ')}]` : str(v)); return deep(a) }, deepEquals: (a, b) => statics.Arrays.deepToString(a) === statics.Arrays.deepToString(b),
    },
    Stream: { of: (...a) => new JStream(a.length === 1 && a[0] instanceof JArray ? a[0].items : a), empty: () => new JStream([]), concat: (a, b) => new JStream((function* () { yield* take(a); yield* take(b) })()), generate: f => new JStream((function* () { for (;;) yield fn(f)() })()), iterate: (start, ...f) => new JStream((function* () { for (let v = start; f.length === 1 || fn(f[0])(v); v = fn(f.at(-1))(v)) yield v })()), ofNullable: v => new JStream(v === null ? [] : [v]) },
    IntStream: { range: (a, b) => new JStream(range(a, b), 'int'), rangeClosed: (a, b) => new JStream(range(a, b + 1), 'int') },
    Collections: {
      emptyList: () => new JList([], true), emptyMap: () => fixedMap([]), emptySet: () => locked(makeSet([])), unmodifiableList: l => locked(l, 'List'), unmodifiableSet: s => locked(s), unmodifiableMap: m => locked(m, 'Map'), unmodifiableCollection: c => locked(c, 'Collection'), singletonList: v => new JList([v], true), singleton: v => locked(makeSet([v])),
      synchronizedList: guarded, synchronizedMap: guarded, synchronizedSet: guarded, sort: (l, c) => listTable.sort(l, c), max: (l, c) => { const items = itemsOf(l); return items.length ? best(items, byComparator(c), 1) : none() }, min: (l, c) => { const items = itemsOf(l); return items.length ? best(items, byComparator(c), -1) : none() }, reverse: l => { change(l, items => { items.reverse() }) }, reverseOrder: c => comparator((a, b) => byComparator(c)(b, a)),
      rotate: (l, by) => { change(l, items => { const n = items.length; if (n) items.unshift(...items.splice(n - (((by % n) + n) % n || n))) }) },
      swap: (l, i, j) => { change(l, items => { [items[i], items[j]] = [items[j], items[i]] }) }, nCopies: (n, v) => new JList(Array(n).fill(v), true), frequency: (c, v) => itemsOf(c).filter(x => equals(v, x)).length, addAll: (c, ...a) => a.map(v => methods[kindOf(bare(c))].add(bare(c), v)).includes(true), disjoint: (a, b) => !itemsOf(a).some(v => has(bare(b), v)),
      shuffle: (l, r = construct.Random()) => { change(l, items => { for (let i = items.length; i > 1; i--) { const j = random.nextInt(r, i); [items[i - 1], items[j]] = [items[j], items[i - 1]] } }) },
    },
    ConcurrentHashMap: { newKeySet: () => makeSet([], newMap('hash', 'ConcurrentHashMap'), 'KeySetView') },
    EnumSet: { of: (...a) => makeSet(a, newMap('sorted', 'EnumMap'), 'EnumSet'), noneOf: () => makeSet([], newMap('sorted', 'EnumMap'), 'EnumSet'), allOf: c => makeSet(rt.valuesOf(c), newMap('sorted', 'EnumMap'), 'EnumSet'), copyOf: c => makeSet(itemsOf(c), newMap('sorted', 'EnumMap'), 'EnumSet'), range: (a, b) => makeSet(rt.valuesOf(a).filter(v => v.ordinal >= a.ordinal && v.ordinal <= b.ordinal), newMap('sorted', 'EnumMap'), 'EnumSet') },
    Optional: { of: v => (v === null ? raise('NullPointerException', null, 'Optional.of needs a value. Use Optional.ofNullable.') : opt(v)), ofNullable: v => opt(v), empty: () => opt(null) },
    OptionalInt: { of: v => opt(num(v), 'int'), empty: () => opt(null, 'int') }, OptionalLong: { of: v => opt(num(v), 'long'), empty: () => opt(null, 'long') }, OptionalDouble: { of: v => opt(D(num(v)), 'double'), empty: () => opt(null, 'double') },
    Collectors: C,
    Comparator: { comparing, comparingInt: comparing, comparingLong: comparing, comparingDouble: comparing, naturalOrder: () => comparator(compare), reverseOrder: () => comparator((a, b) => compare(b, a)), nullsFirst: c => comparator((a, b) => (a === null || b === null ? Number(a !== null) - Number(b !== null) : byComparator(c)(a, b))), nullsLast: c => comparator((a, b) => (a === null || b === null ? Number(a === null) - Number(b === null) : byComparator(c)(a, b))) },
    Function: { identity: () => v => v }, UnaryOperator: { identity: () => v => v }, Predicate: { not: f => (...v) => !fn(f)(...v), isEqual: x => v => equals(x, v) }, BinaryOperator: { minBy: c => (a, b) => (num(fn(c)(a, b)) <= 0 ? a : b), maxBy: c => (a, b) => (num(fn(c)(a, b)) >= 0 ? a : b) },
    Objects: {
      equals: (a, b) => equals(a, b), toString: (v, other) => (v === null && other !== undefined ? other : str(v)), isNull: v => v === null, nonNull: v => v !== null, hash: (...a) => combine(a, 1), hashCode: v => hash(v),
      requireNonNull: (v, message = null) => v ?? rt.throwObject(rt.makeException('NullPointerException', typeof message === 'function' ? message() : message)), requireNonNullElse: (v, d) => v ?? d, compare: (a, b, c) => num(fn(c)(a, b)), checkIndex: (i, n) => (i < 0 || i >= n ? raise('IndexOutOfBoundsException', `Index ${i} out of bounds for length ${n}`) : i),
    },
    Math: {
      ...Object.fromEntries(['max', 'min'].map(n => [n, (a, b) => same([a, b], Math[n](num(a), num(b)))])), abs: a => same([a], Math.abs(num(a))), clamp: (v, low, high) => same([low, high], Math.min(num(high), Math.max(num(low), num(v)))),
      round: a => Math.floor(num(a) + 0.5), floor: a => D(Math.floor(num(a))), ceil: a => D(Math.ceil(num(a))), sqrt: a => D(Math.sqrt(num(a))), pow: (a, b) => D(num(a) ** num(b)), random: () => D(Math.random()), signum: a => D(Math.sign(num(a))), hypot: (a, b) => D(Math.hypot(num(a), num(b))), log: a => D(Math.log(num(a))), log10: a => D(Math.log10(num(a))), exp: a => D(Math.exp(num(a))),
      ...Object.fromEntries(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'cbrt'].map(n => [n, a => D(Math[n](num(a)))])), atan2: (y, x) => D(Math.atan2(num(y), num(x))), toRadians: a => D(num(a) * 0.017453292519943295), toDegrees: a => D(num(a) * 57.29577951308232),
      floorDiv: (a, b) => (b === 0 ? raise('ArithmeticException', '/ by zero') : Math.floor(a / b)), ceilDiv: (a, b) => (b === 0 ? raise('ArithmeticException', '/ by zero') : Math.ceil(a / b) + 0), floorMod: (a, b) => (b === 0 ? raise('ArithmeticException', '/ by zero') : ((a % b) + b) % b),
      addExact: strictly((a, b) => a + b), subtractExact: strictly((a, b) => a - b), multiplyExact: strictly((a, b) => a * b), toIntExact: a => strictly(x => x)(a, 0, false), negateExact: strictly(a => -a), incrementExact: strictly(a => a + 1n), decrementExact: strictly(a => a - 1n),
    },
    Integer: { ...wrap(false), hashCode: v => hash(v) }, Long: { ...wrap(true), hashCode: v => { const n = BigInt.asUintN(64, BigInt(exact(v))); return Number(BigInt.asIntN(32, n ^ (n >> 32n))) } },
    Double: { hashCode: v => hash(v), parseDouble: s => (Number.isNaN(Number(s)) || !s?.trim() ? raise('NumberFormatException', s === null ? null : s.trim() ? `For input string: "${s}"` : 'empty String') : D(Number(s))), valueOf: v => D(num(typeof v === 'string' ? Number(v) : v)), compare, toString: v => str(v), isNaN: v => Number.isNaN(num(v)), sum: (a, b) => D(num(a) + num(b)), max: (a, b) => D(Math.max(num(a), num(b))), min: (a, b) => D(Math.min(num(a), num(b))) },
    Boolean: { hashCode: v => hash(v), parseBoolean: s => s?.toLowerCase() === 'true', valueOf: s => s === true || s === 'true', toString: v => str(v), compare, logicalAnd: (a, b) => a && b, logicalOr: (a, b) => a || b },
    String: { valueOf: v => (v instanceof JArray ? v.items.map(str).join('') : str(v)), format: (p, ...a) => format(p, a), join: (gap, ...a) => (a.length === 1 && typeof a[0] !== 'string' ? itemsOf(a[0]) : a).map(str).join(gap) },
    Character: {
      hashCode: v => hash(v), isDigit: letter(/\d/), isLetter: letter(/\p{L}/u), isLetterOrDigit: letter(/[\p{L}\p{Nd}]/u), isAlphabetic: letter(/\p{L}/u), isWhitespace: letter(/\s/), isUpperCase: letter(/\p{Lu}/u), isLowerCase: letter(/\p{Ll}/u),
      toUpperCase: c => new Chr(c.v.toUpperCase()), toLowerCase: c => new Chr(c.v.toLowerCase()), getNumericValue: c => (/\d/.test(c.v) ? Number(c.v) : /[a-z]/i.test(c.v) ? c.v.toLowerCase().charCodeAt(0) - 87 : -1), toString: c => str(c), valueOf: c => c, compare: (a, b) => num(a) - num(b),
    },
    LoggerFactory: { getLogger: () => new Native('Logger') },
    System: {
      arraycopy: (from, a, to, b, n) => {
        const wrong = (which, last, array) => raise('ArrayIndexOutOfBoundsException', `arraycopy: last ${which} index ${last} out of bounds for ${SIMPLE.has(array.of?.name) && !array.of.dims ? array.of.name : 'object array'}[${array.items.length}]`)
        if (a < 0 || b < 0 || n < 0) raise('ArrayIndexOutOfBoundsException')
        if (a + n > from.items.length) wrong('source', a + n, from)
        if (b + n > to.items.length) wrong('destination', b + n, to)
        from.items.slice(a, a + n).forEach((v, i) => { to.items[b + i] = v })
      },
      currentTimeMillis: () => rt.now(), nanoTime: () => rt.now() * 1e6, lineSeparator: () => '\n', identityHashCode: v => rt.identity(v) },
    Thread: { sleep: ms => { rt.turns?.pause(num(ms)); rt.whileWaiting?.(num(ms)); rt.pass(num(ms)) }, currentThread: () => new Native('Thread') }, ThreadLocalRandom: { current: () => construct.Random() },
  }
  statics.IntStream.of = (...a) => new JStream(a.length === 1 && a[0] instanceof JArray ? a[0].items : a, 'int')
  for (const name of ['iterate', 'generate']) statics.IntStream[name] = (...a) => Object.assign(statics.Stream[name](...a), { kind: 'int' })
  const constants = {
    Integer: { MAX_VALUE: 2147483647, MIN_VALUE: -2147483648 }, Long: { MAX_VALUE: LONG_MAX, MIN_VALUE: -LONG_MAX }, Double: { MAX_VALUE: D(Number.MAX_VALUE), MIN_VALUE: D(Number.MIN_VALUE), POSITIVE_INFINITY: D(Infinity), NEGATIVE_INFINITY: D(-Infinity), NaN: D(NaN) },
    Math: { PI: D(Math.PI), E: D(Math.E) }, System: { out: new Native('PrintStream', { level: 'log' }), err: new Native('PrintStream', { level: 'error' }) },
    Boolean: { TRUE: true, FALSE: false }, String: { CASE_INSENSITIVE_ORDER: comparator((a, b) => compare(a.toLowerCase(), b.toLowerCase())) },
  }

  const isData = c => c !== null && typeof c === 'object' // a size or a comparator can stand in the same place
  const listFrom = type => c => list(isData(c) ? [...itemsOf(c)] : [], type)
  const setFrom = (order, type) => c => {
    if (order === 'sorted') return makeSet(isData(c) && !(c instanceof JObj && !c.base) ? itemsOf(c) : [], newMap('sorted', 'TreeMap', null, c && !(isData(c) && !(c instanceof JObj && !c.base)) && typeof c !== 'number' ? c : null), type)
    return makeSet(isData(c) ? itemsOf(c) : [], newMap(order, 'HashMap', isData(c) ? power(Math.max(Math.trunc(itemsOf(c).length / 0.75) + 1, 16)) : typeof c === 'number' ? power(c) : null), type)
  }
  const mapFrom = (order, type) => (m, load, byUse) => {
    const other = isData(m) && !(m instanceof ClassRef) && bare(m) instanceof JMap ? bare(m) : null
    const out = newMap(order, type, typeof m === 'number' ? power(type === 'ConcurrentHashMap' ? Math.trunc(1 + m / 0.75) : m) : null, order === 'sorted' ? other?.by ?? (m && !other && !(m instanceof ClassRef) ? m : null) : null)
    if (byUse) out.byUse = true
    if (other) { const all = mapEntries(other); if (type === 'ConcurrentHashMap') out.room = Math.max(16, power(all.length + (all.length >>> 1) + 1)); else makeRoom(out, all.length); all.forEach(e => add(out, e.key, e.value)) }
    return out
  }
  const construct = {
    ArrayList: listFrom('ArrayList'), LinkedList: listFrom('LinkedList'), CopyOnWriteArrayList: listFrom('CopyOnWriteArrayList'), ArrayDeque: listFrom('ArrayDeque'), Stack: () => list([], 'Stack'),
    PriorityQueue: (...a) => { const c = a.at(-1); const l = Object.assign(list([], 'PriorityQueue'), { by: null }); const from = bare(c); if (from instanceof JList || from instanceof JSet || from instanceof JView) { l.items = [...itemsOf(from)]; l.by = from.by ?? from.map?.by ?? null; heapify(l) } else if (c && typeof c !== 'number') l.by = c; return l },
    HashSet: setFrom('hash', 'HashSet'), LinkedHashSet: setFrom('linked', 'LinkedHashSet'), TreeSet: setFrom('sorted', 'TreeSet'),
    HashMap: mapFrom('hash', 'HashMap'), LinkedHashMap: mapFrom('linked', 'LinkedHashMap'), ConcurrentHashMap: mapFrom('hash', 'ConcurrentHashMap'), TreeMap: mapFrom('sorted', 'TreeMap'), ConcurrentSkipListMap: mapFrom('sorted', 'ConcurrentSkipListMap'), EnumMap: mapFrom('sorted', 'EnumMap'),
    AtomicLong: (v = 0) => new Native('AtomicLong', { value: v }), AtomicInteger: (v = 0) => new Native('AtomicInteger', { value: v }), AtomicBoolean: (v = false) => new Native('AtomicBoolean', { value: v }), AtomicReference: (v = null) => new Native('AtomicReference', { value: v }), LongAdder: () => new Native('LongAdder', { value: 0 }),
    ReentrantLock: () => new Native('ReentrantLock', { holds: 0 }), Semaphore: n => new Native('Semaphore', { permits: num(n), most: num(n) }), ReentrantReadWriteLock: () => { const pair = new Native('ReentrantReadWriteLock'); return Object.assign(pair, { read: new Native('ReentrantLock', { holds: 0, pair, reads: true }), write: new Native('ReentrantLock', { holds: 0, pair }) }) },
    StringBuilder: (v = '') => new Native('StringBuilder', { text: typeof v === 'number' ? '' : str(v) }), String: (v = '') => (v instanceof JArray ? v.items.map(str).join('') : str(v)), Object: () => new JObj({ name: 'Object', kind: 'class', supers: [], methods: [], fields: [], annotations: [], mods: new Set(), nested: [] }),
    Random: seed => new Native('Random', { seed: (BigInt(seed ?? Math.floor(Math.random() * 2 ** 48)) ^ 0x5DEECE66Dn) & MASK }), SimpleEntry: (k, v) => new JEntry(k, v),
  }

  /** Part of another list. What happens to one happens to the other. */
  class Part extends JList {
    constructor(whole, at, length) { super([], whole.fixed); Object.defineProperty(this, 'items', { get: () => whole.items.slice(at, at + this.length) }); Object.assign(this, { whole, at, length }) }
    write(items, length) { change(this.whole, all => { all.splice(this.at, length, ...items) }); this.length = items.length }
  }

  const KINDS = { ArrayDeque: 'Deque', LinkedList: 'LinkedList', PriorityQueue: 'PriorityQueue', Stack: 'Stack' }
  const kindOf = v => {
    if (typeof v === 'string') return 'String'
    if (typeof v === 'boolean') return 'Boolean'
    if (v instanceof Native) return v.type === 'ReentrantReadWriteLock' ? 'ReadWriteLock' : v.type
    if (v instanceof JList) return KINDS[v.type] ?? 'List'
    if (v instanceof JMap) return v.order === 'sorted' && v.type !== 'EnumMap' ? 'SortedMap' : v.type === 'LinkedHashMap' ? 'LinkedMap' : 'Map'
    if (v instanceof JSet) return v.type === 'TreeSet' ? 'SortedSet' : v.type === 'LinkedHashSet' ? 'LinkedSet' : 'Set'
    if (v instanceof JView) return 'Collection'
    if (v instanceof JStream) return v.kind ? 'NumberStream' : 'Stream'
    if (v instanceof JOptional) return v.kind ? 'OptionalNumber' : 'Optional'
    if (v instanceof JEntry) return 'Entry'
    return 'number'
  }
  /** Why a method isn't there, where people often look for it. */
  const HINTS = {
    'Stream.sum': 'Turn it into plain numbers first: .mapToInt(n -> n).sum()', 'Stream.average': 'Turn it into plain numbers first: .mapToInt(n -> n).average()', 'NumberStream.collect': 'Add .boxed() before it.', 'NumberStream.toList': 'Add .boxed() before it.',
    'Collection.get': 'values() has no order you can count in. Loop over it, or make a list: new ArrayList<>(map.values()).', 'Set.get': 'A set has no places to count. Use contains(), or loop over it.', 'OptionalNumber.get': 'This one holds a plain number: use getAsInt(), or orElse( … ).',
  }
  const hint = (kind, name) => HINTS[`${kind.replace('Linked', '')}.${name}`] ?? null
  if (rt.raise) Object.assign(rt, { hash, walk })
  return { methods, statics, constants, construct, lambdaMethods, kindOf, itemsOf, mapEntries, makeMap: entries => makeMap(entries), bare, hint, iterator, rounds, slot, ClassRef, JavaError }
}
const SIMPLE = new Set(['int', 'long', 'short', 'byte', 'double', 'float', 'boolean', 'char'])
const IDENTITY = new Set(['ArrayDeque', 'PriorityQueue']) // these two are only equal to themselves

/** Which table a declared type may use. A List made of a LinkedList still only does what a List does. */
export const TABLES = {
  String: 'String', List: 'List', ArrayList: 'List', CopyOnWriteArrayList: 'List', LinkedList: 'LinkedList', Stack: 'Stack', Queue: 'Queue', PriorityQueue: 'PriorityQueue', Deque: 'Deque', ArrayDeque: 'Deque', Collection: 'Collection',
  Set: 'Set', HashSet: 'Set', LinkedHashSet: 'LinkedSet', EnumSet: 'Set', TreeSet: 'SortedSet', SortedSet: 'SortedSet', NavigableSet: 'SortedSet', Map: 'Map', HashMap: 'Map', LinkedHashMap: 'LinkedMap', ConcurrentHashMap: 'Map', ConcurrentMap: 'Map', EnumMap: 'Map', TreeMap: 'SortedMap', ConcurrentSkipListMap: 'SortedMap', SortedMap: 'SortedMap', NavigableMap: 'SortedMap',
  Iterator: 'Iterator', Entry: 'Entry', Optional: 'Optional', OptionalInt: 'OptionalNumber', OptionalLong: 'OptionalNumber', OptionalDouble: 'OptionalNumber', Stream: 'Stream', IntStream: 'NumberStream', LongStream: 'NumberStream', DoubleStream: 'NumberStream',
  AtomicInteger: 'AtomicInteger', AtomicLong: 'AtomicLong', AtomicBoolean: 'AtomicBoolean', AtomicReference: 'AtomicReference', LongAdder: 'LongAdder', Lock: 'ReentrantLock', ReentrantLock: 'ReentrantLock', ReadWriteLock: 'ReadWriteLock', ReentrantReadWriteLock: 'ReadWriteLock', Semaphore: 'Semaphore', StringBuilder: 'StringBuilder', Random: 'Random',
}

// Names the checker accepts even though no code declares them.
export const LIBRARY_TYPES = new Set([...Object.keys(TABLES), ...`Object String Integer Long Double Float Boolean Character Short Byte Number Void Iterable CharSequence Comparable Comparator Arrays Collections Collectors
  Function BiFunction Supplier Callable Consumer BiConsumer Predicate BiPredicate UnaryOperator BinaryOperator Runnable BooleanSupplier IntSupplier LongSupplier DoubleSupplier IntPredicate IntFunction IntUnaryOperator IntBinaryOperator IntConsumer
  LongFunction LongUnaryOperator LongBinaryOperator DoubleUnaryOperator DoubleBinaryOperator DoubleFunction ToIntFunction ToLongFunction ToDoubleFunction ToIntBiFunction ToLongBiFunction ToDoubleBiFunction IntToLongFunction IntToDoubleFunction ObjIntConsumer
  Objects Math System Thread ThreadLocalRandom AbstractMap SimpleEntry Class Logger LoggerFactory Override Record Enum Executors AutoCloseable Closeable ${[...REFLECT_TYPES, ...THREAD_TYPES.filter(n => n !== 'ThreadBuilder'), ...STREAM_TYPES].join(' ')}`.split(/\s+/)])

const THREADS = 'The checks call your code from several threads by themselves, so you only write the class that has to cope.'
/** Real Java has these. What to do instead, here. */
export const ELSEWHERE = {
  BigDecimal: 'Count whole cents in a long. That’s exact as well.', BigInteger: 'Use a long.', Scanner: 'Nobody can type anything here. Take the value as a parameter.', Vector: 'Use an ArrayList.', Hashtable: 'Use a HashMap, or a ConcurrentHashMap if several threads use it.',
  Condition: 'Use synchronized or a ReentrantLock. Waiting for a signal isn’t part of this course.', Timer: THREADS, ScheduledExecutorService: THREADS, BlockingQueue: THREADS, LinkedBlockingQueue: THREADS,
  Date: 'Use LocalDateTime or Instant.', Calendar: 'Use LocalDate or LocalDateTime.', File: 'There are no files here.', Files: 'There are no files here.',
}
