// Compares what the learner produced with what the model solution produced.

export function normalise(v) {
  if (v === undefined || v === null) return null
  if (typeof v === 'bigint') return Number(v)
  if (typeof v === 'number') return Math.round(v * 1e6) / 1e6
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.map(normalise)
  if (typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, normalise(v[k])]))
  }
  return v
}

// Postgres sends exact numerics as text ("42.50"), so read those as numbers.
const cell = v => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? normalise(Number(v)) : normalise(v))
const key = v => JSON.stringify(v)
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Tables are { columns: string[], rows: any[][] }. Returns { ok, message }. */
export function compareTables(actual, expected, ordered) {
  if (!actual) return { ok: false, message: 'That ran, but it returned no rows to check. Finish with a query that returns a result.' }
  if (actual.columns.length !== expected.columns.length) {
    return { ok: false, message: `Expected ${plural(expected.columns.length, 'column')} (${expected.columns.join(', ')}), but got ${actual.columns.length}.` }
  }
  if (actual.rows.length !== expected.rows.length) {
    return { ok: false, message: `Expected ${plural(expected.rows.length, 'row')}, but got ${actual.rows.length}.` }
  }
  const a = actual.rows.map(r => key(r.map(cell)))
  const e = expected.rows.map(r => key(r.map(cell)))
  if (a.every((row, i) => row === e[i])) return { ok: true }
  if (key([...a].sort()) === key([...e].sort())) {
    return ordered
      ? { ok: false, message: 'Right rows, wrong order. Check your sort.' }
      : { ok: true }
  }
  const sameCells = r => key([...r.map(cell)].map(key).sort())
  if (key(actual.rows.map(sameCells).sort()) === key(expected.rows.map(sameCells).sort())) {
    return { ok: false, message: `Right values, but the columns are in a different order. Expected: ${expected.columns.join(', ')}.` }
  }
  const at = a.findIndex(row => !e.includes(row))
  return { ok: false, message: `The shape is right, but some values differ${at >= 0 ? `. First mismatch: row ${at + 1}` : ''}. Compare your result with the expected one.` }
}

/** Mongo results: a list of documents, one document, or a plain value. */
export function compareDocs(actual, expected, ordered) {
  if (actual === undefined) return { ok: false, message: 'That ran, but returned nothing to check. Make the query the last line.' }
  const a = normalise(actual)
  const e = normalise(expected)
  if (key(a) === key(e)) return { ok: true }
  if (Array.isArray(e) && !Array.isArray(a)) return { ok: false, message: 'Expected a list of documents, but got a single value.' }
  if (!Array.isArray(e)) return { ok: false, message: 'That isn’t the expected document yet. Compare the two results.' }
  if (a.length !== e.length) return { ok: false, message: `Expected ${plural(e.length, 'document')}, but got ${a.length}.` }
  if (key(a.map(key).sort()) === key(e.map(key).sort())) {
    return ordered ? { ok: false, message: 'Right documents, wrong order. Check your sort.' } : { ok: true }
  }
  const fields = docs => new Set(docs.flatMap(d => (d && typeof d === 'object' ? Object.keys(d) : [])))
  const extra = [...fields(a)].filter(f => !fields(e).has(f))
  const missing = [...fields(e)].filter(f => !fields(a).has(f))
  if (missing.length) return { ok: false, message: `Your documents are missing: ${missing.join(', ')}.` }
  if (extra.length) return { ok: false, message: `Your documents have fields that weren’t asked for: ${extra.join(', ')}.` }
  return { ok: false, message: 'The fields are right, but some values differ. Compare the two results.' }
}

/** Rules about how a task is solved, e.g. "use a CTE". Comments don't count. */
export function checkRules(code, rules = []) {
  const bare = code.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
  const broken = rules.find(r => !r.test.test(bare))
  return broken ? { ok: false, message: broken.message } : { ok: true }
}
