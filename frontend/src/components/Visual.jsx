import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { play } from '../game/sound.js'
import { Rich } from './Bits.jsx'
import { CodeBlock } from './Code.jsx'
import { layRows } from './rows.js'

const text = v => (v === null || v === undefined ? 'null' : Array.isArray(v) ? `[${v.map(text).join(', ')}]` : typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${text(x)}`).join(', ')} }` : String(v))
const quoted = v => (typeof v === 'string' ? `'${v}'` : Array.isArray(v) ? `[${v.map(quoted).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${quoted(x)}`).join(', ')} }` : String(v))

const TINTS = 5
function Rows({ visual, step }) {
  const { frames, as } = visual
  const rows = useMemo(() => layRows(frames), [frames])
  const f = frames[step]
  const has = (list, x) => list?.includes(x)
  const groups = f.tint ? [...new Set(f.rows.map(r => r[f.tint]))] : []
  // Columns are as wide as their longest value, measured in characters.
  const widths = f.cols.map(c => Math.max(c.length, ...f.rows.map(r => Math.min(text(r[c]).length, 46))) + 2.5)
  const style = { '--cols': widths.map(w => `minmax(0, ${w}fr)`).join(' '), '--wide': `${widths.reduce((a, b) => a + b, 0)}ch`, '--rows': Math.max(...frames.map(x => x.rows.length), 1) }
  return (
    <div className={`v-rows v-${as}`} style={style}>
      <p className="v-title">{f.title}</p>
      {as === 'table' && <div className="v-head" key={f.cols.join()}>{f.cols.map(c => <span key={c} className={`${has(f.hot, c) ? 'is-hot' : ''}${has(f.other, c) ? ' is-other' : ''}`}>{c}</span>)}</div>}
      <div className="v-body">
        {rows.map(({ key, places }) => {
          const { at, row, shown } = places[step]
          const cls = ['v-row', !shown && 'is-gone', has(f.off, key) && 'is-off', has(f.fresh, key) && 'is-fresh', has(f.bad, key) && 'is-bad', has(f.soft, key) && 'is-soft'].filter(Boolean).join(' ')
          const tint = f.tint && shown ? groups.indexOf(row[f.tint]) % TINTS : undefined
          return (
            <div key={key} className={cls} data-tint={tint} style={{ transform: `translateY(calc(${at} * var(--row)))` }}>
              {as === 'docs'
                ? <>{'{ '}{f.cols.filter(c => row[c] !== undefined).map((c, i) => <span key={c}>{i > 0 && ', '}<span className={has(f.hot, c) ? 'is-hot' : has(f.other, c) ? 'is-other' : ''}>{c}: <b>{quoted(row[c])}</b></span></span>)}{' }'}</>
                : f.cols.map(c => <span key={c} className={`${has(f.hot, c) ? 'is-hot' : ''}${has(f.other, c) ? ' is-other' : ''}${row[c] === null ? ' is-null' : ''}`}>{text(c === 'key' ? row.shown ?? row.key : row[c])}</span>)}
            </div>
          )
        })}
        {f.rows.length === 0 && <p className="v-empty">No rows yet</p>}
      </div>
    </div>
  )
}

function Flow({ visual, step }) {
  const { stations } = visual
  const f = visual.frames[step]
  const spot = i => ({ '--p': `${(i / (stations.length - 1)) * 100}%` })
  // The card keeps its last place while there is nothing to carry.
  return (
    <div className="v-flow">
      <div className="v-stations">{stations.map((s, i) => <div key={s} className={`v-station${f.at === i ? ' is-here' : ''}`} style={spot(i)}><b>{s}</b></div>)}</div>
      <div className="v-notes">{stations.map((s, i) => <p key={s} className={f.notes?.[i] ? 'is-shown' : ''} style={spot(i)}>{f.notes?.[i] ?? ''}</p>)}</div>
      <div className="v-line">
        {stations.map((s, i) => <i key={s} style={spot(i)} />)}
        <div className={`v-card${f.card ? '' : ' is-gone'}`} data-tone={f.tone} style={spot(f.at)}><span key={f.card}>{f.card}</span></div>
      </div>
    </div>
  )
}

function Lanes({ visual, step }) {
  const f = visual.frames[step]
  return (
    <div className="v-lanes">
      {visual.lanes.map((name, lane) => (
        <div key={name} className="v-lane"><span>{name}</span><div>{f.bars.filter(b => b.lane === lane).map(b => <i key={b.from} className={b.soft ? 'is-soft' : ''} data-tone={b.tone} style={{ left: `${b.from}%`, width: `${b.to - b.from}%` }}>{b.label}</i>)}</div></div>
      ))}
      <div className="v-clock"><i style={{ left: `${f.now}%` }} /></div>
    </div>
  )
}

const CELLS = 200
const FOUND = 137
const JUMPS = [100, 150, FOUND]
function Cells({ visual, step }) {
  const { read } = visual.frames[step]
  const { title = 'scans, 100 rows in each square', all = '20,000 rows read', one = '1 row read' } = visual
  return (
    <div className="v-cells">
      <p className="v-title">{title}</p>
      <div key={read}>{Array.from({ length: CELLS }, (_, i) => <i key={i} data-read={read === 'all' || (read === 'index' && JUMPS.includes(i)) || undefined} data-found={(read && i === FOUND) || undefined} style={{ animationDelay: read === 'all' ? `${i * 6}ms` : `${JUMPS.indexOf(i) * 350}ms` }} />)}</div>
      <p className="v-count">{read === 'all' ? all : read === 'index' ? one : 'Nothing read yet'}</p>
    </div>
  )
}

function Boxes({ visual, step }) {
  const { boxes, fresh } = visual.frames[step]
  // Room for the fullest step, so the page doesn't jump. A box is about 72 pixels tall.
  const most = Math.max(...visual.frames.map(f => Object.entries(f.boxes).reduce((n, [k, v]) => n + Math.max(k.length, String(v).length, 7) + 4, 0)))
  return (
    <div className="v-boxes" style={{ '--tall': `${Math.max(1, Math.ceil(most / 56)) * 78}px` }}>
      {Object.entries(boxes).map(([name, value]) => (
        <div key={name} className={`v-box${fresh.includes(name) ? ' is-fresh' : ''}${name === 'answer' ? ' is-answer' : ''}`}><span>{name}</span><b key={String(value)}>{String(value)}</b></div>
      ))}
    </div>
  )
}

// These are only for system design.
const Classes = lazy(() => import('./ClassPicture.jsx'))
const System = lazy(() => import('./traffic/Picture.jsx'))
const Talking = lazy(() => import('./services/TalkPicture.jsx'))

const KINDS = { table: Rows, flow: Flow, lanes: Lanes, cells: Cells, boxes: Boxes, classes: Classes, traffic: System, talk: Talking }
const SPEAKS = ['classes', 'traffic', 'talk'] // These describe themselves. For the others, the words above are enough.

const SHARE = 0.46 // of the height that the lesson has. More than that, and the picture would hide too much of the code.

/** The part of the window that the lesson scrolls in: its half of the page, or on a phone everything below the tools. */
function paneOf(box) {
  const brief = box.closest('.brief')
  if (brief && getComputedStyle(brief).overflowY === 'auto') { const { top, bottom } = brief.getBoundingClientRect(); return { scroller: brief, top, bottom } }
  return { scroller: window, top: brief ? 58 : 0, bottom: innerHeight }
}

/**
 * How far to scroll for a step. The lines it's about, from `first` to `last`, have to be between `top` and `edge`, where the
 * words begin. And if the `end` of it all can be on the screen with them, then that comes into view too.
 */
export function reach({ top, bottom, edge, first, last, end }) {
  const most = first - top
  const rest = end - bottom
  if (most < 0 || (rest > 0 && rest <= most)) return Math.min(most, Math.max(rest, 0))
  return last > edge ? Math.min(most, last - edge) : 0
}

/** The words stay at the lower edge while the code goes by. So does the picture, if there's room for it: `--under` is how much of them hangs below. */
function useStage(box, stage) {
  useLayoutEffect(() => {
    const fit = () => {
      const { top, bottom } = paneOf(box.current)
      const { offsetHeight: all, lastElementChild: picture } = stage.current
      stage.current.style.setProperty('--under', `${all > (bottom - top) * SHARE ? -picture.offsetHeight : 0}px`)
    }
    const watch = new ResizeObserver(fit)
    watch.observe(stage.current)
    watch.observe(box.current.closest('.brief') ?? document.documentElement)
    return () => watch.disconnect()
  }, [box, stage])
}

/** Plays a level's example one step at a time, at the learner's own pace. */
export default function Visual({ visual, code, kind, item, onDone }) {
  const [step, setStep] = useState(0)
  const Picture = KINDS[visual.kind]
  const f = visual.frames[step]
  const last = visual.frames.length - 1
  const box = useRef(null)
  const stage = useRef(null)
  const moved = useRef(false)
  useStage(box, stage)
  const go = to => { play('step'); moved.current = true; setStep(to) }
  // A step never changes something the learner can't see: the lines it's about come into view, and the picture with them, if both fit.
  useEffect(() => {
    if (!moved.current) return
    const { scroller, top, bottom } = paneOf(box.current)
    const all = box.current.getBoundingClientRect()
    const lit = [...box.current.querySelectorAll('.is-lit')].map(l => l.getBoundingClientRect())
    const words = stage.current.getBoundingClientRect()
    const beside = words.left > all.left + 1 // in a wide window
    const by = reach({
      top: top + 14, bottom, end: all.bottom, first: lit[0]?.top ?? all.top, last: lit.at(-1)?.bottom ?? all.top,
      edge: beside ? bottom : bottom - words.height - parseFloat(stage.current.style.getPropertyValue('--under')) - 10,
    })
    if (Math.abs(by) > 1) scroller.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [step])
  return (
    <div className="visual" ref={box}>
      {code && <CodeBlock kind={kind} lit={f.on}>{code}</CodeBlock>}
      <div className="v-stage" ref={stage}>
        <div className="v-band">
          <p className="v-say" aria-live="polite"><Rich>{f.say}</Rich></p>
          <div className="v-steps">
            <button onClick={() => go(step - 1)} disabled={step === 0}>Back</button>
            <span className="v-dots" role="img" aria-label={`Step ${step + 1} of ${last + 1}`}>{visual.frames.map((_, i) => <i key={i} data-on={i <= step || undefined} />)}</span>
            {step < last ? <button className="v-next" onClick={() => go(step + 1)}>Next step</button> : onDone ? <button className="v-next" onClick={onDone}>Your turn</button> : <button className="v-next" onClick={() => go(0)}>Watch again</button>}
          </div>
        </div>
        <div className="v-picture" data-kind={visual.kind} aria-hidden={!SPEAKS.includes(visual.kind) || undefined}><Suspense fallback={null}><Picture visual={visual} step={step} code={code} kind={kind} item={item} /></Suspense></div>
      </div>
    </div>
  )
}
