// The drawing of the classes as text, in the language that GitHub turns into a picture.

const KINDS = { interface: 'interface', abstract: 'abstract', enum: 'enumeration', record: 'record' }
const sign = m => (m.hidden ? '-' : '+')

/** @param model what readClasses gives back */
export function mermaid({ classes, links }) {
  const kind = Object.fromEntries(classes.map(c => [c.name, c.kind]))
  return ['classDiagram',
    ...classes.flatMap(c => [
      `  class ${c.name} {`,
      ...(KINDS[c.kind] ? [`    <<${KINDS[c.kind]}>>`] : []),
      ...c.fields.map(f => `    ${f.constant ? '' : sign(f)}${f.name}`),
      ...c.methods.filter(m => !m.hidden).map(m => `    ${sign(m)}${m.name}(${m.params.join(', ')})`),
      '  }',
    ]),
    ...links.map(l => (l.type === 'is'
      ? `  ${l.to} ${kind[l.to] === 'interface' ? '<|..' : '<|--'} ${l.from}`
      : `  ${l.from} o-- ${l.many ? '"*" ' : ''}${l.to}`)),
  ].join('\n')
}
