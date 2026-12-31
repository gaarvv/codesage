// Module 14, the first stops: saying that something has happened, hearing it, keeping things in order, and hearing one thing twice.
import { telling } from '../../checks.js'
import { talk } from '../../talk.js'
import { among, file } from './parts.js'

/** The settings of a service that says or hears something. */
export const SETTINGS = `# Where Kafka is
spring.kafka.bootstrap-servers=\${KAFKA:localhost:9092}
# What we say goes out as JSON, without the names of our classes
spring.kafka.producer.value-serializer=org.springframework.kafka.support.serializer.JacksonJsonSerializer
spring.kafka.producer.properties.spring.json.add.type.headers=false
# Who listens for the first time hears everything from the beginning
spring.kafka.consumer.auto-offset-reset=earliest
`
const SETUP = `@Configuration
class KafkaSetup {
  /** What comes in is JSON. Each listener says itself which record it wants. */
  @Bean
  RecordMessageConverter converter() {
    return new StringJacksonJsonMessageConverter();
  }
}
`
/** For those who also pass on events as they are, as text. */
const TEXTS = SETUP.replace(/\}\n$/, `
  /** Records go out as JSON. What is text already goes out as it is, and isn't packed a second time. */
  @Bean
  DefaultKafkaProducerFactoryCustomizer texts() {
    var byType = new DelegatingByTypeSerializer(Map.of(
        String.class, new StringSerializer(),
        byte[].class, new ByteArraySerializer(),
        Object.class, new JacksonJsonSerializer<>()), true);
    return factory -> ((DefaultKafkaProducerFactory<Object, Object>) factory).setValueSerializer(byType);
  }
}
`)
/** The files that every service with Kafka starts with. */
export const kafkaFiles = (service, more = '', { texts = false } = {}) => [file(`${service}/KafkaSetup.java`, texts ? TEXTS : SETUP), file(`${service}/application.properties`, `${more}${SETTINGS}`)]
/** What was said in a topic: [key, value], the oldest first. */
export const said = async (t, topic) => (await t.events(topic)).map(e => [e.key, e.value])

const ORDER = (table, plates, cents) => ({ table, plates, cents, phone: '555-0117' })
export const settled = t => t.settle()
/** Tells the diner about orders: [17, 'Pancakes', 'Coffee']. */
const orders = (...all) => async t => { for (const [number, ...plates] of all) await t.tell('orders', number, { number, table: '4', plates, cents: 900 }) }
const rail = (...want) => ['GET /rail', { that: ({ body }) => (JSON.stringify([...body].sort()) === JSON.stringify(want) ? null : `On the rail: ${body.length ? body.join(' | ') : 'nothing'}. It should be: ${want.length ? want.join(' | ') : 'nothing'}.`) }]

const tables = (table, ...cents) => [...cents.map(c => ['POST /orders', { send: { table, cents: c } }]), [`POST /tables/${table}/bill`, {}]]
const till = (path, want) => async t => t.assert.equal((await t.at('till').http('GET', path)).body, want, path === '/bills' ? 'the bills, by table' : 'what tables still owe')

const paid = (id, guest, cents) => t => t.tell('paid', guest, { id, guest, cents })
const points = (guest, want) => [`GET /cards/${guest}`, { body: want }]

export const lessons = {
  'spring-letter': {
    mode: 'write', file: 'counter/Shout.java', services: ['counter'],
    story: '“Adam and Eve on a raft!” In the Starlight Diner, nobody runs into the kitchen with an order. It’s shouted through the hatch once, and whoever needs it hears it: the cook, the one who keeps the eggs coming, the cashier. The waiter doesn’t even know who’s back there. Your program still telephones them one after the other, and the guest stands there and waits.',
    learn: [
      'An **event** says what has happened: “order 17 was placed”. It’s no command, and nobody has to answer. Make a record of it, and give it a name in the past: `OrderPlaced`.',
      'Events go to **Kafka**, into a **topic**. Spring hands you a `KafkaTemplate<String, Object>` in the constructor. `kafka.send("orders", key, event)` takes the topic, the key and the event. The key says what it’s about, and it’s a text. The record becomes JSON.',
      'A topic consists of **partitions**, so that several can work at once. Say yourself how many you want, with a bean: `TopicBuilder.name("orders").partitions(6).build()`. Spring makes the topic when the app starts, if it isn’t there yet.',
      'An event stays in the topic for days, and you don’t know who’ll read it. Put in what others need for their work. A phone number isn’t part of that.',
    ],
    exampleIn: { file: 'jukebox/Jukebox.java', given: kafkaFiles('jukebox') },
    example: `record SongStarted(String title, int seconds) {}

@Configuration
class Topics {
  @Bean
  NewTopic songs() {
    return TopicBuilder.name("songs").partitions(3).build();
  }
}

@RestController
class Jukebox {
  private final KafkaTemplate<String, Object> kafka;

  Jukebox(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/play/{title}")
  String play(@PathVariable String title) {
    kafka.send("songs", title, new SongStarted(title, 153));
    return "Here comes " + title;
  }
}

// POST /play/Rosalie
// POST /play/Moonlight`,
    visual: talk(['jukebox'],
      [[5, 6, 7, 8], 'When the app starts, Spring makes the topic `songs`, with three partitions.'],
      [[15, 16], 'Spring hands us the template. It knows from the settings where Kafka is.'],
      [[19, 20], 'Somebody throws in a coin.', 'browser -> jukebox: POST /play/Rosalie'],
      [21, 'The jukebox says it once: this song has started. The title is the key.', 'jukebox => songs: Rosalie'],
      [22, 'It waits for nobody. It doesn’t even know whether anybody listens.', 'browser <- jukebox: 200'],
    ),
    task: 'Write `Shout`. `placed(order)` says in the topic `orders` that an order was placed. The event is a record `OrderPlaced` with `number`, `table`, `plates` and `cents`, and its key is the number of the order. The guest’s phone number stays here. Make the topic, too: `orders`, with 6 partitions.',
    given: [file('counter/Counter.java', `/** What a guest says at the counter. The phone number is for those who pick it up themselves. */
record Wish(String table, List<String> plates, int cents, String phone) {}

record Order(long number, String table, List<String> plates, int cents, String phone) {}

@RestController
class Counter {
  private final Shout shout;
  private final AtomicLong last = new AtomicLong(16);

  Counter(Shout shout) {
    this.shout = shout;
  }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  Map<String, Long> take(@RequestBody Wish wish) {
    Order order = new Order(last.incrementAndGet(), wish.table(), wish.plates(), wish.cents(), wish.phone());
    shout.placed(order);
    return Map.of("number", order.number());
  }
}
`), ...kafkaFiles('counter')],
    starter: `@Component
class Shout {

  void placed(Order order) {
  }
}
`,
    solution: `record OrderPlaced(long number, String table, List<String> plates, int cents) {}

@Configuration
class Topics {
  @Bean
  NewTopic orders() {
    return TopicBuilder.name("orders").partitions(6).build();
  }
}

@Component
class Shout {
  private final KafkaTemplate<String, Object> kafka;

  Shout(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  void placed(Order order) {
    OrderPlaced event = new OrderPlaced(order.number(), order.table(), order.plates(), order.cents());
    kafka.send("orders", String.valueOf(order.number()), event);
  }
}
`,
    tests: [
      telling('Table 4 wants pancakes and coffee.', among('An order can be heard in the topic', {}, [
        ['POST /orders', { send: ORDER('4', ['Pancakes', 'Coffee'], 900), status: 201, body: { number: 17 } }],
        async t => { const [first] = await t.events('orders'); t.assert.equal(first && { number: first.value?.number, plates: first.value?.plates }, { number: 17, plates: ['Pancakes', 'Coffee'] }, 'the first event in orders') },
      ])),
      telling('The same order. What else is in the event?', among('It has all that others need, and nothing private', {}, [
        ['POST /orders', { send: ORDER('4', ['Pancakes', 'Coffee'], 900), status: 201 }],
        async t => t.assert.equal((await t.events('orders')).map(e => e.value), [{ number: 17, table: '4', plates: ['Pancakes', 'Coffee'], cents: 900 }], 'what’s in orders'),
      ])),
      telling('Two tables order, one after the other.', among('The key is the number of the order', {}, [
        ['POST /orders', { send: ORDER('4', ['Pie'], 450), status: 201 }], ['POST /orders', { send: ORDER('7', ['Soup'], 600), status: 201 }],
        async t => t.assert.equal((await t.events('orders')).map(e => e.key), ['17', '18'], 'the keys in orders'),
      ])),
      telling('The app has just started, and nobody has ordered yet.', among('The topic has room for six', {}, [async t => t.assert.equal(await t.partitions('orders'), 6, 'how many partitions orders has')])),
    ],
    hints: ['Two things are missing in `Shout`: a constructor that takes a `KafkaTemplate<String, Object> kafka`, and a record `OrderPlaced(long number, String table, List<String> plates, int cents)`.', 'The key has to be a text: `kafka.send("orders", String.valueOf(order.number()), event)`.', 'The topic is a bean in a class with `@Configuration`: `@Bean NewTopic orders() { return TopicBuilder.name("orders").partitions(6).build(); }`.'],
    takeaway: 'Say once what has happened, and go on with your work. Who listens is none of your business. That’s how a new idea can come along later without a single change here.',
    used: 'LinkedIn invented Kafka because every system there had to call every other. Today, orders, clicks and payments of most big shops run through topics like this one.',
  },

  'spring-listen': {
    mode: 'write', file: 'kitchen/Cook.java', services: ['kitchen', 'club'],
    story: 'The orders come through the hatch, and in the kitchen it’s quiet. Nobody has told the cook to listen. Next door, the club for regulars already hears every order, and counts. It has its own ears.',
    learn: [
      '`@KafkaListener(topics = "orders", groupId = "kitchen")` above a method: from now on, Spring calls it for each event. The class has to be a bean, for example with `@Component`.',
      'The parameter is a record of your own. Take only the fields that you need. Whatever else is in the JSON is left out. So the counter may add fields, and you won’t notice.',
      'The **group** is the name of those who share the work. Each event goes to every group, but inside a group, only one gets it. Two copies of the kitchen are in the same group, or each order would be cooked twice. The kitchen and the club are two groups.',
      'For each group, Kafka keeps a **bookmark**, called the offset. If the kitchen is switched off for an hour, it goes on reading where it stopped. No order is lost, and the old ones don’t come again.',
    ],
    exampleIn: { file: 'jukebox/Songs.java', given: kafkaFiles('jukebox') },
    example: `record SongStarted(String title, int seconds) {}

@RestController
class Coins {
  private final KafkaTemplate<String, Object> kafka;

  Coins(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/play/{title}")
  void play(@PathVariable String title) {
    kafka.send("songs", title, new SongStarted(title, 153));
  }
}

record Song(String title) {}

@Component
class Lights {
  @KafkaListener(topics = "songs", groupId = "lights")
  void dance(Song song) {
    System.out.println("The lights blink to " + song.title());
  }
}

@Component
class Charts {
  @KafkaListener(topics = "songs", groupId = "charts")
  void count(Song song) {
    System.out.println("One more for " + song.title());
  }
}

// POST /play/Rosalie`,
    visual: talk(['jukebox', 'lights', 'charts'],
      [[12, 13], 'A song starts. The event has two fields: `title` and `seconds`.', 'browser -> jukebox: POST /play/Rosalie', 'jukebox => songs: Rosalie', 'browser <- jukebox: 200'],
      [17, 'Whoever listens has a record of their own. This one only wants the title.'],
      [[21, 22, 23], 'The group `lights` hears it.', 'lights <= songs: Rosalie'],
      [[29, 30, 31], 'And the group `charts` hears it, too. Neither takes anything away from the other.', 'charts <= songs: Rosalie'],
    ),
    task: 'Give the kitchen ears. `Cook` listens to `orders`, as the group `kitchen`. For each order, it hangs a ticket on the `Rail`, with `rail.hang(number, plates)`. Write a record for what the cook has to know: that’s the number and the plates.',
    given: [file('kitchen/Rail.java', `/** The rail above the stove. A ticket hangs here until the plate is out. */
@RestController
class Rail {
  private final List<String> tickets = new CopyOnWriteArrayList<>();

  void hang(long number, List<String> plates) {
    tickets.add(number + ": " + String.join(", ", plates));
  }

  @GetMapping("/rail")
  List<String> rail() {
    return tickets;
  }
}
`), ...kafkaFiles('kitchen'), file('club/Club.java', `record Visit(long number) {}

/** Counts the orders, for the regulars' free coffee. */
@RestController
class Club {
  private final AtomicInteger visits = new AtomicInteger();

  @KafkaListener(topics = "orders", groupId = "club")
  void hear(Visit visit) {
    visits.incrementAndGet();
  }

  @GetMapping("/visits")
  int visits() {
    return visits.get();
  }
}
`), ...kafkaFiles('club')],
    starter: `@Component
class Cook {
  private final Rail rail;

  Cook(Rail rail) {
    this.rail = rail;
  }
}
`,
    solution: `record Ticket(long number, List<String> plates) {}

@Component
class Cook {
  private final Rail rail;

  Cook(Rail rail) {
    this.rail = rail;
  }

  @KafkaListener(topics = "orders", groupId = "kitchen")
  void hear(Ticket order) {
    rail.hang(order.number(), order.plates());
  }
}
`,
    tests: [
      telling('Order 17 comes in: pancakes and coffee.', among('An order becomes a ticket', {}, [orders([17, 'Pancakes', 'Coffee']), settled, rail('17: Pancakes, Coffee')])),
      telling('Four orders come in. The club listens, too.', among('The kitchen and the club both hear every order', {}, [
        orders([17, 'Pancakes'], [18, 'Pie'], [19, 'Soup'], [20, 'Coffee']), settled, rail('17: Pancakes', '18: Pie', '19: Soup', '20: Coffee'),
        async t => t.assert.equal((await t.at('club').http('GET', '/visits')).body, 4, 'how many orders the club has counted'),
      ])),
      telling('The kitchen is closed for a moment. Meanwhile, somebody orders.', among('An order waits until the kitchen is back', {}, [
        t => t.stop('kitchen'), orders([17, 'Pancakes']), t => t.start('kitchen'), settled, rail('17: Pancakes'),
      ])),
      telling('The kitchen has dealt with order 17. Then it’s switched off and on.', among('Old orders don’t come again', {}, [
        orders([17, 'Pancakes']), settled, rail('17: Pancakes'), t => t.restart('kitchen'), orders([18, 'Pie']), settled, rail('18: Pie'),
      ])),
    ],
    hints: ['A record with two parts: `record Ticket(long number, List<String> plates) {}`. The names have to be the ones in the JSON.', 'Above the method: `@KafkaListener(topics = "orders", groupId = "kitchen")`. The method itself takes the record: `void hear(Ticket order)`.', 'If the club misses orders, look at the group. Two that share a name share the events.'],
    takeaway: 'Everybody who has to hear all of it gets a group of their own. Everybody who shares the work gets the same one.',
    used: 'When a shop puts a new recommendation service next to its orders, it’s exactly this: a new group on a topic that’s been there for years. The team with the orders doesn’t even hear about it.',
  },

  'spring-order': {
    mode: 'write', file: 'counter/Shout.java', services: ['counter', 'till'],
    story: 'Table 4: pancakes, then a coffee, then another coffee, then the bill. The till heard about the bill first. It printed 0.00, and the guests left, very happy. The boss looks at the topic: every event has a tidy number of its own as its key. Isn’t that how it’s done?',
    learn: [
      'Kafka keeps things in order **inside one partition** only. Between two partitions, there’s no first and second.',
      'The **key** decides on the partition. The same key always goes to the same one. So the question is: whose events must stay in order? That’s your key. In the first stop, it was the order. For a bill, it’s the table.',
      '`concurrency = "3"` at the listener starts three threads, and each looks after some of the partitions. Two tables can be dealt with at the same time, but never two events of the same table. With 6 partitions, a seventh thread would have nothing to do.',
      'Don’t give all events the same key, or they all queue up in one partition. And choose more partitions than you need today: if you add some later, a key may suddenly go somewhere else.',
    ],
    exampleIn: { file: 'jukebox/Jukebox.java', given: kafkaFiles('jukebox') },
    example: `@Configuration
class Topics {
  @Bean
  NewTopic songs() {
    return TopicBuilder.name("songs").partitions(3).build();
  }
}

@RestController
class Jukebox {
  private final KafkaTemplate<String, Object> kafka;

  Jukebox(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/songs/{title}/{what}")
  String say(@PathVariable String title, @PathVariable String what) {
    var receipt = kafka.send("songs", title, what).join();
    var place = receipt.getRecordMetadata();
    return title + " " + what + ": partition " + place.partition() + ", offset " + place.offset();
  }
}

// POST /songs/Rosalie/starts
// POST /songs/Diana/starts
// POST /songs/Rosalie/ends`,
    visual: talk(['jukebox'],
      [[4, 5], 'Three partitions. Think of three shelves, each with a queue of its own.'],
      [19, 'The title is the key. Kafka works out the partition from it: here, it’s number 2.', 'browser -> jukebox: POST /songs/Rosalie/starts', 'jukebox => songs: Rosalie'],
      [[19, 20], '`join()` waits for the receipt. In it, we see where the event has landed.', 'browser <- jukebox: 200'],
      [19, 'Another key may go to another partition: Diana lands in number 1.', 'browser -> jukebox: POST /songs/Diana/starts', 'jukebox => songs: Diana', 'browser <- jukebox: 200'],
      [[19, 21], 'Rosalie again: the same key, the same partition, the next offset. So “ends” comes after “starts”, for everybody who listens.', 'browser -> jukebox: POST /songs/Rosalie/ends', 'jukebox => songs: Rosalie', 'browser <- jukebox: 200'],
    ),
    task: 'Repair `Shout`, so that the till always hears about the bill after everything else from the same table. Other tables must not have to wait for that: their events should spread over the partitions.',
    given: [file('counter/Counter.java', `record Wish(String table, int cents) {}

/** What happens at a table: ORDERED, with a price, or BILL, when they want to pay. */
record TableEvent(String what, String table, int cents) {}

@Configuration
class Topics {
  @Bean
  NewTopic tables() {
    return TopicBuilder.name("tables").partitions(6).build();
  }
}

@RestController
class Counter {
  private final Shout shout;

  Counter(Shout shout) {
    this.shout = shout;
  }

  @PostMapping("/orders")
  void order(@RequestBody Wish wish) {
    shout.ordered(wish.table(), wish.cents());
  }

  @PostMapping("/tables/{table}/bill")
  void bill(@PathVariable String table) {
    shout.bill(table);
  }
}
`), ...kafkaFiles('counter'), file('till/Till.java', `record TableEvent(String what, String table, int cents) {}

@RestController
class Till {
  private final Map<String, Integer> open = new ConcurrentHashMap<>();
  private final Map<String, Integer> bills = new ConcurrentHashMap<>();

  /** Three threads, and each looks after two of the six partitions. */
  @KafkaListener(topics = "tables", groupId = "till", concurrency = "3")
  void hear(TableEvent event) {
    if (event.what().equals("ORDERED")) {
      open.merge(event.table(), event.cents(), Integer::sum);
    } else {
      Integer total = open.remove(event.table());
      bills.put(event.table(), total == null ? 0 : total);
    }
  }

  @GetMapping("/bills")
  Map<String, Integer> bills() {
    return new TreeMap<>(bills);
  }

  @GetMapping("/open")
  Map<String, Integer> open() {
    return new TreeMap<>(open);
  }
}
`), ...kafkaFiles('till')],
    starter: `@Component
class Shout {
  private final KafkaTemplate<String, Object> kafka;
  private final AtomicLong last = new AtomicLong();

  Shout(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  void ordered(String table, int cents) {
    kafka.send("tables", number(), new TableEvent("ORDERED", table, cents));
  }

  void bill(String table) {
    kafka.send("tables", number(), new TableEvent("BILL", table, 0));
  }

  /** Every event has a number of its own. */
  private String number() {
    return String.valueOf(last.incrementAndGet());
  }
}
`,
    solution: `@Component
class Shout {
  private final KafkaTemplate<String, Object> kafka;

  Shout(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  void ordered(String table, int cents) {
    kafka.send("tables", table, new TableEvent("ORDERED", table, cents));
  }

  void bill(String table) {
    kafka.send("tables", table, new TableEvent("BILL", table, 0));
  }
}
`,
    tests: [
      telling('Table 4 orders three times, and asks for the bill.', among('The bill has everything on it', {}, [...tables('4', 750, 200, 200), settled, till('/bills', { 4: 1150 }), till('/open', {})])),
      telling('Three tables at once.', among('Every table gets its own bill', {}, [
        ['POST /orders', { send: { table: '4', cents: 750 } }], ['POST /orders', { send: { table: '7', cents: 300 } }], ...tables('2', 500), ['POST /orders', { send: { table: '4', cents: 100 } }], ['POST /tables/7/bill', {}], ['POST /tables/4/bill', {}],
        settled, till('/bills', { 2: 500, 4: 850, 7: 300 }), till('/open', {}),
      ])),
      telling('Eight tables order, and then ask for the bill.', among('One table, one partition', {}, [
        ...['1', '2', '3', '4', '5', '6', '7', '8'].flatMap(n => tables(n, 100)),
        async t => {
          const places = Map.groupBy(await t.events('tables'), e => e.value.table)
          const torn = [...places].find(([, events]) => new Set(events.map(e => e.partition)).size > 1)
          if (torn) return `The events of table ${torn[0]} are in different partitions: ${torn[1].map(e => `${e.value.what} in ${e.partition}`).join(', ')}. So nobody can say which comes first.`
          return new Set([...places.values()].map(([e]) => e.partition)).size > 1 ? null : 'All eight tables are in the same partition. So they’re in order, but everybody queues in one line, and two of the three threads have nothing to do.'
        },
      ])),
    ],
    hints: ['Look at the key: the second value in `send`. At the moment, every event gets another one, so every event may land in another partition.', 'Which events must stay in order? Those of the same table. So all of them need the same key.', '`kafka.send("tables", table, …)`, in both methods. `number()` and the counter can go.'],
    takeaway: 'The key isn’t the name of the event. It’s the name of the queue in which it has to wait its turn.',
    used: 'Banks use the account number as the key, taxi apps the ride, and warehouses the parcel. Choosing the key is the first thing that’s discussed when somebody draws a new topic on the board.',
  },

  'spring-again': {
    mode: 'write', file: 'club/Points.java', services: ['club'], database: true,
    story: 'Ida is a regular. Last night she paid 12 dollars, and got 12 points. Then the club’s computer restarted, and she got 12 more. Now all her friends pay when it’s about to restart. How did that happen? The club had written down the points. But it was switched off before it could move its bookmark.',
    learn: [
      'Spring moves the bookmark **after** your method. If the app dies in between, the same event comes again. So nothing gets lost, but some things come twice. That’s called **at least once**, and it’s what you want: the other way round, you’d lose some.',
      'So your method has to stand it if it’s called twice. `points = 12` twice does no harm. `points + 12` does. Then you need a memory.',
      'Every event has a number of its own in it, made by the sender: the `id`. Write down in a table which ones you’ve dealt with. If it’s in there already, there’s nothing to do.',
      'The memory and the work belong in the **same transaction**: `@Transactional`. Otherwise the app could die between the two. Then it would be ticked off, but not done, or done, but not ticked off.',
    ],
    exampleIn: { file: 'jukebox/Royalties.java', given: kafkaFiles('jukebox') },
    example: `record SongPlayed(String id, String singer) {}

@Entity
class Seen {
  @Id private String id;

  protected Seen() {}

  Seen(String id) {
    this.id = id;
  }
}

interface SeenEvents extends JpaRepository<Seen, String> {}

@Component
class Royalties {
  private final SeenEvents seen;

  Royalties(SeenEvents seen) {
    this.seen = seen;
  }

  @Transactional
  @KafkaListener(topics = "played", groupId = "royalties")
  void pay(SongPlayed song) {
    if (seen.existsById(song.id())) {
      System.out.println(song.id() + ": I know that one");
      return;
    }
    seen.save(new Seen(song.id()));
    System.out.println(song.id() + ": 5 cents for " + song.singer());
  }
}

@RestController
class Jukebox {
  private final KafkaTemplate<String, Object> kafka;

  Jukebox(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/played")
  void played(@RequestBody SongPlayed song) {
    kafka.send("played", song.singer(), song);
  }
}

// POST /played {"id": "p-1", "singer": "Lou"}
// POST /played {"id": "p-1", "singer": "Lou"}
// POST /played {"id": "p-2", "singer": "Lou"}`,
    visual: talk(['jukebox', 'royalties'],
      [[44, 46], 'A song was played. The event has a number of its own: p-1.', 'browser -> jukebox: POST /played', 'jukebox => played: Lou', 'browser <- jukebox: 200'],
      [[26, 31, 32], 'The number is new. Write it down, and pay.', 'royalties <= played: Lou'],
      [[27, 28, 29], 'Here comes p-1 once more, after a restart, or because somebody sent it twice. It’s in the table, so nothing happens.', 'royalties <= played: Lou, once more'],
      [[24, 25], 'Both are in one transaction. Either all of it counts, or nothing.'],
    ),
    task: 'Repair `Points`. For every full dollar (100 cents), a guest gets one point on the card. Whatever comes twice counts once: use the table `HeardEvents`, which knows the `id` of each event. If something goes wrong, for example because there’s no such card, the event must not be ticked off.',
    given: [file('club/Club.java', `/** Somebody has paid. The id belongs to this one payment, and no other has it. */
record OrderPaid(String id, String guest, int cents) {}

@Entity
class Card {
  @Id private String guest;
  private int points;

  protected Card() {}

  Card(String guest) {
    this.guest = guest;
  }

  void add(int points) {
    this.points += points;
  }

  int points() {
    return points;
  }
}

interface Cards extends JpaRepository<Card, String> {}

/** An event that we've dealt with. */
@Entity
class Heard {
  @Id private String id;

  protected Heard() {}

  Heard(String id) {
    this.id = id;
  }
}

interface HeardEvents extends JpaRepository<Heard, String> {}

@RestController
class Club {
  private final Cards cards;

  Club(Cards cards) {
    this.cards = cards;
  }

  @PostMapping("/cards/{guest}")
  @ResponseStatus(HttpStatus.CREATED)
  void join(@PathVariable String guest) {
    cards.save(new Card(guest));
  }

  @GetMapping("/cards/{guest}")
  int points(@PathVariable String guest) {
    return cards.findById(guest).orElseThrow().points();
  }
}
`), ...kafkaFiles('club')],
    starter: `@Component
class Points {
  private final Cards cards;
  private final HeardEvents heard;

  Points(Cards cards, HeardEvents heard) {
    this.cards = cards;
    this.heard = heard;
  }

  @KafkaListener(topics = "paid", groupId = "club")
  void hear(OrderPaid paid) {
    Card card = cards.findById(paid.guest()).orElseThrow();
    card.add(paid.cents() / 100);
    cards.save(card);
  }
}
`,
    solution: `@Component
class Points {
  private final Cards cards;
  private final HeardEvents heard;

  Points(Cards cards, HeardEvents heard) {
    this.cards = cards;
    this.heard = heard;
  }

  @Transactional
  @KafkaListener(topics = "paid", groupId = "club")
  void hear(OrderPaid paid) {
    if (heard.existsById(paid.id())) {
      return;
    }
    heard.save(new Heard(paid.id()));
    Card card = cards.findById(paid.guest()).orElseThrow();
    card.add(paid.cents() / 100);
    cards.save(card);
  }
}
`,
    tests: [
      telling('Ida pays 12.80.', among('One point for every full dollar', {}, [['POST /cards/Ida', { status: 201 }], paid('p-1', 'Ida', 1280), settled, points('Ida', 12)])),
      telling('The club dies before it can move its bookmark. So the event comes again.', among('After a crash, nobody gets points twice', {}, [['POST /cards/Ida', { status: 201 }], paid('p-1', 'Ida', 1280), settled, async t => { await t.again('club', 'paid') }, points('Ida', 12)])),
      telling('Ida pays 5.00, and later 5.00 again.', among('Two payments are two payments', {}, [['POST /cards/Ida', { status: 201 }], paid('p-1', 'Ida', 500), paid('p-2', 'Ida', 500), paid('p-1', 'Ida', 500), settled, points('Ida', 10)])),
      telling('Mo pays before there’s a card for Mo. Then Mo joins, and the event comes again.', among('What went wrong isn’t ticked off', {}, [paid('p-7', 'Mo', 900), settled, ['POST /cards/Mo', { status: 201 }], async t => { await t.again('club', 'paid') }, points('Mo', 9)])),
    ],
    rules: [{ test: /@Transactional/, message: 'It counts right as long as nothing breaks. But the app could die between ticking off and adding the points. Put both in one transaction, with @Transactional.' }],
    hints: ['At the very beginning of `hear`: `if (heard.existsById(paid.id())) { return; }`.', 'If it isn’t known yet, write it down: `heard.save(new Heard(paid.id()));`.', 'Above the method: `@Transactional`. If `orElseThrow()` throws, the note in `heard` disappears again, too.'],
    takeaway: 'Kafka promises that everything comes at least once. That it counts exactly once is your job: a memory for the numbers, in the same transaction as the work.',
    used: 'It has a name, and it’s asked for in interviews: the idempotent consumer. Payment companies write it in their documentation in bold, because their events come twice as well.',
  },
}

export default { lessons }
