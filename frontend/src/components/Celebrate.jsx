import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { lineOf, nextOnLine } from '../content/lines.js'
import { canSignIn, useAccount } from '../game/account.js'
import { summary, todaysJobs, useProgress } from '../game/store.js'
import { Rich } from './Bits.jsx'
import { Coin, Star } from './Icons.jsx'
import Jobs from './Jobs.jsx'
import { Crossing } from './Rails.jsx'
import { openSignIn } from './SignIn.jsx'

const PAPER = ['#f5b301', '#e4472e', '#2563c9', '#12925a', '#c2307a', '#ffffff']

const Confetti = () => (
  <div className="confetti" aria-hidden="true">
    {Array.from({ length: 34 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: PAPER[i % PAPER.length], animationDelay: `${(i % 9) * 70}ms`, '--spin': `${(i % 2 ? 1 : -1) * (300 + ((i * 53) % 400))}deg`, '--drift': `${((i * 29) % 80) - 40}px` }} />)}
  </div>
)

/** Shown when a stop is finished: what you earned, what you learned, and where to go next. */
export default function Celebrate({ level, reward, onClose }) {
  const dialog = useRef(null)
  const progress = useProgress()
  const account = useAccount()
  const firstStop = canSignIn && account.status === 'guest' && summary(progress).finished === 1
  const jobsReady = todaysJobs(progress).some(j => j.ready && !j.claimed)
  const next = nextOnLine(level)
  const line = lineOf(level.line)
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal() }, [])

  const news = [
    reward.rank && <>You’ve been promoted to <b>{reward.rank}</b>.</>,
    reward.newCar && <>Your train has grown. A new carriage has been coupled on.</>,
    reward.livery && <>You’ve won a livery: <b>{reward.livery.name}</b>. It’s waiting at the <Link to="/depot">depot</Link>.</>,
    ...reward.stamps.map(s => <>New stamp in your logbook: <b>{s.name}</b>.</>),
  ].filter(Boolean)

  return (
    <dialog ref={dialog} className="celebrate" data-line={level.line} onClose={onClose} aria-labelledby="done-title">
      <Crossing line={level.line} view="150 130 900 290" />
      <Confetti />
      <div className="celebrate-stars" role="img" aria-label={`${reward.stars} of 3 stars`}>{[1, 2, 3].map(n => <span key={n} data-on={n <= reward.stars}><Star filled size={n === 2 ? 84 : 64} /></span>)}</div>
      <div className="celebrate-body">
        <h2 id="done-title">{level.boss ? `You’ve finished the ${line.name} line` : `Arrived at ${level.name}`}</h2>
        <p className="celebrate-pay">
          {reward.gained > 0 && <span>+{reward.gained} XP{reward.bonus > 0 && ' with today’s bonus'}</span>}
          {reward.coins > 0 && <span><Coin size={24} />+{reward.coins}</span>}
          {reward.gained === 0 && reward.coins === 0 && <span>You already have these stars</span>}
        </p>
        {news.length > 0 && <ul className="celebrate-news">{news.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        <p className="celebrate-learned"><Rich>{level.takeaway}</Rich></p>
        {jobsReady && <Jobs readyOnly />}
        <div className="actions">
          {next ? <Link autoFocus className="btn btn-main btn-big" to={`/play/${next.id}`}>Next stop: {next.boss ? 'Terminus' : next.name}</Link> : <Link autoFocus className="btn btn-main btn-big" to="/map">Choose another line</Link>}
          <button className="btn btn-quiet" onClick={() => dialog.current.close()}>Look at my result</button>
        </div>
        {firstStop && <p className="celebrate-save">That’s your first stop. <button onClick={openSignIn}>Save my progress</button> to carry on from any device.</p>}
      </div>
    </dialog>
  )
}
