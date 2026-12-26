// The browser's MongoDB must answer like the real one. mongo/answers.json holds
// what a real server said: SAVE=1 npm run check:mongo -- probes writes it.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { driver } from '../src/engine/mongo/driver.js'
import { createStore } from '../src/engine/mongo/store.js'
import { dataOf, run } from '../src/engine/mongoEngine.js'
import { DATA, DRIVER_PROBES, PROBES } from './mongo/probes.mjs'
import { plain } from './mongo/real.mjs'

const answers = JSON.parse(readFileSync(new URL('./mongo/answers.json', import.meta.url), 'utf8'))
const text = v => JSON.stringify(plain(v))
const REFUSED = null

describe('MongoDB in the browser', () => {
  it('has a real answer for every probe', () => {
    expect(Object.keys(answers).sort()).toEqual([...DRIVER_PROBES.map(String), ...PROBES].sort())
  })
  it('answers like the real shell', async () => {
    const wrong = []
    for (const code of PROBES) {
      const { error, docs } = await run({ code, level: { data: DATA } })
      const mine = error ? REFUSED : text(docs)
      if (mine !== answers[code]) wrong.push({ code, real: answers[code], mine, error: error?.message })
    }
    expect(wrong).toEqual([])
  })
  it('answers like the real driver', async () => {
    const wrong = []
    for (const work of DRIVER_PROBES) {
      let mine
      try { mine = text(await work(driver(createStore(dataOf({ data: DATA }))))) } catch { mine = REFUSED }
      if (mine !== answers[work]) wrong.push({ work: String(work), real: answers[work], mine })
    }
    expect(wrong).toEqual([])
  })
  it('starts every run from the same data', async () => {
    const level = { data: DATA }
    await run({ code: 'db.passengers.deleteMany({})', level })
    expect((await run({ code: 'db.passengers.find()', level })).docs.length).toBeGreaterThan(0)
  })
})
