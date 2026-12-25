import { play } from '../game/sound.js'

/** Tap tiles to build a line of code. Tap a placed tile to take it back. `guide` is a tile to point at. */
export default function Tiles({ tiles, order, picked, onChange, stacked, guide }) {
  const put = i => { play('tap'); onChange([...picked, i]) }
  const take = at => { play('tap'); onChange(picked.filter((_, n) => n !== at)) }
  return (
    <div className={`tiles${stacked ? ' is-stacked' : ''}`}>
      <div className="tiles-rail" aria-label="Your code" role="group">
        {picked.length === 0 && <p>Your code goes here. Tap the tiles below in order.</p>}
        {picked.map((i, at) => (
          <button key={i} className="tile is-placed" onClick={() => take(at)} aria-label={`Remove ${tiles[i]}`}>{tiles[i]}</button>
        ))}
      </div>
      <div className="tiles-tray" aria-label="Available tiles" role="group">
        {order.map(i => (
          <button key={i} className={`tile${guide === i ? ' is-guide' : ''}`} disabled={picked.includes(i)} onClick={() => put(i)}>{tiles[i]}</button>
        ))}
      </div>
    </div>
  )
}
