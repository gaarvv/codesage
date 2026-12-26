// Runs the learner's Node code: one file for a stop, a whole project for a build.
import { seedSql } from '../content/railway.js'
import { checkRules, normalise } from './compare.js'
import { dispatch } from './node/express.js'
import { inspect } from './node/inspect.js'
import { openDatabase, resetDatabase } from './node/pg.js'
import { NodeProblem, placeOf, startProgram, syntaxError } from './node/program.js'
import { look, planted } from './sources.js'

const ENV = { NODE_ENV: 'development', API_KEY: 'signal-box-7', DATABASE_URL: 'postgres://localhost/railway' }
const wait = ms => new Promise(r => setTimeout(r, ms))

function withLimit(work, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Took longer than ${ms / 1000} seconds. Is something never resolving?`)), ms)
    work().then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** The helpers each test receives. Failures explain themselves in plain words. */
export const assert = {
  equal(actual, expected, what = 'value') {
    if (JSON.stringify(normalise(actual)) !== JSON.stringify(normalise(expected))) {
      throw new Error(`Expected ${what} to be ${show(expected)}, but got ${show(actual)}`)
    }
  },
  ok(value, message) { if (!value) throw new Error(message) },
  isFunction(value, name) {
    if (typeof value !== 'function') throw new Error(`Export a function called ${name}: module.exports = { ${name} }`)
  },
}
const show = v => (typeof v === 'string' ? v : v !== null && typeof v === 'object' && !(v instanceof Error) ? JSON.stringify(v, null, 1).replace(/\n\s*/g, ' ') : inspect(v))

// ---- Files and errors ----
const LESSON_FILE = 'app.js'
/** `mine` is what the learner wrote. `all` has the files that came with it too. */
const projectOf = (level, code, files) => {
  const mine = files ?? { [level?.file ?? LESSON_FILE]: code }
  return { mine, main: level?.file ?? LESSON_FILE, alone: !files, all: { ...Object.fromEntries((level?.given ?? []).map(f => [f.name, f.code])), ...mine } }
}

function explain(e, { mine, all, alone }) {
  const at = e instanceof NodeProblem ? (e.cause?.line ? { name: e.file, line: e.cause.line } : placeOf(e, all)) : placeOf(e, all)
  const own = at && at.name in mine
  const where = !at ? '' : !own ? `In ${at.name}, which you were given: ` : alone ? `Line ${at.line}: ` : `${at.name}, line ${at.line}: `
  const what = e instanceof NodeProblem ? e.message : `${e?.name ?? 'Error'}: ${e?.message ?? e}`
  return { message: `${where}${what}`, hint: null, ...(own && { line: at.line, file: at.name }) }
}
/** Messages of the checks stand on their own. Errors out of the learner's code also say where. */
const complaint = (e, project) => (e && !(e instanceof NodeProblem) && !placeOf(e, project.all) ? e.message ?? String(e) : explain(e, project).message)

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
function helpers(program, level, project, db) {
  const trace = [] // what was sent and what came back, to show next to a failed check
  const request = async (app, method, url, options) => {
    const errors = program.unhandled.length
    const res = await send(app, method, url, options)
    const thrown = program.unhandled[errors]
    trace.push({ method, url, body: options?.body ?? options?.rawBody, status: res.status, reply: res.body, thrown: thrown && explain(thrown, project).message })
    return { ...res, unhandled: Boolean(thrown) }
  }
  let app
  const t = {
    assert, wait, request, logs: program.logs, load: program.load, fetch: program.fetch, signal: program.signal, env: program.env, exits: program.exits, express: program.express,
    get exports() { return program.load(project.main) },
    /** One app for the whole check, opened with the first request. */
    http: async (...args) => request(await (app ??= level.open ? level.open(t) : t.exports), ...args),
    sql: async (text, params) => (await db.query(text, params)).rows,
    /** Runs another server for the learner's code to talk to. */
    serve: other => new Promise(done => { const server = program.network.listen(other, 0, () => done(`http://localhost:${server.address().port}`)) }),
  }
  return { t, trace }
}

const lineAt = (text, position) => (position ? text.slice(0, Number(position) - 1).split('\n').length : null)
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
  if (failed) throw new Error(`“${failed.name}” fails, but the code it tests is right: ${complaint(failed.error, project)}`)
  if (test.suite === 'fails' && !(await go(planted(test.swap, files))).some(r => !r.ok)) throw new Error('All your tests still passed with this mistake in the code. Add one that notices it.')
}

const TOO_SLOW = /never got a response|Took longer than|waited in vain|connections are taken|never ended/

export async function grade({ level, code, files, beat = () => {} }) {
  const project = projectOf(level, code, files)
  const db = usesDatabase(level) ? await openDatabase() : undefined
  const start = async (all, test) => {
    if (db) await resetDatabase(db, setupOf(level, all))
    return { program: startProgram(all, { env: { ...ENV, ...level.env, ...test?.env }, db }) }
  }
  // First: does it start at all?
  for (const [name, text] of Object.entries(project.mine)) {
    const wrong = name.endsWith('.js') && syntaxError(name, text)
    if (wrong) return { ok: false, error: explain(Object.assign(wrong, { file: name }), project), logs: [] }
  }
  let first
  try { first = (await start(project.all)).program } catch (e) {
    // The only thing that can go wrong this early is the learner's own schema.
    return { ok: false, error: { message: `schema.sql: ${e.message}`, hint: null, ...('schema.sql' in project.mine && { file: 'schema.sql', line: lineAt(project.all['schema.sql'], e.position) }) }, logs: [] }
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
  const tests = []
  let said = null
  let slow = 0
  for (const test of checks.filter(c => !c.look)) {
    const { name, group } = test
    beat()
    if (slow >= 4) { tests.push({ name, group, ok: false, message: 'Not checked yet, as too many checks before this one got no answer.' }); continue }
    if (test.suite) {
      try { await withLimit(() => runSuite(test, level, project, start), 9000); tests.push({ name, group, ok: true }) } catch (e) { tests.push({ name, group, ok: false, message: e.message }) }
      continue
    }
    const { program } = await start(project.all, test) // every check starts clean, so order never matters
    const { t, trace } = helpers(program, level, project, db)
    try {
      await withLimit(async () => test.run(t), db ? 8000 : 4000)
      tests.push({ name, group, ok: true, trace })
      said ??= { ok: true, logs: program.logs }
    } catch (e) {
      const message = complaint(e, project)
      if (TOO_SLOW.test(message)) slow++
      tests.push({ name, group, ok: false, message: trace.at(-1)?.thrown ?? message, trace })
      if (said?.ok !== false) said = { ok: false, logs: program.logs }
    } finally { program.stop() }
  }
  tests.push(...look(checks, Object.entries(project.mine).map(([name, text]) => ({ name, code: text }))))
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(Object.values(project.mine).join('\n'), level.rules)
  return {
    ok: failed.length === 0 && rule.ok,
    message: failed.length ? `${failed.length} of ${tests.length} checks failed.` : rule.message ?? null,
    tests, logs: said?.logs.length ? said.logs : first.logs,
  }
}
