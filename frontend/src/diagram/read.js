// Finds the classes in the learner's code, and what connects them, so that they
// can be drawn while the code is being typed.
import { parser } from '@lezer/javascript'
import { parse } from '../engine/java/parser.js'

/** Containers whose contents count as "many". */
const MANY = new Set(['List', 'ArrayList', 'LinkedList', 'Set', 'HashSet', 'TreeSet', 'LinkedHashSet', 'Map', 'HashMap', 'TreeMap', 'LinkedHashMap', 'EnumMap', 'ConcurrentHashMap', 'ConcurrentMap', 'Collection', 'Deque', 'ArrayDeque', 'Queue', 'PriorityQueue', 'CopyOnWriteArrayList', 'Stream', 'Iterable'])
/** Classes that only connect the others with the web. They stay out of the drawing, with everything inside them. */
const WEB = new Set(['RestController', 'Controller', 'RestControllerAdvice', 'SpringBootApplication', 'Configuration'])
const isWeb = c => Boolean(c) && (c.annotations.some(a => WEB.has(a.name)) || isWeb(c.outer))
const low = s => s[0].toLowerCase() + s.slice(1)

// Each file becomes a list of { name, kind, fields, methods, parents, holds }.
// `holds(known)` gives [class, many] for everything that's kept in a field.

// ---- Java ----
function readJava(code) {
  let found
  try { const { types, inner } = parse(code); found = [...types, ...inner.map(i => i.cls)] } catch { return null }
  return found.filter(c => !c.spot && !isWeb(c)).map(c => {
    const values = c.components ?? c.fields
    const built = [...c.fields.map(f => f.value), ...c.constructors.flatMap(k => k.body?.body ?? []).map(s => s.value).filter(v => v?.t === 'assign').map(v => v.value)].filter(v => v?.t === 'new').map(v => v.type)
    const within = (t, known, many = false) => {
      const more = many || t.dims > 0 || MANY.has(t.name)
      return [...(known.has(t.name) ? [[t.name, more]] : []), ...(t.args ?? []).flatMap(a => within(a, known, more))]
    }
    return {
      name: c.shown ?? c.name,
      kind: c.kind === 'class' && c.mods.has('abstract') ? 'abstract' : c.kind,
      fixed: c.kind === 'record',
      fields: [...c.constants.map(v => ({ name: v.name, hidden: false, constant: true })), ...values.filter(f => !f.mods?.has('static')).map(f => ({ name: f.name, hidden: c.kind !== 'record' && f.mods.has('private') }))],
      methods: c.methods.map(m => ({ name: m.name, params: m.params.map(p => p.name), hidden: m.mods.has('private'), open: !m.body })),
      parents: [c.parent, ...c.supers].filter(Boolean).map(t => t.name),
      holds: known => [...values.map(f => f.type), ...built].flatMap(t => within(t, known)),
    }
  })
}

// ---- JavaScript ----
const plain = name => name.replace(/^[#_]+/, '')
const ADDS = { push: 0, unshift: 0, add: 0, set: 1 }
const EMPTY = /^(\[\s*\]|\{\s*\}|new (Map|Set|Array)\(\s*\)|Object\.create\(null\)|null)$/
const SIMPLE = new Set(['Number', 'String', 'TemplateString', 'BooleanLiteral', 'UnaryExpression', 'ArrowFunction', 'FunctionExpression', 'RegExp'])
const children = node => { const out = []; for (let n = node.firstChild; n; n = n.nextSibling) out.push(n); return out }
function each(node, visit) { visit(node); for (const n of children(node)) each(n, visit) }

/** Which class a name like "ticket", "openTickets" or "dayPrices" talks about: [class, many]. */
function meant(word, known) {
  const w = plain(word)
  const fits = [...known].flatMap(name => {
    const plural = /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(name) ? `${name}es` : `${name}s`
    const is = form => w === low(form) || (w.length > form.length && w.endsWith(form))
    return is(name) ? [[name, false]] : is(plural) ? [[name, true]] : []
  })
  return fits.sort((a, b) => b[0].length - a[0].length || Number(a[1]) - Number(b[1]))[0]
}

function readJs(code) {
  const tree = parser.parse(code)
  const say = n => code.slice(n.from, n.to)
  const out = []
  let whole = true
  tree.iterate({ enter: n => { if (n.type.isError) whole = false } })

  function readClass(node) {
    const parts = children(node)
    const name = node.name === 'ClassDeclaration' ? node.getChild('VariableDefinition') : node.parent?.name === 'VariableDeclaration' ? node.parent.getChild('VariableDefinition') : node.getChild('VariableDefinition')
    const body = node.getChild('ClassBody')
    if (!name || !body) return
    const at = parts.findIndex(p => p.name === 'extends')
    const above = at >= 0 && parts[at + 1]
    const parent = above && (above.name === 'VariableName' ? say(above) : above.name === 'MemberExpression' ? say(above.lastChild) : null)

    const fields = new Map() // name → { hidden, values: [node], adds: [node] }
    const methods = []
    const made = new Map() // variables that hold a new object: name → class
    const told = new Map() // from comments: @param {Prices} prices
    const typed = new Map() // from comments above a field: @type {Prices}
    let frozen = false
    const field = (id, value) => {
      if (!fields.has(id)) fields.set(id, { hidden: /^[#_]/.test(id), values: [], adds: [] })
      if (value) fields.get(id).values.push(value)
      return fields.get(id)
    }
    /** `this.tickets` → "tickets", or null. */
    const own = n => (n?.name === 'MemberExpression' && n.firstChild?.name === 'this' && /PropertyName$/.test(n.lastChild.name) ? say(n.lastChild) : null)

    for (const [, type, id] of say(node).matchAll(/@param\s*\{([^}]+)\}\s*(\w+)/g)) told.set(id, type)
    for (const member of children(body)) {
      const id = member.getChild('PropertyDefinition') ?? member.getChild('PrivatePropertyDefinition')
      if (!id) continue
      const isStatic = Boolean(member.getChild('static'))
      if (member.name === 'PropertyDeclaration') {
        const value = member.getChild('Equals')?.nextSibling
        if (/^(ArrowFunction|FunctionExpression)$/.test(value?.name)) methods.push({ name: say(id), of: value })
        else if (!isStatic) {
          field(say(id), value)
          const type = member.prevSibling?.name === 'BlockComment' && /@type\s*\{([^}]+)\}/.exec(say(member.prevSibling))?.[1]
          if (type) typed.set(say(id), type)
        }
      } else if (member.name === 'MethodDeclaration' && say(id) !== 'constructor') {
        if (member.getChild('get')) field(say(id))
        else if (!member.getChild('set')) methods.push({ name: say(id), of: member })
      }
    }
    each(body, n => {
      if (n.name === 'VariableDeclaration') {
        const value = n.getChild('Equals')?.nextSibling
        if (value?.name === 'NewExpression' && n.getChild('VariableDefinition')) made.set(say(n.getChild('VariableDefinition')), say(value.getChild('VariableName') ?? value))
      }
      if (n.name === 'AssignmentExpression') {
        const id = own(n.firstChild)
        if (id) field(id, n.lastChild)
        const inside = n.firstChild.name === 'MemberExpression' && own(n.firstChild.firstChild) // this.places[3] = …
        if (inside) field(inside).adds.push(n.lastChild)
      }
      if (n.name === 'CallExpression' && n.firstChild?.name === 'MemberExpression') {
        const id = own(n.firstChild.firstChild)
        const which = ADDS[say(n.firstChild.lastChild)]
        const args = children(n.lastChild).filter(a => !/^[(),]$/.test(a.name))
        if (id && which !== undefined && args[which]) field(id).adds.push(args[which])
        if (say(n) === 'Object.freeze(this)') frozen = true
      }
    })

    /** The classes in a type from a comment, such as Listener[] or Map<string, Delay>. */
    const named = (type, known) => [...known].filter(k => new RegExp(`\\b${k}\\b`).test(type)).map(k => [k, /\[\]|<|\*/.test(type)])
    /** What a value is made of: [class, many], or undefined. */
    function classOf(value, known) {
      if (value.name === 'VariableName') {
        const id = say(value)
        if (made.has(id)) return known.has(made.get(id)) ? [made.get(id), false] : undefined
        const type = told.has(id) && named(told.get(id), known)[0]
        if (type) return type
        return meant(id, known)
      }
      if (value.name === 'MemberExpression') return meant(say(value.lastChild), known)
      if (value.name === 'NewExpression' && known.has(say(value.getChild('VariableName') ?? value))) return [say(value.getChild('VariableName')), false]
      let hit
      each(value, n => { if (n !== value && /^(NewExpression|VariableName)$/.test(n.name)) hit ??= classOf(n, known) })
      return hit && [hit[0], hit[1] || /^(ArrayExpression|NewExpression|ObjectExpression)$/.test(value.name)]
    }
    const steps = m => children(m.getChild('Block') ?? m).filter(n => !/^[{}]$/.test(n.name))
    out.push({
      name: say(name),
      // JavaScript has no interfaces. A class whose methods only throw is meant as one.
      kind: methods.length && !fields.size && methods.every(m => steps(m.of).length === 1 && steps(m.of)[0].name === 'ThrowStatement') ? 'interface' : 'class',
      fixed: frozen,
      fields: [...fields].map(([id, f]) => ({ name: plain(id), hidden: f.hidden })),
      methods: methods.map(m => ({ name: plain(m.name), params: (m.of.getChild('ParamList') ? children(m.of.getChild('ParamList')) : []).filter(p => p.name === 'VariableDefinition').map(say), hidden: /^[#_]/.test(m.name), open: false })),
      parents: parent ? [parent] : [],
      holds: known => [...fields].flatMap(([id, { values, adds }]) => {
        const typedAs = typed.has(id) ? named(typed.get(id), known) : []
        if (typedAs.length) return typedAs
        const added = adds.map(a => classOf(a, known)).filter(Boolean).map(([c]) => [c, true])
        if (added.length) return added
        const given = values.filter(v => !EMPTY.test(say(v)) && !SIMPLE.has(v.name))
        const hits = given.map(v => classOf(v, known)).filter(Boolean)
        if (hits.length) return hits
        // Nothing in the code says what's inside, but the name does.
        const guess = (given.length || values.some(v => /^(\[|\{|new )/.test(say(v)))) && meant(id, known)
        return guess ? [guess] : []
      }),
    })
  }
  each(tree.topNode, n => { if (/^Class(Declaration|Expression)$/.test(n.name)) readClass(n) })
  return { classes: out, whole }
}

// ---- All files together ----
const isCode = (name, language) => (language === 'java' ? name.endsWith('.java') && !/Tests?\.java$/.test(name) : name.endsWith('.js') && !name.endsWith('.test.js'))

function connect(files) {
  const classes = []
  for (const [file, list] of files) for (const c of list) if (!classes.some(x => x.name === c.name)) classes.push({ ...c, file })
  const known = new Set(classes.map(c => c.name))
  const links = new Map()
  const link = (from, to, type, many) => {
    const id = `${from} ${type} ${to}`
    links.set(id, { from, to, type, many: many || Boolean(links.get(id)?.many) })
  }
  for (const c of classes) {
    for (const p of c.parents) if (known.has(p) && p !== c.name) link(c.name, p, 'is', false)
    for (const [to, many] of c.holds(known)) link(c.name, to, 'has', many)
  }
  return { classes: classes.map(({ parents, holds, ...c }) => c), links: [...links.values()] }
}

/**
 * Reads the same project again and again, while it's being typed. A file that can't
 * be read at the moment counts as it was when it last could.
 */
export function createReader(language) {
  let known = new Map() // file → { code, classes }
  return files => {
    const now = new Map()
    for (const [name, code] of Object.entries(files)) {
      if (!isCode(name, language)) continue
      const before = known.get(name)
      if (before?.code === code) { now.set(name, before); continue }
      if (language === 'java') now.set(name, { code, classes: readJava(code) ?? before?.classes ?? null })
      else { const { classes, whole } = readJs(code); now.set(name, { code, classes: whole || !before ? classes : before.classes }) }
    }
    known = now
    const readable = [...now].filter(([, f]) => f.classes).map(([name, f]) => [name, f.classes])
    return readable.length ? connect(readable) : null
  }
}

/**
 * The classes of a whole project, or null if a file can't be read.
 *   classes: [{ name, kind, file, fixed, fields: [{ name, hidden }], methods: [{ name, params, hidden, open }] }]
 *   links:   [{ from, to, type: 'is' | 'has', many }]
 */
export function readClasses(files, language) {
  const code = Object.entries(files).filter(([name]) => isCode(name, language))
  if (language === 'java' && code.some(([, text]) => !readJava(text))) return null
  return createReader(language)(files) ?? { classes: [], links: [] }
}
