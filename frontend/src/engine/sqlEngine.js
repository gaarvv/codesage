// Real PostgreSQL, compiled to WebAssembly (PGlite). Nothing leaves the browser.
import { PGlite } from '@electric-sql/pglite'
import { seedSql } from '../content/railway.js'
import { checkRules, compareTables, forget, mustEqual, normalise, withSides } from './compare.js'
import { bare, halfway, look } from './sources.js'

let ready
const open = () => (ready ??= PGlite.create())
/** Lets `npm run check:sql` put a real Postgres in its place. */
export const useDatabase = db => { ready = Promise.resolve(db) }
const MAX_ROWS = 200
const CHANGES = ['INSERT', 'UPDATE', 'DELETE', 'MERGE']
const NUMERIC = 1700
const DATE = 1082

export const warm = () => open().then(() => true)

async function reset(db, setup = '', railway = true) {
  // A learner's script may end mid-transaction; clear that before rebuilding.
  await db.exec('rollback').catch(() => {})
  await db.exec(`reset all; set timezone = 'UTC'; drop schema if exists public cascade; create schema public; ${railway ? seedSql() : ''} ${setup}`)
}

async function execute(db, sql) {
  const results = await db.exec(sql)
  const withRows = results.filter(r => r.fields.length > 0)
  const last = withRows.at(-1)
  // PGlite's own affectedRows keeps adding up from statement to statement.
  const affected = results.reduce((n, r) => n + (CHANGES.includes(r.command) ? r.rowCount : 0), 0)
  if (!last) return { table: null, affected }
  // Read by position, because two columns can share a name.
  const columns = last.fields.map(f => f.name)
  const rows = last.rows.map(row => columns.map(c => row[c]))
  return { table: { columns, rows, types: last.fields.map(f => f.dataTypeID) }, affected }
}

const printable = t => t && {
  columns: t.columns,
  total: t.rows.length,
  rows: t.rows.slice(0, MAX_ROWS).map(r => r.map((v, i) => {
    if (v instanceof Date) return v.toISOString().replace('T', ' ').slice(0, t.types?.[i] === DATE ? 10 : 16)
    if (typeof v === 'bigint') return Number(v)
    return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
  })),
}

const explain = e => ({ message: e.message, hint: e.hint || null, position: e.position ? Number(e.position) : null })

/** Free play: run anything against a fresh railway. */
export async function run({ code, setup, level }) {
  const db = await open()
  await reset(db, setup ?? level?.setup, level?.railway)
  try {
    const { table, affected } = await execute(db, code)
    return { table: printable(table), affected }
  } catch (e) {
    return { error: explain(e) }
  }
}

/** Checks a stop, a test task or a build. `beat` tells the page that we're still busy. */
export async function grade({ level, code, files, beat = () => {} }) {
  return level.checks || level.tests ? judge(level, code, files, beat) : compare(level, code)
}

/** Run the learner's code and the model solution on identical data, then compare. */
async function compare(level, code) {
  const db = await open()
  let shown, affected, expected
  // Some tasks run a second time on other data, so that a lucky answer doesn't pass.
  for (const change of [null, ...(level.also ? [level.also] : [])]) {
    const attempt = async source => {
      await reset(db, level.setup, level.railway)
      if (change) await db.exec(change)
      const out = await execute(db, source)
      if (level.verify) out.state = (await execute(db, level.verify)).table
      return out
    }
    const target = level.verify ? 'state' : 'table'
    let mine, inspected
    try {
      mine = await attempt(code)
      if (level.inspect) inspected = await level.inspect(sql => execute(db, sql).then(r => r.table))
    } catch (e) {
      return { ok: false, error: explain(e), expected: printable((await attempt(level.solution))[target]) }
    }
    const model = await attempt(level.solution)
    if (!change) { shown = mine[target]; affected = mine.affected; expected = model[target] }
    const checks = [
      checkRules(code, level.rules),
      model[target] ? compareTables(mine[target], model[target], level.ordered) : { ok: true },
      inspected ?? { ok: true },
    ]
    // A wrong result matters more to a learner than a style rule, so report it first.
    const failed = !checks[1].ok ? checks[1] : checks.find(c => !c.ok)
    if (failed) return change
      ? { ok: false, message: `That’s right for this data, but not when the data changes. ${failed.message}`, table: printable(mine[target]), expected: printable(model[target]), affected }
      : { ok: false, message: failed.message, table: printable(shown), expected: printable(expected), affected }
  }
  return { ok: true, message: null, table: printable(shown), expected: printable(expected), affected }
}

// ---- Checks of their own: for builds, and for tasks where a table isn't enough ----
const lineAt = (text, position) => (position ? text.slice(0, Number(position) - 1).split('\n').length : null)
const plain = (v, type) => (type === NUMERIC && v !== null ? Number(v) : normalise(v))
const objects = t => (t ? t.rows.map(r => Object.fromEntries(t.columns.map((c, i) => [c, plain(r[i], t.types?.[i])]))) : [])
const show = v => (typeof v === 'string' ? v : JSON.stringify(v))
const SQL_COMMENT = /--.*$/gm
export const isEmpty = text => !text?.replace(SQL_COMMENT, '').replace(/\/\*[\s\S]*?\*\//g, '').trim()

const assert = {
  equal(actual, expected, what = 'the result') { mustEqual(actual, expected, what, show) },
  ok(value, message) { if (!value) throw new Error(message) },
}

/** An error in one of the learner's files, with the place. */
class FileProblem extends Error {
  constructor(file, text, cause) {
    const line = lineAt(text, cause.position)
    super(`${file}${line ? `, line ${line}` : ''}: ${cause.message}${cause.hint ? ` (${cause.hint})` : ''}`)
    Object.assign(this, { file, line, hint: cause.hint || null })
  }
}

async function judge(level, code, files, beat) {
  const db = await open()
  const mine = files ?? {}
  /** The files that make up the database, in the order of their number. The others are run one by one. */
  const parts = Object.keys(mine).filter(name => name.startsWith('db/')).sort()
  let problem = null
  let shown = null
  const start = async (before = '') => {
    await reset(db, `${level.setup ?? ''} ${before}`, level.railway)
    problem = null
    if (!files) { shown = (await execute(db, code)).table; return }
    for (const name of parts) {
      if (isEmpty(mine[name])) continue
      try { await db.exec(mine[name]) } catch (e) { problem = new FileProblem(name, mine[name], e); throw problem }
    }
  }
  try { await start() } catch (e) {
    return problem ? { ok: false, error: { message: problem.message, hint: null, file: problem.file, line: problem.line } } : { ok: false, error: explain(e) }
  }
  const outputs = {}
  for (const name of Object.keys(mine).filter(n => !parts.includes(n) && /\.sql$/.test(n) && !isEmpty(mine[n]))) {
    await db.exec('begin')
    try { outputs[name] = { table: printable((await execute(db, mine[name])).table) } } catch (e) { outputs[name] = { error: { message: new FileProblem(name, mine[name], e).message, hint: null } } }
    await db.exec('rollback').catch(() => {})
  }

  const tests = []
  const checks = level.checks ?? level.tests
  for (const test of checks.filter(c => !c.look)) {
    const { name, group } = test
    beat(halfway(checks, tests, test))
    const tables = []
    const t = {
      assert, files: mine, code,
      /** What the learner's own code returned. */
      get returned() { return objects(shown) },
      table: async sql => (await execute(db, sql)).table,
      sql: async sql => objects((await execute(db, sql)).table),
      /** Runs one of the learner's files, and gives back what its last query returned. */
      file: async file => {
        if (isEmpty(mine[file])) throw new Error(`${file} is still empty.`)
        try { return (await execute(db, mine[file])).table } catch (e) { throw new FileProblem(file, mine[file], e) }
      },
      /** Postgres has to refuse this. Gives back its error. */
      refuses: async (sql, message) => {
        await db.exec('begin')
        try { await db.exec(sql) } catch (e) {
          await db.exec('rollback')
          if (/^42/.test(e.code)) throw e // A missing table or a typo isn't a rule.
          return e
        }
        await db.exec('rollback')
        throw new Error(message)
      },
      /** How Postgres would find the answer. */
      plan: async sql => (await execute(db, `EXPLAIN ${sql}`)).table.rows.flat().join('\n'),
      /** Tables to show next to a check that failed. */
      show: (caption, table) => { tables.push({ caption, table: printable(table) }) },
    }
    try {
      await start(test.before)
      forget()
      await test.run(t)
      tests.push(withSides({ name, group, ok: true }))
    } catch (e) {
      tests.push(withSides({ name, group, ok: false, message: `${e.message}${e.hint && !(e instanceof FileProblem) ? ` (${e.hint})` : ''}`, ...(tables.length && { tables }) }))
    }
  }
  await db.exec('rollback').catch(() => {})
  const written = files ? Object.entries(mine) : [['code', code]]
  tests.push(...look(level.checks ?? level.tests, written.map(([name, text]) => ({ name, code: text })), text => bare(text).replace(SQL_COMMENT, '')))
  const failed = tests.filter(x => !x.ok)
  const rule = checkRules(code ?? '', level.rules)
  return {
    ok: failed.length === 0 && rule.ok,
    message: failed.length ? `${failed.length} of ${tests.length} test cases failed.` : rule.message ?? null,
    tests, ...(files ? { outputs } : { table: printable(shown) }),
  }
}
