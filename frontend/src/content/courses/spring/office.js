// The ticket office grew over the whole course, before the modules got projects of their own.
// This is what it looked like where the first module that still builds on it goes on.
export const OFFICE = {
  'Trip.java': `record Trip(int id, String from, String to, int zones, int seats) {}
`,
  'NewTrip.java': `record NewTrip(String from, String to, int zones, int seats) {}
`,
  'Quote.java': `record Quote(int zones, int people, int total) {}
`,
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
  List<Trip> list(@RequestParam(required = false) String to) {
    return trips.list(to);
  }

  @GetMapping("/{id}")
  Trip one(@PathVariable int id) {
    return find(id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  Trip add(@RequestBody NewTrip sent) {
    return trips.add(sent);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void cancel(@PathVariable int id) {
    trips.cancel(find(id));
  }

  @GetMapping("/{id}/quote")
  Quote quote(@PathVariable int id, @RequestParam List<Integer> ages) {
    return fares.quote(find(id).zones(), ages);
  }

  private Trip find(int id) {
    return trips.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`,
  'TripService.java': `@Service
class TripService {
  private final Map<Integer, Trip> trips = new TreeMap<>(Map.of(
      1, new Trip(1, "Northam", "Calder", 2, 120),
      2, new Trip(2, "Calder", "Westry", 3, 80),
      3, new Trip(3, "Westry", "Calder", 3, 200)));
  private int nextId = 4;

  /** All trips, or only those to one city. */
  List<Trip> list(String to) {
    return trips.values().stream()
        .filter(trip -> to == null || trip.to().equalsIgnoreCase(to))
        .toList();
  }

  Optional<Trip> find(int id) {
    return Optional.ofNullable(trips.get(id));
  }

  Trip add(NewTrip sent) {
    Trip trip = new Trip(nextId++, sent.from(), sent.to(), sent.zones(), sent.seats());
    trips.put(trip.id(), trip);
    return trip;
  }

  void cancel(Trip trip) {
    trips.remove(trip.id());
  }
}
`,
  'FareService.java': `@Service
class FareService {
  private final int perZone;
  private final int booking;
  private final List<Discount> discounts;

  FareService(@Value("\${fares.per-zone:4}") int perZone, @Value("\${fares.booking:2}") int booking, List<Discount> discounts) {
    this.perZone = perZone;
    this.booking = booking;
    this.discounts = discounts;
  }

  Quote quote(int zones, List<Integer> ages) {
    if (ages.isEmpty()) {
      throw new IllegalArgumentException("Somebody has to travel.");
    }
    int total = ages.stream().mapToInt(age -> price(zones, age)).sum();
    int off = discounts.stream().mapToInt(d -> d.off(zones, ages.size(), total)).sum();
    return new Quote(zones, ages.size(), Math.max(0, total - off));
  }

  int price(int zones, int age) {
    if (age < 0) {
      throw new IllegalArgumentException("An age can't be below 0.");
    }
    int full = zones * perZone + booking;
    if (age < 6) {
      return 0;
    }
    if (age < 16) {
      return full / 2;
    }
    return full;
  }
}
`,
  'Discount.java': `interface Discount {
  /** How much to take off this total. */
  int off(int zones, int people, int total);
}
`,
  'GroupDiscount.java': `/** A tenth off for five people or more. */
@Component
class GroupDiscount implements Discount {

  @Override
  public int off(int zones, int people, int total) {
    return people >= 5 ? total / 10 : 0;
  }
}
`,
  'LongTripDiscount.java': `/** 5 off for trips of six zones or more. */
@Component
class LongTripDiscount implements Discount {

  @Override
  public int off(int zones, int people, int total) {
    return zones >= 6 ? 5 : 0;
  }
}
`,
  'application.properties': `fares.per-zone=4
fares.booking=2
`,
}

/** The same office, once it had learned to say no. The build of the module about data goes on from here. */
export const STRICT_OFFICE = {
  ...OFFICE,
  'NewTrip.java': `record NewTrip(
    @NotBlank String from,
    @NotBlank String to,
    @Min(1) @Max(9) int zones,
    @Min(1) @Max(500) int seats) {}
`,
  'Traveller.java': 'record Traveller(@NotBlank String name, @Min(0) @Max(120) int age) {}\n',
  'QuoteRequest.java': 'record QuoteRequest(@NotEmpty @Size(max = 10) List<@Valid Traveller> travellers) {}\n',
  'TripNotFoundException.java': `class TripNotFoundException extends RuntimeException {
  TripNotFoundException(int id) {
    super("No trip with number " + id);
  }
}
`,
  'Problem.java': '/** Every error of this API looks like this. */\nrecord Problem(String error, Map<String, String> fields) {}\n',
  'ApiErrors.java': `@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.NOT_FOUND)
  Problem missing(TripNotFoundException e) {
    return new Problem(e.getMessage(), Map.of());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Problem wrong(IllegalArgumentException e) {
    return new Problem(e.getMessage(), Map.of());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Problem invalid(MethodArgumentNotValidException e) {
    Map<String, String> fields = new TreeMap<>();
    for (FieldError error : e.getBindingResult().getFieldErrors()) {
      fields.put(error.getField(), error.getDefaultMessage());
    }
    return new Problem("Please check what you sent.", fields);
  }
}
`,
  'TripService.java': OFFICE['TripService.java']
    .replace('  Optional<Trip> find(int id) {\n    return Optional.ofNullable(trips.get(id));\n  }', '  Trip find(int id) {\n    return Optional.ofNullable(trips.get(id)).orElseThrow(() -> new TripNotFoundException(id));\n  }')
    .replace('  Trip add(NewTrip sent) {\n', '  Trip add(NewTrip sent) {\n    if (sent.from().equalsIgnoreCase(sent.to())) {\n      throw new IllegalArgumentException("A trip has to go somewhere else.");\n    }\n'),
  'TripController.java': OFFICE['TripController.java']
    .replace('return find(id);', 'return trips.find(id);')
    .replace('add(@RequestBody', 'add(@Valid @RequestBody')
    .replace('trips.cancel(find(id))', 'trips.cancel(trips.find(id))')
    .replace('fares.quote(find(id).zones(), ages);\n  }', `fares.quote(trips.find(id).zones(), ages);
  }

  @PostMapping("/{id}/quote")
  Quote quote(@PathVariable int id, @Valid @RequestBody QuoteRequest request) {
    List<Integer> ages = request.travellers().stream().map(Traveller::age).toList();
    return fares.quote(trips.find(id).zones(), ages);
  }`)
    .replace(/\n {2}private Trip find[\s\S]*?\n {2}\}\n/, ''),
}

/** With a database, and with bookings. */
export const BOOKED_OFFICE = {
  'Quote.java': STRICT_OFFICE['Quote.java'],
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
  'NewTrip.java': STRICT_OFFICE['NewTrip.java'],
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
  'FareService.java': STRICT_OFFICE['FareService.java'],
  'Discount.java': STRICT_OFFICE['Discount.java'],
  'GroupDiscount.java': STRICT_OFFICE['GroupDiscount.java'],
  'LongTripDiscount.java': STRICT_OFFICE['LongTripDiscount.java'],
  'application.properties': STRICT_OFFICE['application.properties'],
  'Traveller.java': STRICT_OFFICE['Traveller.java'],
  'QuoteRequest.java': STRICT_OFFICE['QuoteRequest.java'],
  'TripNotFoundException.java': STRICT_OFFICE['TripNotFoundException.java'].replace('int id', 'Long id'),
  'Problem.java': STRICT_OFFICE['Problem.java'],
  'ApiErrors.java': STRICT_OFFICE['ApiErrors.java']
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

/** As it is after the old build “Sell seats”: seats can run out, and a booking can be cancelled or moved. */
const before = BOOKED_OFFICE
export const SEATED_OFFICE = {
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

/** The office with a door: accounts, staff, and bookings that belong to somebody. */
export const GUARDED_OFFICE = {
  ...SEATED_OFFICE,
  'application.properties': `${SEATED_OFFICE['application.properties']}staff.email=staff@railway.example\nstaff.password=\${STAFF_PASSWORD:open-the-gates}\n`,
  'Role.java': 'enum Role { TRAVELLER, STAFF }\n',
  'Account.java': `@Entity
class Account {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(unique = true, nullable = false)
  private String email;
  private String password; // the hash, never the password itself
  @Enumerated(EnumType.STRING)
  private Role role;

  protected Account() {}

  Account(String email, String password, Role role) {
    this.email = email;
    this.password = password;
    this.role = role;
  }

  public Long getId() { return id; }
  public String getEmail() { return email; }
  public String getPassword() { return password; }
  public Role getRole() { return role; }
}
`,
  'AccountRepository.java': `interface AccountRepository extends JpaRepository<Account, Long> {
  Optional<Account> findByEmail(String email);
}
`,
  'NewAccount.java': `record NewAccount(
    @NotBlank @Email String email,
    @NotNull @Size(min = 8, max = 72) String password) {}
`,
  'AccountView.java': `/** What others see of an account. */
record AccountView(Long id, String email) {

  static AccountView of(Account account) {
    return new AccountView(account.getId(), account.getEmail());
  }
}
`,
  'AccountService.java': `@Service
class AccountService implements UserDetailsService {
  private final AccountRepository accounts;
  private final PasswordEncoder encoder;

  AccountService(AccountRepository accounts, PasswordEncoder encoder) {
    this.accounts = accounts;
    this.encoder = encoder;
  }

  Account register(String email, String password, Role role) {
    String address = email.toLowerCase();
    if (accounts.findByEmail(address).isPresent()) {
      throw new IllegalStateException("This email already has an account.");
    }
    return accounts.save(new Account(address, encoder.encode(password), role));
  }

  Account find(String email) {
    return accounts.findByEmail(email.toLowerCase())
        .orElseThrow(() -> new UsernameNotFoundException(email));
  }

  /** Spring Security asks this when somebody logs in. */
  @Override
  public UserDetails loadUserByUsername(String email) {
    Account account = find(email);
    return User.withUsername(account.getEmail())
        .password(account.getPassword())
        .roles(account.getRole().name())
        .build();
  }
}
`,
  'AccountController.java': `@RestController
class AccountController {
  private final AccountService accounts;

  AccountController(AccountService accounts) {
    this.accounts = accounts;
  }

  @PostMapping("/accounts")
  @ResponseStatus(HttpStatus.CREATED)
  AccountView register(@Valid @RequestBody NewAccount sent) {
    return AccountView.of(accounts.register(sent.email(), sent.password(), Role.TRAVELLER));
  }
}
`,
  'SeedStaff.java': `/** Makes sure that somebody can open the gates. */
@Component
class SeedStaff implements CommandLineRunner {
  private final AccountRepository accounts;
  private final PasswordEncoder encoder;
  private final String email;
  private final String password;

  SeedStaff(AccountRepository accounts, PasswordEncoder encoder,
            @Value("\${staff.email}") String email, @Value("\${staff.password}") String password) {
    this.accounts = accounts;
    this.encoder = encoder;
    this.email = email;
    this.password = password;
  }

  public void run(String... args) {
    if (accounts.findByEmail(email).isEmpty()) {
      accounts.save(new Account(email, encoder.encode(password), Role.STAFF));
    }
  }
}
`,
  'SecurityConfig.java': `@Configuration
class SecurityConfig {

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers(HttpMethod.POST, "/accounts").permitAll()
            .requestMatchers(HttpMethod.GET, "/trips/*/bookings").hasRole("STAFF")
            .requestMatchers(HttpMethod.GET, "/trips/**").permitAll()
            .requestMatchers(HttpMethod.POST, "/trips/*/quote").permitAll()
            .requestMatchers(HttpMethod.POST, "/trips").hasRole("STAFF")
            .requestMatchers(HttpMethod.DELETE, "/trips/*").hasRole("STAFF")
            .anyRequest().authenticated())
        .build();
  }
}
`,
  'NewBooking.java': 'record NewBooking(@NotEmpty @Size(max = 10) List<@Valid Traveller> travellers) {}\n',
  'Booking.java': SEATED_OFFICE['Booking.java']
    .replace('  private String email;\n', '  @ManyToOne(optional = false)\n  private Account owner;\n')
    .replace('Booking(Trip trip, String email, int seats', 'Booking(Trip trip, Account owner, int seats')
    .replace('    this.email = email;\n', '    this.owner = owner;\n')
    .replace('  public String getEmail() { return email; }\n', '  public Account getOwner() { return owner; }\n'),
  'BookingView.java': SEATED_OFFICE['BookingView.java'].replace('booking.getEmail()', 'booking.getOwner().getEmail()'),
  'BookingRepository.java': SEATED_OFFICE['BookingRepository.java'].replace('  boolean', '  List<Booking> findByOwnerEmailOrderById(String email);\n  boolean'),
  'BookingService.java': `@Service
class BookingService {
  private final BookingRepository bookings;
  private final TripService trips;
  private final FareService fares;
  private final AccountService accounts;

  BookingService(BookingRepository bookings, TripService trips, FareService fares, AccountService accounts) {
    this.bookings = bookings;
    this.trips = trips;
    this.fares = fares;
    this.accounts = accounts;
  }

  @Transactional
  Booking book(String email, Long tripId, NewBooking sent) {
    Trip trip = trips.find(tripId);
    List<Integer> ages = sent.travellers().stream().map(Traveller::age).toList();
    int total = fares.quote(trip.getZones(), ages).total();
    trip.take(ages.size());
    return bookings.save(new Booking(trip, accounts.find(email), ages.size(), total));
  }

  @Transactional
  Booking cancel(String email, Long id) {
    Booking booking = find(email, id);
    booking.cancel();
    return booking;
  }

  @Transactional
  Booking move(String email, Long id, Long tripId) {
    Booking booking = find(email, id);
    booking.moveTo(trips.find(tripId));
    return booking;
  }

  /** Somebody else's booking is treated as if it didn't exist. */
  Booking find(String email, Long id) {
    return bookings.findById(id)
        .filter(booking -> booking.getOwner().getEmail().equals(email))
        .orElseThrow(() -> new BookingNotFoundException(id));
  }

  List<Booking> of(String email) {
    return bookings.findByOwnerEmailOrderById(email);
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
  BookingView book(@PathVariable Long id, @Valid @RequestBody NewBooking sent, Principal me) {
    return BookingView.of(bookings.book(me.getName(), id, sent));
  }

  @GetMapping("/trips/{id}/bookings")
  List<BookingView> ofTrip(@PathVariable Long id) {
    return bookings.ofTrip(id).stream().map(BookingView::of).toList();
  }

  @GetMapping("/bookings")
  List<BookingView> mine(Principal me) {
    return bookings.of(me.getName()).stream().map(BookingView::of).toList();
  }

  @GetMapping("/bookings/{id}")
  BookingView one(@PathVariable Long id, Principal me) {
    return BookingView.of(bookings.find(me.getName(), id));
  }

  @PostMapping("/bookings/{id}/cancel")
  BookingView cancel(@PathVariable Long id, Principal me) {
    return BookingView.of(bookings.cancel(me.getName(), id));
  }

  @PostMapping("/bookings/{id}/move")
  BookingView move(@PathVariable Long id, @Valid @RequestBody MoveRequest sent, Principal me) {
    return BookingView.of(bookings.move(me.getName(), id, sent.tripId()));
  }
}
`,
}

export const STAFF = ['staff@railway.example', 'open-the-gates']
export const ADA_LOGIN = ['ada@example.com', 'blue-train-7']
export const BO_LOGIN = ['bo@example.com', 'red-signal-3']
export const join = ([email, password]) => ['POST /accounts', { send: { email, password }, status: 201 }]
export const travellers = (...ages) => ({ travellers: ages.map((age, i) => ({ name: `Traveller ${i + 1}`, age })) })
export const book = (as, trip, seats, code = 201) => [`POST /trips/${trip}/bookings`, { as, send: travellers(...Array(seats).fill(30)), status: code }]
