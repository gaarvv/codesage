// How checks use the learner's Java classes.
import { called, Chr, ClassRef, Dbl, didYouMean, JArray, JEntry, JList, JMap, JObj, JOptional, JSet, JStream, JView, Native, showType, Thrown } from '../java/values.js'
import { Problem, shown } from '../objects.js'
import { fromJson } from './json.js'

/** Exceptions that nobody throws on purpose. */
const ACCIDENTS = new Set(['NullPointerException', 'ClassCastException', 'IndexOutOfBoundsException', 'ArrayIndexOutOfBoundsException', 'StringIndexOutOfBoundsException', 'ArithmeticException', 'StackOverflowError', 'ConcurrentModificationException', 'NegativeArraySizeException', 'UnsupportedOperationException', 'IllegalMonitorStateException'])
const upper = s => s[0].toUpperCase() + s.slice(1)
const listed = params => `(${params.map(p => `${showType(p.type)}${p.many ? '...' : ''} ${p.name}`).join(', ')})`
const nameOf = v => (v instanceof ClassRef ? called(v.cls) : v instanceof JObj ? called(v.cls) : v.type ?? 'something')

export function javaObjects(rt, tell) {
  const own = () => [...rt.classes.values()].filter(c => !c.native && !c.library && !c.spot && !c.local)
  function classCalled(name) {
    const cls = rt.classes.get(name)
    if (!cls || cls.native) throw new Problem([`There is no class called ${name} yet.`, didYouMean(name, own().map(called))].filter(Boolean).join(' '))
    return cls
  }
  /** The first of these methods that takes these values, with the values as Java has them. */
  function fitting(options, args, free) {
    for (const option of options) {
      const { params } = option
      const many = params.at(-1)?.many
      if (many ? args.length < params.length - 1 : args.length !== params.length) continue
      try {
        return { option, values: args.map((a, i) => { const { type } = params[Math.min(i, params.length - 1)]; const t = many && i >= params.length - 1 ? { ...type, dims: type.dims - 1 } : type; return fromJson(rt, a, free.includes(t.name) ? { name: 'Object', args: [], dims: 0 } : t) }) }
      } catch (e) { if (e instanceof Thrown) throw e /* A record that refuses its values. Anything else means: try the next one. */ }
    }
    return null
  }

  return {
    make(name, args) {
      const cls = classCalled(name)
      if (cls.kind === 'interface' || cls.mods.has('abstract')) throw new Problem(`${name} is ${cls.kind === 'interface' ? 'an interface' : 'abstract'}, so nobody can create one with new.`)
      const written = cls.constructors.filter(c => !c.compact)
      const options = cls.kind === 'record' ? [{ params: cls.components }, ...written] : written.length ? written.filter(c => !c.mods.has('private')) : [{ params: [] }]
      if (!options.length) throw new Problem(`The constructor of ${name} is private, so nobody else can create one.`)
      const found = fitting(options, args, cls.typeParams ?? [])
      if (!found) throw new Problem(`We need new ${name}(${shown(args, nameOf)}), but yours takes ${options.map(o => listed(o.params)).join(' or ')}.`)
      return rt.construct(cls, found.values)
    },
    statics(name) { const cls = classCalled(name); rt.ready(cls); return new ClassRef(name, cls) },
    call(object, method, args) {
      const { cls } = object
      const isType = object instanceof ClassRef
      const all = rt.findMethods(cls, method).filter(m => !m.mods.has('private'))
      const options = isType ? all.filter(m => m.mods.has('static')) : all
      // Every object has these, also if nobody wrote them.
      if (!options.length && !isType && ['equals', 'hashCode', 'toString'].includes(method)) return rt.invoke(object, method, args)
      if (isType && all.length && !options.length) throw new Problem(`${method} should be static, so that it can be called without an object: static ${showType(all[0].returns)} ${method}${listed(all[0].params)}`)
      if (!options.length) throw new Problem([`${called(cls)} needs a method called ${method}.`, didYouMean(method, [...rt.chain(cls)].flatMap(c => c.methods.map(m => m.name)))].filter(Boolean).join(' '))
      const found = fitting(options, args, [...(cls.typeParams ?? []), ...options.flatMap(m => m.generics)])
      if (!found) throw new Problem(`We call ${method}(${shown(args, nameOf)}), but yours takes ${options.map(o => listed(o.params)).join(' or ')}.`)
      return rt.invokeMethod(isType ? null : object, found.option, found.values)
    },
    read(object, name) {
      const { cls } = object
      if (cls.kind === 'record' && cls.components.some(c => c.name === name)) return rt.invoke(object, name, [])
      const method = [name, `get${upper(name)}`, `is${upper(name)}`].flatMap(n => rt.findMethods(cls, n)).find(m => !m.params.length && !m.mods.has('private'))
      if (method) return rt.invokeMethod(object, method, [])
      if (rt.chain(cls).some(c => c.fields.some(f => f.name === name && !f.mods.has('private')))) return object.f[name]
      throw new Problem(`${called(cls)} has no ${name} that others can read. Add a method called ${name}().`)
    },
    view(v) {
      if (v === null || v === undefined) return { plain: null }
      if (v instanceof Dbl || v instanceof Chr) return { plain: v.v }
      if (v instanceof JOptional) return this.view(v.value)
      if (v instanceof JStream) return { list: [...v.items] }
      if (v instanceof JList || v instanceof JSet || v instanceof JArray || v instanceof JView) return { list: [...rt.library.itemsOf(v)] }
      if (v instanceof JMap) return { map: rt.library.mapEntries(v).map(e => [rt.str(e.key), e.value]) }
      if (v instanceof JEntry) return { map: [[rt.str(v.key), v.value]] }
      if (v instanceof JObj) {
        if (v.cls.kind === 'enum') return { plain: v.name }
        if (v.base) return this.view(v.base)
        const keys = v.cls.kind === 'record' ? v.cls.components.map(c => c.name) : []
        return { type: called(v.cls), keys, get: k => rt.invoke(v, k, []), open: true }
      }
      if (v instanceof Native) return { plain: v.json ? v.json() : v.value !== undefined ? this.view(v.value).plain : v.text ?? rt.str(v) }
      return { plain: v }
    },
    shake(v) {
      if (v instanceof JArray) { if (v.items.length) v.items[0] = rt.blankLike(v) } else if (v instanceof JMap || v instanceof JList || v instanceof JSet || v instanceof JView) {
        if (v instanceof JMap ? v.data.size : [...rt.library.itemsOf(v)].length) rt.invoke(v, 'clear', [])
        else if (v instanceof JMap) rt.invoke(v, 'put', ['x', null])
        else rt.invoke(v, 'add', [null])
      } else if (v instanceof JObj && v.base) this.shake(v.base)
    },
    exposed(object) {
      const plain = t => !t.dims && (/^[a-z]/.test(t.name) || ['String', 'Integer', 'Long', 'Double', 'Boolean'].includes(t.name) || ['record', 'enum'].includes(rt.classes.get(t.name)?.kind))
      const field = rt.chain(object.cls).flatMap(c => c.fields).find(f => !f.mods.has('private') && !f.mods.has('static') && !(f.mods.has('final') && plain(f.type)))
      return field && [field.name, `Write private in front of it.`]
    },
    refused(e) {
      if (!(e instanceof Thrown)) return null
      const type = called(e.obj.cls)
      return { type, message: rt.messageOf(e.obj), accident: Boolean(e.obj.raised) && ACCIDENTS.has(type) }
    },
    tell,
  }
}
