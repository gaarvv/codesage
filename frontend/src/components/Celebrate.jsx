import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { canSignIn, useAccount } from '../game/account.js'
import { summary, todaysJobs, useProgress } from '../game/store.js'
import { Rich } from './Bits.jsx'
import { Coin, Star } from './Icons.jsx'
import Jobs from './Jobs.jsx'
import { go } from './Lesson.jsx'
import { Crossing } from './Rails.jsx'
import { openSignIn } from './SignIn.jsx'

const PAPER = ['#f5b301', '#e4472e', '#2563c9', '#12925a', '#c2307a', '#ffffff']

const Confetti = () => (
  <div className="confetti" aria-hidden="true">
    {Array.from({ length: 34 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: PAPER[i % PAPER.length], animationDelay: `${(i % 9) * 70}ms`, '--spin': `${(i % 2 ? 1 : -1) * (300 + ((i * 53) % 400))}deg`, '--drift': `${((i * 29) % 80) - 40}px` }} />)}
  </div>
)

export const BigStars = ({ count }) => (
  <div className="celebrate-stars" role="img" aria-label={`${count} of 3 stars`}>{[1, 2, 3].map(n => <span key={n} data-on={n <= count}><Star filled size={n === 2 ? 84 : 64} /></span>)}</div>
)

/** What a reward brought besides points, one line each. */
export const News = ({ reward }) => {
  const news = [
    reward.rank && <>You’ve been promoted to <b>{reward.rank}</b>.</>,
    reward.newCar && <>Your train has grown. A new carriage has been coupled on.</>,
    reward.livery && <>You’ve won a livery: <b>{reward.livery.name}</b>. It’s waiting at the <Link to="/depot">depot</Link>.</>,
    ...reward.stamps.map(s => <>New stamp in your logbook: <b>{s.name}</b>.</>),
  ].filter(Boolean)
  return news.length > 0 && <ul className="celebrate-news">{news.map((n, i) => <li key={i}>{n}</li>)}</ul>
}

/**
 * Shown when a stop or build is finished: what you earned, what you learned, and where to go next.
 * `news` stands above what you learned. With `stayFirst`, there's still something to do here.
 */
export default function Celebrate({ line, reward, title, learned, next, news, stay = 'Look at my result', stayFirst, onClose, children }) {
  const dialog = useRef(null)
  const progress = useProgress()
  const account = useAccount()
  const firstStop = canSignIn && account.status === 'guest' && summary(progress).finished === 1
  const jobsReady = todaysJobs(progress).some(j => j.ready && !j.claimed)
  useEffect(() => {
    if (dialog.current.open) return
    dialog.current.showModal()
    dialog.current.querySelector('.actions .btn-main').focus({ preventScroll: true })
    dialog.current.scrollTop = 0 // On a small screen, opening it has scrolled to the first button already.
  }, [])
  const actions = [
    <Link key="next" className={stayFirst ? 'btn btn-quiet' : 'btn btn-main btn-big'} to={next?.to ?? '/map'}>{next ? go(next) : 'Choose another line'}</Link>,
    <button key="stay" className={stayFirst ? 'btn btn-main btn-big' : 'btn btn-quiet'} onClick={() => dialog.current.close()}>{stay}</button>,
  ]

  return (
    <dialog ref={dialog} className="celebrate" data-line={line} onClose={onClose} aria-labelledby="done-title">
      <Crossing line={line} view="150 130 900 290" />
      <Confetti />
      {children}
      <div className="celebrate-body">
        <h2 id="done-title">{title}</h2>
        <p className="celebrate-pay">
          {reward.gained > 0 && <span>+{reward.gained} XP{reward.bonus > 0 && ' with today’s bonus'}</span>}
          {reward.coins > 0 && <span><Coin size={24} />+{reward.coins}</span>}
          {reward.gained === 0 && reward.coins === 0 && <span>You’ve done this well before</span>}
        </p>
        <News reward={reward} />
        {news}
        {learned && <p className="celebrate-learned"><Rich>{learned}</Rich></p>}
        {jobsReady && <Jobs readyOnly />}
        <div className="actions">{stayFirst ? actions.toReversed() : actions}</div>
        {firstStop && <p className="celebrate-save">That’s your first stop. <button onClick={openSignIn}>Save my progress</button> to carry on from any device.</p>}
      </div>
    </dialog>
  )
}
