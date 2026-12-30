// Reads from the classes with @Entity which tables and columns they get, named the way Hibernate does it.
import { JavaError } from '../java/parser.js'
import { num } from '../java/values.js'

export const has = (x, name) => x.annotations.some(a => a.name === name)
const argument = (x, annotation, key) => x.annotations.find(a => a.name === annotation)?.args[key]
/** A value in an annotation: a text, a number, the last word of FetchType.LAZY, or a list of them. */
const said = v => (v === undefined ? undefined : v.t === 'array' ? v.items.map(said) : v.t === 'field' || v.t === 'name' ? v.name : v.value)
export const setting = (x, annotation, key) => said(argument(x, annotation, key))
export const isEntity = cls => Boolean(cls && !cls.native && cls.annotations && has(cls, 'Entity'))
/** priceCents becomes price_cents. */
export const snake = name => name.replace(/([a-z0-9])([A-Z])(?=[a-z0-9])/g, '$1_$2').toLowerCase()

// Words that mean something in SQL can't be used as a table or column name.
const RESERVED = new Set('all and any array as between both case cast check constraint cross day default distinct else end except exists false fetch for foreign from full group groups having hour if in inner intersect interval is join key leading left like limit localtime localtimestamp minus minute month natural not null offset on or order over partition primary range right row rows second select set some table to top trailing true union unique unknown user using value values when where window with year'.split(' '))
/** The columns that Hibernate makes and expects: what it calls them, and which kinds of columns in the database are fine too. */
const COLUMNS = {
  String: ['varchar', 'VARCHAR', /^(VARCHAR|CLOB)$/], long: ['bigint', 'BIGINT'], Long: ['bigint', 'BIGINT'], int: ['integer', 'INTEGER'], Integer: ['integer', 'INTEGER'], short: ['smallint', 'SMALLINT'], Short: ['smallint', 'SMALLINT'],
  boolean: ['boolean', 'BOOLEAN'], Boolean: ['boolean', 'BOOLEAN'], double: ['float(53)', 'DOUBLE', /^(DOUBLE|REAL|FLOAT)$/], Double: ['float(53)', 'DOUBLE', /^(DOUBLE|REAL|FLOAT)$/], LocalDate: ['date', 'DATE'], LocalTime: ['time(6)', 'TIME'],
  LocalDateTime: ['timestamp(6)', 'TIMESTAMP'], Instant: ['timestamp(6) with time zone', 'TIMESTAMP_UTC', /^TIMESTAMP_WITH_TIMEZONE$/], UUID: ['uuid', 'UUID'],
}

export function createMapping(rt) {
  const known = new Map()
  const fieldsOf = cls => rt.chain(cls).flatMap(c => c.fields).filter(f => !f.mods.has('static') && !has(f, 'Transient'))
  const entity = name => { const cls = rt.classes.get(name); return isEntity(cls) ? cls : null }
  /** What's done to a linked object along with this one. */
  const passing = (f, link) => { const all = [].concat(setting(f, link, 'cascade') ?? []); return { saves: all.some(c => c === 'ALL' || c === 'PERSIST'), merges: all.some(c => c === 'ALL' || c === 'MERGE'), removes: all.some(c => c === 'ALL' || c === 'REMOVE') } }

  function field(f) {
    const { name } = f
    const list = has(f, 'OneToMany')
    const to = entity(list ? f.type.args[0]?.name : f.type.name)
    const plain = { decl: f, name, type: f.type.name }
    if (list) return { ...plain, kind: 'list', to, by: setting(f, 'OneToMany', 'mappedBy'), lazy: setting(f, 'OneToMany', 'fetch') !== 'EAGER', orphans: setting(f, 'OneToMany', 'orphanRemoval') === true, ...passing(f, 'OneToMany') }
    if (to) {
      const link = has(f, 'OneToOne') ? 'OneToOne' : 'ManyToOne'
      return {
        ...plain, kind: 'link', to, lazy: setting(f, link, 'fetch') === 'LAZY', ...passing(f, link),
        needed: setting(f, link, 'optional') === false || setting(f, 'JoinColumn', 'nullable') === false, unique: link === 'OneToOne' || setting(f, 'JoinColumn', 'unique') === true,
        get column() { return snake(setting(f, 'JoinColumn', 'name') ?? `${name}_${describe(to).id.column}`) },
      }
    }
    const cls = rt.classes.get(f.type.name)
    const asText = setting(f, 'Enumerated', 'value') === 'STRING'
    const [sql, jdbc, also] = cls?.kind === 'enum' ? (asText ? ['varchar', 'VARCHAR', /^(VARCHAR|ENUM)$/] : ['tinyint', 'TINYINT', /^(TINYINT|SMALLINT)$/]) : has(f, 'Lob') ? ['clob', 'CLOB'] : COLUMNS[f.type.name] ?? ['varbinary', 'VARBINARY', /./]
    const size = jdbc === 'VARCHAR' && !setting(f, 'Column', 'columnDefinition') ? num(setting(f, 'Column', 'length') ?? 255) : null
    return {
      ...plain, kind: 'value', column: snake(setting(f, 'Column', 'name') ?? name), values: cls?.kind === 'enum' ? cls : null, asText, size, sql: size && jdbc === 'VARCHAR' ? `varchar(${size})` : sql, jdbc, also,
      needed: setting(f, 'Column', 'nullable') === false || /^(int|long|short|double|boolean)$/.test(f.type.name), unique: setting(f, 'Column', 'unique') === true,
    }
  }
  /** Everything about an entity. `fields` has all but the id, in the order in which Hibernate names them. */
  function describe(cls) {
    if (known.has(cls)) return known.get(cls)
    const all = fieldsOf(cls)
    const own = all.find(f => has(f, 'Id'))
    const about = { cls, name: cls.name, table: snake(setting(cls, 'Table', 'name') ?? cls.name), id: own ? field(own) : null, fields: [], generated: own && has(own, 'GeneratedValue') ? (!['Long', 'long', 'Integer', 'int'].includes(own.type.name) ? 'uuid' : setting(own, 'GeneratedValue', 'strategy') === 'IDENTITY' ? 'number' : 'sequence') : null, line: cls.line }
    known.set(cls, about) // An entity can point to its own kind.
    about.fields = all.filter(f => f !== own).map(field).sort((a, b) => (a.name < b.name ? -1 : 1))
    about.names = all.map(f => f.name) // in the order they’re written
    about.byName = new Map([about.id, ...about.fields].filter(Boolean).map(f => [f.name, f]))
    about.columns = [about.id, ...about.fields].filter(f => f && f.kind !== 'list')
    about.links = about.fields.filter(f => f.kind === 'link')
    about.lists = about.fields.filter(f => f.kind === 'list')
    about.version = about.fields.find(f => has(f.decl, 'Version')) ?? null
    return about
  }

  /** The links of every entity are checked when the app starts, as Hibernate does. */
  function check(classes) {
    for (const cls of classes) {
      if (RESERVED.has(cls.name.toLowerCase()) && !setting(cls, 'Table', 'name')) throw new JavaError(`${cls.name.toLowerCase()} is a word that SQL keeps for itself, so no table can be called that`, cls.line, `Choose another name for the table: @Table(name = "${cls.name.toLowerCase()}s").`)
      const word = fieldsOf(cls).find(f => RESERVED.has(f.name.toLowerCase()) && !setting(f, 'Column', 'name') && !entity(f.type.name))
      if (word) throw new JavaError(`${word.name} is a word that SQL keeps for itself, so no column can be called that`, word.line, `Rename the field, or name the column yourself: @Column(name = "the_${word.name}").`)
    }
    for (const cls of classes) for (const f of fieldsOf(cls)) {
      const linked = entity(f.type.name)
      const many = ['List', 'Set', 'Collection'].includes(f.type.name) && entity(f.type.args[0]?.name)
      if (linked && !has(f, 'ManyToOne') && !has(f, 'OneToOne')) throw new JavaError(`${cls.name} has a ${f.type.name}, but doesn’t say how the two tables are linked`, f.line, 'Many rows can point to the same one? Put @ManyToOne above it.')
      if (!linked && has(f, 'ManyToOne')) throw new JavaError(`@ManyToOne on ${f.name} must point to an @Entity, and ${f.type.name} isn’t one`, f.line, f.type.name === 'List' ? 'Put it on the other side: many bookings point to one trip.' : null)
      if (setting(f, 'OneToOne', 'mappedBy')) throw new JavaError('CodeSage knows @OneToOne only on the side whose table has the column', f.line, `Leave ${f.name} out, and ask the repository of ${f.type.name} instead.`)
      if (has(f, 'ManyToMany')) throw new JavaError('CodeSage doesn’t know @ManyToMany', f.line, 'Most teams avoid it as well. Make the row in the middle an entity of its own, with two @ManyToOne.')
      if (has(f, 'OneToMany')) {
        if (!many) throw new JavaError(`@OneToMany on ${f.name} must be a list of an @Entity`, f.line, `Write List<Booking> ${f.name} = new ArrayList<>().`)
        if (f.type.name !== 'List') throw new JavaError(`CodeSage knows @OneToMany only for a List, and ${f.name} is a ${f.type.name}`, f.line, `Write List<${many.name}>.`)
        const by = setting(f, 'OneToMany', 'mappedBy')
        const [back] = fieldsOf(many).filter(o => entity(o.type.name) === cls)
        if (!by) throw new JavaError(`${f.name} doesn’t say which field of ${many.name} points back`, f.line, back ? `Write @OneToMany(mappedBy = "${back.name}"). Without it, Hibernate makes a third table.` : `${many.name} needs a @ManyToOne ${cls.name} first.`)
        if (!fieldsOf(many).some(o => o.name === by)) throw new JavaError(`Collection '${cls.name}.${f.name}' is 'mappedBy' a property named '${by}' which does not exist in the target entity '${many.name}'`, f.line, back ? `The field is called ${back.name}.` : null)
      } else if (many) throw new JavaError(`${f.name} is a list of ${many.name}, but doesn’t say how the two tables are linked`, f.line, 'One row has many of the others? Put @OneToMany(mappedBy = "…") above it.')
    }
  }
  return { describe, check, entity }
}
