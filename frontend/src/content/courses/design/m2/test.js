// The test of module 2.
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, file } from '../parts.js'

export default {
  questions: [
    ask('A class has an `if` for every kind of parcel, and a new kind comes every month. What helps most?',
      ['A small class for each kind, all with the same method', 'A comment above each `if` that explains it', 'A `switch` instead, since it’s easier to read', 'One class for each parcel that was ever sent'],
      'Then a new kind is a new class, and the code that works stays closed. A `switch` still has to be opened each time.'),
    ask('“Open for extension, closed for modification.” What does that mean in practice?',
      ['You can add a new rule without editing the classes that work', 'Everybody may add code, but nobody may delete any', 'Classes may never be changed after a release', 'All methods are open, and all fields are closed'],
      'Mistakes get into code when somebody edits it. If a new rule only needs a new class, the old ones can’t break.'),
    ask('`FreezerWagon` is a `Wagon`. Its `load` throws an error for everything that isn’t frozen. What’s the trouble?',
      ['Code that works with any `Wagon` breaks when it gets this one', 'A freezer wagon is heavier than other wagons', 'Errors should be written into a log instead', 'A class may only have one parent'],
      'Something of a smaller kind has to work wherever the bigger one is expected. That’s the L in SOLID. Here, either `Wagon` promises too much, or a freezer wagon isn’t one.'),
    ask('`Employee` has the methods `drive`, `sellTickets`, `cook` and `clean`. The cook throws in three of them. What do you do?',
      ['Split it into small roles, and let each class take what it can do', 'Let the cook return nothing instead of throwing', 'Add a method `canDrive` that says yes or no', 'Teach the cook how to drive a train'],
      'Many small interfaces are better than a big one, because nobody has to promise what they can’t keep. That’s the I in SOLID.'),
    ask('This class is hard to test. Why?',
      ['Nobody can tell it what time it is', 'Its method gives back a text', 'It has no constructor at all', 'Its method is too short'],
      'It fetches the time by itself, so a test only works at certain hours. Hand a clock in, and the test decides.',
      code(`
class Bakery {
  String sign() {
    int hour = LocalTime.now().getHour();
    return hour < 18 ? "open" : "closed";
  }
}
`, `
class Bakery {
  sign() {
    const hour = new Date().getHours()
    return hour < 18 ? 'open' : 'closed'
  }
}
`)),
    ask('What is dependency injection, without the big words?',
      ['A class gets what it needs through its constructor', 'A class downloads what it needs from the internet', 'A class creates everything it needs by itself', 'A tool that writes the constructors for you'],
      'That’s all it is. Frameworks such as Spring only take over the handing in.'),
    ask('`OrderService` needs to send messages. Which of these is easiest to change later?',
      ['It takes a `Sender`, and doesn’t know which kind it is', 'It creates a `MailSender` in its constructor', 'It extends `MailSender`, so it can send by itself', 'It has an `if` for e-mail and one for text messages'],
      'Whoever creates the service decides what’s sent, and how. The service depends on the promise, and not on one way to keep it. That’s the D in SOLID.'),
    ask('What’s the job of a factory?',
      ['It’s the one place that decides which class to create', 'It creates many objects at the same moment', 'It keeps old objects, so that they can be used again', 'It checks if an object was built correctly'],
      'Everybody else gets a finished object and only knows its promise. A new class then means a change in one place.'),
    ask('A menu keeps «`new Soup()`¦`new Soup()`» under “soup”, instead of a function that makes one. What happens?',
      ['Everybody gets the same bowl, with the salt of the last guest', 'The soup can’t be found any more', 'The first guest gets an error', 'Nothing. It’s the same, but faster'],
      'One object is shared by all. With a function, each order makes a new one.'),
    ask('Somebody orders “pizza”, which doesn’t exist. What’s the best answer from the factory?',
      ['An error that says what it doesn’t know, and what it does', '«`null`¦`undefined`», and the caller can work it out', 'The dish that comes closest in the alphabet', 'An empty dish without a name'],
      'With «`null`¦`undefined`», the program breaks later, in a place that has nothing to do with it. A clear message at once saves an hour.'),
    ask('You split 1000 cents between three people, and round each share. What comes out?',
      ['999 cents, so one is missing', 'Exactly 1000 cents', '1001 cents, so there’s one too many', 'It’s different every time'],
      '333 three times makes 999. Round down, and hand out the rest one by one. Then it always adds up.'),
    ask('A price has a net part and a tax part, and both together must match. How do you make sure?',
      ['Calculate one of them, and subtract it from the price', 'Calculate both, and round them very carefully', 'Keep more digits after the point', 'Compare them once a month'],
      'What’s left over can’t be wrong. That works for tax, for shares and for discounts.'),
    ask('When is an interface with only one class behind it still worth it?',
      ['When a test wants to hand in something else', 'Always, because more interfaces are better', 'Never, because one class doesn’t need it', 'Only if the class has more than ten methods'],
      'The second one is often the pretend clock, or the pretend payment, in a test. If nobody ever swaps it, leave the interface out.'),
    ask('A student writes an interface for every class, “in case we need it”. What would you say?',
      ['Wait until a second kind exists, or a test needs one', 'Very good, that’s what SOLID asks for', 'Interfaces are only for libraries', 'Make them abstract classes instead'],
      'Every layer has to be read and kept up to date. Rules like these are answers to a problem. Without the problem, they’re only more code.'),
  ],
  tasks: [
    {
      name: 'The cheapest parcel', file: either('Postage.java', 'postage.js'),
      task: 'The post office has several rates, and you want the cheapest. `FlatRate(cents)` costs the same for every weight. `WeightRate(centsPerKilo)` costs that much for each kilo that was begun, so 1200 grams count as two. `new Postage(rates)` gets a list of rates, and `cheapest(grams)` gives the lowest price. It has to work with rates that we add.',
      starter: code(`
interface Rate {
  /** What it costs to send this weight, in cents. */
  int priceFor(int grams);
}

class Postage {
}
`, `
class Rate {
  /** What it costs to send this weight, in cents. */
  priceFor(grams) {
    throw new Error('Every rate needs a priceFor of its own')
  }
}

class Postage {
}

module.exports = { Rate, Postage }
`),
      solution: code(`
interface Rate {
  /** What it costs to send this weight, in cents. */
  int priceFor(int grams);
}

class FlatRate implements Rate {
  private final int cents;

  FlatRate(int cents) {
    this.cents = cents;
  }

  @Override
  public int priceFor(int grams) {
    return cents;
  }
}

class WeightRate implements Rate {
  private final int centsPerKilo;

  WeightRate(int centsPerKilo) {
    this.centsPerKilo = centsPerKilo;
  }

  @Override
  public int priceFor(int grams) {
    return (grams + 999) / 1000 * centsPerKilo;
  }
}

class Postage {
  private final List<Rate> rates;

  Postage(List<Rate> rates) {
    this.rates = List.copyOf(rates);
  }

  int cheapest(int grams) {
    return rates.stream().mapToInt(rate -> rate.priceFor(grams)).min().orElseThrow();
  }
}
`, `
class Rate {
  /** What it costs to send this weight, in cents. */
  priceFor(grams) {
    throw new Error('Every rate needs a priceFor of its own')
  }
}

class FlatRate extends Rate {
  #cents

  constructor(cents) {
    super()
    this.#cents = cents
  }

  priceFor(grams) {
    return this.#cents
  }
}

class WeightRate extends Rate {
  #centsPerKilo

  constructor(centsPerKilo) {
    super()
    this.#centsPerKilo = centsPerKilo
  }

  priceFor(grams) {
    return Math.ceil(grams / 1000) * this.#centsPerKilo
  }
}

class Postage {
  #rates

  constructor(rates) {
    this.#rates = [...rates]
  }

  cheapest(grams) {
    return Math.min(...this.#rates.map(rate => rate.priceFor(grams)))
  }
}

module.exports = { Rate, FlatRate, WeightRate, Postage }
`),
      tests: [
        check('Each rate knows its price', async ({ make, assert }) => {
          assert.equal(await (await make('FlatRate', 695)).priceFor(4000), 695, 'the flat rate for 4000 grams')
          const byWeight = await make('WeightRate', 300)
          assert.equal([await byWeight.priceFor(1000), await byWeight.priceFor(1200), await byWeight.priceFor(1)], [300, 600, 300], 'the prices for 1000, 1200 and 1 gram, at 300 cents per kilo')
        }),
        check('The cheapest one wins', async ({ make, assert }) => {
          const postage = await make('Postage', [await make('FlatRate', 695), await make('WeightRate', 300)])
          assert.equal(await postage.cheapest(1500), 600, 'the price for 1500 grams')
          assert.equal(await postage.cheapest(5000), 695, 'the price for 5000 grams')
        }),
        check('Our own rate works as well', async ({ make, assert }) => {
          const postage = await make('Postage', [await make('FlatRate', 695), await make('LetterRate')])
          assert.equal(await postage.cheapest(50), 120, 'the price for 50 grams, with our LetterRate')
          assert.equal(await postage.cheapest(500), 695, 'the price for 500 grams, which is too heavy for a letter')
        }, {
          with: [file('LetterRate.java letter-rate.js', `
class LetterRate implements Rate {
  @Override
  public int priceFor(int grams) {
    return grams <= 100 ? 120 : 99_999;
  }
}
`, `
class LetterRate {
  priceFor(grams) {
    return grams <= 100 ? 120 : 99_999
  }
}

module.exports = { LetterRate }
`)],
        }),
      ],
    },
    {
      name: 'The gate', file: either('Gate.java', 'gate.js'),
      task: 'A gate checks tickets against a list of rules. `new Gate(rules)` gets them. `problems(ticket)` gives a list with the complaint of every rule that has one, in the order of the rules, and an empty list if the ticket is fine. Write two rules: `RightZone(zone)` complains with `Wrong zone`, and `NotTooOld(year)` complains with `Too old` if the ticket is from a year before that.',
      starter: code(`
record Ticket(int zone, int year) {}

interface Rule {
  /** What's wrong with this ticket, or null if nothing is. */
  String complaint(Ticket ticket);
}

class Gate {
}
`, `
class Ticket {
  constructor(zone, year) {
    this.zone = zone
    this.year = year
  }
}

class Rule {
  /** What’s wrong with this ticket, or null if nothing is. */
  complaint(ticket) {
    throw new Error('Every rule needs a complaint of its own')
  }
}

class Gate {
}

module.exports = { Ticket, Rule, Gate }
`),
      solution: code(`
record Ticket(int zone, int year) {}

interface Rule {
  /** What's wrong with this ticket, or null if nothing is. */
  String complaint(Ticket ticket);
}

class RightZone implements Rule {
  private final int zone;

  RightZone(int zone) {
    this.zone = zone;
  }

  @Override
  public String complaint(Ticket ticket) {
    return ticket.zone() == zone ? null : "Wrong zone";
  }
}

class NotTooOld implements Rule {
  private final int year;

  NotTooOld(int year) {
    this.year = year;
  }

  @Override
  public String complaint(Ticket ticket) {
    return ticket.year() >= year ? null : "Too old";
  }
}

class Gate {
  private final List<Rule> rules;

  Gate(List<Rule> rules) {
    this.rules = List.copyOf(rules);
  }

  List<String> problems(Ticket ticket) {
    return rules.stream().map(rule -> rule.complaint(ticket)).filter(Objects::nonNull).toList();
  }
}
`, `
class Ticket {
  constructor(zone, year) {
    this.zone = zone
    this.year = year
  }
}

class Rule {
  /** What’s wrong with this ticket, or null if nothing is. */
  complaint(ticket) {
    throw new Error('Every rule needs a complaint of its own')
  }
}

class RightZone extends Rule {
  #zone

  constructor(zone) {
    super()
    this.#zone = zone
  }

  complaint(ticket) {
    return ticket.zone === this.#zone ? null : 'Wrong zone'
  }
}

class NotTooOld extends Rule {
  #year

  constructor(year) {
    super()
    this.#year = year
  }

  complaint(ticket) {
    return ticket.year >= this.#year ? null : 'Too old'
  }
}

class Gate {
  #rules

  constructor(rules) {
    this.#rules = [...rules]
  }

  problems(ticket) {
    return this.#rules.map(rule => rule.complaint(ticket)).filter(complaint => complaint !== null)
  }
}

module.exports = { Ticket, Rule, RightZone, NotTooOld, Gate }
`),
      tests: [
        check('A good ticket has no problems', async ({ make, assert }) => {
          const gate = await make('Gate', [await make('RightZone', 3), await make('NotTooOld', 2026)])
          assert.equal(await gate.problems(await make('Ticket', 3, 2026)), [], 'the problems of a ticket for zone 3 from 2026')
        }),
        check('Every problem is listed, in order', async ({ make, assert }) => {
          const [zone, age] = [await make('RightZone', 3), await make('NotTooOld', 2026)]
          const bad = await make('Ticket', 5, 2024)
          assert.equal(await (await make('Gate', [zone, age])).problems(bad), ['Wrong zone', 'Too old'], 'the problems of a ticket for zone 5 from 2024')
          assert.equal(await (await make('Gate', [age, zone])).problems(bad), ['Too old', 'Wrong zone'], 'the problems, with the rules the other way round')
          assert.equal(await (await make('Gate', [zone, age])).problems(await make('Ticket', 3, 2025)), ['Too old'], 'the problems of a ticket for zone 3 from 2025')
        }),
        check('A rule that we wrote works too', async ({ make, assert }) => {
          const gate = await make('Gate', [await make('RightZone', 3), await make('NoEvenZones')])
          assert.equal(await gate.problems(await make('Ticket', 4, 2026)), ['Wrong zone', 'Even zones are closed'], 'the problems with our NoEvenZones')
        }, {
          with: [file('NoEvenZones.java no-even-zones.js', `
class NoEvenZones implements Rule {
  @Override
  public String complaint(Ticket ticket) {
    return ticket.zone() % 2 == 0 ? "Even zones are closed" : null;
  }
}
`, `
class NoEvenZones {
  complaint(ticket) {
    return ticket.zone % 2 === 0 ? 'Even zones are closed' : null
  }
}

module.exports = { NoEvenZones }
`)],
        }),
        { name: 'The gate knows no rule by itself', look: all => { const gate = bodyOf(all, 'Gate'); return gate !== '' && !/zone|year|RightZone|NotTooOld/i.test(gate) }, tip: 'Zones and years belong into the rules.' },
      ],
    },
    {
      name: 'The parking meter', file: either('ParkingMeter.java', 'parking-meter.js'),
      task: 'Write `ParkingMeter(clock)`. The clock tells the minutes that have passed today. `pay(minutes)` buys time from now on. If there’s still time left, the new minutes come on top. `left()` gives the minutes that are left, and never less than 0. The meter asks the clock it was given, and nothing else.',
      starter: code(`
interface Clock {
  /** Minutes since midnight. */
  int minutes();
}

class ParkingMeter {
}
`, `
class Clock {
  /** Minutes since midnight. */
  minutes() {
    throw new Error('Every clock needs minutes of its own')
  }
}

class ParkingMeter {
}

module.exports = { Clock, ParkingMeter }
`),
      solution: code(`
interface Clock {
  /** Minutes since midnight. */
  int minutes();
}

class ParkingMeter {
  private final Clock clock;
  private int paidUntil = 0;

  ParkingMeter(Clock clock) {
    this.clock = clock;
  }

  void pay(int minutes) {
    paidUntil = Math.max(paidUntil, clock.minutes()) + minutes;
  }

  int left() {
    return Math.max(0, paidUntil - clock.minutes());
  }
}
`, `
class Clock {
  /** Minutes since midnight. */
  minutes() {
    throw new Error('Every clock needs minutes of its own')
  }
}

class ParkingMeter {
  #clock
  #paidUntil = 0

  constructor(clock) {
    this.#clock = clock
  }

  pay(minutes) {
    this.#paidUntil = Math.max(this.#paidUntil, this.#clock.minutes()) + minutes
  }

  left() {
    return Math.max(0, this.#paidUntil - this.#clock.minutes())
  }
}

module.exports = { Clock, ParkingMeter }
`),
      tests: (() => {
        const HAND = file('HandClock.java hand-clock.js', `
class HandClock implements Clock {
  private int minutes = 600;

  void wait(int more) {
    minutes += more;
  }

  @Override
  public int minutes() {
    return minutes;
  }
}
`, `
class HandClock {
  #minutes = 600

  wait(more) {
    this.#minutes += more
  }

  minutes() {
    return this.#minutes
  }
}

module.exports = { HandClock }
`)
        const at = async ({ make }) => { const clock = await make('HandClock'); return { clock, meter: await make('ParkingMeter', clock) } }
        return [
          check('Time runs out', async t => {
            const { clock, meter } = await at(t)
            t.assert.equal(await meter.left(), 0, 'the minutes before anybody paid')
            await meter.pay(60)
            await clock.wait(25)
            t.assert.equal(await meter.left(), 35, 'the minutes left, 25 minutes after paying for 60')
            await clock.wait(50)
            t.assert.equal(await meter.left(), 0, 'the minutes left, 75 minutes after paying for 60')
          }, { with: [HAND] }),
          check('Paying early adds to what’s left', async t => {
            const { clock, meter } = await at(t)
            await meter.pay(60)
            await clock.wait(20)
            await meter.pay(30)
            t.assert.equal(await meter.left(), 70, 'the minutes left after 60, 20 minutes of waiting, and 30 more')
          }, { with: [HAND] }),
          check('Paying late starts from now', async t => {
            const { clock, meter } = await at(t)
            await meter.pay(10)
            await clock.wait(100)
            await meter.pay(30)
            t.assert.equal(await meter.left(), 30, 'the minutes left, right after paying for 30 with nothing left from before')
          }, { with: [HAND] }),
        ]
      })(),
    },
    {
      name: 'The voucher', file: either('Voucher.java', 'voucher.js'),
      task: 'A family pays with a voucher, and the receipt has to show how much of it goes to each ticket. Write `Voucher.spread(cents, prices)`. It’s static, and gives a list with the cents for each price. Each part is the voucher times that price, divided by all prices together, and rounded down. The cents that are left go to the first tickets, one each. All parts together make up the whole voucher.',
      starter: code(`
class Voucher {
}
`, `
class Voucher {
}

module.exports = { Voucher }
`),
      solution: code(`
class Voucher {
  static List<Integer> spread(int cents, List<Integer> prices) {
    long total = prices.stream().mapToInt(Integer::intValue).sum();
    List<Integer> parts = new ArrayList<>();
    int left = cents;
    for (int price : prices) {
      int part = (int) ((long) cents * price / total);
      parts.add(part);
      left -= part;
    }
    for (int i = 0; i < left; i++) {
      parts.set(i, parts.get(i) + 1);
    }
    return parts;
  }
}
`, `
class Voucher {
  static spread(cents, prices) {
    const total = prices.reduce((a, b) => a + b, 0)
    const parts = prices.map(price => Math.floor(cents * price / total))
    const left = cents - parts.reduce((a, b) => a + b, 0)
    return parts.map((part, i) => (i < left ? part + 1 : part))
  }
}

module.exports = { Voucher }
`),
      tests: [
        check('Expensive tickets get more of it', async ({ statics, assert }) => {
          assert.equal(await statics('Voucher').spread(500, [2000, 1000, 2000]), [200, 100, 200], 'the parts of 500 cents for 2000, 1000 and 2000')
        }),
        check('The cents that are left go to the first ones', async ({ statics, assert }) => {
          assert.equal(await statics('Voucher').spread(1000, [700, 700, 700]), [334, 333, 333], 'the parts of 1000 cents for three times 700')
          assert.equal(await statics('Voucher').spread(500, [1, 2, 3, 4]), [50, 100, 150, 200], 'the parts of 500 cents for 1, 2, 3 and 4')
          assert.equal(await statics('Voucher').spread(5, [100, 100, 100]), [2, 2, 1], 'the parts of 5 cents for three times 100')
        }),
        check('It always adds up', async ({ statics }) => {
          for (const [cents, prices] of [[999, [350, 620, 980]], [1, [5, 5, 5]], [12345, [1, 99, 333, 7]], [50, [10, 20, 30, 40, 50, 60, 70]]]) {
            const sum = (await statics('Voucher').spread(cents, prices)).reduce((a, b) => a + b, 0)
            if (sum !== cents) throw new Error(`The parts of ${cents} cents for ${prices.join(', ')} add up to ${sum}.`)
          }
        }),
      ],
    },
  ],
}
