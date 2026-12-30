// MockMvc: sends pretend requests through the filters to a controller, without a port, and looks
// at the answers. What sends them is in app.js, and who gets a MockMvc is decided in slices.js.
import { JavaError } from '../java/parser.js'
import { Dbl, JObj, Native, num, Thrown } from '../java/values.js'
import { VERBS } from './calls.js'
import { cookiesOf } from './filters.js'
import { bodyText } from './json.js'
import { STATUS } from './names.js'

export const MVC_TYPES = ['MockMvc', 'MvcResult', 'ResultActions', 'ResultMatcher', 'MockMvcRequestBuilders', 'MockMvcResultMatchers', 'MockMvcResultHandlers', 'SecurityMockMvcRequestPostProcessors', 'MockHttpServletRequestBuilder', 'MockHttpServletResponse']

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Dbl)

const STEP = /^(?:\.\.(?<deep>[\w-]+)|\.(?<name>[\w-]+)(?![\w-]*\()|\['(?<key>[^']*)'\]|\[(?<at>-?\d+)\]|\[\*\]|\.\*)/
/** The steps of a path such as $.fares[0].city, or null if it isn't one. */
function stepsOf(path) {
  const steps = []
  let rest = path.replace(/^\$/, '')
  while (rest) {
    const step = STEP.exec(rest)
    if (step) {
      rest = rest.slice(step[0].length)
      const { deep, name, key, at } = step.groups
      steps.push(deep ? { deep } : at !== undefined ? { at: Number(at) } : name !== undefined || key !== undefined ? { name: name ?? key } : { all: true })
      continue
    }
    if (rest === '.length()') return [...steps, { size: true }]
    const [found, field, sign, value] = /^\[\?\(@\.([\w-]+)(?:\s*(==|!=|>=|<=|>|<)\s*('[^']*'|-?[\d.]+|true|false|null))?\)\]/.exec(rest) ?? []
    if (!found) return null
    rest = rest.slice(found.length)
    steps.push({ where: field, sign, value: value?.startsWith('\'') ? value.slice(1, -1) : value === undefined ? undefined : JSON.parse(value) })
  }
  return steps
}
const plainly = v => (v instanceof Dbl ? v.v : v)
const SIGNS = { '==': (a, b) => a === b, '!=': (a, b) => a !== b, '>': (a, b) => a > b, '<': (a, b) => a < b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b }
const inside = v => [v, ...(Array.isArray(v) ? v : isObject(v) ? Object.values(v) : []).flatMap(inside)]
/** Follows a path. `many` is true if it may lead to any number of places, and then `value` is a list. */
function follow(json, steps) {
  let here = [json]
  let many = false
  for (const s of steps) {
    if (s.size) return { many: false, here: here.length === 1 && (Array.isArray(here[0]) || isObject(here[0])) ? [Object.keys(here[0]).length] : many ? [here.length] : [] }
    here = here.flatMap(v => {
      if (s.name !== undefined) return isObject(v) && Object.hasOwn(v, s.name) ? [v[s.name]] : []
      if (s.at !== undefined) return Array.isArray(v) && v.at(s.at) !== undefined ? [v.at(s.at)] : []
      if (s.deep) return inside(v).flatMap(x => (isObject(x) && Object.hasOwn(x, s.deep) ? [x[s.deep]] : []))
      const all = Array.isArray(v) ? v : isObject(v) ? Object.values(v) : []
      return s.all ? all : all.filter(x => isObject(x) && Object.hasOwn(x, s.where) && (s.sign === undefined || SIGNS[s.sign](plainly(x[s.where]), s.value)))
    })
    many ||= Boolean(s.all || s.deep || s.where)
  }
  return { many, here }
}

/** `named` makes somebody up, for .with(user( … )). */
export function installMockMvc(rt, { named }) {
  const { raise } = rt
  const fail = text => raise('AssertionError', text)
  const angle = v => `<${v === null || v === undefined ? 'null' : Array.isArray(v) || isObject(v) ? shown(v) : rt.str(v)}>`
  const equal = (what, want, got) => { if (!rt.equals(want, got ?? null)) fail(`${what} expected:${angle(want)} but was:${angle(got)}`) }
  const inJson = v => (v instanceof Dbl ? rt.str(v) : Array.isArray(v) ? `[${v.map(inJson).join(',')}]` : isObject(v) ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}:${inJson(x)}`).join(',')}}` : JSON.stringify(v))
  const shown = v => (Array.isArray(v) ? inJson(v) : isObject(v) ? `{${Object.entries(v).map(([k, x]) => `${k}=${shown(x)}`).join(', ')}}` : rt.str(v))
  const quoted = v => (typeof v === 'string' ? `'${v}'` : shown(v))

  // ---- The request ----
  const builder = (verb, url, ...parts) => {
    if (typeof url !== 'string' && url?.type !== 'URI') throw new JavaError(`${verb.toLowerCase()}() needs an address`, rt.line, `Write ${verb.toLowerCase()}("/fares").`)
    const text = rt.str(url).replace(/\{\w+\}/g, all => (parts.length ? encodeURIComponent(rt.str(parts.shift())) : all))
    if (!text.startsWith('/')) raise('IllegalArgumentException', `'url' should start with a path or be a complete HTTP URL: ${text}`)
    return new Native('MockHttpServletRequestBuilder', { verb, url: text, headers: {}, params: [], body: undefined, who: undefined, safe: false })
  }
  const sending = Object.fromEntries(VERBS.map(v => [v, (url, ...parts) => builder(v.toUpperCase(), url, ...parts)]))
  sending.request = (method, url, ...parts) => builder(method.name ?? rt.str(method), url, ...parts)
  const add = (b, name, values) => { const k = name.toLowerCase(); b.headers[k] = [b.headers[k], ...values.map(v => rt.str(v))].filter(v => v !== undefined).join(k === 'cookie' ? '; ' : ', ') }
  const chained = f => (b, ...given) => { f(b, ...given); return b }
  rt.extraMethods.MockHttpServletRequestBuilder = Object.fromEntries(Object.entries({
    header: (b, name, ...values) => add(b, name, values), headers: (b, h) => { for (const [k, v] of Object.entries(h.list)) add(b, k, [v]) },
    contentType: (b, type) => { b.headers['content-type'] = rt.str(type) }, accept: (b, ...types) => { b.headers.accept = types.map(t => rt.str(t)).join(', ') },
    content: (b, body) => { b.body = typeof body === 'string' ? body : rt.textOf(body.items) },
    param: (b, name, ...values) => { for (const v of values) b.params.push([name, rt.str(v)]) }, queryParam: (b, name, ...values) => { for (const v of values) b.params.push([name, rt.str(v)]) },
    cookie: (b, ...all) => add(b, 'cookie', all.map(c => `${c.name}=${c.value ?? ''}`)),
    with: (b, extra) => { if (extra.who) b.who = extra.who(); if (extra.safe) b.safe = true; if (extra.basic) b.headers.authorization = extra.basic },
  }).map(([name, f]) => [name, chained(f)]))
  const utf8 = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
  const extras = {
    user(who) {
      if (typeof who !== 'string') return new Native('UserPostProcessor', { who: () => named(who) })
      const one = new Native('UserPostProcessor', { name: who, names: ['ROLE_USER'], who: () => named(one.name, one.names) })
      return one
    },
    csrf: () => new Native('CsrfPostProcessor', { safe: true }), httpBasic: (name, password) => new Native('BasicPostProcessor', { basic: `Basic ${utf8(`${name}:${password}`)}` }), anonymous: () => new Native('UserPostProcessor', { who: () => null }),
  }
  rt.extraMethods.UserPostProcessor = {
    roles: (u, ...roles) => { u.names = roles.map(r => (r.startsWith('ROLE_') ? raise('IllegalArgumentException', `Role should not start with ROLE_ since this method automatically prefixes with this value. Got ${r}`) : `ROLE_${r}`)); return u },
    authorities: (u, ...all) => { u.names = all.flatMap(a => (a instanceof Native && a.name ? [a.name] : [...rt.library.itemsOf(a)].map(x => x.name))); return u }, password: u => u,
  }
  rt.extraMethods.CsrfPostProcessor = { asHeader: c => c, useInvalidToken: c => { c.safe = false; return c } }

  // ---- Looking at the answer ----
  const look = check => new Native('ResultMatcher', { check })
  const bodyOf = r => (r.errorPage ? '' : bodyText(r))
  const typeOf = r => r.headers['content-type'] ?? (r.errorPage || r.body === undefined ? null : typeof r.body === 'string' && !r.quoted ? 'text/plain;charset=UTF-8' : 'application/json')
  const SERIES = { 1: 'INFORMATIONAL', 2: 'SUCCESSFUL', 3: 'REDIRECTION', 4: 'CLIENT_ERROR', 5: 'SERVER_ERROR' }
  const range = n => () => look(r => { const got = Math.floor(r.status / 100); if (got !== n) fail(`Range for response status value ${r.status} expected:<${SERIES[n]}> but was:<${SERIES[got]}>`) })
  const statuses = {
    ...Object.fromEntries(Object.entries(STATUS).map(([name, code]) => [`is${name.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join('')}`, () => look(r => equal('Status', code, r.status))])),
    is: (_, n) => look(r => equal('Response status', n, r.status)), reason: (_, text) => look(r => equal('Response status reason', text, r.reason ?? null)),
    is1xxInformational: range(1), is2xxSuccessful: range(2), is3xxRedirection: range(3), is4xxClientError: range(4), is5xxServerError: range(5),
  }
  rt.extraMethods.StatusResultMatchers = statuses
  const header = (r, name) => (name.toLowerCase() === 'content-type' ? typeOf(r) : r.headers[name.toLowerCase()] ?? null)
  rt.extraMethods.HeaderResultMatchers = {
    string: (_, name, want) => look(r => equal(`Response header '${name}'`, want, header(r, name))),
    longValue: (_, name, want) => look(r => { const got = header(r, name); if (got === null) fail(`Response does not contain header '${name}'`); equal(`Response header '${name}'`, want, Number(got)) }),
    exists: (_, name) => look(r => { if (header(r, name) === null) fail(`Response should contain header '${name}'`) }), doesNotExist: (_, name) => look(r => { if (header(r, name) !== null) fail(`Response should not contain header '${name}'`) }),
  }
  const cookies = r => Object.fromEntries((r.headers['set-cookie'] ?? '').split('\n').filter(Boolean).map(line => Object.entries(cookiesOf(line.split(';')[0]))[0]))
  const cookieOf = (r, name) => cookies(r)[name] ?? fail(`No cookie with name '${name}'`)
  rt.extraMethods.CookieResultMatchers = {
    value: (_, name, want) => look(r => equal(`Response cookie '${name}'`, want, cookieOf(r, name))), exists: (_, name) => look(r => { cookieOf(r, name) }), doesNotExist: (_, name) => look(r => { if (name in cookies(r)) fail(`Unexpected cookie with name '${name}'`) }),
    httpOnly: (_, name, want) => look(r => { cookieOf(r, name); const line = r.headers['set-cookie'].split('\n').find(l => l.startsWith(`${name}=`)); equal(`Response cookie '${name}' httpOnly`, want, /;\s*HttpOnly/i.test(line)) }),
  }
  const kind = text => text.split(';')[0].trim()
  rt.extraMethods.ContentResultMatchers = {
    string: (_, want) => look(r => equal('Response content', want, bodyOf(r))),
    json: (_, want) => look(r => {
      const read = text => { try { return JSON.parse(text) } catch { return raise('JSONException', `Unparsable JSON string: ${text}`) } }
      const wrong = compare(read(want), read(bodyOf(r)), '')
      if (wrong.length) fail(wrong.join(' ; '))
    }),
    contentType: (_, want) => look(r => { const got = typeOf(r); if (got === null) fail('Content type not set'); equal('Content type', rt.str(want), got) }),
    contentTypeCompatibleWith: (_, want) => look(r => { const got = typeOf(r); if (got === null) fail('Content type not set'); if (kind(got) !== kind(rt.str(want))) fail(`Content type [${got}] is not compatible with [${rt.str(want)}]`) }),
  }
  /** What the wanted JSON has and the other one hasn't. More fields than wanted are fine, and so is another order. */
  function compare(want, got, at) {
    const differ = what => [`${at}\nExpected: ${isObject(want) ? 'a JSON object' : Array.isArray(want) ? 'a JSON array' : want}\n     ${what}\n`]
    if (isObject(want) && isObject(got)) return Object.entries(want).flatMap(([k, v]) => { const next = at ? `${at}.${k}` : k; return Object.hasOwn(got, k) ? compare(v, got[k], next) : [`${at}\nExpected: ${k}\n     but none found\n`] })
    if (Array.isArray(want) && Array.isArray(got)) {
      if (want.length !== got.length) return [`${at}[]: Expected ${want.length} values but got ${got.length}`]
      const left = [...got]
      return want.flatMap(w => { const i = left.findIndex(g => !compare(w, g, '').length); if (i < 0) return [`${at}[]\nExpected: ${typeof w === 'object' ? JSON.stringify(w) : w}\n     but none found\n`]; left.splice(i, 1); return [] })
    }
    return want === got ? [] : differ(`got: ${isObject(got) ? 'a JSON object' : Array.isArray(got) ? 'a JSON array' : got}`)
  }

  // ---- jsonPath ----
  /** The body as Java would have it: 5.0 stays a double. */
  function jsonOf(r) {
    const text = bodyOf(r)
    if (!text) return raise('IllegalArgumentException', 'json string can not be null or empty')
    const doubles = new Set((r.doubles ?? []).map(at => at.join('/')))
    const alive = (v, at) => (typeof v === 'number' ? (doubles.has(at.join('/')) || !Number.isInteger(v) ? new Dbl(v) : v) : Array.isArray(v) ? v.map((x, i) => alive(x, [...at, i])) : isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, alive(x, [...at, k])])) : v)
    try { return alive(JSON.parse(text), []) } catch { return text }
  }
  rt.extraMethods.JsonPathResultMatchers = (() => {
    const named = p => `at JSON path "${p.text}"`
    const found = (p, r) => { const { many, here } = follow(jsonOf(r), p.steps); return many ? here : here.length ? here[0] : fail(`No value ${named(p)}`) }
    const isNothing = v => v === null || v === '' || (typeof v === 'object' && !(v instanceof Dbl) && Object.keys(v).length === 0)
    const isOf = (what, type, fits) => p => look(r => { const v = found(p, r); if (!fits(v)) fail(`Expected ${what} ${named(p)} but found: ${quoted(v)}\nExpected: an instance of ${type}\n     but: ${v === null ? 'null' : `${typeof v === 'string' ? `"${v}"` : `<${shown(v)}>`} is a ${Array.isArray(v) ? 'net.minidev.json.JSONArray' : isObject(v) ? 'java.util.LinkedHashMap' : rt.nameOf(v)}`}`) })
    /** A value as the kind that the test compares it with. */
    function turned(p, got, want) {
      const no = () => fail(`At JSON path "${p.text}", value <${shown(got)}> of type <${rt.nameOf(got)}> cannot be converted to type <${rt.nameOf(want)}>`)
      if (typeof want === 'string') return typeof got === 'object' && !(got instanceof Dbl) ? no() : rt.str(got)
      if (typeof want === 'boolean' || typeof got === 'boolean') return typeof got === typeof want ? got : String(got) === String(want) ? want : no()
      if (typeof want !== 'number' && !(want instanceof Dbl)) return got
      const n = typeof got === 'string' ? (got.trim() === '' ? NaN : Number(got)) : num(got)
      return typeof n !== 'number' || Number.isNaN(n) ? no() : want instanceof Dbl ? new Dbl(n) : Math.trunc(n)
    }
    return {
      value: (p, want) => {
        if (typeof want === 'function') throw new JavaError('value() wants the value itself, not a lambda', rt.line, 'Write jsonPath("$.cents").value(600).')
        return look(r => {
          let got = found(p, r)
          const rows = want instanceof Native || want === null || typeof want !== 'object' || want instanceof Dbl || want instanceof JObj ? null : [...rt.library.itemsOf(want)]
          if (rows) { if (!Array.isArray(got) || got.length !== rows.length || rows.some((w, i) => !rt.equals(w, turned(p, got[i], w)))) fail(`JSON path "${p.text}" expected:<${rt.str(want)}> but was:<${shown(got)}>`); return }
          if (Array.isArray(got)) {
            if (!got.length) fail(`No matching value ${named(p)}`)
            if (got.length > 1) fail(`Got a list of values ${shown(got)} instead of the expected single value ${rt.str(want)}`)
            ;[got] = got
          }
          equal(`JSON path "${p.text}"`, want, got === null || want === null ? got : turned(p, got, want))
        })
      },
      exists: p => look(r => { const v = found(p, r); if (v === null || (Array.isArray(v) && !v.length && follow(jsonOf(r), p.steps).many)) fail(`No value ${named(p)}`) }),
      doesNotExist: p => look(r => { const { many, here } = follow(jsonOf(r), p.steps); if (here.length) fail(`Expected no value ${named(p)} but found: ${quoted(many ? here : here[0])}`) }),
      isEmpty: p => look(r => { const v = found(p, r); if (!isNothing(v)) fail(`Expected an empty value ${named(p)} but found: ${quoted(v)}`) }), isNotEmpty: p => look(r => { const v = found(p, r); if (isNothing(v)) fail(`Expected a non-empty value ${named(p)} but found: ${quoted(v)}`) }),
      isArray: isOf('an array', 'java.util.List', Array.isArray), isMap: isOf('a map', 'java.util.Map', isObject), isString: isOf('a string', 'java.lang.String', v => typeof v === 'string'), isBoolean: isOf('a boolean', 'java.lang.Boolean', v => typeof v === 'boolean'), isNumber: isOf('a number', 'java.lang.Number', v => typeof v === 'number' || v instanceof Dbl),
    }
  })()
  const looking = {
    status: () => new Native('StatusResultMatchers'), content: () => new Native('ContentResultMatchers'), header: () => new Native('HeaderResultMatchers'), cookie: () => new Native('CookieResultMatchers'),
    jsonPath(text, ...parts) {
      const path = parts.length ? rt.library.statics.String.format(text, ...parts) : text
      const steps = stepsOf(path)
      if (!steps) throw new JavaError(`CodeSage can’t read the JSON path "${path}"`, rt.line, 'It begins with $ for the whole answer: $.city, $[0].city, $.length() or $[*].city.')
      return new Native('JsonPathResultMatchers', { text: path, steps })
    },
    redirectedUrl: want => look(r => equal('Redirected URL', want, r.headers.location ?? null)),
  }

  // ---- Printing ----
  const heads = h => `[${Object.entries(h).map(([k, v]) => `${k.replace(/(^|-)\w/g, c => c.toUpperCase())}:"${v}"`).join(', ')}]`
  const printed = ({ asked: b, reply: r }) => `
MockHttpServletRequest:
      HTTP Method = ${b.verb}
      Request URI = ${b.url}
       Parameters = {${b.params.map(([k, v]) => `${k}=[${v}]`).join(', ')}}
          Headers = ${heads(b.headers)}
             Body = ${b.body ?? null}

MockHttpServletResponse:
           Status = ${r.status}
    Error message = ${r.reason ?? null}
          Headers = ${heads({ ...r.headers, ...(typeOf(r) && { 'content-type': typeOf(r) }) })}
     Content type = ${typeOf(r)}
             Body = ${bodyOf(r)}
   Redirected URL = ${r.headers.location ?? null}`

  const meets = (a, m) => { if (m instanceof Native && m.type === 'ResultMatcher') m.check(a.reply); else if (m instanceof Native) throw new JavaError('andExpect needs to know what to expect', rt.line, `${{ StatusResultMatchers: 'status() goes on: status().isOk().', JsonPathResultMatchers: 'jsonPath( … ) goes on: jsonPath("$.city").value("Rye").' }[m.type] ?? 'Say what it should be, such as content().string("Hello").'}`); else rt.fn(m)(resultOf(a)) }
  const resultOf = a => new Native('MvcResult', { a })
  rt.extraMethods.MockMvc = {
    perform(m, b) {
      if (!(b instanceof Native) || b.type !== 'MockHttpServletRequestBuilder') throw new JavaError('perform needs a request', rt.line, 'Write mvc.perform(get("/fares")).')
      return new Native('ResultActions', { asked: b, reply: m.send(b) })
    },
  }
  rt.extraMethods.ResultActions = {
    andExpect: (a, m) => { meets(a, m); return a },
    andExpectAll(a, ...all) {
      const failed = all.map(m => { try { meets(a, m); return null } catch (e) { if (!(e instanceof Thrown)) throw e; return e } }).filter(Boolean)
      if (failed.length === 1) throw failed[0]
      if (failed.length) fail(`Multiple Exceptions (${failed.length}):\n${failed.map(e => e.obj.message ?? rt.str(e.obj)).join('\n')}`)
      return a
    },
    andDo: (a, f) => { if (f instanceof Native && f.type === 'ResultHandler') rt.log('info', printed(a)); else rt.fn(f)(resultOf(a)); return a }, andReturn: resultOf,
  }
  rt.extraMethods.MvcResult = { getResponse: m => new Native('MockHttpServletResponse', { r: m.a.reply }) }
  rt.extraMethods.MockHttpServletResponse = {
    getStatus: x => x.r.status, getContentAsString: x => bodyOf(x.r), getHeader: (x, name) => header(x.r, name), getContentType: x => typeOf(x.r), getErrorMessage: x => x.r.reason ?? null, getRedirectedUrl: x => x.r.headers.location ?? null, containsHeader: (x, name) => header(x.r, name) !== null,
    getCookie: (x, name) => (name in cookies(x.r) ? rt.extraConstruct.Cookie(name, cookies(x.r)[name]) : null),
  }
  const print = () => new Native('ResultHandler')
  Object.assign(rt.extraCalls, sending, looking, extras, { print })
  Object.assign(rt.extraStatics, { MockMvcRequestBuilders: sending, MockMvcResultMatchers: looking, MockMvcResultHandlers: { print }, SecurityMockMvcRequestPostProcessors: extras })

  /** `send` takes such a request to the app. */
  return send => new Native('MockMvc', { send })
}
