/**
 * Where each row stands in each frame. Rows that aren't in a frame still need a
 * place, so they can slide in from (or away to) somewhere sensible.
 */
export function layRows(frames) {
  const keys = [...new Set(frames.flatMap(f => f.rows.map(r => r.key)))]
  const index = (f, key) => f.rows.findIndex(r => r.key === key)
  return keys.map(key => {
    let last = null
    const places = frames.map((f, i) => {
      const at = index(f, key)
      if (at >= 0) { last = { at, row: f.rows[at] }; return { ...last, shown: true } }
      const target = f.into?.[key]
      if (target !== undefined && last) return { at: index(f, target), row: last.row, shown: false }
      if (last) return { ...last, shown: false }
      const arrival = frames.slice(i).find(x => index(x, key) >= 0)
      const row = arrival.rows[index(arrival, key)]
      return { at: row.from !== undefined ? Math.max(0, index(f, row.from)) : index(arrival, key), row, shown: false }
    })
    return { key, places }
  })
}
