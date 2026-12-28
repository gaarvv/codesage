import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { levelById, moduleById } from '../content/lines.js'
import { canSignIn, useAccount } from '../game/account.js'
import { useProgress, spendSpares } from '../game/store.js'
import SignIn from './SignIn.jsx'
import You, { days, JobDot, PAGES } from './You.jsx'

/** Lessons and builds have a bar of their own, with a menu that leads everywhere else. */
function hasOwnBar(path) {
  const [, page, id] = path.split('/')
  return Boolean(page === 'play' ? levelById(id) : page === 'build' && moduleById(id))
}

export default function Shell({ children }) {
  const { theme } = useProgress()
  const account = useAccount()
  const bare = hasOwnBar(useLocation().pathname)
  const [spared, setSpared] = useState(0)

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme
  }, [theme])
  // Another device may have played yesterday, so hear from the account first.
  const ready = account.checked || !canSignIn
  useEffect(() => { if (ready) setSpared(n => n || spendSpares()) }, [ready])

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      {!bare && (
        <header className="topbar">
          <Link to="/" className="logo" aria-label="CodeSage home"><img src="/favicon.svg" width="36" height="36" alt="" /><span>CodeSage</span></Link>
          <nav className="tabbar" aria-label="Main">
            {PAGES.map(([to, name, Icon]) => <NavLink key={to} to={to}><Icon size={22} />{name}{to === '/map' && <JobDot />}</NavLink>)}
          </nav>
          <You />
        </header>
      )}
      {spared > 0 && !bare && <p className="spare-note" role="status">You missed {days(spared)}, but {spared === 1 ? 'a spare ticket' : 'your spare tickets'} kept your streak alive. <button onClick={() => setSpared(-1)}>Close</button></p>}
      <main id="main" tabIndex={-1}>{children}</main>
      {canSignIn && <SignIn />}
    </>
  )
}
