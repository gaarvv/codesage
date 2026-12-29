// One step for all code: whatever it was written with, every level goes in by the same number of spaces.
import { describe, expect, it } from 'vitest'
import { inStep, reindent, reindentFiles } from '../src/content/indent.js'

const lines = (...all) => all.join('\n')

describe('Java and JavaScript', () => {
  const messy = lines('class Fares {', '  int base;', '    int zone;', '', '  int fare(int age) {', '      if (age < 6) {', '      return 0;', '        }', '    return base;', '  }', '}')
  const four = lines('class Fares {', '    int base;', '    int zone;', '', '    int fare(int age) {', '        if (age < 6) {', '            return 0;', '        }', '        return base;', '    }', '}')

  it('come out even, however mixed they were', () => {
    expect(reindent(messy, 4, 'spring')).toBe(four)
  })
  it('stay the same the second time, and go back again', () => {
    expect(reindent(four, 4, 'spring')).toBe(four)
    expect(reindent(reindent(four, 8, 'spring'), 4, 'spring')).toBe(four)
  })
  it('keep the lines they had, because errors and explanations point at them', () => {
    expect(reindent(messy, 4, 'spring').split('\n')).toHaveLength(messy.split('\n').length)
  })
  it('put a line that goes on one step further in', () => {
    expect(reindent(lines('return trips.stream()', '        .filter(t -> t.late())', '        .map(t -> {', '          return t.name();', '        })', '        .toList();'), 4, 'spring'))
      .toBe(lines('return trips.stream()', '    .filter(t -> t.late())', '    .map(t -> {', '        return t.name();', '    })', '    .toList();'))
    expect(reindent(lines('const all =', '  a + b', 'go(all)'), 4, 'node')).toBe(lines('const all =', '    a + b', 'go(all)'))
    expect(reindent(lines('if (late)', '  wait()', 'else', '  go()'), 4, 'node')).toBe(lines('if (late)', '    wait()', 'else', '    go()'))
  })
  it('keep the body of a method with long parameters where it belongs', () => {
    expect(reindent(lines('class A {', '  Box box(int width,', '          int height) {', '    return null;', '  }', '}'), 4, 'spring'))
      .toBe(lines('class A {', '    Box box(int width,', '        int height) {', '        return null;', '    }', '}'))
  })
  it('go in after a case, but not after a key that is called default', () => {
    expect(reindent(lines('switch (x) {', '  case 1:', '    return a;', '  default:', '    return b;', '}'), 4, 'spring'))
      .toBe(lines('switch (x) {', '    case 1:', '        return a;', '    default:', '        return b;', '}'))
    expect(reindent(lines('{', '  default: 350,', '  output: 1', '}'), 4, 'mongo')).toBe(lines('{', '    default: 350,', '    output: 1', '}'))
  })
  it('aren’t fooled by brackets in texts, notes and patterns', () => {
    const code = lines('const a = "{ ("', "const b = '['", '// if (x) {', 'const c = /[{(]/.test(a) // {', 'const d = `(${b}{`', 'go()')
    expect(reindent(code, 4, 'node')).toBe(code)
  })
  it('keep the stars of a comment in line', () => {
    expect(reindent(lines('class A {', '  /**', '   * Says it.', '   */', '  int a;', '}'), 4, 'spring')).toBe(lines('class A {', '    /**', '     * Says it.', '     */', '    int a;', '}'))
  })
  it('keep the shape of a query inside', () => {
    expect(reindent(lines('const late = db.query(`', '  SELECT name', '  FROM trips', '  WHERE id IN (', '    SELECT 1', '  )`, [id])', 'go(late)'), 4, 'node'))
      .toBe(lines('const late = db.query(`', '    SELECT name', '    FROM trips', '    WHERE id IN (', '        SELECT 1', '    )`, [id])', 'go(late)'))
  })
  it('survive a bracket too many or too few', () => {
    expect(reindent(lines('}', '}', 'a()'), 4, 'node')).toBe(lines('}', '}', 'a()'))
    expect(reindent(lines('f({', 'a('), 4, 'node')).toBe(lines('f({', '    a('))
  })
})

it('SQL goes by what stands further to the right', () => {
  expect(reindent(lines('SELECT name', 'FROM trips', 'WHERE id IN (', '  SELECT 1', ')'), 4, 'sql')).toBe(lines('SELECT name', 'FROM trips', 'WHERE id IN (', '    SELECT 1', ')'))
})

it('leaves files alone in which white space means something', () => {
  const files = { 'compose.yaml': 'a:\n  b: 1', 'app.js': 'f(() => {\n  a()\n})', 'README.md': '- a\n  - b' }
  expect(reindentFiles(files, 4)).toEqual({ ...files, 'app.js': 'f(() => {\n    a()\n})' })
})

it('changes what a learner begins with, and Sage’s answer, but no drawing', () => {
  const lesson = { kind: 'node', task: '  Say it', starter: 'f(() => {\n  \n})', solution: { 'a.js': 'f({\n  a\n})' } }
  expect(inStep(lesson, 4)).toEqual({ ...lesson, starter: 'f(() => {\n\n})', solution: { 'a.js': 'f({\n    a\n})' } })
  const drawing = { kind: 'traffic', starter: '{\n  "a": 1\n}' }
  expect(inStep(drawing, 4)).toBe(drawing)
})
