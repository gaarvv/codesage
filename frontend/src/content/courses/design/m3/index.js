// Module 3: six ways out of a mess that others have found before. And when not to take them.
import { classes, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, drawn, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

const isA = (links, from, to) => links.some(l => l.type === 'is' && l.from === from && l.to === to)
const has = (links, from, to) => links.some(l => l.type === 'has' && l.from === from && l.to === to)

// ---- Our own classes, for the checks ----
const EAR = file('Ear.java ear.js', `
/** Writes down what it hears. */
class Ear implements Listener {
  private final List<String> heard = new ArrayList<>();

  @Override
  public void delayed(int train, int minutes) {
    heard.add("Train " + train + ", " + minutes + " minutes");
  }

  List<String> heard() {
    return heard;
  }
}
`, `
/** Writes down what it hears. */
class Ear {
  #heard = []

  delayed(train, minutes) {
    this.#heard.push(\`Train \${train}, \${minutes} minutes\`)
  }

  heard() {
    return this.#heard
  }
}

module.exports = { Ear }
`)
const ROW = file('Row.java row.js', `
class Row {
  private final List<Integer> numbers = new ArrayList<>();

  void add(int number) {
    numbers.add(number);
  }

  List<Integer> numbers() {
    return numbers;
  }
}
`, `
class Row {
  #numbers = []

  add(number) {
    this.#numbers.push(number)
  }

  numbers() {
    return this.#numbers
  }
}

module.exports = { Row }
`)
const PASSENGER = file('Passenger.java passenger.js', `
/** Stands in the row as soon as it hears something. */
class Passenger implements Listener {
  private final Row row;
  private final int number;

  Passenger(Row row, int number) {
    this.row = row;
    this.number = number;
  }

  @Override
  public void delayed(int train, int minutes) {
    row.add(number);
  }
}
`, `
/** Stands in the row as soon as it hears something. */
class Passenger {
  #row
  #number

  constructor(row, number) {
    this.#row = row
    this.#number = number
  }

  delayed() {
    this.#row.add(this.#number)
  }
}

module.exports = { Passenger }
`)
const BROKEN = file('BrokenSpeaker.java broken-speaker.js', `
class BrokenSpeaker implements Listener {
  @Override
  public void delayed(int train, int minutes) {
    throw new IllegalStateException("The cable is broken");
  }
}
`, `
class BrokenSpeaker {
  delayed() {
    throw new Error('The cable is broken')
  }
}

module.exports = { BrokenSpeaker }
`)
const ONCE = file('OneTimeListener.java one-time-listener.js', `
/** Signs off as soon as it has heard something. */
class OneTimeListener implements Listener {
  private final DelayBoard board;
  private int times = 0;

  OneTimeListener(DelayBoard board) {
    this.board = board;
  }

  @Override
  public void delayed(int train, int minutes) {
    times++;
    board.unsubscribe(this);
  }

  int times() {
    return times;
  }
}
`, `
/** Signs off as soon as it has heard something. */
class OneTimeListener {
  #board
  #times = 0

  constructor(board) {
    this.#board = board
  }

  delayed() {
    this.#times++
    this.#board.unsubscribe(this)
  }

  times() {
    return this.#times
  }
}

module.exports = { OneTimeListener }
`)
const FLAKY = file('FlakySender.java flaky-sender.js', `
/** Fails a few times, and works from then on. */
class FlakySender implements Sender {
  private final List<String> arrived = new ArrayList<>();
  private int failures;
  private int tries = 0;

  FlakySender(int failures) {
    this.failures = failures;
  }

  @Override
  public void send(String to, String text) {
    tries++;
    if (failures > 0) {
      failures--;
      throw new IllegalStateException("No network, try " + tries);
    }
    arrived.add(to + ": " + text);
  }

  List<String> arrived() {
    return arrived;
  }

  int tries() {
    return tries;
  }
}
`, `
/** Fails a few times, and works from then on. */
class FlakySender {
  #arrived = []
  #failures
  #tries = 0

  constructor(failures) {
    this.#failures = failures
  }

  send(to, text) {
    this.#tries++
    if (this.#failures > 0) {
      this.#failures--
      throw new Error(\`No network, try \${this.#tries}\`)
    }
    this.#arrived.push(\`\${to}: \${text}\`)
  }

  arrived() {
    return this.#arrived
  }

  tries() {
    return this.#tries
  }
}

module.exports = { FlakySender }
`)
const PAGER = file('TestPager.java test-pager.js', `
/** Answers with one code, and writes down what it was asked. */
class TestPager implements OldPager {
  private final List<String> pages = new ArrayList<>();
  private final int code;

  TestPager(int code) {
    this.code = code;
  }

  @Override
  public int page(String text, int number) {
    pages.add(number + ": " + text);
    return code;
  }

  List<String> pages() {
    return pages;
  }
}
`, `
/** Answers with one code, and writes down what it was asked. */
class TestPager {
  #pages = []
  #code

  constructor(code) {
    this.#code = code
  }

  page(text, number) {
    if (typeof number !== 'number') throw new Error('The pager wants the number as a number, not as a text')
    this.#pages.push(\`\${number}: \${text}\`)
    return this.#code
  }

  pages() {
    return this.#pages
  }
}

module.exports = { TestPager }
`)

const lessons = {
  'design-observer': {
    mode: 'write', file: either('DelayBoard.java', 'delay-board.js'),
    story: 'Train 12 is late. The program tells the loudspeaker first, then the screen, then the app. Since Monday, the loudspeaker has a broken cable, and nobody hears about anything any more.',
    learn: [
      'One thing happens, and many want to know about it. If the sender calls each of them by name, it has to be changed for every new one.',
      'Turn it round. Whoever wants to know signs up. The sender keeps a list, and tells everybody in it.',
      'If one of them fails, write the error down and go on. The others can’t help it. And whoever has heard enough signs off, or the list only ever grows.',
      'This is the observer pattern. «Spring’s events¦Node’s `EventEmitter`» and big message systems like Kafka work the same way.',
    ],
    ...lit(`
interface Guest { ‹1›
  void breadIsReady(String bread); ‹1›
}

class Cyclist implements Guest { ‹2›
  @Override
  public void breadIsReady(String bread) {
    System.out.println("I'll ride over for the " + bread); ‹2›
  }
}

class Hotel implements Guest { ‹2›
  @Override
  public void breadIsReady(String bread) {
    System.out.println("Forty times " + bread + ", please"); ‹2›
  }
}

class Bakery { ‹3›
  private final List<Guest> guests = new ArrayList<>(); ‹3›

  void tellMe(Guest guest) { ‹4›
    guests.add(guest); ‹4›
  }

  void bake(String bread) { ‹5›
    for (Guest guest : guests) { ‹5›
      guest.breadIsReady(bread); ‹5›
    }
  }
}

class Main {
  public static void main(String[] args) {
    Bakery bakery = new Bakery();
    bakery.tellMe(new Cyclist());
    bakery.tellMe(new Hotel());
    bakery.bake("rye bread");
  }
}
`, `
class Guest { ‹1›
  breadIsReady(bread) { ‹1›
    throw new Error('Every guest needs a breadIsReady of its own') ‹1›
  }
}

class Cyclist extends Guest { ‹2›
  breadIsReady(bread) {
    console.log(\`I’ll ride over for the \${bread}\`) ‹2›
  }
}

class Hotel extends Guest { ‹2›
  breadIsReady(bread) {
    console.log(\`Forty times \${bread}, please\`) ‹2›
  }
}

class Bakery { ‹3›
  /** @type {Guest[]} */ ‹3›
  #guests = [] ‹3›

  tellMe(guest) { ‹4›
    this.#guests.push(guest) ‹4›
  }

  bake(bread) { ‹5›
    for (const guest of this.#guests) guest.breadIsReady(bread) ‹5›
  }
}

const bakery = new Bakery()
bakery.tellMe(new Cyclist())
bakery.tellMe(new Hotel())
bakery.bake('rye bread')
`, on => classes(
      [on(1), 'Whoever waits for bread has this one method. That’s all the bakery needs to know.', ['Guest']],
      [on(2), 'Two guests. What they do with the news is up to them.', ['Cyclist', 'Hotel']],
      [on(3), 'The bakery has a list of guests, and no idea who they are.', ['Bakery']],
      [on(4), 'Whoever wants to know signs up. The bakery doesn’t go looking for guests.', ['Bakery']],
      [on(5), 'The bread is ready: everybody in the list hears it, in the order they came.', ['Bakery', 'Guest']],
    )),
    task: 'Write `DelayBoard` with `subscribe(listener)` and `unsubscribe(listener)`. `announce(train, minutes)` calls `delayed` for everybody who signed up, in that order, and gives back how many it worked for. One that fails doesn’t stop the rest. Whoever signs up twice still hears it once. And a listener may sign off while it’s being told.',
    starter: code(`
interface Listener {
  void delayed(int train, int minutes);
}

class Loudspeaker implements Listener {
  @Override
  public void delayed(int train, int minutes) {
    System.out.println("Ding dong. Train " + train + " is " + minutes + " minutes late");
  }
}

class Screen implements Listener {
  @Override
  public void delayed(int train, int minutes) {
    System.out.println("| " + train + " | +" + minutes + " |");
  }
}

class DelayBoard {
  int announce(int train, int minutes) {
    new Loudspeaker().delayed(train, minutes);
    new Screen().delayed(train, minutes);
    return 2;
  }
}
`, `
class Listener {
  delayed(train, minutes) {
    throw new Error('Every listener needs a delayed of its own')
  }
}

class Loudspeaker extends Listener {
  delayed(train, minutes) {
    console.log(\`Ding dong. Train \${train} is \${minutes} minutes late\`)
  }
}

class Screen extends Listener {
  delayed(train, minutes) {
    console.log(\`| \${train} | +\${minutes} |\`)
  }
}

class DelayBoard {
  announce(train, minutes) {
    new Loudspeaker().delayed(train, minutes)
    new Screen().delayed(train, minutes)
    return 2
  }
}

module.exports = { Listener, Loudspeaker, Screen, DelayBoard }
`),
    solution: code(`
interface Listener {
  void delayed(int train, int minutes);
}

class Loudspeaker implements Listener {
  @Override
  public void delayed(int train, int minutes) {
    System.out.println("Ding dong. Train " + train + " is " + minutes + " minutes late");
  }
}

class Screen implements Listener {
  @Override
  public void delayed(int train, int minutes) {
    System.out.println("| " + train + " | +" + minutes + " |");
  }
}

class DelayBoard {
  private final Set<Listener> listeners = new LinkedHashSet<>();

  void subscribe(Listener listener) {
    listeners.add(listener);
  }

  void unsubscribe(Listener listener) {
    listeners.remove(listener);
  }

  /** @return how many heard it */
  int announce(int train, int minutes) {
    int heard = 0;
    for (Listener listener : List.copyOf(listeners)) {
      try {
        listener.delayed(train, minutes);
        heard++;
      } catch (RuntimeException e) {
        System.out.println("Somebody didn't hear it: " + e.getMessage());
      }
    }
    return heard;
  }
}
`, `
class Listener {
  delayed(train, minutes) {
    throw new Error('Every listener needs a delayed of its own')
  }
}

class Loudspeaker extends Listener {
  delayed(train, minutes) {
    console.log(\`Ding dong. Train \${train} is \${minutes} minutes late\`)
  }
}

class Screen extends Listener {
  delayed(train, minutes) {
    console.log(\`| \${train} | +\${minutes} |\`)
  }
}

class DelayBoard {
  #listeners = new Set()

  subscribe(listener) {
    this.#listeners.add(listener)
  }

  unsubscribe(listener) {
    this.#listeners.delete(listener)
  }

  /** Gives back how many heard it. */
  announce(train, minutes) {
    let heard = 0
    for (const listener of [...this.#listeners]) {
      try {
        listener.delayed(train, minutes)
        heard++
      } catch (error) {
        console.log(\`Somebody didn’t hear it: \${error.message}\`)
      }
    }
    return heard
  }
}

module.exports = { Listener, Loudspeaker, Screen, DelayBoard }
`),
    tests: [
      check('Everybody who signed up hears it', async ({ make, assert }) => {
        const board = await make('DelayBoard')
        const [ann, ben] = [await make('Ear'), await make('Ear')]
        await board.subscribe(ann)
        await board.subscribe(ben)
        assert.equal(await board.announce(12, 8), 2, 'how many heard it')
        assert.equal([await ann.heard(), await ben.heard()], [['Train 12, 8 minutes'], ['Train 12, 8 minutes']], 'what the two listeners heard')
      }, { with: [EAR] }),
      check('They hear it in the order they signed up', async ({ make, assert }) => {
        const [board, row] = [await make('DelayBoard'), await make('Row')]
        for (const number of [5, 3, 8, 1, 9, 2, 7]) await board.subscribe(await make('Passenger', row, number))
        await board.announce(12, 8)
        assert.equal(await row.numbers(), [5, 3, 8, 1, 9, 2, 7], 'the passengers, in the order they heard it')
      }, { with: [ROW, PASSENGER] }),
      check('Whoever signs off hears nothing more', async ({ make, assert }) => {
        const board = await make('DelayBoard')
        const [ann, ben] = [await make('Ear'), await make('Ear')]
        await board.subscribe(ann)
        await board.subscribe(ben)
        await board.unsubscribe(ann)
        assert.equal(await board.announce(7, 20), 1, 'how many heard it, after one signed off')
        assert.equal([await ann.heard(), await ben.heard()], [[], ['Train 7, 20 minutes']], 'what the two listeners heard')
      }, { with: [EAR] }),
      check('A broken loudspeaker doesn’t stop the rest', async ({ make, assert }) => {
        const board = await make('DelayBoard')
        const [ann, ben] = [await make('Ear'), await make('Ear')]
        for (const listener of [ann, await make('BrokenSpeaker'), ben]) await board.subscribe(listener)
        assert.equal(await board.announce(12, 8), 2, 'how many heard it, with a broken one in the middle')
        assert.equal([(await ann.heard()).length, (await ben.heard()).length], [1, 1], 'how often the other two heard it')
      }, { with: [EAR, BROKEN] }),
      check('Signing up twice doesn’t mean hearing it twice', async ({ make, assert }) => {
        const board = await make('DelayBoard')
        const ann = await make('Ear')
        await board.subscribe(ann)
        await board.subscribe(ann)
        assert.equal(await board.announce(12, 8), 1, 'how many heard it')
        assert.equal(await ann.heard(), ['Train 12, 8 minutes'], 'what she heard')
      }, { with: [EAR] }),
      check('Somebody can sign off while being told', async ({ make, assert }) => {
        const board = await make('DelayBoard')
        const once = await make('OneTimeListener', board)
        const ann = await make('Ear')
        await board.subscribe(once)
        await board.subscribe(ann)
        assert.equal(await board.announce(12, 8), 2, 'how many heard it, though the first one signed off right then')
        assert.equal(await board.announce(12, 15), 1, 'how many heard the next one')
        assert.equal([await once.times(), (await ann.heard()).length], [1, 2], 'how often each of them heard something')
      }, { with: [EAR, ONCE] }),
      { name: 'The board knows nobody by name', look: all => { const board = bodyOf(all, 'DelayBoard'); return board !== '' && !/Loudspeaker|Screen/.test(board) }, tip: 'Take `Loudspeaker` and `Screen` out of `DelayBoard`. They sign up like everybody else.' },
    ],
    hints: [
      'The board needs something that keeps the order and holds nobody twice: «`private final Set<Listener> listeners = new LinkedHashSet<>();`¦`#listeners = new Set()`».',
      'Put the `try` inside the loop, around one single call. Around the whole loop, the first error would still end it.',
      'If somebody signs off while you go through the list, «Java stops with a `ConcurrentModificationException`¦an array skips the next one». So go through a copy: «`for (Listener listener : List.copyOf(listeners))`¦`for (const listener of [...this.#listeners])`».',
    ],
    takeaway: 'Whoever wants to know signs up. The sender tells everybody in its list, and no single one can spoil it for the rest.',
  },

  'design-decorator': {
    mode: 'write', file: either('RetrySender.java', 'retry-sender.js'),
    story: 'The mobile network is gone for two seconds, and 300 messages with it. So somebody copies a loop that tries again into all six classes that send something. In one of them, it never ends.',
    learn: [
      'Some wishes have nothing to do with the job itself: trying again, counting, writing a log, measuring the time.',
      'Give each wish a class of its own that wraps the real thing. On the outside, it looks exactly like what’s inside. So nobody notices whether they talk to the real one or to the wrapper.',
      'Its method does a bit of its own, and hands the call on to the one inside. As a wrapper looks like what it wraps, you can also wrap a wrapper. Then the order matters.',
      'This is the decorator pattern. «Filters in Spring¦Middleware in Express» are built like this. One warning: only try again what may happen twice. A message may. A payment may not.',
    ],
    ...lit(`
interface Announcement { ‹1›
  String text(); ‹1›
}

class Words implements Announcement { ‹2›
  private final String words;

  Words(String words) {
    this.words = words;
  }

  @Override
  public String text() {
    return words; ‹2›
  }
}

class WithGong implements Announcement { ‹3›
  private final Announcement inside; ‹3›

  WithGong(Announcement inside) {
    this.inside = inside;
  }

  @Override
  public String text() {
    return "Ding dong! " + inside.text(); ‹3›
  }
}

class Twice implements Announcement { ‹4›
  private final Announcement inside; ‹4›

  Twice(Announcement inside) {
    this.inside = inside;
  }

  @Override
  public String text() {
    return inside.text() + " " + inside.text(); ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    Announcement gap = new Words("Mind the gap.");
    System.out.println(new WithGong(new Twice(gap)).text()); ‹5›
    System.out.println(new Twice(new WithGong(gap)).text()); ‹5›
  }
}
`, `
class Announcement { ‹1›
  text() { ‹1›
    throw new Error('Every announcement needs a text of its own') ‹1›
  }
}

class Words extends Announcement { ‹2›
  #words

  constructor(words) {
    super()
    this.#words = words
  }

  text() {
    return this.#words ‹2›
  }
}

class WithGong extends Announcement { ‹3›
  /** @type {Announcement} */ ‹3›
  #inside ‹3›

  constructor(inside) {
    super()
    this.#inside = inside
  }

  text() {
    return \`Ding dong! \${this.#inside.text()}\` ‹3›
  }
}

class Twice extends Announcement { ‹4›
  /** @type {Announcement} */ ‹4›
  #inside ‹4›

  constructor(inside) {
    super()
    this.#inside = inside
  }

  text() {
    return \`\${this.#inside.text()} \${this.#inside.text()}\` ‹4›
  }
}

const gap = new Words('Mind the gap.')
console.log(new WithGong(new Twice(gap)).text()) ‹5›
console.log(new Twice(new WithGong(gap)).text()) ‹5›
`, on => classes(
      [on(1), 'Every announcement can tell its text.', ['Announcement']],
      [on(2), 'The plain one: just some words.', ['Words']],
      [on(3), 'This one is an announcement, and has one inside. It puts the gong in front, and asks the inside for the rest.', ['WithGong']],
      [on(4), 'The same shape again. This one asks its inside twice.', ['Twice']],
      [on(5), 'Wrapped in one order, there’s one gong. In the other, there are two.', ['WithGong', 'Twice']],
    )),
    task: 'Write two wrappers for a `Sender`. `new RetrySender(sender, times)` hands each message on. If that fails, it tries again, and makes `times` tries at most. After the last one, the error goes on to the caller. `new CountingSender(sender)` hands everything on as well, and `count()` tells how often it was asked to send, whether it worked or not. Both are senders themselves.',
    starter: code(`
interface Sender {
  /** Throws an exception if the message can't be sent. */
  void send(String to, String text);
}

class RetrySender {
}

class CountingSender {
}
`, `
class Sender {
  /** Throws an error if the message can’t be sent. */
  send(to, text) {
    throw new Error('Every sender needs a send of its own')
  }
}

class RetrySender {
}

class CountingSender {
}

module.exports = { Sender, RetrySender, CountingSender }
`),
    solution: code(`
interface Sender {
  /** Throws an exception if the message can't be sent. */
  void send(String to, String text);
}

class RetrySender implements Sender {
  private final Sender sender;
  private final int times;

  RetrySender(Sender sender, int times) {
    this.sender = sender;
    this.times = times;
  }

  @Override
  public void send(String to, String text) {
    for (int attempt = 1; ; attempt++) {
      try {
        sender.send(to, text);
        return;
      } catch (RuntimeException e) {
        if (attempt >= times) {
          throw e;
        }
      }
    }
  }
}

class CountingSender implements Sender {
  private final Sender sender;
  private int count = 0;

  CountingSender(Sender sender) {
    this.sender = sender;
  }

  @Override
  public void send(String to, String text) {
    count++;
    sender.send(to, text);
  }

  int count() {
    return count;
  }
}
`, `
class Sender {
  /** Throws an error if the message can’t be sent. */
  send(to, text) {
    throw new Error('Every sender needs a send of its own')
  }
}

class RetrySender extends Sender {
  /** @type {Sender} */
  #sender
  #times

  constructor(sender, times) {
    super()
    this.#sender = sender
    this.#times = times
  }

  send(to, text) {
    for (let attempt = 1; ; attempt++) {
      try {
        this.#sender.send(to, text)
        return
      } catch (error) {
        if (attempt >= this.#times) throw error
      }
    }
  }
}

class CountingSender extends Sender {
  /** @type {Sender} */
  #sender
  #count = 0

  constructor(sender) {
    super()
    this.#sender = sender
  }

  send(to, text) {
    this.#count++
    this.#sender.send(to, text)
  }

  count() {
    return this.#count
  }
}

module.exports = { Sender, RetrySender, CountingSender }
`),
    tests: [
      check('A message that arrives is sent once', async ({ make, assert }) => {
        const network = await make('FlakySender', 0)
        await (await make('RetrySender', network, 3)).send('Ann', 'Train 12 is late')
        assert.equal(await network.arrived(), ['Ann: Train 12 is late'], 'what arrived')
      }, { with: [FLAKY] }),
      check('It tries again until it works', async ({ make, assert }) => {
        const network = await make('FlakySender', 2)
        await (await make('RetrySender', network, 3)).send('Ann', 'Train 12 is late')
        assert.equal([await network.arrived(), await network.tries()], [['Ann: Train 12 is late'], 3], 'what arrived, and how many tries it took,')
      }, { with: [FLAKY] }),
      check('After the last try, the error goes on', async ({ make, refusal, assert }) => {
        const network = await make('FlakySender', 9)
        const retry = await make('RetrySender', network, 3)
        const { message } = await refusal(() => retry.send('Ann', 'Hello'), 'A message that failed three times')
        assert.equal(await network.tries(), 3, 'how many tries were made')
        assert.equal(message, 'No network, try 3', 'the message of the error')
      }, { with: [FLAKY] }),
      check('The counter hands everything on, and counts failures too', async ({ make, refusal, assert }) => {
        const network = await make('FlakySender', 1)
        const counter = await make('CountingSender', network)
        await refusal(() => counter.send('Ann', 'Hello'), 'A message without a network')
        await counter.send('Ben', 'Hello')
        assert.equal([await counter.count(), await network.arrived()], [2, ['Ben: Hello']], 'the count, and what arrived,')
      }, { with: [FLAKY] }),
      check('You can put one into the other, both ways', async ({ make, assert }) => {
        const inner = await make('CountingSender', await make('FlakySender', 2))
        await (await make('RetrySender', inner, 5)).send('Ann', 'Hello')
        assert.equal(await inner.count(), 3, 'the count of a counter inside a RetrySender')
        const outer = await make('CountingSender', await make('RetrySender', await make('FlakySender', 2), 5))
        await outer.send('Ann', 'Hello')
        assert.equal(await outer.count(), 1, 'the count of a counter around a RetrySender')
      }, { with: [FLAKY] }),
      drawn('Both are a `Sender`, and both have one', ({ links }) => ['RetrySender', 'CountingSender'].every(name => isA(links, name, 'Sender') && has(links, name, 'Sender')), 'Write «`implements Sender`¦`extends Sender`» behind both names, and keep the one inside in a field: «`private final Sender sender;`¦`#sender`, with `/** @type {Sender} */` above it».'),
    ],
    hints: [
      'Both classes begin in the same way: they «implement¦extend» `Sender`, and their constructor puts the sender that they wrap into a field.',
      'In the `RetrySender`, count your tries in a loop. If `send` of the one inside works, «`return;`¦`return`» ends everything.',
      'In the `catch`, look whether this was the last try: «`if (attempt >= times) { throw e; }`¦`if (attempt >= this.#times) throw error`». Otherwise do nothing there, and the loop goes round again.',
    ],
    takeaway: 'A wrapper looks like what it wraps, adds one thing, and hands the rest on. So you can add wishes from outside, one by one.',
  },

  'design-adapter': {
    mode: 'write', file: either('PagerSender.java', 'pager-sender.js'),
    story: 'The rescue team still uses pagers, with a library from 1998. It wants the text first and then the number, all in capitals, and answers with 0, 1 or 2. By now, half of the program asks `if (code == 2)`, and nobody remembers what 2 means.',
    learn: [
      'Code that you buy or inherit has its own words, its own order, and its own way to say no. If you use it directly, all of that spreads through your program.',
      'So put one class in between. On the outside, it’s what the rest of your program expects. On the inside, it speaks the other language.',
      'It translates everything: names, units, the order of things. And codes become errors that say what went wrong.',
      'This is the adapter pattern. If the library changes, or you buy another one, one file changes. A decorator keeps the shape and adds something. An adapter changes the shape and adds nothing.',
    ],
    ...lit(`
interface Thermometer { ‹1›
  double celsius(); ‹1›
}

class OldSensor { ‹2›
  /** In tenths of a degree Fahrenheit. */ ‹2›
  int readValue() { ‹2›
    return 725; ‹2›
  }
}

class SensorAdapter implements Thermometer { ‹3›
  private final OldSensor sensor; ‹3›

  SensorAdapter(OldSensor sensor) { ‹3›
    this.sensor = sensor; ‹3›
  }

  @Override
  public double celsius() { ‹4›
    return (sensor.readValue() / 10.0 - 32) * 5 / 9; ‹4›
  }
}

class Heating { ‹5›
  String check(Thermometer thermometer) { ‹5›
    return thermometer.celsius() < 19 ? "Heating on" : "Warm enough"; ‹5›
  }
}

class Main {
  public static void main(String[] args) {
    Thermometer waitingRoom = new SensorAdapter(new OldSensor());
    System.out.println(waitingRoom.celsius());
    System.out.println(new Heating().check(waitingRoom));
  }
}
`, `
class Thermometer { ‹1›
  celsius() { ‹1›
    throw new Error('Every thermometer needs a celsius of its own') ‹1›
  }
}

class OldSensor { ‹2›
  /** In tenths of a degree Fahrenheit. */ ‹2›
  readValue() { ‹2›
    return 725 ‹2›
  }
}

class SensorAdapter extends Thermometer { ‹3›
  /** @type {OldSensor} */ ‹3›
  #sensor ‹3›

  constructor(sensor) { ‹3›
    super()
    this.#sensor = sensor ‹3›
  }

  celsius() { ‹4›
    return (this.#sensor.readValue() / 10 - 32) * 5 / 9 ‹4›
  }
}

class Heating { ‹5›
  /** @param {Thermometer} thermometer */ ‹5›
  check(thermometer) { ‹5›
    return thermometer.celsius() < 19 ? 'Heating on' : 'Warm enough' ‹5›
  }
}

const waitingRoom = new SensorAdapter(new OldSensor())
console.log(waitingRoom.celsius())
console.log(new Heating().check(waitingRoom))
`, on => classes(
      [on(1), 'This is what our program wants: a thermometer that speaks Celsius.', ['Thermometer']],
      [on(2), 'And this is what hangs on the wall. It says 725, and means 72.5 degrees Fahrenheit.', ['OldSensor']],
      [on(3), 'The adapter stands in between. It is a thermometer, and has an old sensor.', ['SensorAdapter']],
      [on(4), 'It asks the sensor, and translates the answer. This is the only line that knows Fahrenheit.', ['SensorAdapter']],
      [on(5), 'The heating never hears of all that. A new sensor changes nothing here.', ['Heating', 'Thermometer']],
    )),
    task: 'Write `PagerSender(pager)`, a `Sender` for the old library. `send("0042", "Train 12 is late")` has to call `page("TRAIN 12 IS LATE", 42)`. The library answers 0 if it worked. Code 1 becomes an error that names the pager, such as `Nobody has the pager 0042`. Code 2 becomes one that says the text is too long. Any other code is an error too, as nobody knows what it means.',
    starter: code(`
interface Sender {
  /** Throws an exception if the message can't be sent. */
  void send(String to, String text);
}

/** The library from 1998. Nobody can change it any more. */
interface OldPager {
  /** Capitals only. Gives back 0: sent, 1: nobody has this number, 2: too long. */
  int page(String text, int number);
}

class PagerSender {
}
`, `
class Sender {
  /** Throws an error if the message can’t be sent. */
  send(to, text) {
    throw new Error('Every sender needs a send of its own')
  }
}

/** The library from 1998. Nobody can change it any more. */
class OldPager {
  /** Capitals only. Gives back 0: sent, 1: nobody has this number, 2: too long. */
  page(text, number) {
    throw new Error('There’s no real pager in here')
  }
}

class PagerSender {
}

module.exports = { Sender, OldPager, PagerSender }
`),
    solution: code(`
interface Sender {
  /** Throws an exception if the message can't be sent. */
  void send(String to, String text);
}

/** The library from 1998. Nobody can change it any more. */
interface OldPager {
  /** Capitals only. Gives back 0: sent, 1: nobody has this number, 2: too long. */
  int page(String text, int number);
}

class PagerSender implements Sender {
  private final OldPager pager;

  PagerSender(OldPager pager) {
    this.pager = pager;
  }

  @Override
  public void send(String to, String text) {
    int code = pager.page(text.toUpperCase(), Integer.parseInt(to));
    switch (code) {
      case 0 -> { }
      case 1 -> throw new IllegalArgumentException("Nobody has the pager " + to);
      case 2 -> throw new IllegalArgumentException("This text is too long for a pager");
      default -> throw new IllegalStateException("The pager answered with the unknown code " + code);
    }
  }
}
`, `
class Sender {
  /** Throws an error if the message can’t be sent. */
  send(to, text) {
    throw new Error('Every sender needs a send of its own')
  }
}

/** The library from 1998. Nobody can change it any more. */
class OldPager {
  /** Capitals only. Gives back 0: sent, 1: nobody has this number, 2: too long. */
  page(text, number) {
    throw new Error('There’s no real pager in here')
  }
}

class PagerSender extends Sender {
  /** @type {OldPager} */
  #pager

  constructor(pager) {
    super()
    this.#pager = pager
  }

  send(to, text) {
    const code = this.#pager.page(text.toUpperCase(), Number(to))
    if (code === 1) throw new Error(\`Nobody has the pager \${to}\`)
    if (code === 2) throw new Error('This text is too long for a pager')
    if (code !== 0) throw new Error(\`The pager answered with the unknown code \${code}\`)
  }
}

module.exports = { Sender, OldPager, PagerSender }
`),
    tests: [
      check('The pager gets it the way it likes', async ({ make, assert }) => {
        const pager = await make('TestPager', 0)
        await (await make('PagerSender', pager)).send('0042', 'Train 12 is late')
        assert.equal(await pager.pages(), ['42: TRAIN 12 IS LATE'], 'what the pager was asked to send')
      }, { with: [PAGER] }),
      check('Code 1 becomes an error that names the pager', async ({ make, refusal }) => {
        const sender = await make('PagerSender', await make('TestPager', 1))
        const { message } = await refusal(() => sender.send('0815', 'Hello'), 'A message to a pager that nobody has')
        if (!message.includes('0815')) throw new Error(`The error should name the pager 0815, but it only says: ${message}`)
      }, { with: [PAGER] }),
      check('Code 2 becomes an error about the length', async ({ make, refusal }) => {
        const sender = await make('PagerSender', await make('TestPager', 2))
        const { message } = await refusal(() => sender.send('0042', 'A very long text'), 'A text that’s too long')
        if (!/long/i.test(message)) throw new Error(`The error should say that the text is too long, but it says: ${message}`)
      }, { with: [PAGER] }),
      check('A code that nobody knows isn’t a yes', async ({ make, refusal }) => {
        const sender = await make('PagerSender', await make('TestPager', 7))
        await refusal(() => sender.send('0042', 'Hello'), 'A message that the pager answered with code 7')
      }, { with: [PAGER] }),
      drawn('It is a `Sender`, and has an `OldPager`', ({ links }) => isA(links, 'PagerSender', 'Sender') && has(links, 'PagerSender', 'OldPager'), 'Write «`class PagerSender implements Sender`¦`class PagerSender extends Sender`», and keep the pager in a field: «`private final OldPager pager;`¦`#pager`, with `/** @type {OldPager} */` above it».'),
    ],
    hints: [
      'From the outside it’s a sender, so begin with «`class PagerSender implements Sender`¦`class PagerSender extends Sender`». On the inside, it has the pager in a field.',
      'In `send`, translate on the way in: «`text.toUpperCase()`¦`text.toUpperCase()`» for the capitals, and «`Integer.parseInt(to)`¦`Number(to)`» makes 42 out of “0042”.',
      'Then translate on the way out. Keep the answer in `code`, and throw an error for 1 and for 2. Last comes everything that isn’t 0: «`throw new IllegalStateException("Unknown code " + code)`¦``throw new Error(`Unknown code ${code}`)``».',
    ],
    takeaway: 'Between your code and somebody else’s stands one class that translates. Their words stay on their side.',
  },

  'design-state': {
    mode: 'write', file: either('Ticket.java', 'ticket.js'),
    story: 'A ticket has three switches: paid, used and cancelled. One evening, somebody travels with a ticket that’s all three at once. They got their money back as well. Twice.',
    learn: [
      'Three switches make eight combinations. Only four of them make sense, and the other four are bugs that wait for their day.',
      'So give the thing one state from a short list: «an `enum`¦one word, such as `\'PAID\'`». Then a ticket can’t be used and cancelled at the same time.',
      'Write down which state may follow which, all in one place. Every method looks there first, and refuses the rest.',
      'The same table can tell a web page which buttons to show. If every state also behaves in its own way, make a class of each. That’s the state pattern. For a table like this one, it would be too much.',
    ],
    ...lit(`
enum Door { ‹1›
  CLOSED, OPEN, LOCKED; ‹1›

  Set<Door> next() { ‹2›
    return switch (this) { ‹2›
      case CLOSED -> Set.of(OPEN, LOCKED); ‹2›
      case OPEN, LOCKED -> Set.of(CLOSED); ‹2›
    };
  }
}

class Wagon {
  private Door door = Door.CLOSED; ‹3›

  void turnTo(Door wanted) {
    if (!door.next().contains(wanted)) { ‹4,5›
      throw new IllegalStateException("From " + door + " to " + wanted + "? No."); ‹5›
    }
    door = wanted; ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    Wagon wagon = new Wagon();
    wagon.turnTo(Door.OPEN);
    System.out.println("The door is open");
    try {
      wagon.turnTo(Door.LOCKED);
    } catch (IllegalStateException e) {
      System.out.println(e.getMessage());
    }
  }
}
`, `
const NEXT = { ‹1,2›
  CLOSED: ['OPEN', 'LOCKED'], ‹1,2›
  OPEN: ['CLOSED'], ‹1,2›
  LOCKED: ['CLOSED'], ‹1,2›
}

class Wagon {
  #door = 'CLOSED' ‹3›

  turnTo(wanted) {
    if (!NEXT[this.#door].includes(wanted)) { ‹4,5›
      throw new Error(\`From \${this.#door} to \${wanted}? No.\`) ‹5›
    }
    this.#door = wanted ‹4›
  }
}

const wagon = new Wagon()
wagon.turnTo('OPEN')
console.log('The door is open')
try {
  wagon.turnTo('LOCKED')
} catch (error) {
  console.log(error.message)
}
`, on => watch(
      [on(1), 'A door is closed, open or locked. There’s nothing in between, and never two at once.', { states: 'CLOSED, OPEN, LOCKED' }],
      [on(2), 'This is the whole rule: a closed door can be opened or locked. Both others can only be closed.', { 'after CLOSED': 'OPEN, LOCKED', 'after OPEN': 'CLOSED', 'after LOCKED': 'CLOSED' }],
      [on(3), 'Every wagon begins with its door closed.', { door: 'CLOSED' }],
      [on(4), 'Somebody opens it. OPEN stands in the list after CLOSED, so the door turns.', { wanted: 'OPEN', door: 'OPEN' }],
      [on(5), 'Now somebody wants to lock it. After OPEN there’s only CLOSED, so it’s refused, and the door stays open.', { wanted: 'LOCKED', answer: 'From OPEN to LOCKED? No.' }],
    )),
    task: 'Repair `Ticket(cents)`, so that it has one state. It begins as `BOOKED`. From there it can be paid or cancelled. When it’s `PAID`, it can be used or cancelled. `USED` and `CANCELLED` are the end. `pay()`, `use()` and `cancel()` refuse everything else, and then nothing changes. `state()` tells the state, and `cancel()` gives back the cents that are returned: the price if it was paid, otherwise 0.',
    starter: code(`
enum State {
  BOOKED, PAID, USED, CANCELLED
}

class Ticket {
  private final int cents;
  private boolean paid = false;
  private boolean used = false;
  private boolean cancelled = false;

  Ticket(int cents) {
    this.cents = cents;
  }

  State state() {
    if (cancelled) {
      return State.CANCELLED;
    }
    if (used) {
      return State.USED;
    }
    return paid ? State.PAID : State.BOOKED;
  }

  void pay() {
    paid = true;
  }

  void use() {
    if (!paid) {
      throw new IllegalStateException("Please pay first");
    }
    used = true;
  }

  int cancel() {
    cancelled = true;
    return paid ? cents : 0;
  }
}
`, `
class Ticket {
  #cents
  #paid = false
  #used = false
  #cancelled = false

  constructor(cents) {
    this.#cents = cents
  }

  state() {
    if (this.#cancelled) return 'CANCELLED'
    if (this.#used) return 'USED'
    return this.#paid ? 'PAID' : 'BOOKED'
  }

  pay() {
    this.#paid = true
  }

  use() {
    if (!this.#paid) throw new Error('Please pay first')
    this.#used = true
  }

  cancel() {
    this.#cancelled = true
    return this.#paid ? this.#cents : 0
  }
}

module.exports = { Ticket }
`),
    solution: code(`
enum State {
  BOOKED, PAID, USED, CANCELLED;

  Set<State> next() {
    return switch (this) {
      case BOOKED -> Set.of(PAID, CANCELLED);
      case PAID -> Set.of(USED, CANCELLED);
      case USED, CANCELLED -> Set.of();
    };
  }
}

class Ticket {
  private final int cents;
  private State state = State.BOOKED;

  Ticket(int cents) {
    this.cents = cents;
  }

  State state() {
    return state;
  }

  void pay() {
    become(State.PAID);
  }

  void use() {
    become(State.USED);
  }

  /** @return the cents that are returned */
  int cancel() {
    int back = state == State.PAID ? cents : 0;
    become(State.CANCELLED);
    return back;
  }

  private void become(State wanted) {
    if (!state.next().contains(wanted)) {
      throw new IllegalStateException("A ticket that is " + state + " can't become " + wanted);
    }
    state = wanted;
  }
}
`, `
const NEXT = {
  BOOKED: ['PAID', 'CANCELLED'],
  PAID: ['USED', 'CANCELLED'],
  USED: [],
  CANCELLED: [],
}

class Ticket {
  #cents
  #state = 'BOOKED'

  constructor(cents) {
    this.#cents = cents
  }

  state() {
    return this.#state
  }

  pay() {
    this.#become('PAID')
  }

  use() {
    this.#become('USED')
  }

  /** Gives back the cents that are returned. */
  cancel() {
    const back = this.#state === 'PAID' ? this.#cents : 0
    this.#become('CANCELLED')
    return back
  }

  #become(wanted) {
    if (!NEXT[this.#state].includes(wanted)) {
      throw new Error(\`A ticket that is \${this.#state} can’t become \${wanted}\`)
    }
    this.#state = wanted
  }
}

module.exports = { Ticket }
`),
    tests: [
      check('A normal life: booked, paid, used', async ({ make, assert }) => {
        const ticket = await make('Ticket', 1200)
        const seen = [await ticket.state()]
        await ticket.pay()
        seen.push(await ticket.state())
        await ticket.use()
        seen.push(await ticket.state())
        assert.equal(seen, ['BOOKED', 'PAID', 'USED'], 'the states of the ticket')
      }),
      check('Whoever paid gets the money back, and whoever didn’t gets nothing', async ({ make, assert }) => {
        const [paid, booked] = [await make('Ticket', 1200), await make('Ticket', 1200)]
        await paid.pay()
        assert.equal([await paid.cancel(), await booked.cancel()], [1200, 0], 'the cents for a ticket that was paid, and for one that wasn’t,')
        assert.equal([await paid.state(), await booked.state()], ['CANCELLED', 'CANCELLED'], 'their states afterwards')
      }),
      check('What makes no sense is refused, and changes nothing', async ({ make, refusal, assert }) => {
        for (const [life, end, no] of [[[], 'BOOKED', ['use']], [['pay'], 'PAID', ['pay']], [['pay', 'use'], 'USED', ['pay', 'use', 'cancel']], [['cancel'], 'CANCELLED', ['pay', 'use', 'cancel']], [['pay', 'cancel'], 'CANCELLED', ['pay', 'use', 'cancel']]]) {
          for (const method of no) {
            const ticket = await make('Ticket', 1200)
            for (const step of life) await ticket[step]()
            await refusal(() => ticket[method](), `Calling ${method}() on a ticket that’s ${end}`)
            assert.equal(await ticket.state(), end, `the state after ${method}() was refused`)
          }
        }
      }),
      { name: 'One state, and no switches', look: all => { const ticket = bodyOf(all, 'Ticket'); return ticket !== '' && !/\bboolean\b|[=:]\s*(true|false)\b/.test(ticket) }, tip: 'Replace `paid`, `used` and `cancelled` with one field for the state.' },
    ],
    hints: [
      'Take the three switches out, and put one field in: «`private State state = State.BOOKED;`¦`#state = \'BOOKED\'`». `state()` just gives it back.',
      'Write the table next: «a method `next()` in the `enum`, with a `switch` that gives a `Set` for each state¦an object `NEXT` with a list for each state». `USED` and `CANCELLED` get an empty one.',
      'All three methods need the same two lines, so write one private method for them. It gets the wanted state, refuses if the table doesn’t have it, and changes the state otherwise. In `cancel()`, work out the money before you change the state.',
    ],
    takeaway: 'One state instead of many switches, and one table that says what may come next. Then the impossible can’t happen.',
  },

  'design-undo': {
    mode: 'write', file: either('Editor.java', 'editor.js'),
    story: 'The program for the timetable has forty buttons, and none of them says “Undo”. On Tuesday, somebody clears platform 4, with sixty trains on it. The whole office types them in again, until ten at night.',
    learn: [
      'A call is gone once it’s done. To take it back later, make an object out of it, because you can keep an object.',
      'It knows how to do one thing, `run`, and how to take it back, `undo`. What it needs for that, it writes down while it runs. Before you overwrite something, keep the old value.',
      'The editor puts everything that was done on a pile. The last one is undone first, and moves to a second pile, for “Redo”.',
      'This is the command pattern. Changes to a database that can go up and down work like this, and so does every list of jobs that somebody else works through later.',
    ],
    ...lit(`
interface Command { ‹1›
  void run(); ‹1›

  void undo(); ‹1›
}

class Crane {
  int metres = 0;
}

class Drive implements Command { ‹2›
  private final Crane crane;
  private final int metres;

  Drive(Crane crane, int metres) {
    this.crane = crane;
    this.metres = metres;
  }

  @Override
  public void run() {
    crane.metres += metres; ‹2,3›
  }

  @Override
  public void undo() {
    crane.metres -= metres; ‹2,5›
  }
}

class Main {
  public static void main(String[] args) {
    Crane crane = new Crane();
    Deque<Command> done = new ArrayDeque<>();
    for (Command command : List.of(new Drive(crane, 30), new Drive(crane, -10))) {
      command.run(); ‹3›
      done.push(command); ‹4›
    }
    System.out.println("The crane is at " + crane.metres);
    done.pop().undo(); ‹5›
    System.out.println("Undone, it's at " + crane.metres);
  }
}
`, `
class Command { ‹1›
  run() {} ‹1›

  undo() {} ‹1›
}

class Crane {
  metres = 0
}

class Drive extends Command { ‹2›
  #crane
  #metres

  constructor(crane, metres) {
    super()
    this.#crane = crane
    this.#metres = metres
  }

  run() {
    this.#crane.metres += this.#metres ‹2,3›
  }

  undo() {
    this.#crane.metres -= this.#metres ‹2,5›
  }
}

const crane = new Crane()
const done = []
for (const command of [new Drive(crane, 30), new Drive(crane, -10)]) {
  command.run() ‹3›
  done.push(command) ‹4›
}
console.log(\`The crane is at \${crane.metres}\`)
done.pop().undo() ‹5›
console.log(\`Undone, it’s at \${crane.metres}\`)
`, on => watch(
      [on(1), 'Every command can do something, and take it back.', { command: 'run, undo' }],
      [on(2), 'Driving 30 metres is taken back by driving 30 metres the other way.', { 'Drive 30': 'run: +30, undo: −30' }],
      [on(3), 'Both commands run, one after the other.', { crane: '30 − 10 = 20' }],
      [on(4), 'Each one goes onto the pile. The last one lies on top.', { done: 'Drive −10, Drive 30' }],
      [on(5), 'Undo takes the top one from the pile, and lets it take back what it did.', { done: 'Drive 30', crane: '20 + 10 = 30', answer: '30 metres' }],
    )),
    task: 'Write two commands and the `Editor`. `MoveTrain(timetable, train, platform)` puts a train on a platform. `RemoveTrain(timetable, train)` takes it out. Both can `undo()` that, so everything is as it was before. A new train disappears again. The editor has `run(command)`, `undo()` and `redo()`. The last two say `true`, or `false` if there’s nothing to do. After something new, there’s nothing to redo.',
    starter: code(`
interface Command {
  void run();

  void undo();
}

/** Which train stops at which platform. */
class Timetable {
  private final Map<Integer, Integer> platforms = new TreeMap<>();

  void put(int train, int platform) {
    platforms.put(train, platform);
  }

  void remove(int train) {
    platforms.remove(train);
  }

  /** The platform of a train, or null if it isn't in here. */
  Integer platformOf(int train) {
    return platforms.get(train);
  }

  Map<Integer, Integer> all() {
    return new TreeMap<>(platforms);
  }
}

class Editor {
}
`, `
class Command {
  run() {
    throw new Error('Every command needs a run of its own')
  }

  undo() {
    throw new Error('Every command needs an undo of its own')
  }
}

/** Which train stops at which platform. */
class Timetable {
  #platforms = new Map()

  put(train, platform) {
    this.#platforms.set(train, platform)
  }

  remove(train) {
    this.#platforms.delete(train)
  }

  /** The platform of a train, or undefined if it isn’t in here. */
  platformOf(train) {
    return this.#platforms.get(train)
  }

  all() {
    return Object.fromEntries(this.#platforms)
  }
}

class Editor {
}

module.exports = { Command, Timetable, Editor }
`),
    solution: code(`
interface Command {
  void run();

  void undo();
}

/** Which train stops at which platform. */
class Timetable {
  private final Map<Integer, Integer> platforms = new TreeMap<>();

  void put(int train, int platform) {
    platforms.put(train, platform);
  }

  void remove(int train) {
    platforms.remove(train);
  }

  /** The platform of a train, or null if it isn't in here. */
  Integer platformOf(int train) {
    return platforms.get(train);
  }

  Map<Integer, Integer> all() {
    return new TreeMap<>(platforms);
  }
}

class MoveTrain implements Command {
  private final Timetable timetable;
  private final int train;
  private final int platform;
  private Integer before;

  MoveTrain(Timetable timetable, int train, int platform) {
    this.timetable = timetable;
    this.train = train;
    this.platform = platform;
  }

  @Override
  public void run() {
    before = timetable.platformOf(train);
    timetable.put(train, platform);
  }

  @Override
  public void undo() {
    if (before == null) {
      timetable.remove(train);
    } else {
      timetable.put(train, before);
    }
  }
}

class RemoveTrain implements Command {
  private final Timetable timetable;
  private final int train;
  private Integer before;

  RemoveTrain(Timetable timetable, int train) {
    this.timetable = timetable;
    this.train = train;
  }

  @Override
  public void run() {
    before = timetable.platformOf(train);
    timetable.remove(train);
  }

  @Override
  public void undo() {
    if (before != null) {
      timetable.put(train, before);
    }
  }
}

class Editor {
  private final Deque<Command> done = new ArrayDeque<>();
  private final Deque<Command> undone = new ArrayDeque<>();

  void run(Command command) {
    command.run();
    done.push(command);
    undone.clear();
  }

  boolean undo() {
    if (done.isEmpty()) {
      return false;
    }
    Command command = done.pop();
    command.undo();
    undone.push(command);
    return true;
  }

  boolean redo() {
    if (undone.isEmpty()) {
      return false;
    }
    Command command = undone.pop();
    command.run();
    done.push(command);
    return true;
  }
}
`, `
class Command {
  run() {
    throw new Error('Every command needs a run of its own')
  }

  undo() {
    throw new Error('Every command needs an undo of its own')
  }
}

/** Which train stops at which platform. */
class Timetable {
  #platforms = new Map()

  put(train, platform) {
    this.#platforms.set(train, platform)
  }

  remove(train) {
    this.#platforms.delete(train)
  }

  /** The platform of a train, or undefined if it isn’t in here. */
  platformOf(train) {
    return this.#platforms.get(train)
  }

  all() {
    return Object.fromEntries(this.#platforms)
  }
}

class MoveTrain extends Command {
  #timetable
  #train
  #platform
  #before

  constructor(timetable, train, platform) {
    super()
    this.#timetable = timetable
    this.#train = train
    this.#platform = platform
  }

  run() {
    this.#before = this.#timetable.platformOf(this.#train)
    this.#timetable.put(this.#train, this.#platform)
  }

  undo() {
    if (this.#before === undefined) this.#timetable.remove(this.#train)
    else this.#timetable.put(this.#train, this.#before)
  }
}

class RemoveTrain extends Command {
  #timetable
  #train
  #before

  constructor(timetable, train) {
    super()
    this.#timetable = timetable
    this.#train = train
  }

  run() {
    this.#before = this.#timetable.platformOf(this.#train)
    this.#timetable.remove(this.#train)
  }

  undo() {
    if (this.#before !== undefined) this.#timetable.put(this.#train, this.#before)
  }
}

class Editor {
  #done = []
  #undone = []

  run(command) {
    command.run()
    this.#done.push(command)
    this.#undone = []
  }

  undo() {
    if (this.#done.length === 0) return false
    const command = this.#done.pop()
    command.undo()
    this.#undone.push(command)
    return true
  }

  redo() {
    if (this.#undone.length === 0) return false
    const command = this.#undone.pop()
    command.run()
    this.#done.push(command)
    return true
  }
}

module.exports = { Command, Timetable, MoveTrain, RemoveTrain, Editor }
`),
    tests: [
      check('Both commands do their work, and take it back', async ({ make, assert }) => {
        const timetable = await make('Timetable')
        await timetable.put(12, 4)
        const move = await make('MoveTrain', timetable, 12, 7)
        await move.run()
        assert.equal(await timetable.all(), { 12: 7 }, 'the timetable after train 12 moved to platform 7')
        await move.undo()
        assert.equal(await timetable.all(), { 12: 4 }, 'the timetable after taking that back')
        const remove = await make('RemoveTrain', timetable, 12)
        await remove.run()
        assert.equal(await timetable.all(), {}, 'the timetable after train 12 was removed')
        await remove.undo()
        assert.equal(await timetable.all(), { 12: 4 }, 'the timetable after taking that back')
      }),
      check('A train that’s new disappears again', async ({ make, assert }) => {
        const timetable = await make('Timetable')
        const move = await make('MoveTrain', timetable, 99, 1)
        await move.run()
        assert.equal(await timetable.all(), { 99: 1 }, 'the timetable after train 99 was put on platform 1')
        await move.undo()
        assert.equal(await timetable.all(), {}, 'the timetable after taking that back')
      }),
      check('The editor takes back the last thing first', async ({ make, assert }) => {
        const [editor, timetable] = [await make('Editor'), await make('Timetable')]
        const moves = []
        for (const platform of [4, 5, 6]) moves.push(await make('MoveTrain', timetable, 12, platform))
        for (const move of moves) await editor.run(move)
        assert.equal(await editor.undo(), true, 'the answer of undo()')
        assert.equal(await timetable.all(), { 12: 5 }, 'the timetable after one undo')
        await editor.undo()
        assert.equal(await timetable.all(), { 12: 4 }, 'the timetable after two')
        await editor.undo()
        assert.equal([await timetable.all(), await editor.undo()], [{}, false], 'the timetable after three, and the answer of a fourth undo(),')
      }),
      check('Redo does it again, as often as you like', async ({ make, assert }) => {
        const [editor, timetable] = [await make('Editor'), await make('Timetable')]
        await editor.run(await make('MoveTrain', timetable, 12, 4))
        await editor.run(await make('RemoveTrain', timetable, 12))
        await editor.undo()
        await editor.undo()
        assert.equal([await editor.redo(), await timetable.all()], [true, { 12: 4 }], 'the answer of redo(), and the timetable,')
        assert.equal([await editor.redo(), await timetable.all(), await editor.redo()], [true, {}, false], 'the same after the second redo(), and the answer of a third,')
        await editor.undo()
        assert.equal(await timetable.all(), { 12: 4 }, 'the timetable after one more undo')
      }),
      check('After something new, there’s nothing to redo', async ({ make, assert }) => {
        const [editor, timetable] = [await make('Editor'), await make('Timetable')]
        await editor.run(await make('MoveTrain', timetable, 12, 4))
        await editor.undo()
        await editor.run(await make('MoveTrain', timetable, 7, 1))
        assert.equal([await editor.redo(), await timetable.all()], [false, { 7: 1 }], 'the answer of redo(), and the timetable,')
      }),
      check('It works with our command too, and forgets one that failed', async ({ make, refusal, assert }) => {
        const [editor, timetable] = [await make('Editor'), await make('Timetable')]
        await timetable.put(12, 4)
        await editor.run(await make('ClosePlatform', timetable, 12))
        const failing = await make('ClosePlatform', timetable, 12)
        await refusal(() => editor.run(failing), 'Our ClosePlatform, for a train that’s gone already,')
        await editor.undo()
        assert.equal([await timetable.all(), await editor.undo()], [{ 12: 4 }, false], 'the timetable after one undo, and the answer of another,')
      }, {
        with: [file('ClosePlatform.java close-platform.js', `
class ClosePlatform implements Command {
  private final Timetable timetable;
  private final int train;
  private Integer platform;

  ClosePlatform(Timetable timetable, int train) {
    this.timetable = timetable;
    this.train = train;
  }

  @Override
  public void run() {
    platform = timetable.platformOf(train);
    if (platform == null) {
      throw new IllegalStateException("There's no train " + train);
    }
    timetable.remove(train);
  }

  @Override
  public void undo() {
    timetable.put(train, platform);
  }
}
`, `
class ClosePlatform {
  #timetable
  #train
  #platform

  constructor(timetable, train) {
    this.#timetable = timetable
    this.#train = train
  }

  run() {
    this.#platform = this.#timetable.platformOf(this.#train)
    if (this.#platform === undefined) throw new Error(\`There’s no train \${this.#train}\`)
    this.#timetable.remove(this.#train)
  }

  undo() {
    this.#timetable.put(this.#train, this.#platform)
  }
}

module.exports = { ClosePlatform }
`)],
      }),
    ],
    hints: [
      'A command gets everything through its constructor, and keeps it in fields. It needs one more field for the old platform. `run()` fills that first: «`before = timetable.platformOf(train);`¦`this.#before = this.#timetable.platformOf(this.#train)`».',
      '`undo()` puts the old platform back. If there wasn’t one, because the train was new, «`before` is `null`¦`#before` is `undefined`», and the train has to go.',
      'The editor has two piles: «`Deque<Command>` with `push` and `pop`¦arrays with `push` and `pop`». `run` puts the command on the first pile and empties the second. `undo` moves one over, and `redo` moves it back.',
    ],
    takeaway: 'Make an object of what you do, and let it remember how things were before. Then you can take it back, repeat it, or do it later.',
  },

  'design-simple': {
    mode: 'write', file: either('Prices.java', 'prices.js'),
    story: 'Somebody has just read a book about patterns. To work out what a ticket costs, there’s now a factory for strategies, and a listener that listens to nothing. That’s eleven classes. There’s still only one price.',
    learn: [
      'A pattern is an answer. So ask for the question first: what is it that changes here, or that exists in several kinds?',
      'An interface with one class behind it, a factory that makes one thing, a listener that nobody uses: each is a detour, and everybody has to walk it to understand the code.',
      'Putting a pattern in later is easy, if the code is small and has tests. Taking one out is hard. So wait for the second kind, and often for the third.',
      'Say it aloud in an interview: “I’d start with one method. If a second kind of price comes, I’d pull it out like this.” That shows more than ten patterns at once. What may stay is what a test has to swap, such as a clock.',
    ],
    ...lit(`
interface GreetingStrategy { ‹1›
  String greet(String name); ‹1›
}

class FriendlyGreetingStrategy implements GreetingStrategy { ‹1›
  @Override
  public String greet(String name) {
    return "Hello, " + name; ‹1›
  }
}

class GreetingStrategyFactory { ‹2›
  static GreetingStrategy create() { ‹2›
    return new FriendlyGreetingStrategy(); ‹2›
  }
}

class GreetingManager { ‹3›
  private final GreetingStrategy strategy = GreetingStrategyFactory.create(); ‹3›

  String greet(String name) {
    return strategy.greet(name); ‹3›
  }
}

class Welcome { ‹4›
  String greet(String name) { ‹4›
    return "Hello, " + name; ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    System.out.println(new GreetingManager().greet("Ann")); ‹5›
    System.out.println(new Welcome().greet("Ann")); ‹5›
  }
}
`, `
class GreetingStrategy { ‹1›
  greet(name) { ‹1›
    throw new Error('Every greeting needs a greet of its own') ‹1›
  }
}

class FriendlyGreetingStrategy extends GreetingStrategy { ‹1›
  greet(name) {
    return \`Hello, \${name}\` ‹1›
  }
}

class GreetingStrategyFactory { ‹2›
  static create() { ‹2›
    return new FriendlyGreetingStrategy() ‹2›
  }
}

class GreetingManager { ‹3›
  /** @type {GreetingStrategy} */ ‹3›
  #strategy = GreetingStrategyFactory.create() ‹3›

  greet(name) {
    return this.#strategy.greet(name) ‹3›
  }
}

class Welcome { ‹4›
  greet(name) { ‹4›
    return \`Hello, \${name}\` ‹4›
  }
}

console.log(new GreetingManager().greet('Ann')) ‹5›
console.log(new Welcome().greet('Ann')) ‹5›
`, on => classes(
      [on(1), 'A greeting can be swapped for another one. Only that there’s no other one.', ['GreetingStrategy', 'FriendlyGreetingStrategy']],
      [on(2), 'A factory decides which greeting to make. It always decides the same.', ['GreetingStrategyFactory']],
      [on(3), 'And a manager hands the question on. So far, that’s four classes.', ['GreetingManager']],
      [on(4), 'This does the same, and you understand it at first sight.', ['Welcome']],
      [on(5), 'Both say “Hello, Ann”. When a second greeting really comes, you can still split `Welcome` up.', ['GreetingManager', 'Welcome']],
    )),
    task: 'Read what these eleven do, and tidy up. `new Prices(clock).priceOf(zones, child)` has to give exactly the same answers as now, and refuse the same things. Use two classes at most, with the clock counted in. It stays, because our tests can’t wait until evening.',
    starter: code(`
interface Clock {
  int hour();
}

record PriceRequest(int zones, boolean child, int hour) {}

interface PriceStrategy {
  int apply(int cents, PriceRequest request);
}

class ZonePriceStrategy implements PriceStrategy {
  @Override
  public int apply(int cents, PriceRequest request) {
    if (request.zones() < 1) {
      throw new IllegalArgumentException("A trip has at least one zone");
    }
    return cents + 255 + 100 * (request.zones() - 1);
  }
}

class ChildPriceStrategy implements PriceStrategy {
  @Override
  public int apply(int cents, PriceRequest request) {
    return request.child() ? cents / 2 : cents;
  }
}

class EveningPriceStrategy implements PriceStrategy {
  @Override
  public int apply(int cents, PriceRequest request) {
    return request.hour() >= 19 ? cents - 50 : cents;
  }
}

class PriceStrategyFactory {
  static List<PriceStrategy> createStrategies() {
    return List.of(new ZonePriceStrategy(), new ChildPriceStrategy(), new EveningPriceStrategy());
  }
}

interface PriceListener {
  void priceFound(int cents);
}

class SilentPriceListener implements PriceListener {
  @Override
  public void priceFound(int cents) {
    // Nobody has asked for this yet.
  }
}

class PriceCalculator {
  private final List<PriceStrategy> strategies;
  private final PriceListener listener;

  PriceCalculator(List<PriceStrategy> strategies, PriceListener listener) {
    this.strategies = strategies;
    this.listener = listener;
  }

  int calculate(PriceRequest request) {
    int cents = 0;
    for (PriceStrategy strategy : strategies) {
      cents = strategy.apply(cents, request);
    }
    listener.priceFound(cents);
    return cents;
  }
}

class Prices {
  private final Clock clock;

  Prices(Clock clock) {
    this.clock = clock;
  }

  int priceOf(int zones, boolean child) {
    PriceRequest request = new PriceRequest(zones, child, clock.hour());
    return new PriceCalculator(PriceStrategyFactory.createStrategies(), new SilentPriceListener()).calculate(request);
  }
}
`, `
class Clock {
  hour() {
    throw new Error('Every clock needs an hour of its own')
  }
}

class PriceRequest {
  constructor(zones, child, hour) {
    this.zones = zones
    this.child = child
    this.hour = hour
  }
}

class PriceStrategy {
  apply(cents, request) {
    throw new Error('Every strategy needs an apply of its own')
  }
}

class ZonePriceStrategy extends PriceStrategy {
  apply(cents, request) {
    if (request.zones < 1) throw new Error('A trip has at least one zone')
    return cents + 255 + 100 * (request.zones - 1)
  }
}

class ChildPriceStrategy extends PriceStrategy {
  apply(cents, request) {
    return request.child ? Math.floor(cents / 2) : cents
  }
}

class EveningPriceStrategy extends PriceStrategy {
  apply(cents, request) {
    return request.hour >= 19 ? cents - 50 : cents
  }
}

class PriceStrategyFactory {
  static createStrategies() {
    return [new ZonePriceStrategy(), new ChildPriceStrategy(), new EveningPriceStrategy()]
  }
}

class PriceListener {
  priceFound(cents) {
    throw new Error('Every listener needs a priceFound of its own')
  }
}

class SilentPriceListener extends PriceListener {
  priceFound(cents) {
    // Nobody has asked for this yet.
  }
}

class PriceCalculator {
  #strategies
  #listener

  constructor(strategies, listener) {
    this.#strategies = strategies
    this.#listener = listener
  }

  calculate(request) {
    let cents = 0
    for (const strategy of this.#strategies) cents = strategy.apply(cents, request)
    this.#listener.priceFound(cents)
    return cents
  }
}

class Prices {
  #clock

  constructor(clock) {
    this.#clock = clock
  }

  priceOf(zones, child) {
    const request = new PriceRequest(zones, child, this.#clock.hour())
    return new PriceCalculator(PriceStrategyFactory.createStrategies(), new SilentPriceListener()).calculate(request)
  }
}

module.exports = { Clock, Prices }
`),
    solution: code(`
interface Clock {
  int hour();
}

class Prices {
  private final Clock clock;

  Prices(Clock clock) {
    this.clock = clock;
  }

  int priceOf(int zones, boolean child) {
    if (zones < 1) {
      throw new IllegalArgumentException("A trip has at least one zone");
    }
    int cents = 255 + 100 * (zones - 1);
    if (child) {
      cents /= 2;
    }
    return clock.hour() >= 19 ? cents - 50 : cents;
  }
}
`, `
class Clock {
  hour() {
    throw new Error('Every clock needs an hour of its own')
  }
}

class Prices {
  #clock

  constructor(clock) {
    this.#clock = clock
  }

  priceOf(zones, child) {
    if (zones < 1) throw new Error('A trip has at least one zone')
    let cents = 255 + 100 * (zones - 1)
    if (child) cents = Math.floor(cents / 2)
    return this.#clock.hour() >= 19 ? cents - 50 : cents
  }
}

module.exports = { Clock, Prices }
`),
    tests: (() => {
      const FIXED = file('FixedClock.java fixed-clock.js', `
class FixedClock implements Clock {
  private final int hour;

  FixedClock(int hour) {
    this.hour = hour;
  }

  @Override
  public int hour() {
    return hour;
  }
}
`, `
class FixedClock {
  #hour

  constructor(hour) {
    this.#hour = hour
  }

  hour() {
    return this.#hour
  }
}

module.exports = { FixedClock }
`)
      const at = async ({ make }, hour) => make('Prices', await make('FixedClock', hour))
      return [
        check('During the day, everybody pays the same as before', async t => {
          const prices = await at(t, 10)
          t.assert.equal([await prices.priceOf(1, false), await prices.priceOf(4, false)], [255, 555], 'the prices for one zone and for four')
          t.assert.equal([await prices.priceOf(1, true), await prices.priceOf(4, true)], [127, 277], 'the prices for a child, for one zone and for four')
        }, { with: [FIXED] }),
        check('In the evening, too', async t => {
          const prices = await at(t, 19)
          t.assert.equal([await prices.priceOf(2, false), await prices.priceOf(2, true)], [305, 127], 'the prices for two zones at 19:00, for a grown-up and for a child,')
          t.assert.equal(await (await at(t, 18)).priceOf(2, false), 355, 'the price for two zones at 18:00')
        }, { with: [FIXED] }),
        check('What made no sense before is still refused', async t => {
          const prices = await at(t, 10)
          await t.refusal(() => prices.priceOf(0, false), 'A trip through 0 zones')
        }, { with: [FIXED] }),
        { name: 'Two classes are enough', look: all => (all.match(/\b(?:class|interface|record|enum)\s+[A-Z]\w*/g) ?? []).length <= 2, tip: 'Only `Clock` and `Prices` are left in the end. Move what the others do into `priceOf`, and delete them.' },
      ]
    })(),
    hints: [
      'Follow one call from `priceOf` to the end, and write down what happens to the cents. The factory has the order: zones first, then children, then the evening.',
      'All of that fits into `priceOf`: a price for the first zone, one for each further zone, then two «`if`s¦`if`s». The hour comes from «`clock.hour()`¦`this.#clock.hour()`», as before.',
      'Look closely at the edges. Children pay half before the 50 cents come off. The evening begins at 19:00 sharp. And fewer than one zone is still an error.',
    ],
    takeaway: 'Patterns cost something: every reader pays. Begin with the simplest thing that works, and take a pattern when the problem is there.',
  },
}

export default { lessons, build, test }
