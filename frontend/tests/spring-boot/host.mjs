// Real Java for the comparisons: writes programs, compiles them all at once with
// Maven, and runs them in a Java process that does what it's told (host/Host.java).
import { execFile, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { lineTo, SILENT } from '../../src/engine/sse.js'
import { IMPORTS, MORE_IMPORTS } from '../../src/engine/spring/names.js'
import { readSettings } from '../../src/engine/spring/settings.js'

const here = fileURLToPath(new URL('.', import.meta.url))
const generated = `${here}target/generated`

export const isJava = f => !/\.(properties|sh|sql|html|css|js)$|Dockerfile$/.test(f.name)
/** Writes one program, in a package of its own. */
export const write = (name, files, folder = generated) => {
  const code = files.filter(isJava).map(f => f.code).join('\n')
  // A class of its own called Counter goes before the one of a library.
  const own = new Set([...code.matchAll(/\b(?:class|interface|record|enum)\s+([A-Z]\w*)/g)].map(m => m[1]))
  const imports = [...IMPORTS, ...MORE_IMPORTS.filter(([test]) => test.test(code)).flatMap(([, list]) => list)].filter(i => !own.has(i.split('.').pop()))
  mkdirSync(`${folder}/${name}`, { recursive: true })
  const scripts = files.filter(f => f.name.endsWith('.sql'))
  if (scripts.length) mkdirSync(`${folder}/${name}/migration`, { recursive: true })
  for (const f of scripts) writeFileSync(`${folder}/${name}/migration/${f.name.split('/').pop()}`, f.code)
  // One file holds them all, so only App may be public.
  writeFileSync(`${folder}/${name}/App.java`, `package ${name};\n${imports.map(i => `import ${i};`).join('\n')}\n@org.springframework.boot.autoconfigure.SpringBootApplication\npublic class App {}\n${code.replace(/^import .*;$/gm, '').replace(/^public (?=(?:final |abstract )?(?:class|interface|record|enum) )/gm, '')}`)
}

/** Takes away what the last comparison wrote. */
export function startFresh() {
  rmSync(generated, { recursive: true, force: true })
  rmSync(`${here}target/classes`, { recursive: true, force: true })
}

/** Compiles everything that was written. Gives back the classpath. */
export async function compile() {
  const [failed, out, errors] = await new Promise(done => execFile('mvn', ['-q', '-B', 'compile', 'dependency:build-classpath', '-Dmdep.outputFile=target/classpath'], { cwd: here, maxBuffer: 1e8 }, (...said) => done(said)))
  if (failed) { console.log(out.replaceAll(generated, '').slice(0, 6000), errors.slice(0, 2000)); process.exit(1) }
  return `${here}target/classes:${readFileSync(`${here}target/classpath`, 'utf8').trim()}`
}

/** Starts a Java process. The first `next()` resolves once it's ready, and `start(…words)` gives back its answer. */
export function host(classpath) {
  // Hundreds of apps start in this one program, one after the other. Java's 48 MB for compiled code aren't enough for that,
  // and then apps fail to start with "Out of space in CodeCache".
  const java = spawn('java', ['-XX:TieredStopAtLevel=1', '-XX:ReservedCodeCacheSize=512m', '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstdin.encoding=UTF-8', '-cp', classpath, 'host.Host'], { stdio: ['pipe', 'pipe', 'ignore'] })
  process.on('exit', () => java.kill()) // The apps in it would keep it running for ever.
  const waiting = []
  const lines = []
  createInterface(java.stdout).on('line', l => { if (l.startsWith('HOST ')) (waiting.shift() ?? (x => lines.push(x)))(l.slice(5)) })
  const next = () => (lines.length ? Promise.resolve(lines.shift()) : new Promise(done => waiting.push(done)))
  return { next, start: (...words) => { java.stdin.write(`${words.join('\t')}\n`); return next() }, stop: () => java.stdin.end(), kill: () => java.kill('SIGKILL') }
}

/** A name such as HARBOUR_BERTHS belongs to the machine, not to the app. */
export const ofMachine = name => /^[A-Z][A-Z0-9_]*$/.test(name)
/** Real files for the settings. They're only needed where the order counts, as it does with profiles. */
export const fromFiles = (name, files, machine = {}) => {
  const texts = files.filter(f => f.name.endsWith('.properties'))
  if (!texts.some(f => /application-/.test(f.name)) && !Object.keys(machine).some(k => ofMachine(k))) return Object.assign({}, ...texts.map(f => readSettings(f.code)))
  mkdirSync(`${generated}/${name}`, { recursive: true })
  for (const f of texts) writeFileSync(`${generated}/${name}/${f.name.split('/').pop()}`, f.code)
  return { 'spring.config.additional-location': `file:${generated}/${name}/` }
}

/** Nothing else runs beside these programs, so nobody should ask after it. */
export const ALONE = ['redis', 'db'].map(n => [n, `management.health.${n}.enabled=false`])
/** What an app needs to be told if it has migrations. */
export const forScripts = (name, files) => (files.some(f => f.name.endsWith('.sql')) ? { 'spring.flyway.enabled': 'true', 'spring.flyway.locations': `filesystem:${generated}/${name}/migration`, 'spring.jpa.hibernate.ddl-auto': 'none' } : {})

/** `jvm` tells what the database was asked in the meantime. */
export const realRequest = (port, name, jvm = null) => async (method, url, { body, rawBody, headers = {} } = {}) => {
  const sent = rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
  if (jvm) await jvm.start('sql')
  const began = performance.now()
  const r = await fetch(`http://localhost:${port}${url}`, { method, body: sent, redirect: 'manual', headers: { ...(sent === undefined ? {} : { 'content-type': 'application/json' }), ...Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])) } })
  const text = (await r.text()).replaceAll(`${name}.`, '') // The learner's own code stands in no package.
  let value = text === '' ? undefined : text
  if (/json/.test(r.headers.get('content-type') ?? '')) value = JSON.parse(text.replaceAll(`http://localhost:${port}`, 'http://localhost:8080'))
  const ms = performance.now() - began
  const sql = jvm ? (await jvm.start('sql')).split('\t').filter(Boolean) : []
  const home = text => text.replaceAll(`http://localhost:${port}`, 'http://localhost:8080') // where ours lives
  return { status: r.status, body: value, headers: { ...Object.fromEntries([...r.headers].map(([k, v]) => [k, home(v)])), ...(r.headers.getSetCookie().length && { 'set-cookie': r.headers.getSetCookie().join('\n') }) }, ms, sql, queries: sql.length }
}
/** Somebody opens a line and keeps it open, as a browser does with new EventSource(…). See lineTo in src/engine/sse.js. */
export const realListen = port => async (url, { headers = {} } = {}) => {
  const end = new AbortController()
  const late = setTimeout(() => end.abort(new Error(SILENT)), 2500)
  const r = await fetch(`http://localhost:${port}${url}`, { signal: end.signal, headers: { accept: 'text/event-stream', ...headers } })
  clearTimeout(late)
  const line = { status: r.status, headers: Object.fromEntries(r.headers), text: '', open: true, leave: () => end.abort() }
  ;(async () => {
    const letters = new TextDecoder()
    try { for await (const part of r.body) line.text += letters.decode(part, { stream: true }) } catch { /* It was cut off. */ }
    line.open = false
  })()
  // Whatever is on its way arrives first.
  const calm = async () => { for (let was; was !== `${line.text.length} ${line.open}`;) { was = `${line.text.length} ${line.open}`; await new Promise(go => setTimeout(go, 150)) } }
  return lineTo(line, { calm })
}
// Security closes every door by itself as soon as it's there, so it's left out where a program doesn't use it.
export const NO_SECURITY = `--spring.autoconfigure.exclude=${['web.servlet.ServletWebSecurityAutoConfiguration', 'web.servlet.SecurityFilterAutoConfiguration', 'UserDetailsServiceAutoConfiguration', 'actuate.web.servlet.ManagementWebSecurityAutoConfiguration'].map(c => `org.springframework.boot.security.autoconfigure.${c}`).join(',')}`
