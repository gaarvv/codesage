import { Link, useParams } from 'react-router-dom'
import { Bullet, Meter } from '../components/Bits.jsx'
import { Coin } from '../components/Icons.jsx'
import Jobs from '../components/Jobs.jsx'
import Journey from '../components/Journey.jsx'
import { Crossing } from '../components/Rails.jsx'
import TrainArt from '../components/TrainArt.jsx'
import { ALL_LEVELS, LINES, lineOf, suggestStop } from '../content/lines.js'
import { REGIONS } from '../content/regions.js'
import { COINS, dailyLevel, dayKey } from '../game/rules.js'
import { DAILY_BONUS, summary, todaysJobs, useProgress } from '../game/store.js'
import NotFound from './NotFound.jsx'

export default function MapPage() {
  const { line: chosen } = useParams()
  const progress = useProgress()
  const { done, daily } = progress
  const next = suggestStop(done)
  const line = lineOf(chosen ?? next?.line ?? 'sql')
  if (!line) return <NotFound />

  const { train, finished } = summary(progress)
  const today = dailyLevel(ALL_LEVELS)
  const jobs = todaysJobs(progress)
  const count = l => l.levels.filter(v => done[v.id]).length
  const toNextCar = train.cars < 5 ? 8 - (finished % 8) : 0
  return (
    <div className="map-page" data-line={line.id}>
      <nav className="regions" aria-label="Lines">
        {LINES.map(l => (
          <Link key={l.id} to={`/map/${l.id}`} data-line={l.id} aria-current={l.id === line.id ? 'page' : undefined}>
            <Bullet line={l.id} />
            <span><b>{l.name}</b><Meter value={count(l) / l.levels.length} label={`${count(l)} of ${l.levels.length} stops finished`} /></span>
          </Link>
        ))}
      </nav>

      <header className="map-hero">
        <Crossing line={line.id} view="0 90 1200 330">
          <div className="map-name">
            <h1>{REGIONS[line.id].name}</h1>
            <p>{line.about}</p>
          </div>
        </Crossing>
      </header>

      <div className="map-body">
        <Journey key={line.id} line={line} />
        <aside className="map-side">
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
