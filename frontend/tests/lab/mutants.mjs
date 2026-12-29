// node tests/lab/mutants.mjs m10 list.mjs: breaks the solution of a build in small ways, and shows which check notices.
// The list exports [language, file, what to replace, by what] for each of them.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const [, , mod, list] = process.argv
process.on('unhandledRejection', () => {}) // Whoever forgets an await leaves some behind. A browser only writes them down.
const F = new URL('../../', import.meta.url)
const { default: raw } = await import(`${F}src/content/courses/design/${mod}/build.js`)
const { inLanguage } = await import(`${F}src/content/language.js`)
const { default: muts } = await import(pathToFileURL(resolve(list)))
const engines = { java: await import(`${F}src/engine/springEngine.js`), js: await import(`${F}src/engine/nodeEngine.js`) }
for (const [language, file, from, to] of muts) {
  const build = { ...inLanguage({ ...raw, checks: [...raw.checks], kind: 'design' }, language), kind: language === 'java' ? 'spring' : 'node', language }
  const code = build.solution[file]
  if (!code.includes(from)) { console.log('NOT THERE', file, from); continue }
  const out = await engines[language].grade({ level: build, files: { ...build.solution, [file]: code.replace(from, to) } })
  const bad = out.tests?.filter(t => !t.ok) ?? []
  console.log(`\n${language} ${from.slice(0, 60)} -> ${to.slice(0, 40)}: ${out.error ? JSON.stringify(out.error) : bad.length ? '' : 'NOT NOTICED'}`)
  for (const t of bad) console.log('   ', t.group, '|', t.name, '|', t.waiting ? 'waits' : t.message)
}
process.exit(0)
