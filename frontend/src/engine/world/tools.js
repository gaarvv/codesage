// What checks can do with several services: switch them off, slow them down,
// lose their answers, and look at what they said to each other.
import { listener } from '../sse.js'
import { scripted } from './peers.js'

const YOU = 'you'
const parse = ({ text, headers }) => { if (text === '' || text === undefined) return undefined; if (!/json/.test(headers['content-type'] ?? '')) return text; try { return JSON.parse(text) } catch { return text } }

/**
 * @param trace gets every request, to show next to a failed check
 * @param words puts an exception that nobody caught into words
 * @param spot  finds the line of the learner's code that it leads to (see spotOf in sources.js)
 */
export function worldTools(world, trace, words = e => String(e?.message ?? e), spot = () => undefined) {
  /** Time goes by. Whatever is said in a topic is heard at once, and what fails there may come again meanwhile. */
  async function pass(ms) {
    const end = world.now + ms
    await world.kafka?.settle(ms)
    await world.forward(end - world.now)
    await world.kafka?.settle(0)
  }
  const first = () => { world.hear?.forEach(f => f()); return world.thrown.splice(0)[0]?.error }
  const told = () => { const error = first(); return error && words(error) }
  /** The same for the trace, where it's called `thrown` or `upset`. */
  const note = name => { const error = first(); return { [name]: error && words(error), ...(error && { spot: spot(error) }) } }
  async function knock(name, method, url, { body, rawBody, headers = {} } = {}) {
    const s = world.find(name)
    const sent = rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
    const before = world.now
    told() // What was before belongs to something else.
    const around = world.meanwhile
    const mine = (world.meanwhile = [])
    let asked
    try { asked = world.run(() => world.ask(YOU, `${s.url}${url}`, { method, headers: { ...(sent !== undefined && { 'content-type': 'application/json' }), ...headers }, body: sent })) } finally { world.meanwhile = around }
    const call = await asked
    await Promise.all(mine)
    if (world.clock) await world.clock.calm() // What it left running gets its turn too.
    if (world.circle) throw world.circle
    const { reply, fail } = call
    const out = { status: reply?.status ?? 0, body: reply && parse(reply), headers: reply?.headers ?? {}, ms: world.now - before, fail, line: reply?.line }
    trace.push({ method, url, body: body ?? rawBody, headers, at: name, status: out.status, reply: fail ? { off: `${name} is off`, lost: `${name} went away before it could answer` }[fail] : out.body, ...note('thrown') })
    return out
  }
  const some = async (what, name, work) => { trace.push({ call: `${what} ${name}` }); return work() }
  const kafka = world.kafka
  const t = {
    http: (...a) => knock(world.front, ...a),
    at: name => ({ http: (...a) => knock(name, ...a), listen: listener((...a) => knock(name, ...a), trace) }),
    /** Somebody opens a page that stays open: see sse.js. */
    listen: (...a) => listener((...b) => knock(world.front, ...b), trace)(...a),
    now: () => world.now,
    /** Where a service can be reached. In a check, never write it down yourself: outside the browser, it’s another one. */
    address: name => world.find(name).url,
    forward: ms => some('time passes:', ms < 90_000 ? `${ms / 1000} second${ms === 1000 ? '' : 's'}` : `${Math.round(ms / 60_000)} minutes`, () => pass(ms)),
    // ---- Trouble ----
    stop: (...names) => Promise.all(names.map(n => some('stop', n, async () => { world.note({ kind: 'stops', from: n }); await (n === 'kafka' ? kafka : world).stop(n) }))),
    start: async (...names) => { for (const n of names) await some('start', n, async () => { world.note({ kind: 'starts', from: n }); await (n === 'kafka' ? kafka : world).start(n) }) },
    unplug: async name => some('no more power for', name, async () => { world.note({ kind: 'stops', from: name }); await world.unplug(name) }),
    restart: async name => { await t.stop(name); await t.start(name) },
    /** Somebody has thrown its data away. It starts with nothing, and hears every event again. */
    wipe: async name => { trace.push({ call: `${name} loses its data, and starts again with nothing` }); world.note({ kind: 'wiped', from: name }); await world.wipe(name); await world.start(name); if (await kafka.settle()) trace.push({ call: 'every event is told again', ...note('upset') }) },
    slow: (name, ms) => { trace.push({ call: ms ? `${name} takes ${ms / 1000} s to answer` : `${name} is quick again` }); world.find(name).slow = ms },
    lose: (name, count = 1) => { trace.push({ call: count ? `${name} does its work, but its answer gets lost${count === Infinity ? ', every time' : count > 1 ? `, ${count} times` : ''}` : `the answers of ${name} arrive again` }); world.find(name).lose = count },
    /**
     * The next time somebody asks `name`, these requests come before it answers, one after the other. Gives back a list
     * in which their replies stand afterwards: const [other] = t.during('stock', () => t.http('GET', '/b')) is too early,
     * so keep the list, send the request that asks stock, and then look into it.
     */
    during(name, ...works) {
      const replies = []
      world.find(name).during = () => { trace.push({ call: `while ${name} is still thinking about its answer:` }); return Promise.all(works.map((w, i) => w().then(r => { replies[i] = r }))) }
      return replies
    },
    dies: (name, plan) => { trace.push({ call: `${name} will die ${plan.telling ? `just before it says something in ${plan.telling}` : `while it asks ${plan.asking}`}` }); world.find(name).dies = plan },
    // ---- What they said ----
    calls: (to, wanted = '') => world.calls.filter(c => c.to === to && `${c.method} ${c.path}`.startsWith(wanted)).map(c => ({ from: c.from, method: c.method, path: c.path, headers: c.headers, body: parse({ text: c.body, headers: { 'content-type': 'json' } }), status: c.reply?.status, fail: c.fail })),
    talk: world.talk,
    // ---- Events ----
    settle: async () => { const count = await kafka.settle(); if (count) trace.push({ call: 'the events arrive', ...note('upset') }) },
    events: topic => kafka.read(topic),
    /** How many partitions a topic has, or none at all. */
    partitions: async topic => kafka.topics.get(topic)?.length ?? 0,
    tell: async (topic, key, value, headers = {}) => { trace.push({ call: `an event in ${topic}: ${key}` }); kafka.send(YOU, topic, { key: key === null ? null : String(key), value: typeof value === 'string' || value === null ? value : JSON.stringify(value), headers: { ...headers } }) },
    /** The last events come once more, as they do after a crash. Gives back what a listener didn’t catch, in words. */
    again: async (name, topic, count = 1) => { trace.push({ call: `${name} gets the last events of ${topic} once more` }); kafka.groupsOf(name).forEach(g => kafka.back(g, topic, count)); await kafka.settle(); return told() },
    replay: async (name, topic) => { trace.push({ call: `${name} reads ${topic} from the beginning` }); kafka.groupsOf(name).forEach(g => kafka.replay(g, topic)); await kafka.settle(); return told() },
    /** Another service, which answers what the check says. */
    async service(name, routes) {
      const s = world.services.get(name) ?? world.add(name, () => scripted(routes))
      if (s.up) await world.stop(name)
      s.make = () => scripted(routes)
      await world.start(name)
      return { url: s.url, get calls() { return t.calls(name) }, stop: () => t.stop(name), start: () => t.start(name), slow: ms => t.slow(name, ms), lose: count => t.lose(name, count) }
    },
  }
  return t
}
