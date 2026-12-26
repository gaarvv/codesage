// The learner's account, wired to this browser. The rules are in sync.js.
import { useSyncExternalStore } from 'react'
import { GOOGLE_CLIENT_ID } from '../config.js'
import { completed, portable, replaceProgress, subscribe } from './store.js'
import { createSync, queue, Trouble } from './sync.js'

const KEY = 'codesage.account'
export const canSignIn = GOOGLE_CLIENT_ID !== ''

// The server sets this beside the real session cookie, which scripts can't see.
const mayBeSignedIn = () => document.cookie.includes('codesage_signed_in=1')

let kept = null // Used when the browser won't let us store anything.
const record = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) ?? kept } catch { return kept } },
  set(value) {
    kept = null
    try { value ? localStorage.setItem(KEY, JSON.stringify(value)) : localStorage.removeItem(KEY) } catch { kept = value }
  },
}

// Browsers only finish a request after the page has closed if it's under 64 KB.
const KEEPALIVE_LIMIT = 60_000

async function call(method, path, body, { leaving = false } = {}) {
  const text = body && JSON.stringify(body)
  try {
    const res = await fetch(`/api/${path}`, {
      method, body: text, headers: text ? { 'Content-Type': 'application/json' } : {},
      keepalive: leaving && new Blob([text ?? '']).size < KEEPALIVE_LIMIT, signal: AbortSignal.timeout(20000),
    })
    return { status: res.status, data: await res.json() }
  } catch {
    throw new Trouble('CodeSage can’t be reached. Check your connection and try again.')
  }
}

const sync = createSync({
  store: { get: () => portable(), replace: replaceProgress, complete: completed, subscribe },
  record,
  call,
  // One tab at a time, so two open tabs never save over each other.
  lock: navigator.locks ? job => navigator.locks.request(KEY, job) : queue(),
})

export const { signIn, signOut, deleteAccount, erase } = sync
export const useAccount = () => useSyncExternalStore(sync.subscribe, sync.view)

/** Called once, when the app starts. */
export function startAccount() {
  if (!canSignIn) return
  let checked = 0
  const check = () => { checked = Date.now(); return sync.check(mayBeSignedIn()) }
  check()
  window.addEventListener('online', check)
  window.addEventListener('storage', e => { if (e.key === KEY) sync.refresh() })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sync.leave()
    else if (Date.now() - checked > 30000) check()
  })
}
