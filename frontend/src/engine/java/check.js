// The mistakes Java's compiler would catch, found before anything runs. On its way it
// notes a few things on the tree that only types can tell, such as whether a sum is an int.
import { JavaError } from './parser.js'
import { createLibrary, ELSEWHERE, LIBRARY_TYPES, TABLES } from './library.js'
import { isLabel, META } from './reflect.js'
import { constantOf, createTypes, elementOf, FACES, gives, givesStatic, HALF_DONE, isBox, isPrimitive, isText, libraryThrows, NOTHING, plain, together, type } from './types.js'
import { called, didYouMean, EXCEPTIONS, showType } from './values.js'

const PRIMITIVES = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void', 'var'])
const LEVELS = ['private', 'package', 'protected', 'public']
/** What Object has, and nobody may change. */
/** Every object has a wait(), and it can be interrupted. */
const isWait = (n, given) => n.name === 'wait' && given.length < 2
const INTERRUPTED = [{ name: 'InterruptedException', args: [], dims: 0 }]
const OBJECT_KEEPS = ['getClass()', 'notify()', 'notifyAll()', 'wait()', 'wait(long)', 'wait(long,int)']
const JOBS = { toString: ['String', 0], equals: ['boolean', 1], hashCode: ['int', 0] } // what every object can do
const isJob = name => Object.hasOwn(JOBS, name)
// Java wants text here, even for numbers.
const TEXT_ONLY = { RequestParam: ['defaultValue', 'value', 'name'], PathVariable: ['value', 'name'], GetMapping: ['value', 'path'], PostMapping: ['value', 'path'], PutMapping: ['value', 'path'], PatchMapping: ['value', 'path'], DeleteMapping: ['value', 'path'], RequestMapping: ['value', 'path'] }

const LIBRARY = createLibrary({}).methods
const doesNot = (name, method) => name in TABLES && !Object.hasOwn(LIBRARY[TABLES[name]], method) && !['toString', 'equals', 'hashCode', 'getClass'].includes(method)
const takes = (params, count) => (params.at(-1)?.many ? count >= params.length - 1 : params.length === count)
/** All trees inside this one that fit, however deep. */
const findAll = (node, fits, out = []) => {
  if (Array.isArray(node)) node.forEach(n => findAll(n, fits, out))
  else if (node && typeof node === 'object' && !(node instanceof Set)) {
    if (fits(node)) out.push(node)
    for (const [k, v] of Object.entries(node)) if (k !== 'outer' && k !== 'owner') findAll(v, fits, out)
  }
  return out
}

/** `known` lists the framework's types and annotations. */
export function check(program, known) {
  const fail = (message, line, hint) => { throw new JavaError(message, line, hint) }
  const classes = new Map()
  const collect = c => {
    if (classes.has(c.name) && classes.get(c.name) !== c) fail(`There are two classes called ${c.name}`, c.line)
    classes.set(c.name, c)
    c.nested.forEach(collect)
  }
  program.types.forEach(collect)
  const typeNames = new Set([...classes.keys(), ...LIBRARY_TYPES, ...known.types, ...Object.keys(EXCEPTIONS)])
  const types = createTypes(classes)
  const { family, isA, parentsOf } = types
  const isParam = name => !typeNames.has(name) && !PRIMITIVES.has(name) // T, K, V
  const outers = cls => { const out = []; for (let c = cls; c; c = c.outer) out.push(...family(c)); return out }
  const isOpen = cls => family(cls).some(c => parentsOf(c).some(p => !classes.has(p.name))) // has parents that aren't in this code
  const typeOf = cls => type(cls.name, (cls.typeParams ?? []).map(n => type(n)))
  const isChecked = name => isA(name, 'Throwable') === true && isA(name, 'RuntimeException') === false && isA(name, 'Error') === false
  const show = t => (t.name === 'null' ? 'null' : showType({ ...t, name: called(classes.get(t.name) ?? t) }))

  function checkType(t, generics) {
    if (!t) return
    if (t.name === 'Entry' && !t.within && !classes.has('Entry')) fail('There is no class called Entry', t.line, 'It belongs to Map, so write Map.Entry.')
    if (!PRIMITIVES.has(t.name) && !generics.has(t.name) && !typeNames.has(t.name)) {
      if (Object.hasOwn(ELSEWHERE, t.name)) fail(`${t.name} isn’t available here`, t.line, ELSEWHERE[t.name])
      fail(`There is no class called ${t.name}`, t.line, didYouMean(t.name, typeNames) ?? (t.name === 'string' ? 'Did you mean String?' : null))
    }
    if (t.args.some(a => PRIMITIVES.has(a.name) && !a.dims)) {
      const bad = t.args.find(a => PRIMITIVES.has(a.name)).name
      fail(`${bad} can’t go inside < >`, t.line, `Use the class version: ${{ int: 'Integer', long: 'Long', double: 'Double', boolean: 'Boolean', char: 'Character' }[bad] ?? 'Object'}.`)
    }
    t.args.forEach(a => checkType(a, generics))
  }
  function checkAnnotations(list, place) {
    for (const a of list) for (const k of TEXT_ONLY[a.name] ?? []) if (a.args[k]?.t === 'literal' && typeof a.args[k].value !== 'string') fail(`${k === 'value' ? `@${a.name}` : k} needs text here`, a.line, `Put it in double quotes: "${a.args[k].value}".`)
    for (const a of list) {
      if (isLabel(classes.get(a.name))) { checkLabel(a, classes.get(a.name), place); continue }
      if (classes.has(a.name)) fail(`${a.name} isn’t an annotation`, a.line, `An annotation is declared with @interface ${a.name} { }.`)
      if (META.includes(a.name) && place !== 'ANNOTATION_TYPE') fail(`@${a.name} only fits on an annotation of your own`, a.line)
      if (!META.includes(a.name) && !known.annotations.has(a.name)) fail(`There is no annotation called @${a.name}`, a.line, didYouMean(a.name, [...known.annotations, ...META, ...[...classes.values()].filter(isLabel).map(c => c.name)])?.replace('mean ', 'mean @') ?? null)
    }
  }
  const PLACES = { TYPE: 'classes', METHOD: 'methods', FIELD: 'fields', PARAMETER: 'parameters', CONSTRUCTOR: 'constructors', RECORD_COMPONENT: 'the parts of a record', ANNOTATION_TYPE: 'annotations' }
  /** An annotation of their own: does it fit here, and does it get the values it asks for? */
  function checkLabel(a, cls, place) {
    const said = cls.annotations.find(x => x.name === 'Target')?.args.value
    const allowed = said && (said.t === 'array' ? said.items : [said]).map(v => v.name)
    if (allowed && !allowed.includes(place) && !(place === 'ANNOTATION_TYPE' && allowed.includes('TYPE')) && !(place === 'RECORD_COMPONENT' && allowed.some(p => ['FIELD', 'METHOD', 'PARAMETER'].includes(p)))) fail(`@${a.name} doesn’t fit here`, a.line, `Its @Target says that it belongs on ${allowed.map(p => PLACES[p] ?? p).join(' or ')}.`)
    for (const k of Object.keys(a.args)) if (!cls.methods.some(m => m.name === k)) fail(`@${a.name} has nothing called ${k}`, a.line, cls.methods.length ? didYouMean(k, cls.methods.map(m => m.name)) ?? `It knows ${cls.methods.map(m => m.name).join(', ')}.` : 'It takes no values, so leave the brackets out.')
    const missing = cls.methods.find(m => !m.fallback && !(m.name in a.args))
    if (missing) fail(`@${a.name} needs a value for ${missing.name}`, a.line, missing.name === 'value' ? `Write it in brackets: @${a.name}( … ).` : `Write @${a.name}(${missing.name} = …), or give it a default in the annotation.`)
    for (const m of cls.methods) { const v = a.args[m.name]; if (v?.t === 'literal') mustFit(typeof v.value === 'string' ? type('String') : typeof v.value === 'boolean' ? type('boolean') : { ...type('int'), fixed: true }, { ...m.returns, dims: 0 }, v.line ?? a.line) }
  }

  // ---- Can a value go there? ----
  const LOSSY = { double: ['can’t go into', 'without losing its decimals', 'a double'], long: ['can’t go into', 'because it may be too big for it', 'a long'] }
  function mustFit(from, to, line) {
    const answer = types.fits(from, to, isParam)
    if (answer === 'lossy') {
      const [verb, why, wider] = LOSSY[plain(from)] ?? ['can’t go into', 'as part of it could get lost', `a ${plain(from)}`]
      fail(`A ${plain(from)} ${verb} ${show(to)} ${why}`, line, `Convert it on purpose with (${plain(to)}), or declare ${wider}.`)
    }
    if (answer !== 'no') return
    if (from.name === 'void') fail('A void method gives back nothing, so there is no value to use here', line)
    if (from.name === 'null') fail(`null can’t go into ${show(to)}`, line, 'Only objects can be null.')
    if (to.name === 'ResponseEntity') fail(`${show(from)} can’t be used where ${show(to)} is needed`, line, 'Wrap it: ResponseEntity.ok( … ).')
    if (isBox(to) && plain(from) === 'int' && plain(to) === 'long') fail(`${show(from)} can’t be used where Long is needed`, line, 'Put an L behind the number, like 5L.')
    fail(`${show(from)} can’t be used where ${show(to)} is needed`, line, 'Java checks that every value has the declared type.')
  }

  // ---- Which method is meant? ----
  const swapped = (t, names) => (names ? types.swap(t, names) : t)
  /** Java first tries without turning an int into an Integer, and then takes the most exact one. */
  function closest(good, given) {
    const plainly = good.filter(o => !o.params.at(-1)?.many)
    const few = plainly.length ? plainly : good
    const same = few.filter(o => o.params.every((p, i) => !given[i] || given[i].name === 'null' || isPrimitive(given[i]) === isPrimitive(p.type)))
    const goes = (a, b) => a.params.length === b.params.length && a.params.every((p, i) => showType(p.type) === showType(b.params[i].type) || b.params[i].type.name === 'Object' || types.fits(p.type, b.params[i].type, isParam) === 'yes')
    return (same.length ? same : few).reduce((a, b) => (goes(b, a) && !goes(a, b) ? b : a))
  }
  /** The one of these that Java would call. Complains if the number of values, or one of them, can't be right. */
  function choose(options, given, what, line) {
    const sized = options.filter(o => takes(o.params, given.length))
    if (!sized.length) {
      const [{ params }] = options
      fail(`${what} needs ${params.length ? `(${params.map(p => `${showType(p.type)} ${p.name}`).join(', ')})` : 'no values'}, but was given ${given.length}`, line)
    }
    const wrong = o => o.params.findIndex((p, i) => !p.many && ['no', 'lossy'].includes(types.fits(given[i], swapped(p.type, o.names), isParam)))
    const good = sized.filter(o => wrong(o) < 0)
    if (good.length) return closest(good, given)
    const [first] = sized
    const at = wrong(first)
    const to = swapped(first.params[at].type, first.names)
    if (given[at].name === 'void' || types.fits(given[at], to, isParam) === 'lossy') mustFit(given[at], to, line)
    return fail(`${what} needs ${show(to)} for ${first.params[at].name}, but was given ${show(given[at])}`, line)
  }
  /** Which version runs is settled here, by the types, and not later by the values. */
  const settle = (n, options, given, what) => {
    const hit = choose(options, given, what, n.line)
    if (options.length === 1 || given.every(Boolean)) n.meant = hit.method
    return hit
  }
  const top = cls => { let c = cls; while (c?.outer) c = c.outer; return c }
  /** The methods of a type with this name, the nearest first. `names` says what T stands for. */
  const methodsOf = (t, name) => family(classes.get(t.name)).flatMap(c => c.methods.filter(m => m.name === name).map(m => ({ ...m, method: m, home: c, names: types.viewed(t, c) })))
  const resultOf = o => (o.generics.length && findAll(o.returns, x => o.generics.includes(x.name)).length ? null : swapped(o.returns, o.names))

  // Can control reach the end of this statement? Follows Java's own rules.
  const always = e => !e || (e.t === 'literal' && e.value === true)
  const leaves = (s, label) => findAll(s, n => n.t === 'break' && n.label === label).length > 0
  function breaks(s) {
    if (!s) return false
    if (s.t === 'break') return !s.label
    if (s.t === 'block') return s.body.some(breaks)
    if (s.t === 'if') return breaks(s.then) || breaks(s.otherwise)
    if (s.t === 'try') return breaks(s.body) || s.catches.some(c => breaks(c.body))
    if (s.t === 'synchronized' || s.t === 'using') return breaks(s.body)
    return false
  }
  function finishes(s) {
    switch (s.t) {
      case 'return': case 'throw': case 'break': case 'continue': case 'yield': return false
      case 'block': return s.body.every(finishes)
      case 'synchronized': case 'using': return finishes(s.body)
      case 'label': return finishes(s.body) || leaves(s.body, s.name)
      case 'if': return !s.otherwise || finishes(s.then) || finishes(s.otherwise)
      case 'while': case 'for': return !always(s.test) || breaks(s.body)
      case 'do': return !always(s.test) || breaks(s.body)
      case 'try': return s.last && !finishes(s.last) ? false : finishes(s.body) || s.catches.some(c => finishes(c.body))
      case 'expression': {
        if (s.value.t !== 'switch') return true
        const { cases } = s.value
        return !(s.value.complete || cases.some(c => !c.labels)) || cases.some(c => c.body.bare || breaks(c.body)) || (cases.some(c => c.arrow) ? cases.some(c => finishes(c.body)) : finishes(cases.at(-1).body))
      }
      default: return true
    }
  }
  // Returns in the method itself, not inside its lambdas.
  const returnsIn = s => {
    if (!s) return []
    switch (s.t) {
      case 'return': return [s]
      case 'block': return s.body.flatMap(returnsIn)
      case 'if': return [...returnsIn(s.then), ...returnsIn(s.otherwise)]
      case 'try': return [...returnsIn(s.body), ...s.catches.flatMap(c => returnsIn(c.body)), ...returnsIn(s.last)]
      case 'while': case 'do': case 'for': case 'forEach': case 'synchronized': case 'using': case 'label': return returnsIn(s.body)
      case 'expression': return s.value.t === 'switch' ? s.value.cases.flatMap(c => returnsIn(c.body)) : []
      default: return []
    }
  }

  // ---- Does a switch think of everything? ----
  const childrenOf = cls => (cls.permits ? cls.permits.map(t => classes.get(t.name)).filter(Boolean) : [...classes.values()].filter(c => parentsOf(c).some(p => p.name === cls.name)))
  const total = (row, t) => row.all || (row.type && !row.parts && (row.type.name === 'var' || row.type.name === t.name || isA(t.name, row.type.name) === true))
  /** Which values of type `t` none of these patterns catch. */
  function leftOut(t, rows) {
    if (rows.some(r => total(r, t))) return []
    const cls = classes.get(t.name)
    if (cls?.kind === 'enum') return cls.constants.map(c => c.name).filter(n => !rows.some(r => r.constant === n))
    if (cls?.mods.has('sealed')) return [...new Set(childrenOf(cls).flatMap(c => leftOut(type(c.name), rows)))]
    const mine = cls?.kind === 'record' ? rows.filter(r => r.parts && r.type.name === t.name) : []
    return mine.length && everyCase(cls.components.map(c => c.type), mine.map(r => r.parts)) ? [] : [cls ? called(cls) : show(t)]
  }
  function everyCase([first, ...rest], rows) {
    if (!rows.length) return false
    if (!first) return true
    const cls = classes.get(first.name)
    const kinds = cls?.mods.has('sealed') ? childrenOf(cls).map(c => type(c.name)) : [first]
    return kinds.every(k => everyCase(rest, rows.filter(r => !leftOut(k, [r[0]]).length || r[0].parts).map(r => r.slice(1))))
  }

  // ---- The inside of a method, a constructor or a value ----
  function checkBody(cls, body, params, generics, { returns = null, isStatic = false, around = null, throws = null, where = null, making = false } = {}) {
    const homes = outers(cls)
    const fields = new Set(homes.flatMap(c => [...c.fields.map(f => f.name), ...c.constants.map(k => k.name), ...(c.components ?? []).map(k => k.name)]))
    const methods = new Set(homes.flatMap(c => [...c.methods.map(m => m.name), ...(c.components ?? []).map(k => k.name)]))
    const inTests = known.inTests?.isTest(top(cls)) ? known.inTests : null // what only test classes may call
    const openEnded = homes.some(c => parentsOf(c).some(p => !classes.has(p.name)))
    const me = typeOf(cls)
    let allowed = throws // checked exceptions somebody deals with; null means anything goes
    let raised = null // inside a try: what its body can throw, and '?' if we can't tell
    let lambdas = 0

    // ---- Names. A class inside a method sees the variables around it, but its own fields come first. ----
    const find = (name, env) => {
      for (let e = env; e; e = e.up) {
        if (e.vars.has(name)) return { v: e.vars.get(name), env: e }
        if (e.wall?.has(name)) return null
      }
      return null
    }
    const declare = (env, name, line, set, t = null, more = {}) => {
      for (let e = env; e; e = e.wall ? null : e.up) if (e.vars.has(name)) fail(`There is already a variable called ${name} here`, line)
      env.vars.set(name, { writes: set ? 1 : 0, captured: null, set, line, type: t, ...more })
    }
    const open = (up, by = null) => ({ vars: new Map(), up, by })
    const allNames = env => { const out = []; for (let e = env; e; e = e.up) out.push(...e.vars.keys()); return out }
    function fieldType(name) {
      for (let c = cls; c; c = c.outer) for (const home of family(c)) {
        const f = home.fields.find(x => x.name === name) ?? home.components?.find(x => x.name === name)
        if (f) return swapped(f.type, home === c ? null : types.viewed(typeOf(c), home))
        if (home.constants.some(k => k.name === name)) return type(home.name)
      }
      return null
    }
    function name(node, env, write) {
      const hit = find(node.name, env)
      if (!hit) {
        if (fields.has(node.name)) return fieldType(node.name)
        if (!write && (typeNames.has(node.name) || PRIMITIVES.has(node.name))) return { ...type(node.name), isClass: true }
        return fail(`There is nothing called ${node.name} here`, node.line, didYouMean(node.name, [...allNames(env), ...fields, ...typeNames]))
      }
      let by = null
      for (let e = env; e !== hit.env; e = e.up) by = e.by ?? by
      const { v } = hit
      if (write) { if (++v.writes > 1 && v.fixed) fail(`${node.name} is final, so it can’t be given a new value`, node.line) } else if (!v.set && v.writes === 0) fail(`${node.name} might not have a value yet`, node.line)
      if (by) v.captured ??= { line: node.line, by }
      if (v.captured && v.writes > 1) fail(`${node.name} changes, so ${v.captured.by === 'class' ? 'a class inside the method' : 'a lambda'} can’t use it`, v.captured.line, `A ${v.captured.by} may only use variables that never change after they are set.`)
      return v.type
    }
    const bindAll = (p, t, env) => {
      if (p.type.name !== 'var') checkType(p.type, generics)
      if (p.bind) env.vars.set(p.bind, { writes: 1, set: true, captured: null, type: p.type.name === 'var' ? t : p.type })
      const made = classes.get(p.type.name)
      if (p.parts && made?.kind !== 'record') fail(`${p.type.name} is no record, so it can’t be taken apart like this`, p.line)
      if (p.parts && p.parts.length !== made.components.length) fail(`${called(made)} has ${made.components.length} parts, not ${p.parts.length}`, p.line)
      p.parts?.forEach((part, i) => bindAll(part, made.components[i].type, env))
    }

    /** Only code in the same class may use what's private. */
    function mayUse(member, home, what, line) {
      if (member.mods?.has('private') && top(home) !== top(cls)) fail(`${what} is private to ${called(home)}`, line, 'Call one of its public methods instead.')
    }
    const fieldIn = (home, name) => { for (const c of family(home)) { const f = c.fields.find(x => x.name === name) ?? c.components?.find(x => x.name === name); if (f) return { f, home: c } } return null }
    /** A final field gets its one value while its object is being made. */
    function mayChange({ t, name: field, on, line }) {
      let hit = null
      if (t === 'name') for (let c = cls; c && !hit; c = c.outer) hit = fieldIn(c, field)
      else if (on.type) hit = fieldIn(classes.get(on.type.name), field)
      if (!hit) return
      const { f, home } = hit
      const first = making && !lambdas && home === cls && !f.value && (t === 'name' || on.t === 'this')
      if (home.kind === 'record' && !f.mods?.has('static') && !first) fail(`A record can’t be changed, so ${field} is fixed`, line, 'Create a new record with the new value.')
      if ((f.mods?.has('final') || home.kind === 'interface') && !first) fail(`${field} is final, so it can’t be given a new value`, line)
    }

    // ---- Calls ----
    const announce = (list, what, line) => {
      list?.forEach(t => raised?.add(t.name))
      for (const t of list ?? []) if (allowed && isChecked(t.name) && !allowed.some(a => isA(t.name, a) !== false)) fail(`${what} can throw ${show(t)}, and nobody deals with it here`, line, `Catch it with try and catch, or add throws ${show(t)} ${where ? `to ${where}` : 'to the method'}.`)
    }
    function ownCall(n, given) {
      if (n.name === 'this' || n.name === 'super') {
        const target = n.name === 'this' ? cls : classes.get(cls.parent?.name)
        if (target) announce(constructorOf(target, given, `new ${called(target)}`, n.line, cls.parent && n.name === 'super' ? types.viewed(me, target) : null).throws, `new ${called(target)}()`, n.line)
        return null
      }
      for (let c = cls; c; c = c.outer) {
        const options = methodsOf(typeOf(c), n.name)
        if (!options.length) { if (!given.length && c.components?.some(k => k.name === n.name)) return c.components.find(k => k.name === n.name).type; continue }
        const hit = settle(n, options, given, n.name)
        if (isStatic && c === cls && !hit.mods.has('static')) fail(`${n.name}() belongs to an object, so a static method can’t call it`, n.line)
        announce(hit.throws, `${n.name}()`, n.line)
        return resultOf(hit)
      }
      const known = inTests?.gives(null, n.name, given, n, fail)
      if (known !== undefined) return known
      if (isWait(n, given)) { if (isStatic) fail('wait() belongs to an object, so a static method can’t call it', n.line); announce(INTERRUPTED, 'wait()', n.line) }
      return isJob(n.name) ? type(JOBS[n.name][0]) : n.name === 'name' ? type('String') : n.name === 'ordinal' ? type('int') : null
    }
    function callOn(t, n, given) {
      if (isWait(n, given) && !t.isClass && !(classes.get(t.name) && methodsOf(t, 'wait').length)) { announce(INTERRUPTED, 'wait()', n.line); return type('void') }
      const target = classes.get(t.name)
      const special = !target && inTests?.gives(t.name, n.name, given, n, fail)
      if (special) return special
      // thenReturn( … ) has to give what the method gives.
      if (t.name === 'OngoingStubbing' && n.name === 'thenReturn' && t.args[0]) given.forEach(g => mustFit(g, t.args[0], n.line))
      if (t.isClass) {
        if (!target) { announce(libraryThrows(t.name, n.name, given), `${t.name}.${n.name}()`, n.line); n.long = given.some(g => plain(g) === 'long'); return givesStatic(t.name, n.name, given) }
        const options = methodsOf(typeOf(target), n.name).filter(o => o.mods.has('static'))
        if (!options.length) return n.name === 'values' ? type(t.name, [], 1) : n.name === 'valueOf' ? type(t.name) : null
        const hit = settle(n, options, given, `${called(target)}.${n.name}`)
        mayUse(hit, hit.home, `${n.name}()`, n.line)
        announce(hit.throws, `${n.name}()`, n.line)
        return resultOf({ ...hit, names: null, generics: [...hit.generics, ...(target.typeParams ?? [])] })
      }
      if (!target || t.dims) {
        if (!t.dims && doesNot(t.name, n.name)) {
          const other = Object.keys(TABLES).find(k => isA(k, t.name) && !doesNot(k, n.name))
          fail(`${t.name} has no method ${n.name}() here`, n.line, other ? `${other} has it, but this variable only promises to be a ${t.name}.` : didYouMean(n.name, Object.keys(LIBRARY[TABLES[t.name]])) ?? 'It may exist in real Java, but this small version doesn’t have it.')
        }
        if (n.name === 'remove' && given.length === 1) {
          // remove(3) takes out what's at place 3, but remove(Integer) looks for that number.
          n.byValue = !given[0] || !isPrimitive(given[0])
          return isA(t.name, 'Map') ? t.args[1] ?? null : isA(t.name, 'List') && !n.byValue ? t.args[0] ?? null : type('boolean')
        }
        announce(libraryThrows(t.name, n.name, given), `${n.name}()`, n.line)
        return gives(t, n.name)
      }
      const options = methodsOf(t, n.name)
      if (options.length) {
        const hit = settle(n, options, given, `${called(target)}.${n.name}`)
        mayUse(hit, hit.home, `${n.name}()`, n.line)
        announce(hit.throws, `${n.name}()`, n.line)
        return resultOf(hit)
      }
      const part = !given.length && target.components?.find(c => c.name === n.name)
      if (part) return swapped(part.type, types.viewed(t, target))
      if (isJob(n.name)) return type(JOBS[n.name][0])
      if (target.kind === 'enum' && ['name', 'ordinal', 'compareTo', 'getDeclaringClass'].includes(n.name)) return type(n.name === 'name' ? 'String' : 'int')
      if (n.name === 'getClass' || (target.label && n.name === 'annotationType')) return type('Class', [type('?')])
      if (isOpen(target)) return null
      const got = /^get[A-Z]/.test(n.name) && target.components?.find(c => c.name.toLowerCase() === n.name.slice(3).toLowerCase())
      const owner = [...classes.values()].find(c => c !== target && isA(c.name, target.name) === true && c.methods.some(m => m.name === n.name))
      return fail(`${called(target)} has no method ${n.name}()`, n.line, got ? `It’s a record, so the method is called ${got.name}(), without get.`
        : owner ? `${called(owner)} has it, but this variable only promises to be a ${called(target)}.`
        : family(target).some(c => c.fields.some(f => f.name === n.name)) ? `${n.name} is a field. Give the class a method that returns it.`
        : didYouMean(n.name, family(target).flatMap(c => [...c.methods.map(m => m.name), ...(c.components ?? []).map(k => k.name)])))
    }
    /** Is there an object of this class around the code? */
    const hasOne = wanted => {
      for (let c = cls, still = !isStatic; c; still = still && c.kind === 'class' && !c.mods.has('static'), c = c.outer) if (c.local || (still && isA(c.name, wanted.name) !== false)) return true
      return false
    }
    function create(n, env) {
      checkType(n.type, generics)
      const given = n.args.map(a => expr(a, env))
      const target = classes.get(n.type.name)
      const what = target && called(target)
      if (n.body) {
        const isFace = target ? target.kind === 'interface' : n.type.name in FACES || !(LIBRARY_CLASSES.has(n.type.name) || n.type.name in EXCEPTIONS)
        Object.assign(n.body, isFace ? { supers: [n.type], parent: null } : { parent: n.type.name === 'Object' ? null : n.type })
        if (target && !isFace) choose(constructorsOf(target), given, `new ${what}`, n.line)
        classes.set(n.body.name, n.body)
        typeNames.add(n.body.name)
        checkClass(n.body, env, generics)
        return n.type
      }
      if (!target) return n.type
      if (target.kind === 'interface') fail(`${what} is an interface, so it can’t be created with new`, n.line, 'Create one of the classes that implement it.')
      if (target.mods.has('abstract')) fail(`${what} is abstract, so it can’t be created with new`, n.line, 'Create one of the classes that extend it.')
      if (target.kind === 'enum') fail(`${what} is an enum, so it can’t be created with new`, n.line, `Its values are ${target.constants.map(c => `${what}.${c.name}`).join(', ')}.`)
      if (target.outer && target.kind === 'class' && !target.local && !target.mods.has('static') && target.outer.kind !== 'interface' && !hasOne(target.outer)) fail(`${what} belongs to an object of ${called(target.outer)}, so it can’t be created without one`, n.line, `Write static in front of class ${what}.`)
      announce(constructorOf(target, given, `new ${what}`, n.line, n.type.args.length ? types.viewed(n.type, target) : null).throws, `new ${what}()`, n.line)
      return n.type
    }

    // ---- Expressions. Each gives back its type, or null if that isn't known. ----
    function expr(n, env) {
      if (!n) return null
      switch (n.t) {
        case 'literal': return n.value === null ? NOTHING : typeof n.value === 'string' ? type('String') : typeof n.value === 'boolean' ? type('boolean') : n.long ? type('long') : { ...type('int'), fixed: true }
        case 'double': return type('double')
        case 'char': return { ...type('char'), fixed: true }
        case 'name': return name(n, env, false)
        case 'this': case 'super':
          if (isStatic) fail(`A static method has no ${n.t}`, n.line)
          return n.of ? type(n.of) : n.t === 'super' ? cls.parent : me
        case 'field': {
          const on = expr(n.on, env)
          if (!on) return null
          n.on.type = on
          if (on.dims) return n.name === 'length' ? type('int') : null
          const home = classes.get(on.name)
          if (!home) return on.isClass ? constantOf(on.name) : null
          if (on.isClass && home.nested.some(c => (c.shown ?? c.name) === n.name)) return { ...type(home.nested.find(c => (c.shown ?? c.name) === n.name).name), isClass: true }
          if (home.constants.some(k => k.name === n.name)) return type(home.name)
          const hit = fieldIn(home, n.name)
          if (!hit) return isOpen(home) ? null : fail(`${called(home)} has nothing called ${n.name}`, n.line, didYouMean(n.name, family(home).flatMap(c => [...c.fields, ...(c.components ?? [])].map(f => f.name))))
          if (hit.home.kind === 'record' && !hit.f.mods && top(hit.home) !== top(cls)) fail(`${n.name} is private to ${called(hit.home)}`, n.line, `Records are read with a method: .${n.name}()`)
          mayUse(hit.f, hit.home, n.name, n.line)
          return swapped(hit.f.type, on.isClass ? null : types.viewed(on, hit.home))
        }
        case 'call': {
          if (!n.on && !methods.has(n.name) && !openEnded && !['this', 'super', 'getClass', 'hashCode', 'toString', 'equals', 'name', 'ordinal', 'values', 'valueOf', 'wait', 'notify', 'notifyAll'].includes(n.name) && !known.calls?.has(n.name) && !inTests?.calls.has(n.name)) fail(`There is no method called ${n.name}() here`, n.line, typeNames.has(n.name) ? `To create one, write new ${n.name}( … ).` : didYouMean(n.name, [...methods, ...(inTests?.calls ?? [])]))
          const on = n.on && expr(n.on, env)
          const given = n.args.map(a => expr(a, env))
          if (!n.on) return ownCall(n, given)
          if (!on) raised?.add('?')
          return on ? callOn(on, n, given) : n.name === 'remove' && given.length === 1 ? ((n.byValue = !isPrimitive(given[0])), null) : null
        }
        case 'new': return create(n, env)
        case 'newArray': {
          checkType(n.type, generics)
          n.items?.forEach(i => mustFit(expr(i, env), n.type, i.line))
          n.sizes?.forEach(i => expr(i, env))
          return { ...n.type, dims: n.type.dims + (n.sizes?.length ?? 1) }
        }
        case 'lambda': {
          const inner = open(env, 'lambda')
          n.names.forEach(v => declare(inner, v, n.line, true))
          const before = [allowed, raised]
          allowed = raised = null
          lambdas++
          if (n.body.t === 'block') stmt(n.body, inner); else expr(n.body, inner)
          lambdas--;
          [allowed, raised] = before
          return null
        }
        case 'methodRef': expr(n.on, env); return null
        case 'binary': return binary(n, expr(n.left, env), expr(n.right, env))
        case 'ternary': {
          expr(n.test, env)
          const [a, b] = [expr(n.yes, env), expr(n.no, env)]
          if (!a || !b) return null
          if (plain(a) && plain(b) && plain(a) !== plain(b)) { const both = together(a, b); n.wide = both?.name; return both }
          return showType(a) === showType(b) ? { ...a, fixed: a.fixed && b.fixed } : a.name === 'null' && !isPrimitive(b) ? b : b.name === 'null' && !isPrimitive(a) ? a : null
        }
        case 'classLiteral': return type('Class', [type(n.name, [], n.array ?? 0)])
        case 'cast': checkType(n.type, generics); expr(n.value, env); return n.type
        case 'instanceof': bindAll(n, expr(n.value, env), env); return type('boolean')
        case 'unary': { const t = expr(n.value, env); return n.op === '!' ? type('boolean') : t?.fixed ? t : together(t, type('int')) }
        case 'step': { const t = n.target.t === 'name' ? name(n.target, env, true) : expr(n.target, env); if (n.target.t !== 'name' || !find(n.target.name, env)) mayChange(n.target); return t }
        case 'assign': {
          const from = expr(n.value, env)
          const to = n.target.t === 'name' ? name(n.target, env, true) : expr(n.target, env)
          if (n.op === '=') mustFit(from, to, n.line)
          if (n.target.t === 'field' || (n.target.t === 'name' && !find(n.target.name, env))) mayChange(n.target)
          n.to = isPrimitive(to) ? to : null
          return to
        }
        case 'index': { const t = expr(n.on, env); expr(n.at, env); return t?.dims ? elementOf(t) : null }
        case 'switch': return switchOf(n, env)
        default: return null
      }
    }
    function binary(n, a, b) {
      if (n.op === '+' && (isText(a) || isText(b))) { n.text = true; return type('String') }
      if (['&&', '||', '<', '>', '<=', '>='].includes(n.op)) return type('boolean')
      if (n.op === '==' || n.op === '!=') {
        if (isBox(a) && isBox(b)) fail(`${n.op} doesn’t compare the values of two ${a.name}s`, n.line, `It asks whether both are the very same object, which goes wrong from 128 on. Use ${n.op === '!=' ? '!' : ''}a.equals(b).`)
        return type('boolean')
      }
      if (plain(a) === 'boolean' && plain(b) === 'boolean') return type('boolean')
      const both = ['<<', '>>', '>>>'].includes(n.op) ? together(a, type('int')) : together(a, b)
      if (!both) return null
      n.whole = both.name // int and long run over at different places
      return { ...both, fixed: a.fixed && b.fixed }
    }
    function switchOf(n, env) {
      const t = expr(n.value, env)
      const names = n.cases.flatMap(c => (c.labels ?? []).filter(l => l.t === 'name').map(l => l.name))
      let on = t && !t.dims ? t : null
      if (!on && names.length) { const fitting = [...classes.values()].filter(c => c.kind === 'enum' && names.every(x => c.constants.some(k => k.name === x))); if (fitting.length === 1) on = type(fitting[0].name) }
      const home = on && classes.get(on.name)
      const rows = []
      let result
      for (const c of n.cases) {
        const inner = open(env)
        for (const l of c.labels ?? []) {
          if (l.t === 'pattern') {
            if (rows.some(r => r.type && total(r, l.type))) fail('This case is never reached, because one above it already takes these', l.line)
            bindAll(l, on, inner)
          } else if (l.t === 'name') {
            if (home?.kind === 'enum' && !home.constants.some(k => k.name === l.name)) fail(`${called(home)} has no ${l.name}`, l.line, didYouMean(l.name, home.constants.map(k => k.name)))
          } else if (l.t !== 'default') expr(l, inner)
        }
        if (c.when) expr(c.when, inner)
        if (!c.when) rows.push(...(c.labels ?? [{ t: 'default' }]).map(l => (l.t === 'default' ? { all: true } : l.t === 'pattern' ? l : { constant: l.t === 'field' ? l.name : l.t === 'name' ? l.name : null, line: l.line })))
        const given = c.body.bare ? expr(c.body.value, inner) : (stmt(c.body, inner), undefined)
        if (given !== undefined) result = result === undefined || (result && given && showType(result) === showType(given)) ? given : null
      }
      const modern = n.cases.some(c => (c.labels ?? []).some(l => l.t === 'pattern' || (l.t === 'literal' && l.value === null)))
      if (rows.some(r => r.all) || (n.alone && !modern)) return result ?? null
      if (home && (home.kind === 'enum' || home.mods.has('sealed') || home.kind === 'record')) {
        const missing = leftOut(on, rows)
        if (missing.length) fail(`This switch says nothing about ${missing.join(', ')}`, n.line, 'Add a case for it. Java wants an answer for every possible value.')
        n.complete = true
      } else if (!modern || (on && !rows.some(r => r.type && total(r, on)))) {
        if (on ? !home || !isParam(on.name) : rows.every(r => r.constant === null)) fail('This switch needs a default', n.line, 'Without one, there is no answer for all the other values.')
      }
      return result ?? null
    }

    // ---- Statements ----
    function sequence(body, env) {
      body.forEach((s, i) => {
        stmt(s, env)
        if (i === body.length - 1 || finishes(s)) return
        if (['return', 'throw', 'break', 'continue'].includes(s.t)) fail(`This line can never run, because of the ${s.t} before it`, body[i + 1].line)
        if (s.t !== 'yield') fail('This line can never run, because the lines above it never get to their end', body[i + 1].line)
      })
    }
    function stmt(s, env) {
      if (!s) return
      switch (s.t) {
        case 'block': return sequence(s.body, open(env))
        case 'variables':
          checkType(s.type, generics)
          for (const v of s.vars) {
            const t = expr(v.value, env)
            if (s.type.name === 'var' && t?.name === 'null') fail(`Java can’t tell what ${v.name} is from null`, s.line, 'Write its type instead of var.')
            if (v.value) mustFit(t, s.type, s.line)
            declare(env, v.name, s.line, Boolean(v.value), s.type.name === 'var' ? t && { ...t, fixed: false } : s.type, { fixed: s.fixed })
          }
          return
        case 'expression': expr(s.value, env); return
        case 'if': {
          const inner = open(env)
          expr(s.test, inner)
          stmt(s.then, inner)
          stmt(s.otherwise, open(env))
          // if (!(x instanceof T t)) return; leaves t usable afterwards
          if (s.test.t === 'unary' && !finishes(s.then)) for (const [k, v] of inner.vars) env.vars.set(k, v)
          return
        }
        case 'while': case 'do': { const inner = open(env); expr(s.test, inner); return stmt(s.body, inner) }
        case 'for': { const inner = open(env); stmt(s.start, inner); expr(s.test, inner); s.step.forEach(x => expr(x, inner)); return stmt(s.body, inner) }
        case 'forEach': {
          checkType(s.type, generics)
          const each = elementOf(expr(s.items, env))
          mustFit(each, s.type, s.line)
          const inner = open(env)
          declare(inner, s.name, s.line, true, s.type.name === 'var' ? each : s.type, { fixed: s.fixed })
          return stmt(s.body, inner)
        }
        case 'return': { const t = expr(s.value, env); if (s.value && !lambdas && returns && returns.type.name !== 'void') mustFit(t, returns.type, s.line); return }
        case 'yield': expr(s.value, env); return
        case 'throw': {
          const t = expr(s.value, env)
          const again = s.value.t === 'name' && find(s.value.name, env)?.v.caught
          raised?.add(t && !again ? t.name : '?')
          if (t && !again && allowed && isChecked(t.name) && !allowed.some(a => isA(t.name, a) !== false)) fail(`${show(t)} is a checked exception, but ${where ?? 'this method'} doesn’t mention it`, s.line, `Write throws ${show(t)} after the brackets, or let ${show(t)} extend RuntimeException.`)
          return
        }
        case 'label': return stmt(s.body, env)
        case 'break': case 'continue':
          return
        case 'synchronized': {
          const t = expr(s.on, env)
          if (isPrimitive(t)) fail(`synchronized needs an object to lock, not ${t.name}`, s.line)
          return stmt(s.body, env)
        }
        case 'using': {
          const inner = open(env)
          stmt(s.decl, inner)
          const t = inner.vars.get(s.name)?.type
          const own = t && classes.get(t.name)
          if (own && isA(own.name, 'AutoCloseable') === false) fail(`${show(t)} can’t be opened in the brackets of try, because it isn’t AutoCloseable`, s.line, `Write class ${own.name} implements AutoCloseable, and give it a method close().`)
          if (t) announce(own ? family(own).flatMap(c => c.methods).find(m => m.name === 'close' && !m.params.length)?.throws : libraryThrows(t.name, 'close', []), `close(), which happens at the end of this try,`, s.line)
          return stmt(s.body, inner)
        }
        case 'try': {
          const before = [allowed, raised]
          if (allowed) allowed = [...allowed, ...s.catches.flatMap(c => c.types.map(t => t.name))]
          raised = new Set()
          stmt(s.body, env)
          const inside = [...raised];
          [allowed, raised] = before
          const names = s.catches.flatMap(c => c.types.map(t => t.name))
          inside.filter(x => !names.some(c => isA(x, c) === true)).forEach(x => raised?.add(x))
          for (const name of names) {
            const isNever = isChecked(name) && !['Exception', 'Throwable'].includes(name) && !inside.some(x => x === '?' || isA(x, name) !== false || isA(name, x) !== false)
            if (isNever) fail(`Nothing in this try can throw ${name}, so there is nothing to catch`, s.line, 'Take that catch away.')
          }
          for (const c of s.catches) { c.types.forEach(t => checkType(t, generics)); const inner = open(env); declare(inner, c.name, s.line, true, c.types.length === 1 ? c.types[0] : null, { caught: true }); stmt(c.body, inner) }
          return stmt(s.last, env)
        }
        case 'localClass': collect(s.cls); typeNames.add(s.cls.name); return checkClass(s.cls, env, generics)
      }
    }

    const env = open(around, around && 'class')
    if (around) env.wall = new Set(family(cls).flatMap(c => [...c.fields.map(f => f.name), ...(c.components ?? []).map(k => k.name)]))
    for (const p of params) { checkType(p.type, generics); checkAnnotations(p.annotations, 'PARAMETER'); declare(env, p.name, p.line, true, p.type, { fixed: p.fixed }) }
    if (body.t !== 'block') return expr(body, env)
    // A label has to stand around the break that names it.
    const labels = (node, seen) => {
      if (Array.isArray(node)) return node.forEach(n => labels(n, seen))
      if (!node || typeof node !== 'object' || node instanceof Set || node.t === 'class') return
      if ((node.t === 'break' || node.t === 'continue') && node.label && !seen.includes(node.label)) fail(`There is no loop called ${node.label} around this line`, node.line)
      const next = node.t === 'label' ? [...seen, node.name] : seen
      for (const [k, v] of Object.entries(node)) if (k !== 'outer' && k !== 'owner') labels(v, next)
    }
    labels(body, [])
    sequence(body.body, open(env))
    if (!returns) return null
    const all = returnsIn(body)
    if (returns.type.name === 'void') {
      const bad = all.find(r => r.value)
      if (bad) fail(`${returns.name} is void, so it can’t return a value`, bad.line, 'Replace void with the type you want to return.')
    } else {
      const bad = all.find(r => !r.value)
      if (bad) fail(`${returns.name} must return ${returns.type.name}, but this return gives nothing`, bad.line)
      if (finishes(body)) fail(`${returns.name} promises to return ${returns.type.name}, but can end without returning one`, returns.line)
    }
    return null
  }

  /** Does this constructor set the field? `fares = fares` only sets the parameter to itself. */
  function fills(body, params, field) {
    const hidden = params.some(p => p.name === field)
    if (findAll(body, n => n.t === 'call' && !n.on && n.name === 'this').length) return true // this(…) leaves it to another constructor
    return findAll(body, n => n.t === 'assign' && n.target.name === field && (n.target.t === 'field' ? n.target.on.t === 'this' : !hidden)).length > 0
  }

  // ---- Constructors ----
  const constructorsOf = cls => {
    const made = cls.constructors.map(c => ({ ...c, generics: [] }))
    if (cls.kind === 'record' && !made.some(c => c.compact || c.params.length === cls.components.length)) made.push({ params: cls.components, throws: [], generics: [] })
    return made.length ? made : [{ params: [], throws: [], generics: [], mods: cls.mods }]
  }
  const constructorOf = (cls, given, what, line, names = null) => choose(constructorsOf(cls).map(c => ({ ...c, names })), given, what, line)

  // ---- Classes and their parents ----
  const level = (m, home) => (m.mods.has('private') ? 0 : m.mods.has('public') || home.kind === 'interface' ? 3 : m.mods.has('protected') ? 2 : 1)
  const sameValues = (mine, theirs, names) => mine.length === theirs.length && mine.every((p, i) => {
    const want = swapped(theirs[i].type, names)
    return !want || isParam(want.name) || isParam(p.type.name) || (want.name === p.type.name && want.dims === p.type.dims)
  })
  /** Methods of its parents that this class has to write, or that it writes again. */
  function checkFamily(cls, generics) {
    const me = typeOf(cls)
    const above = family(cls).slice(1)
    const what = called(cls)
    for (const p of parentsOf(cls)) {
      const home = classes.get(p.name)
      if (!home || cls.kind === 'enum') continue
      const isParent = p === cls.parent
      if (home.kind === 'record' && isParent) fail(`${called(home)} is a record, so nothing can extend it`, cls.line)
      if (home.kind === 'enum' && isParent) fail(`${called(home)} is an enum, so nothing can extend it`, cls.line)
      if (home.mods.has('final') && isParent) fail(`${called(home)} is final, so nothing can extend it`, cls.line)
      if (!home.mods.has('sealed')) continue
      if (cls.spot || (home.permits && !home.permits.some(t => t.name === cls.name))) fail(`${called(home)} is sealed, and doesn’t permit ${cls.spot ? 'a class made on the spot' : what}`, cls.line, cls.spot ? null : `Add ${what} to its permits list.`)
      if (!['record', 'enum'].includes(cls.kind) && !['final', 'sealed', 'non-sealed'].some(m => cls.mods.has(m))) fail(`${what} belongs to a sealed type, so it must say who may extend it`, cls.line, cls.kind === 'interface' ? 'Write sealed or non-sealed in front of it.' : `Write final class ${what}, if nobody may.`)
    }
    for (const m of cls.methods) {
      if (isJob(m.name) && JOBS[m.name][1] === m.params.length && cls.kind !== 'interface') {
        if (m.name === 'equals' && m.params[0].type.name !== 'Object') { if (m.annotations.some(a => a.name === 'Override')) fail('equals() doesn’t override anything', m.line, 'Its value must be an Object: equals(Object other).') } else if (!m.mods.has('public')) fail(`${m.name}() must be public, because it is in every object`, m.line, `Write public in front of ${showType(m.returns)}.`)
      }
      if (OBJECT_KEEPS.includes(`${m.name}(${m.params.map(p => showType(p.type)).join()})`)) fail(`${m.name}() is final in Object, and every class extends that, so it can’t be written again`, m.line, 'Give it another name.')
      if (m.mods.has('static') || m.mods.has('private')) continue
      for (const home of above) {
        const names = types.viewed(me, home)
        const theirs = home.methods.find(x => x.name === m.name && !x.mods.has('static') && !x.mods.has('private') && sameValues(m.params, x.params, names))
        if (!theirs) continue
        if (theirs.mods.has('final')) fail(`${m.name}() is final in ${called(home)}, so it can’t be written again`, m.line)
        if (level(m, cls) < level(theirs, home)) fail(`${m.name}() must be ${LEVELS[level(theirs, home)]}, because it is in ${called(home)}`, m.line, `Write ${LEVELS[level(theirs, home)]} in front of ${showType(m.returns)}.`)
        const wanted = swapped(theirs.returns, names)
        if (wanted && !isParam(wanted.name) && !isParam(m.returns.name) && (isPrimitive(wanted) || isPrimitive(m.returns) || wanted.name === 'void' || m.returns.name === 'void') && showType(wanted) !== showType(m.returns)) fail(`${m.name}() gives back ${show(wanted)} in ${called(home)}, but ${show(m.returns)} here`, m.line, 'Both must promise the same.')
        for (const t of m.throws) if (isChecked(t.name) && !theirs.throws.some(x => isA(t.name, x.name) !== false)) fail(`${m.name}() in ${called(home)} doesn’t say it can throw ${show(t)}`, m.line, `Add throws ${show(t)} there too, or let ${show(t)} extend RuntimeException.`)
      }
      const library = [cls, ...above].flatMap(c => parentsOf(c)).find(p => !classes.has(p.name) && (FACES[p.name] ?? HALF_DONE[p.name])?.includes(`${m.name}/${m.params.length}`))
      if (library && cls.kind !== 'interface' && !m.mods.has('public')) fail(`${m.name}() must be public, because it is in ${library.name}`, m.line, `Write public in front of ${showType(m.returns)}.`)
    }
    if (cls.kind === 'interface' || cls.mods.has('abstract') || (cls.kind === 'enum' && cls.constants.length && cls.constants.every(c => c.body))) return
    const claim = home => {
      const via = parentsOf(cls).map(p => classes.get(p.name)).find(c => family(c).includes(home)) ?? home
      return cls.spot ? `This ${called(via)}` : home === cls ? what : via.kind === 'interface' && cls.kind !== 'interface' ? `${what} says it implements ${called(via)}, but` : `${what} extends ${called(via)}, but`
    }
    for (const home of [...(cls.kind === 'enum' ? [cls] : []), ...above]) {
      const names = types.viewed(me, home)
      const missing = home.methods.find(m => !m.body && !m.mods.has('private') && ![cls, ...above].some(c => c.methods.some(x => x.body && x.name === m.name && sameValues(x.params, m.params, names)) || (!m.params.length && c.components?.some(k => k.name === m.name))))
      if (!missing) continue
      const near = cls.methods.find(x => x.name === missing.name)
      fail(`${claim(home)} has no ${missing.name}()`, cls.line, near ? `Its ${missing.name}() takes other values. It must take (${missing.params.map(p => `${show(swapped(p.type, names) ?? p.type)} ${p.name}`).join(', ')}).` : null)
    }
    for (const c of [cls, ...above]) for (const p of parentsOf(c)) for (const job of FACES[p.name] ?? HALF_DONE[p.name] ?? []) {
      const [name, count] = job.split('/')
      if (!classes.has(p.name) && ![cls, ...above].some(x => x.methods.some(m => m.name === name && m.params.length === Number(count) && (m.body || x.kind === 'interface')))) fail(`${cls.spot ? `This ${p.name}` : `${what} ${p.name in HALF_DONE ? 'extends' : 'says it implements'} ${p.name}, but`} has no ${name}()`, cls.line)
    }
  }

  function checkClass(cls, around = null, more = new Set()) {
    const generics = new Set([...more, ...outers(cls).flatMap(c => c.typeParams ?? [])])
    const inside = extra => ({ around, ...extra })
    checkAnnotations(cls.annotations, cls.label ? 'ANNOTATION_TYPE' : 'TYPE')
    if (cls.label) for (const m of cls.methods) if (m.params.length) fail(`${m.name} can’t take values`, m.line, 'What an annotation holds is written like a method without values: String value();')
    if (cls.parent) {
      checkType(cls.parent, generics)
      if (classes.get(cls.parent.name)?.kind === 'interface') fail(`${cls.parent.name} is an interface. Use implements, not extends.`, cls.line)
    }
    for (const t of cls.supers) {
      checkType(t, generics)
      if (classes.has(t.name) && classes.get(t.name).kind !== 'interface') fail(`${t.name} is a class. Use extends, not implements.`, cls.line)
    }
    cls.components?.forEach(c => { checkType(c.type, generics); checkAnnotations(c.annotations, 'RECORD_COMPONENT') })
    const seen = new Set()
    for (const f of cls.fields) {
      if (seen.has(f.name)) fail(`${cls.name} has two fields called ${f.name}`, f.line)
      seen.add(f.name)
      checkAnnotations(f.annotations, 'FIELD')
      checkType(f.type, generics)
      if (cls.kind === 'record' && !f.mods.has('static')) fail('A record can’t have extra fields. List them in its brackets.', f.line)
      if (f.value) mustFit(checkBody(cls, f.value, [], generics, inside()), f.type, f.line)
    }
    const setup = cls.setup.filter(s => s.t === 'setup')
    for (const s of setup) checkBody(cls, s.body, [], generics, inside({ isStatic: s.mods.has('static'), making: true }))
    for (const f of cls.fields) {
      if (f.mods.has('final') && !f.mods.has('static') && !f.value && ['class', 'enum'].includes(cls.kind) && !setup.some(s => fills(s.body, [], f.name)) && !(cls.constructors.length && cls.constructors.every(k => fills(k.body, k.params, f.name)))) fail(`${f.name} is final but never gets a value`, f.line, `Set it in a constructor: this.${f.name} = ${f.name};`)
    }
    const signatures = new Set()
    for (const m of cls.methods) {
      const signature = `${m.name}(${m.params.map(p => p.type.name + p.type.dims).join()})`
      if (signatures.has(signature)) fail(`${cls.name} has two methods called ${m.name} with the same parameters`, m.line)
      signatures.add(signature)
      const all = new Set([...generics, ...m.generics])
      checkAnnotations(m.annotations, 'METHOD')
      checkType(m.returns, all)
      m.throws.forEach(t => checkType(t, all))
      if (m.annotations.some(a => a.name === 'Override')) {
        const above = family(cls).slice(1).some(c => c.methods.some(x => x.name === m.name && x.params.length === m.params.length))
        const outside = outers(cls).some(c => parentsOf(c).some(p => !classes.has(p.name)))
        if (!above && !outside && !isJob(m.name) && !cls.components?.some(c => c.name === m.name)) fail(`${m.name}() doesn’t override anything`, m.line, 'Check its name and parameters against the interface.')
      }
    }
    checkFamily(cls, generics)
    for (const m of cls.methods) {
      const all = new Set([...generics, ...m.generics])
      if (m.body) checkBody(cls, m.body, m.params, all, inside({ returns: { type: m.returns, name: `${m.name}()`, line: m.line }, isStatic: m.mods.has('static'), throws: m.throws.map(t => t.name), where: `${m.name}()` }))
      else m.params.forEach(p => { checkType(p.type, all); checkAnnotations(p.annotations, 'PARAMETER') })
    }
    const parent = classes.get(cls.parent?.name)
    const starts = (c, name) => { const [first] = c.body.body; return first?.t === 'expression' && first.value.t === 'call' && !first.value.on && first.value.name === name }
    if (parent && !cls.spot) {
      // Without super( … ), Java looks for a parent that needs no values.
      if (!cls.constructors.length) constructorOf(parent, [], called(parent), cls.line)
      for (const c of cls.constructors) if (!starts(c, 'super') && !starts(c, 'this')) constructorOf(parent, [], called(parent), c.line)
    }
    for (const c of cls.constructors) checkAnnotations(c.annotations, 'CONSTRUCTOR')
    for (const c of cls.constructors) checkBody(cls, c.body, c.params, generics, inside({ throws: c.throws.map(t => t.name), where: `the constructor of ${called(cls)}`, making: !c.compact }))
    for (const c of cls.constants) {
      const given = c.args.map(a => checkBody(cls, a, [], generics, { isStatic: true }))
      constructorOf(cls, given, c.name, c.line)
      if (c.body) checkClass(c.body)
    }
    cls.nested.forEach(c => checkClass(c, around, more))
  }
  program.types.forEach(c => checkClass(c))
}

/** Classes of the library that a class can extend, or that can be made on the spot. */
const LIBRARY_CLASSES = new Set(['Object', 'Thread', 'ArrayList', 'LinkedList', 'ArrayDeque', 'PriorityQueue', 'HashMap', 'LinkedHashMap', 'TreeMap', 'ConcurrentSkipListMap', 'HashSet', 'LinkedHashSet', 'TreeSet', 'Stack', 'ConcurrentHashMap', 'InputStream', 'OutputStream', 'Clock'])
