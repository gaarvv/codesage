// While writing the Spring course: node tests/lab/spring.mjs spring-search spring-text …
// Shows which test cases a solution fails, and how long it takes.
import { loadCourse } from '../../src/content/load.js'
import { grade } from '../../src/engine/springEngine.js'

const course = await loadCourse('spring')
for (const id of process.argv.slice(2)) {
  for (const item of [...course.values()].filter(x => x.id === id || (x.module === id && !x.questions))) {
    const began = performance.now()
    const r = await grade(item.checks ? { level: item, files: item.solution } : { level: item, code: item.solution })
    console.log(`${r.ok ? '✓' : '✗'} ${item.id} (${Math.round(performance.now() - began)} ms)`)
    if (r.error) console.log('   ', JSON.stringify(r.error).slice(0, 600))
    for (const t of r.tests ?? []) if (!t.ok) console.log(`   ✗ ${t.name}: ${t.message}${t.sides ? `\n      wanted ${t.sides.expected}\n      got    ${t.sides.got}` : ''}`)
    for (const l of (r.logs ?? []).slice(0, process.env.LOGS ? 200 : 0)) console.log('   |', l.text ?? JSON.stringify(l))
  }
}
