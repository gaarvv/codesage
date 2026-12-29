// Scores, projects and what learners take home.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'
import { cleanProgress } from '../server/progress.js'
import { inLanguage, LANGUAGES } from '../src/content/language.js'
import { LINES } from '../src/content/lines.js'
import { loadCourse } from '../src/content/load.js'
import { readRepo } from '../src/export/github.js'
import { projectFor, takeHome } from '../src/export/index.js'
import { homeOf } from './exports/traffic.mjs'
import { zip } from '../src/export/zip.js'
import { merge } from '../src/game/merge.js'
import { openBuild } from '../src/game/project.js'
import { shuffle } from '../src/game/rules.js'
import { courseFinished, courseScore, draw, moduleState, nextStep, PASS, scoreBuild, scoreTest, solved, suggest } from '../src/game/scores.js'
import { completed, projectKey } from '../src/game/store.js'

const courses = new Map(await Promise.all(LINES.map(async l => [l.id, await loadCourse(l.id)])))
/** Every build, and those of system design in both languages. */
const builds = LINES.flatMap(line => line.modules.flatMap(m => (line.languages ? LANGUAGES.map(l => l.id) : [null]).map(language => ({ line, m, build: inLanguage(courses.get(line.id).get(m.build.id), language) }))))
const SPRING = LINES.find(l => l.id === 'spring')
const ALL = SPRING.modules.length
const on = '2026-03-01'
const start = () => structuredClone(completed({}))
const START = start()
/** Progress after some modules of a line. */
const played = (line, modules, { build = 80, test = 90 } = {}) => {
  const s = start()
  for (const m of line.modules.slice(0, modules)) {
    for (const l of m.levels) s.done[l.id] = { stars: 3, on }
    if (build !== null) s.builds[m.build.id] = { best: build, on }
    if (test !== null) s.tests[m.test.id] = { best: test, tries: 1, seen: [], on }
  }
  return s
}

describe('scoring', () => {
  const checks = (...groups) => groups.flatMap(([group, right, all]) => Array.from({ length: all }, (_, i) => ({ group, ok: i < right })))
  it('counts a build in three parts, and only passes what works', () => {
    expect(scoreBuild(checks(['works', 3, 3], ['careful', 2, 2], ['tidy', 3, 3]))).toMatchObject({ score: 100, passed: true })
    expect(scoreBuild(checks(['works', 3, 3], ['careful', 1, 2], ['tidy', 0, 3]))).toMatchObject({ score: 73, passed: true, parts: [{ got: 60, of: 60 }, { got: 13, of: 25 }, { got: 0, of: 15 }] })
    expect(scoreBuild(checks(['works', 2, 3], ['careful', 2, 2], ['tidy', 3, 3]))).toMatchObject({ score: 80, passed: false })
    expect(scoreBuild(checks(['works', 1, 1], ['tidy', 1, 1])).score).toBe(100)
    expect(scoreBuild([])).toMatchObject({ score: 0, passed: false })
  })
  it('counts a test in questions and code', () => {
    expect(scoreTest(5, [1, 1])).toBe(100)
    expect(scoreTest(5, [1, 0])).toBe(PASS)
    expect(scoreTest(5, [0, 0])).toBeLessThan(PASS)
    expect(solved({ ok: false, tests: [{ ok: true }, { ok: false }] })).toBe(0.5)
    // Every check may pass while the rest of the answer is wrong. That isn't full marks.
    expect(solved({ ok: false, tests: [{ ok: true }] })).toBeLessThan(1)
    for (const nothing of [null, { failure: 'Too slow' }, { ok: false, error: { message: 'x' } }]) expect(solved(nothing)).toBe(0)
  })
  it('asks what a learner hasn’t seen before', () => {
    const pool = Array.from({ length: 11 }, (_, i) => ({ id: `q${i}` }))
    const first = draw(pool, 5, [], shuffle).map(q => q.id)
    const second = draw(pool, 5, first, shuffle).map(q => q.id)
    expect(new Set([...first, ...second]).size).toBe(10)
    const third = draw(pool, 5, [...first, ...second], shuffle).map(q => q.id)
    expect(new Set(third).size).toBe(5)
    expect(third).toContain(pool.map(q => q.id).find(id => ![...first, ...second].includes(id)))
  })
  it('has enough questions and tasks for two different tests', () => {
    for (const { line, m } of builds) {
      const { questions, tasks } = courses.get(line.id).get(m.test.id)
      expect(questions.length, m.id).toBeGreaterThanOrEqual(10)
      expect(tasks.length, m.id).toBeGreaterThanOrEqual(4)
    }
  })
})

describe('the way through a course', () => {
  it('goes from the lessons to the build, the test and the next module', () => {
    const [first, second] = SPRING.modules
    expect(nextStep(SPRING, START)).toMatchObject({ type: 'stop', id: first.levels[0].id })
    expect(nextStep(SPRING, played(SPRING, 1, { build: null, test: null }))).toMatchObject({ type: 'build', id: first.build.id })
    expect(nextStep(SPRING, played(SPRING, 1, { test: null }))).toMatchObject({ type: 'test', id: first.test.id })
    expect(nextStep(SPRING, played(SPRING, 1, { test: PASS - 1 }))).toMatchObject({ type: 'test', id: first.test.id })
    expect(nextStep(SPRING, played(SPRING, 1))).toMatchObject({ type: 'stop', id: second.levels[0].id })
    expect(nextStep(SPRING, played(SPRING, ALL))).toBe(null)
    // Whoever passed the test without the build is reminded of it at the end.
    expect(nextStep(SPRING, played(SPRING, ALL, { build: null }))).toMatchObject({ type: 'build', id: first.build.id })
    expect(suggest(played(SPRING, 1))).toMatchObject({ line: 'spring' })
    expect(suggest(START)).toMatchObject({ line: LINES[0].id })
  })
  it('opens a module after the test before it, and never closes one', () => {
    const open = s => SPRING.modules.map(m => moduleState(SPRING, m, s).open)
    expect(open(START)).toEqual([true, ...Array(ALL - 1).fill(false)])
    expect(open(played(SPRING, 1, { test: PASS - 1 }))[1]).toBe(false)
    expect(open(played(SPRING, 1))[1]).toBe(true)
    // From before there were modules: they've played stops here and there.
    const old = completed({ done: { [SPRING.modules[4].levels.at(-1).id]: { stars: 2, on } } })
    expect(open(old)).toEqual(SPRING.modules.map((_, i) => i === 0 || i === 4))
  })
  it('scores a course by its builds and tests, over all modules', () => {
    expect(courseScore(SPRING, START)).toBe(0)
    expect(courseScore(SPRING, played(SPRING, ALL, { build: 100, test: 100 }))).toBe(100)
    expect(courseScore(SPRING, played(SPRING, 4, { build: 100, test: 100 }))).toBe(Math.round(400 / ALL))
    expect(courseScore(SPRING, played(SPRING, ALL, { build: 100, test: null }))).toBe(50)
    expect(courseFinished(SPRING, played(SPRING, ALL))).toBe(true)
    expect(courseFinished(SPRING, played(SPRING, ALL, { build: null }))).toBe(false)
  })
})

describe('the project', () => {
  it('grows from build to build', () => {
    for (const { build, line, m } of builds) {
      const before = !m.own && builds.find(b => b.line === line && !b.m.own && b.build.number === build.number - 1)
      const mine = { ...before?.build?.solution, 'mine.txt': 'my own file' }
      const { files, practice } = openBuild(build, { files: before ? mine : {}, at: before ? build.number - 1 : 0 })
      expect(practice).toBe(null)
      if (before) expect(files).toMatchObject(mine)
      for (const name of Object.keys(build.adds ?? {})) expect(files, build.id).toHaveProperty([name])
      // Every file of the answer is there to begin with, so nobody has to guess a name.
      expect(Object.keys(build.solution).filter(name => !(name in files)), build.id).toEqual([])
    }
  })
  it('stays as it is when an old build is practised, or one is skipped', () => {
    const [one, two, three] = builds.filter(b => b.line.id === 'node').map(b => b.build)
    const mine = { 'trips.js': 'const trips = []' }
    expect(openBuild(two, { files: mine, at: 2 })).toEqual({ files: mine, practice: null })
    expect(openBuild(one, { files: mine, at: 2 }).practice).toBe('later')
    expect(openBuild(three, { files: mine, at: 1 }).practice).toBe('gap')
    expect(openBuild(three, { files: {}, at: 0 }).practice).toBe(null)
    expect(openBuild(three, { files: {}, at: 0 }).files).toMatchObject(two.solution)
  })
  it('survives being saved in an account', () => {
    for (const { line, build, m } of builds) {
      const repo = { repo: 'ada/ticket-office', sent: Object.keys(takeHome({ line, build, files: build.solution, site: 'https://x.example', traffic: homeOf(build, build.solution) })) }
      const s = { ...played(line, m.number), projects: { [projectKey(build)]: { files: build.solution, ...repo, at: m.number, shown: [build.id] } } }
      expect(cleanProgress(s), build.id).toEqual(s)
    }
    const odd = cleanProgress({ projects: { spring: { files: { '../x.java': 'a', 'A.java': 5, 'B.java': 'b' }, repo: 'https://evil', sent: ['../../x', 'ok.txt'], at: 99 }, cobol: {} }, tests: { a: { best: 999 } } })
    expect(odd.projects).toEqual({ spring: { files: { 'B.java': 'b' }, repo: null, sent: ['ok.txt'], at: 20, shown: [] } })
    expect(odd.tests.a.best).toBe(100)
  })
  it('joins the work of two devices', () => {
    const [m1, m2] = SPRING.modules
    const base = { ...played(SPRING, 1, { test: 60 }), projects: { spring: { files: { 'A.java': 'a', 'B.java': 'b' }, repo: null, sent: [], at: 1, shown: [] } } }
    const phone = structuredClone(base), laptop = structuredClone(base)
    phone.tests[m1.test.id] = { best: 85, tries: 2, seen: ['q1'], on }
    phone.projects.spring.files['A.java'] = 'a, from the phone'
    laptop.tests[m1.test.id] = { best: 75, tries: 3, seen: ['q2'], on }
    laptop.builds[m2.build.id] = { best: 90, on }
    Object.assign(laptop.projects.spring, { files: { 'A.java': 'a', 'C.java': 'c' }, repo: 'ada/x', sent: ['A.java'], at: 2, shown: ['s'] })
    phone.xp = 25; laptop.xp = 15 + 90
    for (const joined of [merge(base, phone, laptop), merge(base, laptop, phone)]) {
      expect(joined.tests[m1.test.id]).toMatchObject({ best: 85, tries: 3 })
      expect(joined.tests[m1.test.id].seen.sort()).toEqual(['q1', 'q2'])
      expect(joined.projects.spring).toEqual({ files: { 'A.java': 'a, from the phone', 'C.java': 'c' }, repo: 'ada/x', sent: ['A.java'], at: 2, shown: ['s'] })
      expect(joined.xp).toBe(25 + 90) // The better test counts once.
    }
  })
})

describe('taking it home', () => {
  const home = ({ line, build }) => takeHome({ line, build, files: build.solution, site: 'https://codesage.example', traffic: homeOf(build, build.solution) })
  it('has the learner’s files, a README, tests and nothing of ours on top', () => {
    for (const b of builds) {
      const files = home(b)
      const named = Object.keys(files)
      const own = Object.entries(b.build.solution)
      for (const [name, text] of own) expect(named.some(path => path.endsWith(name.split('/').at(-1)) && (b.build.kind === 'traffic' ? isDeepStrictEqual(JSON.parse(files[path]), JSON.parse(text)) : files[path].includes(text.trim().split('\n').at(-1)))), `${b.build.id} ${name}`).toBe(true)
      expect(files['README.md']).toContain(`# ${projectFor(b.build).name}`)
      expect(files['README.md']).toContain('https://codesage.example')
      expect(files['README.md'], b.build.id).not.toMatch(/undefined|\[object|null/)
      expect(files['.gitignore']).toBeTruthy()
      expect(named.some(n => /test/i.test(n)), `${b.build.id} has tests`).toBe(true)
      expect(named.filter(n => n.startsWith('.github/') || n === '.env')).toEqual([])
    }
  })
  it('packs a ZIP that others can open', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'codesage-zip-'))
    try {
      const files = { ...home(builds.at(-1)), 'docs/Übersicht.md': 'Grüße 🚂\n', 'empty.txt': '' }
      writeFileSync(join(folder, 'p.zip'), new Uint8Array(await zip(files, 'ticket-office').arrayBuffer()))
      expect(spawnSync('unzip', ['-tq', 'p.zip'], { cwd: folder }).status).toBe(0)
      expect(spawnSync('unzip', ['-q', 'p.zip'], { cwd: folder, env: { ...process.env, LC_ALL: 'C.UTF-8' } }).status).toBe(0)
      for (const [path, text] of Object.entries(files)) expect(readFileSync(join(folder, 'ticket-office', path), 'utf8'), path).toBe(text)
    } finally { rmSync(folder, { recursive: true, force: true }) }
  })
  it('reads the address of a repository', () => {
    for (const text of ['ada/x', ' github.com/ada/x ', 'https://github.com/ada/x', 'https://www.github.com/ada/x.git', 'https://github.com/ada/x/']) expect(readRepo(text)).toBe('ada/x')
    for (const text of ['', 'ada', 'https://gitlab.com/ada/x', 'https://github.com/ada/x/tree/main', 'a b/c']) expect(readRepo(text)).toBe(null)
  })
})
