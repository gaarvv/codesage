// Module 7: who is asking, and what they may do.
import { ask, asks, gives, status } from '../../checks.js'
import { travel } from '../../film.js'
import { lessons as more } from './doors.js'
import { file } from './parts.js'
import build from './porter/build.js'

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

const TEACHER = ['cleo', 'chalk-dust']
/** A message to the bank’s door, with its signature. */
const bank = (message, signature, wants) => ['POST /bank/paid', { send: message, headers: { 'Content-Type': 'text/plain', 'X-Signature': signature }, ...wants }]
const SEAL_41 = 'a47c230203a9b34abb4a88858f3530a3890b261198a9062ccdac239123ec3efb'
const SEAL_CITY = '9ba1c3e92e713b75788b892a56e603c8c868d563e412fa5582505f3617204d81'
const PLAIN_41 = '42a7a40a4861b8f82b05e7e9ab93125de95114811aeb74d32c6dbddfc4effacd'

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
    ask('`print()` calls `letter("bo")` in the same class, and `letter` has a `@PreAuthorize`. Is the rule checked?', ['No, only calls from outside go past the guard', 'Yes, the rule belongs to the method', 'Yes, but only in a `@Service`', 'The app doesn’t start'], 'Spring puts the guard around the object. Whoever is already inside doesn’t meet it.'),
    ask('A login works with a cookie. Why does each form also need a secret of its own?', ['The browser sends the cookie, even if another website sent the form', 'Cookies can be read by everybody', 'Without it the password isn’t encrypted', 'So that the form can’t be sent twice'], 'The other website can make the browser send a form, but it can’t read your secret. That’s CSRF.'),
    ask('What does CORS protect you from?', ['Other websites that want to read answers in your visitors’ browsers', 'Programs like curl that call your server', 'Passwords that are too short', 'Too many requests at once'], 'It’s a rule for browsers. Curl doesn’t ask, so CORS never replaces a login.'),
    ask('What can somebody do who finds one of your JWTs, but not your key?', ['Read it, and use it until it ends', 'Nothing at all, as it’s encrypted', 'Write another name into it', 'Make new ones for ever'], 'It’s signed, not secret. So it should end soon, and never go into a log.'),
    ask('Why compare two signatures with `MessageDigest.isEqual`, and not with `equals`?', ['`equals` stops at the first difference, and the time gives that away', '`equals` doesn’t work with text', '`isEqual` also checks the end', 'It’s shorter'], 'Measure often enough, and you can guess the signature letter by letter.'),
    ask('An address that’s open to all answers 401, but only when something breaks in it. What’s the reason?', ['The error is shown at `/error`, and that address needs a login', 'The database wants a password', 'The visitor has typed a wrong password', '`permitAll()` only works for `GET`'], 'The 401 hides the real problem. The log still has it. Let everybody see `/error`.'),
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
    { name: 'School reports', file: 'Reports.java', task: 'Guard the methods. `of` is for the pupil whose report it is, and for the role `TEACHER`. Only a `TEACHER` may `write`. The rules for methods are already turned on.', starter: `@Service
class Reports {
  private final Map<String, String> reports = new TreeMap<>(Map.of("ada", "Very good at maths.", "bo", "Talks a lot."));

  String of(String pupil) {
    return reports.get(pupil);
  }

  String write(String pupil, String text) {
    reports.put(pupil, text);
    return text;
  }
}
`, solution: `@Service
class Reports {
  private final Map<String, String> reports = new TreeMap<>(Map.of("ada", "Very good at maths.", "bo", "Talks a lot."));

  @PreAuthorize("#pupil == authentication.name or hasRole('TEACHER')")
  String of(String pupil) {
    return reports.get(pupil);
  }

  @PreAuthorize("hasRole('TEACHER')")
  String write(String pupil, String text) {
    reports.put(pupil, text);
    return text;
  }
}
`, given: [file('School.java', `@Configuration
@EnableMethodSecurity
class School {
  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  UserDetailsService people(PasswordEncoder encoder) {
    return new InMemoryUserDetailsManager(
        User.withUsername("ada").password(encoder.encode("blue-train")).roles("PUPIL").build(),
        User.withUsername("cleo").password(encoder.encode("chalk-dust")).roles("TEACHER").build());
  }

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
        .build();
  }
}

@RestController
@RequestMapping("/reports/{pupil}")
class ReportController {
  private final Reports reports;

  ReportController(Reports reports) {
    this.reports = reports;
  }

  @GetMapping
  String read(@PathVariable String pupil) { return reports.of(pupil); }

  @PutMapping
  String write(@PathVariable String pupil, @RequestParam String text) { return reports.write(pupil, text); }
}
`)], tests: [asks('Ada reads her own report', ['GET /reports/ada', { as: ADA, body: 'Very good at maths.' }]), asks('But not Bo’s', ['GET /reports/bo', { as: ADA, status: 403 }]), asks('Cleo teaches, and reads them all', ['GET /reports/ada', { as: TEACHER, body: 'Very good at maths.' }], ['GET /reports/bo', { as: TEACHER, body: 'Talks a lot.' }]), asks('Cleo writes one', ['PUT /reports/bo?text=Listens now.', { as: TEACHER, body: 'Listens now.' }], ['GET /reports/bo', { as: TEACHER, body: 'Listens now.' }]), asks('Ada doesn’t write her own', ['PUT /reports/ada?text=A genius.', { as: ADA, status: 403 }], ['GET /reports/ada', { as: ADA, body: 'Very good at maths.' }])] },
    { name: 'Is it really the bank?', file: 'BankSeal.java', task: 'The bank signs each message: HmacSHA256 of the whole text, with a key that only the two of you know, written with `HexFormat.of().formatHex(…)`. Finish `fits`, which says whether a signature is the right one for a message.', starter: `@Component
class BankSeal {
  private final SecretKeySpec key;

  BankSeal(@Value("\${bank.key}") String secret) {
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  boolean fits(String message, String signature) throws GeneralSecurityException {
    return true;
  }
}
`, solution: `@Component
class BankSeal {
  private final SecretKeySpec key;

  BankSeal(@Value("\${bank.key}") String secret) {
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  boolean fits(String message, String signature) throws GeneralSecurityException {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(key);
    String right = HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
    return MessageDigest.isEqual(right.getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8));
  }
}
`, given: [file('BankDoor.java', `@Configuration
class SecurityConfig {
  /** The bank has no account here. Its signature is the proof. */
  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
        .build();
  }
}

@RestController
class BankDoor {
  private final BankSeal seal;
  private final List<String> paid = new ArrayList<>();

  BankDoor(BankSeal seal) {
    this.seal = seal;
  }

  @PostMapping("/bank/paid")
  ResponseEntity<String> paid(@RequestBody String message, @RequestHeader("X-Signature") String signature) throws GeneralSecurityException {
    if (!seal.fits(message, signature)) {
      return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("That wasn't the bank.");
    }
    paid.add(message);
    return ResponseEntity.ok("Thank you.");
  }

  @GetMapping("/paid")
  List<String> all() { return paid; }
}
`), file('application.properties', 'bank.key=between-you-and-the-bank\n')], tests: [
      asks('A message from the bank', bank('ticket 41', SEAL_41, { body: 'Thank you.' }), ['GET /paid', { body: ['ticket 41'] }]),
      asks('Another one, with letters from abroad', bank('Zürich, 12 €', SEAL_CITY, { body: 'Thank you.' })),
      asks('Somebody has changed the number', bank('ticket 42', SEAL_41, { status: 401 }), ['GET /paid', { body: [] }]),
      asks('Somebody has made a signature up', bank('ticket 41', 'f00d', { status: 401 })),
      asks('A signature without a key', bank('ticket 41', PLAIN_41, { status: 401 })),
    ] },
    { name: 'The station that isn’t there', file: 'SecurityConfig.java', task: 'Everybody may look at a station, without a login. For a station that doesn’t exist, visitors should get a 404, but they’re asked for a password. The controller is fine. Mend the rules, and let nothing else through.', starter: `@Configuration
class SecurityConfig {
  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/stations/**").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`, solution: `@Configuration
class SecurityConfig {
  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/stations/**", "/error").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`, given: [people, file('Stations.java', `@RestController
class Stations {
  private final Map<String, String> places = Map.of("calder", "By the river");

  @GetMapping("/stations/{name}")
  String place(@PathVariable String name) {
    if (!places.containsKey(name)) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    return places.get(name);
  }

  @GetMapping("/staff")
  String staff() { return "The keys are under the mat."; }
}
`)], tests: [status('No such station: 404', 'GET /stations/atlantis', 404), gives('The others are still there', 'GET /stations/calder', 'By the river'), status('The staff page stays shut', 'GET /staff', 401), asks('Somebody with a login gets in', ['GET /staff', { as: GUARD, body: 'The keys are under the mat.' }]), asks('With a login, it’s a 404 as well', ['GET /stations/atlantis', { as: ADA, status: 404 }])] },
  ],
}

export default { lessons: { ...lessons, ...more }, build, test }
