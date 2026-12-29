// What the modules of the SQL and Postgres courses share.
import { TABLES } from '../../railway.js'
import { compareTables } from '../../../engine/compare.js'

/** Rows of the railway, for the pictures. */
export const rowsOf = (table, ids) => TABLES[table].rows
  .filter(r => !ids || ids.includes(r[0]))
  .map(r => ({ key: r[0], ...Object.fromEntries(TABLES[table].columns.map(([c], i) => [c, r[i]])) }))
export const stationOf = id => TABLES.stations.rows.find(s => s[0] === id)?.[1]
export const trainOf = id => TABLES.trains.rows.find(t => t[0] === id)?.[1]
export const personOf = id => TABLES.passengers.rows.find(p => p[0] === id)?.[1]

/** A table that only one lesson has. `rows` are lists of values. Gives back what the lesson needs. */
const literal = v => (v === null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replaceAll("'", "''")}'`)
export function own(name, about, columns, rows, more = '') {
  return {
    setup: `create table ${name} (${columns.map(c => c.join(' ')).join(', ')}); ${rows.length ? `insert into ${name} overriding system value values ${rows.map(r => `(${r.map(literal).join(', ')})`).join(', ')};` : ''} ${more}`,
    extraTables: { [name]: { about, columns, rows } },
  }
}
/** For lessons with more than one such table. */
export const together = (...parts) => ({ setup: parts.map(p => p.setup).join(' '), extraTables: Object.assign({}, ...parts.map(p => p.extraTables)) })
/** Rows of such a table, for the pictures. */
export const rowsFrom = ({ extraTables }, name) => extraTables[name].rows.map(r => ({ key: r[0], ...Object.fromEntries(extraTables[name].columns.map(([c], i) => [c, r[i]])) }))

/**
 * A file must return exactly what this query returns, with the same columns.
 * `after` changes the data first, so that a lucky answer doesn't pass.
 */
export const report = (name, file, want, { ordered = true, after, first } = {}) => ({
  name,
  run: async t => {
    if (after) await t.sql(after)
    const mine = await t.file(file)
    if (!mine) throw new Error(`${file} returns nothing to look at. It should end with a SELECT.`)
    if (first) await t.sql(first)
    const expected = await t.table(want)
    const [has, needs] = [mine, expected].map(x => x.columns.join(', '))
    const verdict = has === needs ? compareTables(mine, expected, ordered) : { message: `The columns should be ${needs}, but they are ${has}.` }
    if (verdict.ok) return
    t.show(`What ${file} returns`, mine)
    t.show('What it should return', expected)
    throw new Error(verdict.message)
  },
})
export const check = (name, run, before) => ({ name, run, before })
/** Looks at how something was written. `tip` says what to do about it. */
export const written = (name, look, tip) => ({ name, look, tip })

const each = (files, test) => Object.entries(files).filter(([name]) => name.endsWith('.sql')).every(([, text]) => test(text))
/** What every report is judged on, besides being right. */
export const NEAT = [
  ['Each file says what it’s for', (code, files, raw) => each(raw, text => /^\s*--\s*\S.{8,}/.test(text)), 'Start each file with a comment, like `-- The fast trains, for the morning sheet`. Whoever finds it next year will thank you.'],
  ['It asks for the columns it needs', code => !/select\s+(?:\w+\.)?\*/i.test(code), 'Name the columns instead of `SELECT *`. Then the report stays the same when someone adds a column to the table.'],
  ['It’s easy to read', (code, files) => each(files, text => text.split('\n').every(l => l.trim().length <= 100) && (!/\bfrom\b/i.test(text) || text.trim().split('\n').length > 2)), 'Start a new line for `FROM`, `WHERE`, `GROUP BY` and `ORDER BY`, and keep lines shorter than 100 characters. A query on one long line is hard to check.'],
]
export const RAILWAY = ['stations', 'trains', 'trips', 'passengers', 'tickets']
