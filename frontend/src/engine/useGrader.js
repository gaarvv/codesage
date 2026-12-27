import { useCallback, useEffect, useRef, useState } from 'react'
import { grade, prepare, warm } from './client.js'

/**
 * Checks code from a page. `status` is idle, loading (the engine is starting) or running.
 * `kind` can change halfway, in a course that has two languages. What was running for the
 * old one doesn't matter any more, then. `here` says if the learner is still at this kind.
 */
export function useGrader(kind) {
  const [work, setWork] = useState({ kind, status: 'idle' })
  const at = useRef(null)
  useEffect(() => {
    at.current = kind
    warm(kind).catch(() => {}) // Any failure is reported when the learner presses Run.
    return () => { at.current = null }
  }, [kind])
  const here = useCallback(() => at.current === kind, [kind])

  /**
   * Resolves to the result, or to null when the learner has left. `as` is for a task of
   * another kind than the page, and `how` does something else than marking.
   */
  const check = useCallback(async (id, code, { as = kind, how = grade } = {}) => {
    setWork({ kind, status: 'loading' })
    let outcome
    try {
      await prepare(as, id)
      if (!here()) return null
      setWork({ kind, status: 'running' })
      outcome = await how(as, id, code)
    } catch (e) {
      outcome = { ok: false, failure: e.message }
    }
    if (!here()) return null
    setWork({ kind, status: 'idle' })
    return outcome
  }, [kind, here])
  const status = work.kind === kind ? work.status : 'idle'
  return { status, busy: status !== 'idle', check, here }
}

const LOADING = { sql: 'Starting Postgres. The first time, it downloads about 5 MB.', node: 'Getting everything ready…' }
export const waiting = (status, kind) => (kind === 'traffic' ? 'The people are on their way…' : (status === 'loading' && LOADING[kind]) || 'Checking your code…')
