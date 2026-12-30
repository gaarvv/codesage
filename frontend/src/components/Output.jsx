import { lazy, Suspense, use, useMemo } from 'react'
import { lastPart } from '../services/talk.js'
import { Rich } from './Bits.jsx'
import { cameWith, compact, sentWith } from './compact.js'
import { Spots } from './fault.js'
import { Check, Chevron, Cross, Pause } from './Icons.jsx'
import { marks, offRows } from './marks.js'

// Postgres averages come back with 16 decimals. Four are plenty to read.
const LONG_DECIMAL = /^-?\d+\.\d{5,}$/

const show = v => LONG_DECIMAL.test(v) ? String(Number(Number(v).toFixed(4))) : (v === null ? <i>null</i> : v === true ? 'true' : v === false ? 'false' : String(v))

/** `other` is the table it's compared with: rows that differ stand out. */
export function DataTable({ table, caption, other }) {
  const off = useMemo(() => (table && other ? offRows(table.rows, other.rows) : []), [table, other])
  if (!table) return null
  if (table.rows.length === 0) return <p className="quiet">No rows. The query ran, but nothing matched.</p>
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="data">
        <thead><tr>{table.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((r, i) => <tr key={i} data-off={off[i] || undefined}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{show(v)}</td>)}</tr>)}
        </tbody>
      </table>
      {table.total > table.rows.length && <p className="quiet">Showing the first {table.rows.length} of {table.total} rows.</p>}
    </div>
  )
}

export function Docs({ docs, other }) {
  if (docs === undefined) return <p className="quiet">Nothing was returned.</p>
  if (Array.isArray(docs) && docs.length === 0) return <p className="quiet">No documents matched.</p>
  const list = Array.isArray(docs) ? docs : [docs]
  const off = other === undefined ? [] : offRows(list, Array.isArray(other) ? other : [other])
  return <div className="docs">{list.slice(0, 100).map((d, i) => <pre key={i} data-off={off[i] || undefined}>{compact(d)}</pre>)}</div>
}

const reply = v => (v === undefined || v === null || v === '' ? 'an empty reply' : typeof v === 'string' ? v : compact(v))

const Asked = ({ of: t }) => (
  <>
    <span><b>{t.method}</b> {t.url}{t.body !== undefined && <> with {typeof t.body === 'string' ? t.body : compact(t.body)}</>}</span>
    {sentWith(t.headers).map(words => <span className="trace-with" key={words}>{words}</span>)}
    {t.status !== undefined && <span data-tone={t.status >= 400 ? 'bad' : 'good'}><b>{t.status}</b> {reply(t.reply)}</span>}
    {cameWith(t.came, t.status).map(words => <span className="trace-with" key={words}>{words}</span>)}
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
      {trace.slice(before).map((t, i) => <li key={before + i}>{t.call ? <Called of={t} /> : <Asked of={t} />}<ShowLine spot={t.spot} /></li>)}
    </ol>
  )
}

/** Results next to each other: what the learner got, and what was asked for. */
const Tables = ({ tables }) => <div className="compare">{tables.map(t => <div key={t.caption}><p className="check-label">{t.caption}</p><DataTable table={t.table} caption={t.caption} /></div>)}</div>

const Talk = lazy(() => import('./services/Talk.jsx'))
/** Whether anybody but the check itself had something to say. */
const spoke = t => !t.ok && t.talk?.some(s => s.kind === 'event' || (s.kind === 'ask' && s.from !== 'you'))

const Marked = ({ pieces }) => <pre>{pieces.map(([text, off], i) => (off ? <mark key={i}>{text}</mark> : text))}</pre>

/** What the learner's code gave, next to what it should have given. The difference is marked. */
function Sides({ sides: { what, got, expected, more, part }, wrong }) {
  const [mine, wanted] = useMemo(() => (part ? [[[got]], [[expected]]] : marks(got, expected)), [got, expected, part])
  return (
    <>
      <p>Checked: <Rich>{what.replace(/,$/, '')}</Rich></p>
      <div className="sides" data-off={wrong || undefined}>
        <div><p className="check-label">Your output</p><Marked pieces={mine} /></div>
        <div><p className="check-label">{part ? 'Expected in it' : 'Expected'}</p><Marked pieces={wanted} /></div>
      </div>
      {more && <p>{more}</p>}
    </>
  )
}

/** “X should do this, but it did that” has two sides as well. */
const SHOULD = /^([^.]*? should (?:[^.]|\.\S)+?),? but (.+)$/s
function Words({ children: [, wanted, happened], tip }) {
  const say = text => (tip ? <Rich>{text}</Rich> : text)
  return (
    <div className="sides" data-off>
      <div><p className="check-label">What happened</p><p>{say(happened[0].toUpperCase() + happened.slice(1))}</p></div>
      <div><p className="check-label">Expected</p><p>{say(wanted)}</p></div>
    </div>
  )
}

/** Lights up the line that an error leads to. */
function ShowLine({ spot }) {
  const { show, named } = use(Spots) ?? {}
  if (spot?.text === undefined || !show) return null
  return <button className="show-line" onClick={() => show(spot)}>Show line {spot.line}{named && ` of ${spot.file}`}</button>
}

/** The learner's own tests, one by one. */
const Own = ({ tests }) => (
  <>
    <p className="check-label">Your tests, one by one</p>
    <ul className="own-tests">
      {tests.map((t, i) => <li key={i} className={t.skipped ? 'is-waiting' : t.ok ? 'is-ok' : 'is-bad'}>{t.skipped ? <Pause /> : t.ok ? <Check /> : <Cross />}<span className="sr-only">{t.skipped ? 'left out' : t.ok ? 'passed' : 'failed'}</span><code>{t.name}</code>{t.message && <pre>{t.message.trim()}</pre>}</li>)}
    </ul>
  </>
)

/** One test case. Open it to see your output next to the expected one, and what the test did to get there. */
function TestCase({ test: t, open }) {
  const state = t.waiting ? 'is-waiting' : t.ok ? 'is-ok' : 'is-bad'
  const word = t.waiting ? 'not run yet' : t.ok ? 'passed' : 'failed'
  const head = <>{t.waiting ? <Pause /> : t.ok ? <Check /> : <Cross />}<b><Rich>{t.name}</Rich></b><span className={t.waiting ? 'sr-only' : 'check-word'}>{word}</span></>
  const tip = t.tip || t.group === 'tidy'
  const words = !t.ok && !t.waiting && !t.sides && SHOULD.exec(t.message)
  const said = words ? <Words tip={tip}>{words}</Words> : t.message && !t.sides && <p>{tip ? <Rich>{t.message}</Rich> : t.message}</p>
  if (!said && !t.sides && !t.trace?.length && !t.tables && !t.own?.length) return <li className={state}><div className="check-head">{head}</div></li>
  return (
    <li className={state}>
      <details open={open}>
        <summary className="check-head">{head}<Chevron size={20} /></summary>
        <div className="check-body">
          {t.sides && <Sides sides={t.sides} wrong={!t.ok} />}
          {said}
          <ShowLine spot={t.ok ? undefined : t.spot} />
          {t.own?.length > 0 && <Own tests={t.own} />}
          {t.trace?.length > 0 && <><p className="check-label">What the test did</p><Trace trace={t.trace} /></>}
          {t.tables && <Tables tables={t.tables} />}
          {spoke(t) && <details><summary>What the services said to each other</summary><Suspense fallback={null}><Talk talk={t.talk} last={lastPart(t.talk)} /></Suspense></details>}
        </div>
      </details>
    </li>
  )
}

/** The test cases. The first one that failed is open. */
export const Checks = ({ tests }) => {
  const first = tests.findIndex(t => !t.ok && !t.waiting)
  return <ul className="checks">{tests.map((t, i) => <TestCase key={`${t.name} ${i === first}`} test={t} open={i === first} />)}</ul>
}

/** What will be checked, before anything has run. */
export const Upcoming = ({ checks }) => <Checks tests={checks.map(({ name }) => ({ name, waiting: true }))} />

export const Logs = ({ logs, as: Name = 'h3' }) => logs?.length > 0 && (
  <div className="logs"><Name>Console</Name><pre tabIndex={0}>{logs.map((l, i) => <span key={i} className={`log-${l.level}`}>{l.text}{l.spot && <>{' '}<ShowLine spot={l.spot} /></>}{'\n'}</span>)}</pre></div>
)

export const Problem = ({ error }) => (
  <div className="problem">
    <pre>{error.message}</pre>
    {error.hint && <p>{error.hint}</p>}
    <ShowLine spot={error.spot} />
  </div>
)

/** What came back: tables or documents side by side, or the list of checks. */
export function Details({ level, result }) {
  if (result.failure) return null
  if (result.error) return (
    <>
      <Problem error={result.error} /><Logs logs={result.logs} />
      {level.tests ? <Upcoming checks={level.tests} /> : result.expected !== undefined && result.expected !== null && <div><h3>Expected</h3>{level.kind === 'sql' ? <DataTable table={result.expected} caption="Expected" /> : <Docs docs={result.expected} />}</div>}
    </>
  )
  if (result.tests) return <><Checks tests={result.tests} /><Logs logs={result.logs} /></>
  const wrong = !result.ok && (result.expected !== undefined && result.expected !== null)
  const mine = level.verify ? 'The data after your code' : 'Your output'
  return (
    <div className="compare">
      {level.kind === 'sql' && <div><h3>{mine}</h3>{result.table ? <DataTable table={result.table} caption={mine} other={wrong ? result.expected : undefined} /> : <p className="quiet">No rows were returned.</p>}</div>}
      {level.kind === 'sql' && wrong && <div><h3>Expected</h3><DataTable table={result.expected} caption="Expected" other={result.table ?? undefined} /></div>}
      {level.kind === 'mongo' && <div><h3>{mine}</h3><Docs docs={result.docs} other={wrong ? result.expected : undefined} /></div>}
      {level.kind === 'mongo' && wrong && <div><h3>Expected</h3><Docs docs={result.expected} other={result.docs} /></div>}
    </div>
  )
}
