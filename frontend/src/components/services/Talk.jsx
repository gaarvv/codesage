import { useMemo, useState } from 'react'
import { CodeBlock } from '../Code.jsx'
import { columnsOf, labelOf, rowsOf } from '../../services/talk.js'
import '../../styles/services.css'

const text = body => (typeof body === 'string' ? body : JSON.stringify(body, null, 2))

/** A name that may be cut short, but never its number: berths-1 and berths-2 have to stay apart. */
function Name({ of }) {
  const [, stem, number] = /^(.*?)(-\d+)?$/.exec(labelOf(of))
  return <><b>{stem}</b>{number}</>
}

/** One line of the drawing. Its words begin where there's most room: on the left for what starts on the left. */
function Row({ row, columns }) {
  const count = columns.length
  const spot = name => (columns.indexOf(name) + 0.5) / count
  if (row.line === 'none') return <i className="talk-mark" data-bad={row.bad || undefined} data-end={spot(row.at) > 0.5 || undefined} style={{ '--x': spot(row.at) }}><b>{row.label}</b></i>
  const [a, b] = [spot(row.from), spot(row.to)]
  return (
    <i className="talk-line" data-line={row.line} data-back={b < a || undefined} data-bad={row.bad || undefined} data-end={Math.min(a, b) >= 0.5 || undefined} style={{ '--from': Math.min(a, b), '--long': Math.abs(b - a) }}>
      <b>{row.label}</b>
    </i>
  )
}

/**
 * Who said what to whom: a column for each service, an arrow for each question and a dashed one for each event.
 * @param services  these get a column in any case, in this order
 * @param states    { name: 'on' | 'slow' | 'off' }
 * @param shown     how many rows can be seen, for the lessons. The others keep their place. Without it, each row can be opened.
 * @param fresh     from which row on they're new
 */
export default function Talk({ talk, services, states = {}, shown, fresh, label = 'What they said to each other' }) {
  const columns = useMemo(() => columnsOf(talk, services), [talk, services])
  const rows = useMemo(() => rowsOf(talk), [talk])
  const [open, setOpen] = useState(null)
  const picked = rows.find(r => r.key === open)
  const still = shown !== undefined
  return (
    <div className="talk" data-many={columns.length > 5 || undefined} style={{ '--columns': columns.length }}>
      <div className="talk-heads" aria-hidden="true">{columns.map(c => <span key={c} data-state={states[c]} data-kind={['you', 'browser', 'kafka'].includes(c) ? c : undefined}><Name of={c} /></span>)}</div>
      <div className="talk-lives" aria-hidden="true">{columns.map(c => <i key={c} data-state={states[c]} />)}</div>
      <ol className="talk-rows" aria-label={label}>
        {rows.map((r, i) => (
          <li key={r.key} data-hidden={(still && i >= shown) || undefined} data-fresh={(fresh !== undefined && i >= fresh && i < shown) || undefined}>
            {still
              ? <span className="talk-row"><Row row={r} columns={columns} /><span className="sr-only">{i < shown && r.says}</span></span>
              : <button className="talk-row" aria-expanded={r.body === undefined ? undefined : r.key === open} disabled={r.body === undefined} onClick={() => setOpen(r.key === open ? null : r.key)}><Row row={r} columns={columns} /><span className="sr-only">{r.says}</span></button>}
            {r === picked && <div className="talk-body"><p>{r.says}</p><CodeBlock kind="node">{text(r.body)}</CodeBlock></div>}
          </li>
        ))}
      </ol>
    </div>
  )
}
