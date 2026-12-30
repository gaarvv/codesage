import { seedCollections, TABLES } from './railway.js'

/** The tables or collections that a level uses, as [{ name, table }] or [{ name, docs }]. `data` holds collections that only this level has. */
export function contentsOf({ tables = [], extraTables = {}, collections = [], data }) {
  const own = typeof data === 'function' ? data() : data ?? {}
  const names = [...new Set([...Object.keys(extraTables), ...tables, ...Object.keys(own), ...collections])]
  if (collections.length || data !== undefined) { const seeds = seedCollections(); return names.map(name => ({ name, docs: own[name] ?? seeds[name] })) }
  return names.map(name => ({ name, table: extraTables[name] ?? TABLES[name] }))
}
