// Picking things up with the mouse, a finger or a pen, and putting them down somewhere else.
import { useEffect, useRef, useState } from 'react'

const REACH = 5 // How far the hand moves, in pixels, before a press becomes a drag.
const EDGE = 48 // How near to an edge something has to be held for the page to scroll along.

const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
const holds = (box, { x, y }) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom

/** The box that a tile is held over: the one below the hand, or else the one it covers most. */
export function boxBelow(boxes, tile, hand) {
  const covered = boxes.map((box, i) => [holds(box, hand) ? Infinity : area(box, tile), i]).filter(([size]) => size > 0)
  return covered.length ? covered.reduce((a, b) => (b[0] > a[0] ? b : a))[1] : null
}

/** Moves a pane while something is held near its upper or lower edge. An edge only counts once the hand has been away from it. */
function scroller(pane, boxOf) {
  const armed = {}
  return ({ x, y }) => {
    const box = boxOf()
    if (pane.scrollHeight <= pane.clientHeight + 1 || x < box.left || x > box.right) return
    const near = { up: box.top + EDGE - y, down: y - (box.bottom - EDGE) }
    for (const way of ['up', 'down']) {
      if (near[way] <= 0) armed[way] = true
      else if (armed[way] && near[way] < EDGE * 1.5) pane.scrollBy({ top: (way === 'up' ? -1 : 1) * Math.min(14, 3 + near[way] / 4), behavior: 'instant' })
    }
  }
}

/**
 * Lets tiles follow the hand. A press that doesn't move is still a click.
 * @param root    a ref to what holds all of it. Whatever is marked with data-pane in there scrolls along.
 * @param spotAt  (tile, hand) => where it would land, as a number, or null. Both are measured in the window.
 * @param homeOf  (what) => the element that it flies back to if it lands nowhere
 * @param onDrop  (what, spot)
 * @returns [held, grab]: `held` is { what, spot } while something is in the air, and `grab(event, what)` is for onPointerDown
 */
export function useDrag({ root, spotAt, homeOf, onDrop }) {
  const [held, setHeld] = useState(null)
  const latest = useRef(null)
  const end = useRef(null)
  useEffect(() => { latest.current = { spotAt, homeOf, onDrop } })
  useEffect(() => () => end.current?.(), [])

  const grab = (e, what) => {
    if (e.button || !e.isPrimary) return
    end.current?.()
    const from = e.currentTarget
    const start = from.getBoundingClientRect()
    const grip = { x: (e.clientX - start.left) / start.width, y: (e.clientY - start.top) / start.height }
    const first = { x: e.clientX, y: e.clientY }
    const lift = e.pointerType === 'touch' ? 22 : 0 // So the finger doesn't cover it.
    let hand = first
    let copy = null
    let size = null
    let spot = null
    let frame = 0
    let scrolls = []

    const place = () => {
      const left = hand.x - grip.x * size.width
      const top = hand.y - grip.y * size.height - lift
      copy.style.translate = `${left}px ${top}px`
      return { left, top, right: left + size.width, bottom: top + size.height }
    }
    const aim = () => {
      const now = latest.current.spotAt(place(), { x: hand.x, y: hand.y - lift })
      if (now !== spot) { spot = now; setHeld({ what, spot }) }
    }
    const pickUp = () => {
      copy = from.cloneNode(true)
      copy.className = 'tile is-held'
      copy.inert = true
      copy.disabled = false
      copy.style.maxWidth = `${start.width + (from.classList.contains('is-placed') ? 40 : 1)}px`
      root.current.append(copy)
      size = { width: copy.offsetWidth, height: copy.offsetHeight }
      const page = document.scrollingElement
      scrolls = [...[...root.current.querySelectorAll('[data-pane]')].map(p => scroller(p, () => p.getBoundingClientRect())), scroller(page, () => ({ left: 0, right: innerWidth, top: 58, bottom: innerHeight }))]
      document.documentElement.classList.add('is-dragging')
      setHeld({ what, spot })
      const step = () => { scrolls.forEach(s => s(hand)); aim(); frame = requestAnimationFrame(step) }
      step()
    }

    const move = event => {
      if (event.pointerId !== e.pointerId) return
      if (event.pointerType === 'mouse' && !event.buttons) return done(false) // It was let go outside the window.
      hand = { x: event.clientX, y: event.clientY }
      if (!copy && Math.hypot(hand.x - first.x, hand.y - first.y) >= REACH) pickUp()
      if (copy) place()
    }
    const done = async dropped => {
      stop()
      if (!copy) return
      end.current = clear // Whoever picks up the next one doesn't wait for this one to land.
      if (dropped) {
        // The browser takes this for a click as well. Only that one is left out: a new press counts again.
        const swallow = event => { event.stopPropagation(); event.preventDefault() }
        const enough = () => removeEventListener('click', swallow, { capture: true })
        addEventListener('click', swallow, { capture: true, once: true })
        addEventListener('pointerdown', enough, { capture: true, once: true })
        setTimeout(enough, 80)
        aim()
        latest.current.onDrop(what, spot)
        if (spot !== null) return clear()
        await new Promise(requestAnimationFrame) // Its place among the tiles is there again.
      }
      // What lands nowhere flies back to where it came from.
      const goal = (dropped ? latest.current.homeOf(what) : from)?.getBoundingClientRect()
      if (end.current === clear && goal?.width && !matchMedia('(prefers-reduced-motion: reduce)').matches) await copy.animate({ translate: `${goal.left}px ${goal.top}px`, rotate: '0deg' }, { duration: 170, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' }).finished.catch(() => {})
      if (end.current === clear) clear()
    }
    const clear = () => { copy.remove(); end.current = null; setHeld(null) }
    const up = event => { if (event.pointerId === e.pointerId) done(true) }
    const cancel = event => { if (event.type !== 'keydown' || event.key === 'Escape') done(false) }
    const stop = () => {
      cancelAnimationFrame(frame)
      document.documentElement.classList.remove('is-dragging')
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      for (const type of ['pointercancel', 'blur', 'keydown']) removeEventListener(type, cancel)
      end.current = null
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    for (const type of ['pointercancel', 'blur', 'keydown']) addEventListener(type, cancel)
    end.current = () => { stop(); if (copy) clear() }
  }
  return [held, grab]
}
