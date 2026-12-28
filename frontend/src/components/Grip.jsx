import { useLayoutEffect, useRef } from 'react'
import { setSplit, useSplit } from '../game/store.js'

const LEAST = 0.12
const MOST = 0.8
const within = share => Math.min(MOST, Math.max(LEAST, share))

/** Tells the grid around it how tall the part is. Without a share, it's as tall as it needs to be. */
function draw(box, share) {
  if (share) { box.dataset.split = ''; box.style.setProperty('--split', `${(share * 100).toFixed(2)}%`) } else { delete box.dataset.split; box.style.removeProperty('--split') }
}

/**
 * The bar between two parts that stand one above the other. Drag it to give one of them more room.
 * Two clicks leave it to the page again. The choice stays on this device, under its `name`.
 * @param label  the part whose height it sets, which comes after the bar, or before it with `above`
 */
export default function Grip({ name, label, above }) {
  const share = useSplit(name)
  const bar = useRef(null)
  useLayoutEffect(() => {
    const box = bar.current.parentElement
    draw(box, share)
    return () => draw(box, null)
  }, [share])

  const now = () => (above ? bar.current.previousElementSibling : bar.current.nextElementSibling).offsetHeight / bar.current.parentElement.clientHeight
  const grab = e => {
    if (e.button) return
    const { currentTarget: me, clientY: from, pointerId } = e
    const began = now()
    let next = null
    me.setPointerCapture(pointerId) // Also above a page in a frame, which would keep the pointer to itself.
    const move = event => {
      if (next === null && Math.abs(event.clientY - from) < 3) return
      next = within(began + ((event.clientY - from) * (above ? 1 : -1)) / me.parentElement.clientHeight)
      draw(me.parentElement, next)
    }
    const end = () => {
      me.removeEventListener('pointermove', move)
      if (next !== null) setSplit(name, next)
    }
    me.addEventListener('pointermove', move)
    me.addEventListener('lostpointercapture', end, { once: true })
  }
  const press = e => {
    const step = { ArrowUp: above ? -0.05 : 0.05, ArrowDown: above ? 0.05 : -0.05 }[e.key]
    const next = step ? within(now() + step) : { Home: LEAST, End: MOST, Enter: null }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setSplit(name, next)
  }
  return (
    <div
      ref={bar} className="grip" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={`Height of ${label}`} title="Drag to resize. Double-click for the usual size."
      aria-valuemin={LEAST * 100} aria-valuemax={MOST * 100} aria-valuenow={Math.round((share ?? 0.4) * 100)} aria-valuetext={share ? `${Math.round(share * 100)}%` : 'As tall as it needs to be'}
      onPointerDown={grab} onDoubleClick={() => setSplit(name, null)} onKeyDown={press}
    />
  )
}
