import { useRef } from 'react'
import { dropInRow } from '../content/gaps.js'
import { play } from '../game/sound.js'
import { useDrag } from './drag.js'

/**
 * Drag tiles into a row to build a line of code, and within it to put them in order. Dropped outside, a tile goes
 * back to the others. A click works too: it adds a tile at the end, or takes it back. `guide` is a tile to point at.
 */
export default function Tiles({ tiles, order, picked, onChange, stacked, guide }) {
  const root = useRef(null)
  const rail = useRef(null)
  const put = i => { play('tap'); onChange([...picked, i]) }
  const take = at => { play('tap'); onChange(picked.filter((_, n) => n !== at)) }
  const [held, grab] = useDrag({
    root,
    spotAt: (_, hand) => {
      const view = rail.current.getBoundingClientRect()
      if (hand.x < view.left || hand.x > view.right || hand.y < view.top || hand.y > view.bottom) return null
      const boxes = [...rail.current.querySelectorAll('.tile')].map(t => t.getBoundingClientRect())
      const before = boxes.findIndex(b => (stacked ? hand.y < (b.top + b.bottom) / 2 : hand.y < b.top - 4 || (hand.y <= b.bottom + 4 && hand.x < (b.left + b.right) / 2)))
      return before < 0 ? boxes.length : before
    },
    homeOf: tile => root.current.querySelector(`[data-tile='${tile}']`),
    onDrop: (tile, spot) => {
      if (spot === null && !picked.includes(tile)) return
      play('tap')
      onChange(dropInRow(picked, tile, spot))
    },
  })
  const mark = at => (held?.spot === at ? 'before' : held?.spot === picked.length && at === picked.length - 1 ? 'after' : undefined)
  return (
    <div className={`tiles${stacked ? ' is-stacked' : ''}`} ref={root} data-held={held ? '' : undefined}>
      <div className="tiles-rail" ref={rail} aria-label="Your code" role="group" data-over={(held && held.spot !== null) || undefined}>
        {picked.length === 0 && <p>Your code goes here. Drag the tiles up from below, in order.</p>}
        {picked.map((i, at) => (
          <button key={i} className={`tile is-placed${held?.what === i ? ' is-lifted' : ''}`} data-mark={mark(at)} onPointerDown={e => grab(e, i)} onClick={() => take(at)} aria-label={`Remove ${tiles[i]}`}>{tiles[i]}</button>
        ))}
      </div>
      <div className="tiles-tray" aria-label="Available tiles" role="group">
        {order.map(i => (
          <button key={i} data-tile={i} className={`tile${guide === i && !held ? ' is-guide' : ''}${held?.what === i ? ' is-lifted' : ''}`} disabled={picked.includes(i)} onPointerDown={e => grab(e, i)} onClick={() => put(i)}>{tiles[i]}</button>
        ))}
      </div>
    </div>
  )
}
