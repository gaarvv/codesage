// A small stand-in for Spring Boot: it finds beans, connects them, and answers requests.
import { JavaError, parseAll } from '../java/parser.js'
import { check } from '../java/check.js'
import { createRuntime } from '../java/runtime.js'
import { Dbl, didYouMean, JArray, JList, JObj, JOptional, Native, num, showType, Thrown } from '../java/values.js'
import { createActuator, HEALTH_PRELUDE, HEALTH_TYPES, installHealth, WANTS_ACTUATOR } from './actuator.js'
import { ASPECT_TYPES, installAspects } from './aspects.js'
import { CACHE_TYPES, installCaches } from './caches.js'
import { CRON_TYPES, installCron } from './cron.js'
import { createDatabase, DATA_TYPES } from './data.js'
import { EVENT_PRELUDE, EVENT_TYPES, installEvents } from './events.js'
import { installLines, LINE_TYPES } from './lines.js'
import { isMigration } from './migrations.js'
import { createFilters, doorOf, FILTER_TYPES, FILTERS_PRELUDE, installServlets, requestOf, responseOf } from './filters.js'
import { installInterfaces, INTERFACE_PRELUDE, INTERFACE_TYPES } from './interfaces.js'
import { fromJson, installMapper, JSON_TYPES, toJson } from './json.js'
import { installThat } from './assertj.js'
import { installJunit, isTestClass } from './junit.js'
import { installKafka, KAFKA_TYPES } from './kafka.js'
import { installSecurity, SECURITY_TYPES } from './security.js'
import { BEANS, KNOWN, REASON, STATUS, VERBS } from './names.js'
import { installMetrics, METRIC_TYPES } from './metrics.js'
import { installMocks } from './mockito.js'
import { installMockMvc } from './mockmvc.js'
import { installRedis, REDIS_TYPES } from './redis.js'
import { installVersions, VERSION_TYPES } from './versions.js'
import { inOneLine, installRest, REST_PRELUDE, REST_TYPES } from './rest.js'
import { installRetries, RETRY_TYPES } from './retries.js'
import { installRules, RULE_TYPES, RULES_PRELUDE } from './rules.js'
import { createBinder, gather, readSettings, secondsOf, suitsProfile } from './settings.js'
import { createContexts } from './slices.js'
import { createExpressions } from './spel.js'
import { createStage, STAGE_PRELUDE, STAGE_TYPES } from './stage.js'
import { TEST_TYPES } from './tests.js'
import { installTransactions, TRANSACTION_TYPES } from './transactions.js'
import { installAddresses } from './uri.js'
import { createWorld } from '../world/world.js'
import { isPreflight } from './cors.js'

const low = s => s[0].toLowerCase() + s.slice(1)
const mark = (x, ...names) => x?.annotations?.find(a => names.includes(a.name)) ?? null
const constant = v => (v?.t === 'literal' ? v.value : v?.t === 'field' ? v.name : v?.t === 'unary' && v.op === '-' ? -constant(v.value) : v?.t === 'array' ? v.items.map(constant) : v?.t === 'name' ? v.name : v?.t === 'double' ? v.value : v?.t === 'binary' && v.op === '+' ? `${constant(v.left)}${constant(v.right)}` : undefined)
const plain = v => (v === undefined ? undefined : Array.isArray(v) ? v[0] : v)
/** Spring's own exceptions carry the status they should answer with. */
const HTTP_ERRORS = { MethodArgumentNotValidException: 400, HttpMessageNotReadableException: 400, HttpMediaTypeNotSupportedException: 415, MethodArgumentTypeMismatchException: 400, MissingServletRequestParameterException: 400, HandlerMethodValidationException: 400 }
/** @Order(5), and @Order(Ordered.HIGHEST_PRECEDENCE + 10). */
const ENDS = { HIGHEST_PRECEDENCE: -2147483648, LOWEST_PRECEDENCE: 2147483647 }
const placeIn = v => (v?.t === 'binary' && '+-'.includes(v.op) ? placeIn(v.left) + (v.op === '+' ? 1 : -1) * placeIn(v.right) : ENDS[constant(v)] ?? Number(constant(v) ?? Infinity))
/** Types of the library that learners extend or implement. They come along, written in Java, when somebody uses them. */
const PRELUDES = { ...RULES_PRELUDE, ...FILTERS_PRELUDE, ...HEALTH_PRELUDE, ...EVENT_PRELUDE, ...STAGE_PRELUDE, ...REST_PRELUDE, ...INTERFACE_PRELUDE }
function addLibrary(program, text) {
  for (const [name, code] of Object.entries(PRELUDES)) {
    if (!new RegExp(`\\b${name}\\b`).test(text) || program.types.some(t => t.name === name)) continue
    program.types.push(...parseAll([{ code, line: 1 }]).types.map(t => Object.assign(t, { library: true })))
  }
}

// Every check of a build starts the same program anew. Reading it takes far longer than running it, so the last few are kept.
const read = new Map()
function programOf(java) {
  const key = JSON.stringify(java)
  let program = read.get(key)
  if (!program) {
    program = parseAll(java)
    addLibrary(program, java.map(f => f.code).join('\n'))
    check(program, KNOWN)
    if (read.size > 3) read.delete(read.keys().next().value)
    read.set(key, program)
  }
  return structuredClone(program) // An app writes into its classes while it runs.
}

/** A part of a path in braces: its name, and what has to fit, if it says so. */
const VARIABLE = /\{(\w+)(?::((?:[^{}]|\{[^{}]*\})+))?\}/g
/** The end of a path that takes everything from there on: {*path} or **. */
const REST = /\/(?:\{\*(\w+)\}|\*\*)$/

// ---- HTTP types: ResponseEntity, HttpStatus, ProblemDetail ----
function installHttp(rt) {
  const status = Object.fromEntries(Object.entries(STATUS).map(([name, code]) => [name, new Native('HttpStatus', { name, code, show: () => `${code} ${name}` })]))
  const codeOf = s => (typeof s === 'number' ? s : s?.code ?? rt.raise('IllegalArgumentException', 'A status is needed'))
  const entity = (code, body = null, headers = {}) => new Native('ResponseEntity', { code, body, headers })
  const builder = (code, headers = {}) => new Native('BodyBuilder', { code, headers })
  rt.extraConstants.HttpStatus = status
  rt.extraConstants.GenerationType = { IDENTITY: 1, AUTO: 2, SEQUENCE: 3 }
  rt.extraConstants.FetchType = { LAZY: 1, EAGER: 2 }
  rt.extraConstants.CascadeType = { ALL: 1, PERSIST: 2, MERGE: 3, REMOVE: 4, REFRESH: 5, DETACH: 6 }
  rt.extraConstants.LockModeType = Object.fromEntries(['NONE', 'READ', 'WRITE', 'OPTIMISTIC', 'OPTIMISTIC_FORCE_INCREMENT', 'PESSIMISTIC_READ', 'PESSIMISTIC_WRITE', 'PESSIMISTIC_FORCE_INCREMENT'].map((n, i) => [n, i + 1]))
  rt.extraConstants.EnumType = { STRING: 1, ORDINAL: 2 }
  rt.extraStatics.HttpStatus = { valueOf: c => Object.values(status).find(s => s.code === c || s.name === c) ?? rt.raise('IllegalArgumentException', `No matching constant for [${rt.str(c)}]`) }
  const hundreds = (...n) => s => n.includes(Math.floor(s.code / 100))
  rt.extraMethods.HttpStatus = { value: s => s.code, name: s => s.name, getReasonPhrase: s => REASON[s.code], is2xxSuccessful: hundreds(2), is3xxRedirection: hundreds(3), is4xxClientError: hundreds(4), is5xxServerError: hundreds(5), isError: hundreds(4, 5), isSameCodeAs: (s, o) => s.code === o.code }
  rt.extraStatics.ResponseEntity = {
    ok: (...a) => (a.length ? entity(200, a[0]) : builder(200)), status: s => builder(codeOf(s)), notFound: () => builder(404), noContent: () => builder(204), badRequest: () => builder(400), ofNullable: v => (v === null ? entity(404) : entity(200, v)),
    accepted: () => builder(202), internalServerError: () => builder(500), unprocessableContent: () => builder(422), created: uri => builder(201, { location: rt.str(uri) }),
    of: o => (o instanceof Native && o.type === 'ProblemDetail' ? new Native('BodyBuilder', { code: o.code, headers: {}, given: o }) : o.value === null ? entity(404) : entity(200, o.value)),
  }
  rt.extraConstruct.ResponseEntity = (...a) => {
    const headers = a.find((v, i) => i < a.length - 1 && v?.type === 'HttpHeaders')
    return entity(codeOf(a.at(-1)), a.length > 1 && a[0] !== headers ? a[0] : null, headers ? { ...headers.list } : {})
  }
  // A builder is one thing that changes, as in real Spring. So its answer may be thrown away.
  const own = b => rt.headersOf(b.headers)
  const change = f => (b, ...a) => { f(b, ...a); return b }
  rt.extraMethods.BodyBuilder = {
    body: (b, v) => entity(b.code, v, { ...b.headers }), build: b => entity(b.code, b.given ?? null, { ...b.headers }),
    header: change((b, k, ...v) => { for (const one of v) rt.extraMethods.HttpHeaders.add(own(b), k, one) }),
    headers: change((b, h) => { if (h?.type === 'HttpHeaders') Object.assign(b.headers, h.list); else rt.fn(h)(own(b)) }),
    contentType: change((b, m) => { b.headers['content-type'] = m.text }), location: change((b, uri) => { b.headers.location = rt.str(uri) }),
    eTag: change((b, tag) => { b.headers.etag = /^(W\/)?"/.test(tag) ? tag : `"${tag}"` }),
  }
  rt.extraMethods.ResponseEntity = { getBody: e => e.body, getStatusCode: e => Object.values(status).find(s => s.code === e.code), getHeaders: e => rt.headersOf(e.headers), hasBody: e => e.body !== null }
  installAddresses(rt)
  rt.extraStatics.SpringApplication = { run: () => null } // It runs already.
  const problem = (code, detail = null) => {
    const p = new Native('ProblemDetail', { code, detail, title: REASON[code] ?? null, more: {} })
    p.json = () => ({ ...(p.at ? { type: rt.str(p.at) } : {}), ...(p.detail === null ? {} : { detail: p.detail }), status: p.code, title: p.title, ...(p.where ? { instance: rt.str(p.where) } : {}), ...p.more })
    return p
  }
  rt.problem = problem
  rt.extraStatics.ProblemDetail = { forStatus: s => problem(codeOf(s)), forStatusAndDetail: (s, d) => problem(codeOf(s), d) }
  rt.extraMethods.ProblemDetail = { setType: (p, v) => { p.at = v }, getType: p => p.at, setInstance: (p, v) => { p.where = v }, getInstance: p => p.where ?? null, getTitle: p => p.title, setTitle: (p, v) => { p.title = v }, setDetail: (p, v) => { p.detail = v }, setProperty: (p, k, v) => { p.more[k] = toJson(rt, v) }, getDetail: p => p.detail, getStatus: p => p.code }
  rt.extraConstruct.ResponseStatusException = (s, reason = null) => rt.makeException('ResponseStatusException', `${codeOf(s)} ${Object.keys(STATUS).find(k => STATUS[k] === codeOf(s))}${reason ? ` "${reason}"` : ''}`, { status: codeOf(s), reason })
  rt.extraMethods.ResponseStatusException = { getReason: e => e.reason, getStatusCode: e => Object.values(status).find(s => s.code === e.status) }
  return { status, entity }
}

export { readSettings }
/**
 * Starts the learner's application. Throws a JavaError if Spring would refuse to start.
 * `code` is text, or a list of { name, code } files. A .properties file holds settings,
 * and `settings` overrules it, like the variables of the machine it runs on (see settings.js). `redis` is a
 * server from redis/server.js, if it's not one of its own. `world` is where it finds other services,
 * which know it as `name`, and `kept` is what was in its database before (see world/world.js).
 * With a `slice`, only the part of it starts that a test needs (see slices.js).
 */
export function startApp(code, { settings: given = {}, page, redis: server, world = createWorld(), name: called = 'app', kept, slice = null } = {}) {
  const files = typeof code === 'string' ? [{ name: 'App.java', code }] : code
  const java = []
  const texts = []
  const scripts = []
  let line = 1
  for (const f of files) {
    line = f.from ?? line
    if (f.name.endsWith('.properties')) texts.push({ name: f.name, code: f.code, line })
    else if (isMigration(f.name)) scripts.push({ ...f, from: line })
    else if (!/\.(html|css|js|sql|sh)$|Dockerfile$/.test(f.name)) java.push({ name: f.name, code: f.code, line })
    line += f.code.split('\n').length
  }
  const told = gather(texts, given)
  const settings = told.values
  /** A line of the whole program, as the line of a file. */
  const whereIs = at => { const f = java.findLast(j => j.line <= at); return `${files.length > 1 && f ? `${f.name}, ` : ''}line ${f ? at - f.line + 1 : at}` }
  const rt = createRuntime(programOf(java))
  const notes = new Map() // what a thread remembers for its lines in the log
  const wantsActuator = java.some(f => WANTS_ACTUATOR.test(f.code)) || texts.some(f => WANTS_ACTUATOR.test(f.code)) || Object.keys(given).some(k => k.startsWith('management.'))
  rt.libraryTypes = new Set([...DATA_TYPES, ...SECURITY_TYPES, ...REDIS_TYPES, ...REST_TYPES, ...KAFKA_TYPES, ...ASPECT_TYPES, ...FILTER_TYPES, ...RULE_TYPES, ...TRANSACTION_TYPES, ...JSON_TYPES, ...TEST_TYPES, ...METRIC_TYPES, ...HEALTH_TYPES, ...CACHE_TYPES, ...CRON_TYPES, ...EVENT_TYPES, ...LINE_TYPES, ...RETRY_TYPES, ...STAGE_TYPES, ...INTERFACE_TYPES, ...VERSION_TYPES, 'ObjectProvider', 'Environment'])
  rt.now = () => world.now
  rt.pass = ms => world.passTo(world.now + ms) // Whoever has something to do meanwhile gets a turn.
  rt.setApart = world.aside
  rt.othersGoOn = () => world.next() < Infinity
  rt.setTime = at => { world.now = at }
  rt.functional = new Set(['UserDetailsService', 'AuthenticationEntryPoint', 'AccessDeniedHandler', 'AuthenticationSuccessHandler', 'AuthenticationFailureHandler', 'LogoutSuccessHandler', 'CorsConfigurationSource', 'JwtDecoder', 'DefaultKafkaProducerFactoryCustomizer', 'RetryListener', 'ConsumerRecordRecoverer'])
  Object.assign(rt.also, { BCryptPasswordEncoder: ['PasswordEncoder'], DelegatingPasswordEncoder: ['PasswordEncoder'], InMemoryUserDetailsManager: ['UserDetailsService'], UserDetails: ['User'], GrantedAuthority: ['SimpleGrantedAuthority'], TypedTuple: ['DefaultTypedTuple'], HttpStatus: ['HttpStatusCode'], StringJacksonJsonMessageConverter: ['RecordMessageConverter'] })
  const security = installSecurity(rt)
  const mapper = installMapper(rt)
  rt.placeOf = whereIs
  rt.mocks = installMocks(rt, { fileOf: at => java.findLast(j => j.line <= at)?.name })
  const junit = installJunit(rt, { constant, valueOf: rt.valueIn })
  installThat(rt)
  const mvcFor = installMockMvc(rt, security)
  const http = installHttp(rt)
  installHealth(rt)
  const metrics = installMetrics(rt, { settings: told, constantly: Object.fromEntries(told.keys().filter(([k]) => k.startsWith('management.metrics.tags.')).map(([k, written]) => [written.slice('management.metrics.tags.'.length), told.find(k)])) })
  installNotes()
  installServlets(rt, security.me)
  rt.extraConstants.Ordered = ENDS
  installCron(rt)
  const redis = installRedis(rt, server)
  const limitOf = text => (text === undefined ? Infinity : rt.extraMethods.Duration.toMillis(fromText(filledIn(text), { name: 'Duration', args: [], dims: 0 })))
  const rest = installRest(rt, { world, name: called, boot: {
    get limit() { return limitOf(told.look('spring.http.clients.read-timeout')) },
    get knock() { return limitOf(told.look('spring.http.clients.connect-timeout')) },
    get follow() { return !/^dont-?_?follow$/i.test(filledIn(told.look('spring.http.clients.redirects') ?? '')) },
    customize: b => inOrder(matching({ name: 'RestClientCustomizer' })).map(get).forEach(c => (c instanceof JObj ? rt.invoke(c, 'customize', [b]) : rt.fn(c)(b))),
  } })
  const interfaces = installInterfaces(rt, { rest, constant, told, filled: text => filledIn(text), limitOf, configurers: () => inOrder(matching({ name: 'RestClientHttpServiceGroupConfigurer' })).map(get) })
  const kafka = installKafka(rt, { kafka: world.kafka, name: called, thrown: world.thrown, look: key => { const v = told.look(key); return v === undefined ? undefined : String(filledIn(String(v))) }, wait: ms => rt.sleep(ms), sources: type => inOrder(matching({ name: type })), get: s => get(s) })
  const bornAt = world.now
  const db = createDatabase(rt, settings)
  rt.inTransaction = () => db.inside
  const transactions = rt.transactions = installTransactions(rt, db)
  const all = [...rt.classes.values()].filter(c => !c.native && !c.library)
  const imported = new Set([...(slice?.imports ?? []), ...all.filter(c => mark(c, ...BEANS) && mark(c, 'Import')).flatMap(c => [mark(c, 'Import').args.value].flatMap(v => v?.items ?? v)).map(v => v?.name)])
  const isBeanClass = c => c.kind === 'class' && (Boolean(mark(c, ...BEANS)) || imported.has(c.name))
  /** A test for the web only needs controllers and what stands around them, and one for the database only repositories. */
  function isLive(c) {
    const repository = db.isRepository(c)
    if (!slice || slice.kind === 'whole' || imported.has(c.name) || mark(c, 'SpringBootApplication') || !(repository || mark(c, ...BEANS))) return true
    if (slice.kind === 'data') return repository
    if (mark(c, 'RestController', 'Controller')) return !slice.controllers.length || slice.controllers.includes(c.name)
    return Boolean(mark(c, 'RestControllerAdvice', 'ControllerAdvice')) || rt.isA(c, 'Filter') || rt.isA(c, 'OncePerRequestFilter')
  }
  /** @Profile on a class or a @Bean method: is it part of this app, the way it was started? */
  const inProfile = x => { const a = mark(x, 'Profile'); return !a || suitsProfile(constant(a.args.value), told.active, a.line ?? x.line) }
  const own = all.filter(c => isLive(c) && inProfile(c))
  rt.extraMethods.Environment = {
    getProperty: (_, name, second, third) => { const v = told.look(name); const type = second?.name && typeof second !== 'string' ? second : null; const other = type ? third : second; return v === undefined ? other ?? null : type ? fromText(filledIn(v), { name: type.name, args: [], dims: 0 }) : filledIn(v) },
    getRequiredProperty: (_, name) => (told.look(name) === undefined ? rt.raise('IllegalStateException', `Required key '${name}' not found`) : filledIn(told.look(name))),
    getActiveProfiles: () => new JArray([...told.active]), getDefaultProfiles: () => new JArray(['default']), matchesProfiles: (_, ...texts) => suitsProfile(texts.flatMap(t => t.items ?? [t]), told.active),
  }
  const rules = installRules(rt, { constant, make: cls => build(cls) })

  // A call from one bean to another passes through Spring, which is where @Transactional happens.
  // It's also where @Cacheable looks for an answer it already has, @Async hands the work over, and @Retryable tries again.
  const evaluate = createExpressions(rt, { bean: named => { const source = sources.find(s => beanName(s) === named); return source ? get(source) : null } })
  const caches = installCaches(rt, { own, constant, settings: told, setting: filledIn, evaluate, sources: type => { const s = matching({ name: type })[0]; return s ? get(s) : null } })
  const retries = installRetries(rt, { own, constant, setting: filledIn })
  const stage = createStage(rt, { world, name: called, db, settings: told, constant, setting: filledIn, fresh: work => security.fresh(work), after: error => heard?.(error) })
  rt.drive = stage.drive
  let heard = null // whoever wants to know when something has happened in the background
  const asyncOn = own.some(c => mark(c, 'EnableAsync'))
  if (!asyncOn && own.some(c => [c, ...c.methods].some(x => mark(x, 'Async')))) rt.log('hint', '@Async does nothing until a @Configuration class has @EnableAsync. Right now, whoever calls the method waits for it.')
  let wrap = null // what the aspects put around a call
  if (told.active.length) rt.log('log', `The following ${told.active.length} profile${told.active.length > 1 ? 's are' : ' is'} active: ${told.active.map(p => `"${p}"`).join(', ')}`)
  // Around everything stands @Async, and then @Retryable: each try goes through all the rest once more.
  rt.intercept = (obj, method, run, args) => {
    if (!obj.isBean || method.mods.has('private')) return run()
    const later = asyncOf(obj, method)
    if (later) return stage.away(later, obj, method, () => afterAsync(obj, method, args, rt.line), args)
    if (retries.touches(obj, method)) return stage.drive(retries.around(obj, method, function* once() { return plainly(obj, method, run, args) }))
    return plainly(obj, method, run, args)
  }
  const asyncOf = (obj, method) => (asyncOn ? mark(method, 'Async') ?? mark(obj.cls, 'Async') : null)
  function* afterAsync(obj, method, args, line) {
    const once = () => inSteps(obj, method, args, line)
    return retries.touches(obj, method) ? yield* retries.around(obj, method, once) : yield* once()
  }
  /** A call to another bean by work that can wait in the middle. The same as above, but in steps. */
  rt.stepInto = function* stepInto(obj, method, args, line) {
    if (!obj.isBean || method.mods.has('private')) return yield* rt.steps.method(obj, method, args, line)
    const later = asyncOf(obj, method)
    if (later) return stage.away(later, obj, method, () => afterAsync(obj, method, args, line), args)
    return yield* afterAsync(obj, method, args, line)
  }
  /** What aspects, rules and caches stand around runs in one go. */
  function* inSteps(obj, method, args, line) {
    if (wrap?.touches(obj, method) || caches.touches(method) || (rulesOn && ['PreAuthorize', 'PostAuthorize'].some(n => mark(method, n) ?? mark(obj.cls, n)))) return plainly(obj, method, () => rt.invokeMethod(obj, method, args, line), args)
    const tx = mark(method, 'Transactional') ?? mark(obj.cls, 'Transactional')
    const work = () => rt.steps.method(obj, method, args, line)
    return yield* (tx ? transactions.inSteps(work, transactions.planOf(tx, method.line)) : work())
  }
  function plainly(obj, method, run, args) {
    return allowed(obj, method, args, () => (wrap ? wrap(obj, method, args, obj.isBean, values => inSpring(obj, method, values === args ? run : () => rt.invokeMethod(obj, method, values), values)) : inSpring(obj, method, run, args)))
  }
  // Who may call it at all is asked first, before anything else happens.
  const rulesOn = own.some(c => mark(c, 'EnableMethodSecurity'))
  const ruleOn = (x, name) => { const a = mark(x, name); return a && { text: String(constant(a.args.value)), line: a.line ?? x.line } }
  if (!rulesOn && own.some(c => [c, ...c.methods].some(x => mark(x, 'PreAuthorize', 'PostAuthorize')))) rt.log('hint', '@PreAuthorize does nothing until a @Configuration class has @EnableMethodSecurity. Right now everybody may call the method.')
  for (const c of own) for (const x of [c, ...c.methods]) for (const name of ['PreAuthorize', 'PostAuthorize']) { const rule = ruleOn(x, name); if (rule && rulesOn) security.treeOf(rule.text, rule.line) }
  function allowed(obj, method, args, run) {
    if (!rulesOn) return run()
    const [before, after] = ['PreAuthorize', 'PostAuthorize'].map(name => ruleOn(method, name) ?? ruleOn(obj.cls, name))
    if (!before && !after) return run()
    const given = name => {
      const at = method.params.findIndex(p => p.name === name)
      if (at < 0) rt.log('hint', `The rule on ${method.name} asks for #${name}, but ${method.name} has no parameter of that name. So #${name} is always null.`)
      return args[at] ?? null
    }
    const bean = name => { const source = sources.find(s => beanName(s) === name); return source ? get(source) : null }
    if (before && !security.ask(before.text, { given, bean, line: before.line })) security.denied()
    const result = run()
    if (after && !security.ask(after.text, { given, bean, line: after.line, result: result ?? null })) security.denied()
    return result
  }
  function inSpring(obj, method, run, args) {
    const tx = mark(method, 'Transactional') ?? mark(obj.cls, 'Transactional')
    const work = () => (tx ? transactions.run(run, transactions.planOf(tx, method.line)) : run())
    return caches.touches(method) ? caches.around(obj, method, args, work) : work()
  }
  rt.beanHint = cls => (mark(cls, ...BEANS) || db.isRepository(cls) ? `Ask Spring for a ${cls.name} in your constructor, and call the method on that.` : null)

  // ---- Beans ----
  const beans = new Map() // class name or @Bean method to its one object
  const making = []
  const sources = [
    ...own.filter(isBeanClass).map(c => ({ id: c.name, cls: c, make: () => build(c) })),
    ...own.filter(c => db.isRepository(c)).map(c => ({ id: c.name, cls: c, make: () => db.createRepository(c) })),
    ...own.filter(isBeanClass).flatMap(c => c.methods.filter(m => mark(m, 'Bean') && inProfile(m)).map(m => ({ id: `${c.name}.${m.name}`, method: m.name, marks: m, type: m.returns.name, cls: rt.classes.get(m.returns.name), make: () => rt.invokeMethod(get(sources.find(s => s.id === c.name)), m, m.params.map(p => inject(p, m.name, m.line))) }))),
    ...(slice && slice.kind !== 'whole' ? [] : interfaces.importedBy(own.filter(isBeanClass))),
  ]
  // Classes with @ConfigurationProperties are beans as well, once somebody asks for them.
  // A ${…} that leads nowhere stays as it is there: the app starts, with a setting that says "${DATABASE_URL}".
  const bindSettings = createBinder(rt, { settings: told, constant, rules, convert: (text, type) => fromText(text, type), fill: text => filledIn(text, null, (all, name) => { rt.log('hint', `Nobody has set ${name}, so the setting really says ${all}. With @ConfigurationProperties, that doesn’t stop the start.`); return all }) })
  const typed = all.filter(c => mark(c, 'ConfigurationProperties') && c.kind !== 'interface' && inProfile(c))
  if (typed.length) {
    const partly = slice && slice.kind !== 'whole' // a slice doesn't look for them by itself
    const scans = !partly && own.some(c => isBeanClass(c) && mark(c, 'ConfigurationPropertiesScan'))
    const enabled = new Set((slice?.typed ?? []).concat(own.filter(isBeanClass).flatMap(c => { const v = mark(c, 'EnableConfigurationProperties')?.args.value; return v ? (v.items ?? [v]).map(i => i.name) : [] })))
    for (const c of typed) {
      const asBean = sources.find(s => s.id === c.name && s.cls === c)
      if (asBean) asBean.make = () => bindSettings(c)
      else if (scans || enabled.has(c.name)) sources.push({ id: c.name, cls: c, typed: true, make: () => bindSettings(c) })
      if (!mark(c, 'Validated') && (c.components ?? c.fields).some(rules.hasRule)) rt.log('hint', `The rules in ${c.name} do nothing yet. Spring only checks them if @Validated stands above it.`)
    }
  }
  function get(source) {
    if (beans.has(source.id)) return beans.get(source.id)
    if (stopped) rt.raise('IllegalStateException', 'The app has been stopped')
    if (making.includes(source.id)) throw new JavaError(`${making.at(-1)} and ${source.id} need each other, so Spring can’t create either`, source.cls?.line, 'Move the shared part into a third class.')
    making.push(source.id)
    const bean = source.make()
    if (bean instanceof JObj && !source.isMock) bean.isBean = beanName(source)
    making.pop()
    begin(bean)
    if (!isEach(source)) beans.set(source.id, bean)
    return bean
  }
  const begin = bean => { if (bean instanceof JObj && !bean.isProxy) for (const m of lifeOf(bean.cls, 'PostConstruct')) rt.invokeMethod(bean, m, [], m.line) }
  /** The methods that run when a bean is ready, or when it has to go. */
  const lifeOf = (cls, name) => [...rt.chain(cls)].reverse().flatMap(c => c.methods.filter(m => mark(m, name))).map(m => {
    if (m.params.length) throw new JavaError(`${m.name} takes values, but Spring has none to give when it calls a @${name} method`, m.line, 'Take the parameters away. What the class needs belongs in its constructor.')
    return m
  })
  /** One for everybody, or a new one for each who asks? */
  function isEach(source) {
    const said = constant(mark(source.marks ?? source.cls, 'Scope')?.args.value) ?? 'singleton'
    if (!['singleton', 'prototype'].includes(said)) throw new JavaError(`No Scope registered for scope name '${said}'`, source.cls?.line, 'This small Spring knows "singleton", one for everybody, and "prototype", a new one for each who asks.')
    return said === 'prototype'
  }
  const lines = installLines(rt, { world, name: called, json: v => rt.extraMethods.JsonMapper.writeValueAsString(mapper, v), setting: key => told.find(key) })
  let stopped = false
  /** The server is shut down in peace. What was made last goes first, as it may need the others. */
  function stop() {
    if (stopped) return
    inPeace(() => events.tell('ContextClosedEvent'))
    lines.close()
    stage.leave()
    for (const bean of [...beans.values()].reverse()) if (stage.isPool(bean)) stage.close(bean); else if (bean instanceof JObj && !bean.isProxy) for (const m of lifeOf(bean.cls, 'PreDestroy')) {
      try { rt.invokeMethod(bean, m, [], m.line) } catch (e) { if (!(e instanceof Thrown)) throw e; rt.log('warn', `${m.name} failed while the app stopped: ${rt.str(e.obj)}`) }
    }
    stopped = true
    stage.end()
  }
  const inPeace = work => db.inRequest(work, { view: false })
  const matching = type => sources.filter(s => s.type === type.name || rt.also[s.type]?.includes(type.name) || (s.cls && rt.isA(s.cls, type.name) && type.name !== 'Object'))
  /** Several beans of one type come in the order of their @Order. Those without one come last. */
  const placeOf = s => { const a = mark(s.marks ?? s.cls, 'Order'); return a ? placeIn(a.args.value) : Infinity }
  const inOrder = list => list.map(s => [placeOf(s), s]).sort(([a], [b]) => (a === b ? 0 : a - b)).map(([, s]) => s)
  /** @Value("${fare.per-zone:4}"): a setting, and what to use without it. */
  function setting(a, type, line) {
    const text = constant(a.args.value) ?? ''
    const value = filledIn(text, line)
    try { return fromText(value, type) } catch { throw new JavaError(`Failed to convert '${value}' to ${showType(type)} for ${text}`, line) }
  }
  /** A setting can point to another one, such as ${STAFF_PASSWORD:secret}, which the machine it runs on may set. */
  function filledIn(text, line, otherwise) {
    const fill = t => t.replace(/\$\{([^:}]+)(?::([^}]*))?\}/g, (all, name, fallback) => (told.look(name) !== undefined ? fill(told.look(name)) : fallback ?? otherwise?.(all, name) ?? (() => { throw new JavaError(`Could not resolve placeholder '${name}' in value "${t}"`, line, 'Add it to application.properties, or give it a default after a colon.') })()))
    return fill(text)
  }
  const beanName = s => s.method ?? constant(mark(s.cls, ...BEANS)?.args.value) ?? low(s.id)
  // @MockitoBean puts a stand-in where a bean was, or where one is missing. @MockitoSpyBean looks over the shoulder of the real one.
  for (const { type, name, spy, line } of slice?.mocks ?? []) {
    const cls = rt.classes.get(type)
    const fits = sources.filter(s => s.cls && rt.isA(s.cls, type))
    const found = fits.length > 1 ? fits.find(s => beanName(s) === name) : fits[0]
    if (spy && !found) throw new JavaError(`Unable to select a bean to wrap: there are ${fits.length || 'no'} beans of type ${type}`, line, 'A spy needs a real bean behind it. For a stand-in that answers what you tell it, write @MockitoBean.')
    const real = found?.make
    const made = { cls, type, isMock: !spy, make: spy ? () => { const from = real(); begin(from); return rt.mocks.make(from.cls, { name: beanName(found), from }) } : () => rt.mocks.make(cls, { name: found ? beanName(found) : `${type}#0` }) }
    if (found) Object.assign(found, made, spy && { cls: found.cls }); else sources.push({ id: type, method: `${type}#0`, ...made })
  }
  for (const [i, s] of sources.entries()) {
    const first = sources.slice(0, i).find(f => beanName(f) === beanName(s) && !(f.method && s.method && f.id === s.id))
    if (first) throw new JavaError(`Invalid bean definition with name '${beanName(s)}': Cannot register it, since there is already one bound. The two are ${first.id} and ${s.id}`, (s.marks ?? s.cls)?.line, 'A bean from a method has the name of the method, and a class has its own name with a small letter in front. Give the method another name.')
  }
  const cls0 = type => rt.classes.get(type.name)
  const POOLS = ['TaskExecutor', 'AsyncTaskExecutor', 'ThreadPoolTaskExecutor', 'Executor']
  function inject({ type, name, annotations }, owner, line) {
    const value = mark({ annotations }, 'Value')
    if (value) return setting(value, type, line)
    if (type.name === 'HttpSecurity') return security.http()
    if (type.name === 'AuthenticationConfiguration') return security.managers
    if (type.name === 'MeterRegistry' && !matching(type).length) return metrics.registry
    if (type.name === 'RestClientBuilder' && !matching(type).length) return rest.bootBuilder()
    if (type.name === 'Environment' && !cls0(type)) return new Native('Environment')
    if (JSON_TYPES.includes(type.name) && !matching(type).length) return mapper
    if (type.name === 'StringRedisTemplate') return redis.template
    if (type.name === 'KafkaTemplate') return kafka.template
    if (type.name === 'TransactionTemplate') return transactions.template
    if (['ApplicationEventPublisher', 'ApplicationContext'].includes(type.name) && !cls0(type)) return events.publisher
    if (type.name === 'CacheManager' && !matching(type).length) return caches.bootManager()
    if (POOLS.includes(type.name) && !matching(type).length) return stage.bootPool()
    if (type.name === 'ObjectProvider') return new Native('ObjectProvider', { of: type.args[0], line })
    if (type.name === 'List' || type.name === 'Collection') return new JList(inOrder(matching(type.args[0])).map(get))
    if (type.name === 'Set') return rt.library.construct.LinkedHashSet(new JList(matching(type.args[0]).map(get)))
    if (type.name === 'Map' && type.args[0]?.name === 'String') return rt.library.makeMap(matching(type.args[1]).map(s => [beanName(s), get(s)]))
    const found = matching(type)
    const wanted = constant(mark({ annotations }, 'Qualifier')?.args.value)
    let chosen = wanted !== undefined ? found.filter(s => beanName(s) === wanted) : found.length > 1 ? found.filter(s => mark(s.cls, 'Primary') || mark(s.marks, 'Primary')) : found
    if (!chosen.length) chosen = found.filter(s => beanName(s) === name)
    if (chosen.length === 1) return get(chosen[0])
    if (found.length > 1) throw new JavaError(`${owner} needs one ${type.name}, but Spring found ${found.length}: ${found.map(s => s.id).join(', ')}`, line, 'Mark one of them @Primary.')
    const cls = rt.classes.get(type.name)
    const elsewhere = cls && all.find(c => rt.isA(c, type.name) && c.kind === 'class' && !inProfile(c))
    if (elsewhere) throw new JavaError(`${owner} needs a ${showType(type)}, but Spring has no bean of that type`, line, `${elsewhere.name} is only there with @Profile(${JSON.stringify(constant(mark(elsewhere, 'Profile').args.value))}), and ${told.active.length ? `this app runs with ${told.active.join(', ')}` : 'no profile is active'}.`)
    if (cls && mark(cls, 'ConfigurationProperties')) throw new JavaError(`${owner} needs a ${showType(type)}, but Spring has no bean of that type`, line, slice && slice.kind !== 'whole' ? `A slice doesn’t look for them by itself. Put @EnableConfigurationProperties(${cls.name}.class) above the test.` : `Put @ConfigurationPropertiesScan above the class with @SpringBootApplication, or @EnableConfigurationProperties(${cls.name}.class) above a @Configuration class.`)
    const away = slice && cls && all.some(c => !own.includes(c) && rt.isA(c, type.name))
    throw new JavaError(`${owner} needs a ${showType(type)}, but Spring has no bean of that type`, line, away ? `@${slice.kind === 'web' ? 'WebMvcTest only starts controllers and what stands around them' : 'DataJpaTest only starts the repositories'}. Put a stand-in into the test: @MockitoBean private ${type.name} ${low(type.name)};` : !cls || cls.native ? 'Only classes that Spring manages can be asked for here.' : cls.kind === 'interface' ? `No class that implements ${type.name} is marked @Service or @Component.` : `Add @Service above class ${type.name}, so Spring creates one.`)
  }
  rt.extraMethods.ObjectProvider = {
    getObject: p => {
      const { length } = matching(p.of)
      if (!length) rt.raise('NoSuchBeanDefinitionException', `No qualifying bean of type '${showType(p.of)}' available`, `Ask with getIfAvailable() if there may be none.`)
      try { return inject({ type: p.of, name: '', annotations: [] }, 'This provider', p.line) } catch (e) { if (e instanceof JavaError && length > 1) rt.raise('NoUniqueBeanDefinitionException', e.message, e.hint); throw e }
    },
    getIfAvailable: p => (matching(p.of).length ? inject({ type: p.of, name: '', annotations: [] }, 'This provider', p.line) : null),
    stream: p => rt.library.methods.Collection.stream(new JList(inOrder(matching(p.of)).map(get))),
  }
  function build(cls) {
    const marked = cls.constructors.filter(c => mark(c, 'Autowired'))
    const constructor = marked[0] ?? (cls.constructors.length === 1 ? cls.constructors[0] : cls.constructors.find(c => !c.params.length))
    if (cls.constructors.length && !constructor) throw new JavaError(`${cls.name} has ${cls.constructors.length} constructors, and Spring can’t tell which to use`, cls.line, 'Mark one with @Autowired.')
    const obj = rt.construct(cls, (constructor?.params ?? []).map(p => inject(p, cls.name, constructor.line)), cls.line)
    for (const f of cls.fields) if (mark(f, 'Autowired', 'Value')) obj.f[f.name] = inject(f, cls.name, f.line)
    return obj
  }

  // ---- Routes ----
  const versions = installVersions(rt, { told, status: STATUS, handlers: () => matching({ name: 'ApiVersionDeprecationHandler' }).map(get) })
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
        const open = REST.exec(full)
        const front = open ? full.slice(0, open.index) : full
        // {code} takes anything up to the next slash. {code:[a-z]+} only takes what fits.
        const grouped = fits => /(?<!\\)\((?!\?)/.test(fits ?? '')
        const pattern = new RegExp(`^${front.split(VARIABLE).map((part, i) => (i % 3 === 0 ? part.replace(/[.*+?^$()|[\]\\]/g, '\\$&') : i % 3 === 1 ? (names.push(part), '') : `(${part && !grouped(part) ? part : '[^/]+'})`)).join('')}${open ? '((?:/.*)?)' : ''}$`)
        if (open) names.push(open[1] ?? '')
        const bad = [...full.matchAll(VARIABLE)].find(([, , fits]) => grouped(fits))
        const length = full.replace(VARIABLE, '#').length
        const shape = `${verb} ${full.replace(VARIABLE, (_, name, fits) => `{${fits ?? ''}}`)}`
        const version = versions.mapped(constant(a.args.version) ?? constant(mark(cls, 'RequestMapping')?.args.version), m.line)
        const twin = routes.find(r => r.shape === shape && r.version?.text === version?.text && r.version?.open === version?.open)
        if (twin) throw new JavaError(`Two methods both answer ${verb} ${full}: ${twin.method.name} and ${m.name}`, m.line, 'Change the path or the verb of one of them.')
        routes.push({ verb, full, pattern, names, shape, length, version, open: Boolean(open), bad: bad?.[2], cls, method: m, body: web || mark(m, 'ResponseBody'), ruled: m.params.some(rules.hasRule) })
      }
      for (const p of m.params) {
        if (mark(p, 'PathVariable') && !pathsOf(a).concat(pathsOf(mark(cls, 'RequestMapping'))).some(x => [...x.matchAll(VARIABLE), ...x.matchAll(/\{\*(\w+)\}/g)].some(([, name]) => name === (plain(constant(mark(p, 'PathVariable').args.value ?? mark(p, 'PathVariable').args.name)) ?? p.name)))) {
          throw new JavaError(`${m.name} wants the path variable ${p.name}, but its path has no {${p.name}}`, m.line, 'The name in the braces and the parameter name must match.')
        }
      }
    }
  }
  routes.sort((a, b) => a.open - b.open || a.names.length - b.names.length || b.length - a.length)

  // Repositories are checked first, as a misspelt query method stops a real app too.
  db.checkEntities(own)
  if (slice?.kind !== 'web') db.prepare(own, scripts, kept)
  wrap = installAspects(rt, { own, constant, isBean: c => sources.some(s => s.id === c.name), get: c => get(sources.find(s => s.id === c.name)), placeOf: c => placeOf({ cls: c }) })
  const named = name => sources.find(s => s.id === name)
  const events = installEvents(rt, { own, constant, get: c => get(named(c.name)), isBean: c => Boolean(named(c.name)), placeOf: x => placeOf({ marks: x }), evaluate, db })
  stage.prepare({ pools: () => sources.filter(s => stage.isPoolType(s.type ?? s.id)).map(s => ({ name: beanName(s), bean: () => get(s) })), configurer: () => { const s = matching({ name: 'AsyncConfigurer' })[0]; return s ? get(s) : null } })
  sources.filter(s => s.cls && db.isRepository(s.cls)).forEach(get)
  sources.filter(s => !isEach(s)).forEach(get)
  if (!slice || slice.kind === 'whole') stage.findTasks(own.filter(c => named(c.name)), (cls, method) => rt.stepInto(get(named(cls.name)), method, [], method.line), own.some(c => mark(c, 'EnableScheduling')))
  // A web test without the class that holds the rules gets Spring's own: everybody has to say who they are.
  const isBare = slice && !matching({ name: 'SecurityFilterChain' }).length && all.some(c => c.methods.some(m => m.returns.name === 'SecurityFilterChain'))
  const guard = security.guard(type => (isBare && type === 'SecurityFilterChain' ? [security.standard()] : inOrder(matching({ name: type })).map(get)), preflight)
  kafka.begin()
  events.begin()
  inPeace(() => ['ContextRefreshedEvent', 'ApplicationStartedEvent'].forEach(events.tell))
  const runners = sources.filter(s => s.cls && rt.isA(s.cls, 'CommandLineRunner')).map(get)
  db.inRequest(() => {
    runners.forEach(r => rt.invoke(r, 'run', []))
    sources.filter(s => s.type === 'CommandLineRunner').map(get).forEach(r => rt.fn(r)(new JArray([])))
  }, { view: false })
  // ---- Events ----
  const filled = v => { const text = constant(v); return [].concat(text ?? []).map(t => setting({ args: { value: { t: 'literal', value: t } } }, { name: 'String', args: [], dims: 0 })) }
  const ears = own.filter(c => mark(c, ...BEANS)).flatMap(cls => cls.methods.filter(m => mark(m, 'KafkaListener')).flatMap(method => {
    const { args, line } = mark(method, 'KafkaListener')
    const odd = Object.keys(args).find(k => !['topics', 'value', 'id', 'idIsGroup', 'groupId', 'batch', 'concurrency', 'properties', 'containerFactory', 'topicPattern', 'topicPartitions', 'errorHandler', 'autoStartup', 'clientIdPrefix'].includes(k))
    if (odd) throw new JavaError(`@KafkaListener has no setting called ${odd}`, line, odd === 'topic' ? 'It’s topics, even for one.' : odd === 'group' ? 'It’s groupId.' : null)
    const unknown = ['containerFactory', 'topicPattern', 'topicPartitions', 'errorHandler'].find(k => args[k])
    if (unknown) throw new JavaError(`${unknown} of @KafkaListener isn’t known here`, line, unknown === 'containerFactory' ? 'What a factory would say can stand in application.properties, or in the annotation itself: batch = "true", concurrency = "3".' : null)
    const id = filled(args.id)[0]
    const group = filled(args.groupId)[0] ?? (constant(args.idIsGroup) === false ? undefined : id) ?? told.look('spring.kafka.consumer.group-id')
    if (!group) throw new JavaError(`${cls.name}.${method.name} listens without a group`, method.line, 'Say who is listening: @KafkaListener(topics = "…", groupId = "…").')
    const bean = get(sources.find(s => s.id === cls.name))
    const more = Object.fromEntries(filled(args.properties).map(p => [p.slice(0, p.search(/[=:]/)).trim(), p.slice(p.search(/[=:]/) + 1).trim()]))
    const usual = { cls, id, more, valueOf: constant, batch: args.batch ? filled(args.batch)[0] === 'true' : kafka.isBatch, concurrency: Number(filled(args.concurrency)[0] ?? kafka.concurrency) }
    const hear = what => kafka.listen({ ...usual, method, ...what, invoke: given => db.inRequest(() => rt.invoke(bean, (what.method ?? method).name, given, (what.method ?? method).line), { view: false }) })
    const topics = filled(args.topics ?? args.value)
    if (!topics.length) throw new JavaError(`${cls.name}.${method.name} doesn’t say what it listens to`, line, 'Name the topic: @KafkaListener(topics = "…").')
    const again = mark(method, 'RetryableTopic')
    if (!again) return hear({ topics, group })
    const all = []
    kafka.retryable(again, { cls, method, topics, group, valueOf: constant, filled, join: what => all.push(hear(what)) })
    return all
  }))

  // ---- The rooms behind the shop: health and numbers (see actuator.js) ----
  const suffix = /(HealthIndicator|HealthContributor)$/i
  const indicators = sources.filter(s => (s.cls && rt.isA(s.cls, 'HealthIndicator')) || s.type === 'HealthIndicator').map(s => {
    const bean = get(s)
    return [beanName(s).replace(suffix, ''), () => (bean instanceof JObj ? rt.invoke(bean, 'health', []) : rt.fn(bean)())]
  })
  if (own.some(c => db.isRepository(c)) && !indicators.some(([n]) => n === 'db')) indicators.push(['db', () => rt.extraMethods.HealthBuilder.build(rt.extraMethods.HealthBuilder.withDetail(rt.extraMethods.HealthBuilder.withDetail(rt.extraStatics.Health.up(), 'database', 'H2'), 'validationQuery', 'isValid()'))])
  let actuator = null
  if (wantsActuator && (!slice || slice.kind === 'whole')) {
    try { actuator = createActuator(rt, { settings: told, metrics, indicators: () => indicators, lost: (path, status) => ({ status, body: errorBody(status, path), headers: {}, errorPage: true }) }) } catch (e) { if (!e.hint) throw e; throw new JavaError(e.message, texts.map(t => t.line + t.code.split('\n').findIndex(l => /health\.group\./.test(l) && l.includes(/'(.*?)'/.exec(e.message)[1]))).find((at, i) => at >= texts[i].line), e.hint) }
    metrics.registry.meter('gauge', 'process.uptime', [], { unit: 'seconds', about: 'The uptime of the Java virtual machine', ask: () => new Dbl((world.now - bornAt) / 1000) })
  }

  // ---- Requests ----
  function fromText(text, type) {
    if (type.name === 'Optional') return new JOptional(text === null ? null : fromText(text, type.args[0]))
    if (type.name === 'List') return new JList(text.split(',').map(t => fromText(t, type.args[0])))
    if (type.name === 'String' || type.name === 'Object') return text
    if (type.name === 'Duration') { const s = secondsOf(text.trim()); return s === null ? rt.extraStatics.Duration.parse(text) : rt.extraStatics.Duration.ofMillis(s * 1000) }
    return fromJson(rt, text, type)
  }
  const SIMPLE = new Set(['String', 'int', 'long', 'Integer', 'Long', 'boolean', 'Boolean', 'double', 'Double', 'Optional', 'LocalDate', 'LocalTime', 'LocalDateTime', 'Instant'])
  const WHO = new Set(['Principal', 'Authentication', 'UsernamePasswordAuthenticationToken', 'JwtAuthenticationToken'])
  function argument(p, route, req, params) {
    const principal = mark(p, 'AuthenticationPrincipal')
    if (principal?.args.expression) throw new JavaError('@AuthenticationPrincipal(expression = …) isn’t known here', principal.line ?? p.line, 'Take the whole principal, and ask it for what you need.')
    if (principal) { const v = security.me()?.principal ?? null; return v === null || rt.fits(v, p.type) ? v : null }
    if (WHO.has(p.type.name)) { const me = security.me(); return me === null || rt.fits(me, p.type) ? me : rt.raise('IllegalStateException', `argument type mismatch: ${me.type} isn’t a ${p.type.name}`) }
    if (p.type.name === 'HttpMethod') return rt.extraStatics.HttpMethod.valueOf(req.verb)
    if (p.type.name === 'HttpServletRequest') return requestOf(req)
    if (p.type.name === 'HttpServletResponse') return responseOf(req)
    // Without @RequestHeader, Spring makes a new and empty one, and says nothing.
    if (p.type.name === 'HttpHeaders') return rest.headersOf(mark(p, 'RequestHeader') ? { ...req.headers } : {})
    const named = a => plain(constant(a.args.value ?? a.args.name)) ?? p.name
    const convert = (text, name) => {
      try { return fromText(text, p.type) } catch { return rt.raise('MethodArgumentTypeMismatchException', `Failed to convert value '${text}' of ${name} to ${showType(p.type)}`) }
    }
    const variable = mark(p, 'PathVariable')
    if (variable) return convert(params[named(variable)], named(variable))
    const outside = mark(p, 'RequestParam', 'RequestHeader')
    const simple = SIMPLE.has(p.type.name) || rt.classes.get(p.type.name)?.kind === 'enum'
    if (outside || (simple && !mark(p, 'RequestBody'))) {
      const name = outside ? named(outside) : p.name
      const text = outside?.name === 'RequestHeader' ? req.headers[name.toLowerCase()] ?? null : req.query.get(name)
      if (text === '' && p.type.name === 'List') return new JList([])
      if (text !== null && text !== '') return convert(text, name)
      const fallback = outside && constant(outside.args.defaultValue)
      if (fallback !== undefined && fallback !== null) return convert(fallback, name)
      if (text === '' && (p.type.name === 'String' || p.type.args?.[0]?.name === 'String')) return convert(text, name) // empty, but there
      if (p.type.name === 'Optional') return new JOptional(null)
      if (!outside || constant(outside.args.required) === false) {
        if (route.names.includes(p.name)) rt.raise('IllegalStateException', `${p.name} is empty`, `It’s part of the path, so mark it @PathVariable ${p.type.name} ${p.name}.`)
        if (['int', 'long', 'double', 'boolean'].includes(p.type.name)) rt.raise('IllegalStateException', `Optional ${p.type.name} parameter '${name}' is present but cannot be translated into a null value`, 'Use the class version, like Integer, or give it a defaultValue.')
        return text
      }
      return rt.raise('MissingServletRequestParameterException', `Required request parameter '${name}' is not present`)
    }
    if (mark(p, 'RequestBody')) {
      if (req.test && req.body && p.type.name !== 'String' && !/json/.test(req.headers['content-type'] ?? '')) rt.raise('HttpMediaTypeNotSupportedException', `Content-Type '${req.headers['content-type'] ?? ''}' is not supported`, 'Say what you send: .contentType(MediaType.APPLICATION_JSON).')
      if (!req.body && constant(mark(p, 'RequestBody').args.required) === false) return null
      if (p.type.name === 'byte' && p.type.dims === 1 && req.body) return rt.bytesOf(req.body)
      if (!req.body || req.body.trim() === 'null') rt.raise('HttpMessageNotReadableException', 'Required request body is missing')
      if (p.type.name === 'String') return req.body
      let v
      try { v = fromJson(rt, JSON.parse(req.body), p.type) } catch (e) { if (e instanceof Thrown || e instanceof JavaError) throw e; rt.raise('HttpMessageNotReadableException', `JSON parse error: ${e.message}`) }
      if (mark(p, 'Valid', 'Validated') && !route.ruled) {
        const errors = rules.violations(v).map(e => ({ ...e, of: low(p.type.name) }))
        if (errors.length) rt.throwObject(rt.makeException('MethodArgumentNotValidException', `Validation failed for ${p.name}: ${errors.map(e => `${e.field} ${e.message}`.trim()).join(', ')}`, { errors }))
      }
      return v
    }
    return rt.raise('IllegalStateException', `Spring doesn’t know where ${p.name} comes from`, `Mark ${p.name} with @RequestBody, @PathVariable or @RequestParam.`)
  }

  /** Bytes go out as they are. If they say they're JSON, they're shown as what they mean. */
  function plainBytes(status, text, headers) {
    if (text === '') return { status, body: undefined, headers }
    if (/json/.test(headers['content-type'])) try { const body = JSON.parse(text); return { status, body, headers, ...(typeof body === 'string' && { quoted: true }) } } catch { /* Then it isn't. */ }
    return { status, body: text, headers }
  }
  const errorBody = (status, path) => ({ timestamp: new Date(rt.now()).toISOString(), status, error: REASON[status] ?? 'Error', path })
  function respond(value, method) {
    const fixed = mark(method, 'ResponseStatus')
    let status = fixed ? STATUS[plain(constant(fixed.args.value ?? fixed.args.code))] : 200
    let headers = {}
    let v = value
    if (v instanceof Native && v.type === 'BodyBuilder') rt.raise('IllegalStateException', 'The ResponseEntity was never finished', 'End it with .build() or .body( … ).')
    if (v instanceof Native && v.type === 'ResponseEntity') ({ code: status, body: v, headers } = v)
    if (v instanceof Native && v.type === 'ProblemDetail' && !fixed && value === v) status = v.code
    headers = inOneLine(headers)
    if (v instanceof Native && v.type === 'SseEmitter') return lines.begin(v, { status, headers })
    if (v === undefined || v === null) return { status, body: undefined, headers }
    if (v instanceof JArray && v.of?.name === 'byte') return plainBytes(status, rt.textOf(v.items), { 'content-type': 'application/octet-stream', ...headers })
    if (typeof v === 'string') return { status, body: v, headers }
    if (v instanceof Native && v.type === 'ProblemDetail') headers = { 'content-type': 'application/problem+json', ...headers }
    rt.doubles = []
    const body = toJson(rt, v)
    const { doubles } = rt
    rt.doubles = null
    // An enum or a date is a text in the end, but unlike a String it travels as JSON: in quotes.
    return { status, body, headers, ...(doubles.length > 0 && { doubles }), ...(typeof body === 'string' && { quoted: true }) }
  }

  /** The answer when something went wrong that nobody took care of. */
  const lost = (e, status, path) => ({ status, body: errorBody(status, path), headers: {}, errorPage: true, thrown: status === 500 ? { text: rt.str(e.obj), hint: e.obj.hint, line: e.line, obj: e.obj } : null })
  /** Which exceptions a method with @ExceptionHandler answers. */
  const answersTo = m => { const listed = mark(m, 'ExceptionHandler').args.value; return listed ? (listed.items ?? [listed]).map(l => l.name) : m.params.map(p => p.type.name).filter(n => !['HttpServletRequest', 'HttpServletResponse', ...WHO].includes(n)) }
  for (const cls of own.filter(c => mark(c, 'RestControllerAdvice', 'ControllerAdvice'))) {
    const taken = new Map()
    for (const m of cls.methods.filter(m => mark(m, 'ExceptionHandler'))) for (const n of answersTo(m)) {
      if (taken.has(n)) throw new JavaError(`Ambiguous @ExceptionHandler: both ${taken.get(n)}() and ${m.name}() in ${cls.name} answer to ${n}`, m.line, 'One exception, one method. Spring won’t choose between the two, so the app doesn’t start.')
      taken.set(n, m.name)
    }
  }
  /** What spring.mvc.problemdetails.enabled=true makes of Spring's own exceptions. */
  const PROBLEMS = {
    MethodArgumentNotValidException: () => 'Invalid request content.', HttpMessageNotReadableException: () => 'Failed to read request', HandlerMethodValidationException: () => 'Validation failure',
    MissingServletRequestParameterException: e => { const [name] = /'[\w-]+'/.exec(e.message) ?? []; return name ? `Required parameter ${name} is not present.` : e.message }, MethodArgumentTypeMismatchException: e => { const [, value, name] = /value '(.*)' of (\w+)/s.exec(e.message); return `Failed to convert '${name}' with value: '${value}'` },
    ResponseStatusException: e => e.reason, HttpRequestMethodNotSupportedException: e => `Method '${e.verb}' is not supported.`, NoResourceFoundException: e => `No static resource ${e.place}.`,
  }
  const inProblems = settings['spring.mvc.problemdetails.enabled'] === 'true'
  const asProblem = (status, detail) => respond(rt.problem(status, detail), null)
  const advisers = own.filter(c => mark(c, 'RestControllerAdvice', 'ControllerAdvice')).map(c => [placeOf({ cls: c }), c])
  if (inProblems) advisers.push([0, null]) // Spring's own, which stands in the row like all others
  advisers.sort(([a], [b]) => (a === b ? 0 : a - b))
  function handleError(e, route, path, req) {
    const obj = e.obj
    for (const cls of [route?.cls, ...advisers.map(([, c]) => c)]) {
      if (cls === undefined) continue
      if (cls === null) {
        const known = rt.chain(obj.cls).find(c => c.name in PROBLEMS)
        if (known) { const reply = asProblem(obj.status ?? HTTP_ERRORS[known.name], PROBLEMS[known.name](obj)); return { ...reply, headers: { ...reply.headers, ...(obj.allowed && { allow: obj.allowed.allow }) } } }
        continue
      }
      // A class may also answer for what stands behind the exception, its cause.
      for (let x = obj; x?.cls; x = x.cause) {
        const options = cls.methods.filter(m => mark(m, 'ExceptionHandler')).map(m => {
          return { m, distance: Math.min(...answersTo(m).map(n => { const at = rt.chain(x.cls).findIndex(c => c.name === n); return at < 0 ? Infinity : at })) }
        }).filter(o => o.distance < Infinity).sort((a, b) => a.distance - b.distance)
        if (options[0]) {
          const reply = respond(rt.invokeMethod(get(sources.find(s => s.id === cls.name)), options[0].m, options[0].m.params.map(p => (WHO.has(p.type.name) ? security.me() : { HttpServletRequest: requestOf(req), HttpServletResponse: responseOf(req) }[p.type.name] ?? x))), options[0].m)
          return reply.status >= 500 ? { ...reply, handled: e } : reply
        }
      }
    }
    const marked = rt.chain(obj.cls).map(c => mark(c, 'ResponseStatus')).find(Boolean)
    const known = obj.status ?? HTTP_ERRORS[obj.cls.name] ?? (marked ? STATUS[plain(constant(marked.args.value ?? marked.args.code))] : null)
    // One that nobody knows flies on, through the filters and out of the house.
    return { ...(known === null ? {} : { status: known }), ...lost(e, known ?? 500, path), reason: ['MethodArgumentNotValidException', 'MissingServletRequestParameterException', 'HandlerMethodValidationException'].includes(obj.cls.name) ? PROBLEMS[obj.cls.name](obj) : obj.reason ?? constant(marked?.args.reason) ?? null, loose: known === null ? obj : null }
  }

  /**
   * MDC: notes that go along with a thread, and stand in every line it writes to the log. The setting
   * logging.pattern.level says where: %5p [%X{request:-}]. A thread that isn't tidied up takes its notes along to the next request.
   */
  function installNotes() {
    const pattern = `${told.find('logging.pattern.level') ?? ''} ${told.find('logging.pattern.correlation') ?? ''}`.replace(/%-?\d*(?:p|level)\b/g, '').trim()
    const mine = () => { const t = rt.thread?.() ?? rt; if (!notes.has(t)) notes.set(t, new Map()); return notes.get(t) }
    rt.extraStatics.MDC = {
      put: (k, v) => { mine().set(k, v) }, get: k => mine().get(k) ?? null, remove: k => { mine().delete(k) }, clear: () => mine().clear(),
      getCopyOfContextMap: () => rt.library.makeMap([...mine()]), setContextMap: m => { mine().clear(); rt.library.mapEntries(m).forEach(e => mine().set(e.key, e.value)) },
    }
    const log = rt.log
    const word = { log: 'info', warn: 'warn', error: 'error' }
    rt.log = (level, text, more) => {
      if (wantsActuator && word[level]) for (const l of Object.values(word)) { const m = metrics.registry.meter('counter', 'logback.events', [['level', l]], { unit: 'events', about: 'Number of log events that were enabled by the effective log level' }); if (l === word[level]) m.value++ }
      const mark = word[level] && /%X/.test(pattern) && pattern.replace(/%X\{([^:}]+)(?::-([^}]*))?\}/g, (all, k, otherwise = '') => mine().get(k) ?? otherwise)
      log(level, mark ? `${mark} ${text}` : text, more)
    }
    return mine
  }

  /**
   * Sends one pretend HTTP request, and gives back the status, body and headers. `thrown` is an exception that nobody
   * caught, and `handled` one that a method with @ExceptionHandler made a 500 of.
   */
  /** `ms` is how long it took, on the clock in here. `queries` is how often it asked the database, and `sql` is what. */
  let inside = 0
  function request(...sent) {
    const began = world.now
    const work = () => security.fresh(() => db.inRequest(() => answer(...sent)))
    const around = db.said.splice(0) // Another request may be in the middle of its work.
    try {
      const reply = inside++ ? rt.onThread(rt.webThread(inside - 1), work) : work()
      world.passTo(world.now) // What is due now, and what the request has handed over.
      return Object.assign(reply, { ms: world.now - began, sql: [...db.said], queries: db.said.length })
    } finally { inside--; db.said.splice(0, Infinity, ...around) }
  }
  function asRequest(verb, url, { body, rawBody, headers = {} } = {}) {
    const [path, search = ''] = url.split('?')
    const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
    const req = { verb, path, search, query: new URLSearchParams(search), body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)), headers: lower, notes: new Map() }
    // A form in a web page sends its fields the way an address does.
    if (verb === 'POST' && typeof req.body === 'string' && /x-www-form-urlencoded/.test(lower['content-type'] ?? '')) for (const [k, v] of new URLSearchParams(req.body)) req.query.append(k, v)
    return req
  }
  function answer(...sent) {
    const req = asRequest(...sent)
    req.headers = { host: `${world.has(called) ? called : 'localhost'}:8080`, ...req.headers }
    const began = world.now
    const reply = respondTo(req)
    if (req.verb === 'HEAD' && reply.body !== undefined) Object.assign(reply, { headers: { 'content-type': typeof reply.body === 'string' && !reply.quoted ? 'text/plain;charset=UTF-8' : 'application/json', ...reply.headers }, body: undefined }) // All but the body
    if (wantsActuator) count(req, reply, world.now - began)
    return reply
  }
  /** Every request is counted by itself: http.server.requests, by address, method and how it ended. */
  function count(req, { status, thrown, hidden, body }, ms) {
    const error = thrown?.obj ?? hidden?.obj
    const outcome = { 1: 'INFORMATIONAL', 2: 'SUCCESS', 3: 'REDIRECTION', 4: 'CLIENT_ERROR', 5: 'SERVER_ERROR' }[Math.floor(status / 100)] ?? 'UNKNOWN'
    const uri = req.matched ?? (req.passed ? '/**' : status === 404 ? 'NOT_FOUND' : outcome === 'REDIRECTION' ? 'REDIRECTION' : 'UNKNOWN')
    const name = error ? error.cls.name : 'none'
    metrics.record(metrics.registry.meter('timer', 'http.server.requests', Object.entries({ error: name, exception: name, method: req.verb, outcome, status: String(status), uri })), Math.round(ms * 1e6))
  }
  function respondTo(req) {
    const { path } = req
    const reply = through(req, serve)
    const full = reply.errorPage && !reply.body ? { ...lost(reply, reply.status, path), ...reply, body: errorBody(reply.status, path) } : reply
    if (full.thrown) rt.log('error', `${full.thrown.text}${full.thrown.line ? ` (${whereIs(full.thrown.line)})` : ''}${full.thrown.hint ? `. ${full.thrown.hint}` : ''}`, { thrown: true })
    return full.errorPage ? onErrorPage(req, full) : full
  }
  /** What a MockMvc does: the same, but without a server around it. So there is no page for errors, and what nobody catches reaches the test. */
  function send({ verb, url, body, headers, params, who = security.now(), safe }) {
    const req = asRequest(verb, url, { rawBody: body, headers })
    params.forEach(([k, v]) => req.query.append(k, v))
    const reply = security.fresh(() => db.inRequest(() => through(Object.assign(req, { test: { who, safe } }), serve)))
    if (reply.obj) rt.throwObject(reply.obj, reply.line)
    if (reply.loose) rt.throwObject(rt.makeException('ServletException', `Request processing failed: ${rt.str(reply.loose)}`, { cause: reply.loose }))
    return reply
  }
  /** Spring answers most errors from the page /error, and that page has the same guard as all others. */
  function onErrorPage(req, full) {
    const row = guard?.errorRow()
    if (!row || row.mayError(req)) return full
    let reply = {}
    const again = { ...req, again: true, shown: null, answer: null }
    const door = doorOf(rt, again, { answer: r => { reply = r } })
    Object.assign(door.headers, full.headers)
    if (row.isKnown(req)) row.refuse(again, door, rt.makeException('AuthorizationDeniedException', 'Access Denied')); else row.askWho(again, door, row.noAuth())
    const { out } = responseOf(again)
    return { ...(full.thrown && { hidden: full.thrown }), status: reply.status ?? out.status, body: reply.body ?? out.text ?? undefined, headers: { ...door.headers, ...reply.headers } }
  }
  /** What @CrossOrigin on the method for this request says about other websites. */
  function crossOf(req, verb) {
    const route = routes.find(r => r.pattern.test(req.path) && (r.verb === verb || r.verb === 'ANY'))
    const marks = route ? [mark(route.cls, 'CrossOrigin'), mark(route.method, 'CrossOrigin')].filter(Boolean) : []
    return marks.length ? security.cors.look(req, security.cors.fromMarks(marks, verb, constant)) : null
  }
  const ALL = 'GET, HEAD, PATCH, POST, PUT, DELETE, OPTIONS'
  function preflight(req, atDoor = false) {
    const said = crossOf(req, req.headers['access-control-request-method'])
    return { status: 200, body: undefined, ...said?.reply, headers: { ...said?.headers, ...(!atDoor && said?.reply?.status !== 403 && { allow: ALL }) } }
  }
  /** What's behind all the filters: finds the method for a request, and calls it. */
  function serve(req) {
    if (isPreflight(req)) return preflight(req)
    const cross = req.headers.origin ? crossOf(req, req.verb) : null
    if (!cross) return find(req)
    if (cross.reply) return { ...cross.reply, headers: cross.headers }
    const reply = find(req)
    return { ...reply, headers: { ...cross.headers, ...reply.headers } }
  }
  /** An answer from an old version says that it's old. */
  const byeTo = (version, reply) => (version ? { ...reply, headers: { ...inOneLine(versions.farewell(version)), ...reply.headers } } : reply)
  function find(req) {
    const reply = look(req)
    // Who wants application/json;v=2 gets it under the same name.
    const wanted = versions.on && /^\s*(application\/json\s*;[^,*]+)$/.exec(req.headers.accept ?? '')
    return wanted && !reply.errorPage && !reply.headers?.['content-type'] && reply.body !== undefined ? { ...reply, headers: { ...reply.headers, 'content-type': wanted[1] } } : reply
  }
  /** What may be done at an address. A method that takes everything says nothing about it, unless it's the only one. */
  function optionsOf(here) {
    const named = here.filter(r => r.verb !== 'ANY').flatMap(r => (r.verb === 'GET' ? ['GET', 'HEAD'] : [r.verb]))
    return named.length ? [...new Set([...named, 'OPTIONS'])] : ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'QUERY']
  }
  function look(req) {
    const { verb, path } = req
    req.passed = true
    // "/" shows index.html, unless a method answers it. And a method for /{name} catches index.html as well.
    if (path === '/' && page && !routes.some(r => r.pattern.test('/'))) return look({ ...req, path: '/index.html' })
    const room = actuator?.answer(req)
    if (room) {
      req.matched = room.at
      return room.failed ? handleError(room.failed, null, path, req) : room
    }
    const here = routes.filter(r => r.pattern.test(path))
    // A GET answers HEAD as well. And what may be done here (OPTIONS) is something Spring says by itself.
    let fits = here.filter(r => r.verb === verb || (r.verb === 'ANY' && verb !== 'OPTIONS') || (r.verb === 'GET' && verb === 'HEAD'))
    let version = null
    if (versions.on && fits.length) try {
      version = versions.asked(req)
      fits = versions.choose(fits, version)
      if (fits.length) versions.check(fits[0], version)
      else here.length = 0
    } catch (e) { return handleError(e, null, path, req) }
    const [route, rival] = fits
    const puzzled = route?.bad ? ['IllegalArgumentException', `No capture groups allowed in the constraint regex: ${route.bad}`, 'Write (?: … ) instead of ( … ).']
      : rival && rival.verb === route.verb && rival.version?.text === route.version?.text && rival.names.length === route.names.length && rival.length === route.length ? ['IllegalStateException', `Ambiguous handler methods mapped for '${path}': {${route.method.name}(), ${rival.method.name}()}`, 'Two paths fit this address equally well. Change one of them.'] : null
    if (puzzled) try { rt.raise(...puzzled) } catch (e) { return handleError(e, route, path, req) }
    if (!here.length && page && verb === 'GET' && path === '/index.html') return { status: 200, body: page, headers: { 'content-type': 'text/html' } }
    if (!route && here.length && verb === 'OPTIONS') return { status: 200, body: undefined, headers: { allow: optionsOf(here).join() } }
    if (!route && here.length) req.passed = false // Found, but not for this method: such a request is counted without an address.
    if (!route) {
      // For Spring that's an exception as well. So a method with @ExceptionHandler(Exception.class) answers it, too.
      const code = here.length ? 405 : 404
      const allowed = here.length ? { allow: [...new Set(here.map(r => r.verb))].join(', ') } : {}
      try {
        rt.throwObject(here.length ? rt.makeException('HttpRequestMethodNotSupportedException', `Request method '${verb}' is not supported`, { status: code, verb, allowed }) : rt.makeException('NoResourceFoundException', `No static resource ${path.replace(/^\/+/, '')} for request '${path}'.`, { status: code, place: path.replace(/^\/+/, '') }))
      } catch (e) {
        const reply = handleError(e, null, path, req)
        return reply.errorPage ? { status: code, body: errorBody(code, path), headers: allowed, noRoute: true, errorPage: true } : { ...reply, noRoute: true }
      }
    }
    req.matched = route.full
    if (!route.body) throw new JavaError(`${route.cls.name} is a @Controller, so Spring looks for a web page named after what it returns`, route.cls.line, 'Use @RestController to send the value itself.')
    const params = Object.fromEntries(route.pattern.exec(path).slice(1).map((v, i) => [route.names[i], decodeURIComponent(v)]))
    try {
      const { method } = route
      const args = method.params.map(p => argument(p, route, req, params))
      const errors = route.ruled ? method.params.flatMap((p, i) => rules.violationsAt(p, args[i], p.name)) : []
      if (errors.length) rt.throwObject(rt.makeException('HandlerMethodValidationException', '400 BAD_REQUEST "Validation failure"', { status: 400, errors }))
      return byeTo(version, respond(rt.invoke(get(sources.find(s => s.id === route.cls.name)), method.name, args, method.line), method))
    } catch (e) {
      if (!(e instanceof Thrown)) throw e
      return byeTo(version, handleError(e, route, path, req))
    }
  }
  const through = createFilters(rt, { sources, get, placeOf, rowFor: req => guard?.rowFor(req) ?? null })

  /** Runs `public static void main`, for programs without Spring. */
  function main() {
    const [at] = own.flatMap(c => c.methods.filter(m => m.name === 'main' && m.mods.has('static')).map(m => ({ c, m })))
    if (!at || mark(at.c, 'SpringBootApplication')) return
    rt.ready(at.c)
    rt.invokeMethod(null, at.m, at.m.params.map(() => new JArray([], 'String')))
  }

  // ---- Tests of the learner's own ----
  const contexts = createContexts(rt, { constant, readSettings, junit, start: wanted => startApp(files, { settings: { ...given, ...wanted.settings }, page, world: createWorld({ start: world.now }), slice: wanted }) })
  const runTests = only => all.filter(c => (!only || only.includes(c.name)) && isTestClass(c) && !mark(c, 'Nested') && !c.mods.has('abstract')).flatMap(c => contexts.run(c))
  const mocks = () => [...beans.values()].filter(rt.mocks.isMock)

  inPeace(() => events.tell('ApplicationReadyEvent'))
  stage.begin()
  if (!world.has(called)) world.passTo(world.now) // Among other services, it has to be there before it can ask them anything.
  return {
    rt, redis, db, junit, security, inject, mocks, mvc: mvcFor(send), request, stage, stop,
    /** Time goes by, and whatever has its time gets its turn. */
    forward: ms => world.passTo(world.now + ms), ticks: stage.ticks, hear: f => { heard = f },
    leave: () => ears.forEach(e => e.leave()), routes, logs: rt.logs, http, runTests, main, suggest: didYouMean }
}
