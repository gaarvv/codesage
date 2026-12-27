// The test of module 7: what to remember, for how long, and what Redis is good for.
import { atMost, fast, fresh, working } from '../../../../traffic/goals.js'
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { draw } from '../drawn.js'
import { check, code, file } from '../parts.js'

const BANK = file('TestBank.java test-bank.js', `
/** Only moves on when we say so. */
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

/** A bank that counts, and that can be closed. */
class TestBank implements Bank {
  private final Map<String, Double> rates = new HashMap<>(Map.of("GBP", 0.5, "SEK", 11.5));
  private int asked = 0;
  private boolean closed = false;

  @Override
  public double rate(String currency) {
    asked++;
    if (closed) throw new IllegalStateException("The bank doesn't answer");
    return rates.get(currency);
  }

  void set(String currency, double rate) {
    rates.put(currency, rate);
  }

  void close(boolean closed) {
    this.closed = closed;
  }

  int asked() {
    return asked;
  }
}
`, `
/** Only moves on when we say so. */
class TestClock {
  #now = 1000

  now() {
    return this.#now
  }

  forward(seconds) {
    this.#now += seconds
  }
}

/** A bank that counts, and that can be closed. */
class TestBank {
  #rates = new Map([['GBP', 0.5], ['SEK', 11.5]])
  #asked = 0
  #closed = false

  async rate(currency) {
    this.#asked++
    if (this.#closed) throw new Error('The bank doesn’t answer')
    return this.#rates.get(currency)
  }

  set(currency, rate) {
    this.#rates.set(currency, rate)
  }

  close(closed) {
    this.#closed = closed
  }

  asked() {
    return this.#asked
  }
}

module.exports = { TestClock, TestBank }
`)
const HOUR = 3600
const office = async t => {
  const [bank, clock] = [await t.make('TestBank'), await t.make('TestClock')]
  return { bank, clock, rates: await t.make('Rates', bank, clock) }
}
const door = async t => t.make('Door', await t.redis.client())
const paper = async (t, day = {}) => {
  const all = await t.make('MostRead', await t.redis.client())
  for (const [article, times] of Object.entries(day)) for (let i = 0; i < times; i++) await all.read('monday', article)
  return all
}
/** Every key in Redis, and how long it's going to live. */
const lives = async ({ redis }) => Promise.all((await redis.keys()).map(async key => [key, await redis.ttl(key)]))

/** The weather in 200,000 places. Nobody asks for all of them. */
const WEATHER = {
  people: 3000, distance: 40,
  asks: [{ id: 'look', name: 'Look at the weather', share: 0.97, reads: 1 }, { id: 'station', name: 'A station reports', share: 0.03, writes: 1, changes: true }],
  things: { count: 200_000, skew: 0.9, kb: 4 },
}

export default {
  questions: [
    ask('90 of 100 questions are answered by the cache. After a change, it’s only 80. What does the database notice?',
      ['It gets twice as many questions', 'It gets 10% more questions', 'It gets 10% fewer questions', 'Nothing, the cache is still there'],
      'What counts for the database is what the cache can’t answer. That was 10 of 100, and now it’s 20.'),
    ask('Somebody asks for a page. In which order do you do things?',
      ['Look in the cache, ask the database if it isn’t there, write it into the cache', 'Ask the database, then look whether the cache says the same', 'Write into the cache, then into the database', 'Ask both, and take whatever is faster'],
      'That’s called cache-aside. The database is only asked if the cache has nothing.'),
    ask('What does the TTL of an entry say?',
      ['How old it may get before it’s thrown away', 'How long it takes to fetch it', 'How often it was asked for', 'How many entries fit in the cache'],
      'The “time to live” is a promise to the people who read it: this answer is never older than that.'),
    ask('Which of these shouldn’t come from a cache?',
      ['Whether the last seat is still free, when somebody is paying', 'The name of a station', 'The timetable of next week', 'How many people live in Porto'],
      'If the answer decides about money or a seat, ask the place where the truth is. For just looking at the plan of the hall, ten seconds old is fine.'),
    ask('You change a price. Why write to the database first, and only then throw the entry in the cache away?',
      ['Otherwise, somebody in between brings the old price back into the cache', 'Because the cache is slower', 'Because databases don’t like to wait', 'The order doesn’t matter'],
      'After the entry is gone, the next one who asks fetches what’s in the database. If the new price isn’t there yet, they remember the old one.'),
    ask('What’s wrong here?',
      ['An error of the cache reaches the people, although the database is fine', 'The database is asked too often', 'It never writes into the cache', 'The key has the wrong name'],
      'A cache is only there to be fast. If it doesn’t answer, ask the database, and people get their page a little later.',
      either(`String page(String name) {
  String known = cache.get(name); // throws if the cache is down
  if (known != null) return known;
  String page = database.page(name);
  cache.put(name, page);
  return page;
}`, `async page(name) {
  const known = await cache.get(name) // throws if the cache is down
  if (known !== null) return known
  const page = await database.page(name)
  await cache.put(name, page)
  return page
}`)),
    ask('What’s a cache stampede?',
      ['A popular entry runs out, and everybody asks the database for it at once', 'The cache is full and throws everything out', 'Two servers write the same entry', 'Too many people read from the cache'],
      'Let one of them ask, and the others wait for that answer. Then the database gets one question instead of thousands.'),
    ask('A bot asks for user 1, user 2, user 3 … Most of them don’t exist. The cache doesn’t help at all. Why?',
      ['“There’s nothing” isn’t written into the cache', 'The cache is too small', 'Bots aren’t allowed to use the cache', 'The entries live too long'],
      'Every miss goes to the database, and nothing is remembered. So remember “there’s nothing” as well, for a short time.'),
    ask('Five servers, and each keeps answers in a map of its own. What’s better about one Redis for all of them?',
      ['What one of them has fetched or thrown away counts for all', 'Redis is faster than your own memory', 'Redis never loses anything', 'There can’t be any old answers any more'],
      'The way to Redis takes longer than a look into your own memory. But with five maps, a changed price has to be thrown away in five places.'),
    ask('In Redis, `views` is 10. Two servers read it, add one, and write it back. What does it say?',
      ['11 or 12, depending on luck', 'Always 12', 'Always 11', 'Redis refuses the second one'],
      'If both read 10 before one of them writes, both write 11. `INCR` does it in one step inside Redis, and nothing gets lost.'),
    ask('You want the ten most-watched films, and the place of one film. What do you use in Redis?',
      ['A sorted set, with the views as scores', 'A list of all films', 'A text with the whole table in it', 'One key per film, and all of them read each time'],
      'It’s always in order. So the first ten, and somebody’s place, can be read right away.'),
    ask('A cache has room for 1 GB, and it’s full. What usually happens with a new entry?',
      ['Something that nobody has used for a while has to go', 'The cache grows', 'All entries are thrown away', 'The oldest answer in the database is deleted'],
      'That rule is called LRU, “least recently used”. For Redis, you have to switch it on. Otherwise it refuses to write when it’s full.'),
    ask('Ann opens “My tickets” and sees Ben’s tickets. What’s the most likely mistake?',
      ['The key in the cache doesn’t say whose tickets they are', 'The TTL is too short', 'The cache is too small', 'Ben has changed his password'],
      'If the key is only `my-tickets`, the first one to come decides what everybody sees. Whatever makes the answer different has to be in the key: `tickets:ann`.'),
    ask('Redis holds a copy of your data, in a shape that’s quick to ask. It’s empty after a restart. What must you be able to do?',
      ['Make the copy again from the database', 'Restart Redis once more', 'Ask people for their data', 'Nothing, Redis always remembers everything'],
      'The truth is in the database. As long as you can build the copy again from there, losing it only costs time.'),
  ],
  tasks: [
    {
      name: 'Better old than nothing', file: either('Rates.java', 'rates.js'),
      task: 'A shop shows prices in other currencies. Write `Rates(bank, clock)`. `rate(currency)` asks the `Bank`, and remembers the answer for an hour, 3,600 seconds. If the bank doesn’t answer when it’s time to ask again, give out the old rate: yesterday’s rate is better than an empty page. But the next one who comes tries the bank again. Only if there has never been a rate, the error goes on to whoever asked.',
      given: [file('Bank.java bank.js', `
/** Far away, and not always there. */
interface Bank {
  /** How much of this currency you get for one euro. */
  double rate(String currency);
}

interface Clock {
  /** In seconds. */
  long now();
}
`, `
/** Far away, and not always there. This only shows what every bank can do. */
class Bank {
  /** How much of this currency you get for one euro. */
  async rate(currency) {
    throw new Error('Every bank needs a rate of its own')
  }
}

class Clock {
  /** In seconds. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

module.exports = { Bank, Clock }
`)],
      starter: code(`
class Rates {
  private final Bank bank;
  private final Clock clock;

  Rates(Bank bank, Clock clock) {
    this.bank = bank;
    this.clock = clock;
  }

  double rate(String currency) {
    return bank.rate(currency);
  }
}
`, `
class Rates {
  #bank
  #clock

  constructor(bank, clock) {
    this.#bank = bank
    this.#clock = clock
  }

  async rate(currency) {
    return this.#bank.rate(currency)
  }
}

module.exports = { Rates }
`),
      solution: code(`
class Rates {
  private static final long HOUR = 3600;

  private record Known(double rate, long since) {}

  private final Bank bank;
  private final Clock clock;
  private final Map<String, Known> known = new ConcurrentHashMap<>();

  Rates(Bank bank, Clock clock) {
    this.bank = bank;
    this.clock = clock;
  }

  double rate(String currency) {
    Known old = known.get(currency);
    if (old != null && clock.now() - old.since() < HOUR) {
      return old.rate();
    }
    try {
      double rate = bank.rate(currency);
      known.put(currency, new Known(rate, clock.now()));
      return rate;
    } catch (RuntimeException e) {
      if (old == null) throw e;
      return old.rate(); // Old, but better than nothing.
    }
  }
}
`, `
const HOUR = 3600

class Rates {
  #bank
  #clock
  #known = new Map() // currency -> { rate, since }

  constructor(bank, clock) {
    this.#bank = bank
    this.#clock = clock
  }

  async rate(currency) {
    const old = this.#known.get(currency)
    if (old && this.#clock.now() - old.since < HOUR) return old.rate
    try {
      const rate = await this.#bank.rate(currency)
      this.#known.set(currency, { rate, since: this.#clock.now() })
      return rate
    } catch (error) {
      if (!old) throw error
      return old.rate // Old, but better than nothing.
    }
  }
}

module.exports = { Rates }
`),
      tests: [
        check('It asks the bank once an hour', async t => {
          const { rates, bank, clock } = await office(t)
          const heard = [await rates.rate('GBP')]
          await bank.set('GBP', 0.75)
          await clock.forward(HOUR - 1)
          heard.push(await rates.rate('GBP'))
          t.assert.equal([heard, await bank.asked()], [[0.5, 0.5], 1], 'two rates within an hour, and how often the bank was asked,')
          await clock.forward(2)
          t.assert.equal([await rates.rate('GBP'), await bank.asked()], [0.75, 2], 'the rate after an hour, and how often the bank was asked,')
        }, { with: [BANK] }),
        check('Each currency has its own rate', async t => {
          const { rates } = await office(t)
          t.assert.equal([await rates.rate('GBP'), await rates.rate('SEK'), await rates.rate('GBP')], [0.5, 11.5, 0.5], 'the rates of GBP, SEK and GBP again')
        }, { with: [BANK] }),
        check('An old rate is better than none', async t => {
          const { rates, bank, clock } = await office(t)
          await rates.rate('GBP')
          await bank.close(true)
          await clock.forward(5 * HOUR)
          t.assert.equal(await rates.rate('GBP'), 0.5, 'the rate while the bank doesn’t answer')
        }, { with: [BANK] }),
        check('As soon as the bank is back, the rate is new', async t => {
          const { rates, bank, clock } = await office(t)
          await rates.rate('GBP')
          await bank.set('GBP', 0.75)
          await bank.close(true)
          await clock.forward(5 * HOUR)
          await rates.rate('GBP')
          await bank.close(false)
          await clock.forward(1)
          t.assert.equal(await rates.rate('GBP'), 0.75, 'the rate, one second after the bank came back,')
        }, { with: [BANK] }),
        check('Without any rate, people hear about it', async t => {
          const { rates, bank } = await office(t)
          await bank.close(true)
          await t.refusal(() => rates.rate('GBP'), 'Asking for a rate that nobody has ever seen, while the bank is closed')
          await bank.close(false)
          t.assert.equal(await rates.rate('GBP'), 0.5, 'the rate, once the bank is open,')
        }, { with: [BANK] }),
      ],
    },
    {
      name: 'Five wrong passwords', file: either('Door.java', 'door.js'),
      task: 'Somebody tries out passwords, and each try lands on another server. So the servers count together, in Redis. Write `Door(redis)`. `mayTry(name)` counts a try, and says whether it’s allowed: the first five within a minute are, all others aren’t. The minute begins with the first try. Every name counts for itself. And no try may get lost, even if two servers count at the same moment.',
      starter: code(`
class Door {
  private final StringRedisTemplate redis;

  Door(StringRedisTemplate redis) {
    this.redis = redis;
  }

  boolean mayTry(String name) {
    String tries = redis.opsForValue().get("tries:" + name);
    int now = tries == null ? 1 : Integer.parseInt(tries) + 1;
    redis.opsForValue().set("tries:" + name, String.valueOf(now));
    return now <= 5;
  }
}
`, `
class Door {
  #redis

  /** @param redis a client that is connected already */
  constructor(redis) {
    this.#redis = redis
  }

  async mayTry(name) {
    const tries = await this.#redis.get(\`tries:\${name}\`)
    const now = Number(tries ?? 0) + 1
    await this.#redis.set(\`tries:\${name}\`, now)
    return now <= 5
  }
}

module.exports = { Door }
`),
      solution: code(`
class Door {
  private static final int MOST = 5;

  private final StringRedisTemplate redis;

  Door(StringRedisTemplate redis) {
    this.redis = redis;
  }

  boolean mayTry(String name) {
    String key = "tries:" + name;
    // The minute begins with the first try, and it's there before anybody counts.
    redis.opsForValue().setIfAbsent(key, "0", Duration.ofMinutes(1));
    return redis.opsForValue().increment(key) <= MOST;
  }
}
`, `
const MOST = 5

class Door {
  #redis

  /** @param redis a client that is connected already */
  constructor(redis) {
    this.#redis = redis
  }

  async mayTry(name) {
    const key = \`tries:\${name}\`
    // The minute begins with the first try, and it’s there before anybody counts.
    await this.#redis.set(key, 0, { condition: 'NX', expiration: { type: 'EX', value: 60 } })
    return await this.#redis.incr(key) <= MOST
  }
}

module.exports = { Door }
`),
      tests: [
        check('Five tries, and no more', async t => {
          const all = await door(t)
          const heard = []
          for (let i = 0; i < 7; i++) heard.push(await all.mayTry('ann'))
          t.assert.equal(heard, [true, true, true, true, true, false, false], 'the answers to seven tries')
        }),
        check('Every name counts for itself', async t => {
          const all = await door(t)
          for (let i = 0; i < 6; i++) await all.mayTry('ann')
          t.assert.equal([await all.mayTry('ann'), await all.mayTry('ben')], [false, true], 'whether Ann and Ben may try, after Ann has tried six times,')
        }),
        check('All servers count together', async t => {
          const [one, two] = [await door(t), await door(t)]
          for (let i = 0; i < 3; i++) { await one.mayTry('ann'); await two.mayTry('ann') }
          t.assert.equal(await one.mayTry('ann'), false, 'whether Ann may try again, after three tries on each of two servers,')
        }),
        check('After a minute, it starts anew', async t => {
          const all = await door(t)
          await all.mayTry('ann')
          for (const [, ttl] of await lives(t)) if (ttl < 0) throw new Error('After the first try, nothing in Redis ever ends. Ann would be locked out for good.')
          const first = await lives(t)
          t.assert.equal(first.length > 0 && first.every(([, ttl]) => ttl > 50 && ttl <= 60), true, `whether what’s in Redis ends in a minute (it ends in ${first.map(([, ttl]) => ttl).join(' and ')} seconds)`)
          for (let i = 0; i < 6; i++) await all.mayTry('ann')
          for (const [, ttl] of await lives(t)) if (ttl < 0) throw new Error('After some more tries, the count never ends any more. Ann would be locked out for good.')
        }),
        check('The minute begins with the first try', async t => {
          const all = await door(t)
          await all.mayTry('ann')
          for (const key of await t.redis.keys()) await t.redis.expire(key, 20) // 40 seconds later
          await all.mayTry('ann')
          for (const [, ttl] of await lives(t)) if (ttl > 20) throw new Error(`The first try was 40 seconds ago, so everything should be forgotten in 20 seconds. But now it takes ${ttl} seconds. Somebody who tries again and again would never get in any more.`)
        }),
        check('Two servers count at the same moment', t => t.together({
          start: async x => {
            const [one, two] = [await door(x), await door(x)]
            for (let i = 0; i < 4; i++) await one.mayTry('ann')
            return { one, two }
          },
          callers: [['Server 1', x => x.one.mayTry('ann')], ['Server 2', x => x.two.mayTry('ann')]],
          judge: results => {
            const allowed = results.filter(r => r.value === true).length
            return allowed === 1 ? null : `Ann had one try left, and two servers asked at once. ${allowed} of them said yes.`
          },
        })),
      ],
    },
    {
      name: 'What everybody reads', file: either('MostRead.java', 'most-read.js'),
      task: 'A newspaper shows what’s read most, for each day. Write `MostRead(redis)`. `read(day, article)` counts one reader. `top(day, n)` is a list of the `n` articles with the most readers on that day, the most-read one first. `readers(day, article)` says how many there were, and 0 if there was nobody. Nobody asks for a day after a week. So everything in Redis has to go away by itself, at most eight days after it was used last.',
      starter: code(`
class MostRead {
  private final StringRedisTemplate redis;

  MostRead(StringRedisTemplate redis) {
    this.redis = redis;
  }

  void read(String day, String article) {
  }

  List<String> top(String day, int n) {
    return List.of();
  }

  long readers(String day, String article) {
    return 0;
  }
}
`, `
class MostRead {
  #redis

  /** @param redis a client that is connected already */
  constructor(redis) {
    this.#redis = redis
  }

  async read(day, article) {
  }

  async top(day, n) {
    return []
  }

  async readers(day, article) {
    return 0
  }
}

module.exports = { MostRead }
`),
      solution: code(`
class MostRead {
  private static final Duration KEEP = Duration.ofDays(8);

  private final StringRedisTemplate redis;

  MostRead(StringRedisTemplate redis) {
    this.redis = redis;
  }

  private static String key(String day) {
    return "read:" + day;
  }

  void read(String day, String article) {
    redis.opsForZSet().incrementScore(key(day), article, 1);
    redis.expire(key(day), KEEP);
  }

  List<String> top(String day, int n) {
    return new ArrayList<>(redis.opsForZSet().reverseRange(key(day), 0, n - 1));
  }

  long readers(String day, String article) {
    Double readers = redis.opsForZSet().score(key(day), article);
    return readers == null ? 0 : readers.longValue();
  }
}
`, `
const KEEP = 8 * 24 * 60 * 60 // seconds

const keyOf = day => \`read:\${day}\`

class MostRead {
  #redis

  /** @param redis a client that is connected already */
  constructor(redis) {
    this.#redis = redis
  }

  async read(day, article) {
    await this.#redis.zIncrBy(keyOf(day), 1, article)
    await this.#redis.expire(keyOf(day), KEEP)
  }

  async top(day, n) {
    return this.#redis.zRange(keyOf(day), 0, n - 1, { REV: true })
  }

  async readers(day, article) {
    return await this.#redis.zScore(keyOf(day), article) ?? 0
  }
}

module.exports = { MostRead }
`),
      tests: [
        check('The most-read article comes first', async t => {
          const all = await paper(t, { 'New bridge': 3, 'Rain again': 1, 'Night trains are back': 5, 'Cat found': 2 })
          t.assert.equal([await all.top('monday', 2), await all.top('monday', 10)], [['Night trains are back', 'New bridge'], ['Night trains are back', 'New bridge', 'Cat found', 'Rain again']], 'the first two of Monday, and the first ten,')
        }),
        check('It knows how many readers there were', async t => {
          const all = await paper(t, { 'New bridge': 3, 'Rain again': 1 })
          t.assert.equal([await all.readers('monday', 'New bridge'), await all.readers('monday', 'Moon landing')], [3, 0], 'the readers of the new bridge, and of an article that nobody has read,')
        }),
        check('Every day stands for itself', async t => {
          const all = await paper(t, { 'New bridge': 3 })
          await all.read('tuesday', 'Rain again')
          t.assert.equal([await all.top('monday', 5), await all.top('tuesday', 5), await all.top('sunday', 5), await all.readers('tuesday', 'New bridge')], [['New bridge'], ['Rain again'], [], 0], 'Monday, Tuesday, a day that nobody has read on, and the new bridge on Tuesday,')
        }),
        check('Two people read at the same moment', t => t.together({
          start: x => paper(x, { 'New bridge': 1 }),
          callers: [['Ann', x => x.read('monday', 'New bridge')], ['Ben', x => x.read('monday', 'New bridge')]],
          judge: async (results, all) => { const n = await all.readers('monday', 'New bridge'); return n === 3 ? null : `Three people have read it, but it says ${n}.` },
        })),
        check('Nothing stays in Redis for ever', async t => {
          const all = await paper(t, { 'New bridge': 2 })
          await all.read('tuesday', 'Rain again')
          const keys = await lives(t)
          t.assert.equal(keys.length > 0, true, 'whether there’s anything in Redis')
          for (const [key, ttl] of keys) {
            if (ttl < 0) throw new Error(`“${key}” never goes away.`)
            if (ttl > 8 * 86_400) throw new Error(`“${key}” only goes away after ${Math.round(ttl / 86_400)} days.`)
            if (ttl < 7 * 86_400 - 60) throw new Error(`“${key}” goes away after ${Math.round(ttl / 3600)} hours. But people may ask for that day for a week.`)
          }
        }),
      ],
    },
    {
      kind: 'traffic', name: 'The biggest cache of all',
      task: 'The weather in 200,000 places, with 4 kB each. Somebody bought the biggest cache and two copies of the database, and people still see yesterday’s sun. Make it right, and much cheaper.',
      scene: WEATHER, shop: ['server', 'copy', 'cache'],
      starter: draw('balancer', 'server', 'server', 'server', 'database', 'copy', 'copy', ['cache', { room: 16, keep: 3600 }]),
      solution: draw('balancer', 'server', 'server', 'server', 'database', ['cache', { room: 1, keep: 3600, forget: 1 }]),
      tests: [fast(95, 150), working(999), fresh(5), atMost(360)],
    },
  ],
}
