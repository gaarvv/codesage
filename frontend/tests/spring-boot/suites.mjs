// Compares how tests end in real JUnit and in ours: the same tests, with the same words.
import { startApp } from '../../src/engine/spring/app.js'

/** The words of a failing test, without what's never the same: lines, numbers of objects, packages, and the way the exception took. */
const worded = text => text
  .replace(/\btests\d+\./g, '').replace(/@[0-9a-f]+\b/g, '@…').replace(/-> at .*/g, '-> at …').replace(/\[\w+Configuration@\S* testClass = (\w+).*/, '[$1]')
  .replace(/^\s+(at |\.\.\. \d+ more|Suppressed: ).*\n?/gm, '').replace(/^at .*\n?/gm, '').replace(/^Caused by: .*\n?/gm, '').replace(/\s+\.\.\.\(\d+ remaining lines[^)]*\)/g, '')
  .replace(/\s+$/gm, '').replace(/\n+/g, '\n').replace(/\n"$/gm, '"').trim()
const inOrder = list => list.sort((a, b) => (a.join() < b.join() ? -1 : 1))

/** What the command `tests` of Host.java answered, as [test, how it ended, its words]. */
export const realResults = said => inOrder(said.slice(6).split('\u0002').filter(Boolean).map(one => {
  const [home, name, state, why = ''] = one.split('\u0001')
  const whole = why.replaceAll('\u0003', '\n')
  return [`${home} ${name}`, { SUCCESSFUL: 'passes', FAILED: 'fails' }[state] ?? 'is skipped', state === 'FAILED' ? worded(whole) : '', whole.match(/^Caused by: .*/gm)?.at(-1) ?? '']
}))
const ourResults = code => inOrder(startApp(code.replaceAll('org.springframework.http.', '')).runTests().map(r => [`${r.home} ${r.title ?? r.name}`, r.skipped ? 'is skipped' : r.ok ? 'passes' : 'fails', r.ok || r.skipped ? '' : worded(`${r.error.obj.cls.name}: ${r.error.obj.message ?? null}`)]))

/** Says what isn't the same. Tests in `loose` only have to end the same way. */
export function differences({ code, loose = [] }, real) {
  let left
  try { left = ourResults(code) } catch (e) { return [`ours doesn’t start: ${e.message}`] }
  const inside = text => text.replaceAll('\n', '\n          ')
  const out = []
  for (const one of real) {
    const at = left.findIndex(o => o[0] === one[0] && o[1] === one[1] && (o[2] === one[2] || loose.some(l => one[0].endsWith(` ${l}()`))))
    if (at >= 0) { left.splice(at, 1); continue }
    const mine = left.findIndex(o => o[0] === one[0])
    const other = mine >= 0 ? left.splice(mine, 1)[0] : ['', 'isn’t there', '']
    out.push(`${one[0]}\n    real: ${one[1]} ${inside(one[2])}${one[3] && `\n          ${one[3]}`}\n    ours: ${other[1]} ${inside(other[2])}`)
  }
  return [...out, ...left.map(([name]) => `only ours has ${name}`)]
}
