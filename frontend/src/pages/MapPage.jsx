import { Link } from 'react-router-dom'
import LineList from '../components/LineList.jsx'
import NetworkMap from '../components/NetworkMap.jsx'
import { Bullet } from '../components/Bits.jsx'
import { ALL_LEVELS, LINES } from '../content/lines.js'
import { dailyLevel, dayKey } from '../game/rules.js'
import { DAILY_BONUS, useProgress } from '../game/store.js'
import { suggestStop } from './Home.jsx'

export default function MapPage() {
  const { done, daily } = useProgress()
  const next = suggestStop(done)
  const today = dailyLevel(ALL_LEVELS)
  const dailyDone = daily === dayKey()
  return (
    <div className="map-page">
      <h1 className="sr-only">Network map</h1>
      <div className="map-top">
        {next && (
          <Link className="next-card" data-line={next.line} to={`/play/${next.id}`}>
            <Bullet line={next.line} size="l" />
            <span><small>Your next stop</small><b>{next.title}</b></span>
            <span className="btn btn-main">{done[next.id] ? 'Replay' : 'Go'}</span>
          </Link>
        )}
        <Link className="daily-card" to={`/play/${today.id}?daily`}>
          <Bullet line={today.line} />
          <span><small>{dailyDone ? 'Today’s service, finished' : `Today’s service, worth ${DAILY_BONUS} extra XP`}</small><b>{today.title}</b></span>
        </Link>
      </div>
      <NetworkMap />
      <div className="line-lists">{LINES.map(l => <LineList key={l.id} line={l} />)}</div>
    </div>
  )
}
