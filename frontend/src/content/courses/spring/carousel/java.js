// The Java of module 12: Carousel, a queue for jobs that loses nothing. What's given, what the learner starts with, and one way to do it.
import { file } from '../parts.js'

export const GIVEN = [
  file('CarouselApplication.java', `@SpringBootApplication
@ConfigurationPropertiesScan
class CarouselApplication {
  public static void main(String[] args) {
    SpringApplication.run(CarouselApplication.class, args);
  }
}
`),
  file('Job.java', `/** Where a job is right now. */
enum State { WAITING, RUNNING, DONE, LOST, BLOCKED }

/** One job on the belt. It's a row in the database, so it's still there when the app isn't. */
@Entity
class Job {
  static final int MOST_LETTERS = 500;

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  /** Says which Handler does it, and with what: "scan", "LF12-3". */
  private String type;
  private String payload;

  /** The higher, the sooner. */
  private int priority;

  @Enumerated(EnumType.STRING)
  private State state;

  /** Nobody takes it before that. */
  private Instant runAt;

  /** How often it has been tried. Back from the lost property, it begins at 0 again. */
  private int attempt;

  /** Goes up by one each time that somebody takes the job, and never down. So nobody mistakes an old porter for the new one. */
  private int ticket;

  private String porter;

  /** Until then, the job belongs to its porter. Whoever takes longer has to say so in time. */
  private Instant heldUntil;

  @Column(length = MOST_LETTERS)
  private String result;

  @Column(length = MOST_LETTERS)
  private String lastError;

  /** There's only ever one job with this key. Most jobs have none. */
  @Column(unique = true)
  private String onceKey;

  private Instant finishedAt;

  protected Job() {}

  Job(Suitcase suitcase, State state, Instant runAt) {
    this.type = suitcase.type();
    this.payload = suitcase.payload();
    this.priority = suitcase.priority();
    this.onceKey = suitcase.onceKey();
    this.state = state;
    this.runAt = runAt;
  }

  Long getId() { return id; }
  String getType() { return type; }
  String getPayload() { return payload; }
  int getPriority() { return priority; }
  State getState() { return state; }
  Instant getRunAt() { return runAt; }
  int getAttempt() { return attempt; }
  int getTicket() { return ticket; }
  String getPorter() { return porter; }
  Instant getHeldUntil() { return heldUntil; }
  String getResult() { return result; }
  String getLastError() { return lastError; }
  String getOnceKey() { return onceKey; }
  Instant getFinishedAt() { return finishedAt; }
}
`),
  file('Suitcase.java', `/** What somebody wants to have done. You pack it bit by bit: Suitcase.of("scan", "LF12-3").urgent(5).once("LF12-3") */
record Suitcase(String type, String payload, int priority, Instant notBefore, String onceKey, List<Long> forIds) {

  static Suitcase of(String type, String payload) {
    return new Suitcase(type, payload, 0, null, null, List.of());
  }

  Suitcase urgent(int priority) {
    return new Suitcase(type, payload, priority, notBefore, onceKey, forIds);
  }

  Suitcase at(Instant notBefore) {
    return new Suitcase(type, payload, priority, notBefore, onceKey, forIds);
  }

  /** If there's a job with this key already, nobody wants a second one. */
  Suitcase once(String key) {
    return new Suitcase(type, payload, priority, notBefore, key, forIds);
  }

  /** It has to wait until all of these jobs are done. */
  Suitcase after(List<Long> ids) {
    return new Suitcase(type, payload, priority, notBefore, onceKey, List.copyOf(ids));
  }
}

/** There's a new job on the belt. */
record JobPut(Long id) {}
`),
  file('Handler.java', `/** Knows how to do one kind of work. */
interface Handler {

  /** The word that a job has as its type: "scan". */
  String type();

  /** Does it. What comes back is kept with the job. If this throws something, it's tried again later. */
  String handle(Work work) throws Exception;
}

/** Trying again won't help: the suitcase has no address, the passenger doesn't exist. */
class Hopeless extends RuntimeException {
  Hopeless(String message) {
    super(message);
  }
}

/** Somebody else has this job by now. Put everything down and go. */
class TooLate extends RuntimeException {}

/** What a handler knows about its job. */
class Work {
  private final String payload;
  private final int attempt;
  private final List<String> results;
  private final Runnable sign;

  Work(String payload, int attempt, List<String> results, Runnable sign) {
    this.payload = payload;
    this.attempt = attempt;
    this.results = results;
    this.sign = sign;
  }

  String payload() { return payload; }
  int attempt() { return attempt; }

  /** What came out of the jobs that this one had to wait for. */
  List<String> results() { return results; }

  /** Say this now and then if it takes long. It throws a TooLate if somebody else has the job by now. */
  void stillHere() { sign.run(); }
}

/** Knows who does what. */
@Component
class Handlers {
  private final Map<String, Handler> byType;

  Handlers(List<Handler> all) {
    this.byType = all.stream().collect(Collectors.toMap(Handler::type, handler -> handler));
  }

  Handler find(String type) {
    Handler handler = byType.get(type);
    if (handler == null) {
      throw new IllegalArgumentException("Nobody here knows how to do “" + type + "”");
    }
    return handler;
  }
}
`),
  file('Link.java', `/** This job has to wait for that one. */
@Entity
class Link {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private Long jobId;
  private Long forId;

  protected Link() {}

  Link(Long jobId, Long forId) {
    this.jobId = jobId;
    this.forId = forId;
  }

  Long getJobId() { return jobId; }
  Long getForId() { return forId; }
}

interface Links extends JpaRepository<Link, Long> {
  List<Link> findByJobIdIn(List<Long> jobIds);
}
`),
  file('Repeat.java', `/** A job that comes again and again: every morning at eight. */
@Entity
class Repeat {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(unique = true)
  private String name;

  /** 0 8 * * MON-FRI, and where the clock hangs: Europe/London. */
  private String cron;
  private String zone;

  private String type;
  private String payload;

  /** When it's due the next time. */
  private Instant nextAt;

  protected Repeat() {}

  Repeat(String name, String cron, String zone, String type, String payload, Instant nextAt) {
    this.name = name;
    this.cron = cron;
    this.zone = zone;
    this.type = type;
    this.payload = payload;
    this.nextAt = nextAt;
  }

  Long getId() { return id; }
  String getName() { return name; }
  String getCron() { return cron; }
  String getZone() { return zone; }
  String getType() { return type; }
  String getPayload() { return payload; }
  Instant getNextAt() { return nextAt; }

  void moveTo(Instant nextAt) {
    this.nextAt = nextAt;
  }
}

interface Repeats extends JpaRepository<Repeat, Long> {
  List<Repeat> findByNextAtLessThanEqual(Instant now);
}
`),
  file('CarouselSettings.java', `/**
 * Everything that can be set, from application.properties.
 *
 * @param every    how often somebody looks after the belt
 * @param porters  how many work here at the same time
 * @param hold     how long a job belongs to its porter without a sign of life
 * @param attempts how often a job is tried before it goes to the lost property
 * @param pause    how long it waits after the first failure
 * @param longest  no pause is longer than this
 */
@ConfigurationProperties("carousel")
record CarouselSettings(Duration every, int porters, Duration hold, int attempts, Duration pause, Duration longest) {}
`),
  file('Watch.java', `/** What time is it? In a test, it's as late as you say. */
interface Watch {
  Instant now();
}

@Configuration
class WatchConfig {

  @Bean
  Watch watch() {
    return Instant::now;
  }
}
`),
  file('Shift.java', `/** Sends the porters to the belt: every now and then, and as soon as there's a new job. */
@Component
class Shift {
  private final Porters porters;
  private final Timetable timetable;
  private final ThreadPoolTaskExecutor hall;
  private final List<String> names;
  private final Set<String> busy = ConcurrentHashMap.newKeySet();
  private volatile boolean open = true;

  Shift(Porters porters, Timetable timetable, ThreadPoolTaskExecutor hall, CarouselSettings settings,
        @Value("\${carousel.names:Ada,Ben,Cleo,Dan,Eve,Finn,Gil,Hana}") String names) {
    this.porters = porters;
    this.timetable = timetable;
    this.hall = hall;
    this.names = Stream.of(names.split(",")).limit(settings.porters()).toList();
  }

  /** Whatever got stuck somewhere gets going again here, at the latest. */
  @Scheduled(initialDelayString = "\${carousel.every}", fixedDelayString = "\${carousel.every}")
  void round() {
    timetable.look();
    porters.rescue();
    porters.release();
    nudge();
  }

  /** The job is saved for good. So nobody has to wait for the next round. */
  @TransactionalEventListener(fallbackExecution = true)
  void newJob(JobPut job) {
    nudge();
  }

  /** Whoever is sitting around goes to the belt, and stays until it's empty. */
  private void nudge() {
    for (String name : names) {
      if (open && busy.add(name)) {
        hall.execute(() -> work(name));
      }
    }
  }

  private void work(String name) {
    try {
      while (open && porters.next(name)) {
        // And on to the next one.
      }
    } finally {
      busy.remove(name);
    }
  }

  /** The app stops. Everybody finishes what they have in their hands, and takes nothing new. */
  @EventListener(ContextClosedEvent.class)
  void closingTime() {
    open = false;
  }
}

@Configuration
@EnableScheduling
class ShiftConfig {

  @Bean
  ThreadPoolTaskExecutor hall(CarouselSettings settings) {
    ThreadPoolTaskExecutor hall = new ThreadPoolTaskExecutor();
    hall.setCorePoolSize(Math.max(1, settings.porters()));
    hall.setThreadNamePrefix("porter-");
    hall.setWaitForTasksToCompleteOnShutdown(true);
    hall.setAwaitTerminationSeconds(30);
    return hall;
  }
}
`),
  file('Airport.java', `/** The work at this airport. It takes a while, and the page can make trouble. */
@Component
class Trouble {
  volatile boolean fog;
  final AtomicInteger banana = new AtomicInteger();

  static void takesAWhile(long millis) throws InterruptedException {
    Thread.sleep(millis);
  }
}

/** No Exception, but an Error: somebody lies on the floor, and nobody is left to say what went wrong. */
class PorterDown extends Error {
  PorterDown(String message) {
    super(message);
  }
}

/** Reads the label. In the fog, it can't. */
@Component
class Scan implements Handler {
  private final Trouble trouble;

  Scan(Trouble trouble) {
    this.trouble = trouble;
  }

  @Override
  public String type() { return "scan"; }

  @Override
  public String handle(Work work) throws Exception {
    Trouble.takesAWhile(900);
    if (trouble.fog) {
      throw new IllegalStateException("Can't read the label in this fog");
    }
    if (work.payload().contains("snake")) {
      throw new Hopeless("There's a snake in it. That won't get better by trying again");
    }
    return work.payload();
  }
}

/** Carries a suitcase into the plane. Bananas on the floor don't help. */
@Component
class Load implements Handler {
  private final Trouble trouble;

  Load(Trouble trouble) {
    this.trouble = trouble;
  }

  @Override
  public String type() { return "load"; }

  @Override
  public String handle(Work work) throws Exception {
    Trouble.takesAWhile(1200);
    if (trouble.banana.getAndUpdate(left -> Math.max(0, left - 1)) > 0) {
      throw new PorterDown("Slipped on a banana");
    }
    Trouble.takesAWhile(600);
    return work.payload();
  }
}

/** Tells the gate that everything is on board. */
@Component
class Gate implements Handler {

  @Override
  public String type() { return "gate"; }

  @Override
  public String handle(Work work) throws Exception {
    Trouble.takesAWhile(700);
    return work.payload() + " may go, with " + String.join(", ", work.results()) + " on board";
  }
}

/** Sweeps the hall. Nobody has ever thanked it. */
@Component
class Sweep implements Handler {

  @Override
  public String type() { return "sweep"; }

  @Override
  public String handle(Work work) throws Exception {
    for (int corner = 0; corner < 4; corner++) {
      Trouble.takesAWhile(500);
      work.stillHere();
    }
    return "It shines";
  }
}

/** A flight is many jobs: each suitcase is read, then loaded, and in the end the gate hears about it. */
@Service
class Flights {
  private final Belt belt;

  Flights(Belt belt) {
    this.belt = belt;
  }

  /** All of it, or nothing. */
  @Transactional
  public Long depart(String flight, int suitcases) {
    List<Long> loaded = new ArrayList<>();
    for (int i = 1; i <= suitcases; i++) {
      String suitcase = flight + "-" + i;
      Long read = belt.put(Suitcase.of("scan", suitcase).once("scan " + suitcase));
      loaded.add(belt.put(Suitcase.of("load", suitcase).after(List.of(read)).once("load " + suitcase)));
    }
    return belt.put(Suitcase.of("gate", flight).urgent(10).after(loaded).once("gate " + flight));
  }
}
`),
  file('CarouselController.java', `/** What a visitor sends. Only the type is a must. */
record NewJob(String type, String payload, Integer priority, Long in, String key, List<Long> after) {}

record NewRepeat(String name, String cron, String zone, String type, String payload) {}

/** What the page sees of a job. */
record Tag(Long id, String type, String payload, int priority, State state, Instant runAt, int attempt, String porter, Instant heldUntil,
           String result, String lastError, List<Long> after) {}

record Count(State state, long jobs) {}

/** One line on the board with the timetable. */
record Plan(Long id, String name, String cron, String zone, Instant nextAt) {}

record Hall(Instant now, List<Count> counts, List<Tag> belt, List<Tag> done, List<Plan> repeats, boolean fog, int bananas) {}

/** The questions of the page. They only read. */
interface Overview extends JpaRepository<Job, Long> {
  @Query("select j.state, count(j) from Job j group by j.state order by j.state")
  List<Count> counts();

  List<Job> findTop40ByStateNotOrderById(State state);

  List<Job> findTop8ByStateOrderByFinishedAtDescIdDesc(State state);

  Optional<Job> findByOnceKey(String key);
}

@RestController
class CarouselController {
  private final Belt belt;
  private final Flights flights;
  private final Overview overview;
  private final Links links;
  private final Repeats repeats;
  private final Handlers handlers;
  private final Trouble trouble;
  private final Watch watch;

  CarouselController(Belt belt, Flights flights, Overview overview, Links links, Repeats repeats, Handlers handlers, Trouble trouble, Watch watch) {
    this.belt = belt;
    this.flights = flights;
    this.overview = overview;
    this.links = links;
    this.repeats = repeats;
    this.handlers = handlers;
    this.trouble = trouble;
    this.watch = watch;
  }

  @GetMapping("/hall")
  Hall hall() {
    return new Hall(watch.now(), overview.counts(), tags(overview.findTop40ByStateNotOrderById(State.DONE)),
        tags(overview.findTop8ByStateOrderByFinishedAtDescIdDesc(State.DONE)), repeats.findAll(Sort.by("name")).stream().map(CarouselController::plan).toList(), trouble.fog, trouble.banana.get());
  }

  @GetMapping("/jobs/{id}")
  ResponseEntity<Tag> job(@PathVariable Long id) {
    return ResponseEntity.of(overview.findById(id).map(job -> tags(List.of(job)).getFirst()));
  }

  /** 202: it's written down, and it will be done. But it isn't done yet. */
  @PostMapping("/jobs")
  @ResponseStatus(HttpStatus.ACCEPTED)
  Map<String, Long> put(@RequestBody NewJob job) {
    Suitcase suitcase = Suitcase.of(job.type(), job.payload())
        .urgent(job.priority() == null ? 0 : job.priority())
        .at(job.in() == null ? null : watch.now().plusSeconds(job.in()))
        .once(job.key())
        .after(job.after() == null ? List.of() : job.after());
    try {
      return Map.of("id", belt.put(suitcase));
    } catch (DataIntegrityViolationException e) {
      // Somebody else had the same key, and was quicker by a hair. So now there's their job.
      return Map.of("id", overview.findByOnceKey(job.key()).orElseThrow(() -> e).getId());
    }
  }

  @PostMapping("/jobs/{id}/back")
  ResponseEntity<Void> back(@PathVariable Long id) {
    return ResponseEntity.status(belt.putBack(id) ? HttpStatus.NO_CONTENT : HttpStatus.CONFLICT).build();
  }

  @PostMapping("/flights/{flight}")
  @ResponseStatus(HttpStatus.ACCEPTED)
  Map<String, Long> depart(@PathVariable String flight, @RequestParam(defaultValue = "3") int suitcases) {
    return Map.of("gate", flights.depart(flight, suitcases));
  }

  @PostMapping("/repeats")
  @ResponseStatus(HttpStatus.CREATED)
  Plan repeat(@RequestBody NewRepeat it) {
    handlers.find(it.type());
    Instant first = Cron.read(it.cron()).next(watch.now().atZone(ZoneId.of(it.zone()))).toInstant();
    return plan(repeats.save(new Repeat(it.name(), it.cron(), it.zone(), it.type(), it.payload(), first)));
  }

  private static Plan plan(Repeat repeat) {
    return new Plan(repeat.getId(), repeat.getName(), repeat.getCron(), repeat.getZone(), repeat.getNextAt());
  }

  @DeleteMapping("/repeats/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void noMore(@PathVariable Long id) {
    repeats.deleteById(id);
  }

  @PostMapping("/trouble/{what}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void trouble(@PathVariable String what) {
    if (what.equals("fog")) {
      trouble.fog = !trouble.fog;
    } else {
      trouble.banana.incrementAndGet();
    }
  }

  @ExceptionHandler(IllegalArgumentException.class)
  ResponseEntity<Map<String, String>> notLikeThat(IllegalArgumentException e) {
    return ResponseEntity.badRequest().body(Map.of("detail", String.valueOf(e.getMessage())));
  }

  private List<Tag> tags(List<Job> jobs) {
    Map<Long, List<Long>> waitsFor = links.findByJobIdIn(jobs.stream().map(Job::getId).toList()).stream()
        .collect(Collectors.groupingBy(Link::getJobId, Collectors.mapping(Link::getForId, Collectors.toList())));
    return jobs.stream().map(job -> new Tag(job.getId(), job.getType(), job.getPayload(), job.getPriority(), job.getState(), job.getRunAt(), job.getAttempt(),
        job.getPorter(), job.getHeldUntil(), job.getResult(), job.getLastError(), waitsFor.getOrDefault(job.getId(), List.of()))).toList();
  }
}
`),
  file('application.properties', `carousel.every=500ms
carousel.porters=3
carousel.hold=6s
carousel.attempts=4
carousel.pause=2s
carousel.longest=1m

# While a porter works, nobody needs the database. So no request and no job holds on to a connection.
spring.jpa.open-in-view=false
`),
]

export const SOLUTION = {
  'Belt.java': `/** Where jobs are put, and where they lie until somebody has time. */
@Service
class Belt {
  private final Jobs jobs;
  private final Links links;
  private final Handlers handlers;
  private final ApplicationEventPublisher events;
  private final Watch watch;

  Belt(Jobs jobs, Links links, Handlers handlers, ApplicationEventPublisher events, Watch watch) {
    this.jobs = jobs;
    this.links = links;
    this.handlers = handlers;
    this.events = events;
    this.watch = watch;
  }

  /** Puts a job on the belt, and gives back its number. If the caller has a transaction, the job belongs to it. */
  @Transactional
  public Long put(Suitcase suitcase) {
    handlers.find(suitcase.type());
    if (suitcase.onceKey() != null) {
      Optional<Job> there = jobs.findByOnceKey(suitcase.onceKey());
      if (there.isPresent()) {
        return there.get().getId();
      }
    }
    Set<Long> forIds = new TreeSet<>(suitcase.forIds());
    if (jobs.findAllById(forIds).size() < forIds.size()) {
      throw new IllegalArgumentException("It should wait for jobs that don't exist: " + forIds);
    }
    Instant runAt = suitcase.notBefore() == null ? watch.now() : suitcase.notBefore();
    Long id = jobs.save(new Job(suitcase, forIds.isEmpty() ? State.WAITING : State.BLOCKED, runAt)).getId();
    if (!forIds.isEmpty()) {
      links.saveAll(forIds.stream().map(forId -> new Link(id, forId)).toList());
      jobs.release(); // Perhaps all of them have been done long ago.
    }
    events.publishEvent(new JobPut(id));
    return id;
  }

  /** Gives a job from the lost property a new chance. No other job can be put back. */
  @Transactional
  public boolean putBack(Long id) {
    if (jobs.putBack(id, watch.now()) == 0) {
      return false;
    }
    events.publishEvent(new JobPut(id));
    return true;
  }
}
`,
  'Jobs.java': `/** All changes to jobs. Each says which job it expects to find. If it isn't like that any more, nothing changes, and 0 comes back. */
interface Jobs extends JpaRepository<Job, Long> {

  Optional<Job> findByOnceKey(String onceKey);

  Optional<Job> findFirstByStateAndRunAtLessThanEqualOrderByPriorityDescIdAsc(State state, Instant now);

  List<Job> findByStateAndHeldUntilLessThan(State state, Instant now);

  @Modifying
  @Transactional
  @Query("""
      update Job j set j.state = RUNNING, j.attempt = j.attempt + 1, j.ticket = j.ticket + 1, j.porter = :porter, j.heldUntil = :until
      where j.id = :id and j.state = WAITING and j.ticket = :ticket""")
  int claim(Long id, int ticket, String porter, Instant until);

  @Modifying
  @Transactional
  @Query("update Job j set j.heldUntil = :until where j.id = :id and j.state = RUNNING and j.ticket = :ticket")
  int prolong(Long id, int ticket, Instant until);

  @Modifying
  @Transactional
  @Query("""
      update Job j set j.state = DONE, j.result = :result, j.lastError = null, j.heldUntil = null, j.finishedAt = :now
      where j.id = :id and j.state = RUNNING and j.ticket = :ticket""")
  int finish(Long id, int ticket, String result, Instant now);

  @Modifying
  @Transactional
  @Query("""
      update Job j set j.state = WAITING, j.runAt = :again, j.lastError = :why, j.heldUntil = null
      where j.id = :id and j.state = RUNNING and j.ticket = :ticket""")
  int tryAgain(Long id, int ticket, Instant again, String why);

  @Modifying
  @Transactional
  @Query("""
      update Job j set j.state = LOST, j.lastError = :why, j.heldUntil = null
      where j.id = :id and j.state = RUNNING and j.ticket = :ticket""")
  int lose(Long id, int ticket, String why);

  @Modifying
  @Transactional
  @Query("update Job j set j.state = WAITING, j.attempt = 0, j.runAt = :now where j.id = :id and j.state = LOST")
  int putBack(Long id, Instant now);

  /** Whoever waits for nobody any more may go. It doesn't matter how often this is asked, or by whom. */
  @Modifying
  @Transactional
  @Query("""
      update Job j set j.state = WAITING
      where j.state = BLOCKED and not exists (
        select l.id from Link l where l.jobId = j.id and l.forId in (select p.id from Job p where p.state <> DONE))""")
  int release();

  @Query("select j.result from Job j where j.id in (select l.forId from Link l where l.jobId = :id) order by j.id")
  List<String> resultsFor(Long id);
}
`,
  'Porters.java': `/** What a porter does: take a job from the belt, do it, and say how it went. */
@Service
class Porters {
  private static final Logger log = LoggerFactory.getLogger(Porters.class);

  private final Jobs jobs;
  private final Handlers handlers;
  private final Backoff backoff;
  private final CarouselSettings settings;
  private final Watch watch;

  Porters(Jobs jobs, Handlers handlers, Backoff backoff, CarouselSettings settings, Watch watch) {
    this.jobs = jobs;
    this.handlers = handlers;
    this.backoff = backoff;
    this.settings = settings;
    this.watch = watch;
  }

  /** Does the next job. false: there's nothing to do right now. */
  boolean next(String porter) {
    Optional<Job> taken = take(porter);
    taken.ifPresent(this::work);
    return taken.isPresent();
  }

  /** Looks for the next job and puts a name on it. If somebody else was quicker, it looks again. */
  private Optional<Job> take(String porter) {
    while (true) {
      Instant now = watch.now();
      Optional<Job> first = jobs.findFirstByStateAndRunAtLessThanEqualOrderByPriorityDescIdAsc(State.WAITING, now);
      if (first.isEmpty()) {
        return Optional.empty();
      }
      Job job = first.get();
      if (jobs.claim(job.getId(), job.getTicket(), porter, now.plus(settings.hold())) == 1) {
        return jobs.findById(job.getId());
      }
    }
  }

  /** There's no transaction around this. A job can take minutes, and the database has other things to do. */
  private void work(Job job) {
    try {
      Work work = new Work(job.getPayload(), job.getAttempt(), jobs.resultsFor(job.getId()), () -> stillHere(job));
      String result = handlers.find(job.getType()).handle(work);
      if (jobs.finish(job.getId(), job.getTicket(), result, watch.now()) == 0) {
        throw new TooLate();
      }
      jobs.release();
    } catch (TooLate e) {
      log.warn("Job {} belongs to somebody else by now. {} puts it down", job.getId(), job.getPorter());
    } catch (Hopeless e) {
      log.warn("Job {} is hopeless: {}", job.getId(), e.getMessage());
      jobs.lose(job.getId(), job.getTicket(), brief(e.getMessage()));
    } catch (Exception e) {
      log.warn("Job {} failed at attempt {}", job.getId(), job.getAttempt(), e);
      failed(job, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
    }
  }

  private void stillHere(Job job) {
    if (jobs.prolong(job.getId(), job.getTicket(), watch.now().plus(settings.hold())) == 0) {
      throw new TooLate();
    }
  }

  /** Once more, but later. Or not at all, if it was the last time. */
  private int failed(Job job, String why) {
    if (job.getAttempt() >= settings.attempts()) {
      return jobs.lose(job.getId(), job.getTicket(), brief(why));
    }
    return jobs.tryAgain(job.getId(), job.getTicket(), watch.now().plus(backoff.pause(job.getAttempt())), brief(why));
  }

  private static String brief(String why) {
    return why.length() <= Job.MOST_LETTERS ? why : why.substring(0, Job.MOST_LETTERS);
  }

  /** Takes jobs away from porters who haven't been heard from for too long. How many were there? */
  int rescue() {
    int rescued = 0;
    for (Job job : jobs.findByStateAndHeldUntilLessThan(State.RUNNING, watch.now())) {
      rescued += failed(job, "Nobody has heard from " + job.getPorter() + " since attempt " + job.getAttempt());
    }
    return rescued;
  }

  /** Lets go of all jobs that wait for nobody any more. How many were there? */
  int release() {
    return jobs.release();
  }
}
`,
  'Backoff.java': `/** How long to wait before the next try. */
@Component
class Backoff {
  private final CarouselSettings settings;

  Backoff(CarouselSettings settings) {
    this.settings = settings;
  }

  /** Twice as long after each failure, but never longer than the longest. And then a bit of luck, so that not everybody comes back at once. */
  Duration pause(int attempt) {
    double whole = Math.min(settings.pause().toMillis() * Math.pow(2, attempt - 1), settings.longest().toMillis());
    return Duration.ofMillis(Math.round(whole / 2 + ThreadLocalRandom.current().nextDouble() * whole / 2));
  }
}
`,
  'Cron.java': `/** When does it ring? Five parts, as on every server since 1975: minute, hour, day, month, weekday. */
class Cron {
  private static final List<String> WEEKDAYS = List.of("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN");

  private final Set<Integer> minutes;
  private final Set<Integer> hours;
  private final Set<Integer> days;
  private final Set<Integer> months;
  private final Set<Integer> weekdays;

  private Cron(Set<Integer> minutes, Set<Integer> hours, Set<Integer> days, Set<Integer> months, Set<Integer> weekdays) {
    this.minutes = minutes;
    this.hours = hours;
    this.days = days;
    this.months = months;
    this.weekdays = weekdays;
  }

  static Cron read(String text) {
    String[] parts = text.trim().split("\\\\s+");
    if (parts.length != 5) {
      throw new IllegalArgumentException("A timetable has five parts, like 0 8 * * MON-FRI. This one has " + parts.length);
    }
    Set<Integer> weekdays = numbers(parts[4], 0, 7);
    if (weekdays.remove(0)) {
      weekdays.add(7);
    }
    return new Cron(numbers(parts[0], 0, 59), numbers(parts[1], 0, 23), numbers(parts[2], 1, 31), numbers(parts[3], 1, 12), weekdays);
  }

  /** All numbers that a part means: 5, 1-5, 1,15 or a star. With /10 behind it, only every tenth. */
  private static Set<Integer> numbers(String part, int first, int last) {
    Set<Integer> all = new TreeSet<>();
    for (String piece : part.split(",", -1)) {
      String[] halves = piece.split("/", 2);
      int from = first;
      int to = last;
      if (!halves[0].equals("*")) {
        String[] ends = halves[0].split("-", 2);
        from = number(ends[0], first, last);
        to = ends.length == 2 ? number(ends[1], first, last) : halves.length == 2 ? last : from;
      }
      int step = halves.length == 2 ? number(halves[1], 1, last) : 1;
      if (from > to) {
        throw new IllegalArgumentException(piece + " runs backwards");
      }
      for (int n = from; n <= to; n += step) {
        all.add(n);
      }
    }
    return all;
  }

  private static int number(String text, int first, int last) {
    int weekday = last == 7 ? WEEKDAYS.indexOf(text.toUpperCase()) : -1;
    if (weekday >= 0) {
      return weekday + 1;
    }
    try {
      int n = Integer.parseInt(text);
      if (n >= first && n <= last) {
        return n;
      }
    } catch (NumberFormatException e) {
      // Then it isn't one of the numbers from first to last either.
    }
    throw new IllegalArgumentException("There should be a number from " + first + " to " + last + ", but there's “" + text + "”");
  }

  /** The first time after this moment, by the clock on the wall over there. */
  ZonedDateTime next(ZonedDateTime after) {
    LocalDateTime time = after.toLocalDateTime().truncatedTo(ChronoUnit.MINUTES).plusMinutes(1);
    LocalDateTime end = time.plusYears(30);
    while (time.isBefore(end)) {
      LocalDate day = time.toLocalDate();
      if (!months.contains(day.getMonthValue())) {
        time = day.withDayOfMonth(1).plusMonths(1).atStartOfDay();
      } else if (!days.contains(day.getDayOfMonth()) || !weekdays.contains(day.getDayOfWeek().getValue())) {
        time = day.plusDays(1).atStartOfDay();
      } else if (!hours.contains(time.getHour())) {
        time = time.truncatedTo(ChronoUnit.HOURS).plusHours(1);
      } else if (!minutes.contains(time.getMinute()) || !time.atZone(after.getZone()).isAfter(after)) {
        time = time.plusMinutes(1);
      } else {
        return time.atZone(after.getZone());
      }
    }
    throw new IllegalArgumentException("That day never comes");
  }
}
`,
  'Timetable.java': `/** Puts jobs on the belt when their time has come. */
@Component
class Timetable {
  private static final Logger log = LoggerFactory.getLogger(Timetable.class);

  private final Repeats repeats;
  private final Belt belt;
  private final Watch watch;

  Timetable(Repeats repeats, Belt belt, Watch watch) {
    this.repeats = repeats;
    this.belt = belt;
    this.watch = watch;
  }

  /** Every copy of the app does this, all the time. Still, each morning has only one job. */
  void look() {
    for (Repeat repeat : repeats.findByNextAtLessThanEqual(watch.now())) {
      try {
        start(repeat);
      } catch (DataIntegrityViolationException e) {
        log.debug("Another copy was quicker with {}", repeat.getName());
      } catch (RuntimeException e) {
        log.warn("{} can't be started: {}", repeat.getName(), e.getMessage());
      }
    }
  }

  /** First the job, then the hand of the clock. If the app dies in between, the next round asks for the same key, and gets the same job. */
  private void start(Repeat repeat) {
    belt.put(Suitcase.of(repeat.getType(), repeat.getPayload()).once(repeat.getName() + "@" + repeat.getNextAt()));
    ZonedDateTime now = watch.now().atZone(ZoneId.of(repeat.getZone()));
    repeat.moveTo(Cron.read(repeat.getCron()).next(now).toInstant());
    repeats.save(repeat);
  }
}
`,
  'CronTest.java': `class CronTest {

  /** When does it ring after this moment in London? */
  private static String next(String cron, String after) {
    ZonedDateTime from = LocalDateTime.parse(after).atZone(ZoneId.of("Europe/London"));
    return Cron.read(cron).next(from).toLocalDateTime().toString();
  }

  @Test
  void everyMorningAtEight() {
    assertEquals("2027-03-03T08:00", next("0 8 * * *", "2027-03-03T07:59"));
    assertEquals("2027-03-04T08:00", next("0 8 * * *", "2027-03-03T08:00"));
  }

  @Test
  void onFridayToo() {
    assertEquals("2027-03-05T08:00", next("0 8 * * MON-FRI", "2027-03-04T08:00"));
  }

  @Test
  void notAtTheWeekend() {
    assertEquals("2027-03-08T08:00", next("0 8 * * MON-FRI", "2027-03-05T08:00"));
  }

  @Test
  void sundayHasTwoNumbers() {
    assertEquals("2027-03-07T08:00", next("0 8 * * 0", "2027-03-03T08:00"));
    assertEquals("2027-03-07T08:00", next("0 8 * * 7", "2027-03-03T08:00"));
  }

  @Test
  void everyQuarterOfAnHour() {
    assertEquals("2027-03-03T10:15", next("*/15 * * * *", "2027-03-03T10:01"));
    assertEquals("2027-03-03T11:00", next("*/15 * * * *", "2027-03-03T10:45"));
  }

  @Test
  void overTheEndOfTheYear() {
    assertEquals("2028-01-01T00:00", next("0 0 1 * *", "2027-12-03T10:00"));
  }

  @Test
  void theHourThatDoesNotExist() {
    assertEquals("2027-03-28T02:30", next("30 1 * * *", "2027-03-27T02:00"));
  }

  @ParameterizedTest
  @ValueSource(strings = {"", "0 8 * *", "60 8 * * *", "0 8 0 * *", "0 8 * * FOO", "0 8-7 * * *", "0 8 30 2 *"})
  void refusesNonsense(String cron) {
    assertThrows(IllegalArgumentException.class, () -> next(cron, "2027-03-03T10:00"));
  }
}
`,
}

export const START = {
  'Belt.java': `/** Where jobs are put, and where they lie until somebody has time. */
@Service
class Belt {
  private final Jobs jobs;
  private final Links links;
  private final Handlers handlers;
  private final ApplicationEventPublisher events;
  private final Watch watch;

  Belt(Jobs jobs, Links links, Handlers handlers, ApplicationEventPublisher events, Watch watch) {
    this.jobs = jobs;
    this.links = links;
    this.handlers = handlers;
    this.events = events;
    this.watch = watch;
  }

  /**
   * Puts a job on the belt, and gives back its number.
   *
   * Step 1: Nobody knows how to do this type? Then handlers.find throws, and nothing is saved.
   * Otherwise it's WAITING, and may be taken at once, or from suitcase.notBefore() on.
   *
   * Step 6: If there's a job with the same onceKey already, give back its number. No second one.
   * If the caller has a transaction, the job belongs to it: if that's rolled back, the job was never there.
   * And publish a JobPut, so that nobody has to wait for the next round.
   *
   * Step 8: If it has to wait for others, it's BLOCKED, and there's a Link for each of them.
   * Perhaps all of them are done already: then it's WAITING. If one of them doesn't exist, that's an IllegalArgumentException.
   */
  public Long put(Suitcase suitcase) {
    return 0L; // TODO, step 1
  }

  /**
   * Step 4: Gives a job from the lost property a new chance, now, and with all its attempts.
   * false: there's no such job, or it isn't lost. Then nothing changes.
   */
  public boolean putBack(Long id) {
    return false; // TODO, step 4
  }
}
`,
  'Jobs.java': `/**
 * All changes to jobs. A Job has no setters: many porters want to change the same row, so each change is an update, like this one:
 *
 * @Modifying
 * @Transactional
 * @Query("update Job j set j.state = DONE, … where j.id = :id")
 * int finish(Long id, …);   // How many rows were changed.
 *
 * From step 2 on, each of them also says which job it expects to find: … where j.id = :id and j.state = WAITING.
 * That's one single step in the database. 1: it was like that, and now it's yours. 0: somebody was quicker.
 */
interface Jobs extends JpaRepository<Job, Long> {
  // TODO
}
`,
  'Porters.java': `/** What a porter does: take a job from the belt, do it, and say how it went. */
@Service
class Porters {
  private static final Logger log = LoggerFactory.getLogger(Porters.class);

  private final Jobs jobs;
  private final Handlers handlers;
  private final Backoff backoff;
  private final CarouselSettings settings;
  private final Watch watch;

  Porters(Jobs jobs, Handlers handlers, Backoff backoff, CarouselSettings settings, Watch watch) {
    this.jobs = jobs;
    this.handlers = handlers;
    this.backoff = backoff;
    this.settings = settings;
    this.watch = watch;
  }

  /**
   * Does the next job. false: there's nothing to do right now.
   *
   * Step 1: Take the waiting job with the highest priority, and of those the oldest. Let its Handler do it.
   * Then it's DONE, with its result, and finishedAt is now. (A handler may throw an Exception. For now, write it into the log.)
   *
   * Step 2: First put the porter's name on it: RUNNING, attempt and ticket one higher, heldUntil = now + settings.hold().
   * If somebody else was quicker, look for another one.
   *
   * Step 3: If the handler throws an Exception, the job is WAITING again, with the reason as lastError,
   * and runAt = now + backoff.pause(attempt). Before runAt, nobody takes it.
   *
   * Step 4: After settings.attempts() failures, it's LOST. After a Hopeless at once.
   *
   * Step 5: Whoever has lost the job by now changes nothing any more. work.stillHere() holds it for longer.
   *
   * Step 8: When a job is done, the ones that have waited for it may go.
   */
  boolean next(String porter) {
    return false; // TODO, step 1
  }

  /**
   * Step 5: Takes jobs away from porters who are past their heldUntil. How many were there?
   * For the job, that's a failure like any other: it waits a while, or it's lost.
   */
  int rescue() {
    return 0; // TODO, step 5
  }

  /**
   * Step 8: Every BLOCKED job that waits only for jobs that are DONE is now WAITING. How many were there?
   */
  int release() {
    return 0; // TODO, step 8
  }
}
`,
  'Backoff.java': `/** How long to wait before the next try. */
@Component
class Backoff {
  private final CarouselSettings settings;

  Backoff(CarouselSettings settings) {
    this.settings = settings;
  }

  /**
   * After the 1st failure settings.pause(), after the 2nd twice as long, then four times, and so on. Never longer than settings.longest().
   * And of that, a random part between the half and the whole, so that not everybody comes back in the same second.
   */
  Duration pause(int attempt) {
    return Duration.ZERO; // TODO, step 3
  }
}
`,
  'Cron.java': `/**
 * When does it ring? Five parts, as on every server since 1975:
 *
 * minute  hour    day     month   weekday
 * 0-59    0-23    1-31    1-12    MON-SUN or 1-7, and 0 is Sunday as well
 *
 * Each part can be a star (always), a number (8), a range (1-5), a list (1,15), or every nth of it (a star or a range, then /15).
 * All five have to fit, as in Spring. (The cron of Unix is content with one of day and weekday, if you set both.)
 */
class Cron {

  /** Anything else is an IllegalArgumentException that says what's wrong. */
  static Cron read(String text) {
    return new Cron(); // TODO, step 7
  }

  /**
   * The first time after this moment, by the clock on the wall over there. If it never comes (the 30th of February), that's
   * an IllegalArgumentException. What comes out always lies after this moment, also in the two nights when the clocks change.
   */
  ZonedDateTime next(ZonedDateTime after) {
    return after.plusYears(100); // TODO, step 7
  }
}
`,
  'Timetable.java': `/** Puts jobs on the belt when their time has come. */
@Component
class Timetable {
  private static final Logger log = LoggerFactory.getLogger(Timetable.class);

  private final Repeats repeats;
  private final Belt belt;
  private final Watch watch;

  Timetable(Repeats repeats, Belt belt, Watch watch) {
    this.repeats = repeats;
    this.belt = belt;
    this.watch = watch;
  }

  /**
   * Whatever is due gets a job, and a new nextAt that lies after now. If a day was missed, there's still only one job.
   * Every copy of the app does this at the same time, so the job needs a key: the same for the same morning in all of them.
   * If one of them can't be started, the others still are.
   */
  void look() {
    // TODO, step 7
  }
}
`,
  'CronTest.java': `class CronTest {

  /** When does it ring after this moment in London? */
  private static String next(String cron, String after) {
    ZonedDateTime from = LocalDateTime.parse(after).atZone(ZoneId.of("Europe/London"));
    return Cron.read(cron).next(from).toLocalDateTime().toString();
  }

  @Test
  void everyMorningAtEight() {
    assertEquals("2027-03-03T08:00", next("0 8 * * *", "2027-03-03T07:59"));
  }

  // TODO, step 7: what else could go wrong with a timetable?
}
`,
}
