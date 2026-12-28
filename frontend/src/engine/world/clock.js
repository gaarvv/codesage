// The clock for JavaScript. As long as something is going on, it stands still.
// Once everybody waits, it jumps to the next timer. So nobody really has to
// wait for a slow service, and every check takes the same course each time.
const LONG = 10 * 60_000 // Nobody waits longer than that.
const tick = () => new Promise(done => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); done() }; port2.postMessage(null) })

export const createClock = world => {
  let timers = []
  let last = 0
  let working = 0
  const waiting = new Set()
  let going = false
  const add = (fn, ms, args, every) => { const t = { id: ++last, at: world.now + Math.max(1, Number(ms) || 0), fn: () => fn(...args), every: every && Math.max(1, Number(ms) || 0) }; timers.push(t); return t.id }
  /** Lets everything run that doesn't wait for a timer. */
  async function calm() { do { await tick(); await tick() } while (working) }
  const next = () => timers.reduce((a, b) => (!a || b.at < a.at ? b : a), null)
  function ring(t) {
    world.now = Math.max(world.now, t.at)
    if (t.every) t.at += t.every; else timers = timers.filter(x => x !== t)
    t.fn()
  }
  async function go() {
    going = true
    while (waiting.size) {
      await calm()
      if (!waiting.size) break
      const t = next()
      for (const w of [...waiting]) if (!t || t.at > w.from + LONG) { waiting.delete(w); w.stuck(new Error('This never ends. Something is awaited that never comes.')) }
      if (t && waiting.size) ring(t)
    }
    going = false
  }
  const clock = {
    setTimeout: (fn, ms, ...args) => add(fn, ms, args), setInterval: (fn, ms, ...args) => add(fn, ms, args, true),
    clearTimeout: id => { timers = timers.filter(t => t.id !== id) },
    sleep: ms => new Promise(done => { add(done, ms, []) }),
    calm,
    /** Something real that takes a moment, such as a query. Time stands still for it. */
    async busy(work) { working++; try { return await work } finally { working-- } },
    /** Does this, and lets time pass until it's done. */
    drive(work) {
      return new Promise((resolve, reject) => {
        const w = { from: world.now, stuck: reject }
        waiting.add(w)
        const done = how => value => { waiting.delete(w); how(value) }
        ;(async () => work())().then(done(resolve), done(reject))
        if (!going) go()
      })
    },
    /** Lets this much time pass, and everything happen that happens until then. */
    async pass(ms) {
      const until = world.now + ms
      for (await calm(); next()?.at <= until; await calm()) ring(next())
      world.now = Math.max(world.now, until)
    },
  }
  clock.clearInterval = clock.clearTimeout

  // ---- What a program sees of it ----
  const class_ = (Real, change) => new Proxy(Real, change)
  clock.globals = {
    Date: class_(Date, { construct: (Real, args) => (args.length ? new Real(...args) : new Real(world.now)), apply: () => new Date(world.now).toString(), get: (Real, key) => (key === 'now' ? () => world.now : Reflect.get(Real, key)) }),
    AbortSignal: class_(AbortSignal, { get: (Real, key) => (key === 'timeout' ? ms => { const c = new AbortController(); add(() => c.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError')), ms, []); return c.signal } : Reflect.get(Real, key)) }),
    performance: { now: () => world.now - start },
  }
  const start = world.now
  return clock
}
