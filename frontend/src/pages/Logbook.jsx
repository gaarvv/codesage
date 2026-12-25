import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Bullet, Meter } from '../components/Bits.jsx'
import { ALL_LEVELS, LINES } from '../content/lines.js'
import { dayKey, lastDays, rankFor, RANKS, STAMPS } from '../game/rules.js'
import { resetProgress, summary, useProgress } from '../game/store.js'

const longDay = day => new Date(`${day}T12:00`).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })

export default function Logbook() {
  const progress = useProgress()
  const s = summary(progress)
  const rank = rankFor(progress.xp)
  const dialog = useRef(null)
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
        <h2 id="lines-title">Lines</h2>
        <ul className="log-lines">
          {LINES.map(l => {
            const count = l.levels.filter(v => progress.done[v.id]).length
            return <li key={l.id} data-line={l.id}><Bullet line={l.id} /><b>{l.name}</b><Meter value={count / l.levels.length} label={`${l.name} progress`} /><span>{count} of {l.levels.length}</span></li>
          })}
        </ul>
        <p className="quiet">{s.stars} of {ALL_LEVELS.length * 3} stars collected.</p>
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

      <section className="log-reset">
        <p>Your progress is saved in this browser only. Clearing site data removes it.</p>
        <button className="btn btn-quiet" onClick={() => dialog.current.showModal()}>Erase my progress</button>
        <dialog ref={dialog} aria-labelledby="erase-title">
          <h2 id="erase-title">Erase all progress?</h2>
          <p>This removes your XP, coins, stars, stamps, streak, train and saved code. It can’t be undone.</p>
          <div className="actions">
            <button className="btn btn-danger" onClick={() => { resetProgress(); dialog.current.close() }}>Erase my progress</button>
            <button className="btn btn-quiet" onClick={() => dialog.current.close()}>Keep it</button>
          </div>
        </dialog>
      </section>
      {s.finished === 0 && <p><Link to="/play/sql-1">Start with the first stop</Link></p>}
    </div>
  )
}
