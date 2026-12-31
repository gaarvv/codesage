// Two callers at the same moment, in Java. The second one is let in at each step of
// the first where something shared is used, and runs to its end there: once for every
// step, each time in a fresh program. That finds what goes wrong between looking and
// doing. What no order shows, but real threads can still break, is found by looking
// which locks were held: two callers who use the same thing must have one in common.
import { JList, JMap, JSet, JView, Native, SHARED } from './values.js'
import { outcome, PATIENCE, together as say, verdict } from '../turns.js'

/** Stops a caller for good. No catch or finally of the learner's code gets to see it. */
export class Stuck extends Error {}

const TRIES = 50 // Whoever tries a lock this often in vain is waiting for it.
const MOST = 20_000 // Steps of the second caller. More means that it never ends.
const SLOW = 100 // Milliseconds. Whoever sleeps this long may not keep others out.
const CHANGES = /^(put|remove|clear|merge|compute|replace|sort|set|add|retain|push|pop|poll|offer|append|insert|delete|reverse$)/
const ATOMIC = /^Atomic|^LongAdder$/
/** Each command to Redis happens on its own. In between, others can come in. */
const REDIS = /^(StringRedisTemplate|(Value|Hash|List|Set|ZSet)Operations)$/
/** A view of a map, or a part of a list, is that map or list. */
const whole = v => (v instanceof JView || v instanceof JSet ? v.map : v instanceof JList && v.whole ? whole(v.whole) : v)
const isPlain = v => (v instanceof JMap ? !SHARED.has(v.type) : v instanceof JList ? v.type !== 'CopyOnWriteArrayList' : v instanceof Native && v.type === 'StringBuilder') && !v.guarded && !v.fixed

/** Follows both callers. `stop` is the step of the first one at which `guest` runs the second. */
function follow(rt, stop, guest) {
  let who = 0
  let steps = 0
  let came = false
  let gone = false // While a stuck caller is thrown out, the locks it has stay its own.
  const locks = new Map() // the lock -> who has it, and how: { by: [times, times], shared: [times, times] }
  const uses = new Map() // the object -> what in it -> [{ who, write, line, held }]
  const sets = new Map() // the map inside a set -> what the set is called
  const nested = [] // who took a lock while having others: { who, to, line, held }
  const tries = [0, 0]
  const makers = new Map() // a new object -> who made it, and how often they had given back a lock by then
  const given = [0, 0] // how often each caller has given back a lock
  let done = 0 // steps of the second caller
  const seen = { line: null, stuck: null, dead: null }

  function step() {
    if (who && ++done > MOST) wait(null)
    if (who || came || steps++ !== stop) return
    letIn()
  }
  function letIn() {
    came = true
    const { line } = rt
    seen.line = line
    who = 1
    try { guest() } finally { who = 0; gone = false; rt.line = line }
  }
  const lockOf = l => l.pair ?? l
  const stateOf = l => { const key = lockOf(l); if (!locks.has(key)) locks.set(key, { by: [0, 0], shared: [0, 0] }); return locks.get(key) }
  /** Whether somebody else keeps this caller out. Readers don't mind each other. */
  const isTaken = (l, places) => { if (l.type === 'Semaphore') return l.permits < places; const s = stateOf(l); const other = 1 - who; return s.by[other] > 0 || (!l.reads && s.shared[other] > 0) }
  const isWaitedFor = l => { const s = stateOf(l); return s.by[0] > 0 || (!l.reads && s.shared[0] > 0) }
  const take = (l, places = 1) => { const s = stateOf(l); s[l.reads ? 'shared' : 'by'][who] += places }
  /** Whoever has it keeps everybody else out. A Semaphore with two places doesn't. */
  const isAlone = l => l.type !== 'Semaphore' || l.most === 1
  const held = () => new Map([...locks].filter(([l, s]) => isAlone(l) && (s.by[who] || s.shared[who])).map(([l, s]) => [l, s.by[who] > 0]))

  /** Somebody can't go on without this lock. If the other one has just come in, it has to come back later. */
  function wait(lock) {
    if (who) seen.stuck = { line: rt.line, wants: lock, slow: seen.slowly }
    // The first one needs what the second has. If that one waits for the first, it's over for both.
    else if (seen.stuck?.wants && isWaitedFor(seen.stuck.wants)) {
      seen.dead = [rt.line, seen.stuck.line]
      // Who's short of a connection, if it isn't about two locks: the first one, or the second?
      seen.short = lock?.ofPool ? 0 : seen.stuck.wants.ofPool ? 1 : null
    }
    gone = true
    throw new Stuck()
  }
  /** People also make a lock of an AtomicBoolean that's true while somebody is busy. */
  function flag(target, name, args) {
    const wants = (name === 'compareAndSet' && args[0] === false && args[1] === true) || (name === 'getAndSet' && args[0] === true)
    if (wants && target.value === false) take(target)
    else if (wants && ++tries[who] > TRIES) wait(target)
    else if (name === 'set' && args[0] === false && stateOf(target).by[who]) stateOf(target).by[who]--
  }

  /** Nobody else can know an object before its maker has let them into something. That’s what the others are checked for. */
  const isPrivate = object => { const m = makers.get(object); return m?.who === who && m.given === given[who] }
  function use(object, key, write, plain) {
    if (!plain || object.ready === false || isPrivate(object)) return
    if (!uses.has(object)) uses.set(object, new Map())
    const all = uses.get(object)
    if (!all.has(key)) all.set(key, [])
    all.get(key).push({ who, write, line: rt.line, held: held() })
  }

  const entries = new Map() // a ConcurrentHashMap -> key -> its lock

  return {
    seen,
    /** The lock that a ConcurrentHashMap has for each of its keys. */
    entry(map, key) {
      if (!entries.has(map)) entries.set(map, new Map())
      const all = entries.get(map)
      if (!all.has(key)) all.set(key, { entry: true })
      return all.get(key)
    },
    made(object) { makers.set(object, { who, given: given[who] }) },
    at(object, key, write, decl) { step(); use(object, key, write, !decl?.mods?.has('volatile')) },
    call(target, kind, name, args) {
      if (REDIS.test(kind)) return void (name.startsWith('opsFor') || step())
      const object = whole(target)
      const isKnown = object instanceof JMap || object instanceof JList || (object instanceof Native && (ATOMIC.test(kind) || kind === 'StringBuilder'))
      if (!isKnown) return
      step()
      if (kind === 'AtomicBoolean') flag(target, name, args)
      if (target instanceof JSet && !target.view) sets.set(object, target.type)
      use(object, null, CHANGES.test(name) || (object.byUse && name.startsWith('get')), isPlain(object))
    },
    /** Whether this caller has the lock already. */
    has: lock => stateOf(lock).by[who] > 0,
    /** Whether the caller got in. It only doesn't if it would have to wait for itself. */
    enter(lock, places) {
      if (!lock.entry) step()
      if (isTaken(lock, places)) { if (lock.type === 'Semaphore' && !who && !stateOf(lock).by[1]) return false; wait(lock) }
      if (!lock.reads && isAlone(lock) && !stateOf(lock).by[who]) nested.push({ who, to: lockOf(lock), line: rt.line, held: [...held()].filter(([, alone]) => alone).map(([l]) => l) })
      take(lock, places)
      return true
    },
    /** The connections to the database work like a lock as well: whoever finds none has to wait until the other one is done. */
    holds: pool => take(pool),
    gives(pool) { if (!gone) { const { by } = stateOf(pool); by[by[who] ? who : 1 - who]-- } },
    without(pool) { if (stateOf(pool).by[1 - who] > 0) wait(pool) },
    tryEnter(lock, places) { step(); if (isTaken(lock, places)) { if (++tries[who] > TRIES) wait(lock); return false } take(lock, places); return true },
    /** Anybody may give back a place of a Semaphore, also somebody else's. */
    leave(lock, places = 1) {
      if (gone) return
      given[who]++
      const has = stateOf(lock)[lock.reads ? 'shared' : 'by']
      const mine = Math.min(places, has[who])
      has[who] -= mine
      has[1 - who] = Math.max(0, has[1 - who] - (places - mine))
    },
    /** Whoever waits for a signal gives the lock back completely. This says how often it was taken. */
    letGo(lock) { const s = stateOf(lock); const times = s.by[who]; s.by[who] = 0; return times },
    pause(ms) {
      if (who || came || steps++ !== stop) return
      seen.slowly = ms >= SLOW
      letIn()
    },
    /** A caller has finished. Whatever it still holds, it holds for ever. */
    done(caller) { if (!gone && [...locks].some(([l, s]) => l.type !== 'Semaphore' && (s.by[caller] || s.shared[caller]))) seen.kept ??= caller },
    get steps() { return steps },
    get came() { return came },
    second() { who = 1 },
    /** Two locks that both take, but each begins with the other one. Sooner or later, both wait for ever. */
    crossed() {
      for (const a of nested) for (const b of nested) {
        if (a.who < b.who && a.held.includes(b.to) && b.held.includes(a.to) && !a.held.some(l => b.held.includes(l))) return [a.line, b.line]
      }
      return null
    },
    /** Something that both use, one of them changes, and no lock they both take. */
    unguarded() {
      const share = (a, b) => [...a.held].some(([l, alone]) => b.held.has(l) && (alone || b.held.get(l)))
      for (const [object, parts] of uses) for (const [key, all] of parts) {
        for (const a of all) for (const b of all) if (a.who < b.who && (a.write || b.write) && !share(a, b)) return { object, key, a, b, set: sets.get(object) }
      }
      return null
    },
  }
}

/**
 * @param fresh  starts the program anew: { rt, t, driver, trace, tell }
 * @param where  a line of the program in words
 * @param trace  gets what was done in the order that went wrong
 */
export const javaTurns = ({ fresh, where, trace }) => async ({ start, callers, judge }) => {
  const names = callers.map(c => c[0])
  const until = performance.now() + PATIENCE
  let orders = 0
  let loose = null
  let crossed = null

  /** Plays one order, and gives back whether that step was there. `stop` is -1 for: one after the other. */
  async function play(first, stop) {
    const { rt, t, driver, tell, trace: own } = await fresh()
    const thing = await start(t)
    const [a, b] = [names[first], names[1 - first]]
    const calls = []
    const call = i => { const work = (async () => callers[i][1](thing))(); work.catch(() => {}); calls[i] = work }
    const turns = follow(rt, stop, () => { call(1 - first); turns.done(1) })
    rt.turns = turns
    try {
      call(first)
      if (turns.came || stop < 0) turns.done(0)
      if (stop < 0) { turns.second(); call(1 - first); turns.done(1) }
    } finally { rt.turns = null }
    if (stop >= 0 && !turns.came) return false
    const { seen } = turns
    const fail = message => { trace.push(...own); throw Object.assign(new Error(message), { settled: true }) }
    const story = stop < 0 ? say.inTurn(a, b) : say.between(a, b, where(seen.line))
    if (seen.dead && seen.short === 1) fail(say.circle(b, a, ...seen.dead.toReversed().map(where)))
    if (seen.dead) fail(say[seen.short === 0 ? 'circle' : 'stuck'](a, b, ...seen.dead.map(where)))
    if (seen.stuck?.slow) fail(say.shutOut(a, b, where(seen.line)))
    if (stop < 0 && seen.stuck && seen.kept === undefined) fail(`${b}’s call never ends (${where(seen.stuck.line)}). ${say.HOW} ${story}`)
    if (seen.kept !== undefined && (stop < 0 || !seen.stuck)) fail(`${say.kept(seen.kept ? b : a, 'Unlock in a finally block.')} ${say.HOW} ${story}`)
    if (seen.stuck) return true // The second one waits, and comes later. That's an order of its own.
    orders++
    const results = await Promise.all([0, 1].map(i => outcome(calls[i], names[i], driver.refused, tell)))
    const complaint = await verdict({ results, thing, judge: (r, x) => judge(r, x, t), story })
    if (complaint) fail(complaint)
    const lines = crossed ? null : turns.crossed()
    if (lines) crossed = say.crossed(a, b, ...lines.map(where))
    const found = loose ? null : turns.unguarded()
    if (found) loose = { ...found, names: [a, b] }
    return true
  }

  const open = [0, 1]
  for (const first of open) await play(first, -1)
  for (let stop = 0; open.length && performance.now() < until; stop++) {
    for (const first of [...open]) if (!await play(first, stop)) open.splice(open.indexOf(first), 1)
  }
  if (crossed) throw new Error(crossed)
  if (loose) {
    const { object, key, a, b, set, names: [x, y] } = loose
    const type = set ?? object.type
    const safe = set ? ', or use ConcurrentHashMap.newKeySet()' : object instanceof JMap ? ', or use a ConcurrentHashMap' : ''
    const [here, there] = [where(a.line), where(b.line)]
    if (key === null) throw new Error(`${x} and ${y} can both be in the same ${type} at once (${[...new Set([here, there])].join(' and ')}), and ${/^[AEIO]/.test(type) ? 'an' : 'a'} ${type} can lose things that way. Let everything that uses it take the same lock${safe}.`)
    const thing = typeof key === 'number' ? 'the array' : key
    const [writer, other, at, near] = a.write ? [x, y, here, there] : [y, x, there, here]
    throw new Error(`${writer} changes ${thing} (${at}) while ${other} can be using it (${near}), and nothing makes them take turns. Let everything that uses ${thing} take the same lock.`)
  }
  trace.push({ call: `${names.join(' and ')}, at the same moment`, gave: `the right outcome, in all ${orders} orders` })
}
