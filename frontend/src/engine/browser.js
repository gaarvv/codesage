// A browser, as far as cookies and forms go: it keeps every cookie it gets, and sends them
// along by itself, whoever wrote the page that asks for it. That's what CSRF is about.

/** Reads one Set-Cookie header. */
function read(text) {
  const [first, ...rest] = text.split(';').map(x => x.trim())
  const at = first.indexOf('=')
  const more = Object.fromEntries(rest.map(x => { const [k, v = ''] = x.split(/=(.*)/s); return [k.toLowerCase(), v] }))
  return { name: first.slice(0, at), value: first.slice(at + 1), ...more, gone: 'max-age' in more ? Number(more['max-age']) <= 0 : 'expires' in more && Date.parse(more.expires) < Date.now() }
}

/** `request` sends one request: request(method, url, { rawBody, headers }). */
export function createBrowser(request) {
  const jar = new Map()
  /**
   * `form` holds the fields of a form. `from` is the website whose page sends this, if it’s another one,
   * and `token` copies the CSRF token from its cookie into the header, as the page’s own JavaScript would.
   */
  async function send(method, url, { form, from, token, headers = {}, ...rest } = {}) {
    const mine = [...jar.values()].filter(c => url.startsWith(c.path || '/') && !(from && (/^strict$/i.test(c.samesite ?? '') || (/^lax$/i.test(c.samesite ?? '') && method !== 'GET'))))
    const reply = await request(method, url, {
      ...rest, ...(form && { rawBody: new URLSearchParams(form).toString() }),
      headers: {
        ...(mine.length && { cookie: mine.map(c => `${c.name}=${c.value}`).join('; ') }), ...(form && { 'content-type': 'application/x-www-form-urlencoded' }),
        ...(from && { origin: from }), ...(token && { 'X-XSRF-TOKEN': jar.get('XSRF-TOKEN')?.value ?? '' }), ...headers,
      },
    })
    for (const text of (reply.headers?.['set-cookie'] ?? '').split('\n').filter(Boolean)) { const c = read(text); if (c.gone) jar.delete(c.name); else jar.set(c.name, c) }
    return reply
  }
  return { send, cookie: name => jar.get(name) ?? null, forget: () => jar.clear() }
}
