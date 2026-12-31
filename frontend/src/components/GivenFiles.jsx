import { CodeBlock, languageOf } from './Code.jsx'
import { foldersOf } from './folders.js'

/**
 * Files the learner can read but not change. `ours` came later, with a new rule.
 * With several services, each of them has a heading of its own.
 */
export default function GivenFiles({ files, ours = [], services, kind, children }) {
  const all = [...ours, ...files]
  const file = (f, Name, name = f.name) => <section key={f.name} className="file" data-ours={ours.includes(f) || undefined}><Name>{name}</Name><CodeBlock kind={languageOf(f.name, kind)} file={f.name}>{f.code}</CodeBlock></section>
  const of = folder => all.filter(f => f.name.startsWith(`${folder}/`))
  return (
    <>
      <p className="quiet">{children ?? 'These files are already part of the app, so your code can use everything in them.'}</p>
      {services
        ? foldersOf(services, all.map(f => f.name)).map(s => <section key={s} className="file-service"><h2>{s}</h2>{of(s).map(f => file(f, 'h3', f.name.slice(s.length + 1)))}</section>)
        : all.map(f => file(f, 'h2'))}
    </>
  )
}
