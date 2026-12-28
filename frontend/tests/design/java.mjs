// Drives real Java objects for the checks of the design course, through host/Objects.java.
import { assert } from '../../src/engine/node/project.js'
import { Problem, tools } from '../../src/engine/objects.js'
import { outcome, verdict } from '../../src/engine/turns.js'
import { NO_SECURITY, realRequest } from '../spring-boot/host.mjs'

/** A Java object, list or map, as host/Objects.java describes it. `id` is its number over there. */
class Held {}
const isObject = v => v !== null && typeof v === 'object'
const toJson = v => (v instanceof Held ? { $: v.id } : Array.isArray(v) ? v.map(toJson) : isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toJson(x)])) : v ?? null)

/** The same driver as in engine/spring/objects.js, but with the real thing behind it. */
export function driverFor(ask) {
  const known = new Map()
  let race = null // Collects calls instead of making them.
  const hold = v => {
    if ('plain' in v) return v.plain
    if (!known.has(v.id)) known.set(v.id, new Held())
    return Object.assign(known.get(v.id), v, v.list && { list: v.list.map(hold) }, v.map && { map: v.map.map(([k, x]) => [k, hold(x)]) }, v.values && { values: Object.fromEntries(Object.entries(v.values).map(([k, x]) => [k, hold(x)])) })
  }
  const settle = reply => {
    if (reply.problem) throw new Problem(reply.problem)
    if (reply.refused) throw Object.assign(new Error(`${reply.refused.type}: ${reply.refused.message}`), { refused: reply.refused })
    return hold(reply.value)
  }
  const go = async wish => {
    if (!race) return settle(await ask(wish))
    return new Promise((done, fail) => { race.push({ wish, settle: reply => { try { done(settle(reply)) } catch (e) { fail(e) } } }) })
  }
  return {
    make: (name, args) => go({ do: 'make', name, args: toJson(args) }),
    statics: of => ({ of }),
    call: (object, name, args) => go({ do: 'call', name, args: toJson(args), ...(object instanceof Held ? { on: object.id } : object) }),
    read: (object, name) => go({ do: 'read', on: object.id, name }),
    view: v => (!(v instanceof Held) ? { plain: v ?? null } : v.list ? { list: v.list } : v.map ? { map: v.map } : { type: v.type, keys: Object.keys(v.values), get: k => v.values[k], open: true }),
    shake: async v => { const { problem } = await ask({ do: 'shake', on: v.id }); if (problem) throw new Error(problem) },
    exposed: v => v.exposed && [v.exposed, 'Others can write it.'],
    refused: e => e.refused ?? null,
    tell: e => e.message,
    collect(calls) { race = calls },
    template: port => go({ do: 'redis', port }),
  }
}

/** Everything a check gets to work with. `home` is the package of the classes, and `redis` a real one if they want it. */
export function realJava(jvm, home, { rounds, patience, pages, redis }) {
  const ask = async wish => JSON.parse(await jvm.start(JSON.stringify(wish)))
  const settings = [NO_SECURITY, ...(pages ? [`--spring.web.resources.static-locations=file:${pages}/`] : []), ...(redis ? [`--spring.data.redis.port=${redis.port}`] : [])]
  /** Starts the app when somebody asks it something. `delays` holds back the next requests by so many milliseconds. */
  const app = delays => {
    let running
    const start = async () => {
      const said = await jvm.start(home, ...settings)
      if (!said.startsWith('port')) throw new Error(said)
      return realRequest(said.slice(5), home)
    }
    return async (...args) => {
      const later = delays.shift()
      const request = await (running ??= start())
      if (later) await new Promise(done => { setTimeout(done, later) })
      return request(...args)
    }
  }
  const fresh = async () => {
    await redis?.fresh()
    await ask({ do: 'begin', home })
    const driver = driverFor(ask)
    const delays = []
    const http = app(delays)
    const own = redis?.tools(() => driver.template(redis.port))
    return { driver, delays, t: { ...tools(driver), assert, http, request: http, together, redis: own } }
  }

  /** Two real threads, again and again. Each round has its own objects. In a build, it's two requests, and each round has its own app. */
  async function together({ start, callers, judge }) {
    const until = performance.now() + patience
    for (let round = 1; round <= rounds && performance.now() < until; round++) {
      const { driver, t, delays } = await fresh()
      const thing = await start(t)
      const by = Math.random() < 0.3 ? 0 : Math.random() * 20
      delays.push(...(Math.random() < 0.5 ? [0, by] : [by, 0]))
      const calls = []
      driver.collect(calls)
      const going = callers.map(([, call]) => (async () => call(thing))())
      driver.collect(null)
      const byRequests = !delays.length
      delays.length = 0
      if (!byRequests) {
        if (calls.length !== 2) throw new Error('Each caller has to make one call, and at once')
        const { results, stuck, problem } = await ask({ do: 'race', calls: calls.map(c => c.wish) })
        if (stuck || problem) throw new Error(`${stuck ?? problem} (round ${round})`)
        calls.forEach((c, i) => c.settle(results[i]))
      }
      const got = await Promise.all(going.map((work, i) => outcome(work, callers[i][0], driver.refused, driver.tell)))
      const complaint = await verdict({ results: got, thing, judge: (r, x) => judge(r, x, t), story: `Two real ${byRequests ? 'requests' : 'threads'}, round ${round}.` })
      if (complaint) throw new Error(complaint)
      together.rounds = round
    }
  }
  return fresh().then(({ t }) => t)
}

/** What a program with a main method prints. */
export async function runMain(jvm, home, code) {
  const name = [...code.matchAll(/^(?:public )?class (\w+)[^\n]*\{(?:(?!^\}).*\n)*?\s+public static void main/gm)].at(-1)?.[1]
  await jvm.start(JSON.stringify({ do: 'begin', home }))
  const { said, problem, refused } = JSON.parse(await jvm.start(JSON.stringify({ do: 'main', name })))
  return said ?? `${problem ?? refused.type}`
}
