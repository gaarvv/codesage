// Module 14, the last stops: events that change over the years, a new question for old events, and the message that stops everything.
import { telling } from '../../checks.js'
import { talk } from '../../talk.js'
import { kafkaFiles, said, settled } from './events-start.js'
import { among, file } from './parts.js'

const sale = event => t => t.tell('orders', 'till-1', event)
const takings = want => ['GET /takings', { body: want }]

const order = (number, plate, pieces) => t => t.tell('orders', number, { number, plate, pieces, cents: 450 * pieces })
const hits = (...want) => ['GET /hits', { that: ({ body }) => {
  const got = body.map(h => `${h.pieces} × ${h.plate}`)
  return JSON.stringify(got) === JSON.stringify(want) ? null : `The list says ${got.length ? got.join(', ') : 'nothing'}. It should be ${want.length ? want.join(', ') : 'empty'}.`
} }]

const ticket = (number, ...plates) => t => t.tell('orders', 'table-4', { number, table: '4', plates })
const rail = (...want) => ['GET /rail', { that: ({ body }) => (JSON.stringify(body) === JSON.stringify(want) ? null : `On the rail: ${body.length ? body.join(' | ') : 'nothing'}. It should be: ${want.length ? want.join(' | ') : 'nothing'}.`) }]

export const lessons = {
  'spring-shape': {
    mode: 'write', file: 'till/Sale.java', services: ['till'],
    story: 'The Starlight Diner has a second house now, in Paris. So orders got a new field, `currency`, and `cents` is called `total`. The till’s record was changed in five minutes, and everything ran. In March, the accountant wanted to add up last year again. 40,000 old orders went through the till. It could read none of them.',
    learn: [
      'A topic keeps events for a long time. So in the same topic, there are old ones and new ones, and you can’t repaint the old ones. Whoever reads has to understand **both**.',
      'Fields that you don’t know are left out. But a missing `int` is an error, as an `int` can’t be empty. Take `Integer` for a field that may be missing. In the short constructor of the record, put in what’s meant then: `if (tip == null) tip = 0;`.',
      'If a field had another name before, say so: `@JsonAlias("cents") int total` reads `total`, and `cents` as well.',
      'And if **you** write events: only add something, and never rename or remove anything. If it has to be, send both for a while, until everybody reads the new one. First the readers change, then the writer. If nothing fits any more, take a new topic: `orders-v2`.',
    ],
    exampleIn: { file: 'jukebox/Charts.java', given: kafkaFiles('jukebox') },
    example: `record Played(String title, @JsonAlias("singer") String artist, Integer stars) {
  Played {
    if (stars == null) stars = 3;
  }
}

@Component
class Charts {
  @KafkaListener(topics = "played", groupId = "charts")
  void hear(Played song) {
    System.out.println(song.artist() + ", " + song.title() + ": " + "*".repeat(song.stars()));
  }
}

@RestController
class Jukebox {
  private final KafkaTemplate<String, Object> kafka;

  Jukebox(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/played")
  void played(@RequestBody Map<String, Object> event) {
    kafka.send("played", "box-1", event);
  }
}

// POST /played {"title": "Diana", "singer": "Paul"}
// POST /played {"title": "Lucille", "artist": "Richard", "stars": 5}
// POST /played {"title": "Rosalie", "artist": "Sam", "coin": "dime"}`,
    visual: talk(['jukebox', 'charts'],
      [[1, 3], 'An event from last year. It says `singer`, and knows nothing about stars. We read it all the same: Paul, and three stars.', 'jukebox => played: Diana', 'charts <= played: Diana'],
      [1, 'A new one. It has all three fields, with their new names.', 'jukebox => played: Lucille', 'charts <= played: Lucille'],
      [[1, 3], 'And one with a field we’ve never seen, `coin`. We don’t care. The stars are missing, so there are three again.', 'jukebox => played: Rosalie', 'charts <= played: Rosalie'],
    ),
    task: 'Repair the record `Sale`, so that the till understands orders of every age. Last year: `{"number": 1, "cents": 900}`. Now: `{"number": 2, "total": 900, "currency": "EUR"}`. Since today, some have a `tip`, too. If the currency is missing, it was `USD`. If the tip is missing, there was none.',
    given: [file('till/Till.java', `@RestController
class Till {
  private final Map<String, Integer> takings = new ConcurrentHashMap<>();

  @KafkaListener(topics = "orders", groupId = "till")
  void hear(Sale sale) {
    takings.merge(sale.currency(), sale.total() + sale.tip(), Integer::sum);
  }

  /** What's in the till, by currency, in cents. */
  @GetMapping("/takings")
  Map<String, Integer> takings() {
    return new TreeMap<>(takings);
  }
}
`), ...kafkaFiles('till')],
    starter: `record Sale(long number, int total, String currency, int tip) {}
`,
    solution: `record Sale(long number, @JsonAlias("cents") int total, String currency, Integer tip) {
  Sale {
    if (currency == null) currency = "USD";
    if (tip == null) tip = 0;
  }
}
`,
    tests: [
      telling('An order from today: `{"number": 3, "total": 900, "currency": "EUR", "tip": 100}`', among('The newest orders', {}, [sale({ number: 3, total: 900, currency: 'EUR', tip: 100 }), settled, takings({ EUR: 1000 })])),
      telling('An order from yesterday: `{"number": 2, "total": 700, "currency": "EUR"}`', among('Orders without a tip', {}, [sale({ number: 2, total: 700, currency: 'EUR' }), settled, takings({ EUR: 700 })])),
      telling('An order from last year: `{"number": 1, "cents": 450}`', among('Orders from last year', {}, [sale({ number: 1, cents: 450 }), settled, takings({ USD: 450 })])),
      telling('All sorts, one after the other. One even has a field `waiter`.', among('All together, in one topic', {}, [
        sale({ number: 1, cents: 450 }), sale({ number: 2, total: 700, currency: 'EUR' }), sale({ number: 3, total: 900, currency: 'EUR', tip: 100 }), sale({ number: 4, total: 300, currency: 'USD', waiter: 'Mo' }), settled, takings({ EUR: 1700, USD: 750 }),
      ])),
    ],
    hints: ['`int tip` can’t be empty, so an order without a tip isn’t read at all. With `Integer tip`, it is, and `tip` is `null`.', 'A record can have a short constructor, without parentheses: `Sale { if (tip == null) tip = 0; }`. The same goes for the currency.', 'The old name goes in front of the field: `@JsonAlias("cents") int total`.'],
    takeaway: 'Read generously, and write carefully. Whoever says something in a topic makes a promise to people they’ve never met.',
    used: 'Bigger companies let a machine watch over this. In a schema registry, the shape of each event is written down, and a change that would lock out old readers is refused before it goes live.',
  },

  'spring-replay': {
    mode: 'write', file: 'charts/Charts.java', services: ['charts'], database: true,
    story: 'New Year’s Eve. The boss wants to hang up a list at midnight: the best-loved plates of the year. “What a pity that nobody has counted.” But every single order is still there, in the topic. You only have to read it once more, from the first of January.',
    learn: [
      'Reading doesn’t delete anything. So a **new group** can still hear old events. As it has no bookmark yet, `auto.offset.reset` decides where it begins. Without any setting, that’s `latest`: at the end, so it only hears what’s said from now on. `earliest` is the beginning.',
      'You can say it for one listener only: `@KafkaListener(…, properties = "auto.offset.reset=earliest")`. Once the group has a bookmark, the setting doesn’t matter any more.',
      'What you build from the events is a **view**: a table of your own, for this one question. If it’s only in memory, it’s gone after a restart. And the bookmark is at the end by then, so the old events don’t come again.',
      'If you’ve made a mistake, repair it, put the bookmark back to the start, and read it all again. For that, reading twice mustn’t count twice. So don’t add up. Store **one row for each order**, under its number, and let the database do the sum.',
    ],
    exampleIn: { file: 'jukebox/Stars.java', given: kafkaFiles('jukebox') },
    example: `record Played(String id, String singer) {}

@Entity
class Play {
  @Id private String id;
  private String singer;

  protected Play() {}

  Play(String id, String singer) {
    this.id = id;
    this.singer = singer;
  }
}

interface Plays extends JpaRepository<Play, String> {
  long countBySinger(String singer);
}

@RestController
class Stars {
  private final Plays plays;
  private final KafkaTemplate<String, Object> kafka;

  Stars(Plays plays, KafkaTemplate<String, Object> kafka) {
    this.plays = plays;
    this.kafka = kafka;
  }

  @KafkaListener(topics = "played", groupId = "stars", properties = "auto.offset.reset=earliest")
  void hear(Played song) {
    plays.save(new Play(song.id(), song.singer()));
  }

  @PostMapping("/played")
  void played(@RequestBody Played song) {
    kafka.send("played", song.singer(), song);
  }

  @GetMapping("/stars/{singer}")
  long stars(@PathVariable String singer) {
    return plays.countBySinger(singer);
  }
}

// POST /played {"id": "p-1", "singer": "Lou"}
// POST /played {"id": "p-2", "singer": "Lou"}
// POST /played {"id": "p-1", "singer": "Lou"}
// WAIT 1s
// GET /stars/Lou`,
    visual: talk(['jukebox', 'stars'],
      [[36, 37], 'All year long, songs are played. Nobody counts them.', 'jukebox => played: p-1', 'jukebox => played: p-2'],
      [30, 'In December, somebody wants to know. The new group begins at the very start.', 'stars on', 'stars <= played: p-1', 'stars <= played: p-2'],
      [32, 'For each song, there’s one row, under its own number.'],
      [32, 'Here comes p-1 once more. It’s written into the same row as before, so nothing is counted twice.', 'stars <= played: p-1, once more'],
      [[17, 42], 'The database counts the rows: Lou has two.', 'browser -> stars: GET /stars/Lou', 'browser <- stars: 200'],
    ),
    task: 'Repair `Charts`. It must hear **all** orders, from the very first one, and not only from now on. It must survive a restart, and it mustn’t count anything twice, even if somebody has it read the whole topic again. For that, save a `Sold` for each order. The query in `SoldPlates` already does the sum.',
    given: [file('charts/SoldPlates.java', `record OrderPlaced(long number, String plate, int pieces) {}

record Hit(String plate, long pieces) {}

/** One row for each order. */
@Entity
class Sold {
  @Id private Long number;
  private String plate;
  private int pieces;

  protected Sold() {}

  Sold(long number, String plate, int pieces) {
    this.number = number;
    this.plate = plate;
    this.pieces = pieces;
  }
}

interface SoldPlates extends JpaRepository<Sold, Long> {
  @Query("select s.plate, sum(s.pieces) from Sold s group by s.plate order by sum(s.pieces) desc, s.plate")
  List<Hit> hits();
}
`), file('charts/KafkaSetup.java', kafkaFiles('charts')[0].code), file('charts/application.properties', kafkaFiles('charts')[1].code.replace(/# Who listens[^\n]*\n[^\n]*\n/, ''))],
    starter: `@RestController
class Charts {
  private final Map<String, Integer> counts = new ConcurrentHashMap<>();

  @KafkaListener(topics = "orders", groupId = "charts")
  void hear(OrderPlaced order) {
    counts.merge(order.plate(), order.pieces(), Integer::sum);
  }

  @GetMapping("/hits")
  List<Hit> hits() {
    return counts.entrySet().stream()
        .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
        .map(e -> new Hit(e.getKey(), e.getValue()))
        .toList();
  }
}
`,
    solution: `@RestController
class Charts {
  private final SoldPlates sold;

  Charts(SoldPlates sold) {
    this.sold = sold;
  }

  @KafkaListener(topics = "orders", groupId = "charts", properties = "auto.offset.reset=earliest")
  void hear(OrderPlaced order) {
    sold.save(new Sold(order.number(), order.plate(), order.pieces()));
  }

  @GetMapping("/hits")
  List<Hit> hits() {
    return sold.hits();
  }
}
`,
    tests: [
      telling('Three orders were placed while nobody was counting. Then `charts` is started.', among('It hears what was said before it existed', {}, [
        t => t.stop('charts'), order(1, 'Pie', 2), order(2, 'Soup', 1), order(3, 'Pie', 1), t => t.start('charts'), settled, hits('3 × Pie', '1 × Soup'),
      ])),
      telling('Orders come in while it’s running.', among('And it goes on counting', {}, [order(1, 'Soup', 1), settled, order(2, 'Pancakes', 4), settled, hits('4 × Pancakes', '1 × Soup')])),
      telling('After three orders, `charts` is restarted. Then there’s one more.', among('The list survives a restart', {}, [
        order(1, 'Pie', 2), order(2, 'Soup', 1), order(3, 'Pie', 1), settled, t => t.restart('charts'), order(4, 'Soup', 4), settled, hits('5 × Soup', '3 × Pie'),
      ])),
      telling('Somebody puts the bookmark back to the beginning, and the whole topic is read again.', among('Reading it all again changes nothing', {}, [
        order(1, 'Pie', 2), order(2, 'Soup', 1), settled, async t => { await t.replay('charts', 'orders') }, hits('2 × Pie', '1 × Soup'),
      ])),
    ],
    hints: ['The setting belongs into the annotation: `properties = "auto.offset.reset=earliest"`.', 'Instead of the map, `Charts` gets a `SoldPlates sold` in the constructor. For each order: `sold.save(new Sold(order.number(), order.plate(), order.pieces()))`.', 'As the number is the `@Id`, the same order always lands in the same row. And `hits()` only returns `sold.hits()`.'],
    takeaway: 'The events are the diary, and your tables are only what you’ve made of it today. You can always read it again, and ask something else.',
    used: 'When the New York Times rebuilt its website, it kept every article since 1851 in one Kafka topic. Each new search or list reads it from the beginning, and builds its own view.',
  },

  'spring-pill': {
    mode: 'incident',
    home: 'kitchen', services: ['kitchen'], topics: ['orders'],
    story: 'Friday, a full house, and it’s quiet in the kitchen. At 19:02, the last slip came through the hatch. The counter still takes orders, and sends every one of them. The kitchen has been restarted three times. It doesn’t help: no order arrives, not even from the other tables. And its log grows by a gigabyte a minute.',
    log: `$ kafka-consumer-groups --bootstrap-server kafka:9092 --describe --group kitchen

GROUP           TOPIC           PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
kitchen         orders          0          1               37              36
kitchen         orders          1          5               52              47
kitchen         orders          2          1               18              17

$ kubectl logs kitchen-1
2026-12-30T19:02:31.119Z  INFO 1 --- [ntainer#0-0-C-1] com.example.kitchen.Kitchen              : Order 40 for table 4
2026-12-30T19:02:31.119Z  INFO 1 --- [ntainer#0-0-C-1] com.example.kitchen.Kitchen              : Order 41 for table 4
2026-12-30T19:02:31.120Z  INFO 1 --- [ntainer#0-0-C-1] com.example.kitchen.Kitchen              : Order 38 for table 2
2026-12-30T19:02:31.766Z ERROR 1 --- [ntainer#0-0-C-1] o.a.k.c.c.internals.CompletedFetch       : [Consumer clientId=consumer-kitchen-1, groupId=kitchen] Value Deserializers with error: Deserializers{keyDeserializer=org.apache.kafka.common.serialization.StringDeserializer@48c6d6bc, valueDeserializer=org.springframework.kafka.support.serializer.JacksonJsonDeserializer@4ade79cf}
2026-12-30T19:02:31.769Z ERROR 1 --- [ntainer#0-0-C-1] o.s.k.l.KafkaMessageListenerContainer    : Consumer exception

java.lang.IllegalStateException: This error handler cannot process 'SerializationException's directly; please consider configuring an 'ErrorHandlingDeserializer' in the value and/or key deserializer
    at org.springframework.kafka.listener.DefaultErrorHandler.handleOtherException(DefaultErrorHandler.java:181)
    at org.springframework.kafka.listener.KafkaMessageListenerContainer$ListenerConsumer.handleConsumerException(KafkaMessageListenerContainer.java:2227)
    ... 3 more lines of Java, Spring and Tomcat
Caused by: org.apache.kafka.common.errors.RecordDeserializationException: Error deserializing VALUE for partition orders-1 at offset 5. If needed, please seek past the record to continue consumption.
    at org.apache.kafka.clients.consumer.internals.CompletedFetch.newRecordDeserializationException(CompletedFetch.java:348)
    at org.apache.kafka.clients.consumer.internals.CompletedFetch.parseRecord(CompletedFetch.java:332)
    ... 12 more lines of Java, Spring and Tomcat
    ... 2 common frames omitted
Caused by: org.apache.kafka.common.errors.SerializationException: Can't deserialize data from topic [orders]
    at org.springframework.kafka.support.serializer.JacksonJsonDeserializer.deserialize(JacksonJsonDeserializer.java:586)
    at org.apache.kafka.common.serialization.Deserializer.deserialize(Deserializer.java:116)
    ... 1 more lines of Java, Spring and Tomcat
    ... 14 common frames omitted
Caused by: tools.jackson.core.exc.StreamReadException: Unrecognized token 'hello': was expecting (JSON String, Number, Array, Object or token 'null', 'true' or 'false')
 at [Source: REDACTED (\`StreamReadFeature.INCLUDE_SOURCE_IN_LOCATION\` disabled); byte offset: #0]
    at tools.jackson.core.JsonParser._constructReadException(JsonParser.java:1856)
    ... 8 more lines of Java, Spring and Tomcat
    ... 16 common frames omitted

2026-12-30T19:02:31.773Z ERROR 1 --- [ntainer#0-0-C-1] o.a.k.c.c.internals.CompletedFetch       : [Consumer clientId=consumer-kitchen-1, groupId=kitchen] Value Deserializers with error: Deserializers{keyDeserializer=org.apache.kafka.common.serialization.StringDeserializer@48c6d6bc, valueDeserializer=org.springframework.kafka.support.serializer.JacksonJsonDeserializer@4ade79cf}
2026-12-30T19:02:31.773Z ERROR 1 --- [ntainer#0-0-C-1] o.s.k.l.KafkaMessageListenerContainer    : Consumer exception`,
    find: {
      ask: 'The log says the same thing over and over, five thousand times a second. Here’s one round. Click the line that says **which** event the kitchen is stuck at.',
      line: 19,
      leads: 5,
      right: 'There it is: the topic `orders`, partition 1, offset 5. The table at the top says the same: the bookmark is at 5, and doesn’t move. And further down, you can see what’s written there: `hello`. That’s no order. It’s not even JSON.',
      wrong: {
        '1-7': 'Good place to begin: the bookmark of partition 1 is at 5, and 47 events wait behind it. But the other two partitions don’t move either. Which of the three has the trouble? The log says so.',
        '8-11': 'Here, all was still well. These three orders became slips.',
        '12-14': 'This says who couldn’t read it: the `JacksonJsonDeserializer`. Keep that name for the repair. But what couldn’t it read?',
        15: 'That’s good advice, and you’ll need it in a minute. But it doesn’t say which event is to blame. Read on, to the first “Caused by”.',
        '16-18': 'That’s only the way through Spring. Look for the lines that begin with “Caused by”.',
        '20-23': 'That’s only the way through Kafka’s own code. The line above is the one that says something.',
        24: 'The topic is right. But which of its events? One “Caused by” further up, it’s more exact.',
        '25-28': 'That’s only the way to the error. Look for the lines that begin with “Caused by”.',
        29: 'That’s **what** is written in it: `hello`. Well found! But **where** is it? For that, look further up.',
        '30-34': 'Jackson says that it stumbles over the very first letter. But of which event?',
        '35-36': 'And here, it all begins again, four milliseconds later. The answer is in the lines above.',
      },
      otherwise: 'Every event has an address: the topic, the partition and the offset. Which line has all of it?',
    },
    learn: [
      'Kafka hands out **bytes**. Before your method is called, somebody has to turn them into a `Ticket`: the deserializer. Here, it does so while the events are being fetched. So if it fails, there’s no event yet, and nothing that Spring could hand to your method, or to an error handler.',
      'The bookmark only moves on when an event has been dealt with. This one never is. So it’s fetched again, and fails again, for ever. It’s called a **poison pill**. A restart doesn’t help, as the pill is still there. And the same thread also looks after the other partitions, so they stand still as well.',
      'The `ErrorHandlingDeserializer` wraps around the real one. If that one fails, it hands on an empty event with a note: “couldn’t be read”. Now Spring has something in its hands. It doesn’t even try again, but goes straight to the error handler, and from there to `orders-dlt`.',
      'In the other stops, this couldn’t happen: they fetch plain text, and a converter makes the record from it, right before your method. Then the error handler is already there. Both ways are fine. But a deserializer that can fail never goes in on its own.',
      'Watch the **lag**: how many events a group hasn’t dealt with yet. A few are normal. If it only ever grows, somebody is stuck. That’s the first number to look at, long before the log.',
    ],
    errors: [
      { name: 'RecordDeserializationException', says: 'org.apache.kafka.common.errors.RecordDeserializationException: Error deserializing VALUE for partition orders-1 at offset 5. If needed, please seek past the record to continue consumption.', means: 'What’s at this place can’t be turned into what you want. It was damaged, or never meant for you.', fix: 'Wrap the deserializer into an `ErrorHandlingDeserializer`. To have a look at the event: `kafka-console-consumer --topic orders --partition 1 --offset 5 --max-messages 1`.' },
      { name: 'MessageConversionException', says: 'org.springframework.messaging.converter.MessageConversionException: Cannot convert from [java.lang.String] to [com.example.kitchen.Ticket] for GenericMessage', means: 'Your listener wants a record, but it got plain text, as nobody has told Spring that it’s JSON.', fix: 'Add a bean of the type `RecordMessageConverter` that returns a `StringJacksonJsonMessageConverter`, as in `KafkaSetup`.' },
      { name: 'Can’t convert value of class', says: 'org.apache.kafka.common.errors.SerializationException: Can\'t convert value of class com.example.counter.OrderPlaced to class org.apache.kafka.common.serialization.StringSerializer specified in value.serializer', means: 'You want to send a record, but the settings only know text.', fix: 'Set `spring.kafka.producer.value-serializer` to the `JacksonJsonSerializer`.' },
      { name: 'Topic … not present in metadata', says: 'org.apache.kafka.common.errors.TimeoutException: Topic orders not present in metadata after 60000 ms.', means: 'For a whole minute, `send` has tried to find somebody who knows this topic. Mostly, Kafka isn’t there at all, or the address is wrong. Or the topic doesn’t exist, and nobody may create one.', fix: 'Can you reach the address in `spring.kafka.bootstrap-servers` from where the app runs? In a container, `localhost` is the container itself. Then see whether the topic is there: `kafka-topics --list`.' },
      { name: 'CommitFailedException', says: 'org.apache.kafka.clients.consumer.CommitFailedException: Offset commit cannot be completed since the consumer is not part of an active group for auto partition assignment; it is likely that the consumer was kicked out of the group.', means: 'Your listener took so long that Kafka gave it up, and handed its partitions to somebody else. Now those events are done twice.', fix: 'Everything that’s fetched in one go must be done within `max.poll.interval.ms`, which is five minutes. So fetch less at once, with `spring.kafka.consumer.max-poll-records`, or be faster. Only then think about a longer time.' },
      { name: 'UNKNOWN_TOPIC_OR_PARTITION', says: 'The metadata response from the cluster reported a recoverable issue with correlation id 2 : {ordres=UNKNOWN_TOPIC_OR_PARTITION}', means: 'Somebody listens to a topic that doesn’t exist. It’s only a warning, and it comes again and again. Often it’s a typing mistake.', fix: 'Read the name letter by letter. If it’s right, create the topic with a `NewTopic` bean, so that it’s there before anybody needs it.' },
    ],
    task: 'Repair `application.properties`. What isn’t an order must not stop the kitchen: it’s put aside, into `orders-dlt`, and the next order gets its turn.',
    file: 'kitchen/application.properties',
    starter: `# Where Kafka is
spring.kafka.bootstrap-servers=\${KAFKA:localhost:9092}
spring.kafka.consumer.auto-offset-reset=earliest
# Every event becomes a Ticket
spring.kafka.consumer.value-deserializer=org.springframework.kafka.support.serializer.JacksonJsonDeserializer
spring.kafka.consumer.properties.spring.json.value.default.type=com.example.kitchen.Ticket
`,
    solution: `# Where Kafka is
spring.kafka.bootstrap-servers=\${KAFKA:localhost:9092}
spring.kafka.consumer.auto-offset-reset=earliest
# Every event becomes a Ticket. If that doesn't work, it's handed on as an error
spring.kafka.consumer.value-deserializer=org.springframework.kafka.support.serializer.ErrorHandlingDeserializer
spring.kafka.consumer.properties.spring.deserializer.value.delegate.class=org.springframework.kafka.support.serializer.JacksonJsonDeserializer
spring.kafka.consumer.properties.spring.json.value.default.type=com.example.kitchen.Ticket
`,
    given: [file('kitchen/Kitchen.java', `record Ticket(long number, String table, List<String> plates) {}

@RestController
class Kitchen {
  private static final Logger log = LoggerFactory.getLogger(Kitchen.class);

  private final List<String> rail = new CopyOnWriteArrayList<>();

  @KafkaListener(topics = "orders", groupId = "kitchen")
  void hear(Ticket ticket) {
    log.info("Order {} for table {}", ticket.number(), ticket.table());
    rail.add(ticket.number() + ": " + String.join(", ", ticket.plates()));
  }

  @GetMapping("/rail")
  List<String> rail() {
    return rail;
  }
}
`), file('kitchen/Troubles.java', `@Configuration
class Troubles {
  /** What fails is tried twice more. Then it goes to orders-dlt. */
  @Bean
  DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) {
    return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(500, 2));
  }

  /** What we send goes out as JSON. What is text or bytes already goes out as it is. */
  @Bean
  DefaultKafkaProducerFactoryCustomizer texts() {
    var byType = new DelegatingByTypeSerializer(Map.of(
        String.class, new StringSerializer(),
        byte[].class, new ByteArraySerializer(),
        Object.class, new JacksonJsonSerializer<>()), true);
    return factory -> ((DefaultKafkaProducerFactory<Object, Object>) factory).setValueSerializer(byType);
  }
}
`)],
    alarm: [...['4', '7', '4', '2', '4', '4', '4'].map((table, i) => [`TELL orders table-${table}`, { number: 35 + i, table, plates: ['Pancakes'] }]), ['WAIT 1s'], ['TELL orders table-4', 'hello'], ['TELL orders table-4', { number: 42, table: '4', plates: ['Soup'] }], ['WAIT 0.1s'], ['GET /rail']],
    tests: [
      telling('An order for pancakes, and one for soup.', among('On a normal evening, all goes well', {}, [ticket(41, 'Pancakes'), ticket(42, 'Soup'), settled, rail('41: Pancakes', '42: Soup')])),
      telling('Somebody writes “hello” into the topic, between two orders.', among('A strange text doesn’t stop the kitchen', {}, [ticket(41, 'Pancakes'), t => t.tell('orders', 'table-4', 'hello'), ticket(42, 'Soup'), settled, rail('41: Pancakes', '42: Soup')])),
      telling('The same again. Where’s the “hello” now?', among('The strange text is put aside, as it was', {}, [t => t.tell('orders', 'table-4', 'hello'), ticket(42, 'Soup'), settled, async t => t.assert.equal(await said(t, 'orders-dlt'), [['table-4', 'hello']], 'what’s in orders-dlt')])),
      telling('The “hello” is already there when the kitchen opens.', among('Nor does it when the kitchen is started again', {}, [t => t.stop('kitchen'), t => t.tell('orders', 'table-4', 'hello'), ticket(42, 'Soup'), t => t.start('kitchen'), settled, rail('42: Soup')])),
    ],
    hints: ['The text is turned into a `Ticket` before Spring even gets to see the event. So no error handler can help. Something has to catch it earlier.', 'The log names it: `ErrorHandlingDeserializer`. It takes the place of the `JacksonJsonDeserializer` in `value-deserializer`.', 'It has to know who does the real work. That’s one more line: `spring.kafka.consumer.properties.spring.deserializer.value.delegate.class=org.springframework.kafka.support.serializer.JacksonJsonDeserializer`.'],
    takeaway: 'Whatever comes from outside may be broken. Make sure that the broken thing falls on your table, and not in front of the door.',
    after: {
      first: 'People are hungry, so first let the queue move. Stop the kitchen, and put its bookmark behind the pill: `kafka-consumer-groups --group kitchen --topic orders:1 --reset-offsets --to-offset 6 --execute`. Then start it again. Before that, read what you’re skipping, and write it down.',
      never: 'Never a deserializer that can fail without an `ErrorHandlingDeserializer` around it. A lamp on the lag that goes on when it’s been growing for five minutes. And who may write into a topic is decided by Kafka, not by chance: this “hello” came from a colleague who only wanted to see whether the connection works.',
    },
  },
}

export default { lessons }
