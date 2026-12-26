// The `mongodb` package of Node.js, on top of the MongoDB in memory. Every answer
// takes a moment, so two calls at the same time really get in each other's way.
import { ObjectId } from './values.js'

const later = () => new Promise(resolve => { setTimeout(resolve, 0) })
const WAYS = { asc: 1, ascending: 1, 1: 1, desc: -1, descending: -1, '-1': -1 }
const order = spec => {
  const list = typeof spec === 'string' ? [[spec, 1]] : Array.isArray(spec) ? spec.map(p => [p].flat()) : Object.entries(spec ?? {})
  return Object.fromEntries(list.map(([p, way = 1]) => [p, WAYS[way] ?? way]))
}
/** The driver sends undefined as null. So a filter with a missing value finds documents without one! */
const nulls = v => {
  if (v === undefined) return null
  if (Array.isArray(v)) return v.map(nulls)
  if (v === null || typeof v !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(v))) return v
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, nulls(x)]))
}
const invalid = message => { throw Object.assign(new Error(message), { name: 'MongoInvalidArgumentError' }) }
const wholeNumber = (n, what) => { if (typeof n !== 'number') invalid(`Operation "${what}" requires an integer`); return n }

class Cursor {
  #run
  #made = null
  #maps = []
  constructor(run) { this.#run = run }
  async #list() { if (!this.#made) { const all = this.#run(); await later(); this.#made = this.#maps.reduce((list, fn) => list.map(fn), all) } return this.#made }
  map(fn) { this.#maps.push(fn); return this }
  async toArray() { return (await this.#list()).splice(0) }
  async next() { return (await this.#list()).shift() ?? null }
  async hasNext() { return (await this.#list()).length > 0 }
  async tryNext() { return this.next() }
  async forEach(fn) { for (const doc of await this.toArray()) fn(doc) }
  async close() {}
  async* [Symbol.asyncIterator]() { for (const doc of await this.toArray()) yield doc }
}
class FindCursor extends Cursor {
  constructor(store, name, filter, options) {
    super(() => store.find(name, nulls(filter), options))
    Object.assign(this, {
      sort(spec, way = 1) { options.sort = order(typeof spec === 'string' ? { [spec]: way } : spec); return this },
      limit(n) { options.limit = wholeNumber(n, 'limit'); return this },
      skip(n) { options.skip = wholeNumber(n, 'skip'); return this },
      project(p) { options.projection = p; return this },
      collation(c) { options.collation = c; return this },
      async explain() { await later(); return store.explain(name, nulls(filter), options.sort, store.find(name, nulls(filter), options).length) },
    })
  }
}
export const isCursor = v => v instanceof Cursor

class Collection {
  #store
  constructor(store, name) { this.#store = store; this.collectionName = name }
  /** Does it now, and answers a moment later. */
  async #ask(work) { const answer = work(this.#store, this.collectionName); await later(); return answer }
  find(filter = {}, options = {}) { return new FindCursor(this.#store, this.collectionName, filter, { ...options, sort: order(options.sort) }) }
  aggregate(stages = []) { const { collectionName: name } = this; return new Cursor(() => this.#store.aggregate(name, nulls(stages))) }
  findOne(filter = {}, options = {}) { return this.#ask((s, n) => s.find(n, nulls(filter), { ...options, sort: order(options.sort), limit: 1 })[0] ?? null) }
  countDocuments(filter = {}) { return this.#ask((s, n) => s.count(n, nulls(filter))) }
  estimatedDocumentCount() { return this.#ask((s, n) => s.count(n, {})) }
  distinct(field, filter = {}) { return this.#ask((s, n) => s.distinct(n, field, nulls(filter))) }
  // Like the real one, this puts the new _id into the object it was given.
  #add(s, n, doc) { const id = doc?._id ?? new ObjectId(); s.insert(n, nulls({ ...doc, _id: id })); if (doc._id === undefined) doc._id = id; return id }
  insertOne(doc) { return this.#ask((s, n) => ({ acknowledged: true, insertedId: this.#add(s, n, needed(doc)) })) }
  insertMany(docs) {
    if (!Array.isArray(docs)) invalid('Argument "docs" must be an array of documents')
    if (!docs.length) invalid('Invalid BulkOperation, Batch cannot be empty')
    return this.#ask((s, n) => { const insertedIds = Object.fromEntries(docs.map((d, i) => [i, this.#add(s, n, needed(d))])); return { acknowledged: true, insertedCount: docs.length, insertedIds } })
  }
  #change(filter, how, options) { return this.#ask((s, n) => { const { matchedCount, modifiedCount, upsertedId } = s.update(n, nulls(filter), nulls(how), options); return { acknowledged: true, modifiedCount, upsertedId, upsertedCount: upsertedId === null ? 0 : 1, matchedCount } }) }
  updateOne(filter, how, options = {}) { return this.#change(filter, how, options) }
  updateMany(filter, how, options = {}) { return this.#change(filter, how, { ...options, many: true }) }
  replaceOne(filter, doc, options = {}) { if (Object.keys(doc ?? {})[0]?.startsWith('$')) invalid('Replacement document must not contain atomic operators'); return this.#change(filter, doc, { ...options, replacing: true }) }
  findOneAndUpdate(filter, how, options = {}) { return this.#ask((s, n) => { const r = s.update(n, nulls(filter), nulls(how), { ...options, sort: order(options.sort) }); const doc = options.returnDocument === 'after' ? r.after : r.before; return doc && options.projection ? s.project(doc, options.projection) : doc }) }
  findOneAndReplace(filter, doc, options = {}) { return this.#ask((s, n) => { const r = s.update(n, nulls(filter), nulls(doc), { ...options, replacing: true }); return options.returnDocument === 'after' ? r.after : r.before }) }
  findOneAndDelete(filter, options = {}) { return this.#ask((s, n) => s.remove(n, nulls(filter), options).before) }
  deleteOne(filter = {}) { return this.#ask((s, n) => ({ acknowledged: true, deletedCount: s.remove(n, nulls(filter)).deletedCount })) }
  deleteMany(filter = {}) { return this.#ask((s, n) => ({ acknowledged: true, deletedCount: s.remove(n, nulls(filter), { many: true }).deletedCount })) }
  createIndex(key, options = {}) { return this.#ask((s, n) => s.createIndex(n, order(key), options)) }
  createIndexes(list) { return this.#ask((s, n) => list.map(({ key, ...options }) => s.createIndex(n, order(key), options))) }
  indexes() { return this.#ask((s, n) => s.indexes(n)) }
  listIndexes() { return new Cursor(() => this.#store.indexes(this.collectionName)) }
  dropIndex(which) { return this.#ask((s, n) => s.dropIndex(n, which)) }
  drop() { return this.#ask((s, n) => s.drop(n)) }
}
const needed = doc => (doc === null || typeof doc !== 'object' ? invalid('The document must be an object') : doc)

export function driver(store) {
  const db = {
    databaseName: 'app',
    collection: name => { if (typeof name !== 'string' || !name) throw new TypeError('Collection name must be a String'); return new Collection(store, name) },
    async createCollection(name, options) { store.createCollection(name, options); await later(); return new Collection(store, name) },
    async command(order) { const answer = store.command(order); await later(); return answer },
    listCollections: (filter = {}) => new Cursor(() => store.names().map(store.info).filter(c => Object.entries(filter).every(([k, v]) => c[k] === v))),
    async collections() { await later(); return store.names().map(n => new Collection(store, n)) },
    async dropCollection(name) { await later(); return store.drop(name) },
  }
  // db.trips works in the shell, but not in Node.js. That's the most common slip.
  return new Proxy(db, { get: (own, name) => { if (name in own || typeof name !== 'string' || ['then', 'toJSON', 'constructor'].includes(name)) return own[name]; throw new TypeError(`db.${name} only works in the shell. In Node.js, write db.collection('${name}')`) } })
}
export { ObjectId }
