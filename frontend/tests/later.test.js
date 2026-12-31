// A build page stays open for hours. Its checks must still be fair then, so nothing in them may
// depend on the moment at which the page was opened.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as spring from '../src/engine/springEngine.js'
import { loadCourse } from '../src/content/load.js'

const course = await loadCourse('spring')
const builds = [...course].filter(([, level]) => level.steps && level.solution).map(([id]) => id)

describe('the page has been open since yesterday', () => {
  beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 26 * 3_600_000, shouldAdvanceTime: true }) })
  afterAll(() => { vi.useRealTimers() })
  it.each(builds)('%s still accepts its solution', async id => {
    const result = await spring.grade({ level: course.get(id), files: course.get(id).solution })
    expect(result.tests.filter(t => !t.ok).map(t => `${t.name}: ${t.message}`)).toEqual([])
  })
})
