import { useEffect, useMemo, useRef, useState } from 'react'
import { codeOf, lettersOf } from '../engine/interviewEngine.js'
import { play } from '../game/sound.js'
import { Rich } from './Bits.jsx'
import '../styles/dialogue.css'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const Interviewer = () => (
  <svg className="dia-face" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
    <circle cx="22" cy="22" r="22" fill="var(--line)" />
    <path d="M7 41C8 30 14 27 22 27s14 3 15 14A22 22 0 0 1 7 41Z" fill="#fff" />
    <circle cx="22" cy="17" r="8" fill="#f3cfa4" />
    <path d="M13 18C12 8 17 6 23 6s10 4 8 12c-2-4-5-6-9-6-4 1-7 2-9 6Z" fill="#3a2a22" />
  </svg>
)

/**
 * A whole interview. `value` has a letter for each moment, see engine/interviewEngine.js.
 * @param marks  the last marks, one for each moment. They belong to the replies that were given then.
 */
export default function Dialogue({ item: { moments }, value, onChange, marks }) {
  const said = useMemo(() => lettersOf(value, moments), [value, moments])
  const now = said.indexOf(null)
  const [again, setAgain] = useState(null) // the moment that they want to say once more
  const list = useRef(null)
  const moved = useRef(false)

  // The conversation goes on at its end, inside its own window.
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    const next = list.current.querySelector('[data-now] .dia-asks') ?? list.current.querySelector('.dia-end')
    if (!next) return
    const box = list.current
    const to = next.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 90
    if (box.scrollHeight > box.clientHeight + 4) box.scrollTo({ top: to, behavior: calm() ? 'auto' : 'smooth' })
    next.focus({ preventScroll: true })
  }, [value])

  const say = (i, at) => {
    play('step')
    moved.current = i === now
    setAgain(null)
    onChange(codeOf(said.map((old, j) => (j === i ? at : old))))
  }

  const shown = now < 0 ? moments : moments.slice(0, now + 1)
  return (
    <ol className="dialogue" ref={list} tabIndex={0} aria-label="The interview">
      {shown.map(({ minute, asks, replies }, i) => {
        const open = i === now || i === again
        const reply = replies[said[i]]
        const mark = !open && marks?.[i]
        return (
          <li key={minute} data-now={i === now || undefined}>
            <p className="dia-time">Minute {minute}</p>
            <div className="dia-asks" tabIndex={-1}><Interviewer /><p><Rich>{asks}</Rich></p></div>
            {open ? (
              <div className="dia-choose" role="group" aria-label="What do you say?">
                {replies.map((r, at) => <button key={at} onClick={() => say(i, at)} aria-pressed={i === again ? at === said[i] : undefined}><Rich>{r.say}</Rich></button>)}
              </div>
            ) : (
              <>
                <div className="dia-said" data-tone={mark ? (mark.ok ? 'good' : 'bad') : undefined}>
                  <p><Rich>{reply.say}</Rich></p>
                  <button onClick={() => setAgain(i)}>Say something else</button>
                </div>
                <div className="dia-asks is-reaction"><Interviewer /><p><Rich>{reply.then}</Rich></p></div>
              </>
            )}
          </li>
        )
      })}
      {now < 0 && <li className="dia-end" tabIndex={-1}>That was it. Press “How did I do?” to hear what the interviewer thought.</li>}
    </ol>
  )
}
