// What stands between your objects and the tables, as Hibernate does it: a session that knows every
// object it has handed out, transactions, lazy links, and each question to the database as SQL.
// Rows are kept apart from the objects your code holds, so rollbacks are real.
import { JavaError } from '../java/parser.js'
import { Dbl, JArray, JList, JObj, Native } from '../java/values.js'
import { isEntity } from './mapping.js'
import { migrate, MigrationError, verify } from './migrations.js'
import { deleteSql, insertSql, questionFor, updateSql } from './sql.js'

/** A row's link to a row in another table. */
export class Link { constructor(cls, id) { this.cls = cls; this.id = id } }

/**
 * @param mapping from mapping.js
 * @param settings the app's settings: whether SQL is shown, how long a session lives, who makes the tables
 */
export function createStore(rt, mapping, settings) {
  const { describe } = mapping
  const tables = new Map() // class name → its rows, by id
  const said = [] // every statement that went to the database since the last request began
  const loud = settings['spring.jpa.show-sql'] === 'true'
  const inView = settings['spring.jpa.open-in-view'] !== 'false'
  let open = null // the running transaction: what every row it changed looked like before
  let session = null // the objects that somebody is working with right now

  const ask = sql => { said.push(sql); if (loud) rt.log('log', `Hibernate: ${sql}`) }
  const table = cls => { if (!tables.has(cls.name)) tables.set(cls.name, { cls, rows: new Map(), next: 1, rest: new Map() }); return tables.get(cls.name) }
  const handle = (cls, id) => `${cls.name}:${rt.key(id)}`
  const idOf = obj => (obj.standIn ? obj.standIn.id : obj.f[describe(obj.cls).id.name])
  const rowAt = (cls, id) => table(cls).rows.get(rt.key(id))
  /** Two links are equal if they point to the same row, no matter how often it was loaded. */
  const same = (a, b) => (a instanceof JObj && b instanceof JObj && isEntity(a.cls) ? a.cls === b.cls && rt.equals(idOf(a), idOf(b)) : a instanceof Link && b instanceof Link ? a.cls === b.cls && rt.equals(a.id, b.id) : rt.equals(a, b))

  // ---- The session ----
  const begin = () => ({ live: true, objects: new Map(), standIns: new Map(), fresh: [], gone: new Map() })
  function within(other, work) { const before = session; session = other; try { return work() } finally { session = before } }
  /** Work that needs a session, whether there's one already or not. */
  function inSession(work) { if (session) return work(); session = begin(); try { return work() } finally { session.live = false; session = null } }
  /** Everything handed out so far is on its own from now on. */
  function clear() { session.live = false; session = begin() }
  const seen = (cls, id) => session.standIns.get(handle(cls, id)) ?? session.objects.get(handle(cls, id)) ?? null

  const EMPTY = { int: 0, long: 0, short: 0, boolean: false, double: new Dbl(0) }
  /** Stands for an object that nobody has loaded yet. The first call of a method on it asks the database. */
  function standInFor(cls, id) {
    const { id: key, columns, lists } = describe(cls)
    const obj = new JObj(cls)
    // Its own fields are empty and stay so, also when the real object is there. Only methods are passed on.
    for (const f of [...columns, ...lists]) Object.defineProperty(obj.f, f.name, { enumerable: true, set() {}, get() {
      rt.log('hint', `${f.name} is read directly from a stand-in for ${cls.name} ${rt.str(id)}, and a stand-in’s own fields are always empty. Call get${f.name[0].toUpperCase()}${f.name.slice(1)}() instead.`)
      return EMPTY[f.type] ?? null
    } })
    const home = session
    const getter = `get${key.name[0].toUpperCase()}${key.name.slice(1)}`
    obj.standIn = {
      id, target: null,
      /** The object itself. `soft` gives null if there's no such row. */
      wake(soft = false) {
        if (this.target) return this.target
        if (!home.live) rt.raise('LazyInitializationException', `Could not initialize proxy [${cls.name}#${rt.str(id)}] - no session`, `The ${cls.name} was never loaded, and the session that could do it is over. Load what you need while it’s open, for example with JOIN FETCH.`)
        within(home, () => loadOne(cls, id))
        if (!this.target && !soft) rt.raise('EntityNotFoundException', `No row with the given identifier exists for entity [${cls.name} with id '${rt.str(id)}']`)
        return this.target
      },
      /** The id is known without asking anybody. */
      quick: (method, args) => (method.name === getter && !args.length ? id : undefined),
    }
    obj.ready = true
    session.standIns.set(handle(cls, id), obj)
    return obj
  }
  /** A list that belongs to an object. It's only loaded when somebody looks at it. */
  function bagFor(owner, field) {
    const home = session
    const list = new JList([], false, 'ArrayList')
    let items = null
    const waiting = [] // added while nobody had looked
    const load = () => {
      const id = idOf(owner)
      if (!home.live) rt.raise('LazyInitializationException', `Cannot lazily initialize collection of role '${owner.cls.name}.${field.name}' with key '${rt.str(id)}' (no session)`, 'The list was never loaded, and the session that could do it is over. Load it while it’s open, for example with JOIN FETCH.')
      within(home, () => {
        const plan = along(field.to, [`${field.to.name}.${field.by}`])
        const question = questionFor(describe, field.to)
        question.fetch(plan)
        ask(question.members(field))
        list.bag.fill(bring(field.to, childrenOf(owner.cls, id, field), plan))
      })
    }
    list.bag = {
      get asleep() { return !items }, get known() { return items ?? waiting }, first: [],
      fill(all) { items = [...all, ...waiting.splice(0).filter(w => !all.includes(w))]; this.first = [...all] },
      later(v) { waiting.push(v); return true },
    }
    Object.defineProperty(list, 'items', { get() { if (!items) load(); return items }, set(v) { items = v } })
    return list
  }
  const childrenOf = (cls, id, field) => sortedRows(field.to).filter(row => row[field.by] && row[field.by].cls === cls && rt.equals(row[field.by].id, id))
  const sortedRows = cls => { const { id } = describe(cls); return [...table(cls).rows.values()].sort((a, b) => rt.compare(a[id.name], b[id.name])) }

  /** What comes along when one object is loaded by its id: all links that aren't lazy, but none twice on the way. */
  const along = (cls, way = [], merging = false) => Object.fromEntries([...describe(cls).links, ...describe(cls).lists].filter(f => (!f.lazy || (merging && f.merges)) && !way.includes(`${cls.name}.${f.name}`)).map(f => [f.name, along(f.to, [...way, `${cls.name}.${f.name}`], merging)]))
  /**
   * Makes objects of rows, or finds those that the session has already.
   * @param plan what came along in the same question. A list may have picked only some: { bookings: { $only: Set of rows } }.
   */
  function bring(cls, rows, plan = {}) {
    const made = []
    const place = (c, row, inner) => {
      const about = describe(c)
      const h = handle(c, row[about.id.name])
      let obj = session.objects.get(h)
      if (!obj) {
        obj = rt.construct(c, [], c.line)
        for (const f of about.columns) if (f.kind === 'value') obj.f[f.name] = row[f.name]
        for (const f of about.lists) obj.f[f.name] = bagFor(obj, f)
        obj.row = row
        session.objects.set(h, obj)
        const stand = session.standIns.get(h)
        if (stand) stand.standIn.target = obj
        made.push(obj)
      }
      for (const [name, more] of Object.entries(inner)) {
        const f = about.byName.get(name)
        if (!f) continue
        if (f.kind === 'link') { if (row[name]) place(f.to, rowAt(f.to, row[name].id), more); continue }
        const children = childrenOf(c, row[about.id.name], f).filter(r => !more.$only || more.$only.has(r)).map(r => { place(f.to, r, more); return seen(f.to, r[describe(f.to).id.name]) })
        if (obj.f[name].bag?.asleep) obj.f[name].bag.fill(children)
      }
      return obj
    }
    // One row after the other: whom a row points to gets a stand-in, also if it comes further down itself.
    const roots = rows.map(row => {
      const from = made.length
      const root = place(cls, row, plan)
      for (const obj of made.slice(from)) for (const f of describe(obj.cls).links) { const link = obj.row[f.name]; obj.f[f.name] = link ? target(link, f.lazy) : null }
      return root
    })
    for (const obj of made) for (const f of describe(obj.cls).lists) if (!f.lazy) void obj.f[f.name].items.length
    return roots.map(obj => seen(cls, idOf(obj)))
  }
  function target({ cls, id }, lazy) {
    const there = seen(cls, id)
    if (there?.standIn && !lazy) there.standIn.wake(true)
    return there ?? (lazy ? standInFor(cls, id) : loadOne(cls, id))
  }
  function loadOne(cls, id, merging) {
    const plan = along(cls, [], merging)
    const question = questionFor(describe, cls)
    question.fetch(plan)
    ask(question.select({ where: `${question.at([])}=?` }))
    const row = rowAt(cls, id)
    return row ? bring(cls, [row], plan)[0] : null
  }
  /**
   * Finds one object by its id. Whoever is in the session already isn't asked for again.
   * To save an object from outside, everything that's saved along with it is needed too, so it comes in the same question.
   */
  function find(cls, id, merging = false) {
    const h = handle(cls, id)
    if (session.gone.has(h)) return null
    const stand = session.standIns.get(h)
    if (stand) return stand.standIn.wake(true) && stand
    return session.objects.get(h) ?? loadOne(cls, id, merging)
  }
  const refer = (cls, id) => seen(cls, id) ?? standInFor(cls, id)

  /** A row as an object to look at, without loading anything. Conditions and orders are worked out on these. */
  const glimpses = new WeakMap()
  function glimpse(cls, row) {
    if (glimpses.has(row)) return glimpses.get(row)
    const g = Object.assign(new JObj(cls), { row, ready: true })
    for (const f of describe(cls).columns) {
      if (f.kind === 'value') g.f[f.name] = row[f.name]
      else Object.defineProperty(g.f, f.name, { enumerable: true, get: () => { const link = row[f.name]; const there = link && rowAt(link.cls, link.id); return there ? glimpse(link.cls, there) : null } })
    }
    for (const f of describe(cls).lists) Object.defineProperty(g.f, f.name, { enumerable: true, get: () => new JList(childrenOf(cls, idOf(g), f).map(r => glimpse(f.to, r))) })
    glimpses.set(row, g)
    return g
  }
  const glimpsesOf = cls => sortedRows(cls).map(row => glimpse(cls, row))

  // ---- The rules of the tables ----
  let schema = new Map() // table name → what verify() in migrations.js needs to know
  let scripts = null // the migrations that ran, if this app has any
  /** A value the way the database keeps it. */
  function plain(v, f) {
    if (v === null || v === undefined) return null
    if (v instanceof Link) return plain(v.id, describe(v.cls).id)
    if (v instanceof Dbl) return v.v
    if (v instanceof JObj) return f?.asText ? v.name : v.ordinal
    if (v instanceof JArray) return v.items.map(b => (b & 255).toString(16).padStart(2, '0')).join('')
    return v instanceof Native ? rt.str(v) : v
  }
  function fromPlain(v, f) {
    if (v === null || v === undefined) return null
    if (f.kind === 'link') return new Link(f.to, fromPlain(v, describe(f.to).id))
    if (f.values) { rt.ready(f.values); return f.asText ? f.values.statics[v] : f.values.constants.map(c => f.values.statics[c.name])[v] }
    if (/^double$/i.test(f.type)) return new Dbl(v)
    if (rt.time[f.type]) return rt.time[f.type](String(v).replace(' ', f.type === 'LocalDate' ? ' ' : 'T'))
    return v
  }
  const raws = new WeakMap()
  /** A row by the names of its columns. What the entity doesn't know keeps the value it had, or gets the one the table gives. */
  function raw(cls, row) {
    if (raws.has(row)) return raws.get(row)
    const about = describe(cls)
    const kept = table(cls).rest.get(rt.key(row[about.id.name])) ?? {}
    const out = { ...Object.fromEntries((schema.get(about.table)?.columns ?? []).filter(c => !(c.name in kept)).map(c => [c.name, c.start ? c.start({}) : null])), ...kept, ...Object.fromEntries(about.columns.map(f => [f.column, plain(row[f.name], f)])) }
    raws.set(row, out)
    return out
  }
  /** The table Hibernate makes for an entity if nobody else does. */
  function tableFor(cls) {
    const about = describe(cls)
    return {
      name: about.table, key: [about.id.column], columns: about.columns.map(f => ({ name: f.column, type: [f.sql ?? 'bigint'], size: f.size ?? null, needed: f.needed || f === about.id })),
      unique: about.columns.filter(f => f.unique).map(f => [f.column]), links: about.links.map(f => ({ cols: [f.column], to: describe(f.to).table, theirs: [describe(f.to).id.column] })), checks: [],
    }
  }
  const byTable = new Map() // table name → class
  const rawRows = name => (byTable.has(name) ? [...table(byTable.get(name)).rows.values()].map(r => raw(byTable.get(name), r)) : schema.get(name)?.rows ?? [])
  const refused = (e, sql) => rt.raise('DataIntegrityViolationException', `could not execute statement [${e.message}; SQL statement:\n${sql} [${e.code}]] [${sql}]; SQL [${sql}]${e.state === '22001' ? '' : `; constraint [${e.constraint ?? 'null'}]`}`, e.hint)
  function checkRow(cls, row, sql) {
    const about = describe(cls)
    const rules = schema.get(about.table)
    if (!rules) return
    const mine = raw(cls, row)
    try {
      for (const c of rules.columns) if (c.size && typeof mine[c.name] === 'string' && mine[c.name].length > c.size) throw new MigrationError(`Value too long for column "${c.name.toUpperCase()} ${c.type[0].toUpperCase().replace(/\(.*/, '').replace('VARCHAR', 'CHARACTER VARYING')}(${c.size})": "'${mine[c.name].slice(0, 100)}${mine[c.name].length > 100 ? '...' : ''}' (${mine[c.name].length})"`, { state: '22001' })
      const own = rt.key(row[about.id.name])
      verify({ ...rules, unique: rules.unique.filter(u => String(u) !== String(rules.key)) }, mine, {
        rows: () => [...table(cls).rows].filter(([k]) => k !== own).map(([, r]) => raw(cls, r)),
        has: (to, theirs, values) => { const c = byTable.get(to); return c && theirs.length === 1 && theirs[0] === describe(c).id.column ? table(c).rows.has(rt.key(fromPlain(values[0], describe(c).id))) : rawRows(to).some(r => theirs.every((t, i) => r[t] === values[i])) },
      })
    } catch (e) { if (!(e instanceof MigrationError)) throw e; refused(e, sql) }
  }

  // ---- Writing ----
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
    for (const f of describe(obj.cls).columns) {
      const v = obj.f[f.name] ?? null
      if (f.kind !== 'link' || v === null) { row[f.name] = v; continue }
      if (idOf(v) === null) rt.raise('InvalidDataAccessApiUsageException', `Persistent instance of '${obj.cls.name}' references an unsaved transient instance of '${v.cls.name}' (save the transient instance before flushing)`, `Save the ${v.cls.name} first, or load it with findById.`)
      row[f.name] = new Link(v.cls, idOf(v))
    }
    return row
  }
  const differs = obj => { const row = rowOf(obj); return Object.keys(row).some(k => !same(row[k], obj.row[k])) }
  const outdated = obj => rt.raise('ObjectOptimisticLockingFailureException', `Row was updated or deleted by another transaction (or unsaved-value mapping was incorrect): [${obj.cls.name}#${rt.str(idOf(obj))}]`)

  function insertRow(obj) {
    const about = describe(obj.cls)
    if (about.version && obj.f[about.version.name] === null) obj.f[about.version.name] = 0
    const sql = insertSql(about, { id: about.generated === 'number' ? 'default' : '?' })
    const row = rowOf(obj)
    ask(sql)
    if (rowAt(obj.cls, idOf(obj))) refused(new MigrationError(`Unique index or primary key violation: "PUBLIC.${about.table.toUpperCase()}(${about.id.column.toUpperCase()}) VALUES (${rt.str(idOf(obj))})"`, { state: '23505' }), sql)
    table(obj.cls).rest.delete(rt.key(idOf(obj)))
    checkRow(obj.cls, row, sql)
    write(obj.cls, idOf(obj), row)
    obj.row = row
  }
  function updateRow(obj, change = {}) {
    const about = describe(obj.cls)
    const row = { ...rowOf(obj), ...change }
    const now = rowAt(obj.cls, idOf(obj))
    const { version } = about
    const sql = updateSql(about)
    ask(sql)
    if (!now || (version && now[version.name] !== obj.row[version.name])) outdated(obj)
    if (version) row[version.name] = obj.f[version.name] = obj.row[version.name] + 1
    checkRow(obj.cls, row, sql)
    write(obj.cls, idOf(obj), row)
    obj.row = row
  }
  function deleteRow(cls, id, sql) {
    const { table: name } = describe(cls)
    const row = rowAt(cls, id)
    const mine = raw(cls, row)
    for (const other of schema.values()) for (const link of other.links.filter(l => l.to === name)) {
      const child = byTable.get(other.name)
      const pointing = rawRows(other.name).filter(r => r !== mine && link.cols.every((c, i) => r[c] !== null && r[c] === mine[link.theirs[i]]))
      if (!pointing.length) continue
      const said = `Referential integrity constraint violation: "PUBLIC.${other.name.toUpperCase()} FOREIGN KEY(${link.cols.join(', ').toUpperCase()}) REFERENCES PUBLIC.${name.toUpperCase()}(${link.theirs.join(', ').toUpperCase()}) (${link.theirs.map(c => (typeof mine[c] === 'string' ? `'${mine[c]}'` : mine[c])).join(', ')})"`
      if (!link.then || !child) refused(new MigrationError(said, { state: '23503', hint: `A row in ${other.name} still points to this one.` }), sql)
      const about = describe(child)
      for (const [, r] of [...table(child).rows].filter(([, r]) => pointing.includes(raw(child, r)))) {
        if (link.then === 'delete') deleteRow(child, r[about.id.name], sql)
        else write(child, r[about.id.name], { ...r, ...Object.fromEntries(about.links.filter(f => link.cols.includes(f.column)).map(f => [f.name, null])) })
      }
    }
    write(cls, id, null)
  }

  /** From now on the session looks after this object. With an id from the database, its row is written at once. */
  function persist(obj) {
    const { cls } = obj
    const about = describe(cls)
    for (const f of about.links) { const v = obj.f[f.name]; if (f.saves && v && !v.standIn && !session.objects.has(handle(v.cls, idOf(v)))) persist(v) }
    if (about.generated) {
      if (idOf(obj) !== null && idOf(obj) !== 0) rt.raise('InvalidDataAccessApiUsageException', `Detached entity passed to persist: ${cls.name}`, `The database chooses ${about.id.name}, so leave it empty on a new ${cls.name}.`)
      const before = idOf(obj)
      // Hibernate fetches the numbers of a sequence fifty at a time, after a first one alone.
      if (about.generated === 'sequence' && (table(cls).next === 1 || (table(cls).next - 2) % 50 === 0)) ask(`select next value for ${about.table}_seq`)
      obj.f[about.id.name] = about.generated === 'uuid' ? newId(about.id) : table(cls).next++
      // Only the insert itself tells the number, so it can't wait. Whatever came before it goes first.
      if (about.generated === 'number') session.fresh.splice(0).forEach(insertRow)
      if (about.generated === 'number') try { insertRow(obj) } catch (e) { obj.f[about.id.name] = before; throw e }
    }
    if (!obj.row) session.fresh.push(obj)
    session.objects.set(handle(cls, idOf(obj)), obj)
    for (const f of about.lists) if (f.saves) listItems(obj, f).filter(isNew).forEach(persist)
    return obj
  }
  const newId = ({ type }) => { const id = (rt.extraStatics.UUID ?? rt.library.statics.UUID).randomUUID(); return type === 'String' ? rt.str(id) : id }
  const listItems = (obj, f) => { const list = obj.f[f.name]; return list instanceof JList ? (list.bag ? list.bag.known : list.items) : [] }
  const isNew = obj => !obj.standIn && !session.objects.has(handle(obj.cls, idOf(obj))) && (!describe(obj.cls).generated || idOf(obj) === null || idOf(obj) === 0)
  /** Whoever hangs on a saved object is saved with it, and may leave with it. */
  function passOn() {
    for (const obj of [...session.objects.values()]) for (const f of describe(obj.cls).lists) {
      const now = listItems(obj, f)
      if (f.saves) now.filter(isNew).forEach(persist)
      const list = obj.f[f.name]
      const first = list?.bag ? list.bag.first : obj.lists?.[f.name] ?? []
      if (f.orphans && !list?.bag?.asleep) first.filter(o => !now.includes(o)).forEach(remove)
      if (list?.bag) { if (!list.bag.asleep) list.bag.first = [...now] } else obj.lists = { ...obj.lists, [f.name]: [...now] }
    }
  }
  /** Writes everything that changed. With `only`, it does so just when one of these tables is concerned. */
  function flush(only = null) {
    passOn()
    const changed = [...session.objects.values()].filter(obj => obj.row && differs(obj))
    const loose = [...session.gone.values()].filter(obj => obj.loose)
    if (only && ![...session.fresh, ...changed, ...session.gone.values()].some(obj => only.has(obj.cls.name))) return
    session.fresh.splice(0).forEach(insertRow)
    changed.forEach(obj => updateRow(obj))
    loose.forEach(obj => { updateRow(obj, obj.loose); obj.loose = null })
    for (const obj of [...session.gone.values()]) {
      const sql = deleteSql(describe(obj.cls))
      ask(sql)
      const now = rowAt(obj.cls, idOf(obj))
      const { version } = describe(obj.cls)
      if (!now || (version && now[version.name] !== obj.row[version.name])) outdated(obj)
      deleteRow(obj.cls, idOf(obj), sql)
      obj.row = null
    }
    session.gone.clear()
  }
  /** Before a question, the changes that could matter for it are written. */
  const before = (...all) => { if (open && !open.readOnly) flush(new Set(all.map(c => c.name))) }

  /** save(): a new object is taken in, of any other the session gets a copy. */
  function save(cls, obj) {
    if (obj === null) rt.raise('InvalidDataAccessApiUsageException', 'Entity must not be null')
    if (obj.standIn) return obj
    const about = describe(cls)
    const current = idOf(obj)
    const { version } = about
    const none = current === null || (current === 0 && /^(int|long)$/.test(about.id.type))
    const counted = version && /^[A-Z]/.test(version.type)
    if (none && !about.generated) rt.raise('JpaSystemException', `Identifier of entity '${cls.name}' must be manually assigned before calling 'persist()'`, `Set the ${about.id.name} before saving, or add @GeneratedValue so the database picks one.`)
    if (counted ? obj.f[version.name] === null : none) return persist(obj)
    if (session.objects.get(handle(cls, current)) === obj) return obj
    return merge(cls, obj)
  }
  function merge(cls, obj) {
    const about = describe(cls)
    const current = idOf(obj)
    const { version } = about
    const unborn = Boolean(about.generated) && (current === null || current === 0)
    const found = unborn ? null : find(cls, current, true)
    let mine = found?.standIn ? found.standIn.wake() : found
    if (!mine && about.generated && !unborn) rt.raise('ObjectOptimisticLockingFailureException', `Row was updated or deleted by another transaction (or unsaved-value mapping was incorrect): [${cls.name}#${rt.str(current)}]`, `The database chooses ${about.id.name}, so leave it empty on a new ${cls.name}.`)
    if (mine && version && obj.f[version.name] !== mine.f[version.name]) rt.raise('ObjectOptimisticLockingFailureException', `Row was updated or deleted by another transaction (or unsaved-value mapping was incorrect): [${cls.name}#${rt.str(current)}]`)
    const fresh = !mine
    if (fresh) { mine = rt.construct(cls, [], cls.line); mine.f[about.id.name] = current }
    for (const f of about.columns.slice(1)) {
      const v = obj.f[f.name]
      mine.f[f.name] = f.kind === 'link' && v ? (f.merges ? merge(v.cls, v) : idOf(v) === null ? v : target(new Link(v.cls, idOf(v)), f.lazy) ?? refer(v.cls, idOf(v))) : v
    }
    if (unborn) persist(mine)
    else if (fresh) { session.fresh.push(mine); session.objects.set(handle(cls, current), mine) }
    for (const f of about.lists) if (f.merges && obj.f[f.name] instanceof JList && !obj.f[f.name].bag?.asleep && obj.f[f.name] !== mine.f[f.name]) mine.f[f.name].items = obj.f[f.name].items.map(v => merge(v.cls, v))
    return seen(cls, idOf(mine))
  }
  /** The row goes when the changes are written. */
  function remove(given) {
    const obj = given.standIn ? given.standIn.wake() : given
    const { cls } = obj
    const about = describe(cls)
    const h = handle(cls, idOf(obj))
    for (const f of about.lists) if (f.removes || f.orphans) [...obj.f[f.name].items].forEach(remove)
    if (session.fresh.includes(obj)) session.fresh = session.fresh.filter(o => o !== obj)
    else if (obj.row) {
      session.gone.set(h, obj)
      // Whoever points to a row that goes first lets go of it.
      const lets = about.links.filter(f => !f.needed && obj.row[f.name] && session.gone.has(handle(obj.row[f.name].cls, obj.row[f.name].id)))
      if (lets.length) obj.loose = Object.fromEntries(lets.map(f => [f.name, null]))
    }
    session.objects.delete(h)
    session.standIns.delete(h)
  }
  /** delete(): works for objects from outside the session too. */
  function drop(cls, obj) {
    const id = idOf(obj)
    if (id === null) return
    const mine = obj.standIn || session.objects.get(handle(cls, id)) === obj ? obj : find(cls, id)
    if (mine) remove(mine)
  }

  // ---- Transactions ----
  /** Unchecked exceptions undo the work, checked ones don’t. */
  const undoes = e => !e.obj || rt.isA(e.obj.cls, 'RuntimeException') || rt.isA(e.obj.cls, 'Error')
  function transaction(work, { readOnly = false, fresh = false } = {}) {
    // Whoever joins and fails spoils it for everybody, also if the one who called catches the error.
    if (open && !fresh) try { return work() } catch (e) { if (undoes(e)) open.spoilt = true; throw e }
    const [outerOpen, outer] = [open, session]
    const own = Boolean(open) || !session // a new transaction doesn’t see what the waiting one is working on
    if (own) session = begin()
    open = { before: new Map(), readOnly }
    const undo = () => { for (const [rows, k, row] of open.before.values()) if (row) rows.set(k, row); else rows.delete(k); clear() }
    try {
      const value = work()
      if (open.spoilt) rt.raise('UnexpectedRollbackException', 'Transaction silently rolled back because it has been marked as rollback-only', 'Something in here failed before, for example a save. After that, nothing in the same transaction counts any more, even if you catch the error.')
      if (!readOnly) flush()
      return value
    } catch (e) {
      if (undoes(e)) undo(); else if (!readOnly) flush()
      throw e
    } finally { open = outerOpen; if (own) { session.live = false; session = outer } }
  }

  // ---- The start, and what stays when the program ends ----
  /** The tables are there before the first question: made from the entities, or by the scripts. */
  function prepare(classes, files, kept) {
    classes.forEach(cls => byTable.set(describe(cls).table, cls))
    const on = settings['spring.flyway.enabled'] !== 'false' && files.length > 0
    if (on || kept?.scripts) {
      const { tables: made, applied, ignored } = runScripts(on ? files : [], kept?.scripts ? kept : null)
      ignored.forEach(name => rt.log('hint', `Flyway doesn’t run ${name}. A script is called V1__what_it_does.sql, with two underscores.`))
      schema = made
      scripts = applied
      for (const cls of classes) if (made.has(describe(cls).table)) takeRows(cls, made.get(describe(cls).table))
      const mode = settings['spring.jpa.hibernate.ddl-auto'] ?? 'none'
      if (mode === 'validate') classes.forEach(validate)
      else classes.forEach(cls => { try { validate(cls) } catch (e) { rt.log('hint', `${e.message}. Set spring.jpa.hibernate.ddl-auto=validate, and the app won’t even start like this.`) } })
      return
    }
    classes.forEach(cls => schema.set(describe(cls).table, tableFor(cls)))
    if (kept) restore(kept)
  }
  function runScripts(files, kept) {
    try { return migrate(files, kept) } catch (e) {
      if (!(e instanceof MigrationError)) throw e
      const file = files.find(f => f.name.endsWith(e.file))
      throw new JavaError(e.line ? `Migration ${e.file} failed: ${e.message}` : e.message, file ? (file.from ?? 1) + (e.line ?? 1) - 1 : null, e.hint)
    }
  }
  function takeRows(cls, made) {
    const about = describe(cls)
    const t = table(cls)
    t.next = made.next
    for (const row of made.rows) {
      const k = rt.key(fromPlain(row[about.id.column], about.id))
      t.rows.set(k, Object.fromEntries(about.columns.map(f => [f.name, fromPlain(row[f.column] ?? null, f)])))
      t.rest.set(k, row)
    }
  }
  /** ddl-auto=validate: every entity must find its table, with a fitting column for each field. */
  function validate(cls) {
    const about = describe(cls)
    const made = schema.get(about.table)
    const wrong = (message, line, hint) => { throw new JavaError(`Schema validation: ${message}`, line, hint) }
    if (!made) wrong(`missing table [${about.table}]`, cls.line, `No script makes a table called ${about.table}. ${[...schema.keys()].length ? `There is: ${[...schema.keys()].join(', ')}.` : ''}`.trim())
    for (const f of about.columns) {
      const c = made.columns.find(x => x.name === f.column)
      if (!c) wrong(`missing column [${f.column}] in table [${about.table}]`, f.decl.line, `The table has: ${made.columns.map(x => x.name).join(', ')}.`)
      const wants = f.kind === 'link' ? describe(f.to).id : f
      if (c.type[1] !== wants.jdbc && !wants.also?.test(c.type[1])) wrong(`wrong column type encountered in column [${f.column}] in table [${about.table}]; found [${c.type[0]} (Types#${c.type[1]})], but expecting [${wants.sql} (Types#${wants.jdbc})]`, f.decl.line, `The field is a ${wants.type}, so the column should be ${wants.sql.replace('float(53)', 'double precision')}.`)
    }
  }
  /** Everything in the tables, without the classes of this program. */
  function dump() {
    const all = [...tables].map(([name, t]) => ({ name, next: t.next, rows: [...t.rows].map(([k, row]) => [k, Object.fromEntries(Object.entries(row).map(([f, v]) => [f, pack(v)]))]) }))
    if (!scripts) return all
    for (const [name, made] of schema) if (byTable.has(name)) { made.rows = rawRows(name).map(r => ({ ...r })); made.next = table(byTable.get(name)).next }
    return { scripts, tables: schema }
  }
  const pack = v => (v instanceof Link ? { link: v.cls.name, id: v.id } : v instanceof JObj && v.cls.kind === 'enum' ? { enum: v.cls.name, name: v.name } : v)
  function restore(kept) {
    const back = v => {
      if (v === null || Object.getPrototypeOf(v) !== Object.prototype) return v
      const cls = rt.classes.get(v.link ?? v.enum)
      if (v.link) return new Link(cls, v.id)
      rt.ready(cls)
      return cls.statics[v.name]
    }
    for (const { name, next, rows } of kept) tables.set(name, { cls: rt.classes.get(name), next, rest: new Map(), rows: new Map(rows.map(([k, row]) => [k, Object.fromEntries(Object.entries(row).map(([f, v]) => [f, back(v)]))])) })
  }

  return {
    ask, before, bring, clear, drop, dump, find, flush, glimpsesOf, idOf, inSession, prepare, refer, remove, same, save, said, transaction, deleteRow, updateRow, checkRow, write, table, plainLink: obj => (obj instanceof JObj && isEntity(obj.cls) ? new Link(obj.cls, idOf(obj)) : obj),
    get open() { return open },
    /**
     * Each request has its own objects and its own transaction, also if another one comes in between.
     * Work without a request, such as a timer's, has no session of its own: `view` is false.
     */
    inRequest(work, { view = true } = {}) {
      const outer = [open, session]
      open = null
      session = view && inView ? begin() : null
      try { return work() } finally { if (session) session.live = false; [open, session] = outer }
    },
  }
}
