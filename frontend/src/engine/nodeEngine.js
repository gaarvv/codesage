// Runs CommonJS code the way Node would: with require, module and exports.
import { loadModule, request } from './nodeModules.js'
import { checkRules, normalise } from './compare.js'

const show = v => {
  if (typeof v === 'string') return v
  if (v instanceof Error) return `${v.name}: ${v.message}`
  if (typeof v === 'function') return `[Function: ${v.name || 'anonymous'}]`
  try { return JSON.stringify(v, null, 1)?.replace(/\n\s*/g, ' ') ?? String(v) } catch { return String(v) }
}

function load(code) {
  const logs = []
  const write = level => (...args) => { if (logs.length < 200) logs.push({ level, text: args.map(show).join(' ') }) }
  const console = { log: write('log'), info: write('log'), warn: write('warn'), error: write('error') }
  const module = { exports: {} }
  const process = { env: { NODE_ENV: 'development', API_KEY: 'signal-box-7' }, nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)) }
  new Function('require', 'module', 'exports', 'console', 'process', `'use strict';\n${code}`)(loadModule, module, module.exports, console, process)
  return { exports: module.exports, logs }
}

const explain = e => ({ message: `${e?.name ?? 'Error'}: ${e?.message ?? e}`, hint: null })
const wait = ms => new Promise(r => setTimeout(r, ms))

function withLimit(work, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Took longer than ${ms / 1000} seconds. Is something never resolving?`)), ms)
    work().then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** The helpers each test receives. Failures explain themselves in plain words. */
export const assert = {
  equal(actual, expected, what = 'value') {
    if (JSON.stringify(normalise(actual)) !== JSON.stringify(normalise(expected))) {
      throw new Error(`Expected ${what} to be ${show(expected)}, but got ${show(actual)}`)
    }
  },
  ok(value, message) { if (!value) throw new Error(message) },
  isFunction(value, name) {
    if (typeof value !== 'function') throw new Error(`Export a function called ${name}: module.exports = { ${name} }`)
  },
}

export const warm = async () => true

export async function run({ code }) {
  try {
    const { logs } = load(code)
    await wait(600) // let short timers and promises finish before showing the output
    return { logs }
  } catch (e) {
    return { error: explain(e), logs: [] }
  }
}

export async function grade({ level, code }) {
  let logs = []
  try {
    logs = load(code).logs
  } catch (e) {
    return { ok: false, error: explain(e), logs }
  }
  const tests = []
  for (const test of level.tests) {
    const fresh = load(code) // every test starts clean, so order never matters
    const trace = [] // what was sent and what came back, to show next to a failed check
    const traced = async (app, method, url, options) => {
      const res = await request(app, method, url, options)
      trace.push({ method, url, body: options?.body ?? options?.rawBody, status: res.status, reply: res.body })
      return res
    }
    const helpers = { exports: fresh.exports, logs: fresh.logs, request: traced, assert, wait }
    try {
      await withLimit(async () => test.run(helpers), 2000)
      tests.push({ name: test.name, ok: true, trace })
    } catch (e) {
      tests.push({ name: test.name, ok: false, message: e?.message ?? String(e), trace })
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
