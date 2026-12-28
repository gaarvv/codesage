// How checks use the learner's JavaScript classes.
import { didYouMean } from '../java/values.js'
import { Problem } from '../objects.js'
import { bare } from '../sources.js'
import { Exit, NodeProblem, placeOf, readable } from './program.js'

const ACCIDENTS = new Set(['TypeError', 'ReferenceError', 'SyntaxError'])
const isClass = v => typeof v === 'function' && /^class\b/.test(Function.prototype.toString.call(v))

/** Everything an object has: its own things, and what its classes give it. */
function namesOf(object) {
  const out = new Set()
  for (let o = object; o && o !== Object.prototype && o !== Function.prototype; o = Object.getPrototypeOf(o)) for (const name of Object.getOwnPropertyNames(o)) out.add(name)
  return [...out].filter(n => n !== 'constructor')
}
/** The values that others can see: fields, and getters. A name like _secret says it isn't meant for others. */
function valuesOf(object) {
  const out = new Set(Object.keys(object).filter(k => typeof object[k] !== 'function'))
  for (let o = Object.getPrototypeOf(object); o && o !== Object.prototype; o = Object.getPrototypeOf(o)) for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(o))) if (d.get) out.add(name)
  return [...out].filter(n => !n.startsWith('_'))
}
const typeOf = v => (typeof v === 'function' ? v.name : v?.constructor === Object || !v?.constructor ? '' : v.constructor.name)

/** @param program  the running program, from startProgram. @param files  every file in it, by name. */
export function jsObjects(program, files, tell) {
  function classCalled(name) {
    const code = Object.entries(files).filter(([file]) => file.endsWith('.js') && !file.endsWith('.test.js')).map(([file, text]) => [file, bare(text)])
    const [at] = code.find(([, text]) => new RegExp(`\\bclass\\s+${name}\\b|\\b${name}\\s*=\\s*class\\b|\\bfunction\\s+${name}\\b`).test(text)) ?? []
    if (!at) {
      const others = code.flatMap(([, text]) => [...text.matchAll(/\bclass\s+(\w+)/g)].map(m => m[1]))
      throw new Problem(['There is no class called ' + name + ' yet.', didYouMean(name, others)].filter(Boolean).join(' '))
    }
    const out = program.load(at)
    const found = out?.[name] ?? (typeof out === 'function' && out.name === name ? out : null)
    if (!found) throw new Problem(`Share ${name} with other files, at the end of ${at}: module.exports = { ${name} }`)
    return found
  }

  const driver = {
    make: (name, args) => new (classCalled(name))(...args),
    statics: classCalled,
    call(object, method, args) {
      if (typeof object[method] === 'function') return object[method](...args)
      if (isClass(object) && typeof object.prototype[method] === 'function') throw new Problem(`${method} should be static, so that it can be called without an object: static ${method}( … )`)
      throw new Problem([`${typeOf(object)} needs a method called ${method}.`, didYouMean(method, namesOf(object))].filter(Boolean).join(' '))
    },
    async read(object, name) {
      const getter = `get${name[0].toUpperCase()}${name.slice(1)}`
      const found = [name, getter].find(n => object[n] !== undefined)
      if (!found) throw new Problem(`${typeOf(object)} has no ${name} that others can read. For example: this.${name} = …`)
      return typeof object[found] === 'function' ? object[found]() : object[found]
    },
    view(v) {
      if (v === null || v === undefined) return { plain: null }
      if (typeof v === 'bigint') return { plain: Number(v) }
      if (typeof v !== 'object' && typeof v !== 'function') return { plain: v }
      if (v instanceof Date) return { plain: v.toISOString() }
      if (v instanceof Map) return { map: [...v].map(([k, x]) => [String(k), x]) }
      if (typeof v !== 'function' && typeof v[Symbol.iterator] === 'function') return { list: [...v] }
      const type = typeOf(v)
      return { type, keys: valuesOf(v), get: k => v[k], open: type !== '' || Object.values(v).some(x => typeof x === 'function') }
    },
    shake(v) {
      if (v instanceof Map || v instanceof Set) return v.size ? v.clear() : v instanceof Set ? v.add(null) : v.set('x', null)
      if (Array.isArray(v)) { if (v.length) v.length = 0; else v.push(null) } else if (v !== null && typeof v === 'object') for (const k of Object.keys(v)) delete v[k]
    },
    exposed(object) {
      const name = Object.keys(object).find(k => Object.getOwnPropertyDescriptor(object, k).writable && typeof object[k] !== 'function')
      return name && [name, `Call it #${name.replace(/^_/, '')}, or end the constructor with Object.freeze(this) if nothing in it ever changes.`]
    },
    refused(e) {
      if (e instanceof Problem || e instanceof NodeProblem || e instanceof Exit) return null
      if (!(e instanceof Error)) return { type: 'Text', message: String(e), accident: true }
      const at = placeOf(e, files)
      if (!at) return null // Not from the learner's code: one of our own complaints.
      const line = files[at.name].split('\n')[at.line - 1] ?? ''
      const accident = (ACCIDENTS.has(e.name) || /call stack|Invalid array length/.test(e.message)) && !/Error\(/.test(line)
      return { type: e.name === 'Error' ? e.constructor.name : e.name, message: readable(e.message), accident }
    },
    tell: e => (e instanceof Error ? tell(e) : `it threw the text “${e}”. Throw an error instead: throw new Error('${e}')`),
  }
  return driver
}
