// Turns any lesson into one with tiles. What the learner was given stays where it is, and
// what they would have to write is cut into pieces, with a gap for each of them.
import { indent } from '../engine/sources.js'
import { reindent, writes } from './indent.js'

/** Tiles in one lesson. With more than this, you'd be searching instead of thinking. */
const MOST = 12
const FEWEST = 4
const FEWEST_WORDS = 3

/** Solutions to queries are stored on one line. This breaks them up for reading. */
export function pretty({ solution, kind, mode, joiner }) {
  if (joiner === '\n') return indent(solution)
  if (kind === 'spring' || solution.includes('\n')) return solution
  if (kind === 'sql') return solution.replace(/ ,/g, ',').replace(/ (FROM|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|JOIN|LEFT JOIN|SET|VALUES|ON CONFLICT|DO UPDATE|RETURNING)(?= )/g, '\n$1').replace(/\nLEFT\n?JOIN/g, '\nLEFT JOIN').replace(/LEFT\nJOIN/g, 'LEFT JOIN').replace(/UPDATE\nSET/g, 'UPDATE SET').replace(/; /g, ';\n\n')
  if (kind === 'mongo') return mode === 'build' ? solution.replaceAll(' .', '.').replace('( ', '(').replace(' )', ')') : solution.replace(/\[\{/g, '[\n  {').replace(/\}, \{ \$/g, '},\n  { $').replace(/\}\]\)$/, '}\n])')
  return solution.replace(/([;{]) (?=(const|return|if|app|res|await|tickets|console|try|constructor|this|super|arrive)\b)/g, (_, c) => `${c === ';' ? '' : c}\n  `).replace(/ \}\n/g, '\n}\n')
}

/** For each item of `b`, whether it's also in `a`, in the same order. */
function shared(a, b) {
  const best = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
  const out = b.map(() => false)
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { out[j] = true; i++; j++ } else if (best[i + 1][j] >= best[i][j + 1]) i++
    else j++
  }
  return out
}

const TOKENS = /(--[^\n]*|\/\/[^\n]*)|('(?:[^'\\\n]|\\.|'')*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|\/\^[^/\n]+\/\w*)|((?:\$\$|[$#@])?[\p{L}\d_$]+(?:\.[\p{L}_$#][\p{L}\d_$]*)*)|(=>|->>|->|::|@@|\|\||&&|===|!==|==|!=|<>|<=|>=|\+=|-=|\+\+|--|\.\.\.|\?\?|[^\s])/gu
/** Notes, texts, words and signs, each with the white space before it. */
export function tokens(code) {
  const out = []
  let end = 0
  for (const m of code.matchAll(TOKENS)) {
    out.push({ text: m[0], gap: code.slice(end, m.index), kind: m[1] ? 'note' : m[2] ? 'string' : m[3] ? 'word' : 'sign' })
    end = m.index + m[0].length
  }
  return out
}

const PHRASES = ['GROUP BY', 'ORDER BY', 'PARTITION BY', 'LEFT JOIN', 'NOT NULL', 'IS NULL', 'IS NOT NULL', 'NOT EXISTS', 'ON CONFLICT', 'DO UPDATE SET', 'DO UPDATE', 'UNION ALL', 'PRIMARY KEY', 'INSERT INTO', 'DELETE FROM', 'ADD COLUMN', 'ADD CONSTRAINT', 'ALTER COLUMN', 'ALTER TABLE', 'CREATE INDEX', 'CREATE TABLE', 'FOR UPDATE', 'ON DELETE CASCADE', 'SET NOT NULL']
const STARTS = /^(SELECT|FROM|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|JOIN|LEFT JOIN|SET|VALUES|RETURNING|UNION( ALL)?|INSERT INTO|UPDATE|DELETE FROM|ON CONFLICT|DO UPDATE( SET)?|WHEN|ELSE|END|return|const|let|if|throw|await)\b/
const open = /[([{]$/, close = /^[)\]}]/

/** How much it would hurt to put these two on one tile. */
function apart(a, b) {
  const size = (a.length + b.length) / 14
  if (STARTS.test(b)) return 6 + size
  if (/[,;]$/.test(a)) return 4 + size
  if (/^(AND|OR|&&|\|\||\?|=>)/.test(b)) return 3.5 + size
  if (/^\./.test(b)) return 3 + size
  if (open.test(a) || close.test(b) || b === '{') return 0.8 + size
  if (/^(=|<|>|<=|>=|<>|\+|-|\*|\/|::|->|->>|@@|===|!==|\+=|-=|AS|IN|BETWEEN)$/.test(a) || /:$/.test(a)) return 1 + size
  return 2 + size
}

/** Joins the two neighbours that belong together most, until there are few enough. `parts` is a list of runs of pieces. */
function shrink(runs, most, cost, join) {
  let count = runs.reduce((n, r) => n + r.length, 0)
  while (count > most) {
    let best = null
    runs.forEach(run => run.forEach((piece, i) => {
      if (i === run.length - 1) return
      const c = cost(piece.text, run[i + 1].text)
      if (!best || c < best.c) best = { run, i, c }
    }))
    if (!best) return
    best.run.splice(best.i, 2, join(best.run[best.i], best.run[best.i + 1]))
    count--
  }
}

const glueWords = (a, b) => ({ text: a.text + b.gap + b.text, gap: a.gap })

const TIED_AFTER = /^([([)\]}.<>]|::|->>?|\+\+)$/ // These stay with what's before them,
const TIED_BEFORE = /([([{.!#<]|\.\.\.|::|->>?|-)$/ // and these with what follows, if there's no space.
/** Signs stay with the word they belong to, and GROUP BY is one word. */
function words(list) {
  const out = []
  for (const t of list) {
    const last = out.at(-1)
    const phrase = last && `${last.text} ${t.text}`
    if (last && (/^([,;:]|=>)$/.test(t.text) || (t.gap === '' && (TIED_AFTER.test(t.text) || TIED_BEFORE.test(last.text))))) out[out.length - 1] = glueWords(last, t)
    else if (last && PHRASES.some(p => `${p} `.startsWith(`${phrase.replace(/^\W+/, '')} `))) out[out.length - 1] = { text: phrase, gap: last.gap }
    else out.push({ text: t.text, gap: t.gap })
  }
  // A bracket on its own is no tile. It goes with what's inside, or with the function it opens.
  for (let i = out.length - 1; i >= 0; i--) {
    const alone = /^[([{]+$/.test(out[i].text) ? (/(\)|=>)$/.test(out[i - 1]?.text) ? -1 : 1) : /^[)\]}\s]+[,;]?$/.test(out[i].text) ? -1 : 0
    const from = Math.min(i, i + alone)
    if (alone && out[i + alone]) out.splice(from, 2, glueWords(out[from], out[from + 1]))
  }
  return out
}

/** Puts runs together that are both given, or both not. */
const join = runs => runs.reduce((out, r) => { if (out.at(-1)?.given === r.given) out.at(-1).items.push(...r.items); else out.push({ ...r, items: [...r.items] }); return out }, [])

/** One long text, some of it given. Returns parts: { text } or { tile }. */
function byWords(list, given) {
  // A lonely bracket between two gaps is no help to anybody, and neither is a gap for nothing but brackets.
  const runs = join(list.map((t, i) => ({ given: Boolean(given[i]), items: [t] })))
  for (let i = 1; i < runs.length - 1; i++) if (runs[i].given && runs[i].items.every(t => t.kind === 'sign' || /^(AS|AND|OR|ON|IN|BY)$/.test(t.text))) runs[i].given = false
  const merged = join(join(runs).map(r => (r.items.every(t => /^[)\]},;]$/.test(t.text)) ? { ...r, given: true } : r)))
  // A comma goes with what stands before it.
  for (let i = 1; i < merged.length; i++) while (merged[i].items.length > 1 && /^[,;:]$/.test(merged[i].items[0].text)) merged[i - 1].items.push(merged[i].items.shift())
  const gaps = merged.filter(r => !r.given).map(r => (r.pieces = words(r.items)))
  shrink(gaps, MOST, apart, glueWords)
  return merged.flatMap(r => (r.given ? [{ text: r.items.map(t => t.gap + t.text).join('') }] : r.pieces.flatMap(p => [...(p.gap ? [{ text: p.gap }] : []), { tile: p.text }])))
}

const CLOSERS = /^[)\]};,\s]*$/
const trimmed = code => code.split('\n').map(l => l.trim())
const stepIn = line => line.length - line.trimStart().length

/** Whole lines. Long answers get tiles of several lines. */
function byLines(lines, given) {
  const parts = [] // { text } for a given line, { run } for what comes between two of them
  lines.forEach((line, i) => {
    if (given[i] || CLOSERS.test(line)) parts.push({ text: line })
    else if (parts.at(-1)?.run) parts.at(-1).run.push({ text: line })
    else parts.push({ run: [{ text: line }] })
  })
  const runs = parts.filter(p => p.run).map(p => p.run)
  const size = s => s.split('\n').length
  shrink(runs, MOST, (a, b) => size(a) + size(b) + (a.length + b.length) / 100 - (/[{(]$/.test(a) ? 0.8 : 0), (a, b) => ({ text: `${a.text}\n${b.text}` }))
  // Too many separate places: the shortest are filled in already.
  const single = parts.filter(p => p.run).sort((a, b) => a.run[0].text.trim().length - b.run[0].text.trim().length)
  for (let extra = runs.reduce((n, r) => n + r.length, 0) - MOST; extra > 0; extra--) { const p = single.shift(); p.text = p.run.map(r => r.text).join('\n'); delete p.run }
  return parts.flatMap(p => (p.run ?? [null]).map(piece => {
    if (!piece) return [{ text: p.text }]
    const all = piece.text.split('\n')
    const by = Math.min(...all.filter(l => l.trim()).map(stepIn))
    return [{ text: ' '.repeat(by) }, { tile: all.map(l => l.slice(by)).join('\n') }]
  })).flatMap((line, i) => (i ? [{ text: '\n' }, ...line] : line))
}

const count = parts => parts.filter(p => p.tile !== undefined).length
const tidy = parts => parts.reduce((out, p) => { if (p.tile === undefined && out.at(-1)?.text !== undefined && out.at(-1).tile === undefined) out[out.length - 1] = { text: out.at(-1).text + p.text }; else out.push(p); return out }, [])

/**
 * A lesson as tiles: `parts` is the code, as pieces of { text } that are given and { gap: n },
 * and `tiles` has the right one for gap n at place n. After those come a few that belong nowhere.
 * `whole` says that every tile is a line of code, or several, and not a word. With a `step`, every level goes in by so many spaces.
 */
export function gapsFor(level, step) {
  const nice = pretty(level).replace(/\n+$/, '')
  const code = step ? reindent(nice, step, writes(level)) : nice
  const starter = level.starter ?? ''
  const lines = code.split('\n')
  const old = trimmed(starter)
  const given = shared(old, trimmed(code))
  const fresh = lines.filter((l, i) => !given[i] && !CLOSERS.test(l)).length
  let parts
  let whole = false // whether every tile is a line or more
  const inLines = keep => { whole = true; parts = byLines(lines, keep) }
  if (lines.length > 3 && level.kind !== 'mongo' && (level.kind !== 'sql' || level.solution.includes('\n')) && fresh >= FEWEST) inLines(given)
  else {
    const all = tokens(code)
    const start = tokens(starter).filter(t => t.kind !== 'note')
    if (level.solution.includes('\n') && level.kind !== 'mongo' && level.kind !== 'sql') {
      // A long file with one or two new lines: those are cut into words.
      let line = 0
      parts = byWords(all, all.map(t => given[line += t.gap.split('\n').length - 1]))
      if (count(parts) < FEWEST_WORDS) inLines(lines.map(l => /^(class|record|module\.exports|const .*require\()/.test(l.trim())))
    } else {
      parts = byWords(all, shared(start.map(t => t.text), all.map(t => t.text)))
      if (count(parts) < FEWEST_WORDS) parts = byWords(all, [])
    }
  }
  const tiles = []
  const out = tidy(parts).map(p => (p.tile === undefined ? p : { gap: tiles.push(p.tile) - 1 }))
  // The lines that had to change make good wrong answers.
  const now = trimmed(code)
  const wrong = level.kind === 'sql' || level.kind === 'mongo' ? [] : [...new Set(old)].filter(l => l.length > 6 && !CLOSERS.test(l) && !/^(\/\/|\/\*|\*|@)/.test(l) && !/[{(,]$/.test(l) && !now.includes(l))
  return { parts: out, tiles: [...tiles, ...wrong.slice(0, 2)], gaps: tiles.length, whole }
}

/** The code with these tiles in its gaps, and where each of its parts starts. `placed` has the number of a tile for each gap. */
export function layGaps({ parts, tiles, whole }, placed) {
  let code = ''
  const starts = parts.map(p => {
    if (p.gap === undefined) { code += p.text; return code.length - p.text.length }
    const tile = tiles[placed[p.gap]] ?? ''
    if (/[\p{L}\d_$'"`]$/u.test(code) && /^[\p{L}\d_$'"`]/u.test(tile)) code += ' '
    const start = code.length
    // The other lines of a tile start below its first one.
    code += whole ? tile.replaceAll('\n', `\n${' '.repeat(start - code.lastIndexOf('\n') - 1)}`) : tile
    return start
  })
  return { code, starts }
}
export const fillGaps = (gaps, placed) => layGaps(gaps, placed).code

/** What's where after a tile was dropped. `from` is the gap it was in, if any. Dropped outside, `gap` is null and the tile is free again. */
export function dropTile(placed, tile, from, gap) {
  const now = { ...placed }
  if (from !== undefined) delete now[from]
  if (gap === null) return now
  // Two tiles in the code change places.
  if (from !== undefined && from !== gap && placed[gap] !== undefined) now[from] = placed[gap]
  now[gap] = tile
  return now
}

/** The same for tiles in a row: `spot` is the place in the row that it was dropped before. */
export function dropInRow(picked, tile, spot) {
  const rest = picked.filter(t => t !== tile)
  if (spot === null) return rest
  const at = picked.indexOf(tile)
  rest.splice(spot - (at >= 0 && at < spot ? 1 : 0), 0, tile)
  return rest
}
