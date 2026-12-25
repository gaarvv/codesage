// A small stand-in for Spring Boot: it finds beans, connects them, and answers requests.
import { JavaError, parse } from '../java/parser.js'
import { check } from '../java/check.js'
import { createRuntime } from '../java/runtime.js'
import { didYouMean, JList, JObj, JOptional, Native, showType, Thrown } from '../java/values.js'
import { createDatabase } from './data.js'
import { fromJson, toJson } from './json.js'
import { BEANS, KNOWN, REASON, STATUS, VERBS } from './names.js'

const mark = (x, ...names) => x?.annotations?.find(a => names.includes(a.name)) ?? null
const constant = v => (v?.t === 'literal' ? v.value : v?.t === 'field' ? v.name : v?.t === 'unary' && v.op === '-' ? -constant(v.value) : v?.t === 'array' ? v.items.map(constant) : v?.t === 'name' ? v.name : undefined)
const plain = v => (v === undefined ? undefined : Array.isArray(v) ? v[0] : v)
/** Spring's own exceptions carry the status they should answer with. */
const HTTP_ERRORS = { MethodArgumentNotValidException: 400, HttpMessageNotReadableException: 400, MethodArgumentTypeMismatchException: 400, MissingServletRequestParameterException: 400 }

// ---- HTTP types: ResponseEntity, HttpStatus, ProblemDetail ----
function installHttp(rt) {
  const status = Object.fromEntries(Object.entries(STATUS).map(([name, code]) => [name, new Native('HttpStatus', { name, code, show: () => `${code} ${name}` })]))
  const codeOf = s => (typeof s === 'number' ? s : s?.code ?? rt.raise('IllegalArgumentException', 'A status is needed'))
  const entity = (code, body = null, headers = {}) => new Native('ResponseEntity', { code, body, headers })
  const builder = (code, headers = {}) => new Native('BodyBuilder', { code, headers })
  rt.extraConstants.HttpStatus = status
  rt.extraConstants.GenerationType = { IDENTITY: 1, AUTO: 2, SEQUENCE: 3 }
  rt.extraConstants.EnumType = { STRING: 1, ORDINAL: 2 }
  rt.extraStatics.HttpStatus = { valueOf: c => Object.values(status).find(s => s.code === c || s.name === c) ?? rt.raise('IllegalArgumentException', `No matching constant for [${rt.str(c)}]`) }
  rt.extraMethods.HttpStatus = { value: s => s.code, name: s => s.name, getReasonPhrase: s => REASON[s.code] }
  rt.extraStatics.ResponseEntity = {
    ok: (...a) => (a.length ? entity(200, a[0]) : builder(200)), status: s => builder(codeOf(s)), notFound: () => builder(404), noContent: () => builder(204), badRequest: () => builder(400),
    accepted: () => builder(202), internalServerError: () => builder(500), unprocessableContent: () => builder(422), created: uri => builder(201, { location: rt.str(uri) }),
    of: o => (o.value === null ? entity(404) : entity(200, o.value)),
  }
  rt.extraConstruct.ResponseEntity = (...a) => (a.length === 1 ? entity(codeOf(a[0])) : entity(codeOf(a.at(-1)), a[0]))
  rt.extraMethods.BodyBuilder = { body: (b, v) => entity(b.code, v, b.headers), build: b => entity(b.code, null, b.headers), header: (b, k, v) => builder(b.code, { ...b.headers, [k.toLowerCase()]: v }), location: (b, uri) => builder(b.code, { ...b.headers, location: rt.str(uri) }) }
  rt.extraMethods.ResponseEntity = { getBody: e => e.body, getStatusCode: e => Object.values(status).find(s => s.code === e.code) }
  rt.extraStatics.URI = { create: text => new Native('URI', { text }) }
  const problem = (code, detail = null) => {
    const p = new Native('ProblemDetail', { code, detail, title: REASON[code] ?? null, more: {} })
    p.json = () => ({ ...(p.detail === null ? {} : { detail: p.detail }), status: p.code, title: p.title, ...p.more })
    return p
  }
  rt.extraStatics.ProblemDetail = { forStatus: s => problem(codeOf(s)), forStatusAndDetail: (s, d) => problem(codeOf(s), d) }
  rt.extraMethods.ProblemDetail = { setTitle: (p, v) => { p.title = v }, setDetail: (p, v) => { p.detail = v }, setProperty: (p, k, v) => { p.more[k] = toJson(rt, v) }, getDetail: p => p.detail, getStatus: p => p.code }
  rt.extraConstruct.ResponseStatusException = (s, reason = null) => rt.makeException('ResponseStatusException', `${codeOf(s)} ${Object.keys(STATUS).find(k => STATUS[k] === codeOf(s))}${reason ? ` "${reason}"` : ''}`, { status: codeOf(s), reason })
  rt.extraMethods.ResponseStatusException = { getReason: e => e.reason, getStatusCode: e => Object.values(status).find(s => s.code === e.status) }
  return { status, entity }
}

// ---- Validation ----
const amount = a => constant(a.args.value) ?? 0
const RULES = {
  NotNull: v => v !== null, NotBlank: v => typeof v === 'string' && v.trim() !== '',
  NotEmpty: (v, a, rt) => v !== null && (typeof v === 'string' ? v !== '' : rt.library.itemsOf(v).length > 0),
  Min: (v, a, rt) => v === null || rt.compare(v, amount(a)) >= 0, Max: (v, a, rt) => v === null || rt.compare(v, amount(a)) <= 0,
  Positive: (v, a, rt) => v === null || rt.compare(v, 0) > 0, PositiveOrZero: (v, a, rt) => v === null || rt.compare(v, 0) >= 0,
  Size: (v, a, rt) => { if (v === null) return true; const n = typeof v === 'string' ? v.length : rt.library.itemsOf(v).length; return n >= (constant(a.args.min) ?? 0) && n <= (constant(a.args.max) ?? Infinity) },
  Email: v => v === null || /^[^\s@]+@[^\s@]+$/.test(v), Pattern: (v, a) => v === null || new RegExp(`^(?:${constant(a.args.regexp)})$`).test(v),
}
const RULE_TEXT = { NotNull: 'must not be null', NotBlank: 'must not be blank', NotEmpty: 'must not be empty', Min: a => `must be greater than or equal to ${amount(a)}`, Max: a => `must be less than or equal to ${amount(a)}`, Positive: 'must be greater than 0', PositiveOrZero: 'must be greater than or equal to 0', Size: a => `size must be between ${constant(a.args.min) ?? 0} and ${constant(a.args.max) ?? 2147483647}`, Email: 'must be a well-formed email address', Pattern: a => `must match "${constant(a.args.regexp)}"` }

function violations(rt, obj, path = '') {
  if (!(obj instanceof JObj) || !['record', 'class'].includes(obj.cls.kind)) return []
  return (obj.cls.components ?? obj.cls.fields).flatMap(p => {
    const v = obj.f[p.name] ?? null
    const own = p.annotations.filter(a => a.name in RULES && !RULES[a.name](v, a, rt)).map(a => {
      const text = RULE_TEXT[a.name]
      return { field: path + p.name, message: constant(a.args.message) ?? (typeof text === 'function' ? text(a) : text) }
    })
    return mark(p, 'Valid') ? [...own, ...violations(rt, v, `${path}${p.name}.`)] : own
  })
}

/** Starts the learner's application. Throws a JavaError if Spring would refuse to start. */
export function startApp(code) {
  const program = parse(code)
  check(program, KNOWN)
  const rt = createRuntime(program)
  const http = installHttp(rt)
  const db = createDatabase(rt)
  const own = [...rt.classes.values()].filter(c => !c.native)

  rt.extraMethods.MethodArgumentNotValidException = {
    getBindingResult: e => new Native('BindingResult', { errors: e.errors }), getFieldErrors: e => new JList(e.errors.map(x => new Native('FieldError', x))),
  }
  rt.extraMethods.BindingResult = { getFieldErrors: b => new JList(b.errors.map(x => new Native('FieldError', x))) }
  rt.extraMethods.FieldError = { getField: e => e.field, getDefaultMessage: e => e.message }

  // A call from one bean to another passes through Spring, which is where @Transactional happens.
  rt.intercept = (obj, method, run) => (obj.isBean && (mark(method, 'Transactional') || mark(obj.cls, 'Transactional')) && !method.mods.has('private') ? db.transaction(run) : run())
  rt.beanHint = cls => (mark(cls, ...BEANS) || db.isRepository(cls) ? `Ask Spring for a ${cls.name} in your constructor, and call the method on that.` : null)

  // ---- Beans ----
  const beans = new Map() // class name or @Bean method to its one object
  const making = []
  const sources = [
    ...own.filter(c => mark(c, ...BEANS) && c.kind === 'class').map(c => ({ id: c.name, cls: c, make: () => build(c) })),
    ...own.filter(c => db.isRepository(c)).map(c => ({ id: c.name, cls: c, make: () => db.createRepository(c) })),
    ...own.filter(c => mark(c, 'Configuration')).flatMap(c => c.methods.filter(m => mark(m, 'Bean')).map(m => ({ id: `${c.name}.${m.name}`, type: m.returns.name, cls: rt.classes.get(m.returns.name), make: () => rt.invokeMethod(get(sources.find(s => s.id === c.name)), m, m.params.map((p, i) => inject(p.type, m.name, i, m.line))) }))),
  ]
  function get(source) {
    if (beans.has(source.id)) return beans.get(source.id)
    if (making.includes(source.id)) throw new JavaError(`${making.at(-1)} and ${source.id} need each other, so Spring can’t create either`, source.cls?.line, 'Move the shared part into a third class.')
    making.push(source.id)
    const bean = source.make()
    if (bean instanceof JObj) bean.isBean = true
    making.pop()
    beans.set(source.id, bean)
    return bean
  }
  const matching = type => sources.filter(s => s.type === type.name || (s.cls && rt.isA(s.cls, type.name) && type.name !== 'Object'))
  function inject(type, owner, index, line) {
    if (type.name === 'List') return new JList(matching(type.args[0]).map(get))
    const found = matching(type)
    const chosen = found.length > 1 ? found.filter(s => mark(s.cls, 'Primary')) : found
    if (chosen.length === 1) return get(chosen[0])
    if (found.length > 1) throw new JavaError(`${owner} needs one ${type.name}, but Spring found ${found.length}: ${found.map(s => s.id).join(', ')}`, line, 'Mark one of them @Primary.')
    const cls = rt.classes.get(type.name)
    throw new JavaError(`${owner} needs a ${showType(type)}, but Spring has no bean of that type`, line, !cls || cls.native ? 'Only classes that Spring manages can be asked for here.' : cls.kind === 'interface' ? `No class that implements ${type.name} is marked @Service or @Component.` : `Add @Service above class ${type.name}, so Spring creates one.`)
  }
  function build(cls) {
    const marked = cls.constructors.filter(c => mark(c, 'Autowired'))
    const constructor = marked[0] ?? (cls.constructors.length === 1 ? cls.constructors[0] : cls.constructors.find(c => !c.params.length))
    if (cls.constructors.length && !constructor) throw new JavaError(`${cls.name} has ${cls.constructors.length} constructors, and Spring can’t tell which to use`, cls.line, 'Mark one with @Autowired.')
    const obj = rt.construct(cls, (constructor?.params ?? []).map((p, i) => inject(p.type, cls.name, i, constructor.line)), cls.line)
    for (const f of cls.fields) if (mark(f, 'Autowired')) obj.f[f.name] = inject(f.type, cls.name, 0, f.line)
    return obj
  }

  // ---- Routes ----
  const clean = p => `/${p}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1')
  const pathsOf = a => { const v = constant(a?.args.value ?? a?.args.path); return v === undefined ? [''] : [].concat(v) }
  const routes = []
  for (const cls of own.filter(c => c.kind === 'class')) {
    const mapped = cls.methods.filter(m => mark(m, 'RequestMapping', ...Object.keys(VERBS)))
    if (!mapped.length) continue
    if (!mark(cls, 'RestController', 'Controller')) throw new JavaError(`${cls.name} handles requests, but Spring doesn’t know it’s a controller`, cls.line, `Add @RestController above class ${cls.name}.`)
    const web = mark(cls, 'RestController') || mark(cls, 'ResponseBody')
    for (const m of mapped) {
      const a = mark(m, 'RequestMapping', ...Object.keys(VERBS))
      const verb = VERBS[a.name] ?? plain(constant(a.args.method)) ?? 'ANY'
      for (const base of pathsOf(mark(cls, 'RequestMapping'))) for (const path of pathsOf(a)) {
        const full = clean(`${base}/${path}`)
        const names = []
        const pattern = new RegExp(`^${full.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, n) => { names.push(n); return '([^/]+)' })}$`)
        const shape = `${verb} ${full.replace(/\{\w+\}/g, '{}')}`
        const twin = routes.find(r => r.shape === shape)
        if (twin) throw new JavaError(`Two methods both answer ${verb} ${full}: ${twin.method.name} and ${m.name}`, m.line, 'Change the path or the verb of one of them.')
        routes.push({ verb, full, pattern, names, shape, cls, method: m, body: web || mark(m, 'ResponseBody') })
      }
      for (const p of m.params) {
        if (mark(p, 'PathVariable') && !pathsOf(a).concat(pathsOf(mark(cls, 'RequestMapping'))).some(x => x.includes(`{${plain(constant(mark(p, 'PathVariable').args.value ?? mark(p, 'PathVariable').args.name)) ?? p.name}}`))) {
          throw new JavaError(`${m.name} wants the path variable ${p.name}, but its path has no {${p.name}}`, m.line, 'The name in the braces and the parameter name must match.')
        }
      }
    }
  }
  routes.sort((a, b) => a.names.length - b.names.length)

  // Repositories are checked first, as a misspelt query method stops a real app too.
  sources.filter(s => s.cls && db.isRepository(s.cls)).forEach(get)
  sources.forEach(get)
  const runners = sources.filter(s => s.cls && rt.isA(s.cls, 'CommandLineRunner')).map(get)
  runners.forEach(r => rt.invoke(r, 'run', []))
  db.endRequest()

  // ---- Requests ----
  function fromText(text, type) {
    if (type.name === 'Optional') return new JOptional(text === null ? null : fromText(text, type.args[0]))
    if (type.name === 'List') return new JList(text.split(',').map(t => fromText(t, type.args[0])))
    if (type.name === 'String' || type.name === 'Object') return text
    return fromJson(rt, text, type)
  }
  function argument(p, route, req, params) {
    const named = a => plain(constant(a.args.value ?? a.args.name)) ?? p.name
    const convert = (text, name) => {
      try { return fromText(text, p.type) } catch { return rt.raise('MethodArgumentTypeMismatchException', `Failed to convert value '${text}' of ${name} to ${showType(p.type)}`) }
    }
    const variable = mark(p, 'PathVariable')
    if (variable) return convert(params[named(variable)], named(variable))
    const outside = mark(p, 'RequestParam', 'RequestHeader')
    const simple = ['String', 'int', 'long', 'Integer', 'Long', 'boolean', 'Boolean', 'double', 'Double', 'Optional'].includes(p.type.name)
    if (outside || (simple && !mark(p, 'RequestBody'))) {
      const name = outside ? named(outside) : p.name
      const text = outside?.name === 'RequestHeader' ? req.headers[name.toLowerCase()] ?? null : req.query.get(name)
      if (text !== null && text !== '') return convert(text, name)
      const fallback = outside && constant(outside.args.defaultValue)
      if (fallback !== undefined && fallback !== null) return convert(fallback, name)
      if (p.type.name === 'Optional') return new JOptional(null)
      if (!outside || constant(outside.args.required) === false) {
        if (route.names.includes(p.name)) rt.raise('IllegalStateException', `${p.name} is empty`, `It’s part of the path, so mark it @PathVariable ${p.type.name} ${p.name}.`)
        if (['int', 'long', 'double', 'boolean'].includes(p.type.name)) rt.raise('IllegalStateException', `Optional ${p.type.name} parameter '${name}' is present but cannot be translated into a null value`, 'Use the class version, like Integer, or give it a defaultValue.')
        return text
      }
      return rt.raise('MissingServletRequestParameterException', `Required request parameter '${name}' is not present`)
    }
    if (mark(p, 'RequestBody')) {
      if (!req.body || req.body.trim() === 'null') rt.raise('HttpMessageNotReadableException', 'Required request body is missing')
      if (p.type.name === 'String') return req.body
      let v
      try { v = fromJson(rt, JSON.parse(req.body), p.type) } catch (e) { if (e instanceof Thrown || e instanceof JavaError) throw e; rt.raise('HttpMessageNotReadableException', `JSON parse error: ${e.message}`) }
      if (mark(p, 'Valid', 'Validated')) {
        const errors = violations(rt, v)
        if (errors.length) rt.throwObject(rt.makeException('MethodArgumentNotValidException', `Validation failed for ${p.name}: ${errors.map(e => `${e.field} ${e.message}`).join(', ')}`, { errors }))
      }
      return v
    }
    return rt.raise('IllegalStateException', `Spring doesn’t know where ${p.name} comes from`, `Mark ${p.name} with @RequestBody, @PathVariable or @RequestParam.`)
  }

  const errorBody = (status, path) => ({ timestamp: new Date().toISOString(), status, error: REASON[status] ?? 'Error', path })
  function respond(value, method) {
    const fixed = mark(method, 'ResponseStatus')
    let status = fixed ? STATUS[plain(constant(fixed.args.value ?? fixed.args.code))] : 200
    let headers = {}
    let v = value
    if (v instanceof Native && v.type === 'BodyBuilder') rt.raise('IllegalStateException', 'The ResponseEntity was never finished', 'End it with .build() or .body( … ).')
    if (v instanceof Native && v.type === 'ResponseEntity') ({ code: status, body: v, headers } = v)
    if (v instanceof Native && v.type === 'ProblemDetail' && !fixed && value === v) status = v.code
    if (v === undefined || v === null) return { status, body: undefined, headers }
    if (typeof v === 'string') return { status, body: v, headers }
    return { status, body: toJson(rt, v), headers }
  }

  function handleError(e, route, path) {
    const obj = e.obj
    const handlers = [route?.cls, ...own.filter(c => mark(c, 'RestControllerAdvice', 'ControllerAdvice'))].filter(Boolean)
    for (const cls of handlers) {
      const options = cls.methods.filter(m => mark(m, 'ExceptionHandler')).map(m => {
        const listed = mark(m, 'ExceptionHandler').args.value
        const names = listed ? (listed.items ?? [listed]).map(l => l.name) : m.params.map(p => p.type.name)
        return { m, distance: Math.min(...names.map(n => { const at = rt.chain(obj.cls).findIndex(c => c.name === n); return at < 0 ? Infinity : at })) }
      }).filter(o => o.distance < Infinity).sort((a, b) => a.distance - b.distance)
      if (options[0]) return respond(rt.invokeMethod(get(sources.find(s => s.id === cls.name)), options[0].m, options[0].m.params.map(() => obj)), options[0].m)
    }
    const marked = rt.chain(obj.cls).map(c => mark(c, 'ResponseStatus')).find(Boolean)
    const status = obj.status ?? HTTP_ERRORS[obj.cls.name] ?? (marked ? STATUS[plain(constant(marked.args.value ?? marked.args.code))] : 500)
    if (status === 500) rt.log('error', `${rt.str(obj)}${e.line ? ` (line ${e.line})` : ''}${obj.hint ? `. ${obj.hint}` : ''}`)
    return { status, body: errorBody(status, path), headers: {}, thrown: status === 500 ? { text: rt.str(obj), hint: obj.hint, line: e.line } : null }
  }

  /** Sends one pretend HTTP request, and gives back the status, body and headers. */
  function request(verb, url, { body, rawBody, headers = {} } = {}) {
    const [path, search = ''] = url.split('?')
    const req = { query: new URLSearchParams(search), body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)), headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) }
    const here = routes.filter(r => r.pattern.test(path))
    const route = here.find(r => r.verb === verb || r.verb === 'ANY')
    try {
      if (!route) return { status: here.length ? 405 : 404, body: errorBody(here.length ? 405 : 404, path), headers: {}, noRoute: true }
      if (!route.body) throw new JavaError(`${route.cls.name} is a @Controller, so Spring looks for a web page named after what it returns`, route.cls.line, 'Use @RestController to send the value itself.')
      const params = Object.fromEntries(route.pattern.exec(path).slice(1).map((v, i) => [route.names[i], decodeURIComponent(v)]))
      try {
        const args = route.method.params.map(p => argument(p, route, req, params))
        return respond(rt.invoke(get(sources.find(s => s.id === route.cls.name)), route.method.name, args, route.method.line), route.method)
      } catch (e) {
        if (!(e instanceof Thrown)) throw e
        return handleError(e, route, path)
      }
    } finally { db.endRequest() }
  }

  return { rt, request, routes, logs: rt.logs, http, suggest: didYouMean }
}
