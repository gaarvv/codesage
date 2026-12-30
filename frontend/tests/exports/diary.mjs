// The diary of somebody who finished everything, and answered every task of every module test.
import { grade } from '../../src/engine/springEngine.js'
import { completed } from '../../src/game/store.js'

export async function diaryOf(line, course, modules = line.modules) {
  const on = '2026-03-01'
  const tests = modules.map(m => course.get(m.test.id))
  const answers = []
  const go = async task => (await grade({ level: task, code: task.solution })).tests
  for (const task of tests.flatMap(t => t.tasks)) answers.push({ task, code: task.solution, tests: await go(task), again: await go(task) })
  const progress = completed({
    done: Object.fromEntries(modules.flatMap(m => m.levels).map(l => [l.id, { stars: 3, on }])),
    builds: Object.fromEntries(modules.map(m => [m.build.id, { best: 100, on }])),
    tests: Object.fromEntries(tests.map(t => [t.id, { best: 100, tries: 1, on, seen: t.questions.map(q => q.id) }])),
  })
  return { answers, progress, projects: { [modules[0].id]: 'ada/lantern-search' } }
}
