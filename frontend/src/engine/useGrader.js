import { useCallback, useEffect, useRef, useState } from 'react'
import { grade, prepare, warm } from './client.js'

/** Checks code from a page. `status` is idle, loading (the engine is starting) or running. */
export function useGrader(kind) {
  const [status, setStatus] = useState('idle')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    warm(kind).catch(() => {}) // Any failure is reported when the learner presses Run.
    return () => { alive.current = false }
  }, [kind])

  /** Resolves to the result, or to null when the learner has left the page. */
  const check = useCallback(async (id, work) => {
    setStatus('loading')
    let outcome
    try {
      await prepare(kind, id)
      if (!alive.current) return null
      setStatus('running')
      outcome = await grade(kind, id, work)
    } catch (e) {
      outcome = { ok: false, failure: e.message }
    }
    if (!alive.current) return null
    setStatus('idle')
    return outcome
  }, [kind])
  return { status, busy: status !== 'idle', check, alive }
}

export const waiting = (status, kind) => (status === 'loading' && kind !== 'mongo' && kind !== 'spring' ? kind === 'sql' ? 'Starting Postgres. The first time, it downloads about 5 MB.' : 'Getting everything ready…' : 'Checking your code…')
