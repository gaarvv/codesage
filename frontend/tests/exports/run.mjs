// Takes every project home, as a learner would after each module, and runs its
// own tests with the real tools.
//
//   npm run check:exports                 every course
//   npm run check:exports -- spring       one course (Spring needs Java 21 and Maven)
//   npm run check:exports -- spring-m8    one module
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { LINES } from '../../src/content/lines.js'
import { loadCourse } from '../../src/content/load.js'
import { takeHome } from '../../src/export/index.js'
import { TOOLS } from './tools.mjs'

const only = process.argv.slice(2)
const root = mkdtempSync(join(tmpdir(), 'codesage-exports-'))
const jobs = []
for (const line of LINES) {
  const course = await loadCourse(line.id)
  for (const m of line.modules) {
    const build = course.get(m.build.id)
    if (!build || (only.length && !only.includes(line.id) && !only.includes(m.id))) continue
    const folder = join(root, m.id)
    for (const [path, text] of Object.entries(takeHome({ line, build, files: build.solution, site: 'https://codesage.example' }))) {
      mkdirSync(dirname(join(folder, path)), { recursive: true })
      writeFileSync(join(folder, path), text)
    }
    jobs.push({ id: m.id, folder, tools: TOOLS[line.id] })
  }
}

const run = (command, folder) => new Promise(done => {
  const child = spawn('sh', ['-c', command], { cwd: folder, env: { ...process.env, CI: '1' } })
  let said = ''
  child.stdout.on('data', d => { said += d })
  child.stderr.on('data', d => { said += d })
  child.on('close', code => done({ ok: code === 0, said }))
})

let bad = 0
await Promise.all(Array.from({ length: 3 }, async () => {
  while (jobs.length) {
    const { id, folder, tools } = jobs.shift()
    const { ok, said } = await run(tools.test, folder)
    const count = tools.count(said)
    if (ok && count) console.log(`✓ ${id}: ${count}`)
    else { bad++; console.log(`✗ ${id}\n${said.split('\n').filter(l => !/^\s+at |Picked up/.test(l)).slice(-45).join('\n')}`) }
  }
}))
if (process.env.KEEP) console.log(`The projects are in ${root}`)
else rmSync(root, { recursive: true, force: true })
process.exit(bad ? 1 : 0)
