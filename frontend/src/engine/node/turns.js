// Two callers at the same moment, in JavaScript. Only one piece of code runs at a
// time here, so others can only come in where somebody waits. All that waiting ends
// in timers. While two callers are played, each short timer is a gate that stays
// shut until we open it, so every order can be tried: the simplest ones first.
import { outcome, PATIENCE, together as say, verdict } from '../turns.js'

const FOREVER = 1000 // Milliseconds. A timer this long is meant for later, such as the end of a hold.
const SLOW = 100 // Whoever waits this long may not keep others out.
const MOST = 200 // orders
const MOVES = 300 // in one order
const AGAIN = 10 // Whoever stops this often at the same place is waiting for the other one.

/** Lets everything run that doesn't have to wait. */
const settle = () => new Promise(done => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); done() }; port2.postMessage(null) })

/** A clock for one program. Until `hold` is called, short timers don't take any time at all. */
export function createGates(placeOf) {
  let shut = []
  let last = 0
  let holding = false
  let working = 0
  return {
    clock: {
      /** Something real that takes a moment, such as a query. It isn’t waiting for anybody. */
      async busy(work) { working++; try { return await work } finally { working-- } },
      setTimeout(fn, ms = 0, ...args) {
        const gate = { id: ++last, ms: Number(ms) || 0, open: () => fn(...args), place: holding ? placeOf(new Error()) : null, owner: null }
        shut.push(gate)
        if (!holding && gate.ms <= FOREVER) settle().then(() => { if (shut.includes(gate) && !holding) { shut.splice(shut.indexOf(gate), 1); gate.open() } })
        return gate.id
      },
      clearTimeout(id) { shut = shut.filter(g => g.id !== id) },
    },
    /** Lets everything run that doesn’t have to wait for a gate. */
    async settle() { do await settle(); while (working) },
    hold() { holding = true },
    release() { holding = false; for (const g of shut.filter(g => g.ms <= FOREVER)) { shut.splice(shut.indexOf(g), 1); settle().then(g.open) } },
    /** Resolves when nothing has happened for a while, although nobody has to wait for a timer. */
    async quiet() { for (let calm = 0, rounds = 0; calm < 4 && rounds < 500; calm++, rounds++) { await new Promise(r => { setTimeout(r, 1) }); if (shut.some(g => g.ms <= FOREVER)) calm = 0 } },
    get shut() { return shut.filter(g => g.ms <= FOREVER) },
    open(gate) { shut.splice(shut.indexOf(gate), 1); gate.open() },
    add(gate) { shut.push({ id: ++last, ms: 0, place: null, ...gate }) },
  }
}

const WAITS = Symbol('waits for the other one')
/** What happened. Each move has its owner, and where they stopped again: a place, null for done, or WAITS. */
function tell(moves, names) {
  const legs = []
  for (const m of moves) { if (legs.at(-1)?.owner === m.owner) legs.at(-1).next = m.next; else legs.push({ ...m }) }
  const [one, two, ...rest] = legs
  const [a, b] = [names[one.owner], names[1 - one.owner]]
  if (!two || (!rest.length && one.next === null)) return say.inTurn(a, b)
  const end = (next, too = '') => (next === WAITS ? `had to wait${too}` : next ? `got to ${next}` : 'was done')
  const start = `${one.next === WAITS ? `${a} had to wait` : `${a} was at ${one.next ?? 'the end'}`} when ${b} came, and ${end(two.next)}.`
  if (!rest.length) return start
  if (rest.length > 3) return `${start} After that they took turns: ${rest.map(l => `${names[l.owner]} ${end(l.next)}`).join(', ')}.`
  return `${start} ${rest.map(l => `Then ${names[l.owner]} went on${l.next ? `, and ${end(l.next, ' too')}` : ''}.`).join(' ')}`
}

/**
 * @param fresh  starts the program anew with this clock: { t, driver, trace, tell, stop }
 * @param place  where in the learner's code an error was made, in words, or null
 * @param trace  gets what was done in the order that went wrong
 */
export const nodeTurns = ({ fresh, place, trace }) => async ({ start, callers, judge }) => {
  const names = callers.map(c => c[0])
  const until = performance.now() + PATIENCE

  /**
   * Plays one order. `plan` says at which move to do something else than usual:
   * move -> which of the open gates. Usually, whoever is busy goes on.
   * With `slowly`, the first one waits for something slow until the second is done.
   */
  async function play(plan, slowly = null) {
    const gates = createGates(place)
    const { t, driver, tell: words, trace: own, stop } = await fresh(gates.clock)
    try {
      const thing = await start(t)
      await gates.settle()
      const calls = []
      const ended = [false, false]
      const call = i => { calls[i] = (async () => callers[i][1](thing))(); calls[i].then(() => { ended[i] = true }, () => { ended[i] = true }) }
      gates.hold()
      for (const i of [0, 1]) gates.add({ owner: i, starts: true, open: () => call(i) })
      const moves = []
      const choices = []
      let busy = slowly ?? 0
      let again = 0
      let away = null // The slow thing that the first one waits for.
      for (;;) {
        let open = gates.shut
        if (slowly !== null) {
          away ??= open.find(g => g.owner === slowly && !g.starts && g.ms >= SLOW) ?? null
          open = open.filter(g => g !== away && (away || g.owner === slowly))
          if (away) busy = 1 - slowly
        }
        if (moves.length >= MOVES) break
        if (!open.length) { await new Promise(r => { setTimeout(r, 0) }); if (gates.shut.length !== (away ? 1 : 0) && slowly === null) continue; break }
        const next = again >= AGAIN && open.some(g => g.owner !== busy) ? 1 - busy : busy
        const usual = Math.max(0, open.findIndex(g => g.owner === next))
        choices.push({ usual, of: open.length })
        const gate = open[plan.get(moves.length) ?? usual]
        const before = new Set(gates.shut)
        busy = gate.owner
        const move = { owner: busy, next: null }
        moves.push(move)
        gates.open(gate)
        await gates.settle()
        // Whoever is done can't be waiting. If they let the other one in, the new gates are the other's.
        for (const g of gates.shut) if (!before.has(g)) { g.owner = ended[busy] ? 1 - busy : busy; if (g.owner === busy) move.next = g.place ?? 'a file that was given' }
        if (!move.next && !ended[busy]) move.next = WAITS
        const last = moves.at(-2)
        again = last?.owner === busy && last.next === move.next ? again + 1 : 0
      }
      const story = tell(moves, names)
      const fail = message => { trace.push(...own); throw Object.assign(new Error(message), { settled: true }) }
      if (slowly !== null) {
        if (away && !ended[1 - slowly]) fail(say.shutOut(names[slowly], names[1 - slowly], away.place ?? 'in a file that was given'))
        return null
      }
      if (!ended[0] && !ended[1]) fail(`Nobody can move any more: ${names.join(' and ')} wait for each other. ${say.HOW} ${story} If they each hold what the other one needs, always take the locks in the same order.`)
      const waits = ended.indexOf(false)
      if (waits >= 0) fail(`${names[waits]}’s call never ends. Did ${names[1 - waits]} keep a lock? Give it back in a finally block, so that it also happens after an error. ${say.HOW} ${story}`)
      gates.release()
      const results = await Promise.all([0, 1].map(i => outcome(calls[i], names[i], driver.refused, words)))
      const complaint = await Promise.race([verdict({ results, thing, judge: (r, x) => judge(r, x, t), story }), gates.quiet().then(() => `Whoever comes next waits for ever. Did ${names.join(' or ')} keep a lock? Give it back in a finally block, so that it also happens after an error. ${say.HOW} ${story}`)])
      if (complaint) fail(complaint)
      return choices
    } finally { stop() }
  }

  const plans = [new Map(), new Map([[0, 1]])]
  let orders = 0
  while (plans.length && orders < MOST && performance.now() < until) {
    const plan = plans.shift()
    const choices = await play(plan)
    orders++
    if (orders === 2) for (const i of [0, 1]) await play(new Map(), i)
    const from = Math.max(-1, ...plan.keys()) + 1
    for (let move = Math.max(1, from); move < choices.length; move++) for (let i = 0; i < choices[move].of; i++) if (i !== choices[move].usual) plans.push(new Map([...plan, [move, i]]))
    plans.sort((a, b) => a.size - b.size)
  }
  trace.push({ call: `${names.join(' and ')}, at the same moment`, gave: `the right outcome, in all ${orders} orders` })
}
