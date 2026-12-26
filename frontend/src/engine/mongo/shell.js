// The `db` of the MongoDB shell. Every answer is there at once, without await.
import { ObjectId } from './values.js'

export class Cursor {
  constructor(store, name, filter, projection) { Object.assign(this, { store, name, filter, options: { projection } }) }
  sort(spec) { if (spec === null || typeof spec !== 'object') throw new TypeError('sort() must be an object, like { points: -1 }'); this.options.sort = spec; return this }
  limit(n) { this.options.limit = n; return this }
  skip(n) { this.options.skip = n; return this }
  projection(p) { this.options.projection = p; return this }
  collation(c) { this.options.collation = c; return this }
  toArray() { return this.store.find(this.name, this.filter, this.options) }
  map(fn) { return this.toArray().map(fn) }
  forEach(fn) { this.toArray().forEach(fn) }
  count() { return this.store.count(this.name, this.filter) }
  explain() { return this.store.explain(this.name, this.filter, this.options.sort, this.toArray().length) }
}

export class Collection {
  constructor(store, name) { this.store = store; this.name = name }
  find(filter = {}, projection) { return new Cursor(this.store, this.name, filter, projection) }
  findOne(filter = {}, projection) { return this.find(filter, projection).limit(1).toArray()[0] ?? null }
  aggregate(...stages) { return this.store.aggregate(this.name, Array.isArray(stages[0]) || stages.length < 2 ? stages[0] ?? [] : stages) }
  countDocuments(filter = {}) { return this.store.count(this.name, filter) }
  distinct(field, filter = {}) { return this.store.distinct(this.name, field, filter) }
  insertOne(doc) { return { acknowledged: true, insertedId: this.store.insert(this.name, doc) } }
  insertMany(docs) {
    if (!Array.isArray(docs)) throw new TypeError('insertMany() takes a list of documents')
    return { acknowledged: true, insertedIds: Object.fromEntries(docs.map((d, i) => [i, this.store.insert(this.name, d)])) }
  }
  #change(filter, how, options) {
    const { matchedCount, modifiedCount, upsertedId } = this.store.update(this.name, filter, how, options)
    return { acknowledged: true, insertedId: upsertedId, matchedCount, modifiedCount, upsertedCount: upsertedId === null ? 0 : 1 }
  }
  updateOne(filter, how, options) { return this.#change(filter, how, options) }
  updateMany(filter, how, options) { return this.#change(filter, how, { ...options, many: true }) }
  replaceOne(filter, doc, options) { return this.#change(filter, doc, { ...options, replacing: true }) }
  findOneAndUpdate(filter, how, options = {}) { const r = this.store.update(this.name, filter, how, options); return options.returnDocument === 'after' || options.returnNewDocument ? r.after : r.before }
  findOneAndDelete(filter, options) { return this.store.remove(this.name, filter, options).before }
  deleteOne(filter) { return { acknowledged: true, deletedCount: this.store.remove(this.name, filter).deletedCount } }
  deleteMany(filter) { return { acknowledged: true, deletedCount: this.store.remove(this.name, filter, { many: true }).deletedCount } }
  createIndex(key, options) { return this.store.createIndex(this.name, key, options) }
  getIndexes() { return this.store.indexes(this.name) }
  dropIndex(which) { this.store.dropIndex(this.name, which); return { ok: 1 } }
  drop() { return this.store.drop(this.name) }
}

export function shell(store) {
  const own = {
    createCollection: (name, options) => { store.createCollection(name, options); return { ok: 1 } },
    runCommand: order => store.command(order),
    getCollection: name => new Collection(store, name),
    getCollectionNames: () => store.names(),
  }
  return new Proxy(own, { get: (_, name) => (typeof name !== 'string' ? undefined : name in own ? own[name] : new Collection(store, name)) })
}
/** What the shell knows besides db. */
export const GLOBALS = { ObjectId: Object.assign(id => new ObjectId(id), { isValid: ObjectId.isValid }), ISODate: text => (text ? new Date(text) : new Date()) }

