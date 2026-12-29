import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { canSignIn, deleteAccount, erase, signOut, useAccount } from '../game/account.js'
import { Trouble } from '../game/sync.js'
import { openSignIn, SAVE_STATUS } from './SignIn.jsx'

/** Runs something that can fail, and keeps what to tell the learner. */
function useTask(job) {
  const [state, setState] = useState({})
  const run = async () => {
    setState({ busy: true })
    try { await job(); setState({}) } catch (error) {
      setState({ problem: error instanceof Trouble ? error.message : 'Something went wrong. Try again in a moment.' })
    }
  }
  return { ...state, run }
}

/** A button that asks before it does something for good. */
function Confirm({ action, title, children, onConfirm }) {
  const dialog = useRef(null)
  const task = useTask(async () => { await onConfirm(); dialog.current?.close() })
  return (
    <>
      <button className="btn btn-quiet" onClick={() => dialog.current.showModal()}>{action}</button>
      <dialog ref={dialog} aria-label={title}>
        <h2>{title}</h2>
        <p>{children}</p>
        {task.problem && <p className="problem" role="alert">{task.problem}</p>}
        <div className="actions">
          <button className="btn btn-danger" disabled={task.busy} onClick={task.run}>{action}</button>
          <button className="btn btn-quiet" onClick={() => dialog.current.close()}>Keep it</button>
        </div>
      </dialog>
    </>
  )
}

const ERASED = {
  guest: 'It can’t be undone.',
  in: 'It’s removed from your account and all your devices, and it can’t be undone.',
  expired: 'It’s removed from this browser only. Your account keeps what it saved before you were signed out.',
}

/** The end of the profile page: where progress is kept, and how to remove it. */
export default function Account() {
  const { status, name, save } = useAccount()
  const { hash } = useLocation()
  const heading = useRef(null)
  const leaving = useTask(async () => { await signOut(); heading.current.focus() })
  useEffect(() => { if (hash === '#account') heading.current.scrollIntoView({ block: 'center' }) }, [hash])

  return (
    <section className="log-account" aria-labelledby="account">
      <h2 id="account" ref={heading} tabIndex={-1}>{status === 'in' ? `Signed in as ${name}` : 'Your progress'}</h2>
      {status === 'in' && <p><b role="status" data-save={save}>{SAVE_STATUS[save]}.</b> Signing out clears this browser, and your account keeps everything.</p>}
      {status === 'expired' && <p>You were signed out, {name}. What you’ve played since then is only in this browser.</p>}
      {status === 'guest' && <p>Your progress is saved in this browser only. Clearing site data removes it{canSignIn ? ', unless you sign in to keep it' : ''}.</p>}
      {leaving.problem && <p className="problem" role="alert">You’re still signed in, because your progress isn’t saved yet. {leaving.problem}</p>}
      <div className="actions">
        {canSignIn && status !== 'in' && <button className="btn btn-main" onClick={openSignIn}>{status === 'expired' ? 'Sign in again' : 'Save my progress'}</button>}
        {status === 'in' && <button className="btn btn-quiet" disabled={leaving.busy} onClick={leaving.run}>{leaving.busy ? 'Signing out…' : 'Sign out'}</button>}
        <Confirm key={status} action="Erase my progress" title="Erase all progress?" onConfirm={erase}>This removes your XP, coins, stars, stamps, streak, train and saved code. {ERASED[status]}</Confirm>
        {status === 'in' && <Confirm action="Delete my account" title="Delete your account?" onConfirm={deleteAccount}>This removes your name and saved progress from CodeSage and signs you out everywhere. It can’t be undone. This browser keeps its copy, so you can play on without an account.</Confirm>}
      </div>
    </section>
  )
}
