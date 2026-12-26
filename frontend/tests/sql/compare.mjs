// Checks the SQL and Postgres courses against a real Postgres server.
//
//   npm run check:sql                (needs Postgres' own programs)
//   npm run check:sql -- sql-m3      only one module, stop, build or task
//
// In the browser, the courses run on PGlite, which is Postgres compiled for the web. Every
// solution must get the same result here: the same rows, and the same checks passed.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { joinCourse } from '../../src/content/course.js'
import { postgres, sql } from '../../src/content/courses/sql/index.js'
import * as engine from '../../src/engine/sqlEngine.js'
import { startPostgres } from '../postgres.mjs'

process.env.TZ = 'UTC'
const only = process.argv.slice(2)
const items = [...joinCourse('sql', sql).values(), ...joinCourse('postgres', postgres).values()]
  .filter(x => !x.questions && (!only.length || only.some(o => x.id === o || x.module === o)))

// ---- Everything in the browser's Postgres first ----
const work = item => (item.checks ? { files: item.solution } : { code: item.solution })
const tidy = r => JSON.stringify(r, (k, v) => (k === 'position' ? undefined : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v), 1)
const inBrowser = new Map()
for (const item of items) inBrowser.set(item.id, tidy(await engine.grade({ level: item, ...work(item) })))
const browser = (await engine.run({ code: 'SHOW server_version', setup: '' })).table.rows[0][0]

// ---- Then the same in a real one ----
const node = fileURLToPath(new URL('../node/', import.meta.url))
if (!existsSync(join(node, 'node_modules/pg'))) spawnSync('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund'], { cwd: node, stdio: 'inherit' })
const pg = (await import(join(node, 'node_modules/pg/lib/index.js'))).default
pg.types.setTypeParser(20, Number)
const server = startPostgres()
let bad = 0
try {
  const client = new pg.Client(server.url('postgres'))
  await client.connect()
  engine.useDatabase({
    async exec(text) {
      const results = [await client.query(text)].flat()
      return results.map(r => ({ fields: (r.fields ?? []).map(f => ({ name: f.name, dataTypeID: f.dataTypeID })), rows: r.rows ?? [], command: r.command, rowCount: r.rowCount }))
    },
  })
  const { rows: [[version]] } = (await engine.run({ code: 'SHOW server_version', setup: '' })).table
  for (const item of items) {
    const real = tidy(await engine.grade({ level: item, ...work(item) }))
    if (real === inBrowser.get(item.id) && JSON.parse(real).ok) continue
    bad++
    const [a, b] = [real, inBrowser.get(item.id)].map(x => x.split('\n'))
    const at = a.findIndex((l, i) => l !== b[i])
    console.log(`✗ ${item.id} ${item.name}\n    real: ${a.slice(Math.max(0, at - 3), at + 4).join(' ').slice(0, 600)}\n    ours: ${b.slice(Math.max(0, at - 3), at + 4).join(' ').slice(0, 600)}`)
  }
  console.log(bad ? `${bad} of ${items.length} differ.` : `All ${items.length} solutions give the same in the browser (Postgres ${browser}) and in real Postgres ${version}.`)
  await client.end()
} finally {
  server.stop()
}
process.exit(bad ? 1 : 0)
