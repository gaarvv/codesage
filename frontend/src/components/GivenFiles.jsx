import { CodeBlock, languageOf } from './Code.jsx'

/**
 * Files the learner can read but not change. `ours` came later, with a new rule.
 * With several services, each of them has a heading of its own.
 */
export default function GivenFiles({ files, ours = [], services, kind, children }) {
  const all = [...ours, ...files]
  const file = (f, Name, name = f.name) => <section key={f.name} className="file" data-ours={ours.includes(f) || undefined}><Name>{name}</Name><CodeBlock kind={languageOf(f.name, kind)} file={f.name}>{f.code}</CodeBlock></section>
  const of = service => all.filter(f => f.name.startsWith(`${service}/`))
  return (
    <>
      <p className="quiet">{children ?? 'These files are already part of the app, so your code can use everything in them.'}</p>
      {services
        ? services.filter(s => of(s).length).map(s => <section key={s} className="file-service"><h2>{s}</h2>{of(s).map(f => file(f, 'h3', f.name.slice(s.length + 1)))}</section>)
        : all.map(f => file(f, 'h2'))}
    </>
  )
}
