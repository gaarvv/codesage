// How builds, tests and whole courses are scored, and what to do next.
import { LINES, toBuild, toStop, toTest } from '../content/lines.js'

export const PASS = 70
export const QUESTIONS = 5
export const TASKS = 2
const QUESTION_POINTS = 8
const TASK_POINTS = 30

/** What a build is judged on, and what each part is worth. If there are more than 100 points, each of them counts for less. */
export const GROUPS = {
  works: { name: 'It works', points: 60 },
  careful: { name: 'It handles bad input', points: 25 },
  rule: { name: 'It survives a new rule', points: 25 },
  tidy: { name: 'It’s well organised', points: 15 },
}

const share = tests => (tests.length ? tests.filter(t => t.ok).length / tests.length : 0)

/** Points for a build's checks. If a build has no checks of one kind, the others count for more. */
export function scoreBuild(tests) {
  const groups = Object.entries(GROUPS).map(([id, g]) => ({ id, ...g, tests: tests.filter(t => (t.group ?? 'works') === id) })).filter(g => g.tests.length)
  const most = groups.reduce((n, g) => n + g.points, 0)
  const parts = groups.map(g => ({ ...g, of: Math.round((g.points / most) * 100), got: Math.round((g.points / most) * 100 * share(g.tests)) }))
  const passed = groups.length > 0 && share(groups[0].tests) === 1
  return { parts, passed, score: Math.min(100, Math.round(groups.reduce((n, g) => n + (g.points / most) * 100 * share(g.tests), 0))) }
}

/** How many of the 100 points a kind of check is worth in this build. */
export const worth = (build, id) => scoreBuild(build.checks).parts.find(p => p.id === id).of

/** `right` is how many questions were right. `tasks` has a number from 0 to 1 for each coding task. */
export const scoreTest = (right, tasks) => Math.round(right * QUESTION_POINTS + tasks.reduce((n, t) => n + t * TASK_POINTS, 0))
/** How much of a task was solved, from its result. */
export const solved = result => (!result || result.error || result.failure ? 0 : result.ok ? 1 : result.tests ? Math.min(share(result.tests), 0.9) : 0)

/** Draws what this learner hasn't seen yet, and starts again once they've seen it all. */
export function draw(pool, count, seen, shuffle) {
  const fresh = shuffle(pool.filter(x => !seen.includes(x.id)))
  const again = shuffle(pool.filter(x => seen.includes(x.id)))
  return [...fresh, ...again].slice(0, count)
}

// ---- Modules and courses ----
export const testPassed = (m, s) => (s.tests[m.test.id]?.best ?? 0) >= PASS
export const buildPassed = (m, s) => Boolean(s.builds[m.build.id])
const lessonsDone = (m, s) => m.levels.filter(l => s.done[l.id]).length

export function moduleState(line, m, s) {
  const before = line.modules[m.number - 2]
  const done = lessonsDone(m, s)
  return {
    done, build: s.builds[m.build.id]?.best ?? null, test: s.tests[m.test.id]?.best ?? null,
    passed: testPassed(m, s),
    finished: done === m.levels.length && testPassed(m, s) && buildPassed(m, s),
    // A module opens when the one before it is passed. Whoever has already played in it keeps it open.
    open: !before || testPassed(before, s) || done > 0 || testPassed(m, s) || buildPassed(m, s),
  }
}

/** Half tests, half builds, over every module. What isn't done yet counts as 0. */
export const courseScore = (line, s) => Math.round(line.modules.reduce((n, m) => n + (s.tests[m.test.id]?.best ?? 0) + (s.builds[m.build.id]?.best ?? 0), 0) / (line.modules.length * 2))
const passed = (m, s) => testPassed(m, s) && buildPassed(m, s)
/** A line can't be finished while parts of it are still to come. */
export const courseFinished = (line, s) => !line.soon && line.modules.every(m => passed(m, s))
/** The modules of a part that exist already. `size` is how many it will have, and parts stand one after another. */
export function partModules(line, part) {
  const from = line.parts.slice(0, line.parts.indexOf(part)).reduce((n, p) => n + p.size, 0)
  return line.modules.slice(from, from + part.size)
}
export function partFinished(line, part, s) {
  const modules = partModules(line, part)
  return modules.length === part.size && modules.every(m => passed(m, s))
}

/** The next thing to do on a line: lessons, then the build, then the test. */
export function nextStep(line, s) {
  for (const m of line.modules) {
    if (testPassed(m, s)) continue
    const level = m.levels.find(l => !s.done[l.id])
    return level ? toStop(level) : buildPassed(m, s) ? toTest(m) : toBuild(m)
  }
  const skipped = line.modules.find(m => !buildPassed(m, s))
  return skipped ? toBuild(skipped) : null
}

/** What to offer first: carry on with the line that is under way. */
export function suggest(s) {
  const started = LINES.find(l => (l.levels.some(v => s.done[v.id]) || l.modules.some(m => testPassed(m, s) || buildPassed(m, s))) && nextStep(l, s))
  const line = started ?? LINES.find(l => nextStep(l, s))
  return line ? nextStep(line, s) : null
}
