// What Spring for Apache Kafka does with an event that fails: it tries again, with pauses if somebody wants them
// (DefaultErrorHandler), or in topics of its own (@RetryableTopic), and in the end it goes to a topic for dead letters.
import { JavaError } from '../java/parser.js'
import { didYouMean, LONG_MAX, Native, num } from '../java/values.js'

export const MISHAP_TYPES = [
  'DefaultErrorHandler', 'CommonErrorHandler', 'DeadLetterPublishingRecoverer', 'ConsumerRecordRecoverer', 'RetryListener', 'FixedBackOff', 'ExponentialBackOff', 'ExponentialBackOffWithMaxRetries',
  'TopicSuffixingStrategy', 'SameIntervalTopicReuseStrategy', 'DltStrategy',
]
/** Nobody tries these again: they fail in the same way every time. */
const FATAL = ['DeserializationException', 'MessageConversionException', 'ConversionException', 'MethodArgumentResolutionException', 'MethodArgumentNotValidException', 'NoSuchMethodException', 'ClassCastException']
const STOP = -1
const FOR_EVER = 50 // Whoever tries again without an end gets a pause after so many times, or a check would never be over.
const ATTEMPTS = 'retry_topic-attempts'
const DUE = 'retry_topic-backoff-timestamp'
const RETRYABLE = ['attempts', 'backOff', 'timeout', 'kafkaTemplate', 'listenerContainerFactory', 'autoCreateTopics', 'numPartitions', 'replicationFactor', 'include', 'exclude', 'includeNames', 'excludeNames', 'traversingCauses', 'retryTopicSuffix', 'dltTopicSuffix', 'exceptionBasedDltRouting', 'topicSuffixingStrategy', 'sameIntervalTopicReuseStrategy', 'dltStrategy', 'autoStartDltHandler', 'concurrency']

export function installMishaps(rt, { kafka, sources, get, send, say }) {
  const enums = (name, words) => { rt.extraConstants[name] = Object.fromEntries(words.map(w => [w, new Native(name, { name: w, show: () => w })])) }
  enums('TopicSuffixingStrategy', ['SUFFIX_WITH_DELAY_VALUE', 'SUFFIX_WITH_INDEX_VALUE'])
  enums('SameIntervalTopicReuseStrategy', ['SINGLE_TOPIC', 'MULTIPLE_TOPICS'])
  enums('DltStrategy', ['NO_DLT', 'ALWAYS_RETRY_ON_ERROR', 'FAIL_ON_ERROR'])
  const causes = e => { const out = []; for (let x = e; x && !out.includes(x); x = x.cause) out.push(x); return out }
  const isOne = (e, names) => causes(e).some(x => names.some(n => rt.isA(x.cls, n)))

  // ---- Pauses ----
  rt.extraConstants.FixedBackOff = { DEFAULT_INTERVAL: 5000, UNLIMITED_ATTEMPTS: LONG_MAX }
  rt.extraConstruct.FixedBackOff = (interval = 5000, most = LONG_MAX) => new Native('FixedBackOff', { interval: num(interval), most: num(most) })
  const growing = more => new Native('ExponentialBackOff', { interval: 2000, factor: 1.5, highest: 30_000, patience: Infinity, most: Infinity, ...more })
  rt.extraConstruct.ExponentialBackOff = (interval = 2000, factor = 1.5) => growing({ interval: num(interval), factor: num(factor) })
  rt.extraConstruct.ExponentialBackOffWithMaxRetries = most => growing({ most: num(most) })
  const sets = names => Object.fromEntries(Object.entries(names).map(([name, field]) => [name, (b, v) => { b[field] = num(v); return null }]))
  rt.extraMethods.FixedBackOff = { ...sets({ setInterval: 'interval', setMaxAttempts: 'most' }), getInterval: b => b.interval, getMaxAttempts: b => b.most }
  rt.extraMethods.ExponentialBackOff = sets({ setInitialInterval: 'interval', setMultiplier: 'factor', setMaxInterval: 'highest', setMaxElapsedTime: 'patience', setMaxAttempts: 'most', setJitter: 'jitter' })
  for (const n of ['FixedBackOff', 'ExponentialBackOff']) rt.also[n] = ['BackOff', 'ExponentialBackOffWithMaxRetries']
  /** The pauses one after the other: 200, 400, 800, and then STOP. */
  function* pauses({ type, interval, most, factor, highest, patience }) {
    let ms = interval
    for (let n = 0, all = 0; n < most; n++) {
      if (type === 'FixedBackOff') { yield interval; continue }
      if (all >= patience) break
      const now = Math.min(ms, highest)
      yield now
      all += now
      ms = Math.min(ms * factor, highest)
    }
    for (;;) yield STOP
  }

  // ---- Dead letters ----
  rt.extraConstruct.DeadLetterPublishingRecoverer = (template, where = null) => new Native('DeadLetterPublishingRecoverer', { template, where })
  rt.also.DeadLetterPublishingRecoverer = ['ConsumerRecordRecoverer']
  const nothing = names => Object.fromEntries(names.map(n => [n, () => null]))
  rt.extraMethods.DeadLetterPublishingRecoverer = nothing(['setAppendOriginalHeaders', 'setFailIfSendResultIsError', 'setLogRecoveryRecord', 'setStripPreviousExceptionHeaders', 'setVerifyPartition', 'setRetainExceptionHeader', 'setThrowIfNoDestinationReturned'])
  /** What a copy of the record says about why it's here. */
  function reasons(record, e, group, kind) {
    const [x, cause = x] = [e, e.cause ?? undefined]
    const named = kind === 'dlt' ? n => `kafka_dlt-${n}` : n => `kafka_${n}`
    const first = v => (named('original-topic') in record.headers ? {} : v)
    return {
      ...first({
        [named('original-topic')]: record.topic, [named('original-partition')]: { number: record.partition, size: 4 }, [named('original-offset')]: { number: record.offset, size: 8 },
        [named('original-timestamp')]: { number: record.time, size: 8 }, [named('original-timestamp-type')]: 'CreateTime', 'kafka_dlt-original-consumer-group': group,
      }),
      [named('exception-fqcn')]: rt.fullName(x), [named('exception-cause-fqcn')]: rt.fullName(x.cls.name === 'DeserializationException' ? x : cause),
      [named('exception-message')]: x.cls.name === 'DeserializationException' ? x.message : [kind === 'dlt' ? x.message : 'Listener failed', cause === x ? null : rt.messageOf(cause)].filter(m => m !== null).join('; '),
      [named('exception-stacktrace')]: `${rt.str(x)}\n\tat …`,
    }
  }
  /** The record goes on to another topic: into the partition with the same number, if there is one. */
  function pass(got, e, topic, partition, headers) {
    const { record, value } = got
    const raw = causes(e).find(x => x.raw !== undefined)?.raw
    kafka.create(topic)
    send({ topic, partition: partition !== null && partition >= 0 && partition < kafka.topics.get(topic).length ? partition : null, key: record.key, value: raw === undefined ? value : rt.bytesOf(raw), headers: { ...record.headers, ...headers } })
  }
  function bury(recoverer, listener, got, e, count) {
    const { record } = got
    const chosen = recoverer.where ? rt.fn(recoverer.where)(got, e.obj) : { topic: `${record.topic}-dlt`, partition: record.partition }
    if (chosen === null) return say(listener, record, e, count, 'and nobody wants it as a dead letter')
    pass(got, e.obj, chosen.topic, chosen.partition, reasons(record, e.obj, listener.group, 'dlt'))
    return say(listener, record, e, count, `so it went to ${chosen.topic}`, 'warn')
  }

  // ---- Trying again, while everything behind it waits ----
  const handler = (recoverer, backOff) => new Native('DefaultErrorHandler', { recoverer, backOff, fatal: new Set(FATAL), listeners: [], choose: null })
  const isPause = v => v instanceof Native && /BackOff$/.test(v.type)
  rt.extraConstruct.DefaultErrorHandler = (...given) => handler(given.find(v => v !== null && !isPause(v)) ?? null, given.find(isPause) ?? rt.extraConstruct.FixedBackOff(0, 9))
  rt.also.DefaultErrorHandler = ['CommonErrorHandler']
  const listed = refs => refs.flatMap(r => r?.items ?? [r]).map(r => r.cls?.name ?? r.name)
  rt.extraMethods.DefaultErrorHandler = {
    addNotRetryableExceptions(h, ...refs) { listed(refs).forEach(n => h.fatal.add(n)); return null },
    addRetryableExceptions(h, ...refs) { listed(refs).forEach(n => h.fatal.delete(n)); return null },
    setRetryListeners(h, ...list) { h.listeners = list.flatMap(l => l?.items ?? [l]); return null },
    setBackOffFunction(h, f) { h.choose = f; return null },
    ...nothing(['setLogLevel', 'setAckAfterHandle', 'setCommitRecovered', 'setResetStateOnExceptionChange', 'setSeekAfterError', 'setReclassifyOnExceptionChange']),
  }
  const usual = handler(null, rt.extraConstruct.FixedBackOff(0, 9))
  const current = () => { const [s] = [...sources('DefaultErrorHandler'), ...sources('CommonErrorHandler')]; return s ? get(s) : usual }
  const tries = new Map() // Which event of a partition fails, how often it has, and how long the pauses are.

  /** @returns what kafka.join() wants to know: how many of the records are dealt with, and when the rest comes again */
  function handle(listener, e, all) {
    const h = current()
    const { record: { topic, partition } } = all[0]
    const culprit = listener.batch ? causes(e.obj).find(x => x.at !== undefined || x.which) : null
    const whole = listener.batch && !culprit // Nobody has said which one it was, so all of them come again.
    const at = culprit ? culprit.at ?? all.findIndex(g => g.record === culprit.which.record) : 0
    const got = all[at] ?? all[0]
    const { record } = got
    const key = `${listener.group} ${topic}-${partition}`
    let mine = tries.get(key)
    if (mine?.offset !== record.offset) tries.set(key, mine = { offset: record.offset, count: 0, wait: pauses((h.choose && rt.fn(h.choose)(got, e.obj)) || h.backOff) })
    mine.count++
    if (!whole) for (const l of h.listeners) if (typeof l === 'function' || l.cls) (l.cls ? (...a) => rt.invoke(l, 'failedDelivery', a) : rt.fn(l))(got, e.obj, mine.count)
    if (!isOne(e.obj, [...h.fatal])) {
      const { value: ms } = mine.wait.next()
      if (ms !== STOP) return mine.count % FOR_EVER ? { done: at, wait: ms } : { done: at, stuck: true }
    }
    const { count } = mine
    tries.delete(key)
    for (const g of whole ? all : [got]) {
      try {
        if (!h.recoverer) say(listener, g.record, e, count)
        else if (h.recoverer.type === 'DeadLetterPublishingRecoverer') bury(h.recoverer, listener, g, e, count)
        else if (h.recoverer.cls) rt.invoke(h.recoverer, 'accept', [g, e.obj])
        else rt.fn(h.recoverer)(g, e.obj)
      } catch (x) {
        if (!x.obj) throw x
        say(listener, g.record, x, 1, 'and nobody could take care of it either, so it will come again')
        return { done: at, stuck: true }
      }
    }
    return { done: whole ? all.length : at + 1 }
  }

  // ---- Trying again in a topic of its own, while everything behind it goes on ----
  /**
   * Reads @RetryableTopic, makes the topics, and lets the method hear them all.
   * @param join  lets a method hear topics: ({ topics, group, method, failed, due })
   */
  function retryable(a, { cls, method, topics, group, valueOf, filled, join }) {
    const { args } = a
    const odd = Object.keys(args).find(k => !RETRYABLE.includes(k))
    if (odd) throw new JavaError(`@RetryableTopic has no setting called ${odd}`, a.line, odd === 'backoff' ? 'It’s backOff, with a capital O.' : didYouMean(odd, RETRYABLE))
    const text = (key, otherwise) => (args[key] === undefined ? otherwise : filled(args[key])[0])
    const attempts = Number(text('attempts', '3'))
    if (!(attempts > 0)) throw new JavaError(`@RetryableTopic can’t try ${text('attempts')} times`, a.line, 'attempts is a text with a whole number, and the first try counts too: attempts = "3".')
    const pause = args.backOff?.value?.args ?? {}
    const number = (key, otherwise) => Number(pause[key] !== undefined ? valueOf(pause[key]) : pause[`${key}String`] !== undefined ? filled(pause[`${key}String`])[0] : otherwise)
    const [delay, factor, most] = [number('delay', number('value', 1000)), number('multiplier', 0), number('maxDelay', 0) || Infinity]
    const delays = Array.from({ length: attempts - 1 }, (_, i) => Math.min(Math.round(factor > 1 ? delay * factor ** i : delay), most))
    const [again, lost] = [text('retryTopicSuffix', '-retry'), text('dltTopicSuffix', '-dlt')]
    const word = key => args[key]?.name
    const byIndex = word('topicSuffixingStrategy') === 'SUFFIX_WITH_INDEX_VALUE' || (factor <= 1 && word('sameIntervalTopicReuseStrategy') === 'MULTIPLE_TOPICS')
    const suffixes = delays.map((ms, i) => (byIndex ? `${again}-${i}` : factor > 1 ? `${again}-${ms}` : again))
    const noDlt = word('dltStrategy') === 'NO_DLT'
    const size = Number(text('numPartitions', '1'))
    const names = key => (args[key] === undefined ? [] : (args[key].items ?? [args[key]]).map(v => v.name))
    const [only, never] = [names('include'), names('exclude')]
    const isHopeless = e => isOne(e, FATAL) || isOne(e, never) || (only.length > 0 && !isOne(e, only))
    const base = record => record.headers['kafka_original-topic'] ?? record.topic
    function failed(listener, e, [got]) {
      const { record } = got
      const attempt = record.headers[ATTEMPTS]?.number ?? 1
      const over = isHopeless(e.obj) || attempt >= attempts
      const about = { ...reasons(record, e.obj, group, 'retry'), [ATTEMPTS]: { number: attempt + 1, size: 4 } }
      if (over && noDlt) { say(listener, record, e, attempt); return { done: 1 } }
      const topic = base(record) + (over ? lost : suffixes[attempt - 1])
      pass(got, e.obj, topic, record.partition, over ? about : { ...about, [DUE]: { number: rt.now() + delays[attempt - 1], size: 8 } })
      say(listener, record, e, attempt, over ? `so it went to ${topic}` : `so it’s tried again in ${delays[attempt - 1]} ms, by way of ${topic}`, 'warn')
      return { done: 1 }
    }
    join({ topics, group, method, failed })
    const due = record => record.headers[DUE]?.number ?? 0
    for (const s of new Set(suffixes)) { topics.forEach(t => kafka.create(t + s, size)); join({ topics: topics.map(t => t + s), group: group + s, method, failed, due }) }
    if (noDlt) return
    topics.forEach(t => kafka.create(t + lost, size))
    const nurse = cls.methods.find(m => m.annotations?.some(x => x.name === 'DltHandler'))
    join({ topics: topics.map(t => t + lost), group: group + lost, method: nurse ?? null, failed: (listener, e, [got]) => { say(listener, got.record, e, 1); return { done: 1 } } })
  }
  return { handle, retryable }
}
