import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { GOOGLE_CLIENT_ID } from '../config.js'
import { signIn, useAccount } from '../game/account.js'
import { summary, useProgress } from '../game/store.js'
import { Trouble } from '../game/sync.js'

export const SAVE_STATUS = { saved: 'All progress saved', saving: 'Saving…', stuck: 'Not saved yet. We’ll try again soon' }

let open = () => {}
/** Opens the sign-in ticket from anywhere. */
export const openSignIn = () => open()

/** Google's script loads only when someone opens the ticket, not for every visitor. */
let script
const loadGoogle = () => (script ??= new Promise((resolve, reject) => {
  const tag = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true, onload: () => resolve(window.google.accounts.id) })
  tag.onerror = () => { script = null; tag.remove(); reject(new Trouble('Google’s button didn’t load. Check your connection, or turn off your ad blocker for this site.')) }
  document.head.append(tag)
}))

let answered = () => {}
let ready = false
async function drawGoogleButton(box) {
  const google = await loadGoogle()
  if (!ready) { google.initialize({ client_id: GOOGLE_CLIENT_ID, callback: ({ credential }) => answered(credential) }); ready = true }
  const dark = document.documentElement.dataset.theme === 'dark'
  box.replaceChildren()
  google.renderButton(box, { type: 'standard', size: 'large', text: 'continue_with', theme: dark ? 'filled_black' : 'outline', width: Math.min(320, box.clientWidth), locale: 'en' })
}

const count = (n, one, many = `${one}s`) => [n, n === 1 ? one : many]

/** Signing in, drawn as a season ticket that gets the learner's name on it. */
export default function SignIn() {
  const dialog = useRef(null)
  const box = useRef(null)
  const { status, name, save } = useAccount()
  const progress = useProgress()
  const { finished, stars } = summary(progress)
  const [state, setState] = useState('idle') // idle, busy or done
  const [problem, setProblem] = useState(null)

  const attempt = useCallback(async job => {
    setProblem(null)
    try { return await job() } catch (error) {
      setState('idle')
      setProblem(error instanceof Trouble ? error.message : 'Something went wrong. Reload the page and try again.')
    }
  }, [])

  useEffect(() => {
    open = () => {
      setState('idle')
      dialog.current.showModal()
      attempt(() => drawGoogleButton(box.current))
    }
    answered = credential => {
      setState('busy')
      attempt(async () => { await signIn(credential); setState('done') })
    }
    return () => { open = () => {}; answered = () => {} }
  }, [attempt])

  const close = () => dialog.current.close()
  const kept = [count(finished, 'stop'), count(stars, 'star'), count(progress.coins, 'coin'), count(progress.xp, 'XP', 'XP')]
  const done = state === 'done'
  return (
    <dialog ref={dialog} className="pass" aria-labelledby="pass-title">
      <div className="pass-top">
        <p><b>Season ticket</b><span>{done ? name : 'CodeSage'}</span></p>
        <dl>{kept.map(([n, unit]) => <div key={unit}><dt>{unit}</dt><dd>{n}</dd></div>)}</dl>
      </div>
      <div className="pass-stub">
        <h2 id="pass-title">{done ? `You’re on board, ${name}` : status === 'expired' ? 'Sign in again to keep saving' : 'Keep your progress on every device'}</h2>
        {done
          ? <p>{save === 'stuck' ? 'We couldn’t save your progress just now. We’ll try again soon.' : 'Your progress is saved to your account. Sign in on any device to carry on from here.'}</p>
          : <p>{status === 'expired' ? 'You were signed out. What you’ve played since then is only in this browser.' : 'Right now it’s only in this browser. Sign in with Google, and your stops, train and code come with you.'}</p>}
        <div ref={box} className="google-box" hidden={state !== 'idle'} />
        {state === 'busy' && <p role="status"><b>Signing you in…</b></p>}
        {problem && <p className="problem" role="alert">{problem}</p>}
        {done
          ? <button className="btn btn-main" onClick={close} autoFocus>Carry on</button>
          : <button className="btn btn-quiet" onClick={close}>Not now</button>}
        {!done && <p className="quiet">We keep your first name and Google’s ID for you, but not your email address. <Link to="/privacy" onClick={close}>How we use your data</Link></p>}
      </div>
    </dialog>
  )
}
