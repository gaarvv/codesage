// Caches: @Cacheable, @CachePut and @CacheEvict, and the CacheManager behind them. Each entry knows when it was
// written, so that it can get old. A task in the background may write one at a moment that hasn't come yet for
// somebody else, who then doesn't find it.
import { JavaError } from '../java/parser.js'
import { JList, JOptional, Native, num, showType, typeName } from '../java/values.js'
import { namesOf } from './spel.js'

export const CACHE_TYPES = ['CacheManager', 'Cache', 'ValueWrapper', 'ConcurrentMapCacheManager', 'CaffeineCacheManager', 'Caffeine']
const mark = (it, name) => it?.annotations?.find(a => a.name === name)
const marks = (it, name) => it?.annotations?.filter(a => a.name === name) ?? []
const SPEC = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }

/** "maximumSize=100,expireAfterWrite=10m", as Caffeine reads it. */
function readSpec(rt, text) {
  const rules = {}
  for (const part of text.split(',').map(p => p.trim()).filter(Boolean)) {
    const [key, value] = part.split('=').map(x => x.trim())
    if (key === 'recordStats') continue
    if (key === 'maximumSize') { rules.most = Number(value); continue }
    const which = { expireAfterWrite: 'write', expireAfterAccess: 'read', refreshAfterWrite: null }[key]
    if (which === undefined) rt.raise('IllegalArgumentException', `Unknown key ${key}`, 'A spec looks like maximumSize=100,expireAfterWrite=10m.')
    if (which === null) continue
    const m = /^(.*)([smhd])$/.exec(value ?? '')
    if (!m) rt.raise('IllegalArgumentException', `key ${key} invalid format; was ${value}, must end with one of [dDhHmMsS]`)
    if (!/^\d+$/.test(m[1])) rt.raise('NumberFormatException', `For input string: "${m[1]}"`, 'A time is a whole number and one letter: 30s, 10m, 2h or 1d.')
    rules[which] = Number(m[1]) * SPEC[m[2]]
  }
  return rules
}

export function installCaches(rt, { own, constant, settings, setting, evaluate, sources }) {
  const isOn = own.some(c => mark(c, 'EnableCaching'))
  const used = ['Cacheable', 'CachePut', 'CacheEvict', 'Caching']
  if (!isOn && own.some(c => c.methods.some(m => mark(m, 'Cacheable')))) rt.log('hint', '@Cacheable does nothing until a @Configuration class has @EnableCaching.')
  const rulesOf = (name, manager) => manager.own?.[name] ?? manager.rules
  /** @param more  { fixed: names, or null for any; rules: { most, write, read }, own: rules by name } */
  const managerOf = (type, more = {}) => new Native(type, { caches: new Map(), fixed: null, rules: {}, own: {}, off: false, ...more })

  // ---- One cache ----
  function live(cache, key) {
    const e = cache.entries.get(key)
    if (!e || e.at > rt.now()) return null
    const { write, read } = cache.rules
    const now = rt.now()
    if ((write && now - e.at >= write) || (read && now - e.seen >= read)) { cache.entries.delete(key); return null }
    e.seen = now
    return e
  }
  function put(cache, key, value) {
    const { most } = cache.rules
    cache.entries.delete(key)
    cache.entries.set(key, { value, at: rt.now(), seen: rt.now() })
    // The one that nobody has asked for the longest has to go.
    if (most !== undefined) while (cache.entries.size > most) cache.entries.delete([...cache.entries].reduce((a, b) => (b[1].seen < a[1].seen ? b : a))[0])
  }
  function open(manager, name) {
    if (manager.off) return null
    if (!manager.caches.has(name)) {
      if (manager.fixed && !manager.fixed.includes(name)) return null
      manager.caches.set(name, new Native('Cache', { name, entries: new Map(), rules: rulesOf(name, manager), show: () => `Cache[${name}]` }))
    }
    return manager.caches.get(name)
  }
  const wrapper = e => (e ? new Native('ValueWrapper', { value: e.value }) : null)
  rt.extraMethods.Cache = {
    getName: c => c.name,
    get(c, key, how) {
      const e = live(c, rt.key(key))
      if (how === undefined) return wrapper(e)
      if (typeof how === 'function') { if (e) return e.value; const value = rt.fn(how)() ?? null; put(c, rt.key(key), value); return value }
      if (e && e.value !== null && !rt.fits(e.value, { name: how.name, args: [], dims: 0 })) rt.raise('IllegalStateException', `Cached value is not of required type [${how.name}]: ${rt.str(e.value)}`)
      return e ? e.value : null
    },
    put: (c, key, value) => put(c, rt.key(key), value), putIfAbsent: (c, key, value) => { const e = live(c, rt.key(key)); if (!e) put(c, rt.key(key), value); return wrapper(e) },
    evict: (c, key) => { c.entries.delete(rt.key(key)) }, evictIfPresent: (c, key) => c.entries.delete(rt.key(key)), clear: c => { c.entries.clear() }, invalidate: c => { const any = c.entries.size > 0; c.entries.clear(); return any },
  }
  rt.extraMethods.ValueWrapper = { get: w => w.value }

  // ---- Managers, and Caffeine's builder ----
  const names = all => all.flatMap(n => n?.items ?? [n])
  const plain = { getCache: open, getCacheNames: m => rt.library.construct.LinkedHashSet(new JList([...(m.fixed ?? []), ...m.caches.keys()].filter((n, i, all) => all.indexOf(n) === i))) }
  const again = (m, change) => { change(); for (const c of m.caches.values()) c.rules = rulesOf(c.name, m) }
  rt.extraMethods.CacheManager = plain
  rt.extraMethods.ConcurrentMapCacheManager = { ...plain, setCacheNames: (m, list) => { m.fixed = names([list]) }, setAllowNullValues: () => undefined }
  rt.extraMethods.CaffeineCacheManager = {
    ...rt.extraMethods.ConcurrentMapCacheManager, setCaffeine: (m, b) => again(m, () => { m.rules = b.rules }), setCacheSpecification: (m, text) => again(m, () => { m.rules = readSpec(rt, text) }),
    registerCustomCache: (m, name, b) => again(m, () => { m.own[name] = b.rules; if (m.fixed && !m.fixed.includes(name)) m.fixed.push(name); open(m, name) }),
  }
  rt.also.ConcurrentMapCacheManager = ['CacheManager']
  rt.also.CaffeineCacheManager = ['CacheManager']
  rt.extraConstruct.ConcurrentMapCacheManager = (...all) => managerOf('ConcurrentMapCacheManager', { fixed: all.length ? names(all) : null })
  rt.extraConstruct.CaffeineCacheManager = (...all) => managerOf('CaffeineCacheManager', { fixed: all.length ? names(all) : null })
  const builder = rules => new Native('Caffeine', { rules })
  const span = (d, n) => (n === undefined ? d.rank * 1000 : num(d) * { SECONDS: 1000, MINUTES: 60_000, HOURS: 3_600_000, DAYS: 86_400_000, MILLISECONDS: 1 }[n.name])
  rt.extraStatics.Caffeine = { newBuilder: () => builder({}), from: text => builder(readSpec(rt, text)) }
  rt.extraMethods.Caffeine = {
    maximumSize: (b, n) => builder({ ...b.rules, most: num(n) }), expireAfterWrite: (b, d, u) => builder({ ...b.rules, write: span(d, u) }), expireAfterAccess: (b, d, u) => builder({ ...b.rules, read: span(d, u) }), recordStats: b => b, initialCapacity: b => b, build: b => b,
  }

  /** What Spring Boot has ready if nobody brings one. */
  let boot = null
  function bootManager() {
    if (boot) return boot
    const [type, listed, spec] = ['type', 'cache-names', 'caffeine.spec'].map(k => settings.look(`spring.cache.${k}`)).map(v => (v === undefined ? undefined : setting(v)))
    const fixed = listed ? listed.split(',').map(n => n.trim()) : null
    if (type === 'none') return (boot = managerOf('CacheManager', { off: true }))
    if (type !== undefined && !['simple', 'caffeine'].includes(type)) throw new JavaError(`Failed to bind 'spring.cache.type': there is no ${type} in here`, null, 'This small Spring knows simple, caffeine and none.')
    return (boot = managerOf(type === 'caffeine' || spec ? 'CaffeineCacheManager' : 'ConcurrentMapCacheManager', { fixed, rules: spec && type !== 'simple' ? readSpec(rt, spec) : {} }))
  }
  const manager = () => sources('CacheManager') ?? bootManager()

  // ---- The annotations ----
  const text = v => { const t = constant(v); return t === undefined ? undefined : String(t) }
  const plans = new Map()
  /** All that a method says about caches: { read, put, evict }, each a list. */
  function planOf(method, cls) {
    if (plans.has(method)) return plans.get(method)
    const shared = mark(cls, 'CacheConfig')?.args
    const read = (a, kind) => {
      const given = a.args.value ?? a.args.cacheNames ?? shared?.cacheNames ?? shared?.value
      const caches = [].concat(given === undefined ? [] : constant(given))
      if (!caches.length) rt.raise('IllegalStateException', `No cache names could be detected on '${showType(method.returns)} ${cls.name}.${method.name}'. Make sure to set the value parameter on the annotation or declare a @CacheConfig at the class-level with the default cache name(s) to use.`)
      return { kind, caches, key: text(a.args.key), condition: text(a.args.condition), unless: text(a.args.unless), all: constant(a.args.allEntries) === true, first: constant(a.args.beforeInvocation) === true, sync: constant(a.args.sync) === true, line: a.line ?? method.line }
    }
    const inside = (name, kind) => { const v = mark(method, 'Caching')?.args[name]; return v ? (v.items ?? [v]).map(x => read(x.value ?? x, kind)) : [] }
    const plan = { read: [...marks(method, 'Cacheable').map(a => read(a, 'read')), ...inside('cacheable', 'read')], put: [...marks(method, 'CachePut').map(a => read(a, 'put')), ...inside('put', 'put')], evict: [...marks(method, 'CacheEvict').map(a => read(a, 'evict')), ...inside('evict', 'evict')] }
    plans.set(method, plan)
    return plan
  }
  const touches = method => isOn && used.some(n => mark(method, n))

  /** Runs `work`, or takes what a cache already knows. */
  function around(obj, method, args, work) {
    const { read, put: puts, evict } = planOf(method, obj.cls)
    const given = namesOf(method, args)
    const root = new Native('CacheExpressionRootObject', { parts: { methodName: method.name, args: new JList([...args]), target: obj, method: Object.assign(rt.asMethod(method), { parts: { name: method.name } }) } })
    const ask = (expression, more = {}) => evaluate(expression, { given: { ...given, ...more }, root })
    const cachesOf = op => op.caches.map(name => { const m = manager(); const c = open(m, name); if (!c && !m.off) rt.raise('IllegalArgumentException', `Cannot find cache named '${name}' for ${saidOf(op)}`, `Only these are there: ${(m.fixed ?? []).join(', ')}.`); return c }).filter(Boolean)
    const saidOf = op => `Builder[public ${rt.str(rt.asMethod(method)).replace(/\b(String|Integer|Long|Double|Boolean|Object)\b/g, 'java.lang.$1')}] caches=[${op.caches.join(', ')}] | key='${op.key ?? ''}' | keyGenerator='' | cacheManager='' | cacheResolver='' | condition='${op.condition ?? ''}' | unless='${op.unless ?? ''}'${op.kind === 'read' ? ` | sync='${op.sync}'` : ''}`
    const wants = (op, more) => !op.condition || ask(op.condition, more) === true
    function keyOf(op, more) {
      if (op.key === undefined || op.key === '') return args.length === 1 ? rt.key(args[0]) : `SimpleKey|${args.map(rt.key).join('|')}`
      const key = ask(op.key, more)
      if (key === null) rt.raise('IllegalArgumentException', `Null key returned for cache operation [${saidOf(op)}]. If you are using named parameters, ensure that the compiler uses the '-parameters' flag.`, /^#\w+$/.test(op.key) && !(op.key.slice(1) in given) ? `The cache key ${op.key} doesn’t name a parameter of ${method.name}. Write it as #${method.params[0]?.name ?? 'name'}.` : 'A key must not be null.')
      return rt.key(key)
    }
    const asOptional = method.returns.name === 'Optional'
    const pack = v => (asOptional ? new JOptional(v) : v)
    const unpack = v => (v instanceof JOptional ? v.value : v ?? null)

    const [alone] = read
    if (alone?.sync) {
      if (!wants(alone)) return work()
      const [cache] = cachesOf(alone)
      if (!cache) return work()
      const key = keyOf(alone)
      const soon = cache.entries.get(key)
      if (soon && soon.at > rt.now()) rt.pass(soon.at - rt.now()) // Somebody else is asking already, so we wait for the answer.
      const known = live(cache, key)
      if (known) return pack(known.value)
      const out = work()
      put(cache, key, unpack(out))
      return out
    }
    const wipe = (first, more) => { for (const op of evict) if (op.first === first && wants(op, more)) for (const c of cachesOf(op)) if (op.all) c.entries.clear(); else c.entries.delete(keyOf(op, more)) }
    wipe(true)
    let hit = null
    const missed = []
    for (const op of read) if (wants(op)) {
      const key = keyOf(op)
      const caches = cachesOf(op)
      if (!hit) for (const c of caches) { hit = live(c, key); if (hit) break }
      if (!hit) missed.push({ op, key, caches })
    }
    let out
    if (hit && !puts.length) out = pack(hit.value); else out = work()
    const value = unpack(out)
    const result = { result: value }
    for (const op of puts) if (wants(op, result) && !(op.unless && ask(op.unless, result) === true)) for (const c of cachesOf(op)) put(c, keyOf(op, result), value)
    if (!hit) for (const { op, key, caches } of missed) if (!(op.unless && ask(op.unless, result) === true)) for (const c of caches) put(c, key, value)
    wipe(false, result)
    return out
  }
  return { isOn, touches, around, bootManager, typeOf: typeName }
}
