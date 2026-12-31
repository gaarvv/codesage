// Takes every project home, as a learner would after each module, and runs its
// own tests with the real tools.
//
//   npm run check:exports                 every course
//   npm run check:exports -- spring       one course (Spring needs Java 21 and Maven)
//   npm run check:exports -- node sql     Node.js, SQL and Postgres need Postgres' own programs
//   npm run check:exports -- mongo        needs a mongod, in PATH or named by MONGOD
//   npm run check:exports -- spring-m8    one module
//   npm run check:exports -- spring-diary the diary of the Spring course, with every answer to every module test
//   npm run check:exports -- design       needs Java 21 and Maven, as every project exists in both languages.
//                                         From module 10 on, Docker starts them. Port 8080 has to be free
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { inLanguage, LANGUAGES } from '../../src/content/language.js'
import { LINES } from '../../src/content/lines.js'
import { loadCourse } from '../../src/content/load.js'
import { diaryProject } from '../../src/export/diary.js'
import { takeHome } from '../../src/export/index.js'
import { diaryOf } from './diary.mjs'
import { homeOf } from './traffic.mjs'
import { run, stopTools, TOOLS } from './tools.mjs'

const only = process.argv.slice(2)
const root = mkdtempSync(join(tmpdir(), 'codesage-exports-'))
const jobs = []
const save = (id, files) => {
  const folder = join(root, id)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true })
    writeFileSync(join(folder, path), text)
  }
  return folder
}
for (const line of LINES) {
  const course = await loadCourse(line.id)
  if (line.diary && (!only.length || only.includes(line.id) || only.includes(`${line.id}-diary`))) jobs.push({ id: `${line.id}-diary`, folder: save(`${line.id}-diary`, diaryProject({ line, course, ...await diaryOf(line, course), site: 'https://codesage.example' })), tools: { test: 'mvn -B -ntp -T 3 --fail-at-end test', count: said => { const all = [...said.matchAll(/^\[INFO\] Tests run: (\d+), Failures: 0, Errors: 0, Skipped: 0$/gm)].map(m => Number(m[1])); return all.length && `${all.reduce((a, b) => a + b, 0)} tests in ${all.length} modules` } } })
  for (const m of line.modules) {
    if (!course.has(m.build.id) || (only.length && !only.includes(line.id) && !only.includes(m.id))) continue
    const drawn = m.build.kind === 'traffic'
    for (const language of line.languages && !drawn ? LANGUAGES.map(l => l.id) : [null]) {
      const build = inLanguage(course.get(m.build.id), language)
      const id = language ? `${m.id}-${language}` : m.id
      const folder = save(id, takeHome({ line, build, files: build.solution, site: 'https://codesage.example', traffic: drawn && homeOf(build, build.solution) }))
      jobs.push({ id, folder, build, tools: TOOLS[drawn ? 'traffic' : build.services ? `services-${language ?? 'java'}` : language ? `design-${language}` : line.id] })
    }
  }
}

/** From the first failed test on, or else the end. */
const excerpt = lines => { const i = lines.findIndex(l => /^not ok/.test(l)); return i < 0 ? lines.slice(-45) : lines.slice(Math.max(0, i - 25), i + 20) }

let bad = 0
await Promise.all(Array.from({ length: 3 }, async () => {
  while (jobs.length) {
    const { id, folder, build, tools } = jobs.shift()
    const { ok, said } = await run(tools.test, folder)
    const count = tools.count(said)
    let live = ''
    if (ok && count && tools.live) try { live = `, ${await tools.live(folder, id, 45000 + Math.floor(Math.random() * 5000), build)}` } catch (e) { live = null; bad++; console.log(`✗ ${id}: ${e.message}`) }
    if (live === null) continue
    if (ok && count) console.log(`✓ ${id}: ${count}${live}`)
    else { bad++; console.log(`✗ ${id}\n${excerpt(said.split('\n').filter(l => !/^\s+at |Picked up/.test(l))).join('\n')}`) }
  }
}))
await stopTools()
if (process.env.KEEP) console.log(`The projects are in ${root}`)
else rmSync(root, { recursive: true, force: true })
process.exit(bad ? 1 : 0)
