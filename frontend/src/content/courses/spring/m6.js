// Module 6: keeping data right.
import { ask, asks, careful, gives, tidy, works } from '../../checks.js'
import { film, travel } from '../../film.js'
import { file } from './parts.js'
import { BOOKED_OFFICE } from './office.js'
import { lessons as more } from './rules.js'

const conflicts = (...types) => file('ApiErrors.java', `@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler${types.length > 1 ? `({${types.map(t => `${t}.class`).join(', ')}})` : ''}
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> notNow(${types.length > 1 ? 'RuntimeException' : types[0]} e) {
    return Map.of("error", String.valueOf(e.getMessage()));
  }
}
`)

const lessons = {
  'spring-states': {
    mode: 'write',
    story: 'One ticket was scanned at the gate three times this morning, by three different people. The system said “welcome aboard” to each of them.',
    learn: [
      'Many things move through fixed steps: booked, then boarded. An `enum` lists all of them: `enum Status { BOOKED, BOARDED, CANCELLED }`.',
      'Mark the field `@Enumerated(EnumType.STRING)`, and the table holds the word. Without it, it holds a number that changes its meaning when you reorder the list.',
      'Let the entity guard its own steps. A method `board()` checks where it is, and throws an `IllegalStateException` if the step isn’t allowed.',
      'Don’t write a `setStatus`. With one, any code could skip the rules.',
    ],
    example: `enum ParcelStatus { PACKED, SENT, DELIVERED }

@Entity
class Parcel {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Enumerated(EnumType.STRING)
  private ParcelStatus status = ParcelStatus.PACKED;

  void send() {
    if (status != ParcelStatus.PACKED) {
      throw new IllegalStateException("This parcel is already " + status);
    }
    status = ParcelStatus.SENT;
  }

  public ParcelStatus getStatus() { return status; }
}`,
    visual: travel(['PACKED', 'SENT', 'DELIVERED'],
      [[7, 8], 0, 'parcel 1', 'A new parcel starts as `PACKED`, and that word is what the table holds.'],
      [[10, 11], 0, 'send()', 'Is it still `PACKED`? Yes, so the step is allowed.'],
      [14, 1, 'parcel 1', 'It moves on to `SENT`.', { tone: 'good' }],
      [[10, 11], 1, 'send()', 'Somebody presses the button again. Now it isn’t `PACKED` any more.'],
      [12, 1, 'This parcel is already SENT', 'The method throws, and the parcel stays where it is.', { tone: 'bad' }],
    ),
    task: 'Give `Ticket` a `status` of the type `TicketStatus`, stored as a word. It starts as `BOOKED`. Write `board()` and `cancel()`: both are allowed only for a `BOOKED` ticket, and throw an `IllegalStateException` otherwise.',
    starter: `enum TicketStatus { BOOKED, BOARDED, CANCELLED }

@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  void board() {

  }

  void cancel() {

  }

  public Long getId() { return id; }
  public TicketStatus getStatus() { return null; }
}
`,
    solution: `enum TicketStatus { BOOKED, BOARDED, CANCELLED }

@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Enumerated(EnumType.STRING)
  private TicketStatus status = TicketStatus.BOOKED;

  void board() {
    mustBeBooked();
    status = TicketStatus.BOARDED;
  }

  void cancel() {
    mustBeBooked();
    status = TicketStatus.CANCELLED;
  }

  private void mustBeBooked() {
    if (status != TicketStatus.BOOKED) {
      throw new IllegalStateException("This ticket is already " + status);
    }
  }

  public Long getId() { return id; }
  public TicketStatus getStatus() { return status; }
}
`,
    given: [file('Gate.java', `interface TicketRepository extends JpaRepository<Ticket, Long> {}

@RestController
@RequestMapping("/tickets")
class Gate {
  private final TicketRepository tickets;

  Gate(TicketRepository tickets) {
    this.tickets = tickets;
  }

  @PostMapping
  Ticket sell() {
    return tickets.save(new Ticket());
  }

  @GetMapping("/{id}")
  Ticket one(@PathVariable Long id) {
    return tickets.findById(id).orElseThrow();
  }

  @PostMapping("/{id}/board")
  Ticket board(@PathVariable Long id) {
    Ticket ticket = one(id);
    ticket.board();
    return tickets.save(ticket);
  }

  @PostMapping("/{id}/cancel")
  Ticket cancel(@PathVariable Long id) {
    Ticket ticket = one(id);
    ticket.cancel();
    return tickets.save(ticket);
  }
}
`), conflicts('IllegalStateException')],
    tests: [
      asks('A new ticket is BOOKED', ['POST /tickets', { body: { id: 1, status: 'BOOKED' } }]),
      asks('Boarding works once', ['POST /tickets', {}], ['POST /tickets/1/board', { has: { status: 'BOARDED' } }], ['POST /tickets/1/board', { status: 409 }]),
      asks('A cancelled ticket can’t board', ['POST /tickets', {}], ['POST /tickets/1/cancel', { has: { status: 'CANCELLED' } }], ['POST /tickets/1/board', { status: 409 }], ['GET /tickets/1', { has: { status: 'CANCELLED' } }]),
      asks('Whoever is on board can’t cancel', ['POST /tickets', {}], ['POST /tickets/1/board', {}], ['POST /tickets/1/cancel', { status: 409 }]),
    ],
    rules: [{ test: /EnumType\s*\.\s*STRING/, message: 'That works. Now add @Enumerated(EnumType.STRING), so that the table holds the word and not a number.' }],
    hints: ['The field: `@Enumerated(EnumType.STRING)` above `private TicketStatus status = TicketStatus.BOOKED;`. And `getStatus()` returns it.', 'In `board()`: `if (status != TicketStatus.BOOKED) { throw new IllegalStateException("This ticket is already " + status); }`, and only then change it.', '`cancel()` needs the same check. Put it in a small method, so that you write it once.'],
    takeaway: 'Put the rule next to the data it protects. Then there’s no way around it, whoever writes the next service.',
  },

  'spring-dirty': {
    mode: 'write',
    story: 'A new colleague deletes a line that says `save`, and everything still works. They delete another one, and yesterday’s delays are gone. What’s going on?',
    learn: [
      'Inside a `@Transactional` method, Spring keeps an eye on every entity it loaded for you.',
      'When the method ends, it compares them with how they were. What has changed is written to the table, **without** `save`.',
      'Outside a transaction nobody is watching. Then a change without `save` is simply lost.',
      '`save` is for new objects. For changes, use `@Transactional`, and change the object.',
    ],
    example: `@Entity
class Gate {
  @Id
  private Long id;
  private boolean open;
  void openUp() { open = true; }
}

interface GateRepository extends JpaRepository<Gate, Long> {
  List<Gate> findByOpenFalse();
}

@Service
class GateService {
  private final GateRepository gates;

  GateService(GateRepository gates) {
    this.gates = gates;
  }

  @Transactional
  void openAll() {
    for (Gate gate : gates.findByOpenFalse()) {
      gate.openUp();
    }
  }
}`,
    visual: film('table: gate', ['id', 'open'], [{ key: 1, id: 1, open: 'true' }, { key: 2, id: 2, open: 'false' }, { key: 3, id: 3, open: 'false' }])
      .step([20, 21], '`@Transactional` starts a transaction before the method runs.')
      .step(22, 'Two gates are closed. Spring loads them, and remembers how they were.', { off: [1] })
      .step(23, '`openUp()` changes the two objects in memory. The table doesn’t know yet.', { off: [1] })
      .step(25, 'The method ends. Spring compares, finds two changes, and writes them down.', { rows: [{ key: 1, id: 1, open: 'true' }, { key: 2, id: 2, open: 'true' }, { key: 3, id: 3, open: 'true' }], hot: ['open'] })
      .done(),
    task: 'Finish `addDelay`: every trip on the line gets the minutes added, and the method returns how many trips that were. Do it without calling `save`.',
    starter: `@Service
class DelayService {
  private final TripRepository trips;

  DelayService(TripRepository trips) {
    this.trips = trips;
  }

  int addDelay(String line, int minutes) {
    List<Trip> late = trips.findByLine(line);

    return late.size();
  }
}
`,
    solution: `@Service
class DelayService {
  private final TripRepository trips;

  DelayService(TripRepository trips) {
    this.trips = trips;
  }

  @Transactional
  int addDelay(String line, int minutes) {
    List<Trip> late = trips.findByLine(line);
    for (Trip trip : late) {
      trip.delay(minutes);
    }
    return late.size();
  }
}
`,
    given: [file('Trip.java', `@Entity
class Trip {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String line;
  private int delayMin;

  protected Trip() {}

  Trip(String line, int delayMin) {
    this.line = line;
    this.delayMin = delayMin;
  }

  void delay(int minutes) { delayMin = delayMin + minutes; }

  public String getLine() { return line; }
  public int getDelayMin() { return delayMin; }
}

interface TripRepository extends JpaRepository<Trip, Long> {
  List<Trip> findByLine(String line);
}
`), file('DelayController.java', `@RestController
class DelayController {
  private final DelayService delays;
  private final TripRepository trips;

  DelayController(DelayService delays, TripRepository trips) {
    this.delays = delays;
    this.trips = trips;
    trips.saveAll(List.of(new Trip("Valley", 0), new Trip("Coast", 3), new Trip("Valley", 5)));
  }

  @PostMapping("/delays")
  int add(@RequestParam String line, @RequestParam int minutes) {
    return delays.addDelay(line, minutes);
  }

  @GetMapping("/delays")
  List<Integer> all() {
    return trips.findAll(Sort.by("id")).stream().map(Trip::getDelayMin).toList();
  }
}
`)],
    tests: [
      asks('Two trips are on the valley line', ['POST /delays?line=Valley&minutes=10', { body: 2 }]),
      asks('Their delays are in the table', ['POST /delays?line=Valley&minutes=10', {}], ['GET /delays', { body: [10, 3, 15] }]),
      asks('Delays add up', ['POST /delays?line=Coast&minutes=2', { body: 1 }], ['POST /delays?line=Coast&minutes=4', { body: 1 }], ['GET /delays', { body: [0, 9, 5] }]),
      asks('A line without trips changes nothing', ['POST /delays?line=Moon&minutes=9', { body: 0 }], ['GET /delays', { body: [0, 3, 5] }]),
    ],
    rules: [{ test: /^(?![\s\S]*\.save)/, message: 'It works, but try it without save. Put @Transactional above the method, and let Spring write the changes.' }],
    hints: ['A loop does it: `for (Trip trip : late) { trip.delay(minutes); }`.', 'Is the number right, but the table unchanged? Then nobody was watching.', 'Put `@Transactional` above `addDelay`.'],
    takeaway: 'A changed object isn’t a changed row, until a transaction ends. If your change disappears, look for the missing `@Transactional`.',
  },

  'spring-version': {
    mode: 'write',
    story: 'One window seat is left. Ada and Bo press the button in the same second. Both see “it’s yours”, and on Friday they both stand in front of seat 12A.',
    learn: [
      'Both requests read the row while the seat was free. Both checked, both wrote, and the second one wiped out the first. Your `if` can’t see that.',
      'Give the entity a field `@Version private int version;`. Spring adds 1 with every change.',
      'When it writes, it also asks: is the version still the one I read? If not, somebody was faster, and it throws an `OptimisticLockingFailureException`.',
      'Turn that into a 409, and ask people to try again. By then they see that the seat is gone.',
    ],
    example: `@Entity
class Locker {
  @Id
  private Long id;
  private String owner;
  @Version
  private int version;

  void rent(String name) {
    if (owner != null) {
      throw new IllegalStateException("Already taken");
    }
    owner = name;
  }
}

@RestControllerAdvice
class LockerErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  String tooLate(OptimisticLockingFailureException e) {
    return "Somebody was faster. Please try again.";
  }
}`,
    visual: film('table: locker', ['id', 'owner', 'version'], [{ key: 1, id: 1, owner: null, version: 4 }])
      .step([9, 10], 'Ada’s request reads the row: free, version 4. A moment later Bo’s request reads the same.')
      .step([13, 7], 'Bo is faster. His change is written, and the version goes up to 5.', { rows: [{ key: 1, id: 1, owner: 'Bo', version: 5 }], hot: ['owner', 'version'] })
      .step([6, 7], 'Now Ada’s request wants to write: “change row 1, if it’s still version 4”.', { hot: ['version'] })
      .step([21, 22], 'It isn’t. Nothing is written, and Ada reads that somebody was faster.', { hot: ['owner'] })
      .done(),
    task: 'Protect `Seat` with a version. Then answer 409 with `{ "error": "Somebody was faster. Please try again." }` when two people want the same seat at once. Under Files there is a rival who is always faster.',
    starter: `@Entity
class Seat {
  @Id
  private String name;
  private String owner;

  protected Seat() {}

  Seat(String name) {
    this.name = name;
  }

  void take(String who) {
    if (owner != null) {
      throw new IllegalStateException("Seat " + name + " is taken");
    }
    owner = who;
  }

  public String getOwner() { return owner; }
}

@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> taken(IllegalStateException e) {
    return Map.of("error", e.getMessage());
  }

}
`,
    solution: `@Entity
class Seat {
  @Id
  private String name;
  private String owner;
  @Version
  private int version;

  protected Seat() {}

  Seat(String name) {
    this.name = name;
  }

  void take(String who) {
    if (owner != null) {
      throw new IllegalStateException("Seat " + name + " is taken");
    }
    owner = who;
  }

  public String getOwner() { return owner; }
}

@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> taken(IllegalStateException e) {
    return Map.of("error", e.getMessage());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> tooLate(OptimisticLockingFailureException e) {
    return Map.of("error", "Somebody was faster. Please try again.");
  }
}
`,
    given: [file('SeatService.java', `interface SeatRepository extends JpaRepository<Seat, String> {}

@Service
class SeatService {
  private final SeatRepository seats;
  private final Rival rival;

  SeatService(SeatRepository seats, Rival rival) {
    this.seats = seats;
    this.rival = rival;
  }

  @Transactional
  public void take(String name, String who, boolean crowded) {
    Seat seat = seats.findById(name).orElseThrow();
    if (crowded) {
      rival.take(name);
    }
    seat.take(who);
  }
}

/** Always wants the same seat as you, and is always a little faster. */
@Service
class Rival {
  private final SeatRepository seats;

  Rival(SeatRepository seats) {
    this.seats = seats;
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW) // a transaction of its own
  public void take(String name) {
    seats.findById(name).orElseThrow().take("Rival");
  }
}
`), file('SeatController.java', `@RestController
@RequestMapping("/seats/{name}")
class SeatController {
  private final SeatService service;
  private final SeatRepository seats;

  SeatController(SeatService service, SeatRepository seats) {
    this.service = service;
    this.seats = seats;
    seats.save(new Seat("12A"));
  }

  @PostMapping
  void take(@PathVariable String name, @RequestParam String who, @RequestParam(defaultValue = "false") boolean crowded) {
    service.take(name, who, crowded);
  }

  @GetMapping
  Map<String, Object> seat(@PathVariable String name) {
    return Map.of("owner", String.valueOf(seats.findById(name).orElseThrow().getOwner()));
  }
}
`)],
    tests: [
      asks('On a quiet day Ada gets the seat', ['POST /seats/12A?who=Ada', {}], ['GET /seats/12A', { body: { owner: 'Ada' } }]),
      asks('When somebody is faster, the answer is 409', ['POST /seats/12A?who=Ada&crowded=true', { status: 409, body: { error: 'Somebody was faster. Please try again.' } }]),
      asks('The seat still belongs to the faster one', ['POST /seats/12A?who=Ada&crowded=true', { status: 409 }], ['GET /seats/12A', { body: { owner: 'Rival' } }]),
      asks('Trying again shows that it’s taken', ['POST /seats/12A?who=Ada&crowded=true', { status: 409 }], ['POST /seats/12A?who=Ada', { status: 409, body: { error: 'Seat 12A is taken' } }]),
    ],
    hints: ['In `Seat`: `@Version` above `private int version;`. You never set it yourself.', 'Now the second one fails, but with status 500. `ApiErrors` needs one more method.', '`@ExceptionHandler @ResponseStatus(HttpStatus.CONFLICT) Map<String, String> tooLate(OptimisticLockingFailureException e)`, which returns `Map.of("error", "Somebody was faster. Please try again.")`.'],
    takeaway: 'This is called optimistic locking: hope for the best, and check at the end. It costs one column, and it’s the end of double bookings.',
  },
}

const before = BOOKED_OFFICE
const solution = {
  ...before,
  'Trip.java': before['Trip.java']
    .replace('  private int seats;\n', '  private int seats;\n  private int seatsLeft;\n  @Version\n  private int version;\n')
    .replace('    this.seats = seats;\n  }', `    this.seats = seats;
    this.seatsLeft = seats;
  }

  void take(int wanted) {
    if (wanted > seatsLeft) {
      throw new IllegalStateException("Only " + seatsLeft + " seats are left.");
    }
    seatsLeft = seatsLeft - wanted;
  }

  void giveBack(int returned) {
    seatsLeft = seatsLeft + returned;
  }`)
    .replace('  public int getSeats() { return seats; }\n', '  public int getSeats() { return seats; }\n  public int getSeatsLeft() { return seatsLeft; }\n'),
  'TripView.java': before['TripView.java'].replace('int seats) {', 'int seats, int seatsLeft) {').replace('trip.getSeats())', 'trip.getSeats(), trip.getSeatsLeft())'),
  'BookingStatus.java': 'enum BookingStatus { BOOKED, CANCELLED }\n',
  'MoveRequest.java': 'record MoveRequest(@NotNull Long tripId) {}\n',
  'Booking.java': before['Booking.java']
    .replace('  private int total;\n', '  private int total;\n  @Enumerated(EnumType.STRING)\n  private BookingStatus status = BookingStatus.BOOKED;\n')
    .replace('    this.total = total;\n  }', `    this.total = total;
  }

  void cancel() {
    mustBeBooked();
    trip.giveBack(seats);
    status = BookingStatus.CANCELLED;
  }

  void moveTo(Trip other) {
    mustBeBooked();
    trip.giveBack(seats);
    other.take(seats);
    trip = other;
  }

  private void mustBeBooked() {
    if (status != BookingStatus.BOOKED) {
      throw new IllegalStateException("This booking is cancelled.");
    }
  }`)
    .replace('  public int getTotal() { return total; }\n', '  public int getTotal() { return total; }\n  public BookingStatus getStatus() { return status; }\n'),
  'BookingView.java': before['BookingView.java'].replace('int seats, int total) {', 'int seats, int total, BookingStatus status) {').replace('booking.getTotal())', 'booking.getTotal(), booking.getStatus())'),
  'BookingService.java': before['BookingService.java']
    .replace('  Booking book(', '  @Transactional\n  Booking book(')
    .replace('    return bookings.save(new', '    trip.take(ages.size());\n    return bookings.save(new')
    .replace('  Booking find(', `  @Transactional
  Booking cancel(Long id) {
    Booking booking = find(id);
    booking.cancel();
    return booking;
  }

  @Transactional
  Booking move(Long id, Long tripId) {
    Booking booking = find(id);
    booking.moveTo(trips.find(tripId));
    return booking;
  }

  Booking find(`),
  'BookingController.java': before['BookingController.java'].replace(/\}\n$/, `
  @PostMapping("/bookings/{id}/cancel")
  BookingView cancel(@PathVariable Long id) {
    return BookingView.of(bookings.cancel(id));
  }

  @PostMapping("/bookings/{id}/move")
  BookingView move(@PathVariable Long id, @Valid @RequestBody MoveRequest sent) {
    return BookingView.of(bookings.move(id, sent.tripId()));
  }
}
`),
  'ApiErrors.java': before['ApiErrors.java'].replace('  @ExceptionHandler\n  @ResponseStatus(HttpStatus.BAD_REQUEST)\n  Problem wrong', `  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  Problem tooLate(OptimisticLockingFailureException e) {
    return new Problem("Somebody was faster. Please try again.", Map.of());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Problem wrong`),
}

const booking = (...ages) => ({ email: 'ada@example.com', travellers: ages.map((age, i) => ({ name: `Traveller ${i + 1}`, age })) })
const book = (trip, seats, status = 201) => [`POST /trips/${trip}/bookings`, { send: booking(...Array(seats).fill(30)), status }]
const left = (trip, n) => [`GET /trips/${trip}`, { that: r => (r.body?.seatsLeft === n ? null : `Trip ${trip} should have ${n} seats left, but it has ${r.body?.seatsLeft}`) }]
const small = seats => ['POST /trips', { send: { from: 'Calder', to: 'Lakeside', zones: 1, seats }, status: 201 }]
const refused = { status: 409, that: r => (r.body?.error ? null : 'The answer should be a Problem, with "error" and "fields"') }

const build = {
  before,
  intro: 'Right now you could sell 500 seats on a train with 80. In this build, seats become something you can run out of, even when two people click in the same second.',
  steps: [
    'A `Trip` remembers how many seats are left. It starts with all of them. Give it the methods `take(int seats)`, which throws an `IllegalStateException` if there aren’t enough, and `giveBack(int seats)`. `TripView` shows `seatsLeft` at the end.',
    'Booking takes the seats and saves the booking, both or neither. Too few seats left is a 409.',
    'A `Booking` has a status, `BOOKED` or `CANCELLED`, stored as a word. `BookingView` shows `status` at the end.',
    'Handle `POST /bookings/{id}/cancel`: the seats go back, and the answer is the changed booking. Cancelling twice is a 409.',
    'Handle `POST /bookings/{id}/move` with `{ "tripId": 2 }`: the seats go back to the old trip, and are taken from the new one. The price stays. If the new trip is too full, nothing at all changes.',
    'Two people can want the last seats at once. Give `Trip` a version, and answer 409 with `Somebody was faster. Please try again.`',
  ],
  adds: {
    'BookingStatus.java': solution['BookingStatus.java'],
    'MoveRequest.java': 'record MoveRequest(Long tripId) {}\n',
  },
  given: [{ ...file('Inspector.java', `// Only for the checks: counts your rows, and sends a rival who is always faster.
@RestController
class Inspector {
  private final TripRepository trips;
  private final BookingRepository bookings;
  private final Rival rival;

  Inspector(TripRepository trips, BookingRepository bookings, Rival rival) {
    this.trips = trips;
    this.bookings = bookings;
    this.rival = rival;
  }

  @GetMapping("/inspect")
  Map<String, Long> rows() {
    return Map.of("trips", trips.count(), "bookings", bookings.count());
  }

  @PostMapping("/rival")
  void rival(@RequestParam Long trip, @RequestParam int seats) {
    rival.waitFor(trip, seats);
  }
}

/** Looks like a discount. While your code works out a price, it buys seats. */
@Component
class Rival implements Discount {
  private final RivalPurchase purchase;
  private Long trip;
  private int seats;

  Rival(RivalPurchase purchase) {
    this.purchase = purchase;
  }

  void waitFor(Long trip, int seats) {
    this.trip = trip;
    this.seats = seats;
  }

  @Override
  public int off(int zones, int people, int total) {
    if (trip != null) {
      Long now = trip;
      trip = null;
      purchase.buy(now, seats);
    }
    return 0;
  }
}

@Component
class RivalPurchase {
  private final TripRepository trips;

  RivalPurchase(TripRepository trips) {
    this.trips = trips;
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void buy(Long trip, int seats) {
    trips.findById(trip).orElseThrow().take(seats);
  }
}
`), forChecks: true }],
  solution,
  checks: [
    ...works(
      asks('A new trip has all its seats left', ['POST /trips', { send: { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }, status: 201, body: { id: 4, from: 'Calder', to: 'Lakeside', zones: 1, seats: 60, seatsLeft: 60 } }]),
      asks('A booking takes seats', ['POST /trips/1/bookings', { send: booking(40, 10), status: 201, body: { id: 1, tripId: 1, email: 'ada@example.com', seats: 2, total: 15, status: 'BOOKED' } }], left(1, 118)),
      asks('Too few seats left is a 409', small(3), book(4, 2), [`POST /trips/4/bookings`, { send: booking(30, 30), ...refused }], left(4, 1)),
      asks('Cancelling gives the seats back', book(1, 3), ['POST /bookings/1/cancel', { has: { id: 1, status: 'CANCELLED' } }], left(1, 120)),
      asks('Moving takes the seats along', book(1, 3), ['POST /bookings/1/move', { send: { tripId: 2 }, has: { id: 1, tripId: 2 } }], left(1, 120), left(2, 77), ['GET /trips/2/bookings', { has: [{ id: 1 }] }]),
    ),
    ...careful(
      asks('The very last seats can be sold', small(2), book(4, 2), left(4, 0), book(4, 1, 409)),
      asks('A refused booking isn’t saved', small(1), book(4, 2, 409), ['GET /inspect', { has: { bookings: 0 } }]),
      asks('Cancelling twice gives the seats back only once', book(1, 3), ['POST /bookings/1/cancel', {}], ['POST /bookings/1/cancel', refused], left(1, 120)),
      asks('A move that fails changes nothing', small(1), book(1, 2), ['POST /bookings/1/move', { send: { tripId: 4 }, ...refused }], left(1, 118), left(4, 1), ['GET /bookings/1', { has: { tripId: 1, status: 'BOOKED' } }]),
      asks('A cancelled booking can’t move', book(1, 2), ['POST /bookings/1/cancel', {}], ['POST /bookings/1/move', { send: { tripId: 2 }, ...refused }], left(2, 80)),
      asks('Two people at once can’t both get the last seats', ['POST /rival?trip=2&seats=79', {}], ['POST /trips/2/bookings', { send: booking(30, 30), status: 409, has: { error: 'Somebody was faster. Please try again.' } }], left(2, 1), ['GET /inspect', { has: { bookings: 0 } }]),
      asks('Unknown bookings and trips are a 404', ['POST /bookings/99/cancel', { status: 404 }], book(1, 1), ['POST /bookings/1/move', { send: { tripId: 99 }, status: 404 }], ['POST /bookings/1/move', { send: {}, status: 400 }]),
    ),
    ...tidy(
      ['The trip guards its own seats', (code, files) => !/eatsLeft/.test(files['BookingService.java'] ?? ''), 'Counting seats belongs in `Trip.take` and `Trip.giveBack`. The service only calls them.'],
      ['Nobody can go around the rules', code => !/void set(Status|SeatsLeft|Trip)\b/.test(code), 'Methods such as `setStatus` let any code skip your checks. Use `cancel()` instead.'],
      ['The status is stored as a word', (code, files) => /EnumType\s*\.\s*STRING/.test(files['Booking.java'] ?? ''), 'Add `@Enumerated(EnumType.STRING)` above the status.'],
    ),
  ],
  hints: ['Begin with `Trip`: `seatsLeft`, `take` and `giveBack`. Then `book` needs only one more line, and `@Transactional` above it.', 'Let `Booking` have `cancel()` and `moveTo(Trip other)`. It knows its trip and its seats, so it can give them back itself.', 'In the service, the changes save themselves: `@Transactional Booking cancel(Long id) { Booking booking = find(id); booking.cancel(); return booking; }`.'],
  takeaway: 'Seats, money, stock: the hard part of selling is never the form. It’s staying right when something fails halfway, and when two people are equally fast.',
}

const test = {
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
  ],
}

export default { lessons: { ...lessons, ...more }, build, test }
