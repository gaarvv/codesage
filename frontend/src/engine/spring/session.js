// What stands between your objects and the tables, as Hibernate does it: a session that knows every
// object it has handed out, transactions, lazy links, and each question to the database as SQL.
// Rows are kept apart from the objects your code holds, so rollbacks are real.
import { JavaError } from '../java/parser.js'
import { Dbl, JArray, JList, JObj, Native } from '../java/values.js'
import { isEntity } from './mapping.js'
import { migrate, MigrationError, verify } from './migrations.js'
import { createPool } from './pool.js'
import { deleteSql, insertSql, questionFor, updateSql } from './sql.js'
import { undoesByItself } from './transactions.js'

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

  let turns = null // follows two requests at the same moment, see crowd.js
  const pool = createPool(rt, settings)

  /** What an entity expects, but no script has made. The app starts anyway, and falls over with the first question about it. */
  const missing = [] // { table, column }, or without a column, if there's no such table
  function without(sql) {
    const lost = missing.find(m => new RegExp(`\\b${m.table}\\b`).test(sql) && (!m.column || new RegExp(`[.(,]${m.column}\\b`).test(sql)))
    if (!lost) return
    const [name, code, hint] = lost.column
      ? [`Column "${(new RegExp(`\\b\\w+\\.${lost.column}\\b`).exec(sql)?.[0] ?? lost.column).toUpperCase()}"`, '42122-252', `The table ${lost.table} has: ${schema.get(lost.table).columns.map(c => c.name).join(', ')}.`]
      : [`Table "${lost.table.toUpperCase()}"`, '42102-252', `No script makes a table called ${lost.table}.`]
    rt.raise('InvalidDataAccessResourceUsageException', `Could not prepare statement [${name} not found; SQL statement:\n${sql} [${code}]] [${sql}]; SQL [${sql}]`, hint)
  }
  const ask = sql => { connect(); turns?.step(); said.push(sql); if (loud) rt.log('log', `Hibernate: ${sql}`); if (missing.length) without(sql) }
  const table = cls => { if (!tables.has(cls.name)) tables.set(cls.name, { cls, rows: new Map(), next: 1, rest: new Map() }); return tables.get(cls.name) }
  const handle = (cls, id) => `${cls.name}:${rt.key(id)}`
  /** Classes that share one table, such as an old and a new version of the same thing. Each sees the columns that it knows. */
  const twins = new Map() // class → the others
  const place = (cls, id) => `${describe(cls).table}:${rt.key(id)}`
  const idOf = obj => (obj.standIn ? obj.standIn.id : obj.f[describe(obj.cls).id.name])
  const rowAt = (cls, id) => table(cls).rows.get(rt.key(id))
  /** Two links are equal if they point to the same row, no matter how often it was loaded. */
  const same = (a, b) => (a instanceof JObj && b instanceof JObj && isEntity(a.cls) ? a.cls === b.cls && rt.equals(idOf(a), idOf(b)) : a instanceof Link && b instanceof Link ? a.cls === b.cls && rt.equals(a.id, b.id) : rt.equals(a, b))

  // ---- The session ----
  const begin = () => ({ live: true, objects: new Map(), standIns: new Map(), fresh: [], gone: new Map(), connected: false })
  /** The first question takes a connection, and the session keeps it to its end. With open-in-view, that's when the answer has been sent. */
  function connect(begins = false) { if (!session || session.connected) return; pool.take(begins); session.connected = true }
  function end(s) { s.live = false; if (s.connected) { s.connected = false; pool.give() } }
  function within(other, work) { const before = session; session = other; try { return work() } finally { session = before } }
  /** Work that needs a session, whether there's one already or not. */
  function inSession(work) { if (session) return work(); session = begin(); try { return work() } finally { end(session); session = null } }
  /** Everything handed out so far is on its own from now on. */
  function clear() { const { connected } = session; session.live = false; session = Object.assign(begin(), { connected }) }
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
  const known = (cls, row) => Object.fromEntries(describe(cls).columns.map(f => [f.column, plain(row[f.name], f)]))
  /** A row by the names of its columns. What the entity doesn't know keeps the value it had, or gets the one the table gives. */
  function raw(cls, row) {
    if (raws.has(row)) return raws.get(row)
    const about = describe(cls)
    const now = twins.has(cls) && rowAt(cls, row[about.id.name])
    const kept = (now && now !== row ? raw(cls, now) : table(cls).rest.get(rt.key(row[about.id.name]))) ?? {}
    const out = { ...Object.fromEntries((schema.get(about.table)?.columns ?? []).filter(c => !(c.name in kept)).map(c => [c.name, c.start ? c.start({}) : null])), ...kept, ...known(cls, row) }
    raws.set(row, out)
    return out
  }
  const fromRaw = (cls, mine) => { const row = Object.fromEntries(describe(cls).columns.map(f => [f.name, fromPlain(mine[f.column] ?? null, f)])); raws.set(row, mine); return row }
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
  const refused = (e, sql) => rt.raise('DataIntegrityViolationException', `could not execute statement [${e.message}; SQL statement:\n${sql} [${e.code}]] [${sql}]; SQL [${sql}]${e.state === '22001' ? '' : `; constraint [${e.constraint ?? /^NULL not allowed for column "(.*)"/.exec(e.message)?.[1] ?? 'null'}]`}`, e.hint)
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
      // Somebody else has written the same, and isn't done yet. Whether that's a problem is only clear when they are.
      const unseen = hidden.filter(h => h.cls === cls && h.row).map(h => ({ ...h, raw: raw(cls, h.row) }))
      const rival = unseen.find(h => rules.unique.some(u => String(u) !== String(rules.key) && u.every(c => mine[c] !== null && h.raw[c] === mine[c])))
      if (rival) { blocked(rival.tx, place(cls, rival.row[about.id.name]), cls, sql); checkRow(cls, row, sql) }
    } catch (e) { if (!(e instanceof MigrationError)) throw e; refused(e, sql) }
  }

  // ---- Who may change a row ----
  const claims = new Map() // a row → the transaction that has changed it, or locked it
  const hidden = [] // what others have written, and may still take back: { tx, cls, row }
  /** Nobody else may change a row before the transaction that did is over. Reading it is fine: you see it as it was. */
  function claim(cls, id, sql) {
    const at = place(cls, id)
    const by = claims.get(at)
    if (by && by !== open) blocked(by, at, cls, sql)
    if (open) { claims.set(at, open); turns?.took(at) }
  }
  function blocked(by, at, cls, sql) {
    if (turns && by.who !== turns.who) turns.wait(at)
    // Somebody in the background has it, and may be done in time.
    for (let i = 0; i < 100 && rt.othersGoOn?.(); i++) { rt.pass(20); if (claims.get(at) !== by && !hidden.some(h => h.tx === by)) return }
    if (!rt.othersGoOn?.()) rt.pass(2000)
    const { table: name } = describe(cls)
    const what = `could not execute statement [Timeout trying to lock table "${name.toUpperCase()}"; SQL statement:\n${sql} [50200-252]] [${sql}]`
    rt.raise('CannotAcquireLockException', `${what}; SQL [${sql}]`, `This row in ${name} belongs to another transaction that isn’t over, and that one waits for you.`)
  }
  /** While somebody else looks, the tables are as they were before these transactions began. Gives back how to undo that. */
  function hide(tx) {
    const back = []
    for (let t = tx; t; t = t.outer) {
      if (t.hidden) break
      t.hidden = true
      for (const [rows, k, row, cls] of t.before.values()) {
        back.push([rows, k, rows.get(k)])
        hidden.push({ tx: t, cls, row: rows.get(k) })
        if (row) rows.set(k, row); else rows.delete(k)
      }
      back.push(t)
    }
    return () => {
      for (const b of back) if (Array.isArray(b)) { const [rows, k, row] = b; if (row) rows.set(k, row); else rows.delete(k) } else { b.hidden = false; for (let i = hidden.length; i--;) if (hidden[i].tx === b) hidden.splice(i, 1) }
    }
  }

  // ---- Writing ----
  /** Changes a row, and remembers how it was in case the transaction fails. */
  function write(cls, id, row) {
    const at = handle(cls, id)
    const { rows } = table(cls)
    const k = rt.key(id)
    claim(cls, id, 'update')
    // Whoever shares the table sees it as well, in the shape they know.
    const all = [[at, rows, row, cls], ...(twins.get(cls) ?? []).map(c => [handle(c, id), table(c).rows, row && fromRaw(c, raw(cls, row)), c])]
    for (const [name, its, now, c] of all) {
      if (open && !open.before.has(name)) open.before.set(name, [its, k, its.get(k), c])
      if (now) its.set(k, now); else its.delete(k)
    }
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
    claim(obj.cls, idOf(obj), sql)
    if (rowAt(obj.cls, idOf(obj))) refused(new MigrationError(`Unique index or primary key violation: "PUBLIC.${about.table.toUpperCase()}(${about.id.column.toUpperCase()}) VALUES (${rt.str(idOf(obj))})"`, { state: '23505' }), sql)
    table(obj.cls).rest.delete(rt.key(idOf(obj)))
    checkRow(obj.cls, row, sql)
    write(obj.cls, idOf(obj), row)
    obj.row = row
  }
  function updateRow(obj, change = {}) {
    const about = describe(obj.cls)
    const row = { ...rowOf(obj), ...change }
    const { version } = about
    const sql = updateSql(about)
    ask(sql)
    claim(obj.cls, idOf(obj), sql)
    const now = rowAt(obj.cls, idOf(obj))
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
      claim(obj.cls, idOf(obj), sql)
      const now = rowAt(obj.cls, idOf(obj))
      const { version } = describe(obj.cls)
      if (!now || (version && now[version.name] !== obj.row[version.name])) outdated(obj)
      deleteRow(obj.cls, idOf(obj), sql)
      obj.row = null
    }
    session.gone.clear()
  }
  /** Before a question, the changes that could matter for it are written. */
  const before = (...all) => { if (open && !open.readOnly && !open.isOver) flush(new Set(all.flatMap(c => [c, ...(twins.get(c) ?? [])]).map(c => c.name))) }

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
  /** From now on, the session doesn't know this object any more. */
  function detach(obj) {
    const h = handle(obj.cls, idOf(obj))
    session.objects.delete(h)
    session.standIns.delete(h)
    session.fresh = session.fresh.filter(o => o !== obj)
  }
  /** delete(): works for objects from outside the session too. */
  function drop(cls, obj) {
    const id = idOf(obj)
    if (id === null) return
    const mine = obj.standIn || session.objects.get(handle(cls, id)) === obj ? obj : find(cls, id)
    if (mine) remove(mine)
  }

  // ---- Transactions ----
  /** @param undoes says which exceptions undo the work. The rules are in transactions.js. */
  function transaction(work, { readOnly = false, fresh = false, undoes = undoesByItself(rt) } = {}) {
    // Whoever joins and fails spoils it for everybody, also if the one who called catches the error.
    if (open && !fresh) try { return work() } catch (e) { if (undoes(e)) open.spoilt = true; throw e }
    const tx = start(readOnly, undoes)
    try { connect(true); return tx.end(work()) } catch (e) { tx.fail(e); throw e } finally { tx.over() }
  }
  /** The same for work that may stop in the middle, see java/steps.js. */
  function* transactionInSteps(work, { readOnly = false, fresh = false, undoes = undoesByItself(rt) } = {}) {
    if (open && !fresh) try { return yield* work() } catch (e) { if (undoes(e)) open.spoilt = true; throw e }
    const tx = start(readOnly, undoes)
    try { connect(true); return tx.end(yield* work()) } catch (e) { tx.fail(e); throw e } finally { tx.over() }
  }
  function start(readOnly, undoes) {
    const [outerOpen, outer] = [open, session]
    const own = Boolean(open) || !session // a new transaction doesn’t see what the waiting one is working on
    const show = open ? hide(open) : null
    if (own) session = begin()
    const mine = open = { before: new Map(), readOnly, outer: outerOpen, who: turns?.who, later: [] }
    const takeBack = () => { for (const [rows, k, row] of mine.before.values()) if (row) rows.set(k, row); else rows.delete(k) }
    const undo = () => { takeBack(); clear(); mine.undone = true }
    /** Those who wanted to be called at the end of it, each at its moment. What goes wrong in them comes too late to change anything. */
    function callBack() {
      mine.isOver = true
      mine.before = new Map()
      for (const l of inTheirOrder(mine.later)) {
        const wants = l.phase === 'AFTER_COMPLETION' || (l.phase === 'AFTER_COMMIT' && !mine.undone) || (l.phase === 'AFTER_ROLLBACK' && mine.undone)
        if (!wants) continue
        session.fresh = []
        try { l.run() } catch (e) { if (!e.obj) throw e; rt.log('error', `TransactionSynchronization.afterCompletion threw exception\n${rt.str(e.obj)}`, { line: e.line }) }
        if (session.fresh.length || [...session.objects.values()].some(o => o.row && differs(o))) rt.log('hint', `What ${l.name} saves is lost: it runs after the transaction has ended, and there is no other. Let it call a method with @Transactional(propagation = Propagation.REQUIRES_NEW), or put @Async above it.`)
      }
      session.fresh = []
      takeBack()
    }
    return {
      end(value) {
        if (mine.given) { undo(); return value }
        if (mine.spoilt) rt.raise('UnexpectedRollbackException', 'Transaction silently rolled back because it has been marked as rollback-only', 'Something in here failed before, for example a save. After that, nothing in the same transaction counts any more, even if you catch the error.')
        for (const l of inTheirOrder(mine.later)) if (l.phase === 'BEFORE_COMMIT') l.run()
        if (!readOnly) flush()
        if (mine.before.size) turns?.step('the end of the transaction')
        return value
      },
      fail(e) { if (undoes(e)) undo(); else if (!readOnly) flush() },
      over() {
        for (const [at, by] of claims) if (by === mine) claims.delete(at)
        try { if (mine.later.length) callBack() } finally {
          open = outerOpen
          if (own) { end(session); session = outer }
          show?.()
        }
      },
    }
  }
  const inTheirOrder = list => list.map((l, i) => [l, i]).sort(([a, i], [b, j]) => (a.place === b.place ? i - j : a.place - b.place)).map(([l]) => l)
  /** Work that has nothing to do with the transaction that's open. */
  function aside(work) {
    const [outerOpen, outer] = [open, session]
    const show = hide(open)
    open = session = null
    try { return work() } finally { [open, session] = [outerOpen, outer]; show() }
  }
  /**
   * Work that comes back several times, such as a task in the background. Each time it finds the transaction and
   * the session as it has left them, in `own`. Meanwhile, nobody else sees what it hasn't finished.
   */
  function apart(own, work) {
    const [outerOpen, outer, asked] = [open, session, said.length]
    const show = hide(outerOpen)
    own.show?.()
    ;[open, session] = [own.open ?? null, own.session ?? null]
    try { return work() } finally {
      Object.assign(own, { open, session, show: open ? hide(open) : null })
      ;[open, session] = [outerOpen, outer]
      show()
      said.length = Math.min(said.length, asked) // It isn't the request that asks.
    }
  }
  /** SELECT … FOR UPDATE: from now on, these rows are ours. Whoever comes later has to wait. */
  function lock(cls, rows, sql) {
    for (const row of rows) {
      const id = row[describe(cls).id.name]
      claim(cls, id, sql)
      const mine = session.objects.get(handle(cls, id))
      const { version } = describe(cls)
      if (!version || !mine?.row || mine.row[version.name] === row[version.name]) continue
      open.spoilt = true
      said.push(sql) // It was asked. Only the answer is of no use.
      rt.raise('ObjectOptimisticLockingFailureException', `Query result contains conflicting version of entity already held in persistence context for entity [${cls.name} with id '${rt.str(id)}']`, `This ${cls.name} was read before you had the lock, and somebody has changed it since. Take the lock first, and read afterwards.`)
    }
  }

  // ---- The start, and what stays when the program ends ----
  /** The tables are there before the first question: made from the entities, or by the scripts. */
  function prepare(classes, files, kept) {
    classes.forEach(cls => byTable.set(describe(cls).table, cls))
    for (const cls of classes) {
      const others = classes.filter(c => c !== cls && describe(c).table === describe(cls).table)
      if (!others.length) continue
      twins.set(cls, others)
      // One table, one counter.
      const first = classes.find(c => c === cls || others.includes(c))
      if (first !== cls) Object.defineProperty(table(cls), 'next', { get: () => table(first).next, set(v) { table(first).next = v } })
    }
    const on = settings['spring.flyway.enabled'] !== 'false' && files.length > 0
    if (on || kept?.scripts) {
      const { tables: made, applied, ignored } = runScripts(on ? files : [], kept?.scripts ? kept : null)
      ignored.forEach(name => rt.log('hint', `Flyway doesn’t run ${name}. A script is called V1__what_it_does.sql, with two underscores.`))
      schema = made
      scripts = applied
      for (const cls of classes) if (made.has(describe(cls).table)) takeRows(cls, made.get(describe(cls).table))
      const mode = settings['spring.jpa.hibernate.ddl-auto'] ?? 'none'
      for (const { table: name, columns } of classes.map(describe)) {
        if (!made.has(name)) missing.push({ table: name })
        else missing.push(...columns.filter(f => !made.get(name).columns.some(c => c.name === f.column)).map(f => ({ table: name, column: f.column })))
      }
      if (mode === 'validate') classes.forEach(validate)
      else classes.forEach(cls => { try { validate(cls) } catch (e) { rt.log('hint', `${e.message}. Set spring.jpa.hibernate.ddl-auto=validate, and the app won’t even start like this.`) } })
      return
    }
    for (const cls of classes) {
      const made = tableFor(cls)
      const there = schema.get(made.name)
      if (there) there.columns.push(...made.columns.filter(c => !there.columns.some(x => x.name === c.name))); else schema.set(made.name, made)
    }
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
    for (const { name, next, rows } of kept) {
      if (!tables.has(name)) tables.set(name, { cls: rt.classes.get(name), next: 1, rest: new Map(), rows: new Map() })
      const t = tables.get(name)
      t.next = next
      for (const [k, row] of rows) t.rows.set(k, Object.fromEntries(Object.entries(row).map(([f, v]) => [f, back(v)])))
    }
    // Those that share a table get to know each other's columns again.
    for (const [cls, others] of twins) for (const [k, row] of table(cls).rows) raws.set(row, Object.assign({}, ...[cls, ...others].map(c => known(c, table(c).rows.get(k)))))
  }

  return {
    ask, apart, aside, before, bring, clear, detach, drop, dump, find, flush, glimpsesOf, idOf, inSession, lock, persist, pool, prepare, refer, remove, same, save, said, transaction, transactionInSteps, deleteRow, updateRow, checkRow, write, table, plainLink: obj => (obj instanceof JObj && isEntity(obj.cls) ? new Link(obj.cls, idOf(obj)) : obj),
    get open() { return open },
    /**
     * Each request has its own objects and its own transaction, also if another one comes in between.
     * Work without a request, such as a timer's, has no session of its own: `view` is false.
     */
    inRequest(work, { view = true } = {}) {
      if (open?.joins) return work() // A test has begun a transaction, and takes everything back at its end.
      const outer = [open, session]
      open = null
      session = view && inView ? begin() : null
      let out
      // An answer that goes on, line by line, hasn't been sent yet. So the session stays, together with its connection.
      try { return out = work() } finally {
        const mine = session
        if (mine && out?.line?.open) out.line.after.push(() => end(mine)); else if (mine) end(mine)
        ;[open, session] = outer
      }
    },

    // ---- For two requests at the same moment, see crowd.js ----
    set turns(v) { turns = v },
    step: () => turns?.step(),
    /** Hides what isn't certain yet. Gives back how to undo that. */
    hideOpen: () => (open ? hide(open) : () => {}),
    /** The tables as they are now. */
    snapshot: () => new Map([...tables].map(([name, t]) => [name, { rows: new Map(t.rows), rest: new Map(t.rest), next: t.next }])),
    /** Puts the tables back to how they were. What the transaction that's open has written stays. */
    putBack(shot) {
      const mine = []
      for (let t = open; t; t = t.outer) for (const b of t.before.values()) mine.push([b, b[0].get(b[1])])
      for (const [name, t] of tables) {
        const was = shot.get(name)
        t.rows.clear(); t.rest.clear()
        for (const [k, row] of was?.rows ?? []) t.rows.set(k, row)
        for (const [k, row] of was?.rest ?? []) t.rest.set(k, row)
        t.next = mine.length ? Math.max(t.next, was?.next ?? 1) : was?.next ?? 1
      }
      for (const [b, row] of mine) { b[2] = b[0].get(b[1]); if (row) b[0].set(b[1], row); else b[0].delete(b[1]) }
    },
  }
}
