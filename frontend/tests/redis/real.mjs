// A real Redis for the comparisons, with the same things to do with it as in
// src/engine/redis/tools.js.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const nodeTests = fileURLToPath(new URL('../node/', import.meta.url))
if (!existsSync(`${nodeTests}node_modules/redis`)) spawnSync('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund'], { cwd: nodeTests, stdio: 'inherit' })
export const { createClient } = createRequire(`${nodeTests}package.json`)('redis')

export const freePort = () => new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) }) })
const wait = ms => new Promise(done => { setTimeout(done, ms) })
/** Commands that clients send on their own when they connect. */
const OWN = /^(hello|client|info|config|command|ping|select|auth|flushall)\b/

const running = new Set()
process.on('exit', () => running.forEach(s => s.kill('SIGKILL')))

export async function startRedis() {
  const port = await freePort()
  let server = null
  const start = () => new Promise((done, fail) => {
    server = spawn('redis-server', ['--port', String(port), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no', '--loglevel', 'notice'])
    running.add(server)
    server.stdout.on('data', d => { if (/Ready to accept/.test(d)) done() })
    server.on('error', fail)
  })
  const stop = () => new Promise(done => { if (!server) return done(); running.delete(server); server.once('exit', done); server.kill('SIGKILL'); server = null })
  await start()
  const url = `redis://127.0.0.1:${port}`
  const look = await createClient({ url, socket: { reconnectStrategy: 5 } }).on('error', () => {}).connect()
  let own = 0 // looks of ours since the last count
  const quietly = work => { own++; return work() }
  const back = async client => { for (let i = 0; i < 400 && !client.isReady; i++) await wait(5) }
  return {
    port, url, look, stop, start,
    /** `client` makes what the learner's classes get. `settled` waits until they have noticed that Redis is back. */
    tools: (client, settled = async () => {}) => ({
      client,
      async trips() {
        const text = await look.sendCommand(['INFO', 'commandstats'])
        await look.sendCommand(['CONFIG', 'RESETSTAT'])
        const all = [...text.matchAll(/^cmdstat_([\w|]+):calls=(\d+)/gm)].filter(([, name]) => !OWN.test(name)).reduce((sum, [, , n]) => sum + Number(n), 0)
        return all - own + (own = 0)
      },
      keys: async (pattern = '*') => quietly(() => look.keys(pattern)).then(l => l.sort()),
      ttl: key => quietly(() => look.ttl(key)),
      get: key => quietly(() => look.get(key)),
      scores: key => quietly(async () => Object.fromEntries((await look.zRangeWithScores(key, 0, -1)).map(e => [e.value, e.score]))),
      set: (key, value, ...more) => quietly(() => look.sendCommand(['SET', key, value, ...more])),
      expire: (key, seconds) => quietly(() => look.expire(key, seconds)),
      empty: () => quietly(() => look.flushAll()),
      restart: async () => { own = 0; await stop(); await start(); await back(look); await settled() },
      stop: async () => { await stop(); await wait(30) },
      start: async () => { own = 0; await start(); await back(look); await settled() },
    }),
    empty: () => look.flushAll(),
    end: async () => { look.destroy(); await stop() },
  }
}
