// Module 4: services, and letting Spring connect them. The second half of its lessons is in beans.js.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel, watch } from '../../film.js'
import { lessons as life } from './beans.js'
import { file } from './parts.js'
import { OFFICE } from './office.js'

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

const fare = `@Service
class FareService {
  private final int perZone;
  private final int booking;
  private final List<Discount> discounts;

  FareService(@Value("\${fares.per-zone:4}") int perZone, @Value("\${fares.booking:2}") int booking, List<Discount> discounts) {
    this.perZone = perZone;
    this.booking = booking;
    this.discounts = discounts;
  }

  Quote quote(int zones, List<Integer> ages) {
    if (ages.isEmpty()) {
      throw new IllegalArgumentException("Somebody has to travel.");
    }
    int total = ages.stream().mapToInt(age -> price(zones, age)).sum();
    int off = discounts.stream().mapToInt(d -> d.off(zones, ages.size(), total)).sum();
    return new Quote(zones, ages.size(), Math.max(0, total - off));
  }

  int price(int zones, int age) {
    if (age < 0) {
      throw new IllegalArgumentException("An age can't be below 0.");
    }
    int full = zones * perZone + booking;
    if (age < 6) {
      return 0;
    }
    if (age < 16) {
      return full / 2;
    }
    return full;
  }
}
`

const build = {
  intro: 'Your controller does everything: it stores trips, finds them and answers requests. That’s fine for a small file, and a mess in a big one. Today you split it, and nobody outside should notice.',
  steps: [
    'Move the map of trips and `nextId` from the controller to `TripService`. Give it methods to list, find, add and cancel. `find` returns an `Optional<Trip>`.',
    'Turn your `Fares` class into the bean `FareService`, then delete `Fares.java`. The price per zone and the booking fee come from `application.properties`.',
    '`Discount` is a promise: how much comes off this total? Write two components that keep it. `GroupDiscount` takes off a tenth (`total / 10`) for 5 people or more. `LongTripDiscount` takes off 5 for trips of 6 zones or more.',
    'Let `FareService` ask for a `List<Discount>`. It adds up what they all take off, and the total never drops below 0.',
    'The controller keeps only the web part: read the request, call a service, answer. Every address still works as before.',
  ],
  adds: {
    'TripService.java': '@Service\nclass TripService {\n\n}\n',
    'FareService.java': '@Service\nclass FareService {\n\n}\n',
    'Discount.java': 'interface Discount {\n  /** How much to take off this total. */\n  int off(int zones, int people, int total);\n}\n',
    'GroupDiscount.java': '',
    'LongTripDiscount.java': '',
    'application.properties': 'fares.per-zone=4\nfares.booking=2\n',
  },
  before: OFFICE,
  drops: ['Fares.java'],
  solution: {
    'Quote.java': OFFICE['Quote.java'],
    'Trip.java': OFFICE['Trip.java'],
    'NewTrip.java': OFFICE['NewTrip.java'],
    'TripController.java': `@RestController
@RequestMapping("/trips")
class TripController {
  private final TripService trips;
  private final FareService fares;

  TripController(TripService trips, FareService fares) {
    this.trips = trips;
    this.fares = fares;
  }

  @GetMapping
  List<Trip> list(@RequestParam(required = false) String to) {
    return trips.list(to);
  }

  @GetMapping("/{id}")
  Trip one(@PathVariable int id) {
    return find(id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  Trip add(@RequestBody NewTrip sent) {
    return trips.add(sent);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void cancel(@PathVariable int id) {
    trips.cancel(find(id));
  }

  @GetMapping("/{id}/quote")
  Quote quote(@PathVariable int id, @RequestParam List<Integer> ages) {
    return fares.quote(find(id).zones(), ages);
  }

  private Trip find(int id) {
    return trips.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`,
    'TripService.java': `@Service
class TripService {
  private final Map<Integer, Trip> trips = new TreeMap<>(Map.of(
      1, new Trip(1, "Northam", "Calder", 2, 120),
      2, new Trip(2, "Calder", "Westry", 3, 80),
      3, new Trip(3, "Westry", "Calder", 3, 200)));
  private int nextId = 4;

  /** All trips, or only those to one city. */
  List<Trip> list(String to) {
    return trips.values().stream()
        .filter(trip -> to == null || trip.to().equalsIgnoreCase(to))
        .toList();
  }

  Optional<Trip> find(int id) {
    return Optional.ofNullable(trips.get(id));
  }

  Trip add(NewTrip sent) {
    Trip trip = new Trip(nextId++, sent.from(), sent.to(), sent.zones(), sent.seats());
    trips.put(trip.id(), trip);
    return trip;
  }

  void cancel(Trip trip) {
    trips.remove(trip.id());
  }
}
`,
    'FareService.java': fare,
    'Discount.java': 'interface Discount {\n  /** How much to take off this total. */\n  int off(int zones, int people, int total);\n}\n',
    'GroupDiscount.java': '/** A tenth off for five people or more. */\n@Component\nclass GroupDiscount implements Discount {\n\n  @Override\n  public int off(int zones, int people, int total) {\n    return people >= 5 ? total / 10 : 0;\n  }\n}\n',
    'LongTripDiscount.java': '/** 5 off for trips of six zones or more. */\n@Component\nclass LongTripDiscount implements Discount {\n\n  @Override\n  public int off(int zones, int people, int total) {\n    return zones >= 6 ? 5 : 0;\n  }\n}\n',
    'application.properties': 'fares.per-zone=4\nfares.booking=2\n',
  },
  checks: [
    ...works(
      asks('Listing and filtering still work', ['GET /trips', { has: [{ id: 1 }, { id: 2 }, { id: 3 }] }], ['GET /trips?to=calder', { has: [{ id: 1 }, { id: 3 }] }]),
      asks('Adding and cancelling still work', ['POST /trips', { send: { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }, status: 201, has: { id: 4, to: 'Lakeside' } }], ['DELETE /trips/4', { status: 204 }], ['GET /trips/4', { status: 404 }]),
      gives('A quote for a family', 'GET /trips/1/quote?ages=40,10', { zones: 2, people: 2, total: 15 }),
      gives('Five people get a tenth off', 'GET /trips/1/quote?ages=30,30,30,30,30', { zones: 2, people: 5, total: 45 }),
      { ...gives('The price per zone comes from the settings', 'GET /trips/1/quote?ages=30', { zones: 2, people: 1, total: 22 }), settings: { 'fares.per-zone': '10' } },
      { ...gives('So does the booking fee', 'GET /trips/1/quote?ages=30', { zones: 2, people: 1, total: 8 }), settings: { 'fares.booking': '0' } },
      asks('A long trip gets 5 off', ['POST /trips', { send: { from: 'Northam', to: 'Port Ellis', zones: 6, seats: 90 }, status: 201 }], ['GET /trips/4/quote?ages=30', { body: { zones: 6, people: 1, total: 21 } }]),
      asks('A long trip with five people gets both', ['POST /trips', { send: { from: 'Northam', to: 'Port Ellis', zones: 6, seats: 90 }, status: 201 }], ['GET /trips/4/quote?ages=30,30,30,30,30', { body: { zones: 6, people: 5, total: 112 } }]),
    ),
    ...careful(
      asks('Unknown trips are still a 404', ['GET /trips/99', { status: 404 }], ['DELETE /trips/99', { status: 404 }], ['GET /trips/99/quote?ages=30', { status: 404 }]),
      asks('A total never drops below 0', ['POST /trips', { send: { from: 'Northam', to: 'Port Ellis', zones: 6, seats: 90 }, status: 201 }], ['GET /trips/4/quote?ages=2', { body: { zones: 6, people: 1, total: 0 } }]),
      gives('Four people get nothing off', 'GET /trips/1/quote?ages=30,30,30,30', { zones: 2, people: 4, total: 40 }),
    ),
    ...tidy(
      ['The controller no longer stores trips', (code, files) => !/new (TreeMap|HashMap|ArrayList)|nextId/.test(files['TripController.java'] ?? ''), 'Move the map and `nextId` to `TripService`.'],
      ['FareService doesn’t know the discount rules', (code, files) => !/>= ?(5|6)\b/.test(files['FareService.java'] ?? ''), 'When is there a discount? Only `GroupDiscount` and `LongTripDiscount` should know.'],
      ['Fares.java is gone', (code, files) => !('Fares.java' in files), 'Two places for prices is one too many. Open `Fares.java` and delete it with the cross in its tab.'],
    ),
  ],
  hints: ['Work in small steps, and check after each one. First `TripService` with the map in it, then the controller asks for it in its constructor.', 'Both prices are constructor parameters: `@Value("${fares.per-zone}") int perZone`. A third parameter, `List<Discount> discounts`, gets you every discount.', 'Adding up what comes off: `int off = discounts.stream().mapToInt(d -> d.off(zones, ages.size(), total)).sum();`. Then use `Math.max(0, total - off)`.'],
  takeaway: 'From outside, nothing changed. Inside, every class now has one job, and a new discount is one new file.',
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
    ask('A price rule changes. Which file should you have to open?', ['The service with the rule', 'The controller', 'Both the service and the controller', '`application.properties`, always'], 'If a rule lives in one place, a change happens in one place. The controller only deals with requests.'),
  ],
  tasks: [
    { name: 'A tip service', task: 'Write a `@Service` called `TipService` with a method `int tip(int bill)`, which returns a tenth of the bill, but at least 1. Then let `TipController` ask for it, and answer `GET /tips?bill=80`.', starter: '@RestController\nclass TipController {\n\n}\n', solution: '@Service\nclass TipService {\n  int tip(int bill) {\n    return Math.max(1, bill / 10);\n  }\n}\n\n@RestController\nclass TipController {\n  private final TipService tips;\n\n  TipController(TipService tips) {\n    this.tips = tips;\n  }\n\n  @GetMapping("/tips")\n  int tip(@RequestParam int bill) {\n    return tips.tip(bill);\n  }\n}\n', given: [file('Audit.java', '// Another part of the app needs your service too.\n@RestController\nclass Audit {\n  private final TipService tips;\n\n  Audit(TipService tips) {\n    this.tips = tips;\n  }\n\n  @GetMapping("/audit")\n  int audit() {\n    return tips.tip(250);\n  }\n}\n')], tests: [gives('The tip for 80 is 8', 'GET /tips?bill=80', 8), gives('The tip for 3 is 1', 'GET /tips?bill=3', 1), gives('Other parts can use it', 'GET /audit', 25)] },
    { name: 'Find a guide', task: '`GuideService.find(city)` returns an `Optional<String>`. Answer `GET /guides/{city}` with the name in it, or with 404 if it’s empty.', starter: '@RestController\nclass GuideController {\n\n}\n', solution: '@RestController\nclass GuideController {\n  private final GuideService guides;\n\n  GuideController(GuideService guides) {\n    this.guides = guides;\n  }\n\n  @GetMapping("/guides/{city}")\n  String guide(@PathVariable String city) {\n    return guides.find(city).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));\n  }\n}\n', given: [file('GuideService.java', '@Service\nclass GuideService {\n  private final Map<String, String> guides = Map.of("Calder", "Ines", "Westry", "Tomas");\n\n  Optional<String> find(String city) {\n    return Optional.ofNullable(guides.get(city));\n  }\n}\n')], tests: [gives('Ines knows Calder', 'GET /guides/Calder', 'Ines'), gives('Tomas knows Westry', 'GET /guides/Westry', 'Tomas'), status('Nobody knows Atlantis', 'GET /guides/Atlantis', 404)] },
    { name: 'Seats from the settings', task: 'Write a `@Service` called `SeatLimit` with a method `boolean allows(int seats)`. The most seats somebody may book is the setting `booking.max-seats`, or 6 if it isn’t set. 0 seats or fewer is never allowed.', starter: '', solution: '@Service\nclass SeatLimit {\n  private final int max;\n\n  SeatLimit(@Value("${booking.max-seats:6}") int max) {\n    this.max = max;\n  }\n\n  boolean allows(int seats) {\n    return seats > 0 && seats <= max;\n  }\n}\n', given: [file('Desk.java', '@RestController\nclass Desk {\n  private final SeatLimit limit;\n\n  Desk(SeatLimit limit) {\n    this.limit = limit;\n  }\n\n  @GetMapping("/allowed")\n  boolean allowed(@RequestParam int seats) {\n    return limit.allows(seats);\n  }\n}\n')], tests: [gives('6 seats are fine', 'GET /allowed?seats=6', true), gives('7 are too many', 'GET /allowed?seats=7', false), gives('0 seats are refused', 'GET /allowed?seats=0', false), { ...gives('With booking.max-seats=2, 3 are too many', 'GET /allowed?seats=3', false), settings: { 'booking.max-seats': '2' } }, { ...gives('With booking.max-seats=10, 7 are fine', 'GET /allowed?seats=7', true), settings: { 'booking.max-seats': '10' } }] },
    { name: 'Another snack', task: 'The kiosk sells everything that implements `Snack`. Add two components: `Apple` with the label `apple` and price 1, and `Pretzel` with the label `pretzel` and price 3.', starter: '', solution: '@Component\nclass Apple implements Snack {\n  public String label() {\n    return "apple";\n  }\n\n  public int price() {\n    return 1;\n  }\n}\n\n@Component\nclass Pretzel implements Snack {\n  public String label() {\n    return "pretzel";\n  }\n\n  public int price() {\n    return 3;\n  }\n}\n', given: [file('Snack.java', 'interface Snack {\n  String label();\n  int price();\n}\n'), file('Kiosk.java', '@Component\nclass Water implements Snack {\n  public String label() {\n    return "water";\n  }\n\n  public int price() {\n    return 2;\n  }\n}\n\n@RestController\nclass Kiosk {\n  private final List<Snack> snacks;\n\n  Kiosk(List<Snack> snacks) {\n    this.snacks = snacks;\n  }\n\n  @GetMapping("/kiosk")\n  Map<String, Integer> prices() {\n    Map<String, Integer> prices = new TreeMap<>();\n    for (Snack snack : snacks) {\n      prices.put(snack.label(), snack.price());\n    }\n    return prices;\n  }\n}\n')], tests: [gives('The kiosk sells all three', 'GET /kiosk', { apple: 1, pretzel: 3, water: 2 }), asks('An apple costs 1', ['GET /kiosk', { has: { apple: 1 } }]), asks('A pretzel costs 3', ['GET /kiosk', { has: { pretzel: 3 } }])] },
  ],
}

export default { lessons, build, test }
