// The npm package "redis", with the small Redis of server.js behind it. Only what
// people use for caches, counters, lists and leaderboards.
import { EventEmitter } from '../node/events.js'
import { RedisRefusal } from './server.js'

const named = (name, text, Base = Error) => { const C = class extends Base { constructor(message = text) { super(message) } }; Object.defineProperty(C, 'name', { value: name }); return C }
export const ERRORS = {
  ClientClosedError: named('ClientClosedError', 'The client is closed'),
  ClientOfflineError: named('ClientOfflineError', 'The client is offline'),
  SocketClosedUnexpectedlyError: named('SocketClosedUnexpectedlyError', 'Socket closed unexpectedly'),
}
ERRORS.ErrorReply = named('ErrorReply')
ERRORS.SimpleError = named('SimpleError', undefined, ERRORS.ErrorReply)
const MultiErrorReply = named('MultiErrorReply', undefined, ERRORS.ErrorReply)
const refused = () => Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:6379'), { code: 'ECONNREFUSED', errno: -111, syscall: 'connect', address: '127.0.0.1', port: 6379 })

// ---- How each method writes its command, and what it makes of the answer ----
const text = v => (typeof v === 'number' ? v.toString() : v)
const number = v => (v === Infinity ? '+inf' : v === -Infinity ? '-inf' : v.toString())
const edge = v => (typeof v === 'number' ? number(v) : v)
const many = v => [].concat(v)
const scored = list => list.map(([value, score]) => ({ value, score }))
const plain = (command, takes = 1) => [(...words) => [command, ...Array.from({ length: takes }, (_, i) => words[i])]]
const range = (key, start, stop, { BY, REV, LIMIT } = {}) => ['ZRANGE', key, edge(start), edge(stop), ...(BY ? [`BY${BY}`] : []), ...(REV ? ['REV'] : []), ...(LIMIT ? ['LIMIT', number(LIMIT.offset), number(LIMIT.count)] : [])]
const hash = (field, value) => (typeof field !== 'object' || field === null ? [text(field), text(value)] : (field instanceof Map ? [...field] : Array.isArray(field) ? (Array.isArray(field[0]) ? field : field.map((x, i) => i % 2 ? [] : [x, field[i + 1]]).filter(p => p.length)) : Object.entries(field)).flat().map(text))
const METHODS = {
  ping: plain('PING', 0), get: plain('GET'), getDel: plain('GETDEL'), strLen: plain('STRLEN'), incr: plain('INCR'), decr: plain('DECR'), ttl: plain('TTL'), pTTL: plain('PTTL'), persist: plain('PERSIST'), type: plain('TYPE'), keys: plain('KEYS'),
  rename: plain('RENAME', 2), dbSize: plain('DBSIZE', 0), flushAll: plain('FLUSHALL', 0), flushDb: plain('FLUSHDB', 0),
  set: [(key, value, o = {}) => {
    const time = o.expiration ? (o.expiration === 'KEEPTTL' || o.expiration.type === 'KEEPTTL' ? ['KEEPTTL'] : [o.expiration.type, number(o.expiration.value)]) : (['EX', 'PX', 'EXAT', 'PXAT'].filter(k => o[k] !== undefined).slice(0, 1).flatMap(k => [k, number(o[k])]))
    return ['SET', key, text(value), ...(time.length ? time : o.KEEPTTL ? ['KEEPTTL'] : []), ...(o.condition ? [o.condition] : o.NX ? ['NX'] : o.XX ? ['XX'] : []), ...(o.GET ? ['GET'] : [])]
  }],
  setEx: [(key, seconds, value) => ['SET', key, value, 'EX', number(seconds)]], setNX: [(key, value) => ['SET', key, value, 'NX'], r => (r === 'OK' ? 1 : 0)],
  mGet: [keys => ['MGET', ...many(keys)]], mSet: [pairs => ['MSET', ...(Array.isArray(pairs) ? pairs.flat() : Object.entries(pairs).flat())]],
  incrBy: [(key, by) => ['INCRBY', key, number(by)]], decrBy: [(key, by) => ['DECRBY', key, number(by)]],
  del: [keys => ['DEL', ...many(keys)]], unlink: [keys => ['DEL', ...many(keys)]], exists: [keys => ['EXISTS', ...many(keys)]],
  expire: [(key, seconds) => ['EXPIRE', key, number(seconds)]], pExpire: [(key, ms) => ['PEXPIRE', key, number(ms)]],
  hSet: [(key, field, value) => ['HSET', key, ...hash(field, value)]], hGet: plain('HGET', 2), hmGet: [(key, fields) => ['HMGET', key, ...many(fields)]], hDel: [(key, fields) => ['HDEL', key, ...many(fields)]], hExists: plain('HEXISTS', 2), hLen: plain('HLEN'), hKeys: plain('HKEYS'), hVals: plain('HVALS'),
  hGetAll: [key => ['HGETALL', key], list => Object.assign(Object.create(null), Object.fromEntries(list))], hIncrBy: [(key, field, by) => ['HINCRBY', key, field, number(by)]],
  lPush: [(key, items) => ['LPUSH', key, ...many(items)]], rPush: [(key, items) => ['RPUSH', key, ...many(items)]], lPop: plain('LPOP'), rPop: plain('RPOP'), lLen: plain('LLEN'),
  lRange: [(key, a, z) => ['LRANGE', key, number(a), number(z)]], lTrim: [(key, a, z) => ['LTRIM', key, number(a), number(z)]], lRem: [(key, n, item) => ['LREM', key, number(n), item]],
  sAdd: [(key, members) => ['SADD', key, ...many(members)]], sRem: [(key, members) => ['SREM', key, ...many(members)]], sMembers: plain('SMEMBERS'), sIsMember: plain('SISMEMBER', 2), sCard: plain('SCARD'),
  zAdd: [(key, members, o = {}) => ['ZADD', key, ...[o.condition ?? (o.NX ? 'NX' : o.XX ? 'XX' : null), o.comparison ?? (o.LT ? 'LT' : o.GT ? 'GT' : null), o.CH ? 'CH' : null].filter(Boolean), ...many(members).flatMap(m => [number(m.score), m.value])]],
  zIncrBy: [(key, by, member) => ['ZINCRBY', key, number(by), member]], zScore: plain('ZSCORE', 2), zmScore: [(key, members) => ['ZMSCORE', key, ...many(members)]], zCard: plain('ZCARD'), zRank: plain('ZRANK', 2), zRevRank: plain('ZREVRANK', 2),
  zCount: [(key, min, max) => ['ZCOUNT', key, edge(min), edge(max)]], zRem: [(key, members) => ['ZREM', key, ...many(members)]],
  zRange: [range], zRangeWithScores: [(...a) => [...range(...a), 'WITHSCORES'], scored],
  zRangeByScore: [(key, min, max, o) => ['ZRANGEBYSCORE', key, edge(min), edge(max), ...(o?.LIMIT ? ['LIMIT', number(o.LIMIT.offset), number(o.LIMIT.count)] : [])]],
  zRangeByScoreWithScores: [(key, min, max, o) => ['ZRANGEBYSCORE', key, edge(min), edge(max), ...(o?.LIMIT ? ['LIMIT', number(o.LIMIT.offset), number(o.LIMIT.count)] : []), 'WITHSCORES'], scored],
  zRemRangeByScore: [(key, min, max) => ['ZREMRANGEBYSCORE', key, edge(min), edge(max)]], zRemRangeByRank: [(key, a, z) => ['ZREMRANGEBYRANK', key, number(a), number(z)]],
  zPopMin: [key => ['ZPOPMIN', key], list => scored(list)[0] ?? null], zPopMax: [key => ['ZPOPMAX', key], list => scored(list)[0] ?? null],
}
/** Redis only knows text. The real client says so before anything is sent. */
function written(words) {
  words.forEach((w, i) => { if (typeof w !== 'string') throw new TypeError(`"arguments[${i}]" must be of type "string | Buffer", got ${typeof w} instead.`) })
  return words
}

/**
 * @param server  from createRedis
 * @param pause   the way to the server. While two callers are played, others can come in here.
 * @param crash   an error that nobody listens to would end a real program. This one says so.
 */
export function redisPackage(server, { pause = async () => {}, crash = () => {} } = {}) {
  const answer = words => { try { return server.run(...words) } catch (e) { throw e instanceof RedisRefusal ? new ERRORS.SimpleError(e.message) : e } }

  class RedisClient extends EventEmitter {
    #options
    #open = false
    #ready = false
    #waiting = [] // commands that came while the server was away
    #leave = null
    constructor(options = {}) { super(); this.#options = options }
    get isOpen() { return this.#open }
    get isReady() { return this.#ready }
    get options() { return this.#options }
    #complain(e) { if (this.listenerCount('error')) this.emit('error', e); else crash(e) }
    #up() { this.#ready = true; this.emit('connect'); this.emit('ready'); for (const go of this.#waiting.splice(0)) go() }
    async connect() {
      if (this.#open) throw new Error('Socket already opened')
      this.#open = true
      let first
      const started = new Promise(done => { first = done })
      this.#leave = server.watch(gone => {
        if (!gone) { this.#up(); return first() }
        this.#ready = false
        this.#complain(new ERRORS.SocketClosedUnexpectedlyError())
        this.emit('reconnecting')
        this.#complain(refused())
      })
      if (server.away) { this.#complain(refused()); this.emit('reconnecting'); await started } else this.#up()
      return this
    }
    #end() { if (!this.#open) throw new ERRORS.ClientClosedError(); this.#open = this.#ready = false; this.#leave(); this.emit('end') }
    async close() { this.#end() }
    async quit() { this.#end(); return 'OK' }
    async disconnect() { this.#end() }
    destroy() { this.#end() }
    async sendCommand(words) { return this.#send(written(words)) }
    async #send(words) { return this.#travel(() => answer(words)) }
    async #travel(work) {
      if (!this.#open) throw new ERRORS.ClientClosedError()
      if (!this.#ready) { if (this.#options.disableOfflineQueue) throw new ERRORS.ClientOfflineError(); await new Promise(go => { this.#waiting.push(go) }) }
      await pause()
      if (server.away) throw new ERRORS.SocketClosedUnexpectedlyError()
      return work()
    }
    /** Several commands at once. Nobody else gets in between. */
    multi() {
      const steps = []
      const chain = { exec: async () => this.#travel(() => {
        const replies = steps.map(([words, shape]) => { try { return shape(answer(words)) } catch (e) { return e } })
        const wrong = replies.flatMap((r, i) => (r instanceof Error ? [i] : []))
        if (wrong.length) throw Object.assign(new MultiErrorReply(`${wrong.length} commands failed, see .replies and .errorIndexes for more information`), { replies, errorIndexes: wrong })
        return replies
      }) }
      for (const [name, [write, shape = r => r]] of Object.entries(METHODS)) chain[name] = (...args) => { steps.push([written(write(...args)), shape]); return chain }
      return chain
    }
    static { for (const [name, [write, shape = r => r]] of Object.entries(METHODS)) this.prototype[name] = async function (...args) { return shape(await this.#send(written(write(...args)))) } }
  }
  return { createClient: options => new RedisClient(options), RedisClient, MultiErrorReply, ...ERRORS }
}
