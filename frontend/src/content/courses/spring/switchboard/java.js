// The Java of module 13: Switchboard, a gateway that stands before several services. What's given, what the learner starts with, and one way to do it.
import { file } from '../parts.js'

export const SECRET = 'only-for-trying-out'

const SETTINGS = file('board/Settings.java', `/** Everything in application.properties that begins with \`board.\` */
@ConfigurationProperties("board")
record Settings(
    /** Offices that can't announce themselves, by name, and where each of them is. */
    @DefaultValue Map<String, String> fixed,
    /** Whoever wants to announce an office has to know this. */
    String key,
    /** An office that has been silent for this long is gone. */
    @DefaultValue("6s") Duration silence,
    /** The longest body that the board takes, in bytes. */
    @DefaultValue("65536") int maxBody,
    /** After so many failures in a row, a line is out, and for how long. */
    @DefaultValue("3") int failures,
    @DefaultValue("5s") Duration rest,
    /** Each caller gets so many calls per second, and may save up this many. */
    @DefaultValue("20") double rate,
    @DefaultValue("100") int burst,
    /** So many calls may be open to one office at the same time. */
    @DefaultValue("10") int atOnce,
    /** The keys of the programs that we know, and whose they are. */
    @DefaultValue Map<String, String> callers) {}

@Configuration
@EnableConfigurationProperties(Settings.class)
class BoardConfig {
  /** The only clock in here. A test can bring one that it turns by hand. */
  @Bean
  Clock clock() {
    return Clock.systemUTC();
  }
}
`)

const LINE = file('board/Line.java', `/** A cable from the board to one copy of an office: berths-2 of the office berths, for example. */
record Line(String office, String name, String url, int version) {}
`)

const REFUSED = file('board/Refused.java', `/** The board says no, in its own name. Without an answer of an office, this is what the caller gets. */
class Refused extends RuntimeException {
  private final HttpStatus status;
  private final Duration wait;

  Refused(HttpStatus status, String why) {
    this(status, why, null);
  }

  /** \`wait\` tells the caller when it makes sense to ask again. */
  Refused(HttpStatus status, String why, Duration wait) {
    super(why);
    this.status = status;
    this.wait = wait;
  }

  HttpStatus status() { return status; }
  Duration waitFor() { return wait; }
}

@RestControllerAdvice
class Troubles {
  @ExceptionHandler(Refused.class)
  ResponseEntity<ProblemDetail> refused(Refused e) {
    var answer = ResponseEntity.status(e.status());
    if (e.waitFor() != null) {
      // Whole seconds, and rather one too many than one too few
      answer.header("Retry-After", String.valueOf(Math.max(1, Math.ceilDiv(e.waitFor().toMillis(), 1000))));
    }
    return answer.body(ProblemDetail.forStatusAndDetail(e.status(), e.getMessage()));
  }
}
`)

const CALLERS = file('board/Callers.java', `/**
 * Who's calling? A program has a key, and the board knows whose it is. Whoever comes without one, or with one that
 * nobody knows, is known by their address. So it doesn't help to make up a new key for each call.
 */
@Component
class Callers {
  private final Settings settings;

  Callers(Settings settings) {
    this.settings = settings;
  }

  String nameOf(HttpServletRequest request) {
    String key = request.getHeader("X-Api-Key");
    String name = key == null ? null : settings.callers().get(key);
    return name == null ? request.getRemoteAddr() : name;
  }
}
`)

const RECEPTION = file('board/Reception.java', `/** The side entrance. Offices announce themselves here, and the page looks at the lamps. */
@RestController
class Reception {
  /** What the page shows of a line. \`fuse\` is IN, OUT or TRYING. */
  record Lamp(String office, String name, int version, int open, String fuse) {}

  record Share(int percent) {}

  private final Registry registry;
  private final Operator operator;
  private final Canary canary;

  Reception(Registry registry, Operator operator, Canary canary) {
    this.registry = registry;
    this.operator = operator;
    this.canary = canary;
  }

  @GetMapping("/offices")
  Map<String, List<Lamp>> offices() {
    Map<String, List<Lamp>> all = new TreeMap<>();
    for (String office : registry.offices()) {
      all.put(office, registry.lines(office).stream()
          .map(line -> new Lamp(office, line.name(), line.version(), operator.open(line), operator.fuse(line).state().name()))
          .toList());
    }
    return all;
  }

  @PostMapping("/lines")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void report(@RequestHeader(name = "X-Board-Key", required = false) String key, @RequestBody Line line) {
    registry.checkKey(key);
    registry.report(line);
  }

  @DeleteMapping("/lines/{name}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void goodbye(@RequestHeader(name = "X-Board-Key", required = false) String key, @PathVariable String name) {
    registry.checkKey(key);
    registry.goodbye(name);
  }

  @GetMapping("/offices/{office}/canary")
  Share canary(@PathVariable String office) {
    return new Share(canary.percent(office));
  }

  @PutMapping("/offices/{office}/canary")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void canary(@RequestHeader(name = "X-Board-Key", required = false) String key, @PathVariable String office, @RequestBody Share share) {
    registry.checkKey(key);
    canary.open(office, share.percent());
  }
}
`)

// ---- The offices behind the board ----
const FARES = file('fares/Fares.java', `/** The fares office. It's old, and has never heard of a board. */
@RestController
class Fares {
  record Price(String train, int cents, String currency) {}

  private final Map<String, Integer> prices = Map.of("NL7", 7900, "NL12", 9950, "NL30", 4500);

  @GetMapping("/prices/{train}")
  Price price(@PathVariable String train) {
    Integer cents = prices.get(train);
    if (cents == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No train is called " + train);
    }
    return new Price(train, cents, "EUR");
  }
}
`)
const BERTHS = file('berths/Berths.java', `/**
 * The berths office. It runs several times, and it doesn't matter who answers.
 * In real life, all copies would look into the same database. These here only do as if.
 */
@RestController
class Berths {
  private final String name;
  private final int version;
  private final AtomicInteger sold = new AtomicInteger();

  Berths(@Value("\${SELF_NAME:berths}") String name, @Value("\${office.version}") int version) {
    this.name = name;
    this.version = version;
  }

  @GetMapping("/trains/{train}")
  Map<String, Object> free(@PathVariable String train) {
    Map<String, Object> answer = new LinkedHashMap<>();
    answer.put("train", train);
    answer.put("free", 14);
    if (version > 1) {
      answer.put("lower", 6);
      answer.put("upper", 8);
    }
    return answer;
  }

  @PostMapping("/trains/{train}/bookings")
  ResponseEntity<Map<String, Object>> book(@PathVariable String train) {
    String booking = name + "-" + sold.incrementAndGet();
    return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("booking", booking, "train", train));
  }
}
`)
const HEARTBEAT = file('berths/Heartbeat.java', `/** Tells the board every two seconds: I'm still here. */
@Component
class Heartbeat {
  private static final Logger log = LoggerFactory.getLogger(Heartbeat.class);

  record Line(String office, String name, String url, int version) {}

  private final RestClient board;
  private final Line me;

  Heartbeat(RestClient.Builder builder, @Value("\${BOARD_URL:http://localhost:8080}") String url, @Value("\${office.board-key}") String key,
      @Value("\${SELF_NAME:berths}") String name, @Value("\${server.port:8080}") int port, @Value("\${office.version}") int version) {
    this.board = builder.baseUrl(url).defaultHeader("X-Board-Key", key).build();
    this.me = new Line("berths", name, "http://" + name + ":" + port, version);
  }

  @Scheduled(fixedRate = 2000)
  void here() {
    try {
      board.post().uri("/lines").contentType(MediaType.APPLICATION_JSON).body(me).retrieve().toBodilessEntity();
    } catch (RestClientException e) {
      log.warn("The board doesn't take our call. We'll try again in two seconds.");
    }
  }

  /** Nobody should be sent to an office that's closing. */
  @PreDestroy
  void goodbye() {
    try {
      board.delete().uri("/lines/{name}", me.name()).retrieve().toBodilessEntity();
    } catch (RestClientException e) {
      log.warn("The board didn't hear our goodbye. It'll notice by itself.");
    }
  }
}

@Configuration
@EnableScheduling
class Timetable {}
`)
const BERTHS_SETTINGS = file('berths/application.properties', `# The new program is version 2. It runs beside the old one.
office.version=\${OFFICE_VERSION:1}
office.board-key=\${BOARD_SECRET:${SECRET}}
`)

export const GIVEN = [SETTINGS, LINE, REFUSED, CALLERS, RECEPTION, FARES, BERTHS, HEARTBEAT, BERTHS_SETTINGS]

/** The berths office runs three times, and the third is the new version. */
export const COPIES = { berths: { 'berths-1': {}, 'berths-2': {}, 'berths-3': { OFFICE_VERSION: '2' } } }

const PROPERTIES = `# The fares office can't announce itself, so its number stands here
board.fixed.fares=\${FARES_URL:http://localhost:8081}

# Whoever wants to announce an office has to know this
board.key=\${BOARD_SECRET:${SECRET}}

# The programs that we know, by their key
board.callers.k-website=website
board.callers.k-phone=phone app
`

// ---- What the learner starts with ----
export const START = {
  'board/Switchboard.java': `/** Every call comes in here: /call/fares/prices/NL7 goes to the fares office, as /prices/NL7. */
@RestController
class Switchboard {
  private final Registry registry;
  private final Envelope envelope;
  private final RestClient client;

  Switchboard(Registry registry, Envelope envelope, RestClient.Builder builder) {
    this.registry = registry;
    this.envelope = envelope;
    this.client = builder.build();
  }

  /** With no method in the mapping, it's there for all of them: GET, POST, DELETE, … */
  @RequestMapping("/call/{office}/**")
  ResponseEntity<byte[]> call(@PathVariable String office, HttpMethod method, HttpServletRequest request,
      @RequestHeader HttpHeaders headers) throws IOException {
    throw new Refused(HttpStatus.NOT_IMPLEMENTED, "Nobody sits at the board yet");
  }
}
`,
  'board/Envelope.java': `/** What's written on the outside of a call: its headers. */
@Component
class Envelope {

  /** The headers for the office. So far, only one of them goes along. */
  HttpHeaders out(HttpServletRequest request, String office, HttpHeaders headers) {
    HttpHeaders out = new HttpHeaders();
    headers.getOrEmpty("Content-Type").forEach(type -> out.add("Content-Type", type));
    return out;
  }

  /** The headers for the caller, made from those of the office. So far, only one of them comes back. */
  HttpHeaders back(HttpHeaders headers) {
    HttpHeaders back = new HttpHeaders();
    headers.getOrEmpty("Content-Type").forEach(type -> back.add("Content-Type", type));
    return back;
  }
}
`,
  'board/Registry.java': `/** Knows which offices there are, and which lines lead to them right now. */
@Component
class Registry {
  private final Settings settings;
  private final Clock clock;

  Registry(Settings settings, Clock clock) {
    this.settings = settings;
    this.clock = clock;
  }

  /** The names of all offices that we've ever heard of. */
  Set<String> offices() {
    return new TreeSet<>(settings.fixed().keySet());
  }

  /** All lines to this office, in the order of their names. If nobody is there right now, the list is empty. */
  List<Line> lines(String office) {
    String url = settings.fixed().get(office);
    return url == null ? List.of() : List.of(new Line(office, office, url, 1));
  }

  /** Only those who know the key may change something here. */
  void checkKey(String key) {
    throw new Refused(HttpStatus.FORBIDDEN, "Wrong key");
  }

  /** An office says: I'm here, and I'm well. It does so every two seconds. */
  void report(Line line) {
  }

  /** An office says goodbye. */
  void goodbye(String name) {
  }
}
`,
  'board/Operator.java': `/** Decides who gets the next call. */
@Component
class Operator {
  private final Registry registry;
  private final Canary canary;
  private final Settings settings;
  private final Clock clock;

  Operator(Registry registry, Canary canary, Settings settings, Clock clock) {
    this.registry = registry;
    this.canary = canary;
    this.settings = settings;
    this.clock = clock;
  }

  /**
   * The best line to this office for this passenger, but none of those that have been tried already.
   * From now on, the line has one more open call. So whoever gets one here has to say \`done\` afterwards, whatever happens.
   */
  Optional<Line> pick(String office, Set<Line> tried, String passenger) {
    return Optional.empty();
  }

  /** A call is over. \`well\` says whether the line has done its job. */
  void done(Line line, boolean well) {
  }

  /** How many calls are open on this line right now. */
  int open(Line line) {
    return 0;
  }

  /** The fuse of this line. */
  Fuse fuse(Line line) {
    return new Fuse(clock, settings.failures(), settings.rest());
  }
}
`,
  'board/Fuse.java': `/** Takes a line out that fails again and again, and lets it back in when it has recovered. */
class Fuse {
  /** IN: all is well. OUT: nobody gets through. TRYING: a single call is on its way, to see whether it works again. */
  enum State { IN, OUT, TRYING }

  private final Clock clock;
  private final int limit;
  private final Duration rest;

  Fuse(Clock clock, int limit, Duration rest) {
    this.clock = clock;
    this.limit = limit;
    this.rest = rest;
  }

  /** May this call go through? Whoever hears yes must say afterwards how it went: \`worked\` or \`failed\`. */
  synchronized boolean enter() {
    return true;
  }

  synchronized void worked() {
  }

  synchronized void failed() {
  }

  synchronized State state() {
    return State.IN;
  }
}
`,
  'board/FuseTest.java': `/** A clock that only moves when a test turns it. */
class HandClock extends Clock {
  private Instant now = Instant.parse("2027-01-14T10:00:00Z");

  void turn(Duration by) { now = now.plus(by); }

  @Override
  public Instant instant() { return now; }

  @Override
  public ZoneId getZone() { return ZoneOffset.UTC; }

  @Override
  public Clock withZone(ZoneId zone) { return this; }
}

class FuseTest {
  private final HandClock clock = new HandClock();
  private final Fuse fuse = new Fuse(clock, 3, Duration.ofSeconds(5));

  @Test
  void letsCallsThroughAsLongAsAllIsWell() {
    assertThat(fuse.enter()).isTrue();
    fuse.worked();
    assertThat(fuse.enter()).isTrue();
  }

  // What else does it promise? Four or five more tests will do.
}
`,
  'board/Limits.java': `/** Nobody gets everything: not a caller, and not an office. */
@Component
class Limits {
  private final Settings settings;
  private final Clock clock;

  Limits(Settings settings, Clock clock) {
    this.settings = settings;
    this.clock = clock;
  }

  /** Takes one of the tokens of this caller. If there's none left, it says how long it takes until there's one. Otherwise zero. */
  Duration take(String caller) {
    return Duration.ZERO;
  }

  /** Is there still a place for one more call to this office? Whoever hears yes has to \`leave\` afterwards. */
  boolean enter(String office) {
    return true;
  }

  void leave(String office) {
  }
}
`,
  'board/Canary.java': `/** Lets a few passengers try the new version of an office, before everybody gets it. */
@Component
class Canary {

  /** So many of a hundred passengers get the newest version from now on. */
  void open(String office, int percent) {
  }

  int percent(String office) {
    return 0;
  }

  /** Is this passenger one of those who get the newest version? The answer is always the same, for the same percentage. */
  boolean chooses(String office, String passenger) {
    return false;
  }

  /** The lines in the order in which this passenger should get them: first those of the version that they belong to, then the others. */
  List<Line> order(String office, String passenger, List<Line> lines) {
    return lines;
  }
}
`,
  'board/application.properties': PROPERTIES,
}

// ---- One way to do it ----
export const SOLUTION = {
  'board/Switchboard.java': `/** Every call comes in here: /call/fares/prices/NL7 goes to the fares office, as /prices/NL7. */
@RestController
class Switchboard {
  /** Asking twice does no harm with these. That's a promise which everybody has to keep who builds something for the web. */
  private static final Set<HttpMethod> HARMLESS =
      Set.of(HttpMethod.GET, HttpMethod.HEAD, HttpMethod.OPTIONS, HttpMethod.PUT, HttpMethod.DELETE);

  private final Registry registry;
  private final Envelope envelope;
  private final Operator operator;
  private final Limits limits;
  private final Callers callers;
  private final Settings settings;
  private final RestClient client;

  Switchboard(Registry registry, Envelope envelope, Operator operator, Limits limits, Callers callers, Settings settings,
      RestClient.Builder builder) {
    this.registry = registry;
    this.envelope = envelope;
    this.operator = operator;
    this.limits = limits;
    this.callers = callers;
    this.settings = settings;
    this.client = builder.build();
  }

  /** What somebody wants, ready to be sent, and to be sent again. */
  private record Question(String office, String passenger, HttpMethod method, String path, HttpHeaders headers, byte[] body) {
    boolean harmless() { return HARMLESS.contains(method) || headers.containsHeader("Idempotency-Key"); }
  }

  /** With no method in the mapping, it's there for all of them: GET, POST, DELETE, … */
  @RequestMapping("/call/{office}/**")
  ResponseEntity<byte[]> call(@PathVariable String office, HttpMethod method, HttpServletRequest request,
      @RequestHeader HttpHeaders headers) throws IOException {
    String caller = callers.nameOf(request);
    Duration wait = limits.take(caller);
    if (wait.isPositive()) {
      throw new Refused(HttpStatus.TOO_MANY_REQUESTS, "One after the other, please", wait);
    }
    if (!registry.offices().contains(office)) {
      throw new Refused(HttpStatus.NOT_FOUND, "There's no office with the name " + office);
    }
    String passenger = request.getHeader("X-Passenger");
    Question question = new Question(office, passenger == null ? caller : passenger, method, pathOf(request),
        envelope.out(request, office, headers), bodyOf(request));
    if (!limits.enter(office)) {
      throw new Refused(HttpStatus.SERVICE_UNAVAILABLE, "All lines to " + office + " are busy", Duration.ofSeconds(1));
    }
    try {
      return connect(question);
    } finally {
      limits.leave(office);
    }
  }

  /** Everything behind the name of the office, exactly as it came in. */
  private String pathOf(HttpServletRequest request) {
    String all = request.getRequestURI();
    int end = all.indexOf('/', "/call/".length());
    String query = request.getQueryString();
    return (end < 0 ? "/" : all.substring(end)) + (query == null ? "" : "?" + query);
  }

  /** Reads one byte more than allowed, and never the rest. A header can lie about the length, but this can't. */
  private byte[] bodyOf(HttpServletRequest request) throws IOException {
    byte[] body = request.getInputStream().readNBytes(settings.maxBody() + 1);
    if (body.length > settings.maxBody()) {
      throw new Refused(HttpStatus.CONTENT_TOO_LARGE, "The board takes " + settings.maxBody() + " bytes at most");
    }
    return body;
  }

  /** Two lines get a chance at most. With more, a bad day would become a storm. */
  private ResponseEntity<byte[]> connect(Question question) {
    Set<Line> tried = new HashSet<>();
    Refused trouble = new Refused(HttpStatus.SERVICE_UNAVAILABLE, "Nobody is there at " + question.office() + " right now", settings.rest());
    while (tried.size() < 2) {
      Optional<Line> picked = operator.pick(question.office(), tried, question.passenger());
      if (picked.isEmpty()) {
        break;
      }
      Line line = picked.get();
      tried.add(line);
      boolean well = false;
      try {
        ResponseEntity<byte[]> answer = forward(line, question);
        well = !List.of(502, 503, 504).contains(answer.getStatusCode().value());
        return answer;
      } catch (ResourceAccessException e) {
        // The program isn't running, or its whole computer is gone. The second one is a timeout, too, but one before the call.
        boolean nobodyThere = e.getCause() instanceof ConnectException || e.getCause() instanceof HttpConnectTimeoutException;
        trouble = nobodyThere ? new Refused(HttpStatus.BAD_GATEWAY, line.name() + " doesn't pick up")
            : e.getCause() instanceof HttpTimeoutException ? new Refused(HttpStatus.GATEWAY_TIMEOUT, line.name() + " takes too long")
            : new Refused(HttpStatus.BAD_GATEWAY, line.name() + " has hung up");
        // If nobody picked up, nobody has heard the question. Otherwise, only what's harmless is asked again.
        if (!nobodyThere && !question.harmless()) {
          break;
        }
      } finally {
        operator.done(line, well);
      }
    }
    throw trouble;
  }

  private ResponseEntity<byte[]> forward(Line line, Question question) {
    RestClient.RequestBodySpec call = client.method(question.method())
        .uri(URI.create(line.url() + question.path()))
        .headers(headers -> headers.addAll(question.headers()));
    if (question.body().length > 0) {
      call.body(question.body());
    }
    return call.exchange((sent, answer) -> {
      HttpHeaders headers = envelope.back(answer.getHeaders());
      headers.set("X-Request-Id", question.headers().getFirst("X-Request-Id"));
      headers.set("X-Line", line.name());
      return ResponseEntity.status(answer.getStatusCode()).headers(headers).body(answer.getBody().readAllBytes());
    });
  }
}
`,
  'board/Envelope.java': `/** What's written on the outside of a call: its headers. */
@Component
class Envelope {
  /** These are about one cable, and end where it ends. */
  private static final Set<String> ONE_CABLE = Set.of("connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
      "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade", "content-length", "host");

  /** The headers for the office. */
  HttpHeaders out(HttpServletRequest request, String office, HttpHeaders headers) {
    HttpHeaders out = copy(headers);
    // Whatever the caller claims about this may be a lie. We know it better.
    for (String name : headers.headerNames()) {
      String low = name.toLowerCase();
      if (low.startsWith("x-forwarded-") || low.equals("forwarded")) {
        out.remove(name);
      }
    }
    out.set("X-Forwarded-For", request.getRemoteAddr());
    out.set("X-Forwarded-Proto", request.getScheme());
    out.set("X-Forwarded-Host", request.getHeader("Host"));
    out.set("X-Forwarded-Prefix", "/call/" + office);

    String id = headers.getFirst("X-Request-Id");
    if (id == null || !id.matches("[A-Za-z0-9-]{1,64}")) {
      out.set("X-Request-Id", UUID.randomUUID().toString());
    }
    return out;
  }

  /** The headers for the caller, made from those of the office. */
  HttpHeaders back(HttpHeaders headers) {
    return copy(headers);
  }

  private HttpHeaders copy(HttpHeaders headers) {
    Set<String> stay = new HashSet<>(ONE_CABLE);
    // Whoever says \`Connection: X-Hop\` means that X-Hop is about this cable, too.
    for (String value : headers.getOrEmpty("Connection")) {
      for (String name : value.split(",")) {
        stay.add(name.trim().toLowerCase());
      }
    }
    HttpHeaders copy = new HttpHeaders();
    headers.forEach((name, values) -> {
      if (!stay.contains(name.toLowerCase())) {
        values.forEach(value -> copy.add(name, value));
      }
    });
    return copy;
  }
}
`,
  'board/Registry.java': `/** Knows which offices there are, and which lines lead to them right now. */
@Component
class Registry {
  /** A line, and when we last heard from it. */
  private record Heard(Line line, Instant at) {}

  private final Settings settings;
  private final Clock clock;
  private final Map<String, Heard> heard = new ConcurrentHashMap<>();
  private final Set<String> known = ConcurrentHashMap.newKeySet();

  Registry(Settings settings, Clock clock) {
    this.settings = settings;
    this.clock = clock;
    this.known.addAll(settings.fixed().keySet());
  }

  /** The names of all offices that we've ever heard of. */
  Set<String> offices() {
    return new TreeSet<>(known);
  }

  /** All lines to this office, in the order of their names. If nobody is there right now, the list is empty. */
  List<Line> lines(String office) {
    String url = settings.fixed().get(office);
    if (url != null) {
      return List.of(new Line(office, office, url, 1));
    }
    Instant oldest = clock.instant().minus(settings.silence());
    heard.values().removeIf(it -> it.at().isBefore(oldest));
    return heard.values().stream().map(Heard::line)
        .filter(line -> line.office().equals(office))
        .sorted(Comparator.comparing(Line::name))
        .toList();
  }

  /** Only those who know the key may change something here. */
  void checkKey(String key) {
    // \`equals\` stops at the first wrong letter. Whoever measures the time can guess the key letter by letter.
    if (key == null || !MessageDigest.isEqual(key.getBytes(), settings.key().getBytes())) {
      throw new Refused(HttpStatus.FORBIDDEN, "Only for offices that know the key");
    }
  }

  /** An office says: I'm here, and I'm well. It does so every two seconds. */
  void report(Line line) {
    if (blank(line.office()) || blank(line.name()) || line.url() == null || !line.url().matches("https?://[^/?#\\\\s]+")) {
      throw new Refused(HttpStatus.BAD_REQUEST, "An office needs a name, and an address such as http://berths-1:8080");
    }
    known.add(line.office());
    heard.put(line.name(), new Heard(line, clock.instant()));
  }

  /** An office says goodbye. */
  void goodbye(String name) {
    heard.remove(name);
  }

  private boolean blank(String text) {
    return text == null || text.isBlank();
  }
}
`,
  'board/Operator.java': `/** Decides who gets the next call. */
@Component
class Operator {
  private final Registry registry;
  private final Canary canary;
  private final Settings settings;
  private final Clock clock;
  private final Map<Line, AtomicInteger> open = new ConcurrentHashMap<>();
  private final Map<Line, Fuse> fuses = new ConcurrentHashMap<>();
  /** Whose turn it is, for each office. With a single number for all of them, two offices could take turns badly. */
  private final Map<String, AtomicInteger> turns = new ConcurrentHashMap<>();

  Operator(Registry registry, Canary canary, Settings settings, Clock clock) {
    this.registry = registry;
    this.canary = canary;
    this.settings = settings;
    this.clock = clock;
  }

  /**
   * The best line to this office for this passenger, but none of those that have been tried already.
   * From now on, the line has one more open call. So whoever gets one here has to say \`done\` afterwards, whatever happens.
   */
  Optional<Line> pick(String office, Set<Line> tried, String passenger) {
    List<Line> lines = new ArrayList<>(registry.lines(office));
    lines.removeAll(tried);
    int turn = turns.computeIfAbsent(office, it -> new AtomicInteger()).getAndIncrement();
    Collections.rotate(lines, -turn);
    lines.sort(Comparator.comparingInt(this::open)); // Keeps the order of those that are equally busy
    for (Line line : canary.order(office, passenger, lines)) {
      if (fuse(line).enter()) {
        count(line).incrementAndGet();
        return Optional.of(line);
      }
    }
    return Optional.empty();
  }

  /** A call is over. \`well\` says whether the line has done its job. */
  void done(Line line, boolean well) {
    count(line).decrementAndGet();
    if (well) {
      fuse(line).worked();
    } else {
      fuse(line).failed();
    }
  }

  /** How many calls are open on this line right now. */
  int open(Line line) {
    return count(line).get();
  }

  /** The fuse of this line. */
  Fuse fuse(Line line) {
    return fuses.computeIfAbsent(line, it -> new Fuse(clock, settings.failures(), settings.rest()));
  }

  private AtomicInteger count(Line line) {
    return open.computeIfAbsent(line, it -> new AtomicInteger());
  }
}
`,
  'board/Fuse.java': `/** Takes a line out that fails again and again, and lets it back in when it has recovered. */
class Fuse {
  /** IN: all is well. OUT: nobody gets through. TRYING: a single call is on its way, to see whether it works again. */
  enum State { IN, OUT, TRYING }

  private final Clock clock;
  private final int limit;
  private final Duration rest;
  private State state = State.IN;
  private int failures = 0;
  private Instant outSince;

  Fuse(Clock clock, int limit, Duration rest) {
    this.clock = clock;
    this.limit = limit;
    this.rest = rest;
  }

  /** May this call go through? Whoever hears yes must say afterwards how it went: \`worked\` or \`failed\`. */
  synchronized boolean enter() {
    if (state == State.OUT && !clock.instant().isBefore(outSince.plus(rest))) {
      state = State.TRYING;
      return true;
    }
    return state == State.IN;
  }

  synchronized void worked() {
    // A call from before can still end well while the line is out. That doesn't count.
    if (state != State.OUT) {
      state = State.IN;
      failures = 0;
    }
  }

  synchronized void failed() {
    if (state == State.OUT) {
      return;
    }
    failures++;
    if (state == State.TRYING || failures >= limit) {
      state = State.OUT;
      outSince = clock.instant();
    }
  }

  synchronized State state() {
    return state;
  }
}
`,
  'board/FuseTest.java': `/** A clock that only moves when a test turns it. */
class HandClock extends Clock {
  private Instant now = Instant.parse("2027-01-14T10:00:00Z");

  void turn(Duration by) { now = now.plus(by); }

  @Override
  public Instant instant() { return now; }

  @Override
  public ZoneId getZone() { return ZoneOffset.UTC; }

  @Override
  public Clock withZone(ZoneId zone) { return this; }
}

class FuseTest {
  private final HandClock clock = new HandClock();
  private final Fuse fuse = new Fuse(clock, 3, Duration.ofSeconds(5));

  private void fail(int times) {
    for (int i = 0; i < times; i++) {
      assertThat(fuse.enter()).isTrue();
      fuse.failed();
    }
  }

  @Test
  void letsCallsThroughAsLongAsAllIsWell() {
    assertThat(fuse.enter()).isTrue();
    fuse.worked();
    assertThat(fuse.enter()).isTrue();
  }

  @Test
  void isOutAfterThreeFailuresInARow() {
    fail(2);
    assertThat(fuse.state()).isEqualTo(Fuse.State.IN);
    fail(1);
    assertThat(fuse.state()).isEqualTo(Fuse.State.OUT);
    assertThat(fuse.enter()).isFalse();
  }

  @Test
  void startsCountingAgainAfterASuccess() {
    fail(2);
    assertThat(fuse.enter()).isTrue();
    fuse.worked();
    fail(2);
    assertThat(fuse.enter()).isTrue();
  }

  @Test
  void restsForFiveSeconds() {
    fail(3);
    clock.turn(Duration.ofMillis(4999));
    assertThat(fuse.enter()).isFalse();
    clock.turn(Duration.ofMillis(1));
    assertThat(fuse.enter()).isTrue();
  }

  @Test
  void onlyLetsOneCallTry() {
    fail(3);
    clock.turn(Duration.ofSeconds(5));
    assertThat(fuse.enter()).isTrue();
    assertThat(fuse.enter()).isFalse();
    fuse.worked();
    assertThat(fuse.enter()).isTrue();
    assertThat(fuse.enter()).isTrue();
  }

  @Test
  void restsAgainIfTheTryFails() {
    fail(3);
    clock.turn(Duration.ofSeconds(5));
    fail(1);
    clock.turn(Duration.ofSeconds(4));
    assertThat(fuse.enter()).isFalse();
    clock.turn(Duration.ofSeconds(1));
    assertThat(fuse.enter()).isTrue();
  }
}
`,
  'board/Limits.java': `/** Nobody gets everything: not a caller, and not an office. */
@Component
class Limits {
  private final Settings settings;
  private final Clock clock;
  private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();
  private final Map<String, Semaphore> places = new ConcurrentHashMap<>();

  Limits(Settings settings, Clock clock) {
    this.settings = settings;
    this.clock = clock;
  }

  /** Takes one of the tokens of this caller. If there's none left, it says how long it takes until there's one. Otherwise zero. */
  Duration take(String caller) {
    return buckets.computeIfAbsent(caller, name -> new Bucket(settings.rate(), settings.burst(), clock.instant())).take(clock.instant());
  }

  /** Is there still a place for one more call to this office? Whoever hears yes has to \`leave\` afterwards. */
  boolean enter(String office) {
    return places.computeIfAbsent(office, it -> new Semaphore(settings.atOnce())).tryAcquire();
  }

  void leave(String office) {
    places.get(office).release();
  }

  /** The tokens of one caller. They grow back by themselves, and nobody has to do anything for it. */
  private static class Bucket {
    private final double rate;
    private final int burst;
    private double tokens;
    private Instant at;

    Bucket(double rate, int burst, Instant now) {
      this.rate = rate;
      this.burst = burst;
      this.tokens = burst;
      this.at = now;
    }

    synchronized Duration take(Instant now) {
      tokens = Math.min(burst, tokens + rate * Duration.between(at, now).toNanos() / 1e9);
      at = now;
      if (tokens >= 1) {
        tokens--;
        return Duration.ZERO;
      }
      return Duration.ofMillis((long) Math.ceil((1 - tokens) / rate * 1000));
    }
  }
}
`,
  'board/Canary.java': `/** Lets a few passengers try the new version of an office, before everybody gets it. */
@Component
class Canary {
  private final Map<String, Integer> percents = new ConcurrentHashMap<>();

  /** So many of a hundred passengers get the newest version from now on. */
  void open(String office, int percent) {
    if (percent < 0 || percent > 100) {
      throw new Refused(HttpStatus.BAD_REQUEST, "Between 0 and 100, please");
    }
    percents.put(office, percent);
  }

  int percent(String office) {
    return percents.getOrDefault(office, 0);
  }

  /** Is this passenger one of those who get the newest version? The answer is always the same, for the same percentage. */
  boolean chooses(String office, String passenger) {
    // Each passenger has a fixed place between 0 and 99. With more percent, more come in, and nobody drops out.
    int mixed = (office + ":" + passenger).hashCode() * 0x9E3779B1;
    return (mixed >>> 16) % 100 < percent(office);
  }

  /** The lines in the order in which this passenger should get them: first those of the version that they belong to, then the others. */
  List<Line> order(String office, String passenger, List<Line> lines) {
    int newest = lines.stream().mapToInt(Line::version).max().orElse(0);
    boolean chosen = chooses(office, passenger);
    List<Line> order = new ArrayList<>(lines);
    order.sort(Comparator.comparing(line -> (line.version() == newest) != chosen)); // false comes before true
    return order;
  }
}
`,
  'board/application.properties': `${PROPERTIES}
# Nobody waits for ever. And if an office sends the caller somewhere else, the caller should hear that
spring.http.clients.connect-timeout=500ms
spring.http.clients.read-timeout=1s
spring.http.clients.redirects=dont-follow
`,
}
