// Several services in one small world: a network that finds them by name, a clock
// that only moves while somebody waits, and a list of everything they said.
// Java asks in one go (askNow), and JavaScript waits for its answer (askLater).

export const PORT = 8080
const TRIP = 10 // Milliseconds for one question, there and back.
const CIRCLE = 30 // Whoever has so many questions open at once is asking in a circle.
const MOST = 400 // things we write down

/** Ends everything a service is doing, as if somebody had pulled the plug. No catch of the learner's sees it. */
export class Died extends Error { constructor(name) { super(`${name} died`); this.service = name } }

const NEVER = () => new Promise(() => {})
const reads = text => { try { return JSON.parse(text) } catch { return text === '' ? undefined : text } }

/** @param clock  for JavaScript: see clock.js. Without one, time is only a number that goes up. */
export function createWorld({ start = Date.now(), clock: makeClock = null } = {}) {
  const services = new Map()
  const talk = []
  const calls = []
  const world = { now: start, services, talk, calls, open: 0, front: null }
  const clock = (world.clock = makeClock?.(world) ?? null)
  const note = step => { if (talk.length < MOST) talk.push(step) }
  world.note = note

  /** Runs something of the learner's, and lets time pass until it's done. */
  world.run = work => (clock ? clock.drive(work) : work())
  /** Lets time pass, whether somebody waits or not. */
  world.forward = async ms => {
    if (clock) return clock.pass(ms)
    const until = world.now + ms
    for (let next = nextTimer(); next?.at <= until; next = nextTimer()) ring(next)
    world.now = Math.max(world.now, until)
  }

  // ---- Timers in Java. The clock for JavaScript has its own. ----
  let timers = [] // { service, at, every, rate, run }
  const nextTimer = () => timers.reduce((a, b) => (!a || b.at < a.at ? b : a), null)
  function ring(t) {
    world.now = Math.max(world.now, t.at)
    t.at = t.rate ? t.at + t.every : Infinity // Nobody rings it while it's at work.
    try { t.run() } catch (e) { if (!(e instanceof Died && e.service === t.service)) throw e }
    if (!t.rate) t.at = world.now + t.every
  }

  // ---- Services ----
  /**
   * @param make  starts the service. It gives back { handle(request), stop() }, and stop() what a new start needs.
   *              handle answers with { status, headers, text }.
   */
  world.add = (name, make) => {
    const service = { name, up: false, slow: 0, lose: 0, dies: null, inside: 0, app: null, kept: undefined, forget: null, url: `http://${name}:${PORT}`, make }
    services.set(name, service)
    return service
  }
  world.find = name => { const s = services.get(name); if (!s) throw new Error(`There is no service called ${name}`); return s }
  world.start = async name => {
    const s = world.find(name)
    if (s.up) return
    await s.leaving
    s.gone = new Promise(done => { s.leave = done })
    s.app = await s.make(s.kept)
    s.up = true
    if (!s.app.timers?.length) return
    timers.push(...s.app.timers.map(t => ({ ...t, service: name, at: world.now + t.first })))
    await world.forward(50)
  }
  function pull(s) {
    if (!s.up) return
    s.up = false
    timers = timers.filter(t => t.service !== s.name)
    const { app } = s
    s.app = null
    s.leaving = Promise.resolve(app.stop()).then(kept => { s.kept = kept })
    s.leave()
  }
  /** Everybody stops, for good. */
  world.close = async () => { for (const s of services.values()) { pull(s); await s.leaving } }
  /** Its database is gone. Whatever is in Kafka is still there, so it's told again from the beginning. */
  world.wipe = async name => {
    const s = world.find(name)
    pull(s)
    await s.leaving
    await s.forget?.()
    s.kept = undefined
    world.kafka?.rewind(name)
  }
  world.stop = async name => { const s = world.find(name); pull(s); await s.leaving }

  // ---- One question ----
  function begin(from, target, { method = 'GET', headers = {}, body }) {
    const url = new URL(target)
    const path = url.pathname + url.search
    const call = { id: calls.length + 1, from, to: url.hostname, method, path, headers, body: body ?? '', at: world.now }
    const s = services.get(url.hostname)
    const here = s && Number(url.port || 80) === PORT
    call.to = here ? s.name : url.host
    calls.push(call)
    note({ kind: 'ask', id: call.id, from, to: call.to, text: `${method} ${path}`, body: reads(call.body) })
    if (!here) return end(call, { fail: s || ['localhost', '127.0.0.1'].includes(url.hostname) ? 'off' : 'unknown' })
    if (!s.up) return end(call, { fail: 'off' })
    if (s.inside >= CIRCLE) throw (world.circle = new Error(`${s.name} is asked again and again before it can answer: ${[...new Set(calls.slice(-6).map(c => c.from))].join(' asks ')} asks ${s.name}. Somebody has to answer without asking.`))
    const plan = services.get(from)?.dies
    if (plan?.asking === s.name && (!plan.path || path.startsWith(plan.path)) && (!plan.method || plan.method === method)) call.dies = plan.before ? 'before' : 'after'
    call.service = s
    return call
  }
  function end(call, { fail, reply }) {
    if (call.fail || call.reply) return call // Whoever asked has given up already.
    Object.assign(call, { fail, reply, ms: world.now - call.at })
    note({ kind: fail ?? 'reply', id: call.id, from: call.to, to: call.from, text: reply ? String(reply.status) : '', ...(reply && { body: reads(reply.text), bad: reply.status >= 400 }), ms: call.ms })
    return call
  }
  /** The one who asks goes out in the middle of it. */
  function die(call) {
    const s = world.find(call.from)
    s.dies = null
    pull(s)
    note({ kind: 'dies', from: s.name })
  }
  world.die = name => die({ from: name })
  const isLost = s => { if (!s.lose) return false; s.lose--; return true }

  /** One question in Java. Gives back a call with a `reply`, or with a `fail`: off, unknown, late or lost. */
  world.askNow = (from, target, request, limit = Infinity) => {
    const call = begin(from, target, request)
    if (call.fail) return call
    const { service: s } = call
    if (call.dies === 'before') { die(call); throw new Died(from) }
    const began = world.now
    let reply = null
    s.inside++
    try { reply = s.app.handle(call) } catch (e) { if (!(e instanceof Died && e.service === s.name)) throw e } finally { s.inside-- }
    if (call.dies) { die(call); throw new Died(from) }
    const took = world.now - began + TRIP + s.slow
    world.now = began + Math.min(took, limit)
    if (took > limit) return end(call, { fail: 'late' })
    return end(call, !reply || isLost(s) ? { fail: 'lost' } : { reply })
  }

  /** The same in JavaScript. `signal` can end the waiting, but not the work. */
  world.askLater = async (from, target, request, signal) => {
    const call = begin(from, target, request)
    if (call.fail) return call
    const { service: s } = call
    if (call.dies === 'before') { die(call); return NEVER() }
    const work = (async () => {
      s.inside++
      world.open++
      let reply
      try {
        reply = await Promise.race([s.app.handle(call), s.gone.then(() => null)])
        if (call.dies) { die(call); return NEVER() }
        await clock.sleep(TRIP + s.slow)
      } finally { s.inside--; world.open-- }
      return end(call, !reply || isLost(s) ? { fail: 'lost' } : { reply })
    })()
    if (!signal) return work
    work.catch(() => {}) // Nobody is there any more to hear about it.
    return Promise.race([work, new Promise(done => { signal.addEventListener('abort', () => done(end(call, { fail: 'late' }))) })])
  }
  world.ask = clock ? world.askLater : async (...a) => world.askNow(...a)
  return world
}
