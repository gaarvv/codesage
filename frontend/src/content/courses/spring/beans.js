// Module 4, the second half: what Spring does with your classes, from the first object to the last.
import { asks, gives } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'

const show = v => JSON.stringify(v)
/** Stops the app in peace, and looks at what it wrote. */
const stopped = (name, calls, look) => ({
  name,
  hereOnly: true,
  run: async t => {
    if (calls.length) await asks(name, ...calls).run(t)
    t.logs.splice(0)
    t.stop()
    const complaint = look(t.logs.filter(l => l.level !== 'hint').map(l => l.text))
    if (complaint) throw new Error(complaint)
  },
})

export const lessons = {
  'spring-lifecycle': {
    mode: 'write',
    story: 'Every page of the city guide shows how often it was read. Each night the server gets an update and starts again, and each morning all the numbers are back at zero.',
    learn: [
      'Spring makes a bean in two moves. First it calls the constructor with everything the bean needs. Then it calls the method with `@PostConstruct`, once. That’s the place to load something or to warm up.',
      'If that method throws, the app doesn’t start. Good: better no app than one that’s wrong from the first minute.',
      '`@PreDestroy` stands above the method that runs when the app is stopped. The last bean that was made goes first, so everything it needs is still there.',
      'Nobody guarantees that last call. When the power fails, there’s no goodbye. So counts of readers may wait in memory, and money never.',
    ],
    used: 'A connection pool opens its lines to the database when the app starts. A mail queue sends what’s left before the server goes down. Kubernetes gives every app 30 seconds for exactly that.',
    example: `@Component
class Oven {
  private int heat = 20;

  @PostConstruct
  void warmUp() {
    heat = 220;
    System.out.println("The oven is hot");
  }

  @PreDestroy
  void coolDown() {
    System.out.println("The oven is off");
  }

  String bake(String cake) {
    return cake + " at " + heat + " degrees";
  }
}

@RestController
class Bakery {
  private final Oven oven;

  Bakery(Oven oven) {
    this.oven = oven;
  }

  @GetMapping("/bake")
  String bake() {
    return oven.bake("Bread");
  }
}

// GET /bake`,
    visual: travel(['Spring', 'Oven', 'Bakery', 'a visitor'],
      [[2, 3], 1, 'heat 20', 'The app starts. Spring makes an `Oven`, and it’s cold.'],
      [[5, 6, 7], 1, 'heat 220', 'The object is ready, so Spring calls the method with `@PostConstruct`. Nobody else has to.'],
      [24, 2, 'a hot oven', 'Only now does anyone else get it. Nobody ever sees a cold oven.', { tone: 'good' }],
      [[29, 30], 3, 'Bread at 220 degrees', 'All day long, it’s the same oven for everybody.', { tone: 'good' }],
      [[11, 12, 13], 1, 'heat off', 'Somebody stops the app. The bakery goes first, then the oven tidies up.'],
    ),
    task: 'Finish `Readers`. When the app starts, load yesterday’s numbers with `archive.load()`. When it stops, save today’s with `archive.save(counts)`. In between, only count: the archive is slow.',
    starter: `@Component
class Readers {
  private final Archive archive;
  private final Map<String, Integer> counts = new TreeMap<>();

  Readers(Archive archive) {
    this.archive = archive;
  }

  int read(String page) {
    return counts.merge(page, 1, Integer::sum);
  }
}
`,
    solution: `@Component
class Readers {
  private final Archive archive;
  private final Map<String, Integer> counts = new TreeMap<>();

  Readers(Archive archive) {
    this.archive = archive;
  }

  @PostConstruct
  void load() {
    counts.putAll(archive.load());
  }

  @PreDestroy
  void save() {
    archive.save(counts);
  }

  int read(String page) {
    return counts.merge(page, 1, Integer::sum);
  }
}
`,
    given: [
      file('Archive.java', `/** The slow place where numbers survive the night. */
@Component
class Archive {
  private final Map<String, Integer> saved = new TreeMap<>(Map.of("castle", 41, "harbour", 7));
  private int visits;

  Map<String, Integer> load() {
    visits++;
    return new TreeMap<>(saved);
  }

  void save(Map<String, Integer> counts) {
    visits++;
    saved.clear();
    saved.putAll(counts);
    System.out.println("Saved " + saved);
  }

  int visits() {
    return visits;
  }
}
`),
      file('Guide.java', `@RestController
class Guide {
  private final Readers readers;
  private final Archive archive;

  Guide(Readers readers, Archive archive) {
    this.readers = readers;
    this.archive = archive;
  }

  @GetMapping("/pages/{page}")
  Map<String, Object> page(@PathVariable String page) {
    return Map.of("page", page, "readers", readers.read(page));
  }

  @GetMapping("/archive/visits")
  int visits() {
    return archive.visits();
  }
}
`),
    ],
    tests: [
      asks('Yesterday’s readers still count', ['GET /pages/castle', { body: { page: 'castle', readers: 42 } }], ['GET /pages/castle', { body: { page: 'castle', readers: 43 } }]),
      asks('A new page begins with 1', ['GET /pages/market', { body: { page: 'market', readers: 1 } }]),
      asks('Between start and stop, the archive is left alone', ['GET /pages/castle', {}], ['GET /pages/harbour', {}], ['GET /pages/castle', {}], ['GET /archive/visits', { body: 1 }]),
      stopped('When the app stops, everything is saved', [['GET /pages/castle', {}], ['GET /pages/market', {}]], logs => (logs.includes('Saved {castle=42, harbour=7, market=1}') ? null : `When the app stops, the archive should say “Saved {castle=42, harbour=7, market=1}”, but ${logs.length ? `it said ${logs.map(show).join(' and ')}` : 'it said nothing'}.`)),
    ],
    hints: ['You need two more methods. Each takes nothing and returns nothing, and Spring calls them by the label above them.', 'The first is `@PostConstruct void load() { … }`. It puts everything the archive knows into the map: `counts.putAll(…)`.', 'The second is `@PreDestroy void save() { archive.save(counts); }`.'],
    takeaway: 'Work that has to happen once belongs at the start, and whatever only lives in memory gets a last chance at the end. In between, stay quick.',
  },

  'spring-scope': {
    mode: 'write',
    story: 'The castle has an audio guide. Alone, it works beautifully. With two visitors it goes mad: Ada stands in the kitchen, presses “next”, and it tells her about the tower, because Bo has just been there.',
    learn: [
      'Spring makes **one** object of each of your beans, and gives the same one to everybody. That’s called a **singleton**.',
      'So a field in a bean is shared by all visitors at once. What belongs to one visitor must never live there. This is the bug that no one sees until a second person logs in.',
      '`@Scope("prototype")` changes that: Spring makes a new object each time somebody asks for one.',
      'But a constructor asks only once, when the app starts. To ask again and again, take an `ObjectProvider<Tour>`, and call `getObject()` whenever you need a new one.',
    ],
    used: 'This bug has shown people the bank accounts of strangers, more than once and at big companies. Whoever reviews your code will look at the fields of your services first.',
    example: `@Component
@Scope("prototype")
class Basket {
  private final List<String> items = new ArrayList<>();

  int add(String item) {
    items.add(item);
    return items.size();
  }
}

@RestController
class Shop {
  private final Basket shared;
  private final ObjectProvider<Basket> baskets;

  Shop(Basket shared, ObjectProvider<Basket> baskets) {
    this.shared = shared;
    this.baskets = baskets;
  }

  @GetMapping("/shared")
  int shared() {
    return shared.add("apple");
  }

  @GetMapping("/own")
  int own() {
    return baskets.getObject().add("apple");
  }
}

// GET /shared
// GET /shared
// GET /own
// GET /own`,
    visual: travel(['Ada', 'Shop', 'Bo'],
      [[16, 17], 1, 'one Basket', 'The app starts. The constructor runs once, so `shared` is one basket, for good.'],
      [[21, 22, 23], 0, '1 apple', 'Ada puts an apple into it.'],
      [[21, 22, 23], 2, '2 apples', 'Bo puts in his first, and there are two. He’s in Ada’s basket!', { tone: 'bad' }],
      [[26, 27, 28], 0, '1 apple', 'Now the other way: `getObject()` makes a new basket for Ada.'],
      [[26, 27, 28], 2, '1 apple', 'Bo asks, and gets one of his own.', { tone: 'good' }],
    ),
    task: 'Give every visitor a tour of their own. `start()` makes a new `Tour`, keeps it under the next number, and returns that number. `next(visitor)` goes on with the tour of that visitor.',
    starter: `@Component
class Tour {
  private final Rooms rooms;
  private int stop = 0;

  Tour(Rooms rooms) {
    this.rooms = rooms;
  }

  String next() {
    return rooms.name(stop++);
  }
}

@Service
class Guides {
  private final Tour tour;
  private int visitors = 0;

  Guides(Tour tour) {
    this.tour = tour;
  }

  int start() {
    return ++visitors;
  }

  String next(int visitor) {
    return tour.next();
  }
}
`,
    solution: `@Component
@Scope("prototype")
class Tour {
  private final Rooms rooms;
  private int stop = 0;

  Tour(Rooms rooms) {
    this.rooms = rooms;
  }

  String next() {
    return rooms.name(stop++);
  }
}

@Service
class Guides {
  private final ObjectProvider<Tour> tours;
  private final Map<Integer, Tour> walking = new HashMap<>();
  private int visitors = 0;

  Guides(ObjectProvider<Tour> tours) {
    this.tours = tours;
  }

  int start() {
    visitors++;
    walking.put(visitors, tours.getObject());
    return visitors;
  }

  String next(int visitor) {
    return walking.get(visitor).next();
  }
}
`,
    given: [
      file('Rooms.java', `@Component
class Rooms {
  private final List<String> names = List.of("Gate", "Kitchen", "Hall", "Tower");

  /** After the last room, the walk begins again. */
  String name(int stop) {
    return names.get(stop % names.size());
  }
}
`),
      file('Castle.java', `@RestController
class Castle {
  private final Guides guides;

  Castle(Guides guides) {
    this.guides = guides;
  }

  @PostMapping("/visitors")
  int start() {
    return guides.start();
  }

  @PostMapping("/visitors/{visitor}/next")
  String next(@PathVariable int visitor) {
    return guides.next(visitor);
  }
}
`),
    ],
    tests: [
      asks('One visitor walks through the castle', ['POST /visitors', { body: 1 }], ['POST /visitors/1/next', { body: 'Gate' }], ['POST /visitors/1/next', { body: 'Kitchen' }], ['POST /visitors/1/next', { body: 'Hall' }]),
      asks('A second visitor begins at the gate', ['POST /visitors', { body: 1 }], ['POST /visitors/1/next', { body: 'Gate' }], ['POST /visitors/1/next', { body: 'Kitchen' }], ['POST /visitors', { body: 2 }], ['POST /visitors/2/next', { body: 'Gate' }]),
      asks('Neither moves the other', ['POST /visitors', { body: 1 }], ['POST /visitors', { body: 2 }], ['POST /visitors/1/next', { body: 'Gate' }], ['POST /visitors/2/next', { body: 'Gate' }], ['POST /visitors/2/next', { body: 'Kitchen' }], ['POST /visitors/1/next', { body: 'Kitchen' }]),
    ],
    hints: ['`Tour` needs `@Scope("prototype")` below its `@Component`. That alone isn’t enough: `Guides` still asks only once.', 'Let the constructor of `Guides` take an `ObjectProvider<Tour> tours`. A `Map<Integer, Tour>` remembers which tour belongs to whom.', 'In `start()`: `visitors++; walking.put(visitors, tours.getObject());`. In `next`: `walking.get(visitor).next()`.'],
    takeaway: 'A bean is shared by everyone. Keep in it what it needs for its work, and never what belongs to one person.',
  },

  'spring-labels': {
    mode: 'write',
    story: 'The theatre writes every booking into a log. Then somebody from security reads that log, and turns pale: every card number is in there.',
    learn: [
      'An **annotation** is only a label. It does nothing by itself. You make one with `@interface Secret {}`, and it works because somebody **looks for it**.',
      'Java can look at its own objects while it runs: `thing.getClass()` tells you the class, and `getRecordComponents()` the parts of a record. That’s called **reflection**.',
      'Each part has a name. `part.isAnnotationPresent(Secret.class)` asks for a label, and `part.getAccessor().invoke(thing)` reads the value.',
      'Java forgets labels when it compiles, unless you say `@Retention(RetentionPolicy.RUNTIME)`. Without that line your label is there, and no one can see it.',
    ],
    used: 'That’s the whole secret of `@Service`, `@GetMapping`, `@Test` and `@Id`. Spring finds your classes this way, and Jackson turns any record into JSON without ever having seen it before.',
    example: `@Retention(RetentionPolicy.RUNTIME)
@interface Rides {
  int value();
}

@Rides(3)
class FamilyTicket {}

class Postcard {}

@RestController
class Gate {

  static String look(Object thing) {
    Class<?> type = thing.getClass();
    Rides label = type.getAnnotation(Rides.class);
    if (label == null) {
      return type.getSimpleName() + " can’t come in";
    }
    return type.getSimpleName() + " is good for " + label.value();
  }

  @GetMapping("/gate")
  List<String> gate() {
    return List.of(look(new FamilyTicket()), look(new Postcard()));
  }
}

// GET /gate`,
    visual: travel(['the thing', 'its class', 'the label'],
      [[13, 14], 0, 'an Object', 'The gate gets any object, and has no idea what it is.'],
      [15, 1, 'FamilyTicket', 'So it asks the object for its class.'],
      [[6, 7, 16], 2, '@Rides(3)', 'Is there a label called `Rides` on that class? Yes, with a 3 in it.', { tone: 'good' }],
      [[9, 16], 2, 'null', 'A postcard has no such label, so the answer is `null`.'],
      [[17, 18], 0, 'can’t come in', 'And that’s how a gate can check things that didn’t exist when it was written.', { tone: 'good' }],
    ),
    task: 'Write `print` for any record. It gives each part as `name=value`, with a comma and a space in between. If a part has the label `@Secret`, it gives `***` instead of the value.',
    starter: `@interface Secret {}

@Component
class Printer {

  String print(Object thing) {
    return thing.toString();
  }
}
`,
    solution: `@Retention(RetentionPolicy.RUNTIME)
@interface Secret {}

@Component
class Printer {

  String print(Object thing) {
    List<String> parts = new ArrayList<>();
    for (RecordComponent part : thing.getClass().getRecordComponents()) {
      parts.add(part.getName() + "=" + value(part, thing));
    }
    return String.join(", ", parts);
  }

  private Object value(RecordComponent part, Object thing) {
    if (part.isAnnotationPresent(Secret.class)) {
      return "***";
    }
    try {
      return part.getAccessor().invoke(thing);
    } catch (ReflectiveOperationException e) {
      throw new IllegalStateException("Can’t read " + part.getName(), e);
    }
  }
}
`,
    given: [
      file('Records.java', `record Booking(String name, int seats, @Secret String card) {}

record Login(String user, @Secret String password, boolean remember) {}

record Show(String title) {}
`),
      file('Theatre.java', `@RestController
class Theatre {
  private final Printer printer;

  Theatre(Printer printer) {
    this.printer = printer;
  }

  @GetMapping("/log/booking")
  String booking(@RequestParam int seats) {
    return printer.print(new Booking("Ada", seats, "4000 1234 5678 9010"));
  }

  @GetMapping("/log/login")
  String login() {
    return printer.print(new Login("bo", "sesame", true));
  }

  @GetMapping("/log/show")
  String show() {
    return printer.print(new Show("The Storm"));
  }
}
`),
    ],
    tests: [
      gives('A record with one part', 'GET /log/show', 'title=The Storm'),
      gives('The card number stays secret', 'GET /log/booking?seats=2', 'name=Ada, seats=2, card=***'),
      gives('So does the password, wherever it stands', 'GET /log/login', 'user=bo, password=***, remember=true'),
    ],
    rules: [{ test: /isAnnotationPresent|getAnnotation/, message: 'The answers are right. Now let the label decide what’s secret, so that it works for records that nobody has written yet.' }],
    hints: ['Go through `thing.getClass().getRecordComponents()` with a `for` loop, collect a text for each part, and put them together with `String.join(", ", parts)`.', 'If you see the card number although you ask for the label, Java has forgotten it. `@Secret` itself needs `@Retention(RetentionPolicy.RUNTIME)` above it.', '`part.getAccessor().invoke(thing)` can fail, and Java wants you to say what happens then: `try { … } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }`.'],
    takeaway: 'No magic: somebody reads the labels. In the project of this module, that somebody will be you.',
  },

  'spring-aspect': {
    mode: 'write',
    story: 'The weather service of the harbour is moody. Ask once, and it fails. Ask again, and it works. Forty methods call it, and nobody wants to write the same loop forty times.',
    learn: [
      'Spring can put a **stand-in** in front of a bean. It looks the same from outside, and it gets every call first. That’s called a **proxy**.',
      'A class with `@Aspect` says what the stand-in does. `@Around("@annotation(Timed)")` means: around every method that has the label `@Timed`.',
      '`call.proceed()` runs the real method. You decide what happens before it and after it, and even whether it runs at all. Give back what it gave.',
      'The stand-in only sees calls that come from **outside**. When a bean calls its own method, it goes straight to it, and nothing happens around it.',
    ],
    used: '`@Transactional`, `@Cacheable`, `@Async` and `@PreAuthorize` are all stand-ins. If one of them “does nothing”, a bean is calling itself. You’ll save somebody a whole day with that sentence.',
    example: `@Retention(RetentionPolicy.RUNTIME)
@interface Logged {}

@Aspect
@Component
class Diary {

  @Around("@annotation(Logged)")
  Object write(ProceedingJoinPoint call) throws Throwable {
    System.out.println("Before " + call.getSignature().getName());
    Object result = call.proceed();
    System.out.println("It gave " + result);
    return result;
  }
}

@Service
class Kitchen {

  @Logged
  String bake(String cake) {
    return cake + " is ready";
  }
}

@RestController
class Counter {
  private final Kitchen kitchen;

  Counter(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @GetMapping("/order")
  String order() {
    return kitchen.bake("Carrot cake");
  }
}

// GET /order`,
    visual: travel(['Counter', 'stand-in', 'Diary', 'Kitchen'],
      [[30, 31], 0, 'a Kitchen', 'The counter asked for a `Kitchen`. What it got only looks like one.'],
      [36, 1, 'bake("Carrot cake")', 'It calls `bake`, and the stand-in gets the call.'],
      [[8, 9, 10], 2, 'Before bake', '`bake` has the label `@Logged`, so the diary is asked first.'],
      [[11, 21, 22], 3, 'Carrot cake is ready', '`proceed()` runs the real method.'],
      [[12, 13], 2, 'It gave …', 'The diary sees the result, and gives it back.'],
      [36, 0, 'Carrot cake is ready', 'The counter never noticed. And the kitchen knows nothing of any diary.', { tone: 'good' }],
    ),
    task: 'Write the aspect behind `@Retry(3)`: it tries the method up to three times. If a try throws a `RuntimeException`, it tries again. If the last one fails as well, that exception goes on to the caller.',
    starter: `@Retention(RetentionPolicy.RUNTIME)
@interface Retry {
  int value();
}

@Aspect
@Component
class Retrier {

  @Around("@annotation(retry)")
  Object again(ProceedingJoinPoint call, Retry retry) throws Throwable {
    // retry.value() is the number of tries.
    return call.proceed();
  }
}
`,
    solution: `@Retention(RetentionPolicy.RUNTIME)
@interface Retry {
  int value();
}

@Aspect
@Component
class Retrier {

  @Around("@annotation(retry)")
  Object again(ProceedingJoinPoint call, Retry retry) throws Throwable {
    for (int left = retry.value() - 1; left > 0; left--) {
      try {
        return call.proceed();
      } catch (RuntimeException e) {
        System.out.println(call.getSignature().getName() + " failed, trying again: " + e.getMessage());
      }
    }
    return call.proceed();
  }
}
`,
    given: [
      file('Harbour.java', `/** Fails as often as you tell it to, and then works again. */
@Service
class Harbour {
  private int trouble;
  private int calls;

  void trouble(int times) {
    trouble = times;
    calls = 0;
  }

  int calls() {
    return calls;
  }

  @Retry(3)
  String wind(String place) {
    fail();
    return "Fresh wind at " + place;
  }

  @Retry(2)
  int waves() {
    fail();
    return 4;
  }

  String tide() {
    fail();
    return "low";
  }

  private void fail() {
    calls++;
    if (trouble-- > 0) {
      throw new IllegalStateException("No answer from the buoy");
    }
  }
}
`),
      file('Forecast.java', `@RestController
class Forecast {
  private final Harbour harbour;

  Forecast(Harbour harbour) {
    this.harbour = harbour;
  }

  /** What came back, and how many calls it took. */
  @GetMapping("/{what}")
  Map<String, Object> ask(@PathVariable String what, @RequestParam int trouble) {
    harbour.trouble(trouble);
    Object answer;
    try {
      answer = switch (what) {
        case "wind" -> harbour.wind("the pier");
        case "waves" -> harbour.waves();
        default -> harbour.tide();
      };
    } catch (IllegalStateException e) {
      answer = "Failed: " + e.getMessage();
    }
    return Map.of("answer", answer, "calls", harbour.calls());
  }
}
`),
    ],
    tests: [
      gives('Without trouble, one call is enough', 'GET /wind?trouble=0', { answer: 'Fresh wind at the pier', calls: 1 }),
      gives('It fails twice, and the third try works', 'GET /wind?trouble=2', { answer: 'Fresh wind at the pier', calls: 3 }),
      gives('After three tries it gives up, and says why', 'GET /wind?trouble=5', { answer: 'Failed: No answer from the buoy', calls: 3 }),
      asks('`@Retry(2)` tries twice', ['GET /waves?trouble=1', { body: { answer: 4, calls: 2 } }], ['GET /waves?trouble=2', { body: { answer: 'Failed: No answer from the buoy', calls: 2 } }]),
      gives('A method without the label is tried once', 'GET /tide?trouble=1', { answer: 'Failed: No answer from the buoy', calls: 1 }),
    ],
    hints: ['You need a loop around `call.proceed()`. If it works, `return` leaves the loop at once.', 'Inside the loop: `try { return call.proceed(); } catch (RuntimeException e) { … }`. The catch does nothing, so the loop goes on.', 'Let the loop do all tries but the last: `for (int left = retry.value() - 1; left > 0; left--)`. Below it stands one more `return call.proceed();`, and nobody catches what that throws.'],
    takeaway: 'You’ve just written what big companies use as `@Retryable`. One class, and forty methods got better. But only retry what may safely happen twice: a question, never a payment.',
  },

  'spring-fault-start': {
    mode: 'incident',
    home: 'kiosk',
    story: 'Friday, half past nine. The kiosk at the pier has only ever taken cash. Yesterday a colleague added cards: one new class, all green on their laptop, they say. Now the new version won’t even start, and there’s a queue.',
    log: `2026-03-13T08:31:04.021Z  INFO 1 --- [           main] com.example.kiosk.Application            : Starting Application using Java 21.0.13 with PID 1 (/srv/kiosk/classes started by kiosk in /srv/kiosk)
2026-03-13T08:31:05.239Z  INFO 1 --- [           main] o.s.boot.tomcat.TomcatWebServer          : Tomcat initialized with port 8080 (http)
2026-03-13T08:31:05.283Z  INFO 1 --- [           main] b.w.c.s.WebApplicationContextInitializer : Root WebApplicationContext: initialization completed in 1219 ms
2026-03-13T08:31:06.417Z  WARN 1 --- [           main] ConfigServletWebServerApplicationContext : Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.UnsatisfiedDependencyException: Error creating bean with name 'counter' defined in file [/srv/kiosk/classes/com/example/kiosk/Counter.class]: Unsatisfied dependency expressed through constructor parameter 0: Error creating bean with name 'till' defined in file [/srv/kiosk/classes/com/example/kiosk/Till.class]: Unsatisfied dependency expressed through constructor parameter 0: No qualifying bean of type 'com.example.kiosk.Payment' available: expected single matching bean but found 2: card,cash
2026-03-13T08:31:06.424Z  INFO 1 --- [           main] o.apache.catalina.core.StandardService   : Stopping service [Tomcat]
2026-03-13T08:31:06.450Z ERROR 1 --- [           main] o.s.b.d.LoggingFailureAnalysisReporter   :

***************************
APPLICATION FAILED TO START
***************************

Description:

Parameter 0 of constructor in com.example.kiosk.Till required a single bean, but 2 were found:
    - card: defined in file [/srv/kiosk/classes/com/example/kiosk/Card.class]
    - cash: defined in file [/srv/kiosk/classes/com/example/kiosk/Cash.class]

Action:

Consider marking one of the beans as @Primary, updating the consumer to accept multiple beans, or using @Qualifier to identify the bean that should be consumed`,
    find: {
      ask: 'This is all that the server wrote before it gave up. Which line tells you what’s wrong? Click it.',
      line: [14, 15, 16],
      leads: 5,
      right: 'Yes. Read it word by word: the constructor of `Till`, its first parameter (programmers count from 0), wanted a single bean, and there are two. The next two lines even name them.',
      wrong: {
        '1-3': 'Here everything was still fine. An `INFO` line only tells you how far it got.',
        4: 'It’s all in here, in one endless sentence: `counter` needs `till`, and `till` needs a `Payment`. Spring says the same again further down, and much more clearly.',
        5: 'The server switches itself off again. That’s what happened because of the mistake. It isn’t the mistake.',
        '6-10': 'Very loud, and it says only **that** it failed. The reason comes right below.',
        '18-20': 'That’s advice, not the reason. Spring has no idea what your till is for, so read the reason first, and then decide for yourself.',
      },
      otherwise: 'Look below “Description:”. Spring says there in a whole sentence what it was missing.',
    },
    learn: [
      'When an app doesn’t start, scroll to the **end** of the log. Spring sums it up in a box: `Description` says what’s wrong, and `Action` what you might do.',
      '`Till` needs one `Payment`, and there are two now. Spring doesn’t guess. That’s good: a wrong guess would have cost money instead of ten minutes.',
      'The suggestion in `Action` is only a suggestion. With `@Primary` on one of them, the app starts again, and then every customer pays that way, whatever they chose.',
      'The till wants **all** of them, and picks one. Ask for a `Map<String, Payment>`, and Spring fills it with every bean of that kind, under its name: `cash` and `card`.',
    ],
    errors: [
      { name: 'NoUniqueBeanDefinitionException', says: 'required a single bean, but 2 were found', means: 'You asked for one, and several fit.', fix: 'Do you want all? Ask for a `List` or a `Map`. Do you want a certain one? Name it with `@Qualifier`, or make it the usual one with `@Primary`.' },
      { name: 'NoSuchBeanDefinitionException', says: 'required a bean of type \'…\' that could not be found', means: 'Nobody makes such an object.', fix: 'Is `@Service` or `@Component` missing? Is the class in another package than the app? Then Spring never looked there.' },
      { name: 'BeanCurrentlyInCreationException', says: 'The dependencies of some of the beans in the application context form a cycle', means: 'A needs B, and B needs A. Neither can be made first.', fix: 'Take out what both of them need, and put it into a third class. A circle is a sign that something lives in the wrong place.' },
      { name: 'PlaceholderResolutionException', says: 'Could not resolve placeholder \'fares.per-zone\' in value "${fares.per-zone}"', means: 'A setting is missing, or its name has a typo.', fix: 'Add it to `application.properties`, or give a value for that case: `${fares.per-zone:4}`.' },
      { name: 'PortInUseException', says: 'Web server failed to start. Port 8080 was already in use.', means: 'Another program is listening there. Mostly it’s your own app, which still runs in another window.', fix: 'Stop the other one, or take another port: `server.port=8081`.' },
    ],
    task: 'Repair `Till`: let it know every kind of payment, and use the one that the customer chose. If there’s no such kind, throw an `IllegalArgumentException`, and the counter answers with 400.',
    file: 'Till.java',
    starter: `@Service
class Till {
  private final Payment payment;

  Till(Payment payment) {
    this.payment = payment;
  }

  String pay(String kind, int cents) {
    return payment.pay(cents);
  }
}
`,
    solution: `@Service
class Till {
  private final Map<String, Payment> payments;

  Till(Map<String, Payment> payments) {
    this.payments = payments;
  }

  String pay(String kind, int cents) {
    Payment payment = payments.get(kind);
    if (payment == null) {
      throw new IllegalArgumentException("We don’t take " + kind);
    }
    return payment.pay(cents);
  }
}
`,
    given: [
      file('Payment.java', 'interface Payment {\n  /** Takes the money, and says what happened. */\n  String pay(int cents);\n}\n'),
      file('Cash.java', '@Component\nclass Cash implements Payment {\n  @Override\n  public String pay(int cents) {\n    return cents + " cents in coins";\n  }\n}\n'),
      file('Card.java', '@Component\nclass Card implements Payment {\n  @Override\n  public String pay(int cents) {\n    return cents + " cents by card";\n  }\n}\n'),
      file('Counter.java', '@RestController\nclass Counter {\n  private final Till till;\n\n  Counter(Till till) {\n    this.till = till;\n  }\n\n  @PostMapping("/pay")\n  String pay(@RequestParam String kind, @RequestParam int cents) {\n    try {\n      return till.pay(kind, cents);\n    } catch (IllegalArgumentException e) {\n      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());\n    }\n  }\n}\n'),
    ],
    alarm: [],
    tests: [
      gives('The app starts, and takes cash as before', 'POST /pay?kind=cash&cents=350', '350 cents in coins'),
      gives('A card is a card', 'POST /pay?kind=card&cents=1200', '1200 cents by card'),
      asks('Shells aren’t money', ['POST /pay?kind=shells&cents=350', { status: 400 }]),
    ],
    hints: ['Spring can give you all of them at once: `Map<String, Payment> payments`. The keys are the names of the beans, `cash` and `card`.', 'In `pay`: `Payment payment = payments.get(kind);`.', 'A map gives `null` for a kind that it doesn’t have. Ask for that first, and throw an `IllegalArgumentException`.'],
    takeaway: 'An app that won’t start is the best kind of broken: nobody lost any money, and the reason stands at the end of the log.',
    after: {
      first: 'Start the version of yesterday again, right now. People are waiting, and yesterday they could at least pay in cash. The repair can come at noon.',
      never: 'Have one test that starts the whole app, with nothing else in it: `@SpringBootTest` and an empty method `contextLoads()`. It would have failed on your colleague’s laptop, and not on the pier. In module 10 you’ll write such tests.',
    },
  },
}
