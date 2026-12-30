// Bytes that come one after the other, and bytes that go: InputStream and OutputStream, in memory.
import { JArray, Native, num } from './values.js'

export const STREAM_TYPES = ['InputStream', 'ByteArrayInputStream', 'BufferedInputStream', 'OutputStream', 'ByteArrayOutputStream', 'BufferedOutputStream']

export function installStreams(rt) {
  const { raise } = rt
  const bytes = list => rt.bytesFrom(list)
  const small = n => (n << 24) >> 24
  const within = (array, from, length) => { if (from < 0 || length < 0 || from + length > array.items.length) raise('IndexOutOfBoundsException', `Range [${from}, ${from} + ${length}) out of bounds for length ${array.items.length}`) }

  rt.extraConstruct.ByteArrayInputStream = array => new Native('ByteArrayInputStream', { from: array.items, at: 0 })
  rt.extraConstruct.BufferedInputStream = stream => stream
  const take = (s, n) => { const got = s.from.slice(s.at, s.at + n); s.at += got.length; return got }
  rt.extraMethods.InputStream = rt.extraMethods.ByteArrayInputStream = {
    read: (s, into, from = 0, length = into?.items.length) => {
      if (into === undefined) return s.at < s.from.length ? s.from[s.at++] & 255 : -1
      within(into, from, length)
      if (!length) return 0
      const got = take(s, length)
      got.forEach((b, i) => { into.items[from + i] = b })
      return got.length || -1
    },
    readNBytes: (s, n) => (num(n) < 0 ? raise('IllegalArgumentException', 'len < 0') : bytes(take(s, num(n)))), readAllBytes: s => bytes(take(s, Infinity)),
    available: s => s.from.length - s.at, skip: (s, n) => take(s, num(n)).length, close: () => undefined,
    mark: s => { s.kept = s.at }, reset: s => { s.at = s.kept ?? 0 }, markSupported: () => true,
  }

  rt.extraConstruct.ByteArrayOutputStream = () => new Native('ByteArrayOutputStream', { items: [] })
  rt.extraConstruct.BufferedOutputStream = stream => stream
  rt.extraMethods.OutputStream = rt.extraMethods.ByteArrayOutputStream = {
    write: (s, b, from = 0, length = b instanceof JArray ? b.items.length : 0) => {
      if (!(b instanceof JArray)) { s.items.push(small(num(b))); return }
      within(b, from, length)
      s.items.push(...b.items.slice(from, from + length))
    },
    writeBytes: (s, b) => { s.items.push(...b.items) }, toByteArray: s => bytes(s.items), size: s => s.items.length, reset: s => { s.items = [] }, toString: s => rt.textOf(s.items),
    writeTo: (s, other) => { other.items.push(...s.items) }, flush: () => undefined, close: () => undefined,
  }
}
