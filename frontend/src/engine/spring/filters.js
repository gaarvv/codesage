// Filters: they stand around the whole of Spring MVC, and see every request before a
// controller does, and every answer after it.
import { Native, Thrown } from '../java/values.js'

export const FILTER_TYPES = ['FilterChain', 'ServletRequest', 'ServletResponse', 'HttpServletRequest', 'HttpServletResponse', 'PrintWriter']
export const FILTERS_PRELUDE = {
  Filter: `interface Filter {
  void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws IOException, ServletException;
}`,
  OncePerRequestFilter: `abstract class OncePerRequestFilter {
  public final void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws ServletException, IOException {
    HttpServletRequest sent = (HttpServletRequest) request;
    if (shouldNotFilter(sent)) {
      chain.doFilter(request, response);
    } else {
      doFilterInternal(sent, (HttpServletResponse) response, chain);
    }
  }
  protected boolean shouldNotFilter(HttpServletRequest request) throws ServletException { return false; }
  protected abstract void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException;
}`,
}
/** Spring Security stands here among the filters. Whatever has a lower order comes before it. */
const SECURITY = -100

/** What Java programs see of a request, and of the answer on its way out. */
export function installServlets(rt) {
  const ask = f => (r, ...given) => f(r.req, ...given)
  rt.also.HttpServletRequest = ['ServletRequest']
  rt.also.HttpServletResponse = ['ServletResponse']
  const size = q => (q.body === undefined ? -1 : new TextEncoder().encode(q.body).length)
  rt.extraMethods.HttpServletRequest = {
    getMethod: ask(q => q.verb), getRequestURI: ask(q => q.path), getServletPath: ask(q => q.path), getQueryString: ask(q => q.search || null), getHeader: ask((q, k) => q.headers[k.toLowerCase()] ?? null), getParameter: ask((q, k) => q.query.get(k)),
    getAttribute: ask((q, k) => q.notes.get(k) ?? null), setAttribute: ask((q, k, v) => { if (v === null) q.notes.delete(k); else q.notes.set(k, v) }), removeAttribute: ask((q, k) => { q.notes.delete(k) }),
    getContentLength: ask(size), getContentLengthLong: ask(size), getContentType: ask(q => q.headers['content-type'] ?? (q.body === undefined ? null : 'application/json')), getRemoteAddr: ask(() => '127.0.0.1'),
    getUserPrincipal: ask(q => q.me ?? null), getRemoteUser: ask(q => q.me?.name ?? null),
  }
  rt.extraMethods.FilterChain = { doFilter: c => c.on() }
  // Once an answer has left the house, nobody can change it any more. Real servers simply ignore what comes too late.
  const change = f => (r, ...given) => { if (!r.out.sent) f(r.out, ...given) }
  const put = (o, k, v) => { if (v !== null) o.headers[k.toLowerCase()] = v }
  rt.extraMethods.HttpServletResponse = {
    setStatus: change((o, s) => { o.status = s }), getStatus: r => r.out.status, setHeader: change(put), addHeader: change((o, k, v) => put(o, k, k.toLowerCase() in o.headers ? `${o.headers[k.toLowerCase()]}, ${v}` : v)),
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
 * Puts the learner's filters around `serve`. `guard` is Spring Security, which stands
 * among them. Both give back a reply, and the guard null if it lets a request in.
 */
export function createFilters(rt, { sources, get, placeOf, guard }) {
  const ours = name => rt.classes.get(name)?.library
  const found = sources.filter(s => s.cls && ['Filter', 'OncePerRequestFilter'].some(n => ours(n) && rt.isA(s.cls, n))).map(s => [placeOf(s), s]).sort(([a], [b]) => (a === b ? 0 : a - b))
  const steps = [...found.filter(([at]) => at < SECURITY), null, ...found.filter(([at]) => !(at < SECURITY))].map(x => x?.[1] ?? null)

  return function through(req, serve) {
    if (!found.length) return guard(req) ?? serve(req)
    const { out } = responseOf(req)
    /** A reply from inside becomes the answer, unless somebody has already sent another one. */
    function take(reply) {
      if (reply.loose) rt.throwObject(rt.makeException('ServletException', `Request processing failed: ${rt.str(reply.loose)}`, { cause: reply.loose, reply }))
      if (reply.errorPage) { Object.assign(out, { status: reply.status, sent: true, error: reply }); return }
      // A text leaves at once. JSON waits until everybody is done, unless it’s too big for that.
      const sent = typeof reply.body === 'string' ? !reply.quoted : reply.body !== undefined && JSON.stringify(reply.body).length > 8192
      Object.assign(out, { status: reply.status, headers: { ...out.headers, ...reply.headers }, reply, sent })
    }
    const go = i => {
      if (i === steps.length) return take(serve(req))
      if (steps[i] === null) { const no = guard(req); if (no) take(no); else go(i + 1); return undefined }
      const chain = new Native('FilterChain', { on: () => go(i + 1) })
      rt.invoke(get(steps[i]), 'doFilter', [requestOf(req), responseOf(req), chain])
      return undefined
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
