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
  { name: 'Network director', from: 2250 },
  { name: 'Chief engineer', from: 3500 },
  { name: 'Railway commissioner', from: 5500 },
  { name: 'Minister of transport', from: 8000 },
  { name: 'Legend of the rails', from: 12000 },
  { name: 'Keeper of the whole network', from: 16000 },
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

export const COINS = { star: 10, terminus: 40, build: 40, test: 40, promotion: 25, job: 20, allJobs: 30 }

/** The train grows as you finish stops. */
export const carriages = finished => Math.min(5, 1 + Math.floor(finished / 8))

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

/** Spare tickets cover days you missed, if you have enough of them for the whole gap. */
export function coverGap(days, spares, today = dayKey()) {
  const active = new Set(days)
  const missed = []
  let day = shift(today, -1)
  while (!active.has(day) && missed.length <= spares) { missed.push(day); day = shift(day, -1) }
  return missed.length > 0 && missed.length <= spares && active.has(day) ? missed.reverse() : []
}

export const lastDays = (n, today = dayKey()) => Array.from({ length: n }, (_, i) => shift(today, i - n + 1))

const seedOf = (day, from = 7) => [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, from)

/** Everyone gets the same daily level, chosen by the date. */
export function dailyLevel(levels, day = dayKey()) {
  const seed = seedOf(day)
  const pool = levels.filter(l => !l.boss)
  return pool[seed % pool.length]
}

// Three jobs a day: one on the map, one in the arcade and one of the rest.
// `count` reads the day's tally, which the store keeps.
const JOBS = [
  [
    { id: 'two', text: 'Finish 2 stops', goal: 2, count: t => t.stops, to: '/map' },
    { id: 'three', text: 'Finish 3 stops', goal: 3, count: t => t.stops, to: '/map' },
    { id: 'lines', text: 'Finish stops on 2 different lines', goal: 2, count: t => t.lines.length, to: '/map' },
  ],
  [
    { id: 'rush', text: 'Score 400 in Signal Rush', goal: 400, count: t => t.rush, to: '/arcade/rush' },
    { id: 'switch', text: 'Route 10 requests in Switchyard', goal: 10, count: t => t.switch, to: '/arcade/switch' },
    { id: 'loop', text: 'Finish a run of Loop Line', goal: 1, count: t => t.loop, to: '/arcade/loop' },
    { id: 'yard', text: 'Finish a run of Coupling Yard', goal: 1, count: t => t.yard, to: '/arcade/yard' },
  ],
  [
    { id: 'clean', text: 'Earn 3 stars on a stop', goal: 1, count: t => t.clean, to: '/map' },
    { id: 'service', text: 'Finish today’s service', goal: 1, count: t => t.service, to: '/map' },
    { id: 'sandbox', text: 'Run your own code in the sandbox', goal: 1, count: t => t.sandbox, to: '/sandbox' },
  ],
]
export const EMPTY_DAY = { stops: 0, clean: 0, lines: [], service: 0, rush: 0, switch: 0, loop: 0, yard: 0, sandbox: 0 }
export const dailyJobs = (day = dayKey()) => JOBS.map((group, i) => group[seedOf(day, 11 + i * 97) % group.length])

export const STAMPS = [
  { id: 'first', name: 'First departure', how: 'Finish any stop', earned: s => s.finished >= 1 },
  { id: 'clean', name: 'Clean run', how: 'Earn 3 stars on 10 stops', earned: s => s.perfect >= 10 },
  { id: 'week', name: 'Season ticket', how: 'Play 7 days in a row', earned: s => s.streak >= 7 },
  { id: 'rush', name: 'Quick signals', how: 'Score 1,500 in Signal Rush', earned: s => s.best.rush >= 1500 },
  { id: 'sql', name: 'SQL terminus', how: 'Pass every build and test on the SQL line', earned: s => s.linesDone.includes('sql') },
  { id: 'postgres', name: 'Postgres terminus', how: 'Pass every build and test on the Postgres line', earned: s => s.linesDone.includes('postgres') },
  { id: 'mongo', name: 'MongoDB terminus', how: 'Pass every build and test on the MongoDB line', earned: s => s.linesDone.includes('mongo') },
  { id: 'node', name: 'Node.js terminus', how: 'Pass every build and test on the Node.js line', earned: s => s.linesDone.includes('node') },
  { id: 'spring', name: 'Spring terminus', how: 'Pass every build and test on the Spring Boot line', earned: s => s.linesDone.includes('spring') },
  { id: 'design-1', name: 'Code designer', how: 'Pass every build and test of code design, the first part of System design', earned: s => s.partsDone.includes('design-1') },
  { id: 'build', name: 'Built it', how: 'Finish your first build', earned: s => s.builds >= 1 },
  { id: 'marks', name: 'Full marks', how: 'Score 100 on a module test', earned: s => s.topTest >= 100 },
  { id: 'publish', name: 'Published', how: 'Put a project on GitHub', earned: s => s.published },
  { id: 'jobs', name: 'Full shift', how: 'Finish all three jobs in one day', earned: s => s.fullShift },
  { id: 'switch', name: 'Points operator', how: 'Route 20 requests in one run of Switchyard', earned: s => s.best.switch >= 20 },
  { id: 'paint', name: 'New paint', how: 'Buy something at the depot', earned: s => s.bought },
  { id: 'network', name: 'Whole network', how: 'Finish every line that’s complete', earned: s => s.allDone },
]

export function shuffle(list, random = Math.random) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// ---- Code ----
/** How many spaces one step of the code can have. */
export const STEPS = [2, 4, 8]
export const USUAL = 4
