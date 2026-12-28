// The test of module 10: where to cut, when to ask, when to tell, and how to change what others rely on.
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { kafkaFiles } from '../kafka.js'
import { check, code, file } from '../parts.js'

/** A service that starts, and answers with what one object knows. */
const appJs = (name, make, route) => ({ name, code: `const express = require('express')
${make}
const app = express()
app.use(express.json())
${route}

async function start() {
  await it.start()
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}

module.exports = { start }
` })

const booking = async (t, answer) => {
  const riders = await t.service('riders', { 'POST /bookings': answer })
  return { riders, client: await t.make('RiderClient', riders.url) }
}
const BOOKED = { status: 201, body: { rider: 'Ben', minutes: 12, bike: 'red' } }

const boarding = async (t, routes = {}) => {
  const trains = await t.service('trains', { 'GET /next/:station': ({ params }) => routes.train ?? { train: `To ${params.station}`, track: 4 } })
  const weather = await t.service('weather', { 'GET /sky/:station': routes.sky ?? { sky: 'fog' } })
  return { trains, weather, board: await t.make('Board', trains.url, weather.url) }
}
const seen = async (board, station) => { const { train, track, sky } = await board.show(station); return { train, track, sky } }

const paying = async (t, bank = { status: 201, body: {} }) => {
  const all = { bank: await t.service('bank', { 'POST /payments': bank }) }
  for (const name of ['mail', 'points', 'stock']) all[name] = await t.service(name, { 'POST /orders': { status: 201, body: {} } })
  return all
}
const pay = (t, body = {}) => t.http('POST', '/payments', { body: { order: 17, guest: 'Ann', total: 900, ...body } })
const count = async (t, station) => (await t.http('GET', `/count/${encodeURIComponent(station)}`)).body?.count

export default {
  questions: [
    ask('Which of these is a good reason to cut one program into several services?',
      ['Two teams get in each other’s way with every release', 'The program has more than 10,000 lines', 'All the big companies do it', 'A call over the network is faster than a method'],
      'A service costs something every day: a network in between, more to start, more to watch. So there has to be a reason that’s worth it. Size alone isn’t one, as a big program can be tidy.'),
    ask('`rewards` has to know what people have ordered. How does it get that?',
      ['From the events of `orders`, or by asking its API', 'It reads the table of `orders`', 'Both write into one table', '`orders` gives it the password of its database'],
      'As soon as somebody else reads your table, you can’t change it any more without asking them. Then the two are one program again.'),
    ask('Ann has ordered a soup for 4.50. Today, it costs 6.00. Where should the 4.50 be?',
      ['In the order, written down when she ordered', 'In the menu, with a date', 'Nowhere, the order asks the menu', 'In the gateway'],
      'It’s what Ann has agreed to, so it belongs to the order. The menu only knows what a soup costs today.'),
    ask('You ask `menu` for dish 7, and the answer is 500. What does your client say to the rest of your program?',
      ['“I couldn’t find out”', '“There’s no dish 7”', '“Dish 7 costs 0”', 'Nothing, it asks until there’s an answer'],
      'With 500, you know nothing about dish 7. Only 404 means that there’s none. If you mix them up, people hear “sold out” while the soup is getting cold.'),
    ask('Four services are each there 99 % of the time, and you need all four for one page. How often does the page work?',
      ['About 96 % of the time', '99 % of the time', 'About 75 % of the time', 'More than 99 %, as they help each other'],
      '0.99 × 0.99 × 0.99 × 0.99 is about 0.96. Each service that you can do without for a moment falls out of that sum.'),
    ask('The page shows a dish, its price and what others think of it. The service with the opinions needs ten seconds today. What should the page do?',
      ['Stop waiting after a short time, and show the rest', 'Wait, so that the page is complete', 'Show an error instead of the page', 'Ask three times, one after the other'],
      'Nobody came for the opinions. A page with a gap after half a second is better than a whole one after ten.'),
    ask('Others use your API. Which change can you make without telling anybody?',
      ['Add a field to the answer', 'Rename a field in the answer', 'Send the price in euros instead of cents', 'Ask for a new field in each request'],
      'Whoever doesn’t know the new field ignores it. The other three break somebody, and the one with the euros does it without any error.'),
    ask('`name` should become `fullName`. What’s the right order?',
      ['Send both, wait until nobody reads `name`, then take it away', 'Rename it on Sunday night, when nobody’s looking', 'Take away `name`, and add `fullName` when somebody complains', 'Send `fullName` on even days, and `name` on odd ones'],
      'Add, move, take away. It’s three small steps, and after each of them, everything works.'),
    ask('What belongs in the gateway in front of all services?',
      ['Who is asking, how often they may, and a number for each request', 'What an order costs', 'Which dishes are sold out', 'A copy of every table'],
      'It’s for what every request needs. What’s about soup belongs to the services that know about soup.'),
    ask('Somebody pays. Which of these does the checkout have to ask, instead of just telling?',
      ['The bank: is there enough money?', 'The mail: please send a receipt', 'The points: Ann gets nine more', 'The statistics: one more sale'],
      'Only the bank’s answer decides how it goes on. The other three can hear of it a moment later, and the checkout doesn’t need anything back.'),
    ask('The kitchen was off for an hour. In that time, there were 40 events in `placed`. What happens when it’s back?',
      ['It goes on where it stopped, and gets all 40', 'It gets only the last one', 'They’re gone, as nobody was listening', '`orders` has to send them again'],
      'Kafka keeps events for days, and each group has a bookmark. That’s why `orders` doesn’t have to know whether anybody is listening.'),
    ask('An event is in a form that your listener doesn’t understand, so it throws an error. What happens?',
      ['The same event comes again, and those behind it wait', 'Kafka repairs it', 'The event is deleted at once', 'Another service gets it instead'],
      'Kafka thinks that you had a bad moment, and lets you try again. If you know that you’ll never need this event, skip it. If you can’t tell, put it aside, and let somebody look at it.'),
    ask('Ann has the number of her order, but it isn’t on the kitchen’s screen yet. A second later, it is. What’s wrong?',
      ['Nothing. With events, the others know it a moment later', 'The kitchen’s database is broken', '`orders` should have waited for the kitchen', 'The event was sent twice'],
      'That’s the price of not waiting for each other. It’s fine for a kitchen. If you can’t live with that moment somewhere, ask instead.'),
  ],
  tasks: [
    {
      name: 'A rider, please', file: either('orders/RiderClient.java', 'orders/rider-client.js'), services: ['orders'], peers: ['riders'],
      task: 'Write `RiderClient(url)`. `book(order)` sends `POST /bookings` with `{ "order": 17 }` to the riders. If the answer is 201, give back a `Ride` with its `rider` and `minutes`. If it’s 409, everybody is on their way, so give back «an empty `Optional`¦`null`». For any other answer, and if there’s none within a second, throw a `RidersAway`.',
      given: [
        either({ name: 'orders/Ride.java', code: '/** Who brings it, and how long that takes. */\nrecord Ride(String rider, int minutes) {}\n' }, undefined),
        file('orders/RidersAway.java orders/riders-away.js', `
/** We couldn't find out whether there's a rider. */
class RidersAway extends RuntimeException {
  RidersAway(String message) {
    super(message);
  }
}
`, `
/** We couldn’t find out whether there’s a rider. */
class RidersAway extends Error {}

module.exports = { RidersAway }
`),
      ],
      starter: code(`
class RiderClient {
  private final RestClient riders;

  RiderClient(String url) {
    this.riders = RestClient.create(url);
  }

  Optional<Ride> book(int order) {
    Ride ride = riders.get().uri("/bookings").retrieve().body(Ride.class);
    return Optional.ofNullable(ride);
  }
}
`, `
const { RidersAway } = require('./riders-away')

class RiderClient {
  #url

  constructor(url) {
    this.#url = url
  }

  async book(order) {
    const answer = await fetch(\`\${this.#url}/bookings\`)
    return answer.json()
  }
}

module.exports = { RiderClient }
`),
      solution: code(`
class RiderClient {
  private final RestClient riders;

  RiderClient(String url) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofSeconds(1));
    this.riders = RestClient.builder().baseUrl(url).requestFactory(limits).build();
  }

  Optional<Ride> book(int order) {
    try {
      Ride ride = riders.post().uri("/bookings")
          .contentType(MediaType.APPLICATION_JSON).body(Map.of("order", order))
          .retrieve().body(Ride.class);
      return Optional.of(ride);
    } catch (HttpClientErrorException.Conflict e) {
      return Optional.empty();
    } catch (RestClientException e) {
      throw new RidersAway("The riders didn't tell us: " + e.getMessage());
    }
  }
}
`, `
const { RidersAway } = require('./riders-away')

class RiderClient {
  #url

  constructor(url) {
    this.#url = url
  }

  async book(order) {
    let answer
    try {
      answer = await fetch(\`\${this.#url}/bookings\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order }),
        signal: AbortSignal.timeout(1000),
      })
    } catch (e) {
      throw new RidersAway(\`Nobody answers: \${e.message}\`)
    }
    if (answer.status === 409) return null
    if (!answer.ok) throw new RidersAway(\`The riders answered \${answer.status}\`)
    return answer.json()
  }
}

module.exports = { RiderClient }
`),
      tests: [
        check('A rider is booked', async t => {
          const { riders, client } = await booking(t, BOOKED)
          const ride = await client.book(17)
          t.assert.equal([ride?.rider, ride?.minutes], ['Ben', 12], 'the rider and the minutes')
          t.assert.equal(riders.calls.map(c => [c.method, c.path, c.body]), [['POST', '/bookings', { order: 17 }]], 'what the riders got')
        }),
        check('Everybody is on their way', async t => {
          const { client } = await booking(t, { status: 409, body: { error: 'Nobody is free' } })
          t.assert.equal(await client.book(18), null, 'what book(18) gives back for 409')
        }),
        check('Trouble is something else', async t => {
          const { riders, client } = await booking(t, { status: 500, body: { error: 'Oh no' } })
          t.assert.equal((await t.refusal(() => client.book(19), 'An answer of 500')).type, 'RidersAway', 'the error for 500')
          await riders.stop()
          t.assert.equal((await t.refusal(() => client.book(19), 'A booking with nobody there')).type, 'RidersAway', 'the error if nobody is there')
        }),
        check('A second is enough', async t => {
          const { riders, client } = await booking(t, BOOKED)
          riders.slow(20_000)
          const before = t.now()
          t.assert.equal((await t.refusal(() => client.book(20), 'A booking that takes 20 seconds')).type, 'RidersAway', 'the error if it takes too long')
          if (t.now() - before > 1200) throw new Error(`It took ${Math.round((t.now() - before) / 100) / 10} seconds to give up. One is the most.`)
        }),
      ],
    },
    {
      name: 'The board without the weather', file: either('board/Board.java', 'board/board.js'), services: ['board'], peers: ['trains', 'weather'],
      task: 'A board shows the next train and the weather there. `show(station)` of `Board(trainsUrl, weatherUrl)` asks for `GET /next/{station}`, which gives `train` and `track`, and for `GET /sky/{station}`, which gives `sky`. Give back all three. Without the train, there’s nothing to show: throw a `NoBoard`. Without the weather, `sky` is `null`, whatever the reason. Never wait longer than 400 milliseconds for either of them. A station can be called `Porto & Sul`.',
      given: [
        either({ name: 'board/BoardView.java', code: '/** `sky` is null if we don\'t know. */\nrecord BoardView(String train, int track, String sky) {}\n\nrecord Next(String train, int track) {}\n\nrecord Weather(String sky) {}\n' }, undefined),
        file('board/NoBoard.java board/no-board.js', `
class NoBoard extends RuntimeException {
  NoBoard() {
    super("We don't know which train is next");
  }
}
`, `
class NoBoard extends Error {
  constructor() {
    super('We don’t know which train is next')
  }
}

module.exports = { NoBoard }
`),
      ],
      starter: code(`
class Board {
  private final RestClient trains;
  private final RestClient weather;

  Board(String trainsUrl, String weatherUrl) {
    this.trains = RestClient.create(trainsUrl);
    this.weather = RestClient.create(weatherUrl);
  }

  BoardView show(String station) {
    Next next = trains.get().uri("/next/" + station).retrieve().body(Next.class);
    Weather there = weather.get().uri("/sky/" + station).retrieve().body(Weather.class);
    return new BoardView(next.train(), next.track(), there.sky());
  }
}
`, `
const { NoBoard } = require('./no-board')

class Board {
  #trains
  #weather

  constructor(trainsUrl, weatherUrl) {
    this.#trains = trainsUrl
    this.#weather = weatherUrl
  }

  async show(station) {
    const next = await fetch(\`\${this.#trains}/next/\${station}\`)
    const there = await fetch(\`\${this.#weather}/sky/\${station}\`)
    const { train, track } = await next.json()
    const { sky } = await there.json()
    return { train, track, sky }
  }
}

module.exports = { Board }
`),
      solution: code(`
class Board {
  private final RestClient trains;
  private final RestClient weather;

  Board(String trainsUrl, String weatherUrl) {
    this.trains = quick(trainsUrl);
    this.weather = quick(weatherUrl);
  }

  private static RestClient quick(String url) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofMillis(400));
    return RestClient.builder().baseUrl(url).requestFactory(limits).build();
  }

  BoardView show(String station) {
    Next next;
    try {
      next = trains.get().uri("/next/{station}", station).retrieve().body(Next.class);
    } catch (RestClientException e) {
      throw new NoBoard();
    }
    return new BoardView(next.train(), next.track(), sky(station));
  }

  private String sky(String station) {
    try {
      return weather.get().uri("/sky/{station}", station).retrieve().body(Weather.class).sky();
    } catch (RestClientException e) {
      return null;
    }
  }
}
`, `
const { NoBoard } = require('./no-board')

class Board {
  #trains
  #weather

  constructor(trainsUrl, weatherUrl) {
    this.#trains = trainsUrl
    this.#weather = weatherUrl
  }

  async show(station) {
    const name = encodeURIComponent(station)
    const [next, there] = await Promise.all([ask(\`\${this.#trains}/next/\${name}\`), ask(\`\${this.#weather}/sky/\${name}\`)])
    if (!next) throw new NoBoard()
    return { train: next.train, track: next.track, sky: there?.sky ?? null }
  }
}

/** Null if there’s no good answer in time. */
async function ask(url) {
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(400) })
    return answer.ok ? await answer.json() : null
  } catch {
    return null
  }
}

module.exports = { Board }
`),
      tests: [
        check('The train and the weather', async t => {
          const { board } = await boarding(t)
          t.assert.equal(await seen(board, 'Lakeside'), { train: 'To Lakeside', track: 4, sky: 'fog' }, 'the board for Lakeside')
          t.assert.equal(await seen(board, 'Porto & Sul'), { train: 'To Porto & Sul', track: 4, sky: 'fog' }, 'the board for “Porto & Sul”')
        }),
        check('Without the weather', async t => {
          const { weather, board } = await boarding(t)
          await weather.stop()
          t.assert.equal(await seen(board, 'Lakeside'), { train: 'To Lakeside', track: 4, sky: null }, 'the board while the weather is off')
          await weather.start()
          t.assert.equal((await seen(board, 'Lakeside')).sky, 'fog', 'the weather when it’s back')
        }),
        check('The weather has a problem', async t => {
          const { board } = await boarding(t, { sky: { status: 500, body: { error: 'Oh no' } } })
          t.assert.equal(await seen(board, 'Lakeside'), { train: 'To Lakeside', track: 4, sky: null }, 'the board if the weather says 500')
        }),
        check('Without a train, there’s no board', async t => {
          const { trains, board } = await boarding(t, { train: { status: 500, body: {} } })
          t.assert.equal((await t.refusal(() => board.show('Lakeside'), 'A board while the trains say 500')).type, 'NoBoard', 'the error if the trains say 500')
          await trains.stop()
          t.assert.equal((await t.refusal(() => board.show('Lakeside'), 'A board without the trains')).type, 'NoBoard', 'the error if the trains are off')
        }),
        check('Nobody waits long', async t => {
          const { weather, board } = await boarding(t)
          weather.slow(20_000)
          const before = t.now()
          t.assert.equal(await seen(board, 'Lakeside'), { train: 'To Lakeside', track: 4, sky: null }, 'the board if the weather takes 20 seconds')
          if (t.now() - before > 600) throw new Error(`The board took ${Math.round((t.now() - before) / 100) / 10} seconds. Don’t wait longer than 400 milliseconds.`)
        }),
      ],
    },
    {
      name: 'Old events and new ones', file: either('counter/Counter.java', 'counter/counter.js'), services: ['counter'], topics: ['sold'],
      task: 'The `Counter` counts how many people travel to each station. It listens to `sold`, as the group `counter`. An old event looks like `{ "station": "Lakeside" }`, for one person. A new one can have several people and several stations: `{ "stations": ["Lakeside", "Porto"], "people": 2 }`. If `people` is missing, it’s one. For a while, both kinds arrive. There are also events with neither, such as `{ "kind": "refund" }`. Those don’t matter here. `count(station)` says how many people go there.',
      given: [
        ...kafkaFiles('counter'),
        either({ name: 'counter/CounterApi.java', code: `/** Shows the numbers. */
@RestController
class CounterApi {
  private final Counter counter;

  CounterApi(Counter counter) {
    this.counter = counter;
  }

  @GetMapping("/count/{station}")
  Map<String, Integer> count(@PathVariable String station) {
    return Map.of("count", counter.count(station));
  }
}
` }, appJs('counter/app.js', "const { Counter } = require('./counter')\n\nconst it = new Counter()\n", "app.get('/count/:station', (req, res) => res.json({ count: it.count(req.params.station) }))")),
      ],
      starter: code(`
record Sold(String station) {}

@Component
class Counter {
  private final Map<String, Integer> people = new HashMap<>();

  @KafkaListener(topics = "sold", groupId = "counter")
  void hear(Sold ticket) {
    people.merge(ticket.station(), 1, Integer::sum);
  }

  int count(String station) {
    return people.getOrDefault(station, 0);
  }
}
`, `
const { listen } = require('./events')

class Counter {
  #people = new Map()

  async start() {
    await listen('counter', 'sold', ticket => this.hear(ticket))
  }

  hear({ station }) {
    this.#people.set(station, this.count(station) + 1)
  }

  count(station) {
    return this.#people.get(station) ?? 0
  }
}

module.exports = { Counter }
`),
      solution: code(`
record Sold(String station, List<String> stations, Integer people) {
  List<String> all() {
    if (stations != null) return stations;
    return station != null ? List.of(station) : List.of();
  }

  int count() {
    return people != null ? people : 1;
  }
}

@Component
class Counter {
  private final Map<String, Integer> people = new HashMap<>();

  @KafkaListener(topics = "sold", groupId = "counter")
  void hear(Sold ticket) {
    for (String station : ticket.all()) {
      people.merge(station, ticket.count(), Integer::sum);
    }
  }

  int count(String station) {
    return people.getOrDefault(station, 0);
  }
}
`, `
const { listen } = require('./events')

class Counter {
  #people = new Map()

  async start() {
    await listen('counter', 'sold', ticket => this.hear(ticket))
  }

  hear({ station, stations = station ? [station] : [], people = 1 }) {
    for (const name of stations) {
      this.#people.set(name, this.count(name) + people)
    }
  }

  count(station) {
    return this.#people.get(station) ?? 0
  }
}

module.exports = { Counter }
`),
      tests: [
        check('Old events still count', async t => {
          for (const [i, station] of ['Lakeside', 'Porto', 'Lakeside'].entries()) await t.tell('sold', i, { station })
          await t.settle()
          t.assert.equal([await count(t, 'Lakeside'), await count(t, 'Porto')], [2, 1], 'the people to Lakeside and Porto after three old events')
        }),
        check('New ones have several people and stations', async t => {
          await t.tell('sold', 1, { stations: ['Lakeside', 'Porto'], people: 2 })
          await t.tell('sold', 2, { stations: ['Porto'] })
          await t.settle()
          t.assert.equal([await count(t, 'Lakeside'), await count(t, 'Porto')], [2, 3], 'the people to Lakeside and Porto after two new events')
        }),
        check('They can be mixed', async t => {
          await t.tell('sold', 1, { station: 'Lakeside' })
          await t.tell('sold', 2, { stations: ['Lakeside'], people: 4, seat: '12A' })
          await t.tell('sold', 3, { station: 'Lakeside' })
          await t.settle()
          t.assert.equal(await count(t, 'Lakeside'), 6, 'the people to Lakeside after an old event, a new one for four, and an old one')
        }),
        check('Others don’t matter', async t => {
          await t.tell('sold', 1, { kind: 'refund' })
          await t.tell('sold', 1, { station: 'Lakeside' })
          await t.settle()
          t.assert.equal([await count(t, 'Lakeside'), await count(t, 'undefined'), await count(t, 'null')], [1, 0, 0], 'the people to Lakeside, to “undefined” and to “null”, after an event without any station')
        }),
      ],
    },
    {
      name: 'Ask one, tell the others', file: either('checkout/Till.java', 'checkout/till.js'), services: ['checkout'], peers: ['bank', 'mail', 'points', 'stock'], topics: ['paid'],
      task: 'The till calls four others, one after the other, and all of them have to be there. Change `pay`. The `bank` is still asked, as nothing goes on without its answer: if it isn’t 201, give back `false`, and nobody hears anything. The mail, the points and the stock aren’t called any more. Instead, tell everybody in `paid`, with the number of the `order` as key. Those three need the `order`, the `guest` and the `total`.',
      given: [
        ...kafkaFiles('checkout', { bank: 8081, mail: 8082, points: 8083, stock: 8084 }),
        file('checkout/Others.java checkout/others.js', `
/** Asks other services. */
@Component
class Others {
  private final Map<String, RestClient> all;

  Others(@Value("\${bank.url}") String bank, @Value("\${mail.url}") String mail, @Value("\${points.url}") String points, @Value("\${stock.url}") String stock) {
    all = Map.of("bank", RestClient.create(bank), "mail", RestClient.create(mail), "points", RestClient.create(points), "stock", RestClient.create(stock));
  }

  /** Sends something to a service, and gives back the status. Throws an error if nobody is there. */
  int post(String service, String path, Object body) {
    return all.get(service).post().uri(path).contentType(MediaType.APPLICATION_JSON).body(body)
        .exchange((sent, answer) -> answer.getStatusCode().value());
  }
}
`, `
/** Asks other services. */
class Others {
  /** Sends something to a service, and gives back the status. Throws an error if nobody is there. */
  async post(service, path, body) {
    const url = process.env[\`\${service.toUpperCase()}_URL\`]
    const answer = await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return answer.status
  }
}

module.exports = { Others }
`),
        either({ name: 'checkout/CheckoutApi.java', code: `record Payment(int order, String guest, int total) {}

@RestController
class CheckoutApi {
  private final Till till;

  CheckoutApi(Till till) {
    this.till = till;
  }

  @PostMapping("/payments")
  Map<String, Boolean> pay(@RequestBody Payment payment) {
    return Map.of("paid", till.pay(payment));
  }
}
` }, appJs('checkout/app.js', "const { Others } = require('./others')\nconst { Till } = require('./till')\n\nconst till = new Till(new Others())\nconst it = { start() {} }\n", "app.post('/payments', async (req, res) => res.json({ paid: await till.pay(req.body) }))")),
      ],
      starter: code(`
@Service
class Till {
  private final Others others;
  private final KafkaTemplate<String, Object> kafka;

  Till(Others others, KafkaTemplate<String, Object> kafka) {
    this.others = others;
    this.kafka = kafka;
  }

  boolean pay(Payment payment) {
    if (others.post("bank", "/payments", payment) != 201) return false;
    others.post("mail", "/orders", payment);
    others.post("points", "/orders", payment);
    others.post("stock", "/orders", payment);
    return true;
  }
}
`, `
const { publish } = require('./events')

class Till {
  #others

  constructor(others) {
    this.#others = others
  }

  /** A payment is { order, guest, total }. */
  async pay(payment) {
    if (await this.#others.post('bank', '/payments', payment) !== 201) return false
    await this.#others.post('mail', '/orders', payment)
    await this.#others.post('points', '/orders', payment)
    await this.#others.post('stock', '/orders', payment)
    return true
  }
}

module.exports = { Till }
`),
      solution: code(`
@Service
class Till {
  private final Others others;
  private final KafkaTemplate<String, Object> kafka;

  Till(Others others, KafkaTemplate<String, Object> kafka) {
    this.others = others;
    this.kafka = kafka;
  }

  boolean pay(Payment payment) {
    if (others.post("bank", "/payments", payment) != 201) return false;
    kafka.send("paid", String.valueOf(payment.order()), payment);
    return true;
  }
}
`, `
const { publish } = require('./events')

class Till {
  #others

  constructor(others) {
    this.#others = others
  }

  /** A payment is { order, guest, total }. */
  async pay(payment) {
    if (await this.#others.post('bank', '/payments', payment) !== 201) return false
    await publish('paid', payment.order, payment)
    return true
  }
}

module.exports = { Till }
`),
      tests: [
        check('The bank says yes', async t => {
          const { bank } = await paying(t)
          t.assert.equal((await pay(t)).body, { paid: true }, 'the answer')
          t.assert.equal(bank.calls.length, 1, 'how often the bank was asked')
        }),
        check('Everybody can hear of it', async t => {
          await paying(t)
          await pay(t)
          const events = await t.events('paid')
          t.assert.equal(events.map(e => e.key), ['17'], 'the keys in `paid` after order 17')
          const { order, guest, total } = events[0].value
          t.assert.equal({ order, guest, total }, { order: 17, guest: 'Ann', total: 900 }, 'what the event says')
        }),
        check('The other three aren’t called', async t => {
          const { mail, points, stock } = await paying(t)
          await pay(t)
          t.assert.equal([mail, points, stock].map(s => s.calls.length), [0, 0, 0], 'how often the mail, the points and the stock were called')
          await t.stop('mail', 'points', 'stock')
          t.assert.equal((await pay(t, { order: 18 })).body, { paid: true }, 'the answer while those three are off')
        }),
        check('The bank says no', async t => {
          await paying(t, { status: 402, body: { error: 'Not enough money' } })
          t.assert.equal((await pay(t)).body, { paid: false }, 'the answer')
          t.assert.equal((await t.events('paid')).length, 0, 'how many events there are after a payment that didn’t work')
        }),
      ],
    },
  ],
}
