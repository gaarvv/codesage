/** A value as a person would write it down: on one line if it fits, or else over several. */
export const compact = (v, depth = 0) => {
  if (v instanceof Date) return `${v.toISOString().slice(0, 16).replace('T', ' ')}`
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'undefined'
  if (!Object.keys(v).length) return Array.isArray(v) ? '[]' : '{}'
  const flat = Array.isArray(v) ? `[${v.map(x => compact(x, depth + 1)).join(', ')}]` : `{ ${Object.entries(v).map(([k, x]) => `${k}: ${compact(x, depth + 1)}`).join(', ')} }`
  if (flat.length < 64 && !flat.includes('\n')) return flat
  const pad = '  '.repeat(depth + 1)
  const body = Array.isArray(v) ? v.map(x => pad + compact(x, depth + 1)) : Object.entries(v).map(([k, x]) => `${pad}${k}: ${compact(x, depth + 1)}`)
  const [open, close] = Array.isArray(v) ? ['[', ']'] : ['{', '}']
  return `${open}\n${body.join(',\n')}\n${'  '.repeat(depth)}${close}`
}

/** The login and the other headers of a request, in words. */
export const sentWith = headers => Object.entries(headers ?? {}).map(([name, value]) => {
  if (!/^authorization$/i.test(name) || !String(value).startsWith('Basic ')) return `${name}: ${value}`
  const [who, ...secret] = atob(value.slice(6)).split(':')
  return `logged in as ${who}, with the password ${secret.join(':')}`
})
