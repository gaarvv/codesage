// Sends an hour of traffic through a drawing, one request at a time.
//
// Each part has places. A request takes one for a random time around the part's
// average, or waits in line until one is free. Everything else follows from that:
// lines that grow without end, a cache that keeps the database quiet, and people
// who give up. An hour would be millions of requests, so of every minute only a
// short piece is played. The same drawing always gives the same hour.
import { can, PARTS } from './parts.js'
import { ofKind, partOf } from './drawing.js'

const MINUTES = 60
const SLICE = 0.2 // seconds that are played of each minute
const PATIENCE = 3 // seconds until somebody gives up
const CROWD = 1000 // requests that a server of normal size can have open at the same time
const HOP = 0.0005 // from one machine to the next
const TAKEOVER = 1.5 // seconds until a copy has taken over from its database
const LAG = 0.2 // seconds that a copy is behind
export const BREAKS_AT = 35
export const REPAIRED_AT = 45 // Only what belongs to somebody else: they have people for that.

/** Small, quick and good enough: the same numbers for the same seed, in every browser. */
function dice(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** What comes next, by time. */
class Agenda {
  #at = []; #what = []
  get size() { return this.#at.length }
  get next() { return this.#at[0] }
  add(time, what) {
    const [at, whats] = [this.#at, this.#what]
    let i = at.length
    at.push(time); whats.push(what)
    while (i > 0) {
      const up = (i - 1) >> 1
      if (at[up] <= time) break
      at[i] = at[up]; whats[i] = whats[up]
      i = up
    }
    at[i] = time; whats[i] = what
  }
  take() {
    const [at, whats] = [this.#at, this.#what]
    const first = whats[0]
    const [time, what] = [at.pop(), whats.pop()]
    const n = at.length
    if (n) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) break
        if (c + 1 < n && at[c + 1] < at[c]) c++
        if (at[c] >= time) break
        at[i] = at[c]; whats[i] = whats[c]
        i = c
      }
      at[i] = time; whats[i] = what
    }
    return first
  }
}

/** How busy each minute is: quiet at seven, full from twenty past until a quarter to eight. */
const evening = m => (m < 20 ? 0.35 + (0.65 * m) / 20 : m < 45 ? 1 : 1 - (0.45 * (m - 45)) / 15)

/** The time that `share` of a sorted list stays under. */
const under = (sorted, share) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)] : 0)

/**
 * @param drawing  { parts, tracks }
 * @param scene    { people, asks, things: { count, skew, kb }, distance, outside: { name, can, ms }, hot: { from, more } }
 *   people   how many requests come each second at the peak
 *   asks     what they want: { id, name, share, reads, writes, changes, file, later, work, readWork, writeWork }.
 *            `changes` writes over something that's there, `later` is work that nobody has to wait for.
 *   things   how many there are, how unequal they are in demand, and how big one of them is
 *   hot      something that everybody suddenly wants: from which minute, and how many more people that brings (1 is twice as many)
 * @param options  broken: a part that breaks, or the kind of it. The outside comes back after ten minutes. flat: no evening, always the peak.
 */
export function rushHour(drawing, scene, { broken, seed = 1, flat = false, slice = SLICE, minutes = MINUTES } = {}) {
  const { asks, things = { count: 1e6, skew: 1, kb: 1 }, distance = 40, hot } = scene
  const random = dice(seed * 7919 + 17)
  const agenda = new Agenda()
  const end = minutes * slice
  const breaksAt = Math.floor((BREAKS_AT / MINUTES) * minutes) * slice
  const repairedAt = Math.floor((REPAIRED_AT / MINUTES) * minutes) * slice
  let now = 0
  const minuteOf = time => Math.min(minutes - 1, Math.floor(time / slice))
  const shape = flat ? () => 1 : evening
  const extra = m => (hot && m >= hot.from ? hot.more : 0)
  const rateAt = m => scene.people * (shape(m) + extra(m))

  // ---- Parts ----
  class Part {
    constructor(part) {
      const { places = 1, ms = 1 } = PARTS[part.kind]
      const strong = (part.kind === 'copy' ? partOf(drawing, part.of)?.size : part.size) ?? 1
      Object.assign(this, part, { part, strong })
      this.places = part.kind === 'outside' ? Math.max(1, Math.round((scene.outside.can * scene.outside.ms) / 1000)) : places * strong
      this.mean = (part.kind === 'outside' ? scene.outside.ms : ms) / 1000
      this.busy = 0
      this.line = []
      this.head = 0
      this.isBroken = false
      this.open = 0 // for servers: requests that aren't answered yet
      this.turn = 0
      this.log = Array.from({ length: minutes }, () => ({ asked: 0, worked: 0, waiting: 0, hits: 0, wanted: 0, lost: 0 }))
      this.jobs = new Set()
    }
    get waiting() { return this.line.length - this.head }
    /** Does some work, and goes on with `then`, or with `lost` if the part breaks before it's done. */
    work(weight, then, lost) {
      const at = this.log[minuteOf(now)]
      at.asked++
      at.wanted += weight * this.mean
      if (this.isBroken) { at.lost++; return lost() }
      const job = { weight, then, lost, gone: false }
      if (this.busy < this.places) return this.#start(job)
      this.line.push(job)
    }
    #start(job) {
      this.busy++
      this.jobs.add(job)
      const time = -Math.log(1 - random()) * job.weight * this.mean
      this.log[minuteOf(now)].worked += time
      agenda.add(now + time, () => {
        if (job.gone) return
        this.jobs.delete(job)
        this.busy--
        if (this.head < this.line.length) {
          this.#start(this.line[this.head++])
          if (this.head > 5000) { this.line.splice(0, this.head); this.head = 0 }
        }
        job.then()
      })
    }
    /** From now on it does nothing, and whatever it was doing is lost. */
    breakDown() {
      const all = [...this.jobs, ...this.line.slice(this.head)]
      Object.assign(this, { isBroken: true, busy: 0, line: [], head: 0 })
      this.jobs.clear()
      for (const job of all) { job.gone = true; job.lost() }
    }
  }
  const parts = new Map(drawing.parts.map(p => [p.id, new Part(p)]))
  const behind = id => drawing.tracks.filter(([a]) => a === id).map(([, b]) => parts.get(b))
  const next = new Map(drawing.parts.map(p => [p.id, behind(p.id)]))
  const joined = (part, kind) => next.get(part.id).filter(p => p.kind === kind)
  const lanes = new Map(drawing.tracks.map(([a, b]) => [`${a} ${b}`, asks.map(() => new Float64Array(minutes))]))
  const travel = (from, to, lane) => { const l = lanes.get(`${from.id} ${to.id}`); if (l) l[lane][minuteOf(now)]++ }

  // ---- What people ask for ----
  // The most wanted things have the lowest numbers, as Zipf's law says: the tenth is asked for a tenth as often as the first.
  const { count, skew } = things
  const power = 1 - skew
  const reach = Math.abs(power) < 1e-9 ? Math.log(count + 1) : (count + 1) ** power - 1
  const pick = () => Math.min(count, Math.floor(Math.abs(power) < 1e-9 ? Math.exp(random() * reach) : (1 + random() * reach) ** (1 / power)))
  /** How likely it is that somebody asks for exactly this. */
  const wish = thing => (Math.abs(power) < 1e-9 ? Math.log((thing + 1) / thing) : ((thing + 1) ** power - thing ** power)) / reach
  const HOT = count + 1
  const newThing = () => HOT + 1 + Math.floor(random() * 1e9)
  const written = new Map() // when something was last changed

  /** A cache keeps what's asked for most, each answer for a while. At the start, it has been running for hours. */
  class Memory {
    constructor(cache, share) {
      this.keep = cache.keep
      this.room = Math.floor((cache.room * 1e6) / (things.kb ?? 1)) * share
      this.entries = new Map()
      this.loading = new Map()
      this.often = scene.people * 0.7 * asks.reduce((n, a) => n + a.share * (a.reads ?? 0), 0) * this.keep
    }
    get(thing) {
      if (!this.entries.has(thing)) {
        let until = -Infinity
        if (thing <= this.room) { const asked = this.often * wish(thing); if (random() < asked / (1 + asked)) until = random() * this.keep }
        this.entries.set(thing, { until, from: until - this.keep })
      }
      const entry = this.entries.get(thing)
      return entry.until > now ? entry : null
    }
    put(thing, from) { if (thing <= this.room || thing === HOT) this.entries.set(thing, { until: now + this.keep, from }) }
    drop(thing) { this.entries.set(thing, { until: -Infinity, from: -Infinity }) }
  }
  const caches = ofKind(drawing, 'cache')
  const memories = new Map(caches.map(c => [c.id, new Memory(c, caches.length)]))

  // ---- What came of it ----
  const answers = Array.from({ length: minutes }, () => [])
  const lost = Array.from({ length: minutes }, () => ({}))
  const total = { asked: 0, worked: 0, stale: 0, read: 0, reasons: {} }
  const jobs = { made: 0, done: 0, lost: 0, slowest: 0, waiting: new Set() }
  const fail = (request, reason) => {
    if (request.over) return
    request.over = true
    const m = minuteOf(request.at)
    lost[m][reason] = (lost[m][reason] ?? 0) + 1
    total.reasons[reason] = (total.reasons[reason] ?? 0) + 1
  }
  const answer = request => {
    if (request.over) return
    const time = now - request.at + request.way
    if (time > PATIENCE) return fail(request, 'late')
    request.over = true
    total.worked++
    answers[minuteOf(request.at)].push(time * 1000)
  }

  // ---- The way of a request ----
  /** Things break where it hurts: the database with the fewest copies, or simply the first one. */
  const copiesOf = part => [...parts.values()].filter(p => p.of === part.id).length
  const weakest = kind => [...parts.values()].filter(p => p.kind === kind).sort((a, b) => copiesOf(a) - copiesOf(b))[0]

  /** Turns to one of several parts, and to another one if that's broken. */
  const taking = (from, list) => {
    for (let i = 0; i < list.length; i++) { const p = list[from.turn++ % list.length]; if (!p.isBroken) return p }
    return null
  }
  const hop = (request, from, to, then) => { travel(from, to, request.lane); request.way += 2 * HOP; then() }

  function arrive(lane, thing) {
    const request = { at: now, lane, ask: asks[lane], thing, way: distance / 1000, over: false }
    total.asked++
    const people = parts.get('people')
    const [door] = next.get('people')
    if (!door) return fail(request, 'nowhere')
    travel(people, door, lane)
    enter(request, door)
  }
  function enter(request, door) {
    if (door.kind === 'cdn') {
      return door.work(1, () => {
        if (request.ask.file && random() < 0.97) { request.way = 0.01; door.log[minuteOf(now)].hits++; return answer(request) }
        const [on] = next.get(door.id)
        if (!on) return fail(request, 'nowhere')
        travel(door, on, request.lane)
        enter(request, on)
      }, () => fail(request, 'broken'))
    }
    if (door.kind === 'balancer') {
      return door.work(1, () => {
        const server = taking(door, next.get(door.id))
        if (!server) return fail(request, next.get(door.id).length ? 'broken' : 'nowhere')
        hop(request, door, server, () => serve(request, server))
      }, () => fail(request, 'broken'))
    }
    serve(request, door)
  }

  function serve(request, server) {
    if (server.isBroken) return fail(request, 'broken')
    if (server.open >= CROWD * server.strong) { server.log[minuteOf(now)].lost++; return fail(request, 'full') }
    server.open++
    const finish = () => { server.open--; answer(request) }
    const giveUp = reason => { server.open--; fail(request, reason) }
    const { ask } = request
    server.work(ask.work ?? 1, () => {
      if (server.isBroken) return giveUp('broken')
      const later = () => { if (!ask.later) return finish(); hand(request, server, finish, giveUp) }
      if (ask.writes) write(request, server, later, giveUp)
      else if (ask.reads) read(request, server, later, giveUp)
      else later()
    }, () => giveUp('broken'))
  }

  /** The database that has this thing. With several, each has its share. */
  const homeOf = (server, thing) => { const all = joined(server, 'database'); return all[thing % (all.length || 1)] }
  const mainOf = home => (home.isBroken ? home.heir : home)

  function read(request, server, then, giveUp) {
    const { thing, ask } = request
    total.read++
    /** `from` is how old the answer is: the time when it was read from the database. */
    const got = from => { if ((written.get(thing) ?? -Infinity) > from) total.stale++; if (server.isBroken) giveUp('broken'); else then() }
    const load = (done, failed) => {
      const home = homeOf(server, thing)
      const mirrors = joined(server, 'copy').filter(c => !home || c.of === home.id)
      const from = taking(server, [...(home ? [home] : []), ...mirrors])
      if (!from) return failed(home || mirrors.length ? 'broken' : 'nodata')
      hop(request, server, from, () => from.work(ask.readWork ?? 1, () => done(from.kind === 'copy' ? now - LAG : now), () => failed('broken')))
    }
    const hidden = joined(server, 'cache')
    const cache = hidden[thing % (hidden.length || 1)]
    if (!cache || cache.isBroken) return load(got, giveUp)
    hop(request, server, cache, () => cache.work(1, () => {
      const memory = memories.get(cache.id)
      const entry = memory.get(thing)
      if (entry) { cache.log[minuteOf(now)].hits++; return got(entry.from) }
      if (!cache.alone) return load(from => { memory.put(thing, from); got(from) }, giveUp)
      // One asks the database. Whoever comes in the meantime waits for that answer.
      const waiting = memory.loading.get(thing)
      if (waiting) return waiting.push({ got, giveUp })
      const crowd = [{ got, giveUp }]
      memory.loading.set(thing, crowd)
      const tell = what => { memory.loading.delete(thing); crowd.forEach(what) }
      load(from => { memory.put(thing, from); tell(w => w.got(from)) }, reason => tell(w => w.giveUp(reason)))
    }, () => load(got, giveUp)))
  }

  function write(request, server, then, giveUp) {
    const { thing, ask } = request
    const home = homeOf(server, thing)
    const main = home && mainOf(home)
    if (!main || main.isBroken) return giveUp(home ? 'broken' : 'nodata')
    hop(request, server, main, () => main.work(ask.writeWork ?? 1, () => {
      written.set(thing, now)
      // Every copy has to write it as well. Nobody waits for that.
      for (const c of parts.values()) if (c.kind === 'copy' && c.of === home.id && c !== main && !c.isBroken) c.work(ask.writeWork ?? 1, () => {}, () => {})
      for (const c of joined(server, 'cache')) if (c.forget && !c.isBroken) memories.get(c.id).drop(thing)
      if (server.isBroken) giveUp('broken'); else then()
    }, () => giveUp('broken')))
  }

  // ---- Work that can wait ----
  function hand(request, server, then, giveUp) {
    const job = { lane: request.lane, since: now, waited: 0 }
    const queue = taking(server, joined(server, 'queue'))
    if (queue) {
      return hop(request, server, queue, () => queue.work(1, () => { jobs.made++; jobs.waiting.add(job); (queue.stock ??= []).push(job); wake(); then() }, () => giveUp('broken')))
    }
    const [outside] = joined(server, 'outside')
    if (!outside) { jobs.made++; jobs.lost++; return then() } // Nobody does it, and nobody notices.
    jobs.made++
    hop(request, server, outside, () => outside.work(1, () => { jobs.done++; if (server.isBroken) giveUp('broken'); else then() }, () => giveUp('broken')))
  }
  const workers = [...parts.values()].filter(p => p.kind === 'worker')
  /** Gives work to every worker that has a hand free. */
  function wake() {
    for (const worker of workers) {
      if (worker.isBroken) continue
      const [outside] = joined(worker, 'outside')
      for (const queue of joined(worker, 'queue')) {
        while (worker.open < worker.places && queue.stock?.length > (queue.taken ?? 0) && outside && !outside.isBroken) {
          const job = queue.stock[queue.taken ?? 0]
          queue.taken = (queue.taken ?? 0) + 1
          worker.open++
          travel(worker, queue, job.lane)
          travel(worker, outside, job.lane)
          worker.log[minuteOf(now)].asked++
          const from = now
          // Only waiting counts, and not the work: an hour is played so fast that half a second of work would be minutes.
          job.waited += now - job.since
          jobs.slowest = Math.max(jobs.slowest, job.waited)
          job.since = end
          // If the worker dies, nobody told the queue that the work is done. So it's still in there, in its old place.
          const again = () => { worker.open--; queue.stock[--queue.taken] = Object.assign(job, { since: now }) }
          outside.work(1, () => {
            if (worker.isBroken) return again()
            worker.open--
            worker.log[minuteOf(now)].worked += now - from
            jobs.done++
            jobs.waiting.delete(job)
            wake()
          }, again)
        }
      }
    }
  }

  // ---- The evening ----
  const shares = asks.map(a => a.share)
  const which = () => { let u = random() * shares.reduce((a, b) => a + b, 0); for (let i = 0; i < shares.length; i++) { u -= shares[i]; if (u < 0) return i } return shares.length - 1 }
  const reading = Math.max(0, asks.findIndex(a => a.reads))
  const nextArrival = () => {
    const m = minuteOf(now)
    const at = now - Math.log(1 - random()) / rateAt(m)
    if (at >= end) return
    const fresh = random() * (shape(m) + extra(m)) < extra(m)
    agenda.add(at, () => { nextArrival(); if (fresh) return arrive(reading, HOT); const lane = which(); arrive(lane, asks[lane].writes && !asks[lane].changes ? newThing() : pick()) })
  }
  nextArrival()

  let victim = null
  if (broken) {
    victim = parts.get(broken) ?? weakest(broken) ?? null
    if (victim) agenda.add(breaksAt, () => {
      victim.breakDown()
      // A copy takes over what its database did.
      if (victim.kind === 'outside') agenda.add(repairedAt, () => { victim.isBroken = false; wake() })
      if (victim.kind === 'database') agenda.add(now + TAKEOVER, () => { victim.heir = [...parts.values()].find(p => p.of === victim.id && !p.isBroken) })
    })
  }
  for (let m = 0; m < minutes; m++) agenda.add((m + 0.999) * slice, () => { for (const p of parts.values()) p.log[m].waiting = p.kind === 'queue' ? (p.stock?.length ?? 0) - (p.taken ?? 0) : p.waiting })

  // After the hour, what's on its way may still arrive. A line in front of a worker may take longer.
  const last = end + PATIENCE
  let left = 0
  while (agenda.size && agenda.next <= last) { now = agenda.next; if (now >= end && !left) left = jobs.waiting.size; agenda.take()() }

  return report()

  // ---- The report ----
  function report() {
    const all = answers.flat().sort((a, b) => a - b)
    const unanswered = total.asked - total.worked - Object.values(total.reasons).reduce((a, b) => a + b, 0)
    if (unanswered) total.reasons.late = (total.reasons.late ?? 0) + unanswered
    const ids = drawing.parts.map(p => p.id)
    const peak = part => {
      // The ten minutes with the longest line say most about a part.
      const log = part.log
      let best = { at: 0, waiting: -1 }
      for (let m = 0; m + 10 <= minutes; m++) { const waiting = log.slice(m, m + 10).reduce((n, l) => n + l.waiting, 0) / 10; if (waiting > best.waiting) best = { at: m, waiting } }
      const span = log.slice(best.at, best.at + 10)
      return { ...best, asked: span.reduce((n, l) => n + l.asked, 0) / (10 * slice), load: span.reduce((n, l) => n + l.wanted, 0) / (10 * slice * part.places) }
    }
    const jams = [...parts.values()].filter(p => !['people', 'queue'].includes(p.kind) && !(p === victim)).map(p => ({ id: p.id, can: can(p.part, drawing.parts, scene), ...peak(p) })).sort((a, b) => b.waiting / b.can - a.waiting / a.can)
    const jam = jams[0] && jams[0].waiting / jams[0].can > 0.03 ? jams[0] : null
    const minutely = Array.from({ length: minutes }, (_, m) => {
      const times = [...answers[m]].sort((a, b) => a - b)
      const failed = Object.values(lost[m]).reduce((a, b) => a + b, 0)
      return {
        people: Math.round(rateAt(m)), p95: Math.round(under(times, 0.95)), works: times.length + failed ? times.length / (times.length + failed) : 1,
        parts: Object.fromEntries(ids.map(id => {
          const p = parts.get(id)
          const l = p.log[m]
          const isBroken = p === victim && (m + 0.5) * slice >= breaksAt && (p.kind !== 'outside' || (m + 0.5) * slice < repairedAt)
          return [id, { busy: Math.min(1, l.worked / (slice * p.places)), waiting: l.waiting, asked: Math.round(l.asked / slice), hits: l.asked ? l.hits / l.asked : 0, ...(isBroken && { broken: true }) }]
        })),
        tracks: drawing.tracks.map(([a, b]) => lanes.get(`${a} ${b}`).map(l => Math.round(l[m] / slice))),
      }
    })
    const sum = (id, key) => parts.get(id).log.reduce((n, l) => n + l[key], 0)
    const oldest = Math.max(jobs.slowest, ...[...jobs.waiting].map(j => j.waited + end - j.since), 0)
    return {
      minutes: minutely, broken: victim?.id ?? null, jam,
      total: {
        asked: total.asked, works: total.asked ? total.worked / total.asked : 0, reasons: total.reasons,
        p50: under(all, 0.5), p95: under(all, 0.95), p99: under(all, 0.99), mean: all.reduce((a, b) => a + b, 0) / (all.length || 1), stale: total.read ? total.stale / total.read : 0,
        hits: Object.fromEntries(caches.map(c => [c.id, sum(c.id, 'asked') ? sum(c.id, 'hits') / sum(c.id, 'asked') : 0])),
        busy: Object.fromEntries(ids.map(id => [id, Math.max(...Array.from({ length: Math.max(1, minutes - 9) }, (_, m) => minutely.slice(m, m + 10).reduce((n, x) => n + x.parts[id].busy, 0) / Math.min(10, minutes)))])),
        jobs: { made: jobs.made, done: jobs.done, lost: jobs.lost, left, slowest: oldest / slice },
      },
    }
  }
}
