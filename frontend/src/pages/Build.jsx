import { lazy, Suspense, use, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Rich } from '../components/Bits.jsx'
import Celebrate from '../components/Celebrate.jsx'
import { CodeBlock, Editor, languageOf } from '../components/Code.jsx'
import { lineNow, Spots, withFault } from '../components/fault.js'
import DataPeek from '../components/DataPeek.jsx'
import GivenFiles from '../components/GivenFiles.jsx'
import FileTabs from '../components/FileTabs.jsx'
import { Check, Cross, Go } from '../components/Icons.jsx'
import Grip, { Divider } from '../components/Grip.jsx'
import Interview from '../components/Interview.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import NewRule from '../components/NewRule.jsx'
import { Checks, DataTable, Logs, Problem, Upcoming } from '../components/Output.jsx'
import Owl from '../components/Owl.jsx'
import Rails from '../components/Rails.jsx'
import Reset from '../components/Reset.jsx'
import { AskSage } from '../components/Sage.jsx'
import { useEvenings } from '../components/traffic/useEvenings.js'
import WorkBar, { inColumn, PartHead, Result, useSlow } from '../components/WorkBar.jsx'
import { inStep, reindentFiles } from '../content/indent.js'
import { inLanguage } from '../content/language.js'
import { after, lineOf, moduleById } from '../content/lines.js'
import { loadCourse } from '../content/load.js'
import { TABLES } from '../content/railway.js'
import { FILE, readDrawing, wordsOf } from '../traffic/drawing.js'
import { useGrader, waiting } from '../engine/useGrader.js'
import { openBuild, setOut, SHOWN_LIMIT } from '../game/project.js'
import { GROUPS, scoreBuild } from '../game/scores.js'
import { play } from '../game/sound.js'
import { finishBuild, getProgress, isBuilt, markShown, projectKey, projectOf, saveFiles, setFolded, unfold, useLanguage, useProgress, useStep } from '../game/store.js'
import NotFound from './NotFound.jsx'
import '../styles/design.css'

// It can read Java, so it’s not small.
const Stage = lazy(() => import('../components/Stage.jsx'))
const Board = lazy(() => import('../components/traffic/Board.jsx'))
const System = lazy(() => import('../components/traffic/System.jsx'))
const Wanted = lazy(() => import('../components/traffic/Wanted.jsx'))

const ENDINGS = { spring: '.java', node: '.js', mongo: '.js', sql: '.sql' }

export default function Build() {
  const { module } = useParams()
  const m = moduleById(module)
  if (!m) return <NotFound />
  return <Fetch key={module} m={m} />
}

function Fetch({ m }) {
  const language = useLanguage()
  const step = useStep()
  const found = inLanguage(use(loadCourse(m.line)).get(m.build.id), language)
  const build = useMemo(() => found && inStep(found, step), [found, step])
  const [tab, setTab] = useState('job') // Stays open when the language changes, unlike everything else.
  return build ? <Workshop key={build.language} build={build} m={m} tab={tab} setTab={setTab} /> : <NotFound />
}

/** What a design is marked on: first what each part is worth, and then what it got. */
function Goals({ report }) {
  const parts = report?.parts ?? ['works', 'rule', 'tidy'].map(id => ({ id, ...GROUPS[id] }))
  return (
    <section className="goals" aria-labelledby="goals">
      <h2 id="goals">{report ? 'Your score' : 'How it’s marked'}</h2>
      <ul>
        {parts.map(p => {
          const open = !report || p.tests.every(t => t.waiting)
          return <li key={p.id} data-full={(!open && p.got === p.of) || undefined}>{p.name}<b>{open ? `${p.points} points` : `${p.got} of ${p.of}`}</b></li>
        })}
      </ul>
    </section>
  )
}

/** The same for a drawing: the goals themselves, and how far it got with each. The last two parts come once it works. */
function Reach({ build, report, known, drawing, evenings, busy }) {
  const NAMES = { works: 'What it has to do', rule: 'What nobody had planned for', tidy: 'No bigger than needed' }
  return ['works', ...(known ? ['rule', 'tidy'] : [])].map(id => {
    const part = report?.parts.find(p => p.id === id)
    return <Wanted key={id} title={NAMES[id]} goals={build.checks.filter(c => c.group === id)} tests={part?.tests} drawing={drawing} old={evenings.isNew} playing={evenings.playing || busy} note={part && !part.tests.every(t => t.waiting) ? `${part.got} of ${part.of}` : `${GROUPS[id].points} points`} />
  })
}

/** How each part of the work scored, with the checks behind it. */
function Report({ result, limited }) {
  const { parts, score } = scoreBuild(result.tests)
  return (
    <div className="report">
      <p className="report-score"><b>{limited ? Math.min(score, SHOWN_LIMIT) : score}</b> of 100{limited && score > SHOWN_LIMIT ? `, because you’ve seen the answer. On its own this would be ${score}.` : ''}</p>
      {parts.map(p => (
        <section key={p.id}>
          <h3>{p.name}<span>{p.got} of {p.of}</span></h3>
          <Checks tests={p.tests} />
        </section>
      ))}
    </div>
  )
}

/** What will be checked, before the first run. */
const Ahead = ({ checks }) => (
  <div className="report">
    {scoreBuild(checks.map(c => ({ ...c, waiting: true }))).parts.map(p => <section key={p.id}><h3>{p.name}<span>{p.points} points</span></h3><Upcoming checks={p.tests} /></section>)}
  </div>
)

/** What the open file gave back, if it's a query. */
const Returned = ({ file, outputs }) => outputs?.[file] !== undefined && (
  <section>
    <h3>What {file} returns</h3>
    {outputs[file].error ? <Problem error={outputs[file].error} /> : outputs[file].table ? <DataTable table={outputs[file].table} caption={file} /> : <p className="quiet">It ran, but gave nothing back. That’s fine for a file that only changes data.</p>}
  </section>
)

/**
 * How far each step is: 'done' once every check that belongs to it passes, or 'open'. Without a run, or for
 * a step that no check belongs to, nobody knows.
 */
function stepsOf(build, result) {
  const stepOf = Object.fromEntries(build.checks.map(c => [c.name, c.step]))
  return build.steps.map((_, i) => {
    const own = result?.tests?.filter(t => stepOf[t.name] === i + 1) ?? []
    return own.length ? (own.every(t => t.ok) ? 'done' : 'open') : undefined
  })
}

/** Whether the learner's code got on with our class. */
const survives = report => report.parts.find(p => p.id === 'rule').tests.every(t => t.ok)

/** The columns of the railway, for suggestions while typing SQL. */
const SCHEMA = Object.fromEntries(Object.entries(TABLES).map(([name, t]) => [name, t.columns.map(c => c[0])]))

const PRACTICE = {
  later: 'Your project has already moved on from this build, so this is a practice copy. Your score counts, and your project stays as it is.',
  gap: 'You haven’t done the builds before this one yet, so this is a practice copy that starts from Sage’s files. Do the builds in order to grow your own project.',
}
const DRAFT = id => `codesage.practice.${id}`
const readPractice = id => { try { return JSON.parse(sessionStorage.getItem(DRAFT(id))) } catch { return null } }

function Help({ build, code, file, problem, shown, onShow, onRestart }) {
  const [hints, setHints] = useState(0)
  const [asking, setAsking] = useState(null)
  return (
    <section className="help">
      <div className="sage-story"><Owl size={76} mood="thinking" /><p className="bubble">Hints cost nothing here. A build is about getting it to work, whatever you need to look up on the way.</p></div>
      <ol className="hints" aria-live="polite">{build.hints.slice(0, hints).map(h => <li key={h}><Rich>{h}</Rich></li>)}</ol>
      <div className="help-actions">
        {hints < build.hints.length && <button className="btn btn-line" onClick={() => setHints(hints + 1)}>{hints === 0 ? 'Show a hint' : 'Show another hint'}</button>}
        {hints === build.hints.length && !shown && asking !== 'answer' && <button className="btn btn-quiet" onClick={() => setAsking('answer')}>Show Sage’s answer</button>}
        {asking !== 'restart' && <button className="btn btn-quiet" onClick={() => setAsking('restart')}>Start this build again</button>}
      </div>
      {asking === 'answer' && (
        <div className="confirm"><p>Once you’ve seen the answer, this build counts for {SHOWN_LIMIT} points at most.</p><button className="btn btn-main" onClick={() => { onShow(); setAsking(null) }}>Show it</button><button className="btn btn-quiet" onClick={() => setAsking(null)}>Keep trying</button></div>
      )}
      {asking === 'restart' && (
        <div className="confirm"><p>This replaces all your files here with the ones Sage would start this build with. Your own code in them is lost.</p><button className="btn btn-danger" onClick={() => { onRestart(); setAsking(null) }}>Replace my files</button><button className="btn btn-quiet" onClick={() => setAsking(null)}>Keep my files</button></div>
      )}
      <AskSage level={{ kind: build.kind, language: build.language, task: `${build.name}. ${build.steps.join(' ')}` }} code={build.kind === 'traffic' ? wordsOf(code, build.scene) : `// ${file}\n${code}`} problem={problem} onAsked={() => {}} />
    </section>
  )
}

/** Sage's files, next to the learner's own. Only the ones this build is about. */
const Answer = ({ build }) => (
  <>
    <p className="quiet">This is one good way to do it. If yours works{build.kind === 'traffic' ? '' : ' and reads well'}, there’s no need to change it.</p>
    {build.kind === 'traffic' ? <Suspense fallback={null}><System text={build.solution[FILE]} scene={build.scene} label="Sage’s answer" /></Suspense> : Object.entries(build.solution).filter(([name, code]) => build.before[name] !== code).map(([name, code]) => <section key={name} className="file"><h2>{name}</h2><CodeBlock kind={languageOf(name, build.kind)} file={name}>{code}</CodeBlock></section>)}
  </>
)

function Workshop({ build, m, tab, setTab }) {
  const line = lineOf(build.line)
  const progress = useProgress()
  const project = projectKey(build)
  const [start] = useState(() => openBuild(build, projectOf(project)))
  const step = useStep()
  const [files, setFiles] = useState(() => { const now = (start.practice && readPractice(build.id)) || start.files; return build.kind === 'traffic' ? now : reindentFiles(now, step) })
  const fixed = useMemo(() => Object.keys(build.solution), [build]) // Other files may go.
  const [open, setOpen] = useState(() => Object.keys(build.adds ?? {})[0] ?? Object.keys(start.files)[0])
  const [round, setRound] = useState(0) // Goes up when the code changes without anybody typing, so the editor opens anew.
  const [result, setResult] = useState(null)
  const [light, setLight] = useState(null) // the line that an error leads to (see fault.js)
  const [reward, setReward] = useState(null)
  const [party, setParty] = useState(null) // 'first' or 'again', and then 'over'
  const front = build.services || !build.language ? 'app' : 'classes' // What the stage shows first. In system design, that's the classes.
  const [stage, setStage] = useState({ view: front, open: true })
  const grader = useGrader(build.kind)
  const { status, busy, check, here } = grader
  const slow = useSlow(busy)
  const bench = useRef(null)
  const brief = useRef(null)
  const next = after(build)
  const [told, setTold] = useState(() => progress.builds[build.id]?.best)
  const shown = projectOf(project, progress).shown.includes(build.id)
  const report = result?.tests && scoreBuild(result.tests)
  // In system design, the rules change as soon as the build works. From then on, our class is part of it.
  const isDesign = Boolean(build.rule)
  // A program with a page of its own has a stage above the editor, where you can try it.
  const staged = Boolean(build.page)
  const drawn = build.kind === 'traffic'
  const halves = drawn ? 'board' : staged ? 'design' : 'lesson'

  useEffect(() => { document.title = `${build.name} | CodeSage` }, [build])

  const keep = now => {
    setFiles(now)
    if (!start.practice) saveFiles(project, now, build.number)
    else try { sessionStorage.setItem(DRAFT(build.id), JSON.stringify(now)) } catch { /* A full disk only costs the practice copy. */ }
  }
  // The files this build is about come first. A late build has a dozen others.
  const order = useMemo(() => { const now = Object.keys(build.solution).filter(f => build.solution[f] !== build.before[f]); return f => (now.includes(f) ? 0 : f in build.solution ? 2 : 1) }, [build])
  const names = Object.keys(files).sort((a, b) => order(a) - order(b))
  const add = name => { keep({ ...files, [name]: '' }); setOpen(name) }
  const remove = name => {
    const { [name]: _, ...rest } = files
    keep(rest)
    setOpen(Object.keys(rest).find(f => build.services && f.split('/')[0] === name.split('/')[0]) ?? Object.keys(rest)[0])
  }
  const first = setOut(build, build.before)[open] ?? '' // What the open file looks like at the start. One of your own begins empty.
  const swap = code => { keep({ ...files, [open]: code }); setRound(n => n + 1) }
  const restart = () => {
    const now = setOut(build, build.before)
    keep(now)
    setOpen(Object.keys(build.adds ?? now)[0])
    setRound(n => n + 1)
    setResult(null)
    setLight(null)
  }

  const news = useRef(null) // What to celebrate, once the evening has been played.
  const mark = said => {
    const outcome = withFault(said, files)
    setResult(outcome)
    setLight(outcome.fault)
    setParty(null)
    const at = outcome.fault?.file ?? outcome.error?.file
    if (at in files) setOpen(at)
    const judged = outcome.tests && scoreBuild(outcome.tests)
    if (judged?.passed) {
      const before = getProgress().builds[build.id]?.best
      const again = isBuilt(build, getProgress())
      const score = shown ? Math.min(judged.score, SHOWN_LIMIT) : judged.score
      setReward(finishBuild(build, score))
      const better = isDesign && survives(judged) && score > before
      const now = { passed: true, party: (!again || judged.score === 100 || better) && (before === undefined ? 'first' : 'again') }
      return (news.current = now)
    }
    setReward(null)
    return (news.current = { passed: false })
  }
  const tell = ({ passed, party }) => {
    setTold(getProgress().builds[build.id]?.best)
    play(passed ? 'depart' : 'wrong')
    if (party) setTimeout(() => { if (here()) setParty(party) }, 1100)
    if (inColumn()) requestAnimationFrame(() => bench.current?.querySelector(drawn ? '.verdict' : staged ? '.stage' : '.bench-out')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  const run = async () => {
    if (busy) return
    setFolded('result', null)
    unfold(halves, 'right')
    if (!start.practice) saveFiles(project, files, build.number)
    if (staged) setStage({ view: 'checks', open: true })
    const outcome = await check(build.id, files)
    if (outcome) tell(mark(outcome))
  }
  const evenings = useEvenings({ item: build, value: files[FILE] ?? '', work: files, grader, known: progress.builds[build.id]?.best !== undefined, onMark: mark, onTold: () => tell(news.current), won: 'It does everything it has to do, and it even copes with the evening nobody had planned for.' })
  // The score is safe at once, but nobody hears of it before the evening is over.
  const best = evenings.playing ? told : progress.builds[build.id]?.best
  const known = isDesign && best !== undefined
  const copes = known && !evenings.playing && report?.passed ? (survives(report) ? 'ok' : 'no') : undefined

  /** Our class, next to the code that has to cope with it. */
  const read = () => { setParty('over'); setTab('files'); brief.current.scrollTo({ top: 0 }); brief.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
  /** After the first time it works, the yellow card is the next thing to look at. */
  const leaveParty = () => {
    if (party === 'first' && isDesign && tab !== 'files') { setTab('job'); setStage({ view: front, open: true }); brief.current.scrollTo({ top: 0, behavior: 'smooth' }) }
    setParty('over')
  }

  const spots = {
    named: names.length > 1, light: setLight,
    show: at => {
      unfold(halves, 'right')
      setOpen(at.file)
      setLight({ ...at, asked: true })
      if (inColumn()) bench.current.querySelector('.bench-code').scrollIntoView({ block: 'start', behavior: 'smooth' })
    },
  }
  const wrong = light ? lineNow(light, files[light.file] ?? '') && light.file : result?.error?.file // the file that needs a look

  const passed = report?.passed
  const steps = stepsOf(build, result)
  const nextStep = steps.findIndex(s => s === 'open')
  const problem = !result || result.ok ? '' : result.failure ?? result.error?.message ?? result.tests.filter(t => !t.ok).slice(0, 4).map(t => `${t.name}: ${t.message}`).join(' ')
  const says = !result ? { mood: 'calm', text: 'Press “Check my build” to see which ones pass.' }
    : result.failure ? { mood: 'worried', text: result.failure }
    : result.error ? { mood: 'worried', text: 'Your code doesn’t start yet. Here’s why.' }
    : result.ok ? { mood: 'happy', text: 'Every check passed. That’s a clean piece of work.' }
    : passed && copes === 'no' ? { mood: 'worried', text: 'It works, but our new class doesn’t get on with your code yet. The test cases say why.' }
    : passed ? { mood: 'happy', text: isDesign ? 'It works, and our new class fits in. The rest is about how well it’s organised.' : 'It works, so this build is done. There are still points to win below.' }
    : nextStep > 0 ? { mood: 'calm', text: `${nextStep === 1 ? 'Step 1 works' : `Steps 1 to ${nextStep} work`}. Now for step ${nextStep + 1}.` }
    : { mood: 'worried', text: nextStep === 0 ? 'Step 1 isn’t done yet. Take the steps one at a time.' : 'Not finished yet. Everything under “It works” has to pass.' }

  const PARTS = [['job', 'The job'], build.given && ['files', 'Files'], (build.tables || build.data) && ['data', 'Data'], ['help', 'Help'], build.interview && best !== undefined && ['interview', 'Interview'], (shown || best) && ['answer', isDesign ? 'Answer' : 'Sage’s answer']].filter(Boolean)
  const at = PARTS.some(([id]) => id === tab) ? tab : 'job' // The answer may have been seen in one language only.
  const show = id => { unfold(halves, 'left'); setTab(id); requestAnimationFrame(() => { brief.current.scrollTop = 0; if (id === 'job') brief.current.focus({ preventScroll: true }) }) }
  const celebrating = party === 'first' || party === 'again'
  const onward = reward && !celebrating && next && <Link className="btn btn-line" to={next.to}>Take the module test</Link>
  const rails = !busy && passed && <Rails line={build.line} state={party ? 'here' : 'go'} />
  const ahead = build.checks.filter(c => known || c.group !== 'rule') // The new rule stays a surprise.
  const details = result && (!busy || !staged) && !result.failure && (
    <div className="details">
      {result.error ? <><Problem error={result.error} /><Ahead checks={ahead} /></> : <><Returned file={open} outputs={result.outputs} /><Report result={result} limited={shown} /></>}
      <Logs logs={result.logs} />
    </div>
  )

  return (
    <div className={`play build${staged || drawn ? ' is-design' : ''}${drawn ? ' is-traffic' : ''}`} data-line={build.line}>
      <WorkBar item={build} title={build.name} arrived={Boolean(reward) && !evenings.playing} parts={PARTS} part={at} onPart={show} onRun={drawn ? undefined : run}>
        {!drawn && <button className="btn btn-main tool-run" onClick={run} disabled={busy} title="Ctrl or ⌘ + Enter"><Go size={17} />{busy ? 'Checking…' : 'Check my build'}</button>}
        {build.language && <LanguageSwitch language={build.language} />}
        {!drawn && onward}
        <span className="workbar-end"><span className="play-xp">{best === undefined ? 'Up to 100 points' : `Best score ${best}`}</span></span>
      </WorkBar>

      <article className="brief" ref={brief} tabIndex={-1} aria-label={PARTS.find(([id]) => id === at)[1]}>
        {at === 'job'
          ? m.own
            ? <p className="quiet">{line.name}, module {m.number}. This is your project <Link to={`/project/${m.id}`}>{m.project.name}</Link>.</p>
            : <p className="quiet">Build {m.number} of {line.modules.length} for <Link to={`/project/${build.line}`}>{m.project.name}</Link></p>
          : <PartHead name={PARTS.find(([id]) => id === at)[1]} back="Back to the job" onBack={() => show('job')} />}
        <div className="lesson">
          {start.practice && at === 'job' && <p className="note">{PRACTICE[start.practice]}</p>}
          {at === 'job' && (
            <>
              {known && <NewRule build={build} copes={copes} drawn={drawn} onRead={drawn ? undefined : read} />}
              {known && !drawn && <Goals report={report} />}
              <div className="sage-story"><Owl size={76} /><p className="bubble"><Rich>{build.intro}</Rich></p></div>
              {drawn && <Suspense fallback={null}><Reach build={build} report={report} known={known} drawing={readDrawing(files[FILE] ?? '')} evenings={evenings} busy={busy} /></Suspense>}
              <ol className="steps">{build.steps.map((s, i) => <li key={s} data-state={steps[i]}>{steps[i] === 'done' && <Check size={20} />}<Rich>{s}</Rich>{steps[i] === 'done' && <span className="sr-only"> Done.</span>}{build.tips?.[i] && steps[i] !== 'done' && <details className="step-tip"><summary>How do I start?</summary><p><Rich>{build.tips[i]}</Rich></p></details>}</li>)}</ol>
              {best !== undefined && build.ideas && <section className="points"><h2>Make it yours</h2><p>It works, and it’s your code now. Here’s what people add next:</p><ul>{build.ideas.map(x => <li key={x}><Rich>{x}</Rich></li>)}</ul></section>}
              {!isDesign && <p className="judged">You’re judged on whether it works ({GROUPS.works.points} points), how it handles bad input ({GROUPS.careful.points}) and how well it’s organised ({GROUPS.tidy.points}).</p>}
              {isDesign && !drawn && !known && <><Goals report={report} /><p className="judged">Once it works, the rules will change. We’ll add a class that your code has never seen, and your design has to cope with it.</p></>}
              {!drawn && <p className="judged">Check as often as you like. Your files are saved while you type.</p>}
              {drawn && !known && <p className="judged">Once it works, the rules will change. Something happens that nobody had planned for, and your drawing has to cope with it.</p>}
            </>
          )}
          {at === 'files' && <GivenFiles files={build.given} ours={known ? build.rule.files : undefined} services={build.services} kind={build.kind} />}
          {at === 'data' && <DataPeek tables={build.tables} extra={build.extraTables} data={build.data} />}
          <div className="lesson-part" hidden={at !== 'help'}><Help build={build} code={files[open] ?? ''} file={open} problem={problem} shown={shown} onShow={() => { markShown(build); setTab('answer') }} onRestart={restart} /></div>
          {at === 'interview' && <Interview questions={build.interview} />}
          {at === 'answer' && <Answer build={build} />}
        </div>
      </article>
      <Divider name={halves} left="Job" right={drawn ? 'Drawing' : 'Code'} />

      <Spots value={spots}><div className="bench" ref={bench} data-result={result ? (passed ? 'go' : 'stop') : undefined} data-folded={(staged && !stage.open) || undefined} data-big={(staged && stage.open && (stage.view === 'app' || (best !== undefined && stage.view === 'classes'))) || undefined}>
        {drawn && (
          <Suspense fallback={<div className="board-sky" />}>
            <Board item={build} value={files[FILE] ?? ''} onChange={v => keep({ ...files, [FILE]: v })} {...evenings.board}>
              {!evenings.playing && onward}
            </Board>
          </Suspense>
        )}
        {staged && (
          <>
            <Suspense fallback={<div className="stage" />}>
              <Stage build={build} files={files} known={known} copes={copes} view={stage.view} onView={view => setStage({ view, open: true })} open={stage.open} onOpen={open => setStage({ ...stage, open })}>
                {rails}
                {details || <><p className="stage-empty">{busy ? 'One moment…' : 'Press “Check my build”, and you see here what works already.'}</p><div className="details"><Ahead checks={ahead} /></div></>}
              </Stage>
            </Suspense>
            {stage.open && <Grip name="stage" label="your program" above />}
            <div role="status">{(result || busy) && <p className="verdict" data-tone={busy ? undefined : passed && copes !== 'no' ? 'good' : 'bad'}>{!busy && (passed && copes !== 'no' ? <Check size={26} /> : <Cross size={26} />)}{busy ? waiting(status, build.kind) : says.text}</p>}</div>
          </>
        )}
        {!drawn && <FileTabs files={names} services={build.services} open={open} onOpen={setOpen} onAdd={add} onRemove={remove} fixed={fixed} marked={wrong} ending={ENDINGS[build.kind]}>
          <Reset key={open} value={files[open] ?? ''} fresh={(files[open] ?? '') === first} onReset={() => swap(first)} onBack={swap} />
        </FileTabs>}
        {!drawn && <section className="bench-code" aria-label={open}>
          <Editor key={`${open} ${round}`} kind={languageOf(open, build.kind)} schema={SCHEMA} value={files[open] ?? ''} onChange={v => keep({ ...files, [open]: v })} onRun={run} fault={light?.file === open ? light : null} label={`${open}. Press Escape then Tab to leave the editor.`} />
        </section>}
        {!staged && !drawn && (
          <Result title="Test cases" busy={busy} fresh={!result} says={slow ? { mood: 'thinking', text: waiting(status, build.kind) } : says} picture={rails} tools={!busy && result && !passed && at !== 'help' && <button className="btn btn-quiet" onClick={() => show('help')}>Get a hint</button>}>
            {details || <div className="details"><Ahead checks={ahead} /></div>}
          </Result>
        )}
      </div></Spots>
      {celebrating && (
        <Celebrate
          line={build.line} reward={reward} next={next} onClose={leaveParty}
          title={copes === 'no' ? `${build.name} works` : `${build.name} is built`}
          news={isDesign && party === 'first' && <NewRule build={build} drawn={drawn} copes={copes === 'ok' ? 'untouched' : 'no'} />}
          learned={copes === 'no' ? undefined : build.takeaway}
          stayFirst={copes === 'no'} stay={copes === 'no' ? `Change my ${drawn ? 'drawing' : 'code'}` : 'Look at my score'}
        >
          <p className="celebrate-score"><b>{shown ? Math.min(report.score, SHOWN_LIMIT) : report.score}</b> of 100</p>
        </Celebrate>
      )}
    </div>
  )
}
