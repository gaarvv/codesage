// Where the parts of a drawing stand, and how the tracks run between them. Nobody has to
// drag anything: parts stand in columns, from the people on the left to the data on the
// right. On a phone, the columns become rows.
import { ofKind, partOf } from './drawing.js'

export const BOX = { wide: { w: 136, h: 82, along: 100, across: 20, most: 5 }, upright: { w: 112, h: 78, along: 48, across: 9, most: 3 } }
const EDGE = { x: 14, top: 56, bottom: 14 } // The bubble above a part needs room.

/** The parts in the order in which a request meets them. */
function columns(drawing) {
  const kind = k => ofKind(drawing, k)
  const workers = kind('worker')
  const copies = kind('copy')
  const data = kind('database').flatMap(d => [d, ...copies.filter(c => c.of === d.id)])
  const outside = kind('outside')
  return [kind('people'), kind('cdn'), kind('balancer'), kind('server'), [...kind('cache'), ...data, ...kind('queue'), ...(workers.length ? [] : outside)], workers, workers.length ? outside : []].filter(c => c.length)
}

/** Where each part stands. */
export function layout(drawing, upright = false) {
  const { w, h, most, ...box } = upright ? BOX.upright : BOX.wide
  // Up to three parts have room for a bubble between them.
  const gap = c => (!upright && c.length <= 3 ? 38 : box.across)
  // A long column is split, so that the drawing doesn't get too small to read.
  const list = columns(drawing).flatMap(c => { const n = Math.ceil(c.length / most); const size = Math.ceil(c.length / n); return Array.from({ length: n }, (_, i) => c.slice(i * size, (i + 1) * size)) })
  const along = !upright && list.length > 4 ? box.along * 0.7 : box.along
  const [long, short] = upright ? [h, w] : [w, h]
  const high = c => c.length * (short + gap(c)) - gap(c)
  const tall = Math.max(...list.map(high))
  const places = {}
  list.forEach((c, i) => {
    const from = (tall - high(c)) / 2
    c.forEach((p, n) => {
      const [a, b] = [i * (long + along), from + n * (short + gap(c))]
      places[p.id] = upright ? { x: b, y: a } : { x: a, y: b }
    })
  })
  const length = list.length * (long + along) - along
  const [width, height] = upright ? [tall, length] : [length, tall]
  for (const p of Object.values(places)) { p.x += EDGE.x; p.y += EDGE.top }
  const round = !upright && ofKind(drawing, 'copy').length ? 14 : 0 // for the way from a database to its copy
  return { places, w, h, width: width + 2 * EDGE.x + round, height: height + EDGE.top + EDGE.bottom, upright }
}

const LANE = 11 // from the middle of one rail to the next
/** The way of a track, as an SVG path. `lane` of `lanes` run side by side. */
export function pathOf({ places, w, h, upright }, from, to, lane = 0, lanes = 1) {
  const [a, b] = [places[from], places[to]]
  const off = (lane - (lanes - 1) / 2) * LANE
  if (upright) {
    const down = b.y >= a.y
    const [x1, y1, x2, y2] = [a.x + w / 2 + off, down ? a.y + h : a.y, b.x + w / 2 + off, down ? b.y : b.y + h]
    const bend = (y2 - y1) / 2
    return `M${x1} ${y1}C${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}`
  }
  const right = b.x >= a.x
  const [x1, y1, x2, y2] = [right ? a.x + w : a.x, a.y + h / 2 + off, right ? b.x : b.x + w, b.y + h / 2 + off]
  const bend = (x2 - x1) / 2
  return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`
}
/** From a database to its copy, around the outside. */
export function copyPath({ places, w, h, upright }, from, to) {
  const [a, b] = [places[from], places[to]]
  if (upright) { const y = Math.max(a.y, b.y) + h; return `M${a.x + w / 2} ${a.y + h}C${a.x + w / 2} ${y + 22} ${b.x + w / 2} ${y + 22} ${b.x + w / 2} ${b.y + h}` }
  const x = Math.max(a.x, b.x) + w
  return `M${a.x + w} ${a.y + h / 2}C${x + 24} ${a.y + h / 2} ${x + 24} ${b.y + h / 2} ${b.x + w} ${b.y + h / 2}`
}

/** Which kinds of request can use a track: only those that need what's at the other end. */
export function lanesOf(drawing, { asks }, [from, to]) {
  const [a, b] = [partOf(drawing, from).kind, partOf(drawing, to).kind]
  const uses = ask => {
    if (['people', 'cdn', 'balancer'].includes(a)) return true
    if (b === 'cache') return ask.reads
    if (b === 'copy') return ask.reads
    if (b === 'database') return ask.reads || ask.writes
    return ask.later // queue and outside
  }
  return asks.map((ask, i) => (uses(ask) ? i : -1)).filter(i => i >= 0)
}

/** How many trains stand for this many requests a second: one for a few, four for thousands. */
export const trains = (count, most) => (count <= 0 ? 0 : Math.max(1, Math.min(4, Math.round(4 * Math.sqrt(count / Math.max(most, 1))))))

/** The minute that shows best what went on: the longest line, or else the busiest time. */
export function bestMinute({ minutes, jam, broken }) {
  if (!jam) return broken ? 45 : 40
  const line = m => minutes[m].parts[jam.id].waiting
  const longest = Math.max(...minutes.map((_, m) => line(m)))
  // A line often stays as long as it can be. Then it's the minute closest to the middle of rush hour.
  return minutes.map((_, m) => m).filter(m => line(m) >= longest * 0.97).sort((a, b) => Math.abs(a - 40) - Math.abs(b - 40))[0]
}
