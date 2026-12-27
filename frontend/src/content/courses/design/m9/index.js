// Module 9: queues and failures. Do it later, do it again, and never do it twice.
import { film, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { atMost, breaking, fast, soon, working } from '../../../../traffic/goals.js'
import { own, rowsFrom, together, written } from '../../sql/parts.js'
import { draw, evenings } from '../drawn.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

// ---- Our own classes, for the checks ----
const PRINTER = file('TestPrinter.java test-printer.js', `
/** A slow printer. It remembers what it has printed, and one title makes it jam. */
class TestPrinter implements Printer {
  private final List<String> printed = new CopyOnWriteArrayList<>();
  private String jam = null;

  void jamsAt(String title) {
    jam = title;
  }

  @Override
  public void print(String title) {
    try {
      Thread.sleep(300);
    } catch (InterruptedException e) {
      throw new IllegalStateException(e);
    }
    printed.add(title);
    if (title.equals(jam)) throw new IllegalStateException("The paper is stuck");
  }

  List<String> printed() {
    return printed;
  }
}
`, `
/** A slow printer. It remembers what it has printed, and one title makes it jam. */
class TestPrinter {
  #printed = []
  #jam = null

  jamsAt(title) {
    this.#jam = title
  }

  async print(title) {
    await new Promise(done => setTimeout(done, 5))
    this.#printed.push(title)
    if (title === this.#jam) throw new Error('The paper is stuck')
  }

  printed() {
    return [...this.#printed]
  }
}

module.exports = { TestPrinter }
`)

const OFFICE = file('TestOffice.java test-office.js', `
/** A head office that's away until we say so. It remembers what arrived, and when somebody tried. */
class TestOffice implements Office {
  private final List<String> tried = new ArrayList<>();
  private boolean busy = false;

  void busy(boolean busy) {
    this.busy = busy;
  }

  @Override
  public void send(String sale) {
    tried.add(sale);
    if (sale.startsWith("?")) throw new Nonsense("What's that?");
    if (busy) throw new Busy("Not now");
  }

  /** What somebody has tried since the last time we looked. */
  List<String> tried() {
    List<String> all = List.copyOf(tried);
    tried.clear();
    return all;
  }
}
`, `
const { Busy, Nonsense } = require('./office')

/** A head office that’s away until we say so. It remembers what arrived, and when somebody tried. */
class TestOffice {
  #tried = []
  #busy = false

  busy(busy) {
    this.#busy = busy
  }

  async send(sale) {
    this.#tried.push(sale)
    if (sale.startsWith('?')) throw new Nonsense('What’s that?')
    if (this.#busy) throw new Busy('Not now')
  }

  /** What somebody has tried since the last time we looked. */
  tried() {
    const all = this.#tried
    this.#tried = []
    return all
  }
}

module.exports = { TestOffice }
`)

const BOOK = file('TestBook.java test-book.js', `
/** The book with the points. Sometimes, it's shut for a while. */
class TestBook implements Book {
  private final Map<String, Integer> points = new TreeMap<>();
  private int shut = 0;

  /** The next few calls fail. */
  void shut(int times) {
    shut = times;
  }

  @Override
  public synchronized void add(String name, int more) {
    if (shut > 0) {
      shut--;
      throw new IllegalStateException("The book is shut");
    }
    points.merge(name, more, Integer::sum);
  }

  synchronized Map<String, Integer> points() {
    return new TreeMap<>(points);
  }
}

class Gate {
  private final PointsDesk desk;

  Gate(PointsDesk desk) {
    this.desk = desk;
  }

  void sends(String id, String name, int points) {
    desk.handle(new Message(id, name, points));
  }
}
`, `
/** The book with the points. Sometimes, it’s shut for a while. */
class TestBook {
  #points = {}
  #shut = 0

  /** The next few calls fail. */
  shut(times) {
    this.#shut = times
  }

  async add(name, more) {
    const isShut = this.#shut > 0
    if (isShut) this.#shut--
    await new Promise(done => setTimeout(done, 5))
    if (isShut) throw new Error('The book is shut')
    this.#points[name] = (this.#points[name] ?? 0) + more
  }

  points() {
    return { ...this.#points }
  }
}

class Gate {
  #desk

  constructor(desk) {
    this.#desk = desk
  }

  async sends(id, name, points) {
    await this.#desk.handle({ id, name, points })
  }
}

module.exports = { TestBook, Gate }
`)

const WEATHER = file('TestWeather.java test-weather.js', `
/** A weather service that we can switch off. It counts how often it was asked. */
class TestWeather implements Weather {
  private final AtomicInteger asked = new AtomicInteger();
  private volatile boolean away = false;

  void away(boolean away) {
    this.away = away;
  }

  @Override
  public String at(String place) {
    asked.incrementAndGet();
    try {
      Thread.sleep(300);
    } catch (InterruptedException e) {
      throw new IllegalStateException(e);
    }
    if (away) throw new IllegalStateException("No answer from the weather service");
    return "Fog at " + place;
  }

  int asked() {
    return asked.get();
  }
}

/** A clock that only moves when we want it to. */
class TestClock implements Clock {
  private long now = 1000;

  @Override
  public long now() {
    return now;
  }

  void forward(long seconds) {
    now += seconds;
  }
}
`, `
/** A weather service that we can switch off. It counts how often it was asked. */
class TestWeather {
  #asked = 0
  #away = false

  away(away) {
    this.#away = away
  }

  async at(place) {
    this.#asked++
    await new Promise(done => setTimeout(done, 5))
    if (this.#away) throw new Error('No answer from the weather service')
    return \`Fog at \${place}\`
  }

  asked() {
    return this.#asked
  }
}

/** A clock that only moves when we want it to. */
class TestClock {
  #now = 1000

  now() {
    return this.#now
  }

  forward(seconds) {
    this.#now += seconds
  }
}

module.exports = { TestWeather, TestClock }
`)

// ---- What several checks start with ----
const shop = async (t, room = 10) => {
  const printer = await t.make('TestPrinter')
  return { printer, desk: await t.make('PrintDesk', printer, room) }
}
const sales = async t => {
  const office = await t.make('TestOffice')
  return { office, resend: await t.make('Resend', office) }
}
const points = async t => {
  const book = await t.make('TestBook')
  return { book, gate: await t.make('Gate', await t.make('PointsDesk', book)) }
}
const forecast = async t => {
  const [weather, clock] = [await t.make('TestWeather'), await t.make('TestClock')]
  return { weather, clock, breaker: await t.make('Breaker', weather, clock) }
}
/** Three failures in a row, each of them really asked. */
const threeFail = async (t, { weather, breaker }) => {
  await weather.away(true)
  for (let i = 1; i <= 3; i++) await t.refusal(() => breaker.at('Lakeside'), `Question ${i} to a weather service that’s away`)
}

const SHOP = together(
  own('orders', 'What people have ordered', [['id', 'int primary key'], ['person', 'text not null'], ['item', 'text not null']], [[5, 'Ann', 'Postcard'], [6, 'Ben', 'Model train'], [7, 'Cem', 'Whistle']]),
  own('outbox', 'The mails that go with them', [['id', 'int generated always as identity primary key'], ['order_id', 'int not null references orders'], ['text', 'text not null'], ['state', "text not null default 'waiting'"], ['tries', 'int not null default 0'], ['due', 'timestamptz not null']], [
    [1, 5, 'Order 5: Postcard', 'sent', 1, '2026-03-04 09:00'], [2, 6, 'Order 6: Model train', 'waiting', 0, '2026-03-04 09:10'], [3, 7, 'Order 7: Whistle', 'waiting', 2, '2099-01-01 00:00'],
  ], 'alter table outbox alter column id restart with 4;'),
)

/** People order something, and each of them gets an e-mail. The mail service can only do so many. */
const SALE = {
  people: 600, distance: 40,
  asks: [{ id: 'order', name: 'Order something', share: 1, writes: 1, later: true }],
  things: { count: 100_000, skew: 0.6, kb: 1 },
  outside: { name: 'Mail service', can: 500, ms: 200 },
}

const lessons = {
  'design-later': {
    mode: 'write', file: either('PrintDesk.java', 'print-desk.js'),
    story: 'The museum prints a photo book for whoever wants one. That takes half a minute. Meanwhile, the page just stands there. So people press the button again. And now there are two books, and twice as many people are waiting.',
    learn: [
      'Whoever asks for something doesn’t have to wait until it’s done. It’s enough to know that it’s **going** to be done. So write it down, give them a number, and answer at once. On the web, that’s the status 202, “accepted”.',
      'What’s written down goes into a **queue**. A **worker** takes one thing after the other out of it, the oldest first. With more workers, it goes faster.',
      'With the number, people can ask how far it is. That’s also where they learn that it failed, because nobody is waiting for an error any more.',
      'A queue needs an end. If more comes in than goes out, it grows until the memory is full. It’s better to say no early. That’s called **back pressure**.',
    ],
    ...lit(`
class Main {
  public static void main(String[] args) {
    Queue<String> waiting = new ArrayDeque<>();
    waiting.add("Snow"); ‹1›
    System.out.println("Ann goes home, her book is number 1"); ‹1›
    waiting.add("Harbour"); ‹2›
    System.out.println("Ben goes home, his book is number 2"); ‹2›

    while (!waiting.isEmpty()) { ‹3›
      String title = waiting.poll(); ‹3›
      System.out.println("Printing " + title + ", " + waiting.size() + " left"); ‹3,4›
    }
  }
}
`, `
const waiting = []
waiting.push('Snow') ‹1›
console.log('Ann goes home, her book is number 1') ‹1›
waiting.push('Harbour') ‹2›
console.log('Ben goes home, his book is number 2') ‹2›

while (waiting.length > 0) { ‹3›
  const title = waiting.shift() ‹3›
  console.log(\`Printing \${title}, \${waiting.length} left\`) ‹3,4›
}
`, on => watch(
      [on(1), 'Ann wants a book. It isn’t printed yet, only written down. That takes no time at all, and she can go.', { Queue: 'Snow' }],
      [on(2), 'Ben comes, and doesn’t have to wait for Ann’s book.', { Queue: 'Snow, Harbour' }],
      [on(3), 'Somewhere else, a worker takes the oldest one out, and prints it.', { Queue: 'Harbour', Printer: 'Snow' }],
      [on(4), 'Then the next one. When nothing is left, the worker has a break.', { Queue: 'empty', Printer: 'Harbour' }],
    )),
    task: 'Write `PrintDesk(printer, room)`. `order(title)` prints nothing, and gives back a number at once: 1, 2, 3 and so on. If `room` orders are waiting already, it’s an error. `work()` is called by the workers: it prints the oldest one that’s waiting, and gives back `true`, or `false` if there was nothing to do. `state(number)` is `"waiting"`, `"printing"`, `"done"` or `"failed"`. There may be several workers, and while they print, others can still order.',
    given: [file('Printer.java printer.js', `
/** Prints a book. That takes a while, and it throws an error if something goes wrong. */
interface Printer {
  void print(String title);
}
`, `
/** Prints a book. That takes a while, and it throws an error if something goes wrong. This only shows what it can do. */
class Printer {
  async print(title) {
    throw new Error('Every printer needs a print of its own')
  }
}

module.exports = { Printer }
`)],
    starter: code(`
class PrintDesk {
  private final Printer printer;
  private final int room;
  private int last = 0;

  PrintDesk(Printer printer, int room) {
    this.printer = printer;
    this.room = room;
  }

  int order(String title) {
    printer.print(title);
    return ++last;
  }

  String state(int number) {
    return "done";
  }

  boolean work() {
    return false;
  }
}
`, `
class PrintDesk {
  #printer
  #room
  #last = 0

  constructor(printer, room) {
    this.#printer = printer
    this.#room = room
  }

  async order(title) {
    await this.#printer.print(title)
    return ++this.#last
  }

  state(number) {
    return 'done'
  }

  async work() {
    return false
  }
}

module.exports = { PrintDesk }
`),
    solution: code(`
class PrintDesk {
  private record Job(int number, String title) {}

  private final Printer printer;
  private final int room;
  private final Queue<Job> waiting = new ArrayDeque<>();
  private final Map<Integer, String> states = new HashMap<>();
  private int last = 0;

  PrintDesk(Printer printer, int room) {
    this.printer = printer;
    this.room = room;
  }

  synchronized int order(String title) {
    if (waiting.size() >= room) throw new IllegalStateException("Too many are waiting. Please come back later");
    int number = ++last;
    waiting.add(new Job(number, title));
    states.put(number, "waiting");
    return number;
  }

  synchronized String state(int number) {
    return states.get(number);
  }

  /** Only taking a job and writing down how it ended need the lock. While it's printing, nobody has to wait. */
  boolean work() {
    Job job = next();
    if (job == null) return false;
    try {
      printer.print(job.title());
      finish(job, "done");
    } catch (RuntimeException e) {
      finish(job, "failed");
    }
    return true;
  }

  private synchronized Job next() {
    Job job = waiting.poll();
    if (job != null) states.put(job.number(), "printing");
    return job;
  }

  private synchronized void finish(Job job, String state) {
    states.put(job.number(), state);
  }
}
`, `
class PrintDesk {
  #printer
  #room
  #waiting = []
  #states = new Map()
  #last = 0

  constructor(printer, room) {
    this.#printer = printer
    this.#room = room
  }

  order(title) {
    if (this.#waiting.length >= this.#room) throw new Error('Too many are waiting. Please come back later')
    const number = ++this.#last
    this.#waiting.push({ number, title })
    this.#states.set(number, 'waiting')
    return number
  }

  state(number) {
    return this.#states.get(number)
  }

  async work() {
    const job = this.#waiting.shift() // It’s out of the queue before anybody waits. So no other worker gets it.
    if (!job) return false
    this.#states.set(job.number, 'printing')
    try {
      await this.#printer.print(job.title)
      this.#states.set(job.number, 'done')
    } catch {
      this.#states.set(job.number, 'failed')
    }
    return true
  }
}

module.exports = { PrintDesk }
`),
    hints: [
      '`order` only does three things: count one up, put the number and the title into a queue, and write down that it’s `waiting`. For the queue, take «an `ArrayDeque`: `add` puts something in at the end, and `poll` takes the first one out, or gives `null`¦an array: `push` puts something in at the end, and `shift` takes the first one out, or gives `undefined`».',
      '`work` takes the first one out, prints it, and writes down how it ended. Put the printing into a `try`, and in the `catch` the state is `failed`. It’s still `true`, because there was something to do.',
      '«Two workers may come at once, so taking something out needs `synchronized`. But don’t put it on `work` itself, or nobody can order while it prints. Write two small methods with `synchronized`, one for taking and one for writing down the end, and print between them¦Two workers may come at once. So take the job out of the array before the first `await`, and not after it».',
    ],
    tests: [
      check('You get a number at once', async t => {
        const { printer, desk } = await shop(t)
        t.assert.equal([await desk.order('Snow'), await desk.order('Harbour')], [1, 2], 'the numbers of two orders')
        t.assert.equal([await t.read(printer, 'printed'), await desk.state(1)], [[], 'waiting'], 'what was printed before any worker came, and how far order 1 is,')
      }, { with: [PRINTER] }),
      check('The oldest first, until nothing is left', async t => {
        const { printer, desk } = await shop(t)
        await desk.order('Snow')
        await desk.order('Harbour')
        t.assert.equal([await desk.work(), await desk.state(1), await desk.state(2)], [true, 'done', 'waiting'], 'what work() gives back, and how far both orders are after that,')
        t.assert.equal([await desk.work(), await desk.work()], [true, false], 'what work() gives back when one was left, and then none,')
        t.assert.equal(await t.read(printer, 'printed'), ['Snow', 'Harbour'], 'what was printed')
      }, { with: [PRINTER] }),
      check('When it’s full, it says so', async t => {
        const { desk } = await shop(t, 2)
        await desk.order('Snow')
        await desk.order('Harbour')
        await t.refusal(() => desk.order('Fog'), 'A third order, with room for two,')
        await desk.work()
        t.assert.equal(await desk.order('Fog'), 3, 'the number of the next order. One was refused and never got a number, so this')
      }, { with: [PRINTER] }),
      check('If the paper gets stuck, the next one is still printed', async t => {
        const { printer, desk } = await shop(t)
        await printer.jamsAt('Snow')
        await desk.order('Snow')
        await desk.order('Harbour')
        t.assert.equal([await desk.work(), await desk.work()], [true, true], 'what work() gives back twice, when the first book gets stuck,')
        t.assert.equal([await desk.state(1), await desk.state(2)], ['failed', 'done'], 'how far both orders are')
      }, { with: [PRINTER] }),
      check('Two workers never print the same book', t => t.together({
        start: async x => { const all = await shop(x); await all.desk.order('Snow'); return all },
        callers: [['The first worker', x => x.desk.work()], ['The second worker', x => x.desk.work()]],
        judge: async (results, { printer }, x) => {
          const printed = await x.read(printer, 'printed')
          if (printed.length !== 1) return `One book was ordered, and ${printed.length} were printed.`
          return results.filter(r => r.value === true).length === 1 ? null : 'One of them has printed a book, and the other one had nothing to do. So one work() should give back true, and the other one false.'
        },
      }), { with: [PRINTER] }),
      check('Somebody orders while it’s printing', t => t.together({
        start: async x => { const all = await shop(x); await all.desk.order('Snow'); return all },
        callers: [['The worker', x => x.desk.work()], ['Ben', x => x.desk.order('Harbour')]],
        judge: async (results, { desk }) => (results[1].value === 2 && (await desk.state(1)) === 'done' ? null : 'Ben’s order should have got number 2, and Ann’s book should be done.'),
      }), { with: [PRINTER] }),
    ],
    takeaway: 'Take it, write it down, answer. The slow part happens later, somewhere else, and nobody stands in line for it.',
  },

  'design-again': {
    mode: 'write', file: either('Resend.java', 'resend.js'),
    story: 'Each of the 400 ticket machines sends its sales to the head office. At three o’clock, the office was away for a minute. All 400 machines tried again. Each second, all of them. When the office was back, it fell over at once.',
    learn: [
      'Many failures are gone after a moment. So try again, but not at once, and not all the time. Double the break after each try: 10 seconds, 20, 40. That’s called **exponential backoff**.',
      'Set a longest break, and a number of tries after which it’s enough. What’s given up goes onto a list for a person to look at, a **dead letter queue**. Don’t just throw it away.',
      'Not every error gets better. If the other side says that it doesn’t understand you, it won’t understand you tomorrow, either. Only try again when it’s about **now**.',
      'If 400 machines fail at the same moment, they also come back at the same moment. So real programs add a little chance to every break, called **jitter**.',
    ],
    ...lit(`
class Main {
  public static void main(String[] args) {
    int now = 0;
    int pause = 10; ‹1›
    for (int tries = 1; tries <= 6; tries++) { ‹2,4›
      System.out.println("Try " + tries + " at " + now + " s"); ‹2›
      now += pause; ‹2›
      pause = Math.min(pause * 2, 100); ‹3›
    }
    System.out.println("Somebody has to look at this"); ‹4›
  }
}
`, `
let now = 0
let pause = 10 ‹1›
for (let tries = 1; tries <= 6; tries++) { ‹2,4›
  console.log(\`Try \${tries} at \${now} s\`) ‹2›
  now += pause ‹2›
  pause = Math.min(pause * 2, 100) ‹3›
}
console.log('Somebody has to look at this') ‹4›
`, on => watch(
      [on(1), 'The first break is short. Maybe it was only a hiccup.', { pause: '10 s' }],
      [on(2), 'It tries, it fails, and it waits. Here, nothing ever works.', { tries: 1, now: '10 s' }],
      [on(3), 'Each break is twice as long as the one before. But never longer than 100 seconds.', { tries: 4, pause: '80 s', now: '70 s' }],
      [on(4), 'After six tries, it’s enough. Nobody forgets about it: a person has a look.', { tries: 6, pause: '100 s', now: '250 s' }],
    )),
    task: 'Write `Resend(office)`. `add(sale, now)` keeps a sale that’s due at once. `run(now)` is called every few seconds, and sends everything that’s due. Times are in seconds. After `Busy`, the sale is due again: 10 seconds after this try, then 20, 40, 80 and so on, but at most 300. After the eighth try, it’s given up. After `Nonsense`, it’s given up at once. `givenUp()` is the list of those sales, the first one first. One bad sale must not stop the others.',
    given: [file('Office.java office.js', `
/** The head office. It takes one sale after the other. */
interface Office {
  /**
   * @throws Busy if it can't take it right now
   * @throws Nonsense if it doesn't understand it, and never will
   */
  void send(String sale);
}

class Busy extends RuntimeException {
  Busy(String message) {
    super(message);
  }
}

class Nonsense extends RuntimeException {
  Nonsense(String message) {
    super(message);
  }
}
`, `
/** It can’t take it right now. */
class Busy extends Error {}

/** It doesn’t understand it, and never will. */
class Nonsense extends Error {}

/** The head office. It takes one sale after the other. This only shows what it can do. */
class Office {
  /** Throws Busy or Nonsense. */
  async send(sale) {
    throw new Error('Every office needs a send of its own')
  }
}

module.exports = { Busy, Nonsense, Office }
`)],
    starter: code(`
class Resend {
  private final Office office;
  private final List<String> waiting = new ArrayList<>();

  Resend(Office office) {
    this.office = office;
  }

  void add(String sale, long now) {
    waiting.add(sale);
  }

  void run(long now) {
    for (String sale : waiting) {
      office.send(sale);
    }
    waiting.clear();
  }

  List<String> givenUp() {
    return List.of();
  }
}
`, `
const { Busy, Nonsense } = require('./office')

class Resend {
  #office
  #waiting = []

  constructor(office) {
    this.#office = office
  }

  add(sale, now) {
    this.#waiting.push(sale)
  }

  async run(now) {
    for (const sale of this.#waiting) await this.#office.send(sale)
    this.#waiting = []
  }

  givenUp() {
    return []
  }
}

module.exports = { Resend }
`),
    solution: code(`
class Resend {
  private static final int MOST_TRIES = 8;
  private static final long FIRST_BREAK = 10;
  private static final long LONGEST_BREAK = 300;

  /** @param tries how often it has failed */
  private record Parcel(String sale, int tries, long due) {}

  private final Office office;
  private final List<String> givenUp = new ArrayList<>();
  private List<Parcel> waiting = new ArrayList<>();

  Resend(Office office) {
    this.office = office;
  }

  void add(String sale, long now) {
    waiting.add(new Parcel(sale, 0, now));
  }

  void run(long now) {
    List<Parcel> left = new ArrayList<>();
    for (Parcel parcel : waiting) {
      if (parcel.due() > now) {
        left.add(parcel);
        continue;
      }
      try {
        office.send(parcel.sale());
      } catch (Nonsense e) {
        givenUp.add(parcel.sale());
      } catch (Busy e) {
        int tries = parcel.tries() + 1;
        if (tries >= MOST_TRIES) givenUp.add(parcel.sale());
        else left.add(new Parcel(parcel.sale(), tries, now + breakAfter(tries)));
      }
    }
    waiting = left;
  }

  List<String> givenUp() {
    return List.copyOf(givenUp);
  }

  private static long breakAfter(int tries) {
    long pause = FIRST_BREAK;
    for (int i = 1; i < tries; i++) {
      pause = Math.min(pause * 2, LONGEST_BREAK);
    }
    return pause;
  }
}
`, `
const { Nonsense } = require('./office')

const MOST_TRIES = 8
const FIRST_BREAK = 10
const LONGEST_BREAK = 300

const breakAfter = tries => Math.min(FIRST_BREAK * 2 ** (tries - 1), LONGEST_BREAK)

class Resend {
  #office
  #waiting = [] // { sale, tries, due }
  #givenUp = []

  constructor(office) {
    this.#office = office
  }

  add(sale, now) {
    this.#waiting.push({ sale, tries: 0, due: now })
  }

  async run(now) {
    const due = this.#waiting.filter(parcel => parcel.due <= now)
    this.#waiting = this.#waiting.filter(parcel => parcel.due > now)
    for (const { sale, tries: before } of due) {
      const tries = before + 1
      try {
        await this.#office.send(sale)
      } catch (error) {
        if (error instanceof Nonsense || tries >= MOST_TRIES) this.#givenUp.push(sale)
        else this.#waiting.push({ sale, tries, due: now + breakAfter(tries) })
      }
    }
  }

  givenUp() {
    return [...this.#givenUp]
  }
}

module.exports = { Resend }
`),
    hints: [
      'Keep three things for each sale: its text, how often it has been tried, and when it’s due. «A small `record` is good for that¦A small object is good for that». In `run`, leave alone whatever is due after `now`.',
      'Put the `try` inside the loop, around a single `send`. «There are two `catch` blocks: one for `Nonsense`, which gives up, and one for `Busy`, which counts and makes a new break¦In the `catch`, look at the error: with `error instanceof Nonsense`, it gives up. Otherwise it counts and makes a new break».',
      'The break after try 1 is 10, after try 2 it’s 20. So it’s 10 times 2, and that `tries - 1` times: «a loop that doubles, with `Math.min(pause * 2, 300)`¦`Math.min(10 * 2 ** (tries - 1), 300)`». Add it to `now`, not to the time when it was due.',
    ],
    tests: [
      check('What’s due is sent, once', async t => {
        const { office, resend } = await sales(t)
        await resend.add('Ticket 1', 0)
        await resend.add('Ticket 2', 0)
        t.assert.equal(await office.tried(), [], 'what the office heard before the first run()')
        await resend.run(0)
        t.assert.equal(await office.tried(), ['Ticket 1', 'Ticket 2'], 'what the office heard')
        await resend.run(1000)
        t.assert.equal(await office.tried(), [], 'what it heard in the second run, when everything had arrived,')
      }, { with: [OFFICE] }),
      check('The breaks get longer, and then it’s enough', async t => {
        const { office, resend } = await sales(t)
        await office.busy(true)
        await resend.add('Ticket 1', 0)
        const times = []
        for (let now = 0; now <= 1500; now += 5) { await resend.run(now); if ((await office.tried()).length) times.push(now) }
        t.assert.equal(times, [0, 10, 30, 70, 150, 310, 610, 910], 'the times when it tried, in seconds, with breaks of 10, 20, 40, 80, 160, 300 and 300,')
        t.assert.equal(await resend.givenUp(), ['Ticket 1'], 'what was given up')
      }, { with: [OFFICE] }),
      check('The office comes back', async t => {
        const { office, resend } = await sales(t)
        await office.busy(true)
        await resend.add('Ticket 1', 0)
        await resend.run(0)
        await resend.run(10)
        await office.busy(false)
        await office.tried()
        await resend.run(30)
        await resend.run(2000)
        t.assert.equal([await office.tried(), await resend.givenUp()], [['Ticket 1'], []], 'what the office heard after it came back, and what was given up,')
      }, { with: [OFFICE] }),
      check('Nonsense stays nonsense', async t => {
        const { office, resend } = await sales(t)
        await resend.add('?!', 0)
        await resend.add('Ticket 1', 0)
        await resend.run(0)
        t.assert.equal(await office.tried(), ['?!', 'Ticket 1'], 'what the office heard, with a sale that’s nonsense and a good one after it,')
        for (let now = 10; now <= 1000; now += 10) await resend.run(now)
        t.assert.equal([await office.tried(), await resend.givenUp()], [[], ['?!']], 'what it heard after that, and what was given up,')
      }, { with: [OFFICE] }),
      check('Each one has its own breaks', async t => {
        const { office, resend } = await sales(t)
        await office.busy(true)
        await resend.add('Ticket 1', 0)
        await resend.run(0)
        await resend.add('Ticket 2', 5)
        await office.tried()
        await resend.run(5)
        t.assert.equal(await office.tried(), ['Ticket 2'], 'what was tried after 5 seconds, when Ticket 1 is only due after 10 and Ticket 2 is new,')
        await resend.run(10)
        t.assert.equal(await office.tried(), ['Ticket 1'], 'what was tried after 10 seconds')
      }, { with: [OFFICE] }),
      check('The break begins with the try', async t => {
        const { office, resend } = await sales(t)
        await office.busy(true)
        await resend.add('Ticket 1', 0)
        await resend.run(0)
        await resend.run(100)
        await office.tried()
        await resend.run(115)
        t.assert.equal(await office.tried(), [], 'what was tried after 115 seconds, when the second try came after 100 and the next break is 20,')
        await resend.run(120)
        t.assert.equal(await office.tried(), ['Ticket 1'], 'what was tried after 120 seconds')
      }, { with: [OFFICE] }),
      check('Nobody can change your list', async t => {
        const { resend } = await sales(t)
        await resend.add('?', 0)
        await resend.run(0)
        await t.meddle(resend, 'givenUp')
      }, { with: [OFFICE] }),
    ],
    takeaway: 'Try again, with breaks that get longer, and with an end. And only if waiting can help.',
  },

  'design-once': {
    mode: 'write', file: either('PointsDesk.java', 'points-desk.js'),
    story: 'For every trip, the gate sends a message, and the traveller gets points. Yesterday, the “thank you” from the points desk got lost on the way. So the gate sent its message again. Ann got her points twice. She hasn’t complained.',
    learn: [
      'If no answer comes, nobody knows what happened. Did the message get lost, or only the answer? To be safe, you send it again. So sooner or later, **every message comes twice**.',
      'You can’t prevent that. But you can make it harmless: whoever gets the message sees to it that the second one changes nothing. That’s called **idempotent**.',
      'For that, each message needs an **id** from whoever sent it, and sending it again doesn’t change that id. Don’t compare the contents: two trips can earn the same points.',
      'Write down the id only when the work is done. If you do it before, and then something breaks, the next try is thrown away, and the points are lost.',
    ],
    ...lit(`
class Main {
  static final Set<String> done = new HashSet<>();
  static int points = 0;

  static void handle(String id, int more) {
    if (done.contains(id)) { ‹3›
      System.out.println(id + ": I know that one"); ‹3›
      return; ‹3›
    }
    points += more; ‹1›
    done.add(id); ‹2›
    System.out.println(id + ": " + points + " points"); ‹2,4›
  }

  public static void main(String[] args) {
    handle("trip-1", 5); ‹1›
    handle("trip-1", 5); ‹3›
    handle("trip-2", 5); ‹4›
  }
}
`, `
const done = new Set()
let points = 0

function handle(id, more) {
  if (done.has(id)) { ‹3›
    console.log(\`\${id}: I know that one\`) ‹3›
    return ‹3›
  }
  points += more ‹1›
  done.add(id) ‹2›
  console.log(\`\${id}: \${points} points\`) ‹2,4›
}

handle('trip-1', 5) ‹1›
handle('trip-1', 5) ‹3›
handle('trip-2', 5) ‹4›
`, on => watch(
      [on(1), 'A trip for five points. The id is new, so they are added.', { points: 5 }],
      [on(2), 'Only now it writes down the id. The work is done.', { done: 'trip-1' }],
      [on(3), 'The answer got lost, so the same message comes again. The id is known, and nothing changes.', { points: 5 }],
      [on(4), 'Another trip, and also five points. It has an id of its own, so it counts.', { points: 10, done: 'trip-1, trip-2' }],
    )),
    task: 'Write `PointsDesk(book)`. `handle(message)` writes the points of the message into the book. Every message can come several times, even twice at the same moment, but its points count once. If the book throws an error, `handle` throws it, too. The gate then sends the message again, and it has to count. Never let `handle` end without an error before the points are really in the book.',
    given: [file('Book.java book.js', `
/** @param id chosen by the gate. If it sends a message again, the id stays the same. */
record Message(String id, String name, int points) {}

/** The book with everybody's points. It throws an error if it can't write right now, and then nothing has changed. */
interface Book {
  void add(String name, int points);
}
`, `
/**
 * The book with everybody’s points. It throws an error if it can’t write right now, and then
 * nothing has changed. This only shows what it can do. A message is { id, name, points }. The
 * gate chooses the id, and if it sends a message again, the id stays the same.
 */
class Book {
  async add(name, points) {
    throw new Error('Every book needs an add of its own')
  }
}

module.exports = { Book }
`)],
    starter: code(`
class PointsDesk {
  private final Book book;

  PointsDesk(Book book) {
    this.book = book;
  }

  void handle(Message message) {
    book.add(message.name(), message.points());
  }
}
`, `
class PointsDesk {
  #book

  constructor(book) {
    this.#book = book
  }

  async handle({ id, name, points }) {
    await this.#book.add(name, points)
  }
}

module.exports = { PointsDesk }
`),
    solution: code(`
class PointsDesk {
  private final Book book;
  private final Map<String, Boolean> done = new ConcurrentHashMap<>();

  PointsDesk(Book book) {
    this.book = book;
  }

  /** Whoever comes with an id that's being worked on waits for it. If the work fails, the id isn't kept. */
  void handle(Message message) {
    done.computeIfAbsent(message.id(), id -> {
      book.add(message.name(), message.points());
      return true;
    });
  }
}
`, `
class PointsDesk {
  #book
  #done = new Map() // id → the promise of the work

  constructor(book) {
    this.#book = book
  }

  async handle({ id, name, points }) {
    if (!this.#done.has(id)) this.#done.set(id, this.#book.add(name, points))
    try {
      await this.#done.get(id) // Whoever comes second waits for the same work.
    } catch (error) {
      this.#done.delete(id)
      throw error
    }
  }
}

module.exports = { PointsDesk }
`),
    hints: [
      'Keep the ids of what’s done. If an id is among them, there’s nothing left to do. Add the points first, and write down the id after that.',
      '«Two threads with the same message can both see that the id is new. So looking, adding and writing down belong together. The simplest way is `synchronized` on `handle`¦Between looking and writing down, there’s an `await`, and the same message may come in just then. So there must be something in your notes before the first `await`. But if it’s only “done”, that’s a lie until the points are in the book».',
      '«Faster is a `ConcurrentHashMap`: `computeIfAbsent(id, …)` does the work only for a new id, lets the second one wait, and keeps nothing if the work throws an error¦Keep the promise: `done.set(id, book.add(…))`, and then everybody does `await done.get(id)`. If it fails, take the id out again, and throw the error on».',
    ],
    tests: [
      check('Every trip counts', async t => {
        const { book, gate } = await points(t)
        await gate.sends('trip-1', 'Ann', 5)
        await gate.sends('trip-2', 'Ben', 3)
        await gate.sends('trip-3', 'Ann', 5)
        t.assert.equal(await t.read(book, 'points'), { Ann: 10, Ben: 3 }, 'the points in the book, after Ann made two trips for 5 points and Ben one for 3,')
      }, { with: [BOOK] }),
      check('The same message again changes nothing', async t => {
        const { book, gate } = await points(t)
        await gate.sends('trip-1', 'Ann', 5)
        await gate.sends('trip-2', 'Ann', 3)
        await gate.sends('trip-1', 'Ann', 5)
        await gate.sends('trip-2', 'Ann', 3)
        t.assert.equal(await t.read(book, 'points'), { Ann: 8 }, 'the points in the book, when both messages came twice,')
      }, { with: [BOOK] }),
      check('If the book was shut, the next try counts', async t => {
        const { book, gate } = await points(t)
        await book.shut(2)
        for (const which of ['first', 'second']) await t.refusal(() => gate.sends('trip-1', 'Ann', 5), `The ${which} try, while the book is shut,`)
        await gate.sends('trip-1', 'Ann', 5)
        await gate.sends('trip-1', 'Ann', 5)
        t.assert.equal(await t.read(book, 'points'), { Ann: 5 }, 'the points in the book, after two tries that failed and two more')
      }, { with: [BOOK] }),
      check('Twice at the same moment', t => t.together({
        start: x => points(x),
        callers: [['The first message', x => x.gate.sends('trip-1', 'Ann', 5)], ['The second one', x => x.gate.sends('trip-1', 'Ann', 5)]],
        judge: async (results, { book }, x) => {
          const { Ann = 0 } = await x.read(book, 'points')
          return Ann === 5 && results.every(r => !r.error) ? null : `The same message came twice, for 5 points. Now Ann has ${Ann}.`
        },
      }), { with: [BOOK] }),
      check('Never “fine” if it isn’t', t => t.together({
        start: async x => { const all = await points(x); await all.book.shut(1); return all },
        callers: [['The first message', x => x.gate.sends('trip-1', 'Ann', 5)], ['The second one', x => x.gate.sends('trip-1', 'Ann', 5)]],
        judge: async (results, { book, gate }, x) => {
          const { Ann = 0 } = await x.read(book, 'points')
          const isFine = results.some(r => !r.error)
          if (isFine && Ann !== 5) return `The book was shut for a moment. One of the two was told that all is well, so nobody sends it again. But Ann has ${Ann} points instead of 5.`
          await gate.sends('trip-1', 'Ann', 5)
          const { Ann: later = 0 } = await x.read(book, 'points')
          return later === 5 ? null : `The book was shut for a moment, and the message came once more after that. Now Ann has ${later} points instead of 5.`
        },
      }), { with: [BOOK] }),
      check('Two different trips at the same moment', t => t.together({
        start: x => points(x),
        callers: [['The first trip', x => x.gate.sends('trip-1', 'Ann', 5)], ['The second one', x => x.gate.sends('trip-2', 'Ann', 5)]],
        judge: async (results, { book }, x) => {
          const { Ann = 0 } = await x.read(book, 'points')
          return Ann === 10 ? null : `These were two different trips, for 5 points each. Now Ann has ${Ann}.`
        },
      }), { with: [BOOK] }),
    ],
    takeaway: 'Send it until somebody says yes, and see to it that the second time changes nothing. Together, that’s as good as “exactly once”.',
  },

  'design-outbox': {
    kind: 'sql', mode: 'write', railway: false, tables: [], ...SHOP,
    story: 'The museum shop saved an order, and then the power went out. The customer never got a mail. So they turned it round: first the mail, then the order. The next day, somebody got a mail for an order that doesn’t exist.',
    learn: [
      'Two systems can’t change in one step. Whatever comes first, the power can go out right after it. But two rows in **one database** can: that’s what a transaction is for.',
      'So don’t send the mail. Write it down, next to the order, in the same transaction. That table is called an **outbox**. Either both are there, or neither.',
      'A worker then takes the mails out and sends them. With several workers, `FOR UPDATE SKIP LOCKED` has each of them leave out what another one is holding. Nobody waits, and no mail is taken twice.',
      'A worker can die, too. So it doesn’t delete the mail. It moves `due` a few minutes on, like borrowing a book. If it never comes back, the mail is due again, and somebody else takes it.',
    ],
    example: `BEGIN;
INSERT INTO orders (id, person, item)
VALUES (8, 'Eva', 'Poster');
INSERT INTO outbox (order_id, text, due)
VALUES (8, 'Order 8: Poster', now());
COMMIT;

SELECT id, text FROM outbox
WHERE state = 'waiting' AND due <= now()
ORDER BY due
LIMIT 1
FOR UPDATE SKIP LOCKED;`,
    visual: film('outbox', ['id', 'text', 'state', 'due'], rowsFrom(SHOP, 'outbox').map(({ key, id, text, state, due }) => ({ key, id, text, state, due: due.startsWith('2099') ? '2099' : '4 Mar' })))
      .step([1, 2, 3], 'Somebody orders a poster. The transaction is open, and nobody else can see anything yet.')
      .step([4, 5], 'The mail goes into the outbox. It isn’t sent, only written down.', ({ rows }) => ({ rows: [...rows, { key: 4, id: 4, text: 'Order 8: Poster', state: 'waiting', due: 'now' }], fresh: [4] }))
      .step([6], 'With the commit, the order and its mail are both there. Without it, neither would be.')
      .step([8, 9], 'A worker looks for mails that are waiting and due. Mail 1 is sent already, and 3 is for later.', { off: [1, 3], hot: ['state', 'due'] })
      .step([10, 11, 12], 'It takes the oldest one, and locks it. A second worker skips that row, and gets mail 4.', ({ rows }) => ({ title: 'what comes back', cols: ['id', 'text'], rows: rows.filter(r => r.id === 2), off: [] })).done(),
    task: 'Dee orders a `Snow globe`. In one transaction, add order 8 and its mail with the text `Order 8: Snow globe`, due right now. After that, be the worker, with one statement: take the ten mails that have been waiting longest since they were due, and skip those that another worker has locked. Move their `due` to five minutes from now, add one to `tries`, and return `id` and `text`.',
    starter: `BEGIN;

-- the order, and its mail

COMMIT;

-- the worker takes what's due
UPDATE outbox
SET
`,
    solution: `BEGIN;
INSERT INTO orders (id, person, item)
VALUES (8, 'Dee', 'Snow globe');
INSERT INTO outbox (order_id, text, due)
VALUES (8, 'Order 8: Snow globe', now());
COMMIT;

UPDATE outbox
SET due = now() + interval '5 minutes', tries = tries + 1
WHERE id IN (
  SELECT id FROM outbox
  WHERE state = 'waiting' AND due <= now()
  ORDER BY due
  LIMIT 10
  FOR UPDATE SKIP LOCKED
)
RETURNING id, text;`,
    hints: [
      'The first half is almost the example, with another name and another item. `state` and `tries` already have a value of their own, so you can leave them out.',
      'The worker’s statement is an `UPDATE`. Which rows? `WHERE id IN (SELECT id FROM outbox …)`, and in the brackets goes the `SELECT` from the example, with `LIMIT 10`.',
      '`SET due = now() + interval \'5 minutes\', tries = tries + 1`, and at the very end `RETURNING id, text`.',
    ],
    tests: [
      check('Order 8 is there, and so is its mail', async t => {
        await t.sql('ROLLBACK')
        t.assert.equal(await t.sql('SELECT person, item FROM orders WHERE id = 8'), [{ person: 'Dee', item: 'Snow globe' }], 'order 8')
        t.assert.equal(await t.sql('SELECT text, state FROM outbox WHERE order_id = 8'), [{ text: 'Order 8: Snow globe', state: 'waiting' }], 'the mail for order 8')
      }),
      check('Either both, or neither', async t => {
        await t.sql('ROLLBACK')
        await t.sql('DELETE FROM outbox WHERE order_id = 8; DELETE FROM orders WHERE id = 8; ALTER TABLE outbox ADD CONSTRAINT "The outbox is broken" CHECK (order_id <> 8)')
        await t.sql(t.code).catch(() => {})
        await t.sql('ROLLBACK')
        if ((await t.sql('SELECT id FROM orders WHERE id = 8')).length) throw new Error('We broke the outbox, so the mail couldn’t be written. But order 8 is there, and Dee will never hear of it. Both belong into the same transaction.')
      }),
      check('The worker takes what’s waiting and due', async t => {
        const mails = [...t.returned].sort((a, b) => a.id - b.id)
        t.assert.equal(mails, [{ id: 2, text: 'Order 6: Model train' }, { id: 4, text: 'Order 8: Snow globe' }], 'what comes back, when mail 1 is sent already and mail 3 isn’t due yet,')
      }),
      check('For five minutes, they are taken', async t => {
        await t.sql('ROLLBACK')
        const mails = await t.sql("SELECT id, tries, state, CASE WHEN due BETWEEN now() + interval '4 minutes' AND now() + interval '6 minutes' THEN 'in five minutes' ELSE 'at another time' END AS due FROM outbox ORDER BY id")
        t.assert.equal(mails, [
          { id: 1, tries: 1, state: 'sent', due: 'at another time' }, { id: 2, tries: 1, state: 'waiting', due: 'in five minutes' },
          { id: 3, tries: 2, state: 'waiting', due: 'at another time' }, { id: 4, tries: 1, state: 'waiting', due: 'in five minutes' },
        ], 'the outbox after that')
      }),
      check('Ten at once, and the oldest first', async t => {
        const ids = t.returned.map(m => m.id).sort((a, b) => a - b)
        t.assert.equal(ids, [2, 26, 27, 28, 29, 30, 31, 32, 33, 34], 'the ids that come back, when mails 20 to 34 are waiting, too, and the highest ones were due first,')
      }, { before: "INSERT INTO outbox (id, order_id, text, due) OVERRIDING SYSTEM VALUE SELECT n, 5, 'Mail ' || n, timestamptz '2026-03-04 12:00' - n * interval '1 minute' FROM generate_series(20, 34) n; UPDATE outbox SET due = '2026-03-04 09:00' WHERE id = 2;" }),
      written('The order and its mail are one transaction', /\b(begin|start\s+transaction)\b[\s\S]*\binto\s+(orders|outbox)\b[\s\S]*\binto\s+(orders|outbox)\b[\s\S]*\bcommit\b/i, 'Put both INSERTs between BEGIN and COMMIT.'),
      written('Two workers don’t get in each other’s way', /\bfor\s+(no\s+key\s+)?update\s+(of\s+\w+\s+)?skip\s+locked\b/i, 'End the inner SELECT with FOR UPDATE SKIP LOCKED.'),
    ],
    takeaway: 'What must happen together goes into one database, in one transaction. Everything else follows from there, as often as it takes.',
  },

  'design-breaker': {
    mode: 'write', file: either('Breaker.java', 'breaker.js'),
    story: 'The app shows the weather for every station. Then the weather service broke. Each page waited ten seconds for it, and gave up. Soon, all the servers did was wait. In the end, nobody could buy a ticket, because of the weather.',
    learn: [
      'If somebody can’t answer, asking them more often makes it worse: for them, and for you, because each question makes somebody wait.',
      'So after a few failures in a row, **stop asking** for a while, and say at once that it doesn’t work. That’s a **circuit breaker**, named after the switch that turns off the power before the house burns.',
      'After the break, let **one** question through. If it works, everything is as before. If not, there’s another break. All the others still get their no at once.',
      'And what do you say instead? Often there’s something better than an error: the page without the weather, or the weather of an hour ago.',
    ],
    ...lit(`
class Main {
  static int failures = 0;
  static int breakUntil = 0;

  static String ask(int now, boolean works) {
    if (now < breakUntil) return "No, and I didn't even ask"; ‹2›
    if (works) {
      failures = 0; ‹4›
      return "Fog"; ‹4›
    }
    failures++; ‹1›
    if (failures >= 3) breakUntil = now + 30; ‹1,3›
    return "No";
  }

  public static void main(String[] args) {
    for (int now = 1; now <= 3; now++) System.out.println(ask(now, false)); ‹1›
    System.out.println(ask(4, false)); ‹2›
    System.out.println(ask(33, false)); ‹3›
    System.out.println(ask(63, true)); ‹4›
  }
}
`, `
let failures = 0
let breakUntil = 0

function ask(now, works) {
  if (now < breakUntil) return 'No, and I didn’t even ask' ‹2›
  if (works) {
    failures = 0 ‹4›
    return 'Fog' ‹4›
  }
  failures++ ‹1›
  if (failures >= 3) breakUntil = now + 30 ‹1,3›
  return 'No'
}

for (let now = 1; now <= 3; now++) console.log(ask(now, false)) ‹1›
console.log(ask(4, false)) ‹2›
console.log(ask(33, false)) ‹3›
console.log(ask(63, true)) ‹4›
`, on => watch(
      [on(1), 'Three questions, three failures in a row. That’s enough.', { failures: 3, 'break until': '33 s' }],
      [on(2), 'One second later, somebody else asks. They get their no at once, and nobody bothers the service.', { now: '4 s' }],
      [on(3), 'The break is over, so one question goes through. It fails, and the next break begins.', { now: '33 s', failures: 4, 'break until': '63 s' }],
      [on(4), 'After that break, it works. All is forgotten, and everybody may ask again.', { now: '63 s', failures: 0, answer: 'Fog' }],
    )),
    task: 'Write `Breaker(weather, clock)`. `at(place)` asks the weather service and gives back its answer, or throws its error. After three failures in a row, it takes a break of 30 seconds: every call throws an error at once, without asking. After that, one question goes through. While that one is on its way, all others still get an error at once. If it works, everybody may ask again. If not, there’s another break of 30 seconds. The service is slow, so nobody may wait for somebody else’s question.',
    given: [file('Weather.java weather.js', `
/** A service on the internet. It's slow, and sometimes it doesn't work at all. Then it throws an error. */
interface Weather {
  String at(String place);
}

interface Clock {
  /** In seconds. */
  long now();
}
`, `
/** A service on the internet. It’s slow, and sometimes it doesn’t work at all. Then it throws an error. This only shows what it can do. */
class Weather {
  async at(place) {
    throw new Error('Every weather service needs an at of its own')
  }
}

class Clock {
  /** In seconds. */
  now() {
    return Math.floor(Date.now() / 1000)
  }
}

module.exports = { Weather, Clock }
`)],
    starter: code(`
class Breaker {
  private final Weather weather;
  private final Clock clock;

  Breaker(Weather weather, Clock clock) {
    this.weather = weather;
    this.clock = clock;
  }

  String at(String place) {
    return weather.at(place);
  }
}
`, `
class Breaker {
  #weather
  #clock

  constructor(weather, clock) {
    this.#weather = weather
    this.#clock = clock
  }

  async at(place) {
    return this.#weather.at(place)
  }
}

module.exports = { Breaker }
`),
    solution: code(`
class Breaker {
  private static final int MOST_FAILURES = 3;
  private static final long BREAK = 30;

  private final Weather weather;
  private final Clock clock;
  private int failures = 0;
  private long breakUntil = 0;
  private boolean isTrying = false;

  Breaker(Weather weather, Clock clock) {
    this.weather = weather;
    this.clock = clock;
  }

  /** The lock is only for the numbers. While the question is on its way, nobody has it. */
  String at(String place) {
    letThrough();
    try {
      String answer = weather.at(place);
      itWorked();
      return answer;
    } catch (RuntimeException e) {
      itFailed();
      throw e;
    }
  }

  private synchronized void letThrough() {
    if (failures < MOST_FAILURES) return;
    if (isTrying || clock.now() < breakUntil) throw new IllegalStateException("The weather service has a break");
    isTrying = true;
  }

  private synchronized void itWorked() {
    failures = 0;
    isTrying = false;
  }

  private synchronized void itFailed() {
    failures++;
    isTrying = false;
    if (failures >= MOST_FAILURES) breakUntil = clock.now() + BREAK;
  }
}
`, `
const MOST_FAILURES = 3
const BREAK = 30

class Breaker {
  #weather
  #clock
  #failures = 0
  #breakUntil = 0
  #isTrying = false

  constructor(weather, clock) {
    this.#weather = weather
    this.#clock = clock
  }

  async at(place) {
    this.#letThrough()
    try {
      const answer = await this.#weather.at(place)
      this.#failures = 0
      return answer
    } catch (error) {
      this.#failures++
      if (this.#failures >= MOST_FAILURES) this.#breakUntil = this.#clock.now() + BREAK
      throw error
    } finally {
      this.#isTrying = false
    }
  }

  #letThrough() {
    if (this.#failures < MOST_FAILURES) return
    if (this.#isTrying || this.#clock.now() < this.#breakUntil) throw new Error('The weather service has a break')
    this.#isTrying = true
  }
}

module.exports = { Breaker }
`),
    hints: [
      'You need three things: how many failures there were in a row, until when the break lasts, and whether somebody is trying it out right now. Before you ask, look at them. After the answer, change them.',
      'An answer sets the failures back to 0. A failure adds one, and from three on, it also sets the end of the break: `clock.now() + 30`. Don’t forget to throw the error on.',
      '«Put the looking and the changing into small methods with `synchronized`, but never the question itself. Otherwise, everybody waits for the slowest one¦After the break, whoever comes first has to write down that somebody is trying, before the first `await`. Take that back in a `finally`, whatever happened».',
    ],
    tests: [
      check('While it works, you don’t notice it', async t => {
        const { weather, breaker } = await forecast(t)
        t.assert.equal([await breaker.at('Lakeside'), await breaker.at('Porto')], ['Fog at Lakeside', 'Fog at Porto'], 'two answers')
        t.assert.equal(await weather.asked(), 2, 'how often the service was asked')
      }, { with: [WEATHER] }),
      check('After three failures in a row, nobody asks any more', async t => {
        const all = await forecast(t)
        await threeFail(t, all)
        await t.refusal(() => all.breaker.at('Lakeside'), 'The fourth question')
        await all.clock.forward(29)
        await t.refusal(() => all.breaker.at('Porto'), 'A question after 29 seconds')
        t.assert.equal(await all.weather.asked(), 3, 'how often the service was asked, when three failed and two more came during the break,')
      }, { with: [WEATHER] }),
      check('Only failures in a row count', async t => {
        const { weather, breaker } = await forecast(t)
        for (let round = 1; round <= 3; round++) {
          await weather.away(true)
          for (let i = 1; i <= 2; i++) await t.refusal(() => breaker.at('Lakeside'), 'A question to a weather service that’s away')
          await weather.away(false)
          t.assert.equal(await breaker.at('Lakeside'), 'Fog at Lakeside', 'the answer after two failures')
        }
        t.assert.equal(await weather.asked(), 9, 'how often the service was asked')
      }, { with: [WEATHER] }),
      check('If it works again, everything is as before', async t => {
        const all = await forecast(t)
        const { weather, clock, breaker } = all
        await threeFail(t, all)
        await weather.away(false)
        await clock.forward(30)
        t.assert.equal([await breaker.at('Lakeside'), await breaker.at('Porto')], ['Fog at Lakeside', 'Fog at Porto'], 'two answers after the break')
        await threeFail(t, all)
        t.assert.equal(await weather.asked(), 8, 'how often the service was asked: three failures, two answers, and then three failures until the next break. This')
      }, { with: [WEATHER] }),
      check('If it still doesn’t work, there’s another break', async t => {
        const all = await forecast(t)
        const { weather, clock, breaker } = all
        await threeFail(t, all)
        for (let i = 1; i <= 3; i++) {
          await clock.forward(30)
          for (const which of ['first', 'second']) await t.refusal(() => breaker.at('Lakeside'), `The ${which} question after a break, while the service is still away,`)
          t.assert.equal(await weather.asked(), 3 + i, `how often the service was asked by then, with one question after ${i === 1 ? 'the break' : `each of the ${i} breaks`},`)
        }
      }, { with: [WEATHER] }),
      check('After the break, only one goes through', t => t.together({
        start: async x => { const all = await forecast(x); await threeFail(x, all); await all.clock.forward(30); return all },
        callers: [['Ann', x => x.breaker.at('Lakeside')], ['Ben', x => x.breaker.at('Porto')]],
        judge: async (results, { weather }) => {
          const asked = await weather.asked() - 3
          return asked === 1 ? null : `The break is over, and the service is still away. One question is enough to find out, but it was asked ${asked} times.`
        },
      }), { with: [WEATHER] }),
      check('Nobody waits for somebody else', t => t.together({
        start: x => forecast(x),
        callers: [['Ann', x => x.breaker.at('Lakeside')], ['Ben', x => x.breaker.at('Porto')]],
        judge: results => (results[0].value === 'Fog at Lakeside' && results[1].value === 'Fog at Porto' ? null : 'The service works, so each of them should get their own answer.'),
      }), { with: [WEATHER] }),
    ],
    takeaway: 'Whoever is down needs a rest, and you need your threads. After a few failures, stop asking, and try again later with one question.',
  },

  'design-outside': {
    kind: 'traffic', mode: 'draw',
    story: 'It’s the evening of the big sale. 600 people a second order something, and each order sends a mail while the customer waits. The mail service belongs to somebody else. It takes 500 mails a second, and not one more. Nobody can change that.',
    learn: [
      'If you wait for somebody slow, you’re as slow as they are. And if they can only do so much, that’s also **your** limit. Even if you buy a hundred servers.',
      'A queue cuts that line. People only wait until their order is written down. The mails pile up at the peak, and go out a few minutes later.',
      'So a queue doesn’t make anything faster. It moves the work to a time when there’s room for it. That works if the peak ends some day.',
      'And while the others have a bad day, you go on. The queue grows, and when they are back, the workers catch up.',
    ],
    visual: evenings(undefined,
      [draw('balancer', 'server', 'server', 'database', 'outside'), 'Every order waits for the mail service. It’s full, and with it, everybody waits.', { at: 34 }],
      [draw('balancer', 'server', 'server', 'database', 'outside', 'queue'), 'With a queue, ordering is quick. But nobody takes the mails out, so it only grows.', { at: 34 }],
      [draw('balancer', 'server', 'server', 'database', 'outside', 'queue', 'worker', 'worker', 'worker'), 'Three workers send 300 mails a second. That’s fewer than come in.', { at: 34 }],
      [draw('balancer', 'server', 'server', 'database', 'outside', 'queue', 'worker', 'worker', 'worker', 'worker'), 'The mail service breaks for ten minutes. People still order, and their mails wait.', { at: 40, broken: 'outside' }]),
    scene: SALE, shop: ['server', 'queue', 'worker'],
    task: 'People shouldn’t have to wait for the mail service, and also not notice when it’s away for ten minutes. Every mail should go out within 10 minutes, or within 20 if the service was away. You have $500 a month.',
    starter: draw('balancer', 'server', 'server', 'database', 'outside'),
    solution: draw('balancer', 'server', 'server', 'database', 'outside', 'queue', 'worker', 'worker', 'worker', 'worker', 'worker'),
    hints: [
      'Put a queue between the servers and the mail service. Then ordering is quick, but the mails still need somebody who takes them out.',
      'A worker sends 20 mails at the same time, and each of them takes 200 ms. So one worker can do 100 a second.',
      'The mail service can do 500 a second, so five workers keep it busy. A sixth one would only cost money, and stand in line.',
    ],
    tests: [
      fast(95, 150), working(999), soon('e-mail', 10),
      breaking('outside', { of: 999, name: 'The mail service is away, and people can still order' }),
      soon('e-mail', 20, { broken: 'outside', name: 'It’s away, and every e-mail is sent within 20 minutes' }),
      atMost(500),
    ],
    takeaway: 'What’s slow and belongs to somebody else goes behind a queue. Then their bad day isn’t yours.',
  },
}

export default { lessons, build, test }
