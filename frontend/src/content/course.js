// Puts a course's outline and its content together. Used by the engines'
// workers and the tests, which need everything at once.
import { lineOf } from './lines.js'

/** Content and outline as one. In system design, some lessons are about SQL or a drawing, and say so themselves. */
const own = (content, item) => ({ ...content, ...item, kind: content.kind ?? item.kind })

/**
 * `content` is { originals, modules }: the first stops, and one object for
 * every module with its lessons, build and test.
 */
export function joinCourse(id, { originals, modules }) {
  const line = lineOf(id)
  const items = new Map()
  const lessons = Object.assign({}, ...originals.map(l => ({ [l.id]: l })), ...modules.map(m => m.lessons))
  line.modules.forEach((m, i) => {
    const content = modules[i]
    for (const level of m.levels) if (lessons[level.id]) items.set(level.id, own(lessons[level.id], level))
    if (!content) return
    // `was`: the module's place when the project was still one for the whole course. Old files are saved under it.
    // A build starts from the files that the build before it ended with, unless each module has a project of its own.
    if (content.build) items.set(m.build.id, { ...own(content.build, m.build), number: m.was, before: content.build.before ?? ((!m.own && modules[i - 1]?.build?.solution) || {}) })
    if (content.test) {
      const tasks = content.test.tasks.map((t, n) => ({ kind: line.kind, line: id, module: m.id, ...t, id: `${m.id}-t${n + 1}` }))
      const questions = content.test.questions.map((q, n) => ({ ...q, id: `${m.id}-q${n + 1}` }))
      tasks.forEach(t => items.set(t.id, t))
      items.set(m.test.id, { ...m.test, tasks, questions })
    }
  })
  return items
}
