import { Link } from 'react-router-dom'
import DepartureBoard from '../components/DepartureBoard.jsx'
import NetworkMap from '../components/NetworkMap.jsx'
import { Bullet } from '../components/Bits.jsx'
import { LINES, nextStop } from '../content/lines.js'
import { GAMES } from '../content/games.js'
import { useProgress } from '../game/store.js'

/** The stop to offer next: carry on with the first line that is under way. */
export function suggestStop(done) {
  const started = LINES.find(l => l.levels.some(v => done[v.id]) && nextStop(l, done))
  const line = started ?? LINES.find(l => nextStop(l, done))
  return line ? nextStop(line, done) : null
}

export default function Home() {
  const { done } = useProgress()
  const next = suggestStop(done)
  const returning = Object.keys(done).length > 0
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <h1>Learn backend by running a railway</h1>
          <p>Keep the trains moving with real SQL, Postgres, MongoDB and Node.js. Each stop teaches one idea in a few minutes, and your code runs right here in the browser.</p>
          <div className="actions">
            {next
              ? <Link className="btn btn-main" to={`/play/${next.id}`}>{returning ? `Continue to ${next.name}` : 'Start the first stop'}</Link>
              : <Link className="btn btn-main" to="/arcade">Play the arcade</Link>}
            <Link className="btn btn-on-sign" to="/map">Choose a line</Link>
          </div>
        </div>
        <DepartureBoard />
      </section>

      <section className="home-map" aria-labelledby="network">
        <div className="section-head">
          <h2 id="network">Four lines, 39 stops</h2>
          <p>Every line starts easy and ends at a terminus: one hard, realistic job that uses everything before it. White links join stops that teach the same idea in two systems.</p>
        </div>
        <NetworkMap touring />
        <ul className="key">
          {LINES.map(l => (
            <li key={l.id}><Bullet line={l.id} /><div><b>{l.name}</b><span>{l.about}</span></div></li>
          ))}
        </ul>
      </section>

      <section className="method" aria-labelledby="method">
        <h2 id="method">The help fades as you improve</h2>
        <ol>
          <li>
            <div className="demo demo-tiles" aria-hidden="true"><i>SELECT</i><i>name</i><i>FROM</i><i className="is-loose">trains</i></div>
            <h3>First you assemble</h3>
            <p>Early stops hand you the pieces. Tap them into order and run the result, with no syntax to remember.</p>
          </li>
          <li>
            <div className="demo demo-type" aria-hidden="true"><span>SELECT kind,</span><span>&nbsp;&nbsp;COUNT(*)<b /></span></div>
            <h3>Then you type</h3>
            <p>You get a starting point and three hints. If you’re stuck, Sage, the AI tutor, reads your code and gives you a nudge.</p>
          </li>
          <li>
            <div className="demo demo-check" aria-hidden="true"><span>Expected 4 rows, but got 16.</span></div>
            <h3>Every mistake is explained</h3>
            <p>Your code is compared with a correct answer on the same data, so any right solution counts. If it’s wrong, you’re told what differs.</p>
          </li>
        </ol>
      </section>

      <section className="home-arcade" aria-labelledby="arcade">
        <div className="section-head">
          <h2 id="arcade">Five minutes to spare? Play the arcade</h2>
          <p>Three quick games that make the ideas stick.</p>
        </div>
        <ul>
          {GAMES.map(g => (
            <li key={g.id}><Link to={`/arcade/${g.id}`} className={`ticket ticket-${g.id}`}><b>{g.name}</b><span>{g.short}</span></Link></li>
          ))}
        </ul>
      </section>

      <footer className="foot">
        <p>CodeSage is free and needs no account. Your progress is saved in this browser.</p>
        <a href="https://github.com/gaarvv/codesage">Source code on GitHub</a>
      </footer>
    </div>
  )
}
