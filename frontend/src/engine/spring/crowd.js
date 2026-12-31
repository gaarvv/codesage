// Two requests at the same moment. The second one is let in before each question that the first one asks
// the database, and before the first one's changes count: once for every such step, each time in a fresh app.
// What isn't certain yet, the second one doesn't see. Rows that the first one has changed or locked are not
// for it, so it waits, and goes on when the first one is done. That's how a real database does it.
import { Stuck } from '../java/turns.js'
import { PATIENCE, together as say, verdict } from '../turns.js'
import { Later } from './pool.js'

const MOST = 5000 // Questions of one request. More means that it never ends.

function follow({ store, rt }, stop, guest) {
  let who = 0
  let steps = 0 // of the first
  let ticks = 0 // of the second
  let came = false
  const has = [new Set(), new Set()]
  const seen = { line: null, stuck: null, dead: null }
  let again = null // the second one's way back to where it got stuck

  return {
    seen,
    get who() { return who },
    get came() { return came },
    /** `at` says where it is, if that's no line of the program. */
    step(at) {
      if (who) {
        if (++ticks > MOST) throw new Stuck()
        if (again?.at === ticks) { store.putBack(again.shot); again = null }
        return
      }
      if (came || steps++ !== stop) return
      came = true
      const { line } = rt
      seen.line = at ?? line
      const show = store.hideOpen()
      seen.before = store.snapshot()
      who = 1
      try { guest() } finally { who = 0; show(); rt.line = line }
    },
    took(at) {
      has[who].add(at)
      // The first one wants what the second has, and that one waits for the first.
      if (!who && seen.stuck?.has.has(at)) { seen.dead = [rt.line, seen.stuck.line]; throw new Stuck() }
    },
    wait(at) {
      seen.stuck = { at: ticks, line: rt.line, wants: at, has: new Set(has[1]) }
      throw new Stuck()
    },
    /** The second one once more, up to where it got stuck. From there on, it sees what the first one has done. */
    goOn(run) {
      const shot = store.snapshot()
      store.putBack(seen.before)
      again = { at: seen.stuck.at, shot }
      who = 1
      ticks = 0
      try { run() } finally { who = 0 }
    },
    /** The second one comes after the first. */
    after(run) { who = 1; try { run() } finally { who = 0 } },
  }
}

/**
 * @param fresh  starts the app anew: { app, rt, t, trace }
 * @param where  a line of the program in words
 * @param trace  gets what was sent in the order that went wrong
 */
export const atOnce = ({ fresh, where, trace }) => async ({ start = () => {}, callers, judge }) => {
  const names = callers.map(c => c[0])
  const until = performance.now() + PATIENCE
  let orders = 0
  const place = line => (typeof line === 'string' ? line : where(line))

  /** Plays one order, and gives back whether that step was there. `stop` is -1 for: one after the other. */
  async function play(first, stop) {
    const { app, rt, t, trace: own } = await fresh()
    await start(t)
    own.length = 0
    const [a, b] = [names[first], names[1 - first]]
    const replies = []
    const call = i => { replies[i] = callers[i][1](t) }
    const second = () => call(1 - first)
    const turns = follow({ store: app.db.store, rt }, stop, () => { try { second() } catch (e) { if (!(e instanceof Stuck)) throw e } })
    app.db.store.turns = turns
    const { seen } = turns
    const fail = message => { trace.push(...own); throw Object.assign(new Error(message), { settled: true }) }
    try {
      try { call(first) } catch (e) { if (!(e instanceof Stuck)) throw e }
      if (stop >= 0 && !turns.came) return false
      if (seen.dead) fail(say.rows(a, b, ...seen.dead.map(place)))
      if (stop < 0) turns.after(second)
      else if (seen.stuck) turns.goOn(second)
    } finally { app.db.store.turns = null }
    orders++
    const story = stop < 0 ? say.inTurn(a, b) : seen.stuck ? say.waited(a, b, place(seen.line), place(seen.stuck.line)) : say.between(a, b, place(seen.line))
    const results = await Promise.all(replies)
    const complaint = await verdict({ results, thing: t, judge, story })
    if (complaint) fail(complaint)
    return true
  }

  const open = [0, 1]
  for (const first of open) await play(first, -1)
  for (let stop = 0; open.length && performance.now() < until; stop++) {
    for (const first of [...open]) if (!await play(first, stop)) open.splice(open.indexOf(first), 1)
  }
  trace.push({ call: `${names.join(' and ')}, at the same moment`, gave: `the right outcome, in all ${orders} orders` })
}

/**
 * Sends a request, and while it waits for something slow, the others, one after the other.
 * Gives back all the replies. Whoever needs what the first one keeps waits as long as in a real app.
 */
export const meanwhile = ({ rt, send }) => async (first, others) => {
  const replies = []
  const late = []
  let next = 0
  rt.whileWaiting = ms => { // If one of the others waits as well, the rest come while both are waiting.
    const before = rt.wakes
    while (next < others.length) {
      const i = next++
      rt.wakes = rt.now() + ms
      try { replies[i + 1] = send(...others[i]) } catch (e) { if (!(e instanceof Later)) throw e; late.push(i) }
    }
    rt.wakes = before
  }
  try { replies[0] = send(...first) } finally { rt.whileWaiting = null }
  while (next < others.length) late.push(next++)
  for (const i of late) replies[i + 1] = send(...others[i])
  return replies
}
