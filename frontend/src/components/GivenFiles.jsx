import { CodeBlock, languageOf } from './Code.jsx'

/** Files the learner can read but not change. */
const GivenFiles = ({ files, kind, children }) => (
  <>
    <p className="quiet">{children ?? 'These files are already part of the app, so your code can use everything in them.'}</p>
    {files.map(f => <section key={f.name} className="file"><h2>{f.name}</h2><CodeBlock kind={languageOf(f.name, kind)}>{f.code}</CodeBlock></section>)}
  </>
)

export default GivenFiles
