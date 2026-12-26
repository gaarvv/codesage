// Checks the browser's MongoDB against the real thing.
//
//   npm run check:mongo                  (needs MongoDB's server: `mongod`, or MONGOD=/path/to/mongod)
//   npm run check:mongo -- mongo-m3      only one module, stop, build or task
//   npm run check:mongo -- probes        only the pieces of code in probes.mjs (SHOW=1 prints all errors)
//   SAVE=1 npm run check:mongo -- probes  also keeps the real answers, for tests/mongo.test.js
//
// 1. Every solution must give the same answer in the real shell (mongosh).
// 2. The checks of every build must pass with the real driver and database.
// 3. For the pieces of code in probes.mjs, both must give the same answer, or both refuse.
import { writeFileSync } from 'node:fs'
import { joinCourse } from '../../src/content/course.js'
import { mongo } from '../../src/content/courses/mongo/index.js'
import { dataOf, grade, helpers, run, shellHelpers } from '../../src/engine/mongoEngine.js'
import { driver } from '../../src/engine/mongo/driver.js'
import { createStore } from '../../src/engine/mongo/store.js'
import { startProgram } from '../../src/engine/node/program.js'
import { openReal, plain } from './real.mjs'
import { DATA, DRIVER_PROBES, PROBES } from './probes.mjs'

const only = process.argv.slice(2)
const wanted = x => !only.length || only.some(o => x.id === o || x.module === o)
const answers = {}
let total = 0
let bad = 0
const report = (what, ok, detail) => { total++; if (!ok) { bad++; console.log(`✗ ${what}\n    ${detail}`) } }
const text = v => JSON.stringify(plain(v))
/** Without a sort, any order is right. */
const loose = v => (Array.isArray(v) ? JSON.stringify(v.map(text).sort()) : text(v))
/** An upsert takes fields from its filter. In which order depends on when the real server was started. */
const byName = v => (Array.isArray(v) ? v.map(byName) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, byName(x)])) : v)

const real = await openReal()
try {
  if (!only.length || only.includes('probes')) for (const work of DRIVER_PROBES) {
    const data = dataOf({ data: DATA })
    const outcome = async db => { try { return { value: await work(db) } } catch (e) { return { error: `${e.name}: ${e.message}` } } }
    const mine = await outcome(driver(createStore(data)))
    const theirs = await outcome(await real.reset('app', data))
    answers[work] = theirs.error ? null : text(theirs.value)
    const same = mine.error || theirs.error ? Boolean(mine.error) === Boolean(theirs.error) : text(mine.value) === text(theirs.value)
    report(String(work), same, `real: ${theirs.error ?? text(theirs.value)}\n    ours: ${mine.error ?? text(mine.value)}`)
    if (process.env.SHOW && mine.error) console.log(`${work}\n    real: ${theirs.error}\n    ours: ${mine.error}`)
  }
  if (!only.length || only.includes('probes')) for (const code of PROBES) {
    await real.reset('app', dataOf({ data: DATA }))
    const mine = await run({ code, level: { data: DATA } })
    let theirs
    try { theirs = { docs: await real.run(code) } } catch (e) { theirs = { error: e.message } }
    answers[code] = theirs.error ? null : text(theirs.docs)
    const same = mine.error || theirs.error ? Boolean(mine.error) === Boolean(theirs.error) : text(mine.docs) === text(theirs.docs)
    report(code, same, `real: ${theirs.error ? `refused: ${theirs.error}` : text(theirs.docs)}\n    ours: ${mine.error ? `refused: ${mine.error.message}` : text(mine.docs)}`)
    if (process.env.SHOW && mine.error) console.log(`${code}\n    real: ${theirs.error}\n    ours: ${mine.error.message}`)
  }
  if (process.env.SAVE) writeFileSync(new URL('answers.json', import.meta.url), `${JSON.stringify(answers, null, 1)}\n`)

  for (const item of joinCourse('mongo', mongo).values()) {
    if (!wanted(item) || item.questions) continue
    if (item.checks || item.file) {
      const files = { ...Object.fromEntries((item.given ?? []).map(f => [f.name, f.code])), ...(item.checks ? item.solution : { [item.file]: item.solution }) }
      for (const check of (item.checks ?? item.tests).filter(c => !c.look && !c.hereOnly)) {
        const db = await real.reset('app', dataOf(item, check.data))
        const program = startProgram(files, { modules: { mongodb: () => real.driver } })
        const asked = async work => {
          const list = []
          const note = e => { if (!['endSessions', 'ping', 'hello', 'getMore'].includes(e.commandName)) list.push({ op: e.commandName, collection: e.command[e.commandName] }) }
          real.client.on('commandStarted', note)
          try { await work() } finally { real.client.off('commandStarted', note) }
          return list
        }
        try { await check.run({ ...helpers({ program, db }), asked, real: true }); report(`${item.id}: ${check.name}`, true) } catch (e) { report(`${item.id}: ${check.name}`, false, e.message) } finally { program.stop() }
      }
      continue
    }
    if (item.tests) {
      for (const test of item.tests.filter(c => !c.look && !c.hereOnly)) {
        await real.reset('app', dataOf(item, test.data))
        try {
          if (item.setup) await real.run(item.setup)
          const returned = plain(await real.run(item.solution))
          await test.run(shellHelpers({ code: item.solution, returned, run: async source => plain(await real.run(source)) }))
          report(`${item.id}: ${test.name}`, true)
        } catch (e) { report(`${item.id}: ${test.name}`, false, e.message) }
      }
      continue
    }
    for (const change of [null, ...(item.also ?? [])]) {
      await real.reset('app', dataOf(item, change))
      let theirs
      try {
        if (item.setup) await real.run(item.setup)
        theirs = await real.run(item.solution)
        if (item.verify) theirs = await real.run(item.verify)
      } catch (e) { report(item.id, false, `real MongoDB refused it: ${e.message}`); continue }
      const mine = (await grade({ level: change ? { ...item, data: { ...(typeof item.data === 'function' ? item.data() : item.data), ...change }, also: undefined } : item, code: item.solution })).docs
      const inOrder = item.ordered ? text : loose
      const as = /upsert/.test(item.solution) ? v => inOrder(byName(plain(v))) : inOrder
      report(`${item.id}${change ? ' (other data)' : ''}`, as(mine) === as(theirs), `real: ${text(theirs)}\n    ours: ${text(mine)}`)
    }
    if (item.example && !item.exampleOnly) {
      await real.reset('app', dataOf(item))
      let theirs
      try { if (item.setup) await real.run(item.setup); theirs = await real.run(item.example) } catch (e) { report(`${item.id}, example`, false, `real MongoDB refused it: ${e.message}`); continue }
      const mine = await run({ code: item.example, level: item })
      report(`${item.id}, example`, loose(mine.docs) === loose(theirs), `real: ${text(theirs)}\n    ours: ${mine.error?.message ?? text(mine.docs)}`)
    }
  }
} finally { await real.stop() }
console.log(bad ? `\n${bad} of ${total} differ from real MongoDB.` : `✓ ${total} answers are the same in real MongoDB.`)
process.exit(bad ? 1 : 0)
