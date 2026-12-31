// Prints the log of an incident as a real Spring Boot writes it, ready to be put into the lesson.
//
//   node tests/spring-boot/incident.mjs spring-fault-null     (needs Java 21, and npm run check:spring once before)
//
// The lesson's starter runs as a project of its own. `alarm` lists the requests that go wrong, as
// ['GET /price?type=week', body, headers], or as ['WAIT 5s']. Line numbers are those of the editor, where nobody sees any imports.
// With `crowd: 10`, the first one is sent ten times at the same moment, and the others while those wait.
// `slow` holds settings that make something slow, only here.
// With `threads: 1`, so many of the threads that are in your code come after the log.
// With `heap: 5`, what's in the memory comes after the log.
// Where Kafka is part of it (`topics`), a real one is started, and `alarm` knows ['TELL orders table-4', event] as well. Say where it is: KAFKA_HOME.
// LESSONS=<file> takes it from a file that isn't in the course yet.
// With `check`, it only says whether the errors in the lesson's log are the real ones.
import { execFile, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { loadCourse } from '../../src/content/load.js'
import { springFiles } from '../../src/export/spring.js'
import { NO_SECURITY } from './host.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const [id, check] = process.argv.slice(2)
const level = process.env.LESSONS ? (await import(process.env.LESSONS)).default.lessons[id] : (await loadCourse('spring')).get(id)
const home = `com.example.${level.home ?? 'tickets'}`
const root = `${here}target/incident/${id}`
rmSync(root, { recursive: true, force: true })
/** With services, the first one is the one in trouble. */
const plain = level.services ? name => name.replace(`${level.services[0]}/`, '') : name => name
const all = { ...Object.fromEntries((level.given ?? []).map(g => [plain(g.name), g.code])), [plain(level.file)]: level.starter, ...level.brokenBy }
const { files } = springFiles({ all, project: { repo: 'x', about: 'x' }, home })
const moved = {}
const sources = []
for (const [path, text] of Object.entries(files)) {
  const to = join(root, path.replaceAll(home, home.replaceAll('.', '/')))
  mkdirSync(dirname(to), { recursive: true })
  writeFileSync(to, text)
  if (!path.startsWith('src/main/java')) continue
  sources.push(to)
  // How far the package and the imports push the learner's own first line down.
  const name = path.split('/').pop()
  const first = (all[name] ?? '').split('\n').find(l => l.trim() && !l.startsWith('import '))
  moved[name] = first ? text.split('\n').findIndex(l => l === first) - all[name].split('\n').indexOf(first) : 0
}
const classpath = readFileSync(`${here}target/classpath`, 'utf8').trim()
await promisify(execFile)('javac', ['-parameters', '-d', `${root}/classes`, '-cp', classpath, ...sources]).catch(e => { console.log(e.stderr.replaceAll(root, '')); process.exit(1) })

const kafka = level.topics && await import('../services/kafka.mjs').then(m => m.startKafka(createRequire(new URL('../services/package.json', import.meta.url))))
if (kafka) await kafka.create(level.topics)
const port = 21000 + Math.floor(Math.random() * 9000)
const java = spawn('java', ['-XX:TieredStopAtLevel=1', ...(level.jvm ?? []), '-cp', `${root}/classes:${root}/src/main/resources:${classpath}`, `${home}.Application`, `--server.port=${port}`, '--spring.main.banner-mode=off', ...(Object.keys(all).some(n => n.endsWith('.sql')) ? [] : ['--spring.flyway.enabled=false']), ...Object.entries(level.slow ?? {}).map(([k, v]) => `--${k}=${v}`), ...(Object.values(all).some(t => t.includes('SecurityFilterChain')) ? [] : [NO_SECURITY])], { env: { ...process.env, ...(kafka && { KAFKA: `localhost:${kafka.port}` }) } })
let said = ''
java.stdout.on('data', d => { said += d })
java.stderr.on('data', d => { said += d })
const until = async (test, ms = 20_000) => { const end = Date.now() + ms; while (!test() && Date.now() < end) await new Promise(r => setTimeout(r, 50)) }
await until(() => /Started Application|APPLICATION FAILED|Application run failed/.test(said))
const began = /Started Application/.test(said) && !level.wholeLog ? said.length : 0
const crowd = []
for (const [n, [line, body, sent]] of (level.alarm ?? []).entries()) {
  const [method, url] = line.split(/ (.*)/)
  if (method === 'WAIT') { await new Promise(r => setTimeout(r, parseFloat(url) * 1000)); continue }
  if (method === 'TELL') { const [topic, key] = url.split(' '); await kafka.send(topic, key, typeof body === 'string' ? body : JSON.stringify(body)); continue }
  if (level.crowd && !n) { for (let i = 0; i < level.crowd; i++) crowd.push(fetch(`http://localhost:${port}${url}`, { method }).catch(() => {})); await new Promise(r => setTimeout(r, 1500)); continue }
  const r = await fetch(`http://localhost:${port}${url}`, { method, body: body && JSON.stringify(body), headers: { ...(body && { 'content-type': 'application/json' }), ...sent } }).catch(e => { if (level.heap) return { status: 500 }; throw e })
  if (level.heap && r.status >= 500) break // It's full. From here on, all it does is look for a free corner.
  if (!check && !level.heap) console.log(`${line} -> ${r.status} ${(await r.text()).slice(0, 300)}`)
}
await new Promise(r => setTimeout(r, 400))
if (level.heap) said += `\n$ jcmd 1 GC.class_histogram\n${(await promisify(execFile)('jcmd', [String(java.pid), 'GC.class_histogram'])).stdout.split('\n').slice(1).filter((l, i) => i < level.heap || l.includes(home)).join('\n')}\n`
if (level.threads) said += `\n$ jcmd 1 Thread.print\n${(await promisify(execFile)('jcmd', [String(java.pid), 'Thread.print'])).stdout.split('\n\n').filter(t => t.includes(`at ${home}`)).slice(0, level.threads).map(t => t.replace(/^/, '\n')).join('\n')}\n`
kafka?.stop()
java.kill('SIGKILL') // One that ran out of memory wouldn't hear a polite word.

const own = new RegExp(`^\\s+at ${home.replaceAll('.', '\\.')}`)
const lines = said.slice(began).replaceAll(`${root}/classes`, `/srv/${home.split('.').pop()}/classes`).replaceAll(`${root}/src/main/resources`, `/srv/${home.split('.').pop()}/classes`).split('\n').map(l => l.replace(/\((\w+\.java):(\d+)\)/, (whole, file, n) => (file in moved ? `(${file}:${n - moved[file]})` : whole)).replace(/ ~?\[.*?\.jar:.*?\]$| ~?\[classes\/:na\]$| ~?\[na:na\]$/, '').replace(/\t/g, '    ')).filter(l => !own.test(l) || !/\$\$|Application\.main/.test(l))
if (check) {
  // What a line says, without the time and the thread in front.
  const said = l => (/(?:Exception encountered |Resolved \[|\*\*\*|Caused by: ).*/.exec(l)?.[0] ?? l.trim()).replace(/after \d+ms/, 'after …ms')
  const wanted = level.log.split('\n').filter(l => !/\(\w+Tests?\.java:/.test(l)).filter(l => own.test(l) || /^(Caused by: )?[\w.]+(Exception|Error)\b|Resolved \[|Exception encountered |^Parameter \d|^Consider |^ {4}- \w+: defined in/.test(l))
  // A log without any exception: then it's about how often each class says what.
  if (!wanted.length) {
    const own = list => list.map(l => new RegExp(`${home.replaceAll('.', '\\.')}\\.\\w+ +: .*`).exec(l)?.[0].replace(/(T\d\d:\d\d:)\d\d$/, '$1…')).filter(Boolean).join('\n')
    console.log(own(lines) === own(level.log.split('\n')) ? `✓ ${id}: the same lines as in a real log` : `✗ ${id}: a real Spring Boot says\n${own(lines)}`)
    process.exit()
  }
  const missing = wanted.filter(l => !lines.some(x => said(x) === said(l)))
  console.log(missing.length ? `✗ ${id}: a real Spring Boot doesn’t say\n${missing.join('\n')}` : `✓ ${id}: ${wanted.length} lines as in a real log`)
  process.exit(missing.length ? 1 : 0)
}
// Of a long run of lines from Java, Spring and Tomcat, only the first two stay.
const out = []
let theirs = []
const flush = () => { out.push(...theirs.slice(0, 2)); if (theirs.length > 2) out.push(`    ... ${theirs.length - 2} more lines of Java, Spring and Tomcat`); theirs = [] }
for (const l of lines) { if (/^\s+at /.test(l) && !own.test(l)) theirs.push(l); else { flush(); out.push(l) } }
flush()
console.log(`\n${out.join('\n')}`)
