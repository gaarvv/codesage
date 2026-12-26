// Turns Java values into JSON and back, the way Jackson does for Spring.
import { Chr, Dbl, JArray, JEntry, JList, JMap, JObj, JOptional, JSet, Native, showType } from '../java/values.js'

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

export function toJson(rt, v, depth = 0) {
  if (depth > 40) rt.raise('StackOverflowError', null, 'Two objects point at each other, so the JSON would never end. Return a record with only the fields you need.')
  const next = x => toJson(rt, x, depth + 1)
  if (v === null || v === undefined || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number') return v ?? null
  if (v instanceof Dbl || v instanceof Chr) return v.v
  if (v instanceof JList || v instanceof JSet || v instanceof JArray) return rt.library.itemsOf(v).map(next)
  if (v instanceof JMap) return Object.fromEntries(rt.library.mapEntries(v).map(e => [rt.str(e.key), next(e.value)]))
  if (v instanceof JOptional) return next(v.value)
  if (v instanceof JEntry) return { [rt.str(v.key)]: next(v.value) }
  if (v instanceof Native && v.json) return v.json()
  if (v instanceof Native && 'value' in v) return v.value
  if (v instanceof Native && v.text !== undefined) return v.text
  if (v instanceof JObj) {
    if (v.cls.kind === 'enum') return v.name
    const parts = properties(rt, v)
    if (!parts.length && v.cls.kind === 'class') rt.log('hint', `The JSON for ${v.cls.name} is empty, because ${v.cls.name} has no public getters. Add some, or make it a record.`)
    return Object.fromEntries(parts.map(([k, get]) => [k, next(get())]))
  }
  return rt.raise('IllegalStateException', 'This value can’t be turned into JSON')
}

const WHOLE = new Set(['int', 'long', 'Integer', 'Long', 'short', 'Short'])
const PRIMITIVE = new Set(['int', 'long', 'short', 'boolean', 'double', 'float', 'char'])

/** Builds a value of the wanted Java type from JSON. Throws a plain Error when it can’t. */
export function fromJson(rt, json, type) {
  const bad = () => { throw new Error(json === undefined ? `a value for ${showType(type)} is missing` : `cannot turn ${JSON.stringify(json)} into ${showType(type)}`) }
  const t = type.name
  if (json === null || json === undefined) return PRIMITIVE.has(t) ? bad() : null
  if (WHOLE.has(t)) {
    if (typeof json === 'string' && /^-?\d+$/.test(json.trim())) return Number(json)
    return typeof json === 'number' ? Math.trunc(json) : bad()
  }
  if (['double', 'Double'].includes(t)) return typeof json === 'number' ? new Dbl(json) : typeof json === 'string' && json.trim() && !Number.isNaN(Number(json)) ? new Dbl(Number(json)) : bad()
  if (t === 'boolean' || t === 'Boolean') return typeof json === 'boolean' ? json : json === 'true' || json === 'false' ? json === 'true' : bad()
  if (t === 'String') return typeof json === 'object' ? bad() : String(json)
  if (t === 'List' || t === 'Set') {
    if (!Array.isArray(json)) return bad()
    const items = json.map(x => fromJson(rt, x, type.args[0] ?? { name: 'Object', args: [] }))
    return t === 'List' ? new JList(items) : rt.library.construct.LinkedHashSet(new JList(items))
  }
  if (t === 'Map' || t === 'Object') {
    if (typeof json !== 'object') return typeof json === 'number' && !Number.isInteger(json) ? new Dbl(json) : json
    if (Array.isArray(json)) return t === 'Map' ? bad() : new JList(json.map(x => fromJson(rt, x, { name: 'Object', args: [] })))
    return rt.library.makeMap(Object.entries(json).map(([k, v]) => [k, fromJson(rt, v, type.args[1] ?? { name: 'Object', args: [] })]))
  }
  if (rt.time[t] && !rt.classes.has(t)) { if (typeof json !== 'string') return bad(); try { return rt.time[t](json) } catch { return bad() } }
  const cls = rt.classes.get(t)
  if (!cls || cls.native) return bad()
  if (cls.kind === 'enum') { rt.ready(cls); return typeof json === 'string' && cls.constants.some(c => c.name === json) ? cls.statics[json] : bad() }
  if (typeof json !== 'object' || Array.isArray(json)) return bad()
  if (cls.kind === 'record') return rt.construct(cls, cls.components.map(c => fromJson(rt, json[c.annotations.find(a => a.name === 'JsonProperty')?.args.value?.value ?? c.name], c.type)))
  if (cls.constructors.length && !cls.constructors.some(c => !c.params.length)) throw new Error(`${cls.name} has no empty constructor, so Spring can’t build it from JSON. A record is simpler.`)
  const obj = rt.construct(cls, [])
  for (const f of cls.fields) {
    if (!(f.name in json)) continue
    const setter = cls.methods.find(m => m.name === `set${f.name[0].toUpperCase()}${f.name.slice(1)}` && m.params.length === 1)
    if (setter) rt.invokeMethod(obj, setter, [fromJson(rt, json[f.name], setter.params[0].type)])
    else if (f.mods.has('public') || cls.methods.some(m => m.name === `get${f.name[0].toUpperCase()}${f.name.slice(1)}`)) obj.f[f.name] = fromJson(rt, json[f.name], f.type)
  }
  return obj
}
