// Spring Data Redis: a StringRedisTemplate, with the small Redis of redis/server.js behind it.
import { JavaError } from '../java/parser.js'
import { Dbl, isNumber, JList, JMap, JSet, JView, Native, num, typeName } from '../java/values.js'
import { createRedis, RedisRefusal } from '../redis/server.js'

export const REDIS_TYPES = ['StringRedisTemplate', 'ValueOperations', 'HashOperations', 'ListOperations', 'SetOperations', 'ZSetOperations', 'TypedTuple', 'DefaultTypedTuple']

export function installRedis(rt, server = createRedis()) {
  let met = false // Whoever has talked to Redis before, waits for it in vain. Whoever hasn't, can't even get through.
  const { raise } = rt
  function run(...words) {
    if (server.away) return met ? raise('QueryTimeoutException', 'Redis command timed out') : raise('RedisConnectionFailureException', 'Unable to connect to Redis')
    met = true
    try { return server.run(...words) } catch (e) { if (e instanceof RedisRefusal) return raise('RedisSystemException', 'Error in execution', e.message.replace(/^(\w+) /, '$1: ')); throw e }
  }
  // ---- From Java to Redis ----
  const wrong = (v, type, hint = null) => { throw new JavaError(`${typeName(v)} can’t be used where ${type} is needed`, rt.line, hint) }
  const text = what => v => (v === null ? raise('IllegalArgumentException', `non null ${what} required`) : typeof v === 'string' ? v : wrong(v, 'String', isNumber(v) ? 'Redis keeps texts. Write String.valueOf( … ).' : null))
  const [key, field] = ['key', 'hash key'].map(text)
  const value = v => (v === null ? '' : text('value')(v)) // Spring stores null as an empty text.
  const whole = v => (typeof v === 'number' ? String(v) : wrong(v, 'long'))
  const double = v => { const n = isNumber(v) ? num(v) : wrong(v, 'double'); return n === Infinity ? '+inf' : n === -Infinity ? '-inf' : String(n) }
  const ms = d => (d === null ? raise('IllegalArgumentException', 'Timeout must not be null') : d.type === 'Duration' ? Math.round(d.rank * 1000) : wrong(d, 'Duration'))
  const isMany = v => v instanceof JList || v instanceof JSet || v instanceof JView
  const itemsOf = v => [...rt.library.itemsOf(v)]
  /** The last parameters may be single values, or one collection of them. */
  const spread = (list, make) => (list.length === 1 && isMany(list[0]) ? itemsOf(list[0]) : list).map(make)
  // ---- From Redis to Java ----
  const bool = n => n > 0
  const dbl = n => (n === null ? null : new Dbl(n))
  const set = list => rt.library.construct.LinkedHashSet(new JList(list))
  const list = items => new JList(items, false, 'ArrayList')
  const tuple = (member, score) => new Native('TypedTuple', { member, score, same: `tuple:${rt.key(member)}:${score}`, show: () => `DefaultTypedTuple [score=${score === null ? null : rt.str(new Dbl(score))}, value=${member}]`, json: () => ({ value: member, score }) })
  const tuples = pairs => set(pairs.map(([m, s]) => tuple(m, s)))
  const some = list => (list.length ? list : raise('RedisSystemException', 'Unknown redis exception', 'There is nothing to add. Look whether the set is empty first.'))
  const pairsOf = v => some(isMany(v) ? itemsOf(v) : wrong(v, 'Set<TypedTuple<String>>')).flatMap(t => (t?.type === 'TypedTuple' ? [double(new Dbl(t.score ?? 0)), value(t.member)] : wrong(t, 'TypedTuple<String>')))
  const names = pairs => set(pairs)
  const limit = rest => (rest.length ? ['LIMIT', whole(rest[0]), whole(rest[1])] : [])

  rt.extraMethods.TypedTuple = { getValue: t => t.member, getScore: t => dbl(t.score), compareTo: (a, b) => Math.sign(a.score - b.score) }
  rt.extraConstruct.DefaultTypedTuple = (m, s) => tuple(m, s === null ? null : num(s))
  rt.extraStatics.TypedTuple = { of: (m, s) => tuple(m, s === null ? null : num(s)) }

  rt.extraMethods.StringRedisTemplate = {
    opsForValue: () => new Native('ValueOperations'), opsForHash: () => new Native('HashOperations'), opsForList: () => new Native('ListOperations'), opsForSet: () => new Native('SetOperations'), opsForZSet: () => new Native('ZSetOperations'),
    hasKey: (_, k) => bool(run('EXISTS', key(k))),
    delete: (_, k) => (isMany(k) ? (itemsOf(k).length ? run('DEL', ...itemsOf(k).map(key)) : 0) : bool(run('DEL', key(k)))),
    expire: (_, k, d) => bool(run('PEXPIRE', key(k), String(ms(d)))), getExpire: (_, k) => run('TTL', key(k)), persist: (_, k) => bool(run('PERSIST', key(k))),
    keys: (_, p) => set(run('KEYS', key(p))), rename: (_, a, b) => void run('RENAME', key(a), key(b)),
  }
  const store = (k, v, rest, only) => run('SET', key(k), value(v), ...(rest.length ? ['PX', String(ms(rest[0]))] : []), ...(only ? [only] : []))
  rt.extraMethods.ValueOperations = {
    set: (_, k, v, ...rest) => void store(k, v, rest), setIfAbsent: (_, k, v, ...rest) => store(k, v, rest, 'NX') === 'OK', setIfPresent: (_, k, v, ...rest) => store(k, v, rest, 'XX') === 'OK',
    get: (_, k) => run('GET', key(k)), getAndDelete: (_, k) => run('GETDEL', key(k)), getAndSet: (_, k, v) => run('SET', key(k), value(v), 'GET'), multiGet: (_, all) => list(run('MGET', ...itemsOf(all).map(key))),
    increment: (_, k, by = 1) => run('INCRBY', key(k), whole(by)), decrement: (_, k, by = 1) => run('DECRBY', key(k), whole(by)), size: (_, k) => run('STRLEN', key(k)),
  }
  rt.extraMethods.HashOperations = {
    put: (_, k, f, v) => void run('HSET', key(k), field(f), value(v)), putAll: (_, k, m) => { const all = rt.library.mapEntries(m instanceof JMap ? m : wrong(m, 'Map<String, String>')).flatMap(e => [field(e.key), value(e.value)]); if (all.length) run('HSET', key(k), ...all) },
    putIfAbsent: (_, k, f, v) => { if (run('HEXISTS', key(k), field(f))) return false; run('HSET', key(k), f, value(v)); return true },
    get: (_, k, f) => run('HGET', key(k), field(f)), multiGet: (_, k, all) => list(run('HMGET', key(k), ...itemsOf(all).map(field))), entries: (_, k) => rt.library.makeMap(run('HGETALL', key(k))),
    delete: (_, k, ...f) => run('HDEL', key(k), ...f.map(field)), hasKey: (_, k, f) => bool(run('HEXISTS', key(k), field(f))), increment: (_, k, f, by) => run('HINCRBY', key(k), field(f), whole(by)),
    keys: (_, k) => set(run('HKEYS', key(k))), values: (_, k) => list(run('HVALS', key(k))), size: (_, k) => run('HLEN', key(k)),
  }
  rt.extraMethods.ListOperations = {
    leftPush: (_, k, v) => run('LPUSH', key(k), value(v)), rightPush: (_, k, v) => run('RPUSH', key(k), value(v)), leftPushAll: (_, k, ...v) => run('LPUSH', key(k), ...spread(v, value)), rightPushAll: (_, k, ...v) => run('RPUSH', key(k), ...spread(v, value)),
    leftPop: (_, k) => run('LPOP', key(k)), rightPop: (_, k) => run('RPOP', key(k)), range: (_, k, a, z) => list(run('LRANGE', key(k), whole(a), whole(z))), trim: (_, k, a, z) => void run('LTRIM', key(k), whole(a), whole(z)),
    size: (_, k) => run('LLEN', key(k)), remove: (_, k, n, v) => run('LREM', key(k), whole(n), value(v)), index: (_, k, i) => run('LRANGE', key(k), whole(i), whole(i))[0] ?? null,
  }
  rt.extraMethods.SetOperations = {
    add: (_, k, ...v) => run('SADD', key(k), ...v.map(value)), remove: (_, k, ...v) => run('SREM', key(k), ...v.map(value)), members: (_, k) => set(run('SMEMBERS', key(k))), isMember: (_, k, v) => bool(run('SISMEMBER', key(k), value(v))), size: (_, k) => run('SCARD', key(k)),
  }
  const range = (command, ...more) => (_, k, a, z) => names(run(command, key(k), whole(a), whole(z), ...more))
  const byScore = (command, back) => (_, k, min, max, ...rest) => names(run(command, key(k), double(back ? max : min), double(back ? min : max), ...limit(rest)))
  const scored = (command, back) => (_, k, min, max, ...rest) => tuples(run(command, key(k), double(back ? max : min), double(back ? min : max), ...limit(rest), 'WITHSCORES'))
  const ranked = command => (_, k, a, z) => tuples(run(command, key(k), whole(a), whole(z), 'WITHSCORES'))
  const count = (_, k) => run('ZCARD', key(k))
  const popped = command => (_, k) => { const [first] = run(command, key(k)); return first ? tuple(...first) : null }
  rt.extraMethods.ZSetOperations = {
    add: (_, k, v, ...s) => (s.length ? bool(run('ZADD', key(k), double(s[0]), value(v))) : run('ZADD', key(k), ...pairsOf(v))),
    addIfAbsent: (_, k, v, ...s) => (s.length ? bool(run('ZADD', key(k), 'NX', double(s[0]), value(v))) : run('ZADD', key(k), 'NX', ...pairsOf(v))),
    incrementScore: (_, k, v, by) => dbl(run('ZINCRBY', key(k), double(by), value(v))), remove: (_, k, ...v) => run('ZREM', key(k), ...v.map(value)),
    score: (_, k, ...v) => (v.length > 1 ? list(run('ZMSCORE', key(k), ...v.map(value)).map(dbl)) : dbl(run('ZSCORE', key(k), value(v[0])))),
    rank: (_, k, v) => run('ZRANK', key(k), value(v)), reverseRank: (_, k, v) => run('ZREVRANK', key(k), value(v)), size: count, zCard: count, count: (_, k, min, max) => run('ZCOUNT', key(k), double(min), double(max)),
    range: range('ZRANGE'), reverseRange: range('ZREVRANGE'), rangeWithScores: ranked('ZRANGE'), reverseRangeWithScores: ranked('ZREVRANGE'),
    rangeByScore: byScore('ZRANGEBYSCORE'), reverseRangeByScore: byScore('ZREVRANGEBYSCORE', true), rangeByScoreWithScores: scored('ZRANGEBYSCORE'), reverseRangeByScoreWithScores: scored('ZREVRANGEBYSCORE', true),
    removeRange: (_, k, a, z) => run('ZREMRANGEBYRANK', key(k), whole(a), whole(z)), removeRangeByScore: (_, k, min, max) => run('ZREMRANGEBYSCORE', key(k), double(min), double(max)), popMin: popped('ZPOPMIN'), popMax: popped('ZPOPMAX'),
  }
  const template = new Native('StringRedisTemplate', { show: () => 'StringRedisTemplate' })
  return { template, server }
}
