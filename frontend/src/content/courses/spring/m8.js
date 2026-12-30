// Module 8: tests, logs and speed.
import { ask, asks, careful, gives, tidy, works } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'
import build from './sluice/build.js'
import { catches, lessons as more, passes } from './trust.js'

/** Checks that look at the log. Only the browser version hands it over. */
const logged = (name, calls, look) => ({ name, hereOnly: true, run: async t => { await asks(name, ...calls).run(t); const complaint = look(t.logs.filter(l => l.level !== 'hint')); if (complaint) throw new Error(complaint) } })

const FARES = `class FareService {

  int price(int zones, int age) {
    int full = zones * 4 + 2;
    if (age < 6) {
      return 0;
    }
    if (age < 16) {
      return full / 2;
    }
    return full;
  }
}
`
const SEATS = `class Trip {
  private int seatsLeft;

  Trip(int seats) {
    this.seatsLeft = seats;
  }

  void take(int seats) {
    if (seats < 1) {
      throw new IllegalArgumentException("Take at least one seat");
    }
    if (seats > seatsLeft) {
      throw new IllegalStateException("Only " + seatsLeft + " seats are left");
    }
    seatsLeft = seatsLeft - seats;
  }

  int getSeatsLeft() { return seatsLeft; }
}
`
const REMINDERS = `interface Mailer {
  void send(String to, String text);
}

class ReminderService {
  private final Clock clock;
  private final Mailer mailer;

  ReminderService(Clock clock, Mailer mailer) {
    this.clock = clock;
    this.mailer = mailer;
  }

  /** Writes to people whose train leaves within the next 24 hours. */
  void remind(String email, LocalDateTime departure) {
    LocalDateTime now = LocalDateTime.now(clock);
    if (departure.isAfter(now) && departure.isBefore(now.plusHours(24))) {
      mailer.send(email, "Your train leaves at " + departure.toLocalTime());
    }
  }
}
`

const lessons = {
  'spring-test-first': {
    mode: 'write',
    story: 'Somebody “quickly” changed the fares on Friday. All weekend, children paid the full price. A program could have noticed that in a second, before anyone bought a ticket.',
    learn: [
      'A **test** is code that uses your code, and complains when the answer is wrong. You write it once, and run it after every change.',
      'A method with `@Test` above it is a test. The tool that finds and runs them is called JUnit.',
      '`assertEquals(14, fares.price(3, 40))` says: I expect 14. The expected value comes first.',
      'Name a test after what should be true, such as `childrenPayHalf`. When it fails, the name tells you what’s broken.',
    ],
    example: `class Thermostat {
  boolean heats(int degrees) {
    return degrees < 19;
  }
}

class ThermostatTest {
  private final Thermostat thermostat = new Thermostat();

  @Test
  void heatsWhenItIsCold() {
    assertTrue(thermostat.heats(12));
  }

  @Test
  void restsWhenItIsWarm() {
    assertFalse(thermostat.heats(24));
  }
}`,
    visual: travel(['JUnit', 'the test', 'your code'],
      [10, 0, 'found 2 tests', 'JUnit looks for methods with `@Test`, and finds two.'],
      [[8, 11], 1, 'heatsWhenItIsCold', 'It runs the first one, with a new `Thermostat`.'],
      [[2, 3], 2, 'heats(12)', 'The test calls your real code.'],
      [12, 1, 'true ✓', 'It should be `true`, and it is.', { tone: 'good' }],
      [17, 0, '2 passed', 'The second one is right too. If someone breaks the thermostat, you’ll read it here.', { tone: 'good' }],
    ),
    file: 'FareServiceTest.java',
    task: 'Write two tests for `FareService`, which you find under Files. An adult pays 14 for 3 zones, and a child of 10 pays 7. We’ll plant mistakes in `FareService` to see if your tests notice.',
    starter: `class FareServiceTest {
  private final FareService fares = new FareService();

  @Test
  void adultsPayTheFullPrice() {

  }

}
`,
    solution: `class FareServiceTest {
  private final FareService fares = new FareService();

  @Test
  void adultsPayTheFullPrice() {
    assertEquals(14, fares.price(3, 40));
  }

  @Test
  void childrenPayHalf() {
    assertEquals(7, fares.price(3, 10));
  }
}
`,
    given: [file('FareService.java', FARES)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice when the booking fee is forgotten', { 'FareService.java': FARES.replace('zones * 4 + 2', 'zones * 4') }),
      catches('They notice when children pay the full price', { 'FareService.java': FARES.replace('return full / 2;', 'return full;') }),
    ],
    hints: ['Inside the first test: `assertEquals(14, fares.price(3, 40));`.', 'The second test is another method, with its own `@Test` above it.', 'It’s `void`, takes nothing, and says `assertEquals(7, fares.price(3, 10));`.'],
    takeaway: 'A test that has never failed proves little. Break your code on purpose once, and see whether it notices.',
  },

  'spring-test-edges': {
    mode: 'write',
    story: 'All tests were green, and still nobody could buy the last seat on any train. The tests had asked for 2 seats out of 80, and never for all of them.',
    learn: [
      'Mistakes live at the edges. For “at most 9”, test 9 and 10. For “under 16”, test 15 and 16.',
      'Ask of every method: what about exactly enough? What about nothing at all? What about one too many?',
      '`assertThrows(IllegalStateException.class, () -> trip.take(4))` passes only if that call throws this exception.',
      'After a refusal, check that nothing has changed. A half-done job is the worst kind of mistake.',
    ],
    example: `class Lift {
  private int people = 0;

  void enter(int count) {
    if (people + count > 8) {
      throw new IllegalStateException("Too full");
    }
    people = people + count;
  }

  int people() { return people; }
}

class LiftTest {

  @Test
  void eightPeopleFit() {
    Lift lift = new Lift();
    lift.enter(8);
    assertEquals(8, lift.people());
  }

  @Test
  void theNinthHasToWait() {
    Lift lift = new Lift();
    lift.enter(8);
    assertThrows(IllegalStateException.class, () -> lift.enter(1));
    assertEquals(8, lift.people());
  }
}`,
    visual: travel(['the test', 'Lift', 'result'],
      [18, 1, 'enter(8)', 'Eight people: exactly as many as are allowed.'],
      [5, 1, '0 + 8 > 8? no', 'They fit. If somebody had written `>=`, this test would fail.', { tone: 'good' }],
      [26, 1, 'enter(1)', 'Now the lift is full, and one more wants to get in.'],
      [[5, 6], 1, '8 + 1 > 8? yes', 'It throws, just as it should.', { tone: 'bad' }],
      [26, 2, 'thrown ✓', '`assertThrows` was waiting for exactly that.', { tone: 'good' }],
      [27, 2, 'still 8 ✓', 'And nobody has slipped in on the way.', { tone: 'good' }],
    ),
    file: 'TripTest.java',
    task: 'Write tests for `Trip.take`. We’ll plant four mistakes: too many seats are sold, the very last seats can’t be sold, taking 0 seats is allowed, and the wrong number is subtracted. Your tests have to notice each one.',
    starter: `class TripTest {

  @Test
  void takingSeatsLeavesTheRest() {
    Trip trip = new Trip(5);
    trip.take(2);

  }

}
`,
    solution: `class TripTest {

  @Test
  void takingSeatsLeavesTheRest() {
    Trip trip = new Trip(5);
    trip.take(2);
    assertEquals(3, trip.getSeatsLeft());
  }

  @Test
  void theLastSeatsCanBeSold() {
    Trip trip = new Trip(5);
    trip.take(5);
    assertEquals(0, trip.getSeatsLeft());
  }

  @Test
  void oneTooManyIsRefused() {
    Trip trip = new Trip(5);
    assertThrows(IllegalStateException.class, () -> trip.take(6));
    assertEquals(5, trip.getSeatsLeft());
  }

  @Test
  void takingNothingIsRefused() {
    Trip trip = new Trip(5);
    assertThrows(IllegalArgumentException.class, () -> trip.take(0));
  }
}
`,
    given: [file('Trip.java', SEATS)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice when the wrong number is subtracted', { 'Trip.java': SEATS.replace('seatsLeft - seats;', 'seatsLeft - 1;') }),
      catches('They notice when too many seats are sold', { 'Trip.java': SEATS.replace('seats > seatsLeft', 'seats > seatsLeft + 1') }),
      catches('They notice when the last seats can’t be sold', { 'Trip.java': SEATS.replace('seats > seatsLeft', 'seats >= seatsLeft') }),
      catches('They notice when 0 seats are allowed', { 'Trip.java': SEATS.replace('seats < 1', 'seats < 0') }),
    ],
    hints: ['Finish the first test with `assertEquals(3, trip.getSeatsLeft());`. Then add one test for every mistake.', 'The last seats: take all 5 of 5, and expect 0 left. One too many: `assertThrows(IllegalStateException.class, () -> trip.take(6));`.', 'Nothing: `assertThrows(IllegalArgumentException.class, () -> trip.take(0));`.'],
    takeaway: 'Before you test, ask how somebody could get this wrong. Then write the test that would have told them.',
  },

  'spring-test-fake': {
    mode: 'write',
    story: 'The reminder goes out a day before the trip. To test it, a colleague booked a trip, went home, and came back the next day. The mail had gone to a real customer.',
    learn: [
      'A test shouldn’t depend on the time of day, or send real mails. So you pass **stand-ins** to the class: things that look the same, and do what you want.',
      'For time that’s easy: `Clock.fixed(…)` always says the same. This is where asking for a `Clock` pays off.',
      'For your own interface, write a small class that implements it and only writes down what it was asked to do. Such a stand-in is called a **fake**.',
      'Then make the service yourself: `new ReminderService(clock, mailer)`. No Spring needed.',
    ],
    example: `interface Printer {
  void print(String text);
}

class Kiosk {
  private final Printer printer;

  Kiosk(Printer printer) {
    this.printer = printer;
  }

  void sell(String city) {
    printer.print("Ticket to " + city);
  }
}

class FakePrinter implements Printer {
  final List<String> printed = new ArrayList<>();

  @Override
  public void print(String text) {
    printed.add(text);
  }
}

class KioskTest {
  @Test
  void printsOneTicket() {
    FakePrinter printer = new FakePrinter();
    new Kiosk(printer).sell("Calder");
    assertEquals(List.of("Ticket to Calder"), printer.printed);
  }
}`,
    visual: travel(['the test', 'Kiosk', 'FakePrinter'],
      [[28, 29], 1, 'a printer', 'The kiosk gets a printer. It can’t tell that it’s a fake.'],
      [[12, 13], 2, 'Ticket to Calder', 'It sells a ticket, and prints as always.'],
      [[21, 22], 2, 'printed: 1', 'No paper comes out. The fake only writes down what it was asked to print.'],
      [30, 0, '1 ticket, to Calder ✓', 'The test reads the list, and knows exactly what happened.', { tone: 'good' }],
    ),
    file: 'ReminderServiceTest.java',
    task: 'Finish `FakeMailer`, so that `sent` lists the addresses it was asked to write to. Then test `ReminderService`: a trip tomorrow at 9:00 gets a mail, a trip in three days doesn’t, and neither does one that has already left.',
    starter: `class FakeMailer implements Mailer {
  final List<String> sent = new ArrayList<>();

  @Override
  public void send(String to, String text) {

  }
}

class ReminderServiceTest {
  // It’s noon on 10 June 2026, and it stays that way.
  private final Clock noon = Clock.fixed(Instant.parse("2026-06-10T12:00:00Z"), ZoneOffset.UTC);
  private final FakeMailer mailer = new FakeMailer();
  private final ReminderService reminders = new ReminderService(noon, mailer);

  @Test
  void remindsTheDayBefore() {
    reminders.remind("ada@example.com", LocalDateTime.of(2026, 6, 11, 9, 0));

  }

}
`,
    solution: `class FakeMailer implements Mailer {
  final List<String> sent = new ArrayList<>();

  @Override
  public void send(String to, String text) {
    sent.add(to);
  }
}

class ReminderServiceTest {
  // It’s noon on 10 June 2026, and it stays that way.
  private final Clock noon = Clock.fixed(Instant.parse("2026-06-10T12:00:00Z"), ZoneOffset.UTC);
  private final FakeMailer mailer = new FakeMailer();
  private final ReminderService reminders = new ReminderService(noon, mailer);

  @Test
  void remindsTheDayBefore() {
    reminders.remind("ada@example.com", LocalDateTime.of(2026, 6, 11, 9, 0));
    assertEquals(List.of("ada@example.com"), mailer.sent);
  }

  @Test
  void waitsWhenThereIsTime() {
    reminders.remind("ada@example.com", LocalDateTime.of(2026, 6, 13, 9, 0));
    assertEquals(List.of(), mailer.sent);
  }

  @Test
  void staysQuietWhenTheTrainHasLeft() {
    reminders.remind("ada@example.com", LocalDateTime.of(2026, 6, 10, 9, 0));
    assertEquals(List.of(), mailer.sent);
  }
}
`,
    given: [file('ReminderService.java', REMINDERS)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice when no mail is sent', { 'ReminderService.java': REMINDERS.replace('      mailer.send', '      // mailer.send') }),
      catches('They notice when the mail goes to someone else', { 'ReminderService.java': REMINDERS.replace('mailer.send(email', 'mailer.send("info@railway.example"') }),
      catches('They notice a mail that comes days too early', { 'ReminderService.java': REMINDERS.replace('departure.isAfter(now) && departure.isBefore(now.plusHours(24))', 'departure.isAfter(now)') }),
      catches('They notice a mail for a train that has left', { 'ReminderService.java': REMINDERS.replace('departure.isAfter(now) && ', '') }),
    ],
    hints: ['In the fake: `sent.add(to);`.', 'What was sent is a list, so compare it with one: `assertEquals(List.of("ada@example.com"), mailer.sent);`.', 'For the two quiet cases, use 13 June and 10 June at 9:00, and expect `List.of()`.'],
    takeaway: 'If something is hard to test, it’s usually because it makes its own helpers. Let it ask for them in the constructor.',
  },

  'spring-logs': {
    mode: 'write',
    story: 'It’s ten past three at night. Payments fail, the phone rings, and the log says: `here`, `here 2`, `null`.',
    learn: [
      'A **log** is the diary of your app. When something goes wrong, it’s often all you have.',
      'Make a logger for each class: `private static final Logger log = LoggerFactory.getLogger(PaymentService.class);`.',
      'Pick a level: `log.info` for what happened, `log.warn` for what’s strange but handled, `log.error` for what needs a person. `log.debug` stays hidden until you turn it on.',
      'Put the facts in with `{}`: `log.info("Booking {} paid", id)`. Say **which** one. And never log passwords, card numbers or mails.',
    ],
    example: `@Service
class DoorService {
  private static final Logger log = LoggerFactory.getLogger(DoorService.class);

  boolean open(int door, String code) {
    if (!code.equals("4711")) {
      log.warn("Door {}: wrong code", door);
      return false;
    }
    log.info("Door {} opened", door);
    return true;
  }
}`,
    visual: travel(['request', 'open()', 'the log'],
      [5, 0, 'door 3, code 1234', 'Somebody types a wrong code at door 3.'],
      [6, 1, '1234 ≠ 4711', 'That’s refused. It isn’t an error of the program, but worth a line.'],
      [7, 2, 'WARN Door 3: wrong code', 'The `{}` becomes the number of the door. The code isn’t in there, as others read logs too.'],
      [10, 2, 'INFO Door 3 opened', 'The second try works, and that’s a normal line.', { tone: 'good' }],
    ),
    task: 'Replace the `println` lines. When a payment works, log `Booking 7 paid: 42` at `info`, with the booking and the amount. When the card is refused, log `Booking 7: card refused` at `warn`. The card number must never be in the log.',
    starter: `@Service
class PaymentService {
  private final Bank bank;

  PaymentService(Bank bank) {
    this.bank = bank;
  }

  boolean pay(int booking, int amount, String card) {
    System.out.println("here, card " + card);
    boolean paid = bank.charge(card, amount);
    System.out.println(paid);
    return paid;
  }
}
`,
    solution: `@Service
class PaymentService {
  private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

  private final Bank bank;

  PaymentService(Bank bank) {
    this.bank = bank;
  }

  boolean pay(int booking, int amount, String card) {
    boolean paid = bank.charge(card, amount);
    if (paid) {
      log.info("Booking {} paid: {}", booking, amount);
    } else {
      log.warn("Booking {}: card refused", booking);
    }
    return paid;
  }
}
`,
    given: [file('Bank.java', `/** Refuses every card that starts with 4000. */
@Component
class Bank {
  boolean charge(String card, int amount) {
    return !card.startsWith("4000");
  }
}

@RestController
class PaymentController {
  private final PaymentService payments;

  PaymentController(PaymentService payments) {
    this.payments = payments;
  }

  @PostMapping("/payments")
  boolean pay(@RequestParam int booking, @RequestParam int amount, @RequestParam String card) {
    return payments.pay(booking, amount, card);
  }
}
`)],
    tests: [
      asks('Paying still works', ['POST /payments?booking=7&amount=42&card=5100-1111', { body: true }], ['POST /payments?booking=8&amount=42&card=4000-1111', { body: false }]),
      logged('A payment is logged at info', [['POST /payments?booking=7&amount=42&card=5100-1111', {}]], logs => (logs.some(l => l.level === 'log' && l.text === 'Booking 7 paid: 42') ? null : `The log should have the line “Booking 7 paid: 42”, but it has ${logs.length ? logs.map(l => `“${l.text}”`).join(', ') : 'nothing'}`)),
      logged('A refused card is logged at warn', [['POST /payments?booking=8&amount=42&card=4000-1111', {}]], logs => (logs.some(l => l.level === 'warn' && l.text === 'Booking 8: card refused') ? null : 'The log should have the line “Booking 8: card refused”, at the level warn')),
      logged('Nobody finds a card number in the log', [['POST /payments?booking=7&amount=42&card=5100-1111', {}], ['POST /payments?booking=8&amount=42&card=4000-1111', {}]], logs => (logs.some(l => /5100|4000/.test(l.text)) ? 'There’s a card number in the log' : null)),
    ],
    hints: ['First the logger: `private static final Logger log = LoggerFactory.getLogger(PaymentService.class);`.', 'Then an `if (paid)` with `log.info("Booking {} paid: {}", booking, amount);`.', 'And in the `else`: `log.warn("Booking {}: card refused", booking);`. Remove both `println` lines.'],
    takeaway: 'Write logs for a tired person at night who has never seen your code. That person is probably you.',
  },

  'spring-cache': {
    mode: 'write',
    story: 'The big board in the hall asks every second how many tickets were sold. Each time, the archive reads ten years of sales. The archive is not amused.',
    learn: [
      'If an answer takes long and rarely changes, remember it. That’s a **cache**.',
      '`@Cacheable("prices")` above a method: the first call runs it, and later calls with the same parameters get the remembered answer. The method doesn’t run at all.',
      'When the data changes, the old answer is wrong. `@CacheEvict(value = "prices", allEntries = true)` above the method that changes it throws the answers away.',
      'It has to be switched on once, with `@EnableCaching` on a `@Configuration` class.',
    ],
    example: `@Configuration
@EnableCaching
class CacheConfig {}

@Service
class WeatherService {
  private int asked = 0;

  @Cacheable("weather")
  public String forecast(String city) {
    asked++;
    return "Sunny in " + city + ", asked " + asked + " times";
  }

  @CacheEvict(value = "weather", allEntries = true)
  public void newDay() {}
}`,
    visual: travel(['request', 'the cache', 'forecast()'],
      [[9, 10], 1, 'Calder?', 'Somebody asks for Calder. The cache is empty.'],
      [[11, 12], 2, 'Sunny in Calder', 'So the method runs, and does the slow work.'],
      [9, 1, 'Calder → Sunny', 'Spring keeps the answer under `Calder`, and hands it out.'],
      [9, 1, 'Calder → Sunny', 'The next one asks for Calder. The method isn’t called, the answer is already there.', { tone: 'good' }],
      [[15, 16], 1, 'empty', '`newDay()` empties the cache. Yesterday’s weather helps nobody.'],
    ),
    task: 'Switch caching on. `sold` should ask the archive only once per city, and `sell` must throw the remembered answers away, so that nobody sees an old number.',
    starter: `@Service
class SalesService {
  private final Archive archive;

  SalesService(Archive archive) {
    this.archive = archive;
  }

  public int sold(String city) {
    return archive.count(city);
  }

  public void sell(String city) {
    archive.add(city);
  }
}
`,
    solution: `@Configuration
@EnableCaching
class CacheConfig {}

@Service
class SalesService {
  private final Archive archive;

  SalesService(Archive archive) {
    this.archive = archive;
  }

  @Cacheable("sold")
  public int sold(String city) {
    return archive.count(city);
  }

  @CacheEvict(value = "sold", allEntries = true)
  public void sell(String city) {
    archive.add(city);
  }
}
`,
    given: [file('Archive.java', `/** Very thorough, and very slow. */
@Component
class Archive {
  private final List<String> sales = new ArrayList<>(List.of("Calder", "Westry", "Calder"));
  private int searches = 0;

  int count(String city) {
    searches++;
    return (int) sales.stream().filter(s -> s.equals(city)).count();
  }

  void add(String city) { sales.add(city); }

  int searches() { return searches; }
}

@RestController
class Board {
  private final SalesService sales;
  private final Archive archive;

  Board(SalesService sales, Archive archive) {
    this.sales = sales;
    this.archive = archive;
  }

  @GetMapping("/sold/{city}")
  int sold(@PathVariable String city) { return sales.sold(city); }

  @PostMapping("/sales")
  void sell(@RequestParam String city) { sales.sell(city); }

  @GetMapping("/searches")
  int searches() { return archive.searches(); }
}
`)],
    tests: [
      asks('Asking three times searches once', ['GET /sold/Calder', { body: 2 }], ['GET /sold/Calder', { body: 2 }], ['GET /sold/Calder', { body: 2 }], ['GET /searches', { body: 1 }]),
      asks('Each city has its own answer', ['GET /sold/Calder', { body: 2 }], ['GET /sold/Westry', { body: 1 }], ['GET /searches', { body: 2 }]),
      asks('After a sale the number is right', ['GET /sold/Calder', { body: 2 }], ['POST /sales?city=Calder', {}], ['GET /sold/Calder', { body: 3 }]),
    ],
    hints: ['One small class switches it on: `@Configuration @EnableCaching class CacheConfig {}`.', 'Above `sold`: `@Cacheable("sold")`.', 'Above `sell`: `@CacheEvict(value = "sold", allEntries = true)`.'],
    takeaway: 'Remembering is easy. Knowing when to forget is the hard part, so cache only what you know how to throw away.',
  },
}

const LUGGAGE = `class LuggageRules {

  /** Free up to 20 kilos. After that, 3 for each kilo. More than 50 is refused. */
  int fee(int kilos) {
    if (kilos > 50) {
      throw new IllegalArgumentException("Too heavy");
    }
    if (kilos <= 20) {
      return 0;
    }
    return (kilos - 20) * 3;
  }
}
`
const LATE = `interface Phones {
  /** Reads the text aloud. The answer is false if nobody picks up. */
  boolean call(String number, String text);
}

interface TextMessages {
  void send(String number, String text);
}

class LateTrain {
  private final Phones phones;
  private final TextMessages messages;

  LateTrain(Phones phones, TextMessages messages) {
    this.phones = phones;
    this.messages = messages;
  }

  /** Up to 4 minutes aren't worth a word. From 5 on, there's a text message, and from 30 on, the phone rings. */
  void tell(String number, int minutes) {
    if (minutes < 5) {
      return;
    }
    String text = "Your train is " + minutes + " minutes late";
    boolean heard = minutes >= 30 && phones.call(number, text);
    if (!heard) {
      messages.send(number, text);
    }
  }
}
`
const UMBRELLAS = `record Rental(int umbrella, int days, int cents) {}

class UmbrellaTakenException extends RuntimeException {
  UmbrellaTakenException(int umbrella) {
    super("Somebody has umbrella " + umbrella);
  }
}

@Service
class Umbrellas {
  private final Set<Integer> taken = ConcurrentHashMap.newKeySet();

  Rental rent(int umbrella, int days) {
    if (!taken.add(umbrella)) {
      throw new UmbrellaTakenException(umbrella);
    }
    return new Rental(umbrella, days, days * 200);
  }
}

@RestController
class UmbrellaController {
  private final Umbrellas umbrellas;

  UmbrellaController(Umbrellas umbrellas) {
    this.umbrellas = umbrellas;
  }

  @PostMapping("/umbrellas/{id}/rent")
  Rental rent(@PathVariable int id, @RequestParam(defaultValue = "1") @Positive int days) {
    return umbrellas.rent(id, days);
  }

  @ExceptionHandler
  ProblemDetail taken(UmbrellaTakenException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }
}
`
const test = {
  questions: [
    ask('A rule says: free for children under 6. Which ages are most worth testing?', ['5 and 6', '1 and 60', '3 and 4', '6 and 60'], 'Mistakes like `<=` in place of `<` only show right at the edge.'),
    ask('When does this test pass?', ['When `take(6)` throws an `IllegalStateException`', 'When `take(6)` returns `false`', 'When `take(6)` throws anything at all', 'When `take(6)` works'], '`assertThrows` expects this kind of exception. No exception, or another one, is a failure.', '@Test\nvoid oneTooMany() {\n  assertThrows(IllegalStateException.class, () -> trip.take(6));\n}'),
    ask('All tests are green. What does that prove?', ['That the things you tested work', 'That the program has no mistakes', 'That it’s fast enough', 'That nobody changed the code'], 'Tests only answer the questions you ask. That’s why it’s worth thinking about the edges.'),
    ask('Why put ten rows into a `@CsvSource`, rather than ten `assertEquals` into one test?', ['Each row runs by itself, so you see all that are wrong', 'It’s faster', 'JUnit allows only one `assertEquals` in a test', 'Rows can’t be wrong'], 'In a single test, the first wrong line ends it, and nobody hears about the other nine.'),
    ask('This test fails, because `receipt` is `null`. Why?', ['The mock was only told what to say about `ada`', 'A mock can’t give back texts', '`charge` has to be called twice', 'The bank has refused the card'], 'A mock knows only what you’ve told it. To everything else, it says `null`, `0`, `false`, or an empty list.', 'when(bank.charge("ada", 500)).thenReturn("r-17");\nString receipt = bank.charge("bo", 500);'),
    ask('What does `verify(mailer, never()).send(any(), any())` check?', ['That no mail went out, whoever it was for', 'That `send` can’t be called from now on', 'That `send` hasn’t thrown an exception', 'That one mail went out, and no more'], 'It asks the mock what has happened so far. That’s why it stands at the end of the test.'),
    ask('A `@WebMvcTest(TripController.class)` doesn’t start: “No qualifying bean of type TripService”. What’s missing?', ['A `@MockitoBean` for `TripService`', 'A `main` method', 'A database', 'An `@Autowired` in front of the test class'], 'This kind of test starts only what belongs to the web. Everything that the controller asks for is up to you.'),
    ask('Why test a `@Query` against a database, and not with a mock of the repository?', ['With a mock, nobody ever runs the query', 'A mock is slower', 'Mockito can’t mock interfaces', 'A mock forgets its rows'], 'If you mock the repository, you test your own `thenReturn`. A mistake in the query stays where it is.'),
    ask('One test of 900 is red about every tenth time, and nobody has changed anything. What do you do?', ['Find out what’s different when it’s red', 'Run it again until it’s green', 'Delete it', 'Put `Thread.sleep(5000)` in front'], 'Mostly, it’s the clock, the order, chance, or two threads. If people get used to running it again, one day they’ll do that with a real mistake as well.'),
    ask('A test passes in the morning and fails at night. What’s the likely cause?', ['The code reads the real time', 'JUnit is tired', 'The database is slower at night', 'The test has no name'], 'Pass in a `Clock`, and use `Clock.fixed` in the test.'),
    ask('Which line helps most at three in the morning?', ['`Booking 4711: payment refused, 42.00`', '`error!!!`', '`here 2`', '`Booking failed for ada@example.com, card 5100-1111`'], 'It says what happened, and to which booking. The last one does too, but it gives away private things.'),
    ask('Which level fits “a customer typed a wrong password”?', ['`info` or `warn`: it’s normal, and handled', '`error`: somebody must get up', '`debug`: nobody may know', 'It should stop the app'], 'If every wrong password were an `error`, nobody would notice the real ones.'),
    ask('What happens on the second call with the same city?', ['The method doesn’t run, and the remembered answer comes back', 'The method runs again', 'It throws, as the answer exists already', 'It waits until the first is done'], 'That’s the point of a cache: do the slow work once.', '@Cacheable("weather")\npublic String forecast(String city) { … }'),
    ask('A price is changed, but the app keeps showing the old one. What’s the likely cause?', ['A cache wasn’t emptied when the price changed', 'The database forgot it', 'The browser needs a new password', 'Prices can only change once a day'], 'Whoever changes the data has to evict the cached answer.'),
  ],
  tasks: [
    { name: 'Heavy luggage', file: 'LuggageRulesTest.java', task: 'Write tests for `LuggageRules.fee`. A table with one row for each case is enough. Up to 20 kilos are free, then it’s 3 for each kilo more, and over 50 is refused. We’ll plant four mistakes for your tests to find.', starter: `class LuggageRulesTest {
  private final LuggageRules rules = new LuggageRules();

}
`, solution: `class LuggageRulesTest {
  private final LuggageRules rules = new LuggageRules();

  @Test
  void twentyKilosAreFree() {
    assertEquals(0, rules.fee(20));
  }

  @Test
  void everyKiloMoreCostsThree() {
    assertEquals(3, rules.fee(21));
    assertEquals(30, rules.fee(30));
  }

  @Test
  void fiftyIsTheLimit() {
    assertEquals(90, rules.fee(50));
    assertThrows(IllegalArgumentException.class, () -> rules.fee(51));
  }
}
`, given: [file('LuggageRules.java', LUGGAGE)], tests: [passes('Your tests pass on the right code'), catches('They notice when all kilos cost something', { 'LuggageRules.java': LUGGAGE.replace('(kilos - 20) * 3', 'kilos * 3') }), catches('They notice when only 19 kilos are free', { 'LuggageRules.java': LUGGAGE.replace('kilos <= 20', 'kilos < 20').replace('return (kilos - 20) * 3', 'return (kilos - 19) * 3') }), catches('They notice when 50 kilos are refused', { 'LuggageRules.java': LUGGAGE.replace('kilos > 50', 'kilos >= 50') }), catches('They notice when nothing is too heavy', { 'LuggageRules.java': LUGGAGE.replace('kilos > 50', 'kilos > 5000') })] },
    { name: 'Your train is late', file: 'LateTrainTest.java', task: 'Write tests for `LateTrain.tell`, with mocks. Up to 4 minutes, nobody hears about it. From 5 on, people get a text message. From 30 on, the phone rings, and only if nobody picks up, there’s a text message as well. We’ll plant five mistakes for your tests to find.', starter: `@ExtendWith(MockitoExtension.class)
class LateTrainTest {
  @Mock private Phones phones;
  @Mock private TextMessages messages;
  @InjectMocks private LateTrain train;

}
`, solution: `@ExtendWith(MockitoExtension.class)
class LateTrainTest {
  @Mock private Phones phones;
  @Mock private TextMessages messages;
  @InjectMocks private LateTrain train;

  @Test
  void fourMinutesAreNotWorthAWord() {
    train.tell("555-01", 4);
    verifyNoInteractions(phones, messages);
  }

  @ParameterizedTest
  @ValueSource(ints = {5, 29})
  void sendsATextMessage(int minutes) {
    train.tell("555-01", minutes);
    verify(messages).send(eq("555-01"), contains(minutes + " minutes"));
    verifyNoInteractions(phones);
  }

  @Test
  void ringsWhenItIsReallyLate() {
    when(phones.call(eq("555-01"), contains("30 minutes"))).thenReturn(true);
    train.tell("555-01", 30);
    verifyNoInteractions(messages);
  }

  @Test
  void sendsAMessageWhenNobodyPicksUp() {
    when(phones.call(any(), any())).thenReturn(false);
    train.tell("555-01", 45);
    verify(messages).send(eq("555-01"), contains("45 minutes"));
  }
}
`, given: [file('LateTrain.java', LATE)], tests: [passes('Your tests pass on the right code'), catches('They notice a message about 4 minutes', { 'LateTrain.java': LATE.replace('minutes < 5', 'minutes < 4') }), catches('They notice when the phone stays quiet at 30 minutes', { 'LateTrain.java': LATE.replace('minutes >= 30', 'minutes > 30') }), catches('They notice a message to somebody who has picked up', { 'LateTrain.java': LATE.replace('if (!heard)', 'if (true)') }), catches('They notice when nobody writes to people who don’t pick up', { 'LateTrain.java': LATE.replace('if (!heard)', 'if (minutes < 30)') }), catches('They notice a text that doesn’t say how late it is', { 'LateTrain.java': LATE.replace('" + minutes + " minutes late', 'late') })] },
    { name: 'Umbrellas for rent', file: 'UmbrellaControllerTest.java', task: 'Write tests for `UmbrellaController`, without starting the rest of the app. Somebody rents umbrella 4 for 3 days, and sees what it costs. If it’s taken, that’s a 409, and 0 days are a 400. Without `days`, it’s one day. We’ll plant five mistakes, and all of them are in what the web gets to see.', starter: `@WebMvcTest(UmbrellaController.class)
class UmbrellaControllerTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private Umbrellas umbrellas;

}
`, solution: `@WebMvcTest(UmbrellaController.class)
class UmbrellaControllerTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private Umbrellas umbrellas;

  @Test
  void rentsAnUmbrella() throws Exception {
    when(umbrellas.rent(4, 3)).thenReturn(new Rental(4, 3, 600));
    mvc.perform(post("/umbrellas/4/rent").param("days", "3"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.umbrella").value(4))
        .andExpect(jsonPath("$.cents").value(600));
  }

  @Test
  void isForOneDayIfNobodySaysMore() throws Exception {
    when(umbrellas.rent(4, 1)).thenReturn(new Rental(4, 1, 200));
    mvc.perform(post("/umbrellas/4/rent"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.days").value(1));
  }

  @Test
  void saysWhenItIsTaken() throws Exception {
    when(umbrellas.rent(4, 1)).thenThrow(new UmbrellaTakenException(4));
    mvc.perform(post("/umbrellas/4/rent"))
        .andExpect(status().isConflict());
  }

  @Test
  void refusesZeroDays() throws Exception {
    mvc.perform(post("/umbrellas/4/rent").param("days", "0"))
        .andExpect(status().isBadRequest());
    verify(umbrellas, never()).rent(anyInt(), anyInt());
  }
}
`, given: [file('Umbrellas.java', UMBRELLAS)], tests: [passes('Your tests pass on the right code'), catches('They notice another address', { 'Umbrellas.java': UMBRELLAS.replace('/{id}/rent"', '/{id}"') }), catches('They notice when a taken umbrella is a 404', { 'Umbrellas.java': UMBRELLAS.replace('HttpStatus.CONFLICT', 'HttpStatus.NOT_FOUND') }), catches('They notice when 0 days are fine', { 'Umbrellas.java': UMBRELLAS.replace('@Positive ', '') }), catches('They notice when the price has another name', { 'Umbrellas.java': UMBRELLAS.replaceAll('int cents', 'int price') }), catches('They notice when it’s a week if nobody says more', { 'Umbrellas.java': UMBRELLAS.replace('defaultValue = "1"', 'defaultValue = "7"') })] },
    { name: 'Remember the rates', task: '`RateService.rate` asks a slow bank every time. Remember its answers for each currency. `update` must throw them away, so that nobody sees an old rate.', starter: `@Service
class RateService {
  private final SlowBank bank;

  RateService(SlowBank bank) {
    this.bank = bank;
  }

  public int rate(String currency) {
    return bank.ask(currency);
  }

  public void update(String currency, int rate) {
    bank.set(currency, rate);
  }
}
`, solution: `@Configuration
@EnableCaching
class CacheConfig {}

@Service
class RateService {
  private final SlowBank bank;

  RateService(SlowBank bank) {
    this.bank = bank;
  }

  @Cacheable("rates")
  public int rate(String currency) {
    return bank.ask(currency);
  }

  @CacheEvict(value = "rates", allEntries = true)
  public void update(String currency, int rate) {
    bank.set(currency, rate);
  }
}
`, given: [file('SlowBank.java', `@Component
class SlowBank {
  private final Map<String, Integer> rates = new HashMap<>(Map.of("CAL", 12, "WES", 7));
  private int calls = 0;

  int ask(String currency) {
    calls++;
    return rates.get(currency);
  }

  void set(String currency, int rate) { rates.put(currency, rate); }

  int calls() { return calls; }
}

@RestController
class RateController {
  private final RateService rates;
  private final SlowBank bank;

  RateController(RateService rates, SlowBank bank) {
    this.rates = rates;
    this.bank = bank;
  }

  @GetMapping("/rates/{currency}")
  int rate(@PathVariable String currency) { return rates.rate(currency); }

  @PutMapping("/rates/{currency}")
  void update(@PathVariable String currency, @RequestParam int rate) { rates.update(currency, rate); }

  @GetMapping("/calls")
  int calls() { return bank.calls(); }
}
`)], tests: [asks('The bank is asked once', ['GET /rates/CAL', { body: 12 }], ['GET /rates/CAL', { body: 12 }], ['GET /calls', { body: 1 }]), asks('Each currency has its own rate', ['GET /rates/CAL', { body: 12 }], ['GET /rates/WES', { body: 7 }], ['GET /rates/CAL', { body: 12 }]), asks('A new rate is seen at once', ['GET /rates/CAL', { body: 12 }], ['PUT /rates/CAL?rate=13', {}], ['GET /rates/CAL', { body: 13 }], ['GET /calls', { body: 2 }])] },
    { name: 'A useful log', task: 'Make `GateService` log with a logger. When a gate opens, log `Gate 4 opened` at `info`. When it’s stuck, log `Gate 4 is stuck` at `error`. No other lines, and no staff code in the log.', starter: `@Service
class GateService {

  boolean open(int gate, String staffCode) {
    System.out.println("trying with " + staffCode);
    boolean stuck = gate == 13;
    return !stuck;
  }
}
`, solution: `@Service
class GateService {
  private static final Logger log = LoggerFactory.getLogger(GateService.class);

  boolean open(int gate, String staffCode) {
    boolean stuck = gate == 13;
    if (stuck) {
      log.error("Gate {} is stuck", gate);
    } else {
      log.info("Gate {} opened", gate);
    }
    return !stuck;
  }
}
`, given: [file('GateController.java', `@RestController
class GateController {
  private final GateService gates;

  GateController(GateService gates) {
    this.gates = gates;
  }

  @PostMapping("/gates/{gate}")
  boolean open(@PathVariable int gate, @RequestParam String code) {
    return gates.open(gate, code);
  }
}
`)], tests: [logged('Gate 4 opened, at info', [['POST /gates/4?code=s3cret', { body: true }]], logs => (logs.some(l => l.level === 'log' && l.text === 'Gate 4 opened') ? null : 'The log should have the line “Gate 4 opened”')), logged('Gate 13 is stuck, at error', [['POST /gates/13?code=s3cret', { body: false }]], logs => (logs.some(l => l.level === 'error' && l.text === 'Gate 13 is stuck') ? null : 'The log should have the line “Gate 13 is stuck”, at the level error')), logged('One line for each try, and nothing secret', [['POST /gates/4?code=s3cret', { body: true }], ['POST /gates/5?code=s3cret', { body: true }]], logs => (logs.some(l => /s3cret/.test(l.text)) ? 'The staff code is in the log' : logs.length === 2 ? null : `There should be 2 lines in the log, but there are ${logs.length}`)), { ...gives('Gates still open', 'POST /gates/4?code=x', true), run: async t => { await gives('Gates still open', 'POST /gates/4?code=x', true).run(t); if (t.logs && !t.logs.length) throw new Error('It opens, but nothing is in the log') } }] },
  ],
}

export default { lessons: { ...lessons, ...more }, build, test }
