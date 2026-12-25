// Starts a small Spring Boot stand-in with the learner's code and sends it requests.
import { JavaError } from './java/parser.js'
import { Thrown } from './java/values.js'
import { startApp } from './spring/app.js'
import { assert } from './nodeEngine.js'
import { checkRules } from './compare.js'

// The learner's code comes first, so its line numbers are the ones in the editor.
const withGiven = (code, given = []) => [code, ...given.map(f => f.code)].join('\n')

function explain(e, code) {
  const mine = code.split('\n').length
  const where = !e.line ? '' : e.line > mine ? 'In one of the files you were given: ' : `Line ${e.line}: `
  if (e instanceof JavaError) return { message: `${where}${e.message}`, hint: e.hint, line: e.line <= mine ? e.line : null }
  if (e instanceof Thrown) return { message: `${where}${e.obj.cls.name}${e.obj.message ? `: ${e.obj.message}` : ''}`, hint: e.obj.hint ?? null, line: e.line <= mine ? e.line : null }
  if (e instanceof RangeError) return { message: 'A method keeps calling itself and never stops.', hint: null }
  return { message: `${e?.message ?? e}`, hint: null }
}

/** Records each request, so the learner sees what was sent and what came back. */
function client(app, code) {
  const trace = []
  const request = (method, url, options) => {
    try {
      const res = app.request(method, url, options)
      trace.push({ method, url, body: options?.body ?? options?.rawBody, status: res.status, reply: res.body, thrown: res.thrown ? `${res.thrown.line && res.thrown.line <= code.split('\n').length ? `Line ${res.thrown.line}: ` : ''}${res.thrown.text.replace('java.lang.', '')}${res.thrown.hint ? `. ${res.thrown.hint}` : ''}` : null })
      return res
    } catch (e) {
      const { message, hint } = explain(e, code)
      throw new Error([message, hint].filter(Boolean).join('. ').replace(/([.?!])\. /g, '$1 '), { cause: e })
    }
  }
  return { request, trace }
}

export const warm = async () => true

/** Sandbox: lines like "// GET /trains" are sent as requests once the app is up. */
export async function run({ code }) {
  try {
    const app = startApp(code)
    const { request, trace } = client(app, code)
    for (const [, method, url, body] of code.matchAll(/^\s*\/\/\s*(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)[ \t]*(.*)$/gm)) {
      try { request(method, url, body ? { rawBody: body } : {}) } catch (e) { return { error: explain(e.cause ?? e, code), logs: app.logs, trace } }
    }
    return { logs: app.logs, trace, routes: app.routes.map(r => `${r.verb} ${r.full}`) }
  } catch (e) {
    return { error: explain(e, code), logs: [] }
  }
}

export async function grade({ level, code }) {
  const full = withGiven(code, level.given)
  let logs
  try {
    logs = startApp(full).logs
  } catch (e) {
    return { ok: false, error: explain(e, code), logs: [] }
  }
  const tests = []
  for (const test of level.tests) {
    const app = startApp(full) // every check gets a fresh app and a fresh database
    const { request, trace } = client(app, code)
    try {
      await test.run({ request, assert })
      tests.push({ name: test.name, ok: true, trace })
    } catch (e) {
      const thrown = trace.at(-1)?.thrown
      tests.push({ name: test.name, ok: false, message: thrown ?? (e?.message ?? String(e)).replace(/but got undefined$/, 'but nothing came back'), trace })
    }
  }
  const failed = tests.filter(t => !t.ok)
  const rule = checkRules(code, level.rules)
  return {
    ok: failed.length === 0 && rule.ok,
    message: failed.length ? `${failed.length} of ${tests.length} checks failed.` : rule.message ?? null,
    tests, logs,
  }
}
