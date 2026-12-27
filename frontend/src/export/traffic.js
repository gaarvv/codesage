// A drawing goes home as a design document: what the system has to do, how it looks, what it
// reached, and what each part is good for. The simulation comes along, so that anybody can try it.
import { nameOf, readDrawing } from '../traffic/drawing.js'
import { number } from '../traffic/goals.js'
import { code, readme } from './readme.js'

const FOLDER = 'simulator'
const small = name => `${name[0].toLowerCase()}${name.slice(1)}`
const table = (heads, rows) => `| ${heads.join(' | ')} |\n|${' --- |'.repeat(heads.length)}\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`

/** A value as somebody would write it in JavaScript. */
function lit(value) {
  if (typeof value === 'string') return `'${value.replace(/[\\']/g, '\\$&')}'`
  if (Array.isArray(value)) return `[${value.map(lit).join(', ')}]`
  if (value && typeof value === 'object') return `{ ${Object.entries(value).map(([k, v]) => `${k}: ${lit(v)}`).join(', ')} }`
  return String(value)
}
const lines = (list, indent = '  ') => `[\n${list.map(x => `${indent}  ${x},\n`).join('')}${indent}]`

// ---- The files ----
const FIELDS = {
  people: 'requests a second at rush hour',
  distance: 'milliseconds there and back, without any work',
  asks: '`share` is how many of all requests want this. They read or write the database that many times.',
  things: 'how many there are, and how many KB each one has. The higher `skew`, the more people want the same few.',
  outside: 'a service that belongs to somebody else: it can do so many requests a second, and each takes `ms`',
}
function evening({ scene, checks, rule }) {
  const goals = group => checks.filter(c => (group === 'rule') === (c.group === 'rule')).map(({ made: [name, ...values] }) => `${name}(${values.map(lit).join(', ')})`)
  const used = [...new Set(checks.map(c => c.made[0]))].sort()
  return `// The evening that this system is made for, and what it has to reach.
// Change a number, run \`node rush-hour.js\`, and see what gives way first.
import { ${used.join(', ')} } from './${FOLDER}/goals.js'

export const SCENE = {
${Object.entries(scene).map(([key, value]) => `${FIELDS[key] ? `  // ${FIELDS[key]}\n` : ''}  ${key}: ${Array.isArray(value) ? lines(value.map(lit)) : lit(value)},`).join('\n')}
}

export const GOALS = ${lines(goals('usual'), '')}

/** ${rule.name}. */
export const BAD_DAY = ${lines(goals('rule'), '')}
`
}

const RUN = `// Sends an hour of traffic through system.json, and says how it went.
//
//   node rush-hour.js                    the evening, and what it has to reach
//   node rush-hour.js --break server     one of the servers breaks at 19:35
//   node rush-hour.js --without cache    the same evening without one of the parts
//   node rush-hour.js --people 9000      more people, or fewer
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { BAD_DAY, GOALS, SCENE } from './evening.js'
import { nameOf, ofKind, readDrawing, remove, writeDrawing } from './${FOLDER}/drawing.js'
import { clock, jamOf, number, player } from './${FOLDER}/goals.js'
import { PARTS, priceOf } from './${FOLDER}/parts.js'
import { BREAKS_AT } from './${FOLDER}/simulate.js'

const { values: { break: broken, without, people } } = parseArgs({ options: { break: { type: 'string' }, without: { type: 'string' }, people: { type: 'string' } } })
const stop = why => { console.error(why); process.exit(1) }

let system = readDrawing(readFileSync(new URL('./system.json', import.meta.url), 'utf8'))
if (!system) stop('There’s no drawing in system.json that I can read.')
for (const kind of [broken, without]) if (kind !== undefined && (kind === 'people' || !ofKind(system, kind).length)) stop(\`There’s no part called \${kind}. These are there: \${[...new Set(system.parts.map(p => p.kind))].filter(k => k !== 'people').join(', ')}\`)
if (people !== undefined && !(Number(people) >= 1 && Number(people) <= 100_000)) stop('--people needs a number from 1 to 100000.')
if (broken && PARTS[broken].solid) stop(\`A \${PARTS[broken].name} never breaks in here. You rent it as a service, and somebody else looks after it.\`)
if (without) system = remove(system, ofKind(system, without).at(-1).id)

const t = player(writeDrawing(system), people ? { ...SCENE, people: Number(people) } : SCENE)
const hour = t.rush({ broken })
const cells = (...all) => all.map((c, i) => (i < all.length - 1 ? String(c).padStart([5, 11, 9, 11][i]) : c)).join('  ')

console.log(\`$\${number(priceOf(system))} a month\\n\`)
console.log(cells('time', 'a second', 'worked', '95 of 100', 'busiest part'))
for (let m = 0; m < 60; m += 5) {
  const minute = hour.minutes[m]
  const [id, { busy }] = Object.entries(minute.parts).filter(([id]) => id !== 'people').sort((a, b) => b[1].busy - a[1].busy)[0] ?? ['', { busy: 0 }]
  console.log(cells(clock(m), number(minute.people), \`\${Math.floor(minute.works * 100)}%\`, minute.works ? \`\${number(minute.p95)} ms\` : 'none', \`\${nameOf(system, id, SCENE)}, \${Math.round(busy * 100)}%\`))
}
console.log(\`\\n\${hour.broken ? \`\${nameOf(system, hour.broken, SCENE)} broke at \${clock(BREAKS_AT)}. \` : ''}\${jamOf(hour, t) || 'Nothing jams.'}\`)

if (!broken) for (const [title, goals] of [['What it has to reach', GOALS], ['On a bad day', BAD_DAY]]) {
  console.log(\`\\n\${title}\`)
  for (const goal of goals) {
    try { console.log(\`  yes  \${goal.name}: \${goal.run(t)}\`) } catch (e) { console.log(\`  no   \${goal.name}: \${e.message}\`) }
  }
}
`
const TEST = `import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BAD_DAY, GOALS, SCENE } from './evening.js'
import { player } from './${FOLDER}/goals.js'

const play = () => player(readFileSync(new URL('./system.json', import.meta.url), 'utf8'), SCENE)
const system = play()

// A goal that isn’t reached throws an error, which says why.
for (const goal of [...GOALS, ...BAD_DAY]) test(goal.name, () => { goal.run(system) })

test('the same system always has the same evening', () => {
  assert.deepEqual(play().rush().total, system.rush().total)
})
`
/** One part on each line, so that a change is easy to see in Git. */
const tidied = ({ parts, tracks }) => `{\n  "parts": [\n${parts.map(p => `    ${JSON.stringify(p)}`).join(',\n')}\n  ],\n  "tracks": [\n${tracks.map(p => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]\n}\n`

// ---- The document ----
const SHAPES = { people: ['([', '])'], database: ['[(', ')]'], copy: ['[(', ')]'], queue: ['[[', ']]'], outside: ['{{', '}}'] }
function picture(drawing, scene) {
  const id = x => x.replace('-', '')
  return ['flowchart LR',
    ...drawing.parts.map(p => { const [open, close] = SHAPES[p.kind] ?? ['[', ']']; return `  ${id(p.id)}${open}"${nameOf(drawing, p.id, scene)}"${close}` }),
    ...drawing.tracks.map(([a, b]) => `  ${id(a)} --> ${id(b)}`),
    ...drawing.parts.filter(p => p.of).map(p => `  ${id(p.of)} -.-> ${id(p.id)}`),
  ].join('\n')
}

const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
const needs = ({ reads, writes, later }) => [reads && `reads ${times(reads)}`, writes && `writes ${times(writes)}`, later && 'something that can wait'].filter(Boolean).join(', ') || 'only a server'
const size = ({ count, kb }) => { const mb = (count * kb) / 1000; return mb >= 1000 ? `${number(mb / 1000 * 10) / 10} GB` : `${number(mb)} MB` }

const results = goals => table(['Goal', 'Reached?', 'What came out'], goals.map(g => [g.name, g.ok ? 'yes' : '**not yet**', g.ok ? /^\d+$/.test(g.chip) ? `${number(Number(g.chip))} of 1,000` : g.chip : g.message]))
/** “Server 1 to 5” for five of the same. */
const together = names => (names.length > 2 ? `${names[0]} to ${names.at(-1).match(/\d+$/)[0]}` : names.join(', '))

function document({ drawing, facts, build: { scene, rule } }) {
  const usual = facts.goals.filter(g => g.group !== 'rule')
  const bad = facts.goals.filter(g => g.group === 'rule')
  return [
    '## What it has to do',
    `In the evening, ${number(scene.people)} requests a second arrive.${scene.things ? ` The database holds ${number(scene.things.count)} entries of ${scene.things.kb} KB each, which is ${size(scene.things)} altogether.` : ''}`,
    table(['Request', 'Of 100', 'What it needs'], scene.asks.map(a => [a.name, Math.round(a.share * 100), needs(a)])),
    results(usual),
    `And then there’s the bad day: ${small(rule.name)}.`,
    results(bad),
    '## How it fits together', code(picture(drawing, scene), 'mermaid'),
    table(['Part', 'Settings', 'Requests a second it can do', 'How busy at the peak', 'A month'], [
      ...facts.parts.map(p => [together(p.names), [p.of && `copies ${small(p.of)}`, ...p.settings.map(([name, value]) => `${name}: ${small(value)}`)].filter(Boolean).join('<br>') || '–', number(p.can), `${Math.round(p.busy * 100)}%`, `${p.names.length > 1 ? `${p.names.length} × ` : ''}$${number(p.price)}`]),
      ['**Together**', '', '', '', `**$${number(facts.price)}**`],
    ]),
    ...(facts.without.length ? [
      '## What each part is good for',
      'The same evening again, but one part is missing.',
      table(['Without', 'It saves', 'What happens then'], facts.without.map(w => [w.of > 1 ? `one of the ${w.of} ${/^Copy /.test(w.name) ? 'copies' : `${small(w.name)}s`}` : `the ${w.name === 'CDN' ? w.name : small(w.name)}`, `$${number(w.saves)}`, w.missed ? `${/^(?:That evening|Survives)/.test(w.missed.name) ? `**${w.missed.name.replace(/^That evening, /, 'On the bad day, ')}?** No. ` : ''}${w.missed.message}` : 'Nobody notices. It may be one too many.'])),
    ] : []),
    '## How good are these numbers?',
    'They come from a simulation. Each part has a number of places. A request takes one of them for a random time around the part’s average, or waits in line until one is free. Everything else follows from that. The speeds and the prices are rounded, but of the size that you find with real machines. Before anybody builds this, they should measure their own.',
  ]
}

/** @param facts from src/traffic/study.js  @param simulator the files of the simulation: `{ name: text }` */
export function trafficProject({ files, build, project, stage, site, facts, simulator }) {
  const drawing = readDrawing(files['system.json'])
  const breakable = ['server', 'cache', 'database', 'copy', 'worker', 'outside'].find(k => drawing.parts.some(p => p.kind === k))
  const spare = drawing.parts.at(-1)?.kind
  return {
    'README.md': readme({
      project, stage, site, first: document({ drawing, facts, build }),
      run: [
        'You need Node.js 22.9 or later, and nothing else.',
        code(['node rush-hour.js', breakable && `node rush-hour.js --break ${breakable}`, spare !== 'people' && `node rush-hour.js --without ${spare}`, `node rush-hour.js --people ${build.scene.people * 2}`].filter(Boolean).join('\n')),
        'The system is in `system.json`, and the evening in `evening.js`. Change them, and play the hour again.',
      ],
      test: 'npm test',
    }),
    '.gitignore': 'node_modules/\n',
    'package.json': `${JSON.stringify({ name: project.repo, version: '1.0.0', private: true, description: project.about, type: 'module', engines: { node: '>=22.9' }, scripts: { start: 'node rush-hour.js', test: 'node --test' } }, null, 2)}\n`,
    'system.json': tidied(drawing),
    'evening.js': evening(build),
    'rush-hour.js': RUN,
    'evening.test.js': TEST,
    ...Object.fromEntries(Object.entries(simulator).map(([name, text]) => [`${FOLDER}/${name}`, text])),
  }
}
