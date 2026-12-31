// Spring for Apache Kafka: KafkaTemplate and @KafkaListener, with the small Kafka of world/kafka.js behind it.
// What happens to an event that fails is in kafka-errors.js.
import { JavaError } from '../java/parser.js'
import { didYouMean, isNumber, JArray, JList, JObj, Native, num, typeName } from '../java/values.js'
import { installMishaps, MISHAP_TYPES } from './kafka-errors.js'
import { fromJson, toJson } from './json.js'

export const KAFKA_TYPES = [
  'KafkaTemplate', 'KafkaOperations', 'SendResult', 'RecordMetadata', 'ProducerRecord', 'ConsumerRecord', 'KafkaHeaders', 'RecordHeaders', 'RecordHeader', 'TopicPartition', 'NewTopic', 'TopicBuilder', 'NewTopics', 'Acknowledgment',
  'RecordMessageConverter', 'StringJacksonJsonMessageConverter', 'DefaultKafkaProducerFactory', 'DefaultKafkaProducerFactoryCustomizer',
  'StringSerializer', 'ByteArraySerializer', 'JacksonJsonSerializer', 'DelegatingByTypeSerializer', 'Message', 'MessageBuilder', 'MessageHeaders', ...MISHAP_TYPES,
]
/** The names behind KafkaHeaders.OFFSET and the others. */
export const HEADERS = {
  TOPIC: 'kafka_topic', KEY: 'kafka_messageKey', PARTITION: 'kafka_partitionId', OFFSET: 'kafka_offset', RECEIVED_TOPIC: 'kafka_receivedTopic', RECEIVED_KEY: 'kafka_receivedMessageKey', RECEIVED_PARTITION: 'kafka_receivedPartitionId',
  TIMESTAMP: 'kafka_timestamp', RECEIVED_TIMESTAMP: 'kafka_receivedTimestamp', GROUP_ID: 'kafka_groupId', ACKNOWLEDGMENT: 'kafka_acknowledgment', DELIVERY_ATTEMPT: 'kafka_deliveryAttempt',
  DLT_EXCEPTION_FQCN: 'kafka_dlt-exception-fqcn', DLT_EXCEPTION_CAUSE_FQCN: 'kafka_dlt-exception-cause-fqcn', DLT_EXCEPTION_MESSAGE: 'kafka_dlt-exception-message', DLT_EXCEPTION_STACKTRACE: 'kafka_dlt-exception-stacktrace',
  DLT_ORIGINAL_TOPIC: 'kafka_dlt-original-topic', DLT_ORIGINAL_PARTITION: 'kafka_dlt-original-partition', DLT_ORIGINAL_OFFSET: 'kafka_dlt-original-offset', DLT_ORIGINAL_TIMESTAMP: 'kafka_dlt-original-timestamp', DLT_ORIGINAL_CONSUMER_GROUP: 'kafka_dlt-original-consumer-group',
  EXCEPTION_FQCN: 'kafka_exception-fqcn', EXCEPTION_CAUSE_FQCN: 'kafka_exception-cause-fqcn', EXCEPTION_MESSAGE: 'kafka_exception-message', EXCEPTION_STACKTRACE: 'kafka_exception-stacktrace',
  ORIGINAL_TOPIC: 'kafka_original-topic', ORIGINAL_PARTITION: 'kafka_original-partition', ORIGINAL_OFFSET: 'kafka_original-offset', ORIGINAL_TIMESTAMP: 'kafka_original-timestamp',
}
const SAID = { [HEADERS.RECEIVED_TOPIC]: r => r.topic, [HEADERS.RECEIVED_KEY]: r => r.key, [HEADERS.RECEIVED_PARTITION]: r => r.partition, [HEADERS.OFFSET]: r => r.offset, [HEADERS.RECEIVED_TIMESTAMP]: r => r.time }
const PARCEL = 16_384
const PACKAGES = 'org.apache.kafka.common.serialization.'
const short = v => (v === undefined ? undefined : String(v).split('.').at(-1).split('$').at(-1))
const mark = (it, name) => it?.annotations?.find(a => a.name === name)

export function installKafka(rt, { kafka, name, look = () => undefined, thrown = [], wait = () => {}, sources = () => [], get = () => null }) {
  const isThere = /:9092\b/.test(look('spring.kafka.bootstrap-servers') ?? ':9092')
  const need = () => kafka ?? rt.raise('KafkaException', 'Send failed', 'There is no Kafka here.')
  const textOf = (v, what) => (v === null || typeof v === 'string' ? v : (() => { throw new JavaError(`The ${what} of an event has to be a text, but this is a ${typeName(v)}`, rt.line, isNumber(v) ? 'Write String.valueOf( … ).' : null) })())
  const fail = (type, message, { cause = null, home, hint = null } = {}) => { const e = rt.makeException(type, message, { cause, hint }); if (home) e.home = home; return e }

  // ---- Values on their way out ----
  const isBytes = v => v instanceof JArray && v.of?.name === 'byte'
  const made = {
    StringSerializer: v => (typeof v === 'string' ? v : rt.throwObject(fail('SerializationException', `Can't convert value of class ${rt.fullName(v)} to class ${PACKAGES}StringSerializer specified in value.serializer`, {
      cause: fail('ClassCastException', `class ${rt.fullName(v)} cannot be cast to class java.lang.String (${rt.fullName(v)} is in unnamed module of loader 'app'; java.lang.String is in module java.base of loader 'bootstrap')`),
      hint: 'Spring Boot’s producer only sends texts, unless the settings say otherwise: spring.kafka.producer.value-serializer=org.springframework.kafka.support.serializer.JacksonJsonSerializer',
    }))),
    ByteArraySerializer: v => (isBytes(v) ? rt.textOf(v.items) : rt.throwObject(fail('SerializationException', `Can't convert value of class ${rt.fullName(v)} to class ${PACKAGES}ByteArraySerializer specified in value.serializer`))),
    JacksonJsonSerializer: v => rt.extraMethods.JsonMapper.writeValueAsString(null, v),
  }
  for (const n of Object.keys(made)) rt.extraConstruct[n] = () => new Native(n)
  /** Picks another one by the class of the value. With `all`, a class also stands for whatever extends it, and the first that fits is taken. */
  rt.extraConstruct.DelegatingByTypeSerializer = (map, all = false) => new Native('DelegatingByTypeSerializer', { list: rt.library.mapEntries(map).map(e => [e.key, e.value]), all })
  const fits = (v, ref) => (isBytes(v) ? ref.array === 1 && ref.name === 'byte' : !ref.array && rt.fits(v, { name: ref.cls?.name ?? ref.name, args: [], dims: 0 }))
  const by = {
    DelegatingByTypeSerializer({ list, all }, v) {
      const exact = list.find(([ref]) => (isBytes(v) ? fits(v, ref) : !ref.array && rt.fullName(v) === rt.fullName(ref)))
      // Java's Map.of has no order, so a class above it must not win from the class itself, and Object comes last.
      const found = exact ?? (all ? list.filter(([ref]) => fits(v, ref)).sort(([a], [b]) => (a.name === 'Object') - (b.name === 'Object'))[0] : null)
      if (!found) rt.throwObject(fail('SerializationException', `No matching delegate for type: ${rt.fullName(v)}; supported types: [${list.map(([r]) => rt.fullName(r)).join(', ')}]`))
      return written(found[1], v)
    },
  }
  const written = (serializer, v) => { const type = serializer.type; return (by[type] ? by[type](serializer, v) : (made[type] ?? made.JacksonJsonSerializer)(v)) }
  const factory = new Native('DefaultKafkaProducerFactory', { serializer: new Native(short(look('spring.kafka.producer.value-serializer')) ?? 'StringSerializer') })
  if (!made[factory.serializer.type]) throw new JavaError(`There is no serializer called ${look('spring.kafka.producer.value-serializer')}`, null, 'JSON is org.springframework.kafka.support.serializer.JacksonJsonSerializer, and texts are org.apache.kafka.common.serialization.StringSerializer.')
  rt.extraMethods.DefaultKafkaProducerFactory = { setValueSerializer(f, s) { f.serializer = s; return null } }
  const isJson = v => { let s = factory.serializer; while (s.type === 'DelegatingByTypeSerializer') s = s.list.find(([ref]) => fits(v, ref))?.[1] ?? new Native(''); return s.type === 'JacksonJsonSerializer' }

  // ---- Headers ----
  const bytes = v => (typeof v === 'object' && v !== null ? rt.bytesFrom(Array.from({ length: v.size }, (_, i) => { const b = Math.floor(v.number / 256 ** (v.size - 1 - i)) & 255; return b > 127 ? b - 256 : b })) : rt.bytesOf(v))
  const header = (key, value) => new Native('RecordHeader', { key, value })
  const headersIn = record => new Native('RecordHeaders', { record, rows: () => each(record) })
  const each = record => Object.entries(record.headers).map(([k, v]) => header(k, v))
  rt.extraConstruct.RecordHeader = (key, value) => header(key, rt.textOf(value.items))
  rt.extraMethods.RecordHeader = { key: h => h.key, value: h => bytes(h.value) }
  rt.extraMethods.RecordHeaders = {
    add(h, key, value) { if (value === undefined) h.record.headers[key.key] = key.value; else h.record.headers[key] = rt.textOf(value.items); return h },
    remove(h, key) { delete h.record.headers[key]; return h },
    lastHeader: (h, key) => (Object.hasOwn(h.record.headers, key) ? header(key, h.record.headers[key]) : null),
    headers: (h, key) => new JList(each(h.record).filter(x => x.key === key)), toArray: h => new JArray(each(h.record)),
    forEach(h, f) { each(h.record).forEach(x => rt.fn(f)(x)); return null },
  }
  rt.also.RecordHeaders = ['Headers', 'Iterable']
  rt.also.RecordHeader = ['Header']

  // ---- Records ----
  rt.extraConstruct.ProducerRecord = (topic, ...rest) => {
    const [partition, time, key, value] = rest.length >= 4 ? rest : rest.length === 3 ? [rest[0], null, rest[1], rest[2]] : [null, null, rest.length > 1 ? rest[0] : null, rest.at(-1)]
    return new Native('ProducerRecord', { record: { topic, partition, time, key: textOf(key, 'key'), value, headers: {} }, show: () => `ProducerRecord(topic=${topic}, partition=${partition}, headers=…, key=${key}, value=${rt.str(value)}, timestamp=${time})` })
  }
  const parts = { key: r => r.record.key, value: r => r.record.value, topic: r => r.record.topic, partition: r => r.record.partition, headers: r => headersIn(r.record), timestamp: r => r.record.time ?? null }
  rt.extraMethods.ProducerRecord = parts
  rt.extraMethods.ConsumerRecord = { ...parts, value: r => r.value, offset: r => r.record.offset, leaderEpoch: () => null }
  const heard = (record, value) => new Native('ConsumerRecord', { record, value, show: () => `ConsumerRecord(topic = ${record.topic}, partition = ${record.partition}, offset = ${record.offset}, key = ${record.key}, value = ${rt.str(value)})` })
  rt.extraConstruct.TopicPartition = (topic, partition) => new Native('TopicPartition', { topic, partition, same: `${topic}-${partition}`, show: () => `${topic}-${partition}` })
  rt.extraMethods.TopicPartition = { topic: t => t.topic, partition: t => t.partition }

  // ---- Messages: Spring's own way to say the same ----
  rt.extraStatics.MessageBuilder = { withPayload: payload => new Native('MessageBuilder', { payload, headers: new Map() }) }
  rt.extraMethods.MessageBuilder = {
    setHeader(b, key, value) { if (value === null) b.headers.delete(key); else b.headers.set(key, value); return b },
    build: b => new Native('Message', { payload: b.payload, headers: new Map(b.headers) }),
  }
  rt.extraMethods.Message = { getPayload: m => m.payload, getHeaders: m => rt.library.makeMap([...m.headers]) }

  // ---- Sending ----
  /** Events without a key all go to the same partition, until enough has gathered for a parcel. Then it's the turn of the next one. */
  const parcels = new Map()
  function anywhere(topic, size, text) {
    const now = parcels.get(topic) ?? { partition: size - 1, bytes: 0 }
    if (now.bytes >= PARCEL) { now.partition = (now.partition + 1) % size; now.bytes = 0 }
    now.bytes += text?.length ?? 0
    parcels.set(topic, now)
    return now.partition % size
  }
  /** How long send() waits for a Kafka that isn't there. It does so on the thread that calls it. */
  const most = Number(look('spring.kafka.producer.properties.max.block.ms') ?? 60_000)
  const typed = String(look('spring.kafka.producer.properties.spring.json.add.type.headers') ?? 'true') !== 'false'
  function sent(said) {
    const { topic, key, value, partition, headers } = said
    textOf(topic, 'topic')
    const text = value === null ? null : written(factory.serializer, value)
    const named = typed && value !== null && isJson(value) && !isBytes(value) ? { __TypeId__: `${name.replaceAll('-', '')}.${rt.fullName(value)}` } : {}
    if (!need().up || !isThere) {
      wait(most)
      rt.throwObject(fail('KafkaException', 'Send failed', { cause: fail('TimeoutException', `Topic ${topic} not present in metadata after ${most} ms.`, { home: 'org.apache.kafka.common.errors.' }), hint: 'Nobody picks up at the address of Kafka. Is it running?' }))
    }
    const size = kafka.topics.get(topic)?.length ?? 3
    if (partition !== null && partition >= size) { wait(most); rt.throwObject(fail('KafkaException', 'Send failed', { cause: fail('TimeoutException', `Partition ${partition} of topic ${topic} with partition count ${size} is not present in metadata after ${most} ms.`, { home: 'org.apache.kafka.common.errors.' }) })) }
    const record = kafka.send(name, topic, { key, value: text, headers: { ...headers, ...named }, partition: partition !== null ? num(partition) : key === null ? anywhere(topic, size, text) : undefined })
    return new Native('CompletableFuture', { done: rt.now(), value: record && new Native('SendResult', { record, said }), error: null })
  }
  const plainly = (topic, partition, key, value, headers = {}) => sent({ topic, partition, key, value, headers })
  const template = new Native('KafkaTemplate')
  rt.also.KafkaTemplate = ['KafkaOperations']
  rt.extraMethods.KafkaTemplate = {
    send(_, topic, ...rest) {
      if (topic instanceof Native && topic.type === 'ProducerRecord') return sent(topic.record)
      if (topic instanceof Native && topic.type === 'Message') {
        const { headers } = topic
        const to = headers.get(HEADERS.TOPIC) ?? rt.raise('IllegalStateException', 'No topic specified and no default topic is configured')
        const more = Object.fromEntries([...headers].filter(([k]) => ![HEADERS.TOPIC, HEADERS.KEY, HEADERS.PARTITION].includes(k)).map(([k, v]) => [k, isBytes(v) ? rt.textOf(v.items) : typeof v === 'string' ? v : JSON.stringify(toJson(rt, v))]))
        const types = Object.fromEntries([...headers].filter(([k, v]) => k in more && !isBytes(v)).map(([k, v]) => [k, rt.fullName(v)]))
        // The converter turns it into a text first. So a serializer that makes JSON of everything does that a second time.
        const value = converter() ? made.JacksonJsonSerializer(topic.payload) : topic.payload
        return plainly(to, headers.get(HEADERS.PARTITION) ?? null, headers.get(HEADERS.KEY) ?? null, value, { ...more, ...(Object.keys(types).length && { spring_json_header_types: JSON.stringify(types) }) })
      }
      const value = rest.at(-1)
      const key = rest.length > 1 ? textOf(rest.at(-2), 'key') : null
      return plainly(topic, rest.length > 2 ? rest[0] : null, key, value)
    },
    flush: () => null,
    partitionsFor: (_, topic) => new JList(need().create(topic).map((_, p) => new Native('PartitionInfo', { topic, partition: p }))),
    executeInTransaction: () => { throw new JavaError('Transactions of Kafka aren’t known here', rt.line, 'Write the event into the database, in the same transaction as everything else, and send it from there.') },
  }
  rt.extraMethods.PartitionInfo = { topic: p => p.topic, partition: p => p.partition }
  rt.extraMethods.SendResult = { getRecordMetadata: s => new Native('RecordMetadata', { record: s.record, show: () => `${s.record.topic}-${s.record.partition}@${s.record.offset}` }), getProducerRecord: s => new Native('ProducerRecord', { record: s.said }) }
  rt.extraMethods.RecordMetadata = { topic: m => m.record.topic, partition: m => m.record.partition, offset: m => m.record.offset, timestamp: m => m.record.time }

  // ---- Topics ----
  const newTopic = (topic, size, more = {}) => new Native('NewTopic', { name: topic, size, configs: {}, ...more })
  rt.extraConstruct.NewTopic = (topic, size, copies) => newTopic(topic, num(size), { copies })
  rt.extraMethods.NewTopic = { name: t => t.name, numPartitions: t => t.size }
  rt.extraStatics.TopicBuilder = { name: topic => new Native('TopicBuilder', { name: topic, size: undefined, configs: {} }) }
  rt.extraMethods.TopicBuilder = {
    partitions(b, n) { b.size = num(n); return b }, replicas: b => b, compact(b) { b.configs['cleanup.policy'] = 'compact'; return b },
    config(b, key, value) { b.configs[key] = value; return b }, build: b => newTopic(b.name, b.size, { configs: b.configs }),
  }
  rt.extraConstruct.NewTopics = (...list) => new Native('NewTopics', { list })

  rt.extraConstruct.StringJacksonJsonMessageConverter = () => new Native('StringJacksonJsonMessageConverter')
  rt.also.StringJacksonJsonMessageConverter = ['RecordMessageConverter']
  rt.extraConstants.KafkaHeaders = HEADERS
  let converts = null
  const converter = () => (converts ??= sources('RecordMessageConverter').length > 0)

  // ---- Values on their way in ----
  /** Whether a listener is at fault, or the event itself. What a listener can't do anything about, nobody tries a second time. */
  const unfit = (message, cause) => fail('ListenerExecutionFailedException', message, { cause })
  /** Reads a value as the settings of the consumer say. A `pill` is one that nobody gets past: it fails before Spring has it in its hands. */
  function reader(more) {
    const told = key => more[key] ?? look(`spring.kafka.consumer.properties.${key}`)
    const outer = short(more['value.deserializer'] ?? look('spring.kafka.consumer.value-deserializer') ?? 'StringDeserializer')
    const guarded = outer === 'ErrorHandlingDeserializer'
    const kind = guarded ? short(told('spring.deserializer.value.delegate.class')) : outer
    if (guarded && !kind) throw new JavaError('An ErrorHandlingDeserializer needs somebody who does the work', null, 'Say who: spring.kafka.consumer.properties.spring.deserializer.value.delegate.class=org.springframework.kafka.support.serializer.JacksonJsonDeserializer')
    if (!['StringDeserializer', 'JacksonJsonDeserializer', 'ByteArrayDeserializer'].includes(kind)) throw new JavaError(`There is no deserializer called ${kind}`, null, 'JSON is org.springframework.kafka.support.serializer.JacksonJsonDeserializer, and texts are org.apache.kafka.common.serialization.StringDeserializer.')
    const usual = short(told('spring.json.value.default.type'))
    const trusted = (told('spring.json.trusted.packages') ?? '').split(',').map(p => p.trim())
    const isTrusted = id => trusted.includes('*') || trusted.includes(id.split('.').slice(0, -1).join('.'))
    const typeOf = record => {
      const id = String(told('spring.json.use.type.headers') ?? 'true') !== 'false' ? record.headers.__TypeId__ : undefined
      if (id === undefined) return usual ?? rt.throwObject(fail('IllegalStateException', 'No type information in headers and no default type provided', { hint: 'Say which record it is: spring.kafka.consumer.properties.spring.json.value.default.type=…' }))
      if (!isTrusted(id)) rt.throwObject(fail('IllegalArgumentException', `The class '${id}' is not in the trusted packages: [java.util, java.lang]. If you believe this class is safe to deserialize, please provide its name. If the serialization is only done by a trusted source, you can also enable trust all (*).`))
      if (!rt.classes.has(short(id)) || id.split('.')[0] !== name.replaceAll('-', '')) rt.throwObject(fail('MessageConversionException', `failed to resolve class name. Class not found [${id}]`, { hint: 'The event carries the name of a class of the other service. Better leave it out there: spring.kafka.producer.properties.spring.json.add.type.headers=false' }))
      return short(id)
    }
    const read = record => {
      if (record.value === null) return null
      if (kind === 'StringDeserializer') return record.value
      if (kind === 'ByteArrayDeserializer') return rt.bytesOf(record.value)
      const type = typeOf(record)
      if (!rt.classes.has(type)) throw new JavaError(`There is no class called ${type}`, null, 'It’s in spring.json.value.default.type.')
      try { return fromJson(rt, JSON.parse(record.value), { name: type, args: [], dims: 0 }) } catch (e) {
        if (e.obj || e.line !== undefined) throw e
        return rt.throwObject(fail('SerializationException', `Can't deserialize data [[${[...new TextEncoder().encode(record.value)].join(', ')}]] from topic [${record.topic}]`, { cause: fail('StreamReadException', e.message) }))
      }
    }
    return record => {
      try { return read(record) } catch (e) {
        if (!e.obj) throw e
        if (guarded) { const x = fail('DeserializationException', 'failed to deserialize', { cause: e.obj }); x.raw = record.value; rt.throwObject(x) }
        throw Object.assign(e, { pill: true })
      }
    }
  }

  /** What an event says, as the type that the listener wants. */
  function payload(value, type) {
    if (value === null || typeof value !== 'string') return value === null || rt.fits(value, type) ? value : rt.throwObject(unfit('Listener method could not be invoked with the incoming message', cannot(value, type)))
    if (!converter()) {
      if (type.name === 'String' || type.name === 'Object') return value
      if (rt.classes.has(type.name) || type.args?.length || type.dims) rt.throwObject(unfit('Listener method could not be invoked with the incoming message', cannot(value, type)))
    }
    try { return fromJson(rt, converter() ? JSON.parse(value) : value, type) } catch (e) {
      if (e.obj || e.line !== undefined) throw e
      return rt.throwObject(unfit('Listener failed', converter() ? Object.assign(fail('ConversionException', 'Failed to convert from JSON', { cause: fail('StreamReadException', e.message) }), { why: e.message }) : cannot(value, type)))
    }
  }
  const cannot = (value, type) => Object.assign(fail('MessageConversionException', `Cannot convert from [${rt.fullName(value)}] to [${rt.fullType(type)}] for GenericMessage [payload=${rt.str(value)}]`), { hint: converter() || typeof value !== 'string' ? null : `Nobody has said how a text becomes a ${type.name}. A bean does: @Bean RecordMessageConverter converter() { return new StringJacksonJsonMessageConverter(); }` })
  /** What one header is for a parameter. */
  function headerFor(p, type, record, group, valueOf) {
    const { args } = mark(p, 'Header')
    const wanted = valueOf(args.value ?? args.name) ?? p.name
    const all = { ...record.headers }
    const v = wanted === HEADERS.GROUP_ID ? group : SAID[wanted] ? SAID[wanted](record) : Object.hasOwn(all, wanted) ? all[wanted] : undefined
    const missing = v === undefined || v === null
    if (missing) {
      if (valueOf(args.defaultValue) !== undefined) return fromJson(rt, valueOf(args.defaultValue), type)
      if (valueOf(args.required) === false) return type.name === 'Optional' ? rt.extraStatics.Optional?.empty?.() ?? null : null
      rt.throwObject(unfit('Listener method could not be invoked with the incoming message', fail('MessageHandlingException', `Missing header '${wanted}' for method parameter type [${['int', 'long', 'boolean', 'double'].includes(type.name) ? type.name : `class ${rt.fullType(type)}`}]`, { hint: wanted === p.name && !args.value && !args.name ? null : `Whoever sends the event has to say it, or else the listener writes required = false.` })))
    }
    if (type.name === 'byte' && type.dims === 1) return bytes(v)
    return fromJson(rt, typeof v === 'object' ? v.number : v, type)
  }

  /** Everything a method gets when it hears one event, or a whole list of them. */
  function argumentsFor(method, { records, values, batch, group, valueOf, ack }) {
    // Whoever only wants the record gets it as it came. As soon as somebody asks for more, Spring reads the event as JSON first, even if nobody wants it.
    const wants = method.params.some(p => !['ConsumerRecord', 'Acknowledgment'].includes(p.type.name)) || method.returns.name !== 'void'
    const alone = method.params.filter(p => !mark(p, 'Header') && !mark(p, 'Headers') && !['ConsumerRecord', 'Acknowledgment'].includes(p.type.name))
    if (wants && !alone.length && !batch && typeof values[0] === 'string') payload(values[0], { name: 'Object', args: [], dims: 0 })
    return method.params.map(p => {
      const { type } = p
      const [record] = records
      if (type.name === 'Acknowledgment') return ack ?? rt.throwObject(unfit('Listener failed', fail('IllegalStateException', 'No Acknowledgment available as an argument, the listener container must have a MANUAL AckMode to populate the Acknowledgment.', { hint: 'Say so in the settings: spring.kafka.listener.ack-mode=manual' })))
      if (mark(p, 'Header')) return batch ? new JList(records.map(r => headerFor(p, type.args[0], r, group, valueOf))) : headerFor(p, type, record, group, valueOf)
      if (mark(p, 'Headers')) return rt.library.makeMap([...Object.entries(record.headers).map(([k, v]) => [k, bytes(v)]), ...Object.entries(SAID).map(([k, f]) => [k, f(record)]).filter(([, v]) => v !== null), [HEADERS.GROUP_ID, group]])
      if (type.name === 'ConsumerRecord') return heard(record, values[0])
      if (batch) {
        if (type.name !== 'List') throw new JavaError(`A listener for many events gets a list of them, not a ${type.name}`, method.line, `Write List<${type.name}> ${p.name}.`)
        const [of] = type.args
        return new JList(of?.name === 'ConsumerRecord' ? records.map((r, i) => heard(r, values[i])) : values.map(v => { try { return payload(v, of) } catch (e) { if (e.obj?.cause?.cls.name !== 'ConversionException') throw e; rt.log('warn', `An event for ${method.name} doesn’t fit ${of.name}: ${e.obj.cause.why}. It stands in the list as null.`); return null } }))
      }
      const value = payload(values[0], type)
      if (value !== null || valueOf(mark(p, 'Payload')?.args.required) === false && values[0] === null || alone[0] !== p) return value
      // Nothing at all is a sign of its own: it means that whatever has this key is gone. Whoever wants to hear that has to say so.
      const x = values[0] === null ? fail('MethodArgumentNotValidException', `Could not resolve method parameter at index 0 in ${signature(method)}: 1 error(s): [Error in object '${p.name}': codes []; arguments []; default message [Payload value must not be empty]]`, { home: 'org.springframework.messaging.handler.annotation.support.', hint: `Write @Payload(required = false) ${type.name} ${p.name}, and it gets null.` }) : fail('IllegalArgumentException', 'Payload must not be null')
      return rt.throwObject(unfit(values[0] === null ? 'Listener method could not be invoked with the incoming message' : 'Listener failed', x))
    })
  }
  const signature = (m, cls) => `${m.mods.has('public') ? 'public ' : m.mods.has('protected') ? 'protected ' : m.mods.has('private') ? 'private ' : ''}${rt.fullType(m.returns)} ${cls ? `${cls.name}.` : ''}${m.name}(${m.params.map(p => rt.fullType(p.type)).join()})`

  const mishaps = installMishaps(rt, { kafka, sources, get, send: said => sent(said), say: complain })
  /** The usual end of an event that failed too often: somebody can read about it in the log, and it's skipped. */
  function complain({ cls, method }, record, e, tries, then = 'so it was skipped', level = 'error') {
    const { obj } = e
    // The wrapper only says which listener it was. What went wrong stands behind it.
    const real = obj?.cls.name === 'ListenerExecutionFailedException' && obj.cause ? obj.cause : obj
    const words = real ? rt.str(real) + (real.why ? `: ${real.why}` : '') : e.message
    const text = `${cls.name}.${method.name} couldn’t deal with the event ${record.key ?? ''} of ${record.topic}${tries > 1 ? `, ${tries} times` : ''}, ${then}: ${words}${real?.hint ? `. ${real.hint}` : ''}`
    if (level === 'warn') return rt.log('warn', text)
    rt.log('error', text, { thrown: true })
    thrown.push({ service: name, error: { text, line: e.line ?? null, obj: real } })
  }

  rt.extraConstruct.BatchListenerFailedException = (message, ...rest) => {
    const which = rest.find(v => v instanceof Native && v.type === 'ConsumerRecord')
    const at = rest.find(v => typeof v === 'number')
    return Object.assign(fail('BatchListenerFailedException', `${message}${at === undefined ? '' : ` @-${at}`}`, { cause: rest.find(v => v instanceof JObj) ?? null }), which ? { which } : { at })
  }

  // ---- Listening ----
  const mode = (look('spring.kafka.listener.ack-mode') ?? 'batch').toLowerCase().replace('-', '_')
  if (!['batch', 'record', 'manual', 'manual_immediate', 'time', 'count', 'count_time'].includes(mode)) throw new JavaError(`There is no ack-mode called ${mode}`, null, 'The usual ones are batch, record and manual.')
  let nameless = 0
  /**
   * Lets one method hear its topics. `invoke` calls it as Spring would.
   * @param more  settings of this one listener alone, such as auto.offset.reset
   */
  function listen({ cls, method, topics, id, group, batch, concurrency = 1, more = {}, valueOf: read, invoke, failed, due }) {
    const valueOf = v => (v?.t === 'field' && v.on?.name === 'KafkaHeaders' ? HEADERS[v.name] ?? (() => { throw new JavaError(`KafkaHeaders has no ${v.name}`, v.line, didYouMean(v.name, Object.keys(HEADERS))) })() : read(v))
    const manual = mode.startsWith('manual')
    const values = reader(more)
    const container = id ?? `org.springframework.kafka.KafkaListenerEndpointContainer#${nameless++}`
    const threads = new Map()
    const threadFor = p => { const n = p % concurrency; if (!threads.has(n)) threads.set(n, new Native('Thread', { name: `${container}-${n}-C-1`, done: Infinity })); return threads.get(n) }
    const listener = { cls, method, group, batch }
    let said = [] // what the records of the last round say, as far as somebody could read them
    if (!isThere) { rt.log('warn', `Connection to node -1 (${look('spring.kafka.bootstrap-servers')}) could not be established. Node may not be available.`); return { leave() {} } }
    const ear = need().join({
      service: name, id: group, names: topics, batch, manual, due, threads: concurrency, early: (more['auto.offset.reset'] ?? look('spring.kafka.consumer.auto-offset-reset')) === 'earliest',
      handle(got) {
        const records = batch ? got : [got]
        rt.onThread(threadFor(records[0].partition), () => {
          said = []
          said = records.map(values)
          const ack = manual ? new Native('Acknowledgment', { done() { records.forEach(r => ear.commit(r)) } }) : null
          const args = argumentsFor(method, { records, values: said, batch, group, valueOf, ack })
          try { invoke(args) } catch (e) {
            if (!e.obj) throw e
            rt.throwObject(unfit(`Listener method '${signature(method, cls)}' threw exception`, e.obj), e.line)
          }
        })
      },
      failed(e, records) {
        if (!e.obj) { complain(listener, records[0], e, 1); return { done: records.length } }
        if (e.pill) { complain(listener, records[0], e, 1, 'and it never gets to the ones behind it'); return { done: 0, silent: true } }
        return rt.onThread(threadFor(records[0].partition), () => (failed ?? mishaps.handle)(listener, e, records.map((r, i) => heard(r, said[i] ?? null))))
      },
    })
    return ear
  }
  rt.extraMethods.Acknowledgment = { acknowledge(a) { a.done(); return null }, nack: () => { throw new JavaError('nack isn’t known here', rt.line, 'Throw an exception, and Spring gives the event to you again.') } }

  return {
    template, listen, retryable: mishaps.retryable, isBatch: look('spring.kafka.listener.type') === 'batch', concurrency: Number(look('spring.kafka.listener.concurrency') ?? 1),
    /** What stands in the beans: topics that should be there, and who turns values into texts. */
    begin() {
      for (const s of sources('DefaultKafkaProducerFactoryCustomizer')) { const c = get(s); if (c instanceof JObj) rt.invoke(c, 'customize', [factory]); else rt.fn(c)(factory) }
      for (const s of sources('NewTopic')) { const t = get(s); need().create(t.name, t.size) }
      for (const s of sources('NewTopics')) for (const t of get(s).list) need().create(t.name, t.size)
    },
  }
}
