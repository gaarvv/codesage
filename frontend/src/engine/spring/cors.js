// Which other websites may read this one's answers. A browser asks, and this is what Spring says.
import { JList, Native } from '../java/values.js'

export const CORS_TYPES = ['CorsConfiguration', 'CorsConfigurationSource', 'UrlBasedCorsConfigurationSource']
const ANYONE = '*'
const textOf = list => (list ?? []).join()

/** A browser that asks first whether it may send the real request. */
export const isPreflight = req => req.verb === 'OPTIONS' && Boolean(req.headers.origin) && 'access-control-request-method' in req.headers

export function installCors(rt, { pathTest }) {
  const items = v => (v === null ? null : [...rt.library.itemsOf(v)])
  const parts = { AllowedOrigins: 'origins', AllowedOriginPatterns: 'patterns', AllowedMethods: 'methods', AllowedHeaders: 'headers', ExposedHeaders: 'shown' }
  const one = { AllowedOrigin: 'origins', AllowedOriginPattern: 'patterns', AllowedMethod: 'methods', AllowedHeader: 'headers', ExposedHeader: 'shown' }
  rt.extraConstruct.CorsConfiguration = () => new Native('CorsConfiguration', { origins: null, patterns: null, methods: null, headers: null, shown: null, credentials: null, age: null })
  const known = name => (v => (v instanceof Native ? v.name : v))(name)
  rt.extraMethods.CorsConfiguration = {
    ...Object.fromEntries(Object.entries(parts).flatMap(([name, key]) => [[`set${name}`, (c, v) => { c[key] = items(v)?.map(known) ?? null; return key === 'patterns' ? c : undefined }], [`get${name}`, c => (c[key] ? new JList([...c[key]]) : null)]])),
    ...Object.fromEntries(Object.entries(one).map(([name, key]) => [`add${name}`, (c, v) => { (c[key] ??= []).push(known(v)) }])),
    setAllowCredentials: (c, v) => { c.credentials = v }, getAllowCredentials: c => c.credentials,
    setMaxAge: (c, v) => { c.age = v instanceof Native ? v.rank : v }, getMaxAge: c => c.age,
    applyPermitDefaultValues: c => { c.origins ??= c.patterns ? null : [ANYONE]; c.methods ??= ['GET', 'HEAD', 'POST']; c.headers ??= [ANYONE]; c.age ??= 1800; return c },
  }
  rt.extraConstants.CorsConfiguration = { ALL: ANYONE }
  rt.extraConstruct.UrlBasedCorsConfigurationSource = () => new Native('UrlBasedCorsConfigurationSource', { list: [] })
  rt.also.UrlBasedCorsConfigurationSource = ['CorsConfigurationSource']
  rt.extraMethods.UrlBasedCorsConfigurationSource = { registerCorsConfiguration: (s, pattern, config) => { s.list.push([pathTest(pattern), config]) } }

  /** The site that asks, if it may. */
  function originFor(config, origin) {
    if (config.origins?.includes(ANYONE)) {
      if (config.credentials === true) rt.raise('IllegalArgumentException', 'When allowCredentials is true, allowedOrigins cannot contain the special value "*" since that cannot be set on the "Access-Control-Allow-Origin" response header. To allow credentials to a set of origins, list them explicitly or consider using "allowedOriginPatterns" instead.')
      return ANYONE
    }
    const wanted = origin.replace(/\/$/, '').toLowerCase()
    if (config.origins?.some(o => o.replace(/\/$/, '').toLowerCase() === wanted)) return origin
    const fits = p => new RegExp(`^${p.replace(/\/$/, '').split('*').map(x => x.replace(/[.+?^$()|[\]\\{}]/g, '\\$&')).join('.*')}$`, 'i')
    return config.patterns?.some(p => fits(p).test(wanted)) ? origin : null
  }
  const VARY = { vary: 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers' }
  const REFUSED = { status: 403, body: 'Invalid CORS request' }

  /**
   * Null if this isn't a request from another site. Or else `headers` for the answer, and a `reply`
   * if it ends here: a refusal, or the answer to a browser that only asks what it may do.
   */
  function look(req, config) {
    const { origin } = req.headers
    if (!config && !origin) return null
    if (!origin || origin === 'http://localhost:8080') return { headers: VARY }
    const early = isPreflight(req)
    if (!config) return early ? { headers: VARY, reply: REFUSED } : { headers: VARY }
    const site = originFor(config, origin)
    const verb = early ? req.headers['access-control-request-method'] : req.verb
    const verbs = config.methods ?? ['GET', 'HEAD']
    const asked = (req.headers['access-control-request-headers'] ?? '').split(',').map(h => h.trim()).filter(Boolean)
    const free = config.headers?.includes(ANYONE)
    const granted = asked.filter(h => free || config.headers?.some(k => k.toLowerCase() === h.toLowerCase()))
    if (!site || !(verbs.includes(ANYONE) || verbs.includes(verb)) || (early && asked.length && !granted.length)) return { headers: VARY, reply: REFUSED }
    const headers = {
      ...VARY, 'access-control-allow-origin': site,
      ...(early && { 'access-control-allow-methods': verbs.includes(ANYONE) ? verb : textOf(verbs) }), ...(early && granted.length && { 'access-control-allow-headers': granted.join(', ') }),
      ...(config.shown?.length && { 'access-control-expose-headers': config.shown.join(', ') }), ...(config.credentials && { 'access-control-allow-credentials': 'true' }),
      ...(early && config.age !== null && { 'access-control-max-age': String(config.age) }),
    }
    return { headers, reply: early ? { status: 200, body: undefined } : undefined }
  }
  /** What @CrossOrigin says, on a class, on a method, or on both. */
  function fromMarks(marks, verb, constant) {
    const config = rt.extraConstruct.CorsConfiguration()
    const said = name => marks.flatMap(m => constant(m.args[name]) ?? [])
    for (const [key, list] of [['origins', [...said('value'), ...said('origins')]], ['patterns', said('originPatterns')], ['methods', said('methods')], ['headers', said('allowedHeaders')], ['shown', said('exposedHeaders')]]) if (list.length) config[key] = list
    config.credentials = said('allowCredentials').at(-1) === 'true' || null
    config.age = said('maxAge').at(-1) ?? null
    config.methods ??= [verb]
    return rt.extraMethods.CorsConfiguration.applyPermitDefaultValues(config)
  }
  /** What a source, Spring's or one of their own, says about this request. */
  const configFrom = (source, req, request) => (source instanceof Native ? source.list.find(([fits]) => fits(req.path))?.[1] ?? null : typeof source === 'function' ? source(request) : rt.invoke(source, 'getCorsConfiguration', [request]))
  return { look, configFrom, fromMarks }
}
