import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import DepartureBoard from '../components/DepartureBoard.jsx'
import Owl from '../components/Owl.jsx'
import { Crossing } from '../components/Rails.jsx'
import Scene from '../components/Scene.jsx'
import { GAMES } from '../content/games.js'
import { ALL_LEVELS, ALL_MODULES, lineOf, LINES } from '../content/lines.js'
import { REGIONS } from '../content/regions.js'
import { suggest } from '../game/scores.js'
import { useProgress } from '../game/store.js'

// This brings the code colouring with it, so the page is drawn first.
const Sample = lazy(async () => {
  const [{ default: Visual }, { VISUALS }] = await Promise.all([import('../components/Visual.jsx'), import('../content/visuals.js')])
  return { default: () => <Visual visual={VISUALS['sql-2']} code={SAMPLE} kind="sql" /> }
})
const RuleDemo = lazy(() => import('../components/RuleDemo.jsx'))

const SAMPLE = 'SELECT name, platforms\nFROM stations\nWHERE platforms > 4;' // the example of the stop sql-2
const SHOWN = lineOf('spring')

export default function Home() {
  const progress = useProgress()
  const next = suggest(progress)
  const returning = Object.keys(progress.done).length > 0
  const country = next?.line ?? 'spring'
  return (
    <div className="home">
      <section className="hero" data-night={country === 'node' || undefined}>
        <Crossing line={country} className="hero-scene">
          <div className="hero-copy">
            <h1>Learn backend by running a railway</h1>
            <p>SQL, Postgres, MongoDB, Node.js, Spring Boot and system design, from the first line to a finished project. Learn one small idea at a time, build something with it, and prove it in a test.</p>
            <div className="actions">
              {next
                ? <Link className="btn btn-main btn-big" to={next.to}>{returning ? `Continue to ${next.name}` : 'Start the first stop'}</Link>
                : <Link className="btn btn-main btn-big" to="/arcade">Play the arcade</Link>}
              <Link className="btn btn-quiet btn-big" to="/map">Open the map</Link>
            </div>
          </div>
        </Crossing>
      </section>

      <section className="home-lines" aria-labelledby="lines">
        <div className="section-head">
          <h2 id="lines">Six courses, {ALL_LEVELS.length} stops</h2>
          <p>Each course crosses its own country, module by module. New to all this? Begin on the coast with SQL.</p>
        </div>
        <ul className="posters">
          {LINES.map(l => (
            <li key={l.id} data-line={l.id}>
              <Link to={`/map/${l.id}`}>
                <Scene line={l.id} view="450 60 300 360" />
                <span className="poster-text" style={{ background: REGIONS[l.id].ground }}><b>{l.name}</b><span>{l.modules.length} modules, {l.levels.length} stops</span></span>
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
            <li><b>Build</b> your own from tiles, or write it yourself.</li>
            <li><b>Run</b> it. If it’s right, your train leaves the station. If it isn’t, Sage shows you what differs.</li>
          </ol>
          <Owl size={120} mood="happy" />
        </div>
        <Suspense fallback={<div className="visual visual-wait" />}><Sample /></Suspense>
      </section>

      <section className="home-build" aria-labelledby="build" data-line="spring">
        <div className="section-head">
          <h2 id="build">Every module ends with something you built</h2>
          <p>Your project starts as one small file and grows with each build. This is the one you make in Spring Boot. Download it whenever you like, or put it on GitHub.</p>
        </div>
        <ol className="growth">{SHOWN.modules.map(m => <li key={m.id}><b>{m.build.name}</b><span>{m.build.about}</span></li>)}</ol>
        <div className="growth-end">
          <p>Each build is judged on whether it works, how it handles surprises and how well it’s organised. Then a test of five questions and two pieces of code decides if the next module opens. All {ALL_MODULES.length} modules work this way.</p>
          <Link className="btn btn-line btn-big" to="/map/spring">See the Spring Boot course</Link>
        </div>
      </section>

      <section className="home-design" aria-labelledby="design" data-line="design">
        <div className="how-copy">
          <h2 id="design">Will your design survive?</h2>
          <p>In System design, you decide which classes a program needs. Your code draws itself while you type, and it runs a real web page right beside it.</p>
          <p>Once everything works, we add a class that your code has never seen. A good design doesn’t mind.</p>
          <p>Later you draw whole systems, with servers, caches and queues. Then thousands of people come at once, and you see where it jams.</p>
          <Link className="btn btn-line btn-big" to="/map/design">See the System design course</Link>
        </div>
        <Suspense fallback={<div className="demo" />}><RuleDemo /></Suspense>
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
