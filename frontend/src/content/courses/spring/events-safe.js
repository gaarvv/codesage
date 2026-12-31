// Module 14, the next stops: ticking off only what's done, the outbox, dead letters, and a waiting room of its own for what fails.
import { telling } from '../../checks.js'
import { talk } from '../../talk.js'
import { kafkaFiles, said, settled } from './events-start.js'
import { among, askedOnly, file } from './parts.js'

const MANUAL = `# We tick off events ourselves, with an Acknowledgment
spring.kafka.listener.ack-mode=manual
`
const bag = (id, street = 'Elm Street') => t => t.tell('bags', street, { id, street, guest: 'Ann' })
const tours = (...want) => ['GET /tours', { that: ({ body }) => {
  const got = body.map(b => [...b].sort().join(' + '))
  return JSON.stringify(got) === JSON.stringify(want) ? null : `The van drove ${got.length ? got.map(g => `(${g})`).join(', then ') : 'nowhere'}. It should have been ${want.length ? want.map(g => `(${g})`).join(', then ') : 'nowhere, as it isn’t full'}.`
} }]

const IMPATIENT = `# If Kafka isn't there, send() gives up after a second, and not after a whole minute
spring.kafka.producer.properties.max.block.ms=1000
`
const wish = (table, ...plates) => ({ table, plates })
const placed = async (t, want) => t.assert.equal((await t.events('orders')).map(e => [e.key, e.value]), want, 'what’s in orders')

const order = (number, ...plates) => t => t.tell('orders', number, { number, table: '4', plates })
const pass = (rail, rest = '') => ['GET /pass', { that: ({ body }) => (JSON.stringify([...body].sort()) === JSON.stringify(rail) ? null : `At the pass: ${body.length ? body.join(', ') : 'nothing'}. It should be ${rail.length ? rail.join(', ') : 'nothing'}.${rest}`) }]

/** Sends receipts. `times` says how often it’s away for a guest before it works. */
const MAIL = times => () => {
  const left = { ...times }
  return { mail: { 'POST /receipts': ({ body }) => {
    if (!body.guest?.includes('@')) return { status: 400, body: { error: 'That’s no address' } }
    if (left[body.guest]-- > 0) return { status: 503, body: { error: 'Back in a moment' } }
    return { status: 201, body: {} }
  } } }
}
const pays = (number, guest) => t => t.tell('paid', 'table-4', { number, guest, cents: 1250 })
const mailed = (guest, count) => t => t.assert.equal(t.calls('mail').filter(c => c.body?.guest === guest).length, count, `how often mail was asked to write to ${guest}`)
const unsent = (...want) => ['GET /unsent', { body: want }]

export const lessons = {
  'spring-acks': {
    mode: 'write', file: 'van/Loader.java', services: ['van'], database: true,
    story: 'The Starlight Diner delivers now. The van leaves when three bags are in it. On the first evening, the program was restarted when two were loaded. Those two guests are still waiting. So somebody switched off the automatic ticking-off. Now nothing gets lost any more. But after each restart, the van drives all the tours of the evening once again.',
    learn: [
      'Usually, Spring ticks off an event as soon as your method is through. That’s wrong if the work isn’t done by then: because you collect something first, or because you’ve handed it to another thread, with `@Async` for example.',
      'With `spring.kafka.listener.ack-mode=manual`, you do it yourself. Your method gets a second parameter, `Acknowledgment ack`. When the work is really done, call `ack.acknowledge()`. What isn’t ticked off comes again after the next start.',
      'The bookmark belongs to a partition. If you tick off event 7, then 5 and 6 of the same partition are ticked off as well. The other partitions don’t notice. So keep every `Acknowledgment` until its work is done, and don’t only use the last one.',
      'First do the work, then tick it off. The other way round, a crash in between would lose something. This way, something may come twice. That’s the better mistake, and you know from the last stop how to deal with it.',
    ],
    exampleIn: { file: 'jukebox/Recorder.java', given: kafkaFiles('jukebox', MANUAL) },
    example: `@Component
class Recorder {
  private final List<String> songs = new ArrayList<>();
  private final List<Acknowledgment> slips = new ArrayList<>();

  /** Two songs fit on one record. */
  @KafkaListener(topics = "songs", groupId = "recorder")
  void hear(String title, Acknowledgment slip) {
    songs.add(title);
    slips.add(slip);
    if (songs.size() == 2) {
      System.out.println("Pressed: " + String.join(" and ", songs));
      slips.forEach(Acknowledgment::acknowledge);
      songs.clear();
      slips.clear();
    }
  }
}

@RestController
class Jukebox {
  private final KafkaTemplate<String, Object> kafka;

  Jukebox(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/play/{title}")
  void play(@PathVariable String title) {
    kafka.send("songs", "box-1", title);
  }
}

// POST /play/Rosalie
// POST /play/Diana
// POST /play/Lucille`,
    visual: talk(['jukebox', 'recorder'],
      [[8, 9, 10], 'The first song. It’s only on the pile. So the slip goes on a pile, too.', 'jukebox => songs: Rosalie', 'recorder <= songs: Rosalie'],
      [[11, 12], 'The second one. Now the record is full, and it’s pressed.', 'jukebox => songs: Diana', 'recorder <= songs: Diana'],
      [13, 'Only now is the work done. So both are ticked off.'],
      [[9, 10], 'The third song waits on the pile. Suddenly, the lights go out.', 'jukebox => songs: Lucille', 'recorder <= songs: Lucille', 'recorder dies'],
      [8, 'After the start, the pile is empty. But Lucille was never ticked off, so Kafka hands it out again. The other two don’t come back.', 'recorder on', 'recorder <= songs: Lucille, once more'],
    ),
    task: 'Repair `Loader`. The van leaves with three bags: that’s `tours.drive(bags)`, which also writes down the tour in the database. Tick off the bags of a tour when it has been driven, and not before. After a restart, the bags that were only loaded have to come again, and the ones already delivered must not. They come from different streets, so they’re in different partitions.',
    given: [file('van/Tours.java', `record Bag(String id, String street, String guest) {}

@Entity
class Tour {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  private String bags;

  protected Tour() {}

  Tour(String bags) {
    this.bags = bags;
  }

  String bags() {
    return bags;
  }
}

interface TourBook extends JpaRepository<Tour, Long> {}

@RestController
class Tours {
  private final TourBook book;

  Tours(TourBook book) {
    this.book = book;
  }

  /** The van drives, and comes back empty. */
  void drive(List<Bag> bags) {
    book.save(new Tour(bags.stream().map(Bag::id).collect(Collectors.joining(","))));
  }

  @GetMapping("/tours")
  List<List<String>> tours() {
    return book.findAll().stream().map(t -> List.of(t.bags().split(","))).toList();
  }
}
`), ...kafkaFiles('van', MANUAL)],
    starter: `@Component
class Loader {
  private final Tours tours;
  private final List<Bag> bags = new ArrayList<>();

  Loader(Tours tours) {
    this.tours = tours;
  }

  @KafkaListener(topics = "bags", groupId = "van")
  void load(Bag bag) {
    bags.add(bag);
    if (bags.size() == 3) {
      tours.drive(bags);
      bags.clear();
    }
  }
}
`,
    solution: `@Component
class Loader {
  private final Tours tours;
  private final List<Bag> bags = new ArrayList<>();
  private final List<Acknowledgment> slips = new ArrayList<>();

  Loader(Tours tours) {
    this.tours = tours;
  }

  @KafkaListener(topics = "bags", groupId = "van")
  void load(Bag bag, Acknowledgment slip) {
    bags.add(bag);
    slips.add(slip);
    if (bags.size() == 3) {
      tours.drive(bags);
      slips.forEach(Acknowledgment::acknowledge);
      bags.clear();
      slips.clear();
    }
  }
}
`,
    tests: [
      telling('Three bags, one after the other.', among('With three bags, the van leaves', {}, [bag('b-1'), bag('b-2'), settled, tours(), bag('b-3'), settled, tours('b-1 + b-2 + b-3')])),
      telling('Two bags are loaded. The program is restarted. Then comes the third.', among('Loaded bags aren’t forgotten in a restart', {}, [bag('b-1'), bag('b-2'), settled, t => t.restart('van'), bag('b-3'), settled, tours('b-1 + b-2 + b-3')])),
      telling('Three bags from three streets are delivered. After a restart, there are two new ones.', among('Delivered bags don’t come again', {}, [
        bag('b-1', 'Elm Street'), bag('b-2', 'Oak Street'), bag('b-3', 'Main Street'), settled, tours('b-1 + b-2 + b-3'),
        t => t.restart('van'), bag('b-4', 'Elm Street'), bag('b-5', 'Oak Street'), settled, tours('b-1 + b-2 + b-3'),
      ])),
      telling('Five bags, a restart, and a sixth.', among('Each bag travels exactly once', {}, [
        ...['b-1', 'b-2', 'b-3', 'b-4', 'b-5'].map(id => bag(id)), settled, tours('b-1 + b-2 + b-3'), t => t.restart('van'), bag('b-6'), settled, tours('b-1 + b-2 + b-3', 'b-4 + b-5 + b-6'),
      ])),
    ],
    hints: ['`load` needs a second parameter: `Acknowledgment slip`. And there has to be a second list next to `bags`, for the slips.', 'Tick off right after `tours.drive(bags)`: every slip in the list, with `acknowledge()`. Then empty both lists.', '`slips.forEach(Acknowledgment::acknowledge);` ticks off all three. Only the last one isn’t enough, because the bags may be in different partitions.'],
    takeaway: 'Tick off what’s done, not what you’ve begun. And in this order: first the work, then the tick.',
    used: 'Programs that write events into a data warehouse collect thousands of them, write one big file, and only then move the bookmark. It’s this lesson, with bigger bags.',
  },

  'spring-outbox': {
    mode: 'write', file: 'counter/Outbox.java', services: ['counter'], database: true,
    story: 'Friday, 7 p.m. Kafka is restarted, for one minute. In that minute, nobody can order a coffee, though the database and the kitchen are fine. And then there’s the pie. It ran out at eight, so the order was taken back. But the kitchen had already heard about it, and baked one. For whom?',
    learn: [
      'An order has two parts: save it in the database, and tell the others. But a transaction only looks after the **database**. If something fails later on, the row disappears again, and the event doesn’t. It’s out there. And if Kafka is away, `send` waits for up to a minute, and holds your transaction open all that time.',
      'So don’t tell anybody yet. Write the event into a **table** of your own, in the same transaction as the order. That’s the **outbox**. Either both are saved, or neither.',
      'A postman comes by twice a second, with `@Scheduled(fixedDelay = 500)`. He takes what hasn’t been sent yet, the oldest first, sends it, waits for the receipt with `join()`, and ticks it off. If Kafka is away, he tries again on his next round.',
      'If the app dies after sending and before ticking off, the letter goes out twice. That’s fine: whoever listens knows how to deal with it. The body is JSON already, as text. `KafkaSetup` has a new bean for that. Otherwise the text would be packed into JSON once more.',
    ],
    exampleIn: { file: 'jukebox/Coins.java', given: kafkaFiles('jukebox', IMPATIENT, { texts: true }) },
    example: `@Entity
class Note {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  private String text;
  private boolean sent;

  protected Note() {}

  Note(String text) {
    this.text = text;
  }

  String text() {
    return text;
  }

  void tick() {
    this.sent = true;
  }
}

interface Notes extends JpaRepository<Note, Long> {
  List<Note> findBySentFalseOrderById();
}

@RestController
class Coins {
  private final Notes notes;

  Coins(Notes notes) {
    this.notes = notes;
  }

  @Transactional
  @PostMapping("/coins/{who}")
  void coin(@PathVariable String who) {
    notes.save(new Note(who));
  }
}

@Configuration
@EnableScheduling
class Clock {}

@Component
class Runner {
  private final Notes notes;
  private final KafkaTemplate<String, Object> kafka;

  Runner(Notes notes, KafkaTemplate<String, Object> kafka) {
    this.notes = notes;
    this.kafka = kafka;
  }

  @Scheduled(fixedDelay = 500)
  void round() {
    for (Note note : notes.findBySentFalseOrderById()) {
      kafka.send("coins", note.text(), note.text()).join();
      note.tick();
      notes.save(note);
      System.out.println("Sent: " + note.text());
    }
  }
}

// POST /coins/Lou
// WAIT 1s`,
    visual: talk(['jukebox'],
      [[36, 37], 'Somebody throws in a coin. We only write it down, in our own table. That works even if Kafka is away.', 'browser -> jukebox: POST /coins/Lou', 'browser <- jukebox: 200'],
      [[55, 57], 'Half a second later, the runner comes by, and looks for what hasn’t been sent yet.'],
      [58, 'Off it goes. `join()` waits until Kafka has it. If Kafka is away, this line throws, and the round is over.', 'jukebox => coins: Lou'],
      [[59, 60], 'Only now is it ticked off. On the next round, there’s nothing to do.'],
    ),
    task: 'Repair `Outbox`. `placed(order)` is called inside the transaction of the order. It must not send anything, but save a `Letter`: the topic is `orders`, the key is the number of the order, and the body is an `OrderPlaced` as JSON (`json.writeValueAsString(…)`). `round()` runs every 500 ms, and sends all letters that are still open, in their order. It ticks off each one when Kafka has it.',
    given: [file('counter/Orders.java', `record Wish(String table, List<String> plates) {}

record OrderPlaced(long number, String table, List<String> plates) {}

@Entity
@Table(name = "orders")
class Order {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long number;
  private String guestTable;
  private String plates;

  protected Order() {}

  Order(String guestTable, List<String> plates) {
    this.guestTable = guestTable;
    this.plates = String.join(",", plates);
  }

  long number() {
    return number;
  }

  String table() {
    return guestTable;
  }

  List<String> plates() {
    return List.of(plates.split(","));
  }
}

interface Orders extends JpaRepository<Order, Long> {}

/** An event that waits for the postman. */
@Entity
class Letter {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  private String topic;
  private String subject;
  @Column(length = 4000) private String body;
  private boolean sent;

  protected Letter() {}

  Letter(String topic, String subject, String body) {
    this.topic = topic;
    this.subject = subject;
    this.body = body;
  }

  String topic() {
    return topic;
  }

  /** The key of the event. */
  String subject() {
    return subject;
  }

  String body() {
    return body;
  }

  void tick() {
    this.sent = true;
  }
}

interface Letters extends JpaRepository<Letter, Long> {
  List<Letter> findBySentFalseOrderById();
}

@ResponseStatus(HttpStatus.CONFLICT)
class SoldOut extends RuntimeException {
  SoldOut(String plate) {
    super("No more " + plate + " today");
  }
}

@Service
class OrderDesk {
  private final Orders orders;
  private final Outbox outbox;

  OrderDesk(Orders orders, Outbox outbox) {
    this.orders = orders;
    this.outbox = outbox;
  }

  @Transactional
  Order take(Wish wish) {
    Order order = orders.save(new Order(wish.table(), wish.plates()));
    outbox.placed(order);
    if (wish.plates().contains("Pie")) {
      throw new SoldOut("Pie");
    }
    return order;
  }
}
`), file('counter/Counter.java', `@Configuration
@EnableScheduling
class Clock {}

@RestController
class Counter {
  private final OrderDesk desk;

  Counter(OrderDesk desk) {
    this.desk = desk;
  }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  Map<String, Long> order(@RequestBody Wish wish) {
    return Map.of("number", desk.take(wish).number());
  }
}
`), ...kafkaFiles('counter', IMPATIENT, { texts: true })],
    starter: `@Component
class Outbox {
  private final Letters letters;
  private final KafkaTemplate<String, Object> kafka;
  private final JsonMapper json;

  Outbox(Letters letters, KafkaTemplate<String, Object> kafka, JsonMapper json) {
    this.letters = letters;
    this.kafka = kafka;
    this.json = json;
  }

  void placed(Order order) {
    kafka.send("orders", String.valueOf(order.number()), new OrderPlaced(order.number(), order.table(), order.plates()));
  }

  void round() {
  }
}
`,
    solution: `@Component
class Outbox {
  private final Letters letters;
  private final KafkaTemplate<String, Object> kafka;
  private final JsonMapper json;

  Outbox(Letters letters, KafkaTemplate<String, Object> kafka, JsonMapper json) {
    this.letters = letters;
    this.kafka = kafka;
    this.json = json;
  }

  void placed(Order order) {
    OrderPlaced event = new OrderPlaced(order.number(), order.table(), order.plates());
    letters.save(new Letter("orders", String.valueOf(order.number()), json.writeValueAsString(event)));
  }

  @Scheduled(fixedDelay = 500)
  void round() {
    for (Letter letter : letters.findBySentFalseOrderById()) {
      kafka.send(letter.topic(), letter.subject(), letter.body()).join();
      letter.tick();
      letters.save(letter);
    }
  }
}
`,
    tests: [
      telling('Two orders on a normal evening. A second later, both can be heard.', among('The postman brings every order, once', {}, [
        ['POST /orders', { send: wish('4', 'Pancakes', 'Coffee'), status: 201, body: { number: 1 } }], ['POST /orders', { send: wish('7', 'Soup'), status: 201 }], t => t.forward(2500),
        t => placed(t, [['1', { number: 1, table: '4', plates: ['Pancakes', 'Coffee'] }], ['2', { number: 2, table: '7', plates: ['Soup'] }]]),
      ])),
      telling('The pie has run out, so the order is taken back.', among('Nobody hears of an order that doesn’t exist', {}, [
        ['POST /orders', { send: wish('4', 'Pie'), status: 409 }], t => t.forward(1500), t => placed(t, []),
      ])),
      telling('Kafka is away. Somebody orders. Then Kafka comes back.', among('You can order while Kafka is away', {}, [
        t => t.stop('kafka'), ['POST /orders', { send: wish('4', 'Soup'), status: 201, that: r => (r.ms < 900 ? null : `The guest stood there for ${Math.round(r.ms)} ms, only because Kafka is away.`) }],
        t => t.start('kafka'), t => t.forward(3000), t => placed(t, [['1', { number: 1, table: '4', plates: ['Soup'] }]]),
      ])),
      { ...telling('The app dies just before it can tell Kafka. Then it’s started again.', among('A crash doesn’t lose a letter', {}, [
        t => t.dies('counter', { telling: 'orders' }), async t => { await t.at('counter').http('POST', '/orders', { body: wish('4', 'Soup') }).catch(() => {}) }, t => t.forward(1000), t => t.start('counter'), t => t.forward(1500),
        t => placed(t, [['1', { number: 1, table: '4', plates: ['Soup'] }]]),
      ])), hereOnly: true },
    ],
    hints: ['In `placed`: `letters.save(new Letter("orders", String.valueOf(order.number()), json.writeValueAsString(event)))`. No `kafka.send` in there any more.', 'Above `round`: `@Scheduled(fixedDelay = 500)`. Inside, a loop over `letters.findBySentFalseOrderById()`.', 'For each letter: `kafka.send(letter.topic(), letter.subject(), letter.body()).join()`, then `letter.tick()` and `letters.save(letter)`. In this order, and not the other way round.'],
    takeaway: 'You can’t save and send in one go. But you can save two things in one go: the order, and the note that somebody has to be told.',
    used: 'It’s called the transactional outbox, and nearly every shop with more than one service has one. Debezium goes a step further: it reads the outbox directly from the log of the database, and plays the postman.',
  },

  'spring-dead': {
    mode: 'write', file: 'kitchen/Troubles.java', services: ['kitchen'],
    story: 'Order 18 is for a Dinosaur Steak. It isn’t on the menu, and it never was. The cook reads the slip ten times, shakes their head, and throws it away. Nobody hears of it. Then the gas goes out for two seconds. The cook tries order 19 ten times as well, all in the same moment, and throws it away. That one was real.',
    learn: [
      'If your method throws, Spring tries the same event again: nine more times, one right after the other. Then it writes a line into the log, and goes on. Until then, everything behind it in the same partition has to wait.',
      'You can say yourself what should happen, with a bean of the type `DefaultErrorHandler`. `new FixedBackOff(1000, 3)` means: try again three times, a second apart. That’s enough for a hiccup.',
      'Some things never get better, however often you try. Tell the handler with `addNotRetryableExceptions(NoSuchDish.class)`. Text that isn’t even an order is on that list already.',
      'And don’t throw it away. A `DeadLetterPublishingRecoverer` puts the event into a topic of its own, a **dead letter** topic: for `orders`, that’s `orders-dlt`. In the headers, it says what went wrong, and where it came from. So somebody can have a look, repair it, and send it once more.',
    ],
    exampleIn: { file: 'jukebox/Player.java', given: kafkaFiles('jukebox', '', { texts: true }) },
    example: `@Configuration
class Troubles {
  @Bean
  DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) {
    var letters = new DeadLetterPublishingRecoverer(kafka);
    var handler = new DefaultErrorHandler(letters, new FixedBackOff(500, 2));
    handler.addNotRetryableExceptions(IllegalArgumentException.class);
    return handler;
  }
}

record Song(String title) {}

@Component
class Player {
  @KafkaListener(topics = "songs", groupId = "player")
  void play(Song song) {
    System.out.println("Looking for " + song.title());
    if (song.title().isBlank()) throw new IllegalArgumentException("No title");
    if (song.title().equals("Scratch")) throw new IllegalStateException("The needle jumps");
  }

  @KafkaListener(topics = "songs-dlt", groupId = "repairs")
  void repair(ConsumerRecord<String, String> letter) {
    System.out.println("For the workshop: " + letter.value());
  }
}

@RestController
class Jukebox {
  private final KafkaTemplate<String, Object> kafka;

  Jukebox(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/songs")
  void ask(@RequestBody Song song) {
    kafka.send("songs", "box-1", song);
  }
}

// POST /songs {"title": "Scratch"}
// POST /songs {"title": " "}
// POST /songs {"title": "Diana"}`,
    visual: talk(['jukebox', 'player', 'repairs'],
      [[17, 20], 'The needle jumps, and the method throws.', 'jukebox => songs: Scratch', 'player <= songs: Scratch'],
      [6, 'Half a second later, once more. And again. Maybe it only was a hiccup.', 'player <= songs: Scratch, once more', 'player <= songs: Scratch, once more'],
      [[5, 6], 'It wasn’t. So the event goes into the topic for dead letters, just as it was.', 'player => songs-dlt: Scratch'],
      [[23, 24], 'There, somebody can look at it in peace.', 'repairs <= songs-dlt: Scratch'],
      [[7, 19], 'Without a title, trying again makes no sense. One look, and off it goes.', 'jukebox => songs: no title', 'player <= songs: no title', 'player => songs-dlt: no title'],
      [17, 'And the next song can be played.', 'jukebox => songs: Diana', 'player <= songs: Diana'],
    ),
    task: 'Write the bean in `Troubles`. If an order fails, the kitchen tries again **three** times, **one second** apart. A `NoSuchDish` isn’t tried again at all. What still doesn’t work goes to `orders-dlt`.',
    given: [file('kitchen/Kitchen.java', `record Ticket(long number, List<String> plates) {}

class NoSuchDish extends RuntimeException {
  NoSuchDish(String plate) {
    super(plate + " isn't on the menu");
  }
}

@RestController
class Kitchen {
  private static final Set<String> MENU = Set.of("Pancakes", "Coffee", "Pie", "Soup");

  private final List<Long> pass = new CopyOnWriteArrayList<>();
  private final Map<Long, Integer> looks = new ConcurrentHashMap<>();
  private volatile Instant gasIsBack = Instant.EPOCH;

  @KafkaListener(topics = "orders", groupId = "kitchen")
  void cook(Ticket ticket) {
    looks.merge(ticket.number(), 1, Integer::sum);
    for (String plate : ticket.plates()) {
      if (!MENU.contains(plate)) throw new NoSuchDish(plate);
    }
    if (Instant.now().isBefore(gasIsBack)) throw new IllegalStateException("There's no gas");
    pass.add(ticket.number());
  }

  /** What's ready. */
  @GetMapping("/pass")
  List<Long> pass() {
    return pass;
  }

  /** How often the cook has looked at each order. */
  @GetMapping("/looks")
  Map<Long, Integer> looks() {
    return new TreeMap<>(looks);
  }

  @PostMapping("/gas/off/{ms}")
  void off(@PathVariable long ms) {
    gasIsBack = Instant.now().plusMillis(ms);
  }
}
`), ...kafkaFiles('kitchen', '', { texts: true })],
    starter: `@Configuration
class Troubles {
}
`,
    solution: `@Configuration
class Troubles {
  @Bean
  DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) {
    var letters = new DeadLetterPublishingRecoverer(kafka);
    var handler = new DefaultErrorHandler(letters, new FixedBackOff(1000, 3));
    handler.addNotRetryableExceptions(NoSuchDish.class);
    return handler;
  }
}
`,
    tests: [
      telling('The gas is off for a second and a half. Meanwhile, an order comes in.', among('A hiccup costs nobody their dinner', {}, [['POST /gas/off/1500', {}], order(19, 'Soup'), t => t.forward(2000), t => t.forward(2000), settled, pass([19]), async t => t.assert.equal(await said(t, 'orders-dlt'), [], 'what’s in orders-dlt')])),
      telling('Somebody wants a Dinosaur Steak. After that, somebody wants a soup.', among('What’s impossible goes aside at once', {}, [
        order(18, 'Dinosaur Steak'), order(19, 'Soup'), settled, pass([19]), ['GET /looks', { body: { 18: 1, 19: 1 } }],
        async t => t.assert.equal(await said(t, 'orders-dlt'), [['18', { number: 18, table: '4', plates: ['Dinosaur Steak'] }]], 'what’s in orders-dlt'),
      ])),
      telling('The gas stays off for a long time.', among('After four tries, it’s a dead letter', {}, [
        ['POST /gas/off/60000', {}], order(20, 'Pie'), t => t.forward(2500), t => t.forward(2000), settled, ['GET /looks', { body: { 20: 4 } }],
        async t => t.assert.equal((await said(t, 'orders-dlt')).map(([key]) => key), ['20'], 'the keys in orders-dlt'),
      ])),
      telling('Somebody writes “hello” into the topic. It’s no order at all.', among('A strange text doesn’t stop the kitchen', {}, [
        t => t.tell('orders', 'x', 'hello'), order(21, 'Coffee'), settled, pass([21]), async t => t.assert.equal(await said(t, 'orders-dlt'), [['x', 'hello']], 'what’s in orders-dlt'),
      ])),
    ],
    hints: ['In `Troubles`, a method with `@Bean` that returns a `DefaultErrorHandler`. Spring uses it for all listeners. It can have the `KafkaTemplate<String, Object> kafka` as a parameter.', '`new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(1000, 3))`: the pause in milliseconds, and how often it tries **again**.', 'Before you return it: `handler.addNotRetryableExceptions(NoSuchDish.class);`.'],
    takeaway: 'Three questions about everything that can fail. Does it get better if I wait? How long? And who looks at it if it doesn’t?',
    used: 'A topic with dead letters has an alarm on it nearly everywhere. If it isn’t empty in the morning, that’s the first thing somebody looks at.',
  },

  'spring-retry-topic': {
    mode: 'write', file: 'receipts/Receipts.java', services: ['receipts'], peers: ['mail'],
    story: 'After dinner, guests get a receipt by e-mail. The mail service has its moods. For some addresses, it needs a few seconds until it works again. You know what to do: try again, with pauses. But while Ann’s receipt is waiting, Mo’s and Ida’s and forty others stand behind it. They’d all have worked at once.',
    learn: [
      'The error handler from the last stop waits **in the queue**. Nobody can overtake. For a pause of a second, that’s fine. For five minutes, it isn’t.',
      '`@RetryableTopic` above the listener does it differently. What fails goes to another topic, a **waiting room**, and the queue moves on. When the pause is over, the event comes from there to the same method.',
      '`@RetryableTopic(attempts = "4", backOff = @BackOff(delay = 1000, multiplier = 2))`: four attempts in all, with pauses of 1, 2 and 4 seconds. Each pause gets its own topic. Spring makes them, and also `…-dlt` for what never works. A method with `@DltHandler` in the same class hears about those.',
      'It has a price: the **order** is gone. Mo’s receipt overtakes Ann’s. For receipts, that doesn’t matter. For “ordered” and “cancelled” of the same table, it does. Then you’d rather wait in the queue.',
    ],
    exampleIn: { file: 'jukebox/Lights.java', given: kafkaFiles('jukebox', '', { texts: true }) },
    example: `record Song(String title) {}

@Component
class Lights {
  private int tries = 0;

  @RetryableTopic(attempts = "3", backOff = @BackOff(delay = 1000), exclude = IllegalArgumentException.class)
  @KafkaListener(topics = "songs", groupId = "lights")
  void blink(Song song) {
    if (song.title().isBlank()) throw new IllegalArgumentException("No title");
    if (song.title().equals("Rosalie") && ++tries < 2) throw new IllegalStateException("A fuse has blown");
    System.out.println("Blinking to " + song.title());
  }

  @DltHandler
  void dark(Song song) {
    System.out.println("No lights for “" + song.title() + "”");
  }
}

@RestController
class Jukebox {
  private final KafkaTemplate<String, Object> kafka;

  Jukebox(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/songs")
  void ask(@RequestBody Song song) {
    kafka.send("songs", "box-1", song);
  }
}

// POST /songs {"title": "Rosalie"}
// POST /songs {"title": " "}
// POST /songs {"title": "Diana"}`,
    visual: talk(['jukebox', 'lights'],
      [[8, 9, 11], 'Three songs. For the first one, a fuse blows.', 'jukebox => songs: Rosalie', 'lights <= songs: Rosalie'],
      [7, 'So Rosalie goes to the waiting room. Nobody stands still because of that.', 'lights => songs-retry: Rosalie'],
      [[7, 10, 15, 16], 'No title: that won’t get better, so it isn’t tried again. It goes straight to the dead letters, and `dark` hears of it.', 'jukebox => songs: no title', 'lights <= songs: no title', 'lights => songs-dlt: no title', 'lights <= songs-dlt: no title'],
      [12, 'Diana didn’t have to wait for anybody.', 'jukebox => songs: Diana', 'lights <= songs: Diana'],
      [[7, 9, 12], 'A second later, Rosalie comes back, to the same method. This time, it works.', 'lights <= songs-retry: Rosalie'],
    ),
    task: 'Repair `Receipts`. If `mail` is away (`MailIsAway`), the receipt is tried again: **4** attempts in all, with pauses of **1**, **2** and **4** seconds, and without holding up anybody else. An address that’s none (`BadAddress`) isn’t tried again. What can’t be sent in the end goes to `unsent.add(number)`.',
    given: [file('receipts/Mail.java', `record Paid(long number, String guest, int cents) {}

class MailIsAway extends RuntimeException {
  MailIsAway(String guest, Throwable cause) {
    super("Couldn't write to " + guest, cause);
  }
}

class BadAddress extends RuntimeException {
  BadAddress(String guest) {
    super(guest + " is no address");
  }
}

@Component
class Mail {
  private final RestClient client;

  Mail(RestClient.Builder builder, @Value("\${mail.url}") String url) {
    this.client = builder.baseUrl(url).build();
  }

  void receipt(Paid paid) {
    try {
      client.post().uri("/receipts").body(paid).retrieve().toBodilessEntity();
    } catch (HttpClientErrorException.BadRequest e) {
      throw new BadAddress(paid.guest());
    } catch (RestClientException e) {
      throw new MailIsAway(paid.guest(), e);
    }
  }
}

/** Here, somebody has to pick up the phone. */
@RestController
class Unsent {
  private final List<Long> numbers = new CopyOnWriteArrayList<>();

  void add(long number) {
    numbers.add(number);
  }

  @GetMapping("/unsent")
  List<Long> all() {
    return numbers;
  }
}
`), file('receipts/Troubles.java', `@Configuration
class Troubles {
  /** For all listeners without rules of their own: wait two seconds, and try again, three times. */
  @Bean
  DefaultErrorHandler errors() {
    return new DefaultErrorHandler(new FixedBackOff(2000, 3));
  }
}
`), ...kafkaFiles('receipts', 'mail.url=${MAIL_URL:http://localhost:8081}\n', { texts: true })],
    starter: `@Component
class Receipts {
  private final Mail mail;
  private final Unsent unsent;

  Receipts(Mail mail, Unsent unsent) {
    this.mail = mail;
    this.unsent = unsent;
  }

  @KafkaListener(topics = "paid", groupId = "receipts")
  void send(Paid paid) {
    mail.receipt(paid);
  }
}
`,
    solution: `@Component
class Receipts {
  private final Mail mail;
  private final Unsent unsent;

  Receipts(Mail mail, Unsent unsent) {
    this.mail = mail;
    this.unsent = unsent;
  }

  @RetryableTopic(attempts = "4", backOff = @BackOff(delay = 1000, multiplier = 2), exclude = BadAddress.class)
  @KafkaListener(topics = "paid", groupId = "receipts")
  void send(Paid paid) {
    mail.receipt(paid);
  }

  @DltHandler
  void giveUp(Paid paid) {
    unsent.add(paid.number());
  }
}
`,
    tests: [
      telling('Everything works.', among('A receipt goes out once', MAIL({}), [pays(1, 'mo@example.com'), settled, mailed('mo@example.com', 1), unsent()])),
      telling('Ann, Mo and Ida sit at the same table. For Ann, mail only works at the third attempt.', among('Nobody waits for Ann', MAIL({ 'ann@example.com': 2 }), [
        pays(1, 'ann@example.com'), pays(2, 'mo@example.com'), pays(3, 'ida@example.com'), t => t.forward(900), mailed('mo@example.com', 1), mailed('ida@example.com', 1),
        t => t.forward(2500), t => t.forward(2500), settled, mailed('ann@example.com', 3), mailed('mo@example.com', 1), unsent(),
      ])),
      { ...telling('For Ann, it never works.', among('After four attempts, somebody is told', MAIL({ 'ann@example.com': 99 }), [
        pays(1, 'ann@example.com'), t => t.forward(2000), mailed('ann@example.com', 2), unsent(), t => t.forward(8000), settled, mailed('ann@example.com', 4), unsent(1),
      ])), hereOnly: true },
      telling('The address has no @ in it.', among('A wrong address isn’t tried again', MAIL({}), [pays(1, 'ann'), settled, t => t.forward(1500), mailed('ann', 1), unsent(1)])),
    ],
    hints: ['One more annotation above `send`: `@RetryableTopic(attempts = "4", …)`. `attempts` is a text, and it counts the first try, too.', 'The pauses: `backOff = @BackOff(delay = 1000, multiplier = 2)`. What isn’t tried again: `exclude = BadAddress.class`.', 'In the same class, a second method for what never worked: `@DltHandler void giveUp(Paid paid) { unsent.add(paid.number()); }`.'],
    takeaway: 'If others can go first, wait beside the queue. If the order matters, wait in the queue. You have to choose: you can’t have both.',
    used: 'Uber described it in 2018: one waiting room behind the other, and in each, you wait a little longer. Spring turned that into one annotation.',
  },
}

export default { lessons }
