import { priceOf } from '../../traffic/parts.js'
import '../../styles/traffic.css'

/**
 * What the system has to do, and how it did last time.
 * @param tests  the last marks. `old` says that the drawing has changed since then.
 */
export default function Wanted({ goals, tests, drawing, old, playing, title = 'What it has to do', note }) {
  return (
    <div className="wanted" data-old={old || undefined}>
      <h2>{title}{note && !playing && <span>{note}</span>}</h2>
      <ul>
        {goals.map(g => {
          const test = tests?.find(t => t.name === g.name)
          // What it costs is known at any time. Everything else only after rush hour.
          const cost = g.dollars && drawing && priceOf(drawing)
          const state = cost ? (cost <= g.dollars ? 'ok' : 'bad') : !test || test.waiting || playing ? undefined : test.ok ? 'ok' : 'bad'
          return <li key={g.name}>{g.name}<b data-state={state} data-last={(old && !cost) || undefined}>{cost ? `$${cost.toLocaleString('en-US')}` : playing ? '…' : (!test?.waiting && test?.chip) || 'not tried'}{state && <span className="sr-only">{state === 'ok' ? ', reached' : ', missed'}</span>}</b></li>
        })}
      </ul>
    </div>
  )
}
