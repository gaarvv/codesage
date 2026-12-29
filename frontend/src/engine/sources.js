// Several files are read as one long text. This finds the way back from a line
// number to the file it's in, and remembers which files the learner wrote.
import { forget, withSides } from './compare.js'

export function createSources(files) {
  let line = 1
  const list = files.map(f => { const from = line; line += f.code.split('\n').length; return { ...f, from, to: line - 1 } })
  return {
    list,
    /** The same without its message, for a line in the middle of a sentence. */
    place(at) { const file = list.find(f => at >= f.from && at <= f.to); return file ? `${file.alone ? '' : `${file.name}, `}line ${at - file.from + 1}` : 'the start' },
    /** Where a line is, in words, and which line of which file to mark. */
    find(at) {
      const file = at && list.find(f => at >= f.from && at <= f.to)
      if (!file) return { where: '', line: null, file: null }
      if (!file.mine) return { where: `In ${file.name}, ${file.ours ? 'a file of ours' : 'which you were given'}: `, line: null, file: null }
      const line = at - file.from + 1
      return { where: file.alone ? `Line ${line}: ` : `${file.name}, line ${line}: `, line, file: file.name }
    },
  }
}

/** Code without its comments, for checks that look at how something was written. */
export const bare = code => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'])\/\/.*$/gm, '$1')

/** The checks on how well a build is organised. `look` gets all code, each file by name, the same with comments, and the files that came with the build. */
export function look(checks, files, strip = bare, came = []) {
  const byName = (list, change = x => x) => Object.fromEntries(list.map(f => [f.name, change(f.code)]))
  const [own, raw, given] = [byName(files, strip), byName(files), byName(came)]
  const all = Object.values(own).join('\n')
  return checks.filter(c => c.look).map(c => {
    const ok = c.look instanceof RegExp ? c.look.test(all) : Boolean(c.look(all, own, raw, given))
    return { name: c.name, group: c.group, ok, message: ok ? undefined : c.tip, tip: true }
  })
}

/**
 * What the page shows if the check that comes now never ends: the results so far, and
 * the reason next to the check that hangs. The page can only stop the whole engine then.
 */
export const halfway = (checks, done, now) => ({
  ok: false, message: 'Your code ran for too long, so we stopped it.', logs: [],
  tests: [
    ...done, { name: now.name, group: now.group, ok: false, message: 'This never ended, so we stopped it. Look for a loop that can’t finish. If a check above it failed too, start there.' },
    ...checks.filter(c => c !== now && !done.some(t => t.name === c.name)).map(c => ({ name: c.name, group: c.group, ok: false, waiting: true, message: 'Not checked yet.' })),
  ],
})

/**
 * Runs a build's checks one by one, but not those that only look at the code. Those for the new rule come last, and only
 * if everything under “It works” passes: before that they would fail for the
 * same reasons again. `run` checks one, and gives back its result. `beat` hears about each one before it starts.
 */
export async function inOrder(all, run, beat) {
  const out = []
  const checks = all.filter(c => !c.look)
  const isLate = c => c.group === 'rule'
  const one = async c => { beat(halfway(all, out, c)); forget(); return withSides(await run(c)) }
  for (const c of checks.filter(c => !isLate(c))) out.push(await one(c))
  const ready = out.every(t => t.ok || t.group !== 'works')
  for (const c of checks.filter(isLate)) out.push(ready ? await one(c) : { name: c.name, group: c.group, ok: false, waiting: true, message: 'Comes when everything under “It works” passes.' })
  return out
}
/** Our own files for one check: helpers for all checks of an item, or for this one, and the class that the new rule brings. */
export const extras = (level, check) => [...level.with ?? [], ...check.with ?? [], ...(check.group === 'rule' ? level.rule?.files ?? [] : [])]
export const MISFIT = 'Our new class can’t work with your code: '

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
