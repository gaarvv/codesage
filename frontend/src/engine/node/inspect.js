// Prints values the way Node's console does.
const NAME = /^[A-Za-z_$][\w$]*$/
const quote = s => (!s.includes("'") ? `'${s.replace(/\n/g, '\\n')}'` : !s.includes('"') ? `"${s.replace(/\n/g, '\\n')}"` : JSON.stringify(s))

export function inspect(v, depth = 0, seen = []) {
  if (typeof v === 'string') return quote(v)
  if (typeof v === 'bigint') return `${v}n`
  if (Object.is(v, -0)) return '-0'
  if (typeof v === 'symbol') return v.toString()
  if (typeof v === 'function') return /^class\b/.test(Function.prototype.toString.call(v)) ? `[class ${v.name}]` : `[Function${v.name ? `: ${v.name}` : ' (anonymous)'}]`
  if (v === null || typeof v !== 'object') return String(v)
  if (seen.includes(v)) return '[Circular *1]'
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? 'Invalid Date' : v.toISOString()
  if (v instanceof RegExp) return String(v)
  if (v instanceof Promise) return 'Promise { <pending> }'
  const extra = Object.entries(v)
  if (v instanceof Error) return `${v.name}: ${v.message}${extra.length ? ` ${inspect(Object.fromEntries(extra), depth + 1, [...seen, v])}` : ''}`
  if (v instanceof Uint8Array) return `<Buffer ${[...v.slice(0, 50)].map(b => b.toString(16).padStart(2, '0')).join(' ')}>`
  const type = Object.getPrototypeOf(v)?.constructor?.name ?? '[Object: null prototype]'
  if (depth > 2) return Array.isArray(v) ? '[Array]' : `[${type}]`
  const inner = x => inspect(x, depth + 1, [...seen, v])
  const [items, open, close] = Array.isArray(v) ? [v.slice(0, 100).map(inner), '[', ']']
    : v instanceof Map ? [[...v].map(([k, x]) => `${inner(k)} => ${inner(x)}`), `Map(${v.size}) {`, '}']
    : v instanceof Set ? [[...v].map(inner), `Set(${v.size}) {`, '}']
    : [extra.map(([k, x]) => `${NAME.test(k) ? k : quote(k)}: ${inner(x)}`), type === 'Object' ? '{' : `${type} {`, '}']
  if (!items.length) return `${open}${close}`
  const line = `${open} ${items.join(', ')} ${close}`
  if (line.length <= 76 && !line.includes('\n')) return line
  return `${open}\n${items.map(i => `  ${i.replace(/\n/g, '\n  ')}`).join(',\n')}\n${close}`
}

/** One console line: texts as they are, everything else inspected, and %s, %d, %i, %j and %o filled in. */
export function format(...args) {
  const rest = [...args]
  let first = ''
  if (typeof rest[0] === 'string') {
    first = rest.shift().replace(/%([sdijoO%])/g, (all, kind) => {
      if (kind === '%') return '%'
      if (!rest.length) return all
      const v = rest.shift()
      return kind === 's' ? (typeof v === 'object' && v !== null ? inspect(v) : String(v)) : kind === 'd' ? String(Number(v)) : kind === 'i' ? String(parseInt(v, 10)) : kind === 'j' ? JSON.stringify(v) : inspect(v)
    })
    if (!rest.length) return first
  }
  return [...(typeof args[0] === 'string' ? [first] : []), ...rest.map(v => (typeof v === 'string' ? v : inspect(v)))].join(' ')
}
