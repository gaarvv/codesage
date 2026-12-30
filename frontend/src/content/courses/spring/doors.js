// The newer stops of module 9: rules on methods, logins in a browser, other websites, links and tokens
// that nobody can change, and a 401 that isn't true.
import { asks, browses, telling } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'

/** Who can log in. Each is [name, password, role]. */
const crowd = (...all) => file('People.java', `@Configuration
class People {

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  UserDetailsService users(PasswordEncoder encoder) {
    return new InMemoryUserDetailsManager(
${all.map(([name, password, role]) => `        User.withUsername("${name}").password(encoder.encode("${password}")).roles("${role}").build()`).join(',\n')});
  }
}
`)
const ADA = ['ada', 'blue-train']
const BO = ['bo', 'red-signal']
const DOC = ['cleo', 'say-aah']
const login = ([username, password], more) => ['POST /login', { form: { username, password }, token: true, status: 302, goes: '/', ...more }]
const SHOP = 'https://shop.example'
const EVIL = 'https://win-a-weekend.example'
/** A door that only accepts tokens. */
const TOKENS_ONLY = `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`
/** What a browser asks before it sends something unusual. */
const may = (method, headers) => ({ 'Access-Control-Request-Method': method, ...(headers && { 'Access-Control-Request-Headers': headers }) })
const allows = (reply, who = SHOP) => (reply.headers['access-control-allow-origin'] === who ? null : `The answer should have the header Access-Control-Allow-Origin: ${who}, but ${reply.headers['access-control-allow-origin'] ? `it’s ${reply.headers['access-control-allow-origin']}` : 'it’s missing'}. So the browser throws the answer away.`)
/** What’s written in the middle part of a token. */
const inside = token => { try { return JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) } catch { return null } }
const forged = (token, change) => { const [head, , sign] = token.split('.'); return [head, btoa(JSON.stringify({ ...inside(token), ...change })).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''), sign].join('.') }

export const lessons = {
  'spring-guard': {
    mode: 'write',
    story: 'Once a year, each driver sees the doctor. Only they and the doctor may read the file, and `/checkups/ada` is well guarded. Then somebody added a page for the printer, `/print/ada`. It uses the same class, and nobody thought of a rule.',
    learn: [
      'A `SecurityFilterChain` stands at the front door. It knows addresses, and nothing else. The same method can be reached through a second address, a nightly job or a message, and then nobody asks.',
      'So put the rule where the secret is: `@PreAuthorize("hasRole(\'DOCTOR\')")` above the method. Nobody gets in without it, whichever way they came.',
      'The text is a small language of its own. `#driver` is the parameter with that name, and `authentication.name` is whoever is logged in. You can join them with `==`, `and`, `or`.',
      'Sometimes you only know whose thing it is when you have it. `@PostAuthorize` runs the method first and then looks at `returnObject`. If the answer is no, nobody gets to see the result.',
      'Don’t forget `@EnableMethodSecurity` on a configuration class. Without it, the rules are just decoration, and nothing warns you.',
      'It’s done with a proxy, as with `@Transactional`. So a call from another method of the **same** class isn’t checked.',
    ],
    used: 'Large companies use both. The front door keeps strangers out of whole areas, and the method decides about each single thing. Tests then ask each method as a stranger, as a guest and as staff, so that nobody can lose a rule by accident.',
    example: `@Configuration
@EnableMethodSecurity
class MethodRules {}

record Recipe(String cook, String text) {}

@Service
class Kitchen {
  private final Map<Integer, Recipe> recipes = new HashMap<>(
      Map.of(1, new Recipe("ada", "Soup"), 2, new Recipe("bo", "Cake")));

  @PreAuthorize("hasRole('CHEF') or #cook == authentication.name")
  public List<Recipe> of(String cook) {
    return recipes.values().stream().filter(r -> r.cook().equals(cook)).toList();
  }

  @PostAuthorize("returnObject.cook == authentication.name")
  public Recipe one(int id) {
    return recipes.get(id);
  }
}`,
    visual: travel(['caller', 'the rule', 'of() and one()'],
      [12, 0, 'of("bo"), by Ada', 'Ada wants Bo’s recipes. It doesn’t matter which address she came from.'],
      [12, 1, '"bo" == "ada"?', 'She’s no `CHEF`, and `#cook` isn’t her name.', { tone: 'bad' }],
      [12, 0, 'Access Denied', 'So the method doesn’t even begin. In a browser, that’s a 403.', { tone: 'bad' }],
      [17, 0, 'one(2), by Ada', 'Whose recipe is number 2? The parameter doesn’t say.'],
      [[18, 19], 2, 'Recipe[bo, Cake]', 'So the method runs, and gets it.'],
      [17, 1, 'returnObject.cook = bo', 'Only now does the rule look at the result. It isn’t hers, so she never sees it.', { tone: 'bad' }],
    ),
    task: 'Turn on rules for methods. Then guard `Checkups`: a file is for the driver it’s about and for the `DOCTOR`, only the `DOCTOR` may `add` something, and a letter is only for the person it’s addressed to.',
    file: 'Checkups.java',
    starter: `@Configuration
class MethodRules {}

record Letter(String to, String text) {}

@Service
class Checkups {
  private final Map<String, List<String>> files = new HashMap<>();
  private final List<Letter> letters = List.of(
      new Letter("ada", "All is well. See you in a year."),
      new Letter("bo", "Please bring your glasses."));

  Checkups() {
    files.put("ada", new ArrayList<>(List.of("Eyes: fine")));
    files.put("bo", new ArrayList<>(List.of("Eyes: needs glasses")));
  }

  public List<String> of(String driver) {
    return files.get(driver);
  }

  public void add(String driver, String line) {
    files.get(driver).add(line);
  }

  public Letter letter(int number) {
    return letters.get(number - 1);
  }
}
`,
    solution: `@Configuration
@EnableMethodSecurity
class MethodRules {}

record Letter(String to, String text) {}

@Service
class Checkups {
  private final Map<String, List<String>> files = new HashMap<>();
  private final List<Letter> letters = List.of(
      new Letter("ada", "All is well. See you in a year."),
      new Letter("bo", "Please bring your glasses."));

  Checkups() {
    files.put("ada", new ArrayList<>(List.of("Eyes: fine")));
    files.put("bo", new ArrayList<>(List.of("Eyes: needs glasses")));
  }

  @PreAuthorize("hasRole('DOCTOR') or #driver == authentication.name")
  public List<String> of(String driver) {
    return files.get(driver);
  }

  @PreAuthorize("hasRole('DOCTOR')")
  public void add(String driver, String line) {
    files.get(driver).add(line);
  }

  @PostAuthorize("returnObject.to == authentication.name")
  public Letter letter(int number) {
    return letters.get(number - 1);
  }
}
`,
    given: [crowd([...ADA, 'DRIVER'], [...BO, 'DRIVER'], [...DOC, 'DOCTOR']), file('SecurityConfig.java', `@Configuration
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
`), file('CheckupController.java', `@RestController
class CheckupController {
  private final Checkups checkups;

  CheckupController(Checkups checkups) {
    this.checkups = checkups;
  }

  @GetMapping("/checkups/{driver}")
  List<String> read(@PathVariable String driver) {
    return checkups.of(driver);
  }

  @PostMapping("/checkups/{driver}")
  void add(@PathVariable String driver, @RequestParam String line) {
    checkups.add(driver, line);
  }

  @GetMapping("/letters/{number}")
  Letter letter(@PathVariable int number) {
    return checkups.letter(number);
  }
}

/** The new page for the printer. */
@RestController
class PrintController {
  private final Checkups checkups;

  PrintController(Checkups checkups) {
    this.checkups = checkups;
  }

  @GetMapping("/print/{driver}")
  String print(@PathVariable String driver) {
    return driver + ": " + String.join(", ", checkups.of(driver));
  }
}
`)],
    tests: [
      asks('Ada reads her own file', ['GET /checkups/ada', { as: ADA, body: ['Eyes: fine'] }]),
      asks('But not Bo’s', ['GET /checkups/bo', { as: ADA, status: 403 }]),
      asks('The printer’s page is shut in the same way', ['GET /print/bo', { as: ADA, status: 403 }], ['GET /print/ada', { as: ADA, body: 'ada: Eyes: fine' }]),
      asks('The doctor reads all files, and writes in them', ['POST /checkups/ada?line=Ears: fine', { as: DOC }], ['GET /checkups/ada', { as: DOC, body: ['Eyes: fine', 'Ears: fine'] }]),
      asks('Nobody writes in their own file', ['POST /checkups/bo?line=Eyes: fine', { as: BO, status: 403 }], ['GET /checkups/bo', { as: BO, body: ['Eyes: needs glasses'] }]),
      asks('A letter is only for the person it’s addressed to', ['GET /letters/2', { as: BO, has: { text: 'Please bring your glasses.' } }], ['GET /letters/2', { as: ADA, status: 403 }], ['GET /letters/2', { as: DOC, status: 403 }]),
    ],
    hints: ['`@EnableMethodSecurity` goes above `class MethodRules`. Without it, all the others do nothing.', 'Above `of`: `@PreAuthorize("hasRole(\'DOCTOR\') or #driver == authentication.name")`. Above `add`, the first half is enough.', 'The number of a letter doesn’t say whose it is. So look at the result: `@PostAuthorize("returnObject.to == authentication.name")`.'],
    takeaway: 'A rule at the door guards an address. A rule at the method guards the thing itself.',
  },

  'spring-cookie': {
    mode: 'write',
    story: '“Win a weekend by the sea! Click here!” Forty passengers clicked. None of them won anything, but each of them had bought a ticket to Lakeside. They hadn’t even left the page.',
    learn: [
      'Nobody wants to type a password for each click. So with `.formLogin(…)`, people log in once, and the server remembers them in a **session**. The browser gets the number of that session as a **cookie**, `JSESSIONID`.',
      'From then on, the browser sends the cookie with **every** request to your server, all by itself. It doesn’t matter who has written the page that the request comes from. That’s the hole.',
      'A hidden form on another website can so press the buttons of yours. This is called **cross-site request forgery**, or CSRF.',
      'The way out is a second secret. With `csrf.spa()`, Spring puts it into a cookie that your own page can read, `XSRF-TOKEN`. Your JavaScript copies it into the header `X-XSRF-TOKEN`. Other websites can’t read your cookies, so they don’t know it.',
      'Only requests that change something are checked. So a `GET` must never change anything, or it’s open to everyone.',
      'The bank’s server has no cookie and no session. It’s fine to leave its address out, with `ignoringRequestMatchers`. It has to prove in another way who it is, as you’ll see in two stops.',
    ],
    used: 'All websites with a login work like this. That’s why so many tutorials start with `csrf.disable()`: it makes the 403 go away. In a review, somebody has to ask then: does the browser send the login all by itself? If so, it has to stay on.',
    example: `@Configuration
class LibrarySecurity {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .formLogin(Customizer.withDefaults())
        .csrf(csrf -> csrf
            .spa()
            .ignoringRequestMatchers("/scanner/**"))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error", "/scanner/**").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}`,
    visual: travel(['your page', 'another website', 'browser', 'the door'],
      [7, 2, 'JSESSIONID=8A1F…', 'Ada logs in. Her browser keeps the number of the session.'],
      [9, 2, 'XSRF-TOKEN=c41b…', 'It gets a second cookie as well. Only your own page can read this one.'],
      [9, 0, 'X-XSRF-TOKEN: c41b…', 'Ada borrows a book. Your page copies the secret into a header.'],
      [9, 3, 'both fit', 'The session is right, and so is the secret.', { tone: 'good' }],
      [9, 1, 'a hidden form', 'Now she’s on another website. It sends a form to your server.'],
      [9, 2, 'JSESSIONID=8A1F…', 'The browser adds her cookies, as always. But nobody writes the header.'],
      [9, 3, '403', 'The session is right, but the secret is missing.', { tone: 'bad' }],
    ),
    task: 'People should log in with a form, and not send their password each time. Turn the protection against forged requests on. Only the bank’s `POST /bank/paid` works without a login and without the secret, and the offers stay open to everyone.',
    file: 'SecurityConfig.java',
    starter: `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .formLogin(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error", "/offers").permitAll()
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
        .csrf(csrf -> csrf
            .spa()
            .ignoringRequestMatchers("/bank/**"))
        .formLogin(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error", "/offers", "/bank/**").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`,
    given: [crowd([...ADA, 'TRAVELLER'], [...BO, 'STAFF']), file('TicketController.java', `@RestController
class TicketController {
  private final List<String> sold = new ArrayList<>();

  @GetMapping("/offers")
  String offers() {
    return "Lakeside, 19 euros";
  }

  @PostMapping("/tickets")
  String buy(@RequestParam String to, Principal me) {
    sold.add(me.getName() + " to " + to);
    return "Have a good trip, " + me.getName();
  }

  @GetMapping("/tickets")
  List<String> mine(Principal me) {
    return sold.stream().filter(s -> s.startsWith(me.getName() + " ")).toList();
  }

  @PostMapping("/bank/paid")
  String paid(@RequestParam int number) {
    return "Thanks for payment " + number;
  }
}
`)],
    tests: [
      telling('This is your own page. Its JavaScript copies the value of the cookie into the header.', browses('Ada logs in, and buys a ticket', ['GET /offers', { body: 'Lakeside, 19 euros' }], login(ADA), ['POST /tickets?to=Westry', { token: true, body: 'Have a good trip, ada' }], ['GET /tickets', { body: ['ada to Westry'] }])),
      telling('The browser sends Ada’s cookies along, but the other website can’t read them.', browses('Another website can’t buy one for her', ['GET /offers', {}], login(ADA), ['POST /tickets?to=Lakeside', { from: EVIL, status: 403 }], ['GET /tickets', { body: [] }])),
      browses('A made-up secret doesn’t help', ['GET /offers', {}], login(ADA), ['POST /tickets?to=Lakeside', { from: EVIL, headers: { 'X-XSRF-TOKEN': 'open-sesame' }, status: 403 }]),
      browses('Without a login, you’re sent to the form', ['GET /tickets', { status: 302, goes: '/login' }]),
      asks('The bank can still tell us who has paid', ['POST /bank/paid?number=7', { body: 'Thanks for payment 7' }]),
    ],
    hints: ['Change the line that says `csrf.disable()`. In the example, it’s lines 8 to 10.', 'The bank needs two things: a rule that lets it in without a login, and `.ignoringRequestMatchers("/bank/**")` so that nobody asks it for the secret.', 'The protection is `.csrf(csrf -> csrf.spa().ignoringRequestMatchers("/bank/**"))`. Then add `"/bank/**"` to the addresses that are open to everyone.'],
    takeaway: 'What a browser sends by itself proves nothing about who pressed the button.',
  },

  'spring-cors': {
    mode: 'write',
    story: 'The new shop is beautiful, and it’s empty. It lives at `shop.example`, your server lives somewhere else, and the browser says: “blocked by CORS policy”. It works with curl. Somebody in the chat writes: “Just allow everything.”',
    learn: [
      'A page may ask any server for anything, but its JavaScript may only read answers from its own **origin**. That’s protocol, host and port together: `https://shop.example`. Otherwise each website could read your mail, with your cookies.',
      'A server can make exceptions. If it answers with `Access-Control-Allow-Origin: https://shop.example`, the browser gives that page the answer. This is **CORS**. It’s the browser that obeys, so curl doesn’t care, and it doesn’t protect your server from anybody.',
      'Before a request that a plain form could never send, the browser asks for permission: with an `OPTIONS` request, the **preflight**. A JSON body or an `Authorization` header is enough for that.',
      'A preflight never has a login. So it has to be answered **before** the rules, or it gets a 401 and the real request is never sent. `.cors(Customizer.withDefaults())` does that, with the bean of the type `CorsConfigurationSource`.',
      'Name the origins, one by one. `*` lets in every website there is. Together with cookies, browsers don’t even accept it.',
    ],
    used: 'As soon as a page and its server have different addresses, everybody gets to know this message. Teams keep the list of origins in the settings, as it’s `http://localhost:5173` at your desk and `https://shop.example` in production.',
    example: `@Configuration
class LibrarySecurity {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .cors(Customizer.withDefaults())
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
        .build();
  }

  @Bean
  CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration readers = new CorsConfiguration();
    readers.setAllowedOrigins(List.of("https://readers.example"));
    readers.setAllowedMethods(List.of("GET", "PUT"));
    readers.setAllowedHeaders(List.of("Authorization"));
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/books/**", readers);
    return source;
  }
}`,
    visual: travel(['readers.example', 'browser', 'the door', 'controller'],
      [18, 0, 'PUT /books/7', 'The page wants to change a book, with a login in the header.'],
      [18, 1, 'OPTIONS /books/7', 'That’s unusual, so the browser asks first: may this page send a PUT?'],
      [[7, 17, 18, 19], 2, 'readers.example: yes', 'Nobody asks for a login yet. The list says that it’s fine.', { tone: 'good' }],
      [10, 3, 'PUT /books/7', 'Now the real request comes, and this one needs a login.', { tone: 'good' }],
      [17, 1, 'OPTIONS, from evil.example', 'Another website tries the same.'],
      [17, 2, '403', 'It isn’t on the list. The real request is never sent.', { tone: 'bad' }],
    ),
    task: 'The page at `https://shop.example` may send `GET` and `POST` to everything below `/api`, with the headers `Authorization` and `Content-Type`. No other website may, and the shop can’t `DELETE` anything.',
    file: 'SecurityConfig.java',
    starter: `@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers(HttpMethod.GET, "/api/offers").permitAll()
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
        .cors(Customizer.withDefaults())
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers(HttpMethod.GET, "/api/offers").permitAll()
            .anyRequest().authenticated())
        .build();
  }

  @Bean
  CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration shop = new CorsConfiguration();
    shop.setAllowedOrigins(List.of("https://shop.example"));
    shop.setAllowedMethods(List.of("GET", "POST"));
    shop.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", shop);
    return source;
  }
}
`,
    given: [crowd([...ADA, 'TRAVELLER'], [...BO, 'STAFF']), file('ShopController.java', `record Order(String to, int seats) {}

@RestController
@RequestMapping("/api")
class ShopController {

  @GetMapping("/offers")
  List<String> offers() {
    return List.of("Lakeside, 19 euros");
  }

  @PostMapping("/orders")
  String order(@RequestBody Order order, Principal me) {
    return order.seats() + " to " + order.to() + " for " + me.getName();
  }

  @DeleteMapping("/orders")
  void deleteAll() {
  }
}
`)],
    tests: [
      asks('The shop can read the offers', ['GET /api/offers', { headers: { Origin: SHOP }, body: ['Lakeside, 19 euros'], that: r => allows(r) }]),
      asks('It may ask before it sends an order', ['OPTIONS /api/orders', { headers: { Origin: SHOP, ...may('POST', 'authorization,content-type') }, that: r => allows(r) }]),
      asks('Then the order comes through', ['POST /api/orders', { headers: { Origin: SHOP }, as: ADA, send: { to: 'Lakeside', seats: 2 }, body: '2 to Lakeside for ada', that: r => allows(r) }], ['POST /api/orders', { headers: { Origin: SHOP }, send: { to: 'Lakeside', seats: 2 }, status: 401 }]),
      asks('Other websites are sent away', ['OPTIONS /api/orders', { headers: { Origin: EVIL, ...may('POST', 'content-type') }, status: 403 }], ['GET /api/offers', { headers: { Origin: EVIL }, status: 403 }]),
      asks('The shop can’t delete anything', ['OPTIONS /api/orders', { headers: { Origin: SHOP, ...may('DELETE') }, status: 403 }]),
      asks('Without a browser, nothing has changed', ['GET /api/offers', { body: ['Lakeside, 19 euros'] }], ['DELETE /api/orders', { as: BO }]),
    ],
    hints: ['You need two things: the line `.cors(Customizer.withDefaults())` in `rules`, and a bean of the type `CorsConfigurationSource`.', 'In the bean, make a `CorsConfiguration` and fill its three lists: `setAllowedOrigins`, `setAllowedMethods` and `setAllowedHeaders`.', 'Then tie it to the addresses: `source.registerCorsConfiguration("/api/**", shop);`. An origin has no slash at its end.'],
    takeaway: 'CORS doesn’t keep anybody out of your server. It tells browsers which pages they may show your answers to.',
  },

  'spring-signed': {
    mode: 'write',
    story: 'The mail with the ticket has a link in it: `/tickets/41.pdf`. It has to work without a login, as people open it at the station, on somebody else’s phone. On Sunday, somebody tried 42. And then 43. And then all the others.',
    learn: [
      'A link can carry its own proof. The server works out a **signature** from what the link says and from a key that only the server knows, and puts it at the end. Later it works it out once more, and compares.',
      'That’s an **HMAC**: `Mac.getInstance("HmacSHA256")`, then `init` with the key, then `doFinal` with the bytes. Change one letter of the text, and a completely different signature comes out. Without the key, nobody can make the right one.',
      'Nothing has to be stored for this. The proof is in the link, and the server only needs its key.',
      'Sign **everything** that matters, with something between the parts. If you glue 1 and 234 together, it’s the same as 12 and 34.',
      'Put an end into it, such as `until`. A link that works for ever is a password that somebody has sent by mail.',
      'Compare with `MessageDigest.isEqual(a, b)`. `equals` stops at the first letter that’s different, and whoever measures the time can find the signature letter by letter.',
      'Signed doesn’t mean secret. Everybody can read what’s in the link. They just can’t change it.',
    ],
    used: 'Links to private files in a cloud, the button “reset my password” and “unsubscribe” in a mail all work like this. When the bank calls your server, it signs its message the same way, so that you know it’s really the bank.',
    example: `@Component
class Vouchers {
  private final SecretKeySpec key;

  Vouchers(@Value("\${vouchers.key}") String secret) {
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  String make(int euros, String guest) throws GeneralSecurityException {
    String text = euros + "|" + guest;
    return text + "|" + sign(text);
  }

  private String sign(String text) throws GeneralSecurityException {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(key);
    byte[] signature = mac.doFinal(text.getBytes(StandardCharsets.UTF_8));
    return Base64.getUrlEncoder().withoutPadding().encodeToString(signature);
  }
}`,
    exampleGiven: [file('application.properties', 'vouchers.key=nobody-will-ever-guess-this-one\n')],
    visual: travel(['guest', 'Vouchers', 'the key'],
      [10, 1, '10|ada', 'The voucher says what it’s worth, and who it’s for.'],
      [[15, 16, 17], 2, '10|ada + the key', 'With the key, this text gives 32 bytes that look like noise.'],
      [[11, 18], 0, '10|ada|kQ3x…', 'Ada gets all of it: the text, and the signature.'],
      [10, 0, '90|ada|kQ3x…', 'She makes a 9 out of the 1. The signature stays, as she can’t work out a new one.'],
      [[15, 16, 17], 1, 'Zp81… ≠ kQ3x…', 'The server signs `90|ada` once more. Something else comes out.', { tone: 'bad' }],
    ),
    task: 'Write `sign`: the signature of a ticket’s number and `until`, as letters that fit into a link. `opens` says whether a link is still good: `until` is in the future, and the signature is the right one.',
    file: 'TicketLinks.java',
    starter: `@Component
class TicketLinks {
  private final SecretKeySpec key;

  TicketLinks(@Value("\${links.key}") String secret) {
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  /** until is a time in seconds, like Instant.now().getEpochSecond(). */
  String sign(int ticket, long until) throws GeneralSecurityException {
    return "trust-me";
  }

  boolean opens(int ticket, long until, String signature) throws GeneralSecurityException {
    return true;
  }
}
`,
    solution: `@Component
class TicketLinks {
  private final SecretKeySpec key;

  TicketLinks(@Value("\${links.key}") String secret) {
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  /** until is a time in seconds, like Instant.now().getEpochSecond(). */
  String sign(int ticket, long until) throws GeneralSecurityException {
    String text = ticket + "|" + until;
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(key);
    byte[] signature = mac.doFinal(text.getBytes(StandardCharsets.UTF_8));
    return Base64.getUrlEncoder().withoutPadding().encodeToString(signature);
  }

  boolean opens(int ticket, long until, String signature) throws GeneralSecurityException {
    if (until <= Instant.now().getEpochSecond()) {
      return false;
    }
    byte[] right = sign(ticket, until).getBytes(StandardCharsets.UTF_8);
    return MessageDigest.isEqual(right, signature.getBytes(StandardCharsets.UTF_8));
  }
}
`,
    given: [file('TicketController.java', `@RestController
class TicketController {
  private final TicketLinks links;

  TicketController(TicketLinks links) {
    this.links = links;
  }

  /** What we put into the mail. */
  @PostMapping("/tickets/{number}/link")
  Map<String, Object> link(@PathVariable int number, @RequestParam long seconds) throws GeneralSecurityException {
    long until = Instant.now().getEpochSecond() + seconds;
    return Map.of("until", until, "signature", links.sign(number, until));
  }

  @GetMapping("/tickets/{number}.pdf")
  String open(@PathVariable int number, @RequestParam long until, @RequestParam String signature) throws GeneralSecurityException {
    if (!links.opens(number, until, signature)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This link doesn't open anything");
    }
    return "Ticket " + number;
  }
}
`), file('application.properties', 'links.key=a-long-key-that-only-this-server-knows\n')],
    tests: [
      asks('The link in the mail opens the ticket', mailed(41), opened(41, k => k, { body: 'Ticket 41' })),
      telling('The link of ticket 41, with 42 written into it.', asks('The same signature doesn’t open another one', mailed(41), opened(42, k => k, { status: 403 }))),
      telling('This link was good for 0 seconds.', asks('A link has an end', mailed(41, 0), opened(41, k => k, { status: 403 }))),
      telling('Somebody adds a whole day to `until`.', asks('Nobody can put that end off', mailed(41), opened(41, k => ({ ...k, until: k.until + 86400 }), { status: 403 }))),
      telling('The first digit of the ticket is moved to the end of `until`, and the other way round. Glued together, some of these would be the same text.', asks('Numbers can’t move from one part to the other', mailed(12), opened(2, k => ({ ...k, until: `${k.until}1` }), { status: 403 }), mailed(4), opened(41, k => ({ ...k, until: String(k.until).slice(1) }), { status: 403 }))),
      asks('The signature fits into a link, and isn’t cut short', mailed(41, 3600, r => (/^[A-Za-z0-9_-]{43}$/.test(r.body?.signature) ? null : `32 bytes should become 43 letters, digits, - and _. This is “${r.body?.signature}”`))),
      { ...asks('Another key makes another signature', mailed(41), opened(41, () => ({ until: 4102444800, signature: 'eA8PV1x2wSrMrDJJP2KXUHZMU9fNTLgfHl6fXcEKW2Q' }), { status: 403 })), settings: { 'links.key': 'the-next-server-has-a-different-key' } },
    ],
    rules: [{ test: /MessageDigest\s*\.\s*isEqual/, message: 'The links are right. Now compare the signatures with MessageDigest.isEqual, so that nobody can find them by measuring the time.' }],
    hints: ['The signature is made like in the example: `Mac.getInstance`, `init(key)`, `doFinal(…)`, and then the encoder. The text is `ticket + "|" + until`.', 'In `opens`, look at the time first: `if (until <= Instant.now().getEpochSecond()) { return false; }`.', 'Then sign it once more yourself, and compare: `MessageDigest.isEqual(sign(ticket, until).getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8))`.'],
    takeaway: 'You don’t have to remember what you’ve promised, if you can recognise your own signature.',
  },

  'spring-token': {
    mode: 'write',
    story: 'The app on the phone sends name and password with each request. So the password lies around in the phone, in three log files, and at the company that counts the crashes. And each request takes 80 ms longer than it should, because checking a password is slow on purpose.',
    learn: [
      'Show your password once, and get something that’s good for a few minutes: a **token**. After that, the app only sends `Authorization: Bearer …`, and nobody checks a password any more.',
      'The usual kind is a **JWT**. It has three parts with dots between them: what kind of signature it is, what it says, and the signature. It’s your signed link once more, only in a form that everybody has agreed on.',
      'What it says are its **claims**: `subject` is who it’s for, `expiresAt` is its end, and `scope` is what they may do. You can add your own. Everybody can read them, so never put a secret in there.',
      'A `JwtEncoder` makes tokens. For incoming ones, `.oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))` is enough: Spring asks your `JwtDecoder`, and checks the signature and the end.',
      'From the scope `STAFF`, Spring makes the right `SCOPE_STAFF`. You ask for it with `hasAuthority("SCOPE_STAFF")`. In a controller, `@AuthenticationPrincipal Jwt jwt` gives you the token itself.',
      'The server doesn’t remember anything, so `STATELESS` says: no sessions. That also means that you can’t take a token back. So let it end soon.',
    ],
    used: 'Mobile apps and microservices talk like this. One server checks passwords and hands out tokens, and all the others only need to know the key. In this module’s project, you’ll build such a server yourself, without any library.',
    example: `@Service
class DayPasses {
  private final JwtEncoder encoder;

  DayPasses(JwtEncoder encoder) {
    this.encoder = encoder;
  }

  String make(String guest) {
    Instant now = Instant.now();
    JwtClaimsSet claims = JwtClaimsSet.builder()
        .subject(guest)
        .issuedAt(now)
        .expiresAt(now.plus(Duration.ofHours(8)))
        .claim("scope", "POOL SAUNA")
        .build();
    return encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
  }
}

@RestController
class Pool {
  @GetMapping("/pool")
  String swim(@AuthenticationPrincipal Jwt jwt) {
    return "Enjoy the water, " + jwt.getSubject();
  }
}`,
    exampleGiven: [crowd([...ADA, 'GUEST']), file('SecurityConfig.java', TOKENS_ONLY), file('Keys.java', keys('pool.secret')), file('application.properties', 'pool.secret=a-secret-has-to-have-32-letters-at-least\n')],
    visual: travel(['app', 'DayPasses', 'the door', 'Pool'],
      [9, 0, 'ada + password', 'Ada shows her password. Once.'],
      [[11, 12, 13, 14, 15, 16], 1, 'ada, until 6 pm, POOL', 'These are the claims. Whoever has the token can read them.'],
      [17, 0, 'eyJh… . eyJz… . Qk3…', 'Three parts, and the last one is the signature. The app keeps it.'],
      [23, 2, 'Bearer eyJh…', 'From now on, that’s all it sends. No password, and nothing to look up.'],
      [23, 2, 'signature and time: fine', 'The door only needs the key to check it.', { tone: 'good' }],
      [24, 3, 'jwt.getSubject() = ada', 'Your method knows who’s asking.', { tone: 'good' }],
    ),
    task: 'Finish `TokenDesk`: a token is for whoever is logged in, ends after 15 minutes, and has the scope `STAFF` for staff and `TRAVELLER` for travellers. Then let the front door accept tokens, and open `/control-room` only to the scope `STAFF`.',
    file: 'TokenDesk.java',
    starter: `@RestController
class TokenDesk {
  private final JwtEncoder encoder;

  TokenDesk(JwtEncoder encoder) {
    this.encoder = encoder;
  }

  /** People come here with their password. */
  @PostMapping("/token")
  String token(Authentication me) {
    boolean staff = me.getAuthorities().contains(new SimpleGrantedAuthority("ROLE_STAFF"));

    return "";
  }
}

@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`,
    solution: `@RestController
class TokenDesk {
  private final JwtEncoder encoder;

  TokenDesk(JwtEncoder encoder) {
    this.encoder = encoder;
  }

  /** People come here with their password. */
  @PostMapping("/token")
  String token(Authentication me) {
    boolean staff = me.getAuthorities().contains(new SimpleGrantedAuthority("ROLE_STAFF"));
    Instant now = Instant.now();
    JwtClaimsSet claims = JwtClaimsSet.builder()
        .subject(me.getName())
        .issuedAt(now)
        .expiresAt(now.plus(Duration.ofMinutes(15)))
        .claim("scope", staff ? "STAFF" : "TRAVELLER")
        .build();
    return encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
  }
}

@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .httpBasic(Customizer.withDefaults())
        .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers("/control-room").hasAuthority("SCOPE_STAFF")
            .anyRequest().authenticated())
        .build();
  }
}
`,
    given: [crowd([...ADA, 'TRAVELLER'], [...BO, 'STAFF']), file('Keys.java', keys('jwt.secret')), file('Rooms.java', `@RestController
class Rooms {

  @GetMapping("/me")
  String me(Principal me) {
    return me.getName();
  }

  @GetMapping("/control-room")
  String controlRoom(@AuthenticationPrincipal Jwt jwt) {
    return "Welcome, " + jwt.getSubject();
  }
}
`), file('application.properties', 'jwt.secret=nobody-may-ever-know-these-thirty-two-letters\n')],
    tests: [
      telling('The answer is a token: three parts, with dots between them.', asks('The password gets you a token', ['POST /token', { as: ADA, that: r => (inside(String(r.body))?.sub === 'ada' ? null : `That should be a token for ada, with two dots in it. It’s “${String(r.body).slice(0, 40)}”`) }], ['POST /token', { as: ['ada', 'red-signal'], status: 401 }])),
      asks('With the token, you don’t need the password', tokenFor(ADA), ['GET /me', { bearer: k => k.token, body: 'ada' }], ['GET /me', { status: 401 }]),
      telling('In the token, `exp` is 900 seconds after `iat`.', asks('It ends after 15 minutes', tokenFor(ADA, c => (c.exp - c.iat === 900 ? null : `From iat to exp, it should be 900 seconds, but it’s ${c.exp - c.iat}`)))),
      asks('Staff may go into the control room', tokenFor(BO), ['GET /control-room', { bearer: k => k.token, body: 'Welcome, bo' }]),
      asks('Travellers may not', tokenFor(ADA), ['GET /control-room', { bearer: k => k.token, status: 403 }]),
      telling('Ada changes the middle part of her token, first to the scope `STAFF` and then to the name `bo`. The signature stays the same.', asks('Nobody can write STAFF into their own token', tokenFor(ADA), ['GET /control-room', { bearer: k => forged(k.token, { scope: 'STAFF' }), status: 401 }], ['GET /me', { bearer: k => forged(k.token, { sub: 'bo' }), status: 401 }])),
    ],
    hints: ['The token is made like in the example. The subject is `me.getName()`, and the end is `now.plus(Duration.ofMinutes(15))`.', 'The scope depends on the role: `.claim("scope", staff ? "STAFF" : "TRAVELLER")`.', 'In `rules`, add `.oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))`, and before `anyRequest()` the line `.requestMatchers("/control-room").hasAuthority("SCOPE_STAFF")`.'],
    takeaway: 'A password says who you are for years. A token says it for fifteen minutes, and that’s enough.',
  },

  'spring-fault-401': {
    mode: 'incident',
    home: 'timetable',
    story: 'For two weeks, the same complaint comes every night at about eleven: the sign at the platform asks people for a password. In the morning, it’s fine again. The team has checked the rules three times. The timetable is open to everyone, it says so right there.',
    log: `$ curl -i "http://localhost:8080/next?at=23:40"

HTTP/1.1 401
WWW-Authenticate: Basic realm="Realm", charset="UTF-8"

$ tail -n 16 timetable.log

2026-07-07T21:40:12.960Z DEBUG 1 --- [nio-8080-exec-4] o.s.security.web.FilterChainProxy        : Securing GET /next?at=23:40
2026-07-07T21:40:12.969Z DEBUG 1 --- [nio-8080-exec-4] o.s.security.web.FilterChainProxy        : Secured GET /next?at=23:40
2026-07-07T21:40:12.971Z DEBUG 1 --- [nio-8080-exec-4] o.s.s.w.a.AnonymousAuthenticationFilter  : Set SecurityContextHolder to anonymous SecurityContext
2026-07-07T21:40:12.973Z ERROR 1 --- [nio-8080-exec-4] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] in context with path [] threw exception [Request processing failed: java.util.NoSuchElementException: No value present] with root cause

java.util.NoSuchElementException: No value present
    at java.base/java.util.Optional.orElseThrow(Optional.java:377)
    at com.example.timetable.Timetable.next(Timetable.java:12)
    at java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
    at java.base/java.lang.reflect.Method.invoke(Method.java:580)
    ... 84 more lines of Java, Spring and Tomcat

2026-07-07T21:40:12.981Z DEBUG 1 --- [nio-8080-exec-4] o.s.security.web.FilterChainProxy        : Securing GET /error?at=23:40
2026-07-07T21:40:12.981Z DEBUG 1 --- [nio-8080-exec-4] o.s.s.w.a.AnonymousAuthenticationFilter  : Set SecurityContextHolder to anonymous SecurityContext
2026-07-07T21:40:12.985Z DEBUG 1 --- [nio-8080-exec-4] s.w.a.DelegatingAuthenticationEntryPoint : No match found. Using default entry point org.springframework.security.web.authentication.www.BasicAuthenticationEntryPoint@2f2ec96d`,
    alarm: [['GET /next?at=23:40']],
    slow: { 'logging.level.org.springframework.security': 'DEBUG' },
    find: {
      ask: 'The team has made the doorman talk, so the log now says what happens at each door. One request, and a lot of lines. Click the one that says **where** it really went wrong.',
      line: 15,
      leads: 12,
      right: 'Yes. It has nothing to do with passwords. In line 12, `orElseThrow` wanted a train, and after 22:55 there is none. The 401 only came afterwards.',
      wrong: {
        1: 'That’s how somebody has tried it out, with a time late in the evening. Good idea: it goes wrong each time. Now read what the server says about it.',
        '3-4': 'That’s what people see. It’s the last thing that happened, not the first. Go on reading, from the top.',
        6: 'These are the last lines that the app has written. Which of them says where it broke?',
        8: 'The request arrives at the door. So far, nothing is wrong.',
        9: 'Look closely: **Secured** means that it was let in! So the rule for the timetable is right. What happened after that?',
        10: 'Nobody has logged in, and nobody has to. “Anonymous” is what Spring calls a stranger.',
        11: 'Very close. Something broke, and it’s in here **what**: “No value present”. A few lines further down, it also says where.',
        13: 'That’s what went wrong. Below, it says where. Look for the first line with your own code.',
        14: 'This one belongs to Java. It did what it was told to. Who has told it?',
        '16-18': 'These lines belong to Java and Spring. They have called your code.',
        '20-21': 'Interesting, isn’t it? Suddenly somebody wants `/error`. That’s the reason for the 401, and you’ll read about it in a moment. But why did anybody need an error page?',
        22: 'Here the door asks for a password. But for which address? Look two lines up. And why did the request go there at all?',
      },
      otherwise: 'Look for the first line that has a class of your own in it: `com.example.timetable`.',
    },
    learn: [
      'Read it in the right order. `Secured GET /next` means: the door has let the request **in**. So the rule for the timetable was right, all three times that somebody checked it.',
      'Then your method broke. The last train leaves at 22:55. After that, `findFirst` finds nothing, and `orElseThrow` does what it’s called.',
      'When something breaks, Spring sends the request through the app **once more**, now to the address `/error`, which writes the answer. You can see that in the log: `Securing GET /error`.',
      'But `/error` is an address like all others, and `anyRequest().authenticated()` has shut it. A stranger may not even see the error. So they get a 401, and the real reason stays in the log.',
      'The same happens with a 400 for wrong input and with a 404. Whoever has a login sees the truth. That’s why the team at their desks could never find anything.',
      'So open `/error` in every app. There’s no secret in it, only the status and the address.',
      'When a 401 or a 403 makes no sense, make the doorman talk: `logging.level.org.springframework.security=DEBUG`, in `application.properties`. Turn it off again when you’re done, as it writes several lines for each request.',
    ],
    errors: [
      { name: 'NoSuchElementException', says: 'No value present', means: 'You’ve opened an `Optional`, and there was nothing in it.', fix: 'Say what should happen then: `orElse` with something else, or `orElseThrow` with an exception of your own that says what’s missing.' },
      { name: 'AuthorizationDeniedException', says: 'Access Denied', means: 'A rule has said no. For people with a login that’s a 403, for strangers it’s a 401.', fix: 'Find out for which address, with the `DEBUG` lines. If it’s `/error`, something else broke before that.' },
      { name: '403 Forbidden, only for POST', says: 'Invalid CSRF token found for http://localhost:8080/tickets', means: 'The session is right, but the second secret is missing or wrong. The line is only in the log if the doorman talks.', fix: 'Send the value of the cookie `XSRF-TOKEN` back in the header `X-XSRF-TOKEN`. Only turn the protection off if browsers don’t send the login by themselves.' },
      { name: 'JwtValidationException', says: 'An error occurred while attempting to decode the Jwt: Jwt expired at 2026-07-07T21:40:00Z', means: 'The token was good, but its time is over.', fix: 'Get a new one. If that happens at once, compare the clocks of the two servers.' },
      { name: 'IllegalArgumentException', says: 'Given that there is no default password encoder configured, each password must have a password encoding prefix.', means: 'The table has a password in it that isn’t a hash, or Spring doesn’t know which kind of hash it is.', fix: 'Write a `PasswordEncoder` bean, and store only what its `encode` gives you.' },
      { name: 'Blocked by CORS policy', says: 'No \'Access-Control-Allow-Origin\' header is present on the requested resource.', means: 'This is in the console of the browser. A page from another address wants to read your answer, and you haven’t allowed it.', fix: 'Name its origin in a `CorsConfigurationSource`, and add `.cors(Customizer.withDefaults())`. If the preflight gets a 401, that line is missing.' },
    ],
    task: 'After the last train, the next one is the first train of tomorrow. And if something else breaks one day, people have to see the truth, and not a request for a password.',
    file: 'Timetable.java',
    starter: `@RestController
class Timetable {
  private final List<LocalTime> trains = List.of(
      LocalTime.of(5, 10), LocalTime.of(12, 30), LocalTime.of(18, 45), LocalTime.of(22, 55));

  /** The sign at the platform asks this every minute. */
  @GetMapping("/next")
  String next(@RequestParam LocalTime at) {
    return trains.stream()
        .filter(train -> train.isAfter(at))
        .findFirst()
        .orElseThrow()
        .toString();
  }

  @GetMapping("/drivers")
  List<String> drivers() {
    return List.of("Ada: 05:10", "Bo: 18:45");
  }
}

@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/next").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`,
    solution: `@RestController
class Timetable {
  private final List<LocalTime> trains = List.of(
      LocalTime.of(5, 10), LocalTime.of(12, 30), LocalTime.of(18, 45), LocalTime.of(22, 55));

  /** The sign at the platform asks this every minute. */
  @GetMapping("/next")
  String next(@RequestParam LocalTime at) {
    return trains.stream()
        .filter(train -> train.isAfter(at))
        .findFirst()
        .orElse(trains.getFirst())
        .toString();
  }

  @GetMapping("/drivers")
  List<String> drivers() {
    return List.of("Ada: 05:10", "Bo: 18:45");
  }
}

@Configuration
class SecurityConfig {

  @Bean
  SecurityFilterChain rules(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())
        .httpBasic(Customizer.withDefaults())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/error").permitAll()
            .requestMatchers("/next").permitAll()
            .anyRequest().authenticated())
        .build();
  }
}
`,
    given: [crowd([...BO, 'STAFF'])],
    tests: [
      asks('In the evening, the sign shows the last train', ['GET /next?at=22:00', { body: '22:55' }]),
      asks('After that, it’s the first one of tomorrow', ['GET /next?at=23:40', { body: '05:10' }], ['GET /next?at=22:55', { body: '05:10' }]),
      asks('A sign that sends nonsense is told so', ['GET /next?at=late', { status: 400 }], ['GET /next', { status: 400 }]),
      asks('Who drives is still nobody’s business', ['GET /drivers', { status: 401 }], ['GET /drivers', { as: BO, body: ['Ada: 05:10', 'Bo: 18:45'] }]),
      asks('Neither are addresses that nobody thought of', ['GET /drivers/secret', { status: 401 }]),
    ],
    hints: ['There are two things to mend. One of them is in line 12: there’s always a next train, it’s just tomorrow.', 'If no train is left, take the first one of the list: `.orElse(trains.getFirst())`.', 'So that people see the truth next time, add `.requestMatchers("/error").permitAll()` as the first rule.'],
    takeaway: 'The first error in the log is the cause. What people see is only the last one.',
    after: {
      first: 'If a public address answers with 401, look into the log for an exception right before it. Do it without a login, as strangers do: with one, you’d see a different answer.',
      never: 'Open `/error` when you write the first rule of an app. And write one test that asks each public address as a stranger, also with wrong input.',
    },
  },
}

/** The two beans that make and check tokens, with one key for both. */
function keys(setting) {
  return `/** Makes tokens and checks them, both with the same key. */
@Configuration
class Keys {
  private final SecretKeySpec key;

  Keys(@Value("\${${setting}}") String secret) {
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  @Bean
  JwtEncoder jwtEncoder() {
    return NimbusJwtEncoder.withSecretKey(key).build();
  }

  @Bean
  JwtDecoder jwtDecoder() {
    return NimbusJwtDecoder.withSecretKey(key).build();
  }
}
`
}
/** Asks for the link of a ticket, and keeps it. */
function mailed(ticket, seconds = 3600, that) {
  return [`POST /tickets/${ticket}/link?seconds=${seconds}`, { keep: (k, r) => Object.assign(k, r.body), ...(that && { that }) }]
}
/** Opens a ticket with the link that was kept, or with what somebody has made of it. */
function opened(ticket, change, want) {
  return [k => { const { until, signature } = change(k); return `GET /tickets/${ticket}.pdf?until=${until}&signature=${signature}` }, want]
}
function tokenFor(as, that) {
  return ['POST /token', { as, keep: (k, r) => { k.token = r.body }, ...(that && { that: r => { const c = inside(String(r.body)); return c ? that(c) : 'The answer isn’t a token' } }) }]
}
