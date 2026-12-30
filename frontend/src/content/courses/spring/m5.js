// Module 5: a real database.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { film, travel } from '../../film.js'
import { file } from './parts.js'
import { STRICT_OFFICE } from './office.js'

const seed = (name, repo, field, lines) => file('Seed.java', `@Component
class Seed implements CommandLineRunner {
  private final ${repo} ${field};

  Seed(${repo} ${field}) {
    this.${field} = ${field};
  }

  public void run(String... args) {
${lines.map(l => `    ${field}.save(new ${name}(${l}));`).join('\n')}
  }
}
`)

const lessons = {
  'spring-entities': {
    mode: 'write',
    story: 'At four in the morning the server restarted. All stations were gone, as they only lived in the program’s memory. What should survive belongs in a database.',
    learn: [
      'A class marked `@Entity` is stored in a table: one row for each object, one column for each field.',
      '`@Id` marks the field that identifies a row. With `@GeneratedValue(strategy = GenerationType.IDENTITY)` the database picks the number.',
      'Spring fills your objects from rows, and for that it needs an empty constructor. Make it `protected`, so that nobody else uses it.',
      '`interface StationRepository extends JpaRepository<Station, Long> {}` is all you need to save and find them. Spring writes the class for you.',
    ],
    example: `@Entity
class Locker {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String owner;

  protected Locker() {}

  Locker(String owner) {
    this.owner = owner;
  }

  public Long getId() { return id; }
  public String getOwner() { return owner; }
}

interface LockerRepository extends JpaRepository<Locker, Long> {}`,
    visual: film('table: locker', ['id', 'owner'], [{ key: 1, id: 1, owner: 'Ada' }])
      .step([1, 2], 'The class `Locker` becomes a table with the same name. One row is in it already.')
      .step([5, 6], 'Its fields become the columns: `id` and `owner`.', { hot: ['id', 'owner'] })
      .step([10, 11], 'Somebody calls `lockers.save(new Locker("Bo"))`. The new object has no `id` yet.')
      .step([3, 4], 'The database adds a row, and picks the next number itself.', { rows: [{ key: 1, id: 1, owner: 'Ada' }, { key: 2, id: 2, owner: 'Bo' }] })
      .step([8, 18], '`findById(2)` reads the row again, and fills an empty `Locker` with it. Even after a restart.', { off: [1] })
      .done(),
    task: 'Turn `Station` into an entity with an `id` the database picks, and write `StationRepository`. The controller under Files uses both.',
    starter: `class Station {
  private Long id;
  private String name;
  private int platforms;

  Station(String name, int platforms) {
    this.name = name;
    this.platforms = platforms;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public int getPlatforms() { return platforms; }
}
`,
    solution: `@Entity
class Station {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  private int platforms;

  protected Station() {}

  Station(String name, int platforms) {
    this.name = name;
    this.platforms = platforms;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public int getPlatforms() { return platforms; }
}

interface StationRepository extends JpaRepository<Station, Long> {}
`,
    given: [file('StationController.java', `@RestController
@RequestMapping("/stations")
class StationController {
  private final StationRepository stations;

  StationController(StationRepository stations) {
    this.stations = stations;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  Station add(@RequestParam String name, @RequestParam int platforms) {
    return stations.save(new Station(name, platforms));
  }

  @GetMapping
  List<Station> all() {
    return stations.findAll();
  }

  @GetMapping("/{id}")
  Station one(@PathVariable Long id) {
    return stations.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`)],
    tests: [
      asks('A saved station gets an id', ['POST /stations?name=Calder&platforms=8', { status: 201, body: { id: 1, name: 'Calder', platforms: 8 } }]),
      asks('It can be read back from the table', ['POST /stations?name=Calder&platforms=8', { status: 201 }], ['POST /stations?name=Westry&platforms=3', { status: 201 }], ['GET /stations/2', { body: { id: 2, name: 'Westry', platforms: 3 } }], ['GET /stations', { that: r => (r.body.length === 2 ? null : 'There should be 2 stations in the table') }]),
      status('An id that isn’t there is a 404', 'GET /stations/9', 404),
    ],
    hints: ['Put `@Entity` above the class. Above `id` go `@Id` and `@GeneratedValue(strategy = GenerationType.IDENTITY)`.', 'Add the empty constructor: `protected Station() {}`.', 'Below the class: `interface StationRepository extends JpaRepository<Station, Long> {}`. The second type is the type of the id.'],
    takeaway: 'An entity is a class and not a record, as Spring has to create it empty and fill it in afterwards.',
  },

  'spring-relations': {
    mode: 'write',
    story: 'Two passengers called Ada. One of them lost a ticket. Writing the name on each ticket isn’t enough: a ticket has to point to one certain passenger.',
    learn: [
      'Many tickets belong to one passenger. So a ticket gets a field `Passenger passenger`, marked `@ManyToOne`.',
      'In the table that’s one column, `passenger_id`, with the number of the passenger’s row.',
      'The passenger must be saved first. A ticket can’t point to a row that isn’t there.',
      'Query methods can look through the link: `findByPassengerEmail(String email)` finds tickets by the email of their passenger.',
    ],
    example: `@Entity
class Shelf {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String label;
  protected Shelf() {}
  Shelf(String label) { this.label = label; }
  public String getLabel() { return label; }
}

@Entity
class Book {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String title;
  @ManyToOne
  private Shelf shelf;
  protected Book() {}
  Book(String title, Shelf shelf) { this.title = title; this.shelf = shelf; }
  public String getTitle() { return title; }
}

interface BookRepository extends JpaRepository<Book, Long> {
  List<Book> findByShelfLabel(String label);
}`,
    visual: film('table: book', ['id', 'title', 'shelf_id', 'shelf'], [
      { key: 1, id: 1, title: 'Dune', shelf_id: 7, shelf: '' }, { key: 2, id: 2, title: 'Emma', shelf_id: 4, shelf: '' }, { key: 3, id: 3, title: 'Solaris', shelf_id: 7, shelf: '' },
    ])
      .step([16, 17], 'The field `shelf` becomes the column `shelf_id`. It holds only a number.', { hot: ['shelf_id'] })
      .step([15, 17], 'Dune and Solaris both say 7. Many books, one shelf: that’s what `@ManyToOne` means.', { hot: ['shelf_id'], off: [2] })
      .step([5, 17], 'The label is written down once, in the row of the shelf.', { rows: [{ key: 1, id: 1, title: 'Dune', shelf_id: 7, shelf: 'Sci-fi' }, { key: 2, id: 2, title: 'Emma', shelf_id: 4, shelf: 'Classics' }, { key: 3, id: 3, title: 'Solaris', shelf_id: 7, shelf: 'Sci-fi' }], hot: ['shelf'] })
      .step(24, '`findByShelfLabel("Sci-fi")` follows the link from each book to its shelf, and compares the label.', { off: [2] })
      .done(),
    task: 'Give `Ticket` a link to its `Passenger`, and set it in the constructor. Then add a method to `TicketRepository` that finds tickets by the passenger’s email, and use it in `TicketService`.',
    starter: `@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String destination;

  protected Ticket() {}

  Ticket(String destination, Passenger passenger) {
    this.destination = destination;
  }

  public String getDestination() { return destination; }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {
}

@Service
class TicketService {
  private final TicketRepository tickets;

  TicketService(TicketRepository tickets) {
    this.tickets = tickets;
  }

  List<Ticket> of(String email) {
    return tickets.findAll();
  }
}
`,
    solution: `@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String destination;
  @ManyToOne
  private Passenger passenger;

  protected Ticket() {}

  Ticket(String destination, Passenger passenger) {
    this.destination = destination;
    this.passenger = passenger;
  }

  public String getDestination() { return destination; }
  public Passenger getPassenger() { return passenger; }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {
  List<Ticket> findByPassengerEmail(String email);
}

@Service
class TicketService {
  private final TicketRepository tickets;

  TicketService(TicketRepository tickets) {
    this.tickets = tickets;
  }

  List<Ticket> of(String email) {
    return tickets.findByPassengerEmail(email);
  }
}
`,
    given: [
      file('Passenger.java', `@Entity
class Passenger {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  private String email;

  protected Passenger() {}

  Passenger(String name, String email) {
    this.name = name;
    this.email = email;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public String getEmail() { return email; }
}

interface PassengerRepository extends JpaRepository<Passenger, Long> {}
`),
      file('Desk.java', `@Component
class Seed implements CommandLineRunner {
  private final PassengerRepository passengers;
  private final TicketRepository tickets;

  Seed(PassengerRepository passengers, TicketRepository tickets) {
    this.passengers = passengers;
    this.tickets = tickets;
  }

  public void run(String... args) {
    Passenger one = passengers.save(new Passenger("Ada", "ada@calder.example"));
    Passenger other = passengers.save(new Passenger("Ada", "ada@westry.example"));
    tickets.save(new Ticket("Calder", one));
    tickets.save(new Ticket("Westry", other));
    tickets.save(new Ticket("Lakeside", one));
  }
}

@RestController
class Desk {
  private final TicketService tickets;

  Desk(TicketService tickets) {
    this.tickets = tickets;
  }

  @GetMapping("/tickets")
  List<String> tickets(@RequestParam String email) {
    return tickets.of(email).stream().map(Ticket::getDestination).sorted().toList();
  }
}
`),
    ],
    tests: [
      gives('The first Ada has two tickets', 'GET /tickets?email=ada@calder.example', ['Calder', 'Lakeside']),
      gives('The other Ada has one', 'GET /tickets?email=ada@westry.example', ['Westry']),
      gives('Nobody else has any', 'GET /tickets?email=bo@calder.example', []),
    ],
    hints: ['Add a field to `Ticket`: `@ManyToOne` above `private Passenger passenger;`. In the constructor: `this.passenger = passenger;`.', 'The method’s name does the work: `List<Ticket> findByPassengerEmail(String email);`.', 'In the service: `return tickets.findByPassengerEmail(email);`.'],
    takeaway: 'Put the link on the side of the “many”. A ticket knows its passenger, and the passenger’s tickets are found with a query.',
  },

  'spring-pages': {
    mode: 'write',
    story: 'The list of past trips has 80,000 rows by now. The app asks for it, waits half a minute, and shows the first ten.',
    learn: [
      '`PageRequest.of(0, 20)` asks for the first 20 rows, `PageRequest.of(1, 20)` for the next 20. Pages count from 0.',
      'Always say in which order: `PageRequest.of(0, 20, Sort.by("name"))`. Without one, rows can turn up twice or never. `Sort.by("price").descending()` turns it around.',
      '`findAll(pageRequest)` gives back a `Page`. It holds the rows in `getContent()`, and knows `getTotalElements()` and `getTotalPages()`.',
      'Put a limit on the size. Otherwise somebody asks for a page of a million.',
    ],
    example: `@Entity
class Song {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String title;
  public String getTitle() { return title; }
}

interface SongRepository extends JpaRepository<Song, Long> {}

record SongPage(List<Song> songs, int page, int pages, long total) {}

@Service
class SongService {
  private final SongRepository songs;

  SongService(SongRepository songs) {
    this.songs = songs;
  }

  SongPage page(int page, int size) {
    PageRequest wanted = PageRequest.of(page, Math.min(size, 100), Sort.by("title"));
    Page<Song> found = songs.findAll(wanted);
    return new SongPage(found.getContent(), page, found.getTotalPages(), found.getTotalElements());
  }
}`,
    visual: film('table: song', ['id', 'title'], [
      { key: 1, id: 1, title: 'Rain' }, { key: 2, id: 2, title: 'Delta' }, { key: 3, id: 3, title: 'Night train' }, { key: 4, id: 4, title: 'Amber' }, { key: 5, id: 5, title: 'Ferry' },
    ])
      .step(20, 'Somebody asks for `page(1, 2)`: page 1, with 2 songs on it.')
      .step(21, 'First the order: by title.', { rows: [{ key: 4, id: 4, title: 'Amber' }, { key: 2, id: 2, title: 'Delta' }, { key: 5, id: 5, title: 'Ferry' }, { key: 3, id: 3, title: 'Night train' }, { key: 1, id: 1, title: 'Rain' }], hot: ['title'] })
      .step([21, 22], 'Page 0 would be the first two rows. Page 1 skips those, and takes the next two.', { off: [4, 2, 1] })
      .step(23, 'Only two rows are sent. The database counts the rest: 5 songs, so 3 pages.', { rows: [{ key: 5, id: 5, title: 'Ferry' }, { key: 3, id: 3, title: 'Night train' }] })
      .done(),
    task: 'Answer `GET /trips?page=0&size=2` with a `TripPage`, newest trip first, which is the highest `id`. Without parameters it’s page 0 with 10 trips. A page never has more than 50.',
    starter: `record TripPage(List<Trip> trips, int page, int pages, long total) {}

@RestController
class TripController {
  private final TripRepository trips;

  TripController(TripRepository trips) {
    this.trips = trips;
  }

  @GetMapping("/trips")
  List<Trip> trips() {
    return trips.findAll();
  }
}
`,
    solution: `record TripPage(List<Trip> trips, int page, int pages, long total) {}

@RestController
class TripController {
  private final TripRepository trips;

  TripController(TripRepository trips) {
    this.trips = trips;
  }

  @GetMapping("/trips")
  TripPage trips(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
    PageRequest wanted = PageRequest.of(page, Math.min(size, 50), Sort.by("id").descending());
    Page<Trip> found = trips.findAll(wanted);
    return new TripPage(found.getContent(), page, found.getTotalPages(), found.getTotalElements());
  }
}
`,
    given: [file('Trip.java', `@Entity
class Trip {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String destination;

  protected Trip() {}

  Trip(String destination) {
    this.destination = destination;
  }

  public Long getId() { return id; }
  public String getDestination() { return destination; }
}

interface TripRepository extends JpaRepository<Trip, Long> {}

@Component
class Seed implements CommandLineRunner {
  private final TripRepository trips;

  Seed(TripRepository trips) {
    this.trips = trips;
  }

  public void run(String... args) {
    for (int i = 1; i <= 65; i++) {
      trips.save(new Trip("Stop " + i));
    }
  }
}
`)],
    tests: [
      gives('The first page has the two newest', 'GET /trips?page=0&size=2', { trips: [{ id: 65, destination: 'Stop 65' }, { id: 64, destination: 'Stop 64' }], page: 0, pages: 33, total: 65 }),
      asks('The next page goes on from there', ['GET /trips?page=1&size=2', { has: { trips: [{ id: 63 }, { id: 62 }], page: 1 } }]),
      asks('Without parameters you get 10', ['GET /trips', { that: r => (r.body?.trips?.length === 10 ? null : `There should be 10 trips on the page, but there are ${r.body?.trips?.length ?? 'none'}`) }]),
      asks('A page never has more than 50', ['GET /trips?size=1000', { that: r => (r.body?.trips?.length === 50 ? null : `There should be 50 trips on the page, but there are ${r.body?.trips?.length ?? 'none'}`) }]),
      asks('A page after the last one is empty', ['GET /trips?page=99&size=10', { has: { trips: [], total: 65 } }]),
    ],
    hints: ['Two parameters with a default: `@RequestParam(defaultValue = "0") int page` and `@RequestParam(defaultValue = "10") int size`.', 'The request: `PageRequest.of(page, Math.min(size, 50), Sort.by("id").descending())`.', '`Page<Trip> found = trips.findAll(wanted);` and then `new TripPage(found.getContent(), page, found.getTotalPages(), found.getTotalElements())`.'],
    takeaway: 'Every list that can grow needs pages. It’s easy to add on day one, and hard once people rely on getting everything.',
  },

  'spring-dto': {
    mode: 'write',
    story: 'Somebody opened the browser’s tools and found every customer’s phone number in the answer. Nobody had asked for it. It was just there.',
    learn: [
      'If a controller returns an entity, **every** getter ends up in the JSON. Add a field next year, and it’s out in the open too.',
      'So make a small record with only what others may see. Such a record is often called a **DTO** or a **view**.',
      'A static method keeps the copying in one place: `static CustomerView of(Customer c)`. Then `list.stream().map(CustomerView::of).toList()` does a whole list.',
      'It also lets you rename a column without breaking the apps that use your API.',
    ],
    example: `@Entity
class Employee {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  private int salary;
  public Long getId() { return id; }
  public String getName() { return name; }
  public int getSalary() { return salary; }
}

interface EmployeeRepository extends JpaRepository<Employee, Long> {}

record EmployeeView(Long id, String name) {
  static EmployeeView of(Employee e) {
    return new EmployeeView(e.getId(), e.getName());
  }
}

@RestController
class EmployeeController {
  private final EmployeeRepository employees;

  EmployeeController(EmployeeRepository employees) {
    this.employees = employees;
  }

  @GetMapping("/employees")
  List<EmployeeView> all() {
    return employees.findAll().stream().map(EmployeeView::of).toList();
  }
}`,
    visual: travel(['table', 'Employee', 'EmployeeView', 'browser'],
      [30, 0, '7 | Ada | 4200', 'The row in the table has everything, the salary too.'],
      [[5, 6], 1, 'Employee(7, Ada, 4200)', 'So does the entity. Inside your app that’s fine.'],
      [[14, 17], 2, 'EmployeeView[id=7, name=Ada]', '`of` copies the two things that others may see. The salary stays behind.'],
      [[29, 30], 3, '[{ "id": 7, "name": "Ada" }]', 'What isn’t in the record can’t get out.', { tone: 'good' }],
    ),
    task: 'Write a record `CustomerView` with `id`, `name` and `city`. Both addresses must answer with it, and no longer with the whole customer.',
    starter: `@RestController
@RequestMapping("/customers")
class CustomerController {
  private final CustomerRepository customers;

  CustomerController(CustomerRepository customers) {
    this.customers = customers;
  }

  @GetMapping
  List<Customer> all() {
    return customers.findAll();
  }

  @GetMapping("/{id}")
  Customer one(@PathVariable Long id) {
    return customers.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`,
    solution: `record CustomerView(Long id, String name, String city) {
  static CustomerView of(Customer customer) {
    return new CustomerView(customer.getId(), customer.getName(), customer.getCity());
  }
}

@RestController
@RequestMapping("/customers")
class CustomerController {
  private final CustomerRepository customers;

  CustomerController(CustomerRepository customers) {
    this.customers = customers;
  }

  @GetMapping
  List<CustomerView> all() {
    return customers.findAll().stream().map(CustomerView::of).toList();
  }

  @GetMapping("/{id}")
  CustomerView one(@PathVariable Long id) {
    return customers.findById(id)
        .map(CustomerView::of)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`,
    given: [file('Customer.java', `@Entity
class Customer {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  private String city;
  private String phone;
  private String notes;

  protected Customer() {}

  Customer(String name, String city, String phone, String notes) {
    this.name = name;
    this.city = city;
    this.phone = phone;
    this.notes = notes;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public String getCity() { return city; }
  public String getPhone() { return phone; }
  public String getNotes() { return notes; }
}

interface CustomerRepository extends JpaRepository<Customer, Long> {}
`), seed('Customer', 'CustomerRepository', 'customers', ['"Ada", "Calder", "555 0142", "always late"', '"Bo", "Westry", "555 0187", "travels with a dog"'])],
    tests: [
      gives('The list shows three fields', 'GET /customers', [{ id: 1, name: 'Ada', city: 'Calder' }, { id: 2, name: 'Bo', city: 'Westry' }]),
      gives('So does a single customer', 'GET /customers/2', { id: 2, name: 'Bo', city: 'Westry' }),
      status('An unknown customer is still a 404', 'GET /customers/9', 404),
    ],
    hints: ['The record: `record CustomerView(Long id, String name, String city)`, with a method `static CustomerView of(Customer customer)` in its braces.', 'For the list: `customers.findAll().stream().map(CustomerView::of).toList()`.', 'An `Optional` can be mapped too: `customers.findById(id).map(CustomerView::of).orElseThrow( … )`.'],
    takeaway: 'Entities are for your database, views are for the world. Keep them apart, and both can change in peace.',
  },
}

const before = STRICT_OFFICE
const solution = {
  'Quote.java': before['Quote.java'],
  'Trip.java': `@Entity
class Trip {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String origin;
  private String destination;
  private int zones;
  private int seats;

  protected Trip() {}

  Trip(String origin, String destination, int zones, int seats) {
    this.origin = origin;
    this.destination = destination;
    this.zones = zones;
    this.seats = seats;
  }

  public Long getId() { return id; }
  public String getOrigin() { return origin; }
  public String getDestination() { return destination; }
  public int getZones() { return zones; }
  public int getSeats() { return seats; }
}
`,
  'NewTrip.java': before['NewTrip.java'],
  'TripController.java': `@RestController
@RequestMapping("/trips")
class TripController {
  private final TripService trips;
  private final FareService fares;

  TripController(TripService trips, FareService fares) {
    this.trips = trips;
    this.fares = fares;
  }

  @GetMapping
  List<TripView> list(@RequestParam(required = false) String to,
                      @RequestParam(defaultValue = "0") int page,
                      @RequestParam(defaultValue = "20") int size) {
    return trips.list(to, page, size).stream().map(TripView::of).toList();
  }

  @GetMapping("/{id}")
  TripView one(@PathVariable Long id) {
    return TripView.of(trips.find(id));
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  TripView add(@Valid @RequestBody NewTrip sent) {
    return TripView.of(trips.add(sent));
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void cancel(@PathVariable Long id) {
    trips.cancel(id);
  }

  @GetMapping("/{id}/quote")
  Quote quote(@PathVariable Long id, @RequestParam List<Integer> ages) {
    return fares.quote(trips.find(id).getZones(), ages);
  }

  @PostMapping("/{id}/quote")
  Quote quote(@PathVariable Long id, @Valid @RequestBody QuoteRequest request) {
    List<Integer> ages = request.travellers().stream().map(Traveller::age).toList();
    return fares.quote(trips.find(id).getZones(), ages);
  }
}
`,
  'TripService.java': `@Service
class TripService {
  private static final int MOST_PER_PAGE = 50;

  private final TripRepository trips;
  private final BookingRepository bookings;

  TripService(TripRepository trips, BookingRepository bookings) {
    this.trips = trips;
    this.bookings = bookings;
  }

  /** One page of all trips, or only of those to one city. */
  List<Trip> list(String to, int page, int size) {
    PageRequest wanted = PageRequest.of(page, Math.min(size, MOST_PER_PAGE), Sort.by("id"));
    if (to == null) {
      return trips.findAll(wanted).getContent();
    }
    return trips.findByDestinationIgnoreCase(to, wanted).getContent();
  }

  Trip find(Long id) {
    return trips.findById(id).orElseThrow(() -> new TripNotFoundException(id));
  }

  Trip add(NewTrip sent) {
    if (sent.from().equalsIgnoreCase(sent.to())) {
      throw new IllegalArgumentException("A trip has to go somewhere else.");
    }
    return trips.save(new Trip(sent.from(), sent.to(), sent.zones(), sent.seats()));
  }

  void cancel(Long id) {
    Trip trip = find(id);
    if (bookings.existsByTripId(id)) {
      throw new IllegalStateException("People have booked this trip.");
    }
    trips.delete(trip);
  }
}
`,
  'FareService.java': before['FareService.java'],
  'Discount.java': before['Discount.java'],
  'GroupDiscount.java': before['GroupDiscount.java'],
  'LongTripDiscount.java': before['LongTripDiscount.java'],
  'application.properties': before['application.properties'],
  'Traveller.java': before['Traveller.java'],
  'QuoteRequest.java': before['QuoteRequest.java'],
  'TripNotFoundException.java': before['TripNotFoundException.java'].replace('int id', 'Long id'),
  'Problem.java': before['Problem.java'],
  'ApiErrors.java': before['ApiErrors.java']
    .replace('  @ExceptionHandler\n  @ResponseStatus(HttpStatus.NOT_FOUND)\n  Problem missing(TripNotFoundException e)', '  @ExceptionHandler({TripNotFoundException.class, BookingNotFoundException.class})\n  @ResponseStatus(HttpStatus.NOT_FOUND)\n  Problem missing(RuntimeException e)')
    .replace('  @ExceptionHandler\n  @ResponseStatus(HttpStatus.BAD_REQUEST)\n  Problem wrong', `  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  Problem notNow(IllegalStateException e) {
    return new Problem(e.getMessage(), Map.of());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Problem wrong`),
  'TripView.java': `/** What others see of a trip. */
record TripView(Long id, String from, String to, int zones, int seats) {

  static TripView of(Trip trip) {
    return new TripView(trip.getId(), trip.getOrigin(), trip.getDestination(), trip.getZones(), trip.getSeats());
  }
}
`,
  'TripRepository.java': `interface TripRepository extends JpaRepository<Trip, Long> {
  Page<Trip> findByDestinationIgnoreCase(String destination, Pageable page);
}
`,
  'SeedTrips.java': `/** Adds a few trips when the table is still empty. */
@Component
class SeedTrips implements CommandLineRunner {
  private final TripRepository trips;

  SeedTrips(TripRepository trips) {
    this.trips = trips;
  }

  public void run(String... args) {
    if (trips.count() > 0) {
      return;
    }
    trips.save(new Trip("Northam", "Calder", 2, 120));
    trips.save(new Trip("Calder", "Westry", 3, 80));
    trips.save(new Trip("Westry", "Calder", 3, 200));
  }
}
`,
  'Booking.java': `@Entity
class Booking {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @ManyToOne(optional = false)
  private Trip trip;
  private String email;
  private int seats;
  private int total;

  protected Booking() {}

  Booking(Trip trip, String email, int seats, int total) {
    this.trip = trip;
    this.email = email;
    this.seats = seats;
    this.total = total;
  }

  public Long getId() { return id; }
  public Trip getTrip() { return trip; }
  public String getEmail() { return email; }
  public int getSeats() { return seats; }
  public int getTotal() { return total; }
}
`,
  'NewBooking.java': `record NewBooking(
    @NotBlank @Email String email,
    @NotEmpty @Size(max = 10) List<@Valid Traveller> travellers) {}
`,
  'BookingView.java': `/** What others see of a booking. */
record BookingView(Long id, Long tripId, String email, int seats, int total) {

  static BookingView of(Booking booking) {
    return new BookingView(booking.getId(), booking.getTrip().getId(), booking.getEmail(), booking.getSeats(), booking.getTotal());
  }
}
`,
  'BookingRepository.java': `interface BookingRepository extends JpaRepository<Booking, Long> {
  List<Booking> findByTripIdOrderById(Long tripId);
  boolean existsByTripId(Long tripId);
}
`,
  'BookingNotFoundException.java': `class BookingNotFoundException extends RuntimeException {
  BookingNotFoundException(Long id) {
    super("No booking with number " + id);
  }
}
`,
  'BookingService.java': `@Service
class BookingService {
  private final BookingRepository bookings;
  private final TripService trips;
  private final FareService fares;

  BookingService(BookingRepository bookings, TripService trips, FareService fares) {
    this.bookings = bookings;
    this.trips = trips;
    this.fares = fares;
  }

  Booking book(Long tripId, NewBooking sent) {
    Trip trip = trips.find(tripId);
    List<Integer> ages = sent.travellers().stream().map(Traveller::age).toList();
    int total = fares.quote(trip.getZones(), ages).total();
    return bookings.save(new Booking(trip, sent.email(), ages.size(), total));
  }

  Booking find(Long id) {
    return bookings.findById(id).orElseThrow(() -> new BookingNotFoundException(id));
  }

  List<Booking> ofTrip(Long tripId) {
    return bookings.findByTripIdOrderById(trips.find(tripId).getId());
  }
}
`,
  'BookingController.java': `@RestController
class BookingController {
  private final BookingService bookings;

  BookingController(BookingService bookings) {
    this.bookings = bookings;
  }

  @PostMapping("/trips/{id}/bookings")
  @ResponseStatus(HttpStatus.CREATED)
  BookingView book(@PathVariable Long id, @Valid @RequestBody NewBooking sent) {
    return BookingView.of(bookings.book(id, sent));
  }

  @GetMapping("/trips/{id}/bookings")
  List<BookingView> ofTrip(@PathVariable Long id) {
    return bookings.ofTrip(id).stream().map(BookingView::of).toList();
  }

  @GetMapping("/bookings/{id}")
  BookingView one(@PathVariable Long id) {
    return BookingView.of(bookings.find(id));
  }
}
`,
}

const booking = (...ages) => ({ email: 'ada@example.com', travellers: ages.map((age, i) => ({ name: `Traveller ${i + 1}`, age })) })
const TRIP = { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }
const book = (ages, status = 201) => ['POST /trips/1/bookings', { send: booking(...ages), status }]

const build = {
  before,
  intro: 'Every restart wipes the timetable. This build moves the trips into a real database, and adds what the whole thing is for: bookings.',
  steps: [
    'Turn `Trip` into an entity with a `Long id`. `from` and `to` are words SQL keeps for itself, so call the fields `origin` and `destination`. `SeedTrips.java` shows the constructor it needs.',
    'Outside, nothing changes: people still get `from` and `to`. `TripView` takes care of that. Let the controller answer with views only.',
    'Write `TripRepository`, and use it in `TripService` in place of the map. `GET /trips` answers in pages: `?page=0&size=20`, at most 50 on a page, ordered by id.',
    'Write the entity `Booking`: it belongs to one trip, and has an `email`, a number of `seats` and a `total`.',
    'Handle `POST /trips/{id}/bookings` with `{ "email": "…", "travellers": [ … ] }`. The total comes from your `FareService`. Answer 201 with a `BookingView`.',
    'Answer `GET /trips/{id}/bookings` with a trip’s bookings, and `GET /bookings/{id}` with one. Unknown numbers are a 404.',
    'A trip with bookings can’t be cancelled any more. Throw an `IllegalStateException`, and let `ApiErrors` answer 409.',
  ],
  adds: {
    'TripView.java': '/** What others see of a trip. */\nrecord TripView(Long id, String from, String to, int zones, int seats) {\n\n}\n',
    'TripRepository.java': '',
    'SeedTrips.java': solution['SeedTrips.java'],
    'Booking.java': '',
    'NewBooking.java': 'record NewBooking(String email, List<Traveller> travellers) {}\n',
    'BookingView.java': '/** What others see of a booking. */\nrecord BookingView(Long id, Long tripId, String email, int seats, int total) {\n\n}\n',
    'BookingRepository.java': '',
    'BookingNotFoundException.java': '',
    'BookingService.java': '@Service\nclass BookingService {\n\n}\n',
    'BookingController.java': '@RestController\nclass BookingController {\n\n}\n',
  },
  given: [{ ...file('Inspector.java', `// Only for the checks: counts what is really in your tables.
@RestController
class Inspector {
  private final TripRepository trips;
  private final BookingRepository bookings;

  Inspector(TripRepository trips, BookingRepository bookings) {
    this.trips = trips;
    this.bookings = bookings;
  }

  @GetMapping("/inspect")
  Map<String, Long> rows() {
    return Map.of("trips", trips.count(), "bookings", bookings.count());
  }
}
`), forChecks: true }],
  solution,
  checks: [
    ...works(
      asks('Trips still look the same from outside', ['GET /trips/2', { body: { id: 2, from: 'Calder', to: 'Westry', zones: 3, seats: 80 } }], ['GET /trips?to=calder', { has: [{ id: 1 }, { id: 3 }] }]),
      asks('A new trip is a row in the table', ['POST /trips', { send: TRIP, status: 201, body: { id: 4, ...TRIP } }], ['GET /inspect', { has: { trips: 4 } }]),
      asks('Trips come in pages', ['GET /trips?page=0&size=2', { has: [{ id: 1 }, { id: 2 }] }], ['GET /trips?page=1&size=2', { has: [{ id: 3 }] }]),
      asks('A booking is saved with its price', ['POST /trips/1/bookings', { send: booking(40, 10), status: 201, body: { id: 1, tripId: 1, email: 'ada@example.com', seats: 2, total: 15 } }], ['GET /inspect', { has: { bookings: 1 } }]),
      asks('It can be read back', book([40, 10]), ['GET /bookings/1', { has: { id: 1, tripId: 1, total: 15 } }]),
      asks('A trip lists its own bookings', book([40]), ['POST /trips/2/bookings', { send: booking(30), status: 201 }], book([50, 50]), ['GET /trips/1/bookings', { has: [{ id: 1, seats: 1 }, { id: 3, seats: 2 }] }]),
      asks('A trip without bookings can be cancelled', ['DELETE /trips/3', { status: 204 }], ['GET /inspect', { has: { trips: 2 } }]),
    ),
    ...careful(
      asks('A trip with bookings can’t be cancelled', book([40]), ['DELETE /trips/1', { status: 409, that: r => (r.body?.error ? null : 'The answer should be a Problem, with "error" and "fields"') }], ['GET /trips/1', {}]),
      asks('A booking needs a real email and somebody to travel', ['POST /trips/1/bookings', { send: { ...booking(30), email: 'ada' }, status: 400 }], ['POST /trips/1/bookings', { send: booking(), status: 400 }], ['POST /trips/1/bookings', { send: booking(130), status: 400 }], ['GET /inspect', { has: { bookings: 0 } }]),
      asks('Unknown trips and bookings are a 404', ['POST /trips/99/bookings', { send: booking(30), status: 404 }], ['GET /trips/99/bookings', { status: 404 }], ['GET /bookings/99', { status: 404, body: { error: 'No booking with number 99', fields: {} } }]),
      asks('A page below 0 is a 400', ['GET /trips?page=-1', { status: 400 }]),
      asks('A page never has more than 50 trips', ...Array.from({ length: 48 }, () => ['POST /trips', { send: TRIP, status: 201 }]), ['GET /trips?size=500', { that: r => (r.body.length === 50 ? null : `There should be 50 trips on the page, but there are ${r.body.length}`) }]),
      asks('The rules from before still hold', ['POST /trips', { send: { ...TRIP, zones: 0 }, status: 400 }], ['POST /trips', { send: { ...TRIP, to: 'Calder' }, status: 400 }], ['GET /trips/99', { status: 404, has: { error: 'No trip with number 99' } }], ['GET /trips/1/quote?ages=40,10', { has: { total: 15 } }]),
    ),
    ...tidy(
      ['Entities stay inside', (code, files) => !/\b(List<)?(Trip|Booking)>? \w+\(/.test((files['TripController.java'] ?? '') + (files['BookingController.java'] ?? '')), 'Let the controllers return `TripView` and `BookingView`, never `Trip` or `Booking`.'],
      ['Only services talk to the database', (code, files) => Object.entries(files).every(([name, text]) => !name.endsWith('Controller.java') || !/Repository/.test(text)), 'Controllers ask a service, and the service asks the repository.'],
      ['Nothing is kept in memory any more', (code, files) => !/new (TreeMap|HashMap|ArrayList)|nextId/.test(files['TripService.java'] ?? ''), 'The map and `nextId` in `TripService` have done their job. Remove them.'],
    ),
  ],
  hints: ['Go step by step, and get the trips working before you start on bookings. The entity looks like `Station` in the lesson, with two more fields.', 'The repositories: `Page<Trip> findByDestinationIgnoreCase(String destination, Pageable page);`, `List<Booking> findByTripIdOrderById(Long tripId);` and `boolean existsByTripId(Long tripId);`.', 'Booking is four lines in the service: find the trip, collect the ages, ask for `fares.quote(trip.getZones(), ages).total()`, and save `new Booking(trip, sent.email(), ages.size(), total)`.'],
  takeaway: 'Your server can now restart whenever it likes. It would also sell 500 seats on a train with 80, and shows everyone’s email to everyone. You’ll fix both.',
}

const HOTEL = `@Entity
class Hotel {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  private String city;
  private int stars;

  protected Hotel() {}

  Hotel(String name, String city, int stars) {
    this.name = name;
    this.city = city;
    this.stars = stars;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public String getCity() { return city; }
  public int getStars() { return stars; }
}
`
const test = {
  questions: [
    ask('What does `@Entity` say about a class?', ['Its objects are stored as rows in a table', 'It answers web requests', 'There’s only one object of it', 'Its fields can’t change'], 'One class is one table, and one object is one row.'),
    ask('Why does an entity need an empty constructor?', ['The object is created first, and filled from the row afterwards', 'Java demands it for every class', 'So that you can write `new Trip()`', 'To make the id start at 1'], 'Hibernate, which does the work behind Spring Data, builds an empty object and then sets the fields.'),
    ask('Who chooses the id here?', ['The database', 'Whoever calls the constructor', 'Spring, at random', 'Nobody, it stays `null`'], 'With `IDENTITY` the database counts up, and the object gets its number when it’s saved.', '@Id\n@GeneratedValue(strategy = GenerationType.IDENTITY)\nprivate Long id;'),
    ask('You write only this interface. What can you call?', ['`save`, `findById`, `findAll`, `delete` and more', 'Nothing until you write a class for it', 'Only `findAll`', 'Only methods that start with `get`'], 'Spring Data writes the class when the app starts.', 'interface TripRepository extends JpaRepository<Trip, Long> {}'),
    ask('What does `findByCityAndStarsGreaterThan(String city, int stars)` find?', ['Rows with that city and more stars than the number', 'Rows with that city or more stars', 'Rows with that city and at least that many stars', 'The city with the most stars'], 'The method’s name is the query. `GreaterThan` means more than, and `GreaterThanEqual` would include the number.'),
    ask('Many bookings belong to one trip. Where does the link go?', ['On `Booking`: `@ManyToOne private Trip trip;`', 'On `Trip`: `@ManyToOne private Booking booking;`', 'On both, as a number', 'In a third class'], 'Each booking has one trip, so the booking holds the link.'),
    ask('What’s in the column `trip_id` of the table `booking`?', ['The id of a row in the table `trip`', 'The name of the trip', 'The whole trip as JSON', 'The number of bookings'], 'It’s only a number that points to another row.'),
    ask('A table has 45 rows. You ask for `PageRequest.of(2, 20, Sort.by("id"))`. How many rows come back?', ['5', '20', '45', '2'], 'Pages count from 0. Pages 0 and 1 have 20 rows each, so 5 are left for page 2.'),
    ask('Why should a page always have a sort order?', ['Otherwise rows can appear on two pages, or on none', 'Otherwise the app doesn’t start', 'Because sorting makes it faster', 'So that the ids have no gaps'], 'Without an order, a database may return rows in a different order every time.'),
    ask('Your controller returns the entity `Customer`. Next month someone adds a field `passwordHash` with a getter. What happens?', ['It’s in every answer from then on', 'Spring leaves out passwords', 'The app doesn’t start', 'Nothing, new fields are ignored'], 'Every getter ends up in the JSON. That’s why you answer with a small record.'),
    ask('An app looks for a column called `from`, and the database refuses. Why?', ['`from` is a word that SQL uses itself', 'Column names must be long', 'Column names must be in capitals', '`from` is a word that Java uses itself'], 'Pick another name, such as `origin`.'),
  ],
  tasks: [
    { name: 'The bike shed', task: 'Write the entity `Bike` with an `id` the database picks, a `String model` and an `int gears`, with getters. Also write `BikeRepository`. The shed under Files shows how they’re used.', starter: '', solution: `@Entity
class Bike {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String model;
  private int gears;

  protected Bike() {}

  Bike(String model, int gears) {
    this.model = model;
    this.gears = gears;
  }

  public Long getId() { return id; }
  public String getModel() { return model; }
  public int getGears() { return gears; }
}

interface BikeRepository extends JpaRepository<Bike, Long> {}
`, given: [file('Shed.java', `@RestController
class Shed {
  private final BikeRepository bikes;

  Shed(BikeRepository bikes) {
    this.bikes = bikes;
  }

  @PostMapping("/bikes")
  Bike add(@RequestParam String model, @RequestParam int gears) {
    return bikes.save(new Bike(model, gears));
  }

  @GetMapping("/bikes")
  List<Bike> all() {
    return bikes.findAll();
  }
}
`)], tests: [gives('The shed starts empty', 'GET /bikes', []), asks('A bike gets a number', ['POST /bikes?model=Swift&gears=11', { body: { id: 1, model: 'Swift', gears: 11 } }]), asks('Two bikes are two rows', ['POST /bikes?model=Swift&gears=11', {}], ['POST /bikes?model=Plod&gears=1', {}], ['GET /bikes', { body: [{ id: 1, model: 'Swift', gears: 11 }, { id: 2, model: 'Plod', gears: 1 }] }])] },
    { name: 'Good hotels', task: 'Write `HotelRepository` with one method for this question, and answer `GET /hotels?city=Calder&stars=3`: the hotels in that city with at least that many stars, the best first.', starter: `@RestController
class HotelController {

}
`, solution: `interface HotelRepository extends JpaRepository<Hotel, Long> {
  List<Hotel> findByCityAndStarsGreaterThanEqualOrderByStarsDesc(String city, int stars);
}

@RestController
class HotelController {
  private final HotelRepository hotels;

  HotelController(HotelRepository hotels) {
    this.hotels = hotels;
  }

  @GetMapping("/hotels")
  List<Hotel> find(@RequestParam String city, @RequestParam int stars) {
    return hotels.findByCityAndStarsGreaterThanEqualOrderByStarsDesc(city, stars);
  }
}
`, given: [file('Hotel.java', HOTEL), seed('Hotel', 'HotelRepository', 'hotels', ['"Station Inn", "Calder", 2', '"The Signal", "Calder", 3', '"Grand Calder", "Calder", 5', '"Lake House", "Westry", 4'])], tests: [asks('Three stars or more in Calder', ['GET /hotels?city=Calder&stars=3', { has: [{ name: 'Grand Calder' }, { name: 'The Signal' }] }]), asks('Westry has one', ['GET /hotels?city=Westry&stars=1', { has: [{ name: 'Lake House' }] }]), gives('Nothing with five stars in Westry', 'GET /hotels?city=Westry&stars=5', [])] },
    { name: 'Reviews of a hotel', task: 'Write the entity `Review`, with an `id`, a `String text` and a link to its `Hotel`. Write `ReviewRepository` too, with a method that finds the reviews of one hotel by its id, oldest first. The files show how they’re used.', starter: '', solution: `@Entity
class Review {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String text;
  @ManyToOne
  private Hotel hotel;

  protected Review() {}

  Review(Hotel hotel, String text) {
    this.hotel = hotel;
    this.text = text;
  }

  public String getText() { return text; }
}

interface ReviewRepository extends JpaRepository<Review, Long> {
  List<Review> findByHotelIdOrderById(Long hotelId);
}
`, given: [file('Hotel.java', `${HOTEL}\ninterface HotelRepository extends JpaRepository<Hotel, Long> {}\n`), file('ReviewController.java', `@RestController
class ReviewController {
  private final HotelRepository hotels;
  private final ReviewRepository reviews;

  ReviewController(HotelRepository hotels, ReviewRepository reviews) {
    this.hotels = hotels;
    this.reviews = reviews;
    hotels.save(new Hotel("The Signal", "Calder", 3));
    hotels.save(new Hotel("Lake House", "Westry", 4));
  }

  @PostMapping("/hotels/{id}/reviews")
  void add(@PathVariable Long id, @RequestParam String text) {
    Hotel hotel = hotels.findById(id).orElseThrow();
    reviews.save(new Review(hotel, text));
  }

  @GetMapping("/hotels/{id}/reviews")
  List<String> all(@PathVariable Long id) {
    return reviews.findByHotelIdOrderById(id).stream().map(Review::getText).toList();
  }
}
`)], tests: [gives('No reviews yet', 'GET /hotels/1/reviews', []), asks('Reviews are found by their hotel', ['POST /hotels/1/reviews?text=Loud', {}], ['POST /hotels/2/reviews?text=Lovely', {}], ['POST /hotels/1/reviews?text=Cheap', {}], ['GET /hotels/1/reviews', { body: ['Loud', 'Cheap'] }], ['GET /hotels/2/reviews', { body: ['Lovely'] }])] },
    { name: 'Hide the salary', task: '`GET /staff` sends every employee’s salary. Answer with a record that has only `name` and `job`, ordered by name.', starter: `@RestController
class StaffController {
  private final EmployeeRepository employees;

  StaffController(EmployeeRepository employees) {
    this.employees = employees;
  }

  @GetMapping("/staff")
  List<Employee> staff() {
    return employees.findAll();
  }
}
`, solution: `record StaffView(String name, String job) {}

@RestController
class StaffController {
  private final EmployeeRepository employees;

  StaffController(EmployeeRepository employees) {
    this.employees = employees;
  }

  @GetMapping("/staff")
  List<StaffView> staff() {
    return employees.findAll(Sort.by("name")).stream().map(e -> new StaffView(e.getName(), e.getJob())).toList();
  }
}
`, given: [file('Employee.java', `@Entity
class Employee {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  private String job;
  private int salary;

  protected Employee() {}

  Employee(String name, String job, int salary) {
    this.name = name;
    this.job = job;
    this.salary = salary;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public String getJob() { return job; }
  public int getSalary() { return salary; }
}

interface EmployeeRepository extends JpaRepository<Employee, Long> {}
`), seed('Employee', 'EmployeeRepository', 'employees', ['"Tomas", "driver", 3900', '"Ines", "guide", 3100'])], tests: [gives('Only names and jobs, in order', 'GET /staff', [{ name: 'Ines', job: 'guide' }, { name: 'Tomas', job: 'driver' }]), asks('No salary, whoever looks', ['GET /staff', { that: r => (/salary|3900|3100/.test(JSON.stringify(r.body)) ? 'The salary is still in the answer' : null) }]), asks('No ids either', ['GET /staff', { that: r => (Array.isArray(r.body) && r.body.every(e => !('id' in e)) ? null : 'Only `name` and `job`, please') }])] },
  ],
}

export default { lessons, build, test }
