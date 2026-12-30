// The test of module 7.
import { ask, asks, gives } from '../../checks.js'
import { file, seed } from './parts.js'

/** The database may be asked this often. */
const few = most => ({ queries }) => (queries > most ? `This asked the database ${queries} times, and once is enough. Look at what the log shows.` : null)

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
export default {
  questions: [
    ask('Why does an entity need an empty constructor?', ['The object is created first, and filled from the row afterwards', 'Java demands it for every class', 'So that you can write `new Trip()`', 'To make the id start at 1'], 'Hibernate, which does the work behind Spring Data, builds an empty object and then sets the fields.'),
    ask('Who chooses the id here?', ['The database', 'Whoever calls the constructor', 'Spring, at random', 'Nobody, it stays `null`'], 'With `IDENTITY` the database counts up, and the object gets its number when it’s saved.', '@Id\n@GeneratedValue(strategy = GenerationType.IDENTITY)\nprivate Long id;'),
    ask('You write only this interface. What can you call?', ['`save`, `findById`, `findAll`, `delete` and more', 'Nothing until you write a class for it', 'Only `findAll`', 'Only methods that start with `get`'], 'Spring Data writes the class when the app starts.', 'interface TripRepository extends JpaRepository<Trip, Long> {}'),
    ask('What does `findByCityAndStarsGreaterThan(String city, int stars)` find?', ['Rows with that city and more stars than the number', 'Rows with that city or more stars', 'Rows with that city and at least that many stars', 'The city with the most stars'], 'The method’s name is the query. `GreaterThan` means more than, and `GreaterThanEqual` would include the number.'),
    ask('Many bookings belong to one trip. Where does the link go?', ['On `Booking`: `@ManyToOne private Trip trip;`', 'On `Trip`: `@ManyToOne private Booking booking;`', 'On both, as a number', 'In a third class'], 'Each booking has one trip, so the booking holds the link.'),
    ask('A table has 45 rows. You ask for `PageRequest.of(2, 20, Sort.by("id"))`. How many rows come back?', ['5', '20', '45', '2'], 'Pages count from 0. Pages 0 and 1 have 20 rows each, so 5 are left for page 2.'),
    ask('Why should a page always have a sort order?', ['Otherwise rows can appear on two pages, or on none', 'Otherwise the app doesn’t start', 'Because sorting makes it faster', 'So that the ids have no gaps'], 'Without an order, a database may return rows in a different order every time.'),
    ask('Your controller returns the entity `Customer`. Next month someone adds a field `passwordHash` with a getter. What happens?', ['It’s in every answer from then on', 'Spring leaves out passwords', 'The app doesn’t start', 'Nothing, new fields are ignored'], 'Every getter ends up in the JSON. That’s why you answer with a small record.'),
    ask('An app looks for a column called `from`, and the database refuses. Why?', ['`from` is a word that SQL uses itself', 'Column names must be long', 'Column names must be in capitals', '`from` is a word that Java uses itself'], 'Pick another name, such as `origin`.'),
    ask('Why is `mappedBy` there?', ['It says which field on the other side holds the link', 'It names the table', 'It sorts the list', 'It makes a new column in `trip`'], 'The link is one column, `trip_id`, in the table of the bookings. The list only shows it from the other end.', '@OneToMany(mappedBy = "trip")\nprivate List<Booking> bookings;'),
    ask('A line is taken out of this list, and the order is saved. What happens to the line’s row?', ['It’s deleted', 'It stays, and still belongs to the order', 'It stays, but belongs to nobody', 'The database refuses'], 'That’s `orphanRemoval`. Without it, the row would stay and still point to the order, so the line would be back the next time you look.', '@OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)\nprivate List<Line> lines;'),
    ask('For which of these should you **not** use `cascade = CascadeType.ALL`?', ['From a book to its author', 'From an invoice to its lines', 'From a survey to its questions', 'From a recipe to its steps'], 'Whoever deletes one book would delete the author too. Cascade is for parts that can’t live without the whole.'),
    ask('This runs with 50 orders, and `customer` is lazy. How often is the database asked, if each order has another customer?', ['51 times', 'Once', 'Twice', '50 times'], 'Once for the orders, and once more for each customer. That’s N+1.', 'for (Order order : orders.findAll()) {\n  System.out.println(order.getCustomer().getName());\n}'),
    ask('What does `JOIN FETCH o.customer` do?', ['The customers come along in the same answer', 'It makes the link eager everywhere', 'It loads the customers in the background', 'It only counts the customers'], 'One question instead of N+1, and only here, where the customers are needed.'),
    ask('Without anything else, when does `@ManyToOne` fetch its link?', ['Always, even if nobody looks at it', 'Only when somebody looks at it', 'Never', 'Only inside a transaction'], 'That’s why you write `fetch = FetchType.LAZY` on every link.'),
    ask('You want to know how much each customer has spent, for a million orders. What’s best?', ['A `@Query` with `SUM` and `GROUP BY`', '`findAll()`, and add it up with a stream', 'One question for each customer', 'A list of all orders in each customer'], 'The database adds it up right next to the data, and only sends the results.'),
    ask('Why is the value a parameter, and not glued into the text?', ['Otherwise a visitor could write a part of your query', 'It’s shorter', 'Texts can’t be longer than one line', 'Otherwise the result isn’t sorted'], 'With `:name`, a value stays a value, whatever is in it. That’s how you prevent SQL injection.', '@Query("SELECT u FROM User u WHERE u.name = :name")\nList<User> named(String name);'),
    ask('`V3__add_phone.sql` has run in production, and there’s a mistake in it. What do you do?', ['Write a `V4` that puts it right', 'Correct `V3`, and start the app again', 'Delete `V3`', 'Change the table by hand'], 'Flyway knows the checksum of every script that has run, and refuses to start if one has changed.'),
    ask('Flyway walks past the file `V4_phone.sql`. Why?', ['There’s only one underscore after the number', 'The V has to be small', 'It needs the date in its name', '4 is too high'], 'It’s a V, the number, **two** underscores, and what the script does.'),
    ask('What does `spring.jpa.hibernate.ddl-auto=validate` do?', ['It checks at the start whether the entities fit the tables', 'It changes the tables so that they fit', 'It checks what users type', 'It deletes the tables at the end'], 'Hibernate doesn’t change anything, and the app doesn’t start if a column is missing.'),
    ask('This script works on an empty table, and fails on a full one. Why?', ['The rows that are there would have an empty `email`', 'A table can’t get new columns once it has rows', 'There’s no `;` missing, but a `,`', '60 characters are too few'], 'Add the column, fill it, and only then set it to `NOT NULL`. Or give it a `DEFAULT`.', 'ALTER TABLE guest ADD COLUMN email varchar(60) NOT NULL;'),
  ],
  tasks: [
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
    { name: 'How good are they?', task: 'Each hotel has reviews, with 1 to 5 stars. Answer `GET /ratings?atLeast=2`: the name of each hotel, how many reviews it has, and its average, for all hotels with at least that many reviews. The best comes first. Do it all with one `@Query`. Hint: what `WHERE` is for rows, `HAVING` is for groups, and it comes after `GROUP BY`.', starter: `record Rating(String hotel, long reviews, double average) {}

interface ReviewRepository extends JpaRepository<Review, Long> {

}

@RestController
class RatingController {

}
`, solution: `record Rating(String hotel, long reviews, double average) {}

interface ReviewRepository extends JpaRepository<Review, Long> {
  @Query("""
      SELECT r.hotel.name, COUNT(r), AVG(r.stars)
      FROM Review r
      GROUP BY r.hotel.name
      HAVING COUNT(r) >= :atLeast
      ORDER BY AVG(r.stars) DESC""")
  List<Rating> ratings(long atLeast);
}

@RestController
class RatingController {
  private final ReviewRepository reviews;

  RatingController(ReviewRepository reviews) {
    this.reviews = reviews;
  }

  @GetMapping("/ratings")
  List<Rating> ratings(@RequestParam long atLeast) {
    return reviews.ratings(atLeast);
  }
}
`, given: [file('Hotel.java', `${HOTEL}
interface HotelRepository extends JpaRepository<Hotel, Long> {}
`), file('Review.java', `@Entity
class Review {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @ManyToOne(fetch = FetchType.LAZY)
  private Hotel hotel;
  private int stars;

  protected Review() {}

  Review(Hotel hotel, int stars) {
    this.hotel = hotel;
    this.stars = stars;
  }
}

@Component
class Seed implements CommandLineRunner {
  private final HotelRepository hotels;
  private final ReviewRepository reviews;

  Seed(HotelRepository hotels, ReviewRepository reviews) {
    this.hotels = hotels;
    this.reviews = reviews;
  }

  public void run(String... args) {
    add("The Signal", 3, 4);
    add("Lake House", 5, 4, 5, 4);
    add("Grand Calder", 5);
  }

  private void add(String name, int... stars) {
    Hotel hotel = hotels.save(new Hotel(name, "Calder", 3));
    for (int n : stars) {
      reviews.save(new Review(hotel, n));
    }
  }
}
`)], tests: [gives('Hotels with two reviews or more', 'GET /ratings?atLeast=2', [{ hotel: 'Lake House', reviews: 4, average: 4.5 }, { hotel: 'The Signal', reviews: 2, average: 3.5 }]), gives('One review is enough', 'GET /ratings?atLeast=1', [{ hotel: 'Grand Calder', reviews: 1, average: 5 }, { hotel: 'Lake House', reviews: 4, average: 4.5 }, { hotel: 'The Signal', reviews: 2, average: 3.5 }]), asks('One question to the database', ['GET /ratings?atLeast=1', { that: few(1) }])] },
    { name: 'The packing list', task: 'A trip has a packing list. Write `Trip` with its `name` and its list of `Item`s, with the methods `pack(String thing)` and `leave(String thing)`. Items are saved with the trip, deleted with it, and gone from the table when they’re left at home. Nothing is packed twice.', starter: `@Entity
class Trip {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;

  protected Trip() {}

  Trip(String name) {
    this.name = name;
  }

  void pack(String thing) {

  }

  void leave(String thing) {

  }

  public Long getId() { return id; }

  public List<Item> getItems() {
    return List.of();
  }
}
`, solution: `@Entity
class Trip {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  @OneToMany(mappedBy = "trip", cascade = CascadeType.ALL, orphanRemoval = true)
  private List<Item> items = new ArrayList<>();

  protected Trip() {}

  Trip(String name) {
    this.name = name;
  }

  void pack(String thing) {
    if (items.stream().noneMatch(i -> i.getThing().equals(thing))) {
      items.add(new Item(this, thing));
    }
  }

  void leave(String thing) {
    items.removeIf(i -> i.getThing().equals(thing));
  }

  public Long getId() { return id; }

  public List<Item> getItems() {
    return items;
  }
}
`, given: [file('Item.java', `@Entity
class Item {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Trip trip;
  private String thing;

  protected Item() {}

  Item(Trip trip, String thing) {
    this.trip = trip;
    this.thing = thing;
  }

  public String getThing() { return thing; }
}

interface ItemRepository extends JpaRepository<Item, Long> {}

interface TripRepository extends JpaRepository<Trip, Long> {}
`), file('TripController.java', `@RestController
class TripController {
  private final TripRepository trips;
  private final ItemRepository items;

  TripController(TripRepository trips, ItemRepository items) {
    this.trips = trips;
    this.items = items;
  }

  @PostMapping("/trips")
  Long create(@RequestParam String name) {
    return trips.save(new Trip(name)).getId();
  }

  @PostMapping("/trips/{id}/items")
  List<String> pack(@PathVariable Long id, @RequestParam String thing) {
    Trip trip = trips.findById(id).orElseThrow();
    trip.pack(thing);
    return things(trips.save(trip));
  }

  @DeleteMapping("/trips/{id}/items/{thing}")
  List<String> leave(@PathVariable Long id, @PathVariable String thing) {
    Trip trip = trips.findById(id).orElseThrow();
    trip.leave(thing);
    return things(trips.save(trip));
  }

  @DeleteMapping("/trips/{id}")
  void delete(@PathVariable Long id) {
    trips.deleteById(id);
  }

  /** Everything that’s in the table, whoever it belongs to. */
  @GetMapping("/items")
  List<String> all() {
    return items.findAll().stream().map(Item::getThing).sorted().toList();
  }

  private List<String> things(Trip trip) {
    return trip.getItems().stream().map(Item::getThing).sorted().toList();
  }
}
`)], tests: [asks('What’s packed is in the table', ['POST /trips?name=Coast', { body: 1 }], ['POST /trips/1/items?thing=hat', { body: ['hat'] }], ['POST /trips/1/items?thing=book', { body: ['book', 'hat'] }], ['GET /items', { body: ['book', 'hat'] }]), asks('Nothing is packed twice', ['POST /trips?name=Coast', {}], ['POST /trips/1/items?thing=hat', {}], ['POST /trips/1/items?thing=hat', { body: ['hat'] }], ['GET /items', { body: ['hat'] }]), asks('What’s left at home is gone', ['POST /trips?name=Coast', {}], ['POST /trips/1/items?thing=hat', {}], ['POST /trips/1/items?thing=book', {}], ['DELETE /trips/1/items/hat', { body: ['book'] }], ['GET /items', { body: ['book'] }]), asks('A trip takes its list with it', ['POST /trips?name=Coast', {}], ['POST /trips?name=Hills', {}], ['POST /trips/1/items?thing=hat', {}], ['POST /trips/2/items?thing=boots', {}], ['DELETE /trips/1', {}], ['GET /items', { body: ['boots'] }])] },
    { name: 'Eleven questions', task: '`GET /orders` shows each order with the name of its customer, and asks the database eleven times for ten orders. Make it one time. An order without a customer was paid in cash, and must stay in the list. `GET /totals` needs no customers, and must ask once, too.', starter: `@Entity
class Sale {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private int total;
  @ManyToOne
  private Customer customer;

  protected Sale() {}

  Sale(int total, Customer customer) {
    this.total = total;
    this.customer = customer;
  }

  public int getTotal() { return total; }
  public Customer getCustomer() { return customer; }
}

interface SaleRepository extends JpaRepository<Sale, Long> {
  @Query("SELECT s FROM Sale s ORDER BY s.id")
  List<Sale> withCustomers();
}
`, solution: `@Entity
class Sale {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private int total;
  @ManyToOne(fetch = FetchType.LAZY)
  private Customer customer;

  protected Sale() {}

  Sale(int total, Customer customer) {
    this.total = total;
    this.customer = customer;
  }

  public int getTotal() { return total; }
  public Customer getCustomer() { return customer; }
}

interface SaleRepository extends JpaRepository<Sale, Long> {
  @Query("SELECT s FROM Sale s LEFT JOIN FETCH s.customer ORDER BY s.id")
  List<Sale> withCustomers();
}
`, given: [file('SaleController.java', `record SaleView(String customer, int total) {}

@RestController
class SaleController {
  private final SaleRepository sales;

  SaleController(SaleRepository sales) {
    this.sales = sales;
  }

  @GetMapping("/orders")
  List<SaleView> orders() {
    return sales.withCustomers().stream()
        .map(s -> new SaleView(s.getCustomer() == null ? "cash" : s.getCustomer().getName(), s.getTotal()))
        .toList();
  }

  @GetMapping("/totals")
  List<Integer> totals() {
    return sales.findAll(Sort.by("id")).stream().map(Sale::getTotal).toList();
  }
}
`), file('Customer.java', `@Entity
class Customer {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;

  protected Customer() {}

  Customer(String name) {
    this.name = name;
  }

  public String getName() { return name; }
}

interface CustomerRepository extends JpaRepository<Customer, Long> {}

@Component
class Seed implements CommandLineRunner {
  private final CustomerRepository customers;
  private final SaleRepository sales;

  Seed(CustomerRepository customers, SaleRepository sales) {
    this.customers = customers;
    this.sales = sales;
  }

  public void run(String... args) {
    for (int i = 1; i <= 10; i++) {
      sales.save(new Sale(i * 10, customers.save(new Customer("Customer " + i))));
    }
    sales.save(new Sale(5, null));
  }
}
`)], tests: [asks('Each order with its customer', ['GET /orders', { that: ({ body }) => (body?.[0]?.customer === 'Customer 1' && body[0].total === 10 && body[9]?.customer === 'Customer 10' ? null : 'First there should be Customer 1 with 10, and as number ten Customer 10.') }]), asks('Cash stays in the list', ['GET /orders', { that: ({ body }) => (body?.length === 11 && body[10].customer === 'cash' ? null : `There should be 11 orders, and the last one was paid in cash. There are ${body?.length}.`) }]), asks('One question for all orders', ['GET /orders', { that: few(1) }]), asks('Totals don’t pay for customers', ['GET /totals', { that: r => (r.body?.length === 11 ? few(1)(r) : 'There should be 11 totals.') }])] },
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

