// The page side. Learner code runs in Web Workers, so an endless loop can be
// stopped without freezing the page.
const START = {
  sql: () => new Worker(new URL('./sql.worker.js', import.meta.url), { type: 'module' }),
  mongo: () => new Worker(new URL('./mongo.worker.js', import.meta.url), { type: 'module' }),
  node: () => new Worker(new URL('./node.worker.js', import.meta.url), { type: 'module' }),
  spring: () => new Worker(new URL('./spring.worker.js', import.meta.url), { type: 'module' }),
  traffic: () => new Worker(new URL('./traffic.worker.js', import.meta.url), { type: 'module' }),
  interview: () => new Worker(new URL('./interview.worker.js', import.meta.url), { type: 'module' }),
}
// How long an engine may be silent. It speaks up after every check, so a build with many checks has time.
const GRADE_LIMIT = { sql: 10000, mongo: 5000, node: 15000, spring: 8000, traffic: 20000, interview: 5000 }
const RUN_LIMIT = { sql: 10000, mongo: 5000, node: 6000, spring: 6000, traffic: 20000 }
const LOAD_LIMIT = 90000

const workers = {}
let nextId = 1

function connect(kind) {
  if (workers[kind]) return workers[kind]
  const worker = START[kind]()
  const waiting = new Map()
  const entry = (workers[kind] = { worker, waiting, warm: null })
  worker.onmessage = ({ data }) => {
    const job = waiting.get(data.id)
    if (!job) return
    if (data.beat) { job.halfway = data.beat; return watch(kind, job, true) } // Still busy, but getting somewhere.
    waiting.delete(data.id)
    clearTimeout(job.timer)
    watchFirst(kind)
    if ('failure' in data) job.reject(new Error(data.failure))
    else job.resolve(data.result)
  }
  worker.onerror = () => stop(kind, 'The engine stopped unexpectedly. Run your code again to restart it.')
  return entry
}

function stop(kind, reason) {
  const entry = workers[kind]
  if (!entry) return
  delete workers[kind]
  entry.worker.terminate()
  for (const job of entry.waiting.values()) { clearTimeout(job.timer); job.reject(new Error(reason)) }
}

/** Starts the clock of a job, unless it's running. `anew`: it said something, so it may be silent for the whole time again. */
function watch(kind, job, anew) {
  if (job.timer && !anew) return
  clearTimeout(job.timer)
  job.timer = setTimeout(() => {
    if (job.halfway) { workers[kind].waiting.delete(job.id); job.resolve(job.halfway) }
    stop(kind, job.reason)
  }, job.limit)
}
/** An engine does one thing at a time. So only the first in line is on the clock: the others can't help it that they wait. */
function watchFirst(kind) {
  const [first] = workers[kind]?.waiting.values() ?? []
  if (first) watch(kind, first)
}

function send(kind, message, limit, reason) {
  const entry = connect(kind)
  return new Promise((resolve, reject) => {
    const id = nextId++
    // `halfway` is what we'd have to show if nothing more came.
    entry.waiting.set(id, { id, resolve, reject, limit, reason, timer: null, halfway: null })
    entry.worker.postMessage({ ...message, id })
    watchFirst(kind)
  })
}

/** Start an engine early. Postgres is a 5 MB download the first time. */
export function warm(kind) {
  const entry = connect(kind)
  return (entry.warm ??= send(kind, { action: 'warm' }, LOAD_LIMIT, 'The engine took too long to load. Check your connection and try again.'))
}

/** Everything this one item needs. Most need nothing more than the engine. */
export async function prepare(kind, id, code) {
  await warm(kind)
  return send(kind, { action: 'ready', levelId: id, code }, LOAD_LIMIT, 'The engine took too long to load. Check your connection and try again.')
}

const TOO_LONG = 'Stopped: your code ran for too long. Look for a loop that never ends.'
const TOO_SLOW = 'This took too long on your device. Try again, or take out some parts.'
const late = kind => (kind === 'traffic' ? TOO_SLOW : TOO_LONG)

/** Checks a stop or a test task (`code`), or a build (`files`, which has many more checks). */
export async function grade(kind, id, work) {
  await prepare(kind, id)
  const build = typeof work !== 'string'
  return send(kind, { action: 'grade', levelId: id, [build ? 'files' : 'code']: work }, GRADE_LIMIT[kind], late(kind))
}

export async function run(kind, code) {
  await prepare(kind, undefined, code)
  return send(kind, { action: 'run', code }, RUN_LIMIT[kind], TOO_LONG)
}

/** One hour of traffic through a drawing, without marks. `broken` is a part that breaks on the way, and `example` says that it’s the one in the lesson. */
export async function tryOut(kind, id, code, { broken, example } = {}) {
  await prepare(kind, id)
  return send(kind, { action: 'run', levelId: id, code, broken, example }, RUN_LIMIT[kind], late(kind))
}

/** What a design document says about the drawing of a build: see src/traffic/study.js. */
export async function study(id, files) {
  await prepare('traffic', id)
  return send('traffic', { action: 'study', levelId: id, files }, RUN_LIMIT.traffic, TOO_SLOW)
}

// ---- The window beside the editor ----
/** Starts the app of a build, which then keeps running. Resolves to { ok } or { ok: false, error }. */
export async function openApp(kind, id, files) {
  await prepare(kind, id)
  return send(kind, { action: 'open', levelId: id, files }, RUN_LIMIT[kind], TOO_LONG)
}

/** Switches one of its services: { service, state: 'on' | 'slow' | 'off' }. Resolves to what they said because of it, or to { gone: true }. */
export const flipApp = (kind, { service, state }) => send(kind, { action: 'flip', service, state }, RUN_LIMIT[kind], TOO_LONG)
/** Sends one request to the open app: { method, url, headers, body }, or looks at a line that's open, or leaves it: { line } and { left }. Resolves to { status, headers, text, thrown, logs }, or to { gone: true }. With several services also { talk, states }. */
export const askApp = (kind, { method, url, headers, body, line, left }) => send(kind, { action: 'ask', method, url, headers, body, ...(line && { line }), ...(left && { left }) }, RUN_LIMIT[kind], TOO_LONG)
