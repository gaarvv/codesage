// Module 10: tests with many cases, with Mockito, for an endpoint, for the database, and one that fails on some days only.
import { asks, gives } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'

export const passes = (name, more) => ({ name, suite: 'passes', ...more })
export const catches = (name, swap, more) => ({ name, suite: 'fails', swap, ...more })

const REFUNDS = `class RefundRules {

  /** How many percent of the price somebody gets back, by the hours until the train leaves. */
  int percent(int hours) {
    if (hours < 0) {
      throw new IllegalArgumentException("That train has left");
    }
    if (hours >= 48) {
      return 100;
    }
    if (hours >= 24) {
      return 50;
    }
    return hours >= 2 ? 20 : 0;
  }
}
`

const CHECKOUT = `interface Seats {
  void take(int trip);
  void release(int trip);
}

interface Bank {
  /** Gives back the number of the receipt. */
  String charge(String customer, int cents);
}

interface Mailer {
  void send(String to, String text);
}

class CardRefusedException extends RuntimeException { }

class Checkout {
  private final Seats seats;
  private final Bank bank;
  private final Mailer mailer;

  Checkout(Seats seats, Bank bank, Mailer mailer) {
    this.seats = seats;
    this.bank = bank;
    this.mailer = mailer;
  }

  /** Takes a seat, then the money, and then sends the ticket. Without the money, the seat is free again. */
  void buy(int trip, String customer, int cents) {
    seats.take(trip);
    try {
      String receipt = bank.charge(customer, cents);
      mailer.send(customer, "Your ticket. Receipt " + receipt);
    } catch (CardRefusedException e) {
      seats.release(trip);
      throw e;
    }
  }
}
`

const TRIPS = `record Trip(int id, String city, int seats) { }

record NewTrip(@NotBlank String city, @Positive int seats) { }

@Service
class TripService {
  private final Map<Integer, Trip> trips = new ConcurrentHashMap<>();

  Optional<Trip> find(int id) {
    return Optional.ofNullable(trips.get(id));
  }

  Trip add(String city, int seats) {
    Trip trip = new Trip(trips.size() + 1, city, seats);
    trips.put(trip.id(), trip);
    return trip;
  }
}

@RestController
@RequestMapping("/trips")
class TripController {
  private final TripService trips;

  TripController(TripService trips) {
    this.trips = trips;
  }

  @GetMapping("/{id}")
  ResponseEntity<Trip> one(@PathVariable int id) {
    return ResponseEntity.of(trips.find(id));
  }

  @PostMapping
  ResponseEntity<Trip> add(@Valid @RequestBody NewTrip wanted) {
    Trip trip = trips.add(wanted.city(), wanted.seats());
    return ResponseEntity.created(URI.create("/trips/" + trip.id())).body(trip);
  }
}
`

const BOOKINGS = `@Entity
class Booking {
  @Id
  @GeneratedValue
  private Long id;
  private int trip;
  private String name;
  private int seats;
  private boolean cancelled;

  protected Booking() { }

  Booking(int trip, String name, int seats) {
    this.trip = trip;
    this.name = name;
    this.seats = seats;
  }

  void cancel() { this.cancelled = true; }

  String getName() { return name; }
  int getSeats() { return seats; }
}

interface BookingRepository extends JpaRepository<Booking, Long> {

  /** The list for the conductor: who is on board of this trip, by name. */
  @Query("select b from Booking b where b.trip = :trip and b.cancelled = false order by b.name")
  List<Booking> onBoard(int trip);

  /** How many seats are gone. A trip that nobody has booked has 0 of them. */
  @Query("select coalesce(sum(b.seats), 0) from Booking b where b.trip = :trip and b.cancelled = false")
  long seatsSold(int trip);
}
`

const SEASON_TEST = `class SeasonTicketsTest {
  private final SeasonTickets tickets = new SeasonTickets();

  @Test
  void lastsAboutAMonth() {
    LocalDate today = LocalDate.now();
    LocalDate end = tickets.endsOn(today);
    assertTrue(end.isAfter(today.plusDays(27)));
    assertTrue(end.isBefore(today.plusDays(32)));
  }

  @Test
  void goesOverTheEndOfTheYear() {
    LocalDate end = tickets.endsOn(LocalDate.of(2025, 12, 10));
    assertEquals(LocalDate.of(2026, 1, 10), end);
  }
}
`

export const lessons = {
  'spring-test-many': {
    mode: 'write',
    story: 'The rules for luggage have changed five times this year. The class with their tests is 400 lines long, and most of it is the same four lines with other numbers. Last week somebody copied one of them, and forgot to change what it expects.',
    learn: [
      '`@ParameterizedTest` runs one test several times, with other values each time. It stands where `@Test` would be.',
      '`@CsvSource({"20, 95", "21, 110"})` holds one row for each run. JUnit turns the texts into the types of the parameters.',
      'If there’s only one value, `@ValueSource(ints = {0, -5})` is shorter.',
      'With `name = "{0} g cost {1} cents"`, each row gets a name of its own in the report. So you see at once **which** one is wrong.',
      'A row costs nothing. Use two for each edge: the last value before it, and the first one after it.',
    ],
    example: `class Postage {
  int cents(int grams) {
    if (grams <= 0 || grams > 1000) {
      throw new IllegalArgumentException("Not a letter: " + grams + " g");
    }
    if (grams <= 20) {
      return 95;
    }
    return grams <= 50 ? 110 : 180;
  }
}

class PostageTest {
  private final Postage postage = new Postage();

  @ParameterizedTest(name = "{0} g cost {1} cents")
  @CsvSource({
      "1, 95",
      "20, 95",
      "21, 110",
      "50, 110",
      "51, 180"
  })
  void heavierLettersCostMore(int grams, int cents) {
    assertEquals(cents, postage.cents(grams));
  }

  @ParameterizedTest
  @ValueSource(ints = {0, -5, 1001})
  void refusesWhatIsNoLetter(int grams) {
    assertThrows(IllegalArgumentException.class, () -> postage.cents(grams));
  }
}`,
    visual: travel(['the rows', 'the test', 'Postage'],
      [18, 0, '"1, 95"', 'JUnit takes the first row, and makes two numbers of it.'],
      [[23, 24], 1, 'grams = 1, cents = 95', 'It calls the method with them, as if you had written that by hand.'],
      [[6, 7], 2, '95 ✓', 'The answer is right. On to the next row.', { tone: 'good' }],
      [[19, 20], 0, '"20, 95" and "21, 110"', 'These two sit on both sides of an edge. If somebody writes `< 20`, only the row with 20 finds out.'],
      [[27, 28], 1, 'grams = 0, −5, 1001', 'Here one value is enough, so there’s no need for rows.'],
      [16, 0, '8 passed', 'Two methods, eight tests, and each has its own line in the report.', { tone: 'good' }],
    ),
    file: 'RefundRulesTest.java',
    task: 'Test `RefundRules`, which you find under Files. From 48 hours before the train leaves, people get 100 percent back. From 24 hours on it’s 50, from 2 hours on 20, and after that nothing. Negative hours are refused. Test both sides of each edge, and write no more than two methods.',
    starter: `class RefundRulesTest {
  private final RefundRules rules = new RefundRules();

  @ParameterizedTest(name = "{0} hours before: {1} percent")
  @CsvSource({
      "48, 100"
  })
  void earlyPeopleGetMoreBack(int hours, int percent) {

  }

}
`,
    solution: `class RefundRulesTest {
  private final RefundRules rules = new RefundRules();

  @ParameterizedTest(name = "{0} hours before: {1} percent")
  @CsvSource({
      "48, 100",
      "47, 50",
      "24, 50",
      "23, 20",
      "2, 20",
      "1, 0",
      "0, 0"
  })
  void earlyPeopleGetMoreBack(int hours, int percent) {
    assertEquals(percent, rules.percent(hours));
  }

  @ParameterizedTest
  @ValueSource(ints = {-1, -24})
  void refusesTrainsThatHaveLeft(int hours) {
    assertThrows(IllegalArgumentException.class, () -> rules.percent(hours));
  }
}
`,
    given: [file('RefundRules.java', REFUNDS)],
    rules: [{ test: /^(?:(?!void\s+\w+\s*\()[\s\S])*(?:void\s+\w+\s*\((?:(?!void\s+\w+\s*\()[\s\S])*){1,2}$/, message: 'Two methods are enough here. Put more rows into `@CsvSource` instead.' }],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice when 48 hours aren’t enough for all the money', { 'RefundRules.java': REFUNDS.replace('hours >= 48', 'hours > 48') }),
      catches('They notice when 47 hours are already enough', { 'RefundRules.java': REFUNDS.replace('hours >= 48', 'hours >= 47') }),
      catches('They notice a wrong edge at 24 hours', { 'RefundRules.java': REFUNDS.replace('hours >= 24', 'hours > 24') }),
      catches('They notice a wrong edge at 2 hours', { 'RefundRules.java': REFUNDS.replace('hours >= 2 ?', 'hours > 2 ?') }),
      catches('They notice when the last hour isn’t free of charge any more', { 'RefundRules.java': REFUNDS.replace('20 : 0', '20 : 10') }),
      catches('They notice when a train that has left counts as well', { 'RefundRules.java': REFUNDS.replace('hours < 0', 'hours < -9') }),
    ],
    hints: ['In the method, compare: `assertEquals(percent, rules.percent(hours));`. Then add rows such as `"47, 50"`, with a comma after each but the last.', 'Each edge needs two rows: 48 and 47, 24 and 23, 2 and 1.', 'For negative hours, write a second method with `@ParameterizedTest`, `@ValueSource(ints = {-1, -24})` and `assertThrows(IllegalArgumentException.class, () -> rules.percent(hours));`.'],
    used: 'Prices, taxes, discounts and dates are tested with tables like this one. Often the people who make the rules can read them, and find the wrong row before any customer does.',
    takeaway: 'If two tests only differ in their numbers, they’re two rows of one test.',
  },

  'spring-mock': {
    mode: 'write',
    story: 'The bank’s interface has 23 methods. The fake for the tests has 140 lines by now. Last month the tests were red for a whole day, and the mistake was in the fake.',
    learn: [
      '**Mockito** makes stand-ins while the test runs, so there’s no class to write. Such a stand-in is called a **mock**. Put `@ExtendWith(MockitoExtension.class)` above the class, and `@Mock` above a field.',
      '`when(bank.charge("ada", 1400)).thenReturn("r-1")` tells it what to answer. If you say nothing, it answers with `0`, `false`, `null` or an empty list.',
      '`thenThrow(new CardRefusedException())` makes it fail. Try that with a real bank!',
      '`verify(mailer).send("ada", "Hi")` asks afterwards: was this called, exactly once? With `never()`, it must not have been. `any()` stands for whatever it was.',
      'A mock is good for one answer, and for trouble. If the stand-in has to remember things, a small fake is easier to read.',
      'Never mock the class that you’re testing, and no plain values such as records and lists. You’d only test your mock.',
    ],
    example: `interface Badges {
  Optional<String> ownerOf(String badge);
}

interface Door {
  void open();
}

class Gate {
  private final Badges badges;
  private final Door door;

  Gate(Badges badges, Door door) {
    this.badges = badges;
    this.door = door;
  }

  void hold(String badge) {
    if (badges.ownerOf(badge).isPresent()) {
      door.open();
    }
  }
}

@ExtendWith(MockitoExtension.class)
class GateTest {
  @Mock private Badges badges;
  @Mock private Door door;

  @Test
  void opensForPeopleWeKnow() {
    when(badges.ownerOf("a-17")).thenReturn(Optional.of("Ada"));
    new Gate(badges, door).hold("a-17");
    verify(door).open();
  }

  @Test
  void staysShutForStrangers() {
    new Gate(badges, door).hold("x-99");
    verify(door, never()).open();
  }
}`,
    visual: travel(['the test', 'Gate', 'badges', 'door'],
      [[27, 28], 0, 'two mocks', 'Before each test, Mockito makes two objects that can do nothing yet.'],
      [32, 2, 'a-17 → Ada', 'The test tells one of them what to answer for this badge.'],
      [33, 1, 'hold("a-17")', 'Now the real `Gate` does its work. It can’t see that its helpers are mocks.'],
      [[18, 19], 2, 'Optional[Ada]', 'It asks for the owner, and gets the answer from before.'],
      [34, 3, 'open() ✓', '`verify` looks into the notes of the door: it was opened, once.', { tone: 'good' }],
      [[39, 40], 3, 'never opened ✓', 'Nobody has said anything about x-99. So the mock answers with an empty `Optional`, and the door stays shut.', { tone: 'good' }],
    ),
    file: 'CheckoutTest.java',
    task: 'Test `Checkout` with mocks. When the bank takes the money, the customer is charged once and gets a mail with the receipt. When the card is refused, the seat is released, no ticket goes out, and the exception still arrives. We’ll plant four mistakes.',
    starter: `@ExtendWith(MockitoExtension.class)
class CheckoutTest {
  @Mock private Seats seats;
  @Mock private Bank bank;
  @Mock private Mailer mailer;
  private Checkout checkout;

  @BeforeEach
  void setUp() {
    checkout = new Checkout(seats, bank, mailer);
  }

  @Test
  void sendsTheTicketWhenTheMoneyIsThere() {
    when(bank.charge("ada@example.com", 1400)).thenReturn("r-1");
    checkout.buy(7, "ada@example.com", 1400);

  }

  @Test
  void freesTheSeatWhenTheCardIsRefused() {

  }
}
`,
    solution: `@ExtendWith(MockitoExtension.class)
class CheckoutTest {
  @Mock private Seats seats;
  @Mock private Bank bank;
  @Mock private Mailer mailer;
  private Checkout checkout;

  @BeforeEach
  void setUp() {
    checkout = new Checkout(seats, bank, mailer);
  }

  @Test
  void sendsTheTicketWhenTheMoneyIsThere() {
    when(bank.charge("ada@example.com", 1400)).thenReturn("r-1");
    checkout.buy(7, "ada@example.com", 1400);
    verify(bank).charge("ada@example.com", 1400);
    verify(mailer).send("ada@example.com", "Your ticket. Receipt r-1");
  }

  @Test
  void freesTheSeatWhenTheCardIsRefused() {
    when(bank.charge("bo@example.com", 1400)).thenThrow(new CardRefusedException());
    assertThrows(CardRefusedException.class, () -> checkout.buy(7, "bo@example.com", 1400));
    verify(seats).release(7);
    verify(mailer, never()).send(any(), any());
  }
}
`,
    given: [file('Checkout.java', CHECKOUT)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice when nobody gets a ticket', { 'Checkout.java': CHECKOUT.replace('      mailer.send(customer, "Your ticket. Receipt " + receipt);\n', '') }),
      catches('They notice when people pay twice', { 'Checkout.java': CHECKOUT.replace('      String receipt = bank', '      bank.charge(customer, cents);\n      String receipt = bank') }),
      catches('They notice when the seat stays taken', { 'Checkout.java': CHECKOUT.replace('      seats.release(trip);\n', '') }),
      catches('They notice a ticket for somebody who hasn’t paid', { 'Checkout.java': CHECKOUT.replace('      seats.release(trip);\n', '      seats.release(trip);\n      mailer.send(customer, "Your ticket. Receipt later");\n') }),
      catches('They notice when the refusal is kept quiet', { 'Checkout.java': CHECKOUT.replace('      throw e;\n', '') }),
    ],
    hints: ['After `buy`, ask twice: `verify(bank).charge("ada@example.com", 1400);` and `verify(mailer).send("ada@example.com", "Your ticket. Receipt r-1");`.', 'In the second test, the bank refuses: `when(bank.charge("bo@example.com", 1400)).thenThrow(new CardRefusedException());`. Then catch it with `assertThrows`.', 'At the end: `verify(seats).release(7);` and `verify(mailer, never()).send(any(), any());`.'],
    used: 'Banks, mail servers and map services are always mocked in the tests of a team. Nobody wants to pay for a run of the tests, and nobody can ask a bank to be down at ten past nine.',
    takeaway: 'Tell the mock what it answers, let the real class work, and then ask the mock what was asked of it.',
  },

  'spring-test-web': {
    mode: 'write',
    story: 'All 200 tests were green, and in the app every single trip was a 404. The class was perfect. Only its address had a typing mistake, and no test had ever sent a request.',
    learn: [
      '`new TripController(service)` knows nothing about addresses, statuses, JSON or `@Valid`. All of that is Spring’s work, so only a test **with** Spring sees it.',
      '`@WebMvcTest(TripController.class)` starts just the web part: this controller, the error handlers and the filters. No service and no database, so it’s quick.',
      'What the controller needs comes from you: `@MockitoBean private TripService trips;` puts a mock in its place.',
      '`mvc.perform(get("/trips/7"))` sends a request without a port. Then look at the answer: `.andExpect(status().isOk())`.',
      '`jsonPath("$.city").value("Rye")` reads the JSON. `$` is the whole answer, `$.city` a field, and `$[0].city` a field of the first one in a list.',
      '`@SpringBootTest` with `@AutoConfigureMockMvc` starts the whole app. Write a few of those for the main ways through it, and many small tests for everything else.',
    ],
    example: `record Parcel(String id, String state) { }

@Service
class Parcels {
  Optional<Parcel> find(String id) {
    return Optional.empty();
  }
}

@RestController
class ParcelController {
  private final Parcels parcels;

  ParcelController(Parcels parcels) {
    this.parcels = parcels;
  }

  @GetMapping("/parcels/{id}")
  ResponseEntity<Parcel> one(@PathVariable String id) {
    return ResponseEntity.of(parcels.find(id));
  }
}

@WebMvcTest(ParcelController.class)
class ParcelControllerTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private Parcels parcels;

  @Test
  void showsWhereTheParcelIs() throws Exception {
    when(parcels.find("k-3")).thenReturn(Optional.of(new Parcel("k-3", "on its way")));
    mvc.perform(get("/parcels/k-3"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.state").value("on its way"));
  }

  @Test
  void saysWhenThereIsNone() throws Exception {
    mvc.perform(get("/parcels/x-1"))
        .andExpect(status().isNotFound());
  }
}`,
    visual: travel(['the test', 'MockMvc', 'ParcelController', 'the mock'],
      [24, 1, 'web part only', 'Spring starts a small app: this controller, and what stands around controllers.'],
      [27, 3, 'instead of Parcels', 'The controller asks for a `Parcels`, and gets a mock.'],
      [31, 3, 'k-3 → on its way', 'The test says what the mock will find.'],
      [32, 1, 'GET /parcels/k-3', 'A request, as from a browser. Only there’s no network in between.'],
      [[18, 20], 2, 'id = "k-3"', 'Spring looks for the address, takes the id out of it, and calls your method.'],
      [[33, 34], 0, '200, on its way ✓', 'The answer comes back as JSON, with a status. Both are checked.', { tone: 'good' }],
      [[39, 40], 0, '404 ✓', 'Nobody has told the mock about x-1. So it finds nothing, and that’s a 404.', { tone: 'good' }],
    ),
    file: 'TripControllerTest.java',
    task: 'Test `TripController`: a trip that exists, one that doesn’t, a new trip with status 201 and its address in the header `Location`, and a new trip without a city, which is a 400. We’ll plant four mistakes that you can’t see in any method.',
    starter: `@WebMvcTest(TripController.class)
class TripControllerTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private TripService trips;

  @Test
  void showsOneTrip() throws Exception {
    when(trips.find(7)).thenReturn(Optional.of(new Trip(7, "Calder", 3)));

  }

  @Test
  void addsATrip() throws Exception {
    when(trips.add("Rye", 40)).thenReturn(new Trip(9, "Rye", 40));
    mvc.perform(post("/trips")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"city": "Rye", "seats": 40}
                """));

  }
}
`,
    solution: `@WebMvcTest(TripController.class)
class TripControllerTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private TripService trips;

  @Test
  void showsOneTrip() throws Exception {
    when(trips.find(7)).thenReturn(Optional.of(new Trip(7, "Calder", 3)));
    mvc.perform(get("/trips/7"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.city").value("Calder"));
  }

  @Test
  void saysWhenThereIsNoSuchTrip() throws Exception {
    mvc.perform(get("/trips/8"))
        .andExpect(status().isNotFound());
  }

  @Test
  void addsATrip() throws Exception {
    when(trips.add("Rye", 40)).thenReturn(new Trip(9, "Rye", 40));
    mvc.perform(post("/trips")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"city": "Rye", "seats": 40}
                """))
        .andExpect(status().isCreated())
        .andExpect(header().string("Location", "/trips/9"));
  }

  @Test
  void refusesATripToNowhere() throws Exception {
    mvc.perform(post("/trips")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"city": "", "seats": 40}
                """))
        .andExpect(status().isBadRequest());
  }
}
`,
    given: [file('TripController.java', TRIPS)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice a typing mistake in the address', { 'TripController.java': TRIPS.replace('@RequestMapping("/trips")', '@RequestMapping("/trip")') }),
      catches('They notice when an unknown trip is a 200', { 'TripController.java': TRIPS.replace('ResponseEntity.of(trips.find(id))', 'ResponseEntity.ok(trips.find(id).orElse(null))') }),
      catches('They notice when a new trip doesn’t say where it is', { 'TripController.java': TRIPS.replace('ResponseEntity.created(URI.create("/trips/" + trip.id()))', 'ResponseEntity.status(201)') }),
      catches('They notice when nobody checks what comes in', { 'TripController.java': TRIPS.replace('@Valid @RequestBody', '@RequestBody') }),
    ],
    hints: ['In the first test: `mvc.perform(get("/trips/7")).andExpect(status().isOk()).andExpect(jsonPath("$.city").value("Calder"));`. For a trip that the mock doesn’t know, expect `status().isNotFound()`.', 'After the `post`, the brackets have to stay open: `.andExpect(status().isCreated()).andExpect(header().string("Location", "/trips/9"));`.', 'The last one is a `post` with `{"city": "", "seats": 40}` and `.andExpect(status().isBadRequest());`.'],
    used: 'Other teams build on your addresses, names and statuses. A test like this is a promise to them: whoever renames a field will find out before they do.',
    takeaway: 'What stands in an annotation is code too. Only a request can test it.',
  },

  'spring-test-data': {
    mode: 'write',
    story: 'The conductor’s list had 82 names for 80 seats. Two people had cancelled weeks ago. There’s no Java to blame, only one line of JPQL, and nobody had ever tested it: “It’s just a query.”',
    learn: [
      'A query is code as well. `@DataJpaTest` starts only the database part: your entities, your repositories, and an empty database in memory.',
      'Each test has a transaction of its own, and at its end **everything is taken back**. So no test sees the rows of another, and their order doesn’t matter.',
      '`TestEntityManager` puts rows in without your repository: `db.persist(new Booking(7, "Ada", 2))`.',
      'Put in what must **not** be found: another trip, somebody who has cancelled. If only the right rows are there, `select everything` passes too.',
      '**AssertJ** reads well for lists: `assertThat(found).extracting(Booking::getName).containsExactly("Ada", "Bo")`. That’s these two, in this order, and nobody else.',
    ],
    example: `@Entity
class Loan {
  @Id
  @GeneratedValue
  private Long id;
  private String book;
  private LocalDate due;

  protected Loan() { }

  Loan(String book, LocalDate due) {
    this.book = book;
    this.due = due;
  }

  String getBook() { return book; }
}

interface LoanRepository extends JpaRepository<Loan, Long> {
  @Query("select l from Loan l where l.due < :day order by l.due")
  List<Loan> lateOn(LocalDate day);
}

@DataJpaTest
class LoanRepositoryTest {
  @Autowired private LoanRepository loans;
  @Autowired private TestEntityManager db;

  @Test
  void theLongestWaitComesFirst() {
    db.persist(new Loan("Emma", LocalDate.of(2026, 3, 9)));
    db.persist(new Loan("Dune", LocalDate.of(2026, 3, 2)));
    db.persist(new Loan("Ulysses", LocalDate.of(2026, 3, 10)));
    assertThat(loans.lateOn(LocalDate.of(2026, 3, 10)))
        .extracting(Loan::getBook)
        .containsExactly("Dune", "Emma");
  }
}`,
    visual: travel(['the test', 'LoanRepository', 'the database'],
      [24, 2, 'empty', 'Spring starts the entities, the repositories and a new database. Nothing else.'],
      [[31, 33], 2, '3 rows', 'Two loans are late on 10 March. The third is due that very day: it sits on the edge.'],
      [34, 1, 'lateOn(10 March)', 'The real repository asks the real question.'],
      [[20, 21], 2, 'due < 10 March', 'With `<=`, the third book would be in the answer as well.'],
      [[35, 36], 0, 'Dune, Emma ✓', 'Exactly these two, and the longest wait comes first.', { tone: 'good' }],
      [37, 2, 'empty again', 'The test is over, so everything is taken back. The next one starts from nothing.', { tone: 'good' }],
    ),
    file: 'BookingRepositoryTest.java',
    task: 'Test both questions of `BookingRepository`. `onBoard` lists the people of one trip by name, without the ones who cancelled. `seatsSold` adds up their seats, and is 0 for a trip that nobody has booked. We’ll plant five mistakes in the queries.',
    starter: `@DataJpaTest
class BookingRepositoryTest {
  @Autowired private BookingRepository bookings;
  @Autowired private TestEntityManager db;

  @BeforeEach
  void someBookings() {
    db.persist(new Booking(7, "Cleo", 2));
    db.persist(new Booking(7, "Ada", 3));

  }

  @Test
  void theListForTheConductor() {

  }

  @Test
  void countsTheSeats() {

  }
}
`,
    solution: `@DataJpaTest
class BookingRepositoryTest {
  @Autowired private BookingRepository bookings;
  @Autowired private TestEntityManager db;

  @BeforeEach
  void someBookings() {
    db.persist(new Booking(7, "Cleo", 2));
    db.persist(new Booking(7, "Ada", 3));
    db.persist(new Booking(8, "Dan", 1));
    Booking gone = new Booking(7, "Bo", 4);
    gone.cancel();
    db.persist(gone);
  }

  @Test
  void theListForTheConductor() {
    assertThat(bookings.onBoard(7))
        .extracting(Booking::getName)
        .containsExactly("Ada", "Cleo");
  }

  @Test
  void countsTheSeats() {
    assertThat(bookings.seatsSold(7)).isEqualTo(5);
  }

  @Test
  void nobodyHasBookedYet() {
    assertThat(bookings.seatsSold(99)).isZero();
  }
}
`,
    given: [file('Bookings.java', BOOKINGS)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice people on the list who have cancelled', { 'Bookings.java': BOOKINGS.replace(' and b.cancelled = false order by', ' order by') }),
      catches('They notice people of another trip', { 'Bookings.java': BOOKINGS.replace('where b.trip = :trip and b.cancelled = false order', 'where b.trip >= :trip and b.cancelled = false order') }),
      catches('They notice a list that isn’t in order', { 'Bookings.java': BOOKINGS.replace(' order by b.name', '') }),
      catches('They notice when the bookings are counted, and not the seats', { 'Bookings.java': BOOKINGS.replace('coalesce(sum(b.seats), 0)', 'count(b)') }),
      catches('They notice when a trip without bookings breaks', { 'Bookings.java': BOOKINGS.replace('coalesce(sum(b.seats), 0)', 'sum(b.seats)') }),
    ],
    hints: ['Add somebody of trip 8, and somebody who has cancelled: `Booking gone = new Booking(7, "Bo", 4); gone.cancel(); db.persist(gone);`.', 'The list: `assertThat(bookings.onBoard(7)).extracting(Booking::getName).containsExactly("Ada", "Cleo");`.', 'The seats: `assertThat(bookings.seatsSold(7)).isEqualTo(5);`. And in a test of its own, `assertThat(bookings.seatsSold(99)).isZero();`.'],
    used: 'Teams test their queries on the same kind of database that they use in production, started in a container just for the tests. That way, they also find what only PostgreSQL does differently.',
    takeaway: 'A query is only tested if the database also holds what it must not find.',
  },

  'spring-fault-flaky': {
    mode: 'incident',
    home: 'season',
    story: 'Friday, 30 January. The tests were green. Saturday morning they’re red, and nobody has changed a line. Somebody presses “Run again”: red. On Sunday they’re green, all by themselves. “It’s just flaky,” says the team, and goes on. On Monday, three customers write that they couldn’t buy a season ticket on Saturday.',
    log: `$ ./mvnw test

[INFO] Running com.example.season.SeasonTicketsTest
[ERROR] Tests run: 2, Failures: 0, Errors: 1, Skipped: 0, Time elapsed: 0.088 s <<< FAILURE! -- in com.example.season.SeasonTicketsTest
[ERROR] com.example.season.SeasonTicketsTest.lastsAboutAMonth -- Time elapsed: 0.015 s <<< ERROR!
java.time.DateTimeException: Invalid date 'FEBRUARY 31'
    at java.base/java.time.LocalDate.create(LocalDate.java:459)
    at java.base/java.time.LocalDate.of(LocalDate.java:275)
    at com.example.season.SeasonTickets.endsOn(SeasonTickets.java:9)
    at com.example.season.SeasonTicketsTest.lastsAboutAMonth(SeasonTicketsTest.java:7)

[INFO] Results:
[ERROR] Errors:
[ERROR]   SeasonTicketsTest.lastsAboutAMonth:7 » DateTime Invalid date 'FEBRUARY 31'
[ERROR] Tests run: 2, Failures: 0, Errors: 1, Skipped: 0
[INFO] BUILD FAILURE
[INFO] Finished at: 2026-01-31T08:12:40Z`,
    alarm: [['GET /season?from=2026-01-31']],
    find: {
      ask: 'This is the run from Saturday morning. Click the line that names **the code of the team** that couldn’t deal with this day.',
      line: 9,
      leads: 9,
      right: 'Yes. In line 9 of `SeasonTickets.java`, somebody puts a date together from its parts. On 31 January, these parts are 2026, 2 and 31.',
      wrong: {
        1: 'That’s how the tests were started. Go on reading from there.',
        '3-4': 'One of two tests has gone wrong. **Errors: 1** means that something was thrown. With a wrong answer, it would say Failures. Which error, and where?',
        5: 'That’s the test which noticed it. It’s only the messenger. Where did it break?',
        6: 'That’s **what** went wrong, and it’s a good message: there is no 31 February. A few lines further down, it says **where**.',
        '7-8': 'These two belong to Java’s own class for dates, which is right to refuse. Who has asked it for such a day?',
        10: 'Here the test has called the code. That’s where the journey began. It ended one line above.',
        '12-16': 'That’s only the summary. The long version above it says more.',
        17: 'Keep this line in mind, it’s a good clue: 31 January! But we’re looking for the code that can’t deal with it.',
      },
      otherwise: 'Look for the first line with a class of the team in it: `com.example.season`.',
    },
    learn: [
      'In such a report, **Failures** are wrong answers: an `assert…` has said no. **Errors** are exceptions that nobody was waiting for.',
      'The test asks for **today**. So it tests something else every day, and on most days that’s an easy one.',
      'It was red on 31 January, because the code was wrong for that day: there is no 31 February. The app broke for real customers in the same minute.',
      'A test that’s red on some days only is called **flaky**. That’s never an answer. Either the code is wrong, or the test depends on something that it doesn’t control: the time, the order, another test, the network.',
      'Dates have more edges than you’d think of: months with 28 to 31 days, leap years, the end of the year. `java.time` knows all of them. `from.plusMonths(1)` goes to the last day of the month if the day doesn’t exist.',
      'So don’t work with parts of a date. Whoever writes `getMonthValue() + 1` has to know what `java.time` knows.',
    ],
    errors: [
      { name: 'DateTimeException', says: 'Invalid date \'FEBRUARY 31\'', means: 'Somebody has put a date together from parts, and there’s no such day.', fix: 'Let `java.time` do it: `plusMonths(1)`, `with(TemporalAdjusters.lastDayOfMonth())`. Then test the 29th, the 30th and the 31st.' },
      { name: 'AssertionFailedError', says: 'expected: <14> but was: <15>', means: 'The code gave something else than the test wanted. The first value is the one from the test.', fix: 'First ask which of the two is right. Only then change something, and never just the number in the test.' },
      { name: 'WantedButNotInvoked', says: 'Wanted but not invoked: mailer.send("ada", "hi"); Actually, there were zero interactions with this mock.', means: '`verify` was waiting for a call that never came. If there were others, they’re listed below.', fix: 'Has the class got this mock at all? Often the test has made a second one. If it has, the code took another way.' },
      { name: 'UnnecessaryStubbingException', says: 'Unnecessary stubbings detected.', means: 'With `when`, the test has said something that nobody asked for. Mockito shows you the line.', fix: 'Take it out, or find out why the code doesn’t ask: that may be the bug.' },
      { name: 'Failed to load ApplicationContext', says: 'IllegalStateException: Failed to load ApplicationContext for [WebMergedContextConfiguration …]', means: 'The app for this test didn’t start, so none of its tests ran. The reason is in the last `Caused by`.', fix: 'Mostly a bean is missing. In a `@WebMvcTest`, put a `@MockitoBean` there for each thing the controller needs.' },
    ],
    task: 'Repair `endsOn`, so that a season ticket can be bought on every day of the year. A ticket from 31 January ends on the last day of February.',
    file: 'SeasonTickets.java',
    starter: `@RestController
class SeasonTickets {

  /** A ticket for a month ends on the same day of the next one. */
  @GetMapping("/season")
  LocalDate endsOn(@RequestParam LocalDate from) {
    int month = from.getMonthValue() % 12 + 1;
    int year = month == 1 ? from.getYear() + 1 : from.getYear();
    return LocalDate.of(year, month, from.getDayOfMonth());
  }
}
`,
    solution: `@RestController
class SeasonTickets {

  /** A ticket for a month ends on the same day of the next one. */
  @GetMapping("/season")
  LocalDate endsOn(@RequestParam LocalDate from) {
    return from.plusMonths(1);
  }
}
`,
    given: [file('SeasonTicketsTest.java', SEASON_TEST)],
    tests: [
      gives('A ticket from 31 January ends on 28 February', 'GET /season?from=2026-01-31', '2026-02-28'),
      gives('In a leap year, February has one day more', 'GET /season?from=2028-01-31', '2028-02-29'),
      gives('It also works from 31 August', 'GET /season?from=2026-08-31', '2026-09-30'),
      asks('An ordinary day stays the same', ['GET /season?from=2026-05-10', { body: '2026-06-10' }], ['GET /season?from=2026-12-31', { body: '2027-01-31' }]),
      passes('The team’s tests are green on Saturday 31 January', { at: '2026-01-31T09:00', hereOnly: true }),
      passes('And they are on every other day', { at: '2026-05-10T09:00', hereOnly: true }),
    ],
    hints: ['Which day does the last line make out of 31 January? The year and the month are right.', 'You don’t need to know how many days a month has. `LocalDate` has a method that goes one month on.', 'The whole method is one line: `return from.plusMonths(1);`.'],
    takeaway: 'A flaky test has seen something. Find out what, before you press “Run again”.',
    after: {
      first: 'Read the message once before you run anything again. Write down the day and the time: it’s often the most important clue.',
      never: 'Give tests fixed days, and choose the nasty ones: 31 January, 29 February, 31 December. Code that needs “now” gets a `Clock`, and the test stops it.',
    },
  },
}
