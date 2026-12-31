// A method that can stop in the middle and go on later. Elsewhere a method runs to its end in one go, and
// sleeping only moves the clock. Work in the background has to be able to wait, so that others get their
// turn meanwhile and see what's done so far. Only what may sleep is run in steps; the rest runs as always.
import { ClassRef, JObj, JOptional, Native, num, Thrown } from './values.js'
import { JavaError } from './parser.js'

export const UNITS = { NANOSECONDS: 1e-6, MICROSECONDS: 1e-3, MILLISECONDS: 1, SECONDS: 1000, MINUTES: 60_000, HOURS: 3_600_000, DAYS: 86_400_000 }
/** How long a sleep is, in milliseconds: Thread.sleep(200), or Thread.sleep(Duration.ofSeconds(2)). */
export const msOf = v => (v instanceof Native && v.type === 'Duration' ? v.rank * 1000 : num(v))

const unitOf = on => (on?.t === 'field' && on.on?.name === 'TimeUnit' && UNITS[on.name]) || (on?.t === 'name' && UNITS[on.name]) || null
const isSleep = node => node.t === 'call' && node.name === 'sleep' && (node.on?.name === 'Thread' || Boolean(unitOf(node.on)))
/** Calls on something that may take a while: a question to another service, a future, or work that was handed over. By their names, as nobody knows here what they're called on. */
const LONG = new Set(['retrieve', 'exchange', 'execute', 'executeWithoutResult', 'invoke', 'accept', 'apply'])
const NOW = new Set(['join', 'get', 'run', 'call', 'proceed'])
const mayTake = node => isSleep(node) || (node.t === 'call' && Boolean(node.on) && (LONG.has(node.name) || (NOW.has(node.name) && !node.args.length) || (node.name === 'get' && node.args.length === 2)))

/** Where the values are that a piece of code puts together, in the order in which Java works them out. */
const INSIDE = { binary: ['left', 'right'], unary: ['value'], cast: ['value'], instanceof: ['value'], field: ['on'], index: ['on', 'at'], new: ['args'], newArray: ['items'] }
/** work(job), and this::work as well: whoever gets that will call it. */
const calling = node => node.t === 'call' || node.t === 'methodRef'
/** A value that's there already, as code. */
const held = value => ({ t: 'literal', value })

/** All the parts of a piece of code, itself included. */
function* partsOf(x) {
  if (Array.isArray(x)) { for (const one of x) yield* partsOf(one); return }
  if (!x || typeof x !== 'object' || x instanceof Map || x instanceof Set) return
  if (typeof x.t === 'string') yield x
  for (const [key, v] of Object.entries(x)) if (key !== 'type' && key !== 'meant') yield* partsOf(v)
}

/** Takes what runtime.js does with code. Gives back what does the same in steps: each yields how long to sleep. */
export function installSteps(rt, { exec, evaluate, callWith, invokeMethod, assign, together, caseOf, find, scope, inside, bind, truth, walkOver, coerce, visible, pick, findOwn }) {
  let sleepers = null // names of the methods that sleep, or call one that does
  function lookAround() {
    const calls = new Map()
    sleepers = new Set()
    for (const cls of rt.classes.values()) for (const m of cls.methods ?? []) if (m.body) {
      const parts = [...partsOf(m.body)]
      if (parts.some(mayTake)) sleepers.add(m.name)
      calls.set(m, new Set(parts.filter(calling).map(p => p.name)))
      // A lambda goes by the name of the method that it stands for, and that could be any of these.
      if (parts.some(p => p.t === 'lambda' && [...partsOf(p.body)].some(mayTake))) for (const face of rt.classes.values()) if (face.kind === 'interface') for (const f of face.methods) if (!f.body) sleepers.add(f.name)
    }
    for (let before = -1; before !== sleepers.size;) { before = sleepers.size; for (const [m, names] of calls) if ([...names].some(n => sleepers.has(n))) sleepers.add(m.name) }
  }
  const known = new WeakMap()
  function mayWait(node) {
    if (!sleepers) lookAround()
    if (!known.has(node)) known.set(node, [...partsOf(node)].some(p => mayTake(p) || (calling(p) && sleepers.has(p.name))))
    return known.get(node)
  }

  function* value(node, env) {
    if (!mayWait(node)) return evaluate(node, env)
    if (node.line) rt.line = node.line
    if (isSleep(node)) {
      const { line } = node
      yield Math.max(0, msOf(evaluate(node.args[0], env)) * (unitOf(node.on) ?? 1))
      rt.line = line
      return undefined
    }
    if (node.t === 'assign' && node.target.t !== 'index') {
      if (node.op === '=') { const v = yield* value(node.value, env); return assign(node.target, () => v, env, node.line, false) }
      const old = evaluate(node.target, env) // read before the wait, so whatever somebody else adds meanwhile is lost, as in real Java
      const v = yield* value(node.value, env)
      return assign(node.target, (_, type) => together(node, old, v, type), env, node.line, true)
    }
    if (node.t === 'ternary') { const v = yield* value(truth(yield* value(node.test, env), node.line) ? node.yes : node.no, env); return node.wide ? coerce(v, { name: node.wide, args: [], dims: 0 }, node.line) : v }
    if (node.t === 'binary' && (node.op === '&&' || node.op === '||')) { const left = truth(yield* value(node.left, env), node.line); return left === (node.op === '||') ? left : truth(yield* value(node.right, env), node.line) }
    if (node.t === 'switch') return (yield* choice(node, env))?.v
    if (INSIDE[node.t]) {
      const ready = { ...node }
      for (const key of INSIDE[node.t]) if (Array.isArray(node[key])) { ready[key] = []; for (const one of node[key]) ready[key].push(held(yield* value(one, env))) } else if (node[key]) ready[key] = held(yield* value(node[key], env))
      return evaluate(ready, env)
    }
    if (node.t !== 'call' || node.on?.t === 'super') return evaluate(node, env)
    const on = node.on ? yield* value(node.on, env) : null
    const args = []
    for (const a of node.args) args.push(yield* value(a, env))
    const { line, name } = node
    rt.line = line
    const out = yield* called(node, on, args, env)
    if (rt.now() > rt.began) yield 0 // It took a while. What comes after it happens then, and not now.
    return out
  }
  function* called(node, on, args, env) {
    const { line, name } = node
    if (typeof on === 'function' && (on.code || on.steps) && !Object.hasOwn(rt.library.lambdaMethods, name) && !(name in Object.prototype)) return yield* call(on, args)
    const more = on instanceof Native ? rt.extraSteps[on.type]?.[name] : null
    if (more) return yield* more(on, ...args)
    if (on instanceof Native && on.waits && on.done === Infinity && (name === 'join' || name === 'get')) {
      const limit = args.length === 2 ? num(args[0]) * UNITS[args[1].name] : undefined
      if (yield { sign: wake => on.waits.push(wake), limit }) rt.raise('TimeoutException', null)
    }
    if (on instanceof ClassRef && on.cls?.methods) {
      const options = visible(on.cls, name, env.cls).filter(m => m.body && m.mods.has('static'))
      return options.length ? yield* method(null, pick(options, args, name, line, node.meant), args, line) : callWith(node, on, args, env)
    }
    if (args.length && args.every(a => a?.code)) {
      if (on instanceof JOptional && Object.hasOwn(perhaps, name)) return yield* perhaps[name](on, ...args)
      const all = name === 'forEach' ? rt.library.rounds.of(on) : null
      if (all) { for (const a of all) yield* call(args[0], a); return undefined }
    }
    if (node.on) {
      const options = on instanceof JObj ? visible(on.cls, name, env.cls) : []
      if (!options.length) return callWith(node, on, args, env)
      const m = pick(options, args, name, line, node.meant)
      return env.self !== on && rt.stepInto ? yield* rt.stepInto(on, m, args, line) : yield* method(on, m, args, line)
    }
    const own = findOwn(node, args, env)
    return own ? yield* method(own.self, own.method, args, line) : callWith(node, on, args, env)
  }

  /** first.ifPresent(this::work): what an Optional does with what you give it. */
  const perhaps = {
    *ifPresent(o, f) { if (o.value !== null) yield* call(f, [o.value]) },
    *ifPresentOrElse(o, f, g) { yield* o.value !== null ? call(f, [o.value]) : call(g) },
    *map(o, f) { return o.value === null ? o : new JOptional((yield* call(f, [o.value])) ?? null) },
    *flatMap(o, f) { return o.value === null ? o : yield* call(f, [o.value]) },
    *orElseGet(o, f) { return o.value ?? (yield* call(f)) },
  }

  function* choice(node, env) {
    const [at, inner] = caseOf(node, yield* value(node.value, env), env)
    for (let i = at; i >= 0 && i < node.cases.length; i++) {
      const c = node.cases[i]
      const done = c.body.bare ? { k: 'yield', v: yield* value(c.body.value, inner), bare: true } : yield* statement(c.body, inner)
      if (done?.k === 'break' && !done.label) return null
      if (done || c.arrow) return done
    }
    return null
  }
  function* round(body, env, label) {
    const done = yield* statement(body, env)
    if (!done || (done.k === 'continue' && (!done.label || done.label === label))) return null
    return done.k === 'break' && (!done.label || done.label === label) ? { k: 'over' } : done
  }
  const over = done => (done.k === 'over' ? null : done)
  function* statement(node, env, label = null) {
    if (!mayWait(node)) return exec(node, env, label)
    if (node.line) rt.line = node.line
    switch (node.t) {
      case 'block': {
        const inner = scope(env)
        for (const s of node.body) { const done = yield* statement(s, inner); if (done) return done }
        return null
      }
      case 'variables':
        for (const v of node.vars) env.vars.set(v.name, { value: v.value ? coerce(yield* value(v.value, env), node.type, node.line) : undefined, type: node.type })
        return null
      case 'expression':
        if (node.value.t === 'switch') { const done = yield* choice(node.value, env); return done?.bare ? null : done }
        yield* value(node.value, env)
        return null
      case 'if':
        if (truth(yield* value(node.test, env), node.line)) return yield* statement(node.then, env)
        return node.otherwise ? yield* statement(node.otherwise, env) : null
      case 'while':
        while (truth(yield* value(node.test, env), node.line)) { const done = yield* round(node.body, env, label); if (done) return over(done) }
        return null
      case 'do':
        do { const done = yield* round(node.body, env, label); if (done) return over(done) } while (truth(yield* value(node.test, env), node.line))
        return null
      case 'for': {
        const inner = scope(env)
        if (node.start) yield* statement(node.start, inner)
        while (!node.test || truth(yield* value(node.test, inner), node.line)) {
          const done = yield* round(node.body, inner, label)
          if (done) return over(done)
          for (const s of node.step) yield* value(s, inner)
        }
        return null
      }
      case 'forEach':
        for (const w = walkOver(yield* value(node.items, env), node.line); w.more();) {
          const inner = scope(env)
          inner.vars.set(node.name, { value: coerce(w.next(), node.type, node.line), type: node.type })
          const done = yield* round(node.body, inner, label)
          if (done) return over(done)
        }
        return null
      case 'label': { const done = yield* statement(node.body, env, node.name); return done?.k === 'break' && done.label === node.name ? null : done }
      case 'yield': return { k: 'yield', v: yield* value(node.value, env) }
      case 'throw': return exec({ ...node, value: held(yield* value(node.value, env)) }, env)
      case 'using': {
        const inner = scope(env)
        yield* statement(node.decl, inner)
        const thing = find(node.name, inner).value
        let done
        // Closing it is left to what the runtime does anyway: it gets the body that's over already.
        let failed = null
        try { done = yield* statement(node.body, inner) } catch (e) { if (!(e instanceof Thrown)) throw e; failed = e }
        const over = { ...node, decl: { ...node.decl, vars: [{ ...node.decl.vars[0], value: held(thing) }] }, body: failed ? { t: 'throw', value: held(failed.obj), line: failed.line } : { t: 'block', body: [], line: node.line } }
        exec(over, env)
        return done
      }
      case 'return': return { k: 'return', v: node.value ? yield* value(node.value, env) : undefined, line: node.line }
      case 'try': return yield* attempt(node, env)
      default: return exec(node, env, label)
    }
  }
  function* attempt(node, env) {
    let done = null
    let failed = null
    const caught = e => { if (!(e instanceof Thrown || e instanceof JavaError)) throw e; failed = e }
    try { done = yield* statement(node.body, env) } catch (e) { caught(e) }
    const c = failed instanceof Thrown && node.catches.find(k => k.types.some(t => rt.isA(failed.obj.cls, t.name)))
    if (c) {
      const inner = scope(env)
      inner.vars.set(c.name, { value: failed.obj, type: c.types[0] })
      failed = null
      try { done = yield* statement(c.body, inner) } catch (e) { caught(e) }
    }
    const last = node.last && (yield* statement(node.last, env))
    if (last) return last
    if (failed) throw failed
    return done
  }

  /** Runs a method in steps. Gives back what the method gives back. */
  function* method(self, m, args, line = rt.line) {
    if (!m.body || m.run || m.mods.has('synchronized') || self?.isProxy || self?.standIn || self?.handler || !mayWait(m.body)) return invokeMethod(self, m, args, line)
    const isStatic = m.mods.has('static')
    const env = inside(isStatic ? null : self, m.owner)
    bind(m.params, args, env, line)
    const before = rt.line
    try {
      const done = yield* statement(m.body, env)
      if (m.returns.name === 'void') return undefined
      const out = done?.k === 'return' ? done.v : undefined
      return m.generics.includes(m.returns.name) ? out : coerce(out, m.returns, done?.line ?? m.line)
    } catch (e) {
      if (e instanceof Thrown) e.passes(before)
      throw e
    } finally { rt.line = before }
  }
  /** The same for whatever can be called: a lambda, this::work, or an object with one job to do. */
  function* call(f, args = []) {
    const { code } = f
    if (f.steps) return yield* f.steps()
    if (!code) return rt.fn(f)(...args)
    if (code.on) {
      const options = visible(code.on.cls, code.name, code.env.cls)
      const m = options.length ? pick(options, args, code.name, code.line) : null
      if (!m) return f(...args)
      return code.env.self !== code.on && rt.stepInto ? yield* rt.stepInto(code.on, m, args, code.line) : yield* method(code.on, m, args, code.line)
    }
    const inner = scope(code.env)
    code.node.names.forEach((n, i) => inner.vars.set(n, { value: args[i] ?? null, type: null }))
    if (code.node.body.t !== 'block') return yield* value(code.node.body, inner)
    const done = yield* statement(code.node.body, inner)
    return done?.k === 'return' ? done.v : undefined
  }
  rt.steps = { method, call }
  rt.extraSteps = {} // methods of the library that call back, by type and name, as generators
}
