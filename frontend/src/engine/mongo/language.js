// MongoDB's query language (mingo), with the answers put right in which it
// differs from the real one. `npm run check:mongo` compares the two.
import { Aggregator } from 'mingo/aggregator'
import { Context, evalExpr } from 'mingo/core'
import { Lazy } from 'mingo/lazy'
import * as accumulator from 'mingo/operators/accumulator'
import * as expression from 'mingo/operators/expression'
import * as pipeline from 'mingo/operators/pipeline'
import * as projection from 'mingo/operators/projection'
import * as query from 'mingo/operators/query'
import * as window from 'mingo/operators/window'
import { Query } from 'mingo/query'
import * as updater from 'mingo/updater'
import { problems } from './schema.js'
import { at, bsonType, compareValues, idFirst, isNumber, MongoError, same, seenAt } from './values.js'

const nothing = v => v === null || v === undefined
const isDoc = v => bsonType(v) === 'object'
const refuse = (message, code) => { throw new MongoError(message, { code }) }
/** Stages work one after another. This one only starts when its first result is asked for. */
const lazily = make => { let list; return Lazy(() => { list ??= make()[Symbol.iterator](); return list.next() }) }

// ---- Order ----
/** Lists sort by their smallest item, or by their largest one when it's the other way round. */
const sortKey = (doc, path, way, fold) => seenAt(doc, path).map(v => (fold && typeof v === 'string' ? v.toLowerCase() : v)).reduce((best, v) => (compareValues(v, best) * way < 0 ? v : best))
export function sortDocs(docs, spec, collation) {
  const order = Object.entries(spec)
  for (const [p, way] of order) if (way !== 1 && way !== -1 && !isDoc(way)) refuse(`$sort key ordering must be 1 (for ascending) or -1 (for descending), but ${p} has ${JSON.stringify(way)}`, 15975)
  const fold = collation?.strength <= 2
  return docs.map(doc => ({ doc, keys: order.map(([p, way]) => sortKey(doc, p, way, fold)) }))
    .sort((a, b) => { for (const [i, [, way]] of order.entries()) { const c = compareValues(a.keys[i], b.keys[i]) * way; if (c) return c } return 0 }).map(x => x.doc)
}
/** Chosen fields keep the order they have in the document. Those that were worked out follow, as they were written. */
function inOrder(out, doc, spec) {
  const made = Object.keys(out)
  const kept = Object.keys(doc).filter(k => k in out && !(k in spec && !isDoc(spec[k]) && ![1, true].includes(spec[k])) && !(isDoc(spec[k]) && !Object.keys(spec[k]).some(x => ['$slice', '$elemMatch'].includes(x)) && Object.keys(spec[k])[0]?.startsWith('$')))
  const rest = [...new Set(Object.keys(spec).map(k => k.split('.')[0]))].filter(k => k in out && !kept.includes(k))
  const all = [...new Set(['_id', ...kept, ...rest, ...made])].filter(k => k in out)
  return Object.fromEntries(all.map(k => [k, out[k]]))
}

/**
 * Cuts a number to some digits after the point. When it lies exactly in the
 * middle of two, rounding picks the even one: 2.5 gives 2, and 3.75 gives 3.8.
 */
function shorten(value, digits, rounding) {
  const size = Math.abs(value)
  if (!(size < 1e21)) return value
  let near
  if (digits < 0) {
    const unit = 10 ** -digits
    const [low, rest] = [Math.floor(size / unit), size % unit]
    near = (low + (rounding && (rest > unit / 2 || (rest === unit / 2 && low % 2 === 1)) ? 1 : 0)) * unit
  } else {
    // toFixed(100) shows what's really stored, such as 0.1499999… for 0.15.
    const [whole, rest] = size.toFixed(100).split('.')
    const cut = digits ? `${whole}.${rest.slice(0, digits)}` : whole
    const middle = /^50*$/.test(rest.slice(digits))
    near = Number(rounding && !(middle && Number(cut.at(-1)) % 2 === 0) ? size.toFixed(digits) : cut)
  }
  return value < 0 ? -near : near
}

// ---- Stages ----
const OTHERS = Symbol('default')
const stages = {
  $project: (docs, e, options) => { const all = docs.collect(); return lazily(() => pipeline.$project(Lazy(all), e, options).collect().map((d, i) => inOrder(d, all[i], e))) },
  $sort: (docs, e, options) => lazily(() => sortDocs(docs.collect(), e, options?.collation)),
  $limit: (docs, n, options) => (Number.isInteger(n) && n > 0 ? pipeline.$limit(docs, n, options) : refuse('the limit must be positive', 15958)),
  $skip: (docs, n, options) => (Number.isInteger(n) && n >= 0 ? pipeline.$skip(docs, n, options) : refuse('$skip needs a number that isn’t negative', 5107200)),
  /** Nothing in means nothing out, not a count of 0. */
  $count: (docs, name, options) => lazily(() => pipeline.$count(docs, name, options).collect().filter(d => d[name] > 0)),
  /** A boundary belongs to the bucket that starts there. Buckets without documents aren't shown. */
  $bucket(docs, e, options) {
    pipeline.$bucket(Lazy([]), e, options) // refuses boundaries that make no sense
    const piles = new Map(e.boundaries.slice(0, -1).map(b => [b, []])).set(OTHERS, [])
    for (const doc of docs.collect()) {
      const value = evalExpr(doc, e.groupBy, options)
      const next = e.boundaries.findIndex(b => compareValues(value, b) < 0)
      if (next < 1 && !('default' in e)) refuse('$switch could not find a matching branch for an input, and no default was specified. Add a default to $bucket for values outside of the boundaries', 40066)
      piles.get(next < 1 ? OTHERS : e.boundaries[next - 1]).push(doc)
    }
    const output = e.output ?? { count: { $sum: 1 } }
    const buckets = [...piles].filter(([, pile]) => pile.length).map(([start, pile]) => ({ ...stages.$group(Lazy(pile), { _id: null, ...output }, options).collect()[0], _id: start === OTHERS ? e.default : start }))
    return Lazy(buckets.map(idFirst).sort((a, b) => compareValues(a._id, b._id)))
  },
  $group(docs, e, options) {
    if (!('_id' in e)) refuse('a group specification must include an _id', 15955)
    for (const [f, v] of Object.entries(e)) if (f !== '_id' && !(isDoc(v) && Object.keys(v)[0]?.startsWith('$'))) refuse(`The field '${f}' must be an accumulator object, like { $sum: 1 }`, 40234)
    return pipeline.$group(docs, e, options).map(idFirst)
  },
  $facet(docs, e, options) {
    for (const [name, steps] of Object.entries(e)) if (!Array.isArray(steps)) refuse(`arguments to $facet must be arrays, ${name} is type ${bsonType(steps)}`, 40169)
    return pipeline.$facet(docs, e, options)
  },
  $lookup(docs, e, options) {
    for (const k of Object.keys(e)) if (!['from', 'as', 'localField', 'foreignField', 'let', 'pipeline'].includes(k)) refuse(`unknown argument to $lookup: ${k}`, 9)
    if (typeof e.as !== 'string') refuse('must specify \'as\' field for a $lookup', 9)
    if (typeof e.from !== 'string') refuse('$lookup argument \'from\' must be the name of a collection', 9)
    if (!e.pipeline && !(e.localField && e.foreignField)) refuse('$lookup requires either \'pipeline\' or both \'localField\' and \'foreignField\' to be specified', 9)
    const others = options.collectionResolver(e.from)
    return docs.map(doc => {
      let found = others
      if (e.localField) { const mine = seenAt(doc, e.localField); found = others.filter(o => seenAt(o, e.foreignField).some(v => mine.some(m => same(m, v)))) }
      if (e.pipeline) found = new Aggregator(e.pipeline, { ...plainOptions(options), variables: { ...options.variables, ...(e.let && evalExpr(doc, e.let, options)) } }).run(found)
      const [first, ...deeper] = e.as.split('.')
      return { ...doc, [first]: deeper.length ? { ...doc[first], [deeper.join('.')]: found } : found }
    })
  },
}
const plainOptions = o => ({ context: o.context, collectionResolver: o.collectionResolver, jsonSchemaValidator: o.jsonSchemaValidator })

// ---- Working out values ----
const over = (names, make) => Object.fromEntries(names.map(name => [name, make(name)]))
const parts = {
  /** In a group these go over documents. Elsewhere, over a list, a single value, or nothing at all. */
  ...over(['$sum', '$avg', '$min', '$max'], name => (doc, e, options) => {
    if (Array.isArray(doc)) return accumulator[name](doc, e, options)
    const value = evalExpr(doc, e, options)
    return accumulator[name]((Array.isArray(value) ? value : [value]).map(v => ({ v })), '$v', options)
  }),
  ...over(['$first', '$last'], name => (doc, e, options) => {
    if (Array.isArray(doc)) return accumulator[name](doc, e, options)
    const list = evalExpr(doc, e, options)
    if (nothing(list)) return null
    if (!Array.isArray(list)) refuse(`${name}'s argument must be an array, but is ${bsonType(list)}`, 28689)
    return name === '$first' ? list[0] : list.at(-1)
  }),
  $size(doc, e, options) {
    const value = evalExpr(doc, Array.isArray(e) && e.length === 1 ? e[0] : e, options)
    return Array.isArray(value) ? value.length : refuse(`The argument to $size must be an array, but was of type: ${bsonType(value)}`, 17124)
  },
  $switch(doc, e, options) {
    for (const { case: test, then } of e.branches) if (evalExpr(doc, { $and: [test] }, options)) return evalExpr(doc, then, options)
    return 'default' in e ? evalExpr(doc, e.default, options) : refuse('$switch could not find a matching branch for an input, and no default was specified.', 40066)
  },
  /** Asking a missing date for its year isn't an error. */
  ...over(['$year', '$month', '$dayOfMonth', '$dayOfWeek', '$dayOfYear', '$hour', '$minute', '$second', '$isoDayOfWeek', '$isoWeek', '$week', '$millisecond'], name => (doc, e, options) => (nothing(evalExpr(doc, isDoc(e) && 'date' in e ? e.date : e, options)) ? null : expression[name](doc, e, options))),
  ...over(['$dateToString', '$dateTrunc', '$dateDiff', '$dateAdd', '$dateSubtract'], name => (doc, e, options) => {
    const from = 'date' in e ? e.date : e.startDate
    if (nothing(evalExpr(doc, from, options)) || ('endDate' in e && nothing(evalExpr(doc, e.endDate, options)))) return 'onNull' in e ? evalExpr(doc, e.onNull, options) : null
    return expression[name](doc, e, options)
  }),
  ...over(['$toUpper', '$toLower'], name => (doc, e, options) => (nothing(evalExpr(doc, e, options)) ? '' : expression[name](doc, e, options))),
  ...over(['$round', '$trunc'], name => (doc, e, options) => {
    const [n, digits = 0] = [e].flat()
    const value = evalExpr(doc, n, options)
    if (nothing(value)) return null
    return isNumber(value) ? shorten(value, evalExpr(doc, digits, options), name === '$round') : refuse(`${name} only supports numeric types, not ${bsonType(value)}`, 51081)
  }),
  ...over(['$setUnion', '$setIntersection'], name => (doc, e, options) => { const set = expression[name](doc, e, options); return Array.isArray(set) ? [...set].sort(compareValues) : set }),
  /** Calculating with a text is an error, and with nothing it's nothing. */
  ...over(['$multiply', '$divide', '$subtract', '$add'], name => (doc, e, options) => {
    const values = evalExpr(doc, e, options)
    if (!Array.isArray(values)) return expression[name](doc, e, options)
    if (values.some(nothing)) return null
    const dates = /add|subtract/.test(name)
    const odd = values.find(v => !isNumber(v) && !(v instanceof Date && dates))
    if (odd !== undefined) refuse(`${name} only supports numeric${dates ? ' or date' : ''} types, not ${bsonType(odd)}`, 14)
    if (name === '$divide' && values[1] === 0) refuse('can\'t $divide by zero', 2)
    return expression[name](doc, e, options)
  }),
}
/** What a group collects. A field that isn't there adds nothing to the list. */
const $push = (docs, e, options) => { const all = accumulator.$push(docs, e, options); return typeof e === 'string' ? all.filter((v, i) => v !== null || at(docs[i], e.slice(1)) !== undefined) : all }
/** A document only equals one with the same fields in the same order. */
const $eq = (path, value, options) => (isDoc(value) ? doc => [...seenAt(doc, path), at(doc, path)].some(v => same(v, value)) : query.$eq(path, value, options))

const context = Context.init({
  accumulator: { ...accumulator, $push }, expression: { ...expression, ...parts },
  pipeline: { ...pipeline, ...stages }, projection, query: { ...query, $eq }, window,
})
const optionsFor = (resolve, more) => ({ context, collectionResolver: resolve, jsonSchemaValidator: schema => doc => problems(schema, doc).length === 0, ...more })

/** Mingo's words, in those of MongoDB. */
const TRANSLATIONS = [
  [/\$concat expression must resolve/, () => '$concat only supports strings. Turn a number into text with $toString'],
  [/unregistered pipeline operator (\S+?)\.$/, (_, op) => `Unrecognized pipeline stage name: '${op}'`],
  [/unknown query operator (\S+)/, (_, op) => `unknown operator: ${op}`],
  [/accumulator '(\S+)' is not registered/, (_, op) => `Unrecognized expression '${op}'`],
  [/aggregation stage must have single operator, got (.*)\.$/, (_, ops) => `A pipeline stage specification object must contain exactly one field, but this one has ${ops.replaceAll(',', ', ')}`],
]
function speaking(work) {
  try { return work() } catch (e) {
    if (e?.constructor?.name !== 'MingoError') throw e
    for (const [pattern, say] of TRANSLATIONS) { const m = pattern.exec(e.message); if (m) throw new MongoError(say(...m)) }
    throw new MongoError(e.message)
  }
}

export const matches = filter => { const q = speaking(() => new Query(filter, optionsFor())); return doc => speaking(() => q.test(doc)) }
export function find(docs, filter, projected, { sort, skip, limit, collation } = {}) {
  return speaking(() => {
    const options = optionsFor(undefined, { collation })
    const asked = new Query(filter, options)
    let found = docs.filter(d => asked.test(d))
    if (sort && Object.keys(sort).length) found = sortDocs(found, sort, collation)
    if (skip) found = found.slice(skip)
    if (limit) found = found.slice(0, Math.abs(limit))
    return projected && Object.keys(projected).length ? asked.find(found, projected).all().map((d, i) => inOrder(d, found[i], projected)) : found
  })
}
export const aggregate = (docs, stages, resolve) => speaking(() => new Aggregator(stages, optionsFor(resolve)).run(docs).map(idFirst))
/** Changes one document, which has to fit the filter. Gives back the new one. */
export const change = (doc, filter, update, arrayFilters) => speaking(() => { const list = [doc]; updater.updateMany(list, filter, update, { ...(arrayFilters && { arrayFilters }) }, optionsFor()); return list[0] })
