// Stands in for Spring Security: who may ask for what, with a name and password.
import bcrypt from 'bcryptjs'
import { JList, JObj, Native, Thrown } from '../java/values.js'

// bcrypt is slow on purpose. Every check starts a new app, so here the hashes are
// made with less work, and the answers are remembered.
const checked = new Map()
const issued = new Map()

function encode(raw) {
  const hash = bcrypt.hashSync(raw, 4).replace(/^\$2b\$04/, '$2a$10')
  issued.set(hash, raw)
  return hash
}
function matches(raw, stored) {
  if (typeof raw !== 'string' || typeof stored !== 'string') return false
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

export function installSecurity(rt) {
  const encoder = () => new Native('BCryptPasswordEncoder')
  rt.extraConstruct.BCryptPasswordEncoder = encoder
  rt.extraStatics.PasswordEncoderFactories = { createDelegatingPasswordEncoder: () => new Native('DelegatingPasswordEncoder') }
  rt.extraMethods.BCryptPasswordEncoder = { encode: (_, raw) => encode(raw), matches: (_, raw, stored) => matches(raw, stored) }
  rt.extraMethods.DelegatingPasswordEncoder = { encode: (_, raw) => `{bcrypt}${encode(raw)}`, matches: (_, raw, stored) => (stored?.startsWith('{noop}') ? stored.slice(6) === raw : stored?.startsWith('{bcrypt}') ? matches(raw, stored.slice(8)) : rt.raise('IllegalArgumentException', 'You have entered a password with no PasswordEncoder. If that is your intent, it should be prefixed with `{noop}`.')) }

  // ---- People ----
  const authority = name => new Native('GrantedAuthority', { text: name, name, same: `authority:${name}` })
  rt.extraConstruct.SimpleGrantedAuthority = authority
  rt.extraMethods.GrantedAuthority = { getAuthority: a => a.name }
  const namesOf = list => list.flatMap(a => (a?.items ? a.items : [a])).map(a => a.name ?? a)
  const person = (username, password, authorities) => new Native('UserDetails', { username, password, authorities })
  rt.extraMethods.UserDetails = { getUsername: u => u.username, getPassword: u => u.password, getAuthorities: u => new JList(u.authorities.map(authority)) }
  rt.extraStatics.User = {
    withUsername: username => new Native('UserBuilder', { username, password: null, authorities: [] }),
    builder: () => new Native('UserBuilder', { username: null, password: null, authorities: [] }),
  }
  rt.extraConstruct.User = (name, password, authorities) => person(name, password, namesOf([authorities]))
  rt.extraMethods.UserBuilder = {
    username: (b, v) => { b.username = v; return b }, password: (b, v) => { b.password = v; return b },
    roles: (b, ...r) => { b.authorities = namesOf(r).map(x => (x.startsWith('ROLE_') ? rt.raise('IllegalArgumentException', `${x} cannot start with ROLE_ (it is automatically added)`) : `ROLE_${x}`)); return b },
    authorities: (b, ...a) => { b.authorities = namesOf(a); return b },
    build: b => person(b.username, b.password ?? rt.raise('IllegalArgumentException', 'Cannot pass null or empty values to constructor'), b.authorities),
  }
  rt.extraConstruct.InMemoryUserDetailsManager = (...people) => new Native('InMemoryUserDetailsManager', { people: new Map(people.flatMap(p => p.items ?? [p]).map(p => [p.username.toLowerCase(), p])) })
  rt.extraMethods.InMemoryUserDetailsManager = {
    loadUserByUsername: (m, name) => m.people.get(name.toLowerCase()) ?? rt.raise('UsernameNotFoundException', name),
    userExists: (m, name) => m.people.has(name.toLowerCase()), createUser: (m, p) => { m.people.set(p.username.toLowerCase(), p) },
  }
  const login = p => new Native('Authentication', { name: p.username, person: p })
  rt.extraMethods.Authentication = { getName: a => a.name, getAuthorities: a => new JList(a.person.authorities.map(authority)), getPrincipal: a => a.person, isAuthenticated: () => true }

  // ---- The rules ----
  const http = () => new Native('HttpSecurity', { rules: null, csrf: true, basic: false, form: false })
  const configured = (h, configure, target) => { if (configure) rt.fn(configure)(target); return h }
  rt.extraMethods.HttpSecurity = {
    csrf: (h, f) => configured(h, f, new Native('CsrfConfigurer', { h })),
    httpBasic: (h, f) => { h.basic = true; return configured(h, f, new Native('Configurer')) },
    formLogin: (h, f) => { h.form = true; return configured(h, f, new Native('Configurer')) },
    sessionManagement: (h, f) => configured(h, f, new Native('SessionConfigurer')),
    authorizeHttpRequests: (h, f) => { h.rules ??= []; return configured(h, f, new Native('Rules', { h })) },
    build: h => new Native('SecurityFilterChain', { http: h }),
  }
  rt.extraStatics.AbstractHttpConfigurer = {}
  rt.extraMethods.CsrfConfigurer = { disable: c => { c.h.csrf = false; return c.h } }
  rt.extraMethods.SessionConfigurer = { sessionCreationPolicy: s => s }
  rt.extraConstants.SessionCreationPolicy = { STATELESS: 1, IF_REQUIRED: 2, ALWAYS: 3, NEVER: 4 }
  rt.extraStatics.Customizer = { withDefaults: () => () => undefined }
  rt.extraConstants.HttpMethod = Object.fromEntries(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(m => [m, new Native('HttpMethod', { name: m, text: m })]))
  const after = r => { if (r.h.closed) rt.raise('IllegalStateException', 'Can’t configure requestMatchers after anyRequest', 'anyRequest() must be the last rule.') }
  rt.extraMethods.Rules = {
    requestMatchers: (r, ...a) => { after(r); const method = a[0] instanceof Native ? a[0].name : null; const paths = (method ? a.slice(1) : a).map(pathTest); return new Native('Rule', { h: r.h, test: (verb, path) => (!method || method === verb) && (!paths.length || paths.some(p => p(path))) }) },
    anyRequest: r => { after(r); r.h.closed = true; return new Native('Rule', { h: r.h, test: () => true }) },
  }
  const allow = who => r => { r.h.rules.push({ test: r.test, who }); return new Native('Rules', { h: r.h }) }
  const needs = (...names) => p => (p ? p.authorities.some(a => names.includes(a)) : null)
  rt.extraMethods.Rule = {
    permitAll: allow(() => true), denyAll: allow(p => (p ? false : null)), authenticated: allow(p => (p ? true : null)),
    hasRole: (r, name) => allow(needs(`ROLE_${name}`))(r), hasAnyRole: (r, ...names) => allow(needs(...names.map(n => `ROLE_${n}`)))(r),
    hasAuthority: (r, name) => allow(needs(name))(r), hasAnyAuthority: (r, ...names) => allow(needs(...names))(r),
  }

  /** What stands at the door. `find` looks a bean up by its type. Null if this app has no security. */
  function guard(find) {
    const chain = find('SecurityFilterChain')
    if (!chain) return null
    const { rules, csrf, basic } = chain.http
    const people = find('UserDetailsService')
    const encoder = find('PasswordEncoder') ?? new Native('DelegatingPasswordEncoder')
    function who(header) {
      const m = /^Basic (.+)$/i.exec(header ?? '')
      if (!m || !basic) return { me: null }
      const [name, ...rest] = atob(m[1]).split(':')
      if (!people) return { wrong: true }
      let p
      try { p = typeof people === 'function' ? people(name) : rt.invoke(people, 'loadUserByUsername', [name]) } catch (e) {
        if (e instanceof Thrown && e.obj.cls.name === 'UsernameNotFoundException') return { wrong: true }
        throw e
      }
      if (p === null) return { wrong: true }
      const [username, password, roles] = p instanceof JObj
        ? [rt.invoke(p, 'getUsername', []), rt.invoke(p, 'getPassword', []), rt.library.itemsOf(rt.invoke(p, 'getAuthorities', [])).map(a => a.name)]
        : [p.username, p.password, p.authorities]
      return rt.invoke(encoder, 'matches', [rest.join(':'), password]) ? { me: login(person(username, password, roles)) } : { wrong: true }
    }
    /** true, or the status to refuse with: 401 for "who are you?", 403 for "not you". */
    function allows(verb, path, me) {
      if (!rules) return true
      const rule = rules.find(r => r.test(verb, path))
      const answer = rule ? rule.who(me?.person ?? null) : me ? false : null
      return answer === true ? true : answer === null && basic ? 401 : 403
    }
    const check = (verb, path, headers) => {
      const { me, wrong } = who(headers.authorization)
      if (csrf && !['GET', 'HEAD', 'OPTIONS'].includes(verb)) return { me: null, status: 403, why: 'Spring refused this because of its CSRF check, which protects websites that use cookies. An API that gets a password with every request can turn it off: csrf(csrf -> csrf.disable()).' }
      if (wrong) return { status: 401 }
      const answer = allows(verb, path, me)
      return answer === true ? { me } : { me, status: answer }
    }
    return Object.assign(check, { allows })
  }
  return { http, guard }
}

export const SECURITY_TYPES = ['BCryptPasswordEncoder', 'PasswordEncoder', 'PasswordEncoderFactories', 'SecurityFilterChain', 'HttpSecurity', 'Customizer', 'HttpMethod', 'User', 'UserDetails', 'UserDetailsService', 'InMemoryUserDetailsManager', 'Authentication', 'Principal', 'GrantedAuthority', 'SimpleGrantedAuthority', 'SessionCreationPolicy', 'AbstractHttpConfigurer']
