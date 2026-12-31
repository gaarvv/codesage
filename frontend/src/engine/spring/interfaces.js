// Clients without code: an interface says what can be asked, and Spring writes the class for it.
import { JavaError } from '../java/parser.js'
import { JArray, JList, JObj, JOptional, Native } from '../java/values.js'

export const INTERFACE_TYPES = ['HttpServiceProxyFactory', 'RestClientAdapter', 'HttpServiceGroup', 'HttpServiceGroups']
export const INTERFACE_ANNOTATIONS = ['HttpExchange', 'GetExchange', 'PostExchange', 'PutExchange', 'PatchExchange', 'DeleteExchange', 'ImportHttpServices']
export const INTERFACE_PRELUDE = {
  RestClientHttpServiceGroupConfigurer: '@FunctionalInterface interface RestClientHttpServiceGroupConfigurer { void configureGroups(HttpServiceGroups groups); }',
}
const mark = (x, ...names) => x?.annotations?.find(a => names.includes(a.name)) ?? null
const EXCHANGES = INTERFACE_ANNOTATIONS.slice(0, -1)
const PARTS = ['PathVariable', 'RequestParam', 'RequestHeader', 'RequestBody']

/**
 * @param told      the settings
 * @param constant  what stands in an annotation
 * @param filled    puts in what stands behind each ${…} of a setting
 * @param limitOf   a time in the settings, in milliseconds
 * @param configurers  the learner's beans that have a say about each group
 */
export function installInterfaces(rt, { rest, constant, told, filled, limitOf, configurers }) {
  const { raise } = rt
  const first = v => (Array.isArray(v) ? v[0] : v)
  const linesOf = v => [].concat(constant(v) ?? [])

  /** What the annotations above a method say about it. */
  function planOf(cls, m) {
    const own = mark(m, ...EXCHANGES)
    if (!own) return null
    const above = mark(cls, 'HttpExchange')
    const [a, b] = [above, own].map(x => first(constant(x?.args.url ?? x?.args.value)) ?? '')
    const verb = own.name === 'HttpExchange' ? constant(own.args.method) ?? (above && constant(above.args.method)) ?? '' : own.name.replace('Exchange', '').toUpperCase()
    if (!verb) throw new JavaError(`${cls.name}.${m.name} doesn’t say whether it’s a GET, a POST, or something else`, m.line, 'Write @GetExchange, or @HttpExchange(method = "GET").')
    const said = name => constant(own.args[name]) ?? (above ? constant(above.args[name]) : undefined)
    const headers = [...(above ? linesOf(above.args.headers) : []), ...linesOf(own.args.headers)].map(l => { const at = l.indexOf('='); return [l.slice(0, at).trim().toLowerCase(), l.slice(at + 1).trim()] })
    return { verb, url: a && b ? `${a}${!a.endsWith('/') && !b.startsWith('/') ? '/' : ''}${b}` : a || b, headers: { ...(said('accept') && { accept: [].concat(said('accept')).join(', ') }), ...(said('contentType') && { 'content-type': said('contentType') }), ...Object.fromEntries(headers) }, version: said('version') }
  }
  const partOf = p => PARTS.map(n => mark(p, n)).find(Boolean)

  /** An object that looks like the interface. Each call becomes a question over the network. */
  function createClient(cls, client) {
    if (cls?.kind !== 'interface') throw new JavaError(`${cls?.name ?? 'This'} is not an interface`, rt.line, 'Spring writes the class itself. It only wants to know what can be asked.')
    const plans = new Map(cls.methods.map(m => [m, planOf(cls, m)]))
    if (![...plans.values()].some(Boolean)) throw new JavaError(`No @HttpExchange methods in ${cls.name}`, cls.line, 'Put @GetExchange("/…") above each method.')
    for (const [m, plan] of plans) if (plan) for (const p of m.params) {
      if (!partOf(p) && !['URI', 'HttpMethod'].includes(p.type.name)) throw new JavaError(`Could not resolve parameter [${m.params.indexOf(p)}] in ${cls.name}.${m.name}: No suitable resolver`, p.line ?? m.line, `Say where ${p.name} belongs: @PathVariable, @RequestParam, @RequestHeader or @RequestBody.`)
    }
    const text = v => rt.str(v)
    const proxy = Object.assign(new JObj(cls), { ready: true })
    const answer = (name, args, method) => {
      const m = method ?? cls.methods.find(x => x.name === name && x.params.length === args.length)
      const plan = plans.get(m)
      if (!plan) return raise('IllegalStateException', `Unexpected method invocation: ${cls.name}.${name}`, 'Only methods with @GetExchange, @PostExchange and so on ask somebody.')
      const { RequestSpec } = rt.extraMethods
      let r = rest.methods.RestClient.method(client, { text: plan.verb })
      Object.assign(r, { headers: { ...r.headers, ...plan.headers }, ...(plan.version !== undefined && { version: plan.version }) })
      const [query, variables] = [[], new Map()]
      let { url } = plan
      let body = null
      m.params.forEach((p, i) => {
        const [value, a] = [args[i], partOf(p)]
        if (!a) { if (p.type.name === 'URI') { if (value !== null) url = value } else r.method = value.text; return }
        const called = first(constant(a.args.value ?? a.args.name)) ?? p.name
        if (a.name === 'RequestBody') { if (value === null && constant(a.args.required) !== false) raise('IllegalArgumentException', 'RequestBody is required'); body = value; return }
        const wanted = value ?? (a.args.defaultValue ? constant(a.args.defaultValue) : null)
        if (wanted === null || (wanted instanceof JOptional && wanted.value === null)) {
          if (constant(a.args.required) !== false && !(wanted instanceof JOptional)) raise('IllegalArgumentException', `Missing ${{ PathVariable: 'path variable', RequestParam: 'request parameter', RequestHeader: 'request header' }[a.name]} value '${called}'`)
          return
        }
        const values = (wanted instanceof JOptional ? [wanted.value] : wanted instanceof JList || wanted instanceof JArray ? wanted.items : [wanted]).map(text)
        if (a.name === 'PathVariable') variables.set(called, values.join(','))
        else if (a.name === 'RequestHeader') r = RequestSpec.header(r, called, values.join(', '))
        else query.push(...values.map(v => `${rest.encode(called)}=${rest.encode(v)}`))
      })
      r = typeof url === 'string'
        ? RequestSpec.uri(r, url.replace(/\{([^{}]+)\}/g, (all, id) => (variables.has(id) ? `{${id}}` : raise('IllegalArgumentException', `Map has no value for '${id}'`))), rt.library.makeMap([...variables]))
        : RequestSpec.uri(r, url)
      if (query.length) r.url += `${r.url.includes('?') ? '&' : '?'}${query.join('&')}`
      if (body !== null) r = RequestSpec.body(r, body)
      const reply = rest.judged(rest.methods.RequestSpec.retrieve(r))
      return shaped(reply, m.returns)
    }
    proxy.handler = Object.assign(answer, { names: cls.methods.map(m => m.name), knows: name => ['toString', 'equals', 'hashCode'].includes(name) })
    return proxy
  }
  /** What comes back, in the shape that the method promises. */
  function shaped(reply, type) {
    const [inner] = type.args
    if (type.name === 'void') return undefined
    if (type.name === 'HttpHeaders') return rest.headersOf(reply.headers)
    if (type.name === 'ResponseEntity') return rest.entity(reply, inner?.name === 'Void' ? null : inner ? rest.read(reply, inner) : null)
    if (type.name === 'Optional') return new JOptional(rest.read(reply, inner))
    return rest.read(reply, type)
  }

  // ---- Made by hand ----
  rt.extraStatics.RestClientAdapter = { create: client => new Native('RestClientAdapter', { client }) }
  const factory = adapter => new Native('HttpServiceProxyFactoryBuilder', { adapter })
  rt.extraStatics.HttpServiceProxyFactory = { builderFor: factory, builder: () => factory(null) }
  rt.extraMethods.HttpServiceProxyFactoryBuilder = {
    exchangeAdapter: (b, adapter) => { b.adapter = adapter; return b },
    build: b => (b.adapter ? new Native('HttpServiceProxyFactory', { client: b.adapter.client }) : raise('IllegalArgumentException', 'HttpClientAdapter is required')),
  }
  rt.extraMethods.HttpServiceProxyFactory = { createClient: (f, type) => createClient(type.cls, f.client) }

  // ---- Made by Spring: @ImportHttpServices ----
  /** The interfaces that somebody wants to have as beans. */
  function importedBy(classes) {
    const groups = new Map()
    const list = []
    for (const c of classes) for (const a of c.annotations.filter(x => x.name === 'ImportHttpServices')) {
      if (a.args.basePackages || a.args.basePackageClasses) throw new JavaError('All files here are in one package, so there is nothing to search in', a.line ?? c.line, 'Name the interfaces: @ImportHttpServices(types = WeatherClient.class).')
      const group = constant(a.args.group) ?? 'default'
      const types = a.args.types ?? a.args.value
      for (const t of types ? types.items ?? [types] : []) {
        const cls = rt.classes.get(t.name)
        if (cls?.kind !== 'interface') throw new JavaError(`${t.name} is not an interface`, a.line ?? c.line, 'Spring writes the class itself, and only needs the interface.')
        list.push({ id: cls.name, method: `${group}#${cls.name}`, cls, type: cls.name, make: () => createClient(cls, clientOf(groups, group)) })
      }
    }
    return list
  }
  /** One client for all interfaces of a group: an address, how long to wait, and whatever the learner adds. */
  function clientOf(groups, name) {
    if (!groups.has(name)) {
      const of = key => told.look(`spring.http.serviceclient.${name}.${key}`)
      const time = key => (of(key) === undefined ? undefined : limitOf(of(key)))
      const b = rest.bootBuilder(time('read-timeout'), time('connect-timeout'))
      const base = of('base-url')
      if (base !== undefined) b.base = filled(base)
      const headers = `spring.http.serviceclient.${name}.default-header.`
      for (const [, key] of told.keys()) if (key.startsWith(headers)) b.headers[key.slice(headers.length).toLowerCase()] = filled(told.look(key))
      const group = new Native('HttpServiceGroup', { called: name, builder: b })
      for (const c of configurers()) { const all = new Native('HttpServiceGroups', { list: [group] }); if (c instanceof JObj) rt.invoke(c, 'configureGroups', [all]); else rt.fn(c)(all) }
      groups.set(name, rest.methods.RestClientBuilder.build(b))
    }
    return groups.get(name)
  }
  rt.extraMethods.HttpServiceGroup = { name: g => g.called }
  rt.extraMethods.HttpServiceGroups = {
    filterByName: (g, ...names) => new Native('HttpServiceGroups', { list: g.list.filter(x => names.includes(x.called)) }), filter: (g, f) => new Native('HttpServiceGroups', { list: g.list.filter(x => rt.fn(f)(x) === true) }),
    forEachClient: (g, f) => g.list.forEach(x => rt.fn(f)(x, x.builder)),
  }
  return { importedBy }
}
