// Module 5: APIs and data. How programs ask each other for things, and tables that keep them right.
import { asks } from '../../../checks.js'
import { film, travel, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { own, together } from '../../sql/parts.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

const HALL = together(
  own('trips', 'The trips of this week', [['id', 'int primary key'], ['route', 'text not null']], [[1, 'Night train to Porto'], [2, 'Harbour express'], [3, 'Valley local']]),
  own('people', 'Everybody with an account', [['id', 'int primary key'], ['name', 'text not null']], [[1, 'Ann'], [2, 'Ben'], [3, 'Cem'], [4, 'Dee']]),
)
/** Adds a ticket, and gives back its row. */
const sell = (t, trip, person, seat, cents = 900) => t.sql(`INSERT INTO tickets (trip_id, person_id, seat, cents) VALUES (${trip}, ${person}, ${seat}, ${cents}) RETURNING *`)
const values = (trip, person, seat, cents = 900) => `INSERT INTO tickets (trip_id, person_id, seat, cents) VALUES (${[trip, person, seat, cents].map(v => v ?? 'NULL').join(', ')})`

/** Announcements as [id, minute], put on a board in this order. */
const board = async ({ make }, ...rows) => {
  const all = await make('Board')
  for (const [id, minute] of rows) await all.add(id, minute, `Announcement ${id}`)
  return all
}
/** One page: the ids on it, and the way to the next one. */
const turn = async ({ read }, pages, cursor) => {
  const page = await pages.page(cursor)
  const items = await read(page, 'items')
  return { ids: await Promise.all(items.map(a => read(a, 'id'))), next: await read(page, 'next') }
}
/** Goes through all pages. Stops if they never end. */
async function walk(t, pages) {
  const seen = []
  for (let cursor = null, n = 0; n < 20; n++) {
    const { ids, next } = await turn(t, pages, cursor)
    seen.push(ids)
    if (next === null) return seen
    cursor = next
  }
  throw new Error('After 20 pages, there’s still a next one. On the last page, next should be null.')
}

const lessons = {
  'design-api': {
    mode: 'write', file: either('LostPropertyController.java', 'lost-property.js'),
    story: 'The lost property office has five addresses: `/addThing`, `/getThing`, `/listThings`, `/findThings` and `/deleteThing`. All of them answer 200, also when they mean no. Whoever writes an app for it has to guess a lot.',
    learn: [
      'An address names a thing, not what to do with it. `/things` is all of them, and `/things/7` is one. What to do is in the method: `GET` reads, `POST` adds, `PUT` replaces, `DELETE` takes away.',
      'The status is the first thing that a program looks at. 2xx: it worked. 4xx: you asked for something wrong. 5xx: we broke. An error with status 200 gets taken for an answer.',
      'Whoever adds something wants to know where it is now. So answer 201, with its address in the header `Location`.',
      'Answers get lost on the way, and then people press the button again. After two `DELETE`s, everything is as it was after one. The same goes for `GET` and `PUT`. Only `POST` adds something each time.',
    ],
    ...lit(`
@RestController
@RequestMapping("/bikes") ‹1›
class BikeController {
  record Bike(int id, String colour) {}

  private final Map<Integer, Bike> bikes = new ConcurrentHashMap<>();
  private final AtomicInteger last = new AtomicInteger();

  @PostMapping ‹2›
  ResponseEntity<Bike> add(@RequestBody Bike wanted) {
    Bike bike = new Bike(last.incrementAndGet(), wanted.colour());
    bikes.put(bike.id(), bike);
    return ResponseEntity.created(URI.create("/bikes/" + bike.id())).body(bike); ‹3›
  }

  @GetMapping("/{id}") ‹4›
  ResponseEntity<Bike> one(@PathVariable int id) {
    System.out.println("Somebody asks for bike " + id);
    if (!bikes.containsKey(id)) return ResponseEntity.notFound().build(); ‹5›
    return ResponseEntity.ok(bikes.get(id)); ‹4›
  }
}

// POST /bikes {"colour": "red"}
// GET /bikes/1
// GET /bikes/9
`, `
const express = require('express')

const app = express()
app.use(express.json())
const bikes = new Map()
let last = 0

app.post('/bikes', (req, res) => { ‹1,2›
  const bike = { id: ++last, colour: req.body.colour }
  bikes.set(bike.id, bike)
  res.status(201).location(\`/bikes/\${bike.id}\`).json(bike) ‹3›
})

app.get('/bikes/:id', (req, res) => { ‹4›
  const bike = bikes.get(Number(req.params.id))
  if (!bike) return res.status(404).json({ error: 'There’s no such bike' }) ‹5›
  res.json(bike) ‹4›
})

app.listen(3000, async () => {
  const headers = { 'Content-Type': 'application/json' }
  const added = await fetch('http://localhost:3000/bikes', { method: 'POST', headers, body: '{"colour":"red"}' })
  console.log(added.status, added.headers.get('Location'))
  const missing = await fetch('http://localhost:3000/bikes/9')
  console.log(missing.status, await missing.json())
})
`, on => travel(['somebody’s app', 'your API'],
      [on(1), 1, '/bikes', 'The address is a noun, in the plural: all bikes. It stays the same, whatever people do with them.'],
      [on(2), 1, 'POST /bikes', '`POST` means: add one to them. So nobody needs an address called /addBike.'],
      [on(3), 0, '201, Location: /bikes/1', '201 says that something new is there, and `Location` says where.', { tone: 'good' }],
      [on(4), 0, '200, the red bike', 'With that address, anybody can look at it.', { tone: 'good' }],
      [on(5), 0, '404', 'There’s no bike 9. The app only has to look at the status to know that.', { tone: 'bad' }],
    )),
    task: 'Give the office a proper API, and take the old addresses out. `POST /things` with `{"what": "umbrella", "where": "platform 4"}` adds one: 201, its `Location`, and the thing. Without a `what`, that’s 400. `GET /things` lists all of them, and `GET /things?what=umbrella` only the umbrellas. `GET /things/7` shows one, or answers 404. `DELETE /things/7` means that somebody picked it up: 204, the second time as well.',
    given: [file('LostThings.java lost-things.js', `
/** Something that was found. */
record Thing(int id, String what, String where) {}

/** Everything that nobody has picked up yet. */
@Component
class LostThings {
  private final Map<Integer, Thing> things = new TreeMap<>();
  private int last = 0;

  synchronized Thing add(String what, String where) {
    Thing thing = new Thing(++last, what, where);
    things.put(thing.id(), thing);
    return thing;
  }

  synchronized List<Thing> all() {
    return List.copyOf(things.values());
  }

  synchronized Optional<Thing> find(int id) {
    return Optional.ofNullable(things.get(id));
  }

  /** Does nothing if it isn't there. */
  synchronized void remove(int id) {
    things.remove(id);
  }
}
`, `
/** Everything that was found, and that nobody has picked up yet. */
class LostThings {
  #things = new Map()
  #last = 0

  /** Gives back the thing: { id, what, where }. */
  add(what, where) {
    const thing = { id: ++this.#last, what, where }
    this.#things.set(thing.id, thing)
    return thing
  }

  all() {
    return [...this.#things.values()]
  }

  /** The thing with this number, or undefined. */
  find(id) {
    return this.#things.get(id)
  }

  /** Does nothing if it isn't there. */
  remove(id) {
    this.#things.delete(id)
  }
}

module.exports = { LostThings }
`)],
    starter: code(`
@RestController
class LostPropertyController {
  private final LostThings things;

  LostPropertyController(LostThings things) {
    this.things = things;
  }

  record Found(String what, String where) {}

  @PostMapping("/addThing")
  Map<String, Object> add(@RequestBody Found found) {
    return Map.of("ok", true, "thing", things.add(found.what(), found.where()));
  }

  @GetMapping("/listThings")
  List<Thing> list() {
    return things.all();
  }

  @GetMapping("/findThings")
  List<Thing> find(@RequestParam String what) {
    return things.all().stream().filter(t -> t.what().equals(what)).toList();
  }

  @GetMapping("/getThing")
  Object one(@RequestParam int id) {
    Optional<Thing> thing = things.find(id);
    if (thing.isEmpty()) return Map.of("ok", false);
    return thing.get();
  }

  @PostMapping("/deleteThing")
  Map<String, Object> delete(@RequestParam int id) {
    things.remove(id);
    return Map.of("ok", true);
  }
}
`, `
const express = require('express')
const { LostThings } = require('./lost-things')

const things = new LostThings()
const app = express()
app.use(express.json())

app.post('/addThing', (req, res) => {
  const { what, where } = req.body
  res.json({ ok: true, thing: things.add(what, where) })
})

app.get('/listThings', (req, res) => {
  res.json(things.all())
})

app.get('/findThings', (req, res) => {
  res.json(things.all().filter(t => t.what === req.query.what))
})

app.get('/getThing', (req, res) => {
  res.json(things.find(Number(req.query.id)) ?? { ok: false })
})

app.post('/deleteThing', (req, res) => {
  things.remove(Number(req.query.id))
  res.json({ ok: true })
})

module.exports = app
`),
    solution: code(`
@RestController
@RequestMapping("/things")
class LostPropertyController {
  private final LostThings things;

  LostPropertyController(LostThings things) {
    this.things = things;
  }

  record Found(String what, String where) {}

  @PostMapping
  ResponseEntity<Thing> add(@RequestBody Found found) {
    if (found.what() == null || found.what().isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "What was found?");
    }
    Thing thing = things.add(found.what(), found.where());
    return ResponseEntity.created(URI.create("/things/" + thing.id())).body(thing);
  }

  @GetMapping
  List<Thing> list(@RequestParam(required = false) String what) {
    return things.all().stream().filter(t -> what == null || t.what().equals(what)).toList();
  }

  @GetMapping("/{id}")
  Thing one(@PathVariable int id) {
    return things.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void pickedUp(@PathVariable int id) {
    things.remove(id);
  }
}
`, `
const express = require('express')
const { LostThings } = require('./lost-things')

const things = new LostThings()
const app = express()
app.use(express.json())

app.post('/things', (req, res) => {
  const { what, where } = req.body
  if (typeof what !== 'string' || !what.trim()) {
    return res.status(400).json({ error: 'What was found?' })
  }
  const thing = things.add(what, where)
  res.status(201).location(\`/things/\${thing.id}\`).json(thing)
})

app.get('/things', (req, res) => {
  const { what } = req.query
  res.json(things.all().filter(t => what === undefined || t.what === what))
})

app.get('/things/:id', (req, res) => {
  const thing = things.find(Number(req.params.id))
  if (!thing) return res.status(404).json({ error: 'It isn’t here' })
  res.json(thing)
})

app.delete('/things/:id', (req, res) => {
  things.remove(Number(req.params.id))
  res.status(204).end()
})

module.exports = app
`),
    hints: [
      'Two addresses are enough: `/things` for `POST` and `GET`, and «`/things/{id}`¦`/things/:id`» for `GET` and `DELETE`. «Put `@RequestMapping("/things")` above the class, and the rest above the methods.¦»',
      '«`@RequestParam(required = false) String what` is `null` if nobody asks for something special.¦`req.query.what` is `undefined` if nobody asks for something special.» Then all things fit.',
      '«`ResponseEntity.created(URI.create("/things/" + thing.id())).body(thing)`¦`res.status(201).location(…).json(thing)`» sends status, address and thing. For the 204, «put `@ResponseStatus(HttpStatus.NO_CONTENT)` above a `void` method¦end with `res.status(204).end()`».',
    ],
    tests: [
      asks('A new thing gets an address of its own',
        ['POST /things', { send: { what: 'umbrella', where: 'platform 4' }, status: 201, has: { what: 'umbrella', where: 'platform 4' }, that: r => (/\/things\/\d+$/.test(r.headers.location ?? '') ? null : `The header Location should be the address of the new thing, like /things/1, but it’s ${r.headers.location ?? 'missing'}.`), keep: (kept, r) => { kept.at = new URL(r.headers.location, 'http://office').pathname } }],
        [kept => `GET ${kept.at}`, { has: { what: 'umbrella', where: 'platform 4' } }]),
      asks('What isn’t there is 404', ['GET /things/99', { status: 404 }]),
      asks('The list shows everything, or only the umbrellas',
        ['POST /things', { send: { what: 'umbrella', where: 'platform 4' }, status: 201 }],
        ['POST /things', { send: { what: 'hat', where: 'train 12' }, status: 201 }],
        ['POST /things', { send: { what: 'umbrella', where: 'the café' }, status: 201 }],
        ['GET /things', { has: [{ what: 'umbrella' }, { what: 'hat' }, { what: 'umbrella' }] }],
        ['GET /things?what=umbrella', { has: [{ where: 'platform 4' }, { where: 'the café' }] }],
        ['GET /things?what=elephant', { body: [] }]),
      asks('Without a “what”, nothing is added', ['POST /things', { send: { where: 'platform 4' }, status: 400 }], ['POST /things', { send: { what: '  ', where: 'platform 4' }, status: 400 }], ['GET /things', { body: [] }]),
      asks('Picking it up twice is as good as once',
        ['POST /things', { send: { what: 'hat', where: 'train 12' }, status: 201, keep: (kept, r) => { kept.id = r.body.id } }],
        [kept => `DELETE /things/${kept.id}`, { status: 204 }],
        [kept => `DELETE /things/${kept.id}`, { status: 204 }],
        [kept => `GET /things/${kept.id}`, { status: 404 }]),
      asks('The old addresses are gone', ['GET /listThings', { status: 404 }], ['POST /addThing', { send: { what: 'hat', where: 'train 12' }, status: 404 }]),
    ],
    takeaway: 'Nouns in the address, the verb in the method, and the outcome in the status. Whoever knows one good API can use yours at once.',
  },

  'design-names': {
    mode: 'write', file: either('ShortNames.java', 'short-names.js'),
    story: 'Three billion parcels a year, and each needs a name that fits on a small label. In numbers, that’s ten digits. In letters and digits, it’s only six signs.',
    learn: [
      'With ten digits, each place counts ten times as much as the one behind it. With the 62 signs `0–9`, `A–Z` and `a–z`, it’s 62 times.',
      '`number % 62` is the last sign, and «`number / 62`¦`Math.floor(number / 62)`» is what’s left for the places in front. Go on until nothing is left.',
      'That’s a lot of names: six signs make 57 billion of them, and seven make 3.5 trillion. «An `int` ends at 2 billion, so take a `long`.¦JavaScript counts whole numbers exactly up to 9 quadrillion, and that’s far enough.»',
      'If you simply count up, everybody can guess the name after theirs. So web addresses use random ones, and look whether they’re taken. But short is never secret: what nobody may see needs a password.',
    ],
    ...lit(`
class Main {
  static final String SIGNS = "0123456789ABCDEF"; ‹1›

  public static void main(String[] args) {
    int number = 2026;
    String name = "";
    while (number > 0) { ‹5›
      name = SIGNS.charAt(number % 16) + name; ‹2,3,4›
      number = number / 16; ‹2,3,4›
    }
    System.out.println(name); ‹5›
  }
}
`, `
const SIGNS = '0123456789ABCDEF' ‹1›

let number = 2026
let name = ''
while (number > 0) { ‹5›
  name = SIGNS[number % 16] + name ‹2,3,4›
  number = Math.floor(number / 16) ‹2,3,4›
}
console.log(name) ‹5›
`, on => watch(
      [on(1), 'Here are 16 signs. After the 9, it goes on with letters: A is 10, and F is 15.', { number: 2026, name: '' }],
      [on(2), '2026 is 126 times 16, and 10 is left over. The sign for 10 is A.', { number: 126, name: 'A' }],
      [on(3), '126 is 7 times 16, and 14 is left over. That’s an E, in front of the A.', { number: 7, name: 'EA' }],
      [on(4), '7 is smaller than 16, so it’s the first sign.', { number: 0, name: '7EA' }],
      [on(5), 'Nothing is left. Four digits have become three signs, and with 62 of them, it’s even shorter.', { answer: '7EA' }],
    )),
    task: '`nameOf(number)` writes a number with the 62 signs, and `numberOf(name)` turns it back. So 61 is `z`, 62 is `10`, and 0 is `0`. Refuse numbers below 0, and names that are empty or have other signs in them. `lengthFor(many)` says how many signs you need for at least `many` different names: 1 for up to 62, and 2 from 63 on.',
    starter: code(`
class ShortNames {
  private static final String SIGNS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

  String nameOf(long number) {
    return String.valueOf(number);
  }

  long numberOf(String name) {
    return Long.parseLong(name);
  }

  int lengthFor(long many) {
    return 10;
  }
}
`, `
const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

class ShortNames {
  nameOf(number) {
    return String(number)
  }

  numberOf(name) {
    return Number(name)
  }

  lengthFor(many) {
    return 10
  }
}

module.exports = { ShortNames }
`),
    solution: code(`
class ShortNames {
  private static final String SIGNS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  private static final int BASE = SIGNS.length();

  String nameOf(long number) {
    if (number < 0) throw new IllegalArgumentException("There's no name for " + number);
    StringBuilder name = new StringBuilder();
    long left = number;
    do {
      name.append(SIGNS.charAt((int) (left % BASE)));
      left /= BASE;
    } while (left > 0);
    return name.reverse().toString();
  }

  long numberOf(String name) {
    if (name.isEmpty()) throw new IllegalArgumentException("A name needs at least one sign");
    long number = 0;
    for (char sign : name.toCharArray()) {
      int value = SIGNS.indexOf(sign);
      if (value < 0) throw new IllegalArgumentException(name + " has a sign that no name has: " + sign);
      number = number * BASE + value;
    }
    return number;
  }

  int lengthFor(long many) {
    int length = 1;
    for (long names = BASE; names < many; names *= BASE) length++;
    return length;
  }
}
`, `
const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const BASE = SIGNS.length

class ShortNames {
  nameOf(number) {
    if (number < 0) throw new Error(\`There’s no name for \${number}\`)
    let name = ''
    let left = number
    do {
      name = SIGNS[left % BASE] + name
      left = Math.floor(left / BASE)
    } while (left > 0)
    return name
  }

  numberOf(name) {
    if (name === '') throw new Error('A name needs at least one sign')
    let number = 0
    for (const sign of name) {
      const value = SIGNS.indexOf(sign)
      if (value < 0) throw new Error(\`\${name} has a sign that no name has: \${sign}\`)
      number = number * BASE + value
    }
    return number
  }

  lengthFor(many) {
    let length = 1
    for (let names = BASE; names < many; names *= BASE) length++
    return length
  }
}

module.exports = { ShortNames }
`),
    hints: [
      'Start like the example, with 62 in place of 16. For 0, the loop would do nothing at all. `do { … } while (…)` goes round at least once.',
      'Back again, from the left: `number = number * 62 + value` for each sign. `SIGNS.indexOf(sign)` is its value, or -1 if there’s no such sign.',
      'For `lengthFor`, start with one sign and 62 names. As long as that’s fewer than `many`, add a sign, and take the names times 62.',
    ],
    tests: [
      check('Numbers become names', async ({ make, assert }) => {
        const names = await make('ShortNames')
        for (const [number, name] of [[7, '7'], [61, 'z'], [62, '10'], [2026, 'Wg'], [3_521_614_606_207, 'zzzzzzz']]) assert.equal(await names.nameOf(number), name, `the name of ${number}`)
      }),
      check('Zero has a name too', async ({ make, assert }) => { const names = await make('ShortNames'); assert.equal(await names.nameOf(0), '0', 'the name of 0') }),
      check('Names become numbers again', async ({ make, assert }) => {
        const names = await make('ShortNames')
        for (const number of [0, 1, 61, 62, 3843, 3844, 123_456_789_012]) assert.equal(await names.numberOf(await names.nameOf(number)), number, `${number}, turned into a name and back,`)
        assert.equal([await names.numberOf('a'), await names.numberOf('A')], [36, 10], 'the numbers of a and A')
      }),
      check('What makes no sense is refused', async ({ make, refusal }) => {
        const names = await make('ShortNames')
        await refusal(() => names.nameOf(-1), 'A name for -1')
        await refusal(() => names.numberOf(''), 'An empty name')
        await refusal(() => names.numberOf('ab-c'), 'The name ab-c')
      }),
      check('It knows how long the names have to be', async ({ make, assert }) => {
        const names = await make('ShortNames')
        for (const [many, length] of [[1, 1], [62, 1], [63, 2], [3844, 2], [3845, 3], [3_000_000_000, 6], [3_521_614_606_208, 7], [3_521_614_606_209, 8]]) assert.equal(await names.lengthFor(many), length, `the length for ${many.toLocaleString('en')} names`)
      }),
    ],
    takeaway: 'Seven signs name 3.5 trillion things. Work out first how many you’ll ever have, and then how long the names must be.',
  },

  'design-tables': {
    kind: 'sql', mode: 'write', railway: false, tables: [], ...HALL,
    story: 'Seat 14 on the night train was sold to three people. One ticket cost minus four euros, and another one belongs to nobody. The program had a bug. But the table let it happen.',
    learn: [
      'Programs have bugs, and next year a second one will write into the same table. What the table refuses, none of them can get wrong.',
      '`REFERENCES people` only takes the ids of people who exist. `NOT NULL` wants a value. `CHECK (…)` is a rule of your own. And `UNIQUE (a, b)` lets each pair in once.',
      '`GENERATED ALWAYS AS IDENTITY` has the database number the rows. Two programs at once then never pick the same number.',
      'A primary key and `UNIQUE` come with an index. For other questions that are asked all day long, add one yourself. It makes them fast, but every write a little slower. So each index needs a question that it’s for.',
    ],
    example: `CREATE TABLE lockers (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id int NOT NULL REFERENCES people,
  number int NOT NULL CHECK (number BETWEEN 1 AND 40),
  day date NOT NULL,
  UNIQUE (number, day)
);
CREATE INDEX lockers_by_person ON lockers (person_id);

INSERT INTO lockers (person_id, number, day)
VALUES (1, 12, '2026-03-04'), (2, 12, '2026-03-05')
RETURNING *;`,
    visual: film('lockers', ['id', 'person_id', 'number', 'day'], [{ key: 1, id: 1, person_id: 1, number: 12, day: '2026-03-04' }, { key: 2, id: 2, person_id: 2, number: 12, day: '2026-03-05' }])
      .step([2, 10, 11], 'Two people rent a locker. The database numbers the rows by itself.')
      .step([3], 'Somebody writes a row for person 9. There’s no such person, so it doesn’t get in.', ({ rows }) => ({ rows: [...rows, { key: 'a', id: '–', person_id: 9, number: 3, day: '2026-03-04' }], off: ['a'], hot: ['person_id'] }))
      .step([4], 'There are only 40 lockers. The check refuses number 99.', ({ rows }) => ({ rows: [...rows.slice(0, 2), { key: 'b', id: '–', person_id: 3, number: 99, day: '2026-03-04' }], off: ['b'], hot: ['number'] }))
      .step([6], 'Locker 12 is taken on 4 March. On 5 March, the pair was a different one, so that was fine.', ({ rows }) => ({ rows: [...rows.slice(0, 2), { key: 'c', id: '–', person_id: 3, number: 12, day: '2026-03-04' }], off: ['c'], hot: ['number', 'day'] }))
      .step([8], 'People ask for their own lockers all day. With an index, the database finds them without reading every row.', ({ rows }) => ({ rows: rows.slice(0, 2), hot: ['person_id'] })).done(),
    task: 'Create the table `tickets`, so that last week can’t happen again. The database chooses the `id`. `trip_id` and `person_id` say what it’s for and whose it is. `seat` is from 1 to 80, and `cents` is the price, never below 0. None of them may be missing, and each seat is sold once per trip. All day long, people look up their own tickets, so make that fast.',
    starter: `CREATE TABLE tickets (
  id int,
  trip_id int,
  person_id int,
  seat int,
  cents int
);
`,
    solution: `CREATE TABLE tickets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id int NOT NULL REFERENCES trips,
  person_id int NOT NULL REFERENCES people,
  seat int NOT NULL CHECK (seat BETWEEN 1 AND 80),
  cents int NOT NULL CHECK (cents >= 0),
  UNIQUE (trip_id, seat)
);

CREATE INDEX tickets_by_person ON tickets (person_id);
`,
    hints: [
      'Go through the columns one by one, as in the example. `id` gets `GENERATED ALWAYS AS IDENTITY PRIMARY KEY`, and the two that point to something get `NOT NULL REFERENCES …`.',
      '`seat int NOT NULL CHECK (seat BETWEEN 1 AND 80)`, and the same way for `cents >= 0`. For “once per trip”, it takes a pair: `UNIQUE (trip_id, seat)`.',
      'After the table comes `CREATE INDEX tickets_by_person ON tickets (person_id);`.',
    ],
    tests: [
      check('A proper ticket gets in, and gets a number', async t => {
        const [a] = await sell(t, 1, 1, 14)
        const [b] = await sell(t, 1, 2, 15, 0)
        t.assert.ok(a.id !== null && b.id !== null && a.id !== b.id, 'Two tickets went in without a number of their own. Let the database choose the id.')
      }),
      check('Every ticket is for a trip and a person that exist', async t => {
        await t.refuses(values(99, 1, 14), 'A ticket for trip 99 went in, but there’s no such trip.')
        await t.refuses(values(1, 99, 14), 'A ticket for person 99 went in, but there’s no such person.')
      }),
      check('Nothing is missing', async t => {
        for (const [row, what] of [[[null, 1, 14], 'trip'], [[1, null, 14], 'person'], [[1, 1, null], 'seat']]) await t.refuses(values(...row), `A ticket without a ${what} went in.`)
        await t.refuses('INSERT INTO tickets (trip_id, person_id, seat) VALUES (1, 1, 14)', 'A ticket without a price went in.')
      }),
      check('Each seat is sold once per trip', async t => {
        await sell(t, 1, 1, 14)
        await t.refuses(values(1, 2, 14), 'Seat 14 of trip 1 was sold twice.')
        await sell(t, 2, 2, 14)
      }),
      check('There are 80 seats, and nobody gets money for travelling', async t => {
        await t.refuses(values(1, 1, 0), 'Seat 0 was sold.')
        await t.refuses(values(1, 1, 81), 'Seat 81 was sold, but there are only 80.')
        await t.refuses(values(1, 1, 14, -400), 'A ticket for minus four euros went in.')
        await sell(t, 1, 1, 1, 0)
        await sell(t, 1, 1, 80)
      }),
      check('Your own tickets are found without reading all of them', async t => {
        await t.sql("INSERT INTO trips SELECT n, 'Trip ' || n FROM generate_series(4, 200) n; INSERT INTO people SELECT n, 'Person ' || n FROM generate_series(5, 2000) n")
        await t.sql('INSERT INTO tickets (trip_id, person_id, seat, cents) SELECT trip, (trip * 80 + seat) % 2000 + 1, seat, 900 FROM generate_series(1, 200) trip, generate_series(1, 80) seat; ANALYZE tickets')
        t.assert.ok(/index/i.test(await t.plan('SELECT * FROM tickets WHERE person_id = 7')), 'With 16,000 tickets, Postgres still reads all of them to find those of one person. Add an index that starts with person_id.')
      }),
    ],
    takeaway: 'A rule in the program holds until somebody forgets it. A rule in the table always holds.',
  },

  'design-cursor': {
    mode: 'write', file: either('Pages.java', 'pages.js'),
    story: 'The announcements come in pages. You read the first one, and in the meantime two new ones are made. You turn the page, and the last two are there again. The next day, somebody deletes one while you read, and you miss one without ever knowing.',
    learn: [
      '“Page 2” means: leave out the first 20. If something new comes in at the top, everything moves down by one, and you see the last one again.',
      'So don’t count. Ask for what comes **after the last one that you’ve seen**. That place stays where it is, whatever happens above it. It’s called a cursor.',
      'It’s faster as well. To leave out 100,000 rows, a database has to walk past all of them. To a cursor, it goes straight, with the help of an index.',
      'The order must be clear. If two have the same time, let the id decide, and put both into the cursor. And fetch one more than you show. Then you know whether there’s another page.',
    ],
    ...lit(`
class Main {
  static final List<Integer> POSTCARDS = new ArrayList<>(List.of(9, 7, 6, 4, 2)); ‹1›

  static List<Integer> after(int last) {
    return POSTCARDS.stream().filter(id -> id < last).limit(2).toList(); ‹2,4›
  }

  public static void main(String[] args) {
    List<Integer> first = after(Integer.MAX_VALUE); ‹2›
    System.out.println(first);
    POSTCARDS.addFirst(11); ‹3›
    System.out.println(after(first.getLast())); ‹4›
    System.out.println(POSTCARDS.stream().skip(2).limit(2).toList()); ‹5›
  }
}
`, `
const postcards = [9, 7, 6, 4, 2] ‹1›

const after = last => postcards.filter(id => id < last).slice(0, 2) ‹2,4›

const first = after(Infinity) ‹2›
console.log(first)
postcards.unshift(11) ‹3›
console.log(after(first.at(-1))) ‹4›
console.log(postcards.slice(2, 4)) ‹5›
`, on => watch(
      [on(1), 'Five postcards, the newest first. Two of them fit on a page.', { postcards: '9, 7, 6, 4, 2' }],
      [on(2), 'The first page has the first two. The last one you’ve seen is number 7.', { 'page 1': '9, 7', cursor: 7 }],
      [on(3), 'Now a new postcard comes in, at the top.', { postcards: '11, 9, 7, 6, 4, 2' }],
      [on(4), 'Page 2 is what comes after 7. The new one changes nothing about that.', { 'page 2': '6, 4', cursor: 4 }],
      [on(5), 'Whoever leaves out the first two instead gets the 7 a second time.', { 'page 2, counted': '7, 6' }],
    )),
    task: 'Write `Pages(board, size)`. `page(cursor)` gives a `Page` with the next `size` announcements in `items`, the newest first: the highest `minute`, and within the same minute the highest `id`. For the first page, the cursor is `null`. `next` is a text that leads to the page after this one, or `null` if nothing comes after it. What the text looks like is up to you. A cursor that can’t be one of yours is refused.',
    given: [file('Board.java board.js', `
record Announcement(int id, int minute, String text) {}

/** @param next leads to the next page, or is null on the last one */
record Page(List<Announcement> items, String next) {}

/** All announcements. They come and go, and are in no particular order. */
class Board {
  private final List<Announcement> all = new ArrayList<>();

  void add(int id, int minute, String text) {
    all.add(new Announcement(id, minute, text));
  }

  void remove(int id) {
    all.removeIf(a -> a.id() == id);
  }

  List<Announcement> all() {
    return List.copyOf(all);
  }
}
`, `
class Page {
  /** @param next leads to the next page, or is null on the last one */
  constructor(items, next) {
    this.items = items
    this.next = next
  }
}

/** All announcements. They come and go, and are in no particular order. */
class Board {
  #all = []

  /** An announcement is { id, minute, text }. */
  add(id, minute, text) {
    this.#all.push({ id, minute, text })
  }

  remove(id) {
    this.#all = this.#all.filter(a => a.id !== id)
  }

  all() {
    return [...this.#all]
  }
}

module.exports = { Page, Board }
`)],
    starter: code(`
class Pages {
  private final Board board;
  private final int size;

  Pages(Board board, int size) {
    this.board = board;
    this.size = size;
  }

  Page page(String cursor) {
    // This counts. What happens when a new announcement comes in between two pages?
    int from = cursor == null ? 0 : Integer.parseInt(cursor);
    List<Announcement> items = board.all().stream()
        .sorted(Comparator.comparing(Announcement::minute).reversed())
        .skip(from)
        .limit(size)
        .toList();
    return new Page(items, String.valueOf(from + size));
  }
}
`, `
const { Page } = require('./board')

class Pages {
  #board
  #size

  constructor(board, size) {
    this.#board = board
    this.#size = size
  }

  page(cursor) {
    // This counts. What happens when a new announcement comes in between two pages?
    const from = Number(cursor ?? 0)
    const items = this.#board.all()
      .sort((a, b) => b.minute - a.minute)
      .slice(from, from + this.#size)
    return new Page(items, String(from + this.#size))
  }
}

module.exports = { Pages }
`),
    solution: code(`
class Pages {
  private static final Comparator<Announcement> OLDEST_FIRST =
      Comparator.comparing(Announcement::minute).thenComparing(Announcement::id);

  private final Board board;
  private final int size;

  Pages(Board board, int size) {
    this.board = board;
    this.size = size;
  }

  Page page(String cursor) {
    Announcement last = cursor == null ? null : placeOf(cursor);
    List<Announcement> found = board.all().stream()
        .filter(a -> last == null || OLDEST_FIRST.compare(a, last) < 0)
        .sorted(OLDEST_FIRST.reversed())
        .limit(size + 1)
        .toList();
    if (found.size() <= size) return new Page(found, null);
    List<Announcement> items = found.subList(0, size);
    return new Page(items, cursorOf(items.getLast()));
  }

  private static String cursorOf(Announcement a) {
    return a.minute() + "-" + a.id();
  }

  /** The place in the order that a cursor stands for. It doesn't matter whether anything is still there. */
  private static Announcement placeOf(String cursor) {
    if (!cursor.matches("[0-9]+-[0-9]+")) throw new IllegalArgumentException("This isn't one of our cursors: " + cursor);
    String[] parts = cursor.split("-");
    return new Announcement(Integer.parseInt(parts[1]), Integer.parseInt(parts[0]), "");
  }
}
`, `
const { Page } = require('./board')

const newestFirst = (a, b) => b.minute - a.minute || b.id - a.id
const cursorOf = ({ minute, id }) => \`\${minute}-\${id}\`

/** The place in the order that a cursor stands for. It doesn’t matter whether anything is still there. */
function placeOf(cursor) {
  const [, minute, id] = /^(\\d+)-(\\d+)$/.exec(cursor) ?? []
  if (!id) throw new Error(\`This isn’t one of our cursors: \${cursor}\`)
  return { minute: Number(minute), id: Number(id) }
}

class Pages {
  #board
  #size

  constructor(board, size) {
    this.#board = board
    this.#size = size
  }

  page(cursor) {
    const last = cursor === null ? null : placeOf(cursor)
    const found = this.#board.all()
      .filter(a => !last || newestFirst(last, a) < 0)
      .sort(newestFirst)
      .slice(0, this.#size + 1)
    if (found.length <= this.#size) return new Page(found, null)
    const items = found.slice(0, this.#size)
    return new Page(items, cursorOf(items.at(-1)))
  }
}

module.exports = { Pages }
`),
    hints: [
      'Let the cursor be the minute and the id of the last one on the page, such as `540-17`. The next page begins right after that place.',
      'After it comes whatever has an earlier minute, or the same minute and a smaller id. «One `Comparator` can sort them, and also compare each with the cursor.¦One function can sort them, and also compare each with the cursor.»',
      'Take `size + 1` of them. If you get that many, there’s another page: leave the last one out, and give the cursor of the one before it. Otherwise, `next` is `null`.',
    ],
    tests: [
      check('All of them, page by page', async t => {
        const pages = await t.make('Pages', await board(t, [1, 500], [2, 510], [5, 545], [4, 530], [3, 520]), 2)
        t.assert.equal(await walk(t, pages), [[5, 4], [3, 2], [1]], 'the ids on the pages')
      }),
      check('Three in the same minute', async t => {
        const pages = await t.make('Pages', await board(t, [1, 500], [4, 510], [2, 510], [3, 510], [5, 505]), 2)
        t.assert.equal(await walk(t, pages), [[4, 3], [2, 5], [1]], 'the ids on the pages, with 2, 3 and 4 in the same minute,')
      }),
      check('A new one doesn’t move the pages', async t => {
        const all = await board(t, [1, 500], [2, 510], [3, 520], [4, 530])
        const pages = await t.make('Pages', all, 2)
        const first = await turn(t, pages, null)
        await all.add(5, 540, 'Announcement 5')
        await all.add(6, 530, 'Announcement 6')
        t.assert.equal([first.ids, (await turn(t, pages, first.next)).ids], [[4, 3], [2, 1]], 'both pages, with two new announcements in between,')
      }),
      check('One that’s gone doesn’t either', async t => {
        const all = await board(t, [1, 500], [2, 510], [3, 520], [4, 530], [5, 540])
        const pages = await t.make('Pages', all, 2)
        const first = await turn(t, pages, null)
        await all.remove(4)
        t.assert.equal((await turn(t, pages, first.next)).ids, [3, 2], 'page 2, after the last one of page 1 was deleted,')
      }),
      check('It knows when it’s over', async t => {
        const pages = await t.make('Pages', await board(t, [1, 500], [2, 510], [3, 520], [4, 530]), 2)
        t.assert.equal(await walk(t, pages), [[4, 3], [2, 1]], 'the pages of four announcements, without an empty one at the end,')
        const none = await t.make('Pages', await t.make('Board'), 2)
        t.assert.equal(await turn(t, none, null), { ids: [], next: null }, 'the only page of an empty board')
      }),
      check('Any other cursor is refused', async t => {
        const pages = await t.make('Pages', await board(t, [1, 500], [2, 510], [3, 520]), 2)
        await t.refusal(() => pages.page('nonsense'), 'The cursor “nonsense”')
        await t.refusal(() => pages.page(''), 'An empty cursor')
      }),
    ],
    takeaway: 'Don’t count from the top, go on from the last one. That’s right while things change, and fast on page 5,000.',
  },

  'design-stateless': {
    mode: 'write', file: either('ShopServer.java', 'shop-server.js'),
    story: 'Since Monday, the station’s shop runs on two servers. People put a sandwich in their basket, look at it, and it’s empty. They look once more, and the sandwich is back.',
    learn: [
      'A load balancer sends each request to whichever server is free. What one of them keeps in its own memory, the others know nothing about. And after a restart, it doesn’t either.',
      'So a server keeps nothing for itself that matters. That’s called stateless. What people do goes to a place that all servers share, such as a database, or Redis if it has to be quick.',
      'Then you can add servers at rush hour, and take them away at night. If one breaks, the next one goes on in the middle of a sentence.',
      'Two servers may also work on the same basket at the same moment. Whoever reads it, changes it and writes it back can wipe out what the other did. Look for a method of the store that does it in one step.',
    ],
    ...lit(`
class Counter {
  private int visitors = 0; ‹1›

  int enter() {
    return ++visitors; ‹1,2›
  }
}

class Shared { ‹3›
  private final AtomicInteger visitors = new AtomicInteger();

  int addOne() {
    return visitors.incrementAndGet(); ‹5›
  }
}

class Better {
  private final Shared shared; ‹4›

  Better(Shared shared) {
    this.shared = shared;
  }

  int enter() {
    return shared.addOne(); ‹4,5›
  }
}

class Main {
  public static void main(String[] args) {
    Counter[] own = {new Counter(), new Counter()};
    System.out.println(own[0].enter() + " " + own[1].enter()); ‹2›

    Shared shared = new Shared(); ‹3›
    Better[] servers = {new Better(shared), new Better(shared)}; ‹4›
    System.out.println(servers[0].enter() + " " + servers[1].enter()); ‹5›
  }
}
`, `
class Counter {
  #visitors = 0 ‹1›

  enter() {
    return ++this.#visitors ‹1,2›
  }
}

class Shared { ‹3›
  #visitors = 0

  async addOne() {
    return ++this.#visitors ‹5›
  }
}

class Better {
  #shared ‹4›

  constructor(shared) {
    this.#shared = shared
  }

  async enter() {
    return this.#shared.addOne() ‹4,5›
  }
}

async function main() {
  const own = [new Counter(), new Counter()]
  console.log(own[0].enter(), own[1].enter()) ‹2›

  const shared = new Shared() ‹3›
  const servers = [new Better(shared), new Better(shared)] ‹4›
  console.log(await servers[0].enter(), await servers[1].enter()) ‹5›
}

main()
`, on => watch(
      [on(1), 'Each server counts its visitors in a field of its own.', { 'server 1': 0, 'server 2': 0 }],
      [on(2), 'Two people come, and each goes to another server. Both hear that they’re the first.', { 'server 1': 1, 'server 2': 1 }],
      [on(3), 'So the number moves out, to a place that there’s only one of.', { 'server 1': undefined, 'server 2': undefined, shared: 0 }],
      [on(4), 'The servers only know where it is. They have nothing to lose any more.', { 'server 1': 'asks shared', 'server 2': 'asks shared' }],
      [on(5), 'Adding one is a single step of the shared place. So two at once count as two.', { shared: 2, answer: '1 2' }],
    )),
    task: 'Repair `ShopServer(store)`, so that any number of them can work side by side. `add(visitor, thing)` puts something in a visitor’s basket. `basket(visitor)` lists what’s in it, in the order it was added. `checkOut(visitor)` gives back the things that were bought, and leaves an empty basket. With nothing in it, checking out is refused. Nothing gets lost and nothing is sold twice, even if two servers do something for the same visitor at the same moment.',
    given: [file('SharedStore.java shared-store.js', `
/**
 * One for all servers. A real shop would use Redis here.
 * Each method is a single step: nobody gets in between.
 */
class SharedStore {
  private final Map<String, List<String>> lists = new HashMap<>();

  /** Adds something at the end of a list. */
  synchronized void add(String key, String value) {
    lists.computeIfAbsent(key, k -> new ArrayList<>()).add(value);
  }

  /** The list, or an empty one. */
  synchronized List<String> read(String key) {
    return List.copyOf(lists.getOrDefault(key, List.of()));
  }

  /** Puts a list in the place of the old one. */
  synchronized void write(String key, List<String> values) {
    lists.put(key, new ArrayList<>(values));
  }

  /** Gives back the list, and deletes it. */
  synchronized List<String> take(String key) {
    List<String> values = lists.remove(key);
    return values == null ? List.of() : values;
  }
}
`, `
const moment = () => new Promise(done => { setTimeout(done, 5) })

/**
 * One for all servers. A real shop would use Redis here. Every answer takes a moment.
 * But each method is a single step: nobody gets in between.
 */
class SharedStore {
  #lists = new Map()

  /** Adds something at the end of a list. */
  async add(key, value) {
    await moment()
    this.#lists.set(key, [...(this.#lists.get(key) ?? []), value])
  }

  /** The list, or an empty one. */
  async read(key) {
    await moment()
    return [...(this.#lists.get(key) ?? [])]
  }

  /** Puts a list in the place of the old one. */
  async write(key, values) {
    await moment()
    this.#lists.set(key, [...values])
  }

  /** Gives back the list, and deletes it. */
  async take(key) {
    await moment()
    const values = this.#lists.get(key) ?? []
    this.#lists.delete(key)
    return values
  }
}

module.exports = { SharedStore }
`)],
    starter: code(`
class ShopServer {
  private final SharedStore store;
  private final Map<String, List<String>> baskets = new ConcurrentHashMap<>();

  ShopServer(SharedStore store) {
    this.store = store;
  }

  void add(String visitor, String thing) {
    baskets.computeIfAbsent(visitor, v -> new ArrayList<>()).add(thing);
  }

  List<String> basket(String visitor) {
    return baskets.getOrDefault(visitor, List.of());
  }

  List<String> checkOut(String visitor) {
    List<String> things = basket(visitor);
    baskets.remove(visitor);
    return things;
  }
}
`, `
class ShopServer {
  #store
  #baskets = new Map()

  constructor(store) {
    this.#store = store
  }

  async add(visitor, thing) {
    this.#baskets.set(visitor, [...await this.basket(visitor), thing])
  }

  async basket(visitor) {
    return this.#baskets.get(visitor) ?? []
  }

  async checkOut(visitor) {
    const things = await this.basket(visitor)
    this.#baskets.delete(visitor)
    return things
  }
}

module.exports = { ShopServer }
`),
    solution: code(`
class ShopServer {
  private final SharedStore store;

  ShopServer(SharedStore store) {
    this.store = store;
  }

  void add(String visitor, String thing) {
    store.add(keyOf(visitor), thing);
  }

  List<String> basket(String visitor) {
    return store.read(keyOf(visitor));
  }

  List<String> checkOut(String visitor) {
    List<String> things = store.take(keyOf(visitor));
    if (things.isEmpty()) throw new IllegalStateException("There's nothing in the basket of " + visitor);
    return things;
  }

  private static String keyOf(String visitor) {
    return "basket:" + visitor;
  }
}
`, `
const keyOf = visitor => \`basket:\${visitor}\`

class ShopServer {
  #store

  constructor(store) {
    this.#store = store
  }

  async add(visitor, thing) {
    await this.#store.add(keyOf(visitor), thing)
  }

  async basket(visitor) {
    return this.#store.read(keyOf(visitor))
  }

  async checkOut(visitor) {
    const things = await this.#store.take(keyOf(visitor))
    if (!things.length) throw new Error(\`There’s nothing in the basket of \${visitor}\`)
    return things
  }
}

module.exports = { ShopServer }
`),
    hints: [
      'Take the field `«baskets¦#baskets»` out altogether. Whatever it did, the store does now. Give each visitor a key, such as `basket:ann`.',
      'To put something in, `add` of the store is enough. Whoever takes `read` and then `write` can wipe out what another server has added in between.',
      'For checking out, `take` reads and deletes in one step. If two servers do that at once, only one of them gets the things, and the other one gets an empty list.',
    ],
    tests: [
      check('Whichever server you get, the basket is the same', async ({ make, assert }) => {
        const store = await make('SharedStore')
        const [one, two] = [await make('ShopServer', store), await make('ShopServer', store)]
        await one.add('ann', 'sandwich')
        assert.equal(await two.basket('ann'), ['sandwich'], 'Ann’s basket on the second server')
        await two.add('ann', 'coffee')
        await one.add('ben', 'map')
        assert.equal([await one.basket('ann'), await two.basket('ann')], [['sandwich', 'coffee'], ['sandwich', 'coffee']], 'Ann’s basket on both servers, after each has added something,')
        assert.equal([await two.basket('ben'), await one.basket('cem')], [['map'], []], 'the baskets of Ben, and of Cem, who has none,')
      }),
      check('A restart loses nothing', async ({ make, assert }) => {
        const store = await make('SharedStore')
        await (await make('ShopServer', store)).add('ann', 'sandwich')
        assert.equal(await (await make('ShopServer', store)).basket('ann'), ['sandwich'], 'Ann’s basket on a server that has just started')
      }),
      check('After checking out, it’s empty everywhere', async ({ make, assert, refusal }) => {
        const store = await make('SharedStore')
        const [one, two] = [await make('ShopServer', store), await make('ShopServer', store)]
        await one.add('ann', 'sandwich')
        await one.add('ann', 'coffee')
        await one.add('ben', 'map')
        assert.equal(await two.checkOut('ann'), ['sandwich', 'coffee'], 'what Ann bought')
        assert.equal([await one.basket('ann'), await one.basket('ben')], [[], ['map']], 'the baskets of Ann and Ben after that')
        await refusal(() => one.checkOut('ann'), 'Checking out again, with an empty basket,')
      }),
      check('Two servers add something at the same moment', t => t.together({
        start: async ({ make }) => { const store = await make('SharedStore'); return [await make('ShopServer', store), await make('ShopServer', store)] },
        callers: [['server 1', s => s[0].add('ann', 'sandwich')], ['server 2', s => s[1].add('ann', 'coffee')]],
        judge: async (results, [one]) => {
          const now = await one.basket('ann')
          if ([...now].sort().join() !== 'coffee,sandwich') return `Ann added a sandwich and a coffee, but her basket has ${now.length ? `only ${now.join(' and ')}` : 'nothing'}.`
        },
      })),
      check('Two servers check out the same basket', t => t.together({
        start: async ({ make }) => { const store = await make('SharedStore'); const both = [await make('ShopServer', store), await make('ShopServer', store)]; await both[0].add('ann', 'sandwich'); return both },
        callers: [['server 1', s => s[0].checkOut('ann')], ['server 2', s => s[1].checkOut('ann')]],
        judge: results => {
          const sold = results.filter(r => !r.error).length
          if (sold !== 1) return sold ? 'Ann pressed the button twice, and one sandwich was sold two times.' : 'Ann has a sandwich in her basket, but neither server sold it.'
        },
      })),
    ],
    takeaway: 'Servers come and go. What matters lives in one place that they share, and changes there in a single step.',
  },
}

export default { lessons, build, test }
