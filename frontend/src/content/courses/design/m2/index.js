// Module 2: new rules arrive every week, and the code that works stays as it is.
import { classes, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, drawn, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

const lessons = {
  'design-strategy': {
    mode: 'write', file: either('Till.java', 'till.js'),
    story: 'The till has an `if` for students and an `if` for groups. On Friday it gets one for pensioners, and somebody types a bracket in the wrong place. All weekend, everybody travels for free.',
    learn: [
      'Every new discount means opening the class that all the money goes through. One day that goes wrong.',
      'So describe what all discounts have in common: «an interface with one method¦a parent class with one method that each of them writes anew». Each discount is a small class of its own.',
      'The till gets a list of them, and asks each one the same question. It doesn’t know who’s in the list, and doesn’t want to.',
      'Interviewers call this the strategy pattern. It’s also the O in SOLID: open for new rules, closed for changes to what works.',
    ],
    ...lit(`
interface Way { ‹1›
  int minutes(int metres); ‹1›
}

class Walking implements Way { ‹2›
  @Override
  public int minutes(int metres) {
    return metres / 80; ‹2›
  }
}

class Cycling implements Way { ‹2›
  @Override
  public int minutes(int metres) {
    return metres / 250; ‹2›
  }
}

class Trip { ‹3›
  private final Way way; ‹3›

  Trip(Way way) { ‹3›
    this.way = way; ‹3›
  }

  String toTheStation(int metres) { ‹4›
    return "You need " + way.minutes(metres) + " minutes"; ‹4›
  }
}

class Skating implements Way { ‹5›
  @Override
  public int minutes(int metres) {
    return metres / 160; ‹5›
  }
}

class Main {
  public static void main(String[] args) {
    System.out.println(new Trip(new Walking()).toTheStation(2000));
    System.out.println(new Trip(new Skating()).toTheStation(2000)); ‹5›
  }
}
`, `
class Way { ‹1›
  minutes(metres) { ‹1›
    throw new Error('Every way needs minutes of its own') ‹1›
  }
}

class Walking extends Way { ‹2›
  minutes(metres) {
    return metres / 80 ‹2›
  }
}

class Cycling extends Way { ‹2›
  minutes(metres) {
    return metres / 250 ‹2›
  }
}

class Trip { ‹3›
  #way ‹3›

  constructor(way) { ‹3›
    this.#way = way ‹3›
  }

  toTheStation(metres) { ‹4›
    return \`You need \${this.#way.minutes(metres)} minutes\` ‹4›
  }
}

class Skating extends Way { ‹5›
  minutes(metres) {
    return metres / 160 ‹5›
  }
}

console.log(new Trip(new Walking()).toTheStation(2000))
console.log(new Trip(new Skating()).toTheStation(2000)) ‹5›
`, on => classes(
      [on(1), 'This is all that a trip has to know: every way can tell how many minutes it takes.', ['Way']],
      [on(2), 'Two ways to get there. Each has its own sum, and neither knows the other.', ['Walking', 'Cycling']],
      [on(3), 'A trip has a way. Which one? Whoever creates the trip decides.', ['Trip']],
      [on(4), 'There’s no `if` for walking or cycling. The trip asks, and the way answers.', ['Trip']],
      [on(5), 'Weeks later, somebody comes on skates. That’s a new class, and `Trip` stays as it is.', ['Skating']],
    )),
    task: 'Take the discounts out of `Till`. `new Till(discounts)` gets a list of them, and `priceOf(order)` takes off the biggest one, because only one counts. Write two: `StudentDiscount` gives students 20% off, `GroupDiscount` gives 30% off for ten people or more. Work in whole cents. And then a discount arrives that we wrote.',
    starter: code(`
record Order(int cents, int people, boolean student) {}

interface Discount {
  /** How many cents come off this order. 0 if it doesn't count here. */
  int centsOff(Order order);
}

class Till {
  int priceOf(Order order) {
    int off = 0;
    if (order.student()) {
      off = order.cents() * 20 / 100;
    }
    if (order.people() >= 10) {
      off = order.cents() * 30 / 100;
    }
    return order.cents() - off;
  }
}
`, `
class Order {
  constructor(cents, people, student) {
    this.cents = cents
    this.people = people
    this.student = student
  }
}

class Discount {
  /** How many cents come off this order. 0 if it doesn’t count here. */
  centsOff(order) {
    throw new Error('Every discount needs a centsOff of its own')
  }
}

class Till {
  priceOf(order) {
    let off = 0
    if (order.student) off = Math.floor(order.cents * 20 / 100)
    if (order.people >= 10) off = Math.floor(order.cents * 30 / 100)
    return order.cents - off
  }
}

module.exports = { Order, Discount, Till }
`),
    solution: code(`
record Order(int cents, int people, boolean student) {}

interface Discount {
  /** How many cents come off this order. 0 if it doesn't count here. */
  int centsOff(Order order);
}

class StudentDiscount implements Discount {
  @Override
  public int centsOff(Order order) {
    return order.student() ? order.cents() * 20 / 100 : 0;
  }
}

class GroupDiscount implements Discount {
  @Override
  public int centsOff(Order order) {
    return order.people() >= 10 ? order.cents() * 30 / 100 : 0;
  }
}

class Till {
  private final List<Discount> discounts;

  Till(List<Discount> discounts) {
    this.discounts = List.copyOf(discounts);
  }

  int priceOf(Order order) {
    int off = 0;
    for (Discount discount : discounts) {
      off = Math.max(off, discount.centsOff(order));
    }
    return order.cents() - off;
  }
}
`, `
class Order {
  constructor(cents, people, student) {
    this.cents = cents
    this.people = people
    this.student = student
  }
}

class Discount {
  /** How many cents come off this order. 0 if it doesn’t count here. */
  centsOff(order) {
    throw new Error('Every discount needs a centsOff of its own')
  }
}

class StudentDiscount extends Discount {
  centsOff(order) {
    return order.student ? Math.floor(order.cents * 20 / 100) : 0
  }
}

class GroupDiscount extends Discount {
  centsOff(order) {
    return order.people >= 10 ? Math.floor(order.cents * 30 / 100) : 0
  }
}

class Till {
  #discounts

  constructor(discounts) {
    this.#discounts = [...discounts]
  }

  priceOf(order) {
    const off = this.#discounts.map(discount => discount.centsOff(order))
    return order.cents - Math.max(0, ...off)
  }
}

module.exports = { Order, Discount, StudentDiscount, GroupDiscount, Till }
`),
    tests: [
      check('`StudentDiscount` counts for students', async ({ make, assert }) => {
        const discount = await make('StudentDiscount')
        assert.equal(await discount.centsOff(await make('Order', 1000, 1, true)), 200, 'what a student saves on 1000 cents')
        assert.equal(await discount.centsOff(await make('Order', 1000, 1, false)), 0, 'what everybody else saves')
      }),
      check('`GroupDiscount` counts from ten people', async ({ make, assert }) => {
        const discount = await make('GroupDiscount')
        assert.equal(await discount.centsOff(await make('Order', 5000, 10, false)), 1500, 'what ten people save on 5000 cents')
        assert.equal(await discount.centsOff(await make('Order', 5000, 9, false)), 0, 'what nine people save')
      }),
      check('The till takes off the biggest discount, whatever the order of the list', async ({ make, assert }) => {
        const [student, group] = [await make('StudentDiscount'), await make('GroupDiscount')]
        const school = await make('Order', 10000, 25, true)
        assert.equal(await (await make('Till', [student, group])).priceOf(school), 7000, 'the price for 25 students')
        assert.equal(await (await make('Till', [group, student])).priceOf(school), 7000, 'the price with the list the other way round')
      }),
      check('Without a discount, the price stays', async ({ make, assert }) => {
        const till = await make('Till', [])
        assert.equal(await till.priceOf(await make('Order', 1000, 12, true)), 1000, 'the price at a till with no discounts')
      }),
      check('It can work with a discount it has never seen', async ({ make, assert }) => {
        const till = await make('Till', [await make('StudentDiscount'), await make('BirthdayDiscount')])
        assert.equal(await till.priceOf(await make('Order', 1000, 1, true)), 500, 'the price with our BirthdayDiscount, which takes off half,')
      }, {
        with: [file('BirthdayDiscount.java birthday-discount.js', `
class BirthdayDiscount implements Discount {
  @Override
  public int centsOff(Order order) {
    return order.cents() / 2;
  }
}
`, `
class BirthdayDiscount {
  centsOff(order) {
    return order.cents / 2
  }
}

module.exports = { BirthdayDiscount }
`)],
      }),
      { name: 'The till itself knows no discount', look: all => { const till = bodyOf(all, 'Till'); return till !== '' && !/student|people|\b(20|30)\b/i.test(till) }, tip: 'Everything about students and groups moves out of `Till`, into the two new classes.' },
    ],
    hints: [
      'Begin with the two small classes: «`class StudentDiscount implements Discount`¦`class StudentDiscount extends Discount`». Each takes one `if` out of the till, and gives 0 if it doesn’t count.',
      'The till keeps the list in a field, and its constructor fills it: «`Till(List<Discount> discounts)`¦`constructor(discounts)`».',
      'In `priceOf`, begin with 0 cents off, and go through the list: «`off = Math.max(off, discount.centsOff(order));`¦`off = Math.max(off, discount.centsOff(order))`». In the end, take `off` from the price.',
    ],
    takeaway: 'What changes often becomes a small class of its own, behind one shared method. Then a new rule is a new class, and nothing else.',
  },

  'design-interfaces': {
    mode: 'write', file: either('RefundDesk.java', 'refund-desk.js'),
    story: 'Every ticket has a method called `refund`. For day tickets, all it does is throw an error. When the storm came, the refund desk went through 400 tickets, and stopped at the twelfth.',
    learn: [
      'A method is a promise. If `Ticket` has `refund`, everybody who holds a ticket may call it. A day ticket that throws breaks that promise.',
      'So don’t promise what only some can keep. Leave the common things in `Ticket`, and put `refund` into a smaller «interface¦parent class» next to it.',
      'Whoever takes a parameter asks for as little as possible. The refund desk needs things that can be refunded. That’s all.',
      'In SOLID, these are the L and the I: something of a smaller kind has to work wherever the bigger one is expected, and small interfaces beat big ones.',
    ],
    ...lit(`
interface Door { ‹1›
  String open(); ‹1›
}

interface Lockable extends Door { ‹2›
  String lock(); ‹2›
}

class PlatformDoor implements Door { ‹3›
  @Override
  public String open() {
    return "whoosh"; ‹3›
  }
}

class OfficeDoor implements Lockable { ‹4›
  @Override
  public String open() {
    return "creak";
  }

  @Override
  public String lock() { ‹4›
    return "clack"; ‹4›
  }
}

class NightGuard { ‹5›
  void goHome(List<Lockable> doors) { ‹5›
    for (Lockable door : doors) { ‹5›
      System.out.println(door.lock()); ‹5›
    }
  }
}

class Main {
  public static void main(String[] args) {
    System.out.println(new PlatformDoor().open());
    new NightGuard().goHome(List.of(new OfficeDoor(), new OfficeDoor())); ‹5›
  }
}
`, `
class Door { ‹1›
  open() { ‹1›
    throw new Error('Every door needs an open of its own') ‹1›
  }
}

class Lockable extends Door { ‹2›
  lock() { ‹2›
    throw new Error('Every lockable door needs a lock of its own') ‹2›
  }
}

class PlatformDoor extends Door { ‹3›
  open() {
    return 'whoosh' ‹3›
  }
}

class OfficeDoor extends Lockable { ‹4›
  open() {
    return 'creak'
  }

  lock() { ‹4›
    return 'clack' ‹4›
  }
}

class NightGuard { ‹5›
  /** @param {Lockable[]} doors */ ‹5›
  goHome(doors) { ‹5›
    for (const door of doors) console.log(door.lock()) ‹5›
  }
}

console.log(new PlatformDoor().open())
new NightGuard().goHome([new OfficeDoor(), new OfficeDoor()]) ‹5›
`, on => classes(
      [on(1), 'Every door opens. That’s the only promise that all of them can keep.', ['Door']],
      [on(2), 'Some can be locked as well. They get a promise of their own, on top.', ['Lockable']],
      [on(3), 'The glass doors on the platform have no lock, and don’t pretend to have one.', ['PlatformDoor']],
      [on(4), 'The office door keeps both promises.', ['OfficeDoor']],
      [on(5), 'The guard asks for lockable doors only. So nothing can go wrong halfway round.', ['NightGuard']],
    )),
    task: 'Make the tickets honest. `Ticket` promises `cents()` only. A new `Refundable` is a ticket that also has `refund()`. `FlexTicket` is one, `DayTicket` isn’t, so it loses its `refund`. `refundAll(tickets)` at the `RefundDesk` gets a pile of all kinds. It refunds what can be refunded, leaves the rest alone, and gives the total.',
    starter: code(`
interface Ticket {
  int cents();

  /** Gives the money back, in cents. */
  int refund();
}

class FlexTicket implements Ticket {
  private final int cents;
  private boolean refunded = false;

  FlexTicket(int cents) {
    this.cents = cents;
  }

  @Override
  public int cents() {
    return cents;
  }

  @Override
  public int refund() {
    if (refunded) {
      throw new IllegalStateException("This ticket was refunded already");
    }
    refunded = true;
    return cents;
  }
}

class DayTicket implements Ticket {
  @Override
  public int cents() {
    return 1500;
  }

  @Override
  public int refund() {
    throw new UnsupportedOperationException("Day tickets can't be refunded");
  }
}

class RefundDesk {
  int refundAll(List<Ticket> tickets) {
    int total = 0;
    for (Ticket ticket : tickets) {
      total += ticket.refund();
    }
    return total;
  }
}
`, `
class Ticket {
  cents() {
    throw new Error('Every ticket needs cents of its own')
  }

  /** Gives the money back, in cents. */
  refund() {
    throw new Error('Every ticket needs a refund of its own')
  }
}

class FlexTicket extends Ticket {
  #cents
  #refunded = false

  constructor(cents) {
    super()
    this.#cents = cents
  }

  cents() {
    return this.#cents
  }

  refund() {
    if (this.#refunded) throw new Error('This ticket was refunded already')
    this.#refunded = true
    return this.#cents
  }
}

class DayTicket extends Ticket {
  cents() {
    return 1500
  }

  refund() {
    throw new Error('Day tickets can’t be refunded')
  }
}

class RefundDesk {
  refundAll(tickets) {
    let total = 0
    for (const ticket of tickets) total += ticket.refund()
    return total
  }
}

module.exports = { Ticket, FlexTicket, DayTicket, RefundDesk }
`),
    solution: code(`
interface Ticket {
  int cents();
}

interface Refundable extends Ticket {
  /** Gives the money back, in cents. */
  int refund();
}

class FlexTicket implements Refundable {
  private final int cents;
  private boolean refunded = false;

  FlexTicket(int cents) {
    this.cents = cents;
  }

  @Override
  public int cents() {
    return cents;
  }

  @Override
  public int refund() {
    if (refunded) {
      throw new IllegalStateException("This ticket was refunded already");
    }
    refunded = true;
    return cents;
  }
}

class DayTicket implements Ticket {
  @Override
  public int cents() {
    return 1500;
  }
}

class RefundDesk {
  int refundAll(List<Ticket> tickets) {
    int total = 0;
    for (Ticket ticket : tickets) {
      if (ticket instanceof Refundable refundable) {
        total += refundable.refund();
      }
    }
    return total;
  }
}
`, `
class Ticket {
  cents() {
    throw new Error('Every ticket needs cents of its own')
  }
}

class Refundable extends Ticket {
  /** Gives the money back, in cents. */
  refund() {
    throw new Error('Every refundable ticket needs a refund of its own')
  }
}

class FlexTicket extends Refundable {
  #cents
  #refunded = false

  constructor(cents) {
    super()
    this.#cents = cents
  }

  cents() {
    return this.#cents
  }

  refund() {
    if (this.#refunded) throw new Error('This ticket was refunded already')
    this.#refunded = true
    return this.#cents
  }
}

class DayTicket extends Ticket {
  cents() {
    return 1500
  }
}

class RefundDesk {
  refundAll(tickets) {
    let total = 0
    for (const ticket of tickets) {
      if (ticket instanceof Refundable) total += ticket.refund()
    }
    return total
  }
}

module.exports = { Ticket, Refundable, FlexTicket, DayTicket, RefundDesk }
`),
    tests: [
      check('The desk gets through a mixed pile', async ({ make, assert }) => {
        const desk = await make('RefundDesk')
        const pile = [await make('FlexTicket', 800), await make('DayTicket'), await make('FlexTicket', 450)]
        assert.equal(await desk.refundAll(pile), 1250, 'the refund for 800, a day ticket, and 450')
      }),
      check('A flex ticket is still refunded only once', async ({ make, assert, refusal }) => {
        const ticket = await make('FlexTicket', 800)
        assert.equal(await ticket.refund(), 800, 'the first refund')
        await refusal(() => ticket.refund(), 'A second refund')
      }),
      check('Every ticket still tells its price', async ({ make, assert }) => {
        assert.equal(await (await make('DayTicket')).cents(), 1500, 'the price of a day ticket')
        assert.equal(await (await make('FlexTicket', 800)).cents(), 800, 'the price of a flex ticket')
      }),
      check('A new kind of refundable ticket works at the desk too', async ({ make, assert }) => {
        const pile = [await make('GroupTicket', 3), await make('DayTicket')]
        assert.equal(await (await make('RefundDesk')).refundAll(pile), 2700, 'the refund for our GroupTicket for three people, 900 cents each,')
      }, {
        with: [file('GroupTicket.java group-ticket.js', `
class GroupTicket implements Refundable {
  private final int people;

  GroupTicket(int people) {
    this.people = people;
  }

  @Override
  public int cents() {
    return 900 * people;
  }

  @Override
  public int refund() {
    return cents();
  }
}
`, `
const { Refundable } = require('./refund-desk')

class GroupTicket extends Refundable {
  #people

  constructor(people) {
    super()
    this.#people = people
  }

  cents() {
    return 900 * this.#people
  }

  refund() {
    return this.cents()
  }
}

module.exports = { GroupTicket }
`)],
      }),
      drawn('`Refundable` is a kind of `Ticket`, and `FlexTicket` is one', ({ links }) => links.some(l => l.type === 'is' && l.from === 'Refundable' && l.to === 'Ticket') && links.some(l => l.type === 'is' && l.from === 'FlexTicket' && l.to === 'Refundable'), 'Write «`interface Refundable extends Ticket`, and `class FlexTicket implements Refundable`¦`class Refundable extends Ticket`, and `class FlexTicket extends Refundable`».'),
      drawn('Nobody promises what they can’t keep', ({ classes: all }) => ['Ticket', 'DayTicket'].every(name => { const c = all.find(x => x.name === name); return c && !c.methods.some(m => m.name === 'refund') }), 'Take `refund` out of `Ticket` and out of `DayTicket`.'),
      { name: 'The desk asks first, instead of catching errors', look: all => { const desk = bodyOf(all, 'RefundDesk'); return desk !== '' && !/\bcatch\b/.test(desk) }, tip: 'If you catch every error, you also hide the ones that matter. Ask with `instanceof` instead.' },
    ],
    hints: [
      'Cut `refund()` out of `Ticket`, and put it into «`interface Refundable extends Ticket { … }`¦`class Refundable extends Ticket { … }`».',
      'Then every ticket says what it is: «`FlexTicket implements Refundable`, `DayTicket implements Ticket`¦`FlexTicket extends Refundable`, `DayTicket extends Ticket`». The day ticket simply has no `refund` any more.',
      'At the desk, ask each ticket what it is: «`if (ticket instanceof Refundable refundable) { total += refundable.refund(); }`¦`if (ticket instanceof Refundable) total += ticket.refund()`. Share `Refundable` at the end of the file too».',
    ],
    takeaway: 'Only promise what everybody can keep. Two small interfaces are better than a big one that half the classes have to lie about.',
  },

  'design-injection': {
    mode: 'write', file: either('WelcomeSign.java', 'welcome-sign.js'),
    story: 'At two in the morning, the sign in the hall says “Good morning”. Nobody ever tested that. To see what the sign says at two in the morning, somebody would have had to be there at two in the morning.',
    learn: [
      'The sign looks up the time by itself. So it decides alone when it says what, and no test can tell it to pretend it’s night.',
      'Turn that round. Let the sign ask for a `Clock` in its constructor. Whoever creates the sign hands one in.',
      'At the station, it gets the real clock. In a test, it gets one that stands at two for as long as you like.',
      'That’s dependency injection. A framework like Spring does the handing in for you, but it’s nothing more than a constructor with a parameter. And it’s the D in SOLID.',
    ],
    ...lit(`
interface Weather { ‹1›
  int degrees(); ‹1›
}

class Heater { ‹2›
  private final Weather weather; ‹2›

  Heater(Weather weather) { ‹2›
    this.weather = weather; ‹2›
  }

  boolean isOn() { ‹3›
    return weather.degrees() < 5; ‹3›
  }
}

class Thermometer implements Weather { ‹4›
  @Override
  public int degrees() {
    return new Random().nextInt(40) - 10; // asks a real sensor one day ‹4›
  }
}

class SnowDay implements Weather { ‹5›
  @Override
  public int degrees() {
    return -8; ‹5›
  }
}

class Main {
  public static void main(String[] args) {
    System.out.println("Platform 1: " + new Heater(new Thermometer()).isOn()); ‹4›
    System.out.println("In a test: " + new Heater(new SnowDay()).isOn()); ‹5›
  }
}
`, `
class Weather { ‹1›
  degrees() { ‹1›
    throw new Error('Every weather needs degrees of its own') ‹1›
  }
}

class Heater { ‹2›
  #weather ‹2›

  constructor(weather) { ‹2›
    this.#weather = weather ‹2›
  }

  isOn() { ‹3›
    return this.#weather.degrees() < 5 ‹3›
  }
}

class Thermometer extends Weather { ‹4›
  degrees() {
    return Math.floor(Math.random() * 40) - 10 // asks a real sensor one day ‹4›
  }
}

class SnowDay extends Weather { ‹5›
  degrees() {
    return -8 ‹5›
  }
}

console.log('Platform 1:', new Heater(new Thermometer()).isOn()) ‹4›
console.log('In a test:', new Heater(new SnowDay()).isOn()) ‹5›
`, on => classes(
      [on(1), 'What does a heater need to know? How cold it is. Nothing more.', ['Weather']],
      [on(2), 'It doesn’t go and look for that. It says in its constructor that it needs somebody who knows.', ['Heater']],
      [on(3), 'Then it asks, each time anew. The weather changes.', ['Heater']],
      [on(4), 'On the platform, it gets a real thermometer. Nobody can say what comes out today.', ['Thermometer']],
      [on(5), 'In a test, it always snows. So this line prints true, in August as well.', ['SnowDay']],
    )),
    task: 'Hand the time in. `new WelcomeSign(clock)` keeps a `Clock`, and `text()` asks it for the hour. From 5 it says `Good morning`, from 12 `Good afternoon`, from 18 `Good evening`. Between midnight and 5 it says `First train at 5:00`. Then write `SystemClock`, the `Clock` for the station, which gives the real hour.',
    starter: code(`
interface Clock {
  /** The hour of the day, from 0 to 23. */
  int hour();
}

class WelcomeSign {
  String text() {
    int hour = LocalTime.now().getHour();
    if (hour < 12) {
      return "Good morning";
    }
    return hour < 18 ? "Good afternoon" : "Good evening";
  }
}
`, `
class Clock {
  /** The hour of the day, from 0 to 23. */
  hour() {
    throw new Error('Every clock needs an hour of its own')
  }
}

class WelcomeSign {
  text() {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    return hour < 18 ? 'Good afternoon' : 'Good evening'
  }
}

module.exports = { Clock, WelcomeSign }
`),
    solution: code(`
interface Clock {
  /** The hour of the day, from 0 to 23. */
  int hour();
}

class SystemClock implements Clock {
  @Override
  public int hour() {
    return LocalTime.now().getHour();
  }
}

class WelcomeSign {
  private final Clock clock;

  WelcomeSign(Clock clock) {
    this.clock = clock;
  }

  String text() {
    int hour = clock.hour();
    if (hour < 5) {
      return "First train at 5:00";
    }
    if (hour < 12) {
      return "Good morning";
    }
    return hour < 18 ? "Good afternoon" : "Good evening";
  }
}
`, `
class Clock {
  /** The hour of the day, from 0 to 23. */
  hour() {
    throw new Error('Every clock needs an hour of its own')
  }
}

class SystemClock extends Clock {
  hour() {
    return new Date().getHours()
  }
}

class WelcomeSign {
  #clock

  constructor(clock) {
    this.#clock = clock
  }

  text() {
    const hour = this.#clock.hour()
    if (hour < 5) return 'First train at 5:00'
    if (hour < 12) return 'Good morning'
    return hour < 18 ? 'Good afternoon' : 'Good evening'
  }
}

module.exports = { Clock, SystemClock, WelcomeSign }
`),
    tests: (() => {
      const HAND = file('HandClock.java hand-clock.js', `
/** A clock that only moves when somebody turns its hand. */
class HandClock implements Clock {
  private int hour;

  HandClock(int hour) {
    this.hour = hour;
  }

  void turnTo(int hour) {
    this.hour = hour;
  }

  @Override
  public int hour() {
    return hour;
  }
}
`, `
/** A clock that only moves when somebody turns its hand. */
class HandClock {
  #hour

  constructor(hour) {
    this.#hour = hour
  }

  turnTo(hour) {
    this.#hour = hour
  }

  hour() {
    return this.#hour
  }
}

module.exports = { HandClock }
`)
      const says = (name, ...cases) => check(name, async ({ make, assert }) => {
        for (const [hour, text] of cases) assert.equal(await (await make('WelcomeSign', await make('HandClock', hour))).text(), text, `the sign at ${hour}:00`)
      }, { with: [HAND] })
      return [
        says('Morning, afternoon and evening', [9, 'Good morning'], [15, 'Good afternoon'], [21, 'Good evening']),
        says('It changes on the hour', [5, 'Good morning'], [11, 'Good morning'], [12, 'Good afternoon'], [17, 'Good afternoon'], [18, 'Good evening'], [23, 'Good evening']),
        says('At night, it tells when the first train leaves', [0, 'First train at 5:00'], [2, 'First train at 5:00'], [4, 'First train at 5:00']),
        check('It looks at the clock every time', async ({ make, assert }) => {
          const clock = await make('HandClock', 11)
          const sign = await make('WelcomeSign', clock)
          await sign.text()
          await clock.turnTo(12)
          assert.equal(await sign.text(), 'Good afternoon', 'the same sign, an hour later')
        }, { with: [HAND] }),
        check('`SystemClock` gives the real hour', async ({ make, assert }) => {
          const before = new Date().getHours()
          const hour = await (await make('SystemClock')).hour()
          if (hour !== before) assert.equal(hour, new Date().getHours(), 'the hour of the SystemClock') // It may just have struck.
        }),
        drawn('The sign has a `Clock`, and `SystemClock` is one', ({ links }) => links.some(l => l.from === 'WelcomeSign' && l.to === 'Clock' && l.type === 'has') && links.some(l => l.from === 'SystemClock' && l.to === 'Clock' && l.type === 'is'), 'Keep the clock in a field of `WelcomeSign`, and write «`class SystemClock implements Clock`¦`class SystemClock extends Clock`».'),
        { name: 'The sign never looks up the time itself', look: all => { const sign = bodyOf(all, 'WelcomeSign'); return sign !== '' && !/\bnew\s+\w*(Date|Clock)\b|\bnow\s*\(|Local(Date)?Time/.test(sign) }, tip: 'Take the real time out of `WelcomeSign`. That line belongs into `SystemClock`.' },
      ]
    })(),
    hints: [
      'Give the sign a field and a constructor: «`private final Clock clock;` and `WelcomeSign(Clock clock) { this.clock = clock; }`¦`#clock` and `constructor(clock) { this.#clock = clock }`».',
      'In `text()`, ask the clock: «`int hour = clock.hour();`¦`const hour = this.#clock.hour()`». The old line with the real time moves into `SystemClock`.',
      'The night comes first: «`if (hour < 5) { return "First train at 5:00"; }`¦`if (hour < 5) return \'First train at 5:00\'`». After that, the other lines are right as they are.',
    ],
    takeaway: 'Don’t let a class fetch the time, the weather or a database by itself. Let it ask in its constructor, and hand it in.',
  },

  'design-factory': {
    mode: 'write', file: either('Menu.java', 'menu.js'),
    story: 'In the restaurant car, you order on a screen. It sends a word, like “soup”, and somewhere a `switch` turns that into a dish. There are six of these switches by now, and only five of them have heard of pancakes.',
    learn: [
      'From outside, you only get text: a button, a setting, a line in a file. Somewhere that text has to become an object of the right class.',
      'Do that in exactly one place. It’s often called a factory. Everybody else gets a finished object, and doesn’t care which class it is.',
      'Instead of a `switch`, keep a list from each name to a small function that makes one: «`"soup"` to `Soup::new`¦`\'soup\'` to `() => new Soup()`». Then a new dish is one more line in the list.',
      'Keep the function and not a finished soup. Everybody wants a bowl of their own.',
    ],
    ...lit(`
interface Horn { ‹1›
  String sound(); ‹1›
}

class SteamHorn implements Horn { ‹1›
  @Override
  public String sound() {
    return "Tuuut!"; ‹1›
  }
}

class CityHorn implements Horn { ‹1›
  @Override
  public String sound() {
    return "Ding ding!"; ‹1›
  }
}

class HornShop { ‹2›
  private final Map<String, Supplier<Horn>> makers = new LinkedHashMap<>(); ‹2›

  void offer(String name, Supplier<Horn> maker) { ‹3›
    makers.put(name, maker); ‹3›
  }

  Horn build(String name) { ‹4›
    return makers.get(name).get(); ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    HornShop shop = new HornShop();
    shop.offer("steam", SteamHorn::new); ‹3›
    shop.offer("city", CityHorn::new); ‹3›
    String setting = "city"; // from a settings file ‹5›
    System.out.println(shop.build(setting).sound()); ‹5›
  }
}
`, `
class Horn { ‹1›
  sound() { ‹1›
    throw new Error('Every horn needs a sound of its own') ‹1›
  }
}

class SteamHorn extends Horn { ‹1›
  sound() {
    return 'Tuuut!' ‹1›
  }
}

class CityHorn extends Horn { ‹1›
  sound() {
    return 'Ding ding!' ‹1›
  }
}

class HornShop { ‹2›
  #makers = new Map() ‹2›

  offer(name, maker) { ‹3›
    this.#makers.set(name, maker) ‹3›
  }

  build(name) { ‹4›
    const maker = this.#makers.get(name) ‹4›
    return maker() ‹4›
  }
}

const shop = new HornShop()
shop.offer('steam', () => new SteamHorn()) ‹3›
shop.offer('city', () => new CityHorn()) ‹3›
const setting = 'city' // from a settings file ‹5›
console.log(shop.build(setting).sound()) ‹5›
`, on => classes(
      [on(1), 'Two kinds of horn. Both can make a sound.', ['Horn', 'SteamHorn', 'CityHorn']],
      [on(2), 'The shop is the one place that chooses. It keeps a maker under each name.', ['HornShop']],
      [on(3), 'Here it learns two names. What it gets isn’t a horn, but a way to make one.', ['HornShop']],
      [on(4), 'It looks up the maker, and lets it make a new horn. No `switch`, no `if`.', ['HornShop']],
      [on(5), 'The text comes from a settings file. Who needs the horn never says `CityHorn`.', ['CityHorn']],
    )),
    task: 'Write `Menu`. `add(name, maker)` puts a dish on it, with a function that makes one. `order(name)` gives a new dish every time. Who orders something that isn’t there gets «an exception¦an error», and its message lists what there is. `names()` lists the dishes in the order they were added. The `switch` in `Kitchen` can go then.',
    starter: code(`
class Dish {
  private final String name;
  private final List<String> extras = new ArrayList<>();

  Dish(String name) {
    this.name = name;
  }

  void with(String extra) {
    extras.add(extra);
  }

  String label() {
    return extras.isEmpty() ? name : name + " with " + String.join(" and ", extras);
  }
}

class Soup extends Dish {
  Soup() {
    super("tomato soup");
  }
}

class Toast extends Dish {
  Toast() {
    super("cheese toast");
  }
}

class Kitchen {
  Dish order(String name) {
    switch (name) {
      case "soup":
        return new Soup();
      case "toast":
        return new Toast();
      default:
        return null;
    }
  }
}
`, `
class Dish {
  #name
  #extras = []

  constructor(name) {
    this.#name = name
  }

  with(extra) {
    this.#extras.push(extra)
  }

  label() {
    return this.#extras.length === 0 ? this.#name : \`\${this.#name} with \${this.#extras.join(' and ')}\`
  }
}

class Soup extends Dish {
  constructor() {
    super('tomato soup')
  }
}

class Toast extends Dish {
  constructor() {
    super('cheese toast')
  }
}

class Kitchen {
  order(name) {
    switch (name) {
      case 'soup':
        return new Soup()
      case 'toast':
        return new Toast()
      default:
        return null
    }
  }
}

module.exports = { Dish, Soup, Toast, Kitchen }
`),
    solution: code(`
class Dish {
  private final String name;
  private final List<String> extras = new ArrayList<>();

  Dish(String name) {
    this.name = name;
  }

  void with(String extra) {
    extras.add(extra);
  }

  String label() {
    return extras.isEmpty() ? name : name + " with " + String.join(" and ", extras);
  }
}

class Soup extends Dish {
  Soup() {
    super("tomato soup");
  }
}

class Toast extends Dish {
  Toast() {
    super("cheese toast");
  }
}

class Menu {
  private final Map<String, Supplier<Dish>> makers = new LinkedHashMap<>();

  void add(String name, Supplier<Dish> maker) {
    makers.put(name, maker);
  }

  Dish order(String name) {
    Supplier<Dish> maker = makers.get(name);
    if (maker == null) {
      throw new IllegalArgumentException("There's no " + name + ". We have: " + String.join(", ", names()));
    }
    return maker.get();
  }

  List<String> names() {
    return List.copyOf(makers.keySet());
  }
}
`, `
class Dish {
  #name
  #extras = []

  constructor(name) {
    this.#name = name
  }

  with(extra) {
    this.#extras.push(extra)
  }

  label() {
    return this.#extras.length === 0 ? this.#name : \`\${this.#name} with \${this.#extras.join(' and ')}\`
  }
}

class Soup extends Dish {
  constructor() {
    super('tomato soup')
  }
}

class Toast extends Dish {
  constructor() {
    super('cheese toast')
  }
}

class Menu {
  #makers = new Map()

  add(name, maker) {
    this.#makers.set(name, maker)
  }

  order(name) {
    const maker = this.#makers.get(name)
    if (!maker) throw new Error(\`There’s no \${name}. We have: \${this.names().join(', ')}\`)
    return maker()
  }

  names() {
    return [...this.#makers.keys()]
  }
}

module.exports = { Dish, Soup, Toast, Menu }
`),
    tests: (() => {
      const TODAY = file('Today.java today.js', `
/** What's on the menu today. */
class Today {
  static void addTo(Menu menu) {
    menu.add("soup", Soup::new);
    menu.add("toast", Toast::new);
  }

  static void addPancakes(Menu menu) {
    menu.add("pancakes", () -> new Dish("pancakes"));
  }
}
`, `
const { Dish, Soup, Toast } = require('./menu')

/** What’s on the menu today. */
class Today {
  static addTo(menu) {
    menu.add('soup', () => new Soup())
    menu.add('toast', () => new Toast())
  }

  static addPancakes(menu) {
    menu.add('pancakes', () => new Dish('pancakes'))
  }
}

module.exports = { Today }
`)
      const today = async ({ make, statics }) => { const menu = await make('Menu'); await statics('Today').addTo(menu); return menu }
      return [
        check('A word becomes a dish', async t => {
          const menu = await today(t)
          t.assert.equal(await (await menu.order('soup')).label(), 'tomato soup', 'the dish for “soup”')
          t.assert.equal(await (await menu.order('toast')).label(), 'cheese toast', 'the dish for “toast”')
        }, { with: [TODAY] }),
        check('Everybody gets a dish of their own', async t => {
          const menu = await today(t)
          const [mine, yours] = [await menu.order('soup'), await menu.order('soup')]
          await mine.with('cream')
          t.assert.equal(await mine.label(), 'tomato soup with cream', 'my soup, after I asked for cream')
          t.assert.equal(await yours.label(), 'tomato soup', 'your soup, after I asked for cream in mine')
        }, { with: [TODAY] }),
        check('Pancakes are one more line in the list', async t => {
          const menu = await today(t)
          await t.statics('Today').addPancakes(menu)
          t.assert.equal(await (await menu.order('pancakes')).label(), 'pancakes', 'the dish for “pancakes”')
          t.assert.equal(await menu.names(), ['soup', 'toast', 'pancakes'], 'the names on the menu')
        }, { with: [TODAY] }),
        check('An unknown dish is refused, with what there is', async t => {
          const menu = await today(t)
          const { message } = await t.refusal(() => menu.order('pizza'), 'Ordering pizza')
          for (const name of ['pizza', 'toast', 'soup']) if (!message.includes(name)) throw new Error(`The message should say that there’s no pizza, and list toast and soup. It says “${message}”.`)
        }, { with: [TODAY] }),
        { name: 'The menu knows no dish by its class', look: all => { const menu = bodyOf(all, 'Menu'); return menu !== '' && !/\b(Soup|Toast|switch)\b/.test(menu) && !/\bclass\s+Kitchen\b/.test(all) }, tip: '`Menu` should only know makers, and `Kitchen` with its `switch` can go.' },
      ]
    })(),
    hints: [
      'The menu keeps makers under their names, in order: «`private final Map<String, Supplier<Dish>> makers = new LinkedHashMap<>();`¦`#makers = new Map()`».',
      '`order` looks up the maker. If there’s none, throw, and list the names: «`String.join(", ", names())`¦`this.names().join(\', \')`».',
      'If there is one, let it make a dish, and give that back: «`return maker.get();`¦`return maker()`. And share `Menu` at the end of the file».',
    ],
    takeaway: 'Turn text into objects in one place only, with a list from names to makers. Then a new kind is one line, and nobody forgets a `switch`.',
  },

  'design-cents': {
    mode: 'write', file: either('Shares.java', 'shares.js'),
    story: 'Three friends share a taxi for €10.00, and each pays €3.33. The driver counts, and counts again. One cent is missing. It’s only a cent, but this company drives 40,000 people a day.',
    learn: [
      'Rounding each part for itself loses money, or invents some. €10.00 divided by three, rounded, and added up again is €9.99.',
      'So round only once, and get the rest by subtracting. What you don’t calculate can’t be wrong.',
      'If there are many parts, give everybody the rounded-down share. Then hand out the cents that are left, one each, until none are left.',
      'And say it as a rule: “the parts always add up to the whole”. A rule like that is easy to test with any numbers, and interviewers ask for it.',
    ],
    ...lit(`
/** A price, split into what the shop gets and the tax in it. */
record Bill(int net, int tax) {
  static Bill of(int cents) { ‹1›
    int net = cents * 100 / 121; ‹2›
    int tax = cents - net; ‹3›
    return new Bill(net, tax); ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    Bill bill = Bill.of(1000); ‹1›
    System.out.println(bill.net() + " + " + bill.tax()); ‹4›
    System.out.println(bill.net() + bill.tax() == 1000); ‹5›
  }
}
`, `
/** A price, split into what the shop gets and the tax in it. */
class Bill {
  constructor(net, tax) {
    this.net = net
    this.tax = tax
    Object.freeze(this)
  }

  static of(cents) { ‹1›
    const net = Math.floor(cents * 100 / 121) ‹2›
    const tax = cents - net ‹3›
    return new Bill(net, tax) ‹4›
  }
}

const bill = Bill.of(1000) ‹1›
console.log(\`\${bill.net} + \${bill.tax}\`) ‹4›
console.log(bill.net + bill.tax === 1000) ‹5›
`, on => watch(
      [on(1), 'Lunch costs €10.00, with 21% tax in it. How much goes to the shop, and how much is tax?', { cents: '1000' }],
      [on(2), 'The shop’s part is 826.44 cents. There is no 0.44 of a cent, so it’s rounded down.', { net: '826' }],
      [on(3), 'The tax isn’t calculated on its own. It’s whatever is left.', { tax: '174' }],
      [on(4), 'Both go into the bill, as whole cents.', { answer: '826 + 174' }],
      [on(5), 'Together they make €10.00. They always will, because the second part was subtracted.', { answer: 'true' }],
    )),
    task: 'Write `Shares.of(cents, people)`. It’s static, and gives a list with what each person pays. All parts add up to exactly `cents`, and no two differ by more than one cent. Who’s first in the list pays the cents that are left: 1000 for three people is 334, 333, 333. Refuse less than one person, and less than zero cents.',
    starter: code(`
class Shares {
  static List<Integer> of(int cents, int people) {
    List<Integer> shares = new ArrayList<>();
    for (int i = 0; i < people; i++) {
      shares.add(Math.round((float) cents / people));
    }
    return shares;
  }
}
`, `
class Shares {
  static of(cents, people) {
    const shares = []
    for (let i = 0; i < people; i++) shares.push(Math.round(cents / people))
    return shares
  }
}

module.exports = { Shares }
`),
    solution: code(`
class Shares {
  static List<Integer> of(int cents, int people) {
    if (people < 1) {
      throw new IllegalArgumentException("Somebody has to pay");
    }
    if (cents < 0) {
      throw new IllegalArgumentException("There are no shares of less than nothing");
    }
    int each = cents / people;
    int left = cents % people;
    List<Integer> shares = new ArrayList<>();
    for (int i = 0; i < people; i++) {
      shares.add(i < left ? each + 1 : each);
    }
    return shares;
  }
}
`, `
class Shares {
  static of(cents, people) {
    if (people < 1) throw new Error('Somebody has to pay')
    if (cents < 0) throw new Error('There are no shares of less than nothing')
    const each = Math.floor(cents / people)
    const left = cents % people
    return Array.from({ length: people }, (_, i) => (i < left ? each + 1 : each))
  }
}

module.exports = { Shares }
`),
    tests: [
      check('Whatever divides evenly', async ({ statics, assert }) => {
        assert.equal(await statics('Shares').of(900, 3), [300, 300, 300], 'the shares of 900 for three')
        assert.equal(await statics('Shares').of(750, 1), [750], 'the shares of 750 for one')
      }),
      check('The first ones pay the cents that are left', async ({ statics, assert }) => {
        assert.equal(await statics('Shares').of(1000, 3), [334, 333, 333], 'the shares of 1000 for three')
        assert.equal(await statics('Shares').of(1100, 3), [367, 367, 366], 'the shares of 1100 for three')
      }),
      check('With fewer cents than people', async ({ statics, assert }) => {
        assert.equal(await statics('Shares').of(2, 5), [1, 1, 0, 0, 0], 'the shares of 2 cents for five')
        assert.equal(await statics('Shares').of(0, 2), [0, 0], 'the shares of nothing for two')
      }),
      check('The parts always add up, and are fair', async ({ statics }) => {
        for (const [cents, people] of [[1, 7], [99, 7], [1234, 11], [100000, 13], [4999, 50], [2000000001, 3]]) {
          const shares = await statics('Shares').of(cents, people)
          const sum = shares.reduce((a, b) => a + b, 0)
          if (sum !== cents) throw new Error(`${cents} cents for ${people} people add up to ${sum}.`)
          if (Math.max(...shares) - Math.min(...shares) > 1) throw new Error(`${cents} cents for ${people} people: somebody pays ${Math.max(...shares)}, and somebody else only ${Math.min(...shares)}.`)
        }
      }),
      check('Nobody, and less than nothing, are refused', async ({ statics, refusal }) => {
        await refusal(() => statics('Shares').of(1000, 0), 'Sharing 1000 cents between nobody')
        await refusal(() => statics('Shares').of(-1, 3), 'Sharing -1 cents')
      }),
    ],
    hints: [
      'Work out two whole numbers first: what everybody pays, «`cents / people`¦`Math.floor(cents / people)`», and how many cents are left, `cents % people`.',
      'If 2 cents are left, the first two people pay one more. In the loop: `i < left` means that this person pays `each + 1`.',
      'The two checks go to the top, before anything is divided: «`if (people < 1) { throw new IllegalArgumentException("Somebody has to pay"); }`¦`if (people < 1) throw new Error(\'Somebody has to pay\')`», and the same for `cents < 0`.',
    ],
    takeaway: 'Count whole cents, round down, and hand out what’s left. Then the parts always add up to the whole.',
  },
}

export default { lessons, build, test }
