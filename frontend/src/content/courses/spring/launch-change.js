// Module 15, the next stops: changing a table while two versions use it, and leaving without losing anything.
import { asks, telling } from '../../checks.js'
import { film } from '../../film.js'
import { talk } from '../../talk.js'
import { file } from './parts.js'

// ---- Two versions, one table ----
const rows = want => ['GET /table', { body: want }]
const bought = (id, guest, cents) => [`GET /tickets/${id}`, { body: { id, guest, cents } }]
const team = { cols: ['number', 'nick', 'name'] }
const players = (...all) => ({ rows: all.map(([number, nick, name]) => ({ key: number, number, nick, name: name ?? '' })) })

// ---- The last seconds of an app ----
const votes = (band, count) => ['GET /votes', { that: ({ body }) => ((body[band] ?? 0) === count ? null : `In the table, ${band} has ${body[band] ?? 0} votes. It should be ${count}.`) }]
const vote = (t, band, count) => Promise.all(Array.from({ length: count }, () => t.http('POST', `/votes/${band}`)))
/** The old copy goes, as it does with every new version. Gives back how long that took. */
const leaves = async t => { const from = t.now(); await t.stop('festival'); return t.now() - from }

export const lessons = {
  'spring-expand': {
    mode: 'write', file: 'Ticket.java',
    story: 'A ticket for 12.50 euros stands in the table as a text: “12.50”. Since tonight’s shop has discounts, the prices should be numbers, in cents. So somebody renamed the column, last year, in one small script. The three copies of the app were replaced one after the other, which took four minutes. For four minutes, the old ones shouted: Column “price” not found.',
    learn: [
      'A new version doesn’t arrive everywhere at once. For minutes, or for days, **the old and the new one run side by side**, with the same table. So a table may only change in ways that both of them can live with. You can’t rename a column. You can only add a new one, and take the old one away much later.',
      'That’s called **expand and contract**, and each step is a version of its own. First: add the new column, and allow it to be empty. Second: write **both**. Third: fill in the old rows. Fourth: read the new one. Last: remove the old one.',
      'As long as an old copy is running, it only writes the **old** column. So that one counts, and that’s the one you read. If you read the new one too early, you’ll miss what the old copy has just changed.',
      'Filling in is called a **backfill**. Not all eight million rows in one go: that locks the table for minutes. Take slices of 100, each in a transaction of its own: `findTop100ByIdGreaterThanOrderById(after)` gives you the next ones behind the last `id`.',
      'Write it so that it can run twice. When the last old copy has gone, you run it once more, for whatever changed in the meantime. Only then may somebody read the new column.',
    ],
    exampleGiven: [file('V1__team.sql', `CREATE TABLE player (
  number bigint PRIMARY KEY,
  nick varchar(40) NOT NULL
);

INSERT INTO player (number, nick) VALUES (4, 'Bo');
`), file('V2__names.sql', `ALTER TABLE player ADD COLUMN name varchar(40);
`)],
    example: `/** The column nick shall be called name one day. */
@Entity
class Player {
  @Id
  private Long number;
  private String nick;
  private String name;

  protected Player() {}

  Player(Long number, String name) {
    this.number = number;
    call(name);
  }

  void call(String name) {
    this.nick = name;
    this.name = name;
  }

  /** The old version only changes nick. So that's the one to trust. */
  String name() {
    return nick;
  }

  public String toString() {
    return number + ": nick " + nick + ", name " + name;
  }
}

interface PlayerRepository extends JpaRepository<Player, Long> {}

@RestController
class Team {
  private final PlayerRepository players;

  Team(PlayerRepository players) {
    this.players = players;
  }

  @PostMapping("/players/{number}/{name}")
  void join(@PathVariable Long number, @PathVariable String name) {
    players.save(new Player(number, name));
  }

  @GetMapping("/players")
  List<String> all() {
    return players.findAll().stream().map(Player::toString).toList();
  }
}

// POST /players/7/Ida
// GET /players`,
    visual: film('table: player', ['number', 'nick'], [{ key: 4, number: 4, nick: 'Bo' }])
      .step(7, 'A script has added the new column. It’s empty, and allowed to be. The old version doesn’t even notice it.', { ...team, ...players([4, 'Bo']), hot: ['name'] })
      .step([16, 17, 18, 19], 'The new version writes both. So the old one can read what the new one has written.', { ...players([4, 'Bo'], [7, 'Ida', 'Ida']), fresh: [7] })
      .step(6, 'At the same time, the old version adds Cy. It only knows `nick`.', { ...players([4, 'Bo'], [7, 'Ida', 'Ida'], [9, 'Cy']), fresh: [9] })
      .step([22, 23, 24], 'Whoever reads `name` now finds nothing for Bo and Cy. `nick` is right for everybody.', { hot: ['nick'] })
      .step([16, 17, 18, 19], 'When the last old copy has gone, a backfill copies what’s missing.', { ...players([4, 'Bo', 'Bo'], [7, 'Ida', 'Ida'], [9, 'Cy', 'Cy']), fresh: [4, 9], hot: ['name'] })
      .step(23, 'Only the next version returns `name`. And the one after that removes `nick`.', { cols: ['number', 'name'], rows: [[4, 'Bo'], [7, 'Ida'], [9, 'Cy']].map(([number, name]) => ({ key: number, number, name })) })
      .done(),
    task: '`V2` has already added the column `cents`, and the old version is still running. Repair `Ticket`: it writes `price` and `cents`, and `cents()` relies on the one that the old version keeps up to date. Then write `slice(after)`: it fills in `cents` for the next 100 tickets with an `id` above `after`, in one transaction. It gives back the last `id` it has done, or -1 if there was none left. `Money` turns one into the other.',
    given: [file('V1__tickets.sql', `CREATE TABLE ticket (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  guest varchar(60) NOT NULL,
  price varchar(10) NOT NULL
);

INSERT INTO ticket (guest, price) VALUES ('Ada', '12.50'), ('Bo', '9.00');
`), file('V2__cents.sql', `-- The first step: one column more. It may be empty, as the old version doesn't know it.
ALTER TABLE ticket ADD COLUMN cents int;
`), file('OldVersion.java', `/** Last month's version. It's still running on two of the three machines, and has never heard of cents. */
@Entity
@Table(name = "ticket")
class OldTicket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  private String price;

  protected OldTicket() {}

  OldTicket(String guest, String price) {
    this.guest = guest;
    this.price = price;
  }

  String price() {
    return price;
  }

  void costs(String price) {
    this.price = price;
  }
}

interface OldTicketRepository extends JpaRepository<OldTicket, Long> {}

@RestController
@RequestMapping("/old")
class OldOffice {
  private final OldTicketRepository tickets;

  OldOffice(OldTicketRepository tickets) {
    this.tickets = tickets;
  }

  /** A whole school class at once: so many tickets at this price. */
  @PostMapping("/tickets")
  void sell(@RequestParam String guest, @RequestParam String price, @RequestParam(defaultValue = "1") int count) {
    for (int i = 0; i < count; i++) {
      tickets.save(new OldTicket(guest, price));
    }
  }

  @GetMapping("/tickets/{id}")
  Map<String, String> price(@PathVariable Long id) {
    return Map.of("price", tickets.findById(id).orElseThrow().price());
  }

  @PutMapping("/tickets/{id}")
  @Transactional
  void change(@PathVariable Long id, @RequestParam String price) {
    tickets.findById(id).orElseThrow().costs(price);
  }
}
`), file('Office.java', `record Bought(Long id, String guest, int cents) {}

/** The new version. */
@RestController
class Office {
  private final TicketRepository tickets;
  private final Backfill backfill;

  Office(TicketRepository tickets, Backfill backfill) {
    this.tickets = tickets;
    this.backfill = backfill;
  }

  @PostMapping("/tickets")
  Bought sell(@RequestParam String guest, @RequestParam int cents) {
    return show(tickets.save(new Ticket(guest, cents)));
  }

  @GetMapping("/tickets/{id}")
  Bought ticket(@PathVariable Long id) {
    return show(tickets.findById(id).orElseThrow());
  }

  /** Slice after slice, until none is left. Says where each of them ended. */
  @PostMapping("/backfill")
  List<Long> fill() {
    List<Long> ends = new ArrayList<>();
    for (long end = backfill.slice(0); end != -1; end = backfill.slice(end)) {
      ends.add(end);
    }
    return ends;
  }

  private Bought show(Ticket ticket) {
    return new Bought(ticket.id(), ticket.guest(), ticket.cents());
  }
}

final class Money {
  static int cents(String price) {
    return (int) Math.round(Double.parseDouble(price) * 100);
  }

  static String price(int cents) {
    return "%d.%02d".formatted(cents / 100, cents % 100);
  }
}
`), { ...file('Table.java', `/** What's really in the table, for the checks. */
@Entity
@Table(name = "ticket")
class Row {
  @Id
  Long id;
  String price;
  Integer cents;
}

interface RowRepository extends JpaRepository<Row, Long> {}

@RestController
class TableView {
  private final RowRepository rows;

  TableView(RowRepository rows) {
    this.rows = rows;
  }

  @GetMapping("/table")
  List<String> table() {
    return rows.findAll(Sort.by("id")).stream().map(r -> r.price + " = " + r.cents).toList();
  }

  @GetMapping("/table/wrong")
  long wrong() {
    return rows.findAll().stream().filter(r -> r.cents == null || r.cents != Money.cents(r.price)).count();
  }
}
`), forChecks: true }],
    starter: `@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  private Integer cents;

  protected Ticket() {}

  Ticket(String guest, int cents) {
    this.guest = guest;
    this.cents = cents;
  }

  Long id() {
    return id;
  }

  String guest() {
    return guest;
  }

  int cents() {
    return cents;
  }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {}

@Service
class Backfill {
  private final TicketRepository tickets;

  Backfill(TicketRepository tickets) {
    this.tickets = tickets;
  }

  /** Fills in the next tickets after this id. Gives back the last id it has done, or -1. */
  long slice(long after) {
    return -1;
  }
}
`,
    solution: `@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  private String price;
  private Integer cents;

  protected Ticket() {}

  Ticket(String guest, int cents) {
    this.guest = guest;
    this.price = Money.price(cents);
    this.cents = cents;
  }

  Long id() {
    return id;
  }

  String guest() {
    return guest;
  }

  /** The old version only writes the price. So as long as it's running, the price is what counts. */
  int cents() {
    return Money.cents(price);
  }

  void fill() {
    cents = Money.cents(price);
  }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {
  List<Ticket> findTop100ByIdGreaterThanOrderById(long id);
}

@Service
class Backfill {
  private final TicketRepository tickets;

  Backfill(TicketRepository tickets) {
    this.tickets = tickets;
  }

  /** Fills in the next tickets after this id. Gives back the last id it has done, or -1. */
  @Transactional
  long slice(long after) {
    List<Ticket> next = tickets.findTop100ByIdGreaterThanOrderById(after);
    next.forEach(Ticket::fill);
    return next.isEmpty() ? -1 : next.getLast().id();
  }
}
`,
    tests: [
      telling('The new version sells a ticket for 1375 cents. The old one looks at it.', asks('The old version understands what the new one writes', ['POST /tickets?guest=Cy&cents=1375', { body: { id: 3, guest: 'Cy', cents: 1375 } }], ['GET /old/tickets/3', { body: { price: '13.75' } }], rows(['12.50 = null', '9.00 = null', '13.75 = 1375']))),
      telling('Ada’s ticket is from last month. Dora’s has just been sold by the old version.', asks('The new version understands what the old one writes', bought(1, 'Ada', 1250), ['POST /old/tickets?guest=Dora&price=7.05', {}], bought(3, 'Dora', 705))),
      telling('A ticket already has its cents. Then the old version makes it cheaper.', asks('What the old version changes isn’t missed', ['POST /tickets?guest=Cy&cents=1375', { has: { id: 3 } }], ['PUT /old/tickets/3?price=10.00', {}], bought(3, 'Cy', 1000))),
      telling('A school class has bought 250 tickets. Then the backfill runs.', asks('The backfill fills in every row, 100 at a time', ['POST /old/tickets?guest=School&price=4.20&count=248', {}], ['POST /backfill', { that: ({ body }) => (body.length === 3 && body[0] === 100 && body[1] === 200 && body[2] === 250 ? null : `The slices ended at ${body.join(', ') || 'nothing'}. For 250 tickets, it should be 100, 200 and 250.`) }], ['GET /table/wrong', { body: 0 }])),
      telling('After the backfill, the old version makes a ticket cheaper. The backfill runs again.', asks('It can run again, and puts right what has changed', ['POST /backfill', {}], ['PUT /old/tickets/1?price=8.00', {}], ['POST /backfill', {}], rows(['8.00 = 800', '9.00 = 900']))),
    ],
    hints: ['`Ticket` needs both fields, `price` and `cents`. The constructor fills both: `this.price = Money.price(cents);`. And `cents()` gives back `Money.cents(price)`.', 'In the repository, one line is enough: `List<Ticket> findTop100ByIdGreaterThanOrderById(long id);`.', '`slice` is `@Transactional`. So each ticket that you change inside is saved by itself: `next.forEach(Ticket::fill)`, where `fill` sets `cents = Money.cents(price)`.'],
    takeaway: 'Never rename. Add, write both, fill in, read the new one, and take the old one away when nobody has asked for it for a week.',
    used: 'When Stripe moved the subscriptions of all its customers into new tables, it did it in these steps: write both, copy, compare, read the new one, remove the old one. Nobody noticed, and that’s the greatest praise there is for this kind of work.',
  },

  'spring-goodbye': {
    mode: 'write', file: 'festival/Live.java', services: ['festival'], database: true,
    story: 'On festival days, a new version comes out ten times a day. Each time, the old copy has to go. And each time, somebody complains: the votes for the best band have gone down. Bram, who looks after the servers, has a complaint as well. The old copies don’t go when they’re told to. After thirty seconds, he has to pull the plug.',
    learn: [
      'An app is asked to go with a signal, `SIGTERM`. Then it has **30 seconds**. Whoever is still there gets the second one, `SIGKILL`, and that’s like pulling the plug: nothing in your code runs any more, not even `@PreDestroy`.',
      'Spring goes politely. It takes no new requests, and lets those that are running come to their end. Then it calls the methods with `@PreDestroy`, and closes the pool. But **an open line never comes to its end**. So Spring waits for it, until the plug is pulled.',
      'So the lines have to go first. `@EventListener(ContextClosedEvent.class)` above a method: it’s called before everything else. There, tell each page `bye`, and call `line.complete()`. The browser calls again by itself, and reaches the new copy.',
      'With `reconnectTime(500)`, you tell the browser how many milliseconds to wait before it does. For eight thousand pages, make that a different number for each, or else all of them come back in the same moment.',
      'What’s only in the memory goes into the table in a `@PreDestroy` method. Then the last request is done, and the pool is still open. And if the power fails? Then the votes of the last ten seconds are gone. For votes, that’s fine. For money, never wait.',
    ],
    example: `@RestController
class Radio {
  private final List<SseEmitter> listeners = new CopyOnWriteArrayList<>();
  private int calls = 0;

  @GetMapping("/radio")
  SseEmitter listen() throws IOException {
    SseEmitter line = new SseEmitter(0L);
    line.onCompletion(() -> listeners.remove(line));
    line.send(SseEmitter.event().name("song").data("Lucille"));
    listeners.add(line);
    calls++;
    return line;
  }

  @EventListener(ContextClosedEvent.class)
  void goodNight() throws IOException {
    for (SseEmitter line : listeners) {
      line.send(SseEmitter.event().name("bye").reconnectTime(500).data("Good night"));
      line.complete();
    }
  }

  @PreDestroy
  void lightsOut() {
    System.out.println(calls + " people have listened today");
  }
}

// LISTEN /radio
// LISTEN /radio
// STOP`,
    visual: talk(['Ada', 'old copy', 'new copy'].map(n => n.replace(' ', '-')),
      [[7, 8, 9, 10, 11, 13], 'Ada listens. Her line stays open.', 'Ada -> old-copy: GET /radio', 'Ada <- old-copy: 200, and it stays open'],
      [16, 'A new version is there. The old copy gets SIGTERM. Spring calls this method before anything else.', 'new-copy on'],
      [[18, 19, 20], 'It says bye, and ends the line. Now there’s no request left to wait for.', 'old-copy ~> Ada: bye'],
      [[24, 25, 26], 'Then comes PreDestroy, for the last things that are only in the memory. And then it’s gone, after half a second.', 'old-copy off'],
      [18, 'Ada’s browser waits 500 milliseconds, and calls again. There’s the new copy. She hasn’t noticed anything.', 'Ada -> new-copy: GET /radio', 'Ada <- new-copy: 200, and it stays open'],
    ),
    task: 'In `Screens`, end all the lines as soon as the app is asked to go: each page gets an event with the name `bye`, and then its line is over. In `Ballot`, make sure that the votes from the memory get into the table before the app is gone.',
    given: [file('festival/Votes.java', `@Entity
class Tally {
  @Id
  private String band;
  private int votes;

  protected Tally() {}

  Tally(String band) {
    this.band = band;
  }

  String band() {
    return band;
  }

  int votes() {
    return votes;
  }

  void add(int more) {
    votes += more;
  }
}

interface TallyRepository extends JpaRepository<Tally, String> {}

@RestController
class Votes {
  private final Ballot ballot;
  private final Screens screens;
  private final TallyRepository tallies;

  Votes(Ballot ballot, Screens screens, TallyRepository tallies) {
    this.ballot = ballot;
    this.screens = screens;
    this.tallies = tallies;
  }

  @PostMapping("/votes/{band}")
  void vote(@PathVariable String band) {
    ballot.vote(band);
    screens.show(band);
  }

  /** What's in the table. */
  @GetMapping("/votes")
  Map<String, Integer> votes() {
    return tallies.findAll().stream().collect(Collectors.toMap(Tally::band, Tally::votes));
  }
}

@Configuration
@EnableScheduling
class Timetable {}
`), file('festival/application.properties', `# A page that keeps its line open doesn't keep a connection to the database
spring.jpa.open-in-view=false
`)],
    starter: `/** The pages that are open right now. Each vote makes a little star rise on them. */
@RestController
class Screens {
  private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();

  @GetMapping("/live")
  SseEmitter open() {
    SseEmitter line = new SseEmitter(0L);
    line.onCompletion(() -> lines.remove(line));
    send(line, SseEmitter.event().comment("hello"));
    lines.add(line);
    return line;
  }

  void show(String band) {
    lines.forEach(line -> send(line, SseEmitter.event().name("vote").data(band)));
  }

  private void send(SseEmitter line, SseEmitter.SseEventBuilder event) {
    try {
      line.send(event);
    } catch (IOException e) {
      lines.remove(line);
    }
  }
}

/** Three thousand votes a minute are too many for the table. So they're collected, and written every ten seconds. */
@Component
class Ballot {
  private final Map<String, Integer> fresh = new HashMap<>();
  private final TallyRepository tallies;

  Ballot(TallyRepository tallies) {
    this.tallies = tallies;
  }

  synchronized void vote(String band) {
    fresh.merge(band, 1, Integer::sum);
  }

  @Scheduled(initialDelay = 10_000, fixedDelay = 10_000)
  synchronized void write() {
    fresh.forEach((band, count) -> {
      Tally tally = tallies.findById(band).orElseGet(() -> new Tally(band));
      tally.add(count);
      tallies.save(tally);
    });
    fresh.clear();
  }
}
`,
    solution: `/** The pages that are open right now. Each vote makes a little star rise on them. */
@RestController
class Screens {
  private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();

  @GetMapping("/live")
  SseEmitter open() {
    SseEmitter line = new SseEmitter(0L);
    line.onCompletion(() -> lines.remove(line));
    send(line, SseEmitter.event().comment("hello"));
    lines.add(line);
    return line;
  }

  void show(String band) {
    lines.forEach(line -> send(line, SseEmitter.event().name("vote").data(band)));
  }

  /** Before anything else. Otherwise, Spring would wait for these lines until somebody pulls the plug. */
  @EventListener(ContextClosedEvent.class)
  void sayGoodbye() {
    for (SseEmitter line : lines) {
      int pause = ThreadLocalRandom.current().nextInt(500, 3000);
      send(line, SseEmitter.event().name("bye").reconnectTime(pause).data("See you in a moment"));
      line.complete();
    }
  }

  private void send(SseEmitter line, SseEmitter.SseEventBuilder event) {
    try {
      line.send(event);
    } catch (IOException e) {
      lines.remove(line);
    }
  }
}

/** Three thousand votes a minute are too many for the table. So they're collected, and written every ten seconds. */
@Component
class Ballot {
  private final Map<String, Integer> fresh = new HashMap<>();
  private final TallyRepository tallies;

  Ballot(TallyRepository tallies) {
    this.tallies = tallies;
  }

  synchronized void vote(String band) {
    fresh.merge(band, 1, Integer::sum);
  }

  @PreDestroy
  @Scheduled(initialDelay = 10_000, fixedDelay = 10_000)
  synchronized void write() {
    fresh.forEach((band, count) -> {
      Tally tally = tallies.findById(band).orElseGet(() -> new Tally(band));
      tally.add(count);
      tallies.save(tally);
    });
    fresh.clear();
  }
}
`,
    tests: [
      telling('Two pages are open. One of them votes. Then a new version comes, and this copy has to go.', { name: 'Every page is told goodbye', run: async t => {
        const pages = [await t.listen('/live'), await t.listen('/live')]
        await vote(t, 'Foxglove', 1)
        await leaves(t)
        for (const page of pages) {
          const last = (await page.heard()).at(-1)
          t.assert.equal(last?.event, 'bye', 'the name of the last event that a page has heard')
          t.assert.equal(await page.isOpen(), false, 'whether the line is still open')
        }
      } }),
      telling('A page is open, and this copy has to go. How long does it take?', { name: 'Nobody has to pull the plug', run: async t => {
        await t.listen('/live')
        const ms = await leaves(t)
        t.assert.ok(ms < 5000, `It took ${Math.round(ms / 1000)} seconds until the app was gone. After 30, the plug is pulled, and then nothing runs any more.`)
      } }),
      telling('Three votes for Foxglove. Two seconds later, this copy has to go. What does the next one find in the table?', { name: 'No vote gets lost', run: async t => {
        await vote(t, 'Foxglove', 3)
        await t.forward(2000)
        await leaves(t)
        await t.start('festival')
        await asks('', votes('Foxglove', 3)).run(t)
      } }),
      telling('Two votes, and the app goes. The next copy gets one more, and goes as well.', { name: 'Votes add up from copy to copy', run: async t => {
        for (const n of [2, 1]) { await vote(t, 'Foxglove', n); await leaves(t); await t.start('festival') }
        await asks('', votes('Foxglove', 3)).run(t)
      } }),
      { ...telling('Four votes, and eleven seconds of peace.', { name: 'On a normal day, the votes are written every ten seconds', run: async t => {
        await vote(t, 'Foxglove', 4)
        await t.forward(11_000)
        await asks('', votes('Foxglove', 4)).run(t)
      } }), hereOnly: true },
    ],
    hints: ['Two things are missing, one in each class. Both are methods that Spring calls by itself, because of the label above them.', 'In `Screens`: `@EventListener(ContextClosedEvent.class) void sayGoodbye()`. It goes through the lines, sends each one an event with the name `bye`, and calls `line.complete()`.', '`Ballot` already has the method that writes everything into the table. It only needs one more label above it: `@PreDestroy`.'],
    takeaway: 'First the lines, then the last requests, then the memory, then the light. All of it in less than thirty seconds.',
    used: 'Slack, Discord and online games have millions of open lines. When a server there gets a new version, it doesn’t throw everybody out at once. It says goodbye to them bit by bit, over several minutes, so that the others can take them in.',
  },
}

export default { lessons }
