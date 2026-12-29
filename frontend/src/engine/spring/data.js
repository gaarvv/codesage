// Stands in for Spring Data JPA: repositories, query methods and transactions.
// Rows are kept apart from the objects your code holds, so rollbacks are real.
import { JavaError } from '../java/parser.js'
import { ClassRef, didYouMean, JList, JObj, JOptional, Native, num, showType } from '../java/values.js'
import { toJson } from './json.js'
import { readQuery } from './jpql.js'

const low = s => s[0].toLowerCase() + s.slice(1)
const has = (x, name) => x.annotations.some(a => a.name === name)
const setting = (x, annotation, key) => x.annotations.find(a => a.name === annotation)?.args[key]?.value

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
// Words that mean something in SQL can't be used as a table or column name.
const RESERVED = new Set('all and any array as between both case cast check constraint cross day default distinct else end except exists false fetch for foreign from full group groups having hour if in inner intersect interval is join key leading left like limit localtime localtimestamp minus minute month natural not null offset on or order over partition primary range right row rows second select set some table to top trailing true union unique unknown user using value values when where window with year'.split(' '))

/** A row's link to a row in another table. */
class Link { constructor(cls, id) { this.cls = cls; this.id = id } }

export const REPOSITORIES = ['JpaRepository', 'CrudRepository', 'ListCrudRepository', 'Repository']
export const DATA_TYPES = ['Page', 'Pageable', 'PageRequest', 'Sort', 'Slice']

/** Page, PageRequest and Sort. */
function installPaging(rt) {
  const sort = orders => new Native('Sort', { orders, show: () => (orders.length ? orders.map(([p, way]) => `${p}: ${way < 0 ? 'DESC' : 'ASC'}`).join(',') : 'UNSORTED') })
  const directed = (way, names) => sort(names.map(n => [n, way]))
  const DIRECTION = { ASC: new Native('Direction', { way: 1, text: 'ASC' }), DESC: new Native('Direction', { way: -1, text: 'DESC' }) }
  rt.extraConstants.Direction = DIRECTION
  rt.extraConstants.Sort = { Direction: new ClassRef('Direction') }
  const by = (...a) => (a[0] instanceof Native ? directed(a[0].way, a.slice(1)) : directed(1, a))
  rt.extraStatics.Sort = { by, unsorted: () => sort([]) }
  rt.extraMethods.Sort = { ascending: s => directed(1, s.orders.map(o => o[0])), descending: s => directed(-1, s.orders.map(o => o[0])), and: (s, o) => sort([...s.orders, ...o.orders]), isSorted: s => s.orders.length > 0 }
  const request = (page, size, order = sort([])) => {
    if (page < 0) rt.raise('IllegalArgumentException', 'Page index must not be less than zero')
    if (size < 1) rt.raise('IllegalArgumentException', 'Page size must not be less than one')
    return new Native('PageRequest', { page, size, sort: order })
  }
  rt.extraStatics.PageRequest = { of: (page, size, ...rest) => request(page, size, rest.length ? (rest[0].type === 'Sort' ? rest[0] : by(...rest)) : undefined), ofSize: size => request(0, size) }
  rt.extraMethods.PageRequest = { getPageNumber: p => p.page, getPageSize: p => p.size, getSort: p => p.sort, getOffset: p => p.page * p.size, withPage: (p, n) => request(n, p.size, p.sort) }
  const page = (items, at, total) => {
    const pages = Math.ceil(total / at.size)
    return new Native('Page', {
      items, at, total, pages, show: () => `Page ${at.page + 1} of ${pages} containing ${items.length ? rt.str(items[0]).split('@')[0].split('[')[0] : 'UNKNOWN'} instances`,
      json: () => {
        rt.log('hint', 'You’re sending Spring’s own Page as JSON. Spring advises against it, as its shape may change. Send a record of your own.')
        const order = { empty: !at.sort.orders.length, sorted: at.sort.orders.length > 0, unsorted: !at.sort.orders.length }
        return { content: items.map(i => toJson(rt, i)), empty: !items.length, first: at.page === 0, last: at.page + 1 >= pages, number: at.page, numberOfElements: items.length, pageable: { offset: at.page * at.size, pageNumber: at.page, pageSize: at.size, paged: true, sort: order, unpaged: false }, size: at.size, sort: order, totalElements: total, totalPages: pages }
      },
    })
  }
  rt.extraMethods.Page = {
    getContent: p => new JList([...p.items], true), getTotalElements: p => p.total, getTotalPages: p => p.pages, getNumber: p => p.at.page, getSize: p => p.at.size,
    getNumberOfElements: p => p.items.length, hasNext: p => p.at.page + 1 < p.pages, hasPrevious: p => p.at.page > 0, hasContent: p => p.items.length > 0, isEmpty: p => !p.items.length,
    isFirst: p => p.at.page === 0, isLast: p => p.at.page + 1 >= p.pages, map: (p, f) => page(p.items.map(i => rt.fn(f)(i)), p.at, p.total), stream: p => rt.library.methods.List.stream(new JList(p.items)), forEach: (p, f) => p.items.forEach(i => rt.fn(f)(i)),
  }
  Object.assign(rt.also, { PageRequest: ['Pageable'], Page: ['Slice'] })
  return page
}

export function createDatabase(rt) {
  const tables = new Map()
  let session = new Map() // the objects this request is working with, by table and id
  let open = null // the running transaction: what every row it changed looked like before
  const page = installPaging(rt)

  const table = cls => {
    if (!tables.has(cls.name)) tables.set(cls.name, { cls, rows: new Map(), next: 1 })
    return tables.get(cls.name)
  }
  const allFields = cls => rt.chain(cls).flatMap(c => c.fields).filter(f => !f.mods.has('static') && !has(f, 'Transient'))
  const idField = cls => allFields(cls).find(f => has(f, 'Id'))
  const versionField = cls => allFields(cls).find(f => has(f, 'Version'))
  const idOf = obj => obj.f[idField(obj.cls).name]
  const isEntity = cls => Boolean(cls && !cls.native && cls.annotations && has(cls, 'Entity'))
  const handle = (cls, id) => `${cls.name}:${rt.key(id)}`

  /** Changes a row, and remembers how it was in case the transaction fails. */
  function write(cls, id, row) {
    const at = handle(cls, id)
    const { rows } = table(cls)
    const k = rt.key(id)
    if (open && !open.before.has(at)) open.before.set(at, [rows, k, rows.get(k)])
    if (row) rows.set(k, row); else rows.delete(k)
  }
  function rowOf(obj) {
    const row = {}
    for (const f of allFields(obj.cls)) {
      const v = obj.f[f.name]
      if (!(v instanceof JObj) || !isEntity(v.cls)) { row[f.name] = v; continue }
      const id = idOf(v)
      if (id === null || !table(v.cls).rows.has(rt.key(id))) rt.raise('InvalidDataAccessApiUsageException', `Persistent instance of '${obj.cls.name}' references an unsaved transient instance of '${v.cls.name}'`, `Save the ${v.cls.name} first, or load it with findById.`)
      row[f.name] = new Link(v.cls, id)
    }
    return row
  }
  const sameCell = (a, b) => (a instanceof Link && b instanceof Link ? a.cls === b.cls && rt.equals(a.id, b.id) : rt.equals(a, b))
  const show = v => (v instanceof Link ? rt.str(v.id) : rt.str(v))

  function load(cls, id) {
    const at = handle(cls, id)
    if (session.has(at)) return session.get(at)
    const row = table(cls).rows.get(rt.key(id))
    if (!row) return null
    const obj = new JObj(cls)
    session.set(at, obj)
    for (const [name, v] of Object.entries(row)) obj.f[name] = v instanceof Link ? load(v.cls, v.id) : v
    obj.row = row
    obj.ready = true
    return obj
  }
  /** The rules every row must meet: @Column with nullable = false, unique = true, and the length of a text, which is 255 if nobody says. */
  function checkRow(cls, id, row) {
    for (const f of allFields(cls)) {
      const v = row[f.name]
      const needed = setting(f, 'Column', 'nullable') === false || setting(f, 'JoinColumn', 'nullable') === false || setting(f, 'ManyToOne', 'optional') === false
      const most = has(f, 'Lob') || setting(f, 'Column', 'columnDefinition') ? Infinity : num(setting(f, 'Column', 'length') ?? 255)
      if (typeof v === 'string' && v.length > most) rt.raise('DataIntegrityViolationException', `Value too long for column: ${cls.name}.${f.name} has room for ${most} characters, not for ${v.length}`)
      if (v === null && needed) rt.raise('DataIntegrityViolationException', `not-null property references a null or transient value: ${cls.name}.${f.name}`)
      const unique = setting(f, 'Column', 'unique') === true || setting(f, 'JoinColumn', 'unique') === true || has(f, 'OneToOne')
      if (unique && v !== null && [...table(cls).rows].some(([k, r]) => k !== rt.key(id) && sameCell(r[f.name], v))) rt.raise('DataIntegrityViolationException', `Unique index or primary key violation: ${cls.name}.${f.name} is already ${show(v)}`)
    }
  }
  function insert(cls, obj) {
    const version = versionField(cls)
    if (version && obj.f[version.name] === null) obj.f[version.name] = 0
    const row = rowOf(obj)
    checkRow(cls, idOf(obj), row)
    write(cls, idOf(obj), row)
    obj.row = row
    session.set(handle(cls, idOf(obj)), obj)
    return obj
  }
  /** Writes every changed object back, as Hibernate does when a transaction ends. */
  function flush() {
    for (const obj of session.values()) {
      if (!obj.row) continue
      const row = rowOf(obj)
      if (Object.keys(row).every(k => sameCell(row[k], obj.row[k]))) continue
      const now = table(obj.cls).rows.get(rt.key(idOf(obj)))
      const version = versionField(obj.cls)
      if (!now || (version && now[version.name] !== obj.row[version.name])) rt.raise('ObjectOptimisticLockingFailureException', `Row was updated or deleted by another transaction: [${obj.cls.name}#${rt.str(idOf(obj))}]`)
      if (version) row[version.name] = obj.f[version.name] = obj.row[version.name] + 1
      checkRow(obj.cls, idOf(obj), row)
      write(obj.cls, idOf(obj), row)
      obj.row = row
    }
  }
  /** Unchecked exceptions undo the work, checked ones don’t. */
  const undoes = e => !e.obj || rt.isA(e.obj.cls, 'RuntimeException') || rt.isA(e.obj.cls, 'Error')
  function transaction(work, { readOnly = false, fresh = false } = {}) {
    // Whoever joins and fails spoils it for everybody, also if the one who called catches the error.
    if (open && !fresh) try { return work() } catch (e) { if (undoes(e)) open.spoilt = true; throw e }
    const outer = [open, session]
    if (open) session = new Map() // a new transaction doesn’t see what the waiting one is working on
    open = { before: new Map(), readOnly }
    const undo = () => { for (const [rows, k, row] of open.before.values()) if (row) rows.set(k, row); else rows.delete(k); session = new Map() }
    try {
      const value = work()
      if (open.spoilt) rt.raise('UnexpectedRollbackException', 'Transaction silently rolled back because it has been marked as rollback-only', 'Something in here failed before, for example a save. After that, nothing in the same transaction counts any more, even if you catch the error.')
      if (!readOnly) flush()
      return value
    } catch (e) {
      if (undoes(e)) undo(); else flush()
      throw e
    } finally { open = outer[0]; if (open) session = outer[1] }
  }

  function save(cls, obj) {
    if (obj === null) rt.raise('InvalidDataAccessApiUsageException', 'Entity must not be null')
    const id = idField(cls)
    const t = table(cls)
    const current = obj.f[id.name]
    const isNew = current === null || (current === 0 && ['int', 'long'].includes(id.type.name))
    const generated = has(id, 'GeneratedValue')
    if (isNew && !generated) rt.raise('DataAccessException', `${cls.name} has no ${id.name}`, `Set the ${id.name} before saving, or add @GeneratedValue so the database picks one.`)
    if (isNew) { obj.f[id.name] = t.next++; try { return insert(cls, obj) } catch (e) { obj.f[id.name] = current; throw e } }
    const known = load(cls, current)
    const version = versionField(cls)
    if (known && known !== obj) {
      // With an empty version it counts as new, so Spring doesn't look whether it's there. It only inserts.
      if (version && !generated && obj.f[version.name] === null) rt.raise('DataIntegrityViolationException', `Unique index or primary key violation: ${cls.name}.${id.name} is already ${rt.str(current)}`)
      if (version && obj.f[version.name] !== null && obj.f[version.name] !== known.f[version.name]) rt.raise('ObjectOptimisticLockingFailureException', `Row was updated or deleted by another transaction: [${cls.name}#${rt.str(current)}]`)
      Object.assign(known.f, obj.f)
      return known
    }
    if (known) return obj
    if (generated) rt.raise('ObjectOptimisticLockingFailureException', `Row was updated or deleted by another transaction: [${cls.name}#${rt.str(current)}]`, `The database chooses ${id.name}, so leave it empty on a new ${cls.name}.`)
    return insert(cls, obj)
  }
  function remove(cls, obj) {
    const id = idOf(obj)
    for (const t of tables.values()) for (const row of t.rows.values()) for (const v of Object.values(row)) {
      if (v instanceof Link && v.cls === cls && rt.equals(v.id, id)) rt.raise('DataIntegrityViolationException', `Referential integrity constraint violation: a ${t.cls.name} still belongs to ${cls.name} ${rt.str(id)}`)
    }
    write(cls, id, null)
    session.delete(handle(cls, id))
    obj.row = null
  }
  const all = cls => { if (!open?.readOnly) flush(); return [...table(cls).rows.values()].map(r => load(cls, r[idField(cls).name])).sort((a, b) => rt.compare(idOf(a), idOf(b))) }

  /** Finds a field by name, also through a link: customerEmail is the email of the customer. */
  function path(cls, text) {
    const fields = new Map(allFields(cls).map(f => [f.name, f]))
    if (fields.has(text)) return { get: row => row.f[text] }
    for (const f of [...fields.values()].sort((a, b) => b.name.length - a.name.length)) {
      const next = rt.classes.get(f.type.name)
      if (!text.startsWith(f.name) || !isEntity(next) || !/^[A-Z_.]/.test(text.slice(f.name.length))) continue
      const rest = path(next, low(text.slice(f.name.length).replace(/^[_.]/, '')))
      if (rest) return { get: row => (row.f[f.name] === null ? null : rest.get(row.f[f.name])) }
    }
    return null
  }
  function sorted(cls, rows, order) {
    const by = order.orders.map(([name, way]) => [path(cls, name) ?? rt.raise('IllegalArgumentException', `No property '${name}' found for type '${cls.name}'`), way])
    return by.length ? [...rows].sort((a, b) => by.reduce((n, [p, way]) => n || way * rt.compare(p.get(a), p.get(b)), 0)) : rows
  }
  const cut = (cls, rows, at) => page(sorted(cls, rows, at.sort).slice(at.page * at.size, (at.page + 1) * at.size), at, rows.length)

  /** Reads a method name such as findByStatusOrderByDelayMinDesc. */
  function derive(method, cls, line) {
    const m = /^(find|read|get|count|exists|delete)(First|Top)?(\d*)[A-Za-z]*?By(.*)$/.exec(method.name)
    if (!m) throw new JavaError(`Spring can’t work out what ${method.name} should do`, line, 'Start it with findBy, countBy or existsBy, followed by a field name.')
    const names = allFields(cls).map(f => f.name)
    const property = text => {
      const name = text && low(text)
      const found = name && path(cls, name)
      if (!found) throw new JavaError(`No property ${name || '(empty)'} found for ${cls.name}`, line, `${didYouMean(name, names) ?? ''} ${cls.name} has: ${names.join(', ')}.`.trim())
      return found
    }
    const [conditions, order = ''] = m[4].split(/OrderBy(?=[A-Z])/)
    let used = 0
    const any = (conditions ? conditions.split(/Or(?=[A-Z])/) : []).map(group => group.split(/And(?=[A-Z])/).map(part => {
      const ignore = /IgnoreCase$/.test(part)
      const bare = part.replace(/IgnoreCase$/, '')
      const exact = names.includes(low(bare))
      const op = exact ? null : Object.keys(OPERATORS).find(o => bare.endsWith(o) && bare.length > o.length)
      const field = property(op ? bare.slice(0, -op.length) : bare)
      const [size, test] = op ? OPERATORS[op] : [1, (r, v, a) => r.equals(v, a)]
      const at = used
      used += size
      return (row, args) => {
        const lower = v => (ignore && typeof v === 'string' ? v.toLowerCase() : v)
        const v = lower(field.get(row))
        return v === null && op !== 'IsNull' && op !== 'IsNotNull' ? false : test(rt, v, ...args.slice(at, at + size).map(lower))
      }
    }))
    const extra = method.params.filter(p => ['Pageable', 'PageRequest', 'Sort'].includes(p.type.name)).length
    if (used !== method.params.length - extra) throw new JavaError(`${method.name} needs ${used} ${used === 1 ? 'parameter' : 'parameters'}, but has ${method.params.length - extra}`, line, 'Give it one parameter for each condition in its name.')
    const sorts = [...order.matchAll(/([A-Z][A-Za-z]*?)(Asc|Desc)(?=[A-Z]|$)|([A-Z][A-Za-z]*)$/g)].map(s => [property(s[1] ?? s[3]), s[2] === 'Desc' ? -1 : 1])
    const limit = m[2] ? Number(m[3] || 1) : Infinity
    const answer = answering(cls, method, extra)
    return args => {
      let rows = all(cls).filter(r => !any.length || any.some(group => group.every(test => test(r, args))))
      rows.sort((a, b) => sorts.reduce((n, [p, way]) => n || way * rt.compare(p.get(a), p.get(b)), 0))
      rows = rows.slice(0, limit)
      if (m[1] === 'count') return rows.length
      if (m[1] === 'exists') return rows.length > 0
      if (m[1] === 'delete') { rows.forEach(r => remove(cls, r)); return method.returns.name === 'void' ? undefined : rows.length }
      return answer(rows, args)
    }
  }
  /** Gives back what was found in the way the method asks for: a list, a page, or one of them. */
  function answering(cls, method, extra) {
    return (found, args) => {
      const how = extra ? args.at(-1) : null
      if (how?.type === 'PageRequest') { const cutout = cut(cls, found, how); return method.returns.name === 'List' ? new JList(cutout.items) : cutout }
      const rows = how?.type === 'Sort' ? sorted(cls, found, how) : found
      if (method.returns.name === 'List') return new JList(rows)
      if (rows.length > 1) rt.raise('IncorrectResultSizeDataAccessException', `Query did not return a unique result: ${rows.length} results were returned`, 'Return a List, or use findFirstBy.')
      return method.returns.name === 'Optional' ? new JOptional(rows[0] ?? null) : rows[0] ?? null
    }
  }

  /** What stands in an annotation, also if the text was put together from several. */
  const textOf = v => (v?.t === 'literal' ? v.value : v?.t === 'binary' && v.op === '+' ? `${textOf(v.left)}${textOf(v.right)}` : '')
  const isOn = (a, key) => a.args[key]?.value === true
  /** A method with a @Query above it. */
  function asked(method, line) {
    const query = method.annotations.find(a => a.name === 'Query')
    const modifying = method.annotations.find(a => a.name === 'Modifying')
    const read = readQuery(textOf(query.args.value), method, line, { rt, path, entity: name => { const cls = rt.classes.get(name); return isEntity(cls) ? cls : null }, fieldsOf: cls => allFields(cls).map(f => f.name) })
    const { cls } = read
    const changes = read.kind === 'update' || read.kind === 'delete'
    if (!changes) {
      const answer = answering(cls, method, method.params.filter(p => ['Pageable', 'PageRequest', 'Sort'].includes(p.type.name)).length)
      return args => { const rows = read.rows(all(cls), args); return read.kind === 'count' ? rows.length : answer(rows, args) }
    }
    if (!['void', 'int', 'Integer'].includes(method.returns.name)) throw new JavaError(`${method.name} changes rows, so it can only give back how many`, line, 'Make it void or int.')
    return args => {
      if (!modifying) rt.raise('InvalidDataAccessApiUsageException', `Expecting a SELECT query: ${textOf(query.args.value)}`, 'This query changes something. Say so with @Modifying above the method.')
      if (!open) rt.raise('InvalidDataAccessApiUsageException', 'Executing an update/delete query', 'It needs a transaction. Put @Transactional above this method, or above the one that calls it.')
      flush()
      // It goes straight to the table. Objects that somebody holds already don't hear about it.
      const now = [...table(cls).rows.values()].map(row => { const obj = new JObj(cls); for (const [name, v] of Object.entries(row)) obj.f[name] = v instanceof Link ? load(v.cls, v.id) : v; obj.ready = true; return obj })
      const rows = read.rows(now, args)
      for (const row of rows) {
        if (read.kind === 'delete') { write(cls, idOf(row), null); continue }
        for (const [name, v] of Object.entries(read.change(row, args))) row.f[name] = v === null ? null : rt.coerce(v, allFields(cls).find(f => f.name === name).type, line)
        const changed = rowOf(row)
        checkRow(cls, idOf(row), changed)
        write(cls, idOf(row), changed)
      }
      if (isOn(modifying, 'clearAutomatically')) session = new Map()
      return method.returns.name === 'void' ? undefined : rows.length
    }
  }

  const isRepository = cls => cls.kind === 'interface' && (cls.supers ?? []).some(s => REPOSITORIES.includes(s.name))
  /** The links of every entity are checked when the app starts, as Hibernate does. */
  function checkEntities(classes) {
    for (const cls of classes.filter(isEntity)) {
      if (RESERVED.has(cls.name.toLowerCase()) && !setting(cls, 'Table', 'name')) throw new JavaError(`${cls.name.toLowerCase()} is a word that SQL keeps for itself, so no table can be called that`, cls.line, `Choose another name for the table: @Table(name = "${cls.name.toLowerCase()}s").`)
      const word = allFields(cls).find(f => RESERVED.has(f.name.toLowerCase()) && !setting(f, 'Column', 'name'))
      if (word) throw new JavaError(`${word.name} is a word that SQL keeps for itself, so no column can be called that`, word.line, `Rename the field, or name the column yourself: @Column(name = "the_${word.name}").`)
    }
    for (const cls of classes.filter(isEntity)) for (const f of allFields(cls)) {
      const linked = isEntity(rt.classes.get(f.type.name))
      if (linked && !has(f, 'ManyToOne') && !has(f, 'OneToOne')) throw new JavaError(`${cls.name} has a ${f.type.name}, but doesn’t say how the two tables are linked`, f.line, 'Many rows can point to the same one? Put @ManyToOne above it.')
      if (!linked && has(f, 'ManyToOne')) throw new JavaError(`@ManyToOne on ${f.name} must point to an @Entity, and ${f.type.name} isn’t one`, f.line, f.type.name === 'List' ? 'Put it on the other side: many bookings point to one trip.' : null)
    }
  }

  function createRepository(cls) {
    const base = cls.supers.find(s => REPOSITORIES.includes(s.name))
    if (base.args.length !== 2) throw new JavaError(`${base.name} needs two types`, cls.line, `Write ${base.name}<Trip, Long>: what it stores, then the type of its id.`)
    const entity = rt.classes.get(base.args[0].name)
    if (!entity || !has(entity, 'Entity')) throw new JavaError(`${base.args[0].name} is not a managed type`, cls.line, entity ? `Add @Entity to ${entity.name}.` : 'The first type must be your @Entity class.')
    if (!idField(entity)) throw new JavaError(`${entity.name} has no @Id`, entity.line, 'Mark the field that identifies each row with @Id.')
    if (entity.kind === 'record') throw new JavaError(`${entity.name} is a record, and an @Entity can’t be one`, entity.line, 'Hibernate fills in and changes its fields, so use a class.')
    if (entity.constructors.length && !entity.constructors.some(c => !c.params.length)) throw new JavaError(`No default constructor for entity ${entity.name}`, entity.line, `Hibernate needs an empty one to build objects from rows: protected ${entity.name}() {}`)
    const box = { int: 'Integer', long: 'Long' }
    const idType = idField(entity).type.name
    if ((box[idType] ?? idType) !== base.args[1].name) throw new JavaError(`${entity.name}’s id is ${showType(idField(entity).type)}, but the repository says ${base.args[1].name}`, cls.line)
    const items = v => rt.library.itemsOf(v)
    const list = v => new JList(v)
    const byId = id => (id === null ? rt.raise('InvalidDataAccessApiUsageException', 'The given id must not be null') : load(entity, id))
    const writes = {
      save: v => save(entity, v), saveAll: v => list(items(v).map(x => save(entity, x))), saveAndFlush: v => { const saved = save(entity, v); flush(); return saved },
      delete: v => remove(entity, load(entity, idOf(v)) ?? v), deleteAll: (...a) => (a.length ? items(a[0]) : all(entity)).forEach(r => remove(entity, r)),
      deleteById: id => { const r = byId(id); if (r) remove(entity, r) }, flush: () => flush(),
    }
    const reads = {
      findById: id => new JOptional(byId(id)), existsById: id => byId(id) !== null, getReferenceById: byId,
      findAll: (...how) => (!how.length ? list(all(entity)) : how[0].type === 'Sort' ? list(sorted(entity, all(entity), how[0])) : cut(entity, all(entity), how[0])),
      findAllById: ids => list(all(entity).filter(r => items(ids).some(i => rt.equals(i, idOf(r))))), count: () => all(entity).length,
    }
    const built = { ...reads, ...writes }
    const queries = new Map(cls.methods.filter(m => !m.body && (has(m, 'Query') || !(m.name in built))).map(m => [m.name, has(m, 'Query') ? asked(m, m.line) : derive(m, entity, m.line)]))
    const spoken = new Set(cls.methods.filter(m => has(m, 'Query')).map(m => m.name))
    const own = new Map(cls.methods.map(m => [m.name, [...m.annotations, ...cls.annotations].find(a => a.name === 'Transactional')]))
    const repo = new JObj(cls)
    repo.handler = (name, args) => {
      const tx = own.get(name)
      const asks = queries.get(name)
      if (asks && tx) return transaction(() => asks(args), { readOnly: isOn(tx, 'readOnly') })
      if (asks && (open || spoken.has(name))) return asks(args) // Only the methods that every repository has bring a transaction of their own.
      if (asks && name.startsWith('delete')) rt.raise('InvalidDataAccessApiUsageException', 'No EntityManager with actual transaction available for current thread - cannot reliably process \'remove\' call', 'Your own delete methods need a transaction. Mark the method that calls this one @Transactional.')
      return transaction(() => {
        if (asks) return asks(args)
        if (!(name in built)) throw new JavaError(`${cls.name} has no method ${name}()`, rt.line, didYouMean(name, repo.handler.names))
        if (built[name].length > args.length) throw new JavaError(`${cls.name}.${name} needs a value in its brackets`, rt.line)
        return built[name](...args.map(a => (typeof a === 'object' ? a : typeof a === 'number' ? num(a) : a)))
      }, { readOnly: !(name in writes) && !name.startsWith('delete') })
    }
    repo.handler.names = [...queries.keys(), ...Object.keys(built)]
    repo.handler.knows = name => repo.handler.names.includes(name) || cls.methods.every(m => m.name !== name)
    return repo
  }

  // ---- What stays when the program ends ----
  /** Everything in the tables, without the classes of this program. */
  function dump() {
    const plain = v => (v instanceof Link ? { link: v.cls.name, id: v.id } : v instanceof JObj && v.cls.kind === 'enum' ? { enum: v.cls.name, name: v.name } : v)
    return [...tables].map(([name, t]) => ({ name, next: t.next, rows: [...t.rows].map(([k, row]) => [k, Object.fromEntries(Object.entries(row).map(([f, v]) => [f, plain(v)]))]) }))
  }
  function restore(kept) {
    const back = v => {
      if (v === null || Object.getPrototypeOf(v) !== Object.prototype) return v
      const cls = rt.classes.get(v.link ?? v.enum)
      if (v.link) return new Link(cls, v.id)
      rt.ready(cls)
      return cls.statics[v.name]
    }
    for (const { name, next, rows } of kept) tables.set(name, { cls: rt.classes.get(name), next, rows: new Map(rows.map(([k, row]) => [k, Object.fromEntries(Object.entries(row).map(([f, v]) => [f, back(v)]))])) })
  }

  return { isRepository, createRepository, checkEntities, transaction, dump, restore,
    get inside() { return Boolean(open) },
    /** Each request has its own objects and its own transaction, also if another one comes in between. */
    inRequest(work) { const outer = [open, session]; open = null; session = new Map(); try { return work() } finally { [open, session] = outer } } }
}
