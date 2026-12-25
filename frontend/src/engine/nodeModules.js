// Browser versions of the Node.js modules the levels use. They follow the real
// behaviour closely enough that solutions also run in Node itself.

export class EventEmitter {
  #handlers = new Map()
  on(event, fn) {
    this.#handlers.set(event, [...(this.#handlers.get(event) ?? []), fn])
    return this
  }
  once(event, fn) {
    const wrapped = (...args) => { this.off(event, wrapped); fn.apply(this, args) }
    return this.on(event, wrapped)
  }
  off(event, fn) {
    this.#handlers.set(event, (this.#handlers.get(event) ?? []).filter(h => h !== fn))
    return this
  }
  emit(event, ...args) {
    const handlers = this.#handlers.get(event) ?? []
    if (event === 'error' && handlers.length === 0) throw args[0]
    handlers.forEach(h => h.apply(this, args))
    return handlers.length > 0
  }
  listenerCount(event) { return (this.#handlers.get(event) ?? []).length }
}
EventEmitter.prototype.addListener = EventEmitter.prototype.on
EventEmitter.prototype.removeListener = EventEmitter.prototype.off
EventEmitter.EventEmitter = EventEmitter

// ── A small Express ─────────────────────────────────────────────────────────

const METHODS = ['get', 'post', 'put', 'patch', 'delete']

function matcher(pattern, exact) {
  const names = []
  const source = pattern
    .replace(/\/+$/, '')
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:(\w+)/g, (_, name) => { names.push(name); return '([^/]+)' })
  const re = new RegExp(`^${source}${exact ? '/?$' : '(?=/|$)'}`)
  return path => {
    const m = re.exec(path)
    return m && { length: m[0].length, params: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) }
  }
}

function createRouter() {
  const layers = []

  function router(req, res, done) {
    let index = 0
    const path = req.path
    const params = req.params
    const next = err => {
      req.path = path
      req.params = params
      if (res.headersSent) return
      while (index < layers.length) {
        const layer = layers[index++]
        const isErrorHandler = layer.fn.length === 4
        if (Boolean(err) !== isErrorHandler) continue
        if (layer.method && layer.method !== req.method) continue
        const hit = layer.match(path)
        if (!hit) continue
        req.params = { ...params, ...hit.params }
        if (!layer.method) req.path = path.slice(hit.length) || '/'
        try {
          const out = err ? layer.fn(err, req, res, next) : layer.fn(req, res, next)
          // Like Express 5, a rejected async handler goes to the error handler.
          if (out && typeof out.catch === 'function') out.catch(e => next(e ?? new Error('Rejected')))
        } catch (e) {
          next(e)
        }
        return
      }
      done(err)
    }
    next()
  }

  const add = (method, args) => {
    const path = typeof args[0] === 'string' ? args.shift() : '/'
    const fns = args.flat()
    if (fns.length === 0 || fns.some(f => typeof f !== 'function')) {
      throw new TypeError(`${method ? `app.${method.toLowerCase()}()` : 'app.use()'} needs a function to handle the request`)
    }
    for (const fn of fns) layers.push({ method, fn, match: matcher(path, Boolean(method)) })
    return router
  }
  router.use = (...args) => add(null, args)
  for (const m of METHODS) router[m] = (...args) => add(m.toUpperCase(), args)
  return router
}

export function express() {
  const app = createRouter()
  app.listen = (port, ready) => { ready?.(); return { close() {} } }
  return app
}
express.Router = createRouter
express.json = () => function jsonParser(req, res, next) {
  if (req.rawBody === undefined) return next()
  try {
    req.body = JSON.parse(req.rawBody)
    next()
  } catch {
    next(Object.assign(new SyntaxError('Invalid JSON in request body'), { status: 400 }))
  }
}

/** Sends a pretend HTTP request to an app and waits for its reply. */
export function request(app, method, url, { body, headers = {}, rawBody } = {}) {
  if (typeof app !== 'function') throw new Error('Export your app: module.exports = app')
  const [path, search = ''] = url.split('?')
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method} ${url} never got a response. Send one with res.json(), or call next().`)), 800)
    const finish = value => { clearTimeout(timer); resolve(value) }
    const req = {
      method, url, path, params: {}, headers: lower,
      originalUrl: url,
      query: Object.fromEntries(new URLSearchParams(search)),
      rawBody: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
      ip: '127.0.0.1',
      get: name => lower[name.toLowerCase()],
    }
    const sent = {}
    const res = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      status(code) { this.statusCode = code; return this },
      set(name, value) { sent[name.toLowerCase()] = String(value); return this },
      get: name => sent[name.toLowerCase()],
      send(payload) {
        if (this.headersSent) throw new Error('Cannot set headers after they are sent to the client')
        this.headersSent = true
        // Pass through JSON, as a real response would, so nothing stays shared.
        const copy = payload !== null && typeof payload === 'object' ? JSON.parse(JSON.stringify(payload)) : payload
        finish({ status: this.statusCode, body: copy, headers: sent })
        return this
      },
      json(payload) { return this.send(payload === undefined ? undefined : JSON.parse(JSON.stringify(payload))) },
      end(payload) { return this.send(payload) },
      sendStatus(code) { return this.status(code).send(String(code)) },
    }
    res.setHeader = res.set
    app(req, res, err => finish(err
      ? { status: err.status ?? 500, body: { error: String(err.message ?? err) }, headers: sent, unhandled: true }
      : { status: 404, body: `Cannot ${method} ${path}`, headers: sent, unmatched: true }))
  })
}

export function loadModule(name) {
  const clean = name.replace(/^node:/, '')
  const known = { express, events: EventEmitter }
  if (clean in known) return known[clean]
  throw new Error(`Cannot find module '${name}'. Available here: ${Object.keys(known).join(', ')}`)
}
