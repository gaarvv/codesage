// One course in two languages: how its content is turned into one of them.
import { describe, expect, it } from 'vitest'
import { each, either, inLanguage, LANGUAGES, speakIn } from '../src/content/language.js'
import { classes, travel, watch } from '../src/content/film.js'

const run = () => 'never called'
const item = {
  kind: 'design', id: 'design-race', title: 'Two buyers',
  task: either('Write `Seats.java`.', 'Write `seats.js`.'),
  hints: ['The same for both.', either('Use `synchronized`.', 'Do it before the first `await`.')],
  given: [{ name: either('Payments.java', 'payments.js'), code: either('interface Payments {}', 'class Payments {}') }],
  tests: [{ name: 'One seat, one buyer', run, look: /seat/ }, either({ name: 'Only in Java', run }, undefined)],
  tasks: [{ kind: 'design', id: 'design-m4-t1', starter: either('class A {}', 'class A {} // js') }],
}

describe('one course, two languages', () => {
  it('picks one side everywhere, also inside lists', () => {
    const java = inLanguage(item, 'java'), js = inLanguage(item, 'js')
    expect(java).toMatchObject({ kind: 'spring', language: 'java', title: 'Two buyers', task: 'Write `Seats.java`.', hints: ['The same for both.', 'Use `synchronized`.'], given: [{ name: 'Payments.java', code: 'interface Payments {}' }] })
    expect(js).toMatchObject({ kind: 'node', language: 'js', task: 'Write `seats.js`.', hints: ['The same for both.', 'Do it before the first `await`.'], given: [{ name: 'payments.js', code: 'class Payments {}' }] })
    expect(js.tasks[0]).toMatchObject({ kind: 'node', language: 'js', starter: 'class A {} // js' })
  })
  it('leaves out what one language doesn’t have', () => {
    expect(inLanguage(item, 'java').tests.map(t => t.name)).toEqual(['One seat, one buyer', 'Only in Java'])
    expect(inLanguage(item, 'js').tests.map(t => t.name)).toEqual(['One seat, one buyer'])
  })
  it('leaves functions and patterns alone', () => {
    const [test] = inLanguage(item, 'js').tests
    expect(test.run).toBe(run)
    expect(test.look).toBe(item.tests[0].look)
  })
  it('gives the same object every time, and doesn’t touch other courses', () => {
    expect(inLanguage(item, 'java')).toBe(inLanguage(item, 'java'))
    expect(inLanguage(item, 'java')).not.toBe(inLanguage(item, 'js'))
    expect(inLanguage(item, 'java').tasks[0]).toBe(inLanguage(item.tasks[0], 'java'))
    const other = { kind: 'sql', id: 'sql-1' }
    expect(inLanguage(other, 'js')).toBe(other)
    const done = inLanguage(item, 'js')
    expect(inLanguage(done, 'js')).toBe(done)
  })
  it('picks the right words inside a sentence', () => {
    const say = { kind: 'design', task: 'Write `«Luggage.java¦luggage.js»`, and «throw an exception¦throw an error».', list: ['«a || b¦a ?? b»', '«only Java¦»x'] }
    expect(inLanguage(say, 'java')).toMatchObject({ task: 'Write `Luggage.java`, and throw an exception.', list: ['a || b', 'only Javax'] })
    expect(inLanguage(say, 'js')).toMatchObject({ task: 'Write `luggage.js`, and throw an error.', list: ['a ?? b', 'x'] })
  })
  it('changes both sides of a value', () => {
    expect(each(either(1, 2), n => n * 10)).toEqual(either(10, 20))
    expect(each(3, n => n * 10)).toBe(30)
  })
  it('lights up the right lines of each example', () => {
    const visual = travel(['You', 'Seats'], [either([2, 3], 1), 0, 'A1', 'Ann asks.'], [4, 1, 'A1', either('Java waits.', 'JavaScript doesn’t.')])
    const [java, js] = LANGUAGES.map(l => inLanguage({ kind: 'design', visual }, l.id).visual)
    expect(java.frames.map(f => f.on)).toEqual([[2, 3], [4]])
    expect(js.frames.map(f => f.on)).toEqual([[1], [4]])
    expect([java.frames[1].say, js.frames[1].say]).toEqual(['Java waits.', 'JavaScript doesn’t.'])
    const boxes = inLanguage({ kind: 'design', visual: watch([either(1, [5, 6]), 'Look.', { free: either('3', 3) }]) }, 'js').visual
    expect(boxes.frames[0]).toMatchObject({ on: [5, 6], boxes: { free: 3 } })
  })
  it('lets a class drawing grow', () => {
    expect(classes([1, 'One.', ['A']], [either(2, 3), 'Two.', ['B']], [4, 'Done.']).frames).toMatchObject([{ on: [1], show: ['A'], fresh: ['A'] }, { show: ['A', 'B'], fresh: ['B'] }, { on: [4], show: ['A', 'B'], fresh: [] }])
  })
  it('turns a whole course into one language', () => {
    const course = speakIn(new Map([[item.id, item]]), 'js')
    expect(course.get('design-race').kind).toBe('node')
    expect(course.get('no-such-stop')).toBeUndefined()
  })
})
