import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import DepartureBoard from '../components/DepartureBoard.jsx'
import Owl from '../components/Owl.jsx'
import { Crossing } from '../components/Rails.jsx'
import Scene from '../components/Scene.jsx'
import { GAMES } from '../content/games.js'
import { ALL_LEVELS, levelById, LINES, suggestStop } from '../content/lines.js'
import { REGIONS } from '../content/regions.js'
import { VISUALS } from '../content/visuals.js'
import { useProgress } from '../game/store.js'

// This brings the code colouring with it, so the page is drawn first.
const Visual = lazy(() => import('../components/Visual.jsx'))

const SAMPLE = levelById('sql-2')

export default function Home() {
  const { done } = useProgress()
  const next = suggestStop(done)
  const returning = Object.keys(done).length > 0
  const country = next?.line ?? 'spring'
  return (
    <div className="home">
      <section className="hero" data-night={country === 'node' || undefined}>
        <Crossing line={country} className="hero-scene">
          <div className="hero-copy">
            <h1>Learn backend by running a railway</h1>
            <p>SQL, Postgres, MongoDB, Node.js and Spring Boot, in short stops that each teach one idea. You write real code, and it runs right here.</p>
            <div className="actions">
              {next
                ? <Link className="btn btn-main btn-big" to={`/play/${next.id}`}>{returning ? `Continue to ${next.name}` : 'Start the first stop'}</Link>
                : <Link className="btn btn-main btn-big" to="/arcade">Play the arcade</Link>}
              <Link className="btn btn-quiet btn-big" to="/map">Open the map</Link>
            </div>
          </div>
        </Crossing>
      </section>

      <section className="home-lines" aria-labelledby="lines">
        <div className="section-head">
          <h2 id="lines">Five lines, {ALL_LEVELS.length} stops</h2>
          <p>Each line crosses its own country and ends at a terminus: one realistic job that uses everything before it. New to all this? Begin on the coast.</p>
        </div>
        <ul className="posters">
          {LINES.map(l => (
            <li key={l.id} data-line={l.id}>
              <Link to={`/map/${l.id}`}>
                <Scene line={l.id} view="450 60 300 360" />
                <span className="poster-text" style={{ background: REGIONS[l.id].ground }}><b>{l.name}</b><span>{REGIONS[l.id].name}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-how" aria-labelledby="how" data-line="sql">
        <div className="how-copy">
          <h2 id="how">See it, then do it</h2>
          <p>Every stop starts by playing a line of code, one step at a time. Press Next step to watch what <code>WHERE</code> does.</p>
          <ol>
            <li><b>Watch</b> an example move the data.</li>
            <li><b>Build</b> your own from tiles. Later, you type it.</li>
            <li><b>Run</b> it. If it’s right, your train leaves the station. If it isn’t, Sage shows you what differs.</li>
          </ol>
          <Owl size={120} mood="happy" />
        </div>
        <Suspense fallback={<div className="visual visual-wait" />}><Visual visual={VISUALS[SAMPLE.id]} code={SAMPLE.example} kind="sql" /></Suspense>
      </section>

      <section className="home-board" aria-labelledby="board">
        <div className="board-copy">
          <h2 id="board">This board is a database</h2>
          <p>So is every departures board you’ve ever stood under. Add a clause and see what it does to the list.</p>
        </div>
        <DepartureBoard />
      </section>

      <section className="home-arcade" aria-labelledby="arcade">
        <h2 id="arcade">Five minutes to spare?</h2>
        <ul>{GAMES.map(g => <li key={g.id}><Link to={`/arcade/${g.id}`} className={`ticket ticket-${g.id}`}><b>{g.name}</b><span>{g.long}</span></Link></li>)}</ul>
      </section>

      <footer className="foot">
        <p>CodeSage is free, and you can play without an account.</p>
        <Link to="/privacy">Privacy</Link>
        <a href="https://github.com/gaarvv/codesage">Source code on GitHub</a>
      </footer>
    </div>
  )
}
