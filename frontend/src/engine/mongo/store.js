// A MongoDB in memory: collections with their documents, rules and indexes.
// The shell and the driver are two ways to talk to it.
import { sameDeep } from '../node/testing.js'
import { aggregate, change, find, matches, sortDocs } from './language.js'
import { problems } from './schema.js'
import { at, bsonType, compareValues, copy, idFirst, isNumber, MongoError, ObjectId, same, seenAt } from './values.js'

const DATABASE = 'app'
const show = v => (v === undefined || v === null ? 'null' : v instanceof ObjectId ? `ObjectId('${v}')` : v instanceof Date ? `new Date(${+v})` : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'string' ? `"${v}"` : String(v))
const isDoc = v => bsonType(v) === 'object'
const needDoc = (v, what) => { if (!isDoc(v)) throw new TypeError(`${what} must be an object, like { status: 'arrived' }${v === undefined ? '. It’s undefined' : ''}`) }
const NAMES = { inc: 'increment', mul: 'multiply' }

export function createStore(seed = {}) {
  const collections = new Map()
  /** What was asked, for checks that look at how much was read. */
  const log = []
  const open = name => {
    if (!collections.has(name)) collections.set(name, { name, docs: [], indexes: [{ v: 2, key: { _id: 1 }, name: '_id_' }], validator: null })
    return collections.get(name)
  }
  const docsOf = name => collections.get(name)?.docs ?? []
  for (const [name, docs] of Object.entries(seed)) open(name).docs = docs.map(copy)

  // ---- Rules ----
  const folded = (v, index) => (index.collation?.strength <= 2 && typeof v === 'string' ? v.toLowerCase() : v)
  const covers = (index, doc) => !index.partialFilterExpression || matches(index.partialFilterExpression)(doc)
  const keysIn = (index, doc) => {
    const parts = Object.keys(index.key).map(path => [...new Set(seenAt(doc, path).map(v => folded(v === undefined ? null : v, index)))])
    return parts.reduce((all, values) => all.flatMap(k => values.map(v => [...k, v])), [[]])
  }
  function mustBeUnique(c, doc, others) {
    for (const index of c.indexes.filter(i => i.unique || i.name === '_id_')) {
      if (!covers(index, doc) || (index.sparse && Object.keys(index.key).every(p => at(doc, p) === undefined))) continue
      for (const key of keysIn(index, doc)) {
        const twin = others.find(o => covers(index, o) && !(index.sparse && Object.keys(index.key).every(p => at(o, p) === undefined)) && keysIn(index, o).some(k => k.every((v, i) => same(v, key[i]))))
        if (!twin) continue
        const pairs = Object.keys(index.key).map((path, i) => [path, key[i]])
        throw new MongoError(`E11000 duplicate key error collection: ${DATABASE}.${c.name} index: ${index.name} dup key: { ${pairs.map(([p, v]) => `${p}: ${show(v)}`).join(', ')} }`, { code: 11000, keyPattern: index.key, keyValue: Object.fromEntries(pairs) })
      }
    }
  }
  function mustFit(c, doc) {
    if (!c.validator || matches(c.validator)(doc)) return
    const { $jsonSchema: schema } = c.validator
    const details = schema ? problems(schema, doc) : ['It doesn’t fit the rules of the collection']
    throw new MongoError('Document failed validation', { code: 121, errInfo: { failingDocumentId: doc._id, details: { problems: details } }, hint: `${details.join('. ')}.` })
  }
  const checkFilter = filter => {
    needDoc(filter, 'The filter')
    for (const [k, v] of Object.entries(filter)) if (v === undefined) throw new MongoError(`The filter asks for ${k}: undefined. Is the value missing?`)
    matches(filter)
  }

  // ---- Reading ----
  /** Which index helps with this filter and this order, and how many documents have to be read. */
  function plan(name, filter = {}, sort = {}, { limit = 0, skip = 0 } = {}) {
    const c = open(name)
    const parts = { ...filter, ...Object.assign({}, ...(filter.$and ?? [])) }
    /** How well an index on this field helps. A text that may be anywhere in the field means going through the whole index. */
    const kindOf = path => {
      const v = parts[path]
      if (v === undefined) return null
      const like = v instanceof RegExp ? [v.source, v.flags] : typeof v?.$regex === 'string' ? [v.$regex, v.$options ?? ''] : v?.$regex instanceof RegExp ? [v.$regex.source, v.$options ?? v.$regex.flags] : null
      if (like) return /^\^[\w\s-]/.test(like[0]) && !like[1].includes('i') ? 'range' : 'whole'
      if (!isDoc(v) || !Object.keys(v).some(k => k.startsWith('$'))) return 'equal'
      const has = (...names) => Object.keys(v).some(k => names.includes(k))
      return has('$eq') ? 'equal' : has('$in') ? 'several' : has('$gt', '$gte', '$lt', '$lte', '$elemMatch', '$all') ? 'range' : null
    }
    const order = Object.entries(sort ?? {})
    const choices = c.indexes.map(index => {
      // A partial index only helps if the filter asks for what's in it, and one with a collation needs the same in the query.
      if (index.partialFilterExpression && !Object.entries(index.partialFilterExpression).every(([k, v]) => sameDeep(parts[k], v) || (isDoc(v) && v.$type && kindOf(k) === 'equal' && [v.$type].flat().includes(bsonType(parts[k]))) || (isDoc(v) && v.$exists === true && kindOf(k)))) return null
      if (index.collation || (index.sparse && !kindOf(Object.keys(index.key)[0]))) return null
      const paths = Object.keys(index.key)
      const used = []
      let i = 0
      while (i < paths.length && ['equal', 'several'].includes(kindOf(paths[i]))) used.push(paths[i++])
      const rest = Object.entries(index.key).slice(i)
      const open = order.filter(([p]) => kindOf(p) !== 'equal')
      const fits = way => open.every(([p, d], n) => rest[n]?.[0] === p && rest[n][1] * way === d)
      const sorted = order.length > 0 && !used.some(p => kindOf(p) === 'several') && (fits(1) || fits(-1))
      const whole = i === 0 && kindOf(paths[0]) === 'whole'
      if (i < paths.length && ['range', 'whole'].includes(kindOf(paths[i]))) used.push(paths[i])
      if (!used.length && !sorted) return null
      return { index, used, sorted, whole }
    }).filter(Boolean).sort((a, b) => a.whole - b.whole || b.used.length - a.used.length || b.sorted - a.sorted || Object.keys(a.index.key).length - Object.keys(b.index.key).length)
    const best = choices[0]
    const reach = best ? find(c.docs, Object.fromEntries(best.used.map(p => [p, parts[p]]))) : c.docs
    // With a limit, the search stops as soon as it has enough. Sorting afterwards needs all of them.
    const enough = limit && !(order.length && !best?.sorted) ? Math.abs(limit) + skip : Infinity
    const inOrder = best ? sortDocs(reach, best.sorted ? sort : best.index.key) : reach
    const wanted = enough === Infinity ? null : matches(filter)
    let read = 0
    for (let got = 0; read < inOrder.length && got < enough; read++) if (wanted?.(inOrder[read])) got++
    // What an index can skip by itself is never fetched.
    if (best && enough !== Infinity && Object.keys(parts).every(p => best.used.includes(p))) read = Math.max(0, read - skip)
    const source = best ? { stage: 'FETCH', inputStage: { stage: 'IXSCAN', keyPattern: best.index.key, indexName: best.index.name } } : { stage: 'COLLSCAN' }
    const found = order.length && !best?.sorted ? { stage: 'SORT', sortPattern: sort, inputStage: source } : limit ? { stage: 'LIMIT', limitAmount: Math.abs(limit), inputStage: source } : source
    return { stage: found, read, keys: !best ? 0 : best.whole ? c.docs.length : read }
  }
  const note = (op, name, filter, sort, options) => { log.push({ op, collection: name, ...(collections.has(name) && docsOf(name).length ? plan(name, filter, sort, options) : { read: 0 }) }) }

  function read(name, filter = {}, options = {}) {
    checkFilter(filter)
    if (options.skip < 0) throw new MongoError(`BSON field 'skip' value must be >= 0, actual value '${options.skip}'`)
    note('find', name, filter, options.sort, options)
    return find(docsOf(name), filter, options.projection, options).map(copy)
  }
  function flowThrough(name, stages) {
    if (!Array.isArray(stages)) throw new TypeError('aggregate() takes a list of stages: [ { $match: … }, { $group: … } ]')
    const wrong = stages.find(s => !isDoc(s))
    if (stages.length && wrong !== undefined) throw new MongoError('Each element of the \'pipeline\' array must be an object')
    note('aggregate', name, isDoc(stages[0]?.$match) ? stages[0].$match : {}, (stages[0]?.$match ? stages[1] : stages[0])?.$sort)
    for (const { $lookup: l } of stages) if (l?.foreignField && docsOf(l.from).length) log.push({ op: '$lookup', collection: l.from, ...plan(l.from, { [l.foreignField]: 1 }) })
    const [last] = stages.slice(-1)
    const target = last?.$out ?? last?.$merge
    if (!target) return aggregate(docsOf(name).map(copy), stages, docsOf).map(copy)
    const made = aggregate(docsOf(name).map(copy), stages.slice(0, -1), docsOf).map(copy)
    const into = typeof target === 'string' ? target : target.into ?? target.coll
    if (last.$out) { open(into).docs = []; made.forEach(d => insert(into, d)); return [] }
    const on = [target.on ?? '_id'].flat()
    for (const d of made) {
      const old = docsOf(into).find(o => on.every(p => same(at(o, p), at(d, p))))
      if (!old) { if ((target.whenNotMatched ?? 'insert') === 'insert') insert(into, d) } else if (target.whenMatched === 'replace') replace(open(into), old, { ...d, _id: old._id }); else if (target.whenMatched !== 'keepExisting') replace(open(into), old, { ...old, ...d, _id: old._id })
    }
    return []
  }

  // ---- Writing ----
  function insert(name, given) {
    needDoc(given, 'The document')
    const c = open(name)
    const doc = copy(given)
    if (Object.keys(doc).some(k => k.startsWith('$'))) throw new MongoError(`Document can't have $-prefixed field names: ${Object.keys(doc).find(k => k.startsWith('$'))}`)
    const whole = idFirst({ ...doc, _id: doc._id ?? new ObjectId() })
    mustFit(c, whole)
    mustBeUnique(c, whole, c.docs)
    c.docs.push(whole)
    return whole._id
  }
  function replace(c, old, next) {
    if (same(old, next)) return false
    mustFit(c, next)
    mustBeUnique(c, next, c.docs.filter(d => d !== old))
    c.docs[c.docs.indexOf(old)] = next
    return true
  }
  /** New fields come at the end, in the order of the alphabet. */
  const settled = (old, next) => idFirst(Object.fromEntries([...Object.keys(old).filter(k => k in next), ...Object.keys(next).filter(k => !(k in old)).sort()].map(k => [k, next[k]])))

  function checkUpdate(update, { replacing } = {}) {
    if (Array.isArray(update)) return
    needDoc(update, 'The update')
    const keys = Object.keys(update)
    if (!replacing && (!keys.length || !keys.every(k => k.startsWith('$')))) throw new MongoError('An update needs an operator such as $set, $inc or $push')
    // Two operators can't change the same field, nor one inside of it.
    const paths = keys.flatMap(k => (isDoc(update[k]) ? Object.keys(update[k]) : []))
    paths.forEach((p, i) => { const q = paths.find((x, n) => n < i && (x === p || p.startsWith(`${x}.`) || x.startsWith(`${p}.`))); if (q) throw new MongoError(`Updating the path '${p}' would create a conflict at '${q.length < p.length ? q : p}'`, { code: 40 }) })
  }
  /** The document after the update. */
  function changed(doc, filter, update, options, fresh) {
    if (Array.isArray(update)) return idFirst(change(copy(doc), {}, update))
    const { $setOnInsert, ...rest } = update
    const all = fresh && $setOnInsert ? { ...rest, $set: { ...$setOnInsert, ...rest.$set } } : rest
    const about = `{_id: ${show(doc._id)}}`
    for (const op of ['$inc', '$mul']) for (const [p, by] of Object.entries(all[op] ?? {})) {
      const had = at(doc, p)
      if (!isNumber(by)) throw new MongoError(`Cannot ${NAMES[op.slice(1)]} with non-numeric argument: {${p}: ${show(by)}}`, { code: 14 })
      if (had !== undefined && !isNumber(had) && !p.includes('$')) throw new MongoError(`Cannot apply ${op} to a value of non-numeric type. ${about} has the field '${p.split('.').pop()}' of non-numeric type ${bsonType(had)}`, { code: 14 })
    }
    for (const op of ['$push', '$addToSet', '$pull', '$pop']) for (const p of Object.keys(all[op] ?? {})) {
      const had = at(doc, p)
      if (had !== undefined && !Array.isArray(had) && !p.includes('$')) throw new MongoError(op === '$push' ? `The field '${p}' must be an array but is of type ${bsonType(had)} in document ${about}` : `Cannot apply ${op} to a non-array field. Field named '${p}' has non-array type ${bsonType(had)}`, { code: 2 })
    }
    const steps = Object.fromEntries(Object.entries(all).filter(([, v]) => isDoc(v) && Object.keys(v).length))
    return Object.keys(steps).length ? settled(doc, change(copy(doc), fresh ? {} : filter, steps, options.arrayFilters)) : copy(doc)
  }
  /** A new document has what the filter asked for. */
  function fromFilter(filter) {
    const doc = {}
    const put = (path, value) => { const parts = path.split('.'); let box = doc; for (const p of parts.slice(0, -1)) box = box[p] ??= {}; box[parts.at(-1)] = copy(value) }
    for (const [k, v] of Object.entries(filter)) {
      if (k === '$and') v.forEach(part => Object.assign(doc, fromFilter(part)))
      else if (!k.startsWith('$')) { if (isDoc(v) && Object.keys(v).some(x => x.startsWith('$'))) { if ('$eq' in v) put(k, v.$eq) } else if (!(v instanceof RegExp)) put(k, v) }
    }
    return doc
  }
  /** Updates or replaces, and says what happened. `before` and `after` are for findOneAndUpdate. */
  function update(name, filter, how, options = {}) {
    checkFilter(filter)
    checkUpdate(how, options)
    const c = open(name)
    note('update', name, filter)
    const found = find(c.docs, filter, undefined, { sort: options.sort })
    // `find` may give back copies, so go by the _id.
    const targets = (options.many ? found : found.slice(0, 1)).map(f => c.docs.find(d => same(d._id, f._id)))
    let modified = 0
    let before = null
    let after = null
    for (const old of targets) {
      const next = options.replacing ? idFirst({ ...copy(how), _id: old._id }) : changed(old, filter, how, options, false)
      if (!same(next._id, old._id)) throw new MongoError('Performing an update on the path \'_id\' would modify the immutable field \'_id\'', { code: 66 })
      before = old
      if (replace(c, old, next)) modified++
      after = next
    }
    let upsertedId = null
    if (!targets.length && options.upsert) {
      const start = fromFilter(filter)
      const next = options.replacing ? { ...start, ...copy(how) } : changed(start, filter, how, options, true)
      upsertedId = insert(name, next)
      after = c.docs.at(-1)
    }
    return { matchedCount: targets.length, modifiedCount: modified, upsertedId, before: before && copy(before), after: after && copy(after) }
  }
  function remove(name, filter, { many, sort } = {}) {
    checkFilter(filter)
    note('delete', name, filter)
    const c = open(name)
    const found = find(c.docs, filter, undefined, { sort })
    const gone = many ? found : found.slice(0, 1)
    c.docs = c.docs.filter(d => !gone.some(g => same(g._id, d._id)))
    return { deletedCount: gone.length, before: gone[0] ? copy(gone[0]) : null }
  }
  function distinct(name, field, filter = {}) {
    if (typeof field !== 'string') throw new TypeError('distinct() first wants the name of a field, as a text')
    checkFilter(filter)
    note('distinct', name, filter)
    const values = []
    for (const doc of find(docsOf(name), filter)) for (const v of seenAt(doc, field)) if (v !== undefined && !(Array.isArray(v) && !v.length) && !values.some(x => same(x, v))) values.push(copy(v))
    return values.sort(compareValues)
  }

  // ---- Looking after it ----
  function createIndex(name, key, options = {}) {
    needDoc(key, 'The fields of the index')
    const c = open(name)
    for (const [p, way] of Object.entries(key)) if (![1, -1, 'text', 'hashed', '2dsphere'].includes(way)) throw new MongoError(`Values in v:2 index key pattern cannot be ${way === 0 ? '0' : `of type ${bsonType(way)}`}. Only numbers > 0, numbers < 0, and strings are allowed. (${p})`, { code: 67 })
    const index = { v: 2, key: { ...key }, name: options.name ?? Object.entries(key).map(p => p.join('_')).join('_'), ...options }
    const known = c.indexes.find(i => i.name === index.name || sameDeep(i.key, index.key))
    if (known) {
      if (sameDeep(known, index)) return index.name
      throw new MongoError(known.name === index.name ? `An existing index has the same name as the requested index. When index names are not specified, they are auto generated and can cause conflicts. Requested index: ${JSON.stringify(index)}, existing index: ${JSON.stringify(known)}` : `Index already exists with a different name: ${known.name}`, { code: known.name === index.name ? 86 : 85 })
    }
    if (index.unique) c.docs.forEach((d, i) => mustBeUnique({ ...c, indexes: [index] }, d, c.docs.slice(0, i)))
    c.indexes.push(index)
    return index.name
  }
  function dropIndex(name, which) {
    const c = open(name)
    const index = c.indexes.find(i => i.name === which || sameDeep(i.key, which))
    if (!index) throw new MongoError(`index not found with name [${typeof which === 'string' ? which : JSON.stringify(which)}]`, { code: 27 })
    c.indexes = c.indexes.filter(i => i !== index)
  }
  const rules = validator => { if (validator) { needDoc(validator, 'The validator'); matches(validator); if (validator.$jsonSchema) problems(validator.$jsonSchema, {}) } return validator ?? null }
  function createCollection(name, { validator } = {}) {
    if (collections.has(name)) {
      if (sameDeep(collections.get(name).validator, validator ?? null)) return
      throw new MongoError(`namespace ${DATABASE}.${name} already exists, but with different options`, { code: 48 })
    }
    const checked = rules(validator)
    open(name).validator = checked
  }
  function command(order) {
    needDoc(order, 'The command')
    if (order.ping) return { ok: 1 }
    if (!order.collMod) throw new MongoError(`no such command: '${Object.keys(order)[0]}'`, { code: 59 })
    if (!collections.has(order.collMod)) throw new MongoError(`ns does not exist: ${DATABASE}.${order.collMod}`, { code: 26 })
    if ('validator' in order) open(order.collMod).validator = rules(order.validator)
    return { ok: 1 }
  }
  const explain = (name, filter, options, returned) => {
    const p = plan(name, filter, options.sort, options)
    return { queryPlanner: { namespace: `${DATABASE}.${name}`, winningPlan: p.stage }, executionStats: { executionSuccess: true, nReturned: returned, totalKeysExamined: p.keys, totalDocsExamined: p.read } }
  }
  return {
    log, find: read, aggregate: flowThrough, insert, update, remove, distinct, createIndex, dropIndex, createCollection, command, explain, plan,
    count: (name, filter = {}) => { checkFilter(filter); note('count', name, filter); return find(docsOf(name), filter).length },
    indexes: name => copy(open(name).indexes), names: () => [...collections.keys()].sort(),
    info: name => ({ name, type: 'collection', options: open(name).validator ? { validator: open(name).validator } : {} }),
    drop: name => collections.delete(name), project: (doc, projection) => find([doc], {}, projection)[0], all: name => docsOf(name).map(copy),
  }
}
