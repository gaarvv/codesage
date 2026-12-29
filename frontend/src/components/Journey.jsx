import { Link } from 'react-router-dom'
import { REGIONS } from '../content/regions.js'
import { levelById, stepsOf } from '../content/lines.js'
import { summary, useProgress } from '../game/store.js'
import { Stars } from './Bits.jsx'
import { Alarm, Spanner } from './Icons.jsx'
import { isDone } from './Lesson.jsx'
import { Blossom, Block, Boat, Cloud, House, Lamp, Lookout, Mushroom, Oak, Peak, Pine, Semaphore, Sheep, SignalBox, Station, WaterTower } from './Props.jsx'
import TrainArt from './TrainArt.jsx'

const ROW = 138
const TOP = 78
const SWING = [26, 40, 60, 72, 60, 40] // how far across each stop sits, in percent
const acrossOf = i => SWING[i % SWING.length]

// What stands beside the track in each country, on the side away from the label.
const PROPS = {
  sql: [<Boat s={1.5} />, <House s={1.3} />, <Boat s={1.2} hull="#15454f" sail="#ffd45e" />, <House s={1.2} roof="#1f6f7b" />, <Boat s={1.7} />],
  postgres: [<Pine s={1.2} fill="#34549f" dark="#1b3273" />, <Peak w={170} h={130} fill="#6684c9" />, <Sheep s={1.7} />, <Peak w={130} h={96} fill="#9db4e2" />, <Pine s={1} fill="#1b3273" dark="#1b3273" />],
  mongo: [<Pine s={1.4} fill="#2d7a4d" dark="#143f2d" />, <Oak s={1.3} fill="#e0a13a" light="#ffe08a" />, <Mushroom s={2.2} />, <Lookout s={0.9} />, <Oak s={1.2} fill="#d9772f" light="#ffc27a" />],
  node: [<Block w={64} h={112} fill="#33225f" glow="#ffd27a" />, <Lamp s={1.5} />, <Block w={52} h={92} fill="#553486" glow="#ffd27a" step />, <Block w={78} h={78} fill="#1c143f" glow="#ffe3a6" />, <Lamp s={1.4} />],
  spring: [<Blossom s={1.15} />, <House s={1.3} roof="#5c3b3b" />, <Blossom s={0.9} fill="#f6a7c4" deep="#e77aa6" />, <Cloud s={0.9} opacity={0.9} />, <Blossom s={1.05} />],
  design: [<Semaphore s={1} go />, <WaterTower s={0.95} />, <Semaphore s={0.85} />, <SignalBox s={0.85} />, <Semaphore s={1} />],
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

const FLAG = <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true"><path d="M5 21V4h13l-2.500 4.500L18 13H7.500" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>

/** What stands under a step's name: stars, a score, or what it's worth. */
function Mark({ step, progress, isNext }) {
  if (step.type === 'stop') {
    const result = progress.done[step.id]
    const { xp } = levelById(step.id)
    return result ? <Stars count={result.stars} size={19} /> : <small>{isNext ? `Your next stop, ${xp} XP` : `${xp} XP`}</small>
  }
  const best = (step.type === 'build' ? progress.builds : progress.tests)[step.id]?.best
  return <small>{best === undefined ? (step.type === 'build' ? 'Build, up to 100 points' : '70 points pass the module') : `${best} of 100`}</small>
}

/** One module as a winding track: its stops, the build, and the test at the end. */
export default function Journey({ line, module, next }) {
  const progress = useProgress()
  const { train } = summary(progress)
  const c = REGIONS[line.id]
  const steps = stepsOf(module)
  const stops = steps.map((step, i) => ({ step, last: step.type === 'test', x: step.type === 'test' ? 50 : acrossOf(i + module.number), y: TOP + i * ROW + (step.type === 'test' ? 24 : 0) }))
  const height = stops.at(-1).y + 150
  const points = stops.map(s => [s.x, s.y])
  const at = stops.findIndex(s => s.step.id === next?.id)
  const reached = at >= 0 ? at : stops.findLastIndex(s => isDone(s.step, progress))

  return (
    <div className="journey" style={{ height }}>
      <svg className="journey-track" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="track-bed" d={track(points)} />
        <path className="track-ties" d={track(points)} />
        {reached > 0 && <path className="track-done" d={track(points.slice(0, reached + 1))} />}
      </svg>
      <ol>
        {stops.map(({ step, last, x, y }, i) => {
          const isNext = step.id === next?.id
          const side = x < 50 ? 'right' : 'left'
          return (
            <li key={step.id} className={`stop is-${last ? 'boss' : side} is-${step.type}${isDone(step, progress) ? ' is-done' : ''}${isNext ? ' is-next' : ''}${step.incident ? ' is-incident' : ''}`} style={{ '--x': `${x}%`, top: y }}>
              {/* Beside a build there's no room: the station stands right below it. */}
              {step.type === 'stop' && <svg className="stop-prop" viewBox="-90 -130 180 134" aria-hidden="true">{PROPS[line.id][(i + module.number) % 5]}</svg>}
              {last && <svg className="stop-station" viewBox="-110 -160 220 164" aria-hidden="true"><Station s={1.5} wall={c.cream} roof={c.accent} trim={line.id === 'node' ? '#33225f' : c.ground} /></svg>}
              {isNext && <TrainArt train={{ ...train, cars: Math.min(train.cars, 2) }} className="stop-train" />}
              <Link to={step.to}>
                <span className="stop-dot">{last ? FLAG : step.type === 'build' ? <Spanner size={34} /> : step.incident ? <Alarm size={34} /> : i + 1}</span>
                <span className="stop-text">
                  <b>{last ? 'Module test' : step.name}</b>
                  <span>{last ? 'Five questions and two pieces of code' : step.title}</span>
                  <Mark step={step} progress={progress} isNext={isNext} />
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
