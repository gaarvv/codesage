// The test cases of a whole course, as the page gets them.
import { LANGUAGES, speakIn } from '../../src/content/language.js'
import { LINES } from '../../src/content/lines.js'
import { loadCourse } from '../../src/content/load.js'
import { casesOf } from './record.js'

/** One file for each course. System design has one for each language. */
export const FILES = LINES.flatMap(line => (line.languages ? LANGUAGES.map(l => `${line.id}-${l.id}`) : [line.id]))
const CODELESS = ['traffic', 'interview'] // A drawing or a conversation has goals instead.

async function allCases(file) {
  const [id, language] = file.split('-')
  const line = LINES.find(l => l.id === id)
  const course = language ? speakIn(await loadCourse(id), language) : await loadCourse(id)
  const found = {}
  for (const { id: stop } of line.modules.flatMap(m => m.levels)) {
    const level = course.get(stop)
    if (CODELESS.includes(level.kind)) continue
    found[stop] = await casesOf(level, await import(`../../src/engine/${level.kind}Engine.js`))
  }
  return found
}
/** One line for each lesson, so that a change is easy to see. */
export const textOf = async file => `{\n${Object.entries(await allCases(file)).map(([id, cases]) => `${JSON.stringify(id)}: ${JSON.stringify(cases)}`).join(',\n')}\n}\n`
