import { describe, expect, it } from 'vitest'
import * as mongo from '../src/engine/mongoEngine.js'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'
import * as sql from '../src/engine/sqlEngine.js'

// The line of the learner's code that an error leads to, so that the editor can light it up.
const lineOf = (code, mark) => code.split('\n').findIndex(l => l.includes(mark)) + 1
const get = url => ({ name: url, run: async t => t.assert.equal((await t.http('GET', url)).status, 200) })
/** What a check leads to: the text of the line, and what's written below it. */
const lit = (code, spot) => spot && [code.split('\n')[spot.line - 1].trim(), spot.note]

describe('Java', () => {
  const app = body => `@RestController
class Fares {
  private final Map<String, Integer> prices = Map.of("day", 700);
${body}
}`
  const judge = async (code, more = {}) => (await spring.grade({ level: { file: 'Fares.java', tests: [get('/price')], ...more }, code }))
  it('lights the line that threw', async () => {
    const code = app(`  @GetMapping("/price")
  int price() {
    int cents = prices.get("week");
    return cents;
  }`)
    expect(lit(code, (await judge(code)).tests[0].spot)).toEqual(['int cents = prices.get("week");', expect.stringMatching(/^NullPointerException/)])
  })
  it('lights the first of all causes', async () => {
    const code = app(`  @GetMapping("/price")
  int price() {
    try {
      return read("7 euros");
    } catch (NumberFormatException e) {
      throw new IllegalStateException("No price", e);
    }
  }
  private int read(String text) {
    return Integer.parseInt(text);
  }`)
    expect(lit(code, (await judge(code)).tests[0].spot)).toEqual(['return Integer.parseInt(text);', expect.stringMatching(/^NumberFormatException: .*7 euros/)])
  })
  it('lights the call, if a file that was given threw', async () => {
    const code = app(`  @GetMapping("/price")
  int price() {
    return new Till().price(null);
  }`)
    const given = [{ name: 'Till.java', code: 'class Till {\n  int price(String kind) {\n    return kind.length();\n  }\n}' }]
    expect(lit(code, (await judge(code, { given })).tests[0].spot)).toEqual(['return new Till().price(null);', expect.stringMatching(/^NullPointerException/)])
  })
  it('lights what can’t be read, and what doesn’t fit', async () => {
    const open = app('  int price() {\n    int cents = "7";\n    return cents;\n  }')
    expect(lit(open, (await judge(open)).error.spot)).toEqual(['int cents = "7";', expect.any(String)])
  })
  it('lights nothing for an answer that’s only wrong', async () => {
    const code = app('  @GetMapping("/cost")\n  int cost() { return 7; }')
    expect((await judge(code)).tests[0]).toMatchObject({ ok: false, spot: undefined })
  })
  it('lights the line in the right file of a build', async () => {
    const files = { 'Desk.java': '@RestController\nclass Desk {\n  @GetMapping("/price")\n  int price() { return Till.price(0); }\n}', 'Till.java': 'class Till {\n  static int price(int people) {\n    return 700 / people;\n  }\n}' }
    const { tests: [test] } = await spring.grade({ level: { checks: [{ ...get('/price'), group: 'works' }] }, files })
    expect(test.spot).toEqual({ file: 'Till.java', line: 3, note: 'ArithmeticException: / by zero' })
  })
  it('names the right line of the right file in the log', async () => {
    const files = { 'Till.java': 'class Till {\n\n  static int price(int people) {\n    return 700 / people;\n  }\n}', 'Desk.java': '@RestController\nclass Desk {\n  @GetMapping("/price")\n  int price() { return Till.price(0); }\n}' }
    const { logs } = await spring.grade({ level: { checks: [{ ...get('/price'), group: 'works' }] }, files })
    expect(logs.map(l => l.text).join('\n')).toContain('by zero (Till.java, line 4)')
  })
  it('lights the test that failed, if the learner writes the tests', async () => {
    const code = 'class FareTest {\n  @Test\n  void adds() {\n    int sum = 1 + 1;\n    assertEquals(3, sum);\n  }\n}'
    const { tests: [test] } = await spring.grade({ level: { tests: [{ name: 'passes', suite: 'passes' }] }, code })
    expect(lit(code, test.spot)[0]).toBe('assertEquals(3, sum);')
  })
})

describe('Node.js', () => {
  const judge = (code, tests = [get('/price')]) => node.grade({ level: { file: 'app.js', tests }, code })
  const app = body => `const express = require('express')
const app = express()
${body}
module.exports = app`
  it('lights the line that threw, also behind a cause', async () => {
    const plain = app(`app.get('/price', (req, res) => {
  const fare = undefined
  res.json(fare.cents)
})`)
    expect(lit(plain, (await judge(plain)).tests[0].spot)).toEqual(['res.json(fare.cents)', expect.stringMatching(/^TypeError/)])
    const wrapped = app(`app.get('/price', (req, res) => {
  try {
    JSON.parse('{')
  } catch (e) {
    throw new Error('No price', { cause: e })
  }
})`)
    expect(lit(wrapped, (await judge(wrapped)).tests[0].spot)).toEqual(['JSON.parse(\'{\')', expect.stringMatching(/^SyntaxError/)])
  })
  it('lights what can’t be read', async () => {
    const code = app('app.get(\'/price\', (req, res) => {\n  res.json({ cents: 7 )\n})')
    expect((await judge(code)).error.spot.line).toBe(lineOf(code, 'cents: 7'))
  })
})

describe('MongoDB', () => {
  const level = { kind: 'mongo', solution: 'db.trains.find()' }
  it.each([
    ['an operator that isn’t there', 'const fast = { speed: { $bigger: 100 } }\ndb.trains\n  .find(fast)\n  .toArray()', '.toArray()'],
    ['a method that isn’t there', 'const all = db.trains\nall\n  .fnd()', '.fnd()'],
    ['code that can’t be read', 'db.trains.find({\n  speed: { $gt: 100 \n})', '})'],
  ])('lights %s', async (_, code, mark) => {
    const { error } = await mongo.grade({ level, code })
    expect(error.spot.line, error.message).toBe(lineOf(code, mark))
  })
})

describe('Postgres', () => {
  const level = { kind: 'sql', solution: 'SELECT 1' }
  it('takes the place that Postgres names', async () => {
    const { error } = await sql.grade({ level, code: 'SELECT name\nFROM trains\nWHERE sped > 100' })
    expect(error.spot).toMatchObject({ line: 3, note: expect.stringContaining('sped') })
  })
  it('finds the statement that broke a rule', async () => {
    const code = `-- Two; of them
CREATE TABLE fare (kind text PRIMARY KEY, cents int CHECK (cents > 0));
INSERT INTO fare VALUES ('a;b', 1);

-- This one is wrong
INSERT INTO fare
VALUES ('day', -1);
SELECT * FROM fare`
    expect((await sql.grade({ level, code })).error.spot).toMatchObject({ line: 6, note: expect.stringContaining('check constraint') })
  })
  it('doesn’t blame the learner for a check of ours', async () => {
    const { error } = await sql.grade({ level: { ...level, verify: 'SELECT *\nFROM nowhere', solution: 'CREATE TABLE nowhere (id int)' }, code: 'SELECT 1' })
    expect(error).toMatchObject({ spot: undefined })
  })
  it('names the file of a build', async () => {
    const files = { 'db/1.sql': 'CREATE TABLE fare (id int);\nCREATE TABLE fare (id int);', 'late.sql': 'SELECT id\nFROM far' }
    const checks = [{ name: 'x', group: 'works', run: async t => t.file('late.sql') }]
    expect((await sql.grade({ level: { checks }, files })).error.spot).toMatchObject({ file: 'db/1.sql', line: 2 })
    const { tests, outputs } = await sql.grade({ level: { checks }, files: { 'late.sql': files['late.sql'] } })
    expect(tests[0].spot).toMatchObject({ file: 'late.sql', line: 2 })
    expect(outputs['late.sql'].error.spot).toMatchObject({ file: 'late.sql', line: 2 })
  })
  it('takes a script apart', () => {
    const texts = script => sql.statementsOf(script).map(s => [s.line, s.text.trim().replace(/\s+/g, ' ')])
    expect(texts('SELECT 1;\n\nSELECT \';\';')).toEqual([[1, 'SELECT 1'], [3, 'SELECT \';\'']])
    expect(texts('DO $x$ BEGIN; END $x$;\n/* a; b */ SELECT "a;b"')).toEqual([[1, 'DO $x$ BEGIN; END $x$'], [2, '/* a; b */ SELECT "a;b"']])
    expect(texts('-- only; words\n')).toEqual([])
  })
})
