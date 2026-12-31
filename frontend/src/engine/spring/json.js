// Turns Java values into JSON and back, the way Jackson does for Spring.
import { called, Chr, Dbl, JArray, JEntry, JList, JMap, JObj, JOptional, JSet, JView, Native, showType } from '../java/values.js'

const has = (x, name) => x?.annotations?.some(a => a.name === name)
const low = s => s[0].toLowerCase() + s.slice(1)

/** What a class shows in JSON: a record's parts, or whatever its public getters return. */
function properties(rt, obj) {
  if (obj.cls.kind === 'record') return obj.cls.components.filter(c => !has(c, 'JsonIgnore')).map(c => [c.annotations.find(a => a.name === 'JsonProperty')?.args.value?.value ?? c.name, () => obj.f[c.name]])
  const out = new Map()
  for (const c of [...rt.chain(obj.cls)].reverse()) {
    const hidden = new Set(c.fields.filter(f => has(f, 'JsonIgnore')).map(f => f.name))
    for (const f of c.fields) if (f.mods.has('public') && !f.mods.has('static') && !hidden.has(f.name)) out.set(f.name, () => obj.f[f.name])
    for (const m of c.methods) {
      const name = /^get[A-Z]/.test(m.name) ? low(m.name.slice(3)) : /^is[A-Z]/.test(m.name) && /^boolean$/i.test(m.returns.name) ? low(m.name.slice(2)) : null
      if (name && !m.params.length && m.mods.has('public') && !m.mods.has('static') && !has(m, 'JsonIgnore') && !hidden.has(name)) out.set(name, () => rt.invokeMethod(obj, m, []))
    }
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1)) // Jackson lists a class's properties in alphabetical order
}

export function toJson(rt, v, depth = 0, at = []) {
  if (depth > 40) rt.raise('HttpMessageNotWritableException', 'Could not write JSON: Document nesting depth (501) exceeds the maximum allowed (500, from `StreamWriteConstraints.getMaxNestingDepth()`)', 'Two objects point at each other, so the JSON would never end. Return a record with only the fields you need.')
  const next = (x, key) => toJson(rt, x, depth + 1, key === undefined ? at : [...at, key])
  // Java writes the double 5 as 5.0. In JavaScript the two are the same, so whoever wants to know gets a list.
  if (v instanceof Dbl && Number.isInteger(v.v)) rt.doubles?.push(at)
  if (v === null || v === undefined || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number') return v ?? null
  if (v instanceof Dbl || v instanceof Chr) return v.v
  if (v instanceof JObj && v.base) return next(v.base)
  if (v instanceof JObj && v.standIn) return { ...next(v.standIn.wake()), hibernateLazyInitializer: {} }
  if (v instanceof JArray && v.of?.name === 'byte') return btoa(String.fromCharCode(...v.items.map(b => b & 255)))
  if (v instanceof JList || v instanceof JSet || v instanceof JView || v instanceof JArray) return rt.library.itemsOf(v).map((x, i) => next(x, i))
  if (v instanceof JMap) return Object.fromEntries(rt.library.mapEntries(v).map(e => [rt.str(e.key), next(e.value, rt.str(e.key))]))
  if (v instanceof JOptional) return next(v.value)
  if (v instanceof JEntry) return { [rt.str(v.key)]: next(v.value, rt.str(v.key)) }
  if (v instanceof Native && v.json) return v.json(at)
  if (v instanceof Native && 'value' in v) return v.value
  if (v instanceof Native && v.text !== undefined) return v.text
  if (v instanceof JObj) {
    if (v.cls.kind === 'enum') return v.name
    const parts = properties(rt, v)
    if (!parts.length && v.cls.kind === 'class') rt.log('hint', `The JSON for ${called(v.cls)} is empty, because ${called(v.cls)} has no public getters. Add some, or make it a record.`)
    return Object.fromEntries(parts.map(([k, get]) => [k, next(get(), k)]))
  }
  return rt.raise('IllegalStateException', 'This value can’t be turned into JSON')
}

/** What stands in the JSON under this name, or under an older one: @JsonAlias("total"). */
function named(json, part, name) {
  if (name in json) return json[name]
  const old = part.annotations?.find(a => a.name === 'JsonAlias')?.args.value
  return json[(old?.items ?? [old]).map(v => v?.value).find(n => n in json)]
}
const WHOLE = new Set(['int', 'long', 'Integer', 'Long', 'short', 'Short'])
const PRIMITIVE = new Set(['int', 'long', 'short', 'boolean', 'double', 'float', 'char'])
/** What Jackson makes for each kind of list and map. */
const MADE = { List: 'ArrayList', Collection: 'ArrayList', ArrayList: 'ArrayList', LinkedList: 'LinkedList', Queue: 'LinkedList', Deque: 'LinkedList', Set: 'HashSet', HashSet: 'HashSet', LinkedHashSet: 'LinkedHashSet', SortedSet: 'TreeSet', TreeSet: 'TreeSet' }
const MAPS = { Map: 'LinkedHashMap', LinkedHashMap: 'LinkedHashMap', HashMap: 'HashMap', TreeMap: 'TreeMap', SortedMap: 'TreeMap' }
const ANY = { name: 'Object', args: [], dims: 0 }

/** Builds a value of the wanted Java type from JSON. Throws a plain Error when it can’t. */
export function fromJson(rt, json, type) {
  const bad = () => { throw new Error(json === undefined ? `a value for ${showType(type)} is missing` : `cannot turn ${JSON.stringify(json)} into ${showType(type)}`) }
  const t = type.name
  if (json === null || json === undefined) return PRIMITIVE.has(t) && !type.dims ? bad() : null
  // Checks may hand over an object that Java has made before.
  if (json instanceof JObj || json instanceof Native) { if (!rt.fits(json, type)) throw new Error(`that isn’t ${showType(type)}`); return json }
  const all = of => (Array.isArray(json) ? json.map(x => fromJson(rt, x, of ?? ANY)) : bad())
  if (t === 'byte' && type.dims === 1 && typeof json === 'string') { try { return rt.bytesFrom([...atob(json)].map(c => (c.charCodeAt(0) << 24) >> 24)) } catch { return bad() } }
  if (type.dims) { const of = { ...type, dims: type.dims - 1 }; return Object.assign(new JArray(all(of)), { of }) }
  if (WHOLE.has(t)) {
    if (typeof json === 'string' && /^-?\d+$/.test(json.trim())) return Number(json)
    return typeof json === 'number' ? Math.trunc(json) : bad()
  }
  if (['double', 'Double'].includes(t)) return typeof json === 'number' ? new Dbl(json) : typeof json === 'string' && json.trim() && !Number.isNaN(Number(json)) ? new Dbl(Number(json)) : bad()
  if (t === 'boolean' || t === 'Boolean') return typeof json === 'boolean' ? json : json === 'true' || json === 'false' ? json === 'true' : bad()
  if (t === 'String') return typeof json === 'object' ? bad() : String(json)
  if (t === 'char' || t === 'Character') return typeof json === 'string' && json.length === 1 ? new Chr(json) : bad()
  if (MADE[t]) return rt.library.construct[MADE[t]](new JList(all(type.args[0])))
  if (MAPS[t] || t === 'Object') {
    if (typeof json !== 'object') return t !== 'Object' ? bad() : typeof json === 'number' && !Number.isInteger(json) ? new Dbl(json) : json
    if (Array.isArray(json)) return t === 'Object' ? new JList(all(ANY), false, 'ArrayList') : bad()
    return rt.library.makeMap(Object.entries(json).map(([k, v]) => [fromJson(rt, k, type.args[0] ?? ANY), fromJson(rt, v, type.args[1] ?? ANY)]), rt.library.construct[MAPS[t] ?? 'LinkedHashMap']())
  }
  if (rt.time[t] && !rt.classes.has(t)) { if (typeof json !== 'string') return bad(); try { return rt.time[t](json) } catch { return bad() } }
  const cls = rt.classes.get(t)
  if (!cls || cls.native) return bad()
  if (cls.kind === 'enum') { rt.ready(cls); return typeof json === 'string' && cls.constants.some(c => c.name === json) ? cls.statics[json] : bad() }
  if (typeof json !== 'object' || Array.isArray(json)) return bad()
  if (cls.kind === 'record') return rt.construct(cls, cls.components.map(c => fromJson(rt, named(json, c, c.annotations.find(a => a.name === 'JsonProperty')?.args.value?.value ?? c.name), c.type)))
  if (cls.constructors.length && !cls.constructors.some(c => !c.params.length)) throw new Error(`${cls.name} has no empty constructor, so Spring can’t build it from JSON. A record is simpler.`)
  const obj = rt.construct(cls, [])
  for (const f of cls.fields) {
    if (named(json, f, f.name) === undefined) continue
    const setter = cls.methods.find(m => m.name === `set${f.name[0].toUpperCase()}${f.name.slice(1)}` && m.params.length === 1)
    if (setter) rt.invokeMethod(obj, setter, [fromJson(rt, named(json, f, f.name), setter.params[0].type)])
    else if (f.mods.has('public') || cls.methods.some(m => m.name === `get${f.name[0].toUpperCase()}${f.name.slice(1)}`)) obj.f[f.name] = fromJson(rt, named(json, f, f.name), f.type)
  }
  return obj
}

/** Jackson's own mapper, for whoever wants JSON without a controller. */
export const JSON_TYPES = ['JsonMapper', 'ObjectMapper']
export function installMapper(rt) {
  const mapper = new Native('JsonMapper')
  rt.also.JsonMapper = ['ObjectMapper']
  const written = (_, v) => { rt.doubles = []; try { return textOf(toJson(rt, v), new Set(rt.doubles.map(at => at.join('/')))) } finally { rt.doubles = null } }
  const read = (_, given, type) => {
    const text = given === null ? rt.raise('IllegalArgumentException', 'argument "content" is null') : typeof given === 'string' ? given : rt.textOf(given.items)
    let json
    try { json = JSON.parse(text) } catch (e) { return rt.raise('StreamReadException', text.trim() ? e.message : 'No content to map due to end-of-input') }
    const wanted = { name: type.name ?? type.cls?.name, args: [], dims: 0 }
    try { return fromJson(rt, json, wanted) } catch (e) { if (e.obj || e.line !== undefined) throw e; return rt.raise('DatabindException', e.message[0].toUpperCase() + e.message.slice(1)) }
  }
  rt.extraConstruct.ObjectMapper = rt.extraConstruct.JsonMapper = () => mapper
  rt.extraStatics.JsonMapper = { builder: () => new Native('JsonMapperBuilder'), shared: () => mapper }
  rt.extraMethods.JsonMapperBuilder = { build: () => mapper }
  rt.extraMethods.JsonMapper = { writeValueAsString: written, writeValueAsBytes: (m, v) => rt.bytesOf(written(m, v)), readValue: read }
  return mapper
}
/** What the body of an answer looks like on its way: JSON, or a plain text. */
export const bodyText = ({ body, quoted, doubles }) => (body === undefined ? '' : typeof body === 'string' && !quoted ? body : textOf(body, new Set((doubles ?? []).map(at => at.join('/')))))
/** JSON.stringify, but a double without a part after the point keeps its .0, as in Java. */
function textOf(v, doubles, at = '') {
  if (Array.isArray(v)) return `[${v.map((x, i) => textOf(x, doubles, at ? `${at}/${i}` : `${i}`)).join(',')}]`
  if (v !== null && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}:${textOf(x, doubles, at ? `${at}/${k}` : k)}`).join(',')}}`
  return doubles.has(at) ? `${v}.0` : JSON.stringify(v)
}
