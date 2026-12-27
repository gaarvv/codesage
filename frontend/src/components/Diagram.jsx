import { useEffect, useMemo, useRef, useState } from 'react'
import { layOut } from '../diagram/layout.js'
import { createReader } from '../diagram/read.js'

/** What the picture shows, for people who can't see it. */
export const inWords = ({ classes, links }) => classes.map(c => {
  const own = links.filter(l => l.from === c.name)
  const is = own.filter(l => l.type === 'is').map(l => l.to)
  const has = own.filter(l => l.type === 'has').map(l => `${l.many ? 'many' : 'one'} ${l.to}`)
  return `${c.name}${is.length ? ` is a ${is.join(' and a ')}` : ''}${has.length ? `${is.length ? ', and' : ''} has ${has.join(' and ')}` : ''}.`
}).join(' ')

const corner = 9
/** A line with rounded corners. */
function path(points) {
  return points.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`
    const next = points[i + 1]
    if (!next) return `L${x} ${y}`
    const [px, py] = points[i - 1]
    const r = Math.min(corner, Math.hypot(x - px, y - py) / 2, Math.hypot(next[0] - x, next[1] - y) / 2)
    const toward = ([ax, ay]) => { const d = Math.hypot(ax - x, ay - y) || 1; return `${x + ((ax - x) / d) * r} ${y + ((ay - y) / d) * r}` }
    return `L${toward([px, py])}Q${x} ${y} ${toward(next)}`
  }).join('')
}
/** Turns a shape that points to the right, so that it points from `a` to `b`. */
const turned = ([ax, ay], [bx, by]) => `translate(${ax} ${ay}) rotate(${bx > ax ? 0 : bx < ax ? 180 : by > ay ? 90 : -90})`

function Line({ line, hidden }) {
  const { points, type, dashed, note } = line
  const last = points.length - 1
  // Dashes are counted from the parent, so that lines which run together have theirs at the same spots.
  const way = type === 'is' ? [...points].reverse() : points
  return (
    <g className="uml-line" data-dashed={dashed || undefined} data-hidden={hidden || undefined}>
      <path d={path(way)} />
      {type === 'has'
        ? <path className="uml-diamond" d="M0 0L11 -6.5L22 0L11 6.500Z" transform={turned(points[0], points[1])} />
        : <path className="uml-triangle" d="M0 0L17 -10V10Z" transform={turned(points[last], points[last - 1])} />}
      {note && <text className="uml-note" x={note.x} y={note.y} textAnchor={note.middle ? 'middle' : 'start'}>{note.text}</text>}
    </g>
  )
}

function Box({ box, fresh, hidden, mark }) {
  let y = 28
  const label = box.label && <text className="uml-label" x="16" y={(y += 2) - 6}>{box.label}</text>
  if (box.label) y += 15
  const name = <text className="uml-name" x="16" y={y}>{box.name}</text>
  y += 6
  return (
    <g className="uml-box" data-extra={box.extra || undefined} data-fresh={fresh || undefined} data-hidden={hidden || undefined} style={{ transform: `translate(${box.x}px, ${box.y}px)` }}>
      <rect className="uml-shade" y="4" width={box.w} height={box.h} rx="13" />
      <rect className="uml-back" width={box.w} height={box.h} rx="13" />
      {label}{name}
      {box.rows.map((r, i) => <text key={i} className="uml-row" x="16" y={y + (i + 1) * 21 - 2}>{r.parts.map((p, j) => <tspan key={j} className={p.hidden ? 'is-hidden' : undefined}>{j > 0 && ', '}{p.text}</tspan>)}</text>)}
      {mark && <g transform={`translate(${box.w - 4} 2)`} className={mark === 'ok' ? 'uml-ok' : 'uml-no'}><circle r="14" />{mark === 'ok' ? <path d="M-6 0.500L-2 4.500L6 -4" /> : <path d="M-4.500 -4.500L4.500 4.500M4.500 -4.500L-4.500 4.500" />}</g>}
    </g>
  )
}

/**
 * A class drawing.
 * @param model  what readClasses gives
 * @param extra  names of classes that we added
 * @param show   only these classes. All others keep their place, but can't be seen yet.
 * @param fresh  these stand out
 * @param marks  { name: 'ok' | 'no' }
 */
export default function Diagram({ model, extra, show, fresh = [], marks = {} }) {
  const plan = useMemo(() => layOut(model, extra), [model, extra])
  const hidden = name => Boolean(show && !show.includes(name))
  const seen = { classes: model.classes.filter(c => !hidden(c.name)), links: model.links.filter(l => !hidden(l.from) && !hidden(l.to)) }
  return (
    <div className="uml" tabIndex={0} role="img" aria-label={inWords(seen)}>
      <svg viewBox={`0 0 ${plan.width} ${plan.height}`} style={{ '--w': `${plan.width}px`, '--h': `${plan.height}px` }} aria-hidden="true">
        {plan.lines.map(l => <Line key={`${l.from} ${l.type} ${l.to}`} line={l} hidden={hidden(l.from) || hidden(l.to)} />)}
        {plan.boxes.map(b => <Box key={b.name} box={b} fresh={fresh.includes(b.name)} hidden={hidden(b.name)} mark={marks[b.name]} />)}
      </svg>
    </div>
  )
}

/** The classes in files that are being typed. A moment behind, so that typing stays quick. */
export function useClasses(files, language) {
  const reader = useRef(null)
  if (reader.current?.language !== language) reader.current = { language, read: createReader(language) }
  const [model, setModel] = useState(() => reader.current.read(files))
  useEffect(() => {
    const timer = setTimeout(() => setModel(old => { const now = reader.current.read(files); return JSON.stringify(now) === JSON.stringify(old) ? old : now }), 250)
    return () => clearTimeout(timer)
  }, [files, language])
  return model
}
