// What the modules of the Postgres course share. The project is the database of a ticket office.
import { check } from '../sql/parts.js'
import { tidy } from '../../checks.js'

export const SCHEMA = 'db/1-tables.sql'
export const DEMO = 'demo.sql'

/** Two trips and three customers, for the checks. The first trip has 3 seats. */
export const PEOPLE = "INSERT INTO customers (name, email) VALUES ('Amara Osei', 'amara@post.example'), ('Ben Whitlock', 'ben@post.example'), ('Chiara Romano', 'chiara@post.example'), ('Dev Malhotra', 'dev@post.example');"
export const TRIPS = "INSERT INTO trips (origin, destination, departs_at, seats, seats_left, price) VALUES ('Harbour Gate', 'Northam Central', now() + interval '1 day', 3, 3, 84), ('Harbour Gate', 'Lakeside', now() + interval '2 days', 40, 40, 26.5), ('Northam Central', 'Westry Park', now() + interval '3 days', 60, 60, 33);"
export const FILLED = `${PEOPLE} ${TRIPS}`

/** Postgres has to refuse `sql`, after the good version of it was accepted. */
export const refuses = (name, sql, message, { before = FILLED, good } = {}) => check(name, async t => {
  await t.sql(before)
  if (good) await t.sql(good)
  await t.refuses(sql, message)
})
/** Postgres has to refuse `sql` with this in its message. */
export const complains = async (t, sql, words, message) => {
  const e = await t.refuses(sql, message)
  if (!e.message.toLowerCase().includes(words.toLowerCase())) throw new Error(`It was refused, but the message should say “${words}”. It said: ${e.message}`)
}
export const demoRuns = check('demo.sql runs without an error', async t => { await t.file(DEMO) })

const sqlFiles = files => Object.entries(files).filter(([name]) => name.endsWith('.sql'))
/** What every file of the project is judged on, besides doing its job. */
export const CLEAN = (...more) => tidy(
  ['Each file says what it’s for', (code, files, raw) => sqlFiles(raw).every(([, text]) => /^\s*--\s*\S.{8,}/.test(text)), 'Start each file with a comment, like `-- The trips we sell, and the people who buy them`.'],
  ['It’s easy to read', (code, files) => sqlFiles(files).every(([, text]) => text.split('\n').every(l => l.trim().length <= 110)), 'Keep every line shorter than 110 characters. One column or one step on each line is easiest to read.'],
  ['Names are plain and small', code => !/"[A-Za-z_]+"/.test(code), 'Use names like `departs_at`. If you write `"departsAt"` in double quotes, everyone has to write the quotes forever.'],
  ...more,
)
