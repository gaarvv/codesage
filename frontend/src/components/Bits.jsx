// Small pieces used all over the app.
import { Fragment } from 'react'
import { lineOf } from '../content/lines.js'
import { Star } from './Icons.jsx'

/** The round letter badge of a line, as on a station sign. */
export function Bullet({ line, size = 'm' }) {
  const { letter, name } = lineOf(line)
  return <span className={`bullet bullet-${size}`} data-line={line} role="img" aria-label={`${name} line`}>{letter}</span>
}

export const Stars = ({ count, size }) => (
  <span className="stars" role="img" aria-label={`${count} of 3 stars`}>
    {[1, 2, 3].map(n => <Star key={n} filled={n <= count} size={size} />)}
  </span>
)

/** Renders `code` and **bold** inside plain strings. Doubled backticks allow a backtick inside. */
export function Rich({ children }) {
  return children.split(/(``.+?``|`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith('``')) return <code key={i}>{part.slice(2, -2).trim()}</code>
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    return <Fragment key={i}>{part}</Fragment>
  })
}

export function Meter({ value, label }) {
  return (
    <span className="meter" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ transform: `scaleX(${value})` }} />
    </span>
  )
}
