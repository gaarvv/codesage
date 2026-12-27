// Dates, times and clocks, the way java.time works. All of them never change.
import { Native } from './values.js'

const DAY = 86400
const two = n => String(n).padStart(2, '0')
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

export function installTime(rt) {
  const make = (type, rank, show, json = show) => new Native(type, { rank, same: `${type}:${rank}`, show: () => show, json: () => json })
  const dateText = days => new Date(days * DAY * 1000).toISOString().slice(0, 10)
  const timeText = (s, full) => `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}${full || s % 60 ? `:${two(Math.floor(s % 60))}` : ''}`
  const date = days => make('LocalDate', days, dateText(days))
  const time = seconds => { const s = ((seconds % DAY) + DAY) % DAY; return make('LocalTime', s, timeText(s), timeText(s, true)) }
  const dateTime = seconds => { const d = Math.floor(seconds / DAY); const s = seconds - d * DAY; return make('LocalDateTime', seconds, `${dateText(d)}T${timeText(s)}`, `${dateText(d)}T${timeText(s, true)}`) }
  const instant = seconds => make('Instant', seconds, new Date(seconds * 1000).toISOString().replace('.000Z', 'Z'))
  const duration = seconds => {
    const [h, m, s] = [Math.trunc(seconds / 3600), Math.trunc(seconds / 60) % 60, seconds % 60]
    return make('Duration', seconds, seconds === 0 ? 'PT0S' : `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${s}S` : ''}`)
  }
  const bad = text => rt.raise('DateTimeParseException', `Text '${text}' could not be parsed at index 0`)
  const secondsOf = text => { const m = /^(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?$/.exec(text); return !m || m[1] > 23 || m[2] > 59 || m[3] > 59 ? bad(text) : m[1] * 3600 + m[2] * 60 + Number(m[3] ?? 0) }
  const daysOf = text => { const ms = /^\d{4}-\d\d-\d\d$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN; return Number.isNaN(ms) || dateText(ms / 1000 / DAY) !== text ? bad(text) : ms / 1000 / DAY }
  const read = {
    LocalDate: text => date(daysOf(text)), LocalTime: text => time(secondsOf(text)),
    LocalDateTime: text => { const [d, t] = text.split('T'); return t === undefined ? bad(text) : dateTime(daysOf(d) * DAY + secondsOf(t)) },
    Instant: text => { const ms = Date.parse(text); return Number.isNaN(ms) || !/Z$/.test(text) ? bad(text) : instant(ms / 1000) },
  }
  const now = clock => (clock ? clock.read() : Math.floor(Date.now() / 1000))
  const clock = (type, get) => new Native('Clock', { read: get, show: () => type })

  const stamps = {
    LocalDate: { now: c => date(Math.floor(now(c) / DAY)), of: (y, m, d) => read.LocalDate(`${y}-${two(m)}-${two(d)}`) },
    LocalTime: { now: c => time(now(c) % DAY), of: (h, m, s = 0) => time(h * 3600 + m * 60 + s) },
    LocalDateTime: { now: c => dateTime(now(c)), of: (...a) => (typeof a[0] === 'number' ? read.LocalDateTime(`${a[0]}-${two(a[1])}-${two(a[2])}T${two(a[3])}:${two(a[4])}:${two(a[5] ?? 0)}`) : dateTime(a[0].rank * DAY + a[1].rank)) },
    Instant: { now: c => instant(now(c)), ofEpochSecond: s => instant(s) },
  }
  for (const [name, table] of Object.entries(stamps)) rt.extraStatics[name] = { ...table, parse: read[name] }
  rt.extraStatics.Duration = { ofMillis: n => duration(n / 1000), ofSeconds: duration, ofMinutes: n => duration(n * 60), ofHours: n => duration(n * 3600), ofDays: n => duration(n * DAY), between: (a, b) => duration(b.rank - a.rank) }
  rt.extraStatics.Clock = { systemDefaultZone: () => clock('system', () => now()), systemUTC: () => clock('system', () => now()), fixed: at => clock('fixed', () => at.rank) }
  rt.extraStatics.ZoneId = { of: name => new Native('ZoneId', { text: name }), systemDefault: () => new Native('ZoneId', { text: 'UTC' }) }
  rt.extraConstants.Duration = { ZERO: duration(0) }
  rt.extraConstants.ZoneOffset = { UTC: new Native('ZoneOffset', { text: 'Z' }) }
  const dayNames = Object.fromEntries(DAYS.map((d, i) => [d, new Native('DayOfWeek', { rank: i + 1, same: `day:${i}`, show: () => d, json: () => d })]))
  rt.extraConstants.DayOfWeek = dayNames
  rt.extraMethods.DayOfWeek = { getValue: d => d.rank, name: d => d.show() }

  const order = { isBefore: (a, b) => a.rank < b.rank, isAfter: (a, b) => a.rank > b.rank, compareTo: (a, b) => Math.sign(a.rank - b.rank) }
  const shift = (build, unit) => ({ plus: n => a => build(a.rank + n * unit) })
  const steps = (build, units) => Object.fromEntries(Object.entries(units).flatMap(([name, unit]) => [[`plus${name}`, (a, n) => shift(build, unit).plus(n)(a)], [`minus${name}`, (a, n) => shift(build, unit).plus(-n)(a)]]))
  const dateParts = get => ({ getYear: a => Number(dateText(get(a)).slice(0, 4)), getMonthValue: a => Number(dateText(get(a)).slice(5, 7)), getDayOfMonth: a => Number(dateText(get(a)).slice(8)), getDayOfWeek: a => dayNames[DAYS[(((get(a) + 3) % 7) + 7) % 7]] })
  const timeParts = get => ({ getHour: a => Math.floor(get(a) / 3600), getMinute: a => Math.floor(get(a) / 60) % 60, getSecond: a => get(a) % 60 })
  const months = (days, n) => { const [y, m, d] = dateText(days).split('-').map(Number); const at = y * 12 + m - 1 + n; const last = new Date(Date.UTC(Math.floor(at / 12), (at % 12) + 1, 0)).getUTCDate(); return Date.UTC(Math.floor(at / 12), at % 12, Math.min(d, last)) / 1000 / DAY }
  Object.assign(rt.extraMethods, {
    LocalDate: { ...order, isEqual: (a, b) => a.rank === b.rank, ...steps(date, { Days: 1, Weeks: 7 }), plusMonths: (a, n) => date(months(a.rank, n)), minusMonths: (a, n) => date(months(a.rank, -n)), ...dateParts(a => a.rank), atStartOfDay: a => dateTime(a.rank * DAY), atTime: (a, h, m) => dateTime(a.rank * DAY + h * 3600 + m * 60) },
    LocalTime: { ...order, ...steps(time, { Hours: 3600, Minutes: 60, Seconds: 1 }), ...timeParts(a => a.rank) },
    LocalDateTime: { ...order, isEqual: (a, b) => a.rank === b.rank, ...steps(dateTime, { Days: DAY, Hours: 3600, Minutes: 60, Seconds: 1 }), plus: (a, d) => dateTime(a.rank + d.rank), minus: (a, d) => dateTime(a.rank - d.rank), ...dateParts(a => Math.floor(a.rank / DAY)), ...timeParts(a => ((a.rank % DAY) + DAY) % DAY), toLocalDate: a => date(Math.floor(a.rank / DAY)), toLocalTime: a => time(a.rank) },
    Instant: { ...order, ...steps(instant, { Seconds: 1 }), plus: (a, d) => instant(a.rank + d.rank), minus: (a, d) => instant(a.rank - d.rank), getEpochSecond: a => a.rank, toEpochMilli: a => a.rank * 1000 },
    Duration: { ...order, toMinutes: d => Math.trunc(d.rank / 60), toHours: d => Math.trunc(d.rank / 3600), toDays: d => Math.trunc(d.rank / DAY), getSeconds: d => Math.floor(d.rank), toSeconds: d => Math.floor(d.rank), toMillis: d => Math.round(d.rank * 1000), isNegative: d => d.rank < 0, isZero: d => d.rank === 0 },
    Clock: { instant: c => instant(c.read()), millis: c => c.read() * 1000 },
  })
  rt.extraStatics.UUID = { randomUUID: () => new Native('UUID', { text: crypto.randomUUID() }) }
  return read
}

export const TIME_TYPES = ['LocalDate', 'LocalTime', 'LocalDateTime', 'Instant', 'Duration', 'Clock', 'ZoneId', 'ZoneOffset', 'DayOfWeek', 'UUID']
