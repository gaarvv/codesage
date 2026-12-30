import { lazy, Suspense, use, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bullet, Rich } from '../components/Bits.jsx'
import { News } from '../components/Celebrate.jsx'
import { CodeBlock, Editor } from '../components/Code.jsx'
import { Spots, withFault } from '../components/fault.js'
import DataPeek from '../components/DataPeek.jsx'
import GivenFiles from '../components/GivenFiles.jsx'
import { Check, Coin, Cross, Go } from '../components/Icons.jsx'
import { go, Strip } from '../components/Lesson.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import { Checks, DataTable, Docs, Logs, Problem } from '../components/Output.jsx'
import Owl from '../components/Owl.jsx'
import Rails from '../components/Rails.jsx'
import Reset from '../components/Reset.jsx'
import { useEvenings } from '../components/traffic/useEvenings.js'
import { inStep, writes } from '../content/indent.js'
import { inLanguage } from '../content/language.js'
import { after, lineOf, moduleById } from '../content/lines.js'
import { loadCourse } from '../content/load.js'
import { useGrader, waiting } from '../engine/useGrader.js'
import { shuffle } from '../game/rules.js'
import { draw, moduleState, PASS, QUESTIONS, scoreTest, solved, TASKS } from '../game/scores.js'
import { play } from '../game/sound.js'
import { diaryKey, finishTest, getProgress, keepAnswers, useLanguage, useProgress, useStep } from '../game/store.js'
import NotFound from './NotFound.jsx'
import { readDrawing } from '../traffic/drawing.js'
import '../styles/design.css'

const Board = lazy(() => import('../components/traffic/Board.jsx'))
const System = lazy(() => import('../components/traffic/System.jsx'))
const Wanted = lazy(() => import('../components/traffic/Wanted.jsx'))

const STEPS = QUESTIONS + TASKS

export default function Test() {
  const { module } = useParams()
  const m = moduleById(module)
  if (!m) return <NotFound />
  return <Fetch key={module} m={m} />
}

function Fetch({ m }) {
  const test = use(loadCourse(m.line)).get(m.test.id)
  const chosen = useLanguage()
  // A test stays in the language it was started in, whatever is chosen on other pages.
  const [started, setStarted] = useState(() => read(m.test.id)?.language)
  const step = useStep()
  const spoken = inLanguage(test, started ?? chosen)
  const exam = useMemo(() => spoken && { ...spoken, tasks: spoken.tasks.map(t => inStep(t, step)) }, [spoken, step])
  return exam ? <Exam test={exam} m={m} onStart={setStarted} /> : <NotFound />
}

// An attempt survives a reload, but not closing the tab.
const KEY = id => `codesage.test.${id}`
const read = id => { try { return JSON.parse(sessionStorage.getItem(KEY(id))) } catch { return null } }
const write = (id, attempt) => { try { attempt ? sessionStorage.setItem(KEY(id), JSON.stringify(attempt)) : sessionStorage.removeItem(KEY(id)) } catch { /* The attempt just won't survive a reload. */ } }

function begin(test) {
  const seen = getProgress().tests[test.id]?.seen ?? []
  const questions = draw(test.questions, QUESTIONS, seen, shuffle)
  const tasks = draw(test.tasks, TASKS, seen, shuffle)
  return { at: 0, language: test.language, questions: questions.map(q => ({ id: q.id, order: shuffle([0, 1, 2, 3]) })), tasks: tasks.map(t => t.id), answers: {}, code: {} }
}

function Exam({ test, m, onStart }) {
  const line = lineOf(test.line)
  const progress = useProgress()
  const [attempt, setAttempt] = useState(() => read(test.id))
  const [outcome, setOutcome] = useState(null)
  const grader = useGrader(test.kind)
  const record = progress.tests[test.id]

  useEffect(() => { document.title = `${m.name}, module test | CodeSage` }, [m])

  const change = part => { const now = part && { ...attempt, ...part }; write(test.id, now); setAttempt(now) }
  const start = () => { const fresh = begin(test); write(test.id, fresh); onStart(test.language); setAttempt(fresh); setOutcome(null); window.scrollTo(0, 0) }

  const handIn = async () => {
    const results = []
    for (const id of attempt.tasks) {
      const code = attempt.code[id]
      const result = code?.trim() ? await grader.check(id, code, { as: test.tasks.find(t => t.id === id).kind }) : { ok: false, failure: 'You left this one empty.' }
      if (!result) return
      results.push({ id, code, result })
    }
    const right = attempt.questions.filter(q => attempt.answers[q.id] === 0).length
    const score = scoreTest(right, results.map(r => solved(r.result)))
    keepAnswers(line, Object.fromEntries(results.filter(r => r.result.ok).map(r => [r.id, r.code])))
    const reward = finishTest(test, score, [...attempt.questions.map(q => q.id), ...attempt.tasks])
    setOutcome({ ...attempt, results, right, score, reward })
    change(null)
    play(score >= PASS ? 'arrive' : 'wrong')
    window.scrollTo(0, 0)
  }

  return (
    <div className="exam" data-line={test.line}>
      <div className="play-head">
        <Link to={`/map/${test.line}`} className="play-line" aria-label={`${line.name} line map`}><Bullet line={test.line} /></Link>
        <Strip item={test} arrived={Boolean(outcome && outcome.score >= PASS)} />
        <span className="play-xp">{record ? `Best score ${record.best}` : `${PASS} to pass`}</span>
      </div>
      {outcome ? <Outcome test={test} m={m} outcome={outcome} onAgain={start} />
        : attempt ? <Sheet test={test} attempt={attempt} change={change} grader={grader} onHandIn={handIn} />
        : <Rules m={m} line={line} language={test.language} record={record} progress={progress} onStart={start} />}
    </div>
  )
}

function Rules({ m, line, language, record, progress, onStart }) {
  const { done, build } = moduleState(line, m, progress)
  const left = m.levels.length - done
  const tips = [left > 0 && `${left} ${left === 1 ? 'stop' : 'stops'}`, build === null && 'the build'].filter(Boolean)
  return (
    <section className="exam-intro">
      <Rails line={line.id} state="stop" />
      <div className="exam-card">
        <h1>{m.name}: module test</h1>
        <ul className="exam-rules">
          <li><b>{QUESTIONS} questions</b>, worth 8 points each. One answer is right.</li>
          <li><b>{TASKS} pieces of code</b> to write, worth 30 points each. Half right earns half the points.</li>
          <li><b>{PASS} points</b> pass the module{m.number < line.modules.length ? ' and open the next one' : ''}. Your best score counts.</li>
          <li><b>No hints, no clock.</b> Take it again whenever you like: you’ll get different questions.</li>
        </ul>
        {language && <div className="exam-language"><LanguageSwitch language={language} light /><p className="quiet">All the code in this test is in the language you pick here.</p></div>}
        {record && <p>Your best score so far is <b>{record.best}</b>.</p>}
        {tips.length > 0 && !record && <p className="note">You still have {tips.join(' and ')} in this module. If you know this already, go ahead.</p>}
        <div className="actions">
          <button className="btn btn-main btn-big" onClick={onStart}>{record ? 'Take it again' : 'Start the test'}</button>
          <Link className="btn btn-quiet" to={`/map/${line.id}`}>Back to the map</Link>
        </div>
      </div>
    </section>
  )
}

/** One question or task at a time. You can go back until you hand it in. */
function Sheet({ test, attempt, change, grader, onHandIn }) {
  const { at } = attempt
  const isTask = at >= QUESTIONS
  const answered = i => (i < QUESTIONS ? attempt.answers[attempt.questions[i].id] !== undefined : Boolean(attempt.code[attempt.tasks[i - QUESTIONS]]?.trim()))
  const go = to => { change({ at: to }); window.scrollTo(0, 0) }
  const open = Array.from({ length: STEPS }, (_, i) => i).filter(i => !answered(i))
  const [warned, setWarned] = useState(false)
  const last = at === STEPS - 1
  return (
    <section className="exam-sheet">
      <ol className="exam-steps" aria-label="Parts of the test">
        {Array.from({ length: STEPS }, (_, i) => <li key={i}><button onClick={() => go(i)} aria-current={i === at ? 'step' : undefined} data-done={answered(i) || undefined} disabled={grader.busy}><span className="sr-only">{i < QUESTIONS ? 'Question' : 'Code'} </span>{i < QUESTIONS ? i + 1 : `Code ${i - QUESTIONS + 1}`}<span className="sr-only">{answered(i) ? ', answered' : ''}</span></button></li>)}
      </ol>
      {isTask
        ? <Task key={at} task={test.tasks.find(t => t.id === attempt.tasks[at - QUESTIONS])} attempt={attempt} change={change} grader={grader} />
        : <Question key={at} test={test} drawn={attempt.questions[at]} chosen={attempt.answers[attempt.questions[at].id]} onChoose={n => change({ answers: { ...attempt.answers, [attempt.questions[at].id]: n } })} />}
      <div className="exam-bar">
        {at > 0 && <button className="btn btn-quiet" onClick={() => go(at - 1)} disabled={grader.busy}>Back</button>}
        {!last && <button className="btn btn-line btn-big" onClick={() => go(at + 1)}>{answered(at) ? 'Next' : 'Skip for now'}</button>}
        {last && (open.length === 0 || warned
          ? <button className="btn btn-main btn-big" onClick={onHandIn} disabled={grader.busy}>{grader.busy ? 'Marking…' : 'Hand in the test'}</button>
          : <button className="btn btn-main btn-big" onClick={() => setWarned(true)}>Hand in the test</button>)}
      </div>
      {last && warned && open.length > 0 && <p className="note" role="alert">You haven’t answered {open.map(i => (i < QUESTIONS ? `question ${i + 1}` : `code ${i - QUESTIONS + 1}`)).join(', ')}. Press again to hand it in anyway.</p>}
    </section>
  )
}

function Question({ test, drawn, chosen, onChoose }) {
  const q = test.questions.find(x => x.id === drawn.id)
  return (
    <fieldset className="exam-question">
      <legend><h1><Rich>{q.question}</Rich></h1></legend>
      {q.code && <CodeBlock kind={test.kind}>{q.code}</CodeBlock>}
      <div className="exam-options">
        {drawn.order.map(n => (
          <label key={n} data-on={chosen === n || undefined}>
            <input type="radio" name={q.id} checked={chosen === n} onChange={() => { onChoose(n); play('tap') }} />
            <span><Rich>{q.options[n]}</Rich></span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** While the test is running, you see your result and errors, but only the first test case. */
function Glance({ task, result }) {
  if (result.failure) return <p>{result.failure}</p>
  if (result.error) return <Problem error={result.error} />
  return (
    <>
      {result.tests && <Checks tests={result.tests.map(t => ({ ...t, trace: t.ok ? undefined : t.trace }))} />}
      {task.kind === 'sql' && !result.tests && (result.table ? <DataTable table={result.table} caption="Your output" /> : <p className="quiet">No rows were returned.</p>)}
      {task.kind === 'mongo' && !result.tests && <Docs docs={result.docs} />}
      <Logs logs={result.logs} />
      <p className="quiet">{result.tests ? 'The other test cases run when you hand in the test.' : 'Whether it’s right is decided when you hand in the test.'}</p>
    </>
  )
}

const Task = props => (props.task.kind === 'traffic' ? <Draw {...props} /> : <Write {...props} />)

/** A drawing shows by itself how well it does, so there’s nothing to keep secret. */
function Draw({ task, attempt, change, grader }) {
  const value = attempt.code[task.id] ?? task.starter
  const [marks, setMarks] = useState(null)
  const edit = v => change({ code: { ...attempt.code, [task.id]: v } })
  const evenings = useEvenings({ item: task, value, grader, onMark: m => { setMarks(m); edit(value) } })
  return (
    <div className="exam-task">
      <h1>{task.name}</h1>
      <p className="exam-ask"><Rich>{task.task}</Rich></p>
      <Suspense fallback={null}>
        <Wanted goals={task.tests} tests={marks?.tests} drawing={readDrawing(value)} old={evenings.isNew} playing={evenings.playing || grader.busy} />
        <div className="exam-board"><Board item={task} value={value} onChange={edit} {...evenings.board} /></div>
      </Suspense>
    </div>
  )
}

function Write({ task, attempt, change, grader }) {
  const [result, setResult] = useState(null)
  const [round, setRound] = useState(0) // Goes up with every reset, so the editor opens anew.
  const code = attempt.code[task.id] ?? task.starter ?? ''
  const edit = v => change({ code: { ...attempt.code, [task.id]: v } })
  const swap = v => { edit(v); setResult(null); setRound(n => n + 1) }
  const run = async () => {
    if (grader.busy || !code.trim()) return
    edit(code)
    const outcome = await grader.check(task.id, code, { as: task.kind })
    if (outcome) setResult(withFault(outcome.tests ? { ...outcome, tests: outcome.tests.slice(0, 1) } : outcome, code)) // Only what may be seen.
  }
  const show = at => setResult(r => ({ ...r, fault: { ...at, asked: true } }))
  const more = task.given || task.tables || task.collections || task.extraTables || task.data
  return (
    <div className="exam-task">
      <h1>{task.name}</h1>
      <p className="exam-ask"><Rich>{task.task}</Rich></p>
      {more && (
        <details>
          <summary>{task.given ? 'Files that are already there' : 'The data'}</summary>
          <div className="exam-more">{task.given ? <GivenFiles files={task.given} services={task.services} kind={task.kind} /> : <DataPeek tables={task.tables} extra={task.extraTables} collections={task.collections} data={task.data} />}</div>
        </details>
      )}
      <div className="exam-editor">
        <div className="bench-bar"><button className="btn btn-quiet" onClick={run} disabled={grader.busy || !code.trim()}><Go size={17} />{grader.busy ? 'Running…' : 'Run it'}</button><span className="quiet" role="status">{grader.busy ? waiting(grader.status, task.kind) : ''}</span><Reset value={code} fresh={code === (task.starter ?? '')} onReset={() => swap(task.starter ?? '')} onBack={swap} /></div>
        <Editor key={round} kind={writes(task)} value={code} onChange={edit} onRun={run} fault={result?.fault} label="Code editor. Press Escape then Tab to leave." />
      </div>
      {result && !grader.busy && <Spots value={{ show }}><div className="exam-out" role="status"><Glance task={task} result={result} /></div></Spots>}
    </div>
  )
}

const Work = ({ task, fault, children }) => (task.kind === 'traffic' ? <Suspense fallback={null}><System text={children} scene={task.scene} label={task.name} /></Suspense> : <CodeBlock kind={writes(task)} fault={fault}>{children}</CodeBlock>)

function Outcome({ test, m, outcome, onAgain }) {
  const { score, right, reward, results } = outcome
  const passed = score >= PASS
  const next = after(test)
  const build = useProgress().builds[m.build.id]
  return (
    <section className="exam-result">
      <Rails line={test.line} state={passed ? 'go' : 'stop'} />
      <div className="exam-card">
        <div className="exam-score" data-pass={passed || undefined}><b>{score}</b><span>of 100</span></div>
        <div className="exam-verdict">
          <h1>{score === 100 ? 'Full marks' : passed ? 'You passed' : `${PASS - score} more ${PASS - score === 1 ? 'point' : 'points'} to pass`}</h1>
          <p>{right} of {QUESTIONS} questions right, and {results.filter(r => r.result.ok).length} of {TASKS} pieces of code. {!passed && 'Read the explanations below, then try again. You’ll get other questions.'}</p>
          {(reward.gained > 0 || reward.coins > 0) && <p className="celebrate-pay">{reward.gained > 0 && <span>+{reward.gained} XP</span>}{reward.coins > 0 && <span><Coin size={24} />+{reward.coins}</span>}</p>}
        </div>
        <News reward={reward} />
        <div className="actions">
          {passed && next && <Link className="btn btn-main btn-big" to={next.to}>{go(next)}</Link>}
          {passed && !next && <Link className="btn btn-main btn-big" to={`/project/${test.line}`}>Open your {test.language ? 'projects' : 'project'}</Link>}
          {passed && !build && <Link className="btn btn-line" to={`/build/${m.id}`}>Do the build: {m.build.name}</Link>}
          <button className={passed ? 'btn btn-quiet' : 'btn btn-main btn-big'} onClick={onAgain}>Take it again</button>
          <Link className="btn btn-quiet" to={`/map/${test.line}`}>Back to the map</Link>
        </div>
      </div>
      {lineOf(test.line).diary && results.some(r => r.result.ok) && (
        <p className="exam-diary">{results.every(r => r.result.ok) ? 'Your code is' : 'What you got right is'} in <Link to={`/project/${diaryKey(lineOf(test.line))}`}>your course diary</Link> now, with tests of its own. Put it on GitHub, and it grows with every module.</p>
      )}
      <div className="exam-review">
        <h2>Your answers</h2>
        <ol>
          {outcome.questions.map(({ id }) => {
            const q = test.questions.find(x => x.id === id)
            const chosen = outcome.answers[id]
            return (
              <li key={id} data-ok={chosen === 0}>
                {chosen === 0 ? <Check /> : <Cross />}
                <div>
                  <h3><Rich>{q.question}</Rich></h3>
                  {q.code && <CodeBlock kind={test.kind}>{q.code}</CodeBlock>}
                  {chosen !== 0 && <p>{chosen === undefined ? 'You skipped this one.' : <>You chose <Rich>{q.options[chosen]}</Rich>.</>}</p>}
                  <p><b>{chosen === 0 ? 'Right: ' : 'The answer: '}</b><Rich>{q.options[0]}</Rich></p>
                  <p className="quiet"><Rich>{q.why}</Rich></p>
                </div>
              </li>
            )
          })}
        </ol>
        <h2>Your code</h2>
        {results.map(({ id, code, result }) => {
          const task = test.tasks.find(t => t.id === id)
          return (
            <section key={id} className="exam-code">
              <h3>{task.name}<span>{Math.round(solved(result) * 30)} of 30</span></h3>
              <p><Rich>{task.task}</Rich></p>
              {result.failure ? <p>{result.failure}</p> : result.error ? <Problem error={result.error} /> : result.tests ? <Checks tests={result.tests} /> : <p>{result.ok ? 'Your result is exactly right.' : result.message}</p>}
              {code?.trim() && <details><summary>What you {task.kind === 'traffic' ? 'drew' : 'wrote'}</summary><Work task={task} fault={withFault(result, code).fault}>{code}</Work></details>}
              {!result.ok && <details><summary>One way to do it</summary><Work task={task}>{task.solution}</Work></details>}
            </section>
          )
        })}
      </div>
    </section>
  )
}
