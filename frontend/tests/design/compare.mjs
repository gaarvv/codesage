// Runs the design course's checks a second time, with real Java and real Node.js.
//
//   npm run check:design                   (needs Java 21, Maven and Node.js 22 or later)
//   npm run check:design -- design-m4      only one module
//   npm run check:design -- design-race    only one item
//
// 1. Our own answers must pass every check for real. Where two people come at the same moment,
//    that's two real threads, up to 2,000 times, or real timers in Node.js.
// 2. Other right answers (answers.mjs) must pass as well, with us and for real.
// 3. Where our engine says that two people get in each other's way, they must for real, too.
// 4. The examples print the same.
import { fork, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { joinCourse } from '../../src/content/course.js'
import { design } from '../../src/content/courses/design/index.js'
import { inLanguage } from '../../src/content/language.js'
import * as nodeEngine from '../../src/engine/nodeEngine.js'
import * as springEngine from '../../src/engine/springEngine.js'
import { extras } from '../../src/engine/sources.js'
import { startPostgres } from '../postgres.mjs'
import { startRedis } from '../redis/real.mjs'
import { compile, host, startFresh, write } from '../spring-boot/host.mjs'
import { RIGHT, WRONG } from './answers.mjs'
import { realJava, runMain } from './java.mjs'

const engines = { java: springEngine, js: nodeEngine }
process.setMaxListeners(0)
const nodeTests = fileURLToPath(new URL('../node/', import.meta.url))
const only = process.argv.slice(2)
const isRace = check => String(check.run).includes('together')
/** Our engine also warns of what can go wrong, but hardly ever does. A real try proves nothing there. */
const isWarning = message => /can both be in the same|nothing makes them take turns|keeps the lock while/.test(message)

/** Our answer with these changes. Each must fit somewhere, or else the list is out of date. */
function changed(solution, changes) {
  const files = typeof solution === 'string' ? { '': solution } : { ...solution }
  for (const [find, by] of changes) {
    const fits = Object.keys(files).filter(name => (find instanceof RegExp ? find.test(files[name]) : files[name].includes(find)))
    if (!fits.length) throw new Error(`Nothing to replace: ${find}`)
    for (const name of fits) files[name] = find instanceof RegExp ? files[name].replace(find, () => by) : files[name].replaceAll(find, () => by)
  }
  return typeof solution === 'string' ? files[''] : files
}

// ---- What to check ----
const jobs = [] // { title, item, language, code, checks, race }
const examples = []
for (const plain of joinCourse('design', design).values()) {
  if (plain.services) continue // Several programs. check:services runs those.
  if (plain.questions || !(plain.checks ?? plain.tests) || ['sql', 'traffic', 'interview'].includes(plain.kind) || (only.length && !only.includes(plain.id) && !only.includes(plain.module))) continue
  for (const language of ['java', 'js']) {
    const item = inLanguage(plain, language)
    const checks = (item.checks ?? item.tests).filter(c => !c.look && !c.hereOnly)
    const add = (what, code, more) => jobs.push({ title: `${item.id} ${language}${what && `, ${what}`}`, item, language, code, checks, ...more })
    const mine = list => list.filter(([id, l]) => id === item.id && l === language)
    add('', item.solution)
    if (item.example && !item.exampleIn) examples.push({ item, language })
    for (const [, , what, changes] of mine(RIGHT)) add(what, changed(item.solution, changes), { other: true })
    if (checks.some(isRace)) for (const [what, code, rare] of [['starter', item.starter ?? item.adds], ...mine(WRONG).map(([, , what, changes, rare]) => [what, changed(item.solution, changes), rare])]) add(what, code, { race: true, rare })
  }
}

let bad = 0
let total = 0
const report = (what, ok, detail) => { total++; if (!ok) { bad++; console.log(`✗ ${what}\n    ${detail}`) } }

// ---- What our engine says ----
let warnings = 0
for (const job of [...jobs]) {
  if (!job.other && !job.race) continue // npm test does our own answers
  const answer = typeof job.code === 'string' ? { code: job.code } : { files: job.code }
  const { tests, error } = await engines[job.language].grade({ level: job.item, ...answer })
  const failed = tests?.filter(t => !t.ok) ?? []
  if (job.other) { report(`${job.title}: with us`, !error && !failed.length, error?.message ?? failed.map(f => `${f.name}: ${f.message}`).join('\n    ')); continue }
  const races = failed.filter(f => isRace(job.checks.find(c => c.name === f.name) ?? {}))
  job.checks = job.checks.filter(c => races.some(f => f.name === c.name && !isWarning(f.message)))
  warnings += races.filter(f => isWarning(f.message)).length
  if (job.title.endsWith('starter') ? !job.checks.length || failed.length > races.length : false) jobs.splice(jobs.indexOf(job), 1) // It just isn't written yet.
  else report(`${job.title}: with us`, races.length > 0, 'Our engine didn’t notice.')
}

// ---- Java ----
/** Real sleeping would take too long for thousands of rounds. */
const quick = code => code.replace(/Thread\.sleep\(\d+\)/g, 'Thread.sleep(1)')
const packages = new Map()
const pages = mkdtempSync(join(tmpdir(), 'codesage-pages-'))
/** The web page of a build, in a folder of its own. */
function pageOf(item) {
  if (!item.page) return null
  const folder = join(pages, item.id)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'index.html'), item.page)
  return folder
}
function packageFor(files) {
  const key = files.map(f => f.code).join('\n')
  if (!packages.has(key)) { packages.set(key, `design${packages.size + 1}`); write(packages.get(key), files) }
  return packages.get(key)
}
startFresh()
const javaJobs = jobs.filter(j => j.language === 'java')
for (const job of javaJobs) {
  const own = typeof job.code === 'string' ? { [job.item.file]: job.code } : job.code
  const files = [...Object.entries(own).map(([name, code]) => ({ name, code })), ...(job.item.given ?? []).filter(f => !(f.name in own))]
  job.homes = job.checks.map(check => packageFor([...files, ...extras(job.item, check)].map(f => ({ ...f, code: quick(f.code) }))))
}
// A program without main waits for requests, and that's what npm run check:spring is for. Here it only has to compile.
const javaExamples = examples.filter(e => e.language === 'java' && (/\bstatic void main\(/.test(e.item.example) || !packageFor([{ name: 'App.java', code: e.item.example }])))
for (const e of javaExamples) e.home = packageFor([{ name: 'App.java', code: e.item.example }])
console.log(`Compiling ${packages.size} Java programs…`)
const compiling = compile()

let rounds = 0
let seen = 0
let unseen = 0
const wantsRedis = job => /StringRedisTemplate/.test(JSON.stringify([job.code, job.item.given]))
async function inJava(job, jvm, lane) {
  const pages = pageOf(job.item)
  const redis = wantsRedis(job) ? await (lane.redis ??= startRedis()) : undefined
  for (const [i, check] of job.checks.entries()) {
    const t = await realJava(jvm, job.homes[i], job.race ? { pages, redis, rounds: 20_000, patience: job.rare ? 3_000 : 15_000 } : { pages, redis, rounds: job.other ? 500 : 2_000, patience: 5_000 })
    let problem = null
    const at = performance.now()
    try { await check.run(t) } catch (e) { problem = e.message }
    if (process.env.TIMES) console.log(`${job.title}: ${check.name} | ${t.together.rounds ?? '-'} rounds, ${((performance.now() - at) / 1000).toFixed(1)} s${job.race ? ` | ${problem}` : ''}`)
    rounds += t.together.rounds ?? 0
    if (job.race && problem) seen++
    if (job.rare && !problem) { unseen++; continue }
    report(`${job.title}: ${check.name}`, job.race ? Boolean(problem) : !problem, problem ?? `Our engine calls this a race, but it went well ${t.together.rounds} times.`)
  }
}
async function allJava() {
  const classpath = await compiling
  // Long ones first. Two processes with two threads each fill four cores, and a race needs a core for each thread.
  const queue = [...javaJobs].sort((a, b) => b.checks.filter(isRace).length - a.checks.filter(isRace).length)
  await Promise.all([1, 2].map(async () => {
    const jvm = host(classpath)
    const lane = {}
    await jvm.next()
    while (queue.length) await inJava(queue.shift(), jvm, lane)
    await (await lane.redis)?.end()
    while (javaExamples.length) await compareExample(javaExamples.shift(), e => runMain(jvm, e.home, e.item.example))
    jvm.stop()
  }))
}

// ---- Node.js ----
const postgres = jobs.some(j => j.language === 'js' && j.item.database) ? startPostgres() : null
/** One item in a process of its own, so that nothing is left over. */
const inNode = (message, lane) => new Promise(done => {
  const child = fork(join(nodeTests, 'child.mjs'), [], { silent: true, env: { ...process.env, DATABASE_URL: postgres?.url(`check${lane}`) ?? '' } })
  process.once('exit', () => child.kill())
  const answers = []
  let said = ''
  child.stderr.on('data', d => { said += d })
  child.on('message', m => { if (m.done) child.kill(); else answers.push(m) })
  child.on('exit', () => done({ answers, said }))
  child.send(message)
})
async function allNode() {
  const queue = [...jobs.filter(j => j.language === 'js'), ...examples.filter(e => e.language === 'js')]
  await Promise.all([1, 2].map(async lane => {
    if (postgres) spawnSync('psql', [postgres.url('postgres'), '-c', `CREATE DATABASE check${lane}`])
    while (queue.length) {
      const job = queue.shift()
      if (!job.checks) { await compareExample(job, async e => (await inNode({ id: e.item.id, example: true }, lane)).answers[0]?.printed); continue }
      if (!job.checks.length) continue
      const { answers, said } = await inNode({ id: job.item.id, code: job.code, only: job.checks.map(c => c.name) }, lane)
      for (const r of answers) if (job.rare && r.ok) unseen++; else report(`${job.title}: ${r.name}`, job.race ? !r.ok : r.ok, r.message ?? 'Our engine calls this a race, but it went well.')
      if (job.race) seen += answers.filter(r => !r.ok).length
      if (answers.length !== job.checks.length) report(job.title, false, `Only ${answers.length} of ${job.checks.length} checks came back. ${said.slice(-800)}`)
    }
  }))
}

async function compareExample(e, runReal) {
  if (/Math\.random|new Random\(\)/.test(e.item.example)) return // Prints something else each time.
  const { logs = [], error } = await engines[e.language].run({ code: e.item.example, level: { ...e.item, given: e.item.exampleGiven } })
  const ours = error?.message ?? logs.map(l => l.text).join('\n')
  const real = (await runReal(e))?.trimEnd()
  report(`${e.item.id} ${e.language}, example`, ours === real, `real: ${real}\n    ours: ${ours}`)
}

if (!existsSync(join(nodeTests, 'node_modules/express'))) spawnSync('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund'], { cwd: nodeTests, stdio: 'inherit' })
// One after the other, as Java's threads need the cores for themselves.
await allNode()
await allJava()
postgres?.stop()
rmSync(join(nodeTests, 'run'), { recursive: true, force: true })
rmSync(pages, { recursive: true, force: true })
console.log(`${seen} races seen for real, and ${warnings} warnings that only our engine gives.${unseen ? ` ${unseen} too rare to happen this time.` : ''} Two Java threads met ${rounds.toLocaleString('en')} times.`)
console.log(bad ? `${bad} of ${total} checks differ.` : `All ${total} checks agree with real Java and Node.js.`)
process.exit(bad ? 1 : 0)
