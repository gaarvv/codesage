// Writes the SQL that Hibernate sends for what you ask, down to the short names.

/** A question for the rows of one entity, put together bit by bit. */
export function questionFor(describe, cls) {
  const letters = {}
  /** OldBooking is called ob1_0, and the next one ob2_0. */
  const short = word => { const c = [...word].filter((l, i, all) => /[a-z]/i.test(l) && (i === 0 || (/[A-Z]/.test(l) && !/[A-Z]/.test(all[i - 1])))).join('').toLowerCase(); letters[c] = (letters[c] ?? 0) + 1; return `${c}${letters[c]}_0` }
  const of = describe(cls)
  const root = { of, as: short(cls.name), fetched: {} }
  const joins = []
  const made = new Map()
  /** Brings in the table that a link or a list points to. With `fetch`, its columns come along as well. */
  function join(from, field, { kind = field.needed ? 'join' : 'left join', fetch = false } = {}) {
    const at = `${from.as}.${field.name}`
    let node = made.get(at)
    if (!node) {
      const to = describe(field.to)
      const as = short(field.name)
      node = { of: to, as, fetched: {} }
      const on = field.kind === 'link' ? `${as}.${to.id.column}=${from.as}.${field.column}` : `${from.as}.${from.of.id.column}=${as}.${to.byName.get(field.by).column}`
      joins.push(` ${kind} ${to.table} ${as} on ${on}`)
      made.set(at, node)
    }
    if (fetch) from.fetched[field.name] = node
    return node
  }
  /** A table that a question inside this one asks. */
  const also = other => ({ of: describe(other), as: short(other.name), fetched: {} })
  /** `plan` names what comes along: { trip: { company: {} } }. */
  function fetch(plan, from = root) { for (const [name, inner] of Object.entries(plan).sort(([a], [b]) => (a < b ? -1 : 1))) fetch(inner, join(from, from.of.byName.get(name), { fetch: true })) }
  const columns = ({ of: o, as, fetched }, without) => [`${as}.${o.id.column}`, ...o.fields.filter(f => f.name !== without).flatMap(f => {
    const node = fetched[f.name]
    if (f.kind === 'list') return node ? [`${node.as}.${node.of.byName.get(f.by).column}`, ...columns(node, f.by)] : []
    return [...(node && !f.needed ? [] : [`${as}.${f.column}`]), ...(node ? columns(node) : [])]
  })]
  /** Where a field stands, given the way to it: ['trip', 'destination']. */
  function at(steps, from = root, kind = undefined) {
    const [name, ...rest] = steps
    if (name === undefined) return `${from.as}.${from.of.id.column}`
    const f = from.of.byName.get(name)
    if (!rest.length || (f.kind === 'link' && rest.length === 1 && rest[0] === describe(f.to).id.name)) return `${from.as}.${f.column}`
    return at(rest, join(from, f, { kind }), kind)
  }
  /** `what` is a list of columns, or nothing for the whole object. With `always`, the offset is named even if it’s 0. */
  function select({ what, where, by, group, having, skip = 0, most = null, always = false } = {}) {
    const head = what ?? columns(root)
    return `select ${head.join(',')} from ${of.table} ${root.as}${joins.join('')}${where ? ` where ${where}` : ''}${group?.length ? ` group by ${group.join(',')}` : ''}${having ? ` having ${having}` : ''}${by?.length ? ` order by ${by.join(',')}` : ''}${skip || always ? ' offset ? rows' : ''}${most === null ? '' : ' fetch first ? rows only'}`
  }
  /** The rows of a list: the key to whom they belong comes first. */
  const members = field => { const key = `${root.as}.${of.byName.get(field.by).column}`; return `select ${key},${columns(root, field.by).join(',')} from ${of.table} ${root.as}${joins.join('')} where ${key}=?` }
  return { root, also, join, fetch, at, select, members, count: where => select({ what: [`count(${root.as}.${of.id.column})`], where }) }
}

export const insertSql = (of, { id = '?' } = {}) => { const names = of.columns.slice(1).map(f => f.column); return `insert into ${of.table} (${[...names, of.id.column].join(',')}) values (${[...names.map(() => '?'), id].join(',')})` }
const only = of => `${of.id.column}=?${of.version ? ` and ${of.version.column}=?` : ''}`
export const updateSql = of => `update ${of.table} set ${of.columns.slice(1).map(f => `${f.column}=?`).join(',')} where ${only(of)}`
export const deleteSql = of => `delete from ${of.table} where ${only(of)}`
