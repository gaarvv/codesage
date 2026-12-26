// Values that a MongoDB document can hold, besides those that JSON has.
export class MongoError extends Error {
  constructor(message, more = {}) { super(message); Object.assign(this, { name: 'MongoServerError' }, more) }
}

let last = 0
export class ObjectId {
  #hex
  constructor(id) {
    if (id !== undefined && !ObjectId.isValid(id)) throw Object.assign(new Error('input must be a 24 character hex string, 12 byte Uint8Array, or an integer'), { name: 'BSONError' })
    this.#hex = id === undefined ? `69${(last++).toString(16).padStart(22, '0')}` : String(id).toLowerCase()
  }
  static isValid(id) { return id instanceof ObjectId || (typeof id === 'string' && /^[0-9a-f]{24}$/i.test(id)) }
  static createFromHexString(id) { return new ObjectId(id) }
  /** Every run starts from the same number, so that two runs of the same code are equal. */
  static restart() { last = 1 }
  toHexString() { return this.#hex }
  toString() { return this.#hex }
  toJSON() { return this.#hex }
  equals(other) { return other !== null && other !== undefined && String(other).toLowerCase() === this.#hex }
}

const isPlain = v => v !== null && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v))
/** A copy of a document. As in the real one, a field that is undefined isn't stored. */
export function copy(v) {
  if (Array.isArray(v)) return v.map(x => (x === undefined ? null : copy(x)))
  if (v instanceof Date) return new Date(v)
  if (v instanceof RegExp || v instanceof ObjectId) return v
  if (typeof v === 'function' || typeof v === 'symbol') return null
  if (v === null || typeof v !== 'object') return v
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && typeof x !== 'function').map(([k, x]) => [k, copy(x)]))
}
/** MongoDB shows the _id first. */
export const idFirst = doc => (isPlain(doc) && '_id' in doc && Object.keys(doc)[0] !== '_id' ? { _id: doc._id, ...doc } : doc)

/** For showing on the page, and for comparing: only what can be sent to it. */
export function shown(v) {
  if (v instanceof ObjectId) return v.toString()
  if (v instanceof Date || v instanceof RegExp || v === null || typeof v !== 'object') return typeof v === 'function' ? String(v) : v
  if (Array.isArray(v)) return v.map(shown)
  return Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x !== 'function').map(([k, x]) => [k, shown(x)]))
}

/** What MongoDB calls the type of a value. */
export function bsonType(v) {
  if (v === undefined) return 'missing'
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  if (v instanceof Date) return 'date'
  if (v instanceof ObjectId) return 'objectId'
  if (v instanceof RegExp) return 'regex'
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2 ** 31 ? 'int' : 'double'
  if (typeof v === 'bigint') return 'long'
  return { string: 'string', boolean: 'bool' }[typeof v] ?? 'object'
}
export const isNumber = v => typeof v === 'number' || typeof v === 'bigint'

/** The value at a path such as 'home.city'. Goes into lists by their number only. */
export const at = (doc, path) => path.split('.').reduce((v, part) => (v === null || v === undefined ? undefined : v[part]), doc)
/** All values that a filter or an index sees at a path: lists are looked into. */
export function seenAt(doc, path) {
  let now = [doc]
  for (const part of path.split('.')) now = now.flatMap(v => (Array.isArray(v) && !/^\d+$/.test(part) ? v : [v])).map(v => (v === null || typeof v !== 'object' ? undefined : v[part]))
  return now.flatMap(v => (Array.isArray(v) && v.length ? v : [v]))
}

/** Are these the same value? For documents, the order of the fields counts. A missing value equals null. */
export function same(a, b) {
  if (a === undefined || a === null) return b === undefined || b === null
  if (a === b) return true
  if (b === undefined || b === null || bsonKind(a) !== bsonKind(b)) return false
  if (a instanceof Date) return +a === +b
  if (a instanceof ObjectId || a instanceof RegExp) return String(a) === String(b)
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (typeof a !== 'object') return isNumber(a) && Number(a) === Number(b)
  const [x, y] = [Object.keys(a), Object.keys(b)]
  return x.length === y.length && x.every((k, i) => k === y[i] && same(a[k], b[k]))
}

// Values of different types have an order too: nothing, numbers, texts, documents, lists, ids, true and false, dates.
const KINDS = { missing: 1, null: 1, int: 2, long: 2, double: 2, string: 3, object: 4, array: 5, objectId: 7, bool: 8, date: 9, regex: 11 }
const bsonKind = v => (Array.isArray(v) && !v.length ? 5 : KINDS[bsonType(v)])
export function compareValues(a, b) {
  // An empty list, looked into, comes even before nothing.
  const none = v => Array.isArray(v) && !v.length
  if (none(a) || none(b)) return none(b) - none(a)
  const kind = bsonKind(a) - bsonKind(b)
  if (kind) return kind
  if (a === null || a === undefined) return 0
  if (Array.isArray(a)) { for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = compareValues(a[i], b[i]); if (c) return c } return a.length - b.length }
  if (bsonKind(a) === 4) {
    const [x, y] = [Object.entries(a), Object.entries(b)]
    for (let i = 0; i < Math.min(x.length, y.length); i++) { const c = bsonKind(x[i][1]) - bsonKind(y[i][1]) || compareValues(x[i][0], y[i][0]) || compareValues(x[i][1], y[i][1]); if (c) return c }
    return x.length - y.length
  }
  const [x, y] = a instanceof Date ? [+a, +b] : typeof a === 'object' ? [String(a), String(b)] : [a, b]
  return x < y ? -1 : x > y ? 1 : 0
}
