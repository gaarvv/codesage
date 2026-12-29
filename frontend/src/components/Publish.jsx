import { useEffect, useState } from 'react'
import { canUpload, connectLink, disconnect, readRepo, upload, whoAmI } from '../export/github.js'
import { reindentFiles } from '../content/indent.js'
import { languageById, LANGUAGES } from '../content/language.js'
import { study } from '../engine/client.js'
import { projectFor, takeHome } from '../export/index.js'
import { zip } from '../export/zip.js'
import { play } from '../game/sound.js'
import { projectKey, projectOf, published, useStep } from '../game/store.js'

const ANSWERS = { no: 'GitHub said no, or you closed the page there. You can try again.', yes: 'Connected. Now pick a name for your repository.' }
const link = repo => `https://github.com/${repo}`

function save(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** What to call the repository. Whoever has the other language on GitHub already needs a second name. */
function nameFor(build) {
  const { repo } = projectFor(build)
  const other = build.language && LANGUAGES.find(l => l.id !== build.language).id
  return other && projectOf(projectKey(build, other)).repo ? `${repo}-${build.language}` : repo
}

/** For when CodeSage can't upload by itself: how to do it by hand, and where to note the address. */
function ByHand({ build, project, repo }) {
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  const note = e => {
    e.preventDefault()
    const found = readRepo(text)
    setWrong(!found)
    if (found) { published(projectKey(build), found, []); play('depart'); setText('') }
  }
  return (
    <details className="by-hand">
      <summary>Put it on GitHub</summary>
      <ol>
        <li>Download the ZIP file, and unpack it.</li>
        <li>Make a repository at <a href={`https://github.com/new?name=${repo}`} target="_blank" rel="noreferrer">github.com/new</a>. Leave everything else as it is.</li>
        <li>Open a terminal in the folder and type these lines, with your own name in the address:
          <pre tabIndex={0}><code>{`git init -b main\ngit add .\ngit commit -m "${projectFor(build).name}"\ngit remote add origin https://github.com/YOU/${repo}.git\ngit push -u origin main`}</code></pre>
        </li>
      </ol>
      <p>No Git on your computer? Choose “uploading an existing file” on the page of your new repository, and drag everything from the folder into it.</p>
      <form onSubmit={note}>
        <label>{project.repo ? 'New address' : 'Its address'} <input value={text} onChange={e => { setText(e.target.value); setWrong(false) }} placeholder={`github.com/you/${repo}`} autoCapitalize="none" spellCheck={false} maxLength={200} /></label>
        <button className="btn btn-quiet" disabled={!text.trim()}>Save it</button>
        {wrong && <p role="alert">That should look like github.com/you/{repo}.</p>}
      </form>
    </details>
  )
}

function Uploader({ page, build, project, repo: firstName, answer, pack }) {
  const key = projectKey(build)
  const [login, setLogin] = useState(undefined)
  const [name, setName] = useState(firstName)
  const [isPrivate, setPrivate] = useState(true)
  const [busy, setBusy] = useState(false)
  const [news, setNews] = useState(ANSWERS[answer] ? { text: ANSWERS[answer] } : null)
  const [fresh, setFresh] = useState(false) // A new repository, though there's one already.
  const repo = fresh ? null : project.repo

  useEffect(() => { whoAmI().then(setLogin, () => setLogin(null)) }, [])

  const send = async e => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setNews(null)
    let files
    try {
      files = await pack()
      const { repo: at, same } = await upload({ name: name.trim(), repo, isPrivate, about: projectFor(build).about, message: build.language ? `${build.name}, in ${languageById(build.language).name}` : `Module ${build.number}: ${build.name}`, files, gone: repo ? project.sent : [] })
      published(key, at, Object.keys(files))
      setFresh(false)
      setNews({ text: same ? 'Your repository already had all of this.' : 'Everything is uploaded.', good: true })
      play('depart')
    } catch (error) {
      if (error.status === 401) setLogin(null)
      if (error.repo) { published(key, error.repo, Object.keys(files)); setFresh(false) }
      if (error.lost) setFresh(true)
      setNews({ text: error.message })
    }
    setBusy(false)
  }
  const leave = async () => {
    try { await disconnect(); setLogin(null); setNews(null) } catch (error) { setNews({ text: error.message }) }
  }

  if (login === undefined) return <p className="quiet">Asking GitHub…</p>
  return (
    <>
      {login === null
        ? <a className="btn btn-line" href={connectLink(page)}>Connect GitHub</a>
        : (
          <form className="publish-form" onSubmit={send}>
            {!repo && (
              <>
                <label className="publish-name">Name <input value={name} onChange={e => setName(e.target.value.replace(/\s/g, '-'))} maxLength={100} pattern="[A-Za-z0-9._\-]+" required autoCapitalize="none" spellCheck={false} /></label>
                <fieldset>
                  <legend className="sr-only">Who can see it?</legend>
                  <label><input type="radio" name="who" checked={isPrivate} onChange={() => setPrivate(true)} /><span><b>Private</b> Only you can see it.</span></label>
                  <label><input type="radio" name="who" checked={!isPrivate} onChange={() => setPrivate(false)} /><span><b>Public</b> Anyone can see it. Good for showing your work.</span></label>
                </fieldset>
              </>
            )}
            <button className="btn btn-line" disabled={busy}>{busy ? 'Uploading…' : repo ? 'Upload my latest changes' : 'Upload to GitHub'}</button>
          </form>
        )}
      {news && <p role="status" className={news.good ? 'publish-news is-good' : 'publish-news'}>{news.text}</p>}
      {login && <p className="quiet">Connected as {login}. <button className="link" onClick={leave}>Disconnect</button></p>}
      {login === null && <p className="quiet">CodeSage asks to create repositories and add files to them. It keeps no key: the connection ends after 8 hours.</p>}
    </>
  )
}

/** Take the project home, as a ZIP file or into a repository. `page` is the end of this page's address, to come back to from GitHub. */
export default function Publish({ line, page, build, project, done, answer }) {
  const repo = nameFor(build)
  const drawn = build.kind === 'traffic'
  const step = useStep()
  const [packing, setPacking] = useState(false)
  const [trouble, setTrouble] = useState(null)
  /** A drawing takes a few seconds: its evening is played again, also without each of its parts. */
  const pack = async () => {
    const traffic = drawn && await Promise.all([study(build.id, project.files), import('../export/simulator.js')]).then(([facts, simulator]) => ({ facts, simulator: simulator.default }))
    if (traffic && !traffic.facts) throw new Error('This drawing can’t be read any more. Start your project again, and you get a new one.')
    return reindentFiles(await takeHome({ line, build, files: project.files, site: location.origin, traffic }), step)
  }
  const download = async () => {
    if (packing) return
    setPacking(true)
    setTrouble(null)
    try { save(zip(await pack(), repo), `${repo}.zip`) } catch (error) { setTrouble(error.message) }
    setPacking(false)
  }
  return (
    <section className="card publish">
      <div className="card-head">
        <h2>{project.repo ? 'It’s on GitHub' : 'Take it with you'}</h2>
        {project.repo
          ? <p><a href={link(project.repo)} target="_blank" rel="noreferrer">{project.repo}</a></p>
          : <p className="quiet">{drawn ? 'You get a design document with your drawing, all its numbers and what each part is good for. The simulation comes with it, so it runs on your own computer.' : 'You get your code, a README, tests and everything needed to run it on your own computer.'}</p>}
      </div>
      {!done && <p className="note">{build.language || drawn ? 'The build' : `Build ${build.number}`} isn’t finished, so {drawn ? 'your drawing may not reach everything yet' : 'the project may not run yet'}.</p>}
      {canUpload && <Uploader page={page} build={build} project={project} repo={repo} answer={answer} pack={pack} />}
      <button className={canUpload ? 'btn btn-quiet' : 'btn btn-line'} onClick={download} aria-disabled={packing}>{packing && drawn ? 'Playing your evening…' : 'Download as ZIP'}</button>
      {trouble && <p role="alert" className="publish-news">{trouble}</p>}
      {!canUpload && <ByHand build={build} project={project} repo={repo} />}
    </section>
  )
}
