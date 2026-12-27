// The test of module 5.
import { ask, asks } from '../../../checks.js'
import { either } from '../../../language.js'
import { own, together } from '../../sql/parts.js'
import { check, code, file } from '../parts.js'

const OFFICE = together(
  own('rooms', 'The meeting rooms', [['id', 'int primary key'], ['name', 'text not null']], [[1, 'Signal box'], [2, 'Dining car']]),
  own('people', 'Who works here', [['id', 'int primary key'], ['name', 'text not null']], [[1, 'Ann'], [2, 'Ben'], [3, 'Cem']]),
)
const books = (room, person, day, hour, note) => `INSERT INTO bookings (room_id, person_id, day, hour, note) VALUES (${[room, person, day && `'${day}'`, hour, note && `'${note}'`].map(v => v ?? 'NULL').join(', ')})`

/** Guests as [id, name], in no particular order. */
const guests = async ({ make }, ...rows) => {
  const list = await make('Guests')
  for (const [id, name] of rows) await list.add(id, name)
  return list
}
const turn = async ({ read }, pages, cursor) => {
  const page = await pages.page(cursor)
  return { ids: await Promise.all((await read(page, 'items')).map(g => read(g, 'id'))), next: await read(page, 'next') }
}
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

export default {
  questions: [
    ask('A bakery wants an API for its cakes. Which address fits for looking at cake number 12?',
      ['`GET /cakes/12`', '`GET /getCake?id=12`', '`POST /cakes/12/show`', '`GET /cake-service/read/12`'],
      'The address names the thing. `GET` already says that you want to read it.'),
    ask('An API always answers 200, and in the body it says `{"ok": false}` if something went wrong. What’s bad about that?',
      ['Programs look at the status first, and take it for a success', 'The body gets too long', '200 is only for web pages', 'Nothing, as long as it’s written down somewhere'],
      'Browsers, monitoring and every tool in between go by the status. An error with a 200 is counted, and sometimes even cached, as a good answer.'),
    ask('Somebody asks for order 81. It exists, but the program breaks while reading it. Which status is right?',
      ['500, as it’s our fault', '404, as there’s nothing to show', '400, as the request didn’t work', '200, with an apology'],
      '4xx tells the other side to change its request. Here, the request was fine. With a 5xx, they know that trying again later makes sense.'),
    ask('A phone sends a request, and the connection breaks before the answer comes. Which request can it simply send again?',
      ['`PUT /profile/photo`', '`POST /orders`', '`POST /messages`', '`POST /payments`'],
      'After two `PUT`s, the photo is the same as after one. After two `POST`s, there may be two orders.'),
    ask('What does `Location` say in a 201 answer?',
      ['Where the new thing can be found', 'Which country the server is in', 'Which page the browser should go to next', 'Where the request came from'],
      'Whoever added something gets its address right away, and doesn’t have to put it together.'),
    ask('How many different names are there with four signs out of 62?',
      ['About 15 million', 'About 15 thousand', '248', 'About 15 billion'],
      '62 × 62 × 62 × 62 is 14,776,336. Each sign more multiplies that by 62. It’s not 4 × 62.'),
    ask('A shop numbers its orders 5001, 5002, 5003, and puts the number in the address of the bill. Anybody can open it. What’s the real mistake?',
      ['Nobody checks whose bill it is', 'The numbers are too short', 'The numbers should go down, not up', 'They should be written with 62 signs'],
      'Long random names are harder to guess, but they get forwarded and saved. What’s private needs a check who is asking.'),
    ask('Two programs write to the same table. One checks that prices aren’t negative, the other one forgot. Where does the rule belong?',
      ['Into the table, as a `CHECK`', 'Into both programs, copied carefully', 'Into a third program that cleans up at night', 'Onto the web page'],
      'All writes come past the table. A rule there can’t be forgotten.'),
    ask('What does `UNIQUE (room, day)` let in?',
      ['Room 3 on Monday, and room 3 on Tuesday', 'Room 3 on Monday, twice', 'Each room only once, for ever', 'Each day only once, for all rooms'],
      'The pair has to be new, not each part of it.'),
    ask('Your program first looks whether the name “anna” is free, and then writes it. The table has no rule. What can go wrong?',
      ['Two people look at the same moment, and both get it', 'The name gets written in capitals', 'Looking makes the table slower and slower', 'Nothing, as it looked first'],
      'Between looking and writing, somebody else can come along. With `UNIQUE` in the table, you can simply write, and hear no if it’s taken.'),
    ask('People look up their own orders all the time, and there are ten million of them. What helps most?',
      ['An index on the column that says whose it is', 'An index on every column', 'A `CHECK` on the price', 'A second table with the same rows'],
      'It answers exactly this question. Indexes that nobody uses only make writing slower.'),
    ask('A list shows 20 messages per page, with “leave out the first 20” for page 2. While you read page 1, three new ones come in. What do you see on page 2?',
      ['The last three of page 1 again', 'Three messages less', 'The three new ones', 'Exactly what comes after page 1'],
      'Everything has moved down by three. If you ask for what comes after the last one you’ve seen, nothing moves.'),
    ask('A list is sorted by date, and the cursor only holds the date. When does that go wrong?',
      ['If several have the same date, and the page ends between them', 'If the list is empty', 'If somebody reads the pages backwards in time', 'If the date is in another time zone'],
      '“Everything before this date” leaves out the rest of that date. With the id as a second value, the order is clear.'),
    ask('Which of these can a server keep in its own memory, if there are five servers?',
      ['A copy of the price list that may be a minute old', 'What’s in your basket', 'Who is signed in', 'How many tickets are left'],
      'A copy that anybody can fetch again does no harm. The others are only right if all servers see the same.'),
    ask('Two servers share a store. Both read a basket with one thing in it, add one, and write it back. What’s in the basket?',
      ['Two things, as one of them was wiped out', 'Three things, as the store is shared', 'One thing, as both were refused', 'Four things, as both wrote two'],
      'Sharing alone isn’t enough. Whoever writes last puts back an old basket plus their own thing. The store needs a step such as “add to this list”.'),
  ],
  tasks: [
    {
      name: 'A place in the class', file: either('ClassController.java', 'classes.js'),
      task: 'In the gym’s app, people press “Join” twice, because the first answer got lost. Then they’re on the list twice, and take somebody’s place. Repair it. `PUT /classes/yoga/people/ann` signs Ann up and answers 204, however often it’s sent. `DELETE` on the same address takes her off the list: also 204, also twice. If the class is full, a new person gets 409, but whoever is in it still gets their 204. `GET /classes/yoga` shows the class. A class that doesn’t exist is 404, for all three.',
      given: [file('GymClasses.java gym-classes.js', `
record GymClass(String id, int places, List<String> people) {}

/** The classes of this week. */
@Component
class GymClasses {
  private final Map<String, GymClass> classes = new HashMap<>();

  GymClasses() {
    classes.put("yoga", new GymClass("yoga", 2, new ArrayList<>()));
    classes.put("boxing", new GymClass("boxing", 1, new ArrayList<>()));
  }

  Optional<GymClass> find(String id) {
    return Optional.ofNullable(classes.get(id));
  }
}
`, `
/** The classes of this week. */
class GymClasses {
  #classes = new Map([
    ['yoga', { id: 'yoga', places: 2, people: [] }],
    ['boxing', { id: 'boxing', places: 1, people: [] }],
  ])

  /** { id, places, people }, or undefined. You may change the list of people. */
  find(id) {
    return this.#classes.get(id)
  }
}

module.exports = { GymClasses }
`)],
      starter: code(`
@RestController
@RequestMapping("/classes/{id}")
class ClassController {
  private final GymClasses classes;

  ClassController(GymClasses classes) {
    this.classes = classes;
  }

  @GetMapping
  GymClass show(@PathVariable String id) {
    return classes.find(id).orElseThrow();
  }

  @PutMapping("/people/{name}")
  void join(@PathVariable String id, @PathVariable String name) {
    classes.find(id).orElseThrow().people().add(name);
  }
}
`, `
const express = require('express')
const { GymClasses } = require('./gym-classes')

const classes = new GymClasses()
const app = express()

app.get('/classes/:id', (req, res) => {
  res.json(classes.find(req.params.id))
})

app.put('/classes/:id/people/:name', (req, res) => {
  classes.find(req.params.id).people.push(req.params.name)
  res.end()
})

module.exports = app
`),
      solution: code(`
@RestController
@RequestMapping("/classes/{id}")
class ClassController {
  private final GymClasses classes;

  ClassController(GymClasses classes) {
    this.classes = classes;
  }

  @GetMapping
  GymClass show(@PathVariable String id) {
    return classes.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }

  @PutMapping("/people/{name}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  synchronized void join(@PathVariable String id, @PathVariable String name) {
    GymClass gymClass = show(id);
    if (gymClass.people().contains(name)) return;
    if (gymClass.people().size() >= gymClass.places()) throw new ResponseStatusException(HttpStatus.CONFLICT);
    gymClass.people().add(name);
  }

  @DeleteMapping("/people/{name}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  synchronized void leave(@PathVariable String id, @PathVariable String name) {
    show(id).people().remove(name);
  }
}
`, `
const express = require('express')
const { GymClasses } = require('./gym-classes')

const classes = new GymClasses()
const app = express()

app.use('/classes/:id', (req, res, next) => {
  req.gymClass = classes.find(req.params.id)
  if (!req.gymClass) return res.status(404).json({ error: 'There’s no such class' })
  next()
})

app.get('/classes/:id', (req, res) => {
  res.json(req.gymClass)
})

app.put('/classes/:id/people/:name', (req, res) => {
  const { people, places } = req.gymClass
  if (!people.includes(req.params.name)) {
    if (people.length >= places) return res.status(409).json({ error: 'The class is full' })
    people.push(req.params.name)
  }
  res.status(204).end()
})

app.delete('/classes/:id/people/:name', (req, res) => {
  const { people } = req.gymClass
  const at = people.indexOf(req.params.name)
  if (at >= 0) people.splice(at, 1)
  res.status(204).end()
})

module.exports = app
`),
      tests: [
        asks('Joining twice is as good as once', ['PUT /classes/yoga/people/ann', { status: 204 }], ['PUT /classes/yoga/people/ann', { status: 204 }], ['GET /classes/yoga', { body: { id: 'yoga', places: 2, people: ['ann'] } }]),
        asks('A full class says no', ['PUT /classes/boxing/people/ann', { status: 204 }], ['PUT /classes/boxing/people/ben', { status: 409 }], ['GET /classes/boxing', { has: { people: ['ann'] } }]),
        asks('But not to somebody who’s in it', ['PUT /classes/boxing/people/ann', { status: 204 }], ['PUT /classes/boxing/people/ann', { status: 204 }]),
        asks('Leaving makes room, and twice is fine too',
          ['PUT /classes/boxing/people/ann', { status: 204 }], ['DELETE /classes/boxing/people/ann', { status: 204 }], ['DELETE /classes/boxing/people/ann', { status: 204 }],
          ['PUT /classes/boxing/people/ben', { status: 204 }], ['GET /classes/boxing', { body: { id: 'boxing', places: 1, people: ['ben'] } }]),
        asks('Whoever isn’t in it can leave, and nobody else does', ['PUT /classes/yoga/people/ann', { status: 204 }], ['DELETE /classes/yoga/people/ben', { status: 204 }], ['GET /classes/yoga', { has: { people: ['ann'] } }]),
        asks('There’s no class in sleeping', ['GET /classes/sleeping', { status: 404 }], ['PUT /classes/sleeping/people/ann', { status: 404 }], ['DELETE /classes/sleeping/people/ann', { status: 404 }]),
      ],
    },
    {
      name: 'Codes for vouchers', file: either('VoucherCodes.java', 'voucher-codes.js'),
      task: 'Vouchers have a number, and on the paper there’s a code that people type in. So it only uses 32 clear signs: no 0 or O, and no 1 or I. `codeOf(number)` always gives six of them, with `2` in front if it’s short: 0 is `222222`, 1 is `222223`, and 32 is `222232`. `numberOf(text)` turns a code back into its number. It doesn’t mind small letters, spaces or hyphens, so ` 22-22 3z ` works. Refuse numbers that don’t fit into six signs, and texts that aren’t a code.',
      starter: code(`
class VoucherCodes {
  private static final String SIGNS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

  String codeOf(long number) {
    return String.valueOf(number);
  }

  long numberOf(String text) {
    return Long.parseLong(text);
  }
}
`, `
const SIGNS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

class VoucherCodes {
  codeOf(number) {
    return String(number)
  }

  numberOf(text) {
    return Number(text)
  }
}

module.exports = { VoucherCodes }
`),
      solution: code(`
class VoucherCodes {
  private static final String SIGNS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  private static final int LENGTH = 6;

  String codeOf(long number) {
    if (number < 0) throw new IllegalArgumentException("There's no voucher " + number);
    String code = "";
    long left = number;
    for (int i = 0; i < LENGTH; i++) {
      code = SIGNS.charAt((int) (left % SIGNS.length())) + code;
      left /= SIGNS.length();
    }
    if (left > 0) throw new IllegalArgumentException(number + " needs more than six signs");
    return code;
  }

  long numberOf(String text) {
    String code = text.replaceAll("[ -]", "").toUpperCase();
    if (code.length() != LENGTH) throw new IllegalArgumentException("A code has six signs");
    long number = 0;
    for (char sign : code.toCharArray()) {
      int value = SIGNS.indexOf(sign);
      if (value < 0) throw new IllegalArgumentException("No code has the sign " + sign);
      number = number * SIGNS.length() + value;
    }
    return number;
  }
}
`, `
const SIGNS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const LENGTH = 6

class VoucherCodes {
  codeOf(number) {
    if (number < 0) throw new Error(\`There’s no voucher \${number}\`)
    let code = ''
    let left = number
    for (let i = 0; i < LENGTH; i++) {
      code = SIGNS[left % SIGNS.length] + code
      left = Math.floor(left / SIGNS.length)
    }
    if (left > 0) throw new Error(\`\${number} needs more than six signs\`)
    return code
  }

  numberOf(text) {
    const code = text.replace(/[ -]/g, '').toUpperCase()
    if (code.length !== LENGTH) throw new Error('A code has six signs')
    let number = 0
    for (const sign of code) {
      const value = SIGNS.indexOf(sign)
      if (value < 0) throw new Error(\`No code has the sign \${sign}\`)
      number = number * SIGNS.length + value
    }
    return number
  }
}

module.exports = { VoucherCodes }
`),
      tests: [
        check('Every number gets six signs', async ({ make, assert }) => {
          const codes = await make('VoucherCodes')
          for (const [number, text] of [[0, '222222'], [1, '222223'], [31, '22222Z'], [32, '222232'], [2026, '2223ZC'], [1_073_741_823, 'ZZZZZZ']]) assert.equal(await codes.codeOf(number), text, `the code of ${number}`)
        }),
        check('And every code its number', async ({ make, assert }) => {
          const codes = await make('VoucherCodes')
          for (const number of [0, 5, 32, 2026, 987_654_321, 1_073_741_823]) assert.equal(await codes.numberOf(await codes.codeOf(number)), number, `${number}, turned into a code and back,`)
        }),
        check('People type as they like', async ({ make, assert }) => {
          const codes = await make('VoucherCodes')
          assert.equal([await codes.numberOf('2223zc'), await codes.numberOf('222-3ZC'), await codes.numberOf(' 22 23 zc ')], [2026, 2026, 2026], 'the numbers of 2223zc, 222-3ZC and “ 22 23 zc ”')
        }),
        check('What isn’t a code is refused', async ({ make, refusal }) => {
          const codes = await make('VoucherCodes')
          for (const text of ['', '22222', '2222222', '22220A', '2222O2', '22!222']) await refusal(() => codes.numberOf(text), `The text “${text}”`)
        }),
        check('Numbers that don’t fit are refused', async ({ make, refusal }) => {
          const codes = await make('VoucherCodes')
          await refusal(() => codes.codeOf(1_073_741_824), 'A code for 1,073,741,824, which needs seven signs,')
          await refusal(() => codes.codeOf(-1), 'A code for -1')
        }),
      ],
    },
    {
      kind: 'sql', railway: false, tables: [], ...OFFICE,
      name: 'Who has the room?',
      task: 'Two teams stand in front of the same meeting room, and both have booked it. Create the table `bookings`, which doesn’t let that happen. The database chooses the `id`. `room_id` and `person_id` point to a room and a person that exist. `day` is a date, and `hour` is when the hour begins: from 8 to 19. None of these may be missing. There’s also a `note`, and people may leave it out. A room is booked once per hour. And everybody looks at their own bookings each morning, so that has to be fast.',
      starter: `CREATE TABLE bookings (
  id int,
  room_id int,
  person_id int,
  day date,
  hour int,
  note text
);
`,
      solution: `CREATE TABLE bookings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id int NOT NULL REFERENCES rooms,
  person_id int NOT NULL REFERENCES people,
  day date NOT NULL,
  hour int NOT NULL CHECK (hour BETWEEN 8 AND 19),
  note text,
  UNIQUE (room_id, day, hour)
);

CREATE INDEX bookings_by_person ON bookings (person_id, day);
`,
      tests: [
        check('A booking gets in, with a number, and with or without a note', async t => {
          const [a] = await t.sql(`${books(1, 1, '2026-03-02', 8, 'Breakfast')} RETURNING id`)
          const [b] = await t.sql(`${books(1, 1, '2026-03-02', 19)} RETURNING id`)
          t.assert.ok(a.id !== null && b.id !== null && a.id !== b.id, 'Two bookings went in without a number of their own. Let the database choose the id.')
        }),
        check('Rooms and people have to exist', async t => {
          await t.refuses(books(9, 1, '2026-03-02', 10), 'Room 9 was booked, but there’s no such room.')
          await t.refuses(books(1, 9, '2026-03-02', 10), 'Person 9 has a booking, but there’s no such person.')
        }),
        check('Nothing important is missing', async t => {
          for (const [row, what] of [[[null, 1, '2026-03-02', 10], 'room'], [[1, null, '2026-03-02', 10], 'person'], [[1, 1, null, 10], 'day'], [[1, 1, '2026-03-02', null], 'hour']]) await t.refuses(books(...row), `A booking without ${what === 'hour' ? 'an' : 'a'} ${what} went in.`)
        }),
        check('One room, one hour, one booking', async t => {
          await t.sql(books(1, 1, '2026-03-02', 10))
          await t.refuses(books(1, 2, '2026-03-02', 10), 'Room 1 was booked twice for the same hour.')
          for (const fine of [books(2, 2, '2026-03-02', 10), books(1, 2, '2026-03-03', 10), books(1, 2, '2026-03-02', 11)]) await t.sql(fine)
        }),
        check('Nobody meets at night', async t => {
          await t.refuses(books(1, 1, '2026-03-02', 7), 'The room was booked for 7 o’clock.')
          await t.refuses(books(1, 1, '2026-03-02', 20), 'The room was booked for 20 o’clock.')
        }),
        check('Your own bookings are found without reading all of them', async t => {
          await t.sql("INSERT INTO people SELECT n, 'Person ' || n FROM generate_series(4, 1000) n; INSERT INTO rooms SELECT n, 'Room ' || n FROM generate_series(3, 40) n")
          await t.sql("INSERT INTO bookings (room_id, person_id, day, hour) SELECT room, (room * 367 + d * 12 + h) % 1000 + 1, date '2026-03-01' + d, h FROM generate_series(1, 40) room, generate_series(1, 30) d, generate_series(8, 19) h; ANALYZE bookings")
          t.assert.ok(/index/i.test(await t.plan('SELECT * FROM bookings WHERE person_id = 7')), 'With 14,400 bookings, Postgres still reads all of them to find those of one person. Add an index that starts with person_id.')
        }),
      ],
    },
    {
      name: 'The guest list', file: either('GuestPages.java', 'guest-pages.js'),
      task: 'At the door of a big party, somebody scrolls through the guest list while more guests sign up. Write `GuestPages(guests, size)`. `page(cursor)` gives a `Page` with the next `size` guests in `items`: by `name`, and those with the same name by `id`, the smallest first. The first page has the cursor `null`. `next` is a text that leads to the page after it, or `null` if that was all. Nobody is shown twice or left out, whoever signs up in between. A cursor that can’t be yours is refused.',
      given: [file('Guests.java guests.js', `
record Guest(int id, String name) {}

/** @param next leads to the next page, or is null on the last one */
record Page(List<Guest> items, String next) {}

/** Everybody who's invited, in no particular order. */
class Guests {
  private final List<Guest> all = new ArrayList<>();

  void add(int id, String name) {
    all.add(new Guest(id, name));
  }

  List<Guest> all() {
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

/** Everybody who’s invited, in no particular order. */
class Guests {
  #all = []

  /** A guest is { id, name }. */
  add(id, name) {
    this.#all.push({ id, name })
  }

  all() {
    return [...this.#all]
  }
}

module.exports = { Page, Guests }
`)],
      starter: code(`
class GuestPages {
  private final Guests guests;
  private final int size;

  GuestPages(Guests guests, int size) {
    this.guests = guests;
    this.size = size;
  }

  Page page(String cursor) {
    return new Page(guests.all(), null);
  }
}
`, `
const { Page } = require('./guests')

class GuestPages {
  #guests
  #size

  constructor(guests, size) {
    this.#guests = guests
    this.#size = size
  }

  page(cursor) {
    return new Page(this.#guests.all(), null)
  }
}

module.exports = { GuestPages }
`),
      solution: code(`
class GuestPages {
  private static final Comparator<Guest> BY_NAME = Comparator.comparing(Guest::name).thenComparing(Guest::id);

  private final Guests guests;
  private final int size;

  GuestPages(Guests guests, int size) {
    this.guests = guests;
    this.size = size;
  }

  Page page(String cursor) {
    Guest last = cursor == null ? null : placeOf(cursor);
    List<Guest> found = guests.all().stream()
        .filter(g -> last == null || BY_NAME.compare(g, last) > 0)
        .sorted(BY_NAME)
        .limit(size + 1)
        .toList();
    if (found.size() <= size) return new Page(found, null);
    List<Guest> items = found.subList(0, size);
    Guest end = items.getLast();
    return new Page(items, end.id() + ":" + end.name());
  }

  /** The id comes first, as a name can have any sign in it. */
  private static Guest placeOf(String cursor) {
    int colon = cursor.indexOf(':');
    if (colon < 1 || !cursor.substring(0, colon).matches("[0-9]+")) {
      throw new IllegalArgumentException("This isn't one of our cursors: " + cursor);
    }
    return new Guest(Integer.parseInt(cursor.substring(0, colon)), cursor.substring(colon + 1));
  }
}
`, `
const { Page } = require('./guests')

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id)

/** The id comes first, as a name can have any sign in it. */
function placeOf(cursor) {
  const [, id, name] = /^(\\d+):(.*)$/s.exec(cursor) ?? []
  if (id === undefined) throw new Error(\`This isn’t one of our cursors: \${cursor}\`)
  return { id: Number(id), name }
}

class GuestPages {
  #guests
  #size

  constructor(guests, size) {
    this.#guests = guests
    this.#size = size
  }

  page(cursor) {
    const last = cursor === null ? null : placeOf(cursor)
    const found = this.#guests.all()
      .filter(g => !last || byName(g, last) > 0)
      .sort(byName)
      .slice(0, this.#size + 1)
    if (found.length <= this.#size) return new Page(found, null)
    const items = found.slice(0, this.#size)
    const { id, name } = items.at(-1)
    return new Page(items, \`\${id}:\${name}\`)
  }
}

module.exports = { GuestPages }
`),
      tests: [
        check('By name, page by page', async t => {
          const pages = await t.make('GuestPages', await guests(t, [1, 'Mona'], [2, 'Ann'], [3, 'Zoe'], [4, 'Ben'], [5, 'Kim']), 2)
          t.assert.equal(await walk(t, pages), [[2, 4], [5, 1], [3]], 'the ids on the pages')
        }),
        check('Three guests are called Kim', async t => {
          const pages = await t.make('GuestPages', await guests(t, [7, 'Kim'], [2, 'Kim'], [3, 'Ann'], [5, 'Kim'], [1, 'Lea']), 2)
          t.assert.equal(await walk(t, pages), [[3, 2], [5, 7], [1]], 'the ids on the pages, with three guests called Kim,')
        }),
        check('Any name will do', async t => {
          const pages = await t.make('GuestPages', await guests(t, [1, 'Ann-Marie'], [2, 'Ann'], [3, 'Lee, Kim'], [4, 'O:Neil'], [5, 'van 2 Dijk']), 1)
          t.assert.equal(await walk(t, pages), [[2], [1], [3], [4], [5]], 'the ids on the pages, with names such as Ann-Marie, “Lee, Kim” and O:Neil,')
        }),
        check('New guests don’t move the pages', async t => {
          const all = await guests(t, [1, 'Ann'], [2, 'Ben'], [3, 'Kim'], [4, 'Zoe'])
          const pages = await t.make('GuestPages', all, 2)
          const first = await turn(t, pages, null)
          await all.add(5, 'Amir')
          await all.add(6, 'Lea')
          t.assert.equal([first.ids, (await turn(t, pages, first.next)).ids], [[1, 2], [3, 6]], 'both pages, after Amir and Lea signed up in between,')
        }),
        check('It ends when it’s over', async t => {
          const pages = await t.make('GuestPages', await guests(t, [1, 'Ann'], [2, 'Ben']), 2)
          t.assert.equal(await turn(t, pages, null), { ids: [1, 2], next: null }, 'the only page of two guests')
          t.assert.equal(await turn(t, await t.make('GuestPages', await t.make('Guests'), 2), null), { ids: [], next: null }, 'the only page of an empty list')
        }),
        check('Other cursors are refused', async t => {
          const pages = await t.make('GuestPages', await guests(t, [1, 'Ann'], [2, 'Ben'], [3, 'Kim']), 2)
          await t.refusal(() => pages.page('nonsense'), 'The cursor “nonsense”')
          await t.refusal(() => pages.page(''), 'An empty cursor')
        }),
      ],
    },
  ],
}
