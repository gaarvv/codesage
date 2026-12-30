// Module 7: a real database. Its newer stops are in data.js, and at the end there's a small Git.
import { asks, gives, status } from '../../checks.js'
import { film, travel } from '../../film.js'
import { lessons as more } from './data.js'
import test from './data-test.js'
import { file, seed } from './parts.js'
import build from './twig/build.js'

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
    used: 'Whatever an app must not forget is an entity: users, orders, messages, bookings. When you join a team, look at the entities first. They tell you what the whole thing is about.',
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
    used: 'A comment and its author, an invoice and its customer, a message and its chat: take any app on your phone, and you’ll find dozens of links like this one.',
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
    used: 'Search results, your bank statement, the feed that goes on when you scroll: all of them are pages, even if you can’t see any numbers.',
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
    used: 'In 2019, researchers found that a dating app sent the exact position of its users along with every profile. The app didn’t show it, but it was in the answer. A record like this one is what prevents it.',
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
      [[14, 15, 16, 17], 2, 'EmployeeView[id=7, name=Ada]', '`of` copies the two things that others may see. The salary stays behind.'],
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

export default { lessons: { ...lessons, ...more }, build, test }
