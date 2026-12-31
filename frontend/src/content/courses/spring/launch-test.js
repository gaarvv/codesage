// The test of module 15, and with it the last one of the course. Some of its questions look back over all fifteen.
import { ask, asks, telling } from '../../checks.js'
import { file } from './parts.js'

// ---- The finish line ----
const passes = async (t, ...all) => { for (const it of all) { const [runner, place] = it.split(' '); const { status } = await t.http('POST', `/passes/${runner}/${place}`); t.assert.equal(status, 200, `the status of POST /passes/${runner}/${place}`) } }
const follow = (t, runner, last) => t.listen(`/live/${runner}`, last ? { headers: { 'Last-Event-ID': String(last) } } : {})
const heard = async (t, line, want, who) => t.assert.equal((await line.heard()).filter(e => e.data !== undefined).map(e => e.data.place), want, `what ${who} has heard`)

// ---- The audio guide ----
const heardBy = (exhibition, count, look) => [`GET /voices/${exhibition}?visitors=${count}`, { that: ({ body }) => look(body) }]
const near = (got = 0, want, all) => Math.abs(got / all - want / 100) < .06
const shares = want => body => { const all = Object.values(body).reduce((a, b) => a + b, 0); const bad = Object.entries(want).find(([voice, percent]) => !near(body[voice], percent, all)); return !all ? 'Nobody has heard anything.' : bad ? `Of ${all} visitors, about ${bad[1]}% should hear the voice “${bad[0]}”, but it was ${Math.round((body[bad[0]] ?? 0) / all * 100)}%.` : null }

// ---- Room numbers ----
const old = (method, path, more) => [`${method} /old${path}`, more]

// ---- Midnight ----
const valid = (city, day, at, want) => [`GET /valid?city=${city}&day=${day}&at=${at}`, { body: want }]

export default {
  questions: [
    ask('A page shows how many tickets are left. It only listens, and never sends anything on that line. What’s the simplest thing that fits?', ['Server-sent events', 'A WebSocket', 'A question every 100 ms', 'Kafka in the browser'], 'It’s plain HTTP, the browser calls again by itself, and it says what it has heard last. A WebSocket is worth it when both sides talk a lot.'),
    ask('A phone comes out of a tunnel, and its `EventSource` calls again. How does your app know what the phone has missed?', ['From the header `Last-Event-ID`', 'From the cookie', 'It can’t know', 'From the IP address'], 'The browser remembers the last `id` that you’ve sent, and brings it along. So give your events an `id`.'),
    ask('Ten people have a page open that stays connected. Nobody else gets a connection to the database, though no thread is working. What’s the reason?', ['`spring.jpa.open-in-view` is on, so each open answer keeps its connection', 'The pool has a leak', 'The database is down', 'There are too few threads'], 'With `false`, a connection goes back as soon as the transaction is over, and not only when the answer has been sent.'),
    ask('The sale begins at nine, and forty thousand people click at once. Your app can serve 500 at a time. What helps the most?', ['Give everybody a number, and let in as many as there’s room for', 'Ask everybody to try again', 'Longer timeouts', 'A bigger page'], 'The work has to wait somewhere. In a line with numbers it’s cheap, and everybody knows where they stand. As open requests, it takes down the app.'),
    ask('10 percent of the guests should see the new checkout. Why not `Math.random() < 0.1`?', ['With each click, the page would change back and forth for the same guest', 'It’s too slow', 'It’s never exactly 10 percent', '`random` isn’t safe'], 'Make a number out of the name of the switch and the guest. Then everybody stays on their side, and whoever is in stays in when it grows.'),
    ask('You rename a column in a script. The first new copy starts, and the two old ones are still running. What happens?', ['The old ones fail with every question about that column', 'Nothing, each copy has its own table', 'The script waits until the old ones are gone', 'Flyway renames it in the old code as well'], 'All copies share the table. So add the new column, write both, fill in the old rows, read the new one, and remove the old one at the very end.'),
    ask('Which change can last week’s version live with?', ['A new column that may be empty', 'A new column with `NOT NULL` and nothing else', 'A column with another name', 'A column that’s gone'], 'It doesn’t know the new column, so its `INSERT` leaves it out. That works if the column may be empty, or has a `DEFAULT`.'),
    ask('Kubernetes wants to stop a copy of your app. What does it do first?', ['It sends a signal, waits up to 30 seconds, and only then pulls the plug', 'It pulls the plug', 'It waits until nobody has a page open', 'It asks the database'], 'Those seconds belong to you: say goodbye to open lines, finish what you’ve begun, and write down what’s only in memory.'),
    ask('A seat is held “until 21:15”. The app compares with `LocalDateTime.now()`. On which night does that go wrong?', ['When the clocks change', 'On 29 February', 'On New Year’s Eve', 'Never'], 'One hour is missing, or comes twice. A moment is an `Instant`. The time on the wall is only for people.'),
    ask('The new checkout has a mistake. What’s the quickest way back?', ['Switch off its flag', 'Bring back the old version', 'Repair it, and bring out a new version', 'Change the table back'], 'That takes a second, and nothing has to be brought out. Afterwards, look for the mistake in peace.'),
    ask('A guest’s phone sends back the price that you told it two minutes ago. How do you know that nobody has changed it?', ['By a signature over the price, the way and the time', 'By asking the phone', 'By the length of the number', 'You encrypt the page'], 'Whoever changes one of the three needs a new signature, and only you have the key for it.'),
    ask('A program runs for two seconds, a thousand times a day, and each time you wait four seconds until Spring is up. What could help?', ['A native image, made with GraalVM', 'More memory', 'A second copy', 'WebFlux'], 'It starts in a fraction of a second, and needs less memory. The price: building takes minutes, and whatever is only found by reflection has to be announced.'),
    ask('A team wants to rewrite its app with WebFlux, as its threads spend their time waiting for the database. What would you try first?', ['Virtual threads, as the code stays the way it is', 'Kafka', 'A native image', 'Nothing else can help'], 'It’s one line in the settings since Java 21. Reactive code is worth it for endless streams with a speed limit, but it’s harder to read and to debug.'),
    ask('The page on the phone needs three fields out of 80, and has to ask five addresses for them. The team of the phone wants to choose for itself what it gets. What fits?', ['GraphQL', 'gRPC', 'RabbitMQ', 'A longer timeout'], 'One question, and exactly the fields that they’ve asked for. In return, you have to see to it that nobody asks for everything at once.'),
    ask('Two of your own services talk to each other 5,000 times a second, and both sides should notice at once when the contract changes. What fits?', ['gRPC', 'GraphQL', 'HTML', 'A shared database'], 'The contract is a file from which both sides generate their code, and the messages are small. For browsers, it’s less handy.'),
    ask('Each photo has to be made smaller once, by any of ten workers. After that, nobody needs the task any more. What’s made for this?', ['A queue such as RabbitMQ', 'A Kafka topic that’s kept for ever', 'A table that everybody reads', 'An open line to each worker'], 'A queue gives each task to one worker, and forgets it when it’s done. Kafka is strong where many want to hear the same thing, or read it again later.'),
    ask('Your tests are green with H2, but in production, with Postgres, a question fails. How do you notice such things earlier?', ['Let the tests start a real Postgres in a container, with Testcontainers', 'More tests with H2', 'Test in production', 'Use H2 in production as well'], 'It comes up when the tests begin, and is thrown away afterwards. It’s slower than H2, so only take it for what talks to the database.'),
    ask('Somebody clicks on “Sign in with Google” in your app. What does your app get in the end?', ['A signed note from Google that says who they are', 'Their password', 'Their mailbox', 'Nothing, Google keeps it'], 'That’s OpenID Connect, on top of OAuth 2. Your app never sees the password. In Spring Security, `oauth2Login()` does most of it.'),
    ask('In `application.yaml`, there’s the line `country: NO`, for Norway. What does your app read?', ['`false`', '`NO`', '`Norway`', 'Nothing'], 'In YAML, `no` is a word for false. With quotes, `"NO"`, it’s a text. In a `.properties` file, everything is a text.'),
  ],
  tasks: [
    {
      name: 'The finish line', file: 'Followers.java',
      task: 'At the town marathon, friends follow a single runner on their phones. `GET /live/7` is a line that stays open. Whoever opens it hears at once what number 7 has passed so far, and then each new place. As `id`, take the one of the `Passed`, and as data the record itself. Whoever comes back with a `Last-Event-ID` only hears what came after it. After the place `finish`, the line **ends**. And if somebody has closed their phone, nobody else may notice.',
      given: [file('Race.java', `/** Runner so and so has passed this place. */
record Passed(int id, int runner, String place) {}

@Service
class Race {
  private final List<Passed> all = new ArrayList<>();

  synchronized Passed pass(int runner, String place) {
    Passed passed = new Passed(all.size() + 1, runner, place);
    all.add(passed);
    return passed;
  }

  /** What this runner has passed after the one with this id. With 0, it's everything. */
  synchronized List<Passed> of(int runner, int after) {
    return all.stream().filter(p -> p.runner() == runner && p.id() > after).toList();
  }
}

@RestController
class Gate {
  private final Race race;
  private final Followers followers;

  Gate(Race race, Followers followers) {
    this.race = race;
    this.followers = followers;
  }

  @PostMapping("/passes/{runner}/{place}")
  synchronized Passed pass(@PathVariable int runner, @PathVariable String place) {
    Passed passed = race.pass(runner, place);
    followers.show(passed);
    return passed;
  }
}
`)],
      starter: `@RestController
class Followers {
  private final Race race;

  Followers(Race race) {
    this.race = race;
  }

  @GetMapping("/live/{runner}")
  SseEmitter follow(@PathVariable int runner, @RequestHeader(name = "Last-Event-ID", defaultValue = "0") int last) {
    return new SseEmitter(0L);
  }

  /** Tells everybody who follows this runner. */
  void show(Passed passed) {
  }
}
`,
      solution: `@RestController
class Followers {
  private final Race race;
  private final Map<Integer, List<SseEmitter>> lines = new ConcurrentHashMap<>();

  Followers(Race race) {
    this.race = race;
  }

  @GetMapping("/live/{runner}")
  synchronized SseEmitter follow(@PathVariable int runner, @RequestHeader(name = "Last-Event-ID", defaultValue = "0") int last) {
    SseEmitter line = new SseEmitter(0L);
    List<SseEmitter> all = lines.computeIfAbsent(runner, r -> new CopyOnWriteArrayList<>());
    all.add(line);
    line.onCompletion(() -> all.remove(line));
    race.of(runner, last).forEach(passed -> send(line, passed));
    return line;
  }

  /** Tells everybody who follows this runner. */
  synchronized void show(Passed passed) {
    lines.getOrDefault(passed.runner(), List.of()).forEach(line -> send(line, passed));
  }

  private void send(SseEmitter line, Passed passed) {
    try {
      line.send(SseEmitter.event().id("" + passed.id()).data(passed));
      if (passed.place().equals("finish")) {
        line.complete();
      }
    } catch (IOException e) {
      line.completeWithError(e); // They've closed their phone.
    }
  }
}
`,
      tests: [
        telling('Number 7 has passed the bridge. Then somebody opens the line, and number 7 passes the mill.', { name: 'So far, and from now on', run: async t => { await passes(t, '7 bridge'); const line = await follow(t, 7); await passes(t, '7 mill'); await heard(t, line, ['bridge', 'mill'], 'the friend') } }),
        telling('Two friends follow number 7, and one follows number 8.', { name: 'Only the runner that they follow', run: async t => { await passes(t, '7 start', '8 start'); const [one, two, other] = [await follow(t, 7), await follow(t, 7), await follow(t, 8)]; await passes(t, '7 bridge', '8 bridge', '8 mill'); await heard(t, one, ['start', 'bridge'], 'the first friend of 7'); await heard(t, two, ['start', 'bridge'], 'the second friend of 7'); await heard(t, other, ['start', 'bridge', 'mill'], 'the friend of 8') } }),
        telling('A phone has heard number 2 last, and comes back. Since then, 7 has passed two more places.', { name: 'Back from a tunnel', run: async t => { await passes(t, '7 start', '7 bridge', '7 mill', '8 start', '7 market'); await heard(t, await follow(t, 7, 2), ['mill', 'market'], 'the phone') } }),
        telling('Number 7 crosses the line. Then somebody else opens the page.', { name: 'After the finish, the line ends', run: async t => { await passes(t, '7 start'); const line = await follow(t, 7); await passes(t, '7 finish'); await heard(t, line, ['start', 'finish'], 'the friend'); t.assert.equal(await line.isOpen(), false, 'whether the line is still open'); const late = await follow(t, 7); await heard(t, late, ['start', 'finish'], 'whoever comes later'); t.assert.equal(await late.isOpen(), false, 'whether their line is still open') } }),
        telling('One of two friends closes their phone. Three more places follow.', { name: 'A closed phone doesn’t disturb anybody', run: async t => { await passes(t, '7 start'); const [gone, there] = [await follow(t, 7), await follow(t, 7)]; gone.leave(); await passes(t, '7 bridge', '7 mill', '7 market'); await heard(t, there, ['start', 'bridge', 'mill', 'market'], 'the other one') } }),
      ],
    },
    {
      name: 'Three voices', file: 'Voices.java',
      task: 'A museum has recorded its audio guide with three voices, and wants to know which one people like the best. 50 percent of the visitors should hear `calm`, 30 percent `funny`, and 20 percent `ghost`, as it’s written in `Voice`. Write `of(exhibition, visitor)`. The same visitor always hears the same voice in the same exhibition. But whoever gets `ghost` among the dinosaurs shouldn’t get it everywhere: in the next exhibition, they have the same chances as everybody else.',
      given: [file('Museum.java', `enum Voice {
  CALM(50), FUNNY(30), GHOST(20);

  final int percent;

  Voice(int percent) {
    this.percent = percent;
  }
}

@RestController
class Museum {
  private final Voices voices;

  Museum(Voices voices) {
    this.voices = voices;
  }

  @GetMapping("/voice/{exhibition}/{visitor}")
  Voice voice(@PathVariable String exhibition, @PathVariable String visitor) {
    return voices.of(exhibition, visitor);
  }

  /** Who hears what, if so many visitors come. */
  @GetMapping("/voices/{exhibition}")
  Map<Voice, Integer> voices(@PathVariable String exhibition, @RequestParam int visitors) {
    Map<Voice, Integer> heard = new TreeMap<>();
    for (int i = 1; i <= visitors; i++) {
      heard.merge(voices.of(exhibition, "visitor-" + i), 1, Integer::sum);
    }
    return heard;
  }

  /** Of those who hear a ghost in the first one, how many hear which voice in the second? */
  @GetMapping("/ghosts/{first}/{second}")
  Map<Voice, Integer> ghosts(@PathVariable String first, @PathVariable String second) {
    Map<Voice, Integer> heard = new TreeMap<>();
    for (int i = 1; i <= 5000; i++) {
      if (voices.of(first, "visitor-" + i) == Voice.GHOST) {
        heard.merge(voices.of(second, "visitor-" + i), 1, Integer::sum);
      }
    }
    return heard;
  }
}
`)],
      starter: `@Component
class Voices {
  Voice of(String exhibition, String visitor) {
    int number = ThreadLocalRandom.current().nextInt(0, 100);
    return number < 50 ? Voice.CALM : Voice.FUNNY;
  }
}
`,
      solution: `@Component
class Voices {
  Voice of(String exhibition, String visitor) {
    CRC32 sum = new CRC32();
    sum.update((exhibition + ":" + visitor).getBytes(StandardCharsets.UTF_8));
    long number = sum.getValue() % 100;
    int limit = 0;
    for (Voice voice : Voice.values()) {
      limit += voice.percent;
      if (number < limit) {
        return voice;
      }
    }
    throw new IllegalStateException("The percentages don't add up to 100");
  }
}
`,
      tests: [
        telling('2,000 visitors come to see the dinosaurs.', asks('50, 30 and 20 percent', heardBy('dinosaurs', 2000, shares({ CALM: 50, FUNNY: 30, GHOST: 20 })))),
        telling('Ada comes back eight times.', { name: 'The same voice each time', run: async t => { const all = []; for (let i = 0; i < 8; i++) all.push((await t.http('GET', '/voice/dinosaurs/ada')).body); t.assert.equal(new Set(all).size, 1, 'how many different voices Ada has heard') } }),
        telling('Those who hear a ghost among the dinosaurs go on to the ships.', asks('The next exhibition is a new chance', ['GET /ghosts/dinosaurs/ships', { that: ({ body }) => shares({ CALM: 50, FUNNY: 30, GHOST: 20 })(body) }])),
        telling('2,000 visitors come to see the ships.', asks('The same shares in every exhibition', heardBy('ships', 2000, shares({ CALM: 50, FUNNY: 30, GHOST: 20 })))),
      ],
    },
    {
      name: 'Room 12a', file: 'V3__doors.sql',
      task: 'A hotel has built new rooms: 12a and 12b. But in its table, `room` is a number. The new version of the app therefore writes a text into a new column, `door`, and doesn’t know `room` any more. For a few days, last month’s version is still running on the second computer. It only knows `room`. Somebody has written `V3`, and with it, the old version falls over. Write it anew, so that **both** can work: `door` has at most 10 letters, the bookings that are there already get theirs, and nobody loses anything.',
      given: [file('V1__bookings.sql', `CREATE TABLE booking (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  guest varchar(60) NOT NULL,
  room int NOT NULL
);
`), file('V2__first_guests.sql', `INSERT INTO booking (guest, room) VALUES ('Ada', 7), ('Bo', 12);
`), file('OldVersion.java', `/** Last month's version. It has never heard of a door. */
@Entity
@Table(name = "booking")
class OldBooking {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  private Integer room;

  protected OldBooking() {}

  OldBooking(String guest, Integer room) {
    this.guest = guest;
    this.room = room;
  }

  public String toString() { return guest + " in " + (room == null ? "a room that I don't know" : room); }
}

interface OldBookings extends JpaRepository<OldBooking, Long> {}

@RestController
class OldDesk {
  private final OldBookings bookings;

  OldDesk(OldBookings bookings) {
    this.bookings = bookings;
  }

  @PostMapping("/old/bookings/{guest}/{room}")
  void book(@PathVariable String guest, @PathVariable int room) { bookings.save(new OldBooking(guest, room)); }

  @GetMapping("/old/bookings")
  List<String> all() { return bookings.findAll().stream().map(OldBooking::toString).toList(); }
}
`), file('NewVersion.java', `/** The new version. It only knows the door. */
@Entity
class Booking {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  @Column(length = 10)
  private String door;

  protected Booking() {}

  Booking(String guest, String door) {
    this.guest = guest;
    this.door = door;
  }

  public String toString() { return guest + " at " + door; }
}

interface Bookings extends JpaRepository<Booking, Long> {}

@RestController
class Desk {
  private final Bookings bookings;

  Desk(Bookings bookings) {
    this.bookings = bookings;
  }

  @PostMapping("/bookings/{guest}/{door}")
  void book(@PathVariable String guest, @PathVariable String door) { bookings.save(new Booking(guest, door)); }

  @GetMapping("/bookings")
  List<String> all() { return bookings.findAll().stream().map(Booking::toString).toList(); }
}
`)],
      starter: `ALTER TABLE booking RENAME COLUMN room TO door;
ALTER TABLE booking ALTER COLUMN door TYPE varchar(10);
`,
      solution: `-- One column more. The old version doesn't fill it, so it may be empty.
ALTER TABLE booking ADD COLUMN door varchar(10);
UPDATE booking SET door = room;
-- The new version doesn't fill this one any more. When the old one is gone, the next script removes it.
ALTER TABLE booking ALTER COLUMN room DROP NOT NULL;
`,
      tests: [
        telling('Ada and Bo were there before the script.', asks('The new version finds the old guests', ['GET /bookings', { body: ['Ada at 7', 'Bo at 12'] }])),
        asks('The new version can book room 12a', ['POST /bookings/Cleo/12a', {}], ['GET /bookings', { that: ({ body }) => (body.includes('Cleo at 12a') ? null : `Cleo has booked room 12a, but the list says: ${body.join(', ')}.`) }]),
        asks('The old version still finds its guests', ['GET /old/bookings', { body: ['Ada in 7', 'Bo in 12'] }]),
        asks('And it can still book', ['POST /old/bookings/Dev/3', {}], ['GET /old/bookings', { body: ['Ada in 7', 'Bo in 12', 'Dev in 3'] }]),
        telling('First the new version books, and then the old one.', asks('Both, side by side', ['POST /bookings/Cleo/12a', {}], ['POST /old/bookings/Dev/3', {}], ['GET /old/bookings', { that: ({ body }) => (body.length === 4 ? null : `Four guests are in the table, but the old version sees ${body.length}.`) }])),
      ],
    },
    {
      name: 'Nine visitors too few', file: 'gate/Turnstile.java', services: ['gate'], database: true,
      task: 'The turnstile of the zoo counts everybody who goes in. Writing each of them into the database would be too much, so it counts in memory, and writes once a minute. But the numbers never fit. When the app is restarted, the last few are missing. And now and then, somebody gets lost in the middle of the day, just when it’s being written. Repair `Turnstile`, so that everybody counts exactly once. It still may only write once a minute, and once more when the app goes.',
      given: [file('gate/Zoo.java', `@Entity
class Total {
  @Id
  private Long id = 1L;
  private long visitors;
  private int writes;

  void add(long count) {
    visitors += count;
    writes++;
  }

  long visitors() { return visitors; }
  int writes() { return writes; }
}

interface Totals extends JpaRepository<Total, Long> {}

/** What's certain. */
@Service
class Book {
  private final Totals totals;

  Book(Totals totals) {
    this.totals = totals;
  }

  @Transactional
  public void add(long count) {
    Total total = totals.findById(1L).orElseGet(Total::new);
    total.add(count);
    totals.save(total);
  }

  long visitors() { return totals.findById(1L).map(Total::visitors).orElse(0L); }
  int writes() { return totals.findById(1L).map(Total::writes).orElse(0); }
}

@Configuration
@EnableScheduling
class Timetable {}

@RestController
class Entrance {
  private final Turnstile turnstile;
  private final Book book;

  Entrance(Turnstile turnstile, Book book) {
    this.turnstile = turnstile;
    this.book = book;
  }

  @PostMapping("/visitors")
  void comeIn() { turnstile.pass(); }

  @PostMapping("/write")
  void write() { turnstile.write(); }

  @GetMapping("/visitors")
  long visitors() { return book.visitors(); }

  @GetMapping("/writes")
  int writes() { return book.writes(); }
}
`)],
      starter: `@Component
class Turnstile {
  private final Book book;
  private long waiting;

  Turnstile(Book book) {
    this.book = book;
  }

  /** Somebody goes in. */
  void pass() {
    waiting++;
  }

  @Scheduled(fixedRate = 60_000)
  void write() {
    if (waiting > 0) {
      book.add(waiting);
      waiting = 0;
    }
  }
}
`,
      solution: `@Component
class Turnstile {
  private final Book book;
  private final AtomicLong waiting = new AtomicLong();

  Turnstile(Book book) {
    this.book = book;
  }

  /** Somebody goes in. */
  void pass() {
    waiting.incrementAndGet();
  }

  @Scheduled(fixedRate = 60_000)
  @PreDestroy
  void write() {
    long count = waiting.getAndSet(0); // Whoever comes from now on belongs to the next minute.
    if (count > 0) {
      book.add(count);
    }
  }
}
`,
      tests: [
        telling('Three people go in, and then the minute is over.', { name: 'Once a minute, all of them are in the book', run: async t => { for (let i = 0; i < 3; i++) await t.http('POST', '/visitors'); await t.http('POST', '/write'); await asks('', ['GET /visitors', { body: 3 }]).run(t) } }),
        telling('Nine people go in. Then a new version comes, and the app is restarted.', { name: 'Nobody gets lost at a restart', run: async t => { for (let i = 0; i < 9; i++) await t.http('POST', '/visitors'); await t.restart('gate'); await asks('', ['GET /visitors', { body: 9 }]).run(t) } }),
        {
          ...telling('Somebody goes in at the very moment when the number is being written.', { name: 'Nobody gets lost while it’s being written', run: t => t.together({
            start: async own => { await own.request('POST', '/visitors'); return own },
            callers: [['The visitor', async own => (await own.request('POST', '/visitors')).status], ['The timetable', async own => (await own.request('POST', '/write')).status]],
            judge: async (_, own) => { await own.request('POST', '/write'); const { body } = await own.request('GET', '/visitors'); return body === 2 ? null : `Two people are in the zoo, but the book says ${body}` },
          }) }), hereOnly: true,
        },
        telling('Fifty people go in within a minute.', { name: 'It still only writes once a minute', hereOnly: true, run: async t => { for (let i = 0; i < 50; i++) await t.http('POST', '/visitors'); await t.forward(61_000); await asks('', ['GET /visitors', { body: 50 }], ['GET /writes', { that: ({ body }) => (body <= 2 ? null : `It has written ${body} times within one minute.`) }]).run(t) } }),
        telling('Two people go in, the number is written, and then the app is restarted.', { name: 'Nobody counts twice', run: async t => { for (let i = 0; i < 2; i++) await t.http('POST', '/visitors'); await t.http('POST', '/write'); await t.http('POST', '/write'); await t.restart('gate'); await asks('', ['GET /visitors', { body: 2 }]).run(t) } }),
      ],
    },
    {
      name: 'Midnight, but where?', file: 'DayTicket.java',
      task: 'A day ticket is good for one day, from midnight to midnight, **in the city** where it’s used. The machine at the door sends the moment as an `Instant`. In Berlin, people were turned away tonight an hour before midnight, and in New York, they got in for hours after it. Repair `isValid`. And think of the two days of the year that don’t have 24 hours.',
      given: [file('City.java', `enum City {
  BERLIN("Europe/Berlin"), LONDON("Europe/London"), NEW_YORK("America/New_York");

  final ZoneId zone;

  City(String zone) {
    this.zone = ZoneId.of(zone);
  }
}

@RestController
class Door {
  private final DayTicket ticket;

  Door(DayTicket ticket) {
    this.ticket = ticket;
  }

  @GetMapping("/valid")
  boolean valid(@RequestParam City city, @RequestParam LocalDate day, @RequestParam Instant at) {
    return ticket.isValid(city, day, at);
  }
}
`)],
      starter: `@Component
class DayTicket {
  boolean isValid(City city, LocalDate day, Instant at) {
    Instant from = day.atStartOfDay().toInstant(ZoneOffset.UTC);
    Instant until = from.plus(Duration.ofHours(24));
    return !at.isBefore(from) && at.isBefore(until);
  }
}
`,
      solution: `@Component
class DayTicket {
  boolean isValid(City city, LocalDate day, Instant at) {
    Instant from = day.atStartOfDay(city.zone).toInstant();
    Instant until = day.plusDays(1).atStartOfDay(city.zone).toInstant();
    return !at.isBefore(from) && at.isBefore(until);
  }
}
`,
      tests: [
        telling('It’s 12:00 in Berlin on 10 June 2027.', asks('In the middle of the day', valid('BERLIN', '2027-06-10', '2027-06-10T10:00:00Z', true))),
        telling('In summer, midnight in Berlin is 22:00 in Greenwich. And in New York, it’s 04:00.', asks('Midnight in each city', valid('BERLIN', '2027-06-10', '2027-06-09T22:00:00Z', true), valid('BERLIN', '2027-06-10', '2027-06-09T21:59:59Z', false), valid('BERLIN', '2027-06-10', '2027-06-10T22:00:00Z', false), valid('NEW_YORK', '2027-06-10', '2027-06-10T03:59:59Z', false), valid('NEW_YORK', '2027-06-10', '2027-06-11T03:59:59Z', true))),
        telling('On 28 March 2027, the clocks in Berlin jump from two to three. The day has 23 hours, and ends at 22:00 in Greenwich.', asks('The short day', valid('BERLIN', '2027-03-28', '2027-03-27T23:00:00Z', true), valid('BERLIN', '2027-03-28', '2027-03-28T21:59:59Z', true), valid('BERLIN', '2027-03-28', '2027-03-28T22:00:00Z', false))),
        telling('On 31 October 2027, it’s between two and three twice in London’s and Berlin’s night. The day has 25 hours.', asks('The long day', valid('LONDON', '2027-10-31', '2027-10-30T23:00:00Z', true), valid('LONDON', '2027-10-31', '2027-10-31T23:59:59Z', true), valid('BERLIN', '2027-10-31', '2027-10-31T22:59:59Z', true), valid('BERLIN', '2027-10-31', '2027-10-31T23:00:00Z', false))),
        telling('In winter, London and Greenwich have the same time.', asks('Where nobody would notice the mistake', valid('LONDON', '2027-01-15', '2027-01-15T00:00:00Z', true), valid('LONDON', '2027-01-15', '2027-01-16T00:00:00Z', false))),
      ],
    },
  ],
}
