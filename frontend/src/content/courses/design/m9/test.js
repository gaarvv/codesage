// The test of module 9: queues, trying again, and what to do when somebody else is down.
import { atMost, breaking, fast, soon, working } from '../../../../traffic/goals.js'
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { own, together, written } from '../../sql/parts.js'
import { draw } from '../drawn.js'
import { check, code, file } from '../parts.js'

// ---- Our own classes, for the checks ----
const SCREENS = file('TestScreen.java test-screen.js', `
/** A screen that remembers what it has shown. */
class TestScreen implements Screen {
  private final List<String> shown = new ArrayList<>();

  @Override
  public void show(String text) {
    shown.add(text);
  }

  List<String> shown() {
    return shown;
  }
}
`, `
/** A screen that remembers what it has shown. */
class TestScreen {
  #shown = []

  show(text) {
    this.#shown.push(text)
  }

  shown() {
    return this.#shown
  }
}

module.exports = { TestScreen }
`)
const PHOTOS = file('TestStudio.java test-studio.js', `
/** A slow studio. It counts how many photos it's working on, and it can be out of order. */
class TestStudio implements Studio {
  private final AtomicInteger inside = new AtomicInteger();
  private final AtomicInteger most = new AtomicInteger();
  private volatile boolean broken = false;

  void broken(boolean broken) {
    this.broken = broken;
  }

  @Override
  public String shrink(String photo) {
    int now = inside.incrementAndGet();
    most.accumulateAndGet(now, Math::max);
    try {
      Thread.sleep(300);
    } catch (InterruptedException e) {
      throw new IllegalStateException(e);
    }
    inside.decrementAndGet();
    if (broken) throw new IllegalStateException("The studio is out of order");
    return "small " + photo;
  }

  int most() {
    return most.get();
  }
}
`, `
/** A slow studio. It counts how many photos it’s working on, and it can be out of order. */
class TestStudio {
  #inside = 0
  #most = 0
  #broken = false

  broken(broken) {
    this.#broken = broken
  }

  async shrink(photo) {
    this.#inside++
    this.#most = Math.max(this.#most, this.#inside)
    await new Promise(done => setTimeout(done, 5))
    this.#inside--
    if (this.#broken) throw new Error('The studio is out of order')
    return \`small \${photo}\`
  }

  most() {
    return this.#most
  }
}

module.exports = { TestStudio }
`)

const platform = async t => {
  const screen = await t.make('TestScreen')
  return { screen, news: await t.make('InOrder', screen) }
}
const studio = async (t, places) => {
  const work = await t.make('TestStudio')
  return { work, desk: await t.make('PhotoDesk', work, places) }
}

const CARDS = together(
  own('cards', 'Everybody’s points', [['name', 'text primary key'], ['points', 'int not null']], [['Ann', 40], ['Ben', 15]]),
  own('handled', 'The ids of all messages that are done', [['id', 'text primary key'], ['at', 'timestamptz not null default now()']], [['trip-7', '2026-03-04 09:00'], ['trip-8', '2026-03-04 09:20']]),
)

/** People send in photos, and somebody else makes them small. */
const PHOTO_DAY = {
  people: 240, distance: 40,
  asks: [{ id: 'photo', name: 'Send in a photo', share: 1, writes: 1, later: true }],
  things: { count: 100_000, skew: 0.6, kb: 1 },
  outside: { name: 'Photo studio', can: 200, ms: 400 },
}

export default {
  questions: [
    ask('Somebody orders a photo book. Printing takes half a minute. What should the answer be?',
      ['At once: “We have your order, it’s number 812”', 'After half a minute: “It’s printed”', 'At once: “It’s printed”', 'Nothing, they’ll see it in the mail'],
      'Write it down, and answer. The second one makes everybody wait, and the third one is a lie if the paper gets stuck.'),
    ask('What does a queue between two systems change?',
      ['The first one doesn’t have to wait for the second one, and doesn’t notice when it’s away', 'All work is done faster', 'Nothing can fail any more', 'Each message arrives exactly once'],
      'The work takes as long as before. But it’s done when there’s time for it, and nobody stands next to it.'),
    ask('All day long, 100 jobs a second come in, and the workers do 80. What will the queue do?',
      ['It grows for as long as this goes on', 'It gets a little longer, and stays there', 'It makes the workers faster', 'It hands out the jobs evenly, so that it works out'],
      'A queue helps with a peak, because after it there’s time to catch up. If it’s always too much, you need more workers, or fewer jobs.'),
    ask('A queue is full. What’s the best thing to do with the next job?',
      ['Refuse it at once, and say so', 'Accept it, and throw it away', 'Throw away the oldest job for it', 'Have everybody wait until there’s room'],
      'Whoever hears a clear no can come back later. If you accept it and lose it, they’ll never know.'),
    ask('Which of these failures are worth another try?',
      ['“I’m too busy right now”', '“There’s no such address”', '“You’re not allowed to do that”', '“I don’t understand this date”'],
      'Only the first one is about now. The other three will be the same tomorrow, so it’s better to tell somebody.'),
    ask('Why should the breaks between two tries get longer and longer?',
      ['Whoever is down gets time to come back, and isn’t buried under new tries', 'It saves memory', 'So that the tries stay in order', 'Because it’s sent faster that way'],
      'A short hiccup is over after the first break. If it takes longer, trying more often doesn’t help anybody.'),
    ask('1,000 cash desks lose the connection at the same moment. All of them wait for 10, 20 and 40 seconds. What’s missing?',
      ['A little chance in each break, so that they don’t all come back at once', 'A longer first break', 'More tries', 'Nothing, that’s what you should do'],
      'With the same breaks, they knock at the door together each time. If each of them waits for a slightly different time, they’re spread out.'),
    ask('You send a payment, and no answer comes. What do you know?',
      ['Nothing: it may have worked, or not', 'It didn’t work', 'It worked, only the answer is missing', 'It’s still on its way'],
      'That’s why you send it again with the same id. If it had worked, the other side recognises it, and does nothing.'),
    ask('How does the other side find out that a message is one it had before?',
      ['By an id that the sender chose, and that stays the same', 'By its contents', 'By the time it arrives', 'By a new number for each try'],
      'Two orders can have the same contents and still be two orders. And with a new number for each try, each try looks new.'),
    ask('What’s wrong here?',
      ['If adding the points fails, the next try is thrown away', 'The points are added twice', 'The id should be a number', 'Nothing, this is fine'],
      'The id is written down before the work is done. If something breaks in between, everybody believes it’s done, but it isn’t.',
      either(`void handle(Message message) {
  if (!done.add(message.id())) return; // Seen before
  book.add(message.name(), message.points());
}`, `async handle({ id, name, points }) {
  if (this.#done.has(id)) return // Seen before
  this.#done.add(id)
  await this.#book.add(name, points)
}`)),
    ask('An order is saved, and then a message about it goes to a queue. When can that go wrong?',
      ['If the program dies in between: the order is there, but nobody hears of it', 'Never, if you save the order first', 'Only if two people order at once', 'Only if the queue is full'],
      'And the other way round, there’d be a message about an order that doesn’t exist. So the message goes into the same database, in the same transaction, and from there to the queue.'),
    ask('A worker takes a job out of the queue, and then the power goes out. What should happen to the job?',
      ['After a while, another worker gets it', 'It’s gone, that can’t be helped', 'It waits until this worker is back', 'All other workers stop until somebody has a look'],
      'That’s why a job isn’t deleted when it’s taken, only when it’s done. Until then, it’s hidden for a few minutes.'),
    ask('A worker needs six minutes for a job, but it’s only hidden for five. What happens?',
      ['A second worker does it, too', 'The job gets lost', 'The first worker is stopped', 'The queue is full'],
      'So hide it for much longer than it usually takes. And since it can still happen, doing it twice must not hurt.'),
    ask('What does a circuit breaker do?',
      ['After some failures, it says no at once for a while, instead of asking', 'It asks until an answer comes', 'It switches to another database', 'It turns off the server when it gets too hot'],
      'Nobody waits for an answer that won’t come, and the other side gets a rest. After the break, one question finds out how things are.'),
    ask('A job has failed five times, and it’s given up. Where should it go?',
      ['On a list that somebody looks at', 'Back to the end of the queue', 'Into the bin', 'To another worker, at once'],
      'This list is called a dead letter queue. If you put the job back, it’ll fail for ever. If you throw it away, a customer waits for nothing.'),
  ],
  tasks: [
    {
      name: 'News in the right order', file: either('InOrder.java', 'in-order.js'),
      task: 'The news for the platform comes in numbers 1, 2, 3 and so on. But several workers bring it, so 3 can arrive before 2, and some of it comes twice. Write `InOrder(screen)`. `receive(number, text)` shows each piece of news once, and always in order. What comes too early waits, and is shown as soon as everything before it was there. `missing()` is the number that it’s waiting for next.',
      given: [file('Screen.java screen.js', `
interface Screen {
  void show(String text);
}
`, `
/** This only shows what a screen can do. */
class Screen {
  show(text) {
    throw new Error('Every screen needs a show of its own')
  }
}

module.exports = { Screen }
`)],
      starter: code(`
class InOrder {
  private final Screen screen;

  InOrder(Screen screen) {
    this.screen = screen;
  }

  void receive(int number, String text) {
    screen.show(text);
  }

  int missing() {
    return 1;
  }
}
`, `
class InOrder {
  #screen

  constructor(screen) {
    this.#screen = screen
  }

  receive(number, text) {
    this.#screen.show(text)
  }

  missing() {
    return 1
  }
}

module.exports = { InOrder }
`),
      solution: code(`
class InOrder {
  private final Screen screen;
  private final Map<Integer, String> early = new HashMap<>();
  private int next = 1;

  InOrder(Screen screen) {
    this.screen = screen;
  }

  synchronized void receive(int number, String text) {
    if (number < next) return; // It was shown before.
    early.put(number, text);
    while (early.containsKey(next)) {
      screen.show(early.remove(next));
      next++;
    }
  }

  synchronized int missing() {
    return next;
  }
}
`, `
class InOrder {
  #screen
  #early = new Map()
  #next = 1

  constructor(screen) {
    this.#screen = screen
  }

  receive(number, text) {
    if (number < this.#next) return // It was shown before.
    this.#early.set(number, text)
    while (this.#early.has(this.#next)) {
      this.#screen.show(this.#early.get(this.#next))
      this.#early.delete(this.#next)
      this.#next++
    }
  }

  missing() {
    return this.#next
  }
}

module.exports = { InOrder }
`),
      tests: [
        check('In order, it’s shown at once', async t => {
          const { screen, news } = await platform(t)
          t.assert.equal(await news.missing(), 1, 'the number it waits for at the beginning')
          await news.receive(1, 'Doors open')
          await news.receive(2, 'Doors close')
          t.assert.equal([await t.read(screen, 'shown'), await news.missing()], [['Doors open', 'Doors close'], 3], 'what was shown, and the number it waits for next,')
        }, { with: [SCREENS] }),
        check('What’s too early has to wait', async t => {
          const { screen, news } = await platform(t)
          await news.receive(3, 'Three')
          await news.receive(2, 'Two')
          t.assert.equal([await t.read(screen, 'shown'), await news.missing()], [[], 1], 'what was shown before number 1 was there, and the number it waits for,')
          await news.receive(1, 'One')
          t.assert.equal([await t.read(screen, 'shown'), await news.missing()], [['One', 'Two', 'Three'], 4], 'what was shown when number 1 came, and the number it waits for,')
        }, { with: [SCREENS] }),
        check('It only goes on until the next gap', async t => {
          const { screen, news } = await platform(t)
          for (const n of [5, 2, 1]) await news.receive(n, `News ${n}`)
          t.assert.equal([await t.read(screen, 'shown'), await news.missing()], [['News 1', 'News 2'], 3], 'what was shown when 5, 2 and 1 had come, and the number it waits for,')
          for (const n of [4, 3]) await news.receive(n, `News ${n}`)
          t.assert.equal([await t.read(screen, 'shown'), await news.missing()], [['News 1', 'News 2', 'News 3', 'News 4', 'News 5'], 6], 'what was shown when 4 and 3 had come, too, and the number it waits for,')
        }, { with: [SCREENS] }),
        check('What comes twice is shown once', async t => {
          const { screen, news } = await platform(t)
          for (const n of [1, 1, 3, 3, 2, 3, 1, 2]) await news.receive(n, `News ${n}`)
          t.assert.equal([await t.read(screen, 'shown'), await news.missing()], [['News 1', 'News 2', 'News 3'], 4], 'what was shown when 1, 1, 3, 3, 2, 3, 1 and 2 had come, and the number it waits for,')
        }, { with: [SCREENS] }),
      ],
    },
    {
      name: 'Borrow a job', file: either('JobQueue.java', 'job-queue.js'),
      task: 'Workers can die in the middle of a job. So they only borrow it. Write `JobQueue`. `add(job)` puts a job at the end. `take(now)` gives out the first job that’s free, and for the next 60 seconds nobody else gets it. If there is none, it gives back `null`. `done(job)` takes it out for good. If that never comes, the job is free again after the 60 seconds, in its old place. After it was given out three times and never finished, nobody gets it any more, and it’s in the list `dead(now)` instead. Every job has another name.',
      starter: code(`
class JobQueue {
  private final List<String> jobs = new ArrayList<>();

  void add(String job) {
    jobs.add(job);
  }

  String take(long now) {
    return jobs.isEmpty() ? null : jobs.remove(0);
  }

  void done(String job) {
  }

  List<String> dead(long now) {
    return List.of();
  }
}
`, `
class JobQueue {
  #jobs = []

  add(job) {
    this.#jobs.push(job)
  }

  take(now) {
    return this.#jobs.shift() ?? null
  }

  done(job) {
  }

  dead(now) {
    return []
  }
}

module.exports = { JobQueue }
`),
      solution: code(`
class JobQueue {
  private static final int MOST_TIMES = 3;
  private static final long HIDDEN = 60;

  private static class Entry {
    int times = 0;
    long freeAt = 0;
  }

  private final Map<String, Entry> jobs = new LinkedHashMap<>();

  synchronized void add(String job) {
    jobs.put(job, new Entry());
  }

  synchronized String take(long now) {
    for (Map.Entry<String, Entry> job : jobs.entrySet()) {
      Entry entry = job.getValue();
      if (entry.freeAt > now || entry.times >= MOST_TIMES) continue;
      entry.times++;
      entry.freeAt = now + HIDDEN;
      return job.getKey();
    }
    return null;
  }

  synchronized void done(String job) {
    jobs.remove(job);
  }

  /** The third worker may still be busy. So it's only dead when its time is up. */
  synchronized List<String> dead(long now) {
    List<String> dead = new ArrayList<>();
    for (Map.Entry<String, Entry> job : jobs.entrySet()) {
      if (job.getValue().times >= MOST_TIMES && job.getValue().freeAt <= now) dead.add(job.getKey());
    }
    return dead;
  }
}
`, `
const MOST_TIMES = 3
const HIDDEN = 60

class JobQueue {
  #jobs = [] // { job, times, freeAt }

  add(job) {
    this.#jobs.push({ job, times: 0, freeAt: 0 })
  }

  take(now) {
    const next = this.#jobs.find(({ times, freeAt }) => freeAt <= now && times < MOST_TIMES)
    if (!next) return null
    next.times++
    next.freeAt = now + HIDDEN
    return next.job
  }

  done(job) {
    this.#jobs = this.#jobs.filter(entry => entry.job !== job)
  }

  /** The third worker may still be busy. So it’s only dead when its time is up. */
  dead(now) {
    return this.#jobs.filter(({ times, freeAt }) => times >= MOST_TIMES && freeAt <= now).map(({ job }) => job)
  }
}

module.exports = { JobQueue }
`),
      tests: [
        check('The first one first, and each only once', async t => {
          const queue = await t.make('JobQueue')
          t.assert.equal(await queue.take(100), null, 'a job from an empty queue')
          for (const job of ['A', 'B']) await queue.add(job)
          t.assert.equal([await queue.take(100), await queue.take(100), await queue.take(100)], ['A', 'B', null], 'three jobs in a row, when there are two,')
        }),
        check('If nobody finishes it, it’s free again', async t => {
          const queue = await t.make('JobQueue')
          for (const job of ['A', 'B']) await queue.add(job)
          await queue.take(100)
          t.assert.equal([await queue.take(159), await queue.take(160)], ['B', 'A'], 'the jobs after 59 and after 60 seconds, when the worker with job A has died,')
        }),
        check('It comes back to its old place', async t => {
          const queue = await t.make('JobQueue')
          for (const job of ['Paint', 'Clean', 'Bake', 'Repair']) await queue.add(job)
          await queue.take(100)
          t.assert.equal([await queue.take(200), await queue.take(200), await queue.take(200)], ['Paint', 'Clean', 'Bake'], 'the next three jobs, when the time for “Paint” is up and nobody has had “Clean”, “Bake” and “Repair”,')
        }),
        check('What’s done stays done', async t => {
          const queue = await t.make('JobQueue')
          for (const job of ['A', 'B']) await queue.add(job)
          await queue.take(100)
          await queue.done('A')
          t.assert.equal([await queue.take(500), await queue.take(500), await queue.dead(5000)], ['B', null, []], 'the next two jobs after job A was done, and the dead ones,')
        }),
        check('After three times, it’s dead', async t => {
          const queue = await t.make('JobQueue')
          await queue.add('Bad')
          await queue.add('Good')
          t.assert.equal([await queue.take(0), await queue.take(100), await queue.take(200)], ['Bad', 'Bad', 'Bad'], 'the first job, whenever its time is up,')
          t.assert.equal(await queue.dead(259), [], 'the dead jobs, while the third worker may still be busy with it,')
          t.assert.equal([await queue.dead(260), await queue.take(300), await queue.take(300)], [['Bad'], 'Good', null], 'the dead jobs after that, and the next two that are given out,')
        }),
        check('Even the third worker can finish it', async t => {
          const queue = await t.make('JobQueue')
          await queue.add('A')
          for (const now of [0, 100, 200]) await queue.take(now)
          await queue.done('A')
          t.assert.equal(await queue.dead(1000), [], 'the dead jobs, when the third worker was done in time,')
        }),
        check('Two workers at the same moment', t => t.together({
          start: async x => { const queue = await x.make('JobQueue'); await queue.add('A'); await queue.add('B'); return queue },
          callers: [['The first worker', queue => queue.take(100)], ['The second worker', queue => queue.take(100)]],
          judge: results => {
            const got = results.map(r => r.value).sort()
            return got[0] === 'A' && got[1] === 'B' ? null : `There were two jobs, A and B, and two workers. They got ${results.map(r => r.value ?? 'nothing').join(' and ')}.`
          },
        })),
      ],
    },
    {
      name: 'Not everybody at once', file: either('PhotoDesk.java', 'photo-desk.js'),
      task: 'Making a photo small is slow. If too many people want that at once, the whole server stands still. Write `PhotoDesk(studio, places)`. `shrink(photo)` has the studio do it, and gives back the result. But never more than `places` photos at the same time: whoever comes when all places are taken gets an error at once, and doesn’t wait. When a photo is done, its place is free again, also if the studio threw an error. That error goes to whoever asked.',
      given: [file('Studio.java studio.js', `
/** It's slow, and it throws an error if it's out of order. */
interface Studio {
  String shrink(String photo);
}
`, `
/** It’s slow, and it throws an error if it’s out of order. This only shows what a studio can do. */
class Studio {
  async shrink(photo) {
    throw new Error('Every studio needs a shrink of its own')
  }
}

module.exports = { Studio }
`)],
      starter: code(`
class PhotoDesk {
  private final Studio studio;
  private final int places;

  PhotoDesk(Studio studio, int places) {
    this.studio = studio;
    this.places = places;
  }

  String shrink(String photo) {
    return studio.shrink(photo);
  }
}
`, `
class PhotoDesk {
  #studio
  #places

  constructor(studio, places) {
    this.#studio = studio
    this.#places = places
  }

  async shrink(photo) {
    return this.#studio.shrink(photo)
  }
}

module.exports = { PhotoDesk }
`),
      solution: code(`
class PhotoDesk {
  private final Studio studio;
  private final int places;
  private int taken = 0;

  PhotoDesk(Studio studio, int places) {
    this.studio = studio;
    this.places = places;
  }

  /** The lock is only for the counting. The slow part happens without it. */
  String shrink(String photo) {
    comeIn();
    try {
      return studio.shrink(photo);
    } finally {
      leave();
    }
  }

  private synchronized void comeIn() {
    if (taken >= places) throw new IllegalStateException("All places are taken. Please try again in a moment");
    taken++;
  }

  private synchronized void leave() {
    taken--;
  }
}
`, `
class PhotoDesk {
  #studio
  #places
  #taken = 0

  constructor(studio, places) {
    this.#studio = studio
    this.#places = places
  }

  async shrink(photo) {
    if (this.#taken >= this.#places) throw new Error('All places are taken. Please try again in a moment')
    this.#taken++
    try {
      return await this.#studio.shrink(photo)
    } finally {
      this.#taken--
    }
  }
}

module.exports = { PhotoDesk }
`),
      tests: [
        check('One after the other, everybody gets their photo', async t => {
          const { desk } = await studio(t, 1)
          for (const photo of ['cat', 'dog', 'owl']) t.assert.equal(await desk.shrink(photo), `small ${photo}`, `the ${photo}, with one place`)
        }, { with: [PHOTOS] }),
        check('If something breaks, the place is free again', async t => {
          const { work, desk } = await studio(t, 2)
          await work.broken(true)
          for (let i = 1; i <= 5; i++) {
            const { message } = await t.refusal(() => desk.shrink('cat'), 'A photo while the studio is out of order')
            t.assert.ok(message === 'The studio is out of order', `The studio is out of order, but at try ${i}, somebody was told: “${message}”. Nobody else was there.`)
          }
          await work.broken(false)
          t.assert.equal(await desk.shrink('cat'), 'small cat', 'the photo when the studio works again')
        }, { with: [PHOTOS] }),
        check('Whoever is too many gets a no at once', t => t.together({
          start: x => studio(x, 1),
          callers: [['Ann', x => x.desk.shrink('cat')], ['Ben', x => x.desk.shrink('dog')]],
          judge: async (results, { work }) => {
            if (await work.most() > 1) return 'There’s one place, but the studio worked on two photos at the same time.'
            return results[0].error && results[1].error ? 'There was one place, but nobody got it.' : null
          },
        }), { with: [PHOTOS] }),
        check('With two places, two get in', t => t.together({
          start: x => studio(x, 2),
          callers: [['Ann', x => x.desk.shrink('cat')], ['Ben', x => x.desk.shrink('dog')]],
          judge: results => (results[0].value === 'small cat' && results[1].value === 'small dog' ? null : 'There are two places, so both should get their own photo.'),
        }), { with: [PHOTOS] }),
        check('Afterwards, the place is free', t => t.together({
          start: x => studio(x, 1),
          callers: [['Ann', x => x.desk.shrink('cat')], ['Ben', x => x.desk.shrink('dog')]],
          judge: async (results, { desk }) => {
            try { return await desk.shrink('owl') === 'small owl' ? null : 'After that, somebody else should get their photo.' } catch { return 'Ann and Ben are gone, but their place is still taken.' }
          },
        }), { with: [PHOTOS] }),
      ],
    },
    {
      kind: 'sql', railway: false, tables: [], ...CARDS,
      name: 'Points, but only once',
      task: 'The gate says that Ann made trip `trip-9`, for 5 points. It may say so several times. Write what the points desk does with this message, so that you can run it as often as you like, and Ann gets her points once. The ids of all messages that are done are in `handled`. Both changes have to happen together, or not at all.',
      starter: `UPDATE cards
SET points = points + 5
WHERE name = 'Ann';
`,
      solution: `WITH new_message AS (
  INSERT INTO handled (id)
  VALUES ('trip-9')
  ON CONFLICT DO NOTHING
  RETURNING id
)
UPDATE cards
SET points = points + 5
WHERE name = 'Ann' AND EXISTS (SELECT 1 FROM new_message);
`,
      tests: [
        check('Ann gets her points', async t => {
          await t.sql('ROLLBACK')
          t.assert.equal(await t.sql('SELECT name, points FROM cards ORDER BY name'), [{ name: 'Ann', points: 45 }, { name: 'Ben', points: 15 }], 'the cards after the message came once')
          t.assert.equal(await t.sql("SELECT id FROM handled ORDER BY id"), [{ id: 'trip-7' }, { id: 'trip-8' }, { id: 'trip-9' }], 'the messages that are done')
        }),
        check('The second time, nothing changes', async t => {
          for (let i = 0; i < 2; i++) { await t.sql(t.code).catch(() => {}); await t.sql('ROLLBACK') }
          t.assert.equal(await t.sql("SELECT points FROM cards WHERE name = 'Ann'"), [{ points: 45 }], 'Ann’s card after the message came three times')
        }),
        check('If it was done before, it isn’t done again', async t => {
          await t.sql('ROLLBACK')
          t.assert.equal(await t.sql("SELECT points FROM cards WHERE name = 'Ann'"), [{ points: 40 }], 'Ann’s card, when trip-9 was handled this morning,')
        }, { before: "INSERT INTO handled (id) VALUES ('trip-9');" }),
        check('Both, or nothing', async t => {
          await t.sql('ROLLBACK')
          await t.sql("DELETE FROM handled WHERE id = 'trip-9'; UPDATE cards SET points = 40 WHERE name = 'Ann'; ALTER TABLE cards ADD CONSTRAINT \"The card is full\" CHECK (points < 45)")
          await t.sql(t.code).catch(() => {})
          await t.sql('ROLLBACK')
          if ((await t.sql("SELECT id FROM handled WHERE id = 'trip-9'")).length) throw new Error('Ann’s card was full, so the points couldn’t be added. But the message counts as done, and nobody will try it again.')
        }),
        written('The database notices what’s new', /\bon\s+conflict\b[\s\S]*\bdo\s+nothing\b/i, 'Don’t look first and then write: somebody could come in between. Insert the id with ON CONFLICT DO NOTHING, and see whether a row comes back.'),
      ],
    },
    {
      kind: 'traffic', name: 'A studio with too much to do',
      task: 'People send in photos, 240 a second at the peak, and a studio makes them small. It belongs to somebody else, and it can do 200 a second. Each photo takes it 400 ms. Nobody should have to wait for that. All photos should be done within 10 minutes, also if one of your workers breaks at the worst moment. And if the studio is away for ten minutes, people can still send in photos, and all of them are done within 20 minutes. You have $500 a month.',
      scene: PHOTO_DAY, shop: ['server', 'queue', 'worker', 'copy'],
      starter: draw('balancer', 'server', 'server', 'database', 'outside'),
      solution: draw('balancer', 'server', 'server', 'database', 'outside', 'queue', 'worker', 'worker', 'worker', 'worker', 'worker'),
      tests: [
        fast(95, 150), working(999), soon('photo', 10, { done: 'made small' }),
        soon('photo', 10, { broken: 'worker', done: 'made small', name: 'A worker breaks, and it’s still 10 minutes' }),
        breaking('outside', { of: 999, name: 'The studio is away, and people can still send photos' }),
        soon('photo', 20, { broken: 'outside', done: 'made small', name: 'It’s away, and every photo is made small within 20 minutes' }),
        atMost(500),
      ],
    },
  ],
}
