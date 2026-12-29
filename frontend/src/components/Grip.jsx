import { useEffect, useLayoutEffect, useRef } from 'react'
import { setFolded, setSplit, useFolded, useSplit } from '../game/store.js'
import { Chevron } from './Icons.jsx'

const LEAST = 0.12
const MOST = 0.8
const within = share => Math.min(MOST, Math.max(LEAST, share))
const LOW = 84 // A part that's dragged lower than this is put away.
const NARROW = 210 // The same for a half of the page.

/** Tells the grid around it how much of it the part gets. Without a share, it's as much as it needs. */
function draw(box, side, share) {
  if (share) { box.dataset[side] = ''; box.style.setProperty(`--${side}`, `${(share * 100).toFixed(2)}%`) } else { delete box.dataset[side]; box.style.removeProperty(`--${side}`) }
}
function useShare(bar, side, share) {
  useLayoutEffect(() => {
    const box = bar.current.parentElement
    draw(box, side, share)
    return () => draw(box, side, null)
  }, [bar, side, share])
}

/** Follows the pointer until it's let go. `onMove` hears how far it went, and `onEnd` only if it went anywhere. */
function follow(e, along, onMove, onEnd) {
  if (e.button) return
  const { currentTarget: me, pointerId } = e
  const from = e[along]
  let went = null
  me.setPointerCapture(pointerId) // Also above a page in a frame, which would keep the pointer to itself.
  const move = event => {
    if (went === null && Math.abs(event[along] - from) < 3) return
    went = event[along] - from
    onMove(went)
  }
  me.addEventListener('pointermove', move)
  me.addEventListener('lostpointercapture', () => { me.removeEventListener('pointermove', move); if (went !== null) onEnd(went) }, { once: true })
}

/**
 * The bar between two parts that stand one above the other. Drag it to give one of them more room.
 * Two clicks leave it to the page again. The choice stays on this device, under its `name`.
 * @param label  the part whose height it sets, which comes after the bar, or before it with `above`
 * @param folds  whether that part can be put away, except for its head
 */
export default function Grip({ name, label, above, folds }) {
  const share = useSplit(name)
  const folded = useFolded(name)
  const bar = useRef(null)
  useShare(bar, 'split', folded ? null : share)

  const now = () => (above ? bar.current.previousElementSibling : bar.current.nextElementSibling).offsetHeight / bar.current.parentElement.clientHeight
  const grab = e => {
    const box = bar.current.parentElement
    const all = box.clientHeight
    const began = now()
    const at = went => began + (went * (above ? 1 : -1)) / all
    const low = went => folds && at(went) * all < LOW
    follow(e, 'clientY', went => {
      if (folded && !low(went)) setFolded(name, null)
      draw(box, 'split', within(at(went)))
    }, went => {
      setFolded(name, low(went) ? 'after' : null)
      if (low(went)) draw(box, 'split', null)
      else setSplit(name, within(at(went)))
    })
  }
  const press = e => {
    const step = { ArrowUp: above ? -0.05 : 0.05, ArrowDown: above ? 0.05 : -0.05 }[e.key]
    const next = step ? within(now() + step) : { Home: LEAST, End: MOST, Enter: null }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setFolded(name, null)
    setSplit(name, next)
  }
  return (
    <div
      ref={bar} className="grip" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={`Height of ${label}`} title="Drag to resize. Double-click for the usual size."
      aria-valuemin={LEAST * 100} aria-valuemax={MOST * 100} aria-valuenow={Math.round((share ?? 0.4) * 100)} aria-valuetext={folded ? 'Folded away' : share ? `${Math.round(share * 100)}%` : 'As tall as it needs to be'}
      onPointerDown={grab} onDoubleClick={() => { setFolded(name, null); setSplit(name, null) }} onKeyDown={press}
    />
  )
}

/**
 * The bar between the two halves of a page. Drag it to give one of them more room, or fold one away:
 * with its arrow, or by dragging the bar to the edge. A strip with its name stays there, and brings it back.
 * It stands between them in the grid, and `left` and `right` are their names.
 */
export function Divider({ name, left, right }) {
  const share = useSplit(name)
  const folded = useFolded(name) // 'left' or 'right'
  const bar = useRef(null)
  const by = useRef(false) // whether somebody just folded or opened something here, and the focus should stay
  useShare(bar, 'side', folded ? null : share)
  useLayoutEffect(() => {
    const box = bar.current.parentElement
    if (folded) box.dataset.fold = folded
    return () => { delete box.dataset.fold }
  }, [folded])
  useEffect(() => {
    if (by.current) (folded ? bar.current : bar.current.querySelector('.divider-bar')).focus({ preventScroll: true })
    by.current = false
  }, [folded])
  const fold = side => { by.current = true; setFolded(name, side) }

  if (folded) {
    const what = folded === 'left' ? left : right
    return <button ref={bar} className="fold-strip" data-way={folded} onClick={() => fold(null)} aria-label={`Show the ${what.toLowerCase()}`}><Chevron size={20} /><span>{what}</span></button>
  }

  const grab = e => {
    const box = bar.current.parentElement
    const all = box.clientWidth
    const began = bar.current.offsetLeft
    const edge = went => { const at = began + went; return at < NARROW ? 'left' : at > all - NARROW ? 'right' : null }
    follow(e, 'clientX', went => {
      draw(box, 'side', (began + went) / all)
      if (edge(went)) box.dataset.folding = edge(went)
      else delete box.dataset.folding
    }, went => {
      delete box.dataset.folding
      if (edge(went)) { draw(box, 'side', null); fold(edge(went)) }
      else setSplit(name, (began + went) / all)
    })
  }
  const press = e => {
    const step = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key]
    if (step) setSplit(name, Math.min(0.7, Math.max(0.2, bar.current.offsetLeft / bar.current.parentElement.clientWidth + step)))
    else if (e.key === 'Home') fold('left')
    else if (e.key === 'End') fold('right')
    else if (e.key === 'Enter') setSplit(name, null)
    else return
    e.preventDefault()
  }
  return (
    <div ref={bar} className="divider">
      <button className="divider-fold" data-way="left" onClick={() => fold('left')} aria-label={`Hide the ${left.toLowerCase()}`} title={`Hide the ${left.toLowerCase()}`}><Chevron size={16} /></button>
      <div
        className="divider-bar" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={`Width of the ${left.toLowerCase()}`} title="Drag to resize. Double-click for the usual size."
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((share ?? 0.45) * 100)} aria-valuetext={share ? `${Math.round(share * 100)}%` : 'The usual width'}
        onPointerDown={grab} onDoubleClick={() => setSplit(name, null)} onKeyDown={press}
      />
      <button className="divider-fold" data-way="right" onClick={() => fold('right')} aria-label={`Hide the ${right.toLowerCase()}`} title={`Hide the ${right.toLowerCase()}`}><Chevron size={16} /></button>
    </div>
  )
}
