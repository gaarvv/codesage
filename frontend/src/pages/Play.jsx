import { lazy, Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Rich, Stars } from '../components/Bits.jsx'
import Celebrate, { BigStars } from '../components/Celebrate.jsx'
import { CodeBlock, Editor } from '../components/Code.jsx'
import { pin, Spots, withFault } from '../components/fault.js'
import Cases from '../components/Cases.jsx'
import DataPeek from '../components/DataPeek.jsx'
import GivenFiles from '../components/GivenFiles.jsx'
import { Details, Upcoming } from '../components/Output.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import Incident, { Afterwards } from '../components/Incident.jsx'
import Owl from '../components/Owl.jsx'
import Gaps from '../components/Gaps.jsx'
import { Divider } from '../components/Grip.jsx'
import { Again, Go } from '../components/Icons.jsx'
import { go } from '../components/Lesson.jsx'
import Rails from '../components/Rails.jsx'
import Reset from '../components/Reset.jsx'
import { AskSage, SageReview } from '../components/Sage.jsx'
import Tiles from '../components/Tiles.jsx'
import { useEvenings } from '../components/traffic/useEvenings.js'
import Visual from '../components/Visual.jsx'
import WorkBar, { inColumn, Modes, PartHead, Result, useSlow } from '../components/WorkBar.jsx'
import { fillGaps, gapsFor, pretty } from '../content/gaps.js'
import { loadCases } from '../content/cases.js'
import { inStep, reindent, writes } from '../content/indent.js'
import { inLanguage } from '../content/language.js'
import { after, DAILY_POOL, levelById } from '../content/lines.js'
import { loadCourse } from '../content/load.js'
import { TABLES } from '../content/railway.js'
import { readDrawing, wordsOf } from '../traffic/drawing.js'
import { VISUALS } from '../content/visuals.js'
import { wordsOf as wordsSaid } from '../engine/interviewEngine.js'
import { useGrader, waiting } from '../engine/useGrader.js'
import { dailyLevel, shuffle, starsFor } from '../game/rules.js'
import { play } from '../game/sound.js'
import { clearDraft, finishLevel, getProgress, saveDraft, setFolded, setTyping, unfold, useLanguage, useStep, useTyping, workKey } from '../game/store.js'
import NotFound from './NotFound.jsx'
import '../styles/design.css'

const NAMES = { sql: 'SQL', mongo: 'MongoDB', node: 'JavaScript', spring: 'Java' } // What stands above the code, if it isn't in a file.

// Only a few lessons of system design are drawings.
const Board = lazy(() => import('../components/traffic/Board.jsx'))
const System = lazy(() => import('../components/traffic/System.jsx'))
const Wanted = lazy(() => import('../components/traffic/Wanted.jsx'))
// And one of them is a conversation.
const Dialogue = lazy(() => import('../components/Dialogue.jsx'))

export default function Play() {
  const { id } = useParams()
  const level = levelById(id)
  if (!level) return <NotFound />
  return <Fetch key={id} level={level} />
}

/** The lesson itself arrives with its course, the first time one of its stops is opened. */
function Fetch({ level }) {
  const language = useLanguage()
  const step = useStep()
  const found = inLanguage(use(loadCourse(level.line)).get(level.id), language)
  const lesson = useMemo(() => found && inStep(found, step), [found, step])
  if (found) loadCases(found) // They come with the lesson, so that nothing moves when they arrive.
  return lesson ? <Level level={lesson} /> : <NotFound />
}

function Learn({ level, onDone, children }) {
  return (
    <>
      <div className="sage-story">
        <Owl size={76} />
        <p className="bubble"><Rich>{level.story}</Rich></p>
      </div>
      {children ?? <Visual visual={level.visual ?? VISUALS[level.id]} code={level.example} kind={writes(level)} item={level} onDone={onDone} />}
      <Suspense fallback={null}><Cases level={level} /></Suspense>
      {!children && (
        <>
          <section className="points">
            <h2>Worth remembering</h2>
            <ul>{level.learn.map(p => <li key={p}><Rich>{p}</Rich></li>)}</ul>
          </section>
          {level.used && <p className="big-software"><b>In big software: </b><Rich>{level.used}</Rich></p>}
        </>
      )}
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
      {revealed && (level.moments ? <GoodAnswers moments={level.moments} /> : level.kind === 'traffic' ? <Suspense fallback={null}><System text={level.solution} scene={level.scene} label="The answer" /></Suspense> : <CodeBlock kind={writes(level)}>{pretty(level)}</CodeBlock>)}
      {writes(level) === 'spring' && <p className="quiet">You don’t need to write imports. They’re added for you.</p>}
      <AskSage level={level} code={code} problem={problem} onAsked={() => setHelp(h => ({ ...h, asked: true }))} />
    </section>
  )
}

/** What somebody would like to hear in an interview, and why. */
const GoodAnswers = ({ moments }) => <dl className="said-well">{moments.map(({ asks, replies }) => <div key={asks}><dt><Rich>{asks}</Rich></dt><dd><Rich>{replies.find(r => !r.why).say}</Rich></dd></div>)}</dl>

/** Sage's one-line verdict, above the details. */
const verdict = result => {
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

/** Makes the job flash, as it has just become the thing to do. */
function callGoal(goal) {
  goal.classList.remove('is-called')
  void goal.offsetWidth // restarts the animation
  goal.classList.add('is-called')
}

const gapsLeft = n => `There ${n === 1 ? 'is still one gap' : `are still ${n} gaps`} to fill.`

function Level({ level }) {
  const [params] = useSearchParams()
  const isDaily = params.has('daily') && dailyLevel(DAILY_POOL).id === level.id
  const drawn = level.kind === 'traffic'
  const spoken = level.kind === 'interview'
  const byHand = drawn || spoken // Neither code nor tiles: the drawing or the conversation is all there is.
  const halves = drawn ? 'board' : 'lesson' // A drawing needs more room, so its halves have sizes of their own.
  // Some lessons begin with tiles, which were made by hand and stand in one row. The others get theirs from the solution.
  const building = level.mode === 'build'
  const incident = level.mode === 'incident' // Broken code that somebody else wrote. There's nothing to put together.
  const typing = (useTyping() ?? !building) || incident
  const [found, setFound] = useState(() => incident && Boolean(getProgress().done[level.id])) // the line of the log that says where to look
  const step = useStep()
  const gaps = useMemo(() => (byHand || building || incident ? null : gapsFor(level, step)), [level, step, byHand, building, incident])
  const [part, setPart] = useState('learn')
  // In system design, the language can change at any time. Each one keeps its own code and result.
  const key = workKey(level)
  const [work, setWork] = useState({})
  // What you wrote before gets the same step as everything else.
  const begin = useMemo(() => { const draft = getProgress().drafts[key]; return draft === undefined || byHand ? draft : reindent(draft, step, writes(level)) }, [key, byHand, step, level])
  const { code = begin ?? level.starter ?? '', placed = {}, result = null, reward = null, light = null } = work[key] ?? {}
  const update = useCallback(change => setWork(all => ({ ...all, [key]: { ...all[key], ...change } })), [key])
  const [picked, setPicked] = useState([])
  const [order] = useState(() => shuffle(level.tiles?.map((_, i) => i) ?? []))
  const [help, setHelp] = useState({ hints: 0, asked: false, revealed: false })
  const [party, setParty] = useState(null) // 'now', and then 'over'
  const [round, setRound] = useState(0) // Goes up when you start again, so the gaps begin at the first one, and the editor opens anew.
  const grader = useGrader(level.kind)
  const { status, busy, check, here } = grader
  const slow = useSlow(busy)
  const bench = useRef(null)
  const brief = useRef(null)
  const next = after(level)

  const source = typing || byHand ? code : building ? picked.map(i => level.tiles[i]).join(level.joiner ?? ' ') : fillGaps(gaps, placed)
  const schema = useMemo(() => Object.fromEntries(
    [...Object.entries(level.extraTables ?? {}), ...(level.tables ?? []).map(t => [t, TABLES[t]])].map(([n, t]) => [n, t.columns.map(c => c[0])]),
  ), [level])
  const effort = { hints: help.hints + (help.asked ? 1 : 0), revealed: help.revealed }

  const hasData = level.tables?.length || level.collections?.length || level.extraTables || level.data
  const PARTS = [['learn', incident ? 'The log' : 'Learn'], hasData && ['data', 'Data'], level.given && ['files', 'Files'], ['help', 'Help']].filter(Boolean)

  useEffect(() => { document.title = `${level.name} | CodeSage` }, [level])

  const edit = useCallback(value => { update({ code: value }); saveDraft(key, value) }, [key, update])

  // The line that an error leads to is lit up. In an incident, the log leads to one as well, once you've read it.
  // It's made anew after each run, because the results may have covered the line.
  const clue = useMemo(() => (incident && found && !result?.ok ? pin({ line: level.find.leads, note: 'The log leads to this line.' }, level.starter) : null), [incident, found, level, result])
  const spots = {
    show: building || byHand ? undefined : at => {
      unfold(halves, 'right')
      update({ light: { ...at, asked: true } })
      if (inColumn()) bench.current.querySelector('.bench-code').scrollIntoView({ block: 'start', behavior: 'smooth' })
    },
  }

  const mark = said => { const outcome = withFault(said, source); setParty(null); update({ result: outcome, light: outcome.fault, reward: outcome.ok ? finishLevel(level.id, { ...effort, isDaily }) : null }) }
  const tell = outcome => {
    if (outcome.ok) {
      play('depart')
      // Let the train pull away before covering the scene.
      setTimeout(() => { if (here()) setParty('now') }, 1100)
    } else play('wrong')
    if (inColumn()) requestAnimationFrame(() => bench.current?.querySelector(drawn ? '.verdict' : '.bench-out')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  const run = async () => {
    if (busy || !source.trim()) return
    setFolded('result', null)
    const left = typing || building || byHand ? 0 : gaps.gaps - Object.keys(placed).length
    const outcome = left ? { ok: false, failure: gapsLeft(left), early: true } : await check(level.id, source)
    if (!outcome) return
    mark(outcome)
    tell(outcome)
  }
  const evenings = useEvenings({ item: level, value: code, grader, onMark: mark, onTold: tell })

  /** From the explainer to the job, which is further down the page on a phone. */
  const yourTurn = () => {
    unfold(halves, 'right')
    const goal = bench.current.querySelector('.goal')
    if (inColumn()) goal.scrollIntoView({ block: 'start', behavior: 'smooth' })
    goal.focus({ preventScroll: true })
    callGoal(goal)
  }

  // The lesson is where you left it, when you come back from the data.
  const spot = useRef(0)
  const show = id => {
    unfold(halves, 'left')
    if (part === 'learn') spot.current = brief.current.scrollTop
    setPart(id)
    requestAnimationFrame(() => {
      brief.current.scrollTop = id === 'learn' ? spot.current : 0
      if (id === 'learn') brief.current.focus({ preventScroll: true })
    })
  }

  const seeCases = () => {
    show('learn')
    // One frame later than the lesson, which first goes back to where it was.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const cases = brief.current.querySelector('.cases')
      cases?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      cases?.focus({ preventScroll: true })
    }))
  }

  const startAgain = () => {
    if (typing || byHand) { clearDraft(key); update({ code: level.starter ?? '' }) } else { setPicked([]); update({ placed: {} }) }
    setRound(n => n + 1)
    update({ result: null, reward: null, light: null })
  }
  // What the reset button puts away, and how it brings it back.
  const [mine, fresh, bring] = typing ? [code, code === (level.starter ?? ''), edit] : building ? [picked, !picked.length, setPicked] : [placed, !Object.keys(placed).length, now => update({ placed: now })]
  const answerBy = way => { setTyping(way); update({ result: null, light: null }) }

  const problem = result && !result.ok ? result.failure ?? result.error?.message ?? [...new Set([result.message, ...(result.tests ?? []).filter(t => !t.ok).map(t => t.message)])].join(' ') : ''
  const onward = reward && party !== 'now' && <Link className="btn btn-line" to={next?.to ?? '/map'}>{next ? go(next) : 'Back to the map'}</Link>

  return (
    <div className={`play${drawn ? ' is-traffic' : ''}`} data-line={level.line}>
      <WorkBar item={level} title={level.title} arrived={Boolean(reward) && !evenings.playing} parts={PARTS} part={part} onPart={show} onRun={drawn ? undefined : run}>
        {!drawn && <button className="btn btn-main tool-run" onClick={run} disabled={busy || !source.trim() || (spoken && source.includes('-'))} title="Ctrl or ⌘ + Enter"><Go size={17} />{spoken ? 'How did I do?' : busy ? 'Running…' : 'Run'}</button>}
        {byHand && <button className="btn tool-again" onClick={startAgain} title="Start again"><Again size={19} /><span>Start again</span></button>}
        {!byHand && !incident && <Modes typing={typing} onChange={answerBy} />}
        {level.language && <LanguageSwitch language={level.language} />}
        <span className="workbar-end"><Stars count={starsFor(effort)} size={19} /><span className="play-xp">{level.xp} XP{isDaily && <span>, plus today’s bonus</span>}</span></span>
      </WorkBar>

      <article className="brief" ref={brief} tabIndex={-1} aria-label="Lesson">
        {/* Kept mounted, so the explainer stays on its step while you look at the data. */}
        <div className="lesson-part" hidden={part !== 'learn'}><Learn level={level} onDone={yourTurn}>{incident ? <Incident level={level} found={found} onFind={() => { setFound(true); callGoal(bench.current.querySelector('.goal')) }} over={Boolean(reward)} /> : undefined}</Learn></div>
        {part !== 'learn' && <PartHead name={PARTS.find(([id]) => id === part)[1]} back={incident ? 'Back to the log' : 'Back to the lesson'} onBack={() => show('learn')} />}
        {part === 'data' && <DataPeek level={level} />}
        {part === 'files' && <GivenFiles files={level.given} services={level.services} kind={level.kind} />}
        <div className="lesson-part" hidden={part !== 'help'}><Help level={level} code={drawn ? wordsOf(code, level.scene) : spoken ? wordsSaid(level, code) : source} problem={problem} help={help} setHelp={setHelp} onReveal={() => setHelp(h => ({ ...h, revealed: true }))} /></div>
      </article>
      <Divider name={halves} left="Lesson" right={drawn ? 'Drawing' : spoken ? 'Interview' : 'Code'} />

      <div className="bench" ref={bench}>
        <section className="goal" tabIndex={-1}>
          <h2>{incident && !found ? 'Read first, repair later' : 'Your job'}</h2>
          <p>{incident && !found ? 'The code below is what’s running right now. Before you change anything, find the line in the log that says where to look, and click it.' : <Rich>{level.task}</Rich>}</p>
          {!byHand && <p className="goal-more"><button onClick={seeCases}>See the test cases</button>{hasData && <button onClick={() => show('data')}>See the data</button>}{level.given && <button onClick={() => show('files')}>See the files</button>}</p>}
          {drawn && <Suspense fallback={null}><Wanted goals={level.tests} tests={result?.tests} drawing={readDrawing(code)} old={evenings.isNew} playing={evenings.playing || busy} /></Suspense>}
        </section>
        {drawn && (
          <Suspense fallback={<div className="board-sky" />}>
            <Board item={level} value={code} onChange={edit} {...evenings.board}>
              {!evenings.playing && onward}
            </Board>
          </Suspense>
        )}
        {spoken && (
          <Suspense fallback={<div className="bench-code" />}>
            <Dialogue key={`${key} ${round}`} item={level} value={source} onChange={value => { edit(value); if (result) update({ result: null }) }} marks={result?.tests} />
          </Suspense>
        )}
        {!byHand && (
          <section className="bench-code" aria-label="Your code">
            <div className="code-bar"><span>{level.file ?? NAMES[writes(level)]}</span><Reset key={`${key} ${typing}`} value={mine} fresh={fresh} onReset={startAgain} onBack={now => { bring(now); setRound(n => n + 1) }} /></div>
            {typing ? <Editor key={`${key} ${round}`} kind={writes(level)} schema={schema} value={code} onChange={edit} onRun={run} fault={light ?? clue} placeholder="Write your code here" label="Code editor. Press Escape then Tab to leave." />
              : building ? <Tiles tiles={level.tiles} order={order} picked={picked} onChange={setPicked} stacked={level.joiner === '\n'} guide={nextTile(level, picked)} />
              : <Gaps key={`${key} ${round}`} gaps={gaps} kind={writes(level)} placed={placed} fault={light} done={Boolean(reward)} onChange={now => update({ placed: now, ...(result?.early && { result: null }) })} />}
          </section>
        )}
        {!drawn && (
          <Result
            title={level.tests ? 'Test cases' : 'Result'} busy={busy} fresh={!result}
            says={slow ? { mood: 'thinking', text: waiting(status, level.kind) } : result ? verdict(result) : spoken ? { mood: 'calm', text: 'Say what you think. You can change it as often as you like.' } : { mood: 'calm', text: level.tests ? 'Press Run to see which ones pass.' : 'Press Run to see what your code gives back.' }}
            picture={!busy && result?.ok && <Rails line={level.line} state={party ? 'here' : 'go'} />}
            tools={onward || (!busy && result && !result.ok && part !== 'help' && <button className="btn btn-quiet" onClick={() => show('help')}>Get a hint</button>)}
          >
            <Spots value={spots}><div className="details">
              {result ? <Details level={level} result={result} /> : level.tests ? <Upcoming checks={level.tests} /> : <p className="quiet">Your output will stand here, next to the expected one.</p>}
              {reward && incident && <Afterwards after={level.after} errors={level.errors.length} />}
              {reward && !spoken && <SageReview language={level.language ?? level.kind} code={source} />}
            </div></Spots>
          </Result>
        )}
      </div>
      {party === 'now' && (
        <Celebrate line={level.line} reward={reward} title={`Arrived at ${level.name}`} learned={level.takeaway} next={next} onClose={() => setParty('over')}>
          <BigStars count={reward.stars} />
        </Celebrate>
      )}
    </div>
  )
}
