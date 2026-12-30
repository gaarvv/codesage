// What the test cases of every lesson give to the code, and what must come out. Written down by
// running the solutions (npm run cases), so it’s always what the real tests do.
const FILES = {
  sql: () => import('./cases/sql.json'),
  postgres: () => import('./cases/postgres.json'),
  mongo: () => import('./cases/mongo.json'),
  node: () => import('./cases/node.json'),
  spring: () => import('./cases/spring.json'),
  'design-java': () => import('./cases/design-java.json'),
  'design-js': () => import('./cases/design-js.json'),
}
const loading = {}

/** A promise of the test cases of one lesson, or of nothing if they can’t be shown. The same promise every time, so React can wait for it. */
export function loadCases(level) {
  const file = level.line === 'design' ? `design-${level.language ?? 'java'}` : level.line
  const all = (loading[file] ??= FILES[file]().then(m => m.default, () => { delete loading[file]; return {} }))
  return (loading[`${file} ${level.id}`] ??= all.then(found => found[level.id] ?? null))
}

/**
 * The steps of a test case as rows: what goes in, and what comes out. Calls that give
 * nothing back share a row with the next one that does.
 */
export function rowsOf({ steps = [], also = [] }) {
  const rows = []
  let ins = []
  for (const step of steps) {
    ins.push(step)
    if (step.skipped || (step.out === undefined && !step.rows)) continue
    rows.push({ ins, out: step })
    ins = []
  }
  if (ins.length) rows.push({ ins, out: {} })
  return [...rows, ...also.map(([what, value]) => ({ what, out: { out: value } }))]
}

/** How many of the test cases are open at the beginning, so that a long list doesn’t bury the rest of the lesson. The others show their names. */
export function openAtFirst(cases, most = 12) {
  let sum = 0
  const n = cases.findIndex(c => (sum += Math.min(rowsOf(c).length, 5)) > most)
  return n < 0 ? cases.length : Math.max(n, 1)
}

/** The rows to begin with, if there are too many: the first ones and the last ones. */
export const atFirst = (rows, most = 6) => (rows.length > most ? [rows.slice(0, 2), rows.slice(-2)] : [rows, []])
