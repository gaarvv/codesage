// The test of module 11: paying once, no answer, the way back, going on after a crash, order, and comparing at night.
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { own, together } from '../../sql/parts.js'
import { kafkaFiles } from '../kafka.js'
import { check, code, file } from '../parts.js'

const office = async (t, routes) => {
  const taxis = await t.service('taxis', routes)
  return { taxis, client: await t.make('TaxiClient', taxis.url) }
}
/** Answers one after the other, and then always the last one. */
const inTurn = (...statuses) => () => ({ status: statuses.length > 1 ? statuses.shift() : statuses[0], body: {} })
const tried = (t, line) => t.calls('taxis', line).length

const printing = async t => {
  const [book, paper] = [await t.make('Book'), await t.make('TestPaper')]
  return { book, paper, printer: await t.make('Printer', book, paper) }
}
const throws = async work => { try { await work(); return false } catch { return true } }

const wedding = async (t, ...names) => {
  const diary = await t.make('Diary')
  const bookings = []
  for (const name of names) bookings.push(await t.make('TestBooking', name, diary))
  return { diary, bookings, wedding: await t.make('Wedding', bookings) }
}

const goals = async (t, ...events) => { for (const [match, home, away, version] of events) await t.tell('scores', match, { match, home, away, version }); await t.settle() }
const shown = async (t, match) => (await t.http('GET', `/scores/${encodeURIComponent(match)}`)).body?.score ?? null

const RACK = together(
  own('rentals', 'Who has rented which bike, and whether it’s back', [['id', 'int primary key'], ['bike', 'int not null'], ['guest', 'text not null'], ['back', 'boolean not null']], [
    [1, 11, 'Ann', true], [2, 12, 'Ben', false], [3, 11, 'Cem', false], [4, 13, 'Dee', true], [5, 14, 'Eva', false], [6, 17, 'Finn', false],
  ]),
  own('missing', 'The bikes that aren’t in the rack this evening', [['bike', 'int primary key']], [[11], [13], [14], [15]]),
)

export default {
  questions: [
    ask('Ann pays, and the answer gets lost on the way. Her browser sends the same payment again. What makes sure that she pays once?',
      ['Both tries have the same key, and the bank remembers it', 'The bank refuses everything that comes within a minute', 'The browser waits a little longer', 'The card has a limit'],
      'The bank can’t see whether it’s a second try or a second ticket. The key tells it. The same key is the same payment, so it only gives the old answer again.'),
    ask('Where does a good key for a payment come from?',
      ['From the number of the order', 'It’s random, and new for each try', 'From the time, down to the millisecond', 'From the number of the card'],
      'It has to be the same for each try, even if your program has started again in between. With the card’s number, Ann could only pay once in her life.'),
    ask('You’ve asked the bank to take 19.00, and after a second, there’s no answer. What do you know?',
      ['Nothing. It may have taken the money, or not', 'It hasn’t taken the money', 'It has taken the money', 'The card is empty'],
      'Either your question got lost, or its answer did, or the bank is slow. From here, all three look the same. So ask again, with the same key.'),
    ask('Which of these is a clear no from the bank?',
      ['402, there isn’t enough on the card', '503, come back later', '500, the disk is full', 'No answer for ten seconds'],
      'With 402, it has decided. The others only say that it couldn’t answer you, and with some of them, the money may be gone already.'),
    ask('Why isn’t there one transaction around the shop, the stock and the bank?',
      ['Each has its own database, and a transaction only works within one', 'Transactions are too slow for money', 'It’s forbidden by law', 'There’s one, but nobody uses it'],
      'You could make them all wait for each other, but then all of them stand still as soon as one is away. So it’s step by step, and there’s a way back for each step.'),
    ask('Three steps: pay, take the last seat, send an e-mail. Which one comes last?',
      ['The e-mail, as nobody can take it back', 'The money, as it’s the most important one', 'The seat, as there’s only one', 'It makes no difference'],
      'First what often says no, and what’s easy to undo. At the very end, what can’t be undone at all. Then you never need to undo it.'),
    ask('Seat, hotel and train are booked. The fourth step says no. In which order do you undo them?',
      ['The last one first: train, hotel, seat', 'The first one first: seat, hotel, train', 'All at the same moment', 'Only the last one'],
      'Something that came later may need what came before. So go back the way you came, like taking off your shoes before your socks.'),
    ask('On the way back, you ask for a refund, and nobody answers. What now?',
      ['Try again until it works, and tell somebody if it takes too long', 'Take it as done', 'Go forwards again', 'Delete the order, so that nobody asks'],
      'You’ve promised Ann her money. There’s no way back from the way back, so it has to work in the end. And if it doesn’t, a person has to know.'),
    ask('While the steps are running, somebody else looks at the shelf. What can they see?',
      ['An umbrella is gone, although nobody has paid yet', 'Nothing, until everything is done', 'An error', 'Two umbrellas with the same number'],
      'Each step is there for everybody as soon as it’s done. In one transaction, nobody would see what’s in between. That’s the price of working without one.'),
    ask('When do you write down that an order is paid?',
      ['After the bank has said yes', 'Just before you ask the bank', 'When the shop starts again', 'It’s enough to keep it in a variable'],
      'If you write it down before, and then the power fails, the order says “paid”, and nobody has paid. Nobody will ever look at it again.'),
    ask('The bank has said yes. Then your program dies, before it could write that down. What has to happen after the start?',
      ['It pays once more with the same key, and nothing is taken', 'It takes the order as paid', 'It throws the order away', 'It gives the money back'],
      'You can’t avoid that a step comes twice. But if the other side knows the order by its number, the second time does no harm.'),
    ask('In Kafka, everything about one train should arrive in the right order. What do you need?',
      ['The number of the train as the key of each event', 'A topic with a hundred partitions', 'The time in each event', 'One group for each train'],
      'The same key always goes to the same partition, and within one, the order stays. Between two trains, there’s no promise, and you don’t need one.'),
    ask('You know version 5 of something. Now, an event with version 4 arrives. What do you do?',
      ['Ignore it', 'Take it, as it came last', 'Throw an error, so that it comes again', 'Add up both'],
      'What comes last isn’t always the newest. The version tells you what is. With an error, the old event would come again and again.'),
    ask('A train is cancelled, so you delete everything that you know about it. What can go wrong?',
      ['An old event comes late, and brings the train back', 'The next train gets its number', 'Kafka deletes its events, too', 'Nothing'],
      'Without the version, you can’t tell that the event is old. So keep a small mark for what’s gone.'),
    ask('At night, you compare your list with the bank’s. It has a payment that you’ve never heard of. What should the program do?',
      ['Report it, and change nothing by itself', 'Copy it into your list', 'Give the money back at once', 'Delete it from the bank’s list'],
      'It could be a bug, or an order that’s still on its way, or somebody else’s payment. Whoever looks at it decides. If a program just makes both lists the same, nobody ever finds the bug.'),
  ],
  tasks: [
    {
      name: 'A taxi, once', file: either('office/TaxiClient.java', 'office/taxi-client.js'), services: ['office'], peers: ['taxis'],
      task: 'Write `TaxiClient(url)`. `book(trip, place)` sends `PUT /trips/7` with `{ "place": "Station" }`. 201 means `“BOOKED”`, and 409 means that all taxis are on their way: `“FULL”`. Everything else isn’t an answer. Then send the same again, up to three times in all, and wait for a second at most each time. After that, it’s `“UNKNOWN”`. `cancel(trip)` sends `DELETE /trips/7`, also up to three times. It gives back `true` as soon as the answer is 204, or 404, as a trip that nobody knows is cancelled, too. Otherwise, it’s `false`.',
      starter: code(`
record Where(String place) {}

/** Books taxis. Each trip has a number, so the same one twice is still one taxi. */
class TaxiClient {
  private final RestClient taxis;

  TaxiClient(String url) {
    this.taxis = RestClient.create(url);
  }

  String book(long trip, String place) {
    return "UNKNOWN";
  }

  boolean cancel(long trip) {
    return false;
  }
}
`, `
/** Books taxis. Each trip has a number, so the same one twice is still one taxi. */
class TaxiClient {
  #url

  constructor(url) {
    this.#url = url
  }

  async book(trip, place) {
    return 'UNKNOWN'
  }

  async cancel(trip) {
    return false
  }
}

module.exports = { TaxiClient }
`),
      solution: code(`
record Where(String place) {}

/** Books taxis. Each trip has a number, so the same one twice is still one taxi. */
class TaxiClient {
  private static final int TRIES = 3;
  private static final Duration PATIENCE = Duration.ofSeconds(1);

  private final RestClient taxis;

  TaxiClient(String url) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(PATIENCE);
    this.taxis = RestClient.builder().baseUrl(url).requestFactory(limits).build();
  }

  String book(long trip, String place) {
    for (int i = 0; i < TRIES; i++) {
      try {
        taxis.put().uri("/trips/{trip}", trip).body(new Where(place)).retrieve().toBodilessEntity();
        return "BOOKED";
      } catch (HttpClientErrorException.Conflict e) {
        return "FULL";
      } catch (RestClientException e) {
        continue; // No answer isn't a no.
      }
    }
    return "UNKNOWN";
  }

  boolean cancel(long trip) {
    for (int i = 0; i < TRIES; i++) {
      try {
        taxis.delete().uri("/trips/{trip}", trip).retrieve().toBodilessEntity();
        return true;
      } catch (HttpClientErrorException.NotFound e) {
        return true;
      } catch (RestClientException e) {
        continue;
      }
    }
    return false;
  }
}
`, `
const TRIES = 3
const PATIENCE = 1000 // milliseconds

/** Books taxis. Each trip has a number, so the same one twice is still one taxi. */
class TaxiClient {
  #url

  constructor(url) {
    this.#url = url
  }

  async book(trip, place) {
    for (let i = 0; i < TRIES; i++) {
      const status = await this.#ask('PUT', trip, { place })
      if (status === 201) return 'BOOKED'
      if (status === 409) return 'FULL'
    }
    return 'UNKNOWN'
  }

  async cancel(trip) {
    for (let i = 0; i < TRIES; i++) {
      const status = await this.#ask('DELETE', trip)
      if (status === 204 || status === 404) return true
    }
    return false
  }

  /** Gives back the status, or null without an answer. That isn’t a no. */
  async #ask(method, trip, body) {
    try {
      const answer = await fetch(\`\${this.#url}/trips/\${trip}\`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(PATIENCE),
      })
      return answer.status
    } catch {
      return null
    }
  }
}

module.exports = { TaxiClient }
`),
      tests: [
        check('Yes or no', async t => {
          const { client } = await office(t, { 'PUT /trips/:id': inTurn(201, 409) })
          t.assert.equal([await client.book(7, 'Station'), await client.book(8, 'Station')], ['BOOKED', 'FULL'], 'what book says after a 201, and after a 409')
          t.assert.equal(t.calls('taxis').map(c => [`${c.method} ${c.path}`, c.body]), [['PUT /trips/7', { place: 'Station' }], ['PUT /trips/8', { place: 'Station' }]], 'what the taxis got to hear')
        }),
        check('The answer gets lost', async t => {
          const { taxis, client } = await office(t, { 'PUT /trips/:id': { status: 201, body: {} } })
          taxis.lose(1)
          t.assert.equal(await client.book(7, 'Station'), 'BOOKED', 'what book says when the first answer gets lost')
        }),
        check('Not an answer', async t => {
          const { client } = await office(t, { 'PUT /trips/:id': inTurn(503, 500, 409) })
          t.assert.equal(await client.book(7, 'Station'), 'FULL', 'what book says after a 503, a 500 and then a 409')
        }),
        check('Three times, and that’s it', async t => {
          const { client } = await office(t, { 'PUT /trips/:id': { status: 500, body: {} } })
          t.assert.equal([await client.book(7, 'Station'), tried(t, 'PUT')], ['UNKNOWN', 3], 'what book says when each answer is a 500, and how often it has asked')
        }),
        check('It doesn’t wait for ever', async t => {
          const { taxis, client } = await office(t, { 'PUT /trips/:id': { status: 201, body: {} } })
          taxis.slow(20_000)
          const before = t.now()
          t.assert.equal(await client.book(7, 'Station'), 'UNKNOWN', 'what book says when the taxis need 20 seconds')
          t.assert.ok(t.now() - before < 4500, `Three tries with a second each should take about 3 seconds, but it took ${Math.round((t.now() - before) / 1000)}.`)
        }),
        check('Cancelled', async t => {
          const { client } = await office(t, { 'DELETE /trips/:id': inTurn(503, 204, 404, 500) })
          t.assert.equal([await client.cancel(7), tried(t, 'DELETE')], [true, 2], 'what cancel says after a 503 and then a 204, and how often it has asked')
          t.assert.equal(await client.cancel(8), true, 'what cancel says after a 404')
          t.assert.equal([await client.cancel(9), tried(t, 'DELETE')], [false, 6], 'what cancel says when each answer is a 500, and how often it has asked by then')
        }),
      ],
    },
    {
      name: 'Go on printing', file: either('Printer.java', 'printer.js'),
      task: 'A printer makes the tickets for a concert. It runs out of paper, or somebody trips over the cable. Write `Printer(book, paper)`. `run(job, count)` prints the tickets 1 to `count` with `paper.print(job, number)`, and writes down each of them with `book.write(job, number)`. `book.done(job)` is the last number that was written down, or 0. If something throws, let it pass. The next `run` with the same job goes on after the last one that’s in the book. Rather print one twice than leave one out.',
      given: [
        file('Book.java book.js', `
/** Think of a table. It's still there when the program starts again. */
class Book {
  private final Map<String, Integer> done = new HashMap<>();
  private boolean dark = false;

  int done(String job) {
    return done.getOrDefault(job, 0);
  }

  void write(String job, int number) {
    if (dark) {
      dark = false;
      throw new IllegalStateException("The light went out");
    }
    done.put(job, number);
  }

  /** The next time, nothing gets written down. */
  void lightGoesOut() {
    dark = true;
  }
}
`, `
/** Think of a table. It’s still there when the program starts again. */
class Book {
  #done = new Map()
  #dark = false

  async done(job) {
    return this.#done.get(job) ?? 0
  }

  async write(job, number) {
    if (this.#dark) {
      this.#dark = false
      throw new Error('The light went out')
    }
    this.#done.set(job, number)
  }

  /** The next time, nothing gets written down. */
  lightGoesOut() {
    this.#dark = true
  }
}

module.exports = { Book }
`),
        file('TestPaper.java test-paper.js', `
/** Remembers what was printed. */
class TestPaper {
  private final List<String> printed = new ArrayList<>();
  private int sheets = 1000;

  void sheets(int sheets) {
    this.sheets = sheets;
  }

  void print(String job, int number) {
    if (sheets == 0) throw new IllegalStateException("No paper");
    sheets--;
    printed.add(job + " " + number);
  }

  List<String> printed() {
    return printed;
  }
}
`, `
/** Remembers what was printed. */
class TestPaper {
  #printed = []
  #sheets = 1000

  sheets(sheets) {
    this.#sheets = sheets
  }

  async print(job, number) {
    if (this.#sheets === 0) throw new Error('No paper')
    this.#sheets--
    this.#printed.push(\`\${job} \${number}\`)
  }

  printed() {
    return [...this.#printed]
  }
}

module.exports = { TestPaper }
`),
      ],
      starter: code(`
class Printer {
  private final Book book;
  private final TestPaper paper;

  Printer(Book book, TestPaper paper) {
    this.book = book;
    this.paper = paper;
  }

  void run(String job, int count) {
  }
}
`, `
class Printer {
  #book
  #paper

  constructor(book, paper) {
    this.#book = book
    this.#paper = paper
  }

  async run(job, count) {
  }
}

module.exports = { Printer }
`),
      solution: code(`
class Printer {
  private final Book book;
  private final TestPaper paper;

  Printer(Book book, TestPaper paper) {
    this.book = book;
    this.paper = paper;
  }

  void run(String job, int count) {
    for (int number = book.done(job) + 1; number <= count; number++) {
      paper.print(job, number);
      book.write(job, number);
    }
  }
}
`, `
class Printer {
  #book
  #paper

  constructor(book, paper) {
    this.#book = book
    this.#paper = paper
  }

  async run(job, count) {
    for (let number = await this.#book.done(job) + 1; number <= count; number++) {
      await this.#paper.print(job, number)
      await this.#book.write(job, number)
    }
  }
}

module.exports = { Printer }
`),
      tests: [
        check('All of them', async t => {
          const { book, paper, printer } = await printing(t)
          await printer.run('Rock', 3)
          t.assert.equal([await paper.printed(), await book.done('Rock')], [['Rock 1', 'Rock 2', 'Rock 3'], 3], 'what was printed, and the last number in the book')
        }),
        check('Out of paper', async t => {
          const { book, paper, printer } = await printing(t)
          await paper.sheets(2)
          t.assert.ok(await throws(() => printer.run('Rock', 4)), 'The paper ran out, and `run` said nothing about it. Let what the paper throws pass, so that somebody brings new paper.')
          t.assert.equal(await book.done('Rock'), 2, 'the last number in the book, when there were only two sheets,')
          await paper.sheets(9)
          await printer.run('Rock', 4)
          t.assert.equal(await paper.printed(), ['Rock 1', 'Rock 2', 'Rock 3', 'Rock 4'], 'what was printed, after somebody brought new paper,')
        }),
        check('The light goes out', async t => {
          const { book, paper, printer } = await printing(t)
          await printer.run('Rock', 1)
          await book.lightGoesOut()
          await throws(() => printer.run('Rock', 3))
          await printer.run('Rock', 3)
          t.assert.equal(await paper.printed(), ['Rock 1', 'Rock 2', 'Rock 2', 'Rock 3'], 'what was printed, when the light went out just as ticket 2 should be written down,')
        }),
        check('It’s only in the book', async t => {
          const { book, paper, printer } = await printing(t)
          await printer.run('Rock', 2)
          const another = await t.make('Printer', book, paper)
          await another.run('Rock', 3)
          t.assert.equal(await paper.printed(), ['Rock 1', 'Rock 2', 'Rock 3'], 'what was printed, when another printer goes on with the same book,')
        }),
        check('Two jobs', async t => {
          const { paper, printer } = await printing(t)
          await printer.run('Rock', 2)
          await printer.run('Jazz', 1)
          await printer.run('Rock', 2)
          t.assert.equal(await paper.printed(), ['Rock 1', 'Rock 2', 'Jazz 1'], 'what was printed for two concerts')
        }),
      ],
    },
    {
      name: 'The wedding', file: either('Wedding.java', 'wedding.js'),
      task: 'A hall, a band, a cake. If one of them isn’t free, there’s no wedding on that day. Write `Wedding(bookings)`. `plan()` calls `make()` for each booking, one after the other, and gives back `true`. If one of them throws, go back: call `cancel()` for all that were made, the last one first, and give back `false`. If a `cancel` throws, go on with the others. `toCall()` gives back the names of those that couldn’t be cancelled in the last `plan()`, so that somebody can call them.',
      given: [
        either({ name: 'Booking.java', code: `/** Something that can be booked, and called off again. */
interface Booking {
  String name();

  /** Throws if it isn't free. Then nothing was booked. */
  void make();

  /** Throws if nobody picks up the phone. */
  void cancel();
}
` }, undefined),
        file('TestBooking.java test-booking.js', `
/** Everything that was done, in the order in which it was done. */
class Diary {
  private final List<String> lines = new ArrayList<>();

  void write(String line) {
    lines.add(line);
  }

  List<String> lines() {
    return lines;
  }
}

/** A booking that goes wrong when we want it to. */
class TestBooking implements Booking {
  private final String name;
  private final Diary diary;
  private boolean taken = false;
  private boolean silent = false;

  TestBooking(String name, Diary diary) {
    this.name = name;
    this.diary = diary;
  }

  void isTaken(boolean taken) {
    this.taken = taken;
  }

  void isSilent() {
    silent = true;
  }

  @Override
  public String name() {
    return name;
  }

  @Override
  public void make() {
    if (taken) throw new IllegalStateException("Not free: " + name);
    diary.write("make " + name);
  }

  @Override
  public void cancel() {
    if (silent) throw new IllegalStateException("Nobody picks up: " + name);
    diary.write("cancel " + name);
  }
}
`, `
/** Everything that was done, in the order in which it was done. */
class Diary {
  #lines = []

  write(line) {
    this.#lines.push(line)
  }

  lines() {
    return [...this.#lines]
  }
}

/** A booking that goes wrong when we want it to. It has a name, make() and cancel(). */
class TestBooking {
  #diary
  #taken = false
  #silent = false

  constructor(name, diary) {
    this.name = name
    this.#diary = diary
  }

  isTaken(taken) {
    this.#taken = taken
  }

  isSilent() {
    this.#silent = true
  }

  /** Throws if it isn’t free. Then nothing was booked. */
  async make() {
    await null
    if (this.#taken) throw new Error(\`Not free: \${this.name}\`)
    this.#diary.write(\`make \${this.name}\`)
  }

  /** Throws if nobody picks up the phone. */
  async cancel() {
    await null
    if (this.#silent) throw new Error(\`Nobody picks up: \${this.name}\`)
    this.#diary.write(\`cancel \${this.name}\`)
  }
}

module.exports = { Diary, TestBooking }
`),
      ],
      starter: code(`
class Wedding {
  private final List<Booking> bookings;

  Wedding(List<Booking> bookings) {
    this.bookings = bookings;
  }

  boolean plan() {
    return false;
  }

  List<String> toCall() {
    return List.of();
  }
}
`, `
class Wedding {
  #bookings

  constructor(bookings) {
    this.#bookings = bookings
  }

  async plan() {
    return false
  }

  toCall() {
    return []
  }
}

module.exports = { Wedding }
`),
      solution: code(`
class Wedding {
  private final List<Booking> bookings;
  private final List<String> toCall = new ArrayList<>();

  Wedding(List<Booking> bookings) {
    this.bookings = bookings;
  }

  boolean plan() {
    toCall.clear();
    List<Booking> made = new ArrayList<>();
    for (Booking booking : bookings) {
      try {
        booking.make();
        made.add(booking);
      } catch (RuntimeException e) {
        goBack(made.reversed());
        return false;
      }
    }
    return true;
  }

  private void goBack(List<Booking> made) {
    for (Booking booking : made) {
      try {
        booking.cancel();
      } catch (RuntimeException e) {
        toCall.add(booking.name());
      }
    }
  }

  List<String> toCall() {
    return List.copyOf(toCall);
  }
}
`, `
class Wedding {
  #bookings
  #toCall = []

  constructor(bookings) {
    this.#bookings = bookings
  }

  async plan() {
    this.#toCall = []
    const made = []
    for (const booking of this.#bookings) {
      try {
        await booking.make()
        made.push(booking)
      } catch {
        await this.#goBack(made.reverse())
        return false
      }
    }
    return true
  }

  async #goBack(made) {
    for (const booking of made) {
      try {
        await booking.cancel()
      } catch {
        this.#toCall.push(booking.name)
      }
    }
  }

  toCall() {
    return [...this.#toCall]
  }
}

module.exports = { Wedding }
`),
      tests: [
        check('Everything is free', async t => {
          const { diary, wedding: w } = await wedding(t, 'hall', 'band', 'cake')
          t.assert.equal([await w.plan(), await w.toCall()], [true, []], 'what plan gives back, and who has to be called')
          t.assert.equal(await diary.lines(), ['make hall', 'make band', 'make cake'], 'what was done')
        }),
        check('No cake', async t => {
          const { diary, bookings, wedding: w } = await wedding(t, 'hall', 'band', 'cake', 'car')
          await bookings[2].isTaken(true)
          t.assert.equal(await w.plan(), false, 'what plan gives back without a cake')
          t.assert.equal(await diary.lines(), ['make hall', 'make band', 'cancel band', 'cancel hall'], 'what was done, when there was no cake,')
        }),
        check('Not even a hall', async t => {
          const { diary, bookings, wedding: w } = await wedding(t, 'hall', 'band')
          await bookings[0].isTaken(true)
          t.assert.equal([await w.plan(), await diary.lines()], [false, []], 'what plan gives back without a hall, and what was done')
        }),
        check('The band doesn’t pick up', async t => {
          const { diary, bookings, wedding: w } = await wedding(t, 'hall', 'band', 'cake')
          await bookings[1].isSilent()
          await bookings[2].isTaken(true)
          t.assert.equal([await w.plan(), await w.toCall()], [false, ['band']], 'what plan gives back, and who has to be called')
          t.assert.equal(await diary.lines(), ['make hall', 'make band', 'cancel hall'], 'what was done, when the band didn’t pick up,')
        }),
        check('Another day', async t => {
          const { bookings, wedding: w } = await wedding(t, 'hall', 'band', 'cake')
          await bookings[1].isSilent()
          await bookings[2].isTaken(true)
          await w.plan()
          await bookings[2].isTaken(false)
          t.assert.equal([await w.plan(), await w.toCall()], [true, []], 'what plan gives back on a better day, and who has to be called then')
        }),
      ],
    },
    {
      name: 'The latest score', file: either('board/Scores.java', 'board/scores.js'), services: ['board'], topics: ['scores'],
      task: 'Somebody tells everybody about each goal, in `scores`. An event is `{ match, home, away, version }`, with the match as the key. Write `Scores`. It listens as the group `board`. `score(match)` gives back `“2:1”`, or `null` for a match that nobody knows. Events can come late or twice. Only take one if its version is higher than what you know of this match. If a match is annulled, `home` and `away` are `null`. Then the score is `null`, too, and an old goal must not bring it back.',
      given: [
        ...kafkaFiles('board'),
        either({ name: 'board/BoardApi.java', code: `/** An event in \`scores\`. Both numbers are null if the match is annulled. */
record Goal(String match, Integer home, Integer away, int version) {}

record Shown(String score) {}

/** Shows a score, so that we can look. */
@RestController
class BoardApi {
  private final Scores scores;

  BoardApi(Scores scores) {
    this.scores = scores;
  }

  @GetMapping("/scores/{match}")
  Shown show(@PathVariable String match) {
    return new Shown(scores.score(match));
  }
}
` }, { name: 'board/app.js', code: `const express = require('express')
const { Scores } = require('./scores')

const scores = new Scores()

/** Shows a score, so that we can look. */
const app = express()
app.get('/scores/:match', (req, res) => res.json({ score: scores.score(req.params.match) }))

async function start() {
  await scores.start()
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}

module.exports = { start }
` }),
      ],
      starter: code(`
@Component
class Scores {
  // Listen to \`scores\`.

  String score(String match) {
    return null;
  }
}
`, `
const { listen } = require('./events')

class Scores {
  async start() {
    // Listen to \`scores\`.
  }

  score(match) {
    return null
  }
}

module.exports = { Scores }
`),
      solution: code(`
@Component
class Scores {
  private final Map<String, Goal> latest = new ConcurrentHashMap<>();

  @KafkaListener(topics = "scores", groupId = "board")
  void hear(Goal goal) {
    Goal known = latest.get(goal.match());
    if (known != null && known.version() >= goal.version()) return;
    latest.put(goal.match(), goal); // Also if it's annulled, because of the version.
  }

  String score(String match) {
    Goal known = latest.get(match);
    if (known == null || known.home() == null) return null;
    return known.home() + ":" + known.away();
  }
}
`, `
const { listen } = require('./events')

class Scores {
  #latest = new Map()

  async start() {
    await listen('board', 'scores', goal => this.hear(goal))
  }

  hear(goal) {
    const known = this.#latest.get(goal.match)
    if (known && known.version >= goal.version) return
    this.#latest.set(goal.match, goal) // Also if it’s annulled, because of the version.
  }

  score(match) {
    const known = this.#latest.get(match)
    if (!known || known.home === null) return null
    return \`\${known.home}:\${known.away}\`
  }
}

module.exports = { Scores }
`),
      tests: [
        check('Goal by goal', async t => {
          await goals(t, ['A-B', 0, 0, 1], ['A-B', 1, 0, 2], ['C-D', 3, 2, 6])
          t.assert.equal([await shown(t, 'A-B'), await shown(t, 'C-D'), await shown(t, 'E-F')], ['1:0', '3:2', null], 'the scores of A-B, of C-D, and of a match that nobody knows')
        }),
        check('Too late', async t => {
          await goals(t, ['A-B', 2, 1, 4], ['A-B', 1, 1, 3])
          t.assert.equal(await shown(t, 'A-B'), '2:1', 'the score, when version 4 says 2:1, and then version 3 comes and says 1:1,')
        }),
        check('Twice', async t => {
          await goals(t, ['A-B', 2, 1, 4])
          const upset = await t.again('board', 'scores')
          t.assert.equal([upset ?? null, await shown(t, 'A-B')], [null, '2:1'], 'the trouble with an event that comes twice, and the score after it')
        }),
        check('Annulled', async t => {
          await goals(t, ['A-B', 2, 1, 4], ['A-B', null, null, 6])
          t.assert.equal(await shown(t, 'A-B'), null, 'the score of a match that was annulled')
          await goals(t, ['A-B', 3, 1, 5])
          t.assert.equal(await shown(t, 'A-B'), null, 'the score, when version 6 has annulled the match, and then version 5 comes and says 3:1,')
          await goals(t, ['A-B', 0, 0, 7])
          t.assert.equal(await shown(t, 'A-B'), '0:0', 'the score, when version 7 says that they play again,')
        }),
      ],
    },
    {
      kind: 'sql', railway: false, tables: [], ...RACK,
      name: 'The bikes in the evening',
      task: 'You rent out bikes. In the evening, somebody writes down which ones are `missing` from the rack. Compare that with your `rentals`. A rental counts as long as the bike isn’t `back`. Give back one row for each bike where something is wrong, sorted by `bike`, with the columns `bike` and `what`. That’s `should be gone` if it’s rented and still in the rack, and `should be here` if it’s missing, and nobody has rented it.',
      starter: `SELECT bike
FROM rentals
JOIN missing USING (bike);`,
      solution: `WITH rented AS (
  SELECT bike, guest
  FROM rentals
  WHERE NOT back
)
SELECT bike,
  CASE WHEN missing.bike IS NULL THEN 'should be gone' ELSE 'should be here' END AS what
FROM rented
FULL JOIN missing USING (bike)
WHERE rented.bike IS NULL OR missing.bike IS NULL
ORDER BY bike;`,
      tests: [
        check('This evening', async t => t.assert.equal(t.returned, [
          { bike: 12, what: 'should be gone' }, { bike: 13, what: 'should be here' }, { bike: 15, what: 'should be here' }, { bike: 17, what: 'should be gone' },
        ], 'the bikes with a question mark')),
        check('An evening without any trouble', async t => t.assert.equal(t.returned, [], 'the bikes with a question mark, when both lists say the same,'),
          { before: 'DELETE FROM missing; INSERT INTO missing SELECT bike FROM rentals WHERE NOT back;' }),
        check('Nobody has rented anything', async t => t.assert.equal(t.returned.map(r => `${r.bike} ${r.what}`), ['11 should be here', '13 should be here', '14 should be here', '15 should be here'], 'the bikes with a question mark, when all rentals are back,'),
          { before: 'UPDATE rentals SET back = true;' }),
        check('The rack is full', async t => t.assert.equal(t.returned.map(r => `${r.bike} ${r.what}`), ['11 should be gone', '12 should be gone', '14 should be gone', '17 should be gone'], 'the bikes with a question mark, when no bike is missing,'),
          { before: 'DELETE FROM missing;' }),
      ],
    },
  ],
}
