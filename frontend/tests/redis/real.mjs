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

const isFree = port => new Promise(done => { const s = createServer().on('error', () => done(false)).listen(port, () => s.close(() => done(true))) })
let last = 20000 + (process.pid % 100) * 100
/** Below the ports that the system hands out for outgoing connections, or one of those may take it before we do. */
export async function freePort() {
  for (;;) {
    const port = last = last >= 32000 ? 20000 : last + 1 // Its own copy, as others may ask while we wait.
    if (await isFree(port)) return port
  }
}
const wait = ms => new Promise(done => { setTimeout(done, ms) })
/** Commands that clients send on their own when they connect. */
const OWN = /^(hello|client|info|config|command|ping|select|auth|flushall)\b/

const running = new Set()
process.on('exit', () => running.forEach(s => s.kill('SIGKILL')))

export async function startRedis(port) {
  port ??= await freePort()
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
  /** How many others are connected. After a restart, they look for it in their own time. */
  const others = async () => { const all = await quietly(() => look.sendCommand(['CLIENT', 'LIST'])); return all.trim().split('\n').length - 1 }
  let guests = 0
  const settled = async () => { for (let i = 0; i < 1000 && await others() < guests; i++) await wait(5) }
  return {
    port, url, look, stop, start,
    /** `client` makes what the learner's classes get. */
    tools: client => ({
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
      restart: async () => { guests = await others(); own = 0; await stop(); await start(); await back(look); await settled() },
      stop: async () => { guests = await others(); await stop(); await wait(30) },
      start: async () => { own = 0; await start(); await back(look); await settled() },
    }),
    /** For the next check: running, with nothing in it, and nothing counted yet. */
    fresh: async () => {
      if (!server) { await start(); await back(look) }
      await look.flushAll()
      await look.sendCommand(['CONFIG', 'RESETSTAT'])
      own = 0
    },
    end: async () => { look.destroy(); await stop() },
  }
}
