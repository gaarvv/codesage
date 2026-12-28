// A small Express 5. It answers like the real one for everything the course uses,
// which `npm run check:node` compares.
import { EventEmitter } from './events.js'

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']
const STATUS = { 301: 'Moved Permanently', 302: 'Found', 303: 'See Other', 307: 'Temporary Redirect', 308: 'Permanent Redirect', 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 410: 'Gone', 413: 'Payload Too Large', 422: 'Unprocessable Entity', 429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable' }

function matcher(pattern, exact) {
  if (pattern instanceof RegExp) return path => { const m = pattern.exec(path); return m && { length: m[0].length, params: { ...m.slice(1), ...m.groups } } }
  if (/[?+()[\]!]/.test(pattern)) throw new TypeError(`Unexpected ${/[?+()[\]!]/.exec(pattern)[0]} in the path ${pattern}. Express 5 doesn’t take patterns there.`)
  if (/\*(?!\w)/.test(pattern)) throw new TypeError(`Missing parameter name in the path ${pattern}. In Express 5 a star needs a name: /*rest`)
  const names = []
  const source = pattern
    .replace(/\/+$/, '')
    .replace(/[.^$|\\]/g, '\\$&')
    .replace(/\{([^}]*)\}/g, '(?:$1)?')
    .replace(/:(\w+)/g, (_, name) => { names.push([name]); return '([^/]+?)' })
    .replace(/\*(\w+)/g, (_, name) => { names.push([name, true]); return '(.+)' })
  const re = new RegExp(`^${source}${exact ? '/?$' : '(?=/|$)'}`, 'i')
  return path => {
    const m = re.exec(path)
    if (!m) return null
    const params = {}
    names.forEach(([name, many], i) => {
      if (m[i + 1] === undefined) return
      let value
      try { value = decodeURIComponent(m[i + 1]) } catch { throw Object.assign(new URIError(`Failed to decode param '${m[i + 1]}'`), { status: 400, statusCode: 400 }) }
      params[name] = many ? value.split('/') : value
    })
    return { length: m[0].length, params }
  }
}

const SENT = 'Cannot set headers after they are sent to the client'
const isRouter = fn => fn.layers !== undefined

export function createRouter({ mergeParams = false } = {}) {
  const layers = []

  function router(req, res, done) {
    let index = 0
    const { path, params, baseUrl } = req
    const mine = mergeParams ? params : {}
    let skip = null
    const next = err => {
      Object.assign(req, { path, params: mine, baseUrl })
      if (err === 'router') { Object.assign(req, { params }); return done() }
      if (err === 'route') { skip = layers[index - 1]?.route; err = undefined }
      while (index < layers.length) {
        const layer = layers[index++]
        if (skip && layer.route === skip) continue
        const isErrorHandler = layer.fn.length === 4
        if (Boolean(err) !== isErrorHandler) continue
        if (layer.method && layer.method !== req.method && !(layer.method === 'GET' && req.method === 'HEAD')) continue
        let hit
        try { hit = layer.match(path) } catch (e) { err ??= e; continue }
        if (!hit) continue
        req.params = { ...mine, ...hit.params }
        if (!layer.method) Object.assign(req, { path: path.slice(hit.length) || '/', baseUrl: baseUrl + path.slice(0, hit.length) })
        let called = false
        const go = e => { if (called) return; called = true; next(e) }
        try {
          const out = err ? layer.fn(err, req, res, go) : layer.fn(req, res, go)
          // Like Express 5, a rejected async handler goes to the error handler.
          if (out && typeof out.catch === 'function') out.catch(e => go(e ?? new Error('Rejected promise')))
        } catch (e) {
          go(e ?? new Error('Something was thrown'))
        }
        return
      }
      Object.assign(req, { params })
      done(err)
    }
    next()
  }

  const add = (method, args) => {
    const path = typeof args[0] === 'function' || Array.isArray(args[0]) && typeof args[0][0] === 'function' ? '/' : args.shift()
    const fns = args.flat(Infinity)
    const what = method ? `app.${method.toLowerCase()}()` : 'app.use()'
    if (fns.length === 0) throw new TypeError(`${what} needs a function to handle the request`)
    for (const f of fns) {
      if (typeof f !== 'function') throw new TypeError(`${what} needs a function, but got ${f === undefined ? 'undefined. Is it exported from its file?' : `a value of type ${typeof f}${f && typeof f === 'object' ? '. Did the file export { … } while you required the whole thing?' : ''}`}`)
    }
    const route = {}
    const matches = [path].flat().map(p => matcher(p, Boolean(method)))
    for (const fn of fns) layers.push({ method: method === 'ALL' ? null : method, fn, route, match: p => { for (const m of matches) { const hit = m(p); if (hit) return hit } return null } })
    return router
  }
  router.layers = layers
  router.use = (...args) => add(null, args)
  for (const m of METHODS) router[m] = (...args) => add(m.toUpperCase(), args)
  router.all = (path, ...args) => { METHODS.forEach(m => add(m.toUpperCase(), [path, ...args])); return router }
  router.route = path => { const r = {}; for (const m of [...METHODS, 'all']) r[m] = (...fns) => { router[m](path, ...fns); return r }; return r }
  return router
}

const BYTES = { b: 1, kb: 1024, mb: 1024 ** 2 }
const bytes = v => { const [, n, unit = 'b'] = /^([\d.]+)\s*(b|kb|mb)?$/i.exec(String(v)) ?? []; return Number(n) * BYTES[unit.toLowerCase()] }

const json = ({ limit = '100kb', strict = true } = {}) => function jsonParser(req, res, next) {
  if (req.rawBody === undefined || req.body !== undefined || !/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return next()
  const refuse = (type, status, error) => next(Object.assign(error, { type, status, statusCode: status, expose: true, body: req.rawBody }))
  if (new TextEncoder().encode(req.rawBody).length > bytes(limit)) return refuse('entity.too.large', 413, Object.assign(new Error('request entity too large'), { name: 'PayloadTooLargeError' }))
  if (req.rawBody === '') { req.body = {}; return next() }
  if (strict && !/^[\s]*[[{]/.test(req.rawBody)) return refuse('entity.parse.failed', 400, new SyntaxError(`Unexpected token '${req.rawBody.trim()[0]}', "${req.rawBody}" is not valid JSON`))
  try { req.body = JSON.parse(req.rawBody) } catch (e) { return refuse('entity.parse.failed', 400, e) }
  next()
}

/** Leaves the body as it is, for whoever only hands it on. */
const text = ({ type = 'text/plain', limit = '100kb' } = {}) => function textParser(req, res, next) {
  const given = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  const fits = [].concat(type).some(t => t === '*/*' || t === given || (t.endsWith('/*') && given.startsWith(t.slice(0, -1))))
  if (req.rawBody === undefined || req.body !== undefined || !given || !fits) return next()
  if (new TextEncoder().encode(req.rawBody).length > bytes(limit)) return next(Object.assign(new Error('request entity too large'), { name: 'PayloadTooLargeError', type: 'entity.too.large', status: 413, statusCode: 413, expose: true }))
  req.body = req.rawBody
  next()
}

const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', txt: 'text/plain' }
/** Sends the files of a folder, like the real express.static. `read` gives the text of a file, or undefined. */
const filesFrom = read => folder => {
  if (typeof folder !== 'string') throw new TypeError(folder === undefined ? 'root path required' : 'root path must be a string')
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    let path
    try { path = decodeURIComponent(req.path) } catch { return next() }
    const name = path.endsWith('/') ? `${path}index.html` : path
    const text = /\/\./.test(name) ? undefined : read(`${folder}/${name}`)
    if (text === undefined) return next()
    const type = TYPES[/\.(\w+)$/.exec(name)?.[1]] ?? 'application/octet-stream'
    res.set('Cache-Control', 'public, max-age=0').set('Content-Type', /svg|octet/.test(type) ? type : `${type}; charset=utf-8`).send(text)
  }
}

/** @param network  where listening apps are found by their port. @param complain prints an error nobody handled. @param read finds a file of the project. */
export function makeExpress(network, complain, read = () => undefined) {
  function express() {
    const router = createRouter()
    const settings = {}
    const app = Object.assign((req, res, done) => router(req, res, done), router, {
      locals: {}, isApp: true, complain,
      set(name, value) { settings[name] = value; return app },
      enable: name => app.set(name, true), disable: name => app.set(name, false), enabled: name => Boolean(settings[name]),
      get(...args) { return args.length === 1 ? settings[args[0]] : (router.get(...args), app) },
      listen(port, ...rest) { return network.listen(app, Number(port ?? 0), rest.find(f => typeof f === 'function')) },
    })
    for (const m of ['use', 'all', ...METHODS.filter(x => x !== 'get')]) app[m] = (...args) => { router[m](...args); return app }
    return app
  }
  return Object.assign(express, { Router: createRouter, json, text, static: filesFrom(read) })
}

const lower = headers => Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
function readQuery(search) {
  const query = Object.create(null)
  for (const [k, v] of new URLSearchParams(search)) query[k] = k in query ? [query[k], v].flat() : v
  return query
}

/** Hands one request to an app. Resolves to { status, headers, text }. */
export function dispatch(app, { method, url, headers = {}, rawBody, ip = '127.0.0.1', patience = 1500, clock = globalThis }) {
  const [path, search = ''] = url.split('?')
  return new Promise((resolve, reject) => {
    const timer = clock.setTimeout(() => reject(new Error(`${method} ${url} never got a response. Send one with res.json(), or call next().`)), patience)
    const sent = {}
    const events = new EventEmitter()
    // `trust proxy` says how many machines in front of us we believe when they name the visitor.
    const hops = app.get?.('trust proxy')
    const between = [ip, ...(lower(headers)['x-forwarded-for'] ?? '').split(',').map(a => a.trim()).filter(Boolean).reverse()]
    const visitor = hops === true ? between.at(-1) : between[Math.min(Number(hops) || 0, between.length - 1)]
    const req = Object.assign(new EventEmitter(), {
      method, url, path, baseUrl: '', params: {}, headers: lower(headers), originalUrl: url, query: readQuery(search), rawBody, ip: visitor, ips: [], protocol: 'http', secure: false, hostname: 'localhost', body: undefined, app,
      get: name => (/^referr?er$/i.test(name) ? req.headers.referrer ?? req.headers.referer : req.headers[name.toLowerCase()]),
      is: type => (rawBody !== undefined && (req.headers['content-type'] ?? '').includes(type) ? type : false),
    })
    req.header = req.get
    const finish = (status, text) => {
      clock.clearTimeout(timer)
      res.statusCode = status
      res.headersSent = true
      res.writableEnded = true
      const empty = status === 204 || status === 304
      if (empty) { delete sent['content-type']; delete sent['content-length'] }
      resolve({ status, headers: { ...sent }, text: empty || method === 'HEAD' ? '' : text })
      queueMicrotask(() => { events.emit('finish'); events.emit('close') })
    }
    const change = () => { if (res.headersSent) throw Object.assign(new Error(SENT), { code: 'ERR_HTTP_HEADERS_SENT' }) }
    const res = {
      statusCode: 200, headersSent: false, writableEnded: false, locals: {}, req, app,
      on(event, fn) { events.on(event, fn); return res },
      once(event, fn) { events.once(event, fn); return res },
      status(code) {
        if (!Number.isInteger(code)) throw new TypeError(`Invalid status code: ${JSON.stringify(code)}. Status code must be an integer.`)
        if (code < 100 || code > 999) throw new RangeError(`Invalid status code: ${code}. Status code must be greater than 99 and less than 1000.`)
        res.statusCode = code
        return res
      },
      set(name, value) {
        if (typeof name === 'object') { Object.entries(name).forEach(([k, v]) => res.set(k, v)); return res }
        change()
        sent[name.toLowerCase()] = String(value)
        return res
      },
      get: name => sent[name.toLowerCase()],
      removeHeader(name) { change(); delete sent[name.toLowerCase()] },
      append(name, value) { const old = res.get(name); return res.set(name, old ? `${old}, ${value}` : value) },
      type: value => res.set('Content-Type', { json: 'application/json; charset=utf-8', html: 'text/html; charset=utf-8', text: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8' }[value] ?? value),
      location: to => res.set('Location', to),
      redirect(...args) { const to = args.pop(); const code = args[0] ?? 302; return res.status(code).location(to).type('text').send(`${STATUS[code]}. Redirecting to ${to}`) },
      send(value) {
        if (value !== null && typeof value === 'object' && !(value instanceof Uint8Array) || typeof value === 'number' || typeof value === 'boolean') return res.json(value)
        change()
        if (value !== undefined && !sent['content-type']) res.type('html')
        finish(res.statusCode, value === undefined || value === null ? '' : String(value))
        return res
      },
      json(value) {
        const text = JSON.stringify(value)
        change()
        if (!sent['content-type']) res.type('json')
        finish(res.statusCode, text ?? '')
        return res
      },
      end(value) { if (res.writableEnded) return res; finish(res.statusCode, value === undefined ? '' : String(value)); return res },
      sendStatus(code) { return res.status(code).type('text').send(STATUS[code] ?? String(code)) },
    }
    Object.assign(res, { setHeader: res.set, header: res.set, getHeader: res.get, contentType: res.type })

    app(req, res, err => {
      if (err) app.complain?.(err, err.stack ? `${err.name}: ${err.message}` : String(err)) // Express prints every error that nobody handled.
      if (res.headersSent) return
      for (const name of Object.keys(sent)) delete sent[name]
      sent['content-type'] = 'text/html; charset=utf-8'
      const own = err && [err.status, err.statusCode].find(s => Number.isInteger(s) && s >= 400 && s <= 599)
      if (err) return finish(own ?? (res.statusCode >= 400 ? res.statusCode : 500), `<pre>${err.stack ? `${err.name}: ${err.message}` : String(err)}</pre>`)
      finish(404, `<pre>Cannot ${method} ${path}</pre>`)
    })
  })
}
