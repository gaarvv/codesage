// Module 8: data on many machines. Copies, shards, and what to do when a machine is behind or away.
import { film, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { atMost, breaking, fast, working } from '../../../../traffic/goals.js'
import { draw, evenings } from '../drawn.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

// ---- Our own classes, for the checks ----
const DATABASES = file('TestDatabases.java test-databases.js', `
record Change(String place, String text) {}

/** The main database. It counts how often somebody reads here. */
class BigDatabase implements MainDatabase {
  final List<Change> changes = new ArrayList<>();
  private int asked = 0;

  @Override
  public long write(String place, String text) {
    changes.add(new Change(place, text));
    return changes.size();
  }

  @Override
  public long upTo() {
    return changes.size();
  }

  @Override
  public String read(String place) {
    asked++;
    return latest(place, changes.size());
  }

  String latest(String place, long upTo) {
    for (int i = (int) upTo - 1; i >= 0; i--) {
      if (changes.get(i).place().equals(place)) return changes.get(i).text();
    }
    return null;
  }

  int asked() {
    return asked;
  }
}

/** A copy that only hears of changes when we want it to. */
class SlowCopy implements Database {
  private final BigDatabase main;
  private long knows = 0;
  private int asked = 0;

  SlowCopy(BigDatabase main) {
    this.main = main;
  }

  void catchUp() {
    knows = main.upTo();
  }

  @Override
  public long upTo() {
    return knows;
  }

  @Override
  public String read(String place) {
    asked++;
    return main.latest(place, knows);
  }

  int asked() {
    return asked;
  }
}
`, `
/** The main database. It counts how often somebody reads here. */
class BigDatabase {
  #changes = []
  #asked = 0

  async write(place, text) {
    this.#changes.push({ place, text })
    return this.#changes.length
  }

  async upTo() {
    return this.#changes.length
  }

  async read(place) {
    this.#asked++
    return this.latest(place, this.#changes.length)
  }

  latest(place, upTo) {
    return this.#changes.slice(0, upTo).findLast(c => c.place === place)?.text ?? null
  }

  asked() {
    return this.#asked
  }
}

/** A copy that only hears of changes when we want it to. */
class SlowCopy {
  #main
  #knows = 0
  #asked = 0

  constructor(main) {
    this.#main = main
  }

  async catchUp() {
    this.#knows = await this.#main.upTo()
  }

  async upTo() {
    return this.#knows
  }

  async read(place) {
    this.#asked++
    return this.#main.latest(place, this.#knows)
  }

  asked() {
    return this.#asked
  }
}

module.exports = { BigDatabase, SlowCopy }
`)

const FRIENDS = file('TestFollows.java test-follows.js', `
/** Knows who follows whom, and counts how often somebody asks. */
class TestFollows implements Follows {
  private final Map<String, List<String>> followers = new HashMap<>();
  private int asked = 0;

  void follow(String reader, String author) {
    followers.computeIfAbsent(author, a -> new ArrayList<>()).add(reader);
  }

  @Override
  public List<String> followersOf(String author) {
    asked++;
    return List.copyOf(followers.getOrDefault(author, List.of()));
  }

  int asked() {
    return asked;
  }
}
`, `
/** Knows who follows whom, and counts how often somebody asks. */
class TestFollows {
  #followers = new Map()
  #asked = 0

  follow(reader, author) {
    this.#followers.set(author, [...(this.#followers.get(author) ?? []), reader])
  }

  async followersOf(author) {
    this.#asked++
    return [...(this.#followers.get(author) ?? [])]
  }

  asked() {
    return this.#asked
  }
}

module.exports = { TestFollows }
`)

const BOXES = file('TestBox.java test-box.js', `
/** A signal box that can be cut off, and that shows us what it has. */
class TestBox implements Box {
  private final Map<String, Note> notes = new HashMap<>();
  private boolean away = false;
  private boolean full = false;

  void away(boolean away) {
    this.away = away;
  }

  /** From now on, it can still be read. But whoever writes gets an error. */
  void full() {
    full = true;
  }

  @Override
  public Note read(String key) {
    look();
    return notes.getOrDefault(key, new Note(null, 0));
  }

  @Override
  public void write(String key, Note note) {
    look();
    if (full) throw new IllegalStateException("The book is full");
    if (note.version() > read(key).version()) notes.put(key, note);
  }

  String has(String key) {
    Note note = notes.get(key);
    return note == null ? null : note.value();
  }

  private void look() {
    if (away) throw new IllegalStateException("The line is dead");
  }
}
`, `
/** A signal box that can be cut off, and that shows us what it has. */
class TestBox {
  #notes = new Map()
  #away = false
  #full = false

  away(away) {
    this.#away = away
  }

  /** From now on, it can still be read. But whoever writes gets an error. */
  full() {
    this.#full = true
  }

  async read(key) {
    this.#look()
    return this.#notes.get(key) ?? { value: null, version: 0 }
  }

  async write(key, note) {
    this.#look()
    if (this.#full) throw new Error('The book is full')
    if (note.version > (this.#notes.get(key)?.version ?? 0)) this.#notes.set(key, note)
  }

  has(key) {
    return this.#notes.get(key)?.value ?? null
  }

  #look() {
    if (this.#away) throw new Error('The line is dead')
  }
}

module.exports = { TestBox }
`)

// ---- What several checks start with ----
const library = async t => {
  const main = await t.make('BigDatabase')
  const copies = [await t.make('SlowCopy', main), await t.make('SlowCopy', main)]
  return { main, copies, notices: await t.make('Notices', main, copies) }
}
const KEYS = Array.from({ length: 600 }, (_, i) => `umbrella ${i + 1}`)
const ringOf = async (t, ...machines) => { const ring = await t.make('Ring'); for (const m of machines) await ring.add(m); return ring }
const homes = async ring => { const all = []; for (const key of KEYS) all.push(await ring.machineFor(key)); return all }
const share = (all, machine) => Math.round((100 * all.filter(m => m === machine).length) / all.length)
const friends = async (t, pairs) => {
  const follows = await t.make('TestFollows')
  for (const [reader, author] of pairs) await follows.follow(reader, author)
  return { follows, feeds: await t.make('Feeds', follows) }
}
const boxes = async t => {
  const all = [await t.make('TestBox'), await t.make('TestBox'), await t.make('TestBox')]
  return { all, votes: await t.make('Votes', all) }
}

/** Everybody’s phone says where it is, all the time. Half of the traffic is writing. */
const TRAINS = {
  people: 4000, distance: 40,
  asks: [{ id: 'where', name: 'A train says where it is', share: 0.5, writes: 1, changes: true }, { id: 'look', name: 'Look where it is', share: 0.5, reads: 1 }],
  things: { count: 200_000, skew: 0.6, kb: 1 },
}

const PEOPLE = [{ _id: 1, name: 'Ann' }, { _id: 2, name: 'Ben' }, { _id: 3, name: 'Cem' }]
const POSTS = [
  { _id: 5, author: { _id: 2, name: 'Ben' }, text: 'The night train is back' },
  { _id: 6, author: { _id: 1, name: 'Ann' }, text: 'Fog at Lakeside' },
  { _id: 7, author: { _id: 2, name: 'Ben' }, text: 'Two engines today' },
]
const STATIONS = [{ _id: 4, name: 'Mill Lane' }, { _id: 5, name: 'Lakeside' }]
const PHOTOS = [
  { _id: 1, title: 'Snow', station: { _id: 4, name: 'Mill Lane' } },
  { _id: 2, title: 'Swans', station: { _id: 5, name: 'Lakeside' } },
  { _id: 3, title: 'Old clock', station: { _id: 4, name: 'Mill Lane' } },
]
const renamed = docs => docs.map(d => (d.station?._id === 4 ? { ...d, station: { _id: 4, name: 'Old Mill' } } : d))

const lessons = {
  'design-lag': {
    mode: 'write', file: either('Notices.java', 'notices.js'),
    story: 'Ann changes the opening hours of her kiosk, and presses save. The page loads again, and shows the old ones. She saves them again. And again. Nothing is broken: the page comes from a copy of the database that’s two seconds behind.',
    learn: [
      'One database can’t answer everybody. So it gets **copies** for reading. All writing goes to the main one, and that one tells the copies. It takes a moment, so a copy can be behind. That’s called **replication lag**.',
      'If a stranger sees the old hours for two seconds, nobody minds. But whoever wrote them wants to see them at once: **read your own writes**.',
      'The main database numbers its changes, and every copy knows up to which number it is. So remember for each person how far they’ve seen, and only ask a copy that’s at least there.',
      'That also keeps time from running backwards. Somebody who has seen change 8 shouldn’t get an answer from a copy that only knows 7.',
    ],
    ...lit(`
class Diary {
  private final List<String> lines = new ArrayList<>();

  void write(String line) {
    lines.add(line);
  }

  int upTo() {
    return lines.size();
  }

  String latest() {
    return lines.getLast();
  }
}

class Main {
  public static void main(String[] args) {
    Diary main = new Diary();
    Diary copy = new Diary();
    main.write("Open until 8"); ‹1›
    copy.write("Open until 8"); ‹1›

    main.write("Open until 6"); ‹2›
    int ann = main.upTo(); ‹2›
    System.out.println("Ben reads: " + copy.latest()); ‹3›
    Diary good = copy.upTo() >= ann ? copy : main; ‹4›
    System.out.println("Ann reads: " + good.latest()); ‹4›

    copy.write("Open until 6"); ‹5›
    good = copy.upTo() >= ann ? copy : main; ‹5›
    System.out.println("From the copy: " + (good == copy)); ‹5›
  }
}
`, `
class Diary {
  #lines = []

  write(line) {
    this.#lines.push(line)
  }

  get upTo() {
    return this.#lines.length
  }

  get latest() {
    return this.#lines.at(-1)
  }
}

const main = new Diary()
const copy = new Diary()
main.write('Open until 8') ‹1›
copy.write('Open until 8') ‹1›

main.write('Open until 6') ‹2›
const ann = main.upTo ‹2›
console.log('Ben reads:', copy.latest) ‹3›
let good = copy.upTo >= ann ? copy : main ‹4›
console.log('Ann reads:', good.latest) ‹4›

copy.write('Open until 6') ‹5›
good = copy.upTo >= ann ? copy : main ‹5›
console.log('From the copy:', good === copy) ‹5›
`, on => watch(
      [on(1), 'The first change is in the main diary, and the copy has heard of it.', { Main: 'up to 1', Copy: 'up to 1', Ann: '-' }],
      [on(2), 'Ann writes change 2 into the main one. We remember that she has seen number 2.', { Main: 'up to 2', Ann: 'has seen 2' }],
      [on(3), 'Ben reads from the copy. He gets the old hours, and doesn’t mind.', { answer: 'Open until 8' }],
      [on(4), 'The copy only knows number 1, and Ann has seen 2. So she reads from the main one.', { answer: 'Open until 6' }],
      [on(5), 'Now the copy has caught up. From here on, Ann can read there as well.', { Copy: 'up to 2', answer: 'from the copy' }],
    )),
    task: 'Write `Notices(main, copies)`. `write(person, place, text)` writes into the main database. `read(person, place)` takes the copies in turns, but only one that’s at least as far as this person has seen. If there’s none, the main one answers. Whoever has read something has seen everything up to there, no matter where it came from.',
    given: [file('Database.java database.js', `
/** Anything that can be read: the main database, or a copy. */
interface Database {
  /** The number of the last change that it knows. 0 if it's empty. */
  long upTo();

  /** Null if there's nothing. */
  String read(String place);
}

/** The one that everybody writes to. */
interface MainDatabase extends Database {
  /** Gives back the number of this change: 1, 2, 3 and so on. */
  long write(String place, String text);
}
`, `
/** Anything that can be read: the main database, or a copy. This only shows what it can do. */
class Database {
  /** The number of the last change that it knows. 0 if it’s empty. */
  async upTo() {
    throw new Error('Every database needs an upTo of its own')
  }

  /** Null if there’s nothing. */
  async read(place) {
    throw new Error('Every database needs a read of its own')
  }
}

/** The one that everybody writes to. */
class MainDatabase extends Database {
  /** Gives back the number of this change: 1, 2, 3 and so on. */
  async write(place, text) {
    throw new Error('Every main database needs a write of its own')
  }
}

module.exports = { Database, MainDatabase }
`)],
    starter: code(`
class Notices {
  private final MainDatabase main;
  private final List<Database> copies;
  private int turn = 0;

  Notices(MainDatabase main, List<Database> copies) {
    this.main = main;
    this.copies = copies;
  }

  void write(String person, String place, String text) {
    main.write(place, text);
  }

  String read(String person, String place) {
    Database next = copies.get(turn++ % copies.size());
    return next.read(place);
  }
}
`, `
class Notices {
  #main
  #copies
  #turn = 0

  constructor(main, copies) {
    this.#main = main
    this.#copies = copies
  }

  async write(person, place, text) {
    await this.#main.write(place, text)
  }

  async read(person, place) {
    const next = this.#copies[this.#turn++ % this.#copies.length]
    return next.read(place)
  }
}

module.exports = { Notices }
`),
    solution: code(`
class Notices {
  private final MainDatabase main;
  private final List<Database> copies;
  private final Map<String, Long> seen = new ConcurrentHashMap<>();
  private final AtomicInteger turn = new AtomicInteger();

  Notices(MainDatabase main, List<Database> copies) {
    this.main = main;
    this.copies = copies;
  }

  void write(String person, String place, String text) {
    hasSeen(person, main.write(place, text));
  }

  String read(String person, String place) {
    Database from = oneThatKnows(seen.getOrDefault(person, 0L));
    String text = from.read(place);
    hasSeen(person, from.upTo());
    return text;
  }

  /** The next copy that's far enough. If all are behind, the main one. */
  private Database oneThatKnows(long number) {
    int start = turn.getAndIncrement();
    for (int i = 0; i < copies.size(); i++) {
      Database copy = copies.get(Math.floorMod(start + i, copies.size()));
      if (copy.upTo() >= number) return copy;
    }
    return main;
  }

  private void hasSeen(String person, long number) {
    seen.merge(person, number, Math::max);
  }
}
`, `
class Notices {
  #main
  #copies
  #seen = new Map() // person -> the number of the last change they know
  #turn = 0

  constructor(main, copies) {
    this.#main = main
    this.#copies = copies
  }

  async write(person, place, text) {
    this.#hasSeen(person, await this.#main.write(place, text))
  }

  async read(person, place) {
    const from = await this.#oneThatKnows(this.#seen.get(person) ?? 0)
    const text = await from.read(place)
    this.#hasSeen(person, await from.upTo())
    return text
  }

  /** The next copy that’s far enough. If all are behind, the main one. */
  async #oneThatKnows(number) {
    const start = this.#turn++
    for (let i = 0; i < this.#copies.length; i++) {
      const copy = this.#copies[(start + i) % this.#copies.length]
      if (await copy.upTo() >= number) return copy
    }
    return this.#main
  }

  #hasSeen(person, number) {
    this.#seen.set(person, Math.max(this.#seen.get(person) ?? 0, number))
  }
}

module.exports = { Notices }
`),
    hints: [
      'You need a map from each person to the number they’ve seen. `main.write(…)` gives you the number of a change, so `write` can note it down right away.',
      'In `read`, go through the copies, beginning with the one whose turn it is. Take the first one whose `upTo()` is at least the number of this person. If the loop finds none, take `main`.',
      'After reading, the person has seen everything up to `from.upTo()`. Note the higher one of both numbers: «`seen.merge(person, number, Math::max)`¦`Math.max(this.#seen.get(person) ?? 0, number)`».',
    ],
    tests: [
      check('Strangers read from the copies, in turns', async t => {
        const { main, copies, notices } = await library(t)
        await main.write('Kiosk', 'Open until 8')
        for (const copy of copies) await copy.catchUp()
        const heard = []
        for (const person of ['Ann', 'Ben', 'Cem', 'Dee']) heard.push(await notices.read(person, 'Kiosk'))
        t.assert.equal(heard, Array(4).fill('Open until 8'), 'what four people read')
        t.assert.equal([await copies[0].asked(), await copies[1].asked(), await main.asked()], [2, 2, 0], 'how often the two copies and the main database were asked')
      }, { with: [DATABASES] }),
      check('Whoever writes something sees it at once', async t => {
        const { notices } = await library(t)
        await notices.write('Ann', 'Kiosk', 'Open until 6')
        t.assert.equal([await notices.read('Ann', 'Kiosk'), await notices.read('Ann', 'Kiosk')], ['Open until 6', 'Open until 6'], 'what Ann reads, right after she has written it,')
      }, { with: [DATABASES] }),
      check('One copy is faster than the other', async t => {
        const { main, copies, notices } = await library(t)
        await notices.write('Ann', 'Kiosk', 'Open until 6')
        await copies[1].catchUp()
        const heard = []
        for (let i = 0; i < 3; i++) heard.push(await notices.read('Ann', 'Kiosk'))
        t.assert.equal(heard, Array(3).fill('Open until 6'), 'what Ann reads three times, when only the second copy has caught up,')
        t.assert.equal(await main.asked(), 0, 'how often the main database was asked, although one copy was far enough,')
      }, { with: [DATABASES] }),
      check('Time never runs backwards', async t => {
        const { copies, notices } = await library(t)
        await notices.write('Ann', 'Kiosk', 'Open until 6')
        await copies[0].catchUp()
        const heard = []
        for (let i = 0; i < 4; i++) heard.push(await notices.read('Ben', 'Kiosk'))
        if (heard.indexOf('Open until 6') >= 0 && heard.lastIndexOf(null) > heard.indexOf('Open until 6')) throw new Error('Ben read the new hours, and a moment later they were gone again. He got his answers from two copies, and the second one was behind.')
        t.assert.equal(heard.at(-1), 'Open until 6', 'what Ben reads the fourth time')
      }, { with: [DATABASES] }),
      check('Once the copies know it, the main one can rest', async t => {
        const { main, copies, notices } = await library(t)
        await notices.write('Ann', 'Kiosk', 'Open until 6')
        await notices.read('Ann', 'Kiosk')
        for (const copy of copies) await copy.catchUp()
        const before = await main.asked()
        for (let i = 0; i < 4; i++) await notices.read('Ann', 'Kiosk')
        t.assert.equal(await main.asked() - before, 0, 'how often the main database was asked, after both copies had caught up,')
      }, { with: [DATABASES] }),
      check('Ann’s own changes don’t slow Ben down', async t => {
        const { main, notices } = await library(t)
        await notices.write('Ann', 'Kiosk', 'Open until 6')
        for (let i = 0; i < 3; i++) await notices.read('Ben', 'Kiosk')
        t.assert.equal(await main.asked(), 0, 'how often the main database was asked, when only Ben has read something, three times,')
      }, { with: [DATABASES] }),
    ],
    takeaway: 'Copies make reading cheap, but they’re a little behind. Strangers don’t mind. For everybody else, remember how far they’ve seen.',
  },
  'design-ring': {
    mode: 'write', file: either('Ring.java', 'ring.js'),
    story: 'The lost property office has four cellars. Umbrella 17 is in cellar 1, because 17 divided by 4 leaves 1. Everybody finds everything, without a list. Then a fifth cellar opens. 17 divided by 5 leaves 2. And from one day to the next, four of five things are in the wrong cellar.',
    learn: [
      'If the data doesn’t fit on one machine, each machine gets a part of it: a **shard**. Then it has to be clear where a thing is, without asking all of them.',
      '`hash % machines` does that, until the number of machines changes. Then nearly everything belongs somewhere else, and has to be moved.',
      '**Consistent hashing** thinks of a ring of numbers, like a clock. Each machine stands at some points of the ring. A thing belongs to the machine that comes next after its own number. A new machine only takes what lies just before it. Everything else stays.',
      'With one point for each machine, some would get a lot more than others. So each one stands at many points, such as 100. Then the parts are nearly the same size.',
    ],
    ...lit(`
class Main {
  public static void main(String[] args) {
    int moved = 0; ‹1›
    for (int number = 0; number < 1000; number++) { ‹1›
      if (number % 4 != number % 5) moved++; ‹1›
    }
    System.out.println(moved + " of 1000 things move"); ‹1›

    TreeMap<Integer, String> ring = new TreeMap<>(); ‹2›
    ring.put(100, "A"); ‹2›
    ring.put(400, "B"); ‹2›
    ring.put(800, "C"); ‹2›
    System.out.println("250: " + ring.ceilingEntry(250).getValue()); ‹3›
    System.out.println("900: " + ring.ceilingEntry(900)); ‹4›
    System.out.println("so " + ring.firstEntry().getValue()); ‹4›

    ring.put(600, "D"); ‹5›
    System.out.println("250: " + ring.ceilingEntry(250).getValue()); ‹5›
    System.out.println("500: " + ring.ceilingEntry(500).getValue()); ‹5›
  }
}
`, `
let moved = 0 ‹1›
for (let number = 0; number < 1000; number++) { ‹1›
  if (number % 4 !== number % 5) moved++ ‹1›
}
console.log(moved, 'of 1000 things move') ‹1›

const ring = [[100, 'A'], [400, 'B'], [800, 'C']] ‹2›
const next = number => ring.find(([point]) => point >= number) ‹3,4›
console.log('250:', next(250)[1]) ‹3›
console.log('900:', next(900)) ‹4›
console.log('so', ring[0][1]) ‹4›

ring.push([600, 'D']) ‹5›
ring.sort((a, b) => a[0] - b[0]) ‹5›
console.log('250:', next(250)[1]) ‹5›
console.log('500:', next(500)[1]) ‹5›
`, on => watch(
      [on(1), 'With the remainder, a fifth cellar changes the place of 800 things out of 1,000.', { 'A new machine': 'moves 80%', answer: '800' }],
      [on(2), 'Now a ring from 0 to 999. Three machines stand at 100, 400 and 800.', { 'A new machine': '?', Ring: '100 A, 400 B, 800 C', answer: undefined }],
      [on(3), 'A thing with the number 250 goes on until the next machine. That’s B, at 400.', { answer: 'B' }],
      [on(4), 'After 900, nobody comes any more. It’s a ring, so it begins again: A.', { answer: 'A' }],
      [on(5), 'D comes at 600. It only takes what lies between 400 and 600. The rest stays where it is.', { 'A new machine': 'moves a part', Ring: '100 A, 400 B, 600 D, 800 C', answer: '500 is with D now' }],
    )),
    task: 'Write `Ring`. `add(machine)` puts a machine on the ring, at 100 points: `Hash.of(machine + "#" + i)`, with `i` from 0 to 99. `remove(machine)` takes it away. `machineFor(key)` is the machine that comes next, from `Hash.of(key)` on. If nobody is on the ring, that’s an error.',
    given: [file('Hash.java hash.js', `
class Hash {
  /** Turns any text into a number from 0 to 4,294,967,295. Texts that look alike get numbers that are far apart. */
  static long of(String text) {
    int hash = 0x811c9dc5;
    for (char c : text.toCharArray()) {
      hash = (hash ^ c) * 0x01000193;
    }
    hash = (hash ^ (hash >>> 16)) * 0x85ebca6b;
    hash = (hash ^ (hash >>> 13)) * 0xc2b2ae35;
    return (hash ^ (hash >>> 16)) & 0xffffffffL;
  }
}
`, `
class Hash {
  /** Turns any text into a number from 0 to 4,294,967,295. Texts that look alike get numbers that are far apart. */
  static of(text) {
    let hash = 0x811c9dc5
    for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0), 0x01000193)
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
    return (hash ^ (hash >>> 16)) >>> 0
  }
}

module.exports = { Hash }
`)],
    starter: code(`
class Ring {
  private final List<String> machines = new ArrayList<>();

  void add(String machine) {
    machines.add(machine);
  }

  void remove(String machine) {
    machines.remove(machine);
  }

  String machineFor(String key) {
    return machines.get((int) (Hash.of(key) % machines.size()));
  }
}
`, `
const { Hash } = require('./hash')

class Ring {
  #machines = []

  add(machine) {
    this.#machines.push(machine)
  }

  remove(machine) {
    this.#machines = this.#machines.filter(m => m !== machine)
  }

  machineFor(key) {
    return this.#machines[Hash.of(key) % this.#machines.length]
  }
}

module.exports = { Ring }
`),
    solution: code(`
class Ring {
  private static final int POINTS = 100;

  private final TreeMap<Long, String> ring = new TreeMap<>();

  void add(String machine) {
    for (int i = 0; i < POINTS; i++) {
      ring.put(Hash.of(machine + "#" + i), machine);
    }
  }

  void remove(String machine) {
    for (int i = 0; i < POINTS; i++) {
      ring.remove(Hash.of(machine + "#" + i), machine);
    }
  }

  String machineFor(String key) {
    if (ring.isEmpty()) {
      throw new IllegalStateException("There's no machine on the ring");
    }
    Map.Entry<Long, String> next = ring.ceilingEntry(Hash.of(key));
    return (next == null ? ring.firstEntry() : next).getValue(); // After the end comes the beginning.
  }
}
`, `
const { Hash } = require('./hash')

const POINTS = 100

class Ring {
  #ring = [] // { point, machine }, the lowest point first

  add(machine) {
    for (let i = 0; i < POINTS; i++) this.#ring.push({ point: Hash.of(\`\${machine}#\${i}\`), machine })
    this.#ring.sort((a, b) => a.point - b.point)
  }

  remove(machine) {
    this.#ring = this.#ring.filter(p => p.machine !== machine)
  }

  machineFor(key) {
    if (!this.#ring.length) throw new Error('There’s no machine on the ring')
    return this.#ring[this.#next(Hash.of(key))].machine
  }

  /** The place of the first point from this number on. Each look halves what’s left. */
  #next(number) {
    let [from, to] = [0, this.#ring.length]
    while (from < to) {
      const middle = (from + to) >> 1
      if (this.#ring[middle].point < number) from = middle + 1
      else to = middle
    }
    return from % this.#ring.length // After the end comes the beginning.
  }
}

module.exports = { Ring }
`),
    hints: [
      '«A `TreeMap<Long, String>` keeps its keys in order: the points on the ring, each with its machine¦Keep a list of `{ point, machine }`, and sort it by `point` whenever a machine comes». `add` puts 100 of them in.',
      '«`ring.ceilingEntry(number)` is the first entry with this number or a higher one. It’s `null` if there’s none, and then the ring begins again with `ring.firstEntry()`¦`this.#ring.find(p => p.point >= number)` is the first one from this number on. If there’s none, the ring begins again, with `this.#ring[0]`».',
      '«`remove` goes through the same 100 numbers as `add`, and calls `ring.remove(Hash.of(machine + "#" + i))`¦`remove` keeps all points of the others: `this.#ring.filter(p => p.machine !== machine)`». And at the top of `machineFor`, throw an error if the ring is empty.',
    ],
    tests: [
      check('Each key has one machine, again and again', async t => {
        const ring = await ringOf(t, 'North', 'South', 'West')
        const [first, second] = [await ring.machineFor('umbrella 17'), await ring.machineFor('umbrella 17')]
        t.assert.equal([['North', 'South', 'West'].includes(first), second], [true, first], 'whether umbrella 17 has a machine, and the same one when somebody asks again,')
      }),
      check('After the end comes the beginning', async t => {
        const all = await homes(await ringOf(t, 'South'))
        const lost = all.findIndex(m => m !== 'South')
        if (lost >= 0) throw new Error(`South is all alone on the ring, so it should have everything. But ${KEYS[lost]} is with ${all[lost] ?? 'nobody'}. Its number is higher than all points of South. It’s a ring, so it goes on with the first point.`)
      }),
      check('Everybody gets about the same', async t => {
        const all = await homes(await ringOf(t, 'North', 'South', 'West', 'East'))
        const shares = ['North', 'South', 'West', 'East'].map(m => share(all, m))
        if (shares.some(s => s < 14 || s > 37)) throw new Error(`Four machines share 600 things, and they get ${shares.slice(0, 3).join('%, ')}% and ${shares[3]}%. It should be about 25% each. Does every machine stand at 100 points?`)
      }),
      check('A new machine takes a part, and all the rest stays', async t => {
        const ring = await ringOf(t, 'North', 'South', 'West', 'East')
        const before = await homes(ring)
        await ring.add('Harbour')
        const after = await homes(ring)
        const wrong = KEYS.findIndex((_, i) => before[i] !== after[i] && after[i] !== 'Harbour')
        if (wrong >= 0) throw new Error(`“Harbour” is new, but ${KEYS[wrong]} moved from ${before[wrong]} to ${after[wrong]}. Both of them were there before, so that was for nothing.`)
        const takes = share(after, 'Harbour')
        if (takes < 8 || takes > 34) throw new Error(`The fifth machine got ${takes}% of the things. It should be about 20%.`)
      }),
      check('If a machine goes, only its things move', async t => {
        const ring = await ringOf(t, 'North', 'South', 'West', 'East')
        const before = await homes(ring)
        await ring.remove('West')
        const after = await homes(ring)
        t.assert.equal(after.includes('West'), false, 'whether anything is still with West, which is gone,')
        const wrong = KEYS.findIndex((_, i) => before[i] !== 'West' && before[i] !== after[i])
        if (wrong >= 0) throw new Error(`West is gone, but ${KEYS[wrong]} moved from ${before[wrong]} to ${after[wrong]}. It had nothing to do with West.`)
        const heirs = new Set(after.filter((_, i) => before[i] === 'West'))
        if (heirs.size < 3) throw new Error(`All that West had went to ${[...heirs].join(' and ')}. If the points are spread over the ring, all three share it.`)
      }),
      check('Two servers agree, whatever order they know', async t => {
        const [one, two] = [await homes(await ringOf(t, 'North', 'South', 'West')), await homes(await ringOf(t, 'West', 'North', 'South'))]
        const wrong = KEYS.findIndex((_, i) => one[i] !== two[i])
        if (wrong >= 0) throw new Error(`Two servers know the same three machines, but in another order. One looks for ${KEYS[wrong]} on ${one[wrong]}, and the other one on ${two[wrong]}.`)
      }),
      check('An empty ring says so', async t => {
        await t.refusal(async () => (await ringOf(t)).machineFor('umbrella 17'), 'Asking for a machine when there’s none')
      }),
    ],
    takeaway: 'On a ring, a new machine takes a little from everybody, and nothing else moves. Redis Cluster, Cassandra and many load balancers work with this idea.',
  },
  'design-together': {
    kind: 'mongo', mode: 'write', onlyOwnData: true, data: { people: PEOPLE, posts: POSTS, stations: STATIONS, photos: PHOTOS },
    story: 'The page shows ten posts, each with the name of who wrote it. For that, it asks eleven times: once for the posts, and once for each name. The people are on another machine than the posts. So the page is slow, and the machine with the people never gets a break.',
    learn: [
      'On one machine, a table for each kind of thing is a good start. Over several machines, every join is a trip through the network. So keep together what’s read together.',
      'You can put a **copy** into each document: the name of the author, right inside the post. Then one question gets the whole page.',
      'A copy has its price. When the name changes, all copies have to change as well. So copy what’s read all the time, and changes hardly ever: a name, but not a number of likes.',
      'Always keep the `_id` next to the copy. A name can belong to two people, and an id can’t.',
    ],
    example: "db.stations.updateOne(\n  { _id: 4 },\n  { $set: { name: 'Old Mill' } }\n)\ndb.photos.updateMany(\n  { 'station._id': 4 },\n  { $set: { 'station.name': 'Old Mill' } }\n)\ndb.photos.find({ 'station._id': 4 })",
    visual: film('photos', ['_id', 'title', 'station'], PHOTOS.map(d => ({ key: d._id, ...d })), 'docs')
      .step([1, 2, 3], 'Mill Lane gets a new name. The station itself is quickly changed.')
      .step([5, 6], 'But each photo has a copy of the name. `updateMany` finds them by the id of the station…', { off: [2], hot: ['station'] })
      .step([7], '…and changes the name inside. That’s the price of a copy. You pay it once in ten years.', ({ rows }) => ({ rows: renamed(rows), fresh: [1, 3], off: [2], hot: ['station'] }))
      .step([9], 'In return, a page full of photos takes one question, ten thousand times a day.', { rows: renamed(PHOTOS.filter(p => p.station._id === 4)).map(d => ({ key: d._id, ...d })) }).done(),
    task: 'Ben, who has the id 2, wants to be called `Benny`. Change his name in `people`, and in all his posts. There, a copy of it is in `author.name`. Then Benny writes post 8, with the text `Hello from Lakeside`. Save it so that it looks like the others.',
    starter: "db.people.updateOne(\n  { _id: 2 },\n  {  }\n)\n\ndb.posts.insertOne({ _id: 8, author: 2, text: 'Hello from Lakeside' })\n",
    solution: "db.people.updateOne({ _id: 2 }, { $set: { name: 'Benny' } })\ndb.posts.updateMany({ 'author._id': 2 }, { $set: { 'author.name': 'Benny' } })\ndb.posts.insertOne({ _id: 8, author: { _id: 2, name: 'Benny' }, text: 'Hello from Lakeside' })",
    verify: '({ people: db.people.find().sort({ _id: 1 }).toArray(), posts: db.posts.find().sort({ _id: 1 }).toArray() })',
    also: [{ people: [...PEOPLE, { _id: 9, name: 'Ben' }], posts: [...POSTS, { _id: 4, author: { _id: 9, name: 'Ben' }, text: 'I’m another Ben' }] }],
    hints: [
      'First the person: `db.people.updateOne({ _id: 2 }, { $set: { name: \'Benny\' } })`.',
      'Now all of his posts, with `updateMany`. Find them by `\'author._id\': 2`, and change `\'author.name\'`. Names with a dot need quotes.',
      'In the new post, `author` isn’t just a number. It’s `{ _id: 2, name: \'Benny\' }`, as in the other posts.',
    ],
    takeaway: 'Keep together what’s read together, even if that means a copy. But only copy what hardly ever changes, and always with its id.',
  },
  'design-push': {
    mode: 'write', file: either('Feeds.java', 'feeds.js'),
    story: 'An app shows what your friends have seen by the track. When you open it, it asks each of your 300 friends for their posts, puts them in order, and shows you ten. People open it forty times a day. And they post once a week.',
    learn: [
      '**Pull**: a post is written down once. Whoever opens their feed collects it from everybody they follow. Writing is cheap, and reading is expensive.',
      '**Push**: each post goes to all followers at once, into a list of their own. Writing takes longer. But reading is a single look at your own list.',
      'So ask what happens more often. Forty looks a day at 300 friends are 12,000 questions. One post a week for 200 followers is 200 writes. Here, push wins by far.',
      'The lists are only copies. So they don’t need everything: the newest ten are enough for the first page. And whoever loses a list can make it again.',
    ],
    ...lit(`
class Main {
  public static void main(String[] args) {
    Map<String, List<String>> friends = Map.of("Ann", List.of("Ben", "Cem", "Dee")); ‹1›
    Map<String, String> posts = Map.of("Ben", "Fog", "Cem", "Snow", "Dee", "Two engines"); ‹1›

    int asked = 0; ‹2›
    for (String friend : friends.get("Ann")) { ‹2›
      System.out.println("Pull: " + posts.get(friend)); ‹2›
      asked++; ‹2›
    }
    System.out.println("Ann looked " + asked + " times"); ‹2›

    List<String> annsList = new ArrayList<>(); ‹3›
    annsList.addFirst("Fog"); ‹3›
    annsList.addFirst("Snow"); ‹3›
    annsList.addFirst("Two engines"); ‹3›
    System.out.println("Push: " + annsList + ", and she looked once"); ‹4›
  }
}
`, `
const friends = { Ann: ['Ben', 'Cem', 'Dee'] } ‹1›
const posts = { Ben: 'Fog', Cem: 'Snow', Dee: 'Two engines' } ‹1›

let asked = 0 ‹2›
for (const friend of friends.Ann) { ‹2›
  console.log('Pull:', posts[friend]) ‹2›
  asked++ ‹2›
}
console.log('Ann looked', asked, 'times') ‹2›

const annsList = [] ‹3›
annsList.unshift('Fog') ‹3›
annsList.unshift('Snow') ‹3›
annsList.unshift('Two engines') ‹3›
console.log('Push:', annsList, 'and she looked once') ‹4›
`, on => watch(
      [on(1), 'Ann has three friends, and each of them has written something.', { Posts: 3, 'Ann’s list': 'none' }],
      [on(2), 'Pull: Ann opens the app, and it asks all three. It does so every time she opens it.', { answer: '3 looks, each time' }],
      [on(3), 'Push: when somebody writes, it goes to the front of Ann’s own list.', { 'Ann’s list': 'Two engines, Snow, Fog', answer: '3 writes, once' }],
      [on(4), 'Now it’s one look, however many friends she has.', { answer: '1 look, each time' }],
    )),
    task: 'Write `Feeds(follows)`. `post(author, text)` puts the text into the feed of everybody who follows the author. `feed(name)` is a list with the newest ten texts of a person, the newest one first. It’s empty for somebody who has nothing yet. Reading a feed doesn’t ask `Follows` for anything.',
    given: [file('Follows.java follows.js', `
/** Knows who follows whom. It's on another machine, so asking takes a while. */
interface Follows {
  /** Everybody who wants to see what this author writes. */
  List<String> followersOf(String author);
}
`, `
/** Knows who follows whom. It’s on another machine, so asking takes a while. This only shows what it can do. */
class Follows {
  /** Everybody who wants to see what this author writes. */
  async followersOf(author) {
    throw new Error('Whoever knows the followers needs a followersOf of their own')
  }
}

module.exports = { Follows }
`)],
    starter: code(`
class Feeds {
  private final Follows follows;

  Feeds(Follows follows) {
    this.follows = follows;
  }

  void post(String author, String text) {
  }

  List<String> feed(String name) {
    return List.of();
  }
}
`, `
class Feeds {
  #follows

  constructor(follows) {
    this.#follows = follows
  }

  async post(author, text) {
  }

  async feed(name) {
    return []
  }
}

module.exports = { Feeds }
`),
    solution: code(`
class Feeds {
  private static final int KEEP = 10;

  private final Follows follows;
  private final Map<String, List<String>> feeds = new ConcurrentHashMap<>();

  Feeds(Follows follows) {
    this.follows = follows;
  }

  void post(String author, String text) {
    for (String reader : follows.followersOf(author)) {
      // Two people may post at once. compute lets only one of them change this list at a time.
      feeds.compute(reader, (name, old) -> withNew(text, old == null ? List.of() : old));
    }
  }

  List<String> feed(String name) {
    return feeds.getOrDefault(name, List.of());
  }

  private static List<String> withNew(String text, List<String> old) {
    return Stream.concat(Stream.of(text), old.stream()).limit(KEEP).toList();
  }
}
`, `
const KEEP = 10

class Feeds {
  #follows
  #feeds = new Map() // name -> texts, the newest one first

  constructor(follows) {
    this.#follows = follows
  }

  async post(author, text) {
    for (const reader of await this.#follows.followersOf(author)) {
      this.#feeds.set(reader, [text, ...(this.#feeds.get(reader) ?? [])].slice(0, KEEP))
    }
  }

  async feed(name) {
    return [...(this.#feeds.get(name) ?? [])] // A copy, so that nobody can change ours.
  }
}

module.exports = { Feeds }
`),
    hints: [
      'Keep a map from each name to a list of texts. `post` asks for the followers once, and then goes through them.',
      'For each follower, the new text goes to the front of their list. If the list is longer than ten now, cut off the end.',
      '`feed` only looks into the map: «`feeds.getOrDefault(name, List.of())`¦`this.#feeds.get(name) ?? []`». Whoever gets the list must not be able to change yours, so give out a copy«: `List.copyOf(…)`¦: `[...list]`».',
    ],
    tests: [
      check('A post reaches everybody who follows', async t => {
        const { feeds } = await friends(t, [['Ann', 'Ben'], ['Cem', 'Ben'], ['Ann', 'Dee']])
        await feeds.post('Ben', 'Fog at Lakeside')
        await feeds.post('Dee', 'Two engines')
        t.assert.equal([await feeds.feed('Ann'), await feeds.feed('Cem')], [['Two engines', 'Fog at Lakeside'], ['Fog at Lakeside']], 'the feeds of Ann and Cem')
      }, { with: [FRIENDS] }),
      check('Nobody else sees it', async t => {
        const { feeds } = await friends(t, [['Ann', 'Ben']])
        await feeds.post('Ben', 'Fog at Lakeside')
        await feeds.post('Dee', 'Two engines')
        t.assert.equal([await feeds.feed('Dee'), await feeds.feed('Ben'), await feeds.feed('Ann')], [[], [], ['Fog at Lakeside']], 'the feeds of Dee, Ben, and Ann, who only follows Ben,')
      }, { with: [FRIENDS] }),
      check('Only the newest ten', async t => {
        const { feeds } = await friends(t, [['Ann', 'Ben']])
        for (let i = 1; i <= 13; i++) await feeds.post('Ben', `Train ${i}`)
        t.assert.equal(await feeds.feed('Ann'), Array.from({ length: 10 }, (_, i) => `Train ${13 - i}`), 'Ann’s feed, after 13 posts,')
      }, { with: [FRIENDS] }),
      check('Reading is one look', async t => {
        const { feeds, follows } = await friends(t, [['Ann', 'Ben'], ['Ann', 'Cem'], ['Ann', 'Dee']])
        for (const author of ['Ben', 'Cem', 'Dee']) await feeds.post(author, `Hello from ${author}`)
        t.assert.equal(await follows.asked(), 3, 'how often three posts asked who follows')
        for (let i = 0; i < 5; i++) await feeds.feed('Ann')
        t.assert.equal(await follows.asked(), 3, 'how often it was asked who follows, after Ann has opened her feed five times,')
      }, { with: [FRIENDS] }),
      check('Whoever gets a feed can’t break it', async t => {
        const { feeds } = await friends(t, [['Ann', 'Ben']])
        await feeds.post('Ben', 'Fog at Lakeside')
        await t.meddle(feeds, 'feed', 'Ann')
        t.assert.equal(await feeds.feed('Ann'), ['Fog at Lakeside'], 'Ann’s feed, after somebody has changed the list that they got,')
      }, { with: [FRIENDS] }),
    ],
    takeaway: 'Work that’s done while writing doesn’t have to be done at every reading. Count both, and put the work where it happens less often.',
  },
  'design-quorum': {
    mode: 'write', file: either('Votes.java', 'votes.js'),
    story: 'Three signal boxes write down which track is free, so that one of them may fail. Last night, the line to the first one was dead for an hour. Now it’s back, and says: track 2 is free. The second one says: it isn’t. Which one do you believe?',
    learn: [
      'With the same data on three machines, one of them can go, and life goes on. But whoever was away has missed something, and doesn’t know it.',
      'So write to at least **two of three**, and ask at least two of three. Then one of those you ask must have been there at the last write. That’s a **quorum**: more than half.',
      'Who has the newest? Each value has a **version**, which goes up with every write. The highest one wins.',
      'If somebody shows up with an old version, tell them the new one. That’s called **read repair**. And if only one of three answers, don’t guess. Say no.',
    ],
    ...lit(`
record Note(String value, long version) {}

class Main {
  public static void main(String[] args) {
    Note first = new Note("free", 7); ‹1›
    Note second = new Note("taken", 8); ‹1›
    Note third = null; // It doesn't answer. ‹1›

    List<Note> answers = Stream.of(first, second, third).filter(n -> n != null).toList(); ‹2›
    System.out.println(answers.size() + " of 3 answer"); ‹2›
    if (answers.size() < 2) throw new IllegalStateException("Too few"); ‹2›

    Note newest = answers.stream().max(Comparator.comparing(Note::version)).get(); ‹3›
    System.out.println("Track 2 is " + newest.value()); ‹3›
    if (first.version() < newest.version()) first = newest; ‹4›
    System.out.println("The first one knows it, too: " + first.value()); ‹4›
  }
}
`, `
let first = { value: 'free', version: 7 } ‹1›
const second = { value: 'taken', version: 8 } ‹1›
const third = null // It doesn’t answer. ‹1›

const answers = [first, second, third].filter(note => note !== null) ‹2›
console.log(answers.length, 'of 3 answer') ‹2›
if (answers.length < 2) throw new Error('Too few') ‹2›

const newest = answers.reduce((a, b) => (b.version > a.version ? b : a)) ‹3›
console.log('Track 2 is', newest.value) ‹3›
if (first.version < newest.version) first = newest ‹4›
console.log('The first one knows it, too:', first.value) ‹4›
`, on => watch(
      [on(1), 'The first box was away for a while, and still has version 7. The third one is silent.', { First: 'free, 7', Second: 'taken, 8', Third: 'no answer' }],
      [on(2), 'Two of three answer. That’s enough: at least one of them was there at the last write.', { answer: '2 of 3' }],
      [on(3), 'They disagree. Version 8 is newer than 7, so track 2 is taken.', { answer: 'taken' }],
      [on(4), 'We know that the first one is behind. So we tell it, and next time it’s right.', { First: 'taken, 8' }],
    )),
    task: 'Write `Votes(boxes)`, for three boxes. `read(key)` asks all of them. At least two have to answer, and the value with the highest version counts. Whoever has an older one gets the newest. `write(key, value)` finds out the highest version first, and then gives all boxes the value with one more. If fewer than two take it, or fewer than two answer, that’s an error. A box that’s away throws one.',
    given: [file('Box.java box.js', `
/** @param version goes up with every write. 0 means that nobody has ever written anything, and then the value is null. */
record Note(String value, long version) {}

/** One of three that keep the same data. If it's away, every call throws an error. */
interface Box {
  Note read(String key);

  /** It only takes a note that's newer than its own. Otherwise, nothing happens. */
  void write(String key, Note note);
}
`, `
/**
 * One of three that keep the same data. If it’s away, every call throws an error. This only
 * shows what it can do. A note is { value, version }. The version goes up with every write.
 * 0 means that nobody has ever written anything, and then the value is null.
 */
class Box {
  /** Gives back a note. */
  async read(key) {
    throw new Error('Every box needs a read of its own')
  }

  /** It only takes a note that’s newer than its own. Otherwise, nothing happens. */
  async write(key, note) {
    throw new Error('Every box needs a write of its own')
  }
}

module.exports = { Box }
`)],
    starter: code(`
class Votes {
  private final List<Box> boxes;

  Votes(List<Box> boxes) {
    this.boxes = boxes;
  }

  String read(String key) {
    return boxes.get(0).read(key).value();
  }

  void write(String key, String value) {
    for (Box box : boxes) {
      box.write(key, new Note(value, 1));
    }
  }
}
`, `
class Votes {
  #boxes

  constructor(boxes) {
    this.#boxes = boxes
  }

  async read(key) {
    const { value } = await this.#boxes[0].read(key)
    return value
  }

  async write(key, value) {
    for (const box of this.#boxes) await box.write(key, { value, version: 1 })
  }
}

module.exports = { Votes }
`),
    solution: code(`
class Votes {
  private final List<Box> boxes;

  Votes(List<Box> boxes) {
    this.boxes = boxes;
  }

  String read(String key) {
    Note newest = newest(key);
    if (newest.version() > 0) give(key, newest); // Whoever has it already does nothing.
    return newest.value();
  }

  void write(String key, String value) {
    int taken = give(key, new Note(value, newest(key).version() + 1));
    needMost(taken);
  }

  private Note newest(String key) {
    List<Note> answers = new ArrayList<>();
    for (Box box : boxes) {
      try {
        answers.add(box.read(key));
      } catch (RuntimeException e) {
        // This one is away.
      }
    }
    needMost(answers.size());
    return answers.stream().max(Comparator.comparing(Note::version)).get();
  }

  /** How many have taken the note. */
  private int give(String key, Note note) {
    int taken = 0;
    for (Box box : boxes) {
      try {
        box.write(key, note);
        taken++;
      } catch (RuntimeException e) {
        // This one is away.
      }
    }
    return taken;
  }

  private void needMost(int count) {
    if (count <= boxes.size() / 2) {
      throw new IllegalStateException("Only " + count + " of " + boxes.size() + " answer");
    }
  }
}
`, `
class Votes {
  #boxes

  constructor(boxes) {
    this.#boxes = boxes
  }

  async read(key) {
    const newest = await this.#newest(key)
    if (newest.version > 0) await this.#ask(box => box.write(key, newest)) // Whoever has it already does nothing.
    return newest.value
  }

  async write(key, value) {
    const { version } = await this.#newest(key)
    await this.#ask(box => box.write(key, { value, version: version + 1 }))
  }

  async #newest(key) {
    const answers = await this.#ask(box => box.read(key))
    return answers.reduce((a, b) => (b.version > a.version ? b : a))
  }

  /** Asks all boxes at once. Most of them have to answer. */
  async #ask(question) {
    const results = await Promise.allSettled(this.#boxes.map(question))
    const answers = results.filter(r => r.status === 'fulfilled').map(r => r.value)
    if (answers.length <= this.#boxes.length / 2) throw new Error(\`Only \${answers.length} of \${this.#boxes.length} answer\`)
    return answers
  }
}

module.exports = { Votes }
`),
    hints: [
      'Both methods begin in the same way: ask all three, and leave out whoever throws an error. So write one helper for that. It counts the answers, and throws an error of its own if there are fewer than two.',
      'Among the answers, look for the highest version: «`answers.stream().max(Comparator.comparing(Note::version)).get()`¦`answers.reduce((a, b) => (b.version > a.version ? b : a))`». `read` gives back its value, and writes that note to all boxes. A box that has it already does nothing.',
      '`write` gives all boxes a note with `version + 1`, and counts how many take it. «Put a `try` and a `catch` around each `box.write(…)`¦With `Promise.allSettled(this.#boxes.map(…))` you hear from each one whether it worked», so that a box that’s away doesn’t stop the others.',
    ],
    tests: [
      check('What was written can be read', async t => {
        const { votes, all } = await boxes(t)
        t.assert.equal(await votes.read('track 2'), null, 'what’s known about track 2 before anybody has written anything')
        await votes.write('track 2', 'free')
        await votes.write('track 2', 'taken')
        t.assert.equal([await votes.read('track 2'), await all[0].has('track 2'), await all[1].has('track 2'), await all[2].has('track 2')], ['taken', 'taken', 'taken', 'taken'], 'what’s known about track 2, from Votes and from each box,')
      }, { with: [BOXES] }),
      check('One of three may be away', async t => {
        for (const n of [0, 1, 2]) {
          const { votes, all } = await boxes(t)
          await votes.write('track 2', 'free')
          await all[n].away(true)
          await votes.write('track 2', 'taken')
          t.assert.equal(await votes.read('track 2'), 'taken', `what’s known about track 2 while box ${n + 1} is away`)
        }
      }, { with: [BOXES] }),
      check('Whoever was away doesn’t know better', async t => {
        for (const [n, other] of [[0, 1], [2, 0], [1, 2]]) {
          const { votes, all } = await boxes(t)
          await votes.write('track 2', 'free')
          await all[n].away(true)
          await votes.write('track 2', 'taken')
          await all[n].away(false)
          await all[other].away(true)
          t.assert.equal(await votes.read('track 2'), 'taken', `what’s known about track 2, when box ${n + 1} has missed the last write, and box ${other + 1} is away now,`)
        }
      }, { with: [BOXES] }),
      check('Whoever is behind gets told', async t => {
        const { votes, all } = await boxes(t)
        await votes.write('track 2', 'free')
        await all[0].away(true)
        await votes.write('track 2', 'taken')
        await all[0].away(false)
        await votes.read('track 2')
        t.assert.equal(await all[0].has('track 2'), 'taken', 'what box 1 has, after it came back and somebody has read,')
      }, { with: [BOXES] }),
      check('With one of three, nobody guesses', async t => {
        const { votes, all } = await boxes(t)
        await votes.write('track 2', 'free')
        await all[0].away(true)
        await all[2].away(true)
        await t.refusal(() => votes.read('track 2'), 'Reading while two of three are away')
        await t.refusal(() => votes.write('track 2', 'taken'), 'Writing while two of three are away')
      }, { with: [BOXES] }),
      check('Whatever only one box has written isn’t safe', async t => {
        const { votes, all } = await boxes(t)
        await votes.write('track 2', 'free')
        await all[0].full()
        await all[1].full()
        await t.refusal(() => votes.write('track 2', 'taken'), 'Writing while all three answer, but only one of them can still write,')
      }, { with: [BOXES] }),
      check('Two servers use the same boxes', async t => {
        const { votes, all } = await boxes(t)
        const other = await t.make('Votes', all)
        for (const value of ['free', 'taken', 'free']) await votes.write('track 2', value)
        await other.write('track 2', 'closed')
        t.assert.equal(await votes.read('track 2'), 'closed', 'what’s known about track 2, after one server has written three times and then another one once,')
      }, { with: [BOXES] }),
      check('Somebody who was away writes, too', async t => {
        const { votes, all } = await boxes(t)
        await all[0].away(true)
        await votes.write('track 2', 'free')
        await votes.write('track 2', 'taken')
        await all[0].away(false)
        await votes.write('track 2', 'closed')
        await all[1].away(true)
        t.assert.equal([await votes.read('track 2'), await all[2].has('track 2')], ['closed', 'closed'], 'what’s known about track 2, from Votes and from box 3, after three writes of which box 1 has only seen the last,')
      }, { with: [BOXES] }),
    ],
    takeaway: 'Two of three is enough, as two halves always share somebody who knows. If two people write at the very same moment, both may pick the same version. For that, real systems choose one machine that puts all writes in order.',
  },
  'design-pieces': {
    kind: 'traffic', mode: 'draw',
    story: 'Every train says where it is, several times a minute, and people watch it on a map. The database is drowning. Somebody had an idea: copies! Now there are three of them, and it’s just as slow as before.',
    learn: [
      'A copy helps with **reading**: the questions are shared. But it doesn’t help with **writing**. Every change has to be written into every copy, so all of them are as busy as the first one.',
      'Against too much writing, there are two ways. A **stronger machine** is simple, but there’s a strongest one, and it costs more than its share.',
      'Or cut the data into **pieces**: a second database, and each has half of the trains. Then each of them also gets only half of the writes. That’s **sharding**.',
      'Pieces make life harder. A question about all trains has to go to all machines, and nothing can change in two of them in one step. So do it when you need it, not before.',
    ],
    visual: evenings(undefined,
      [draw('balancer', 'server', 'server', 'server', 'database'), 'One database can do 1,500 a second. 2,000 trains report, and 2,000 people look.', { at: 40 }],
      [draw('balancer', 'server', 'server', 'server', 'database', 'copy', 'copy', 'copy'), 'Three copies share the reading. But all 2,000 reports still go to each of them, so all four are full.', { at: 40 }],
      [draw('balancer', 'server', 'server', 'server', 'database', 'database', 'database'), 'Three databases, and each has a third of the trains. A third of the writing, a third of the reading.', { at: 40 }]),
    scene: TRAINS, shop: ['server', 'database', 'copy', 'cache'],
    task: 'Get rid of the jam. And if a database breaks, its trains must not vanish from the map: at least 97 of 100 requests should still work. You have $800 a month.',
    starter: draw('balancer', 'server', 'server', 'server', 'database', 'copy', 'copy', 'copy'),
    solution: draw('balancer', 'server', 'server', 'server', 'database', 'database', 'database', 'copy', 'copy', 'copy'),
    hints: [
      'More copies don’t help here. Add databases instead, and look at how busy each of them is afterwards.',
      'Each database has a part of the trains, and nobody else has it. So each one needs a copy that can take over. Tap a copy to choose which database it copies.',
      'Three databases with one copy each cost $540. Together with three servers and the load balancer, that’s below $800.',
    ],
    tests: [fast(95, 150), working(999), breaking('database', { of: 970 }), atMost(800)],
    takeaway: 'Copies for reading, and for the day that something breaks. Pieces for writing. Most systems need the first long before the second.',
  },
}

export default { lessons, build, test }
