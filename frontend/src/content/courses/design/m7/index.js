// Module 7: remember the answer. Caches: what to keep, for how long, and when they're wrong.
import { film, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { atMost, fast, fresh, working } from '../../../../traffic/goals.js'
import { draw, evenings } from '../drawn.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

// ---- Our own classes, for the checks ----
const NOTEBOOK = file('Notebook.java notebook.js', `
/** A cache that counts, and that can break. */
class Notebook implements Cache {
  private final Map<String, String> pages = new HashMap<>();
  private boolean broken = false;

  @Override
  public String get(String key) {
    look();
    return pages.get(key);
  }

  @Override
  public void put(String key, String text) {
    look();
    if (text == null) throw new IllegalArgumentException("A cache can't remember null");
    pages.put(key, text);
  }

  void tear() {
    broken = true;
  }

  private void look() {
    if (broken) throw new IllegalStateException("The cache doesn't answer");
  }
}
`, `
/** A cache that counts, and that can break. */
class Notebook {
  #pages = new Map()
  #broken = false

  async get(key) {
    this.#look()
    return this.#pages.get(key) ?? null
  }

  async put(key, text) {
    this.#look()
    if (typeof text !== 'string') throw new TypeError('A cache can only remember text')
    this.#pages.set(key, text)
  }

  tear() {
    this.#broken = true
  }

  #look() {
    if (this.#broken) throw new Error('The cache doesn’t answer')
  }
}

module.exports = { Notebook }
`)
const CELLAR = file('CellarTimetable.java cellar-timetable.js', `
/** Knows two trains, and counts who asks. */
class CellarTimetable implements Timetable {
  private int asked = 0;
  private boolean closed = false;

  @Override
  public String platformOf(String train) {
    asked++;
    if (closed) throw new IllegalStateException("The cellar is locked");
    if (train.equals("IC 7")) return "3";
    if (train.equals("RE 12")) return "9b";
    return null;
  }

  int asked() {
    return asked;
  }

  void close(boolean closed) {
    this.closed = closed;
  }
}
`, `
/** Knows two trains, and counts who asks. */
class CellarTimetable {
  #asked = 0
  #closed = false

  async platformOf(train) {
    this.#asked++
    if (this.#closed) throw new Error('The cellar is locked')
    return { 'IC 7': '3', 'RE 12': '9b' }[train] ?? null
  }

  asked() {
    return this.#asked
  }

  close(closed) {
    this.#closed = closed
  }
}

module.exports = { CellarTimetable }
`)
const office = async t => {
  const [cache, timetable] = [await t.make('Notebook'), await t.make('CellarTimetable')]
  return { cache, timetable, lookup: await t.make('Lookup', cache, timetable) }
}

const PRICES = file('TestClock.java test-clock.js', `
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

/** A price list that counts. Somebody can be reading while a new price is written. */
class PaperList implements PriceList {
  private final Map<String, Integer> prices = new HashMap<>(Map.of("day", 900, "week", 4500));
  private int asked = 0;
  private boolean locked = false;
  private Prices reader = null;

  @Override
  public int priceOf(String ticket) {
    asked++;
    return prices.get(ticket);
  }

  @Override
  public void save(String ticket, int cents) {
    if (locked) throw new IllegalStateException("The price list is locked");
    if (reader != null) reader.priceOf(ticket);
    prices.put(ticket, cents);
  }

  int asked() {
    return asked;
  }

  void lock() {
    locked = true;
  }

  /** From now on, somebody asks for the price each time, just before the new one is written. */
  void readBy(Prices reader) {
    this.reader = reader;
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

/** A price list that counts. Somebody can be reading while a new price is written. */
class PaperList {
  #prices = new Map([['day', 900], ['week', 4500]])
  #asked = 0
  #locked = false
  #reader = null

  async priceOf(ticket) {
    this.#asked++
    return this.#prices.get(ticket)
  }

  async save(ticket, cents) {
    if (this.#locked) throw new Error('The price list is locked')
    await this.#reader?.priceOf(ticket)
    this.#prices.set(ticket, cents)
  }

  asked() {
    return this.#asked
  }

  lock() {
    this.#locked = true
  }

  /** From now on, somebody asks for the price each time, just before the new one is written. */
  readBy(reader) {
    this.#reader = reader
  }
}

module.exports = { TestClock, PaperList }
`)
const counter = async t => {
  const [list, clock] = [await t.make('PaperList'), await t.make('TestClock')]
  return { list, clock, prices: await t.make('Prices', list, clock) }
}

const HALL = file('Hall.java hall.js', `
/** The computer that knows all trains. It needs a while, and counts how often it was asked. */
class Hall implements Trains {
  private final AtomicInteger asked = new AtomicInteger();
  private final int millis;
  private volatile boolean down = false;

  Hall(int millis) {
    this.millis = millis;
  }

  @Override
  public String leavingFrom(String station) {
    int n = asked.incrementAndGet();
    try {
      Thread.sleep(millis);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
    if (down) throw new IllegalStateException("The computer is down");
    return station + ", list " + n;
  }

  int asked() {
    return asked.get();
  }

  void down(boolean down) {
    this.down = down;
  }
}
`, `
const pause = ms => new Promise(done => { setTimeout(done, ms) })

/** The computer that knows all trains. It needs a while, and counts how often it was asked. */
class Hall {
  #asked = 0
  #down = false
  #ms

  constructor(ms) {
    this.#ms = ms
  }

  async leavingFrom(station) {
    const n = ++this.#asked
    await pause(this.#ms)
    if (this.#down) throw new Error('The computer is down')
    return \`\${station}, list \${n}\`
  }

  asked() {
    return this.#asked
  }

  down(down) {
    this.#down = down
  }
}

module.exports = { Hall }
`)
/** Boards in front of a computer that takes this long. */
const boards = async ({ make }, ms = 20) => { const hall = await make('Hall', ms); return { hall, boards: await make('Boards', hall) } }

/** A ranking with these players in it. */
const ranking = async (t, players = {}) => {
  const all = await t.make('Ranking', await t.redis.client())
  for (const [name, points] of Object.entries(players)) await all.add(name, points)
  return all
}
/** Each trip has a page with its platform and its delay. 3 million of them, each with 2 kB. */
const TRIPS = {
  people: 4000, distance: 40,
  asks: [{ id: 'look', name: 'Look up a trip', share: 0.96, reads: 1 }, { id: 'report', name: 'Report a delay', share: 0.04, writes: 1, changes: true }],
  things: { count: 3e6, skew: 0.8, kb: 2 },
}
const CROWD = { Ann: 40, Ben: 70, Cem: 20, Dee: 90, Eva: 55 }

const lessons = {
  'design-cache': {
    mode: 'write', file: either('Lookup.java', 'lookup.js'),
    story: 'The timetable lives on an old computer in the cellar. “Which platform for the IC 7?” takes it two seconds, and 400 people ask the same thing within one hour. It climbs the stairs 400 times with the same answer.',
    learn: [
      'A **cache** sits in front of something slow and remembers its answers. Look there first. If it’s there, that’s a **hit**. If not, ask the slow one, and write the answer down for the next person.',
      'This way of doing it is called **cache-aside**: the cache knows nothing about the timetable. Your code asks both.',
      '“There’s no such train” is an answer too. If you don’t write it down, everybody who asks for it goes all the way to the cellar.',
      'The cache is only there to be fast. If it breaks, everything still has to work, just slower. So never let its error reach the people.',
    ],
    ...lit(`
class Dictionary {
  private final Map<String, String> known = new HashMap<>(); ‹1›
  private int walks = 0;

  String translate(String word) {
    String answer = known.get(word); ‹2,4›
    if (answer == null) { ‹2,4›
      answer = walkToTheLibrary(word); ‹3›
      known.put(word, answer); ‹3›
    }
    return answer; ‹4›
  }

  private String walkToTheLibrary(String word) {
    walks++; ‹3›
    return word.equals("comboio") ? "train" : "ticket"; ‹3›
  }

  int walks() {
    return walks;
  }
}

class Main {
  public static void main(String[] args) {
    Dictionary dictionary = new Dictionary(); ‹1›
    System.out.println(dictionary.translate("comboio")); ‹2,3›
    System.out.println(dictionary.translate("comboio")); ‹4›
    System.out.println(dictionary.translate("bilhete")); ‹5›
    System.out.println("Walks: " + dictionary.walks()); ‹5›
  }
}
`, `
class Dictionary {
  #known = new Map() ‹1›
  #walks = 0

  translate(word) {
    let answer = this.#known.get(word) ‹2,4›
    if (answer === undefined) { ‹2,4›
      answer = this.#walkToTheLibrary(word) ‹3›
      this.#known.set(word, answer) ‹3›
    }
    return answer ‹4›
  }

  #walkToTheLibrary(word) {
    this.#walks++ ‹3›
    return word === 'comboio' ? 'train' : 'ticket' ‹3›
  }

  walks() {
    return this.#walks
  }
}

const dictionary = new Dictionary() ‹1›
console.log(dictionary.translate('comboio')) ‹2,3›
console.log(dictionary.translate('comboio')) ‹4›
console.log(dictionary.translate('bilhete')) ‹5›
console.log(\`Walks: \${dictionary.walks()}\`) ‹5›
`, on => watch(
      [on(1), 'The library is far away. So we keep a small list at home of the words we’ve looked up.', { 'At home': 'nothing', Walks: 0 }],
      [on(2), 'What does “comboio” mean? We look at home first, but it’s not there. That’s a miss.', { 'Looking for': 'comboio' }],
      [on(3), 'So we walk to the library. And we write the answer down before we give it back.', { 'At home': 'comboio = train', Walks: 1 }],
      [on(4), 'Somebody asks again. This time it’s at home, so nobody has to walk. That’s a hit.', { answer: 'train' }],
      [on(5), 'A new word needs one more walk. Three questions, two walks.', { 'Looking for': 'bilhete', 'At home': 'both words', Walks: 2, answer: 'ticket' }],
    )),
    task: 'Write `platformOf(train)` in `Lookup`. It looks in the `Cache` first, and only asks the slow `Timetable` if nothing is there. Both give back `null` if they know nothing. A train that doesn’t exist should also be asked for only once. And if the cache throws an error, people still get their answer.',
    given: [file('Cache.java cache.js', `
/** Remembers texts. Several servers can share one. */
interface Cache {
  /** What it knows under this key, or null. */
  String get(String key);

  /** Only takes texts, so it can't remember null. */
  void put(String key, String text);
}

/** The old computer in the cellar. It takes two seconds. */
interface Timetable {
  /** Where a train leaves from, like "3" or "9b". Null if there's no such train. */
  String platformOf(String train);
}
`, `
/** Remembers texts. Several servers can share one. This only shows what every cache can do. */
class Cache {
  /** What it knows under this key, or null. */
  async get(key) {
    throw new Error('Every cache needs a get of its own')
  }

  /** Only takes texts, so it can’t remember null. */
  async put(key, text) {
    throw new Error('Every cache needs a put of its own')
  }
}

/** The old computer in the cellar. It takes two seconds. */
class Timetable {
  /** Where a train leaves from, like '3' or '9b'. Null if there’s no such train. */
  async platformOf(train) {
    throw new Error('Every timetable needs a platformOf of its own')
  }
}

module.exports = { Cache, Timetable }
`)],
    starter: code(`
class Lookup {
  private final Cache cache;
  private final Timetable timetable;

  Lookup(Cache cache, Timetable timetable) {
    this.cache = cache;
    this.timetable = timetable;
  }

  String platformOf(String train) {
    return timetable.platformOf(train);
  }
}
`, `
class Lookup {
  #cache
  #timetable

  constructor(cache, timetable) {
    this.#cache = cache
    this.#timetable = timetable
  }

  async platformOf(train) {
    return this.#timetable.platformOf(train)
  }
}

module.exports = { Lookup }
`),
    solution: code(`
class Lookup {
  /** Stands for "there's no such train", as a cache can't remember null. */
  private static final String NO_TRAIN = "-";

  private final Cache cache;
  private final Timetable timetable;

  Lookup(Cache cache, Timetable timetable) {
    this.cache = cache;
    this.timetable = timetable;
  }

  String platformOf(String train) {
    String known = remembered(train);
    if (known != null) {
      return known.equals(NO_TRAIN) ? null : known;
    }
    String platform = timetable.platformOf(train);
    remember(train, platform == null ? NO_TRAIN : platform);
    return platform;
  }

  private String remembered(String train) {
    try {
      return cache.get(train);
    } catch (RuntimeException e) {
      return null; // A broken cache knows nothing.
    }
  }

  private void remember(String train, String text) {
    try {
      cache.put(train, text);
    } catch (RuntimeException e) {
      // Then the next one has to ask the timetable, too.
    }
  }
}
`, `
/** Stands for “there’s no such train”, as a cache can’t remember null. */
const NO_TRAIN = '-'

class Lookup {
  #cache
  #timetable

  constructor(cache, timetable) {
    this.#cache = cache
    this.#timetable = timetable
  }

  async platformOf(train) {
    const known = await this.#remembered(train)
    if (known !== null) return known === NO_TRAIN ? null : known
    const platform = await this.#timetable.platformOf(train)
    await this.#remember(train, platform ?? NO_TRAIN)
    return platform
  }

  async #remembered(train) {
    try {
      return await this.#cache.get(train)
    } catch {
      return null // A broken cache knows nothing.
    }
  }

  async #remember(train, text) {
    try {
      await this.#cache.put(train, text)
    } catch {
      // Then the next one has to ask the timetable, too.
    }
  }
}

module.exports = { Lookup }
`),
    hints: [
      'Three steps: `cache.get(train)`. If that gives you something, you’re done. If not, ask the timetable, then `cache.put(…)`, then give the answer back.',
      'The cache can’t remember `null`. So pick a text that can never be a platform, like `"-"`, and store that for trains that don’t exist. When you read it, turn it back into `null`.',
      'Put `try` and `catch` around `cache.get`, and another pair around `cache.put`. But not around the timetable: if that one is down, people have to hear about it. «Two small private methods keep this tidy¦Write `return await` inside the `try`, or the error slips past the `catch`».',
    ],
    tests: [
      check('It gives the right platform', async t => {
        const { lookup } = await office(t)
        t.assert.equal([await lookup.platformOf('IC 7'), await lookup.platformOf('RE 12'), await lookup.platformOf('Ghost 1') ?? null], ['3', '9b', null], 'the platforms of IC 7, RE 12 and a train that doesn’t exist,')
      }, { with: [NOTEBOOK, CELLAR] }),
      check('The second person gets it from the cache', async t => {
        const { lookup, timetable } = await office(t)
        for (const train of ['IC 7', 'IC 7', 'RE 12', 'IC 7']) await lookup.platformOf(train)
        t.assert.equal([await lookup.platformOf('IC 7'), await timetable.asked()], ['3', 2], 'the platform, and how often the cellar was asked for five questions about two trains,')
      }, { with: [NOTEBOOK, CELLAR] }),
      check('A train that doesn’t exist is only asked for once', async t => {
        const { lookup, timetable } = await office(t)
        for (let i = 0; i < 3; i++) t.assert.equal(await lookup.platformOf('Ghost 1') ?? null, null, 'the platform of a train that doesn’t exist')
        t.assert.equal(await timetable.asked(), 1, 'how often the cellar was asked for a train that doesn’t exist')
      }, { with: [NOTEBOOK, CELLAR] }),
      check('A second server uses the same cache', async t => {
        const { cache, lookup } = await office(t)
        await lookup.platformOf('IC 7')
        await lookup.platformOf('Ghost 1')
        const other = await t.make('CellarTimetable')
        const second = await t.make('Lookup', cache, other)
        t.assert.equal([await second.platformOf('IC 7'), await second.platformOf('Ghost 1') ?? null, await other.asked()], ['3', null, 0], 'two platforms that the first server has looked up, and how often the second one went to the cellar,')
      }, { with: [NOTEBOOK, CELLAR] }),
      check('It works without the cache, too', async t => {
        const { cache, lookup, timetable } = await office(t)
        await cache.tear()
        t.assert.equal([await lookup.platformOf('IC 7'), await lookup.platformOf('RE 12'), await timetable.asked()], ['3', '9b', 2], 'two platforms while the cache is broken, and how often the cellar was asked,')
      }, { with: [NOTEBOOK, CELLAR] }),
      check('If the cellar is locked, people hear about it', async t => {
        const { lookup, timetable } = await office(t)
        await timetable.close(true)
        await t.refusal(() => lookup.platformOf('IC 7'), 'Asking while the cellar is locked')
        t.assert.equal(await timetable.asked(), 1, 'how often the locked cellar was asked')
        await timetable.close(false)
        t.assert.equal(await lookup.platformOf('IC 7'), '3', 'the platform, once the cellar is open again,')
      }, { with: [NOTEBOOK, CELLAR] }),
    ],
    takeaway: 'Look there first, and write down what you had to fetch, also “there’s nothing”. If the cache is gone, everything still works.',
  },

  'design-ttl': {
    mode: 'write', file: either('Prices.java', 'prices.js'),
    story: 'The week ticket got cheaper this morning. The website still shows the old price, and it did so for three days last time. “It’s in the cache”, they say. Which means: nobody knows until when.',
    learn: [
      'Whatever you remember can be out of date. So for everything in a cache, somebody has to decide: how old may it be? That time is the **TTL**, the “time to live”.',
      'It depends on what it is. A platform may be ten seconds old. A price, a minute. The name of a station, a day. And the number of free seats isn’t remembered at all when somebody is about to pay.',
      'When you change something yourself, don’t wait for the time to run out. Throw the old answer away, and the next person fetches the new one.',
      '**Write first, then forget.** The other way round, somebody can come in between. They miss, fetch the old price, and put it right back in the cache.',
    ],
    ...lit(`
class WeatherNote {
  private String note = null; ‹1›
  private int written = 0; ‹1›

  /** What we say about the weather. We only go to the window every 30 minutes. */
  String ask(int minute, String outside) {
    if (note == null || minute - written >= 30) { ‹2,3,4›
      note = outside; ‹2,4›
      written = minute; ‹2,4›
    }
    return note;
  }

  void forget() { ‹5›
    note = null; ‹5›
  }
}

class Main {
  public static void main(String[] args) {
    WeatherNote weather = new WeatherNote(); ‹1›
    System.out.println(weather.ask(0, "sun")); ‹2›
    System.out.println(weather.ask(10, "rain")); ‹3›
    System.out.println(weather.ask(35, "rain")); ‹4›
    weather.forget(); ‹5›
    System.out.println(weather.ask(36, "snow")); ‹5›
  }
}
`, `
class WeatherNote {
  #note = null ‹1›
  #written = 0 ‹1›

  /** What we say about the weather. We only go to the window every 30 minutes. */
  ask(minute, outside) {
    if (this.#note === null || minute - this.#written >= 30) { ‹2,3,4›
      this.#note = outside ‹2,4›
      this.#written = minute ‹2,4›
    }
    return this.#note
  }

  forget() { ‹5›
    this.#note = null ‹5›
  }
}

const weather = new WeatherNote() ‹1›
console.log(weather.ask(0, 'sun')) ‹2›
console.log(weather.ask(10, 'rain')) ‹3›
console.log(weather.ask(35, 'rain')) ‹4›
weather.forget() ‹5›
console.log(weather.ask(36, 'snow')) ‹5›
`, on => watch(
      [on(1), 'We write down what the weather is like, and when we looked.', { Note: 'nothing', Written: '-' }],
      [on(2), 'Nothing is written down yet, so we go to the window.', { Note: 'sun', Written: 'minute 0', Outside: 'sun', answer: 'sun' }],
      [on(3), 'Ten minutes later it rains. But the note isn’t old enough, so we still say “sun”.', { Outside: 'rain', answer: 'sun' }],
      [on(4), 'After 35 minutes the note is too old. We look again, and now it’s right.', { Note: 'rain', Written: 'minute 35', answer: 'rain' }],
      [on(5), 'If we know that something changed, we throw the note away. Then nobody hears old news.', { Note: 'snow', Written: 'minute 36', Outside: 'snow', answer: 'snow' }],
    )),
    task: 'Write `Prices`. `priceOf(ticket)` remembers what the `PriceList` said, and never gives out a price that it fetched more than 60 seconds ago. `change(ticket, cents)` saves a new price in the list, and from then on everybody gets that one, even if somebody asks while it’s being saved.',
    given: [file('PriceList.java price-list.js', `
/** The real prices, far away in a database. */
interface PriceList {
  /** In cents. */
  int priceOf(String ticket);

  void save(String ticket, int cents);
}

interface Clock {
  /** In seconds. */
  long now();
}
`, `
/** The real prices, far away in a database. This only shows what every price list can do. */
class PriceList {
  /** In cents. */
  async priceOf(ticket) {
    throw new Error('Every price list needs a priceOf of its own')
  }

  async save(ticket, cents) {
    throw new Error('Every price list needs a save of its own')
  }
}

class Clock {
  /** In seconds. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

module.exports = { PriceList, Clock }
`)],
    starter: code(`
class Prices {
  private final PriceList list;
  private final Clock clock;
  private final Map<String, Integer> known = new HashMap<>();

  Prices(PriceList list, Clock clock) {
    this.list = list;
    this.clock = clock;
  }

  int priceOf(String ticket) {
    if (!known.containsKey(ticket)) {
      known.put(ticket, list.priceOf(ticket));
    }
    return known.get(ticket);
  }

  void change(String ticket, int cents) {
    list.save(ticket, cents);
  }
}
`, `
class Prices {
  #list
  #clock
  #known = new Map()

  constructor(list, clock) {
    this.#list = list
    this.#clock = clock
  }

  async priceOf(ticket) {
    if (!this.#known.has(ticket)) this.#known.set(ticket, await this.#list.priceOf(ticket))
    return this.#known.get(ticket)
  }

  async change(ticket, cents) {
    await this.#list.save(ticket, cents)
  }
}

module.exports = { Prices }
`),
    solution: code(`
class Prices {
  private static final long KEEP = 60;

  private record Known(int cents, long since) {}

  private final PriceList list;
  private final Clock clock;
  private final Map<String, Known> known = new ConcurrentHashMap<>();

  Prices(PriceList list, Clock clock) {
    this.list = list;
    this.clock = clock;
  }

  int priceOf(String ticket) {
    Known old = known.get(ticket);
    if (old != null && clock.now() - old.since() < KEEP) {
      return old.cents();
    }
    long now = clock.now();
    int cents = list.priceOf(ticket);
    known.put(ticket, new Known(cents, now));
    return cents;
  }

  /** Writes first, then forgets. The other way round, somebody could bring the old price back. */
  void change(String ticket, int cents) {
    list.save(ticket, cents);
    known.remove(ticket);
  }
}
`, `
const KEEP = 60

class Prices {
  #list
  #clock
  #known = new Map() // ticket -> { cents, since }

  constructor(list, clock) {
    this.#list = list
    this.#clock = clock
  }

  async priceOf(ticket) {
    const old = this.#known.get(ticket)
    if (old && this.#clock.now() - old.since < KEEP) return old.cents
    const since = this.#clock.now()
    const cents = await this.#list.priceOf(ticket)
    this.#known.set(ticket, { cents, since })
    return cents
  }

  /** Writes first, then forgets. The other way round, somebody could bring the old price back. */
  async change(ticket, cents) {
    await this.#list.save(ticket, cents)
    this.#known.delete(ticket)
  }
}

module.exports = { Prices }
`),
    hints: [
      'Remember two things for each ticket: the price, and when you fetched it. «A small `record Known(int cents, long since) {}` holds both¦An object `{ cents, since }` holds both».',
      'In `priceOf`: if there’s something, and `now - since` is less than 60, give it back. Otherwise ask the list, and write down the new price with the time.',
      '`change` has two lines: save the new price in the list, then «`known.remove(ticket)`¦`this.#known.delete(ticket)`». In this order.',
    ],
    tests: [
      check('It only asks once in a minute', async t => {
        const { prices, list, clock } = await counter(t)
        const heard = []
        for (const seconds of [0, 30, 29]) { await clock.forward(seconds); heard.push(await prices.priceOf('day')) }
        t.assert.equal([heard, await prices.priceOf('week'), await list.asked()], [[900, 900, 900], 4500, 2], 'three prices for the day ticket within 59 seconds, one for the week ticket, and how often the list was asked,')
      }, { with: [PRICES] }),
      check('After a minute, it asks again', async t => {
        const { prices, list, clock } = await counter(t)
        await prices.priceOf('day')
        await list.save('day', 950) // somebody else did that, past our cache
        await clock.forward(30)
        t.assert.equal(await prices.priceOf('day'), 900, 'the price after 30 seconds, when somebody else has changed it,')
        await clock.forward(31)
        t.assert.equal(await prices.priceOf('day'), 950, 'the price after 61 seconds, when somebody else has changed it,')
        await list.save('day', 990)
        await clock.forward(59)
        t.assert.equal(await prices.priceOf('day'), 950, 'the price 59 seconds after it was fetched again')
        await clock.forward(2)
        t.assert.equal(await prices.priceOf('day'), 990, 'the price 61 seconds after it was fetched again')
      }, { with: [PRICES] }),
      check('Our own changes show at once', async t => {
        const { prices, list } = await counter(t)
        await prices.priceOf('day')
        await prices.priceOf('week')
        await prices.change('week', 3900)
        t.assert.equal([await prices.priceOf('week'), await list.priceOf('week')], [3900, 3900], 'the new price of the week ticket, from Prices and from the list itself,')
        const before = await list.asked()
        t.assert.equal([await prices.priceOf('day'), await list.asked() - before], [900, 0], 'the price of the day ticket, which nobody has changed, and how often the list was asked for it,')
      }, { with: [PRICES] }),
      check('Somebody asks while the new price is being saved', async t => {
        const { prices, list } = await counter(t)
        await list.readBy(prices)
        await prices.change('week', 3900)
        const heard = await prices.priceOf('week')
        if (heard === 4500) throw new Error('Somebody asked just before the new price was written, and now everybody gets the old one again. Write first, then forget.')
        t.assert.equal(heard, 3900, 'the price after the change')
      }, { with: [PRICES] }),
      check('If saving fails, the old price stays', async t => {
        const { prices, list } = await counter(t)
        await prices.priceOf('day')
        await list.lock()
        await t.refusal(() => prices.change('day', 100), 'A change while the list is locked')
        t.assert.equal(await prices.priceOf('day'), 900, 'the price, after a change that failed,')
      }, { with: [PRICES] }),
    ],
    takeaway: 'Decide how old an answer may be. When you change something, write first and then forget. Somebody who fetched the old price just before can still remember it a moment later, and the time limit catches that.',
  },

  'design-stampede': {
    mode: 'write', file: either('Boards.java', 'boards.js'),
    story: 'The departures of the main station are remembered for a minute. At 8:00:00, the minute is over, and in that same second 3,000 people look. All of them find nothing, and all of them ask the big computer. It falls over, at rush hour.',
    learn: [
      'When a popular answer runs out, everybody misses it at once. All of them ask the slow one for the same thing. That’s a **cache stampede**.',
      'The way out: the first one goes, and all others wait for that answer. One question instead of 3,000.',
      '«`computeIfAbsent` of a `ConcurrentHashMap` does just that. It calls your function only once for each key, and whoever wants the same key waits until it’s done¦Remember the **promise**, not the answer. It’s there at once, long before the answer is. Everybody who comes later waits for the same promise».',
      'Look out for errors. «If your function throws, `computeIfAbsent` remembers nothing, so the next one tries again¦A promise that failed is in the map as well. Take it out, or everybody gets that old error for ever».',
    ],
    ...lit(`
class Kitchen {
  private final Map<String, String> pots = new ConcurrentHashMap<>(); ‹1›

  String soup(String kind) {
    return pots.computeIfAbsent(kind, k -> cook(k)); ‹2,3›
  }

  private String cook(String kind) {
    System.out.println("Cooking " + kind + " soup"); ‹2›
    return "a bowl of " + kind + " soup"; ‹2›
  }

  void potIsEmpty(String kind) {
    pots.remove(kind); ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    Kitchen kitchen = new Kitchen(); ‹1›
    System.out.println("Ann: " + kitchen.soup("bean")); ‹2›
    System.out.println("Ben: " + kitchen.soup("bean")); ‹3›
    kitchen.potIsEmpty("bean"); ‹4›
    System.out.println("Cem: " + kitchen.soup("bean")); ‹5›
  }
}
`, `
class Kitchen {
  #pots = new Map() ‹1›

  soup(kind) {
    if (!this.#pots.has(kind)) this.#pots.set(kind, this.#cook(kind)) ‹2,3›
    return this.#pots.get(kind) ‹3›
  }

  async #cook(kind) {
    console.log(\`Cooking \${kind} soup\`) ‹2›
    await new Promise(done => setTimeout(done, 20)) ‹2›
    return \`a bowl of \${kind} soup\`
  }

  potIsEmpty(kind) {
    this.#pots.delete(kind) ‹4›
  }
}

async function main() {
  const kitchen = new Kitchen() ‹1›
  const ann = kitchen.soup('bean') ‹2›
  const ben = kitchen.soup('bean') ‹3›
  console.log('Ann:', await ann) ‹3›
  console.log('Ben:', await ben) ‹3›
  kitchen.potIsEmpty('bean') ‹4›
  console.log('Cem:', await kitchen.soup('bean')) ‹5›
}
main()
`, on => watch(
      [on(1), 'A kitchen with no soup yet.', { Pots: 'none', Cooked: 0 }],
      [on(2), 'Ann wants bean soup. There’s none, so the cook starts.', { Pots: 'bean, on the stove', Cooked: 1 }],
      [on(3), 'Ben wants the same. He doesn’t start a second pot. He gets his from Ann’s.', { Pots: 'bean', answer: 'one pot for two' }],
      [on(4), 'The pot is empty, so it goes.', { Pots: 'none', answer: undefined }],
      [on(5), 'Cem comes later, and for him the cook starts again.', { Pots: 'bean', Cooked: 2, answer: 'two pots for three' }],
    )),
    task: 'Write `Boards`. `board(station)` gives back what `Trains` says is `leavingFrom` that station, and remembers it. Even if many ask at the same moment, `Trains` is asked only once. `forget(station)` throws one answer away. People at different stations don’t wait for each other, and an error isn’t remembered.',
    given: [file('Trains.java trains.js', `
/** The big computer that knows every train. It needs a while for each answer. */
interface Trains {
  String leavingFrom(String station);
}
`, `
/** The big computer that knows every train. This only shows what it can do. */
class Trains {
  async leavingFrom(station) {
    throw new Error('Everybody who knows the trains needs a leavingFrom of their own')
  }
}

module.exports = { Trains }
`)],
    starter: code(`
class Boards {
  private final Trains trains;
  private final Map<String, String> known = new HashMap<>();

  Boards(Trains trains) {
    this.trains = trains;
  }

  String board(String station) {
    if (!known.containsKey(station)) {
      known.put(station, trains.leavingFrom(station));
    }
    return known.get(station);
  }

  void forget(String station) {
    known.remove(station);
  }
}
`, `
class Boards {
  #trains
  #known = new Map()

  constructor(trains) {
    this.#trains = trains
  }

  async board(station) {
    if (!this.#known.has(station)) {
      const answer = await this.#trains.leavingFrom(station)
      this.#known.set(station, answer)
    }
    return this.#known.get(station)
  }

  forget(station) {
    this.#known.delete(station)
  }
}

module.exports = { Boards }
`),
    solution: code(`
class Boards {
  private final Trains trains;
  private final Map<String, String> known = new ConcurrentHashMap<>();

  Boards(Trains trains) {
    this.trains = trains;
  }

  /** The first one asks. Whoever wants the same station meanwhile waits for that answer. */
  String board(String station) {
    return known.computeIfAbsent(station, trains::leavingFrom);
  }

  void forget(String station) {
    known.remove(station);
  }
}
`, `
class Boards {
  #trains
  #known = new Map() // station -> the promise of an answer

  constructor(trains) {
    this.#trains = trains
  }

  /** The first one asks. Whoever wants the same station meanwhile waits for that answer. */
  board(station) {
    if (!this.#known.has(station)) this.#known.set(station, this.#ask(station))
    return this.#known.get(station)
  }

  async #ask(station) {
    try {
      return await this.#trains.leavingFrom(station)
    } catch (error) {
      this.#known.delete(station) // The next one may have more luck.
      throw error
    }
  }

  forget(station) {
    this.#known.delete(station)
  }
}

module.exports = { Boards }
`),
    hints: [
      'Look at the moment in between: the first one has asked, but the answer isn’t there yet. Everybody who comes now still finds nothing in the map.',
      '«A `ConcurrentHashMap` has a method that looks, asks and writes in one go: `computeIfAbsent(station, …)`. `synchronized` would work for one station, but it also lets everybody else wait¦Put the promise into the map at once, without `await` in front of it. Then the second one finds it, and waits for the same answer».',
      '«`return known.computeIfAbsent(station, trains::leavingFrom);` is the whole method¦When the promise fails, take it out of the map again. A small `async` method with `try` and `catch` does that, and then throws the error on».',
    ],
    tests: [
      check('It remembers each station', async t => {
        const { boards: all, hall } = await boards(t)
        t.assert.equal([await all.board('North'), await all.board('South'), await all.board('North'), await hall.asked()], ['North, list 1', 'South, list 2', 'North, list 1', 2], 'the boards for North, South and North again, and how often the computer was asked,')
      }, { with: [HALL] }),
      check('Two look at the same moment', t => t.together({
        start: x => boards(x),
        callers: [['Ann', x => x.boards.board('North')], ['Ben', x => x.boards.board('North')]],
        judge: async (results, { hall }) => {
          if (await hall.asked() !== 1) return `Two people wanted the same board, and the computer was asked ${await hall.asked()} times.`
          if (results.some(r => r.value !== 'North, list 1')) return 'Both should get the same board, but somebody got something else.'
        },
      }), { with: [HALL] }),
      check('Nobody waits for another station', t => t.together({
        start: x => boards(x, 300),
        callers: [['Ann', x => x.boards.board('North')], ['Ben', x => x.boards.board('South')]],
        judge: (results, x) => (results[0].value?.startsWith('North') && results[1].value?.startsWith('South') ? null : 'Each of them should get the board of their own station.'),
      }), { with: [HALL] }),
      check('What’s forgotten is asked for again', async t => {
        const { boards: all, hall } = await boards(t)
        await all.board('North')
        await all.board('South')
        await all.forget('North')
        t.assert.equal([await all.board('North'), await all.board('South'), await hall.asked()], ['North, list 3', 'South, list 2', 3], 'the boards after North was forgotten, and how often the computer was asked,')
      }, { with: [HALL] }),
      check('An error isn’t remembered', async t => {
        const { boards: all, hall } = await boards(t)
        await hall.down(true)
        await t.refusal(() => all.board('North'), 'Asking while the computer is down')
        await hall.down(false)
        t.assert.equal(await all.board('North'), 'North, list 2', 'the board, once the computer is back,')
      }, { with: [HALL] }),
    ],
    takeaway: 'When everybody misses at once, let one ask and the others wait for that answer. Each key for itself, and never remember an error.',
  },

  'design-sorted-set': {
    mode: 'write', file: either('Ranking.java', 'ranking.js'),
    story: 'A game with a million players shows the ten best. For that, the database sorts all the million, each time somebody looks. And “which place am I?” takes even longer: it counts everybody who’s better.',
    learn: [
      '**Redis** is a small, very fast database that keeps everything in memory. It answers within a millisecond, and all your servers can share it. That’s why most caches are a Redis.',
      'Every value has a key, like `ranking`. And there are different kinds of values: texts, lists, sets, and the **sorted set**. In that one, each member has a score, and Redis always keeps them in order.',
      'Because the order is there already, the first ten or somebody’s place cost next to nothing, even with a million players. «`reverseRange` and `reverseRank` count from the best one, and begin with 0¦`zRange` with `REV: true` and `zRevRank` count from the best one, and begin with 0».',
      'Redis does one command after the other. So «`incrementScore`¦`zIncrBy`» can’t lose any points, however many servers add some at the same moment. Reading first and then writing could.',
    ],
    ...lit(`
@Component
class Harvest implements CommandLineRunner {
  private final StringRedisTemplate redis; ‹1›

  Harvest(StringRedisTemplate redis) { ‹1›
    this.redis = redis; ‹1›
  }

  @Override
  public void run(String... args) {
    ZSetOperations<String, String> villages = redis.opsForZSet(); ‹1›
    villages.incrementScore("apples", "Hill", 300); ‹2›
    villages.incrementScore("apples", "Lake", 500); ‹2›
    villages.incrementScore("apples", "Mill", 150); ‹2›
    double hill = villages.incrementScore("apples", "Hill", 250); ‹3›
    System.out.println("Hill now has " + hill); ‹3›
    System.out.println(villages.reverseRange("apples", 0, 1)); ‹4›
    System.out.println(villages.reverseRank("apples", "Mill")); ‹5›
    System.out.println(villages.reverseRank("apples", "Moon")); ‹6›
  }
}
`, `
const { createClient } = require('redis')

async function main() {
  const redis = await createClient().connect() ‹1›
  await redis.zIncrBy('apples', 300, 'Hill') ‹2›
  await redis.zIncrBy('apples', 500, 'Lake') ‹2›
  await redis.zIncrBy('apples', 150, 'Mill') ‹2›
  const hill = await redis.zIncrBy('apples', 250, 'Hill') ‹3›
  console.log(\`Hill now has \${hill}\`) ‹3›
  console.log(await redis.zRange('apples', 0, 1, { REV: true })) ‹4›
  console.log(await redis.zRevRank('apples', 'Mill')) ‹5›
  console.log(await redis.zRevRank('apples', 'Moon')) ‹6›
  await redis.close()
}
main()
`, on => film('apples', ['village', 'kilos'], [])
      .step(on(1), 'Your program talks to Redis through a client. The sorted set doesn’t have to be made first.')
      .step(on(2), 'Three villages bring apples. Whoever isn’t there yet starts at 0. The set is always in order.', { rows: [{ key: 'Lake', village: 'Lake', kilos: 500 }, { key: 'Hill', village: 'Hill', kilos: 300 }, { key: 'Mill', village: 'Mill', kilos: 150 }] })
      .step(on(3), 'Hill brings 250 more. Redis adds them, and moves Hill to the front. The answer is the new score.', { rows: [{ key: 'Hill', village: 'Hill', kilos: 550 }, { key: 'Lake', village: 'Lake', kilos: 500 }, { key: 'Mill', village: 'Mill', kilos: 150 }] })
      .step(on(4), 'The two best, from number 0 to number 1. Nothing has to be sorted for that.', ({ rows }) => ({ off: rows.slice(2).map(r => r.key) }))
      .step(on(5), 'Mill is number 2 when you count from 0. So it’s in third place.', ({ rows }) => ({ off: rows.slice(0, 2).map(r => r.key) }))
      .step(on(6), 'Nobody has seen any apples from the Moon. So there’s no number, and you get null.', ({ rows }) => ({ off: rows.map(r => r.key) }))
      .done()),
    task: 'Write a `Ranking` that keeps the players in a Redis sorted set called `ranking`. `add(name, points)` gives a player more points. `top(n)` is a list of the `n` best names, the best one first. `placeOf(name)` is 1 for the best one, and `null` for somebody who isn’t in there. `around(name)` gives the player with their neighbours: the one above, the player, and the one below.',
    starter: code(`
class Ranking {
  private static final String KEY = "ranking";

  private final StringRedisTemplate redis;

  Ranking(StringRedisTemplate redis) {
    this.redis = redis;
  }

  void add(String name, int points) {
  }

  List<String> top(int n) {
    return List.of();
  }

  Long placeOf(String name) {
    return null;
  }

  List<String> around(String name) {
    return List.of();
  }
}
`, `
const KEY = 'ranking'

class Ranking {
  #redis

  /** @param redis a client that is connected already */
  constructor(redis) {
    this.#redis = redis
  }

  async add(name, points) {
  }

  async top(n) {
    return []
  }

  async placeOf(name) {
    return null
  }

  async around(name) {
    return []
  }
}

module.exports = { Ranking }
`),
    solution: code(`
class Ranking {
  private static final String KEY = "ranking";

  private final StringRedisTemplate redis;

  Ranking(StringRedisTemplate redis) {
    this.redis = redis;
  }

  void add(String name, int points) {
    redis.opsForZSet().incrementScore(KEY, name, points);
  }

  List<String> top(int n) {
    return new ArrayList<>(redis.opsForZSet().reverseRange(KEY, 0, n - 1));
  }

  Long placeOf(String name) {
    Long before = redis.opsForZSet().reverseRank(KEY, name);
    return before == null ? null : before + 1;
  }

  List<String> around(String name) {
    Long before = redis.opsForZSet().reverseRank(KEY, name);
    if (before == null) {
      return List.of();
    }
    return new ArrayList<>(redis.opsForZSet().reverseRange(KEY, Math.max(0, before - 1), before + 1));
  }
}
`, `
const KEY = 'ranking'

class Ranking {
  #redis

  /** @param redis a client that is connected already */
  constructor(redis) {
    this.#redis = redis
  }

  async add(name, points) {
    await this.#redis.zIncrBy(KEY, points, name)
  }

  async top(n) {
    return this.#redis.zRange(KEY, 0, n - 1, { REV: true })
  }

  async placeOf(name) {
    const before = await this.#redis.zRevRank(KEY, name)
    return before === null ? null : before + 1
  }

  async around(name) {
    const before = await this.#redis.zRevRank(KEY, name)
    if (before === null) return []
    return this.#redis.zRange(KEY, Math.max(0, before - 1), before + 1, { REV: true })
  }
}

module.exports = { Ranking }
`),
    hints: [
      '`add` and `top` are one command each: «`redis.opsForZSet().incrementScore(KEY, name, points)`, and `reverseRange(KEY, 0, n - 1)`, which gives you a `Set`. `new ArrayList<>(…)` makes a list of it¦`zIncrBy(KEY, points, name)`, and `zRange(KEY, 0, n - 1, { REV: true })`». Both ends count, so ten names go from 0 to 9.',
      '«`reverseRank`¦`zRevRank`» says how many are in front, so add 1 for the place. If the name isn’t there, it’s `null`. Look for that first: «`null + 1` breaks with a `NullPointerException`¦in JavaScript, `null + 1` is 1, and suddenly a stranger is in first place».',
      'For `around`, get the number first, and then the range from one before to one after. But for the best one, one before is -1, and Redis takes that for the last one. So `Math.max(0, before - 1)`.',
    ],
    tests: [
      check('Points add up, and the best come first', async t => {
        const all = await ranking(t, CROWD)
        await all.add('Cem', 60)
        t.assert.equal([await all.top(3), await all.top(1), await all.top(50)], [['Dee', 'Cem', 'Ben'], ['Dee'], ['Dee', 'Cem', 'Ben', 'Eva', 'Ann']], 'the first three, the first one, and everybody,')
      }),
      check('Everybody has a place', async t => {
        const all = await ranking(t, CROWD)
        t.assert.equal([await all.placeOf('Dee'), await all.placeOf('Eva'), await all.placeOf('Cem'), await all.placeOf('Zoe')], [1, 3, 5, null], 'the places of Dee, Eva and Cem, and of Zoe who never played,')
      }),
      check('You see who’s just ahead of you, and who’s behind', async t => {
        const all = await ranking(t, CROWD)
        t.assert.equal([await all.around('Eva'), await all.around('Ben')], [['Ben', 'Eva', 'Ann'], ['Dee', 'Ben', 'Eva']], 'the neighbours of Eva and Ben')
      }),
      check('The first and the last one have only one neighbour', async t => {
        const all = await ranking(t, CROWD)
        t.assert.equal([await all.around('Dee'), await all.around('Cem'), await all.around('Zoe')], [['Dee', 'Ben'], ['Ann', 'Cem'], []], 'the neighbours of Dee, of Cem, and of Zoe who never played,')
      }),
      check('An empty ranking is fine, too', async t => {
        const all = await ranking(t)
        t.assert.equal([await all.top(10), await all.placeOf('Ann'), await all.around('Ann')], [[], null, []], 'the top ten, a place and the neighbours, before anybody has played,')
      }),
      check('Two servers add points at the same moment', t => t.together({
        start: async x => ({ one: await ranking(x, { Ann: 10 }), two: await ranking(x) }),
        callers: [['Server 1', x => x.one.add('Ann', 5)], ['Server 2', x => x.two.add('Ann', 7)]],
        judge: async (results, x, own) => {
          const { Ann } = await own.redis.scores('ranking')
          return Ann === 22 ? null : `Ann had 10 points, and got 5 and 7 more. ${Ann === undefined ? 'But she isn’t in the ranking.' : `But now she has ${Ann}.`}`
        },
      })),
      check('Nobody carries a million players around', async t => {
        const all = await ranking(t, CROWD)
        await t.redis.trips()
        for (const [what, ask, most] of [['top(3)', () => all.top(3), 1], ['placeOf', () => all.placeOf('Eva'), 1], ['around', () => all.around('Eva'), 2]]) {
          await ask()
          const trips = await t.redis.trips()
          if (trips > most) throw new Error(`${what} needed ${trips} commands. ${most === 1 ? 'One is' : 'Two are'} enough.`)
        }
      }),
      { name: 'Redis picks the players, not your code', look: all => !/\b0,\s*-1\b/.test(all), tip: 'From 0 to -1 means everybody. With a million players, that’s a lot to carry. Ask only for those you want to show.' },
    ],
    takeaway: 'If you keep it in order all the time, nobody has to sort when somebody asks. That’s what a sorted set is for.',
  },

  'design-cache-size': {
    kind: 'traffic', mode: 'draw',
    story: 'Each of 3 million trips has a page with its platform and its delay. There’s a cache, but the database is still drowning. And every evening, somebody runs to platform 3 while the train leaves from 9.',
    learn: [
      'What counts is the **hit rate**: how many of 100 questions the cache can answer. It sounds harmless when 90 becomes 95. But then only 5 instead of 10 reach the database, and that’s half the work.',
      '**How big?** Multiply. 3 million trips of 2 kB each are 6 GB. You don’t need room for all of them, because most people ask for the same few. But with too little room, the cache keeps throwing out what somebody will want in a minute.',
      '**How long?** The longer you keep an answer, the more hits you get. And the older the answers get.',
      'If the program that writes also tells the cache to forget that one answer, you can keep things for long and still be right. The time limit stays, for the day when that message gets lost.',
    ],
    visual: evenings(undefined,
      [draw('balancer', 'server', 'server', 'server', 'server', 'database'), 'Without a cache, every question goes to the database. It can do 1,500 a second, and 4,000 come.', { at: 40 }],
      [draw('balancer', 'server', 'server', 'server', 'server', 'database', ['cache', { keep: 1 }]), 'This cache forgets after one second. Hardly anybody asks for the same trip that soon, so it’s nearly no help.', { at: 40 }],
      [draw('balancer', 'server', 'server', 'server', 'server', 'database', ['cache', { keep: 600 }]), 'With ten minutes, far fewer questions reach the database. It’s still too many. And the answers can be ten minutes old.', { at: 40 }]),
    scene: TRIPS, shop: ['server', 'copy', 'cache'],
    task: 'Change the settings of the cache, so that the database can breathe **and** people see the right platform. You have $500 a month, so not everything can be big.',
    starter: draw('balancer', 'server', 'server', 'server', 'server', 'database', ['cache', { keep: 10 }]),
    solution: draw('balancer', 'server', 'server', 'server', 'server', 'database', ['cache', { room: 4, keep: 3600, forget: 1 }]),
    hints: [
      'Tap the cache to see its settings. First look at how long it keeps an answer. Ten seconds is very short if there are 3 million trips.',
      'Now the answers are old. Somebody reports a delay, and the cache doesn’t notice. There’s a setting for that.',
      'All trips together are 6 GB, and the cache has room for one. How much can you add for $500? The biggest one is too expensive, but there’s one in the middle.',
    ],
    tests: [fast(95, 150), working(999), fresh(5), atMost(500)],
    takeaway: 'Big enough for what people want most. Long enough to help. And whoever changes something tells the cache.',
  },
}

export default { lessons, build, test }
