// The learner's error book: every error that belongs to an incident, and whether it's been earned.
import { LINES } from '../content/lines.js'

/** The courses with incidents. */
export const FAULTY = LINES.filter(l => l.levels.some(v => v.incident))
export const incidentsOf = line => line.levels.filter(v => v.incident)
export const solvedIn = (line, progress) => incidentsOf(line).filter(v => progress.done[v.id]).length

/** One chapter for each incident: its stop, its module and its errors. `course` holds the content. */
export const chapters = (line, course, progress) => line.modules.flatMap(m => m.levels.filter(v => v.incident).map(stop => ({ stop, module: m, solved: Boolean(progress.done[stop.id]), errors: course.get(stop.id).errors })))

const plain = text => text.toLowerCase().replace(/[`“”"‘’']/g, '').replace(/\s+/g, ' ').trim()

/**
 * Finds errors by a few letters, or by a whole message that somebody copied out of a log: such a text
 * contains the name of the error, and not the other way round.
 */
export function findErrors(all, asked) {
  const query = plain(asked)
  if (query.length < 2) return []
  const words = query.split(' ')
  return all.flatMap(c => c.errors.map(e => ({ ...e, stop: c.stop, module: c.module, solved: c.solved }))).filter(e => {
    const name = plain(e.name)
    const text = plain(`${e.name} ${e.says} ${e.means} ${e.fix}`)
    return query.includes(name) || name.split(' ').some(w => /[a-z](exception|error)$/.test(w) && query.includes(w)) || words.every(w => text.includes(w))
  })
}
