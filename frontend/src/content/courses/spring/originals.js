// Each test gets { request, assert } from springEngine.js. The tests only use HTTP,
// so the same ones can run against a real Spring Boot app (see tests/spring-boot).

const TRAIN_SERVICE = `record Train(int id, String name, int seats) {}

@Service
class TrainService {
  private final List<Train> trains = List.of(
      new Train(1, "Blossom Express", 320),
      new Train(2, "Petal", 140),
      new Train(3, "Orchard", 210));

  Optional<Train> find(int id) {
    return trains.stream().filter(t -> t.id() == id).findFirst();
  }
}
`

const TRIP = `@Entity
class Trip {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String destination;
  private int delayMin;

  protected Trip() {}

  Trip(String destination, int delayMin) {
    this.destination = destination;
    this.delayMin = delayMin;
  }

  public Long getId() { return id; }
  public String getDestination() { return destination; }
  public int getDelayMin() { return delayMin; }
}
`
const TRIP_SEED = `@Component
class SeedData implements CommandLineRunner {
  private final TripRepository trips;

  SeedData(TripRepository trips) {
    this.trips = trips;
  }

  public void run(String... args) {
    trips.save(new Trip("Calder", 0));
    trips.save(new Trip("Westry", 27));
    trips.save(new Trip("Northam", 12));
    trips.save(new Trip("Lakeside", 4));
    trips.save(new Trip("Port Ellis", 41));
  }
}
`

const levels = [
  {
    id: 'spring-1', mode: 'build',
    story: 'The valley line gets its own server, written in Java with Spring Boot. Every morning the stations ask it one question.',
    learn: [
      '**Spring Boot** is the most used way to build servers in Java. You write small classes, and Spring runs them.',
      'Words that start with `@` are **annotations**: labels that tell Spring what something is for. `@RestController` means “this class answers requests”.',
      '`@GetMapping("/status")` sends requests for that address to the method below it. Whatever the method returns is the answer.',
    ],
    example: '@RestController\nclass HelloController {\n\n  @GetMapping("/hello")\n  String hello() {\n    return "Hi there";\n  }\n}',
    task: 'Build a controller that answers `GET /status` with the text `Line open`.',
    tiles: ['@RestController', 'class StatusController {', '@GetMapping("/status")', 'String status() {', 'return "Line open";', '}', '}', '@Service', '@PostMapping("/status")'],
    joiner: '\n',
    solution: '@RestController\nclass StatusController {\n@GetMapping("/status")\nString status() {\nreturn "Line open";\n}\n}',
    tests: [
      { name: 'GET /status answers', run: async ({ request, assert }) => assert.equal((await request('GET', '/status')).status, 200, 'the status') },
      { name: 'It says Line open', run: async ({ request, assert }) => assert.equal((await request('GET', '/status')).body, 'Line open', 'the text') },
    ],
    hints: ['The label for the class comes first: `@RestController`.', 'Inside the class, `@GetMapping("/status")` goes right above its method.', 'Close the method with one `}` and the class with another.'],
    used: 'Every app on your phone talks to addresses like this one. Netflix alone runs hundreds of small Spring Boot servers that answer them.',
    takeaway: 'An annotation always describes the thing right below it. Most of Spring works this way.',
  },
  {
    id: 'spring-2', mode: 'write',
    story: 'The station screens can’t do much with plain text. They want JSON, with a field for each fact.',
    learn: [
      'A **record** is a small class that only holds data. One line is enough: `record Station(int id, String name) {}`.',
      'Create one with `new`: `new Station(1, "Calder")`. The values go in the same order.',
      'Return a record from a controller, and Spring turns it into JSON for you.',
    ],
    example: 'record Station(int id, String name) {}\n\n@RestController\nclass StationController {\n\n  @GetMapping("/stations/main")\n  Station main() {\n    return new Station(1, "Calder");\n  }\n}',
    task: 'Write a record `Train` with an `int id`, a `String name` and an `int seats`. Answer `GET /trains/featured` with train 1, `Blossom Express`, 320 seats.',
    starter: '// Write the Train record here\n\n\n@RestController\nclass TrainController {\n\n  @GetMapping("/trains/featured")\n  String featured() {\n    return "Blossom Express";\n  }\n}\n',
    solution: 'record Train(int id, String name, int seats) {}\n\n@RestController\nclass TrainController {\n\n  @GetMapping("/trains/featured")\n  Train featured() {\n    return new Train(1, "Blossom Express", 320);\n  }\n}\n',
    tests: [
      { name: 'GET /trains/featured answers', run: async ({ request, assert }) => assert.equal((await request('GET', '/trains/featured')).status, 200, 'the status') },
      { name: 'It sends the train as JSON', run: async ({ request, assert }) => assert.equal((await request('GET', '/trains/featured')).body, { id: 1, name: 'Blossom Express', seats: 320 }, 'the answer') },
    ],
    hints: ['The record is one line: `record Train(int id, String name, int seats) {}`.', 'The method now gives back a train, so change `String featured()` to `Train featured()`.', '`return new Train(1, "Blossom Express", 320);`'],
    used: 'Open the network tab of your browser on any big website. The JSON that comes back was a record or a class on the server a moment ago.',
    takeaway: 'The field names in your record are the field names in the JSON. Rename one and every app that reads it breaks.',
  },
  {
    id: 'spring-3', mode: 'write',
    story: 'A ticket costs 4 crowns per zone, for each adult. The ticket machines send both numbers in the address.',
    learn: [
      'Braces in a path match anything: `/fares/{zones}`. `@PathVariable int zones` hands you that part, already turned into a number.',
      '`@RequestParam` reads what comes after the `?`, as in `/fares/3?adults=2`.',
      'Give it a `defaultValue` for when the caller leaves it out.',
    ],
    example: 'record Box(int width, int height, int area) {}\n\n@RestController\nclass BoxController {\n\n  @GetMapping("/boxes/{width}")\n  Box box(@PathVariable int width,\n          @RequestParam(defaultValue = "1") int height) {\n    return new Box(width, height, width * height);\n  }\n}',
    task: 'Answer `GET /fares/{zones}` with a `Fare`. Read `adults` from the query, and use 1 if it’s missing. `total` is zones × 4 × adults.',
    starter: 'record Fare(int zones, int adults, int total) {}\n\n@RestController\nclass FareController {\n\n  @GetMapping("/fares/{zones}")\n  Fare fare() {\n    return new Fare(0, 0, 0);\n  }\n}\n',
    solution: 'record Fare(int zones, int adults, int total) {}\n\n@RestController\nclass FareController {\n\n  @GetMapping("/fares/{zones}")\n  Fare fare(@PathVariable int zones, @RequestParam(defaultValue = "1") int adults) {\n    return new Fare(zones, adults, zones * 4 * adults);\n  }\n}\n',
    tests: [
      { name: '3 zones for 2 adults', run: async ({ request, assert }) => assert.equal((await request('GET', '/fares/3?adults=2')).body, { zones: 3, adults: 2, total: 24 }, 'the fare') },
      { name: 'One adult when none is given', run: async ({ request, assert }) => assert.equal((await request('GET', '/fares/5')).body, { zones: 5, adults: 1, total: 20 }, 'the fare') },
      { name: 'A zone that isn’t a number is refused', run: async ({ request, assert }) => assert.equal((await request('GET', '/fares/north')).status, 400, 'the status') },
    ],
    hints: ['Both values go in the method’s brackets: `Fare fare( … , … )`.', '`@PathVariable int zones, @RequestParam(defaultValue = "1") int adults`', '`return new Fare(zones, adults, zones * 4 * adults);`'],
    used: '`/users/42/playlists?limit=20` is how Spotify, GitHub and nearly every public API are built: the thing in the path, the wishes behind the question mark.',
    takeaway: 'Use the path for which thing you want, and the query for how you want it.',
  },
  {
    id: 'spring-4', mode: 'write',
    story: 'The price rules keep growing, so they moved to their own class. Now the controller needs to get hold of it.',
    learn: [
      'Controllers talk to the outside world. The rules of the business belong in a **service**, a class marked `@Service`.',
      'You never create a service with `new`. Ask for it in your constructor, and Spring passes it in. This is called **dependency injection**.',
      'An object that Spring creates and shares like this is called a **bean**.',
    ],
    example: '@Service\nclass GreetingService {\n  String greet(String name) {\n    return "Hello, " + name;\n  }\n}\n\n@RestController\nclass GreetingController {\n  private final GreetingService greetings;\n\n  GreetingController(GreetingService greetings) {\n    this.greetings = greetings;\n  }\n\n  @GetMapping("/greet/{name}")\n  String greet(@PathVariable String name) {\n    return greetings.greet(name);\n  }\n}',
    task: 'Make `FareService` a service, ask for it in the constructor of `FareController`, and answer `GET /fares/{zones}` with its `total`.',
    starter: 'class FareService {\n  int total(int zones, int adults) {\n    int perZone = adults >= 10 ? 3 : 4;\n    return zones * perZone * adults;\n  }\n}\n\n@RestController\nclass FareController {\n  private final FareService fares;\n\n  // Ask for the service in a constructor\n\n\n  @GetMapping("/fares/{zones}")\n  int fare(@PathVariable int zones, @RequestParam(defaultValue = "1") int adults) {\n    return 0;\n  }\n}\n',
    solution: '@Service\nclass FareService {\n  int total(int zones, int adults) {\n    int perZone = adults >= 10 ? 3 : 4;\n    return zones * perZone * adults;\n  }\n}\n\n@RestController\nclass FareController {\n  private final FareService fares;\n\n  FareController(FareService fares) {\n    this.fares = fares;\n  }\n\n  @GetMapping("/fares/{zones}")\n  int fare(@PathVariable int zones, @RequestParam(defaultValue = "1") int adults) {\n    return fares.total(zones, adults);\n  }\n}\n',
    tests: [
      { name: '3 zones cost 12', run: async ({ request, assert }) => assert.equal((await request('GET', '/fares/3')).body, 12, 'the total') },
      { name: 'Groups of ten ride cheaper', run: async ({ request, assert }) => assert.equal((await request('GET', '/fares/2?adults=10')).body, 60, 'the total') },
    ],
    rules: [{ test: /^(?![\s\S]*new\s+FareService)/, message: 'The answers are right. Now let Spring create the service: ask for it in the constructor instead of using new.' }],
    hints: ['Put `@Service` on the line above `class FareService`.', 'A constructor has the class’s name and no return type: `FareController(FareService fares) { … }`.', 'Inside it: `this.fares = fares;`. Then return `fares.total(zones, adults)`.'],
    takeaway: 'Because the controller only asks for a service, a test can hand it a fake one. That is the point of injection.',
  },
  {
    id: 'spring-5', mode: 'write', given: [{ name: 'TrainService.java', code: TRAIN_SERVICE }],
    story: 'Someone typed train 99 into the search box, and the server fell over. It should say “not found” instead.',
    learn: [
      'An `Optional<Train>` is a box that holds one train or nothing. It makes you think about the empty case.',
      '`ResponseEntity` lets you choose the status: `ResponseEntity.ok(train)` is 200, and `ResponseEntity.notFound().build()` is 404 with no body.',
      '`isPresent()` asks whether the box is full, and `get()` takes the train out.',
    ],
    example: '@RestController\nclass RoomController {\n  private final Map<Integer, String> rooms = Map.of(1, "Waiting room");\n\n  @GetMapping("/rooms/{id}")\n  ResponseEntity<String> room(@PathVariable int id) {\n    Optional<String> room = Optional.ofNullable(rooms.get(id));\n    if (room.isPresent()) {\n      return ResponseEntity.ok(room.get());\n    }\n    return ResponseEntity.notFound().build();\n  }\n}',
    task: 'Answer `GET /trains/{id}` with the train from `service.find(id)`, or with status 404 if there isn’t one.',
    starter: '@RestController\nclass TrainController {\n  private final TrainService service;\n\n  TrainController(TrainService service) {\n    this.service = service;\n  }\n\n  @GetMapping("/trains/{id}")\n  Train train(@PathVariable int id) {\n    return service.find(id).get();\n  }\n}\n',
    solution: '@RestController\nclass TrainController {\n  private final TrainService service;\n\n  TrainController(TrainService service) {\n    this.service = service;\n  }\n\n  @GetMapping("/trains/{id}")\n  ResponseEntity<Train> train(@PathVariable int id) {\n    Optional<Train> train = service.find(id);\n    if (train.isPresent()) {\n      return ResponseEntity.ok(train.get());\n    }\n    return ResponseEntity.notFound().build();\n  }\n}\n',
    tests: [
      { name: 'Train 2 is found', run: async ({ request, assert }) => { const r = await request('GET', '/trains/2'); assert.equal(r.status, 200, 'the status'); assert.equal(r.body, { id: 2, name: 'Petal', seats: 140 }, 'the train') } },
      { name: 'Train 99 is a 404', run: async ({ request, assert }) => assert.equal((await request('GET', '/trains/99')).status, 404, 'the status') },
    ],
    hints: ['Change what the method gives back to `ResponseEntity<Train>`.', 'Keep the box first: `Optional<Train> train = service.find(id);`, then ask `if (train.isPresent())`.', 'Full: `return ResponseEntity.ok(train.get());`. Empty: `return ResponseEntity.notFound().build();`'],
    takeaway: 'Experienced developers shorten this to `service.find(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build())`. It does the same thing.',
  },
  {
    id: 'spring-6', mode: 'write',
    story: 'Tickets can now be bought from the app. Within an hour someone has ordered zero seats to nowhere.',
    learn: [
      '`@PostMapping` receives new data. `@RequestBody` turns the JSON that was sent into your record.',
      'Put rules on the record’s fields: `@NotBlank` for text that can’t be empty, `@Min(1)` for the smallest number.',
      'Add `@Valid` before `@RequestBody`, and Spring checks the rules for you. Anything wrong is answered with 400.',
    ],
    used: 'Every form you’ve ever sent. The red text beside a field is there for you. The rule on the server is there for everybody who doesn’t use your form.',
    example: 'record NewNote(@NotBlank String text) {}\nrecord Note(int id, String text) {}\n\n@RestController\nclass NoteController {\n  private int nextId = 1;\n\n  @PostMapping("/notes")\n  @ResponseStatus(HttpStatus.CREATED)\n  Note add(@Valid @RequestBody NewNote note) {\n    return new Note(nextId++, note.text());\n  }\n}',
    task: 'Handle `POST /tickets`. `from` and `to` must not be blank, and `seats` must be at least 1. Answer 201 with a `Ticket`, numbered from 1.',
    starter: 'record NewTicket(String from, String to, int seats) {}\nrecord Ticket(int id, String from, String to, int seats) {}\n\n@RestController\nclass TicketController {\n  private int nextId = 1;\n\n  // Handle POST /tickets here\n\n}\n',
    solution: 'record NewTicket(@NotBlank String from, @NotBlank String to, @Min(1) int seats) {}\nrecord Ticket(int id, String from, String to, int seats) {}\n\n@RestController\nclass TicketController {\n  private int nextId = 1;\n\n  @PostMapping("/tickets")\n  @ResponseStatus(HttpStatus.CREATED)\n  Ticket sell(@Valid @RequestBody NewTicket ticket) {\n    return new Ticket(nextId++, ticket.from(), ticket.to(), ticket.seats());\n  }\n}\n',
    tests: [
      { name: 'A good order is created', run: async ({ request, assert }) => { const r = await request('POST', '/tickets', { body: { from: 'Calder', to: 'Westry', seats: 2 } }); assert.equal(r.status, 201, 'the status'); assert.equal(r.body, { id: 1, from: 'Calder', to: 'Westry', seats: 2 }, 'the ticket') } },
      { name: 'Tickets are numbered', run: async ({ request, assert }) => { const body = { from: 'Calder', to: 'Westry', seats: 1 }; await request('POST', '/tickets', { body }); assert.equal((await request('POST', '/tickets', { body })).body?.id, 2, 'the second id') } },
      { name: 'Zero seats is refused', run: async ({ request, assert }) => assert.equal((await request('POST', '/tickets', { body: { from: 'Calder', to: 'Westry', seats: 0 } })).status, 400, 'the status') },
      { name: 'A blank or missing place is refused', run: async ({ request, assert }) => { assert.equal((await request('POST', '/tickets', { body: { from: ' ', to: 'Westry', seats: 1 } })).status, 400, 'the status for a blank from'); assert.equal((await request('POST', '/tickets', { body: { from: 'Calder', seats: 1 } })).status, 400, 'the status with no to') } },
    ],
    hints: ['Label the fields in the record: `@NotBlank String from, @NotBlank String to, @Min(1) int seats`.', 'Above the method go `@PostMapping("/tickets")` and `@ResponseStatus(HttpStatus.CREATED)`.', '`Ticket sell(@Valid @RequestBody NewTicket ticket) { return new Ticket(nextId++, ticket.from(), ticket.to(), ticket.seats()); }`'],
    takeaway: 'Without `@Valid`, the rules on your record are only decoration. Forgetting it is a very common bug.',
  },
  {
    id: 'spring-7', mode: 'write', given: [{ name: 'Trip.java', code: TRIP }, { name: 'SeedData.java', code: TRIP_SEED }],
    story: 'The trips now live in a database. The control room wants the late ones on its wall, worst first.',
    learn: [
      'A class marked `@Entity` is stored in a table. Each object is one row.',
      'Extend `JpaRepository<Trip, Long>` and Spring writes the everyday methods for you: `save`, `findAll`, `findById` and more.',
      'It even reads your method names. `findByDestination(String destination)` becomes a query. You can add `GreaterThan`, `And` and `OrderBy…Desc`.',
    ],
    used: 'In most Spring projects, more than half of the questions to the database are written like this. For the rest there’s `@Query`, and you’ll meet it soon.',
    example: '@Entity\nclass Book {\n  @Id\n  @GeneratedValue\n  private Long id;\n  private String title;\n  private int pages;\n\n  public Long getId() { return id; }\n  public String getTitle() { return title; }\n  public int getPages() { return pages; }\n}\n\ninterface BookRepository extends JpaRepository<Book, Long> {\n  List<Book> findByPagesLessThanOrderByTitleAsc(int pages);\n}',
    task: 'Add a method to `TripRepository` that finds trips with a `delayMin` greater than a number, highest delay first. Use it to answer `GET /trips/late` with every trip more than 10 minutes late.',
    starter: 'interface TripRepository extends JpaRepository<Trip, Long> {\n  \n}\n\n@RestController\nclass TripController {\n  private final TripRepository trips;\n\n  TripController(TripRepository trips) {\n    this.trips = trips;\n  }\n\n  @GetMapping("/trips/late")\n  List<Trip> late() {\n    return trips.findAll();\n  }\n}\n',
    solution: 'interface TripRepository extends JpaRepository<Trip, Long> {\n  List<Trip> findByDelayMinGreaterThanOrderByDelayMinDesc(int delayMin);\n}\n\n@RestController\nclass TripController {\n  private final TripRepository trips;\n\n  TripController(TripRepository trips) {\n    this.trips = trips;\n  }\n\n  @GetMapping("/trips/late")\n  List<Trip> late() {\n    return trips.findByDelayMinGreaterThanOrderByDelayMinDesc(10);\n  }\n}\n',
    tests: [
      { name: 'Only the late trips', run: async ({ request, assert }) => { const r = await request('GET', '/trips/late'); assert.equal(r.status, 200, 'the status'); assert.equal(r.body.map(t => t.destination).sort(), ['Northam', 'Port Ellis', 'Westry'], 'the destinations') } },
      { name: 'Worst first', run: async ({ request, assert }) => assert.equal((await request('GET', '/trips/late')).body.map(t => t.delayMin), [41, 27, 12], 'the delays') },
    ],
    hints: ['Start with `findByDelayMin`, then say how to compare: `GreaterThan`.', 'Sorting goes at the end of the name: `OrderByDelayMinDesc`.', '`List<Trip> findByDelayMinGreaterThanOrderByDelayMinDesc(int delayMin);`'],
    takeaway: 'Misspell a field in the name and the app refuses to start. That’s a good thing: you find out before your users do.',
  },
  {
    id: 'spring-8', mode: 'write',
    given: [
      { name: 'TrainNotFoundException.java', code: 'class TrainNotFoundException extends RuntimeException {\n  TrainNotFoundException(int id) {\n    super("No train with id " + id);\n  }\n}\n' },
      { name: 'TrainController.java', code: 'record Train(int id, String name) {}\n\n@RestController\nclass TrainController {\n  private final Map<Integer, Train> trains = Map.of(\n      1, new Train(1, "Blossom Express"),\n      2, new Train(2, "Petal"));\n\n  private Train require(int id) {\n    if (!trains.containsKey(id)) {\n      throw new TrainNotFoundException(id);\n    }\n    return trains.get(id);\n  }\n\n  @GetMapping("/trains/{id}")\n  Train train(@PathVariable int id) {\n    return require(id);\n  }\n\n  @GetMapping("/trains/{id}/name")\n  String name(@PathVariable int id) {\n    return require(id).name();\n  }\n}\n' },
    ],
    story: 'Twelve controllers now check for missing trains, each in its own way. The app developers want one answer, always in the same shape.',
    learn: [
      'Let your code **throw** an exception when something is wrong, and turn it into an answer somewhere else.',
      'A class marked `@RestControllerAdvice` watches over every controller. A method marked `@ExceptionHandler` in it catches one kind of exception.',
      'What it returns becomes the answer. `Map.of("error", "…")` turns into `{ "error": "…" }`.',
    ],
    used: 'Any API you’ll ever work on has a class like this one, mostly called `GlobalExceptionHandler`. When you join a team, read it first: it tells you all that can go wrong.',
    example: 'class GateClosedException extends RuntimeException {\n  GateClosedException(String gate) {\n    super(gate + " is closed");\n  }\n}\n\n@RestControllerAdvice\nclass GateErrors {\n\n  @ExceptionHandler\n  @ResponseStatus(HttpStatus.CONFLICT)\n  Map<String, String> closed(GateClosedException e) {\n    return Map.of("error", e.getMessage());\n  }\n}',
    task: 'When any controller throws a `TrainNotFoundException`, answer 404 with its message, as in `{ "error": "No train with id 9" }`.',
    starter: '// TrainController already throws the exception.\n// Catch it here.\n\nclass ApiErrors {\n\n}\n',
    solution: '@RestControllerAdvice\nclass ApiErrors {\n\n  @ExceptionHandler\n  @ResponseStatus(HttpStatus.NOT_FOUND)\n  Map<String, String> missing(TrainNotFoundException e) {\n    return Map.of("error", e.getMessage());\n  }\n}\n',
    tests: [
      { name: 'A missing train is a 404', run: async ({ request, assert }) => { const r = await request('GET', '/trains/9'); assert.equal(r.status, 404, 'the status'); assert.equal(r.body, { error: 'No train with id 9' }, 'the answer') } },
      { name: 'It works for every route', run: async ({ request, assert }) => { const r = await request('GET', '/trains/12/name'); assert.equal(r.status, 404, 'the status'); assert.equal(r.body, { error: 'No train with id 12' }, 'the answer') } },
      { name: 'Trains that exist still work', run: async ({ request, assert }) => assert.equal((await request('GET', '/trains/2')).body, { id: 2, name: 'Petal' }, 'the train') },
    ],
    hints: ['Put `@RestControllerAdvice` above the class.', 'The method takes the exception it handles: `missing(TrainNotFoundException e)`. Above it go `@ExceptionHandler` and `@ResponseStatus(HttpStatus.NOT_FOUND)`.', 'Return `Map.of("error", e.getMessage())`, so the return type is `Map<String, String>`.'],
    takeaway: 'Controllers stay short, and every error looks the same to the people using your API.',
  },
  {
    id: 'spring-9', mode: 'write',
    given: [
      { name: 'Wallet.java', code: '@Entity\nclass Wallet {\n  @Id\n  private String owner;\n  private int points;\n\n  protected Wallet() {}\n\n  Wallet(String owner, int points) {\n    this.owner = owner;\n    this.points = points;\n  }\n\n  void add(int change) { points = points + change; }\n\n  public String getOwner() { return owner; }\n  public int getPoints() { return points; }\n}\n\ninterface WalletRepository extends JpaRepository<Wallet, String> {}\n' },
      { name: 'WalletController.java', code: 'record Move(String from, String to, int points) {}\n\n@RestController\nclass WalletController {\n  private final PointsService service;\n  private final WalletRepository wallets;\n\n  WalletController(PointsService service, WalletRepository wallets) {\n    this.service = service;\n    this.wallets = wallets;\n    wallets.save(new Wallet("Amara", 1240));\n    wallets.save(new Wallet("Dev", 480));\n  }\n\n  @GetMapping("/wallets/{owner}")\n  int points(@PathVariable String owner) {\n    return wallets.findById(owner).orElseThrow().getPoints();\n  }\n\n  @PostMapping("/moves")\n  void move(@RequestBody Move move) {\n    service.move(move.from(), move.to(), move.points());\n  }\n\n  @ExceptionHandler\n  @ResponseStatus(HttpStatus.NOT_FOUND)\n  String missing(NoSuchElementException e) { return "No such wallet"; }\n\n  @ExceptionHandler\n  @ResponseStatus(HttpStatus.CONFLICT)\n  String refused(IllegalStateException e) { return e.getMessage(); }\n}\n' },
    ],
    story: 'Amara sent 300 points to a friend and mistyped the name. The points left Amara’s wallet, and never arrived anywhere.',
    used: 'Moving money, placing an order, closing an account: each of them changes several rows, and half of it would be worse than nothing. That’s the main reason why banks still love databases with transactions.',
    learn: [
      '`@Transactional` on a method makes its database work all or nothing. If the method throws a `RuntimeException`, Spring undoes every change.',
      '`findById(name).orElseThrow()` gives you the wallet, or throws if there isn’t one.',
      'Stop the method yourself with `throw new IllegalStateException("why")`. Inside a transaction, that undoes everything too.',
    ],
    example: '@Service\nclass SeatService {\n  private int free = 3;\n\n  @Transactional\n  void reserve(int seats) {\n    if (seats > free) {\n      throw new IllegalStateException("Only " + free + " seats left");\n    }\n    free = free - seats;\n  }\n}',
    task: 'Make `move` all or nothing. Also, if the sender would drop below 0 points, throw an `IllegalStateException`.',
    starter: '@Service\nclass PointsService {\n  private final WalletRepository wallets;\n\n  PointsService(WalletRepository wallets) {\n    this.wallets = wallets;\n  }\n\n  void move(String from, String to, int points) {\n    Wallet sender = wallets.findById(from).orElseThrow();\n    sender.add(-points);\n    wallets.save(sender);\n\n    Wallet receiver = wallets.findById(to).orElseThrow();\n    receiver.add(points);\n    wallets.save(receiver);\n  }\n}\n',
    solution: '@Service\nclass PointsService {\n  private final WalletRepository wallets;\n\n  PointsService(WalletRepository wallets) {\n    this.wallets = wallets;\n  }\n\n  @Transactional\n  void move(String from, String to, int points) {\n    Wallet sender = wallets.findById(from).orElseThrow();\n    sender.add(-points);\n    if (sender.getPoints() < 0) {\n      throw new IllegalStateException("Not enough points");\n    }\n    wallets.save(sender);\n\n    Wallet receiver = wallets.findById(to).orElseThrow();\n    receiver.add(points);\n    wallets.save(receiver);\n  }\n}\n',
    tests: [
      { name: 'Points move across', run: async ({ request, assert }) => { await request('POST', '/moves', { body: { from: 'Amara', to: 'Dev', points: 300 } }); assert.equal((await request('GET', '/wallets/Amara')).body, 940, 'Amara’s points'); assert.equal((await request('GET', '/wallets/Dev')).body, 780, 'Dev’s points') } },
      { name: 'A mistyped name costs nothing', run: async ({ request, assert }) => { assert.equal((await request('POST', '/moves', { body: { from: 'Amara', to: 'Dave', points: 300 } })).status, 404, 'the status'); assert.equal((await request('GET', '/wallets/Amara')).body, 1240, 'Amara’s points afterwards') } },
      { name: 'Nobody can go below zero', run: async ({ request, assert }) => { assert.equal((await request('POST', '/moves', { body: { from: 'Dev', to: 'Amara', points: 9000 } })).status, 409, 'the status'); assert.equal((await request('GET', '/wallets/Dev')).body, 480, 'Dev’s points afterwards') } },
    ],
    rules: [{ test: /@Transactional/, message: 'The points are safe in these checks. A crash between the two saves would still lose them, so mark the method @Transactional.' }],
    hints: ['Put `@Transactional` on the line above `void move`.', 'After taking the points, look at what’s left: `if (sender.getPoints() < 0) { … }`.', 'Inside the `if`: `throw new IllegalStateException("Not enough points");`'],
    takeaway: '`@Transactional` only works when another bean calls the method. If a class calls its own method, Spring never sees it.',
  },
  {
    id: 'spring-10', mode: 'write',
    given: [
      { name: 'Trip.java', code: '@Entity\nclass Trip {\n  @Id\n  @GeneratedValue(strategy = GenerationType.IDENTITY)\n  private Long id;\n  private String destination;\n  private int seatsLeft;\n  @Version\n  private int version;\n\n  protected Trip() {}\n\n  Trip(String destination, int seatsLeft) {\n    this.destination = destination;\n    this.seatsLeft = seatsLeft;\n  }\n\n  void take(int seats) { seatsLeft = seatsLeft - seats; }\n\n  public Long getId() { return id; }\n  public String getDestination() { return destination; }\n  public int getSeatsLeft() { return seatsLeft; }\n}\n\ninterface TripRepository extends JpaRepository<Trip, Long> {}\n' },
      { name: 'Booking.java', code: '@Entity\nclass Booking {\n  @Id\n  @GeneratedValue(strategy = GenerationType.IDENTITY)\n  private Long id;\n  private Long tripId;\n  private String passenger;\n  private int seats;\n\n  protected Booking() {}\n\n  Booking(Long tripId, String passenger, int seats) {\n    this.tripId = tripId;\n    this.passenger = passenger;\n    this.seats = seats;\n  }\n\n  public Long getId() { return id; }\n  public Long getTripId() { return tripId; }\n  public String getPassenger() { return passenger; }\n  public int getSeats() { return seats; }\n}\n\ninterface BookingRepository extends JpaRepository<Booking, Long> {}\n' },
      { name: 'SeedData.java', code: '@Component\nclass SeedData implements CommandLineRunner {\n  private final TripRepository trips;\n\n  SeedData(TripRepository trips) {\n    this.trips = trips;\n  }\n\n  public void run(String... args) {\n    trips.save(new Trip("Blossom Festival", 5));\n    trips.save(new Trip("Calder", 80));\n  }\n}\n' },
      { name: 'TooLate.java', code: '/** Two people wanted the same seats at the same moment. The second one hears about it. */\n@RestControllerAdvice\nclass TooLate {\n  @ExceptionHandler\n  @ResponseStatus(HttpStatus.CONFLICT)\n  Map<String, String> tooLate(OptimisticLockingFailureException e) {\n    return Map.of("error", "Somebody was faster");\n  }\n}\n' },
    ],
    story: 'It’s Sunday, seven in the morning. You’ve been up all night, but everything is running. At ten, the Blossom Festival opens its gates, and only one thing is still missing: the booking office for the very last train. Five seats are left, and thousands of people want them. This one is yours, from the first line to the last.',
    used: 'Concerts, flights, tables in a restaurant, appointments at the doctor: behind each of these buttons is a small booking office with the same three layers, and the same worry about the last seat.',
    learn: [
      'There’s nothing new in here. It’s everything you know, on one page: the controller reads the request, the service decides, and the repositories store.',
      '`throw new ResponseStatusException(HttpStatus.CONFLICT)` answers with that status straight away. 409 (conflict) means “fine request, but not possible right now”.',
      '`orElseThrow` can throw what you choose: `.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND))`.',
      '`Trip` has a `@Version`, and `TooLate` makes a 409 of it. So two people can’t get the same seat, as long as taking the seats and saving the booking is **one** transaction.',
    ],
    example: '@Service\nclass LockerService {\n  private final Map<Integer, String> lockers = new HashMap<>(Map.of(1, "empty", 2, "taken"));\n\n  @Transactional\n  String rent(int id) {\n    String state = Optional.ofNullable(lockers.get(id))\n        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));\n    if (state.equals("taken")) {\n      throw new ResponseStatusException(HttpStatus.CONFLICT);\n    }\n    lockers.put(id, "taken");\n    return "Locker " + id + " is yours";\n  }\n}',
    task: 'Handle `POST /trips/{id}/bookings` with `{ passenger, seats }`. A blank passenger or fewer than 1 seat is a 400, an unknown trip a 404, and too few seats left a 409. Otherwise take the seats from the trip, save a `Booking` and answer 201 with it.',
    starter: 'record NewBooking(String passenger, int seats) {}\n\n@Service\nclass BookingService {\n  private final TripRepository trips;\n  private final BookingRepository bookings;\n\n  BookingService(TripRepository trips, BookingRepository bookings) {\n    this.trips = trips;\n    this.bookings = bookings;\n  }\n\n  Booking book(Long tripId, NewBooking request) {\n    // Find the trip, check the seats, take them, save the booking\n    return null;\n  }\n}\n\n@RestController\nclass TripController {\n  private final TripRepository trips;\n  private final BookingService service;\n\n  TripController(TripRepository trips, BookingService service) {\n    this.trips = trips;\n    this.service = service;\n  }\n\n  @GetMapping("/trips/{id}")\n  ResponseEntity<Trip> trip(@PathVariable Long id) {\n    return ResponseEntity.of(trips.findById(id));\n  }\n\n  // Handle POST /trips/{id}/bookings here\n\n}\n',
    solution: 'record NewBooking(@NotBlank String passenger, @Min(1) int seats) {}\n\n@Service\nclass BookingService {\n  private final TripRepository trips;\n  private final BookingRepository bookings;\n\n  BookingService(TripRepository trips, BookingRepository bookings) {\n    this.trips = trips;\n    this.bookings = bookings;\n  }\n\n  @Transactional\n  Booking book(Long tripId, NewBooking request) {\n    Trip trip = trips.findById(tripId)\n        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));\n    if (trip.getSeatsLeft() < request.seats()) {\n      throw new ResponseStatusException(HttpStatus.CONFLICT);\n    }\n    trip.take(request.seats());\n    trips.save(trip);\n    return bookings.save(new Booking(tripId, request.passenger(), request.seats()));\n  }\n}\n\n@RestController\nclass TripController {\n  private final TripRepository trips;\n  private final BookingService service;\n\n  TripController(TripRepository trips, BookingService service) {\n    this.trips = trips;\n    this.service = service;\n  }\n\n  @GetMapping("/trips/{id}")\n  ResponseEntity<Trip> trip(@PathVariable Long id) {\n    return ResponseEntity.of(trips.findById(id));\n  }\n\n  @PostMapping("/trips/{id}/bookings")\n  @ResponseStatus(HttpStatus.CREATED)\n  Booking book(@PathVariable Long id, @Valid @RequestBody NewBooking request) {\n    return service.book(id, request);\n  }\n}\n',
    tests: [
      { name: 'A booking is saved', run: async ({ request, assert }) => { const r = await request('POST', '/trips/1/bookings', { body: { passenger: 'Elin', seats: 2 } }); assert.equal(r.status, 201, 'the status'); assert.equal(r.body, { id: 1, tripId: 1, passenger: 'Elin', seats: 2 }, 'the booking') } },
      { name: 'The seats are taken from the trip', run: async ({ request, assert }) => { await request('POST', '/trips/1/bookings', { body: { passenger: 'Elin', seats: 2 } }); assert.equal((await request('GET', '/trips/1')).body?.seatsLeft, 3, 'the seats left') } },
      { name: 'The last seat can’t be sold twice', run: async ({ request, assert }) => { await request('POST', '/trips/1/bookings', { body: { passenger: 'Elin', seats: 5 } }); assert.equal((await request('POST', '/trips/1/bookings', { body: { passenger: 'Ben', seats: 1 } })).status, 409, 'the status'); assert.equal((await request('GET', '/trips/1')).body?.seatsLeft, 0, 'the seats left') } },
      { name: 'Bad orders are a 400', run: async ({ request, assert }) => { assert.equal((await request('POST', '/trips/1/bookings', { body: { passenger: '', seats: 1 } })).status, 400, 'the status with no passenger'); assert.equal((await request('POST', '/trips/1/bookings', { body: { passenger: 'Elin', seats: 0 } })).status, 400, 'the status for 0 seats') } },
      { name: 'An unknown trip is a 404', run: async ({ request, assert }) => assert.equal((await request('POST', '/trips/77/bookings', { body: { passenger: 'Elin', seats: 1 } })).status, 404, 'the status') },
      { name: 'Two people, the last five seats, the same moment', given: 'Elin and Ben both want all five seats, and click at the same time.', hereOnly: true, run: t => t.atOnce({
        callers: [['Elin', u => u.http('POST', '/trips/1/bookings', { body: { passenger: 'Elin', seats: 5 } })], ['Ben', u => u.http('POST', '/trips/1/bookings', { body: { passenger: 'Ben', seats: 5 } })]],
        judge: replies => { const said = replies.map(r => r.status).sort().join(' and '); return said === '201 and 409' ? null : `One of them should get a 201 and the other one a 409, but they got ${said}` },
      }) },
    ],
    hints: ['Start with the record’s rules, `@NotBlank` and `@Min(1)`, and a controller method that calls `service.book(id, request)`.', 'In the service: find the trip with `orElseThrow`, then `if (trip.getSeatsLeft() < request.seats())` throw a `CONFLICT`.', 'Finish with `trip.take(request.seats());`, `trips.save(trip);` and `return bookings.save(new Booking(tripId, request.passenger(), request.seats()));`'],
    takeaway: 'A thin controller, a careful service, and repositories that write themselves. That’s how most services at work look, big or small. The gates are open. Enjoy the festival!',
  },
]

export default levels
