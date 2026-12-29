import { useMemo, useState } from 'react'
import { readClasses } from '../diagram/read.js'
import AppWindow from './AppWindow.jsx'
import Diagram, { useClasses } from './Diagram.jsx'
import { Chevron } from './Icons.jsx'
import Tabs from './Tabs.jsx'

const byName = files => Object.fromEntries(files.map(f => [f.name, f.code]))
const VIEWS = [['classes', 'Your classes'], ['app', 'The app'], ['checks', 'Test cases']]
const VIEWS_OF_SERVICES = VIEWS.slice(1) // What they say to each other matters more there, and that stands beside the app.

/** The learner's classes, with ours among them once the rules have changed. */
function Drawing({ build, files, known, copes }) {
  const all = useMemo(() => ({ ...byName(build.given), ...files, ...(known && byName(build.rule.files)) }), [build, files, known])
  const ours = useMemo(() => (known ? readClasses(byName(build.rule.files), build.language).classes.map(c => c.name) : []), [build, known])
  const model = useClasses(all, build.language ?? 'java')
  if (!model?.classes.length) return <p className="stage-empty">Your classes appear here as soon as your code can be read.</p>
  return (
    <>
      <Diagram model={model} extra={ours} marks={Object.fromEntries(copes ? ours.map(name => [name, copes === 'no' ? 'no' : 'ok']) : [])} />
      <p className="stage-note">Drawn from your code, while you type.</p>
    </>
  )
}

/**
 * What stands above the editor of a program that has a page: the drawing, the app, and what the test cases said.
 * @param known  the rules have changed, so our class is part of the picture
 * @param copes  how the learner's code gets on with it: 'ok' or 'no', or undefined
 */
export default function Stage({ build, files, known, copes, view, onView, open, onOpen, children }) {
  const [visited, setVisited] = useState(view === 'app') // The app starts when somebody looks at it, and then keeps running.
  const go = id => { if (id === 'app') setVisited(true); onView(id) }
  return (
    <section className="stage" aria-label="Your program" data-open={open}>
      <div className="stage-bar">
        <Tabs tabs={build.services ? VIEWS_OF_SERVICES : VIEWS} open={view} onOpen={go} label="Your program" panel="stage" className="stage-tabs" />
        <button className="stage-fold" aria-expanded={open} aria-controls="stage" onClick={() => onOpen(!open)}><Chevron /><span className="sr-only">{open ? 'Hide this part' : 'Show this part'}</span></button>
      </div>
      <div className="stage-view" id="stage" role="tabpanel" aria-labelledby={`tab-${view}`} hidden={!open}>
        {view === 'classes' && <Drawing build={build} files={files} known={known} copes={copes} />}
        {visited && <div className="stage-app" hidden={view !== 'app'}><AppWindow build={build} files={files} loses={known ? build.loses : undefined} active={open && view === 'app'} /></div>}
        {view === 'checks' && <div className="stage-checks" role="group" aria-label="Test cases" tabIndex={0}><h2 className="sr-only">Test cases</h2>{children}</div>}
      </div>
    </section>
  )
}
