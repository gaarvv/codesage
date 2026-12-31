// Programs about work in the background: @Async, events, retries, timetables and caches.
// ['WAIT', 700] lets time pass: for real in the real app, and on the clock in ours.

/** What happened, in the order it happened. */
const DIARY = `
@Service
class Diary {
  private final List<String> lines = new CopyOnWriteArrayList<>();
  void add(String line) { lines.add(line); }
  List<String> lines() { return lines; }
}
@RestController
class DiaryController {
  private final Diary diary;
  DiaryController(Diary diary) { this.diary = diary; }
  @GetMapping("/diary") List<String> lines() { return diary.lines(); }
}
@RestControllerAdvice
class Told {
  @ExceptionHandler(Exception.class) @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR)
  String told(Exception e) { return name(e) + (e.getCause() == null ? "" : " because of " + name(e.getCause())); }
  static String name(Throwable e) { String m = String.valueOf(e.getMessage()); return e.getClass().getSimpleName() + ": " + (m.contains("$$") ? m.substring(0, m.indexOf("$$")) : m); }
}`
const ON = '@Configuration @EnableAsync @EnableScheduling @EnableCaching @EnableResilientMethods class On { }'
const diary = ['GET', '/diary']
const after = ms => ['WAIT', ms]
const program = (name, code, requests, more) => ({ name: `background: ${name}`, code: `${more?.off ? '' : ON}\n${DIARY}\n${code}`, requests, ...more })
const NOTE = `
@Entity class Note { @Id @GeneratedValue private Long id; private String text; protected Note() { } Note(String text) { this.text = text; } Long getId() { return id; } String getText() { return text; } }
interface NoteRepository extends JpaRepository<Note, Long> { }`

const cron = (...lines) => program('timetables, worked out', `
@RestController class Cron {
  @GetMapping("/next") List<String> next(@RequestParam String cron, @RequestParam String from) {
    List<String> out = new ArrayList<>();
    try {
      CronExpression c = CronExpression.parse(cron);
      LocalDateTime at = LocalDateTime.parse(from);
      for (int i = 0; i < 4 && at != null; i++) { at = c.next(at); out.add(String.valueOf(at)); }
    } catch (IllegalArgumentException e) { out.add(e.getMessage()); }
    return out;
  }
  @GetMapping("/zoned") List<String> zoned(@RequestParam String cron, @RequestParam String from, @RequestParam String zone) {
    List<String> out = new ArrayList<>();
    ZonedDateTime at = LocalDateTime.parse(from).atZone(ZoneId.of(zone));
    for (int i = 0; i < 4 && at != null; i++) { at = CronExpression.parse(cron).next(at); out.add(String.valueOf(at)); }
    return out;
  }
}`, lines.map(([c, from, zone]) => ['GET', `/${zone ? 'zoned' : 'next'}?cron=${encodeURIComponent(c)}&from=${from}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}`]))

export const BACKGROUND = [
  program('the answer doesn’t wait', `
@Service class Mail {
  private final Diary diary;
  Mail(Diary diary) { this.diary = diary; }
  @Async void send(String to) throws InterruptedException { String on = Thread.currentThread().getName(); diary.add("begins on " + (on.startsWith("http") ? "the thread of a request" : on)); Thread.sleep(300); diary.add("sent to " + to); }
  @Async public CompletableFuture<String> ask(String who) throws InterruptedException { Thread.sleep(300); if (who.equals("Bo")) throw new IllegalStateException("Bo is away"); return CompletableFuture.completedFuture(who + " says yes"); }
  void sendMyself(String to) throws InterruptedException { send(to); diary.add("done"); }
}
@RestController class Web {
  private final Mail mail; private final Diary diary;
  Web(Mail mail, Diary diary) { this.mail = mail; this.diary = diary; }
  @PostMapping("/mail/{to}") String mail(@PathVariable String to) throws InterruptedException { mail.send(to); diary.add("asked"); return "ok"; }
  @PostMapping("/self/{to}") String self(@PathVariable String to) throws InterruptedException { long at = System.currentTimeMillis(); mail.sendMyself(to); return System.currentTimeMillis() - at >= 300 ? "slow" : "quick"; }
  @GetMapping("/both") String both(@RequestParam String a, @RequestParam String b) throws InterruptedException { long at = System.currentTimeMillis(); var x = mail.ask(a); var y = mail.ask(b); String all = x.join() + ", " + y.join(); long took = System.currentTimeMillis() - at; return all + (took < 550 ? " together" : " in turn"); }
  @GetMapping("/get") String get(@RequestParam String a) throws Exception { return mail.ask(a).get(); }
  @GetMapping("/or") String or(@RequestParam String a) throws Exception { return mail.ask(a).exceptionally(e -> e.getClass().getSimpleName() + "/" + (e.getCause() == null ? "none" : e.getCause().getMessage())).join(); }
  @GetMapping("/late") String late(@RequestParam String a) throws Exception { return mail.ask(a).orTimeout(100, TimeUnit.MILLISECONDS).exceptionally(e -> e.getClass().getSimpleName()).join(); }
  @GetMapping("/handle") String handle(@RequestParam String a) throws Exception { return mail.ask(a).thenApply(String::toUpperCase).handle((v, e) -> e == null ? v : e.getClass().getSimpleName() + "/" + e.getCause().getMessage()).join(); }
}`, [['POST', '/mail/Ada'], after(100), diary, after(500), diary, ['POST', '/self/Cy'], diary, ['GET', '/both?a=Ada&b=Cy'], ['GET', '/both?a=Ada&b=Bo'], ['GET', '/get?a=Ada'], ['GET', '/get?a=Bo'], ['GET', '/or?a=Bo'], ['GET', '/or?a=Ada'], ['GET', '/late?a=Ada'], ['GET', '/handle?a=Bo'], ['GET', '/handle?a=Ada']]),
  program('@Async without @EnableAsync', `
@Service class Mail { private final Diary diary; Mail(Diary diary) { this.diary = diary; } @Async void send() throws InterruptedException { Thread.sleep(100); diary.add("sent"); } }
@RestController class Web { private final Mail mail; private final Diary diary; Web(Mail mail, Diary diary) { this.mail = mail; this.diary = diary; } @PostMapping("/mail") void mail() throws InterruptedException { mail.send(); diary.add("asked"); } }`, [['POST', '/mail'], diary], { off: true }),
  program('what goes wrong in the background', `
@Service class Mail {
  private final Diary diary; Mail(Diary diary) { this.diary = diary; }
  @Async public void send() { diary.add("tries"); throw new IllegalStateException("no paper"); }
  @Async public String wrong() { return "x"; }
  @Async public Future<Integer> count() { return CompletableFuture.completedFuture(7); }
  @Async public void notes() { diary.add("note: " + MDC.get("request")); }
}
@RestController class Web { private final Mail mail; Web(Mail mail) { this.mail = mail; }
  @PostMapping("/mail") String mail() { mail.send(); return "ok"; } @GetMapping("/wrong") String wrong() { return mail.wrong(); } @GetMapping("/count") int count() throws Exception { return mail.count().get(); }
  @PostMapping("/notes") String notes() { MDC.put("request", "r-7"); mail.notes(); MDC.clear(); return "ok"; } }`, [['POST', '/mail'], after(200), diary, ['GET', '/wrong'], ['GET', '/count'], ['POST', '/notes'], after(200), diary]),
  program('a full queue', `
@Service class Mail { private final Diary diary; Mail(Diary diary) { this.diary = diary; } @Async void send(int n) throws InterruptedException { diary.add("begins " + n); Thread.sleep(400); diary.add("ends " + n); } }
@RestController class Web { private final Mail mail; private final Diary diary; Web(Mail mail, Diary diary) { this.mail = mail; this.diary = diary; }
  @PostMapping("/mail/{n}") String mail(@PathVariable int n) throws InterruptedException { int in = 0; for (int i = 1; i <= n; i++) { try { mail.send(i); in++; Thread.sleep(30); } catch (TaskRejectedException e) { return in + " went in, then: " + e.getClass().getSimpleName(); } } return in + " went in"; } }`, [['POST', '/mail/5'], after(200), diary, after(1000), diary, ['POST', '/mail/2'], after(1000), diary], { settings: { 'spring.task.execution.pool.core-size': '1', 'spring.task.execution.pool.max-size': '2', 'spring.task.execution.pool.queue-capacity': '1' } }),
  program('two at once, and the rest later', `
@Service class Mail { private final Diary diary; Mail(Diary diary) { this.diary = diary; } @Async("couriers") void send(int n) throws InterruptedException { diary.add(Thread.currentThread().getName() + " takes " + n); Thread.sleep(300); } @Async("couriers") CompletableFuture<Integer> twice(int n) throws InterruptedException { Thread.sleep(200); return CompletableFuture.completedFuture(n * 2); } }
@Configuration class Pools { @Bean ThreadPoolTaskExecutor couriers() { ThreadPoolTaskExecutor pool = new ThreadPoolTaskExecutor(); pool.setCorePoolSize(2); pool.setMaxPoolSize(2); pool.setThreadNamePrefix("courier-"); pool.setQueueCapacity(50); return pool; } }
@RestController class Web { private final Mail mail; Web(Mail mail) { this.mail = mail; }
  @PostMapping("/mail/{n}") void mail(@PathVariable int n) throws InterruptedException { for (int i = 1; i <= n; i++) { mail.send(i); Thread.sleep(20); } }
  @GetMapping("/sum") String sum() throws Exception { long at = System.currentTimeMillis(); var all = new ArrayList<CompletableFuture<Integer>>(); for (int i = 1; i <= 4; i++) all.add(mail.twice(i)); int sum = 0; for (var f : all) sum += f.join(); long took = System.currentTimeMillis() - at; return sum + (took >= 390 && took < 600 ? " in two rounds" : " in " + took); } }`, [['POST', '/mail/4'], after(150), diary, after(400), diary, after(400), ['GET', '/sum']]),
  program('a task looks for what isn’t saved yet', `${NOTE}
@Service class Notes { private final NoteRepository notes; private final Later later; private final Diary diary; Notes(NoteRepository notes, Later later, Diary diary) { this.notes = notes; this.later = later; this.diary = diary; }
  @Transactional public void add(String text) throws InterruptedException { Note n = notes.save(new Note(text)); later.look(n.getId()); Thread.sleep(300); diary.add("saved"); }
  public void calmly(String text) { Note n = notes.save(new Note(text)); later.look(n.getId()); } }
@Service class Later { private final NoteRepository notes; private final Diary diary; Later(NoteRepository notes, Diary diary) { this.notes = notes; this.diary = diary; } @Async public void look(Long id) { diary.add(notes.findById(id).map(Note::getText).orElse("nobody knows it")); } }
@RestController class Web { private final Notes notes; Web(Notes notes) { this.notes = notes; } @PostMapping("/notes/{text}") void add(@PathVariable String text) throws InterruptedException { notes.add(text); } @PostMapping("/calm/{text}") void calm(@PathVariable String text) { notes.calmly(text); } }`, [['POST', '/notes/tea'], after(200), diary, ['POST', '/calm/milk'], after(200), diary], { sql: 'not compared' }),

  program('events', `
record Sold(String item, int price) { }
record Shipped(String item) { }
sealed interface News permits Rain, Storm { } record Rain(int mm) implements News { } record Storm() implements News { }
@Service class Shop { private final ApplicationEventPublisher events; private final Diary diary; Shop(ApplicationEventPublisher events, Diary diary) { this.events = events; this.diary = diary; } void sell(String item, int price) { diary.add("before"); events.publishEvent(new Sold(item, price)); diary.add("after"); } void say(News n) { events.publishEvent(n); } }
@Component class Ears { private final Diary diary; Ears(Diary diary) { this.diary = diary; }
  @EventListener @Order(2) void stock(Sold e) { diary.add("stock " + e.item() + " on " + (Thread.currentThread().getName().startsWith("http") ? "the same thread" : "another thread")); }
  @EventListener @Order(1) Shipped ship(Sold e) { diary.add("ship " + e.item()); return new Shipped(e.item()); }
  @EventListener void shipped(Shipped e) { diary.add("shipped " + e.item()); }
  @EventListener(condition = "#e.price > 100") @Order(3) void dear(Sold e) { diary.add("dear " + e.price()); }
  @EventListener(condition = "#e.item == 'bomb'") @Order(4) void bomb(Sold e) { throw new IllegalStateException("boom"); }
  @EventListener({Rain.class, Storm.class}) @Order(9) void weather() { diary.add("weather"); }
  @EventListener void any(News n) { diary.add("news " + n); } }
@Component class More { private final Diary diary; More(Diary diary) { this.diary = diary; } @Async @EventListener @Order(0) public void slowly(Sold e) throws InterruptedException { Thread.sleep(200); diary.add("slowly " + e.item()); } @EventListener public void text(String s) { diary.add("text " + s); } }
@RestController class Web { private final Shop shop; private final ApplicationEventPublisher events; Web(Shop shop, ApplicationEventPublisher events) { this.shop = shop; this.events = events; } @PostMapping("/sell/{item}/{price}") void sell(@PathVariable String item, @PathVariable int price) { shop.sell(item, price); } @PostMapping("/news") void news() { shop.say(new Rain(3)); events.publishEvent("hello"); events.publishEvent(5); } }`, [['POST', '/sell/hat/20'], diary, after(400), diary, ['POST', '/sell/ship/500'], after(400), diary, ['POST', '/sell/bomb/1'], after(400), diary, ['POST', '/news'], diary]),
  program('listeners that wait for the end of a transaction', `${NOTE}
record Added(String text) { }
@Service class Notes { private final NoteRepository notes; private final ApplicationEventPublisher events; private final Diary diary; Notes(NoteRepository notes, ApplicationEventPublisher events, Diary diary) { this.notes = notes; this.events = events; this.diary = diary; }
  @Transactional public void add(String text) { notes.save(new Note(text)); events.publishEvent(new Added(text)); diary.add("published"); if (text.equals("bad")) throw new IllegalStateException("no"); }
  public void loose(String text) { events.publishEvent(new Added(text)); diary.add("loose"); }
  public long count() { return notes.count(); } }
@Component class Ears { private final Diary diary; private final Keeper keeper; private final NoteRepository notes; Ears(Diary diary, Keeper keeper, NoteRepository notes) { this.diary = diary; this.keeper = keeper; this.notes = notes; }
  @EventListener void now(Added e) { diary.add("now " + e.text()); }
  @TransactionalEventListener @Order(2) void committed(Added e) { diary.add("committed " + e.text() + ", " + notes.count()); if (e.text().equals("lost")) notes.save(new Note("lost copy")); if (e.text().equals("kept")) keeper.keep("kept copy"); if (e.text().equals("throws")) throw new IllegalStateException("too late"); }
  @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT) void before(Added e) { diary.add("before " + e.text()); }
  @TransactionalEventListener(phase = TransactionPhase.AFTER_ROLLBACK) void undone(Added e) { diary.add("undone " + e.text()); }
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMPLETION) @Order(1) void over(Added e) { diary.add("over " + e.text()); }
  @TransactionalEventListener(fallbackExecution = true) @Order(3) void anyway(Added e) { diary.add("anyway " + e.text()); } }
@Service class Keeper { private final NoteRepository notes; Keeper(NoteRepository notes) { this.notes = notes; } @Transactional(propagation = Propagation.REQUIRES_NEW) public void keep(String text) { notes.save(new Note(text)); } }
@RestController class Web { private final Notes notes; Web(Notes notes) { this.notes = notes; } @PostMapping("/notes/{text}") void add(@PathVariable String text) { notes.add(text); } @PostMapping("/loose/{text}") void loose(@PathVariable String text) { notes.loose(text); } @GetMapping("/count") long count() { return notes.count(); } }`, [['POST', '/notes/tea'], diary, ['POST', '/notes/bad'], diary, ['GET', '/count'], ['POST', '/loose/air'], diary, ['POST', '/notes/lost'], ['GET', '/count'], ['POST', '/notes/kept'], ['GET', '/count'], ['POST', '/notes/throws'], ['GET', '/count'], diary]),
  program('a transaction that begins too late', `record Added(String text) { }
@Component class Ears { @TransactionalEventListener @Transactional public void go(Added e) { } }`, [], { fails: true }),
  program('the app is ready', `
@Component class Ears { private final Diary diary; Ears(Diary diary) { this.diary = diary; } @EventListener(ApplicationReadyEvent.class) void ready() { diary.add("ready"); } @EventListener void started(ApplicationStartedEvent e) { diary.add("started"); } @PostConstruct void made() { diary.add("made"); } }
@Component class First implements CommandLineRunner { private final Diary diary; First(Diary diary) { this.diary = diary; } public void run(String... args) { diary.add("runner"); } }`, [diary]),
  program('a listener that takes two things', 'record A() { } @Component class Ears { @EventListener void go(A a, String b) { } }', [], { fails: true }),

  program('once more', `
class Busy extends RuntimeException { Busy(String m) { super(m); } } class Refused extends RuntimeException { Refused(String m) { super(m); } }
@Service class Bank { private final Diary diary; private int tries = 0; private long last = 0; Bank(Diary diary) { this.diary = diary; }
  private void mark(String what) { long now = System.currentTimeMillis(); tries++; diary.add(what + " " + tries + (tries == 1 ? "" : ", after " + Math.round((now - last) / 100.0) * 100)); last = now; }
  void fresh() { tries = 0; }
  @Retryable(delay = 200) public String pay(int good) { mark("pay"); if (tries < good) throw new Busy("busy " + tries); return "paid"; }
  @Retryable(maxRetries = 4, delay = 100, multiplier = 2, maxDelay = 300) public String slower(int good) { mark("slower"); if (tries < good) throw new Busy("busy " + tries); return "paid"; }
  @Retryable(includes = Busy.class, maxRetries = 2, delay = 0) public String only(boolean refused) { mark("only"); throw refused ? new Refused("no") : new Busy("busy"); }
  @Retryable(value = RuntimeException.class, excludes = Refused.class, maxRetries = 1, delay = 0) public String but(boolean refused) { mark("but"); throw refused ? new Refused("no") : new Busy("busy"); }
  @Retryable(delay = 0) public String checked() throws java.io.IOException { mark("checked"); throw new java.io.IOException("cable"); }
  public String myself() { return pay(3); } }
@RestController class Web { private final Bank bank; Web(Bank bank) { this.bank = bank; }
  @PostMapping("/pay/{good}") String pay(@PathVariable int good) { bank.fresh(); return bank.pay(good); } @PostMapping("/slower/{good}") String slower(@PathVariable int good) { bank.fresh(); return bank.slower(good); }
  @PostMapping("/only/{r}") String only(@PathVariable boolean r) { bank.fresh(); return bank.only(r); } @PostMapping("/but/{r}") String but(@PathVariable boolean r) { bank.fresh(); return bank.but(r); } @PostMapping("/checked") String checked() throws java.io.IOException { bank.fresh(); return bank.checked(); } @PostMapping("/myself") String myself() { bank.fresh(); return bank.myself(); } }`, [['POST', '/pay/1'], ['POST', '/pay/3'], ['POST', '/pay/4'], ['POST', '/pay/5'], diary, ['POST', '/slower/5'], ['POST', '/slower/9'], diary, ['POST', '/only/true'], ['POST', '/only/false'], ['POST', '/but/true'], ['POST', '/but/false'], ['POST', '/checked'], ['POST', '/myself'], diary]),
  program('@Retryable without @EnableResilientMethods', `
@Service class Bank { private int tries = 0; @Retryable(delay = 0) public int pay() { tries++; if (tries < 3) throw new IllegalStateException("busy"); return tries; } }
@RestController class Web { private final Bank bank; Web(Bank bank) { this.bank = bank; } @PostMapping("/pay") int pay() { return bank.pay(); } }`, [['POST', '/pay'], ['POST', '/pay'], ['POST', '/pay']], { off: true }),
  program('every try has a transaction of its own', `${NOTE}
@Service class Notes { private final NoteRepository notes; private final Diary diary; private int tries = 0; Notes(NoteRepository notes, Diary diary) { this.notes = notes; this.diary = diary; }
  @Retryable(delay = 0) @Transactional public void add(String text) { tries++; notes.save(new Note(text + tries)); diary.add("try " + tries + ", " + notes.count()); if (tries < 3) throw new IllegalStateException("busy"); } }
@RestController class Web { private final Notes notes; private final NoteRepository all; Web(Notes notes, NoteRepository all) { this.notes = notes; this.all = all; } @PostMapping("/notes/{t}") void add(@PathVariable String t) { notes.add(t); } @GetMapping("/notes") List<String> all() { return all.findAll().stream().map(Note::getText).toList(); } }`, [['POST', '/notes/tea'], diary, ['GET', '/notes']]),
  program('a try by hand', `
@RestController class Web { private final Diary diary; private int tries = 0; Web(Diary diary) { this.diary = diary; }
  private String go(int good) { tries++; diary.add("try " + tries); if (tries < good) throw new IllegalStateException("busy " + tries); return "good"; }
  @PostMapping("/default/{good}") String plain(@PathVariable int good) throws RetryException { tries = 0; return new RetryTemplate(RetryPolicy.builder().maxRetries(2).delay(Duration.ofMillis(50)).build()).execute(() -> go(good)); }
  @PostMapping("/cause/{good}") String cause(@PathVariable int good) { tries = 0; try { return new RetryTemplate(RetryPolicy.builder().maxRetries(2).delay(Duration.ZERO).build()).execute(() -> go(good)); } catch (RetryException e) { return e.getCause().getMessage() + " after " + e.getSuppressed().length + " others, " + e.getRetryCount(); } }
  @PostMapping("/not/{good}") String not(@PathVariable int good) throws RetryException { tries = 0; return new RetryTemplate(RetryPolicy.builder().maxRetries(2).delay(Duration.ZERO).excludes(IllegalStateException.class).build()).execute(() -> go(good)); }
  @PostMapping("/invoke/{good}") String invoke(@PathVariable int good) { tries = 0; return new RetryTemplate(RetryPolicy.withMaxRetries(0)).invoke(() -> go(good)); } }`, [['POST', '/default/3'], ['POST', '/default/4'], ['POST', '/cause/9'], ['POST', '/cause/1'], ['POST', '/not/2'], ['POST', '/invoke/1'], ['POST', '/invoke/2'], diary]),
  program('not too many at once', `
@Service class Printer { @ConcurrencyLimit(2) public String print() throws InterruptedException { Thread.sleep(200); return "printed"; } @ConcurrencyLimit(limit = 1, policy = ConcurrencyLimit.ThrottlePolicy.REJECT) public String now() throws InterruptedException { Thread.sleep(200); return "printed"; } }
@RestController class Web { private final Printer printer; Web(Printer printer) { this.printer = printer; }
  private String many(Callable<String> work) throws Exception { long at = System.currentTimeMillis(); List<String> out = new ArrayList<>(); try (var pool = Executors.newVirtualThreadPerTaskExecutor()) { List<Future<String>> all = new ArrayList<>(); for (int i = 0; i < 4; i++) { all.add(pool.submit(work)); Thread.sleep(10); } for (var f : all) { try { out.add(f.get()); } catch (ExecutionException e) { out.add(Told.name(e.getCause())); } } } long took = System.currentTimeMillis() - at; return out + (took < 350 ? " in one round" : took < 550 ? " in two rounds" : " in " + took); }
  @GetMapping("/print") String print() throws Exception { return many(() -> printer.print()); } @GetMapping("/now") String now() throws Exception { return many(() -> printer.now()); } }`, [['GET', '/print'], ['GET', '/now']]),

  program('on time', `
@Component class Times { private final Diary diary; Times(Diary diary) { this.diary = diary; }
  @Scheduled(fixedRate = 300, initialDelay = 100) void rate() { diary.add("rate"); }
  @Scheduled(fixedDelay = 1, initialDelay = 5, timeUnit = TimeUnit.SECONDS) void later() { diary.add("later"); }
  @Scheduled(fixedDelayString = "\${every}", initialDelayString = "150ms") void setting() throws InterruptedException { diary.add("setting"); } }`, [after(1150), ['GET', '/diary']], { settings: { every: '400ms' } }),
  program('one thread for all timetables', `
@Component class Times { private final Diary diary; private int n = 0; Times(Diary diary) { this.diary = diary; }
  @Scheduled(initialDelay = 100, fixedDelay = 60000) void slow() throws InterruptedException { diary.add("slow begins"); Thread.sleep(600); diary.add("slow ends"); }
  @Scheduled(initialDelay = 300, fixedRate = 200) void quick() { if (++n <= 4) diary.add("quick " + n); }
  @Scheduled(initialDelay = 1500, fixedDelay = 60000) void name() { diary.add(Thread.currentThread().getName()); } }`, [after(500), diary, after(1500), diary]),
  program('a timetable for the wrong number of fields', '@Component class Times { @Scheduled(cron = "* * * * *") void go() { } }', [], { fails: true }),
  program('a timetable that nobody can read', '@Component class Times { @Scheduled(cron = "0 0 25 * * *") void go() { } }', [], { fails: true }),
  program('a timetable without a pause', '@Component class Times { @Scheduled(fixedDelay = 0) void go() { } }', [], { fails: true }),
  program('a timetable every second', '@Component class Times { private final Diary diary; private int n; Times(Diary diary) { this.diary = diary; } @Scheduled(cron = "* * * * * *", zone = "Asia/Tokyo") void go() { if (n++ == 0) diary.add("tick"); if (n == 3) diary.add("third"); } @Scheduled(cron = "-") void never() { diary.add("never"); } @Scheduled(cron = "${off:-}") void off() { diary.add("off"); } }', [after(1100), diary, after(2500), diary]),
  cron(
    ['0 0 8 * * *', '2026-12-30T07:59:59'], ['0 0 8 * * *', '2026-12-30T08:00:00'], ['*/15 * * * * *', '2026-12-31T23:59:50'], ['0 */20 9-10 * * MON-FRI', '2027-01-01T10:30:00'], ['0 0 0 29 2 *', '2026-03-01T00:00:00'], ['0 0 12 31 * *', '2027-01-31T12:00:00'], ['0 0 12 L * *', '2027-01-15T00:00:00'], ['0 0 9 * * 5L', '2027-01-15T00:00:00'], ['0 0 9 ? * MON#1', '2027-01-15T00:00:00'], ['0 0 9 LW * *', '2027-01-15T00:00:00'], ['0 0 9 15W * *', '2027-01-15T00:00:00'], ['0 30 8 1 JAN,JUL *', '2026-07-01T08:30:00'], ['@daily', '2026-12-30T07:59:59'], ['@hourly', '2026-12-30T07:59:59'], ['@weekly', '2026-12-30T07:59:59'], ['0 0 8 13 * FRI', '2026-12-30T00:00:00'], ['0 0 8 * * 0', '2026-12-30T00:00:00'], ['0 0 8 * * 7', '2026-12-30T00:00:00'], ['5/10 0 8 * * *', '2026-12-30T00:00:00'], ['0 0 8,20 * * SAT-SUN', '2026-12-30T00:00:00'], ['0 0 22-2 * * *', '2026-12-30T00:00:00'],
    ['0 0 8 30 2 *', '2026-12-30T00:00:00'], ['* * * * *', '2026-12-30T00:00:00'], ['0 60 * * * *', '2026-12-30T00:00:00'], ['0 0 8 * * FOO', '2026-12-30T00:00:00'], ['', '2026-12-30T00:00:00'], ['0 0 8 0 * *', '2026-12-30T00:00:00'],
    ['0 30 2 * * *', '2027-03-27T00:00:00', 'Europe/Berlin'], ['0 30 2 * * *', '2027-10-30T12:00:00', 'Europe/Berlin'], ['0 0 8 * * *', '2027-03-27T12:00:00', 'America/New_York'], ['0 */30 * * * *', '2027-10-31T01:15:00', 'Europe/Berlin'],
  ),

  program('what a cache can do', `
@Service class Prices { private final Diary diary; private int n = 0; Prices(Diary diary) { this.diary = diary; }
  @Cacheable("a") public int plain(String x, int y) { diary.add("plain " + x + y); return ++n; }
  @Cacheable(value = "b", key = "#x.toUpperCase()") public int upper(String x) { diary.add("upper " + x); return ++n; }
  @Cacheable(value = "c", unless = "#result == null") public String maybe(String x) { diary.add("maybe " + x); return x.equals("no") ? null : x; }
  @Cacheable(value = "d", condition = "#x.length() > 2") public String some(String x) { diary.add("some " + x); return x; }
  @Cacheable("e") public String none(String x) { diary.add("none " + x); return null; }
  @Cacheable(value = "f", key = "#x + '-' + #y") public int joined(String x, int y) { diary.add("joined " + x + y); return ++n; }
  @Cacheable("g") public String fails(String x) { diary.add("fails"); throw new IllegalStateException("no"); }
  @Cacheable("h") public Optional<String> perhaps(String x) { diary.add("perhaps " + x); return x.equals("no") ? Optional.empty() : Optional.of(x); }
  @Cacheable("i") public List<String> list() { diary.add("list"); return new ArrayList<>(List.of("a")); }
  @CacheEvict(value = "a", allEntries = true) public void clear() { }
  @CacheEvict("e") public void bad(String x) { throw new IllegalStateException("bad"); }
  @CacheEvict(value = "e", beforeInvocation = true) public void early(String x) { throw new IllegalStateException("early"); }
  @Caching(evict = { @CacheEvict("e"), @CacheEvict(value = "f", key = "#x + '-1'") }) public void both(String x) { } }
@RestController class Web { private final Prices p; private final CacheManager caches; Web(Prices p, CacheManager caches) { this.p = p; this.caches = caches; }
  @GetMapping("/go") String go() { p.plain("x", 1); p.plain("x", 1); p.plain("x", 2); p.upper("ab"); p.upper("AB"); p.maybe("no"); p.maybe("no"); p.maybe("yes"); p.maybe("yes"); p.some("ab"); p.some("ab"); p.some("abc"); p.some("abc"); p.none("n"); p.none("n"); p.joined("x", 1); p.joined("x", 1); p.joined("x", 2); try { p.fails("x"); } catch (IllegalStateException e) { } try { p.fails("x"); } catch (IllegalStateException e) { } p.perhaps("no"); p.perhaps("no"); p.perhaps("yes"); return p.perhaps("yes").get(); }
  @GetMapping("/evict") String evict() { p.clear(); p.plain("x", 1); try { p.bad("n"); } catch (IllegalStateException e) { } p.none("n"); try { p.early("n"); } catch (IllegalStateException e) { } p.none("n"); p.both("n"); p.none("n"); p.both("x"); p.joined("x", 1); p.joined("x", 2); return "ok"; }
  @GetMapping("/shared") int shared() { p.list().add("b"); return p.list().size(); }
  @GetMapping("/manager") String manager() { return caches.getCacheNames().stream().sorted().toList() + " " + (caches.getCache("zz") != null) + " " + caches.getCache("b").get("AB", Integer.class) + " " + (caches.getCache("b").get("nobody") == null); }
  @PostMapping("/clear") void clear() { caches.getCache("b").clear(); caches.getCache("f").evict("x-2"); } @GetMapping("/again") int again() { p.joined("x", 2); return p.upper("ab"); } }`, [['GET', '/go'], diary, ['GET', '/evict'], diary, ['GET', '/shared'], ['GET', '/manager'], ['POST', '/clear'], ['GET', '/again'], diary]),
  program('a cache that forgets', `
@Service class Prices { private int n = 0; @Cacheable("prices") public int price(String x) { return ++n; } }
@RestController class Web { private final Prices p; Web(Prices p) { this.p = p; } @GetMapping("/price/{x}") int price(@PathVariable String x) { return p.price(x); } }`, [['GET', '/price/a'], after(600), ['GET', '/price/a'], after(600), ['GET', '/price/a'], ['GET', '/price/b'], after(600), ['GET', '/price/a'], after(600), ['GET', '/price/a']], { settings: { 'spring.cache.type': 'caffeine', 'spring.cache.caffeine.spec': 'maximumSize=100,expireAfterWrite=1s' } }),
  program('a cache that forgets what nobody asks for', `
@Service class Prices { private int n = 0; @Cacheable("prices") public int price(String x) { return ++n; } }
@RestController class Web { private final Prices p; Web(Prices p) { this.p = p; } @GetMapping("/price/{x}") int price(@PathVariable String x) { return p.price(x); } }`, [['GET', '/price/a'], after(600), ['GET', '/price/a'], after(600), ['GET', '/price/a'], after(1200), ['GET', '/price/a']], { settings: { 'spring.cache.type': 'caffeine', 'spring.cache.caffeine.spec': 'expireAfterAccess=1s' } }),
  program('only one of them asks', `
@Service class Prices { private final Diary diary; Prices(Diary diary) { this.diary = diary; } @Cacheable("a") public int slow(String x) throws InterruptedException { diary.add("slow"); Thread.sleep(200); return 1; } @Cacheable(value = "b", sync = true) public int once(String x) throws InterruptedException { diary.add("once"); Thread.sleep(200); return 1; } }
@RestController class Web { private final Prices p; Web(Prices p) { this.p = p; }
  private void many(Callable<Integer> work) throws Exception { try (var pool = Executors.newVirtualThreadPerTaskExecutor()) { for (int i = 0; i < 3; i++) { pool.submit(work); } } }
  @GetMapping("/slow") void slow() throws Exception { many(() -> p.slow("x")); } @GetMapping("/once") void once() throws Exception { many(() -> p.once("x")); } }`, [['GET', '/slow'], diary, ['GET', '/once'], diary]),

  program('what counts as the exception it waits for', `
class Busy extends RuntimeException { Busy(String m) { super(m); } }
@Service class Bank { private int tries = 0; int fresh() { int t = tries; tries = 0; return t; }
  @Retryable(includes = Busy.class, maxRetries = 2, delay = 0) public void wrapped() { tries++; throw new IllegalStateException("outside", new Busy("inside")); }
  @Retryable(excludes = Busy.class, maxRetries = 2, delay = 0) public void out() { tries++; throw new IllegalStateException("outside", new Busy("inside")); }
  @Retryable(maxRetriesString = "\${tries}", delayString = "\${pause}") public void set() { tries++; throw new Busy("set"); }
  @Retryable(maxRetries = 10, delay = 100, timeout = 350) public void hurry() { tries++; throw new Busy("hurry"); }
  @Retryable(maxRetries = 1, delay = 0) @ConcurrencyLimit(1) public void both() { tries++; throw new Busy("both"); }
  @Retryable(maxRetries = 2, delay = 50) @Async public CompletableFuture<String> later() { tries++; if (tries < 3) throw new Busy("later"); return CompletableFuture.completedFuture("after " + tries); } }
@RestController class Web { private final Bank bank; Web(Bank bank) { this.bank = bank; } private int count(Runnable work) { bank.fresh(); try { work.run(); } catch (RuntimeException e) { } return bank.fresh(); }
  @GetMapping("/wrapped") int wrapped() { return count(() -> bank.wrapped()); } @GetMapping("/out") int out() { return count(() -> bank.out()); } @GetMapping("/set") int set() { return count(() -> bank.set()); } @GetMapping("/hurry") int hurry() { return count(() -> bank.hurry()); } @GetMapping("/both") int both() { return count(() -> bank.both()); }
  @GetMapping("/later") String later() { bank.fresh(); return bank.later().join(); } }`, ['wrapped', 'out', 'set', 'hurry', 'both', 'later'].map(p => ['GET', `/${p}`]), { settings: { tries: '4', pause: '20ms' } }),
  program('somebody waits, but not for ever', `
@Service class Printer { @ConcurrencyLimit(limit = 1, accessTimeout = "100ms") public String print() throws InterruptedException { Thread.sleep(300); return "printed"; } }
@RestController class Web { private final Printer printer; Web(Printer printer) { this.printer = printer; }
  @GetMapping("/print") List<String> print() throws Exception { List<String> out = new ArrayList<>(); try (var pool = Executors.newVirtualThreadPerTaskExecutor()) { List<Future<String>> all = new ArrayList<>(); for (int i = 0; i < 2; i++) { all.add(pool.submit(() -> printer.print())); Thread.sleep(20); } for (var f : all) { try { out.add(f.get()); } catch (ExecutionException e) { out.add(Told.name(e.getCause())); } } } return out; } }`, [['GET', '/print']]),
  program('pools with rules of their own', `
@Configuration class Pools implements AsyncConfigurer { private final Diary diary; Pools(Diary diary) { this.diary = diary; }
  @Bean ThreadPoolTaskExecutor small() { ThreadPoolTaskExecutor p = new ThreadPoolTaskExecutor(); p.setCorePoolSize(1); p.setMaxPoolSize(1); p.setQueueCapacity(1); p.setThreadNamePrefix("small-"); p.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy()); return p; }
  @Bean ThreadPoolTaskExecutor noted() { ThreadPoolTaskExecutor p = new ThreadPoolTaskExecutor(); p.setThreadNamePrefix("noted-"); p.setTaskDecorator(task -> { String note = MDC.get("request"); return () -> { MDC.put("request", note); try { task.run(); } finally { MDC.clear(); } }; }); return p; }
  @Bean ExecutorService plain() { return Executors.newFixedThreadPool(2); }
  @Override public Executor getAsyncExecutor() { return noted(); }
  @Override public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() { return (e, method, params) -> diary.add(method.getName() + " " + params[0] + ": " + e.getMessage()); } }
@Service class Work { private final Diary diary; Work(Diary diary) { this.diary = diary; } private String on() { String n = Thread.currentThread().getName(); return n.startsWith("http") ? "the caller" : n; }
  @Async("small") public void small(int n) throws InterruptedException { diary.add(n + " on " + on()); Thread.sleep(200); }
  @Async("plain") public void plain(int n) throws InterruptedException { diary.add(n + " " + on().substring(on().indexOf("thread"))); Thread.sleep(100); }
  @Async public void noted(int n) { diary.add(n + " on " + on() + " for " + MDC.get("request")); if (n == 2) throw new IllegalStateException("two"); }
  @Async("nobody") public void lost() { } }
@RestController class Web { private final Work work; private final ThreadPoolTaskExecutor small; Web(Work work, ThreadPoolTaskExecutor small) { this.work = work; this.small = small; }
  @PostMapping("/small") String small() throws InterruptedException { long at = System.currentTimeMillis(); for (int i = 1; i <= 3; i++) { work.small(i); Thread.sleep(20); } return System.currentTimeMillis() - at > 180 ? "had to help" : "quick"; }
  @PostMapping("/plain") void plain() throws InterruptedException { for (int i = 1; i <= 3; i++) { work.plain(i); Thread.sleep(20); } }
  @PostMapping("/noted") void noted() throws InterruptedException { MDC.put("request", "r-1"); work.noted(1); Thread.sleep(20); work.noted(2); MDC.clear(); }
  @PostMapping("/lost") void lost() { work.lost(); }
  @GetMapping("/sizes") List<Integer> sizes() { return List.of(small.getCorePoolSize(), small.getMaxPoolSize(), small.getQueueCapacity(), small.getActiveCount(), small.getPoolSize()); }
  @GetMapping("/by-hand") String hand() throws Exception { return small.submit(() -> "by " + Thread.currentThread().getName()).get(); } }`, [['POST', '/small'], after(500), diary, ['POST', '/plain'], after(300), diary, ['POST', '/noted'], after(100), diary, ['POST', '/lost'], ['GET', '/sizes'], ['GET', '/by-hand']]),
  program('threads that cost nothing', `
@Service class Work { private final Diary diary; Work(Diary diary) { this.diary = diary; } @Async public void go(int n) throws InterruptedException { Thread.sleep(100); diary.add(n + " " + Thread.currentThread().isVirtual() + " " + Thread.currentThread().getName()); } @Scheduled(initialDelay = 300, fixedDelay = 100000) void tick() { diary.add("tick " + Thread.currentThread().isVirtual()); } }
@RestController class Web { private final Work work; Web(Work work) { this.work = work; } @PostMapping("/go") void go() throws InterruptedException { for (int i = 1; i <= 12; i++) { work.go(i); Thread.sleep(3); } } }`, [['POST', '/go'], after(500), diary], { settings: { 'spring.threads.virtual.enabled': 'true' } }),
  program('what goes wrong in a timetable', `
@Component class Times { private final Diary diary; private int n = 0; Times(Diary diary) { this.diary = diary; }
  @Scheduled(fixedDelay = 100) void bad() { n++; if (n <= 3) { diary.add("bad " + n); throw new IllegalStateException("no"); } }
  @Scheduled(initialDelay = 50) void once() { diary.add("once"); } }`, [after(700), diary]),
  program('two threads for timetables', `
@Component class Times { private final Diary diary; private int n = 0; Times(Diary diary) { this.diary = diary; }
  @Scheduled(initialDelay = 100, fixedDelay = 60000) void slow() throws InterruptedException { diary.add("slow begins"); Thread.sleep(500); diary.add("slow ends"); }
  @Scheduled(initialDelay = 200, fixedRate = 150) void quick() { if (++n <= 3) diary.add("quick " + n); } }`, [after(900), diary], { settings: { 'spring.task.scheduling.pool.size': '2' } }),
  program('events of an older kind', `
class Rang extends ApplicationEvent { private final String who; Rang(Object source, String who) { super(source); this.who = who; } String getWho() { return who; } }
@Component class Bell { private final ApplicationEventPublisher events; Bell(ApplicationEventPublisher events) { this.events = events; } void ring(String who) { events.publishEvent(new Rang(this, who)); } }
@Component @Order(1) class Butler implements ApplicationListener<Rang> { private final Diary diary; Butler(Diary diary) { this.diary = diary; } public void onApplicationEvent(Rang e) { diary.add("butler for " + e.getWho() + " from " + e.getSource().getClass().getSimpleName()); } }
record Loud<T>(T what) { }
@Component class Ears { private final Diary diary; private final ApplicationEventPublisher events; Ears(Diary diary, ApplicationEventPublisher events) { this.diary = diary; this.events = events; }
  @EventListener @Order(2) List<String> rang(Rang e) { return List.of("one", "two"); } @EventListener @Order(3) void said(String s) { diary.add("said " + s); }
  @EventListener @Order(4) void fails(Rang e) { if (e.getWho().equals("Eve")) throw new IllegalArgumentException("not her"); } @EventListener @Order(5) void last(Rang e) { diary.add("last"); } }
@RestController class Web { private final Bell bell; Web(Bell bell) { this.bell = bell; } @PostMapping("/ring/{who}") void ring(@PathVariable String who) { bell.ring(who); } }`, [['POST', '/ring/Ada'], diary, ['POST', '/ring/Eve'], diary]),
  program('caches by hand', `
record Price(String of, int is) { }
@Configuration class Caches { @Bean CacheManager keeper() { CaffeineCacheManager m = new CaffeineCacheManager("short", "long"); m.setCaffeine(Caffeine.newBuilder().expireAfterWrite(Duration.ofMillis(500))); m.registerCustomCache("long", Caffeine.newBuilder().maximumSize(100).build()); return m; } }
@Service @CacheConfig(cacheNames = "short") class Prices { private int n = 0;
  @Cacheable public Price one(String of) { return new Price(of, ++n); } @Cacheable("long") public Price two(String of) { return new Price(of, ++n); } @CachePut(value = "long", key = "#p.of") public Price put(Price p) { return p; } @CachePut(key = "#result.of", unless = "#result.is < 0") public Price made(int is) { return new Price("made", is); }
  @Cacheable(key = "#root.methodName + #a0") public int named(String of) { return ++n; } @Cacheable("third") public int third(String of) { return 3; } @Cacheable(key = "#nobody") public int lost(String of) { return 4; } @Cacheable(cacheNames = {"short", "long"}, key = "'both'") public int both() { return ++n; } }
@RestController class Web { private final Prices p; private final CacheManager caches; Web(Prices p, CacheManager caches) { this.p = p; this.caches = caches; }
  @GetMapping("/one") Price one() { return p.one("a"); } @GetMapping("/two") Price two() { return p.two("a"); } @PostMapping("/put/{is}") void put(@PathVariable int is) { p.put(new Price("a", is)); } @PostMapping("/made/{is}") void made(@PathVariable int is) { p.made(is); } @GetMapping("/made") Price made() { return p.one("made"); }
  @GetMapping("/named") int named() { return p.named("x"); } @GetMapping("/third") int third() { return p.third("x"); } @GetMapping("/lost") int lost() { return p.lost("x"); } @GetMapping("/both") int both() { return p.both(); }
  @GetMapping("/get") String get() { Cache c = caches.getCache("long"); return c.get("zz", () -> "made now") + " " + c.get("zz", String.class) + " " + c.getName() + " " + (caches.getCache("fourth") == null) + " " + c.putIfAbsent("zz", "other").get() + " " + c.evictIfPresent("zz") + " " + c.evictIfPresent("zz"); } }`, [['GET', '/one'], ['GET', '/two'], ['GET', '/one'], after(600), ['GET', '/one'], ['GET', '/two'], ['POST', '/put/99'], ['GET', '/two'], ['POST', '/made/7'], ['GET', '/made'], ['POST', '/made/-1'], ['GET', '/made'], ['GET', '/named'], ['GET', '/named'], ['GET', '/third'], ['GET', '/lost'], ['GET', '/both'], after(600), ['GET', '/both'], ['GET', '/get']]),
  program('the app stops', `
@Component class Ears { private static final List<String> SEEN = new CopyOnWriteArrayList<>(); private final Diary diary; Ears(Diary diary) { this.diary = diary; } @EventListener void up(ContextRefreshedEvent e) { diary.add("refreshed"); } @EventListener({ApplicationReadyEvent.class, ApplicationStartedEvent.class}) @Async void on() { diary.add("up"); } }`, [after(200), diary]),
  program('others get a turn while work goes on inside of a forEach', `
@Configuration class Pools { @Bean ThreadPoolTaskExecutor hall() { ThreadPoolTaskExecutor p = new ThreadPoolTaskExecutor(); p.setCorePoolSize(2); return p; } }
@Service class Work { private final Diary diary; private final ThreadPoolTaskExecutor hall; private final List<String> list = new ArrayList<>(List.of("a", "b")); Work(Diary diary, ThreadPoolTaskExecutor hall) { this.diary = diary; this.hall = hall; }
  private String slow(String what) { diary.add(what + " begins"); try { Thread.sleep(200); } catch (InterruptedException e) { diary.add("interrupted"); } diary.add(what + " ends"); return what.toUpperCase(); }
  private void work(String what) { slow(what); } private void nobody() { slow("nobody"); }
  void other() { hall.execute(() -> diary.add("somebody else")); }
  void run(String how) { Optional<String> one = Optional.of("one"); Optional<String> none = Optional.empty();
    switch (how) {
      case "present" -> hall.execute(() -> one.ifPresent(this::work));
      case "either" -> hall.execute(() -> one.ifPresentOrElse(this::work, this::nobody));
      case "neither" -> hall.execute(() -> none.ifPresentOrElse(this::work, this::nobody));
      case "map" -> hall.execute(() -> diary.add(one.map(this::slow).orElse("?")));
      case "get" -> hall.execute(() -> diary.add(none.map(this::slow).orElseGet(() -> slow("another"))));
      case "flat" -> hall.execute(() -> diary.add(one.flatMap(o -> Optional.of(slow(o + "!"))).get()));
      case "list" -> hall.execute(() -> List.of("a", "b").forEach(this::work));
      case "set" -> hall.execute(() -> new LinkedHashSet<>(List.of("c", "d")).forEach(x -> work(x)));
      case "entries" -> hall.execute(() -> new TreeMap<>(Map.of("a", 1, "b", 2)).forEach((k, v) -> work(k + v)));
      case "stream" -> hall.execute(() -> Stream.of("a", "b", "c").filter(x -> !x.equals("b")).forEach(this::work));
      default -> hall.execute(() -> { try { list.forEach(x -> { slow(x); list.add("more"); }); } catch (ConcurrentModificationException e) { diary.add("changed, " + list.size()); } });
    } } }
@RestController class Web { private final Work work; Web(Work work) { this.work = work; } @PostMapping("/run/{how}") void run(@PathVariable String how) { work.run(how); } @PostMapping("/other") void other() { work.other(); } }`, ['present', 'either', 'neither', 'map', 'get', 'flat', 'list', 'set', 'entries', 'stream', 'changed'].flatMap(how => [['POST', `/run/${how}`], after(100), ['POST', '/other'], after(500), diary])),
]
