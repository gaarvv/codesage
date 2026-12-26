// Starts a small Spring Boot stand-in with the learner's code and sends it requests.
import { JavaError } from './java/parser.js'
import { Thrown } from './java/values.js'
import { startApp } from './spring/app.js'
import { assert } from './node/project.js'
import { checkRules } from './compare.js'
import { createSources, look, planted } from './sources.js'

/** The learner's code comes first, so its line numbers are the ones in the editor. */
const sourcesOf = (level, code, files) => createSources([
  ...(files ? Object.entries(files).map(([name, text]) => ({ name, code: text, mine: true })) : [{ name: level?.file ?? 'App.java', code, mine: true, alone: true }]),
  ...(level?.given ?? []),
])

function explain(e, sources) {
  const at = sources.find(e?.line)
  if (e instanceof JavaError) return { message: `${at.where}${e.message}`, hint: e.hint, line: at.line, file: at.file }
  if (e instanceof Thrown) return { message: `${at.where}${e.obj.cls.name}${e.obj.message ? `: ${e.obj.message}` : ''}`, hint: e.obj.hint ?? null, line: at.line, file: at.file }
  if (e instanceof RangeError) return { message: 'A method keeps calling itself and never stops.', hint: null }
  return { message: `${e?.message ?? e}`, hint: null }
}

/** Records each request, so the learner sees what was sent and what came back. */
function client(app, sources) {
  const trace = []
  const request = (method, url, options) => {
    try {
      const res = app.request(method, url, options)
      const { thrown } = res
      trace.push({ method, url, body: options?.body ?? options?.rawBody, status: res.status, reply: res.body, thrown: thrown ? `${sources.find(thrown.line).where.replace(/^In .*/, '')}${thrown.text.replace('java.lang.', '')}${thrown.hint ? `. ${thrown.hint}` : ''}` : null })
      return res
    } catch (e) {
      const { message, hint } = explain(e, sources)
      throw new Error([message, hint].filter(Boolean).join('. ').replace(/([.?!])\. /g, '$1 '), { cause: e })
    }
  }
  return { request, trace }
}

export const warm = async () => true

/** Sandbox: lines like "// GET /trains" are sent as requests once the app is up. */
export async function run({ code }) {
  const sources = sourcesOf(null, code)
  try {
    const app = startApp(sources.list)
    const { request, trace } = client(app, sources)
    for (const [, method, url, body] of code.matchAll(/^\s*\/\/\s*(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)[ \t]*(.*)$/gm)) {
      try { request(method, url, body ? { rawBody: body } : {}) } catch (e) { return { error: explain(e.cause ?? e, sources), logs: app.logs, trace } }
    }
    return { logs: app.logs, trace, routes: app.routes.map(r => `${r.verb} ${r.full}`) }
  } catch (e) {
    return { error: explain(e, sources), logs: [] }
  }
}

/**
 * Runs the learner's own JUnit tests. `suite: 'passes'` means they must pass on this
 * code. `suite: 'fails'` plants a mistake in it, and one of them must notice.
 */
function runSuite(test, sources) {
  if (test.suite === 'fails' && startApp(sources.list).runTests().some(r => !r.ok)) throw new Error('One of your tests fails on the right code. Repair that first.')
  const results = startApp(planted(test.swap, sources.list)).runTests()
  if (!results.length) throw new Error('There are no tests yet. A test is a void method with @Test above it.')
  const failed = results.filter(r => !r.ok)
  if (test.suite === 'passes' && failed.length) throw new Error(`${failed[0].name}() fails, but the code it tests is right: ${failed[0].message}`)
  if (test.suite === 'fails' && !failed.length) throw new Error('All your tests still passed with this mistake in the code. Add one that notices it.')
}

export async function grade({ level, code, files, beat = () => {} }) {
  const sources = sourcesOf(level, code, files)
  let logs
  try {
    logs = startApp(sources.list).logs
  } catch (e) {
    return { ok: false, error: explain(e, sources), logs: [] }
  }
  const checks = level.checks ?? level.tests
  const tests = []
  let said = null // what the first failing check printed, or else the first one
  for (const test of checks.filter(c => !c.look)) {
    beat()
    const { name, group } = test
    let trace, app
    try {
      if (test.suite) { runSuite(test, sources); tests.push({ name, group, ok: true }); continue }
      app = startApp(sources.list, { settings: test.settings }) // every check gets a fresh app and a fresh database
      const visitor = client(app, sources)
      trace = visitor.trace
      await test.run({ request: visitor.request, http: visitor.request, assert, logs: app.logs })
      tests.push({ name, group, ok: true, trace })
      said ??= { ok: true, logs: app.logs }
    } catch (e) {
      const thrown = trace?.at(-1)?.thrown
      const message = e instanceof JavaError || e instanceof Thrown ? explain(e, sources).message : (e?.message ?? String(e)).replace(/but got undefined$/, 'but nothing came back')
      tests.push({ name, group, ok: false, message: thrown ?? message, trace })
      if (app && said?.ok !== false) said = { ok: false, logs: app.logs }
    }
  }
  tests.push(...look(checks, sources.list.filter(f => f.mine)))
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(sources.list.filter(f => f.mine).map(f => f.code).join('\n'), level.rules)
  return {
    ok: failed.length === 0 && rule.ok,
    message: failed.length ? `${failed.length} of ${tests.length} checks failed.` : rule.message ?? null,
    tests, logs: said?.logs ?? logs,
  }
}
