// The build of module 1: a car park with tickets, prices and places.
import { asks, survives, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, drawn, file, neat } from '../parts.js'
import page from './page.js'

/** A car park with the ordinary prices, or with other ones. */
const open = async ({ make }, places = 3, prices) => make('CarPark', places, prices ?? await make('HourlyPrices'))
const evening = async t => open(t, 3, await t.make('EveningPrices', await t.make('HourlyPrices')))
const stay = async (t, park, from, to) => park.leave(await t.read(await park.enter('AB-12', from), 'number'), to)
const costs = (name, ...cases) => check(name, async ({ make, assert }) => {
  const prices = await make('HourlyPrices')
  for (const [from, to, cents, what] of cases) assert.equal(await prices.priceFor(from, to), cents, `the price for ${what}`)
})

export default {
  open: ({ load }) => load('app.js'),
  page,
  intro: 'The car park behind the station has twelve places, one barrier, and a man called Joop who does the sums in his head. Joop retires on Friday. The web page for the barrier is finished. What’s missing are the classes behind it, and they’re yours.',
  steps: [
    '`Ticket` holds a `number`, the `plate` of the car, and the hour it’s here `since`. A ticket never changes. «A record does all of that in one line.¦Others may read all three, so name them just like that.»',
    '`HourlyPrices` works out what a stay costs, in cents: €2.00 for the first hour, €1.50 for every further one, but never more than €12.00 for 24 hours. After 24 hours it starts again: 26 hours cost €12.00 and €3.50. Who leaves within the hour pays for one.',
    '`CarPark` has a number of places and a price list, and it’s made with both. `enter(plate, hour)` gives a `Ticket`, numbered from 1. `leave(number, hour)` gives the cents to pay. `free()` counts the empty places, and `inside()` lists the tickets of the cars that are there, the first one first.',
    'It says no when it’s full, when a car is inside already, when nobody inside has that ticket, and when somebody leaves before they came.',
    'Then open the app next to your code, and drive a few cars in and out. And think ahead: somebody will want other prices.',
  ],
  given: [
    file('Prices.java prices.js', `
/** Works out what a stay costs. */
interface Prices {
  /**
   * Hours are whole, and count on from midnight of the first day: 9 is nine in
   * the morning, and 33 is nine in the morning a day later.
   *
   * @return the price in cents
   */
  int priceFor(int from, int to);
}
`, `
/**
 * Works out what a stay costs. JavaScript has no interfaces, so this class only
 * shows what every price list can do: write \`extends Prices\`, and your own priceFor.
 */
class Prices {
  /**
   * Hours are whole, and count on from midnight of the first day: 9 is nine in
   * the morning, and 33 is nine in the morning a day later. Gives the price in cents.
   */
  priceFor(from, to) {
    throw new Error('Every price list needs a priceFor of its own')
  }
}

module.exports = { Prices }
`),
    file('ParkController.java app.js', `
@Configuration
class ParkConfig {
  static final int PLACES = 12;

  @Bean
  CarPark carPark() {
    return new CarPark(PLACES, new HourlyPrices());
  }
}

/** Turns requests from the web page into calls to the car park. One at a time: that's what synchronized is for. */
@RestController
@RequestMapping("/api")
class ParkController {
  private final CarPark park;
  private int hour = 8;

  ParkController(CarPark park) {
    this.park = park;
  }

  record Arrival(String plate) {}

  @GetMapping("/park")
  synchronized Map<String, Object> show() {
    return Map.of("hour", hour, "places", ParkConfig.PLACES, "free", park.free(), "cars", park.inside());
  }

  @PostMapping("/cars")
  @ResponseStatus(HttpStatus.CREATED)
  synchronized Ticket arrive(@RequestBody Arrival arrival) {
    return park.enter(arrival.plate(), hour);
  }

  @PostMapping("/cars/{number}/leave")
  synchronized Map<String, Integer> leave(@PathVariable int number) {
    return Map.of("cents", park.leave(number, hour));
  }

  /** Nobody wants to wait an hour to see what it costs. */
  @PostMapping("/clock")
  synchronized Map<String, Object> anHourLater() {
    hour++;
    return show();
  }

  /** Whatever the car park refuses comes out here. */
  @ExceptionHandler(RuntimeException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> refused(RuntimeException e) {
    return Map.of("error", String.valueOf(e.getMessage()));
  }
}
`, `
const path = require('node:path')
const express = require('express')
const { CarPark } = require('./car-park')
const { HourlyPrices } = require('./hourly-prices')

// Turns requests from the web page into calls to the car park.
const PLACES = 12
const park = new CarPark(PLACES, new HourlyPrices())
let hour = 8
const show = () => ({ hour, places: PLACES, free: park.free(), cars: park.inside() })

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

app.get('/api/park', (req, res) => {
  res.json(show())
})

app.post('/api/cars', (req, res) => {
  res.status(201).json(park.enter(req.body.plate, hour))
})

app.post('/api/cars/:number/leave', (req, res) => {
  res.json({ cents: park.leave(Number(req.params.number), hour) })
})

// Nobody wants to wait an hour to see what it costs.
app.post('/api/clock', (req, res) => {
  hour++
  res.json(show())
})

// Whatever the car park refuses comes out here.
app.use((err, req, res, next) => {
  res.status(409).json({ error: err.message })
})

module.exports = app
`),
  ],
  adds: either({
    'Ticket.java': `record Ticket() {
  // What does a ticket know?
}
`,
    'HourlyPrices.java': `class HourlyPrices implements Prices {

  @Override
  public int priceFor(int from, int to) {
    return 0;
  }
}
`,
    'CarPark.java': `class CarPark {

  CarPark(int places, Prices prices) {
    // What does a car park have?
  }

  Ticket enter(String plate, int hour) {
    return new Ticket();
  }

  int leave(int number, int hour) {
    return 0;
  }

  int free() {
    return 0;
  }

  List<Ticket> inside() {
    return List.of();
  }
}
`,
  }, {
    'ticket.js': `class Ticket {
  // What does a ticket know?
}

module.exports = { Ticket }
`,
    'hourly-prices.js': `const { Prices } = require('./prices')

class HourlyPrices extends Prices {
  priceFor(from, to) {
    return 0
  }
}

module.exports = { HourlyPrices }
`,
    'car-park.js': `const { Ticket } = require('./ticket')

class CarPark {
  constructor(places, prices) {
    // What does a car park have?
  }

  enter(plate, hour) {
    return new Ticket()
  }

  leave(number, hour) {
    return 0
  }

  free() {
    return 0
  }

  inside() {
    return []
  }
}

module.exports = { CarPark }
`,
  }),
  solution: either({
    'Ticket.java': `record Ticket(int number, String plate, int since) {}
`,
    'HourlyPrices.java': `class HourlyPrices implements Prices {
  private static final int FIRST_HOUR = 200;
  private static final int NEXT_HOUR = 150;
  private static final int WHOLE_DAY = 1200;

  @Override
  public int priceFor(int from, int to) {
    int hours = Math.max(1, to - from);
    return hours / 24 * WHOLE_DAY + priceOfPart(hours % 24);
  }

  /** What's left after the whole days. */
  private int priceOfPart(int hours) {
    if (hours == 0) {
      return 0;
    }
    return Math.min(FIRST_HOUR + (hours - 1) * NEXT_HOUR, WHOLE_DAY);
  }
}
`,
    'CarPark.java': `class CarPark {
  private final int places;
  private final Prices prices;
  private final Map<Integer, Ticket> tickets = new LinkedHashMap<>();
  private int lastNumber = 0;

  CarPark(int places, Prices prices) {
    this.places = places;
    this.prices = prices;
  }

  Ticket enter(String plate, int hour) {
    if (free() == 0) {
      throw new IllegalStateException("The car park is full");
    }
    if (tickets.values().stream().anyMatch(ticket -> ticket.plate().equals(plate))) {
      throw new IllegalArgumentException(plate + " is inside already");
    }
    lastNumber++;
    Ticket ticket = new Ticket(lastNumber, plate, hour);
    tickets.put(lastNumber, ticket);
    return ticket;
  }

  int leave(int number, int hour) {
    Ticket ticket = tickets.get(number);
    if (ticket == null) {
      throw new IllegalArgumentException("Nobody inside has ticket " + number);
    }
    if (hour < ticket.since()) {
      throw new IllegalArgumentException("Nobody can leave before they came");
    }
    int cents = prices.priceFor(ticket.since(), hour);
    tickets.remove(number);
    return cents;
  }

  int free() {
    return places - tickets.size();
  }

  List<Ticket> inside() {
    return List.copyOf(tickets.values());
  }
}
`,
  }, {
    'ticket.js': `class Ticket {
  constructor(number, plate, since) {
    this.number = number
    this.plate = plate
    this.since = since
    Object.freeze(this)
  }
}

module.exports = { Ticket }
`,
    'hourly-prices.js': `const { Prices } = require('./prices')

const FIRST_HOUR = 200
const NEXT_HOUR = 150
const WHOLE_DAY = 1200

class HourlyPrices extends Prices {
  priceFor(from, to) {
    const hours = Math.max(1, to - from)
    return Math.floor(hours / 24) * WHOLE_DAY + this.#priceOfPart(hours % 24)
  }

  /** What’s left after the whole days. */
  #priceOfPart(hours) {
    if (hours === 0) return 0
    return Math.min(FIRST_HOUR + (hours - 1) * NEXT_HOUR, WHOLE_DAY)
  }
}

module.exports = { HourlyPrices }
`,
    'car-park.js': `const { Ticket } = require('./ticket')

class CarPark {
  #places
  #prices
  #tickets = new Map()
  #lastNumber = 0

  constructor(places, prices) {
    this.#places = places
    this.#prices = prices
  }

  enter(plate, hour) {
    if (this.free() === 0) throw new Error('The car park is full')
    if (this.inside().some(ticket => ticket.plate === plate)) throw new Error(\`\${plate} is inside already\`)
    this.#lastNumber++
    const ticket = new Ticket(this.#lastNumber, plate, hour)
    this.#tickets.set(ticket.number, ticket)
    return ticket
  }

  leave(number, hour) {
    const ticket = this.#tickets.get(number)
    if (!ticket) throw new Error(\`Nobody inside has ticket \${number}\`)
    if (hour < ticket.since) throw new Error('Nobody can leave before they came')
    const cents = this.#prices.priceFor(ticket.since, hour)
    this.#tickets.delete(number)
    return cents
  }

  free() {
    return this.#places - this.#tickets.size
  }

  inside() {
    return [...this.#tickets.values()]
  }
}

module.exports = { CarPark }
`,
  }),
  hints: [
    'Start with `Ticket` and `HourlyPrices`. They need nobody else, and you can check them on their own. For the prices, split the hours first: «`hours / 24`¦`Math.floor(hours / 24)`» whole days, and `hours % 24` hours that are left.',
    'A car park has four things: the number of places, the prices, the tickets of the cars inside, and the last number it gave out. A «`LinkedHashMap`¦`Map`» finds a ticket by its number, and remembers who came first.',
    '`CarPark` doesn’t calculate. In `leave` it asks: «`prices.priceFor(ticket.since(), hour)`¦`this.#prices.priceFor(ticket.since, hour)`». Because it takes any `Prices`, it copes with price lists that nobody has written yet.',
  ],
  checks: [
    ...works(
      costs('The first hour costs €2.00, every further one €1.50', [9, 10, 200, 'one hour'], [9, 11, 350, 'two hours'], [9, 12, 500, 'three hours']),
      costs('Leaving within the hour costs one hour', [9, 9, 200, 'a stay from 9 to 9']),
      costs('24 hours never cost more than €12.00', [8, 15, 1100, 'seven hours'], [8, 16, 1200, 'eight hours'], [0, 24, 1200, '24 hours']),
      costs('After 24 hours, it starts again', [9, 35, 1550, '26 hours'], [9, 34, 1400, '25 hours'], [0, 40, 2400, '40 hours'], [9, 57, 2400, '48 hours']),
      check('Every car gets a ticket, numbered from 1', async t => {
        const park = await open(t)
        const [first, second] = [await park.enter('AB-12', 9), await park.enter('CD-34', 10)]
        t.assert.equal([await t.read(first, 'number'), await t.read(first, 'plate'), await t.read(first, 'since')], [1, 'AB-12', 9], 'number, plate and hour of the first ticket')
        t.assert.equal(await t.read(second, 'number'), 2, 'the number of the second ticket')
      }),
      check('It knows how many places are free', async t => {
        const park = await open(t)
        t.assert.equal(await park.free(), 3, 'the free places of an empty car park with 3')
        const number = await t.read(await park.enter('AB-12', 9), 'number')
        t.assert.equal(await park.free(), 2, 'the free places with one car inside')
        await park.leave(number, 10)
        t.assert.equal(await park.free(), 3, 'the free places after the car left')
      }),
      check('When it’s full, nobody gets in', async t => {
        const park = await open(t, 1)
        const number = await t.read(await park.enter('AB-12', 9), 'number')
        await t.refusal(() => park.enter('CD-34', 9), 'A second car, in a car park with one place,')
        await park.leave(number, 10)
        await park.enter('CD-34', 10)
      }),
      check('Leaving costs what the price list says', async t => {
        t.assert.equal(await stay(t, await open(t), 9, 12), 500, 'the price from 9 to 12')
        t.assert.equal(await stay(t, await open(t), 20, 46), 1550, 'the price for a day and two hours')
      }),
      check('A ticket works once, and only for cars that are inside', async t => {
        const park = await open(t)
        const number = await t.read(await park.enter('AB-12', 9), 'number')
        await park.leave(number, 10)
        await t.refusal(() => park.leave(number, 11), 'Leaving twice with one ticket')
        await t.refusal(() => park.leave(99, 11), 'Leaving with ticket 99, which nobody has,')
      }),
      check('The same car can’t come in twice', async t => {
        const park = await open(t)
        const number = await t.read(await park.enter('AB-12', 9), 'number')
        await t.refusal(() => park.enter('AB-12', 10), 'AB-12, which is inside already,')
        await park.leave(number, 11)
        await park.enter('AB-12', 12) // but it may come back
      }),
      check('Nobody leaves before they came', async t => {
        const park = await open(t)
        const number = await t.read(await park.enter('AB-12', 9), 'number')
        await t.refusal(() => park.leave(number, 8), 'Leaving at 8 after coming at 9')
        t.assert.equal(await park.leave(number, 10), 200, 'the price from 9 to 10, asked again afterwards')
      }),
      check('`inside()` lists the cars, the first one first', async t => {
        const park = await open(t)
        const numbers = []
        for (const plate of ['ZZ-99', 'AB-12', 'MM-50']) numbers.push(await t.read(await park.enter(plate, 9), 'number'))
        await park.leave(numbers[1], 10)
        const plates = []
        for (const ticket of await park.inside()) plates.push(await t.read(ticket, 'plate'))
        t.assert.equal(plates, ['ZZ-99', 'MM-50'], 'the plates of the cars inside, after AB-12 left')
      }),
      asks('The app works with your classes',
        ['GET /api/park', { has: { hour: 8, places: 12, free: 12, cars: [] } }],
        ['POST /api/cars', { send: { plate: 'AB-12' }, status: 201, body: { number: 1, plate: 'AB-12', since: 8 } }],
        ['POST /api/clock', { has: { hour: 9, free: 11, cars: [{ number: 1, plate: 'AB-12', since: 8 }] } }],
        ['POST /api/cars/1/leave', { body: { cents: 200 } }],
        ['POST /api/cars/1/leave', { status: 409 }],
      ),
    ),
    ...survives(
      check('Coming in the evening costs €3.00', async t => {
        t.assert.equal(await stay(t, await evening(t), 19, 23), 300, 'the price from 19 to 23, with EveningPrices')
        t.assert.equal(await stay(t, await evening(t), 18, 42), 300, 'the price from 18 to 18 the next day, with EveningPrices')
      }),
      check('Coming during the day costs what it did', async t => t.assert.equal(await stay(t, await evening(t), 9, 12), 500, 'the price from 9 to 12, with EveningPrices')),
      check('The second evening is an evening too', async t => t.assert.equal(await stay(t, await evening(t), 43, 46), 300, 'the price from 19 to 22 on the second day, with EveningPrices')),
    ),
    ...neat(
      { name: 'The car park itself knows no prices', look: all => { const park = bodyOf(all, 'CarPark'); return park !== '' && !/\b(200|150|1200|1[.]5|12[.]0)\b|new \w*Prices/.test(park) }, tip: '`CarPark` should only ask the `Prices` it was given.' },
      drawn('It gets along with any price list', ({ links }) => links.some(l => l.from === 'CarPark' && l.to === 'Prices') && !links.some(l => l.from === 'CarPark' && l.to === 'HourlyPrices'), 'Let `CarPark` keep `Prices`, and never mention `HourlyPrices`.'),
      check('Nobody can change a ticket', async t => t.closed(await (await open(t)).enter('AB-12', 9))),
      check('Nobody can change who is inside', async t => { const park = await open(t); await park.enter('AB-12', 9); await t.closed(park); await t.meddle(park, 'inside') }),
      { name: 'Every class has its own file', look: (all, own) => Object.values(own).every(text => (text.match(/^\s*(?:\w+\s+)*(?:class|record|interface|enum)\s+[A-Z]\w*/gm) ?? []).length <= 1), tip: 'Give each class a file with its name.' },
    ),
  ],
  rule: {
    name: 'Evening prices',
    story: 'It works, and Joop is impressed. But the cinema next door has made us an offer. Whoever comes at six in the evening or later pays €3.00, however long they stay. We’ve written `EveningPrices` for that. It’s a `Prices` like yours, and it asks another price list what happens during the day.',
    files: [
      file('EveningPrices.java evening-prices.js', `
/** From six in the evening, there's one price for everybody. */
class EveningPrices implements Prices {
  private final Prices day;

  EveningPrices(Prices day) {
    this.day = day;
  }

  @Override
  public int priceFor(int from, int to) {
    return from % 24 >= 18 ? 300 : day.priceFor(from, to);
  }
}
`, `
const { Prices } = require('./prices')

/** From six in the evening, there’s one price for everybody. */
class EveningPrices extends Prices {
  #day

  /** @param {Prices} day  the price list for the rest of the day */
  constructor(day) {
    super()
    this.#day = day
  }

  priceFor(from, to) {
    return from % 24 >= 18 ? 300 : this.#day.priceFor(from, to)
  }
}

module.exports = { EveningPrices }
`),
    ],
  },
  home: [
    file('CarParkTest.java car-park.test.js', `
class CarParkTest {
  private final CarPark park = new CarPark(2, new HourlyPrices());

  @Test
  void aStayCostsWhatThePriceListSays() {
    park.enter("AB-12", 9);
    assertEquals(500, park.leave(1, 12));
  }

  @Test
  void nobodyGetsInWhenItIsFull() {
    park.enter("AB-12", 9);
    park.enter("CD-34", 9);
    assertEquals(0, park.free());
    assertThrows(RuntimeException.class, () -> park.enter("EF-56", 9));
  }

  @Test
  void aTicketWorksOnce() {
    park.enter("AB-12", 9);
    park.leave(1, 10);
    assertThrows(RuntimeException.class, () -> park.leave(1, 11));
  }

  @Test
  void theCarParkCopesWithOtherPrices() {
    CarPark cinema = new CarPark(2, new EveningPrices(new HourlyPrices()));
    cinema.enter("AB-12", 19);
    assertEquals(300, cinema.leave(1, 23));
  }
}
`, `
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { CarPark } = require('./car-park')
const { HourlyPrices } = require('./hourly-prices')
const { EveningPrices } = require('./evening-prices')

const open = (prices = new HourlyPrices()) => new CarPark(2, prices)

test('a stay costs what the price list says', () => {
  const park = open()
  park.enter('AB-12', 9)
  assert.equal(park.leave(1, 12), 500)
})

test('nobody gets in when it is full', () => {
  const park = open()
  park.enter('AB-12', 9)
  park.enter('CD-34', 9)
  assert.equal(park.free(), 0)
  assert.throws(() => park.enter('EF-56', 9))
})

test('a ticket works once', () => {
  const park = open()
  park.enter('AB-12', 9)
  park.leave(1, 10)
  assert.throws(() => park.leave(1, 11))
})

test('the car park copes with other prices', () => {
  const park = open(new EveningPrices(new HourlyPrices()))
  park.enter('AB-12', 19)
  assert.equal(park.leave(1, 23), 300)
})
`),
  ],
  // For check:exports: what the project answers at home. [request, body, status, part of the answer]
  live: [
    ['GET /api/park', undefined, 200, '"free":12'],
    ['POST /api/cars', { plate: 'AB-12' }, 201, '"number":1'],
    ['POST /api/cars', { plate: 'AB-12' }, 409, 'inside already'],
    ['POST /api/clock', undefined, 200, '"hour":9'],
    ['POST /api/cars/1/leave', undefined, 200, '"cents":200'],
  ],
  interview: [
    ['Why does `CarPark` get its prices from outside?', 'So that it doesn’t choose them itself. You saw what that’s worth: the evening prices came, and the car park didn’t change. And a test can hand in a price list that’s easy to check.'],
    ['Lorries need two places. What would you change?', 'A ticket would remember how many places it takes, and `free()` would add those up instead of counting tickets. The prices stay as they are, unless lorries pay more. Then `priceFor` has to know the vehicle, and that’s a change of the interface.'],
    ['There’s a monthly pass now. Is that just another `Prices`?', 'Not with this interface: `priceFor(from, to)` doesn’t know whose car it is. Better hand over the whole ticket: `priceFor(ticket, hour)`. Say openly that the interface was too narrow. Interviewers like to hear that more than a trick.'],
    ['Two barriers let cars in at the same moment. What can go wrong?', 'Both ask `free()`, both hear “one place left”, and both let a car in. Asking and taking have to be one step that nobody can get between. That’s what module 4 is about.'],
    ['How do you test a stay that ends after midnight?', 'Easily, because the hour is handed in: `leave(1, 26)`. If the car park asked the clock itself, the test would have to stay up late.'],
    ['Where would you store the tickets, so that a restart doesn’t lose them?', 'In a database, behind a class such as `TicketStore` with `save`, `find` and `remove`. `CarPark` keeps the rules and asks the store. The page and the prices won’t notice.'],
  ],
  takeaway: 'Three small classes, each with one job, and a price list that can be swapped. That’s why a new rule was only a new file.',
}
