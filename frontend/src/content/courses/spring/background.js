// Module 12: fast, and in the background. Answers that are remembered and forgotten in time, several
// questions at once, work that nobody waits for, timetables, second tries, and a night on which nothing moves.
import { asks, telling } from '../../checks.js'
import { film, travel } from '../../film.js'
import build from './carousel/build.js'
import test from './background-test.js'
import { file, logged } from './parts.js'

/** The answer must be there in time. A real server needs a little longer than ours, so there’s some room. */
const within = ms => reply => (reply.ms <= ms ? null : `The answer took ${(reply.ms / 1000).toFixed(1)} s. It should be there after ${ms / 1000} s at the latest.`)

/** The others are slow, and that’s the point. */
const PAUSE = file('Pause.java', `/** Waits, as if somebody far away had to think. */
class Pause {
  static void millis(long ms) {
    try {
      Thread.sleep(ms);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("Interrupted", e);
    }
  }
}
`)

const lessons = {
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
    used: 'The front page of a newspaper is put together once a minute, and not once for each of its million readers. Whenever a site is surprisingly fast, somebody has worked out the answer before you came.',
  },

  'spring-cache-old': {
    mode: 'write',
    story: 'Flight 12 leaves from gate 7 today. The tower has moved it ten minutes ago. But the board in the hall has such a good memory that it still says gate 3. Forty people are waiting there, and they’re surprised how quiet it is.',
    learn: [
      'A cache is a copy, and copies grow old. There are two ways out, and you need both: throw an answer away when you **know** about a change, and let it **expire** for all the changes that nobody tells you about.',
      '`@CacheEvict(value = "gates", key = "#flight")` throws away one answer, and all others stay. `#flight` is the parameter with that name.',
      'What Spring takes by itself is a simple map. It never forgets anything, and it grows until the memory is full. **Caffeine** is made for this: `expireAfterWrite(Duration.ofSeconds(30))` says how old an answer may be, and `maximumSize(500)` how many there may be.',
      '`unless = "#result == null"` doesn’t remember that there was **nothing**. Otherwise a flight that’s added a second later stays unknown.',
    ],
    example: `@Configuration
@EnableCaching
class CacheConfig {
  @Bean
  CacheManager caches() {
    CaffeineCacheManager caches = new CaffeineCacheManager();
    caches.setCaffeine(Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(60)).maximumSize(100));
    return caches;
  }
}

@RestController
class Kiosk {
  private int asked = 0;

  @Cacheable(value = "rates", key = "#money")
  @GetMapping("/rates/{money}")
  public String rate(@PathVariable String money) {
    asked++;
    return money + " costs 1.08, asked " + asked + " times";
  }

  @CacheEvict(value = "rates", key = "#money")
  @PostMapping("/rates/{money}")
  public void changed(@PathVariable String money) {}
}

// GET /rates/USD
// GET /rates/USD
// WAIT 61s
// GET /rates/USD`,
    visual: film('The cache “rates”', ['key', 'answer', 'age'], [])
      .step([17, 18, 19], 'The first one asks for USD. Nothing is remembered, so the method runs.', { rows: [{ key: 'USD', answer: '1.08', age: '0 s' }], fresh: ['USD'] })
      .step([16], 'Half a minute later, the answer comes out of the cache. It’s 30 seconds old, and that’s fine for us.', ({ rows }) => ({ rows: rows.map(r => ({ ...r, age: '30 s' })) }))
      .step([7], 'After 60 seconds it’s gone, whether anything has changed or not. The next one asks again.', ({ rows }) => ({ rows, off: ['USD'] }))
      .step([18, 19], 'Now there are two answers in there, each with its own age.', { rows: [{ key: 'USD', answer: '1.09', age: '0 s' }, { key: 'GBP', answer: '0.85', age: '20 s' }], fresh: ['USD'] })
      .step([23, 25], 'If we hear about a change, we don’t wait. Only the answer for USD is thrown away, and GBP stays.', ({ rows }) => ({ rows, off: ['USD'] }))
      .done(),
    task: 'Give the board a memory that forgets in time. After `move`, the new gate must be on the board at once, and the other flights stay remembered. If the tower changes something without telling you, it may take 30 seconds. Remember at most 500 flights, and never remember that a flight is unknown.',
    starter: `@Configuration
@EnableCaching
class CacheConfig {
}

@Service
class GateService {
  private final Tower tower;

  GateService(Tower tower) {
    this.tower = tower;
  }

  @Cacheable("gates")
  public Integer gateOf(String flight) {
    return tower.gateOf(flight);
  }

  public void move(String flight, int gate) {
    tower.move(flight, gate);
  }
}
`,
    solution: `@Configuration
@EnableCaching
class CacheConfig {
  @Bean
  CacheManager caches() {
    CaffeineCacheManager caches = new CaffeineCacheManager();
    caches.setCaffeine(Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).maximumSize(500));
    return caches;
  }
}

@Service
class GateService {
  private final Tower tower;

  GateService(Tower tower) {
    this.tower = tower;
  }

  @Cacheable(value = "gates", unless = "#result == null")
  public Integer gateOf(String flight) {
    return tower.gateOf(flight);
  }

  @CacheEvict(value = "gates", key = "#flight")
  public void move(String flight, int gate) {
    tower.move(flight, gate);
  }
}
`,
    given: [file('Tower.java', `/** Knows the gate of every flight, or null. It doesn't like to be asked twice. */
@Component
class Tower {
  private final Map<String, Integer> gates = new HashMap<>(Map.of("LF12", 3, "LF15", 4));
  private int asked = 0;

  Integer gateOf(String flight) {
    asked++;
    return gates.get(flight);
  }

  void move(String flight, int gate) { gates.put(flight, gate); }

  int asked() { return asked; }
}

@RestController
class BoardController {
  private final GateService gates;
  private final Tower tower;

  BoardController(GateService gates, Tower tower) {
    this.gates = gates;
    this.tower = tower;
  }

  @GetMapping("/gates/{flight}")
  ResponseEntity<Integer> gate(@PathVariable String flight) {
    return ResponseEntity.ofNullable(gates.gateOf(flight));
  }

  @PostMapping("/gates/{flight}")
  void move(@PathVariable String flight, @RequestParam int gate) { gates.move(flight, gate); }

  /** The tower changes something, and tells nobody. */
  @PostMapping("/tower/{flight}")
  void secretly(@PathVariable String flight, @RequestParam int gate) { tower.move(flight, gate); }

  @GetMapping("/tower/asked")
  int asked() { return tower.asked(); }

  /** A busy day: that many flights are looked up, one after the other. */
  @PostMapping("/busy/{flights}")
  void busy(@PathVariable int flights) {
    for (int i = 0; i < flights; i++) {
      tower.move("B" + i, 1);
      gates.gateOf("B" + i);
    }
  }
}
`)],
    tests: [
      asks('The tower is asked once', ['GET /gates/LF12', { body: 3 }], ['GET /gates/LF12', { body: 3 }], ['GET /tower/asked', { body: 1 }]),
      asks('A new gate is on the board at once', ['GET /gates/LF12', { body: 3 }], ['POST /gates/LF12?gate=7', {}], ['GET /gates/LF12', { body: 7 }]),
      telling('Only the flight that has moved is thrown away.', asks('The other flights stay remembered', ['GET /gates/LF12', { body: 3 }], ['GET /gates/LF15', { body: 4 }], ['POST /gates/LF12?gate=7', {}], ['GET /gates/LF15', { body: 4 }], ['GET /tower/asked', { body: 2 }])),
      { ...telling('The tower moves a flight, and tells nobody.', asks('A secret change arrives after half a minute', ['GET /gates/LF12', { body: 3 }], ['POST /tower/LF12?gate=9', {}], ['WAIT 20s'], ['GET /gates/LF12', { body: 3 }], ['WAIT 11s'], ['GET /gates/LF12', { body: 9 }])), hereOnly: true },
      asks('Nobody remembers that a flight is unknown', ['GET /gates/LF99', { status: 404 }], ['POST /tower/LF99?gate=2', {}], ['GET /gates/LF99', { body: 2 }]),
      { ...telling('On a busy day, 700 flights are looked up, and then the same 700 again. The cache can’t know more than 500 of them.', asks('It remembers 500 flights, and no more', ['POST /busy/700', {}], ['POST /busy/700', {}], ['GET /tower/asked', { that: r => (r.body >= 900 ? null : `The tower was only asked ${r.body} times, so the cache has kept more than 500 flights`) }])), hereOnly: true },
    ],
    hints: ['A `CacheManager` bean in `CacheConfig`: make a `CaffeineCacheManager`, and give it `Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).maximumSize(500)`.', 'Above `move`: `@CacheEvict(value = "gates", key = "#flight")`.', 'And nothing isn’t an answer worth keeping: `@Cacheable(value = "gates", unless = "#result == null")`.'],
    takeaway: 'Before you cache something, ask one question: how old may it be? If nobody can answer that, don’t cache it.',
    used: 'Every shop, every news site and every map lives on answers that are a few seconds old. The famous half joke: “There are two hard things in computer science: cache invalidation and naming things.” You’ve just done the first one.',
  },

  'spring-parallel': {
    mode: 'write',
    story: 'The app for travellers shows three things about your flight: the gate, the weather over there, and how long the line at security is. Each answer takes a third of a second. Together, that’s a second of looking at nothing. And yesterday, the weather office was away, and so was the whole page.',
    learn: [
      'Waiting isn’t work. While one answer is on its way, you can ask the next question already.',
      '`CompletableFuture.supplyAsync(() -> office.over("Oslo"), pool)` starts the work on another thread, and gives you a **promise** at once: the answer will be in there later. `join()` waits for it.',
      'Start all of them first, and only then `join()`. “Start, join, start, join” is as slow as before.',
      '`completeOnTimeout("unknown", 500, TimeUnit.MILLISECONDS)` puts something else in there if it takes too long, and `exceptionally(e -> "unknown")` if it goes wrong. That way, a small part can fail without the whole.',
      'Bring a pool of your own. Threads from `Executors.newVirtualThreadPerTaskExecutor()` cost nearly nothing while they wait.',
    ],
    example: `@RestController
class Breakfast {
  private final ExecutorService cooks = Executors.newVirtualThreadPerTaskExecutor();

  @GetMapping("/breakfast")
  String serve() {
    CompletableFuture<String> coffee = CompletableFuture.supplyAsync(() -> make("coffee", 200), cooks);
    CompletableFuture<String> eggs = CompletableFuture.supplyAsync(() -> make("eggs", 300), cooks)
        .completeOnTimeout("an apple", 250, TimeUnit.MILLISECONDS);
    return coffee.join() + " and " + eggs.join();
  }

  private String make(String what, int millis) {
    try {
      Thread.sleep(millis);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
    return what;
  }
}

// GET /breakfast`,
    visual: film('Who does what', ['time', 'you', 'coffee', 'eggs'], [])
      .step([7], 'Somebody else makes the coffee. You get a promise, and go on at once.', { rows: [{ key: 0, time: '0 ms', you: 'go on', coffee: 'begins', eggs: '' }], fresh: [0] })
      .step([8], 'The eggs begin in the same moment, not after the coffee.', { rows: [{ key: 0, time: '0 ms', you: 'go on', coffee: 'begins', eggs: 'begin' }], fresh: [0] })
      .step([10], 'Only now do you wait, first for the coffee.', ({ rows }) => ({ rows: [...rows, { key: 1, time: '200 ms', you: 'waiting', coffee: 'done', eggs: 'cooking' }], fresh: [1] }))
      .step([9], 'The eggs take too long. After 250 ms, there’s an apple in the promise.', ({ rows }) => ({ rows: [...rows, { key: 2, time: '250 ms', you: 'waiting', coffee: 'done', eggs: 'an apple' }], fresh: [2] }))
      .step([10], 'Breakfast after 250 ms. One after the other, it would have been 500.', ({ rows }) => ({ rows: rows.map(r => (r.key === 2 ? { ...r, you: 'eat' } : r)), hot: ['time'] }))
      .done(),
    task: 'Ask all three at the same time, so that the page is there after a third of a second. If the weather or the line at security goes wrong, or takes longer than half a second, say `unknown` for that one, and show the rest.',
    starter: `record FlightPage(int gate, String weather, String security) {}

@Service
class FlightPageService {
  private final Tower tower;
  private final WeatherOffice weather;
  private final Security security;

  FlightPageService(Tower tower, WeatherOffice weather, Security security) {
    this.tower = tower;
    this.weather = weather;
    this.security = security;
  }

  FlightPage page(String flight) {
    int gate = tower.gateOf(flight);
    String sky = weather.over("Oslo");
    String line = security.line();
    return new FlightPage(gate, sky, line);
  }
}
`,
    solution: `record FlightPage(int gate, String weather, String security) {}

@Service
class FlightPageService {
  private final ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor();
  private final Tower tower;
  private final WeatherOffice weather;
  private final Security security;

  FlightPageService(Tower tower, WeatherOffice weather, Security security) {
    this.tower = tower;
    this.weather = weather;
    this.security = security;
  }

  FlightPage page(String flight) {
    CompletableFuture<Integer> gate = CompletableFuture.supplyAsync(() -> tower.gateOf(flight), pool);
    CompletableFuture<String> sky = orUnknown(() -> weather.over("Oslo"));
    CompletableFuture<String> line = orUnknown(() -> security.line());
    return new FlightPage(gate.join(), sky.join(), line.join());
  }

  private CompletableFuture<String> orUnknown(Supplier<String> question) {
    return CompletableFuture.supplyAsync(question, pool)
        .completeOnTimeout("unknown", 500, TimeUnit.MILLISECONDS)
        .exceptionally(e -> "unknown");
  }
}
`,
    given: [file('Offices.java', `/** Three offices. Each needs 300 ms for an answer. */
@Component
class Tower {
  int gateOf(String flight) {
    Pause.millis(300);
    return 7;
  }
}

@Component
class WeatherOffice {
  private volatile boolean away = false;

  String over(String city) {
    Pause.millis(300);
    if (away) {
      throw new IllegalStateException("Nobody is at the weather office");
    }
    return "Sunny";
  }

  void goAway() { away = true; }
}

@Component
class Security {
  private volatile int millis = 300;

  String line() {
    Pause.millis(millis);
    return "10 minutes";
  }

  void beSlow() { millis = 3000; }
}

@RestController
class TravellerController {
  private final FlightPageService pages;
  private final WeatherOffice weather;
  private final Security security;

  TravellerController(FlightPageService pages, WeatherOffice weather, Security security) {
    this.pages = pages;
    this.weather = weather;
    this.security = security;
  }

  @GetMapping("/flights/{flight}")
  FlightPage page(@PathVariable String flight) { return pages.page(flight); }

  @PostMapping("/weather/away")
  void away() { weather.goAway(); }

  @PostMapping("/security/slow")
  void slow() { security.beSlow(); }
}
`), PAUSE],
    tests: [
      asks('All three answers are on the page', ['GET /flights/LF12', { body: { gate: 7, weather: 'Sunny', security: '10 minutes' } }]),
      telling('Each office needs 0.3 s. One after the other, that’s 0.9 s.', asks('They’re asked at the same time', ['GET /flights/LF12', { that: within(600) }])),
      asks('Without the weather, there’s still a page', ['POST /weather/away', {}], ['GET /flights/LF12', { body: { gate: 7, weather: 'unknown', security: '10 minutes' } }]),
      telling('Security needs 3 s today.', asks('Nobody waits for a slow office', ['POST /security/slow', {}], ['GET /flights/LF12', { body: { gate: 7, weather: 'Sunny', security: 'unknown' }, that: within(900) }])),
    ],
    hints: ['Make a pool first: `private final ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor();`. Then three times `CompletableFuture.supplyAsync(() -> …, pool)`, and only after that the three `join()`.', 'After `supplyAsync(…)` come `.completeOnTimeout("unknown", 500, TimeUnit.MILLISECONDS)` and `.exceptionally(e -> "unknown")`, for the weather and for security.', 'Both do the same, so give it a method: `private CompletableFuture<String> orUnknown(Supplier<String> question)`.'],
    takeaway: 'Ask everybody first, then wait for all of them together. And decide beforehand which answers you can live without.',
    used: 'Open any big shop: the price, the stars, “people also bought” and the delivery date come from different services, all asked at once. If “people also bought” is away, you’ll never notice.',
  },

  'spring-async': {
    mode: 'write',
    story: 'Bo is at the desk. Bo’s suitcase isn’t. The form is filled in, the button is pressed, and now a little wheel is turning, because the app is writing an e-mail to Reykjavik. That takes two seconds. If the mail server is away, Bo even sees an error, although the report was saved long ago.',
    learn: [
      'Ask yourself for each step: does the person need this result **now**? The number of the report, yes. The mail, no.',
      '`@Async` above a method: Spring runs it on another thread, and the caller goes on at once. It’s switched on with `@EnableAsync` on a `@Configuration` class.',
      'Like `@Transactional`, it only works through Spring: the method is called **from another class**. If you call it with `this`, it runs on the spot, and everybody waits.',
      'If something goes wrong in there, nobody is around any more to see the exception. So catch it yourself, and write down what happened in a place where somebody looks.',
      'Hand over the **id**, not the entity. The other thread fetches its own.',
    ],
    example: `@Configuration
@EnableAsync
class AsyncConfig {}

@Service
class Camera {
  @Async
  public void develop(int photo) throws InterruptedException {
    Thread.sleep(1500);
    System.out.println("Photo " + photo + " by " + Thread.currentThread().getName());
  }
}

@RestController
class PhotoController {
  private final Camera camera;

  PhotoController(Camera camera) {
    this.camera = camera;
  }

  @PostMapping("/photos/{photo}")
  String take(@PathVariable int photo) throws InterruptedException {
    camera.develop(photo);
    System.out.println("Smile!");
    return "Come back later";
  }
}

// POST /photos/1`,
    visual: travel(['request', 'take()', 'another thread'],
      [[22, 23], 0, 'photo 1', 'Somebody wants their photo taken.'],
      [24, 1, 'develop(1)', 'The controller calls the other class. Between them stands Spring, and sees `@Async`.'],
      [7, 2, 'develop(1)', 'Spring hands the work over to another thread, and comes back at once.'],
      [25, 1, 'Smile!', 'The controller goes on. It knows nothing about how the photo turns out.'],
      [26, 0, 'Come back later', 'The person has an answer after a few milliseconds.', { tone: 'good' }],
      [[9, 10], 2, 'Photo 1 by task-1', 'A second and a half later, the photo is ready. The request is long over.'],
    ),
    task: 'Let Bo go. `report` saves the report and gives back its number at once, and the mail is written in the background. When it’s out, the report says `sent`. If it goes wrong, it says `failed`, and the log has a line at `error` with the number of the report.',
    starter: `@Service
class LuggageService {
  private final ReportRepository reports;
  private final MailServer mails;

  LuggageService(ReportRepository reports, MailServer mails) {
    this.reports = reports;
    this.mails = mails;
  }

  public Long report(String owner, String colour) {
    Report report = reports.save(new Report(owner, colour));
    write(report.getId());
    return report.getId();
  }

  @Async
  public void write(Long id) {
    Report report = reports.findById(id).orElseThrow();
    mails.send(report.getOwner(), "We are looking for your " + report.getColour() + " suitcase");
    report.setMail("sent");
    reports.save(report);
  }
}
`,
    solution: `@Configuration
@EnableAsync
class AsyncConfig {}

@Service
class LuggageService {
  private final ReportRepository reports;
  private final Letters letters;

  LuggageService(ReportRepository reports, Letters letters) {
    this.reports = reports;
    this.letters = letters;
  }

  public Long report(String owner, String colour) {
    Report report = reports.save(new Report(owner, colour));
    letters.write(report.getId());
    return report.getId();
  }
}

@Service
class Letters {
  private static final Logger log = LoggerFactory.getLogger(Letters.class);

  private final ReportRepository reports;
  private final MailServer mails;

  Letters(ReportRepository reports, MailServer mails) {
    this.reports = reports;
    this.mails = mails;
  }

  @Async
  public void write(Long id) {
    Report report = reports.findById(id).orElseThrow();
    try {
      mails.send(report.getOwner(), "We are looking for your " + report.getColour() + " suitcase");
      report.setMail("sent");
    } catch (RuntimeException e) {
      log.error("Report {}: no mail", id, e);
      report.setMail("failed");
    }
    reports.save(report);
  }
}
`,
    given: [file('Report.java', `@Entity
class Report {
  @Id
  @GeneratedValue
  private Long id;
  private String owner;
  private String colour;
  private String mail = "waiting";

  protected Report() {}

  Report(String owner, String colour) {
    this.owner = owner;
    this.colour = colour;
  }

  Long getId() { return id; }
  String getOwner() { return owner; }
  String getColour() { return colour; }
  String getMail() { return mail; }
  void setMail(String mail) { this.mail = mail; }
}

interface ReportRepository extends JpaRepository<Report, Long> {}
`), file('MailServer.java', `/** Far away. A mail takes two seconds. */
@Component
class MailServer {
  private volatile boolean away = false;

  void send(String to, String text) {
    Pause.millis(2000);
    if (away) {
      throw new IllegalStateException("The mail server doesn't answer");
    }
  }

  void goAway() { away = true; }
}

@RestController
class LuggageController {
  private final LuggageService luggage;
  private final ReportRepository reports;
  private final MailServer mails;

  LuggageController(LuggageService luggage, ReportRepository reports, MailServer mails) {
    this.luggage = luggage;
    this.reports = reports;
    this.mails = mails;
  }

  @PostMapping("/reports")
  @ResponseStatus(HttpStatus.CREATED)
  Long report(@RequestParam String owner, @RequestParam String colour) { return luggage.report(owner, colour); }

  @GetMapping("/reports/{id}/mail")
  String mail(@PathVariable Long id) { return reports.findById(id).orElseThrow().getMail(); }

  @PostMapping("/mails/away")
  void away() { mails.goAway(); }
}
`), PAUSE],
    tests: [
      telling('A mail takes 2 s.', asks('Bo has a number at once', ['POST /reports?owner=Bo&colour=red', { status: 201, body: 1, that: within(1000) }], ['GET /reports/1/mail', { body: 'waiting' }])),
      asks('A little later, the mail is out', ['POST /reports?owner=Bo&colour=red', { status: 201 }], ['WAIT 2.5s'], ['GET /reports/1/mail', { body: 'sent' }]),
      telling('The mail server is away.', asks('A mail that fails isn’t Bo’s problem, but the report knows', ['POST /mails/away', {}], ['POST /reports?owner=Bo&colour=red', { status: 201, body: 1 }], ['WAIT 2.5s'], ['GET /reports/1/mail', { body: 'failed' }])),
      logged('And it’s in the log, with the number', [['POST /mails/away', {}], ['POST /reports?owner=Bo&colour=red', { status: 201 }], ['WAIT 2.5s']], logs => (logs.some(l => l.level === 'error' && /\b1\b/.test(l.text) && !/^Unexpected/.test(l.text)) ? null : 'The log should have a line at error with the number of the report, 1. For example: log.error("Report {}: no mail", id, e);')),
    ],
    hints: ['Two things are missing: `@Configuration @EnableAsync class AsyncConfig {}`, and `write` must be in another class. `this.write(…)` goes past Spring.', 'Make a `@Service class Letters` with the repository and the mail server, and move `write` there. `LuggageService` then asks for `Letters`.', 'In `write`: `try { mails.send(…); report.setMail("sent"); } catch (RuntimeException e) { log.error("Report {}: no mail", id, e); report.setMail("failed"); }`, and then save.'],
    takeaway: 'Only make people wait for what they need right now. And if nobody watches, the code has to write down itself how it went.',
    used: 'Confirmation mails, thumbnails, search indexes, statistics: all behind the scenes. One thing is missing here, though. If the server restarts in those two seconds, the mail is gone. In the project of this module, it won’t be.',
  },

  'spring-pool': {
    mode: 'write',
    story: 'Fog. All flights have been moved, and the desks print new labels for 4,000 suitcases. There are two printers. The app takes every order, says “of course!” and keeps it in its memory. At half past nine, the memory is full. When the app is back, 2,900 labels are gone, and nobody knows whose.',
    learn: [
      'What Spring Boot has ready for `@Async` is a pool with eight threads and a queue **without an end**. That sounds generous. It only ends when the memory does.',
      'Bring your own: a bean of the type `ThreadPoolTaskExecutor`. `setCorePoolSize(2)` is how many threads there always are, and `setQueueCapacity(5)` how many orders may wait.',
      '`setMaxPoolSize` surprises everybody once: more threads only come when the **queue is full**, not before.',
      'If all are busy and the queue is full, a new order is refused with a `TaskRejectedException`. That’s a good thing. “Not now, try again in 5 seconds” (503) is an honest answer, and “of course!” wasn’t.',
      'When the app stops, it throws away what’s waiting. `setWaitForTasksToCompleteOnShutdown(true)` and `setAwaitTerminationSeconds(30)` give it time to finish.',
    ],
    example: `@Configuration
@EnableAsync
class AsyncConfig {
  @Bean
  ThreadPoolTaskExecutor barbers() {
    ThreadPoolTaskExecutor pool = new ThreadPoolTaskExecutor();
    pool.setCorePoolSize(1);
    pool.setMaxPoolSize(1);
    pool.setQueueCapacity(2);
    pool.setThreadNamePrefix("barber-");
    return pool;
  }
}

@Service
class Salon {
  @Async("barbers")
  public void cut(String who) throws InterruptedException {
    Thread.sleep(1000);
    System.out.println(who + " looks great, says " + Thread.currentThread().getName());
  }
}

@RestController
class Door {
  private final Salon salon;

  Door(Salon salon) {
    this.salon = salon;
  }

  @PostMapping("/come/{who}")
  String come(@PathVariable String who) throws InterruptedException {
    try {
      salon.cut(who);
      return "Take a seat";
    } catch (TaskRejectedException e) {
      return "We are full, sorry";
    }
  }
}

// POST /come/Ada
// POST /come/Bo
// POST /come/Cy
// POST /come/Dee`,
    visual: travel(['the door', 'two chairs', 'barber-1'],
      [7, 2, 'Ada', 'One barber. Ada comes in, and is next at once.'],
      [9, 1, 'Bo', 'Bo takes the first chair.'],
      [9, 1, 'Bo, Cy', 'Cy takes the second one. More chairs there aren’t.'],
      [[37, 38], 0, 'Dee', 'Dee hears right at the door that it’s full. That’s better than an hour of waiting for nothing.', { tone: 'bad' }],
      [18, 2, 'Bo', 'Ada is done, and Bo gets up. Now there’s a free chair again.', { tone: 'good' }],
    ),
    task: 'Write the pool `printers`: two threads named `printer-…`, and at most five labels wait. When the app stops, it prints what’s waiting first, for at most 30 seconds. If a label is refused, the desk gets a 503 with the header `Retry-After: 5`.',
    starter: `@Configuration
@EnableAsync
class PrinterConfig {
}

@Service
class LabelService {
  private final LabelPrinter printer;

  LabelService(LabelPrinter printer) {
    this.printer = printer;
  }

  @Async
  public void print(int suitcase) {
    printer.print(suitcase);
  }
}

@RestController
class LabelController {
  private final LabelService labels;

  LabelController(LabelService labels) {
    this.labels = labels;
  }

  @PostMapping("/labels/{suitcase}")
  @ResponseStatus(HttpStatus.ACCEPTED)
  void print(@PathVariable int suitcase) {
    labels.print(suitcase);
  }
}
`,
    solution: `@Configuration
@EnableAsync
class PrinterConfig {
  @Bean
  ThreadPoolTaskExecutor printers() {
    ThreadPoolTaskExecutor pool = new ThreadPoolTaskExecutor();
    pool.setCorePoolSize(2);
    pool.setMaxPoolSize(2);
    pool.setQueueCapacity(5);
    pool.setThreadNamePrefix("printer-");
    pool.setWaitForTasksToCompleteOnShutdown(true);
    pool.setAwaitTerminationSeconds(30);
    return pool;
  }
}

@Service
class LabelService {
  private final LabelPrinter printer;

  LabelService(LabelPrinter printer) {
    this.printer = printer;
  }

  @Async("printers")
  public void print(int suitcase) {
    printer.print(suitcase);
  }
}

@RestController
class LabelController {
  private final LabelService labels;

  LabelController(LabelService labels) {
    this.labels = labels;
  }

  @PostMapping("/labels/{suitcase}")
  @ResponseStatus(HttpStatus.ACCEPTED)
  void print(@PathVariable int suitcase) {
    labels.print(suitcase);
  }

  @ExceptionHandler(TaskRejectedException.class)
  ResponseEntity<Void> full() {
    return ResponseEntity.status(503).header("Retry-After", "5").build();
  }
}
`,
    given: [file('LabelPrinter.java', `/** One label takes a second. */
@Component
class LabelPrinter {
  private static final Logger log = LoggerFactory.getLogger(LabelPrinter.class);

  private final List<String> printed = new CopyOnWriteArrayList<>();

  void print(int suitcase) {
    Pause.millis(1000);
    printed.add(suitcase + " by " + Thread.currentThread().getName());
    log.info("Label {} is printed", suitcase);
  }

  List<String> printed() { return printed; }
}

@RestController
class HallController {
  private final LabelPrinter printer;

  HallController(LabelPrinter printer) {
    this.printer = printer;
  }

  @GetMapping("/printed")
  List<String> printed() { return printer.printed().stream().sorted().toList(); }
}
`), PAUSE],
    tests: [
      telling('A label takes 1 s.', asks('Two labels at a time', ...[1, 2, 3, 4].map(n => [`POST /labels/${n}`, { status: 202 }]), ['WAIT 1.3s'], ['GET /printed', { body: ['1 by printer-1', '2 by printer-2'] }], ['WAIT 1s'], ['GET /printed', { that: r => (r.body.length === 4 ? null : `Four labels should be printed by now, but there are ${r.body.length}`) }])),
      telling('Two are being printed, and five may wait.', asks('The eighth label is refused, honestly', ...[1, 2, 3, 4, 5, 6, 7].map(n => [`POST /labels/${n}`, { status: 202 }]), ['POST /labels/8', { status: 503, that: r => (r.headers['retry-after'] === '5' ? null : 'The header Retry-After: 5 is missing') }])),
      asks('A little later, there’s room again', ...[1, 2, 3, 4, 5, 6, 7].map(n => [`POST /labels/${n}`, { status: 202 }]), ['POST /labels/8', { status: 503 }], ['WAIT 1.3s'], ['POST /labels/8', { status: 202 }]),
      { name: 'When the app stops, it prints what’s waiting', given: 'Four labels are ordered, and the app is stopped at once.', hereOnly: true, run: t => {
        for (const n of [1, 2, 3, 4]) t.request('POST', `/labels/${n}`)
        t.stop()
        const done = t.logs.filter(l => /is printed/.test(l.text)).length
        t.assert.equal(done, 4, 'the number of labels that were printed')
      } },
    ],
    hints: ['A method with `@Bean` in `PrinterConfig`: `ThreadPoolTaskExecutor printers()`. Set the core size and the largest size to 2, and the queue to 5.', 'Then `@Async("printers")` takes that pool. For the end: `setWaitForTasksToCompleteOnShutdown(true)` and `setAwaitTerminationSeconds(30)`.', 'In the controller, a method with `@ExceptionHandler(TaskRejectedException.class)` gives back `ResponseEntity.status(503).header("Retry-After", "5").build()`.'],
    takeaway: 'Every queue needs an end, and an answer for whoever comes after it. A queue without an end is only a slow way to fall over.',
    used: 'Netflix, Stripe and GitHub all say no: “too busy, come back in five seconds”. It’s called load shedding, and it’s the reason why they’re slow for a few people on a bad day instead of gone for everybody.',
  },

  'spring-happened': {
    mode: 'write',
    story: 'Storm. Flight 12 is cancelled, and 140 people get a bed in a hotel. The button is pressed twice, because the page was slow. The database says no to the second one, and rightly so: a flight can only be cancelled once. But the hotel had already been called. It’s a big hotel. Now it’s a big bill, too.',
    learn: [
      '`FlightService` cancels flights. Why does it know about hotels and mails at all? Let it only say **what has happened**, and let the others listen.',
      'An event is a small record. `events.publishEvent(new FlightCancelled("LF12", 140))` announces it, with the `ApplicationEventPublisher` that Spring gives you.',
      '`@EventListener` above a method hears it, at once and on the same thread. That’s an ordinary call in disguise: if a transaction is running, you’re in the middle of it, and nothing is certain yet.',
      '`@TransactionalEventListener` waits until everything is **saved for good**. If the transaction is rolled back, it hears nothing. That’s the right one for everything that you can’t take back: calls, mails, payments.',
      'If something goes wrong in there, it’s only in the log. The flight is still cancelled, and the other listeners still get their turn.',
    ],
    example: `record DoorBell(String who) {}

@RestController
class Door {
  private final ApplicationEventPublisher events;

  Door(ApplicationEventPublisher events) {
    this.events = events;
  }

  @PostMapping("/ring/{who}")
  String ring(@PathVariable String who) {
    events.publishEvent(new DoorBell(who));
    return "Ding dong";
  }
}

@Component
class Cat {
  @EventListener
  void hide(DoorBell bell) {
    System.out.println("The cat is gone");
  }
}

@Component
class Dog {
  @EventListener
  void bark(DoorBell bell) {
    System.out.println("Woof! It's " + bell.who());
  }
}

// POST /ring/Ada`,
    visual: travel(['FlightService', 'Spring', 'database', 'the hotel'],
      [13, 1, 'cancelled!', 'It says what has happened. Who wants to know that? It has no idea, and that’s fine.'],
      [[20, 21], 1, 'cancelled!', 'An `@EventListener` hears it at once. But the transaction is still running.'],
      [13, 2, 'commit', 'Now everything is to be saved for good. The database can still say no.'],
      [20, 1, 'saved', 'It said yes. Only now does Spring wake up everybody with `@TransactionalEventListener`.', { tone: 'good' }],
      [21, 3, '140 beds', 'The hotel is called, and it’s certain that the flight is really cancelled.', { tone: 'good' }],
    ),
    task: 'Take the hotel and the mails out of `FlightService`. It saves the cancellation and says `FlightCancelled`. The beds and the mails each get a listener of their own, which only acts once the cancellation is saved for good.',
    starter: `record FlightCancelled(String flight, int passengers) {}

@Service
class FlightService {
  private final CancellationRepository cancellations;
  private final Hotel hotel;
  private final Mails mails;

  FlightService(CancellationRepository cancellations, Hotel hotel, Mails mails) {
    this.cancellations = cancellations;
    this.hotel = hotel;
    this.mails = mails;
  }

  @Transactional
  public void cancel(String flight, int passengers) {
    cancellations.save(new Cancellation(flight));
    hotel.order(passengers);
    mails.send(flight + " is cancelled");
  }
}
`,
    solution: `record FlightCancelled(String flight, int passengers) {}

@Service
class FlightService {
  private final CancellationRepository cancellations;
  private final ApplicationEventPublisher events;

  FlightService(CancellationRepository cancellations, ApplicationEventPublisher events) {
    this.cancellations = cancellations;
    this.events = events;
  }

  @Transactional
  public void cancel(String flight, int passengers) {
    cancellations.save(new Cancellation(flight));
    events.publishEvent(new FlightCancelled(flight, passengers));
  }
}

@Component
class Beds {
  private final Hotel hotel;

  Beds(Hotel hotel) {
    this.hotel = hotel;
  }

  @TransactionalEventListener
  void order(FlightCancelled event) {
    hotel.order(event.passengers());
  }
}

@Component
class Letters {
  private final Mails mails;

  Letters(Mails mails) {
    this.mails = mails;
  }

  @TransactionalEventListener
  void send(FlightCancelled event) {
    mails.send(event.flight() + " is cancelled");
  }
}
`,
    given: [file('Cancellation.java', `/** A flight can only be cancelled once. The database sees to that. */
@Entity
class Cancellation {
  @Id
  @GeneratedValue
  private Long id;
  @Column(unique = true)
  private String flight;

  protected Cancellation() {}

  Cancellation(String flight) { this.flight = flight; }
}

interface CancellationRepository extends JpaRepository<Cancellation, Long> {}
`), file('Outside.java', `/** Whoever calls here gets a bill. */
@Component
class Hotel {
  private int beds = 0;
  private boolean away = false;

  void order(int people) {
    if (away) {
      throw new IllegalStateException("Nobody answers at the hotel");
    }
    beds += people;
  }

  int beds() { return beds; }
  void goAway() { away = true; }
}

@Component
class Mails {
  private final List<String> sent = new ArrayList<>();

  void send(String text) { sent.add(text); }

  List<String> sent() { return sent; }
}

@RestController
class FlightController {
  private final FlightService flights;
  private final CancellationRepository cancellations;
  private final Hotel hotel;
  private final Mails mails;

  FlightController(FlightService flights, CancellationRepository cancellations, Hotel hotel, Mails mails) {
    this.flights = flights;
    this.cancellations = cancellations;
    this.hotel = hotel;
    this.mails = mails;
  }

  @PostMapping("/cancel/{flight}")
  void cancel(@PathVariable String flight, @RequestParam int passengers) { flights.cancel(flight, passengers); }

  @GetMapping("/cancelled")
  long cancelled() { return cancellations.count(); }

  @GetMapping("/beds")
  int beds() { return hotel.beds(); }

  @GetMapping("/mails")
  List<String> mails() { return mails.sent(); }

  @PostMapping("/hotel/away")
  void away() { hotel.goAway(); }

  @ExceptionHandler(DataIntegrityViolationException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  void twice() {}
}
`)],
    rules: [{ test: /^(?![\s\S]*class FlightService \{(?:(?!\n\}\n)[\s\S])*\b(?:Hotel|Mails)\b)/, message: '`FlightService` still knows about the hotel or the mails. It should only say what has happened.' }],
    tests: [
      asks('A cancelled flight: beds and a mail', ['POST /cancel/LF12?passengers=140', {}], ['GET /beds', { body: 140 }], ['GET /mails', { body: ['LF12 is cancelled'] }]),
      telling('The button is pressed twice.', asks('The second one orders nothing', ['POST /cancel/LF12?passengers=140', {}], ['POST /cancel/LF12?passengers=140', { status: 409 }], ['GET /beds', { body: 140 }], ['GET /mails', { body: ['LF12 is cancelled'] }])),
      telling('Nobody answers at the hotel.', asks('The flight is cancelled all the same, and the mail goes out', ['POST /hotel/away', {}], ['POST /cancel/LF12?passengers=140', { status: 200 }], ['GET /cancelled', { body: 1 }], ['GET /mails', { body: ['LF12 is cancelled'] }])),
      asks('Another flight can still be cancelled', ['POST /cancel/LF12?passengers=140', {}], ['POST /cancel/LF12?passengers=140', { status: 409 }], ['POST /cancel/LF15?passengers=20', {}], ['GET /beds', { body: 160 }]),
    ],
    hints: ['`FlightService` asks for an `ApplicationEventPublisher` instead of the hotel and the mails. At the end of `cancel` comes `events.publishEvent(new FlightCancelled(flight, passengers));`.', 'Two new classes with `@Component`: one asks for the `Hotel`, the other for the `Mails`. Each has a method that takes a `FlightCancelled`.', 'Above both methods: `@TransactionalEventListener`. With `@EventListener`, the hotel would be called before the database has said yes.'],
    takeaway: 'Say what has happened, not who has to do what about it. And only act on it once it’s really true.',
    used: 'Somebody has paid: the stock goes down, the invoice is printed, the warehouse is told, the points are counted. Each of them is a listener. A new one is added without touching the till, and the till is the last thing that you want to break.',
  },

  'spring-timetable': {
    mode: 'write',
    story: 'Every morning, at six sharp, Bo gets up, starts the computer, and presses the button “send the crews their plan”. Bo has been doing that for eleven years. Bo would like to sleep in, just once.',
    learn: [
      '`@Scheduled` above a method: Spring calls it by itself, again and again. It’s switched on with `@EnableScheduling` on a `@Configuration` class.',
      '`fixedRate = 10_000` begins every ten seconds. `fixedDelay = 10_000` **rests** for ten seconds after each round. If a round can take a while, that’s mostly the better one.',
      'For times of the day, there’s `cron`, with six fields: second, minute, hour, day, month, weekday. `"0 30 7 * * MON-FRI"` is half past seven on weekdays.',
      'Six o’clock **where**? Servers often think in UTC. With `zone = "Europe/Oslo"`, it stays six o’clock over there, in summer and in winter.',
      '`fixedDelayString = "${belts.pause:10s}"` takes the pause from the settings, and ten seconds if there’s nothing in there.',
    ],
    example: `@Configuration
@EnableScheduling
class Timetable {}

@Component
class Lighthouse {
  @Scheduled(fixedRate = 2000)
  void blink() {
    System.out.println("Blink");
  }

  @Scheduled(cron = "0 0 6 * * *", zone = "Europe/Oslo")
  void morning() {
    System.out.println("It is six, and the lamp goes off");
  }
}

// WAIT 5s`,
    visual: film('Each round takes 3 seconds', ['time', 'fixedRate = 5s', 'fixedDelay = 5s'], [])
      .step([7], 'Both begin at once. A round takes three seconds.', { rows: [{ key: 0, time: '0 s', 'fixedRate = 5s': 'begins', 'fixedDelay = 5s': 'begins' }], fresh: [0] })
      .step([7], '`fixedRate` counts from the **beginning**. After five seconds, it begins again, with a rest of two.', ({ rows }) => ({ rows: [...rows, { key: 1, time: '5 s', 'fixedRate = 5s': 'begins', 'fixedDelay = 5s': 'rests' }], fresh: [1] }))
      .step([7], '`fixedDelay` counts from the **end**. Done after 3, a rest of 5, so it begins after 8.', ({ rows }) => ({ rows: [...rows, { key: 2, time: '8 s', 'fixedRate = 5s': 'done', 'fixedDelay = 5s': 'begins' }], fresh: [2] }))
      .step([7], 'If a round takes longer than the rate, `fixedRate` never rests at all. `fixedDelay` always does.', ({ rows }) => ({ rows: [...rows, { key: 3, time: '10 s', 'fixedRate = 5s': 'begins', 'fixedDelay = 5s': 'works' }], fresh: [3] }))
      .step([12], 'And `cron` doesn’t count at all. It looks at the clock, in the zone that you name.', ({ rows }) => ({ rows, hot: ['time'] }))
      .done(),
    task: 'Let Bo sleep in. The crews get their plan at six in the morning, from Monday to Friday, by the clock in Oslo. And somebody looks at the belts again and again, with a rest of ten seconds after each round, or whatever the setting `belts.pause` says.',
    starter: `@Component
class Jobs {
  private final Crews crews;
  private final Belts belts;

  Jobs(Crews crews, Belts belts) {
    this.crews = crews;
    this.belts = belts;
  }

  void sendPlan() {
    crews.sendPlan();
  }

  void lookAtBelts() {
    belts.look();
  }
}
`,
    solution: `@Configuration
@EnableScheduling
class Timetable {}

@Component
class Jobs {
  private final Crews crews;
  private final Belts belts;

  Jobs(Crews crews, Belts belts) {
    this.crews = crews;
    this.belts = belts;
  }

  @Scheduled(cron = "0 0 6 * * MON-FRI", zone = "Europe/Oslo")
  void sendPlan() {
    crews.sendPlan();
  }

  @Scheduled(fixedDelayString = "\${belts.pause:10s}")
  void lookAtBelts() {
    belts.look();
  }
}
`,
    given: [file('Airport.java', `@Component
class Crews {
  private int plans = 0;

  void sendPlan() { plans++; }

  int plans() { return plans; }
}

/** Once around all belts takes a while. */
@Component
class Belts {
  private int rounds = 0;

  void look() {
    rounds++;
    Pause.millis(1200);
  }

  int rounds() { return rounds; }
}

@RestController
class AirportController {
  private final Crews crews;
  private final Belts belts;

  AirportController(Crews crews, Belts belts) {
    this.crews = crews;
    this.belts = belts;
  }

  @GetMapping("/plans")
  int plans() { return crews.plans(); }

  @GetMapping("/rounds")
  int rounds() { return belts.rounds(); }
}
`), PAUSE],
    tests: [
      { ...telling('It’s Friday, 26 March, one minute to six in Oslo.', asks('At six, the crews have their plan', ['GET /plans', { body: 0 }], ['WAIT 120s'], ['GET /plans', { body: 1 }])), at: '2027-03-26T04:59:00Z', hereOnly: true },
      { ...telling('Monday, 29 March. The clocks have changed in the night to Sunday.', asks('In summer, six is still six', ['WAIT 120s'], ['GET /plans', { body: 1 }])), at: '2027-03-29T03:59:00Z', hereOnly: true },
      { ...telling('Saturday, one minute to six in Oslo.', asks('Nobody is woken up on a Saturday', ['WAIT 120s'], ['GET /plans', { body: 0 }])), at: '2027-03-27T04:59:00Z', hereOnly: true },
      { ...telling('A round takes 1.2 s. After that, 10 s of rest: it begins at 0, 11.2, 22.4 and 33.6 s.', asks('Somebody looks at the belts, with a rest in between', ['WAIT 5s'], ['GET /rounds', { body: 1 }], ['WAIT 25s'], ['GET /rounds', { body: 3 }])), hereOnly: true },
      { ...telling('With `belts.pause=1s`, a round begins at 0, 2.2 and 4.4 s.', asks('The rest comes from the settings', ['WAIT 3.2s'], ['GET /rounds', { body: 2 }])), settings: { 'belts.pause': '1s' } },
    ],
    hints: ['First the switch: `@Configuration @EnableScheduling class Timetable {}`. Then `@Scheduled(…)` above both methods.', 'Six o’clock, on weekdays, in Oslo: `@Scheduled(cron = "0 0 6 * * MON-FRI", zone = "Europe/Oslo")`.', 'A rest after each round, from the settings: `@Scheduled(fixedDelayString = "${belts.pause:10s}")`.'],
    takeaway: 'For “every now and then”, take a rest between two rounds. For “at six”, always say where.',
    used: 'Invoices on the first of the month, backups at night, reminders the day before: every company has a few dozen of these. And twice a year, when the clocks change, somewhere in the world a server without a `zone` is an hour late.',
  },

  'spring-copies': {
    mode: 'write',
    story: 'The app has grown, and there are three copies of it now. If one falls over, the other two carry on. Great! This morning at six, each passenger got a friendly mail: “Good morning, your flight is on time.” And another one. And another one. Three copies, three alarm clocks.',
    learn: [
      '`@Scheduled` only knows its own app. All three copies ring at six, and none of them knows about the others. The one thing that they share is the **database**.',
      'So they meet there: one row per job. Whoever writes their claim into it first may work, and the others go back to sleep.',
      'Reading first and writing after that isn’t enough. All three read “free”, and all three write. It must be **one** step: `update JobLock l set l.takenUntil = :until where l.name = :name and l.takenUntil <= :now`.',
      'It gives back how many rows it has changed. 1 means: it’s mine. 0 means: somebody was quicker.',
      'Why “until”, and not just “taken”? Because the winner could fall over in the middle. After ten minutes, the row is free again all by itself. And because no two clocks agree: a copy that’s three seconds late still finds the row taken.',
    ],
    example: `@Entity
class Bike {
  @Id
  private String name;
  private boolean free = true;

  protected Bike() {}

  Bike(String name) {
    this.name = name;
  }
}

interface BikeRepository extends JpaRepository<Bike, String> {
  @Modifying
  @Transactional
  @Query("update Bike b set b.free = false where b.name = :name and b.free = true")
  int take(String name);
}

@RestController
class BikeController {
  private final BikeRepository bikes;

  BikeController(BikeRepository bikes) {
    this.bikes = bikes;
    bikes.save(new Bike("red"));
  }

  @PostMapping("/take/{name}")
  String take(@PathVariable String name) {
    return bikes.take(name) == 1 ? "It's yours" : "Too late";
  }
}

// POST /take/red
// POST /take/red`,
    visual: film('The table job_lock, at six', ['copy', 'what it does', 'rows changed'], [])
      .step([17, 18], 'Three copies ring at the same second. Each sends the same UPDATE.', { rows: [{ key: 1, copy: 'copy 1', 'what it does': 'UPDATE', 'rows changed': '' }, { key: 2, copy: 'copy 2', 'what it does': 'UPDATE', 'rows changed': '' }, { key: 3, copy: 'copy 3', 'what it does': 'UPDATE', 'rows changed': '' }], fresh: [1, 2, 3] })
      .step([17], 'The database takes them one after the other. For copy 2, the row was still free.', ({ rows }) => ({ rows: rows.map(r => (r.key === 2 ? { ...r, 'rows changed': '1' } : r)), fresh: [2] }))
      .step([17], 'For the other two, `where` doesn’t fit any more. They change nothing.', ({ rows }) => ({ rows: rows.map(r => (r.key === 2 ? r : { ...r, 'rows changed': '0' })), off: [1, 3] }))
      .step([32], 'Copy 2 sends the mails. The others go back to sleep, without an error.', ({ rows }) => ({ rows: rows.map(r => ({ ...r, 'what it does': r.key === 2 ? 'sends' : 'sleeps' })), fresh: [2] }))
      .done(),
    task: 'See to it that only one copy sends the morning mail. Write `take` in the repository, as one step, and only send if the row was yours. It stays taken for ten minutes. After that, it’s free again without anybody doing anything.',
    starter: `interface JobLockRepository extends JpaRepository<JobLock, String> {
}

@Component
class MorningMail {
  private final JobLockRepository locks;
  private final Mails mails;
  private final Clock clock;

  MorningMail(JobLockRepository locks, Mails mails, Clock clock) {
    this.locks = locks;
    this.mails = mails;
    this.clock = clock;
  }

  @Scheduled(cron = "0 0 6 * * *", zone = "Europe/Oslo")
  void send() {
    JobLock lock = locks.findById("morning-mail").orElseThrow();
    mails.send("Good morning, your flight is on time");
  }
}
`,
    solution: `interface JobLockRepository extends JpaRepository<JobLock, String> {
  @Modifying
  @Transactional
  @Query("update JobLock l set l.takenUntil = :until where l.name = :name and l.takenUntil <= :now")
  int take(String name, Instant now, Instant until);
}

@Component
class MorningMail {
  private final JobLockRepository locks;
  private final Mails mails;
  private final Clock clock;

  MorningMail(JobLockRepository locks, Mails mails, Clock clock) {
    this.locks = locks;
    this.mails = mails;
    this.clock = clock;
  }

  @Scheduled(cron = "0 0 6 * * *", zone = "Europe/Oslo")
  void send() {
    Instant now = clock.instant();
    if (locks.take("morning-mail", now, now.plus(Duration.ofMinutes(10))) == 1) {
      mails.send("Good morning, your flight is on time");
    }
  }
}
`,
    given: [file('JobLock.java', `/** One row per job. All copies share this table. */
@Entity
class JobLock {
  @Id
  private String name;
  private Instant takenUntil;

  protected JobLock() {}

  JobLock(String name, Instant takenUntil) {
    this.name = name;
    this.takenUntil = takenUntil;
  }

  Instant getTakenUntil() { return takenUntil; }
  void setTakenUntil(Instant takenUntil) { this.takenUntil = takenUntil; }
}

@Component
class Mails {
  private final AtomicInteger sent = new AtomicInteger();

  void send(String text) { sent.incrementAndGet(); }

  int sent() { return sent.get(); }
}

@Configuration
@EnableScheduling
class Timetable {
  @Bean
  Clock clock() { return Clock.systemUTC(); }

  @Bean
  CommandLineRunner firstRow(JobLockRepository locks) {
    return args -> locks.save(new JobLock("morning-mail", Instant.EPOCH));
  }
}

@RestController
class CopyController {
  private final MorningMail morning;
  private final JobLockRepository locks;
  private final Mails mails;
  private final Clock clock;

  CopyController(MorningMail morning, JobLockRepository locks, Mails mails, Clock clock) {
    this.morning = morning;
    this.locks = locks;
    this.mails = mails;
    this.clock = clock;
  }

  /** What the alarm clock of one more copy does. */
  @PostMapping("/six")
  void six() { morning.send(); }

  /** Another copy has taken the row. */
  @PostMapping("/taken")
  void taken(@RequestParam int seconds) {
    locks.save(new JobLock("morning-mail", clock.instant().plusSeconds(seconds)));
  }

  @GetMapping("/mails")
  int mails() { return mails.sent(); }
}
`)],
    tests: [
      asks('Three alarm clocks, one mail', ['POST /six', {}], ['POST /six', {}], ['POST /six', {}], ['GET /mails', { body: 1 }]),
      telling('Another copy was quicker.', asks('If the row is taken, this copy sends nothing', ['POST /taken?seconds=600', {}], ['POST /six', {}], ['GET /mails', { body: 0 }])),
      telling('Another copy took the row, and then fell over. Its ten minutes ended a second ago.', asks('A row that nobody gives back is free again by itself', ['POST /taken?seconds=-1', {}], ['POST /six', {}], ['GET /mails', { body: 1 }])),
      { name: 'Three copies in the same second, and still only one mail', given: 'All three ask for the row at the same moment.', hereOnly: true, run: t => t.atOnce({
        callers: ['copy 1', 'copy 2', 'copy 3'].map(who => [who, u => u.http('POST', '/six')]),
        judge: (replies, u) => { const sent = u.http('GET', '/mails').body; return replies.some(r => r.status !== 200) ? `One of the copies answered ${replies.find(r => r.status !== 200).status}. Being too late isn’t an error.` : sent === 1 ? null : `Three copies rang in the same second, and ${sent} mails were sent.` },
      }) },
      { ...telling('One minute to six in Oslo. A day later, it rings again.', asks('Tomorrow, there’s a mail again', ['WAIT 120s'], ['GET /mails', { body: 1 }], ['POST /six', {}], ['GET /mails', { body: 1 }], ['WAIT 86400s'], ['GET /mails', { body: 2 }])), at: '2027-03-26T04:59:00Z', hereOnly: true },
    ],
    hints: ['In the repository: `@Modifying`, `@Transactional`, and `@Query("update JobLock l set l.takenUntil = :until where l.name = :name and l.takenUntil <= :now")` above `int take(String name, Instant now, Instant until);`.', 'In `send`: `Instant now = clock.instant();`, and `until` is `now.plus(Duration.ofMinutes(10))`.', 'Only send `if (locks.take("morning-mail", now, …) == 1)`. In every other case, do nothing at all.'],
    takeaway: 'As soon as there are two copies, only the database can say who’s first. And let every claim end by itself.',
    used: 'You don’t have to write this again each time: the library **ShedLock** does exactly that, with one annotation above `@Scheduled`. Now you know what happens in its table.',
  },

  'spring-retry': {
    mode: 'write',
    story: 'The customs office has one phone. When it’s busy, it’s busy, and a second later it’s free. But the app gives up at the first try, and writes “customs refused” on the suitcase. On Monday, 212 suitcases stood in the hall. Customs hadn’t refused a single one. They had just been on the phone.',
    learn: [
      'Many errors are over in a moment: a line that’s busy, a server that’s just restarting. The cure is simple: once more, please. `@Retryable` above a method does that, and `@EnableResilientMethods` switches it on.',
      'But not right away, and not always at the same pace. `delay = 100, multiplier = 2` waits 100 ms, then 200, 400, 800. Whoever is overloaded gets room to breathe.',
      '`jitter = 20` shakes the pauses a little. Otherwise a thousand apps that were thrown out together come back together, again and again.',
      '`includes = OfficeBusy.class`: only repeat what can get better by itself. A “no” stays a no, however often you ask.',
      'And the most important one: if **the answer** got lost, the work is done already. Then the second try does it twice, unless both carry the **same number**, so that the other side can tell.',
    ],
    example: `@Configuration
@EnableResilientMethods
class RetryConfig {}

class LineBusy extends RuntimeException {}

@Service
class Phone {
  private int calls = 0;

  @Retryable(includes = LineBusy.class, maxRetries = 3, delay = 200, multiplier = 2)
  public String call(String who) {
    calls++;
    System.out.println("Ring " + calls);
    if (calls < 4) {
      throw new LineBusy();
    }
    return who + " picks up";
  }
}

@RestController
class PhoneController {
  private final Phone phone;

  PhoneController(Phone phone) {
    this.phone = phone;
  }

  @GetMapping("/call/{who}")
  String call(@PathVariable String who) {
    return phone.call(who);
  }
}

// GET /call/Grandma`,
    visual: film('Four times on the phone', ['try', 'after', 'what happens'], [])
      .step([13, 16], 'The first try. The line is busy, and `LineBusy` flies out of the method.', { rows: [{ key: 1, try: '1', after: '0 ms', 'what happens': 'busy' }], fresh: [1] })
      .step([11], 'Spring catches it, looks into `includes`, waits 200 ms, and calls the method again.', ({ rows }) => ({ rows: [...rows, { key: 2, try: '2', after: '200 ms', 'what happens': 'busy' }], fresh: [2] }))
      .step([11], 'Twice as long now: 400 ms. Whoever calls you doesn’t notice any of this. They only wait.', ({ rows }) => ({ rows: [...rows, { key: 3, try: '3', after: '600 ms', 'what happens': 'busy' }], fresh: [3] }))
      .step([18], 'The third repeat gets through. Had it failed too, the exception would have come out.', ({ rows }) => ({ rows: [...rows, { key: 4, try: '4', after: '1400 ms', 'what happens': 'Grandma!' }], fresh: [4] }))
      .done(),
    task: 'If customs is busy, repeat up to four times, with pauses of 100, 200, 400 and 800 ms and a little jitter. If they refuse, don’t ask again. If it’s still busy after all that, answer 503. And never let a suitcase be declared twice, not even if only the answer got lost.',
    starter: `@Service
class CustomsService {
  private final Customs customs;

  CustomsService(Customs customs) {
    this.customs = customs;
  }

  public String clear(int suitcase) {
    String number = UUID.randomUUID().toString();
    return customs.declare(number, suitcase);
  }
}

@RestController
class CustomsController {
  private final CustomsService service;

  CustomsController(CustomsService service) {
    this.service = service;
  }

  @PostMapping("/suitcases/{suitcase}/clear")
  String clear(@PathVariable int suitcase) {
    return service.clear(suitcase);
  }

  @ExceptionHandler(Refused.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  void refused() {}
}
`,
    solution: `@Configuration
@EnableResilientMethods
class RetryConfig {}

@Service
class CustomsService {
  private final Customs customs;

  CustomsService(Customs customs) {
    this.customs = customs;
  }

  @Retryable(includes = OfficeBusy.class, maxRetries = 4, delay = 100, multiplier = 2, jitter = 20)
  public String clear(int suitcase) {
    String number = "suitcase-" + suitcase;
    return customs.declare(number, suitcase);
  }
}

@RestController
class CustomsController {
  private final CustomsService service;

  CustomsController(CustomsService service) {
    this.service = service;
  }

  @PostMapping("/suitcases/{suitcase}/clear")
  String clear(@PathVariable int suitcase) {
    return service.clear(suitcase);
  }

  @ExceptionHandler(Refused.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  void refused() {}

  @ExceptionHandler(OfficeBusy.class)
  @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
  void busy() {}
}
`,
    given: [file('Customs.java', `/** Somebody is on the phone. A moment later, it can look different. */
class OfficeBusy extends RuntimeException {}

/** This suitcase stays here. */
class Refused extends RuntimeException {}

/** The office. It takes a fee for each declaration, and knows one that it has seen before by its number. */
@Component
class Customs {
  private final Set<String> seen = new HashSet<>();
  private int asked = 0;
  private int busyFor = 0;
  private boolean strict = false;
  private boolean loseAnswer = false;

  synchronized String declare(String number, int suitcase) {
    asked++;
    if (strict) {
      throw new Refused();
    }
    if (busyFor > 0) {
      busyFor--;
      throw new OfficeBusy();
    }
    seen.add(number);
    if (loseAnswer) {
      loseAnswer = false;
      throw new OfficeBusy();
    }
    return "Suitcase " + suitcase + " may go";
  }

  void busyFor(int calls) { busyFor = calls; }
  void beStrict() { strict = true; }
  void loseAnswer() { loseAnswer = true; }
  int asked() { return asked; }
  int fees() { return seen.size(); }
}

@RestController
class OfficeController {
  private final Customs customs;

  OfficeController(Customs customs) {
    this.customs = customs;
  }

  @PostMapping("/office/busy/{calls}")
  void busy(@PathVariable int calls) { customs.busyFor(calls); }

  @PostMapping("/office/strict")
  void strict() { customs.beStrict(); }

  @PostMapping("/office/loses-answer")
  void loses() { customs.loseAnswer(); }

  @GetMapping("/office/asked")
  int asked() { return customs.asked(); }

  @GetMapping("/office/fees")
  int fees() { return customs.fees(); }
}
`)],
    tests: [
      asks('If the line is free, it’s asked once', ['POST /suitcases/7/clear', { body: 'Suitcase 7 may go' }], ['GET /office/asked', { body: 1 }]),
      telling('The line is busy twice. The pauses are 100 and 200 ms, give or take 20.', asks('Busy twice, and then it works', ['POST /office/busy/2', {}], ['POST /suitcases/7/clear', { body: 'Suitcase 7 may go', that: r => (r.ms >= 240 ? null : `It only took ${Math.round(r.ms)} ms. Customs needs a moment to breathe between two calls.`) }], ['GET /office/asked', { body: 3 }])),
      telling('100 + 200 + 400 + 800 ms are 1.5 s.', asks('Busy all day: four repeats, and then an honest answer', ['POST /office/busy/99', {}], ['POST /suitcases/7/clear', { status: 503, that: r => (r.ms >= 1300 ? null : `It gave up after ${Math.round(r.ms)} ms. The pauses should grow: 100, 200, 400 and 800 ms.`) }], ['GET /office/asked', { body: 5 }])),
      asks('A no is a no', ['POST /office/strict', {}], ['POST /suitcases/7/clear', { status: 409 }], ['GET /office/asked', { body: 1 }]),
      telling('Customs writes the suitcase down, but the answer never arrives.', asks('A lost answer doesn’t cost a second fee', ['POST /office/loses-answer', {}], ['POST /suitcases/7/clear', { body: 'Suitcase 7 may go' }], ['GET /office/fees', { body: 1 }])),
      asks('Two suitcases are two declarations', ['POST /suitcases/7/clear', {}], ['POST /suitcases/8/clear', {}], ['GET /office/fees', { body: 2 }]),
    ],
    hints: ['The switch: `@Configuration @EnableResilientMethods class RetryConfig {}`. And above `clear` in the service: `@Retryable(includes = OfficeBusy.class, maxRetries = 4, delay = 100, multiplier = 2, jitter = 20)`.', 'In the controller, there’s already a method for `Refused`. Write one for `OfficeBusy` that says `HttpStatus.SERVICE_UNAVAILABLE`.', 'With each try, `clear` runs from the start, so it makes a new random number each time. Take one that stays the same for a suitcase: `"suitcase-" + suitcase`.'],
    takeaway: 'Repeat what can get better by itself, with growing pauses, and with the same number each time.',
    used: 'Every payment service takes such a number, and calls it an **idempotency key**. It’s the reason why you can press “pay” again on a train without a signal, and still only pay once.',
  },

  'spring-long-work': {
    mode: 'write',
    story: 'Once a day, the boss wants the big report: all suitcases, all belts. It takes four minutes. The browser gives up after one. So the boss presses the button again. And again. Now the server is working on five big reports, and the boss is looking at five error pages.',
    learn: [
      'If something takes longer than a few seconds, don’t keep the line open. Answer at once with `202 Accepted`: “I’ve got it, and I’m working on it.”',
      'Where’s the result? The header `Location` says it: `/reports/7`. There, you can ask as often as you like how far it is.',
      'How far it is belongs into the **database**, not into a variable. Then every copy of the app can answer, and it’s still there after a restart.',
      'Save after each part. One big `@Transactional` around everything would hide all of it until the very end.',
      'And pressing again isn’t a new order. If there’s already a report for that day, give back that one.',
    ],
    example: `@RestController
class PhotoShop {
  private final Map<Integer, String> photos = new ConcurrentHashMap<>();

  @PostMapping("/photos/{number}")
  ResponseEntity<Void> bring(@PathVariable int number) {
    photos.put(number, "in the bath");
    return ResponseEntity.accepted().location(URI.create("/photos/" + number)).build();
  }

  @GetMapping("/photos/{number}")
  String howFar(@PathVariable int number) {
    return photos.getOrDefault(number, "never seen");
  }
}

// POST /photos/7
// GET /photos/7`,
    visual: travel(['the boss', 'controller', 'worker', 'database'],
      [6, 1, 'report, please', 'The boss orders the report for today.'],
      [7, 3, 'running, 0 %', 'First it’s written down that there is such an order.'],
      [8, 0, '202, /reports/1', 'The answer is there after a few milliseconds, with the address of the result.', { tone: 'good' }],
      [7, 2, 'part 1 of 10', 'Behind the scenes, a worker counts, and saves how far it is after each part.'],
      [[12, 13], 0, '40 %', 'The boss asks for `/reports/1`, and sees it growing. Nobody presses the button again.', { tone: 'good' }],
    ),
    task: 'Answer an order at once, with 202 and the address of the report in `Location`. A worker counts the ten parts in the background, and saves `done` after each one: 10, 20, up to 100. Then `state` is `ready`, or `failed` if something went wrong. A second order for the same day gets the same address, and starts nothing.',
    starter: `@RestController
class ReportController {
  private final ReportRepository reports;
  private final Counter counter;

  ReportController(ReportRepository reports, Counter counter) {
    this.reports = reports;
    this.counter = counter;
  }

  @PostMapping("/reports")
  Report order(@RequestParam String day) {
    Report report = reports.save(new Report(day));
    int suitcases = 0;
    for (int part = 1; part <= 10; part++) {
      suitcases += counter.count(day, part);
    }
    report.finish(suitcases);
    return reports.save(report);
  }

  @GetMapping("/reports/{id}")
  Report get(@PathVariable Long id) {
    return reports.findById(id).orElseThrow();
  }
}
`,
    solution: `@Configuration
@EnableAsync
class AsyncConfig {}

@RestController
class ReportController {
  private final ReportRepository reports;
  private final ReportWorker worker;

  ReportController(ReportRepository reports, ReportWorker worker) {
    this.reports = reports;
    this.worker = worker;
  }

  @PostMapping("/reports")
  ResponseEntity<Void> order(@RequestParam String day) {
    Report report = reports.findByDay(day).orElse(null);
    if (report == null) {
      report = reports.save(new Report(day));
      worker.count(report.getId());
    }
    return ResponseEntity.accepted().location(URI.create("/reports/" + report.getId())).build();
  }

  @GetMapping("/reports/{id}")
  Report get(@PathVariable Long id) {
    return reports.findById(id).orElseThrow();
  }
}

@Service
class ReportWorker {
  private static final Logger log = LoggerFactory.getLogger(ReportWorker.class);

  private final ReportRepository reports;
  private final Counter counter;

  ReportWorker(ReportRepository reports, Counter counter) {
    this.reports = reports;
    this.counter = counter;
  }

  @Async
  public void count(Long id) {
    Report report = reports.findById(id).orElseThrow();
    try {
      int suitcases = 0;
      for (int part = 1; part <= 10; part++) {
        suitcases += counter.count(report.getDay(), part);
        report.setDone(part * 10);
        report = reports.save(report);
      }
      report.finish(suitcases);
    } catch (RuntimeException e) {
      log.error("Report {} failed", id, e);
      report.fail();
    }
    reports.save(report);
  }
}
`,
    given: [file('Report.java', `@Entity
class Report {
  @Id
  @GeneratedValue
  private Long id;
  @Column(unique = true, name = "report_day")
  private String day;
  private String state = "running";
  private int done = 0;
  private Integer suitcases;

  protected Report() {}

  Report(String day) { this.day = day; }

  void finish(int suitcases) {
    this.suitcases = suitcases;
    this.done = 100;
    this.state = "ready";
  }

  void fail() { state = "failed"; }
  void setDone(int done) { this.done = done; }

  public Long getId() { return id; }
  public String getDay() { return day; }
  public String getState() { return state; }
  public int getDone() { return done; }
  public Integer getSuitcases() { return suitcases; }
}

interface ReportRepository extends JpaRepository<Report, Long> {
  Optional<Report> findByDay(String day);
}

/** Goes through one tenth of all suitcases of a day. That takes 0.4 seconds. */
@Component
class Counter {
  private int parts = 0;

  int count(String day, int part) {
    Pause.millis(400);
    parts++;
    if (day.equals("1999-12-31") && part == 4) {
      throw new IllegalStateException("The archive has a hole here");
    }
    return 100 + part;
  }

  int parts() { return parts; }
}

@RestController
class CounterController {
  private final Counter counter;

  CounterController(Counter counter) {
    this.counter = counter;
  }

  @GetMapping("/parts")
  int parts() { return counter.parts(); }
}
`), PAUSE],
    tests: [
      telling('The whole report takes 4 s.', asks('The order is accepted at once, with an address', ['POST /reports?day=2027-01-04', { status: 202, that: r => within(1500)(r) ?? (r.headers.location === '/reports/1' ? null : `The header Location should be /reports/1, but it is ${r.headers.location ?? 'missing'}`) }], ['GET /reports/1', { has: { state: 'running', day: '2027-01-04' } }])),
      telling('Each of the ten parts takes 0.4 s.', asks('You can see how far it is', ['POST /reports?day=2027-01-04', { status: 202 }], ['WAIT 2.2s'], ['GET /reports/1', { has: { state: 'running' }, that: r => (r.body.done >= 30 && r.body.done <= 60 ? null : `After 2.2 s, about half of it should be done, but done is ${r.body.done}`) }])),
      asks('At the end, the result is there', ['POST /reports?day=2027-01-04', { status: 202 }], ['WAIT 4.6s'], ['GET /reports/1', { has: { state: 'ready', done: 100, suitcases: 1055 } }]),
      telling('Three presses on the button, and one report has ten parts.', asks('Pressing again starts nothing new', ['POST /reports?day=2027-01-04', { status: 202 }], ['POST /reports?day=2027-01-04', { status: 202 }], ['POST /reports?day=2027-01-04', { status: 202, that: r => (r.headers.location === '/reports/1' ? null : `The same day should have the same address, /reports/1, but it is ${r.headers.location ?? 'missing'}`) }], ['WAIT 4.9s'], ['GET /parts', { body: 10 }])),
      telling('In the archive of 31 December 1999, there’s a hole.', asks('If it goes wrong, the report says so', ['POST /reports?day=1999-12-31', { status: 202 }], ['WAIT 2.2s'], ['GET /reports/1', { has: { state: 'failed', done: 30 } }])),
    ],
    hints: ['Move the loop into a `@Service class ReportWorker`, into a method with `@Async` that takes the id. And don’t forget `@EnableAsync`.', 'The controller answers with `ResponseEntity.accepted().location(URI.create("/reports/" + report.getId())).build()`. Before that, it looks with `reports.findByDay(day)` whether there’s already one.', 'In the loop, after each part: `report.setDone(part * 10); report = reports.save(report);`. Around it all, a `try`. In `catch`, log it, and call `report.fail()`.'],
    takeaway: 'Take the order, give a number, and let people look how far it is. Every pizza place knows how to do that.',
    used: 'Exporting your data, cutting a video, training a model: “We’ll tell you when it’s ready.” Behind each of these is a table with a state and a number between 0 and 100.',
  },

  'spring-fault-night': {
    mode: 'incident',
    home: 'airport',
    story: 'It’s quarter to four, and the phone rings. The belts in the hall haven’t moved since two. The board shows the weather of 01:59, and the crews haven’t been called. The website is fast, all lamps are green, and there isn’t a single error in the log. It’s just very, very quiet.',
    log: `2027-01-14T01:59:58.263Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Belts moved, 28797 times now
2027-01-14T01:59:59.263Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Belts moved, 28798 times now
2027-01-14T01:59:59.264Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Board: Clear
2027-01-14T02:00:00.263Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Belts moved, 28799 times now
2027-01-14T02:00:01.263Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Belts moved, 28800 times now
2027-01-14T02:00:02.263Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Belts moved, 28801 times now
2027-01-14T02:00:03.263Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Belts moved, 28802 times now
2027-01-14T02:00:04.263Z  INFO 1 --- [   scheduling-1] com.example.airport.Hall                 : Belts moved, 28803 times now

(nothing after that, and it’s 03:45 now)

$ curl -s http://localhost:8080/actuator/health
{"status":"UP"}

$ jcmd 1 Thread.print

"scheduling-1" #44 [51] prio=5 os_prio=0 cpu=3916.24ms elapsed=35105.34s tid=0x00007f7afe9aa480 nid=51 waiting on condition  [0x00007f7a8a7fd000]
   java.lang.Thread.State: TIMED_WAITING (sleeping)
    at java.lang.Thread.sleep0(java.base@21.0.13.1/Native Method)
    at java.lang.Thread.sleep(java.base@21.0.13.1/Thread.java:509)
    at com.example.airport.Pause.millis(Pause.java:5)
    at com.example.airport.WeatherOffice.forecast(WeatherOffice.java:15)
    at com.example.airport.WeatherOffice.forecast(WeatherOffice.java:9)
    at com.example.airport.Jobs.fetchWeather(Jobs.java:14)
    ... 20 more lines of Java, Spring and Tomcat`,
    alarm: [['WAIT 2.5s'], ['POST /weather/hang'], ['WAIT 6s']],
    threads: 1,
    find: {
      ask: 'Nothing crashed, and nobody complains. The log just stops. So somebody asked the app what its threads are doing. Which of our timetables is stuck, and holds up all the others? Click the line that shows it.',
      line: 24,
      leads: 14,
      right: 'Yes. `fetchWeather` asked the weather office at 02:00:04, and it’s still waiting for the answer. All timetables share one thread, `scheduling-1`. It stands here, so nobody moves the belts.',
      wrong: {
        '1-2': 'That’s a quiet, normal night: the belts move once a second. Look at the name in the brackets, though. You’ll meet it again further down.',
        3: 'The last weather that arrived. The next one was due five seconds later, and it isn’t there. That’s a good trail! Who fetches it?',
        '4-8': 'The belts still moved, once a second. And then never again. But was it their own fault?',
        10: 'An hour and three quarters without a word, and without an error either. Whatever fails, says so. Whatever hangs, doesn’t.',
        '12-13': 'The app is well, it says. It answers requests with other threads. Nobody asked it whether the belts are moving.',
        15: 'With this command, you ask a running app what each of its threads is doing. The answer is below.',
        17: 'That’s the one! All timetables share this thread, and it’s the same name as in the log above. What is it doing?',
        18: 'It’s waiting, not computing. For whom? Read on downwards.',
        '19-20': 'It’s waiting. These two lines belong to Java. Your own code is further down.',
        '21-23': 'Very close. This is **inside** the weather office, which takes its time. Which of our timetables has called it, and is standing there now?',
        25: 'These belong to Spring, which has called your method. Look one line further up.',
      },
      otherwise: 'Look at the name of the thread: `scheduling-1`. That’s the one that all timetables share. What’s it doing? One of the lines below it names a method with `@Scheduled`.',
    },
    learn: [
      'Spring Boot has **one** thread for all of `@Scheduled`. If one job waits, all the others wait with it. No exception, no line in the log: they just never get their turn.',
      'So the cure isn’t in the belts, although that’s what people see. It’s in the job that never comes back.',
      '**Whoever asks somebody else needs a limit**: “If you haven’t answered after five seconds, I’ll go on without you.” Without a limit, you wait as long as the other one likes, and that can be for ever.',
      'What about more threads, `spring.task.scheduling.pool.size=4`? That helps the belts. But the weather would still hang, and next month, when a second job hangs, and a third, it’s quiet again.',
      'If a job ends with an exception, Spring logs it, and the next round comes all the same. An error is loud, and it’s over. Hanging is quiet, and it stays.',
      'And how would you have noticed at two? By a lamp for things that should happen, but don’t: “the belts haven’t moved for five minutes”.',
    ],
    errors: [
      { name: 'Unexpected error occurred in scheduled task', says: 'Unexpected error occurred in scheduled task', means: 'A method with `@Scheduled` ended with an exception. Spring writes it down, and calls it again next time.', fix: 'The exception below it says what happened. If it can happen on any normal day, catch it yourself and say what it means: which job, and since when.' },
      { name: 'TaskRejectedException', says: 'org.springframework.core.task.TaskRejectedException: ExecutorService in active state did not accept task', means: 'All threads of the pool are busy, and its queue is full. The new work was refused, and it’s your job to say so.', fix: 'Answer 503 with `Retry-After`. If it happens every day, look at what the threads are waiting for before you add any.' },
      { name: 'HttpTimeoutException', says: 'I/O error on GET request for "https://weather.example": request timed out', means: 'The other side didn’t answer within your limit. That’s good news: without a limit, you’d still be waiting.', fix: 'Can you go on without the answer, or with the last one you had? Repeat it with growing pauses, but not for ever.' },
      { name: 'CompletionException', says: 'java.util.concurrent.CompletionException: java.lang.IllegalStateException: Nobody is at the weather office', means: 'Something went wrong on another thread, and `join()` brought it over to you. It’s only the wrapping.', fix: 'The real reason stands behind it, or under `Caused by`. Use `exceptionally(…)` for the answers that you can live without.' },
      { name: 'No matching Executor bean found', says: 'NoSuchBeanDefinitionException: No bean named \'printer\' available: No matching Executor bean found for qualifier \'printer\'', means: '`@Async("printer")` asks for a pool with that name, and there’s none. You only find out when it’s called.', fix: 'The name is the one of the `@Bean` method. Compare both, letter by letter.' },
    ],
    task: 'Repair `Jobs`, so that a weather office that never answers can’t stop anybody else. Give it two seconds. When it’s back, the board must show the weather again, without a restart. `WeatherOffice` has a second `forecast`, which takes a limit.',
    file: 'Jobs.java',
    starter: `@Component
class Jobs {
  private final WeatherOffice office;
  private final Hall hall;

  Jobs(WeatherOffice office, Hall hall) {
    this.office = office;
    this.hall = hall;
  }

  /** Every five seconds, a look out of the window of somebody else. */
  @Scheduled(fixedRate = 5000)
  void fetchWeather() {
    String weather = office.forecast();
    hall.showWeather(weather);
  }

  @Scheduled(fixedRate = 1000)
  void moveBelts() {
    hall.moveBelts();
  }
}
`,
    solution: `@Component
class Jobs {
  private final WeatherOffice office;
  private final Hall hall;

  Jobs(WeatherOffice office, Hall hall) {
    this.office = office;
    this.hall = hall;
  }

  /** Every five seconds, a look out of the window of somebody else. */
  @Scheduled(fixedRate = 5000)
  void fetchWeather() {
    String weather = office.forecast(Duration.ofSeconds(2));
    hall.showWeather(weather);
  }

  @Scheduled(fixedRate = 1000)
  void moveBelts() {
    hall.moveBelts();
  }
}
`,
    given: [file('WeatherOffice.java', `/** Far away. Mostly it answers at once. Sometimes, it takes the call and says nothing, for hours. */
@Component
class WeatherOffice {
  private volatile boolean hangs = false;
  private volatile String weather = "Clear";

  /** Waits as long as it takes. */
  String forecast() {
    return forecast(Duration.ofHours(12));
  }

  /** Waits for so long at most. */
  String forecast(Duration limit) {
    if (hangs) {
      Pause.millis(limit.toMillis());
      throw new IllegalStateException("The weather office hasn't answered for " + limit.toSeconds() + " seconds");
    }
    return weather;
  }

  void hang() { hangs = true; }

  void comeBack(String weather) {
    this.weather = weather;
    hangs = false;
  }
}
`), file('Hall.java', `/** What people see. */
@Component
class Hall {
  private static final Logger log = LoggerFactory.getLogger(Hall.class);

  private volatile String weather = "-";
  private final AtomicInteger moves = new AtomicInteger();

  void showWeather(String weather) {
    this.weather = weather;
    log.info("Board: {}", weather);
  }

  void moveBelts() {
    log.info("Belts moved, {} times now", moves.incrementAndGet());
  }

  String weather() { return weather; }
  int moves() { return moves.get(); }
}

@Configuration
@EnableScheduling
class Timetable {}

@RestController
class HallController {
  private final Hall hall;
  private final WeatherOffice office;

  HallController(Hall hall, WeatherOffice office) {
    this.hall = hall;
    this.office = office;
  }

  @GetMapping("/weather")
  String weather() { return hall.weather(); }

  @GetMapping("/belts")
  int belts() { return hall.moves(); }

  @PostMapping("/weather/hang")
  void hang() { office.hang(); }

  @PostMapping("/weather/back")
  void back(@RequestParam String weather) { office.comeBack(weather); }
}
`), PAUSE],
    tests: [
      asks('On a normal day, the board shows the weather', ['WAIT 0.5s'], ['GET /weather', { body: 'Clear' }]),
      telling('The weather office takes the call, and says nothing. The belts should move once a second.', asks('The belts move, whatever the weather office does', ['POST /weather/hang', {}], ['WAIT 30s'], ['GET /belts', { that: r => (r.body >= 25 ? null : `In half a minute, the belts moved ${r.body} times`) }])),
      telling('The office is stuck for a minute. After that, it answers again.', asks('When the office is back, so is the weather', ['POST /weather/hang', {}], ['WAIT 60s'], ['POST /weather/back?weather=Snow', {}], ['WAIT 30s'], ['GET /weather', { body: 'Snow' }])),
      telling('It’s been away for a minute, and nobody could get a new forecast.', asks('Until then, the last weather stays on the board', ['WAIT 6s'], ['POST /weather/hang', {}], ['WAIT 60s'], ['GET /weather', { body: 'Clear' }])),
    ].map((t, i) => (i ? { ...t, hereOnly: true } : t)),
    hints: ['The thread `scheduling-1` stands in `fetchWeather`, in the line that asks the office. It has no limit.', 'There’s a second `forecast` in `WeatherOffice.java`. It takes a `Duration`.', '`String weather = office.forecast(Duration.ofSeconds(2));`. If the office doesn’t answer, an exception comes after two seconds. Spring logs it, and calls the method again in the next round.'],
    takeaway: 'Never wait without a limit. An error is loud, and it’s over. A job that hangs is quiet, and takes all the others with it.',
    after: {
      first: 'If it’s quiet, and nothing is wrong, ask what the threads are doing: `jcmd 1 Thread.print`. Look for the one with the name that fits, `scheduling-1` for timetables. The topmost line of your own code is where it stands.',
      never: 'A limit for every question to somebody else, and a lamp for each job: “last done more than five minutes ago”. Then give the timetables some more threads, `spring.task.scheduling.pool.size=4`, so that one slow job doesn’t hold up the others in the meantime.',
    },
  },
}

export default { lessons, build, test }
