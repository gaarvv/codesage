// Signed tokens the way Spring Security makes and reads them: NimbusJwtEncoder and NimbusJwtDecoder, with one secret key.
import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { JList, JMap, Native } from '../java/values.js'
import { toJson } from './json.js'

export const JWT_TYPES = ['Jwt', 'JwtEncoder', 'JwtDecoder', 'NimbusJwtEncoder', 'NimbusJwtDecoder', 'JwtClaimsSet', 'JwtEncoderParameters', 'JwsHeader', 'MacAlgorithm', 'JwtAuthenticationConverter', 'JwtGrantedAuthoritiesConverter', 'JwtAuthenticationToken']
/** Where both clocks may differ a little, a token is still good. */
const SLACK = 60
const FIRST = ['iss', 'sub', 'aud', 'exp', 'nbf', 'iat', 'jti']
const TIMES = ['exp', 'nbf', 'iat']

const encodeBytes = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const encode = text => encodeBytes(new TextEncoder().encode(text))
const decode = text => { if (!/^[\w-]*$/.test(text)) throw new Error('not base64'); return new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))) }

export function installJwt(rt) {
  const instant = s => rt.extraStatics.Instant.ofEpochSecond(s)
  const map = entries => rt.library.makeMap(entries, rt.library.construct.LinkedHashMap())
  const token = (text, header, claims) => new Native('Jwt', { value: text, header, claims, same: `jwt:${text}` })
  const shown = ([k, v]) => [k, TIMES.includes(k) && typeof v === 'number' ? instant(v) : back(v)]
  /** What came out of JSON, as Java values. */
  const back = v => (Array.isArray(v) ? new JList(v.map(back), false, 'ArrayList') : v !== null && typeof v === 'object' ? map(Object.entries(v).map(([k, x]) => [k, back(x)])) : typeof v === 'number' && !Number.isInteger(v) ? rt.library.statics.Double.valueOf(v) : v)
  const claimed = (j, name) => (name in j.claims ? shown([name, j.claims[name]])[1] : null)
  const words = v => (v === undefined || v === null ? [] : Array.isArray(v) ? v.map(String) : [String(v)])
  rt.extraMethods.Jwt = {
    getTokenValue: j => j.value, getSubject: j => j.claims.sub ?? null, getId: j => j.claims.jti ?? null, getIssuer: j => (j.claims.iss ? new Native('URL', { text: j.claims.iss }) : null), getAudience: j => ('aud' in j.claims ? new JList(words(j.claims.aud)) : null),
    getIssuedAt: j => claimed(j, 'iat'), getExpiresAt: j => claimed(j, 'exp'), getNotBefore: j => claimed(j, 'nbf'), getClaim: claimed, hasClaim: (j, name) => name in j.claims, getClaims: j => map(Object.entries(j.claims).map(shown)), getHeaders: j => map(Object.entries(j.header).map(shown)),
    getClaimAsString: (j, name) => (claimed(j, name) === null ? null : rt.str(claimed(j, name))), getClaimAsStringList: (j, name) => (name in j.claims ? new JList(words(j.claims[name])) : null), getClaimAsBoolean: claimed, getClaimAsInstant: claimed,
  }

  // ---- What a token says ----
  const NAMES = { issuer: 'iss', subject: 'sub', id: 'jti', audience: 'aud', expiresAt: 'exp', issuedAt: 'iat', notBefore: 'nbf' }
  rt.extraStatics.JwtClaimsSet = { builder: () => new Native('JwtClaimsBuilder', { claims: rt.library.construct.LinkedHashMap() }) }
  const put = (b, k, v) => { rt.invoke(b.claims, 'put', [k, v ?? rt.raise('IllegalArgumentException', 'value cannot be null')]); return b }
  rt.extraMethods.JwtClaimsBuilder = {
    ...Object.fromEntries(Object.entries(NAMES).map(([method, k]) => [method, (b, v) => put(b, k, v)])),
    claim: put, claims: (b, change) => { rt.fn(change)(b.claims); return b },
    build: b => (rt.library.mapEntries(b.claims).length ? new Native('JwtClaimsSet', { claims: b.claims }) : rt.raise('IllegalArgumentException', 'claims cannot be empty')),
  }
  rt.extraMethods.JwtClaimsSet = { getClaims: c => c.claims, getSubject: c => rt.invoke(c.claims, 'get', ['sub']) }
  rt.extraConstants.MacAlgorithm = { HS256: new Native('MacAlgorithm', { text: 'HS256', name: 'HS256' }) }
  rt.extraStatics.JwsHeader = { with: algorithm => new Native('JwsHeaderBuilder', { header: { alg: algorithm.name } }) }
  rt.extraMethods.JwsHeaderBuilder = { type: (b, v) => { b.header.typ = v; return b }, keyId: (b, v) => { b.header.kid = v; return b }, header: (b, k, v) => { b.header[k] = v; return b }, build: b => new Native('JwsHeader', { header: b.header }) }
  rt.extraStatics.JwtEncoderParameters = { from: (...a) => new Native('JwtEncoderParameters', { header: a.length > 1 ? a[0].header : null, claims: a.at(-1).claims }) }

  // ---- Making and reading them ----
  const keyed = type => key => new Native(`${type}Builder`, { key: key.key })
  /** The name of a key is a fingerprint of the key (RFC 7638). */
  const nameOf = key => encodeBytes(sha256(new TextEncoder().encode(JSON.stringify({ k: encodeBytes(key), kty: 'oct' }))))
  const sign = (text, key) => encodeBytes(hmac(sha256, key, new TextEncoder().encode(text)))
  rt.extraStatics.NimbusJwtEncoder = { withSecretKey: keyed('NimbusJwtEncoder') }
  rt.extraStatics.NimbusJwtDecoder = { withSecretKey: keyed('NimbusJwtDecoder') }
  Object.assign(rt.also, { NimbusJwtEncoder: ['JwtEncoder'], NimbusJwtDecoder: ['JwtDecoder'] })
  rt.extraMethods.NimbusJwtEncoderBuilder = {
    algorithm: b => b,
    build: b => (b.key.length < 32 ? rt.raise('IllegalStateException', 'The secret length must be at least 256 bits', 'For HS256 the secret needs 32 letters or more.') : new Native('NimbusJwtEncoder', { key: b.key })),
  }
  rt.extraMethods.NimbusJwtDecoderBuilder = { macAlgorithm: b => b, build: b => new Native('NimbusJwtDecoder', { key: b.key }) }
  rt.extraMethods.NimbusJwtEncoder = { encode: (e, given) => {
    const header = { kid: given.header?.kid ?? nameOf(e.key), typ: given.header?.typ ?? 'JWT', alg: given.header?.alg ?? 'HS256' }
    const all = Object.fromEntries(rt.library.mapEntries(given.claims).map(({ key, value }) => [key, value instanceof Native && value.type === 'Instant' ? Math.floor(value.rank) : value instanceof JMap || value instanceof JList || value instanceof Native ? toJson(rt, value) : value]))
    const claims = Object.fromEntries([...FIRST.filter(k => k in all), ...Object.keys(all).filter(k => !FIRST.includes(k))].map(k => [k, toJson(rt, all[k])]))
    const text = `${encode(JSON.stringify(header))}.${encode(JSON.stringify(claims))}`
    return token(`${text}.${sign(text, e.key)}`, header, claims)
  } }
  const bad = (why, name = 'BadJwtException') => rt.raise(name, `An error occurred while attempting to decode the Jwt: ${why}`)
  rt.extraMethods.NimbusJwtDecoder = { decode: (d, text) => {
    const [head, body, signature, ...more] = text.split('.')
    let header, claims
    try { header = JSON.parse(decode(head)); claims = JSON.parse(decode(body)); if (signature === undefined || more.length) throw new Error('parts') } catch { bad('Malformed token') }
    if (header.alg === 'none') rt.raise('BadJwtException', 'Unsupported algorithm of none')
    if (header.alg !== 'HS256') bad('Signed JWT rejected: Another algorithm expected, or no matching key(s) found')
    if (signature !== sign(`${head}.${body}`, d.key)) bad('Signed JWT rejected: Invalid signature')
    const now = rt.now() / 1000
    if (typeof claims.exp === 'number' && now - SLACK > claims.exp) bad(`Jwt expired at ${rt.str(instant(claims.exp))}`, 'JwtValidationException')
    if (typeof claims.nbf === 'number' && now + SLACK < claims.nbf) bad(`Jwt used before ${rt.str(instant(claims.nbf))}`, 'JwtValidationException')
    return token(text, header, claims)
  } }

  // ---- What its holder may do ----
  const rights = (prefix, name, delimiter = ' ') => new Native('JwtGrantedAuthoritiesConverter', { prefix, name, delimiter })
  rt.extraConstruct.JwtGrantedAuthoritiesConverter = () => rights('SCOPE_', null)
  rt.extraMethods.JwtGrantedAuthoritiesConverter = { setAuthorityPrefix: (c, v) => { c.prefix = v }, setAuthoritiesClaimName: (c, v) => { c.name = v }, setAuthoritiesClaimDelimiter: (c, v) => { c.delimiter = v }, convert: (c, j) => new JList(namesFor(c, j).map(rt.extraConstruct.SimpleGrantedAuthority)) }
  rt.extraConstruct.JwtAuthenticationConverter = () => new Native('JwtAuthenticationConverter', { rights: null, who: 'sub' })
  rt.extraMethods.JwtAuthenticationConverter = { setJwtGrantedAuthoritiesConverter: (c, v) => { c.rights = v }, setPrincipalClaimName: (c, v) => { c.who = v } }
  const namesFor = (c, j) => {
    const said = j.claims[c.name ?? ['scope', 'scp'].find(k => k in j.claims)]
    return (typeof said === 'string' ? said.split(c.delimiter).filter(Boolean) : words(said)).map(x => `${c.prefix}${x}`)
  }
  /** A token that has been read, as { name, authorities }. */
  const holder = (j, converter) => {
    const from = converter?.rights ?? null
    const names = from === null || from instanceof Native ? namesFor(from ?? rights('SCOPE_', null), j) : [...rt.library.itemsOf(rt.fn(from)(j))].map(a => rt.invoke(a, 'getAuthority', []))
    return { name: String(j.claims[converter?.who ?? 'sub'] ?? ''), authorities: [...names, 'FACTOR_BEARER'] }
  }
  return { holder }
}
