// Checks that work with the learner's own classes, in Java and in JavaScript.
// Every check in here runs against both, and has to say the same about both.
import { describe, expect, it } from 'vitest'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'
import { survives, works } from '../src/content/checks.js'
import { scoreBuild } from '../src/game/scores.js'

const ENGINES = { java: spring, js: node }
const grade = (language, files, checks, more = {}) => ENGINES[language].grade({ level: { checks, ...more }, files })
const both = (name, code, run) => it.each(['java', 'js'])(`${name} (%s)`, language => run(language, code[language]))
/** Runs one check, and gives back what it says. */
const one = async (language, files, run, more) => { const out = await grade(language, files, [{ name: 'check', run, ...more }]); return out.error ? { ok: false, message: out.error.message } : out.tests[0] }
const passes = async (...args) => { const out = await one(...args); expect(out.message).toBeUndefined(); expect(out.ok).toBe(true); return out }
const fails = async (message, ...args) => { const out = await one(...args); expect(out.ok).toBe(false); expect(out.message).toMatch(message); return out }

const ECHO = {
  java: { 'Echo.java': `import java.util.*;
enum Kind { CHILD, ADULT }
record Ticket(int number, String plate, List<Integer> stops) {}
class Echo {
  int whole(int n) { return n + 1; }
  double half(double n) { return n / 2; }
  String text(String s) { return s + "!"; }
  boolean not(boolean b) { return !b; }
  List<String> list(List<String> items) { List<String> out = new ArrayList<>(items); out.add("end"); return out; }
  Set<String> set() { return new TreeSet<>(List.of("a", "b")); }
  Map<String, Integer> map(Map<String, Integer> m) { Map<String, Integer> out = new TreeMap<>(m); out.put("x", 1); return out; }
  Ticket ticket(int number) { return new Ticket(number, "AB-12", List.of(1, 2)); }
  int numberOf(Ticket ticket) { return ticket.number(); }
  boolean same(Ticket a, Ticket b) { return a == b; }
  int sum(List<Ticket> tickets) { return tickets.stream().mapToInt(Ticket::number).sum(); }
  Kind kind(Kind kind) { return kind == Kind.CHILD ? Kind.ADULT : Kind.CHILD; }
  String nothing() { return null; }
  Optional<String> maybe(boolean there) { return there ? Optional.of("yes") : Optional.empty(); }
  void quiet() {}
  int[] numbers() { return new int[] { 3, 4 }; }
  static int twice(int n) { return 2 * n; }
}` },
  js: { 'echo.js': `const Kind = { CHILD: 'CHILD', ADULT: 'ADULT' }
class Ticket {
  constructor(number, plate, stops) { this.number = number; this.plate = plate; this.stops = stops; Object.freeze(this) }
}
class Echo {
  whole(n) { return n + 1 }
  async half(n) { return n / 2 }
  text(s) { return s + '!' }
  not(b) { return !b }
  list(items) { return [...items, 'end'] }
  set() { return new Set(['a', 'b']) }
  map(m) { return new Map([...Object.entries(m), ['x', 1]]) }
  ticket(number) { return new Ticket(number, 'AB-12', [1, 2]) }
  numberOf(ticket) { return ticket.number }
  same(a, b) { return a === b }
  sum(tickets) { return tickets.reduce((n, t) => n + t.number, 0) }
  kind(kind) { return kind === Kind.CHILD ? Kind.ADULT : Kind.CHILD }
  nothing() { return null }
  maybe(there) { return there ? 'yes' : undefined }
  quiet() {}
  numbers() { return [3, 4] }
  static twice(n) { return 2 * n }
}
module.exports = { Echo, Ticket }` },
}

const PARK = {
  java: { 'CarPark.java': `import java.util.*;
class CarPark {
  private final int places;
  private final List<String> inside = new ArrayList<>();
  private String owner;
  CarPark(int places) {
    if (places < 1) throw new IllegalArgumentException("A car park needs at least one place");
    this.places = places;
  }
  void enter(String plate) {
    if (inside.size() == places) throw new IllegalStateException("The car park is full");
    inside.add(plate);
  }
  List<String> open() { return inside; }
  List<String> copy() { return new ArrayList<>(inside); }
  List<String> locked() { return Collections.unmodifiableList(inside); }
  int broken() { return owner.length(); }
  void strict(String plate) { Objects.requireNonNull(plate, "A plate is needed"); }
  private void secret() {}
}` },
  js: { 'car-park.js': `class CarPark {
  #inside = []
  #owner
  constructor(places) {
    if (places < 1) throw new Error('A car park needs at least one place')
    this.places = places
  }
  enter(plate) {
    if (this.#inside.length === this.places) throw new Error('The car park is full')
    this.#inside.push(plate)
  }
  open() { return this.#inside }
  copy() { return [...this.#inside] }
  locked() { return Object.freeze([...this.#inside]) }
  broken() { return this.#owner.length }
  strict(plate) { if (plate === null) throw new TypeError('A plate is needed') }
  #secret() {}
}
module.exports = { CarPark }` },
}

describe('values on their way in and out', () => {
  both('gives and takes plain values', ECHO, (language, files) => passes(language, files, async ({ make, statics, assert }) => {
    const echo = await make('Echo')
    assert.equal(await echo.whole(4), 5)
    assert.equal(await echo.half(5), 2.5)
    assert.equal(await echo.text('hi'), 'hi!')
    assert.equal(await echo.not(true), false)
    assert.equal(await echo.list(['a']), ['a', 'end'])
    assert.equal(await echo.set(), ['a', 'b'])
    assert.equal(await echo.map({ b: 2 }), { b: 2, x: 1 })
    assert.equal(await echo.kind('CHILD'), 'ADULT')
    assert.equal(await echo.numbers(), [3, 4])
    assert.equal(await statics('Echo').twice(4), 8)
    for (const nothing of [await echo.nothing(), await echo.maybe(false), await echo.quiet()]) assert.ok(nothing === null, 'should be null')
    assert.equal(await echo.maybe(true), 'yes')
  }))
  both('hands objects around, and reads what they hold', ECHO, (language, files) => passes(language, files, async ({ make, read, assert }) => {
    const echo = await make('Echo')
    const ticket = await echo.ticket(7)
    assert.equal(ticket, { number: 7, plate: 'AB-12', stops: [1, 2] })
    assert.equal(ticket.plate, 'AB-12')
    assert.equal(await read(ticket, 'number'), 7)
    assert.equal(await echo.numberOf(ticket), 7)
    assert.equal(await echo.same(ticket, ticket), true)
    const other = await make('Ticket', 8, 'CD-34', [])
    assert.equal(await echo.same(ticket, other), false)
    assert.equal(await echo.sum([ticket, other]), 15)
  }))
  const HOLDS = {
    java: { 'Seat.java': 'class Seat { private final String name; private final boolean taken; Seat(String name) { this.name = name; taken = true; } String name() { return name; } boolean isTaken() { return taken; } }' },
    js: { 'seat.js': 'class Seat { #taken = true; constructor(name) { this.title = name } name() { return this.title } get taken() { return this.#taken } }\nmodule.exports = { Seat }' },
  }
  both('reads a value however it’s offered', HOLDS, async (language, files) => {
    await passes(language, files, async ({ make, read, assert }) => {
      const seat = await make('Seat', 'A1')
      assert.equal(await read(seat, 'name'), 'A1')
      assert.equal(await read(seat, 'taken'), true)
    })
    await fails(/^Seat has no price that others can read/, language, files, async ({ make, read }) => { await read(await make('Seat', 'A1'), 'price') })
  })
})

describe('what isn’t there yet', () => {
  both('names a missing class or method', PARK, async (language, files) => {
    await fails(/^There is no class called Barrier yet/, language, files, async ({ make }) => { await make('Barrier') })
    await fails(/^There is no class called CarPak yet.*Did you mean CarPark\?/, language, files, async ({ make }) => { await make('CarPak') })
    await fails(/^CarPark needs a method called leave/, language, files, async ({ make }) => { await (await make('CarPark', 2)).leave('AB-12') })
    await fails(/^CarPark needs a method called entr.*Did you mean enter\?/, language, files, async ({ make }) => { await (await make('CarPark', 2)).entr('AB-12') })
    await fails(/^CarPark needs a method called secret/, language, files, async ({ make }) => { await (await make('CarPark', 2)).secret() })
  })
  it('says what a constructor or method wants, in Java', async () => {
    await fails(/^We need new CarPark\(\), but yours takes \(int places\)/, 'java', PARK.java, async ({ make }) => { await make('CarPark') })
    await fails(/^We call enter\(5, "AB-12"\), but yours takes \(String plate\)/, 'java', PARK.java, async ({ make }) => { await (await make('CarPark', 2)).enter(5, 'AB-12') })
    await fails(/^twice should be static/, 'java', { 'Echo.java': 'class Echo { int twice(int n) { return 2 * n; } }' }, async ({ statics }) => { await statics('Echo').twice(4) })
    await fails(/^Prices is an interface/, 'java', { 'Prices.java': 'interface Prices { int of(int hours); }' }, async ({ make }) => { await make('Prices') })
  })
  it('asks for exports, and for methods instead of values, in JavaScript', async () => {
    await fails(/^Share CarPark with other files, at the end of car-park.js: module.exports = \{ CarPark \}/, 'js', { 'car-park.js': 'class CarPark {}' }, async ({ make }) => { await make('CarPark') })
    await fails(/^free is a value, but it should be a method: free\(\) \{ … \}/, 'js', { 'car-park.js': 'class CarPark { free = 3 }\nmodule.exports = CarPark' }, async ({ make }) => { await (await make('CarPark')).free() })
    await fails(/^twice should be static/, 'js', { 'echo.js': 'class Echo { twice(n) { return 2 * n } }\nmodule.exports = { Echo }' }, async ({ statics }) => { await statics('Echo').twice(4) })
  })
  both('says where the learner’s code went wrong', PARK, async (language, files) => {
    await fails(language === 'java' ? /^CarPark.java, line 17: NullPointerException/ : /^car-park.js, line 15: TypeError/, language, files, async ({ make }) => { await (await make('CarPark', 2)).broken() })
  })
})

describe('refusals', () => {
  both('gives the message', PARK, (language, files) => passes(language, files, async ({ make, refusal, assert }) => {
    const park = await make('CarPark', 1)
    await park.enter('AB-12')
    assert.equal((await refusal(() => park.enter('CD-34'))).message, 'The car park is full')
    assert.ok(/at least one/.test((await refusal(() => make('CarPark', 0))).message), 'the constructor refuses')
    assert.equal((await refusal(() => park.strict(null))).message, 'A plate is needed')
  }))
  both('complains if it went through, or broke by accident', PARK, async (language, files) => {
    await fails(/^A second car should be refused, but it went through/, language, files, async ({ make, refusal }) => { const park = await make('CarPark', 2); await park.enter('AB-12'); await refusal(() => park.enter('CD-34'), 'A second car') })
    await fails(/^That should be refused with a message of its own, but your code broke: .*(line 17: NullPointerException|line 15: TypeError)/, language, files, async ({ make, refusal }) => { const park = await make('CarPark', 2); await refusal(() => park.broken()) })
    await fails(/needs a method called leave/, language, files, async ({ make, refusal }) => { const park = await make('CarPark', 2); await refusal(() => park.leave()) })
  })
})

describe('lists that others get to see', () => {
  both('notices that somebody can change the inside', PARK, async (language, files) => {
    const look = method => async ({ make, meddle }) => { const park = await make('CarPark', 3); await park.enter('AB-12'); await meddle(park, method) }
    await fails(/^Anybody can change what your CarPark keeps/, language, files, look('open'))
    await passes(language, files, look('copy'))
    await passes(language, files, look('locked'))
  })
})

describe('what was done', () => {
  both('is told step by step', PARK, async (language, files) => {
    const { trace } = await fails(/full/, language, files, async ({ make }) => { const park = await make('CarPark', 1); await park.enter('AB-12'); await park.copy(); await park.enter('CD-34') })
    expect(trace.map(t => t.call)).toEqual(['carPark = new CarPark(1)', 'carPark.enter("AB-12")', 'carPark.copy()', 'carPark.enter("CD-34")'])
    expect(trace[1].gave).toBeUndefined()
    expect(trace[2].gave).toBe('["AB-12"]')
    expect(trace[3].threw).toMatch(/Exception: The car park is full|Error: The car park is full/)
  })
  both('shows objects by what they hold', ECHO, async (language, files) => {
    const { trace } = await passes(language, files, async ({ make }) => { const echo = await make('Echo'); await echo.numberOf(await echo.ticket(3)) })
    expect(trace[1].gave).toBe('Ticket { number: 3, plate: "AB-12", stops: [1, 2] }')
    expect(trace[2].call).toBe('echo.numberOf(ticket)')
  })
})

// ---- The new rule ----
const PRICES = { java: { name: 'Prices.java', code: 'interface Prices { int priceFor(int from, int to); }' }, js: { name: 'prices.js', code: 'class Prices { priceFor(from, to) { throw new Error(`${this.constructor.name} needs priceFor(from, to)`) } }\nmodule.exports = { Prices }' } }
const TILL = {
  java: { 'Till.java': 'class Till { private final Prices prices; Till(Prices prices) { this.prices = prices; } int pay(int from, int to) { return prices.priceFor(from, to); } }\nclass Hourly implements Prices { public int priceFor(int from, int to) { return (to - from) * 2; } }' },
  js: { 'till.js': "const { Prices } = require('./prices')\nclass Till { constructor(prices) { this.prices = prices } pay(from, to) { return this.prices.priceFor(from, to) } }\nclass Hourly extends Prices { priceFor(from, to) { return (to - from) * 2 } }\nmodule.exports = { Till, Hourly }" },
}
const RIGID = {
  java: { 'Till.java': 'class Till { private final Prices prices; Till(Prices prices) { this.prices = prices; } int pay(int from, int to) { if (prices instanceof Hourly) return (to - from) * 2; return 0; } }\nclass Hourly implements Prices { public int priceFor(int from, int to) { return (to - from) * 2; } }' },
  js: { 'till.js': "const { Prices } = require('./prices')\nclass Hourly extends Prices { priceFor(from, to) { return (to - from) * 2 } }\nclass Till { constructor(prices) { this.prices = prices } pay(from, to) { return this.prices instanceof Hourly ? (to - from) * 2 : 0 } }\nmodule.exports = { Till, Hourly }" },
}
const FLAT = { java: [{ name: 'Flat.java', code: 'class Flat implements Prices { public int priceFor(int from, int to) { return 5; } }' }], js: [{ name: 'flat.js', code: "const { Prices } = require('./prices')\nclass Flat extends Prices { priceFor() { return 5 } }\nmodule.exports = { Flat }" }] }
const CHECKS = [
  ...works({ name: 'Three hours cost 6', run: async ({ make, assert }) => assert.equal(await (await make('Till', await make('Hourly'))).pay(9, 12), 6) }),
  ...survives({ name: 'A flat price works too', run: async ({ make, assert }) => assert.equal(await (await make('Till', await make('Flat'))).pay(9, 12), 5, 'three hours at a flat price') }),
]
const judge = (language, files) => grade(language, files, CHECKS, { given: [PRICES[language]], rule: { name: 'A flat price', files: FLAT[language] } })

describe('a rule that comes later', () => {
  both('is no trouble for code made of parts', TILL, async (language, files) => {
    const out = await judge(language, files)
    expect(out).toMatchObject({ ok: true, tests: [{ group: 'works', ok: true }, { group: 'rule', ok: true }] })
    expect(scoreBuild(out.tests)).toMatchObject({ passed: true, score: 100, parts: [{ id: 'works' }, { id: 'rule', name: 'It survives a new rule' }] })
  })
  both('is too much for one long if', RIGID, async (language, files) => {
    const out = await judge(language, files)
    expect(out.tests).toMatchObject([{ ok: true }, { group: 'rule', ok: false, message: 'Expected three hours at a flat price to be 5, but got 0' }])
    expect(scoreBuild(out.tests)).toMatchObject({ passed: true, score: 71 })
  })
  both('waits until everything else works', TILL, async (language, files) => {
    const [name, code] = Object.entries(files)[0]
    const out = await judge(language, { [name]: code.replace('* 2', '* 3') })
    expect(out.tests).toMatchObject([{ ok: false }, { group: 'rule', ok: false, waiting: true, message: 'Comes when everything under “It works” passes.' }])
    expect(out.tests[1].trace).toBeUndefined()
  })
  it('says what our class needs if it doesn’t fit any more', async () => {
    const [java, js] = await Promise.all([
      judge('java', { 'Prices.java': 'interface Prices { int priceFor(int from, int to); int nightPrice(); }', 'Till.java': TILL.java['Till.java'].replace('* 2; }', '* 2; } public int nightPrice() { return 1; }') }),
      judge('js', { 'till.js': TILL.js['till.js'].replaceAll('priceFor', 'cost') }),
    ])
    expect(java.tests[1].message).toMatch(/^Our new class can’t work with your code: .*nightPrice/)
    expect(js.tests[1].message).toMatch(/^Our new class can’t work with your code: .*cost is not a function/)
    const gone = await judge('java', { 'Prices.java': 'interface Fares { int priceFor(int from, int to); }', 'Till.java': TILL.java['Till.java'].replaceAll('Prices ', 'Fares ') })
    expect(gone.tests[1].message).toMatch(/^Our new class can’t work with your code: .*Prices/)
  })
})

describe('fields that others can write into', () => {
  const card = (java, js) => ({ java: { 'Card.java': java }, js: { 'card.js': `${js}\nmodule.exports = { Card }` } })
  const ask = async ({ make, closed }) => closed(await make('Card'))
  both('are fine when the class keeps them', card('class Card { private int cents = 5; int cents() { return cents; } }', 'class Card { #cents = 5; cents() { return this.#cents } }'), (language, files) => passes(language, files, ask))
  both('are fine when nothing in it can change', card('class Card { final int cents = 5; final String name = "x"; }', 'class Card { constructor() { this.cents = 5; Object.freeze(this) } }'), (language, files) => passes(language, files, ask))
  both('are fine when the language refuses to write', card('record Card(int cents) { Card() { this(5); } }', 'class Card { #cents = 5; get cents() { return this.#cents } }'), (language, files) => passes(language, files, ask))
  both('are a gap when anybody can set them', card('class Card { int cents = 5; }', 'class Card { cents = 5 }'), (language, files) => fails(/^Anybody can change cents of your Card, without asking the Card\. /, language, files, ask))
  both('are a gap in a parent too', card('class Paper { int cents = 5; } class Card extends Paper { }', 'class Paper { cents = 5 }\nclass Card extends Paper {}'), (language, files) => fails(/Anybody can change cents of your Card/, language, files, ask))
  it('are a gap with an underscore in JavaScript: that’s only a wish', () => fails(/Anybody can change _cents/, 'js', card('', 'class Card { _cents = 5 }').js, ask))
})

describe('files of ours that only the checks need', () => {
  const LOUD = { java: { 'Bell.java': 'interface Listener { void ring(String text); }\nclass Bell { private final Listener listener; Bell(Listener listener) { this.listener = listener; } void press() { listener.ring("ding"); } }' }, js: { 'bell.js': "class Bell { constructor(listener) { this.listener = listener } press() { this.listener.ring('ding') } }\nmodule.exports = { Bell }" } }
  const EAR = { java: [{ name: 'Ear.java', code: 'import java.util.*;\nclass Ear implements Listener { private final List<String> heard = new ArrayList<>(); public void ring(String text) { heard.add(text); } List<String> heard() { return heard; } }' }], js: [{ name: 'ear.js', code: 'class Ear { list = []; ring(text) { this.list.push(text) } heard() { return this.list } }\nmodule.exports = { Ear }' }] }
  both('come along for one check, or for all of them', LOUD, async (language, files) => {
    const run = async ({ make, assert }) => { const ear = await make('Ear'); await (await make('Bell', ear)).press(); assert.equal(await ear.heard(), ['ding']) }
    await passes(language, files, run, { with: EAR[language] })
    const out = await grade(language, files, [{ name: 'check', run }], { with: EAR[language] })
    expect(out.ok).toBe(true)
    await fails(/no class called Ear/, language, files, run)
  })
})
