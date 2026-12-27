// What a drawing has to reach. Each goal becomes one check: it looks at an hour of
// traffic, and says in plain words what went wrong and where to look.
import { nameOf, ofKind, partOf, readDrawing } from './drawing.js'
import { can, priceOf } from './parts.js'
import { BREAKS_AT, REPAIRED_AT, rushHour } from './simulate.js'

export const number = n => Math.round(n).toLocaleString('en-US')
const thousand = share => Math.floor(share * 1000 + 1e-9)
export const clock = minute => `19:${String(minute).padStart(2, '0')}`

/** Why people went home without an answer. */
const REASONS = {
  nowhere: () => 'No track leads from People to a server, so nobody gets an answer.',
  nodata: () => 'The servers have no track to a database, so they can’t answer.',
  full: () => 'The servers were full of people who were waiting, and everybody after that was sent away.',
  late: () => 'People waited for three seconds, and then gave up.',
  broken: (r, name) => (r.broken ? `${name(r.broken)} broke at ${clock(BREAKS_AT)}, and nothing else could do its work.` : 'Something was broken.'),
  away: (r, name) => `${name(r.broken).replace(/^Your only /, 'The ')} was away from ${clock(BREAKS_AT)} to ${clock(REPAIRED_AT)}, and whoever had to wait for it got no answer.`,
}
/** “the database”, or “Server 2” if there are several. */
const called = (t, id) => { const name = nameOf(t.drawing, id, t.scene); return ofKind(t.drawing, partOf(t.drawing, id).kind).length > 1 ? name : `the ${name[0].toLowerCase()}${name.slice(1)}` }

function why(result, t) {
  const name = id => called(t, id).replace(/^the /, 'Your only ')
  let [reason] = Object.entries(result.total.reasons).sort((a, b) => b[1] - a[1])[0] ?? []
  if (reason === 'broken' && result.broken && partOf(t.drawing, result.broken).kind === 'outside') reason = 'away'
  if (reason === 'nowhere' || reason === 'nodata') return REASONS[reason]()
  return [reason && reason !== 'late' && REASONS[reason](result, name), jamOf(result, t)].filter(Boolean).join(' ') || (reason ? REASONS[reason](result, name) : '')
}
/** Where the longest line was. */
export function jamOf({ jam }, t) {
  if (!jam) return ''
  const part = partOf(t.drawing, jam.id)
  return `The jam is at ${called(t, jam.id)}: it can do ${number(can(part, t.drawing.parts, t.scene))} a second, and ${number(jam.waiting)} were waiting for it.`
}

/** Nothing jams, and it’s still too slow. */
const far = (ms, { scene: { distance = 40 } }) => (distance > ms * 0.6 ? `Nothing jams here. But the way there and back alone takes ${distance} ms.` : 'Nothing jams here, but the parts are so busy that people wait a little everywhere.')

/** Remembers how a goal was written down, so that it can go home with the learner. */
const written = (name, make) => (...values) => ({ ...make(...values), made: [name, ...values.filter(v => v !== undefined)] })

const goal = (usual, { name = usual, ...options } = {}, judge) => ({ name, options, run: t => { const out = judge(t.rush(options), t); if (out.message) throw Object.assign(new Error(out.message), { chip: out.chip }); return out.chip } })

/** "95 of 100 answers within 200 ms" */
export const fast = written('fast', (share, ms, options) => goal(`${share} of 100 answers come within ${number(ms)} ms`, options, (r, t) => {
  const time = r.total[`p${share}`]
  const chip = r.total.works ? `${number(time)} ms` : 'none'
  return { chip, message: r.total.works && time <= ms ? null : r.total.works ? `${share} of 100 answers came within ${number(time)} ms. ${why(r, t) || far(ms, t)}`.trim() : why(r, t) }
}))
/** "999 of 1,000 requests work" */
export const working = written('working', (of, options) => goal(`${of} of 1,000 requests work`, options, (r, t) => {
  const got = thousand(r.total.works)
  return { chip: String(got), message: got >= of ? null : `Only ${got} of 1,000 worked. ${why(r, t)}` }
}))
/** "Survives a broken server": one of them breaks at the busiest time, and hardly anybody notices. */
export const breaking = written('breaking', (kind, { of = 995, ms = 300, name = `Survives a broken ${kind}` } = {}) => goal(name, { broken: kind }, (r, t) => {
  if (!r.broken) return { chip: 'none', message: `There’s no ${kind} in your drawing that could break.` }
  const [got, time] = [thousand(r.total.works), r.total.p95]
  const chip = got >= of && time > ms ? `${number(time)} ms` : String(got)
  if (got < of) return { chip, message: `Only ${got} of 1,000 requests worked in that hour, and it should be ${number(of)}. ${why(r, t)}` }
  return { chip, message: time <= ms ? null : `It went on, but 95 of 100 answers took up to ${number(time)} ms. ${why(r, t)}` }
}))
export const atMost = written('atMost', dollars => ({ dollars, name: `At most $${number(dollars)} a month`, run: t => { const p = priceOf(t.drawing); if (p > dollars) throw Object.assign(new Error(`It costs $${number(p)} a month. That’s $${number(p - dollars)} too much.`), { chip: `$${number(p)}` }); return `$${number(p)}` } }))
/** "At most 10 of 1,000 answers are out of date" */
export const fresh = written('fresh', (most, options) => goal(`At most ${most} of 1,000 answers are out of date`, options, r => {
  const old = r.total.stale * 1000
  return { chip: old < 10 ? String(Math.round(old * 10) / 10) : number(old), message: old <= most ? null : `${number(Math.max(1, old))} of 1,000 answers were out of date. Something was changed, but the cache or a copy still gave out the old answer.` }
}))
/** "Every e-mail is sent within 10 minutes" */
export const soon = written('soon', (what, minutes, { done = 'sent', name = `Every ${what} is ${done} within ${minutes} minutes`, ...options } = {}) => goal(name, options, ({ total: { jobs } }, t) => {
  if (!jobs.made) return { chip: 'none', message: `Not one ${what} was even written. The orders didn’t get that far.` }
  if (jobs.lost) return { chip: 'lost', message: `${number(jobs.lost)} were never ${done}, as nobody was told to. The servers need a track to a queue, or to the ${t.scene.outside.name}.` }
  const slowest = Math.ceil(jobs.slowest)
  return { chip: `${slowest} min`, message: slowest <= minutes ? null : jobs.done ? `The slowest one took ${slowest} minutes, and at the end of the hour ${number(jobs.left)} were still in the queue. ${ofKind(t.drawing, 'worker').length ? 'More comes in than your workers take out.' : ''}`.trim() : 'They all lie in the queue, and nobody takes them out.' }
}))
/** "No part is busier than 80%" */
export const roomy = written('roomy', (most, options) => goal(`No part is busier than ${most}%`, options, (r, t) => {
  const [id, busy] = Object.entries(r.total.busy).filter(([id]) => !['people', 'queue', 'outside'].includes(partOf(t.drawing, id).kind)).sort((a, b) => b[1] - a[1])[0] ?? ['', 1]
  const now = Math.round(busy * 100)
  return { chip: `${now}%`, message: now <= most && id ? null : `${nameOf(t.drawing, id, t.scene) || 'Nothing'} was ${now}% busy at the peak. A few more people, and there’s a line.` }
}))
/** "Every part has something to do" */
export const needed = written('needed', () => goal('Every part has something to do', undefined, (r, t) => {
  const idle = t.drawing.parts.filter(p => p.kind !== 'people' && p.kind !== 'worker' && r.minutes.every(m => !m.parts[p.id].asked)).map(p => nameOf(t.drawing, p.id, t.scene))
  return { chip: idle.length ? `${idle.length} idle` : 'yes', message: idle.length ? `Nobody asked ${idle.join(', ')} for anything in the whole hour. You pay for ${idle.length > 1 ? 'them' : 'it'}, so join ${idle.length > 1 ? 'them' : 'it'} to something, or take ${idle.length > 1 ? 'them' : 'it'} out.` : null }
}))

/** Plays a drawing, and remembers every hour that was played, as most goals look at the same one. */
export function player(text, scene) {
  const drawing = readDrawing(text)
  if (!drawing) return null
  const played = new Map()
  return {
    drawing, scene, played,
    rush({ hot, ...options } = {}) {
      const key = JSON.stringify({ hot, ...options })
      if (!played.has(key)) played.set(key, rushHour(drawing, hot ? { ...scene, hot } : scene, options))
      return played.get(key)
    },
  }
}
