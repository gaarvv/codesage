// MongoDB's query language running on in-memory documents (mingo), behind a
// small `db` object that behaves like the Mongo shell.
import * as mingo from 'mingo'
import { updateMany, updateOne } from 'mingo/updater'
import { seedCollections } from '../content/railway.js'
import { checkRules, compareDocs } from './compare.js'

const clone = v => structuredClone(v)

function assertPlain(value, what) {
  if (value === null || typeof value !== 'object') throw new TypeError(`${what} must be an object, like { status: 'arrived' }`)
}

class Cursor {
  constructor(docs, filter, projection, options) {
    this.inner = mingo.find(docs, filter, projection, options)
  }
  sort(spec) { assertPlain(spec, 'sort()'); this.inner.sort(spec); return this }
  limit(n) { this.inner.limit(n); return this }
  skip(n) { this.inner.skip(n); return this }
  toArray() { return clone(this.inner.all()) }
  map(fn) { return this.toArray().map(fn) }
  forEach(fn) { this.toArray().forEach(fn) }
  count() { return this.toArray().length }
}

class Collection {
  constructor(name, store) {
    this.name = name
    this.store = store
    this.options = { collectionResolver: other => store[other] ?? [] }
  }
  get docs() { return (this.store[this.name] ??= []) }
  find(filter = {}, projection = {}) {
    assertPlain(filter, 'The filter')
    return new Cursor(this.docs, filter, projection, this.options)
  }
  findOne(filter = {}, projection = {}) { return this.find(filter, projection).limit(1).toArray()[0] ?? null }
  aggregate(pipeline = []) {
    if (!Array.isArray(pipeline)) throw new TypeError('aggregate() takes a list of stages: [ { $match: … }, { $group: … } ]')
    return clone(mingo.aggregate(clone(this.docs), pipeline, this.options))
  }
  countDocuments(filter = {}) { return this.find(filter).count() }
  distinct(field) {
    return this.aggregate([{ $unwind: `$${field}` }, { $group: { _id: `$${field}` } }]).map(d => d._id)
  }
  insertOne(doc) {
    assertPlain(doc, 'The document')
    const _id = doc._id ?? `id-${this.docs.length + 1}`
    if (this.docs.some(d => d._id === _id)) throw new Error(`Duplicate key: a document with _id ${_id} already exists in ${this.name}`)
    this.docs.push(clone({ _id, ...doc }))
    return { acknowledged: true, insertedId: _id }
  }
  insertMany(docs) {
    if (!Array.isArray(docs)) throw new TypeError('insertMany() takes a list of documents')
    return { acknowledged: true, insertedIds: docs.map(d => this.insertOne(d).insertedId) }
  }
  #update(run, filter, change, options = {}) {
    assertPlain(filter, 'The filter')
    assertPlain(change, 'The update')
    if (!Array.isArray(change) && !Object.keys(change).every(k => k.startsWith('$'))) {
      throw new Error('An update needs an operator such as $set, $inc or $push')
    }
    const { matchedCount, modifiedCount } = run(this.docs, filter, change, {}, this.options)
    if (matchedCount === 0 && options.upsert) {
      const { insertedId } = this.insertOne(filter)
      updateOne(this.docs, { _id: insertedId }, change, {}, this.options)
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedId: insertedId }
    }
    return { acknowledged: true, matchedCount, modifiedCount }
  }
  updateOne(filter, change, options) { return this.#update(updateOne, filter, change, options) }
  updateMany(filter, change, options) { return this.#update(updateMany, filter, change, options) }
  deleteOne(filter) { return this.#remove(this.find(filter).limit(1).toArray()) }
  deleteMany(filter) { return this.#remove(this.find(filter).toArray()) }
  #remove(found) {
    const ids = new Set(found.map(d => d._id))
    this.store[this.name] = this.docs.filter(d => !ids.has(d._id))
    return { acknowledged: true, deletedCount: ids.size }
  }
}

function shell() {
  const store = seedCollections()
  return new Proxy({}, {
    get: (_, name) => (typeof name === 'string' ? new Collection(name, store) : undefined),
  })
}

function evaluate(db, code) {
  const before = globalThis.db
  globalThis.db = db
  try {
    // Indirect eval returns the value of the last line, as the Mongo shell does.
    const value = (0, eval)(`'use strict';\n${code}`)
    return value instanceof Cursor ? value.toArray() : value instanceof Collection ? value.find().toArray() : value
  } finally {
    globalThis.db = before
  }
}

const explain = e => ({ message: `${e.name === 'Error' ? '' : `${e.name}: `}${e.message}`, hint: null })
const plain = v => (v === undefined ? undefined : clone(v))

export const warm = async () => true

export async function run({ code }) {
  try {
    return { docs: plain(evaluate(shell(), code)) }
  } catch (e) {
    return { error: explain(e) }
  }
}

export async function grade({ level, code }) {
  const attempt = source => {
    const db = shell()
    const value = evaluate(db, source)
    return level.verify ? evaluate(db, level.verify) : value
  }
  let mine
  try {
    mine = plain(attempt(code))
  } catch (e) {
    return { ok: false, error: explain(e) }
  }
  const expected = plain(attempt(level.solution))
  const result = compareDocs(mine, expected, level.ordered)
  const verdict = result.ok ? checkRules(code, level.rules) : result
  return { ok: verdict.ok, message: verdict.message ?? null, docs: mine, expected }
}
