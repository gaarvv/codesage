import { useState } from 'react'
import { seedCollections, TABLES } from '../content/railway.js'
import { DataTable, Docs } from './Output.jsx'

/** Browse the tables or collections a level uses. */
export default function DataPeek({ tables = [], extra = {}, collections = [] }) {
  const names = [...Object.keys(extra), ...tables, ...collections]
  const [open, setOpen] = useState(names[0])
  if (!names.length) return null
  const isDocs = collections.length > 0
  const table = extra[open] ?? TABLES[open]
  return (
    <section className="peek">
      <h2>The data</h2>
      <div className="tabs" role="group" aria-label={isDocs ? 'Collections' : 'Tables'}>
        {names.map(n => <button key={n} aria-pressed={n === open} onClick={() => setOpen(n)}>{n}</button>)}
      </div>
      {isDocs ? <Docs docs={seedCollections()[open]} /> : (
        <>
          <p className="quiet">{table.about}.</p>
          {table.rows.length > 0 ? <DataTable caption={open} table={{ columns: table.columns.map(c => c[0]), rows: table.rows }} /> : <p className="quiet">This table is empty.</p>}
          <details><summary>Column types</summary><ul className="types">{table.columns.map(([n, type]) => <li key={n}><code>{n}</code> {type}</li>)}</ul></details>
        </>
      )}
    </section>
  )
}
