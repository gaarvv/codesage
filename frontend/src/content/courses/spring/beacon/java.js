// The Java of module 11: Beacon, a server that watches other apps. What's given, what the learner starts with, and one way to do it.
import { file } from '../parts.js'

export const GIVEN = [
  file('BeaconApplication.java', `@SpringBootApplication
@ConfigurationPropertiesScan
class BeaconApplication {
  public static void main(String[] args) {
    SpringApplication.run(BeaconApplication.class, args);
  }
}
`),
  file('Reading.java', `/** One line of the page that an app shows: ships_total{kind="ferry"} 12.0 */
record Reading(String name, Map<String, String> labels, double value) {}

/** What a number was at one moment, in milliseconds. */
record Point(long at, double value) {}

/** One number of an answer, and what it's about: {app=ferry} 0.25 */
record Answer(Map<String, String> labels, double value) {}
`),
  file('Watch.java', `/** What time is it? In a test, it's as late as you say: () -> now. */
interface Watch {
  long millis();
}

@Configuration
class WatchConfig {

  @Bean
  Watch watch() {
    return System::currentTimeMillis;
  }
}
`),
  file('Keeper.java', `/** Goes round the lamp every few seconds: first everybody is visited, and then the alarms are looked at. */
@Component
class Keeper {
  private final Rounds rounds;
  private final Alarms alarms;

  Keeper(Rounds rounds, Alarms alarms) {
    this.rounds = rounds;
    this.alarms = alarms;
  }

  @Scheduled(initialDelayString = "\${beacon.every}", fixedRateString = "\${beacon.every}")
  void round() {
    rounds.visit();
    alarms.look();
  }
}

@Configuration
@EnableScheduling
class KeeperConfig {}
`),
  file('Source.java', `/** Gets the page with the numbers of an app. If the app doesn't answer, that's an exception. */
interface Source {
  String read(String address);
}

/** In production, there are real apps behind the addresses. Nobody waits longer than two seconds for them. */
@Component
@Profile("prod")
class HttpSource implements Source {
  private final RestClient client;

  HttpSource() {
    SimpleClientHttpRequestFactory http = new SimpleClientHttpRequestFactory();
    http.setConnectTimeout(Duration.ofSeconds(1));
    http.setReadTimeout(Duration.ofSeconds(2));
    this.client = RestClient.builder().requestFactory(http).build();
  }

  @Override
  public String read(String address) {
    return client.get().uri(address).retrieve().body(String.class);
  }
}
`),
  file('DemoFleet.java', `/** Three apps that don't exist. They show the same page as a real Spring Boot app, and you can make trouble for them. */
@Component
@Profile("!prod")
class DemoFleet implements Source {
  private final Map<String, DemoApp> apps = new ConcurrentHashMap<>();
  private final Watch watch;

  DemoFleet(Watch watch) {
    this.watch = watch;
  }

  /** http://ferry:8080/actuator/prometheus is the ferry. */
  @Override
  public String read(String address) {
    return app(address.split("/")[2].split(":")[0]).page(watch.millis());
  }

  DemoApp app(String name) {
    return apps.computeIfAbsent(name, it -> new DemoApp(it, watch.millis()));
  }
}

class DemoApp {
  private static final String[] LIMITS = {"0.05", "0.1", "0.25", "0.5", "1.0", "2.5", "+Inf"};
  private final Random random;
  private final double perSecond;
  private String trouble = "none";
  private long started;
  private long last;
  private double[] buckets = new double[7];
  private double good;
  private double bad;
  private double seconds;

  DemoApp(String name, long now) {
    this.random = new Random(name.hashCode());
    this.perSecond = 2 + name.length();
    this.started = now;
    this.last = now;
  }

  synchronized String trouble() {
    return trouble;
  }

  /** none, slow, failing, stopped, or restart, which is over by itself. */
  synchronized void make(String what, long now) {
    if (what.equals("restart")) {
      trouble = "none";
      started = now;
      last = now;
      buckets = new double[7];
      good = 0;
      bad = 0;
      seconds = 0;
    } else {
      trouble = what;
    }
  }

  synchronized String page(long now) {
    if (trouble.equals("stopped")) {
      throw new IllegalStateException("Connection refused");
    }
    work(now);
    String requests = "http_server_requests_seconds";
    String fine = "{method=\\"GET\\",outcome=\\"SUCCESS\\",status=\\"200\\",uri=\\"/trips/{day}\\"";
    StringBuilder page = new StringBuilder("# HELP " + requests + " How long people wait\\n# TYPE " + requests + " histogram\\n");
    for (int i = 0; i < LIMITS.length; i++) {
      page.append(requests + "_bucket" + fine + ",le=\\"" + LIMITS[i] + "\\"} " + buckets[i] + "\\n");
    }
    page.append(requests + "_count" + fine + "} " + good + "\\n" + requests + "_sum" + fine + "} " + seconds + "\\n");
    page.append(requests + "_count{method=\\"GET\\",outcome=\\"SERVER_ERROR\\",status=\\"500\\",uri=\\"/trips/{day}\\"} " + bad + "\\n");
    page.append("# HELP process_uptime_seconds How long it has been running\\n# TYPE process_uptime_seconds gauge\\n");
    page.append("process_uptime_seconds " + (now - started) / 1000.0 + "\\n");
    page.append("jvm_threads_live_threads " + (trouble.equals("slow") ? 200 : 28 + random.nextInt(4)) + "\\n");
    return page.toString();
  }

  /** Everything that people have asked since the last time. */
  private void work(long now) {
    long visitors = Math.round(Math.min(60, (now - last) / 1000.0) * perSecond * (0.8 + 0.4 * random.nextDouble()));
    last = now;
    for (long i = 0; i < visitors; i++) {
      if (trouble.equals("failing") && random.nextInt(3) == 0) {
        bad++;
        continue;
      }
      double wait = trouble.equals("slow") ? 0.6 + 1.6 * random.nextDouble() : 0.02 + 0.2 * random.nextDouble() * random.nextDouble();
      good++;
      seconds += wait;
      for (int k = 0; k < LIMITS.length; k++) {
        if (k == LIMITS.length - 1 || wait <= Double.parseDouble(LIMITS[k])) {
          buckets[k]++;
        }
      }
    }
  }
}
`),
  file('Pager.java', `/** Wakes somebody up. */
interface Pager {

  /** Something is wrong. */
  void ring(String text);

  /** It's over again. */
  void over(String text);
}

/** At your desk, it only writes into the log, and into a book for the page. */
@Component
class LogPager implements Pager {
  record Call(long at, boolean over, String text) {}

  private static final Logger log = LoggerFactory.getLogger(LogPager.class);
  private final List<Call> calls = new CopyOnWriteArrayList<>();
  private final Watch watch;

  LogPager(Watch watch) {
    this.watch = watch;
  }

  @Override
  public void ring(String text) {
    log.error("Ring, ring! {}", text);
    write(new Call(watch.millis(), false, text));
  }

  @Override
  public void over(String text) {
    log.info("Over: {}", text);
    write(new Call(watch.millis(), true, text));
  }

  /** The newest call comes first. */
  private synchronized void write(Call call) {
    calls.add(0, call);
    if (calls.size() > 20) {
      calls.remove(20);
    }
  }

  List<Call> calls() {
    return List.copyOf(calls);
  }
}
`),
  file('Words.java', `/** A question that nobody can understand. */
class BadQuestion extends IllegalArgumentException {
  BadQuestion(String message) {
    super(message);
  }
}

/**
 * Cuts a question into its words, one after the other. You've written one of these for your own language, so this one is given.
 * sum by (app) (rate(ships_total{kind="ferry"}[1m])) > 0.5
 */
class Words {
  private final List<String> words = new ArrayList<>();
  private int at = 0;

  Words(String text) {
    int i = 0;
    while (i < text.length()) {
      char c = text.charAt(i);
      int from = i;
      if (Character.isWhitespace(c)) {
        i++;
        continue;
      }
      if (c == '"') {
        i++;
        while (i < text.length() && text.charAt(i) != '"') {
          i++;
        }
        if (i == text.length()) {
          throw new BadQuestion("A text has no end: " + text.substring(from));
        }
        i++;
      } else if (Character.isLetterOrDigit(c) || c == '_') {
        while (i < text.length() && (Character.isLetterOrDigit(text.charAt(i)) || text.charAt(i) == '_' || text.charAt(i) == '.' || text.charAt(i) == ':')) {
          i++;
        }
      } else if (text.startsWith("==", i)) {
        i += 2;
      } else if ("(){}[],=/<>".indexOf(c) >= 0) {
        i++;
      } else {
        throw new BadQuestion("Nobody knows this sign: " + c);
      }
      words.add(text.substring(from, i));
    }
  }

  /** The next word, without taking it. At the end, that's an empty text. */
  String peek() {
    return at < words.size() ? words.get(at) : "";
  }

  boolean done() {
    return at == words.size();
  }

  /** Takes the next word if it's this one. */
  boolean skip(String word) {
    if (!peek().equals(word)) {
      return false;
    }
    at++;
    return true;
  }

  /** The next word has to be this one. */
  void expect(String word) {
    if (!skip(word)) {
      throw new BadQuestion("There should be " + word + ", but there's " + (done() ? "nothing more" : peek()));
    }
  }

  /** The name of a number, of a label, or something like rate. */
  String name() {
    if (done() || !(Character.isLetter(peek().charAt(0)) || peek().startsWith("_"))) {
      throw new BadQuestion("There should be a name, but there's " + (done() ? "nothing more" : peek()));
    }
    return words.get(at++);
  }

  /** "ferry" becomes ferry. */
  String text() {
    if (!peek().startsWith("\\"")) {
      throw new BadQuestion("There should be a text in quotes, but there's " + (done() ? "nothing more" : peek()));
    }
    String word = words.get(at++);
    return word.substring(1, word.length() - 1);
  }

  double number() {
    try {
      double number = Double.parseDouble(peek());
      at++;
      return number;
    } catch (NumberFormatException e) {
      throw new BadQuestion("There should be a number, but there's " + (done() ? "nothing more" : peek()));
    }
  }

  /** 30s, 5m or 2h, in milliseconds. */
  long time() {
    String word = peek();
    int unit = word.isEmpty() ? -1 : "smh".indexOf(word.charAt(word.length() - 1));
    if (unit < 0 || word.length() < 2 || !word.substring(0, word.length() - 1).chars().allMatch(Character::isDigit)) {
      throw new BadQuestion("There should be a time like 30s or 5m, but there's " + (done() ? "nothing more" : word));
    }
    at++;
    return Long.parseLong(word.substring(0, word.length() - 1)) * List.of(1_000L, 60_000L, 3_600_000L).get(unit);
  }
}
`),
  file('BeaconController.java', `/** One app, and whether it has answered the last time. \`up\` is null if nobody has been there yet. */
record Light(String app, String address, Boolean up) {}

/** A number over time. */
record Curve(Map<String, String> labels, List<Point> points) {}

@RestController
class BeaconController {
  private final BeaconSettings settings;
  private final Store store;
  private final Questions questions;
  private final Alarms alarms;
  private final LogPager pager;
  private final Watch watch;

  BeaconController(BeaconSettings settings, Store store, Questions questions, Alarms alarms, LogPager pager, Watch watch) {
    this.settings = settings;
    this.store = store;
    this.questions = questions;
    this.alarms = alarms;
    this.pager = pager;
    this.watch = watch;
  }

  @GetMapping("/lights")
  List<Light> lights() {
    long now = watch.millis();
    return new TreeMap<>(settings.targets()).entrySet().stream()
        .map(target -> new Light(target.getKey(), target.getValue(), store.find("up", Map.of("app", target.getKey())).stream()
            .flatMap(series -> series.at(now).stream())
            .map(point -> point.value() == 1)
            .findFirst().orElse(null)))
        .toList();
  }

  /** What is it right now? */
  @GetMapping("/ask")
  List<Answer> ask(@RequestParam String q) {
    return questions.read(q).at(watch.millis());
  }

  /** What was it over the last minutes? That's the same question, asked for many moments. */
  @GetMapping("/curve")
  List<Curve> curve(@RequestParam String q, @RequestParam(defaultValue = "5") int minutes, @RequestParam(defaultValue = "30") int steps) {
    Question question = questions.read(q);
    long now = watch.millis();
    Map<Map<String, String>, List<Point>> points = new LinkedHashMap<>();
    for (int i = steps; i >= 0; i--) {
      long at = now - i * (minutes * 60_000L / steps);
      question.at(at).forEach(answer -> points.computeIfAbsent(answer.labels(), it -> new ArrayList<>()).add(new Point(at, answer.value())));
    }
    return points.entrySet().stream().map(line -> new Curve(line.getKey(), line.getValue())).toList();
  }

  @GetMapping("/alarms")
  List<Alarm> alarms() {
    return alarms.all();
  }

  @PostMapping("/alarms/{name}/quiet")
  void quiet(@PathVariable String name, @RequestParam int minutes) {
    alarms.quiet(name, Duration.ofMinutes(minutes));
  }

  @GetMapping("/calls")
  List<LogPager.Call> calls() {
    return pager.calls();
  }

  @ExceptionHandler(BadQuestion.class)
  ResponseEntity<Map<String, String>> notUnderstood(BadQuestion e) {
    return ResponseEntity.badRequest().body(Map.of("detail", e.getMessage()));
  }
}

/** The buttons under the ships. In production, there are no such buttons. */
@RestController
@Profile("!prod")
class TroubleController {
  private final DemoFleet fleet;
  private final Watch watch;

  TroubleController(DemoFleet fleet, Watch watch) {
    this.fleet = fleet;
    this.watch = watch;
  }

  @GetMapping("/trouble/{app}")
  String trouble(@PathVariable String app) {
    return fleet.app(app).trouble();
  }

  @PostMapping("/trouble/{app}/{what}")
  void trouble(@PathVariable String app, @PathVariable String what) {
    fleet.app(app).make(what, watch.millis());
  }
}
`),
  file('application.properties', `beacon.every=2s
beacon.keep=10m
beacon.max-series=2000

# Somebody is woken up if one of these has an answer for so long.
beacon.alarms.gone.when=up == 0
beacon.alarms.gone.lasting=10s
beacon.alarms.failing.when=sum by (app) (rate(http_server_requests_seconds_count{outcome="SERVER_ERROR"}[30s])) / sum by (app) (rate(http_server_requests_seconds_count[30s])) > 0.1
beacon.alarms.failing.lasting=10s
beacon.alarms.slow.when=p95 by (app) (http_server_requests_seconds[30s]) > 0.5
beacon.alarms.slow.lasting=10s

# A beacon that goes round no more should be started again. Apps that are down can't be helped that way.
management.endpoints.web.exposure.include=health,prometheus
management.endpoint.health.group.liveness.include=livenessState,rounds
`),
  file('application-default.properties', `# This file is only read if no profile is active. These three apps don't exist: DemoFleet plays them.
beacon.targets.crane=http://crane:8080/actuator/prometheus
beacon.targets.ferry=http://ferry:8080/actuator/prometheus
beacon.targets.kiosk=http://kiosk:8080/actuator/prometheus
`),
  file('application-prod.properties', `# To begin with, it watches itself. Add your own apps below: the name first, and then the address of their numbers.
beacon.every=15s
beacon.keep=6h
beacon.targets.beacon=http://localhost:8080/actuator/prometheus
# Without this line, there's only an average, and no p95.
management.metrics.distribution.percentiles-histogram.http.server.requests=true
`),
]

export const START = {
  'BeaconSettings.java': `/** Everything that begins with beacon. in the settings. */
@ConfigurationProperties("beacon")
record BeaconSettings(Duration every, Duration keep, int maxSeries, Map<String, String> targets, Map<String, Rule> alarms) {}

/** An alarm: a question, and for how long it has to have an answer until somebody is woken up. */
record Rule(String when, Duration lasting) {}
`,
  'TextFormat.java': `/**
 * Reads the page with the numbers of an app. It looks like this:
 *
 *   # HELP ships_total Ships that have come in
 *   ships_total{kind="ferry",berth="4"} 12.0
 *   jvm_threads_live_threads 31.0
 *
 * Lines with a # are for people. In a text between quotes, there can be anything, also { and } and commas.
 * A \\" in it means a quote, a \\\\ means one \\, and a \\n means a new line. The value can also be NaN, +Inf or -Inf.
 * Behind it, there may be a time, which we don't need. If one line makes no sense, nothing on the page is believed:
 * that's an IllegalArgumentException, with the number of the line.
 */
@Component
class TextFormat {

  List<Reading> read(String page) {
    return List.of();
  }

  /** "0.25", "1.0E-4", "NaN" or "+Inf". */
  static double number(String text) {
    return Double.parseDouble(text);
  }
}
`,
  'Store.java': `/** One number over time, for example ships_total{app="calder", kind="ferry"}. It only has room for so many points. */
class Series {
  private final Map<String, String> labels;

  Series(Map<String, String> labels, int room, long fresh) {
    this.labels = labels;
  }

  Map<String, String> labels() {
    return labels;
  }

  /** If there's no room left, the new point takes the place of the oldest one. */
  void add(long at, double value) {

  }

  /** What was it at this time? The newest point up to then, unless it's older than \`fresh\`. */
  Optional<Point> at(long time) {
    return Optional.empty();
  }

  /** All points after \`from\` and up to \`to\`, the oldest first. */
  List<Point> between(long from, long to) {
    return List.of();
  }

  /** When was the last time that somebody added something? */
  long last() {
    return 0;
  }
}

/** All the numbers of all the apps. */
@Component
class Store {
  private final BeaconSettings settings;

  Store(BeaconSettings settings) {
    this.settings = settings;
  }

  /**
   * The same name with the same labels is always the same series.
   * If there are already \`maxSeries\` of them, there's no new one. The old ones go on.
   */
  void add(Reading reading, long at) {

  }

  /** Every series with this name that has all of these labels. It may have others as well. */
  List<Series> find(String name, Map<String, String> labels) {
    return List.of();
  }

  /** Throws out every series that has heard nothing new for longer than \`keep\`. */
  void forget(long now) {

  }

  int size() {
    return 0;
  }
}
`,
  'Rounds.java': `/** Visits every app, reads its numbers, and stores them. */
@Component
class Rounds {
  private final BeaconSettings settings;
  private final Source source;
  private final TextFormat format;
  private final Store store;
  private final Watch watch;

  Rounds(BeaconSettings settings, Source source, TextFormat format, Store store, Watch watch) {
    this.settings = settings;
    this.source = source;
    this.format = format;
    this.store = store;
    this.watch = watch;
  }

  /**
   * One round. Every number gets the label \`app\`, so that you know who has said it.
   * And there's one more for each app: up{app="ferry"} is 1 if everything went well, and otherwise 0.
   * Whatever is wrong with one of them, the others are visited as well.
   */
  void visit() {

  }

  /** When was the last round? */
  long last() {
    return watch.millis();
  }
}

/** Is the beacon still going round? If it has missed three rounds, it's down. */
@Component
class RoundsHealthIndicator implements HealthIndicator {
  private final Rounds rounds;

  RoundsHealthIndicator(Rounds rounds) {
    this.rounds = rounds;
  }

  @Override
  public Health health() {
    return Health.up().build();
  }
}
`,
  'Rates.java': `/** What the points of a counter say about a piece of time. */
class Rates {

  /**
   * By how much has it gone up, from the first point to the last?
   * A counter never goes down, unless its app was started again. Then it has begun from zero.
   * From a single point, or from none, you can't tell.
   */
  static OptionalDouble increase(List<Point> points) {
    return OptionalDouble.empty();
  }

  /** The same for each second. */
  static OptionalDouble rate(List<Point> points) {
    return OptionalDouble.empty();
  }
}
`,
  'RatesTest.java': `class RatesTest {

  /** points(10, 25) has a 10 at second 0, and a 25 at second 10. */
  private static List<Point> points(double... values) {
    List<Point> points = new ArrayList<>();
    for (int i = 0; i < values.length; i++) {
      points.add(new Point(1_000_000 + i * 10_000, values[i]));
    }
    return points;
  }

  @Test
  void goesUpByFifteen() {
    assertEquals(15.0, Rates.increase(points(10, 25)).orElseThrow());
  }

}
`,
  'Questions.java': `/** Something that has an answer at any time: a list of numbers, each with its labels. */
interface Question {
  List<Answer> at(long time);
}

/**
 * Makes a Question out of a text. So far, it only understands the name of a number. This is all it should know:
 *
 *   ships_total{app="calder", kind="ferry"}     what it is right now, for every series that fits
 *   increase(ships_total{kind="ferry"}[1m])     by how much it has gone up in the last minute
 *   rate(ships_total[1m])                       the same for each second
 *   sum by (app, kind) (…)                      adds up all that have the same app and kind
 *   sum(…)                                      adds up everything
 *   … / …                                       divides the ones with the same labels
 *   … > 0.5    … < 0.5    … == 0                only those for which it's true
 *   p95 by (app) (waiting_seconds[1m])          95 % were quicker than this. There's also p50 and p99
 */
@Component
class Questions {
  private final Store store;

  Questions(Store store) {
    this.store = store;
  }

  Question read(String text) {
    Words words = new Words(text);
    String name = words.name();
    if (!words.done()) {
      throw new BadQuestion("So far, I only understand the name of a number");
    }
    return time -> store.find(name, Map.of()).stream()
        .flatMap(series -> series.at(time).stream().map(point -> new Answer(series.labels(), point.value())))
        .toList();
  }
}
`,
  'Histogram.java': `/** How long do people wait? An app doesn't remember every single one. It only counts how many were under each limit. */
class Histogram {

  /**
   * With q = 0.95, the time that 95 % didn't have to wait for longer.
   * The buckets say how many had to wait at most so long: {0.1=50, 0.5=90, +Inf=100}.
   * In a bucket, everybody is spread evenly. The first one begins at 0. If the answer is above the last
   * limit, nobody knows how far, so it's that limit. If nobody has waited at all, there's no answer.
   */
  static OptionalDouble quantile(double q, SortedMap<Double, Double> buckets) {
    return OptionalDouble.empty();
  }
}
`,
  'Alarms.java': `/** An alarm that's on, and since when. \`state\` is WAITING until it has lasted for long enough, and then RINGING. */
record Alarm(String name, Map<String, String> labels, String state, long since, double value) {}

/**
 * After every round, each question from the settings is asked. Every answer is an alarm of its own: "slow" can be on for
 * the ferry and for the kiosk. At first, it only waits. If it's still there after \`lasting\`, the pager rings, once.
 * When it's gone, the pager says that it's over, but only if it has rung before.
 */
@Component
class Alarms {
  private final BeaconSettings settings;
  private final Questions questions;
  private final Pager pager;
  private final Watch watch;

  Alarms(BeaconSettings settings, Questions questions, Pager pager, Watch watch) {
    this.settings = settings;
    this.questions = questions;
    this.pager = pager;
    this.watch = watch;
  }

  void look() {

  }

  /** All that are waiting or ringing right now. */
  List<Alarm> all() {
    return List.of();
  }

  /** For so long, the pager doesn't ring for this alarm. If it's still on afterwards, it does. */
  void quiet(String name, Duration time) {

  }
}
`,
}

export const SOLUTION = {
  'BeaconSettings.java': `/** Everything that begins with beacon. in the settings. */
@Validated
@ConfigurationProperties("beacon")
record BeaconSettings(
    @DefaultValue("15s") Duration every,
    @DefaultValue("1h") Duration keep,
    @Positive @DefaultValue("5000") int maxSeries,
    @NotEmpty Map<String, String> targets,
    @DefaultValue Map<String, @Valid Rule> alarms) {

  BeaconSettings {
    if (every.compareTo(Duration.ofSeconds(1)) < 0) {
      throw new IllegalArgumentException("beacon.every must be at least 1s, but it is " + every);
    }
    if (keep.compareTo(every) < 0) {
      throw new IllegalArgumentException("beacon.keep must not be shorter than beacon.every, but it is " + keep);
    }
  }
}

/** An alarm: a question, and for how long it has to have an answer until somebody is woken up. */
record Rule(@NotBlank String when, @DefaultValue("1m") Duration lasting) {}
`,
  'TextFormat.java': `/** Reads the page with the numbers of an app: ships_total{kind="ferry",berth="4"} 12.0 */
@Component
class TextFormat {

  List<Reading> read(String page) {
    List<Reading> readings = new ArrayList<>();
    String[] lines = page.split("\\n");
    for (int i = 0; i < lines.length; i++) {
      String line = lines[i].strip();
      if (line.isEmpty() || line.startsWith("#")) {
        continue;
      }
      try {
        readings.add(readLine(line));
      } catch (RuntimeException e) {
        throw new IllegalArgumentException("Line " + (i + 1) + " makes no sense: " + line);
      }
    }
    return readings;
  }

  private Reading readLine(String line) {
    int at = 0;
    while (line.charAt(at) != '{' && line.charAt(at) != ' ') {
      at++;
    }
    String name = line.substring(0, at);
    Map<String, String> labels = new TreeMap<>();
    if (line.charAt(at) == '{') {
      at++;
      while (line.charAt(at) != '}') {
        int equals = line.indexOf("=\\"", at);
        String label = line.substring(at, equals).strip();
        StringBuilder text = new StringBuilder();
        at = equals + 2;
        while (line.charAt(at) != '"') {
          if (line.charAt(at) == '\\\\') {
            at++;
            text.append(line.charAt(at) == 'n' ? '\\n' : line.charAt(at));
          } else {
            text.append(line.charAt(at));
          }
          at++;
        }
        labels.put(label, text.toString());
        at++;
        if (line.charAt(at) == ',') {
          at++;
        } else if (line.charAt(at) != '}') {
          throw new IllegalArgumentException("Between two labels, there has to be a comma");
        }
      }
      at++;
    }
    if (name.isEmpty()) {
      throw new IllegalArgumentException("There's no name");
    }
    return new Reading(name, labels, number(line.substring(at).strip().split(" ")[0]));
  }

  /** "0.25", "1.0E-4", "NaN" or "+Inf". */
  static double number(String text) {
    return switch (text) {
      case "+Inf" -> Double.POSITIVE_INFINITY;
      case "-Inf" -> Double.NEGATIVE_INFINITY;
      case "NaN" -> Double.NaN;
      default -> Double.parseDouble(text);
    };
  }
}
`,
  'Store.java': `/** One number over time: a ring. When it's full, the newest point takes the place of the oldest. */
class Series {
  private final Map<String, String> labels;
  private final long[] times;
  private final double[] values;
  private final long fresh;
  private int next = 0;
  private int size = 0;

  Series(Map<String, String> labels, int room, long fresh) {
    this.labels = labels;
    this.times = new long[room];
    this.values = new double[room];
    this.fresh = fresh;
  }

  Map<String, String> labels() {
    return labels;
  }

  synchronized void add(long at, double value) {
    times[next] = at;
    values[next] = value;
    next = (next + 1) % times.length;
    size = Math.min(size + 1, times.length);
  }

  /** Where the point is that's \`back\` places older than the newest one. */
  private int place(int back) {
    return Math.floorMod(next - 1 - back, times.length);
  }

  synchronized Optional<Point> at(long time) {
    for (int back = 0; back < size; back++) {
      int i = place(back);
      if (times[i] <= time) {
        return time - times[i] <= fresh ? Optional.of(new Point(times[i], values[i])) : Optional.empty();
      }
    }
    return Optional.empty();
  }

  synchronized List<Point> between(long from, long to) {
    List<Point> points = new ArrayList<>();
    for (int back = 0; back < size && times[place(back)] > from; back++) {
      int i = place(back);
      if (times[i] <= to) {
        points.add(new Point(times[i], values[i]));
      }
    }
    Collections.reverse(points);
    return points;
  }

  synchronized long last() {
    return times[place(0)];
  }
}

/** All the numbers of all the apps. */
@Component
class Store {
  private static final Logger log = LoggerFactory.getLogger(Store.class);
  private final Map<String, Map<Map<String, String>, Series>> names = new ConcurrentHashMap<>();
  private final AtomicInteger size = new AtomicInteger();
  private final int most;
  private final int room;
  private final long keep;
  private final long fresh;

  Store(BeaconSettings settings) {
    this.most = settings.maxSeries();
    this.keep = settings.keep().toMillis();
    this.room = (int) (keep / settings.every().toMillis()) + 1;
    this.fresh = 4 * settings.every().toMillis();
  }

  synchronized void add(Reading reading, long at) {
    Map<Map<String, String>, Series> all = names.computeIfAbsent(reading.name(), it -> new ConcurrentHashMap<>());
    Series series = all.get(reading.labels());
    if (series == null) {
      if (size.get() >= most) {
        log.warn("There's no room for {}{}", reading.name(), reading.labels());
        return;
      }
      series = new Series(reading.labels(), room, fresh);
      all.put(reading.labels(), series);
      size.incrementAndGet();
    }
    series.add(at, reading.value());
  }

  List<Series> find(String name, Map<String, String> labels) {
    return names.getOrDefault(name, Map.of()).values().stream()
        .filter(series -> series.labels().entrySet().containsAll(labels.entrySet()))
        .toList();
  }

  synchronized void forget(long now) {
    names.values().forEach(all -> all.values().removeIf(series -> now - series.last() > keep));
    names.values().removeIf(Map::isEmpty);
    size.set(names.values().stream().mapToInt(Map::size).sum());
  }

  int size() {
    return size.get();
  }
}
`,
  'Rounds.java': `/** Visits every app, reads its numbers, and stores them. */
@Component
class Rounds {
  private static final Logger log = LoggerFactory.getLogger(Rounds.class);
  private final BeaconSettings settings;
  private final Source source;
  private final TextFormat format;
  private final Store store;
  private final Watch watch;
  private final MeterRegistry registry;
  private volatile long last;

  Rounds(BeaconSettings settings, Source source, TextFormat format, Store store, Watch watch, MeterRegistry registry) {
    this.settings = settings;
    this.source = source;
    this.format = format;
    this.store = store;
    this.watch = watch;
    this.registry = registry;
    this.last = watch.millis();
  }

  void visit() {
    settings.targets().forEach(this::visit);
    last = watch.millis();
    store.forget(last);
  }

  private void visit(String app, String address) {
    long now = watch.millis();
    boolean up = false;
    try {
      for (Reading reading : format.read(source.read(address))) {
        Map<String, String> labels = new TreeMap<>(reading.labels());
        labels.put("app", app);
        store.add(new Reading(reading.name(), labels, reading.value()), now);
      }
      up = true;
    } catch (RuntimeException e) {
      log.warn("No numbers from {}: {}", app, e.getMessage());
    }
    store.add(new Reading("up", Map.of("app", app), up ? 1 : 0), now);
    registry.counter("beacon.visits", "outcome", up ? "ok" : "failed").increment();
  }

  long last() {
    return last;
  }
}

/** Is the beacon still going round? If it has missed three rounds, it's down. */
@Component
class RoundsHealthIndicator implements HealthIndicator {
  private final Rounds rounds;
  private final Watch watch;
  private final Duration every;

  RoundsHealthIndicator(Rounds rounds, Watch watch, BeaconSettings settings) {
    this.rounds = rounds;
    this.watch = watch;
    this.every = settings.every();
  }

  @Override
  public Health health() {
    long quiet = watch.millis() - rounds.last();
    Health.Builder health = quiet > 3 * every.toMillis() ? Health.down() : Health.up();
    return health.withDetail("quietForSeconds", quiet / 1000).build();
  }
}
`,
  'Rates.java': `/** What the points of a counter say about a piece of time. */
class Rates {

  static OptionalDouble increase(List<Point> points) {
    if (points.size() < 2) {
      return OptionalDouble.empty();
    }
    double sum = 0;
    for (int i = 1; i < points.size(); i++) {
      double before = points.get(i - 1).value();
      double now = points.get(i).value();
      sum += now >= before ? now - before : now;
    }
    return OptionalDouble.of(sum);
  }

  static OptionalDouble rate(List<Point> points) {
    OptionalDouble increase = increase(points);
    if (increase.isEmpty()) {
      return increase;
    }
    long millis = points.getLast().at() - points.getFirst().at();
    return OptionalDouble.of(increase.getAsDouble() / (millis / 1000.0));
  }
}
`,
  'RatesTest.java': `class RatesTest {

  /** points(10, 25) has a 10 at second 0, and a 25 at second 10. */
  private static List<Point> points(double... values) {
    List<Point> points = new ArrayList<>();
    for (int i = 0; i < values.length; i++) {
      points.add(new Point(1_000_000 + i * 10_000, values[i]));
    }
    return points;
  }

  @Test
  void goesUpByFifteen() {
    assertEquals(15.0, Rates.increase(points(10, 25)).orElseThrow());
  }

  @Test
  void addsUpAllTheSteps() {
    assertEquals(40.0, Rates.increase(points(10, 25, 25, 50)).orElseThrow());
  }

  @Test
  void beginsFromZeroAfterARestart() {
    assertEquals(28.0, Rates.increase(points(100, 120, 5, 8)).orElseThrow());
  }

  @Test
  void countsForEachSecond() {
    assertEquals(2.0, Rates.rate(points(10, 25, 50)).orElseThrow());
  }

  @Test
  void aRestartIsNoReasonForARateBelowZero() {
    assertEquals(0.4, Rates.rate(points(100, 4)).orElseThrow());
  }

  @Test
  void standsStill() {
    assertEquals(0.0, Rates.rate(points(7, 7, 7)).orElseThrow());
  }

  @Test
  void saysNothingAboutASinglePoint() {
    assertTrue(Rates.increase(points()).isEmpty());
    assertTrue(Rates.increase(points(3)).isEmpty());
    assertTrue(Rates.rate(points(3)).isEmpty());
  }
}
`,
  'Questions.java': `/** Something that has an answer at any time: a list of numbers, each with its labels. */
interface Question {
  List<Answer> at(long time);
}

/** Makes a Question out of a text such as sum by (app) (rate(ships_total{kind="ferry"}[1m])) > 0.5 */
@Component
class Questions {
  private final Store store;

  Questions(Store store) {
    this.store = store;
  }

  Question read(String text) {
    Words words = new Words(text);
    Question question = compared(words);
    if (!words.done()) {
      throw new BadQuestion("Nobody knows what this is doing here: " + words.peek());
    }
    return question;
  }

  /** … > 0.5 */
  private Question compared(Words words) {
    Question left = divided(words);
    String sign = words.peek();
    if (!Set.of(">", "<", "==").contains(sign)) {
      return left;
    }
    words.expect(sign);
    double limit = words.number();
    return time -> left.at(time).stream().filter(answer -> switch (sign) {
      case ">" -> answer.value() > limit;
      case "<" -> answer.value() < limit;
      default -> answer.value() == limit;
    }).toList();
  }

  /** … / … */
  private Question divided(Words words) {
    Question left = part(words);
    while (words.skip("/")) {
      Question above = left;
      Question below = part(words);
      left = time -> {
        Map<Map<String, String>, Double> by = new HashMap<>();
        below.at(time).forEach(answer -> by.put(answer.labels(), answer.value()));
        return above.at(time).stream()
            .filter(answer -> by.getOrDefault(answer.labels(), 0.0) != 0)
            .map(answer -> new Answer(answer.labels(), answer.value() / by.get(answer.labels())))
            .toList();
      };
    }
    return left;
  }

  private Question part(Words words) {
    if (words.skip("(")) {
      Question inside = compared(words);
      words.expect(")");
      return inside;
    }
    String name = words.name();
    return switch (name) {
      case "increase" -> over(words, Rates::increase);
      case "rate" -> over(words, Rates::rate);
      case "sum" -> sum(words);
      case "p50", "p95", "p99" -> quantile(words, Integer.parseInt(name.substring(1)) / 100.0);
      default -> {
        Map<String, String> labels = labels(words);
        yield time -> store.find(name, labels).stream()
            .flatMap(series -> series.at(time).stream().map(point -> new Answer(series.labels(), point.value())))
            .toList();
      }
    };
  }

  /** {app="calder", kind="ferry"}, or nothing at all */
  private Map<String, String> labels(Words words) {
    Map<String, String> labels = new TreeMap<>();
    if (words.skip("{")) {
      while (!words.skip("}")) {
        String name = words.name();
        words.expect("=");
        labels.put(name, words.text());
        if (!words.peek().equals("}")) {
          words.expect(",");
        }
      }
    }
    return labels;
  }

  /** (ships_total{kind="ferry"}[1m]) */
  private Question over(Words words, Function<List<Point>, OptionalDouble> what) {
    words.expect("(");
    Question question = window(words, "", what);
    words.expect(")");
    return question;
  }

  /** ships_total{kind="ferry"}[1m] */
  private Question window(Words words, String ending, Function<List<Point>, OptionalDouble> what) {
    String name = words.name() + ending;
    Map<String, String> labels = labels(words);
    words.expect("[");
    long millis = words.time();
    words.expect("]");
    return time -> {
      List<Answer> answers = new ArrayList<>();
      for (Series series : store.find(name, labels)) {
        what.apply(series.between(time - millis, time)).ifPresent(value -> answers.add(new Answer(series.labels(), value)));
      }
      return answers;
    };
  }

  /** sum by (app) (…) */
  private Question sum(Words words) {
    List<String> by = by(words);
    words.expect("(");
    Question inside = compared(words);
    words.expect(")");
    return time -> groups(inside.at(time), by).entrySet().stream()
        .map(group -> new Answer(group.getKey(), group.getValue().stream().mapToDouble(Answer::value).sum()))
        .toList();
  }

  private List<String> by(Words words) {
    List<String> names = new ArrayList<>();
    if (words.skip("by")) {
      words.expect("(");
      do {
        names.add(words.name());
      } while (words.skip(","));
      words.expect(")");
    }
    return names;
  }

  /** All the answers that have the same of these labels are one group. */
  private static Map<Map<String, String>, List<Answer>> groups(List<Answer> answers, List<String> by) {
    return answers.stream().collect(Collectors.groupingBy(answer -> {
      Map<String, String> labels = new TreeMap<>(answer.labels());
      labels.keySet().retainAll(by);
      return labels;
    }));
  }

  /** p95 by (app) (waiting_seconds[1m]) looks at the buckets: waiting_seconds_bucket{le="0.5"} */
  private Question quantile(Words words, double q) {
    List<String> by = by(words);
    words.expect("(");
    Question buckets = window(words, "_bucket", Rates::increase);
    words.expect(")");
    return time -> {
      List<Answer> answers = new ArrayList<>();
      groups(buckets.at(time), by).forEach((labels, group) -> {
        SortedMap<Double, Double> counts = new TreeMap<>();
        group.forEach(answer -> counts.merge(TextFormat.number(answer.labels().get("le")), answer.value(), Double::sum));
        Histogram.quantile(q, counts).ifPresent(value -> answers.add(new Answer(labels, value)));
      });
      return answers;
    };
  }
}
`,
  'Histogram.java': `/** How long do people wait? An app doesn't remember every single one. It only counts how many were under each limit. */
class Histogram {

  static OptionalDouble quantile(double q, SortedMap<Double, Double> buckets) {
    if (buckets.isEmpty() || buckets.get(buckets.lastKey()) == 0) {
      return OptionalDouble.empty();
    }
    double wanted = q * buckets.get(buckets.lastKey());
    double limitBefore = 0;
    double countBefore = 0;
    for (Map.Entry<Double, Double> bucket : buckets.entrySet()) {
      double limit = bucket.getKey();
      double count = bucket.getValue();
      if (count >= wanted) {
        if (limit == Double.POSITIVE_INFINITY) {
          return OptionalDouble.of(limitBefore);
        }
        double share = count == countBefore ? 1 : (wanted - countBefore) / (count - countBefore);
        return OptionalDouble.of(limitBefore + share * (limit - limitBefore));
      }
      limitBefore = limit;
      countBefore = count;
    }
    return OptionalDouble.of(limitBefore);
  }
}
`,
  'Alarms.java': `/** An alarm that's on, and since when. \`state\` is WAITING until it has lasted for long enough, and then RINGING. */
record Alarm(String name, Map<String, String> labels, String state, long since, double value) {

  String text() {
    return name + " " + labels + ", " + Math.round(value * 1000) / 1000.0;
  }
}

@Component
class Alarms {
  /** One alarm of one app. */
  private record Key(String name, Map<String, String> labels) {}

  private static final Logger log = LoggerFactory.getLogger(Alarms.class);
  private final BeaconSettings settings;
  private final Map<String, Question> questions = new TreeMap<>();
  private final Pager pager;
  private final Watch watch;
  private final Map<Key, Alarm> on = new LinkedHashMap<>();
  private final Map<String, Long> quietUntil = new HashMap<>();

  /** A question that nobody understands stops the app right here, and not at three in the morning. */
  Alarms(BeaconSettings settings, Questions questions, Pager pager, Watch watch) {
    this.settings = settings;
    this.pager = pager;
    this.watch = watch;
    settings.alarms().forEach((name, rule) -> this.questions.put(name, questions.read(rule.when())));
  }

  synchronized void look() {
    long now = watch.millis();
    Set<Key> seen = new HashSet<>();
    questions.forEach((name, question) -> {
      for (Answer answer : question.at(now)) {
        Key key = new Key(name, answer.labels());
        seen.add(key);
        Alarm before = on.get(key);
        Alarm alarm = new Alarm(name, answer.labels(), before == null ? "WAITING" : before.state(), before == null ? now : before.since(), answer.value());
        on.put(key, ringIfItsTime(alarm, now));
      }
    });
    for (Key key : List.copyOf(on.keySet())) {
      if (!seen.contains(key) && isOver(on.get(key))) {
        on.remove(key);
      }
    }
  }

  private Alarm ringIfItsTime(Alarm alarm, long now) {
    boolean lasted = now - alarm.since() >= settings.alarms().get(alarm.name()).lasting().toMillis();
    boolean quiet = quietUntil.getOrDefault(alarm.name(), 0L) > now;
    if (alarm.state().equals("RINGING") || !lasted || quiet || !tell(() -> pager.ring(alarm.text()))) {
      return alarm;
    }
    return new Alarm(alarm.name(), alarm.labels(), "RINGING", alarm.since(), alarm.value());
  }

  private boolean isOver(Alarm alarm) {
    return !alarm.state().equals("RINGING") || tell(() -> pager.over(alarm.text()));
  }

  /** If nobody could be reached, we try it again after the next round. */
  private boolean tell(Runnable call) {
    try {
      call.run();
      return true;
    } catch (RuntimeException e) {
      log.error("The pager is broken", e);
      return false;
    }
  }

  synchronized List<Alarm> all() {
    return List.copyOf(on.values());
  }

  synchronized void quiet(String name, Duration time) {
    quietUntil.put(name, watch.millis() + time.toMillis());
  }
}
`,
}
