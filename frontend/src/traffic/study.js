// Everything that a design document says about a drawing: what it reaches, how busy each
// part is, and what would happen without it. Here are the numbers, src/export has the words.
import { nameOf, ofKind, remove, writeDrawing } from './drawing.js'
import { player } from './goals.js'
import { can, PARTS, priceOf } from './parts.js'

/** What a goal says about a system: { ok, chip, message }. */
function judge(goal, t) {
  try { return { ok: true, chip: goal.run(t) } } catch (e) { return { ok: false, chip: e.chip, message: e.message } }
}

/** Parts that are the same belong into one line: five servers with the same settings, for example. */
function groups({ parts }) {
  const all = new Map()
  for (const { id, ...rest } of parts) {
    if (rest.kind === 'people') continue
    const key = JSON.stringify(rest)
    all.set(key, [...all.get(key) ?? [], id])
  }
  return [...all.values()]
}

/** @param goals from goals.js, each with a `group`: “works”, “rule” or “tidy” */
export function study(text, scene, goals) {
  const t = player(text, scene)
  if (!t) return null
  const { drawing } = t
  const name = id => nameOf(drawing, id, scene)
  const part = id => drawing.parts.find(p => p.id === id)
  const { total } = t.rush()
  const kinds = [...new Set(drawing.parts.map(p => p.kind))].filter(k => k !== 'people' && k !== 'outside')
  const results = goals.map(g => ({ name: g.name, group: g.group, ...judge(g, t) }))
  // What it doesn't reach anyway says nothing about a single part.
  const reached = goals.filter((g, i) => g.group !== 'tidy' && g.options && results[i].ok)
  return {
    price: priceOf(drawing),
    goals: results,
    parts: groups(drawing).map(ids => {
      const p = part(ids[0])
      return {
        names: ids.map(name), of: p.of && name(p.of),
        settings: Object.entries(PARTS[p.kind].settings ?? {}).map(([key, s]) => [s.name, s.choices.find(([v]) => v === p[key])?.[1]]).filter(([, v]) => v),
        can: can(p, drawing.parts, scene), busy: Math.max(...ids.map(id => total.busy[id])),
        price: priceOf({ parts: drawing.parts.filter(q => ids.includes(q.id)) }) / ids.length,
      }
    }),
    // One part of each kind is taken out. The first goal that's missed says what it was good for.
    without: !reached.length ? [] : kinds.map(kind => {
      const all = ofKind(drawing, kind)
      const rest = player(writeDrawing(remove(drawing, all.at(-1).id)), scene)
      let missed = null
      for (const g of reached) if (!missed) { const r = judge(g, rest); if (!r.ok) missed = { name: g.name, ...r } }
      return { name: PARTS[kind].name, of: all.length, saves: priceOf(drawing) - priceOf(rest.drawing), missed }
    }),
  }
}
