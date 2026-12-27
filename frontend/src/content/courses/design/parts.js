// What the modules of the system design course share: code in two languages,
// and short ways to write its checks.
import { readClasses } from '../../../diagram/read.js'
import { either } from '../../language.js'

const trimmed = text => `${text.replace(/^\n/, '').trimEnd()}\n`
/** The same code in Java and in JavaScript. */
export const code = (java, js) => either(trimmed(java), trimmed(js))
/** A file that both languages have: file('Ticket.java ticket.js', `…`, `…`). */
export const file = (names, java, js, more) => ({ name: either(...names.split(' ')), code: code(java, js), ...more })

const MARK = /[ \t]*‹([\d,]+)›$/
/**
 * An example with its picture. A line that ends with ‹2› lights up in step 2 of the
 * picture, so nobody has to count lines: `draw` gets a function that knows them.
 */
export function lit(java, js, draw) {
  const read = text => {
    const at = {}
    const lines = trimmed(text).trimEnd().split('\n').map((line, i) => {
      for (const step of MARK.exec(line)?.[1].split(',') ?? []) (at[step] ??= []).push(i + 1)
      return line.replace(MARK, '')
    })
    return { example: lines.join('\n'), at }
  }
  const [a, b] = [read(java), read(js)]
  return { example: either(a.example, b.example), visual: draw(step => either(a.at[step] ?? [], b.at[step] ?? [])) }
}

/** A check with a body of its own. It works with the learner's objects through `make`, see engine/objects.js. */
export const check = (name, run, more) => ({ name, run, ...more })
/** A check on how the classes are connected. `look` gets the same model that the drawing is made from. */
export const drawn = (name, look, tip) => ({
  name, tip,
  look: (all, own, raw, given) => look(readClasses({ ...given, ...raw }, Object.keys(own).some(f => f.endsWith('.java')) ? 'java' : 'js') ?? { classes: [], links: [] }, all, own),
})
/** Counts towards “It’s well organised”, for checks that have to run the code. */
export const neat = (...checks) => checks.map(c => ({ ...c, group: 'tidy' }))

/** The text of one class, from its head to its last brace. */
export function bodyOf(all, name) {
  const at = all.search(new RegExp(`\\b(class|record)\\s+${name}\\b`))
  if (at < 0) return ''
  let depth = 0
  for (let i = all.indexOf('{', at); i >= 0 && i < all.length; i++) {
    if (all[i] === '{') depth++
    if (all[i] === '}' && --depth === 0) return all.slice(at, i + 1)
  }
  return all.slice(at)
}
