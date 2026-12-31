// Dates, times and clocks, the way java.time works. All of them never change.
import { Native } from './values.js'
import { isZone, momentOf, offsetAt, offsetText } from './zones.js'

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
  // An Instant has milliseconds. Dates and times in here only have whole seconds.
  const instant = seconds => { const at = Math.round(seconds * 1000) / 1000; return make('Instant', at, new Date(Math.round(at * 1000)).toISOString().replace('.000Z', 'Z')) }
  /** A moment, and what the clocks of a place show then. */
  const zoned = (at, zone) => {
    const offset = offsetAt(zone, at)
    const wall = dateTime(Math.floor(at) + offset)
    const o = offsetText(offset)
    const region = /^(Z|[+-])/.test(zone) ? '' : `[${zone}]`
    return new Native('ZonedDateTime', { rank: at, zone, offset, wall: wall.rank, same: `ZonedDateTime:${at}:${zone}`, show: () => `${wall.show()}${o}${region}`, json: () => `${wall.json()}${o}` })
  }
  const duration = seconds => {
    const [h, m, s] = [Math.trunc(seconds / 3600), Math.trunc(seconds / 60) % 60, seconds % 60]
    return make('Duration', seconds, seconds === 0 ? 'PT0S' : `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${s}S` : ''}`)
  }
  /** Two kinds of unreadable: letters where none belong, or numbers that no clock and no calendar has. */
  const bad = (text, at = 0) => rt.raise('DateTimeParseException', `Text '${text}' could not be parsed at index ${at}`)
  const wrong = (text, why) => (text === null ? rt.raise('DateTimeException', why) : rt.throwObject(rt.makeException('DateTimeParseException', `Text '${text}' could not be parsed: ${why}`, { cause: rt.makeException('DateTimeException', why), raised: true })))
  const within = (text, name, value, from, to, shown = to) => (value < from || value > to ? wrong(text, `Invalid value for ${name} (valid values ${from} - ${shown}): ${value}`) : value)
  /** Reads numbers of a fixed length with signs between them, as [length, sign, length, …], and says where that stops. */
  const fields = (text, at, ...parts) => parts.map(p => {
    const from = at
    if (typeof p === 'string') { if (text[at] !== p) bad(text, at); at++; return null }
    at += p
    return new RegExp(`^\\d{${p}}$`).test(text.slice(from, at)) ? Number(text.slice(from, at)) : bad(text, from)
  }).filter(v => v !== null)
  const secondsOf = (text, h, m, s = 0) => within(text, 'HourOfDay', h, 0, 23) * 3600 + within(text, 'MinuteOfHour', m, 0, 59) * 60 + within(text, 'SecondOfMinute', s, 0, 59)
  const clockOf = (text, start) => {
    const [h, m] = fields(text, start, 2, ':', 2)
    let [at, s] = [start + 5, 0]
    if (text[at] === ':') { [s] = fields(text, at + 1, 2); at += 3; at += /^\.\d{1,9}/.exec(text.slice(at))?.[0].length ?? 0 }
    if (at < text.length) rt.raise('DateTimeParseException', `Text '${text}' could not be parsed, unparsed text found at index ${at}`)
    return secondsOf(text, h, m, s)
  }
  const MONTHS = 'JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split(' ')
  const dayFrom = (text, y, m, d) => {
    within(text, 'MonthOfYear', m, 1, 12)
    within(text, 'DayOfMonth', d, 1, 31, '28/31')
    const day = Date.UTC(y, m - 1, d) / 1000 / DAY
    return new Date(day * DAY * 1000).getUTCMonth() === m - 1 ? day : wrong(text, d === 29 ? `Invalid date 'February 29' as '${y}' is not a leap year` : `Invalid date '${MONTHS[m - 1]} ${d}'`)
  }
  const dayOf = (text, end) => {
    const [y, m, d] = fields(text, 0, 4, '-', 2, '-', 2)
    if (end && text.length > 10) rt.raise('DateTimeParseException', `Text '${text}' could not be parsed, unparsed text found at index 10`)
    return dayFrom(text, y, m, d)
  }
  const read = {
    LocalDate: text => date(dayOf(text, true)), LocalTime: text => time(clockOf(text, 0)),
    LocalDateTime: text => { fields(text, 0, 4, '-', 2, '-', 2, 'T'); const time = clockOf(text, 11); return dateTime(dayOf(text) * DAY + time) },
    Instant: text => { const ms = Date.parse(text); return Number.isNaN(ms) || !/Z$/.test(text) ? bad(text) : instant(ms / 1000) },
  }
  const now = clock => (clock ? clock.read() : rt.now() / 1000)
  const isPlace = v => v?.type === 'ZoneId' || v?.type === 'ZoneOffset'
  // Without a clock, dates and times are those of the place where the program runs, as in real Java. An Instant is the same everywhere.
  const here = () => now() - new Date(rt.now()).getTimezoneOffset() * 60
  const wall = clock => Math.floor(clock ? (clock.local ? here() : isPlace(clock) ? now() + offsetAt(clock.text, now()) : clock.read() + (clock.zone ? offsetAt(clock.zone, clock.read()) : 0)) : here())
  const zoneOf = c => (isPlace(c) ? c.text : c?.zone ?? (c && !c.local ? 'Z' : Intl.DateTimeFormat().resolvedOptions().timeZone))
  const clock = (type, get, zone = null) => new Native('Clock', { read: get, zone, show: () => type })

  const stamps = {
    LocalDate: { now: c => date(Math.floor(wall(c) / DAY)), of: (y, m, d) => date(dayFrom(null, y, m, d)) },
    LocalTime: { now: c => time(wall(c) % DAY), of: (h, m, s) => time(secondsOf(null, h, m, s)) },
    LocalDateTime: { now: c => dateTime(wall(c)), of: (...a) => (typeof a[0] === 'number' ? dateTime(dayFrom(null, ...a.slice(0, 3)) * DAY + secondsOf(null, ...a.slice(3))) : dateTime(a[0].rank * DAY + a[1].rank)) },
    Instant: { now: c => instant(now(c)), ofEpochSecond: s => instant(s), ofEpochMilli: ms => instant(ms / 1000) },
    ZonedDateTime: { now: c => zoned(now(isPlace(c) ? null : c), zoneOf(c)), of: (d, t, z) => (z === undefined ? zoned(momentOf(t.text, d.rank), t.text) : zoned(momentOf(z.text, d.rank * DAY + t.rank), z.text)), ofInstant: (at, z) => zoned(at.rank, z.text) },
  }
  for (const [name, table] of Object.entries(stamps)) rt.extraStatics[name] = { ...table, parse: read[name] }
  rt.extraStatics.Duration = { ofMillis: n => duration(n / 1000), ofSeconds: duration, ofMinutes: n => duration(n * 60), ofHours: n => duration(n * 3600), ofDays: n => duration(n * DAY), between: (a, b) => duration(b.rank - a.rank) }
  rt.extraStatics.Clock = { systemDefaultZone: () => Object.assign(clock('system', () => now()), { local: true }), systemUTC: () => clock('system', () => now()), fixed: (at, zone) => clock('fixed', () => at.rank, zone?.text), system: zone => clock('system', () => now(), zone.text) }
  const placeOf = name => new Native('ZoneId', { text: name, same: `zone:${name}`, show: () => name })
  rt.extraStatics.ZoneId = {
    of: name => (isZone(name) ? placeOf(name) : /^[A-Za-z][\w/~.+-]+$/.test(name) ? rt.raise('ZoneRulesException', `Unknown time-zone ID: ${name}`, 'Places are written like Europe/Berlin or Asia/Kolkata.') : rt.raise('DateTimeException', `Invalid ID for region-based ZoneId, invalid format: ${name}`)),
    systemDefault: () => placeOf(Intl.DateTimeFormat().resolvedOptions().timeZone),
  }
  rt.extraConstants.Duration = { ZERO: duration(0) }
  rt.extraConstants.Instant = { EPOCH: instant(0) }
  rt.extraConstants.ZoneOffset = { UTC: new Native('ZoneOffset', { text: 'Z', show: () => 'Z' }) }
  rt.extraMethods.ZoneId = { getId: z => z.text }
  rt.moments = { zoned, dateTime, instant }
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
    LocalDateTime: { ...order, isEqual: (a, b) => a.rank === b.rank, ...steps(dateTime, { Days: DAY, Hours: 3600, Minutes: 60, Seconds: 1 }), plus: (a, d) => dateTime(a.rank + d.rank), minus: (a, d) => dateTime(a.rank - d.rank), ...dateParts(a => Math.floor(a.rank / DAY)), ...timeParts(a => ((a.rank % DAY) + DAY) % DAY), toLocalDate: a => date(Math.floor(a.rank / DAY)), toLocalTime: a => time(a.rank), atZone: (a, z) => zoned(momentOf(z.text, a.rank), z.text), toInstant: a => instant(a.rank) },
    ZonedDateTime: {
      ...order, isEqual: (a, b) => a.rank === b.rank,
      ...Object.fromEntries([['Days', DAY], ['Weeks', 7 * DAY]].flatMap(([name, unit]) => [[`plus${name}`, (a, n) => zoned(momentOf(a.zone, a.wall + n * unit), a.zone)], [`minus${name}`, (a, n) => zoned(momentOf(a.zone, a.wall - n * unit), a.zone)]])), // A day is a day, also if the clocks change.
      ...Object.fromEntries([['Hours', 3600], ['Minutes', 60], ['Seconds', 1]].flatMap(([name, unit]) => [[`plus${name}`, (a, n) => zoned(a.rank + n * unit, a.zone)], [`minus${name}`, (a, n) => zoned(a.rank - n * unit, a.zone)]])),
      plus: (a, d) => zoned(a.rank + d.rank, a.zone), minus: (a, d) => zoned(a.rank - d.rank, a.zone), ...dateParts(a => Math.floor(a.wall / DAY)), ...timeParts(a => ((a.wall % DAY) + DAY) % DAY),
      toLocalDate: a => date(Math.floor(a.wall / DAY)), toLocalTime: a => time(a.wall), toLocalDateTime: a => dateTime(a.wall), toInstant: a => instant(a.rank), toEpochSecond: a => Math.floor(a.rank), getZone: a => placeOf(a.zone), getOffset: a => new Native('ZoneOffset', { text: offsetText(a.offset), show: () => offsetText(a.offset) }), withZoneSameInstant: (a, z) => zoned(a.rank, z.text),
    },
    Instant: { ...order, ...steps(instant, { Seconds: 1 }), plus: (a, d) => instant(a.rank + d.rank), minus: (a, d) => instant(a.rank - d.rank), plusMillis: (a, n) => instant(a.rank + n / 1000), minusMillis: (a, n) => instant(a.rank - n / 1000), getEpochSecond: a => Math.floor(a.rank), toEpochMilli: a => Math.round(a.rank * 1000), atZone: (a, z) => zoned(a.rank, z.text) },
    Duration: { ...order, toMinutes: d => Math.trunc(d.rank / 60), toHours: d => Math.trunc(d.rank / 3600), toDays: d => Math.trunc(d.rank / DAY), getSeconds: d => Math.floor(d.rank), toSeconds: d => Math.floor(d.rank), toMillis: d => Math.round(d.rank * 1000), isNegative: d => d.rank < 0, isZero: d => d.rank === 0 },
    Clock: { instant: c => instant(c.read()), millis: c => Math.round(c.read() * 1000), withZone: (c, z) => clock(c.show(), c.read, z.text), getZone: c => placeOf(zoneOf(c)) },
  })
  rt.extraStatics.UUID = { randomUUID: () => new Native('UUID', { text: crypto.randomUUID() }) }
  return read
}

export const TIME_TYPES = ['LocalDate', 'LocalTime', 'LocalDateTime', 'ZonedDateTime', 'Instant', 'Duration', 'Clock', 'ZoneId', 'ZoneOffset', 'DayOfWeek', 'UUID']
