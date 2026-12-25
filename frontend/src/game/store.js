// Progress lives in this browser's localStorage. There are no accounts.
import { useSyncExternalStore } from 'react'
import { LINES, levelById } from '../content/lines.js'
import { dayKey, STAMPS, starsFor, streakFor, xpGain } from './rules.js'

const KEY = 'codesage.progress'
const EMPTY = { xp: 0, done: {}, days: [], best: { rush: 0, loop: 0, yard: 0 }, daily: null, drafts: {}, stamps: [], sound: true, theme: null }

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {}
    return { ...EMPTY, ...saved, best: { ...EMPTY.best, ...saved.best } }
  } catch {
    return EMPTY
  }
}

let state = read()
const listeners = new Set()

function set(change) {
  state = { ...state, ...change }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* Private mode: play on without saving. */ }
  listeners.forEach(fn => fn())
}

// Keep two open tabs in step.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => { if (e.key === KEY) { state = read(); listeners.forEach(fn => fn()) } })
}

const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
export const useProgress = () => useSyncExternalStore(subscribe, () => state)

export function summary(s = state) {
  const results = Object.values(s.done)
  return {
    finished: results.length,
    perfect: results.filter(r => r.stars === 3).length,
    stars: results.reduce((n, r) => n + r.stars, 0),
    streak: streakFor(s.days),
    best: s.best,
    linesDone: LINES.filter(l => l.levels.every(v => s.done[v.id])).map(l => l.id),
  }
}

const withToday = days => (days.includes(dayKey()) ? days : [...days, dayKey()])

function awardStamps() {
  const now = summary()
  const fresh = STAMPS.filter(b => !state.stamps.includes(b.id) && b.earned(now))
  if (fresh.length) set({ stamps: [...state.stamps, ...fresh.map(b => b.id)] })
  return fresh
}

export const DAILY_BONUS = 25

export function finishLevel(id, { hints, revealed, isDaily }) {
  const level = levelById(id)
  const before = state.done[id]?.stars ?? 0
  const stars = starsFor({ hints, revealed })
  const bonus = isDaily && state.daily !== dayKey() ? DAILY_BONUS : 0
  const gained = (stars > before ? xpGain(level, stars, before) : 0) + bonus
  const xpBefore = state.xp
  set({
    xp: state.xp + gained,
    done: { ...state.done, [id]: { stars: Math.max(stars, before), on: dayKey() } },
    days: withToday(state.days),
    daily: bonus ? dayKey() : state.daily,
  })
  return { stars, gained, bonus, xpBefore, stamps: awardStamps() }
}

/** Arcade games pay a little XP, once per run. */
export function finishGame(game, score) {
  const isBest = score > state.best[game]
  const gained = Math.min(30, Math.round(score / 50))
  set({ xp: state.xp + gained, best: { ...state.best, [game]: Math.max(score, state.best[game]) }, days: withToday(state.days) })
  return { isBest, gained, stamps: awardStamps() }
}

export const saveDraft = (id, code) => set({ drafts: { ...state.drafts, [id]: code } })
export function clearDraft(id) {
  const { [id]: _, ...drafts } = state.drafts
  set({ drafts })
}
export const toggleSound = () => set({ sound: !state.sound })
export const setTheme = theme => set({ theme })
export const resetProgress = () => set({ ...EMPTY, sound: state.sound, theme: state.theme })
export const getProgress = () => state
