// node tests/lab/lessons.mjs m10 [part of an id]: grades every lesson of a module of system design, in both languages.
// TRACE=1 shows what the services said, START=1 what a starter is told, GAPS=1 the tiles, and LANG1=java or js only one language.
const [, , mod, only = ''] = process.argv
const F = new URL('../../', import.meta.url)
const { default: { lessons } } = await import(`${F}src/content/courses/design/${mod}/index.js`)
const { inLanguage } = await import(`${F}src/content/language.js`)
const { fillGaps, gapsFor } = await import(`${F}src/content/gaps.js`)
const { runExample } = await import(`${F}tests/courses/example.js`)
const engines = { java: await import(`${F}src/engine/springEngine.js`), js: await import(`${F}src/engine/nodeEngine.js`) }
let bad = 0
const say = (...a) => { bad++; console.log(...a) }
const show = r => r.error ? JSON.stringify(r.error) : r.tests.filter(t => !t.ok).map(t => `${t.name}: ${t.message}${process.env.TRACE ? '\n' + JSON.stringify(t.trace) + '\n' + JSON.stringify(t.talk) : ''}`).join('\n    ')
for (const [id, raw] of Object.entries(lessons)) {
  if (!id.includes(only) || ['traffic', 'interview', 'sql'].includes(raw.kind)) continue
  for (const language of ['java', 'js']) {
    if (process.env.LANG1 && process.env.LANG1 !== language) continue
    const engine = engines[language]
    const level = { ...inLanguage({ ...raw, kind: 'design' }, language), kind: language === 'java' ? 'spring' : 'node', language, id }
    const head = `${id} ${language}`
    const good = await engine.grade({ level, code: level.solution })
    if (!good.ok) say(head, 'SOLUTION FAILS\n   ', show(good))
    const start = await engine.grade({ level, code: level.starter })
    if (start.ok) say(head, 'STARTER PASSES')
    if (process.env.START) console.log(head, 'starter:', show(start))
    const gaps = gapsFor(level)
    if (gaps.gaps < 3 || gaps.gaps > 12) say(head, 'gaps', gaps.gaps)
    const code = fillGaps(gaps, gaps.tiles.slice(0, gaps.gaps).map((_, i) => i))
    if (code !== level.solution.trimEnd() && !(await engine.grade({ level, code })).ok) say(head, 'TILES FAIL\n', code)
    if ((await engine.grade({ level, code: fillGaps(gaps, {}) })).ok) say(head, 'EMPTY GAPS PASS')
    if (process.env.GAPS) console.log(head, gaps.gaps, gaps.tiles)
    for (const tile of gaps.tiles) if (!/[\p{L}\d'=<>+*/&|%?-]|\[\]/u.test(tile)) say(head, 'odd tile', tile)
    try {
      const { logs, error } = level.exampleIn ? await runExample(level) : await engine.run({ code: level.example, level: { ...level, given: undefined } })
      if (error || !logs.length) say(head, 'EXAMPLE', JSON.stringify(error))
      else console.log(head, 'example:', logs.map(l => l.text ?? l).join(' | '))
    } catch (e) { say(head, 'EXAMPLE', e.message) }
    for (const f of level.visual.frames) { if (f.say.length >= 150) say(head, 'long', f.say); if (level.visual.kind !== 'traffic' && !f.on.length) say(head, 'no lines for', f.say) }
  }
}
console.log(bad ? `${bad} things to look at` : 'all fine')
process.exit(0)
