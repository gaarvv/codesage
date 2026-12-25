// Real PostgreSQL, compiled to WebAssembly (PGlite). Nothing leaves the browser.
import { PGlite } from '@electric-sql/pglite'
import { seedSql } from '../content/railway.js'
import { checkRules, compareTables } from './compare.js'

let ready
const open = () => (ready ??= PGlite.create())
const MAX_ROWS = 200

export const warm = () => open().then(() => true)

async function reset(db, setup = '') {
  // A learner's script may end mid-transaction; clear that before rebuilding.
  await db.exec('rollback').catch(() => {})
  await db.exec(`reset all; drop schema if exists public cascade; create schema public; ${seedSql()} ${setup}`)
}

async function execute(db, sql) {
  const results = await db.exec(sql)
  const withRows = results.filter(r => r.fields.length > 0)
  const last = withRows.at(-1)
  const affected = results.reduce((n, r) => n + (r.affectedRows ?? 0), 0)
  if (!last) return { table: null, affected }
  // Read by position, because two columns can share a name.
  const columns = last.fields.map(f => f.name)
  const rows = last.rows.map(row => columns.map(c => row[c]))
  return { table: { columns, rows }, affected }
}

const printable = t => t && {
  columns: t.columns,
  total: t.rows.length,
  rows: t.rows.slice(0, MAX_ROWS).map(r => r.map(v => {
    if (v instanceof Date) return v.toISOString().replace('T', ' ').slice(0, 16)
    if (typeof v === 'bigint') return Number(v)
    return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
  })),
}

const explain = e => ({ message: e.message, hint: e.hint || null, position: e.position ? Number(e.position) : null })

/** Free play: run anything against a fresh railway. */
export async function run({ code, setup }) {
  const db = await open()
  await reset(db, setup)
  try {
    const { table, affected } = await execute(db, code)
    return { table: printable(table), affected }
  } catch (e) {
    return { error: explain(e) }
  }
}

/** Run the learner's code and the model solution on identical data, then compare. */
export async function grade({ level, code }) {
  const db = await open()
  await reset(db, level.setup)
  let mine, inspected
  try {
    mine = await execute(db, code)
    if (level.verify) mine.state = (await execute(db, level.verify)).table
    if (level.inspect) inspected = await level.inspect(sql => execute(db, sql).then(r => r.table))
  } catch (e) {
    return { ok: false, error: explain(e) }
  }
  await reset(db, level.setup)
  const model = await execute(db, level.solution)
  if (level.verify) model.state = (await execute(db, level.verify)).table

  const target = level.verify ? 'state' : 'table'
  const shown = level.verify ? mine.state : mine.table
  const checks = [
    checkRules(code, level.rules),
    model[target] ? compareTables(mine[target], model[target], level.ordered) : { ok: true },
    inspected ?? { ok: true },
  ]
  // A wrong result matters more to a learner than a style rule, so report it first.
  const failed = !checks[1].ok ? checks[1] : checks.find(c => !c.ok)
  return {
    ok: !failed,
    message: failed?.message ?? null,
    table: printable(shown),
    expected: printable(model[target]),
    affected: mine.affected,
  }
}
