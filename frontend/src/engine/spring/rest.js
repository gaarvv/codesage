// Spring's RestClient: how one service asks another one. The questions go through the small world of world/world.js.
import { JavaError } from '../java/parser.js'
import { ClassRef, JArray, JList, JMap, JObj, Native, num, showType, Thrown, typeName } from '../java/values.js'
import { fromJson, toJson } from './json.js'
import { REASON, STATUS } from './names.js'

export const REST_TYPES = ['RestClient', 'RestClientBuilder', 'JdkClientHttpRequestFactory', 'SimpleClientHttpRequestFactory', 'HttpMethod', 'HttpStatusCode', 'MediaType', 'ParameterizedTypeReference', 'HttpServletRequest', 'HttpRequest', 'ClientHttpResponse', 'ClientHttpRequestExecution', 'ApiVersionInserter', 'UriBuilder', 'RequestSpec', 'RequestBodySpec', 'RequestHeadersSpec', 'ResponseSpec']
/** What learners write themselves and hand to Spring's clients. */
export const REST_PRELUDE = {
  ClientHttpRequestInterceptor: `@FunctionalInterface interface ClientHttpRequestInterceptor {
  ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution execution) throws IOException;
}`,
  RestClientCustomizer: '@FunctionalInterface interface RestClientCustomizer { void customize(RestClient.Builder builder); }',
}
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
const MEDIA = { APPLICATION_PROBLEM_JSON: 'application/problem+json', APPLICATION_JSON: 'application/json', TEXT_PLAIN: 'text/plain', TEXT_HTML: 'text/html' }
const SAFE = /[A-Za-z0-9\-._~]/
/** What Spring leaves as it is in the text of an address: in a path, and in the value of a query. */
const IN_PATH = /[A-Za-z0-9\-._~!$&'()*+,;=:@/]/
const IN_VALUE = /[A-Za-z0-9\-._~!$'()*+,;:@/?]/
/** “Look over there.” Boot's clients do so by themselves. */
const MOVED = [301, 302, 303, 307, 308]
/** Java's own client looks after these by itself, and says nothing when somebody else sets them. */
const ITS_OWN = ['connection', 'content-length', 'expect', 'host', 'upgrade']
/** Several values of one header stand under each other in here. On their way they're in one line, except for cookies. */
export const inOneLine = headers => Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, k === 'set-cookie' || typeof v !== 'string' ? v : v.replaceAll('\n', ', ')]))

/** @param boot what Spring Boot gives to each client it helps to build: { limit, knock, follow, customize(builder) } */
export function installRest(rt, { world, name, boot }) {
  const { raise } = rt
  const call = (handler, method, ...args) => (handler instanceof JObj ? rt.invoke(handler, method, args) : rt.fn(handler)(...args))
  /** The exceptions with a name of their own: HttpClientErrorException.NotFound. */
  const NAMED = Object.fromEntries(Object.entries(STATUS).filter(([, code]) => code >= 400).map(([name, code]) => [code, name.toLowerCase().replace(/(?:^|_)(\w)/g, (_, c) => c.toUpperCase())]))
  const methods = Object.fromEntries(METHODS.map(m => [m, new Native('HttpMethod', { name: m, text: m, same: `method:${m}` })]))
  const media = text => new Native('MediaType', { text, same: `media:${text}` })
  rt.extraConstants.HttpMethod = methods
  rt.extraStatics.HttpMethod = { valueOf: m => methods[m] ?? new Native('HttpMethod', { name: m, text: m, same: `method:${m}` }) }
  rt.extraMethods.HttpMethod = { name: m => m.text, matches: (m, t) => m.text === t }
  rt.extraConstants.MediaType = Object.fromEntries(Object.entries(MEDIA).flatMap(([k, v]) => [[k, media(v)], [`${k}_VALUE`, v]]))
  rt.extraStatics.MediaType = { parseMediaType: media, valueOf: media }
  const inMillis = d => (typeof d === 'number' ? d : d.rank * 1000)
  for (const factory of ['JdkClientHttpRequestFactory', 'SimpleClientHttpRequestFactory']) {
    rt.extraConstruct[factory] = () => new Native(factory, { limit: Infinity, knock: Infinity })
    rt.extraMethods[factory] = { setReadTimeout: (f, d) => { f.limit = inMillis(d) }, ...(factory[0] === 'S' && { setConnectTimeout: (f, d) => { f.knock = inMillis(d) } }) }
  }
  rt.extraConstruct.ParameterizedTypeReference = () => new Native('ParameterizedTypeReference')

  const innermost = e => { let x = e; while (x.cause) x = x.cause; return x }

  // ---- Headers ----
  const headersOf = (list, names = {}) => new Native('HttpHeaders', { list, names })
  rt.headersOf = headersOf
  rt.extraConstruct.HttpHeaders = (from = null) => (from ? headersOf({ ...from.list }, { ...from.names }) : headersOf({}))
  const low = k => rt.str(k).toLowerCase()
  const all = v => (v instanceof JArray || v instanceof JList ? v.items : [v]).map(rt.str)
  const put = (h, k, v) => { h.names[low(k)] ??= k; h.list[low(k)] = all(v).join('\n') }
  const drop = (h, k) => { const had = valuesOf(h, k); delete h.list[low(k)]; delete h.names[low(k)]; return had }
  const valuesOf = (h, k) => (low(k) in h.list ? new JList(h.list[low(k)].split('\n')) : null)
  const namesOf = h => Object.keys(h.list).map(k => h.names[k] ?? k)
  const each = h => Object.keys(h.list).map(k => [h.names[k] ?? k, valuesOf(h, k)])
  const add = (h, k, v) => { if (low(k) in h.list) h.list[low(k)] += `\n${all(v).join('\n')}`; else put(h, k, v) }
  rt.extraMethods.HttpHeaders = {
    getFirst: (h, k) => valuesOf(h, k)?.items[0] ?? null, get: valuesOf, getOrEmpty: (h, k) => valuesOf(h, k) ?? new JList([]), set: put, put, add, containsHeader: (h, k) => low(k) in h.list, remove: drop,
    addAll: (h, k, v) => { if (v !== undefined) add(h, k, v); else each(k).forEach(([n, vs]) => add(h, n, vs)) }, putAll: (h, o) => each(o).forEach(([n, vs]) => put(h, n, vs)), setAll: (h, m) => rt.library.mapEntries(m).forEach(e => put(h, e.key, e.value)),
    headerNames: h => rt.library.construct.LinkedHashSet(new JList(namesOf(h))), headerSet: h => rt.library.methods.Map.entrySet(rt.library.makeMap(each(h))), toSingleValueMap: h => rt.library.makeMap(each(h).map(([k, v]) => [k, v.items[0]])),
    forEach: (h, f) => each(h).forEach(([k, v]) => rt.fn(f)(k, v)), isEmpty: h => !Object.keys(h.list).length, size: h => Object.keys(h.list).length, clear: h => { Object.keys(h.list).forEach(k => drop(h, k)) },
    setContentType: (h, m) => put(h, 'Content-Type', m), setBearerAuth: (h, t) => put(h, 'Authorization', `Bearer ${t}`), setAccept: (h, l) => put(h, 'Accept', all(l).join(', ')), setLocation: (h, u) => put(h, 'Location', u), setETag: (h, t) => put(h, 'ETag', t), getETag: h => h.list.etag ?? null,
    getContentType: h => (h.list['content-type'] ? media(h.list['content-type']) : null), getLocation: h => (h.list.location ? rt.extraStatics.URI.create(h.list.location) : null),
  }
  rt.extraConstants.HttpHeaders = Object.fromEntries(['Accept', 'Allow', 'Authorization', 'Cache-Control', 'Connection', 'Content-Length', 'Content-Type', 'Cookie', 'Date', 'ETag', 'Expires', 'Host', 'If-Match', 'If-None-Match', 'Last-Modified', 'Link', 'Location', 'Origin', 'Proxy-Authenticate', 'Proxy-Authorization', 'Referer', 'Retry-After', 'Server', 'Set-Cookie', 'TE', 'Trailer', 'Transfer-Encoding', 'Upgrade', 'User-Agent', 'Vary', 'Via', 'WWW-Authenticate'].map(n => [n.toUpperCase().replaceAll('-', '_'), n]))

  // ---- What a type is, and how text becomes one ----
  function typeOf(v) {
    if (v instanceof ClassRef) return { name: v.name, args: [], dims: v.array ?? 0 }
    const [wanted] = v instanceof JObj ? (v.cls.parent ?? v.cls.supers[0])?.args ?? [] : []
    if (wanted) return wanted
    throw new JavaError(`${typeName(v)} doesn’t say what the answer should become`, rt.line, 'Write body(Trip.class), or for a list body(new ParameterizedTypeReference<List<Trip>>() {}).')
  }
  const shown = t => (t.dims ? `[L${t.name};` : showType(t))
  const isBytes = type => type.name === 'byte' && type.dims === 1
  function read({ text, headers }, type) {
    if (isBytes(type)) return text === '' ? null : rt.bytesOf(text)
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
  const encode = (text, fine = SAFE) => [...new TextEncoder().encode(text)].map(b => (fine.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `%${b.toString(16).toUpperCase().padStart(2, '0')}`)).join('')
  /** The same for a text with {places} in it, which are filled in later. */
  const around = (text, fine) => text.split(/(\{[^{}]+\})/).map((part, i) => (i % 2 ? part : encode(part, fine))).join('')
  function escaped(text) {
    const [, home = '', path, query] = /^(https?:\/\/[^/?]*)?([^?]*)(?:\?(.*))?$/s.exec(text)
    return `${home}${around(path, IN_PATH)}${query === undefined ? '' : `?${query.split('&').map(p => p.split(/=(.*)/s).slice(0, 2).map(x => around(x, IN_VALUE)).join('=')).join('&')}`}`
  }
  function fill(text, values) {
    const [map] = values
    let at = 0
    return text.replace(/\{([^{}]+)\}/g, (_, id) => {
      if (map instanceof JMap) { if (!rt.library.methods.Map.containsKey(map, id)) raise('IllegalArgumentException', `Map has no value for '${id}'`); return encode(rt.str(rt.library.methods.Map.get(map, id))) }
      if (at >= values.length) raise('IllegalArgumentException', `Not enough variable values available to expand '${id}'`)
      return encode(rt.str(values[at++]))
    })
  }
  const addressOf = (r, args) => {
    const [first, ...rest] = args
    if (first?.type === 'URI') return first.text
    if (typeof first === 'string') { const path = fill(escaped(first), rest); return /^https?:/.test(path) ? path : /^\/\//.test(path) && r.base ? new URL(path, r.base).href : r.base + path }
    return rt.str(rt.fn(first)(new Native('UriBuilder', { base: r.base, path: '', query: [] })))
  }
  const more = f => (u, ...a) => { f(u, ...a); return u }
  const queryParam = (u, k, ...v) => { const values = v.flatMap(x => (x instanceof JList || x instanceof JArray ? x.items : [x])); u.query.push(...(v.length ? values.map(x => `${around(k, IN_VALUE)}=${around(rt.str(x), IN_VALUE)}`) : [around(k, IN_VALUE)])) }
  rt.extraMethods.UriBuilder = {
    path: more((u, p) => { u.path += around(p, IN_PATH) }), pathSegment: more((u, ...parts) => { u.path = `${u.path.replace(/\/$/, '')}/${parts.map(p => around(p, IN_VALUE).replaceAll('/', '%2F').replaceAll('?', '%3F')).join('/')}` }),
    queryParam: more(queryParam), queryParamIfPresent: more((u, k, v) => { if (v.value !== null) queryParam(u, k, v.value) }),
    build: (u, ...values) => rt.extraStatics.URI.create(u.base + fill(`${u.path}${u.query.length ? `?${u.query.join('&')}` : ''}`, values)),
  }

  // ---- Asking ----
  rt.also.RequestSpec = ['RequestBodySpec', 'RequestHeadersSpec', 'RequestHeadersUriSpec', 'RequestBodyUriSpec']
  let warned = false
  /** Lets the question go out, past everybody who wants to look at it first. */
  function send(r) {
    if (r.answer) return r.answer
    const versioned = r.version === undefined ? r : r.versioning ? r.versioning.put(r, rt.str(r.version)) : raise('IllegalStateException', 'No ApiVersionInserter configured', 'Say where the version goes: apiVersionInserter(ApiVersionInserter.useHeader("X-API-Version")).')
    if (!/^https?:\/\//.test(versioned.url)) raise('IllegalArgumentException', 'URI with undefined scheme', 'Say where the service is: RestClient.create("http://localhost:8080"), or with baseUrl( … ).')
    const request = new Native('HttpRequest', { r: versioned, headers: headersOf({ ...versioned.headers }) })
    const go = (i, q, body) => {
      if (i === r.interceptors.length) return new Native('ClientHttpResponse', { reply: transmit({ ...versioned, headers: q.headers.list, body }) })
      const answer = call(r.interceptors[i], 'intercept', q, rt.bytesOf(body ?? ''), new Native('ClientHttpRequestExecution', { on: (next, bytes) => go(i + 1, next, bytes.items.length ? rt.textOf(bytes.items) : undefined) }))
      if (answer?.type !== 'ClientHttpResponse') throw new JavaError('An interceptor has to give back the answer', rt.line, 'Return what execution.execute(request, body) gives you.')
      return answer
    }
    try { return (r.answer = go(0, request, r.body).reply) } catch (e) {
      if (!(e instanceof Thrown) || !rt.isA(e.obj.cls, 'IOException')) throw e
      return rt.throwObject(rt.makeException('ResourceAccessException', `I/O error on ${r.method} request for "${versioned.url.split('?')[0]}": ${rt.messageOf(e.obj)}`, { cause: e.obj, hint: e.obj.hint }))
    }
  }
  /** One question on its way over the network. */
  function transmit(r, hops = 0) {
    if (rt.inTransaction?.() && !warned) { warned = true; rt.log('hint', `This asks ${new URL(r.url).hostname} while a transaction is open. Until the answer is here, a connection to the database is taken, and nothing is really written down. Ask before the transaction, or after it.`) }
    const { reply, fail, to } = world.askNow(name, r.url, { method: r.method, headers: Object.fromEntries(Object.entries(inOneLine(r.headers)).filter(([k]) => !ITS_OWN.includes(k))), body: r.body }, r.limit, r.knock)
    // Only clients that Spring Boot builds go where they're sent. Then nobody hears of the 302 in between.
    if (reply && r.follow && MOVED.includes(reply.status) && hops < 4) {
      if (!reply.headers.location) return raise('IOException', 'Invalid redirection', `${to} says ${reply.status}, but not where to go.`)
      const asGet = reply.status === 303 || (reply.status < 303 && r.method === 'POST')
      return transmit({ ...r, url: new URL(reply.headers.location, r.url).href, ...(asGet && { method: 'GET', body: undefined }) }, hops + 1)
    }
    if (reply) return reply
    const [error, message, hint] = {
      off: ['ConnectException', null, `Nobody answers at ${to}. Is it running?`], unknown: ['ConnectException', null, `Nobody knows a computer called ${to}.`],
      dark: ['HttpConnectTimeoutException', 'HTTP connect timed out', `${to} didn’t even pick up within your limit. Its computer may be off.`],
      late: ['HttpTimeoutException', 'Request cancelled', `${to} took longer than your limit.`], lost: ['IOException', 'HTTP/1.1 header parser received no bytes', `${to} went away before it could answer.`],
    }[fail]
    return rt.throwObject(rt.makeException(error, message, { hint }))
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
      rt.fn(handler)(new Native('ClientHttpRequest', { r, headers: headersOf(r.headers) }), new Native('ClientHttpResponse', { reply }))
      return reply
    }
    if (reply.status < 400) return reply
    const parent = reply.status < 500 ? 'HttpClientErrorException' : 'HttpServerErrorException'
    const own = `${parent}.${NAMED[reply.status]}`
    return rt.throwObject(rt.makeException(rt.classes.has(own) ? own : parent, `${reply.status} ${REASON[reply.status] ?? ''}: ${reply.text === '' ? '[no body]' : `"${reply.text}"`}`, { reply }))
  }
  const entity = (reply, body) => new Native('ResponseEntity', { code: reply.status, body, headers: reply.headers })
  /** Each step changes the question itself, as in the real one. */
  const change = (r, more) => Object.assign(r, more)

  const NOTHING = { base: '', limit: Infinity, knock: Infinity, headers: {}, handlers: [], interceptors: [], versioning: null, version: undefined }
  const copy = b => ({ ...b, headers: { ...b.headers }, handlers: [...b.handlers], interceptors: [...b.interceptors] })
  const start = more => new Native('RestClient', { ...copy({ ...NOTHING, ...more }), type: 'RestClient' })
  /** Whoever changes a builder changes it for everybody who has it. That's why Spring hands out a new one each time. */
  const builder = more => new Native('RestClientBuilder', { ...copy({ ...NOTHING, ...more }), type: 'RestClientBuilder' })
  const bootBuilder = (limit = boot.limit, knock = boot.knock) => { const b = builder({ limit, knock, follow: boot.follow }); boot.customize(b); return b }
  rt.extraStatics.RestClient = { create: (base = '') => (base instanceof Native && base.type === 'RestClient' ? base : start({ base: rt.str(base) })), builder: () => builder() }
  const setting = f => (b, ...a) => { f(b, ...a); return b }
  rt.extraMethods.RestClientBuilder = {
    baseUrl: setting((b, base) => { b.base = rt.str(base) }), requestFactory: setting((b, f) => { b.limit = f.limit ?? Infinity; b.knock = f.knock ?? Infinity; b.follow = false }), defaultHeader: setting((b, k, ...v) => { b.headers[low(k)] = v.map(rt.str).join('\n') }),
    defaultHeaders: setting((b, f) => { rt.fn(f)(headersOf(b.headers)) }), defaultStatusHandler: setting((b, test, handler) => { b.handlers.push([test, handler]) }),
    requestInterceptor: setting((b, i) => { b.interceptors.push(i) }), requestInterceptors: setting((b, f) => { const l = new JList([...b.interceptors], false, 'ArrayList'); rt.fn(f)(l); b.interceptors = [...l.items] }),
    defaultApiVersion: setting((b, v) => { b.version = v }), apiVersionInserter: setting((b, i) => { b.versioning = i }), apply: setting((b, f) => { rt.fn(f)(b) }),
    clone: b => builder(b), build: b => start(b),
  }
  /** Where a client writes which version it wants. */
  const inserter = put => new Native('ApiVersionInserter', { put })
  rt.extraStatics.ApiVersionInserter = {
    useHeader: k => inserter((r, v) => ({ ...r, headers: { ...r.headers, [low(k)]: v } })), useQueryParam: k => inserter((r, v) => ({ ...r, url: `${r.url}${r.url.includes('?') ? '&' : '?'}${k}=${encode(v)}` })),
    usePathSegment: n => inserter((r, v) => { const [, home, path] = /^(https?:\/\/[^/?]*)(.*)$/.exec(r.url); const parts = path.split('/'); parts.splice(num(n) + 1, 0, v); return { ...r, url: home + parts.join('/') } }),
  }
  const ask = method => c => new Native('RequestSpec', { ...c, type: 'RequestSpec', method, url: c.base, body: undefined })
  rt.extraMethods.RestClient = { ...Object.fromEntries(METHODS.map(m => [m.toLowerCase(), ask(m)])), method: (c, m) => ask(m.text)(c), mutate: c => builder(c) }
  const header = (r, k, v) => change(r, { headers: { ...r.headers, [k.toLowerCase()]: rt.str(v) } })
  rt.extraMethods.RequestSpec = {
    uri: (r, ...args) => change(r, { url: addressOf(r, args) }), header, accept: (r, m) => header(r, 'accept', m), contentType: (r, m) => header(r, 'content-type', m),
    headers: (r, f) => { const h = headersOf({ ...r.headers }); rt.fn(f)(h); return change(r, { headers: h.list }) }, apiVersion: (r, v) => change(r, { version: v }),
    body(r, v) {
      if (v === null) raise('NullPointerException', 'Cannot invoke "Object.getClass()" because "body" is null')
      if (v instanceof JArray && v.of?.name === 'byte') return change(r, { body: v.items.length ? rt.textOf(v.items) : undefined, headers: { 'content-type': 'application/octet-stream', ...r.headers } })
      const text = typeof v === 'string'
      return change(r, { body: text ? v : JSON.stringify(toJson(rt, v)), headers: { 'content-type': text ? 'text/plain;charset=ISO-8859-1' : 'application/json', ...r.headers } })
    },
    // Nothing is sent before somebody wants to see the answer.
    retrieve: r => new Native('ResponseSpec', { ...r, type: 'ResponseSpec', handlers: [...r.handlers] }),
    exchange: (r, f) => rt.fn(f)(new Native('ClientHttpRequest', { r, headers: headersOf(r.headers) }), new Native('ClientHttpResponse', { reply: send({ ...r, answer: null }) })),
  }
  rt.extraMethods.ResponseSpec = {
    onStatus: (r, test, handler) => { r.handlers.unshift([test, handler]); return r },
    body: (r, t) => read(judged(r), typeOf(t)), toEntity: (r, t) => { const reply = judged(r); return entity(reply, read(reply, typeOf(t))) }, toBodilessEntity: r => entity(judged(r), null),
  }
  rt.extraMethods.ClientHttpResponse = { getStatusCode: a => statusOf(a.reply.status), getStatusText: a => REASON[a.reply.status] ?? '', getHeaders: a => headersOf(a.reply.headers), bodyTo: (a, t) => read(a.reply, typeOf(t)), getBody: a => rt.extraConstruct.ByteArrayInputStream(rt.bytesOf(a.reply.text)), close: () => {} }
  rt.extraMethods.ClientHttpRequest = rt.extraMethods.HttpRequest = { getMethod: a => methods[a.r.method], getURI: a => rt.extraStatics.URI.create(a.r.url), getHeaders: a => a.headers }
  rt.extraMethods.ClientHttpRequestExecution = { execute: (e, q, body) => e.on(q, body) }
  rt.extraMethods.ResourceAccessException = rt.extraMethods.RestClientException = { getMostSpecificCause: innermost, getRootCause: e => (e.cause ? innermost(e) : null) }
  rt.extraMethods.RestClientResponseException = {
    getStatusCode: e => statusOf(e.reply.status), getStatusText: e => REASON[e.reply.status] ?? '', getResponseBodyAsString: e => e.reply.text, getResponseBodyAs: (e, t) => read(e.reply, typeOf(t)), getResponseHeaders: e => headersOf(e.reply.headers),
  }
  return { headersOf, bootBuilder, builder, judged, read, entity, encode, addressOf, methods: rt.extraMethods }
}
