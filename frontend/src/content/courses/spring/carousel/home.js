// What Carousel gets at home: a thousand jobs and eight real threads, a night on which porters fall over by the dozen,
// a power cut in the middle of the work, and a database of its own that two copies of the app share.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Give it work',
  code('curl -X POST http://localhost:8080/jobs -H "Content-Type: application/json" -d \'{"type": "scan", "payload": "my suitcase"}\''),
  'It answers with `202 Accepted` and a number. `GET /jobs/1` says how far it is. A job can also have a `priority`, begin `in` so many seconds, wait `after` others (`[1, 2]`), and have a `key`, so that there’s only ever one of it.',
  '## Give it a new trade',
  'Everything that you can put into a class with `implements Handler` and `@Component` becomes a kind of job: send a mail, shrink a photo, fetch a page. `type()` is its name, and what comes back from `handle` is kept with the job. If it can take longer than `carousel.hold`, say `work.stillHere()` now and then.',
  '## Two of them, one belt',
  '`compose.yaml` starts a PostgreSQL and two copies of Carousel. Both take jobs from the same table, and none of them knows about the other:',
  code('docker compose up --build'),
  'Open http://localhost:8080, and http://localhost:8081 beside it. Let a flight depart. Then pull the plug of one of them, in the middle of the work:',
  code('docker compose kill second'),
  'A few seconds later, the others take the suitcases that were in the hands of the second one.',
]

/** Two boxes from one image, and one database for both. */
const COMPOSE = `# One belt in a database, and two copies of the app that work on it.
services:
  database:
    image: postgres:17
    environment:
      POSTGRES_DB: carousel
      POSTGRES_PASSWORD: carousel
    volumes:
      - belt:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "localhost", "-U", "postgres"]
      interval: 3s
      retries: 20
  first:
    build: .
    image: carousel
    ports: ["8080:8080"]
    depends_on:
      database: { condition: service_healthy }
    environment:
      SPRING_PROFILES_ACTIVE: prod
      DATABASE_HOST: database
      CAROUSEL_NAMES: Ada,Ben,Cleo
    stop_grace_period: 40s
    healthcheck:
      test: curl -fs http://localhost:8080/hall
      interval: 5s
      start_period: 40s
  second:
    image: carousel
    ports: ["8081:8080"]
    depends_on:
      first: { condition: service_healthy }
    environment:
      SPRING_PROFILES_ACTIVE: prod
      DATABASE_HOST: database
      CAROUSEL_NAMES: Dan,Eve,Finn
    stop_grace_period: 40s
volumes:
  belt:
`

const PROD = `# With the profile prod, the jobs lie in a PostgreSQL. So they're still there when the app isn't.
spring.datasource.url=jdbc:postgresql://\${DATABASE_HOST:localhost}:5432/carousel
spring.datasource.username=postgres
spring.datasource.password=\${DATABASE_PASSWORD:carousel}
spring.jpa.hibernate.ddl-auto=update
`

const DOCKERFILE = `FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src src
RUN mvn -B package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system porter
COPY --from=build /build/target/*.jar app.jar
USER porter
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
`

export const HOME = [
  file('Dockerfile', DOCKERFILE),
  file('compose.yaml', COMPOSE),
  file('application-prod.properties', PROD),
  file('RushHourTest.java', `/** Eight real threads on one belt. Nothing may be done twice, and nothing may be left lying there. */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:rush", "carousel.porters=0", "carousel.every=1h",
    "carousel.hold=1s", "carousel.attempts=5", "carousel.pause=2ms", "carousel.longest=20ms"})
class RushHourTest {
  @Autowired private Belt belt;
  @Autowired private Porters porters;
  @Autowired private Jobs jobs;
  @Autowired private Night night;

  /** Counts who did what, and can turn a quiet night into a bad one. */
  static class Night implements Handler {
    private final Map<String, AtomicInteger> done = new ConcurrentHashMap<>();
    private volatile boolean bad = false;

    @Override
    public String type() {
      return "night";
    }

    @Override
    public String handle(Work work) throws Exception {
      int luck = bad ? ThreadLocalRandom.current().nextInt(20) : 20;
      if (luck < 2) {
        throw new PorterDown("Slipped on a banana");
      }
      if (luck < 7) {
        throw new IllegalStateException("Fog");
      }
      if (luck == 7) {
        Thread.sleep(1300); // Long enough to lose the job to somebody else. And then it gets done after all.
      }
      done.computeIfAbsent(work.payload(), payload -> new AtomicInteger()).incrementAndGet();
      return work.payload();
    }
  }

  @TestConfiguration
  static class WithNight {
    @Bean
    Night night() {
      return new Night();
    }
  }

  @BeforeEach
  void emptyBelt() {
    jobs.deleteAll();
    night.done.clear();
  }

  private void put(int many) {
    for (int i = 0; i < many; i++) {
      belt.put(Suitcase.of("night", "suitcase " + i).urgent(i % 3));
    }
  }

  private boolean isOver() {
    return jobs.findAll().stream().allMatch(job -> job.getState() == State.DONE || job.getState() == State.LOST);
  }

  /** Everybody works until there's nothing left. Whoever falls over gets up again as somebody new. */
  private void eightPortersWork() throws Exception {
    ExecutorService hall = Executors.newFixedThreadPool(9);
    AtomicBoolean over = new AtomicBoolean();
    CountDownLatch start = new CountDownLatch(1);
    List<Future<?>> all = new ArrayList<>();
    for (int i = 0; i < 8; i++) {
      String name = "Porter " + i;
      all.add(hall.submit(() -> {
        start.await();
        while (!over.get()) {
          try {
            if (!porters.next(name)) {
              Thread.sleep(2);
            }
          } catch (PorterDown e) {
            // Nobody writes anything down. That's the point.
          }
        }
        return null;
      }));
    }
    hall.submit(() -> {
      while (!over.get()) {
        porters.rescue();
        Thread.sleep(20);
      }
      return null;
    });
    start.countDown();
    Instant end = Instant.now().plusSeconds(90);
    while (!isOver() && Instant.now().isBefore(end)) {
      Thread.sleep(50);
    }
    over.set(true);
    hall.shutdown();
    for (Future<?> one : all) {
      one.get(10, TimeUnit.SECONDS);
    }
    assertTrue(isOver(), "After 90 seconds, there are still jobs on the belt");
  }

  @Test
  void aThousandJobsAndEachIsDoneOnce() throws Exception {
    put(1_000);
    eightPortersWork();
    assertEquals(1_000, night.done.size());
    assertTrue(night.done.values().stream().allMatch(times -> times.get() == 1), "Somebody has done the same job twice");
    assertTrue(jobs.findAll().stream().allMatch(job -> job.getState() == State.DONE && job.getAttempt() == 1));
  }

  /** Four in ten tries go wrong: fog, porters who fall over, and some who are thought gone and come back. */
  @Test
  void aBadNightAndNothingIsLost() throws Exception {
    night.bad = true;
    put(300);
    eightPortersWork();
    night.bad = false;
    List<Job> all = jobs.findAll();
    assertEquals(300, all.size());
    for (Job job : all) {
      if (job.getState() == State.DONE) {
        assertEquals(job.getPayload(), job.getResult());
        assertTrue(night.done.containsKey(job.getPayload()), job.getPayload() + " is said to be done, and nobody has done it");
      } else {
        assertEquals(5, job.getAttempt(), "It was given up too early");
        assertNotNull(job.getLastError(), "Nobody knows why it was given up");
      }
    }
  }
}
`),
  file('PowerCutTest.java', `/** The same database, and the app is stopped and started again in the middle of the work. */
class PowerCutTest {
  @TempDir private Path folder;

  private ConfigurableApplicationContext start() {
    return new SpringApplicationBuilder(CarouselApplication.class).properties(Map.of(
        "server.port", "0", "spring.datasource.url", "jdbc:h2:file:" + folder.resolve("belt").toAbsolutePath(),
        "spring.jpa.hibernate.ddl-auto", "update")).run();
  }

  private static List<Job> jobsIn(ConfigurableApplicationContext app) {
    return app.getBean(Jobs.class).findAll();
  }

  @Test
  void theNextDayGoesOnWhereItStopped() throws Exception {
    List<Long> ids = new ArrayList<>();
    try (ConfigurableApplicationContext app = start()) {
      for (int i = 1; i <= 7; i++) {
        ids.add(app.getBean(Belt.class).put(Suitcase.of("scan", "suitcase " + i)));
      }
      Thread.sleep(300); // Three of them are in somebody's hands now.
    }
    try (ConfigurableApplicationContext app = start()) {
      List<Job> before = jobsIn(app);
      assertEquals(ids, before.stream().map(Job::getId).sorted().toList());
      assertTrue(before.stream().filter(job -> job.getState() == State.DONE).count() >= 3, "They should finish what they have in their hands");
      for (int i = 0; i < 100 && jobsIn(app).stream().anyMatch(job -> job.getState() != State.DONE); i++) {
        Thread.sleep(100);
      }
      for (Job job : jobsIn(app)) {
        assertEquals(State.DONE, job.getState());
        assertEquals(1, job.getAttempt(), "Stopping the app is no reason to begin again");
      }
    }
  }
}
`),
  file('OtherClocksTest.java', `/**
 * Spring has a cron as well. So let both of them say when it rings, and see whether they agree.
 * There's one thing they never agree on: “every second weekday” counts from Sunday on Unix and in Carousel (0, 2, 4, 6),
 * and from Monday in Spring (1, 3, 5, 7). So this test leaves it out there. MON,WED,FRI means the same everywhere.
 */
class OtherClocksTest {

  private static String part(Random random, int first, int last, boolean steps) {
    int a = first + random.nextInt(last - first + 1);
    int b = first + random.nextInt(last - first + 1);
    return switch (random.nextInt(steps ? 5 : 4)) {
      case 0 -> "" + a;
      case 1 -> Math.min(a, b) + "-" + Math.max(a, b);
      case 2 -> a + "," + b;
      case 3 -> "*";
      default -> "*/" + (1 + random.nextInt(last / 2));
    };
  }

  /** The seed is the number of the test. If one is red, it's red every time, and you can look into it. */
  @ParameterizedTest
  @ValueSource(ints = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10})
  void twoHundredTimetables(int seed) {
    Random random = new Random(seed);
    ZonedDateTime from = ZonedDateTime.of(2027, 1, 1, 0, 0, 0, 0, ZoneId.of("UTC"));
    for (int i = 0; i < 200; i++) {
      String cron = part(random, 0, 59, true) + " " + part(random, 0, 23, true) + " " + part(random, 1, 28, true) + " " + part(random, 1, 12, true) + " " + part(random, 1, 7, false);
      ZonedDateTime after = from.plusMinutes(random.nextInt(2_000_000));
      assertEquals(CronExpression.parse("0 " + cron).next(after), Cron.read(cron).next(after), cron + " after " + after);
    }
  }
}
`),
]
