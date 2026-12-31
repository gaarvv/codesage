// A small Kafka: topics with partitions (three, if nobody says otherwise), keys that always go to the same one, and
// groups that each remember how far they are. Java and JavaScript both talk to this one.
import { Died } from './world.js'

export const PARTITIONS = 3
const ROUNDS = 2000 // Events in one go. More than that, and they go round in circles.
const PATIENCE = 8000 // How long settle() waits for events that wait for their time.

/** Which partition a key belongs to, as Kafka's own clients work it out (murmur2). */
export function partitionOf(key, count = PARTITIONS) {
  const data = new TextEncoder().encode(key)
  const M = 0x5bd1e995
  let h = 0x9747b28c ^ data.length
  const whole = data.length & ~3
  for (let i = 0; i < whole; i += 4) {
    let k = Math.imul(data[i] | (data[i + 1] << 8) | (data[i + 2] << 16) | (data[i + 3] << 24), M)
    k ^= k >>> 24
    h = Math.imul(h, M) ^ Math.imul(k, M)
  }
  const rest = data.length - whole
  if (rest > 2) h ^= data[whole + 2] << 16
  if (rest > 1) h ^= data[whole + 1] << 8
  if (rest > 0) h = Math.imul(h ^ data[whole], M)
  h ^= h >>> 13
  h = Math.imul(h, M)
  h ^= h >>> 15
  return (h & 0x7fffffff) % count
}

export function createKafka(world) {
  const topics = new Map() // name to a list of partitions, each a list of records
  const groups = new Map() // group id to { places, heads, members, known }
  const known = name => topics.has(name)
  const kafka = { topics, known, up: true }
  let turn = 0
  let count = 0
  const topic = (name, size = PARTITIONS) => { if (!topics.has(name)) topics.set(name, Array.from({ length: size }, () => [])); return topics.get(name) }
  /**
   * `places` is what the group has said about how far it is: 'topic-partition' to offset. Whoever comes back begins there.
   * `heads` is how far its members have really read. That's the same, unless they say themselves when they're done.
   * `known` has every service that was ever in it, and `heard` every topic.
   */
  const group = id => { if (!groups.has(id)) groups.set(id, { places: new Map(), heads: new Map(), members: [], known: new Set(), heard: new Set() }); return groups.get(id) }
  /** Whoever comes or goes, everybody begins anew at what the group has said. If it hasn't said anything yet, that's the first event for some, and the next one for others. */
  function share(g) {
    g.heads.clear()
    for (const m of g.members) for (const name of m.names) topic(name).forEach((records, p) => { const place = `${name}-${p}`; if (!g.places.has(place)) g.heads.set(place, m.early ? 0 : records.length) })
  }
  const reached = (g, place) => g.heads.get(place) ?? g.places.get(place) ?? 0
  const read = value => { try { return JSON.parse(value) } catch { return value } }

  /** Makes a topic, or gives it more partitions. It can't get fewer: nobody would know what to do with the events in them. */
  kafka.create = (name, size) => { const parts = topic(name, size); while (parts.length < size) parts.push([]); return parts }
  /** Puts one event at the end of its partition. `from` is the service that says it. */
  kafka.send = (from, name, { key = null, value, headers = {}, partition }) => {
    if (!kafka.up) throw new Error('Connection error: nobody picks up at kafka:9092')
    if (world.services.get(from)?.dies?.telling === name) { world.die(from); throw new Died(from) }
    const parts = topic(name)
    const at = partition ?? (key === null ? turn++ % parts.length : partitionOf(key, parts.length))
    if (!parts[at]) throw new Error(`${name} has no partition ${at}. It has ${parts.length} of them, 0 to ${parts.length - 1}.`)
    const record = { topic: name, partition: at, offset: parts[at].length, key, value, headers, time: world.now, n: count++, from }
    parts[at].push(record)
    world.note({ kind: 'event', from, to: 'kafka', topic: name, text: key ?? '', body: read(value), partition: at })
    return record
  }
  kafka.stop = () => { kafka.up = false }
  kafka.start = () => { kafka.up = true }

  /**
   * Somebody wants to hear these topics.
   * @param handle  gets a record, or a list of them for a `batch`
   * @param failed  is asked when that throws, and gives back { done, wait, stuck, silent }: how many of the records are dealt with
   *                all the same, how long to wait before the rest comes again, whether nobody gets past the next one, and
   *                whether that keeps the member from everything else that the same thread should hear
   * @param threads how many of them share the partitions
   * @param due     says when a record may be heard at the earliest
   * @param manual  the group is only as far as it says itself: see commit()
   * @param tries   without `failed`: how often something that fails is tried before it's skipped. `block` stops there instead, and tries it again later.
   */
  kafka.join = ({ service, id, names, early = true, tries = 10, block = false, batch = false, manual = false, due = null, threads = 1, failed = null, handle, complain = () => {} }) => {
    const g = group(id)
    const member = { service, id, names, handle, early, batch, manual, due, threads, failed: failed ?? skipping({ tries, block, complain }) }
    g.members.push(member)
    g.known.add(service)
    names.forEach(name => g.heard.add(name))
    share(g)
    return {
      /** Says that the group is through with this record, and with everything before it. */
      commit({ topic: name, partition, offset }) { const place = `${name}-${partition}`; g.places.set(place, Math.max(g.places.get(place) ?? 0, offset + 1)) },
      leave() { g.members = g.members.filter(m => m !== member); share(g) },
    }
  }
  /** What JavaScript does here with an event that fails: it tries again a few times, and then goes on without it. */
  function skipping({ tries, block, complain }) {
    let count = 0
    return (e, [record]) => {
      if (++count < tries && !e.fatal) return { done: 0 }
      count = 0
      complain(e, record)
      return e.fatal || !block ? { done: 1 } : { done: 0, stuck: true }
    }
  }

  /** What each member can fetch now. Everything of one partition comes together, as in real life. */
  function fetched() {
    const out = []
    for (const g of groups.values()) for (const name of new Set(g.members.flatMap(m => m.names))) {
      const members = g.members.filter(m => m.names.includes(name))
      topic(name).forEach((records, p) => {
        const place = `${name}-${p}`
        const from = reached(g, place)
        const member = members[p % members.length]
        if (from < records.length) out.push({ g, place, member, thread: `${g.members.indexOf(member)} ${p % member.threads}`, records: records.slice(from) })
      })
    }
    return out
  }
  /** Gives everything to those who listen, until there's nothing new. Resolves to how much there was. `patience` is how long it waits for pauses, in milliseconds. */
  kafka.settle = async (patience = PATIENCE) => {
    const stuck = new Set() // Partitions where nobody gets past an event. They're tried again next time.
    const silent = new Map() // Members, and which of their threads hear nothing any more.
    let given = 0
    for (;;) {
      const jobs = kafka.up ? fetched().filter(j => !stuck.has(j.place + j.member.id) && !silent.get(j.member)?.has(j.thread)) : []
      if (!jobs.length) return given
      let next = Infinity // when the first of those may be heard whose time hasn't come yet
      let moved = false
      for (const { g, place, member, thread, records } of jobs) for (let at = 0; at < records.length;) {
        if (!g.members.includes(member)) { moved = true; break }
        if (silent.get(member)?.has(thread)) break
        const time = member.due?.(records[at]) ?? 0
        if (time > world.now) { next = Math.min(next, time); break }
        const now = member.batch ? records.slice(at) : [records[at]]
        moved = true
        given += now.length
        if (given > ROUNDS) throw new Error(`The events never stop. The last one was in ${now[0].topic}. Does a service answer an event with one that it hears itself?`)
        const { done, wait, stuck: stays, silent: isSilent } = await hand(member, now)
        at += done
        if (done && g.members.includes(member)) { g.heads.set(place, now[done - 1].offset + 1); if (!member.manual) g.places.set(place, now[done - 1].offset + 1) }
        if (isSilent) { silent.set(member, (silent.get(member) ?? new Set()).add(thread)); break }
        if (stays) { stuck.add(place + member.id); break }
        if (wait > patience) return given
        if (wait) { patience -= wait; await world.forward(wait) }
      }
      if (moved) continue
      const ms = next - world.now
      if (ms > patience) return given
      patience -= ms
      await world.forward(ms)
    }
  }
  /** Gives a member what it has fetched, once. Resolves to how many of them are dealt with, and what comes next. */
  async function hand(member, records) {
    for (const r of records) { world.note({ kind: 'hears', from: 'kafka', to: member.service, topic: r.topic, text: r.key ?? '', body: read(r.value), again: member.last === r }); }
    member.last = records[0]
    try { await world.run(() => member.handle(member.batch ? records : records[0])) } catch (e) {
      if (!world.services.get(member.service)?.up) return { done: 0 } // It died over it.
      return member.failed(e, records)
    }
    member.last = null
    return { done: records.length }
  }

  /** Goes back by so many events in every partition, as if the group had died before it could say how far it was. */
  kafka.back = (id, name, count) => { const g = group(id); topic(name).forEach((_, p) => { const place = `${name}-${p}`; if (g.places.has(place)) g.places.set(place, Math.max(0, g.places.get(place) - count)) }); share(g) }
  /** Everything from the beginning, for one group. */
  kafka.replay = (id, name) => kafka.back(id, name, Infinity)
  /** Whatever a service listens to begins anew for it. It has to be off. */
  kafka.rewind = name => { for (const g of groups.values()) if (g.known.has(name)) { for (const t of g.heard) topic(t).forEach((_, p) => g.places.set(`${t}-${p}`, 0)); share(g) } }
  kafka.groupsOf = name => [...groups].filter(([, g]) => g.members.some(m => m.service === name)).map(([id]) => id)
  /** How many events of a topic a group hasn't dealt with yet. */
  kafka.lag = (id, name) => topic(name).reduce((sum, records, p) => sum + records.length - (group(id).places.get(`${name}-${p}`) ?? reached(group(id), `${name}-${p}`)), 0)
  /** What was said in a topic, the oldest first. */
  kafka.read = name => (topics.get(name) ?? []).flat().sort((a, b) => a.n - b.n).map(r => ({ key: r.key, value: r.value === null ? null : read(r.value), headers: Object.fromEntries(Object.entries(r.headers).map(([k, v]) => [k, shown(v)])), partition: r.partition, from: r.from }))
  return kafka
}
/** A header is a text, or a number that Java has written as its bytes. */
const shown = v => (typeof v === 'object' && v !== null ? v.number : v)
