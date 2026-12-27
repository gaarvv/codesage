// The system design course exists in two languages. Whatever differs between
// them is written as either(java, js), and turned into one language before a
// page or an engine sees it.

export const LANGUAGES = [
  { id: 'java', name: 'Java', kind: 'spring', ending: '.java' },
  { id: 'js', name: 'JavaScript', kind: 'node', ending: '.js' },
]
export const languageById = id => LANGUAGES.find(l => l.id === id)

class Either { constructor(java, js) { this.java = java; this.js = js } }

/** A value that depends on the language. In a list, a side that's undefined is left out. */
export const either = (java, js) => new Either(java, js)

/** Changes a value that may depend on the language. */
export const each = (value, change) => (value instanceof Either ? either(change(value.java), change(value.js)) : change(value))

/** A sentence in which some words depend on the language: text`Write ${either('A.java', 'a.js')}.` */
export function text(parts, ...values) {
  const write = side => parts.reduce((all, part, i) => all + (values[i - 1] instanceof Either ? values[i - 1][side] : values[i - 1]) + part)
  return either(write('java'), write('js'))
}

const simple = v => v !== null && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype)

const known = Object.fromEntries(LANGUAGES.map(l => [l.id, new WeakMap()]))
function translate(v, language) {
  if (v instanceof Either) return translate(v[language.id], language)
  if (!simple(v)) return v
  const seen = known[language.id]
  if (seen.has(v)) return seen.get(v)
  const out = Array.isArray(v)
    ? v.filter(x => !(x instanceof Either) || x[language.id] !== undefined).map(x => translate(x, language))
    : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, translate(x, language)]))
  if (v.kind === 'design') Object.assign(out, { kind: language.kind, language: language.id })
  seen.set(v, out)
  return out
}

/** A stop, build or test in one language. Always the same object, so React sees no change. Other courses stay as they are. */
export const inLanguage = (item, language) => (item?.kind === 'design' ? translate(item, languageById(language)) : item)
/** A whole course, as joinCourse makes it, in one language. */
export const speakIn = (items, language) => new Map([...items].map(([id, item]) => [id, inLanguage(item, language)]))
