// npm run cases: writes down again what the test cases of every lesson give and expect. Do this after
// changing a lesson; tests/cases/fresh.test.js notices if you forget.
//   npm run cases -- spring node   only these courses
//   npm run cases -- --check       writes nothing, and names the lessons that aren’t up to date
import { execFile } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FILES, textOf } from './all.js'

const check = process.argv.includes('--check')
const names = process.argv.slice(2).filter(a => a !== '--check')

if (names.length === 1) {
  const [file] = names
  const text = await textOf(file)
  const url = new URL(`../../src/content/cases/${file}.json`, import.meta.url)
  if (check) {
    const old = readFileSync(url, 'utf8').split('\n')
    const stale = text.split('\n').filter((line, i) => line !== old[i]).map(line => line.split('"')[1])
    if (stale.length || old.length !== text.split('\n').length) { console.log(`${file}: not up to date (npm run cases): ${stale.slice(0, 12).join(', ')}`); process.exitCode = 1 }
  } else writeFileSync(url, text)
  if (!process.exitCode) console.log(`${file}: ${(text.length / 1024).toFixed(0)} KB`)
} else {
  // Every course in a process of its own, all at the same time.
  await Promise.all((names.length ? names : FILES).map(file => new Promise(done => execFile(process.execPath, [fileURLToPath(import.meta.url), file, ...(check ? ['--check'] : [])], (error, out, err) => {
    process.stdout.write(out)
    if (error) { process.stdout.write(err); process.exitCode = 1 }
    done()
  }))))
}
process.exit()
