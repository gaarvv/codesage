// The Java of module 10: Sluice, a gate in front of an app. What's given, what the learner starts with, and one way to do it.
import { file } from '../parts.js'

const constructor = (name, fields) => `  ${name}(${fields.map(([type, field]) => `${type} ${field}`).join(', ')}) {\n${fields.map(([, field]) => `    this.${field} = ${field};\n`).join('')}  }\n`
const fields = all => all.map(([type, field]) => `  private final ${type} ${field};\n`).join('')

export const GIVEN = [
  file('Limiter.java', `/** How many sacks may pass, and in how much time: new Rule(3, Duration.ofSeconds(10)). */
record Rule(int limit, Duration per) {

  long millis() {
    return per.toMillis();
  }

  /** Whoever wants less than one sack, or more than the whole limit, would wait for ever. */
  void check(int cost) {
    if (cost < 1 || cost > limit) {
      throw new IllegalArgumentException("Ask for 1 to " + limit + ", not for " + cost);
    }
  }
}

/**
 * What the gate says. \`left\` is how many sacks this visitor could still bring right now.
 * If they don't pass, \`waitMillis\` is the time after which the same question gets a yes.
 */
record Verdict(boolean passes, int limit, int left, long waitMillis) {

  static Verdict yes(Rule rule, int left) {
    return new Verdict(true, rule.limit(), left, 0);
  }

  static Verdict no(Rule rule, int left, long waitMillis) {
    return new Verdict(false, rule.limit(), left, waitMillis);
  }
}

/** A gate. There are three ways to build one. */
interface Limiter {

  /** This visitor is here with so many sacks. May they pass? */
  Verdict ask(String visitor, int cost);

  /** Throws out every visitor for whom that makes no difference. */
  default void forget() {}

  /** How many visitors the gate has in mind. */
  default int remembers() {
    return 0;
  }
}
`),
  file('Watch.java', `/** What time is it? In a test, it's as late as you say: () -> now. */
interface Watch {
  long millis();
}

@Configuration
class WatchConfig {

  /** This one goes on evenly, even while somebody sets the clock of the computer. */
  @Bean
  Watch watch() {
    return () -> System.nanoTime() / 1_000_000;
  }
}
`),
  file('Sluice.java', `/** Three gates side by side, with the same rule, so that you can compare them. */
@Component
class Sluice {
  private final Map<String, Limiter> gates;
  private final List<String> open;
  private final int limit;

  Sluice(Watch watch, @Value("\${sluice.limit}") int limit, @Value("\${sluice.seconds}") int seconds, @Value("\${sluice.open}") String open) {
    Rule rule = new Rule(limit, Duration.ofSeconds(seconds));
    this.gates = Map.of("fixed", new FixedWindow(rule, watch), "sliding", new SlidingWindow(rule, watch), "bucket", new TokenBucket(rule, watch));
    this.open = List.of(open.split(","));
    this.limit = limit;
  }

  /** The few addresses without a gate. Everything else has one, also what somebody adds next year. */
  boolean isOpen(String path) {
    return open.stream().anyMatch(it -> path.equals(it) || path.startsWith(it + "/"));
  }

  /** /mill/fixed/barge is a barge at the gate "fixed". A barge has five sacks, and everything else has one. */
  Verdict ask(String path, String visitor) {
    int cost = path.endsWith("/barge") ? Math.min(5, limit) : 1;
    String[] parts = path.split("/");
    Limiter bucket = gates.get("bucket");
    return (parts.length < 3 ? bucket : gates.getOrDefault(parts[2], bucket)).ask(visitor, cost);
  }

  /** Once a minute, somebody sweeps up. */
  @Scheduled(fixedRate = 60_000)
  void sweep() {
    gates.values().forEach(Limiter::forget);
  }
}

@Configuration
@EnableScheduling
class SweepConfig {}
`),
  file('MillController.java', `record Flour(String gate, int sacks) {}

/** The mill. It can't say no, so somebody has to stand in front of it. */
@RestController
@RequestMapping("/mill/{gate}")
class MillController {

  @GetMapping("/boat")
  Flour boat(@PathVariable String gate) {
    return new Flour(gate, 1);
  }

  @GetMapping("/barge")
  Flour barge(@PathVariable String gate) {
    return new Flour(gate, 5);
  }
}
`),
  file('Customers.java', `/** Who has a key. They show it in the header X-Api-Key. Everybody else goes by their address. */
@Component
class Customers {
  private final Map<String, String> names = Map.of("baker-7f3a91", "baker", "brewer-c04e55", "brewer");

  Optional<String> byKey(String key) {
    return key == null ? Optional.empty() : Optional.ofNullable(names.get(key));
  }
}
`),
  file('Pager.java', `/** Wakes somebody up. */
interface Pager {
  void ring(String text);
}

/** At your desk, it only writes into the log. */
@Component
class LogPager implements Pager {
  private static final Logger log = LoggerFactory.getLogger(LogPager.class);

  @Override
  public void ring(String text) {
    log.warn("Ring, ring! {}", text);
  }
}
`),
  file('application.properties', `# The rule of all three gates: 10 sacks in 10 seconds, for each visitor.
sluice.limit=10
sluice.seconds=10
# These addresses have no gate.
sluice.open=/,/index.html,/error
`),
]

const GATE = [['Rule', 'rule'], ['Watch', 'watch']]
const ABOUT = {
  FixedWindow: `/**
 * Time is cut into pieces, as long as the rule says: with 10 seconds, one from 0 to 9,999 ms, the next one
 * from 10,000 ms on. In each of them, a visitor may bring as many sacks as the limit. Then it starts from zero.
 * Whoever is refused has used up nothing. The wait lasts until the next piece begins.
 */`,
  SlidingWindow: `/**
 * However you put the ruler: in no 10 seconds do more sacks pass than the limit.
 * A sack that passed at 4,000 ms counts until 13,999 ms, and from 14,000 ms on, it's forgotten.
 * Whoever is refused has used up nothing. The wait lasts until enough old sacks are forgotten.
 */`,
  TokenBucket: `/**
 * Every visitor has a bucket with tokens in it, and a sack costs one. At first, it's full. New tokens drip in evenly:
 * with 10 in 10 seconds, it's one each second, and with 3 in 10 seconds, it's one every 3,333.3 ms.
 * A full bucket stays full. Whoever is refused has used up nothing. The wait is exact, and rounded up.
 */`,
}
const open = name => `${ABOUT[name]}
class ${name} implements Limiter {
${fields(GATE)}
${constructor(name, GATE)}
  @Override
  public Verdict ask(String visitor, int cost) {
    return Verdict.yes(rule, rule.limit()); // The gate is open.
  }
}
`

export const START = {
  'FixedWindowTest.java': `/** The rule in here: three sacks in ten seconds. The clock says whatever is in \`now\`. */
class FixedWindowTest {
  private long now = 0;
  private final Limiter gate = new FixedWindow(new Rule(3, Duration.ofSeconds(10)), () -> now);

  @Test
  void threeSacksPassAndTheFourthDoesNot() {
    assertTrue(gate.ask("baker", 1).passes());

  }

  @Test
  void opensAgainWhenTheTimeIsOver() {
    gate.ask("baker", 3);
    now = 10_000;

  }

}
`,
  'FixedWindow.java': open('FixedWindow'),
  'SlidingWindowTest.java': `/** The rule in here: three sacks in ten seconds. */
class SlidingWindowTest {
  private long now = 0;
  private final Limiter gate = new SlidingWindow(new Rule(3, Duration.ofSeconds(10)), () -> now);

  @Test
  void neverMoreThanThreeInAnyTenSeconds() {
    now = 9_000;
    assertTrue(gate.ask("baker", 3).passes());

  }

}
`,
  'SlidingWindow.java': open('SlidingWindow'),
  'TokenBucketTest.java': `/** The rule in here: ten sacks in ten seconds, so there's a new token each second. */
class TokenBucketTest {
  private long now = 0;
  private final Limiter gate = new TokenBucket(new Rule(10, Duration.ofSeconds(10)), () -> now);

  @ParameterizedTest(name = "{0} ms later")
  @CsvSource({
      "0, false",
      "1000, true"
  })
  void aTokenComesBackEachSecond(long later, boolean passes) {
    gate.ask("baker", 10);
    now = later;

  }

}
`,
  'TokenBucket.java': open('TokenBucket'),
  'LimitFilterTest.java': `/** Only the filter is real in here. Whether the gate is shut is up to you. */
@WebMvcTest(MillController.class)
class LimitFilterTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private Sluice sluice;
  @MockitoBean private Customers customers;
  @MockitoBean private Alarm alarm;

  @Test
  void saysHowManyAreLeft() throws Exception {
    when(sluice.ask("/mill/bucket/boat", "127.0.0.1")).thenReturn(new Verdict(true, 10, 7, 0));
    mvc.perform(get("/mill/bucket/boat"))
        .andExpect(status().isOk());
  }

}
`,
  'LimitFilter.java': `/** Stands in front of the whole app. */
@Component
class LimitFilter extends OncePerRequestFilter {
  private final Sluice sluice;
  private final Customers customers;
  private final Alarm alarm;

${constructor('LimitFilter', [['Sluice', 'sluice'], ['Customers', 'customers'], ['Alarm', 'alarm']])}
  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return sluice.isOpen(request.getRequestURI());
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    // It works, but it's rude: it doesn't say why, and not until when. And it doesn't know the baker.
    if (sluice.ask(request.getRequestURI(), request.getRemoteAddr()).passes()) {
      chain.doFilter(request, response);
    } else {
      response.setStatus(429);
    }
  }
}
`,
  'AlarmTest.java': `@ExtendWith(MockitoExtension.class)
class AlarmTest {
  private long now = 0;
  @Mock private Pager pager;
  private Alarm alarm;

  @BeforeEach
  void setUp() {
    alarm = new Alarm(pager, () -> now);
  }

}
`,
  'Alarm.java': `/**
 * Rings when somebody stands in front of a shut gate, and says who it is. After that, it's quiet about
 * this visitor for an hour, however often they knock. The hour begins when it rings.
 * If the pager is broken, nobody else notices.
 */
@Component
class Alarm {
  private final Pager pager;
  private final Watch watch;

${constructor('Alarm', [['Pager', 'pager'], ['Watch', 'watch']])}
  /** This visitor has just been refused. */
  void refused(String visitor) {

  }
}
`,
}

export const SOLUTION = {
  'FixedWindowTest.java': `/** The rule in here: three sacks in ten seconds. The clock says whatever is in \`now\`. */
class FixedWindowTest {
  private long now = 0;
  private final Limiter gate = new FixedWindow(new Rule(3, Duration.ofSeconds(10)), () -> now);

  @Test
  void threeSacksPassAndTheFourthDoesNot() {
    assertTrue(gate.ask("baker", 1).passes());
    assertTrue(gate.ask("baker", 1).passes());
    assertTrue(gate.ask("baker", 1).passes());
    assertFalse(gate.ask("baker", 1).passes());
  }

  @Test
  void opensAgainWhenTheTimeIsOver() {
    gate.ask("baker", 3);
    now = 9_999;
    assertFalse(gate.ask("baker", 1).passes());
    now = 10_000;
    assertTrue(gate.ask("baker", 3).passes());
  }

  @Test
  void saysHowManyAreLeft() {
    assertEquals(2, gate.ask("baker", 1).left());
    assertEquals(0, gate.ask("baker", 2).left());
  }

  @Test
  void saysHowLongItTakes() {
    gate.ask("baker", 3);
    now = 4_000;
    assertEquals(6_000, gate.ask("baker", 1).waitMillis());
  }

  @Test
  void everybodyHasThree() {
    gate.ask("baker", 3);
    assertTrue(gate.ask("brewer", 3).passes());
  }

  @Test
  void whoeverIsRefusedHasUsedNothing() {
    gate.ask("baker", 2);
    assertFalse(gate.ask("baker", 2).passes());
    assertTrue(gate.ask("baker", 1).passes());
  }

  @ParameterizedTest
  @ValueSource(ints = {0, -1, 4})
  void nobodyWaitsForEver(int cost) {
    assertThrows(IllegalArgumentException.class, () -> gate.ask("baker", cost));
  }
}
`,
  'FixedWindow.java': `${ABOUT.FixedWindow}
class FixedWindow implements Limiter {
  /** How many sacks somebody has brought, in which piece of time. */
  private record Used(long window, int sacks) {}

  private final Map<String, Used> visitors = new HashMap<>();
${fields(GATE)}
${constructor('FixedWindow', GATE)}
  @Override
  public synchronized Verdict ask(String visitor, int cost) {
    rule.check(cost);
    long now = watch.millis();
    long window = now / rule.millis();
    Used last = visitors.get(visitor);
    int used = last == null || last.window() != window ? 0 : last.sacks();
    if (used + cost > rule.limit()) {
      return Verdict.no(rule, rule.limit() - used, (window + 1) * rule.millis() - now);
    }
    visitors.put(visitor, new Used(window, used + cost));
    return Verdict.yes(rule, rule.limit() - used - cost);
  }

  @Override
  public synchronized void forget() {
    long window = watch.millis() / rule.millis();
    visitors.values().removeIf(used -> used.window() != window);
  }

  @Override
  public synchronized int remembers() {
    return visitors.size();
  }
}
`,
  'SlidingWindowTest.java': `/** The rule in here: three sacks in ten seconds. */
class SlidingWindowTest {
  private long now = 0;
  private final Limiter gate = new SlidingWindow(new Rule(3, Duration.ofSeconds(10)), () -> now);

  @Test
  void neverMoreThanThreeInAnyTenSeconds() {
    now = 9_000;
    assertTrue(gate.ask("baker", 3).passes());
    now = 10_000;
    assertFalse(gate.ask("baker", 1).passes());
    now = 18_999;
    assertFalse(gate.ask("baker", 1).passes());
    now = 19_000;
    assertTrue(gate.ask("baker", 3).passes());
  }

  @Test
  void eachSackHasItsOwnTime() {
    gate.ask("baker", 1);
    now = 4_000;
    gate.ask("baker", 2);
    now = 10_000;
    assertFalse(gate.ask("baker", 2).passes());
    assertTrue(gate.ask("baker", 1).passes());
  }

  @ParameterizedTest(name = "{0} sacks have to wait {1} ms")
  @CsvSource({
      "1, 2000",
      "2, 6000",
      "3, 8000"
  })
  void waitsForAsManyAsItNeeds(int sacks, long wait) {
    gate.ask("baker", 1);
    now = 4_000;
    gate.ask("baker", 1);
    now = 6_000;
    gate.ask("baker", 1);
    now = 8_000;
    assertEquals(wait, gate.ask("baker", sacks).waitMillis());
  }

  @Test
  void whoeverKeepsKnockingGetsInAllTheSame() {
    gate.ask("baker", 3);
    for (now = 1_000; now < 10_000; now += 1_000) {
      assertFalse(gate.ask("baker", 1).passes());
    }
    assertTrue(gate.ask("baker", 1).passes());
  }

  @Test
  void everybodyHasThree() {
    gate.ask("baker", 3);
    assertEquals(2, gate.ask("brewer", 1).left());
  }
}
`,
  'SlidingWindow.java': `${ABOUT.SlidingWindow}
class SlidingWindow implements Limiter {
  /** So many sacks passed at this time. */
  private record Passed(long at, int sacks) {}

  /** For each visitor, the oldest first. */
  private final Map<String, Deque<Passed>> visitors = new HashMap<>();
${fields(GATE)}
${constructor('SlidingWindow', GATE)}
  @Override
  public synchronized Verdict ask(String visitor, int cost) {
    rule.check(cost);
    long now = watch.millis();
    Deque<Passed> passed = visitors.computeIfAbsent(visitor, name -> new ArrayDeque<>());
    dropOld(passed, now);
    int used = passed.stream().mapToInt(Passed::sacks).sum();
    if (used + cost > rule.limit()) {
      return Verdict.no(rule, rule.limit() - used, waitFor(passed, used + cost - rule.limit(), now));
    }
    passed.addLast(new Passed(now, cost));
    return Verdict.yes(rule, rule.limit() - used - cost);
  }

  @Override
  public synchronized void forget() {
    long now = watch.millis();
    visitors.values().forEach(passed -> dropOld(passed, now));
    visitors.values().removeIf(Deque::isEmpty);
  }

  @Override
  public synchronized int remembers() {
    return visitors.size();
  }

  private void dropOld(Deque<Passed> passed, long now) {
    while (!passed.isEmpty() && passed.peekFirst().at() + rule.millis() <= now) {
      passed.removeFirst();
    }
  }

  /** How long it takes until so many sacks are too old to count. */
  private long waitFor(Deque<Passed> passed, int sacks, long now) {
    long until = now;
    for (Passed one : passed) {
      if (sacks <= 0) {
        break;
      }
      sacks -= one.sacks();
      until = one.at() + rule.millis();
    }
    return until - now;
  }
}
`,
  'TokenBucketTest.java': `/** The rule in here: ten sacks in ten seconds, so there's a new token each second. */
class TokenBucketTest {
  private long now = 0;
  private final Limiter gate = new TokenBucket(new Rule(10, Duration.ofSeconds(10)), () -> now);

  @ParameterizedTest(name = "{0} ms later")
  @CsvSource({
      "0, false",
      "999, false",
      "1000, true"
  })
  void aTokenComesBackEachSecond(long later, boolean passes) {
    gate.ask("baker", 10);
    now = later;
    assertEquals(passes, gate.ask("baker", 1).passes());
  }

  @Test
  void isFullAtFirstAndNeverHoldsMore() {
    assertEquals(9, gate.ask("baker", 1).left());
    now = 3_600_000;
    assertEquals(0, gate.ask("baker", 10).left());
    assertFalse(gate.ask("baker", 1).passes());
  }

  @Test
  void asksOftenAndLosesNothing() {
    gate.ask("baker", 10);
    for (now = 100; now < 1_000; now += 100) {
      assertFalse(gate.ask("baker", 1).passes());
    }
    assertTrue(gate.ask("baker", 1).passes());
  }

  @ParameterizedTest(name = "{0} of 3 in ten seconds: {1} ms")
  @CsvSource({
      "1, 3334",
      "2, 6667",
      "3, 10000"
  })
  void theWaitIsExact(int sacks, long wait) {
    Limiter three = new TokenBucket(new Rule(3, Duration.ofSeconds(10)), () -> now);
    three.ask("baker", 3);
    assertEquals(wait, three.ask("baker", sacks).waitMillis());
    now = wait - 1;
    assertFalse(three.ask("baker", sacks).passes());
    now = wait;
    assertTrue(three.ask("baker", sacks).passes());
  }

  @Test
  void everybodyHasTheirOwnBucket() {
    gate.ask("baker", 10);
    assertTrue(gate.ask("brewer", 10).passes());
  }
}
`,
  'TokenBucket.java': `${ABOUT.TokenBucket}
class TokenBucket implements Limiter {

  /**
   * Counts in drops, so that there are no fractions: each millisecond, as many drops fall in as the limit,
   * and a token is as many drops as the time has milliseconds.
   */
  private static class Bucket {
    private long drops;
    private long at;
  }

  private final Map<String, Bucket> visitors = new HashMap<>();
  private final long full;
${fields(GATE)}
${constructor('TokenBucket', GATE).replace(/ {2}\}\n$/, '    this.full = rule.limit() * rule.millis();\n  }\n')}
  @Override
  public synchronized Verdict ask(String visitor, int cost) {
    rule.check(cost);
    long now = watch.millis();
    Bucket bucket = visitors.computeIfAbsent(visitor, name -> fullBucket(now));
    drip(bucket, now);
    long price = cost * rule.millis();
    if (bucket.drops < price) {
      return Verdict.no(rule, tokens(bucket), Math.ceilDiv(price - bucket.drops, rule.limit()));
    }
    bucket.drops -= price;
    return Verdict.yes(rule, tokens(bucket));
  }

  /** A full bucket is as good as a new one. */
  @Override
  public synchronized void forget() {
    long now = watch.millis();
    visitors.values().forEach(bucket -> drip(bucket, now));
    visitors.values().removeIf(bucket -> bucket.drops == full);
  }

  @Override
  public synchronized int remembers() {
    return visitors.size();
  }

  private Bucket fullBucket(long now) {
    Bucket bucket = new Bucket();
    bucket.drops = full;
    bucket.at = now;
    return bucket;
  }

  private void drip(Bucket bucket, long now) {
    bucket.drops = Math.min(full, bucket.drops + (now - bucket.at) * rule.limit());
    bucket.at = now;
  }

  private int tokens(Bucket bucket) {
    return (int) (bucket.drops / rule.millis());
  }
}
`,
  'LimitFilterTest.java': `/** Only the filter is real in here. Whether the gate is shut is up to you. */
@WebMvcTest(MillController.class)
class LimitFilterTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private Sluice sluice;
  @MockitoBean private Customers customers;
  @MockitoBean private Alarm alarm;

  @Test
  void saysHowManyAreLeft() throws Exception {
    when(sluice.ask("/mill/bucket/boat", "127.0.0.1")).thenReturn(new Verdict(true, 10, 7, 0));
    mvc.perform(get("/mill/bucket/boat"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.sacks").value(1))
        .andExpect(header().string("RateLimit-Limit", "10"))
        .andExpect(header().string("RateLimit-Remaining", "7"));
    verify(alarm, never()).refused(any());
  }

  @ParameterizedTest(name = "{0} ms are {1} s")
  @CsvSource({
      "1, 1",
      "1000, 1",
      "1001, 2"
  })
  void saysWhenToComeBack(long millis, String seconds) throws Exception {
    when(sluice.ask("/mill/bucket/boat", "127.0.0.1")).thenReturn(new Verdict(false, 10, 0, millis));
    mvc.perform(get("/mill/bucket/boat"))
        .andExpect(status().isTooManyRequests())
        .andExpect(header().string("Retry-After", seconds));
    verify(alarm).refused("127.0.0.1");
  }

  @Test
  void knowsWhoHasAKey() throws Exception {
    when(customers.byKey("baker-7f3a91")).thenReturn(Optional.of("baker"));
    when(sluice.ask("/mill/bucket/boat", "baker")).thenReturn(new Verdict(true, 10, 9, 0));
    mvc.perform(get("/mill/bucket/boat").header("X-Api-Key", "baker-7f3a91"))
        .andExpect(status().isOk());
  }
}
`,
  'LimitFilter.java': `/** Stands in front of the whole app. */
@Component
class LimitFilter extends OncePerRequestFilter {
  private final Sluice sluice;
  private final Customers customers;
  private final Alarm alarm;

${constructor('LimitFilter', [['Sluice', 'sluice'], ['Customers', 'customers'], ['Alarm', 'alarm']])}
  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return sluice.isOpen(request.getRequestURI());
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String visitor = customers.byKey(request.getHeader("X-Api-Key")).orElse(request.getRemoteAddr());
    Verdict verdict = sluice.ask(request.getRequestURI(), visitor);
    response.setHeader("RateLimit-Limit", String.valueOf(verdict.limit()));
    response.setHeader("RateLimit-Remaining", String.valueOf(verdict.left()));
    if (verdict.passes()) {
      chain.doFilter(request, response);
      return;
    }
    alarm.refused(visitor);
    long seconds = Math.ceilDiv(verdict.waitMillis(), 1000);
    response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
    response.setHeader("Retry-After", String.valueOf(seconds));
    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
    response.setCharacterEncoding("UTF-8");
    response.getWriter().write("""
        {"title": "Too Many Requests", "status": 429, "detail": "The gate is shut. Come back in %d s."}
        """.formatted(seconds));
  }
}
`,
  'AlarmTest.java': `@ExtendWith(MockitoExtension.class)
class AlarmTest {
  private long now = 0;
  @Mock private Pager pager;
  private Alarm alarm;

  @BeforeEach
  void setUp() {
    alarm = new Alarm(pager, () -> now);
  }

  @Test
  void ringsOnceHoweverOftenTheyKnock() {
    alarm.refused("baker");
    alarm.refused("baker");
    now = 3_599_999;
    alarm.refused("baker");
    verify(pager).ring(contains("baker"));
  }

  @Test
  void ringsAgainAnHourAfterTheLastRing() {
    alarm.refused("baker");
    now = 1_800_000;
    alarm.refused("baker");
    now = 3_600_000;
    alarm.refused("baker");
    verify(pager, times(2)).ring(contains("baker"));
  }

  @Test
  void ringsForEverybody() {
    alarm.refused("baker");
    alarm.refused("brewer");
    verify(pager).ring(contains("baker"));
    verify(pager).ring(contains("brewer"));
  }

  @Test
  void nobodyNoticesABrokenPager() {
    doThrow(new IllegalStateException("No signal")).when(pager).ring(any());
    assertDoesNotThrow(() -> alarm.refused("baker"));
  }
}
`,
  'Alarm.java': `/**
 * Rings when somebody stands in front of a shut gate, and says who it is. After that, it's quiet about
 * this visitor for an hour, however often they knock. The hour begins when it rings.
 * If the pager is broken, nobody else notices.
 */
@Component
class Alarm {
  private static final Logger log = LoggerFactory.getLogger(Alarm.class);
  private static final long HOUR = Duration.ofHours(1).toMillis();

  /** When it last rang, and for whom. */
  private final Map<String, Long> rang = new HashMap<>();
  private final Pager pager;
  private final Watch watch;

${constructor('Alarm', [['Pager', 'pager'], ['Watch', 'watch']])}
  /** This visitor has just been refused. */
  void refused(String visitor) {
    if (isNew(visitor)) {
      try {
        pager.ring(visitor + " stands in front of a shut gate");
      } catch (RuntimeException e) {
        log.error("The pager is broken", e);
      }
    }
  }

  private synchronized boolean isNew(String visitor) {
    long now = watch.millis();
    rang.values().removeIf(at -> now - at >= HOUR);
    return rang.putIfAbsent(visitor, now) == null;
  }
}
`,
}
