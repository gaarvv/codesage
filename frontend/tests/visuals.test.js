import { describe, expect, it } from 'vitest'
import { layRows } from '../src/components/rows.js'
import { LINES } from '../src/content/lines.js'
import { loadCourse } from '../src/content/load.js'
import { seedCollections, TABLES } from '../src/content/railway.js'
import { VISUALS } from '../src/content/visuals.js'
import * as sql from '../src/engine/sqlEngine.js'
import * as mongo from '../src/engine/mongoEngine.js'

// Pictures live in visuals.js, or with the lesson itself. courses/check.js checks the pictures of
// the Node.js and Spring lessons, which are mostly drawings. The ones of the databases show real results.
const pictureOf = l => l.visual ?? VISUALS[l.id]
const ALL_LEVELS = (await Promise.all(LINES.map(l => loadCourse(l.id)))).flatMap(c => [...c.values()]).filter(l => VISUALS[l.id] || (l.visual && ['sql', 'mongo'].includes(l.kind)))

const plain = v => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : x)))
/** What the last picture shows, in the shape a query result has. */
const shown = v => {
  const { cols, rows } = v.frames.at(-1)
  return rows.map(r => cols.filter(c => r[c] !== undefined).map(c => r[c]))
}

describe('explainers', () => {
  it.each(ALL_LEVELS.map(l => [l.id, l]))('%s points at real lines of its example', (id, level) => {
    const visual = pictureOf(level)
    const code = level.example.split('\n')
    expect(visual.frames.length).toBeGreaterThan(2)
    for (const f of visual.frames) {
      expect(f.say.length, f.say).toBeLessThan(160)
      for (const n of f.on) expect(code[n - 1]?.trim(), `line ${n}`).toBeTruthy()
      if (visual.kind === 'flow') expect(f.at).toBeLessThan(visual.stations.length)
      if (visual.kind === 'table') expect(new Set(f.rows.map(r => r.key)).size).toBe(f.rows.length)
    }
  })
  it('gives every row a place in every frame', () => {
    for (const v of ALL_LEVELS.map(pictureOf).filter(x => x.kind === 'table')) {
      for (const { key, places } of layRows(v.frames)) for (const p of places) expect(p.at, String(key)).toBeGreaterThanOrEqual(0)
    }
  })

  // The last picture has to match what the example really returns. Where an
  // explainer shows only some rows, the example runs against just those.
  const tables = ALL_LEVELS.filter(l => pictureOf(l).kind === 'table' && !pictureOf(l).loose)
  it.each(tables.filter(l => l.kind === 'sql').map(l => [l.id, l]))('%s ends with what Postgres returns', async (id, level) => {
    const visual = pictureOf(level)
    const only = Object.entries(visual.only ?? {}).map(([t, ids]) => `ALTER TABLE ${t} DISABLE TRIGGER ALL; DELETE FROM ${t} WHERE id NOT IN (${ids}); ALTER TABLE ${t} ENABLE TRIGGER ALL;`).join(' ')
    const setup = [id === 'pg-3' ? "CREATE TABLE settings (key text primary key, value text); INSERT INTO settings VALUES ('theme','light'), ('language','en');" : level.setup, only].filter(Boolean).join(' ')
    const check = visual.check ?? (id === 'pg-3' ? 'SELECT key, value FROM settings' : '')
    const { table, error } = await sql.run({ level, setup, code: `${level.example.trim().replace(/;?$/, ';')} ${check}` })
    expect(error).toBeUndefined()
    const rows = plain(table.rows)
    // An ORDER BY inside brackets sorts a window or a list, not the result.
    let outside = level.example
    while (/\([^()]*\)/.test(outside)) outside = outside.replace(/\([^()]*\)/g, '')
    const sort = list => (/ORDER BY/.test(outside) ? list : [...list].map(r => JSON.stringify(r)).sort())
    expect(sort(plain(shown(visual)))).toEqual(sort(rows))
  })
  it.each(tables.filter(l => l.kind === 'mongo').map(l => [l.id, l]))('%s ends with what MongoDB returns', async (id, level) => {
    const visual = pictureOf(level)
    const { cols, rows } = visual.frames.at(-1)
    const only = Object.entries(visual.only ?? {}).map(([c, ids]) => `db.${c}.deleteMany({ _id: { $nin: [${ids}] } });\n`).join('')
    const { docs, error } = await mongo.run({ level, code: `${only}${level.example}${visual.check ? `\n;${visual.check}` : ''}` })
    expect(error).toBeUndefined()
    const pick = d => JSON.stringify(cols.map(c => d[c] ?? null))
    const sort = list => (/sort/.test(level.example) ? list : [...list].sort())
    expect(sort(rows.map(pick))).toEqual(sort(docs.map(pick)))
  })
  it('uses the real railway for the examples that show it', () => {
    expect(VISUALS['sql-1'].frames[0].rows).toHaveLength(TABLES.trains.rows.length)
    expect(VISUALS['mongo-1'].frames[0].rows).toHaveLength(seedCollections().passengers.length)
  })
})
