// Joins two copies of someone's progress, for when two devices were both used
// since they last agreed. `base` is the copy they last agreed on: it shows what
// each side added, and what it erased.
import { ENGINES, LIVERIES } from '../content/depot.js'
import { levelById } from '../content/lines.js'
import { COINS, rankFor, xpGain } from './rules.js'

/** Compares by content. The database doesn't keep the order of an object's keys. */
export function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]))
}

/** If only one side changed something, that side wins. If both did, `join` decides. */
const settle = (base, mine, theirs, join) => (same(mine, base) ? theirs : same(theirs, base) ? mine : join(mine, theirs))

function settleEach(base, mine, theirs, join) {
  const keys = [...new Set([...Object.keys(theirs), ...Object.keys(mine)])]
  return Object.fromEntries(keys.map(k => [k, settle(base[k], mine[k], theirs[k], (a, b) => (a === undefined ? b : b === undefined ? a : join(a, b)))]).filter(([, v]) => v !== undefined))
}
const settleList = (base, mine, theirs) => [...new Set([...theirs, ...mine])].filter(x => (mine.includes(x) && theirs.includes(x)) || !base.includes(x))

const later = (a, b) => ((a ?? '') > (b ?? '') ? a : b)
const max = (a, b) => Math.max(a, b)
function joinDay(a, b) {
  if (a.day !== b.day) return later(a.day, b.day) === a.day ? a : b
  return Object.fromEntries(Object.keys(a).map(k => [k, Array.isArray(a[k]) ? [...new Set([...a[k], ...b[k]])] : typeof a[k] === 'number' ? Math.max(a[k], b[k]) : a[k]]))
}

// XP and coins can't simply be added up: a stop finished on both devices would
// pay twice. So take away what the stops, ranks and shopping explain, add up
// the rest (games, jobs, bonuses), and work out the explained part again.
const sum = (list, worth) => list.reduce((n, x) => n + worth(x), 0)
const stops = s => Object.entries(s.done).map(([id, { stars }]) => ({ level: levelById(id), stars })).filter(x => x.level)
const explainedXp = s => sum(stops(s), x => xpGain(x.level, x.stars))
const explainedCoins = s => sum(stops(s), x => x.stars * COINS.star + (x.level.boss ? COINS.terminus : 0))
  + rankFor(s.xp).index * COINS.promotion
  - sum([...ENGINES, ...LIVERIES].filter(i => s.owned.includes(i.id)), i => i.price ?? 0)

export function merge(base, mine, theirs) {
  const addUp = value => value(mine) + value(theirs) - value(base)
  const next = {
    ...mine,
    done: settleEach(base.done, mine.done, theirs.done, (a, b) => (a.stars >= b.stars ? a : b)),
    days: settleList(base.days, mine.days, theirs.days).sort(),
    covered: settleList(base.covered, mine.covered, theirs.covered).sort(),
    best: settleEach(base.best, mine.best, theirs.best, max),
    daily: settle(base.daily, mine.daily, theirs.daily, later),
    drafts: settleEach(base.drafts, mine.drafts, theirs.drafts, a => a),
    stamps: settleList(base.stamps, mine.stamps, theirs.stamps),
    train: settle(base.train, mine.train, theirs.train, a => a),
    owned: settleList(base.owned, mine.owned, theirs.owned),
    spares: Math.min(2, Math.max(0, addUp(s => s.spares))),
    today: settle(base.today, mine.today, theirs.today, joinDay),
    fullShift: settle(base.fullShift, mine.fullShift, theirs.fullShift, (a, b) => a || b),
  }
  next.xp = Math.max(0, explainedXp(next) + addUp(s => s.xp - explainedXp(s)))
  next.coins = Math.max(0, explainedCoins(next) + addUp(s => s.coins - explainedCoins(s)))
  return next
}
