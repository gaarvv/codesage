// Checks the browser's stand-in for Node.js against the real thing.
//
//   npm run check:node                   (needs Node.js 22 or later, and Postgres' own programs)
//   npm run check:node -- node-m3        only one module
//   npm run check:node -- probes         only the programs in probes.mjs
//
// 1. The checks of every stop, build and test task must pass with real Node, Express and Postgres.
// 2. For the programs in probes.mjs, both must print and answer the same.
import { fork, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { joinCourse } from '../../src/content/course.js'
import { node } from '../../src/content/courses/node/index.js'
import * as engine from '../../src/engine/nodeEngine.js'
import { PROBES, probe } from './probes.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const only = process.argv.slice(2)
const wanted = x => !only.length || only.some(o => x.id === o || x.module === o)

if (!existsSync(join(here, 'node_modules/express'))) spawnSync('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund'], { cwd: here, stdio: 'inherit' })

// ---- A Postgres of our own, in a temporary folder ----
function startPostgres() {
  const versions = existsSync('/usr/lib/postgresql') ? readdirSync('/usr/lib/postgresql').sort((a, b) => b - a) : []
  const bin = versions.length ? `/usr/lib/postgresql/${versions[0]}/bin/` : ''
  const data = mkdtempSync(join(tmpdir(), 'codesage-pg-'))
  const port = 5500 + Math.floor(Math.random() * 400)
  // Postgres refuses to run as root, so then it runs as the user that came with it.
  const root = process.getuid?.() === 0
  const as = (...command) => { const r = root ? spawnSync('su', ['postgres', '-s', '/bin/sh', '-c', command.map(c => `'${c}'`).join(' ')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) : spawnSync(command[0], command.slice(1), { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${command.join(' ')}\n${r.stdout}${r.stderr}`) }
  if (root) spawnSync('chown', ['postgres', data])
  as(`${bin}initdb`, '-D', `${data}/db`, '-U', 'postgres', '-A', 'trust', '--no-sync')
  as(`${bin}pg_ctl`, '-D', `${data}/db`, '-o', `-p ${port} -k ${data} -c fsync=off`, '-l', `${data}/log`, '-w', 'start')
  return { url: name => `postgres://postgres@127.0.0.1:${port}/${name}`, stop() { as(`${bin}pg_ctl`, '-D', `${data}/db`, '-m', 'immediate', 'stop'); rmSync(data, { recursive: true, force: true }) } }
}

// ---- What to check ----
const programs = []
for (const item of joinCourse('node', node).values()) {
  if (!wanted(item) || item.questions) continue
  programs.push({ id: item.id, checks: (item.checks ?? item.tests).filter(c => !c.look && !c.hereOnly).length, database: item.database !== undefined })
}
if (!only.length || only.includes('probes')) PROBES.forEach((p, i) => programs.push({ id: p.name, probe: i, checks: 1, database: p.database !== undefined }))

const work = join(here, 'run')
rmSync(work, { recursive: true, force: true })
mkdirSync(work, { recursive: true })
const postgres = programs.some(p => p.database) ? startPostgres() : null
let bad = 0
let total = 0
const report = (what, ok, detail) => { total++; if (!ok) { bad++; console.log(`✗ ${what}\n    ${detail}`) } }
try {
  const queue = [...programs]
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism(), queue.length) }, async (_, n) => {
    if (postgres) { const pg = (await import(join(here, 'node_modules/pg/lib/index.js'))).default; const c = new pg.Client(postgres.url('postgres')); await c.connect(); await c.query(`CREATE DATABASE check${n}`); await c.end() }
    while (queue.length) {
      const p = queue.shift()
      // Each program gets a process of its own, so that nothing is left over.
      const child = fork(join(here, 'child.mjs'), [], { env: { ...process.env, DATABASE_URL: postgres?.url(`check${n}`) ?? '' }, silent: true })
      let said = ''
      child.stderr.on('data', d => { said += d })
      const results = await new Promise(done => { const list = []; child.on('message', m => (m.done ? (child.kill(), done(list)) : list.push(m))); child.on('exit', () => done(list)); child.send(p) })
      if (p.probe !== undefined) {
        const { code, requests, database, files } = PROBES[p.probe]
        const mine = await probeHere({ code, requests, database, files })
        const [real] = results
        report(p.id, JSON.stringify(mine) === JSON.stringify(real?.result), `real: ${JSON.stringify(real?.result) ?? said.slice(-500)}\n    ours: ${JSON.stringify(mine)}`)
        continue
      }
      for (const r of results) report(`${p.id}: ${r.name}`, r.ok, r.message)
      if (results.length !== p.checks) report(p.id, false, `only ${results.length} of ${p.checks} checks came back. ${said.slice(-800)}`)
    }
  }))
} finally { postgres?.stop(); rmSync(work, { recursive: true, force: true }) }
console.log(bad ? `${bad} of ${total} checks differ.` : `All ${total} checks agree with real Node.js.`)
process.exit(bad ? 1 : 0)

/** Runs a probe with the stand-in: what it prints, and what it answers. */
async function probeHere({ code, requests = [], database, files = {} }) {
  const level = { file: 'app.js', given: Object.entries(files).map(([name, c]) => ({ name, code: c })), database, tests: [{ name: 'probe', run: async t => { level.seen = await probe(t, requests) } }] }
  if (database !== undefined) await engine.ready({ level })
  const result = await engine.grade({ level, code })
  return level.seen ?? { error: result.error?.message ?? result.tests?.[0].message }
}
