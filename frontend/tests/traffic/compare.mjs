// Is the traffic game close to the truth? Starts real servers, sends them real traffic,
// and compares how long people wait with what the simulation says.
//   npm run check:traffic
import { fork } from 'node:child_process'
import { Agent, get } from 'node:http'
import { fileURLToPath } from 'node:url'
import { change, plan } from '../../src/traffic/drawing.js'
import { PARTS } from '../../src/traffic/parts.js'
import { rushHour } from '../../src/traffic/simulate.js'

const SECONDS = Number(process.env.SECONDS ?? 40)
const SERVER = 24 // ms, long enough for the clock of Node.js, which counts in milliseconds
const DATABASE = 16
const machine = (places, ms, next) => new Promise(resolve => {
  const child = fork(fileURLToPath(new URL('./machine.mjs', import.meta.url)), [places, ms, next].filter(x => x !== undefined).map(String))
  child.once('message', port => resolve({ child, url: `http://127.0.0.1:${port}/` }))
})
const under = (list, share) => list[Math.ceil(share * list.length) - 1]

const agent = new Agent({ keepAlive: true, maxSockets: Infinity })
/** People come at random, and nobody waits for the one before to be served. */
async function real(rate, urls) {
  const times = []
  const open = []
  let turn = 0
  const start = performance.now()
  for (let at = 0; at < SECONDS * 1000;) {
    at += (-Math.log(1 - Math.random()) / rate) * 1000
    const wait = start + at - performance.now()
    if (wait > 0) await new Promise(done => setTimeout(done, wait))
    const asked = start + at
    open.push(new Promise(done => get(urls[turn++ % urls.length], { agent }, r => { r.resume(); r.on('end', () => { times.push(performance.now() - asked); done() }) }).on('error', done)))
  }
  await Promise.all(open)
  return times
}

/** What one piece of work really took, over all of these machines. */
async function took(machines) {
  const all = await Promise.all(machines.map(m => new Promise(done => { m.child.once('message', done); m.child.send('stats') })))
  return all.reduce((n, t) => n + t.ms, 0) / all.reduce((n, t) => n + t.count, 0)
}

/** The same with the simulation. */
function played(drawing, rate, server, database) {
  const ask = { id: 'a', name: 'A', share: 1, work: server / PARTS.server.ms, ...(database && { reads: 1, readWork: database / PARTS.database.ms }) }
  const { total } = rushHour(drawing, { people: rate, asks: [ask], things: { count: 1000, skew: 1, kb: 1 }, distance: 0 }, { flat: true, minutes: 60, slice: 60, seed: 5 })
  return [total.p50, total.p95, total.p99]
}

// `times` is how many of them run side by side. A long line changes slowly, so one of them alone would be a matter of luck.
const alone = (load, times) => ({ name: `One server, ${load * 100}% busy`, rate: (PARTS.server.places / SERVER) * 1000 * load, times, drawing: plan('server'), start: async () => ({ doors: [await machine(PARTS.server.places, SERVER)] }) })
const CASES = [
  alone(0.5, 1), alone(0.8, 3), alone(0.9, 5),
  {
    name: 'Two servers and a database', rate: 520, times: 2, drawing: plan('balancer', 'server', 'server', 'database'),
    async start() { const behind = await machine(PARTS.database.places, DATABASE); return { doors: [await machine(PARTS.server.places, SERVER, behind.url), await machine(PARTS.server.places, SERVER, behind.url)], behind } },
  },
]

console.log(`Real servers for ${SECONDS} seconds, next to the simulation`)
let bad = 0
await Promise.all(CASES.map(async ({ name, rate, times, drawing, start }) => {
  const sets = await Promise.all(Array.from({ length: times }, start))
  const waits = (await Promise.all(sets.map(s => real(rate, s.doors.map(m => m.url))))).flat().sort((a, b) => a - b)
  const [doors, behind] = [sets.flatMap(s => s.doors), sets.flatMap(s => s.behind ?? [])]
  const said = played(drawing, waits.length / times / SECONDS, await took(doors), behind.length ? await took(behind) : 0)
  for (const m of [...doors, ...behind]) m.child.kill()
  const seen = [0.5, 0.95, 0.99].map(s => under(waits, s))
  const off = seen.map((s, i) => (said[i] - s) / s)
  const ok = off.every(x => Math.abs(x) < 0.15)
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${name}, ${Math.round(rate)} a second, ${waits.length} requests`)
  ;['half of them', '95 of 100', '99 of 100'].forEach((what, i) => console.log(`    ${what} within ${seen[i].toFixed(0)} ms, simulation ${said[i].toFixed(0)} ms (${off[i] > 0 ? '+' : ''}${(off[i] * 100).toFixed(1)}%)`))
}))
console.log(bad ? `${bad} of ${CASES.length} are too far apart.` : 'The simulation is close to the real thing.')
process.exit(bad ? 1 : 0)
