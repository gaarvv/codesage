import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bullet, Rich, Stars } from '../components/Bits.jsx'
import { CodeBlock, Editor } from '../components/Code.jsx'
import DataPeek from '../components/DataPeek.jsx'
import { Checks, DataTable, Docs, Logs, Problem } from '../components/Output.jsx'
import { AskSage, SageReview } from '../components/Sage.jsx'
import Tiles from '../components/Tiles.jsx'
import { ALL_LEVELS, levelById, lineOf, nextOnLine } from '../content/lines.js'
import { TABLES } from '../content/railway.js'
import { grade, warm } from '../engine/client.js'
import { dailyLevel, rankFor, shuffle } from '../game/rules.js'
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

function Help({ level, code, problem, help, setHelp, onReveal }) {
  const { hints, revealed } = help
  return (
    <section className="help">
      <h2>Stuck?</h2>
      <p className="quiet">Solving it alone earns 3 stars. Any help leaves you 2, and seeing the answer leaves 1. You can always replay for the rest.</p>
      <ol className="hints" aria-live="polite">
        {level.hints.slice(0, hints).map(h => <li key={h}><Rich>{h}</Rich></li>)}
      </ol>
      <div className="help-actions">
        {hints < level.hints.length
          ? <button className="btn btn-quiet" onClick={() => setHelp(h => ({ ...h, hints: h.hints + 1 }))}>{hints === 0 ? 'Show a hint' : 'Show another hint'}</button>
          : !revealed && <button className="btn btn-quiet" onClick={onReveal}>Show the answer</button>}
      </div>
      {revealed && <CodeBlock kind={level.kind}>{pretty(level)}</CodeBlock>}
      <AskSage level={level} code={code} problem={problem} onAsked={() => setHelp(h => ({ ...h, asked: true }))} />
    </section>
  )
}

/** Solutions are stored on one line; break them up for reading. */
function pretty({ solution, kind, mode, joiner }) {
  if (kind === 'sql') return solution.replace(/ ,/g, ',').replace(/ (FROM|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|JOIN|LEFT JOIN|SET|VALUES|ON CONFLICT|DO UPDATE|RETURNING)(?= )/g, '\n$1').replace(/\nLEFT\n?JOIN/g, '\nLEFT JOIN').replace(/LEFT\nJOIN/g, 'LEFT JOIN').replace(/UPDATE\nSET/g, 'UPDATE SET').replace(/; /g, ';\n\n')
  if (kind === 'mongo') return mode === 'build' ? solution.replaceAll(' .', '.').replace('( ', '(').replace(' )', ')') : solution.replace(/\[\{/g, '[\n  {').replace(/\}, \{ \$/g, '},\n  { $').replace(/\}\]\)$/, '}\n])')
  return joiner ? solution : solution.replace(/([;{]) (?=(const|return|if|app|res|await|tickets|console|try|constructor|this|super|arrive)\b)/g, (_, c) => `${c === ';' ? '' : c}\n  `).replace(/ \}\n/g, '\n}\n')
}

function Arrival({ level, reward, code }) {
  const next = nextOnLine(level)
  const { xp } = useProgress()
  const rankUp = rankFor(reward.xpBefore).index < rankFor(xp).index
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [])
  return (
    <section className="arrival" data-line={level.line}>
      <div className="arrival-sign">
        <h2 ref={heading} tabIndex={-1}>{level.boss ? `End of the ${lineOf(level.line).name} line` : `Arrived at ${level.name}`}</h2>
        <Stars count={reward.stars} size={30} />
        <p className="arrival-xp">{reward.gained > 0 ? `+${reward.gained} XP` : 'Already collected'}{reward.bonus > 0 && ' with today’s bonus'}</p>
      </div>
      <div className="arrival-body">
        {rankUp && <p className="arrival-news">You’ve been promoted to <b>{rankFor(xp).name}</b>.</p>}
        {reward.stamps.map(s => <p key={s.id} className="arrival-news">New stamp in your logbook: <b>{s.name}</b>.</p>)}
        <p><Rich>{level.takeaway}</Rich></p>
        <div className="actions">
          {next ? <Link className="btn btn-main" to={`/play/${next.id}`}>Next stop: {next.boss ? 'Terminus' : next.name}</Link> : <Link className="btn btn-main" to="/map">Choose another line</Link>}
          {!next && <Link className="btn btn-quiet" to="/logbook">Open your logbook</Link>}
        </div>
        <SageReview language={level.kind} code={code} />
      </div>
    </section>
  )
}

function Result({ level, result }) {
  if (result.failure) return <div className="problem" role="alert"><b>{result.failure}</b></div>
  if (result.error) return <><Problem error={result.error} /><Logs logs={result.logs} /></>
  const wrong = !result.ok && (result.expected !== undefined && result.expected !== null)
  return (
    <>
      {!result.ok && <p className="verdict" role="alert"><b>Not yet.</b> {result.message}</p>}
      {level.kind === 'node' && <><Checks tests={result.tests} /><Logs logs={result.logs} /></>}
      {level.kind === 'sql' && (
        <div className="compare">
          <div><h3>{level.verify ? 'The data after your code' : 'Your result'}</h3>{result.table ? <DataTable table={result.table} caption="Your result" /> : <p className="quiet">No rows were returned.</p>}</div>
          {wrong && <div><h3>Expected</h3><DataTable table={result.expected} caption="Expected result" /></div>}
        </div>
      )}
      {level.kind === 'mongo' && (
        <div className="compare">
          <div><h3>{level.verify ? 'The data after your code' : 'Your result'}</h3><Docs docs={result.docs} /></div>
          {wrong && <div><h3>Expected</h3><Docs docs={result.expected} /></div>}
        </div>
      )}
    </>
  )
}

const LOADING = { sql: 'Starting Postgres. The first time, it downloads about 5 MB.', mongo: 'Starting…', node: 'Starting…' }

function Level({ level }) {
  const [params] = useSearchParams()
  const isDaily = params.has('daily') && dailyLevel(ALL_LEVELS).id === level.id
  const building = level.mode === 'build'
  const [code, setCode] = useState(() => getProgress().drafts[level.id] ?? level.starter ?? '')
  const [picked, setPicked] = useState([])
  const [order] = useState(() => shuffle(level.tiles?.map((_, i) => i) ?? []))
  const [help, setHelp] = useState({ hints: 0, asked: false, revealed: false })
  const [status, setStatus] = useState('idle') // idle | loading | running
  const [result, setResult] = useState(null)
  const [reward, setReward] = useState(null)
  const output = useRef(null)
  const alive = useRef(true)

  const source = building ? picked.map(i => level.tiles[i]).join(level.joiner ?? ' ') : code
  const schema = useMemo(() => Object.fromEntries(
    [...Object.entries(level.extraTables ?? {}), ...(level.tables ?? []).map(t => [t, TABLES[t]])].map(([n, t]) => [n, t.columns.map(c => c[0])]),
  ), [level])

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
    setReward(null)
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
      setReward(finishLevel(level.id, { hints: help.hints + (help.asked ? 1 : 0), revealed: help.revealed, isDaily }))
      play('arrive')
    } else {
      play('wrong')
      requestAnimationFrame(() => output.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    }
  }

  const startAgain = () => {
    if (building) setPicked([])
    else { setCode(level.starter); clearDraft(level.id) }
    setResult(null)
    setReward(null)
  }

  const problem = result && !result.ok ? result.failure ?? result.error?.message ?? [result.message, ...(result.tests ?? []).filter(t => !t.ok).map(t => t.message)].join(' ') : ''

  return (
    <div className="play" data-line={level.line}>
      <div className="play-head">
        <Bullet line={level.line} />
        <Strip level={level} arrived={Boolean(reward)} />
        <span className="play-xp"><b>{level.name}</b> {level.xp} XP{isDaily && ', plus today’s bonus'}</span>
      </div>

      <article className="brief">
        <h1>{level.title}</h1>
        <p className="story">{level.story}</p>
        <section className="learn">
          {level.learn.map(p => <p key={p}><Rich>{p}</Rich></p>)}
          <h3>For example</h3>
          <CodeBlock kind={level.kind}>{level.example}</CodeBlock>
        </section>
        <section className="task"><h2>Your job</h2><p><Rich>{level.task}</Rich></p></section>
        <DataPeek tables={level.tables} extra={level.extraTables} collections={level.collections} />
        <Help level={level} code={source} problem={problem} help={help} setHelp={setHelp} onReveal={() => setHelp(h => ({ ...h, revealed: true }))} />
      </article>

      <div className={`bench${reward ? ' is-arrived' : ''}`}>
        <section className="bench-code" aria-label="Your code">
          {building
            ? <Tiles tiles={level.tiles} order={order} picked={picked} onChange={setPicked} stacked={level.joiner === '\n'} />
            : <Editor kind={level.kind} schema={schema} value={code} onChange={edit} onRun={run} label="Code editor. Press Escape then Tab to leave." />}
          <div className="bench-bar">
            <button className="btn btn-main" onClick={run} disabled={status !== 'idle' || !source.trim()}>{status === 'idle' ? 'Run' : 'Running…'}</button>
            <button className="btn btn-quiet" onClick={startAgain}>Start again</button>
            {!building && <span className="quiet wide-only">Ctrl or ⌘ + Enter runs your code</span>}
          </div>
        </section>
        <section className="bench-out" ref={output} aria-label="Result">
          {status === 'loading' && <p className="quiet">{LOADING[level.kind]}</p>}
          {reward && <Arrival level={level} reward={reward} code={source} />}
          {result && status === 'idle' ? <Result level={level} result={result} /> : status === 'idle' && <p className="quiet">{building ? 'Build your code, then run it. The result appears here.' : 'Run your code to see the result here. You can run it as often as you like.'}</p>}
        </section>
      </div>
    </div>
  )
}
