// The course diary: what goes in, and what comes out for GitHub. That its tests pass in real Java
// is checked by npm run check:exports -- spring-diary.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { lineOf } from '../src/content/lines.js'
import { loadCourse } from '../src/content/load.js'
import { grade } from '../src/engine/springEngine.js'
import { diaryProject, folderOf } from '../src/export/diary.js'
import { cleanProgress, PATH } from '../server/progress.js'
import { diaryOf } from './exports/diary.mjs'

const SPRING = lineOf('spring')
const course = await loadCourse('spring')
const TODAY = '2026-03-01'
let files
beforeAll(async () => { files = diaryProject({ line: SPRING, course, ...await diaryOf(SPRING, course, SPRING.modules.slice(0, 3)), site: 'https://codesage.example', today: TODAY }) })
const find = end => Object.entries(files).find(([path]) => path.endsWith(end))?.[1]

describe('what goes into the diary', () => {
  let game
  beforeEach(async () => { game = await import('../src/game/store.js'); game.resetProgress() })
  it('keeps every right answer, the latest of each task', () => {
    game.keepAnswers(SPRING, { 'spring-m1-t1': 'class Library {}', 'spring-m1-t3': 'record Platform() {}' })
    game.keepAnswers(SPRING, { 'spring-m1-t1': 'class Library { }' })
    expect(game.answersOf(SPRING)).toEqual({ 'spring-m1-t1': 'class Library { }', 'spring-m1-t3': 'record Platform() {}' })
  })
  it('is only for courses that have one', () => {
    game.keepAnswers(lineOf('node'), { 'node-m1-t1': 'x' })
    expect(game.getProgress().projects).toEqual({})
  })
  it('is saved with the account', () => {
    game.keepAnswers(SPRING, { 'spring-m1-t1': 'class Library {}' })
    game.published(game.diaryKey(SPRING), 'ada/spring-boot-diary', ['pom.xml'])
    expect(cleanProgress(game.portable()).projects['spring-diary']).toMatchObject({ files: { 'spring-m1-t1.java': 'class Library {}' }, repo: 'ada/spring-boot-diary' })
  })
})

describe('the repository', () => {
  it('has paths that may go to GitHub', () => {
    for (const path of Object.keys(files)) expect(path.length <= 160 && PATH.test(path), path).toBe(true)
  })
  it('names only modules that somebody has begun', () => {
    const folders = SPRING.modules.map(folderOf)
    expect(folders.filter(f => files[`${f}/README.md`])).toEqual(folders.slice(0, 3))
    expect([...files['pom.xml'].matchAll(/<module>(.*)<\/module>/g)].map(m => m[1])).toEqual(folders.slice(0, 3))
  })
  it('puts an answer into a package of its own, with a test that asks it', () => {
    expect(find('main/java/latefee/Library.java')).toMatch(/^package latefee;/)
    const test = find('test/java/latefee/LateFeeTest.java')
    expect(test).toContain('@DisplayName("7 days is free")\n  void with7DaysIsFree()')
    expect(test).toContain('client.get().uri("/fee?days=12")\n        .exchange()\n        .expectStatus().isEqualTo(200)\n        .expectBody(Integer.class).isEqualTo(10);')
    expect(test).not.toContain('@DirtiesContext')
  })
  it('starts the app again for each test where a request changes something', () => {
    expect(find('test/java/acounter/ACounterTest.java')).toContain('@DirtiesContext(classMode = ClassMode.BEFORE_EACH_TEST_METHOD)')
  })
  it('tells of scores, projects, takeaways and errors', () => {
    expect(files['README.md']).toContain('| 100 | 100 | Lantern: [ada/lantern-search](https://github.com/ada/lantern-search) |')
    expect(find('objects-that-work-together/README.md')).toContain('- **Enums.** ')
    expect(files['ERRORS.md']).toContain('### NullPointerException')
  })
  it('leaves out what’s different every time', () => {
    const task = { id: 'x', module: 'spring-m1', kind: 'spring', name: 'Tokens', task: 'Make one.', tests: [] }
    const trace = (token, more) => [{ name: 'A token', ok: true, trace: [{ method: 'POST', url: '/tokens', status: 200, reply: { token, user: 'ada', day: TODAY, ...more } }] }]
    const made = diaryProject({ line: SPRING, course, progress: { done: {}, tests: {}, builds: {} }, answers: [{ task, code: 'class Tokens {}', tests: trace('abc'), again: trace('xyz') }], site: '', today: TODAY })
    const test = Object.entries(made).find(([p]) => p.endsWith('TokensTest.java'))[1]
    expect(test).toContain('"user": "ada"')
    expect(test).not.toMatch(/abc|"day"/)
  })
  it('sends a text exactly as it was, letter by letter', () => {
    const task = { id: 'x', module: 'spring-m1', kind: 'spring', name: 'Seals', task: 'Check them.', tests: [] }
    const tests = [{ name: 'A seal', ok: true, trace: [{ method: 'POST', url: '/seals', body: 'Zürich, "12"', headers: { 'Content-Type': 'text/plain' }, status: 200, reply: 'fine' }] }]
    const made = diaryProject({ line: SPRING, course, progress: { done: {}, tests: {}, builds: {} }, answers: [{ task, code: 'class Seals {}', tests, again: tests }], site: '', today: TODAY })
    const test = Object.entries(made).find(([p]) => p.endsWith('SealsTest.java'))[1]
    expect(test).toContain(`.contentType(MediaType.parseMediaType("text/plain;charset=UTF-8"))\n        .body("Zürich, \\"12\\"")`)
  })
  it('writes a double as Java does', async () => {
    const code = 'record Score(double average, int stars) {} @RestController class Scores { @GetMapping("/scores") List<Score> all() { return List.of(new Score(5, 5), new Score(4.5, 4)); } @GetMapping("/best") double best() { return 5; } }'
    const task = { id: 'x', module: 'spring-m1', kind: 'spring', name: 'Scores', task: 'Show them.', solution: code, tests: [{ name: 'All', run: t => { t.request('GET', '/scores'); t.request('GET', '/best') } }] }
    const { tests } = await grade({ level: task, code })
    const made = diaryProject({ line: SPRING, course, progress: { done: {}, tests: {}, builds: {} }, answers: [{ task, code, tests, again: tests }], site: '', today: TODAY })
    const test = Object.entries(made).find(([p]) => p.endsWith('ScoresTest.java'))[1]
    expect(test).toContain('"average": 5.0,')
    expect(test).toContain('"stars": 5')
    expect(test).toContain('"average": 4.5,')
    expect(test).toContain('.expectBody(Double.class).isEqualTo(5.0)')
  })
})
