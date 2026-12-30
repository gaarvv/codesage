import { use, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bullet, Meter, Rich } from '../components/Bits.jsx'
import { CodeBlock } from '../components/Code.jsx'
import { Check, Chevron } from '../components/Icons.jsx'
import Publish from '../components/Publish.jsx'
import { loadCourse } from '../content/load.js'
import { grade } from '../engine/client.js'
import { incidentsOf, solvedIn } from '../game/errors.js'
import { PASS } from '../game/scores.js'
import { answersOf, diaryKey, projectKey, projectOf, useProgress } from '../game/store.js'
import '../styles/design.css'

/** Where the learner's projects are on GitHub, by module. */
const reposOf = (line, progress) => Object.fromEntries(line.modules.filter(m => m.own).map(m => [m.id, projectOf(projectKey(m.build), progress).repo]).filter(([, repo]) => repo))

/**
 * Everything for the repository. Each answer is checked again, twice: what comes back becomes its
 * tests, and what isn't the same both times is left out of them.
 */
async function pack({ line, course, progress, answers, say }) {
  const { diaryProject } = await import('../export/diary.js')
  const checked = []
  for (const [i, { task, code }] of answers.entries()) {
    say(`Writing tests, ${i + 1} of ${answers.length}…`)
    const [first, second] = [await grade(task.kind, task.id, code), await grade(task.kind, task.id, code)]
    checked.push({ task, code, tests: first.tests ?? [], again: second.tests ?? [] })
  }
  return diaryProject({ line, course, progress, answers: checked, projects: reposOf(line, progress), site: location.origin })
}

/** What one module has put into the diary so far. */
function Entry({ m, progress, answers }) {
  const test = progress.tests[m.test.id]
  const learned = m.levels.filter(l => progress.done[l.id]).length
  const begun = test || learned || answers.length
  return (
    <li className="card diary-entry" data-begun={begun ? true : undefined}>
      <div>
        <h2>{m.number}. {m.name}</h2>
        <p className="quiet">{[learned > 0 && `${learned} of ${m.levels.length} stops`, test && `test ${test.best} of 100`].filter(Boolean).join(', ') || 'Nothing in here yet.'}</p>
      </div>
      {answers.map(({ task, code }) => (
        <details key={task.id}>
          <summary><Check size={20} /><b>{task.name}</b><Chevron size={20} /></summary>
          <p><Rich>{task.task}</Rich></p>
          <CodeBlock kind={task.kind}>{code.trimEnd()}</CodeBlock>
        </details>
      ))}
      {!answers.length && begun ? <Link className="btn btn-line" to={`/test/${m.id}`}>{test ? 'Take the test again' : 'Take the module test'}</Link> : null}
    </li>
  )
}

/** One repository for a whole course: what was learned, what was written in the module tests, and which errors were solved. */
export default function Diary({ line }) {
  const course = use(loadCourse(line.id))
  const progress = useProgress()
  const [query, setQuery] = useSearchParams()
  const [answer] = useState(query.get('github'))
  const { name, about, repo } = line.diary
  const key = diaryKey(line)
  const written = answersOf(line, progress)
  const answers = Object.fromEntries(line.modules.map(m => [m.id, course.get(m.test.id).tasks.filter(t => written[t.id] !== undefined).map(task => ({ task, code: written[task.id] }))]))
  const all = Object.values(answers).flat()
  const passed = line.modules.filter(m => progress.tests[m.test.id]?.best >= PASS).length
  const [solved, faults] = [solvedIn(line, progress), incidentsOf(line).length]
  const anything = all.length > 0 || line.levels.some(l => progress.done[l.id])
  const work = {
    key, name, about, repo,
    message: `Diary: ${passed} of ${line.modules.length} modules passed`,
    says: 'You get a folder for each module with what you learned and the code you wrote in its test. Every answer comes with JUnit tests, and one command runs them all.',
    busy: 'Writing tests…',
    pack: say => pack({ line, course, progress, answers: all, say }),
  }
  useEffect(() => { document.title = 'Course diary | CodeSage' }, [])
  useEffect(() => { if (answer) setQuery({}, { replace: true }) }, [answer, setQuery])
  return (
    <div className="project" data-line={line.id}>
      <header className="proj-head">
        <Link to={`/map/${line.id}`} aria-label={`${line.name} line map`}><Bullet line={line.id} size="l" /></Link>
        <div>
          <h1>{name}</h1>
          <p>One repository for the whole course. Everything you write in a module test and get right goes in here by itself.</p>
        </div>
        <div className="proj-stage"><Meter value={passed / line.modules.length} label={`${passed} of ${line.modules.length} modules passed`} /><span>{passed} of {line.modules.length} modules passed</span><Link to={`/project/${line.id}`}>All my projects</Link></div>
      </header>
      <div className="proj-body">
        <ol className="proj-list">{line.modules.map(m => <Entry key={m.id} m={m} progress={progress} answers={answers[m.id]} />)}</ol>
        <aside className="proj-side">
          {anything
            ? <Publish page={key} work={work} project={projectOf(key, progress)} answer={answer} />
            : <section className="card"><div className="card-head"><h2>Still empty</h2><p className="quiet">It begins with your first stop, and gets its first code with your first module test.</p></div><Link className="btn btn-line" to={`/map/${line.id}`}>Go to the map</Link></section>}
          <section className="card">
            <div className="card-head"><h2>Your error book</h2><p className="quiet">{solved} of {faults} incidents solved. What you learned from them is in the diary as well.</p></div>
            <Link className="btn btn-quiet" to="/errors">Open my error book</Link>
          </section>
        </aside>
      </div>
    </div>
  )
}

/** The way in, on the page with all projects. */
export function DiaryCard({ line }) {
  const progress = useProgress()
  const count = Object.keys(answersOf(line, progress)).length
  const { repo } = projectOf(diaryKey(line), progress)
  return (
    <li className="card">
      <div><h2>Course diary</h2><p>What you learned and what you wrote in the module tests, with real unit tests, as one repository that grows with you.</p>{repo && <p><a href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">{repo}</a></p>}</div>
      <p className="quiet">{count === 0 ? 'Your first module test fills it.' : count === 1 ? '1 answer in it.' : `${count} answers in it.`}</p>
      <Link className="btn btn-line" to={`/project/${diaryKey(line)}`}>Open my diary</Link>
    </li>
  )
}
