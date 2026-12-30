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
/** One project for a course, or one for each module, in system design also for each language. The drawing of module 6 has none. `spring` is from before its modules had their own, and `spring-diary` holds the answers from its module tests. */
const PROJECT = /^(sql|postgres|mongo|node|spring|spring-(m[1-8]|objects|memory|production|background|services|events|launch|diary)|design-m([1-9]|1[0-2])-(java|js)|design-m6)$/
const LANGUAGES = ['java', 'js']
const MAX_DRAFT = 10_000
const MAX_FILE = 20_000
const MAX_FILES = 150 // The finished Spring Boot project has 42, and learners add their own.
const FILE = /^[\w-]+(\/[\w-]+)*(\.[\w-]+)+$/
const REPO = /^[\w.-]{1,100}\/[\w.-]{1,100}$/
/** Where a file may go in a learner's repository: not outside of it, and not into its settings. */
export const PATH = /^(?!.*(?:^|\/)\.{1,2}(?:\/|$))(?!\.git(?:\/|$))(?!\.github\/)[\w.-]+(?:\/[\w.-]+)*$/

const score = v => Math.min(100, count(v))
// Postgres can't store the character U+0000 in JSON.
const code = (v, most) => v.replaceAll('\u0000', '').slice(0, most)
const project = p => ({
  files: Object.fromEntries(entries(p.files).filter(([file, text]) => file.length <= 80 && FILE.test(file) && typeof text === 'string').slice(0, MAX_FILES).map(([file, text]) => [file, code(text, MAX_FILE)])),
  repo: typeof p.repo === 'string' && REPO.test(p.repo) ? p.repo : null,
  sent: list(p.sent).filter(path => typeof path === 'string' && path.length <= 160 && PATH.test(path)).slice(0, 2 * MAX_FILES),
  at: Math.min(20, count(p.at)),
  shown: names(p.shown),
})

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
    tests: Object.fromEntries(entries(p.tests).filter(([id, t]) => name(id) && isObject(t)).slice(0, 100).map(([id, t]) => [id, { best: score(t.best), tries: count(t.tries), seen: names(t.seen), on: day(t.on) }])),
    builds: Object.fromEntries(entries(p.builds).filter(([id, b]) => name(id) && isObject(b)).slice(0, 100).map(([id, b]) => [id, { best: score(b.best), on: day(b.on), ...(b.in !== undefined && { in: LANGUAGES.filter(l => list(b.in).includes(l)) }) }])),
    projects: Object.fromEntries(entries(p.projects).filter(([key, v]) => PROJECT.test(key) && isObject(v)).map(([key, v]) => [key, project(v)])),
    // Copies from before there were two languages don't have this. Leaving it out keeps what is saved.
    ...(p.language !== undefined && { language: LANGUAGES.includes(p.language) ? p.language : null }),
    drafts: Object.fromEntries(entries(p.drafts).filter(([id, text]) => name(id) && typeof text === 'string').slice(0, 500).map(([id, text]) => [id, code(text, MAX_DRAFT)])),
    stamps: names(p.stamps),
    train: { engine: name(p.train?.engine, 'puffer'), livery: name(p.train?.livery, 'moss') },
    owned: names(p.owned),
    spares: Math.min(2, count(p.spares)),
    today: { day: day(p.today?.day), claimed: names(p.today?.claimed), lines: names(p.today?.lines), ...pick(p.today, TALLIES, count) },
    fullShift: p.fullShift === true,
  }
}
