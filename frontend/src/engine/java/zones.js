// Time zones: how far the clocks of a place are ahead, and when they change.
const DAY = 86400
const formats = new Map()

/** "+05:30" or "Z", in seconds. Anything else gives null. */
const fixed = zone => {
  if (['Z', 'UTC', 'GMT', 'UT'].includes(zone)) return 0
  const m = /^(?:UTC|GMT)?([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(zone)
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3] ?? 0) * 60) : null
}
/** Whether somebody knows this place. */
export function isZone(zone) {
  if (fixed(zone) !== null) return true
  try { formatOf(zone); return /^[A-Z]/.test(zone) } catch { return false }
}
function formatOf(zone) {
  if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }))
  return formats.get(zone)
}
/** How many seconds the clocks there are ahead of UTC, at a moment. */
export function offsetAt(zone, at) {
  const known = fixed(zone)
  if (known !== null) return known
  const p = Object.fromEntries(formatOf(zone).formatToParts(new Date(Math.floor(at) * 1000)).map(x => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - Math.floor(at)
}

const changes = new Map()
/** The change of the clocks within a day of a moment: { before, after, at }, or null if there is none. */
export function changeNear(zone, moment) {
  if (fixed(zone) !== null) return null
  const day = Math.floor(moment / DAY)
  const key = `${zone} ${day}`
  if (!changes.has(key)) {
    if (changes.size > 500) changes.clear()
    let [from, to] = [(day - 1) * DAY, (day + 2) * DAY]
    const [before, after] = [offsetAt(zone, from), offsetAt(zone, to)]
    if (before === after) changes.set(key, null)
    else {
      while (to - from > 1) { const middle = Math.floor((from + to) / 2); if (offsetAt(zone, middle) === before) from = middle; else to = middle }
      changes.set(key, { before, after, at: to })
    }
  }
  return changes.get(key)
}
/** The moments at which the clocks there show this: one, two when they are set back, or none when they skip it. */
export function momentsOf(zone, wall) {
  const near = changeNear(zone, wall)
  if (!near) return [wall - offsetAt(zone, wall)]
  const { before, after, at } = near
  return [...(wall - before < at ? [wall - before] : []), ...(wall - after >= at ? [wall - after] : [])]
}
/** One moment for it, as Java decides: the first of two, and a skipped time is later by as much as was skipped. */
export const momentOf = (zone, wall) => momentsOf(zone, wall)[0] ?? wall - changeNear(zone, wall).before

const two = n => String(n).padStart(2, '0')
/** "+05:30", or "Z" for none. */
export const offsetText = seconds => { const n = Math.abs(seconds); return seconds ? `${seconds < 0 ? '-' : '+'}${two(Math.floor(n / 3600))}:${two(Math.floor(n / 60) % 60)}` : 'Z' }
