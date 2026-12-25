import { useEffect } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { rankFor } from '../game/rules.js'
import { setTheme, summary, toggleSound, useProgress } from '../game/store.js'
import { Meter } from './Bits.jsx'
import { Flame, Moon, SoundOff, SoundOn, Sun } from './Icons.jsx'

const PAGES = [['/map', 'Map'], ['/arcade', 'Arcade'], ['/sandbox', 'Sandbox'], ['/logbook', 'Logbook']]

function Logo() {
  return (
    <Link to="/" className="logo">
      <svg viewBox="0 0 64 40" width="42" height="26" aria-hidden="true">
        <path d="M2 32h16L40 8h22" fill="none" stroke="var(--line-sql)" strokeWidth="9" />
        <circle cx="29" cy="20" r="8.500" fill="#fff" stroke="var(--sign)" strokeWidth="5" />
      </svg>
      CodeSage
    </Link>
  )
}

export default function Shell({ children }) {
  const progress = useProgress()
  const { streak } = summary(progress)
  const rank = rankFor(progress.xp)
  const dark = (progress.theme ?? document.documentElement.dataset.theme) === 'dark'

  useEffect(() => {
    if (progress.theme) document.documentElement.dataset.theme = progress.theme
  }, [progress.theme])

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Logo />
        <nav aria-label="Main">
          {PAGES.map(([to, name]) => <NavLink key={to} to={to}>{name}</NavLink>)}
        </nav>
        <div className="topbar-status">
          {streak > 0 && (
            <span className="streak" title={`${streak} days in a row`}><Flame size={18} />{streak}<span className="sr-only"> day streak</span></span>
          )}
          <Link to="/logbook" className="rank" aria-label={`${rank.name}, ${progress.xp} XP. Open your logbook`}>
            <span>{rank.name}</span>
            <span className="rank-xp">{progress.xp} XP</span>
            <Meter value={rank.progress} label="Progress to next rank" />
          </Link>
          <button className="icon-btn" onClick={toggleSound} aria-pressed={progress.sound} aria-label="Sound">
            {progress.sound ? <SoundOn /> : <SoundOff />}
          </button>
          <button className="icon-btn" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
    </>
  )
}
