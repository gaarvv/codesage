import { useState } from 'react'
import { seedCollections, TABLES } from '../content/railway.js'
import { DataTable, Docs } from './Output.jsx'

/** Browse the tables or collections a level uses. `data` holds collections that only this level has. */
export default function DataPeek({ tables = [], extra = {}, collections = [], data }) {
  const [own] = useState(() => (typeof data === 'function' ? data() : data ?? {}))
  const names = [...new Set([...Object.keys(extra), ...tables, ...Object.keys(own), ...collections])]
  const [open, setOpen] = useState(names[0])
  if (!names.length) return null
  const isDocs = collections.length > 0 || data !== undefined
  const table = extra[open] ?? TABLES[open]
  return (
    <section className="peek">
      <div className="tabs" role="group" aria-label={isDocs ? 'Collections' : 'Tables'}>
        {names.map(n => <button key={n} aria-pressed={n === open} onClick={() => setOpen(n)}>{n}</button>)}
      </div>
      {isDocs ? <Docs docs={own[open] ?? seedCollections()[open]} /> : (
        <>
          <p className="quiet">{table.about}.</p>
          {table.rows.length > 0 ? <DataTable caption={open} table={{ columns: table.columns.map(c => c[0]), rows: table.rows }} /> : <p className="quiet">This table is empty.</p>}
          <details><summary>Column types</summary><ul className="types">{table.columns.map(([n, type]) => <li key={n}><code>{n}</code> {type}</li>)}</ul></details>
        </>
      )}
    </section>
  )
}
