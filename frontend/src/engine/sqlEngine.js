// Real PostgreSQL, compiled to WebAssembly (PGlite). Nothing leaves the browser.
import { PGlite } from '@electric-sql/pglite'
import { seedSql } from '../content/railway.js'
import { checkRules, compareTables, forget, mustEqual, normalise, withSides } from './compare.js'
import { bare, halfway, look } from './sources.js'

// A timestamp has no time zone. PGlite would take it for a time where the browser is, and show 07:15 as 01:45 in India.
const TIMESTAMP = 1114
const asWritten = text => { const at = new Date(`${text.replace(' ', 'T')}Z`); return Number.isNaN(+at) ? text : at }

let ready
const open = () => (ready ??= PGlite.create({ parsers: { [TIMESTAMP]: asWritten } }))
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

const explain = e => ({ message: e.message, hint: e.hint || null, position: e.position ? Number(e.position) : null, spot: e.spot })

const lineAt = (text, position) => (position ? text.slice(0, Number(position) - 1).split('\n').length : null)
/** The statements of a script: { text, line }. A ; in a text, a comment or a function's body doesn't end one. */
export function statementsOf(script) {
  const out = []
  let from = 0
  const end = to => {
    const text = script.slice(from, to)
    const code = /^(?:\s|--.*(?:\n|$)|\/\*[\s\S]*?\*\/)*/.exec(text)[0].length
    if (code < text.length) out.push({ text, line: lineAt(script, from + code + 1) })
    from = to + 1
  }
  for (const { 0: found, index } of script.matchAll(/'(?:[^']|'')*'|"[^"]*"|--.*|\/\*[\s\S]*?\*\/|\$(\w*)\$[\s\S]*?\$\1\$|;/g)) if (found === ';') end(index)
  end(script.length)
  return out
}
const MOST_AGAIN = 60 // statements
/**
 * The line of the learner's script that an error leads to: { file, line, note }. For a rule that was broken, Postgres doesn't say
 * where. Then the statements run again, one by one, until the same thing happens. Everything is as before afterwards.
 */
async function spotOf(db, text, e, file = null) {
  const spot = line => (line ? { file, line, note: e.message } : undefined)
  if (e.position) return spot(lineAt(text, e.position))
  const all = statementsOf(text)
  if (all.length < 2) return spot(all[0]?.line)
  if (all.length > MOST_AGAIN || /\b(begin|commit|rollback|start\s+transaction)\b/i.test(text)) return undefined
  await db.exec('rollback').catch(() => {})
  try {
    await db.exec('begin')
    for (const { text: one, line } of all) try { await db.exec(one) } catch (x) { return x.message === e.message ? spot(line) : undefined }
  } finally { await db.exec('rollback').catch(() => {}) }
  return undefined
}
/** Runs something that the learner wrote. */
async function executeMine(db, code) {
  try { return await execute(db, code) } catch (e) { throw Object.assign(e, { spot: await spotOf(db, code, e) }) }
}

/** Free play: run anything against a fresh railway. */
export async function run({ code, setup, level }) {
  const db = await open()
  await reset(db, setup ?? level?.setup, level?.railway)
  try {
    const { table, affected } = await executeMine(db, code)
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
    const attempt = async (source, go = execute) => {
      await reset(db, level.setup, level.railway)
      if (change) await db.exec(change)
      const out = await go(db, source)
      if (level.verify) out.state = (await execute(db, level.verify)).table
      return out
    }
    const target = level.verify ? 'state' : 'table'
    let mine, inspected
    try {
      mine = await attempt(code, executeMine)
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
  constructor(file, spot, cause) {
    const line = spot?.line
    super(`${file}${line ? `, line ${line}` : ''}: ${cause.message}${cause.hint ? ` (${cause.hint})` : ''}`)
    Object.assign(this, { file, line, spot, hint: cause.hint || null })
  }
}
const problemIn = async (db, file, text, cause) => new FileProblem(file, await spotOf(db, text, cause, file), cause)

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
    if (!files) { shown = (await executeMine(db, code)).table; return }
    for (const name of parts) {
      if (isEmpty(mine[name])) continue
      try { await db.exec(mine[name]) } catch (e) { problem = await problemIn(db, name, mine[name], e); throw problem }
    }
  }
  try { await start() } catch (e) {
    return problem ? { ok: false, error: { message: problem.message, hint: null, file: problem.file, line: problem.line, spot: problem.spot } } : { ok: false, error: explain(e) }
  }
  const outputs = {}
  for (const name of Object.keys(mine).filter(n => !parts.includes(n) && /\.sql$/.test(n) && !isEmpty(mine[n]))) {
    await db.exec('begin')
    try { outputs[name] = { table: printable((await execute(db, mine[name])).table) } } catch (e) { const { message, spot } = await problemIn(db, name, mine[name], e); outputs[name] = { error: { message, hint: null, spot } } }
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
        try { return (await execute(db, mine[file])).table } catch (e) { throw await problemIn(db, file, mine[file], e) }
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
      tests.push(withSides({ name, group, ok: false, message: `${e.message}${e.hint && !(e instanceof FileProblem) ? ` (${e.hint})` : ''}`, spot: e.spot, ...(tables.length && { tables }) }))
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
