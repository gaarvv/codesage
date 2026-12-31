// Several versions of one address, side by side: @GetMapping(path = "/trips", version = "2").
import { JavaError } from '../java/parser.js'
import { Native } from '../java/values.js'

export const VERSION_TYPES = ['ApiVersionDeprecationHandler', 'StandardApiVersionDeprecationHandler']
const USE = 'spring.mvc.apiversion.use.'
const compare = (a, b) => a.parts[0] - b.parts[0] || a.parts[1] - b.parts[1] || a.parts[2] - b.parts[2]
const isOn = v => String(v) === 'true'

/** "v2" is 2.0.0, and "1.2" is 1.2.0. What has no number in it is no version. */
function parse(text) {
  const [major, minor = 0, patch = 0, more] = text.replace(/^\D+/, '').split('.').map(x => (/^\d+$/.test(x) ? Number(x) : NaN))
  const parts = [major, minor, patch]
  return more === undefined && parts.every(Number.isInteger) ? { parts, text: parts.join('.') } : null
}

/**
 * @param told      the settings
 * @param handlers  the beans that have a say about old versions
 */
export function installVersions(rt, { told, status, handlers }) {
  // ---- Versions on their way out ----
  const dates = v => new Date(v.rank * 1000)
  const spec = f => (s, ...a) => { f(s, ...a); return s }
  const link = (rel, uri, type) => `<${rt.str(uri)}>; rel="${rel}"; type="${type ? rt.str(type) : 'text/html'}"`
  rt.extraConstruct.StandardApiVersionDeprecationHandler = () => new Native('StandardApiVersionDeprecationHandler', { versions: new Map() })
  rt.extraMethods.StandardApiVersionDeprecationHandler = {
    configureVersion: (h, text) => { const { text: v } = parse(text) ?? rt.raise('IllegalStateException', 'Invalid API version format'); if (!h.versions.has(v)) h.versions.set(v, new Native('VersionSpec', { links: {} })); return h.versions.get(v) },
  }
  rt.also.StandardApiVersionDeprecationHandler = ['ApiVersionDeprecationHandler']
  rt.extraMethods.VersionSpec = {
    setDeprecationDate: spec((s, at) => { s.deprecation = `@${Math.floor(at.rank)}` }), setSunsetDate: spec((s, at) => { s.sunset = dates(at).toUTCString() }),
    setDeprecationLink: spec((s, uri, type) => { s.links.deprecation = link('deprecation', uri, type) }), setSunsetLink: spec((s, uri, type) => { s.links.sunset = link('sunset', uri, type) }),
  }
  /** What the answer says about a version that will be gone one day. */
  function farewell(version) {
    const said = {}
    for (const h of version ? handlers() : []) {
      const s = h.versions?.get(version.text)
      if (s) Object.assign(said, s.deprecation && { deprecation: s.deprecation }, s.sunset && { sunset: s.sunset }, (s.links.deprecation || s.links.sunset) && { link: [s.links.deprecation, s.links.sunset].filter(Boolean).join('\n') })
    }
    return said
  }

  // ---- Where a request says which one it wants ----
  const uses = told.keys().map(([name, written]) => [written.startsWith(USE) ? written.slice(USE.length) : name.startsWith(USE) ? name.slice(USE.length) : null, told.look(written)]).filter(([use]) => use)
  const ways = uses.map(([use, value]) => {
    if (use === 'header') return req => req.headers[value.toLowerCase()] ?? null
    if (use === 'query-parameter') return req => req.query.get(value)
    if (use === 'path-segment') return req => req.path.split('/').filter(Boolean)[Number(value)] ?? null
    const [, type] = /^media-type-parameter\[(.+)\]$/.exec(use) ?? []
    if (!type) throw new JavaError(`spring.mvc.apiversion.use.${use} says nothing to Spring`, null, 'It can be header, query-parameter, path-segment or media-type-parameter[application/json].')
    return req => [req.headers.accept, req.headers['content-type']].flatMap(h => (h ?? '').split(',')).filter(x => x.split(';')[0].trim() === type).map(x => new RegExp(`;\\s*${value}\\s*=\\s*"?([^;"]+)"?`).exec(x)?.[1]).find(v => v !== undefined) ?? null
  })
  const setting = name => told.look(`spring.mvc.apiversion.${name}`)
  const otherwise = setting('default') === undefined ? null : parse(setting('default'))
  const isRequired = setting('required') === undefined ? !otherwise : isOn(setting('required'))
  const known = new Set((setting('supported') ?? '').split(',').map(s => s.trim()).filter(Boolean).map(s => parse(s)?.text))
  if (otherwise) known.add(otherwise.text)
  const learns = setting('detect-supported') === undefined || isOn(setting('detect-supported'))

  /** The version in an annotation: "2" is this one, "1.2+" is this one and those after it. */
  function mapped(text, line) {
    if (text === undefined || text === '') return null
    if (!ways.length) throw new JavaError('ApiVersionStrategy is required for mapping by version', line, 'Say where a request names its version: spring.mvc.apiversion.use.header=X-Api-Version')
    const open = text.endsWith('+')
    const version = parse(open ? text.slice(0, -1) : text)
    if (!version) throw new JavaError(`Invalid API version format: "${text}"`, line, 'Write it like "2", "1.2" or "1.2+".')
    if (learns) known.add(version.text)
    return { ...version, open }
  }

  const refuse = (name, reason, more) => rt.throwObject(rt.makeException(name, `400 BAD_REQUEST "${reason}"`, { status: status.BAD_REQUEST, reason, ...more }))
  const unknown = (name, text, cause) => refuse(name, `Invalid API version: '${text}'.`, cause && { cause })
  /** The version this request asks for, or null. */
  function asked(req) {
    const text = ways.reduce((found, way) => found ?? way(req), null)
    if (text === null) return otherwise ?? (isRequired ? refuse('MissingApiVersionException', 'API version is required.') : null)
    const version = parse(text) ?? unknown('InvalidApiVersionException', text, rt.makeException('IllegalStateException', 'Invalid API version format'))
    return known.has(version.text) ? version : unknown('InvalidApiVersionException', version.text)
  }
  /** Of the methods that fit the address: those that fit the version, the best one first. Without a version, one that has none, or else the newest. */
  function choose(fits, version) {
    const order = (a, b) => (a.version && b.version ? compare(b.version, a.version) : !a.version && !b.version ? 0 : (a.version ? -1 : 1) * (version ? 1 : -1))
    return fits.filter(r => !r.version || !version || compare(r.version, version) <= 0).sort(order)
  }
  /** "2" is only for 2. If it was the best for 2.1, there is nothing for 2.1. */
  const check = (route, version) => { if (route.version && !route.version.open && version && compare(route.version, version)) unknown('NotAcceptableApiVersionException', version.text) }

  return { on: ways.length > 0, mapped, asked, choose, check, farewell }
}
