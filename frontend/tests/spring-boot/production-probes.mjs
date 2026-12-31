// Programs about running in production: settings, profiles, health and numbers.

const get = (...urls) => urls.map(u => ['GET', u])
const settings = (code, more = []) => [{ name: 'App.java', code }, ...more.map(([name, text]) => ({ name, code: text }))]
const ON = '@Configuration @ConfigurationPropertiesScan class On {}\n'
const HARBOUR = `${ON}@Validated @ConfigurationProperties("harbour")
record Harbour(@NotBlank String name, @Positive @DefaultValue("4") int berths, @Valid Crane crane, Tower tower) {
  record Crane(@Min(1) int tons) {}
  record Tower(@Min(1) int metres) {}
}
@RestController class Web { private final Harbour harbour; Web(Harbour harbour) { this.harbour = harbour; } @GetMapping("/h") Harbour h() { return harbour; } }
`
const file = text => [['application.properties', text]]
const EXPOSED = 'management.endpoints.web.exposure.include=health,info,metrics,prometheus\n'

const NUMBERS = `@Component class Fill { static final AtomicInteger waiting = new AtomicInteger(3); static final List<String> queue = new ArrayList<>(List.of("a", "b"));
  Fill(MeterRegistry registry) {
    registry.counter("harbour.boats", "kind", "ferry").increment(); registry.counter("harbour.boats", "kind", "ferry").increment(2.5); registry.counter("harbour.boats", "kind", "tug");
    registry.counter("sold.total").increment(); registry.counter("soldTickets").increment(4); registry.counter("sold-now", "sort-of", "a \\"b\\" \\\\ c").increment();
    registry.gauge("harbour.waiting", waiting); registry.gauge("harbour.queue", queue, List::size); registry.gauge("harbour.depth", Tags.of("pier", "north"), waiting);
    Gauge.builder("harbour.water", () -> 3.25).baseUnit("metres").description("How deep it is").register(registry);
    Gauge.builder("harbour.half", queue, q -> q.size() / 2.0).tag("side", "left").register(registry);
    Timer unload = Timer.builder("harbour.unload").description("How long it takes").tag("kind", "ferry").serviceLevelObjectives(Duration.ofMillis(100), Duration.ofMillis(500), Duration.ofSeconds(2)).register(registry);
    unload.record(Duration.ofMillis(120)); unload.record(80, TimeUnit.MILLISECONDS); unload.record(3, TimeUnit.SECONDS); unload.record(Duration.ofMillis(500));
    registry.timer("harbour.plain").record(Duration.ofMillis(250)); registry.timer("wait.seconds").record(Duration.ofSeconds(1));
    Timer.builder("harbour.fine").publishPercentileHistogram().register(registry).record(Duration.ofMillis(5));
    registry.timer("set.slo", "a", "b").record(Duration.ofMillis(30)); registry.timer("set.fine.one").record(Duration.ofMillis(30));
    DistributionSummary sacks = DistributionSummary.builder("harbour.load").baseUnit("sacks").serviceLevelObjectives(10, 50).register(registry); sacks.record(30); sacks.record(50); sacks.record(51.5);
    registry.summary("harbour.crew", "ship", "Alba").record(4);
  }
}
`
const PROM = 'harbour_boats,harbour_boats_total,sold,sold_total,soldTickets,sold_now,harbour_unload_seconds_count,harbour_waiting,harbour_queue,harbour_depth,harbour_water_metres,harbour_half,harbour_unload_seconds,harbour_unload_seconds_max,harbour_plain_seconds,wait_seconds,harbour_load_sacks,harbour_crew'.split(',')

export const PRODUCTION = [
  // ---- Settings with a type ----
  { name: 'settings of every kind', files: settings(`${ON}enum Level { LOW, VERY_HIGH }
@ConfigurationProperties("harbour-one")
record Harbour(String name, Integer unset, int zero, boolean open, double share, Duration patience, Duration bare, @DefaultValue("2m") Duration otherwise, Level level, List<String> kinds, List<Integer> numbers, List<String> none, @DefaultValue({"a", "b"}) List<String> both,
  @DefaultValue List<String> empty, String[] array, Set<Level> levels, Map<String, Integer> depth, Map<String, String> noMap, Map<Level, Duration> byLevel, Prices prices, @DefaultValue Prices usual, Prices missing, List<Berth> berths, Map<String, Berth> byName, String blank, int pricePerZone, String joined, LocalTime opens) {}
record Prices(@DefaultValue("5") int ferry, int cruise) {}
record Berth(String name, @DefaultValue("10") int length, List<String> tags) {}
@RestController class Web { private final Harbour harbour; Web(Harbour harbour) { this.harbour = harbour; } @GetMapping("/h") Harbour h() { return harbour; } @GetMapping("/text") String text(@Value("\${harbour-one.price-per-zone}") int zone, @Value("\${harbour-one.nothing:none}") String none) { return harbour.level() + " " + zone + " " + none; } }`,
  file(`harbour-one.name = Calder harbour
# a comment
harbour-one.open=yes
harbour-one.share=0.25
harbour-one.patience=90s
harbour-one.bare=1500
harbour-one.level=very-high
harbour-one.kinds=ferry, tug ,  sail
harbour-one.numbers=3,1,2
harbour-one.array=x,y
harbour-one.levels=low,VERY_HIGH,low
harbour-one.depth.north=9
harbour-one.depth.south-pier=12
harbour-one.depth.West=3
harbour-one.by-level.low=1s
harbour-one.by-level.very-high=2h
harbour-one.prices.cruise=20
harbour-one.berths[0].name=A
harbour-one.berths[1].name=B
harbour-one.berths[1].length=40
harbour-one.berths[1].tags=deep,new
harbour-one.by-name.first.length=7
harbour-one.by-name.second.name=S
harbour-one.blank=
harbour-one.pricePerZone=4
harbour-one.joined=\${harbour-one.name}, \${harbour-one.missing:nobody}
harbour-one.opens=08:30`)), requests: get('/h') },
  { name: 'settings in a class with setters', files: settings(`@Component @ConfigurationProperties(prefix = "mail")
class Mail { private String from = "nobody"; private int tries = 3; private List<String> to = new ArrayList<>(); private Box box = new Box(); private Duration wait = Duration.ofSeconds(5);
  public String getFrom() { return from; } public void setFrom(String from) { this.from = from; } public int getTries() { return tries; } public void setTries(int tries) { this.tries = tries; }
  public List<String> getTo() { return to; } public void setTo(List<String> to) { this.to = to; } public Box getBox() { return box; } public void setBox(Box box) { this.box = box; } public Duration getWait() { return wait; } public void setWait(Duration wait) { this.wait = wait; }
  static class Box { private String colour = "red"; public String getColour() { return colour; } public void setColour(String colour) { this.colour = colour; } } }
@Configuration @EnableConfigurationProperties(Post.class) class On {}
@ConfigurationProperties("post") class Post { private final String town; private final int size; Post(String town, @DefaultValue("7") int size) { this.town = town; this.size = size; } public String getTown() { return town; } public int getSize() { return size; } }
@RestController class Web { private final Mail mail; private final Post post; Web(Mail mail, Post post) { this.mail = mail; this.post = post; } @GetMapping("/m") Mail m() { return mail; } @GetMapping("/p") Post p() { return post; } }`, file('mail.from=a@b.de\nmail.to[0]=x\nmail.to[1]=y\nmail.box.colour=blue\npost.town=Calder')), requests: get('/m', '/p') },
  { name: 'settings that nobody checks', files: settings(HARBOUR.replace('@Validated ', ''), file('harbour.berths=-3')), requests: get('/h') },
  { name: 'settings that fit', files: settings(HARBOUR, file('harbour.name=Calder\nharbour.tower.metres=0')), requests: get('/h') },
  ...[['harbour.name= '], ['harbour.name=C\nharbour.berths=0'], ['harbour.name=C\nharbour.berths=many'], ['harbour.name=C\nharbour.crane.tons=0'], ['harbour.berths=3']].map(([text]) => ({ name: `settings that stop the start: ${text.replace(/\n/g, ', ')}`, fails: true, files: settings(HARBOUR, file(text)) })),
  { name: 'settings without a scan', fails: true, files: settings(HARBOUR.replace('@ConfigurationPropertiesScan ', ''), file('harbour.name=C')) },
  { name: 'settings: a list with a gap', fails: true, files: settings(`${ON}@ConfigurationProperties("h") record H(List<String> a) {}\n@RestController class Web { Web(H h) {} }`, file('h.a[0]=x\nh.a[2]=y')) },
  { name: 'settings: a prefix in capitals', fails: true, files: settings(`${ON}@ConfigurationProperties("myHarbour") record H(String a) {}\n@RestController class Web { Web(H h) {} }`, file('myHarbour.a=x')) },
  { name: 'settings: a placeholder that leads nowhere', files: settings(`${ON}@ConfigurationProperties("h") record H(String a, String b, @DefaultValue("x") String c) {}\n@RestController class Web { private final H h; Web(H h) { this.h = h; } @GetMapping("/h") H h() { return h; } }`, file('h.a=${NOWHERE}\nh.b=at ${NOWHERE:home}, ${h.a}')), requests: get('/h') },
  { name: 'settings: a number that leads nowhere', fails: true, files: settings(`${ON}@ConfigurationProperties("h") record H(int a) {}\n@RestController class Web { Web(H h) {} }`, file('h.a=${NOWHERE}')) },

  { name: 'settings by another name', settings: { FARE_PERZONE: '7', FARE_MAX_ZONES: '9', 'TOWN': 'Lyon' }, files: settings(`@Configuration class On {}
@RestController class Web { @Value("\${fare.per-zone:1}") int perZone; @Value("\${fare.perZone:1}") int camel; @Value("\${FARE_PERZONE:1}") int capitals; @Value("\${fare.max-zones:1}") int max; @Value("\${ferry-line.size:1}") int size; @Value("\${ferryLine.size:1}") int camelSize; @Value("\${FERRY_LINE_SIZE:1}") int bigSize; @Value("\${porter.key}") String key; @Value("\${town:x}") String town; @Value("\${my.own:x}") String own; private final Environment env; Web(Environment env) { this.env = env; }
  @GetMapping("/v") List<Object> v() { return List.of(perZone, camel, capitals, max, size, camelSize, bigSize, key, town, own); }
  @GetMapping("/e") List<Object> e() { return List.of(env.getProperty("fare.per-zone", "none"), env.getProperty("fare.perZone", "none"), env.getProperty("FARE_PERZONE", "none"), env.getProperty("ferry-line.size", "none"), env.getProperty("ferryLine.size", "none"), env.getProperty("my.own", "none"), env.getProperty("myOwn", "none")); } }`, file('ferryLine.size=5\nporter.key=${PORTER_KEY:open}\nmyOwn=z')), requests: get('/v', '/e') },

  { name: 'settings from the machine, over those of the file', settings: { FARE_MAX_ZONES: '9', FARE_NAME: 'night', FARE_LINES_0_: 'a', FARE_KINDS: 'x,y' }, files: settings(`${ON}@ConfigurationProperties("fare") record Fare(int maxZones, String name, int perZone, List<String> kinds) {}
@RestController class Web { private final Fare fare; @Value("\${fare.max-zones}") int max; Web(Fare fare) { this.fare = fare; } @GetMapping("/f") Fare f() { return fare; } @GetMapping("/m") int m() { return max; } }`, file('fare.max-zones=1\nfare.name=day\nfare.per-zone=2\nfare.kinds=z')), requests: get('/f', '/m') },

  // ---- Profiles ----
  ...['', 'prod', 'dev,prod', 'prod,eu', 'eu,prod', 'test'].map(active => ({
    name: `profiles: ${active || 'none'}`, settings: active && { 'spring.profiles.active': active }, files: settings(`interface Sender { String who(); }
@Component @Profile("prod") class Real implements Sender { public String who() { return "real"; } }
@Component @Profile("!prod") class Fake implements Sender { public String who() { return "fake"; } }
@Component @Profile({"dev", "test"}) class Toy {} @Component @Profile("prod & eu") class Both {} @Component @Profile("(dev | eu) & !test") class Mixed {} @Component @Profile("default") class Plain {}
@Configuration class Make { @Bean @Profile("eu") String town() { return "Lyon"; } @Bean @Profile("!eu") String elsewhere() { return "Ohio"; } }
@RestController class Web { private final Sender sender; private final Environment env; private final List<Toy> toys; private final String town; @Value("\${greeting}") String greeting; @Value("\${size:0}") int size;
  private final ObjectProvider<Both> both; private final ObjectProvider<Mixed> mixed; private final ObjectProvider<Plain> plain;
  Web(Sender sender, Environment env, List<Toy> toys, String town, ObjectProvider<Both> both, ObjectProvider<Mixed> mixed, ObjectProvider<Plain> plain) { this.sender = sender; this.env = env; this.toys = toys; this.town = town; this.both = both; this.mixed = mixed; this.plain = plain; }
  @GetMapping("/who") List<Object> who() { return List.of(sender.who(), toys.size(), town, greeting, size, both.getIfAvailable() != null, mixed.getIfAvailable() != null, plain.getIfAvailable() != null); }
  @GetMapping("/env") List<Object> env() { return List.of(env.getActiveProfiles(), env.getProperty("greeting"), env.getProperty("nope", "x"), env.getProperty("size", Integer.class, 9), env.matchesProfiles("prod"), env.matchesProfiles("!prod", "eu")); } }`,
    [['application.properties', 'greeting=hello from ${place:nowhere}\nsize=1'], ['application-prod.properties', 'size=2\nplace=prod'], ['application-eu.properties', 'size=3\nplace=eu'], ['application-dev.properties', 'greeting=hey']]), requests: get('/who', '/env'),
  })),
  ...['', 'prod'].map(active => ({ name: `profiles: a file for whoever has none, with ${active || 'none'}`, settings: active && { 'spring.profiles.active': active }, files: settings(`${ON}@ConfigurationProperties("h") record H(Map<String, String> at) {}
@RestController class Web { private final H h; Web(H h) { this.h = h; } @GetMapping("/h") Map<String, String> h() { return new TreeMap<>(h.at()); } }`, [['application.properties', 'h.at.a=1'], ['application-default.properties', 'h.at.b=2\nh.at.a=3'], ['application-prod.properties', 'h.at.c=4']]), requests: get('/h') })),
  { name: 'profiles: nobody left for the job', fails: true, files: settings('interface Sender { String who(); }\n@Component @Profile("prod") class Real implements Sender { public String who() { return "real"; } }\n@RestController class Web { Web(Sender sender) {} }') },

  // ---- Health ----
  ...['', 'management.endpoint.health.show-details=always\n', 'management.endpoint.health.show-components=always\n'].map(more => ({
    name: `health: ${more.trim() || 'as it is'}`, watch: ['content-type'], files: settings(`@Component class CraneHealthIndicator implements HealthIndicator { static String state = "UP";
  public Health health() { return switch (state) { case "UP" -> Health.up().withDetail("cranes", 3).withDetail("names", List.of("a", "b")).build(); case "DOWN" -> Health.down().withDetail("cranes", 0).build(); case "THROW" -> throw new IllegalStateException("no crane"); case "EX" -> Health.down(new IllegalStateException("no crane")).build(); case "OUT" -> Health.outOfService().build(); case "UNKNOWN" -> Health.unknown().build(); default -> Health.status(state).build(); }; } }
@Component class TideHealthIndicator extends AbstractHealthIndicator { static boolean ok = true; @Override protected void doHealthCheck(Health.Builder builder) throws Exception { if (!ok) throw new IOException("no water"); builder.withDetail("metres", 4).up(); } }
@Configuration class Make { @Bean HealthIndicator gulls() { return () -> Health.up().withDetail("gulls", 40).build(); } }
@RestController class Web { @PostMapping("/crane/{s}") void crane(@PathVariable String s) { CraneHealthIndicator.state = s; } @PostMapping("/tide/{ok}") void tide(@PathVariable boolean ok) { TideHealthIndicator.ok = ok; } }`,
    file(`${EXPOSED}${more}management.health.diskspace.enabled=false\nmanagement.endpoint.health.group.liveness.include=livenessState,crane\nmanagement.endpoint.health.group.ready.include=tide,gulls\nmanagement.endpoint.health.group.ready.show-details=always`)),
    requests: [...get('/actuator/health', '/actuator/health/liveness', '/actuator/health/readiness', '/actuator/health/ready', '/actuator/health/crane', '/actuator/health/gulls', '/actuator/health/none'),
      ...['DOWN', 'EX', 'OUT', 'UNKNOWN', 'BUSY', 'THROW'].flatMap(s => [['POST', `/crane/${s}`], ['GET', '/actuator/health'], ['GET', '/actuator/health/liveness']]), ['POST', '/crane/UP'], ['POST', '/tide/false'], ...get('/actuator/health', '/actuator/health/ready', '/actuator/health/liveness', '/actuator/env')],
  })),
  { name: 'health: a group with somebody who isn’t there', fails: true, files: settings('@RestController class Web {}', file('management.endpoint.health.group.liveness.include=livenessState,nobody')) },
  { name: 'health: only what is open', files: settings('@RestController class Web { @GetMapping("/a") String a() { return "a"; } }', file('management.endpoint.health.probes.enabled=false')), requests: get('/actuator', '/actuator/health', '/actuator/health/liveness', '/actuator/metrics', '/a') },
  { name: 'health: another address', files: settings('@RestController class Web { @GetMapping("/a") String a() { return "a"; } }', file('management.endpoints.web.base-path=/manage\nmanagement.endpoints.web.exposure.include=*\nmanagement.endpoints.web.exposure.exclude=metrics\nmanagement.info.env.enabled=true\ninfo.app.name=calder\ninfo.app.version=1.2')), requests: get('/actuator/health', '/manage/health', '/manage/info', '/manage/metrics') },

  // ---- Numbers ----
  { name: 'numbers: for Prometheus', watch: ['content-type'], files: settings(NUMBERS, file(`${EXPOSED}management.metrics.distribution.slo.set.slo=10ms,50ms\nmanagement.metrics.distribution.percentiles-histogram.set.fine=true`)), requests: get(...[...PROM, 'harbour_fine_seconds', 'set_slo_seconds', 'set_fine_one_seconds'].map(n => `/actuator/prometheus?includedNames=${n}`), `/actuator/prometheus?includedNames=${PROM.join()}`) },
  { name: 'numbers: in words', watch: ['content-type'], files: settings(NUMBERS, file(`${EXPOSED}management.metrics.tags.app=calder\nmanagement.metrics.tags.region=eu`)), requests: get(...['sold.total', 'harbour.boats?tag=kind:ferry', 'harbour.boats?tag=kind:none', 'harbour.boats?tag=kind', 'harbour.waiting', 'harbour.depth', 'harbour.water', 'harbour.unload', 'harbour.load', 'harbour.plain?tag=app:calder', 'none'].map(n => `/actuator/metrics/${n}`), '/actuator/prometheus?includedNames=harbour_boats_total') },
  { name: 'numbers: what Java sees', files: settings(`@RestController class Web { private final MeterRegistry registry; Web(MeterRegistry registry) { this.registry = registry; }
  private String tried(Runnable work) { try { work.run(); return "fine"; } catch (RuntimeException e) { return e.getClass().getSimpleName() + ": " + e.getMessage(); } }
  @GetMapping("/a") List<Object> a() { Counter c = registry.counter("a", "k", "v"); c.increment(); c.increment(2); Timer t = registry.timer("t"); t.record(Duration.ofMillis(100)); t.record(Duration.ofMillis(300));
    int made = t.record(() -> 5); Timer.Sample sample = Timer.start(registry); long nanos = sample.stop(registry.timer("s"));
    return List.of(c.count(), registry.counter("a", "k", "v") == c, t.count(), t.totalTime(TimeUnit.MILLISECONDS) >= 400, t.max(TimeUnit.SECONDS), made, nanos >= 0, registry.timer("s").count(), registry.gauge("g", 5), registry.get("a").tag("k", "v").counter().count(), registry.find("nope").counter() == null, registry.get("a").counters().size()); }
  @GetMapping("/b") List<String> b() { return List.of(tried(() -> registry.counter("b", "odd")), tried(() -> registry.counter("a2").increment(-1)), tried(() -> { registry.counter("same"); registry.timer("same"); }), tried(() -> registry.get("c").tag("k", "v").counter()), tried(() -> registry.get("a2").timer()), tried(() -> registry.get("a2").tag("k", "v").counter()), tried(() -> registry.get("a").tag("k", "w").counter()), tried(() -> registry.get("none").gauge()), tried(() -> registry.get("none").summary())); }
  @GetMapping("/d") List<String> d() { registry.counter("e", "k", "1"); registry.counter("e", "k", "2"); return List.of(tried(() -> registry.get("e").tag("k", "3").counter()), tried(() -> registry.get("e").tag("k", "1").tag("z", "9").counter()), tried(() -> registry.get("e").tag("k", "1").timer()), tried(() -> registry.get("zz").tag("k", "1").counter())); }
  @GetMapping("/c") List<Object> c() { SimpleMeterRegistry own = new SimpleMeterRegistry(); own.counter("x").increment(); own.summary("y").record(4); own.summary("y").record(6); return List.of(own.counter("x").count(), own.summary("y").mean(), own.summary("y").totalAmount(), own.summary("y").max(), own.getMeters().size(), own.find("x").counter().count()); } }`, file(EXPOSED)), requests: get('/a', '/b', '/d', '/c') },
  { name: 'numbers: every request is counted', files: settings(`@ResponseStatus(HttpStatus.CONFLICT) class Full extends RuntimeException { Full() { super("full"); } } class Odd extends RuntimeException { Odd() { super("odd"); } }
@RestControllerAdvice class Advice { @ExceptionHandler(Odd.class) ResponseEntity<String> odd(Odd e) { return ResponseEntity.status(422).body("odd"); } }
record Boat(@NotBlank String name) {}
@RestController class Web { @GetMapping("/boats/{id}") String boat(@PathVariable int id) { if (id == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "no boat"); if (id == 1) throw new Full(); if (id == 2) throw new Odd(); if (id == 3) throw new IllegalStateException("broken"); return "boat " + id; } @PostMapping("/boats") String add(@Valid @RequestBody Boat boat) { return boat.name(); } @GetMapping("/") String home() { return "home"; } }`, file(EXPOSED)),
    requests: [...get('/boats/9', '/boats/8', '/boats/0', '/boats/1', '/boats/2', '/boats/3', '/boats/x', '/nothing/here', '/'), ['POST', '/boats', { body: { name: 'A' } }], ['POST', '/boats', { body: { name: '' } }], ['DELETE', '/boats/1'],
      ...get(...['exception:none', 'exception:ResponseStatusException', 'exception:Full', 'exception:Odd', 'exception:IllegalStateException', 'exception:MethodArgumentTypeMismatchException', 'exception:MethodArgumentNotValidException', 'exception:HttpRequestMethodNotSupportedException', 'exception:NoResourceFoundException', 'status:404', 'status:405', 'status:409', 'status:422', 'status:500', 'status:400', 'uri:/', 'uri:root', 'uri:/**', 'uri:NOT_FOUND', 'uri:UNKNOWN', 'uri:/boats/{id}'].map(t => `/actuator/metrics/http.server.requests?tag=${encodeURIComponent(t)}`))] },
  { name: 'numbers: behind a guard', files: settings(`@Configuration @EnableWebSecurity class Guard { @Bean SecurityFilterChain chain(HttpSecurity http) throws Exception { return http.authorizeHttpRequests(a -> a.requestMatchers("/actuator/**").permitAll().anyRequest().authenticated()).httpBasic(Customizer.withDefaults()).build(); } }
@RestController class Web { @GetMapping("/a") String a() { return "a"; } }`, file(EXPOSED)), requests: get('/a', '/none', '/actuator/health', '/actuator/metrics/http.server.requests?tag=status:401', '/actuator/metrics/http.server.requests?tag=status:200') },

  // ---- Notes for the log ----
  { name: 'notes for the log', files: settings(`@RestController class Web {
  @GetMapping("/put/{v}") String put(@PathVariable String v) { MDC.put("request", v); MDC.put("other", "o"); MDC.remove("other"); return MDC.get("request") + " " + MDC.get("other"); }
  @GetMapping("/copy") Map<String, String> copy() { MDC.clear(); MDC.put("a", "1"); Map<String, String> notes = MDC.getCopyOfContextMap(); MDC.clear(); MDC.setContextMap(Map.of("b", "2")); notes.put("c", MDC.get("a") + MDC.get("b")); MDC.clear(); return notes; } }`), requests: get('/put/x', '/copy') },
]
