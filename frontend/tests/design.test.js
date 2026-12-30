// What's special about a course in two languages, and about one that's still
// being built: how progress is kept, counted and taken home.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanProgress } from '../server/progress.js'
import { inLanguage, LANGUAGES } from '../src/content/language.js'
import { ALL_LEVELS, DAILY_POOL, LINES, lineOf } from '../src/content/lines.js'
import { loadCourse } from '../src/content/load.js'
import { listen } from '../src/engine/listen.js'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'
import { projectFor, takeHome } from '../src/export/index.js'
import { homeOf } from './exports/traffic.mjs'
import { merge } from '../src/game/merge.js'
import { STAMPS } from '../src/game/rules.js'
import { EMPTY, writeDrawing } from '../src/traffic/drawing.js'
import { courseFinished, nextStep, partFinished } from '../src/game/scores.js'

const DESIGN = lineOf('design')
const course = await loadCourse('design')
const [java, js] = LANGUAGES.map(l => id => inLanguage(course.get(id), l.id))
const builds = DESIGN.modules.flatMap(m => [java(m.build.id), js(m.build.id)])
const on = '2026-03-01'

/** The real store, with nothing saved, or with progress from before. */
async function fresh(saved) {
  const box = new Map(saved ? [['codesage.progress', JSON.stringify(saved)]] : [])
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) })
  const game = await import('../src/game/store.js')
  vi.unstubAllGlobals()
  return game
}
const passed = (s, modules) => { for (const m of modules) { s.builds[m.build.id] = { best: 80, on }; s.tests[m.test.id] = { best: 90, tries: 1, seen: [], on } } return s }

describe('the outline', () => {
  it('has twelve modules, each with a project of its own', () => {
    expect(DESIGN.modules.length).toBe(12)
    expect(DESIGN.parts.reduce((sum, p) => sum + p.size, 0)).toBe(12)
    const repos = DESIGN.modules.map(m => m.project.repo)
    expect(new Set(repos).size).toBe(repos.length)
    for (const m of DESIGN.modules) expect(m.project, m.id).toMatchObject({ name: expect.any(String), repo: expect.stringMatching(/^[a-z-]+$/), about: expect.stringMatching(/\.$/) })
  })
  it('stays out of the daily stop, which should suit everyone', () => {
    expect(DAILY_POOL.length).toBeGreaterThan(20)
    expect(DAILY_POOL.filter(l => l.line === 'design')).toEqual([])
  })
})

describe('code in two languages', () => {
  let game
  beforeEach(async () => { game = await fresh() })

  it('keeps both versions of a stop', () => {
    const [a, b] = [java('design-words'), js('design-words')]
    game.saveDraft(game.workKey(a), 'class Luggage {}')
    game.saveDraft(game.workKey(b), 'class Luggage {} // js')
    expect(game.getProgress().drafts).toEqual({ 'design-words-java': 'class Luggage {}', 'design-words-js': 'class Luggage {} // js' })
    // The other courses keep their code where it always was.
    expect(game.workKey({ id: 'node-1', line: 'node', kind: 'node' })).toBe('node-1')
  })
  it('counts stars once, whatever language they come from', () => {
    const level = ALL_LEVELS.find(l => l.id === 'design-words')
    game.finishLevel(level.id, { hints: 1, revealed: false })
    const first = game.getProgress().xp
    game.finishLevel(level.id, { hints: 0, revealed: false })
    expect(game.getProgress().xp).toBe(level.xp)
    expect(first).toBeLessThan(level.xp)
    game.finishLevel(level.id, { hints: 0, revealed: false })
    expect(game.getProgress().xp).toBe(level.xp)
    expect(Object.keys(game.getProgress().done)).toEqual([level.id])
  })
  it('has a project for every module and language', () => {
    const [a, b] = [java('design-m1-build'), js('design-m1-build')]
    expect([a, b].map(x => game.projectKey(x))).toEqual(['design-m1-java', 'design-m1-js'])
    expect(game.projectKey(DESIGN.modules[0], 'js')).toBe('design-m1-js')
    expect(game.projectKey(lineOf('spring').modules.find(m => !m.own).build)).toBe('spring')
    expect(game.projectKey(lineOf('node').modules[4].build)).toBe('node')
    // A drawing is the same in both.
    expect([java, js].map(x => game.projectKey(x('design-m6-build')))).toEqual(['design-m6', 'design-m6'])
    expect(game.workKey(js('design-jam'))).toBe('design-jam')
    game.saveFiles(game.projectKey(a), { 'Ticket.java': 'record Ticket() {}' }, 1)
    game.saveFiles(game.projectKey(b), { 'ticket.js': 'class Ticket {}' }, 1)
    game.markShown(b)
    game.published(game.projectKey(a), 'ada/station-car-park', ['README.md'])
    expect(game.projectOf('design-m1-java')).toMatchObject({ files: { 'Ticket.java': 'record Ticket() {}' }, repo: 'ada/station-car-park', shown: [] })
    expect(game.projectOf('design-m1-js')).toMatchObject({ files: { 'ticket.js': 'class Ticket {}' }, repo: null, shown: ['design-m1-build'] })
    game.restartProject('design-m1-js')
    expect(game.projectOf('design-m1-js').files).toEqual({})
    expect(game.projectOf('design-m1-java').files).not.toEqual({})
  })
  it('can save every one of them in an account', () => {
    const keys = [...new Set(builds.map(b => game.projectKey(b)))]
    for (const key of keys) game.saveFiles(key, { x: '1' }, 1)
    expect(Object.keys(cleanProgress(game.portable()).projects)).toEqual(keys)
  })
  it('remembers which languages a build works in, and pays for it once', () => {
    const [a, b] = [java('design-m1-build'), js('design-m1-build')]
    expect(game.isBuilt(a)).toBe(false)
    game.finishBuild(a, 80)
    expect([game.isBuilt(a), game.isBuilt(b)]).toEqual([true, false])
    const { coins } = game.getProgress()
    game.finishBuild(b, 70)
    expect([game.isBuilt(a), game.isBuilt(b)]).toEqual([true, true])
    expect(game.getProgress().builds['design-m1-build']).toMatchObject({ best: 80, in: ['java', 'js'] })
    expect(game.getProgress()).toMatchObject({ xp: 80, coins })
    // The builds of the other courses have one language, and don't mention it.
    const old = lineOf('node').modules[0].build
    game.finishBuild({ ...old, line: 'node' }, 90)
    expect(game.isBuilt(old)).toBe(true)
    expect(game.getProgress().builds[old.id]).not.toHaveProperty('in')
    expect(cleanProgress(game.portable())).toEqual(game.portable())
    expect(cleanProgress({ builds: { x: { best: 5, on, in: ['js', 'python', '<b>'] } } }).builds.x.in).toEqual(['js'])
  })
  it('starts in the language of the course somebody did more of, until they choose', () => {
    expect(game.languageOf()).toBe('java')
    game.finishLevel(lineOf('node').levels[0].id, { hints: 0, revealed: false })
    expect(game.languageOf()).toBe('js')
    game.setLanguage('java')
    game.finishLevel(lineOf('node').levels[1].id, { hints: 0, revealed: false })
    expect(game.languageOf()).toBe('java')
  })
})

describe('a line that is still being built', () => {
  it('can’t be finished yet, but its parts can', () => {
    const s = structuredClone(passed({ done: {}, builds: {}, tests: {} }, DESIGN.modules))
    expect(courseFinished({ ...DESIGN, soon: [{ name: 'More', modules: [] }] }, s)).toBe(false)
    expect(courseFinished(DESIGN, s)).toBe(true)
    const [part] = DESIGN.parts
    for (const p of DESIGN.parts) expect(partFinished(DESIGN, p, s)).toBe(true)
    const four = { ...DESIGN, modules: Array.from({ length: 4 }, (_, i) => ({ build: { id: `b${i}` }, test: { id: `t${i}` } })) }
    expect(partFinished(four, part, passed({ builds: {}, tests: {} }, four.modules))).toBe(true)
    expect(partFinished(four, part, passed({ builds: {}, tests: {} }, four.modules.slice(1)))).toBe(false)
  })
  it('doesn’t stand between anyone and the whole network', async () => {
    const others = LINES.filter(l => !l.soon)
    const game = await fresh()
    const s = passed(structuredClone(game.completed({})), others.flatMap(l => l.modules))
    const stamp = STAMPS.find(b => b.id === 'network')
    expect(stamp.earned(game.summary(s))).toBe(true)
    expect(game.summary(s).linesDone).toEqual(others.map(l => l.id))
    delete s.tests[others[0].modules[0].test.id]
    expect(stamp.earned(game.summary(s))).toBe(false)
  })
  it('has a next step until everything that exists is done', () => {
    const s = { done: {}, builds: {}, tests: {} }
    expect(nextStep(DESIGN, s)).toMatchObject({ id: DESIGN.levels[0].id })
    for (const l of DESIGN.levels) s.done[l.id] = { stars: 3, on }
    expect(nextStep(DESIGN, passed(s, DESIGN.modules))).toBe(null)
  })
})

describe('progress from before this course', () => {
  const OLD = { xp: 40, coins: 8, done: { 'sql-1': { stars: 3, on } }, days: [on], drafts: { 'sql-1': 'SELECT 1' }, stamps: ['first'], projects: { node: { files: { 'app.js': 'x' }, repo: null, sent: [], at: 1, shown: [] } }, tests: {}, builds: {} }
  it('loads, and keeps its stamps', async () => {
    const game = await fresh(OLD)
    expect(game.getProgress()).toMatchObject({ xp: 40, stamps: ['first'], language: null, drafts: { 'sql-1': 'SELECT 1' } })
    expect(game.projectOf('node').files).toEqual({ 'app.js': 'x' })
    expect(cleanProgress(game.portable())).toEqual(game.portable())
  })
  it('joins with a copy that knows two languages', async () => {
    const game = await fresh(OLD)
    const base = game.completed(OLD)
    const phone = { ...structuredClone(base), language: 'js', drafts: { ...base.drafts, 'design-words-js': 'a' } }
    const laptop = { ...structuredClone(base), projects: { ...base.projects, 'design-m1-java': { files: { 'Ticket.java': 'b' }, repo: null, sent: [], at: 1, shown: [] } } }
    for (const joined of [merge(base, phone, laptop), merge(base, laptop, phone)]) {
      expect(joined).toMatchObject({ language: 'js', drafts: { 'sql-1': 'SELECT 1', 'design-words-js': 'a' }, projects: { node: { files: { 'app.js': 'x' } }, 'design-m1-java': { files: { 'Ticket.java': 'b' } } } })
    }
    // The same build in Java on one device, and in JavaScript on the other.
    const built = (best, ...languages) => ({ ...structuredClone(base), builds: { 'design-m1-build': { best, on, in: languages } } })
    for (const joined of [merge(base, built(100, 'js'), built(60, 'java')), merge(base, built(60, 'java'), built(100, 'js'))]) expect(joined.builds['design-m1-build']).toEqual({ best: 100, on, in: ['java', 'js'] })
    // A copy without the field, as an older page still has it, doesn't undo the choice.
    const { language, ...older } = structuredClone(base)
    expect(merge(base, older, phone).language).toBe('js')
    expect(merge(phone, phone, { ...phone, language: 'java' }).language).toBe('java')
  })
})

describe('taking a module home', () => {
  const home = build => takeHome({ line: DESIGN, build, files: build.solution, site: 'https://codesage.example' })
  it.each(builds.filter(b => b.kind !== 'traffic' && !b.services).map(b => [b.module, b.language, b]))('%s in %s has its page, our class, tests and a drawing', (_, language, build) => {
    const files = home(build)
    const named = Object.keys(files)
    const inside = name => named.find(path => path.split('/').at(-1) === name)
    expect(files[language === 'java' ? 'src/main/resources/static/index.html' : 'public/index.html']).toBe(build.page)
    for (const f of build.home.concat(build.rule.stays ? [] : build.rule.files)) expect(inside(f.name), f.name).toBeTruthy()
    expect(named.filter(n => /Test\.java$|\.test\.js$/.test(n)).length).toBeGreaterThan(1)
    if (language === 'java') expect(named.filter(n => n.endsWith('.java')).every(n => n.includes(`/java/${build.project?.repo ?? projectFor(build).repo.replace(/\W/g, '')}/`))).toBe(true)
    const readme = files['README.md']
    expect(readme).toContain(`# ${projectFor(build).name}`)
    expect(readme).toContain('```mermaid\nclassDiagram')
    expect(readme).toMatch(/It’s the project of the module “[^”]+”, in the System design course\./)
    expect(readme).toMatch(/\| (GET|POST) \| `\/[a-z]/)
  })
  it.each(builds.filter(b => b.services).map(b => [b.module, b.language, b]))('%s in %s has a folder for each service, and one file that starts them all', (_, language, build) => {
    const files = home(build)
    const named = Object.keys(files)
    const names = Object.keys(build.ports)
    const front = names.find(n => build.ports[n] === 8080)
    expect(files[`${front}/${language === 'java' ? 'src/main/resources/static' : 'public'}/index.html`]).toBe(build.page)
    for (const [name] of Object.entries(build.solution).concat(build.home.concat(build.rule.files).map(f => [f.name]))) {
      const [service, file] = [name.split('/')[0], name.split('/').at(-1)]
      expect(named.some(n => n.startsWith(`${service}/`) && n.endsWith(`/${file}`)), name).toBe(true)
    }
    for (const n of names) {
      expect(files[`${n}/Dockerfile`], n).toContain(language === 'java' ? 'mvn -B' : 'npm install')
      expect(files['compose.yaml']).toMatch(new RegExp(`^  ${n}:\n    build: ${n}$`, 'm'))
      if (language === 'java') expect(files[`${n}/src/main/resources/application.properties`]).toContain(`server.port=\${PORT:${build.ports[n]}}`)
      else expect(files[`${n}/app.js`]).toContain(`process.env.PORT ?? ${build.ports[n]}`)
      // Every address that a service looks up is one that Docker gives it.
      for (const [, other] of named.filter(f => f.startsWith(`${n}/`)).map(f => files[f]).join('\n').matchAll(/\b([A-Z]+)_URL ?(?:\?\?|:http)/g)) expect(files['compose.yaml'], `${n} asks ${other}`).toContain(`${other}_URL: http://${other.toLowerCase()}:${build.ports[other.toLowerCase()]}`)
    }
    expect(files['databases.sql'].match(/CREATE DATABASE/g).length).toBeGreaterThan(1)
    expect(files['README.md']).toContain('```mermaid\nflowchart LR')
    if (files['compose.yaml'].includes('KAFKA')) expect(files['README.md']).toMatch(/ -\. \w+ \.-> /)
    expect(files['README.md']).toMatch(/It’s the project of the module “[^”]+”, in the System design course\./)
  })
  it('makes a design document from a drawing, with everything that the evening showed', () => {
    const build = builds.find(b => b.id === 'design-m6-build')
    const files = takeHome({ line: DESIGN, build, files: build.solution, site: 'https://codesage.example', traffic: homeOf(build, build.solution) })
    const readme = files['README.md']
    expect(JSON.parse(files['system.json'])).toEqual(JSON.parse(build.solution['system.json']))
    expect(readme).toContain('```mermaid\nflowchart LR\n  people(["People"])')
    expect(readme).toContain('| Server 1 to 5 | Machine: normal | 2,500 |')
    expect(readme).toMatch(/\| \*\*Together\*\* \|.*\*\*\$475\*\* \|/)
    expect(readme).toMatch(/\| Survives a broken server \| yes \| \d+ of 1,000 \|/)
    expect(readme).toMatch(/\| the cache \| \$45 \| .*The jam is at the database/)
    expect(files['evening.js']).toContain('  breaking(\'server\'),\n')
    expect(files['evening.js']).toContain('/** A newspaper prints one of the links. */')
    expect(files['package.json']).not.toContain('dependencies')
  })
  it('says in that document what isn’t reached yet', () => {
    const build = builds.find(b => b.id === 'design-m6-build')
    const readme = takeHome({ line: DESIGN, build, files: build.adds, site: 'https://codesage.example', traffic: homeOf(build, build.adds) })['README.md']
    expect(readme).toMatch(/\| 999 of 1,000 requests work \| \*\*not yet\*\* \| Only \d+ of 1,000 worked\. .*The jam is at the database/)
    const alone = takeHome({ line: DESIGN, build, files: { 'system.json': writeDrawing(EMPTY) }, site: 'https://codesage.example', traffic: homeOf(build, { 'system.json': writeDrawing(EMPTY) }) })
    expect(alone['README.md']).toContain('No track leads from People to a server')
    expect(alone['README.md']).not.toMatch(/undefined|NaN|Infinity|What each part is good for|--without/)
  })
  it('brings a Redis along for whoever needs one, and only for them', () => {
    const [inJava, inJs] = [java, js].map(inOne => home(inOne('design-m7-build')))
    for (const files of [inJava, inJs]) {
      expect(files['compose.yaml']).toMatch(/image: redis:8\n/)
      expect(files['README.md']).toContain('Redis')
    }
    expect(inJava['pom.xml']).toContain('spring-boot-starter-data-redis')
    expect(inJava['src/main/resources/application.properties']).toContain('spring.data.redis.timeout=300ms')
    expect(inJs['compose.yaml']).toMatch(/image: postgres[\s\S]*image: redis:8[\s\S]*\nvolumes:/)
    expect(JSON.parse(inJs['package.json']).dependencies).toMatchObject({ redis: expect.any(String), pg: expect.any(String) })
    expect(inJs['.env.example']).toContain('REDIS_URL=redis://localhost:6379')
    for (const build of [java('design-m8-build'), js('design-m9-build')]) expect(JSON.stringify(home(build))).not.toMatch(/redis/i)
  })
  it('works with half-finished code too', () => {
    const build = java('design-m1-build')
    const files = takeHome({ line: DESIGN, build, files: { ...build.adds, 'CarPark.java': 'class CarPark { oops' }, site: 'https://codesage.example' })
    expect(files['README.md']).not.toContain('mermaid')
    expect(Object.keys(files).some(n => n.endsWith('CarPark.java'))).toBe(true)
  })
})

describe('what the engines learned for it', () => {
  it('runs a plain Java program from its main method', async () => {
    const out = await spring.run({ code: 'class Main { public static void main(String[] args) { System.out.println("Tickets: " + (2 + 3)); } }' })
    expect(out.logs.map(l => l.text)).toEqual(['Tickets: 5'])
    expect(out.error).toBeFalsy()
  })
  it('shows what was printed before a program broke', async () => {
    const out = await spring.run({ code: 'class Main { public static void main(String[] args) { System.out.println("one"); throw new IllegalStateException("Out of paper"); } }' })
    expect(out.logs.map(l => l.text)).toEqual(['one'])
    expect(out.error.message).toMatch(/Out of paper/)
  })
  it('sends the files of a folder with express.static', async () => {
    const level = { page: '<h1>Hello</h1>', open: ({ load }) => load('app.js'), checks: [{ name: 'page', group: 'works', run: async ({ http, assert }) => {
      const page = await http('GET', '/')
      assert.equal(page.status, 200)
      assert.ok(String(page.body).includes('<h1>Hello</h1>'), `the page is missing: ${page.body}`)
      assert.equal((await http('GET', '/no-such-file.html')).status, 404)
      assert.equal((await http('GET', '/../app.js')).status, 404)
    } }] }
    const out = await node.grade({ level, files: { 'app.js': "const express = require('express')\nconst path = require('node:path')\nconst app = express()\napp.use(express.static(path.join(__dirname, 'public')))\nmodule.exports = app" } })
    expect(out.tests).toMatchObject([{ ok: true }])
  })
  it('fetches the course only when somebody asks for it, and again after a failure', async () => {
    const said = []
    vi.stubGlobal('self', { postMessage: m => said.push(m) })
    let tries = 0
    const engine = { grade: async ({ level }) => level.name }
    listen(engine, new Map([['a', { name: 'at hand' }]]), async () => { if (++tries === 1) throw new TypeError('offline'); return new Map([['b', { name: 'fetched' }]]) })
    const ask = async levelId => { await self.onmessage({ data: { id: levelId, action: 'grade', levelId } }); return said.at(-1) }
    expect(await ask('a')).toEqual({ id: 'a', result: 'at hand' })
    expect(tries).toBe(0)
    expect(await ask('b')).toEqual({ id: 'b', failure: 'This couldn’t be loaded. Check your connection and try again.' })
    expect(await ask('b')).toEqual({ id: 'b', result: 'fetched' })
    expect(await ask('b')).toEqual({ id: 'b', result: 'fetched' })
    expect(tries).toBe(2)
    vi.unstubAllGlobals()
  })
})
