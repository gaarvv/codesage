// Spring for Apache Kafka: KafkaTemplate and @KafkaListener, with the small Kafka of world/kafka.js behind it.
import { JavaError } from '../java/parser.js'
import { called, isNumber, Native, Thrown, typeName } from '../java/values.js'
import { fromJson, toJson } from './json.js'

export const KAFKA_TYPES = ['KafkaTemplate', 'ConsumerRecord', 'KafkaHeaders', 'RecordMessageConverter', 'StringJacksonJsonMessageConverter']
const TRIES = 10 // Spring hands an event over again until it works, or until it has failed so many times.
const HEADERS = { RECEIVED_KEY: r => r.key, KEY: r => r.key, RECEIVED_TOPIC: r => r.topic, RECEIVED_PARTITION: r => r.partition, OFFSET: r => r.offset }

export function installKafka(rt, { kafka, name, thrown = [] }) {
  const need = () => kafka ?? rt.raise('KafkaException', 'Send failed', 'There is no Kafka here.')
  const textOf = (v, what) => (v === null || typeof v === 'string' ? v : (() => { throw new JavaError(`The ${what} of an event has to be a text, but this is a ${typeName(v)}`, rt.line, isNumber(v) ? 'Write String.valueOf( … ).' : null) })())
  rt.extraMethods.KafkaTemplate = {
    send(_, topic, ...rest) {
      const value = rest.at(-1)
      const key = rest.length > 1 ? textOf(rest.at(-2), 'key') : null
      const record = need().send(name, textOf(topic, 'topic'), { key, value: JSON.stringify(toJson(rt, value)), ...(rest.length > 2 && rest[0] !== null && { partition: rest[0] }) })
      return new Native('CompletableFuture', { result: record })
    },
  }
  rt.extraMethods.CompletableFuture = { join: f => f.result && new Native('SendResult', f.result), get: f => new Native('SendResult', f.result), whenComplete: (f, done) => { rt.fn(done)(new Native('SendResult', f.result), null); return f } }
  rt.extraMethods.ConsumerRecord = { key: r => r.record.key, value: r => r.record.value, topic: r => r.record.topic, partition: r => r.record.partition, offset: r => r.record.offset }

  rt.extraConstruct.StringJacksonJsonMessageConverter = () => new Native('StringJacksonJsonMessageConverter')
  rt.extraConstants.KafkaHeaders = Object.fromEntries(Object.keys(HEADERS).map(k => [k, k]))

  /** What a listener's parameter gets of an event. */
  function part(p, record, valueOf) {
    const header = p.annotations.find(a => a.name === 'Header')
    if (header) {
      const wanted = valueOf(header.args.value ?? header.args.name) ?? p.name
      const v = HEADERS[wanted] ? HEADERS[wanted](record) : record.headers[wanted] ?? null
      return v === null ? null : fromJson(rt, v, p.type)
    }
    if (p.type.name === 'ConsumerRecord') return new Native('ConsumerRecord', { record })
    if (p.type.name === 'String') return record.value
    return fromJson(rt, JSON.parse(record.value), p.type)
  }

  /** Lets one method hear its topics. `invoke` calls it as Spring would. */
  function listen({ cls, method, topics, group, early, valueOf, invoke }) {
    return need().join({
      service: name, id: group, names: topics, early, tries: TRIES,
      handle(record) {
        let args
        try { args = method.params.map(p => part(p, record, valueOf)) } catch (e) {
          if (e instanceof Thrown || e instanceof JavaError) throw e
          throw Object.assign(new Error(`it doesn’t fit ${method.params.map(p => p.type.name).join(', ')}: ${e.message}`), { fatal: true }) // Spring doesn't try that again.
        }
        invoke(args)
      },
      complain(e, record) {
        const text = `${called(cls)}.${method.name} couldn’t deal with the event ${record.key ?? ''} of ${record.topic}${e.fatal ? '' : `, ${TRIES} times`}, so it was skipped: ${e.obj ? rt.str(e.obj) : e.message}`
        rt.log('error', text)
        thrown.push({ service: name, error: { text, line: e.line ?? null } })
      },
    })
  }
  return { template: new Native('KafkaTemplate'), listen }
}
