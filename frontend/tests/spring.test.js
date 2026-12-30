// Mistakes beginners make, and the message each one should get.
// tests/spring-boot compares the engine itself with the real Spring Boot.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadCourse } from '../src/content/load.js'
import { startApp } from '../src/engine/spring/app.js'
import { STATUS } from '../src/engine/spring/names.js'
import { grade, run } from '../src/engine/springEngine.js'

const LEVELS = [...(await loadCourse('spring')).values()]

async function mistake(id, right, wrong) {
  const level = LEVELS.find(l => l.id === id)
  const code = level.solution.replace(right, wrong)
  expect(code, 'the mistake was not made').not.toBe(level.solution)
  const r = await grade({ level, code })
  expect(r.ok).toBe(false)
  return r.error ? `${r.error.message} ${r.error.hint ?? ''}` : [r.message, ...r.tests.filter(t => !t.ok).map(t => t.message)].join(' ')
}

describe('Spring error messages', () => {
  it.each([
    ['spring-2', '320);', '320)', /^Line 8: Expected ; at the end/],
    ['spring-2', '"Blossom Express"', "'Blossom Express'", /double quotes/],
    ['spring-2', '@GetMapping', '@GetMaping', /mean @GetMapping\?/],
    ['spring-2', 'String name', 'string name', /mean String\?/],
    ['spring-2', '@RestController', '', /Add @RestController/],
    ['spring-2', 'return new', 'new', /can end without returning/],
    ['spring-2', 'Train featured', 'String featured', /Train can’t be used where String/],
    ['spring-3', '@PathVariable int zones', 'int zones', /mark it @PathVariable/],
    ['spring-3', '"1"', '1', /double quotes: "1"/],
    ['spring-4', '@Service\n', '', /Add @Service above class FareService/],
    ['spring-4', 'this.fares = fares', 'fares = fares', /this\.fares = fares/],
    ['spring-4', 'this.fares = fares', 'this.fares = new FareService()', /instead of using new/],
    ['spring-4', 'fares.total(', 'fares.totl(', /mean total\?/],
    ['spring-5', 'notFound().build()', 'notFound()', /isn’t finished/],
    ['spring-6', 'ticket.from()', 'ticket.getFrom()', /called from\(\), without get/],
    ['spring-6', '@RequestBody ', '', /Mark ticket with @RequestBody/],
    ['spring-7', 'findByDelayMinGreaterThanOrderByDelayMinDesc(int', 'findByLateness(int', /No property lateness .* has: id, destination, delayMin/],
    ['spring-9', '@Transactional', '', /afterwards to be 1240, but got 940/],
  ])('%s: %s → %s', async (id, right, wrong, message) => expect(await mistake(id, right, wrong)).toMatch(message))

  it('stops a method that calls itself forever', async () => {
    expect(await mistake('spring-4', 'return zones * perZone * adults', 'return total(zones, adults)')).toMatch(/keeps calling itself/)
  })
  it('accepts other correct answers', async () => {
    const level = LEVELS.find(l => l.id === 'spring-5')
    const body = level.solution.slice(level.solution.indexOf('    Optional<Train>'), level.solution.indexOf('\n  }\n}'))
    const short = level.solution.replace(body, '    return service.find(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());')
    expect(await grade({ level, code: short })).toMatchObject({ ok: true })
  })
  it('sends the requests written in sandbox comments', async () => {
    const r = await run({ code: '@RestController class A { @GetMapping("/hi/{n}") String hi(@PathVariable String n) { System.out.println("asked"); return "Hi " + n; } }\n// GET /hi/Ada\n// GET /nope' })
    expect(r.trace.map(t => [t.status, t.reply.status ?? t.reply])).toEqual([[200, 'Hi Ada'], [404, 404]])
    expect(r.logs).toEqual([{ level: 'log', text: 'asked' }])
  })
  it('refuses a pointcut it can’t read, where real Spring would silently do nothing', () => {
    const app = text => () => startApp(`@Aspect @Component class A { @Before("${text}") void b() { } }\n@Service class S { void go() { } }`)
    expect(app('every(Call)')).toThrow(/doesn’t know every\( … \) in a pointcut/)
    expect(app('@annotation(Timed)')).toThrow(/asks for the annotation Timed, and there’s none/)
    expect(app('execution(go)')).toThrow(/can’t read “execution\(go\)”/)
    expect(app('within(S) within(S)')).toThrow(/isn’t a pointcut/)
    expect(app('within(S) && execution(* go(..))')).not.toThrow()
  })
  it('knows every status that a course writes', () => {
    const root = new URL('../src/content/courses/', import.meta.url)
    const text = readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(f, root), 'utf8')).join('\n')
    const written = new Set([...text.matchAll(/\bHttpStatus\.([A-Z_]+)/g)].map(m => m[1]))
    expect(written.size).toBeGreaterThan(5)
    expect([...written].filter(name => !STATUS[name])).toEqual([])
  })
})
