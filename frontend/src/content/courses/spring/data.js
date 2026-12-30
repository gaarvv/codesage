// The newer stops of module 7: lists that belong to an object, queries of your own, too many
// questions to the database, tables that change, and a night on which that went wrong.
import { asks, gives, status } from '../../checks.js'
import { film, travel } from '../../film.js'
import { file } from './parts.js'

/** The database may be asked this often. The log shows each question. */
const few = (most, why) => ({ queries }) => (queries > most ? `This asked the database ${queries} times. ${most === 1 ? 'Once is' : `${most} times are`} enough. ${why}` : null)
const ID = '  @Id\n  @GeneratedValue(strategy = GenerationType.IDENTITY)\n  private Long id;\n'

export const lessons = {
  'spring-children': {
    mode: 'write',
    story: 'A route was taken off the map last week. Its nine stops weren’t: they’re still in their table, and belong to nobody. Since then, the app shows a stop in the middle of a lake.',
    learn: [
      'A stop knows its route. If the route should know its stops as well, give it a list, marked `@OneToMany(mappedBy = "route")`. `mappedBy` names the field on the other side. It’s the same link seen from its other end, so there’s no new column.',
      'Only the side with `@ManyToOne` writes the column. So whoever goes into the list must know their parent, too. Do both in **one** method.',
      '`cascade = CascadeType.ALL`: the children are saved with their parent, and deleted with it.',
      '`orphanRemoval = true`: whoever is taken out of the list is deleted from the table.',
      'That’s right for parts of a whole, like the lines of a bill. It’s wrong for things that live on their own, and for lists that grow for ever. For those, write a query.',
    ],
    used: 'An order with its lines, a recipe with its ingredients, an invoice, a survey: nearly every app has a parent with children like these. In the project of this module, it’s a tree with its files.',
    example: `@Entity
class Playlist {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  @OneToMany(mappedBy = "playlist", cascade = CascadeType.ALL, orphanRemoval = true)
  private List<Track> tracks = new ArrayList<>();
  protected Playlist() {}
  Playlist(String name) { this.name = name; }

  void add(String title) {
    tracks.add(new Track(this, title));
  }

  void remove(String title) {
    tracks.removeIf(track -> track.getTitle().equals(title));
  }
}

@Entity
class Track {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @ManyToOne
  private Playlist playlist;
  private String title;
  protected Track() {}
  Track(Playlist playlist, String title) { this.playlist = playlist; this.title = title; }
  public String getTitle() { return title; }
}

interface PlaylistRepository extends JpaRepository<Playlist, Long> {}`,
    visual: film('table: track', ['id', 'playlist_id', 'title'], [{ key: 1, id: 1, playlist_id: 7, title: 'Rain' }])
      .step([24, 25], 'Each track has a column that says to which playlist it belongs. Here it’s number 7.', { hot: ['playlist_id'] })
      .step([6, 7], 'The list has no column of its own. `mappedBy` says: look into the field `playlist` of a track.', { hot: ['playlist_id'] })
      .step([11, 12, 13], '`add("Ferry")` makes a track that knows its playlist, and puts it into the list.')
      .step(6, 'You save the playlist, and `cascade` saves the new track along with it.', { rows: [{ key: 1, id: 1, playlist_id: 7, title: 'Rain' }, { key: 2, id: 2, playlist_id: 7, title: 'Ferry' }] })
      .step([15, 16, 17], '`remove("Rain")` only takes it out of the list.')
      .step(6, 'But `orphanRemoval` sees that nobody has it any more, and deletes its row.', { rows: [{ key: 2, id: 2, playlist_id: 7, title: 'Ferry' }] })
      .done(),
    task: 'Give `Route` its list of stops. They’re saved with it, deleted with it, and gone when they’re taken out. Write `addStop` and `removeStop`, and let `getStops` give them back by their minutes, the earliest first.',
    starter: `@Entity
class Route {
${ID}  private String name;

  protected Route() {}

  Route(String name) {
    this.name = name;
  }

  void addStop(String stop, int minutes) {

  }

  void removeStop(String stop) {

  }

  public Long getId() { return id; }
  public String getName() { return name; }

  public List<Stop> getStops() {
    return List.of();
  }
}
`,
    solution: `@Entity
class Route {
${ID}  private String name;
  @OneToMany(mappedBy = "route", cascade = CascadeType.ALL, orphanRemoval = true)
  private List<Stop> stops = new ArrayList<>();

  protected Route() {}

  Route(String name) {
    this.name = name;
  }

  void addStop(String stop, int minutes) {
    stops.add(new Stop(this, stop, minutes));
  }

  void removeStop(String stop) {
    stops.removeIf(s -> s.getName().equals(stop));
  }

  public Long getId() { return id; }
  public String getName() { return name; }

  public List<Stop> getStops() {
    return stops.stream().sorted(Comparator.comparingInt(Stop::getMinutes)).toList();
  }
}
`,
    given: [file('Stop.java', `@Entity
class Stop {
${ID}  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Route route;
  private String name;
  private int minutes;

  protected Stop() {}

  Stop(Route route, String name, int minutes) {
    this.route = route;
    this.name = name;
    this.minutes = minutes;
  }

  public String getName() { return name; }
  public int getMinutes() { return minutes; }
}

interface StopRepository extends JpaRepository<Stop, Long> {}

interface RouteRepository extends JpaRepository<Route, Long> {}
`), file('RouteController.java', `record StopView(String name, int minutes) {}

record RouteView(Long id, String name, List<StopView> stops) {}

@RestController
class RouteController {
  private final RouteRepository routes;
  private final StopRepository stops;

  RouteController(RouteRepository routes, StopRepository stops) {
    this.routes = routes;
    this.stops = stops;
  }

  @PostMapping("/routes")
  RouteView create(@RequestParam String name) {
    return view(routes.save(new Route(name)));
  }

  @GetMapping("/routes/{id}")
  RouteView one(@PathVariable Long id) {
    return view(routes.findById(id).orElseThrow());
  }

  @PostMapping("/routes/{id}/stops")
  RouteView add(@PathVariable Long id, @RequestParam String name, @RequestParam int minutes) {
    Route route = routes.findById(id).orElseThrow();
    route.addStop(name, minutes);
    return view(routes.save(route));
  }

  @DeleteMapping("/routes/{id}/stops/{name}")
  RouteView remove(@PathVariable Long id, @PathVariable String name) {
    Route route = routes.findById(id).orElseThrow();
    route.removeStop(name);
    return view(routes.save(route));
  }

  @DeleteMapping("/routes/{id}")
  void delete(@PathVariable Long id) {
    routes.deleteById(id);
  }

  /** How many rows there are in the table of all stops. */
  @GetMapping("/stops/count")
  long count() {
    return stops.count();
  }

  private RouteView view(Route route) {
    return new RouteView(route.getId(), route.getName(), route.getStops().stream().map(s -> new StopView(s.getName(), s.getMinutes())).toList());
  }
}
`)],
    tests: [
      asks('Stops are saved with their route', ['POST /routes?name=Coast', {}], ['POST /routes/1/stops?name=Calder&minutes=0', {}], ['POST /routes/1/stops?name=Westry&minutes=25', {}], ['GET /stops/count', { body: 2 }], ['GET /routes/1', { body: { id: 1, name: 'Coast', stops: [{ name: 'Calder', minutes: 0 }, { name: 'Westry', minutes: 25 }] } }]),
      asks('They come in the order of the timetable', ['POST /routes?name=Coast', {}], ['POST /routes/1/stops?name=Westry&minutes=25', {}], ['POST /routes/1/stops?name=Calder&minutes=0', {}], ['GET /routes/1', { has: { stops: [{ name: 'Calder' }, { name: 'Westry' }] } }]),
      asks('A stop that’s taken out is gone from the table', ['POST /routes?name=Coast', {}], ['POST /routes/1/stops?name=Calder&minutes=0', {}], ['POST /routes/1/stops?name=Westry&minutes=25', {}], ['DELETE /routes/1/stops/Calder', {}], ['GET /stops/count', { body: 1 }]),
      asks('A route takes its stops with it, but not those of others', ['POST /routes?name=Coast', {}], ['POST /routes?name=Hills', {}], ['POST /routes/1/stops?name=Calder&minutes=0', {}], ['POST /routes/2/stops?name=Calder&minutes=0', {}], ['DELETE /routes/1', {}], ['GET /stops/count', { body: 1 }], ['GET /routes/2', { has: { stops: [{ name: 'Calder' }] } }]),
    ],
    hints: ['The field: `@OneToMany(mappedBy = "route", cascade = CascadeType.ALL, orphanRemoval = true)` above `private List<Stop> stops = new ArrayList<>();`.', '`addStop` puts `new Stop(this, stop, minutes)` into the list. With `this`, the stop knows its route. `removeStop` is one line with `removeIf`.', 'Sort in `getStops`: `stops.stream().sorted(Comparator.comparingInt(Stop::getMinutes)).toList()`.'],
    takeaway: 'A list with `cascade` and `orphanRemoval` makes parent and children one thing. Change the list, save the parent, and the table follows.',
  },

  'spring-queries': {
    mode: 'write',
    story: 'The boss wants one number for each city: what have we earned there? A trainee loads all 400,000 bookings, and adds them up in Java. After a minute, the server is out of memory.',
    learn: [
      'The name of a method can’t say everything. With `@Query` you write the question yourself. The language is called JPQL. It looks like SQL, but it speaks of classes and fields: `FROM Booking b`, `b.trip.destination`.',
      '`:since` stands for the parameter with that name. Never glue a value into the text: whoever types `\' OR 1 = 1` would be writing your query.',
      '`COUNT`, `SUM`, `AVG` and `GROUP BY` let the database do the maths. It’s sitting right next to the data, and sends you three rows instead of 400,000. `WHERE` chooses rows, and `HAVING COUNT(b) > 5` after the `GROUP BY` chooses groups.',
      'The answer isn’t an entity then, so take a record with the parts in the same order. Spring fills it in.',
    ],
    used: 'Every page with numbers on it is made like this: sales by month, the ten most read articles, how full each train is. In older projects you’ll see `SELECT new com.example.Earning(…)`. It means the same.',
    example: `@Entity
class Play {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String song;
  private int seconds;
  protected Play() {}
}

record Hit(String song, long plays, double average) {}

interface PlayRepository extends JpaRepository<Play, Long> {
  @Query("""
      SELECT p.song, COUNT(p), AVG(p.seconds)
      FROM Play p
      WHERE p.seconds >= :atLeast
      GROUP BY p.song
      ORDER BY COUNT(p) DESC""")
  List<Hit> hits(int atLeast);
}`,
    visual: film('table: play', ['song', 'seconds'], [
      { key: 1, song: 'Rain', seconds: 180 }, { key: 2, song: 'Ferry', seconds: 4 }, { key: 3, song: 'Ferry', seconds: 200 }, { key: 4, song: 'Rain', seconds: 90 }, { key: 5, song: 'Ferry', seconds: 220 }, { key: 6, song: 'Rain', seconds: 150 },
    ])
      .step(19, 'Somebody calls `hits(30)`: which songs were played for at least 30 seconds?')
      .step([15, 16], '`:atLeast` becomes 30. One play was too short, and doesn’t count.', { off: [2], hot: ['seconds'] })
      .step(17, '`GROUP BY` puts the plays of the same song together.', { rows: [{ key: 1, song: 'Rain', seconds: 180 }, { key: 4, song: 'Rain', seconds: 90 }, { key: 6, song: 'Rain', seconds: 150 }, { key: 3, song: 'Ferry', seconds: 200 }, { key: 5, song: 'Ferry', seconds: 220 }], hot: ['song'] })
      .step([14, 18], 'Of each group, one line is left: the song, how many plays, and how long on average.', { title: 'what comes back', cols: ['song', 'plays', 'average'], rows: [{ key: 1, song: 'Rain', plays: 3, average: 140 }, { key: 3, song: 'Ferry', plays: 2, average: 210 }] })
      .step(10, 'The three parts go into the record, in this order.', { cols: ['song', 'plays', 'average'], rows: [{ key: 1, song: 'Rain', plays: 3, average: 140 }, { key: 3, song: 'Ferry', plays: 2, average: 210 }] })
      .done(),
    task: 'Answer `GET /earnings?since=2026-03-01`: for each destination, how many bookings there were since that day (the day itself counts), and what they’ve earned together. Only paid ones count. Whoever has earned the most comes first. Let the database do all of it.',
    starter: `record Earning(String destination, long bookings, long total) {}

interface BookingRepository extends JpaRepository<Booking, Long> {

}

@RestController
class EarningController {
  private final BookingRepository bookings;

  EarningController(BookingRepository bookings) {
    this.bookings = bookings;
  }

  @GetMapping("/earnings")
  List<Earning> earnings(@RequestParam LocalDate since) {
    return List.of();
  }
}
`,
    solution: `record Earning(String destination, long bookings, long total) {}

interface BookingRepository extends JpaRepository<Booking, Long> {
  @Query("""
      SELECT b.trip.destination, COUNT(b), SUM(b.price)
      FROM Booking b
      WHERE b.paid = true AND b.bookedOn >= :since
      GROUP BY b.trip.destination
      ORDER BY SUM(b.price) DESC""")
  List<Earning> earnings(LocalDate since);
}

@RestController
class EarningController {
  private final BookingRepository bookings;

  EarningController(BookingRepository bookings) {
    this.bookings = bookings;
  }

  @GetMapping("/earnings")
  List<Earning> earnings(@RequestParam LocalDate since) {
    return bookings.earnings(since);
  }
}
`,
    given: [file('Booking.java', `@Entity
class Trip {
${ID}  private String destination;

  protected Trip() {}

  Trip(String destination) {
    this.destination = destination;
  }

  public String getDestination() { return destination; }
}

interface TripRepository extends JpaRepository<Trip, Long> {}

@Entity
class Booking {
${ID}  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Trip trip;
  private LocalDate bookedOn;
  private int price;
  private boolean paid;

  protected Booking() {}

  Booking(Trip trip, String bookedOn, int price, boolean paid) {
    this.trip = trip;
    this.bookedOn = LocalDate.parse(bookedOn);
    this.price = price;
    this.paid = paid;
  }

  public int getPrice() { return price; }
}
`), file('Seed.java', `@Component
class Seed implements CommandLineRunner {
  private final TripRepository trips;
  private final BookingRepository bookings;

  Seed(TripRepository trips, BookingRepository bookings) {
    this.trips = trips;
    this.bookings = bookings;
  }

  public void run(String... args) {
    Trip morning = trips.save(new Trip("Calder"));
    Trip evening = trips.save(new Trip("Calder"));
    Trip coast = trips.save(new Trip("Westry"));
    bookings.save(new Booking(morning, "2026-02-27", 40, true));
    bookings.save(new Booking(morning, "2026-03-01", 25, true));
    bookings.save(new Booking(evening, "2026-03-04", 30, true));
    bookings.save(new Booking(coast, "2026-03-02", 90, true));
    bookings.save(new Booking(coast, "2026-03-09", 500, false));
  }
}
`)],
    tests: [
      gives('Since the first of March', 'GET /earnings?since=2026-03-01', [{ destination: 'Westry', bookings: 1, total: 90 }, { destination: 'Calder', bookings: 2, total: 55 }]),
      gives('Since the beginning, Calder is on top', 'GET /earnings?since=2026-01-01', [{ destination: 'Calder', bookings: 3, total: 95 }, { destination: 'Westry', bookings: 1, total: 90 }]),
      gives('Nothing since April', 'GET /earnings?since=2026-04-01', []),
      asks('One question to the database, and no more', ['GET /earnings?since=2026-01-01', { that: few(1, 'Let it do the sums itself.') }]),
    ],
    hints: ['Above a method of the repository goes `@Query("…")`. A text over several lines begins and ends with `"""`.', 'Start with the parts of the record: `SELECT b.trip.destination, COUNT(b), SUM(b.price) FROM Booking b`. Then `WHERE b.paid = true AND b.bookedOn >= :since`.', 'At the end: `GROUP BY b.trip.destination ORDER BY SUM(b.price) DESC`. The method is `List<Earning> earnings(LocalDate since);`.'],
    takeaway: 'Bring the question to the data, not the data to the question. If you catch yourself adding up a `findAll()`, write a `@Query`.',
  },

  'spring-nplus': {
    mode: 'write',
    story: 'The departure board takes four seconds. The query behind it is fast, and yet the database is sweating. Somebody turns on the log, and counts: 41 questions, for a list with 40 trips.',
    learn: [
      'You ask for 40 trips. Each has a link to its train. If the trains aren’t in the answer, Hibernate gets them one by one: 1 question for the list, and N for the links. That’s the **N+1 problem**, the most common reason for slow Spring apps.',
      'You can see it: with `spring.jpa.show-sql=true` in `application.properties`, every question is in the log.',
      'Without anything else, `@ManyToOne` fetches its link **always**, even if nobody wants it. So write `fetch = FetchType.LAZY` on every link. Then it’s only fetched when somebody looks at it.',
      'And where you do need it, say so: `JOIN FETCH` in a `@Query`, or `@EntityGraph(attributePaths = "train")` above a method with a name. Then everything comes in one go.',
      '`JOIN FETCH` leaves out trips without a train. `LEFT JOIN FETCH` keeps them.',
    ],
    used: 'With ten rows on your laptop, nobody notices. With a thousand rows and a database in another building, each question takes a millisecond on the cable alone. In code reviews it’s one of the first things that experienced people look for.',
    exampleGiven: [file('Author.java', `@Entity
class Author {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  protected Author() {}
  public String getName() { return name; }
}
`)],
    example: `@Entity
class Book {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String title;
  @ManyToOne(fetch = FetchType.LAZY)
  private Author author;
  protected Book() {}
  public Author getAuthor() { return author; }
}

interface BookRepository extends JpaRepository<Book, Long> {
  @Query("SELECT b FROM Book b LEFT JOIN FETCH b.author ORDER BY b.title")
  List<Book> shelf();

  @EntityGraph(attributePaths = "author")
  List<Book> findByTitleContaining(String part);
}`,
    visual: travel(['your loop', 'Hibernate', 'database'],
      [14, 1, 'select … from book', 'First without `JOIN FETCH`. You ask for all books, and that’s one question.', { notes: ['wants 3 books', '', 'asked: 1'] }],
      [[6, 7], 0, 'Dune, Emma, Solaris', 'There they are. But for each author, there’s only a number.', { notes: ['has 3 books', '', 'asked: 1'] }],
      [9, 2, 'select … from author where id=?', 'The loop looks at the author of the first book. Hibernate has to ask again.', { notes: ['getAuthor()', '', 'asked: 2'] }],
      [9, 2, 'select … from author where id=?', 'And for the second. And for the third. With 40 books, it goes on like that.', { notes: ['getAuthor()', '', 'asked: 4'], tone: 'bad' }],
      [13, 2, 'select … left join author', 'Now with `LEFT JOIN FETCH`. The authors come in the same answer.', { notes: ['wants 3 books', '', 'asked: 1'] }],
      [9, 0, 'Dune by Herbert, …', 'The loop looks at every author, and nobody has to ask again.', { notes: ['done', '', 'asked: 1'], tone: 'good' }],
    ),
    task: 'Look at the log: the board and the list of late trips ask far too often. Get each of the three addresses down to **one** question. `/board` needs all trips with their trains, `/late` too, and `/destinations` needs no trains at all. A trip that has no train yet must stay on the board.',
    starter: `@Entity
class Trip {
${ID}  private String destination;
  private int delayMin;
  @ManyToOne
  private Train train;

  protected Trip() {}

  Trip(String destination, int delayMin, Train train) {
    this.destination = destination;
    this.delayMin = delayMin;
    this.train = train;
  }

  public String getDestination() { return destination; }
  public Train getTrain() { return train; }
}

interface TripRepository extends JpaRepository<Trip, Long> {
  @Query("SELECT t FROM Trip t ORDER BY t.destination")
  List<Trip> board();

  List<Trip> findByDelayMinGreaterThanOrderByDestination(int delayMin);
}
`,
    solution: `@Entity
class Trip {
${ID}  private String destination;
  private int delayMin;
  @ManyToOne(fetch = FetchType.LAZY)
  private Train train;

  protected Trip() {}

  Trip(String destination, int delayMin, Train train) {
    this.destination = destination;
    this.delayMin = delayMin;
    this.train = train;
  }

  public String getDestination() { return destination; }
  public Train getTrain() { return train; }
}

interface TripRepository extends JpaRepository<Trip, Long> {
  @Query("SELECT t FROM Trip t LEFT JOIN FETCH t.train ORDER BY t.destination")
  List<Trip> board();

  @EntityGraph(attributePaths = "train")
  List<Trip> findByDelayMinGreaterThanOrderByDestination(int delayMin);
}
`,
    given: [file('Board.java', `record Departure(String destination, String train) {
  static Departure of(Trip trip) {
    return new Departure(trip.getDestination(), trip.getTrain() == null ? "not known yet" : trip.getTrain().getName());
  }
}

@RestController
class Board {
  private final TripRepository trips;

  Board(TripRepository trips) {
    this.trips = trips;
  }

  @GetMapping("/board")
  List<Departure> board() {
    return trips.board().stream().map(Departure::of).toList();
  }

  @GetMapping("/late")
  List<Departure> late() {
    return trips.findByDelayMinGreaterThanOrderByDestination(0).stream().map(Departure::of).toList();
  }

  @GetMapping("/destinations")
  List<String> destinations() {
    return trips.findAll(Sort.by("destination")).stream().map(Trip::getDestination).toList();
  }
}
`), file('Train.java', `@Entity
class Train {
${ID}  private String name;

  protected Train() {}

  Train(String name) {
    this.name = name;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
}

interface TrainRepository extends JpaRepository<Train, Long> {}

@Component
class Seed implements CommandLineRunner {
  private final TrainRepository trains;
  private final TripRepository trips;

  Seed(TrainRepository trains, TripRepository trips) {
    this.trains = trains;
    this.trips = trips;
  }

  public void run(String... args) {
    for (int i = 10; i < 22; i++) {
      Train train = trains.save(new Train("Train " + i));
      trips.save(new Trip("Stop " + i, i % 3, train));
    }
    trips.save(new Trip("Zell", 0, null));
  }
}
`), file('application.properties', `# Every question to the database is in the log.
spring.jpa.show-sql=true
`)],
    tests: [
      asks('The board shows each trip with its train', ['GET /board', { that: ({ body }) => (body?.[0]?.destination === 'Stop 10' && body[0].train === 'Train 10' && body[11]?.train === 'Train 21' ? null : 'First there should be Stop 10 with Train 10, and as number twelve Stop 21 with Train 21.') }]),
      asks('A trip without a train stays on the board', ['GET /board', { that: ({ body }) => (body?.length === 13 && body[12].train === 'not known yet' ? null : `There should be 13 trips on the board, and the last one has no train yet. There are ${body?.length}.`) }]),
      asks('The board asks once', ['GET /board', { that: few(1, 'Do the trains come along in the same question?') }]),
      asks('Late trips: the right ones, with one question', ['GET /late', { that: ({ body, queries }) => (body?.length !== 8 || body[0].train !== 'Train 10' ? `There should be 8 late trips, first Stop 10 with Train 10. It says ${JSON.stringify(body)?.slice(0, 80)}.` : few(1, 'Each trip still asks for its train.')({ queries })) }]),
      asks('Whoever wants no trains doesn’t pay for them', ['GET /destinations', { that: ({ body, queries }) => (body?.length !== 13 ? `There should be 13 destinations, but there are ${body?.length}.` : few(1, 'The trains are fetched, even though nobody looks at them.')({ queries })) }]),
    ],
    hints: ['Start with the link: `@ManyToOne(fetch = FetchType.LAZY)`. That’s all that `/destinations` needs.', 'For the board: `SELECT t FROM Trip t LEFT JOIN FETCH t.train ORDER BY t.destination`. Without `LEFT`, the trip to Zell is gone.', 'A method without `@Query` gets a label instead: `@EntityGraph(attributePaths = "train")`.'],
    takeaway: 'Make every link lazy, and say in each query what comes along. And look at the log once in a while: the same question again and again is N+1.',
  },

  'spring-migrations': {
    mode: 'write',
    file: 'V2__delays_and_notes.sql',
    story: 'On your laptop, Hibernate makes the tables by itself. Then somebody renames a field from `phone` to `phoneNumber`. On the server, Hibernate dutifully adds a new, empty column next to the old one. In the app, nine thousand phone numbers are gone.',
    learn: [
      'A program can’t guess what you mean by a change. So in real apps, people write it down: one SQL script for each change, kept with the code. A tool called **Flyway** runs them when the app starts.',
      'A script is named `V2__delays.sql`: a V, a number, **two** underscores, and what it does. With only one underscore, Flyway walks past it.',
      'It runs each script once, in the order of the numbers, and notes that down in a table of its own. So every database gets to the same state, no matter how old it is.',
      '**Never change a script that has run somewhere.** Flyway knows the checksum of each, and refuses to start. If something is wrong, write the next script.',
      'Together with `spring.jpa.hibernate.ddl-auto=validate`: Hibernate changes nothing any more, but checks when the app starts whether each entity fits its table.',
    ],
    used: 'Nobody types `ALTER TABLE` into a production database by hand. The script goes through review with the code, runs on the test server first, and tells everybody years later why this column is there.',
    example: `-- The library wants to know who has a book, and how thick it is.
ALTER TABLE book ADD COLUMN pages int NOT NULL DEFAULT 0;

CREATE TABLE loan (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  book_id bigint NOT NULL REFERENCES book,
  reader varchar(60) NOT NULL,
  due_on date
);`,
    exampleGiven: [file('V1__books.sql', `CREATE TABLE book (id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, title varchar(200) NOT NULL);
INSERT INTO book (title) VALUES ('Dune'), ('Emma');
`), file('Book.java', `@Entity
class Book {
${ID}  private String title;
  private int pages;
}
`)],
    visual: film('table: book', ['id', 'title'], [{ key: 1, id: 1, title: 'Dune' }, { key: 2, id: 2, title: 'Emma' }])
      .step(1, 'So far, one script has run: `V1`. It has made the table `book`, and two books are in it.')
      .step(2, 'The app starts with a new `V2`. Every book gets a column more. What about those that are there already?', { cols: ['id', 'title', 'pages'], rows: [{ key: 1, id: 1, title: 'Dune' }, { key: 2, id: 2, title: 'Emma' }], hot: ['pages'] })
      .step(2, 'They get the `DEFAULT`. Without it, `NOT NULL` couldn’t be true, and the script would fail.', { cols: ['id', 'title', 'pages'], rows: [{ key: 1, id: 1, title: 'Dune', pages: 0 }, { key: 2, id: 2, title: 'Emma', pages: 0 }], hot: ['pages'] })
      .step([4, 5, 6, 7, 8, 9], 'Then a new table. The database picks the `id`, and `REFERENCES` makes sure that there is such a book.', { title: 'table: loan', cols: ['id', 'book_id', 'reader', 'due_on'], rows: [] })
      .step([1, 2, 3, 4, 5, 6, 7, 8, 9], 'Flyway notes: 2 is done. At the next start it does nothing at all.', { title: 'table: flyway_schema_history', cols: ['version', 'script', 'success'], rows: [{ key: 'v1', version: 1, script: 'V1__books.sql', success: true }, { key: 'v2', version: 2, script: 'V2__loans.sql', success: true }] })
      .done(),
    task: '`V1` has run long ago, and three trips are in the table. Since then, `Trip` has got a new field, and there’s a new entity `Note`. Write `V2`: trips get a `delay_min` that can’t be empty, and is 0 for the old ones. And make the table `note` with `id`, a `trip_id` that points to a trip, and a `text` of up to 200 characters. Neither of the two can be empty.',
    starter: `-- What's new: trips can be late, and people can leave notes about them.
`,
    solution: `-- What's new: trips can be late, and people can leave notes about them.
ALTER TABLE trip ADD COLUMN delay_min int NOT NULL DEFAULT 0;

CREATE TABLE note (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  trip_id bigint NOT NULL REFERENCES trip,
  text varchar(200) NOT NULL
);
`,
    given: [file('V1__trips.sql', `-- This one has run on the server. Leave it alone!
CREATE TABLE trip (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  destination varchar(60) NOT NULL
);

INSERT INTO trip (destination) VALUES ('Calder'), ('Westry'), ('Lakeside');
`), file('Trip.java', `@Entity
class Trip {
${ID}  private String destination;
  private int delayMin;

  protected Trip() {}

  public Long getId() { return id; }
  public String getDestination() { return destination; }
  public int getDelayMin() { return delayMin; }
  void setDelayMin(int delayMin) { this.delayMin = delayMin; }
}

@Entity
class Note {
${ID}  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Trip trip;
  private String text;

  protected Note() {}

  Note(Trip trip, String text) {
    this.trip = trip;
    this.text = text;
  }

  public String getText() { return text; }
}

interface TripRepository extends JpaRepository<Trip, Long> {}

interface NoteRepository extends JpaRepository<Note, Long> {
  List<Note> findByTripIdOrderById(Long tripId);
}
`), file('TripController.java', `@RestController
class TripController {
  private final TripRepository trips;
  private final NoteRepository notes;

  TripController(TripRepository trips, NoteRepository notes) {
    this.trips = trips;
    this.notes = notes;
  }

  @GetMapping("/trips")
  List<Trip> trips() {
    return trips.findAll(Sort.by("id"));
  }

  @PutMapping("/trips/{id}/delay")
  Trip delay(@PathVariable Long id, @RequestParam int minutes) {
    Trip trip = trips.findById(id).orElseThrow();
    trip.setDelayMin(minutes);
    return trips.save(trip);
  }

  @PostMapping("/trips/{id}/notes")
  void note(@PathVariable Long id, @RequestParam String text) {
    notes.save(new Note(trips.findById(id).orElseThrow(), text));
  }

  @GetMapping("/trips/{id}/notes")
  List<String> notes(@PathVariable Long id) {
    return notes.findByTripIdOrderById(id).stream().map(Note::getText).toList();
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  void refused(DataIntegrityViolationException e) {}
}
`), file('application.properties', `spring.jpa.hibernate.ddl-auto=validate
`)],
    tests: [
      gives('The old trips are still there, and on time', 'GET /trips', [{ id: 1, destination: 'Calder', delayMin: 0 }, { id: 2, destination: 'Westry', delayMin: 0 }, { id: 3, destination: 'Lakeside', delayMin: 0 }]),
      asks('A trip can be late', ['PUT /trips/2/delay?minutes=12', { has: { delayMin: 12 } }], ['GET /trips', { has: [{ delayMin: 0 }, { delayMin: 12 }, { delayMin: 0 }] }]),
      asks('Notes belong to a trip', ['POST /trips/1/notes?text=Bring%20a%20coat', {}], ['POST /trips/3/notes?text=Nice%20view', {}], ['GET /trips/1/notes', { body: ['Bring a coat'] }]),
      asks('A note of 200 letters fits, and one of 201 doesn’t', [`POST /trips/1/notes?text=${'x'.repeat(200)}`, {}], [`POST /trips/1/notes?text=${'x'.repeat(201)}`, { status: 409 }]),
    ],
    hints: ['Two commands, each with a `;` at its end. First `ALTER TABLE trip ADD COLUMN delay_min int NOT NULL DEFAULT 0;`.', 'Then `CREATE TABLE note ( … );` with one line for each column, and a comma between them. The number: `id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY`.', '`trip_id bigint NOT NULL REFERENCES trip` and `text varchar(200) NOT NULL`. No comma after the last one.'],
    takeaway: 'Tables change with scripts that only ever go forward. Then each database knows which ones it has, and you know what’s in it.',
  },

  'spring-fault-data': {
    mode: 'incident',
    home: 'tickets',
    story: 'Friday, a quarter past four. The new release is small: tickets now have a class, first or second. All 214 tests were green, and on the test server it ran for a day. On the real one, the app doesn’t start any more. Nobody can buy a ticket.',
    wholeLog: true,
    log: `2026-06-12T16:14:03.569Z  INFO 1 --- [           main] com.example.tickets.Application          : Starting Application using Java 21.0.13.1 with PID 1 (/srv/tickets/classes started by root in /srv/tickets)
2026-06-12T16:14:05.093Z  INFO 1 --- [           main] com.zaxxer.hikari.HikariDataSource       : HikariPool-1 - Start completed.
2026-06-12T16:14:05.104Z  INFO 1 --- [           main] org.flywaydb.core.FlywayExecutor         : Database: jdbc:h2:file:/srv/data/tickets (H2 2.5)
2026-06-12T16:14:05.168Z  INFO 1 --- [           main] o.f.core.internal.command.DbValidate     : Successfully validated 3 migrations (execution time 00:00.012s)
2026-06-12T16:14:05.204Z  INFO 1 --- [           main] o.f.core.internal.command.DbMigrate      : Current version of schema "PUBLIC": 2
2026-06-12T16:14:05.235Z  INFO 1 --- [           main] o.f.core.internal.command.DbMigrate      : Migrating schema "PUBLIC" to version "3 - seat class"
2026-06-12T16:14:05.252Z ERROR 1 --- [           main] o.f.core.internal.command.DbMigrate      : Migration of schema "PUBLIC" to version "3 - seat class" failed! Please restore backups and roll back database and code!
2026-06-12T16:14:05.257Z  WARN 1 --- [           main] ConfigServletWebServerApplicationContext : Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' defined in class path resource [org/springframework/boot/hibernate/autoconfigure/HibernateJpaConfiguration.class]: Failed to initialize dependency 'flywayInitializer' of LoadTimeWeaverAware bean 'entityManagerFactory': Error creating bean with name 'flywayInitializer' defined in class path resource [org/springframework/boot/flyway/autoconfigure/FlywayAutoConfiguration$FlywayConfiguration.class]: Failed to execute script V3__seat_class.sql
-------------------------------------------
SQL State  : 23502
Error Code : 23502
Message    : NULL not allowed for column "SEAT_CLASS"; SQL statement:
INSERT INTO "PUBLIC"."TICKET_COPY_4_0"("ID", "HOLDER", "PRICE_CENTS") OVERRIDING SYSTEM VALUE SELECT "ID", "HOLDER", "PRICE_CENTS" FROM "PUBLIC"."TICKET" [23502-252]
Location   : db/migration/V3__seat_class.sql (/srv/tickets/classes/db/migration/V3__seat_class.sql)
Line       : 2
Statement  : Run Flyway with -X option to see the actual statement causing the problem

2026-06-12T16:14:05.287Z  INFO 1 --- [           main] com.zaxxer.hikari.HikariDataSource       : HikariPool-1 - Shutdown completed.
2026-06-12T16:14:05.310Z ERROR 1 --- [           main] o.s.boot.SpringApplication               : Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' defined in class path resource [org/springframework/boot/hibernate/autoconfigure/HibernateJpaConfiguration.class]: Failed to initialize dependency 'flywayInitializer' of LoadTimeWeaverAware bean 'entityManagerFactory': Error creating bean with name 'flywayInitializer' defined in class path resource [org/springframework/boot/flyway/autoconfigure/FlywayAutoConfiguration$FlywayConfiguration.class]: Failed to execute script V3__seat_class.sql
-------------------------------------------
SQL State  : 23502
Error Code : 23502
Message    : NULL not allowed for column "SEAT_CLASS"; SQL statement:
INSERT INTO "PUBLIC"."TICKET_COPY_4_0"("ID", "HOLDER", "PRICE_CENTS") OVERRIDING SYSTEM VALUE SELECT "ID", "HOLDER", "PRICE_CENTS" FROM "PUBLIC"."TICKET" [23502-252]
Location   : db/migration/V3__seat_class.sql (/srv/tickets/classes/db/migration/V3__seat_class.sql)
Line       : 2
Statement  : Run Flyway with -X option to see the actual statement causing the problem

    ... 10 more lines of Java, Spring and Tomcat
Caused by: org.flywaydb.core.internal.exception.FlywayMigrateException: Failed to execute script V3__seat_class.sql
    ... the same eight lines, and more of Java, Spring and Tomcat
Caused by: org.flywaydb.core.internal.sqlscript.FlywaySqlScriptException: Failed to execute script V3__seat_class.sql
    ... the same eight lines, and more of Java, Spring and Tomcat
Caused by: org.h2.jdbc.JdbcSQLIntegrityConstraintViolationException: NULL not allowed for column "SEAT_CLASS"; SQL statement:
INSERT INTO "PUBLIC"."TICKET_COPY_4_0"("ID", "HOLDER", "PRICE_CENTS") OVERRIDING SYSTEM VALUE SELECT "ID", "HOLDER", "PRICE_CENTS" FROM "PUBLIC"."TICKET" [23502-252]
    at org.h2.message.DbException.getJdbcSQLException(DbException.java:520)
    at org.h2.message.DbException.getJdbcSQLException(DbException.java:489)
    ... 25 more lines of Java, Spring and Tomcat`,
    find: {
      ask: 'Between all these lines, one says exactly what the database didn’t like. Click it.',
      line: [12, 25, 36],
      leads: 2,
      right: 'That’s it. The column must not be empty, and the tickets from before would have nothing in it.',
      wrong: {
        '1-6': 'Up to here, all was well: the database answers, and Flyway knows that it has to run script 3.',
        7: 'This tells you **which** script it was, and what to do if nothing else helps. What’s wrong with it comes a few lines below.',
        8: 'One endless sentence, and all of it says: this failed because that failed. The reason is in the frame below it.',
        '10-11': 'A number for the reason. You could look it up, but the line below says the same in words.',
        13: 'You never wrote this command. The database copies the whole table to one with the new column, and that’s where it got stuck.',
        '14-15': 'Here you can see **where** it happened: which script, and in which line. Very useful for the repair. But what was wrong?',
        '18-19': 'The app switches itself off. That’s what followed from the mistake.',
        21: 'The same endless sentence again. Look at the end of a chain of errors, or into the frame.',
        '32-34': 'This says which script failed, but not why. Go on to the last “Caused by”.',
        '37-40': 'That’s inside of the database, and none of it is yours. The reason is just above.',
      },
      otherwise: 'Look for the line that begins with “Message”.',
    },
    learn: [
      'The log says the same thing over and over, as each error is wrapped in the next one. Look for the frame with `Message`, `Location` and `Line`: what, which script, and where in it.',
      '`NULL not allowed for column "SEAT_CLASS"`: the new column must not be empty, and the tickets that people have already bought have nothing to put in there.',
      'Why did all the tests pass? Because there, the table was **empty**. For zero rows, any rule is true. A script has to be tried on a table with data in it.',
      'A new column that can’t be empty takes three steps: add it **without** `NOT NULL`, fill it for the rows that are there, and only then forbid the emptiness with `ALTER COLUMN … SET NOT NULL`.',
      'If one value fits everybody, `DEFAULT` does it all in one line. Here it doesn’t: what somebody has paid decides which class they have.',
      'This script failed, so it hasn’t run anywhere. That’s why you may still change it. On your test server it has run, though. There, start again with a fresh database.',
    ],
    errors: [
      { name: 'FlywayMigrateException', says: 'Migration of schema "PUBLIC" to version "3 - seat class" failed!', means: 'A script couldn’t run to its end. The app doesn’t start, so that nobody works with half a change.', fix: 'Read `Message`, `Location` and `Line` below it. Repair the script, and try it on a copy of the real data.' },
      { name: 'FlywayValidateException', says: 'Migration checksum mismatch for migration version 2', means: 'Somebody has changed a script that has run already, even if it was only a comment.', fix: 'Put it back as it was, and write a new script for the change.' },
      { name: 'SchemaManagementException', says: 'Schema validation: missing column [price_cents] in table [ticket]', means: 'An entity has a field, but its table has no such column. The script is missing, or it’s misnamed: with one underscore, Flyway doesn’t see it.', fix: 'Write the script, and look at the names: `priceCents` becomes `price_cents`.' },
      { name: 'LazyInitializationException', says: 'Could not initialize proxy [Trip#7] - no session', means: 'Somebody looks at a lazy link after the connection to the database was closed. In a request it often works, and in a nightly job it doesn’t.', fix: 'Fetch what you need while you ask, with `JOIN FETCH` or `@EntityGraph`. Don’t make the link eager.' },
      { name: 'DataIntegrityViolationException', says: 'could not execute statement […] Unique index or primary key violation', means: 'The database has refused a row: it would be there twice, something is empty, or it points to nobody.', fix: 'Turn it into a 409 for the user. The rule in the table is right, so don’t take it out.' },
      { name: 'InvalidDataAccessApiUsageException', says: 'references an unsaved transient instance of \'Trip\' (save the transient instance before flushing)', means: 'An object points to another one that isn’t in the database yet.', fix: 'Save the other one first. If it’s a part of the first one, use `cascade`.' },
    ],
    task: 'Repair `V3`, so that it also works with the tickets that were sold already. Whoever has paid 50.00 or more sits in first class, all others in second. From then on, no ticket may be without a class.',
    file: 'V3__seat_class.sql',
    starter: `-- Every ticket has a class from now on: FIRST or SECOND.
ALTER TABLE ticket ADD COLUMN seat_class varchar(10) NOT NULL;
`,
    solution: `-- Every ticket has a class from now on: FIRST or SECOND.
ALTER TABLE ticket ADD COLUMN seat_class varchar(10);

-- Tickets from before: the price tells which one it was.
UPDATE ticket SET seat_class = 'SECOND';
UPDATE ticket SET seat_class = 'FIRST' WHERE price_cents >= 5000;

ALTER TABLE ticket ALTER COLUMN seat_class SET NOT NULL;
`,
    given: [file('V1__tickets.sql', `CREATE TABLE ticket (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  holder varchar(60) NOT NULL
);
`), file('V2__prices.sql', `ALTER TABLE ticket ADD COLUMN price_cents int NOT NULL DEFAULT 0;
`), file('V2_1__sold_so_far.sql', `-- Not part of the app: it's here so that you can try your script on tickets like the real ones.
INSERT INTO ticket (holder, price_cents) VALUES
  ('Ada', 1850), ('Bo', 7200), ('Cleo', 5000), ('Dan', 4999);
`), file('Ticket.java', `enum SeatClass { FIRST, SECOND }

@Entity
class Ticket {
${ID}  private String holder;
  private int priceCents;
  @Enumerated(EnumType.STRING)
  private SeatClass seatClass;

  protected Ticket() {}

  Ticket(String holder, int priceCents, SeatClass seatClass) {
    this.holder = holder;
    this.priceCents = priceCents;
    this.seatClass = seatClass;
  }

  public Long getId() { return id; }
  public String getHolder() { return holder; }
  public int getPriceCents() { return priceCents; }
  public SeatClass getSeatClass() { return seatClass; }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {}
`), file('TicketController.java', `@RestController
class TicketController {
  private final TicketRepository tickets;

  TicketController(TicketRepository tickets) {
    this.tickets = tickets;
  }

  @GetMapping("/tickets")
  List<Ticket> all() {
    return tickets.findAll(Sort.by("id"));
  }

  @PostMapping("/tickets")
  Ticket buy(@RequestParam String holder, @RequestParam int priceCents, @RequestParam(required = false) SeatClass seatClass) {
    return tickets.save(new Ticket(holder, priceCents, seatClass));
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  void refused(DataIntegrityViolationException e) {}
}
`), file('application.properties', `spring.jpa.hibernate.ddl-auto=validate
`)],
    tests: [
      asks('The app starts, and every ticket is still there', ['GET /tickets', { has: [{ id: 1, holder: 'Ada', priceCents: 1850 }, { id: 2, holder: 'Bo' }, { id: 3, holder: 'Cleo' }, { id: 4, holder: 'Dan' }] }]),
      asks('What they paid decides their class', ['GET /tickets', { has: [{ seatClass: 'SECOND' }, { seatClass: 'FIRST' }, { seatClass: 'FIRST' }, { seatClass: 'SECOND' }] }]),
      asks('New tickets can be sold again', ['POST /tickets?holder=Eve&priceCents=900&seatClass=SECOND', { has: { id: 5, seatClass: 'SECOND' } }]),
      status('And none without a class', 'POST /tickets?holder=Eve&priceCents=900', 409),
    ],
    hints: ['Take `NOT NULL` out of the first command. Then the column is there, and empty for the four old tickets.', 'Fill it: `UPDATE ticket SET seat_class = \'SECOND\';` for all, and after that `UPDATE ticket SET seat_class = \'FIRST\' WHERE price_cents >= 5000;`.', 'Now nobody is empty any more, and you can forbid it: `ALTER TABLE ticket ALTER COLUMN seat_class SET NOT NULL;`.'],
    takeaway: 'An empty table forgives everything. Try each script on a copy that looks like the real one, before a Friday afternoon does it for you.',
    after: {
      first: 'Go back to the last release at once, and people can buy tickets again. Then look at what the script has left behind: in Postgres nothing, as it takes back a failed script completely. MySQL and H2 keep the half that ran, and you have to clean up by hand before `flyway repair`.',
      never: 'Let the tests run the scripts against a database with a few rows in it, best of all the same kind as in production. And split up risky changes: first a release that adds the column, then one that fills it, then one that needs it.',
    },
  },
}
