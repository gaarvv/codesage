import { use, useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Meter } from '../components/Bits.jsx'
import { Errors } from '../components/Incident.jsx'
import { Alarm } from '../components/Icons.jsx'
import { loadCourse } from '../content/load.js'
import { chapters, FAULTY, findErrors, solvedIn } from '../game/errors.js'
import { useProgress } from '../game/store.js'
import '../styles/incident.css'

/** One incident and its errors. Before it's solved, only its place is shown. */
function Chapter({ chapter: { stop, module, solved, errors } }) {
  if (solved) return (
    <section className="book-part" aria-labelledby={stop.id} data-line={stop.line}>
      <h2 id={stop.id}>{stop.title}</h2>
      <p className="quiet">Module {module.number}, {module.name}. <Link to={`/play/${stop.id}`}>Go through it again</Link></p>
      <Errors errors={errors} />
    </section>
  )
  return (
    <section className="book-part book-shut" aria-labelledby={stop.id} data-line={stop.line}>
      <Alarm size={26} />
      <div><h2 id={stop.id}>{stop.title}</h2><p>Solve this incident in module {module.number}, and {errors.length} more errors come into your book.</p></div>
      <Link className="btn btn-line" to={`/play/${stop.id}`}>Solve it</Link>
    </section>
  )
}

/** What the learner is looking for. The whole book is searched, also the parts that aren't theirs yet: an error can’t wait. */
function Found({ found, asked }) {
  if (!found.length) return (
    <p className="quiet" role="status">Nothing in here about “{asked.trim().slice(0, 60)}”. Look for the word that ends with Exception or Error, and try that one on its own.</p>
  )
  const stops = [...new Map(found.map(e => [e.stop.id, e.stop])).values()]
  return (
    <>
      <p className="sr-only" role="status">{found.length} found</p>
      {stops.map(stop => (
        <section key={stop.id} className="book-part" data-line={stop.line}>
          <p className="quiet">From <Link to={`/play/${stop.id}`}>{stop.title}</Link></p>
          <Errors errors={found.filter(e => e.stop === stop)} />
        </section>
      ))}
    </>
  )
}

/** Everything that went wrong once, and what to do about it. */
export default function ErrorBook() {
  const progress = useProgress()
  const [asked, setAsked] = useState('')
  const looking = useDeferredValue(asked)
  const courses = FAULTY.map(line => ({ line, course: use(loadCourse(line.id)) }))
  const all = useMemo(() => courses.flatMap(({ line, course }) => chapters(line, course, progress)), [courses.length, progress]) // the courses never change once they're here
  const solved = FAULTY.reduce((n, l) => n + solvedIn(l, progress), 0)
  const known = all.filter(c => c.solved).reduce((n, c) => n + c.errors.length, 0)
  return (
    <div className="book" data-line={FAULTY[0].id}>
      <header>
        <h1>Your error book</h1>
        <p>Each incident you solve adds its errors to this book: what they say, what they mean, and what to do. Keep it open when you work on your own programs.</p>
        <Meter value={solved / all.length} label={`${solved} of ${all.length} incidents solved`} />
        <p className="quiet">{solved} of {all.length} incidents solved, {known} errors in your book.</p>
      </header>
      <label className="book-find">
        <span>Have you got an error in front of you?</span>
        <input type="search" value={asked} onChange={e => setAsked(e.target.value)} placeholder="Paste it here, or type a word of it" />
      </label>
      {looking.trim().length > 1 ? <Found found={findErrors(all, looking)} asked={looking} /> : all.map(c => <Chapter key={c.stop.id} chapter={c} />)}
    </div>
  )
}
