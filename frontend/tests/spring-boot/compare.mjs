// Checks the browser's stand-in for Spring Boot against the real thing.
//
//   npm run check:spring                    (needs Java 21 and Maven)
//   npm run check:spring -- spring-m3       only one module
//   npm run check:spring -- probes          only the programs in probes.mjs
//   npm run check:spring -- java            only the ones in java-probes.mjs
//
// 1. The checks of every lesson, build and test task must pass on a real Spring Boot app.
// 2. For the programs in probes.mjs and java-probes.mjs, both must give the same status and body.
// 3. What Java's compiler refuses (REFUSED in java-probes.mjs), ours must refuse too.
//
// What real Java answered goes into java-answers.json, so that npm test can check against it without Java.
import { execFile, spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { joinCourse } from '../../src/content/course.js'
import { spring } from '../../src/content/courses/spring/index.js'
import { assert } from '../../src/engine/node/project.js'
import { readSettings, startApp } from '../../src/engine/spring/app.js'
import { IMPORTS, MORE_IMPORTS } from '../../src/engine/spring/names.js'
import { planted } from '../../src/engine/sources.js'
import { JAVA, REFUSED } from './java-probes.mjs'
import { PROBES } from './probes.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const generated = `${here}target/generated`
const only = process.argv.slice(2)
const wanted = x => !only.length || only.some(o => x.id === o || x.module === o)
const inPackage = id => id.replace(/[^a-z0-9]/gi, '').toLowerCase()

const programs = []
for (const item of joinCourse('spring', spring).values()) {
  if (!wanted(item) || item.questions) continue
  const files = item.checks ? Object.entries(item.solution).map(([name, code]) => ({ name, code })) : [{ name: item.file ?? 'App.java', code: item.solution }]
  const all = [...files, ...(item.given ?? [])]
  programs.push({ name: inPackage(item.id), title: item.id, checks: (item.checks ?? item.tests).filter(c => !c.look && !c.hereOnly), files: all })
  if (item.example && !item.exampleOnly) programs.push({ name: `${inPackage(item.id)}ex`, title: `${item.id} example`, files: [{ name: 'App.java', code: item.example }, ...(item.exampleGiven ?? [])], requests: [] })
}
const addProbes = (word, list) => { if (!only.length || only.includes(word)) list.forEach((p, i) => programs.push({ name: `${word}${i + 1}`, title: p.name, files: [{ name: 'App.java', code: p.code }], requests: p.requests, fails: p.fails, settings: p.settings })) }
addProbes('probes', PROBES)
addProbes('java', JAVA)

const isJava = f => !f.name.endsWith('.properties')
const write = (name, files, folder = generated) => {
  const code = files.filter(isJava).map(f => f.code).join('\n')
  const imports = [...IMPORTS, ...MORE_IMPORTS.filter(([test]) => test.test(code)).flatMap(([, list]) => list)]
  mkdirSync(`${folder}/${name}`, { recursive: true })
  // One file holds them all, so only App may be public.
  writeFileSync(`${folder}/${name}/App.java`, `package ${name};\n${imports.map(i => `import ${i};`).join('\n')}\n@org.springframework.boot.autoconfigure.SpringBootApplication\npublic class App {}\n${code.replace(/^import .*;$/gm, '').replace(/^public (?=(?:final |abstract )?(?:class|interface|record|enum) )/gm, '')}`)
}
rmSync(generated, { recursive: true, force: true })
rmSync(`${here}target/classes`, { recursive: true, force: true })
for (const p of programs) {
  write(p.name, p.files)
  p.checks?.forEach((c, i) => { if (c.suite) write(`${p.name}s${i}`, planted(c.swap, p.files)) })
}
console.log(`Compiling ${programs.length} programs with Spring Boot…`)
const build = spawnSync('mvn', ['-q', '-B', 'compile', 'dependency:build-classpath', '-Dmdep.outputFile=target/classpath'], { cwd: here, encoding: 'utf8' })
if (build.status !== 0) { console.log(build.stdout.replaceAll(generated, '').slice(0, 6000), build.stderr.slice(0, 2000)); process.exit(1) }
const classpath = `${here}target/classes:${readFileSync(`${here}target/classpath`, 'utf8').trim()}`

function host() {
  const java = spawn('java', ['-XX:TieredStopAtLevel=1', '-cp', classpath, 'host.Host'], { stdio: ['pipe', 'pipe', 'ignore'] })
  process.on('exit', () => java.kill()) // The apps in it would keep it running for ever.
  const waiting = []
  const lines = []
  createInterface(java.stdout).on('line', l => { if (l.startsWith('HOST ')) (waiting.shift() ?? (x => lines.push(x)))(l.slice(5)) })
  const next = () => (lines.length ? Promise.resolve(lines.shift()) : new Promise(done => waiting.push(done)))
  return { next, start: (...words) => { java.stdin.write(`${words.join('\t')}\n`); return next() }, stop: () => java.stdin.end() }
}

const realRequest = (port, name) => async (method, url, { body, rawBody, headers = {} } = {}) => {
  const sent = rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
  const r = await fetch(`http://localhost:${port}${url}`, { method, body: sent, headers: { ...(sent === undefined ? {} : { 'content-type': 'application/json' }), ...headers } })
  const text = (await r.text()).replaceAll(`${name}.`, '') // The learner's own code stands in no package.
  let value = text === '' ? undefined : text
  if (/json/.test(r.headers.get('content-type') ?? '')) value = JSON.parse(text)
  return { status: r.status, body: value, headers: Object.fromEntries(r.headers) }
}
// Security closes every door by itself as soon as it's there, so it's left out where a program doesn't use it.
const NO_SECURITY = `--spring.autoconfigure.exclude=${['web.servlet.ServletWebSecurityAutoConfiguration', 'web.servlet.SecurityFilterAutoConfiguration', 'UserDetailsServiceAutoConfiguration'].map(c => `org.springframework.boot.security.autoconfigure.${c}`).join(',')}`
const calm = v => (v && typeof v === 'object' && 'timestamp' in v ? { ...v, timestamp: 0 } : v)
const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v)
const whole = v => JSON.stringify(sorted(v))
const show = v => whole(v)?.slice(0, 400)
/** Of a long list, only the lines that differ. */
const differing = (a, b) => (Array.isArray(a.body) && Array.isArray(b.body) ? Array.from({ length: Math.max(a.body.length, b.body.length) }, (_, i) => i).filter(i => whole(a.body[i]) !== whole(b.body[i])).slice(0, 8).map(i => `line ${i + 1}\n      real: ${show(a.body[i])}\n      ours: ${show(b.body[i])}`).join('\n    ') : '')

let bad = 0
let checks = 0
const answers = {}
async function checkProgram(p, jvm) {
  const report = (what, ok, detail) => { checks++; if (!ok) { bad++; console.log(`✗ ${p.title}: ${what}\n    ${detail}`) } }
  const text = p.files.filter(isJava).map(f => f.code).join('\n')
  const settings = Object.assign({}, ...p.files.filter(f => !isJava(f)).map(f => readSettings(f.code)), p.settings)
  const boot = async more => {
    const said = await jvm.start(p.name, ...(text.includes('SecurityFilterChain') ? [] : [NO_SECURITY]), ...Object.entries({ ...settings, ...more }).map(([k, v]) => `--${k}=${v}`))
    return said.startsWith('port') ? { request: realRequest(said.slice(5), p.name) } : { failed: said }
  }
  if (p.checks) {
    for (const [i, test] of p.checks.entries()) {
      if (test.suite) {
        const said = await jvm.start('junit', `${p.name}s${i}`)
        const [passed, failed] = said.split(' ').slice(1).map(Number)
        report(test.name, test.suite === 'passes' ? passed > 0 && failed === 0 : failed > 0, said)
        continue
      }
      const real = await boot(test.settings)
      if (real.failed) { report(test.name, false, real.failed); continue }
      try { await test.run({ request: real.request, http: real.request, assert }); report(test.name, true) } catch (e) { report(test.name, false, e.message) }
    }
    return
  }
  const real = await boot()
  let mine
  try { mine = startApp(p.files, { settings }) } catch (e) { mine = { failed: e.obj?.message ?? e.message } }
  if (p.fails || real.failed || mine.failed) { report('both should refuse to start', Boolean(real.failed) && Boolean(mine.failed) && Boolean(p.fails), `real: ${real.failed ?? 'started'}\n    ours: ${mine.failed ?? 'started'}`); return }
  report('both start', true)
  for (const [method, url, options] of p.requests) {
    const a = await real.request(method, url, options)
    let b
    try { b = mine.request(method, url, options) } catch (e) { b = { status: 'refused', body: e.message, headers: {} } }
    if (JAVA.some(j => j.name === p.title)) answers[p.title] = a.body
    const same = a.status === b.status && whole(calm(a.body)) === whole(calm(b.body)) && (a.headers.location ?? null) === (b.headers.location ?? null)
    report(`${method} ${url} ${options ? show(options) : ''}`, same, differing(a, b) || `real: ${a.status} ${show(a.body)}\n    ours: ${b.status} ${show(b.body)}`)
  }
}

// Java's own compiler must refuse these, and so must ours, with a reason that helps.
async function checkRefused([name, code, message], i) {
  const report = (ok, detail) => { checks++; if (!ok) { bad++; console.log(`✗ refused: ${name}\n    ${detail}`) } }
  const folder = `${here}target/refused`
  write(`r${i}`, [{ name: 'App.java', code }], folder)
  const real = await promisify(execFile)('javac', ['-proc:none', '-d', `${folder}/out${i}`, '-cp', classpath, `${folder}/r${i}/App.java`]).then(() => null, e => e.stderr)
  let ours = null
  try { startApp(code) } catch (e) { ours = e.message }
  report(Boolean(real) && Boolean(ours) && message.test(ours), `real: ${real?.split('\n').find(l => /error:/.test(l))?.replace(folder, '') ?? 'compiled'}\n    ours: ${ours ?? 'started'}`)
}
if (!only.length || only.includes('java')) {
  const refused = REFUSED.map((r, i) => [r, i])
  await Promise.all(Array.from({ length: 4 }, async () => { while (refused.length) await checkRefused(...refused.shift()) }))
}

const queue = [...programs]
await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
  const jvm = host()
  await jvm.next()
  while (queue.length) await checkProgram(queue.shift(), jvm)
  jvm.stop()
}))
if (Object.keys(answers).length) writeFileSync(`${here}java-answers.json`, `${JSON.stringify(Object.fromEntries(JAVA.map(j => [j.name, answers[j.name]])), null, 1)}\n`)
console.log(bad ? `${bad} of ${checks} checks differ.` : `All ${checks} checks agree with real Spring Boot.`)
process.exit(bad ? 1 : 0)
