// The package @confluentinc/kafka-javascript, the part of it that's written like KafkaJS, with the small Kafka of world/kafka.js behind it.
import { Buffer } from './crypto.js'
import { inspect } from './inspect.js'
import { Died } from '../world/world.js'

const TRIES = 5 // The real one never gives up, and hands the same event over again and again.
const refuse = (message, name = 'KafkaJSError') => { throw Object.assign(new Error(message), { name }) }

export function kafkaPackage(world, name, { crash }) {
  const kafka = world?.kafka
  const ears = []
  const text = (v, what) => {
    if (v === null || v === undefined) return null
    if (typeof v === 'string') return v
    if (v instanceof Uint8Array) return Buffer.from(v).toString()
    return refuse(`The ${what} of an event has to be a text, but this is ${inspect(v)}. Write ${what === 'key' ? 'String( … )' : 'JSON.stringify( … )'}.`, 'TypeError')
  }
  const ready = on => { if (!on) refuse('The client isn’t connected. Call connect() first, and wait for it.', 'KafkaJSError') }
  const reachable = () => { if (!kafka) refuse('Connection error: connect ECONNREFUSED. There is no Kafka here.', 'KafkaJSConnectionError') }

  class Producer {
    #on = false
    async connect() { reachable(); this.#on = true }
    async disconnect() { this.#on = false }
    async send({ topic, messages } = {}) {
      ready(this.#on)
      if (typeof topic !== 'string') refuse('Invalid topic')
      if (!Array.isArray(messages)) refuse('Invalid messages array []')
      try {
        return messages.map(({ key, value, headers, partition }) => {
          const said = kafka.send(name, topic, { key: text(key, 'key'), value: text(value, 'value'), headers: Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k, text(v, 'header')])), partition: partition ?? undefined })
          return { topicName: topic, partition: said.partition, errorCode: 0, baseOffset: String(said.offset) }
        })
      } catch (e) { if (e instanceof Died) return new Promise(() => {}); throw e }
    }
  }
  class Consumer {
    #on = false; #topics = []; #ear = null; #options
    constructor(options) { this.#options = options }
    async connect() { reachable(); this.#on = true }
    async disconnect() { this.#on = false; this.#ear?.leave() }
    async subscribe({ topic, topics = topic ? [topic] : [] } = {}) { ready(this.#on); if (this.#ear) refuse('Cannot subscribe to topic while consumer is running'); this.#topics.push(...topics) }
    async run({ eachMessage } = {}) {
      ready(this.#on)
      if (typeof eachMessage !== 'function') refuse('Give run() a function called eachMessage', 'TypeError')
      const { groupId, fromBeginning = false } = this.#options
      // The real client only looks for new topics now and then, so it would hear nothing for minutes.
      const missing = this.#topics.filter(t => !kafka.known(t))
      if (missing.length) crash(`${groupId} listens to ${missing.join(' and ')}, but there is no such topic yet, so it hears nothing. Create it first: admin.createTopics({ topics: [{ topic: '${missing[0]}' }] })`)
      this.#ear = kafka.join({
        service: name, id: groupId, names: this.#topics.filter(kafka.known), early: fromBeginning, tries: TRIES, block: true,
        handle: r => Promise.race([
          (async () => eachMessage({ topic: r.topic, partition: r.partition, message: { key: r.key === null ? null : Buffer.from(r.key), value: r.value === null ? null : Buffer.from(r.value), headers: Object.fromEntries(Object.entries(r.headers).map(([k, v]) => [k, Buffer.from(v)])), offset: String(r.offset), timestamp: String(r.time) }, heartbeat: async () => {}, pause: () => () => {} }))(),
          world.services.get(name)?.gone.then(() => { throw new Died(name) }) ?? new Promise(() => {}),
        ]),
        complain(e, r) { crash(e); crash(`${groupId} can’t get past the event ${r.key ?? ''} in ${r.topic}. It tries the same one again and again, and everything behind it waits.`) },
      })
      ears.push(this.#ear)
    }
  }
  class Admin {
    #on = false
    async connect() { reachable(); this.#on = true }
    async disconnect() { this.#on = false }
    async createTopics({ topics } = {}) {
      ready(this.#on)
      if (!Array.isArray(topics)) refuse('Invalid topics array undefined')
      return topics.map(({ topic }) => { const isNew = !kafka.known(topic); kafka.create(topic); return isNew }).some(Boolean)
    }
    async listTopics() { ready(this.#on); return [...kafka.topics.keys()] }
  }
  class Kafka {
    constructor(options) { if (!options?.kafkaJS) refuse('Write new Kafka({ kafkaJS: { brokers: [ … ] } })', 'TypeError'); if (!Array.isArray(options.kafkaJS.brokers)) refuse('kafkaJS.brokers must be a list', 'TypeError') }
    producer() { return new Producer() }
    admin() { return new Admin() }
    consumer(options) { if (!options?.kafkaJS?.groupId) refuse('Say who is listening: kafka.consumer({ kafkaJS: { groupId: \'…\' } })', 'TypeError'); return new Consumer(options.kafkaJS) }
  }
  return { KafkaJS: { Kafka }, leave: () => ears.forEach(e => e.leave()) }
}
