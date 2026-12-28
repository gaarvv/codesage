import { useEffect, useMemo, useRef, useState } from 'react'
import { dropTile, layGaps } from '../content/gaps.js'
import { shuffle } from '../game/rules.js'
import { play } from '../game/sound.js'
import { colour } from './Code.jsx'
import { boxBelow, useDrag } from './drag.js'

/** The pieces of the code that are given, each in its colours. */
function useGiven(gaps, kind) {
  return useMemo(() => {
    const { code, starts } = layGaps(gaps, gaps.tiles.map((_, i) => i))
    const all = colour(kind, code)
    return gaps.parts.map((p, i) => {
      if (p.gap !== undefined) return null
      const from = starts[i], to = from + p.text.length
      const out = []
      let at = 0
      for (const [text, cls] of all) {
        const a = Math.max(from, at), b = Math.min(to, at + text.length)
        if (a < b) out.push([text.slice(a - at, b - at), cls])
        at += text.length
      }
      return out
    })
  }, [gaps, kind])
}

/**
 * Code with gaps, and tiles to drag into them. A tile that's dropped outside goes back to the others, and
 * two in the code change places. A click works too, also from the keyboard: it puts a tile into the
 * gap that's marked, which is the next empty one unless you choose another, or takes it back.
 * `placed` has the number of a tile for each gap that’s filled. `done` once it’s right.
 */
export default function Gaps({ gaps, kind, placed, done, onChange }) {
  const { parts, tiles } = gaps
  const [order] = useState(() => shuffle(tiles.map((_, i) => i)))
  const [wanted, setWanted] = useState(null)
  const given = useGiven(gaps, kind)
  const root = useRef(null)
  const box = useRef(null)
  const empty = parts.filter(p => p.gap !== undefined && placed[p.gap] === undefined).map(p => p.gap)
  const next = empty.includes(wanted) ? wanted : empty[0]
  const used = Object.values(placed)

  const put = tile => {
    if (next === undefined) return
    play('tap')
    setWanted(empty.find(g => g > next) ?? null)
    onChange({ ...placed, [next]: tile })
  }
  const take = gap => {
    play('tap')
    const { [gap]: _, ...rest } = placed
    setWanted(gap)
    onChange(rest)
  }

  const [held, grab] = useDrag({
    root,
    spotAt: (tile, hand) => {
      const view = box.current.getBoundingClientRect()
      if (hand.y > view.bottom) return null // Among the other tiles
      const spots = [...box.current.querySelectorAll('[data-gap]')]
      const found = boxBelow(spots.map(s => s.getBoundingClientRect()), tile, hand)
      return found === null ? null : Number(spots[found].dataset.gap)
    },
    homeOf: ({ tile }) => root.current.querySelector(`[data-tile='${tile}']`),
    onDrop: ({ tile, from }, gap) => {
      if (gap === null && from === undefined) return
      play('tap')
      setWanted(null)
      onChange(dropTile(placed, tile, from, gap))
    },
  })
  // In a long file, the gap to fill stays in sight.
  useEffect(() => {
    const gap = box.current.querySelector('[data-next]')
    if (!gap) return
    const { offsetTop: top, offsetHeight: height } = gap
    const { scrollTop: from, clientHeight: room } = box.current
    if (top < from + 30 || top + height > from + room - 50) box.current.scrollTo({ top: top - room / 3, behavior: 'smooth' })
  }, [next])

  return (
    <div className={`gaps${gaps.whole ? ' is-lines' : ''}`} ref={root} data-held={held ? '' : undefined}>
      <div className="gaps-code" ref={box} data-pane role="group" aria-label="Your code">
        {parts.map((p, i) => {
          if (p.gap === undefined) return given[i].map(([text, cls], j) => <span key={`${i}-${j}`} className={cls}>{text}</span>)
          const tile = tiles[placed[p.gap]]
          const same = { 'data-gap': p.gap, 'data-over': held?.spot === p.gap || undefined }
          return tile === undefined
            ? <button {...same} key={i} className="gap" data-next={p.gap === next || undefined} aria-pressed={p.gap === next} aria-label={`Gap ${p.gap + 1} of ${gaps.gaps}`} onClick={() => setWanted(p.gap)} />
            : <button {...same} key={i} className={`tile is-placed${held?.what.from === p.gap ? ' is-lifted' : ''}`} aria-label={`Remove ${tile}`} onPointerDown={e => grab(e, { tile: placed[p.gap], from: p.gap })} onClick={() => take(p.gap)}>{tile}</button>
        })}
      </div>
      {next === undefined
        ? !done && <p className="gaps-full">{held?.what.from !== undefined ? 'Let go here to take it back.' : 'Every gap is filled. Press Run, or drag a tile out to take it back.'}</p>
        : (
          <div className="tiles-tray" role="group" aria-label="Tiles">
            {order.map(i => <button key={i} data-tile={i} className={`tile${held?.what.tile === i ? ' is-lifted' : ''}`} disabled={used.includes(i)} onPointerDown={e => grab(e, { tile: i })} onClick={() => put(i)}>{tiles[i]}</button>)}
          </div>
        )}
    </div>
  )
}
