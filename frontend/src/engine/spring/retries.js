// Trying again: @Retryable, @ConcurrencyLimit and the RetryTemplate. All of it in steps (see java/steps.js),
// so that a task in the background can wait for its next try while others work.
import { JavaError } from '../java/parser.js'
import { JArray, Native, num, Thrown } from '../java/values.js'
import { secondsOf } from './settings.js'

export const RETRY_TYPES = ['RetryTemplate', 'RetryPolicy', 'RetryPolicyBuilder']
const UNITS = { NANOSECONDS: 1e-6, MICROSECONDS: 1e-3, MILLISECONDS: 1, SECONDS: 1000, MINUTES: 60_000, HOURS: 3_600_000, DAYS: 86_400_000 }
const mark = (it, name) => it?.annotations?.find(a => a.name === name)
const START = { tries: 3, delay: 1000, jitter: 0, multiplier: 1, most: Infinity, patience: 0, includes: [], excludes: [], test: null }

export function installRetries(rt, { own, constant, setting }) {
  const isOn = own.some(c => mark(c, 'EnableResilientMethods'))
  const lost = ['Retryable', 'ConcurrencyLimit'].find(n => own.some(c => [c, ...c.methods].some(x => mark(x, n))))
  if (!isOn && lost) rt.log('hint', `@${lost} does nothing until a @Configuration class has @EnableResilientMethods.`)

  // ---- Trying again ----
  /** An exception counts, and so does what stands behind it. */
  const isOne = (e, names) => { for (let x = e; x?.cls; x = x.cause) if (names.some(n => rt.isA(x.cls, n))) return true; return false }
  const fits = (plan, e) => !(plan.excludes.length && isOne(e, plan.excludes)) && (!plan.includes.length || isOne(e, plan.includes)) && (!plan.test || rt.fn(plan.test)(e) === true)
  /** How long the pauses are: 200, 400, 800, but never more than `most`. */
  function* pauses({ delay, multiplier, most, jitter }) {
    for (let ms = delay; ; ms = Math.min(ms * multiplier, most)) {
      const now = Math.min(ms, most)
      yield jitter ? Math.round(Math.min(most, Math.max(delay, now - jitter) + Math.random() * (now + jitter - Math.max(delay, now - jitter)))) : now
    }
  }
  /** Runs the work, and again when it fails. Throws what the last try threw. `onFail` hears about each exception. */
  function* again(plan, work, onFail = () => {}) {
    const wait = pauses(plan)
    const began = rt.now()
    for (let left = plan.tries; ; left--) {
      try { return yield* work() } catch (e) {
        if (!(e instanceof Thrown)) throw e
        onFail(e)
        const ms = wait.next().value
        if (left <= 0 || !fits(plan, e.obj) || (plan.patience && rt.now() - began + ms > plan.patience)) throw e
        if (ms) yield ms
      }
    }
  }
  const plans = new Map()
  function planOf(a, line) {
    if (plans.has(a)) return plans.get(a)
    const { args } = a
    const unit = args.timeUnit ? UNITS[constant(args.timeUnit)] : 1
    const names = v => (v === undefined ? [] : (v.items ?? [v]).map(x => x.name))
    const wrong = (key, said) => { throw new JavaError(`@Retryable can’t use ${said} as its ${key}`, line, 'A delay is a number of milliseconds, or a text like "200ms".') }
    const time = (key, otherwise) => {
      if (args[key] !== undefined) return Number(constant(args[key])) * unit
      if (args[`${key}String`] === undefined) return otherwise
      const said = setting(constant(args[`${key}String`])).trim()
      return /^\d+$/.test(said) ? Number(said) * unit : Math.round((secondsOf(said) ?? wrong(key, said)) * 1000)
    }
    const count = (key, otherwise) => (args[key] !== undefined ? Number(constant(args[key])) : args[`${key}String`] !== undefined ? Number(setting(constant(args[`${key}String`]))) : otherwise)
    const plan = { tries: count('maxRetries', 3), delay: time('delay', 1000), jitter: time('jitter', 0), multiplier: count('multiplier', 1), most: time('maxDelay', Infinity), patience: time('timeout', 0), includes: names(args.value ?? args.includes), excludes: names(args.excludes), test: null }
    if (args.predicate) { const p = rt.construct(rt.classes.get(args.predicate.name), [], line); plan.test = e => rt.invoke(p, 'shouldRetry', [null, e]) }
    plans.set(a, plan)
    return plan
  }

  // ---- Not too many at once ----
  const doors = new Map() // for each method the places behind its door: { until, waiting }
  function* limited(a, key, what, work) {
    const said = a.args.limitString !== undefined ? Number(setting(constant(a.args.limitString))) : Number(constant(a.args.limit ?? a.args.value) ?? 1)
    if (said < 0) return yield* work()
    if (!doors.has(key)) doors.set(key, { places: [], waiting: [] })
    const door = doors.get(key)
    const free = () => door.places.find(p => p.until <= rt.now()) ?? (door.places.length < said ? door.places[door.places.push({ until: 0 }) - 1] : null)
    const until = a.args.accessTimeout === undefined ? Infinity : rt.now() + secondsOf(setting(constant(a.args.accessTimeout))) * 1000
    let place
    while (!(place = free())) {
      if (constant(a.args.policy) === 'REJECT') rt.raise('InvocationRejectedException', `Concurrency limit reached: ${said} ${what}`, `${what} lets only ${said} in at a time, and turns everybody else away.`)
      const soon = Math.min(...door.places.map(p => p.until))
      const late = () => rt.raise('InvocationRejectedException', `Timeout reached while waiting for access within concurrency limit: ${said} ${what}`, 'accessTimeout says how long somebody waits here at most.')
      const left = until - rt.now()
      if (soon < Infinity) { yield Math.min(soon - rt.now(), left); if (left < soon - rt.now()) late() } else if (yield { sign: wake => door.waiting.push(wake), ...(until < Infinity && { limit: left }) }) late()
    }
    place.until = Infinity
    try { return yield* work() } finally { place.until = rt.now(); door.waiting.shift()?.() }
  }

  const of = (obj, method) => (isOn ? [mark(method, 'Retryable') ?? mark(obj.cls, 'Retryable'), mark(method, 'ConcurrencyLimit') ?? mark(obj.cls, 'ConcurrencyLimit')] : [])
  /** What stands around a method of a bean, in steps. `work` makes the steps of one try. */
  function* around(obj, method, work) {
    const [retry, limit] = of(obj, method)
    const one = limit ? () => limited(limit, `${obj.isBean}.${mark(method, 'ConcurrencyLimit') ? method.name + method.params.length : ''}`, `${obj.cls.name}.${method.name}`, work) : work
    return retry ? yield* again(planOf(retry, retry.line ?? method.line), one) : yield* one()
  }

  // ---- The same by hand ----
  const policy = more => new Native('RetryPolicy', { ...START, ...more })
  const builder = more => new Native('RetryPolicyBuilder', { ...START, ...more })
  const ms = d => d.rank * 1000
  const change = (key, read) => (b, v) => builder({ ...b, [key]: read(v) })
  const classes = (key, b, all) => builder({ ...b, [key]: [...b[key], ...all.flatMap(c => c.items ?? [c]).map(c => c.name)] })
  rt.extraStatics.RetryPolicy = { builder: () => builder({}), withDefaults: () => policy({}), withMaxRetries: n => policy({ tries: num(n) }) }
  rt.extraMethods.RetryPolicyBuilder = {
    maxRetries: change('tries', num), delay: change('delay', ms), jitter: change('jitter', ms), multiplier: change('multiplier', num), maxDelay: change('most', ms), timeout: change('patience', ms), predicate: change('test', f => f),
    includes: (b, ...all) => classes('includes', b, all), excludes: (b, ...all) => classes('excludes', b, all), build: b => policy({ ...b, type: undefined }),
  }
  rt.extraConstruct.RetryTemplate = (p = policy({})) => new Native('RetryTemplate', { policy: p })
  function* execute(t, f) {
    const failed = []
    try { return yield* again(t.policy, () => rt.steps.call(f), e => failed.push(e.obj)) } catch (e) {
      if (!(e instanceof Thrown) || !failed.length) throw e
      const [last, ...others] = [...failed].reverse()
      return rt.throwObject(rt.makeException('RetryException', `Retry policy for operation '${f.code?.env?.cls?.name ?? f.cls?.name ?? 'Task'}$$Lambda' exhausted; aborting execution`, { cause: last, suppressed: others.reverse(), retries: failed.length - 1 }))
    }
  }
  function* invoke(t, f) { return yield* again(t.policy, () => rt.steps.call(f)) }
  rt.extraSteps.RetryTemplate = { execute, invoke }
  rt.extraMethods.RetryTemplate = { execute: (t, f) => rt.drive(execute(t, f)) ?? null, invoke: (t, f) => rt.drive(invoke(t, f)) ?? null, setRetryPolicy: (t, p) => { t.policy = p }, getRetryPolicy: t => t.policy }
  rt.extraMethods.RetryException = { getRetryCount: e => e.retries ?? 0, getSuppressed: e => new JArray(e.suppressed ?? [], 'Throwable'), getLastException: e => e.cause }

  return { isOn, touches: (obj, method) => of(obj, method).some(Boolean), around }
}
