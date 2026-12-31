// The test of module 14.
import { ask, telling } from '../../checks.js'
import { kafkaFiles, said, settled } from './events-start.js'
import { among, file } from './parts.js'

const scan = (parcel, place, more) => ['POST /scans', { send: { parcel, place, address: '12 Elm Street, Ann Miller' }, status: 202, ...more }]

const moved = (train, track, version) => t => t.tell('moves', train, { train, track, version })
const board = want => ['GET /board', { body: want }]

const level = (sensor, cm) => t => t.tell('levels', sensor, { sensor, cm })
const book = (...want) => ['GET /book', { that: ({ body }) => (JSON.stringify(body) === JSON.stringify(want) ? null : `In the book: ${body.length ? body.join(', ') : 'nothing'}. It should be: ${want.length ? want.join(', ') : 'nothing'}.`) }]

const guest = (id, name, phone) => t => t.tell('guests', id, name === null ? null : { name, phone })
const phone = (id, want) => [`GET /phone/${id}`, want === null ? { status: 404 } : { body: want }]

const adopted = async (t, ...want) => t.assert.equal(await said(t, 'adopted'), want, 'what’s in adopted')
const LETTERS = file('shelter/Letters.java', `/** An event that waits for the postman. The subject is its key. */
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

  String topic() { return topic; }
  String subject() { return subject; }
  String body() { return body; }
  void tick() { this.sent = true; }
}

interface Letters extends JpaRepository<Letter, Long> {
  List<Letter> findBySentFalseOrderById();
}

@Configuration
@EnableScheduling
class Clock {}

/** Comes by twice a second, and takes along whatever is in the table. */
@Component
class Postman {
  private final Letters letters;
  private final KafkaTemplate<String, Object> kafka;

  Postman(Letters letters, KafkaTemplate<String, Object> kafka) {
    this.letters = letters;
    this.kafka = kafka;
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
`)

export default {
  questions: [
    ask('`orders` has 6 partitions. The group `kitchen` consists of 8 copies. What do the last two do?', ['Nothing, until one of the others drops out', 'They share a partition with another copy', 'Kafka makes two more partitions', 'They get every event as well'], 'Inside a group, each partition belongs to one copy only. So the number of partitions is the limit for how many can work at the same time.'),
    ask('A bank publishes `Deposited` and `Withdrawn`. Which key do you take?', ['The number of the account', 'A new random number for each event', 'The type of the event', 'The date'], 'What happens to one account must stay in order, so it belongs in one partition. And two accounts have nothing to do with each other, so they can be worked on at the same time.'),
    ask('Billing should hear every order as well. The kitchen has been listening for a year, with `groupId = "kitchen"`. What do you do?', ['A new listener with a group of its own', 'A second listener in the group `kitchen`', 'The kitchen passes on every order', 'A second topic, and the counter says everything twice'], 'Each group gets everything, and has its own bookmark. In the same group, the kitchen and billing would share the orders, and each would miss some.', '@KafkaListener(topics = "orders", groupId = "?")'),
    ask('Your listener has written into the database. Before the bookmark could move, the power went. What happens after the start?', ['The same event comes once more', 'The event is lost', 'Kafka asks whether it was dealt with', 'Spring takes back what was written'], 'That’s “at least once”. So your method must notice that it has dealt with this one already, for example by its number in a table.'),
    ask('You save an order, and call `kafka.send` in the same `@Transactional` method. Then the transaction is rolled back. What about the event?', ['It’s out there, about an order that doesn’t exist', 'It’s taken back, too', 'It waits for the next transaction', 'Spring deletes it from the topic'], 'The transaction of the database knows nothing about Kafka. That’s what the outbox is for: order and event in the same database, in the same transaction.'),
    ask('With the outbox, the postman sends a letter, and dies before he can tick it off. And then?', ['It’s sent twice, and whoever listens has to stand it', 'It’s never sent', 'It’s ticked off by itself', 'The order is rolled back'], 'He’d rather say it twice than not at all. Together with a listener that knows the numbers it has seen, each order counts exactly once in the end.'),
    ask('An event can’t be dealt with, because a field contains nonsense. What’s the best place for it?', ['A dead letter topic, together with the reason', 'The same topic, at the end', 'Nowhere, it’s only one', 'It’s tried again until it works'], 'Nonsense doesn’t get better by waiting. But somebody should see it, repair the reason, and be able to send it once more.'),
    ask('`DefaultErrorHandler` or `@RetryableTopic`? The events are `Ordered`, `Changed` and `Cancelled` of the same table.', ['`DefaultErrorHandler`, as it waits in the queue and keeps the order', '`@RetryableTopic`, as it’s faster', 'It makes no difference', 'Neither, you can’t try again with Kafka'], 'In a waiting room, `Ordered` could be overtaken by `Cancelled`. Then the kitchen would cook something that nobody wants any more.'),
    ask('A listener writes a report for each event, and that takes four minutes. `max.poll.records` is 500. In the log, there’s a `CommitFailedException`, and reports come twice. Why?', ['It asked for new events too seldom, so Kafka gave its partitions to somebody else', 'The topic is full', 'The events are too big', 'The key is missing'], 'Between two polls, there may be five minutes at most (`max.poll.interval.ms`). It fetched up to 500 events in one go. So fetch fewer, for example one, or do the work elsewhere and tick off by hand.'),
    ask('Which change to an event may you make without asking anybody?', ['Add a field that may be missing', 'Rename `cents` to `total`', 'Send dollars instead of cents, under the same name', 'Leave out a field that you don’t need yourself'], 'Others leave out what they don’t know. The third one is the worst: nobody gets an error, and all the sums are wrong.'),
    ask('The lag of the group `kitchen` has been growing for ten minutes. What does that mean?', ['More comes in than it can deal with, or it’s stuck', 'Kafka is getting full', 'The counter sends too slowly', 'Somebody has deleted events'], 'Lag is the number of events that a group hasn’t dealt with yet. It’s the first number to look at, and the best one for an alarm.'),
    ask('What’s the biggest difference between RabbitMQ and Kafka?', ['RabbitMQ hands out a message and then forgets it. Kafka keeps it, and everybody has a bookmark', 'RabbitMQ is only for Python', 'Kafka can’t have several listeners', 'RabbitMQ has no queues'], 'So with Kafka, you can read everything again, and new groups can come later. RabbitMQ is good at handing out jobs: with priorities, delays and rules about who gets what. Spring knows both.'),
    ask('A test starts your whole app, together with a real little Kafka that’s gone afterwards. What do you need?', ['`@EmbeddedKafka`, or a Kafka in a container with Testcontainers', 'The Kafka of production', '`@MockitoBean KafkaTemplate`, that’s the same', 'It can’t be done'], 'With a mock, you only test that `send` was called. Whether the JSON fits, whether the group is right, whether your setting is spelled correctly: only a real Kafka says so.'),
    ask('Kafka can do “exactly once”, with transactions. What does that cover?', ['What you read from Kafka, and write to Kafka', 'Everything, e-mails included', 'What you write into your database', 'Only events with a key'], 'As soon as something else is involved, a database, a bank, an e-mail, it’s up to you again: with numbers that everybody recognises.'),
    ask('Every minute, you need the ten best-loved plates of the last hour, out of thousands of orders a second. What’s made for that?', ['Kafka Streams: it counts along in windows of time, and shares the work among all copies', 'A `SELECT` over all orders, every minute', '`@Scheduled` and a list in memory', 'One partition for all'], 'It’s a library, not a server. It keeps its interim results in Kafka itself, so another copy can take over. Spring knows it with `@EnableKafkaStreams`.'),
  ],
  tasks: [
    {
      name: 'Where’s my parcel?', file: 'depot/Scanner.java', services: ['depot'],
      task: 'Each parcel is scanned at every stop on its way. From now on, others want to know about that. Tell them in the topic `scans`: a `ParcelScanned` with `parcel` and `place`. Others show the way of a parcel on a map, so its scans must stay **in order**. The address is nobody’s business. Make the topic, too, with **12** partitions.',
      given: [file('depot/Depot.java', `/** What the hand scanner sends. */
record Scan(String parcel, String place, String address) {}

@RestController
class Depot {
  private final Scanner scanner;

  Depot(Scanner scanner) {
    this.scanner = scanner;
  }

  @PostMapping("/scans")
  @ResponseStatus(HttpStatus.ACCEPTED)
  void scan(@RequestBody Scan scan) {
    scanner.scanned(scan);
  }
}
`), ...kafkaFiles('depot')],
      starter: `@Component
class Scanner {

  void scanned(Scan scan) {
  }
}
`,
      solution: `record ParcelScanned(String parcel, String place) {}

@Configuration
class Topics {
  @Bean
  NewTopic scans() {
    return TopicBuilder.name("scans").partitions(12).build();
  }
}

@Component
class Scanner {
  private final KafkaTemplate<String, Object> kafka;

  Scanner(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  void scanned(Scan scan) {
    kafka.send("scans", scan.parcel(), new ParcelScanned(scan.parcel(), scan.place()));
  }
}
`,
      tests: [
        telling('A parcel is scanned in Oslo.', among('A scan can be heard', {}, [scan('P-1', 'Oslo'), async t => t.assert.equal((await t.events('scans')).map(e => [e.value?.parcel, e.value?.place]), [['P-1', 'Oslo']], 'parcel and place in scans')])),
        telling('The hand scanner also sends the address.', among('The address stays in the depot', {}, [scan('P-1', 'Oslo'), async t => t.assert.equal((await t.events('scans')).map(e => e.value), [{ parcel: 'P-1', place: 'Oslo' }], 'what’s in scans')])),
        telling('Six parcels travel from Oslo to Bergen.', among('The way of a parcel stays in order', {}, [
          ...['Oslo', 'Voss', 'Bergen'].flatMap(place => ['P-1', 'P-2', 'P-3', 'P-4', 'P-5', 'P-6'].map(p => scan(p, place))),
          async t => {
            const ways = Map.groupBy(await t.events('scans'), e => e.value.parcel)
            for (const [parcel, events] of ways) if (new Set(events.map(e => e.partition)).size > 1) return `The scans of ${parcel} are in different partitions: ${events.map(e => `${e.value.place} in ${e.partition}`).join(', ')}.`
            if (!ways.size) return 'There’s nothing in scans.'
            return new Set([...ways.values()].map(([e]) => e.partition)).size > 1 ? null : 'All parcels are in the same partition, so everybody has to wait in one line.'
          },
        ])),
        telling('The depot has just been started.', among('The topic has 12 partitions', {}, [async t => t.assert.equal(await t.partitions('scans'), 12, 'how many partitions scans has')])),
      ],
    },
    {
      name: 'Old news', file: 'station/Board.java', services: ['station'],
      task: 'The board in the station shows from which track each train leaves. It listens to `moves`, as the group `board`. But sometimes, an event comes twice, and sometimes old news comes after new. Then people run to the wrong track. Each event has a `version`, which grows with every move of this train. **Only newer news counts.** `tracks()` returns all trains with their tracks.',
      given: [file('station/Station.java', `/** A train leaves from another track. For each train, the version grows with every move. */
record TrainMoved(String train, int track, long version) {}

@RestController
class Station {
  private final Board board;

  Station(Board board) {
    this.board = board;
  }

  @GetMapping("/board")
  Map<String, Integer> board() {
    return new TreeMap<>(board.tracks());
  }
}
`), ...kafkaFiles('station')],
      starter: `@Component
class Board {
  private final Map<String, Integer> tracks = new ConcurrentHashMap<>();

  void hear(TrainMoved move) {
    tracks.put(move.train(), move.track());
  }

  Map<String, Integer> tracks() {
    return tracks;
  }
}
`,
      solution: `@Component
class Board {
  private final Map<String, TrainMoved> last = new ConcurrentHashMap<>();

  @KafkaListener(topics = "moves", groupId = "board")
  void hear(TrainMoved move) {
    last.merge(move.train(), move, (known, news) -> news.version() > known.version() ? news : known);
  }

  Map<String, Integer> tracks() {
    Map<String, Integer> tracks = new HashMap<>();
    last.forEach((train, move) -> tracks.put(train, move.track()));
    return tracks;
  }
}
`,
      tests: [
        telling('NL7 leaves from track 4, NL9 from track 11.', among('The board shows every train', {}, [moved('NL7', 4, 1), moved('NL9', 11, 1), settled, board({ NL7: 4, NL9: 11 })])),
        telling('NL7 moves from track 4 to 6.', among('Newer news counts', {}, [moved('NL7', 4, 1), moved('NL7', 6, 2), settled, board({ NL7: 6 })])),
        telling('NL7 moves to track 4, then to 6. Then the first news comes once more.', among('Old news doesn’t', {}, [moved('NL7', 4, 1), moved('NL7', 6, 2), moved('NL7', 4, 1), settled, board({ NL7: 6 })])),
        telling('NL7 is at version 8, and NL9 only at version 2.', among('Every train has versions of its own', {}, [moved('NL7', 6, 8), moved('NL9', 11, 1), moved('NL9', 12, 2), settled, board({ NL7: 6, NL9: 12 })])),
      ],
    },
    {
      name: 'The water is rising', file: 'dam/Troubles.java', services: ['dam'],
      task: 'Sensors at a dam send how high the water is. The keeper writes it into a book. For a second now and then, the book is taken (`BookTaken`). Then the value is lost, and nobody knows. Make it try again up to **5** times, **300 ms** apart. For each sensor, the values must stay **in order**: if one has to wait, the next one mustn’t overtake it. A `Nonsense` value doesn’t get better. It goes to `levels-dlt` at once, and so does everything that still doesn’t work in the end.',
      given: [file('dam/Dam.java', `record Level(String sensor, int cm) {}

class BookTaken extends RuntimeException {
  BookTaken() {
    super("Somebody else has the book");
  }
}

class Nonsense extends RuntimeException {
  Nonsense(Level level) {
    super(level.cm() + " cm can't be, at " + level.sensor());
  }
}

@RestController
class Keeper {
  private final List<String> book = new CopyOnWriteArrayList<>();
  private volatile Instant bookIsBack = Instant.EPOCH;

  @KafkaListener(topics = "levels", groupId = "keeper")
  void write(Level level) {
    if (level.cm() < 0) throw new Nonsense(level);
    if (Instant.now().isBefore(bookIsBack)) throw new BookTaken();
    book.add(level.sensor() + " " + level.cm());
  }

  @GetMapping("/book")
  List<String> book() {
    return book;
  }

  /** Somebody else takes the book, for so many milliseconds. */
  @PostMapping("/book/taken/{ms}")
  void take(@PathVariable long ms) {
    bookIsBack = Instant.now().plusMillis(ms);
  }
}
`), ...kafkaFiles('dam', '', { texts: true })],
      starter: `@Configuration
class Troubles {
}
`,
      solution: `@Configuration
class Troubles {
  @Bean
  DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) {
    var handler = new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(300, 5));
    handler.addNotRetryableExceptions(Nonsense.class);
    return handler;
  }
}
`,
      tests: [
        telling('The book is taken for a second. Three values come in, one after the other.', among('Nothing is lost, and the order stays', {}, [['POST /book/taken/1000', {}], level('north', 210), level('north', 214), level('north', 219), t => t.forward(2500), settled, book('north 210', 'north 214', 'north 219')])),
        telling('A sensor says −999.', among('Nonsense goes aside, and the next value counts', {}, [
          level('north', -999), level('north', 211), settled, book('north 211'), async t => t.assert.equal(await said(t, 'levels-dlt'), [['north', { sensor: 'north', cm: -999 }]], 'what’s in levels-dlt'),
        ])),
        telling('The book stays away for a minute.', among('In the end, it’s a dead letter', {}, [
          ['POST /book/taken/60000', {}], level('north', 210), t => t.forward(2500), settled, book(), async t => t.assert.equal(await said(t, 'levels-dlt'), [['north', { sensor: 'north', cm: 210 }]], 'what’s in levels-dlt'),
        ])),
      ],
    },
    {
      name: 'Please forget me', file: 'hotel/Phonebook.java', services: ['hotel'], database: true,
      task: 'The night porter needs the phone numbers of all guests. They’re in the topic `guests`, **from the first day on**: the key is the number of the guest, and the value has a `name` and a `phone`. If a guest wants to be forgotten, an event with the same key comes, and its value is `null`. Write the listener, for the group `phonebook`, and keep the numbers in the table `Contacts`. An event may only be empty with `@Payload(required = false)`. You get the key with `@Header(KafkaHeaders.RECEIVED_KEY) String id`.',
      given: [file('hotel/Porter.java', `/** What's in an event. */
record Guest(String name, String phone) {}

@Entity
class Contact {
  @Id private String id;
  private String name;
  private String phone;

  protected Contact() {}

  Contact(String id, String name, String phone) {
    this.id = id;
    this.name = name;
    this.phone = phone;
  }

  String phone() { return phone; }
}

interface Contacts extends JpaRepository<Contact, String> {}

@RestController
class Porter {
  private final Phonebook phonebook;

  Porter(Phonebook phonebook) {
    this.phonebook = phonebook;
  }

  @GetMapping("/phone/{id}")
  ResponseEntity<String> phone(@PathVariable String id) {
    return ResponseEntity.of(phonebook.phoneOf(id));
  }
}
`), file('hotel/KafkaSetup.java', kafkaFiles('hotel')[0].code), file('hotel/application.properties', kafkaFiles('hotel')[1].code.replace(/# Who listens[^\n]*\n[^\n]*\n/, ''))],
      starter: `@Component
class Phonebook {
  private final Contacts contacts;

  Phonebook(Contacts contacts) {
    this.contacts = contacts;
  }

  Optional<String> phoneOf(String id) {
    return contacts.findById(id).map(Contact::phone);
  }
}
`,
      solution: `@Component
class Phonebook {
  private final Contacts contacts;

  Phonebook(Contacts contacts) {
    this.contacts = contacts;
  }

  @KafkaListener(topics = "guests", groupId = "phonebook", properties = "auto.offset.reset=earliest")
  void hear(@Header(KafkaHeaders.RECEIVED_KEY) String id, @Payload(required = false) Guest guest) {
    if (guest == null) {
      contacts.deleteById(id);
    } else {
      contacts.save(new Contact(id, guest.name(), guest.phone()));
    }
  }

  Optional<String> phoneOf(String id) {
    return contacts.findById(id).map(Contact::phone);
  }
}
`,
      tests: [
        telling('Ann arrives. Then her number changes.', among('The last number counts', {}, [guest('g-1', 'Ann', '555-0101'), guest('g-1', 'Ann', '555-0199'), settled, phone('g-1', '555-0199')])),
        telling('Mo arrived while the phone book was still switched off. Later, it’s restarted.', among('It knows those who came before', {}, [t => t.stop('hotel'), guest('g-2', 'Mo', '555-0102'), t => t.start('hotel'), settled, phone('g-2', '555-0102'), t => t.restart('hotel'), phone('g-2', '555-0102')])),
        telling('Ann wants to be forgotten. Mo doesn’t.', among('Who wants to be forgotten, is', {}, [guest('g-1', 'Ann', '555-0101'), guest('g-2', 'Mo', '555-0102'), guest('g-1', null), settled, phone('g-1', null), phone('g-2', '555-0102')])),
      ],
    },
    {
      name: 'A home for Bruno', file: 'shelter/Adoptions.java', services: ['shelter'], database: true,
      task: 'If an animal finds a home, others have to know: the vet, the newsletter, the city. `adopt(name, by)` must do two things that belong together: write down the new home (`animal.moveTo(by)`), and leave a `Letter` in the outbox. Its topic is `adopted`, the key is the name of the animal, and the body is an `AnimalAdopted` as JSON. If the animal isn’t here, throw `NotHere`. If it already has a home, throw `Taken`. The postman is already there. Kafka may be away: that’s no reason why Bruno has to stay.',
      given: [file('shelter/Animals.java', `record AnimalAdopted(String animal, String by) {}

@ResponseStatus(HttpStatus.NOT_FOUND)
class NotHere extends RuntimeException {}

@ResponseStatus(HttpStatus.CONFLICT)
class Taken extends RuntimeException {}

@Entity
class Animal {
  @Id private String name;
  private String home;

  protected Animal() {}

  Animal(String name) {
    this.name = name;
  }

  String home() { return home; }
  void moveTo(String home) { this.home = home; }
}

interface Animals extends JpaRepository<Animal, String> {}

@Component
class Arrivals implements CommandLineRunner {
  private final Animals animals;

  Arrivals(Animals animals) {
    this.animals = animals;
  }

  public void run(String... args) {
    if (animals.count() == 0) animals.saveAll(List.of(new Animal("Bruno"), new Animal("Minka")));
  }
}

@RestController
class Shelter {
  private final Adoptions adoptions;
  private final Animals animals;

  Shelter(Adoptions adoptions, Animals animals) {
    this.adoptions = adoptions;
    this.animals = animals;
  }

  @PostMapping("/animals/{name}/adoption")
  void adopt(@PathVariable String name, @RequestParam String by) {
    adoptions.adopt(name, by);
  }

  @GetMapping("/animals/{name}/home")
  ResponseEntity<String> home(@PathVariable String name) {
    return ResponseEntity.of(animals.findById(name).map(Animal::home));
  }
}
`), LETTERS, ...kafkaFiles('shelter', '# If Kafka isn\'t there, send() gives up after a second\nspring.kafka.producer.properties.max.block.ms=1000\n', { texts: true })],
      starter: `@Service
class Adoptions {
  private final Animals animals;
  private final Letters letters;
  private final JsonMapper json;

  Adoptions(Animals animals, Letters letters, JsonMapper json) {
    this.animals = animals;
    this.letters = letters;
    this.json = json;
  }

  void adopt(String name, String by) {
  }
}
`,
      solution: `@Service
class Adoptions {
  private final Animals animals;
  private final Letters letters;
  private final JsonMapper json;

  Adoptions(Animals animals, Letters letters, JsonMapper json) {
    this.animals = animals;
    this.letters = letters;
    this.json = json;
  }

  @Transactional
  void adopt(String name, String by) {
    Animal animal = animals.findById(name).orElseThrow(NotHere::new);
    if (animal.home() != null) {
      throw new Taken();
    }
    animal.moveTo(by);
    letters.save(new Letter("adopted", name, json.writeValueAsString(new AnimalAdopted(name, by))));
  }
}
`,
      tests: [
        telling('Ida takes Bruno home.', among('Bruno has a home, and everybody hears of it', {}, [
          ['POST /animals/Bruno/adoption?by=Ida', {}], ['GET /animals/Bruno/home', { body: 'Ida' }], t => t.forward(1500), t => adopted(t, ['Bruno', { animal: 'Bruno', by: 'Ida' }]),
        ])),
        telling('Then Mo wants Bruno, too.', among('Nobody can take Bruno away again', {}, [
          ['POST /animals/Bruno/adoption?by=Ida', {}], ['POST /animals/Bruno/adoption?by=Mo', { status: 409 }], ['POST /animals/Rex/adoption?by=Mo', { status: 404 }], ['GET /animals/Bruno/home', { body: 'Ida' }], t => t.forward(1500), t => adopted(t, ['Bruno', { animal: 'Bruno', by: 'Ida' }]),
        ])),
        telling('Kafka is away while Ida takes Minka.', among('It works without Kafka, and is told later', {}, [
          t => t.stop('kafka'), ['POST /animals/Minka/adoption?by=Ida', {}], ['GET /animals/Minka/home', { body: 'Ida' }], t => t.start('kafka'), t => t.forward(2800), t => adopted(t, ['Minka', { animal: 'Minka', by: 'Ida' }]),
        ])),
      ],
      rules: [{ test: /@Transactional/, message: 'It works as long as nothing goes wrong. But the new home and the letter belong together: either both, or neither. For that, there’s @Transactional.' }],
    },
  ],
}
