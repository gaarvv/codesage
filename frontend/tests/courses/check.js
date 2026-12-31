// Every stop, build and test task must be solvable by its own solution, and never by its starter.
import { describe, expect, it } from 'vitest'
import * as sql from '../../src/engine/sqlEngine.js'
import * as mongo from '../../src/engine/mongoEngine.js'
import * as node from '../../src/engine/nodeEngine.js'
import * as spring from '../../src/engine/springEngine.js'
import * as traffic from '../../src/engine/trafficEngine.js'
import * as interview from '../../src/engine/interviewEngine.js'
import { LINES } from '../../src/content/lines.js'
import { VISUALS } from '../../src/content/visuals.js'
import { LANGUAGES, speakIn } from '../../src/content/language.js'
import { loadCourse } from '../../src/content/load.js'
import { readClasses } from '../../src/diagram/read.js'
import { bare } from '../../src/engine/sources.js'
import { fillGaps, gapsFor } from '../../src/content/gaps.js'
import { inStep } from '../../src/content/indent.js'
import { USUAL } from '../../src/game/rules.js'
import { readDrawing } from '../../src/traffic/drawing.js'
import { runExample } from './example.js'

const engines = { sql, mongo, node, spring, traffic, interview }
const codeless = ['traffic', 'interview'] // a drawing, or a conversation
const show = r => JSON.stringify(r, (k, v) => (k === 'trace' ? undefined : v), 1)
const STEP = Number(process.env.STEP ?? USUAL) // the learner's choice: 2, 4 or 8 spaces
const START = level => level.starter ?? ''

/** The code in a lesson's words, so that a typo in a hint can't slip through. */
const words = x => [x.story, x.task, x.intro, x.takeaway, x.used, x.rule?.story, x.find?.ask, x.find?.right, x.find?.otherwise, ...Object.values(x.find?.wrong ?? {}), x.after?.first, x.after?.never, ...(x.errors ?? []).flatMap(e => [e.means, e.fix]), ...(x.tips ?? []), ...(x.ideas ?? []), ...(x.learn ?? []), ...(x.hints ?? []), ...(x.steps ?? []), ...(x.interview ?? []).flat(), ...(x.visual?.frames ?? []).map(f => f.say), ...(x.moments ?? []).flatMap(m => [m.asks, ...m.replies.flatMap(r => [r.say, r.then, r.why])])].filter(Boolean)
const paired = text => text.replace(/``.+?``/g, '').split('`').length % 2 === 1

/** People press Run more than once. What the neighbours of a service counted last time mustn’t matter then. */
async function stillPasses(engine, work) {
  const again = await engine.grade(work)
  expect(again.ok, `The solution passed at first, but not again: ${show(again)}`).toBe(true)
}

/** Checks one course, or some of its modules. Each file next to this one is one part, so that they can run side by side. */
export async function checkCourse(id, wanted = () => true) {
  const line = LINES.find(l => l.id === id)
  const course = await loadCourse(id)
  if (!line.languages) return checkItems(line, course, wanted)
  // Some lessons there have no language: those with a drawing, or about a database. Once is enough for them.
  LANGUAGES.forEach(({ id: language, name }, i) => describe(name, () => checkItems(line, speakIn(course, language), wanted, x => i === 0 || x.language)))
}

function checkItems(line, course, wanted, fits = () => true) {
  const all = line.modules.filter(m => wanted(m.number)).flatMap(m => [...m.levels, m.build, m.test].map(x => course.get(x.id)).filter(Boolean)).filter(fits).map(x => inStep(x, STEP)) // as learners get them
  const stops = all.filter(x => x.hints && !x.checks)
  const builds = all.filter(x => x.checks)
  const tests = all.filter(x => x.questions)

  describe.each(stops)('$id $name', level => {
    const engine = engines[level.kind]

    it('is solved by its solution', async () => {
      const result = await engine.grade({ level, code: level.solution })
      expect(result.ok, show(result)).toBe(true)
    })

    it('is not solved before you start', async () => {
      expect((await engine.grade({ level, code: START(level) })).ok).toBe(false)
      if (level.services) await stillPasses(engine, { level, code: level.solution })
    })

    it.skipIf(codeless.includes(level.kind) || ['build', 'incident'].includes(level.mode))('can be done with tiles', async () => {
      const gaps = gapsFor(level, STEP)
      expect(gaps.gaps).toBeGreaterThanOrEqual(3)
      expect(gaps.gaps).toBeLessThanOrEqual(12)
      for (const tile of gaps.tiles) expect(tile, 'a tile with nothing but brackets').toMatch(/[\p{L}\d'=<>+*/&|%?-]|\[\]/u)
      const code = fillGaps(gaps, gaps.tiles.slice(0, gaps.gaps).map((_, i) => i))
      // Most are the solution, letter for letter, which has just been checked.
      if (code !== level.solution.trimEnd()) expect((await engine.grade({ level, code })).ok, code).toBe(true)
      expect((await engine.grade({ level, code: fillGaps(gaps, {}) })).ok, 'solved with every gap empty').toBe(false)
    })

    it('has complete teaching material', () => {
      expect(level.hints).toHaveLength(3)
      for (const field of ['title', 'story', !codeless.includes(level.kind) && level.mode !== 'incident' && 'example', 'task', 'takeaway'].filter(Boolean)) expect(level[field], field).toBeTruthy()
      if (level.mode === 'write') expect(level.starter).toBeTruthy()
      for (const text of words(level)) expect(paired(text), text).toBe(true)
    })

    if (level.mode === 'incident') {
      it('has a log with a line to find, and says what the others are', () => {
        const { find, errors, after } = level
        const lines = level.log.split('\n')
        const right = [find.line].flat()
        for (const n of right) expect(lines[n - 1]?.trim()).toBeTruthy()
        for (const key of Object.keys(find.wrong)) {
          const [from, to = from] = key.split('-').map(Number)
          expect(from <= to && to <= lines.length && !right.some(n => n >= from && n <= to), `${key} in wrong`).toBe(true)
        }
        expect(find.ask && find.right && find.otherwise && after.first && after.never).toBeTruthy()
        expect(level.starter.split('\n')[find.leads - 1], 'find.leads is the line of the starter that the log leads to').toMatch(/\w/)
        expect(errors.length).toBeGreaterThanOrEqual(3)
        for (const e of errors) expect(e.name && e.says && e.means && e.fix, e.name).toBeTruthy()
        expect(level.incident, 'the map has to know that it is one').toBe(true)
      })
      return
    }

    it('has a picture that follows its example', () => {
      const { frames, stations } = level.visual ?? VISUALS[level.id]
      const lines = level.example?.split('\n').length ?? 0
      for (const f of frames) {
        expect(Math.max(0, ...f.on), f.say).toBeLessThanOrEqual(lines)
        if (stations) expect(f.at).toBeLessThan(stations.length)
        expect(f.say.length).toBeLessThan(150)
      }
      if (level.language) for (const f of frames) expect(f.on.length, f.say).toBeGreaterThan(0)
      if (level.visual?.kind === 'traffic') for (const f of frames) expect(readDrawing(f.system), f.say).toBeTruthy()
      if (level.visual?.kind === 'classes') {
        const { classes } = readClasses({ [`example.${level.language}`]: level.example }, level.language)
        for (const f of frames) for (const name of [...f.show, ...f.fresh]) expect(classes.map(c => c.name)).toContain(name)
      }
    })

    if (level.moments) {
      it('has one good reply for each moment, and says what the others lack', () => {
        expect(level.moments.length).toBeGreaterThanOrEqual(6)
        for (const { name, asks, replies } of level.moments) {
          expect(name && asks).toBeTruthy()
          expect(replies).toHaveLength(3)
          expect(replies.filter(r => !r.why), asks).toHaveLength(1)
          for (const r of replies) expect(r.say && r.then, r.say).toBeTruthy()
          // Nobody should find the good one with a ruler.
          const [good] = replies.filter(r => !r.why).map(r => r.say.length)
          expect(good, asks).toBeLessThan(1.45 * Math.max(...replies.filter(r => r.why).map(r => r.say.length)))
        }
        expect(new Set(level.solution).size).toBe(3)
      })
    }

    if (level.mode === 'build') {
      it('is solved by tapping its tiles', async () => {
        const tapped = []
        const spare = [...level.tiles]
        let rest = level.solution.trim()
        while (rest) {
          const tile = spare.filter(t => rest.startsWith(t)).sort((a, b) => b.length - a.length)[0]
          expect(tile, `no tile left for: ${rest}`).toBeTruthy()
          spare.splice(spare.indexOf(tile), 1)
          rest = rest.slice(tile.length).trim()
          tapped.push(tile)
        }
        const code = tapped.join(level.joiner ?? ' ')
        expect(await engine.grade({ level, code })).toMatchObject({ ok: true })
      })
    }

    if (!codeless.includes(level.kind) && !/^node-\d+$/.test(level.id)) { // the first ten show parts of a program
      it('has an example that runs', async () => {
        if (level.id === 'pg-3' || level.exampleOnly) return // uses something that only exists in the example
        const result = level.exampleIn ? await runExample(level) : await engine.run({ code: level.example, setup: level.setup, level: { ...level, given: level.exampleGiven } })
        expect(result.error, show(result.error)).toBeUndefined()
        if (level.language) expect(result.logs.length).toBeGreaterThan(0)
      })
    }
  })

  describe.each(builds)('$id $name', build => {
    const engine = engines[build.kind]
    const start = { ...build.before, ...build.adds }

    it('is finished by its solution, with full marks', async () => {
      const result = await engine.grade({ level: build, files: build.solution })
      expect(result.ok, show(result)).toBe(true)
    })
    it('is not finished before you start', async () => {
      const result = await engine.grade({ level: build, files: start })
      expect(result.error || result.tests.some(t => t.group === 'works' && !t.ok)).toBeTruthy()
      if (build.services) await stillPasses(engine, { level: build, files: build.solution })
    })
    it('keeps every file the learner has, and says what to do', () => {
      // Files that a build tells you to delete are listed in `drops`.
      expect(Object.keys(start).filter(f => !(f in build.solution))).toEqual(build.drops ?? [])
      expect(build.hints).toHaveLength(3)
      expect(typeof build.intro, 'the page takes the intro as one text').toBe('string')
      expect(build.steps.length).toBeGreaterThan(1)
      expect(new Set(build.checks.map(c => c.group)).has('works')).toBe(true)
      expect(new Set(build.checks.map(c => c.name)).size).toBe(build.checks.length)
      for (const text of words(build)) expect(paired(text), text).toBe(true)
    })
    if (build.checks.some(c => c.step)) {
      it('ticks off every step, and helps with each', () => {
        const steps = [...new Set(build.checks.map(c => c.step).filter(Boolean))].sort((a, b) => a - b)
        expect(steps).toEqual(build.steps.map((_, i) => i + 1).slice(0, steps.length))
        for (const n of steps) expect(build.checks.some(c => c.step === n && c.group === 'works'), `step ${n}`).toBe(true)
        expect(build.tips).toHaveLength(build.steps.length)
        expect(build.page).toMatch(/^<!doctype html>/)
        expect(build.interview.length).toBeGreaterThanOrEqual(5)
        expect(build.ideas.length).toBeGreaterThanOrEqual(3)
        expect(build.home.length).toBeGreaterThan(0)
      })
    }
    if (line.languages) {
      it('waits with the new rule until the rest works', async () => {
        const result = await engine.grade({ level: build, files: start })
        expect(result.error, 'a build should start with files that run').toBeUndefined()
        const late = result.tests.filter(t => t.group === 'rule')
        expect(late.length).toBeGreaterThan(1)
        for (const t of late) expect(t).toMatchObject({ ok: false, waiting: true })
      })
      it('has a page or a drawing, and questions like those of an interview', () => {
        if (build.kind !== 'traffic') expect(build.page).toMatch(/^<!doctype html>/)
        expect(build.interview.length).toBeGreaterThanOrEqual(5)
        for (const [question, answer] of build.interview) expect(question && answer).toBeTruthy()
        expect(build.rule.name && build.rule.story && (build.kind === 'traffic' || build.rule.files.length)).toBeTruthy()
      })
    }
  })

  describe.each(tests)('$id', test => {
    it('has enough questions for a second try', () => {
      expect(test.questions.length).toBeGreaterThanOrEqual(10)
      expect(test.tasks.length).toBeGreaterThanOrEqual(4)
      for (const q of test.questions) {
        expect(q.options, q.question).toHaveLength(4)
        expect(new Set(q.options).size, q.question).toBe(4)
        expect(q.why).toBeTruthy()
        for (const text of [q.question, q.why, ...q.options]) expect(paired(text), text).toBe(true)
      }
    })
    it.each(test.tasks.map(t => inStep(t, STEP)))('$id $name', async task => {
      const engine = engines[task.kind]
      const done = await engine.grade({ level: task, code: task.solution })
      expect(done.ok, show(done)).toBe(true)
      expect((await engine.grade({ level: task, code: START(task) })).ok).toBe(false)
      if (task.services) await stillPasses(engine, { level: task, code: task.solution })
      expect(task.task).toBeTruthy()
      expect(bare(task.solution)).toBeTruthy()
    })
  })
}
