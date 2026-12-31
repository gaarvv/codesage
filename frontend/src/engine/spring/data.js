// Stands in for Spring Data JPA: repositories, and what their methods ask by name or with @Query.
import { JavaError } from '../java/parser.js'
import { Dbl, didYouMean, JArray, JList, JObj, JOptional, num, showType } from '../java/values.js'
import { readQuery } from './jpql.js'
import { createMapping, has, isEntity } from './mapping.js'
import { DATA_TYPES, installPaging } from './paging.js'
import { createStore } from './session.js'
import { questionFor } from './sql.js'

const low = s => s[0].toLowerCase() + s.slice(1)
const escape = '\\'
// What a word in a method's name tests, and how it stands in SQL. Longest first, so GreaterThanEqual isn’t read as GreaterThan.
const OPERATORS = {
  GreaterThanEqual: [1, (rt, v, a) => rt.compare(v, a) >= 0, x => `${x}>=?`], LessThanEqual: [1, (rt, v, a) => rt.compare(v, a) <= 0, x => `${x}<=?`],
  GreaterThan: [1, (rt, v, a) => rt.compare(v, a) > 0, x => `${x}>?`], LessThan: [1, (rt, v, a) => rt.compare(v, a) < 0, x => `${x}<?`],
  StartingWith: [1, (_, v, a) => v.startsWith(a), x => `${x} like ? escape '${escape}'`], EndingWith: [1, (_, v, a) => v.endsWith(a), x => `${x} like ? escape '${escape}'`], Containing: [1, (_, v, a) => v.includes(a), x => `${x} like ? escape '${escape}'`],
  Between: [2, (rt, v, a, b) => rt.compare(v, a) >= 0 && rt.compare(v, b) <= 0, x => `${x} between ? and ?`],
  IsNotNull: [0, (_, v) => v !== null, x => `${x} is not null`], IsNull: [0, (_, v) => v === null, x => `${x} is null`], NotIn: [1, (rt, v, a, _, same) => !rt.library.itemsOf(a).some(x => same(x, v)), (x, n) => `${x} not in (${marks(n)})`],
  Before: [1, (rt, v, a) => rt.compare(v, a) < 0, x => `${x}<?`], After: [1, (rt, v, a) => rt.compare(v, a) > 0, x => `${x}>?`],
  False: [0, (_, v) => v === false, x => `${x}=false`], True: [0, (_, v) => v === true, x => `${x}=true`], Not: [1, (rt, v, a, _, same) => !same(v, a), x => `${x}<>?`], In: [1, (rt, v, a, _, same) => rt.library.itemsOf(a).some(x => same(x, v)), (x, n) => `${x} in (${marks(n)})`],
  Is: [1, (rt, v, a, _, same) => same(v, a), x => `${x}=?`],
}
const marks = n => Array(n).fill('?').join(',')

export const REPOSITORIES = ['JpaRepository', 'CrudRepository', 'ListCrudRepository', 'Repository']
export { DATA_TYPES }
const isHow = p => ['Pageable', 'PageRequest', 'Sort'].includes(p.type.name)

export function createDatabase(rt, settings = {}) {
  const mapping = createMapping(rt)
  const { describe } = mapping
  const { page, slice } = installPaging(rt)
  const db = createStore(rt, mapping, settings)
  const { same, idOf } = db

  /** Finds a field by name, also through a link: customerEmail is the email of the customer. */
  function path(cls, text) {
    const { byName } = describe(cls)
    if (byName.has(text)) return { get: row => row.f[text], steps: [text], type: byName.get(text).type, field: byName.get(text) }
    for (const f of [...byName.values()].filter(x => x.kind === 'link').sort((a, b) => b.name.length - a.name.length)) {
      if (!text.startsWith(f.name) || !/^[A-Z_.]/.test(text.slice(f.name.length))) continue
      const rest = path(f.to, low(text.slice(f.name.length).replace(/^[_.]/, '')))
      if (rest) return { get: row => (row.f[f.name] === null ? null : rest.get(row.f[f.name])), steps: [f.name, ...rest.steps], type: rest.type, field: rest.field }
    }
    return null
  }
  const NO_SORT = { orders: [] }
  const ordersOf = (cls, sort) => sort.orders.map(([name, way]) => [path(cls, name) ?? rt.raise('PropertyReferenceException', `No property '${name}' found for type '${cls.name}'`), way])
  const orderText = orders => orders.map(([text, way]) => `${text}${way < 0 ? ' desc' : ''}`)
  const byOrders = (all, orders) => (orders.length ? [...all].sort((a, b) => orders.reduce((n, [get, way]) => n || way * nullsFirst(get(a), get(b)), 0)) : all)
  /** H2 puts rows without a value first. */
  const nullsFirst = (a, b) => (a === null || b === null ? (a === null ? 0 : 1) - (b === null ? 0 : 1) : rt.compare(a, b))

  /** Reads @EntityGraph(attributePaths = {"trip", "trip.company"}): what should come along at once. */
  function graphOf(cls, method) {
    const graph = method.annotations.find(a => a.name === 'EntityGraph')
    if (!graph) return {}
    const said = graph.args.attributePaths ?? graph.args.value
    const plan = {}
    for (const way of (said?.t === 'array' ? said.items : [said]).map(v => v?.value)) {
      let [at, home] = [plan, cls]
      for (const step of String(way).split('.')) {
        const f = describe(home).byName.get(step)
        if (!f?.to) throw new JavaError(`${home.name} has no link called ${step}, so @EntityGraph can’t load it`, method.line, `${didYouMean(step, describe(home).fields.filter(x => x.to).map(x => x.name)) ?? ''} Name the field of the link: @EntityGraph(attributePaths = "trip").`.trim())
        at = at[step] ??= {}
        home = f.to
      }
    }
    return plan
  }

  /** Reads @Lock(LockModeType.PESSIMISTIC_WRITE): the rows that are found belong to whoever asked, until the transaction is over. */
  function lockOf(method, line) {
    const lock = method.annotations.find(a => a.name === 'Lock')
    if (!lock) return null
    const mode = lock.args.value?.name
    if (!mode) throw new JavaError('@Lock needs to know which lock', line, 'Write @Lock(LockModeType.PESSIMISTIC_WRITE).')
    if (!['PESSIMISTIC_WRITE', 'PESSIMISTIC_READ'].includes(mode)) throw new JavaError(`CodeSage doesn’t know LockModeType.${mode}`, line, 'It knows PESSIMISTIC_WRITE. For versions, a @Version field is enough.')
    return () => { if (!db.open) rt.raise('InvalidDataAccessApiUsageException', 'No active transaction', 'A lock lasts as long as the transaction, so there must be one. Put @Transactional above the method that calls this.'); db.step() }
  }

  // ---- Giving back what was found ----
  /** What a method wants for each row: the object itself, or a record with some of its fields. */
  function shapeOf(cls, method) {
    const type = ['List', 'Optional', 'Page', 'Slice', 'Set', 'Collection'].includes(method.returns.name) ? method.returns.args[0] : method.returns
    const wanted = rt.classes.get(type?.name)
    return !wanted || wanted === cls || wanted.native || wanted.kind !== 'record' ? null : wanted
  }
  /**
   * Turns rows into what the method gives back, and asks the database along the way.
   * @param found everything that fits, sorted
   * @param question from sql.js, with its conditions, `where` and `by`
   * @param make makes objects of the rows that are wanted
   */
  function giveBack(method, found, how, { question, what, where, by, group, having, limit = null, always = false, lock = null }, make) {
    const paged = how?.type === 'PageRequest' ? how : null
    if (!paged) {
      const sql = `${question.select({ what, where, by, group, having, most: limit })}${lock ? ' for update' : ''}`
      if (lock) lock(limit === null ? found : found.slice(0, limit), sql) // Finding and locking are one step.
      db.ask(sql)
      const all = make(limit === null ? found : found.slice(0, limit))
      if (['List', 'Collection'].includes(method.returns.name)) return new JList(all, false, 'ArrayList')
      if (all.length > 1) rt.raise('IncorrectResultSizeDataAccessException', `Query did not return a unique result: ${all.length} results were returned`, 'Return a List, or use findFirstBy.')
      return method.returns.name === 'Optional' ? new JOptional(all[0] ?? null) : all[0] ?? null
    }
    const skip = paged.page * paged.size
    const sliced = method.returns.name === 'Slice'
    db.ask(question.select({ what, where, by, group, having, skip, most: paged.size, always }))
    const items = make(found.slice(skip, skip + paged.size))
    if (method.returns.name === 'List') return new JList(items, false, 'ArrayList')
    if (sliced) return slice(items, paged, found.length > skip + paged.size)
    // A page that isn't full tells how many there are, so nobody has to count.
    if (items.length === paged.size || (skip && !items.length)) db.ask(question.count(where))
    return page(items, paged, found.length)
  }

  /** Reads a method name such as findByStatusOrderByDelayMinDesc. */
  function derive(method, cls, line) {
    const m = /^(find|read|get|count|exists|delete)(First|Top)?(\d*)[A-Za-z]*?By(.*)$/.exec(method.name)
    if (!m) throw new JavaError(`Spring can’t work out what ${method.name} should do`, line, 'Start it with findBy, countBy or existsBy, followed by a field name.')
    const { names } = describe(cls)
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
      const op = exact ? 'Is' : Object.keys(OPERATORS).find(o => bare.endsWith(o) && bare.length > o.length) ?? 'Is'
      const field = property(!exact && bare.endsWith(op) ? bare.slice(0, -op.length) : bare)
      const [size, test, text] = OPERATORS[op]
      const at = used
      used += size
      const lower = v => (ignore && typeof v === 'string' ? v.toLowerCase() : v)
      // Asking for null means asking who has nothing there.
      const real = args => (args[at] === null && op === 'Is' ? OPERATORS.IsNull : args[at] === null && op === 'Not' ? OPERATORS.IsNotNull : null)
      return {
        test: (row, args) => { const v = lower(field.get(row)); return real(args) ? real(args)[1](rt, v) : v === null && op !== 'IsNull' && op !== 'IsNotNull' ? false : test(rt, v, lower(args[at] ?? null), lower(args[at + 1] ?? null), same) },
        sql: (q, args) => { const x = q.at(field.steps); const shown = (real(args)?.[2] ?? text)(ignore ? `upper(${x})` : x, args[at]?.items || args[at]?.map ? rt.library.itemsOf(args[at]).length : 1); return ignore ? shown.replace('?', 'upper(?)') : shown },
      }
    }))
    const extra = method.params.filter(isHow).length
    if (used !== method.params.length - extra) throw new JavaError(`${method.name} needs ${used} ${used === 1 ? 'parameter' : 'parameters'}, but has ${method.params.length - extra}`, line, 'Give it one parameter for each condition in its name.')
    const sorts = [...order.matchAll(/([A-Z][A-Za-z]*?)(Asc|Desc)(?=[A-Z]|$)|([A-Z][A-Za-z]*)$/g)].map(s => [property(s[1] ?? s[3]), s[2] === 'Desc' ? -1 : 1])
    const limit = m[2] ? Number(m[3] || 1) : null
    const graph = graphOf(cls, method)
    const shape = shapeOf(cls, method)
    const lock = lockOf(method, line)
    if (lock && (shape || extra || !/^(find|read|get)$/.test(m[1]))) throw new JavaError(`@Lock doesn’t fit above ${method.name}`, line, 'Lock whole objects that you look for, such as with findByName. No counts, no records and no pages.')
    const parts = shape?.components.map(c => path(cls, c.name) ?? (() => { throw new JavaError(`${cls.name} has no ${c.name}, so ${method.name} can’t fill a ${shape.name}`, line, `${didYouMean(c.name, names) ?? ''} ${cls.name} has: ${names.join(', ')}.`.trim()) })())
    return args => {
      lock?.()
      db.before(cls)
      const question = questionFor(describe, cls)
      question.fetch(graph)
      const how = extra ? args.at(-1) : null
      const where = any.map(group => group.map(c => c.sql(question, args)).join(' and ')).join(' or ')
      const orders = [...sorts, ...ordersOf(cls, how?.sort ?? (how?.type === 'Sort' ? how : NO_SORT))]
      const by = orderText(orders.map(([p, way]) => [question.at(p.steps), way]))
      const found = byOrders(db.glimpsesOf(cls).filter(r => !any.length || any.some(group => group.every(c => c.test(r, args)))), orders.map(([p, way]) => [p.get, way]))
      if (m[1] === 'count') { db.ask(question.count(where)); return found.length }
      if (m[1] === 'exists') { db.ask(question.select({ what: [question.at([])], where, most: 1 })); return found.length > 0 }
      const objects = rows => db.bring(cls, rows.map(r => r.row), graph)
      if (m[1] === 'delete') {
        db.ask(question.select({ where, by }))
        const all = objects(found)
        if (all.length && !db.open) rt.raise('InvalidDataAccessApiUsageException', 'No EntityManager with actual transaction available for current thread - cannot reliably process \'remove\' call', 'Your own delete methods need a transaction. Mark the method that calls this one @Transactional.')
        all.forEach(o => db.remove(o))
        return method.returns.name === 'void' ? undefined : found.length
      }
      if (shape) return giveBack(method, found, how, { question, what: parts.map(p => question.at(p.steps)), where, by, limit }, rows => rows.map(r => rt.construct(shape, parts.map(p => p.get(r)))))
      return giveBack(method, found, how, { question, where, by, limit, lock: lock && ((rows, sql) => db.lock(cls, rows.map(r => r.row), sql)) }, objects)
    }
  }

  /** What stands in an annotation, also if the text was put together from several. */
  const textOf = v => (v?.t === 'literal' ? v.value : v?.t === 'binary' && v.op === '+' ? `${textOf(v.left)}${textOf(v.right)}` : '')
  const isOn = (a, key) => a.args[key]?.value === true
  /** A method with a @Query above it. */
  function asked(method, home, line) {
    const query = method.annotations.find(a => a.name === 'Query')
    const modifying = method.annotations.find(a => a.name === 'Modifying')
    if (query.args.nativeQuery) throw new JavaError('CodeSage doesn’t know nativeQuery', line, 'Write the query in the language of JPA, with the names of your classes and fields.')
    const read = readQuery(textOf(query.args.value), method, line, { rt, path, describe, same, entity: mapping.entity, all: db.glimpsesOf })
    const { cls } = read
    if (read.kind === 'update' || read.kind === 'delete') return changing(method, read, modifying, textOf(query.args.value), line)

    const extra = method.params.some(isHow)
    const graph = graphOf(cls, method)
    const lock = lockOf(method, line)
    if (lock && (read.kind === 'values' || extra || read.distinct)) throw new JavaError(`@Lock doesn’t fit above ${method.name}`, line, 'Lock whole objects: SELECT s FROM Seat s WHERE … . No counts, no records and no pages.')
    const lists = read.joins.filter(j => j.fetch && j.field.kind === 'list')
    if (lists.length > 1) throw new JavaError(`Cannot simultaneously fetch multiple bags: [${lists.map(j => `${j.field.decl.name}`).join(', ')}]`, line, 'Two lists at once would give every pair of them. Load one with JOIN FETCH, and the other with a second query.')
    const shape = read.kind === 'values' ? shapeOf(cls, method) ?? (read.made ? rt.classes.get(read.made) : null) : null
    if (shape) {
      if (shape.components.length !== read.what.length) throw new JavaError(`${method.name} chooses ${read.what.length} ${read.what.length === 1 ? 'value' : 'values'}, but ${shape.name} has ${shape.components.length} parts`, line, 'The values go into the record from left to right.')
      shape.components.forEach((c, n) => { if (read.what[n].whole64 && /^(int|Integer)$/.test(c.type.name)) throw new JavaError(`Missing constructor for type '${shape.name}'`, line, `A count is a long, so make it long ${c.name}.`) })
    }
    return args => {
      lock?.()
      db.before(cls, ...read.joins.map(j => j.field.to), ...read.within)
      const question = questionFor(describe, cls)
      question.fetch(graph)
      const nodes = { [read.alias]: question.root }
      const plans = { [read.alias]: graph }
      let rows = db.glimpsesOf(cls).map(r => ({ [read.alias]: r }))
      for (const { from, field, as, left, fetch } of read.joins) {
        nodes[as] = question.join(nodes[from], field, { kind: left ? 'left join' : 'join', fetch: fetch && read.kind === 'objects' })
        if (fetch) plans[as] = plans[from][field.name] = {}
        rows = rows.flatMap(row => {
          const there = row[from]?.f[field.name] ?? null
          const all = there === null ? [] : field.kind === 'list' ? there.items : [there]
          return all.length ? all.map(x => ({ ...row, [as]: x })) : left ? [{ ...row, [as]: null }] : []
        })
      }
      const q = { at: question.at, also: question.also, nodes }
      const where = read.test?.sql(q, args)
      const how = extra ? args.at(-1) : null
      rows = read.rows(rows, args)
      if (read.kind === 'values') return values(q, question, rows, args, how, where)
      const orders = [...read.orders.map(([f, way]) => [f, way]), ...ordersOf(cls, how?.sort ?? (how?.type === 'Sort' ? how : NO_SORT)).map(([p, way]) => [{ get: row => p.get(row[read.alias]), sql: () => question.at(p.steps) }, way])]
      const by = orderText(orders.map(([f, way]) => [f.sql(q, args), way]))
      rows = byOrders(rows, orders.map(([f, way]) => [row => f.get(row, args), way]))
      if (lists.length && how?.type === 'PageRequest') rt.log('hint', `${method.name} fetches a list and wants a page. The rows of the list are in the way when pages are counted, so load the list in a second question.`)
      for (const { as, from, field } of lists) plans[from][field.name].$only = new Set(rows.map(row => row[as]?.row))
      const roots = [...new Set(rows.map(row => row[read.alias]))]
      return giveBack(method, lists.length || read.distinct ? roots : rows.map(row => row[read.alias]), how, { question, where, by, lock: lock && ((rows, sql) => db.lock(cls, rows.map(r => r.row), sql)) }, all => db.bring(cls, all.map(r => r.row), plans[read.alias]))
    }

    function values(q, question, rows, args, how, where) {
      const counted = read.what.some(w => w.about)
      const keys = rows.map(row => read.groups.map(g => rt.key(g.get(row, args))).join('|'))
      const groups = !counted && !read.groups.length ? rows.map(row => [row]) : read.groups.length ? [...new Set(keys)].map(k => rows.filter((_, n) => keys[n] === k)) : [rows]
      const valueOf = (w, group) => (w.about ? w.about(group, args) : w.get(group[0], args))
      const sorts = [...read.orders, ...ordersOf(cls, how?.sort ?? (how?.type === 'Sort' ? how : NO_SORT)).map(([p, way]) => [{ get: row => p.get(row[read.alias]), sql: () => question.at(p.steps) }, way])]
      const what = read.what.map(w => w.sql(q, args))
      const group = read.groups.map(g => g.sql(q, args))
      const having = read.having?.sql(q, args)
      const by = orderText(sorts.map(([w, way]) => [w.sql(q, args), way]))
      const all = byOrders(read.having ? groups.filter(g => read.having.test(g, args)) : groups, sorts.map(([w, way]) => [g => valueOf(w, g), way])).map(g => read.what.map(w => valueOf(w, g)))
      const some = read.distinct ? all.filter((row, n) => all.findIndex(other => other.every((v, at) => same(v, row[at]))) === n) : all
      if (read.distinct) what[0] = `distinct ${what[0]}`
      const made = giveBack(method, some, how, { question, what, where, by, group, having }, list => list.map(row => (shape ? rt.construct(shape, row) : row.length === 1 ? row[0] : new JArray(row))))
      return typeof made === 'number' || made instanceof Dbl ? rt.coerce(made, method.returns, line) : made
    }
  }
  /** UPDATE and DELETE go straight to the table. Objects that somebody holds already don't hear about it. */
  function changing(method, read, modifying, text, line) {
    const { cls } = read
    if (!['void', 'int', 'Integer'].includes(method.returns.name)) throw new JavaError(`${method.name} changes rows, so it can only give back how many`, line, 'Make it void or int.')
    return args => {
      if (!modifying) rt.raise('InvalidDataAccessApiUsageException', `Expecting a SELECT query: ${text}`, 'This query changes something. Say so with @Modifying above the method.')
      if (!db.open || db.open.isOver) rt.raise('InvalidDataAccessApiUsageException', 'Executing an update/delete query', 'It needs a transaction. Put @Transactional above this method, or above the one that calls it.')
      if (isOn(modifying, 'flushAutomatically')) db.flush(); else db.before(cls, ...read.within)
      const question = questionFor(describe, cls)
      const q = { at: question.at, also: question.also, nodes: { [read.alias]: question.root } }
      const { table: name } = describe(cls)
      const where = read.test ? ` where ${read.test.sql(q, args)}` : ''
      const sql = read.kind === 'delete' ? `delete from ${name} ${question.root.as}${where}` : `update ${name} ${question.root.as} set ${read.set(q, args)}${where}`
      db.ask(sql)
      const rows = read.rows(db.glimpsesOf(cls).map(r => ({ [read.alias]: r })), args)
      for (const found of rows) {
        const { row } = found[read.alias]
        const id = row[describe(cls).id.name]
        if (read.kind === 'delete') { db.deleteRow(cls, id, sql); continue }
        const changed = { ...row }
        for (const [field, v] of Object.entries(read.change(found, args))) changed[field] = v === null ? null : db.plainLink(rt.coerce(v, describe(cls).byName.get(field).decl.type, line))
        db.checkRow(cls, changed, sql)
        db.write(cls, id, changed)
      }
      if (isOn(modifying, 'clearAutomatically')) db.clear()
      return method.returns.name === 'void' ? undefined : rows.length
    }
  }

  const isRepository = cls => cls.kind === 'interface' && (cls.supers ?? []).some(s => REPOSITORIES.includes(s.name))

  function createRepository(cls) {
    const base = cls.supers.find(s => REPOSITORIES.includes(s.name))
    if (base.args.length !== 2) throw new JavaError(`${base.name} needs two types`, cls.line, `Write ${base.name}<Trip, Long>: what it stores, then the type of its id.`)
    const entity = rt.classes.get(base.args[0].name)
    if (!isEntity(entity)) throw new JavaError(`${base.args[0].name} is not a managed type`, cls.line, entity ? `Add @Entity to ${entity.name}.` : 'The first type must be your @Entity class.')
    const about = describe(entity)
    if (!about.id) throw new JavaError(`${entity.name} has no @Id`, entity.line, 'Mark the field that identifies each row with @Id.')
    if (entity.kind === 'record') throw new JavaError(`${entity.name} is a record, and an @Entity can’t be one`, entity.line, 'Hibernate fills in and changes its fields, so use a class.')
    if (entity.constructors.length && !entity.constructors.some(c => !c.params.length)) throw new JavaError(`No default constructor for entity ${entity.name}`, entity.line, `Hibernate needs an empty one to build objects from rows: protected ${entity.name}() {}`)
    const box = { int: 'Integer', long: 'Long' }
    const idType = about.id.type
    if ((box[idType] ?? idType) !== base.args[1].name) throw new JavaError(`${entity.name}’s id is ${showType(about.id.decl.type)}, but the repository says ${base.args[1].name}`, cls.line)
    const items = v => rt.library.itemsOf(v)
    const list = v => new JList(v, false, 'ArrayList')
    const known = id => (id === null ? rt.raise('InvalidDataAccessApiUsageException', 'The given id must not be null') : id)
    const byId = id => db.find(entity, known(id))
    const ask = () => { db.before(entity); return questionFor(describe, entity) }
    const plainly = { name: 'findAll', returns: { name: 'List' } }
    function all(how) {
      const question = ask()
      const orders = ordersOf(entity, how?.sort ?? (how?.type === 'Sort' ? how : NO_SORT))
      const by = orderText(orders.map(([p, way]) => [question.at(p.steps), way]))
      return giveBack(how?.type === 'PageRequest' ? { returns: { name: 'Page' } } : plainly, byOrders(db.glimpsesOf(entity), orders.map(([p, way]) => [p.get, way])), how, { question, by, always: true }, rows => db.bring(entity, rows.map(r => r.row)))
    }
    function counted(where) { const question = ask(); db.ask(question.select({ what: ['count(*)'], where: where && `${question.at([])}=?` })) }
    const some = ids => { const wanted = items(ids); if (!wanted.length) return []; const question = ask(); db.ask(question.select({ where: `${question.at([])} in (${marks(wanted.length)})` })); return db.bring(entity, db.glimpsesOf(entity).filter(r => wanted.some(i => rt.equals(i, idOf(r)))).map(r => r.row)) }
    const writes = {
      save: v => db.save(entity, v), saveAll: v => list(items(v).map(x => db.save(entity, x))), saveAndFlush: v => { const saved = db.save(entity, v); db.flush(); return saved },
      delete: v => db.drop(entity, v), deleteAll: (...a) => (a.length ? items(a[0]) : items(all())).forEach(r => db.drop(entity, r)),
      deleteById: id => { const r = byId(id); if (r) db.remove(r) }, deleteAllById: ids => items(ids).forEach(id => writes.deleteById(id)), flush: () => db.flush(),
      deleteAllInBatch: () => { const question = ask(); const sql = `delete from ${about.table} ${question.root.as}`; db.ask(sql); db.glimpsesOf(entity).forEach(r => db.deleteRow(entity, idOf(r), sql)) },
    }
    const reads = {
      findById: id => new JOptional(byId(id)), existsById: id => { counted(known(id)); return db.table(entity).rows.has(rt.key(id)) }, getReferenceById: id => db.refer(entity, known(id)),
      findAll: how => all(how), findAllById: ids => list(some(ids)), count: () => { counted(); return db.table(entity).rows.size },
    }
    const built = { ...reads, ...writes }
    const queries = new Map(cls.methods.filter(m => !m.body && (has(m, 'Query') || !(m.name in built))).map(m => [m.name, has(m, 'Query') ? asked(m, cls, m.line) : derive(m, entity, m.line)]))
    const locks = cls.methods.find(m => m.name in built && has(m, 'Lock'))
    if (locks) throw new JavaError(`CodeSage doesn’t know @Lock above ${locks.name}`, locks.line, 'Give the method a name of its own, such as findWithLockById(Long id). Spring understands that as well.')
    const graphs = cls.methods.find(m => m.name in built && has(m, 'EntityGraph'))
    if (graphs) throw new JavaError(`CodeSage doesn’t know @EntityGraph above ${graphs.name}`, graphs.line, 'Give the method a name of its own, such as findAllBy() or findByOrderById().')
    const own = new Map(cls.methods.map(m => [m.name, [[...m.annotations, ...cls.annotations].find(a => a.name === 'Transactional'), m.line]]))
    const repo = new JObj(cls)
    repo.handler = (name, args) => {
      const [tx, at] = own.get(name) ?? []
      const asks = queries.get(name)
      if (asks && tx) return rt.transactions.run(() => asks(args), rt.transactions.planOf(tx, at))
      if (asks) return db.inSession(() => asks(args)) // Only the methods that every repository has bring a transaction of their own.
      return db.transaction(() => {
        if (!(name in built)) throw new JavaError(`${cls.name} has no method ${name}()`, rt.line, didYouMean(name, repo.handler.names))
        if (built[name].length > args.length && name !== 'findAll') throw new JavaError(`${cls.name}.${name} needs a value in its brackets`, rt.line)
        return built[name](...args.map(a => (typeof a === 'object' ? a : typeof a === 'number' ? num(a) : a)))
      }, { readOnly: !(name in writes) })
    }
    repo.handler.names = [...queries.keys(), ...Object.keys(built)]
    repo.handler.knows = name => repo.handler.names.includes(name) || cls.methods.every(m => m.name !== name)
    return repo
  }

  return {
    isRepository, createRepository, store: db, said: db.said, transaction: db.transaction, transactionInSteps: db.transactionInSteps, aside: db.aside, apart: db.apart, dump: db.dump, inRequest: db.inRequest,
    checkEntities: classes => mapping.check(classes.filter(isEntity)),
    /** Makes the tables. `scripts` are the migrations, `kept` is what was in the database before. */
    prepare: (classes, scripts, kept) => db.prepare(classes.filter(c => isEntity(c) && describe(c).id), scripts, kept),
    get inside() { return Boolean(db.open) },
    get current() { return db.open },
  }
}
