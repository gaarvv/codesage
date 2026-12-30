import { useState } from 'react'
import { contentsOf } from '../content/contents.js'
import { DataTable, Docs } from './Output.jsx'

/** Browse the tables or collections that a level uses. */
export default function DataPeek({ level }) {
  const [contents] = useState(() => contentsOf(level))
  const [open, setOpen] = useState(contents[0]?.name)
  if (!contents.length) return null
  const { table, docs } = contents.find(c => c.name === open)
  return (
    <section className="peek">
      <div className="tabs" role="group" aria-label={docs ? 'Collections' : 'Tables'}>
        {contents.map(({ name: n }) => <button key={n} aria-pressed={n === open} onClick={() => setOpen(n)}>{n}</button>)}
      </div>
      {docs ? <Docs docs={docs} /> : (
        <>
          <p className="quiet">{table.about}.</p>
          {table.rows.length > 0 ? <DataTable caption={open} table={{ columns: table.columns.map(c => c[0]), rows: table.rows }} /> : <p className="quiet">This table is empty.</p>}
          <details><summary>Column types</summary><ul className="types">{table.columns.map(([n, type]) => <li key={n}><code>{n}</code> {type}</li>)}</ul></details>
        </>
      )}
    </section>
  )
}
