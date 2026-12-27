// Decides where the boxes and lines of a class drawing go. Parents stand in a row
// above their children. In a row, whoever owns something stands next to it. All other
// lines run in the space between the rows, so no line can ever cross a box.

const LETTER = { name: 9.6, code: 7.85, label: 6.9 } // how wide a letter is, in pixels
const LINE = 21
const EDGE = 18 // around the whole drawing
const SIDE = { linked: 78, apart: 30 } // between two boxes in a row
const ROOM = 30 // for the arrow heads, above and below the lines between two rows
const TRACK = 15 // between two lines that run side by side
const WIDEST = 30 // letters in a row of text
const MOST = { fields: 4, methods: 6 } // rows

const cut = s => (s.length > WIDEST ? `${s.slice(0, WIDEST - 1)}…` : s)
const range = n => Array.from({ length: n }, (_, i) => i)

/** What's written in a box: fields share a row while there is room, methods have a row each. */
function rowsOf(c) {
  const rows = []
  for (const f of c.fields) {
    const last = rows.at(-1)
    if (last && last.parts.map(p => p.text).join(', ').length + f.name.length + 2 <= 24) last.parts.push({ text: f.name, hidden: f.hidden })
    else rows.push({ parts: [{ text: f.name, hidden: f.hidden }] })
  }
  const methods = c.methods.map(m => ({ method: true, parts: [{ text: cut(`${m.name}(${m.params.join(', ')})`), hidden: m.hidden }] }))
  const some = (list, most) => (list.length > most ? [...list.slice(0, most - 1), { parts: [{ text: `and ${list.length - most + 1} more`, hidden: true }] }] : list)
  return [...some(rows, MOST.fields), ...some(methods, MOST.methods)]
}

function boxOf(c, label) {
  const rows = rowsOf(c)
  const wide = Math.max(c.name.length * LETTER.name, (label?.length ?? 0) * LETTER.label, ...rows.map(r => r.parts.map(p => p.text).join(', ').length * LETTER.code))
  return { name: c.name, kind: c.kind, label, rows, w: Math.round(Math.max(132, wide + 34)), h: 46 + (label ? 17 : 0) + rows.length * LINE + (rows.length ? 6 : 0) }
}

/** How many parents are above a class. */
function depths(names, links) {
  const parents = Object.fromEntries(names.map(n => [n, []]))
  const above = (n, other) => n === other || parents[n].some(p => above(p, other))
  // While it's being typed, a class can be its own grandparent. Such a link doesn't count.
  for (const l of links) if (l.type === 'is' && !above(l.to, l.from)) parents[l.from].push(l.to)
  const known = {}
  const depth = n => (known[n] ??= Math.max(-1, ...parents[n].map(depth)) + 1)
  names.forEach(depth)
  return { known, parents }
}

/** The first row: every class next to one that it owns or is owned by, if possible. */
function firstRow(names, links) {
  const has = links.filter(l => l.type === 'has' && l.from !== l.to && names.includes(l.from) && names.includes(l.to))
  const owned = new Set(has.map(l => l.to))
  const parts = n => has.filter(l => l.from === n).map(l => l.to)
  const isParent = n => links.some(l => l.type === 'is' && l.to === n)
  const placed = new Set()
  const row = []
  const place = (n, first) => {
    if (placed.has(n)) return
    placed.add(n)
    const open = parts(n).filter(p => !placed.has(p))
    // An owner with two parts can stand between them.
    const left = first && open.length > 1 && open.find(p => !parts(p).length && !isParent(p) && has.filter(l => l.to === p).length === 1)
    if (left) { placed.add(left); row.push(left) }
    row.push(n)
    for (const p of open.sort((a, b) => Number(isParent(a)) - Number(isParent(b)))) place(p)
  }
  const roots = names.filter(n => !owned.has(n))
  for (const n of [...roots.filter(n => parts(n).length), ...names.filter(n => owned.has(n)), ...roots]) place(n, true)
  return row
}

/**
 * @param model   what readClasses gives
 * @param extra   names of classes that aren't the learner's own
 * @returns { width, height, boxes: [{ name, x, y, w, h, label, rows }], lines: [{ from, to, type, many, dashed, points, note }] }
 */
export function layOut({ classes, links }, extra = []) {
  const names = classes.map(c => c.name)
  const { known: depth, parents } = depths(names, links)
  const kind = Object.fromEntries(classes.map(c => [c.name, c.kind]))
  const label = c => [
    { interface: 'interface', abstract: 'abstract', enum: 'fixed list of values' }[c.kind],
    parents[c.name].length ? `is a ${parents[c.name].join(' and a ')}` : null,
    extra.includes(c.name) ? 'added by us' : null,
  ].filter(Boolean).join(', ') || null
  const box = Object.fromEntries(classes.map(c => [c.name, boxOf(c, label(c))]))
  const linked = (a, b) => links.some(l => (l.from === a && l.to === b) || (l.from === b && l.to === a))

  // ---- Rows, from top to bottom, and the order in each ----
  const rows = []
  for (let d = 0; names.some(n => depth[n] === d); d++) {
    const here = names.filter(n => depth[n] === d)
    if (!d) { rows.push(firstRow(here, links)); continue }
    const at = n => { const spots = parents[n].map(p => (rows[depth[p]] ?? []).indexOf(p) / Math.max(1, rows[depth[p]]?.length ?? 1)); return spots.reduce((a, b) => a + b, 0) / spots.length }
    const own = n => Number(extra.includes(n))
    rows.push(here.map((n, i) => [n, at(n), i]).sort((a, b) => a[1] - b[1] || own(a[0]) - own(b[0]) || a[2] - b[2]).map(([n]) => n))
  }

  // ---- From left to right: children as close under their parents as they can ----
  const middle = n => box[n].x + box[n].w / 2
  rows.forEach((row, d) => {
    let x = -Infinity
    row.forEach((n, i) => {
      const want = d ? parents[n].reduce((s, p) => s + middle(p), 0) / parents[n].length - box[n].w / 2 : 0
      const near = i ? x + (linked(row[i - 1], n) ? SIDE.linked : SIDE.apart) : -Infinity
      box[n].x = Math.max(d ? want : 0, near)
      x = box[n].x + box[n].w
    })
    if (!d) return
    // They were only pushed to the right, so pull each family back to the middle.
    const off = row.reduce((s, n) => s + (middle(n) - parents[n].reduce((t, p) => t + middle(p), 0) / parents[n].length), 0) / row.length
    for (const n of row) box[n].x -= off
  })

  // ---- Lines ----
  const rowOf = n => depth[n]
  const spot = n => rows[rowOf(n)].indexOf(n)
  const straight = []
  const routed = []
  for (const l of links) {
    if (l.from === l.to || (rowOf(l.from) === rowOf(l.to) && Math.abs(spot(l.from) - spot(l.to)) === 1)) straight.push(l)
    else routed.push(l)
  }
  // Where a line leaves and arrives. Lines to the same parent share one end.
  const ends = new Map() // "name top" → [{ id, toward }]
  const end = (n, side, id, toward) => {
    const key = `${n} ${side}`
    if (!ends.has(key)) ends.set(key, [])
    const list = ends.get(key)
    const old = list.find(e => e.id === id)
    if (old) old.toward.push(toward)
    else list.push({ id, toward: [toward] })
  }
  const plans = routed.map((l, i) => {
    const [a, b] = [rowOf(l.from), rowOf(l.to)]
    const down = b > a
    const [out, into] = [down ? 'bottom' : 'top', down || a === b ? 'top' : 'bottom']
    const id = l.type === 'is' ? `is ${l.to}` : `has ${i}`
    end(l.from, out, `${i}`, middle(l.to))
    end(l.to, into, id, middle(l.from))
    return { l, i, id, out, into, spaces: down ? range(b - a).map(k => a + 1 + k) : a === b ? [a] : range(a - b).map(k => a - k) }
  })
  const port = (n, side, id) => {
    const list = ends.get(`${n} ${side}`)
    const mean = e => e.toward.reduce((s, x) => s + x, 0) / e.toward.length
    const order = [...list].sort((x, y) => mean(x) - mean(y))
    return box[n].x + (box[n].w * (order.findIndex(e => e.id === id) + 1)) / (order.length + 1)
  }

  // The free places in a row, for lines that have to get past it.
  const used = new Map()
  const [leftEnd, rightEnd] = [Math.min(...names.map(n => box[n].x)), Math.max(...names.map(n => box[n].x + box[n].w))]
  const lanes = { left: 0, right: 0 }
  function pass(d, want) {
    const row = rows[d]
    const holes = row.slice(1).map((n, i) => [box[row[i]].x + box[row[i]].w + 12, box[n].x - 12, `${d} ${i}`])
    const free = holes.flatMap(([from, to, id]) => {
      const taken = used.get(id) ?? []
      return range(Math.floor((to - from) / 9) + 1).map(k => from + k * 9).filter(x => !taken.includes(x)).map(x => [x, id])
    })
    // Before the first box and after the last one there's always room.
    const [first, last] = [box[row[0]], box[row.at(-1)]]
    const before = want < first.x - 12 ? want : null
    const after = want > last.x + last.w + 12 ? want : null
    if (before ?? after) return before ?? after
    const best = free.sort((a, b) => Math.abs(a[0] - want) - Math.abs(b[0] - want))[0]
    const outside = Math.min(want - leftEnd, rightEnd - want)
    if (best && Math.abs(best[0] - want) <= outside + 40) { used.set(best[1], [...(used.get(best[1]) ?? []), best[0]]); return best[0] }
    return want - leftEnd < rightEnd - want ? leftEnd - 12 - 9 * lanes.left++ : rightEnd + 12 + 9 * lanes.right++
  }
  // Each space between two rows has tracks. Lines that belong together share one.
  const tracks = range(rows.length + 1).map(() => [])
  function track(space, from, to, id) {
    const [a, b] = [Math.min(from, to), Math.max(from, to)]
    const list = tracks[space]
    const same = list.find(t => t.some(s => s.id === id))
    if (same) { same.push({ id, a, b }); return same }
    const free = list.find(t => t.every(s => b < s.a - 8 || a > s.b + 8))
    if (free) { free.push({ id, a, b }); return free }
    const fresh = [{ id, a, b }]
    list.push(fresh)
    return fresh
  }
  for (const p of plans) {
    const [x0, x1] = [port(p.l.from, p.out, `${p.i}`), port(p.l.to, p.into, p.id)]
    const stops = [x0]
    p.legs = p.spaces.map((space, k) => {
      const lastLeg = k === p.spaces.length - 1
      const to = lastLeg ? x1 : pass(p.out === 'top' ? space - 1 : space, x1)
      const leg = { space, from: stops.at(-1), to, id: lastLeg ? p.id : `${p.i} ${k}` }
      stops.push(to)
      return leg
    })
  }
  // The shared ones first, so that they get the straight middle track.
  for (const leg of plans.flatMap(p => p.legs).sort((a, b) => Number(b.id.startsWith('is')) - Number(a.id.startsWith('is')))) leg.track = track(leg.space, leg.from, leg.to, leg.id)

  // ---- From top to bottom ----
  let y = EDGE
  const top = []
  const spaceTop = []
  rows.forEach((row, d) => {
    spaceTop.push(y)
    if (tracks[d].length) y += 2 * ROOM + (tracks[d].length - 1) * TRACK - (d ? 0 : ROOM / 2)
    else if (d) y += ROOM
    top.push(y)
    for (const n of row) box[n].y = y
    y += Math.max(...row.map(n => box[n].h))
  })
  spaceTop.push(y)
  if (tracks[rows.length].length) y += 2 * ROOM + (tracks[rows.length].length - 1) * TRACK
  const heightOf = (space, t) => spaceTop[space] + ROOM - (space ? 0 : ROOM / 2) + tracks[space].indexOf(t) * TRACK
  const lines = []
  const side = (n, s) => (s === 'top' ? box[n].y : box[n].y + box[n].h)
  for (const { l, legs, out, into } of plans) {
    const points = [[legs[0].from, side(l.from, out)]]
    for (const leg of legs) { const at = heightOf(leg.space, leg.track); points.push([leg.from, at], [leg.to, at]) }
    points.push([legs.at(-1).to, side(l.to, into)])
    const [px, py] = points.at(-1)
    lines.push({ ...l, points, note: l.type === 'has' ? { x: px + 7, y: into === 'top' ? py - 9 : py + 17, text: l.many ? 'many' : 'one' } : null })
  }
  const beside = {}
  for (const l of straight) {
    if (l.from === l.to) {
      const b = box[l.from]
      const x = b.x + b.w
      lines.push({ ...l, points: [[x, b.y + b.h - 32], [x + 24, b.y + b.h - 32], [x + 24, b.y + b.h - 12], [x, b.y + b.h - 12]], note: null })
      continue
    }
    const [a, b] = box[l.from].x < box[l.to].x ? [box[l.from], box[l.to]] : [box[l.to], box[l.from]]
    const pair = `${a.name} ${b.name}`
    const at = Math.round(a.y + Math.min(a.h, b.h) / 2) + (beside[pair] = (beside[pair] ?? -1) + 1) * 18
    const ends2 = [[a.x + a.w, at], [b.x, at]]
    lines.push({ ...l, points: a.name === l.from ? ends2 : ends2.reverse(), note: l.type === 'has' ? { x: (a.x + a.w + b.x) / 2 + (a.name === l.from ? 9 : -9), y: at - 8, text: l.many ? 'many' : 'one', middle: true } : null })
  }

  // ---- Everything into the picture ----
  const xs = [...names.flatMap(n => [box[n].x, box[n].x + box[n].w]), ...lines.flatMap(l => l.points.map(p => p[0]))]
  const shift = EDGE - Math.min(0, ...xs, Infinity) - (xs.length ? Math.min(...xs) - Math.min(0, ...xs) : 0)
  const move = x => Math.round((x + shift) * 2) / 2
  const boxes = names.map(n => ({ ...box[n], x: move(box[n].x), extra: extra.includes(n) }))
  return {
    width: Math.ceil(xs.length ? Math.max(...xs) + shift + EDGE : 2 * EDGE), height: Math.ceil(y + EDGE), boxes,
    lines: lines.map(l => ({ ...l, dashed: l.type === 'is' && kind[l.to] === 'interface', points: l.points.map(([x, py]) => [move(x), py]).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]), note: l.note && { ...l.note, x: move(l.note.x) } })),
  }
}
