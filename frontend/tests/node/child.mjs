// Runs one item, or one probe, with real Node.js, Express and pg. Started by compare.mjs, and by the one in tests/design.
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { format } from 'node:util'
import { joinCourse } from '../../src/content/course.js'
import { design } from '../../src/content/courses/design/index.js'
import { node } from '../../src/content/courses/node/index.js'
import { inLanguage } from '../../src/content/language.js'
import { jsObjects } from '../../src/engine/node/objects.js'
import { assert } from '../../src/engine/node/project.js'
import { tools } from '../../src/engine/objects.js'
import { extras, planted } from '../../src/engine/sources.js'
import { outcome, verdict } from '../../src/engine/turns.js'
import { createClient, startRedis } from '../redis/real.mjs'
import { PROBES, probe } from './probes.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const folder = join(here, 'run', String(process.pid), 'app') // Errors know their place by /app.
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

/** Two callers at the same moment, with real timers: 200 times, and one of them always comes a little later. If they share something, like a database, it’s one after the other, and fewer times. */
const togetherIn = (fresh, shared) => async ({ start, callers, judge }) => {
  const play = async () => {
    const { t, driver } = await fresh()
    const thing = await start(t)
    const [late, by] = [Math.random() < 0.5 ? 0 : 1, Math.random() < 0.3 ? 0 : Math.random() * 25]
    const calls = callers.map(async ([, call], i) => { if (i === late && by) await wait(by); return call(thing) })
    const results = await Promise.race([Promise.all(calls.map((work, i) => outcome(work, callers[i][0], driver.refused, driver.tell))), wait(4000)])
    if (!results) throw new Error('Nobody can move any more.')
    const complaint = await verdict({ results, thing, judge: (r, x) => judge(r, x, t), story: `One came ${by.toFixed(1)} ms after the other.` })
    if (complaint) throw new Error(complaint)
  }
  for (let i = 0, end = performance.now() + 4000; shared && i < 100 && performance.now() < end; i++) await play()
  if (!shared) for (let batch = 0; batch < 4; batch++) await Promise.all(Array.from({ length: 50 }, play))
}

/** The same helpers as in nodeEngine.js, but with the real thing behind them. */
function helpers(level, main, files = {}, { redis, setup } = {}) {
  const load = name => require(join(folder, name))
  const forget = () => { for (const key of Object.keys(require.cache)) if (key.startsWith(folder)) delete require.cache[key] }
  forget()
  const request = async (app, ...args) => send(await portOf(app), ...args)
  let app
  const t = {
    assert, wait, request, logs: said, load, fetch, exits, env: process.env, express: require('express'), signal: name => process.emit(name, name),
    get exports() { return load(main) },
    http: async (...args) => request(await (app ??= level.open ? level.open(t) : t.exports), ...args),
    sql: async (text, params) => (await database.query(text, params)).rows,
    serve: async other => `http://localhost:${await portOf(other)}`,
  }
  const objects = () => { const driver = jsObjects({ load }, files, e => e.message); return { driver, t: { assert, wait, redis: own, ...tools(driver) } } }
  const own = redis?.tools(() => createClient({ url: redis.url, disableOfflineQueue: true }).on('error', () => {}).connect())
  /** A build is an app: each round has a new one, and nothing is left of the last one. */
  const again = async () => {
    await reset(setup)
    await redis?.fresh()
    forget()
    let app
    return { ...objects(), t: { ...objects().t, sql: t.sql, http: async (...args) => request(await (app ??= t.exports), ...args) } }
  }
  if (level.language) Object.assign(t, tools(objects().driver), { redis: own, together: level.page ? togetherIn(again, true) : togetherIn(redis ? async () => { await redis.fresh(); return objects() } : objects, redis) })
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

/** `code` takes the place of our answer, `only` names the checks to run, and `example` runs that instead. */
process.on('message', async ({ id, probe: index, code: other, only, example }) => {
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
  const level = joinCourse('node', node).get(id) ?? inLanguage(joinCourse('design', design).get(id), 'js')
  const main = level.file ?? 'app.js'
  if (example) {
    write({ [main]: level.example })
    const redis = /require\('redis'\)/.test(level.example) ? await startRedis(6379) : undefined // where everybody looks for it
    start()
    try { require(join(folder, main)); await wait(400) } catch (e) { said.push({ text: e.message }) }
    await redis?.end()
    process.send({ printed: said.map(s => s.text).join('\n') })
    return process.send({ done: true })
  }
  const answer = other ?? level.solution
  const files = { ...(level.page && { 'public/index.html': level.page }), ...Object.fromEntries((level.given ?? []).map(f => [f.name, f.code])), ...(typeof answer === 'string' ? { [main]: answer } : answer) }
  const setup = typeof level.database === 'function' ? level.database(files) : level.database
  const redis = level.language && /redis/i.test(JSON.stringify(files)) ? await startRedis() : undefined
  for (const test of (level.checks ?? level.tests).filter(c => !c.look && !c.hereOnly && (!only || only.includes(c.name)))) {
    let result = { name: test.name, ok: true }
    try {
      await reset(setup)
      if (test.suite) suite(level, files, test)
      else {
        const all = { ...files, ...Object.fromEntries((level.language ? extras(level, test) : []).map(f => [f.name, f.code])) }
        write(all)
        start({ ...level.env, ...test.env, ...(redis && { REDIS_URL: redis.url }) })
        const t = helpers(level, main, all, { redis, setup })
        await redis?.fresh()
        await Promise.race([test.run(t), wait(20_000).then(() => { throw new Error('Took longer than 20 seconds') })])
      }
    } catch (e) { result = { name: test.name, ok: false, message: String(e?.message ?? e).slice(0, 1500) } }
    process.send(result)
  }
  original.log // The real console stays reachable for debugging.
  await redis?.end()
  process.send({ done: true })
})
