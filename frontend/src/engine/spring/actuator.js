// The rooms behind the shop: /actuator/health for whoever decides whether this app gets work,
// and /actuator/metrics and /actuator/prometheus for its numbers.
import { JObj, Native, Thrown } from '../java/values.js'
import { toJson } from './json.js'

export const HEALTH_TYPES = ['Health', 'HealthBuilder', 'Status']
/** Written in Java, for those who implement or extend them. */
export const HEALTH_PRELUDE = {
  HealthIndicator: 'interface HealthIndicator {\n  Health health();\n}',
  AbstractHealthIndicator: `abstract class AbstractHealthIndicator implements HealthIndicator {
  public final Health health() {
    Health.Builder builder = Health.up();
    try { doHealthCheck(builder); } catch (Exception e) { builder.down(e); }
    return builder.build();
  }
  protected abstract void doHealthCheck(Health.Builder builder) throws Exception;
}`,
}
/** Whoever writes one of these words wants the dependency spring-boot-starter-actuator. */
export const WANTS_ACTUATOR = /\b(HealthIndicator|AbstractHealthIndicator|MeterRegistry|DistributionSummary)\b|^\s*management\./m
const TYPE = { 'content-type': 'application/vnd.spring-boot.actuator.v3+json' }
/** The worst one wins. */
const ORDER = ['DOWN', 'OUT_OF_SERVICE', 'UP', 'UNKNOWN']
const SICK = ['DOWN', 'OUT_OF_SERVICE']
const listed = text => (text ?? '').split(',').map(t => t.trim()).filter(Boolean)

export function installHealth(rt) {
  const status = code => new Native('Status', { code, same: `status:${code}`, show: () => code, json: () => code })
  const known = Object.fromEntries(['UP', 'DOWN', 'OUT_OF_SERVICE', 'UNKNOWN'].map(c => [c, status(c)]))
  const builder = (code, details = []) => new Native('HealthBuilder', { status: code, details })
  const failed = e => [['error', `${rt.nameOf(e)}: ${rt.messageOf(e)}`]]
  const detail = (b, k, v) => { if (v === null) rt.raise('IllegalArgumentException', '\'value\' must not be null', `Leave ${k} out if there is nothing to say.`); b.details = [...b.details.filter(d => d[0] !== k), [k, v]]; return b }
  rt.extraConstants.Status = known
  rt.extraConstruct.Status = code => known[code] ?? status(code)
  rt.extraMethods.Status = { getCode: s => s.code }
  rt.also.HealthBuilder = ['Builder']
  rt.extraStatics.Health = {
    up: () => builder(known.UP), down: e => builder(known.DOWN, e ? failed(e) : []), unknown: () => builder(known.UNKNOWN), outOfService: () => builder(known.OUT_OF_SERVICE),
    status: s => builder(typeof s === 'string' ? known[s] ?? status(s) : s),
  }
  const to = s => (b, e) => { b.status = known[s]; if (e) b.details.push(...failed(e)); return b }
  rt.extraMethods.HealthBuilder = {
    withDetail: detail, withDetails: (b, map) => rt.library.mapEntries(map).reduce((x, e) => detail(x, rt.str(e.key), e.value), b), withException: (b, e) => { b.details.push(...failed(e)); return b },
    up: to('UP'), down: to('DOWN'), unknown: to('UNKNOWN'), outOfService: to('OUT_OF_SERVICE'), status: (b, s) => { b.status = typeof s === 'string' ? known[s] ?? status(s) : s; return b },
    build: b => new Native('Health', { status: b.status, details: b.details }),
  }
  rt.extraMethods.Health = { getStatus: h => h.status, getDetails: h => rt.library.makeMap(h.details) }
}

/**
 * @param indicators  gives a list of [name, ask], where ask() gives back a Health
 * @param metrics     see metrics.js
 * @param lost        makes the answer for a request that asks for something wrong
 */
export function createActuator(rt, { settings, metrics, indicators, lost }) {
  const base = `/${(settings.find('management.endpoints.web.base-path') ?? '/actuator').replace(/^\/|\/$/g, '')}`.replace(/^\/$/, '')
  const include = settings.find('management.endpoints.web.exposure.include')
  const exclude = listed(settings.find('management.endpoints.web.exposure.exclude'))
  const open = include === undefined ? ['health'] : listed(include)
  const shows = name => (open.includes(name) || open.includes('*')) && !exclude.includes(name) && !exclude.includes('*') && !['none', 'false'].includes(settings.find(`management.endpoint.${name}.access`) ?? settings.find(`management.endpoint.${name}.enabled`))
  const isAlways = v => v === 'always'

  // ---- Health ----
  const own = {
    ping: () => ({ status: 'UP' }), diskSpace: () => ({ status: 'UP', details: { total: 270553174016, free: 48469098496, threshold: 10485760, path: '/app/.', exists: true } }), ssl: () => ({ status: 'UP', details: { expiringChains: [], invalidChains: [], validChains: [] } }),
    livenessState: () => ({ status: 'UP' }), readinessState: () => ({ status: 'UP' }),
  }
  const seen = h => { if (!(h instanceof Native && h.type === 'Health')) rt.raise('NullPointerException', 'A HealthIndicator gave back nothing', 'End with Health.up().build() or Health.down().build().'); return { status: h.status.code, ...(h.details.length && { details: Object.fromEntries(h.details.map(([k, v]) => [k, v instanceof JObj || v instanceof Native ? toJson(rt, v) : toJson(rt, v)])) }) } }
  /** Those Spring brings along can be sent away, one by one or all at once. */
  const asked = name => (settings.find(`management.health.${name}.enabled`) ?? settings.find('management.health.defaults.enabled')) !== 'false'
  const brought = ['ping', 'diskSpace', 'ssl', 'db', 'redis']
  const all = () => new Map([...Object.entries(own), ...indicators().map(([name, ask]) => [name, () => seen(ask())])].filter(([name]) => !brought.includes(name) || asked(name)).sort(([a], [b]) => (a < b ? -1 : 1)))
  const probes = settings.find('management.endpoint.health.probes.enabled') !== 'false'
  const GROUP = 'management.endpoint.health.group.'
  const groupNames = [...new Set([...(probes ? ['liveness', 'readiness'] : []), ...settings.keys().filter(([k]) => k.startsWith(GROUP)).map(([k]) => k.slice(GROUP.length).split('.')[0])])].sort()
  function membersOf(group, parts) {
    const wanted = settings.find(`${GROUP}${group}.include`)
    const not = listed(settings.find(`${GROUP}${group}.exclude`))
    const names = wanted === undefined ? { liveness: ['livenessState'], readiness: ['readinessState'] }[group] ?? ['*'] : listed(wanted)
    return [...parts].filter(([name]) => (names.includes(name) || names.includes('*')) && !not.includes(name))
  }
  for (const g of groupNames) for (const name of [...listed(settings.find(`${GROUP}${g}.include`)), ...listed(settings.find(`${GROUP}${g}.exclude`))]) {
    if (name !== '*' && !all().has(name)) throw Object.assign(new Error(`Included health contributor '${name}' in group '${g}' does not exist`), { hint: `There are ${[...all().keys()].join(', ')}.` })
  }
  const worst = codes => { const at = c => { const i = ORDER.indexOf(c); return i < 0 ? ORDER.length : i }; return codes.length ? [...codes].sort((a, b) => at(a) - at(b))[0] : 'UNKNOWN' }
  function health(rest) {
    const parts = all()
    const [first, ...deeper] = rest
    const details = settings.find('management.endpoint.health.show-details')
    const reply = body => ({ status: SICK.includes(body.status) ? 503 : 200, body, headers: { ...TYPE } })
    const together = (list, full) => {
      const answers = list.map(([name, ask]) => [name, ask()])
      return { ...(full && { components: Object.fromEntries(answers) }), status: worst(answers.map(([, a]) => a.status)) }
    }
    const full = isAlways(details) || isAlways(settings.find('management.endpoint.health.show-components'))
    const slim = body => (isAlways(details) || !body.components ? body : { ...body, components: Object.fromEntries(Object.entries(body.components).map(([k, v]) => [k, { status: v.status }])) })
    if (!first) return reply({ ...slim(together([...parts], full)), ...(groupNames.length && { groups: groupNames }) })
    if (groupNames.includes(first) && !deeper.length) {
      const shown = settings.find(`${GROUP}${first}.show-details`)
      return reply(isAlways(shown) ? together(membersOf(first, parts), true) : ['liveness', 'readiness'].includes(first) && !settings.find(`${GROUP}${first}.include`) ? together(membersOf(first, parts), false) : slim(together(membersOf(first, parts), full)))
    }
    if (full && parts.has(first) && !deeper.length) { const one = parts.get(first)(); return reply(isAlways(details) ? one : { status: one.status }) }
    return { status: 404, body: undefined, headers: {} }
  }

  // ---- The rest ----
  function info() {
    const on = settings.find('management.info.env.enabled') === 'true'
    const body = {}
    if (on) for (const [k, written] of settings.keys().filter(([k]) => k.startsWith('info.'))) written.split('.').slice(1).reduce((o, part, i, list) => (i === list.length - 1 ? (o[part] = settings.find(k)) : (o[part] ??= {})), body)
    return { status: 200, body, headers: { ...TYPE } }
  }
  function numbers(rest, query) {
    if (!rest.length) return { status: 200, body: { names: metrics.names() }, headers: { ...TYPE } }
    const pairs = query.getAll('tag').map(t => { const at = t.indexOf(':'); return [t.slice(0, at), t.slice(at + 1)] })
    if (query.getAll('tag').some(t => !t.includes(':'))) return { status: 400, failedAs: 400 }
    const body = metrics.inWords(rest.join('/'), pairs)
    return body ? { status: 200, body, headers: { ...TYPE } } : { status: 404, body: undefined, headers: {} }
  }
  const ROOMS = {
    health, info, metrics: numbers,
    prometheus: (rest, query) => (rest.length ? null : { status: 200, body: metrics.forPrometheus(query.get('includedNames')?.split(',')) || undefined, headers: { 'content-type': 'text/plain;version=0.0.4;charset=utf-8' } }),
  }
  const DEEPER = { health: ['health-path', '/{*path}', '/**'], metrics: ['metrics-requiredMetricName', '/{requiredMetricName}', '/{requiredMetricName}'] }

  /** The answer for an address in here, or null if it's none of ours. `at` is how the address is counted. */
  function answer({ verb, path, query }) {
    if (path !== base && !path.startsWith(`${base}/`)) return null
    if (verb !== 'GET') return null
    const [room, ...rest] = path.slice(base.length + 1).split('/').filter(Boolean)
    if (!room) {
      if (!base) return null
      const href = (p, templated = false) => ({ href: `http://localhost:8080${base}${p}`, templated })
      const links = Object.keys(ROOMS).filter(shows).flatMap(r => [[r, href(`/${r}`)], ...(DEEPER[r] ? [[DEEPER[r][0], href(`/${r}${DEEPER[r][1]}`, true)]] : [])])
      return { status: 200, body: { _links: { self: href(''), ...Object.fromEntries(links) } }, headers: { ...TYPE }, at: base }
    }
    if (!ROOMS[room] || !shows(room)) return null
    let reply
    try { reply = ROOMS[room](room === 'metrics' || room === 'prometheus' ? rest : rest, query) } catch (e) { if (!(e instanceof Thrown)) throw e; return { failed: e, at: `${base}/${room}` } }
    if (reply?.failedAs) return { ...lost(path, reply.failedAs), at: `${base}/${room}${DEEPER[room]?.[2] ?? ''}` }
    return reply && { ...reply, at: `${base}/${room}${rest.length ? DEEPER[room]?.[2] ?? '' : ''}` }
  }
  return { answer }
}
