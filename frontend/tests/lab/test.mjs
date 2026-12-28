// node tests/lab/test.mjs m10: grades the tasks of a module's test. START=1 shows what a beginner reads.
const [, , mod] = process.argv
const F = new URL('../../', import.meta.url)
const { default: raw } = await import(`${F}src/content/courses/design/${mod}/test.js`)
const { inLanguage } = await import(`${F}src/content/language.js`)
const engines = { java: await import(`${F}src/engine/springEngine.js`), js: await import(`${F}src/engine/nodeEngine.js`) }
let bad = 0
for (const q of raw.questions) if (q.options.length !== 4 || !q.why) { bad++; console.log('question', q.question) }
for (const task of raw.tasks) for (const language of ['java', 'js']) {
  if (['sql', 'traffic'].includes(task.kind)) continue
  const level = { ...inLanguage({ ...task, kind: 'design' }, language), kind: language === 'java' ? 'spring' : 'node', language }
  const good = await engines[language].grade({ level, code: level.solution })
  if (!good.ok) { bad++; console.log(task.name, language, 'SOLUTION FAILS', good.error ? JSON.stringify(good.error) : good.tests.filter(t => !t.ok).map(t => `${t.name}: ${t.message}`).join('\n   ')) }
  const start = await engines[language].grade({ level, code: level.starter })
  if (start.ok) { bad++; console.log(task.name, language, 'STARTER PASSES') }
  if (process.env.START) console.log(task.name, language, start.error ? JSON.stringify(start.error) : start.tests.map(t => t.ok ? 'ok' : t.message).join('\n   '))
}
console.log(raw.questions.length, 'questions', raw.tasks.length, 'tasks', bad ? `${bad} BAD` : 'all fine')
process.exit(0)
