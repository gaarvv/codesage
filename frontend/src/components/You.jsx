import { useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { canSignIn, useAccount } from '../game/account.js'
import { dayKey, rankFor } from '../game/rules.js'
import { setTheme, summary, todaysJobs, toggleSound, useProgress } from '../game/store.js'
import { Meter } from './Bits.jsx'
import { Book, Code, Coin, Flame, Gift, Leave, MapIcon, Moon, Pad, Person, SoundOff, SoundOn, Sun } from './Icons.jsx'
import { openSignIn, SAVE_STATUS } from './SignIn.jsx'

export const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

export const PAGES = [['/map', 'Map', MapIcon], ['/arcade', 'Arcade', Pad], ['/depot', 'Depot', Gift], ['/sandbox', 'Sandbox', Code], ['/logbook', 'Logbook', Book]]

/** The dot on the map's name, when there's something to collect. */
export function JobDot() {
  return todaysJobs(useProgress()).some(j => j.ready && !j.claimed) && <span className="tab-dot"><span className="sr-only">A job is ready to collect</span></span>
}

/** Your streak, coins and rank. */
function Earned() {
  const progress = useProgress()
  const { streak } = summary(progress)
  const rank = rankFor(progress.xp)
  return (
    <>
      <Link to="/logbook" className="hud hud-streak" data-on={progress.days.includes(dayKey())} aria-label={`${days(streak)} in a row`}><Flame size={22} />{streak}</Link>
      <Link to="/depot" className="hud" aria-label={`${progress.coins} coins. Spend them at the depot`}><Coin size={22} />{progress.coins}</Link>
      <Link to="/logbook" className="hud hud-rank" aria-label={`${rank.name}, ${progress.xp} XP`}>
        <span>{rank.name}</span>
        <span>{progress.xp} XP</span>
        <Meter value={rank.progress} label="Progress to next rank" />
      </Link>
    </>
  )
}

const signInWord = status => (status === 'expired' ? 'Sign in again' : 'Save my progress')

/** You, at the top right of every page: a picture that opens what you've earned, your account and your settings. */
export function Profile() {
  const { sound, theme } = useProgress()
  const { status, name, save } = useAccount()
  const id = useId()
  const panel = useRef(null)
  const inside = status === 'in'
  const dark = (theme ?? document.documentElement.dataset.theme) === 'dark'
  const picture = inside ? [...name][0].toUpperCase() : <Person size={22} />
  const close = () => panel.current.hidePopover()
  return (
    <div className="profile">
      <button className="avatar" popoverTarget={id} data-save={inside ? save : undefined} aria-label={inside ? `Your profile, ${name}. ${SAVE_STATUS[save]}` : 'Your profile'}>{picture}</button>
      <div ref={panel} id={id} popover="auto" className="profile-panel" role="dialog" aria-label="Your profile" onClick={e => { if (e.target.closest('a')) close() }}>
        <div className="profile-who">
          <span className="avatar" aria-hidden="true">{picture}</span>
          <p><b>{inside ? name : status === 'expired' ? 'You were signed out' : 'Not signed in'}</b><span>{inside ? SAVE_STATUS[save] : 'Your progress is only in this browser.'}</span></p>
        </div>
        {canSignIn && !inside && <button className="btn btn-main" onClick={() => { close(); openSignIn() }}>{signInWord(status)}</button>}
        <div className="profile-earned"><Earned /></div>
        <ul>
          <li><Link to="/profile"><Person />Profile and settings</Link></li>
          <li><Link to="/logbook"><Book />Logbook</Link></li>
          {inside && <li><Link to="/profile#account"><Leave />Sign out</Link></li>}
          <li><button onClick={toggleSound} aria-pressed={sound}>{sound ? <SoundOn /> : <SoundOff />}Sound<span>{sound ? 'On' : 'Off'}</span></button></li>
          <li><button onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun /> : <Moon />}{dark ? 'Use light theme' : 'Use dark theme'}</button></li>
        </ul>
      </div>
    </div>
  )
}

/** The end of the bar on every page that has no bar of its own. */
export default function You() {
  const { status } = useAccount()
  return (
    <div className="topbar-status">
      <Earned />
      {canSignIn && status !== 'in' && <button className="account-btn" onClick={openSignIn}>{signInWord(status)}</button>}
      <Profile />
    </div>
  )
}
