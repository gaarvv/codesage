// node:assert and node:test, for the learner's own tests.
import { inspect } from './inspect.js'

export class AssertionError extends Error {
  constructor({ message, actual, expected, operator }) {
    super(message)
    Object.assign(this, { name: 'AssertionError', code: 'ERR_ASSERTION', actual, expected, operator })
  }
}

const isBox = v => v !== null && typeof v === 'object'
export function sameDeep(a, b, strict = true) {
  if (strict ? Object.is(a, b) : a == b || (a !== a && b !== b)) return true // eslint-disable-line eqeqeq
  if (!isBox(a) || !isBox(b)) return false
  if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (a instanceof Date) return b instanceof Date && a.getTime() === b.getTime()
  if (a instanceof Error && (a.message !== b.message || a.name !== b.name)) return false
  if (a instanceof Map) return b instanceof Map && a.size === b.size && [...a].every(([k, v]) => b.has(k) && sameDeep(v, b.get(k), strict))
  if (a instanceof Set) return b instanceof Set && a.size === b.size && [...a].every(v => b.has(v) || [...b].some(x => sameDeep(v, x, strict)))
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && sameDeep(a[k], b[k], strict))
}

function makeAssert(strict) {
  const fail = (message, more = {}) => { throw message instanceof Error ? message : new AssertionError({ message, ...more }) }
  const ok = (value, message) => { if (!value) fail(message ?? `Expected something true, but got ${inspect(value)}`, { actual: value, expected: true, operator: '==' }) }
  const compare = (name, same, text) => (actual, expected, message) => { if (!same(actual, expected)) fail(message ?? text(inspect(actual), inspect(expected)), { actual, expected, operator: name }) }
  const loose = (a, b) => a == b || (a !== a && b !== b) // eslint-disable-line eqeqeq
  const eq = strict ? Object.is : loose
  const deep = (a, b) => sameDeep(a, b, strict)
  const not = f => (a, b) => !f(a, b)
  const differ = (a, e) => `Expected ${e}, but got ${a}`
  const alike = a => `Expected something else than ${a}`

  /** Does this error fit what was asked for: a class, a pattern, an object or a function? */
  function fits(error, wanted, message) {
    if (wanted === undefined) return
    if (wanted instanceof RegExp) { if (!wanted.test(String(error))) fail(message ?? `The error should match ${wanted}, but it was ${inspect(error)}`); return }
    if (typeof wanted === 'function') {
      if (wanted.prototype !== undefined && error instanceof wanted) return
      if (Object.prototype.isPrototypeOf.call(Error, wanted) || wanted === Error) fail(message ?? `Expected a ${wanted.name}, but got ${inspect(error)}`)
      if (wanted.call({}, error) !== true) fail(message ?? `The error didn’t pass the check: ${inspect(error)}`)
      return
    }
    for (const [key, value] of Object.entries(wanted)) {
      if (value instanceof RegExp && typeof error[key] === 'string' ? !value.test(error[key]) : !sameDeep(error[key], value)) fail(message ?? `Expected the error’s ${key} to be ${inspect(value)}, but it was ${inspect(error[key])}`)
    }
  }
  const split = args => (typeof args[0] === 'string' ? [undefined, args[0]] : args)
  const settle = async work => { const p = typeof work === 'function' ? work() : work; if (typeof p?.then !== 'function') throw new TypeError('assert.rejects() needs a promise, or a function that returns one'); return p }

  const assert = Object.assign((value, message) => ok(value, message), {
    ok, fail: message => fail(message ?? 'Failed'), AssertionError,
    equal: compare('strictEqual', eq, differ), notEqual: compare('notStrictEqual', not(eq), alike),
    deepEqual: compare('deepStrictEqual', deep, differ), notDeepEqual: compare('notDeepStrictEqual', not(deep), alike),
    strictEqual: compare('strictEqual', Object.is, differ), notStrictEqual: compare('notStrictEqual', not(Object.is), alike),
    deepStrictEqual: compare('deepStrictEqual', sameDeep, differ), notDeepStrictEqual: compare('notDeepStrictEqual', not(sameDeep), alike),
    match(text, pattern, message) { if (typeof text !== 'string' || !pattern.test(text)) fail(message ?? `Expected ${inspect(text)} to match ${pattern}`) },
    doesNotMatch(text, pattern, message) { if (typeof text !== 'string' || pattern.test(text)) fail(message ?? `Expected ${inspect(text)} not to match ${pattern}`) },
    throws(fn, ...args) {
      const [wanted, message] = split(args)
      if (typeof fn !== 'function') throw new TypeError('assert.throws() needs a function: assert.throws(() => work())')
      let error, threw = false
      try { fn() } catch (e) { error = e; threw = true }
      if (!threw) fail(message ?? 'Expected an error to be thrown, but nothing was')
      fits(error, wanted, message)
    },
    doesNotThrow(fn) { fn() },
    async rejects(work, ...args) {
      const [wanted, message] = split(args)
      let error, threw = false
      try { await settle(work) } catch (e) { if (e instanceof TypeError && e.message.startsWith('assert.rejects()')) throw e; error = e; threw = true }
      if (!threw) fail(message ?? 'Expected the promise to fail, but it didn’t')
      fits(error, wanted, message)
    },
    async doesNotReject(work) { await settle(work) },
    ifError(value) { if (value !== null && value !== undefined) throw value },
  })
  return assert
}
const strict = makeAssert(true)
export const assertLoose = Object.assign(makeAssert(false), { strict })
export const assertStrict = Object.assign(strict, { strict })

/** Collects the tests of a file. Calling `run` runs them one after another. */
export function createTests() {
  const group = (name, parent) => ({ name, parent, items: [], before: [], after: [], beforeEach: [], afterEach: [] })
  const top = group('', null)
  let here = top
  const args = list => [typeof list[0] === 'string' ? list.shift() : list.at(-1)?.name || '<anonymous>', typeof list[0] === 'object' && list[0] !== null ? list.shift() : {}, list[0]]
  const add = more => (...list) => { const [name, options, fn] = args(list); here.items.push({ name, fn, options: { ...options, ...more } }); return Promise.resolve() }
  const test = add({})
  const describe = more => (...list) => {
    const [name, options, fn] = args(list)
    const g = Object.assign(group(name, here), { options: { ...options, ...more } })
    here.items.push(g)
    here = g
    try { fn?.() } finally { here = g.parent }
    return Promise.resolve()
  }
  const hook = kind => fn => { here[kind].push(fn) }
  Object.assign(test, { test, it: test, skip: add({ skip: true }), todo: add({ skip: true }), only: add({}), describe: describe({}), suite: describe({}), before: hook('before'), after: hook('after'), beforeEach: hook('beforeEach'), afterEach: hook('afterEach') })
  test.describe.skip = describe({ skip: true })
  test.mock = { fn: spy }

  async function runOne(item, chain, results, path) {
    const name = [...path, item.name].join(' › ')
    if (item.options.skip) return void results.push({ name, ok: true, skipped: true })
    const undo = []
    const t = { name: item.name, after: fn => { undo.push(fn) }, mock: { fn: spy }, diagnostic() {}, assert: assertStrict, test: (...list) => { const [sub, options, fn] = args(list); return runOne({ name: sub, options, fn }, [], results, [...path, item.name]) } }
    let error = null
    const attempt = async work => { try { await work() } catch (e) { error ??= e ?? new Error('Something was thrown') } }
    await attempt(async () => { for (const g of chain) for (const fn of g.beforeEach) await fn(t) })
    if (!error) await attempt(() => limited(item, () => item.fn?.(t)))
    for (const g of [...chain].reverse()) for (const fn of g.afterEach) await attempt(() => fn(t))
    for (const fn of undo) await attempt(() => fn(t))
    results.push({ name, ok: !error, message: error && (error.message ?? String(error)), error })
  }
  async function runGroup(g, chain, results, path) {
    if (g.options?.skip) return
    const all = [...chain, g]
    let broken = null
    try { for (const fn of g.before) await fn({ name: g.name }) } catch (e) { broken = e }
    for (const item of g.items) {
      if (broken) results.push({ name: item.name, ok: false, message: broken.message, error: broken })
      else if (item.items) await runGroup(item, all, results, [...path, item.name])
      else await runOne(item, all, results, path)
    }
    try { for (const fn of g.after) await fn({ name: g.name }) } catch (e) { results.push({ name: 'after()', ok: false, message: e.message, error: e }) }
  }
  return { module: test, run: async () => { const results = []; await runGroup(top, [], results, []); return results } }
}

function limited({ name }, work) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`The test “${name}” never ended. Is something never resolving?`)), 3000)
    Promise.resolve().then(work).then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** mock.fn(): a function that remembers how it was called. */
function spy(work = () => {}) {
  const calls = []
  const fn = function (...args) {
    const call = { arguments: args, result: undefined, error: undefined, this: this }
    calls.push(call)
    try { return (call.result = work.apply(this, args)) } catch (e) { call.error = e; throw e }
  }
  return Object.assign(fn, { mock: { calls, callCount: () => calls.length, resetCalls: () => { calls.length = 0 } } })
}
