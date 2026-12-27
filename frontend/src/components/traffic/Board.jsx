import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { add, change, join, MOST, nameOf, ofKind, partOf, readDrawing, remove, writeDrawing } from '../../traffic/drawing.js'
import { clock, number } from '../../traffic/goals.js'
import { bestMinute } from '../../traffic/look.js'
import { PARTS, priceOf } from '../../traffic/parts.js'
import { play as sound } from '../../game/sound.js'
import Canvas, { Legend } from './Canvas.jsx'
import { Inspector, Shop } from './Tools.jsx'

const MINUTE = 150 // ms. An evening takes nine seconds.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Plays an hour, and says when it’s over. Then the minute that shows most stays on the screen. */
function useEvening(play, onOver) {
  const [at, setAt] = useState(null) // null: over
  const over = useRef(onOver)
  useEffect(() => { over.current = onOver }, [onOver])
  const [seen, setSeen] = useState(play)
  const [shown, setShown] = useState(() => (play ? bestMinute(play) : 0))
  if (seen !== play) { setSeen(play); setAt(play ? 0 : null) }
  const running = Boolean(play) && at !== null
  const stop = useCallback(() => { setAt(null); setShown(bestMinute(play)); over.current?.() }, [play])
  useEffect(() => {
    if (!running) return
    if (calm() || at >= play.minutes.length - 1) { const t = setTimeout(stop); return () => clearTimeout(t) }
    const t = setTimeout(() => setAt(at + 1), MINUTE)
    return () => clearTimeout(t)
  }, [running, at, play, stop])
  return { running, at: running ? at : shown, setAt: setShown, stop }
}

/** Every version of the drawing since the page was opened. */
function useSteps(value, onChange) {
  const [past, setPast] = useState([])
  const to = next => { if (next === value) return; setPast(p => [...p.slice(-60), value]); onChange(next) }
  const undo = () => { setPast(p => p.slice(0, -1)); onChange(past.at(-1)) }
  return { to, undo: past.length ? undo : null }
}

/**
 * The traffic game. `value` is the drawing, as text.
 * @param play    an hour that was played for this drawing. It runs as soon as it's new.
 * @param says    { tone, text }: what came of it, in a sentence
 * @param onRun   marks the drawing, and `onTry(part)` only plays an hour in which that part breaks
 * @param onOver  the hour is over, so the marks may be shown
 */
export default function Board({ item, value, onChange, play, says, busy, onRun, onTry, onOver, children }) {
  const { scene } = item
  const drawing = useMemo(() => readDrawing(value) ?? readDrawing(item.starter ?? Object.values(item.adds ?? {})[0]), [value, item])
  const { to, undo } = useSteps(value, onChange)
  const [picked, setPicked] = useState(null)
  const [target, setTarget] = useState(null)
  const [fresh, setFresh] = useState(null)
  const [news, setNews] = useState('')
  const evening = useEvening(play, onOver)
  const board = useRef(null)
  const bar = useRef(null)
  const used = useRef(false)
  const chosen = picked && partOf(drawing, picked) ? picked : null
  const breakable = [...new Set((item.checks ?? item.tests).map(c => c.options?.broken).filter(Boolean))]
  const victims = breakable.map(kind => ofKind(drawing, kind)[0]).filter(Boolean)
  const minute = play?.minutes[evening.at]
  const name = id => nameOf(drawing, id, scene)
  const save = d => to(writeDrawing(d))

  const put = kind => {
    const next = add(drawing, kind)
    const part = next.parts.at(-1)
    const joins = next.tracks.filter(([a, b]) => a === part.id || b === part.id).length
    save(next)
    setFresh(part.id)
    setNews(`${nameOf(next, part.id, scene)} added, ${joins ? `with ${joins} ${joins === 1 ? 'track' : 'tracks'}` : 'but it isn’t joined to anything yet'}.`)
    sound('tap')
  }
  const take = id => { setNews(`${name(id)} is gone.`); setPicked(null); save(remove(drawing, id)) }
  const pick = id => { setPicked(chosen === id ? null : id); setTarget(null); setFresh(null) }
  const back = () => { undo(); setFresh(null); setNews('Undone.') }
  // The button that was pressed makes way for another one. That one gets the focus, or people without a mouse would start from the top.
  useEffect(() => {
    if (used.current && document.activeElement === document.body) (bar.current?.querySelector('.btn-main:enabled') ?? bar.current?.querySelector('button:enabled'))?.focus({ preventScroll: true })
  }, [busy, evening.running])
  const start = how => { used.current = true; setPicked(null); setFresh(null); how(); requestAnimationFrame(() => board.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })) }

  return (
    <div className="board" ref={board}>
      <div className="board-bar" ref={bar}>
        <output className="board-clock" aria-label="Time in the game">{clock(minute ? evening.at : 0)}</output>
        <p>{minute ? `${number(minute.people)} requests a second` : `At rush hour, ${number(scene.people)} requests a second`}</p>
        {evening.running
          ? <button className="btn btn-quiet" onClick={evening.stop}>Skip to the end</button>
          : (
            <>
              {onTry && victims.map(({ id, kind }) => <button key={id} className="btn btn-quiet" onClick={() => start(() => onTry(id))} disabled={busy}>Break {kind === 'outside' ? 'the' : 'a'} {(kind === 'outside' ? scene.outside : PARTS[kind]).name.toLowerCase()}</button>)}
              <button className="btn btn-main" onClick={() => start(onRun)} disabled={busy}>{busy ? 'One moment…' : 'Open the line'}</button>
            </>
          )}
      </div>
      <div className="board-sky">
        <Canvas drawing={drawing} scene={scene} minutes={play?.minutes} at={evening.at} picked={chosen} target={target} fresh={fresh} onPick={evening.running ? undefined : pick} />
        <div className="board-foot">
          <Legend scene={scene} />
          {play && !evening.running && <label className="board-time"><span>{clock(evening.at)}</span><input type="range" min="0" max={play.minutes.length - 1} value={evening.at} aria-label="Look at another minute" aria-valuetext={clock(evening.at)} onChange={e => evening.setAt(Number(e.target.value))} /></label>}
        </div>
      </div>
      <div role="status">{says && !evening.running && <p className="verdict" data-tone={says.tone}>{says.text}</p>}</div>
      <section className="board-tools" aria-label={chosen ? 'Settings' : 'Add a part'}>
        {chosen
          ? <Inspector id={chosen} drawing={drawing} scene={scene} fixed={chosen === 'people' || partOf(drawing, chosen).kind === 'outside'} onChange={(id, key, v) => save(change(drawing, id, key, v))} onJoin={(a, b) => save(join(drawing, a, b))} onRemove={take} onBreak={breakable.length && onTry ? id => start(() => onTry(id)) : undefined} onPoint={setTarget} onClose={() => setPicked(null)} />
          : (
            <>
              <div className="board-shop">
                <h3>Add a part</h3>
                <p>It costs <b>${number(priceOf(drawing))}</b> a month. Tap a part above to change it.</p>
                <button className="btn btn-quiet" onClick={back} disabled={!undo || evening.running}>Undo</button>
                {children}
              </div>
              <Shop kinds={item.shop} drawing={drawing} onAdd={put} full={drawing.parts.length >= MOST} closed={evening.running} />
            </>
          )}
        <p className="sr-only" aria-live="polite">{news}</p>
      </section>
    </div>
  )
}
