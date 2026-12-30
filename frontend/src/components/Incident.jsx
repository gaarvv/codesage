import { useState } from 'react'
import { Link } from 'react-router-dom'
import { play } from '../game/sound.js'
import { Rich } from './Bits.jsx'
import { Check, Chevron, Cross } from './Icons.jsx'
import '../styles/incident.css'

/** What stands at the beginning of each kind of line, so that its place in the log can be seen at a glance. */
const kindOf = line => (/\bERROR\b/.test(line) ? 'error' : /\bWARN\b/.test(line) ? 'warn' : /^\s+at (?!com\.example)|^\s+\.\.\. |^\s*$/.test(line) ? 'theirs' : 'line')

/** What a line that isn't the right one is good for. `wrong` maps a line, or a range such as "3-5", to a sentence. */
function aside({ wrong = {}, otherwise }, n) {
  const key = Object.keys(wrong).find(k => { const [from, to = from] = k.split('-').map(Number); return n >= from && n <= to })
  return key ? wrong[key] : otherwise
}

/**
 * The log of an incident. The learner clicks the line that says where to look: reading comes before repairing.
 * @param find  { ask, line, leads, right, wrong, otherwise }. `line` counts from 1, and may be a list if several are right.
 *              `leads` is the line of the code that it leads to, which lights up once it's found
 */
function Log({ log, find, found, onFind }) {
  const lines = log.split('\n')
  const right = [find.line].flat()
  const [picked, setPicked] = useState(found ? right[0] : null)
  const good = right.includes(picked)
  const pick = n => {
    if (found) return
    setPicked(n)
    play(right.includes(n) ? 'depart' : 'tap')
    if (right.includes(n)) onFind()
  }
  return (
    <section className="inc" aria-labelledby="log">
      <h2 id="log">The log</h2>
      <p><Rich>{find.ask}</Rich></p>
      <ol className="inc-log" aria-label="Lines of the log">
        {lines.map((line, i) => {
          const state = picked === i + 1 ? (good ? 'good' : 'bad') : undefined
          return <li key={i} data-kind={kindOf(line)} data-picked={state} style={{ '--deep': `${/^\s*/.exec(line)[0].replace(/\t/g, '    ').length}ch` }}>{line.trim() ? <button onClick={() => pick(i + 1)} aria-pressed={picked === i + 1} disabled={found && picked !== i + 1}>{line.trim()}</button> : <span />}</li>
        })}
      </ol>
      <div role="status">
        {picked !== null && <p className="inc-said" data-good={good || undefined}>{good ? <Check size={22} /> : <Cross size={22} />}<span><Rich>{good ? find.right : aside(find, picked)}</Rich></span></p>}
      </div>
    </section>
  )
}

/** The errors of this kind: what they say, what that means and what to do. */
export const Errors = ({ errors }) => (
  <ul className="errors">
    {errors.map(e => (
      <li key={e.name + e.says}>
        <details>
          <summary><span><b>{e.name}</b><code>{e.says}</code></span><Chevron size={20} /></summary>
          <dl>
            <dt>What it means</dt><dd><Rich>{e.means}</Rich></dd>
            <dt>What to do</dt><dd><Rich>{e.fix}</Rich></dd>
          </dl>
        </details>
      </li>
    ))}
  </ul>
)

/** What comes after the repair: at work, that's half of it. `errors` is how many went into the error book. */
export const Afterwards = ({ after, errors }) => (
  <section className="afterwards" aria-labelledby="after">
    <h2 id="after">When it happens at work</h2>
    <dl>
      <dt>First, for the people who are waiting</dt><dd><Rich>{after.first}</Rich></dd>
      <dt>So that it never comes back</dt><dd><Rich>{after.never}</Rich></dd>
    </dl>
    {errors > 0 && <p className="book-new">{errors} errors from this incident are in <Link to="/errors">your error book</Link> now.</p>}
  </section>
)

/** The left half of an incident: the alarm, the log, how to read it, and its relatives. */
export default function Incident({ level, found, onFind, over }) {
  return (
    <>
      <Log log={level.log} find={level.find} found={found} onFind={onFind} />
      {over && <Afterwards after={level.after} errors={level.errors.length} />}
      <section className="points">
        <h2>How to read it</h2>
        <ul>{level.learn.map(p => <li key={p}><Rich>{p}</Rich></li>)}</ul>
      </section>
      <section className="error-list" aria-labelledby="relatives">
        <h2 id="relatives">Errors you’ll meet around here</h2>
        <Errors errors={level.errors} />
      </section>
    </>
  )
}
