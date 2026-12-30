// Runs migrations: scripts in SQL that build the tables step by step, as Flyway does with an H2 database.
// Knows the part of SQL that migrations are made of, and complains in H2's words.

/** A script that failed: what H2 says, and in which line of which file the statement stands. */
export class MigrationError extends Error {
  constructor(message, { state = null, file = null, line = 1, hint = null } = {}) { super(message); Object.assign(this, { state, file, line, hint, code: state && `${state}-252` }) }
}
const fail = (message, state, hint) => { throw new MigrationError(message, { state, hint }) }

// ---- The kinds of columns: what H2 calls them, and the type that Java sees ----
const KINDS = {
  bigint: ['bigint', 'BIGINT'], int8: ['bigint', 'BIGINT'], integer: ['integer', 'INTEGER'], int: ['integer', 'INTEGER'], int4: ['integer', 'INTEGER'], smallint: ['smallint', 'SMALLINT'], tinyint: ['tinyint', 'TINYINT'],
  boolean: ['boolean', 'BOOLEAN'], bool: ['boolean', 'BOOLEAN'], varchar: ['character varying', 'VARCHAR'], 'character varying': ['character varying', 'VARCHAR'], char: ['character', 'CHAR'], character: ['character', 'CHAR'],
  text: ['character large object', 'CLOB'], clob: ['character large object', 'CLOB'], double: ['double precision', 'DOUBLE'], 'double precision': ['double precision', 'DOUBLE'], real: ['real', 'REAL'],
  numeric: ['numeric', 'NUMERIC'], decimal: ['decimal', 'DECIMAL'], date: ['date', 'DATE'], time: ['time', 'TIME'], timestamp: ['timestamp', 'TIMESTAMP'], 'timestamp with time zone': ['timestamp with time zone', 'TIMESTAMP_WITH_TIMEZONE'], uuid: ['uuid', 'UUID'],
}
const WHOLE = { BIGINT: 2n ** 63n, INTEGER: 2n ** 31n, SMALLINT: 2n ** 15n, TINYINT: 2n ** 7n }
const SHAPES = { DATE: [/^\d{4}-\d\d-\d\d$/, 'DATE'], TIME: [/^\d\d:\d\d(:\d\d(\.\d+)?)?$/, 'TIME'], TIMESTAMP: [/^\d{4}-\d\d-\d\d([ T]\d\d:\d\d(:\d\d(\.\d+)?)?)?$/, 'TIMESTAMP'], TIMESTAMP_WITH_TIMEZONE: [/^\d{4}-\d\d-\d\d([ T]\d\d:\d\d(:\d\d(\.\d+)?)?)?(Z|[+-]\d\d(:?\d\d)?)?$/, 'TIMESTAMP WITH TIME ZONE'] }
const loud = name => `"${name.toUpperCase()}"`
const shown = v => (v === null ? 'NULL' : typeof v === 'string' ? `'${v.replaceAll("'", "''")}'` : String(v).toUpperCase())
const full = c => `${c.name.toUpperCase()} ${c.type[0].toUpperCase()}${c.size ? `(${c.size})` : ''}`

/** The value as this column keeps it. */
function fits(v, column, table) {
  if (v === null) return null
  const [, jdbc] = column.type
  const bad = () => fail(`Data conversion error converting ${JSON.stringify(`${shown(v)} (${table.name.toUpperCase()}: ${full(column)}${column.needed ? ' NOT NULL' : ''})`)}`, '22018')
  if (WHOLE[jdbc]) {
    const n = typeof v === 'boolean' ? Number(v) : Number(typeof v === 'string' ? v.trim() || NaN : v)
    if (Number.isNaN(n)) bad()
    if (BigInt(Math.round(n)) >= WHOLE[jdbc] || BigInt(Math.round(n)) < -WHOLE[jdbc]) fail(`Numeric value out of range: "${v}"`, '22003')
    return Math.round(n)
  }
  if (['DOUBLE', 'REAL', 'NUMERIC', 'DECIMAL'].includes(jdbc)) { const n = Number(v); if (Number.isNaN(n)) bad(); return n }
  if (jdbc === 'BOOLEAN') { if (typeof v === 'boolean') return v; if (typeof v === 'number') return v !== 0; return /^(true|t|yes|y|1)$/i.test(v) || (/^(false|f|no|n|0)$/i.test(v) ? false : bad()) }
  if (SHAPES[jdbc]) { const [shape, name] = SHAPES[jdbc]; return shape.test(v) ? v : fail(`Cannot parse "${name}" constant "${v}"`, '22007') }
  const text = typeof v === 'boolean' ? String(v).toUpperCase() : String(v)
  if (column.size && text.length > column.size) fail(`Value too long for column "${full(column)}": "${shown(text)} (${text.length})"`, '22001')
  return text
}

// ---- Reading ----
const TOKEN = /\s+|--[^\n]*|\/\*[\s\S]*?\*\/|('(?:[^']|'')*')|("(?:[^"]|"")*")|(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(<>|!=|<=|>=|\|\||[(),;=<>+\-*/.])/y
/** The statements of a script, each with its line and its words. */
function statementsOf(script) {
  const all = []
  let words = []
  let last = 0
  TOKEN.lastIndex = 0
  const end = to => { if (words.length) all.push({ words, text: script.slice(words[0].at, to).trim(), at: words[0].at, line: script.slice(0, words[0].at).split('\n').length }); words = [] }
  while (last < script.length) {
    const m = TOKEN.exec(script)
    if (!m) { const line = script.slice(0, last).split('\n').length; throw new MigrationError(`Syntax error in SQL statement: ${script.slice(last, last + 20).split('\n')[0]}`, { state: '42000', line, hint: script[last] === "'" ? 'This text has no end. It needs a second \'.' : null }) }
    const at = last
    last = TOKEN.lastIndex
    const [, text, quoted, number, word, sign] = m
    if (sign === ';') end(at)
    else if (text) words.push({ at, kind: 'text', value: text.slice(1, -1).replaceAll("''", "'"), raw: text })
    else if (quoted) words.push({ at, kind: 'name', value: quoted.slice(1, -1).toLowerCase(), raw: quoted })
    else if (number) words.push({ at, kind: 'number', value: Number(number), raw: number })
    else if (word) words.push({ at, kind: 'word', value: word.toLowerCase(), raw: word })
    else if (sign) words.push({ at, kind: 'sign', value: sign, raw: sign })
  }
  end(script.length)
  return all
}

/** Reads one statement, and gives back what it does. */
function read({ words, text, at: start }, tables) {
  let i = 0
  const wrong = expected => { const at = (words[i]?.at ?? start + text.length) - start; return fail(`Syntax error in SQL statement "${text.slice(0, at)}[*]${text.slice(at)}"${expected ? `; expected "${expected}"` : ''}`, expected ? '42001' : '42000') }
  const is = (...all) => all.every((w, n) => words[i + n]?.value === w && words[i + n].kind !== 'text')
  const took = (...all) => is(...all) && (i += all.length, true)
  const need = (...all) => took(...all) || wrong(all.join(' ').toUpperCase())
  const name = () => (['word', 'name'].includes(words[i]?.kind) ? words[i++].value : wrong('identifier'))
  const list = one => { const all = []; need('('); do all.push(one()); while (took(',')); need(')'); return all }
  const tableAt = n => tables.get(n) ?? fail(`Table ${loud(n)} not found`, '42S02', tables.size ? `There is: ${[...tables.keys()].join(', ')}.` : 'No script has made a table yet.')
  const columnAt = (table, n) => table.columns.find(c => c.name === n) ?? fail(`Column ${loud(n)} not found`, '42S22', `${table.name} has: ${table.columns.map(c => c.name).join(', ')}.`)

  // ---- Values and conditions, each a function of a row. A comparison with null is neither true nor false. ----
  const both = (f, g, work) => row => { const [a, b] = [f(row), g(row)]; return a === null || b === null ? null : work(a, b) }
  function single(table) {
    if (took('(')) { const inner = either(table); need(')'); return inner }
    if (took('-')) { const inner = single(table); return row => { const v = inner(row); return v === null ? null : -v } }
    const w = words[i]
    if (w?.kind === 'text' || w?.kind === 'number') { i++; return () => w.value }
    if (took('null')) return () => null
    if (took('true')) return () => true
    if (took('false')) return () => false
    if (took('current_timestamp') || took('now', '(', ')') || took('localtimestamp')) return () => new Date().toISOString()
    if (took('current_date')) return () => new Date().toISOString().slice(0, 10)
    if (['date', 'time', 'timestamp'].includes(w?.value) && words[i + 1]?.kind === 'text') { const { value } = words[i + 1]; i += 2; return () => value }
    if (took('case')) {
      const ways = []
      while (took('when')) { const test = either(table); need('then'); ways.push([test, either(table)]) }
      const other = took('else') ? either(table) : () => null
      need('end')
      return row => (ways.find(([test]) => test(row) === true)?.[1] ?? other)(row)
    }
    const called = name()
    if (is('(')) {
      const values = list(() => either(table))
      const jobs = { upper: v => v?.toUpperCase() ?? null, lower: v => v?.toLowerCase() ?? null, trim: v => v?.trim() ?? null, length: v => v?.length ?? null, coalesce: (...all) => all.find(v => v !== null) ?? null, concat: (...all) => all.map(v => v ?? '').join(''), replace: (v, a, b) => v?.replaceAll(a, b) ?? null }
      const job = jobs[called] ?? fail(`Function ${loud(called)} not found`, '90022')
      return row => job(...values.map(v => v(row)))
    }
    if (!table) fail(`Column ${loud(called)} not found`, '42S22', 'A text stands between single quotes: \'Calder\'.')
    const key = called === table.name && took('.') ? name() : called
    columnAt(table, key)
    return row => row[key]
  }
  const chain = (inner, jobs) => table => { let left = inner(table); for (let s = Object.keys(jobs).find(k => took(k)); s; s = Object.keys(jobs).find(k => took(k))) left = both(left, inner(table), jobs[s]); return left }
  const sum = chain(chain(single, { '*': (a, b) => a * b, '/': (a, b) => (b === 0 ? fail('Division by zero', '22012') : Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b) }), { '+': (a, b) => a + b, '-': (a, b) => a - b, '||': (a, b) => `${a}${b}` })
  const TESTS = { '=': (a, b) => a === b, '<>': (a, b) => a !== b, '!=': (a, b) => a !== b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '<': (a, b) => a < b, '>': (a, b) => a > b }
  const not = f => row => { const v = f(row); return v === null ? null : !v }
  function condition(table) {
    if (took('not')) return not(condition(table))
    const left = sum(table)
    if (took('is')) { const off = took('not'); need('null'); return row => (left(row) === null) !== off }
    const off = took('not')
    const maybe = f => (off ? not(f) : f)
    if (took('in')) { const all = list(() => sum(table)); return maybe(row => { const v = left(row); return v === null ? null : all.some(x => x(row) === v) }) }
    if (took('like')) return maybe(both(left, sum(table), (v, like) => new RegExp(`^${like.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('%', '[\\s\\S]*').replaceAll('_', '[\\s\\S]')}$`).test(v)))
    if (took('between')) { const a = sum(table); need('and'); const b = sum(table); return maybe(row => { const [v, x, y] = [left(row), a(row), b(row)]; return v === null || x === null || y === null ? null : v >= x && v <= y }) }
    const sign = Object.keys(TESTS).find(s => took(s))
    return sign ? both(left, sum(table), TESTS[sign]) : left
  }
  const all = table => { let left = condition(table); while (took('and')) { const [a, b] = [left, condition(table)]; left = row => { const [x, y] = [a(row), b(row)]; return x === false || y === false ? false : x === null || y === null ? null : true } } return left }
  function either(table) { let left = all(table); while (took('or')) { const [a, b] = [left, all(table)]; left = row => { const [x, y] = [a(row), b(row)]; return x === true || y === true ? true : x === null || y === null ? null : false } } return left }

  // ---- Tables ----
  function kind() {
    const first = name()
    const said = first === 'character' && took('varying') ? 'character varying' : first === 'double' && took('precision') ? 'double precision' : first
    const known = KINDS[said] ?? fail(`Unknown data type: ${loud(said)}`, 'HY004', `CodeSage knows ${Object.keys(KINDS).join(', ')}.`)
    const size = is('(') ? list(() => words[i++].value)[0] : null
    if (said === 'timestamp' && took('with', 'time', 'zone')) return { type: KINDS['timestamp with time zone'], size: null }
    if (said === 'timestamp') took('without', 'time', 'zone')
    return { type: known, size: ['VARCHAR', 'CHAR'].includes(known[1]) ? size ?? (known[1] === 'CHAR' ? 1 : null) : null }
  }
  function goesTo(table, cols) {
    const to = name()
    const other = to === table.name ? table : tableAt(to)
    const theirs = is('(') ? list(name) : other.key
    if (!theirs) fail(`Constraint "PRIMARY KEY | UNIQUE (${cols.join(', ').toUpperCase()})" not found`, '90057', `${to} has no primary key that this could point to.`)
    theirs.forEach(c => columnAt(other, c))
    let then = null // what happens to this row when the other one goes
    for (;;) {
      const goes = took('on', 'delete')
      if (!goes && !took('on', 'update')) break
      const now = took('cascade') ? 'delete' : took('restrict') || took('no', 'action') ? null : need('set', 'null') && 'forget'
      if (goes) then = now
    }
    table.links.push({ cols, to, theirs, then })
  }
  /** A rule for the whole table. */
  function rule(table) {
    if (took('constraint')) {
      const called = name()
      const had = LISTS.map(l => table[l].length)
      const made = rule(table)
      LISTS.forEach((l, n) => { if (table[l].length > had[n]) table[l].at(-1).called = called })
      return made
    }
    if (took('primary', 'key')) { table.key = list(name); table.key.forEach(c => { columnAt(table, c).needed = true }); table.unique.push(table.key); return true }
    if (took('unique')) { const cols = list(name); cols.forEach(c => columnAt(table, c)); table.unique.push(cols); return true }
    if (took('foreign', 'key')) { const cols = list(name); cols.forEach(c => columnAt(table, c)); need('references'); goesTo(table, cols); return true }
    if (took('check')) { const from = words[i].at; need('('); const test = either(table); need(')'); table.checks.push({ test, text: text.slice(from - start, (words[i]?.at ?? start + text.length) - start).trim() }); return true }
    return false
  }
  function column(table) {
    const called = name()
    if (table.columns.some(c => c.name === called)) fail(`Duplicate column name ${loud(called)}`, '42S21')
    const c = { name: called, ...kind(), needed: false, start: null, counts: false }
    table.columns.push(c)
    for (;;) {
      if (took('not', 'null')) c.needed = true
      else if (took('null')) c.needed = false
      else if (took('default')) c.start = sum(null)
      else if (took('primary', 'key')) { c.needed = true; table.key = [called]; table.unique.push([called]) }
      else if (took('unique')) table.unique.push([called])
      else if (took('auto_increment') || took('generated', 'by', 'default', 'as', 'identity') || took('generated', 'always', 'as', 'identity')) { c.counts = true; c.needed = true }
      else if (took('references')) goesTo(table, [called])
      else if (is('check') || is('constraint')) rule(table)
      else return c
    }
  }
  const done = work => { if (i < words.length) wrong(''); return work }

  if (took('create')) {
    if (took('table')) {
      const may = took('if', 'not', 'exists')
      const called = name()
      const table = { name: called, columns: [], rows: [], next: 1, key: null, unique: [], links: [], checks: [] }
      if (tables.has(called)) { if (may) return () => {}; fail(`Table ${loud(called)} already exists`, '42S01') }
      list(() => (is('constraint') || is('primary') || (is('unique') && words[i + 1]?.value === '(') || is('foreign') || is('check') ? rule(table) || wrong('') : column(table)))
      return done(() => tables.set(called, table))
    }
    const unique = took('unique')
    need('index')
    took('if', 'not', 'exists')
    if (!is('on')) name()
    need('on')
    const table = tableAt(name())
    const cols = list(() => { const c = name(); took('desc') || took('asc'); columnAt(table, c); return c })
    return done(() => { if (unique) { table.unique.push(cols); table.rows.forEach(r => verify(table, r, tables)) } })
  }
  if (took('drop')) {
    if (took('index')) { took('if', 'exists'); name(); return done(() => {}) }
    need('table')
    const may = took('if', 'exists')
    const called = name()
    took('cascade') || took('restrict')
    if (!may) tableAt(called)
    const user = [...tables.values()].find(t => t.name !== called && t.links.some(l => l.to === called))
    if (user) fail(`Cannot drop ${loud(called)} because "CONSTRAINT" depends on it`, '90107', `${user.name} points to it.`)
    return done(() => tables.delete(called))
  }
  if (took('alter')) {
    need('table')
    took('if', 'exists')
    const table = tableAt(name())
    if (took('add')) {
      if (is('constraint') || is('primary') || is('unique') || is('foreign') || is('check')) { rule(table); return done(() => table.rows.forEach(r => verify(table, r, tables))) }
      took('column')
      took('if', 'not', 'exists')
      const c = column(table)
      return done(() => { for (const row of table.rows) row[c.name] = c.counts ? table.next++ : c.start ? fits(c.start(row), c, table) : null; table.rows.forEach(r => verify(table, r, tables)) })
    }
    if (took('drop')) {
      if (took('constraint')) {
        const may = took('if', 'exists')
        const called = name()
        const at = LISTS.find(l => table[l].some(r => r.called === called))
        if (!at && !may) fail(`Constraint ${loud(called)} not found`, '90057')
        return done(() => { if (at) table[at] = table[at].filter(r => r.called !== called) })
      }
      took('column')
      took('if', 'exists')
      const c = columnAt(table, name())
      const user = [...tables.values()].find(t => t.links.some(l => l.to === table.name && l.theirs.includes(c.name)))
      if (user) fail(`Column ${loud(c.name)} may be referenced by "CONSTRAINT"`, '90083', `${user.name} points to it.`)
      return done(() => { table.columns = table.columns.filter(x => x !== c); table.unique = table.unique.filter(u => !u.includes(c.name)); table.links = table.links.filter(l => !l.cols.includes(c.name)); table.rows.forEach(r => delete r[c.name]) })
    }
    if (took('rename', 'to')) { const to = name(); return done(() => { tables.delete(table.name); for (const t of tables.values()) t.links.forEach(l => { if (l.to === table.name) l.to = to }); table.name = to; tables.set(to, table) }) }
    if (took('rename')) {
      took('column')
      const c = columnAt(table, name())
      need('to')
      const to = name()
      const swap = l => l.map(x => (x === c.name ? to : x))
      return done(() => { for (const r of table.rows) { r[to] = r[c.name]; delete r[c.name] } table.unique = table.unique.map(swap); table.key &&= swap(table.key); table.links.forEach(l => { l.cols = swap(l.cols) }); for (const t of tables.values()) t.links.forEach(l => { if (l.to === table.name) l.theirs = swap(l.theirs) }); c.name = to })
    }
    need('alter')
    took('column')
    const c = columnAt(table, name())
    const again = () => { for (const r of table.rows) { r[c.name] = fits(r[c.name], c, table); verify(table, r, tables) } }
    if (took('set', 'not', 'null')) return done(() => { c.needed = true; again() })
    if (took('drop', 'not', 'null')) return done(() => { c.needed = false })
    if (took('set', 'default')) { const v = sum(null); return done(() => { c.start = v }) }
    if (took('drop', 'default')) return done(() => { c.start = null })
    took('set', 'data')
    took('type')
    const now = kind()
    return done(() => { Object.assign(c, now); again() })
  }
  if (took('insert')) {
    need('into')
    const table = tableAt(name())
    const cols = is('(') ? list(name) : table.columns.map(c => c.name)
    cols.forEach(c => columnAt(table, c))
    const rows = []
    if (took('select')) { // the rows of another table, or of the same one
      const from = i
      const way = ['from', 'where'].map(w => words.findIndex((x, n) => n >= i && x.value === w && x.kind !== 'text'))
      i = way[0] + 1
      const other = way[0] < 0 ? wrong('FROM') : tableAt(name())
      const test = took('where') ? either(other) : () => true
      const end = i
      i = from
      const picks = []
      do picks.push(either(other)); while (took(','))
      if (i !== way[0]) wrong('FROM')
      i = end
      return done(() => put(other.rows.filter(r => test(r) === true).map(r => picks.map(p => { const v = p(r); return () => v }))))
    }
    need('values')
    do rows.push(list(() => (took('default') ? null : either(null)))); while (took(','))
    return done(() => put(rows))
    function put(all) {
      for (const values of all) {
        if (values.length !== cols.length) fail('Column count does not match', '21S02', `${cols.length} columns, but ${values.length} values.`)
        const row = {}
        for (const c of table.columns) { const at = cols.indexOf(c.name); const given = at >= 0 && values[at]; row[c.name] = given ? fits(given(row), c, table) : c.counts ? table.next++ : c.start ? fits(c.start(row), c, table) : null }
        verify(table, row, tables)
        table.rows.push(row)
      }
    }
  }
  if (took('update')) {
    const table = tableAt(name())
    need('set')
    const changes = []
    do { const c = columnAt(table, name()); need('='); changes.push([c, either(table)]) } while (took(','))
    const test = took('where') ? either(table) : () => true
    return done(() => { for (const row of table.rows.filter(r => test(r) === true)) { const now = changes.map(([c, value]) => [c.name, fits(value(row), c, table)]); Object.assign(row, Object.fromEntries(now)); verify(table, row, tables) } })
  }
  if (took('delete')) {
    need('from')
    const table = tableAt(name())
    const test = took('where') ? either(table) : () => true
    return done(() => { for (const row of table.rows.filter(r => test(r) === true)) leave(table, row, tables) })
  }
  if (took('select')) return () => {} // Nobody sees the answer.
  return wrong('CREATE, ALTER, DROP, INSERT, UPDATE, DELETE')
}

/** Takes a row away, if nobody points to it. */
function leave(table, row, tables) {
  if (!table.rows.includes(row)) return
  table.rows = table.rows.filter(r => r !== row)
  for (const other of tables.values()) for (const { cols, theirs, then } of other.links.filter(l => l.to === table.name)) {
    for (const child of other.rows.filter(r => cols.every((c, n) => r[c] !== null && r[c] === row[theirs[n]]))) {
      if (then === 'delete') leave(other, child, tables)
      else if (then === 'forget') cols.forEach(c => { child[c] = null })
      else fail(`Referential integrity constraint violation: "PUBLIC.${other.name.toUpperCase()} FOREIGN KEY(${cols.join(', ').toUpperCase()}) REFERENCES PUBLIC.${table.name.toUpperCase()}(${theirs.join(', ').toUpperCase()}) (${theirs.map(c => shown(row[c])).join(', ')})"`, '23503', `A row in ${other.name} still points to this one.`)
    }
  }
}

/** The rules that every row must meet. Someone else may keep the rows: `rows()` gives all others, and has(table, columns, values) looks one up. */
export function verify(table, row, tables) {
  const { rows, has } = tables instanceof Map ? {
    rows: () => table.rows.filter(r => r !== row),
    has: (to, theirs, mine) => { const other = to === table.name ? table : tables.get(to); return [...other.rows, ...(other === table ? [row] : [])].some(r => theirs.every((c, n) => r[c] === mine[n])) },
  } : tables
  const place = `PUBLIC.${table.name.toUpperCase()}`
  for (const c of table.columns) if (c.needed && (row[c.name] ?? null) === null) fail(`NULL not allowed for column ${loud(c.name)}`, '23502', tables instanceof Map && table.rows.includes(row) ? `${table.name} has rows already, and they’d have nothing in ${c.name}. Give it a DEFAULT, or add the column without NOT NULL, fill it, and set NOT NULL afterwards.` : null)
  for (const cols of table.unique) {
    const mine = cols.map(c => row[c] ?? null)
    if (mine.includes(null)) continue
    if (rows().some(r => cols.every((c, n) => r[c] === mine[n]))) fail(`Unique index or primary key violation: "${place}(${cols.join(', ').toUpperCase()}) VALUES (${mine.map(shown).join(', ')})"`, '23505')
  }
  for (const { cols, to, theirs } of table.links) {
    const mine = cols.map(c => row[c] ?? null)
    if (mine.includes(null)) continue
    if (!has(to, theirs, mine)) fail(`Referential integrity constraint violation: "${place} FOREIGN KEY(${cols.join(', ').toUpperCase()}) REFERENCES PUBLIC.${to.toUpperCase()}(${theirs.join(', ').toUpperCase()}) (${mine.map(shown).join(', ')})"`, '23506')
  }
  for (const { test, text } of table.checks) if (test(row) === false) fail(`Check constraint violation: "${text}"`, '23513')
}

const LISTS = ['unique', 'links', 'checks']
const NAME = /^V(\d+(?:[._]\d+)*)__(\w+)\.sql$/
export const isMigration = name => /^[VR].*\.sql$/i.test(name.split('/').pop())

/** Tells whether a script is still the one that ran: a number made of its text. */
const checksum = code => { let sum = 7; for (const c of code.split(/\r?\n/).join('\n')) sum = (Math.imul(sum, 31) + c.codePointAt(0)) | 0; return sum }

/**
 * Runs all scripts in the order of their versions.
 * @param files [{ name, code }]
 * @param kept what an earlier run left: { tables, scripts }. Only scripts that weren't there yet run then.
 * @returns { tables, applied: [{ name, version, about, sum }], ignored: [names that Flyway doesn't take for migrations] }
 */
export function migrate(files, kept = null) {
  const known = files.map(f => ({ ...f, name: f.name.split('/').pop() })).map(f => ({ ...f, says: NAME.exec(f.name) }))
  const scripts = known.filter(f => f.says).map(f => ({ ...f, version: f.says[1].replaceAll('_', '.'), about: f.says[2].replaceAll('_', ' '), sum: checksum(f.code) }))
  const parts = s => s.version.split('.').map(Number)
  scripts.sort((a, b) => { const [x, y] = [parts(a), parts(b)]; for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d } return 0 })
  const twin = scripts.find((s, i) => i && s.version === scripts[i - 1].version)
  if (twin) throw new MigrationError(`Found more than one migration with version ${twin.version}`, { file: twin.name, line: null, hint: 'Each script needs a number of its own. Take the next free one.' })
  const tables = kept?.tables ?? new Map()
  const done = kept?.scripts ?? []
  for (const old of done) {
    const now = scripts.find(s => s.version === old.version)
    if (!now) throw new MigrationError(`Validate failed: Migrations have failed validation\nDetected applied migration not resolved locally: ${old.version}.`, { line: null, hint: `${old.name} has run on this database, so it must stay among the scripts.` })
    if (now.sum !== old.sum) throw new MigrationError(`Validate failed: Migrations have failed validation\nMigration checksum mismatch for migration version ${old.version}\n-> Applied to database : ${old.sum}\n-> Resolved locally    : ${now.sum}`, { file: now.name, line: null, hint: 'This script has run already, and then somebody changed it. Put it back as it was, and write a new script for the change.' })
  }
  for (const s of scripts.filter(s => !done.some(old => old.version === s.version))) {
    try {
      for (const statement of statementsOf(s.code)) {
        try { read(statement, tables)() } catch (e) { if (e instanceof MigrationError) e.line = statement.line; throw e }
      }
    } catch (e) { if (e instanceof MigrationError) e.file = s.name; throw e }
  }
  return { tables, applied: scripts.map(({ name, version, about, sum }) => ({ name, version, about, sum })), ignored: known.filter(f => !f.says).map(f => f.name) }
}
