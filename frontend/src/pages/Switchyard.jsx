import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bullet } from '../components/Bits.jsx'
import { TrainGroup, trainLength } from '../components/TrainArt.jsx'
import { SHIFTS } from '../content/arcade.js'
import { shuffle } from '../game/rules.js'
import { play } from '../game/sound.js'
import { finishGame, useProgress } from '../game/store.js'

const LIVES = 3
/** Seconds before a train reaches the points. It gets quicker, but never frantic. */
const secondsFor = routed => Math.max(4.5, 10 - routed * 0.25)
// The first two shifts are the easiest ones, so nobody is thrown in at the deep end.
const roster = () => { const [a, b, ...rest] = SHIFTS; return [a, b, ...shuffle(rest)].map(s => ({ ...s, loads: shuffle(s.loads) })) }

export default function Switchyard() {
  const { best, train } = useProgress()
  const [phase, setPhase] = useState('ready') // ready | brief | roll | routed | wrong | over
  const [clock, setClock] = useState(true)
  const [shifts, setShifts] = useState([])
  const [at, setAt] = useState({ shift: 0, load: 0 })
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(LIVES)
  const [picked, setPicked] = useState(null)
  const [travelled, setTravelled] = useState(0)
  const [outcome, setOutcome] = useState(null)
  const onward = useRef(null)

  const shift = shifts[at.shift]
  const [load, right] = shift?.loads[at.load] ?? []

  const start = timed => {
    setClock(timed); setShifts(roster()); setAt({ shift: 0, load: 0 }); setScore(0); setLives(LIVES); setPicked(null); setOutcome(null); setTravelled(0)
    setPhase('brief')
  }

  const choose = useCallback(lane => {
    if (phase !== 'roll') return
    setPicked(lane)
    if (lane === right) {
      play('right'); setScore(s => s + 1); setPhase('routed')
    } else {
      play('wrong'); setLives(l => l - 1); setPhase('wrong')
    }
  }, [phase, right])

  const carryOn = useCallback(() => {
    if (lives === 0) {
      setOutcome(finishGame('switch', score))
      setPhase('over')
      play('arrive')
      return
    }
    setPicked(null); setTravelled(0)
    if (at.load + 1 < shift.loads.length) { setAt({ ...at, load: at.load + 1 }); setPhase('roll'); return }
    if (at.shift + 1 === shifts.length) setShifts([...shifts, ...roster()])
    setAt({ shift: at.shift + 1, load: 0 }); setPhase('brief')
  }, [lives, score, at, shift, shifts])

  // The train rolls towards the points. Reaching them undecided counts as a mistake.
  useEffect(() => {
    if (phase !== 'roll') return
    const began = performance.now()
    const limit = (clock ? secondsFor(score) : 2) * 1000
    const timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - began) / limit)
      setTravelled(clock ? t : t * 0.8)
      if (t === 1) { clearInterval(timer); if (clock) choose(-1) }
    }, 40)
    return () => clearInterval(timer)
  }, [phase, clock, score, choose])

  useEffect(() => {
    if (phase !== 'routed') return
    const timer = setTimeout(carryOn, 750)
    return () => clearTimeout(timer)
  }, [phase, carryOn])
  useEffect(() => { if (phase === 'brief' || phase === 'wrong') onward.current?.focus() }, [phase])
  useEffect(() => {
    const press = e => { if (['1', '2', '3'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) choose(Number(e.key) - 1) }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [choose])

  if (phase === 'ready') {
    return (
      <section className="game game-intro">
        <h1>Switchyard</h1>
        <p>Trains roll in from the left. Read what each one carries and send it down the right track before it reaches the points. You have three signals, and each mistake turns one red. Click a track, or press 1, 2 or 3.</p>
        <div className="actions"><button className="btn btn-main btn-big" onClick={() => start(true)}>Start</button><button className="btn btn-quiet" onClick={() => start(false)}>Play without the clock</button><Link className="btn btn-quiet" to="/arcade">Back to the arcade</Link></div>
      </section>
    )
  }

  if (phase === 'over') {
    return (
      <section className="game game-over">
        <h1>{score} routed</h1>
        <p>{outcome.isBest ? 'That’s your best run yet.' : `Your best is ${best.switch}.`} {outcome.gained > 0 && `You earned ${outcome.gained} XP.`}</p>
        <div className="actions"><button className="btn btn-main btn-big" onClick={() => start(clock)}>Play again</button><Link className="btn btn-quiet" to="/arcade">Back to the arcade</Link></div>
      </section>
    )
  }

  const lane = phase === 'routed' ? right : null
  return (
    <section className="game switchyard" data-line={shift.line}>
      <div className="ordering-top">
        <span>Shift {at.shift + 1}</span>
        <span className="signals" role="img" aria-label={`${lives} of ${LIVES} signals left`}>{Array.from({ length: LIVES }, (_, i) => <i key={i} data-on={i < lives} />)}</span>
        <span className="rush-score" aria-label={`${score} routed`}>{score}</span>
      </div>
      <div className="yard-ask"><Bullet line={shift.line} /><p>{shift.ask}</p></div>
      <h1 className="yard-load" aria-live="assertive">{phase === 'brief' ? 'Look at the three tracks first' : load}</h1>
      <div className="yard">
        <svg className="yard-track" viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true">
          {[50, 150, 250].map((y, i) => <path key={y} data-on={lane === i || undefined} d={`M0 150H44C52 150 50 ${y} 58 ${y}H100`} />)}
        </svg>
        <svg className="yard-train" viewBox={`0 -100 ${trainLength({ ...train, cars: 0 })} 102`} data-phase={phase} style={lane === null ? { left: `${travelled * 44}%`, top: '50%' } : { left: '62%', top: `${(lane * 2 + 1) * 16.667}%` }} aria-hidden="true"><TrainGroup {...train} cars={0} /></svg>
        <div className="yard-lanes">
          {shift.lanes.map(([name], i) => (
            <button key={name} onClick={() => choose(i)} aria-disabled={phase !== 'roll'} data-state={phase === 'wrong' || phase === 'routed' ? (i === right ? 'right' : i === picked ? 'wrong' : 'rest') : undefined}><kbd aria-hidden="true">{i + 1}</kbd>{name}</button>
          ))}
        </div>
      </div>
      <div className="yard-foot" aria-live="polite">
        {phase === 'brief' && <><p>{shift.lanes.map(([name, why]) => <span key={name}><code>{name}</code> {why}.</span>)}</p><button ref={onward} className="btn btn-main btn-big" onClick={() => setPhase('roll')}>Send the first train</button></>}
        {phase === 'wrong' && <><p><b>{picked === -1 ? 'Out of time.' : 'Not that track.'}</b> <code>{shift.lanes[right][0]}</code> {shift.lanes[right][1]}.</p><button ref={onward} className="btn btn-main btn-big" onClick={carryOn}>{lives ? 'Carry on' : 'See your score'}</button></>}
      </div>
    </section>
  )
}
