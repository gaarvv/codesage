// Filters: they stand around the whole of Spring MVC, and see every request before a
// controller does, and every answer after it.
import { JArray, JObj, Native, Thrown } from '../java/values.js'

export const FILTER_TYPES = ['FilterChain', 'ServletRequest', 'ServletResponse', 'HttpServletRequest', 'HttpServletResponse', 'PrintWriter', 'Cookie']
export const FILTERS_PRELUDE = {
  Filter: `interface Filter {
  void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws IOException, ServletException;
}`,
  OncePerRequestFilter: `abstract class OncePerRequestFilter {
  public final void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws ServletException, IOException {
    HttpServletRequest sent = (HttpServletRequest) request;
    String done = getClass().getName() + ".FILTERED";
    if (sent.getAttribute(done) != null || shouldNotFilter(sent)) {
      chain.doFilter(request, response);
    } else {
      sent.setAttribute(done, true);
      try {
        doFilterInternal(sent, (HttpServletResponse) response, chain);
      } finally {
        sent.removeAttribute(done);
      }
    }
  }
  protected boolean shouldNotFilter(HttpServletRequest request) throws ServletException { return false; }
  protected abstract void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException;
}`,
}
/** Spring Security stands here among the filters. Whatever has a lower order comes before it. */
const SECURITY = -100

export const cookiesOf = header => Object.fromEntries((header ?? '').split(';').map(c => c.trim()).filter(Boolean).map(c => { const at = c.indexOf('='); return [c.slice(0, at), c.slice(at + 1)] }))
/** Several cookies travel in one header each. Here they stand under each other. */
export const addCookie = (headers, text) => { headers['set-cookie'] = headers['set-cookie'] ? `${headers['set-cookie']}\n${text}` : text }
const mix = (into, more = {}) => { for (const [k, v] of Object.entries(more)) if (k === 'set-cookie') addCookie(into, v); else into[k] = v }

/** What Java programs see of a request, and of the answer on its way out. `me` says who is asking. */
export function installServlets(rt, me) {
  const ask = f => (r, ...given) => f(r.req, ...given)
  rt.also.HttpServletRequest = ['ServletRequest']
  rt.also.HttpServletResponse = ['ServletResponse']
  const size = q => (q.body === undefined ? -1 : new TextEncoder().encode(q.body).length)
  rt.extraMethods.HttpServletRequest = {
    getMethod: ask(q => q.verb), getRequestURI: ask(q => q.path), getServletPath: ask(q => q.path), getQueryString: ask(q => q.search || null), getHeader: ask((q, k) => q.headers[k.toLowerCase()] ?? null), getParameter: ask((q, k) => q.query.get(k)),
    getAttribute: ask((q, k) => q.notes.get(k) ?? null), setAttribute: ask((q, k, v) => { if (v === null) q.notes.delete(k); else q.notes.set(k, v) }), removeAttribute: ask((q, k) => { q.notes.delete(k) }),
    getContentLength: ask(size), getContentLengthLong: ask(size), getContentType: ask(q => q.headers['content-type'] ?? (q.body === undefined ? null : 'application/json')), getRemoteAddr: ask(() => '127.0.0.1'), getInputStream: ask(q => (q.stream ??= rt.extraConstruct.ByteArrayInputStream(rt.bytesOf(q.body ?? '')))),
    getScheme: ask(() => 'http'), getProtocol: ask(() => 'HTTP/1.1'), isSecure: ask(() => false), getServerName: ask(q => (q.headers.host ?? 'localhost').split(':')[0]), getServerPort: ask(q => Number((q.headers.host ?? '').split(':')[1] ?? 80)), getRequestURL: ask(q => `http://${q.headers.host ?? 'localhost'}${q.path}`),
    getUserPrincipal: () => me(), getRemoteUser: () => me()?.name ?? null,
    getCookies: ask(q => { const all = Object.entries(cookiesOf(q.headers.cookie)); return all.length ? new JArray(all.map(([name, value]) => cookie(name, value))) : null }),
  }
  const cookie = (name, value) => new Native('Cookie', { name, value, path: null, age: -1, hidden: false, secure: false, more: {} })
  rt.extraConstruct.Cookie = cookie
  const part = (name, key) => ({ [`get${name}`]: c => c[key], [`set${name}`]: (c, v) => { c[key] = v } })
  rt.extraMethods.Cookie = { getName: c => c.name, ...part('Value', 'value'), ...part('Path', 'path'), ...part('MaxAge', 'age'), setHttpOnly: (c, v) => { c.hidden = v }, isHttpOnly: c => c.hidden, setSecure: (c, v) => { c.secure = v }, getSecure: c => c.secure, setAttribute: (c, k, v) => { c.more[k] = v }, getAttribute: (c, k) => c.more[k] ?? null }
  const until = age => `; Max-Age=${age}; Expires=${new Date(age === 0 ? 10_000 : rt.now() + age * 1000).toUTCString()}`
  const written = c => `${c.name}=${c.value ?? ''}${c.age >= 0 ? until(c.age) : ''}${c.path ? `; Path=${c.path}` : ''}${c.secure ? '; Secure' : ''}${c.hidden ? '; HttpOnly' : ''}${Object.entries(c.more).map(([k, v]) => `; ${k}=${v}`).join('')}`
  rt.extraMethods.FilterChain = { doFilter: c => c.on() }
  // Once an answer has left the house, nobody can change it any more. Real servers simply ignore what comes too late.
  const change = f => (r, ...given) => { if (!r.out.sent) f(r.out, ...given) }
  const put = (o, k, v) => { if (v !== null) o.headers[k.toLowerCase()] = v }
  const CODES = { OK: 200, CREATED: 201, ACCEPTED: 202, NO_CONTENT: 204, MOVED_PERMANENTLY: 301, FOUND: 302, SEE_OTHER: 303, NOT_MODIFIED: 304, BAD_REQUEST: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, METHOD_NOT_ALLOWED: 405, CONFLICT: 409, GONE: 410, INTERNAL_SERVER_ERROR: 500, BAD_GATEWAY: 502, SERVICE_UNAVAILABLE: 503 }
  rt.extraConstants.HttpServletResponse = Object.fromEntries(Object.entries(CODES).map(([k, v]) => [`SC_${k}`, v]))
  rt.extraMethods.HttpServletResponse = {
    setStatus: change((o, s) => { o.status = s }), getStatus: r => r.out.status, setHeader: change(put), addHeader: change((o, k, v) => { if (k.toLowerCase() === 'set-cookie') addCookie(o.headers, v); else put(o, k, k.toLowerCase() in o.headers ? `${o.headers[k.toLowerCase()]}, ${v}` : v) }),
    addCookie: change((o, c) => addCookie(o.headers, written(c))), sendRedirect: change((o, to) => { put(o, 'location', to); Object.assign(o, { status: 302, sent: true }) }),
    getHeader: (r, k) => r.out.headers[k.toLowerCase()] ?? null, containsHeader: (r, k) => k.toLowerCase() in r.out.headers, setContentType: change((o, v) => put(o, 'content-type', v)), setCharacterEncoding: () => {},
    sendError: (r, status) => { if (r.out.sent) rt.raise('IllegalStateException', 'Cannot call sendError() after the response has been committed'); Object.assign(r.out, { status, sent: true, error: { status } }) },
    isCommitted: r => r.out.sent, getWriter: r => new Native('PrintWriter', { out: r.out }), flushBuffer: r => { r.out.sent = true },
  }
  const write = end => (w, v = '') => { if (!w.out.sent) w.out.text = (w.out.text ?? '') + rt.str(v) + end }
  rt.extraMethods.PrintWriter = { write: write(''), print: write(''), println: write('\n'), append: (w, v) => { write('')(w, v); return w }, flush: w => { w.out.sent = true }, close: () => {} }
}
export const requestOf = req => (req.shown ??= new Native('HttpServletRequest', { req }))
export const responseOf = req => (req.answer ??= new Native('HttpServletResponse', { out: { status: 200, headers: {}, text: null, sent: false, error: null } }))

/**
 * Puts the learner's filters around `serve`. `rowFor` gives the row of Spring Security's
 * own filters for a request (see security.js), or null. That row stands among them.
 */
export function createFilters(rt, { sources, get, placeOf, rowFor }) {
  const ours = name => rt.classes.get(name)?.library
  const found = sources.filter(s => s.cls && ['Filter', 'OncePerRequestFilter'].some(n => ours(n) && rt.isA(s.cls, n))).map(s => [placeOf(s), s]).sort(([a], [b]) => (a === b ? 0 : a - b))
  const steps = [...found.filter(([at]) => at < SECURITY), null, ...found.filter(([at]) => !(at < SECURITY))].map(x => x?.[1] ?? null)

  return function through(req, serve) {
    const row = rowFor(req)
    if (!found.length && !row) return serve(req)
    const { out } = responseOf(req)
    /** A reply from inside becomes the answer, unless somebody has already sent another one. */
    function take(reply) {
      if (reply.loose) rt.throwObject(rt.makeException('ServletException', `Request processing failed: ${rt.str(reply.loose)}`, { cause: reply.loose, reply }))
      if (reply.errorPage) { Object.assign(out, { status: reply.status, sent: true, error: reply }); return }
      // A text leaves at once. JSON waits until everybody is done, unless it’s too big for that.
      const sent = typeof reply.body === 'string' ? !reply.quoted : reply.body !== undefined && JSON.stringify(reply.body).length > 8192
      mix(out.headers, reply.headers)
      Object.assign(out, { status: reply.status, reply, sent })
    }
    const theirs = (filter, on) => { rt.invoke(filter, 'doFilter', [requestOf(req), responseOf(req), new Native('FilterChain', { on })]) }
    function go(i) {
      if (i === steps.length) take(serve(req))
      else if (steps[i] !== null) theirs(get(steps[i]), () => go(i + 1))
      else if (row) { row.begin(req); try { guarded(0, () => go(i + 1)) } finally { row.end() } } else go(i + 1)
    }
    /** The row of Spring Security, one step at a time. `past` is what comes behind it. */
    function guarded(j, past) {
      const step = row.steps[j]
      if (!step) return past()
      const on = () => { guarded(j + 1, past) }
      return step.filter ? theirs(step.filter, on) : step.run(req, doorOf(rt, req, { on, answer: take }))
    }
    try { go(0) } catch (e) {
      if (!(e instanceof Thrown)) throw e
      return { ...e.obj.reply, obj: e.obj, line: e.line, status: 500, headers: out.headers, errorPage: true }
    }
    if (out.error) return { ...out.error, headers: { ...out.headers, ...out.error.headers }, errorPage: true }
    const { reply, text } = out
    if (text === null) return { ...reply, status: out.status, body: reply?.body, headers: out.headers }
    return { status: out.status, headers: out.headers, body: /json/.test(out.headers['content-type'] ?? '') ? JSON.parse(text) : text }
  }
}

/** What a step of the row can do with a request: let it go on, answer it, call it an error, or leave it to a class of theirs. */
export const doorOf = (rt, req, { on, answer }) => {
  const [request, response] = [requestOf(req), responseOf(req)]
  const { out } = response
  return {
    on, answer, request, headers: out.headers,
    error(status, headers) { mix(out.headers, headers); Object.assign(out, { status, sent: true, error: { status } }) },
    their: (handler, method, extra) => { if (handler instanceof JObj || handler instanceof Native) rt.invoke(handler, method, [request, response, extra]); else rt.fn(handler)(request, response, extra) },
  }
}
