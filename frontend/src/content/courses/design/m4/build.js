// The build of module 4: a cinema on the evening everybody wants to go. Seats are held, paid for,
// and never sold twice, no matter who presses what at which moment.
import { asks, survives, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, drawn, file, neat } from '../parts.js'
import page from './page.js'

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
const { Clock } = require('./clock')

/** Only moves on when we say so. */
class TestClock extends Clock {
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
const BANK = file('TestBank.java test-bank.js', `
/** A bank for the checks. It takes its time, and refuses the first few payments if you ask it to. */
class TestBank implements Payments {
  private final Map<String, Integer> paid = new ConcurrentHashMap<>();
  private final AtomicInteger refusals;

  TestBank(int refusals) {
    this.refusals = new AtomicInteger(refusals);
  }

  @Override
  public void charge(String who, int cents) {
    try {
      Thread.sleep(200);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
    if (refusals.getAndDecrement() > 0) {
      throw new IllegalStateException("The card was refused");
    }
    paid.merge(who, cents, Integer::sum);
  }

  @Override
  public void refund(String who, int cents) {
    paid.merge(who, -cents, Integer::sum);
  }

  int paid(String who) {
    return paid.getOrDefault(who, 0);
  }
}
`, `
const { Payments } = require('./payments')

/** A bank for the checks. It takes its time, and refuses the first few payments if you ask it to. */
class TestBank extends Payments {
  #paid = new Map()
  #refusals

  constructor(refusals) {
    super()
    this.#refusals = refusals
  }

  async charge(who, cents) {
    await new Promise(done => { setTimeout(done, 200) })
    if (this.#refusals-- > 0) throw new Error('The card was refused')
    this.#paid.set(who, this.paid(who) + cents)
  }

  async refund(who, cents) {
    this.#paid.set(who, this.paid(who) - cents)
  }

  paid(who) {
    return this.#paid.get(who) ?? 0
  }
}

module.exports = { TestBank }
`)
/** Changes every list it can get hold of. A hold must not change with it. */
const FICKLE = file('FickleGuest.java fickle-guest.js', `
class FickleGuest {
  static Hold pick(Cinema cinema) {
    List<String> seats = new ArrayList<>(List.of("A1", "A2"));
    Hold hold = cinema.hold("Ann", seats);
    seats.set(0, "B3");
    return hold;
  }

  static void scribble(Hold hold) {
    try {
      hold.seats().set(0, "B2");
    } catch (UnsupportedOperationException e) {
      // Very good. This list can't be changed.
    }
  }
}
`, `
class FickleGuest {
  static async pick(cinema) {
    const seats = ['A1', 'A2']
    const hold = await cinema.hold('Ann', seats)
    seats[0] = 'B3'
    return hold
  }

  static scribble(hold) {
    try { hold.seats[0] = 'B2' } catch { /* Very good. This list can’t be changed. */ }
  }
}

module.exports = { FickleGuest }
`)
const OURS = [CLOCK, BANK]
const SEATS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3']

/** A small cinema for the checks: two rows of three, 12 dollars a seat. */
async function open({ make }, refusals = 0) {
  const [clock, bank] = [await make('TestClock'), await make('TestBank', refusals)]
  return { clock, bank, cinema: await make('Cinema', SEATS, 1200, bank, clock) }
}
/** The same with the slow bank, where Ann holds two seats. While the bank thinks, Ben may want one of them. */
async function slow({ make, read }, seconds, rival) {
  const bank = await make('SlowPayments', seconds)
  const cinema = await make('Cinema', SEATS, 1200, bank, bank)
  const hold = await cinema.hold('Ann', ['A1', 'A2'])
  if (rival) await bank.meanwhile(cinema, 'Ben', ['A2', 'A3'])
  return { bank, cinema, id: await read(hold, 'id') }
}
/** Pays, and says whether that worked. What went wrong doesn't matter here. */
const paying = async (cinema, id) => { try { await cinema.pay(id); return true } catch { return false } }
const ok = results => results.filter(r => !r.error).length

export default {
  open: ({ load }) => load('app.js'),
  page,
  intro: 'Friday evening, and a film that everybody wants to see. People pick their seats and get ten minutes to pay. The page is finished, and so is the bank. In the middle, there’s a hole: the class that decides who gets which seat, while a hundred people press buttons at the same time.',
  steps: [
    '`Hold(id, who, seats, until)` is a hold on some seats, and never changes. `isOver(now)` is true as soon as `now` has reached `until`.',
    '`Cinema(seats, cents, payments, clock)` gets the names of all seats, the price of one, a bank and a clock. `free()` gives the free seats, in the order of the list.',
    '`hold(who, seats)` holds all of these seats for ten minutes, or none of them, and gives back the `Hold`. It’s refused if one of them isn’t free or doesn’t exist, if a seat is in the list twice, or if the list is empty.',
    '`pay(id)` charges for all seats of this hold, and gives back a `Ticket`. If time is up, it’s refused, and nobody is charged. If the bank refuses the card, that error goes on to the caller, and the seats stay held for as long as they were.',
    'Many people do this at once. No seat is sold twice, and a double click on “Pay” charges once. The bank takes its time, and nobody else should have to wait for that.',
    'Whatever happens: whoever paid has the seats, or gets the money back with `refund`.',
  ],
  given: [
    file('Payments.java payments.js', `
/** The bank. Answers can take a while. */
interface Payments {
  /** Throws an exception if the card is refused. Then nothing was paid. */
  void charge(String who, int cents);

  /** Gives money back. */
  void refund(String who, int cents);
}
`, `
/** The bank. Answers can take a while. */
class Payments {
  /** Throws an error if the card is refused. Then nothing was paid. */
  async charge(who, cents) {
    throw new Error('Every bank needs a charge of its own')
  }

  /** Gives money back. */
  async refund(who, cents) {
    throw new Error('Every bank needs a refund of its own')
  }
}

module.exports = { Payments }
`),
    file('Clock.java clock.js', `
interface Clock {
  /** The time in seconds. */
  long now();
}
`, `
class Clock {
  /** The time in seconds. */
  now() {
    throw new Error('Every clock needs a now of its own')
  }
}

module.exports = { Clock }
`),
    file('Ticket.java ticket.js', `
/** Paid, and theirs. */
record Ticket(String who, List<String> seats, int cents) {}
`, `
/** Paid, and theirs. */
class Ticket {
  constructor(who, seats, cents) {
    this.who = who
    this.seats = seats
    this.cents = cents
    Object.freeze(this)
  }
}

module.exports = { Ticket }
`),
    file('HallClock.java hall-clock.js', `
/** The real time. For trying things out, you can also turn it forward. */
class HallClock implements Clock {
  private final AtomicLong turned = new AtomicLong();

  @Override
  public long now() {
    return System.currentTimeMillis() / 1000 + turned.get();
  }

  void turn(int minutes) {
    turned.addAndGet(minutes * 60);
  }
}
`, `
const { Clock } = require('./clock')

/** The real time. For trying things out, you can also turn it forward. */
class HallClock extends Clock {
  #turned = 0

  now() {
    return Math.floor(Date.now() / 1000) + this.#turned
  }

  turn(minutes) {
    this.#turned += minutes * 60
  }
}

module.exports = { HallClock }
`),
    file('CardPayments.java card-payments.js', `
/** Stands for a bank. You can put it in a bad mood: it can refuse cards, or think for a quarter of an hour. */
class CardPayments implements Payments {
  private final HallClock clock;
  private final Map<String, Integer> paid = new ConcurrentHashMap<>();
  private volatile String mood = "quick";

  CardPayments(HallClock clock) {
    this.clock = clock;
  }

  void mood(String mood) {
    this.mood = mood;
  }

  @Override
  public void charge(String who, int cents) {
    if (mood.equals("strict")) {
      throw new IllegalStateException("The bank refuses this card");
    }
    if (mood.equals("slow")) {
      clock.turn(15);
    }
    paid.merge(who, cents, Integer::sum);
  }

  @Override
  public void refund(String who, int cents) {
    paid.merge(who, -cents, Integer::sum);
  }

  Map<String, Integer> paid() {
    return Map.copyOf(paid);
  }
}
`, `
const { Payments } = require('./payments')

/** Stands for a bank. You can put it in a bad mood: it can refuse cards, or think for a quarter of an hour. */
class CardPayments extends Payments {
  #clock
  #paid = new Map()
  #mood = 'quick'

  constructor(clock) {
    super()
    this.#clock = clock
  }

  mood(mood) {
    this.#mood = mood
  }

  async charge(who, cents) {
    if (this.#mood === 'strict') throw new Error('The bank refuses this card')
    if (this.#mood === 'slow') this.#clock.turn(15)
    this.#paid.set(who, (this.#paid.get(who) ?? 0) + cents)
  }

  async refund(who, cents) {
    this.#paid.set(who, this.#paid.get(who) - cents)
  }

  paid() {
    return Object.fromEntries(this.#paid)
  }
}

module.exports = { CardPayments }
`),
    file('CinemaController.java app.js', `
/** Turns requests from the web page into calls to the cinema. Many of them run at the same time, and nothing here holds them up. */
@RestController
@RequestMapping("/api")
class CinemaController {
  private static final List<String> SEATS = Stream.of("A", "B", "C", "D")
      .flatMap(row -> IntStream.rangeClosed(1, 6).mapToObj(number -> row + number))
      .toList();

  private final HallClock clock = new HallClock();
  private final CardPayments payments = new CardPayments(clock);
  private final Cinema cinema = new Cinema(SEATS, 1200, payments, clock);

  record Wish(String who, List<String> seats) {}

  record Mood(String mood) {}

  record Turn(int minutes) {}

  @GetMapping("/cinema")
  Map<String, Object> show() {
    return Map.of("seats", SEATS, "free", cinema.free(), "paid", payments.paid(), "now", clock.now());
  }

  @PostMapping("/holds")
  @ResponseStatus(HttpStatus.CREATED)
  Hold hold(@RequestBody Wish wish) {
    return cinema.hold(wish.who(), wish.seats());
  }

  @PostMapping("/holds/{id}/payment")
  Ticket pay(@PathVariable int id) {
    return cinema.pay(id);
  }

  @PutMapping("/bank")
  Mood bank(@RequestBody Mood mood) {
    payments.mood(mood.mood());
    return mood;
  }

  @PostMapping("/clock")
  Turn turn(@RequestBody Turn turn) {
    clock.turn(turn.minutes());
    return turn;
  }

  @ExceptionHandler(RuntimeException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> refused(RuntimeException e) {
    return Map.of("error", String.valueOf(e.getMessage()));
  }
}
`, `
const path = require('node:path')
const express = require('express')
const { CardPayments } = require('./card-payments')
const { Cinema } = require('./cinema')
const { HallClock } = require('./hall-clock')

// Turns requests from the web page into calls to the cinema.
const SEATS = ['A', 'B', 'C', 'D'].flatMap(row => [1, 2, 3, 4, 5, 6].map(number => row + number))
const clock = new HallClock()
const payments = new CardPayments(clock)
const cinema = new Cinema(SEATS, 1200, payments, clock)

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

app.get('/api/cinema', async (req, res) => {
  res.json({ seats: SEATS, free: await cinema.free(), paid: payments.paid(), now: clock.now() })
})

app.post('/api/holds', async (req, res) => {
  res.status(201).json(await cinema.hold(req.body.who, req.body.seats))
})

app.post('/api/holds/:id/payment', async (req, res) => {
  res.json(await cinema.pay(Number(req.params.id)))
})

app.put('/api/bank', (req, res) => {
  payments.mood(req.body.mood)
  res.json({ mood: req.body.mood })
})

app.post('/api/clock', (req, res) => {
  clock.turn(req.body.minutes)
  res.json({ minutes: req.body.minutes })
})

app.use((err, req, res, next) => {
  res.status(409).json({ error: err.message })
})

module.exports = app
`),
  ],
  adds: either({
    'Hold.java': `record Hold(int id, String who, List<String> seats, long until) {

  /** Are the ten minutes over? */
  boolean isOver(long now) {
    return true;
  }
}
`,
    'Cinema.java': `class Cinema {

  Cinema(List<String> seats, int cents, Payments payments, Clock clock) {
    // What does it have to remember?
  }

  /** The seats that anybody can have right now, in the order of the hall. */
  List<String> free() {
    return List.of();
  }

  /** Holds all of these seats for ten minutes, or none of them. */
  Hold hold(String who, List<String> seats) {
    throw new IllegalStateException("The box office isn't open yet");
  }

  /** Charges for a hold, and turns it into a ticket. */
  Ticket pay(int id) {
    throw new IllegalStateException("The box office isn't open yet");
  }
}
`,
  }, {
    'hold.js': `class Hold {
  constructor(id, who, seats, until) {
    // What does it have to remember?
  }

  /** Are the ten minutes over? */
  isOver(now) {
    return true
  }
}

module.exports = { Hold }
`,
    'cinema.js': `const { Hold } = require('./hold')
const { Ticket } = require('./ticket')

class Cinema {
  constructor(seats, cents, payments, clock) {
    // What does it have to remember?
  }

  /** The seats that anybody can have right now, in the order of the hall. */
  free() {
    return []
  }

  /** Holds all of these seats for ten minutes, or none of them. */
  hold(who, seats) {
    throw new Error('The box office isn’t open yet')
  }

  /** Charges for a hold, and turns it into a ticket. */
  async pay(id) {
    throw new Error('The box office isn’t open yet')
  }
}

module.exports = { Cinema }
`,
  }),
  solution: either({
    'Hold.java': `record Hold(int id, String who, List<String> seats, long until) {

  Hold {
    seats = List.copyOf(seats);
  }

  /** Are the ten minutes over? */
  boolean isOver(long now) {
    return now >= until;
  }
}
`,
    'Cinema.java': `class Cinema {
  private static final int TEN_MINUTES = 600;

  private final List<String> seats;
  private final int cents;
  private final Payments payments;
  private final Clock clock;

  private final Map<Integer, Hold> holds = new HashMap<>();
  /** What's being paid right now. These can't run out, and nobody can pay them a second time. */
  private final Map<Integer, Hold> paying = new HashMap<>();
  private final Set<String> sold = new HashSet<>();
  private int lastId = 0;

  Cinema(List<String> seats, int cents, Payments payments, Clock clock) {
    this.seats = List.copyOf(seats);
    this.cents = cents;
    this.payments = payments;
    this.clock = clock;
  }

  /** The seats that anybody can have right now, in the order of the hall. */
  synchronized List<String> free() {
    long now = clock.now();
    holds.values().removeIf(hold -> hold.isOver(now));
    Set<String> taken = new HashSet<>(sold);
    holds.values().forEach(hold -> taken.addAll(hold.seats()));
    paying.values().forEach(hold -> taken.addAll(hold.seats()));
    return seats.stream().filter(seat -> !taken.contains(seat)).toList();
  }

  /** Holds all of these seats for ten minutes, or none of them. */
  synchronized Hold hold(String who, List<String> wanted) {
    if (wanted.isEmpty() || new HashSet<>(wanted).size() < wanted.size()) {
      throw new IllegalArgumentException("Pick at least one seat, and each only once");
    }
    if (!free().containsAll(wanted)) {
      throw new IllegalStateException("Not all of these seats are free: " + String.join(", ", wanted));
    }
    Hold hold = new Hold(++lastId, who, wanted, clock.now() + TEN_MINUTES);
    holds.put(hold.id(), hold);
    return hold;
  }

  /** Charges for a hold, and turns it into a ticket. While the bank is thinking, nobody else has to wait. */
  Ticket pay(int id) {
    Hold hold = beginPaying(id);
    int total = cents * hold.seats().size();
    try {
      payments.charge(hold.who(), total);
    } catch (RuntimeException e) {
      putBack(hold);
      throw e;
    }
    sell(hold);
    return new Ticket(hold.who(), hold.seats(), total);
  }

  private synchronized Hold beginPaying(int id) {
    Hold hold = holds.get(id);
    if (hold == null || hold.isOver(clock.now())) {
      throw new IllegalStateException("There's nothing to pay under number " + id);
    }
    holds.remove(id);
    paying.put(id, hold);
    return hold;
  }

  private synchronized void putBack(Hold hold) {
    paying.remove(hold.id());
    holds.put(hold.id(), hold);
  }

  private synchronized void sell(Hold hold) {
    paying.remove(hold.id());
    sold.addAll(hold.seats());
  }
}
`,
  }, {
    'hold.js': `class Hold {
  constructor(id, who, seats, until) {
    this.id = id
    this.who = who
    this.seats = Object.freeze([...seats])
    this.until = until
    Object.freeze(this)
  }

  /** Are the ten minutes over? */
  isOver(now) {
    return now >= this.until
  }
}

module.exports = { Hold }
`,
    'cinema.js': `const { Hold } = require('./hold')
const { Ticket } = require('./ticket')

const TEN_MINUTES = 600

class Cinema {
  #seats
  #cents
  /** @type {Payments} */
  #payments
  /** @type {Clock} */
  #clock
  /** @type {Map<number, Hold>} */
  #holds = new Map()
  /** What’s being paid right now. These can’t run out, and nobody can pay them a second time. */
  #paying = new Map()
  #sold = new Set()
  #lastId = 0

  constructor(seats, cents, payments, clock) {
    this.#seats = [...seats]
    this.#cents = cents
    this.#payments = payments
    this.#clock = clock
  }

  /** The seats that anybody can have right now, in the order of the hall. */
  free() {
    const now = this.#clock.now()
    for (const hold of this.#holds.values()) if (hold.isOver(now)) this.#holds.delete(hold.id)
    const taken = new Set([...this.#sold, ...[...this.#holds.values(), ...this.#paying.values()].flatMap(hold => hold.seats)])
    return this.#seats.filter(seat => !taken.has(seat))
  }

  /** Holds all of these seats for ten minutes, or none of them. */
  hold(who, seats) {
    if (!seats.length || new Set(seats).size < seats.length) throw new Error('Pick at least one seat, and each only once')
    const free = this.free()
    if (!seats.every(seat => free.includes(seat))) throw new Error(\`Not all of these seats are free: \${seats.join(', ')}\`)
    const hold = new Hold(++this.#lastId, who, seats, this.#clock.now() + TEN_MINUTES)
    this.#holds.set(hold.id, hold)
    return hold
  }

  /** Charges for a hold, and turns it into a ticket. */
  async pay(id) {
    const hold = this.#holds.get(id)
    if (!hold || hold.isOver(this.#clock.now())) throw new Error(\`There’s nothing to pay under number \${id}\`)
    // From here on it’s being paid. That’s written down before the first await, so a second click finds nothing.
    this.#holds.delete(id)
    this.#paying.set(id, hold)
    const total = this.#cents * hold.seats.length
    try {
      await this.#payments.charge(hold.who, total)
      hold.seats.forEach(seat => this.#sold.add(seat))
    } catch (error) {
      this.#holds.set(id, hold)
      throw error
    } finally {
      this.#paying.delete(id)
    }
    return new Ticket(hold.who, hold.seats, total)
  }
}

module.exports = { Cinema }
`,
  }),
  hints: [
    'Begin with `free()`. A seat is free if it isn’t sold and no hold that’s still running has it. Then `hold` is easy: it asks `free()` whether all of the seats are in there.',
    '`pay` has three parts. First, look the hold up and write down that it’s being paid. Then ask the bank. At last, write down that the seats are sold. «Only the first and the last part need `synchronized`. Put each into a small method of its own, and leave `pay` without it¦What’s before the first `await` can’t be interrupted. So take the hold out of the list there, and a second click won’t find it».',
    'A hold that’s being paid needs a place of its own. In there it can’t run out, and nobody can pay it twice. Its seats still aren’t free. If the bank refuses the card, put it back where it was.',
  ],
  checks: [
    ...works(
      check('Held seats aren’t free any more', async t => {
        const { cinema } = await open(t)
        t.assert.equal(await cinema.free(), SEATS, 'the free seats at first')
        const [ann, ben] = [await cinema.hold('Ann', ['B2', 'A1']), await cinema.hold('Ben', ['A3'])]
        t.assert.equal(await cinema.free(), ['A2', 'B1', 'B3'], 'the free seats, with Ann on A1 and B2 and Ben on A3,')
        t.assert.equal([await t.read(ann, 'who'), await t.read(ann, 'seats'), await t.read(ann, 'until')], ['Ann', ['B2', 'A1'], 600], 'who, seats and until of Ann’s hold')
        t.assert.equal(await t.read(ann, 'id') === await t.read(ben, 'id'), false, 'whether both holds have the same id')
      }, { with: OURS }),
      check('All of the seats, or none', async t => {
        const { cinema } = await open(t)
        await cinema.hold('Ann', ['A2'])
        await t.refusal(() => cinema.hold('Ben', ['A1', 'A2']), 'Holding A1 and A2, while Ann has A2,')
        await t.refusal(() => cinema.hold('Ben', ['A1', 'Z9']), 'Holding A1 and Z9, which doesn’t exist,')
        await t.refusal(() => cinema.hold('Ben', ['A1', 'A1']), 'Holding A1 twice in the same list')
        await t.refusal(() => cinema.hold('Ben', []), 'Holding no seat at all')
        t.assert.equal(await cinema.free(), ['A1', 'A3', 'B1', 'B2', 'B3'], 'the free seats after all that')
      }, { with: OURS }),
      check('After ten minutes, the seats are free again', async t => {
        const { cinema, clock, bank } = await open(t)
        const id = await t.read(await cinema.hold('Ann', ['A1', 'A2']), 'id')
        await clock.forward(599)
        t.assert.equal(await cinema.free(), ['A3', 'B1', 'B2', 'B3'], 'the free seats after 599 seconds')
        await clock.forward(1)
        await t.refusal(() => cinema.pay(id), 'Paying after 600 seconds')
        t.assert.equal(await cinema.free(), SEATS, 'the free seats after 600 seconds')
        t.assert.equal(await bank.paid('Ann'), 0, 'the cents that Ann paid')
        await cinema.hold('Ben', ['A2', 'A3'])
        t.assert.equal(await cinema.free(), ['A1', 'B1', 'B2', 'B3'], 'the free seats, now that Ben has A2 and A3,')
      }, { with: OURS }),
      check('Whoever pays gets a ticket, and keeps the seats', async t => {
        const { cinema, clock, bank } = await open(t)
        const id = await t.read(await cinema.hold('Ann', ['A1', 'A2']), 'id')
        await clock.forward(500)
        const ticket = await cinema.pay(id)
        t.assert.equal([await t.read(ticket, 'who'), await t.read(ticket, 'seats'), await t.read(ticket, 'cents')], ['Ann', ['A1', 'A2'], 2400], 'who, seats and cents of the ticket')
        await clock.forward(5000)
        t.assert.equal([await cinema.free(), await bank.paid('Ann')], [['A3', 'B1', 'B2', 'B3'], 2400], 'the free seats much later, and what Ann paid,')
        await t.refusal(() => cinema.pay(id), 'Paying for the same hold again')
        await t.refusal(() => cinema.pay(12345), 'Paying for a hold that never was')
        t.assert.equal(await bank.paid('Ann'), 2400, 'what Ann paid in the end')
      }, { with: OURS }),
      check('If the card is refused, the seats stay held', async t => {
        const { cinema, clock, bank } = await open(t, 2)
        const id = await t.read(await cinema.hold('Ann', ['A1']), 'id')
        await clock.forward(400)
        const { message } = await t.refusal(() => cinema.pay(id), 'Paying with a card that the bank refuses')
        t.assert.equal(message, 'The card was refused', 'the message of the error')
        t.assert.equal((await cinema.free()).includes('A1'), false, 'whether A1 is free right after that')
        await clock.forward(100)
        await t.refusal(() => cinema.pay(id), 'Paying with the second card, which is refused as well,')
        await cinema.pay(id)
        t.assert.equal(await bank.paid('Ann'), 1200, 'what Ann paid with her third card')
      }, { with: OURS }),
      check('A refused card doesn’t buy more time', async t => {
        const { cinema, clock } = await open(t, 1)
        const id = await t.read(await cinema.hold('Ann', ['A1']), 'id')
        await clock.forward(400)
        await t.refusal(() => cinema.pay(id), 'Paying with a card that the bank refuses')
        await clock.forward(200)
        t.assert.equal((await cinema.free()).includes('A1'), true, 'whether A1 is free 600 seconds after Ann picked it')
        await t.refusal(() => cinema.pay(id), 'Paying after 600 seconds')
      }, { with: OURS }),
      check('Two want the same seat at the same moment', t => t.together({
        start: async t2 => (await open(t2)).cinema,
        callers: [['Ann', c => c.hold('Ann', ['A1', 'A2'])], ['Ben', c => c.hold('Ben', ['A2', 'A3'])]],
        judge: async (results, cinema) => {
          if (ok(results) !== 1) return `${ok(results) ? 'Both' : 'Neither of them'} got seat A2.`
          const [free, want] = [await cinema.free(), results[0].error ? 'A1,B1,B2,B3' : 'A3,B1,B2,B3']
          if (free.join() !== want) return `${results[0].error ? 'Ben' : 'Ann'} got the seats, so ${want.replaceAll(',', ', ')} should be free, but it’s ${free.join(', ') || 'none'}.`
        },
      }), { with: OURS }),
      check('A double click pays once', t => t.together({
        start: async t2 => { const it = await open(t2); return { ...it, id: await t2.read(await it.cinema.hold('Ann', ['A1', 'A2']), 'id') } },
        callers: [['Ann', s => s.cinema.pay(s.id)], ['Ann’s second click', s => s.cinema.pay(s.id)]],
        judge: async (results, { bank, cinema }) => {
          const paid = await bank.paid('Ann')
          if (paid !== 2400) return `Ann should pay 2400 cents, but paid ${paid}.`
          if (!ok(results)) return 'Ann paid, but didn’t get a ticket.'
          if ((await cinema.free()).includes('A1')) return 'Ann paid for A1, but it’s still free.'
        },
      }), { with: OURS }),
      check('Nobody waits while somebody else pays', t => t.together({
        start: async t2 => { const it = await open(t2); return { ...it, id: await t2.read(await it.cinema.hold('Ann', ['A1']), 'id') } },
        callers: [['Ann', s => s.cinema.pay(s.id)], ['Ben', s => s.cinema.hold('Ben', ['B1', 'B2'])]],
        judge: async (results, { cinema }) => {
          if (ok(results) !== 2) return 'Ann paid for A1 and Ben picked B1 and B2, but not both of them got what they wanted.'
          const free = (await cinema.free()).join(', ')
          if (free !== 'A2, A3, B3') return `A2, A3 and B3 should be free, but it’s ${free || 'none'}.`
        },
      }), { with: OURS }),
      asks('The app works with your classes',
        ['POST /api/holds', { send: { who: 'Ann', seats: ['B3', 'B4'] }, status: 201, has: { id: 1, who: 'Ann', seats: ['B3', 'B4'] } }],
        ['POST /api/holds', { send: { who: 'Ben', seats: ['B4', 'B5'] }, status: 409 }],
        ['PUT /api/bank', { send: { mood: 'strict' } }],
        ['POST /api/holds/1/payment', { send: {}, status: 409, has: { error: 'The bank refuses this card' } }],
        ['PUT /api/bank', { send: { mood: 'quick' } }],
        ['POST /api/holds/1/payment', { send: {}, has: { who: 'Ann', seats: ['B3', 'B4'], cents: 2400 } }],
        ['POST /api/holds', { send: { who: 'Ben', seats: ['A1'] }, status: 201, has: { id: 2 } }],
        ['POST /api/clock', { send: { minutes: 10 } }],
        ['POST /api/holds/2/payment', { send: {}, status: 409 }],
        ['GET /api/cinema', { has: { paid: { Ann: 2400 }, free: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'B1', 'B2', 'B5', 'B6', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'] } }],
      ),
    ),
    ...survives(
      check('Time runs out while the bank is thinking', async t => {
        const { bank, cinema, id } = await slow(t, 900)
        const paid = await paying(cinema, id)
        const [cents, free] = [await bank.paid('Ann'), await cinema.free()]
        if (paid) t.assert.equal([cents, free], [2400, ['A3', 'B1', 'B2', 'B3']], 'what Ann paid, and the free seats, now that she has a ticket,')
        else t.assert.equal(cents, 0, 'what Ann paid in the end, as she didn’t get a ticket,')
      }),
      check('Somebody else wants the seats in the meantime', async t => {
        const { bank, cinema, id } = await slow(t, 900, true)
        const [paid, taken] = [await paying(cinema, id), await bank.gotThem()]
        t.assert.equal([paid, taken].filter(Boolean).length, 1, 'how many people have seat A2, after Ben wanted it while Ann’s bank was thinking,')
        t.assert.equal(await bank.paid('Ann'), paid ? 2400 : 0, paid ? 'what Ann paid for her ticket' : 'what Ann paid in the end, as Ben has the seat now,')
      }),
      check('A slow bank within the ten minutes changes nothing', async t => {
        const { bank, cinema, id } = await slow(t, 60, true)
        t.assert.equal([await paying(cinema, id), await bank.gotThem()], [true, false], 'whether Ann got her ticket, and whether Ben got one of her seats,')
        t.assert.equal([await bank.paid('Ann'), await cinema.free()], [2400, ['A3', 'B1', 'B2', 'B3']], 'what Ann paid, and the free seats,')
      }),
    ),
    ...neat(
      { name: 'The cinema only knows `Payments` and `Clock`', look: all => { const cinema = bodyOf(all, 'Cinema'); return cinema !== '' && !/\b(CardPayments|HallClock|SlowPayments|TestBank|TestClock|System|Instant|LocalDateTime|Date|performance|setTimeout|Timer)\b/.test(cinema) }, tip: 'Ask `clock.now()` for the time, and `payments` for the money. What’s behind them is none of its business.' },
      drawn('It has both of them', ({ links }) => ['Payments', 'Clock'].every(to => links.some(l => l.type === 'has' && l.from === 'Cinema' && l.to === to)), 'Keep what the constructor gets in fields: «`private final Payments payments;` and `private final Clock clock;`¦`#payments` and `#clock`, with `/** @type {Payments} */` and `/** @type {Clock} */` above them».'),
      check('Nobody can change a hold', async t => {
        const { cinema } = await open(t)
        const guest = t.statics('FickleGuest')
        const hold = await guest.pick(cinema)
        await t.closed(hold)
        const all = async () => [await t.read(hold, 'seats'), await cinema.free()]
        t.assert.equal(await all(), [['A1', 'A2'], ['A3', 'B1', 'B2', 'B3']], 'the seats of the hold and the free ones, after somebody changed the list they had handed in,')
        await guest.scribble(hold)
        t.assert.equal(await all(), [['A1', 'A2'], ['A3', 'B1', 'B2', 'B3']], 'the seats of the hold and the free ones, after somebody wrote into the list of the hold,')
      }, { with: [...OURS, FICKLE] }),
      check('Nobody can reach into the cinema', async t => {
        const { cinema } = await open(t)
        await cinema.hold('Ann', ['A1'])
        await t.closed(cinema)
      }, { with: OURS }),
      { name: 'Every class has its own file', look: (all, own) => Object.values(own).every(text => (text.match(/^(?:\w+\s+)*(?:class|record|interface|enum)\s+[A-Z]\w*/gm) ?? []).length <= 1), tip: 'Give each class a file with its name.' },
    ),
  ],
  rule: {
    name: 'A bank that thinks too long',
    story: 'Ann presses “Pay” with one minute left. Her bank thinks for a quarter of an hour, and then says yes. Meanwhile her ten minutes are over, and Ben would like to have the seat. We’ve written `SlowPayments`, which does exactly that. Either Ann gets the seats, or she gets her money back. But never neither.',
    files: [
      file('SlowPayments.java slow-payments.js', `
/** A bank that takes its time. It's the clock as well, so time goes by while it's thinking. */
class SlowPayments implements Payments, Clock {
  private final int seconds;
  private final Map<String, Integer> paid = new HashMap<>();
  private long now = 0;
  private Runnable meanwhile = () -> {};
  private boolean gotThem = false;

  SlowPayments(int seconds) {
    this.seconds = seconds;
  }

  /** While the bank is thinking, somebody else tries to get these seats. */
  void meanwhile(Cinema cinema, String who, List<String> seats) {
    meanwhile = () -> {
      try {
        cinema.hold(who, seats);
        gotThem = true;
      } catch (RuntimeException e) {
        gotThem = false;
      }
    };
  }

  boolean gotThem() {
    return gotThem;
  }

  @Override
  public long now() {
    return now;
  }

  @Override
  public void charge(String who, int cents) {
    now += seconds;
    meanwhile.run();
    paid.merge(who, cents, Integer::sum);
  }

  @Override
  public void refund(String who, int cents) {
    paid.merge(who, -cents, Integer::sum);
  }

  int paid(String who) {
    return paid.getOrDefault(who, 0);
  }
}
`, `
const { Payments } = require('./payments')

/** A bank that takes its time. It’s the clock as well, so time goes by while it’s thinking. */
class SlowPayments extends Payments {
  #seconds
  #paid = new Map()
  #now = 0
  #meanwhile = () => {}
  #gotThem = false

  constructor(seconds) {
    super()
    this.#seconds = seconds
  }

  /** While the bank is thinking, somebody else tries to get these seats. */
  meanwhile(cinema, who, seats) {
    this.#meanwhile = async () => {
      try {
        await cinema.hold(who, seats)
        this.#gotThem = true
      } catch {
        this.#gotThem = false
      }
    }
  }

  gotThem() {
    return this.#gotThem
  }

  now() {
    return this.#now
  }

  async charge(who, cents) {
    this.#now += this.#seconds
    await this.#meanwhile()
    this.#paid.set(who, this.paid(who) + cents)
  }

  async refund(who, cents) {
    this.#paid.set(who, this.paid(who) - cents)
  }

  paid(who) {
    return this.#paid.get(who) ?? 0
  }
}

module.exports = { SlowPayments }
`),
    ],
  },
  home: [
    file('CinemaTest.java cinema.test.js', `
class CinemaTest {
  private static final List<String> SEATS = List.of("A1", "A2", "A3", "A4");

  /** Lets both do their work at the same moment, and counts for how many it went well. */
  private int atOnce(Runnable one, Runnable two) throws InterruptedException {
    AtomicInteger went = new AtomicInteger();
    CountDownLatch ready = new CountDownLatch(1);
    List<Thread> threads = Stream.of(one, two).map(work -> new Thread(() -> {
      try {
        ready.await();
        work.run();
        went.incrementAndGet();
      } catch (InterruptedException | IllegalStateException e) {
        // Refused. That's one less.
      }
    })).toList();
    threads.forEach(Thread::start);
    ready.countDown();
    for (Thread thread : threads) {
      thread.join();
    }
    return went.get();
  }

  @Test
  void aSeatIsOnlyHeldOnceEvenIfTwoWantItAtTheSameMoment() throws InterruptedException {
    for (int round = 0; round < 500; round++) {
      SlowPayments bank = new SlowPayments(0);
      Cinema cinema = new Cinema(SEATS, 1200, bank, bank);
      assertEquals(1, atOnce(() -> cinema.hold("Ann", List.of("A1", "A2")), () -> cinema.hold("Ben", List.of("A2", "A3"))));
      assertEquals(2, cinema.free().size());
    }
  }

  @Test
  void aDoubleClickPaysOnce() throws InterruptedException {
    for (int round = 0; round < 500; round++) {
      SlowPayments bank = new SlowPayments(0);
      Cinema cinema = new Cinema(SEATS, 1200, bank, bank);
      int id = cinema.hold("Ann", List.of("A1", "A2")).id();
      atOnce(() -> cinema.pay(id), () -> cinema.pay(id));
      assertEquals(2400, bank.paid("Ann"));
    }
  }

  @Test
  void whoeverPaidHasTheSeatsOrGetsTheMoneyBack() {
    SlowPayments bank = new SlowPayments(900);
    Cinema cinema = new Cinema(SEATS, 1200, bank, bank);
    int id = cinema.hold("Ann", List.of("A1", "A2")).id();
    bank.meanwhile(cinema, "Ben", List.of("A2"));
    boolean annHasThem;
    try {
      cinema.pay(id);
      annHasThem = true;
    } catch (IllegalStateException e) {
      annHasThem = false;
    }
    assertNotEquals(annHasThem, bank.gotThem());
    assertEquals(annHasThem ? 2400 : 0, bank.paid("Ann"));
  }

  @Test
  void allOfTheSeatsOrNone() {
    SlowPayments bank = new SlowPayments(0);
    Cinema cinema = new Cinema(SEATS, 1200, bank, bank);
    cinema.hold("Ann", List.of("A2"));
    assertThrows(IllegalStateException.class, () -> cinema.hold("Ben", List.of("A1", "A2")));
    assertEquals(List.of("A1", "A3", "A4"), cinema.free());
  }
}
`, `
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Cinema } = require('./cinema')
const { SlowPayments } = require('./slow-payments')

const SEATS = ['A1', 'A2', 'A3', 'A4']
function open(seconds) {
  const bank = new SlowPayments(seconds)
  return { bank, cinema: new Cinema(SEATS, 1200, bank, bank) }
}

test('a double click pays once', async () => {
  const { bank, cinema } = open(0)
  const { id } = await cinema.hold('Ann', ['A1', 'A2'])
  const results = await Promise.allSettled([cinema.pay(id), cinema.pay(id)])
  assert.deepEqual(results.map(r => r.status), ['fulfilled', 'rejected'])
  assert.equal(bank.paid('Ann'), 2400)
})

test('somebody else can pick seats while the bank is thinking', async () => {
  const { bank, cinema } = open(0)
  bank.meanwhile(cinema, 'Ben', ['A3'])
  const { id } = await cinema.hold('Ann', ['A1'])
  await cinema.pay(id)
  assert.equal(bank.gotThem(), true)
  assert.deepEqual(await cinema.free(), ['A2', 'A4'])
})

test('whoever paid has the seats, or gets the money back', async () => {
  const { bank, cinema } = open(900)
  const { id } = await cinema.hold('Ann', ['A1', 'A2'])
  bank.meanwhile(cinema, 'Ben', ['A2'])
  const annHasThem = await cinema.pay(id).then(() => true, () => false)
  assert.notEqual(annHasThem, bank.gotThem())
  assert.equal(bank.paid('Ann'), annHasThem ? 2400 : 0)
})

test('all of the seats, or none', async () => {
  const { cinema } = open(0)
  await cinema.hold('Ann', ['A2'])
  await assert.rejects(async () => cinema.hold('Ben', ['A1', 'A2']))
  assert.deepEqual(await cinema.free(), ['A1', 'A3', 'A4'])
})
`),
  ],
  live: [
    ['POST /api/holds', { who: 'Ann', seats: ['B3', 'B4'] }, 201, '"id":1'],
    ['POST /api/holds', { who: 'Ben', seats: ['B4', 'B5'] }, 409, 'error'],
    ['PUT /api/bank', { mood: 'slow' }, 200, 'slow'],
    ['POST /api/holds/1/payment', {}, 200, '"cents":2400'],
    ['GET /api/cinema', undefined, 200, '"Ann":2400'],
  ],
  interview: [
    ['Why isn’t there one lock around the whole of `pay`?', 'Because the bank answers after a second or two, and nobody could pick a seat in that time. The lock is only held for the two short moments when something is written down. In between, the hold is marked as being paid. That’s what protects the seats while no lock does.'],
    ['Now there are two servers. What happens to your locks?', 'They stop helping, as each server has its own. The place that decides has to be one that both share, usually the database. A table with a unique key on show and seat refuses the second one. Or you change a row only if it’s still free, and look whether a row was changed.'],
    ['The server crashes right after the bank said yes. What now?', 'The money is gone, and nobody knows about it. So write down that you’re about to charge before you ask the bank, with a number of your own. After a restart, ask the bank about every number that has no answer yet. Most banks also promise to charge the same number only once.'],
    ['The bank doesn’t answer at all. Is the seat free?', 'You don’t know, and that’s the honest answer. “No answer” is a state of its own, next to paid and refused. Keep the seat, ask again with the same number, and only decide once you know.'],
    ['How do you test something that goes wrong once in ten thousand times?', 'You don’t wait for luck. Hand in the clock and the bank, so that a test decides when time runs out and who comes in between. Then let real threads fight over one seat a few hundred times as well.'],
    ['Somebody holds all the good seats, again and again, for fun. What do you do?', 'Limit it: so many seats for one person, and so many holds in an hour. That’s the rate limiter from this module. It also helps to let people sign in before they can hold anything.'],
  ],
  takeaway: 'Write down what you’re about to do, let go of the lock, wait, and then write down how it ended. Big shops work like that, too.',
}
