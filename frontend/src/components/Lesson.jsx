// Pieces shared by the pages where you learn, build and take tests.
import { Link } from 'react-router-dom'
import { moduleById, stepsOf } from '../content/lines.js'
import { useProgress } from '../game/store.js'

/** What a button that leads to a step says. */
export const go = step => ({ stop: `Next stop: ${step.name}`, build: `Start the build: ${step.name}`, test: 'Take the module test' })[step.type]

export const isDone = (step, s) => Boolean(step.type === 'stop' ? s.done[step.id] : step.type === 'build' ? s.builds[step.id] : s.tests[step.id])

/** The module as a small line with its stops, and a train at this one. Where there's no room for that, a number says it. */
export function Strip({ item, arrived }) {
  const progress = useProgress()
  const m = moduleById(item.module)
  const steps = stepsOf(m)
  const at = steps.findIndex(s => s.id === item.id)
  const spot = Math.min(at + (arrived ? 0.5 : 0), steps.length - 1)
  return (
    <nav className="strip" aria-label={`Module ${m.number}, ${m.name}`} style={{ '--stops': steps.length }}>
      <ol>
        {steps.map(s => (
          <li key={s.id}><Link to={s.to} aria-current={s.id === item.id ? 'page' : undefined} className={`is-${s.type}${isDone(s, progress) ? ' is-done' : ''}`} title={s.name}><span className="sr-only">{s.name}{isDone(s, progress) ? ', finished' : ''}</span></Link></li>
        ))}
      </ol>
      <span className="strip-train" style={{ '--at': spot }} aria-hidden="true" />
      <span className="strip-count">{at + 1} of {steps.length}</span>
    </nav>
  )
}
