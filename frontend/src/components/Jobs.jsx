import { Link } from 'react-router-dom'
import { COINS } from '../game/rules.js'
import { play } from '../game/sound.js'
import { claimJob, todaysJobs, useProgress } from '../game/store.js'
import { Meter } from './Bits.jsx'
import { Check, Coin } from './Icons.jsx'

/** Today's three jobs. With `readyOnly`, just the ones waiting to be collected. */
export default function Jobs({ readyOnly, linked = true }) {
  const jobs = todaysJobs(useProgress()).filter(j => !readyOnly || (j.ready && !j.claimed))
  const collect = id => { if (claimJob(id)) play('coin') }
  return (
    <ul className="jobs">
      {jobs.map(j => (
        <li key={j.id} data-state={j.claimed ? 'claimed' : j.ready ? 'ready' : 'open'}>
          <div>
            {linked && !j.ready ? <Link to={j.to}>{j.text}</Link> : <b>{j.text}</b>}
            {!j.ready && <span className="job-bar"><Meter value={j.have / j.goal} label={j.text} /><small>{j.have} of {j.goal}</small></span>}
          </div>
          {j.claimed ? <span className="job-done"><Check size={18} />Collected</span>
            : j.ready ? <button className="btn btn-main" onClick={() => collect(j.id)}>Collect {COINS.job}<Coin size={18} /></button>
              : <span className="job-pay"><Coin size={18} />{COINS.job}</span>}
        </li>
      ))}
    </ul>
  )
}
