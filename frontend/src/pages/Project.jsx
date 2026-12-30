import { lazy, Suspense, use, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bullet, Meter } from '../components/Bits.jsx'
import { CodeBlock, languageOf } from '../components/Code.jsx'
import Diagram from '../components/Diagram.jsx'
import { Check } from '../components/Icons.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import Publish, { workOf } from '../components/Publish.jsx'
import { inLanguage, languageById, LANGUAGES } from '../content/language.js'
import { LINES, lineOf, moduleById } from '../content/lines.js'
import { loadCourse } from '../content/load.js'
import { readClasses } from '../diagram/read.js'
import { courseScore, nextStep } from '../game/scores.js'
import { diaryKey, isBuilt, projectKey, projectOf, restartProject, useLanguage, useProgress } from '../game/store.js'
import { formerProject } from '../export/index.js'
import { saveAs, zip } from '../export/zip.js'
import { FILE } from '../traffic/drawing.js'
import Diary, { DiaryCard } from './Diary.jsx'
import NotFound from './NotFound.jsx'
import '../styles/design.css'

const System = lazy(() => import('../components/traffic/System.jsx'))

/** Most courses have one project, which grows. In others, every module has its own. */
export default function Project() {
  const { line: id } = useParams()
  const diary = LINES.find(l => l.diary && id === diaryKey(l))
  if (diary) return <Diary line={diary} />
  const own = moduleById(id)
  const line = lineOf(own?.line ?? id)
  if (!line || (own && !own.own)) return <NotFound />
  return line.own && !own ? <Projects line={line} /> : <Fetch key={id} line={line} own={own} />
}
const Fetch = ({ line, own }) => <Workbench line={line} own={own} course={use(loadCourse(line.id))} />

/** Reads like the file list of a repository. */
function Files({ files, kind }) {
  const names = Object.keys(files).sort((a, b) => a.localeCompare(b))
  const [open, setOpen] = useState(names[0])
  const shown = files[open] === undefined ? names[0] : open
  return (
    <section className="proj-files" aria-label="Files">
      <ul>{names.map(name => <li key={name}><button aria-current={name === shown ? 'true' : undefined} onClick={() => setOpen(name)}>{name}</button></li>)}</ul>
      <div className="file"><h2>{shown}</h2><CodeBlock kind={languageOf(shown, kind)} file={shown}>{files[shown] || ' '}</CodeBlock></div>
    </section>
  )
}

/** How the learner's classes hang together, drawn from their code. */
function Picture({ build, files }) {
  const model = useMemo(() => readClasses({ ...Object.fromEntries(build.given.filter(g => !g.forChecks).map(g => [g.name, g.code])), ...files }, build.language ?? 'java'), [build, files])
  return model?.classes.length > 1 && <section className="proj-picture" aria-labelledby="picture"><h2 id="picture">How it fits together</h2><Diagram model={model} /></section>
}

const Mark = ({ children }) => <td data-got={children === undefined ? undefined : true}>{children ?? '–'}</td>

function Scores({ line, modules = line.modules, note, progress }) {
  return (
    <section className="card proj-scores">
      <div className="card-head"><h2>Your scores</h2><p className="quiet">{note}</p></div>
      <table>
        <thead><tr><th scope="col">Module</th><th scope="col">Build</th><th scope="col">Test</th></tr></thead>
        <tbody>
          {modules.map(m => <tr key={m.id}><th scope="row"><Link to={`/build/${m.id}`}>{m.number}. {m.build.name}</Link></th><Mark>{progress.builds[m.build.id]?.best}</Mark><Mark>{progress.tests[m.test.id]?.best}</Mark></tr>)}
        </tbody>
      </table>
    </section>
  )
}

function StartOver({ project, language, own, drawn }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <button className="btn btn-quiet proj-reset" onClick={() => setAsking(true)}>Start my project again</button>
  return (
    <div className="confirm">
      <p>{drawn ? 'This deletes your drawing here, and you begin with Sage’s again. ' : language ? `This deletes the ${language} files of this project here. ` : own ? 'This deletes your files here, and you begin with the first step again. ' : 'This deletes every file of your project here, and you begin with module 1 again. '}Your scores stay, and so does anything on GitHub.</p>
      <button className="btn btn-danger" onClick={() => { restartProject(project); setAsking(false) }}>{drawn ? 'Delete my drawing' : 'Delete my files'}</button>
      <button className="btn btn-quiet" onClick={() => setAsking(false)}>{drawn ? 'Keep it' : 'Keep them'}</button>
    </div>
  )
}

/** The one project that a course had before each of its modules got its own. Whoever has files in it keeps them. */
function Former({ line, progress }) {
  const { files, repo } = projectOf(line.id, progress)
  if (!line.former || !Object.keys(files).length) return null
  const { name, repo: folder } = line.former
  const save = () => saveAs(zip(formerProject({ line, files, site: location.origin }), folder), `${folder}.zip`)
  return (
    <li className="card">
      <div><h2>{name}</h2><p>The project that grew over the whole course, before the modules got one each. It’s yours, so it stays here.</p>{repo && <p><a href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">{repo}</a></p>}</div>
      <button className="btn btn-line" onClick={save}>Download as ZIP</button>
    </li>
  )
}

/** Every project of a line where each module has its own. */
function Projects({ line }) {
  const progress = useProgress()
  useEffect(() => { document.title = 'My projects | CodeSage' }, [])
  const states = m => (line.languages && m.build.kind !== 'traffic' ? LANGUAGES : [{}]).map(l => {
    const item = { ...m.build, language: l.id }
    const started = Object.keys(projectOf(projectKey(item), progress).files).length > 0
    return { ...l, state: !started ? null : isBuilt(item, progress) ? 'built' : 'under way' }
  }).filter(l => l.state)
  return (
    <div className="project" data-line={line.id}>
      <header className="proj-head">
        <Link to={`/map/${line.id}`} aria-label={`${line.name} line map`}><Bullet line={line.id} size="l" /></Link>
        <div>
          <h1>My projects</h1>
          <p>The modules of {line.name} end with a project each. Keep them: they’re what you show when somebody asks what you’ve made.</p>
        </div>
      </header>
      <div className="proj-body">
        <ol className="proj-list">
          {line.diary && <DiaryCard line={line} />}
          {line.modules.filter(m => m.own).map(m => {
            const own = states(m)
            return (
              <li key={m.id} className="card">
                <div><h2>{m.project.name}</h2><p>{m.project.about}</p></div>
                {own.length > 0 && <ul className="proj-states">{own.map(l => <li key={l.id ?? 'drawing'} data-built={l.state === 'built' || undefined}>{l.state === 'built' && <Check size={18} />}{l.name ? `${l.name}, ${l.state}` : l.state === 'built' ? 'Built' : 'Under way'}</li>)}</ul>}
                {own.length ? <Link className="btn btn-line" to={`/project/${m.id}`}>Open it</Link> : <Link className="btn btn-quiet" to={`/build/${m.id}`}>See the job</Link>}
              </li>
            )
          })}
          <Former line={line} progress={progress} />
        </ol>
        <aside className="proj-side"><Scores line={line} progress={progress} note={`${courseScore(line, progress)} of 100 for the whole course. Your best try counts${line.languages ? ', whichever language it was in' : ''}.`} /></aside>
      </div>
    </div>
  )
}

/** Nothing here yet: what this project will be, and where to begin. */
function Empty({ line, m, own, language, next }) {
  if (own) {
    return (
      <div className="proj-empty">
        <h2>{language ? `Nothing built in ${language} yet` : m.build.kind === 'traffic' ? 'Nothing drawn yet' : 'Nothing built yet'}</h2>
        <p>{m.build.kind !== 'traffic' ? 'Its web page is finished already. You write the classes behind it, and try them out on the page while you work.' : 'You start with a small system that’s far too weak for all the people who are coming. Then it’s your turn.'}</p>
        <Link className="btn btn-main btn-big" to={`/build/${m.id}`}>Start the build</Link>
      </div>
    )
  }
  return (
    <div className="proj-empty">
      <h2>Nothing built yet</h2>
      <p>You’ll write this project yourself, one build at a time. Learn a few small things, then use them in the next build.</p>
      <ol>{line.modules.map(x => <li key={x.id}><b>{x.build.name}</b> {x.build.about}</li>)}</ol>
      {next && <Link className="btn btn-main btn-big" to={next.to}>Start with {next.name}</Link>}
    </div>
  )
}

/** One project: its files, its scores, and how to take it home. `own` is the module, if the project belongs to one. */
function Workbench({ line, own, course }) {
  const progress = useProgress()
  const chosen = useLanguage()
  const [query, setQuery] = useSearchParams()
  const [answer] = useState(query.get('github'))
  const m = own ?? line.modules[Math.max(projectOf(line.id, progress).at, 1) - 1]
  const build = inLanguage(course.get(m.build.id), chosen)
  const key = projectKey(build)
  const project = projectOf(key, progress)
  const { name, about } = m.project
  const started = project.at > 0 && Object.keys(project.files).length > 0
  const done = isBuilt(build, progress)
  const next = nextStep(line, progress)
  const built = line.modules.filter(x => progress.builds[x.build.id]).length
  const language = languageById(build.language)?.name
  const drawn = build.kind === 'traffic'

  useEffect(() => { document.title = `${name} | CodeSage` }, [name])
  useEffect(() => { if (answer) setQuery({}, { replace: true }) }, [answer, setQuery])

  const now = drawn ? (done ? 'This is your finished drawing.' : 'You’re still working on this one.') : own ? `${done ? 'This is your finished project' : 'You’re still building this one'}${language ? `, in ${language}` : ''}.`
    : done ? `This is your project after build ${m.number}, ${m.build.name}.` : `You’re in the middle of build ${m.number}, ${m.build.name}.`
  return (
    <div className="project" data-line={line.id}>
      <header className="proj-head">
        <Link to={`/map/${line.id}`} aria-label={`${line.name} line map`}><Bullet line={line.id} size="l" /></Link>
        <div>
          <h1>{name}</h1>
          <p>{about}</p>
        </div>
        {own
          ? <div className="proj-stage">{build.language && <LanguageSwitch language={build.language} light />}<Link to={`/project/${line.id}`}>All my projects</Link></div>
          : <div className="proj-stage"><Meter value={built / line.modules.length} label={`${built} of ${line.modules.length} builds done`} /><span>{built} of {line.modules.length} builds done</span></div>}
      </header>

      <div className="proj-body">
        {started ? (
          <div className="proj-main">
            <div className="proj-now">
              <p>{now}</p>
              {!own && done && next ? <Link className="btn btn-main" to={next.to}>Carry on: {next.name}</Link> : <Link className="btn btn-main" to={`/build/${m.id}`}>{!done ? 'Carry on building' : own ? 'Open the build' : 'Open the last build'}</Link>}
            </div>
            {drawn ? <section className="proj-picture" aria-labelledby="picture"><h2 id="picture">How it fits together</h2><Suspense fallback={null}><System text={project.files[FILE]} scene={build.scene} label={name} /></Suspense></section> : (
              <>
                {own && <Picture build={build} files={project.files} />}
                <Files key={key} files={project.files} kind={build.kind} />
              </>
            )}
          </div>
        ) : <Empty line={line} m={m} own={own} language={language} next={next} />}
        <aside className="proj-side">
          {started && <Publish key={key} page={own?.id ?? line.id} work={workOf({ line, build, project, done })} project={project} answer={answer} />}
          <Scores line={line} modules={own && [own]} progress={progress} note={own && !language ? 'Your best try counts.' : own ? 'Your best try counts, whichever language it was in.' : `${courseScore(line, progress)} of 100 for the whole course. Your best try counts.`} />
          {started && <StartOver key={key} project={key} language={language} own={Boolean(own)} drawn={drawn} />}
        </aside>
      </div>
    </div>
  )
}
