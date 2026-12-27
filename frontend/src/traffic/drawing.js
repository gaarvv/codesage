// A drawing in the traffic game: parts, and tracks from who asks to who answers.
// It's kept as text, just like code. Every change gives a new drawing.
import { mayJoin, PARTS } from './parts.js'

export const MOST = 24 // More parts than this don't fit on any screen.
export const FILE = 'system.json' // where a build keeps its drawing
const PEOPLE = { id: 'people', kind: 'people' }
export const EMPTY = { parts: [PEOPLE], tracks: [] }

const has = (drawing, id) => drawing.parts.some(p => p.id === id)
export const partOf = (drawing, id) => drawing.parts.find(p => p.id === id)
export const ofKind = (drawing, kind) => drawing.parts.filter(p => p.kind === kind)
export const isJoined = (drawing, from, to) => drawing.tracks.some(([a, b]) => a === from && b === to)

/** What a part is called: "Server 2", or just "Database" if there's only one. */
export function nameOf(drawing, id, scene) {
  const part = partOf(drawing, id)
  if (!part) return id
  const all = ofKind(drawing, part.kind)
  const { name, short = name } = PARTS[part.kind]
  if (part.kind === 'outside') return scene?.outside?.name ?? name
  return all.length > 1 ? `${short} ${all.indexOf(part) + 1}` : name
}

/** The settings of a part, cleaned up: only the choices that exist. */
function settingsOf(part) {
  const { settings = {}, usual = {} } = PARTS[part.kind]
  return Object.fromEntries(Object.entries(settings).map(([key, { choices }]) => [key, choices.some(([v]) => v === part[key]) ? part[key] : usual[key] ?? choices[0][0]]))
}

/** Reads a drawing that was saved. Whatever makes no sense is left out. Null if nothing is left of it. */
export function readDrawing(text) {
  let saved
  try { saved = JSON.parse(text) } catch { return null }
  if (!Array.isArray(saved?.parts) || !Array.isArray(saved.tracks)) return null
  const parts = []
  for (const p of saved.parts) {
    if (typeof p?.id !== 'string' || !/^[a-z]+(-\d+)?$/.test(p.id) || !Object.hasOwn(PARTS, p.kind) || parts.some(q => q.id === p.id) || parts.length >= MOST) continue
    if (p.kind === 'people' && p.id !== 'people') continue
    parts.push({ id: p.id, kind: p.kind, ...settingsOf(p), ...(p.kind === 'copy' && { of: p.of }) })
  }
  if (!parts.some(p => p.kind === 'people')) return null
  const drawing = { parts: parts.filter(p => p.kind !== 'copy' || parts.some(q => q.kind === 'database' && q.id === p.of)), tracks: [] }
  for (const t of saved.tracks) {
    const [a, b] = Array.isArray(t) ? t : []
    if (has(drawing, a) && has(drawing, b) && !isJoined(drawing, a, b) && mayJoin(partOf(drawing, a).kind, partOf(drawing, b).kind)) drawing.tracks.push([a, b])
  }
  return drawing
}
export const writeDrawing = drawing => JSON.stringify(drawing)

/** Joins two parts, or takes the track away if there is one. Whoever knows only one address forgets the old one. */
export function join(drawing, from, to) {
  if (isJoined(drawing, from, to)) return { ...drawing, tracks: drawing.tracks.filter(([a, b]) => a !== from || b !== to) }
  if (!mayJoin(partOf(drawing, from).kind, partOf(drawing, to).kind)) return drawing
  const kept = PARTS[partOf(drawing, from).kind].one ? drawing.tracks.filter(([a]) => a !== from) : drawing.tracks
  return { ...drawing, tracks: [...kept, [from, to]] }
}
const joinAll = (drawing, pairs) => pairs.reduce((d, [a, b]) => (isJoined(d, a, b) ? d : join(d, a, b)), drawing)

function newId(drawing, kind) {
  for (let n = 1; ; n++) if (!has(drawing, `${kind}-${n}`)) return `${kind}-${n}`
}

/** Adds a part, and joins it to whatever such a part usually talks to. */
export function add(drawing, kind, settings = {}) {
  if (drawing.parts.length >= MOST) return drawing
  const id = newId(drawing, kind)
  const ids = k => ofKind(drawing, k).map(p => p.id)
  const all = (froms, tos) => froms.flatMap(a => tos.map(b => [a, b]))
  const source = kind === 'copy' && (settings.of ?? ids('database').sort((a, b) => copies(drawing, a) - copies(drawing, b))[0])
  if (kind === 'copy' && !source) return drawing
  const part = { id, kind, ...settingsOf({ kind, ...settings }), ...(source && { of: source }) }
  const next = { ...drawing, parts: [...drawing.parts, part] }
  const servers = ids('server')
  /** What sits between people and the servers takes over the track that was there. */
  const between = (by, behind) => {
    const old = drawing.tracks.filter(([a, b]) => by.includes(a) && behind.includes(partOf(drawing, b).kind))
    return { ...next, tracks: [...drawing.tracks.filter(t => !old.includes(t)), ...by.map(a => [a, id])].filter(([a, b], i, list) => list.findIndex(t => t[0] === a && t[1] === b) === i) }
  }
  switch (kind) {
    case 'cdn': {
      const target = drawing.tracks.find(([a]) => a === 'people')?.[1]
      return target ? joinAll(between(['people'], ['cdn', 'balancer', 'server']), [[id, target]]) : join(next, 'people', id)
    }
    case 'balancer': {
      const by = ids('cdn').length ? ids('cdn').slice(0, 1) : ['people']
      return joinAll(between(by, ['balancer', 'server']), all([id], servers))
    }
    case 'server': {
      const like = servers.map(s => drawing.tracks.filter(([a]) => a === s).map(([, b]) => b)).sort((a, b) => b.length - a.length)[0]
      const door = ids('balancer').length ? ids('balancer') : servers.length ? [] : [ids('cdn')[0] ?? 'people']
      const usual = ['cache', 'database', 'copy', 'queue'].flatMap(ids)
      return joinAll(next, [...all(door, [id]), ...all([id], like ?? (ids('queue').length ? usual : [...usual, ...ids('outside')]))])
    }
    case 'copy': return joinAll(next, all(servers.filter(s => isJoined(drawing, s, source)), [id]))
    case 'worker': return joinAll(next, all([id], [...ids('queue'), ...ids('outside')]))
    // From now on, the servers leave this work to whoever empties the queue.
    case 'queue': return joinAll({ ...next, tracks: next.tracks.filter(([a, b]) => partOf(drawing, a).kind !== 'server' || partOf(drawing, b).kind !== 'outside') }, all([...servers, ...ids('worker')], [id]))
    default: return joinAll(next, all(servers, [id]))
  }
}
const copies = (drawing, id) => ofKind(drawing, 'copy').filter(c => c.of === id).length

/** Takes a part away. Whoever asked it now asks what it stood in front of, so that people still get somewhere. */
export function remove(drawing, id) {
  const part = partOf(drawing, id)
  if (!part || part.kind === 'people' || part.kind === 'outside') return drawing
  const gone = new Set([id, ...drawing.parts.filter(p => p.of === id).map(p => p.id)])
  const next = { parts: drawing.parts.filter(p => !gone.has(p.id)), tracks: drawing.tracks.filter(([a, b]) => !gone.has(a) && !gone.has(b)) }
  if (part.kind !== 'cdn' && part.kind !== 'balancer') return next
  const [behind] = drawing.tracks.filter(([a]) => a === id).map(([, b]) => b)
  return behind ? joinAll(next, drawing.tracks.filter(([, b]) => b === id).map(([a]) => [a, behind])) : next
}
export const change = (drawing, id, setting, value) => ({ ...drawing, parts: drawing.parts.map(p => (p.id === id ? { ...p, [setting]: value } : p)) })

/** A drawing from a list of parts, each added as if somebody had tapped its card: plan('server', 'database', ['cache', { keep: 60 }]). */
export const plan = (...parts) => parts.reduce((d, p) => add(d, ...[p].flat()), EMPTY)

/** The same for a drawing that’s still text. */
export const wordsOf = (text, scene) => { const drawing = readDrawing(text); return drawing ? describe(drawing, scene) : '' }

/** The drawing in words, one line for each part. For the tutor, and for people who can't see it. */
export function describe(drawing, scene) {
  const name = id => nameOf(drawing, id, scene)
  return drawing.parts.map(p => {
    const { settings = {} } = PARTS[p.kind]
    const asks = drawing.tracks.filter(([a]) => a === p.id).map(([, b]) => name(b))
    const set = Object.entries(settings).map(([key, s]) => `${s.name}: ${s.choices.find(([v]) => v === p[key])?.[1]}`)
    return `${[`${name(p.id)}${p.of ? `, which copies ${name(p.of)},` : ''}${asks.length ? ` ${p.kind === 'people' ? 'ask' : 'asks'} ${asks.join(', ')}` : ''}`.replace(/,$/, ''), ...set].join('. ')}.`
  }).join('\n')
}
