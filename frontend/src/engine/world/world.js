// Several services in one small world: a network that finds them by name, a clock
// that only moves while somebody waits, and a list of everything they said.
// Java asks in one go (askNow), and JavaScript waits for its answer (askLater).

export const PORT = 8080
const TRIP = 10 // Milliseconds for one question, there and back.
const CIRCLE = 30 // Whoever has so many questions open at once is asking in a circle.
const MOST = 400 // things we write down
const ENOUGH = 5000
const HOUR = 3_600_000
const GIVES_UP = 130_000 // So long, Linux tries to reach a computer that doesn't answer at all.

/** Ends everything a service is doing, as if somebody had pulled the plug. No catch of the learner's sees it. */
export class Died extends Error { constructor(name) { super(`${name} died`); this.service = name } }

const NEVER = () => new Promise(() => {})
const reads = text => { try { return JSON.parse(text) } catch { return text === '' ? undefined : text } }

/**
 * @param clock    for JavaScript: see clock.js. Without one, time is only a number that goes up.
 * @param murmurs  requests that nobody wants to see in the drawing, such as a heartbeat every two seconds
 */
export function createWorld({ start = Date.now(), clock: makeClock = null, murmurs = null } = {}) {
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
  world.forward = async ms => (clock ? clock.pass(ms) : world.passTo(world.now + ms))

  // ---- What happens in Java by itself, sooner or later: timers, and work in the background. The clock for JavaScript has its own. ----
  let agenda = [] // { at, n, run, owner }
  let count = 0
  let aside = 0 // how many things are at work now that aren't the main line
  const before = (a, b) => a.at < b.at || (a.at === b.at && a.n < b.n)
  const first = () => agenda.reduce((a, b) => (!a || before(b, a) ? b : a), null)
  /** Work on a time of its own: it moves the clock, and nobody else gets a turn meanwhile. Whoever says so sets the clock back afterwards. */
  world.aside = on => { aside += on ? 1 : -1 }
  world.at = (at, run, owner) => { const e = { at, n: count++, run, owner }; agenda.push(e); return e }
  world.drop = gone => { agenda = agenda.filter(e => e !== gone && e.owner !== gone) }
  world.next = () => first()?.at ?? Infinity
  function ring(e) {
    agenda = agenda.filter(x => x !== e)
    const now = Math.max(world.now, e.at)
    world.now = now
    aside++
    try { e.run() } catch (x) { if (!(x instanceof Died && x.service === e.owner)) throw x } finally { aside--; world.now = now }
  }
  /** The clock moves on to then, and everybody whose time comes meanwhile gets a turn. */
  world.passTo = until => {
    let same = 0 // how many in a row without any time in between
    if (!aside) for (let e = first(); e && e.at <= until; e = first()) {
      same = e.at > world.now ? 0 : same + 1
      if (same > ENOUGH) throw new Error('Something here starts itself again and again without a pause, so the clock never moves on')
      ring(e)
    }
    world.now = Math.max(world.now, until)
  }
  /** Lets things happen until it's `ready`, or until patience ends. Gives back whether it is. */
  world.waitUntil = (ready, patience = HOUR) => {
    const until = world.now + patience
    while (!ready()) {
      const e = first()
      if (!e || e.at > until) { if (patience < HOUR) world.now = until; return false }
      ring(e)
    }
    return true
  }

  // ---- Services ----
  /**
   * @param make  starts the service. It gives back { handle(request), stop() }, and stop() what a new start needs.
   *              handle answers with { status, headers, text }.
   */
  world.add = (name, make) => {
    const service = { name, up: false, slow: 0, lose: 0, dies: null, dark: false, during: null, inside: 0, app: null, kept: undefined, forget: null, url: `http://${name}:${PORT}`, make }
    services.set(name, service)
    return service
  }
  world.has = name => services.has(name)
  world.find = name => { const s = services.get(name); if (!s) throw new Error(`There is no service called ${name}`); return s }
  world.start = async name => {
    const s = world.find(name)
    if (s.up) return
    s.dark = false
    await s.leaving
    s.gone = new Promise(done => { s.leave = done })
    s.app = await s.make(s.kept)
    s.up = true
    if (s.app.ticks) await world.forward(50)
  }
  /** It goes: politely, so that it may finish what it's doing, or because it `died`. */
  function pull(s, died) {
    if (!s.up) return
    s.up = false
    if (died) world.drop(s.name)
    const { app } = s
    s.app = null
    s.leaving = Promise.resolve(app.stop(died)).then(kept => { s.kept = kept })
    world.drop(s.name)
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
  /** Its computer has no power any more. It can’t say goodbye, and it can’t even say that nobody is there. */
  world.unplug = async name => { const s = world.find(name); pull(s, true); s.dark = true; await s.leaving }

  // ---- One question ----
  function begin(from, target, { method = 'GET', headers = {}, body }) {
    const url = new URL(target)
    const path = url.pathname + url.search
    const call = { id: calls.length + 1, from, to: url.hostname, method, path, headers, body: body ?? '', at: world.now }
    const s = services.get(url.hostname)
    const here = s && Number(url.port || 80) === PORT
    call.to = here ? s.name : url.host
    calls.push(call)
    call.hushed = Boolean(murmurs?.test(`${method} ${path}`))
    if (!call.hushed) note({ kind: 'ask', id: call.id, from, to: call.to, text: `${method} ${path}`, body: reads(call.body) })
    if (!here) return end(call, { fail: s || ['localhost', '127.0.0.1'].includes(url.hostname) ? 'off' : 'unknown' })
    if (!s.up) return s.dark ? Object.assign(call, { service: s }) : end(call, { fail: 'off' })
    if (s.inside >= CIRCLE) throw (world.circle = new Error(`${s.name} is asked again and again before it can answer: ${[...new Set(calls.slice(-6).map(c => c.from))].join(' asks ')} asks ${s.name}. Somebody has to answer without asking.`))
    const plan = services.get(from)?.dies
    if (plan?.asking === s.name && (!plan.path || path.startsWith(plan.path)) && (!plan.method || plan.method === method)) call.dies = plan.before ? 'before' : 'after'
    call.service = s
    return call
  }
  function end(call, { fail, reply }) {
    if (call.fail || call.reply) return call // Whoever asked has given up already.
    if (reply && call.method === 'HEAD') reply = { ...reply, text: '' }
    Object.assign(call, { fail, reply, ms: world.now - call.at })
    if (!call.hushed) note({ kind: fail === 'dark' ? 'late' : fail ?? 'reply', id: call.id, from: call.to, to: call.from, text: reply ? String(reply.status) : '', ...(reply && { body: reads(reply.text), bad: reply.status >= 400 }), ms: call.ms })
    return call
  }
  /** The one who asks goes out in the middle of it. */
  function die(call) {
    const s = world.find(call.from)
    s.dies = null
    pull(s, true)
    note({ kind: 'dies', from: s.name })
  }
  world.die = name => die({ from: name })
  const isLost = s => { if (!s.lose) return false; s.lose--; return true }

  /** What a check wants to happen while somebody is still busy with an answer. */
  world.meanwhile = []
  const happens = s => { const { during } = s; s.during = null; const work = during?.(); world.meanwhile.push(work); return work }

  /**
   * One question in Java. Gives back a call with a `reply`, or with a `fail`: off, unknown, dark, late or lost.
   * @param limit  how long to wait for the answer, in milliseconds
   * @param knock  how long to wait until somebody picks up at all
   */
  world.askNow = (from, target, request, limit = Infinity, knock = Infinity) => {
    const call = begin(from, target, request)
    if (call.fail) return call
    const { service: s } = call
    const began = world.now
    if (s.dark) {
      world.now = began + Math.min(limit, knock, GIVES_UP)
      return end(call, { fail: Math.min(limit, knock) >= GIVES_UP ? 'off' : knock < limit ? 'dark' : 'late' })
    }
    if (call.dies === 'before') { die(call); throw new Died(from) }
    let reply = null
    s.inside++
    try { if (s.during) happens(s); reply = s.app.handle(call) } catch (e) { if (!(e instanceof Died && e.service === s.name)) throw e } finally { s.inside-- }
    if (call.dies) { die(call); throw new Died(from) }
    const took = world.now - began + TRIP + s.slow
    if (took <= limit) world.passTo(began + took); else world.now = began + limit
    if (took > limit) return end(call, { fail: 'late' })
    return end(call, !reply || isLost(s) ? { fail: 'lost' } : { reply })
  }

  /** The same in JavaScript. `signal` can end the waiting, but not the work. */
  world.askLater = async (from, target, request, signal) => {
    const call = begin(from, target, request)
    if (call.fail) return call
    const { service: s } = call
    if (s.dark) return end(call, { fail: 'off' })
    if (call.dies === 'before') { die(call); return NEVER() }
    const work = (async () => {
      s.inside++
      world.open++
      let reply
      try {
        if (s.during) await happens(s)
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
