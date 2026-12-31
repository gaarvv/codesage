// Starts a small Spring Boot stand-in with the learner's code and sends it requests.
import { JavaError } from './java/parser.js'
import { Thrown } from './java/values.js'
import { startApp } from './spring/app.js'
import { atOnce, meanwhile } from './spring/crowd.js'
import { javaObjects } from './spring/objects.js'
import { Later } from './spring/pool.js'
import { createDocker, DockerError } from './docker.js'
import { assert } from './node/project.js'
import { checkRules } from './compare.js'
import { javaTurns, Stuck } from './java/turns.js'
import { Problem, tools } from './objects.js'
import { createRedis } from './redis/server.js'
import { redisTools } from './redis/tools.js'
import { keepLines, listener } from './sse.js'
import { createSources, exceptThrown, extras, forSuite, inOrder, look, MISFIT, spotIn, spotOf } from './sources.js'
import { startServices } from './spring/services.js'
import { addresses, castOf, homeOf } from './world/make.js'
import { createWorld } from './world/world.js'
import { complaintIn, playIn, sceneOf } from './world/scene.js'

/** The learner's code comes first, so its line numbers are the ones in the editor. A file of theirs takes the place of a given one. */
function sourcesOf(level, code, files, more = []) {
  const mine = files ? Object.entries(files).map(([name, text]) => ({ name, code: text, mine: true })) : [{ name: level?.file ?? 'App.java', code, mine: true, alone: true }]
  return createSources([...mine, ...(level?.given ?? []).filter(f => !(f.name in (files ?? {}))), ...more.map(f => ({ ...f, ours: true }))])
}

function explain(e, sources) {
  const at = sources.find(e?.line)
  const spot = spotOf(e, sources) ?? undefined
  if (e instanceof JavaError) return { spot, message: `${at.where}${e.message}`, hint: e.hint, line: at.line, file: at.file }
  if (e instanceof Thrown) return { spot, message: `${at.where}${e.obj.cls.name}${e.obj.message ? `: ${e.obj.message}` : ''}`, hint: e.obj.hint ?? null, line: at.line, file: at.file }
  if (e instanceof RangeError) return { message: 'A method keeps calling itself and never stops.', hint: null }
  return { message: `${e?.message ?? e}`, hint: null }
}

/** Records each request, so the learner sees what was sent and what came back. */
function client(app, sources, trace = []) {
  const request = (method, url, options) => {
    try {
      const res = app.request(method, url, options)
      const { thrown } = res
      trace.push({ method, url, body: options?.body ?? options?.rawBody, headers: options?.headers, came: res.headers, status: res.status, reply: res.body, quoted: res.quoted, doubles: res.doubles, spot: spotOf(thrown ?? res.handled, sources) ?? undefined, thrown: thrown ? `${sources.find(thrown.line).where.replace(/^In .*/, '')}${thrown.text.replace('java.lang.', '')}${thrown.hint ? `. ${thrown.hint}` : ''}` : null })
      return res
    } catch (e) {
      if (e instanceof Stuck || e instanceof Later) throw e
      const { message, hint } = explain(e, sources)
      throw new Error([message, hint].filter(Boolean).join('. ').replace(/([.?!])\. /g, '$1 '), { cause: e })
    }
  }
  return { request, trace }
}

/** An exception that nobody caught, in words. */
const uncaught = (sources, { text, hint, line }) => `${sources.find(line).where}${text.replace(/\b(java\.lang|org\.springframework\.web\.client)\./g, '')}${hint ? `. ${hint}` : ''}`
/** Several services, for the levels that have them (see world/world.js). */
const openWorld = (level, sources, { settings, everybody } = {}) => {
  const { names, peers } = castOf(level, sources.list.map(f => f.name), everybody)
  return startServices(names, sources.list, { settings, page: level.page, peers, topics: level.topics, copies: level.copies, murmurs: level.murmurs })
}

export const warm = async () => true

// ---- A lesson about a Dockerfile: there's an image to build instead of an app to start ----
const isDocker = level => level?.file === 'Dockerfile'
function wrongIn(e) {
  if (!(e instanceof DockerError)) return { message: `${e?.message ?? e}`, hint: null }
  const { message, line, hint } = e
  return { message: `Line ${line}: ${message}`, hint, line, file: 'Dockerfile', spot: { file: 'Dockerfile', line, note: message } }
}
function buildExample(code) {
  try {
    const { steps, size, seconds } = createDocker(code).build()
    return { logs: [...steps.map(s => `${s.stage ? `[${s.stage}] ` : ''}${s.text}${s.seconds ? `  (${s.seconds} s)` : ''}`), `Done in ${seconds} s. The image has ${size} MB.`].map(text => ({ level: 'log', text })), trace: [] }
  } catch (e) { return { error: wrongIn(e), logs: [] } }
}
async function gradeImage(level, code, beat) {
  try { createDocker(code).build() } catch (e) { return { ok: false, error: wrongIn(e), logs: [] } }
  const tests = await inOrder(level.checks ?? level.tests, async ({ name, group, run: check }) => {
    const trace = []
    try {
      await check({ docker: createDocker(code, { trace }), assert })
      return { name, group, ok: true, trace }
    } catch (e) {
      const { message, hint, spot } = wrongIn(e)
      return { name, group, ok: false, message: [message, hint].filter(Boolean).join('. '), trace, spot }
    }
  }, beat)
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(code, level.rules)
  return { ok: !failed.length && rule.ok, message: failed.length ? `${failed.length} of ${tests.length} test cases failed.` : rule.message ?? null, tests, logs: [] }
}

/** "// GET /trains", "// WAIT 3s", and "// LISTEN /live" for a page that stays open. At the end, "// STOP" shuts the app down in peace. */
const LINE = /^\s*\/\/\s*(?=[A-Z]+\s+(?:\/|\d+(?:\.\d+)?s\b))(GET|POST|PUT|PATCH|DELETE|WAIT|LISTEN)\s+(\S+)[ \t]*(.*)$/gm
const PATIENCE = 60 // seconds
/** Lets time pass, and says so. */
const waits = (app, trace) => ms => { trace.push({ call: `time passes: ${ms < 90_000 ? `${ms / 1000} second${ms === 1000 ? '' : 's'}` : `${Math.round(ms / 60_000)} minutes`}`, wait: ms }); app.forward(ms) }

/** Sandbox: a main method runs, and lines like "// GET /trains" are sent as requests once the app is up. With a `level`, the code goes into its file, next to the given ones. */
export async function run({ code, level }) {
  if (isDocker(level)) return buildExample(code)
  const sources = sourcesOf(level, code)
  let app
  try {
    app = startApp(sources.list)
    app.main()
    const { request, trace } = client(app, sources)
    const lines = []
    for (const [, method, url, body] of code.matchAll(LINE)) {
      try { if (method === 'LISTEN') lines.push(await listener(request, trace)(url)); else if (method === 'WAIT') waits(app, trace)(Number(url.slice(0, -1)) * 1000); else request(method, url, body ? { rawBody: body } : {}) } catch (e) { return { error: explain(e.cause ?? e, sources), logs: app.logs, trace } }
    }
    for (let i = 0; i < PATIENCE && app.stage.isBusy; i++) app.forward(1000) // What still runs in the background may finish.
    if (/^\s*\/\/ STOP\s*$/m.test(code)) { trace.push({ call: 'the app is asked to go' }); app.stop() }
    for (const l of lines) await l.heard()
    return { logs: app.logs, trace, routes: app.routes.map(r => `${r.verb} ${r.full}`) }
  } catch (e) {
    return { error: explain(e, sources), logs: app?.logs ?? [] }
  }
}

// ---- The window beside the editor: one app that keeps running, with everything it remembers ----
let running = null // { app, sources } or { world }

export async function open({ level, files }) {
  running = null
  const sources = sourcesOf({ ...level, given: level?.given?.filter(g => !g.forChecks) }, undefined, files) // The judge stays at home, and so does its clock.
  try {
    if (level?.services) {
      running = { world: playIn(await openWorld(level, sources, { everybody: true }), e => uncaught(sources, e), e => spotOf(e, sources)) }
      return { ok: true, states: running.world.states() }
    }
    const app = startApp(sources.list, { page: level?.page })
    running = { app, sources, lines: keepLines() }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: explain(e, sources) }
  }
}

/** One request to the open app. `gone` means there is none: the engine had to start again. */
export async function ask({ method, url, headers, body, line, left }) {
  if (!running) return { gone: true }
  if (running.world) return running.world.ask({ method, url, headers, body, line, left })
  const { app, sources } = running
  const now = Math.max(app.rt.now(), Date.now()) // Between two clicks, time goes by.
  app.stage.skipTo(now)
  app.forward(now - app.rt.now())
  if (left) { running.lines.leave(left); return { logs: [] } }
  if (line) return { ...running.lines.look(line), logs: app.logs.splice(0) }
  const { request, trace } = client(app, sources)
  const { status, body: reply, headers: own, quoted, line: begun } = request(method, url, { rawBody: body, headers })
  const [type, text] = reply === undefined ? [] : typeof reply === 'string' && !quoted ? ['text/plain;charset=UTF-8', reply] : ['application/json', JSON.stringify(reply)]
  return { status, headers: { ...(type && { 'content-type': type }), ...own }, text: text ?? '', ...(begun && /event-stream/.test(headers?.accept) && running.lines.keep(begun)), thrown: trace.at(-1).thrown, spot: trace.at(-1).spot, logs: exceptThrown(app.logs.splice(0), trace.at(-1).thrown) }
}

/** Switches one of the services on or off, or makes it slow. */
export const flip = async ({ service, state }) => running?.world?.flip({ service, state }) ?? { gone: true }

/**
 * Runs the learner's own JUnit tests. `suite: 'passes'` means they must pass on this
 * code. `suite: 'fails'` plants a mistake in it, and one of them must notice.
 * `only` names the test classes that count, and `at` is what the clock says then.
 * Gives back each test with how it ended.
 */
function runSuite(test, sources) {
  const run = broken => startApp(forSuite(test, sources.list, broken), { settings: test.settings, ...(test.at && { world: createWorld({ start: Date.parse(test.at) }) }) }).runTests(test.only)
  const why = r => [r.message, r.error?.obj?.hint].filter(Boolean).join('. ').replace(/([.?!])\. /g, '$1 ')
  const shown = r => ({ name: `${r.home} ${r.title ?? `${r.name}()`}`, ok: r.ok, skipped: r.skipped, message: r.ok ? undefined : why(r) })
  const early = test.suite === 'fails' && run(false).find(r => !r.ok)
  if (early) throw new Error('One of your tests fails on the right code. Repair that first.', { cause: early.error })
  const results = run(true)
  if (!results.length) throw new Error(`There are no tests yet${test.only ? ` in ${test.only[0]}` : ''}. A test is a void method with @Test above it.`)
  const failed = results.filter(r => !r.ok)
  const which = r => `${r.name}() fails${r.case ? ` for ${r.title}` : ''}`
  if (test.suite === 'passes' && failed.length) throw Object.assign(new Error(`${which(failed[0])}, but the code it tests is right${why(failed[0]).includes('\n') ? '. Below, it says why.' : `: ${why(failed[0])}`}`, { cause: failed[0].error }), { own: results.map(shown) })
  if (test.suite === 'fails' && !failed.length) throw new Error('All your tests still passed with this mistake in the code. Add one that notices it.')
  return test.suite === 'passes' ? results.map(shown) : undefined
}

/** With which settings a check starts the app, as a step to look at. */
const begins = (settings = {}) => ({ start: true, call: ['the app starts', Object.entries(settings).map(([k, v]) => `${k}=${v}`).join(' and ')].filter(Boolean).join(' with ') })
/** The app must notice by itself, at the start, that these settings make no sense: `refuses` is what it should say then. */
function refusing({ settings = {}, refuses }, all) {
  let said = null
  try { startApp(all.list, { settings }).stop() } catch (e) { said = explain(e, all).message }
  if (said === null) throw new Error('The app has started, as if nothing were wrong. It should have refused.')
  if (!refuses.test(said)) throw new Error(`It’s right that the app doesn’t start, but the reason should be another one. It says: ${said}`)
  return `it refuses: ${said.replace(/^.*?: (?=Binding to target)/, '')}`
}

export async function grade({ level, code, files, beat = () => {} }) {
  if (isDocker(level)) return gradeImage(level, code, beat)
  const sources = sourcesOf(level, code, files)
  let logs
  try {
    logs = level.services ? (await openWorld(level, sources)).logs : startApp(sources.list).logs
  } catch (e) {
    return { ok: false, error: explain(e, sources), logs: [] }
  }
  const checks = level.checks ?? level.tests
  let said = null // what the first failing check printed, or else the first one
  const tests = await inOrder(checks, async test => {
    const { name, group } = test
    const more = extras(level, test)
    const all = more.length ? sourcesOf(level, code, files, more) : sources
    let app
    let world
    const trace = []
    try {
      // Every check gets a fresh app and a fresh database. Among several services, it's the learner's one, on its own.
      const alone = level.services && homeOf(level)
      const fresh = steps => {
        const made = startApp(alone ? all.list.filter(f => f.name.startsWith(`${alone}/`)) : all.list, { settings: { ...(alone && addresses(level.services)), ...test.settings }, page: level.page, redis: createRedis(), ...(test.at && { world: createWorld({ start: Date.parse(test.at) }) }) })
        const { request } = client(made, all, steps)
        const tell = e => explain(e, all).message
        const driver = javaObjects(made.rt, tell)
        const own = tools(driver, steps)
        own.called(made.redis.template, 'redis')
        return { app: made, rt: made.rt, driver, tell, trace: steps, t: { request, http: request, listen: listener(request, steps), forward: waits(made, steps), meanwhile: meanwhile({ rt: made.rt, send: request }), assert, logs: made.logs, stop: made.stop, ...own, redis: redisTools(made.redis.server, async () => made.redis.template) } }
      }
      const twice = { fresh: () => fresh([]), where: all.place, trace }
      if (level.services && !test.suite) {
        world = await openWorld(level, all, test)
        app = world
        const tell = e => explain(e, all).message
        await test.run({ ...sceneOf({ world, level, trace, words: e => uncaught(all, e), spot: e => spotOf(e, all), objectsOf: made => javaObjects(made.app.rt, tell), redis: made => made.app.redis.template }), together: javaTurns(twice) })
        said ??= { ok: true, logs: app.logs }
        return { name, group, ok: true, trace }
      }
      if (test.suite) return { name, group, ok: true, own: runSuite(test, level.services ? { ...all, list: all.list.filter(f => f.name.startsWith(`${level.services[0]}/`)) } : all) }
      if (test.refuses || (test.settings && !level.checks)) trace.push(begins(test.settings))
      if (test.refuses) { trace[0].gave = refusing(test, all); return { name, group, ok: true, trace } }
      const main = fresh(trace)
      app = main.app
      await test.run({ ...main.t, together: javaTurns(twice), atOnce: atOnce(twice) })
      said ??= { ok: true, logs: app.logs }
      return { name, group, ok: true, trace }
    } catch (e) {
      if (app && said?.ok !== false) said = { ok: false, logs: app.logs }
      const thrown = trace.at(-1)?.thrown
      const message = thrown ?? (e instanceof JavaError || e instanceof Thrown ? explain(e, all).message : (e?.message ?? String(e)).replace(/but got undefined$/, 'but nothing came back'))
      const misfit = group === 'rule' && (e instanceof JavaError || e instanceof Problem)
      return { name, group, ok: false, own: e?.own, message: misfit ? MISFIT + message : world ? complaintIn(trace, message) : message, trace, spot: spotIn(trace, e, x => (x instanceof JavaError || x instanceof Thrown ? spotOf(x, all) : null)), ...(world && { talk: world.talk }) }
    }
  }, beat)
  tests.push(...look(checks, sources.list.filter(f => f.mine), undefined, level.given))
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(sources.list.filter(f => f.mine).map(f => f.code).join('\n'), level.rules)
  return {
    ok: failed.length === 0 && rule.ok,
    message: failed.length ? `${failed.length} of ${tests.length} test cases failed.` : rule.message ?? null,
    tests, logs: said?.logs ?? logs,
  }
}
