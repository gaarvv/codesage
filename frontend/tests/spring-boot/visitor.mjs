// Plays the programs in security-probes.mjs, on real Spring Boot and on ours.
import { createBrowser } from '../../src/engine/browser.js'

/** Plays the requests of a security probe: one browser, a stranger, and what the last answers gave them. */
export function visitor(request) {
  const browser = createBrowser(request)
  const last = {}
  const fill = text => text.replace('{{csrf}}', () => last.page ?? 'none').replace('{{t}}', () => last.token ?? 'none')
  return async (method, url, { stranger, form, headers = {}, ...rest } = {}) => {
    const filled = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fill(v)]))
    const reply = await (stranger ? createBrowser(request) : browser).send(method, url, { ...rest, ...(form && { form: filled(form) }), headers: filled(headers) })
    if (typeof reply.body !== 'string') return reply
    if (/\/(mint|token)/.test(url) && reply.status === 200) last.token = reply.body
    const [, hidden] = /name="_csrf"[^>]*value="([^"]+)"/.exec(reply.body) ?? []
    if (hidden) last.page = hidden
    return { ...reply, body: /<html/.test(reply.body) ? `a page with ${/<title>.*<\/title>/.exec(reply.body)?.[0]}` : /^eyJ/.test(reply.body) ? 'a token' : reply.body }
  }
}
/** What has to be the same about an answer besides its status and body. Numbers that are different each time don't count. */
export const TOLD = ['location', 'set-cookie', 'www-authenticate', 'vary', ...['origin', 'methods', 'headers', 'credentials'].map(x => `access-control-allow-${x}`), 'access-control-max-age', 'allow']
export const steadily = text => text?.replace(/[0-9A-F]{32}|[0-9a-f]{8}-[0-9a-f-]{27}/g, '…').replace(/20\d\d-\d\d-\d\dT[\d:.]+Z/g, 'then')
export const calm = v => (v && typeof v === 'object' && 'timestamp' in v ? { ...v, timestamp: 0 } : v)
/** An answer, as far as it can be the same tomorrow. */
export const short = r => [r.status, calm(r.body) ?? null, Object.fromEntries(TOLD.filter(h => r.headers[h]).map(h => [h, steadily(r.headers[h])]))]
