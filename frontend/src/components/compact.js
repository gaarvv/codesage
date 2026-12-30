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

const TELLING = { location: 'Location', 'set-cookie': 'Set-Cookie', 'www-authenticate': 'WWW-Authenticate', 'access-control-allow-origin': 'Access-Control-Allow-Origin', 'access-control-allow-methods': 'Access-Control-Allow-Methods', 'access-control-allow-headers': 'Access-Control-Allow-Headers', 'access-control-allow-credentials': 'Access-Control-Allow-Credentials' }
const cookieOf = text => text.split('=')[0]
/** The headers of an answer that say something about it: where to go next, cookies, and what other websites may do. A refusal opens a session too, but that’s beside the point. */
export const cameWith = (headers, status) => Object.entries(headers ?? {}).filter(([name, value]) => TELLING[name] && (name !== 'www-authenticate' || value.includes('error='))).flatMap(([name, value]) => String(value).split('\n').filter(v => !(status >= 400 && v.startsWith('JSESSIONID='))).filter((v, i, all) => !all.slice(i + 1).some(later => cookieOf(later) === cookieOf(v))).map(v => `${TELLING[name]}: ${v.replace(/, error_uri=.*/, '')}`))

/** The login and the other headers of a request, in words. */
export const sentWith = headers => Object.entries(headers ?? {}).map(([name, value]) => {
  if (/^content-type$/i.test(name) && /form-urlencoded/.test(value)) return 'sent by a form'
  if (!/^authorization$/i.test(name) || !String(value).startsWith('Basic ')) return `${name}: ${value}`
  const [who, ...secret] = atob(value.slice(6)).split(':')
  return `logged in as ${who}, with the password ${secret.join(':')}`
})
