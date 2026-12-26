import { Link } from 'react-router-dom'
import Account from '../components/Account.jsx'
import { Bullet, Meter } from '../components/Bits.jsx'
import { ALL_LEVELS, LINES } from '../content/lines.js'
import { dayKey, lastDays, rankFor, RANKS, STAMPS } from '../game/rules.js'
import { buildPassed, courseScore, moduleState, testPassed } from '../game/scores.js'
import { summary, useProgress } from '../game/store.js'

const longDay = day => new Date(`${day}T12:00`).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })

/** Lessons, builds and tests all count as one step each. */
const stepsDone = (line, s) => (line.levels.filter(v => s.done[v.id]).length + line.modules.reduce((n, m) => n + buildPassed(m, s) + testPassed(m, s), 0)) / (line.levels.length + 2 * line.modules.length)

export default function Logbook() {
  const progress = useProgress()
  const s = summary(progress)
  const rank = rankFor(progress.xp)
  const played = new Set(progress.days)
  const covered = new Set(progress.covered)
  const note = d => (played.has(d) ? 'played' : covered.has(d) ? 'covered by a spare ticket' : 'no play')
  return (
    <div className="logbook">
      <section className="log-rank">
        <div>
          <h1>{rank.name}</h1>
          <p>{rank.next ? `${rank.next.from - progress.xp} XP until you’re promoted to ${rank.next.name}.` : 'You’ve reached the top rank.'}</p>
        </div>
        <ol className="ladder" aria-label="Ranks">{RANKS.map((r, i) => <li key={r.name} data-state={i < rank.index ? 'past' : i === rank.index ? 'now' : 'ahead'}><span>{r.name}</span><small>{r.from} XP</small></li>)}</ol>
      </section>

      <section aria-labelledby="lines-title">
        <h2 id="lines-title">Courses</h2>
        <ul className="log-lines">
          {LINES.map(l => {
            const finished = l.modules.filter(m => moduleState(l, m, progress).finished).length
            return (
              <li key={l.id} data-line={l.id}>
                <Bullet line={l.id} /><Link to={`/map/${l.id}`}>{l.name}</Link>
                <Meter value={stepsDone(l, progress)} label={`${l.name} progress`} />
                <span>{finished} of {l.modules.length} modules</span><span><b>{courseScore(l, progress)}</b> of 100</span>
              </li>
            )
          })}
        </ul>
        <p className="quiet">Half of each score comes from the module tests, and half from your builds. {s.stars} of {ALL_LEVELS.length * 3} stars collected.</p>
      </section>

      <section aria-labelledby="days-title">
        <h2 id="days-title">Last five weeks</h2>
        <p className="quiet">{s.streak ? `${s.streak} ${s.streak === 1 ? 'day' : 'days'} in a row.` : 'Finish a stop or play a game today to start a streak.'}</p>
        <ul className="days">{lastDays(35).map(d => <li key={d} data-on={played.has(d) || (covered.has(d) && 'spare')} data-today={d === dayKey()} title={`${longDay(d)}: ${note(d)}`}><span className="sr-only">{longDay(d)}: {note(d)}</span></li>)}</ul>
      </section>

      <section aria-labelledby="stamps-title">
        <h2 id="stamps-title">Stamps</h2>
        <ul className="stamps">{STAMPS.map(b => <li key={b.id} data-on={progress.stamps.includes(b.id)}><b>{b.name}</b><span>{b.how}</span></li>)}</ul>
      </section>

      <Account />
      {s.finished === 0 && <p><Link to="/play/sql-1">Start with the first stop</Link></p>}
    </div>
  )
}
