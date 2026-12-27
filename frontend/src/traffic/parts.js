// What a system can be made of in the traffic game. Prices are for a month, in dollars.
// The numbers are rounded, but of the size that you find with real machines.

/** Bigger machines do more, but cost more than their share. */
const SIZES = { 1: { name: 'Normal', price: 1 }, 2: { name: 'Twice as strong', price: 2.25 }, 4: { name: 'Four times as strong', price: 5 } }
const size = { name: 'Machine', choices: Object.entries(SIZES).map(([value, s]) => [Number(value), s.name]) }

/**
 * `places` is how many requests it works on at the same time, and `ms` how long one of them takes.
 * `asks` lists the parts it can turn to, and `one` means that it knows only one address.
 */
export const PARTS = {
  people: { name: 'People', about: 'They open links, and don’t like to wait.', asks: ['cdn', 'balancer', 'server'], one: true, column: 0 },
  cdn: { name: 'CDN', about: 'Files close to people', price: 30, places: 2000, ms: 10, asks: ['balancer', 'server'], one: true, column: 1, solid: true },
  balancer: { name: 'Load balancer', about: 'Takes turns', price: 40, places: 100, ms: 1, asks: ['server'], column: 2, solid: true },
  server: { name: 'Server', about: 'Does the work', price: 60, places: 8, ms: 3.2, asks: ['cache', 'database', 'copy', 'queue', 'outside'], settings: { size }, column: 3 },
  cache: {
    name: 'Cache', about: 'Remembers answers', price: 45, places: 50, ms: 1, asks: [], column: 4,
    settings: {
      room: { name: 'Room', choices: [[1, '1 GB'], [4, '4 GB'], [16, '16 GB']] },
      keep: { name: 'Keeps an answer for', choices: [[1, '1 second'], [10, '10 seconds'], [60, '1 minute'], [600, '10 minutes'], [3600, '1 hour']] },
      forget: { name: 'When something changes', choices: [[0, 'It doesn’t notice'], [1, 'It forgets that answer']] },
      alone: { name: 'When an answer is missing', choices: [[0, 'Everybody asks the database'], [1, 'One asks, the others wait']] },
    },
    usual: { room: 1, keep: 600, forget: 0, alone: 0 },
  },
  queue: { name: 'Queue', about: 'Work that can wait', price: 25, places: 50, ms: 1, asks: [], column: 4, solid: true },
  database: { name: 'Database', about: 'Keeps everything', price: 90, places: 12, ms: 8, asks: [], settings: { size }, column: 5 },
  copy: { name: 'Copy of the database', about: 'Shares the reading', price: 90, places: 12, ms: 8, asks: [], column: 6, short: 'Copy' },
  worker: { name: 'Worker', about: 'Empties the queue', price: 40, places: 20, ms: 1, asks: ['queue', 'outside'], column: 5 },
  outside: { name: 'Mail service', about: 'Belongs to somebody else', asks: [], column: 6 },
}
/** How much more a cache with a lot of room costs. */
const ROOMS = { 1: 1, 4: 2.5, 16: 7 }

export const mayJoin = (from, to) => PARTS[from].asks.includes(to)

/** What one part costs in a month. A copy is as strong as what it copies. */
export function price(part, parts = []) {
  const { price: base = 0 } = PARTS[part.kind]
  const strong = part.kind === 'copy' ? parts.find(p => p.id === part.of)?.size : part.size
  return Math.round(base * (SIZES[strong]?.price ?? 1) * (ROOMS[part.room] ?? 1))
}
export const priceOf = ({ parts }) => parts.reduce((sum, p) => sum + price(p, parts), 0)

/** How much work one request is, on average. 1 is the usual amount. */
function effort(kind, { asks }) {
  const list = kind === 'server' ? asks.map(a => [a.share, a.work ?? 1]) : asks.flatMap(a => [[a.reads ? a.share : 0, a.readWork ?? 1], [a.writes ? a.share : 0, a.writeWork ?? 1]])
  const all = list.reduce((n, [share]) => n + share, 0)
  return all ? list.reduce((n, [share, work]) => n + share * work, 0) / all : 1
}

/** How many requests a second a part can do. */
export function can(part, parts, scene) {
  if (part.kind === 'people') return Infinity
  if (part.kind === 'outside') return scene.outside.can
  const { places, ms } = PARTS[part.kind]
  const strong = (part.kind === 'copy' ? parts.find(p => p.id === part.of)?.size : part.size) ?? 1
  const each = ['server', 'database', 'copy'].includes(part.kind) ? effort(part.kind, scene) : 1
  return Math.round((places * strong * 1000) / (ms * each))
}
