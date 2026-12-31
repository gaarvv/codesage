// The build of module 12: a queue for jobs, after the model of Sidekiq and Quartz. The judge has a clock that can be
// turned, and handlers that fail, fall over, take too long, or come back from the dead.
import { asks, careful, step, telling, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { catches, passes } from '../trust.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

export const JUDGE = {
  ...file('Judge.java', `// Only for the checks: a clock that you can turn, and work that goes wrong in every way there is.
@Component
@Primary
class HandWatch implements Watch {
  private final AtomicReference<Instant> now = new AtomicReference<>(Instant.parse("2027-01-11T08:00:00Z"));

  @Override
  public Instant now() {
    return now.get();
  }

  void forward(long seconds) {
    now.updateAndGet(it -> it.plusSeconds(seconds));
  }
}

/** Who did what, in this order. And which new jobs were heard of. */
@Component
class Diary {
  final List<String> runs = new CopyOnWriteArrayList<>();
  final List<Long> heard = new CopyOnWriteArrayList<>();

  @TransactionalEventListener(fallbackExecution = true)
  void hear(JobPut job) {
    heard.add(job.id());
  }
}

/** Answers with what it was given. */
@Component
class Echo implements Handler {
  private final Diary diary;

  Echo(Diary diary) {
    this.diary = diary;
  }

  @Override
  public String type() { return "echo"; }

  @Override
  public String handle(Work work) {
    diary.runs.add(work.payload());
    return "echo " + work.payload();
  }
}

/** Fails as often as its payload says, and then it works. */
@Component
class Flaky implements Handler {

  @Override
  public String type() { return "flaky"; }

  @Override
  public String handle(Work work) {
    if (work.attempt() <= Integer.parseInt(work.payload())) {
      throw new IllegalStateException("Fog at attempt " + work.attempt());
    }
    return "clear at attempt " + work.attempt();
  }
}

/** Breaks in the way that its payload says. */
@Component
class Broken implements Handler {
  private final Diary diary;

  Broken(Diary diary) {
    this.diary = diary;
  }

  @Override
  public String type() { return "broken"; }

  @Override
  public String handle(Work work) throws Exception {
    diary.runs.add("attempt " + work.attempt());
    switch (work.payload()) {
      case "hopeless" -> throw new Hopeless("No address");
      case "silent" -> throw new IllegalStateException();
      case "talkative" -> throw new Exception("Why? ".repeat(400));
      case "down" -> throw new PorterDown("Oops");
      default -> throw new Exception("Not today");
    }
  }
}

/** Looks into the database while it works: what does everybody else see? */
@Component
class Peek implements Handler {
  private final Overview overview;

  Peek(Overview overview) {
    this.overview = overview;
  }

  @Override
  public String type() { return "peek"; }

  @Override
  public String handle(Work work) {
    Job job = overview.findById(Long.valueOf(work.payload())).orElseThrow();
    return job.getState() + " by " + job.getPorter() + ", attempt " + job.getAttempt() + ", until " + job.getHeldUntil();
  }
}

/** Takes as many seconds as its payload says, and says nothing. */
@Component
class Slow implements Handler {
  private final HandWatch watch;

  Slow(HandWatch watch) {
    this.watch = watch;
  }

  @Override
  public String type() { return "slow"; }

  @Override
  public String handle(Work work) {
    watch.forward(Long.parseLong(work.payload()));
    return "after " + work.payload() + " s";
  }
}

/** Takes long as well, but every ten seconds it gives a sign. And every ten seconds, somebody looks for lost porters. */
@Component
class Marathon implements Handler {
  private final HandWatch watch;
  private final ObjectProvider<Porters> porters;

  Marathon(HandWatch watch, ObjectProvider<Porters> porters) {
    this.watch = watch;
    this.porters = porters;
  }

  @Override
  public String type() { return "marathon"; }

  @Override
  public String handle(Work work) {
    int takenAway = 0;
    for (int seconds = 0; seconds < Integer.parseInt(work.payload()); seconds += 10) {
      watch.forward(10);
      work.stillHere();
      takenAway += porters.getObject().rescue();
    }
    return "after " + work.payload() + " s, taken away " + takenAway + " times";
  }
}

/** At the first attempt, it's gone for so long that Ben gets the job and does it. And then it comes back. */
@Component
class Ghost implements Handler {
  private final HandWatch watch;
  private final Diary diary;
  private final ObjectProvider<Porters> porters;

  Ghost(HandWatch watch, Diary diary, ObjectProvider<Porters> porters) {
    this.watch = watch;
    this.diary = diary;
    this.porters = porters;
  }

  @Override
  public String type() { return "ghost"; }

  @Override
  public String handle(Work work) {
    if (work.attempt() == 1) {
      watch.forward(40);
      porters.getObject().rescue();
      watch.forward(60);
      try {
        porters.getObject().next("Ben");
      } catch (PorterDown e) {
        // Ben fell over, and still has the job.
      }
      if (work.payload().equals("fails")) {
        throw new IllegalStateException("What a day");
      }
      if (work.payload().equals("signs")) {
        work.stillHere();
        diary.runs.add("the ghost goes on");
      }
      return "by the ghost";
    }
    if (work.payload().equals("too early")) {
      throw new PorterDown("Ben is in the middle of it");
    }
    return "by the second one";
  }
}

/** A real second, and not one of the hand watch. */
@Component
class Nap implements Handler {
  private final Diary diary;

  Nap(Diary diary) {
    this.diary = diary;
  }

  @Override
  public String type() { return "nap"; }

  @Override
  public String handle(Work work) throws Exception {
    Thread.sleep(1000);
    diary.runs.add(work.payload());
    return "slept";
  }
}

/** Says what came out of the jobs before it. */
@Component
class Join implements Handler {

  @Override
  public String type() { return "join"; }

  @Override
  public String handle(Work work) {
    return String.join(" + ", work.results());
  }
}

/** An order that puts a job on the belt, in one transaction. */
@Service
class Orders {
  private final Belt belt;

  Orders(Belt belt) {
    this.belt = belt;
  }

  @Transactional
  public void order(String what, boolean fails) {
    belt.put(Suitcase.of("echo", what));
    if (fails) {
      throw new IllegalStateException("The card was refused");
    }
  }
}

@RestController
@RequestMapping("/judge")
class Judge {
  private final HandWatch watch;
  private final Diary diary;
  private final Porters porters;
  private final Backoff backoff;
  private final Timetable timetable;
  private final Orders orders;
  private final Overview overview;
  private final Repeats repeats;

  Judge(HandWatch watch, Diary diary, Porters porters, Backoff backoff, Timetable timetable, Orders orders, Overview overview, Repeats repeats) {
    this.watch = watch;
    this.diary = diary;
    this.porters = porters;
    this.backoff = backoff;
    this.timetable = timetable;
    this.orders = orders;
    this.overview = overview;
    this.repeats = repeats;
  }

  @PostMapping("/clock/{seconds}")
  void forward(@PathVariable long seconds) {
    watch.forward(seconds);
  }

  @PostMapping("/next")
  String next(@RequestParam(defaultValue = "Ada") String porter) {
    try {
      return porters.next(porter) ? "worked" : "nothing to do";
    } catch (PorterDown e) {
      return "fell over";
    }
  }

  @PostMapping("/rescue")
  int rescue() {
    return porters.rescue();
  }

  @PostMapping("/release")
  int release() {
    return porters.release();
  }

  @GetMapping("/runs")
  List<String> runs() {
    return diary.runs;
  }

  @GetMapping("/heard")
  List<Long> heard() {
    return diary.heard;
  }

  @GetMapping("/jobs")
  long jobs() {
    return overview.count();
  }

  /** In seconds, a few times. */
  @GetMapping("/pauses/{attempt}")
  List<Double> pauses(@PathVariable int attempt, @RequestParam(defaultValue = "20") int times) {
    return IntStream.range(0, times).mapToObj(i -> backoff.pause(attempt).toMillis() / 1000.0).toList();
  }

  @PostMapping("/order/{what}")
  String order(@PathVariable String what, @RequestParam(defaultValue = "false") boolean fails) {
    try {
      orders.order(what, fails);
      return "ordered";
    } catch (IllegalStateException e) {
      return e.getMessage();
    }
  }

  @GetMapping("/cron")
  String cron(@RequestParam String text, @RequestParam String after, @RequestParam(defaultValue = "UTC") String zone) {
    return Cron.read(text).next(Instant.parse(after).atZone(ZoneId.of(zone))).toOffsetDateTime().toString();
  }

  @PostMapping("/look")
  void look() {
    timetable.look();
  }

  /** A line in the timetable that nobody has checked. */
  @PostMapping("/smuggle")
  void smuggle(@RequestBody NewRepeat it) {
    repeats.save(new Repeat(it.name(), it.cron(), it.zone(), it.type(), it.payload(), watch.now()));
  }

  @ExceptionHandler(IllegalArgumentException.class)
  ResponseEntity<String> refused(IllegalArgumentException e) {
    return ResponseEntity.badRequest().body("Refused: " + e.getMessage());
  }
}
`), forChecks: true }

// ---- Words for the checks ----
/** With the judge, nobody works on their own, and time only moves when it's told to. */
const QUIET = { 'carousel.porters': '0', 'carousel.every': '1h', 'carousel.hold': '30s', 'carousel.attempts': '3', 'carousel.pause': '10s', 'carousel.longest': '1m' }
const judged = (name, ...calls) => ({ ...asks(name, ...calls), settings: QUIET })
const set = (settings, check) => ({ ...check, settings: { ...check.settings, ...settings } })

const put = (type, payload, more = {}) => ['POST /jobs', { send: { type, payload, ...more }, status: 202 }]
/** The same key, or another one: which number comes back? */
const gets = (id, type, payload, more) => ['POST /jobs', { send: { type, payload, ...more }, status: 202, that: ({ body }) => (body?.id === id ? null : `This should be job ${id}, but it’s job ${body?.id ?? 'nothing'}`) }]
const does = (want = 'worked', porter = 'Ada') => [`POST /judge/next?porter=${porter}`, { body: want }]
const NOTHING = does('nothing to do')
const later = seconds => [`POST /judge/clock/${seconds}`, {}]
const runs = (...want) => ['GET /judge/runs', { that: ({ body }) => (JSON.stringify(body) === JSON.stringify(want) ? null : `It should have done ${want.join(', ') || 'nothing'}, in this order, but it did ${body?.join(', ') || 'nothing'}`) }]
const rescues = n => ['POST /judge/rescue', { body: n }]
const releases = n => ['POST /judge/release', { body: n }]
const many = n => ['GET /judge/jobs', { body: n }]
const back = (id, status = 204) => [`POST /jobs/${id}/back`, { status }]
const look = ['POST /judge/look', {}]

const said = v => (v instanceof RegExp ? `something like ${v.source}` : v === null ? 'empty' : v)
const fits = (got, want) => (want instanceof RegExp ? want.test(got ?? '') : (got ?? null) === want)
/** What's known about a job: is(1, { state: 'DONE', result: 'echo hi' }) */
const is = (id, want) => [`GET /jobs/${id}`, { that: ({ body }) => {
  const wrong = Object.entries(want).filter(([k, v]) => !fits(body?.[k], v))
  return wrong.length ? `Job ${id}: ${wrong.map(([k, v]) => `${k} should be ${said(v)}, but it’s ${said(body?.[k] ?? null)}`).join('. And ')}.` : null
} }]
const pauses = (attempt, from, to) => [`GET /judge/pauses/${attempt}`, { that: ({ body }) => { const off = body.find(s => s < from || s > to); return off === undefined ? null : `After failure ${attempt}, the pause should be ${from} to ${to} s, but it’s ${off} s` } }]

const rings = (text, after, want, zone = 'UTC') => [`GET /judge/cron?text=${encodeURIComponent(text)}&after=${after}&zone=${zone}`, { that: ({ body }) => (body === want ? null : `${text} after ${after}${zone === 'UTC' ? '' : ` in ${zone}`} should ring at ${want}, but it rings at ${body}`) }]
const never = text => [`GET /judge/cron?text=${encodeURIComponent(text)}&after=2027-01-11T08:00:00Z`, { status: 400, that: ({ body }) => (String(body).length > 12 ? null : 'The message should say what’s wrong') }]
const plan = (name, cron, more = {}) => ['POST /repeats', { send: { name, cron, zone: 'UTC', type: 'echo', payload: name, ...more }, status: 201 }]

/** Two at the same moment, step by step in every order. */
const both = (name, before, callers, judge) => ({ name, settings: QUIET, hereOnly: true, run: t => t.atOnce({ start: u => { before(u) }, callers, judge }) })
const order = (u, type, payload, more = {}) => u.http('POST', '/jobs', { body: { type, payload, ...more } })
const seen = u => u.http('GET', '/judge/runs').body
const jobOf = (u, id) => u.http('GET', `/jobs/${id}`).body

const cron = { only: ['CronTest'], right: { 'Cron.java': SOLUTION['Cron.java'] } }
const wrongCron = (...swaps) => ({ 'Cron.java': swaps.reduce((code, [from, to]) => { if (!code.includes(from)) throw new Error(`Cron.java has no ${from}`); return code.replace(from, to) }, SOLUTION['Cron.java']) })
const notices = (name, ...swaps) => catches(name, wrongCron(...swaps), cron)

export default {
  page,
  intro: [
    'You press “Buy”, and the shop says thank you after a tenth of a second. The mail, the bill, the label, the message to the warehouse: all that comes later, and nobody waits for it. Behind almost every big website is a **queue for jobs** that does it. Shopify and GitHub run on one, many companies pay for one, and now you build your own.',
    'It’s called **Carousel**, after the belt at the airport where the suitcases go round. Somebody puts a job on the belt. Three porters take what comes, and do it. That sounds like an afternoon’s work. But then two porters grab the same suitcase. The scanner fails in the fog. A porter slips on a banana and doesn’t get up again. The app is restarted in the middle of everything. And still: **no suitcase is ever lost**. That’s what this project is about.',
    'The jobs lie in a table of the database, so they survive everything. The airport, the page, and the shift that sends the porters to work are there. You write the part in the middle: the belt, the porters, the pauses, and the timetable. When you’re done, press “Fog” and “Banana” as often as you like, and watch how everything still gets into the plane.',
  ],
  steps: [
    '**Put it on the belt.** `Belt.put` saves a job, and `Porters.next` takes the waiting one with the highest priority, lets its `Handler` do it, and writes down what came out. If nobody knows how to do it, it’s refused right away, and not at three in the morning.',
    '**Nobody takes the same one.** Before the work comes a name on the suitcase: `RUNNING`, by Ada, until half past. Two porters reach for the same job at the same moment, so finding and taking must be **one step in the database**: an `UPDATE` that only fits as long as nobody else was there. Whoever comes second looks for the next one.',
    '**Once more, but later.** The scanner fails? Then the job waits a while, and is tried again: after 10 seconds, after 20, after 40, but never more than a minute. And with a bit of luck in it, so that a thousand jobs that failed together don’t all come back together.',
    '**The lost property.** Some things don’t work the fourth time either. Then the job is `LOST`: it stays there, with the reason, until a human looks at it and puts it back. If a handler says `Hopeless`, that happens at once.',
    '**A porter falls over.** The power is gone, the memory is full, the app was killed: nobody is left to write down that something failed. So each job belongs to its porter only until `heldUntil`. `rescue` gives the others a second chance. But what if the porter wasn’t gone at all, only slow, and comes back? Then somebody else has the job, and they mustn’t break anything any more.',
    '**Only once.** The visitor presses the button twice, and still wants only one bill. A job with a key that’s there already isn’t put on the belt again. And a job belongs to its order: if the order is rolled back, there’s no job either. If it’s saved, a porter starts running at once, and not at the next round.',
    '**Every morning at eight.** You build your own `cron`: five short words that say when it rings, `0 8 * * MON-FRI`. It has to get through leap years, and through the two nights in which the clocks change. The timetable runs in every copy of the app, and still, each morning has only one job. Then write the tests that would notice a wrong one, in `CronTest`.',
    '**One after the other, and all at once.** The gate may only close when all suitcases are on board. So a job can wait for others: it’s `BLOCKED` until they’re done, and then it gets what came out of them. That’s how small jobs become big plans.',
  ],
  tips: [
    '`handlers.find(suitcase.type())` throws if nobody knows it, so call it before you save. For the next job, Spring Data can read a long name: `findFirstByStateAndRunAtLessThanEqualOrderByPriorityDescIdAsc(State state, Instant now)`. A `Job` has no setters, and that’s on purpose: whatever happens to it is an update in `Jobs`, such as `update Job j set j.state = DONE, j.result = :result, j.finishedAt = :now where j.id = :id`. And `handle` may throw an `Exception`: for now, catch it and write it into the log. In step 3, you’ll do something about it.',
    'In `Jobs`: `@Modifying @Transactional @Query("update Job j set j.state = RUNNING, j.porter = :porter, … where j.id = :id and j.state = WAITING")`, and the method gives back an `int`. With 1, the job is yours. With 0, start again from the top, in a `while (true)`. Then read the job again with `findById`: your object still has the old values. And don’t put `@Transactional` above `next`: the work would then be inside of it.',
    'Two updates more: one for “done”, and one for “again at …”. The pause is `pause * 2^(attempt - 1)`, at most `longest`. Work it out with `Math.pow` as a `double`, then nothing overflows. For the luck: `ThreadLocalRandom.current().nextDouble()` is between 0 and 1. A message can be `null`, or longer than the 500 letters that fit in.',
    'If `job.getAttempt() >= settings.attempts()`, it’s `LOST`, otherwise it’s tried again. `catch (Hopeless e)` has to stand above `catch (Exception e)`. To put it back is an update that only fits a job that’s `LOST`: it sets the attempt to 0, and `runAt` to now. If it changed nothing, the answer is `false`.',
    'Look for jobs that are `RUNNING` and whose `heldUntil` is over, and treat each like a failure. The old porter has the old **ticket**. If every update says `… and j.state = RUNNING and j.ticket = :ticket`, theirs don’t fit any more. `stillHere` is an update of `heldUntil` with the same condition, and a 0 means `throw new TooLate()`. Whoever catches that puts everything down, and changes nothing.',
    '`@Transactional` above `put` joins the transaction of the caller, if there is one. Look for the key first, and give back the number of what you find. At the end, `events.publishEvent(new JobPut(id))`: the shift listens with `@TransactionalEventListener`, so it only hears about jobs that are really there. Two with the same key in the same moment? The database refuses the second one, and `CarouselController` knows what to do then.',
    'Read each part into a `Set<Integer>`: `*` is all of them, `1-5` five of them. For the next time, begin one minute later, and jump: wrong month, to the first of the next one; wrong day, to the next midnight; wrong hour, to the next full one. Do it with a `LocalDateTime`, and `atZone` at the end knows about the night without a half past one. In the timetable, the key is the name together with `nextAt`. First put the job, then move the clock on: if the app dies in between, the next round asks for the same key.',
    'When you put it: `BLOCKED`, and a `Link` for each. `release` is a single update that says: every job that’s `BLOCKED`, and for which there’s no link to a job that isn’t `DONE`. In the language of JPA: `where j.state = BLOCKED and not exists (select l.id from Link l where l.jobId = j.id and l.forId in (select p.id from Job p where p.state <> DONE))`. Ask that after each job that’s done, and also when you’ve put a new one on the belt. It never does any harm.',
  ],
  given: [...GIVEN, JUDGE],
  before: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        judged('A job waits on the belt', gets(1, 'echo', 'hello'), is(1, { type: 'echo', payload: 'hello', state: 'WAITING', attempt: 0, result: null })),
        judged('A porter does it', put('echo', 'hello'), does(), is(1, { state: 'DONE', result: 'echo hello' }), runs('hello')),
        judged('The urgent ones come first', put('echo', 'umbrella'), put('echo', 'medicine', { priority: 9 }), put('echo', 'cat', { priority: 5 }), does(), does(), does(), runs('medicine', 'cat', 'umbrella')),
      ),
      ...careful(
        judged('An empty belt', NOTHING, put('echo', 'hello'), does(), NOTHING, runs('hello')),
        judged('Equally urgent: whoever was there first', put('echo', 'one'), put('echo', 'two'), put('echo', 'three'), does(), does(), does(), runs('one', 'two', 'three')),
        judged('What nobody can do is refused at the counter', ['POST /jobs', { send: { type: 'juggle', payload: 'three suitcases' }, status: 400, that: ({ body }) => (/juggle/.test(body?.detail) ? null : 'The answer should say in `detail` what nobody can do. `handlers.find` does that for you.') }], many(0), put('echo', 'hello'), many(1)),
      ),
    ),
    ...step(2,
      ...works(
        telling('This handler looks into the database while it works.', judged('While it’s being done, it has a name on it', put('peek', '1'), does('worked', 'Cleo'), is(1, { state: 'DONE', result: 'RUNNING by Cleo, attempt 1, until 2027-01-11T08:00:30Z' }))),
        both('Two porters, one job', u => { order(u, 'echo', 'hello') }, [['Ada', u => u.http('POST', '/judge/next?porter=Ada')], ['Ben', u => u.http('POST', '/judge/next?porter=Ben')]],
          (_, u) => (seen(u).length === 1 ? null : `The job was done ${seen(u).length === 2 ? 'twice' : `${seen(u).length} times`}.`)),
        telling('Each one takes a second. After a good two seconds, all three are done, so they were done at the same time.', set({ 'carousel.porters': '3', 'carousel.every': '1s' }, judged('Three porters work at the same time', put('nap', 'a'), put('nap', 'b'), put('nap', 'c'), ['WAIT 2.6s'], ['GET /judge/runs', { that: ({ body }) => (body.length === 3 ? null : `It should have done a, b and c by now, but it did ${body.join(', ') || 'nothing'}`) }], many(3)))),
      ),
      ...careful(
        both('Whoever was too late takes the next one', u => { order(u, 'echo', 'one'); order(u, 'echo', 'two') }, [['Ada', u => u.http('POST', '/judge/next?porter=Ada')], ['Ben', u => u.http('POST', '/judge/next?porter=Ben')]],
          (_, u) => ([...seen(u)].sort().join() === 'one,two' ? null : `Both have worked once, so both jobs should be done. But what was done is: ${seen(u).join(', ') || 'nothing'}.`)),
        judged('What’s done is over', put('echo', 'one'), put('echo', 'two'), does(), is(1, { state: 'DONE', heldUntil: null, attempt: 1 }), is(2, { state: 'WAITING', attempt: 0, porter: null }), does('worked', 'Ben'), is(2, { state: 'DONE', porter: 'Ben' }), is(1, { porter: 'Ada' })),
      ),
    ),
    ...step(3,
      ...works(
        judged('After a failure, it waits', put('flaky', '1'), does(), is(1, { state: 'WAITING', attempt: 1, lastError: 'Fog at attempt 1' }), NOTHING, later(10), does(), is(1, { state: 'DONE', attempt: 2, result: 'clear at attempt 2' })),
        judged('Each pause is twice as long', pauses(1, 5, 10), pauses(2, 10, 20), pauses(3, 20, 40)),
        judged('Not before eight', put('echo', 'hello', { in: 3600 }), NOTHING, later(3599), NOTHING, later(1), does(), runs('hello')),
      ),
      ...careful(
        judged('Never longer than a minute', pauses(4, 30, 60), pauses(12, 30, 60), pauses(32, 30, 60), pauses(64, 30, 60)),
        judged('Not everybody comes back in the same second', ['GET /judge/pauses/3?times=50', { that: ({ body }) => (new Set(body).size > 20 && Math.min(...body) < 27 && Math.max(...body) > 33 ? null : `The pauses should be spread between 20 and 40 s, but the shortest of 50 was ${Math.min(...body)} s, and the longest ${Math.max(...body)} s`) }]),
        judged('The others go on meanwhile', put('flaky', '1', { priority: 9 }), put('echo', 'one'), does(), does(), NOTHING, is(1, { state: 'WAITING' }), is(2, { state: 'DONE' })),
        telling('One handler throws an exception without a message, and one has a message of 2,000 letters. In the column, there’s room for 500.', judged('Some say nothing, and some never stop', put('broken', 'silent'), put('broken', 'talkative'), does(), does(), is(1, { state: 'WAITING', lastError: /./ }), is(2, { state: 'WAITING', lastError: /^Why\? Why\? / }))),
        judged('In the end, there’s nothing left of the error', put('flaky', '2'), does(), later(10), does(), is(1, { attempt: 2, lastError: 'Fog at attempt 2' }), later(20), does(), is(1, { state: 'DONE', attempt: 3, lastError: null })),
      ),
    ),
    ...step(4,
      ...works(
        judged('After the third time, it’s enough', put('broken', 'today'), does(), later(60), does(), is(1, { state: 'WAITING', attempt: 2 }), later(60), does(), is(1, { state: 'LOST', attempt: 3, lastError: 'Not today' }), later(9999), NOTHING),
        judged('Back on the belt, with all its chances', put('broken', 'today'), does(), later(60), does(), later(60), does(), back(1), is(1, { state: 'WAITING', attempt: 0 }), does(), is(1, { state: 'WAITING', attempt: 1 }), runs('attempt 1', 'attempt 2', 'attempt 3', 'attempt 1')),
        judged('Hopeless is hopeless at once', put('broken', 'hopeless'), does(), is(1, { state: 'LOST', attempt: 1, lastError: 'No address' }), later(9999), NOTHING),
      ),
      ...careful(
        judged('Only what’s lost can be put back', put('echo', 'one'), back(1, 409), does(), back(1, 409), is(1, { state: 'DONE' }), back(77, 409), put('broken', 'today'), does(), back(2, 409), is(2, { state: 'WAITING', attempt: 1 }), NOTHING),
        judged('It can be lost a second time', put('broken', 'hopeless'), does(), back(1), does(), is(1, { state: 'LOST', attempt: 1 }), back(1), back(1, 409)),
        judged('One bad job doesn’t stop the belt', put('broken', 'hopeless', { priority: 9 }), put('broken', 'today', { priority: 8 }), put('echo', 'one'), does(), does(), does(), NOTHING, is(3, { state: 'DONE' })),
      ),
    ),
    ...step(5,
      ...works(
        telling('The handler throws an `Error`, so nobody writes anything down. The porter had the job for 30 seconds.', judged('Whoever falls over loses the job', put('broken', 'down'), does('fell over'), is(1, { state: 'RUNNING', attempt: 1 }), NOTHING, rescues(0), later(31), rescues(1), is(1, { state: 'WAITING', attempt: 1, lastError: /./ }), rescues(0), NOTHING, later(10), does('fell over', 'Ben'), is(1, { state: 'RUNNING', attempt: 2, porter: 'Ben' }))),
        telling('80 seconds of work, but a sign every ten.', judged('Whoever gives a sign keeps it', put('marathon', '80'), does(), is(1, { state: 'DONE', result: 'after 80 s, taken away 0 times' }))),
        telling('Ada was gone for 100 seconds. Meanwhile, Ben got the job and did it. Now Ada is back, and wants to say what came out.', judged('A ghost changes nothing any more', put('ghost', 'finishes'), does(), is(1, { state: 'DONE', attempt: 2, porter: 'Ben', result: 'by the second one' }), NOTHING)),
      ),
      ...careful(
        judged('The job that knocks everybody over', put('broken', 'down', { priority: 9 }), put('echo', 'one'), does('fell over'), later(31), rescues(1), later(60), does('fell over'), later(31), rescues(1), later(60), does('fell over'), later(31), rescues(1), is(1, { state: 'LOST', attempt: 3 }), later(60), does(), NOTHING, runs('attempt 1', 'attempt 2', 'attempt 3', 'one')),
        judged('A ghost that fails breaks nothing', put('ghost', 'fails'), does(), is(1, { state: 'DONE', attempt: 2, porter: 'Ben', result: 'by the second one', lastError: null }), later(60), NOTHING),
        telling('It asks `stillHere()`, and the job is Ben’s by now. So it gets a `TooLate`, and nothing after that may happen.', judged('A ghost is told to stop', put('ghost', 'signs'), does(), runs(), is(1, { state: 'DONE', porter: 'Ben', result: 'by the second one' }))),
        telling('This time, Ben is still in the middle of it when Ada comes back.', judged('A ghost that comes too early', put('ghost', 'too early'), does(), is(1, { state: 'RUNNING', attempt: 2, porter: 'Ben', result: null }))),
        judged('Too slow, but nobody has noticed', put('slow', '40'), does(), is(1, { state: 'DONE', result: 'after 40 s' }), rescues(0)),
        telling('Two copies of the app look for lost porters at the same time.', both('Rescued twice is once too often', u => { order(u, 'broken', 'down'); u.http('POST', '/judge/next'); u.http('POST', '/judge/clock/31') }, [['one copy', u => u.http('POST', '/judge/rescue')], ['the other', u => u.http('POST', '/judge/rescue')]],
          (replies, u) => { const n = replies.reduce((sum, r) => sum + r.body, 0); const { state, attempt } = jobOf(u, 1); return n !== 1 ? `Together, they should have rescued 1 job, but they say ${n}.` : state === 'WAITING' && attempt === 1 ? null : `The job should be WAITING after attempt 1, but it’s ${state} after attempt ${attempt}.` })),
      ),
    ),
    ...step(6,
      ...works(
        judged('The same key is the same job', gets(1, 'echo', 'bill 7', { key: 'bill 7' }), gets(1, 'echo', 'bill 7', { key: 'bill 7' }), gets(2, 'echo', 'bill 8', { key: 'bill 8' }), does(), does(), NOTHING, runs('bill 7', 'bill 8')),
        telling('The order puts a job on the belt. Then the card is refused, and everything is rolled back.', judged('No order, no job', ['POST /judge/order/shoes?fails=true', { body: 'The card was refused' }], many(0), ['GET /judge/heard', { body: [] }], ['POST /judge/order/shoes', { body: 'ordered' }], many(1), does(), runs('shoes'))),
        telling('The next round is in an hour. But with a `JobPut`, the shift hears of it at once.', set({ 'carousel.porters': '1' }, judged('Nobody waits for the next round', put('echo', 'hello'), ['WAIT 0.4s'], is(1, { state: 'DONE', result: 'echo hello' })))),
      ),
      ...careful(
        judged('Also when it’s done long ago', put('echo', 'one', { key: 'k' }), does(), later(99999), gets(1, 'echo', 'one', { key: 'k' }), NOTHING, many(1)),
        judged('Without a key, each is a job of its own', gets(1, 'echo', 'one'), gets(2, 'echo', 'one'), gets(3, 'echo', 'one'), does(), does(), does(), runs('one', 'one', 'one')),
        both('Pressed twice in the same moment', () => {}, [['one click', u => order(u, 'echo', 'bill', { key: 'bill' })], ['the other', u => order(u, 'echo', 'bill', { key: 'bill' })]],
          (replies, u) => { const n = u.http('GET', '/judge/jobs').body; return n !== 1 ? `There should be 1 job, but there are ${n}.` : replies.every(r => r.status === 202 && r.body.id === replies[0].body.id) ? null : `Both should get a 202 and the same number, but they got ${replies.map(r => `${r.status} ${JSON.stringify(r.body)}`).join(' and ')}.` }),
        judged('Whoever comes back from the lost property is announced as well', put('broken', 'hopeless'), does(), back(1), ['GET /judge/heard', { body: [1, 1] }]),
      ),
    ),
    ...step(7,
      ...works(
        judged('Every morning at eight', rings('0 8 * * *', '2027-03-03T07:59:00Z', '2027-03-03T08:00Z'), rings('0 8 * * *', '2027-03-03T08:00:00Z', '2027-03-04T08:00Z'), rings('30 17 * * *', '2027-12-31T20:00:00Z', '2028-01-01T17:30Z'), rings('* * * * *', '2027-03-03T07:59:20Z', '2027-03-03T08:00Z')),
        judged('Only on some days', rings('0 8 * * MON-FRI', '2027-03-05T09:00:00Z', '2027-03-08T08:00Z'), rings('0 0 1 * *', '2027-03-05T09:00:00Z', '2027-04-01T00:00Z'), rings('*/15 * * * *', '2027-03-05T09:01:00Z', '2027-03-05T09:15Z'), rings('0 6,18 * * *', '2027-03-05T09:00:00Z', '2027-03-05T18:00Z')),
        judged('When it’s time, there’s a job', plan('sweep', '0 9 * * *'), look, many(0), later(3600), look, many(1), look, many(1), does(), runs('sweep'), later(86400), look, many(2)),
        passes('Your tests agree with a timetable that’s right', cron),
      ),
      ...careful(
        judged('More ways to say it', rings('5/20 * * * *', '2027-03-05T09:26:00Z', '2027-03-05T09:45Z'), rings('0 8-18/5 * * *', '2027-03-05T14:00:00Z', '2027-03-05T18:00Z'), rings('0 8 * * SAT,sun', '2027-03-05T09:00:00Z', '2027-03-06T08:00Z'), rings('0 8 * * 0', '2027-03-05T09:00:00Z', '2027-03-07T08:00Z'), rings('0 8 * * 7', '2027-03-05T09:00:00Z', '2027-03-07T08:00Z'), rings('59 23 31 12 *', '2027-12-31T23:59:00Z', '2028-12-31T23:59Z')),
        judged('Leap years', rings('0 0 29 2 *', '2027-03-01T00:00:00Z', '2028-02-29T00:00Z'), rings('0 0 31 * *', '2027-03-31T12:00:00Z', '2027-05-31T00:00Z'), rings('0 0 29 2 MON', '2027-03-01T00:00:00Z', '2044-02-29T00:00Z')),
        judged('Nonsense is refused', ...['', '0 8 * *', '0 8 * * * *', '60 8 * * *', '0 24 * * *', '0 8 0 * *', '0 8 * 13 *', '0 8 * * FOO', '0 8-7 * * *', '1, 8 * * *', '*/0 * * * *', 'a b c d e', '0 0 30 2 *'].map(never)),
        telling('In London, there’s no half past one on 28 March 2027: after 0:59 comes 2:00.', judged('The night without a half past one', rings('30 1 * * *', '2027-03-27T12:00:00Z', '2027-03-28T02:30+01:00', 'Europe/London'), rings('30 1 * * *', '2027-03-28T01:30:00Z', '2027-03-29T01:30+01:00', 'Europe/London'), rings('0 8 * * *', '2027-03-28T00:10:00Z', '2027-03-28T08:00+01:00', 'Europe/London'))),
        telling('On 31 October 2027, London has two of them. It still rings only once.', judged('The night with two of them', rings('30 1 * * *', '2027-10-30T12:00:00Z', '2027-10-31T01:30+01:00', 'Europe/London'), rings('30 1 * * *', '2027-10-31T00:30:00Z', '2027-11-01T01:30Z', 'Europe/London'), ['GET /judge/cron?text=*/15 * * * *&after=2027-10-31T01:10:00Z&zone=Europe/London'.replaceAll('* ', '*%20').replace('text=*/15', 'text=*/15'), { that: ({ body }) => (Date.parse(body) > Date.parse('2027-10-31T01:10:00Z') ? null : `At ten past one, the second time, every 15 minutes should ring later than that, but it rings at ${body}`) }])),
        judged('Three days off, and only one job', plan('sweep', '0 9 * * *'), later(3 * 86400 + 7200), look, look, many(1), later(82800), look, many(2)),
        telling('Somebody has written a type into the table that nobody knows.', judged('One broken line doesn’t stop the others', ['POST /judge/smuggle', { send: { name: 'a riddle', cron: '0 9 * * *', zone: 'UTC', type: 'riddle', payload: '?' } }], ['POST /judge/smuggle', { send: { name: 'nonsense', cron: 'soon', zone: 'UTC', type: 'echo', payload: 'nonsense' } }], plan('sweep', '30 8 * * *'), later(1800), look, does(), ['GET /judge/runs', { that: ({ body }) => (body.includes('sweep') || body.includes('nonsense') ? null : `sweep should have been done, but it did ${body.join(', ') || 'nothing'}`) }], look, ['POST /judge/next', {}], ['GET /judge/runs', { that: ({ body }) => (body.filter(r => r === 'sweep').length === 1 ? null : `sweep should have been done once, but it did ${body.join(', ') || 'nothing'}`) }])),
        both('Two copies of the app, one morning', u => { u.http('POST', '/repeats', { body: { name: 'sweep', cron: '0 9 * * *', zone: 'UTC', type: 'echo', payload: 'sweep' } }); u.http('POST', '/judge/clock/3600') }, [['one copy', u => u.http('POST', '/judge/look')], ['the other', u => u.http('POST', '/judge/look')]],
          (replies, u) => { const n = u.http('GET', '/judge/jobs').body; const broken = replies.find(r => r.status !== 200); return n !== 1 ? `There should be 1 job, but there are ${n}.` : broken ? `One of the copies ended with a ${broken.status}: ${JSON.stringify(broken.body)}` : null }),
        passes('Your own timetable passes your tests', { only: cron.only }),
        notices('They notice if it rings again in the same minute', ['.truncatedTo(ChronoUnit.MINUTES).plusMinutes(1)', '.truncatedTo(ChronoUnit.MINUTES)'], ['.isAfter(after))', '.isBefore(after) == false)']),
        notices('They notice if it rings at the weekend too', [' || !weekdays.contains(day.getDayOfWeek().getValue())', '']),
        notices('They notice if every 15 minutes is every minute', ['n += step', 'n++']),
        notices('They notice if the last day of a range is missing', ['number(ends[1], first, last) :', 'number(ends[1], first, last) - 1 :']),
      ),
    ),
    ...step(8,
      ...works(
        judged('It waits until the other one is done', put('echo', 'one'), put('join', '', { after: [1] }), is(2, { state: 'BLOCKED' }), does(), is(2, { state: 'WAITING' }), does(), is(2, { state: 'DONE', result: 'echo one' })),
        judged('All at once, and then the gate', put('echo', 'a'), put('echo', 'b'), put('echo', 'c'), put('join', '', { after: [1, 2, 3], priority: 9 }), does(), does(), is(4, { state: 'BLOCKED' }), does(), does(), is(4, { state: 'DONE', result: 'echo a + echo b + echo c' }), NOTHING),
        telling('Each suitcase is scanned and loaded. In the end, the gate hears about it. That’s how the airport works.', { ...asks('A whole flight', ['POST /flights/LF12?suitcases=2', { status: 202, body: { gate: 5 } }], ['WAIT 5.5s'], is(5, { state: 'DONE', result: 'LF12 may go, with LF12-1, LF12-2 on board' })), settings: { 'carousel.porters': '3' } }),
      ),
      ...careful(
        judged('Everything has been done long ago', put('echo', 'one'), does(), put('join', '', { after: [1] }), is(2, { state: 'WAITING' }), does(), is(2, { result: 'echo one' })),
        judged('Nobody waits for a job that doesn’t exist', put('echo', 'one'), ['POST /jobs', { send: { type: 'join', payload: '', after: [1, 77] }, status: 400 }], many(1)),
        judged('What’s lost holds up what comes after it', put('broken', 'hopeless'), put('echo', 'after', { after: [1] }), does(), is(1, { state: 'LOST' }), is(2, { state: 'BLOCKED' }), NOTHING, releases(0)),
        judged('A long row', put('echo', 'a'), put('echo', 'b', { after: [1] }), put('echo', 'c', { after: [2] }), put('join', '', { after: [1, 3] }), does(), is(3, { state: 'BLOCKED' }), does(), does(), does(), NOTHING, is(4, { state: 'DONE', result: 'echo a + echo c' })),
        judged('Not before its time, and only then', put('echo', 'one'), put('echo', 'two', { after: [1], in: 60 }), does(), is(2, { state: 'WAITING' }), NOTHING, later(60), does(), runs('one', 'two')),
        telling('While somebody puts a job on the belt that waits for the first one, a porter finishes the first one.', both('Done, just as somebody begins to wait for it', u => { order(u, 'echo', 'one') }, [['Ada', u => u.http('POST', '/judge/next?porter=Ada')], ['a visitor', u => order(u, 'join', '', { after: [1] })]],
          (_, u) => { u.http('POST', '/judge/release'); const { state } = jobOf(u, 2); return state === 'BLOCKED' ? 'The second job waits for ever. After the next `release`, it should be free.' : null })),
      ),
    ),
    ...tidy(
      ['No transaction around the work', (_, files) => !/@Transactional[^;{}]*\b(next|work)\s*\(/.test(files['Porters.java'] ?? ''), 'A job can take minutes. With `@Transactional` above it, it would hold a connection to the database all this time, and if the app dies, even the name on the job would be gone. Let each update in `Jobs` have a short one of its own.'],
      ['Only the watch knows the time', (_, files) => Object.entries(files).every(([name, code]) => ['Watch.java', 'Judge.java', 'CronTest.java'].includes(name) || !/System\s*\.\s*(currentTimeMillis|nanoTime)|(Instant|LocalDateTime|ZonedDateTime)\s*\.\s*now/.test(code)), 'If a class looks at another clock, nobody can test what happens in an hour. Ask `watch.now()`.'],
      ['A job is changed in one place', (_, files) => ['Belt.java', 'Porters.java', 'Timetable.java'].every(name => !/@(Query|Modifying)\b/.test(files[name] ?? '')) && !/\bset(State|Ticket|Attempt|HeldUntil)\s*\(/.test(files['Porters.java'] ?? ''), 'A setter and a `save` overwrite whatever somebody else has changed in the meantime. All changes are updates in `Jobs`, and each says what it expects to find.'],
      ['Whatever goes wrong is written down', (_, files) => !/catch\s*\([^)]*\)\s*\{\s*\}/.test(Object.entries(files).filter(([name]) => /^(Belt|Porters|Timetable|Backoff)/.test(name)).map(([, code]) => code).join('\n')), 'There’s a `catch` that says nothing at all. When suitcases are missing at night, somebody will want to know why.'],
      ['The names of the tests say what they’re about', (_, files) => !/void\s+test\d*\s*\(/.test(files['CronTest.java'] ?? ''), 'When `test3` is red, nobody knows what’s broken. `notAtTheWeekend` tells you before you’ve looked.'],
    ),
  ],
  hints: [
    'Is a check red that belongs to an earlier step? Begin with that one. In this project, each step stands on the shoulders of the last. In the open app, the tables show you each row of `JOB`: which state does it have, and which one did you expect?',
    'If two porters do the same job, look at how you decide who gets it. An `if` in Java is no protection: between your question and your answer, somebody else has asked as well. Only the `where` of the update decides, and the number that it gives back.',
    'If a ghost still breaks something, go through all updates in `Jobs` that say how it went: done, once more, lost, still here. Each of them needs `and j.state = RUNNING and j.ticket = :ticket`. And `failed` has to work with the job as the porter took it, not with one that was just read again.',
  ],
  takeaway: 'You’ve built the machine room of almost every big website. It does each job at least once, it survives porters who fall over, ghosts who come back, fog, bananas and restarts, and it knows what time it is, even in the two nights when nobody else does. And you’ve used the whole module: work in the background, pools, events after the transaction, pauses between tries, and a timetable for several copies.',
  ideas: [
    '**Clean up at night.** Every job stays in the table for ever, and after a year, there are ten million of them. Write a handler `tidy` that deletes everything that’s been done for a week, a thousand rows at a time. Start it with your own timetable. Your queue then looks after itself.',
    '**Not more than two at the customs.** Some work must not be done by everybody at once: the customs office only has two counters. Give each type a limit, and let `take` skip the types that are full. With two copies of the app, counting in memory isn’t enough. How many are `RUNNING` in the table?',
    '**How far is it?** “42 of 300 suitcases”, live on the page. `work.stillHere(0.14)` could write down how far it is, as it speaks to the database anyway. Then show it on the belt as a bar on the suitcase, and nobody asks any more whether it’s still going.',
  ],
  interview: [
    ['Why a queue in the database, and not simply `@Async`?', 'What’s in the memory of the app is gone when the app is gone, and that happens with each release. In the table, the job is still there afterwards. And I can put it there in the same transaction as the order: either both exist, or neither.'],
    ['How do you make sure that two workers don’t take the same job?', 'With a conditional update: set it to running where the id is 7 and it’s still waiting. The database lets only one of them through, and the other one gets a 0 and looks for the next. In Postgres, `SELECT … FOR UPDATE SKIP LOCKED` is even better with many workers, because nobody reaches for the same row to begin with.'],
    ['Does your queue run each job exactly once?', 'No, and nobody’s does. At least once. A worker can send the mail and die before it writes that down, and then somebody does it again. So a job has to be written in such a way that a second time does no harm: with a key that the mail service knows, or by looking first whether it’s been done.'],
    ['A worker dies in the middle of a job. What happens?', 'The job is only borrowed, for a limited time. If the worker doesn’t give a sign until then, somebody else gets it. Long jobs extend the time while they work. The time is a trade-off: too short, and slow work is done twice, too long, and it takes ages until somebody notices.'],
    ['And if the worker wasn’t dead, only slow?', 'Then there are two for a moment. Each time that a job is taken, a number goes up, and every update asks for that number. The old one has an old number, so its update changes nothing. That’s called a fencing token.'],
    ['Why do the pauses get longer, and why are they random?', 'If a service is overloaded, a thousand clients that ask again every second keep it on the ground. So I wait twice as long each time. And if all of them failed at the same moment, they’d also come back at the same moment. Random pauses spread them out.'],
    ['A job crashes every worker that touches it. What does your queue do?', 'That’s a poison pill. A rescue counts as an attempt as well, so after the third time, it’s in the lost property, and the belt goes on. If I only counted exceptions, it would knock over one worker after the other for ever.'],
    ['Who looks after the lost ones?', 'A human, and they need to hear about it. So the number of lost jobs is a metric with an alarm. They see the last error, fix the cause, and put the job back. What I’d never do is delete them automatically: each one is a promise to somebody.'],
    ['Three copies of your app all have the timetable. Why is there only one report in the morning?', 'All three try to put the job on the belt, but with the same key: the name and the planned time. The column is unique, so there’s one job, and the other two are told that it’s there already. No leader, no lock, and it still works if one of them dies.'],
    ['When would you take something ready-made instead?', 'For most teams: at once. With Java, I’d look at JobRunr, db-scheduler or Quartz. And if it’s hundreds of thousands of jobs per minute, or many teams want to hear the same thing, I’d take a message broker. But I know now what questions to ask of it: what happens if a worker dies, what’s done twice, and where are the lost ones?'],
  ],
  readme: NOTES,
  home: HOME,
}
