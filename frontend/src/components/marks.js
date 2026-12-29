// What differs between two outputs, so that nobody has to search for it.

/** Which lines of `a` are in `b` too, in the same order. The same for `b`. */
function shared(a, b) {
  const n = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) n[i][j] = a[i] === b[j] ? n[i + 1][j + 1] + 1 : Math.max(n[i + 1][j], n[i][j + 1])
  const inA = a.map(() => false), inB = b.map(() => false)
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { inA[i++] = true; inB[j++] = true } else if (n[i + 1][j] >= n[i][j + 1]) i++
    else j++
  }
  return [inA, inB]
}

const PIECES = /[\p{L}\p{N}_]+|[^\p{L}\p{N}_]/gu
/** Two lines, word by word. If hardly a word is the same, all of it is marked. */
function words(a, b) {
  const x = a.match(PIECES) ?? [], y = b.match(PIECES) ?? []
  const known = shared(x, y)
  const kept = x.filter((w, i) => known[0][i] && WORD.test(w)).length
  if (!kept || kept * 4 < Math.min(...[x, y].map(l => l.filter(w => WORD.test(w)).length))) return middle(a, b)
  return [x, y].map((list, side) => {
    const out = []
    const differs = i => !known[side][i]
    // A space between two marked words is marked too.
    list.forEach((w, i) => { const off = differs(i) || (w === ' ' && i > 0 && i < list.length - 1 && differs(i - 1) && differs(i + 1)); if (out.length && Boolean(out.at(-1)[1]) === off) out.at(-1)[0] += w; else out.push(off ? [w, true] : [w]) })
    return out
  })
}

const WORD = /[\p{L}\p{N}_]/u
/** Two lines that say nearly the same: only the part in the middle differs. Words and numbers stay in one piece. */
function middle(a, b) {
  let from = 0, end = 0
  while (from < Math.min(a.length, b.length) && a[from] === b[from]) from++
  while (from > 0 && WORD.test(a[from - 1]) && (WORD.test(a[from] ?? '') || WORD.test(b[from] ?? ''))) from--
  while (end < Math.min(a.length, b.length) - from && a.at(-1 - end) === b.at(-1 - end)) end++
  while (end > 0 && WORD.test(a.at(-end)) && (WORD.test(a.at(-1 - end) ?? '') || WORD.test(b.at(-1 - end) ?? ''))) end--
  return [a, b].map(text => [[text.slice(0, from)], [text.slice(from, text.length - end), true], [text.slice(text.length - end)]].filter(([t]) => t))
}

/** Both texts in pieces: [text] is the same on the other side, and [text, true] isn't. */
export function marks(got, expected) {
  if (got === expected) return [[[got]], [[expected]]]
  const a = got.split('\n'), b = expected.split('\n')
  const [inA, inB] = shared(a, b)
  const offA = a.filter((_, i) => !inA[i]), offB = b.filter((_, i) => !inB[i])
  // One line against one: say where in the line it is.
  const near = offA.length === 1 && offB.length === 1 ? words(offA[0], offB[0]) : null
  return [[a, inA, 0], [b, inB, 1]].map(([lines, known, side]) => lines.flatMap((line, i) => {
    const pieces = known[i] ? [[line]] : near ? near[side] : [[line, true]]
    return i < lines.length - 1 ? [...pieces, ['\n']] : pieces
  }))
}

/** Which rows of a table the other one doesn't have. If they only stand in another order: those in a wrong place. */
export function offRows(rows, other) {
  const left = other.map(r => JSON.stringify(r))
  const found = rows.map(r => { const at = left.indexOf(JSON.stringify(r)); if (at < 0) return true; left.splice(at, 1); return false })
  if (found.some(Boolean) || left.length) return found
  return rows.map((r, i) => JSON.stringify(r) !== JSON.stringify(other[i]))
}
