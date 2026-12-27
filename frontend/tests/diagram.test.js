// The drawing of the learner's classes: what is read from the code, and where the boxes go.
import { describe, expect, it } from 'vitest'
import { createReader, readClasses } from '../src/diagram/read.js'
import { layOut } from '../src/diagram/layout.js'

const PARK = {
  java: {
    'Prices.java': 'interface Prices {\n  int priceFor(int from, int to);\n}',
    'Ticket.java': 'record Ticket(int number, String plate, int since) {}',
    'Hourly.java': 'class Hourly implements Prices {\n  public int priceFor(int from, int to) { return 200; }\n}',
    'CarPark.java': `import java.util.*;
class CarPark {
  private final int places;
  private final Prices prices;
  private final Map<Integer, Ticket> inside = new TreeMap<>();
  CarPark(int places, Prices prices) { this.places = places; this.prices = prices; }
  Ticket enter(String plate, int hour) { Ticket t = new Ticket(1, plate, hour); inside.put(1, t); return t; }
  private void count() { Clock clock = new Clock(); }
}
class Clock {}`,
  },
  js: {
    'prices.js': 'class Prices {\n  priceFor(from, to) { throw new Error(`${this.constructor.name} needs priceFor(from, to)`) }\n}\nmodule.exports = { Prices }',
    'ticket.js': 'class Ticket {\n  constructor(number, plate, since) {\n    this.number = number\n    this.plate = plate\n    this.since = since\n    Object.freeze(this)\n  }\n}\nmodule.exports = { Ticket }',
    'hourly.js': "const { Prices } = require('./prices')\nclass Hourly extends Prices {\n  priceFor(from, to) { return 200 }\n}\nmodule.exports = { Hourly }",
    'car-park.js': `const { Ticket } = require('./ticket')
class CarPark {
  #places
  #prices
  #inside = new Map()
  constructor(places, prices) { this.#places = places; this.#prices = prices }
  enter(plate, hour) { const t = new Ticket(1, plate, hour); this.#inside.set(1, t); return t }
  #count() { const clock = new Clock() }
}
class Clock {}
module.exports = { CarPark }`,
  },
}
const named = (model, name) => model.classes.find(c => c.name === name)
const links = model => model.links.map(l => `${l.from} ${l.type} ${l.many ? 'many ' : ''}${l.to}`).sort()

describe.each(['java', 'js'])('classes read from %s', language => {
  const model = readClasses(PARK[language], language)

  it('finds every class, and what connects them', () => {
    expect(model.classes.map(c => c.name).sort()).toEqual(['CarPark', 'Clock', 'Hourly', 'Prices', 'Ticket'])
    expect(links(model)).toEqual(['CarPark has Prices', 'CarPark has many Ticket', 'Hourly is Prices'])
  })
  it('says what each one holds and does', () => {
    expect(named(model, 'Prices').kind).toBe('interface')
    expect(named(model, 'Ticket').fields.map(f => f.name)).toEqual(['number', 'plate', 'since'])
    expect(named(model, 'Ticket').fixed).toBe(true)
    const park = named(model, 'CarPark')
    expect(park.fields.map(f => [f.name, f.hidden])).toEqual([['places', true], ['prices', true], ['inside', true]])
    expect(park.methods.map(m => [m.name, m.params, m.hidden])).toEqual([['enter', ['plate', 'hour'], false], ['count', [], true]])
    expect(park.file).toBe(language === 'java' ? 'CarPark.java' : 'car-park.js')
  })
})

describe('ways to hold another class', () => {
  const java = code => links(readClasses({ 'A.java': code }, 'java'))
  const js = code => links(readClasses({ 'a.js': code }, 'js'))
  it('knows them in Java', () => {
    expect(java('class A { List<B> x; } class B {}')).toEqual(['A has many B'])
    expect(java('class A { Map<String, List<B>> x; } class B {}')).toEqual(['A has many B'])
    expect(java('class A { private B[] x = new B[3]; } class B {}')).toEqual(['A has many B'])
    expect(java('class A { Optional<B> x; } class B {}')).toEqual(['A has B'])
    expect(java('class A { B x; List<B> y; } class B {}')).toEqual(['A has many B'])
    expect(java('record A(B one, String two) {} record B() {}')).toEqual(['A has B'])
    expect(java('class A { private final Object x; A() { x = new B(); } } class B {}')).toEqual(['A has B'])
    expect(java('class A { void f(B b) { new B(); } } class B {}')).toEqual([])
    expect(java('class A extends B implements C {} abstract class B {} interface C {} interface D extends C {}')).toEqual(['A is B', 'A is C', 'D is C'])
    expect(java('class A { static class Node { Node next; } Node first; }')).toEqual(['A has Node', 'Node has Node'])
  })
  it('works them out in JavaScript', () => {
    expect(js('class A { x = new B() }\nclass B {}')).toEqual(['A has B'])
    expect(js('class A { #list = []; add() { this.#list.push(new B()) } }\nclass B {}')).toEqual(['A has many B'])
    expect(js('class A { #list = []; add() { const b = new B(); this.#list.push(b) } }\nclass B {}')).toEqual(['A has many B'])
    expect(js('class A { constructor(b) { this.b = b } }\nclass B {}')).toEqual(['A has B'])
    expect(js('class A { constructor(discounts) { this.list = discounts } }\nclass Discount {}')).toEqual(['A has many Discount'])
    expect(js('class A { constructor(dayPrices) { this.day = dayPrices } }\nclass Prices {}')).toEqual(['A has Prices'])
    expect(js('class A { #parts = []; add(carriage) { this.#parts.push(carriage) } }\nclass Carriage {}')).toEqual(['A has many Carriage'])
    expect(js('class A { #x = {}; add(k) { this.#x[k] = new B() } }\nclass B {}')).toEqual(['A has many B'])
    expect(js('class A {\n  /** @param {B} thing */\n  constructor(thing) { this.thing = thing }\n}\nclass B {}')).toEqual(['A has B'])
    expect(js('class A {\n  /** @type {B} */\n  #thing\n  constructor(thing) { this.#thing = thing }\n}\nclass B {}')).toEqual(['A has B'])
    expect(js('class A {\n  /** @type {B[]} */\n  #things = []\n}\nclass B {}')).toEqual(['A has many B'])
    expect(js('class A {\n  /** @type {Map<string, B>} what waits */\n  things = new Map()\n  other\n}\nclass B {}')).toEqual(['A has many B'])
    expect(js('class A { f() { const b = new B(); return b.go() } }\nclass B {}')).toEqual([])
    expect(js('const A = class extends B {}\nclass B {}')).toEqual(['A is B'])
    expect(js('class A extends Error {}')).toEqual([])
  })
})

describe('code that’s half typed', () => {
  it('can’t be read in Java', () => expect(readClasses({ 'A.java': 'class A { private in' }, 'java')).toBeNull())
  it('keeps what was there before, file by file', () => {
    const read = createReader('java')
    expect(read({ 'A.java': 'class A { int x; }', 'B.java': 'class B {}' }).classes.map(c => c.name)).toEqual(['A', 'B'])
    const now = read({ 'A.java': 'class A { int x; int', 'B.java': 'class B { A a; }' })
    expect(named(now, 'A').fields).toHaveLength(1)
    expect(links(now)).toEqual(['B has A'])
    expect(read({ 'B.java': 'class B {}' }).classes.map(c => c.name)).toEqual(['B']) // a file that was deleted is gone
    expect(createReader('js')({ 'a.js': 'class A { f( {' })).toBeTruthy()
  })
  it('never fails, whatever is typed', () => {
    for (const [name, code] of [...Object.entries(PARK.java), ...Object.entries(PARK.js)]) {
      const read = createReader(name.endsWith('.java') ? 'java' : 'js')
      for (let i = 0; i <= code.length; i += 3) expect(() => { const m = read({ [name]: code.slice(0, i) }); if (m) layOut(m) }, code.slice(0, i)).not.toThrow()
    }
  })
  it('leaves out classes that only talk to the web, with what’s inside them', () => {
    const files = { 'Park.java': 'class Park {}', 'ParkController.java': '@Configuration class Setup { @Bean Park park() { return new Park(); } }\n@RestController class ParkController { private final Park park; ParkController(Park park) { this.park = park; } record Arrival(String plate) {} }' }
    expect(readClasses(files, 'java')).toMatchObject({ classes: [{ name: 'Park' }], links: [] })
  })
  it('leaves out tests, and files that aren’t code', () => {
    expect(readClasses({ 'a.js': 'class A {}', 'a.test.js': 'class T {}', 'public/index.html': '<b>class X {}</b>' }, 'js').classes.map(c => c.name)).toEqual(['A'])
    expect(readClasses({ 'A.java': 'class A {}', 'ATest.java': 'class ATest { @Test void works() {} }', 'Web.java': '@RestController class Web { A a; }' }, 'java').classes.map(c => c.name)).toEqual(['A'])
  })
})

// ---- Where everything goes ----
const between = (v, a, b) => v > Math.min(a, b) && v < Math.max(a, b)
function crosses([x1, y1], [x2, y2], box) {
  const inside = (x, y) => x > box.x + 1 && x < box.x + box.w - 1 && y > box.y + 1 && y < box.y + box.h - 1
  if (x1 === x2) return between(x1, box.x + 1, box.x + box.w - 1) && Math.max(y1, y2) > box.y + 1 && Math.min(y1, y2) < box.y + box.h - 1
  if (y1 === y2) return between(y1, box.y + 1, box.y + box.h - 1) && Math.max(x1, x2) > box.x + 1 && Math.min(x1, x2) < box.x + box.w - 1
  return inside(x1, y1) || inside(x2, y2)
}
function complain(model) {
  const plan = layOut(model)
  const out = []
  const { boxes, lines } = plan
  for (const a of boxes) {
    if (a.x < 0 || a.y < 0 || a.x + a.w > plan.width || a.y + a.h > plan.height) out.push(`${a.name} sticks out`)
    for (const b of boxes) if (a !== b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) out.push(`${a.name} covers ${b.name}`)
  }
  for (const l of lines) {
    for (let i = 1; i < l.points.length; i++) {
      const [p, q] = [l.points[i - 1], l.points[i]]
      if (p[0] !== q[0] && p[1] !== q[1]) out.push(`${l.from}-${l.to} is askew`)
      for (const v of [...p, ...q]) if (!Number.isFinite(v)) out.push(`${l.from}-${l.to} goes nowhere`)
      if ([p, q].some(([x, y]) => x < 0 || y < 0 || x > plan.width || y > plan.height)) out.push(`${l.from}-${l.to} leaves the picture`)
      for (const b of boxes) if (crosses(p, q, b)) out.push(`${l.from}-${l.to} runs through ${b.name}`)
    }
  }
  if (lines.length !== model.links.length) out.push('a line is missing')
  return out
}

describe('the drawing', () => {
  const model = readClasses(PARK.java, 'java')
  it('keeps boxes and lines apart', () => expect(complain(model)).toEqual([]))
  it('puts parents above, and an owner between its two parts', () => {
    const at = Object.fromEntries(layOut(model).boxes.map(b => [b.name, b]))
    expect(at.Hourly.y).toBeGreaterThan(at.Prices.y + at.Prices.h)
    expect(at.Ticket.x + at.Ticket.w).toBeLessThan(at.CarPark.x)
    expect(at.CarPark.x + at.CarPark.w).toBeLessThan(at.Prices.x)
  })
  it('copes with any number of classes and links', () => {
    let seed = 7
    const random = n => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed % n }
    for (let round = 0; round < 400; round++) {
      const n = 1 + random(12)
      const names = Array.from({ length: n }, (_, i) => `C${i}`)
      const classes = names.map(name => ({ name, kind: 'class', fields: Array.from({ length: random(6) }, (_, i) => ({ name: `f${i}` })), methods: Array.from({ length: random(6) }, (_, i) => ({ name: `m${i}`, params: [] })) }))
      const found = new Map()
      for (let i = random(2 * n); i > 0; i--) {
        const [from, to, type] = [random(n), random(n), random(3) ? 'has' : 'is']
        if (type === 'is' && from <= to) continue // nobody is its own grandparent
        found.set(`${from}-${to}-${type}`, { from: names[from], to: names[to], type, many: random(2) === 0 })
      }
      const made = { classes, links: [...found.values()] }
      expect(complain(made), JSON.stringify(made.links)).toEqual([])
    }
  })
  it('doesn’t break on a class that is its own parent', () => {
    expect(complain(readClasses({ 'A.java': 'class A extends B {} class B extends A {}' }, 'java'))).toEqual([])
    expect(complain({ classes: [], links: [] })).toEqual([])
  })
})
