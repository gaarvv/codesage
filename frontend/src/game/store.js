// Progress lives in this browser's localStorage. For people who sign in,
// account.js also keeps a copy on the server.
import { useSyncExternalStore } from 'react'
import { ENGINES, LIVERIES, SPARE } from '../content/depot.js'
import { LANGUAGES } from '../content/language.js'
import { LINES, levelById, lineOf, moduleById } from '../content/lines.js'
import { carriages, COINS, coverGap, dailyJobs, dayKey, EMPTY_DAY, rankFor, STAMPS, starsFor, STEPS, streakFor, USUAL, xpGain } from './rules.js'
import { courseFinished, partFinished, PASS } from './scores.js'

const KEY = 'codesage.progress'
const EMPTY = {
  xp: 0, coins: 0, done: {}, days: [], covered: [], best: { rush: 0, loop: 0, yard: 0, switch: 0 }, daily: null, drafts: {}, stamps: [],
  tests: {}, builds: {}, projects: {}, language: null,
  train: { engine: 'puffer', livery: 'moss' }, owned: [], spares: 0, today: { day: null, claimed: [], ...EMPTY_DAY }, fullShift: false, sound: true, theme: null, typing: null, split: {}, folded: {}, step: USUAL,
}
const countStars = done => Object.values(done ?? {}).reduce((n, r) => n + r.stars, 0)

/** Fills in whatever an older or empty save doesn't have. */
const complete = saved => ({
  ...EMPTY, ...saved,
  best: { ...EMPTY.best, ...saved.best }, train: { ...EMPTY.train, ...saved.train }, today: { ...EMPTY.today, ...saved.today },
  // People who played before there were coins get them for the stars they have.
  coins: saved.coins ?? countStars(saved.done) * COINS.star,
})
export function load(text) {
  try { return complete(JSON.parse(text) ?? {}) } catch { return EMPTY }
}

const storage = typeof localStorage === 'undefined' ? null : localStorage
let state = load(storage?.getItem(KEY))
const listeners = new Set()

function set(change) {
  state = { ...state, ...change }
  try { storage?.setItem(KEY, JSON.stringify(state)) } catch { /* Private mode: play on without saving. */ }
  listeners.forEach(fn => fn())
}

// Keep two open tabs in step.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => { if (e.key === KEY) { state = load(storage?.getItem(KEY)); listeners.forEach(fn => fn()) } })
}

export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
export const useProgress = () => useSyncExternalStore(subscribe, () => state)
export const getProgress = () => state

export function summary(s = state) {
  const results = Object.values(s.done)
  // The stamp stays, so nobody loses a line they finished when it was shorter.
  const linesDone = LINES.filter(l => s.stamps.includes(l.id) || courseFinished(l, s)).map(l => l.id)
  return {
    finished: results.length,
    perfect: results.filter(r => r.stars === 3).length,
    stars: countStars(s.done),
    streak: streakFor([...s.days, ...s.covered]),
    best: s.best,
    linesDone,
    partsDone: LINES.flatMap(l => (l.parts ?? []).filter(p => partFinished(l, p, s)).map(p => p.id)),
    // A line that's still being built can't be finished, so it doesn't count yet.
    allDone: LINES.every(l => l.soon || linesDone.includes(l.id)),
    fullShift: s.fullShift,
    bought: s.owned.length > 0,
    builds: Object.keys(s.builds).length,
    topTest: Math.max(0, ...Object.values(s.tests).map(t => t.best)),
    published: Object.values(s.projects).some(p => p.repo),
    train: { ...s.train, cars: carriages(results.length) },
  }
}

// ---- The day ----
const tally = (s = state) => (s.today.day === dayKey() ? s.today : { ...EMPTY.today, day: dayKey() })
const withToday = days => (days.includes(dayKey()) ? days : [...days, dayKey()])

/** Uses spare tickets for days missed since the last visit. Returns how many were used. */
export function spendSpares() {
  const missed = coverGap([...state.days, ...state.covered], state.spares)
  if (missed.length) set({ covered: [...state.covered, ...missed], spares: state.spares - missed.length })
  return missed.length
}

/** Today's three jobs, with how far along each one is. */
export function todaysJobs(s = state) {
  const today = tally(s)
  return dailyJobs().map(({ count, ...job }) => {
    const have = Math.min(count(today), job.goal)
    return { ...job, have, ready: have >= job.goal, claimed: today.claimed.includes(job.id) }
  })
}

export function claimJob(id) {
  const job = todaysJobs().find(j => j.id === id)
  if (!job?.ready || job.claimed) return null
  const today = tally()
  const claimed = [...today.claimed, id]
  const all = claimed.length === 3
  const coins = COINS.job + (all ? COINS.allJobs : 0)
  set({ coins: state.coins + coins, today: { ...today, claimed }, fullShift: state.fullShift || all })
  return { coins, all, stamps: awardStamps() }
}

function awardStamps() {
  const now = summary()
  const fresh = STAMPS.filter(b => !state.stamps.includes(b.id) && b.earned(now))
  if (fresh.length) set({ stamps: [...state.stamps, ...fresh.map(b => b.id)] })
  return fresh
}

// ---- Playing ----
export const DAILY_BONUS = 25

export function finishLevel(id, { hints, revealed, isDaily }) {
  const level = levelById(id)
  const before = state.done[id]?.stars ?? 0
  const stars = starsFor({ hints, revealed })
  const bonus = isDaily && state.daily !== dayKey() ? DAILY_BONUS : 0
  const gained = (stars > before ? xpGain(level, stars, before) : 0) + bonus
  const was = summary()
  const rankUp = rankFor(state.xp + gained).index > rankFor(state.xp).index
  const coins = Math.max(0, stars - before) * COINS.star + (level.boss && !before ? COINS.terminus : 0) + (rankUp ? COINS.promotion : 0)
  const today = tally()
  set({
    xp: state.xp + gained,
    coins: state.coins + coins,
    done: { ...state.done, [id]: { stars: Math.max(stars, before), on: dayKey() } },
    days: withToday(state.days),
    daily: bonus ? dayKey() : state.daily,
    today: { ...today, stops: today.stops + 1, clean: today.clean + (stars === 3 ? 1 : 0), service: isDaily ? 1 : today.service, lines: today.lines.includes(level.line) ? today.lines : [...today.lines, level.line] },
  })
  const now = summary()
  return {
    stars, gained, bonus, coins, rank: rankUp ? rankFor(state.xp).name : null, newCar: now.train.cars > was.train.cars,
    livery: now.linesDone.length > was.linesDone.length ? LIVERIES.find(l => l.line === level.line) : null, stamps: awardStamps(),
  }
}

/** Pays for a better score than before: a point is worth 1 XP. */
function improve(line, was, score, firstCoins, change) {
  const gained = Math.max(0, score - was)
  const before = summary()
  const rankUp = rankFor(state.xp + gained).index > rankFor(state.xp).index
  const coins = firstCoins + (rankUp ? COINS.promotion : 0)
  set({ xp: state.xp + gained, coins: state.coins + coins, days: withToday(state.days), ...change })
  const now = summary()
  return {
    gained, coins, best: Math.max(score, was), rank: rankUp ? rankFor(state.xp).name : null,
    livery: now.linesDone.length > before.linesDone.length ? LIVERIES.find(l => l.line === line) : null, stamps: awardStamps(),
  }
}

export function finishTest(test, score, seen) {
  const old = state.tests[test.id] ?? { best: 0, tries: 0, seen: [] }
  const coins = old.best < PASS && score >= PASS ? COINS.test : 0
  const record = { best: Math.max(old.best, score), tries: old.tries + 1, seen: [...new Set([...old.seen, ...seen])], on: dayKey() }
  return improve(test.line, old.best, score, coins, { tests: { ...state.tests, [test.id]: record } })
}

/** Only for a build that works. */
export function finishBuild(build, score) {
  const old = state.builds[build.id]
  const record = { best: Math.max(old?.best ?? 0, score), on: dayKey() }
  if (build.language) record.in = [...new Set([...(old?.in ?? []), build.language])].sort()
  return improve(build.line, old?.best ?? 0, score, old ? 0 : COINS.build, { builds: { ...state.builds, [build.id]: record } })
}

/** Whether a build works. In system design it can work in one language, and not yet in the other. */
export const isBuilt = (build, s = state) => Boolean(s.builds[build.id]) && (!build.language || Boolean(s.builds[build.id].in?.includes(build.language)))

// ---- Two languages ----
// System design is taught in Java and JavaScript. Code is kept once for each
// language, so switching loses nothing. Stars and scores count once.

/** The learner's choice, or else the language of the course they did more of. */
export function languageOf(s = state) {
  if (s.language) return s.language
  const [java, js] = LANGUAGES.map(l => lineOf(l.kind).levels.filter(v => s.done[v.id]).length)
  return js > java ? 'js' : 'java'
}
export const setLanguage = language => set({ language })
/** The same for a page, which hears about a change. */
export const useLanguage = () => useSyncExternalStore(subscribe, () => languageOf(state))
/** Where the code for a stop is kept: "design-race-java". In other courses, that's its id. */
export const workKey = item => (item.language ? `${item.id}-${item.language}` : item.id)

// ---- Projects ----
// `at` is the build the files belong to. `shown` lists builds whose answer was looked at.
// `repo` is where it is on GitHub, and `sent` lists the paths that were uploaded.
const NO_PROJECT = { files: {}, repo: null, sent: [], at: 0, shown: [] }
/**
 * Where the files of a build or a module are kept. Most courses have one project that grows, under
 * their own id. Where each module has one of its own, that is "spring-m1", and in system design once
 * for each language: "design-m1-java". A drawing has no language: "design-m6".
 */
export const projectKey = (item, language = item.language) => (!moduleById(item.module ?? item.id).own ? item.line : `${item.module ?? item.id}${language ? `-${language}` : ''}`)
export const projectOf = (key, s = state) => ({ ...NO_PROJECT, ...s.projects[key] })
const change = (key, part) => set({ projects: { ...state.projects, [key]: { ...projectOf(key), ...part } } })
export const saveFiles = (key, files, at) => change(key, { files, at })
export const markShown = build => { const key = projectKey(build); change(key, { shown: [...new Set([...projectOf(key).shown, build.id])] }) }
/** The course diary keeps what the learner wrote in module tests: the right answers, one file for each task. */
export const diaryKey = line => `${line.id}-diary`
export const keepAnswers = (line, answers) => { if (line.diary && Object.keys(answers).length) change(diaryKey(line), { files: { ...projectOf(diaryKey(line)).files, ...Object.fromEntries(Object.entries(answers).map(([id, text]) => [`${id}.java`, text])) }, at: 1 }) }
/** What's in the diary, by task: `{ 'spring-m1-t1': 'class Library …' }`. */
export const answersOf = (line, s = state) => Object.fromEntries(Object.entries(projectOf(diaryKey(line), s).files).map(([file, text]) => [file.replace(/\.java$/, ''), text]))
export function published(key, repo, sent) {
  change(key, { repo, sent })
  return awardStamps()
}
/** Back to an empty project. Scores and the repository on GitHub stay. */
export const restartProject = key => change(key, { files: {}, at: 0 })

/** Arcade games pay a little XP, once per run. */
export function finishGame(game, score) {
  const isBest = score > state.best[game]
  const gained = Math.min(30, Math.round(game === 'switch' ? score : score / 50))
  const today = tally()
  const counted = game === 'rush' ? Math.max(today.rush, score) : game === 'switch' ? today.switch + score : today[game] + 1
  set({ xp: state.xp + gained, best: { ...state.best, [game]: Math.max(score, state.best[game]) }, days: withToday(state.days), today: { ...today, [game]: counted } })
  return { isBest, gained, stamps: awardStamps() }
}

export const countSandbox = () => { const today = tally(); if (!today.sandbox) set({ today: { ...today, sandbox: 1 } }) }

// ---- The depot ----
export function owns(item, s = state) {
  if (item.line) return summary(s).linesDone.includes(item.line)
  return item.price === 0 || s.owned.includes(item.id)
}
export function buy(item) {
  if (item.line || state.coins < item.price) return null
  if (item.id === SPARE.id) {
    if (state.spares >= SPARE.max) return null
    set({ coins: state.coins - item.price, spares: state.spares + 1 })
    return { stamps: [] }
  }
  if (owns(item)) return null
  const kind = ENGINES.includes(item) ? 'engine' : 'livery'
  set({ coins: state.coins - item.price, owned: [...state.owned, item.id], train: { ...state.train, [kind]: item.id } })
  return { stamps: awardStamps() }
}
export function fit(kind, item) { if (owns(item)) set({ train: { ...state.train, [kind]: item.id } }) }

// ---- Everything else ----
export const saveDraft = (id, code) => set({ drafts: { ...state.drafts, [id]: code } })
export function clearDraft(id) {
  const { [id]: _, ...drafts } = state.drafts
  set({ drafts })
}
export const toggleSound = () => set({ sound: !state.sound })
export const setTheme = theme => set({ theme })
/** Whether the learner writes code (true) or taps tiles (false). Until they choose, each lesson has its own way. */
export const setTyping = typing => set({ typing })
export const useTyping = () => useSyncExternalStore(subscribe, () => state.typing)
/** How the learner divided the page: the share of the height that a part gets. Null leaves it to the page. */
export const setSplit = (name, share) => set({ split: { ...state.split, [name]: share } })
export const useSplit = name => useSyncExternalStore(subscribe, () => state.split?.[name] ?? null)
/** What they folded away: which side of a bar, 'before' or 'after' it, or null. */
export const setFolded = (name, side) => { if ((state.folded?.[name] ?? null) !== side) set({ folded: { ...state.folded, [name]: side } }) }
/** Brings back that side, if it's the one that's folded away. */
export const unfold = (name, side) => { if (state.folded?.[name] === side) setFolded(name, null) }
export const useFolded = name => useSyncExternalStore(subscribe, () => state.folded?.[name] ?? null)
export const resetLayout = () => set({ split: {}, folded: {} })
/** How many spaces one step of the code has. */
export const setStep = step => set({ step })
export const useStep = () => useSyncExternalStore(subscribe, () => (STEPS.includes(state.step) ? state.step : USUAL))
export const resetProgress = () => replaceProgress({})

// ---- For account.js ----
// These belong to the device (a phone has no keyboard, and another screen), so they stay out of the saved copy.
const HERE = ['sound', 'theme', 'typing', 'split', 'folded', 'step']
export const portable = (progress = state) => Object.fromEntries(Object.entries(progress).filter(([key]) => !HERE.includes(key)))
export const replaceProgress = progress => set({ ...complete(progress), ...Object.fromEntries(HERE.map(key => [key, state[key]])) })
export const completed = progress => portable(complete(progress))
