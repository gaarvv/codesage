// Module 4: services, and letting Spring connect them. The second half of its lessons is in beans.js.
import { ask, asks, gives, status } from '../../checks.js'
import { travel, watch } from '../../film.js'
import { lessons as life } from './beans.js'
import { file } from './parts.js'
import build from './sprout/build.js'

const lessons = {
  'spring-interfaces': {
    mode: 'write',
    used: 'Every shop has a list like this: ways to pay, ways to send a parcel, ways to log in. “Sign in with Google” was one new class behind an old interface.',
    story: 'The ticket office takes cash. Soon it takes cards, and next year who knows what. The till shouldn’t have to change every time.',
    learn: [
      'An **interface** is a promise: “I can do this”, without saying how. `interface Animal { String sound(); }`.',
      '`class Dog implements Animal` keeps the promise. `@Override` above a method lets Java check that you really did.',
      'Ask for a `List<Animal>` in a constructor, and Spring passes you **every** bean that implements it.',
      'So adding a new kind means adding one class. The code that uses them stays as it is.',
    ],
    example: 'interface Greeter {\n  String greet(String name);\n}\n\n@Component\nclass Formal implements Greeter {\n  @Override\n  public String greet(String name) {\n    return "Good morning, " + name;\n  }\n}\n\n@Component\nclass Friendly implements Greeter {\n  @Override\n  public String greet(String name) {\n    return "Hi " + name + "!";\n  }\n}\n\n@Service\nclass Welcome {\n  private final List<Greeter> greeters;\n\n  Welcome(List<Greeter> greeters) {\n    this.greeters = greeters;\n  }\n\n  List<String> all(String name) {\n    return greeters.stream().map(g -> g.greet(name)).toList();\n  }\n}',
    visual: travel(['Formal', 'Friendly', 'Spring', 'Welcome'],
      [[1, 2], 2, 'Greeter', 'This is only a promise: whoever is a `Greeter` can greet.'],
      [[5, 6], 0, 'a Greeter', '`Formal` keeps the promise in one way.'],
      [[13, 14], 1, 'another Greeter', '`Friendly` keeps it in another.'],
      [25, 2, '[Formal, Friendly]', '`Welcome` asks for a list of greeters. Spring finds every bean that is one.'],
      [30, 3, '["Good morning, Ada", "Hi Ada!"]', 'It calls `greet` on each, and never needs to know which kind it is.', { tone: 'good' }],
    ),
    task: 'Write two components that implement `PaymentMethod`. `Cash` has the name `cash` and rounds the price down to a multiple of 5. `Card` has the name `card` and adds 1.',
    starter: '@Component\nclass Cash {\n\n}\n\n',
    solution: '@Component\nclass Cash implements PaymentMethod {\n  @Override\n  public String name() {\n    return "cash";\n  }\n\n  @Override\n  public int total(int price) {\n    return price - price % 5;\n  }\n}\n\n@Component\nclass Card implements PaymentMethod {\n  @Override\n  public String name() {\n    return "card";\n  }\n\n  @Override\n  public int total(int price) {\n    return price + 1;\n  }\n}\n',
    given: [
      file('PaymentMethod.java', 'interface PaymentMethod {\n  String name();\n  int total(int price);\n}\n'),
      file('Till.java', '@RestController\nclass Till {\n  private final List<PaymentMethod> methods;\n\n  Till(List<PaymentMethod> methods) {\n    this.methods = methods;\n  }\n\n  @GetMapping("/pay")\n  Map<String, Integer> pay(@RequestParam int price) {\n    Map<String, Integer> totals = new TreeMap<>();\n    for (PaymentMethod method : methods) {\n      totals.put(method.name(), method.total(price));\n    }\n    return totals;\n  }\n}\n'),
    ],
    tests: [gives('17 costs 15 in cash and 18 by card', 'GET /pay?price=17', { card: 18, cash: 15 }), gives('20 costs 20 in cash and 21 by card', 'GET /pay?price=20', { card: 21, cash: 20 }), gives('4 is free in cash', 'GET /pay?price=4', { card: 5, cash: 0 })],
    hints: ['Both classes need `@Component` and `implements PaymentMethod`. The files show what they promise.', 'Methods that come from an interface must be `public`: `public String name() { return "cash"; }`.', '`price % 5` is what’s left after dividing by 5. So rounding down is `price - price % 5`.'],
    takeaway: 'Code that depends on an interface doesn’t care who answers. That’s how big programs stay easy to extend, and easy to test.',
  },

  'spring-beans': {
    mode: 'write',
    used: 'That’s how an app gets its connection to a database, its JSON writer and its mail server: a `@Bean` method makes each of them once, and the whole app shares them.',
    story: 'It’s the dress rehearsal for opening day. Everything runs as if it were half past two on 10 June, so the clock has to stand still.',
    learn: [
      'Classes you wrote get `@Service` or `@Component`. But `Clock` comes with Java, so you can’t put a label on it.',
      'Instead, write a method that makes one. A `@Bean` method in a `@Configuration` class runs once, and Spring keeps what it returns.',
      'After that it’s a bean like any other: ask for a `Clock` in a constructor and you get it.',
      '`LocalTime.now(clock)` reads the time from that clock. With `Clock.systemUTC()` it’s the real time, with `Clock.fixed(…)` it never moves.',
    ],
    example: '@Configuration\nclass AppConfig {\n\n  @Bean\n  Random dice() {\n    return new Random(42);\n  }\n}\n\n@Service\nclass Game {\n  private final Random dice;\n\n  Game(Random dice) {\n    this.dice = dice;\n  }\n\n  int roll() {\n    return dice.nextInt(6) + 1;\n  }\n}',
    exampleOnly: true,
    visual: travel(['AppConfig', 'Spring', 'Game'],
      [[1, 4], 0, 'dice()', 'When the app starts, Spring looks for `@Bean` methods, and calls each of them once.'],
      [6, 1, 'a Random', 'What the method returns becomes a bean. `Random` is Java’s own class, and that’s fine.'],
      [14, 1, 'a Random', '`Game` asks for a `Random` in its constructor.', { notes: { 2: 'needs one' } }],
      [[14, 15], 2, 'a Random', 'Spring hands over the bean it kept.', { tone: 'good' }],
      [19, 2, 'roll()', 'If you ever want other dice, you change one method, and `Game` never notices.', { tone: 'good' }],
    ),
    task: 'Write a `@Configuration` class with a `Clock` bean that stands still at `2026-06-10T14:30:00Z`. Then finish `OfficeHours`: the office is open from 6:00 until 22:00, by that clock.',
    starter: '@Configuration\nclass ClockConfig {\n\n  // Clock.fixed(Instant.parse("…"), ZoneOffset.UTC) makes a clock that stands still.\n\n}\n\n@Service\nclass OfficeHours {\n\n  LocalTime now() {\n    return LocalTime.now();\n  }\n\n  boolean isOpen() {\n    return false;\n  }\n}\n',
    solution: '@Configuration\nclass ClockConfig {\n\n  @Bean\n  Clock clock() {\n    return Clock.fixed(Instant.parse("2026-06-10T14:30:00Z"), ZoneOffset.UTC);\n  }\n}\n\n@Service\nclass OfficeHours {\n  private final Clock clock;\n\n  OfficeHours(Clock clock) {\n    this.clock = clock;\n  }\n\n  LocalTime now() {\n    return LocalTime.now(clock);\n  }\n\n  boolean isOpen() {\n    int hour = now().getHour();\n    return hour >= 6 && hour < 22;\n  }\n}\n',
    given: [file('OfficeController.java', '@RestController\nclass OfficeController {\n  private final OfficeHours hours;\n  private final Clock clock;\n\n  OfficeController(OfficeHours hours, Clock clock) {\n    this.hours = hours;\n    this.clock = clock;\n  }\n\n  @GetMapping("/office")\n  Map<String, Object> office() {\n    return Map.of("time", hours.now().toString(), "open", hours.isOpen());\n  }\n\n  @GetMapping("/clock")\n  String clock() {\n    return clock.instant().toString();\n  }\n}\n')],
    tests: [gives('The clock is a bean, and stands still', 'GET /clock', '2026-06-10T14:30:00Z'), gives('OfficeHours reads that clock', 'GET /office', { open: true, time: '14:30' })],
    rules: [{ test: />=?\s*(5|6)\b|isBefore|isAfter/, message: 'The time is right. Now let isOpen() really compare the hour with 6 and 22, as the clock won’t stand still forever.' }],
    hints: ['The bean: `@Bean Clock clock() { return Clock.fixed(Instant.parse("2026-06-10T14:30:00Z"), ZoneOffset.UTC); }`.', '`OfficeHours` needs a constructor that takes a `Clock` and keeps it in a `private final` field.', 'Use `LocalTime.now(clock)`. Then `int hour = now().getHour();` and `return hour >= 6 && hour < 22;`.'],
    takeaway: 'Never read the real time deep inside your code. Ask for a `Clock`, and you can test midnight, leap days and deadlines at any moment you like.',
  },

  'spring-settings': {
    mode: 'write',
    used: 'On your laptop, the database has the password “secret”. On the real server it has a good one, and only that server knows it. The code is the same in both places, letter for letter.',
    story: 'Prices go up in January, and in the valley they stay lower than in town. Nobody should need to change your code for that.',
    learn: [
      'Values that differ between places belong in `application.properties`, one on each line: `fares.per-zone=4`.',
      '`@Value("${fares.per-zone}")` in front of a constructor parameter puts the setting there, already turned into the right type.',
      'After a colon you can give a value for when the setting is missing: `${fares.per-zone:4}`.',
      'If a setting is missing and has no such value, the app refuses to start. That’s better than wrong prices.',
    ],
    example: '@Service\nclass Bakery {\n  private final int ovenHeat;\n  private final String motto;\n\n  Bakery(@Value("${oven.heat:180}") int ovenHeat,\n         @Value("${shop.motto:Fresh every day}") String motto) {\n    this.ovenHeat = ovenHeat;\n    this.motto = motto;\n  }\n\n  String sign() {\n    return motto + ", baked at " + ovenHeat;\n  }\n}',
    visual: travel(['settings file', 'Spring', 'Bakery'],
      [6, 0, 'oven.heat=220', 'The settings file has one line: `oven.heat=220`.'],
      [6, 1, '220', 'Spring reads the setting for this parameter, and turns the text into an `int`.'],
      [7, 1, 'shop.motto?', 'There’s no `shop.motto` in the file.', { tone: 'bad' }],
      [7, 1, 'Fresh every day', 'So the text after the colon is used.'],
      [[8, 9], 2, '220, Fresh every day', 'The service gets both, and doesn’t know where they came from.', { tone: 'good' }],
    ),
    task: 'Let `FareService` read `fares.per-zone` and `fares.booking` from the settings. If `fares.booking` is missing, use 2.',
    starter: '@Service\nclass FareService {\n  private final int perZone = 4;\n  private final int booking = 2;\n\n  int fare(int zones) {\n    return zones * perZone + booking;\n  }\n}\n',
    solution: '@Service\nclass FareService {\n  private final int perZone;\n  private final int booking;\n\n  FareService(@Value("${fares.per-zone}") int perZone, @Value("${fares.booking:2}") int booking) {\n    this.perZone = perZone;\n    this.booking = booking;\n  }\n\n  int fare(int zones) {\n    return zones * perZone + booking;\n  }\n}\n',
    given: [
      file('application.properties', '# Prices for the valley line\nfares.per-zone=5\n'),
      file('FareController.java', '@RestController\nclass FareController {\n  private final FareService fares;\n\n  FareController(FareService fares) {\n    this.fares = fares;\n  }\n\n  @GetMapping("/fares/{zones}")\n  int fare(@PathVariable int zones) {\n    return fares.fare(zones);\n  }\n}\n'),
    ],
    tests: [gives('With the settings in the file, 3 zones cost 17', 'GET /fares/3', 17), { ...gives('When fares.per-zone is 7, 3 zones cost 23', 'GET /fares/3', 23), settings: { 'fares.per-zone': '7' } }, { ...gives('When fares.booking is 0, 3 zones cost 15', 'GET /fares/3', 15), settings: { 'fares.booking': '0' } }],
    hints: ['Take the values away from the fields, and give the class a constructor that sets them.', 'The first parameter is `@Value("${fares.per-zone}") int perZone`.', 'The second has a value after a colon: `@Value("${fares.booking:2}") int booking`.'],
    takeaway: 'Code says how, settings say how much. The same app can then run on your laptop, in a test and in ten countries.',
  },

  ...life,
}

const test = {
  questions: [
    ask('What is a **bean**?', ['An object that Spring makes and keeps, and passes to whoever needs it', 'A record with a number and a name', 'A setting in `application.properties`', 'A class with only static methods'], 'Spring creates it when the app starts, and hands the same one to everyone who asks.'),
    ask('How does `TripController` get its `TripService`?', ['Spring passes it to the constructor', 'With `new TripService()`', 'By extending `TripService`', 'By calling `Spring.get()`'], 'You say what you need in the constructor, and Spring finds the bean that fits. This is called dependency injection.', '@RestController\nclass TripController {\n  private final TripService trips;\n\n  TripController(TripService trips) {\n    this.trips = trips;\n  }\n}'),
    ask('The app stops at the start with “required a bean of type `FareService` that could not be found”. What’s the likely cause?', ['`FareService` has no `@Service` above it', '`FareService` has two methods', 'The controller has no `@GetMapping`', 'The database is empty'], 'Without a label such as `@Service` or `@Component`, Spring doesn’t know it should make one.'),
    ask('What does `Optional<Trip>` say about a method?', ['There may be no trip, and you have to deal with that', 'It returns a list of trips', 'It’s slower than usual', 'The trip can be changed'], 'It’s a box that holds one trip or nothing. You can’t forget to check, as you have to open the box.'),
    ask('What happens when the `Optional` here is empty?', ['A `ResponseStatusException` is thrown, and the answer is 404', '`trip` is `null`', 'The answer is 200 with an empty body', 'The method starts again'], '`orElseThrow` gives you what’s in the box, or throws what you ask for.', 'Trip trip = service.find(id)\n    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));'),
    ask('Two classes implement `Discount`, and both are `@Component`. What does `List<Discount>` in a constructor contain?', ['Both', 'The first one', 'Nothing, the app doesn’t start', 'One of them, chosen at random'], 'Spring collects every bean of that type into the list.'),
    ask('When do you need a `@Bean` method, instead of `@Component` on the class?', ['When the class isn’t yours, such as `Clock`', 'When the class has a constructor', 'When the class is used only once', 'Always'], 'You can’t add a label to somebody else’s class. So you write a method that makes one.'),
    ask('What does `@Value("${mail.limit:50}") int limit` do when `mail.limit` isn’t set?', ['It uses 50', 'It uses 0', 'The app doesn’t start', 'It uses `null`'], 'What comes after the colon is used when the setting is missing.'),
    ask('Why ask for a `Clock` instead of calling `LocalDate.now()`?', ['A test can use a clock that stands still', 'It’s faster', '`LocalDate.now()` doesn’t work in Spring', 'It needs less memory'], 'With a fixed clock you can test what happens on the last day of a sale, on any day.'),
    ask('Spring has made a bean and filled in all it needs. What does it do next?', ['It calls the method with `@PostConstruct`', 'It calls the method with `@PreDestroy`', 'It calls every method once', 'It waits for the first request'], 'First the constructor, then `@PostConstruct`. Only after that does anybody else get the bean.'),
    ask('Ada adds a book, and Bo sees it in his basket. Why?', ['There’s only one `Basket` service, and its field belongs to everybody', 'The list should be a `Set`', '`add` should be `static`', 'Two requests can’t run at the same time'], 'A bean is one object for all visitors. What belongs to one person must not live in its fields.', '@Service\nclass Basket {\n  private final List<String> books = new ArrayList<>();\n\n  void add(String book) {\n    books.add(book);\n  }\n}'),
    ask('`isAnnotationPresent(Secret.class)` says no, although `@Secret` stands right there. What’s missing?', ['`@Retention(RetentionPolicy.RUNTIME)` on `@Secret` itself', '`@Component` on the class', 'A value in brackets', 'An import of Spring'], 'Unless you say so, Java forgets a label when it compiles. Then the running program can’t see it.', '@interface Secret {}\n\nrecord Login(String user, @Secret String password) {}'),
    ask('Somebody calls `importAll()` from outside. How often does the aspect behind `@Timed` run?', ['Never', 'Once', 'Once for each line', 'Twice for each line'], 'The stand-in only sees calls from outside. `importAll` has no label, and it calls `importLine` on itself, past the stand-in.', '@Service\nclass Importer {\n\n  void importAll(List<String> lines) {\n    lines.forEach(line -> importLine(line));\n  }\n\n  @Timed\n  void importLine(String line) {\n    // …\n  }\n}'),
    ask('The app doesn’t start. What’s the best way out?', ['Ask for a `List<Mailer>` or a `Map`, if you want to use both', 'Delete one of the two classes', 'Start it again, sometimes it works', 'Write `new Mailer()`'], 'Two fit, and Spring doesn’t guess. Do you want all of them, a certain one with `@Qualifier`, or a usual one with `@Primary`? Only you can know.', 'Parameter 0 of constructor in com.example.shop.Letters\nrequired a single bean, but 2 were found:\n    - fastMailer\n    - slowMailer'),
    ask('A price rule changes. Which file should you have to open?', ['The service with the rule', 'The controller', 'Both the service and the controller', '`application.properties`, always'], 'If a rule lives in one place, a change happens in one place. The controller only deals with requests.'),
  ],
  tasks: [
    { name: 'A tip service', task: 'Write a `@Service` called `TipService` with a method `int tip(int bill)`, which returns a tenth of the bill, but at least 1. Then let `TipController` ask for it, and answer `GET /tips?bill=80`.', starter: '@RestController\nclass TipController {\n\n}\n', solution: '@Service\nclass TipService {\n  int tip(int bill) {\n    return Math.max(1, bill / 10);\n  }\n}\n\n@RestController\nclass TipController {\n  private final TipService tips;\n\n  TipController(TipService tips) {\n    this.tips = tips;\n  }\n\n  @GetMapping("/tips")\n  int tip(@RequestParam int bill) {\n    return tips.tip(bill);\n  }\n}\n', given: [file('Audit.java', '// Another part of the app needs your service too.\n@RestController\nclass Audit {\n  private final TipService tips;\n\n  Audit(TipService tips) {\n    this.tips = tips;\n  }\n\n  @GetMapping("/audit")\n  int audit() {\n    return tips.tip(250);\n  }\n}\n')], tests: [gives('The tip for 80 is 8', 'GET /tips?bill=80', 8), gives('The tip for 3 is 1', 'GET /tips?bill=3', 1), gives('Other parts can use it', 'GET /audit', 25)] },
    { name: 'Find a guide', task: '`GuideService.find(city)` returns an `Optional<String>`. Answer `GET /guides/{city}` with the name in it, or with 404 if it’s empty.', starter: '@RestController\nclass GuideController {\n\n}\n', solution: '@RestController\nclass GuideController {\n  private final GuideService guides;\n\n  GuideController(GuideService guides) {\n    this.guides = guides;\n  }\n\n  @GetMapping("/guides/{city}")\n  String guide(@PathVariable String city) {\n    return guides.find(city).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));\n  }\n}\n', given: [file('GuideService.java', '@Service\nclass GuideService {\n  private final Map<String, String> guides = Map.of("Calder", "Ines", "Westry", "Tomas");\n\n  Optional<String> find(String city) {\n    return Optional.ofNullable(guides.get(city));\n  }\n}\n')], tests: [gives('Ines knows Calder', 'GET /guides/Calder', 'Ines'), gives('Tomas knows Westry', 'GET /guides/Westry', 'Tomas'), status('Nobody knows Atlantis', 'GET /guides/Atlantis', 404)] },
    { name: 'Seats from the settings', task: 'Write a `@Service` called `SeatLimit` with a method `boolean allows(int seats)`. The most seats somebody may book is the setting `booking.max-seats`, or 6 if it isn’t set. 0 seats or fewer is never allowed.', starter: '', solution: '@Service\nclass SeatLimit {\n  private final int max;\n\n  SeatLimit(@Value("${booking.max-seats:6}") int max) {\n    this.max = max;\n  }\n\n  boolean allows(int seats) {\n    return seats > 0 && seats <= max;\n  }\n}\n', given: [file('Desk.java', '@RestController\nclass Desk {\n  private final SeatLimit limit;\n\n  Desk(SeatLimit limit) {\n    this.limit = limit;\n  }\n\n  @GetMapping("/allowed")\n  boolean allowed(@RequestParam int seats) {\n    return limit.allows(seats);\n  }\n}\n')], tests: [gives('6 seats are fine', 'GET /allowed?seats=6', true), gives('7 are too many', 'GET /allowed?seats=7', false), gives('0 seats are refused', 'GET /allowed?seats=0', false), { ...gives('With booking.max-seats=2, 3 are too many', 'GET /allowed?seats=3', false), settings: { 'booking.max-seats': '2' } }, { ...gives('With booking.max-seats=10, 7 are fine', 'GET /allowed?seats=7', true), settings: { 'booking.max-seats': '10' } }] },
    { name: 'Another snack', task: 'The kiosk sells everything that implements `Snack`. Add two components: `Apple` with the label `apple` and price 1, and `Pretzel` with the label `pretzel` and price 3.', starter: '', solution: '@Component\nclass Apple implements Snack {\n  public String label() {\n    return "apple";\n  }\n\n  public int price() {\n    return 1;\n  }\n}\n\n@Component\nclass Pretzel implements Snack {\n  public String label() {\n    return "pretzel";\n  }\n\n  public int price() {\n    return 3;\n  }\n}\n', given: [file('Snack.java', 'interface Snack {\n  String label();\n  int price();\n}\n'), file('Kiosk.java', '@Component\nclass Water implements Snack {\n  public String label() {\n    return "water";\n  }\n\n  public int price() {\n    return 2;\n  }\n}\n\n@RestController\nclass Kiosk {\n  private final List<Snack> snacks;\n\n  Kiosk(List<Snack> snacks) {\n    this.snacks = snacks;\n  }\n\n  @GetMapping("/kiosk")\n  Map<String, Integer> prices() {\n    Map<String, Integer> prices = new TreeMap<>();\n    for (Snack snack : snacks) {\n      prices.put(snack.label(), snack.price());\n    }\n    return prices;\n  }\n}\n')], tests: [gives('The kiosk sells all three', 'GET /kiosk', { apple: 1, pretzel: 3, water: 2 }), asks('An apple costs 1', ['GET /kiosk', { has: { apple: 1 } }]), asks('A pretzel costs 3', ['GET /kiosk', { has: { pretzel: 3 } }])] },
    {
      name: 'Every desk has its own queue', task: 'A bakery hands out numbers. Each desk counts for itself, from 1. Give `Numbers` its own scope, and let `Desks` make a new one for each desk that it hasn’t seen yet. `next(desk)` returns the next number of that desk.',
      starter: `@Component
class Numbers {
  private int last = 0;

  int next() {
    return ++last;
  }
}

@Service
class Desks {
  private final Numbers numbers;

  Desks(Numbers numbers) {
    this.numbers = numbers;
  }

  int next(String desk) {
    return numbers.next();
  }
}
`,
      solution: `@Component
@Scope("prototype")
class Numbers {
  private int last = 0;

  int next() {
    return ++last;
  }
}

@Service
class Desks {
  private final ObjectProvider<Numbers> numbers;
  private final Map<String, Numbers> open = new HashMap<>();

  Desks(ObjectProvider<Numbers> numbers) {
    this.numbers = numbers;
  }

  int next(String desk) {
    return open.computeIfAbsent(desk, name -> numbers.getObject()).next();
  }
}
`,
      given: [file('Bakery.java', `@RestController
class Bakery {
  private final Desks desks;

  Bakery(Desks desks) {
    this.desks = desks;
  }

  @PostMapping("/desks/{desk}/numbers")
  int next(@PathVariable String desk) {
    return desks.next(desk);
  }
}
`)],
      tests: [asks('One desk counts from 1', ['POST /desks/bread/numbers', { body: 1 }], ['POST /desks/bread/numbers', { body: 2 }], ['POST /desks/bread/numbers', { body: 3 }]), asks('Another desk begins at 1 as well', ['POST /desks/bread/numbers', { body: 1 }], ['POST /desks/bread/numbers', { body: 2 }], ['POST /desks/cakes/numbers', { body: 1 }], ['POST /desks/bread/numbers', { body: 3 }], ['POST /desks/cakes/numbers', { body: 2 }])],
    },
    {
      name: 'Not after closing time', task: 'Write the aspect behind `@OpenOnly`: if `Hours.open()` is false, the method doesn’t run, and the caller gets an `IllegalStateException` with the message `We’re closed`. If it’s true, everything goes on as usual.',
      starter: `@Retention(RetentionPolicy.RUNTIME)
@interface OpenOnly {}

@Aspect
@Component
class Doorman {

}
`,
      solution: `@Retention(RetentionPolicy.RUNTIME)
@interface OpenOnly {}

@Aspect
@Component
class Doorman {
  private final Hours hours;

  Doorman(Hours hours) {
    this.hours = hours;
  }

  @Around("@annotation(OpenOnly)")
  Object check(ProceedingJoinPoint call) throws Throwable {
    if (!hours.open()) {
      throw new IllegalStateException("We’re closed");
    }
    return call.proceed();
  }
}
`,
      given: [file('Hours.java', `@Component
class Hours {
  private boolean open = true;

  boolean open() {
    return open;
  }

  void set(boolean open) {
    this.open = open;
  }
}

@Service
class Kitchen {

  @OpenOnly
  String cook(String dish) {
    return dish + " is on its way";
  }

  String menu() {
    return "Soup, and more soup";
  }
}
`), file('Restaurant.java', `@RestController
class Restaurant {
  private final Kitchen kitchen;
  private final Hours hours;

  Restaurant(Kitchen kitchen, Hours hours) {
    this.kitchen = kitchen;
    this.hours = hours;
  }

  @PostMapping("/orders")
  String order(@RequestParam String dish) {
    try {
      return kitchen.cook(dish);
    } catch (IllegalStateException e) {
      return "Sorry: " + e.getMessage();
    }
  }

  @GetMapping("/menu")
  String menu() {
    return kitchen.menu();
  }

  @PutMapping("/open/{open}")
  void open(@PathVariable boolean open) {
    hours.set(open);
  }
}
`)],
      tests: [gives('In the daytime, the kitchen cooks', 'POST /orders?dish=Soup', 'Soup is on its way'), asks('After closing time, it doesn’t', ['PUT /open/false', {}], ['POST /orders?dish=Soup', { body: 'Sorry: We’re closed' }]), asks('It opens again the next day', ['PUT /open/false', {}], ['PUT /open/true', {}], ['POST /orders?dish=Stew', { body: 'Stew is on its way' }]), asks('The menu can always be read', ['PUT /open/false', {}], ['GET /menu', { body: 'Soup, and more soup' }])],
    },
  ],
}

export default { lessons, build, test }
