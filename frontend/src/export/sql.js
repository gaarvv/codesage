// Turns the learner's SQL files into a project with its own tests. They run in
// PGlite, which is Postgres inside of Node.js, so nobody has to install a database.
import { railwayFile } from '../content/railway.js'
import { COMPOSE, LOCAL } from './postgres.js'
import { code, readme } from './readme.js'

const VERSIONS = { '@electric-sql/pglite': '^0.6.4', pg: '^8.23.1' }

const database = (about, load) => `// ${about}
import { ${load.includes('readdirSync') ? 'readdirSync, ' : ''}readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')

let db

/** Throws away what was there before, and starts again. */
export async function open() {
  db ??= await PGlite.create()
  await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
${load}
  return db
}

/** Node.js only ends once the database is closed. */
export const close = () => db?.close()

// Dates stay as Postgres writes them.
const AS_TEXT = { 1082: text => text, 1114: text => text, 1184: text => text }

/** Runs a file, and gives back what its last query returned. */
export async function run(db, file) {
  const results = await db.exec(read(file), { rowMode: 'array', parsers: AS_TEXT })
  const last = results.filter(r => r.fields.length > 0).at(-1)
  return last ? { columns: last.fields.map(f => f.name), rows: last.rows } : { columns: [], rows: [] }
}

export function print({ columns, rows }) {
  const text = v => (v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
  const lines = [columns, ...rows.map(row => row.map(text))]
  const widths = columns.map((_, i) => Math.max(...lines.map(line => line[i].length)))
  const show = line => line.map((v, i) => v.padEnd(widths[i])).join('  ').trimEnd()
  console.log([show(lines[0]), widths.map(w => '-'.repeat(w)).join('  '), ...lines.slice(1).map(show)].join('\\n'))
}
`

const manifest = (project, scripts, packages) => `${JSON.stringify({
  name: project.repo, version: '1.0.0', private: true, description: project.about, type: 'module',
  engines: { node: '>=22.9' }, scripts: { ...scripts, test: 'node --test' },
  dependencies: Object.fromEntries(packages.map(p => [p, VERSIONS[p]])),
}, null, 2)}\n`

/** What each file is for. Its first comment says so. */
const contents = files => ['## What’s inside', `| File | What it’s for |\n| --- | --- |\n${Object.entries(files).filter(([name]) => name.endsWith('.sql')).sort().map(([name, text]) => `| [\`${name}\`](${name}) | ${(/^\s*--\s*(.+)/.exec(text)?.[1] ?? '').replaceAll('|', '\\|')} |`).join('\n')}`]
const starting = (files, folder) => Object.keys(files).filter(name => name.startsWith(folder)).sort()

// ---- SQL: reports about the railway ----
const REPORT = `// Runs reports against a fresh copy of the railway, and prints what they return.
//   npm run report                         all of them
//   npm run report -- reports/file.sql     just one
import { readdirSync } from 'node:fs'
import { close, open, print, run } from './database.js'

const asked = process.argv.slice(2)
const files = asked.length ? asked : readdirSync(new URL('reports', import.meta.url)).filter(f => f.endsWith('.sql')).sort().map(f => \`reports/\${f}\`)
for (const file of files) {
  console.log(\`\\n\${file}\`)
  print(await run(await open(), file))
}
await close()
`
const reportTests = changes => `import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test, { after } from 'node:test'
import { close, open, run } from './database.js'

after(close)

const count = async db => (await db.query('SELECT (SELECT count(*) FROM tickets) AS tickets, (SELECT sum(price) FROM tickets) AS money, (SELECT count(*) FROM passengers) AS passengers')).rows[0]

for (const file of readdirSync(new URL('reports', import.meta.url)).filter(f => f.endsWith('.sql'))) {
  test(\`\${file} has an answer, and changes nothing\`, async () => {
    const db = await open()
    const before = await count(db)
    const { columns, rows } = await run(db, \`reports/\${file}\`)
    assert.ok(rows.length > 0)
    assert.equal(new Set(columns).size, columns.length, 'two columns have the same name')
    assert.deepEqual(await count(db), before)
  })
}
${changes ? `
test('the clean-up does no more when it runs again', async () => {
  const db = await open()
  await run(db, 'changes/clean-up.sql')
  const once = await count(db)
  await run(db, 'changes/clean-up.sql')
  assert.deepEqual(await count(db), once)
})
` : ''}`

export function sqlProject({ files, project, stage, site }) {
  const reports = starting(files, 'reports/')
  const one = reports[0] ?? 'reports/file.sql'
  return {
    'README.md': readme({
      project, stage, site,
      run: [
        'You need Node.js 22.9 or later, and no database: the reports run in a small Postgres inside of Node.js.',
        code('npm install\nnpm run report'), 'To run just one of them:', code(`npm run report -- ${one}`),
        'If you have Postgres on your computer, you can use that instead:', code(`createdb railway\npsql -d railway -f railway.sql\npsql -d railway -f ${one}`),
      ],
      test: 'npm test', more: contents({ 'railway.sql': railwayFile(), ...files }),
    }),
    '.gitignore': 'node_modules/\n',
    'package.json': manifest(project, { report: 'node report.js' }, ['@electric-sql/pglite']),
    'railway.sql': railwayFile(),
    'database.js': database('Opens a fresh copy of the railway, in memory.', "  await db.exec(read('railway.sql'))"),
    'report.js': REPORT,
    'project.test.js': reportTests('changes/clean-up.sql' in files),
    ...files,
  }
}

// ---- Postgres: the database of a ticket office ----
const DEMO = `// Builds the database in memory, and runs demo.sql on it.
import { close, open, print, run } from './database.js'

print(await run(await open(), 'demo.sql'))
await close()
`
const MIGRATE = `// Brings your database up to date. It runs every file in db/ that hasn't run yet: npm run migrate
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
try {
  await client.connect()
  // It's all one transaction. If a file fails, the database stays as it was.
  await client.query('BEGIN')
  // If two people do this at the same moment, the second one waits.
  await client.query('SELECT pg_advisory_xact_lock(7305)')
  await client.query('CREATE TABLE IF NOT EXISTS migrations (file text PRIMARY KEY, ran_at timestamptz NOT NULL DEFAULT now())')
  const { rows } = await client.query('SELECT file FROM migrations')
  const done = new Set(rows.map(r => r.file))
  const fresh = readdirSync(new URL('db', import.meta.url)).filter(f => f.endsWith('.sql') && !done.has(f)).sort()
  for (const file of fresh) {
    try {
      await client.query(readFileSync(new URL(\`db/\${file}\`, import.meta.url), 'utf8'))
    } catch (err) {
      throw new Error(\`\${file}: \${err.message}\`)
    }
    await client.query('INSERT INTO migrations (file) VALUES ($1)', [file])
    console.log(\`\${file} is done.\`)
  }
  await client.query('COMMIT')
  console.log(fresh.length ? 'The database is up to date.' : 'There was nothing to do.')
} catch (err) {
  console.error('That did not work:', err.message || err.code)
  process.exitCode = 1
} finally {
  await client.end()
}
`
/** Tests that come with each module. */
const TESTS = [
  `test('a trip goes somewhere else, and has seats', async () => {
  const db = await office()
  await assert.rejects(db.exec(TRIP("'Lakeside', 'Lakeside'", 5)))
  await assert.rejects(db.exec(TRIP("'Lakeside', 'Mill Lane'", 0)))
})

test('an email belongs to one customer', async () => {
  const db = await office()
  await assert.rejects(db.exec("INSERT INTO customers (name, email) VALUES ('Ada', 'ADA@post.example')"))
})`,
  `test('the last seat is sold once', async () => {
  const db = await office()
  await db.exec('SELECT book_seat(1, 1); SELECT book_seat(1, 2)')
  await assert.rejects(db.exec('SELECT book_seat(1, 3)'), /sold out/i)
  assert.deepEqual(await rows(db, 'SELECT seats_left FROM trips WHERE id = 1'), [{ seats_left: 0 }])
})

test('cancelling gives the seat back, once', async () => {
  const db = await office()
  await db.exec('SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT cancel_booking(1)')
  await assert.rejects(db.exec('SELECT cancel_booking(1)'))
  assert.deepEqual(await rows(db, 'SELECT seats_left FROM trips WHERE id = 1'), [{ seats_left: 1 }])
})`,
  `test('the reports leave out what was cancelled', async () => {
  const db = await office()
  await db.exec('SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT cancel_booking(1)')
  assert.deepEqual(await rows(db, 'SELECT bookings::int AS bookings, revenue::int AS revenue FROM daily_sales'), [{ bookings: 1, revenue: 20 }])
  assert.equal((await rows(db, 'SELECT * FROM route_ranking')).length, 2)
})`,
  `test('the search knows words and features', async () => {
  const db = await office()
  await db.exec("UPDATE trips SET features = '{wifi,bikes}', notes = 'Stops for swimming.' WHERE id = 2")
  assert.deepEqual(await rows(db, "SELECT id FROM search_trips('swim', '{}')"), [{ id: 2 }])
  assert.deepEqual(await rows(db, "SELECT id FROM search_trips('', '{wifi}')"), [{ id: 2 }])
  assert.deepEqual(await rows(db, "SELECT id FROM search_trips('swim', '{cafe}')"), [])
})`,
  `test('nobody books the same trip twice', async () => {
  const db = await office()
  await db.exec('SELECT book_seat(1, 1)')
  await assert.rejects(db.exec('SELECT book_seat(1, 1)'))
  assert.deepEqual(await rows(db, 'SELECT seats_left FROM trips WHERE id = 1'), [{ seats_left: 1 }])
})

test('a new price is written down', async () => {
  const db = await office()
  await db.exec('UPDATE trips SET price = 25 WHERE id = 1; UPDATE trips SET seats_left = 1 WHERE id = 1')
  assert.deepEqual(await rows(db, 'SELECT trip_id, old_price::int AS was, new_price::int AS is_now FROM price_changes'), [{ trip_id: 1, was: 20, is_now: 25 }])
})`,
]
const officeTests = stages => `import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { close, open, run } from './database.js'

after(close)

const TRIP = (route, seats) => \`INSERT INTO trips (origin, destination, departs_at, seats, seats_left, price) VALUES (\${route}, now() + interval '1 day', \${seats}, \${seats}, 20);\`

/** A new database with two trips and three customers. The first trip has two seats. */
async function office() {
  const db = await open()
  await db.exec(TRIP("'Harbour Gate', 'Lakeside'", 2) + TRIP("'Harbour Gate', 'Mill Lane'", 40))
  await db.exec("INSERT INTO customers (name, email) VALUES ('Ada', 'ada@post.example'), ('Bo', 'bo@post.example'), ('Cy', 'cy@post.example')")
  return db
}
const rows = async (db, sql) => (await db.query(sql)).rows

${TESTS.slice(0, stages).join('\n\n')}

test('demo.sql runs', async () => {
  assert.ok((await run(await open(), 'demo.sql')).rows.length > 0)
})
`

export function postgresProject({ files, build, project, stage, site }) {
  return {
    'README.md': readme({
      project, stage, site,
      run: [
        'You need Node.js 22.9 or later. To try it without a database, run the demo. It uses a small Postgres inside of Node.js:',
        code('npm install\nnpm run demo'),
        'For the real thing, you need Postgres. If you have Docker, `docker compose up -d` starts one. Put its address in `.env`, and create the tables:',
        code('cp .env.example .env\nnpm run migrate'),
        '`npm run migrate` remembers which files in `db/` it has run, and only runs the new ones. So never change a file that has run. Add another one.',
      ],
      test: 'npm test', more: contents(files),
    }),
    '.gitignore': 'node_modules/\n.env\n',
    '.env.example': `DATABASE_URL=${LOCAL}\n`,
    'package.json': manifest(project, { demo: 'node demo.js', migrate: 'node --env-file-if-exists=.env migrate.js' }, ['@electric-sql/pglite', 'pg']),
    'compose.yaml': COMPOSE,
    'database.js': database('Builds the whole database in memory, for the demo and the tests.', "  for (const file of readdirSync(new URL('db', import.meta.url)).filter(f => f.endsWith('.sql')).sort()) await db.exec(read(`db/${file}`))"),
    'demo.js': DEMO,
    'migrate.js': MIGRATE,
    'office.test.js': officeTests(build.number),
    ...files,
  }
}
