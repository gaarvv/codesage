// Writes a ZIP file. Nothing is compressed, as source code is small anyway.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n })
export const crc32 = bytes => ~bytes.reduce((sum, b) => TABLE[(sum ^ b) & 255] ^ (sum >>> 8), -1) >>> 0

/** `[value, size]` pairs, as little-endian bytes. */
function record(...fields) {
  const bytes = new Uint8Array(fields.reduce((n, [, size]) => n + size, 0))
  const view = new DataView(bytes.buffer)
  let at = 0
  for (const [value, size] of fields) { size === 4 ? view.setUint32(at, value, true) : view.setUint16(at, value, true); at += size }
  return bytes
}
const UTF8 = 0x0800

/** Hands a file to the browser, which puts it where downloads go. */
export function saveAs(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** @param files `{ path: text }`  @param folder every file goes in here */
export function zip(files, folder, when = new Date()) {
  const encoder = new TextEncoder()
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1)
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()
  const [body, index] = [[], []]
  let at = 0
  for (const [path, text] of Object.entries(files)) {
    const [name, data] = [encoder.encode(`${folder}/${path}`), encoder.encode(text)]
    const about = [[20, 2], [UTF8, 2], [0, 2], [time, 2], [date, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]]
    const head = record([0x04034b50, 4], ...about)
    index.push(record([0x02014b50, 4], [20, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name)
    body.push(head, name, data)
    at += head.length + name.length + data.length
  }
  const size = index.reduce((n, b) => n + b.length, 0)
  const count = Object.keys(files).length
  return new Blob([...body, ...index, record([0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [at, 4], [0, 2])], { type: 'application/zip' })
}
