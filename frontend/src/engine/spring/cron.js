// Timetables: "0 0 8 * * MON-FRI" is every weekday at eight. The way Spring reads them, with a field for the
// seconds in front. CronExpression is this for the learner's own code, and @Scheduled(cron = …) uses it too.
import { Native } from '../java/values.js'
import { changeNear, momentsOf, offsetAt } from '../java/zones.js'

const DAY = 86400
const MACROS = { '@yearly': '0 0 0 1 1 *', '@annually': '0 0 0 1 1 *', '@monthly': '0 0 0 1 * *', '@weekly': '0 0 0 * * 0', '@daily': '0 0 0 * * *', '@midnight': '0 0 0 * * *', '@hourly': '0 0 * * * *' }
const FIELDS = [
  { name: 'SecondOfMinute', from: 0, to: 59 }, { name: 'MinuteOfHour', from: 0, to: 59 }, { name: 'HourOfDay', from: 0, to: 23 },
  { name: 'DayOfMonth', from: 1, to: 31, shown: '28/31' }, { name: 'MonthOfYear', from: 1, to: 12, words: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] },
  { name: 'DayOfWeek', from: 1, to: 7, words: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] },
]
class Wrong extends Error {}
const fail = why => { throw new Wrong(why) }
const whole = text => (/^[+-]?\d+$/.test(text) ? Number(text) : fail(text === '' ? 'For input string: ""' : `For input string: "${text}"`))
const checked = (n, { name, from, to, shown = to }) => (name === 'DayOfWeek' && n === 0 ? 0 : n < from || n > to ? fail(`Invalid value for ${name} (valid values ${from} - ${shown}): ${n}`) : n)

/** The numbers that a part such as 8-18/2 stands for. */
function numbersOf(part, field) {
  const [range, step] = part.includes('/') ? [part.slice(0, part.indexOf('/')), part.slice(part.indexOf('/') + 1)] : [part, null]
  let [low, high] = [field.from, field.to]
  if (range !== '*') {
    const dash = range.indexOf('-')
    if (dash < 0) { low = high = checked(whole(range), field); if (step !== null) high = field.to } else {
      [low, high] = [checked(whole(range.slice(0, dash)), field), checked(whole(range.slice(dash + 1)), field)]
      if (field.name === 'DayOfWeek' && low === 7) low = 0
      if (low > high) fail('Minimum value must be less than maximum value')
    }
  }
  const by = step === null ? 1 : whole(step)
  if (by <= 0) fail('Incrementer delta must be 1 or higher')
  const out = []
  for (let n = low; n <= high; n += by) out.push(field.name === 'DayOfWeek' && n === 0 ? 7 : n)
  return out
}
/** Fields that no list of numbers can stand for: the last day, the weekday next to the 15th, the second Tuesday. */
function special(part, field) {
  if (field.name === 'DayOfMonth') {
    if (part === 'L') return ({ day, last }) => day === last
    if (part === 'LW') return ({ day, last, week }) => day === last - Math.max(0, ((week - day + last - 1) % 7 + 7) % 7 + 1 - 5)
    if (/^L-\d+$/.test(part)) return ({ day, last }) => day === last - Number(part.slice(2))
    if (/^\d+W$/.test(part)) {
      const n = checked(Number(part.slice(0, -1)), field)
      return ({ day, last, week }) => {
        const on = ((week - day + n - 1) % 7 + 7) % 7 + 1 // the day of the week of that date
        return n <= last && day === (on === 6 ? (n === 1 ? 3 : n - 1) : on === 7 ? (n === last ? n - 2 : n + 1) : n)
      }
    }
  }
  if (field.name === 'DayOfWeek') {
    const last = /^(\d)L$/.exec(part)
    if (last) { const n = checked(Number(last[1]), field) || 7; return m => m.week === n && m.day > m.last - 7 }
    const nth = /^(\d)#(\d)$/.exec(part)
    if (nth) { const n = checked(Number(nth[1]), field) || 7; return m => m.week === n && Math.ceil(m.day / 7) === Number(nth[2]) }
  }
  return null
}
/** Reads one of the six fields: a sorted list of numbers, or a question about a day. */
function readField(text, field) {
  let value = text
  if (field.words) field.words.forEach((w, i) => { value = value.toUpperCase().replaceAll(w, String(i + 1)) })
  if (value === '?' && field.name.startsWith('Day')) value = '*'
  try {
    const parts = value.split(',').map(p => special(p, field) ?? numbersOf(p, field))
    if (!parts.some(p => typeof p === 'function')) return [...new Set(parts.flat())].sort((a, b) => a - b)
    return m => parts.some(p => (typeof p === 'function' ? p(m) : p.includes(field.name === 'DayOfMonth' ? m.day : m.week)))
  } catch (e) { if (!(e instanceof Wrong)) throw e; throw new Wrong(`${e.message} '${value}'`, { cause: e }) }
}

/**
 * Reads a timetable. Throws an Error that says what's wrong, in Spring's words.
 * Gives back { text, after(wall) }: the next time, in seconds as the clock on the wall shows them, or null.
 */
export function readCron(text) {
  if (!text?.trim()) throw new Wrong('Expression must not be empty')
  const fields = (MACROS[text.toLowerCase()] ?? text).trim().split(/\s+/)
  if (fields.length !== 6) throw new Wrong(`Cron expression must consist of 6 fields (found ${fields.length} in "${text}")`)
  let read
  try { read = fields.map((f, i) => readField(f, FIELDS[i])) } catch (e) { if (!(e instanceof Wrong)) throw e; throw new Wrong(`${e.message} in cron expression "${text}"`, { cause: e }) }
  const [seconds, minutes, hours, days, months, week] = read
  const fits = (f, m, n) => (typeof f === 'function' ? f(m) : f.includes(n))
  /** The first time of a day that isn't before `from`, in seconds since midnight. */
  function timeFrom(from) {
    for (const h of hours) {
      if (h * 3600 + 3599 < from) continue
      for (const m of minutes) {
        if (h * 3600 + m * 60 + 59 < from) continue
        for (const s of seconds) if (h * 3600 + m * 60 + s >= from) return h * 3600 + m * 60 + s
      }
    }
    return null
  }
  return {
    text,
    after(wall) {
      const start = Math.floor(wall) + 1
      let d = Math.floor(start / DAY)
      let from = start - d * DAY
      const first = new Date(d * DAY * 1000).getUTCFullYear()
      for (;;) {
        const date = new Date(d * DAY * 1000)
        const [y, month, day] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()]
        if (y > first + 366) return null
        if (!months.includes(month)) { d = Date.UTC(y, month, 1) / 1000 / DAY; from = 0; continue }
        const m = { day, week: date.getUTCDay() || 7, last: new Date(Date.UTC(y, month, 0)).getUTCDate() }
        if (fits(days, m, day) && fits(week, m, m.week)) { const at = timeFrom(from); if (at !== null) return d * DAY + at }
        d++
        from = 0
      }
    },
  }
}

/** The next moment after another one, for the clocks of a place. A time that they skip is left out, and one that comes twice counts twice. */
export function nextMoment(cron, moment, zone) {
  const now = Math.floor(moment)
  const near = changeNear(zone, now)
  if (!near) {
    for (let wall = now + offsetAt(zone, now); (wall = cron.after(wall)) !== null;) { const [at] = momentsOf(zone, wall); if (at !== undefined) return at }
    return null
  }
  const [low, high] = [Math.min(near.before, near.after), Math.max(near.before, near.after)]
  let best = null
  for (let wall = cron.after(now + low); wall !== null && (best === null || wall - high < best); wall = cron.after(wall)) {
    const at = momentsOf(zone, wall).find(t => t > now)
    if (at !== undefined && (best === null || at < best)) best = at
  }
  return best
}

export const CRON_TYPES = ['CronExpression']
/** CronExpression.parse("0 0 8 * * *").next(LocalDateTime.now()) */
export function installCron(rt) {
  rt.extraStatics.CronExpression = {
    parse(text) {
      try { const cron = readCron(text); return new Native('CronExpression', { cron, same: `cron:${text}`, show: () => text }) } catch (e) { if (!(e instanceof Wrong)) throw e; return rt.raise('IllegalArgumentException', e.message) }
    },
    isValidExpression(text) { try { readCron(text); return true } catch { return false } },
  }
  rt.extraMethods.CronExpression = {
    next({ cron }, from) {
      if (from.type === 'ZonedDateTime') { const at = nextMoment(cron, from.rank, from.zone); return at === null ? null : rt.moments.zoned(at, from.zone) }
      if (from.type === 'LocalDateTime') { const at = cron.after(from.rank); return at === null ? null : rt.moments.dateTime(at) }
      return rt.raise('UnsupportedTemporalTypeException', 'Unsupported field: SecondOfMinute', 'Give it a LocalDateTime or a ZonedDateTime. An Instant has no hours, as those depend on the place.')
    },
  }
}
