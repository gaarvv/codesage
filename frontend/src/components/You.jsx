import { Link } from 'react-router-dom'
import { canSignIn, useAccount } from '../game/account.js'
import { dayKey, rankFor } from '../game/rules.js'
import { setTheme, summary, todaysJobs, toggleSound, useProgress } from '../game/store.js'
import { Meter } from './Bits.jsx'
import { Book, Code, Coin, Flame, Gift, MapIcon, Moon, Pad, Person, SoundOff, SoundOn, Sun } from './Icons.jsx'
import { openSignIn, SAVE_STATUS } from './SignIn.jsx'

export const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

export const PAGES = [['/map', 'Map', MapIcon], ['/arcade', 'Arcade', Pad], ['/depot', 'Depot', Gift], ['/sandbox', 'Sandbox', Code], ['/logbook', 'Logbook', Book]]

/** The dot on the map's name, when there's something to collect. */
export function JobDot() {
  return todaysJobs(useProgress()).some(j => j.ready && !j.claimed) && <span className="tab-dot"><span className="sr-only">A job is ready to collect</span></span>
}

/** What you have earned, sound, theme and account: at the end of the bar, or in the menu of a lesson. */
export default function You({ onLeave }) {
  const progress = useProgress()
  const account = useAccount()
  const { streak } = summary(progress)
  const rank = rankFor(progress.xp)
  const dark = (progress.theme ?? document.documentElement.dataset.theme) === 'dark'
  return (
    <div className="topbar-status">
      <Link to="/logbook" className="hud hud-streak" data-on={progress.days.includes(dayKey())} aria-label={`${days(streak)} in a row`}><Flame size={22} />{streak}</Link>
      <Link to="/depot" className="hud" aria-label={`${progress.coins} coins. Spend them at the depot`}><Coin size={22} />{progress.coins}</Link>
      <Link to="/logbook" className="hud hud-rank" aria-label={`${rank.name}, ${progress.xp} XP`}>
        <span>{rank.name}</span>
        <span>{progress.xp} XP</span>
        <Meter value={rank.progress} label="Progress to next rank" />
      </Link>
      <button className="icon-btn" onClick={toggleSound} aria-pressed={progress.sound} aria-label="Sound">{progress.sound ? <SoundOn /> : <SoundOff />}</button>
      <button className="icon-btn" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>{dark ? <Sun /> : <Moon />}</button>
      {canSignIn && (account.status === 'in'
        ? <Link to="/logbook#account" className="account-link" data-save={account.save} aria-label={`Your account, ${account.name}. ${SAVE_STATUS[account.save]}`}>{[...account.name][0].toUpperCase()}</Link>
        : <button className="account-btn" onClick={() => { onLeave?.(); openSignIn() }}><Person /><span>{account.status === 'expired' ? 'Sign in again' : 'Save my progress'}</span></button>)}
    </div>
  )
}
