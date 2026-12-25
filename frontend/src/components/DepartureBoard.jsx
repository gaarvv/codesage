import { useMemo, useState } from 'react'
import { TABLES } from '../content/railway.js'
import { play } from '../game/sound.js'

const ROWS = 6
const byId = table => new Map(TABLES[table].rows.map(r => [r[0], r[1]]))
const trains = byId('trains')
const stations = byId('stations')
const TRIPS = TABLES.trips.rows
  .filter(r => r[4].startsWith('2026-03-02'))
  .map(([id, train, , to, at, delay, status]) => ({ id, time: at.slice(11), to: stations.get(to), train: trains.get(train), delay, status }))

const CLAUSES = [
  { id: 'where', sql: 'WHERE delay_min > 0', apply: rows => rows.filter(r => r.delay > 0) },
  { id: 'order', sql: 'ORDER BY delay_min DESC', apply: rows => [...rows].sort((a, b) => b.delay - a.delay) },
  { id: 'limit', sql: 'LIMIT 3', apply: rows => rows.slice(0, 3) },
]

const state = r => (r.status === 'cancelled' ? 'Cancelled' : r.delay > 0 ? `${r.delay} min late` : 'On time')

function Flap({ children, delay }) {
  // A new key restarts the animation, so only cells that change will flip.
  return <span key={children} className="flap" style={{ animationDelay: `${delay}ms` }}>{children}</span>
}

/** A departures board you control with SQL clauses. */
export default function DepartureBoard() {
  const [on, setOn] = useState([])
  const rows = useMemo(() => CLAUSES.filter(c => on.includes(c.id)).reduce((r, c) => c.apply(r), TRIPS), [on])

  const toggle = id => {
    play('tap')
    setOn(now => (now.includes(id) ? now.filter(c => c !== id) : [...now, id]))
  }

  return (
    <div className="board-wrap">
      <table className="board" aria-live="polite">
        <caption>Departures</caption>
        <thead><tr><th>Time</th><th>To</th><th className="wide-only">Train</th><th>Status</th></tr></thead>
        <tbody>
          {Array.from({ length: ROWS }, (_, i) => {
            const r = rows[i]
            const wait = i * 45
            return (
              <tr key={i} className={r && r.status === 'cancelled' ? 'is-off' : r?.delay ? 'is-late' : ''}>
                <td><Flap delay={wait}>{r?.time ?? '\u00a0'}</Flap></td>
                <td><Flap delay={wait + 40}>{r?.to ?? '\u00a0'}</Flap></td>
                <td className="wide-only"><Flap delay={wait + 80}>{r?.train ?? '\u00a0'}</Flap></td>
                <td><Flap delay={wait + 120}>{r ? state(r) : '\u00a0'}</Flap></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="board-query" role="group" aria-label="Add clauses to the query">
        <code>SELECT * FROM departures</code>
        {CLAUSES.map(c => (
          <button key={c.id} aria-pressed={on.includes(c.id)} onClick={() => toggle(c.id)}>{c.sql}</button>
        ))}
      </div>
    </div>
  )
}
