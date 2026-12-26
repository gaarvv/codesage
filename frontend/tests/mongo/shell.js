// Runs inside mongosh: waits for files with code, runs them, and writes down what came out.
/* global db, load, sleep, EJSON, quit, use */
const fs = require('fs')
const folder = process.env.ORDERS
let n = 0
while (true) {
  const file = `${folder}/${n}.js`
  if (!fs.existsSync(`${file}.ready`)) { sleep(3); if (fs.existsSync(`${folder}/stop`)) break; continue }
  globalThis.__result = undefined
  let answer
  try {
    load(file)
    const r = globalThis.__result
    answer = { value: r === undefined ? null : r, nothing: r === undefined }
  } catch (e) { answer = { error: e.message, code: e.code } }
  fs.writeFileSync(`${folder}/${n}.json.part`, EJSON.stringify(answer))
  fs.renameSync(`${folder}/${n}.json.part`, `${folder}/${n}.json`)
  n++
}
