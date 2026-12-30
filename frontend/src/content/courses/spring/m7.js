// Module 7: who is asking, and what they may do.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel } from '../../film.js'
import { lessons as more } from './doors.js'
import { file } from './parts.js'
import { SEATED_OFFICE } from './office.js'

const ADA = ['ada', 'blue-train']
const GUARD = ['bo', 'red-signal']

/** People who can log in, for lessons that aren't about where they come from. */
const people = file('People.java', `@Configuration
class People {

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  UserDetailsService users(PasswordEncoder encoder) {
    return new InMemoryUserDetailsManager(
        User.withUsername("ada").password(encoder.encode("blue-train")).roles("TRAVELLER").build(),
        User.withUsername("bo").password(encoder.encode("red-signal")).roles("STAFF").build());
  }
}
`)
const LOCKED = file('SecurityConfig.java', `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .anyRequest().authenticated())
        .build();
  }
}
`)

const lessons = {
  'spring-hash': {
    mode: 'write',
    story: 'Another railway lost its customer list last week. The passwords were in it, readable for everyone. Half of those people use the same one for their email.',
    learn: [
      'Never store a password. Store a **hash**: a text worked out from it that can’t be turned back.',
      '`encoder.encode(password)` makes one. It’s slow on purpose, so that guessing millions of passwords takes years.',
      'Encode the same password twice and you get two different texts. So don’t compare hashes yourself: ask `encoder.matches(typed, stored)`.',
      'The encoder is a bean you make once: `new BCryptPasswordEncoder()`. Ask for the interface `PasswordEncoder` everywhere else.',
    ],
    example: `@Configuration
class SafeConfig {
  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }
}

@Service
class Safe {
  private final PasswordEncoder encoder;
  private String stored;

  Safe(PasswordEncoder encoder) {
    this.encoder = encoder;
  }

  void lock(String code) {
    stored = encoder.encode(code);
  }

  boolean opens(String code) {
    return encoder.matches(code, stored);
  }
}`,
    visual: travel(['typed', 'encoder', 'stored'],
      [18, 0, 'blue-train', 'Somebody chooses a code.'],
      [19, 1, '$2a$10$k9Qx…', 'The encoder mixes in something random, and works out a long text.'],
      [19, 2, '$2a$10$k9Qx…', 'Only that text is kept. Whoever steals it still doesn’t know the code.', { tone: 'good' }],
      [22, 0, 'blue-trian', 'Later somebody types a code, with a mistake in it.'],
      [23, 1, 'matches? no', '`matches` does the same work again and compares. The result is different.', { tone: 'bad' }],
    ),
    task: 'Write a `PasswordEncoder` bean. Then let `AccountService.register` keep a hash of the password, and `check` say whether a password is right. For an unknown email it’s `false`.',
    starter: `@Service
class AccountService {
  private final Map<String, String> passwords = new HashMap<>();

  void register(String email, String password) {
    passwords.put(email, password);
  }

  boolean check(String email, String password) {
    return password.equals(passwords.get(email));
  }

  String stored(String email) {
    return passwords.get(email);
  }
}
`,
    solution: `@Configuration
class PasswordConfig {
  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }
}

@Service
class AccountService {
  private final PasswordEncoder encoder;
  private final Map<String, String> passwords = new HashMap<>();

  AccountService(PasswordEncoder encoder) {
    this.encoder = encoder;
  }

  void register(String email, String password) {
    passwords.put(email, encoder.encode(password));
  }

  boolean check(String email, String password) {
    String stored = passwords.get(email);
    return stored != null && encoder.matches(password, stored);
  }

  String stored(String email) {
    return passwords.get(email);
  }
}
`,
    given: [file('AccountController.java', `record Login(String email, String password) {}

@RestController
class AccountController {
  private final AccountService accounts;

  AccountController(AccountService accounts) {
    this.accounts = accounts;
  }

  @PostMapping("/accounts")
  void register(@RequestBody Login login) {
    accounts.register(login.email(), login.password());
  }

  @PostMapping("/check")
  boolean check(@RequestBody Login login) {
    return accounts.check(login.email(), login.password());
  }

  // Only here so that you can see what a thief would see.
  @GetMapping("/stolen")
  String stolen(@RequestParam String email) {
    return accounts.stored(email);
  }
}
`)],
    tests: [
      asks('What’s stored is a hash', ['POST /accounts', { send: { email: 'ada@example.com', password: 'blue-train' } }], ['GET /stolen?email=ada@example.com', { that: r => (/^\$2[aby]\$/.test(r.body) ? null : `A thief would read “${r.body}”. It should be a hash that starts with $2a$`) }]),
      asks('The right password is accepted', ['POST /accounts', { send: { email: 'ada@example.com', password: 'blue-train' } }], ['POST /check', { send: { email: 'ada@example.com', password: 'blue-train' }, body: true }]),
      asks('A wrong one isn’t', ['POST /accounts', { send: { email: 'ada@example.com', password: 'blue-train' } }], ['POST /check', { send: { email: 'ada@example.com', password: 'blue-trian' }, body: false }]),
      asks('Unknown emails are false, not an error', ['POST /check', { send: { email: 'zed@example.com', password: 'x' }, body: false }]),
      asks('Two people with the same password get different hashes', ['POST /accounts', { send: { email: 'a@example.com', password: 'blue-train' } }], ['POST /accounts', { send: { email: 'b@example.com', password: 'blue-train' } }], ['GET /stolen?email=a@example.com', { keep: (k, r) => { k.a = r.body } }], ['GET /stolen?email=b@example.com', { keep: (k, r) => { if (k.a === r.body) throw new Error('Both have the same hash, so a thief sees that the passwords are the same') } }]),
    ],
    hints: ['The bean goes into a `@Configuration` class: `@Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }`.', '`AccountService` asks for a `PasswordEncoder` in its constructor. `register` then stores `encoder.encode(password)`.', 'In `check`, get the stored hash first. `return stored != null && encoder.matches(password, stored);`.'],
    takeaway: 'If you can read your users’ passwords, so can whoever breaks in. Not even you should know them.',
  },

  'spring-lock': {
    mode: 'write',
    story: 'Everyone may read the timetable. But last night somebody without a login read all the bookings, by simply typing the address.',
    learn: [
      'Spring Security stands in front of your controllers. A bean of the type `SecurityFilterChain` tells it who may pass.',
      'Rules are read from top to bottom, and the first that fits counts. End with `.anyRequest().authenticated()`: whatever you forgot stays shut.',
      '`.httpBasic(…)` lets people send a name and password with each request. Without them the answer is **401**: “who are you?”.',
      'Spring shows its own errors at `/error`, so open that to everyone. And `csrf` protects websites that use cookies. An API that gets a password each time can turn it off.',
    ],
    example: `@Configuration
class LibrarySecurity {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers(HttpMethod.GET, "/books/**").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}`,
    visual: travel(['request', 'the door', 'controller'],
      [11, 0, 'GET /books/7', 'Somebody without a login wants to read about a book.'],
      [11, 1, 'rule 2 fits', 'The second rule fits: `GET`, and an address below `/books`. Everyone may pass.'],
      [11, 2, 'GET /books/7', 'So the request reaches your controller.', { tone: 'good' }],
      [12, 0, 'GET /loans', 'Now they try the list of loans.'],
      [12, 1, 'rule 3 fits', 'No special rule fits, so the last one counts: you must be logged in.', { tone: 'bad' }],
      [12, 0, '401', 'The answer is 401. The controller never hears about it.', { tone: 'bad' }],
    ),
    task: 'Let everyone read `GET /timetable` and everything below it. All else needs a login. People log in with a name and password.',
    starter: `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .build();
  }
}
`,
    solution: `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers(HttpMethod.GET, "/timetable/**").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`,
    given: [people, file('Controllers.java', `@RestController
class Controllers {

  @GetMapping("/timetable")
  List<String> timetable() {
    return List.of("07:15 Calder", "08:30 Westry");
  }

  @GetMapping("/timetable/{city}")
  String departure(@PathVariable String city) {
    return "07:15 " + city;
  }

  @PostMapping("/timetable")
  String change() {
    return "changed";
  }

  @GetMapping("/bookings")
  List<String> bookings() {
    return List.of("Ada, seat 12A");
  }
}
`)],
    tests: [
      asks('Everyone may read the timetable', ['GET /timetable', {}], ['GET /timetable/Calder', { body: '07:15 Calder' }]),
      status('The bookings are shut', 'GET /bookings', 401),
      asks('With a login they open', ['GET /bookings', { as: ADA, body: ['Ada, seat 12A'] }]),
      asks('A wrong password doesn’t help', ['GET /bookings', { as: ['ada', 'red-train'], status: 401 }]),
      asks('Changing the timetable needs a login too', ['POST /timetable', { status: 401 }], ['POST /timetable', { as: ADA, body: 'changed' }]),
      asks('Addresses nobody thought of are shut as well', ['GET /secret-plans', { status: 401 }]),
    ],
    hints: ['Add `.authorizeHttpRequests(auth -> auth … )` before `.build()`.', 'Open the timetable for reading only: `.requestMatchers(HttpMethod.GET, "/timetable/**").permitAll()`.', 'Finish the list with `.anyRequest().authenticated()`. It has to be the last one.'],
    takeaway: 'Shut everything, then open what should be open. The other way round, one forgotten line is a leak.',
  },

  'spring-users': {
    mode: 'write',
    story: 'So far the names and passwords are written in the code. That works for two people. Now anyone should be able to have an account.',
    learn: [
      'When somebody logs in, Spring asks one bean: a `UserDetailsService`. It has a single method, `loadUserByUsername`.',
      'Yours looks the account up in the database, and gives back a `User` with the name, the **hash** and the roles.',
      'Is there no such account? Throw a `UsernameNotFoundException`. People see the same 401 as for a wrong password, so nobody can find out who has an account.',
      'You never compare passwords here. Spring does that, with your `PasswordEncoder`.',
    ],
    example: `@Entity
class Member {
  @Id
  private String name;
  private String password;
  public String getName() { return name; }
  public String getPassword() { return password; }
}

interface MemberRepository extends JpaRepository<Member, String> {}

@Service
class MemberLogin implements UserDetailsService {
  private final MemberRepository members;

  MemberLogin(MemberRepository members) {
    this.members = members;
  }

  @Override
  public UserDetails loadUserByUsername(String name) {
    Member member = members.findById(name)
        .orElseThrow(() -> new UsernameNotFoundException(name));
    return User.withUsername(member.getName())
        .password(member.getPassword())
        .roles("MEMBER")
        .build();
  }
}`,
    visual: travel(['request', 'Spring Security', 'MemberLogin', 'table'],
      [21, 0, 'ada : blue-train', 'A request arrives with a name and a password.'],
      [21, 2, 'who is ada?', 'Spring doesn’t know, so it asks your class. It passes only the name.'],
      [[22, 23], 3, 'ada | $2a$10$k9Qx…', 'You look the row up.'],
      [[24, 25, 26, 27], 1, 'User: ada, hash, MEMBER', 'You hand back a `User`, with the hash from the table.'],
      [25, 1, 'matches? yes', 'Spring compares the password with the hash. It fits, so the request may go on.', { tone: 'good' }],
    ),
    task: 'Write a service that implements `UserDetailsService`. It finds an `Account` by its email. The `User` gets the account’s email, its password hash and its role.',
    starter: `@Service
class AccountLogin implements UserDetailsService {
  private final AccountRepository accounts;

  AccountLogin(AccountRepository accounts) {
    this.accounts = accounts;
  }

  @Override
  public UserDetails loadUserByUsername(String email) {
    throw new UsernameNotFoundException(email);
  }
}
`,
    solution: `@Service
class AccountLogin implements UserDetailsService {
  private final AccountRepository accounts;

  AccountLogin(AccountRepository accounts) {
    this.accounts = accounts;
  }

  @Override
  public UserDetails loadUserByUsername(String email) {
    Account account = accounts.findByEmail(email)
        .orElseThrow(() -> new UsernameNotFoundException(email));
    return User.withUsername(account.getEmail())
        .password(account.getPassword())
        .roles(account.getRole())
        .build();
  }
}
`,
    given: [file('Account.java', `@Entity
class Account {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String email;
  private String password; // the hash
  private String role;

  protected Account() {}

  Account(String email, String password, String role) {
    this.email = email;
    this.password = password;
    this.role = role;
  }

  public String getEmail() { return email; }
  public String getPassword() { return password; }
  public String getRole() { return role; }
}

interface AccountRepository extends JpaRepository<Account, Long> {
  Optional<Account> findByEmail(String email);
}

@Component
class Seed implements CommandLineRunner {
  private final AccountRepository accounts;
  private final PasswordEncoder encoder;

  Seed(AccountRepository accounts, PasswordEncoder encoder) {
    this.accounts = accounts;
    this.encoder = encoder;
  }

  public void run(String... args) {
    accounts.save(new Account("ada@example.com", encoder.encode("blue-train"), "TRAVELLER"));
    accounts.save(new Account("bo@example.com", encoder.encode("red-signal"), "STAFF"));
  }
}
`), file('SecurityConfig.java', `@Configuration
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
            .requestMatchers("/control-room").hasRole("STAFF")
            .anyRequest().authenticated())
        .build();
  }
}

@RestController
class Rooms {
  @GetMapping("/me")
  String me(Principal me) {
    return me.getName();
  }

  @GetMapping("/control-room")
  String controlRoom() {
    return "Welcome";
  }
}
`)],
    tests: [
      asks('Ada can log in', ['GET /me', { as: ['ada@example.com', 'blue-train'], body: 'ada@example.com' }]),
      asks('A wrong password is a 401', ['GET /me', { as: ['ada@example.com', 'red-signal'], status: 401 }]),
      asks('So is an unknown email', ['GET /me', { as: ['zed@example.com', 'blue-train'], status: 401 }]),
      asks('Bo’s role opens the control room', ['GET /control-room', { as: ['bo@example.com', 'red-signal'], body: 'Welcome' }], ['GET /control-room', { as: ['ada@example.com', 'blue-train'], status: 403 }]),
    ],
    hints: ['First the account: `accounts.findByEmail(email).orElseThrow(() -> new UsernameNotFoundException(email))`.', 'Then build the user, starting with `User.withUsername(account.getEmail())`.', 'Add `.password(account.getPassword())`, `.roles(account.getRole())` and `.build()`.'],
    takeaway: 'You say who the people are, and Spring does the dangerous part. Never write your own login check if somebody has already written a good one.',
  },

  'spring-roles': {
    mode: 'write',
    story: 'Everybody has a login now. So yesterday a passenger cancelled the 8:30 to Westry, because they had overslept.',
    learn: [
      'Knowing **who** somebody is isn’t enough. You also decide **what** they may do. A role such as `STAFF` groups people.',
      '`.requestMatchers(HttpMethod.POST, "/trips").hasRole("STAFF")` lets only staff through.',
      '**401** means “I don’t know who you are”. **403** means “I know you, and the answer is no”.',
      'A star stands for one part of the address: `/trips/*` fits `/trips/7`, but not `/trips/7/seats`. Two stars at the end fit everything below.',
    ],
    example: `@Configuration
class LibrarySecurity {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.GET, "/books/**").permitAll()
            .requestMatchers(HttpMethod.DELETE, "/books/*").hasRole("LIBRARIAN")
            .requestMatchers("/reports/**").hasAnyRole("LIBRARIAN", "BOSS")
            .anyRequest().authenticated())
        .build();
  }
}`,
    visual: travel(['request', 'the door', 'controller'],
      [11, 0, 'DELETE /books/7, nobody', 'A stranger wants to delete a book.'],
      [11, 1, '401: who are you?', 'This needs a role, and the door doesn’t even have a name yet.', { tone: 'bad' }],
      [11, 0, 'DELETE /books/7, Ada', 'Ada tries with her login. She’s a reader.'],
      [11, 1, '403: not you, Ada', 'The name is right, but the role is missing.', { tone: 'bad' }],
      [11, 2, 'DELETE /books/7, Bo', 'Bo is a librarian, so the request goes through.', { tone: 'good' }],
    ),
    task: 'Everyone may read trips. Only `STAFF` may add one with `POST /trips`, or cancel one with `DELETE /trips/{id}`. Everything else needs a login, no matter which role.',
    starter: `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`,
    solution: `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers(HttpMethod.GET, "/trips/**").permitAll()
            .requestMatchers(HttpMethod.POST, "/trips").hasRole("STAFF")
            .requestMatchers(HttpMethod.DELETE, "/trips/*").hasRole("STAFF")
            .anyRequest().authenticated())
        .build();
  }
}
`,
    given: [people, file('TripController.java', `@RestController
class TripController {
  private final List<String> trips = new ArrayList<>(List.of("Calder", "Westry"));

  @GetMapping("/trips")
  List<String> trips() {
    return trips;
  }

  @PostMapping("/trips")
  void add(@RequestParam String to) {
    trips.add(to);
  }

  @DeleteMapping("/trips/{index}")
  void cancel(@PathVariable int index) {
    trips.remove(index);
  }

  @PostMapping("/trips/{index}/seats")
  String book(@PathVariable int index) {
    return "Booked";
  }
}
`)],
    tests: [
      gives('Everyone may read', 'GET /trips', ['Calder', 'Westry']),
      asks('Staff may add and cancel', ['POST /trips?to=Lakeside', { as: GUARD }], ['DELETE /trips/0', { as: GUARD }], ['GET /trips', { body: ['Westry', 'Lakeside'] }]),
      asks('Ada may not', ['POST /trips?to=Lakeside', { as: ADA, status: 403 }], ['DELETE /trips/1', { as: ADA, status: 403 }], ['GET /trips', { body: ['Calder', 'Westry'] }]),
      asks('Strangers are asked who they are', ['DELETE /trips/1', { status: 401 }]),
      asks('Every traveller may book', ['POST /trips/0/seats', { as: ADA, body: 'Booked' }], ['POST /trips/0/seats', { status: 401 }]),
    ],
    hints: ['Three rules go between `/error` and `anyRequest()`.', 'Reading: `.requestMatchers(HttpMethod.GET, "/trips/**").permitAll()`.', 'Then `.requestMatchers(HttpMethod.POST, "/trips").hasRole("STAFF")`, and the same for `HttpMethod.DELETE` with `"/trips/*"`.'],
    takeaway: 'Hiding a button isn’t security, as anyone can send the request without it. The server has to say no.',
  },

  'spring-own': {
    mode: 'write',
    story: 'Ada opens her ticket at `/tickets/41`. Out of curiosity she types 42. There’s somebody’s name, their seat, and when they won’t be at home.',
    learn: [
      'This is the most common hole in web apps. The login is checked, but not **whose** thing it is.',
      'Add a parameter `Principal me` to a controller method. `me.getName()` is the name of whoever is logged in.',
      'Take the name only from there. Whatever comes in the address or the body can be made up.',
      'For somebody else’s things, answer 404 and not 403. With 403 you’d confirm that ticket 42 exists.',
    ],
    example: `record Diary(String owner, String text) {}

@RestController
class DiaryController {
  private final Map<Integer, Diary> pages = Map.of(
      1, new Diary("ada", "Sunny."), 2, new Diary("bo", "Rain again."));

  @GetMapping("/diaries/{id}")
  String read(@PathVariable int id, Principal me) {
    Diary page = pages.get(id);
    if (page == null || !page.owner().equals(me.getName())) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    return page.text();
  }
}`,
    exampleGiven: [people, LOCKED],
    visual: travel(['request', 'read()', 'pages'],
      [9, 0, 'GET /diaries/2, Ada', 'Ada is logged in, and asks for page 2.'],
      [9, 1, 'me = ada', 'Spring puts whoever logged in into `me`. Ada can’t change that.'],
      [10, 2, 'page 2: owner bo', 'The page exists, but it’s Bo’s.'],
      [11, 1, 'bo ≠ ada', 'The owner isn’t who’s asking.', { tone: 'bad' }],
      [12, 0, '404', 'So for Ada there’s no such page.', { tone: 'bad' }],
    ),
    task: 'Answer `GET /tickets` with the tickets of whoever is logged in, and `GET /tickets/{id}` with one of them. Somebody else’s ticket is a 404, just like one that doesn’t exist.',
    starter: `@RestController
@RequestMapping("/tickets")
class TicketController {
  private final TicketRepository tickets;

  TicketController(TicketRepository tickets) {
    this.tickets = tickets;
  }

  @GetMapping
  List<Ticket> all() {
    return tickets.findAll();
  }

  @GetMapping("/{id}")
  Ticket one(@PathVariable Long id) {
    return tickets.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`,
    solution: `@RestController
@RequestMapping("/tickets")
class TicketController {
  private final TicketRepository tickets;

  TicketController(TicketRepository tickets) {
    this.tickets = tickets;
  }

  @GetMapping
  List<Ticket> all(Principal me) {
    return tickets.findByOwnerOrderById(me.getName());
  }

  @GetMapping("/{id}")
  Ticket one(@PathVariable Long id, Principal me) {
    return tickets.findById(id)
        .filter(ticket -> ticket.getOwner().equals(me.getName()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`,
    given: [file('Ticket.java', `@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String owner;
  private String seat;

  protected Ticket() {}

  Ticket(String owner, String seat) {
    this.owner = owner;
    this.seat = seat;
  }

  public Long getId() { return id; }
  public String getOwner() { return owner; }
  public String getSeat() { return seat; }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {
  List<Ticket> findByOwnerOrderById(String owner);
}

@Component
class Seed implements CommandLineRunner {
  private final TicketRepository tickets;

  Seed(TicketRepository tickets) {
    this.tickets = tickets;
  }

  public void run(String... args) {
    tickets.save(new Ticket("ada", "12A"));
    tickets.save(new Ticket("bo", "3C"));
    tickets.save(new Ticket("ada", "7F"));
  }
}
`), people, file('SecurityConfig.java', LOCKED.code.replace('            .anyRequest()', '            .requestMatchers("/error").permitAll()\n            .anyRequest()'))],
    tests: [
      asks('Ada sees her two tickets', ['GET /tickets', { as: ADA, has: [{ seat: '12A' }, { seat: '7F' }] }]),
      asks('Bo sees one', ['GET /tickets', { as: GUARD, has: [{ seat: '3C' }] }]),
      asks('Ada can open her own', ['GET /tickets/3', { as: ADA, has: { seat: '7F' } }]),
      asks('Bo’s ticket is a 404 for Ada', ['GET /tickets/2', { as: ADA, status: 404 }]),
      asks('So is one that doesn’t exist', ['GET /tickets/99', { as: ADA, status: 404 }]),
      asks('Without a login you see nothing', ['GET /tickets/1', { status: 401 }]),
    ],
    hints: ['Both methods get one more parameter: `Principal me`.', 'The list: `tickets.findByOwnerOrderById(me.getName())`.', 'An `Optional` can be filtered: `tickets.findById(id).filter(ticket -> ticket.getOwner().equals(me.getName())).orElseThrow( … )`.'],
    takeaway: 'For every address with an id in it, ask yourself: what if I type somebody else’s number?',
  },
}

const before = SEATED_OFFICE
const solution = {
  ...before,
  'application.properties': `${before['application.properties']}staff.email=staff@railway.example\nstaff.password=\${STAFF_PASSWORD:open-the-gates}\n`,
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
  'Booking.java': before['Booking.java']
    .replace('  private String email;\n', '  @ManyToOne(optional = false)\n  private Account owner;\n')
    .replace('Booking(Trip trip, String email, int seats', 'Booking(Trip trip, Account owner, int seats')
    .replace('    this.email = email;\n', '    this.owner = owner;\n')
    .replace('  public String getEmail() { return email; }\n', '  public Account getOwner() { return owner; }\n'),
  'BookingView.java': before['BookingView.java'].replace('booking.getEmail()', 'booking.getOwner().getEmail()'),
  'BookingRepository.java': before['BookingRepository.java'].replace('  boolean', '  List<Booking> findByOwnerEmailOrderById(String email);\n  boolean'),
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
const [ada, bo] = [ADA_LOGIN, BO_LOGIN]
const TRIP = { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }
const left = (trip, n) => [`GET /trips/${trip}`, { that: r => (r.body?.seatsLeft === n ? null : `Trip ${trip} should have ${n} seats left, but it has ${r.body?.seatsLeft}`) }]

const build = {
  before,
  intro: 'Anyone can cancel a train at the moment, and read everyone’s bookings. Your railway needs a door, and somebody at it who knows people by name.',
  steps: [
    'Write the entity `Account` with an `email`, a `password` that holds the hash, and a `Role` stored as a word. `AccountRepository` finds one with `Optional<Account> findByEmail(String email)`.',
    'Handle `POST /accounts` with `{ email, password }`, open to everyone. Passwords have 8 to 72 characters. Answer 201 with `{ id, email }`. An email that already has an account is a 409, whatever the capitals: `Ada@Example.com` is `ada@example.com`.',
    '`SeedStaff.java` makes the first staff account. Add its two settings to `application.properties`: `staff.email=staff@railway.example` and `staff.password=${STAFF_PASSWORD:open-the-gates}`. On a real server, the environment sets `STAFF_PASSWORD`, so the real password is never in your code.',
    'Write `SecurityConfig`. Everyone may read trips and ask for quotes. Only staff may add and cancel trips, and see the bookings of a trip at `GET /trips/{id}/bookings`. Everything else needs a login.',
    'A booking belongs to whoever is logged in. `Booking` gets an `owner` in place of the `email`, and `NewBooking` only has `travellers` now. `BookingView` still shows the email.',
    'Answer `GET /bookings` with your own bookings. Reading, cancelling and moving work only for your own too. For somebody else’s, answer 404.',
  ],
  adds: {
    'Role.java': solution['Role.java'],
    'Account.java': '',
    'AccountRepository.java': '',
    'NewAccount.java': 'record NewAccount(String email, String password) {}\n',
    'AccountView.java': '/** What others see of an account. */\nrecord AccountView(Long id, String email) {\n\n}\n',
    'AccountService.java': '@Service\nclass AccountService {\n\n}\n',
    'AccountController.java': '@RestController\nclass AccountController {\n\n}\n',
    'SeedStaff.java': solution['SeedStaff.java'],
    'SecurityConfig.java': '@Configuration\nclass SecurityConfig {\n\n}\n',
  },
  given: [{ ...file('Inspector.java', `// Only for the checks: shows what a thief would find in your table.
@RestController
class Inspector {
  private final AccountRepository accounts;

  Inspector(AccountRepository accounts) {
    this.accounts = accounts;
  }

  @GetMapping("/inspect/{email}")
  String stored(@PathVariable String email) {
    return accounts.findByEmail(email).map(Account::getPassword).orElse("nobody");
  }
}
`), forChecks: true }],
  solution,
  checks: [
    ...works(
      asks('Anyone can open an account', ['POST /accounts', { send: { email: ada[0], password: ada[1] }, status: 201, that: r => (r.body?.email === ada[0] && Number.isInteger(r.body.id) && Object.keys(r.body).length === 2 ? null : 'The answer should have an id and the email, and nothing else') }]),
      asks('Only a hash is stored', join(ada), [`GET /inspect/${ada[0]}`, { as: STAFF, that: r => (/^\$2[aby]\$/.test(r.body) ? null : `A thief would read “${r.body}”`) }]),
      asks('Trips and quotes are open to everyone', ['GET /trips', { has: [{ id: 1 }, { id: 2 }, { id: 3 }] }], ['GET /trips/2', { has: { to: 'Westry' } }], ['POST /trips/1/quote', { send: travellers(40, 10), has: { total: 15 } }], ['GET /trips/1/quote?ages=40', { has: { total: 10 } }]),
      asks('Booking needs a login', book(undefined, 1, 1, 401), join(ada), book(ada, 1, 1)),
      asks('A booking belongs to whoever made it', join(ada), ['POST /trips/1/bookings', { as: ada, send: travellers(40, 10), status: 201, body: { id: 1, tripId: 1, email: ada[0], seats: 2, total: 15, status: 'BOOKED' } }], ['GET /bookings', { as: ada, has: [{ id: 1, email: ada[0] }] }]),
      asks('Staff can add and cancel trips', ['POST /trips', { as: STAFF, send: TRIP, status: 201, has: { id: 4, seatsLeft: 60 } }], ['DELETE /trips/4', { as: STAFF, status: 204 }]),
      asks('Travellers can’t', join(ada), ['POST /trips', { as: ada, send: TRIP, status: 403 }], ['DELETE /trips/3', { as: ada, status: 403 }], ['DELETE /trips/3', { status: 401 }]),
    ),
    ...careful(
      asks('You only see your own bookings', join(ada), join(bo), book(ada, 1, 2), book(bo, 1, 1), ['GET /bookings', { as: bo, has: [{ id: 2, email: bo[0] }] }], ['GET /bookings/1', { as: bo, status: 404 }], ['GET /bookings/1', { as: ada, has: { seats: 2 } }]),
      asks('Nobody can cancel or move somebody else’s', join(ada), join(bo), book(ada, 1, 2), ['POST /bookings/1/cancel', { as: bo, status: 404 }], ['POST /bookings/1/move', { as: bo, send: { tripId: 2 }, status: 404 }], left(1, 118), ['POST /bookings/1/cancel', { as: ada, has: { status: 'CANCELLED' } }], left(1, 120)),
      asks('A trip’s bookings are for staff only', join(ada), book(ada, 1, 1), ['GET /trips/1/bookings', { status: 401 }], ['GET /trips/1/bookings', { as: ada, status: 403 }], ['GET /trips/1/bookings', { as: STAFF, has: [{ id: 1, email: ada[0] }] }]),
      asks('One email, one account', join(ada), ['POST /accounts', { send: { email: 'ADA@Example.com', password: 'something-else' }, status: 409, that: r => (r.body?.error ? null : 'The answer should be a Problem, with "error" and "fields"') }]),
      asks('Weak passwords and strange emails are refused', ['POST /accounts', { send: { email: ada[0], password: 'short' }, status: 400 }], ['POST /accounts', { send: { email: 'ada', password: ada[1] }, status: 400 }], ['POST /accounts', { send: { email: ada[0] }, status: 400 }]),
      asks('Nobody can make themselves staff', ['POST /accounts', { send: { email: ada[0], password: ada[1], role: 'STAFF' }, status: [201, 400] }], ['DELETE /trips/3', { as: ada, status: [401, 403] }]),
      asks('A wrong password is a 401', join(ada), ['GET /bookings', { as: [ada[0], 'blue-train-8'], status: 401 }]),
      { ...asks('The staff password comes from the environment', ['DELETE /trips/3', { as: STAFF, status: 401 }], ['DELETE /trips/3', { as: [STAFF[0], 'from-the-server'], status: 204 }]), settings: { STAFF_PASSWORD: 'from-the-server' } },
    ),
    ...tidy(
      ['Who may do what is written in one place', (code, files) => Object.entries(files).every(([name, text]) => name === 'SecurityConfig.java' || !/hasRole|requestMatchers|== Role\.STAFF/.test(text)), 'Keep all rules about roles in `SecurityConfig`.'],
      ['The list of rules ends with a shut door', code => /anyRequest\(\)\s*\.\s*(authenticated|denyAll)\(\)/.test(code), 'End with `.anyRequest().authenticated()`, so that whatever you forget stays shut.'],
      ['Whose booking it is comes from the login', (code, files) => /Principal|Authentication/.test(files['BookingController.java'] ?? '') && !/email/i.test(files['NewBooking.java'] ?? ''), 'Take the email from `Principal me`, never from what was sent.'],
    ),
  ],
  hints: ['`AccountService` can do both jobs: register people, and `implements UserDetailsService` for Spring. Store emails in lower case with `email.toLowerCase()`.', 'The first rule that fits counts. So `GET /trips/*/bookings` for staff has to come **before** `GET /trips/**` for everyone.', 'Give every method of `BookingService` the email of whoever is asking. Then `find(email, id)` can use `.filter(booking -> booking.getOwner().getEmail().equals(email))`, and cancelling and moving are safe too.'],
  takeaway: 'Strangers can look, travellers can book, staff can run the railway. And no password can be stolen from you, because you don’t have any.',
}

const OPEN = `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            // your rules

            .anyRequest().authenticated())
        .build();
  }
}
`
const withRules = (...rules) => OPEN.replace('            // your rules\n\n', rules.map(r => `            ${r}\n`).join(''))

const test = {
  questions: [
    ask('Why isn’t it enough to store passwords in capital letters, or backwards?', ['Whoever steals the table can turn them back', 'It takes too much space', 'Users couldn’t log in any more', 'Databases can’t store them'], 'A hash can’t be turned back. All a thief can do is guess, and that’s slow with bcrypt.'),
    ask('You encode the same password twice with bcrypt. What do you get?', ['Two different texts, and `matches` accepts both', 'The same text twice', 'An error the second time', 'The password itself'], 'A random part, the salt, is mixed in. So equal passwords don’t look equal in the table.'),
    ask('What’s the difference between 401 and 403?', ['401: I don’t know who you are. 403: I know, and you may not.', '401: wrong address. 403: wrong password.', 'There’s none, both mean “refused”', '401 is for GET, 403 for POST'], 'With 401, logging in can help. With 403 it can’t.'),
    ask('A rule for `/trips/**` stands above a rule for `/trips/*/bookings`. What happens with `GET /trips/3/bookings`?', ['The first rule decides, and the second is never asked', 'The more exact rule decides', 'Both must allow it', 'The app doesn’t start'], 'Rules are read from top to bottom. Put the exact ones first.'),
    ask('Why end the rules with `.anyRequest().authenticated()`?', ['Everything you forgot stays shut', 'It makes logins faster', 'Without it nobody could log in', 'It turns off CSRF'], 'New addresses are then safe from the first day, even if nobody thinks of a rule for them.'),
    ask('Ada is logged in, and asks for `/orders/42`, which is Bo’s. What’s the best answer?', ['404', '200 with the order', '403 with the owner’s name', '500'], '404 doesn’t even tell Ada that order 42 exists.'),
    ask('Where should a controller find out who’s asking?', ['From `Principal`, which comes from the login', 'From a field in the JSON that was sent', 'From a parameter such as `?user=ada`', 'From the id of the last booking'], 'Everything in the request itself can be made up. The login has been checked.'),
    ask('What does `loadUserByUsername` have to do?', ['Find the account, and hand back its name, hash and roles', 'Compare the password with the hash', 'Send the user a cookie', 'Create the account if it’s missing'], 'Comparing is Spring’s job. You only say who there is.'),
    ask('The website hides the button “Cancel trip” from travellers. Is that enough?', ['No, anyone can send the request without the button', 'Yes, what can’t be seen can’t be used', 'Yes, if the button is hidden with CSS', 'Only for `DELETE` requests'], 'The server has to check every request. The website is only a help.'),
    ask('Where does the password of the live database belong?', ['In the server’s environment', 'In `application.properties`, on GitHub', 'In a comment, so that the team finds it', 'In the controller'], 'Code gets copied, shared and published. Secrets shouldn’t travel with it.'),
    ask('Somebody types an email that has no account. What should the login answer?', ['The same as for a wrong password', '“This email doesn’t exist”', '“Did you mean ada@example.com?”', '404'], 'Otherwise strangers can find out who your customers are, one email at a time.'),
  ],
  tasks: [
    { name: 'The workshop', file: 'SecurityConfig.java', task: 'Write the rules. Everyone may `GET /parts` and everything below it. Only `STAFF` may use `/orders` and everything below it, with any method. All else needs a login.', starter: OPEN, solution: withRules('.requestMatchers(HttpMethod.GET, "/parts/**").permitAll()', '.requestMatchers("/orders/**").hasRole("STAFF")'), given: [people, file('Workshop.java', `@RestController
class Workshop {
  @GetMapping("/parts") String parts() { return "bolts"; }
  @GetMapping("/parts/{id}") String part(@PathVariable int id) { return "bolt " + id; }
  @PostMapping("/parts") String add() { return "added"; }
  @GetMapping("/orders") String orders() { return "orders"; }
  @PostMapping("/orders/{id}") String order(@PathVariable int id) { return "order " + id; }
}
`)], tests: [asks('Everyone may look at parts', ['GET /parts', { body: 'bolts' }], ['GET /parts/3', { body: 'bolt 3' }]), asks('Adding parts needs a login', ['POST /parts', { status: 401 }], ['POST /parts', { as: ADA, body: 'added' }]), asks('Orders are for staff', ['GET /orders', { as: GUARD, body: 'orders' }], ['POST /orders/2', { as: GUARD, body: 'order 2' }]), asks('Ada may not see them', ['GET /orders', { as: ADA, status: 403 }], ['POST /orders/2', { as: ADA, status: 403 }]), asks('Strangers neither', ['GET /orders', { status: 401 }])] },
    { name: 'Lockers with a code', task: 'Finish `LockerService`. `lock` keeps a hash of the code, made with the `PasswordEncoder`. `open` returns `true` only for the right code. A locker that was never locked opens with nothing: `false`.', starter: `@Service
class LockerService {
  private final Map<Integer, String> codes = new HashMap<>();

  void lock(int number, String code) {

  }

  boolean open(int number, String code) {
    return false;
  }

  String stored(int number) {
    return codes.get(number);
  }
}
`, solution: `@Service
class LockerService {
  private final PasswordEncoder encoder;
  private final Map<Integer, String> codes = new HashMap<>();

  LockerService(PasswordEncoder encoder) {
    this.encoder = encoder;
  }

  void lock(int number, String code) {
    codes.put(number, encoder.encode(code));
  }

  boolean open(int number, String code) {
    return codes.containsKey(number) && encoder.matches(code, codes.get(number));
  }

  String stored(int number) {
    return codes.get(number);
  }
}
`, given: [file('LockerController.java', `@Configuration
class PasswordConfig {
  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }
}

@RestController
@RequestMapping("/lockers/{number}")
class LockerController {
  private final LockerService lockers;

  LockerController(LockerService lockers) {
    this.lockers = lockers;
  }

  @PostMapping("/lock")
  void lock(@PathVariable int number, @RequestParam String code) { lockers.lock(number, code); }

  @PostMapping("/open")
  boolean open(@PathVariable int number, @RequestParam String code) { return lockers.open(number, code); }

  @GetMapping
  String stored(@PathVariable int number) { return lockers.stored(number); }
}
`)], tests: [asks('The right code opens it', ['POST /lockers/3/lock?code=4711', {}], ['POST /lockers/3/open?code=4711', { body: true }]), asks('A wrong one doesn’t', ['POST /lockers/3/lock?code=4711', {}], ['POST /lockers/3/open?code=4712', { body: false }]), asks('The code itself isn’t stored', ['POST /lockers/3/lock?code=4711', {}], ['GET /lockers/3', { that: r => (/^\$2[aby]\$/.test(r.body) ? null : `The locker stores “${r.body}”`) }]), asks('A locker that was never locked', ['POST /lockers/9/open?code=1', { body: false }])] },
    { name: 'My notes', file: 'NoteController.java', task: 'Handle `POST /notes?text=…`, which keeps a note for whoever is logged in, and answers with it. `GET /notes` lists only your own notes, oldest first, and `DELETE /notes/{id}` deletes one of yours with 204. Somebody else’s is a 404.', starter: `@RestController
@RequestMapping("/notes")
class NoteController {
  private final NoteRepository notes;

  NoteController(NoteRepository notes) {
    this.notes = notes;
  }

}
`, solution: `@RestController
@RequestMapping("/notes")
class NoteController {
  private final NoteRepository notes;

  NoteController(NoteRepository notes) {
    this.notes = notes;
  }

  @PostMapping
  Note add(@RequestParam String text, Principal me) {
    return notes.save(new Note(me.getName(), text));
  }

  @GetMapping
  List<Note> mine(Principal me) {
    return notes.findByOwnerOrderById(me.getName());
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(@PathVariable Long id, Principal me) {
    Note note = notes.findById(id)
        .filter(n -> n.getOwner().equals(me.getName()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    notes.delete(note);
  }
}
`, given: [file('Note.java', `@Entity
class Note {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String owner;
  private String text;

  protected Note() {}

  Note(String owner, String text) {
    this.owner = owner;
    this.text = text;
  }

  public Long getId() { return id; }
  public String getOwner() { return owner; }
  public String getText() { return text; }
}

interface NoteRepository extends JpaRepository<Note, Long> {
  List<Note> findByOwnerOrderById(String owner);
}
`), people, LOCKED], tests: [asks('A note belongs to whoever wrote it', ['POST /notes?text=Oil', { as: ADA, body: { id: 1, owner: 'ada', text: 'Oil' } }]), asks('Everyone sees their own', ['POST /notes?text=Oil', { as: ADA }], ['POST /notes?text=Bolts', { as: GUARD }], ['POST /notes?text=Tea', { as: ADA }], ['GET /notes', { as: ADA, has: [{ text: 'Oil' }, { text: 'Tea' }] }], ['GET /notes', { as: GUARD, has: [{ text: 'Bolts' }] }]), asks('Ada can delete hers', ['POST /notes?text=Oil', { as: ADA }], ['DELETE /notes/1', { as: ADA, status: 204 }], ['GET /notes', { as: ADA, body: [] }]), asks('Bo can’t', ['POST /notes?text=Oil', { as: ADA }], ['DELETE /notes/1', { as: GUARD, status: [401, 404] }], ['GET /notes', { as: ADA, has: [{ text: 'Oil' }] }])] },
    { name: 'Log in as a driver', file: 'DriverLogin.java', task: 'Write a service that implements `UserDetailsService`. It finds a `Driver` by their badge, which is the username. Drivers have the role `DRIVER`. If `isRetired()` is `true`, act as if there’s no such driver.', starter: `@Service
class DriverLogin implements UserDetailsService {
  private final DriverRepository drivers;

  DriverLogin(DriverRepository drivers) {
    this.drivers = drivers;
  }

  @Override
  public UserDetails loadUserByUsername(String badge) {
    throw new UsernameNotFoundException(badge);
  }
}
`, solution: `@Service
class DriverLogin implements UserDetailsService {
  private final DriverRepository drivers;

  DriverLogin(DriverRepository drivers) {
    this.drivers = drivers;
  }

  @Override
  public UserDetails loadUserByUsername(String badge) {
    Driver driver = drivers.findById(badge)
        .filter(d -> !d.isRetired())
        .orElseThrow(() -> new UsernameNotFoundException(badge));
    return User.withUsername(driver.getBadge()).password(driver.getPassword()).roles("DRIVER").build();
  }
}
`, given: [file('Driver.java', `@Entity
class Driver {
  @Id
  private String badge;
  private String password; // a hash
  private boolean retired;

  protected Driver() {}

  Driver(String badge, String password, boolean retired) {
    this.badge = badge;
    this.password = password;
    this.retired = retired;
  }

  public String getBadge() { return badge; }
  public String getPassword() { return password; }
  public boolean isRetired() { return retired; }
}

interface DriverRepository extends JpaRepository<Driver, String> {}

@Component
class Seed implements CommandLineRunner {
  private final DriverRepository drivers;
  private final PasswordEncoder encoder;

  Seed(DriverRepository drivers, PasswordEncoder encoder) {
    this.drivers = drivers;
    this.encoder = encoder;
  }

  public void run(String... args) {
    drivers.save(new Driver("D7", encoder.encode("whistle"), false));
    drivers.save(new Driver("D1", encoder.encode("steam"), true));
  }
}
`), file('Cab.java', `@Configuration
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
        .authorizeHttpRequests(auth -> auth.anyRequest().hasRole("DRIVER"))
        .build();
  }
}

@RestController
class Cab {
  @GetMapping("/cab")
  String cab(Principal me) {
    return "Good morning, " + me.getName();
  }
}
`)], tests: [asks('D7 may drive', ['GET /cab', { as: ['D7', 'whistle'], body: 'Good morning, D7' }]), asks('Not with a wrong password', ['GET /cab', { as: ['D7', 'steam'], status: 401 }]), asks('D1 has retired', ['GET /cab', { as: ['D1', 'steam'], status: 401 }]), asks('Nobody knows D9', ['GET /cab', { as: ['D9', 'whistle'], status: 401 }]), status('Without a login the cab is shut', 'GET /cab', 401)] },
  ],
}

export default { lessons: { ...lessons, ...more }, build, test }
