import { use, useState } from 'react'
import { atFirst, loadCases, openAtFirst, rowsOf } from '../content/cases.js'
import { contentsOf } from '../content/contents.js'
import { Rich } from './Bits.jsx'
import { Chevron } from './Icons.jsx'
import { DataTable, Docs } from './Output.jsx'

/** What goes into the learner’s code: a request, a call, or something that happens around it. */
function Input({ step: s }) {
  if (s.skipped) return <p className="io-words">{s.skipped} more {s.skipped === 1 ? 'step' : 'steps'} of this kind</p>
  if (s.mine) return <p className="io-words">Your code runs</p>
  const [, method, rest] = /^([A-Z]{3,7}) (\/[^]*)$/.exec(s.in) ?? []
  return (
    <>
      {s.first && <p className="io-words">Before your code runs:</p>}
      <pre>{method ? <><b>{method}</b> {rest}</> : s.in}</pre>
      {s.send && <pre className="io-body">{s.send}</pre>}
      {s.by?.map(words => <p className="io-words" key={words}>{words.startsWith('logged in') ? words : `with the header ${words}`}</p>)}
      {s.at && <p className="io-words">sent to {s.at}</p>}
      {s.times && <p className="io-words">{s.times} times</p>}
    </>
  )
}

function Output({ step: s, label }) {
  if (s.rows) return <DataTable table={{ ...s.rows, total: s.rows.total ?? 0 }} caption={label} />
  if (s.status !== undefined) return <><p className="io-status">Status <b>{s.status}</b></p>{s.came?.map(words => <p className="io-words" key={words}>{words}</p>)}{s.out ? <pre>{s.out}</pre> : <p className="io-words">an empty reply</p>}</>
  return s.out === undefined ? <p className="io-words">no error</p> : <pre>{s.out}</pre>
}

const Row = ({ row: { ins, what, out }, label }) => (
  <tr>
    <td data-name="Input">{what ? <p className="io-words"><Rich>{what[0].toUpperCase() + what.slice(1)}</Rich></p> : ins.map((s, i) => <Input key={i} step={s} />)}</td>
    <td data-name="Expected output"><Output step={out} label={label} /></td>
  </tr>
)

/** Input on the left, expected output on the right. Of a long story, the middle can be opened. */
function InAndOut({ name, rows }) {
  const [all, setAll] = useState(false)
  const [first, last] = all ? [rows, []] : atFirst(rows)
  const hidden = rows.length - first.length - last.length
  return (
    <table className="io">
      <thead><tr><th scope="col">Input</th><th scope="col">Expected output</th></tr></thead>
      <tbody>
        {first.map((r, i) => <Row key={i} row={r} label={`${name}: output ${i + 1}`} />)}
        {hidden > 0 && <tr className="io-more"><td colSpan={2}><button onClick={() => setAll(true)}>Show the {hidden} steps in between</button></td></tr>}
        {last.map((r, i) => <Row key={`last ${i}`} row={r} label={`${name}: output ${rows.length - last.length + i + 1}`} />)}
      </tbody>
    </table>
  )
}

/** How much of a table or a collection is shown, and what that is. */
function sample(all, few, one, many) {
  if (!all.length) return 'empty'
  if (all.length <= few) return all.length === 1 ? `one ${one}` : `${all.length} ${many}`
  return few === 1 ? `the first of ${all.length} ${many}` : `the first ${few} of ${all.length} ${many}`
}
/** For a query, the input is the data that it reads, and there’s only one right result. */
function Query({ level, wanted }) {
  const given = contentsOf(level)
  return (
    <li className="case">
      {given.length > 0 && (
        <div className="case-data">
          <p className="case-side">Input</p>
          {given.map(({ name, table, docs }) => {
            const [all, few, one, many] = table ? [table.rows, 3, 'row', 'rows'] : [docs, 1, 'document', 'documents'] // A document takes many lines.
            const some = all.slice(0, few)
            return (
              <div key={name}>
                <p className="case-name"><code>{name}</code> {sample(all, few, one, many)}</p>
                {some.length > 0 && (table ? <DataTable table={{ columns: table.columns.map(c => c[0]), rows: some }} caption={`The first rows of ${name}`} /> : <Docs docs={some} />)}
              </div>
            )
          })}
        </div>
      )}
      <div className="case-data">
        <p className="case-side">{level.verify ? 'Expected data after your code' : 'Expected output'}</p>
        {wanted.rows ? <DataTable table={{ ...wanted.rows, total: wanted.rows.total ?? 0 }} caption="Expected output" /> : <Written docs={wanted.docs} total={wanted.total} />}
        {level.also && <p className="quiet">Your code also runs on other data, to see that it isn’t right by luck.</p>}
      </div>
    </li>
  )
}
const Written = ({ docs, total }) => <div className="docs">{docs.map(d => <pre key={d}>{d}</pre>)}{total > docs.length && <p className="quiet">Showing the first {docs.length} of {total} documents.</p>}</div>

const Named = ({ name, open = true, children }) => <li><details className="case" open={open}><summary><h3><Rich>{name}</Rich></h3><Chevron size={20} /></summary>{children}</details></li>

/** The test cases of a lesson, before anything has run: what each one gives to the code, and what has to come out. */
export default function Cases({ level }) {
  const cases = use(loadCases(level))
  if (!cases) return null
  const told = cases.filter(c => c.steps || c.also)
  const read = cases.filter(c => !c.steps && !c.also && c.name && !c.suite)
  const suites = cases.filter(c => c.suite)
  const open = openAtFirst(told)
  return (
    <section className="cases" id="cases" tabIndex={-1}>
      <h2>Test cases</h2>
      <ol>
        {!cases[0].name && <Query level={level} wanted={cases[0]} />}
        {told.map((c, i) => (
          <Named key={c.name} name={c.name} open={i < open}>
            {c.given && <p className="case-given"><Rich>{c.given}</Rich></p>}
            <InAndOut name={c.name} rows={rowsOf(c)} />
          </Named>
        ))}
        {suites.length > 0 && (
          <Named name="Your own tests are the input">
            <InAndOut name="Your own tests" rows={suites.map(c => ({ what: c.name, out: { out: c.suite === 'passes' ? 'all of them pass' : 'at least one of them fails' } }))} />
          </Named>
        )}
        {read.length > 0 && <Named name="Checked by reading your code"><ul className="case-read">{read.map(c => <li key={c.name}><Rich>{c.name}</Rich></li>)}</ul></Named>}
      </ol>
    </section>
  )
}
