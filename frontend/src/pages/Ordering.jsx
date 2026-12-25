import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bullet } from '../components/Bits.jsx'
import { CodeBlock } from '../components/Code.jsx'
import { LOOPS, YARD } from '../content/arcade.js'
import { shuffle } from '../game/rules.js'
import { play } from '../game/sound.js'
import { finishGame, useProgress } from '../game/store.js'

const ROUNDS = 5
const LIVES = 3

const CONFIG = {
  loop: {
    name: 'Loop Line',
    intro: 'Read each program, then tap its messages in the order Node.js prints them. You have three signals. Each mistake turns one red.',
    ask: 'What prints, in order?',
    // Puzzles are listed from easy to hard, so keep that order after drawing five.
    deal: () => shuffle(LOOPS).slice(0, ROUNDS).sort((a, b) => LOOPS.indexOf(a) - LOOPS.indexOf(b)).map(p => ({ line: 'node', goal: null, code: p.code, answer: p.prints, why: p.why })),
  },
  yard: {
    name: 'Coupling Yard',
    intro: 'Tap the carriages in order to rebuild each query behind the engine. You have three signals. Each mistake turns one red.',
    ask: null,
    deal: () => shuffle(YARD).slice(0, ROUNDS).map(p => ({ line: p.line, goal: p.goal, code: null, answer: p.cars, why: null })),
  },
}

function scramble(answer) {
  let order
  do order = shuffle(answer.map((_, i) => i))
  while (order.every((n, i) => answer[n] === answer[i]))
  return order
}

export default function Ordering({ game }) {
  const config = CONFIG[game]
  const { best } = useProgress()
  const [rounds, setRounds] = useState(null)
  const [at, setAt] = useState(0)
  const [order, setOrder] = useState([])
  const [placed, setPlaced] = useState([])
  const [lives, setLives] = useState(LIVES)
  const [score, setScore] = useState(0)
  const [wrong, setWrong] = useState(null)
  const [outcome, setOutcome] = useState(null)
  const began = useRef(0)
  const nextButton = useRef(null)

  const round = rounds?.[at]
  const solved = round && placed.length === round.answer.length

  const open = (list, index) => {
    setAt(index)
    setOrder(scramble(list[index].answer))
    setPlaced([])
    setWrong(null)
    began.current = Date.now()
  }
  const start = () => {
    const list = config.deal()
    setRounds(list); setLives(LIVES); setScore(0); setOutcome(null)
    open(list, 0)
  }
  const end = total => { setOutcome(finishGame(game, total)); play('arrive') }

  useEffect(() => { if (solved) nextButton.current?.focus() }, [solved])

  const tap = i => {
    if (solved || outcome) return
    // Compare text, not position: identical pieces such as "}" are interchangeable.
    if (round.answer[i] === round.answer[placed.length]) {
      const now = [...placed, i]
      setPlaced(now)
      setWrong(null)
      play(now.length === round.answer.length ? 'right' : 'tap')
      if (now.length === round.answer.length) {
        const seconds = (Date.now() - began.current) / 1000
        setScore(s => s + 200 + Math.max(0, Math.round(100 - seconds * 2)))
      }
    } else {
      play('wrong')
      setWrong({ i, n: (wrong?.n ?? 0) + 1 })
      setLives(l => l - 1)
      if (lives === 1) end(score)
    }
  }
  const onward = () => (at + 1 < rounds.length ? open(rounds, at + 1) : end(score + lives * 50))

  if (!rounds) {
    return (
      <section className="game game-intro">
        <h1>{config.name}</h1>
        <p>{config.intro}</p>
        <div className="actions"><button className="btn btn-main" onClick={start}>Start</button><Link className="btn btn-quiet" to="/arcade">Back to the arcade</Link></div>
      </section>
    )
  }

  if (outcome) {
    const total = lives > 0 ? score + lives * 50 : score
    return (
      <section className="game game-over">
        <h1>{total.toLocaleString('en')} points</h1>
        <p>{lives > 0 ? 'You finished all five.' : 'All three signals are red.'} {outcome.isBest ? 'That’s your best score yet.' : `Your best is ${best[game].toLocaleString('en')}.`} {outcome.gained > 0 && `You earned ${outcome.gained} XP.`}</p>
        {lives === 0 && (
          <div className="missed">
            <h2>The right order was</h2>
            <CodeBlock kind={game === 'yard' && round.line !== 'mongo' && round.line !== 'node' ? 'sql' : 'node'}>{round.answer.join('\n')}</CodeBlock>
            {round.why && <p>{round.why}</p>}
          </div>
        )}
        <div className="actions"><button className="btn btn-main" onClick={start}>Play again</button><Link className="btn btn-quiet" to="/arcade">Back to the arcade</Link></div>
      </section>
    )
  }

  return (
    <section className={`game ordering${solved ? ' is-solved' : ''}`} data-line={round.line}>
      <div className="ordering-top">
        <span>Train {at + 1} of {rounds.length}</span>
        <span className="signals" role="img" aria-label={`${lives} of ${LIVES} signals left`}>{Array.from({ length: LIVES }, (_, i) => <i key={i} data-on={i < lives} />)}</span>
        <span className="rush-score">{score.toLocaleString('en')}</span>
      </div>
      <div className="rush-q"><Bullet line={round.line} /><h1>{round.goal ?? config.ask}</h1></div>
      {round.code && <CodeBlock kind="node">{round.code}</CodeBlock>}
      <ol className="consist" key={at} aria-label="Your train">
        <li className="loco" aria-hidden="true"><svg viewBox="0 0 70 44" width="70" height="44"><path d="M4 36V16C4 8 10 4 18 4h30c8 0 18 14 18 26v6z" /><path className="glass" d="M44 11h5c4 1 8 7 9 11H44zM12 11h9v11h-9zM27 11h9v11h-9z" /></svg></li>
        {placed.map(i => <li key={i} className="car">{round.answer[i]}</li>)}
        {Array.from({ length: round.answer.length - placed.length }, (_, i) => <li key={`gap-${i}`} className="car is-empty" aria-hidden="true" />)}
      </ol>
      {solved ? (
        <div className="solved" role="status">
          <p>{round.why ?? 'Coupled and on its way.'}</p>
          <button ref={nextButton} className="btn btn-main" onClick={onward}>{at + 1 < rounds.length ? 'Next train' : 'See your score'}</button>
        </div>
      ) : (
        <div className="siding" role="group" aria-label="Pieces to place">
          {order.filter(i => !placed.includes(i)).map(i => (
            <button key={wrong?.i === i ? `${i}-${wrong.n}` : i} className={`tile${wrong?.i === i ? ' is-wrong' : ''}`} onClick={() => tap(i)}>{round.answer[i]}</button>
          ))}
        </div>
      )}
      <p className="sr-only" aria-live="polite">{wrong ? `Not next. ${lives} signals left.` : ''}</p>
    </section>
  )
}
