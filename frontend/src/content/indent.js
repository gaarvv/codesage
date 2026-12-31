// Gives all code the same step, as wide as the learner likes it. The lessons are
// written with two spaces, a longer line goes on after four, and whoever types adds
// something of their own. Here every level becomes one step.

/** Whether a line is only `if (…)` or the like, and what it's about comes next. */
function isHead(line) {
  const from = /^(?:\} ?)?(?:else )?(?:if|for|while) ?\(/.exec(line)?.[0].length
  for (let i = from, open = 1; i < line.length; i++) {
    open += line[i] === '(' ? 1 : line[i] === ')' ? -1 : 0
    if (!open) return i === line.length - 1
  }
  return false
}

const width = line => /^[ \t]*/.exec(line)[0].replaceAll('\t', '    ').length

/** Without a look at the language: whatever stands further to the right than the line above is one level deeper. */
function byColumn(from = 0, level = 0) {
  const open = [from]
  return n => {
    while (open.length > 1 && n < open.at(-1)) open.pop()
    if (n > open.at(-1)) open.push(n)
    return n < from ? 0 : level + open.length - 1
  }
}

const GOES_ON = /^(?:[.?&|+*/=<%]|:(?!:)|-(?!-)|->|(?:throws|implements|extends|permits)\b)/ // A line that begins like this belongs to the one above,
const UNFINISHED = /(?:[=?&|%<]|[^+]\+|[^-]-|[^*/]\*|=>|->|\b(?:return|throw|extends|implements|throws|else))$/ // and so does the one after a line that ends like this.
const LABEL = /^(?:case\b(?!.*->).*:|default ?:$)/ // In a switch, what follows is one level deeper.
const NOTE = /\s*(?:\/\/.*|\/\*.*\*\/)$/

/** By its brackets, for Java and JavaScript. */
function byBrackets() {
  const open = [] // brackets that aren't closed yet: the level of their line, and where the statement in them began
  const base = { first: null }
  let text = null // a text over several lines: how it ends, and the levels in it
  let before = '' // the last line, without its note
  const inside = () => open.at(-1) ?? base

  function read(line, level, n) {
    let last = '' // the last sign that wasn't a space, to tell a division from a pattern
    for (let i = 0; i < line.length; i++) {
      const rest = line.slice(i)
      if (text) {
        if (line[i] === '\\') { i++; continue }
        if (rest.startsWith(text.end)) { i += text.end.length - 1; text = null; last = '"' } else if (text.end === '`' && rest.startsWith('${')) { open.push({ level, first: null, text }); text = null; i++; last = '{' }
        continue
      }
      if (rest.startsWith('//')) return
      if (rest.startsWith('/*')) { const end = line.indexOf('*/', i + 2); if (end < 0) return; i = end + 1; continue }
      if (rest.startsWith('"""')) { text = { end: '"""', at: byColumn(n, level) }; i += 2; continue }
      const sign = line[i]
      if (sign === '`') { text = { end: '`', at: byColumn(n, level) }; continue }
      if (sign === '"' || sign === "'") { while (++i < line.length && line[i] !== sign) if (line[i] === '\\') i++; last = sign; continue }
      if (sign === '/' && /^$|[(,=:[!&|?{};]/.test(last)) { const pattern = /^\/(?:\\.|\[(?:\\.|[^\]])*\]|[^/\\[])+\//.exec(rest); if (pattern) { i += pattern[0].length - 1; last = '/'; continue } }
      if (/[([{]/.test(sign)) open.push({ level, first: null })
      else if (/[)\]}]/.test(sign)) {
        const was = open.pop()
        if (was?.text) text = was.text
        if (was) level = Math.min(level, was.level) // After parameters over several lines, the body belongs to the line they began in.
      }
      if (sign.trim()) last = sign
    }
  }

  return (n, line) => {
    if (text) { const level = text.at(n); read(line, level, n); before = ''; return level }
    let level
    if (/^[)\]}]/.test(line)) level = inside().level ?? 0
    else {
      const here = inside()
      level = open.length ? here.level + 1 : 0
      if (LABEL.test(line)) Object.assign(here, { cases: true, first: null })
      else if (here.cases) level++
      if (here.first !== null && n > here.first && (GOES_ON.test(line) || UNFINISHED.test(before) || isHead(before))) level++
      else if (!LABEL.test(line)) here.first = n
    }
    read(line, level, n)
    before = line.replace(NOTE, '')
    return level
  }
}

/** Code with `step` spaces for every level. The number of lines stays the same. */
export function reindent(code, step, kind) {
  if (kind === 'docker' || kind === 'settings') return code // These have no levels.
  const levelOf = kind === 'sql' ? byColumn() : byBrackets()
  let note = null // how far in a comment over several lines stands
  return code.split('\n').map(line => {
    const text = line.trimStart()
    if (!text) return ''
    if (note !== null) {
      const out = `${note}${text.startsWith('*') ? ' ' : ''}${text}`
      if (text.includes('*/')) note = null
      return out
    }
    const pad = ' '.repeat(levelOf(width(line), text.trimEnd()) * step)
    if (/^\/\*(?!.*\*\/)/.test(text)) note = pad
    return pad + text
  }).join('\n')
}

const KINDS = { java: 'spring', js: 'node', json: 'node', sql: 'sql' }
/** The same for all files of a project. In other kinds, like YAML, white space means something. */
export const reindentFiles = (files, step) => Object.fromEntries(Object.entries(files).map(([name, code]) => { const kind = KINDS[name.split('.').at(-1)]; return [name, kind ? reindent(code, step, kind) : code] }))
/** The language of what a learner writes here. In a Spring Boot course, that can be a script for the database. */
export const writes = item => (/\.sql$/.test(item.file) ? 'sql' : /(^|\/)Dockerfile$/.test(item.file) ? 'docker' : /\.properties$/.test(item.file) ? 'settings' : item.kind)
/** A lesson, a build or a task with everything the learner begins with, or could have written, in this step. */
export function inStep(item, step) {
  if (['traffic', 'interview'].includes(item.kind)) return item
  const all = v => (typeof v === 'string' ? reindent(v, step, writes(item)) : v && reindentFiles(v, step))
  return { ...item, ...Object.fromEntries(['starter', 'solution', 'before', 'adds'].filter(k => item[k]).map(k => [k, all(item[k])])) }
}
