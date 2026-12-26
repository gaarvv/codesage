// The parts of node:crypto and Buffer that a login needs.
import { scryptAsync, scrypt as scryptNow } from '@noble/hashes/scrypt.js'
import { hmac } from '@noble/hashes/hmac.js'
import { sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha512 } from '@noble/hashes/sha2.js'

const [encoder, decoder] = [new TextEncoder(), new TextDecoder()]
const fromBase64 = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '')), c => c.charCodeAt(0))

export class Buffer extends Uint8Array {
  static from(value, encoding = 'utf8') {
    if (typeof value !== 'string') return new Buffer(value)
    if (encoding === 'hex') return new Buffer((/^(?:[0-9a-f]{2})*/i.exec(value)[0].match(/../g) ?? []).map(h => parseInt(h, 16)))
    if (encoding === 'base64' || encoding === 'base64url') return new Buffer(fromBase64(value))
    return new Buffer(encoder.encode(value))
  }
  static alloc(size) { return new Buffer(size) }
  static concat(list) { const out = new Buffer(list.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of list) { out.set(b, at); at += b.length } return out }
  static byteLength(text) { return encoder.encode(text).length }
  static isBuffer(value) { return value instanceof Buffer }
  toString(encoding = 'utf8') {
    if (encoding === 'hex') return [...this].map(b => b.toString(16).padStart(2, '0')).join('')
    if (encoding === 'base64' || encoding === 'base64url') {
      const text = btoa(String.fromCharCode(...this))
      return encoding === 'base64' ? text : text.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    }
    return decoder.decode(this)
  }
  equals(other) { return this.length === other.length && this.every((b, i) => b === other[i]) }
  toJSON() { return { type: 'Buffer', data: [...this] } }
}

const HASHES = { sha256, sha512, sha1 }
const bytes = (value, encoding) => {
  if (typeof value === 'string') return Buffer.from(value, encoding)
  if (value instanceof Uint8Array) return value
  throw Object.assign(new TypeError(`The "data" argument must be of type string or an instance of Buffer, TypedArray, or DataView. Received ${value === null ? 'null' : typeof value === 'object' ? `an instance of ${value.constructor?.name}` : value === undefined ? 'undefined' : `type ${typeof value} (${value})`}`), { code: 'ERR_INVALID_ARG_TYPE' })
}
function digester(make) {
  const parts = []
  const it = {
    update(value, encoding) { parts.push(bytes(value, encoding)); return it },
    digest(encoding) { const out = new Buffer(make(Buffer.concat(parts))); return encoding ? out.toString(encoding) : out },
  }
  return it
}
const hashOf = name => { const h = HASHES[String(name).toLowerCase()]; if (!h) throw new Error('Digest method not supported'); return h }
const cost = ({ N, r, p, cost: c, blockSize, parallelization } = {}) => ({ N: N ?? c ?? 16384, r: r ?? blockSize ?? 8, p: p ?? parallelization ?? 1 })

export const crypto = {
  createHash: name => { const h = hashOf(name); return digester(h) },
  createHmac: (name, key) => { const h = hashOf(name); return digester(data => hmac(h, bytes(key), data)) },
  hash: (name, value, encoding = 'hex') => digester(hashOf(name)).update(value).digest(encoding),
  randomBytes(size, done) {
    const out = new Buffer(globalThis.crypto.getRandomValues(new Uint8Array(size)))
    return done ? void queueMicrotask(() => done(null, out)) : out
  },
  randomUUID: () => globalThis.crypto.randomUUID(),
  randomInt(from, to) { const [low, high] = to === undefined ? [0, from] : [from, to]; return low + (globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % (high - low)) },
  scryptSync: (password, salt, size, options) => new Buffer(scryptNow(bytes(password), bytes(salt), { ...cost(options), dkLen: size })),
  scrypt(password, salt, size, ...rest) {
    const done = rest.pop()
    // Wrong types throw at once, as in Node.
    const [key, grain] = [bytes(password), bytes(salt)]
    scryptAsync(key, grain, { ...cost(rest[0]), dkLen: size }).then(out => done(null, new Buffer(out)), done)
  },
  timingSafeEqual(a, b) {
    if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) throw Object.assign(new TypeError('timingSafeEqual needs two Buffers, not texts'), { code: 'ERR_INVALID_ARG_TYPE' })
    if (a.length !== b.length) throw Object.assign(new RangeError('Input buffers must have the same byte length'), { code: 'ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH' })
    return a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0
  },
}

/** Turns a function that calls back into one that returns a promise. */
export const promisify = fn => (...args) => new Promise((resolve, reject) => fn(...args, (error, value) => (error ? reject(error) : resolve(value))))
