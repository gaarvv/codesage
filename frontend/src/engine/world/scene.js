// What a check, or the window beside the editor, does with a world of services. Both languages use this.
import { assert } from '../node/project.js'
import { tools } from '../objects.js'
import { redisTools } from '../redis/tools.js'
import { exceptThrown } from '../sources.js'
import { keepLines } from '../sse.js'
import { homeOf } from './make.js'
import { worldTools } from './tools.js'

const RUNS = new Set(['make', 'call', 'read', 'shake']) // These may wait for something, so time has to pass.

/**
 * Everything a check gets.
 * @param objectsOf gives the driver for the classes of one running service (see objects.js)
 * @param redis     gives a client for Redis, made by a running service
 */
export function sceneOf({ world, level, trace, words, spot, objectsOf, redis }) {
  /** A service can be started anew, and then it has other classes and other objects. */
  function driverFor(name) {
    let app
    let driver
    const now = () => {
      const s = world.find(name)
      if (s.up && s.app !== app) { app = s.app; driver = objectsOf(app, name) }
      if (!driver) throw new Error(`${name} is off`)
      return driver
    }
    return new Proxy({}, { get: (_, key) => (...args) => (RUNS.has(key) ? world.run(() => now()[key](...args)) : now()[key](...args)) })
  }
  const made = new Map()
  const classesOf = name => { if (!made.has(name)) made.set(name, tools(driverFor(name), trace)); return made.get(name) }
  const home = homeOf(level)
  const own = classesOf(home)
  const t = worldTools(world, trace, words, spot)
  return {
    ...t, ...own, assert, logs: world.logs,
    at: name => ({ ...classesOf(name), ...t.at(name) }),
    redis: redisTools(world.redis, async () => { const client = await redis(world.find(home).app); own.called(client, 'redis'); return client }),
  }
}

/** What to say about a check that failed in a world: the complaint, and what a service didn't catch. */
export function complaintIn(trace, message) {
  const last = trace.at(-1)?.thrown
  if (last) return last
  const upset = trace.findLast(s => s.upset)?.upset
  return upset ? `${message.replace(/([^.!?])$/, '$1.')} ${upset}` : message
}

const SLOW = 5000 // A service that is slow takes this long.
const IDLE = 60_000

/** A world that keeps running, for the window beside the editor. */
export function playIn(world, words, spot = () => undefined) {
  let turn = Promise.resolve()
  const lines = keepLines()
  /** One thing after the other, so that the drawing shows one click at a time. */
  const alone = work => { const mine = turn.then(work); turn = mine.catch(() => {}); return mine }
  async function shown(work) {
    world.talk.length = 0
    const now = Date.now()
    const gap = Math.max(0, now - world.now)
    // After a long break, nobody makes up for every round of a timer. Java knows how to skip, JavaScript only gets a minute.
    if (!world.clock) for (const s of world.services.values()) s.app?.skipTo?.(now)
    await world.forward(world.clock ? Math.min(IDLE, gap) : gap)
    world.now = Math.max(world.now, Date.now())
    await world.kafka.settle()
    await world.clock?.calm()
    const meanwhile = world.talk.splice(0) // What they did by themselves since the last time, because of a timer.
    world.thrown.length = 0
    const began = world.now
    const out = await work()
    const ms = world.now - began
    await world.kafka.settle()
    await world.clock?.calm()
    world.hear?.forEach(f => f())
    const [first] = world.thrown.splice(0)
    return { ...out, ms, meanwhile, talk: world.talk.slice(), logs: exceptThrown(world.logs.splice(0), first), thrown: first && words(first.error), spot: first && spot(first.error), states: states() }
  }
  const states = () => Object.fromEntries([...world.services.values()].map(s => [s.name, !s.up ? 'off' : s.slow ? 'slow' : 'on']))
  return {
    states,
    ask: ({ method, url, headers, body, line, left }) => alone(() => shown(async () => {
      if (left) { lines.leave(left); return {} }
      if (line) return lines.look(line)
      const { reply } = await world.run(() => world.ask('browser', `${world.find(world.front).url}${url}`, { method, headers, body }))
      if (reply?.line) { const { line: begun, ...rest } = reply; return { ...rest, ...(/event-stream/.test(headers?.accept) && lines.keep(begun)) } }
      return reply ?? { status: 502, headers: { 'content-type': 'text/plain' }, text: `${world.front} doesn’t answer` }
    })),
    flip: ({ service, state }) => alone(() => shown(async () => {
      const s = world.find(service)
      s.slow = state === 'slow' ? SLOW : 0
      if (state === 'empty') { world.note({ kind: 'wiped', from: service }); await world.wipe(service); return world.start(service) }
      if (s.up === (state === 'off')) world.note({ kind: s.up ? 'stops' : 'starts', from: service })
      if (state === 'off') await world.stop(service); else await world.start(service)
    })),
  }
}
