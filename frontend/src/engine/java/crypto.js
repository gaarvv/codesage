// Bytes, Base64 and signatures, as far as a signed ticket needs them. A byte in Java goes from -128 to 127.
import { hmac } from '@noble/hashes/hmac.js'
import { sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha512 } from '@noble/hashes/sha2.js'
import { JArray, Native } from './values.js'

export const CRYPTO_TYPES = ['Mac', 'SecretKeySpec', 'MessageDigest', 'Base64', 'HexFormat', 'StandardCharsets', 'Encoder', 'Decoder']
const HASHES = { 'SHA-1': sha1, 'SHA-256': sha256, 'SHA-512': sha512 }

export function installCrypto(rt) {
  const { raise, library } = rt
  const bytes = list => Object.assign(new JArray(Array.from(list, b => (b << 24) >> 24)), { of: { name: 'byte', args: [], dims: 0 } })
  const raw = array => (array ? Uint8Array.from(array.items) : raise('NullPointerException', null))
  const join = parts => { const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length } return all }

  rt.extraConstants.StandardCharsets = { UTF_8: new Native('Charset', { text: 'UTF-8' }) }
  rt.bytesFrom = bytes
  rt.bytesOf = s => bytes(new TextEncoder().encode(s))
  rt.textOf = list => new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(list))
  const text = library.construct.String
  rt.extraConstruct.String = (v, ...more) => {
    if (!(v instanceof JArray)) return text(v, ...more)
    const [from, length] = typeof more[0] === 'number' ? more : [0, v.items.length]
    if (from < 0 || length < 0 || from + length > v.items.length) raise('StringIndexOutOfBoundsException', `Range [${from}, ${from} + ${length}) out of bounds for length ${v.items.length}`)
    const part = v.items.slice(from, from + length)
    return v.of?.name === 'byte' ? rt.textOf(part) : part.map(rt.str).join('')
  }

  // ---- Base64 ----
  const encoder = (url, pad = true) => new Native('Encoder', { url, pad })
  const decoder = url => new Native('Decoder', { url })
  const show = (e, array) => {
    let text = btoa(String.fromCharCode(...raw(array)))
    if (e.url) text = text.replace(/\+/g, '-').replace(/\//g, '_')
    return e.pad ? text : text.replace(/=+$/, '')
  }
  const read = (d, text) => {
    const good = d.url ? /[A-Za-z0-9_-]/ : /[A-Za-z0-9+/]/
    const body = text.replace(/={1,2}$/, '')
    const bad = [...body].find(c => !good.test(c))
    if (bad !== undefined) raise('IllegalArgumentException', `Illegal base64 character ${bad.charCodeAt(0).toString(16)}`)
    if (body.length % 4 === 1) raise('IllegalArgumentException', body.length === 1 && text.length === 1 ? 'Input byte[] should at least have 2 bytes for base64 bytes' : 'Last unit does not have enough valid bits')
    return bytes(Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))
  }
  rt.extraStatics.Base64 = { getEncoder: () => encoder(false), getUrlEncoder: () => encoder(true), getDecoder: () => decoder(false), getUrlDecoder: () => decoder(true) }
  rt.extraMethods.Encoder = { withoutPadding: e => encoder(e.url, false), encodeToString: show }
  rt.extraMethods.Decoder = { decode: read }
  rt.extraStatics.HexFormat = { of: () => new Native('HexFormat') }
  rt.extraMethods.HexFormat = {
    parseHex: (_, text) => {
      if (text.length % 2) raise('IllegalArgumentException', `string is incorrect length: ${text.length}`)
      const wrong = [...text].findIndex(c => !/[0-9a-f]/i.test(c))
      if (wrong >= 0) raise('IllegalArgumentException', `found: 1 characters, at index ${wrong}, not a hexadecimal digit: "${text}"`)
      return bytes(Uint8Array.from({ length: text.length / 2 }, (_, i) => parseInt(text.slice(2 * i, 2 * i + 2), 16)))
    },
    formatHex: (_, a) => [...raw(a)].map(b => b.toString(16).padStart(2, '0')).join(''),
  }

  // ---- Hashes and signatures ----
  const unknown = (name, what) => raise('NoSuchAlgorithmException', what === 'Mac' ? `Algorithm ${name} not available` : `${name} MessageDigest not available`)
  rt.extraConstruct.SecretKeySpec = (key, name) => (key.items.length ? new Native('SecretKeySpec', { key: raw(key), name }) : raise('IllegalArgumentException', 'Empty key'))
  rt.extraStatics.Mac = { getInstance: name => { const m = /^HmacSHA(1|256|512)$/i.exec(name); return m ? new Native('Mac', { hash: HASHES[`SHA-${m[1]}`], key: null, parts: [] }) : unknown(name, 'Mac') } }
  rt.extraMethods.Mac = {
    init: (m, key) => { m.key = key.key; m.parts = [] },
    update: (m, a) => { m.parts.push(raw(a)) },
    doFinal: (m, a) => { if (!m.key) raise('IllegalStateException', 'MAC not initialized'); const out = hmac(m.hash, m.key, join([...m.parts, ...(a ? [raw(a)] : [])])); m.parts = []; return bytes(out) },
  }
  rt.extraStatics.MessageDigest = {
    getInstance: name => (HASHES[name.toUpperCase()] ? new Native('MessageDigest', { hash: HASHES[name.toUpperCase()], parts: [] }) : unknown(name)),
    isEqual: (a, b) => a === b || (a !== null && b !== null && a.items.length === b.items.length && a.items.every((x, i) => x === b.items[i])),
  }
  rt.extraMethods.MessageDigest = {
    update: (d, a) => { d.parts.push(raw(a)) },
    digest: (d, a) => { const out = d.hash(join([...d.parts, ...(a ? [raw(a)] : [])])); d.parts = []; return bytes(out) },
  }
}
