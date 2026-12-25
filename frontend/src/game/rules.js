// The maths of the game, kept free of React and storage so it can be tested.

export const RANKS = [
  { name: 'Trainee', from: 0 },
  { name: 'Platform crew', from: 60 },
  { name: 'Ticket inspector', from: 180 },
  { name: 'Signaller', from: 360 },
  { name: 'Driver', from: 600 },
  { name: 'Shift controller', from: 900 },
  { name: 'Line manager', from: 1300 },
  { name: 'Network architect', from: 1800 },
]

export function rankFor(xp) {
  const index = RANKS.findLastIndex(r => xp >= r.from)
  const next = RANKS[index + 1] ?? null
  const from = RANKS[index].from
  return { index, name: RANKS[index].name, next, progress: next ? (xp - from) / (next.from - from) : 1 }
}

/** 3 stars unaided, 2 with a hint, 1 after seeing the answer. */
export const starsFor = ({ hints, revealed }) => (revealed ? 1 : hints > 0 ? 2 : 3)
const SHARE = { 1: 0.4, 2: 0.8, 3: 1 }

/** XP for a result, minus what this level already paid out. */
export const xpGain = (level, stars, before = 0) =>
  Math.max(0, Math.round(level.xp * SHARE[stars]) - (before ? Math.round(level.xp * SHARE[before]) : 0))

/** Local calendar day, e.g. "2026-03-02". */
export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const shift = (day, by) => {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + by))
}

/** Days in a row up to today. Yesterday still counts, so a streak survives until midnight. */
export function streakFor(days, today = dayKey()) {
  const active = new Set(days)
  let day = active.has(today) ? today : shift(today, -1)
  let count = 0
  while (active.has(day)) { count++; day = shift(day, -1) }
  return count
}

export const lastDays = (n, today = dayKey()) => Array.from({ length: n }, (_, i) => shift(today, i - n + 1))

/** Everyone gets the same daily level, chosen by the date. */
export function dailyLevel(levels, day = dayKey()) {
  const seed = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  const pool = levels.filter(l => !l.boss)
  return pool[seed % pool.length]
}

export const STAMPS = [
  { id: 'first', name: 'First departure', how: 'Finish any stop', earned: s => s.finished >= 1 },
  { id: 'clean', name: 'Clean run', how: 'Earn 3 stars on 10 stops', earned: s => s.perfect >= 10 },
  { id: 'week', name: 'Season ticket', how: 'Play 7 days in a row', earned: s => s.streak >= 7 },
  { id: 'rush', name: 'Quick signals', how: 'Score 1,500 in Signal Rush', earned: s => s.best.rush >= 1500 },
  { id: 'sql', name: 'SQL terminus', how: 'Finish the SQL line', earned: s => s.linesDone.includes('sql') },
  { id: 'postgres', name: 'Postgres terminus', how: 'Finish the Postgres line', earned: s => s.linesDone.includes('postgres') },
  { id: 'mongo', name: 'MongoDB terminus', how: 'Finish the MongoDB line', earned: s => s.linesDone.includes('mongo') },
  { id: 'node', name: 'Node.js terminus', how: 'Finish the Node.js line', earned: s => s.linesDone.includes('node') },
  { id: 'network', name: 'Whole network', how: 'Finish all four lines', earned: s => s.linesDone.length === 4 },
]

export function shuffle(list, random = Math.random) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
