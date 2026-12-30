// The test of module 8.
import { ask, asks, gives } from '../../checks.js'
import { file } from './parts.js'

const conflicts = (...types) => file('ApiErrors.java', `@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler${types.length > 1 ? `({${types.map(t => `${t}.class`).join(', ')}})` : ''}
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> notNow(${types.length > 1 ? 'RuntimeException' : types[0]} e) {
    return Map.of("error", String.valueOf(e.getMessage()));
  }
}
`)

export default {
  questions: [
    ask('What does `@Transactional` promise?', ['All database changes of the method happen, or none of them', 'The method runs faster', 'Only one person can call the method at a time', 'The method is tried again if it fails'], 'If the method throws a `RuntimeException`, everything it changed is undone.'),
    ask('The method below has no `@Transactional`. The second `save` throws. What’s in the table?', ['The first change', 'Neither change', 'Both changes', 'The row is locked'], 'Without a transaction around both, each `save` is finished on its own. That’s how points vanish.', 'sender.add(-50);\nwallets.save(sender);\nreceiver.add(50);\nwallets.save(receiver);'),
    ask('This method never calls `save`. What happens to the change?', ['It’s written when the method ends', 'It’s lost', 'It’s written the next time somebody calls `save`', 'The app doesn’t start'], 'Inside a transaction, Spring watches the entities it loaded, and writes down what changed.', '@Transactional\nvoid rename(Long id, String name) {\n  Trip trip = trips.findById(id).orElseThrow();\n  trip.setName(name);\n}'),
    ask('A class calls its own `@Transactional` method: `this.move(…)`. What happens?', ['Spring never sees the call, so there’s no transaction', 'It works as always', 'Two transactions start', 'Java refuses to compile it'], 'Spring adds the transaction around calls that come from another bean.'),
    ask('What does `@Version` protect you from?', ['Two people changing the same row at once, and the second wiping out the first', 'Old versions of the app', 'Saving the same object twice', 'Slow queries'], 'Spring checks that the row still has the version it read. If not, somebody else was faster.'),
    ask('Why isn’t `if (seatsLeft > 0)` enough against double bookings?', ['Two requests can both check before either of them writes', '`seatsLeft` could be `null`', 'The database can’t compare numbers', 'It’s too slow'], 'Between checking and writing there’s a moment, and that’s enough.'),
    ask('A payment service is called inside a transaction, and then the method throws. What about the payment?', ['It stays: only database changes are undone', 'It’s undone too', 'It’s paid twice', 'It waits until the next transaction'], 'A transaction covers your database. Emails, payments and other servers can’t be rolled back.'),
    ask('Why store an enum as `EnumType.STRING`?', ['A word keeps its meaning if you add or reorder values', 'It takes less space', 'Numbers aren’t allowed in enums', 'It makes the enum longer'], 'As a number, `BOARDED` would be 1. Put a new value in front of it, and all old rows mean something else.'),
    ask('What’s wrong with `booking.setStatus(CANCELLED)`?', ['Any code can call it, and skip the rules', 'It doesn’t compile', 'It’s slower than `cancel()`', 'Nothing, it’s the better way'], 'A method `cancel()` can check first whether cancelling is allowed, and give the seats back too.'),
    ask('A customer reads “Somebody was faster. Please try again.” Which status came with it?', ['409', '400', '404', '500'], 'The request was fine, but the seat changed in the meantime. That’s a conflict.'),
    ask('The card is refused, and `CardRefused extends Exception`. Is the bed still taken?', ['Yes: with a checked exception, everything so far is saved', 'No: each exception undoes everything', 'No: nothing is saved before the method ends', 'It depends on the database'], 'Only a `RuntimeException` undoes things by itself. For all others you need `rollbackFor`, or you make it a `RuntimeException`.', '@Transactional\npublic void book(Long id) throws CardRefused {\n  beds.findById(id).orElseThrow().take();\n  bank.charge(id);\n}'),
    ask('An attempt should be written down, even if everything else is undone. How do you call the method that does it?', ['In another bean, with `REQUIRES_NEW`', 'In the same class, with `REQUIRES_NEW`', 'In another bean, with `MANDATORY`', 'At the end, after the exception'], 'It needs a transaction of its own, and Spring can only begin one if the call comes from another bean.'),
    ask('What does `Propagation.MANDATORY` say?', ['Somebody else must have begun a transaction already', 'There must be a new transaction each time', 'The method must be called at least once', 'The transaction mustn’t be undone'], 'It’s for methods that do only half of a job, like one line in the books.'),
    ask('Both methods are `@Transactional`. What happens at the end of `order`?', ['Everything is undone, with an `UnexpectedRollbackException`', 'The order is saved without the points', 'Both are saved', 'The points are given a second time'], '`give` has joined the same transaction, and spoilt it. Catching the error doesn’t repair that any more.', '@Transactional\npublic void order(Long id) {\n  orders.save(new Order(id));\n  try {\n    points.give(id); // throws\n  } catch (RuntimeException e) {\n    log.warn("No points", e);\n  }\n}'),
    ask('A concert goes on sale, and 3,000 people want the same row at once. What suits better than `@Version`?', ['A lock: `@Lock(PESSIMISTIC_WRITE)`, so they queue', 'Nothing: `@Version` always suits best', '`synchronized` above the method', 'No transaction at all'], 'With `@Version`, nearly everybody fails and tries again, over and over. And `synchronized` only works as long as there’s just one server.'),
    ask('Ada moves money from 1 to 2, and Bo from 2 to 1. Now and then, one of them gets a deadlock. What helps?', ['Always lock the account with the smaller number first', 'Lock both accounts twice', 'Longer timeouts', 'A bigger pool of connections'], 'If everybody takes the locks in the same order, nobody holds what the other one is waiting for.'),
    ask('An app sends an order, loses the connection, and sends it again. How do you avoid two pizzas?', ['The app sends a key along, and the server knows it already', 'The server refuses orders for the same pizza', 'The app never sends anything twice', '`@Transactional` takes care of it'], 'The app can’t know whether the first one has arrived. So it has to be able to try again without doing harm.'),
    ask('Why does a ledger write a new line to repair a mistake, instead of changing the old one?', ['So that everybody can see later what happened', 'Because rows can’t be changed', 'Because that’s faster', 'So that the ids have no gaps'], 'The balance is only as good as the lines below it. If they can change, nobody can trust them.'),
    ask('All ten connections are taken, although the database has nothing to do. What’s the most likely reason?', ['A slow call to another server, inside of a transaction', 'Too many tables', 'A missing index', 'The app has too much memory'], 'The transaction keeps its connection while the method waits for something that isn’t the database at all.'),
    ask('A report asks three questions, and others go on selling in between. The numbers don’t fit together. What does the report need?', ['`isolation = Isolation.SERIALIZABLE`', 'Only `@Transactional`: it always sees a single moment', '`propagation = Propagation.NEVER`', '`@Version` on all entities'], 'Then it’s as if the report were alone, and all three answers are from the same moment. Usually, each question sees what’s certain when it’s asked.'),
  ],
  tasks: [
    { name: 'Out of flour', task: 'Write `KitchenService.bake(List<String> items)`. It uses up one of each item: `pantry.findById(item).orElseThrow()` and then `use()`, which throws when there’s nothing left. If one item is missing, none may be used up.', starter: `@Service
class KitchenService {
  private final PantryRepository pantry;

  KitchenService(PantryRepository pantry) {
    this.pantry = pantry;
  }

  void bake(List<String> items) {

  }
}
`, solution: `@Service
class KitchenService {
  private final PantryRepository pantry;

  KitchenService(PantryRepository pantry) {
    this.pantry = pantry;
  }

  @Transactional
  void bake(List<String> items) {
    for (String item : items) {
      pantry.findById(item).orElseThrow().use();
    }
  }
}
`, given: [file('Jar.java', `@Entity
class Jar {
  @Id
  private String name;
  private int amount;

  protected Jar() {}

  Jar(String name, int amount) {
    this.name = name;
    this.amount = amount;
  }

  void use() {
    if (amount == 0) {
      throw new IllegalStateException("No " + name + " left");
    }
    amount--;
  }

  public int getAmount() { return amount; }
}

interface PantryRepository extends JpaRepository<Jar, String> {}
`), file('Kitchen.java', `@RestController
class Kitchen {
  private final KitchenService service;
  private final PantryRepository pantry;

  Kitchen(KitchenService service, PantryRepository pantry) {
    this.service = service;
    this.pantry = pantry;
    pantry.saveAll(List.of(new Jar("eggs", 6), new Jar("sugar", 2), new Jar("flour", 1)));
  }

  @PostMapping("/bake")
  void bake(@RequestParam List<String> items) {
    service.bake(items);
  }

  @GetMapping("/pantry/{name}")
  int amount(@PathVariable String name) {
    return pantry.findById(name).orElseThrow().getAmount();
  }
}
`), conflicts('IllegalStateException', 'NoSuchElementException')], tests: [asks('A cake uses one of each', ['POST /bake?items=eggs,sugar,flour', {}], ['GET /pantry/eggs', { body: 5 }], ['GET /pantry/flour', { body: 0 }]), asks('Without flour, the eggs stay', ['POST /bake?items=flour', {}], ['POST /bake?items=eggs,flour', { status: 409 }], ['GET /pantry/eggs', { body: 6 }]), asks('An unknown item changes nothing either', ['POST /bake?items=sugar,gold', { status: 409 }], ['GET /pantry/sugar', { body: 2 }])] },
    { name: 'A parcel’s journey', task: 'Finish `Parcel`. Its `status` starts as `PACKED` and is stored as a word. `send()` is allowed only when it’s `PACKED`, `deliver()` only when it’s `SENT`. Otherwise throw an `IllegalStateException`.', starter: `enum ParcelStatus { PACKED, SENT, DELIVERED }

@Entity
class Parcel {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  void send() {}

  void deliver() {}

  public ParcelStatus getStatus() { return null; }
}
`, solution: `enum ParcelStatus { PACKED, SENT, DELIVERED }

@Entity
class Parcel {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Enumerated(EnumType.STRING)
  private ParcelStatus status = ParcelStatus.PACKED;

  void send() {
    step(ParcelStatus.PACKED, ParcelStatus.SENT);
  }

  void deliver() {
    step(ParcelStatus.SENT, ParcelStatus.DELIVERED);
  }

  private void step(ParcelStatus from, ParcelStatus to) {
    if (status != from) {
      throw new IllegalStateException("This parcel is " + status);
    }
    status = to;
  }

  public ParcelStatus getStatus() { return status; }
}
`, given: [file('PostOffice.java', `interface ParcelRepository extends JpaRepository<Parcel, Long> {}

@RestController
class PostOffice {
  private final ParcelRepository parcels;

  PostOffice(ParcelRepository parcels) {
    this.parcels = parcels;
    parcels.save(new Parcel());
  }

  @GetMapping("/parcel")
  ParcelStatus status() {
    return parcels.findById(1L).orElseThrow().getStatus();
  }

  @PostMapping("/parcel/{step}")
  ParcelStatus step(@PathVariable String step) {
    Parcel parcel = parcels.findById(1L).orElseThrow();
    if (step.equals("send")) {
      parcel.send();
    } else {
      parcel.deliver();
    }
    return parcels.save(parcel).getStatus();
  }
}
`), conflicts('IllegalStateException')], rules: [{ test: /EnumType\s*\.\s*STRING/, message: 'The steps are right. The status still has to be stored as a word.' }], tests: [gives('It starts as PACKED', 'GET /parcel', 'PACKED'), asks('Sent, then delivered', ['POST /parcel/send', { body: 'SENT' }], ['POST /parcel/deliver', { body: 'DELIVERED' }], ['GET /parcel', { body: 'DELIVERED' }]), asks('Not delivered before it’s sent', ['POST /parcel/deliver', { status: 409 }], ['GET /parcel', { body: 'PACKED' }]), asks('Not sent twice', ['POST /parcel/send', {}], ['POST /parcel/send', { status: 409 }])] },
    { name: 'The change that got lost', task: '`rename` answers without an error, but the new name is never in the table. Find out why, and repair it. Also, an empty name must be refused with an `IllegalStateException`.', starter: `@Service
class StationService {
  private final StationRepository stations;

  StationService(StationRepository stations) {
    this.stations = stations;
  }

  void rename(Long id, String name) {
    Station station = stations.findById(id).orElseThrow();
    station.setName(name);
  }
}
`, solution: `@Service
class StationService {
  private final StationRepository stations;

  StationService(StationRepository stations) {
    this.stations = stations;
  }

  @Transactional
  void rename(Long id, String name) {
    if (name.isBlank()) {
      throw new IllegalStateException("A station needs a name");
    }
    Station station = stations.findById(id).orElseThrow();
    station.setName(name);
  }
}
`, given: [file('Station.java', `@Entity
class Station {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;

  protected Station() {}

  Station(String name) {
    this.name = name;
  }

  void setName(String name) { this.name = name; }
  public String getName() { return name; }
}

interface StationRepository extends JpaRepository<Station, Long> {}
`), file('StationController.java', `@RestController
class StationController {
  private final StationService service;
  private final StationRepository stations;

  StationController(StationService service, StationRepository stations) {
    this.service = service;
    this.stations = stations;
    stations.save(new Station("Calder"));
  }

  @GetMapping("/station")
  String name() {
    return stations.findById(1L).orElseThrow().getName();
  }

  @PutMapping("/station")
  void rename(@RequestBody Map<String, String> sent) {
    service.rename(1L, sent.get("name"));
  }
}
`), conflicts('IllegalStateException')], tests: [asks('The new name is kept', ['PUT /station', { send: { name: 'Calder Central' } }], ['GET /station', { body: 'Calder Central' }]), asks('It can be changed again', ['PUT /station', { send: { name: 'A' } }], ['PUT /station', { send: { name: 'B' } }], ['GET /station', { body: 'B' }]), asks('A blank name is refused', ['PUT /station', { send: { name: ' ' }, status: 409 }], ['GET /station', { body: 'Calder' }])] },
    { name: 'Two people, one note', task: 'Give `Note` a version, and let `NoteService.change` refuse old ones: if `sent.version()` isn’t the note’s version any more, throw an `IllegalStateException`. Otherwise the text changes.', starter: `@Entity
class Note {
  @Id
  private Long id;
  private String text;

  protected Note() {}

  Note(Long id, String text) {
    this.id = id;
    this.text = text;
  }

  void setText(String text) { this.text = text; }
  public String getText() { return text; }
  public int getVersion() { return 0; }
}

@Service
class NoteService {
  private final NoteRepository notes;

  NoteService(NoteRepository notes) {
    this.notes = notes;
  }

  void change(Long id, Change sent) {

  }
}
`, solution: `@Entity
class Note {
  @Id
  private Long id;
  private String text;
  @Version
  private int version;

  protected Note() {}

  Note(Long id, String text) {
    this.id = id;
    this.text = text;
  }

  void setText(String text) { this.text = text; }
  public String getText() { return text; }
  public int getVersion() { return version; }
}

@Service
class NoteService {
  private final NoteRepository notes;

  NoteService(NoteRepository notes) {
    this.notes = notes;
  }

  @Transactional
  void change(Long id, Change sent) {
    Note note = notes.findById(id).orElseThrow();
    if (note.getVersion() != sent.version()) {
      throw new IllegalStateException("Somebody else changed this note");
    }
    note.setText(sent.text());
  }
}
`, given: [file('NoteController.java', `record Change(String text, int version) {}

interface NoteRepository extends JpaRepository<Note, Long> {}

@RestController
class NoteController {
  private final NoteService service;
  private final NoteRepository notes;

  NoteController(NoteService service, NoteRepository notes) {
    this.service = service;
    this.notes = notes;
    notes.save(new Note(1L, "Buy oil"));
  }

  @GetMapping("/note")
  Map<String, Object> note() {
    Note note = notes.findById(1L).orElseThrow();
    return Map.of("text", note.getText(), "version", note.getVersion());
  }

  @PutMapping("/note")
  void change(@RequestBody Change sent) {
    service.change(1L, sent);
  }
}
`), conflicts('IllegalStateException')], tests: [gives('It starts with version 0', 'GET /note', { text: 'Buy oil', version: 0 }), asks('A change makes it version 1', ['PUT /note', { send: { text: 'Buy oil and bolts', version: 0 } }], ['GET /note', { body: { text: 'Buy oil and bolts', version: 1 } }]), asks('Whoever read the old one is refused', ['PUT /note', { send: { text: 'Buy oil and bolts', version: 0 } }], ['PUT /note', { send: { text: 'Buy tea', version: 0 }, status: 409 }], ['GET /note', { has: { text: 'Buy oil and bolts' } }]), asks('After reading again, it works', ['PUT /note', { send: { text: 'A', version: 0 } }], ['PUT /note', { send: { text: 'B', version: 1 } }], ['GET /note', { body: { text: 'B', version: 2 } }])] },
    { name: 'The alarm that nobody knew about', task: 'Whoever types a wrong code gets a 409, and the attempt should be in the `Diary`. But the diary is always empty, as it’s undone together with everything else. Repair it. The coins of somebody who fails must still be given back.', file: 'Diary.java', starter: `@Service
class Diary {
  private final AttemptRepository attempts;

  Diary(AttemptRepository attempts) {
    this.attempts = attempts;
  }

  @Transactional
  public void write(String who) {
    attempts.save(new Attempt(who));
  }
}
`, solution: `@Service
class Diary {
  private final AttemptRepository attempts;

  Diary(AttemptRepository attempts) {
    this.attempts = attempts;
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void write(String who) {
    attempts.save(new Attempt(who));
  }
}
`, given: [file('Locker.java', `@Entity
class Attempt {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String who;

  protected Attempt() {}

  Attempt(String who) { this.who = who; }

  public String getWho() { return who; }
}

interface AttemptRepository extends JpaRepository<Attempt, Long> {}

@Entity
class Guest {
  @Id
  private String name;
  private int coins;

  protected Guest() {}

  Guest(String name, int coins) {
    this.name = name;
    this.coins = coins;
  }

  void pay() { coins--; }
  public int getCoins() { return coins; }
}

interface GuestRepository extends JpaRepository<Guest, String> {}
`), file('Lockers.java', `@Service
class Lockers {
  private final GuestRepository guests;
  private final Diary diary;

  Lockers(GuestRepository guests, Diary diary) {
    this.guests = guests;
    this.diary = diary;
    guests.save(new Guest("Ada", 5));
  }

  @Transactional
  public String open(String who, int code) {
    guests.findById(who).orElseThrow().pay();
    if (code != 4711) {
      diary.write(who);
      throw new IllegalStateException("That's not the code");
    }
    return "Open";
  }
}

@RestController
class LockerController {
  private final Lockers lockers;
  private final GuestRepository guests;
  private final AttemptRepository attempts;

  LockerController(Lockers lockers, GuestRepository guests, AttemptRepository attempts) {
    this.lockers = lockers;
    this.guests = guests;
    this.attempts = attempts;
  }

  @PostMapping("/open")
  String open(@RequestParam String who, @RequestParam int code) {
    return lockers.open(who, code);
  }

  @GetMapping("/coins/{who}")
  int coins(@PathVariable String who) {
    return guests.findById(who).orElseThrow().getCoins();
  }

  @GetMapping("/attempts")
  List<String> attempts() {
    return attempts.findAll(Sort.by("id")).stream().map(Attempt::getWho).toList();
  }
}
`), conflicts('IllegalStateException')], tests: [asks('With the right code it opens, for one coin', ['POST /open?who=Ada&code=4711', { body: 'Open' }], ['GET /coins/Ada', { body: 4 }], ['GET /attempts', { body: [] }]), asks('A wrong code is in the diary', ['POST /open?who=Ada&code=1234', { status: 409 }], ['POST /open?who=Ada&code=1235', { status: 409 }], ['GET /attempts', { body: ['Ada', 'Ada'] }]), asks('And the coin comes back', ['POST /open?who=Ada&code=1234', { status: 409 }], ['GET /coins/Ada', { body: 5 }])] },
    { name: 'One pizza, please', task: 'Write `Kitchen.order(String key, String pizza)`. If the key is new, save an order and return its number. If there’s an order with this key already, return the number of that one, and save nothing.', file: 'Kitchen.java', starter: `interface PizzaRepository extends JpaRepository<PizzaOrder, Long> {
}

@Service
class Kitchen {
  private final PizzaRepository pizzas;

  Kitchen(PizzaRepository pizzas) {
    this.pizzas = pizzas;
  }

  @Transactional
  public Long order(String key, String pizza) {
    return pizzas.save(new PizzaOrder(key, pizza)).getId();
  }
}
`, solution: `interface PizzaRepository extends JpaRepository<PizzaOrder, Long> {
  Optional<PizzaOrder> findByOrderKey(String orderKey);
}

@Service
class Kitchen {
  private final PizzaRepository pizzas;

  Kitchen(PizzaRepository pizzas) {
    this.pizzas = pizzas;
  }

  @Transactional
  public Long order(String key, String pizza) {
    return pizzas.findByOrderKey(key)
        .orElseGet(() -> pizzas.save(new PizzaOrder(key, pizza)))
        .getId();
  }
}
`, given: [file('PizzaOrder.java', `@Entity
class PizzaOrder {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(unique = true)
  private String orderKey;
  private String pizza;

  protected PizzaOrder() {}

  PizzaOrder(String orderKey, String pizza) {
    this.orderKey = orderKey;
    this.pizza = pizza;
  }

  public Long getId() { return id; }
  public String getPizza() { return pizza; }
}
`), file('PizzaController.java', `@RestController
class PizzaController {
  private final Kitchen kitchen;
  private final PizzaRepository pizzas;

  PizzaController(Kitchen kitchen, PizzaRepository pizzas) {
    this.kitchen = kitchen;
    this.pizzas = pizzas;
  }

  @PostMapping("/pizzas/{key}")
  Long order(@PathVariable String key, @RequestParam String pizza) {
    return kitchen.order(key, pizza);
  }

  @GetMapping("/pizzas")
  List<String> all() {
    return pizzas.findAll(Sort.by("id")).stream().map(PizzaOrder::getPizza).toList();
  }
}
`)], tests: [asks('Two keys are two pizzas', ['POST /pizzas/a?pizza=Margherita', { body: 1 }], ['POST /pizzas/b?pizza=Margherita', { body: 2 }], ['GET /pizzas', { body: ['Margherita', 'Margherita'] }]), asks('The same key twice is one pizza', ['POST /pizzas/a?pizza=Funghi', { body: 1 }], ['POST /pizzas/a?pizza=Funghi', { body: 1 }], ['GET /pizzas', { body: ['Funghi'] }]), asks('Also when another one came in between', ['POST /pizzas/a?pizza=Funghi', { body: 1 }], ['POST /pizzas/b?pizza=Verdura', { body: 2 }], ['POST /pizzas/a?pizza=Funghi', { body: 1 }], ['GET /pizzas', { body: ['Funghi', 'Verdura'] }])] },
  ],
}
