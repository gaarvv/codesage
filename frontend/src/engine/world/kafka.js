// A small Kafka: topics with three partitions, keys that always go to the same one, and groups
// that each remember how far they are. Java and JavaScript both talk to this one.
import { Died } from './world.js'

export const PARTITIONS = 3
const ROUNDS = 2000 // Events in one go. More than that, and they go round in circles.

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
  const groups = new Map() // group id to { places: 'topic-partition' to offset, members }
  const known = name => topics.has(name)
  const kafka = { topics, known }
  let turn = 0
  let count = 0
  const topic = name => { if (!topics.has(name)) topics.set(name, Array.from({ length: PARTITIONS }, () => [])); return topics.get(name) }
  const group = id => { if (!groups.has(id)) groups.set(id, { places: new Map(), members: [], known: new Set() }); return groups.get(id) } // `known`: every service that was ever in it
  const read = value => { try { return JSON.parse(value) } catch { return value } }

  kafka.create = topic
  /** Puts one event at the end of its partition. `from` is the service that says it. */
  kafka.send = (from, name, { key = null, value, headers = {}, partition }) => {
    if (world.services.get(from)?.dies?.telling === name) { world.die(from); throw new Died(from) }
    const parts = topic(name)
    const at = partition ?? (key === null ? turn++ % PARTITIONS : partitionOf(key))
    if (!parts[at]) throw new Error(`${name} has no partition ${at}. It has ${PARTITIONS} of them, 0 to ${PARTITIONS - 1}.`)
    const record = { topic: name, partition: at, offset: parts[at].length, key, value, headers, time: world.now, n: count++, from }
    parts[at].push(record)
    world.note({ kind: 'event', from, to: 'kafka', topic: name, text: key ?? '', body: read(value), partition: at })
    return record
  }

  /**
   * Somebody wants to hear these topics.
   * @param tries  how often something that fails is tried before it's skipped. `block` stops there instead, and tries it again later.
   */
  kafka.join = ({ service, id, names, early = true, tries = 10, block = false, handle, complain = () => {} }) => {
    const g = group(id)
    const member = { service, id, names, handle, tries, block, complain }
    g.members.push(member)
    g.known.add(service)
    for (const name of names) topic(name).forEach((records, p) => { const place = `${name}-${p}`; if (!g.places.has(place)) g.places.set(place, early ? 0 : records.length) })
    return { leave() { g.members = g.members.filter(m => m !== member) } }
  }

  /** What each member can fetch now. Everything of one partition comes together, as in real life. */
  function fetched() {
    const out = []
    for (const g of groups.values()) for (const name of new Set(g.members.flatMap(m => m.names))) {
      const members = g.members.filter(m => m.names.includes(name))
      topic(name).forEach((records, p) => {
        const place = `${name}-${p}`
        const from = g.places.get(place)
        if (from < records.length) out.push({ g, place, member: members[p % members.length], records: records.slice(from) })
      })
    }
    return out
  }
  /** Gives everything to those who listen, until there's nothing new. Resolves to how much there was. */
  kafka.settle = async () => {
    const stuck = new Set() // Partitions where nobody gets past an event. They're tried again next time.
    let given = 0
    for (;;) {
      const jobs = fetched().filter(j => !stuck.has(j.place + j.member.id))
      if (!jobs.length) return given
      for (const { g, place, member, records } of jobs) for (const record of records) {
        if (!g.members.includes(member)) break
        if (++given > ROUNDS) throw new Error(`The events never stop. The last one was in ${record.topic}. Does a service answer an event with one that it hears itself?`)
        if (await hand(member, record)) { g.places.set(place, record.offset + 1); continue }
        if (!g.members.includes(member)) break
        stuck.add(place + member.id)
        break
      }
    }
  }
  /** Resolves to true if the event is dealt with, one way or the other. */
  async function hand(member, record) {
    for (let i = 1; i <= member.tries; i++) {
      world.note({ kind: 'hears', from: 'kafka', to: member.service, topic: record.topic, text: record.key ?? '', body: read(record.value), again: i > 1 })
      try { await world.run(() => member.handle(record)); return true } catch (e) {
        if (!world.services.get(member.service)?.up) return false // It died over it.
        if (i < member.tries && !e.fatal) continue
        member.complain(e, record)
        return e.fatal || !member.block
      }
    }
  }

  /** Goes back by so many events in every partition, as if the group had died before it could say how far it was. */
  kafka.back = (id, name, count) => { const g = group(id); topic(name).forEach((_, p) => { const place = `${name}-${p}`; if (g.places.has(place)) g.places.set(place, Math.max(0, g.places.get(place) - count)) }) }
  /** Everything from the beginning, for one group. */
  kafka.replay = (id, name) => kafka.back(id, name, Infinity)
  /** Whatever a service listens to begins anew for it. It has to be off. */
  kafka.rewind = name => { for (const g of groups.values()) if (g.known.has(name)) for (const place of g.places.keys()) g.places.set(place, 0) }
  kafka.groupsOf = name => [...groups].filter(([, g]) => g.members.some(m => m.service === name)).map(([id]) => id)
  /** What was said in a topic, the oldest first. */
  kafka.read = name => (topics.get(name) ?? []).flat().sort((a, b) => a.n - b.n).map(r => ({ key: r.key, value: read(r.value), headers: r.headers, partition: r.partition, from: r.from }))
  return kafka
}
