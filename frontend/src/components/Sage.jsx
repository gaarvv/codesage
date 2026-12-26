import { useRef, useState } from 'react'
import { askMentor, reviewCode } from '../game/sage.js'

const SLOW = 'Sage is thinking. If nobody has asked for a while, this can take up to a minute.'
const CHECK = 'Tick the box, so Sage knows that you’re a person.'

/** One question at a time. `job` gets the place for the bot check, and returns the answer. */
function useSage(job) {
  const box = useRef(null)
  const [state, setState] = useState({ step: 'idle' }) // idle, wait, done or failed
  const ask = async () => {
    setState({ step: 'wait', say: SLOW })
    try {
      const answer = await job({ box: box.current, onShow: on => setState({ step: 'wait', say: on ? CHECK : SLOW }) })
      setState({ step: 'done', answer })
    } catch (e) {
      setState({ step: 'failed', say: e.message })
    }
  }
  return { ...state, ask, box }
}

/** Asks the AI for a nudge. It sees the task and the learner's code, nothing else. */
export function AskSage({ level, code, problem, onAsked }) {
  const { step, say, answer, ask, box } = useSage(async human => {
    const hint = await askMentor({ level, code, problem }, human)
    onAsked()
    return hint
  })
  return (
    <div className="sage">
      <button className="btn btn-quiet" onClick={ask} disabled={step === 'wait'}>{step === 'done' ? 'Ask Sage again' : 'Ask Sage, the AI tutor'}</button>
      <div className="sage-check" ref={box} />
      <div aria-live="polite">
        {say && <p className="quiet">{say}</p>}
        {answer && <p className="sage-says">{answer}</p>}
      </div>
    </div>
  )
}

export function SageReview({ language, code, disabled }) {
  const { step, say, answer, ask, box } = useSage(human => reviewCode({ language, code }, human))
  return (
    <div className="sage">
      <button className="btn btn-quiet" onClick={ask} disabled={disabled || step === 'wait'}>Get an AI review</button>
      <div className="sage-check" ref={box} />
      <div aria-live="polite">
        {say && <p className="quiet">{say}</p>}
        {answer && (
          <div className="sage-says">
            <p>{answer.summary}</p>
            {answer.notes.length > 0 && <ul>{answer.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
            <p className="quiet">AI reviews can be wrong. Check anything surprising.</p>
          </div>
        )}
      </div>
    </div>
  )
}
