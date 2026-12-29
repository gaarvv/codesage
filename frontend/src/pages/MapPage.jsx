import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bullet, Meter } from '../components/Bits.jsx'
import { Chevron, Coin } from '../components/Icons.jsx'
import Jobs from '../components/Jobs.jsx'
import Journey from '../components/Journey.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import { Crossing } from '../components/Rails.jsx'
import TrainArt from '../components/TrainArt.jsx'
import { DAILY_POOL, LINES, lineOf } from '../content/lines.js'
import { REGIONS } from '../content/regions.js'
import { FAULTY, incidentsOf, solvedIn } from '../game/errors.js'
import { COINS, dailyLevel, dayKey } from '../game/rules.js'
import { courseScore, moduleState, nextStep, partModules, suggest } from '../game/scores.js'
import { DAILY_BONUS, projectOf, summary, todaysJobs, useLanguage, useProgress } from '../game/store.js'
import NotFound from './NotFound.jsx'

/** One module. Open, it shows its track. Closed, it's a line in the timetable. */
function Module({ line, module: m, state, next, isOpen, onToggle }) {
  const { done, build, test, open, finished } = state
  const id = `module-${m.number}`
  return (
    <li className="module" data-state={finished ? 'done' : open ? 'open' : 'locked'} id={id}>
      <h2>
        <button aria-expanded={isOpen} aria-controls={`${id}-track`} onClick={onToggle}>
          <span className="module-no">{m.number}</span>
          <span className="module-name"><b>{m.name}</b><span>{m.about}</span></span>
          <span className="module-marks">
            <span>{done} of {m.levels.length} stops</span>
            <span data-got={build !== null || undefined}>Build {build ?? '–'}</span>
            <span data-got={test !== null || undefined}>Test {test ?? '–'}</span>
          </span>
          <Chevron size={24} />
        </button>
      </h2>
      <div id={`${id}-track`}>
        {isOpen && !open && (
          <div className="module-locked">
            <p>Pass the test of module {m.number - 1} to open this one. Already know it? <Link to={`/test/${line.modules[m.number - 2].id}`}>Take that test now</Link></p>
            <ul>{m.levels.map(l => <li key={l.id}><b>{l.name}</b> {l.title}</li>)}<li><b>Build</b> {m.build.about}</li></ul>
          </div>
        )}
        {isOpen && open && <Journey line={line} module={m} next={next} />}
      </div>
    </li>
  )
}

function Modules({ line }) {
  const progress = useProgress()
  const next = nextStep(line, progress)
  const current = line.modules.find(m => next && (m.build.id === next.id || m.test.id === next.id || m.levels.some(l => l.id === next.id)))
  const [open, setOpen] = useState(current?.id ?? null)
  const list = modules => (
    <ol className="modules">
      {modules.map(m => <Module key={m.id} line={line} module={m} state={moduleState(line, m, progress)} next={next} isOpen={open === m.id} onToggle={() => setOpen(open === m.id ? null : m.id)} />)}
    </ol>
  )
  if (!line.parts) return list(line.modules)
  return line.parts.map(part => <section key={part.id} className="part" aria-labelledby={part.id}><h2 id={part.id}>{part.name}</h2><p>{part.about}</p>{list(partModules(line, part))}</section>)
}

/** Track that's still being laid: modules that aren't written yet. */
const Soon = ({ soon }) => (
  <section className="soon" aria-labelledby="soon">
    <h2 id="soon">Still to come</h2>
    <p>This line is being built, one part at a time. These modules open here as soon as they’re ready.</p>
    {soon.map(part => (
      <div key={part.name}>
        <h3>{part.name}</h3>
        <ul>{part.modules.map(([name, about, project]) => <li key={name}><b>{name}</b><span>{about}</span><span className="soon-build">You’ll build: {project}</span></li>)}</ul>
      </div>
    ))}
  </section>
)

/** What to know before a course that's taught in two languages. */
function Languages() {
  const language = useLanguage()
  return (
    <section className="card">
      <div className="card-head"><h2>Java or JavaScript?</h2><p className="quiet">Every stop, build and test comes in both. Switch whenever you like: each language keeps its own code, and your score counts once.</p></div>
      <LanguageSwitch language={language} light />
      <p className="quiet">New to both? Do the first two modules of <Link to="/map/spring">Spring Boot</Link> or <Link to="/map/node">Node.js</Link> before this.</p>
    </section>
  )
}
const Limits = () => (
  <section className="card">
    <div className="card-head"><h2>What it can’t teach</h2></div>
    <p className="quiet">You’ll write code that survives new wishes, and you’ll be able to explain why. What no course can give you is a system that real people lean on every day. So put one of these projects online and let somebody use it.</p>
  </section>
)

const Book = ({ line, progress }) => {
  const [solved, all] = [solvedIn(line, progress), incidentsOf(line).length]
  return (
    <section className="card">
      <div className="card-head"><h2>Your error book</h2><p className="quiet">Every module has an incident: a broken server and its log. What you solve goes into your book.</p></div>
      <Meter value={solved / all} label={`${solved} of ${all} incidents solved`} />
      <p className="quiet">{solved} of {all} incidents solved.</p>
      <Link className="btn btn-line" to="/errors">Open my error book</Link>
    </section>
  )
}

export default function MapPage() {
  const { line: chosen } = useParams()
  const progress = useProgress()
  const { daily } = progress
  const line = lineOf(chosen ?? suggest(progress)?.line ?? 'sql')
  if (!line) return <NotFound />

  const { train, finished } = summary(progress)
  const today = dailyLevel(DAILY_POOL)
  const jobs = todaysJobs(progress)
  const score = courseScore(line, progress)
  const built = line.modules.filter(m => progress.builds[m.build.id]).length
  const project = projectOf(line.id, progress)
  const toNextCar = train.cars < 5 ? 8 - (finished % 8) : 0
  return (
    <div className="map-page" data-line={line.id}>
      <nav className="regions" aria-label="Lines">
        {LINES.map(l => {
          const points = courseScore(l, progress)
          return (
            <Link key={l.id} to={`/map/${l.id}`} data-line={l.id} aria-current={l.id === line.id ? 'page' : undefined}>
              <Bullet line={l.id} />
              <span><b>{l.name}</b><Meter value={points / 100} label={`Course score, ${points} of 100`} /></span>
            </Link>
          )
        })}
      </nav>

      <header className="map-hero">
        <Crossing line={line.id} view="0 90 1200 330">
          <div className="map-name">
            <h1>{line.name}</h1>
            <p>{line.about}</p>
          </div>
        </Crossing>
      </header>

      <div className="map-body">
        <div className="map-main">
          <Modules key={line.id} line={line} />
          {line.soon && <Soon soon={line.soon} />}
        </div>
        <aside className="map-side">
          {line.languages && <Languages />}
          <section className="card card-course">
            <div className="course-score" role="img" aria-label={`Your course score is ${score} of 100`} style={{ '--score': score }}><b>{score}</b></div>
            <div><h2>Your course score</h2><p className="quiet">{line.modules.length > 1 ? `Half comes from your ${line.modules.length} builds, half from your ${line.modules.length} module tests.` : 'Half comes from the build, half from the module test.'}</p></div>
          </section>
          <section className="card">
            {line.own
              ? <div className="card-head"><h2>My projects</h2><p className="quiet">Each module ends with a program of its own, for you to keep and to show.</p></div>
              : <div className="card-head"><h2>{line.project.name}</h2><p className="quiet">{line.project.about}</p></div>}
            <Meter value={built / line.modules.length} label={`${built} of ${line.modules.length} builds done`} />
            <p className="quiet">{built} of {line.modules.length} builds done{project.repo ? ', and it’s on GitHub.' : '.'}</p>
            <Link className="btn btn-line" to={`/project/${line.id}`}>{line.own ? 'Open my projects' : 'Open my project'}</Link>
          </section>
          {FAULTY.includes(line) && <Book line={line} progress={progress} />}
          {line.languages && <Limits />}
          <section className="card">
            <div className="card-head"><h2>Today’s jobs</h2><p className="quiet">{jobs.every(j => j.claimed) ? 'All done. New jobs arrive tomorrow.' : <>Finish all three for <Coin size={16} /> {COINS.allJobs} extra.</>}</p></div>
            <Jobs />
          </section>
          <section className="card">
            <div className="card-head"><h2>Today’s service</h2><p className="quiet">{daily === dayKey() ? 'Finished. See you tomorrow.' : `A stop picked for today, with ${DAILY_BONUS} extra XP.`}</p></div>
            <Link className="service" to={`/play/${today.id}?daily`}><Bullet line={today.line} /><b>{today.title}</b></Link>
          </section>
          <section className="card card-train">
            <TrainArt train={{ ...train, cars: Math.min(train.cars, 3) }} label="Your train" />
            <div><h2>Your train</h2><p className="quiet">{toNextCar ? `Finish ${toNextCar} more ${toNextCar === 1 ? 'stop' : 'stops'} to couple on another carriage.` : 'All five carriages are coupled on.'}</p></div>
            <Link className="btn btn-quiet" to="/depot">Visit the depot</Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
