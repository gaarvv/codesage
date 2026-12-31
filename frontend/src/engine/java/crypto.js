// Bytes, Base64 and signatures, as far as a signed ticket needs them. A byte in Java goes from -128 to 127.
import { hmac } from '@noble/hashes/hmac.js'
import { sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha512 } from '@noble/hashes/sha2.js'
import { JArray, Native } from './values.js'

export const CRYPTO_TYPES = ['Mac', 'SecretKey', 'SecretKeySpec', 'SecureRandom', 'ByteBuffer', 'MessageDigest', 'CRC32', 'Base64', 'HexFormat', 'StandardCharsets', 'Encoder', 'Decoder']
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

  // ---- Numbers as bytes ----
  const size = { Long: 8, Int: 4, Short: 2 }
  /** Two buffers are equal if the bytes are that are still to come. */
  const buffer = data => Object.defineProperty(new Native('ByteBuffer', { data, at: 0, end: data.length }), 'same', { get() { return `bytes ${this.data.subarray(this.at, this.end).join()}` } })
  /** Where the next bytes go or come from, unless a place is given. */
  const place = (b, length, at, wrong) => { if (at !== undefined) { if (at < 0 || at + length > b.end) raise('IndexOutOfBoundsException', null); return at } if (b.at + length > b.end) raise(wrong, null); b.at += length; return b.at - length }
  const view = b => new DataView(b.data.buffer, b.data.byteOffset)
  rt.extraStatics.ByteBuffer = { allocate: n => buffer(new Uint8Array(n)), wrap: a => buffer(raw(a)) }
  rt.extraMethods.ByteBuffer = {
    put: (b, v) => { const bits = v instanceof JArray ? raw(v) : [v]; const at = place(b, bits.length, undefined, 'BufferOverflowException'); b.data.set(bits, at); return b },
    get: (b, v) => { if (!(v instanceof JArray)) return (b.data[place(b, 1, v, 'BufferUnderflowException')] << 24) >> 24; const at = place(b, v.items.length, undefined, 'BufferUnderflowException'); v.items.forEach((_, i) => { v.items[i] = (b.data[at + i] << 24) >> 24 }); return b },
    putLong: (b, ...v) => { view(b).setBigInt64(place(b, size.Long, v.length > 1 ? v[0] : undefined, 'BufferOverflowException'), BigInt(v.at(-1))); return b }, getLong: (b, at) => rt.long(view(b).getBigInt64(place(b, size.Long, at, 'BufferUnderflowException'))),
    putInt: (b, ...v) => { view(b).setInt32(place(b, size.Int, v.length > 1 ? v[0] : undefined, 'BufferOverflowException'), v.at(-1)); return b }, getInt: (b, at) => view(b).getInt32(place(b, size.Int, at, 'BufferUnderflowException')),
    putShort: (b, v) => { view(b).setInt16(place(b, size.Short, undefined, 'BufferOverflowException'), v); return b }, getShort: (b, at) => view(b).getInt16(place(b, size.Short, at, 'BufferUnderflowException')),
    array: b => bytes(b.data), flip: b => { b.end = b.at; b.at = 0; return b }, rewind: b => { b.at = 0; return b }, remaining: b => b.end - b.at, hasRemaining: b => b.at < b.end, position: b => b.at, capacity: b => b.data.length, limit: b => b.end,
  }

  // ---- Checksums ----
  const table = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0 })
  rt.extraConstruct.CRC32 = () => new Native('CRC32', { sum: 0xffffffff })
  const add = (c, list) => { let { sum } = c; for (const b of list) sum = table[(sum ^ b) & 255] ^ (sum >>> 8); c.sum = sum }
  rt.extraMethods.CRC32 = {
    update: (c, v, from, length) => {
      if (typeof v === 'number') return add(c, [v])
      if (v instanceof Native) { add(c, v.data.subarray(v.at, v.end)); v.at = v.end; return undefined }
      if (from < 0 || length < 0 || from + length > v.items.length) raise('ArrayIndexOutOfBoundsException', `Range [${from}, ${from} + ${length}) out of bounds for length ${v.items.length}`)
      return add(c, from === undefined ? v.items : v.items.slice(from, from + length))
    },
    getValue: c => (c.sum ^ 0xffffffff) >>> 0, reset: c => { c.sum = 0xffffffff },
  }

  // ---- Chance that nobody can foresee ----
  const chance = (from, to) => { if (from >= to) raise('IllegalArgumentException', from === 0 ? 'bound must be positive' : 'bound must be greater than origin'); return from + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (to - from)) }
  rt.extraConstruct.SecureRandom = () => new Native('SecureRandom')
  rt.extraMethods.SecureRandom = {
    nextBytes: (_, a) => { const some = crypto.getRandomValues(new Uint8Array(a.items.length)); a.items.forEach((_, i) => { a.items[i] = (some[i] << 24) >> 24 }) },
    nextInt: (_, a, b) => (a === undefined ? crypto.getRandomValues(new Int32Array(1))[0] : b === undefined ? chance(0, a) : chance(a, b)), nextBoolean: () => chance(0, 2) === 1,
  }
  rt.also.SecureRandom = ['Random']
  rt.also.SecretKeySpec = ['SecretKey', 'Key']

  // ---- Hashes and signatures ----
  const unknown = (name, what) => raise('NoSuchAlgorithmException', what === 'Mac' ? `Algorithm ${name} not available` : `${name} MessageDigest not available`)
  rt.extraConstruct.SecretKeySpec = (key, name) => (key.items.length ? new Native('SecretKeySpec', { key: raw(key), name }) : raise('IllegalArgumentException', 'Empty key'))
  rt.extraStatics.Mac = { getInstance: name => { const m = /^HmacSHA(1|256|512)$/i.exec(name); return m ? new Native('Mac', { hash: HASHES[`SHA-${m[1]}`], key: null, parts: [] }) : unknown(name, 'Mac') } }
  rt.extraMethods.SecretKeySpec = { getAlgorithm: k => k.name, getEncoded: k => bytes(k.key), getFormat: () => 'RAW' }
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
