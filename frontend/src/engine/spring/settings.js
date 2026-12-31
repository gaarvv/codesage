// Settings: the files they stand in, the profiles that add more, the machine that has the last word,
// and the way they reach the code, one by one with @Value or as a whole with @ConfigurationProperties.
import { JavaError } from '../java/parser.js'
import { JArray, JList, JObj, showType, Thrown } from '../java/values.js'

const mark = (x, ...names) => x?.annotations?.find(a => names.includes(a.name)) ?? null

/** Reads a .properties file: one name=value on each line. Gives back [name, value, line]. */
const linesOf = text => text.split('\n').map((l, i) => [l.trim(), i]).filter(([l]) => l && !/^[#!]/.test(l)).map(([l, i]) => { const at = l.search(/[=:]/); return at < 0 ? [l, '', i] : [l.slice(0, at).trim(), l.slice(at + 1).trim(), i] })
export const readSettings = text => Object.fromEntries(linesOf(text))

/** application-prod.properties is only read where the profile prod is active, and application-default.properties where none is. */
const PROFILE_FILE = /(?:^|\/)application-([\w-]+)\.properties$/
/** The variables of a machine have names such as HARBOUR_BERTHS. */
const MACHINE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/
/** harbour.max-boats, harbour.maxBoats and HARBOUR_MAXBOATS are the same setting. */
export const canonical = name => (MACHINE.test(name) ? name.toLowerCase().replace(/_/g, '.') : name.toLowerCase().replace(/\[([^\]]+)\]/g, '.$1').replace(/[-_]/g, ''))
const kebab = name => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)
const listed = text => String(text ?? '').split(',').map(t => t.trim()).filter(Boolean)

/**
 * Puts together what an app is told. Its files come first, then those of the active profiles, and then
 * the machine, which overrules them all. `files` is a list of { name, code, line }.
 * Gives back { values, active, find, look, origin }, where `find` knows every way to write a name.
 */
export function gather(files, machine = {}) {
  const values = {}
  const places = new Map() // canonical name to { file, line }
  const take = file => { for (const [name, value, at] of linesOf(file.code)) { drop(name); values[name] = value; places.set(canonical(name), { file: file.name, line: file.line + at }) } }
  const drop = name => { for (const k of Object.keys(values)) if (canonical(k) === canonical(name)) delete values[k] }
  const profileOf = f => PROFILE_FILE.exec(f.name)?.[1]
  for (const f of files.filter(f => !profileOf(f)).reverse()) take(f)
  const said = name => Object.entries(machine).find(([k]) => canonical(k) === canonical(name))?.[1] ?? values[name]
  const active = [...new Set(listed(said('spring.profiles.active')))]
  for (const p of active.length ? active : ['default']) for (const f of files) if (profileOf(f) === p) take(f)
  for (const [name, value] of Object.entries(machine)) { drop(name); values[name] = value; places.delete(canonical(name)) }
  const byName = new Map(Object.keys(values).map(k => [canonical(k), k]))
  /** FARE_MAX_ZONES on the machine also stands for fare.max-zones. */
  const onMachine = name => { const loud = name.toUpperCase().replace(/[.-]/g, '_'); return Object.hasOwn(machine, loud) ? machine[loud] : undefined }
  const find = name => onMachine(name) ?? (name in values ? values[name] : byName.has(canonical(name)) ? values[byName.get(canonical(name))] : undefined)
  return {
    values, active, find,
    /** For ${…} in a text and for @Value: only a name in small letters and dashes also finds the other ways to write it. */
    look: name => onMachine(name) ?? (name in values ? values[name] : /^[a-z][a-z0-9.[\]-]*$/.test(name) ? find(name) : undefined),
    origin: name => places.get(canonical(name)) ?? null,
    keys: () => [...byName], // [canonical name, as it was written]
  }
}

/** @Profile("prod"), "!prod", {"a", "b"}, "eu & !test": does it count, with these profiles? Without any, there is "default". */
export function suitsProfile(texts, active, line) {
  const on = active.length ? active : ['default']
  const judge = text => {
    const parts = text.match(/[()!&|]|[^\s()!&|]+/g) ?? []
    let at = 0
    const one = () => {
      const p = parts[at++]
      if (p === '!') return !one()
      if (p === '(') { const v = all(); at++; return v }
      if (p === undefined || '()&|'.includes(p)) throw new JavaError(`Malformed profile expression [${text}]`, line, 'Write it like "prod", "!prod" or "prod & !test".')
      return on.includes(p)
    }
    const all = () => {
      let v = one()
      const [sign] = [parts[at]]
      while (parts[at] === '&' || parts[at] === '|') {
        if (parts[at] !== sign) throw new JavaError(`Malformed profile expression [${text}]`, line, 'Put brackets around the parts if you mix & and |.')
        at++
        const w = one()
        v = sign === '&' ? v && w : v || w
      }
      return v
    }
    return all()
  }
  return [].concat(texts).some(judge)
}

const UNIT = { ns: 1e-9, us: 1e-6, ms: 0.001, s: 1, m: 60, h: 3600, d: 86400 }
/** "30s", "500ms", "2m", or a bare number of milliseconds. Gives back seconds, or null. */
export function secondsOf(text) {
  const [, n, unit = 'ms'] = /^([+-]?\d+)(ns|us|ms|s|m|h|d)?$/i.exec(text) ?? []
  return n === undefined ? null : Number(n) * UNIT[unit.toLowerCase()]
}

/**
 * Fills classes with @ConfigurationProperties. `convert` turns a text into a simple value,
 * `fill` replaces the ${…} in it, and `rules` are those of validation.
 */
export function createBinder(rt, { settings, constant, convert, fill, rules }) {
  const NOTHING = Symbol('nothing')
  const keys = settings.keys()
  const under = at => keys.filter(([k]) => k.startsWith(`${at}.`))
  const simple = new Set(['String', 'int', 'long', 'double', 'float', 'short', 'byte', 'boolean', 'char', 'Integer', 'Long', 'Double', 'Boolean', 'Duration', 'LocalDate', 'LocalTime', 'LocalDateTime', 'Instant', 'URI', 'ZoneId', 'Object'])
  const isEnum = type => rt.classes.get(type.name)?.kind === 'enum'
  const isSimple = type => simple.has(type.name) || isEnum(type)
  const reasonFor = { int: 'a whole number', long: 'a whole number', Integer: 'a whole number', Long: 'a whole number', double: 'a number', Double: 'a number', boolean: 'true or false', Boolean: 'true or false', Duration: 'a time such as 30s or 5m' }

  function valueFrom(text, type, name) {
    const v = fill(text)
    try {
      if (type.name === 'String' || type.name === 'Object') return v
      if (type.name === 'Duration') { const s = secondsOf(v); return s === null ? rt.extraStatics.Duration.parse(v) : rt.extraStatics.Duration.ofMillis(s * 1000) }
      if (isEnum(type)) {
        const flat = t => t.toLowerCase().replace(/[-_]/g, '')
        const found = rt.valuesOf({ cls: { name: type.name } }).find(e => flat(e.name) === flat(v))
        if (!found) throw new Error('no such constant')
        return found
      }
      if (/^boolean$/i.test(type.name)) { const w = { true: true, on: true, yes: true, 1: true, false: false, off: false, no: false, 0: false }[v.toLowerCase()]; if (w === undefined) throw new Error('neither true nor false'); return w }
      return convert(v.trim(), type)
    } catch (e) {
      if (!(e instanceof Thrown || e instanceof JavaError || e instanceof Error)) throw e
      const wanted = isEnum(type) ? `one of ${rt.valuesOf({ cls: { name: type.name } }).map(x => x.name).join(', ')}` : reasonFor[type.name] ?? `a ${type.name}`
      throw new JavaError(`Failed to bind properties under '${name}' to ${showType(type)}: "${v}" is not ${wanted}`, settings.origin(name)?.line, `Repair ${name}${settings.origin(name) ? ` in ${settings.origin(name).file}` : ''}. The app doesn’t start with a setting it can’t read.`)
    }
  }

  /** `at` is the canonical name of the place, and `name` the way it's written in a file. */
  function bind(type, at, name, marks = []) {
    const fallback = mark({ annotations: marks }, 'DefaultValue')
    const given = fallback && [].concat(constant(fallback.args.value) ?? [])
    if (type.dims || type.name === 'List' || type.name === 'Set' || type.name === 'Collection') return listAt(type, at, name, given)
    if (type.name === 'Map') return mapAt(type, at, name, given)
    if (isSimple(type)) {
      const text = settings.find(name) ?? settings.find(at)
      if (text !== undefined && !(text === '' && type.name !== 'String')) return valueFrom(String(text), type, name)
      return given ? valueFrom(String(given[0] ?? ''), type, name) : NOTHING
    }
    const cls = rt.classes.get(type.name)
    if (!cls) throw new JavaError(`${name} can’t become a ${showType(type)}`, null, 'Use a simple type, a list, a map, or a record of your own.')
    if (!under(at).length && !given) return NOTHING
    return make(cls, at, name)
  }
  function listAt(type, at, name, given) {
    const of = type.dims ? { ...type, dims: type.dims - 1 } : type.args[0]
    const done = items => (type.dims ? new JArray(items) : type.name === 'Set' ? rt.library.construct.LinkedHashSet(new JList(items)) : new JList(items))
    const numbers = [...new Set(under(at).map(([k]) => k.slice(at.length + 1).split('.')[0]).filter(n => /^\d+$/.test(n)).map(Number))].sort((a, b) => a - b)
    if (numbers.length) {
      const gap = numbers.findIndex((n, i) => n !== i)
      if (gap >= 0) throw new JavaError(`Failed to bind properties under '${name}' to ${showType(type)}: the elements [${name}[${numbers[gap]}]] were left unbound`, settings.origin(`${name}[${numbers[gap]}]`)?.line, 'A list starts at [0], and leaves no number out.')
      return done(numbers.map(n => { const v = bind(of, `${at}.${n}`, `${name}[${n}]`, of.annotations); return v === NOTHING ? null : v }))
    }
    const text = settings.find(name) ?? settings.find(at)
    if (text === undefined) return given ? done(given.map(t => valueFrom(String(t), of, name))) : NOTHING
    return done(listed(fill(String(text))).map(t => valueFrom(t, of, name)))
  }
  function mapAt(type, at, name, given) {
    const [keyType, of] = type.args
    const depth = at.split('.').length
    const flat = isSimple(of)
    const found = new Map() // the key as it was written, to its canonical name
    for (const [k, written] of under(at)) {
      const own = written.replace(/\[([\w.-]+)\]/g, '.$1').split('.').slice(depth)
      const parts = k.split('.').slice(depth)
      const [shown, plain] = flat ? [own.join('.'), parts.join('.')] : [own[0], parts[0]]
      if (!found.has(shown)) found.set(shown, plain)
    }
    if (!found.size) return given ? rt.library.makeMap([]) : NOTHING
    return rt.library.makeMap([...found].map(([key, plain]) => [valueFrom(key, keyType, `${name}.${key}`), bind(of, `${at}.${plain}`, `${name}.${key}`, of.annotations)]))
  }

  const setterOf = (cls, f) => rt.findMethods(cls, `set${f.name[0].toUpperCase()}${f.name.slice(1)}`).find(m => m.params.length === 1)
  /** A record gets everything at once. A class gets it too if its only constructor wants something, and otherwise one setter after the other. */
  function make(cls, at, name) {
    const place = p => [`${at}.${canonical(p.name)}`, `${name}.${kebab(p.name)}`]
    const params = cls.kind === 'record' ? cls.components : cls.constructors.length === 1 && cls.constructors[0].params.length ? cls.constructors[0].params : null
    if (params) return rt.construct(cls, params.map(p => { const v = bind(p.type, ...place(p), p.annotations); return v === NOTHING ? rt.blank(p.type) : v }), cls.line)
    const obj = rt.construct(cls, [], cls.line)
    for (const f of rt.chain(cls).flatMap(c => c.fields ?? []).filter(f => !f.mods?.has('static'))) {
      const setter = setterOf(cls, f)
      const v = bind(f.type, ...place(f), f.annotations)
      if (v === NOTHING) continue
      if (!setter) throw new JavaError(`Failed to bind properties under '${place(f)[1]}' to ${showType(f.type)}: No setter found for property: ${kebab(f.name)}`, f.line, `Write a setter for ${f.name}, or better: make ${cls.name} a record.`)
      rt.invokeMethod(obj, setter, [v])
    }
    return obj
  }

  /** The one object for a class with @ConfigurationProperties. */
  return cls => {
    const a = mark(cls, 'ConfigurationProperties')
    const prefix = String(constant(a.args.value ?? a.args.prefix) ?? '')
    if (prefix !== prefix.toLowerCase() || /_/.test(prefix)) throw new JavaError(`Configuration property name '${prefix}' is not valid`, a.line ?? cls.line, 'Write the prefix in small letters, with dashes: "ferry-lines".')
    const obj = make(cls, canonical(prefix), prefix)
    const wrong = mark(cls, 'Validated') ? rules.violations(obj) : []
    if (!wrong.length) return obj
    const nameOf = field => `${prefix}.${field.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`
    const told = wrong.map(w => `${nameOf(w.field)} ${w.message}${w.value === null || w.value === undefined || w.value instanceof JObj ? '' : `, but it is ${typeof w.value === 'string' ? `"${w.value}"` : rt.str(w.value)}`}`).sort()
    const at = wrong.map(w => settings.origin(nameOf(w.field))?.line).find(Boolean)
    throw new JavaError(`Binding to target ${cls.name} failed: ${told.join('; ')}`, at ?? cls.line, 'Update your application’s configuration. It’s better not to start at all than to run with this.')
  }
}
