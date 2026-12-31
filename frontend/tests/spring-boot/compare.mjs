// Checks the browser's stand-in for Spring Boot against the real thing.
//
//   npm run check:spring                    (needs Java 21 and Maven)
//   npm run check:spring -- spring-m3       only one module
//   npm run check:spring -- probes          only the programs in probes.mjs
//   npm run check:spring -- data            only the ones in data-probes.mjs, about what the database is asked
//   npm run check:spring -- security        only the ones in security-probes.mjs, played by a browser with cookies
//   npm run check:spring -- java            only the ones in java-probes.mjs
//   npm run check:spring -- tests           only the ones in test-probes.mjs: what JUnit, Mockito, MockMvc and AssertJ say
//   npm run check:spring -- "~filter"      only the ones with this in their name
//   npm run check:spring -- background      only the ones in background-probes.mjs: what happens after the answer, or again and again
//   npm run check:spring -- lines           only the ones in line-probes.mjs: answers that don't end (SseEmitter)
//   LESSONS=<file> npm run check:spring -- spring-x   lessons that aren't on the map yet, from the file they're in
//   npm run check:spring -- redis           only the ones in redis-probes.mjs (needs redis-server)
//
// 1. The checks of every lesson, build and test task must pass on a real Spring Boot app.
// 2. For the programs in probes.mjs and java-probes.mjs, both must give the same status and body.
// 3. What Java's compiler refuses (REFUSED in java-probes.mjs), ours must refuse too.
//
// 4. The tests in test-probes.mjs must end the same way in both, with the same words.
//
// What real Java answered goes into java-answers.json, and what real JUnit said into test-answers.json,
// so that npm test can check against them without Java.
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'
import { joinCourse } from '../../src/content/course.js'
import { spring } from '../../src/content/courses/spring/index.js'
import { assert } from '../../src/engine/node/project.js'
import { listener } from '../../src/engine/sse.js'
import { startApp } from '../../src/engine/spring/app.js'
import { createRedis } from '../../src/engine/redis/server.js'
import { forSuite } from '../../src/engine/sources.js'
import { startRedis } from '../redis/real.mjs'
import { ALONE, compile, forScripts, fromFiles, host, isJava, NO_SECURITY, ofMachine, realListen, realRequest, startFresh, write } from './host.mjs'
import { BACKGROUND } from './background-probes.mjs'
import { DATA } from './data-probes.mjs'
import { JAVA, REFUSED } from './java-probes.mjs'
import { LINES } from './line-probes.mjs'
import { PROBES } from './probes.mjs'
import { PRODUCTION } from './production-probes.mjs'
import { REDIS } from './redis-probes.mjs'
import { SECURITY } from './security-probes.mjs'
import { differences, realResults } from './suites.mjs'
import { TESTS } from './test-probes.mjs'
import { calm, short, steadily, TOLD, visitor } from './visitor.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const only = process.argv.slice(2)
const wanted = x => !only.length || only.some(o => x.id === o || x.module === o)
const inPackage = id => id.replace(/[^a-z0-9]/gi, '').toLowerCase()

const programs = []
const drafts = process.env.LESSONS ? Object.entries((await import(process.env.LESSONS)).default.lessons).map(([id, l]) => ({ id, ...l })) : []
for (const item of [...joinCourse('spring', spring).values(), ...drafts]) {
  if (!wanted(item) || item.questions || item.file === 'Dockerfile' || item.services) continue // Whoever has services is checked with them, by check:services.
  const files = item.checks ? Object.entries(item.solution).map(([name, code]) => ({ name, code })) : [{ name: item.file ?? 'App.java', code: item.solution }]
  const extra = (item.checks ?? item.tests).filter(c => !c.hereOnly).flatMap(c => c.with ?? []) // What a check brings along only adds something, so it can be there from the start.
  const all = [...files, ...(item.given ?? []), ...new Map(extra.map(f => [f.name, f])).values()]
  programs.push({ name: inPackage(item.id), title: item.id, checks: (item.checks ?? item.tests).filter(c => !c.look && !c.hereOnly), files: all })
  if (item.example && !item.exampleOnly && !item.exampleIn) programs.push({ name: `${inPackage(item.id)}ex`, title: `${item.id} example`, files: [{ name: item.file ?? 'App.java', code: item.example }, ...(item.exampleGiven ?? [])], requests: [] })
}
const named = only.filter(o => o.startsWith('~')).map(o => o.slice(1))
const addProbes = (word, list) => { if (!only.length || only.includes(word) || named.length) list.forEach((p, i) => (only.includes(word) || !named.length || named.some(n => p.name.includes(n))) && programs.push({ watch: p.watch, sql: p.sql, name: `${word}${i + 1}`, title: p.name, play: p.play, files: [...(p.code ? [{ name: 'App.java', code: p.code }] : []), ...(p.files ?? [])], requests: p.requests, fails: p.fails, settings: p.settings, redis: list === REDIS, browser: list === SECURITY, away: p.away })) }
addProbes('probes', PROBES)
addProbes('data', DATA)
addProbes('security', SECURITY)
addProbes('java', JAVA)
addProbes('redis', REDIS)
addProbes('production', PRODUCTION)
addProbes('background', BACKGROUND)
addProbes('lines', LINES)

const suites = !only.length || only.includes('tests') || named.length ? TESTS.map((t, i) => ({ ...t, name: `tests${i + 1}`, title: t.name })).filter(t => !named.length || only.includes('tests') || named.some(n => t.title.includes(n))) : []

startFresh()
/** The first request gets a head start, so it's waiting for something by the time the others come. */
const during = send => async (first, others) => {
  const one = send(...first)
  await new Promise(go => setTimeout(go, 600))
  return Promise.all([one, ...others.map(o => send(...o))])
}

for (const p of programs) {
  write(p.name, p.files)
  p.checks?.forEach((c, i) => { if (c.suite) write(`${p.name}s${i}`, forSuite(c, p.files)) })
}
for (const t of suites) write(t.name, [{ name: 'App.java', code: t.code }])
console.log(`Compiling ${programs.length + suites.length} programs with Spring Boot…`)
const classpath = await compile()

const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v)
const whole = v => JSON.stringify(sorted(v))
/** Lists of labels come in any order, and no request takes the same time twice. */
const steady = v => (v?.measurements ? { ...v, measurements: v.measurements.map(m => (v.name === 'http.server.requests' && m.statistic !== 'COUNT' ? { ...m, value: 'some' } : m)), availableTags: v.availableTags.map(t => ({ ...t, values: [...t.values].sort() })).sort((a, b) => (a.tag < b.tag ? -1 : 1)) } : calm(v))
const show = v => whole(v)?.slice(0, 400)
/** Of a long list, only the lines that differ. */
const differing = (a, b) => (typeof a.body === 'string' && typeof b.body === 'string' && a.body.includes('\n') ? differing({ body: a.body.split('\n') }, { body: b.body.split('\n') }) : Array.isArray(a.body) && Array.isArray(b.body) ? Array.from({ length: Math.max(a.body.length, b.body.length) }, (_, i) => i).filter(i => whole(a.body[i]) !== whole(b.body[i])).slice(0, 8).map(i => `line ${i + 1}\n      real: ${show(a.body[i])}\n      ours: ${show(b.body[i])}`).join('\n    ') : '')

/** Shuts the real app down in peace. Gives back how long that took. */
async function closing(jvm) { const began = performance.now(); await jvm.start('close'); return performance.now() - began }
/** Everything that a program with a `play` says. */
async function played(p, t) {
  const said = []
  try { await p.play({ ...t, say: (...x) => said.push(x.map(v => (typeof v === 'string' ? v : JSON.stringify(v) ?? 'nothing')).join(' ')) }) } catch (e) { said.push(`It breaks off: ${e.message}`) }
  return said
}

let bad = 0
let checks = 0
const answers = {}
const told = {}
async function checkProgram(p, jvm) {
  const report = (what, ok, detail) => { checks++; if (!ok) { bad++; console.log(`✗ ${p.title}: ${what}\n    ${detail}`) } }
  const text = p.files.filter(isJava).map(f => f.code).join('\n')
  const boot = async more => {
    const given = { ...p.settings, ...more }
    const settings = { ...fromFiles(p.name, p.files, given), ...given }
    // Between two checks, nobody should wait half a minute for lines that are still open.
    const said = await jvm.start(p.name, ...(/\bSseEmitter\b/.test(text) && !p.play ? ['--server.shutdown=immediate'] : []), ...(text.includes('SecurityFilterChain') ? [] : [NO_SECURITY]), ...ALONE.filter(([what]) => !p[what] && !(what === 'db' && text.includes('@Entity'))).map(([, a]) => `--${a}`), ...Object.entries({ ...forScripts(p.name, p.files), ...settings }).map(([k, v]) => `${ofMachine(k) ? 'ENV:' : '--'}${k}=${v}`))
    return said.startsWith('port') ? { request: realRequest(said.slice(5), p.name, jvm), listen: realListen(said.slice(5)) } : { failed: said }
  }
  if (p.checks) {
    for (const [i, test] of p.checks.entries()) {
      if (test.suite) {
        const ends = realResults(await jvm.start('tests', `${p.name}s${i}`, ...Object.entries({ ...(p.files.some(f => f.name.endsWith('.sql')) ? forScripts(`${p.name}s${i}`, p.files) : { 'spring.flyway.enabled': false, 'spring.jpa.hibernate.ddl-auto': 'create' }), ...fromFiles(p.name, p.files, { ...p.settings, ...test.settings }), ...p.settings, ...test.settings }).map(([k, v]) => `${k}=${v}`), ...(text.includes('SecurityFilterChain') ? [] : [NO_SECURITY.slice(2)])))
          .filter(([name]) => !test.only || test.only.includes(name.split(/[ .$]/)[0]))
        const failed = ends.filter(e => e[1] === 'fails')
        report(test.name, test.suite === 'passes' ? ends.length > 0 && failed.length === 0 : failed.length > 0, failed.length ? failed.slice(0, 3).map(f => `${f[0]}: ${f[2].slice(0, 400)}`).join('\n    ') : `${ends.length} tests passed`)
        continue
      }
      const real = await boot(test.settings)
      if (test.refuses) { report(test.name, Boolean(real.failed), 'the real one has started'); continue }
      if (real.failed) { report(test.name, false, real.failed); continue }
      try { await test.run({ request: real.request, http: real.request, listen: real.listen, stop: () => closing(jvm), meanwhile: during(real.request), forward: sleep, assert }); report(test.name, true) } catch (e) { report(test.name, false, e.message) }
    }
    return
  }
  const redis = p.redis ? [await startRedis(), createRedis()] : []
  const real = await boot(p.redis && { 'spring.data.redis.port': redis[0].port })
  const leave = () => Promise.all(redis.map(r => r.stop()))
  if (p.away === 'before') await leave()
  let mine
  try { mine = startApp(p.files, { settings: p.settings || {}, redis: redis[1] }) } catch (e) { mine = { failed: e.obj?.message ?? e.message } }
  if (p.fails || real.failed || mine.failed) { report('both should refuse to start', Boolean(real.failed) && Boolean(mine.failed) && Boolean(p.fails), `real: ${real.failed ?? 'started'}\n    ours: ${mine.failed ?? 'started'}`); return }
  report('both start', true)
  if (p.play) {
    const [a, b] = await Promise.all([
      played(p, { http: real.request, listen: real.listen, forward: sleep, stop: () => closing(jvm) }),
      played(p, { http: mine.request, listen: listener(mine.request, []), forward: ms => mine.forward(ms), stop: () => { const began = mine.rt.now(); mine.stop(); return mine.rt.now() - began } }),
    ])
    for (let i = 0; i < Math.max(a.length, b.length); i++) report(`line ${i + 1}`, a[i] === b[i], `real: ${a[i]}\n    ours: ${b[i]}`)
    return
  }
  const [ask, askOurs] = p.browser ? [visitor(real.request), visitor(mine.request)] : [real.request, mine.request]
  for (const [method, url, options] of p.requests) {
    if (method === 'WAIT') { await sleep(url); mine.forward?.(url); continue }
    const a = await ask(method, url, options)
    let b
    try { b = await askOurs(method, url, options) } catch (e) { b = { status: 'refused', body: e.message, headers: {} } }
    if (JAVA.some(j => j.name === p.title)) answers[p.title] = a.body
    if (p.browser) (told[p.title] ??= []).push(short(a))
    const same = a.status === b.status && whole(steady(a.body)) === whole(steady(b.body)) && (p.browser ? TOLD : ['location', ...(p.watch ?? [])]).every(h => (h === 'content-type' && a.status >= 400) || (steadily(a.headers[h]) ?? null) === (steadily(b.headers[h]) ?? null))
    // The database must be asked the same, word for word where a program is about that.
    if (b.sql && a.queries && p.sql !== 'not compared') report(`${method} ${url}: what the database is asked`, p.sql ? a.sql.join() === b.sql.join() : a.queries === b.queries, `real: ${a.sql.join('\n          ')}\n    ours: ${b.sql.join('\n          ')}`)
    const watched = p.browser ? TOLD : p.watch
    const seen = r => (watched ? ` ${JSON.stringify(Object.fromEntries(watched.map(h => [h, r.headers[h]])))}` : '')
    report(`${method} ${url} ${options ? show(options) : ''}`, same, differing(a, b) || `real: ${a.status} ${show(a.body)}${seen(a)}\n    ours: ${b.status} ${show(b.body)}${seen(b)}`)
    if (p.away === 'after') await leave()
  }
  await redis[0]?.end()
}

const heard = {}
async function checkSuite(t, jvm) {
  const said = await jvm.start('tests', t.name, 'spring.flyway.enabled=false', 'spring.jpa.hibernate.ddl-auto=create', ...(t.secure ? [] : [NO_SECURITY.slice(2)]))
  heard[t.title] = realResults(said)
  const wrong = differences(t, heard[t.title])
  checks += heard[t.title].length
  bad += wrong.length
  for (const w of wrong) console.log(`✗ ${t.title}: ${w}`)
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

const queue = [...programs, ...suites]
await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
  const jvm = host(classpath)
  await jvm.next()
  while (queue.length) await (suites.includes(queue[0]) ? checkSuite : checkProgram)(queue.shift(), jvm)
  jvm.stop()
}))
if (Object.keys(told).length) writeFileSync(`${here}security-answers.json`, `${JSON.stringify(Object.fromEntries(SECURITY.map(p => [p.name, told[p.name]]).filter(([, list]) => list))).replace(/\]\],"/g, ']],\n"').replace(/\],\[/g, '],\n[')}\n`)
if (TESTS.every(s => heard[s.name])) writeFileSync(`${here}test-answers.json`, `${JSON.stringify(Object.fromEntries(TESTS.map(s => [s.name, heard[s.name]]))).replace(/\],\[/g, '],\n[')}\n`)
if (Object.keys(answers).length) writeFileSync(`${here}java-answers.json`, `${JSON.stringify(Object.fromEntries(JAVA.map(j => [j.name, answers[j.name]])), null, 1)}\n`)
console.log(bad ? `${bad} of ${checks} checks differ.` : `All ${checks} checks agree with real Spring Boot.`)
process.exit(bad ? 1 : 0)
