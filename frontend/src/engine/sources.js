// Several files are read as one long text. This finds the way back from a line
// number to the file it's in, and remembers which files the learner wrote.
export function createSources(files) {
  let line = 1
  const list = files.map(f => { const from = line; line += f.code.split('\n').length; return { ...f, from, to: line - 1 } })
  return {
    list,
    /** Where a line is, in words, and which line of which file to mark. */
    find(at) {
      const file = at && list.find(f => at >= f.from && at <= f.to)
      if (!file) return { where: '', line: null, file: null }
      if (!file.mine) return { where: `In ${file.name}, which you were given: `, line: null, file: null }
      const line = at - file.from + 1
      return { where: file.alone ? `Line ${line}: ` : `${file.name}, line ${line}: `, line, file: file.name }
    },
  }
}

/** Code without its comments, for checks that look at how something was written. */
export const bare = code => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'])\/\/.*$/gm, '$1')

/** The checks on how well a build is organised. `look` gets all code, each file by name, and the same with comments. */
export function look(checks, files, strip = bare) {
  const own = Object.fromEntries(files.map(f => [f.name, strip(f.code)]))
  const raw = Object.fromEntries(files.map(f => [f.name, f.code]))
  const all = Object.values(own).join('\n')
  return checks.filter(c => c.look).map(c => {
    const ok = c.look instanceof RegExp ? c.look.test(all) : Boolean(c.look(all, own, raw))
    return { name: c.name, group: c.group, ok, message: ok ? undefined : c.tip }
  })
}

/**
 * The files with a planted mistake in them. `swap` holds the files to replace,
 * or is a function that puts a mistake into the learner's own code.
 */
export function planted(swap, files) {
  const own = Object.fromEntries(files.map(f => [f.name, f.code]))
  const other = typeof swap === 'function' ? swap(own) : swap ?? {}
  return files.map(f => (f.name in other ? { ...f, code: other[f.name] } : f))
}

/** Indents code by its braces, for solutions that are kept as a list of tiles. */
export function indent(code) {
  let depth = 0
  return code.split('\n').map(line => {
    const text = line.trim()
    if (/^[}\])]/.test(text)) depth = Math.max(0, depth - 1)
    const out = '  '.repeat(depth) + text
    if (/[{[(]$/.test(text)) depth++
    return out
  }).join('\n')
}
