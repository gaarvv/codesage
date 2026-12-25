import { useState } from 'react'
import { askMentor, reviewCode } from '../game/sage.js'

const SLOW = 'Sage is thinking. If nobody has asked for a while, this can take up to a minute.'

/** Asks the AI for a nudge. It sees the task and the learner's code, nothing else. */
export function AskSage({ level, code, problem, onAsked }) {
  const [state, setState] = useState({ step: 'idle' })
  const ask = async () => {
    setState({ step: 'wait' })
    try {
      setState({ step: 'done', text: await askMentor({ level, code, problem }) })
      onAsked()
    } catch (e) {
      setState({ step: 'failed', text: e.message })
    }
  }
  return (
    <div className="sage">
      <button className="btn btn-quiet" onClick={ask} disabled={state.step === 'wait'}>{state.step === 'done' ? 'Ask Sage again' : 'Ask Sage, the AI tutor'}</button>
      <div aria-live="polite">
        {state.step === 'wait' && <p className="quiet">{SLOW}</p>}
        {state.text && <p className={state.step === 'failed' ? 'quiet' : 'sage-says'}>{state.text}</p>}
      </div>
    </div>
  )
}

export function SageReview({ language, code, disabled }) {
  const [state, setState] = useState({ step: 'idle' })
  const ask = async () => {
    setState({ step: 'wait' })
    try {
      setState({ step: 'done', review: await reviewCode({ language, code }) })
    } catch (e) {
      setState({ step: 'failed', text: e.message })
    }
  }
  const { review } = state
  return (
    <div className="sage">
      <button className="btn btn-quiet" onClick={ask} disabled={disabled || state.step === 'wait'}>Get an AI review</button>
      <div aria-live="polite">
        {state.step === 'wait' && <p className="quiet">{SLOW}</p>}
        {state.step === 'failed' && <p className="quiet">{state.text}</p>}
        {review && (
          <div className="sage-says">
            <p>{review.summary}</p>
            {review.notes.length > 0 && <ul>{review.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
            <p className="quiet">AI reviews can be wrong. Check anything surprising.</p>
          </div>
        )}
      </div>
    </div>
  )
}
