// A small Redis. It takes commands as Redis does, as a list of texts, and gives
// back what Redis gives back. The faces for each language are in client.js and in
// spring/redis.js. All of it is compared with a real one: npm run check:redis.

/** What Redis answers instead of a value, such as WRONGTYPE. */
export class RedisRefusal extends Error {}
const refuse = text => { throw new RedisRefusal(text) }
const SYNTAX = 'ERR syntax error'
const NO_NUMBER = 'ERR value is not an integer or out of range'
const NO_SCORE = 'ERR value is not a valid float'

const whole = text => (/^(0|-?[1-9]\d{0,18})$/.test(text) ? Number(text) : refuse(NO_NUMBER))
const ENDS = { inf: Infinity, '+inf': Infinity, '-inf': -Infinity, infinity: Infinity, '+infinity': Infinity, '-infinity': -Infinity }
const score = (text, wrong = NO_SCORE) => { const n = ENDS[text.toLowerCase()] ?? (text.trim() === text && text !== '' ? Number(text) : NaN); return Number.isNaN(n) ? refuse(wrong) : n }
const sum = (a, b) => (Number.isNaN(a + b) ? refuse('ERR resulting score is not a number (NaN)') : a + b)
/** The end of a range of scores. "(5" leaves out the 5 itself. */
const edge = text => { const open = text.startsWith('('); return { at: score(open ? text.slice(1) : text, 'ERR min or max is not a float'), open } }
const between = (min, max) => { const [a, z] = [edge(min), edge(max)]; return s => (a.open ? s > a.at : s >= a.at) && (z.open ? s < z.at : s <= z.at) }
/** A part of a list, as Redis counts: from 0, or from the end with -1, and with both ends. */
function part(start, stop) {
  const ends = [whole(start), whole(stop)] // Redis looks at what was asked for before it looks for the key.
  return list => { const [a, z] = ends.map(n => (n < 0 ? n + list.length : n)); return list.slice(Math.max(0, a), Math.max(0, z + 1)) }
}
const pairs = list => (list.length % 2 ? refuse(SYNTAX) : Array.from({ length: list.length / 2 }, (_, i) => [list[2 * i], list[2 * i + 1]]))

/** Members with scores, always in order: by score, and with the same score by name. */
class SortedSet {
  scores = new Map()
  #sorted = null
  get size() { return this.scores.size }
  set(member, value) { this.scores.set(member, value); this.#sorted = null }
  delete(member) { const had = this.scores.delete(member); if (had) this.#sorted = null; return had }
  get all() { return (this.#sorted ??= [...this.scores].sort(([a, x], [b, y]) => x - y || (a < b ? -1 : 1))) }
}
const KINDS = { string: () => '', hash: () => new Map(), list: () => [], set: () => new Set(), zset: () => new SortedSet() }
const isEmpty = v => (v.size ?? v.length) === 0

/** @param now  the time in milliseconds, for keys that expire */
export function createRedis({ now = () => Date.now() } = {}) {
  const keys = new Map() // name -> { kind, value, until }
  const heard = [] // every command that came, as text
  const lost = new Set() // whoever wants to know that the connection is gone, or back
  let away = false

  function find(name) {
    const entry = keys.get(name)
    if (entry && entry.until !== null && entry.until <= now()) { keys.delete(name); return undefined }
    return entry
  }
  /** What's kept under a name, if it's of this kind. */
  function read(name, kind) {
    const entry = find(name)
    if (entry && entry.kind !== kind) refuse('WRONGTYPE Operation against a key holding the wrong kind of value')
    return entry?.value
  }
  /** The same, but it's there afterwards. Whatever ends up empty is gone, as in Redis. */
  function change(name, kind, work) {
    const value = read(name, kind) ?? KINDS[kind]()
    const out = work(value)
    if (isEmpty(value)) keys.delete(name); else if (!keys.has(name)) keys.set(name, { kind, value, until: null })
    return out
  }
  const put = (name, value, until = null) => keys.set(name, { kind: 'string', value, until })
  function count(name, by) {
    const next = whole(read(name, 'string') ?? '0') + by
    put(name, String(next), find(name)?.until ?? null)
    return next
  }
  const end = (name, ms, command) => {
    if (!find(name)) return 0
    if (!Number.isFinite(ms)) refuse(`ERR invalid expire time in '${command}' command`)
    if (ms <= 0) keys.delete(name); else keys.get(name).until = now() + ms
    return 1
  }
  const left = (name, unit) => { const e = find(name); return !e ? -2 : e.until === null ? -1 : Math.round((e.until - now()) / unit) }
  const sorted = name => read(name, 'zset')?.all ?? []
  const shown = (list, withScores) => (withScores ? list : list.map(([m]) => m))
  const limited = (list, [from, many]) => (from < 0 ? [] : many < 0 ? list.slice(from) : list.slice(from, from + many))

  const COMMANDS = {
    // ---- Texts and numbers ----
    PING: [0, () => 'PONG'],
    GET: [1, name => read(name, 'string') ?? null],
    SET: [2, (name, value, ...options) => {
      let [until, only, keep, old] = [null, null, false, false]
      const set = v => { if (until !== null || keep) refuse(SYNTAX); until = v }
      for (let i = 0; i < options.length; i++) {
        const o = options[i].toUpperCase()
        if (o === 'NX' || o === 'XX') { if (only) refuse(SYNTAX); only = o } else if (o === 'KEEPTTL') { if (until !== null) refuse(SYNTAX); keep = true } else if (o === 'GET') old = true
        else if (['EX', 'PX', 'EXAT', 'PXAT'].includes(o)) {
          const n = whole(options[++i] ?? refuse(SYNTAX))
          if (n <= 0) refuse("ERR invalid expire time in 'set' command")
          set((o.startsWith('EX') ? n * 1000 : n) + (o.endsWith('AT') ? 0 : now()))
        } else refuse(SYNTAX)
      }
      const there = find(name)
      const before = old ? read(name, 'string') ?? null : null
      if (only === (there ? 'NX' : 'XX')) return before
      put(name, value, keep ? there?.until ?? null : until)
      return old ? before : 'OK'
    }],
    GETDEL: [1, name => { const v = read(name, 'string') ?? null; if (v !== null) keys.delete(name); return v }],
    MGET: [1, (...names) => names.map(n => { const e = find(n); return e?.kind === 'string' ? e.value : null })],
    MSET: [2, (...list) => { for (const [k, v] of list.length % 2 ? refuse("ERR wrong number of arguments for 'mset' command") : pairs(list)) put(k, v); return 'OK' }],
    STRLEN: [1, name => new TextEncoder().encode(read(name, 'string') ?? '').length],
    INCR: [1, name => count(name, 1)], DECR: [1, name => count(name, -1)],
    INCRBY: [2, (name, by) => count(name, whole(by))], DECRBY: [2, (name, by) => count(name, -whole(by))],
    // ---- Keys ----
    DEL: [1, (...names) => names.filter(n => find(n) && keys.delete(n)).length],
    EXISTS: [1, (...names) => names.filter(find).length],
    EXPIRE: [2, (name, s) => end(name, whole(s) * 1000, 'expire')], PEXPIRE: [2, (name, ms) => end(name, whole(ms), 'pexpire')],
    TTL: [1, name => left(name, 1000)], PTTL: [1, name => left(name, 1)],
    PERSIST: [1, name => { const e = find(name); if (!e || e.until === null) return 0; e.until = null; return 1 }],
    RENAME: [2, (from, to) => { const e = find(from) ?? refuse('ERR no such key'); keys.delete(from); keys.set(to, e); return 'OK' }],
    TYPE: [1, name => find(name)?.kind ?? 'none'],
    KEYS: [1, pattern => { const fits = new RegExp(`^${pattern.replace(/[.+^$(){}|[\]]/g, '\\$&').replace(/\*/g, '[^]*').replace(/\?/g, '[^]')}$`); return [...keys.keys()].filter(k => find(k) && fits.test(k)) }],
    DBSIZE: [0, () => [...keys.keys()].filter(find).length],
    FLUSHALL: [0, () => { keys.clear(); return 'OK' }], FLUSHDB: [0, () => { keys.clear(); return 'OK' }],
    // ---- Hashes ----
    HSET: [3, (name, ...list) => (list.length % 2 ? refuse("ERR wrong number of arguments for 'hset' command") : change(name, 'hash', h => pairs(list).filter(([f, v]) => { const fresh = !h.has(f); h.set(f, v); return fresh }).length))],
    HGET: [2, (name, field) => read(name, 'hash')?.get(field) ?? null],
    HMGET: [2, (name, ...fields) => { const h = read(name, 'hash'); return fields.map(f => h?.get(f) ?? null) }],
    HGETALL: [1, name => [...(read(name, 'hash') ?? [])]],
    HDEL: [2, (name, ...fields) => change(name, 'hash', h => fields.filter(f => h.delete(f)).length)],
    HEXISTS: [2, (name, field) => Number(Boolean(read(name, 'hash')?.has(field)))],
    HINCRBY: [3, (name, field, text) => { const by = whole(text); return change(name, 'hash', h => { const old = h.get(field) ?? '0'; if (!/^(0|-?[1-9]\d{0,18})$/.test(old)) refuse('ERR hash value is not an integer'); const next = Number(old) + by; h.set(field, String(next)); return next }) }],
    HLEN: [1, name => read(name, 'hash')?.size ?? 0], HKEYS: [1, name => [...(read(name, 'hash')?.keys() ?? [])]], HVALS: [1, name => [...(read(name, 'hash')?.values() ?? [])]],
    // ---- Lists ----
    LPUSH: [2, (name, ...items) => change(name, 'list', l => l.unshift(...items.toReversed()))], RPUSH: [2, (name, ...items) => change(name, 'list', l => l.push(...items))],
    LPOP: [1, name => change(name, 'list', l => l.shift() ?? null)], RPOP: [1, name => change(name, 'list', l => l.pop() ?? null)],
    LLEN: [1, name => read(name, 'list')?.length ?? 0],
    LRANGE: [3, (name, start, stop) => { const cut = part(start, stop); return cut(read(name, 'list') ?? []) }],
    LTRIM: [3, (name, start, stop) => { const cut = part(start, stop); return change(name, 'list', l => { l.splice(0, l.length, ...cut(l)); return 'OK' }) }],
    LREM: [3, (name, many, item) => { const n = whole(many); return change(name, 'list', l => {
      const at = l.flatMap((x, i) => (x === item ? [i] : []))
      const gone = new Set(n > 0 ? at.slice(0, n) : n < 0 ? at.slice(n) : at)
      l.splice(0, l.length, ...l.filter((_, i) => !gone.has(i)))
      return gone.size
    }) }],
    // ---- Sets ----
    SADD: [2, (name, ...members) => change(name, 'set', s => members.filter(m => !s.has(m) && s.add(m)).length)],
    SREM: [2, (name, ...members) => change(name, 'set', s => members.filter(m => s.delete(m)).length)],
    SMEMBERS: [1, name => [...(read(name, 'set') ?? [])]], SCARD: [1, name => read(name, 'set')?.size ?? 0],
    SISMEMBER: [2, (name, member) => Number(Boolean(read(name, 'set')?.has(member)))],
    // ---- Sorted sets ----
    ZADD: [3, (name, ...list) => {
      const how = new Set()
      while (/^(nx|xx|gt|lt|ch|incr)$/i.test(list[0] ?? '')) how.add(list.shift().toUpperCase())
      if (!list.length || list.length % 2) refuse(SYNTAX)
      if (how.has('NX') && how.has('XX')) refuse('ERR XX and NX options at the same time are not compatible')
      if ((how.has('GT') && how.has('LT')) || (how.has('NX') && (how.has('GT') || how.has('LT')))) refuse('ERR GT, LT, and/or NX options at the same time are not compatible')
      if (how.has('INCR') && list.length > 2) refuse('ERR INCR option supports a single increment-element pair')
      const wanted = pairs(list).map(([s, m]) => [m, score(s)])
      return change(name, 'zset', z => {
        let [added, changed, last] = [0, 0, null]
        for (const [member, s] of wanted) {
          const old = z.scores.get(member)
          const next = how.has('INCR') ? sum(old ?? 0, s) : s
          if (old === undefined ? how.has('XX') : how.has('NX') || (how.has('GT') && next <= old) || (how.has('LT') && next >= old)) continue
          if (old === undefined) added++; else if (old !== next) changed++
          z.set(member, next)
          last = next
        }
        return how.has('INCR') ? last : added + (how.has('CH') ? changed : 0)
      })
    }],
    ZINCRBY: [3, (name, by, member) => { const s = score(by); return change(name, 'zset', z => { const next = sum(z.scores.get(member) ?? 0, s); z.set(member, next); return next }) }],
    ZSCORE: [2, (name, member) => read(name, 'zset')?.scores.get(member) ?? null],
    ZMSCORE: [2, (name, ...members) => { const z = read(name, 'zset'); return members.map(m => z?.scores.get(m) ?? null) }],
    ZCARD: [1, name => read(name, 'zset')?.size ?? 0],
    ZCOUNT: [3, (name, min, max) => { const fits = between(min, max); return sorted(name).filter(([, s]) => fits(s)).length }],
    ZRANK: [2, (name, member) => { const at = sorted(name).findIndex(([m]) => m === member); return at < 0 ? null : at }],
    ZREVRANK: [2, (name, member) => { const at = sorted(name).toReversed().findIndex(([m]) => m === member); return at < 0 ? null : at }],
    ZREM: [2, (name, ...members) => change(name, 'zset', z => members.filter(m => z.delete(m)).length)],
    ZRANGE: [3, (name, start, stop, ...options) => {
      const has = Object.create(null)
      let limit = null
      for (let i = 0; i < options.length; i++) {
        const o = options[i].toUpperCase()
        if (o === 'LIMIT') { limit = [whole(options[++i] ?? refuse(SYNTAX)), whole(options[++i] ?? refuse(SYNTAX))] } else if (['BYSCORE', 'REV', 'WITHSCORES'].includes(o)) has[o] = true; else refuse(SYNTAX)
      }
      if (limit && !has.BYSCORE) refuse('ERR syntax error, LIMIT is only supported in combination with either BYSCORE or BYLEX')
      // Backwards, the higher end comes first.
      const fits = has.BYSCORE && (has.REV ? between(stop, start) : between(start, stop))
      const cut = !has.BYSCORE && part(start, stop)
      const list = has.REV ? sorted(name).toReversed() : sorted(name)
      return shown(has.BYSCORE ? limited(list.filter(([, s]) => fits(s)), limit ?? [0, -1]) : cut(list), has.WITHSCORES)
    }],
    ZREVRANGE: [3, (name, start, stop, ...options) => COMMANDS.ZRANGE[1](name, start, stop, 'REV', ...options)],
    ZRANGEBYSCORE: [3, (name, min, max, ...options) => COMMANDS.ZRANGE[1](name, min, max, 'BYSCORE', ...options)],
    ZREVRANGEBYSCORE: [3, (name, max, min, ...options) => COMMANDS.ZRANGE[1](name, max, min, 'BYSCORE', 'REV', ...options)],
    ZREMRANGEBYSCORE: [3, (name, min, max) => { const fits = between(min, max); return change(name, 'zset', z => z.all.filter(([m, s]) => fits(s) && z.delete(m)).length) }],
    ZREMRANGEBYRANK: [3, (name, start, stop) => { const cut = part(start, stop); return change(name, 'zset', z => cut(z.all).filter(([m]) => z.delete(m)).length) }],
    ZPOPMIN: [1, (name, many = '1') => change(name, 'zset', z => z.all.slice(0, whole(many)).map(e => { z.delete(e[0]); return e }))],
    ZPOPMAX: [1, (name, many = '1') => change(name, 'zset', z => z.all.toReversed().slice(0, whole(many)).map(e => { z.delete(e[0]); return e }))],
  }
  /** These take exactly as many words as it says there, and the others at least as many. */
  const FIXED = new Set(['GET', 'GETDEL', 'STRLEN', 'INCR', 'DECR', 'INCRBY', 'DECRBY', 'EXPIRE', 'PEXPIRE', 'TTL', 'PTTL', 'PERSIST', 'RENAME', 'TYPE', 'KEYS', 'DBSIZE', 'HGET', 'HGETALL', 'HEXISTS', 'HINCRBY', 'HLEN', 'HKEYS', 'HVALS', 'LLEN', 'LRANGE', 'LTRIM', 'LREM', 'SMEMBERS', 'SCARD', 'SISMEMBER', 'ZINCRBY', 'ZSCORE', 'ZCARD', 'ZCOUNT', 'ZREMRANGEBYSCORE', 'ZREMRANGEBYRANK'])

  return {
    /** Runs one command. Lists of pairs, as from HGETALL or WITHSCORES, come back as pairs. */
    run(command, ...words) {
      const name = command.toUpperCase()
      heard.push([name, ...words].join(' '))
      if (!Object.hasOwn(COMMANDS, name)) refuse(`ERR unknown command '${command}', with args beginning with: ${words.map(w => `'${w}' `).join('')}`)
      const [least, work] = COMMANDS[name]
      if (words.length < least || (FIXED.has(name) && words.length > least)) refuse(`ERR wrong number of arguments for '${name.toLowerCase()}' command`)
      return work(...words)
    },
    heard,
    get away() { return away },
    /** Somebody pulls the plug. What was in it is gone, too. */
    stop() { away = true; keys.clear(); for (const tell of lost) tell(true) },
    start() { away = false; for (const tell of lost) tell(false) },
    empty() { keys.clear() },
    watch(tell) { lost.add(tell); return () => lost.delete(tell) },
  }
}
