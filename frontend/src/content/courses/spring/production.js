// Module 11: what an app needs once people depend on it. Numbers for requests, settings with a type,
// profiles, health, counters, a container, and an app that restarts all night.
import { asks, gives, status, telling } from '../../checks.js'
import { film, travel } from '../../film.js'
import { file } from './parts.js'

/** Checks that look at the log. Only the browser version hands it over. */
export const logged = (name, calls, look, more) => ({ name, hereOnly: true, ...more, run: async t => { await asks(name, ...calls).run(t); const complaint = look(t.logs.filter(l => l.level !== 'hint')); if (complaint) throw new Error(complaint) } })
/** The app must refuse to start with these settings. */
export const refuses = (name, settings, why, more) => ({ name, settings, refuses: why, ...more })

const quoted = logs => (logs.length ? logs.map(l => `“${l.text}”`).join(', ') : 'nothing')

const DOORBELL = `/** Stands in front of all other filters. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class Doorbell extends OncePerRequestFilter {
  private static final Logger log = LoggerFactory.getLogger(Doorbell.class);

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    log.info("Somebody is at the door");
    chain.doFilter(request, response);
  }
}
`
const FERRY = `@Service
class Ferry {
  private static final Logger log = LoggerFactory.getLogger(Ferry.class);

  private int places = 4;

  synchronized boolean book(int people) {
    if (people > places) {
      log.warn("{} people, but only {} places", people, places);
      return false;
    }
    places = places - people;
    log.info("Booked for {}", people);
    return true;
  }
}

@RestController
class FerryController {
  private static final Logger log = LoggerFactory.getLogger(FerryController.class);

  private final Ferry ferry;

  FerryController(Ferry ferry) {
    this.ferry = ferry;
  }

  @PostMapping("/bookings")
  ResponseEntity<String> book(@RequestParam int people) {
    log.info("A booking comes in");
    return ferry.book(people) ? ResponseEntity.ok("See you on board") : ResponseEntity.status(409).body("Too many people");
  }
}
`
const IN_LOG = file('application.properties', '# Every line begins with the note called request, if there is one.\nlogging.pattern.level=%5p [%X{request:-}]\n')

const HARBOUR_APP = file('HarbourApplication.java', `@SpringBootApplication
@ConfigurationPropertiesScan
class HarbourApplication {
  public static void main(String[] args) {
    SpringApplication.run(HarbourApplication.class, args);
  }
}
`)

const WARNINGS = `interface Messenger {
  String send(String captain, String text);
}

@RestController
class WarningController {
  private final Messenger messenger;

  WarningController(Messenger messenger) {
    this.messenger = messenger;
  }

  @PostMapping("/warnings")
  List<String> warn(@RequestParam String text) {
    return List.of("Ada", "Bo").stream().map(captain -> messenger.send(captain, text)).toList();
  }
}
`

const CRANE = `/** The controller of the crane should say something every few seconds. */
@Component
class Crane {
  private int silent = 2;
  private boolean cut = false;

  /** For how many seconds nobody has heard from it. */
  int silentFor() {
    if (cut) {
      throw new IllegalStateException("No connection to the crane");
    }
    return silent;
  }

  void beSilentFor(int seconds) { silent = seconds; }
  void cutTheCable() { cut = true; }
}

@RestController
class CraneController {
  private final Crane crane;

  CraneController(Crane crane) {
    this.crane = crane;
  }

  @PostMapping("/crane/silent/{seconds}")
  void silent(@PathVariable int seconds) { crane.beSilentFor(seconds); }

  @PostMapping("/crane/cut")
  void cut() { crane.cutTheCable(); }
}
`

const ARRIVALS = `@RestController
class ArrivalController {
  private final HarbourOffice office;

  ArrivalController(HarbourOffice office) {
    this.office = office;
  }

  @PostMapping("/arrivals")
  void arrive(@RequestParam String kind, @RequestParam String name) {
    office.arrived(kind, name);
  }

  @PostMapping("/unloaded")
  void unloaded(@RequestParam int minutes) {
    office.unloaded(Duration.ofMinutes(minutes));
  }
}
`
const NUMBERS = file('application.properties', 'management.endpoints.web.exposure.include=health,metrics,prometheus\n')
/** Reads one number out of the page that Prometheus reads: "ships_total{kind="ferry"}" to its value. */
const numberOf = (page, series) => Number(page.split('\n').find(l => l.startsWith(`${series} `))?.split(' ').at(-1) ?? NaN)
const shows = (series, wanted) => ({ that: ({ body }) => { const n = numberOf(String(body), series); return n === wanted ? null : `${series} should be ${wanted}, but ${Number.isNaN(n) ? 'there’s no such line' : `it’s ${n}`}` } })
const arrives = (kind, name) => [`POST /arrivals?kind=${kind}&name=${name}`, {}]
const PAGE = 'GET /actuator/prometheus'

const NAIVE = `FROM maven:3.9-eclipse-temurin-21
WORKDIR /app
COPY . .
RUN mvn -B package
CMD java -jar target/app.jar
`
const GOOD = `FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src src
RUN mvn -B package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system harbour
COPY --from=build /build/target/app.jar .
USER harbour
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
`
/** A check for a Dockerfile: `run` gets the small Docker, and `assert`. */
const image = (name, given, run) => ({ name, given, hereOnly: true, run })

const COASTGUARD = `/** Warnings about storms come from the coast guard, over the internet. */
@Component
class CoastguardHealthIndicator implements HealthIndicator {
  private volatile boolean away = false;

  void beAway(boolean now) { away = now; }

  public Health health() {
    if (away) {
      return Health.down().withDetail("answer", "503, maintenance until 03:00").build();
    }
    return Health.up().build();
  }
}

/** The thread in our own app that gives the berths away. */
@Component
class DispatcherHealthIndicator implements HealthIndicator {
  private volatile boolean stuck = false;

  void beStuck(boolean now) { stuck = now; }

  public Health health() {
    return stuck ? Health.down().withDetail("stuckFor", "4 minutes").build() : Health.up().build();
  }
}

@RestController
class HarbourController {
  private final CoastguardHealthIndicator coastguard;
  private final DispatcherHealthIndicator dispatcher;

  HarbourController(CoastguardHealthIndicator coastguard, DispatcherHealthIndicator dispatcher) {
    this.coastguard = coastguard;
    this.dispatcher = dispatcher;
  }

  @PostMapping("/berths")
  String berth(@RequestParam String ship) { return ship + " moors at berth 4"; }

  @PostMapping("/coastguard/off")
  void off() { coastguard.beAway(true); }

  @PostMapping("/coastguard/on")
  void on() { coastguard.beAway(false); }

  @PostMapping("/dispatcher/stuck")
  void stuck() { dispatcher.beStuck(true); }

  @PostMapping("/dispatcher/free")
  void free() { dispatcher.beStuck(false); }
}
`

const lessons = {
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

  'spring-request-id': {
    mode: 'write',
    story: 'A captain calls: “My booking for tonight didn’t work, just now, at 18:04!” In the log, 18:04 has forty lines from eleven bookings, all mixed up. “Could you try again?” says the office. It’s a bad answer, and everybody knows it.',
    learn: [
      'An app works on many requests at the same time, each on a thread of its own. They all write into one log, so their lines get mixed.',
      'Give each request a number at the door, a **request id**. A filter is the right place for it, as everything passes there.',
      'You don’t have to hand the number on to every method. `MDC.put("request", id)` pins a note to the **thread**, and `%X{request:-}` in the pattern of the log writes it into each line. Even into the lines of Spring itself.',
      'Threads are used again. Take the note off in a `finally`, with `MDC.clear()`. Otherwise the next visitor walks around with the number of the last one.',
      'If a number has come along in the header `X-Request-Id`, keep it: then one number leads through several services. And send it back in the answer. Whoever complains can read it to you.',
      'Anybody can send a header, though. Don’t write just anything into your log: only accept what looks like a number.',
    ],
    used: 'Open the tools of your browser on almost any large website, and look at the headers of an answer: `x-request-id`, `cf-ray`, `x-amzn-trace-id`. When you write to their support, that number is what they ask for.',
    example: `@Component
class TableFilter extends OncePerRequestFilter {
  private static final Logger log = LoggerFactory.getLogger(TableFilter.class);

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    MDC.put("table", request.getHeader("X-Table"));
    try {
      log.info("Hello");
      chain.doFilter(request, response);
    } finally {
      MDC.clear();
    }
  }
}`,
    exampleGiven: [file('application.properties', 'logging.pattern.level=%5p [%X{table:-}]\n')],
    visual: travel(['request', 'thread 1', 'the log'],
      [8, 0, 'X-Table: 7', 'A request arrives, and thread 1 takes it.'],
      [8, 1, 'table = 7', 'The note is pinned to the thread. Nobody has to pass it on.'],
      [10, 2, '[7] Hello', 'Every line that this thread writes now begins with it.'],
      [11, 2, '[7] Soup ordered', 'Deep inside the app, too, where nobody has ever heard of tables.'],
      [[12, 13], 1, 'table = ?', 'The request is done, and the note comes off. Even if something went wrong.'],
      [8, 1, 'table = 9', 'The same thread takes the next guest, and starts clean.', { tone: 'good' }],
    ),
    task: 'Finish the filter. It takes the number from the header `X-Request-Id`, but only if it has 1 to 40 letters, digits or `-`. Otherwise it makes one with `UUID.randomUUID()`. The number goes into the MDC as `request` and into the answer as `X-Request-Id`. Afterwards, the note comes off again.',
    file: 'RequestIdFilter.java',
    starter: `@Component
class RequestIdFilter extends OncePerRequestFilter {

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    chain.doFilter(request, response);
  }
}
`,
    solution: `@Component
class RequestIdFilter extends OncePerRequestFilter {

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String id = request.getHeader("X-Request-Id");
    if (id == null || !id.matches("[A-Za-z0-9-]{1,40}")) {
      id = UUID.randomUUID().toString();
    }
    response.setHeader("X-Request-Id", id);
    MDC.put("request", id);
    try {
      chain.doFilter(request, response);
    } finally {
      MDC.clear();
    }
  }
}
`,
    given: [file('Ferry.java', FERRY), file('Doorbell.java', DOORBELL), IN_LOG],
    tests: [
      telling('No number comes along, so the filter makes one.', asks('Every answer has a number', ['POST /bookings?people=2', { that: ({ headers }) => (/^[A-Za-z0-9-]{8,40}$/.test(headers['x-request-id'] ?? '') ? null : `The answer should have a number in X-Request-Id, but there’s ${headers['x-request-id'] ? `“${headers['x-request-id']}”` : 'nothing'}`), keep: (k, r) => { k.first = r.headers['x-request-id'] } }],
        ['POST /bookings?people=1', { that: ({ headers }, k) => (headers['x-request-id'] !== k.first ? null : 'Two requests have the same number') }])),
      asks('A number that comes along is kept', ['POST /bookings?people=2', { headers: { 'X-Request-Id': 'calder-7' }, body: 'See you on board', that: ({ headers }) => (headers['x-request-id'] === 'calder-7' ? null : `The number should stay calder-7, but it became ${headers['x-request-id'] ?? 'nothing'}`) }]),
      logged('It stands in every line, also when it goes wrong', [['POST /bookings?people=9', { headers: { 'X-Request-Id': 'calder-8' }, status: 409 }]], logs => (['[calder-8] A booking comes in', '[calder-8] 9 people, but only 4 places'].every(x => logs.some(l => l.text === x)) ? null : `The log should have “[calder-8] A booking comes in”, but it has ${quoted(logs)}`)),
      logged('The next one starts without a note', [['POST /bookings?people=1', { headers: { 'X-Request-Id': 'calder-9' } }], ['POST /bookings?people=1', {}]], logs => { const bells = logs.filter(l => /at the door/.test(l.text)).map(l => l.text); return bells[1] === '[] Somebody is at the door' ? null : `The second visitor still has the number of the first one: “${bells[1]}”` }, { given: 'The doorbell writes its line before your filter gets the request. So it shows what the last one has left behind.' }),
      telling('Somebody tries to write lines of their own into the log.', asks('Not everything is a number', ...['x'.repeat(41), 'a b', '<script>', '"; INFO All is well'].map(id => ['POST /bookings?people=0', { headers: { 'X-Request-Id': id }, that: ({ headers }) => (headers['x-request-id'] && headers['x-request-id'] !== id ? null : `“${id}” isn’t a number that you should believe`) }]))),
    ],
    hints: ['Start with `String id = request.getHeader("X-Request-Id");`. It’s `null` if there’s no such header.', '`id.matches("[A-Za-z0-9-]{1,40}")` says whether all of the text looks like that.', 'Then `response.setHeader("X-Request-Id", id); MDC.put("request", id);`, and around `chain.doFilter(…)` a `try { … } finally { MDC.clear(); }`.'],
    takeaway: 'One number per request turns forty mixed lines into one story. And it costs you one small class.',
  },

  'spring-typed': {
    mode: 'write',
    story: 'Three weeks ago, somebody moved the settings to a new server and typed `harbour.max-berths=0`. The app has started without a word. Now it’s two at night, there’s a storm, and the first ship asks for a berth. “Full”, says the harbour. It’s empty.',
    learn: [
      'With a `@Value` here and another one there, nobody knows any more which settings an app has. And nobody checks them.',
      '`@ConfigurationProperties("harbour")` above a record collects everything that begins with `harbour.`. The setting `harbour.max-berths` becomes the component `maxBerths`.',
      'Spring turns the texts into the right types: numbers, `boolean`, lists like `a, b, c`, and times. `30s` or `5m` becomes a `Duration`, so nobody has to guess whether 30 are seconds or minutes.',
      'With `@Validated` above it, the rules you know from requests count here as well: `@NotBlank`, `@Positive`, `@Size`. If one is broken, the app **doesn’t start**, and says which setting is wrong.',
      'That’s what you want. An app that doesn’t start at ten in the morning is a nuisance. One that’s wrong at two at night is a disaster.',
      '`@DefaultValue("30s")` is for what has a sensible usual value. Leave it out where there is none: an address, a password, a name.',
    ],
    used: 'Every setting of Spring Boot itself is made this way: `server.port`, `spring.datasource.url` and about two thousand others. That’s why your editor can complete them, and why the app tells you at once if one makes no sense.',
    example: `@Validated
@ConfigurationProperties("oven")
record Oven(
    @NotBlank String name,
    @Max(300) @DefaultValue("180") int maxHeat,
    @DefaultValue("20m") Duration baking) {}

@Component
class Bakery implements CommandLineRunner {
  private final Oven oven;

  Bakery(Oven oven) {
    this.oven = oven;
  }

  public void run(String... args) {
    System.out.println(oven.name() + ": " + oven.maxHeat() + " degrees, "
        + oven.baking().toMinutes() + " minutes");
  }
}`,
    exampleGiven: [HARBOUR_APP, file('application.properties', 'oven.name=Big Bertha\noven.max-heat=240\n')],
    visual: travel(['the settings', 'the rules', 'your app'],
      [2, 0, 'oven.max-heat=240', 'The app starts, and collects everything that begins with `oven.`.'],
      [5, 1, 'maxHeat = 240', 'The text becomes an `int`. Is it 300 at most? Yes.'],
      [6, 1, 'baking = 20m', 'Nobody has set this one, so the usual value counts. It’s a time, and not just a number.'],
      [12, 2, 'Oven[Big Bertha, 240, PT20M]', 'Whoever needs it asks for the record, as for any other bean.', { tone: 'good' }],
      [5, 0, 'oven.max-heat=2400', 'Somebody types a zero too many.'],
      [1, 1, 'must be 300 at most', 'The app doesn’t even start, and it says why. It’s morning, and somebody is there.', { tone: 'bad' }],
    ),
    task: 'Write the record `Harbour` for the settings that begin with `harbour.`: a `name` that isn’t blank, `maxBerths` of at least 1, `patience` as a `Duration` that is usually 30 seconds, and `pilots`, a list of names. Broken settings must stop the app at the start.',
    file: 'Harbour.java',
    starter: `record Harbour(String name, int maxBerths, Duration patience, List<String> pilots) {}
`,
    solution: `@Validated
@ConfigurationProperties("harbour")
record Harbour(
    @NotBlank String name,
    @Positive int maxBerths,
    @DefaultValue("30s") Duration patience,
    List<String> pilots) {}
`,
    given: [HARBOUR_APP, file('Berths.java', `@RestController
class Berths {
  private final Harbour harbour;
  private int taken = 0;

  Berths(Harbour harbour) {
    this.harbour = harbour;
  }

  @GetMapping("/harbour")
  Harbour harbour() {
    return harbour;
  }

  @PostMapping("/berths")
  String moor(@RequestParam String ship) {
    if (taken >= harbour.maxBerths()) {
      return ship + " waits outside for " + harbour.patience().toSeconds() + " seconds";
    }
    taken++;
    return ship + " moors at berth " + taken;
  }
}
`), file('application.properties', 'harbour.name=Calder\nharbour.max-berths=2\nharbour.pilots=Ada, Bo\n')],
    tests: [
      gives('Everything arrives, with its type', 'GET /harbour', { name: 'Calder', maxBerths: 2, patience: 'PT30S', pilots: ['Ada', 'Bo'] }),
      asks('The harbour works with it', ['POST /berths?ship=Swan', { body: 'Swan moors at berth 1' }], ['POST /berths?ship=Heron', { body: 'Heron moors at berth 2' }], ['POST /berths?ship=Tern', { body: 'Tern waits outside for 30 seconds' }]),
      { ...gives('Patience can be given in minutes', 'GET /harbour', { name: 'Calder', maxBerths: 2, patience: 'PT2M', pilots: ['Ada', 'Bo'] }), settings: { 'harbour.patience': '2m' } },
      { ...asks('A machine can overrule the file', ['GET /harbour', { has: { maxBerths: 5 } }]), settings: { HARBOUR_MAXBERTHS: '5' }, given: 'The server has a variable `HARBOUR_MAXBERTHS`. In capitals and without the `-`, it means the same setting.' },
      refuses('Zero berths: the app doesn’t start', { 'harbour.max-berths': '0' }, /max-berths must be greater than 0/),
      refuses('A letter instead of a digit: neither', { 'harbour.max-berths': '1O' }, /max-berths/, { given: 'Somebody has typed `1O`, with the letter O.' }),
      refuses('Without a name: neither', { 'harbour.name': ' ' }, /name must not be blank/),
    ],
    hints: ['Above the record: `@Validated` and `@ConfigurationProperties("harbour")`.', 'The rules stand in front of the components, like in a request: `@NotBlank String name`, `@Positive int maxBerths`.', 'The usual value is a text, whatever the type: `@DefaultValue("30s") Duration patience`.'],
    takeaway: 'Let wrong settings fail loudly at the start. That’s the one moment when somebody is certainly watching.',
  },

  'spring-profiles': {
    mode: 'write',
    story: 'Somebody wanted to see what a storm warning looks like. So they started the app on their own laptop and pressed the button. Two seconds later, four thousand captains got a text message: “STORM! asdf test”.',
    learn: [
      'The same app runs in several places: on your laptop, on a server for trying things out, and in **production**, where the real people are. You always build it once, and never “a version for production”.',
      'What differs are the settings. With the profile `prod`, `application-prod.properties` is read as well, and wins over `application.properties`.',
      'You switch a profile on from outside: `SPRING_PROFILES_ACTIVE=prod` on the server, or `spring.profiles.active=prod`.',
      'Sometimes a whole class differs. A bean with `@Profile("prod")` only exists there, and one with `@Profile("!prod")` everywhere else.',
      'Make the **harmless** one the usual one. Whoever forgets the profile should write into a log, and not to four thousand captains.',
      'What’s set on the machine wins over all files. That’s where passwords belong: never into a file that goes to GitHub.',
    ],
    used: 'Netflix, banks, small web shops: they all have at least three places. A change goes to the test server first, and the very same file that worked there goes on to production. “It’s the same build” is what makes the test worth something.',
    example: `interface Printer {
  String print(String text);
}

@Component
@Profile("prod")
class RealPrinter implements Printer {
  public String print(String text) { return "10,000 posters: " + text; }
}

@Component
@Profile("!prod")
class PaperSavingPrinter implements Printer {
  public String print(String text) { return "Would have printed: " + text; }
}

@Component
class Office implements CommandLineRunner {
  private final Printer printer;

  Office(Printer printer) { this.printer = printer; }

  public void run(String... args) { System.out.println(printer.print("Harbour festival")); }
}`,
    visual: film('Three places, one app', ['place', 'profile', 'printer'], [
      { key: 'l', place: 'your laptop', profile: '–', printer: '?' },
      { key: 't', place: 'test server', profile: 'test', printer: '?' },
      { key: 'p', place: 'production', profile: 'prod', printer: '?' },
    ])
      .step([1], 'The app needs a `Printer`, and there are two. Which one is there depends on the place.')
      .step([6, 7], 'The real one only exists with the profile `prod`.', ({ rows }) => ({ rows: rows.map(r => (r.key === 'p' ? { ...r, printer: 'RealPrinter' } : r)), fresh: ['p'] }))
      .step([12, 13], 'On the test server, it’s the harmless one.', ({ rows }) => ({ rows: rows.map(r => (r.key === 't' ? { ...r, printer: 'PaperSavingPrinter' } : r)), fresh: ['t'] }))
      .step([12, 13], 'And on your laptop, too, where nobody has thought of a profile at all.', ({ rows }) => ({ rows: rows.map(r => (r.key === 'l' ? { ...r, printer: 'PaperSavingPrinter' } : r)), fresh: ['l'] }))
      .step([21, 23], 'The office doesn’t know any of this. It asks for a `Printer`, and prints.')
      .done(),
    task: 'There’s only a `TextMessenger`, and it writes to real people everywhere. Let it exist only with the profile `prod`. Everywhere else, a `NoteMessenger` answers `Not sent to Ada: Storm`. Then see to it that `TextMessenger` has the number of the harbour from the setting `harbour.phone`.',
    file: 'Messengers.java',
    starter: `@Component
class TextMessenger implements Messenger {
  private final String phone = "+44 20 7946 0000";

  public String send(String captain, String text) {
    return "Sent to " + captain + " from " + phone + ": " + text;
  }
}
`,
    solution: `@Component
@Profile("prod")
class TextMessenger implements Messenger {
  private final String phone;

  TextMessenger(@Value("\${harbour.phone}") String phone) {
    this.phone = phone;
  }

  public String send(String captain, String text) {
    return "Sent to " + captain + " from " + phone + ": " + text;
  }
}

@Component
@Profile("!prod")
class NoteMessenger implements Messenger {
  public String send(String captain, String text) {
    return "Not sent to " + captain + ": " + text;
  }
}
`,
    given: [file('Warnings.java', WARNINGS), file('application.properties', 'harbour.name=Calder\n'), file('application-prod.properties', '# Only read with the profile prod.\nharbour.phone=+44 20 7946 0018\n')],
    tests: [
      telling('Nobody has thought of a profile.', gives('On your laptop, nobody gets a message', 'POST /warnings?text=Storm', ['Not sent to Ada: Storm', 'Not sent to Bo: Storm'])),
      { ...gives('Neither do they from the test server', 'POST /warnings?text=Storm', ['Not sent to Ada: Storm', 'Not sent to Bo: Storm']), settings: { 'spring.profiles.active': 'test' } },
      { ...gives('In production, it’s for real', 'POST /warnings?text=Storm', ['Sent to Ada from +44 20 7946 0018: Storm', 'Sent to Bo from +44 20 7946 0018: Storm']), settings: { 'spring.profiles.active': 'prod' } },
      { ...gives('The machine has the last word', 'POST /warnings?text=Storm', ['Sent to Ada from +44 20 7946 0099: Storm', 'Sent to Bo from +44 20 7946 0099: Storm']), settings: { SPRING_PROFILES_ACTIVE: 'prod', HARBOUR_PHONE: '+44 20 7946 0099' } },
    ],
    hints: ['`@Profile("prod")` goes above `TextMessenger`, next to `@Component`.', 'The second class is the same with `@Profile("!prod")`. The `!` means “not”.', 'The number comes in through the constructor: `TextMessenger(@Value("${harbour.phone}") String phone)`.'],
    takeaway: 'Build once, and let the place decide the rest. The one that does no harm is the one that needs no profile.',
  },

  'spring-health': {
    mode: 'write',
    story: 'All lamps on the big board are green: the harbour app runs, and it has for 41 days. It has also not moved a single container since midnight. The crane’s controller has gone quiet, and nobody has asked the app how it feels.',
    learn: [
      '“The program is running” and “it works” aren’t the same. So apps have an address where you can ask: `/actuator/health`. It comes with **Actuator**, a part of Spring Boot.',
      'It answers `200` and `UP`, or `503` and `DOWN`. Not people ask there, but machines, every few seconds.',
      'You add a part of your own with a `HealthIndicator`. A class called `CraneHealthIndicator` becomes the part `crane`. If one part is `DOWN`, all of it is.',
      'Machines ask two different questions. **Readiness**: can you work right now? If not, requests go to another copy for a while. **Liveness**: is there any hope for you? If not, you’re thrown away and started again.',
      'So a crane or a database never belongs to liveness: a restart doesn’t repair them. It only takes the last thing away that still worked.',
      'Say `down` with a reason, `withDetail("silentFor", 45)`, so that nobody has to guess at night. Outsiders shouldn’t see it: `show-details` is off until you allow it.',
    ],
    used: 'Kubernetes, AWS and every load balancer ask such an address about every ten seconds. During an update they start the new copy, wait for its `UP`, and only then send people there. That’s how websites change several times a day without a break.',
    example: `@Component
class FridgeHealthIndicator implements HealthIndicator {
  private final Fridge fridge;

  FridgeHealthIndicator(Fridge fridge) {
    this.fridge = fridge;
  }

  @Override
  public Health health() {
    int degrees = fridge.degrees();
    if (degrees > 8) {
      return Health.down().withDetail("degrees", degrees).build();
    }
    return Health.up().withDetail("degrees", degrees).build();
  }
}

@Component
class Fridge {
  int degrees() { return 5; }
}`,
    visual: travel(['the platform', '/actuator/health', 'the fridge'],
      [10, 0, 'How are you?', 'Every ten seconds, a machine asks the app.'],
      [11, 2, '5 degrees', 'The app doesn’t just say “fine”. It goes and looks.'],
      [15, 1, 'UP, degrees: 5', 'All parts are well, so all of it is.'],
      [15, 0, '200', 'The platform goes on sending people here.', { tone: 'good' }],
      [11, 2, '14 degrees', 'Later, somebody has left the door open.', { tone: 'bad' }],
      [[12, 13], 1, 'DOWN, degrees: 14', 'One part is down, and that takes all of it down. The reason stands next to it.', { tone: 'bad' }],
      [13, 0, '503', 'Now a lamp turns red, and somebody closes the door before the milk is sour.'],
    ),
    task: 'Write the part `crane`. If the crane has been silent for more than 30 seconds, it’s down. In both cases, `silentFor` says for how many seconds. If the crane throws an exception, that’s also a `down`, with the exception as its reason, and not a crash.',
    file: 'CraneHealthIndicator.java',
    starter: `@Component
class CraneHealthIndicator implements HealthIndicator {
  private final Crane crane;

  CraneHealthIndicator(Crane crane) {
    this.crane = crane;
  }

  @Override
  public Health health() {
    return Health.up().build();
  }
}
`,
    solution: `@Component
class CraneHealthIndicator implements HealthIndicator {
  private final Crane crane;

  CraneHealthIndicator(Crane crane) {
    this.crane = crane;
  }

  @Override
  public Health health() {
    try {
      int seconds = crane.silentFor();
      Health.Builder health = seconds > 30 ? Health.down() : Health.up();
      return health.withDetail("silentFor", seconds).build();
    } catch (RuntimeException e) {
      return Health.down(e).build();
    }
  }
}
`,
    given: [file('Crane.java', CRANE), file('application.properties', '# Only in here, where nobody else can see it.\nmanagement.endpoint.health.show-details=always\n\n# Without a crane, this copy can’t work. But a restart wouldn’t help it.\nmanagement.endpoint.health.group.readiness.include=readinessState,crane\nmanagement.endpoint.health.group.liveness.include=livenessState\n')],
    tests: [
      asks('A crane that talks is healthy', ['GET /actuator/health', { has: { status: 'UP', components: { crane: { status: 'UP', details: { silentFor: 2 } } } } }]),
      asks('After 45 silent seconds, it’s down', ['POST /crane/silent/45'], ['GET /actuator/health', { status: 503, has: { status: 'DOWN', components: { crane: { status: 'DOWN', details: { silentFor: 45 } } } } }]),
      asks('30 seconds are still fine, 31 aren’t', ['POST /crane/silent/30'], ['GET /actuator/health', {}], ['POST /crane/silent/31'], ['GET /actuator/health', { status: 503 }]),
      asks('This copy gets no more work, but isn’t restarted', ['POST /crane/silent/45'], ['GET /actuator/health/readiness', { status: 503 }], ['GET /actuator/health/liveness', { status: 200 }]),
      asks('When the crane comes back, everything is well again', ['POST /crane/silent/45'], ['GET /actuator/health', { status: 503 }], ['POST /crane/silent/1'], ['GET /actuator/health', { has: { status: 'UP' } }]),
      telling('Somebody has cut the cable. Now `silentFor()` throws an exception.', asks('A cut cable is a down, not a crash', ['POST /crane/cut'], ['GET /actuator/health', { status: 503, has: { components: { crane: { status: 'DOWN', details: { error: 'java.lang.IllegalStateException: No connection to the crane' } } } } }])),
    ],
    hints: ['Ask first: `int seconds = crane.silentFor();`. Then `Health.down()` or `Health.up()`, each with `.withDetail("silentFor", seconds).build()`.', 'Around all of it goes a `try`, with `catch (RuntimeException e)`.', '`Health.down(e).build()` writes the exception into the details, under the name `error`.'],
    takeaway: 'Not ready means: give me a break. Not alive means: throw me away. Never mix them up, or your platform will do the wrong thing, very quickly and very thoroughly.',
  },

  'spring-metrics': {
    mode: 'write',
    story: '“The harbour is slow today,” says somebody at the coffee machine. “It’s always like this in autumn,” says somebody else. Is it slower than last week? By how much? Since when? Nobody knows. In the log, there are 90,000 lines about single ships.',
    learn: [
      'A log tells you about **one** ship. **Metrics** are numbers about all of them: how many, how long, how full.',
      'Ask for the `MeterRegistry` in a constructor. `registry.counter("ships").increment()` counts, and a counter only ever goes up.',
      '`registry.timer("unloading").record(duration)` counts as well, and adds up the time. From two readings, somebody can work out later how long it took on average in between.',
      'With **labels**, one number becomes several: `registry.counter("ships", "kind", "ferry")`. Now you can compare ferries with tugs.',
      'Each value of a label is a number of its own, and stays in the memory for ever. So: kinds, never names, numbers of customers or whole addresses. A million customers would be a million counters.',
      'A program like **Prometheus** picks the numbers up every 15 seconds at `/actuator/prometheus`, keeps them, and draws the curves. You’ll build one yourself at the end of this module.',
    ],
    used: 'Prometheus was made at SoundCloud after the model of Google’s own. Today, most companies with servers have a wall with such curves. An alarm at night is hardly ever “a line in the log”, but almost always “this number has been too high for five minutes”.',
    example: `@Service
class Kiosk {
  private final MeterRegistry registry;

  Kiosk(MeterRegistry registry) {
    this.registry = registry;
  }

  void sell(String size) {
    String label = List.of("small", "large").contains(size) ? size : "other";
    registry.counter("coffees", "size", label).increment();
  }

  void brewed(Duration time) {
    registry.timer("brewing").record(time);
  }
}

@Component
class Morning implements CommandLineRunner {
  Morning(Kiosk kiosk, MeterRegistry registry) {
    List.of("small", "large", "small", "bucket").forEach(kiosk::sell);
    kiosk.brewed(Duration.ofSeconds(20));
    kiosk.brewed(Duration.ofSeconds(40));
    System.out.println("small: " + registry.get("coffees").tag("size", "small").counter().count());
    System.out.println("on average: " + registry.get("brewing").timer().mean(TimeUnit.SECONDS) + " s");
  }

  public void run(String... args) {}
}`,
    visual: film('What the registry remembers', ['name', 'label', 'value'], [])
      .step([11], 'Somebody buys a small coffee. There’s no such counter yet, so it’s made.', { rows: [{ key: 's', name: 'coffees', label: 'size="small"', value: '1' }], fresh: ['s'] })
      .step([11], 'A large one. That’s a number of its own.', ({ rows }) => ({ rows: [...rows, { key: 'l', name: 'coffees', label: 'size="large"', value: '1' }], fresh: ['l'] }))
      .step([11], 'Another small one: the same counter goes up.', ({ rows }) => ({ rows: rows.map(r => (r.key === 's' ? { ...r, value: '2' } : r)), fresh: ['s'] }))
      .step([10], 'Somebody wants a bucket. We don’t make a counter for each idea that people have.', ({ rows }) => ({ rows: [...rows, { key: 'o', name: 'coffees', label: 'size="other"', value: '1' }], fresh: ['o'] }))
      .step([15], 'A timer remembers two things: how often, and how long altogether.', ({ rows }) => ({ rows: [...rows, { key: 't', name: 'brewing', label: '', value: '2 times, 60 s' }], fresh: ['t'] }))
      .step([26], '60 seconds for 2 is 30 each. It never needed a list of all coffees.')
      .done(),
    task: 'Finish `HarbourOffice`. `arrived` counts `ships`, with the label `kind`. Only `ferry`, `tug` and `cargo` are kinds, and everything else is `other`. The name of the ship goes into the log, and into no label. `unloaded` records the time in the timer `unloading`.',
    file: 'HarbourOffice.java',
    starter: `@Service
class HarbourOffice {
  private static final Logger log = LoggerFactory.getLogger(HarbourOffice.class);

  void arrived(String kind, String name) {
    log.info("{} has arrived", name);
  }

  void unloaded(Duration time) {

  }
}
`,
    solution: `@Service
class HarbourOffice {
  private static final Logger log = LoggerFactory.getLogger(HarbourOffice.class);
  private static final Set<String> KINDS = Set.of("ferry", "tug", "cargo");

  private final MeterRegistry registry;

  HarbourOffice(MeterRegistry registry) {
    this.registry = registry;
  }

  void arrived(String kind, String name) {
    log.info("{} has arrived", name);
    registry.counter("ships", "kind", KINDS.contains(kind) ? kind : "other").increment();
  }

  void unloaded(Duration time) {
    registry.timer("unloading").record(time);
  }
}
`,
    given: [file('ArrivalController.java', ARRIVALS), NUMBERS],
    tests: [
      asks('Ships are counted by their kind', arrives('ferry', 'Swan'), arrives('tug', 'Tern'), arrives('ferry', 'Heron'), [PAGE, shows('ships_total{kind="ferry"}', 2)], [PAGE, shows('ships_total{kind="tug"}', 1)]),
      asks('A kind that nobody knows is another one', arrives('submarine', 'Pike'), arrives('hovercraft', 'Duck'), [PAGE, shows('ships_total{kind="other"}', 2)]),
      telling('200 ships arrive. There may be four numbers for them, and not 200.', asks('Names don’t become numbers', ...Array.from({ length: 200 }, (_, i) => arrives(['ferry', 'tug', 'cargo', `raft${i}`][i % 4], `Ship${i}`)), [PAGE, { that: ({ body }) => { const n = String(body).split('\n').filter(l => /^ships_total/.test(l)).length; return n === 4 ? null : `After 200 ships there should be 4 numbers, one for each kind, but there are ${n}` } }])),
      asks('Unloading is counted and timed', ['POST /unloaded?minutes=2'], ['POST /unloaded?minutes=4'], [PAGE, shows('unloading_seconds_count', 2)], [PAGE, shows('unloading_seconds_sum', 360)]),
    ],
    hints: ['`HarbourOffice` needs a constructor that asks for a `MeterRegistry`, and a field for it.', 'Count with `registry.counter("ships", "kind", label).increment()`. The label comes first in two parts: its name, and its value.', 'For the label: `Set.of("ferry", "tug", "cargo").contains(kind) ? kind : "other"`. And the time: `registry.timer("unloading").record(time)`.'],
    takeaway: 'Logs for one, numbers for all. And a label is a drawer: have few of them, and know them all by name.',
  },

  'spring-container': {
    mode: 'write',
    story: '“It works on my machine.” On the new server, it doesn’t: there’s another Java. On the next one, there’s none. So somebody has packed the app, with everything it needs, into one box. It works! The box weighs 950 MB, holds the source code and a password, and takes two minutes to pack each time.',
    learn: [
      'A **container** is a box with your app and all it needs, down to the right Java. It runs the same way everywhere. How it’s packed stands in a `Dockerfile`.',
      'Each line makes a **layer** on top of the last one. Docker keeps them. If a line and its files haven’t changed, it’s taken from the shelf, but from the first change on, everything below is made again.',
      'So what rarely changes comes first: copy `pom.xml` alone, fetch the libraries, and only then copy your code.',
      'With several `FROM`, you use one box for building and a small one for running. `COPY --from=build` takes only the finished jar along. Maven and your code stay behind.',
      'Don’t run as root. If somebody breaks into your app, they’d be the master of the whole box. `RUN useradd …`, then `USER …`.',
      'End with a list: `ENTRYPOINT ["java", "-jar", "app.jar"]`. Without the brackets, a shell starts your app and keeps the signal to stop for itself. Ten seconds later, everything is killed, in the middle of a booking.',
      'Java only takes a quarter of the memory by itself. In a box of its own, `-XX:MaxRAMPercentage=75` is a good beginning.',
    ],
    used: 'Almost everything on the web runs like this today. The image that was tested is the one that’s started in production, on one machine or on a thousand. Spring Boot can even make one without a Dockerfile, with `mvn spring-boot:build-image`.',
    example: `# In this box, the app is built.
FROM maven:3.9-eclipse-temurin-21 AS bakery
WORKDIR /dough
COPY pom.xml .
COPY src src
RUN mvn -B package

# And in this one, it runs.
FROM eclipse-temurin:21-jre
COPY --from=bakery /dough/target/app.jar /shop/app.jar
CMD ["java", "-jar", "/shop/app.jar"]`,
    visual: film('Two boxes', ['inside', 'bakery', 'shop'], [
      { key: 'b', inside: 'Java and tools', bakery: '814 MB', shop: '–' },
    ])
      .step([2], 'The first box has Java, Maven, and all the tools. It’s big, and that doesn’t matter.')
      .step([4, 5], 'Your code goes in.', ({ rows }) => ({ rows: [...rows, { key: 'c', inside: 'your code', bakery: 'yes', shop: '–' }], fresh: ['c'] }))
      .step([6], 'Maven fetches the libraries and makes one jar out of everything.', ({ rows }) => ({ rows: [...rows, { key: 'l', inside: 'libraries', bakery: '110 MB', shop: '–' }, { key: 'j', inside: 'app.jar', bakery: '26 MB', shop: '–' }], fresh: ['l', 'j'] }))
      .step([9], 'A new box, with nothing but Java for running. No Maven, and no compiler.', ({ rows }) => ({ rows: rows.map(r => ({ ...r, shop: r.key === 'b' ? '462 MB' : 'no' })), fresh: ['b'] }))
      .step([10], 'Only the jar moves over.', ({ rows }) => ({ rows: rows.map(r => (r.key === 'j' ? { ...r, shop: '26 MB' } : r)), fresh: ['j'] }))
      .step([11], 'This is the box you ship: 488 MB, and none of your code in it.')
      .done(),
    task: 'Repair this `Dockerfile`. The box to ship has less than 600 MB, and neither Maven nor your code in it. A change in a class doesn’t fetch all libraries again. The app runs as somebody called `harbour`, uses 75 % of the memory, and hears when it should stop.',
    file: 'Dockerfile',
    starter: NAIVE,
    solution: GOOD,
    tests: [
      image('The box is built, and the app starts', 'From this folder: `pom.xml`, `src`, `README.md`, and a file `.env` with a password.', ({ docker }) => { docker.build().run() }),
      image('It’s small, and only has what the app needs', 'What’s in the last box, after everything is built.', ({ docker, assert }) => {
        const box = docker.build()
        assert.ok(box.size < 600, `The image has ${box.size} MB. Begin the last stage with a small one: FROM eclipse-temurin:21-jre`)
        assert.ok(!box.has('mvn'), 'Maven is still in there')
        assert.ok(!box.finds('src'), 'Your source code is still in there')
      }),
      image('No secrets in the box', 'Whoever gets the image can look into every layer of it.', ({ docker, assert }) => { assert.ok(!docker.build().finds('.env'), 'There’s the file .env with the password. COPY . . takes everything along') }),
      image('A small change is quick', 'Somebody changes one class, and builds again.', ({ docker, assert }) => {
        docker.build()
        const { seconds, again } = docker.change('src/main/java/App.java')
        assert.ok(seconds < 60, `One changed class takes ${seconds} seconds, because all libraries are fetched again. This starts at “${again[0].text}”`)
      }),
      image('It doesn’t run as root', 'Who is it that runs the app?', ({ docker, assert }) => { assert.equal(docker.build().run().user, 'harbour', 'the user in the box') }),
      image('It uses its memory', 'The box may use 1000 MB.', ({ docker, assert }) => { assert.equal(docker.build().run({ memory: 1000 }).heap, 750, 'the heap in MB') }),
      image('It hears when it should stop', '`docker stop`: first a polite signal, and after ten seconds the end.', ({ docker, assert }) => { assert.ok(docker.build().run().stop().finished, 'The app never heard the signal, because a shell stands in front of it. After 10 seconds, it was killed. Start it with a list: ENTRYPOINT ["java", …]') }),
    ],
    hints: ['Two stages: `FROM maven:3.9-eclipse-temurin-21 AS build` for building, and `FROM eclipse-temurin:21-jre` for the box you ship. In between: `COPY --from=build /build/target/app.jar .`.', 'In the first one, `COPY pom.xml .` and `RUN mvn -B dependency:go-offline` come before `COPY src src` and `RUN mvn -B package`.', 'The end is `RUN useradd --system harbour`, `USER harbour` and `ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]`.'],
    takeaway: 'A good box is boring: small, the same everywhere, nobody important inside, and it goes when it’s asked to.',
  },

  'spring-fault-restart': {
    mode: 'incident',
    home: 'harbour',
    story: 'From two to three at night, the server of the coast guard is away. They told everybody weeks ago, and nobody was worried: without storm warnings, ships can moor just the same. It’s ten to three. No ship can moor. All three copies of your app have been restarted twelve times each, and they still are.',
    log: `$ kubectl get pods
NAME        READY   STATUS             RESTARTS       AGE
harbour-1   0/1     CrashLoopBackOff   12 (3m ago)    9d
harbour-2   0/1     CrashLoopBackOff   12 (2m ago)    9d
harbour-3   0/1     Running            12 (34s ago)   9d

$ kubectl describe pod harbour-3
Events:
  Type     Reason     Age                 From     Message
  Normal   Started    34s (x13 over 49m)  kubelet  Started container harbour
  Warning  Unhealthy  4s (x39 over 49m)   kubelet  Liveness probe failed: HTTP probe failed with statuscode: 503
  Normal   Killing    4s (x13 over 49m)   kubelet  Container harbour failed liveness probe, will be restarted
  Warning  BackOff    2m (x160 over 45m)  kubelet  Back-off restarting failed container harbour

$ kubectl logs harbour-3 --previous
02:44:12  INFO 1 --- [main] HarbourApplication : Started HarbourApplication in 4.1 seconds
02:44:42  INFO 1 --- [ionShutdownHook] GracefulShutdown : Commencing graceful shutdown.

$ curl -s http://harbour-3:8080/actuator/health/liveness
livenessState  UP
dispatcher     UP
coastguard     DOWN  "503, maintenance until 03:00"
status         DOWN`,
    alarm: [['POST /coastguard/off'], ['GET /actuator/health/liveness']],
    find: {
      ask: 'Nothing is wrong with the app itself, and yet the platform throws it away. Click the line that shows **why**.',
      line: 22,
      leads: 6,
      right: 'Yes. Somebody else’s server is away, and that counts as “our app has no hope any more”. So the platform does what it’s told, and restarts it. That doesn’t bring the coast guard back.',
      wrong: {
        '2-5': 'That’s the damage: three copies, and each was restarted twelve times. `CrashLoopBackOff` means that the platform waits longer and longer before the next try. But why did it begin?',
        10: 'It has started 13 times. Starting isn’t the problem.',
        11: 'Close! The platform asked “is there any hope for you?”, and the app said no. Which part of it said so? Further down, somebody has looked.',
        12: 'That’s the platform doing its job. It throws away what doesn’t want to live. Who told it so?',
        13: 'This is why it takes so long: after each restart, it waits longer, up to five minutes.',
        '16-17': 'The app started without a problem, and 30 seconds later it was asked to stop. There’s no exception. So it didn’t crash: it was killed.',
        '20-21': 'These two are parts of our own app, and they’re well. Look one line further.',
        23: 'All of it is down as soon as one part is. Which one?',
      },
      otherwise: 'The platform only does what the liveness address tells it. At the end of the log, somebody has asked that address.',
    },
    learn: [
      '**Liveness** asks: would a restart help you? The coast guard doesn’t come back because you restart the harbour.',
      'All copies ask the same coast guard. So all of them are down in the same second, and all of them are restarted together. A small outage somewhere else has become a big one of yours.',
      'And it won’t be over at three, when the coast guard is back. After each restart, the platform waits longer: 10 seconds, 20, 40, up to five minutes. That’s `CrashLoopBackOff`.',
      'Only what’s stuck **inside** your app belongs to liveness: a thread that hangs, a state that can never be right again. There, a restart really is the cure.',
      'What about readiness? If you can’t do anything without the other one, then it belongs there. The harbour can still give berths away without storm warnings, so it’s ready.',
      'You still want to know about it. The large `/actuator/health` shows all parts, and that’s where the people look, and the lamps.',
    ],
    errors: [
      { name: 'Liveness probe failed', says: 'Liveness probe failed: HTTP probe failed with statuscode: 503', means: 'The platform asked the app whether it’s still alive, and it said no, or didn’t answer in time. After a few times, it’s restarted.', fix: 'Open `/actuator/health/liveness` yourself, and see which part is `DOWN`. Only things that a restart repairs may be in there.' },
      { name: 'CrashLoopBackOff', says: 'Back-off restarting failed container', means: 'The app has ended again and again, so the platform waits longer before each new try. It isn’t the reason, only the result.', fix: 'Look at the log of the one before: `kubectl logs … --previous`. An exception at the start? A probe that failed? Or was it killed (137)?' },
      { name: 'OOMKilled', says: 'Last State: Terminated, Reason: OOMKilled, Exit Code: 137', means: 'The container used more memory than it may have, and the system killed it. Java could write nothing into the log any more.', fix: 'The heap isn’t everything: threads and classes need memory, too. With `-XX:MaxRAMPercentage=75`, a quarter stays free for them. If it grows for days, look for a leak.' },
      { name: 'Failed to bind properties', says: 'Failed to bind properties under \'harbour.max-berths\' to int: Value: "1O", Origin: class path resource [application.properties]', means: 'A setting has a value that doesn’t fit its type. It says which one, what stands there, and in which file.', fix: 'Correct the value. If the file looks right, something overrules it: a variable on the server, or a profile.' },
      { name: 'PortInUseException', says: 'Web server failed to start. Port 8080 was already in use.', means: 'Another program already has this port. Often it’s your own app, which is still running from before.', fix: 'Stop the other one, or take another port with `server.port=8081`.' },
    ],
    task: 'Repair the settings. If the coast guard is away, no copy may be thrown away, and ships still get their berth. If our own dispatcher is stuck, a restart helps, so that part stays. On the large health page, people must still see that the coast guard is missing.',
    file: 'application.properties',
    starter: `harbour.name=Calder

management.endpoint.health.show-details=always

# Is there any hope for this copy? If not, it's started again.
management.endpoint.health.group.liveness.include=livenessState,dispatcher,coastguard

# Can it work right now? If not, others get the requests.
management.endpoint.health.group.readiness.include=readinessState
`,
    solution: `harbour.name=Calder

management.endpoint.health.show-details=always

# Is there any hope for this copy? If not, it's started again.
management.endpoint.health.group.liveness.include=livenessState,dispatcher

# Can it work right now? If not, others get the requests.
management.endpoint.health.group.readiness.include=readinessState
`,
    given: [file('Harbour.java', COASTGUARD)],
    tests: [
      asks('Without the coast guard, nobody is thrown away', ['POST /coastguard/off'], ['GET /actuator/health/liveness', { status: 200 }]),
      asks('Ships still get their berth', ['POST /coastguard/off'], ['GET /actuator/health/readiness', { status: 200 }], ['POST /berths?ship=Swan', { body: 'Swan moors at berth 4' }]),
      asks('People can still see who is missing', ['POST /coastguard/off'], ['GET /actuator/health', { status: 503, has: { status: 'DOWN', components: { coastguard: { status: 'DOWN' } } } }]),
      asks('A stuck dispatcher is still a reason to restart', ['POST /dispatcher/stuck'], ['GET /actuator/health/liveness', { status: 503, has: { components: { dispatcher: { status: 'DOWN' } } } }]),
      status('When all is well, all is well', 'GET /actuator/health/liveness', 200),
    ],
    hints: ['The platform asks `/actuator/health/liveness`. Which of the three parts in there isn’t inside our app?', 'You don’t have to change any Java. It’s one line in the settings.', 'The line becomes `management.endpoint.health.group.liveness.include=livenessState,dispatcher`.'],
    takeaway: 'A restart is medicine for one illness only: being stuck. Given to healthy apps, it’s poison.',
    after: {
      first: 'Is it the app, or something around it? If there’s no exception in the log, and all copies went down in the same minute, look outside first.',
      never: 'In liveness, there’s only what a restart can cure. Try it out once a year on purpose: switch off everything your app needs, one after the other, and watch what the platform does.',
    },
  },
}

export default { lessons }
