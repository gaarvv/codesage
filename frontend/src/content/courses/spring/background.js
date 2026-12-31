// Module 12: fast, and in the background. Answers that are remembered and forgotten in time, several
// questions at once, work that nobody waits for, timetables, second tries, and a night on which nothing moves.
import { asks, telling } from '../../checks.js'
import { film, travel } from '../../film.js'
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
}

export default { lessons }
