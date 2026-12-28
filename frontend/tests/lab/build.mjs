// node tests/lab/build.mjs m10: grades the build of a module, solved and as it starts. START=1 shows what a beginner reads.
const [, , mod] = process.argv
const F = new URL('../../', import.meta.url)
const { default: raw } = await import(`${F}src/content/courses/design/${mod}/build.js`)
const { inLanguage } = await import(`${F}src/content/language.js`)
const engines = { java: await import(`${F}src/engine/springEngine.js`), js: await import(`${F}src/engine/nodeEngine.js`) }
const { rule } = raw
const langs = process.env.LANG1 ? [process.env.LANG1] : ['java', 'js']
for (const language of langs) {
  const build = { ...inLanguage({ ...raw, checks: [...raw.checks], kind: 'design' }, language), kind: language === 'java' ? 'spring' : 'node', language }
  const t0 = Date.now()
  const good = await engines[language].grade({ level: build, files: build.solution })
  console.log(language, good.ok ? 'SOLVED' : 'NOT SOLVED', good.tests?.length, 'checks', Date.now() - t0, 'ms', good.error ? JSON.stringify(good.error) : '')
  for (const t of good.tests ?? []) if (!t.ok) console.log('  ', t.group, t.name, ':', t.message, process.env.TRACE ? JSON.stringify(t.trace) : '')
  const start = await engines[language].grade({ level: build, files: build.adds })
  console.log(language, 'start:', start.error ? JSON.stringify(start.error) : start.tests.map(t => `${t.group} ${t.ok ? 'ok' : t.waiting ? 'waits' : 'no'}${process.env.START && !t.ok ? ' ' + t.message : ''}`).join(process.env.START ? '\n  ' : ', '))
  console.log(language, 'characters:', Object.entries(build.solution).map(([f, c]) => `${f} ${c.length}`).join(', '))
}
process.exit(0)
