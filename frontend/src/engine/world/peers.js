// A service that isn't there: it answers what a check tells it to. Lessons use it,
// where the learner writes the one who asks.
const reply = (status, body) => ({ status, headers: body === undefined ? {} : { 'content-type': typeof body === 'string' ? 'text/plain' : 'application/json' }, text: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body) })
const parse = text => { try { return JSON.parse(text) } catch { return text } }
const isAnswer = v => v !== null && typeof v === 'object' && Number.isInteger(v.status) && Object.keys(v).every(k => ['status', 'body', 'headers'].includes(k))

/**
 * @param routes  'GET /dishes/:id' to what it answers: a value, { status, body },
 *                or a function that gets { params, query, body, headers } and gives one of them
 */
export function scripted(routes) {
  const list = Object.entries(routes).map(([key, answer]) => {
    const [method, path] = key.split(' ')
    const names = [...path.matchAll(/:(\w+)/g)].map(m => m[1])
    return { method, pattern: new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:\w+/g, '([^/]+)')}$`), names, answer }
  })
  return {
    handle({ method, path, headers, body }) {
      const [where, search = ''] = path.split('?')
      const here = list.filter(r => r.pattern.test(where))
      const route = here.find(r => r.method === method)
      if (!route) return reply(here.length ? 405 : 404, { error: here.length ? `${where} doesn’t know ${method}` : `There is nothing at ${where}` })
      const params = Object.fromEntries(route.pattern.exec(where).slice(1).map((v, i) => [route.names[i], decodeURIComponent(v)]))
      const said = typeof route.answer === 'function' ? route.answer({ params, query: Object.fromEntries(new URLSearchParams(search)), headers, body: body === '' ? undefined : parse(body) }) : route.answer
      if (!isAnswer(said)) return reply(said === undefined ? 204 : 200, said)
      const made = reply(said.status, said.body)
      const more = Object.fromEntries(Object.entries(said.headers ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.join('\n') : v])) // several cookies, for example
      return { ...made, headers: { ...made.headers, ...more } }
    },
    stop() {},
  }
}
