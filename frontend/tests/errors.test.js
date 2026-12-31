// The error book: which errors belong to the learner, and how they're found.
import { describe, expect, it } from 'vitest'
import { loadCourse } from '../src/content/load.js'
import { chapters, FAULTY, findErrors, incidentsOf, solvedIn } from '../src/game/errors.js'
import { completed } from '../src/game/store.js'

const SPRING = FAULTY.find(l => l.id === 'spring')
const course = await loadCourse('spring')
const [first] = incidentsOf(SPRING)
const progress = completed({ done: { [first.id]: { stars: 3, on: '2026-03-01' } } })
const all = chapters(SPRING, course, progress)
const names = asked => findErrors(all, asked).map(e => e.name)

describe('the error book', () => {
  it('has a chapter for each incident, and knows which are solved', () => {
    expect(all.length).toBe(incidentsOf(SPRING).length)
    expect(all.filter(c => c.solved).map(c => c.stop.id)).toEqual([first.id])
    expect(solvedIn(SPRING, progress)).toBe(1)
  })
  it('has no error twice in a chapter', () => {
    for (const { stop, errors } of all) expect(new Set(errors.map(e => e.name + e.says)).size, stop.id).toBe(errors.length)
  })
  it('finds an error by a word, in capitals or not', () => {
    expect(names('nullpointer')).toContain('NullPointerException')
    expect(names('405')).toContain('405 Method Not Allowed')
  })
  it('finds it by a whole line out of a log', () => {
    expect(names('java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because …')).toContain('NullPointerException')
    expect(names('2026-03-12T08:04:51.233Z ERROR 1 --- [nio-8080-exec-6] o.a.c.c.C.: Handler dispatch failed: java.lang.StackOverflowError')).toEqual(['StackOverflowError'])
    expect(names('2026-03-28T02:00:00.004+01:00 ERROR 1 --- [   scheduling-1] o.s.s.s.TaskUtils$LoggingErrorHandler : Unexpected error occurred in scheduled task')).toEqual(['Unexpected error occurred in scheduled task'])
  })
  it('finds nothing for nothing', () => {
    expect(names('')).toEqual([])
    expect(names('a')).toEqual([])
    expect(names('no such thing at all')).toEqual([])
  })
})
