// What the engines that run Node.js files share: the learner's files, and how
// an error is told in plain words.
import { compared, mustEqual } from '../compare.js'
import { inspect } from './inspect.js'
import { notAMethod } from '../objects.js'
import { NodeProblem, placeOf, placesOf, readable } from './program.js'

export const wait = ms => new Promise(r => setTimeout(r, ms))

export function withLimit(work, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Took longer than ${ms / 1000} seconds. Is something never resolving?`)), ms)
    work().then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** The helpers each test receives. Failures explain themselves in plain words. */
export const assert = {
  equal(actual, expected, what = 'value') {
    mustEqual(actual, expected, what, show)
  },
  ok(value, message) { if (!value) throw new Error(message) },
  /** For a comparison of the check's own kind. */
  compared,
  isFunction(value, name) {
    if (typeof value !== 'function') throw new Error(`Export a function called ${name}: module.exports = { ${name} }`)
  },
}
const show = v => (typeof v === 'string' ? v : v !== null && typeof v === 'object' && !(v instanceof Error) ? JSON.stringify(v, null, 1).replace(/\n\s*/g, ' ') : inspect(v))

// ---- Files and errors ----
const LESSON_FILE = 'app.js'
/** `mine` is what the learner wrote. `all` has the files that came with it too. */
export const projectOf = (level, code, files) => {
  const mine = files ?? { [level?.file ?? LESSON_FILE]: code }
  return { mine, main: level?.file ?? LESSON_FILE, alone: !files, all: { ...(level?.page && { [`${level.services ? `${level.services[0]}/` : ''}public/index.html`]: level.page }), ...Object.fromEntries((level?.given ?? []).map(f => [f.name, f.code])), ...mine } }
}

/** Where the learner's code waits, if this error was made with its timer, for the middle of a sentence. A small function that only makes the timer isn't meant. */
export function placeIn(e, { mine, alone }) {
  const all = placesOf(e, mine)
  const at = all.find(p => p.name !== all[0].name || p.line !== all[0].line) ?? all[0]
  return at && `${alone ? '' : `${at.name}, `}line ${at.line}`
}

export function explain(e, { mine, all, alone, ours = [] }) {
  const at = e instanceof NodeProblem ? (e.cause?.line ? { name: e.file, line: e.cause.line } : placeOf(e, all)) : placeOf(e, all)
  const own = at && at.name in mine
  const where = !at ? '' : !own ? `In ${at.name}, ${ours.includes(at.name) ? 'a file of ours' : 'which you were given'}: ` : alone ? `Line ${at.line}: ` : `${at.name}, line ${at.line}: `
  const what = said(e)
  return { message: `${where}${what}`, hint: null, spot: spotOf(e, mine) ?? undefined, ...(own && { line: at.line, file: at.name }) }
}
const said = e => (e instanceof NodeProblem ? e.message : `${e?.name ?? 'Error'}: ${readable(e?.message ?? e)}`)
/** The learner's own line that an error leads to: { file, line, note }, or null. Like the one for Java in sources.js. */
export function spotOf(e, mine) {
  const causes = []
  for (let x = e; x instanceof Error && !causes.includes(x); x = x.cause) causes.unshift(x)
  for (const x of causes) {
    const at = x instanceof NodeProblem && x.cause?.line ? { name: x.file, line: x.cause.line } : placeOf(x, mine)
    if (at && at.name in mine) return { file: at.name, line: at.line, note: said(x) }
  }
  return null
}
/** Messages of the checks stand on their own. Errors out of the learner's code also say where. */
export function complaint(e, project) {
  if (!e || e instanceof NodeProblem || placeOf(e, project.all)) return explain(e, project).message
  const name = notAMethod(e)
  return name ? `${name} is a value, but it should be a method: ${name}() { … }` : e.message ?? String(e)
}
