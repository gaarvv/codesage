// @Aspect: code that runs around the calls of other beans. A pointcut says around which ones.
import { JavaError } from '../java/parser.js'
import { called, JArray, Native, showType, Thrown } from '../java/values.js'

export const ASPECT_TYPES = ['JoinPoint', 'ProceedingJoinPoint', 'Signature']
export const ADVICE = ['Around', 'Before', 'After', 'AfterReturning', 'AfterThrowing']
const mark = (x, ...names) => x?.annotations?.find(a => names.includes(a.name)) ?? null

/** Reads "@annotation(Timed) && !within(Clock)" into a question about a method: does it fit? */
function reader(text, { fail, isLabel, bound, pointcuts, isA }) {
  let at = 0
  const skip = () => { while (/\s/.test(text[at] ?? '')) at++ }
  const eat = s => { skip(); if (!text.startsWith(s, at)) return false; at += s.length; return true }
  /** What stands in brackets, with the brackets inside it. */
  function inside() {
    let depth = 1
    const from = ++at
    while (at < text.length && depth) { if (text[at] === '(') depth++; if (text[at] === ')') depth--; at++ }
    if (depth) fail(`A bracket in “${text}” is never closed`)
    return text.slice(from, at - 1).trim()
  }
  const glob = pattern => new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, c => (c === '*' ? '\\w*' : `\\${c}`))}$`)
  /** Which classes does TripService, *Service or TripService+ mean? The package in front of it doesn’t count here. */
  function ofType(pattern) {
    const under = pattern.endsWith('+')
    const name = (under ? pattern.slice(0, -1) : pattern).split('.').pop() || '*'
    const fits = glob(name)
    return cls => (under ? isA(cls, name) : fits.test(called(cls)))
  }
  const labelName = word => { const name = bound[word] ?? word.split('.').pop(); if (!isLabel(name)) fail(`“${text}” asks for the annotation ${word}, and there’s none with that name`, `Write the name of the annotation, like @annotation(Timed), or of a parameter that holds it.`); return name }
  function one() {
    if (eat('!')) { const no = one(); return m => !no(m) }
    if (eat('(')) { const yes = any(); if (!eat(')')) fail(`A bracket in “${text}” is never closed`); return yes }
    skip()
    const [word] = /^@?[\w.]+/.exec(text.slice(at)) ?? ['']
    at += word.length
    skip()
    if (text[at] !== '(') fail(`“${text}” isn’t a pointcut`, 'Try @annotation(Timed), or execution(* TripService.*(..)).')
    const given = inside()
    if (word === '@annotation') { const name = labelName(given); return ({ method }) => Boolean(mark(method, name)) }
    if (word === '@within' || word === '@target') { const name = labelName(given); return ({ cls }) => Boolean(mark(cls, name)) }
    if (word === 'within' || word === 'target' || word === 'this') { const fits = ofType(word === 'within' ? given : `${given}+`); return ({ cls }) => fits(cls) }
    if (word === 'bean') { const fits = glob(given); return ({ bean }) => fits.test(bean) }
    if (word === 'args') return ({ method }) => (given === '..' ? true : given === '' ? !method.params.length : given.split(',').length === method.params.length)
    if (word === 'execution') {
      const [, mods = '', returns, type, name, values] = /^((?:(?:public|protected|private)\s+)?)([\w.<>*[\]]+)\s+(?:([\w.*+]+)\.)?([\w*]+)\s*\((.*)\)$/.exec(given) ?? fail(`This small Spring can’t read “execution(${given})”`, 'It looks like this: execution(* TripService.*(..)). First what comes back, then the class, the method and its values.')
      const [fitsType, fitsName] = [type ? ofType(type.replace(/\.$/, '')) : () => true, glob(name)]
      const wanted = values.trim() === '' ? [] : values.split(',').map(v => v.trim())
      const fitsValues = params => (wanted.includes('..') ? wanted[0] === '..' || wanted.slice(0, wanted.indexOf('..')).every((w, i) => params[i] && glob(w).test(showType(params[i].type))) : params.length === wanted.length && wanted.every((w, i) => glob(w.split('.').pop()).test(showType(params[i].type))))
      return ({ cls, method }) => (!mods || method.mods.has(mods.trim())) && (returns === '*' || glob(returns.split('.').pop()).test(showType(method.returns))) && (fitsType(cls) || fitsType(method.owner)) && fitsName.test(method.name) && fitsValues(method.params)
    }
    const own = pointcuts(word)
    if (own) return own
    return fail(`This small Spring doesn’t know ${word}( … ) in a pointcut`, 'It knows @annotation, @within, within, execution, args and bean.')
  }
  function all() { const parts = [one()]; while (eat('&&')) parts.push(one()); return m => parts.every(p => p(m)) }
  function any() { const parts = [all()]; while (eat('||')) parts.push(all()); return m => parts.some(p => p(m)) }
  const fits = any()
  skip()
  if (at < text.length) fail(`“${text}” isn’t a pointcut`, 'Put && or || between two parts.')
  return fits
}

/** Finds the advice in all @Aspect beans. Gives back a function that puts it around a call. */
export function installAspects(rt, { own, constant, isBean, get, placeOf }) {
  const classes = own.filter(c => mark(c, 'Aspect'))
  const lost = classes.find(c => !isBean(c))
  if (lost) rt.log('hint', `${lost.name} is an @Aspect, but Spring doesn’t manage it. Add @Component above it.`)
  const isLabel = name => Boolean(rt.classes.get(name)?.label)
  const advice = classes.filter(isBean).flatMap(cls => {
    const texts = Object.fromEntries(cls.methods.filter(m => mark(m, 'Pointcut')).map(m => [m.name, m]))
    const read = (text, method) => {
      const fail = (message, hint) => { throw new JavaError(message, method.line, hint) }
      return reader(text, { fail, isLabel, bound: Object.fromEntries(method.params.map(p => [p.name, p.type.name])), isA: rt.isA, pointcuts: name => (texts[name] ? read(constant(mark(texts[name], 'Pointcut').args.value), texts[name]) : null) })
    }
    return cls.methods.flatMap(method => method.annotations.filter(a => ADVICE.includes(a.name)).map(a => {
      const text = constant(a.args.value ?? a.args.pointcut)
      if (typeof text !== 'string') throw new JavaError(`@${a.name} needs a pointcut that says around which calls ${method.name} belongs`, method.line, `Write it in quotes: @${a.name}("@annotation(Timed)").`)
      if (a.name === 'Around' && method.returns.name === 'void') rt.log('hint', `${method.name} is void, so everybody who calls a method it stands around gets null back. Let it return Object, and give back what proceed() gave.`)
      return { kind: a.name, cls, method, fits: read(text, method), returning: constant(a.args.returning), throwing: constant(a.args.throwing), text }
    }))
  })
  const order = new Map(classes.map(c => [c, placeOf(c)]))
  // Within one aspect, Spring goes by the kind of advice, and then by the name of the method.
  advice.sort((a, b) => (a.cls === b.cls ? ADVICE.indexOf(a.kind) - ADVICE.indexOf(b.kind) || (a.method.name < b.method.name ? -1 : 1) : order.get(a.cls) === order.get(b.cls) ? 0 : order.get(a.cls) - order.get(b.cls)))
  if (!advice.length) return null

  const found = new Map() // what belongs around each method
  const around = (obj, method, bean) => {
    const key = `${obj.cls.name}.${method.name}/${method.params.map(p => showType(p.type)).join()}`
    if (!found.has(key)) found.set(key, mark(obj.cls, 'Aspect') ? [] : advice.filter(a => a.fits({ cls: obj.cls, method, bean })))
    return found.get(key)
  }
  const shape = (method, how) => `${how === 'long' ? `${method.returns.name === 'void' ? 'void' : showType(method.returns)} ` : ''}${called(method.owner)}.${method.name}(${how === 'short' ? (method.params.length ? '..' : '') : method.params.map(p => showType(p.type)).join(',')})`
  rt.extraMethods.Signature = { getName: s => s.method.name, toShortString: s => shape(s.method, 'short'), toLongString: s => shape(s.method, 'long'), getDeclaringTypeName: s => called(s.method.owner), getDeclaringType: s => rt.classOf(s.method.owner) }
  const point = { getSignature: p => new Native('Signature', { method: p.method, same: p.method, show: () => shape(p.method, 'long') }), getArgs: p => new JArray([...p.args]), getTarget: p => p.obj, getThis: p => p.obj, toShortString: p => `execution(${shape(p.method, 'short')})` }
  rt.extraMethods.JoinPoint = point
  rt.extraMethods.ProceedingJoinPoint = { ...point, proceed: (p, given) => p.go(given ? given.items : p.args) }
  rt.also.ProceedingJoinPoint = ['JoinPoint']

  /** Runs `last`, with all that belongs around it. */
  function wrap(obj, method, args, bean, last) {
    const list = around(obj, method, bean)
    if (!list.length) return last(args)
    const go = (i, values) => {
      if (i === list.length) return last(values)
      const { kind, cls, method: how, returning, throwing } = list[i]
      const on = get(cls)
      const joint = () => new Native(kind === 'Around' ? 'ProceedingJoinPoint' : 'JoinPoint', { obj, method, args: values, show: () => `execution(${shape(method, 'long')})`, go: next => { const out = go(i + 1, next); return out === undefined ? null : out } })
      const run = (more = {}) => rt.invokeMethod(on, how, how.params.map(p => (['JoinPoint', 'ProceedingJoinPoint'].includes(p.type.name) ? joint() : p.name in more ? more[p.name] : isLabel(p.type.name) ? rt.labelOf(mark(method, p.type.name) ?? mark(obj.cls, p.type.name)) : rt.raise('IllegalStateException', `Spring doesn’t know what ${p.name} should be`, `Name it in the pointcut, like @annotation(${p.name}).`))))
      if (kind === 'Around') {
        const out = run()
        if (method.returns.name === 'void') return undefined
        const value = out === undefined ? null : out
        if (value === null && rt.isPrimitive(method.returns)) rt.raise('IllegalStateException', `Null return value from advice does not match primitive return type for: ${shape(method, 'long')}`, `${how.name} has to give back what proceed() gave.`)
        return method.generics.includes(method.returns.name) ? value : rt.coerce(value, method.returns, how.line)
      }
      if (kind === 'Before') { run(); return go(i + 1, values) }
      let out
      try { out = go(i + 1, values) } catch (e) {
        if (e instanceof Thrown && (kind === 'After' || (kind === 'AfterThrowing' && how.params.every(p => p.name !== throwing || rt.fits(e.obj, p.type))))) run({ [throwing]: e.obj })
        throw e
      }
      if (kind === 'After' || (kind === 'AfterReturning' && how.params.every(p => p.name !== returning || rt.fits(out ?? null, p.type)))) run({ [returning]: out === undefined ? null : out })
      return out
    }
    return go(0, args)
  }
  return Object.assign(wrap, { touches: (obj, method) => around(obj, method, obj.isBean).length > 0 })
}
