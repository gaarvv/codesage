import { points } from '../content/film.js'

const NAME = 40 // the height of a name, with the gap below it
const HEAD = 34
const PART = 27
const GAP = 14

/** Where everything stands. A thing keeps its place from the first step to the last. */
function lay(frames) {
  const slots = new Map()
  for (const f of frames) for (const t of f.things) slots.set(t.id, Math.max(slots.get(t.id) ?? 0, t.parts.length))
  let top = 0
  const at = new Map([...slots].map(([id, parts]) => { const own = top; top += HEAD + parts * PART + GAP; return [id, own] }))
  return { at, tall: Math.max(top - GAP, ...frames.map(f => f.names.length * NAME - 6), HEAD) }
}

/** Names on the left, objects on the right, and arrows for who leads to whom. */
export default function MemoryPicture({ visual, step }) {
  const { at, tall } = lay(visual.frames)
  const f = visual.frames[step]
  const isThere = id => f.things.some(t => t.id === id)
  const goal = v => at.get(v.slice(1)) + HEAD / 2
  const ways = [
    ...f.names.flatMap((n, i) => (points(n.value) && isThere(n.value.slice(1)) ? [{ key: n.name, from: i * NAME + 17, to: goal(n.value), out: true, fresh: f.fresh.includes(n.name) }] : [])),
    ...f.things.flatMap(t => t.parts.flatMap((p, i) => (points(p.value) && isThere(p.value.slice(1)) ? [{ key: `${t.id}.${p.name}`, from: at.get(t.id) + HEAD + i * PART + PART / 2 - 2, to: goal(p.value), fresh: f.fresh.includes(t.id), lost: t.lost }] : []))),
  ]
  return (
    <div className="v-memory" style={{ height: tall }}>
      <svg viewBox={`0 0 100 ${tall}`} preserveAspectRatio="none">
        {ways.map(w => <path key={`${w.key}${w.to}`} data-fresh={w.fresh || undefined} data-lost={w.lost || undefined} d={w.out ? `M 34 ${w.from} C 42 ${w.from} 40 ${w.to} 48 ${w.to}` : `M 91 ${w.from} C 100 ${w.from} 100 ${w.to} 92 ${w.to}`} />)}
      </svg>
      {ways.map(w => <i key={w.key} className={w.out ? 'v-tip' : 'v-tip is-back'} style={{ top: w.to }} data-lost={w.lost || undefined} />)}
      {f.names.map((n, i) => <div key={n.name} className={`v-name${f.fresh.includes(n.name) ? ' is-fresh' : ''}`} style={{ top: i * NAME }}><b>{n.name}</b>{!points(n.value) && <span>{String(n.value)}</span>}</div>)}
      {f.things.map(t => (
        <div key={t.id} className={`v-thing${f.fresh.includes(t.id) ? ' is-fresh' : ''}${t.lost ? ' is-lost' : ''}`} style={{ top: at.get(t.id) }}>
          <b>{t.is}</b>
          {t.parts.map(p => <span key={p.name}>{p.name}<em>{points(p.value) ? '•' : String(p.value)}</em></span>)}
        </div>
      ))}
    </div>
  )
}
