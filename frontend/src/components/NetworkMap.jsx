import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LINES, levelById, nextStop } from '../content/lines.js'
import { INTERCHANGES, pathOf, progressAt, ROUTES, VIEW } from '../content/map.js'
import { useProgress } from '../game/store.js'

const LABEL = {
  t: { dx: 0, dy: -24, anchor: 'middle' },
  b: { dx: 0, dy: 37, anchor: 'middle' },
  r: { dx: 22, dy: 5, anchor: 'start' },
  l: { dx: -24, dy: 5, anchor: 'end' },
}

const position = id => {
  for (const line of LINES) {
    const i = line.levels.findIndex(l => l.id === id)
    if (i >= 0) return ROUTES[line.id].stops[i]
  }
}

function Stop({ level, at: [x, y, side], result, isNext, onOpen }) {
  const { dx, dy, anchor } = LABEL[side]
  // Leave room beside a waiting train.
  const shift = isNext ? Math.sign(dx) * 10 : 0
  const name = level.boss ? 'Terminus' : level.name
  const status = result ? `${result.stars} of 3 stars` : isNext ? 'next stop' : 'not started'
  return (
    <a
      href={`/play/${level.id}`}
      className={`stop${result ? ' is-done' : ''}${isNext ? ' is-next' : ''}${level.boss ? ' is-boss' : ''}`}
      data-line={level.line}
      aria-label={`${level.name}, ${status}`}
      onClick={e => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); onOpen(level.id) } }}
    >
      <circle className="stop-hit" cx={x} cy={y} r="26" />
      <circle className="stop-dot" cx={x} cy={y} r={level.boss ? 15 : 11} />
      {level.boss && <circle className="stop-core" cx={x} cy={y} r="5.500" />}
      {result && !level.boss && <path className="stop-tick" d={`M${x - 5} ${y + 0.5}l3.500 3.500 6.500-7`} />}
      <text x={x + dx + shift} y={y + dy} textAnchor={anchor}>{name}</text>
    </a>
  )
}

/** On the home page trains run up and down. On your map, each waits at your next stop. */
function Train({ line, at, touring }) {
  const [distance, setDistance] = useState(0)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDistance(at))
    return () => cancelAnimationFrame(frame)
  }, [at])
  return (
    <g className={`map-train${touring ? ' is-touring' : ''}`} style={{ offsetPath: `path('${pathOf(ROUTES[line])}')`, offsetDistance: touring ? undefined : `${distance * 100}%` }} aria-hidden="true">
      <rect x="-24" y="-13" width="48" height="26" rx="9" />
      <path d="M-15 -4.500h7v8h-7zM-3.500 -4.500h7v8h-7zM8 -4.500h7v8H8z" />
    </g>
  )
}

export default function NetworkMap({ touring = false }) {
  const { done } = useProgress()
  const navigate = useNavigate()
  return (
    <div className="map-scroll">
      <svg className="map" viewBox={`0 ${VIEW.top} ${VIEW.width} ${VIEW.height - VIEW.top}`} role="group" aria-label="Network map. Each stop is a level.">
        {LINES.map(line => (
          <path key={line.id} data-line={line.id} className="track" d={pathOf(ROUTES[line.id])} />
        ))}
        {INTERCHANGES.map(({ from, to, idea }) => {
          const [x1, y1] = position(from)
          const [x2, y2] = position(to)
          return (
            <g key={from} className="interchange">
              <title>{`${idea}: ${levelById(from).name} and ${levelById(to).name} teach the same idea`}</title>
              <path className="interchange-edge" d={`M${x1} ${y1}L${x2} ${y2}`} />
              <path className="interchange-fill" d={`M${x1} ${y1}L${x2} ${y2}`} />
            </g>
          )
        })}
        {touring && LINES.map(line => <Train key={line.id} line={line.id} touring />)}
        {LINES.map(line => {
          const next = nextStop(line, done)
          return (
            <g key={line.id}>
              {line.levels.map((level, i) => (
                <Stop key={level.id} level={level} at={ROUTES[line.id].stops[i]} result={done[level.id]} isNext={next?.id === level.id} onOpen={id => navigate(`/play/${id}`)} />
              ))}
            </g>
          )
        })}
        {!touring && LINES.map(line => {
          const next = nextStop(line, done)
          return next && <Train key={line.id} line={line.id} at={progressAt(ROUTES[line.id], line.levels.indexOf(next))} />
        })}
      </svg>
    </div>
  )
}
