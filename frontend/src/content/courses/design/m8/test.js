// The test of module 8: copies, shards, and who's right when they disagree.
import { atMost, breaking, fast, working } from '../../../../traffic/goals.js'
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { draw } from '../drawn.js'
import { check, code, file } from '../parts.js'

// ---- Our own classes, for the checks ----
const TILLS = file('TestTill.java test-till.js', `
/** One machine with the sales of some books. It remembers what it was asked for. */
class TestTill implements Till {
  private final List<Sale> sales = new ArrayList<>();
  private final List<Integer> asked = new ArrayList<>();
  private boolean away = false;

  void sold(String book, int copies) {
    sales.add(new Sale(book, copies));
  }

  void away() {
    away = true;
  }

  List<Integer> asked() {
    return asked;
  }

  @Override
  public List<Sale> best(int n) {
    asked.add(n);
    if (away) throw new IllegalStateException("The line is dead");
    return sales.stream().sorted(Comparator.comparing(Sale::copies).reversed()).limit(n).toList();
  }
}
`, `
/** One machine with the sales of some books. It remembers what it was asked for. */
class TestTill {
  #sales = []
  #asked = []
  #away = false

  sold(book, copies) {
    this.#sales.push({ book, copies })
  }

  away() {
    this.#away = true
  }

  asked() {
    return this.#asked
  }

  async best(n) {
    this.#asked.push(n)
    if (this.#away) throw new Error('The line is dead')
    return this.#sales.toSorted((a, b) => b.copies - a.copies).slice(0, n)
  }
}

module.exports = { TestTill }
`)
const LOGS = file('TestLog.java test-log.js', `
/** The log of the main database. It remembers what it was asked for, and it can break down. */
class TestLog implements Log {
  private final List<Change> changes = new ArrayList<>();
  private final List<Long> asked = new ArrayList<>();
  private int answers = 1000;

  void write(String key, String value) {
    changes.add(new Change(changes.size() + 1, key, value));
  }

  /** From now on, it answers so many times, and then it's away. */
  void answersOnly(int times) {
    answers = times;
  }

  List<Long> asked() {
    return asked;
  }

  @Override
  public List<Change> after(long number) {
    asked.add(number);
    if (answers-- <= 0) throw new IllegalStateException("The line is dead");
    return changes.stream().filter(c -> c.number() > number).limit(3).toList();
  }
}
`, `
/** The log of the main database. It remembers what it was asked for, and it can break down. */
class TestLog {
  #changes = []
  #asked = []
  #answers = 1000

  write(key, value) {
    this.#changes.push({ number: this.#changes.length + 1, key, value })
  }

  /** From now on, it answers so many times, and then it’s away. */
  answersOnly(times) {
    this.#answers = times
  }

  asked() {
    return this.#asked
  }

  async after(number) {
    this.#asked.push(number)
    if (this.#answers-- <= 0) throw new Error('The line is dead')
    return this.#changes.filter(c => c.number > number).slice(0, 3)
  }
}

module.exports = { TestLog }
`)
const MACHINES = file('TestMachine.java test-machine.js', `
record TestMachine(String name, long knows, boolean away) implements Machine {
  @Override
  public long upTo() {
    if (away) throw new IllegalStateException("The line is dead");
    return knows;
  }
}
`, `
class TestMachine {
  #knows
  #away

  constructor(name, knows, away) {
    this.name = name
    this.#knows = knows
    this.#away = away
  }

  async upTo() {
    if (this.#away) throw new Error('The line is dead')
    return this.#knows
  }
}

module.exports = { TestMachine }
`)

/** One till for each object, such as { Trains: 5, Ships: 3 }. */
const shop = async (t, ...sales) => {
  const tills = []
  for (const books of sales) {
    const till = await t.make('TestTill')
    for (const [book, copies] of Object.entries(books)) await till.sold(book, copies)
    tills.push(till)
  }
  return { tills, list: await t.make('BestSellers', tills) }
}
const copyOf = async (t, ...changes) => {
  const log = await t.make('TestLog')
  for (const [key, value] of changes) await log.write(key, value)
  return { log, copy: await t.make('Copy', log) }
}
/** Machines as [name, how far they are], or [name, null] for one that’s away. */
const vote = async (t, ...machines) => {
  const all = []
  for (const [name, knows] of machines) all.push(await t.make('TestMachine', name, knows ?? 0, knows === null))
  return t.make('Election', all)
}

/** Everybody reads the timetable, and it hardly ever changes. But no two people want the same page. */
const TIMETABLE = {
  people: 4000, distance: 40,
  asks: [{ id: 'search', name: 'Find a connection', share: 0.96, reads: 1 }, { id: 'book', name: 'Save a favourite', share: 0.04, writes: 1, changes: true }],
  things: { count: 40_000_000, skew: 0.2, kb: 2 },
}

export default {
  questions: [
    ask('Ann changes her name, and the next page shows the old one. A second later, it’s right. What’s most likely?',
      ['The page was read from a copy that didn’t know it yet', 'The main database has lost the change', 'Ann’s browser is too slow', 'Two people changed it at once'],
      'Copies are a little behind. So for a moment, read somebody’s own data from the main database, or from a copy that’s far enough.'),
    ask('Your database is busy with writing. You add two copies. What happens?',
      ['Nearly nothing: every change has to be written into the copies, too', 'Each one gets a third of the writes', 'Writing gets three times as fast', 'The copies refuse to write'],
      'Copies only share the reading. Against too much writing, you need a stronger machine, or pieces.'),
    ask('A key is on machine `hash(key) % 4`. You add a fifth machine, so now it’s `% 5`. How many keys are in the wrong place?',
      ['About 80%', 'About 20%', 'None', 'About 5%'],
      'A key only stays if both remainders are the same, and that’s so for 1 in 5. On a ring, it’s the other way round: only about 20% move.'),
    ask('What does consistent hashing do for you?',
      ['If a machine comes or goes, only a small part of the keys has to move', 'No key is ever lost', 'All keys are sorted', 'Every machine has all keys'],
      'It says who has what, and that hardly changes when the number of machines does. Whether something gets lost depends on how many machines have a copy.'),
    ask('Why does each machine stand at many points of the ring, and not at one?',
      ['Then all of them get about the same share, and if one goes, all others take over a bit of it', 'So that each key is there several times', 'So that it’s quicker to find a key', 'So that two machines never meet'],
      'With one point each, one machine may get half of the ring by chance. And if it goes, its neighbour gets all of its work.'),
    ask('You split up a million orders over ten machines. By what?',
      ['By the customer', 'By the day of the order', 'By whether they’re paid', 'By the first digit of the price'],
      'If you split by day, everything that’s new goes to one machine, and the other nine watch. Customers are spread evenly. And all orders of one customer are together, which is just what “My orders” needs.'),
    ask('The posts are on eight machines, by author. Somebody wants the ten newest of all authors. What does it take?',
      ['Ask all eight for their ten newest, and choose the ten newest of these 80', 'Ask one machine, the others have the same', 'Ask each machine for one post', 'Move all posts to one machine first'],
      'Each of the ten could be anywhere. So a question that doesn’t go by the key goes to everybody. That’s why you choose the key for the most frequent question.'),
    ask('Data is kept on five machines. Each write goes to at least three. How many do you have to ask, to be sure that one of them has the newest?',
      ['Three', 'One', 'Two', 'All five'],
      '3 and 3 are more than 5, so the two groups always share one machine. With two, you might ask just those that missed it.'),
    ask('A cable breaks. Two of five machines can only see each other. Somebody wants to write there, and most machines are needed for that. What should happen?',
      ['They refuse', 'They write it, and hope that nobody else does', 'They throw away their data', 'They wait until the cable is mended, however long it takes'],
      'The other three may already be writing something else. If both sides go on, there are two truths. So one side has to say no, and it’s the smaller one.'),
    ask('The main database dies. A copy takes over, and it was two seconds behind. What does that mean?',
      ['What was written in the last two seconds is gone', 'Nothing, copies always have everything', 'All data is two seconds slower from now on', 'The copy asks the dead one for the rest'],
      'If that’s too much to lose, a write only counts once a copy has it, too. That makes every write slower.'),
    ask('People open their feed 100 times for each post they write, and they have 50 followers on average. Push or pull?',
      ['Push: the work is done once for each post, and opening is cheap', 'Pull: writing is more frequent than reading', 'It makes no difference', 'Neither, a feed has to be in one table'],
      'Look at what happens more often, and make that cheap.'),
    ask('And what about somebody with 30 million followers?',
      ['Keep the post in one place, and let the readers fetch it', 'Write it into 30 million lists, like everybody else’s', 'Don’t allow so many followers', 'Only show it to the first thousand'],
      'One post would mean 30 million writes. So big feeds mix both ways: push for nearly everybody, and pull for a few stars.'),
    ask('A post contains a copy of its author’s name. What wouldn’t you copy into it?',
      ['The number of followers of the author', 'The id of the author', 'The address of their picture', 'The name of the place where it was written'],
      'It changes all the time, and every change would go to all of their posts. Copy what’s read all the time, and changes hardly ever.'),
    ask('What can go wrong here?',
      ['The page may show the old address', 'The address is saved twice', 'The main database is asked too often', 'Nothing, this is fine'],
      'It’s written to the main database, and read from a copy right after that. If the copy is behind, Ann sees her old address.',
      either(`void changeAddress(String name, String address) {
  main.save(name, address);
}

String page(String name) {
  return "You live at " + copy.find(name);
}

// Ann presses Save:
changeAddress("Ann", "5 Mill Lane");
return page("Ann");`, `async changeAddress(name, address) {
  await main.save(name, address)
}

async page(name) {
  return \`You live at \${await copy.find(name)}\`
}

// Ann presses Save:
await changeAddress('Ann', '5 Mill Lane')
return page('Ann')`)),
    ask('Page 2 of a long list: why is `before=8213` better than `page=2`?',
      ['If something new comes in, nobody sees a post twice', 'It’s shorter', 'It makes the list sorted', 'Then you can jump to page 50'],
      'With a number of a page, everything moves down when something new arrives. An id is a fixed place. The price: you can only go on, and not jump.'),
  ],
  tasks: [
    {
      name: 'The best sellers', file: either('BestSellers.java', 'best-sellers.js'),
      task: 'Books are spread over several machines, and each book is only on one of them. Write `BestSellers(tills)`. `best(n)` gives the n books that sold most, the best one first, and those with the same number in the order of their names. Ask each machine once, and only for as much as you need. If one is away, take what the others know, and say with `complete` that something may be missing.',
      given: [file('Till.java till.js', `
record Sale(String book, int copies) {}

/** One machine, with some of the books. If it's away, it throws an error. */
interface Till {
  /** Its own n best books, the best one first. */
  List<Sale> best(int n);
}

/** @param complete false if a machine didn't answer */
record Top(List<Sale> sales, boolean complete) {}
`, `
/**
 * One machine, with some of the books. If it’s away, it throws an error. A sale is
 * { book, copies }. This only shows what every till can do.
 */
class Till {
  /** Its own n best books, the best one first. */
  async best(n) {
    throw new Error('Every till needs a best of its own')
  }
}

module.exports = { Till }
`)],
      starter: code(`
class BestSellers {
  private final List<Till> tills;

  BestSellers(List<Till> tills) {
    this.tills = tills;
  }

  Top best(int n) {
    return new Top(List.of(), true);
  }
}
`, `
class BestSellers {
  #tills

  constructor(tills) {
    this.#tills = tills
  }

  async best(n) {
    return { sales: [], complete: true }
  }
}

module.exports = { BestSellers }
`),
      solution: code(`
class BestSellers {
  private final List<Till> tills;

  BestSellers(List<Till> tills) {
    this.tills = tills;
  }

  Top best(int n) {
    List<Sale> all = new ArrayList<>();
    boolean complete = true;
    for (Till till : tills) {
      try {
        all.addAll(till.best(n));
      } catch (RuntimeException e) {
        complete = false;
      }
    }
    List<Sale> sales = all.stream()
        .sorted(Comparator.comparing(Sale::copies).reversed().thenComparing(Sale::book))
        .limit(n)
        .toList();
    return new Top(sales, complete);
  }
}
`, `
class BestSellers {
  #tills

  constructor(tills) {
    this.#tills = tills
  }

  async best(n) {
    const answers = await Promise.allSettled(this.#tills.map(till => till.best(n)))
    const known = answers.filter(a => a.status === 'fulfilled')
    const sales = known.flatMap(a => a.value)
      .sort((a, b) => b.copies - a.copies || (a.book < b.book ? -1 : 1))
      .slice(0, n)
    return { sales, complete: known.length === answers.length }
  }
}

module.exports = { BestSellers }
`),
      tests: [
        check('The best of all machines', async t => {
          const { list } = await shop(t, { Trains: 90, Ships: 20 }, { Bridges: 50, Clocks: 70 }, { Birds: 10 })
          const { sales, complete } = await list.best(3)
          t.assert.equal([sales, complete], [[{ book: 'Trains', copies: 90 }, { book: 'Clocks', copies: 70 }, { book: 'Bridges', copies: 50 }], true], 'the best three, and whether that’s complete,')
        }, { with: [TILLS] }),
        check('All of them may be on one machine', async t => {
          const { list } = await shop(t, { Birds: 1, Ships: 2 }, { Trains: 90, Clocks: 80, Bridges: 70 })
          t.assert.equal((await list.best(3)).sales.map(s => s.book), ['Trains', 'Clocks', 'Bridges'], 'the best three, when all are on the second machine,')
          t.assert.equal((await list.best(10)).sales.length, 5, 'how many books come if there are fewer than you asked for')
        }, { with: [TILLS] }),
        check('The same number, in the order of the names', async t => {
          const { list } = await shop(t, { Trains: 50, Ants: 40 }, { Clocks: 50 }, { Birds: 50 })
          t.assert.equal((await list.best(3)).sales.map(s => s.book), ['Birds', 'Clocks', 'Trains'], 'three books that sold equally well')
        }, { with: [TILLS] }),
        check('Each machine is asked once, for no more than needed', async t => {
          const { list, tills } = await shop(t, { Trains: 90 }, { Clocks: 80 })
          await list.best(2)
          t.assert.equal([await tills[0].asked(), await tills[1].asked()], [[2], [2]], 'what the two machines were asked for')
        }, { with: [TILLS] }),
        check('One machine is away', async t => {
          const { list, tills } = await shop(t, { Trains: 90 }, { Clocks: 80 }, { Birds: 10 })
          await tills[0].away()
          const { sales, complete } = await list.best(2)
          t.assert.equal([sales.map(s => s.book), complete], [['Clocks', 'Birds'], false], 'the best two while the first machine is away, and whether that’s complete,')
        }, { with: [TILLS] }),
      ],
    },
    {
      name: 'A copy that catches up', file: either('Copy.java', 'copy.js'),
      task: 'The main database writes every change into a log, with a number. Write `Copy(log)`. `catchUp()` fetches everything that this copy doesn’t know yet. The log only gives a few changes at a time, so ask until there’s nothing new. `read(key)` gives what the copy knows, or null. If a change has no value, the key was deleted. `upTo()` is the number of the last change it has. If the line breaks halfway, the error may go on to the caller, but the next time it goes on from there.',
      given: [file('Log.java log.js', `
/** @param value null if the key was deleted */
record Change(long number, String key, String value) {}

/** All changes of the main database, numbered 1, 2, 3 and so on. */
interface Log {
  /** The next few changes after this number, in order. Empty if there are none. */
  List<Change> after(long number);
}
`, `
/**
 * All changes of the main database, numbered 1, 2, 3 and so on. A change is
 * { number, key, value }, and value is null if the key was deleted. This only shows what it can do.
 */
class Log {
  /** The next few changes after this number, in order. Empty if there are none. */
  async after(number) {
    throw new Error('Every log needs an after of its own')
  }
}

module.exports = { Log }
`)],
      starter: code(`
class Copy {
  private final Log log;

  Copy(Log log) {
    this.log = log;
  }

  void catchUp() {
  }

  String read(String key) {
    return null;
  }

  long upTo() {
    return 0;
  }
}
`, `
class Copy {
  #log

  constructor(log) {
    this.#log = log
  }

  async catchUp() {
  }

  async read(key) {
    return null
  }

  async upTo() {
    return 0
  }
}

module.exports = { Copy }
`),
      solution: code(`
class Copy {
  private final Log log;
  private final Map<String, String> values = new HashMap<>();
  private long upTo = 0;

  Copy(Log log) {
    this.log = log;
  }

  synchronized void catchUp() {
    List<Change> changes = log.after(upTo);
    while (!changes.isEmpty()) {
      for (Change change : changes) {
        if (change.value() == null) values.remove(change.key());
        else values.put(change.key(), change.value());
        upTo = change.number();
      }
      changes = log.after(upTo);
    }
  }

  synchronized String read(String key) {
    return values.get(key);
  }

  synchronized long upTo() {
    return upTo;
  }
}
`, `
class Copy {
  #log
  #values = new Map()
  #upTo = 0

  constructor(log) {
    this.#log = log
  }

  async catchUp() {
    let changes = await this.#log.after(this.#upTo)
    while (changes.length) {
      for (const { number, key, value } of changes) {
        if (value === null) this.#values.delete(key)
        else this.#values.set(key, value)
        this.#upTo = number
      }
      changes = await this.#log.after(this.#upTo)
    }
  }

  async read(key) {
    return this.#values.get(key) ?? null
  }

  async upTo() {
    return this.#upTo
  }
}

module.exports = { Copy }
`),
      tests: [
        check('It knows what the main one knows', async t => {
          const { copy } = await copyOf(t, ['kiosk', 'open'], ['lift', 'broken'])
          t.assert.equal([await copy.read('kiosk'), await copy.upTo()], [null, 0], 'what the copy knows before it has caught up')
          await copy.catchUp()
          t.assert.equal([await copy.read('kiosk'), await copy.read('lift'), await copy.read('clock'), await copy.upTo()], ['open', 'broken', null, 2], 'the kiosk, the lift, a clock that nobody has mentioned, and upTo(),')
        }, { with: [LOGS] }),
        check('The last change counts, and it can be a deletion', async t => {
          const { copy } = await copyOf(t, ['kiosk', 'open'], ['lift', 'broken'], ['kiosk', 'closed'], ['lift', null])
          await copy.catchUp()
          t.assert.equal([await copy.read('kiosk'), await copy.read('lift'), await copy.upTo()], ['closed', null, 4], 'the kiosk, the lift whose note was deleted, and upTo(),')
        }, { with: [LOGS] }),
        check('More than the log gives at once', async t => {
          const { copy } = await copyOf(t, ...Array.from({ length: 11 }, (_, i) => [`train ${i + 1}`, 'on time']))
          await copy.catchUp()
          t.assert.equal([await copy.upTo(), await copy.read('train 11')], [11, 'on time'], 'upTo() and train 11, after eleven changes, of which the log gives three at a time,')
        }, { with: [LOGS] }),
        check('Only what’s new comes through the line', async t => {
          const { copy, log } = await copyOf(t, ['kiosk', 'open'], ['lift', 'broken'])
          await copy.catchUp()
          await log.write('kiosk', 'closed')
          const before = (await log.asked()).length
          await copy.catchUp()
          t.assert.equal([(await log.asked()).slice(before)[0], await copy.read('kiosk')], [2, 'closed'], 'after which number the copy asked the second time, and what it knows about the kiosk,')
        }, { with: [LOGS] }),
        check('The line breaks halfway', async t => {
          const { copy, log } = await copyOf(t, ...Array.from({ length: 8 }, (_, i) => [`train ${i + 1}`, 'on time']))
          await log.answersOnly(2)
          try { await copy.catchUp() } catch { /* That's allowed. */ }
          t.assert.equal(await copy.upTo(), 6, 'upTo(), after two answers with three changes each, and then a dead line,')
          await log.answersOnly(1000)
          const before = (await log.asked()).length
          await copy.catchUp()
          t.assert.equal([(await log.asked()).slice(before)[0], await copy.upTo()], [6, 8], 'where the copy went on, and upTo(),')
        }, { with: [LOGS] }),
      ],
    },
    {
      name: 'Who takes over?', file: either('Election.java', 'election.js'),
      task: 'The main database is gone, and one of the copies has to take its place. Write `Election(machines)`. `winner()` is the name of the machine that knows most, by `upTo()`. If two know the same, it’s the one whose name comes first in the alphabet, so that everybody comes to the same result. A machine that’s away can’t win. And if not more than half of all machines answer, nobody wins, and that’s an error: the others may be choosing somebody else right now.',
      given: [file('Machine.java machine.js', `
/** One of the copies. */
interface Machine {
  String name();

  /** The number of the last change that it knows. If it's away, it throws an error. */
  long upTo();
}
`, `
/** One of the copies. This only shows what every machine has: a name, and upTo(). */
class Machine {
  constructor(name) {
    this.name = name
  }

  /** The number of the last change that it knows. If it’s away, it throws an error. */
  async upTo() {
    throw new Error('Every machine needs an upTo of its own')
  }
}

module.exports = { Machine }
`)],
      starter: code(`
class Election {
  private final List<Machine> machines;

  Election(List<Machine> machines) {
    this.machines = machines;
  }

  String winner() {
    return machines.get(0).name();
  }
}
`, `
class Election {
  #machines

  constructor(machines) {
    this.#machines = machines
  }

  async winner() {
    return this.#machines[0].name
  }
}

module.exports = { Election }
`),
      solution: code(`
class Election {
  private final List<Machine> machines;

  Election(List<Machine> machines) {
    this.machines = machines;
  }

  private record Vote(String name, long knows) {}

  String winner() {
    List<Vote> votes = new ArrayList<>();
    for (Machine machine : machines) {
      try {
        votes.add(new Vote(machine.name(), machine.upTo()));
      } catch (RuntimeException e) {
        // This one is away.
      }
    }
    if (votes.size() <= machines.size() / 2) {
      throw new IllegalStateException("Only " + votes.size() + " of " + machines.size() + " machines answer");
    }
    return votes.stream()
        .min(Comparator.comparing(Vote::knows).reversed().thenComparing(Vote::name))
        .get().name();
  }
}
`, `
class Election {
  #machines

  constructor(machines) {
    this.#machines = machines
  }

  async winner() {
    const answers = await Promise.allSettled(this.#machines.map(async m => ({ name: m.name, knows: await m.upTo() })))
    const votes = answers.filter(a => a.status === 'fulfilled').map(a => a.value)
    if (votes.length <= this.#machines.length / 2) {
      throw new Error(\`Only \${votes.length} of \${this.#machines.length} machines answer\`)
    }
    votes.sort((a, b) => b.knows - a.knows || (a.name < b.name ? -1 : 1))
    return votes[0].name
  }
}

module.exports = { Election }
`),
      tests: [
        check('Whoever knows most wins', async t => {
          t.assert.equal(await (await vote(t, ['North', 7], ['South', 12], ['West', 9])).winner(), 'South', 'the winner, when North knows 7, South 12 and West 9 changes,')
        }, { with: [MACHINES] }),
        check('A draw goes by the name', async t => {
          t.assert.equal(await (await vote(t, ['West', 12], ['North', 12], ['South', 3])).winner(), 'North', 'the winner, when West and North know the same,')
        }, { with: [MACHINES] }),
        check('Whoever is away can’t win', async t => {
          t.assert.equal(await (await vote(t, ['North', null], ['South', 4], ['West', 9])).winner(), 'West', 'the winner while North is away')
        }, { with: [MACHINES] }),
        check('Not enough machines, no winner', async t => {
          const three = await vote(t, ['North', null], ['South', null], ['West', 9])
          await t.refusal(() => three.winner(), 'Choosing while only one of three answers')
          const four = await vote(t, ['North', null], ['South', null], ['West', 9], ['East', 8])
          await t.refusal(() => four.winner(), 'Choosing while two of four answer, which is only half,')
          t.assert.equal(await (await vote(t, ['A', null], ['B', null], ['C', 1], ['D', 5], ['E', 5])).winner(), 'D', 'the winner while three of five answer')
        }, { with: [MACHINES] }),
      ],
    },
    {
      kind: 'traffic', name: 'The timetable for everybody',
      task: 'Everybody is looking for a connection, and hardly anybody changes something. No two people search for the same, so a cache won’t help. Get rid of the jam. And if a database breaks, at least 98 of 100 requests should still work. You have $700 a month.',
      scene: TIMETABLE, shop: ['server', 'database', 'copy', 'cache'],
      starter: draw('balancer', 'server', 'server', 'server', 'database'),
      solution: draw('balancer', 'server', 'server', 'server', 'database', 'copy', 'copy', 'copy', 'copy'),
      tests: [fast(95, 150), working(999), breaking('database', { of: 980 }), atMost(700)],
    },
  ],
}
