// Pumpkin, the ride app of a small town in a fairy tale: what's given, what everybody starts with, and one way to finish it.
import { file } from '../parts.js'

export const SECRET = 'only-for-trying-out'

export const GIVEN = [
  file('rides/Place.java', `/** Somewhere in the town, in metres from its north-western corner. */
record Place(int x, int y) {
  static final int WIDTH = 2000;
  static final int HEIGHT = 1400;
  /** How often somebody has measured a way. The page shows it, and the checks look at it. */
  static final LongAdder MEASURED = new LongAdder();

  /** The way through the streets. All of them run from north to south, or from west to east. */
  int to(Place other) {
    MEASURED.increment();
    return Math.abs(x - other.x) + Math.abs(y - other.y);
  }

  boolean isInTown() {
    return x >= 0 && x <= WIDTH && y >= 0 && y <= HEIGHT;
  }
}
`),
  file('rides/Trip.java', `/** One ride, from the wish to the payment. */
@Entity
class Trip {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  private int fromX;
  private int fromY;
  private int toX;
  private int toY;
  private int cents;
  private Instant askedAt;
  private String coach;
  @Enumerated(EnumType.STRING)
  private State state = State.ASKED;
  @Enumerated(EnumType.STRING)
  private Payment payment = Payment.OPEN;
  /** Goes up by one with each change. If two change a trip at the same moment, the second one fails. */
  @Version
  private int version;

  protected Trip() {}

  Trip(String guest, Place from, Place to, int cents, Instant askedAt) {
    this.guest = guest;
    this.fromX = from.x();
    this.fromY = from.y();
    this.toX = to.x();
    this.toY = to.y();
    this.cents = cents;
    this.askedAt = askedAt;
  }

  /** Nothing will happen to it any more. */
  boolean isOver() {
    return state == State.CANCELLED || state == State.NOBODY || state == State.DONE && payment != Payment.OPEN;
  }

  Place from() { return new Place(fromX, fromY); }
  Place to() { return new Place(toX, toY); }

  public Long getId() { return id; }
  public String getGuest() { return guest; }
  public int getCents() { return cents; }
  public Instant getAskedAt() { return askedAt; }
  public int getVersion() { return version; }
  public String getCoach() { return coach; }
  public void setCoach(String coach) { this.coach = coach; }
  public State getState() { return state; }
  public void setState(State state) { this.state = state; }
  public Payment getPayment() { return payment; }
  public void setPayment(Payment payment) { this.payment = payment; }
}

enum Payment { OPEN, PAID, REFUSED }

interface TripRepository extends JpaRepository<Trip, Long> {
  List<Trip> findByStateOrderById(State state);
  List<Trip> findByStateAndPaymentOrderById(State state, Payment payment);
  List<Trip> findByCoachAndStateIn(String coach, Collection<State> states);
}
`),
  file('rides/Talk.java', `// What goes over the wire, what is told inside of the app, and what can go wrong.

/** A trip, as the pages see it. */
record TripView(Long id, String guest, Place from, Place to, int cents, String coach, State state, Payment payment) {
  static TripView of(Trip t) {
    return new TripView(t.getId(), t.getGuest(), t.from(), t.to(), t.getCents(), t.getCoach(), t.getState(), t.getPayment());
  }
}

/** A coachman has until then to say yes. */
record Offer(Long trip, String coach, Instant until) {}

/** A price that holds for a while. Without the right seal, it's only a number that somebody has written down. */
record Quote(int cents, int surge, Instant until, String seal) {}

/** What a guest wants. The quote may be missing. Then the price of this moment counts. */
record Wish(String guest, Place from, Place to, Quote quote) {}

/** What a coachman sees: a trip that he may take, or the one that he's on. */
record Job(TripView offer, Instant until, TripView trip) {}

/** Something about a trip has changed. */
record TripChanged(Long trip) {}

/** The coach of this trip has moved. */
record CoachMoved(Long trip, Place place) {}

/** Right now, that isn't possible: 409. */
class NotNow extends RuntimeException {
  NotNow(String message) { super(message); }
}

/** It belongs to somebody else: 403. */
class NotYours extends RuntimeException {
  NotYours(String message) { super(message); }
}

@RestControllerAdvice
class Errors {
  @ExceptionHandler(NoSuchElementException.class)
  ProblemDetail unknown(NoSuchElementException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
  }

  @ExceptionHandler(IllegalArgumentException.class)
  ProblemDetail nonsense(IllegalArgumentException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }

  @ExceptionHandler(NotYours.class)
  ProblemDetail notYours(NotYours e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, e.getMessage());
  }

  @ExceptionHandler(NotNow.class)
  ProblemDetail notNow(NotNow e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }

  @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
  ProblemDetail tooLate(ObjectOptimisticLockingFailureException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Somebody else was faster");
  }
}
`),
  file('rides/RideApi.java', `/** The doors of the app. The page of the guest and that of the coachman both knock here. */
@RestController
class RideApi {
  private final Town town;
  private final Coaches coaches;
  private final Trips trips;
  private final Dispatcher dispatcher;
  private final Live live;
  private final Fares fares;

  RideApi(Town town, Coaches coaches, Trips trips, Dispatcher dispatcher, Live live, Fares fares) {
    this.town = town;
    this.coaches = coaches;
    this.trips = trips;
    this.dispatcher = dispatcher;
    this.live = live;
    this.fares = fares;
  }

  // ---- The coachman ----

  /** Once a second: here I am. The answer says whether there's something to do. */
  @PutMapping("/coaches/{coach}")
  Job report(@PathVariable String coach, @RequestBody Place place) {
    inTown(place);
    coaches.report(coach, place);
    Offer offer = dispatcher.offerFor(coach).orElse(null);
    return new Job(offer == null ? null : TripView.of(trips.find(offer.trip())), offer == null ? null : offer.until(), trips.of(coach).map(TripView::of).orElse(null));
  }

  @DeleteMapping("/coaches/{coach}")
  void goHome(@PathVariable String coach) {
    coaches.goHome(coach);
  }

  @PostMapping("/trips/{id}/accept")
  TripView accept(@PathVariable Long id, @RequestParam String coach) {
    return TripView.of(dispatcher.accept(id, coach));
  }

  @PostMapping("/trips/{id}/refuse")
  void refuse(@PathVariable Long id, @RequestParam String coach) {
    dispatcher.refuse(id, coach);
  }

  @PostMapping("/trips/{id}/arrive")
  TripView arrive(@PathVariable Long id, @RequestParam String coach) {
    return TripView.of(trips.move(id, coach, State.ARRIVED));
  }

  @PostMapping("/trips/{id}/start")
  TripView start(@PathVariable Long id, @RequestParam String coach) {
    return TripView.of(trips.move(id, coach, State.RIDING));
  }

  @PostMapping("/trips/{id}/finish")
  TripView finish(@PathVariable Long id, @RequestParam String coach) {
    return TripView.of(trips.move(id, coach, State.DONE));
  }

  // ---- The guest ----

  @GetMapping("/quote")
  Quote quote(@RequestParam int fromX, @RequestParam int fromY, @RequestParam int toX, @RequestParam int toY) {
    return fares.quote(inTown(new Place(fromX, fromY)), inTown(new Place(toX, toY)));
  }

  @PostMapping("/trips")
  @ResponseStatus(HttpStatus.CREATED)
  TripView ask(@RequestBody Wish wish) {
    Place from = inTown(wish.from());
    Place to = inTown(wish.to());
    int cents = wish.quote() == null ? fares.quote(from, to).cents() : fares.honour(wish.quote(), from, to);
    Trip trip = trips.ask(wish.guest(), from, to, cents);
    dispatcher.look();
    return TripView.of(trip);
  }

  @GetMapping("/trips/{id}")
  TripView trip(@PathVariable Long id) {
    return TripView.of(trips.find(id));
  }

  @PostMapping("/trips/{id}/cancel")
  TripView cancel(@PathVariable Long id) {
    return TripView.of(trips.move(id, null, State.CANCELLED));
  }

  /** The line that stays open. 204 tells a browser that it needn't call again. */
  @GetMapping("/trips/{id}/live")
  ResponseEntity<SseEmitter> live(@PathVariable Long id, @RequestHeader(name = "Last-Event-ID", defaultValue = "-1") int last) {
    return live.follow(id, last).map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
  }

  // ---- For the map ----

  /** Where everybody is, and how many ways were measured to find the nearest ones. */
  @GetMapping("/town")
  Map<String, Object> town() {
    return Map.of("coaches", coaches.all(), "measured", Place.MEASURED.sum());
  }

  private static Place inTown(Place place) {
    if (place == null || !place.isInTown()) {
      throw new IllegalArgumentException("That's not in this town");
    }
    return place;
  }
}
`),
  file('rides/Coaches.java', `/** Who's on the road. The phone of each coachman reports once a second. */
@Service
class Coaches {
  /** Whoever hasn't been heard for so long has a dead phone, or is asleep. */
  private static final Duration SILENCE = Duration.ofSeconds(10);

  private record Seen(Place place, Instant at) {}

  private final Map<String, Seen> seen = new ConcurrentHashMap<>();
  private final Town town;
  private final Trips trips;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  Coaches(Town town, Trips trips, ApplicationEventPublisher events, Clock clock) {
    this.town = town;
    this.trips = trips;
    this.events = events;
    this.clock = clock;
  }

  void report(String coach, Place place) {
    seen.put(coach, new Seen(place, clock.instant()));
    town.put(coach, place);
    trips.of(coach).ifPresent(trip -> events.publishEvent(new CoachMoved(trip.getId(), place)));
  }

  void goHome(String coach) {
    seen.remove(coach);
    town.remove(coach);
  }

  @Scheduled(fixedRate = 1000)
  void missTheSilentOnes() {
    Instant limit = clock.instant().minus(SILENCE);
    seen.forEach((coach, last) -> {
      if (last.at().isBefore(limit)) {
        goHome(coach);
      }
    });
  }

  Map<String, Place> all() {
    Map<String, Place> all = new TreeMap<>();
    seen.forEach((coach, last) -> all.put(coach, last.place()));
    return all;
  }
}
`),
  file('rides/Time.java', `@Configuration
@EnableScheduling
class Time {
  @Bean
  Clock clock() {
    return Clock.systemUTC();
  }
}
`),
  file('rides/application.properties', `spring.application.name=pumpkin
bank.url=\${BANK_URL:http://localhost:8081}

# Prices are sealed with this. In production, it comes from outside.
rides.seal=\${RIDES_SEAL:${SECRET}}

# An open line doesn't keep a connection to the database
spring.jpa.open-in-view=false

# Nobody waits for ever for the bank
spring.http.clients.connect-timeout=500ms
spring.http.clients.read-timeout=1s

# While one thread stands at the bank's counter, the other one looks after the coaches
spring.task.scheduling.pool.size=2
`),
  { ...file('rides/Compare.java', `/** Fills a town of its own with coaches, and compares your search with one that measures every single way. */
@RestController
class Compare {
  @PostMapping("/compare")
  Map<String, Long> compare(@RequestParam int count) {
    Town town = new Town();
    Map<String, Place> all = new HashMap<>();
    for (int i = 0; i < count; i++) {
      Place place = new Place(i * 7919 % 2001, i * 6007 % 1401);
      all.put("c" + i, place);
      town.put("c" + i, place);
    }
    long wrong = 0;
    long measured = 0;
    for (int i = 0; i < 20; i++) {
      Place from = new Place(i * 1733 % 2001, i * 971 % 1401);
      int third = i;
      long before = Place.MEASURED.sum();
      String found = town.nearest(from, c -> c.hashCode() % 3 != third % 3).orElse(null);
      measured += Place.MEASURED.sum() - before;
      int best = all.entrySet().stream().filter(e -> e.getKey().hashCode() % 3 != third % 3).mapToInt(e -> e.getValue().to(from)).min().orElse(-1);
      int mine = found == null ? -1 : all.get(found).to(from);
      if (mine != best) {
        wrong++;
      }
    }
    return Map.of("wrong", wrong, "measured", measured / 20);
  }

  /** Moves some coaches about, and says who's near. */
  @PostMapping("/compare/near")
  List<String> near(@RequestParam int metres, @RequestBody List<Move> moves) {
    Town town = new Town();
    for (Move move : moves) {
      if (move.place() == null) {
        town.remove(move.coach());
      } else {
        town.put(move.coach(), move.place());
      }
    }
    return town.within(new Place(1000, 700), metres).stream().sorted().toList();
  }
}

record Move(String coach, Place place) {}
`), forChecks: true },
  file('bank/Bank.java', `/** The bank of the town. It isn't yours, so you can't change anything here. It may be slow, and sometimes it's closed. */
@RestController
class Bank {
  private final Map<String, Receipt> done = new ConcurrentHashMap<>();
  private final AtomicInteger number = new AtomicInteger();

  /** The same key means the same payment. So nobody pays twice, however often you ask. */
  @PostMapping("/payments")
  ResponseEntity<Receipt> pay(@RequestHeader("Idempotency-Key") String key, @RequestBody Bill bill) {
    if (bill.guest().equals("Rumpel")) {
      return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED).build();
    }
    Receipt receipt = done.computeIfAbsent(key, k -> new Receipt(number.incrementAndGet(), key, bill.guest(), bill.cents()));
    return ResponseEntity.status(HttpStatus.CREATED).body(receipt);
  }

  @GetMapping("/payments")
  List<Receipt> all() {
    return done.values().stream().sorted(Comparator.comparing(Receipt::number)).toList();
  }
}

record Bill(String guest, int cents) {}

record Receipt(int number, String key, String guest, int cents) {}
`),
]

const EMPTY_TOWN = `/** Where the coaches are. */
@Component
class Town {
  void put(String coach, Place place) {
  }

  void remove(String coach) {
  }

  Optional<Place> placeOf(String coach) {
    return Optional.empty();
  }

  /** The nearest coach that passes the test. */
  Optional<String> nearest(Place from, Predicate<String> test) {
    return Optional.empty();
  }

  /** All that are at most so many metres away. */
  List<String> within(Place middle, int metres) {
    return List.of();
  }
}
`

export const START = {
  'rides/Town.java': EMPTY_TOWN,
  'rides/TownTest.java': `class TownTest {
  private final Town town = new Town();

  @Test
  void findsTheOnlyCoach() {
    town.put("Gus", new Place(300, 300));
    assertThat(town.nearest(new Place(100, 100), coach -> true)).contains("Gus");
  }
}
`,
  'rides/State.java': `/** Where a trip stands. */
enum State {
  ASKED, ACCEPTED, ARRIVED, RIDING, DONE, CANCELLED, NOBODY;

  boolean mayBecome(State next) {
    return false;
  }
}
`,
  'rides/Trips.java': `/** All trips, and everything that may happen to them. */
@Service
class Trips {
  private final TripRepository trips;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  Trips(TripRepository trips, ApplicationEventPublisher events, Clock clock) {
    this.trips = trips;
    this.events = events;
    this.clock = clock;
  }

  Trip find(Long id) {
    return trips.findById(id).orElseThrow(() -> new NoSuchElementException("There's no trip " + id));
  }

  @Transactional
  public Trip ask(String guest, Place from, Place to, int cents) {
    return trips.save(new Trip(guest, from, to, cents, clock.instant()));
  }

  /** This coach takes the trip. */
  @Transactional
  public Trip accept(Long id, String coach) {
    return find(id);
  }

  /** The next step. The coach is null if it's the guest who wants it. */
  @Transactional
  public Trip move(Long id, String coach, State next) {
    return find(id);
  }

  /** How the payment went. */
  @Transactional
  public void settle(Long id, Payment payment) {
  }

  /** The trip that this coach is on. */
  Optional<Trip> of(String coach) {
    return Optional.empty();
  }

  /** Those that have no coach yet, the oldest first. */
  List<Trip> waiting() {
    return List.of();
  }

  /** Those that are done, but not paid yet. */
  List<Trip> unpaid() {
    return List.of();
  }
}
`,
  'rides/Dispatcher.java': `/** Finds a coach for each trip. */
@Service
class Dispatcher {
  private final Town town;
  private final Trips trips;
  private final Clock clock;

  Dispatcher(Town town, Trips trips, Clock clock) {
    this.town = town;
    this.trips = trips;
    this.clock = clock;
  }

  /** Offers each trip that's waiting to the nearest coach that's free. */
  void look() {
  }

  /** What this coach may say yes to. */
  Optional<Offer> offerFor(String coach) {
    return Optional.empty();
  }

  /** For now, everybody may take everything. */
  Trip accept(Long trip, String coach) {
    return trips.accept(trip, coach);
  }

  void refuse(Long trip, String coach) {
  }

  /** Has no offer, and isn't on a trip. */
  boolean isFree(String coach) {
    return true;
  }
}
`,
  'rides/Live.java': `/** Tells the guests what's going on, over lines that stay open. */
@Component
class Live {
  private final Trips trips;
  private final Town town;

  Live(Trips trips, Town town) {
    this.trips = trips;
    this.town = town;
  }

  /** Opens a line for this trip. Empty if there's nothing left to tell. */
  Optional<SseEmitter> follow(Long id, int last) {
    return Optional.empty();
  }
}
`,
  'rides/Fares.java': `/** What a ride costs, in cents. */
@Component
class Fares {
  private final Town town;
  private final Trips trips;
  private final Dispatcher dispatcher;
  private final Clock clock;
  private final String secret;

  Fares(Town town, Trips trips, Dispatcher dispatcher, Clock clock, @Value("\${rides.seal}") String secret) {
    this.town = town;
    this.trips = trips;
    this.dispatcher = dispatcher;
    this.clock = clock;
    this.secret = secret;
  }

  int price(Place from, Place to, int surge) {
    return 0;
  }

  /** In percent: 100 on a normal evening, 250 at the most. */
  int surge(Place from) {
    return 100;
  }

  /** A price that holds for two minutes. */
  Quote quote(Place from, Place to) {
    return new Quote(price(from, to, 100), 100, clock.instant(), "");
  }

  /** The price in this quote, if it's really one of ours, for this way, and still good. */
  int honour(Quote quote, Place from, Place to) {
    return quote.cents();
  }
}
`,
  'rides/Till.java': `/** Gets the money for the trips that are done. */
@Service
class Till {
  private static final Logger log = LoggerFactory.getLogger(Till.class);
  private final Trips trips;
  private final RestClient bank;

  Till(Trips trips, RestClient.Builder builder, @Value("\${bank.url}") String url) {
    this.trips = trips;
    this.bank = builder.baseUrl(url).build();
  }
}

record Bill(String guest, int cents) {}
`,
}

export const SOLUTION = {
  'rides/Town.java': `/** Where the coaches are. The town is cut into squares, so that nobody has to look at all of them. */
@Component
class Town {
  private static final int SIDE = 200;
  private static final int FARTHEST = Place.WIDTH / SIDE;

  private record Square(int column, int row) {
    static Square of(Place place) {
      return new Square(place.x() / SIDE, place.y() / SIDE);
    }
  }

  private final Map<String, Place> places = new HashMap<>();
  private final Map<Square, Set<String>> squares = new HashMap<>();

  synchronized void put(String coach, Place place) {
    remove(coach);
    places.put(coach, place);
    squares.computeIfAbsent(Square.of(place), s -> new HashSet<>()).add(coach);
  }

  synchronized void remove(String coach) {
    Place before = places.remove(coach);
    if (before != null) {
      squares.get(Square.of(before)).remove(coach);
    }
  }

  synchronized Optional<Place> placeOf(String coach) {
    return Optional.ofNullable(places.get(coach));
  }

  /** The nearest coach that passes the test. */
  synchronized Optional<String> nearest(Place from, Predicate<String> test) {
    String best = null;
    int shortest = Integer.MAX_VALUE;
    // In the frame number 3, everybody is more than two squares away. So whoever is nearer than that can't be beaten there.
    for (int frame = 0; frame <= FARTHEST && shortest > (frame - 1) * SIDE; frame++) {
      for (String coach : inFrame(Square.of(from), frame)) {
        int way = places.get(coach).to(from);
        if (way < shortest && test.test(coach)) {
          best = coach;
          shortest = way;
        }
      }
    }
    return Optional.ofNullable(best);
  }

  /** All that are at most so many metres away. */
  synchronized List<String> within(Place middle, int metres) {
    List<String> found = new ArrayList<>();
    for (int frame = 0; frame <= metres / SIDE + 1; frame++) {
      for (String coach : inFrame(Square.of(middle), frame)) {
        if (places.get(coach).to(middle) <= metres) {
          found.add(coach);
        }
      }
    }
    return found;
  }

  /** Everybody in the squares that lie around the middle like a picture frame, so many steps away. */
  private List<String> inFrame(Square middle, int steps) {
    List<String> found = new ArrayList<>();
    for (int column = middle.column() - steps; column <= middle.column() + steps; column++) {
      boolean side = Math.abs(column - middle.column()) == steps;
      for (int row = middle.row() - steps; row <= middle.row() + steps; row += side ? 1 : 2 * steps) {
        found.addAll(squares.getOrDefault(new Square(column, row), Set.of()));
      }
    }
    return found;
  }
}
`,
  'rides/TownTest.java': `class TownTest {
  private final Town town = new Town();

  @Test
  void findsTheOnlyCoach() {
    town.put("Gus", new Place(300, 300));
    assertThat(town.nearest(new Place(100, 100), coach -> true)).contains("Gus");
  }

  @Test
  void theNearestOneMayBeInTheNextSquare() {
    town.put("Gus", new Place(10, 10));
    town.put("Nib", new Place(210, 190));
    assertThat(town.nearest(new Place(190, 190), coach -> true)).contains("Nib");
  }

  @Test
  void leavesOutWhoeverIsBusy() {
    town.put("Gus", new Place(110, 100));
    town.put("Nib", new Place(900, 900));
    assertThat(town.nearest(new Place(100, 100), coach -> !coach.equals("Gus"))).contains("Nib");
  }

  @Test
  void whoeverMovesIsOnlyInOnePlace() {
    town.put("Gus", new Place(190, 100));
    town.put("Gus", new Place(210, 100));
    assertThat(town.within(new Place(200, 100), 50)).containsExactly("Gus");
  }

  @Test
  void whoeverGoesHomeIsGone() {
    town.put("Gus", new Place(100, 100));
    town.remove("Gus");
    town.remove("Nib");
    assertThat(town.nearest(new Place(100, 100), coach -> true)).isEmpty();
  }
}
`,
  'rides/State.java': `/** Where a trip stands. */
enum State {
  ASKED, ACCEPTED, ARRIVED, RIDING, DONE, CANCELLED, NOBODY;

  boolean mayBecome(State next) {
    return switch (this) {
      case ASKED -> next == ACCEPTED || next == CANCELLED || next == NOBODY;
      case ACCEPTED -> next == ARRIVED || next == CANCELLED;
      case ARRIVED -> next == RIDING || next == CANCELLED;
      case RIDING -> next == DONE;
      case DONE, CANCELLED, NOBODY -> false;
    };
  }
}
`,
  'rides/Trips.java': `/** All trips, and everything that may happen to them. */
@Service
class Trips {
  private static final List<State> ON_THE_ROAD = List.of(State.ACCEPTED, State.ARRIVED, State.RIDING);
  private final TripRepository trips;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  Trips(TripRepository trips, ApplicationEventPublisher events, Clock clock) {
    this.trips = trips;
    this.events = events;
    this.clock = clock;
  }

  Trip find(Long id) {
    return trips.findById(id).orElseThrow(() -> new NoSuchElementException("There's no trip " + id));
  }

  @Transactional
  public Trip ask(String guest, Place from, Place to, int cents) {
    return changed(new Trip(guest, from, to, cents, clock.instant()));
  }

  /** This coach takes the trip. */
  @Transactional
  public Trip accept(Long id, String coach) {
    Trip trip = find(id);
    if (trip.getCoach() == null) {
      trip.setCoach(coach);
    }
    return move(id, coach, State.ACCEPTED);
  }

  /** The next step. The coach is null if it's the guest who wants it. */
  @Transactional
  public Trip move(Long id, String coach, State next) {
    Trip trip = find(id);
    if (coach != null && !coach.equals(trip.getCoach())) {
      throw new NotYours("Trip " + id + " isn't yours");
    }
    if (trip.getState() == next) {
      return trip; // The answer got lost on the way, so their phone has asked once more.
    }
    if (!trip.getState().mayBecome(next)) {
      throw new NotNow("Trip " + id + " is " + trip.getState() + ", so it can't become " + next);
    }
    trip.setState(next);
    return changed(trip);
  }

  /** How the payment went. */
  @Transactional
  public void settle(Long id, Payment payment) {
    Trip trip = find(id);
    trip.setPayment(payment);
    changed(trip);
  }

  /** The trip that this coach is on. */
  Optional<Trip> of(String coach) {
    return trips.findByCoachAndStateIn(coach, ON_THE_ROAD).stream().findFirst();
  }

  /** Those that have no coach yet, the oldest first. */
  List<Trip> waiting() {
    return trips.findByStateOrderById(State.ASKED);
  }

  /** Those that are done, but not paid yet. */
  List<Trip> unpaid() {
    return trips.findByStateAndPaymentOrderById(State.DONE, Payment.OPEN);
  }

  private Trip changed(Trip trip) {
    Trip saved = trips.save(trip);
    events.publishEvent(new TripChanged(saved.getId()));
    return saved;
  }
}
`,
  'rides/Dispatcher.java': `/** Finds a coach for each trip. One after the other gets an offer, and has ten seconds to say yes. */
@Service
class Dispatcher {
  private static final Duration TO_ANSWER = Duration.ofSeconds(10);
  private static final Duration TO_FIND = Duration.ofMinutes(1);

  private final Map<Long, Offer> offers = new HashMap<>();
  private final Map<Long, Set<String>> asked = new HashMap<>();
  private final Town town;
  private final Trips trips;
  private final Clock clock;

  Dispatcher(Town town, Trips trips, Clock clock) {
    this.town = town;
    this.trips = trips;
    this.clock = clock;
  }

  /** Offers each trip that's waiting to the nearest coach that's free. What's waiting is in the database, so a restart doesn't matter. */
  @Scheduled(fixedRate = 1000)
  synchronized void look() {
    Instant now = clock.instant();
    List<Trip> waiting = trips.waiting();
    Set<Long> ids = waiting.stream().map(Trip::getId).collect(Collectors.toSet());
    asked.keySet().retainAll(ids);
    offers.keySet().retainAll(ids);
    offers.values().removeIf(offer -> !now.isBefore(offer.until()));
    for (Trip trip : waiting) {
      if (!offers.containsKey(trip.getId())) {
        findCoach(trip, now);
      }
    }
  }

  private void findCoach(Trip trip, Instant now) {
    if (!now.isBefore(trip.getAskedAt().plus(TO_FIND))) {
      trips.move(trip.getId(), null, State.NOBODY);
      return;
    }
    Set<String> already = asked.computeIfAbsent(trip.getId(), id -> new HashSet<>());
    town.nearest(trip.from(), coach -> !already.contains(coach) && isFree(coach)).ifPresent(coach -> {
      already.add(coach);
      offers.put(trip.getId(), new Offer(trip.getId(), coach, now.plus(TO_ANSWER)));
    });
  }

  /** What this coach may say yes to. */
  synchronized Optional<Offer> offerFor(String coach) {
    Instant now = clock.instant();
    return offers.values().stream().filter(offer -> offer.coach().equals(coach) && now.isBefore(offer.until())).findFirst();
  }

  synchronized Trip accept(Long id, String coach) {
    Trip trip = trips.find(id);
    if (coach.equals(trip.getCoach())) {
      return trip; // They've said yes before, and didn't hear the answer.
    }
    if (offerFor(coach).filter(offer -> offer.trip().equals(id)).isEmpty()) {
      throw new NotNow("Trip " + id + " isn't offered to you any more");
    }
    Trip taken = trips.accept(id, coach);
    offers.remove(id);
    return taken;
  }

  synchronized void refuse(Long id, String coach) {
    if (offers.values().removeIf(offer -> offer.trip().equals(id) && offer.coach().equals(coach))) {
      look();
    }
  }

  /** Has no offer, and isn't on a trip. */
  synchronized boolean isFree(String coach) {
    return offerFor(coach).isEmpty() && trips.of(coach).isEmpty();
  }
}
`,
  'rides/Live.java': `/** Tells the guests what's going on, over lines that stay open. */
@Component
class Live {
  /** One open page, and the number of the last version that it has seen. */
  private static class Line {
    private final SseEmitter out = new SseEmitter(0L);
    private int seen;

    Line(int seen) {
      this.seen = seen;
    }

    void send(SseEmitter.SseEventBuilder event) {
      try {
        out.send(event);
      } catch (IOException | IllegalStateException e) {
        out.completeWithError(e); // Nobody is there any more. If they come back, they'll open a new line.
      }
    }
  }

  private final Map<Long, List<Line>> lines = new HashMap<>();
  private final Trips trips;
  private final Town town;

  Live(Trips trips, Town town) {
    this.trips = trips;
    this.town = town;
  }

  /** Opens a line for this trip. Empty if there's nothing left to tell. */
  Optional<SseEmitter> follow(Long id, int last) {
    Trip before = trips.find(id);
    if (before.isOver() && last >= before.getVersion()) {
      return Optional.empty();
    }
    Line line = new Line(last > before.getVersion() ? -1 : last);
    line.out.onCompletion(() -> leave(id, line));
    join(id, line);
    // Now it hears of each change. So look once more, in case there was one just now. But never while holding the lock:
    // whoever changes a trip waits for it with a connection in their hands, and we'd wait for a connection.
    begin(line, trips.find(id));
    return Optional.of(line.out);
  }

  private synchronized void join(Long id, Line line) {
    lines.computeIfAbsent(id, i -> new CopyOnWriteArrayList<>()).add(line);
    line.send(SseEmitter.event().comment("hello"));
  }

  private synchronized void begin(Line line, Trip trip) {
    show(line, trip);
    if (trip.getCoach() != null && !trip.isOver()) {
      town.placeOf(trip.getCoach()).ifPresent(place -> line.send(SseEmitter.event().name("coach").data(place)));
    }
  }

  /** Only what's certain gets out. Before the commit, everything may still be taken back. */
  @TransactionalEventListener
  synchronized void changed(TripChanged event) {
    if (lines.containsKey(event.trip())) {
      Trip trip = trips.find(event.trip());
      lines.get(event.trip()).forEach(line -> show(line, trip));
    }
  }

  @EventListener
  synchronized void moved(CoachMoved event) {
    lines.getOrDefault(event.trip(), List.of()).forEach(line -> line.send(SseEmitter.event().name("coach").data(event.place())));
  }

  /** An open line would hold up the end of the app for half a minute. The browsers call again by themselves. */
  @EventListener(ContextClosedEvent.class)
  synchronized void goodbye() {
    for (List<Line> all : List.copyOf(lines.values())) {
      for (Line line : all) {
        line.send(SseEmitter.event().name("bye").reconnectTime(ThreadLocalRandom.current().nextInt(500, 3000)).data("See you in a moment"));
        line.out.complete();
      }
    }
  }

  private void show(Line line, Trip trip) {
    if (trip.getVersion() > line.seen) {
      line.seen = trip.getVersion();
      line.send(SseEmitter.event().id("" + trip.getVersion()).name("trip").data(TripView.of(trip)));
    }
    if (trip.isOver()) {
      line.out.complete();
    }
  }

  private synchronized void leave(Long id, Line line) {
    List<Line> all = lines.getOrDefault(id, List.of());
    all.remove(line);
    if (all.isEmpty()) {
      lines.remove(id);
    }
  }
}
`,
  'rides/Fares.java': `/** What a ride costs, in cents. */
@Component
class Fares {
  private static final int NEAR = 500;
  private static final Duration GOOD_FOR = Duration.ofMinutes(2);
  private final Town town;
  private final Trips trips;
  private final Dispatcher dispatcher;
  private final Clock clock;
  private final String secret;

  Fares(Town town, Trips trips, Dispatcher dispatcher, Clock clock, @Value("\${rides.seal}") String secret) {
    this.town = town;
    this.trips = trips;
    this.dispatcher = dispatcher;
    this.clock = clock;
    this.secret = secret;
  }

  /** 2.50 to begin with, 20 cents for each 100 metres that have begun, and all of it rounded up to 10 cents. */
  int price(Place from, Place to, int surge) {
    int normal = 250 + 20 * ((from.to(to) + 99) / 100);
    return (normal * surge + 999) / 1000 * 10;
  }

  /** In percent: 100 on a normal evening, 250 at the most. */
  int surge(Place from) {
    long free = town.within(from, NEAR).stream().filter(dispatcher::isFree).count();
    long waiting = 1 + trips.waiting().stream().filter(trip -> trip.from().to(from) <= NEAR).count();
    return (int) Math.max(100, Math.min(250, 100 + 25 * (waiting - free)));
  }

  /** A price that holds for two minutes. */
  Quote quote(Place from, Place to) {
    int surge = surge(from);
    int cents = price(from, to, surge);
    Instant until = clock.instant().plus(GOOD_FOR).truncatedTo(ChronoUnit.SECONDS);
    return new Quote(cents, surge, until, seal(from, to, cents, until));
  }

  /** The price in this quote, if it's really one of ours, for this way, and still good. */
  int honour(Quote quote, Place from, Place to) {
    byte[] right = seal(from, to, quote.cents(), quote.until()).getBytes(StandardCharsets.UTF_8);
    byte[] given = String.valueOf(quote.seal()).getBytes(StandardCharsets.UTF_8);
    if (!MessageDigest.isEqual(right, given)) {
      throw new IllegalArgumentException("That's not a price of ours");
    }
    if (clock.instant().isAfter(quote.until())) {
      throw new NotNow("This price was good until " + quote.until());
    }
    return quote.cents();
  }

  private String seal(Place from, Place to, int cents, Instant until) {
    String text = from.x() + "," + from.y() + "," + to.x() + "," + to.y() + "," + cents + "," + until;
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      return HexFormat.of().formatHex(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }
}
`,
  'rides/Till.java': `/** Gets the money for the trips that are done. The trips themselves are the list of what's still to do. */
@Service
class Till {
  private static final Logger log = LoggerFactory.getLogger(Till.class);
  private final Trips trips;
  private final RestClient bank;

  Till(Trips trips, RestClient.Builder builder, @Value("\${bank.url}") String url) {
    this.trips = trips;
    this.bank = builder.baseUrl(url).build();
  }

  @Scheduled(fixedDelay = 2000)
  void collect() {
    for (Trip trip : trips.unpaid()) {
      try {
        trips.settle(trip.getId(), charge(trip));
      } catch (ResourceAccessException | HttpServerErrorException e) {
        log.warn("The bank is out of order. Trip {} and all others try again later", trip.getId());
        return; // Nobody else has to wait for it now.
      } catch (HttpClientErrorException e) {
        log.error("The bank doesn't understand the bill of trip {}: {}", trip.getId(), e.getStatusCode());
      }
    }
  }

  /** With the same key each time. If the answer got lost, the bank knows that it has the money already. */
  private Payment charge(Trip trip) {
    try {
      bank.post().uri("/payments")
          .header("Idempotency-Key", "trip-" + trip.getId())
          .body(new Bill(trip.getGuest(), trip.getCents()))
          .retrieve()
          .toBodilessEntity();
      return Payment.PAID;
    } catch (HttpClientErrorException e) {
      if (e.getStatusCode() == HttpStatus.PAYMENT_REQUIRED) {
        return Payment.REFUSED;
      }
      throw e;
    }
  }
}

record Bill(String guest, int cents) {}
`,
}
