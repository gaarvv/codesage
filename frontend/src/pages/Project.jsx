import { use, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bullet, Meter } from '../components/Bits.jsx'
import { CodeBlock, languageOf } from '../components/Code.jsx'
import Publish from '../components/Publish.jsx'
import { lineOf } from '../content/lines.js'
import { loadCourse } from '../content/load.js'
import { courseScore, nextStep } from '../game/scores.js'
import { projectOf, restartProject, useProgress } from '../game/store.js'
import NotFound from './NotFound.jsx'

export default function Project() {
  const line = lineOf(useParams().line)
  return line ? <Fetch key={line.id} line={line} /> : <NotFound />
}
const Fetch = ({ line }) => <Workbench line={line} course={use(loadCourse(line.id))} />

/** Reads like the file list of a repository. */
function Files({ files, kind }) {
  const names = Object.keys(files).sort((a, b) => a.localeCompare(b))
  const [open, setOpen] = useState(names[0])
  const shown = files[open] === undefined ? names[0] : open
  return (
    <section className="proj-files" aria-label="Files">
      <ul>{names.map(name => <li key={name}><button aria-current={name === shown ? 'true' : undefined} onClick={() => setOpen(name)}>{name}</button></li>)}</ul>
      <div className="file"><h2>{shown}</h2><CodeBlock kind={languageOf(shown, kind)}>{files[shown] || ' '}</CodeBlock></div>
    </section>
  )
}

const Mark = ({ children }) => <td data-got={children === undefined ? undefined : true}>{children ?? '–'}</td>

function Scores({ line, progress }) {
  return (
    <section className="card proj-scores">
      <div className="card-head"><h2>Your scores</h2><p className="quiet">{courseScore(line, progress)} of 100 for the whole course. Your best try counts.</p></div>
      <table>
        <thead><tr><th scope="col">Module</th><th scope="col">Build</th><th scope="col">Test</th></tr></thead>
        <tbody>
          {line.modules.map(m => <tr key={m.id}><th scope="row"><Link to={`/build/${m.id}`}>{m.number}. {m.build.name}</Link></th><Mark>{progress.builds[m.build.id]?.best}</Mark><Mark>{progress.tests[m.test.id]?.best}</Mark></tr>)}
        </tbody>
      </table>
    </section>
  )
}

function StartOver({ line }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <button className="btn btn-quiet proj-reset" onClick={() => setAsking(true)}>Start my project again</button>
  return (
    <div className="confirm">
      <p>This deletes every file of your project here, and you begin with module 1 again. Your scores stay, and so does anything on GitHub.</p>
      <button className="btn btn-danger" onClick={() => { restartProject(line.id); setAsking(false) }}>Delete my files</button>
      <button className="btn btn-quiet" onClick={() => setAsking(false)}>Keep them</button>
    </div>
  )
}

function Workbench({ line, course }) {
  const progress = useProgress()
  const project = projectOf(line.id, progress)
  const [query, setQuery] = useSearchParams()
  const [answer] = useState(query.get('github'))
  const started = project.at > 0 && Object.keys(project.files).length > 0
  const m = line.modules[Math.max(project.at, 1) - 1]
  const build = course.get(m.build.id)
  const done = Boolean(progress.builds[m.build.id])
  const next = nextStep(line, progress)
  const built = line.modules.filter(x => progress.builds[x.build.id]).length

  useEffect(() => { document.title = `${line.project.name} | CodeSage` }, [line])
  useEffect(() => { if (answer) setQuery({}, { replace: true }) }, [answer, setQuery])

  return (
    <div className="project" data-line={line.id}>
      <header className="proj-head">
        <Link to={`/map/${line.id}`} aria-label={`${line.name} line map`}><Bullet line={line.id} size="l" /></Link>
        <div>
          <h1>{line.project.name}</h1>
          <p>{line.project.about}</p>
        </div>
        <div className="proj-stage"><Meter value={built / line.modules.length} label={`${built} of ${line.modules.length} builds done`} /><span>{built} of {line.modules.length} builds done</span></div>
      </header>

      <div className="proj-body">
        {started ? (
          <div className="proj-main">
            <div className="proj-now">
              <p>{done ? `This is your project after build ${m.number}, ${m.build.name}.` : `You’re in the middle of build ${m.number}, ${m.build.name}.`}</p>
              {done && next ? <Link className="btn btn-main" to={next.to}>Carry on: {next.name}</Link> : <Link className="btn btn-main" to={`/build/${m.id}`}>{done ? 'Open the last build' : 'Carry on building'}</Link>}
            </div>
            <Files files={project.files} kind={line.id === 'spring' ? 'spring' : course.get(m.build.id).kind} />
          </div>
        ) : (
          <div className="proj-empty">
            <h2>Nothing built yet</h2>
            <p>You’ll write this project yourself, one build at a time. Learn a few small things, then use them in the next build.</p>
            <ol>{line.modules.map(x => <li key={x.id}><b>{x.build.name}</b> {x.build.about}</li>)}</ol>
            {next && <Link className="btn btn-main btn-big" to={next.to}>Start with {next.name}</Link>}
          </div>
        )}
        <aside className="proj-side">
          {started && <Publish line={line} build={build} project={project} done={done} answer={answer} />}
          <Scores line={line} progress={progress} />
          {started && <StartOver line={line} />}
        </aside>
      </div>
    </div>
  )
}
