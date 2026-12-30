import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FILES } from './all.js'

// What the page says about the test cases is what the tests really do. This runs without vitest,
// which would change the text of functions, and a call like remember(async key => …) shows it.
const check = (file, zone) => new Promise(done => execFile(process.execPath, [fileURLToPath(new URL('./write.mjs', import.meta.url)), file, '--check'], { env: { ...process.env, TZ: zone } }, (error, out, err) => done(error ? out + err : '')))

describe.concurrent.each(FILES)('the test cases of %s', file => {
  it('are what the solutions give now, wherever you are', { timeout: 90_000 }, async () => {
    expect(await check(file, file.length % 2 ? 'Asia/Kolkata' : 'America/New_York')).toBe('')
  })
  it('all show an output', () => {
    const cases = JSON.parse(readFileSync(new URL(`../../src/content/cases/${file}.json`, import.meta.url)))
    const bare = Object.entries(cases).filter(([, all]) => !all.some(c => c.rows || c.docs || c.suite || c.also || c.steps?.some(s => s.out !== undefined || s.rows)))
    expect(bare.map(([id]) => id)).toEqual([])
  })
})
