// @Scheduled: methods that Spring calls again and again. The world's clock decides when (see world/world.js).
import { JavaError } from '../java/parser.js'
import { Thrown } from '../java/values.js'
import { BEANS } from './names.js'
import { secondsOf } from './settings.js'

const mark = (it, name) => it.annotations?.find(a => a.name === name)

/** A number of milliseconds as it stands in the annotation: 5000, 5 * 1000, "5000" or "5s". */
function numberOf(v, setting, line) {
  const n = v?.t === 'literal' ? (typeof v.value === 'string' ? Math.round((secondsOf(String(setting(v.value))) ?? NaN) * 1000) : Number(v.value)) : v?.t === 'double' ? Number(v.value) : v?.t === 'binary' && v.op === '*' ? numberOf(v.left, setting, line) * numberOf(v.right, setting, line) : NaN
  if (!Number.isFinite(n)) throw new JavaError('This isn’t a number of milliseconds', line, 'Write it as @Scheduled(fixedDelay = 5000).')
  return n
}

const MOST_ROUNDS = 60
/**
 * For an app that's only looked at now and then: gives back a function that does everything that @Scheduled
 * would have done up to a moment. After a long break, only the last rounds of it.
 */
export function createTicker({ timers, rt }) {
  const due = timers.map(t => ({ ...t, at: rt.now() + t.first }))
  return until => {
    for (const t of due) if (until - t.at > MOST_ROUNDS * t.every) t.at = until - MOST_ROUNDS * t.every
    for (;;) {
      const next = due.reduce((a, b) => (!a || b.at < a.at ? b : a), null)
      if (!next || next.at > until) return
      rt.setTime(Math.max(rt.now(), next.at))
      next.run()
      next.at += Math.max(1, next.every)
    }
  }
}

/** Gives back { first, every, rate, run } for each method with @Scheduled. `rate` counts from start to start, and otherwise from end to start. */
export function timersOf(own, { get, rt, inRequest, setting }) {
  const found = own.filter(c => BEANS.some(b => mark(c, b))).flatMap(cls => cls.methods.filter(m => mark(m, 'Scheduled')).map(method => ({ cls, method })))
  if (!found.length) return []
  const timers = found.map(({ cls, method }) => {
    const { args } = mark(method, 'Scheduled')
    const name = `${cls.name}.${method.name}`
    if (method.params.length) throw new JavaError(`Encountered invalid @Scheduled method '${method.name}': Only no-arg methods may be annotated with @Scheduled`, method.line, 'Spring calls it, and has nothing to give it.')
    if (args.cron) throw new JavaError('There is no cron in here', method.line, 'Write @Scheduled(fixedDelay = 5000), in milliseconds.')
    const delay = args.fixedDelay ?? args.fixedDelayString
    const rate = args.fixedRate ?? args.fixedRateString
    if (Boolean(delay) === Boolean(rate)) throw new JavaError(`Encountered invalid @Scheduled method '${method.name}': Exactly one of the 'cron', 'fixedDelay' or 'fixedRate' attributes is required`, method.line, 'Write @Scheduled(fixedDelay = 5000), in milliseconds.')
    const first = args.initialDelay ?? args.initialDelayString
    return {
      first: first ? numberOf(first, setting, method.line) : 0, every: numberOf(delay ?? rate, setting, method.line), rate: Boolean(rate),
      /** What goes wrong in here ends this round, and not the next one. Gives back the exception. */
      run() {
        try { inRequest(() => rt.invoke(get(cls), method.name, [], method.line)) } catch (e) {
          if (!(e instanceof Thrown)) throw e
          rt.log('error', `Unexpected error occurred in scheduled task ${name}: ${rt.str(e.obj)}`)
          return { text: rt.str(e.obj), hint: e.obj.hint, line: e.line }
        }
        return null
      },
    }
  })
  if (own.some(c => mark(c, 'EnableScheduling'))) return timers
  rt.log('hint', '@Scheduled does nothing until a @Configuration class has @EnableScheduling.')
  return []
}
