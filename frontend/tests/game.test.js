import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { dailyLevel, lastDays, RANKS, rankFor, starsFor, streakFor, xpGain } from '../src/game/rules.js'
import { ALL_LEVELS, LINES } from '../src/content/lines.js'
import { progressAt, ROUTES } from '../src/content/map.js'
import { LOOPS, QUESTIONS, YARD } from '../src/content/arcade.js'
import * as sql from '../src/engine/sqlEngine.js'
import * as mongo from '../src/engine/mongoEngine.js'
import * as node from '../src/engine/nodeEngine.js'
import { levelById } from '../src/content/lines.js'

describe('rules', () => {
  it('counts streaks across months, and keeps yesterday’s alive', () => {
    expect(streakFor(['2026-02-27', '2026-02-28', '2026-03-01'], '2026-03-02')).toBe(3)
    expect(streakFor(['2026-02-27', '2026-03-02'], '2026-03-02')).toBe(1)
    expect(streakFor(['2026-02-27'], '2026-03-02')).toBe(0)
    expect(lastDays(3, '2026-03-01')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01'])
  })
  it('pays only the difference when a result improves', () => {
    const level = { xp: 50 }
    expect(starsFor({ hints: 1, revealed: false })).toBe(2)
    expect(xpGain(level, 1)).toBe(20)
    expect(xpGain(level, 3, 1)).toBe(30)
    expect(xpGain(level, 1, 3)).toBe(0)
  })
  it('lets a perfect run reach the top rank', () => {
    const total = ALL_LEVELS.reduce((n, l) => n + l.xp, 0)
    expect(rankFor(total).next).toBeNull()
    expect(rankFor(0).name).toBe(RANKS[0].name)
  })
  it('picks the same daily level all day', () => {
    expect(dailyLevel(ALL_LEVELS, '2026-03-02').id).toBe(dailyLevel(ALL_LEVELS, '2026-03-02').id)
  })
  it('has unique level ids', () => {
    expect(new Set(ALL_LEVELS.map(l => l.id)).size).toBe(ALL_LEVELS.length)
    expect(LINES.every(l => l.levels.at(-1).boss)).toBe(true)
  })
})

describe('map', () => {
  it('puts every stop on its track, in order', () => {
    for (const line of LINES) {
      const route = ROUTES[line.id]
      const along = line.levels.map((_, i) => progressAt(route, i))
      expect(route.stops).toHaveLength(line.levels.length)
      expect(along).not.toContain(null)
      expect(along).toEqual([...along].sort((a, b) => a - b))
    }
  })
})

describe('arcade', () => {
  it('has four different options per question', () => {
    for (const q of QUESTIONS) expect(new Set(q.options).size, q.q).toBe(4)
  })
  // The answers must match what Node.js really prints, not what we believe.
  it.each(LOOPS)('$id prints what Node prints', ({ code, prints }) => {
    const out = spawnSync(process.execPath, ['--input-type=commonjs', '-e', code], { encoding: 'utf8' })
    expect(out.stdout.trim().split('\n')).toEqual(prints)
  })
  it.each(YARD)('$id runs in the listed order', async ({ line, cars }) => {
    expect(new Set(cars).size >= cars.length - 1).toBe(true)
    const code = cars.join('\n')
    const engine = { mongo, node }[line] ?? sql
    const result = await engine.run({ code })
    expect(result.error, JSON.stringify(result.error)).toBeUndefined()
  })
})

describe('grading', () => {
  const sqlGrade = (id, code) => sql.grade({ level: levelById(id), code })
  it('accepts other correct ways to write a query', async () => {
    expect((await sqlGrade('sql-8', 'SELECT name FROM trains WHERE id NOT IN (SELECT train_id FROM trips)')).ok).toBe(true)
    expect((await sqlGrade('sql-5', "SELECT COUNT(id), SUM(price) FROM tickets WHERE class = 'first'")).ok).toBe(true)
  })
  it('explains wrong order, wrong columns and wrong rows', async () => {
    expect((await sqlGrade('sql-3', 'SELECT id, delay_min FROM (SELECT * FROM trips ORDER BY delay_min DESC LIMIT 3) t ORDER BY delay_min')).message).toMatch(/order/)
    expect((await sqlGrade('sql-1', 'SELECT city, name FROM stations')).message).toMatch(/different order/)
    expect((await sqlGrade('sql-4', 'SELECT name FROM passengers WHERE email = NULL')).message).toMatch(/Expected 2 rows, but got 0/)
  })
  it('refuses unsafe solutions that happen to give the right data', async () => {
    const steps = levelById('pg-8').solution
    expect((await sqlGrade('pg-8', steps.replace('COMMIT;', ''))).message).toMatch(/COMMIT/)
    expect((await sqlGrade('pg-8', steps.replace('BEGIN;', '').replace('COMMIT;', ''))).message).toMatch(/BEGIN/)
    expect((await sqlGrade('pg-7', 'CREATE INDEX scans_card_idx ON scans (gate)')).ok).toBe(false)
  })
  it('recovers after a learner destroys the database', async () => {
    await sqlGrade('sql-1', 'DROP TABLE stations CASCADE; BEGIN; SELECT 1')
    expect((await sqlGrade('sql-1', 'SELECT name, city FROM stations')).ok).toBe(true)
  })
  it('names missing and extra Mongo fields', async () => {
    const level = levelById('mongo-3')
    const missing = await mongo.grade({ level, code: 'db.passengers.find({}, { name: 1, _id: 0 }).sort({ points: -1 }).limit(3)' })
    const extra = await mongo.grade({ level, code: 'db.passengers.find({}, { name: 1, points: 1 }).sort({ points: -1 }).limit(3)' })
    expect(missing.message).toMatch(/missing: points/)
    expect(extra.message).toMatch(/_id/)
  })
})
