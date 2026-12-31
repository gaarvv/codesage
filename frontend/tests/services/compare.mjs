// Runs everything with several services a second time: with real programs that talk over
// a real network, a real Kafka and real databases.
//
//   KAFKA_HOME=/path/to/kafka npm run check:services                  (needs Java 21, Maven, Node.js 22, Postgres and Redis too)
//   KAFKA_HOME=/path/to/kafka npm run check:services -- design-m10    only one module, one item, or "example"
//
// LESSONS=/absolute/file.js takes the lessons of a file that isn't in the course yet, or its build, or the tasks of its test.
// ONLY=java or ONLY=js runs one of the languages, and TIMES=1 says how long each check took.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { joinCourse } from '../../src/content/course.js'
import { design } from '../../src/content/courses/design/index.js'
import { spring } from '../../src/content/courses/spring/index.js'
import { inLanguage } from '../../src/content/language.js'
import { extras } from '../../src/engine/sources.js'
import { castOf, folder as filesOf } from '../../src/engine/world/make.js'
import { startPostgres } from '../postgres.mjs'
import { createClient, startRedis } from '../redis/real.mjs'
import { compile, host, startFresh, write } from '../spring-boot/host.mjs'
import { clientChecks } from './clients.mjs'
import { listenerChecks } from './listeners.mjs'
import { CHECKS, java, js, level, services } from './example.js'
import { startKafka } from './kafka.mjs'
import { realWorld, Skip } from './real.mjs'

process.setMaxListeners(0)
process.on('unhandledRejection', () => {}) // Whoever asks a service that is pulled out hears about it.
const here = fileURLToPath(new URL('.', import.meta.url))
if (!existsSync(join(here, 'node_modules/kafkajs'))) spawnSync('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund'], { cwd: here, stdio: 'inherit' })
const require = createRequire(join(here, 'package.json'))
const only = process.argv.slice(2)
const languages = process.env.ONLY ? [process.env.ONLY] : ['js', 'java']

// ---- What to check ----
const jobs = { java: [], js: [] }
function add(id, item, language, code) {
  const mine = typeof code === 'string' ? { [item.file]: code } : code
  const all = { ...Object.fromEntries((item.given ?? []).map(f => [f.name, f.code])), ...mine }
  for (const check of (item.checks ?? item.tests).filter(c => !c.look && !c.hereOnly && !c.suite)) {
    const files = { ...all, ...Object.fromEntries(extras(item, check).map(f => [f.name, f.code])) }
    jobs[language].push({ title: `${id} ${language}: ${check.name}`, item, check, files, ...castOf(item, Object.keys(files)) })
  }
}
if (!only.length || only.includes('example')) for (const [language, files] of Object.entries({ java, js })) add('example', level(language === 'java' ? 'spring' : 'node', CHECKS), language, files)
if (!only.length || only.includes('clients')) for (const item of clientChecks(process.env.ONE)) add('clients', item, 'java', {})
if (!only.length || only.includes('listeners')) for (const item of listenerChecks(process.env.ONE)) add('listeners', item, 'java', {})
for (const plain of joinCourse('design', design).values()) {
  if (!plain.services || (only.length && !only.includes(plain.id) && !only.includes(plain.module))) continue
  for (const language of ['java', 'js']) { const item = inLanguage(plain, language); add(item.id, item, language, item.solution) }
}
const notYet = process.env.LESSONS ? (await import(process.env.LESSONS)).default : {}
for (const [id, item] of Object.entries(notYet.lessons ?? (notYet.tasks ? Object.fromEntries(notYet.tasks.map((task, i) => [`t${i + 1}`, task])) : { build: notYet }))) if (item.services && (!only.length || only.includes(id))) add(id, item, 'java', typeof item.solution === 'string' ? item.solution : { ...item.solution })
for (const item of joinCourse('spring', spring).values()) if (item.services && (!only.length || only.includes(item.id) || only.includes(item.module))) add(item.id, item, 'java', item.solution)

let bad = 0
let total = 0
const skipped = []
const shaky = []
/** Runs a check once, and gives back what went wrong. */
async function once(job, options) {
  let world
  let problem = null
  try {
    world = await realWorld({ level: job.item, names: job.names, peers: job.peers, settings: job.check.settings, files: job.files, ...options })
    await job.check.run(world.t)
  } catch (e) { if (e instanceof Skip) { skipped.push(`${job.title} (${e.message})`); total-- } else problem = `${e.message}\n    ${(world?.said ?? []).slice(-6).join('    ').trimEnd()}` }
  await world?.close()
  return problem
}
/**
 * With real clocks and a real network, a timer can hit an order that somebody is working on, or Kafka is still
 * choosing a leader. So whoever fails gets a second try, with everything fresh. It's in the report all the same.
 */
async function check(job, options) {
  const began = performance.now()
  let problem = await once(job, options)
  if (problem && !/^Ours: |\n +real: /.test(problem)) {
    const first = problem
    await Promise.all([options.kafka.fresh(), options.redis.fresh()])
    for (const name of job.names) await options.empty?.(name)
    problem = await once(job, { ...options, folder: `${options.folder}-again` })
    if (!problem) shaky.push(`${job.title}: ${first.split('\n')[0]}`)
  }
  total++
  if (problem) { bad++; console.log(`✗ ${job.title}\n    ${problem}`) }
  if (process.env.TIMES) console.log(`${((performance.now() - began) / 1000).toFixed(1)} s  ${job.title}`)
}

const postgres = languages.includes('js') && jobs.js.length ? startPostgres() : null
const temporary = mkdtempSync(join(tmpdir(), 'codesage-services-'))

async function allJs() {
  if (!jobs.js.length) return
  const [kafka, redis] = await Promise.all([startKafka(require), startRedis()])
  const own = redis.tools(() => createClient({ url: redis.url, disableOfflineQueue: true }).on('error', () => {}).connect())
  const { Client } = require('pg')
  const admin = new Client(postgres.url('postgres'))
  await admin.connect()
  const empty = async name => { await admin.query(`DROP DATABASE IF EXISTS "js_${name}" WITH (FORCE)`); await admin.query(`CREATE DATABASE "js_${name}"`) }
  for (const job of jobs.js) {
    await Promise.all([kafka.fresh(), redis.fresh()])
    for (const name of job.names) await empty(name)
    await check(job, { kind: 'js', kafka, postgres, empty, redis: { ...redis, own }, folder: join(here, 'run', String(process.pid), 'app'), lane: 'js' })
  }
  await admin.end()
  await kafka.stop()
  redis.end()
}

async function allJava() {
  if (!jobs.java.length) return
  startFresh()
  const packages = new Map()
  for (const job of jobs.java) job.homes = Object.fromEntries(job.names.map(name => {
    const files = Object.entries(filesOf(name, job.files)).map(([file, code]) => ({ name: file, code }))
    const text = JSON.stringify(files)
    if (!packages.has(text)) { packages.set(text, { name: `${name.replaceAll('-', '')}${packages.size + 1}`, settings: files.filter(f => f.name.endsWith('.properties')).flatMap(f => f.code.split('\n').filter(l => /^[\w.]/.test(l))) }); packages.get(text).settings = packages.get(text).settings.map(l => l.replace(/=(PACKAGE|com\.example\.\w+)\./, `=${packages.get(text).name}.`)); write(packages.get(text).name, files) }
    return [name, packages.get(text)]
  }))
  console.log(`Compiling ${packages.size} Java services…`)
  const [classpath, kafka, redis] = await Promise.all([compile(), startKafka(require), startRedis()])
  /** A Java process for one service. It can be killed, and come back. */
  const process_ = async () => { let jvm = host(classpath); await jvm.next(); return { start: (...a) => jvm.start(...a), kill: () => jvm.kill(), async renew() { jvm = host(classpath); await jvm.next() } } }
  const processes = await Promise.all(Array.from({ length: Math.max(...jobs.java.map(j => j.names.length)) }, process_))
  const own = redis.tools(() => { throw new Error('Not here yet') })
  let count = 0
  for (const job of jobs.java) {
    await Promise.all([kafka.fresh(), redis.fresh()])
    const jvms = Object.fromEntries(job.names.map((name, i) => [name, { ...processes[i], start: (home, ...more) => processes[i].start(home, ...(packages.size && more.length ? [...more, ...job.homes[name].settings.map(l => `--${l}`)] : more)) }]))
    await check(job, { kind: 'java', kafka, redis: { ...redis, own }, jvms, homes: Object.fromEntries(Object.entries(job.homes).map(([n, p]) => [n, p.name])), folder: join(temporary, String(count++)) })
  }
  processes.forEach(p => p.kill())
  await kafka.stop()
  redis.end()
}

await Promise.all([languages.includes('js') && allJs(), languages.includes('java') && allJava()])
postgres?.stop()
rmSync(temporary, { recursive: true, force: true })
rmSync(join(here, 'run', String(process.pid)), { recursive: true, force: true })
if (skipped.length) console.log(`Not for real: ${skipped.length}, as they need a clock that jumps, or a look inside.${process.env.TIMES ? `\n  ${skipped.join('\n  ')}` : ''}`)
if (shaky.length) console.log(`Only right at the second try: ${shaky.length}\n  ${shaky.join('\n  ')}`)
console.log(bad ? `${bad} of ${total} checks differ.` : `All ${total} checks go the same way with real services.`)
process.exit(bad ? 1 : 0)
