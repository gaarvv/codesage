// Dates, times and clocks, the way java.time works. All of them never change.
import { Native } from './values.js'
import { isZone, momentOf, momentsOf, offsetAt, offsetText } from './zones.js'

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
  const duration = exact => {
    const seconds = Math.round(exact * 1e9) / 1e9
    const [h, m, s] = [Math.trunc(seconds / 3600), Math.trunc(seconds / 60) % 60, (seconds % 60).toFixed(9).replace(/\.?0+$/, '').replace(/^-0$/, '0')]
    return make('Duration', seconds, seconds === 0 ? 'PT0S' : `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s !== '0' ? `${s}S` : ''}`)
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
    ZonedDateTime: text => { const [, at, offset, region] = /^(.+?)(Z|[+-]\d\d:\d\d)(?:\[(.+)\])?$/.exec(text) ?? bad(text); return zoned(momentOf(region ?? offset, read.LocalDateTime(at).rank), region ?? offset) },
    Instant: text => { const ms = Date.parse(text); return Number.isNaN(ms) || !/Z$/.test(text) ? bad(text) : instant(ms / 1000) },
  }
  /** A clock that somebody has written themselves is a Clock inside, too. */
  const own = c => c?.base ?? c
  const now = clock => (clock ? own(clock).read() : rt.now() / 1000)
  const isPlace = v => v?.type === 'ZoneId' || v?.type === 'ZoneOffset'
  // Without a clock, dates and times are those of the place where the program runs, as in real Java. An Instant is the same everywhere.
  const here = () => now() - new Date(rt.now()).getTimezoneOffset() * 60
  const placed = (at, zone) => at + (zone ? offsetAt(zone, at) : 0)
  const wall = given => { const clock = own(given); return Math.floor(clock ? (clock.local ? here() : isPlace(clock) ? now() + offsetAt(clock.text, now()) : placed(clock.read(), clock.zone)) : here()) }
  const zoneOf = given => { const c = own(given); return (isPlace(c) ? c.text : c?.zone ?? (c && !c.local ? 'Z' : Intl.DateTimeFormat().resolvedOptions().timeZone)) }
  const clock = (type, get, zone = null) => new Native('Clock', { read: get, zone, show: () => type })
  /** What a class gets that extends Clock: it says what time it is, and we ask it. */
  rt.clockOf = obj => Object.defineProperty(clock('own', () => rt.invoke(obj, 'instant', []).rank), 'zone', { get: () => rt.invoke(obj, 'getZone', []).text })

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
  rt.extraConstants.Instant = { EPOCH: instant(0), MIN: make('Instant', -31557014167219200, '-1000000000-01-01T00:00:00Z'), MAX: make('Instant', 31556889864403199, '+1000000000-12-31T23:59:59.999999999Z') }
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
  const years = (days, n) => months(days, 12 * n)
  /** The parts of a date that somebody sets to a number of their own. */
  const onDay = (days, d) => { const text = dateText(days); return dayFrom(null, Number(text.slice(0, 4)), Number(text.slice(5, 7)), d) }
  const lastOf = days => Number(dateText(months(onDay(days, 1), 1) - 1).slice(8))
  const isLeap = days => lastOf(dayFrom(null, Number(dateText(days).slice(0, 4)), 2, 1)) === 29

  // ---- Units: MINUTES, HOURS, DAYS ----
  const LENGTHS = { MILLIS: 0.001, SECONDS: 1, MINUTES: 60, HOURS: 3600, HALF_DAYS: DAY / 2, DAYS: DAY, WEEKS: 7 * DAY, MONTHS: null, YEARS: null }
  const units = Object.fromEntries(Object.entries(LENGTHS).map(([name, length], rank) => { const show = name[0] + name.slice(1).toLowerCase().replace(/_d/, 'D'); return [name, new Native('ChronoUnit', { name, length, rank, same: `unit:${name}`, show: () => show, json: () => name })] }))
  rt.extraConstants.ChronoUnit = units
  /** How many whole units lie between two dates or times? */
  function between(unit, a, b) {
    const [from, to] = [a, b].map(t => (t.type === 'LocalDate' ? t.rank * DAY : t.wall ?? t.rank))
    if (a.type === 'LocalDate' && unit.length !== null && unit.length < DAY || a.type === 'Instant' && (unit.length === null || unit.length > DAY)) rt.raise('UnsupportedTemporalTypeException', `Unsupported unit: ${unit.show()}`)
    if (unit.length !== null) return Math.trunc((unit.length < DAY ? (a.wall === undefined ? to - from : b.rank - a.rank) : to - from) / unit.length) + 0
    const split = s => [...dateText(Math.floor(s / DAY)).split('-').map(Number), s - Math.floor(s / DAY) * DAY]
    const [[y, m, d, s], [y2, m2, d2, s2]] = [split(from), split(to)]
    const n = (y2 - y) * 12 + m2 - m
    const rest = (d2 - d) * DAY + s2 - s
    const whole = n > 0 && rest < 0 ? n - 1 : n < 0 && rest > 0 ? n + 1 : n
    return unit.name === 'YEARS' ? Math.trunc(whole / 12) + 0 : whole
  }
  rt.extraMethods.ChronoUnit = { between, name: u => u.name, ordinal: u => u.rank + 3, compareTo: (a, b) => Math.sign(a.rank - b.rank) }
  /** 10:47 to HOURS is 10:00. */
  const cutTo = (seconds, unit) => {
    if (unit.length === null || unit.length > DAY) rt.raise('UnsupportedTemporalTypeException', 'Unit is too large to be used for truncation')
    return unit.length < 1 ? Math.floor(seconds * 1000) / 1000 : Math.floor(seconds / unit.length) * unit.length
  }
  const offsetDateTime = (at, offset) => { const wall = dateTime(Math.floor(at) + offset); const o = offsetText(offset); return new Native('OffsetDateTime', { rank: at, offset, wall: wall.rank, same: `OffsetDateTime:${at}:${offset}`, show: () => `${wall.show()}${o}`, json: () => `${wall.json()}${o}` }) }
  const offsetOf = a => new Native('ZoneOffset', { text: offsetText(a.offset), show: () => offsetText(a.offset) })
  Object.assign(rt.extraMethods, {
    OffsetDateTime: { ...order, isEqual: (a, b) => a.rank === b.rank, toInstant: a => instant(a.rank), toLocalDateTime: a => dateTime(a.wall), getOffset: offsetOf, toEpochSecond: a => Math.floor(a.rank) },
    LocalDate: { plusYears: (a, n) => date(years(a.rank, n)), minusYears: (a, n) => date(years(a.rank, -n)), withDayOfMonth: (a, d) => date(onDay(a.rank, d)), lengthOfMonth: a => lastOf(a.rank), isLeapYear: a => isLeap(a.rank), getDayOfYear: a => a.rank - dayFrom(null, Number(dateText(a.rank).slice(0, 4)), 1, 1) + 1, ...order, isEqual: (a, b) => a.rank === b.rank, ...steps(date, { Days: 1, Weeks: 7 }), plusMonths: (a, n) => date(months(a.rank, n)), minusMonths: (a, n) => date(months(a.rank, -n)), ...dateParts(a => a.rank), atStartOfDay: (a, z) => (z === undefined ? dateTime(a.rank * DAY) : zoned(momentOf(z.text, a.rank * DAY), z.text)), atTime: (a, h, m) => dateTime(a.rank * DAY + h * 3600 + m * 60) },
    LocalTime: { truncatedTo: (a, u) => time(cutTo(a.rank, u)), ...order, ...steps(time, { Hours: 3600, Minutes: 60, Seconds: 1 }), ...timeParts(a => a.rank) },
    LocalDateTime: {
      truncatedTo: (a, u) => dateTime(cutTo(a.rank, u)),
      ...Object.fromEntries([['Months', months], ['Years', years]].flatMap(([name, go]) => [[`plus${name}`, 1], [`minus${name}`, -1]].map(([method, way]) => [method, (a, n) => dateTime(go(Math.floor(a.rank / DAY), way * n) * DAY + a.rank - Math.floor(a.rank / DAY) * DAY)]))),
      withDayOfMonth: (a, d) => dateTime(onDay(Math.floor(a.rank / DAY), d) * DAY + a.rank - Math.floor(a.rank / DAY) * DAY),
      withHour: (a, h) => dateTime(a.rank + (within(null, 'HourOfDay', h, 0, 23) - (Math.floor(a.rank / 3600) - Math.floor(a.rank / DAY) * 24)) * 3600),
      withMinute: (a, m) => dateTime(a.rank + (within(null, 'MinuteOfHour', m, 0, 59) - (Math.floor(a.rank / 60) - Math.floor(a.rank / 3600) * 60)) * 60),
      withSecond: (a, s) => dateTime(a.rank + within(null, 'SecondOfMinute', s, 0, 59) - (a.rank - Math.floor(a.rank / 60) * 60)),
      ...order, isEqual: (a, b) => a.rank === b.rank, ...steps(dateTime, { Days: DAY, Hours: 3600, Minutes: 60, Seconds: 1 }), plus: (a, d) => dateTime(a.rank + d.rank), minus: (a, d) => dateTime(a.rank - d.rank), ...dateParts(a => Math.floor(a.rank / DAY)), ...timeParts(a => ((a.rank % DAY) + DAY) % DAY), toLocalDate: a => date(Math.floor(a.rank / DAY)), toLocalTime: a => time(a.rank), atZone: (a, z) => zoned(momentOf(z.text, a.rank), z.text), toInstant: a => instant(a.rank) },
    ZonedDateTime: {
      ...order, isEqual: (a, b) => a.rank === b.rank,
      ...Object.fromEntries([['Days', DAY], ['Weeks', 7 * DAY]].flatMap(([name, unit]) => [[`plus${name}`, (a, n) => zoned(momentOf(a.zone, a.wall + n * unit), a.zone)], [`minus${name}`, (a, n) => zoned(momentOf(a.zone, a.wall - n * unit), a.zone)]])), // A day is a day, also if the clocks change.
      ...Object.fromEntries([['Hours', 3600], ['Minutes', 60], ['Seconds', 1]].flatMap(([name, unit]) => [[`plus${name}`, (a, n) => zoned(a.rank + n * unit, a.zone)], [`minus${name}`, (a, n) => zoned(a.rank - n * unit, a.zone)]])),
      plus: (a, d) => zoned(a.rank + d.rank, a.zone), minus: (a, d) => zoned(a.rank - d.rank, a.zone), ...dateParts(a => Math.floor(a.wall / DAY)), ...timeParts(a => ((a.wall % DAY) + DAY) % DAY),
      toLocalDate: a => date(Math.floor(a.wall / DAY)), toLocalTime: a => time(a.wall), toLocalDateTime: a => dateTime(a.wall), toInstant: a => instant(a.rank), toEpochSecond: a => Math.floor(a.rank), getZone: a => placeOf(a.zone), getOffset: offsetOf, toOffsetDateTime: a => offsetDateTime(a.rank, a.offset), truncatedTo: (a, u) => { const wall = cutTo(a.wall, u); return zoned(momentsOf(a.zone, wall).find(at => at === wall - a.offset) ?? momentOf(a.zone, wall), a.zone) }, withZoneSameInstant: (a, z) => zoned(a.rank, z.text),
    },
    Instant: { truncatedTo: (a, u) => instant(cutTo(a.rank, u)), ...order, ...steps(instant, { Seconds: 1 }), plus: (a, d) => instant(a.rank + d.rank), minus: (a, d) => instant(a.rank - d.rank), plusMillis: (a, n) => instant(a.rank + n / 1000), minusMillis: (a, n) => instant(a.rank - n / 1000), getEpochSecond: a => Math.floor(a.rank), toEpochMilli: a => Math.round(a.rank * 1000), atZone: (a, z) => zoned(a.rank, z.text) },
    Duration: { ...order, toMinutes: d => Math.trunc(d.rank / 60), toHours: d => Math.trunc(d.rank / 3600), toDays: d => Math.trunc(d.rank / DAY), getSeconds: d => Math.floor(d.rank), toSeconds: d => Math.floor(d.rank), toMillis: d => Math.floor(Math.round(d.rank * 1e9) / 1e6), toNanos: d => Math.round(d.rank * 1e9), isNegative: d => d.rank < 0, isPositive: d => d.rank > 0,
      plus: (a, b) => duration(a.rank + b.rank), minus: (a, b) => duration(a.rank - b.rank), multipliedBy: (a, n) => duration(a.rank * n), negated: a => duration(-a.rank), abs: a => duration(Math.abs(a.rank)),
      dividedBy: (a, b) => (typeof b === 'object' ? Math.trunc(a.rank / b.rank) : duration(Math.trunc(Math.round(a.rank * 1e9) / b) / 1e9)),
      ...Object.fromEntries(Object.entries({ Millis: 0.001, Seconds: 1, Minutes: 60, Hours: 3600, Days: DAY }).flatMap(([unit, size]) => [[`plus${unit}`, (a, n) => duration(a.rank + n * size)], [`minus${unit}`, (a, n) => duration(a.rank - n * size)]])),
      isZero: d => d.rank === 0 },
    Clock: { instant: c => instant(c.read()), millis: c => Math.round(c.read() * 1000), withZone: (c, z) => clock(c.show(), c.read, z.text), getZone: c => placeOf(zoneOf(c)) },
  })
  rt.extraStatics.UUID = { randomUUID: () => new Native('UUID', { text: crypto.randomUUID() }) }
  return read
}

export const TIME_TYPES = ['LocalDate', 'LocalTime', 'LocalDateTime', 'ZonedDateTime', 'Instant', 'Duration', 'Clock', 'ZoneId', 'ZoneOffset', 'DayOfWeek', 'ChronoUnit', 'OffsetDateTime', 'UUID']
