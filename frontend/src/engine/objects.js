// Lets one check work with the learner's own objects, whatever language they
// are written in. Each engine has a driver that knows its own objects. In here
// they become handles, whose methods give and take plain values.

/** The learner's class isn't what the task asks for. The message says so in plain words. */
export class Problem extends Error {}

const REAL = Symbol('the object behind a handle')
const isObject = v => v !== null && typeof v === 'object'
const isHandle = v => isObject(v) && v[REAL] !== undefined
const isPlain = v => isObject(v) && Object.getPrototypeOf(v) === Object.prototype
/** What the learner's code gets to see: its own objects, not our handles. */
const real = v => (isHandle(v) ? v[REAL] : Array.isArray(v) ? v.map(real) : isPlain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, real(x)])) : v)

const low = s => s[0].toLowerCase() + s.slice(1)
const short = (text, most = 120) => (text.length > most ? `${text.slice(0, most - 2)} …` : text)

/**
 * @param driver  how to use objects of one language:
 *   make(name, args), statics(name), call(object, method, args), read(object, name)
 *   view(value)      { plain }, { list }, { map: [[key, value]] } or { type, keys, get, open }. `open` objects have methods.
 *   shake(value)     changes a list or map, if it lets itself be changed
 *   exposed(object)  [name, what to do about it] for a field that others can write, or undefined
 *   refused(error)   { type, message, accident } for an exception of the learner's code, or null
 *   tell(error)      the same error in words, with its place in the code
 * @param trace   gets one entry for everything that's done, to show next to a failed check
 */
export function tools(driver, trace = []) {
  // ---- Names for objects, so that what was done reads like code ----
  const names = new Map()
  const count = {}
  function nameOf(object, type) {
    if (!names.has(object)) { const name = low(type || 'thing'); count[name] = (count[name] ?? 0) + 1; names.set(object, count[name] > 1 ? `${name}${count[name]}` : name) }
    return names.get(object)
  }
  const list = items => items.map(x => write(x)).join(', ')
  /** `whole` shows what an object holds, instead of its name. */
  function write(v, whole = false) {
    if (Array.isArray(v)) return `[${v.map(x => write(x, whole)).join(', ')}]`
    if (!isObject(v)) return typeof v === 'string' ? JSON.stringify(v) : String(v)
    if (names.has(v)) return names.get(v)
    const { type = '', keys = Object.keys(v) } = isHandle(v) ? driver.view(v[REAL]) : {}
    if (isHandle(v) && type && !(whole && keys.length)) return names.has(v[REAL]) || !whole ? nameOf(v[REAL], type) : `a ${type}`
    return `${type && `${type} `}${keys.length ? `{ ${keys.map(k => `${k}: ${write(v[k], whole)}`).join(', ')} }` : '{}'}`
  }

  // ---- Handles ----
  function wrap(value) {
    const seen = driver.view(value)
    if ('plain' in seen) return seen.plain
    if (seen.list) return seen.list.map(wrap)
    if (seen.map) return Object.fromEntries(seen.map.map(([k, x]) => [k, wrap(x)]))
    const { keys, get, open, type } = seen
    if (open) nameOf(value, type)
    const part = key => ({ enumerable: true, configurable: true, value: wrap(get(key)) })
    return new Proxy({}, {
      get(_, key) {
        if (key === REAL) return value
        if (typeof key === 'symbol' || key === 'then' || key === 'toJSON') return undefined
        if (keys.includes(key)) return wrap(get(key))
        return open ? (...args) => step(`${nameOf(value, type)}.${key}(${list(args)})`, () => driver.call(value, key, args.map(real))) : undefined
      },
      has: (_, key) => key === REAL || keys.includes(key),
      ownKeys: () => keys,
      getOwnPropertyDescriptor: (_, key) => (keys.includes(key) ? part(key) : undefined),
    })
  }

  /** Does one thing, and writes down what it was and what came back. `made` is the class of an object that's new. */
  async function step(call, work, made = null) {
    const entry = { call }
    trace.push(entry)
    try {
      const value = await work()
      if (made) entry.call = `${nameOf(value, made)} = ${call}`
      const out = wrap(value)
      if (!made && value !== undefined) entry.gave = short(write(out, true))
      return out
    } catch (e) {
      const told = driver.refused(e)
      if (told) entry.threw = short(`${told.type}${told.message ? `: ${told.message}` : ''}`)
      throw e
    }
  }

  const make = (name, ...args) => step(`new ${name}(${list(args)})`, () => driver.make(name, args.map(real)), name)
  /** For methods that belong to a class instead of an object: statics('Shares').of(1000, 3). */
  const statics = name => new Proxy({}, { get: (_, key) => (typeof key === 'symbol' || key === 'then' ? undefined : (...args) => step(`${name}.${key}(${list(args)})`, () => driver.call(driver.statics(name), key, args.map(real)))) })
  /** What an object holds, however it lets others read it: as a record's part, a field or a method. */
  const read = async (thing, name) => wrap(await driver.read(thing[REAL], name))

  /** Expects a no, and gives back { type, message }. `what` begins the complaint if there is none. */
  async function refusal(work, what = 'That') {
    let out
    try { out = await work() } catch (e) {
      const told = driver.refused(e)
      if (!told) throw e
      if (told.accident) throw new Error(`${what} should be refused with a message of its own, but your code broke: ${driver.tell(e)}`, { cause: e })
      return { type: told.type, message: told.message ?? '' }
    }
    throw new Error(`${what} should be refused, but it went through${out === null ? '' : ` and gave ${short(write(out, true), 60)}`}.`)
  }

  /** Asks an object for a list, changes that list, and looks whether the object noticed. */
  async function meddle(thing, method, ...args) {
    const object = thing[REAL]
    const ask = () => driver.call(object, method, args.map(real))
    const show = async () => JSON.stringify(wrap(await ask()))
    const before = await show()
    try { await driver.shake(await ask()) } catch { /* It can't be changed. That's fine too. */ }
    if (await show() !== before) throw new Error(`Anybody can change what your ${driver.view(object).type} keeps: when we changed the list that ${method}() gave us, the ${driver.view(object).type} changed with it. Give out a copy.`)
  }

  /** Complains if others can write what an object keeps, past all its methods. */
  async function closed(thing) {
    const [name, tip] = driver.exposed(thing[REAL]) ?? []
    if (name) { const { type } = driver.view(thing[REAL]); throw new Error(`Anybody can change ${name} of your ${type}, without asking the ${type}. ${tip}`) }
  }

  /** Something that isn't the learner's, but theirs to use. From now on, it's shown with this name. */
  const called = (object, name) => names.set(object, name)

  return { make, statics, read, refusal, meddle, closed, called }
}

/** A check called something that turned out to be a value. The name, or undefined if that isn't what went wrong. */
export const notAMethod = e => (e instanceof TypeError ? /(\w+) is not a function/.exec(e.message)?.[1] : undefined)

/** For the messages of drivers: values as they were given to a call. */
export const shown = (args, nameOf) => args.map(a => (isObject(a) && !Array.isArray(a) && !isPlain(a) ? nameOf(a) : JSON.stringify(a))).join(', ')
