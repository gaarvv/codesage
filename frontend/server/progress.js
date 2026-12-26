// Progress comes from a browser, so anything could be in it. Only known fields
// of the right shape are kept.
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const entries = v => (isObject(v) ? Object.entries(v) : [])
const list = v => (Array.isArray(v) ? v : [])

const NAME = /^[a-z0-9-]{1,40}$/i
const DAY = /^\d{4}-\d{2}-\d{2}$/
const count = v => (Number.isFinite(v) ? Math.min(10_000_000, Math.max(0, Math.round(v))) : 0)
const name = (v, otherwise) => (typeof v === 'string' && NAME.test(v) ? v : otherwise)
const day = v => (typeof v === 'string' && DAY.test(v) ? v : null)
const names = v => [...new Set(list(v).filter(x => name(x)))].slice(0, 200)
const days = v => [...new Set(list(v).filter(day))].sort().slice(-4000)
const pick = (v, keys, clean) => Object.fromEntries(keys.map(k => [k, clean(isObject(v) ? v[k] : undefined)]))

const GAMES = ['rush', 'loop', 'yard', 'switch']
const TALLIES = ['stops', 'clean', 'service', ...GAMES, 'sandbox']
const MAX_DRAFT = 10_000

export function cleanProgress(p) {
  if (!isObject(p)) return null
  return {
    xp: count(p.xp),
    coins: count(p.coins),
    done: Object.fromEntries(entries(p.done).filter(([id, r]) => name(id) && [1, 2, 3].includes(r?.stars)).slice(0, 500).map(([id, r]) => [id, { stars: r.stars, on: day(r.on) }])),
    days: days(p.days),
    covered: days(p.covered),
    best: pick(p.best, GAMES, count),
    daily: day(p.daily),
    // Postgres can't store the character U+0000 in JSON.
    drafts: Object.fromEntries(entries(p.drafts).filter(([id, code]) => name(id) && typeof code === 'string').slice(0, 200).map(([id, code]) => [id, code.replaceAll('\u0000', '').slice(0, MAX_DRAFT)])),
    stamps: names(p.stamps),
    train: { engine: name(p.train?.engine, 'puffer'), livery: name(p.train?.livery, 'moss') },
    owned: names(p.owned),
    spares: Math.min(2, count(p.spares)),
    today: { day: day(p.today?.day), claimed: names(p.today?.claimed), lines: names(p.today?.lines), ...pick(p.today, TALLIES, count) },
    fullShift: p.fullShift === true,
  }
}
