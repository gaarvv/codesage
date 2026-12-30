// Ember, the Redis that people write in module 6 of the Spring Boot course, against the real one.
// Has the same talks with both that its checks have: every line goes to redis-cli, the clock is
// the real one, and a crash is a crash. What Redis has no command for (the hearth, the table) is left out.
import { spawn, spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, truncateSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import build from '../../src/content/courses/spring/ember/build.js'
import { freePort } from './real.mjs'

const wait = ms => new Promise(done => { setTimeout(done, ms) })

async function realEmber() {
  const [port, dir] = [await freePort(), await mkdtemp(join(tmpdir(), 'ember-'))]
  let server
  const start = () => new Promise((done, fail) => {
    server = spawn('redis-server', ['--port', String(port), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'yes', '--appendfsync', 'always', '--dir', dir, '--enable-debug-command', 'yes'])
    server.stdout.on('data', d => { if (/Ready to accept/.test(d)) done() })
    server.on('error', fail)
  })
  const crash = () => new Promise(done => { server.once('exit', done); server.kill('SIGKILL') })
  const paper = () => { const home = join(dir, 'appendonlydir'); return join(home, readdirSync(home).filter(f => f.endsWith('.incr.aof')).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).at(-1)) }
  await start()
  const say = line => {
    const { stdout } = spawnSync('redis-cli', ['-p', String(port), '--no-raw'], { input: `${line}\n`, encoding: 'utf8' })
    const said = stdout.replace(/\n$/, '')
    return /^KEYS/i.test(line) && said.startsWith('1)') ? said.split('\n').map(l => l.slice(3)).sort().map((k, i) => `${i + 1}) ${k}`).join('\n') : said
  }
  /** Sends these bytes, says goodbye, and waits for everything that comes back. */
  const cable = raw => new Promise((done, fail) => {
    const parts = []
    const socket = connect(port, '127.0.0.1', () => socket.end(raw))
    socket.on('data', d => parts.push(d)).on('error', fail).on('close', () => done(Buffer.concat(parts).toString('utf8')))
  })
  const http = async (method, url, { body } = {}) => {
    if (/\bk25\b/.test(body?.line)) throw new Error('skip it: the real one has more than 24 places')
    const ok = body => ({ status: 200, body })
    if (url === '/api/command') return ok({ says: say(body.line) })
    if (url === '/api/wire') return ok({ raw: await cable(body.raw) })
    if (url.startsWith('/api/clock/')) { await wait(Number(url.split('/').pop()) * 1000); return ok() }
    if (url.startsWith('/api/crash')) {
      while (/aof_rewrite_in_progress:1|aof_rewrite_scheduled:1/.test(say('INFO persistence'))) await wait(20)
      await crash()
      const lost = Number(url.split('lost=')[1] ?? 0)
      if (lost) truncateSync(paper(), readFileSync(paper()).length - lost)
      await start()
      return ok()
    }
    throw new Error(`skip ${url}`)
  }
  return { http, stop: async () => { await crash(); await rm(dir, { recursive: true }) } }
}

const assert = {
  compared: (fine, what, got, want, why) => { if (!fine) throw new Error(why ?? `${what}: ${JSON.stringify(got)} instead of ${JSON.stringify(want)}`) },
  equal: (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)} instead of ${JSON.stringify(want)}`) },
}

/** Every talk with a Redis of its own, all at once, since most of the time goes by in waiting. */
export async function compareEmber() {
  const talks = build.checks.filter(c => c.run && !c.hereOnly)
  const have = async c => {
    const real = await realEmber()
    try { await c.run({ http: real.http, assert }); return { name: c.name, ok: true } } catch (e) { return { name: c.name, skip: e.message.startsWith('skip '), why: e.message } } finally { await real.stop() }
  }
  const said = await Promise.all(talks.map(have))
  // On a busy computer, a second may be over before the next question. So whoever differs is asked again, alone.
  for (const [i, { ok, skip }] of said.entries()) if (!ok && !skip) said[i] = await have(talks[i])
  return said
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const said = await compareEmber()
  for (const { name, ok, skip, why } of said) if (!ok && !skip) console.log(`✗ ${name}: ${why}`)
  console.log(`Redis says the same in ${said.filter(s => s.ok).length} talks, something else in ${said.filter(s => !s.ok && !s.skip).length}, and ${said.filter(s => s.skip).length} can’t be asked.`)
  process.exitCode = said.some(s => !s.ok && !s.skip) ? 1 : 0
}
