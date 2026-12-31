// The same world as in src/engine/world, but with real programs, a real network, a real
// Kafka and a real database. A small relay stands before each service, for everyone who asks it: it writes
// down what's said, and can be slow, lose answers, or pull the plug of the one who asks.
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import net from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { jsObjects } from '../../src/engine/node/objects.js'
import { assert } from '../../src/engine/node/project.js'
import { tools } from '../../src/engine/objects.js'
import { scripted } from '../../src/engine/world/peers.js'
import { driverFor } from '../design/java.mjs'
import { freePort } from '../redis/real.mjs'
import { NO_SECURITY, realListen } from '../spring-boot/host.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const wait = ms => new Promise(done => { setTimeout(done, ms) })
const key = name => `${name.toUpperCase().replaceAll('-', '_')}_URL`
const parse = (text, type = '') => { if (text === '') return undefined; if (!/json/.test(type)) return text; try { return JSON.parse(text) } catch { return text } }
/** Something that a check wants and that can't be done for real. */
export class Skip extends Error {}
const skip = what => { throw new Skip(what) }

const ask = (port, { method, path, headers, body }) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, method, path, agent: false, headers: { ...headers, ...(body && { 'content-length': Buffer.byteLength(body) }) } }, res => {
    let text = ''
    res.setEncoding('utf8').on('data', d => { text += d }).on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }))
    res.on('error', reject)
  })
  req.on('error', reject)
  req.end(body || undefined)
})
const answers = port => new Promise(done => { const s = net.connect(port, '127.0.0.1', () => { s.destroy(); done(true) }).on('error', () => done(false)) })
const until = async (test, what) => { for (let i = 0; i < 600; i++) { if (await test()) return; await wait(25) } throw new Error(`${what} never came`) }

/** What programs say about their cable by themselves. Anything else in it comes from a check. */
const USUAL = /^\s*(keep-alive|close|upgrade)\s*(,\s*http2-settings\s*)?$/i
/** One relay, for what one service asks another. */
async function relay(from, to, world) {
  const port = await freePort()
  let server = null
  const handle = (req, res) => {
    let body = ''
    req.setEncoding('utf8').on('data', d => { body += d }).on('end', async () => {
      const headers = Object.fromEntries(Object.entries(req.headers).filter(([k, v]) => !['host', 'content-length', 'transfer-encoding', 'upgrade', 'http2-settings', 'expect'].includes(k) && !(k === 'connection' && USUAL.test(v))))
      const call = { from, to: to.name, method: req.method, path: req.url, headers, body: parse(body, 'json') }
      world.calls.push(call)
      const plan = world.services.get(from)?.dies
      const dies = plan?.asking === to.name && (!plan.path || req.url.startsWith(plan.path)) && (!plan.method || plan.method === req.method)
      const pull = () => { world.services.get(from).dies = null; world.kill(from); res.destroy() }
      if (dies && plan.before) return pull()
      if (to.during) { const work = to.during; to.during = null; await work() }
      const reply = await (to.handle ? to.handle({ method: req.method, path: req.url, headers, body }) : ask(to.port, { method: req.method, path: req.url, headers, body })).catch(() => null)
      if (dies) return pull()
      if (to.slow) await wait(to.slow)
      // Cut off after a few letters. If nothing came at all, Java's client would ask for a GET again by itself.
      if (!reply || to.lose) { if (to.lose) to.lose--; call.fail = 'lost'; return req.socket.end('HTTP/1.1 2') }
      call.status = reply.status
      const own = Object.fromEntries(Object.entries(reply.headers).filter(([k]) => !['connection', 'keep-alive', 'transfer-encoding', 'content-length'].includes(k)).map(([k, v]) => [k, k === 'set-cookie' ? [v].flat().flatMap(c => c.split('\n')) : v]))
      res.writeHead(reply.status, own).end(reply.text || undefined)
    })
  }
  return {
    port, url: `http://localhost:${port}`,
    open: () => new Promise(done => { server = http.createServer(handle).listen(port, () => done()) }),
    close: () => new Promise(done => { if (!server) return done(); const s = server; server = null; s.close(() => done()); s.closeAllConnections() }),
  }
}

/**
 * @param kind   java or js. @param names  the services with a program in them. @param level  as in the course
 * @param files  every file by name. For Java, `homes` has the package of each service instead, and `jvms` a Java process.
 * @param peers  who else is there, and answers what a check says. @param settings  more of them, for one check
 * @param empty  throws away the database of a service. Java has its own in the folder.
 * @param folder where the programs are written. Errors know their place by /app at its end.
 */
export async function realWorld({ kind, level, names, peers = [], settings: more = {}, files, homes, jvms, kafka, postgres, redis, empty, folder, lane }) {
  const world = { services: new Map(), calls: [] }
  for (const name of [...names, ...peers]) world.services.set(name, { name, up: false, slow: 0, lose: 0, dies: null, port: await freePort(), relays: [] })
  const urls = {} // from, to → where to ask
  const connect = async from => {
    urls[from] = {}
    for (const to of world.services.values()) { const r = await relay(from, to, world); to.relays.push(r); urls[from][to.name] = r.url }
  }
  for (const from of ['you', ...names]) await connect(from)
  const env = name => ({ ...level.env, PORT: String(world.services.get(name).port), KAFKA: `localhost:${kafka.port}`, ...(postgres && { DATABASE_URL: postgres.url(`${lane}_${name}`) }), ...(redis && { REDIS_URL: redis.url }), ...Object.fromEntries(Object.entries(urls[name]).map(([to, url]) => [key(to), url])) })
  const said = []

  // ---- Programs ----
  if (kind === 'js') {
    rmSync(folder, { recursive: true, force: true })
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'package.json'), '{"type":"commonjs"}')
    for (const [name, code] of Object.entries(files)) { mkdirSync(dirname(join(folder, name)), { recursive: true }); writeFileSync(join(folder, name), code.replace('fromBeginning: true }', 'fromBeginning: true, autoCommitInterval: 100, sessionTimeout: 1500, heartbeatInterval: 300 }')) }
  }
  else for (const name of names) mkdirSync(join(folder, name), { recursive: true }) // Or several databases make the same folder at once.
  async function startJs(s) {
    if (!(`${s.name}/app.js` in files)) { s.handle = async () => ({ status: 404, headers: {}, text: '' }); return }
    s.child = spawn(process.execPath, ['-e', 'require("./app.js").start()'], { cwd: join(folder, s.name), env: { ...process.env, ...env(s.name) } })
    const { child } = s
    let ended = false
    const hear = d => said.push(`${s.name}: ${d}`)
    child.stdout.on('data', hear)
    child.stderr.on('data', d => { if (!/BINDING/.test(d)) hear(d) })
    child.on('exit', () => { ended = true })
    await until(async () => { if (ended) throw new Error(`${s.name} didn’t start. ${said.slice(-5).join('')}`); return answers(s.port) }, s.name)
  }
  async function startJava(s) {
    if (s.dead) { await jvms[s.name].renew(); s.dead = false }
    const settings = Object.entries({ ...env(s.name), ...more }).filter(([k]) => k !== 'PORT').map(([k, v]) => `--${k}=${v}`)
    const told = await jvms[s.name].start(homes[s.name], NO_SECURITY, `--server.port=${s.port}`, `--spring.datasource.url=jdbc:h2:file:${folder}/${s.name}/data;WRITE_DELAY=0`, '--spring.jpa.hibernate.ddl-auto=update', '--server.shutdown=immediate', '--spring.kafka.consumer.properties.session.timeout.ms=1500', '--spring.kafka.consumer.heartbeat-interval=300ms', ...(redis ? [`--spring.data.redis.port=${redis.port}`] : []), ...settings)
    if (!told.startsWith('port')) throw new Error(`${s.name} didn’t start: ${told}`)
  }
  world.kill = name => {
    const s = world.services.get(name)
    s.up = false
    if (s.child) s.child.kill('SIGKILL')
    else if (jvms?.[name] && !s.scripted) { jvms[name].kill(); s.dead = true }
    s.gone = Promise.all(s.relays.map(r => r.close()))
  }
  async function start(name) {
    const s = world.services.get(name)
    if (s.up) return
    await s.gone
    await lit(s)
    if (s.scripted) s.handle = async request => s.scripted.handle(request)
    else if (peers.includes(name) || !names.includes(name)) throw new Error(`Nobody has said yet what ${name} answers`)
    else await (kind === 'js' ? startJs(s) : startJava(s))
    s.up = true
    await Promise.all(s.relays.map(r => r.open()))
  }
  /** The light is back on: its ports are free again. */
  const lit = s => new Promise(done => { if (!s.dark) return done(); s.dark.once('exit', done); s.dark.kill(); s.dark = null })
  /** Its computer has no power any more, so whoever knocks hears nothing at all. */
  async function unplug(name) {
    await stop(name)
    const s = world.services.get(name)
    s.dark = spawn('python3', [join(here, 'dark.py'), ...s.relays.map(r => String(r.port))], { stdio: ['ignore', 'pipe', 'inherit'] })
    await new Promise(done => { s.dark.stdout.once('data', done) })
  }
  async function stop(name) {
    const s = world.services.get(name)
    await lit(s)
    if (!s.up) return
    s.up = false
    await Promise.all(s.relays.map(r => r.close()))
    if (s.child) await new Promise(done => { const late = setTimeout(() => s.child.kill('SIGKILL'), 1500); s.child.once('exit', () => { clearTimeout(late); done() }); s.child.kill('SIGTERM') })
    else if (jvms?.[name] && !s.scripted) await jvms[name].start('nothing')
  }

  // ---- What a check gets ----
  async function knock(to, method, url, { body, rawBody, headers = {} } = {}) {
    const sent = rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
    const began = Date.now()
    try {
      const { status, headers: own, text } = await ask(Number(new URL(urls.you[to]).port), { method, path: url, headers: { ...(sent !== undefined && { 'content-type': 'application/json' }), ...headers }, body: sent })
      return { status, headers: own, body: parse(text, own['content-type']), ms: Date.now() - began }
    } catch { return { status: 0, headers: {}, body: undefined, ms: Date.now() - began, fail: world.services.get(to).up ? 'lost' : 'off' } }
  }
  const home = level.file?.includes('/') ? level.file.split('/')[0] : names[0]
  function objects(name) {
    if (kind === 'java') { const jvm = jvms[name]; const driver = driverFor(async wish => JSON.parse(await jvm.start(JSON.stringify(wish)))); return { ...tools(driver), ready: () => jvm.start(JSON.stringify({ do: 'begin', home: homes[name] })) } }
    const own = Object.fromEntries(Object.entries(files).filter(([f]) => f.startsWith(`${name}/`)))
    const require = createRequire(join(folder, name, 'app.js'))
    return { ...tools(jsObjects({ load: at => { Object.assign(process.env, env(name)); return require(join(folder, at)) } }, own, e => e.message)), ready: async () => { for (const f of Object.keys(createRequire(import.meta.url).cache)) if (f.startsWith(folder)) delete createRequire(import.meta.url).cache[f] } }
  }
  const { ready, ...own } = objects(home)
  const hearing = async (name, topic) => (await kafka.groups(topic)).filter(g => g.hears).map(g => g.id)
  /** Every service that is there and listens has to have joined. */
  const settle = () => kafka.settle(names.filter(n => world.services.get(n).up && Object.entries(files).some(([f, text]) => f.startsWith(`${n}/`) && !f.endsWith('/events.js') && /@KafkaListener|(?<!\.)\blisten\(/.test(text))).length)
  /** Java answers a request first, and sends its event a moment later. So this looks until nothing new comes. */
  const heardIn = async topic => { for (let last = -1; ;) { const all = await kafka.read(topic); if (all.length === last) return all; last = all.length; await wait(200) } }
  /** Others may hear the topics as well. The groups of this service are the ones that end with it. `offline` happens while it's off. */
  const rewind = async (name, topics, count, offline) => {
    const heard = []
    for (const topic of topics) heard.push([topic, await hearing(name, topic)])
    await stop(name)
    await offline?.()
    for (const [topic, ids] of heard) {
      let left = []
      await until(async () => { left = (await kafka.groups(topic)).filter(g => g.empty && ids.includes(g.id)); return left.length || !ids.length }, `The end of ${name}`)
      for (const { id } of left) await kafka.back(id, topic, count)
    }
    await start(name)
    await settle()
  }
  const t = {
    // An open line goes past the relay, which only passes on what is finished.
    listen: (...a) => realListen(world.services.get(names[0]).port)(...a),
    assert, logs: said, ...own, http: (...a) => knock(names[0], ...a), at: name => ({ http: (...a) => knock(name, ...a), ...(name !== home && names.includes(name) && kind === 'js' && objects(name)) }),
    now: () => Date.now(), address: name => urls[home][name], forward: ms => (ms <= 3000 ? wait(ms) : skip('time that passes')),
    start: async (...list) => { for (const n of list) await (n === 'kafka' ? kafka.up() : start(n)) }, stop: (...list) => Promise.all(list.map(n => (n === 'kafka' ? kafka.down() : stop(n)))), restart: async n => { await stop(n); await start(n) }, unplug,
    slow: (n, ms) => { world.services.get(n).slow = ms }, during(n, ...works) { const replies = []; world.services.get(n).during = async () => { for (const w of works) replies.push(await w()) }; return replies }, lose: (n, count = 1) => { world.services.get(n).lose = count },
    dies: (n, plan) => (plan.telling ? skip('dying before an event') : void (world.services.get(n).dies = plan)),
    calls: (to, wanted = '') => world.calls.filter(c => c.to === to && `${c.method} ${c.path}`.startsWith(wanted)), get talk() { return skip('the drawing') },
    settle, events: heardIn, partitions: async topic => ((await kafka.topics()).includes(topic) ? (await kafka.admin.fetchTopicMetadata({ topics: [topic] })).topics[0].partitions.length : 0), tell: (topic, k, value, headers) => kafka.send(topic, k === null ? null : String(k), typeof value === 'string' || value === null ? value : JSON.stringify(value), headers),
    again: (name, topic, count = 1) => rewind(name, [topic], count), replay: (name, topic) => rewind(name, [topic], Infinity),
    wipe: async name => rewind(name, await kafka.topics(), Infinity, async () => {
      if (kind === 'java') for (const f of readdirSync(join(folder, name))) rmSync(join(folder, name, f), { recursive: true })
      else await empty(name)
    }),
    async service(name, routes) {
      if (!world.services.has(name)) throw new Error(`Add ${name} to the peers of the level`)
      await stop(name)
      Object.assign(world.services.get(name), { scripted: scripted(routes), child: null })
      await start(name)
      return { url: urls[home][name], get calls() { return t.calls(name) }, stop: () => t.stop(name), start: () => t.start(name), slow: ms => t.slow(name, ms), lose: count => t.lose(name, count) }
    },
    ...(redis && { redis: redis.own }),
  }
  await ready()
  if (level.topics) await kafka.create(level.topics)
  await Promise.all(names.map(start))
  return { t, said, close: async () => { await Promise.all([...names, ...peers].map(async n => { await stop(n); await world.services.get(n).gone })) } }
}
