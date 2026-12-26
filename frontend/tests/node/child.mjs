// Runs one item, or one probe, with real Node.js, Express and pg. Started by compare.mjs.
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { format } from 'node:util'
import { joinCourse } from '../../src/content/course.js'
import { node } from '../../src/content/courses/node/index.js'
import { assert } from '../../src/engine/node/project.js'
import { planted } from '../../src/engine/sources.js'
import { PROBES, probe } from './probes.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const folder = join(here, 'run', String(process.pid))
const require = createRequire(join(here, 'package.json'))
const wait = ms => new Promise(r => setTimeout(r, ms))
const env = { ...process.env, NODE_ENV: 'development', API_KEY: 'signal-box-7' }
// Connections are cut between checks, which pg reports out of nowhere.
process.on('uncaughtException', () => {})
process.on('unhandledRejection', () => {})

let database
async function reset(setup) {
  if (setup === undefined) return
  if (!database) { database = new (require('pg').Client)(process.env.DATABASE_URL); await database.connect() }
  await database.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()')
  await database.query(`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; ${setup}`)
}
function write(files) {
  rmSync(folder, { recursive: true, force: true })
  for (const [name, code] of Object.entries(files)) { mkdirSync(dirname(join(folder, name)), { recursive: true }); writeFileSync(join(folder, name), code) }
  writeFileSync(join(folder, 'package.json'), files['package.json'] ?? '{"type":"commonjs"}')
}

const said = []
const original = { ...console }
for (const [name, level] of Object.entries({ log: 'log', info: 'log', debug: 'log', warn: 'warn', error: 'error' })) console[name] = (...args) => { said.push({ level, text: format(...args) }) }
const exits = []
process.exit = code => { exits.push(code ?? 0); throw new Error(`exit ${code}`) }

const listening = new Map()
async function portOf(app) {
  if (!listening.has(app)) listening.set(app, await new Promise((done, fail) => { const server = http.createServer(app).listen(0, '127.0.0.1', () => done(server)); server.on('error', fail) }))
  return listening.get(app).address().port
}
function send(port, method, url, { body, rawBody, headers = {}, ip } = {}) {
  const sent = rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: encodeURI(decodeURI(url)), localAddress: ip, agent: false, headers: { ...(sent !== undefined && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(sent) }), ...headers } }, res => {
      let text = ''
      res.setEncoding('utf8').on('data', d => { text += d }).on('end', () => {
        let answer = text === '' ? undefined : text
        if (/json/.test(res.headers['content-type'] ?? '') && text !== '') try { answer = JSON.parse(text) } catch { /* It said JSON, but it isn't. */ }
        resolve({ status: res.statusCode, body: answer, headers: res.headers })
      })
    })
    req.setTimeout(2500, () => { req.destroy(); reject(new Error(`${method} ${url} never got a response.`)) })
    req.on('error', reject)
    req.end(sent)
  })
}

/** The same helpers as in nodeEngine.js, but with the real thing behind them. */
function helpers(level, main) {
  const load = name => require(join(folder, name))
  for (const key of Object.keys(require.cache)) if (key.startsWith(folder)) delete require.cache[key]
  const request = async (app, ...args) => send(await portOf(app), ...args)
  let app
  const t = {
    assert, wait, request, logs: said, load, fetch, exits, env: process.env, express: require('express'), signal: name => process.emit(name, name),
    get exports() { return load(main) },
    http: async (...args) => request(await (app ??= level.open ? level.open(t) : t.exports), ...args),
    sql: async (text, params) => (await database.query(text, params)).rows,
    serve: async other => `http://localhost:${await portOf(other)}`,
  }
  return t
}

function suite(level, files, test) {
  const list = Object.entries(files).map(([name, code]) => ({ name, code }))
  const go = files => {
    write(Object.fromEntries(files.map(f => [f.name, f.code])))
    const r = spawnSync(process.execPath, ['--test'], { cwd: folder, encoding: 'utf8', env })
    return { ok: r.status === 0, text: r.stdout }
  }
  const right = go(list)
  if (!right.ok) throw new Error(`The tests fail on the right code: ${right.text.slice(-1500)}`)
  if (test.suite === 'fails' && go(planted(test.swap, list)).ok) throw new Error('No test noticed the mistake')
}

process.on('message', async ({ id, probe: index }) => {
  Object.assign(process.env, { NODE_ENV: env.NODE_ENV, API_KEY: env.API_KEY })
  const clean = { ...process.env }
  const start = extra => {
    said.length = 0
    exits.length = 0
    for (const name of ['SIGTERM', 'SIGINT']) process.removeAllListeners(name)
    for (const key of Object.keys(process.env)) if (!(key in clean)) delete process.env[key]
    Object.assign(process.env, clean, extra)
  }
  if (index !== undefined) {
    const { code, files = {}, requests = [], database: setup } = PROBES[index]
    write({ ...files, 'app.js': code })
    await reset(setup)
    let result
    try { start(); result = await probe(helpers({}, 'app.js'), requests) } catch (e) { result = { error: e.message } }
    process.send({ result })
    return process.send({ done: true })
  }
  const level = joinCourse('node', node).get(id)
  const main = level.file ?? 'app.js'
  const files = { ...Object.fromEntries((level.given ?? []).map(f => [f.name, f.code])), ...(typeof level.solution === 'string' ? { [main]: level.solution } : level.solution) }
  const setup = typeof level.database === 'function' ? level.database(files) : level.database
  for (const test of (level.checks ?? level.tests).filter(c => !c.look && !c.hereOnly)) {
    let result = { name: test.name, ok: true }
    try {
      await reset(setup)
      if (test.suite) suite(level, files, test)
      else {
        write(files)
        start({ ...level.env, ...test.env })
        await Promise.race([test.run(helpers(level, main)), wait(20_000).then(() => { throw new Error('Took longer than 20 seconds') })])
      }
    } catch (e) { result = { name: test.name, ok: false, message: String(e?.message ?? e).slice(0, 1500) } }
    process.send(result)
  }
  original.log // The real console stays reachable for debugging.
  process.send({ done: true })
})
