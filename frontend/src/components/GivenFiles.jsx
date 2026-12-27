import { CodeBlock, languageOf } from './Code.jsx'

/** Files the learner can read but not change. `ours` came later, with a new rule. */
const GivenFiles = ({ files, ours = [], kind, children }) => (
  <>
    <p className="quiet">{children ?? 'These files are already part of the app, so your code can use everything in them.'}</p>
    {[...ours, ...files].map(f => <section key={f.name} className="file" data-ours={ours.includes(f) || undefined}><h2>{f.name}</h2><CodeBlock kind={languageOf(f.name, kind)}>{f.code}</CodeBlock></section>)}
  </>
)

export default GivenFiles
