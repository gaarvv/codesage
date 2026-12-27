import { lazy, Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bullet, Rich, Stars } from '../components/Bits.jsx'
import Celebrate, { BigStars } from '../components/Celebrate.jsx'
import { CodeBlock, Editor } from '../components/Code.jsx'
import DataPeek from '../components/DataPeek.jsx'
import GivenFiles from '../components/GivenFiles.jsx'
import { Details } from '../components/Output.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import Owl from '../components/Owl.jsx'
import { go, Strip } from '../components/Lesson.jsx'
import Rails from '../components/Rails.jsx'
import { AskSage, SageReview } from '../components/Sage.jsx'
import Tabs from '../components/Tabs.jsx'
import Tiles from '../components/Tiles.jsx'
import { useEvenings } from '../components/traffic/useEvenings.js'
import Visual from '../components/Visual.jsx'
import { inLanguage } from '../content/language.js'
import { after, DAILY_POOL, levelById, lineOf } from '../content/lines.js'
import { loadCourse } from '../content/load.js'
import { TABLES } from '../content/railway.js'
import { readDrawing, wordsOf } from '../traffic/drawing.js'
import { VISUALS } from '../content/visuals.js'
import { indent } from '../engine/sources.js'
import { useGrader, waiting } from '../engine/useGrader.js'
import { dailyLevel, shuffle, starsFor } from '../game/rules.js'
import { play } from '../game/sound.js'
import { clearDraft, finishLevel, getProgress, saveDraft, useLanguage, workKey } from '../game/store.js'
import NotFound from './NotFound.jsx'
import '../styles/design.css'

// Only a few lessons of system design are drawings.
const Board = lazy(() => import('../components/traffic/Board.jsx'))
const System = lazy(() => import('../components/traffic/System.jsx'))
const Wanted = lazy(() => import('../components/traffic/Wanted.jsx'))

export default function Play() {
  const { id } = useParams()
  const level = levelById(id)
  if (!level) return <NotFound />
  return <Fetch key={id} level={level} />
}

/** The lesson itself arrives with its course, the first time one of its stops is opened. */
function Fetch({ level }) {
  const language = useLanguage()
  const lesson = inLanguage(use(loadCourse(level.line)).get(level.id), language)
  return lesson ? <Level level={lesson} /> : <NotFound />
}

function Learn({ level, onDone }) {
  return (
    <>
      <div className="sage-story">
        <Owl size={76} />
        <p className="bubble"><Rich>{level.story}</Rich></p>
      </div>
      <Visual visual={level.visual ?? VISUALS[level.id]} code={level.example} kind={level.kind} item={level} onDone={onDone} />
      <section className="points">
        <h2>Worth remembering</h2>
        <ul>{level.learn.map(p => <li key={p}><Rich>{p}</Rich></li>)}</ul>
      </section>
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
      {revealed && (level.kind === 'traffic' ? <Suspense fallback={null}><System text={level.solution} scene={level.scene} label="The answer" /></Suspense> : <CodeBlock kind={level.kind}>{pretty(level)}</CodeBlock>)}
      <AskSage level={level} code={code} problem={problem} onAsked={() => setHelp(h => ({ ...h, asked: true }))} />
    </section>
  )
}

/** Solutions are stored on one line; break them up for reading. */
function pretty({ solution, kind, mode, joiner }) {
  if (joiner === '\n') return indent(solution)
  if (kind === 'spring' || solution.includes('\n')) return solution
  if (kind === 'sql') return solution.replace(/ ,/g, ',').replace(/ (FROM|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|JOIN|LEFT JOIN|SET|VALUES|ON CONFLICT|DO UPDATE|RETURNING)(?= )/g, '\n$1').replace(/\nLEFT\n?JOIN/g, '\nLEFT JOIN').replace(/LEFT\nJOIN/g, 'LEFT JOIN').replace(/UPDATE\nSET/g, 'UPDATE SET').replace(/; /g, ';\n\n')
  if (kind === 'mongo') return mode === 'build' ? solution.replaceAll(' .', '.').replace('( ', '(').replace(' )', ')') : solution.replace(/\[\{/g, '[\n  {').replace(/\}, \{ \$/g, '},\n  { $').replace(/\}\]\)$/, '}\n])')
  return solution.replace(/([;{]) (?=(const|return|if|app|res|await|tickets|console|try|constructor|this|super|arrive)\b)/g, (_, c) => `${c === ';' ? '' : c}\n  `).replace(/ \}\n/g, '\n}\n')
}

/** Sage's one-line verdict, above the details. */
const verdict = (result, building) => {
  if (!result) return { mood: 'calm', text: building ? 'Build your code, then press Run. I’ll switch the signal if it’s right.' : 'Write your code, then press Run. You can run it as often as you like.' }
  if (result.failure) return { mood: 'worried', text: result.failure }
  if (result.error) return { mood: 'worried', text: 'Your code stopped with an error. Here’s what it said.' }
  return result.ok ? { mood: 'happy', text: 'The signal is green. Nice work.' } : { mood: 'worried', text: `Not yet. ${result.message}` }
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
  const isDaily = params.has('daily') && dailyLevel(DAILY_POOL).id === level.id
  const building = level.mode === 'build'
  const drawn = level.kind === 'traffic'
  const [tab, setTab] = useState('learn')
  // In system design, the language can change at any time. Each one keeps its own code and result.
  const key = workKey(level)
  const [work, setWork] = useState({})
  const { code = getProgress().drafts[key] ?? level.starter ?? '', result = null, reward = null } = work[key] ?? {}
  const update = useCallback(change => setWork(all => ({ ...all, [key]: { ...all[key], ...change } })), [key])
  const [picked, setPicked] = useState([])
  const [order] = useState(() => shuffle(level.tiles?.map((_, i) => i) ?? []))
  const [help, setHelp] = useState({ hints: 0, asked: false, revealed: false })
  const [party, setParty] = useState(false)
  const grader = useGrader(level.kind)
  const { status, busy, check, here } = grader
  const bench = useRef(null)
  const next = after(level)

  const source = building ? picked.map(i => level.tiles[i]).join(level.joiner ?? ' ') : code
  const schema = useMemo(() => Object.fromEntries(
    [...Object.entries(level.extraTables ?? {}), ...(level.tables ?? []).map(t => [t, TABLES[t]])].map(([n, t]) => [n, t.columns.map(c => c[0])]),
  ), [level])
  const effort = { hints: help.hints + (help.asked ? 1 : 0), revealed: help.revealed }

  const hasData = level.tables?.length || level.collections?.length || level.extraTables || level.data
  const TABS = [['learn', 'Learn'], hasData && ['data', 'Data'], level.given && ['files', 'Files'], ['help', 'Help']].filter(Boolean)

  useEffect(() => { document.title = `${level.name} | CodeSage` }, [level])

  const edit = useCallback(value => { update({ code: value }); saveDraft(key, value) }, [key, update])

  const mark = outcome => update({ result: outcome, reward: outcome.ok ? finishLevel(level.id, { ...effort, isDaily }) : null })
  const tell = outcome => {
    if (outcome.ok) {
      play('depart')
      // Let the train pull away before covering the scene.
      setTimeout(() => { if (here()) setParty(true) }, 900)
    } else {
      play('wrong')
      requestAnimationFrame(() => bench.current?.querySelector(drawn ? '.verdict' : '.sage-line')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    }
  }
  const run = async () => {
    if (busy || !source.trim()) return
    const outcome = await check(level.id, source)
    if (!outcome) return
    mark(outcome)
    tell(outcome)
  }
  const evenings = useEvenings({ item: level, value: code, grader, onMark: mark, onTold: tell })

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
    else clearDraft(key)
    update({ code: level.starter ?? '', result: null, reward: null })
  }

  const problem = result && !result.ok ? result.failure ?? result.error?.message ?? [...new Set([result.message, ...(result.tests ?? []).filter(t => !t.ok).map(t => t.message)])].join(' ') : ''
  const says = busy ? { mood: 'thinking', text: waiting(status, level.kind) } : verdict(result, building)

  return (
    <div className={`play${level.language ? ' has-langs' : ''}${drawn ? ' is-traffic' : ''}`} data-line={level.line}>
      <div className="play-head">
        <Link to={`/map/${level.line}`} className="play-line" aria-label={`${lineOf(level.line).name} line map`}><Bullet line={level.line} /></Link>
        <Strip item={level} arrived={Boolean(reward) && !evenings.playing} />
        <span className="play-xp">{level.xp} XP{isDaily && ', plus today’s bonus'}</span>
      </div>

      <article className="brief">
        <h1>{level.title}</h1>
        <Tabs tabs={TABS} open={tab} onOpen={setTab} label="Lesson" />
        <div className="lesson" id="lesson" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {/* Kept mounted, so the explainer stays on its step while you look at the data. */}
          <div className="lesson-part" hidden={tab !== 'learn'}><Learn level={level} onDone={yourTurn} /></div>
          {tab === 'data' && <DataPeek tables={level.tables} extra={level.extraTables} collections={level.collections} data={level.data} />}
          {tab === 'files' && <GivenFiles files={level.given} kind={level.kind} />}
          <div className="lesson-part" hidden={tab !== 'help'}><Help level={level} code={drawn ? wordsOf(code, level.scene) : source} problem={problem} help={help} setHelp={setHelp} onReveal={() => setHelp(h => ({ ...h, revealed: true }))} /></div>
        </div>
      </article>

      <div className="bench" ref={bench} data-result={result ? (result.ok ? 'go' : 'stop') : undefined}>
        <section className="goal" tabIndex={-1}>
          <h2>Your job</h2>
          <Stars count={starsFor(effort)} size={22} />
          {level.language && <LanguageSwitch language={level.language} />}
          <p><Rich>{level.task}</Rich></p>
          {drawn && <Suspense fallback={null}><Wanted goals={level.tests} tests={result?.tests} drawing={readDrawing(code)} old={evenings.isNew} playing={evenings.playing || busy} /></Suspense>}
        </section>
        {drawn && (
          <Suspense fallback={<div className="board-sky" />}>
            <Board item={level} value={code} onChange={edit} {...evenings.board}>
              <button className="btn btn-quiet" onClick={startAgain}>Start again</button>
              {reward && !party && !evenings.playing && <Link className="btn btn-line" to={next?.to ?? '/map'}>{next ? go(next) : 'Back to the map'}</Link>}
            </Board>
          </Suspense>
        )}
        {!drawn && <section className="bench-code" aria-label="Your code">
          {building
            ? <Tiles tiles={level.tiles} order={order} picked={picked} onChange={setPicked} stacked={level.joiner === '\n'} guide={nextTile(level, picked)} />
            : <Editor key={key} kind={level.kind} schema={schema} value={code} onChange={edit} onRun={run} label="Code editor. Press Escape then Tab to leave." />}
          <div className="bench-bar">
            <button className="btn btn-main btn-big" onClick={run} disabled={busy || !source.trim()}>{busy ? 'Running…' : 'Run'}</button>
            <button className="btn btn-quiet" onClick={startAgain}>Start again</button>
            {reward && !party && <Link className="btn btn-line" to={next?.to ?? '/map'}>{next ? go(next) : 'Back to the map'}</Link>}
            {!building && !reward && <span className="quiet wide-only">{level.kind === 'spring' ? 'Imports are added for you' : 'Ctrl or ⌘ + Enter runs it'}</span>}
          </div>
        </section>}
        {!drawn && <section className="bench-out" aria-label="Result">
          <Rails line={level.line} state={busy ? 'check' : !result ? 'wait' : result.ok ? 'go' : 'stop'} />
          <div className="sage-line" role="status"><Owl size={58} mood={says.mood} /><p className="bubble">{says.text}</p></div>
          {result && !busy && <div className="details"><Details level={level} result={result} />{reward && <SageReview language={level.language ?? level.kind} code={source} />}</div>}
        </section>}
      </div>
      {party && (
        <Celebrate line={level.line} reward={reward} title={`Arrived at ${level.name}`} learned={level.takeaway} next={next} onClose={() => setParty(false)}>
          <BigStars count={reward.stars} />
        </Celebrate>
      )}
    </div>
  )
}
