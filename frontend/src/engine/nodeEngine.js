// Runs the learner's Node code: one file for a stop, a whole project for a build.
import { seedSql } from '../content/railway.js'
import { checkRules } from './compare.js'
import { dispatch } from './node/express.js'
import { openDatabase, resetDatabase } from './node/pg.js'
import { jsObjects } from './node/objects.js'
import { NodeProblem, startProgram, syntaxError } from './node/program.js'
import { assert, complaint, explain, placeIn, projectOf, spotOf, wait, withLimit } from './node/project.js'
import { nodeTurns } from './node/turns.js'
import { Problem, tools } from './objects.js'
import { createRedis } from './redis/server.js'
import { redisTools } from './redis/tools.js'
import { startServices } from './node/services.js'
import { extras, inOrder, look, MISFIT, planted, spotIn } from './sources.js'
import { folder, servicesIn } from './world/make.js'
import { complaintIn, playIn, sceneOf } from './world/scene.js'

const ENV = { NODE_ENV: 'development', API_KEY: 'signal-box-7', DATABASE_URL: 'postgres://localhost/railway' }

// ---- Requests ----
const read = ({ status, headers, text }) => {
  let body = text === '' ? undefined : text
  if (/json/.test(headers['content-type'] ?? '') && text !== '') try { body = JSON.parse(text) } catch { /* It said JSON, but it isn't. */ }
  return { status, body, headers }
}
async function send(app, method, url, { body, rawBody, headers = {}, ip } = {}) {
  if (typeof app !== 'function') throw new Error('Export your app: module.exports = app')
  const sent = rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
  return read(await dispatch(app, { method, url, ip, rawBody: sent, headers: { ...(sent !== undefined && { 'content-type': 'application/json' }), ...headers } }))
}

/** What a check gets to work with. */
function helpers(program, level, project, db, trace = []) { // `trace`: what was done and what came back, to show next to a failed check
  const request = async (app, method, url, options) => {
    const errors = program.unhandled.length
    const res = await send(app, method, url, options)
    const thrown = program.unhandled[errors]
    trace.push({ method, url, body: options?.body ?? options?.rawBody, headers: options?.headers, status: res.status, reply: res.body, thrown: thrown && explain(thrown, project).message, spot: thrown && spotOf(thrown, project.mine) })
    return { ...res, unhandled: Boolean(thrown) }
  }
  let app
  const tell = e => complaint(e, project)
  const driver = jsObjects(program, project.all, tell)
  const objects = tools(driver, trace)
  /** A client like the one the learner's code would make. When Redis is away, it says so at once instead of waiting. */
  const redisClient = async () => {
    const client = program.redisModule.createClient({ disableOfflineQueue: true }).on('error', () => {})
    objects.called(client, 'redis')
    return client.connect()
  }
  const t = {
    ...objects, redis: redisTools(program.redis, redisClient), assert, wait, request, logs: program.logs, load: program.load, fetch: program.fetch, signal: program.signal, env: program.env, exits: program.exits, express: program.express,
    get exports() { return program.load(project.main) },
    /** One app for the whole check, opened with the first request. */
    http: async (...args) => request(await (app ??= level.open ? level.open(t) : t.exports), ...args),
    sql: async (text, params) => (await db.query(text, params)).rows,
    /** Runs another server for the learner's code to talk to. */
    serve: other => new Promise(done => { const server = program.network.listen(other, 0, () => done(`http://localhost:${server.address().port}`)) }),
  }
  return { t, trace, driver, tell }
}

const lineAt = (text, position) => (position ? text.slice(0, Number(position) - 1).split('\n').length : null)
const schemaSpot = (text, e) => { const line = lineAt(text, e.position); return { line, ...(line && { spot: { file: 'schema.sql', line, note: e.message } }) } }
const usesDatabase = level => level?.database !== undefined
const setupOf = (level, files) => (typeof level.database === 'function' ? level.database(files) : level.database)

export const warm = async () => true
/** Postgres is a big download, so it only comes when something needs it. */
export const ready = async ({ level, code }) => { if (usesDatabase(level) || /require\(['"]pg['"]\)/.test(code ?? '')) await openDatabase(); return true }

/** Sandbox. With `pg`, the whole railway is in the database. */
export async function run({ code, level }) {
  const project = projectOf(level, code)
  let program
  try {
    let db
    if (/require\(['"]pg['"]\)/.test(code)) { db = await openDatabase(); await resetDatabase(db, seedSql()) }
    program = startProgram(project.all, { env: ENV, db })
    program.load(project.main)
    await wait(db ? 1200 : 600) // let short timers and promises finish before showing the output
    return { logs: program.logs }
  } catch (e) {
    return { error: explain(e, project), logs: program?.logs ?? [] }
  } finally { program?.stop() }
}

/**
 * Runs the learner's own tests. `suite: 'passes'` means they must pass on this code.
 * `suite: 'fails'` plants a mistake in it, and one of them must notice.
 */
async function runSuite(test, level, project, start) {
  const files = Object.entries(project.all).map(([name, code]) => ({ name, code }))
  const go = async list => {
    const all = Object.fromEntries(list.map(f => [f.name, f.code]))
    const { program } = await start(all, test)
    try { return await program.test(Object.keys(all).filter(f => /\.test\.js$/.test(f))) } finally { program.stop() }
  }
  const right = await go(files)
  if (!right.length) throw new Error('There are no tests yet. A test looks like this: test(\'what should be true\', () => { … })')
  const failed = right.find(r => !r.ok)
  if (failed) throw new Error(`“${failed.name}” fails, but the code it tests is right: ${complaint(failed.error, project)}`, { cause: failed.error })
  if (test.suite === 'fails' && !(await go(planted(test.swap, files))).some(r => !r.ok)) throw new Error('All your tests still passed with this mistake in the code. Add one that notices it.')
}

/** The first of the learner's files that can't be read, explained. */
function typo(project) {
  for (const [name, text] of Object.entries(project.mine)) {
    const wrong = name.endsWith('.js') && syntaxError(name, text)
    if (wrong) return explain(Object.assign(wrong, { file: name }), project)
  }
  return null
}

// ---- Several services, for the levels that have them (see world/world.js) ----
const openWorld = async (level, all, env) => startServices(servicesIn(level, Object.keys(all)), all, { env: { ...ENV, ...level.env, ...env }, db: usesDatabase(level) ? await openDatabase() : undefined, peers: level.peers, topics: level.topics })
const sceneIn = (world, level, project, trace) => sceneOf({
  world, level, trace, words: e => explain(e, project).message, spot: e => spotOf(e, project.mine),
  objectsOf: ({ program }, name) => jsObjects({ load: file => program.load(file.slice(name.length + 1)) }, folder(name, project.all), e => complaint(e, project)),
  redis: ({ program }) => world.run(() => program.redisModule.createClient({ disableOfflineQueue: true }).on('error', () => {}).connect()),
})

// ---- The window beside the editor: one app that keeps running, with everything it remembers ----
let app = null // { program, handle, project } or { world, play }

export async function open({ level, files }) {
  await (app?.world?.close() ?? app?.program.stop())
  app = null
  const project = projectOf(level, undefined, files)
  const wrong = typo(project)
  if (wrong) return { ok: false, error: wrong }
  if (level.services) {
    try {
      const world = await openWorld(level, project.all)
      app = { world, play: playIn(world, e => explain(e, project).message, e => spotOf(e, project.mine)) }
      return { ok: true, states: app.play.states() }
    } catch (e) { return { ok: false, error: explain(e, project) } }
  }
  const db = usesDatabase(level) ? await openDatabase() : undefined
  if (db) await resetDatabase(db, setupOf(level, project.all))
  const program = startProgram(project.all, { env: { ...ENV, ...level.env }, db })
  try {
    const handle = await (level.open ? level.open({ load: program.load }) : program.load(project.main))
    if (typeof handle !== 'function') throw new Error('Export your app: module.exports = app')
    app = { program, handle, project }
    return { ok: true }
  } catch (e) {
    program.stop()
    return { ok: false, error: explain(e, project) }
  }
}

/** One request to the open app. `gone` means there is none: the engine had to start again. */
export async function ask({ method, url, headers, body }) {
  if (!app) return { gone: true }
  if (app.play) return app.play.ask({ method, url, headers, body })
  const { program, handle, project } = app
  const before = program.unhandled.length
  const { status, headers: given, text } = await dispatch(handle, { method, url, headers, rawBody: body, patience: 5000 })
  const thrown = program.unhandled[before]
  return { status, headers: given, text, thrown: thrown && explain(thrown, project).message, spot: thrown && spotOf(thrown, project.mine), logs: program.logs.splice(0) }
}

/** Switches one of the services on or off, or makes it slow. */
export const flip = async ({ service, state }) => app?.play?.flip({ service, state }) ?? { gone: true }

const TOO_SLOW = /never got a response|Took longer than|waited in vain|connections are taken|never ended/

/** The result of all checks. `logs` is what the first failing one printed, or else the first one. */
function verdict(level, project, checks, tests, logs) {
  tests.push(...look(checks, Object.entries(project.mine).map(([name, text]) => ({ name, code: text })), undefined, level.given))
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(Object.values(project.mine).join('\n'), level.rules)
  return { ok: failed.length === 0 && rule.ok, message: failed.length ? `${failed.length} of ${tests.length} test cases failed.` : rule.message ?? null, tests, logs }
}

/** Every check gets a world of its own, with empty databases. */
async function gradeWorld({ level, project, beat }) {
  let first
  try { first = await openWorld(level, project.all); await first.close() } catch (e) { return { ok: false, error: explain(e, project), logs: first?.logs ?? [] } }
  const checks = level.checks ?? level.tests
  let said = null
  const tests = await inOrder(checks, async test => {
    const { name, group } = test
    const more = Object.fromEntries(extras(level, test).map(f => [f.name, f.code]))
    const scene = { ...project, all: { ...project.all, ...more }, ours: Object.keys(more) }
    const trace = []
    let world
    try {
      await withLimit(async () => { world = await openWorld(level, scene.all, test.env); await test.run(sceneIn(world, level, scene, trace)) }, 8000)
      said ??= { ok: true, logs: world.logs }
      return { name, group, ok: true, trace }
    } catch (e) {
      const message = complaintIn(trace, complaint(e, scene))
      if (said?.ok !== false) said = { ok: false, logs: world?.logs ?? [] }
      const misfit = group === 'rule' && (e instanceof NodeProblem || e instanceof Problem || e instanceof TypeError || e instanceof ReferenceError)
      return { name, group, ok: false, message: misfit ? MISFIT + message : message, trace, spot: spotIn(trace, e, x => spotOf(x, project.mine)), talk: world?.talk }
    } finally { await world?.close() }
  }, beat)
  return verdict(level, project, checks, tests, said?.logs.length ? said.logs : first.logs)
}

export async function grade({ level, code, files, beat = () => {} }) {
  const project = projectOf(level, code, files)
  const db = usesDatabase(level) ? await openDatabase() : undefined
  const start = async (all, test) => {
    if (db) await resetDatabase(db, setupOf(level, all))
    return { program: startProgram(all, { env: { ...ENV, ...level.env, ...test?.env }, db }) }
  }
  // First: does it start at all?
  const wrong = typo(project)
  if (wrong) return { ok: false, error: wrong, logs: [] }
  if (level.services) return gradeWorld({ level, project, beat })
  let first
  try { first = (await start(project.all)).program } catch (e) {
    // The only thing that can go wrong this early is the learner's own schema.
    return { ok: false, error: { message: `schema.sql: ${e.message}`, hint: null, ...('schema.sql' in project.mine && { file: 'schema.sql', ...schemaSpot(project.mine['schema.sql'], e) }) }, logs: [] }
  }
  try {
    if (!/\.test\.js$/.test(project.main)) {
      if (project.alone) first.load(project.main)
      else await level.open?.({ load: first.load })
    }
  } catch (e) {
    return { ok: false, error: explain(e, project), logs: first.logs }
  } finally { first.stop() }

  const checks = level.checks ?? level.tests
  let said = null
  let slow = 0
  const tests = await inOrder(checks, async test => {
    const { name, group } = test
    if (slow >= 4) return { name, group, ok: false, message: 'Not checked yet, as too many checks before this one got no answer.' }
    if (test.suite) {
      try { await withLimit(() => runSuite(test, level, project, start), 9000); return { name, group, ok: true } } catch (e) { return { name, group, ok: false, message: e.message, spot: spotOf(e, project.mine) ?? undefined } }
    }
    const more = Object.fromEntries(extras(level, test).map(f => [f.name, f.code]))
    const scene = { ...project, all: { ...project.all, ...more }, ours: Object.keys(more) }
    const { program } = await start(scene.all, test) // every check starts clean, so order never matters
    const { t, trace } = helpers(program, level, scene, db)
    const fresh = async clock => {
      if (db) await resetDatabase(db, setupOf(level, scene.all))
      const other = startProgram(scene.all, { env: { ...ENV, ...level.env, ...test.env }, db, clock })
      return { ...helpers(other, level, scene, db), stop: other.stop }
    }
    t.together = nodeTurns({ fresh, place: e => placeIn(e, scene), trace })
    try {
      await withLimit(async () => test.run(t), db ? 8000 : 4000)
      said ??= { ok: true, logs: program.logs }
      return { name, group, ok: true, trace }
    } catch (e) {
      const message = trace.at(-1)?.thrown ?? complaint(e, scene)
      if (TOO_SLOW.test(message)) slow++
      if (said?.ok !== false) said = { ok: false, logs: program.logs }
      const misfit = group === 'rule' && (e instanceof NodeProblem || e instanceof Problem || e instanceof TypeError || e instanceof ReferenceError)
      return { name, group, ok: false, message: misfit ? MISFIT + message : message, trace, spot: spotIn(trace, e, x => spotOf(x, project.mine)) }
    } finally { program.stop() }
  }, beat)
  return verdict(level, project, checks, tests, said?.logs.length ? said.logs : first.logs)
}
