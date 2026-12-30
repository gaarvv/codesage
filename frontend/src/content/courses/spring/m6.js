// Module 8: keeping data right.
import { asks, gives } from '../../checks.js'
import { film, travel } from '../../film.js'
import { file } from './parts.js'
import { lessons as more } from './rules.js'
import test from './rules-test.js'
import build from './tulip/build.js'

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
    used: 'An order can’t be sent before it’s paid, and a payment can’t be given back twice. Shops, banks and hospitals draw such steps on a whiteboard first, and then write exactly this class.',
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
    used: 'Hibernate does this in nearly every Spring app, and it surprises people on both sides: some write a `save` that isn’t needed, and others wonder why a page that only shows something has changed the table.',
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
    used: 'Two people edit the same page of a wiki, the same customer or the same ticket. “Somebody has changed this in the meantime” is a version that didn’t fit. In HTTP, the same idea is called `ETag`.',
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

export default { lessons: { ...lessons, ...more }, build, test }
