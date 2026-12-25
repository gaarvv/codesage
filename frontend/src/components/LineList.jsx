import { Link } from 'react-router-dom'
import { nextStop } from '../content/lines.js'
import { useProgress } from '../game/store.js'
import { Bullet, Stars } from './Bits.jsx'
import { Check } from './Icons.jsx'

/** One line drawn top to bottom, like the diagram above a train door. */
export default function LineList({ line }) {
  const { done } = useProgress()
  const next = nextStop(line, done)
  const count = line.levels.filter(l => done[l.id]).length
  return (
    <section className="line-list" data-line={line.id} aria-labelledby={`line-${line.id}`}>
      <header>
        <Bullet line={line.id} size="l" />
        <div>
          <h2 id={`line-${line.id}`}>{line.name}</h2>
          <p>{line.about}</p>
          <p className="line-count">{count} of {line.levels.length} stops finished</p>
        </div>
      </header>
      <ol>
        {line.levels.map(level => {
          const result = done[level.id]
          const isNext = next?.id === level.id
          return (
            <li key={level.id} className={`${result ? 'is-done' : ''}${isNext ? ' is-next' : ''}${level.boss ? ' is-boss' : ''}`}>
              <Link to={`/play/${level.id}`}>
                <span className="line-dot">{result ? <Check size={14} /> : level.boss && <i />}</span>
                <span className="line-text"><b>{level.name}</b><span>{level.title}</span></span>
                {result ? <Stars count={result.stars} size={16} /> : <span className="line-xp">{isNext ? 'Next stop' : `${level.xp} XP`}</span>}
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
