// Stands in for Spring Security: a row of filters that finds out who is asking, and what they may have.
import bcrypt from 'bcryptjs'
import { JavaError } from '../java/parser.js'
import { ClassRef, JList, JObj, Native, Thrown } from '../java/values.js'
import { CORS_TYPES, installCors, isPreflight } from './cors.js'
import { addCookie, cookiesOf } from './filters.js'
import { installJwt, JWT_TYPES } from './jwt.js'
import { readSpel, work } from './spel.js'

// bcrypt is slow on purpose. Every check starts a new app, so here the hashes are
// made with less work, and the answers are remembered.
const checked = new Map()
const issued = new Map()

function encode(raw) {
  const hash = bcrypt.hashSync(raw, 4).replace(/^\$2b\$04/, '$2a$10')
  issued.set(hash, raw)
  return hash
}
/** Bcrypt never reads more than 72 bytes. */
const first72 = text => { const bytes = new TextEncoder().encode(text); return bytes.length > 72 ? new TextDecoder().decode(bytes.slice(0, 72)) : text }
function matches(given, stored) {
  if (typeof given !== 'string' || typeof stored !== 'string') return false
  const raw = first72(given)
  if (issued.has(stored)) return issued.get(stored) === raw
  const at = `${raw}\n${stored}`
  if (!checked.has(at)) checked.set(at, /^\$2[aby]\$\d\d\$/.test(stored) && bcrypt.compareSync(raw, stored))
  return checked.get(at)
}

/** Turns a pattern such as /trips/** into a test for a path. */
function pathTest(pattern) {
  const source = pattern.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\/\*\*|\*/g, m => (m === '*' ? '[^/]*' : '(?:/.*)?')).replace(/\{\w+\}/g, '[^/]+')
  const re = new RegExp(`^${source}/?$`)
  return path => re.test(path)
}

/** Where Spring's own filters stand in the row. Filters of the learner's own come right before or after one of them. */
const PLACE = { CorsFilter: 500, CsrfFilter: 600, LogoutFilter: 700, UsernamePasswordAuthenticationFilter: 1000, DefaultLoginPageGeneratingFilter: 1200, DefaultLogoutPageGeneratingFilter: 1210, BearerTokenAuthenticationFilter: 1500, BasicAuthenticationFilter: 1600, AnonymousAuthenticationFilter: 2000, ExceptionTranslationFilter: 2300, AuthorizationFilter: 2500 }
const SAFE = ['GET', 'HEAD', 'TRACE', 'OPTIONS']
const GONE = 'Expires=Thu, 01 Jan 1970 00:00:10 GMT; Path=/'
const CSRF_API = 'Spring refused this because of its CSRF check, which protects websites that use cookies. An API that gets a password with every request can turn it off: csrf(csrf -> csrf.disable()).'
const CSRF_SPA = 'Invalid CSRF token. The page has to copy the value of the cookie XSRF-TOKEN into the header X-XSRF-TOKEN. Another website can’t do that, as it can’t read the cookie.'
const PASSWORD = 'FACTOR_PASSWORD' // Since Spring Security 7, a login also says how somebody proved who they are.

const base64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_')
/** A token for a form is different each time, so nobody can guess it from the length of a packed page. */
function masked(token) {
  const key = crypto.getRandomValues(new Uint8Array(token.length))
  return base64([...key, ...[...token].map((c, i) => c.charCodeAt(0) ^ key[i])])
}
function unmasked(text) {
  try {
    const all = [...atob(text.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0))
    const half = all.length / 2
    return String.fromCharCode(...all.slice(half).map((b, i) => b ^ all[i]))
  } catch { return null }
}

const loginPage = (token, query) => `<!DOCTYPE html>
<html lang="en">
  <head><meta charset="utf-8"><title>Please sign in</title></head>
  <body>
    <form class="login-form" method="post" action="/login">
      <h2>Please sign in</h2>
      ${query.has('error') ? '<div role="alert">Bad credentials</div>' : query.has('logout') ? '<div role="alert">You have been signed out</div>' : ''}
      <input type="text" name="username" placeholder="Username" required autofocus>
      <input type="password" name="password" placeholder="Password" required>
${token ? `      <input name="_csrf" type="hidden" value="${token}" />\n` : ''}      <button type="submit">Sign in</button>
    </form>
  </body>
</html>`
const logoutPage = token => `<!DOCTYPE html>
<html lang="en">
  <head><meta charset="utf-8"><title>Confirm Log Out?</title></head>
  <body>
    <form class="logout-form" method="post" action="/logout">
      <h2>Are you sure you want to log out?</h2>
${token ? `      <input name="_csrf" type="hidden" value="${token}" />\n` : ''}      <button type="submit">Log Out</button>
    </form>
  </body>
</html>`
const page = html => ({ status: 200, body: html, headers: { 'content-type': 'text/html;charset=UTF-8' } })

export function installSecurity(rt) {
  const cors = installCors(rt, { pathTest })
  const jwt = installJwt(rt)
  const isNative = (v, ...types) => v instanceof Native && types.includes(v.type)
  /** Calls something of theirs: a lambda, or an object of a class that has the method. */
  const call = (x, method, ...given) => (x instanceof JObj || x instanceof Native ? rt.invoke(x, method, given) : rt.fn(x)(...given))

  // ---- Passwords ----
  rt.extraConstruct.BCryptPasswordEncoder = () => new Native('BCryptPasswordEncoder')
  rt.extraStatics.PasswordEncoderFactories = { createDelegatingPasswordEncoder: () => new Native('DelegatingPasswordEncoder') }
  const short = raw => { if (raw !== null && new TextEncoder().encode(raw).length > 72) rt.raise('IllegalArgumentException', 'password cannot be more than 72 bytes'); return raw }
  rt.extraMethods.BCryptPasswordEncoder = { encode: (_, raw) => (raw === null ? null : encode(short(raw))), matches: (_, raw, stored) => matches(raw, stored), upgradeEncoding: () => false }
  function unprefixed(raw, stored) {
    if (raw === null || stored === null) return false
    const [, id] = /^\{([^}]*)\}/.exec(stored) ?? []
    if (id === undefined) rt.raise('IllegalArgumentException', 'Given that there is no default password encoder configured, each password must have a password encoding prefix. Please either prefix this password with \'{noop}\' or set a default password encoder in `DelegatingPasswordEncoder`.')
    if (id === 'noop') return stored.slice(6) === raw
    if (id === 'bcrypt') return matches(raw, stored.slice(8))
    return rt.raise('IllegalArgumentException', `There is no password encoder mapped for the id '${id}'. Check your configuration to ensure it matches one of the registered encoders.`)
  }
  rt.extraMethods.DelegatingPasswordEncoder = { encode: (_, raw) => (raw === null ? null : `{bcrypt}${encode(short(raw))}`), matches: (_, raw, stored) => unprefixed(raw, stored), upgradeEncoding: (_, stored) => !stored?.startsWith('{bcrypt}') }

  // ---- People ----
  const authority = name => new Native('GrantedAuthority', { text: name, name, same: `authority:${name}` })
  rt.extraConstruct.SimpleGrantedAuthority = authority
  rt.extraMethods.GrantedAuthority = { getAuthority: a => a.name }
  const nameOf = a => (a instanceof JObj ? rt.invoke(a, 'getAuthority', []) : a.name ?? a)
  const namesOf = list => list.flatMap(a => (a instanceof Native || a instanceof JObj || typeof a === 'string' ? [a] : a === null ? [] : [...rt.library.itemsOf(a)])).map(nameOf)
  const authorities = names => new JList(names.map(authority))
  const person = (username, password, names, more = {}) => new Native('UserDetails', { username, password, authorities: names, disabled: false, locked: false, ...more })
  rt.extraMethods.UserDetails = {
    getUsername: u => u.username, getPassword: u => u.password, getAuthorities: u => authorities(u.authorities),
    isEnabled: u => !u.disabled, isAccountNonLocked: u => !u.locked, isAccountNonExpired: () => true, isCredentialsNonExpired: () => true,
  }
  rt.extraStatics.User = {
    withUsername: username => new Native('UserBuilder', { username, password: null, authorities: [] }),
    builder: () => new Native('UserBuilder', { username: null, password: null, authorities: [] }),
  }
  rt.extraConstruct.User = (name, password, ...a) => person(name, password, namesOf([a.at(-1)]), a.length > 1 ? { disabled: !a[0], locked: !a[3] } : {})
  rt.extraMethods.UserBuilder = {
    username: (b, v) => { b.username = v; return b }, password: (b, v) => { b.password = v; return b },
    disabled: (b, v) => { b.disabled = v; return b }, accountLocked: (b, v) => { b.locked = v; return b },
    roles: (b, ...r) => { b.authorities = namesOf(r).map(x => (x.startsWith('ROLE_') ? rt.raise('IllegalArgumentException', `${x} cannot start with ROLE_ (it is automatically added)`) : `ROLE_${x}`)); return b },
    authorities: (b, ...a) => { b.authorities = namesOf(a); return b },
    build: b => person(b.username, b.password ?? rt.raise('IllegalArgumentException', 'Cannot pass null or empty values to constructor'), b.authorities, { disabled: Boolean(b.disabled), locked: Boolean(b.locked) }),
  }
  rt.extraConstruct.InMemoryUserDetailsManager = (...people) => new Native('InMemoryUserDetailsManager', { people: new Map(people.flatMap(p => p.items ?? [p]).map(p => [p.username.toLowerCase(), p])) })
  rt.extraMethods.InMemoryUserDetailsManager = {
    loadUserByUsername: (m, name) => m.people.get(name.toLowerCase()) ?? rt.raise('UsernameNotFoundException', name),
    userExists: (m, name) => m.people.has(name.toLowerCase()), createUser: (m, p) => { m.people.set(p.username.toLowerCase(), p) }, deleteUser: (m, name) => { m.people.delete(name.toLowerCase()) },
  }

  // ---- Who is asking ----
  const KINDS = ['UsernamePasswordAuthenticationToken', 'JwtAuthenticationToken', 'AnonymousAuthenticationToken']
  const auth = (type, name, principal, names, more = {}) => new Native(type, { name, principal, credentials: null, authorities: names, authenticated: true, details: null, ...more })
  const nameFrom = who => (who === null ? '' : isNative(who, 'UserDetails') ? who.username : isNative(who, 'Authentication', ...KINDS) ? who.name : who instanceof JObj && rt.findMethods(who.cls, 'getUsername').length ? rt.invoke(who, 'getUsername', []) : who instanceof JObj && rt.findMethods(who.cls, 'getName').length ? rt.invoke(who, 'getName', []) : rt.str(who))
  const passwordToken = (who, credentials, ...names) => auth('UsernamePasswordAuthenticationToken', nameFrom(who), who, namesOf(names), { credentials, authenticated: names.length > 0 })
  rt.extraConstruct.UsernamePasswordAuthenticationToken = passwordToken
  rt.extraStatics.UsernamePasswordAuthenticationToken = { unauthenticated: (who, credentials) => passwordToken(who, credentials), authenticated: (who, credentials, names) => passwordToken(who, credentials, names) }
  for (const kind of KINDS) {
    rt.also[kind] = ['Authentication', 'Principal', 'AbstractAuthenticationToken']
    rt.extraMethods[kind] = {
      getName: a => a.name, getAuthorities: a => authorities(a.authorities), getPrincipal: a => a.principal, getCredentials: a => a.credentials, getDetails: a => a.details, setDetails: (a, v) => { a.details = v }, eraseCredentials: a => { a.credentials = null },
      isAuthenticated: a => a.authenticated, setAuthenticated: (a, v) => { if (v && !a.authenticated) rt.raise('IllegalArgumentException', 'Cannot set this token to trusted - use constructor which takes a GrantedAuthority list instead'); a.authenticated = v },
      ...(kind === 'JwtAuthenticationToken' && { getToken: a => a.principal, getTokenAttributes: a => rt.invoke(a.principal, 'getClaims', []) }),
    }
  }
  const nobody = () => auth('AnonymousAuthenticationToken', 'anonymousUser', 'anonymousUser', ['ROLE_ANONYMOUS'], { credentials: '' })
  const isKnown = a => a !== null && a.authenticated && !isNative(a, 'AnonymousAuthenticationToken')

  // Who is asking is kept per thread, so every method can look it up, and a new thread knows nothing.
  const contexts = new Map()
  const thread = () => rt.thread?.() ?? null
  const blank = (who = null) => new Native('SecurityContext', { who })
  const contextNow = () => { const t = thread(); if (!contexts.has(t)) contexts.set(t, blank()); return contexts.get(t) }
  const who = () => contexts.get(thread())?.who ?? null
  rt.extraStatics.SecurityContextHolder = { getContext: contextNow, setContext: c => { contexts.set(thread(), c) }, createEmptyContext: () => blank(), clearContext: () => { contexts.delete(thread()) } }
  rt.extraMethods.SecurityContext = { getAuthentication: c => c.who, setAuthentication: (c, a) => { c.who = a } }

  // ---- Is that really them? ----
  let find = () => null // finds a bean by its type, once the app has some
  let preflight = null // what the controllers say to a browser that asks first
  const encoderNow = () => find('PasswordEncoder') ?? new Native('DelegatingPasswordEncoder')
  const says = (p, method) => !rt.findMethods(p.cls, method).length || rt.invoke(p, method, [])
  /** Looks somebody up and compares the password. Throws what Spring throws if that fails. */
  function prove(name, password) {
    const people = find('UserDetailsService')
    const wrong = () => rt.raise('BadCredentialsException', 'Bad credentials')
    if (!people) return wrong()
    let p
    try { p = call(people, 'loadUserByUsername', name) } catch (e) {
      if (e instanceof Thrown && rt.isA(e.obj.cls, 'UsernameNotFoundException')) return wrong()
      throw e
    }
    if (p === null) return rt.raise('InternalAuthenticationServiceException', 'UserDetailsService returned null, which is an interface contract violation')
    const theirs = p instanceof JObj
    const [username, stored, names] = theirs ? [rt.invoke(p, 'getUsername', []), rt.invoke(p, 'getPassword', []), namesOf([rt.invoke(p, 'getAuthorities', [])])] : [p.username, p.password, p.authorities]
    if (theirs ? !says(p, 'isAccountNonLocked') : p.locked) rt.raise('LockedException', 'User account is locked')
    if (theirs ? !says(p, 'isEnabled') : p.disabled) rt.raise('DisabledException', 'User is disabled')
    if (!rt.invoke(encoderNow(), 'matches', [password, stored])) return wrong()
    return auth('UsernamePasswordAuthenticationToken', username, theirs ? p : person(username, null, names), [...names, PASSWORD])
  }
  const manager = new Native('AuthenticationManager')
  rt.extraMethods.AuthenticationManager = { authenticate: (_, a) => (isNative(a, 'UsernamePasswordAuthenticationToken') ? prove(a.name, a.credentials === null ? null : rt.str(a.credentials)) : rt.raise('ProviderNotFoundException', `No AuthenticationProvider found for ${a.type}`)) }
  const managers = new Native('AuthenticationConfiguration')
  rt.extraMethods.AuthenticationConfiguration = { getAuthenticationManager: () => manager }

  // ---- What HttpSecurity is told ----
  const http = () => new Native('HttpSecurity', { rules: null, csrf: { on: true, spa: false, ignore: [] }, basic: false, form: null, cors: null, jwt: null, logout: { on: true, url: '/logout', to: null, handler: null }, entry: null, denied: null, stateless: false, only: null, own: [], places: new Map(), closed: false })
  const configured = (h, configure, target) => { if (configure) rt.fn(configure)(target); return h }
  const beside = step => (h, filter, anchor) => {
    const at = PLACE[anchor.name] ?? h.places.get(anchor.name)
    if (at === undefined) rt.raise('IllegalArgumentException', `The Filter class ${anchor.name} does not have a registered order`, `Name one of Spring’s filters, such as UsernamePasswordAuthenticationFilter.class.`)
    if (filter instanceof JObj) h.places.set(filter.cls.name, at + step)
    h.own.push({ at: at + step, filter })
    return h
  }
  rt.extraMethods.HttpSecurity = {
    csrf: (h, f) => configured(h, f, new Native('CsrfConfigurer', { h })),
    cors: (h, f) => { h.cors = { source: null }; return configured(h, f, new Native('CorsConfigurer', { h })) },
    httpBasic: (h, f) => { h.basic = true; return configured(h, f, new Native('HttpBasicConfigurer', { h })) },
    formLogin: (h, f) => { h.form ??= { page: null, url: null, to: null, always: false, failed: null, success: null, failure: null }; return configured(h, f, new Native('FormLoginConfigurer', { h })) },
    logout: (h, f) => configured(h, f, new Native('LogoutConfigurer', { h })),
    oauth2ResourceServer: (h, f) => configured(h, f, new Native('ResourceServerConfigurer', { h })),
    exceptionHandling: (h, f) => configured(h, f, new Native('ExceptionHandlingConfigurer', { h })),
    sessionManagement: (h, f) => configured(h, f, new Native('SessionConfigurer', { h })),
    authorizeHttpRequests: (h, f) => { h.rules ??= []; return configured(h, f, new Native('Rules', { h })) },
    securityMatcher: (h, ...patterns) => { h.only = patterns.map(pathTest); return h },
    addFilterBefore: beside(-1), addFilterAfter: beside(1), addFilterAt: beside(0),
    addFilter: (_, filter) => rt.raise('IllegalArgumentException', `The Filter class ${filter.cls?.name} does not have a registered order and cannot be added without a specified order. Consider using addFilterBefore or addFilterAfter instead.`),
    build: h => new Native('SecurityFilterChain', { http: h }),
  }
  const set = (part, change) => (c, ...given) => { change(c.h[part], ...given); return c }
  rt.extraMethods.CsrfConfigurer = { disable: c => { c.h.csrf.on = false; return c.h }, spa: set('csrf', c => { c.spa = true }), ignoringRequestMatchers: set('csrf', (c, ...patterns) => { c.ignore.push(...patterns.map(pathTest)) }) }
  rt.extraMethods.CorsConfigurer = { disable: c => { c.h.cors = null; return c.h }, configurationSource: set('cors', (c, source) => { c.source = source }) }
  rt.extraMethods.HttpBasicConfigurer = { disable: c => { c.h.basic = false; return c.h }, authenticationEntryPoint: c => c }
  rt.extraMethods.FormLoginConfigurer = {
    disable: c => { c.h.form = null; return c.h }, permitAll: c => c, loginPage: set('form', (f, v) => { f.page = v }), loginProcessingUrl: set('form', (f, v) => { f.url = v }), defaultSuccessUrl: set('form', (f, v, always = false) => { f.to = v; f.always = always }),
    failureUrl: set('form', (f, v) => { f.failed = v }), successHandler: set('form', (f, v) => { f.success = v }), failureHandler: set('form', (f, v) => { f.failure = v }),
  }
  rt.extraMethods.LogoutConfigurer = { disable: c => { c.h.logout.on = false; return c.h }, permitAll: c => c, logoutUrl: set('logout', (l, v) => { l.url = v }), logoutSuccessUrl: set('logout', (l, v) => { l.to = v }), logoutSuccessHandler: set('logout', (l, v) => { l.handler = v }), deleteCookies: c => c, invalidateHttpSession: c => c, clearAuthentication: c => c }
  rt.extraMethods.ResourceServerConfigurer = { jwt: (c, f) => { c.h.jwt = { converter: null }; return configured(c, f, new Native('JwtConfigurer', { h: c.h })) } }
  rt.extraMethods.JwtConfigurer = { jwtAuthenticationConverter: set('jwt', (j, v) => { j.converter = v }), decoder: set('jwt', (j, v) => { j.decoder = v }) }
  rt.extraMethods.ExceptionHandlingConfigurer = { authenticationEntryPoint: (c, v) => { c.h.entry = v; return c }, accessDeniedHandler: (c, v) => { c.h.denied = v; return c } }
  rt.extraMethods.SessionConfigurer = { sessionCreationPolicy: (s, policy) => { s.h.stateless = policy === 1; return s } }
  rt.extraConstants.SessionCreationPolicy = { STATELESS: 1, IF_REQUIRED: 2, ALWAYS: 3, NEVER: 4 }
  rt.extraStatics.AbstractHttpConfigurer = {}
  rt.extraStatics.Customizer = { withDefaults: () => () => undefined }
  rt.extraConstants.DispatcherType = Object.fromEntries(['REQUEST', 'ERROR', 'FORWARD', 'INCLUDE', 'ASYNC'].map(n => [n, new Native('DispatcherType', { text: n, name: n })]))
  rt.extraConstruct.HttpStatusEntryPoint = status => new Native('HttpStatusEntryPoint', { status: status.code })
  rt.extraConstruct.LoginUrlAuthenticationEntryPoint = url => new Native('LoginUrlAuthenticationEntryPoint', { url })
  rt.extraConstruct.HttpStatusReturningLogoutSuccessHandler = (status = null) => (_, response) => { rt.invoke(response, 'setStatus', [status?.code ?? 200]) }

  const after = r => { if (r.h.closed) rt.raise('IllegalStateException', 'Can’t configure requestMatchers after anyRequest', 'anyRequest() must be the last rule.') }
  const rule = (r, test) => new Native('Rule', { h: r.h, test })
  rt.extraMethods.Rules = {
    requestMatchers: (r, ...a) => { after(r); const method = a[0] instanceof Native ? a[0].name : null; const paths = (method ? a.slice(1) : a).map(pathTest); return rule(r, (verb, path) => (!method || method === verb) && (!paths.length || paths.some(p => p(path)))) },
    dispatcherTypeMatchers: (r, ...kinds) => { after(r); return rule(r, (_verb, _path, kind) => kinds.some(k => k.name === kind)) },
    anyRequest: r => { after(r); r.h.closed = true; return rule(r, () => true) },
  }
  const allow = may => (r, ...given) => { r.h.rules.push({ test: r.test, may: may(...given) }); return new Native('Rules', { h: r.h }) }
  const plainRole = name => (name.startsWith('ROLE_') ? rt.raise('IllegalArgumentException', `${name} should not start with ROLE_ since ROLE_ is automatically prepended when using hasRole. Consider using hasAuthority instead.`) : `ROLE_${name}`)
  const needs = names => a => a.authorities.some(x => names.includes(x))
  rt.extraMethods.Rule = {
    permitAll: allow(() => () => true), denyAll: allow(() => () => false), authenticated: allow(() => isKnown), fullyAuthenticated: allow(() => isKnown), anonymous: allow(() => a => !isKnown(a)),
    hasRole: allow(name => needs([plainRole(name)])), hasAnyRole: allow((...names) => needs(names.map(plainRole))), hasAuthority: allow(name => needs([name])), hasAnyAuthority: allow((...names) => needs(names)),
  }

  // ---- The row of filters ----
  const sessions = new Map() // what the server remembers of each browser
  const newId = () => crypto.randomUUID().replaceAll('-', '').toUpperCase()

  /** One SecurityFilterChain, as steps that each do their part and then call `door.on()`, or answer themselves. */
  function rowOf(h) {
    const [form, bearerOn] = [h.form, Boolean(h.jwt)]
    const page0 = form?.page ?? '/login'
    const keeps = !h.stateless
    const cookiesIn = req => (req.cookies ??= cookiesOf(req.headers.cookie))
    const sessionOf = req => (req.session === undefined ? (req.session = keeps ? sessions.get(cookiesIn(req).JSESSIONID) ?? null : null) : req.session)
    /** A new number for the session. The old one is worthless from now on, in case somebody else has seen it. */
    function open(req, door, more = {}) {
      const old = sessionOf(req)
      if (old) sessions.delete(old.id)
      const id = newId()
      req.session = { ...old, ...more, id }
      sessions.set(id, req.session)
      addCookie(door.headers, `JSESSIONID=${id}; Path=/; HttpOnly`)
      return req.session
    }
    const session = (req, door) => sessionOf(req) ?? open(req, door)

    // CSRF: a secret that only the page itself knows. In a session, or for pages with JavaScript in a cookie.
    const tokenOf = req => (req.csrf ??= (h.csrf.spa ? cookiesIn(req)['XSRF-TOKEN'] : sessionOf(req)?.csrf) || null)
    function giveToken(req, door) {
      if (tokenOf(req)) return req.csrf
      req.csrf = crypto.randomUUID()
      if (h.csrf.spa) addCookie(door.headers, `XSRF-TOKEN=${req.csrf}; Path=/`)
      else if (keeps) session(req, door).csrf = req.csrf
      return req.csrf
    }
    function dropToken(req, door) {
      if (!h.csrf.on) return
      if (h.csrf.spa) addCookie(door.headers, `XSRF-TOKEN=; ${GONE}`)
      if (sessionOf(req)) delete sessionOf(req).csrf
      req.cookies = { ...cookiesIn(req), 'XSRF-TOKEN': undefined }
      req.csrf = null
    }

    // ---- What happens to those who may not come in ----
    const redirect = (door, to) => door.answer({ status: 302, body: undefined, headers: { location: to } })
    const bearerSays = more => ({ 'www-authenticate': `Bearer ${Object.entries({ ...more, ...(more.error && { error_uri: 'https://tools.ietf.org/html/rfc6750#section-3.1' }), ...(more.error !== 'insufficient_scope' && { resource_metadata: 'http://localhost:8080/.well-known/oauth-protected-resource' }) }).map(([k, v]) => `${k}="${v}"`).join(', ')}` })
    const hasBearer = req => /^bearer\b/i.test(req.headers.authorization ?? '')
    const wantsHtml = req => /text\/html/.test(req.headers.accept ?? '')
    const isScript = req => req.headers['x-requested-with'] === 'XMLHttpRequest'
    const basicAsks = (req, door) => (isScript(req) ? door.answer({ status: 401, body: undefined, headers: {} }) : door.error(401, { 'www-authenticate': 'Basic realm="Realm", charset="UTF-8"' }))
    /** Nobody knows who that is: they are asked to say so. */
    function askWho(req, door, error) {
      contexts.delete(thread())
      if (keeps && !req.again && !(h.csrf.on && req.verb !== 'GET') && !isScript(req) && !/json/.test(req.headers.accept ?? '')) session(req, door).wanted = `http://localhost:8080${req.path}?${req.search ? `${req.search}&` : ''}continue`
      const { entry } = h
      if (isNative(entry, 'HttpStatusEntryPoint')) return door.answer({ status: entry.status, body: undefined, headers: {} })
      if (isNative(entry, 'LoginUrlAuthenticationEntryPoint')) return redirect(door, entry.url)
      if (entry) return door.their(entry, 'commence', error)
      if (form && (wantsHtml(req) || !(h.basic || bearerOn))) return redirect(door, page0)
      if (bearerOn && (hasBearer(req) || !h.basic)) return door.answer({ status: 401, body: undefined, headers: bearerSays({}) })
      return h.basic ? basicAsks(req, door) : door.error(403)
    }
    /** They are known, but this isn't for them. */
    function refuse(req, door, error) {
      if (h.denied) return door.their(h.denied, 'handle', error)
      return bearerOn && hasBearer(req) ? door.answer({ status: 403, body: undefined, headers: bearerSays({ error: 'insufficient_scope', error_description: 'The request requires higher privileges than provided by the access token.' }) }) : door.error(403)
    }
    const noAuth = () => rt.makeException('InsufficientAuthenticationException', 'Full authentication is required to access this resource')
    const turnAway = (req, door, error) => (isKnown(who()) ? refuse(req, door, error) : askWho(req, door, noAuth()))
    const decide = (verb, path, kind, a) => !h.rules || Boolean(h.rules.find(r => r.test(verb, path, kind))?.may(a))
    /** They have proved who they are. `lasting` if the server remembers it, for the next request. */
    function letIn(req, door, a, lasting = false) {
      contexts.set(thread(), blank(a))
      req.proved = a
      if (lasting && keeps) { open(req, door, { who: a }); if (h.csrf.on) { dropToken(req, door); giveToken(req, door) } }
    }
    const isBad = e => e instanceof Thrown && rt.isA(e.obj.cls, 'AuthenticationException')

    const steps = []
    const step = (name, run) => steps.push({ at: PLACE[name], run })
    if (h.cors) step('CorsFilter', (req, door) => {
      const source = h.cors.source ?? find('CorsConfigurationSource')
      if (!source) return isPreflight(req) ? door.answer(preflight(req, true)) : door.on()
      const said = cors.look(req, cors.configFrom(source, req, door.request))
      Object.assign(door.headers, said?.headers)
      return said?.reply ? door.answer({ headers: {}, ...said.reply }) : door.on()
    })
    if (h.csrf.on) step('CsrfFilter', (req, door) => {
      if (h.csrf.spa) giveToken(req, door)
      if (req.test?.safe) return door.on()
      if (SAFE.includes(req.verb) || h.csrf.ignore.some(p => p(req.path)) || (bearerOn && hasBearer(req))) return door.on()
      const plain = req.headers[h.csrf.spa ? 'x-xsrf-token' : 'x-csrf-token']
      const sent = plain !== undefined ? (h.csrf.spa ? plain : unmasked(plain)) : unmasked(req.query.get('_csrf') ?? '')
      if (tokenOf(req) && sent === tokenOf(req)) return door.on()
      rt.log('hint', h.csrf.spa ? CSRF_SPA : CSRF_API)
      return refuse(req, door, rt.makeException(plain === undefined && !req.query.has('_csrf') ? 'MissingCsrfTokenException' : 'InvalidCsrfTokenException', 'Invalid CSRF token found'))
    })
    if (h.logout.on) step('LogoutFilter', (req, door) => {
      if (req.path !== h.logout.url || !(h.csrf.on ? ['POST'] : ['GET', 'POST', 'PUT', 'DELETE']).includes(req.verb)) return door.on()
      const before = who()
      if (sessionOf(req)) { sessions.delete(req.session.id); req.session = null }
      dropToken(req, door)
      contexts.delete(thread())
      req.proved = null
      if (h.logout.handler) return door.their(h.logout.handler, 'onLogoutSuccess', before)
      return h.basic && !wantsHtml(req) && !h.logout.to ? door.answer({ status: 204, body: undefined, headers: {} }) : redirect(door, h.logout.to ?? `${page0}?logout`)
    })
    if (form) step('UsernamePasswordAuthenticationFilter', (req, door) => {
      if (req.verb !== 'POST' || req.path !== (form.url ?? page0)) return door.on()
      let a
      try { a = prove((req.query.get('username') ?? '').trim(), req.query.get('password') ?? '') } catch (e) {
        if (!isBad(e)) throw e
        return form.failure ? door.their(form.failure, 'onAuthenticationFailure', e.obj) : redirect(door, form.failed ?? `${page0}?error`)
      }
      const wanted = sessionOf(req)?.wanted
      letIn(req, door, a, true)
      delete req.session?.wanted
      return form.success ? door.their(form.success, 'onAuthenticationSuccess', a) : redirect(door, form.always ? form.to : wanted ?? form.to ?? '/')
    })
    if (form && !form.page) step('DefaultLoginPageGeneratingFilter', (req, door) => {
      if (req.verb !== 'GET' || req.path !== '/login') return door.on()
      return door.answer(page(loginPage(h.csrf.on ? masked(giveToken(req, door)) : null, req.query)))
    })
    if (form && !form.page && h.logout.on) step('DefaultLogoutPageGeneratingFilter', (req, door) => (req.verb === 'GET' && req.path === '/logout' ? door.answer(page(logoutPage(h.csrf.on ? masked(giveToken(req, door)) : null))) : door.on()))
    if (bearerOn) step('BearerTokenAuthenticationFilter', (req, door) => {
      if (!hasBearer(req)) return door.on()
      const text = /^bearer +([\w.~+/-]+=*)$/i.exec(req.headers.authorization)?.[1]
      const no = why => door.answer({ status: 401, body: undefined, headers: bearerSays({ error: 'invalid_token', error_description: why }) })
      if (!text) return no('Bearer token is malformed')
      let read
      try { read = call(h.jwt.decoder ?? find('JwtDecoder'), 'decode', text) } catch (e) {
        if (!(e instanceof Thrown && rt.isA(e.obj.cls, 'JwtException'))) throw e
        if (h.entry && !isNative(h.entry)) return door.their(h.entry, 'commence', rt.makeException('InvalidBearerTokenException', e.obj.message))
        return no(e.obj.message)
      }
      const converter = h.jwt.converter ?? find('JwtAuthenticationConverter')
      if (converter && !isNative(converter, 'JwtAuthenticationConverter')) letIn(req, door, call(converter, 'convert', read))
      else { const { name, authorities: names } = jwt.holder(read, converter); letIn(req, door, auth('JwtAuthenticationToken', name, read, names, { credentials: read })) }
      return door.on()
    })
    if (h.basic) step('BasicAuthenticationFilter', (req, door) => {
      const m = /^Basic +(.+)$/i.exec(req.headers.authorization ?? '')
      if (!m) return door.on()
      try {
        let said
        try { said = new TextDecoder().decode(Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))) } catch { said = '' }
        const at = said.indexOf(':')
        letIn(req, door, at < 0 ? rt.raise('BadCredentialsException', 'Invalid basic authentication token') : prove(said.slice(0, at), said.slice(at + 1)))
      } catch (e) {
        if (!isBad(e)) throw e
        contexts.delete(thread())
        return h.entry && !(h.entry instanceof Native) ? door.their(h.entry, 'commence', e.obj) : isNative(h.entry, 'HttpStatusEntryPoint') ? door.answer({ status: h.entry.status, body: undefined, headers: {} }) : basicAsks(req, door)
      }
      return door.on()
    })
    step('AnonymousAuthenticationFilter', (_, door) => { const c = contextNow(); c.who ??= nobody(); return door.on() })
    step('ExceptionTranslationFilter', (req, door) => {
      try { return door.on() } catch (e) {
        if (!(e instanceof Thrown)) throw e
        for (let x = e.obj; x?.cls; x = x.cause) {
          if (rt.isA(x.cls, 'AuthenticationException')) return askWho(req, door, x)
          if (rt.isA(x.cls, 'AccessDeniedException')) return turnAway(req, door, x)
        }
        throw e
      }
    })
    if (h.rules) step('AuthorizationFilter', (req, door) => (decide(req.verb, req.path, 'REQUEST', who() ?? nobody()) ? door.on() : turnAway(req, door, rt.makeException('AuthorizationDeniedException', 'Access Denied'))))
    const all = [...steps, ...h.own].map((s, i) => [s, i]).sort(([a, i], [b, j]) => a.at - b.at || i - j).map(([s]) => s)

    return {
      steps: all,
      fits: req => !h.only || h.only.some(p => p(req.path)),
      /** Before the first step: whoever has logged in before is still known. */
      begin(req) { const a = (req.test ? req.test.who : sessionOf(req)?.who) ?? null; contexts.set(thread(), blank(a)); req.proved = a },
      end() { contexts.delete(thread()) },
      /** Spring answers most errors from the page /error, and that page has the same guard as all others. */
      mayError: req => decide('GET', '/error', 'ERROR', req.proved ?? nobody()),
      askWho, refuse, isKnown: req => isKnown(req.proved ?? null), noAuth,
    }
  }

  /** What stands at the door. `beans(type)` gives all beans of a type, in order. Null if this app has no security. */
  function guard(beans, asksFirst) {
    preflight = asksFirst
    find = type => beans(type)[0] ?? null
    const chains = beans('SecurityFilterChain')
    if (!chains.length) return null
    chains.slice(0, -1).forEach(c => { if (!c.http.only) throw new JavaError('A filter chain that matches any request has already been configured, which means that another filter chain will never get invoked', null, 'Give each chain but the last its own part with securityMatcher("/api/**"), and put the chains in order with @Order.') })
    if (chains.some(c => c.http.jwt && !c.http.jwt.decoder) && !find('JwtDecoder')) throw new JavaError('oauth2ResourceServer needs a JwtDecoder, but Spring has no bean of that type', null, 'Add a @Bean method that returns NimbusJwtDecoder.withSecretKey(key).build().')
    const rows = chains.map(c => rowOf(c.http))
    return { rowFor: req => rows.find(r => r.fits(req)) ?? null, errorRow: () => rows.find(r => r.fits({ path: '/error' })) ?? null }
  }

  // ---- Rules on methods ----
  const trees = new Map()
  const treeOf = (text, line) => {
    if (!trees.has(text)) try { trees.set(text, readSpel(text)) } catch (e) { throw new JavaError(`Spring can’t read the rule "${text}": ${e.message}`, line, 'It looks like hasRole(\'STAFF\') or #name == authentication.name.') }
    return trees.get(text)
  }
  /** Does the rule in the quotes say yes? `given` finds what a #name stands for, and `bean` what an @name does. */
  function ask(text, { given, bean, line, result }) {
    const a = who() ?? rt.raise('AuthenticationCredentialsNotFoundException', 'An Authentication object was not found in the SecurityContext', 'This rule needs to know who is asking, and nobody is: there is no request, or it runs in another thread.')
    const lost = why => rt.raise('IllegalArgumentException', `Failed to evaluate expression '${text}'`, why)
    const has = names => needs(names)(a)
    const role = n => (n.startsWith('ROLE_') ? n : `ROLE_${n}`)
    const calls = {
      hasRole: n => has([role(n)]), hasAnyRole: (...n) => has(n.map(role)), hasAuthority: n => has([n]), hasAnyAuthority: (...n) => has(n), isAuthenticated: () => isKnown(a), isFullyAuthenticated: () => isKnown(a), isAnonymous: () => !isKnown(a), permitAll: () => true, denyAll: () => false,
    }
    const roots = { authentication: a, principal: a.principal, permitAll: true, denyAll: false, ...(result !== undefined && { returnObject: result }) }
    const isNumber = v => typeof v === 'number'
    const scope = {
      given: name => given(name, lost), bean: name => bean(name) ?? lost(`There is no bean called ${name}.`),
      name: n => (n in roots ? roots[n] : lost(`${n} is nothing that a rule knows. A parameter is written #${n}.`)),
      call: (n, args) => (Object.hasOwn(calls, n) ? calls[n](...args) : lost(`A rule has no ${n}( … ).`)),
      part(v, name) {
        if (v === null) return lost(`.${name} was asked of null.`)
        const getters = [name, `get${name[0].toUpperCase()}${name.slice(1)}`, `is${name[0].toUpperCase()}${name.slice(1)}`]
        if (!(v instanceof JObj)) { const m = getters.slice(1).concat(name).find(g => Object.hasOwn(rt.extraMethods[v.type] ?? {}, g)); return m ? rt.invoke(v, m, []) : lost(`Nothing called ${name} was found.`) }
        const m = v.cls.kind === 'record' && v.cls.components.some(c => c.name === name) ? name : getters.slice(1).find(g => rt.findMethods(v.cls, g).some(x => x.mods.has('public')))
        return m ? rt.invoke(v, m, []) : lost(`${v.cls.name} has no public method ${getters[1]}().`)
      },
      method(v, name, args) {
        if (v === null) return lost(`.${name}() was asked of null.`)
        const mine = v instanceof JObj ? rt.findMethods(v.cls, name) : []
        if (mine.length && !mine.some(m => m.mods.has('public'))) return lost(`A rule in quotes can only call public methods, and ${v.cls.name}.${name} isn’t.`)
        return rt.invoke(v, name, args)
      },
      at: (v, key) => rt.invoke(v, 'get', [key]),
      equals: (x, y) => (isNumber(x) && isNumber(y) ? x === y : rt.equals(x, y)), compare: (x, y) => rt.compare(x, y),
    }
    const answer = work(treeOf(text, line), scope)
    return typeof answer === 'boolean' ? answer : lost('A rule has to come out as yes or no.')
  }
  const denied = () => rt.raise('AuthorizationDeniedException', 'Access Denied')

  /** Somebody comes in with a new request, on a thread that may have served others before. */
  const fresh = work => { const t = thread(); const before = contexts.get(t); contexts.delete(t); try { return work() } finally { if (before) contexts.set(t, before); else contexts.delete(t) } }
  /** Somebody made up, for a test: by name and what they may do, or as the user that's given. */
  const named = (one, names = one instanceof JObj ? namesOf([rt.invoke(one, 'getAuthorities', [])]) : one.authorities) => auth('UsernamePasswordAuthenticationToken', nameFrom(typeof one === 'string' ? person(one, null, names) : one), typeof one === 'string' ? person(one, 'password', names) : one, names)
  /** For as long as `work` runs, that's who is asking. */
  const as = (a, work) => fresh(() => { contexts.set(thread(), blank(a)); return work() })
  /** What stands at the door if nobody says anything: a login, for everything. */
  const standard = () => new Native('SecurityFilterChain', { http: Object.assign(http(), { rules: [{ test: () => true, may: isKnown }], basic: true, form: { page: null, url: null, to: null, always: false, failed: null, success: null, failure: null } }) })
  const me = () => { const a = who(); return isNative(a, 'AnonymousAuthenticationToken') ? null : a }
  return { http, now: who, named, as, standard, guard, manager, managers, me, ask, denied, treeOf, fresh, cors }
}

export const isClass = v => v instanceof ClassRef
export const SECURITY_TYPES = ['BCryptPasswordEncoder', 'PasswordEncoder', 'PasswordEncoderFactories', 'SecurityFilterChain', 'HttpSecurity', 'Customizer', 'HttpMethod', 'User', 'UserDetails', 'UserDetailsService', 'InMemoryUserDetailsManager', 'Authentication', 'Principal', 'GrantedAuthority', 'SimpleGrantedAuthority', 'SessionCreationPolicy', 'AbstractHttpConfigurer',
  'SecurityContext', 'SecurityContextHolder', 'UsernamePasswordAuthenticationToken', 'AnonymousAuthenticationToken', 'AuthenticationManager', 'AuthenticationConfiguration', 'AuthenticationEntryPoint', 'AccessDeniedHandler', 'AuthenticationSuccessHandler', 'AuthenticationFailureHandler', 'LogoutSuccessHandler', 'HttpStatusEntryPoint', 'LoginUrlAuthenticationEntryPoint', 'HttpStatusReturningLogoutSuccessHandler', 'DispatcherType',
  ...Object.keys(PLACE), ...CORS_TYPES, ...JWT_TYPES]
