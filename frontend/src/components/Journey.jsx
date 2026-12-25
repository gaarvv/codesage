import { Link } from 'react-router-dom'
import { REGIONS } from '../content/regions.js'
import { nextStop } from '../content/lines.js'
import { summary, useProgress } from '../game/store.js'
import { Stars } from './Bits.jsx'
import { Blossom, Block, Boat, Cloud, House, Lamp, Lookout, Mushroom, Oak, Peak, Pine, Sheep, Station } from './Props.jsx'
import TrainArt from './TrainArt.jsx'

const ROW = 132
const TOP = 84
const SWING = [26, 40, 60, 72, 60, 40] // how far across each stop sits, in percent
const acrossOf = i => SWING[i % SWING.length]

// What stands beside the track in each country, on the side away from the label.
const PROPS = {
  sql: [<Boat s={1.5} />, <House s={1.3} />, <Boat s={1.2} hull="#15454f" sail="#ffd45e" />, <House s={1.2} roof="#1f6f7b" />, <Boat s={1.7} />],
  postgres: [<Pine s={1.2} fill="#34549f" dark="#1b3273" />, <Peak w={170} h={130} fill="#6684c9" />, <Sheep s={1.7} />, <Peak w={130} h={96} fill="#9db4e2" />, <Pine s={1} fill="#1b3273" dark="#1b3273" />],
  mongo: [<Pine s={1.4} fill="#2d7a4d" dark="#143f2d" />, <Oak s={1.3} fill="#e0a13a" light="#ffe08a" />, <Mushroom s={2.2} />, <Lookout s={0.9} />, <Oak s={1.2} fill="#d9772f" light="#ffc27a" />],
  node: [<Block w={64} h={112} fill="#33225f" glow="#ffd27a" />, <Lamp s={1.5} />, <Block w={52} h={92} fill="#553486" glow="#ffd27a" step />, <Block w={78} h={78} fill="#1c143f" glow="#ffe3a6" />, <Lamp s={1.4} />],
  spring: [<Blossom s={1.15} />, <House s={1.3} roof="#5c3b3b" />, <Blossom s={0.9} fill="#f6a7c4" deep="#e77aa6" />, <Cloud s={0.9} opacity={0.9} />, <Blossom s={1.05} />],
}

/** A smooth track through every stop. x is a percentage, y is in pixels. */
function track(points) {
  return points.reduce((d, [x, y], i) => {
    if (!i) return `M${x} ${y}`
    const [px, py] = points[i - 1]
    const half = (y - py) / 2
    return `${d}C${px} ${py + half} ${x} ${y - half} ${x} ${y}`
  }, '')
}

/** One line as a winding track, from the first stop down to the terminus. */
export default function Journey({ line }) {
  const progress = useProgress()
  const { done } = progress
  const { train } = summary(progress)
  const c = REGIONS[line.id]
  const next = nextStop(line, done)
  const stops = line.levels.map((level, i) => ({ level, x: level.boss ? 50 : acrossOf(i), y: TOP + i * ROW + (level.boss ? 24 : 0) }))
  const height = stops.at(-1).y + 170
  const points = stops.map(s => [s.x, s.y])
  const reached = next ? stops.findIndex(s => s.level.id === next.id) : stops.length - 1

  return (
    <div className="journey" data-line={line.id} style={{ height }}>
      <svg className="journey-track" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="track-bed" d={track(points)} />
        <path className="track-ties" d={track(points)} />
        <path className="track-done" d={track(points.slice(0, reached + 1))} />
      </svg>
      <ol>
        {stops.map(({ level, x, y }, i) => {
          const result = done[level.id]
          const isNext = next?.id === level.id
          const side = x < 50 ? 'right' : 'left'
          return (
            <li key={level.id} className={`stop is-${level.boss ? 'boss' : side}${result ? ' is-done' : ''}${isNext ? ' is-next' : ''}`} style={{ '--x': `${x}%`, top: y }}>
              {!level.boss && <svg className="stop-prop" viewBox="-90 -130 180 134" aria-hidden="true">{PROPS[line.id][i % 5]}</svg>}
              {level.boss && <svg className="stop-station" viewBox="-110 -160 220 164" aria-hidden="true"><Station s={1.5} wall={c.cream} roof={c.accent} trim={line.id === 'node' ? '#33225f' : c.ground} /></svg>}
              {isNext && <TrainArt train={{ ...train, cars: Math.min(train.cars, 2) }} className="stop-train" />}
              <Link to={`/play/${level.id}`}>
                <span className="stop-dot">{level.boss ? <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true"><path d="M5 21V4h13l-2.500 4.500L18 13H7.500" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg> : i + 1}</span>
                <span className="stop-text">
                  <b>{level.name}</b>
                  <span>{level.title}</span>
                  {result ? <Stars count={result.stars} size={19} /> : <small>{isNext ? `Your next stop, ${level.xp} XP` : `${level.xp} XP`}</small>}
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
