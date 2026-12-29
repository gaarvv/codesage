// The courses, ready to use: every stop, build and test knows its line and module.
import { OUTLINE } from './outline.js'

/** Which engine and code colours a line uses. For `design`, the learner's language decides: see language.js. */
export const kindOf = line => (line === 'postgres' ? 'sql' : line)

export const LINES = OUTLINE.map(line => {
  const kind = kindOf(line.id)
  const modules = line.modules.map((m, i) => {
    const id = m.id ?? `${line.id}-m${i + 1}`
    const own = { line: line.id, kind, module: id }
    return {
      id, number: i + 1, was: m.was ?? i + 1, line: line.id, name: m.name, about: m.about, project: m.project ?? line.project, own: Boolean(m.project), // `own`: this project belongs to the module alone
      levels: m.stops.map(([stop, name, title, xp, last]) => ({ id: stop, name, title, xp, boss: last === 'last', ...(last === 'incident' && { incident: true }), ...own })),
      build: { id: m.buildId ?? `${id}-build`, name: m.build[0], about: m.build[1], ...own, kind: m.build[2] ?? kind },
      test: { id: `${id}-test`, name: `Module ${i + 1} test`, ...own },
    }
  })
  return { ...line, kind, modules, levels: modules.flatMap(m => m.levels) }
})

export const lineOf = id => LINES.find(l => l.id === id)
export const ALL_MODULES = LINES.flatMap(l => l.modules)
export const ALL_LEVELS = LINES.flatMap(l => l.levels)
export const moduleById = id => ALL_MODULES.find(m => m.id === id)

const byId = new Map(ALL_LEVELS.map(l => [l.id, l]))
export const levelById = id => byId.get(id)

/** The first two modules of a line suit everyone, so the daily stop comes from there. Design needs a language first. */
export const DAILY_POOL = LINES.filter(l => !l.languages).flatMap(l => l.modules.slice(0, 2).flatMap(m => m.levels))

export const toStop = level => ({ type: 'stop', name: level.name, title: level.title, line: level.line, to: `/play/${level.id}`, id: level.id, ...(level.incident && { incident: true }) })
export const toBuild = m => ({ type: 'build', name: m.build.name, title: m.build.about, line: m.line, to: `/build/${m.id}`, id: m.build.id })
export const toTest = m => ({ type: 'test', name: m.test.name, title: m.name, line: m.line, to: `/test/${m.id}`, id: m.test.id })

/** Everything in a module, in order: its stops, then the build, then the test. */
export const stepsOf = m => [...m.levels.map(toStop), toBuild(m), toTest(m)]
/** What comes straight after a stop, build or test on its line. */
export function after({ id, line }) {
  const steps = lineOf(line).modules.flatMap(stepsOf)
  return steps[steps.findIndex(s => s.id === id) + 1] ?? null
}
