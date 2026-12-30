// A MongoDB in the browser. The stops talk to it like the MongoDB shell does, and
// the builds like the `mongodb` package of Node.js. `npm run check:mongo` compares
// all of it with the real thing.
import { seedCollections } from '../content/railway.js'
import { checkRules, compareDocs, forget, withSides } from './compare.js'
import { driver } from './mongo/driver.js'
import { Collection, Cursor, GLOBALS, shell } from './mongo/shell.js'
import { createStore } from './mongo/store.js'
import { ObjectId, shown } from './mongo/values.js'
import { startProgram, syntaxError } from './node/program.js'
import { assert, complaint, explain as explainFile, projectOf, spotOf as fileSpot, wait, withLimit } from './node/project.js'
import { halfway, look } from './sources.js'

/** The collections of a level: those of the railway, and its own. */
export const dataOf = (level, change) => {
  const made = d => (typeof d === 'function' ? d() : d)
  const all = { ...(!level?.onlyOwnData && seedCollections()), ...made(level?.data), ...made(change) }
  return Object.fromEntries(Object.entries(all).filter(([, docs]) => docs !== null))
}

/** The name that the learner's code has in a stack, so that the line of an error can be found. */
const MINE = '/app/shell.js'
const DEEP = 50 // Between the learner's line and the place that complains there are many calls of ours.
/** The line of the learner's code that an error leads to. The browser doesn't say where code can't be read, so we look for that. */
function spotOf(e, code) {
  const line = e instanceof SyntaxError ? syntaxError('code', code)?.cause?.line : Number(/\/app\/shell\.js:(\d+)/.exec(e?.stack ?? '')?.[1]) - 1
  return line > 0 ? { file: null, line, note: explain(e).message } : undefined
}

/** `mine` is for the code of the learner, and not for ours. */
function evaluate(db, code, mine = false) {
  const names = { db, ...GLOBALS }
  const limit = Error.stackTraceLimit
  const before = Object.keys(names).map(n => [n, globalThis[n]])
  Object.assign(globalThis, names)
  if (mine) Error.stackTraceLimit = DEEP
  try {
    // Indirect eval returns the value of the last line, as the MongoDB shell does.
    const value = (0, eval)(`'use strict';\n${code}${mine ? `\n//# sourceURL=${MINE}` : ''}`)
    return value instanceof Cursor ? value.toArray() : value instanceof Collection ? value.find().toArray() : value
  } finally {
    Error.stackTraceLimit = limit
    for (const [n, v] of before) if (v === undefined) delete globalThis[n]; else globalThis[n] = v
  }
}

const explain = e => ({ message: `${/^(Error|MongoServerError)$/.test(e.name) ? '' : `${e.name}: `}${e.message}`, hint: e.hint ?? null })
/** A new run starts from the same data and the same ids. */
const start = (level, change) => { ObjectId.restart(); return createStore(dataOf(level, change)) }

export const warm = async () => true

export async function run({ code, level }) {
  try {
    const db = shell(start(level))
    if (level?.setup) evaluate(db, level.setup)
    return { docs: shown(evaluate(db, code, true)) }
  } catch (e) {
    return { error: { ...explain(e), spot: spotOf(e, code) } }
  }
}

/** Checks a stop, a test task or a build. `beat` tells the page that we're still busy. */
export async function grade({ level, code, files, beat = () => {} }) {
  if (files || level.file) return judgeFiles(level, projectOf(level, code, files), beat)
  return level.tests ? judge(level, code) : compare(level, code)
}

/** Runs the learner's code and the model solution on the same data, then compares. */
function compare(level, code) {
  let mine, expected
  // Some tasks run again on other data, so that a lucky answer doesn't pass.
  for (const change of [null, ...(level.also ?? [])]) {
    const attempt = (source, own) => {
      const db = shell(start(level, change))
      if (level.setup) evaluate(db, level.setup)
      const value = evaluate(db, source, own)
      return shown(level.verify ? evaluate(db, level.verify) : value)
    }
    let got
    const wanted = attempt(level.solution)
    try { got = attempt(code, true) } catch (e) { return { ok: false, error: { ...explain(e), spot: spotOf(e, code) }, expected: wanted } }
    if (!change) { mine = got; expected = wanted }
    const result = compareDocs(got, wanted, level.ordered)
    if (!result.ok) return change
      ? { ok: false, message: `That’s right for this data, but not when the data changes. ${result.message}`, docs: got, expected: wanted }
      : { ok: false, message: result.message, docs: mine, expected }
  }
  const rule = checkRules(code, level.rules)
  return { ok: rule.ok, message: rule.message ?? null, docs: mine, expected }
}

/** What a check of a stop gets to work with. `run` takes code for the shell, and `check:mongo` gives one that runs it in the real shell. */
export const shellHelpers = ({ code, returned, run: ask }) => ({
  assert, code, returned, run: ask,
  /** MongoDB has to refuse this. Gives back its error. */
  async refuses(source, message) { try { await ask(source) } catch (e) { if (/is not (a function|defined)|Unexpected/.test(e.message)) throw e; return e } throw new Error(message) },
  async accepts(source, message) { try { return await ask(source) } catch (e) { throw new Error(`${message} MongoDB said: ${explain(e).message}${e.hint ? ` (${e.hint})` : ''}`) } },
  /** Runs the learner's code once more. */
  again: () => ask(code),
})

/** For tasks where looking at one result isn't enough. */
async function judge(level, code) {
  const open = change => {
    const db = shell(start(level, change))
    if (level.setup) evaluate(db, level.setup)
    return { db, returned: shown(evaluate(db, code, true)) }
  }
  let docs
  try { docs = open().returned } catch (e) { return { ok: false, error: { ...explain(e), spot: spotOf(e, code) } } }
  const tests = []
  for (const test of level.tests.filter(c => !c.look)) {
    forget()
    try {
      const { db, returned } = open(test.data)
      await test.run(shellHelpers({ code, returned, run: source => shown(evaluate(db, source, source === code)) }))
      tests.push(withSides({ name: test.name, ok: true }))
    } catch (e) { tests.push(withSides({ name: test.name, ok: false, message: `${e.message}${e.hint ? ` (${e.hint})` : ''}`, spot: spotOf(e, code) })) }
  }
  tests.push(...look(level.tests, [{ name: 'code', code }]))
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(code, level.rules)
  return { ok: failed.length === 0 && rule.ok, message: failed.length ? `${failed.length} of ${tests.length} test cases failed.` : rule.message ?? null, tests, docs }
}

// ---- Files for Node.js: the builds ----
const ENV = { NODE_ENV: 'development', MONGODB_URL: 'mongodb://localhost:27017/app' }

/** What a check gets to work with. */
export function helpers({ program, db, store }) {
  const t = {
    assert, wait, db, load: program.load, logs: program.logs,
    /** Calls a function of a file, as in t.call('trips.js lateTrips', 10). It gets the database first. */
    async call(name, ...args) {
      const [file, called] = name.split(' ')
      const work = program.load(file)?.[called]
      if (typeof work !== 'function') throw new Error(`${file} should export a function called ${called}: module.exports = { ${called} }`)
      const answer = await work(db, ...args)
      if (answer && typeof answer.toArray === 'function') throw new Error(`${called} returns a cursor, not the documents. Finish with .toArray()`)
      if (answer?.collectionName) throw new Error(`${called} returns a collection, not documents.`)
      return shown(answer)
    },
    /** Everything in a collection, without asking the learner's code. */
    all: async (name, filter = {}) => shown(await db.collection(name).find(filter).toArray()),
    one: async (name, filter) => shown(await db.collection(name).findOne(filter)),
    insert: (name, ...docs) => db.collection(name).insertMany(docs),
    clear: name => db.collection(name).deleteMany({}),
    /** What was asked of the database while this ran. */
    asked: store && (async work => { const from = store.log.length; await work(); return store.log.slice(from).filter(l => l.op !== '$lookup') }),
  }
  return t
}

async function judgeFiles(level, project, beat) {
  for (const [name, text] of Object.entries(project.mine)) {
    const wrong = name.endsWith('.js') && syntaxError(name, text)
    if (wrong) return { ok: false, error: explainFile(Object.assign(wrong, { file: name }), project), logs: [] }
  }
  const open = test => {
    const store = start(level, test?.data)
    const db = driver(store)
    return { store, db, program: startProgram(project.all, { env: ENV, modules: { mongodb: () => ({ ObjectId, MongoClient: class { constructor() { throw new Error('You don’t have to connect here: every function gets the database as `db`.') } } }) } }) }
  }
  const first = open().program
  try { for (const name of Object.keys(project.mine)) if (/\.js$/.test(name)) first.load(name) } catch (e) { return { ok: false, error: explainFile(e, project), logs: first.logs } } finally { first.stop() }

  const checks = level.checks ?? level.tests
  const tests = []
  let said = null
  for (const test of checks.filter(c => !c.look)) {
    const { name, group } = test
    beat(halfway(checks, tests, test))
    const opened = open(test)
    forget()
    try {
      await withLimit(async () => test.run(helpers(opened)), 4000)
      tests.push(withSides({ name, group, ok: true }))
      said ??= { ok: true, logs: opened.program.logs }
    } catch (e) {
      tests.push(withSides({ name, group, ok: false, message: `${complaint(e, project)}${e?.hint ? ` (${e.hint})` : ''}`, spot: fileSpot(e, project.mine) ?? undefined }))
      if (said?.ok !== false) said = { ok: false, logs: opened.program.logs }
    } finally { opened.program.stop() }
  }
  tests.push(...look(checks, Object.entries(project.mine).map(([name, text]) => ({ name, code: text }))))
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(Object.values(project.mine).join('\n'), level.rules)
  return { ok: failed.length === 0 && rule.ok, message: failed.length ? `${failed.length} of ${tests.length} test cases failed.` : rule.message ?? null, tests, logs: said?.logs.length ? said.logs : first.logs }
}
