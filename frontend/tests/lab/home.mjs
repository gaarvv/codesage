// node tests/lab/home.mjs m10 folder: writes the take-home project of a module in both languages.
// With UP=java or UP=js, a project of several services is started with Docker as well. TIMES=1 shows how long each step took.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { inLanguage } from '../../src/content/language.js'
import { LINES } from '../../src/content/lines.js'
import { loadCourse } from '../../src/content/load.js'
import { takeHome } from '../../src/export/index.js'
import { startCompose } from '../exports/compose.mjs'

const [, , mod, root] = process.argv
const line = LINES.find(l => l.id === 'design')
const course = await loadCourse('design')
const m = line.modules.find(x => x.id === `design-${mod}`)
for (const language of ['java', 'js']) {
  const build = inLanguage(course.get(m.build.id), language)
  const files = takeHome({ line, build, files: build.solution, site: 'https://codesage.example' })
  for (const [path, text] of Object.entries(files)) {
    const to = join(root, language, path)
    mkdirSync(dirname(to), { recursive: true })
    writeFileSync(to, text)
  }
  if (process.env.UP === language) try {
    console.log(language, await startCompose(join(root, language), `${mod}-${language}`, build.live))
  } catch (e) {
    console.log(language, 'FAILED', e.message)
    process.exitCode = 1
  }
}
