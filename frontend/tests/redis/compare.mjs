// Compares our small Redis with a real one: npm run check:redis   (needs redis-server)
//
// 1. Thousands of commands, put together at random, over a few keys.
// 2. The npm package "redis": what its methods give back, and how it complains.
// 3. The talks that the checks of Ember have (module 6 of the Spring Boot course). On its own: node tests/redis/ember.mjs
// What Spring makes of it is part of npm run check:spring.
import { isDeepStrictEqual } from 'node:util'
import { redisPackage } from '../../src/engine/redis/client.js'
import { createRedis, RedisRefusal } from '../../src/engine/redis/server.js'
import { compareEmber } from './ember.mjs'
import { PROBES } from './probes.mjs'
import { createClient, startRedis } from './real.mjs'

const real = await startRedis()
const ember = compareEmber() // It waits a lot, so it does that beside the rest.
let bad = 0
let total = 0
const report = (what, ours, theirs) => { total++; if (!isDeepStrictEqual(ours, theirs)) { bad++; if (bad <= 15) console.log(`✗ ${what}\n    real: ${JSON.stringify(theirs)}\n    ours: ${JSON.stringify(ours)}`) } }

// ---- Random commands. The seed makes each run the same, and `SEED=…` makes another one. ----
let seed = Number(process.env.SEED ?? 7)
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
const one = list => list[Math.floor(random() * list.length)]
const some = (make, most = 3) => Array.from({ length: 1 + Math.floor(random() * most) }, make)
const key = () => one(['a', 'b', 'c', 'd'])
const member = () => one(['ann', 'ben', 'cy', 'dee', 'Eve', 'é', '1', ''])
const index = () => one(['0', '1', '2', '-1', '-2', '-9', '9', 'x', '1.5'])
const points = () => one(['1', '2', '3', '2.5', '-1', '0', '10', '1e3', 'inf', '-inf', 'x', ''])
const edge = () => one(['0', '1', '2', '(2', '2.5', '-inf', '+inf', '(1', '10', 'x'])
const amount = () => one(['1', '5', '-3', '0', 'x', '2.5', '007', ' 1'])
const maybe = (...words) => (random() < 0.4 ? words : [])
const value = () => one(['1', '41', 'x', '', '-7', '3.5', 'long text', '01'])
const KIND = {
  string: () => one([['GET', key()], ['SET', key(), value(), ...maybe(one(['NX', 'XX'])), ...maybe(...one([['EX', '100'], ['PX', '100000'], ['KEEPTTL'], ['EX', '0'], ['EX'], ['EX', 'x'], ['GET']]))], ['INCR', key()], ['DECR', key()], ['INCRBY', key(), amount()], ['DECRBY', key(), amount()], ['MGET', ...some(key)], ['MSET', key(), value(), ...maybe(key())], ['GETDEL', key()], ['STRLEN', key()]]),
  keys: () => one([['DEL', ...some(key)], ['EXISTS', ...some(key)], ['EXPIRE', key(), one(['100', '0', '-1', 'x', '5000'])], ['TTL', key()], ['PERSIST', key()], ['RENAME', key(), key()], ['TYPE', key()], ['KEYS', one(['*', 'a*', '?', '[', 'b'])], ['DBSIZE'], ['DEL'], ['TTL', key(), 'x'], ['NONSENSE', 'a'], ['PING']]),
  hash: () => one([['HSET', key(), member(), value(), ...maybe(member(), value()), ...maybe(member())], ['HGET', key(), member()], ['HGETALL', key()], ['HDEL', key(), ...some(member)], ['HINCRBY', key(), member(), amount()], ['HLEN', key()], ['HEXISTS', key(), member()], ['HMGET', key(), ...some(member)], ['HKEYS', key()], ['HVALS', key()]]),
  list: () => one([['LPUSH', key(), ...some(member)], ['RPUSH', key(), ...some(member)], ['LPOP', key()], ['RPOP', key()], ['LRANGE', key(), index(), index()], ['LTRIM', key(), index(), index()], ['LLEN', key()], ['LREM', key(), one(['0', '1', '-1', '2', 'x']), member()]]),
  set: () => one([['SADD', key(), ...some(member)], ['SREM', key(), ...some(member)], ['SMEMBERS', key()], ['SISMEMBER', key(), member()], ['SCARD', key()]]),
  zset: () => one([
    ['ZADD', key(), ...maybe(one(['NX', 'XX'])), ...maybe(one(['GT', 'LT'])), ...maybe('CH'), ...maybe(...maybe('INCR')), ...some(() => [points(), member()]).flat(), ...maybe(...maybe('1'))],
    ['ZINCRBY', key(), points(), member()], ['ZSCORE', key(), member()], ['ZMSCORE', key(), ...some(member)], ['ZRANK', key(), member()], ['ZREVRANK', key(), member()], ['ZCARD', key()], ['ZCOUNT', key(), edge(), edge()], ['ZREM', key(), ...some(member)],
    ['ZRANGE', key(), index(), index(), ...maybe('REV'), ...maybe('WITHSCORES')], ['ZRANGE', key(), edge(), edge(), 'BYSCORE', ...maybe('REV'), ...maybe('LIMIT', one(['0', '1', '-1']), one(['1', '2', '-1'])), ...maybe('WITHSCORES')],
    ['ZREVRANGE', key(), index(), index(), ...maybe('WITHSCORES')], ['ZRANGEBYSCORE', key(), edge(), edge(), ...maybe('LIMIT', '1', '2'), ...maybe('WITHSCORES')], ['ZREVRANGEBYSCORE', key(), edge(), edge(), ...maybe('WITHSCORES')],
    ['ZREMRANGEBYSCORE', key(), edge(), edge()], ['ZREMRANGEBYRANK', key(), index(), index()], ['ZPOPMIN', key(), ...maybe(one(['1', '2']))], ['ZPOPMAX', key()],
  ]),
}
/** Both sides in the same shape. The real one gives scores as texts, and pairs one after the other. */
const flat = v => (Array.isArray(v) ? v.flat(Infinity).map(x => (x === null ? null : String(x))) : v !== null && typeof v === 'object' ? Object.entries(v).flat().map(String) : v === null ? null : String(v))
const near = { Infinity: 'inf', '-Infinity': '-inf' }
const shape = (v, [command]) => {
  let out = flat(v)
  out = Array.isArray(out) ? out.map(x => near[x] ?? x) : near[out] ?? out
  return ['SMEMBERS', 'KEYS', 'HGETALL', 'HKEYS', 'HVALS'].includes(command) ? [...out].sort() : out // Their order means nothing.
}
const attempt = async work => { try { return { gave: await work() } } catch (e) { return { refused: e.message } } }
const plain = createClient({ url: real.url, RESP: 2 }).on('error', () => {})
await plain.connect()
const ours = createRedis()
for (let round = 0; round < Number(process.env.ROUNDS ?? 400); round++) {
  await plain.flushAll()
  ours.empty()
  const kind = one(Object.keys(KIND))
  const commands = Array.from({ length: 30 }, () => (random() < 0.75 ? KIND[kind]() : KIND[one(Object.keys(KIND))]()))
  const theirs = await Promise.all(commands.map(c => attempt(() => plain.sendCommand(c))))
  commands.forEach((c, i) => {
    const mine = (() => { try { return { gave: shape(ours.run(...c), c) } } catch (e) { if (!(e instanceof RedisRefusal)) throw e; return { refused: e.message } } })()
    report(`${commands.slice(Math.max(0, i - 4), i + 1).map(x => x.join(' ')).join('  |  ')}`, mine, 'gave' in theirs[i] ? { gave: shape(theirs[i].gave, c) } : theirs[i])
  })
}
console.log(`${total.toLocaleString('en')} commands, ${bad} of them differ.`)

// ---- The npm package ----
const before = bad
/** Each step is one call. What it gives back is written down, or what it complains about. */
async function play(steps, make, tools) {
  const heard = []
  const client = make({ disableOfflineQueue: true }).on('error', e => heard.push(`${e.name}: ${e.code ?? e.message}`))
  const out = []
  for (const step of steps) {
    try { const v = await step(client, tools); out.push(v === client ? 'the client' : v === undefined ? 'nothing' : v) } catch (e) { out.push(`${e.constructor.name}: ${e.message}`) }
  }
  if (client.isOpen) client.destroy()
  return { out, heard: [...new Set(heard)] }
}
for (const { name, steps } of PROBES) {
  await real.fresh()
  let current
  const theirs = await play(steps, o => (current = createClient({ url: real.url, socket: { reconnectStrategy: 5 }, ...o })), real.tools(null, async () => { for (let i = 0; i < 400 && !current.isReady; i++) await new Promise(r => { setTimeout(r, 5) }) }))
  const server = createRedis()
  const mine = await play(steps, redisPackage(server).createClient, { stop: () => server.stop(), start: () => server.start() })
  theirs.out.forEach((v, i) => report(`${name}: ${String(steps[i]).replace(/^\(?\w+(, \w+)?\)? => /, '')}`, plainOf(mine.out[i]), plainOf(v)))
  report(`${name}: what 'error' heard`, mine.heard, theirs.heard)
}
function plainOf(v) { return JSON.parse(JSON.stringify(v ?? null)) }
console.log(`${PROBES.length} programs with the package, ${bad - before} differences.`)

plain.destroy()
await real.end()

// ---- The Redis that people write in the Spring Boot course ----
const talks = await ember
for (const { name, ok, skip, why } of talks) if (!skip) report(`Ember, ${name}`, ok || why, true)
console.log(`${talks.filter(t => !t.skip).length} talks with Ember, ${talks.filter(t => !t.ok && !t.skip).length} of them differ.`)

console.log(bad ? `${bad} of ${total} differ.` : `All ${total.toLocaleString('en')} agree with a real Redis.`)
process.exit(bad ? 1 : 0)
