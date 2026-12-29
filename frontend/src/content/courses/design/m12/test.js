// The test of module 12: finding who was slow, alive or ready, signed codes, waiting in turn, and drawing under pressure.
import { atMost, breaking, fast, fresh, working } from '../../../../traffic/goals.js'
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { draw } from '../drawn.js'
import { check, code, file } from '../parts.js'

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

const NEED = file('TestNeed.java test-need.js', `
/** Something that's there, isn't there, or is in real trouble. */
class TestNeed implements Need {
  private final String name;
  private final boolean must;
  private String state = "there";

  TestNeed(String name, boolean must) {
    this.name = name;
    this.must = must;
  }

  void set(String state) {
    this.state = state;
  }

  @Override
  public String name() {
    return name;
  }

  @Override
  public boolean must() {
    return must;
  }

  @Override
  public boolean isThere() {
    if (state.equals("broken")) throw new IllegalStateException("Connection refused");
    return state.equals("there");
  }
}
`, `
/** Something that’s there, isn’t there, or is in real trouble. */
class TestNeed {
  #state = 'there'

  constructor(name, must) {
    this.name = name
    this.must = must
  }

  set(state) {
    this.#state = state
  }

  async isThere() {
    if (this.#state === 'broken') throw new Error('Connection refused')
    return this.#state === 'there'
  }
}

module.exports = { TestNeed }
`)

/** A detective with these notes: [request, id, who asked, service, whether it went well]. */
const detective = async (t, ...notes) => {
  const diary = await t.make('Diary')
  for (const note of notes) await diary.write(...note)
  return t.make('Detective', diary)
}

const readiness = async (t, ...needs) => {
  const all = {}
  for (const [name, must] of needs) all[name] = await t.make('TestNeed', name, must)
  const r = await t.make('Readiness', Object.values(all))
  const look = async () => { const answer = await r.look(); return [await t.read(answer, 'status'), await t.read(answer, 'missing')] }
  return { ...all, look }
}

const shop = async (t, secret = 'only the shop knows') => t.make('Vouchers', await t.make('Stamp', secret), await t.make('Spent'))
const isBad = async (t, vouchers, text, what) => {
  const { type } = await t.refusal(() => vouchers.redeem(text), what)
  t.assert.equal(type, 'BadVoucher', `the error for ${what[0].toLowerCase()}${what.slice(1)}`)
}

const museum = async (t, perMinute) => { const clock = await t.make('TestClock'); return { clock, slots: await t.make('Slots', perMinute, clock) } }
const all = async (slots, ...names) => { const out = []; for (const n of names) out.push(await slots.come(n)); return out }

/** The evening of an election. Everybody looks at the same few numbers, and they change all the time. */
const ELECTION = {
  people: 9000, distance: 40,
  asks: [
    { id: 'map', name: 'Load the map', share: 0.3, file: true },
    { id: 'look', name: 'Look at the results', share: 0.68, reads: 1 },
    { id: 'count', name: 'A town sends its votes', share: 0.02, writes: 1, changes: true },
  ],
  things: { count: 400, skew: 0.8, kb: 6 },
}

export default {
  questions: [
    ask('Ann’s request went through five services, and each has written notes. How do you find those that belong together?',
      ['The first service makes up a number, and everybody passes it on and writes it down', 'You compare the times', 'You search for Ann’s name in all of them', 'You ask Ann to do it once more'],
      'At ten o’clock, a hundred requests run at the same moment, so times don’t help. And her name has no place in most of the notes. A number that travels along connects them all.'),
    ask('`orders` took 900 ms for a request. It waited for the bank for 700 of them, and the bank asked nobody. Who should be made faster first?',
      ['The bank', '`orders`', 'Both the same', 'The network'],
      '`orders` only needed 200 ms for itself. Look at the time somebody needs for their own work, not at how long it took from the outside.'),
    ask('In the middle of the night, somebody’s phone should ring. Which of these is a good reason?',
      ['One of 50 orders fails', 'The processor of one server is at 90%', 'There’s a new version', 'One of three servers has restarted'],
      'Wake people up for what hurts others right now. A busy processor may be just fine, and one restarted server is what the other two are there for. You can look at those in the morning.'),
    ask('The database is away for a minute. What should `GET /live` of your service answer?',
      ['200, as before', '503, because nothing works without a database', '404', 'Nothing, until the database is back'],
      '“Not alive” means “start me again”. That doesn’t bring the database back, but now all your services are down as well, and have to warm up again.'),
    ask('And what happens to a service whose `GET /ready` says 503?',
      ['It gets no new requests for a while', 'It’s started again', 'It’s deleted', 'It gets a stronger machine'],
      'Whoever isn’t ready needs a moment, and not a restart. As soon as it says 200, people are sent to it again.'),
    ask('You bring out a new version, and the old one has to stop. In which order?',
      ['Say “not ready”, finish what you’ve begun, then stop', 'Stop at once, the new one takes over', 'Finish everything, then say “not ready”', 'Tell all users to wait'],
      'If it stops right away, some people get an error in the middle of their purchase. If it goes on taking new ones, it’s never finished.'),
    ask('A ticket has a stamp that was made with a secret. What does the stamp tell you?',
      ['That we wrote it, and nobody has changed it since', 'That nobody can read it', 'That nobody has used it yet', 'That the guest has paid'],
      'Everybody can read what’s in it, as it’s only written in other letters. It isn’t hidden, it’s signed. And whether somebody has used it is something the paper can’t know.'),
    ask('What’s harder with signed codes than with a list in the database?',
      ['To take one back before it runs out', 'To check them at a hundred doors', 'To check them without the network', 'To make a million of them'],
      'Any door can check them alone, and that’s their strength. But then nobody asks you any more, so you can’t say “not this one”. For that, you need a list again, or codes that run out soon.'),
    ask('What’s a waiting room in front of a shop there for?',
      ['So that only as many people come in as the shop can serve', 'So that people buy more', 'So that the shop needs fewer pictures', 'So that nobody can see how slow it is'],
      'A million people don’t get in faster if all of them push. In the queue, a click costs almost nothing. Behind it, everybody inside gets an answer in time.'),
    ask('Somebody holds a seat for ten minutes and then closes the browser. What’s the most solid way to get the seat back?',
      ['The row says until when it’s held, and everybody who looks compares that with the clock', 'The browser says goodbye', 'A job that frees seats every night', 'A timer in the memory of the service'],
      'It works even if everything was switched off in between, as nobody has to do anything. Browsers often don’t say goodbye, and a timer is gone after a restart.'),
    ask('“Please design a chat app.” What do you say first?',
      ['“How many people use it, and what do they do most?”', '“I’d take WebSockets and Cassandra.”', '“I’ve done that before, it’s easy.”', '“Which cloud do you have?”'],
      'A chat for one school and one for half of the world have little in common. With two or three questions, you know which problem you’re solving. After that come the tools.'),
    ask('A platform sells 20,000 tickets within ten minutes. How many sales a second does the database have to do?',
      ['About 30', 'About 300', 'About 3,000', 'About 20,000'],
      '20,000 divided by 600 seconds is 33. Even if half of them come in the first minute, it’s fewer than 200. One normal database does that. So the sales aren’t the hard part, the people who look are.'),
    ask('“And what if your cache goes down?” Which answer is the best one?',
      ['“It gets slower, as the database has to do it all. I’d let in fewer people until it’s back.”', '“That doesn’t happen, it’s a very good cache.”', '“Then I’d start it again.”', '“I’d take two of them.”'],
      'Say what people notice, why, and what you do meanwhile. Two caches are fine, but then the next question is what happens if both are gone.'),
    ask('All data of a service is gone, but everything that has happened is still in Kafka. What does the service need, so that it can hear it all again?',
      ['It doesn’t matter if something is done twice, and the events hold all it needs', 'A backup from last night', 'A second Kafka', 'The same machine as before'],
      'If an event only says “order 7 has changed”, and the service then has to ask somebody, you get today’s answer to an old question. And if it sends a mail for each event, everybody gets all their mails again.'),
    ask('In an interview, you’re asked something that you’ve never heard of. What’s a good answer?',
      ['“I don’t know that. Can you tell me what it does? Then I’ll think about where it fits.”', 'You talk about something else until they’ve forgotten it', '“Of course”, and you hope for the best', 'You say nothing'],
      'Nobody knows everything, and they’d find out with the next question. Whoever asks and then goes on thinking shows what it’s like to work with them.'),
  ],
  tasks: [
    {
      name: 'Who began it?', file: either('Detective.java', 'detective.js'),
      task: 'If one service fails, everybody who asked it often fails as well. All notes are in the `Diary`. Write `Detective(diary)` with `culprit(request)`. Begin with the note without a parent. If that one went well, nobody is to blame, whatever happened below it: `null`. If not, look at those it asked. If some of them failed, go on with the **last** one of these, as it got over the earlier ones. If none of them failed, it’s the culprit, and you give back the name of its service. A request that nobody knows also has no culprit.',
      given: [
        file('Diary.java diary.js', `
/** @param parent the id of the note of the one who asked, or null for the first */
record Note(String id, String parent, String service, boolean ok) {}

/** Where the notes of all services are. Whoever was asked first stands first. */
class Diary {
  private final Map<String, List<Note>> notes = new HashMap<>();

  void write(String request, String id, String parent, String service, boolean ok) {
    notes.computeIfAbsent(request, r -> new ArrayList<>()).add(new Note(id, parent, service, ok));
  }

  /** All notes about one request. */
  List<Note> of(String request) {
    return List.copyOf(notes.getOrDefault(request, List.of()));
  }
}
`, `
/** Where the notes of all services are. Whoever was asked first stands first. */
class Diary {
  #notes = new Map()

  write(request, id, parent, service, ok) {
    if (!this.#notes.has(request)) this.#notes.set(request, [])
    this.#notes.get(request).push({ id, parent, service, ok })
  }

  /** All notes about one request: { id, parent, service, ok }. The parent of the first one is null. */
  of(request) {
    return [...(this.#notes.get(request) ?? [])]
  }
}

module.exports = { Diary }
`),
      ],
      starter: code(`
/** Finds out where the trouble began. */
class Detective {
  private final Diary diary;

  Detective(Diary diary) {
    this.diary = diary;
  }

  String culprit(String request) {
    return null;
  }
}
`, `
/** Finds out where the trouble began. */
class Detective {
  #diary

  constructor(diary) {
    this.#diary = diary
  }

  culprit(request) {
    return null
  }
}

module.exports = { Detective }
`),
      solution: code(`
/** Finds out where the trouble began. */
class Detective {
  private final Diary diary;

  Detective(Diary diary) {
    this.diary = diary;
  }

  String culprit(String request) {
    List<Note> notes = diary.of(request);
    Note suspect = null;
    Note next = lastFailed(notes, null);
    while (next != null) {
      suspect = next;
      next = lastFailed(notes, suspect.id());
    }
    return suspect == null ? null : suspect.service();
  }

  private Note lastFailed(List<Note> notes, String parent) {
    Note last = null;
    for (Note note : notes) {
      if (!note.ok() && Objects.equals(note.parent(), parent)) last = note;
    }
    return last;
  }
}
`, `
/** Finds out where the trouble began. */
class Detective {
  #diary

  constructor(diary) {
    this.#diary = diary
  }

  culprit(request) {
    const notes = this.#diary.of(request)
    const lastFailed = parent => notes.findLast(note => note.parent === parent && !note.ok)
    let suspect = null
    let next = lastFailed(null)
    while (next) {
      suspect = next
      next = lastFailed(suspect.id)
    }
    return suspect?.service ?? null
  }
}

module.exports = { Detective }
`),
      tests: [
        check('All the way down', async t => {
          const d = await detective(t, ['ann', 'a', null, 'door', false], ['ann', 'b', 'a', 'orders', false], ['ann', 'c', 'b', 'seats', true], ['ann', 'd', 'b', 'bank', false])
          t.assert.equal(await d.culprit('ann'), 'bank', 'the culprit, when the bank failed, then `orders`, and then the door,')
        }),
        check('It was itself', async t => {
          const d = await detective(t, ['ben', 'a', null, 'door', false], ['ben', 'b', 'a', 'orders', false], ['ben', 'c', 'b', 'seats', true])
          t.assert.equal(await d.culprit('ben'), 'orders', 'the culprit, when `seats` went well, but `orders` failed,')
          const alone = await detective(t, ['cem', 'a', null, 'door', false])
          t.assert.equal(await alone.culprit('cem'), 'door', 'the culprit, when the door failed before it had asked anybody,')
        }),
        check('It went well in the end', async t => {
          const d = await detective(t, ['dee', 'a', null, 'door', true], ['dee', 'b', 'a', 'weather', false], ['dee', 'c', 'a', 'orders', true])
          t.assert.equal(await d.culprit('dee'), null, 'the culprit, when the weather failed, but the page came without it,')
          const again = await detective(t, ['eva', 'a', null, 'door', false], ['eva', 'b', 'a', 'orders', true], ['eva', 'c', 'b', 'bank', false], ['eva', 'd', 'b', 'bank', true])
          t.assert.equal(await again.culprit('eva'), 'door', 'the culprit, when the bank failed once, `orders` tried again with success, and then the door failed,')
        }),
        check('Two of them failed', async t => {
          const d = await detective(t, ['fay', 'a', null, 'door', false], ['fay', 'b', 'a', 'weather', false], ['fay', 'c', 'a', 'orders', false], ['fay', 'd', 'c', 'seats', false], ['fay', 'e', 'b', 'satellite', false])
          t.assert.equal(await d.culprit('fay'), 'seats', 'the culprit, when the door did without the weather, but not without `orders`, which failed because of `seats`,')
        }),
        check('Everybody has their own request', async t => {
          const d = await detective(t, ['gus', 'a', null, 'door', false], ['hal', 'a', null, 'door', true], ['gus', 'b', 'a', 'bank', false])
          t.assert.equal([await d.culprit('gus'), await d.culprit('hal'), await d.culprit('nobody')], ['bank', null, null], 'the culprits for Gus, for Hal, and for a request that nobody knows,')
        }),
      ],
    },
    {
      name: 'Really away, or just a hiccup?', file: either('Readiness.java', 'readiness.js'),
      task: 'A service has a list of things it needs. Some are a must, and it can do without the others. Write `Readiness(needs)`. The balancer calls `look()` every few seconds, and that asks each need once. It gives back an `Answer` with the status, and with the names of all that are missing, in the order of the list. The status is 503 if something is missing that’s a must, and otherwise 200. If `isThere()` throws an error, it isn’t there. But things hiccup: a need that has been there before only counts as missing once it isn’t there **three times in a row**. As long as it has never been there, it’s missing right away.',
      given: [
        either({ name: 'Need.java', code: `/** Something that a service needs, such as its database. */
interface Need {
  String name();

  /** Whether the service can't work without it. */
  boolean must();

  /** Throws an error if there's real trouble. */
  boolean isThere();
}

/** @param missing the names of all that are missing */
record Answer(int status, List<String> missing) {}
` }, { name: 'need.js', code: `/**
 * Something that a service needs, such as its database.
 * \`must\` says whether the service can’t work without it.
 */
class Need {
  constructor(name, must) {
    this.name = name
    this.must = must
  }

  /** Gives back true or false, a moment later. Throws an error if there’s real trouble. */
  async isThere() {
    throw new Error('Each need has its own way')
  }
}

/** \`missing\` has the names of all that are missing. */
class Answer {
  constructor(status, missing) {
    this.status = status
    this.missing = missing
  }
}

module.exports = { Need, Answer }
` }),
      ],
      starter: code(`
class Readiness {
  private final List<Need> needs;

  Readiness(List<Need> needs) {
    this.needs = needs;
  }

  Answer look() {
    return new Answer(200, List.of());
  }
}
`, `
const { Answer } = require('./need')

class Readiness {
  #needs

  constructor(needs) {
    this.#needs = needs
  }

  async look() {
    return new Answer(200, [])
  }
}

module.exports = { Readiness }
`),
      solution: code(`
class Readiness {
  private static final int PATIENCE = 3;

  private final List<Need> needs;
  /** How often in a row somebody wasn't there. In the beginning, nobody was. */
  private final Map<String, Integer> misses = new HashMap<>();

  Readiness(List<Need> needs) {
    this.needs = needs;
  }

  Answer look() {
    int status = 200;
    List<String> missing = new ArrayList<>();
    for (Need need : needs) {
      int count = isThere(need) ? 0 : misses.getOrDefault(need.name(), PATIENCE) + 1;
      misses.put(need.name(), count);
      if (count < PATIENCE) continue;
      missing.add(need.name());
      if (need.must()) status = 503;
    }
    return new Answer(status, missing);
  }

  private boolean isThere(Need need) {
    try {
      return need.isThere();
    } catch (RuntimeException e) {
      return false;
    }
  }
}
`, `
const { Answer } = require('./need')

const PATIENCE = 3

class Readiness {
  #needs
  /** How often in a row somebody wasn’t there. In the beginning, nobody was. */
  #misses = new Map()

  constructor(needs) {
    this.#needs = needs
  }

  async look() {
    let status = 200
    const missing = []
    for (const need of this.#needs) {
      const count = (await isThere(need)) ? 0 : (this.#misses.get(need.name) ?? PATIENCE) + 1
      this.#misses.set(need.name, count)
      if (count < PATIENCE) continue
      missing.push(need.name)
      if (need.must) status = 503
    }
    return new Answer(status, missing)
  }
}

async function isThere(need) {
  try {
    return await need.isThere()
  } catch {
    return false
  }
}

module.exports = { Readiness }
`),
      tests: [
        check('Everything is there', async t => {
          const { look } = await readiness(t, ['database', true], ['weather', false])
          t.assert.equal(await look(), [200, []], 'the status and what’s missing')
        }, { with: [NEED] }),
        check('Not there yet', async t => {
          const { database, weather, look } = await readiness(t, ['database', true], ['weather', false])
          await database.set('away')
          await weather.set('away')
          t.assert.equal(await look(), [503, ['database', 'weather']], 'the status and what’s missing, right after the start, when nothing is there yet,')
          await database.set('there')
          t.assert.equal(await look(), [200, ['weather']], 'the same, once the database is there, but not the weather, which isn’t a must,')
        }, { with: [NEED] }),
        check('Just a hiccup', async t => {
          const { database, look } = await readiness(t, ['database', true])
          const heard = []
          for (const state of ['there', 'away', 'away', 'there', 'away', 'away']) { await database.set(state); heard.push((await look())[0]) }
          t.assert.equal(heard, [200, 200, 200, 200, 200, 200], 'the statuses, when the database is there, away twice, there, and away twice again,')
        }, { with: [NEED] }),
        check('Really away', async t => {
          const { database, look } = await readiness(t, ['database', true])
          const heard = []
          for (const state of ['there', 'away', 'away', 'away', 'away', 'there', 'away']) { await database.set(state); heard.push((await look())[0]) }
          t.assert.equal(heard, [200, 200, 200, 503, 503, 200, 200], 'the statuses, when the database is there, away four times, there, and away once,')
        }, { with: [NEED] }),
        check('An error means it isn’t there', async t => {
          const { database, bank, look } = await readiness(t, ['bank', false], ['database', true])
          await bank.set('broken')
          t.assert.equal(await look(), [200, ['bank']], 'the status and what’s missing, when the bank throws an error, and isn’t a must,')
          await database.set('broken')
          await look()
          await look()
          t.assert.equal(await look(), [503, ['bank', 'database']], 'the same, after the database has thrown an error three times,')
        }, { with: [NEED] }),
      ],
    },
    {
      name: 'A voucher for the museum shop', file: either('Vouchers.java', 'vouchers.js'),
      task: 'Write `Vouchers(stamp, spent)`. `write(number, cents)` gives back a code such as `“17.2500.”`, followed by the stamp of `“17.2500”`. `redeem(code)` gives back the cents, but each voucher works only once. It throws `BadVoucher` if there aren’t exactly three parts, if the stamp doesn’t fit, or if the voucher is spent already. Somebody who tries to forge number 17 must not spoil the real one. And two people with the same code can come at the same moment.',
      given: [
        file('Stamp.java stamp.js', `
/** Works out a stamp for a text. Without the secret, nobody can. */
class Stamp {
  private final SecretKeySpec key;

  Stamp(String secret) {
    key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  /** The stamp has only letters, digits, - and _ in it. */
  String of(String text) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(key);
      return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  boolean fits(String text, String stamp) {
    return MessageDigest.isEqual(of(text).getBytes(StandardCharsets.UTF_8), stamp.getBytes(StandardCharsets.UTF_8));
  }
}
`, `
const { createHmac, timingSafeEqual } = require('node:crypto')

/** Works out a stamp for a text. Without the secret, nobody can. */
class Stamp {
  #secret

  constructor(secret) {
    this.#secret = secret
  }

  /** The stamp has only letters, digits, - and _ in it. */
  of(text) {
    return createHmac('sha256', this.#secret).update(text).digest('base64url')
  }

  fits(text, stamp) {
    const [own, other] = [Buffer.from(this.of(text)), Buffer.from(stamp)]
    return own.length === other.length && timingSafeEqual(own, other)
  }
}

module.exports = { Stamp }
`),
        file('Spent.java spent.js', `
/** The numbers of all vouchers that somebody has used. */
class Spent {
  private final Set<String> numbers = ConcurrentHashMap.newKeySet();

  boolean has(String number) {
    return numbers.contains(number);
  }

  /** Gives back false if it's in here already. It looks and writes in one step. */
  boolean add(String number) {
    return numbers.add(number);
  }
}

class BadVoucher extends RuntimeException {
  BadVoucher(String message) {
    super(message);
  }
}
`, `
/** The numbers of all vouchers that somebody has used. */
class Spent {
  #numbers = new Set()

  async has(number) {
    return this.#numbers.has(number)
  }

  /** Gives back false if it’s in here already. It looks and writes in one step. */
  async add(number) {
    if (this.#numbers.has(number)) return false
    this.#numbers.add(number)
    return true
  }
}

class BadVoucher extends Error {}

module.exports = { Spent, BadVoucher }
`),
      ],
      starter: code(`
class Vouchers {
  private final Stamp stamp;
  private final Spent spent;

  Vouchers(Stamp stamp, Spent spent) {
    this.stamp = stamp;
    this.spent = spent;
  }

  String write(int number, int cents) {
    return number + "." + cents + ".";
  }

  int redeem(String code) {
    return 0;
  }
}
`, `
const { BadVoucher } = require('./spent')

class Vouchers {
  #stamp
  #spent

  constructor(stamp, spent) {
    this.#stamp = stamp
    this.#spent = spent
  }

  write(number, cents) {
    return \`\${number}.\${cents}.\`
  }

  async redeem(code) {
    return 0
  }
}

module.exports = { Vouchers }
`),
      solution: code(`
class Vouchers {
  private final Stamp stamp;
  private final Spent spent;

  Vouchers(Stamp stamp, Spent spent) {
    this.stamp = stamp;
    this.spent = spent;
  }

  String write(int number, int cents) {
    String content = number + "." + cents;
    return content + "." + stamp.of(content);
  }

  int redeem(String code) {
    String[] parts = code.split("\\\\.", -1);
    if (parts.length != 3) throw new BadVoucher("That isn't a voucher");
    if (!stamp.fits(parts[0] + "." + parts[1], parts[2])) throw new BadVoucher("Somebody has changed this voucher");
    if (!spent.add(parts[0])) throw new BadVoucher("This voucher is spent");
    return Integer.parseInt(parts[1]);
  }
}
`, `
const { BadVoucher } = require('./spent')

class Vouchers {
  #stamp
  #spent

  constructor(stamp, spent) {
    this.#stamp = stamp
    this.#spent = spent
  }

  write(number, cents) {
    const content = \`\${number}.\${cents}\`
    return \`\${content}.\${this.#stamp.of(content)}\`
  }

  async redeem(code) {
    const parts = code.split('.')
    if (parts.length !== 3) throw new BadVoucher('That isn’t a voucher')
    const [number, cents, stamp] = parts
    if (!this.#stamp.fits(\`\${number}.\${cents}\`, stamp)) throw new BadVoucher('Somebody has changed this voucher')
    if (!(await this.#spent.add(number))) throw new BadVoucher('This voucher is spent')
    return Number(cents)
  }
}

module.exports = { Vouchers }
`),
      tests: [
        check('Written and redeemed', async t => {
          const v = await shop(t)
          const text = await v.write(17, 2500)
          t.assert.ok(/^17\.2500\.[\w-]{43}$/.test(text), `The code should be 17.2500, a dot, and the stamp of 17.2500. This one was ${text}`)
          t.assert.equal([await v.redeem(text), await v.redeem(await v.write(18, 500))], [2500, 500], 'the cents of two vouchers')
        }),
        check('Only once', async t => {
          const v = await shop(t)
          const text = await v.write(17, 2500)
          await v.redeem(text)
          await isBad(t, v, text, 'A voucher that’s spent already')
        }),
        check('Somebody wants more', async t => {
          const v = await shop(t)
          const text = await v.write(17, 2500)
          await isBad(t, v, text.replace('2500', '9900'), 'A voucher for 25 euros that somebody has changed to 99')
          await isBad(t, v, text.replace('17', '18'), 'A voucher with another number')
          t.assert.equal(await v.redeem(text), 2500, 'the cents of the real voucher after that')
        }),
        check('A stamp of their own', async t => {
          const v = await shop(t)
          await isBad(t, v, await (await shop(t, 'a guess')).write(17, 9900), 'A voucher with somebody else’s stamp')
          t.assert.equal(await v.redeem(await v.write(17, 2500)), 2500, 'the cents of the real number 17 after that')
        }),
        check('That’s not even a voucher', async t => {
          const v = await shop(t)
          const text = await v.write(17, 2500)
          for (const [bad, what] of [['', 'An empty code'], ['17.2500', 'A code without a stamp'], ['17.2500.', 'A code with an empty stamp'], [`${text}.`, 'A code with a dot too many']]) await isBad(t, v, bad, what)
        }),
        check('Two people, one voucher', t => t.together({
          start: async x => { const v = await shop(x); return { v, text: await v.write(17, 2500) } },
          callers: [['Ann', x => x.v.redeem(x.text)], ['Ben', x => x.v.redeem(x.text)]],
          judge: results => {
            const paid = results.filter(r => !r.error).length
            return paid === 1 ? null : `Ann and Ben came with the same voucher at the same moment, and it worked for ${paid === 2 ? 'both' : 'nobody'}. It should work for one of them.`
          },
        })),
      ],
    },
    {
      name: 'Your turn at 10:17', file: either('Slots.java', 'slots.js'),
      task: 'In front of a famous painting, there’s room for only a few people a minute. So everybody gets a minute of their own, and doesn’t have to stand in line. Write `Slots(perMinute, clock)`. `come(visitor)` gives them the first minute that still has room, from this one on. It gives back how many seconds it is until that minute begins, or `0` if it has begun. Whoever comes again still has the same minute. A minute that nobody wanted is gone. If ten minutes were empty, there still aren’t more people let in at once.',
      given: [
        file('Clock.java clock.js', `
interface Clock {
  /** In seconds. A new minute begins at 0, 60, 120, and so on. */
  long now();
}
`, `
class Clock {
  /** In seconds. A new minute begins at 0, 60, 120, and so on. */
  now() {
    return Math.floor(Date.now() / 1000)
  }
}

module.exports = { Clock }
`),
      ],
      starter: code(`
class Slots {
  private final int perMinute;
  private final Clock clock;

  Slots(int perMinute, Clock clock) {
    this.perMinute = perMinute;
    this.clock = clock;
  }

  long come(String visitor) {
    return 0;
  }
}
`, `
class Slots {
  #perMinute
  #clock

  constructor(perMinute, clock) {
    this.#perMinute = perMinute
    this.#clock = clock
  }

  come(visitor) {
    return 0
  }
}

module.exports = { Slots }
`),
      solution: code(`
class Slots {
  private final int perMinute;
  private final Clock clock;
  private final Map<String, Long> minutes = new HashMap<>();
  /** The last minute that somebody has, and how many have it. */
  private long last = 0;
  private int taken = 0;

  Slots(int perMinute, Clock clock) {
    this.perMinute = perMinute;
    this.clock = clock;
  }

  synchronized long come(String visitor) {
    long now = clock.now();
    long minute = minutes.computeIfAbsent(visitor, v -> next(now / 60));
    return Math.max(0, minute * 60 - now);
  }

  private long next(long current) {
    if (last < current) {
      last = current;
      taken = 0;
    }
    if (taken == perMinute) {
      last++;
      taken = 0;
    }
    taken++;
    return last;
  }
}
`, `
class Slots {
  #perMinute
  #clock
  #minutes = new Map()
  /** The last minute that somebody has, and how many have it. */
  #last = 0
  #taken = 0

  constructor(perMinute, clock) {
    this.#perMinute = perMinute
    this.#clock = clock
  }

  come(visitor) {
    const now = this.#clock.now()
    if (!this.#minutes.has(visitor)) this.#minutes.set(visitor, this.#next(Math.floor(now / 60)))
    return Math.max(0, this.#minutes.get(visitor) * 60 - now)
  }

  #next(current) {
    if (this.#last < current) {
      this.#last = current
      this.#taken = 0
    }
    if (this.#taken === this.#perMinute) {
      this.#last++
      this.#taken = 0
    }
    this.#taken++
    return this.#last
  }
}

module.exports = { Slots }
`),
      tests: [
        check('Two a minute', async t => {
          const { slots } = await museum(t, 2)
          t.assert.equal(await all(slots, 'Ann', 'Ben', 'Cem', 'Dee', 'Eva'), [0, 0, 60, 60, 120], 'the seconds for five people, with room for two a minute,')
        }, { with: [CLOCK] }),
        check('In the middle of a minute', async t => {
          const { clock, slots } = await museum(t, 1)
          await clock.forward(45)
          t.assert.equal(await all(slots, 'Ann', 'Ben', 'Cem'), [0, 15, 75], 'the seconds for three people, 45 seconds after the full minute, with room for one a minute,')
        }, { with: [CLOCK] }),
        check('Somebody asks again', async t => {
          const { clock, slots } = await museum(t, 1)
          await all(slots, 'Ann', 'Ben', 'Cem')
          await clock.forward(50)
          t.assert.equal(await all(slots, 'Cem', 'Ben', 'Ann', 'Dee'), [70, 10, 0, 130], 'the seconds for Cem, Ben and Ann, who ask again after 50 seconds, and for Dee, who is new,')
          await clock.forward(20)
          t.assert.equal(await all(slots, 'Ben', 'Ann'), [0, 0], 'the seconds for Ben and Ann, 20 seconds later,')
        }, { with: [CLOCK] }),
        check('Nobody came for a while', async t => {
          const { clock, slots } = await museum(t, 2)
          await slots.come('Ann')
          await clock.forward(600)
          t.assert.equal(await all(slots, 'Ben', 'Cem', 'Dee', 'Eva', 'Fay'), [0, 0, 60, 60, 120], 'the seconds for five people, after ten minutes without anybody,')
        }, { with: [CLOCK] }),
        check('Two people, one last place', t => t.together({
          start: async x => ({ slots: await x.make('Slots', 1, await x.make('TestClock')) }),
          callers: [['Ann', x => x.slots.come('Ann')], ['Ben', x => x.slots.come('Ben')]],
          judge: results => {
            const failed = results.find(r => r.error)
            if (failed) return `One of the two got an error: ${failed.error.type}.`
            const seconds = results.map(r => r.value).sort((a, b) => a - b)
            return seconds.join() === '0,60' ? null : `There’s room for one a minute. Two people came at the same moment, and heard ${seconds.join(' and ')}. It should be 0 and 60.`
          },
        }), { with: [CLOCK] }),
      ],
    },
    {
      kind: 'traffic', name: 'The evening of the election',
      task: 'The polls have closed, and 9,000 requests a second come in. Most people look at the results of a few big towns, and some load the map. All evening, towns send in their votes, and as soon as they do, people should see them. You may show old numbers for at most 10 of 1,000 looks. If a server or the database breaks, people should hardly notice. You have $450 a month.',
      scene: ELECTION, shop: ['cdn', 'server', 'cache', 'copy'],
      starter: draw('balancer', 'server', 'server', 'database'),
      solution: draw('cdn', 'balancer', 'server', 'server', 'server', 'server', 'database', ['cache', { keep: 600, forget: 1 }]),
      tests: [
        fast(95, 120), working(999), fresh(10),
        breaking('server'),
        breaking('database', { of: 970, name: 'The database breaks, and people can still look' }),
        atMost(450),
      ],
    },
  ],
}
