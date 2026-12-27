// Module 4: many people at once. What goes right in every test, and wrong on the first busy evening.
import { watch } from '../../../film.js'
import { either } from '../../../language.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

// ---- Our own classes, for the checks ----
const CLOCK = file('TestClock.java test-clock.js', `
/** Only moves on when we say so. */
class TestClock implements Clock {
  private long now = 0;

  @Override
  public long now() {
    return now;
  }

  void forward(long seconds) {
    now += seconds;
  }
}
`, `
/** Only moves on when we say so. */
class TestClock {
  #now = 0

  now() {
    return this.#now
  }

  forward(seconds) {
    this.#now += seconds
  }
}

module.exports = { TestClock }
`)

/** How many of them got through. */
const fine = results => results.filter(r => !r.error).length
const only = (results, what) => (fine(results) === 1 ? null : fine(results) ? `Both of them ${what}.` : `Neither of them ${what}.`)

const lessons = {
  'design-race': {
    mode: 'write', file: either('Seats.java', 'seats.js'),
    story: 'One seat is left, and two people press “Buy” at the same moment. Both get a ticket for A1. One of them is going to have a bad evening.',
    learn: [
      'Selling a seat takes two steps: look whether it’s free, then write the name down. If somebody else comes in between, both see a free seat.',
      'That’s called a race. It hides well, because nobody ever comes in between while you try things out alone. It shows on the first busy evening.',
      '«In Java, many requests run at the same time, so somebody can come in between any two lines. `synchronized` lets only one at a time into the methods of an object¦In JavaScript, only one piece of code runs at a time. But at every `await`, the others get their turn. So there must be no `await` between looking and writing».',
      '«Some classes do both in one step. `putIfAbsent` of a `ConcurrentHashMap` only writes if nothing is there yet, and tells you what it found¦Or somebody else does both in one step. A database can refuse a second row for the same seat all by itself».',
    ],
    ...lit(`
class CookieJar {
  private int cookies = 1;

  boolean hasOne() { ‹1›
    return cookies > 0; ‹1›
  }

  void take() { ‹1›
    cookies--; ‹1›
  }

  synchronized boolean tryToTake() { ‹4›
    if (cookies == 0) { ‹4›
      return false; ‹4›
    }
    cookies--; ‹4›
    return true; ‹4›
  }

  int left() {
    return cookies;
  }
}

class Main {
  public static void main(String[] args) {
    CookieJar jar = new CookieJar();
    boolean annSeesOne = jar.hasOne(); ‹2›
    boolean benSeesOne = jar.hasOne(); ‹2›
    if (annSeesOne) jar.take(); ‹3›
    if (benSeesOne) jar.take(); ‹3›
    System.out.println("Cookies left: " + jar.left()); ‹3›

    CookieJar better = new CookieJar();
    System.out.println("Ann got one: " + better.tryToTake()); ‹5›
    System.out.println("Ben got one: " + better.tryToTake()); ‹5›
  }
}
`, `
class CookieJar {
  #cookies = 1

  hasOne() { ‹1›
    return this.#cookies > 0 ‹1›
  }

  take() { ‹1›
    this.#cookies-- ‹1›
  }

  tryToTake() { ‹4›
    if (this.#cookies === 0) return false ‹4›
    this.#cookies-- ‹4›
    return true ‹4›
  }

  left() {
    return this.#cookies
  }
}

const jar = new CookieJar()
const annSeesOne = jar.hasOne() ‹2›
const benSeesOne = jar.hasOne() ‹2›
if (annSeesOne) jar.take() ‹3›
if (benSeesOne) jar.take() ‹3›
console.log(\`Cookies left: \${jar.left()}\`) ‹3›

const better = new CookieJar()
console.log(\`Ann got one: \${better.tryToTake()}\`) ‹5›
console.log(\`Ben got one: \${better.tryToTake()}\`) ‹5›
`, on => watch(
      [on(1), 'Looking is one step, and taking is another.', { 'In the jar': 1 }],
      [on(2), 'Ann looks. Before she takes it, Ben looks as well. Both see a cookie.', { 'Ann sees': 1, 'Ben sees': 1 }],
      [on(3), 'Now both of them take it. That’s one more than there was.', { 'In the jar': -1 }],
      [on(4), 'Here, looking and taking are one step. «`synchronized` keeps the others out until it’s done¦There’s no `await` in it, so nobody can come in between».', { 'In the jar': 1, 'Ann sees': undefined, 'Ben sees': undefined }],
      [on(5), 'Ann gets the cookie. Ben hears at once that there’s none left.', { 'In the jar': 0, answer: 'Ann: true, Ben: false' }],
    )),
    task: 'Repair `Seats`, so that `book(seat, name)` sells each seat only once, even if two people press the button at the same moment. Whoever comes too late gets an error. `sold()` says how many seats are sold, and has to be right as well.',
    starter: code(`
class Seats {
  private final Map<String, String> names = new HashMap<>();
  private int sold = 0;

  void book(String seat, String name) {
    if (names.containsKey(seat)) {
      throw new IllegalStateException("Seat " + seat + " is taken");
    }
    names.put(seat, name);
    sold++;
  }

  String who(String seat) {
    return names.get(seat);
  }

  int sold() {
    return sold;
  }
}
`, `
const moment = () => new Promise(done => { setTimeout(done, 5) })

/** Stands for a table in a database. Every answer takes a moment. */
class SeatTable {
  #rows = new Map()

  async get(seat) {
    await moment()
    return this.#rows.get(seat)
  }

  async put(seat, name) {
    await moment()
    this.#rows.set(seat, name)
  }

  /** Only writes if nobody has the seat yet. Says whether it did. */
  async add(seat, name) {
    await moment()
    if (this.#rows.has(seat)) return false
    this.#rows.set(seat, name)
    return true
  }

  async count() {
    await moment()
    return this.#rows.size
  }
}

class Seats {
  /** @type {SeatTable} */
  #table = new SeatTable()

  async book(seat, name) {
    if (await this.#table.get(seat)) throw new Error(\`Seat \${seat} is taken\`)
    await this.#table.put(seat, name)
  }

  who(seat) {
    return this.#table.get(seat)
  }

  sold() {
    return this.#table.count()
  }
}

module.exports = { Seats }
`),
    solution: code(`
class Seats {
  private final Map<String, String> names = new HashMap<>();

  synchronized void book(String seat, String name) {
    if (names.containsKey(seat)) {
      throw new IllegalStateException("Seat " + seat + " is taken");
    }
    names.put(seat, name);
  }

  synchronized String who(String seat) {
    return names.get(seat);
  }

  synchronized int sold() {
    return names.size();
  }
}
`, `
const moment = () => new Promise(done => { setTimeout(done, 5) })

/** Stands for a table in a database. Every answer takes a moment. */
class SeatTable {
  #rows = new Map()

  async get(seat) {
    await moment()
    return this.#rows.get(seat)
  }

  async put(seat, name) {
    await moment()
    this.#rows.set(seat, name)
  }

  /** Only writes if nobody has the seat yet. Says whether it did. */
  async add(seat, name) {
    await moment()
    if (this.#rows.has(seat)) return false
    this.#rows.set(seat, name)
    return true
  }

  async count() {
    await moment()
    return this.#rows.size
  }
}

class Seats {
  /** @type {SeatTable} */
  #table = new SeatTable()

  async book(seat, name) {
    if (!await this.#table.add(seat, name)) throw new Error(\`Seat \${seat} is taken\`)
  }

  who(seat) {
    return this.#table.get(seat)
  }

  sold() {
    return this.#table.count()
  }
}

module.exports = { Seats }
`),
    hints: [
      'Find the moment in between. It’s after `«containsKey¦get»` and before `put`. Whoever comes in there sees a free seat, although it’s as good as sold.',
      '«Put `synchronized` in front of all three methods. Then only one at a time can be in any of them. `who` and `sold` need it as well, since they read what `book` changes¦The table can do both steps at once. `add` only writes if the seat is free, and tells you whether it did».',
      '«`synchronized void book(String seat, String name)`. You also don’t need to count: `names.size()` knows how many are sold¦`if (!await this.#table.add(seat, name)) throw new Error(…)`. That’s the whole method».',
    ],
    tests: [
      check('Each seat is sold once', async ({ make, refusal, assert }) => {
        const seats = await make('Seats')
        await seats.book('A1', 'Ann')
        await seats.book('A2', 'Ben')
        await refusal(() => seats.book('A1', 'Ben'), 'A second ticket for A1')
        assert.equal([await seats.who('A1'), await seats.who('A2'), await seats.sold()], ['Ann', 'Ben', 2], 'the owners of A1 and A2, and how many are sold,')
      }),
      check('Two want A1 at the same moment', t => t.together({
        start: ({ make }) => make('Seats'),
        callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A1', 'Ben')]],
        judge: async (results, seats) => {
          const complaint = only(results, 'got seat A1')
          if (complaint) return complaint
          const winner = results[0].error ? 'Ben' : 'Ann'
          if (await seats.who('A1') !== winner) return `${winner} was told that the seat is theirs, but it belongs to ${await seats.who('A1')}.`
          if (await seats.sold() !== 1) return `One seat is sold, but sold() says ${await seats.sold()}.`
        },
      })),
      check('Two different seats are no problem', t => t.together({
        start: ({ make }) => make('Seats'),
        callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A2', 'Ben')]],
        judge: async (results, seats) => {
          if (fine(results) !== 2) return 'Both wanted a seat of their own, but somebody was refused.'
          if (await seats.sold() !== 2) return `Two seats are sold, but sold() says ${await seats.sold()}.`
        },
      })),
    ],
    takeaway: 'Look first, then write: that’s two steps, and somebody fits in between. Make it one.',
  },

  'design-locks': {
    mode: 'write', file: either('Bank.java', 'bank.js'),
    story: 'Ann sends Ben ten dollars. In the same second, Ben sends Ann thirty. Since then, the bank’s computer does nothing at all. It isn’t broken. It’s waiting.',
    learn: [
      'To move money, you need both accounts for yourself. So you take two locks, one after the other.',
      'Ann’s transfer has the lock of her account, and waits for Ben’s. Ben’s transfer has his, and waits for hers. Neither gives way, so both wait for ever. That’s a deadlock.',
      'The way out is a rule: everybody takes the locks in the same order, such as the lower account number first. Then the second one waits right at the start, with empty hands.',
      'If one lock for everything is fast enough, take that. It can’t end like this. And never do anything slow while you hold a lock.',
    ],
    ...lit(`
class Tool {
  private final String name;
  private String heldBy = null;

  Tool(String name) {
    this.name = name;
  }

  void take(String who) { ‹1›
    if (heldBy == null) { ‹1›
      heldBy = who; ‹1›
      System.out.println(who + " takes the " + name); ‹1›
    } else {
      System.out.println(who + " waits for the " + name); ‹1›
    }
  }

  void putBack() {
    heldBy = null;
  }
}

class Main {
  public static void main(String[] args) {
    Tool pan = new Tool("pan");
    Tool lid = new Tool("lid");
    pan.take("Ann"); ‹2›
    lid.take("Ben"); ‹2›
    lid.take("Ann"); ‹3›
    pan.take("Ben"); ‹3›

    pan.putBack();
    lid.putBack();
    System.out.println("From now on: always the pan first");
    pan.take("Ann"); ‹4›
    pan.take("Ben"); ‹4›
    lid.take("Ann"); ‹5›
  }
}
`, `
class Tool {
  #name
  #heldBy = null

  constructor(name) {
    this.#name = name
  }

  take(who) { ‹1›
    if (this.#heldBy === null) { ‹1›
      this.#heldBy = who ‹1›
      console.log(\`\${who} takes the \${this.#name}\`) ‹1›
    } else {
      console.log(\`\${who} waits for the \${this.#name}\`) ‹1›
    }
  }

  putBack() {
    this.#heldBy = null
  }
}

const pan = new Tool('pan')
const lid = new Tool('lid')
pan.take('Ann') ‹2›
lid.take('Ben') ‹2›
lid.take('Ann') ‹3›
pan.take('Ben') ‹3›

pan.putBack()
lid.putBack()
console.log('From now on: always the pan first')
pan.take('Ann') ‹4›
pan.take('Ben') ‹4›
lid.take('Ann') ‹5›
`, on => watch(
      [on(1), 'A pan and a lid. Whoever finds them gone has to wait.', {}],
      [on(2), 'Two cooks, and each takes what’s nearest.', { 'Ann has': 'pan', 'Ben has': 'lid' }],
      [on(3), 'Ann needs the lid, and Ben needs the pan. Nobody lets go, so there’s no dinner tonight.', { 'Ann waits for': 'lid', 'Ben waits for': 'pan' }],
      [on(4), 'With a rule, both reach for the pan first. Ben is too late, and waits with empty hands.', { 'Ann waits for': undefined, 'Ben has': undefined }],
      [on(5), 'So the lid is still there for Ann. She cooks, and then it’s Ben’s turn.', { 'Ann has': 'pan and lid' }],
    )),
    task: 'Repair `Bank`. `transfer(from, to, cents)` must never get stuck, no matter who sends what to whom. No money gets lost, and nobody can spend it twice. An amount below 1 cent is refused, and so is a transfer from an account to itself.',
    starter: code(`
class Account {
  private final int number;
  private int cents;

  Account(int number, int cents) {
    this.number = number;
    this.cents = cents;
  }

  int number() {
    return number;
  }

  synchronized int cents() {
    return cents;
  }

  synchronized void change(int by) {
    cents += by;
  }
}

class Bank {
  void transfer(Account from, Account to, int cents) {
    synchronized (from) {
      synchronized (to) {
        if (from.cents() < cents) {
          throw new IllegalStateException("There isn't enough money");
        }
        from.change(-cents);
        to.change(cents);
      }
    }
  }
}
`, `
const moment = () => new Promise(done => { setTimeout(done, 5) })

/** A lock in the database, because more than one server needs it. Asking for it takes a moment. */
class Lock {
  #last = Promise.resolve()

  /** Waits until it’s free, does the work, and gives it back, even after an error. */
  async run(work) {
    await moment()
    const before = this.#last
    let done
    this.#last = new Promise(resolve => { done = resolve })
    await before
    try { return await work() } finally { done() }
  }
}

class Account {
  #cents
  lock = new Lock()

  constructor(number, cents) {
    this.number = number
    this.#cents = cents
  }

  async cents() {
    await moment()
    return this.#cents
  }

  async write(cents) {
    await moment()
    this.#cents = cents
  }
}

class Bank {
  async transfer(from, to, cents) {
    await from.lock.run(() => to.lock.run(async () => {
      const [mine, theirs] = [await from.cents(), await to.cents()]
      if (mine < cents) throw new Error('There isn’t enough money')
      await from.write(mine - cents)
      await to.write(theirs + cents)
    }))
  }
}

module.exports = { Account, Bank }
`),
    solution: code(`
class Account {
  private final int number;
  private int cents;

  Account(int number, int cents) {
    this.number = number;
    this.cents = cents;
  }

  int number() {
    return number;
  }

  synchronized int cents() {
    return cents;
  }

  synchronized void change(int by) {
    cents += by;
  }
}

class Bank {
  void transfer(Account from, Account to, int cents) {
    if (cents < 1 || from.number() == to.number()) {
      throw new IllegalArgumentException("Send at least 1 cent, and to somebody else");
    }
    Account first = from.number() < to.number() ? from : to;
    Account second = first == from ? to : from;
    synchronized (first) {
      synchronized (second) {
        if (from.cents() < cents) {
          throw new IllegalStateException("There isn't enough money");
        }
        from.change(-cents);
        to.change(cents);
      }
    }
  }
}
`, `
const moment = () => new Promise(done => { setTimeout(done, 5) })

/** A lock in the database, because more than one server needs it. Asking for it takes a moment. */
class Lock {
  #last = Promise.resolve()

  /** Waits until it’s free, does the work, and gives it back, even after an error. */
  async run(work) {
    await moment()
    const before = this.#last
    let done
    this.#last = new Promise(resolve => { done = resolve })
    await before
    try { return await work() } finally { done() }
  }
}

class Account {
  #cents
  lock = new Lock()

  constructor(number, cents) {
    this.number = number
    this.#cents = cents
  }

  async cents() {
    await moment()
    return this.#cents
  }

  async write(cents) {
    await moment()
    this.#cents = cents
  }
}

class Bank {
  async transfer(from, to, cents) {
    if (!(cents >= 1) || from.number === to.number) throw new Error('Send at least 1 cent, and to somebody else')
    const [first, second] = from.number < to.number ? [from, to] : [to, from]
    await first.lock.run(() => second.lock.run(async () => {
      const [mine, theirs] = [await from.cents(), await to.cents()]
      if (mine < cents) throw new Error('There isn’t enough money')
      await from.write(mine - cents)
      await to.write(theirs + cents)
    }))
  }
}

module.exports = { Account, Bank }
`),
    hints: [
      'What’s inside both locks is right already. Only the order in which you take them has to change.',
      'Before you take a lock, find out which account has the lower «`number()`¦`number`». Take that one’s lock first, whether it sends or gets the money.',
      '«`Account first = from.number() < to.number() ? from : to;` and `second` is the other one. Then `synchronized (first) { synchronized (second) { … } }`¦`const [first, second] = from.number < to.number ? [from, to] : [to, from]`. Then `first.lock.run(() => second.lock.run(…))`».',
    ],
    tests: [
      check('Money moves, but only what’s there', async ({ make, refusal, assert }) => {
        const [bank, ann, ben] = [await make('Bank'), await make('Account', 1, 5000), await make('Account', 2, 100)]
        await bank.transfer(ann, ben, 2000)
        await refusal(() => bank.transfer(ann, ben, 3001), 'A transfer of 3001 cents from an account with 3000')
        assert.equal([await ann.cents(), await ben.cents()], [3000, 2100], 'the cents of both')
        await bank.transfer(ann, ben, 3000)
        assert.equal([await ann.cents(), await ben.cents()], [0, 5100], 'the cents after Ann sent all she had left')
      }),
      check('Zero and less are refused', async ({ make, refusal, assert }) => {
        const [bank, ann, ben] = [await make('Bank'), await make('Account', 1, 5000), await make('Account', 2, 100)]
        await refusal(() => bank.transfer(ann, ben, 0), 'A transfer of 0 cents')
        await refusal(() => bank.transfer(ann, ben, -50), 'A transfer of -50 cents, which would take money from Ben,')
        assert.equal([await ann.cents(), await ben.cents()], [5000, 100], 'the cents of both, after that')
      }),
      check('Nobody can send money to themselves', async ({ make, refusal, assert }) => {
        const [bank, ann] = [await make('Bank'), await make('Account', 1, 5000)]
        await refusal(() => bank.transfer(ann, ann, 50), 'A transfer from an account to itself')
        assert.equal(await ann.cents(), 5000, 'the cents after that')
      }),
      check('Both send money at the same moment', t => t.together({
        start: async ({ make }) => ({ bank: await make('Bank'), ann: await make('Account', 1, 5000), ben: await make('Account', 2, 5000) }),
        callers: [['Ann', s => s.bank.transfer(s.ann, s.ben, 1000)], ['Ben', s => s.bank.transfer(s.ben, s.ann, 3000)]],
        judge: async (results, { ann, ben }) => {
          const now = [await ann.cents(), await ben.cents()]
          if (now.join() !== '7000,3000') return `Ann should have 7000 cents and Ben 3000, but they have ${now.join(' and ')}.`
        },
      })),
      check('Nobody can spend the same money twice', t => t.together({
        start: async ({ make }) => ({ bank: await make('Bank'), ann: await make('Account', 2, 1000), ben: await make('Account', 1, 0), cleo: await make('Account', 3, 0) }),
        callers: [['Ann’s phone', s => s.bank.transfer(s.ann, s.ben, 800)], ['Ann’s computer', s => s.bank.transfer(s.ann, s.cleo, 800)]],
        judge: async (results, { ann, ben, cleo }) => {
          const now = [await ann.cents(), await ben.cents(), await cleo.cents()]
          if (fine(results) !== 1) return `Ann has 1000 cents, and ${fine(results) ? 'both transfers of 800 went through' : 'neither transfer of 800 went through'}.`
          if (now[0] !== 200 || now[1] + now[2] !== 800) return `There were 1000 cents, and one transfer of 800. Now Ann has ${now[0]}, Ben ${now[1]} and Cleo ${now[2]}.`
        },
      })),
      check('Money that passes through isn’t lost', t => t.together({
        start: async ({ make }) => ({ bank: await make('Bank'), ann: await make('Account', 3, 1000), ben: await make('Account', 2, 1000), cleo: await make('Account', 1, 0) }),
        callers: [['Ann', s => s.bank.transfer(s.ann, s.ben, 300)], ['Ben', s => s.bank.transfer(s.ben, s.cleo, 500)]],
        judge: async (results, { ann, ben, cleo }) => {
          const now = [await ann.cents(), await ben.cents(), await cleo.cents()]
          if (now.join() !== '700,800,500') return `Ann should have 700 cents, Ben 800 and Cleo 500, but they have ${now.join(', ')}.`
        },
      })),
    ],
    takeaway: 'Two locks need one order that everybody keeps to. Then somebody may have to wait, but never for ever.',
  },

  'design-hold': {
    mode: 'write', file: either('Holds.java', 'holds.js'),
    story: 'You’ve picked two good seats, and now you’re looking for your credit card. Nobody else should get them in the meantime. But if you fall asleep over it, somebody should.',
    learn: [
      'Whoever picks a seat gets it for ten minutes. After that, anybody can have it again.',
      'You don’t need an alarm clock for each seat. Write down until when it’s held. Whoever asks later compares that with the clock.',
      'That also survives a restart, as a time can be kept in a table. A timer can’t.',
      'And don’t ask the computer for the time yourself. Let somebody hand you a `Clock`. In a check, ten minutes then pass at once.',
    ],
    ...lit(`
interface Days { ‹1›
  int today(); ‹1›
}

class WallCalendar implements Days {
  private int day = 1;

  @Override
  public int today() {
    return day;
  }

  void turn(int days) {
    day += days;
  }
}

class Fridge {
  private static final int KEEPS = 5;
  private final Days days; ‹1›
  private final Map<String, Integer> goodUntil = new HashMap<>(); ‹2›

  Fridge(Days days) { ‹1›
    this.days = days; ‹1›
  }

  void put(String food) {
    goodUntil.put(food, days.today() + KEEPS); ‹2›
  }

  boolean isGood(String food) {
    Integer until = goodUntil.get(food); ‹3,4›
    return until != null && days.today() < until; ‹3,4›
  }
}

class Main {
  public static void main(String[] args) {
    WallCalendar calendar = new WallCalendar();
    Fridge fridge = new Fridge(calendar);
    fridge.put("milk"); ‹2›
    calendar.turn(4); ‹3›
    System.out.println("Is the milk good? " + fridge.isGood("milk")); ‹3›
    calendar.turn(1); ‹4›
    System.out.println("And the day after? " + fridge.isGood("milk")); ‹4›
  }
}
`, `
class WallCalendar { ‹1›
  #day = 1

  today() { ‹1›
    return this.#day ‹1›
  }

  turn(days) {
    this.#day += days
  }
}

const KEEPS = 5

class Fridge {
  #days ‹1›
  #goodUntil = new Map() ‹2›

  constructor(days) { ‹1›
    this.#days = days ‹1›
  }

  put(food) {
    this.#goodUntil.set(food, this.#days.today() + KEEPS) ‹2›
  }

  isGood(food) {
    const until = this.#goodUntil.get(food) ‹3,4›
    return until !== undefined && this.#days.today() < until ‹3,4›
  }
}

const calendar = new WallCalendar()
const fridge = new Fridge(calendar)
fridge.put('milk') ‹2›
calendar.turn(4) ‹3›
console.log(\`Is the milk good? \${fridge.isGood('milk')}\`) ‹3›
calendar.turn(1) ‹4›
console.log(\`And the day after? \${fridge.isGood('milk')}\`) ‹4›
`, on => watch(
      [on(1), 'The fridge doesn’t know the date. It’s handed something that does.', { Today: 1 }],
      [on(2), 'Milk goes in on day 1, and keeps for 5 days. So we write down: until 6.', { 'Milk until': 6 }],
      [on(3), 'Four days later, somebody asks. 5 is less than 6, so it’s still good.', { Today: 5, answer: true }],
      [on(4), 'On day 6 it’s over. Nobody had to come by and throw it out.', { Today: 6, answer: false }],
    )),
    task: 'Write `Holds(clock)`. `hold(seat, who)` keeps a seat for ten minutes, and gives an error if somebody else has it. If it’s theirs already, the ten minutes begin again. `isFree(seat)` says whether anybody can have it. `release(seat, who)` gives it back early. If it isn’t theirs any more, nothing happens. `clock.now()` tells you the seconds, and after 600 of them the seat is free.',
    starter: code(`
interface Clock {
  /** The time in seconds. */
  long now();
}

class Holds {
  Holds(Clock clock) {
    // What does it have to remember?
  }

  void hold(String seat, String who) {
  }

  boolean isFree(String seat) {
    return true;
  }

  void release(String seat, String who) {
  }
}
`, `
class Clock {
  /** The time in seconds. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

class Holds {
  constructor(clock) {
    // What does it have to remember?
  }

  hold(seat, who) {
  }

  isFree(seat) {
    return true
  }

  release(seat, who) {
  }
}

module.exports = { Clock, Holds }
`),
    solution: code(`
interface Clock {
  /** The time in seconds. */
  long now();
}

class Holds {
  private static final int TEN_MINUTES = 600;

  private record Hold(String who, long until) {}

  private final Clock clock;
  private final Map<String, Hold> holds = new HashMap<>();

  Holds(Clock clock) {
    this.clock = clock;
  }

  synchronized void hold(String seat, String who) {
    if (!isFree(seat) && !holds.get(seat).who().equals(who)) {
      throw new IllegalStateException("Somebody else is thinking about seat " + seat);
    }
    holds.put(seat, new Hold(who, clock.now() + TEN_MINUTES));
  }

  synchronized boolean isFree(String seat) {
    Hold hold = holds.get(seat);
    return hold == null || clock.now() >= hold.until();
  }

  synchronized void release(String seat, String who) {
    Hold hold = holds.get(seat);
    if (hold != null && hold.who().equals(who)) {
      holds.remove(seat);
    }
  }
}
`, `
class Clock {
  /** The time in seconds. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

const TEN_MINUTES = 600

class Holds {
  /** @type {Clock} */
  #clock
  #holds = new Map()

  constructor(clock) {
    this.#clock = clock
  }

  hold(seat, who) {
    if (!this.isFree(seat) && this.#holds.get(seat).who !== who) throw new Error(\`Somebody else is thinking about seat \${seat}\`)
    this.#holds.set(seat, { who, until: this.#clock.now() + TEN_MINUTES })
  }

  isFree(seat) {
    const hold = this.#holds.get(seat)
    return !hold || this.#clock.now() >= hold.until
  }

  release(seat, who) {
    if (this.#holds.get(seat)?.who === who) this.#holds.delete(seat)
  }
}

module.exports = { Clock, Holds }
`),
    hints: [
      'For each seat, remember two things: who has it, and until when. The second one is `clock.now() + 600`. «A small record inside your class can hold both¦An object like `{ who, until }` holds both».',
      '`isFree` is true if nobody has the seat, or if `clock.now()` has reached the time you wrote down. `hold` can ask `isFree` first.',
      'In `hold`, there’s an error only if the seat isn’t free and the name is another one. In every other case, write the new hold over the old one. «And as many people do this at once, all three methods need `synchronized`¦There’s no `await` anywhere, so nobody can come in between».',
    ],
    tests: [
      check('A seat is held for one person', async ({ make, refusal, assert }) => {
        const holds = await make('Holds', await make('TestClock'))
        assert.equal(await holds.isFree('A1'), true, 'isFree for A1, before anybody came,')
        await holds.hold('A1', 'Ann')
        assert.equal([await holds.isFree('A1'), await holds.isFree('A2')], [false, true], 'isFree for A1 and A2, with Ann on A1,')
        await refusal(() => holds.hold('A1', 'Ben'), 'Holding A1, while Ann has it,')
      }, { with: [CLOCK] }),
      check('After ten minutes, it’s free again', async ({ make, refusal, assert }) => {
        const clock = await make('TestClock')
        const holds = await make('Holds', clock)
        await holds.hold('A1', 'Ann')
        await clock.forward(599)
        assert.equal(await holds.isFree('A1'), false, 'isFree after 599 seconds')
        await clock.forward(1)
        assert.equal(await holds.isFree('A1'), true, 'isFree after 600 seconds')
        await holds.hold('A1', 'Ben')
        await refusal(() => holds.hold('A1', 'Ann'), 'Holding A1, now that Ben has it,')
      }, { with: [CLOCK] }),
      check('Whoever asks again gets ten more minutes', async ({ make, assert }) => {
        const clock = await make('TestClock')
        const holds = await make('Holds', clock)
        await holds.hold('A1', 'Ann')
        await clock.forward(500)
        await holds.hold('A1', 'Ann')
        await clock.forward(500)
        assert.equal(await holds.isFree('A1'), false, 'isFree 500 seconds after Ann asked again')
        await clock.forward(100)
        assert.equal(await holds.isFree('A1'), true, 'isFree 600 seconds after Ann asked again')
      }, { with: [CLOCK] }),
      check('You can only give back what’s yours', async ({ make, assert }) => {
        const clock = await make('TestClock')
        const holds = await make('Holds', clock)
        await holds.release('A1', 'Ann')
        await holds.hold('A1', 'Ann')
        await holds.release('A1', 'Ben')
        assert.equal(await holds.isFree('A1'), false, 'isFree after Ben gave back a seat that Ann holds')
        await holds.release('A1', 'Ann')
        assert.equal(await holds.isFree('A1'), true, 'isFree after Ann gave it back')
        await holds.hold('A1', 'Ann')
        await clock.forward(700)
        await holds.hold('A1', 'Ben')
        await holds.release('A1', 'Ann')
        assert.equal(await holds.isFree('A1'), false, 'isFree after Ann came back too late, and gave back a seat that Ben has by now,')
      }, { with: [CLOCK] }),
      check('Time is up, and two want it at the same moment', t => t.together({
        start: async ({ make }) => {
          const clock = await make('TestClock')
          const holds = await make('Holds', clock)
          await holds.hold('A1', 'Cleo')
          await clock.forward(600)
          return holds
        },
        callers: [['Ann', h => h.hold('A1', 'Ann')], ['Ben', h => h.hold('A1', 'Ben')]],
        judge: results => only(results, 'got to hold A1'),
      }), { with: [CLOCK] }),
      check('Somebody looks while somebody else picks', t => t.together({
        start: async ({ make }) => make('Holds', await make('TestClock')),
        callers: [['Ann', h => h.hold('A1', 'Ann')], ['Ben', h => h.isFree('A2')]],
        judge: results => (results[1].value === true ? null : 'Ben was told that A2 is taken, but nobody has it.'),
      }), { with: [CLOCK] }),
    ],
    takeaway: 'Write down when it ends, and compare when somebody asks. Then time does the tidying up for you.',
  },

  'design-lru': {
    mode: 'write', file: either('MapDrawer.java', 'map-drawer.js'),
    story: 'The drawer in the signal box has room for three maps. All the others are down in the cellar, forty steps away. When you bring up a fourth one, which one do you take back down?',
    learn: [
      'A cache keeps things close that take long to get. It’s small, so sooner or later something has to go.',
      'A good guess: whatever nobody has used for the longest time won’t be missed. This rule is called LRU, for “least recently used”.',
      'So the order matters. «A `LinkedHashMap`¦A `Map`» keeps things in the order they came in. Take one out and put it back in, and it’s at the end. At the front is what wasn’t used for the longest time.',
      '«Reading changes the order as well. So with many people at once, even `get` has to take the lock¦In an interview, you may have to build this without the order of a `Map`. Then each entry knows its two neighbours, and the map finds the entry».',
    ],
    ...lit(`
class RecentRecipes {
  private final Set<String> recipes = new LinkedHashSet<>(); ‹1›

  void open(String recipe) { ‹2›
    recipes.remove(recipe); ‹3›
    recipes.add(recipe); ‹2,3›
    if (recipes.size() > 3) { ‹4›
      String oldest = recipes.iterator().next(); ‹4›
      recipes.remove(oldest); ‹4›
      System.out.println("Bye, " + oldest); ‹4›
    }
    System.out.println(recipes);
  }
}

class Main {
  public static void main(String[] args) {
    RecentRecipes recent = new RecentRecipes();
    recent.open("soup"); ‹2›
    recent.open("bread"); ‹2›
    recent.open("cake"); ‹2›
    recent.open("soup"); ‹3›
    recent.open("pasta"); ‹4›
  }
}
`, `
class RecentRecipes {
  #recipes = new Set() ‹1›

  open(recipe) { ‹2›
    this.#recipes.delete(recipe) ‹3›
    this.#recipes.add(recipe) ‹2,3›
    if (this.#recipes.size > 3) { ‹4›
      const [oldest] = this.#recipes ‹4›
      this.#recipes.delete(oldest) ‹4›
      console.log(\`Bye, \${oldest}\`) ‹4›
    }
    console.log([...this.#recipes])
  }
}

const recent = new RecentRecipes()
recent.open('soup') ‹2›
recent.open('bread') ‹2›
recent.open('cake') ‹2›
recent.open('soup') ‹3›
recent.open('pasta') ‹4›
`, on => watch(
      [on(1), 'A «`LinkedHashSet`¦`Set`» remembers in which order things came in.', {}],
      [on(2), 'Three recipes. The one at the front wasn’t opened for the longest time.', { Front: 'soup', Middle: 'bread', End: 'cake' }],
      [on(3), 'The soup is opened again. Out and in once more, and it’s at the end.', { Front: 'bread', Middle: 'cake', End: 'soup' }],
      [on(4), 'The pasta makes four, so the one at the front has to go. That’s the bread, not the soup.', { Front: 'cake', Middle: 'soup', End: 'pasta', answer: 'Bye, bread' }],
    )),
    task: 'Write `MapDrawer(size)`. `put(line, map)` puts the map of a line in, and takes the place of an older map of the same line. `get(line)` gives you the map, or «`null`¦`undefined`» if it isn’t there. If there are more than `size` maps, the one that nobody has used for the longest time goes. Both `get` and `put` count as using it.',
    starter: code(`
class MapDrawer {
  private final Map<String, String> maps = new HashMap<>();

  MapDrawer(int size) {
  }

  void put(String line, String map) {
    maps.put(line, map);
  }

  String get(String line) {
    return maps.get(line);
  }
}
`, `
class MapDrawer {
  #maps = new Map()

  constructor(size) {
  }

  put(line, map) {
    this.#maps.set(line, map)
  }

  get(line) {
    return this.#maps.get(line)
  }
}

module.exports = { MapDrawer }
`),
    solution: code(`
class MapDrawer {
  private final int size;
  private final LinkedHashMap<String, String> maps = new LinkedHashMap<>();

  MapDrawer(int size) {
    this.size = size;
  }

  synchronized void put(String line, String map) {
    maps.remove(line);
    maps.put(line, map);
    if (maps.size() > size) {
      maps.pollFirstEntry();
    }
  }

  synchronized String get(String line) {
    String map = maps.remove(line);
    if (map != null) {
      maps.put(line, map);
    }
    return map;
  }
}
`, `
class MapDrawer {
  #size
  #maps = new Map()

  constructor(size) {
    this.#size = size
  }

  put(line, map) {
    this.#maps.delete(line)
    this.#maps.set(line, map)
    if (this.#maps.size > this.#size) this.#maps.delete(this.#maps.keys().next().value)
  }

  get(line) {
    const map = this.#maps.get(line)
    if (map !== undefined) this.put(line, map)
    return map
  }
}

module.exports = { MapDrawer }
`),
    hints: [
      '«Change the `HashMap` into a `LinkedHashMap`. That one keeps its entries in the order they came in¦A `Map` in JavaScript already keeps its entries in the order they came in». Now “used” only has to mean “moved to the end”.',
      'To move a map to the end, take it out and put it in again. Do that in `put` and in `get`. But in `get`, only if it’s there.',
      'After `put`, look whether there are more than `size`. If so, the first one goes: «`maps.pollFirstEntry()`¦`this.#maps.delete(this.#maps.keys().next().value)`». «Both methods need `synchronized`¦Take out the old one first. Otherwise a map that’s there already keeps its old place».',
    ],
    tests: [
      check('It gives you what you put in', async ({ make, assert }) => {
        const drawer = await make('MapDrawer', 3)
        await drawer.put('Red', 'red map')
        await drawer.put('Blue', 'blue map')
        await drawer.put('Red', 'new red map')
        assert.equal([await drawer.get('Red'), await drawer.get('Blue'), await drawer.get('Green') ?? null], ['new red map', 'blue map', null], 'the maps for Red, Blue and Green')
      }),
      check('The fourth map pushes the oldest out', async ({ make, assert }) => {
        const drawer = await make('MapDrawer', 3)
        for (const line of ['Red', 'Blue', 'Green', 'Grey']) await drawer.put(line, `${line} map`)
        const there = []
        for (const line of ['Red', 'Blue', 'Green', 'Grey']) there.push(await drawer.get(line) ?? null)
        assert.equal(there, [null, 'Blue map', 'Green map', 'Grey map'], 'the maps for Red, Blue, Green and Grey')
      }),
      check('Whatever you looked at stays', async ({ make, assert }) => {
        const drawer = await make('MapDrawer', 3)
        for (const line of ['Red', 'Blue', 'Green']) await drawer.put(line, `${line} map`)
        await drawer.get('Red')
        await drawer.put('Grey', 'Grey map')
        assert.equal([await drawer.get('Red') ?? null, await drawer.get('Blue') ?? null], ['Red map', null], 'the maps for Red and Blue, after looking at Red and adding Grey,')
      }),
      check('A new map of the same line counts as used', async ({ make, assert }) => {
        const drawer = await make('MapDrawer', 2)
        await drawer.put('Red', 'red map')
        await drawer.put('Blue', 'blue map')
        await drawer.put('Red', 'new red map')
        assert.equal(await drawer.get('Blue') ?? null, 'blue map', 'the map for Blue, as there are still only two,')
        await drawer.put('Red', 'newest red map')
        await drawer.put('Green', 'green map')
        assert.equal([await drawer.get('Red') ?? null, await drawer.get('Blue') ?? null], ['newest red map', null], 'the maps for Red and Blue, after Green came,')
      }),
      check('Asking for something that isn’t there costs nothing', async ({ make, assert }) => {
        const drawer = await make('MapDrawer', 1)
        await drawer.put('Red', 'red map')
        for (const line of ['Blue', 'Green']) await drawer.get(line)
        assert.equal(await drawer.get('Red') ?? null, 'red map', 'the map for Red, after asking for Blue and Green,')
      }),
      check('Two look at the same moment', t => t.together({
        start: async ({ make }) => {
          const drawer = await make('MapDrawer', 2)
          await drawer.put('Red', 'red map')
          await drawer.put('Blue', 'blue map')
          return drawer
        },
        callers: [['Ann', d => d.get('Red')], ['Ben', d => d.get('Red')]],
        judge: async (results, drawer) => {
          if (results.some(r => r.value !== 'red map')) return 'The map was in the drawer, but not everybody got it.'
          if (await drawer.get('Blue') !== 'blue map') return 'The map for Blue is gone, although nothing new came in.'
        },
      })),
      check('Two bring a map at the same moment', t => t.together({
        start: async ({ make }) => {
          const drawer = await make('MapDrawer', 2)
          await drawer.put('Red', 'red map')
          return drawer
        },
        callers: [['Ann', d => d.put('Blue', 'blue map')], ['Ben', d => d.put('Green', 'green map')]],
        judge: async (results, drawer) => {
          const there = []
          for (const line of ['Red', 'Blue', 'Green']) if (await drawer.get(line)) there.push(line)
          if (there.join() !== 'Blue,Green') return `The drawer should hold Blue and Green, but it holds ${there.join(' and ') || 'nothing'}.`
        },
      })),
    ],
    takeaway: 'What was used last goes to the end, and what has to go is at the front. The order does all the work.',
  },

  'design-limiter': {
    mode: 'write', file: either('RateLimiter.java', 'rate-limiter.js'),
    story: 'Somebody has written a little program that asks for train 12 a hundred times a second. The server is busy with nothing else, and all the others are waiting.',
    learn: [
      'A rate limiter says how often each visitor may ask, such as five times in ten seconds. Whoever asks more often is told to come back later. On the web, that’s status 429.',
      'Counting “per minute” has a gap. Five requests just before the full minute and five just after it make ten within two seconds.',
      'So remember when each visitor came. Before you decide, throw away what’s too old. What’s left is what counts.',
      'Looking and writing down belong together here, too. Otherwise two requests at once both take the last place.',
    ],
    ...lit(`
class CoffeeRule {
  private final Deque<Integer> hours = new ArrayDeque<>(); ‹1›

  boolean mayHaveOne(int now) {
    while (!hours.isEmpty() && hours.peekFirst() <= now - 4) { ‹3›
      hours.pollFirst(); ‹3›
    }
    if (hours.size() >= 2) { ‹2›
      return false; ‹2›
    }
    hours.addLast(now); ‹1›
    return true; ‹1›
  }
}

class Main {
  public static void main(String[] args) {
    CoffeeRule rule = new CoffeeRule();
    System.out.println("At 8: " + rule.mayHaveOne(8)); ‹1›
    System.out.println("At 11: " + rule.mayHaveOne(11)); ‹1›
    System.out.println("Right after that: " + rule.mayHaveOne(11)); ‹2›
    System.out.println("At 12: " + rule.mayHaveOne(12)); ‹3›
    System.out.println("Right after that: " + rule.mayHaveOne(12)); ‹4›
  }
}
`, `
class CoffeeRule {
  #hours = [] ‹1›

  mayHaveOne(now) {
    while (this.#hours[0] <= now - 4) this.#hours.shift() ‹3›
    if (this.#hours.length >= 2) return false ‹2›
    this.#hours.push(now) ‹1›
    return true ‹1›
  }
}

const rule = new CoffeeRule()
console.log(\`At 8: \${rule.mayHaveOne(8)}\`) ‹1›
console.log(\`At 11: \${rule.mayHaveOne(11)}\`) ‹1›
console.log(\`Right after that: \${rule.mayHaveOne(11)}\`) ‹2›
console.log(\`At 12: \${rule.mayHaveOne(12)}\`) ‹3›
console.log(\`Right after that: \${rule.mayHaveOne(12)}\`) ‹4›
`, on => watch(
      [on(1), 'At most two coffees within four hours. The first two are fine, and we note when.', { 'Coffees at': '8, 11', answer: true }],
      [on(2), 'A third one at 11 is too much. It isn’t written down, as nobody drank it.', { answer: false }],
      [on(3), 'At 12, the coffee from 8 is four hours old. It’s crossed out, so there’s room again.', { 'Coffees at': '11, 12', answer: true }],
      [on(4), 'One more right after that? No, 11 and 12 are both still on the list.', { answer: false }],
    )),
    task: 'Write `RateLimiter(limit, seconds, clock)`. `allows(who)` says whether this request may go through. Each visitor gets at most `limit` requests within `seconds` seconds, no matter when you start counting. A request that’s refused doesn’t count. One that’s exactly `seconds` old doesn’t count any more either.',
    starter: code(`
interface Clock {
  /** The time in seconds. */
  long now();
}

class RateLimiter {
  RateLimiter(int limit, int seconds, Clock clock) {
    // What does it have to remember?
  }

  boolean allows(String who) {
    return true;
  }
}
`, `
class Clock {
  /** The time in seconds. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

class RateLimiter {
  constructor(limit, seconds, clock) {
    // What does it have to remember?
  }

  allows(who) {
    return true
  }
}

module.exports = { Clock, RateLimiter }
`),
    solution: code(`
interface Clock {
  /** The time in seconds. */
  long now();
}

class RateLimiter {
  private final int limit;
  private final int seconds;
  private final Clock clock;
  private final Map<String, Deque<Long>> requests = new HashMap<>();

  RateLimiter(int limit, int seconds, Clock clock) {
    this.limit = limit;
    this.seconds = seconds;
    this.clock = clock;
  }

  synchronized boolean allows(String who) {
    long now = clock.now();
    Deque<Long> times = requests.computeIfAbsent(who, w -> new ArrayDeque<>());
    while (!times.isEmpty() && times.peekFirst() <= now - seconds) {
      times.pollFirst();
    }
    if (times.size() >= limit) {
      return false;
    }
    times.addLast(now);
    return true;
  }
}
`, `
class Clock {
  /** The time in seconds. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

class RateLimiter {
  #limit
  #seconds
  /** @type {Clock} */
  #clock
  #requests = new Map()

  constructor(limit, seconds, clock) {
    this.#limit = limit
    this.#seconds = seconds
    this.#clock = clock
  }

  allows(who) {
    const now = this.#clock.now()
    const times = (this.#requests.get(who) ?? []).filter(time => time > now - this.#seconds)
    this.#requests.set(who, times)
    if (times.length >= this.#limit) return false
    times.push(now)
    return true
  }
}

module.exports = { Clock, RateLimiter }
`),
    hints: [
      'You need a list of times for each visitor. So it’s a map from the name to a list. «`computeIfAbsent(who, w -> new ArrayDeque<>())` gives you the list, and makes a new one if there is none¦`this.#requests.get(who) ?? []` gives you the list, or a new one if there is none».',
      'First throw away the times that are `clock.now() - seconds` or older. Then count what’s left. If that’s `limit` already, the answer is no.',
      'Write down the new time only if the answer is yes. «Two requests at the same moment must not both see the last free place, so the method needs `synchronized`¦Keep `await` out of this method. Then nobody can come in between».',
    ],
    tests: [
      check('It lets everybody in, up to the limit', async ({ make, assert }) => {
        const limiter = await make('RateLimiter', 3, 10, await make('TestClock'))
        const seen = []
        for (let i = 0; i < 5; i++) seen.push(await limiter.allows('Ann'))
        assert.equal(seen, [true, true, true, false, false], 'the answers to five requests at once, if three are allowed,')
      }, { with: [CLOCK] }),
      check('Each visitor has their own limit', async ({ make, assert }) => {
        const limiter = await make('RateLimiter', 1, 10, await make('TestClock'))
        assert.equal([await limiter.allows('Ann'), await limiter.allows('Ben'), await limiter.allows('Ann')], [true, true, false], 'the answers to Ann, Ben and Ann again, if each may ask once,')
      }, { with: [CLOCK] }),
      check('There’s no gap between two minutes', async ({ make, assert }) => {
        const clock = await make('TestClock')
        const limiter = await make('RateLimiter', 3, 60, clock)
        const seen = []
        for (const wait of [30, 28, 1, 1, 30, 0, 27, 0]) { await clock.forward(wait); seen.push(await limiter.allows('Ann')) }
        assert.equal(seen, [true, true, true, false, true, false, false, false], 'the answers at 0:30, 0:58, 0:59, 1:00, 1:30, 1:30, 1:57 and 1:57, if three a minute are allowed,')
      }, { with: [CLOCK] }),
      check('What was refused doesn’t count', async ({ make, assert }) => {
        const clock = await make('TestClock')
        const limiter = await make('RateLimiter', 1, 10, clock)
        const seen = []
        for (const wait of [0, 9, 1]) { await clock.forward(wait); seen.push(await limiter.allows('Ann')) }
        assert.equal(seen, [true, false, true], 'the answers after 0, 9 and 10 seconds, if one in 10 seconds is allowed,')
      }, { with: [CLOCK] }),
      check('One place is left, and two requests come at once', t => t.together({
        start: async ({ make }) => {
          const limiter = await make('RateLimiter', 2, 10, await make('TestClock'))
          await limiter.allows('Ann')
          return limiter
        },
        callers: [['Ann’s phone', l => l.allows('Ann')], ['Ann’s computer', l => l.allows('Ann')]],
        judge: results => {
          const through = results.filter(r => r.value === true).length
          return through === 1 ? null : `There was room for one more request, and ${through ? 'both' : 'none'} went through.`
        },
      }), { with: [CLOCK] }),
      check('Two new visitors come at once', t => t.together({
        start: async ({ make }) => make('RateLimiter', 1, 10, await make('TestClock')),
        callers: [['Ann', l => l.allows('Ann')], ['Ben', l => l.allows('Ben')]],
        judge: async (results, limiter) => {
          if (results.some(r => r.value !== true)) return 'Both came for the first time, but not both were let in.'
          if (await limiter.allows('Ann') || await limiter.allows('Ben')) return 'Each may ask once, but somebody was let in a second time.'
        },
      }), { with: [CLOCK] }),
    ],
    takeaway: 'Throw away what’s too old, count what’s left, then decide. And let nobody in while you do.',
  },
}

export default { lessons, build, test }
