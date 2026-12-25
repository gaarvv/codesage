import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { dayKey, rankFor } from '../game/rules.js'
import { setTheme, summary, todaysJobs, toggleSound, useProgress, spendSpares } from '../game/store.js'
import { Meter } from './Bits.jsx'
import { Book, Code, Coin, Flame, Gift, MapIcon, Moon, Pad, SoundOff, SoundOn, Sun } from './Icons.jsx'

const PAGES = [['/map', 'Map', MapIcon], ['/arcade', 'Arcade', Pad], ['/depot', 'Depot', Gift], ['/sandbox', 'Sandbox', Code], ['/logbook', 'Logbook', Book]]
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

export default function Shell({ children }) {
  const progress = useProgress()
  const { streak } = summary(progress)
  const rank = rankFor(progress.xp)
  const jobReady = todaysJobs(progress).some(j => j.ready && !j.claimed)
  const dark = (progress.theme ?? document.documentElement.dataset.theme) === 'dark'
  const [spared, setSpared] = useState(0)

  useEffect(() => {
    if (progress.theme) document.documentElement.dataset.theme = progress.theme
  }, [progress.theme])
  useEffect(() => { setSpared(n => n || spendSpares()) }, [])

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Link to="/" className="logo" aria-label="CodeSage home"><img src="/favicon.svg" width="36" height="36" alt="" /><span>CodeSage</span></Link>
        <nav className="tabbar" aria-label="Main">
          {PAGES.map(([to, name, Icon]) => (
            <NavLink key={to} to={to}><Icon size={22} />{name}{to === '/map' && jobReady && <span className="tab-dot"><span className="sr-only">A job is ready to collect</span></span>}</NavLink>
          ))}
        </nav>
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
        </div>
      </header>
      {spared > 0 && <p className="spare-note" role="status">You missed {days(spared)}, but {spared === 1 ? 'a spare ticket' : 'your spare tickets'} kept your streak alive. <button onClick={() => setSpared(-1)}>Close</button></p>}
      <main id="main" tabIndex={-1}>{children}</main>
    </>
  )
}
