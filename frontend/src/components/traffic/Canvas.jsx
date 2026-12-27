import { useEffect, useMemo, useRef, useState } from 'react'
import { nameOf } from '../../traffic/drawing.js'
import { number } from '../../traffic/goals.js'
import { copyPath, lanesOf, layout, pathOf, trains } from '../../traffic/look.js'
import { can } from '../../traffic/parts.js'
import { Cross } from '../Icons.jsx'
import '../../styles/traffic.css'

const NARROW = 620 // Below this many pixels, the tracks run from top to bottom.
const SMALLEST = 0.74 // Smaller than this, nobody can read it. Then it scrolls.

/** How big the drawing may be: it follows its frame. */
function useFrame() {
  const frame = useRef(null)
  const [size, setSize] = useState(null)
  useEffect(() => {
    const see = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    see.observe(frame.current)
    return () => see.disconnect()
  }, [])
  return [frame, size]
}

const percent = x => `${Math.round(x * 100)}%`

/** What a part says about itself: what it can do, or how it’s doing at this minute. */
function saying(part, drawing, scene, now) {
  const limit = can(part, drawing.parts, scene)
  const per = n => `${number(n)} a second`
  switch (part.kind) {
    case 'people': return per(now ? now.people : scene.people)
    case 'balancer': return 'takes turns'
    case 'cdn': return now ? `${percent(now.parts[part.id].hits)} end here` : 'keeps files'
    case 'cache': return now ? `knows ${percent(now.parts[part.id].hits)}` : 'remembers'
    case 'queue': return now ? `${number(now.parts[part.id].waiting)} in it` : 'keeps work'
    default: return now ? `${percent(now.parts[part.id].busy)} busy` : `can do ${number(limit)}`
  }
}

const trend = (now, before) => (now > before * 1.02 ? 'and it grows' : now < before * 0.98 ? 'but it’s shrinking' : 'and it stays like that')

/** The parts with a line that people notice. A twentieth of a second is nothing. */
const jams = (drawing, scene, now) => (now ? drawing.parts.filter(p => { const s = now.parts[p.id]; return !['queue', 'people'].includes(p.kind) && !s.broken && s.waiting > can(p, drawing.parts, scene) * 0.05 }) : [])

function Part({ part, drawing, scene, now, before, spot, size, picked, fresh, target, jammed, loud, onPick }) {
  const state = now?.parts[part.id]
  const limit = can(part, drawing.parts, scene)
  const bar = state && !['people', 'queue', 'balancer', 'cdn'].includes(part.kind)
  const Tag = onPick ? 'button' : 'div'
  return (
    <div className="sys-spot" style={{ transform: `translate(${spot.x}px, ${spot.y}px)`, width: size.w, height: size.h }} data-front={loud || undefined}>
      {loud && <p className="sys-bubble"><b>{number(state.waiting)} waiting</b>{trend(state.waiting, before?.parts[part.id].waiting ?? 0)}</p>}
      <Tag className="sys-part" data-kind={part.kind} data-jam={jammed} data-broken={state?.broken} data-fresh={fresh || undefined} data-target={target || undefined} aria-pressed={onPick ? picked : undefined} onClick={onPick && (() => onPick(part.id))}>
        <b>{nameOf(drawing, part.id, scene)}</b>
        {state?.broken ? <span className="sys-off"><Cross size={18} />broken</span> : (
          <>
            {bar && <i className="sys-bar"><i style={{ width: percent(state.busy) }} data-full={state.busy > 0.85 || undefined} /></i>}
            <span>{loud ? `can do ${number(limit)}` : jammed ? `${number(state.waiting)} waiting` : saying(part, drawing, scene, now)}</span>
          </>
        )}
      </Tag>
    </div>
  )
}

const PARKED = [86, 52, 18, 0] // where trains stand in front of a jam, in percent of the way

/** The trains on one rail. `most` is how many requests a second the busiest rail has. */
function Trains({ path, lane, count, most, stuck }) {
  const shown = stuck && count ? 3 : trains(count, most)
  return [0, 1, 2, 3].map(n => <i key={n} className="sys-train" data-lane={lane} data-stuck={stuck || undefined} hidden={n >= shown} style={{ offsetPath: `path('${path}')`, '--n': n, '--parked': `${PARKED[n]}%` }}><i /><i /><i /></i>)
}

/**
 * A system: its parts, and trains for the requests between them.
 * @param minutes  what happened in each minute, or undefined before the line is open
 * @param at       which minute to show
 * @param picked   the part whose settings are open; `target` is one that the learner points at there
 */
export default function Canvas({ drawing, scene, minutes, at = 40, picked, target, fresh, onPick, label = 'Your system', fit = true }) {
  const [frame, size] = useFrame()
  const upright = Boolean(size) && size.w < NARROW
  const plan = useMemo(() => layout(drawing, upright), [drawing, upright])
  const now = minutes?.[at]
  const room = size ? Math.min(size.w / plan.width, fit && !upright && size.h > 0 ? size.h / plan.height : Infinity, 1.12) : 1
  const scale = Math.max(SMALLEST, room)
  // Whoever uses the keyboard scrolls by standing on it. If parts can be picked, those are the places to stand on.
  const scrolls = !onPick && (!size || plan.width * scale > size.w + 1 || plan.height * scale > size.h + 1)
  const tracks = useMemo(() => drawing.tracks.map(([a, b], i) => {
    const lanes = lanesOf(drawing, scene, [a, b])
    return lanes.map((lane, n) => ({ key: `${a} ${b} ${lane}`, i, a, b, lane, path: pathOf(plan, a, b, n, lanes.length) }))
  }).flat(), [drawing, scene, plan])
  const most = now ? Math.max(1, ...now.tracks.flat()) : 1
  const full = jams(drawing, scene, now)
  // Only one of them speaks up: the first of the kind with the longest line.
  const longest = full.reduce((a, b) => (a && now.parts[a.id].waiting >= now.parts[b.id].waiting ? a : b), null)
  const loud = full.find(p => p.kind === longest.kind)
  const dead = id => now?.parts[id].broken
  return (
    <div className="sys-frame" ref={frame} role="group" aria-label={label} tabIndex={scrolls ? 0 : undefined} data-upright={upright || undefined} data-loose={!fit || undefined}>
      <div className="sys-fit" style={{ width: plan.width * scale, height: plan.height * scale }}>
        <div className="sys-world" key={String(upright)} style={{ width: plan.width, height: plan.height, transform: `scale(${scale})` }}>
          <svg width={plan.width} height={plan.height} aria-hidden="true">
            {drawing.parts.filter(p => p.of).map(p => <path key={p.id} className="sys-copying" d={copyPath(plan, p.of, p.id)} />)}
            {tracks.map(t => <path key={t.key} className="sys-rail" data-lane={t.lane} data-off={dead(t.a) || dead(t.b) || undefined} d={t.path} />)}
          </svg>
          {now && tracks.map(t => <Trains key={t.key} path={t.path} lane={t.lane} count={now.tracks[t.i][t.lane]} most={most} stuck={full.some(p => p.id === t.b)} />)}
          {drawing.parts.map(p => <Part key={p.id} part={p} drawing={drawing} scene={scene} now={now} before={minutes?.[at - 1]} spot={plan.places[p.id]} size={plan} picked={picked === p.id} target={target === p.id} fresh={fresh === p.id} jammed={full.includes(p) || undefined} loud={loud === p} onPick={onPick} />)}
        </div>
      </div>
    </div>
  )
}

/** Which colour stands for which kind of request. */
export const Legend = ({ scene }) => <ul className="sys-legend">{scene.asks.map((a, i) => <li key={a.id} data-lane={i}>{a.name}</li>)}</ul>
