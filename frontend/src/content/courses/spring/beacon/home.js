// What Beacon gets at home: a night in a second, a thousand pages nobody has seen before, eight real threads, and
// a beacon that looks at itself over a real network. And a box for it, with a second one that watches the first.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Watch real apps',
  'Without a profile, Beacon plays with three ships that don’t exist. With the profile `prod`, it goes out to real apps. The first one it knows is itself:',
  code('mvn spring-boot:run -Dspring-boot.run.profiles=prod'),
  'Any Spring Boot app can be the next. It needs `spring-boot-starter-actuator` and `micrometer-registry-prometheus` in its `pom.xml`, and these two lines in its `application.properties`:',
  code('management.endpoints.web.exposure.include=health,prometheus\nmanagement.metrics.distribution.percentiles-histogram.http.server.requests=true'),
  'Then tell Beacon where it is. You can write it into `application-prod.properties`, or say it once, when you start Beacon:',
  code('BEACON_TARGETS_SHOP=http://localhost:8081/actuator/prometheus mvn spring-boot:run -Dspring-boot.run.profiles=prod'),
  'It doesn’t have to be a Spring Boot app. Thousands of programs show their numbers in this format: Redis, Postgres, your router, and Prometheus itself.',
  '## Ask it something',
  code('curl -G http://localhost:8080/ask --data-urlencode \'q=p95 by (app, uri) (http_server_requests_seconds[1m])\''),
  code('curl -G http://localhost:8080/ask --data-urlencode \'q=sum by (app) (jvm_memory_used_bytes{area="heap"})\''),
  '## Two that watch each other',
  'If Beacon itself goes down, nobody rings. So `compose.yaml` starts two of them, and each one watches the other:',
  code('docker compose up --build'),
  'Open http://localhost:8080. Then stop the second one, and wait for the bell:',
  code('docker compose stop second'),
]

/** Two boxes from one image. */
const COMPOSE = `# Two beacons. Each one watches itself and the other.
services:
  first:
    build: .
    image: beacon
    ports: ["8080:8080"]
    environment:
      SPRING_PROFILES_ACTIVE: prod
      BEACON_EVERY: 5s
      BEACON_TARGETS_SECOND: http://second:8080/actuator/prometheus
    mem_limit: 384m
    restart: unless-stopped
    healthcheck: &health
      test: curl -fs http://localhost:8080/actuator/health/liveness
      interval: 10s
      start_period: 30s
  second:
    image: beacon
    depends_on: [first]
    ports: ["8081:8080"]
    environment:
      SPRING_PROFILES_ACTIVE: prod
      BEACON_EVERY: 5s
      BEACON_TARGETS_FIRST: http://first:8080/actuator/prometheus
    mem_limit: 384m
    restart: unless-stopped
    healthcheck: *health
`

const DOCKERFILE = `FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src src
RUN mvn -B package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system beacon
COPY --from=build /build/target/*.jar app.jar
USER beacon
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
`

export const HOME = [
  file('Dockerfile', DOCKERFILE),
  file('compose.yaml', COMPOSE),
  file('QuietNightTest.java', `/** Eight hours in a second. Nobody should be woken up more often than they have to be. */
class QuietNightTest {
  private static final long EVERY = 15_000;
  private long now = 1_800_000_000_000L;
  private final List<String> calls = new ArrayList<>();
  private final BeaconSettings settings = new BeaconSettings(Duration.ofMillis(EVERY), Duration.ofHours(1), 100, Map.of("shop", "http://shop"),
      Map.of("full", new Rule("berths_taken > 8", Duration.ofMinutes(2))));
  private final Store store = new Store(settings);
  private final Alarms alarms = new Alarms(settings, new Questions(store), new Book(), () -> now);

  private class Book implements Pager {
    @Override
    public void ring(String text) {
      calls.add("ring");
    }

    @Override
    public void over(String text) {
      calls.add("over");
    }
  }

  /** So many rounds, and each time, so many berths are taken. */
  private void rounds(int times, IntToDoubleFunction taken) {
    for (int i = 0; i < times; i++) {
      now += EVERY;
      store.add(new Reading("berths_taken", Map.of("app", "shop"), taken.applyAsDouble(i)), now);
      alarms.look();
    }
  }

  @Test
  void nothingHappensAndNobodyIsWokenUp() {
    rounds(8 * 60 * 4, i -> i % 9);
    assertEquals(List.of(), calls);
  }

  @Test
  void aPeakEveryMinuteIsNoReasonToRing() {
    rounds(8 * 60 * 4, i -> i % 4 == 0 ? 9 : 3);
    assertEquals(List.of(), calls);
  }

  @Test
  void sixHoursOfTroubleAreOneCall() {
    rounds(100, i -> 3);
    rounds(6 * 60 * 4, i -> 9 + i % 5);
    assertEquals(List.of("ring"), calls);
    rounds(100, i -> 3);
    assertEquals(List.of("ring", "over"), calls);
  }
}
`),
  file('StrangePagesTest.java', `/** Numbers and labels that nobody has thought of. What was written down has to come back the same. */
class StrangePagesTest {
  private static final String LETTERS = "ab {}\\",=\\\\\\n#é☂7+";
  private final TextFormat format = new TextFormat();

  /** The seed is the number of the test. If one of them is red, it's red every time, and you can look into it. */
  @ParameterizedTest
  @ValueSource(ints = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10})
  void aHundredLinesComeBackAsTheyWere(int seed) {
    Random random = new Random(seed);
    List<Reading> readings = new ArrayList<>();
    StringBuilder page = new StringBuilder();
    for (int i = 0; i < 100; i++) {
      Map<String, String> labels = new TreeMap<>();
      for (int n = random.nextInt(4); n > 0; n--) {
        labels.put("label_" + n, text(random));
      }
      Reading reading = new Reading("name_" + i, labels, random.nextGaussian() * Math.pow(10, random.nextInt(20) - 10));
      readings.add(reading);
      page.append(line(reading)).append("\\n");
    }
    assertEquals(readings, format.read(page.toString()));
  }

  private static String text(Random random) {
    StringBuilder text = new StringBuilder();
    for (int n = random.nextInt(8); n > 0; n--) {
      text.append(LETTERS.charAt(random.nextInt(LETTERS.length())));
    }
    return text.toString();
  }

  /** The other way round: a line, as an app would write it. */
  private static String line(Reading reading) {
    String labels = reading.labels().entrySet().stream()
        .map(e -> e.getKey() + "=\\"" + e.getValue().replace("\\\\", "\\\\\\\\").replace("\\"", "\\\\\\"").replace("\\n", "\\\\n") + "\\"")
        .collect(Collectors.joining(","));
    return reading.name() + (labels.isEmpty() ? "" : "{" + labels + "}") + " " + reading.value();
  }
}
`),
  file('CrowdedStoreTest.java', `/** Real threads: some bring numbers, some ask, and one cleans up. None of them may break the others. */
class CrowdedStoreTest {

  @Test
  void everybodyAtOnce() throws Exception {
    Store store = new Store(new BeaconSettings(Duration.ofSeconds(1), Duration.ofMinutes(1), 500, Map.of("shop", "http://shop"), Map.of()));
    Question question = new Questions(store).read("sum by (thread) (ships)");
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService people = Executors.newFixedThreadPool(8);
    List<Future<Integer>> all = new ArrayList<>();
    for (int i = 0; i < 8; i++) {
      int thread = i;
      all.add(people.submit(() -> {
        start.await();
        for (int n = 0; n < 5_000; n++) {
          if (thread < 5) {
            store.add(new Reading("ships", Map.of("thread", "" + thread, "berth", "" + n % 200), n), n);
          } else if (thread < 7) {
            question.at(n);
          } else {
            store.forget(n);
          }
        }
        return thread;
      }));
    }
    start.countDown();
    people.shutdown();
    for (Future<Integer> one : all) {
      one.get(20, TimeUnit.SECONDS);
    }
    assertEquals(500, store.size());
    assertEquals(500, store.find("ships", Map.of()).size());
  }
}
`),
  file('MirrorTest.java', `/** Nothing is played here: Beacon starts as in production, and reads its own page over the network. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT, properties = {"server.port=18187", "beacon.every=1h", "beacon.keep=2h", "beacon.targets.beacon=http://localhost:18187/actuator/prometheus"})
@ActiveProfiles("prod")
class MirrorTest {
  @Autowired private Rounds rounds;
  @Autowired private Questions questions;
  private final RestClient visitor = RestClient.create("http://localhost:18187");

  private List<Answer> ask(String question) {
    return questions.read(question).at(System.currentTimeMillis());
  }

  @Test
  void seesItself() {
    rounds.visit();
    assertEquals(List.of(new Answer(Map.of("app", "beacon"), 1)), ask("up"));
    assertTrue(ask("jvm_threads_live_threads").getFirst().value() > 5);
  }

  @Test
  void countsItsOwnVisitors() {
    visitor.get().uri("/lights").retrieve().toBodilessEntity(); // The first visit makes the counter.
    rounds.visit();
    for (int i = 0; i < 7; i++) {
      visitor.get().uri("/lights").retrieve().toBodilessEntity();
    }
    rounds.visit();
    assertEquals(7, ask("increase(http_server_requests_seconds_count{uri=\\"/lights\\"}[1m])").getFirst().value());
    double slowest = ask("p99(http_server_requests_seconds{uri=\\"/lights\\"}[1m])").getFirst().value();
    assertTrue(slowest > 0 && slowest < 5, "The p99 was " + slowest);
  }
}
`),
]
