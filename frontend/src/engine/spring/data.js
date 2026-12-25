// Stands in for Spring Data JPA: repositories, query methods and transactions.
// Rows are kept apart from the objects your code holds, so rollbacks are real.
import { JavaError } from '../java/parser.js'
import { didYouMean, JList, JObj, JOptional, num, showType } from '../java/values.js'
import { REPOSITORIES } from './names.js'

const low = s => s[0].toLowerCase() + s.slice(1)
const has = (x, name) => x.annotations.some(a => a.name === name)

// Longest first, so GreaterThanEqual isn’t read as GreaterThan.
const OPERATORS = {
  GreaterThanEqual: [1, (rt, v, a) => rt.compare(v, a) >= 0], LessThanEqual: [1, (rt, v, a) => rt.compare(v, a) <= 0],
  GreaterThan: [1, (rt, v, a) => rt.compare(v, a) > 0], LessThan: [1, (rt, v, a) => rt.compare(v, a) < 0],
  StartingWith: [1, (_, v, a) => v.startsWith(a)], EndingWith: [1, (_, v, a) => v.endsWith(a)], Containing: [1, (_, v, a) => v.includes(a)],
  Between: [2, (rt, v, a, b) => rt.compare(v, a) >= 0 && rt.compare(v, b) <= 0],
  IsNotNull: [0, (_, v) => v !== null], IsNull: [0, (_, v) => v === null], NotIn: [1, (rt, v, a) => !rt.library.itemsOf(a).some(x => rt.equals(x, v))],
  Before: [1, (rt, v, a) => rt.compare(v, a) < 0], After: [1, (rt, v, a) => rt.compare(v, a) > 0],
  False: [0, (_, v) => v === false], True: [0, (_, v) => v === true], Not: [1, (rt, v, a) => !rt.equals(v, a)], In: [1, (rt, v, a) => rt.library.itemsOf(a).some(x => rt.equals(x, v))],
}

export function createDatabase(rt) {
  const tables = new Map()
  let session = new Map() // the objects this request is working with, by table and id
  let open = null // the state to go back to if the transaction fails

  const table = cls => {
    if (!tables.has(cls.name)) tables.set(cls.name, { cls, rows: new Map(), next: 1 })
    return tables.get(cls.name)
  }
  const allFields = cls => rt.chain(cls).flatMap(c => c.fields).filter(f => !f.mods.has('static'))
  const idField = cls => allFields(cls).find(f => has(f, 'Id'))
  const rowOf = obj => ({ ...obj.f })
  const handle = (cls, id) => `${cls.name}:${rt.key(id)}`

  function load(cls, id) {
    const at = handle(cls, id)
    if (session.has(at)) return session.get(at)
    const row = table(cls).rows.get(rt.key(id))
    if (!row) return null
    const obj = new JObj(cls)
    Object.assign(obj.f, row)
    obj.ready = true
    session.set(at, obj)
    return obj
  }
  /** Write every changed object back, as Hibernate does when a transaction ends. */
  function flush() {
    for (const obj of session.values()) if (!obj.gone) table(obj.cls).rows.set(rt.key(obj.f[idField(obj.cls).name]), rowOf(obj))
  }
  function transaction(work) {
    if (open) return work()
    open = [...tables].map(([k, t]) => [k, { ...t, rows: new Map([...t.rows].map(([id, r]) => [id, { ...r }])) }])
    const undo = () => { const next = new Map([...tables].map(([k, t]) => [k, t.next])); tables.clear(); for (const [k, t] of open) tables.set(k, { ...t, next: next.get(k) }); session = new Map() }
    try {
      const value = work()
      flush()
      return value
    } catch (e) {
      // Like Spring: unchecked exceptions undo the work, checked ones don’t.
      if (!e.obj || rt.isA(e.obj.cls, 'RuntimeException') || rt.isA(e.obj.cls, 'Error')) undo(); else flush()
      throw e
    } finally { open = null }
  }

  function save(cls, obj) {
    if (obj === null) rt.raise('IllegalArgumentException', 'Entity must not be null')
    const id = idField(cls)
    const t = table(cls)
    const current = obj.f[id.name]
    const isNew = current === null || (current === 0 && ['int', 'long'].includes(id.type.name))
    const generated = has(id, 'GeneratedValue')
    if (isNew && !generated) rt.raise('DataAccessException', `${cls.name} has no ${id.name}`, `Set the ${id.name} before saving, or add @GeneratedValue so the database picks one.`)
    for (const f of allFields(cls)) if (obj.f[f.name] === null && f.annotations.some(a => a.name === 'Column' && a.args.nullable?.value === false)) rt.raise('DataIntegrityViolationException', `${f.name} must not be null`)
    if (isNew) { obj.f[id.name] = t.next++; session.set(handle(cls, obj.f[id.name]), obj); return obj }
    const known = load(cls, current)
    if (known && known !== obj) { Object.assign(known.f, obj.f); return known }
    if (!known && generated) rt.raise('DataAccessException', `No ${cls.name} row with ${id.name} ${rt.str(current)} to update`, `The database chooses ${id.name}, so leave it empty on a new ${cls.name}.`)
    session.set(handle(cls, current), obj)
    return obj
  }
  function remove(cls, obj) {
    const id = obj.f[idField(cls).name]
    table(cls).rows.delete(rt.key(id))
    session.delete(handle(cls, id))
  }
  const all = cls => { flush(); return [...table(cls).rows.values()].map(r => load(cls, r[idField(cls).name])).sort((a, b) => rt.compare(a.f[idField(cls).name], b.f[idField(cls).name])) }

  /** Reads a method name such as findByStatusOrderByDelayMinDesc. */
  function derive(method, cls, line) {
    const m = /^(find|read|get|count|exists|delete)(First|Top)?(\d*)[A-Za-z]*?By(.*)$/.exec(method.name)
    if (!m) throw new JavaError(`Spring can’t work out what ${method.name} should do`, line, 'Start it with findBy, countBy or existsBy, followed by a field name.')
    const fields = new Map(allFields(cls).map(f => [f.name, f]))
    const property = text => {
      const name = low(text)
      if (!text || !fields.has(name)) throw new JavaError(`No property ${name || '(empty)'} found for ${cls.name}`, line, `${didYouMean(name, fields.keys()) ?? ''} ${cls.name} has: ${[...fields.keys()].join(', ')}.`.trim())
      return name
    }
    const [conditions, order = ''] = m[4].split(/OrderBy(?=[A-Z])/)
    let used = 0
    const any = (conditions ? conditions.split(/Or(?=[A-Z])/) : []).map(group => group.split(/And(?=[A-Z])/).map(part => {
      const ignore = /IgnoreCase$/.test(part)
      const bare = part.replace(/IgnoreCase$/, '')
      const exact = fields.has(low(bare))
      const op = exact ? null : Object.keys(OPERATORS).find(o => bare.endsWith(o) && bare.length > o.length)
      const name = property(op ? bare.slice(0, -op.length) : bare)
      const [size, test] = op ? OPERATORS[op] : [1, (r, v, a) => r.equals(v, a)]
      const at = used
      used += size
      return (row, args) => {
        const lower = v => (ignore && typeof v === 'string' ? v.toLowerCase() : v)
        const v = lower(row.f[name])
        return v === null && op !== 'IsNull' && op !== 'IsNotNull' ? false : test(rt, v, ...args.slice(at, at + size).map(lower))
      }
    }))
    if (used !== method.params.length) throw new JavaError(`${method.name} needs ${used} ${used === 1 ? 'parameter' : 'parameters'}, but has ${method.params.length}`, line, 'Give it one parameter for each condition in its name.')
    const sorts = [...order.matchAll(/([A-Z][A-Za-z]*?)(Asc|Desc)(?=[A-Z]|$)|([A-Z][A-Za-z]*)$/g)].map(s => [property(s[1] ?? s[3]), s[2] === 'Desc' ? -1 : 1])
    const limit = m[2] ? Number(m[3] || 1) : Infinity
    return args => {
      let rows = all(cls).filter(r => !any.length || any.some(group => group.every(test => test(r, args))))
      rows.sort((a, b) => sorts.reduce((n, [f, way]) => n || way * rt.compare(a.f[f], b.f[f]), 0))
      rows = rows.slice(0, limit)
      if (m[1] === 'count') return rows.length
      if (m[1] === 'exists') return rows.length > 0
      if (m[1] === 'delete') { rows.forEach(r => remove(cls, r)); return method.returns.name === 'void' ? undefined : rows.length }
      if (method.returns.name === 'List') return new JList(rows)
      if (rows.length > 1) rt.raise('DataAccessException', `Query did not return a unique result: ${rows.length} results were returned`, 'Return a List, or use findFirstBy.')
      return method.returns.name === 'Optional' ? new JOptional(rows[0] ?? null) : rows[0] ?? null
    }
  }

  const isRepository = cls => cls.kind === 'interface' && (cls.supers ?? []).some(s => REPOSITORIES.includes(s.name))

  function createRepository(cls) {
    const base = cls.supers.find(s => REPOSITORIES.includes(s.name))
    if (base.args.length !== 2) throw new JavaError(`${base.name} needs two types`, cls.line, `Write ${base.name}<Trip, Long>: what it stores, then the type of its id.`)
    const entity = rt.classes.get(base.args[0].name)
    if (!entity || !has(entity, 'Entity')) throw new JavaError(`${base.args[0].name} is not a managed type`, cls.line, entity ? `Add @Entity to ${entity.name}.` : 'The first type must be your @Entity class.')
    if (!idField(entity)) throw new JavaError(`${entity.name} has no @Id`, entity.line, 'Mark the field that identifies each row with @Id.')
    const box = { int: 'Integer', long: 'Long' }
    const idType = idField(entity).type.name
    if ((box[idType] ?? idType) !== base.args[1].name) throw new JavaError(`${entity.name}’s id is ${showType(idField(entity).type)}, but the repository says ${base.args[1].name}`, cls.line)
    const items = v => rt.library.itemsOf(v)
    const list = v => new JList(v)
    const byId = id => (id === null ? rt.raise('IllegalArgumentException', 'The given id must not be null') : load(entity, id))
    const built = {
      save: v => save(entity, v), saveAll: v => list(items(v).map(x => save(entity, x))), saveAndFlush: v => save(entity, v),
      findById: id => new JOptional(byId(id)), existsById: id => byId(id) !== null, getReferenceById: byId,
      findAll: () => list(all(entity)), findAllById: ids => list(all(entity).filter(r => items(ids).some(i => rt.equals(i, r.f[idField(entity).name])))),
      count: () => all(entity).length, delete: v => remove(entity, v), deleteAll: () => all(entity).forEach(r => remove(entity, r)),
      deleteById: id => { const r = byId(id); if (r) remove(entity, r) }, flush: () => flush(),
    }
    const queries = new Map(cls.methods.filter(m => !m.body && !(m.name in built)).map(m => [m.name, derive(m, entity, m.line)]))
    const repo = new JObj(cls)
    repo.handler = (name, args) => transaction(() => {
      if (queries.has(name)) return queries.get(name)(args)
      if (!(name in built)) throw new JavaError(`${cls.name} has no method ${name}()`, rt.line, didYouMean(name, repo.handler.names))
      if (built[name].length > args.length) throw new JavaError(`${cls.name}.${name} needs a value in its brackets`, rt.line)
      return built[name](...args.map(a => (typeof a === 'object' ? a : typeof a === 'number' ? num(a) : a)))
    })
    repo.handler.names = [...queries.keys(), ...Object.keys(built)]
    repo.handler.knows = name => repo.handler.names.includes(name) || cls.methods.every(m => m.name !== name)
    return repo
  }

  return { isRepository, createRepository, transaction, endRequest: () => { session = new Map() } }
}
