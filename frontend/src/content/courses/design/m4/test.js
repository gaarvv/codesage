// The test of module 4.
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { check, code, file } from '../parts.js'

const CLOCK = file('TestClock.java test-clock.js', `
class TestClock implements Clock {
  private long now = 0;

  @Override
  public long now() {
    return now;
  }

  void forward(long minutes) {
    now += minutes;
  }
}
`, `
class TestClock {
  #now = 0

  now() {
    return this.#now
  }

  forward(minutes) {
    this.#now += minutes
  }
}

module.exports = { TestClock }
`)
const KITCHEN = file('TestKitchen.java test-kitchen.js', `
/** Numbers its plates, and drops the first few if you ask it to. */
class TestKitchen implements Kitchen {
  private final AtomicInteger cooked = new AtomicInteger();
  private final AtomicInteger drops;

  TestKitchen(int drops) {
    this.drops = new AtomicInteger(drops);
  }

  @Override
  public String cook(String dish) {
    int number = cooked.incrementAndGet();
    if (drops.getAndDecrement() > 0) {
      throw new IllegalStateException("Plate " + number + " fell down");
    }
    return dish + " on plate " + number;
  }

  int cooked() {
    return cooked.get();
  }
}
`, `
/** Numbers its plates, and drops the first few if you ask it to. */
class TestKitchen {
  #cooked = 0
  #drops

  constructor(drops) {
    this.#drops = drops
  }

  async cook(dish) {
    const number = ++this.#cooked
    await new Promise(done => { setTimeout(done, 5) })
    if (this.#drops-- > 0) throw new Error(\`Plate \${number} fell down\`)
    return \`\${dish} on plate \${number}\`
  }

  cooked() {
    return this.#cooked
  }
}

module.exports = { TestKitchen }
`)

export default {
  questions: [
    ask('Two people press “Buy” at the same moment, and both get the last seat. In the code, it says: if the seat is free, write the name down. What’s missing?',
      ['Looking and writing have to be one step', 'It has to look twice before it writes', 'The page has to hide the button faster', 'The server has to be faster'],
      'However fast it is, there’s always a moment between two steps. Only if there’s one step, nobody fits in between.'),
    ask('All your tests pass, but once a week, a seat is sold twice. Why did no test notice?',
      ['In the tests, nobody comes at the same moment', 'The tests use other seats', 'A test can’t check for an error', 'It’s a fault of the database'],
      'Tests usually do one thing after the other. You have to let somebody in at the worst moment on purpose, or let many fight over one seat.'),
    ask('What does this count, if two people call it at the same moment and one comes in between?',
      ['1, although two people came', '2, as it was called twice', '3, as it’s read twice', 'Nothing, as it stops with an error'],
      'Both read 0, and both write 1. One of them got lost. «Even `visitors++` does that in Java, as it’s three steps: read, add, write¦It’s the `await` in between that lets the other one in».',
      code(`
void enter() {
  int before = visitors;
  visitors = before + 1;
}
`, `
async enter() {
  const before = await this.#table.read('visitors')
  await this.#table.write('visitors', before + 1)
}
`)),
    ask('«A class has two methods that change the same map. Only one of them is `synchronized`. Is that enough?¦Between which two lines can somebody else come in?»',
      ['«No, as the other one walks right past the lock¦Only where there’s an `await`»', '«Yes, one lock is enough for both¦Between any two lines»', '«Yes, as long as the map is `final`¦Nowhere, as JavaScript does one thing at a time»', '«No, as a map can’t be used with locks¦Only between two functions»'],
      '«A lock only stops those who ask for it. Everything that uses the map has to take the same one, also what only reads¦Everything up to the next `await` runs in one go. That’s a promise you can build on».'),
    ask('Ann’s transfer locks account 1 and then 2. Ben’s locks 2 and then 1. What can happen?',
      ['Each waits for the other one, for ever', 'The money is sent twice', 'The one who came last is refused', 'Nothing, as they use different locks'],
      'Each has one and needs the other. If both take the lower number first, one of them simply comes second.'),
    ask('You have to change three accounts at once. In which order do you take the locks?',
      ['By number, for everybody the same', 'First the one with the most money', 'In the order of the names on the form', 'It makes no difference with three'],
      'Which order it is doesn’t matter. It only has to be the same for everybody, and that’s easy with something that never changes, such as the number.'),
    ask('You hold a lock, and now you have to ask a bank that takes two seconds. What do you do?',
      ['Note that it’s being paid, let go, ask, and lock again', 'Keep the lock, so that nothing can go wrong', 'Ask the bank in smaller steps', 'Take a second lock for the bank'],
      'If you keep it, everybody waits two seconds for a stranger’s bank. The note protects the seat just as well.'),
    ask('A hold runs for ten minutes. What’s the easiest way to end it?',
      ['Write down when it ends, and compare when asked', 'Start a timer for every hold', 'Go through all holds once a second', 'Let the browser say when time is up'],
      'Nothing has to happen at the end. Whoever asks after that finds that it’s over. That also works after a restart.'),
    ask('Why does `Holds` get its clock from outside?',
      ['So that a test can let ten minutes pass at once', 'Because the computer’s clock is too slow', 'So that everybody sees the same time zone', 'Because a class can’t ask for the time itself'],
      'Otherwise a test would have to wait for ten real minutes. What’s hard to test is usually missing something that should be handed in.'),
    ask('A cache has room for three, and the rule is LRU. You read A, B, C, then A again, and then D. Which one goes?',
      ['B', 'A', 'C', 'D'],
      'A was read again, so it’s not the oldest any more. B wasn’t used for the longest time.'),
    ask('Which of these is a bad thing to keep in a cache for an hour?',
      ['How many seats are still free', 'The map of a line', 'The names of the stations', 'The logo of the railway'],
      'It changes all the time, and an old answer does harm. The other three hardly ever change.'),
    ask('A limiter counts the requests of each full minute, and allows 100. How many can get through within two seconds?',
      ['200', '100', '101', '3'],
      'There can be 100 in the last second of one minute, and 100 in the first second of the next. If you look at the last 60 seconds instead, this gap is gone.'),
    ask('Somebody double-clicks on “Pay”. How do you make sure that they pay once?',
      ['The order has a number, and each number is paid once', 'You switch the button off after the first click', 'You wait a second before you charge', 'You pay the second one back at the end of the day'],
      'Switching the button off is nice, but a request can also arrive twice on the way. Only the server can know that it has seen this number before.'),
    ask('Your class is right, with locks and all. Now there are two servers, each with its own copy of it. Can a seat be sold twice?',
      ['Yes, as neither knows about the lock of the other', 'No, as the class is right', 'No, as long as both have the same clock', 'Only if both servers are in the same room'],
      'A lock in memory counts for one program. With two of them, a place that both share has to decide, such as a database that allows each seat once.'),
  ],
  tasks: [
    {
      name: 'Take a number', file: either('NumberMachine.java', 'number-machine.js'),
      task: 'At the counter, everybody takes a number, and then waits for it. Since there are two machines, two people sometimes have the same one. Repair `NumberMachine`. `next()` gives 1, 2, 3 and so on, and never the same number twice. `last()` gives the last one that was taken.',
      starter: code(`
class NumberMachine {
  private int last = 0;

  int next() {
    last = last + 1;
    return last;
  }

  int last() {
    return last;
  }
}
`, `
const moment = () => new Promise(done => { setTimeout(done, 5) })

/** One number in a database. Every answer takes a moment. */
class Counter {
  #value = 0

  async read() {
    await moment()
    return this.#value
  }

  async write(value) {
    await moment()
    this.#value = value
  }

  /** Reads, adds and writes in one step, and gives back the new value. */
  async add(by) {
    await moment()
    return this.#value += by
  }
}

class NumberMachine {
  /** @type {Counter} */
  #counter = new Counter()

  async next() {
    const next = await this.#counter.read() + 1
    await this.#counter.write(next)
    return next
  }

  last() {
    return this.#counter.read()
  }
}

module.exports = { NumberMachine }
`),
      solution: code(`
class NumberMachine {
  private final AtomicInteger last = new AtomicInteger();

  int next() {
    return last.incrementAndGet();
  }

  int last() {
    return last.get();
  }
}
`, `
const moment = () => new Promise(done => { setTimeout(done, 5) })

/** One number in a database. Every answer takes a moment. */
class Counter {
  #value = 0

  async read() {
    await moment()
    return this.#value
  }

  async write(value) {
    await moment()
    this.#value = value
  }

  /** Reads, adds and writes in one step, and gives back the new value. */
  async add(by) {
    await moment()
    return this.#value += by
  }
}

class NumberMachine {
  /** @type {Counter} */
  #counter = new Counter()

  next() {
    return this.#counter.add(1)
  }

  last() {
    return this.#counter.read()
  }
}

module.exports = { NumberMachine }
`),
      tests: [
        check('It counts from 1', async ({ make, assert }) => {
          const machine = await make('NumberMachine')
          assert.equal([await machine.last(), await machine.next(), await machine.next(), await machine.next(), await machine.last()], [0, 1, 2, 3, 3], 'last(), three times next(), and last() again')
        }),
        check('Two people at the same moment get two numbers', t => t.together({
          start: ({ make }) => make('NumberMachine'),
          callers: [['Ann', m => m.next()], ['Ben', m => m.next()]],
          judge: async (results, machine) => {
            const numbers = results.map(r => r.value).sort()
            if (numbers.join() !== '1,2') return `Ann and Ben should get 1 and 2, but got ${numbers.join(' and ')}.`
            if (await machine.last() !== 2) return `The last number should be 2, but it’s ${await machine.last()}.`
          },
        })),
        check('Somebody looks at the last number meanwhile', t => t.together({
          start: ({ make }) => make('NumberMachine'),
          callers: [['Ann', m => m.next()], ['Ben', m => m.last()]],
          judge: results => ([0, 1].includes(results[1].value) ? null : `last() should be 0 or 1, but was ${results[1].value}.`),
        })),
      ],
    },
    {
      name: 'Logins that end', file: either('Logins.java', 'logins.js'),
      task: 'Write `Logins(minutes, clock)`. `open(who)` gives back a key, and every login has a different one. `who(key)` gives back the name. But if nobody has used the key for that many minutes, or if there’s no such key, it’s an error. Each time you ask with a key, the minutes begin again. `close(key)` ends a login at once. `clock.now()` gives the minutes.',
      starter: code(`
interface Clock {
  /** The time in minutes. */
  long now();
}

class Logins {
}
`, `
class Clock {
  /** The time in minutes. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

class Logins {
}

module.exports = { Clock, Logins }
`),
      solution: code(`
interface Clock {
  /** The time in minutes. */
  long now();
}

class Logins {
  private record Login(String who, long until) {}

  private final int minutes;
  private final Clock clock;
  private final Map<String, Login> logins = new HashMap<>();

  Logins(int minutes, Clock clock) {
    this.minutes = minutes;
    this.clock = clock;
  }

  synchronized String open(String who) {
    String key = UUID.randomUUID().toString();
    logins.put(key, new Login(who, clock.now() + minutes));
    return key;
  }

  synchronized String who(String key) {
    Login login = logins.get(key);
    if (login == null || clock.now() >= login.until()) {
      logins.remove(key);
      throw new IllegalStateException("Please log in again");
    }
    logins.put(key, new Login(login.who(), clock.now() + minutes));
    return login.who();
  }

  synchronized void close(String key) {
    logins.remove(key);
  }
}
`, `
const { randomUUID } = require('node:crypto')

class Clock {
  /** The time in minutes. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

class Logins {
  #minutes
  /** @type {Clock} */
  #clock
  #logins = new Map()

  constructor(minutes, clock) {
    this.#minutes = minutes
    this.#clock = clock
  }

  open(who) {
    const key = randomUUID()
    this.#logins.set(key, { who, until: this.#clock.now() + this.#minutes })
    return key
  }

  who(key) {
    const login = this.#logins.get(key)
    if (!login || this.#clock.now() >= login.until) {
      this.#logins.delete(key)
      throw new Error('Please log in again')
    }
    login.until = this.#clock.now() + this.#minutes
    return login.who
  }

  close(key) {
    this.#logins.delete(key)
  }
}

module.exports = { Clock, Logins }
`),
      tests: [
        check('A key belongs to one person', async ({ make, refusal, assert }) => {
          const logins = await make('Logins', 30, await make('TestClock'))
          const [ann, ben, annAgain] = [await logins.open('Ann'), await logins.open('Ben'), await logins.open('Ann')]
          assert.equal(new Set([ann, ben, annAgain]).size, 3, 'how many different keys there are, after three logins,')
          assert.equal([await logins.who(ann), await logins.who(ben), await logins.who(annAgain)], ['Ann', 'Ben', 'Ann'], 'the names for the three keys')
          await logins.close(ann)
          await refusal(() => logins.who(ann), 'A key that was closed')
          assert.equal(await logins.who(annAgain), 'Ann', 'the name for her other key')
        }, { with: [CLOCK] }),
        check('It ends if nobody uses it', async ({ make, refusal, assert }) => {
          const clock = await make('TestClock')
          const logins = await make('Logins', 30, clock)
          const [ann, ben] = [await logins.open('Ann'), await logins.open('Ben')]
          await clock.forward(29)
          assert.equal(await logins.who(ann), 'Ann', 'the name after 29 minutes')
          await clock.forward(1)
          await refusal(() => logins.who(ben), 'A key that nobody used for 30 minutes')
          await clock.forward(28)
          assert.equal(await logins.who(ann), 'Ann', 'the name 29 minutes after the key was used')
          await clock.forward(30)
          await refusal(() => logins.who(ann), 'A key that nobody used for 30 minutes')
          await refusal(() => logins.who(ann), 'The same key a second time')
        }, { with: [CLOCK] }),
        check('Two log in at the same moment', t => t.together({
          start: async ({ make }) => make('Logins', 30, await make('TestClock')),
          callers: [['Ann', l => l.open('Ann')], ['Ben', l => l.open('Ben')]],
          judge: async ([ann, ben], logins) => {
            if (ann.error || ben.error || ann.value === ben.value) return 'Ann and Ben don’t have a key each.'
            const names = [await logins.who(ann.value), await logins.who(ben.value)].join(' and ')
            if (names !== 'Ann and Ben') return `The keys of Ann and Ben belong to ${names}.`
          },
        }), { with: [CLOCK] }),
      ],
    },
    {
      name: 'The second click', file: either('OrderDesk.java', 'order-desk.js'),
      task: 'The network is bad, so the page sometimes sends an order twice. Write `OrderDesk(kitchen)`. `order(id, dish)` lets the kitchen `cook` it and gives back what comes out. If the same `id` comes again, it gives back the same plate, and nothing is cooked. That also has to work if both arrive at the same moment. If the kitchen fails, the error goes on to the caller, and the order can be sent again.',
      starter: code(`
interface Kitchen {
  String cook(String dish);
}

class OrderDesk {
}
`, `
class Kitchen {
  async cook(dish) {
    throw new Error('Every kitchen needs a cook of its own')
  }
}

class OrderDesk {
}

module.exports = { Kitchen, OrderDesk }
`),
      solution: code(`
interface Kitchen {
  String cook(String dish);
}

class OrderDesk {
  private final Kitchen kitchen;
  private final Map<String, String> plates = new ConcurrentHashMap<>();

  OrderDesk(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  String order(String id, String dish) {
    return plates.computeIfAbsent(id, i -> kitchen.cook(dish));
  }
}
`, `
class Kitchen {
  async cook(dish) {
    throw new Error('Every kitchen needs a cook of its own')
  }
}

class OrderDesk {
  /** @type {Kitchen} */
  #kitchen
  /** The promises, not the plates. So the second order can wait for the same one. */
  #plates = new Map()

  constructor(kitchen) {
    this.#kitchen = kitchen
  }

  async order(id, dish) {
    if (!this.#plates.has(id)) this.#plates.set(id, this.#kitchen.cook(dish))
    try {
      return await this.#plates.get(id)
    } catch (error) {
      this.#plates.delete(id)
      throw error
    }
  }
}

module.exports = { Kitchen, OrderDesk }
`),
      tests: [
        check('The same order is cooked once', async ({ make, assert }) => {
          const kitchen = await make('TestKitchen', 0)
          const desk = await make('OrderDesk', kitchen)
          assert.equal([await desk.order('a1', 'Soup'), await desk.order('a1', 'Soup'), await desk.order('b2', 'Soup'), await desk.order('a1', 'Soup')], ['Soup on plate 1', 'Soup on plate 1', 'Soup on plate 2', 'Soup on plate 1'], 'the plates for the orders a1, a1, b2 and a1')
          assert.equal(await kitchen.cooked(), 2, 'how often the kitchen cooked')
        }, { with: [KITCHEN] }),
        check('A plate that fell down can be ordered again', async ({ make, refusal, assert }) => {
          const kitchen = await make('TestKitchen', 1)
          const desk = await make('OrderDesk', kitchen)
          const { message } = await refusal(() => desk.order('a1', 'Soup'), 'An order that the kitchen dropped')
          assert.equal(message, 'Plate 1 fell down', 'the message of the error')
          assert.equal([await desk.order('a1', 'Soup'), await desk.order('a1', 'Soup')], ['Soup on plate 2', 'Soup on plate 2'], 'the plates for the same order after that')
        }, { with: [KITCHEN] }),
        check('Both clicks arrive at the same moment', t => t.together({
          start: async ({ make }) => { const kitchen = await make('TestKitchen', 0); return { kitchen, desk: await make('OrderDesk', kitchen) } },
          callers: [['The first click', s => s.desk.order('a1', 'Soup')], ['The second click', s => s.desk.order('a1', 'Soup')]],
          judge: async (results, { kitchen }) => {
            const cooked = await kitchen.cooked()
            if (cooked !== 1) return `One soup was ordered, but ${cooked} were cooked.`
            if (results.some(r => r.value !== 'Soup on plate 1')) return 'Both clicks should get plate 1, but they didn’t.'
          },
        }), { with: [KITCHEN] }),
      ],
    },
    {
      name: 'The waiting list', file: either('Course.java', 'course.js'),
      task: 'A cooking course has a few places, and many who want one. Write `Course(places)`. `join(who)` gives back `true` if there’s a place, and `false` if they have to wait. Joining twice is refused. `leave(who)` takes somebody out, no matter if they had a place or were waiting, and the first in the waiting list moves up. `members()` and `waiting()` give lists of names, in the order they came in.',
      starter: code(`
class Course {
}
`, `
class Course {
}

module.exports = { Course }
`),
      solution: code(`
class Course {
  private final int places;
  /** Everybody who joined, in order. The first ones have a place, and the others wait. */
  private final List<String> people = new ArrayList<>();

  Course(int places) {
    this.places = places;
  }

  synchronized boolean join(String who) {
    if (people.contains(who)) {
      throw new IllegalStateException(who + " is on the list already");
    }
    people.add(who);
    return people.size() <= places;
  }

  synchronized void leave(String who) {
    people.remove(who);
  }

  synchronized List<String> members() {
    return List.copyOf(people.subList(0, Math.min(places, people.size())));
  }

  synchronized List<String> waiting() {
    return List.copyOf(people.subList(Math.min(places, people.size()), people.size()));
  }
}
`, `
class Course {
  #places
  /** Everybody who joined, in order. The first ones have a place, and the others wait. */
  #people = []

  constructor(places) {
    this.#places = places
  }

  join(who) {
    if (this.#people.includes(who)) throw new Error(\`\${who} is on the list already\`)
    this.#people.push(who)
    return this.#people.length <= this.#places
  }

  leave(who) {
    this.#people = this.#people.filter(person => person !== who)
  }

  members() {
    return this.#people.slice(0, this.#places)
  }

  waiting() {
    return this.#people.slice(this.#places)
  }
}

module.exports = { Course }
`),
      tests: [
        check('Whoever comes too late waits', async ({ make, refusal, assert }) => {
          const course = await make('Course', 2)
          const seen = []
          for (const who of ['Ann', 'Ben', 'Cleo', 'Dirk']) seen.push(await course.join(who))
          assert.equal(seen, [true, true, false, false], 'the answers to Ann, Ben, Cleo and Dirk, with two places,')
          assert.equal([await course.members(), await course.waiting()], [['Ann', 'Ben'], ['Cleo', 'Dirk']], 'the members, and who’s waiting,')
          await refusal(() => course.join('Ann'), 'Ann, who has a place and joins again,')
          await refusal(() => course.join('Dirk'), 'Dirk, who’s waiting and joins again,')
        }),
        check('If somebody leaves, the first in line moves up', async ({ make, assert }) => {
          const course = await make('Course', 2)
          for (const who of ['Ann', 'Ben', 'Cleo', 'Dirk', 'Emma']) await course.join(who)
          await course.leave('Dirk')
          assert.equal([await course.members(), await course.waiting()], [['Ann', 'Ben'], ['Cleo', 'Emma']], 'the members and the waiting list, after Dirk left the line,')
          await course.leave('Ann')
          await course.leave('Nobody')
          assert.equal([await course.members(), await course.waiting()], [['Ben', 'Cleo'], ['Emma']], 'both lists, after Ann gave up her place,')
          await course.leave('Emma')
          await course.leave('Ben')
          assert.equal([await course.members(), await course.waiting(), await course.join('Ann')], [['Cleo'], [], true], 'both lists after Emma and Ben left, and the answer to Ann, who’s back,')
        }),
        check('Nobody can change the lists from outside', async ({ make, meddle }) => {
          const course = await make('Course', 2)
          await course.join('Ann')
          await meddle(course, 'members')
          for (const who of ['Ben', 'Cleo']) await course.join(who)
          await meddle(course, 'members')
          await meddle(course, 'waiting')
        }),
        check('Two want the last place at the same moment', t => t.together({
          start: async ({ make }) => { const course = await make('Course', 2); await course.join('Ann'); return course },
          callers: [['Ben', c => c.join('Ben')], ['Cleo', c => c.join('Cleo')]],
          judge: async (results, course) => {
            const inside = results.filter(r => r.value === true).length
            if (inside !== 1) return `There was one place left, and ${inside ? 'both' : 'neither'} got it.`
            const lists = [await course.members(), await course.waiting()]
            const [first, second] = results[0].value ? ['Ben', 'Cleo'] : ['Cleo', 'Ben']
            if (lists[0].join() !== `Ann,${first}` || lists[1].join() !== second) return `${first} was told to have the place, but the members are ${lists[0].join(', ')}, and ${lists[1].join(', ') || 'nobody'} is waiting.`
          },
        })),
      ],
    },
  ],
}
