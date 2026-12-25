// Checks the browser's stand-in for Spring Boot against the real thing.
//
//   npm run check:spring        (needs Java 21 and Maven)
//
// 1. Every level's own tests must pass on a real Spring Boot app.
// 2. For the programs in probes.mjs, both must give the same status and body.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { LEVELS } from '../../src/content/springLevels.js'
import { assert } from '../../src/engine/nodeEngine.js'
import { startApp } from '../../src/engine/spring/app.js'
import { IMPORTS } from '../../src/engine/spring/names.js'
import { PROBES } from './probes.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const generated = `${here}target/generated`
const programs = [
  ...LEVELS.map(l => ({ name: l.id.replace('-', ''), title: l.id, level: l, code: [l.solution, ...(l.given ?? []).map(f => f.code)].join('\n') })),
  ...LEVELS.map(l => ({ name: `${l.id.replace('-', '')}ex`, title: `${l.id} example`, code: l.example, requests: [] })),
  ...PROBES.map((p, i) => ({ name: `probe${i + 1}`, title: p.name, code: p.code, requests: p.requests, fails: p.fails })),
]

rmSync(generated, { recursive: true, force: true })
rmSync(`${here}target/classes`, { recursive: true, force: true })
for (const p of programs) {
  mkdirSync(`${generated}/${p.name}`, { recursive: true })
  writeFileSync(`${generated}/${p.name}/App.java`, `package ${p.name};\n${IMPORTS.map(i => `import ${i};`).join('\n')}\n@org.springframework.boot.autoconfigure.SpringBootApplication\npublic class App {}\n${p.code}`)
}
console.log(`Compiling ${programs.length} programs with Spring Boot…`)
const build = spawnSync('mvn', ['-q', '-B', 'compile', 'dependency:build-classpath', '-Dmdep.outputFile=target/classpath'], { cwd: here, encoding: 'utf8' })
if (build.status !== 0) { console.log(build.stdout.slice(0, 6000), build.stderr); process.exit(1) }
const { readFileSync } = await import('node:fs')
const classpath = `${here}target/classes:${readFileSync(`${here}target/classpath`, 'utf8').trim()}`

function host() {
  const java = spawn('java', ['-XX:TieredStopAtLevel=1', '-cp', classpath, 'host.Host'], { stdio: ['pipe', 'pipe', 'ignore'] })
  const waiting = []
  const lines = []
  createInterface(java.stdout).on('line', l => { if (l.startsWith('HOST ')) (waiting.shift() ?? (x => lines.push(x)))(l.slice(5)) })
  const next = () => (lines.length ? Promise.resolve(lines.shift()) : new Promise(done => waiting.push(done)))
  return { next, start: name => { java.stdin.write(`${name}\n`); return next() }, stop: () => java.stdin.end() }
}

const realRequest = port => async (method, url, { body, rawBody, headers = {} } = {}) => {
  const sent = rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
  const r = await fetch(`http://localhost:${port}${url}`, { method, body: sent, headers: { ...(sent === undefined ? {} : { 'content-type': 'application/json' }), ...headers } })
  const text = await r.text()
  let value = text === '' ? undefined : text
  if (/json/.test(r.headers.get('content-type') ?? '')) value = JSON.parse(text)
  return { status: r.status, body: value, headers: Object.fromEntries(r.headers) }
}
const calm = v => (v && typeof v === 'object' && 'timestamp' in v ? { ...v, timestamp: 0 } : v)
const show = v => JSON.stringify(v)?.slice(0, 220)

let bad = 0
let checks = 0
async function checkProgram(p, jvm) {
  const report = (what, ok, detail) => { checks++; if (!ok) { bad++; console.log(`✗ ${p.title}: ${what}\n    ${detail}`) } }
  const boot = async () => { const said = await jvm.start(p.name); return said.startsWith('port') ? { request: realRequest(said.slice(5)) } : { failed: said } }
  if (p.level) {
    for (const test of p.level.tests) {
      const real = await boot()
      if (real.failed) { report(test.name, false, real.failed); continue }
      try { await test.run({ request: real.request, assert }); report(test.name, true) } catch (e) { report(test.name, false, e.message) }
    }
    return
  }
  const real = await boot()
  let mine
  try { mine = startApp(p.code) } catch (e) { mine = { failed: e.obj?.message ?? e.message } }
  if (p.fails || real.failed || mine.failed) { report('both should refuse to start', Boolean(real.failed) && Boolean(mine.failed) && Boolean(p.fails), `real: ${real.failed ?? 'started'}\n    ours: ${mine.failed ?? 'started'}`); return }
  report('both start', true)
  for (const [method, url, options] of p.requests) {
    const a = await real.request(method, url, options)
    let b
    try { b = mine.request(method, url, options) } catch (e) { b = { status: 'refused', body: e.message, headers: {} } }
    const same = a.status === b.status && show(calm(a.body)) === show(calm(b.body)) && (a.headers.location ?? null) === (b.headers.location ?? null)
    report(`${method} ${url} ${options ? show(options) : ''}`, same, `real: ${a.status} ${show(a.body)}\n    ours: ${b.status} ${show(b.body)}`)
  }
}

const queue = [...programs]
await Promise.all(Array.from({ length: 3 }, async () => {
  const jvm = host()
  await jvm.next()
  while (queue.length) await checkProgram(queue.shift(), jvm)
  jvm.stop()
}))
console.log(bad ? `${bad} of ${checks} checks differ.` : `All ${checks} checks agree with real Spring Boot.`)
process.exit(bad ? 1 : 0)
