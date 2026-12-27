import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { coverGap, dailyJobs, dailyLevel, EMPTY_DAY, lastDays, RANKS, rankFor, starsFor, streakFor, xpGain } from '../src/game/rules.js'
import { ALL_LEVELS, ALL_MODULES, DAILY_POOL, LINES } from '../src/content/lines.js'
import { loadCourse } from '../src/content/load.js'
import { LOOPS, QUESTIONS, SHIFTS, YARD } from '../src/content/arcade.js'
import * as sql from '../src/engine/sqlEngine.js'
import * as mongo from '../src/engine/mongoEngine.js'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'

const content = new Map((await Promise.all(LINES.map(l => loadCourse(l.id)))).flatMap(c => [...c]))
const levelById = id => content.get(id)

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
    const stops = ALL_LEVELS.reduce((n, l) => n + l.xp, 0)
    expect(rankFor(stops).next, 'stops alone aren’t enough').not.toBeNull()
    expect(rankFor(stops + ALL_MODULES.length * 200).next).toBeNull()
    expect(rankFor(0).name).toBe(RANKS[0].name)
  })
  it('picks the same daily level all day', () => {
    expect(dailyLevel(DAILY_POOL, '2026-03-02').id).toBe(dailyLevel(DAILY_POOL, '2026-03-02').id)
  })
  it('uses spare tickets only when they cover the whole gap', () => {
    expect(coverGap(['2026-03-01'], 2, '2026-03-04')).toEqual(['2026-03-02', '2026-03-03'])
    expect(coverGap(['2026-03-01'], 1, '2026-03-04')).toEqual([])
    expect(coverGap(['2026-03-03'], 2, '2026-03-04')).toEqual([]) // nothing was missed
    expect(coverGap([], 2, '2026-03-04')).toEqual([]) // no streak to save
  })
  it('gives three different jobs a day, none of them done to begin with', () => {
    for (const day of lastDays(60, '2026-06-01')) {
      const jobs = dailyJobs(day)
      expect(jobs).toEqual(dailyJobs(day))
      expect(new Set(jobs.map(j => j.id)).size).toBe(3)
      for (const j of jobs) expect(j.count(EMPTY_DAY), j.id).toBe(0)
    }
    // Every job turns up sooner or later.
    expect(new Set(lastDays(60, '2026-06-01').flatMap(d => dailyJobs(d).map(j => j.id))).size).toBe(10)
  })
  it('has unique level ids', () => {
    expect(new Set(ALL_LEVELS.map(l => l.id)).size).toBe(ALL_LEVELS.length)
    // The last stop of a line is its terminus. System design gets one when its last part is there.
    const ready = LINES.filter(l => !l.soon)
    expect(ready.map(l => l.levels.filter(v => v.boss).length)).toEqual(ready.map(() => 1))
    expect(ready.map(l => l.modules.length)).toEqual([4, 5, 6, 8, 8])
  })
})

describe('arcade', () => {
  it('has four different options per question', () => {
    for (const q of QUESTIONS) expect(new Set(q.options).size, q.q).toBe(4)
  })
  it('sends every Switchyard train to a real track, and uses all three', () => {
    for (const shift of SHIFTS) {
      expect(shift.lanes).toHaveLength(3)
      expect([...new Set(shift.loads.map(l => l[1]))].sort(), shift.id).toEqual([0, 1, 2])
      expect(new Set(shift.loads.map(l => l[0])).size).toBe(shift.loads.length)
    }
  })
  // The answers must match what Node.js really prints, not what we believe.
  it.each(LOOPS)('$id prints what Node prints', ({ code, prints }) => {
    const out = spawnSync(process.execPath, ['--input-type=commonjs', '-e', code], { encoding: 'utf8' })
    expect(out.stdout.trim().split('\n')).toEqual(prints)
  })
  it.each(YARD)('$id runs in the listed order', async ({ line, cars }) => {
    expect(new Set(cars).size >= cars.length - 1).toBe(true)
    const code = cars.join('\n')
    const engine = { mongo, node, spring }[line] ?? sql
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
