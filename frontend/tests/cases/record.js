// Runs the solution of a lesson, and writes down what every test case gives to the
// code and what comes out. The page shows that next to the example (Cases.jsx).
import { cameWith, compact, sentWith } from '../../src/components/compact.js'

const isObject = v => v !== null && typeof v === 'object'
const isPlain = v => isObject(v) && [null, 'Object'].includes(Object.getPrototypeOf(v)?.constructor?.name ?? null)
/** Something with methods, whose methods should be written down too. */
const isLive = v => isObject(v) && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof Error) && typeof v.then !== 'function' && (!isPlain(v) || Object.values(v).some(x => typeof x === 'function'))

/** A function is shown by its own code, if that's short enough to read. */
const source = f => {
  if (f.says) return f.says
  const text = String(f).replace(/\s+/g, ' ')
  return /^class|native code/.test(text) || text.length > 90 ? f.name || 'a function' : text
}

/** Takes the place of what a check gets to work with, and writes down every call. */
function recorder() {
  const notes = [] // { in, gave | threw | rows } and { what, wants }
  const names = new Map()
  const count = {}
  const nameOf = (object, type) => {
    if (!names.has(object)) { const name = type[0].toLowerCase() + type.slice(1); count[name] = (count[name] ?? 0) + 1; names.set(object, count[name] > 1 ? `${name}${count[name]}` : name) }
    return names.get(object)
  }
  const write = v => {
    if (names.has(v)) return names.get(v)
    if (typeof v === 'function') return source(v)
    if (v instanceof Error) return `${v.name}: ${v.message}`
    if (Array.isArray(v)) return `[${v.map(write).join(', ')}]`
    if (isPlain(v)) return Object.keys(v).length ? `{ ${Object.entries(v).map(([k, x]) => `${/^[\w$]+$/.test(k) ? k : JSON.stringify(k)}: ${write(x)}`).join(', ')} }` : '{}'
    if (v instanceof Date) return `new Date('${v.toISOString()}')`
    return isObject(v) ? v.constructor.name : v === undefined ? 'undefined' : JSON.stringify(v)
  }
  const back = new Map() // from what the check holds to the real thing
  const real = v => back.get(v) ?? v

  /** Follows one call to its end, whether that takes time or not. */
  function follow(note, work) {
    notes.push(note)
    const failed = e => { note.threw = isObject(e) && 'message' in e ? `${e.name ?? 'Error'}: ${e.message}` : write(e); throw e }
    const done = v => {
      const type = note.made ?? (isPlain(v) || typeof v === 'function' ? note.in.split('(')[0].split('.').at(-1).replace(/^create(?=[A-Z])/, '') : v?.constructor?.name)
      if (note.made || ((isLive(v) || typeof v === 'function') && !names.has(v))) note.in = `${nameOf(v, typeof v === 'function' ? 'result' : type.split('.').at(-1))} = ${note.in}`
      else if (!names.has(v) && v !== undefined) note.gave = compact(v)
      delete note.made
      return names.has(v) ? wrap(v, names.get(v)) : v
    }
    let out
    try { out = work() } catch (e) { failed(e) }
    return typeof out?.then === 'function' ? out.then(done, failed) : done(out)
  }

  function wrap(target, name) {
    if (typeof target !== 'function' && !isObject(target)) return target
    const known = [...back].find(([, x]) => x === target)?.[0]
    if (known) return known
    const proxy = new Proxy(target, {
      get: (_, key) => {
        const value = Reflect.get(target, key)
        const fixed = Object.getOwnPropertyDescriptor(target, key)
        if (typeof key === 'symbol' || typeof value !== 'function' || key === 'constructor' || (fixed && !fixed.configurable && !fixed.writable)) return value
        return wrap(typeof target === 'function' || !names.has(target) ? value : Object.assign((...args) => value.apply(target, args), { says: value.name }), name ? `${name}.${key}` : key)
      },
      apply: (_, self, args) => {
        const given = args.map(real)
        if (args[0]?.method && args[1]?.setHeader) return Reflect.apply(target, real(self), given) // a request to the learner's app
        return follow({ in: `${name}(${given.map(write).join(', ')})` }, () => Reflect.apply(target, real(self), given))
      },
      construct: (_, args) => follow({ in: `new ${name}(${args.map(real).map(write).join(', ')})`, made: name }, () => Reflect.construct(target, args.map(real))),
    })
    back.set(proxy, target)
    return proxy
  }

  const table = t => t && { columns: t.columns, rows: t.rows }
  const query = (text, work, show) => {
    const note = { in: text.trim(), query: true }
    notes.push(note)
    return work().then(v => { if (v !== undefined) show(note, v); return v }, e => { note.threw = e.message; throw e })
  }
  const rows = (note, list) => { if (list?.length) note.rows = { columns: Object.keys(list[0]), rows: list.map(Object.values) } }

  /** `t`, but everything that's done with it is written down. */
  const watch = t => new Proxy(t, {
    get(_, key) {
      const value = t[key]
      if (key === 'exports') return isObject(value) || typeof value === 'function' ? wrap(value, typeof value === 'function' ? value.name || 'app' : undefined) : value
      if (key === 'returned') { notes.push({ in: '', mine: true, ...(value?.length ? { rows: { columns: Object.keys(value[0]), rows: value.map(Object.values) } } : { gave: 'no rows' }) }); return value }
      if (key === 'load') return name => { const made = value(name); return typeof made === 'function' ? wrap(made, made.name) : wrap(made) }
      if (key === 'assert') return new Proxy(value, { get: (_, how) => (how === 'equal' ? (actual, expected, what) => { notes.push({ what, wants: compact(expected) }); return value.equal(real(actual), expected, what) } : value[how]) })
      if (key === 'sql') return (text, ...more) => query(text, () => value(text, ...more), rows)
      if (key === 'table') return text => query(text, () => value(text), (note, v) => { note.rows = table(v) })
      if (key === 'refuses') return async (text, message) => { const error = await value(text, message); notes.push({ in: text.trim(), refused: error.message }); return error }
      if (key === 'accepts' || key === 'run') return (text, ...more) => query(text, async () => value(text, ...more), (note, v) => { note.gave = compact(v) })
      return value
    },
  })
  return { notes, watch }
}

const ROWS = 6
const LINES = 16
const STEPS = 16 // Of a longer story, the beginning and the end are enough.
const few = t => ({ columns: t.columns, rows: t.rows.slice(0, ROWS).map(row => row.map(v => (v instanceof Date ? compact(v) : v))), ...(t.rows.length > ROWS && { total: t.total ?? t.rows.length }) })
const cut = long => { const text = long.replace(/(.)\1{60,}/g, (all, x) => `${x.repeat(12)}… (${all.length.toLocaleString('en')} letters)`); const lines = text.split('\n'); return lines.length > LINES ? [...lines.slice(0, LINES - 2), `… and ${lines.length - LINES + 2} more lines`].join('\n') : text }
const plain = v => (typeof v === 'string' ? v : compact(v))
/** One step out of what an engine wrote down itself: a request, or a call. */
const traced = t => (t.call
  ? { in: t.call, ...(t.threw !== undefined ? { out: t.threw, bad: true } : t.gave !== undefined && { out: t.gave }) }
  : {
    in: `${t.method} ${t.url}`, ...(t.at && { at: t.at }), ...(t.body !== undefined && { send: cut(plain(t.body)) }), ...(sentWith(t.headers).length && { by: sentWith(t.headers) }),
    ...(t.status !== undefined && { status: t.status, out: [undefined, null, ''].includes(t.reply) ? '' : cut(plain(t.reply)) }), ...(cameWith(t.came, t.status).length && { came: cameWith(t.came, t.status) }),
  })
const noted = n => ({ in: n.in, ...(n.mine && { mine: true }), ...(n.first && { first: true }), ...(n.refused ? { out: `refused: ${n.refused}`, bad: true } : n.threw ? { out: n.threw, bad: true } : n.rows ? { rows: few(n.rows) } : n.gave !== undefined ? { out: cut(n.gave) } : n.query && { out: /^\s*(select|with|table)\b/i.test(n.in) ? 'no rows' : 'accepted' }) })
/** The same step many times in a row is one, with a number. */
const merged = steps => steps.reduce((all, s) => {
  const { times = 1, ...last } = all.at(-1) ?? {}
  if (JSON.stringify(last) !== JSON.stringify(s)) return [...all, s]
  return [...all.slice(0, -1), { ...s, times: times + 1 }]
}, [])
const short = steps => (steps.length > STEPS ? [...steps.slice(0, STEPS / 2), { skipped: steps.length - STEPS }, ...steps.slice(-STEPS / 2)] : steps)

const flat = text => text.replace(/\s+/g, ' ').replace(/\[ (.*?) \]/g, '[$1]')
/** What a check compares besides the answers themselves, like “the number of tries”. */
function others(sides, steps) {
  const each = steps.map(s => flat(s.rows ? compact(s.rows.rows.map(r => Object.fromEntries(s.rows.columns.map((c, i) => [c, r[i]])))) : s.out === 'no rows' ? '[]' : s.out ?? ''))
  const all = steps.flatMap((s, i) => Array(Math.min(s.times ?? 1, 9)).fill(each[i])).filter(Boolean)
  const shown = [...each, `[${all.join(', ')}]`, ...steps.map((s, i) => `[${s.status}, ${each[i]}]`), ...steps.map(s => (s.rows ? flat(compact(s.rows.columns)) : ''))]
  shown.push(...each.map(x => x.replace(/\b[A-Z]\w* \{/g, '{'))) // Bag { … } is the same as { … }
  const calls = steps.map(s => flat(s.in).replace(/[\s"]/g, ''))
  return sides.filter(({ what, wants }) => what && !/^(the answer to |the status\b)/.test(what) && !shown.some(x => x === flat(wants) || x.endsWith(`: ${wants.replace(/^"|"$/g, '')}`)) && !calls.includes(what.replace(/[\s"]/g, ''))).map(({ what, wants }) => [what.replace(/,$/, ''), cut(wants)])
}

async function once(level, engine) {
  const kept = new Map()
  const tests = level.tests?.map(test => {
    if (!test.run) return test
    const { notes, watch } = recorder()
    kept.set(test.name, notes)
    if (test.before) notes.push({ in: test.before.trim(), first: true }) // Somebody else changes the data before the learner's code runs.
    return { ...test, run: t => test.run(watch(t)) }
  })
  const result = await engine.grade({ level: { ...level, tests }, code: level.solution })
  if (!result.ok) throw new Error(`${level.id}: the solution doesn’t pass: ${result.message ?? result.error?.message ?? result.tests.find(t => !t.ok)?.message}`)
  if (!tests) return [level.kind === 'sql' ? { rows: few(result.expected) } : { docs: [result.expected].flat().slice(0, ROWS).map(d => compact(d)), total: [result.expected].flat().length, list: Array.isArray(result.expected) }]
  return level.tests.map(test => {
    const { trace = [], sides } = result.tests.find(t => t.name === test.name)
    const notes = kept.get(test.name) ?? []
    if (test.before && !notes.some(n => n.mine)) notes.splice(1, 0, { in: '', mine: true })
    const steps = test.shows ?? merged(trace.length ? trace.map(traced) : notes.filter(n => n.in !== undefined && !/^rollback$/i.test(n.in)).map(noted))
    const wants = trace.length ? (sides && !sides.part ? [{ what: sides.what, wants: sides.expected }] : []) : notes.filter(n => 'wants' in n)
    const also = others(wants, steps)
    return { name: test.name, ...(test.given && { given: test.given }), ...(steps.length && { steps: short(steps) }), ...(also.length && { also }), ...(test.look && { look: true }), ...(test.suite && { suite: test.suite }) }
  })
}

const WORD = /[^\s"'{}[\](),:;=?&]+/g
/** What’s different every time, like a hash or the time of day, isn’t shown. */
function steady(a, b, where) {
  if (typeof a === 'string') {
    if (a === b) return a
    const [one, two] = [a.match(WORD) ?? [], b.match(WORD) ?? []]
    if (one.length !== two.length) throw new Error(`${where}: “${a}” was “${b}” the second time`)
    let i = 0
    return a.replace(WORD, x => (x === two[i++] ? x : '…')).replace(/…(?:[:=]…)+/g, '…')
  }
  if (a === null || typeof a !== 'object') return Object.is(a, b) ? a : '…'
  if (Object.keys(a).join() !== Object.keys(b).join()) throw new Error(`${where}: ${JSON.stringify(a)} was ${JSON.stringify(b)} the second time`)
  return Array.isArray(a) ? a.map((x, i) => steady(x, b[i], where)) : Object.fromEntries(Object.entries(a).map(([k, v]) => [k, steady(v, b[k], where)]))
}

/** Does something on another day, at another hour. */
async function later(work) {
  const Now = Date
  const away = 55 * 3600_000 + 37 * 60_000
  globalThis.Date = class extends Now {
    constructor(...args) { super(...(args.length ? args : [Now.now() + away])) }
    static now() { return Now.now() + away }
  }
  try { return await work() } finally { globalThis.Date = Now }
}

/** Every test case of a lesson: { name, given, steps, also, look, suite }, or the one result it’s compared with: { rows } or { docs }. */
export async function casesOf(level, engine) {
  const first = await once(level, engine)
  return steady(first, await later(() => once(level, engine)), level.id)
}
