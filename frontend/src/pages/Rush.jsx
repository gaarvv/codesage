import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bullet, Rich } from '../components/Bits.jsx'
import { CodeBlock } from '../components/Code.jsx'
import { QUESTIONS } from '../content/arcade.js'
import { kindOf } from '../content/lines.js'
import { shuffle } from '../game/rules.js'
import { play } from '../game/sound.js'
import { finishGame, useProgress } from '../game/store.js'

const SECONDS = 60
const PENALTY = 3
const deal = () => shuffle(QUESTIONS).map(q => ({ ...q, right: q.options[0], options: shuffle(q.options) }))

export default function Rush() {
  const { best } = useProgress()
  const [phase, setPhase] = useState('ready') // ready | play | over
  const [deck, setDeck] = useState([])
  const [at, setAt] = useState(0)
  const [left, setLeft] = useState(SECONDS)
  const [score, setScore] = useState(0)
  const [run, setRun] = useState(0)
  const [picked, setPicked] = useState(null)
  const [missed, setMissed] = useState([])
  const [outcome, setOutcome] = useState(null)
  const endsAt = useRef(0)
  const q = deck[at]

  const start = () => {
    setDeck(deal()); setAt(0); setScore(0); setRun(0); setMissed([]); setPicked(null); setOutcome(null)
    setLeft(SECONDS)
    endsAt.current = Date.now() + SECONDS * 1000
    setPhase('play')
  }

  useEffect(() => {
    if (phase !== 'play') return
    const timer = setInterval(() => {
      const now = Math.max(0, (endsAt.current - Date.now()) / 1000)
      setLeft(now)
      if (now === 0) setPhase('over')
    }, 100)
    return () => clearInterval(timer)
  }, [phase])

  const recorded = useRef(false)
  useEffect(() => {
    if (phase === 'play') recorded.current = false
    if (phase === 'over' && !recorded.current) {
      recorded.current = true
      setOutcome(finishGame('rush', score))
      play('arrive')
    }
  }, [phase, score])

  const answer = useCallback(option => {
    if (phase !== 'play' || picked !== null) return
    setPicked(option)
    const right = option === q.right
    play(right ? 'right' : 'wrong')
    if (right) {
      setScore(s => s + 100 + Math.min(run, 5) * 20)
      setRun(r => r + 1)
    } else {
      setRun(0)
      setMissed(m => [...m, q])
      endsAt.current -= PENALTY * 1000
    }
  }, [phase, picked, q, run])

  // Show the answer briefly: longer after a mistake, so there's time to read why.
  useEffect(() => {
    if (picked === null) return
    const timer = setTimeout(() => {
      setPicked(null)
      if (at + 1 < deck.length) setAt(at + 1)
      else setPhase('over')
    }, picked === q.right ? 450 : 1900)
    return () => clearTimeout(timer)
  }, [picked, at, deck, q])

  useEffect(() => {
    const press = e => {
      const i = Number(e.key) - 1
      if (phase === 'play' && q?.options[i] && !e.ctrlKey && !e.metaKey && !e.altKey) answer(q.options[i])
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [phase, q, answer])

  if (phase === 'ready') {
    return (
      <section className="game game-intro">
        <h1>Signal Rush</h1>
        <p>You have 60 seconds. Answers in a row are worth more, and a wrong one costs 3 seconds. Use the mouse or keys 1 to 4.</p>
        <div className="actions"><button className="btn btn-main" onClick={start}>Start the clock</button><Link className="btn btn-quiet" to="/arcade">Back to the arcade</Link></div>
      </section>
    )
  }

  if (phase === 'over') {
    return (
      <section className="game game-over">
        <h1>{score.toLocaleString('en')} points</h1>
        <p>{outcome?.isBest ? 'That’s your best score yet.' : `Your best is ${best.rush.toLocaleString('en')}.`} {outcome?.gained > 0 && `You earned ${outcome.gained} XP.`}</p>
        <div className="actions"><button className="btn btn-main" onClick={start}>Play again</button><Link className="btn btn-quiet" to="/arcade">Back to the arcade</Link></div>
        {missed.length > 0 && (
          <div className="missed">
            <h2>Worth another look</h2>
            <ul>{missed.map(m => <li key={m.q}><Bullet line={m.line} size="s" /><div><b>{m.q}</b><p><strong><Rich>{m.right}</Rich>.</strong> <Rich>{m.why}</Rich></p></div></li>)}</ul>
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="game rush" data-line={q.line}>
      <div className="rush-top">
        <span className="rush-time" role="timer" data-low={left < 10}>{Math.ceil(left)}</span>
        <span className="rush-bar" aria-hidden="true"><span style={{ transform: `scaleX(${left / SECONDS})` }} /></span>
        <span className="rush-score">{score.toLocaleString('en')}</span>
      </div>
      <p className="rush-run">{run > 1 ? `${run} in a row` : '\u00a0'}</p>
      <div className="rush-q">
        <Bullet line={q.line} />
        <h1>{q.q}</h1>
      </div>
      {q.code && <CodeBlock kind={kindOf(q.line)}>{q.code}</CodeBlock>}
      <div className="rush-options">
        {q.options.map((o, i) => (
          <button key={o} onClick={() => answer(o)} disabled={picked !== null} data-state={picked === null ? undefined : o === q.right ? 'right' : o === picked ? 'wrong' : 'rest'}>
            <kbd aria-hidden="true">{i + 1}</kbd>{o}
          </button>
        ))}
      </div>
      <p className="rush-why" aria-live="polite">{picked !== null && picked !== q.right ? <Rich>{q.why}</Rich> : '\u00a0'}</p>
    </section>
  )
}
