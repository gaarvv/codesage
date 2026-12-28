import { lazy, Suspense } from 'react'
import { lastPart } from '../services/talk.js'
import { Rich } from './Bits.jsx'
import { Check, Cross, Pause } from './Icons.jsx'

// Postgres averages come back with 16 decimals. Four are plenty to read.
const LONG_DECIMAL = /^-?\d+\.\d{5,}$/

const show = v => LONG_DECIMAL.test(v) ? String(Number(Number(v).toFixed(4))) : (v === null ? <i>null</i> : v === true ? 'true' : v === false ? 'false' : String(v))

export function DataTable({ table, caption }) {
  if (!table) return null
  if (table.rows.length === 0) return <p className="quiet">No rows. The query ran, but nothing matched.</p>
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="data">
        <thead><tr>{table.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{show(v)}</td>)}</tr>)}
        </tbody>
      </table>
      {table.total > table.rows.length && <p className="quiet">Showing the first {table.rows.length} of {table.total} rows.</p>}
    </div>
  )
}

const compact = (v, depth = 0) => {
  if (v instanceof Date) return `${v.toISOString().slice(0, 16).replace('T', ' ')}`
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'undefined'
  const flat = Array.isArray(v) ? `[${v.map(x => compact(x, depth + 1)).join(', ')}]` : `{ ${Object.entries(v).map(([k, x]) => `${k}: ${compact(x, depth + 1)}`).join(', ')} }`
  if (flat.length < 64 && !flat.includes('\n')) return flat
  const pad = '  '.repeat(depth + 1)
  const body = Array.isArray(v) ? v.map(x => pad + compact(x, depth + 1)) : Object.entries(v).map(([k, x]) => `${pad}${k}: ${compact(x, depth + 1)}`)
  const [open, close] = Array.isArray(v) ? ['[', ']'] : ['{', '}']
  return `${open}\n${body.join(',\n')}\n${'  '.repeat(depth)}${close}`
}

export function Docs({ docs }) {
  if (docs === undefined) return <p className="quiet">Nothing was returned.</p>
  if (Array.isArray(docs) && docs.length === 0) return <p className="quiet">No documents matched.</p>
  const list = Array.isArray(docs) ? docs : [docs]
  return <div className="docs">{list.slice(0, 100).map((d, i) => <pre key={i} tabIndex={0}>{compact(d)}</pre>)}</div>
}

const reply = v => (v === undefined || v === null || v === '' ? 'an empty reply' : typeof v === 'string' ? v : compact(v))

const Asked = ({ of: t }) => (
  <>
    <span><b>{t.method}</b> {t.url}{t.body !== undefined && <> with {typeof t.body === 'string' ? t.body : compact(t.body)}</>}</span>
    {t.status !== undefined && <span data-tone={t.status >= 400 ? 'bad' : 'good'}><b>{t.status}</b> {reply(t.reply)}</span>}
    {t.thrown && <span className="trace-why">{t.thrown}</span>}
  </>
)
const Called = ({ of: t }) => (
  <>
    <span>{t.call}</span>
    {t.threw !== undefined && <span data-tone="bad"><b>threw</b> {t.threw}</span>}
    {t.gave !== undefined && <span data-tone="good"><b>gave</b> {t.gave}</span>}
  </>
)
const TRACED = 8

/** What a check did, step by step: requests and calls, and what came back. The last ones matter most. */
export const Trace = ({ trace }) => {
  const before = Math.max(0, trace.length - TRACED)
  return (
    <ol className="trace">
      {before > 0 && <li className="trace-more">{before} {before === 1 ? 'step' : 'steps'} before these</li>}
      {trace.slice(before).map((t, i) => <li key={before + i}>{t.call ? <Called of={t} /> : <Asked of={t} />}</li>)}
    </ol>
  )
}

/** Results next to each other: what the learner got, and what was asked for. */
const Tables = ({ tables }) => <div className="compare">{tables.map(t => <div key={t.caption}><h4>{t.caption}</h4><DataTable table={t.table} caption={t.caption} /></div>)}</div>

const Talk = lazy(() => import('./services/Talk.jsx'))
/** Whether anybody but the check itself had something to say. */
const spoke = t => !t.ok && t.talk?.some(s => s.kind === 'event' || (s.kind === 'ask' && s.from !== 'you'))

export const Checks = ({ tests }) => (
  <ul className="checks">
    {tests.map(t => (
      <li key={t.name} className={t.waiting ? 'is-waiting' : t.ok ? 'is-ok' : 'is-bad'}>
        {t.waiting ? <Pause /> : t.ok ? <Check /> : <Cross />}
        <div><b><Rich>{t.name}</Rich></b>{t.message && <p>{t.tip || t.group === 'tidy' ? <Rich>{t.message}</Rich> : t.message}</p>}{!t.ok && t.trace?.length > 0 && <Trace trace={t.trace} />}{spoke(t) && <details open={t === tests.find(spoke)}><summary>What the services said to each other</summary><Suspense fallback={null}><Talk talk={lastPart(t.talk)} /></Suspense></details>}{t.tables && <details><summary>Compare the results</summary><Tables tables={t.tables} /></details>}</div>
        <span className="sr-only">{t.waiting ? 'not checked yet' : t.ok ? 'passed' : 'failed'}</span>
      </li>
    ))}
  </ul>
)

export const Logs = ({ logs }) => logs?.length > 0 && (
  <div className="logs"><h3>Console</h3><pre tabIndex={0}>{logs.map((l, i) => <span key={i} className={`log-${l.level}`}>{l.text}{'\n'}</span>)}</pre></div>
)

export const Problem = ({ error }) => (
  <div className="problem">
    <pre>{error.message}</pre>
    {error.hint && <p>{error.hint}</p>}
  </div>
)

/** What came back: tables or documents side by side, or the list of checks. */
export function Details({ level, result }) {
  if (result.failure) return null
  if (result.error) return <><Problem error={result.error} /><Logs logs={result.logs} /></>
  if (result.tests) return <><Checks tests={result.tests} /><Logs logs={result.logs} /></>
  const wrong = !result.ok && (result.expected !== undefined && result.expected !== null)
  const mine = level.verify ? 'The data after your code' : 'Your result'
  return (
    <div className="compare">
      {level.kind === 'sql' && <div><h3>{mine}</h3>{result.table ? <DataTable table={result.table} caption="Your result" /> : <p className="quiet">No rows were returned.</p>}</div>}
      {level.kind === 'sql' && wrong && <div><h3>What we need</h3><DataTable table={result.expected} caption="Expected result" /></div>}
      {level.kind === 'mongo' && <div><h3>{mine}</h3><Docs docs={result.docs} /></div>}
      {level.kind === 'mongo' && wrong && <div><h3>What we need</h3><Docs docs={result.expected} /></div>}
    </div>
  )
}
