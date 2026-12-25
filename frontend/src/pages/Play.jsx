import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bullet, Rich, Stars } from '../components/Bits.jsx'
import Celebrate from '../components/Celebrate.jsx'
import { CodeBlock, Editor } from '../components/Code.jsx'
import DataPeek from '../components/DataPeek.jsx'
import { Checks, DataTable, Docs, Logs, Problem } from '../components/Output.jsx'
import Owl from '../components/Owl.jsx'
import Rails from '../components/Rails.jsx'
import { AskSage, SageReview } from '../components/Sage.jsx'
import Tiles from '../components/Tiles.jsx'
import Visual from '../components/Visual.jsx'
import { ALL_LEVELS, levelById, lineOf, nextOnLine } from '../content/lines.js'
import { TABLES } from '../content/railway.js'
import { VISUALS } from '../content/visuals.js'
import { grade, warm } from '../engine/client.js'
import { dailyLevel, shuffle, starsFor } from '../game/rules.js'
import { play } from '../game/sound.js'
import { clearDraft, finishLevel, getProgress, saveDraft, useProgress } from '../game/store.js'
import NotFound from './NotFound.jsx'

export default function Play() {
  const { id } = useParams()
  const level = levelById(id)
  if (!level) return <NotFound />
  return <Level key={id} level={level} />
}

/** The strip of stops along the top, with a train at the current one. */
function Strip({ level, arrived }) {
  const { done } = useProgress()
  const line = lineOf(level.line)
  const index = line.levels.findIndex(l => l.id === level.id)
  const spot = Math.min(index + (arrived ? 0.5 : 0), line.levels.length - 1)
  return (
    <nav className="strip" aria-label={`${line.name} line`} style={{ '--stops': line.levels.length }}>
      <ol>
        {line.levels.map(l => (
          <li key={l.id}><Link to={`/play/${l.id}`} aria-current={l.id === level.id ? 'page' : undefined} className={done[l.id] ? 'is-done' : ''} title={l.name}><span className="sr-only">{l.name}{done[l.id] ? ', finished' : ''}</span></Link></li>
        ))}
      </ol>
      <span className="strip-train" style={{ '--at': spot }} aria-hidden="true" />
    </nav>
  )
}

function Learn({ level, onDone }) {
  return (
    <>
      <div className="sage-story">
        <Owl size={76} />
        <p className="bubble">{level.story}</p>
      </div>
      <Visual visual={VISUALS[level.id]} code={level.example} kind={level.kind} onDone={onDone} />
      <section className="points">
        <h2>Worth remembering</h2>
        <ul>{level.learn.map(p => <li key={p}><Rich>{p}</Rich></li>)}</ul>
      </section>
    </>
  )
}

function Files({ given }) {
  return (
    <>
      <p className="quiet">These files are already part of the app, so your code can use everything in them.</p>
      {given.map(f => <section key={f.name} className="file"><h2>{f.name}</h2><CodeBlock kind="spring">{f.code}</CodeBlock></section>)}
    </>
  )
}

function Help({ level, code, problem, help, setHelp, onReveal }) {
  const { hints, revealed } = help
  return (
    <section className="help">
      <div className="sage-story"><Owl size={76} mood="thinking" /><p className="bubble">Take your time. With no help you earn 3 stars, with any help 2, and with the answer 1. You can replay a stop later to get the rest.</p></div>
      <ol className="hints" aria-live="polite">
        {level.hints.slice(0, hints).map(h => <li key={h}><Rich>{h}</Rich></li>)}
      </ol>
      <div className="help-actions">
        {hints < level.hints.length
          ? <button className="btn btn-line" onClick={() => setHelp(h => ({ ...h, hints: h.hints + 1 }))}>{hints === 0 ? 'Show a hint' : 'Show another hint'}</button>
          : !revealed && <button className="btn btn-quiet" onClick={onReveal}>Show the answer</button>}
      </div>
      {revealed && <CodeBlock kind={level.kind}>{pretty(level)}</CodeBlock>}
      <AskSage level={level} code={code} problem={problem} onAsked={() => setHelp(h => ({ ...h, asked: true }))} />
    </section>
  )
}

/** Solutions are stored on one line; break them up for reading. */
function pretty({ solution, kind, mode, joiner }) {
  if (kind === 'spring') return solution
  if (kind === 'sql') return solution.replace(/ ,/g, ',').replace(/ (FROM|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|JOIN|LEFT JOIN|SET|VALUES|ON CONFLICT|DO UPDATE|RETURNING)(?= )/g, '\n$1').replace(/\nLEFT\n?JOIN/g, '\nLEFT JOIN').replace(/LEFT\nJOIN/g, 'LEFT JOIN').replace(/UPDATE\nSET/g, 'UPDATE SET').replace(/; /g, ';\n\n')
  if (kind === 'mongo') return mode === 'build' ? solution.replaceAll(' .', '.').replace('( ', '(').replace(' )', ')') : solution.replace(/\[\{/g, '[\n  {').replace(/\}, \{ \$/g, '},\n  { $').replace(/\}\]\)$/, '}\n])')
  return joiner ? solution : solution.replace(/([;{]) (?=(const|return|if|app|res|await|tickets|console|try|constructor|this|super|arrive)\b)/g, (_, c) => `${c === ';' ? '' : c}\n  `).replace(/ \}\n/g, '\n}\n')
}

/** Sage's one-line verdict, above the details. */
const verdict = (result, building) => {
  if (!result) return { mood: 'calm', text: building ? 'Build your code, then press Run. I’ll switch the signal if it’s right.' : 'Write your code, then press Run. You can run it as often as you like.' }
  if (result.failure) return { mood: 'worried', text: result.failure }
  if (result.error) return { mood: 'worried', text: 'Your code stopped with an error. Here’s what it said.' }
  return result.ok ? { mood: 'happy', text: 'The signal is green. Nice work.' } : { mood: 'worried', text: `Not yet. ${result.message}` }
}

function Details({ level, result }) {
  if (result.failure) return null
  if (result.error) return <><Problem error={result.error} /><Logs logs={result.logs} /></>
  const wrong = !result.ok && (result.expected !== undefined && result.expected !== null)
  const mine = level.verify ? 'The data after your code' : 'Your result'
  if (result.tests) return <><Checks tests={result.tests} /><Logs logs={result.logs} /></>
  return (
    <div className="compare">
      {level.kind === 'sql' && <div><h3>{mine}</h3>{result.table ? <DataTable table={result.table} caption="Your result" /> : <p className="quiet">No rows were returned.</p>}</div>}
      {level.kind === 'sql' && wrong && <div><h3>What we need</h3><DataTable table={result.expected} caption="Expected result" /></div>}
      {level.kind === 'mongo' && <div><h3>{mine}</h3><Docs docs={result.docs} /></div>}
      {level.kind === 'mongo' && wrong && <div><h3>What we need</h3><Docs docs={result.expected} /></div>}
    </div>
  )
}

/** On the very first stop, point at the next tile until the learner gets the idea. */
function nextTile(level, picked) {
  if (level.id !== 'sql-1' || getProgress().done['sql-1']) return null
  const wanted = level.solution.split(' ')
  const soFar = picked.every((t, i) => level.tiles[t] === wanted[i])
  return soFar && picked.length < wanted.length ? level.tiles.indexOf(wanted[picked.length]) : null
}

function Level({ level }) {
  const [params] = useSearchParams()
  const isDaily = params.has('daily') && dailyLevel(ALL_LEVELS).id === level.id
  const building = level.mode === 'build'
  const [tab, setTab] = useState('learn')
  const [code, setCode] = useState(() => getProgress().drafts[level.id] ?? level.starter ?? '')
  const [picked, setPicked] = useState([])
  const [order] = useState(() => shuffle(level.tiles?.map((_, i) => i) ?? []))
  const [help, setHelp] = useState({ hints: 0, asked: false, revealed: false })
  const [status, setStatus] = useState('idle') // idle | loading | running
  const [result, setResult] = useState(null)
  const [reward, setReward] = useState(null)
  const [party, setParty] = useState(false)
  const alive = useRef(true)
  const bench = useRef(null)
  const next = nextOnLine(level)

  const source = building ? picked.map(i => level.tiles[i]).join(level.joiner ?? ' ') : code
  const schema = useMemo(() => Object.fromEntries(
    [...Object.entries(level.extraTables ?? {}), ...(level.tables ?? []).map(t => [t, TABLES[t]])].map(([n, t]) => [n, t.columns.map(c => c[0])]),
  ), [level])
  const effort = { hints: help.hints + (help.asked ? 1 : 0), revealed: help.revealed }

  const hasData = level.tables?.length || level.collections?.length || level.extraTables
  const TABS = [['learn', 'Learn'], hasData && ['data', 'Data'], level.given && ['files', 'Files'], ['help', 'Help']].filter(Boolean)

  useEffect(() => {
    alive.current = true
    document.title = `${level.name} | CodeSage`
    warm(level.kind).catch(() => {}) // Any failure is reported when the learner presses Run.
    return () => { alive.current = false }
  }, [level])

  const edit = useCallback(value => { setCode(value); saveDraft(level.id, value) }, [level.id])

  const run = async () => {
    if (status !== 'idle' || !source.trim()) return
    setStatus('loading')
    let outcome
    try {
      await warm(level.kind)
      if (!alive.current) return
      setStatus('running')
      outcome = await grade(level.kind, level.id, source)
    } catch (e) {
      outcome = { ok: false, failure: e.message }
    }
    if (!alive.current) return
    setStatus('idle')
    setResult(outcome)
    if (outcome.ok) {
      setReward(finishLevel(level.id, { ...effort, isDaily }))
      play('depart')
      // Let the train pull away before covering the scene.
      setTimeout(() => { if (alive.current) setParty(true) }, 900)
    } else {
      setReward(null)
      play('wrong')
      requestAnimationFrame(() => bench.current?.querySelector('.sage-line')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    }
  }

  /** From the explainer to the job, which is further down the page on a phone. */
  const yourTurn = () => {
    const goal = bench.current.querySelector('.goal')
    goal.scrollIntoView({ block: 'start', behavior: 'smooth' })
    goal.focus({ preventScroll: true })
    goal.classList.remove('is-called')
    void goal.offsetWidth // restarts the animation
    goal.classList.add('is-called')
  }

  const startAgain = () => {
    if (building) setPicked([])
    else { setCode(level.starter); clearDraft(level.id) }
    setResult(null)
    setReward(null)
  }

  const problem = result && !result.ok ? result.failure ?? result.error?.message ?? [result.message, ...(result.tests ?? []).filter(t => !t.ok).map(t => t.message)].join(' ') : ''
  const busy = status !== 'idle'
  const says = busy ? { mood: 'thinking', text: status === 'loading' && level.kind === 'sql' ? 'Starting Postgres. The first time, it downloads about 5 MB.' : 'Checking your code…' } : verdict(result, building)

  return (
    <div className="play" data-line={level.line}>
      <div className="play-head">
        <Link to={`/map/${level.line}`} className="play-line" aria-label={`${lineOf(level.line).name} line map`}><Bullet line={level.line} /></Link>
        <Strip level={level} arrived={Boolean(reward)} />
        <span className="play-xp">{level.xp} XP{isDaily && ', plus today’s bonus'}</span>
      </div>

      <article className="brief">
        <h1>{level.title}</h1>
        <div className="big-tabs" role="tablist" aria-label="Lesson">
          {TABS.map(([id, name]) => <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="lesson" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={e => {
            const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
            if (!step) return
            const to = TABS[(TABS.findIndex(t => t[0] === tab) + step + TABS.length) % TABS.length][0]
            setTab(to)
            document.getElementById(`tab-${to}`).focus()
          }}>{name}</button>)}
        </div>
        <div className="lesson" id="lesson" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {/* Kept mounted, so the explainer stays on its step while you look at the data. */}
          <div className="lesson-part" hidden={tab !== 'learn'}><Learn level={level} onDone={yourTurn} /></div>
          {tab === 'data' && <DataPeek tables={level.tables} extra={level.extraTables} collections={level.collections} />}
          {tab === 'files' && <Files given={level.given} />}
          <div className="lesson-part" hidden={tab !== 'help'}><Help level={level} code={source} problem={problem} help={help} setHelp={setHelp} onReveal={() => setHelp(h => ({ ...h, revealed: true }))} /></div>
        </div>
      </article>

      <div className="bench" ref={bench} data-result={result ? (result.ok ? 'go' : 'stop') : undefined}>
        <section className="goal" tabIndex={-1}>
          <h2>Your job</h2>
          <Stars count={starsFor(effort)} size={22} />
          <p><Rich>{level.task}</Rich></p>
        </section>
        <section className="bench-code" aria-label="Your code">
          {building
            ? <Tiles tiles={level.tiles} order={order} picked={picked} onChange={setPicked} stacked={level.joiner === '\n'} guide={nextTile(level, picked)} />
            : <Editor kind={level.kind} schema={schema} value={code} onChange={edit} onRun={run} label="Code editor. Press Escape then Tab to leave." />}
          <div className="bench-bar">
            <button className="btn btn-main btn-big" onClick={run} disabled={busy || !source.trim()}>{busy ? 'Running…' : 'Run'}</button>
            <button className="btn btn-quiet" onClick={startAgain}>Start again</button>
            {reward && !party && <Link className="btn btn-line" to={next ? `/play/${next.id}` : '/map'}>{next ? 'Next stop' : 'Back to the map'}</Link>}
            {!building && !reward && <span className="quiet wide-only">{level.kind === 'spring' ? 'Imports are added for you' : 'Ctrl or ⌘ + Enter runs it'}</span>}
          </div>
        </section>
        <section className="bench-out" aria-label="Result">
          <Rails line={level.line} state={busy ? 'check' : !result ? 'wait' : result.ok ? 'go' : 'stop'} />
          <div className="sage-line" role="status"><Owl size={58} mood={says.mood} /><p className="bubble">{says.text}</p></div>
          {result && !busy && <div className="details"><Details level={level} result={result} />{reward && <SageReview language={level.kind} code={source} />}</div>}
        </section>
      </div>
      {party && <Celebrate level={level} reward={reward} onClose={() => setParty(false)} />}
    </div>
  )
}
