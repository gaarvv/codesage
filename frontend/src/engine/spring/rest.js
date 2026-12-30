// Spring's RestClient: how one service asks another one. The questions go through the small world of world/world.js.
import { JavaError } from '../java/parser.js'
import { ClassRef, JArray, JList, JMap, JObj, Native, showType, Thrown, typeName } from '../java/values.js'
import { fromJson, toJson } from './json.js'
import { REASON, STATUS } from './names.js'

export const REST_TYPES = ['RestClient', 'JdkClientHttpRequestFactory', 'SimpleClientHttpRequestFactory', 'HttpMethod', 'HttpStatusCode', 'MediaType', 'ParameterizedTypeReference', 'HttpServletRequest']
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
const MEDIA = { APPLICATION_PROBLEM_JSON: 'application/problem+json', APPLICATION_JSON: 'application/json', TEXT_PLAIN: 'text/plain', TEXT_HTML: 'text/html' }
const SAFE = /[A-Za-z0-9\-._~]/

export function installRest(rt, { world, name }) {
  const { raise } = rt
  /** The exceptions with a name of their own: HttpClientErrorException.NotFound. */
  const NAMED = Object.fromEntries(Object.entries(STATUS).filter(([, code]) => code >= 400).map(([name, code]) => [code, name.toLowerCase().replace(/(?:^|_)(\w)/g, (_, c) => c.toUpperCase())]))
  const methods = Object.fromEntries(METHODS.map(m => [m, new Native('HttpMethod', { name: m, text: m, same: `method:${m}` })]))
  const media = text => new Native('MediaType', { text, same: `media:${text}` })
  rt.extraConstants.HttpMethod = methods
  rt.extraStatics.HttpMethod = { valueOf: m => methods[m] ?? new Native('HttpMethod', { name: m, text: m, same: `method:${m}` }) }
  rt.extraMethods.HttpMethod = { name: m => m.text, matches: (m, t) => m.text === t }
  rt.extraConstants.MediaType = Object.fromEntries(Object.entries(MEDIA).flatMap(([k, v]) => [[k, media(v)], [`${k}_VALUE`, v]]))
  rt.extraStatics.MediaType = { parseMediaType: media, valueOf: media }
  for (const factory of ['JdkClientHttpRequestFactory', 'SimpleClientHttpRequestFactory']) {
    rt.extraConstruct[factory] = () => new Native(factory, { limit: Infinity })
    rt.extraMethods[factory] = { setReadTimeout: (f, d) => { f.limit = typeof d === 'number' ? d : d.rank * 1000 }, setConnectTimeout: () => {} }
  }
  rt.extraConstruct.ParameterizedTypeReference = () => new Native('ParameterizedTypeReference')

  const headersOf = list => new Native('HttpHeaders', { list })
  rt.extraConstruct.HttpHeaders = () => headersOf({})
  const put = (h, k, v) => { h.list[k.toLowerCase()] = rt.str(v) }
  rt.extraMethods.HttpHeaders = {
    getFirst: (h, k) => h.list[k.toLowerCase()] ?? null, set: put, add: put, containsHeader: (h, k) => k.toLowerCase() in h.list, setContentType: (h, m) => put(h, 'content-type', m), setBearerAuth: (h, t) => put(h, 'authorization', `Bearer ${t}`),
    getContentType: h => (h.list['content-type'] ? media(h.list['content-type']) : null), getLocation: h => (h.list.location ? rt.extraStatics.URI.create(h.list.location) : null),
  }

  // ---- What a type is, and how text becomes one ----
  function typeOf(v) {
    if (v instanceof ClassRef) return { name: v.name, args: [], dims: v.array ?? 0 }
    const [wanted] = v instanceof JObj ? v.cls.parent?.args ?? [] : []
    if (wanted) return wanted
    throw new JavaError(`${typeName(v)} doesn’t say what the answer should become`, rt.line, 'Write body(Trip.class), or for a list body(new ParameterizedTypeReference<List<Trip>>() {}).')
  }
  const shown = t => (t.dims ? `[L${t.name};` : showType(t))
  function read({ text, headers }, type) {
    if (text === '') return null
    if (type.name === 'String' && !type.dims) return text
    const kind = headers['content-type']?.split(';')[0] ?? 'application/octet-stream'
    if (!/json$/.test(kind)) raise('UnknownContentTypeException', `Could not extract response: no suitable HttpMessageConverter found for response type [${type.args.length || type.dims ? '' : 'class '}${shown(type)}] and content type [${kind}]`)
    try { return fromJson(rt, JSON.parse(text), type) } catch (e) {
      if (e instanceof JavaError) throw e
      const cause = e instanceof Thrown ? e.obj : rt.makeException('HttpMessageNotReadableException', `JSON parse error: ${e.message}`)
      return rt.throwObject(rt.makeException('RestClientException', `Error while extracting response for type [${shown(type)}] and content type [${kind}]`, { cause, hint: `The answer was: ${text.slice(0, 120)}` }))
    }
  }

  // ---- Addresses ----
  const encode = text => [...new TextEncoder().encode(text)].map(b => (SAFE.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `%${b.toString(16).toUpperCase().padStart(2, '0')}`)).join('')
  function fill(text, values) {
    const [map] = values
    let at = 0
    const filled = text.replace(/\{([^{}]+)\}/g, (_, id) => {
      if (map instanceof JMap) { if (!rt.library.methods.Map.containsKey(map, id)) raise('IllegalArgumentException', `Map has no value for '${id}'`); return encode(rt.str(rt.library.methods.Map.get(map, id))) }
      if (at >= values.length) raise('IllegalArgumentException', `Not enough variable values available to expand '${id}'`)
      return encode(rt.str(values[at++]))
    })
    return filled.replace(/ /g, '%20')
  }
  const addressOf = (r, args) => {
    const [first, ...rest] = args
    if (first?.type === 'URI') return first.text
    if (typeof first === 'string') return `${/^https?:/.test(first) ? '' : r.base}${fill(first, rest)}`
    const built = rt.fn(first)(new Native('UriBuilder', { path: '', query: [] }))
    return `${r.base}${rt.str(built)}`
  }
  rt.extraMethods.UriBuilder = {
    path: (u, p) => new Native('UriBuilder', { ...u, path: u.path + p }), queryParam: (u, k, ...v) => new Native('UriBuilder', { ...u, query: [...u.query, ...v.map(x => `${k}=${rt.str(x)}`)] }),
    build: (u, ...values) => rt.extraStatics.URI.create(fill(`${u.path}${u.query.length ? `?${u.query.join('&')}` : ''}`, values)),
  }

  // ---- Asking ----
  let warned = false
  function send(r) {
    if (r.answer) return r.answer
    if (!/^https?:\/\//.test(r.url)) raise('IllegalArgumentException', 'URI with undefined scheme', 'Say where the service is: RestClient.create("http://localhost:8080"), or with baseUrl( … ).')
    if (rt.inTransaction?.() && !warned) { warned = true; rt.log('hint', `This asks ${new URL(r.url).hostname} while a transaction is open. Until the answer is here, a connection to the database is taken, and nothing is really written down. Ask before the transaction, or after it.`) }
    const { reply, fail, to } = world.askNow(name, r.url, { method: r.method, headers: r.headers, body: r.body }, r.limit)
    if (reply) return (r.answer = reply)
    const [cause, message, said, hint] = {
      off: ['ConnectException', null, 'null', `Nobody answers at ${to}. Is it running?`], unknown: ['ConnectException', null, 'null', `Nobody knows a computer called ${to}.`],
      late: ['HttpTimeoutException', 'Request cancelled', 'Request cancelled', `${to} took longer than your limit.`], lost: ['IOException', 'HTTP/1.1 header parser received no bytes', 'HTTP/1.1 header parser received no bytes', `${to} went away before it could answer.`],
    }[fail]
    return rt.throwObject(rt.makeException('ResourceAccessException', `I/O error on ${r.method} request for "${r.url.split('?')[0]}": ${said}`, { cause: rt.makeException(cause, message), hint }))
  }
  function statusOf(code) {
    const known = Object.entries(STATUS).find(([, c]) => c === code)
    return known ? rt.extraConstants.HttpStatus[known[0]] : new Native('HttpStatus', { name: String(code), code, show: () => String(code) })
  }
  /** Complains about an error, unless one of the handlers wants it. */
  function judged(r) {
    const reply = send(r)
    for (const [test, handler] of r.handlers) {
      if (rt.fn(test)(statusOf(reply.status)) !== true) continue
      rt.fn(handler)(new Native('ClientHttpRequest', { r }), new Native('ClientHttpResponse', { reply }))
      return reply
    }
    if (reply.status < 400) return reply
    const parent = reply.status < 500 ? 'HttpClientErrorException' : 'HttpServerErrorException'
    const own = `${parent}.${NAMED[reply.status]}`
    return rt.throwObject(rt.makeException(rt.classes.has(own) ? own : parent, `${reply.status} ${REASON[reply.status] ?? ''}: ${reply.text === '' ? '[no body]' : `"${reply.text}"`}`, { reply }))
  }
  const entity = (reply, body) => new Native('ResponseEntity', { code: reply.status, body, headers: reply.headers })
  const change = (r, more) => new Native(r.type, { ...r, ...more })

  const start = more => new Native('RestClient', { base: '', limit: Infinity, headers: {}, handlers: [], ...more })
  const builder = more => new Native('RestClientBuilder', { base: '', limit: Infinity, headers: {}, handlers: [], ...more })
  rt.extraStatics.RestClient = { create: (base = '') => start({ base }), builder: () => builder({}) }
  rt.extraMethods.RestClientBuilder = {
    baseUrl: (b, base) => change(b, { base: rt.str(base) }), requestFactory: (b, f) => change(b, { limit: f.limit ?? Infinity }), defaultHeader: (b, k, v) => change(b, { headers: { ...b.headers, [k.toLowerCase()]: rt.str(v) } }),
    defaultStatusHandler: (b, test, handler) => change(b, { handlers: [...b.handlers, [test, handler]] }), build: b => start({ ...b, type: 'RestClient' }),
  }
  const ask = method => c => new Native('RequestSpec', { ...c, type: 'RequestSpec', method, url: c.base, body: undefined })
  rt.extraMethods.RestClient = { ...Object.fromEntries(METHODS.map(m => [m.toLowerCase(), ask(m)])), method: (c, m) => ask(m.text)(c) }
  const header = (r, k, v) => change(r, { headers: { ...r.headers, [k.toLowerCase()]: rt.str(v) } })
  rt.extraMethods.RequestSpec = {
    uri: (r, ...args) => change(r, { url: addressOf(r, args) }), header, accept: (r, m) => header(r, 'accept', m), contentType: (r, m) => header(r, 'content-type', m),
    headers: (r, f) => { const h = headersOf({ ...r.headers }); rt.fn(f)(h); return change(r, { headers: h.list }) },
    body(r, v) {
      if (v === null) raise('NullPointerException', 'Cannot invoke "Object.getClass()" because "body" is null')
      const text = typeof v === 'string'
      return change(r, { body: text ? v : JSON.stringify(toJson(rt, v)), headers: { 'content-type': text ? 'text/plain;charset=ISO-8859-1' : 'application/json', ...r.headers } })
    },
    // Nothing is sent before somebody wants to see the answer.
    retrieve: r => new Native('ResponseSpec', { ...r, type: 'ResponseSpec', handlers: [...r.handlers] }),
    exchange: (r, f) => rt.fn(f)(new Native('ClientHttpRequest', { r }), new Native('ClientHttpResponse', { reply: send(r) })),
  }
  rt.extraMethods.ResponseSpec = {
    onStatus: (r, test, handler) => { r.handlers.unshift([test, handler]); return r },
    body: (r, t) => read(judged(r), typeOf(t)), toEntity: (r, t) => { const reply = judged(r); return entity(reply, read(reply, typeOf(t))) }, toBodilessEntity: r => entity(judged(r), null),
  }
  rt.extraMethods.ClientHttpResponse = { getStatusCode: a => statusOf(a.reply.status), getStatusText: a => REASON[a.reply.status] ?? '', getHeaders: a => headersOf(a.reply.headers), bodyTo: (a, t) => read(a.reply, typeOf(t)) }
  rt.extraMethods.ClientHttpRequest = { getMethod: a => methods[a.r.method], getURI: a => rt.extraStatics.URI.create(a.r.url) }
  rt.extraMethods.RestClientResponseException = {
    getStatusCode: e => statusOf(e.reply.status), getStatusText: e => REASON[e.reply.status] ?? '', getResponseBodyAsString: e => e.reply.text, getResponseBodyAs: (e, t) => read(e.reply, typeOf(t)), getResponseHeaders: e => headersOf(e.reply.headers),
  }
  return { headersOf, listOf: v => (v instanceof JArray || v instanceof JList ? v.items : [v]) }
}
