// What Sluice gets at home: a promise that all three gates have to keep, with eight real threads, and one test of the whole app.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Knock at the gate',
  'Start it, and send twelve boats in a row. The first ten are a 200, and the last two a 429:',
  code('for i in $(seq 1 12); do curl -s -w " %{http_code}\\n" http://localhost:8080/mill/bucket/boat; done'),
  'This shows what the gate says about it:',
  code('curl -i http://localhost:8080/mill/bucket/barge'),
  'The baker has a key, and so ten sacks of their own:',
  code('curl -i -H "X-Api-Key: baker-7f3a91" http://localhost:8080/mill/bucket/boat'),
  'The keys are in `Customers.java`, so that you can try things out. In a real app, they’d be in a table, and only as hashes.',
  '## Another rule',
  'The rule is in `application.properties`. You can also change it for one start, without touching the file:',
  code('./mvnw spring-boot:run -Dspring-boot.run.arguments="--sluice.limit=100 --sluice.seconds=60"'),
]

export const HOME = [
  file('GatesTest.java', `/** What every gate has to promise, however it's built. Write a fourth one, add it to \`gates\`, and it's tested as well. */
class GatesTest {
  private static final Rule RULE = new Rule(100, Duration.ofSeconds(10));
  private static long now;

  static Stream<Limiter> gates() {
    return Stream.of(new FixedWindow(RULE, () -> now), new SlidingWindow(RULE, () -> now), new TokenBucket(RULE, () -> now));
  }

  @BeforeEach
  void setUp() {
    now = 0;
  }

  @ParameterizedTest
  @MethodSource("gates")
  void aHundredPassAndNoMore(Limiter gate) {
    for (int i = 0; i < 100; i++) {
      assertTrue(gate.ask("baker", 1).passes());
    }
    assertFalse(gate.ask("baker", 1).passes());
  }

  /** This one uses real threads. Without a lock in the gate, it's red now and then, and that's the worst kind of red. */
  @ParameterizedTest
  @MethodSource("gates")
  void aHundredPassAlsoWhenTheyAllComeAtOnce(Limiter gate) throws Exception {
    AtomicInteger passed = new AtomicInteger();
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService boats = Executors.newFixedThreadPool(8);
    for (int i = 0; i < 8; i++) {
      boats.submit(() -> {
        start.await();
        for (int n = 0; n < 1_000; n++) {
          if (gate.ask("baker", 1).passes()) {
            passed.incrementAndGet();
          }
        }
        return null;
      });
    }
    start.countDown();
    boats.shutdown();
    assertTrue(boats.awaitTermination(20, TimeUnit.SECONDS));
    assertEquals(100, passed.get());
  }

  /** Whoever waits exactly as long as they were told gets in, and not a millisecond earlier. */
  @ParameterizedTest
  @MethodSource("gates")
  void theWaitIsNeverALie(Limiter gate) {
    gate.ask("baker", 60);
    now = 2_345;
    gate.ask("baker", 40);
    long wait = gate.ask("baker", 30).waitMillis();
    now += wait - 1;
    assertFalse(gate.ask("baker", 30).passes());
    now += 1;
    assertTrue(gate.ask("baker", 30).passes());
  }

  @ParameterizedTest
  @MethodSource("gates")
  void aMillionStrangersAreForgotten(Limiter gate) {
    for (int i = 0; i < 1_000_000; i++) {
      gate.ask("stranger " + i, 1);
    }
    assertEquals(1_000_000, gate.remembers());
    now = 20_000;
    gate.forget();
    assertEquals(0, gate.remembers());
  }
}
`),
  file('SluiceTest.java', `/** The whole app, from the request to the mill. One or two of these are enough: they're the slow ones. */
@SpringBootTest(properties = {"sluice.limit=3", "sluice.seconds=3600"})
@AutoConfigureMockMvc
class SluiceTest {
  @Autowired private MockMvc mvc;

  @Test
  void theFourthBoatIsRefused() throws Exception {
    for (int left = 2; left >= 0; left--) {
      mvc.perform(get("/mill/sliding/boat"))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.gate").value("sliding"))
          .andExpect(header().string("RateLimit-Remaining", String.valueOf(left)));
    }
    mvc.perform(get("/mill/sliding/boat"))
        .andExpect(status().isTooManyRequests())
        .andExpect(header().exists("Retry-After"))
        .andExpect(jsonPath("$.status").value(429));
  }

  @Test
  void thePageHasNoGate() throws Exception {
    for (int i = 0; i < 10; i++) {
      mvc.perform(get("/index.html")).andExpect(status().isOk());
    }
  }
}
`),
]
