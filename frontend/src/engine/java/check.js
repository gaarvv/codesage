// The mistakes Java's compiler would catch, found before anything runs.
import { JavaError } from './parser.js'
import { LIBRARY_TYPES } from './library.js'
import { didYouMean, EXCEPTIONS } from './values.js'

const PRIMITIVES = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void', 'var'])

/** `known` lists the framework's types and annotations. */
export function check(program, known) {
  const classes = new Map()
  const collect = c => { classes.set(c.name, c); c.nested.forEach(collect) }
  program.types.forEach(collect)
  const typeNames = new Set([...classes.keys(), ...LIBRARY_TYPES, ...known.types, ...Object.keys(EXCEPTIONS)])

  const fail = (message, line, hint) => { throw new JavaError(message, line, hint) }
  const chain = cls => { const out = []; for (let c = cls; c && !out.includes(c); c = classes.get(c.parent?.name)) out.push(c); return out }
  const family = cls => [...chain(cls), ...chain(cls).flatMap(c => c.supers.map(s => classes.get(s.name)).filter(Boolean).flatMap(family))]
  const outers = cls => { const out = []; for (let c = cls; c; c = c.outer) out.push(...family(c)); return out }

  function checkType(t, generics) {
    if (!t) return
    if (!PRIMITIVES.has(t.name) && !generics.has(t.name) && !typeNames.has(t.name)) fail(`There is no class called ${t.name}`, t.line, didYouMean(t.name, typeNames) ?? (t.name === 'string' ? 'Did you mean String?' : null))
    if (t.args.some(a => PRIMITIVES.has(a.name) && !a.dims)) {
      const bad = t.args.find(a => PRIMITIVES.has(a.name)).name
      fail(`${bad} can’t go inside < >`, t.line, `Use the class version: ${{ int: 'Integer', long: 'Long', double: 'Double', boolean: 'Boolean', char: 'Character' }[bad] ?? 'Object'}.`)
    }
    t.args.forEach(a => checkType(a, generics))
  }
  function checkAnnotations(list) {
    for (const a of list) for (const k of TEXT_ONLY[a.name] ?? []) if (a.args[k]?.t === 'literal' && typeof a.args[k].value !== 'string') fail(`${k === 'value' ? `@${a.name}` : k} needs text here`, a.line, `Put it in double quotes: "${a.args[k].value}".`)
    for (const a of list) if (!known.annotations.has(a.name)) fail(`There is no annotation called @${a.name}`, a.line, didYouMean(a.name, known.annotations)?.replace('mean ', 'mean @') ?? null)
  }

  // Can control reach the end of this statement? Follows Java's own rules.
  const always = e => !e || (e.t === 'literal' && e.value === true)
  function breaks(s) {
    if (!s) return false
    if (s.t === 'break') return true
    if (s.t === 'block') return s.body.some(breaks)
    if (s.t === 'if') return breaks(s.then) || breaks(s.otherwise)
    if (s.t === 'try') return breaks(s.body) || s.catches.some(c => breaks(c.body))
    return false
  }
  function finishes(s) {
    switch (s.t) {
      case 'return': case 'throw': case 'break': case 'continue': case 'yield': return false
      case 'block': return s.body.every(finishes)
      case 'if': return !s.otherwise || finishes(s.then) || finishes(s.otherwise)
      case 'while': case 'for': return !always(s.test) || breaks(s.body)
      case 'do': return !always(s.test) || breaks(s.body)
      case 'try': return s.last && !finishes(s.last) ? false : finishes(s.body) || s.catches.some(c => finishes(c.body))
      case 'expression': return s.value.t !== 'switch' || !s.value.cases.some(c => !c.labels) || s.value.cases.some(c => c.body.bare || finishes(c.body) || breaks(c.body))
      default: return true
    }
  }

  function checkBody(cls, body, params, generics, { returns = null, isStatic = false } = {}) {
    const names = outers(cls)
    const fields = new Set(names.flatMap(c => [...c.fields.map(f => f.name), ...c.constants.map(k => k.name), ...(c.components ?? []).map(k => k.name)]))
    const methods = new Set(names.flatMap(c => [...c.methods.map(m => m.name), ...(c.components ?? []).map(k => k.name)]))
    const openEnded = names.some(c => (c.parent && !classes.has(c.parent.name)) || c.supers.some(s => !classes.has(s.name)))

    const find = (name, env) => { for (let e = env; e; e = e.up) if (e.vars.has(name)) return { v: e.vars.get(name), env: e }; return null }
    const declare = (env, name, line, set) => {
      for (let e = env; e; e = e.up) if (e.vars.has(name)) fail(`There is already a variable called ${name} here`, line)
      env.vars.set(name, { writes: set ? 1 : 0, captured: null, set, line })
    }
    const open = (up, isLambda = false) => ({ vars: new Map(), up, isLambda })

    function name(node, env, write) {
      const hit = find(node.name, env)
      if (!hit) {
        if (fields.has(node.name) || (!write && (typeNames.has(node.name) || PRIMITIVES.has(node.name)))) return
        fail(`There is nothing called ${node.name} here`, node.line, didYouMean(node.name, [...allNames(env), ...fields, ...typeNames]))
      }
      let crossed = false
      for (let e = env; e !== hit.env; e = e.up) crossed ||= e.isLambda
      if (write) hit.v.writes++
      else if (!hit.v.set && hit.v.writes === 0) fail(`${node.name} might not have a value yet`, node.line)
      if (crossed) hit.v.captured ??= node.line
      if (hit.v.captured && hit.v.writes > 1) fail(`${node.name} changes, so a lambda can’t use it`, hit.v.captured, 'A lambda may only use variables that never change after they are set.')
    }
    const allNames = env => { const out = []; for (let e = env; e; e = e.up) out.push(...e.vars.keys()); return out }

    function expr(n, env) {
      if (!n) return
      switch (n.t) {
        case 'name': return name(n, env, false)
        case 'this': case 'super': if (isStatic) fail(`A static method has no ${n.t}`, n.line); return
        case 'field': return expr(n.on, env)
        case 'call':
          if (n.on) expr(n.on, env)
          else if (!methods.has(n.name) && !openEnded && !['this', 'super', 'getClass', 'hashCode', 'toString', 'equals', 'name', 'ordinal', 'values', 'valueOf'].includes(n.name) && !known.calls?.has(n.name)) fail(`There is no method called ${n.name}() here`, n.line, typeNames.has(n.name) ? `To create one, write new ${n.name}( … ).` : didYouMean(n.name, methods))
          return n.args.forEach(a => expr(a, env))
        case 'new':
          checkType(n.type, generics)
          return n.args.forEach(a => expr(a, env))
        case 'newArray': checkType(n.type, generics); n.items?.forEach(i => expr(i, env)); return expr(n.size, env)
        case 'lambda': {
          const inner = open(env, true)
          n.names.forEach(v => declare(inner, v, n.line, true))
          return n.body.t === 'block' ? stmt(n.body, inner) : expr(n.body, inner)
        }
        case 'methodRef': return expr(n.on, env)
        case 'binary': expr(n.left, env); return expr(n.right, env)
        case 'ternary': expr(n.test, env); expr(n.yes, env); return expr(n.no, env)
        case 'cast': checkType(n.type, generics); return expr(n.value, env)
        case 'instanceof': expr(n.value, env); checkType(n.type, generics); if (n.bind) env.vars.set(n.bind, { writes: 1, set: true, captured: null }); return
        case 'unary': return expr(n.value, env)
        case 'step': return n.target.t === 'name' ? name(n.target, env, true) : expr(n.target, env)
        case 'assign': expr(n.value, env); return n.target.t === 'name' ? name(n.target, env, true) : expr(n.target, env)
        case 'index': expr(n.on, env); return expr(n.at, env)
        case 'switch':
          expr(n.value, env)
          for (const c of n.cases) {
            c.labels?.forEach(l => { if (l.t !== 'name' && l.t !== 'default') expr(l, env) })
            if (c.body.bare) expr(c.body.value, env); else stmt(c.body, env)
          }
      }
    }
    function sequence(body, env) {
      body.forEach((s, i) => {
        stmt(s, env)
        if (i < body.length - 1 && ['return', 'throw', 'break', 'continue'].includes(s.t)) fail(`This line can never run, because of the ${s.t} before it`, body[i + 1].line)
      })
    }
    let insideLambda = 0
    function stmt(s, env) {
      if (!s) return
      switch (s.t) {
        case 'block': return sequence(s.body, open(env))
        case 'variables':
          checkType(s.type, generics)
          for (const v of s.vars) {
            if (v.value?.t === 'lambda') insideLambda++
            expr(v.value, env)
            if (v.value?.t === 'lambda') insideLambda--
            declare(env, v.name, s.line, Boolean(v.value))
          }
          return
        case 'expression': return expr(s.value, env)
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
        case 'forEach': { checkType(s.type, generics); expr(s.items, env); const inner = open(env); declare(inner, s.name, s.line, true); return stmt(s.body, inner) }
        case 'return': return expr(s.value, env)
        case 'yield': case 'throw': return expr(s.value, env)
        case 'try':
          stmt(s.body, env)
          for (const c of s.catches) { c.types.forEach(t => checkType(t, generics)); const inner = open(env); declare(inner, c.name, s.line, true); stmt(c.body, inner) }
          return stmt(s.last, env)
        case 'localClass': collect(s.cls); typeNames.add(s.cls.name); return checkClass(s.cls)
      }
    }
    // Returns in the method itself, not inside its lambdas.
    const returnsIn = s => (!s ? [] : s.t === 'return' ? [s] : s.t === 'block' ? s.body.flatMap(returnsIn) : s.t === 'if' ? [...returnsIn(s.then), ...returnsIn(s.otherwise)] : s.t === 'try' ? [...returnsIn(s.body), ...s.catches.flatMap(c => returnsIn(c.body)), ...returnsIn(s.last)] : ['while', 'do', 'for', 'forEach'].includes(s.t) ? returnsIn(s.body) : [])

    const env = open(null)
    for (const p of params) { checkType(p.type, generics); checkAnnotations(p.annotations); declare(env, p.name, p.line, true) }
    if (body.t !== 'block') return expr(body, env)
    sequence(body.body, open(env))
    if (!returns) return
    const all = returnsIn(body)
    if (returns.type.name === 'void') {
      const bad = all.find(r => r.value)
      if (bad) fail(`${returns.name} is void, so it can’t return a value`, bad.line, 'Replace void with the type you want to return.')
    } else {
      const bad = all.find(r => !r.value)
      if (bad) fail(`${returns.name} must return ${returns.type.name}, but this return gives nothing`, bad.line)
      if (finishes(body)) fail(`${returns.name} promises to return ${returns.type.name}, but can end without returning one`, returns.line)
    }
  }

  /** Does this constructor set the field? `fares = fares` only sets the parameter to itself. */
  function fills(constructor, field) {
    const hidden = constructor.params.some(p => p.name === field)
    const text = JSON.stringify(constructor.body, (k, v) => (v instanceof Set ? undefined : v))
    if (/"name":"this","args"/.test(text)) return true // this(…) leaves it to another constructor
    const walk = n => Array.isArray(n) ? n.some(walk) : n && typeof n === 'object'
      ? (n.t === 'assign' && n.target.name === field && (n.target.t === 'field' ? n.target.on.t === 'this' : !hidden)) || Object.values(n).some(walk) : false
    return walk(JSON.parse(text))
  }

  // Java wants text here, even for numbers.
  const TEXT_ONLY = { RequestParam: ['defaultValue', 'value', 'name'], PathVariable: ['value', 'name'], GetMapping: ['value', 'path'], PostMapping: ['value', 'path'], PutMapping: ['value', 'path'], PatchMapping: ['value', 'path'], DeleteMapping: ['value', 'path'], RequestMapping: ['value', 'path'] }

  function checkClass(cls) {
    const generics = new Set(outers(cls).flatMap(c => c.typeParams ?? []))
    checkAnnotations(cls.annotations)
    if (cls.parent) {
      checkType(cls.parent, generics)
      if (classes.get(cls.parent.name)?.kind === 'interface') fail(`${cls.parent.name} is an interface. Use implements, not extends.`, cls.line)
    }
    cls.supers.forEach(t => checkType(t, generics))
    cls.components?.forEach(c => { checkType(c.type, generics); checkAnnotations(c.annotations) })
    const seen = new Set()
    for (const f of cls.fields) {
      if (seen.has(f.name)) fail(`${cls.name} has two fields called ${f.name}`, f.line)
      seen.add(f.name)
      checkAnnotations(f.annotations)
      checkType(f.type, generics)
      if (cls.kind === 'record' && !f.mods.has('static')) fail('A record can’t have extra fields. List them in its brackets.', f.line)
      if (f.value) checkBody(cls, f.value, [], generics)
    }
    for (const f of cls.fields) {
      if (f.mods.has('final') && !f.mods.has('static') && !f.value && cls.kind === 'class' && !(cls.constructors.length && cls.constructors.every(k => fills(k, f.name)))) fail(`${f.name} is final but never gets a value`, f.line, `Set it in a constructor: this.${f.name} = ${f.name};`)
    }
    const signatures = new Set()
    for (const m of cls.methods) {
      const signature = `${m.name}(${m.params.map(p => p.type.name + p.type.dims).join()})`
      if (signatures.has(signature)) fail(`${cls.name} has two methods called ${m.name} with the same parameters`, m.line)
      signatures.add(signature)
      const all = new Set([...generics, ...m.generics])
      checkAnnotations(m.annotations)
      checkType(m.returns, all)
      if (m.body) checkBody(cls, m.body, m.params, all, { returns: { type: m.returns, name: `${m.name}()`, line: m.line }, isStatic: m.mods.has('static') })
      else m.params.forEach(p => { checkType(p.type, all); checkAnnotations(p.annotations) })
      if (m.annotations.some(a => a.name === 'Override')) {
        const above = [...family(cls)].slice(1).some(c => c.methods.some(x => x.name === m.name && x.params.length === m.params.length))
        const outside = outers(cls).some(c => (c.parent && !classes.has(c.parent.name)) || c.supers.some(s => !classes.has(s.name)))
        if (!above && !outside && !['toString', 'equals', 'hashCode'].includes(m.name) && !cls.components?.some(c => c.name === m.name)) fail(`${m.name}() doesn’t override anything`, m.line, 'Check its name and parameters against the interface.')
      }
    }
    for (const c of cls.constructors) checkBody(cls, c.body, c.params, generics)
    for (const s of cls.supers.map(t => classes.get(t.name)).filter(i => i && cls.kind !== 'interface' && !cls.mods.has('abstract'))) {
      const missing = s.methods.find(m => !m.body && !family(cls).some(c => c.kind !== 'interface' && (c.methods.some(x => x.name === m.name && x.params.length === m.params.length) || (!m.params.length && c.components?.some(k => k.name === m.name)))))
      if (missing) fail(`${cls.name} says it implements ${s.name}, but has no ${missing.name}()`, cls.line)
    }
    cls.nested.forEach(checkClass)
  }
  program.types.forEach(checkClass)
}
