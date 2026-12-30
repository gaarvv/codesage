// The Java of module 9: Porter, a server that people sign in at. What's given, what the learner starts with, and one way to do it.
import { file } from '../parts.js'

const constructor = (name, fields) => `  ${name}(${fields.map(([type, field]) => `${type} ${field}`).join(', ')}) {\n${fields.map(([, field]) => `    this.${field} = ${field};\n`).join('')}  }\n`

export const GIVEN = [
  file('Watch.java', `/** Everybody in the motel looks at this clock, so that you can turn it. */
@Component
class Watch {
  private final AtomicLong ahead = new AtomicLong();

  /** Seconds since 1970. */
  long seconds() {
    return System.currentTimeMillis() / 1000 + ahead.get();
  }

  void forward(long seconds) {
    ahead.addAndGet(seconds);
  }
}
`),
  file('Views.java', `/** What's written in a token: for whom it is, what it's for, what they may do, and from when to when, in seconds. */
record Claims(String sub, String use, String role, long iat, long exp) {}

/** What you get at the desk: two keys, or half a ticket if a code is still missing. */
record Keys(String access, String refresh, String half) {}

/** Whose pass it was, and the next one. */
record Swapped(String guest, String refresh) {}

/** What the app on the phone needs. The link is the same as a picture that it can scan. */
record NewSecret(String secret, String link) {}
`),
  file('Problems.java', `/** Somebody has changed it, it's over, or it never was one: 401. */
class BadToken extends RuntimeException {
  BadToken(String message) {
    super(message);
  }
}

/** You don't get in: 401. */
class Refused extends RuntimeException {
  Refused(String message) {
    super(message);
  }
}

/** Somebody was there before you: 409. */
class Taken extends RuntimeException {
  Taken(String message) {
    super(message);
  }
}

@RestControllerAdvice
class Problems {

  @ExceptionHandler({BadToken.class, Refused.class})
  ProblemDetail stay(RuntimeException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail taken(Taken e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }

  /** bcrypt says this when a password has more than 72 bytes. */
  @ExceptionHandler
  ProblemDetail tooLong(IllegalArgumentException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }
}
`),
  file('Stay.java', `/** One login, on one phone or computer. It remembers only the newest pass, and only its hash. */
@Entity
class Stay {
  @Id
  private String id;
  private String guest;
  private String hash;
  private long endsAt;

  protected Stay() {}

  Stay(String id, String guest) {
    this.id = id;
    this.guest = guest;
  }

  /** From now on, only the pass with this hash is good. */
  void renew(String hash, long endsAt) {
    this.hash = hash;
    this.endsAt = endsAt;
  }

  public String getId() { return id; }
  public String getGuest() { return guest; }
  public String getHash() { return hash; }
  public long getEndsAt() { return endsAt; }
}
`),
  file('Repositories.java', `interface GuestRepository extends JpaRepository<Guest, Long> {
  Optional<Guest> findByName(String name);

  /** Whoever comes second waits here, until the first one is done. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select g from Guest g where g.name = :name")
  Optional<Guest> lock(@Param("name") String name);
}

interface StayRepository extends JpaRepository<Stay, String> {

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select s from Stay s where s.id = :id")
  Optional<Stay> lock(@Param("id") String id);

  @Modifying
  @Query("delete from Stay s where s.guest = :guest")
  void deleteByGuest(@Param("guest") String guest);
}
`),
  file('PorterController.java', `record NewGuest(@NotNull @Pattern(regexp = "[a-z0-9-]{2,20}") String name, @NotNull @Size(min = 8, max = 72) String password) {}

record Login(@NotBlank @Size(max = 20) String name, @NotBlank @Size(max = 72) String password) {}

record Pass(@NotBlank @Size(max = 200) String refresh) {}

record Code(@NotNull @Pattern(regexp = "[0-9]{6}") String code) {}

record SecondStep(@NotBlank @Size(max = 1000) String half, @NotNull @Pattern(regexp = "[0-9]{6}") String code) {}

/** The desk. Whoever comes here is still a stranger, except for the last three. */
@RestController
@RequestMapping("/api")
class PorterController {
  private final Desk desk;
  private final Stays stays;

${constructor('PorterController', [['Desk', 'desk'], ['Stays', 'stays']])}
  @PostMapping("/guests")
  @ResponseStatus(HttpStatus.CREATED)
  Map<String, String> join(@Valid @RequestBody NewGuest sent) {
    return Map.of("name", desk.join(sent.name(), sent.password()).getName());
  }

  @PostMapping("/login")
  Keys login(@Valid @RequestBody Login sent) {
    return desk.login(sent.name(), sent.password());
  }

  @PostMapping("/login/code")
  Keys code(@Valid @RequestBody SecondStep sent) {
    return desk.code(sent.half(), sent.code());
  }

  @PostMapping("/refresh")
  Keys refresh(@Valid @RequestBody Pass sent) {
    return desk.refresh(sent.refresh());
  }

  @PostMapping("/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void logout(@Valid @RequestBody Pass sent) {
    stays.end(sent.refresh());
  }

  @PostMapping("/logout/everywhere")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void everywhere(Principal me) {
    stays.endAll(me.getName());
  }

  @PostMapping("/codes")
  NewSecret codes(Principal me) {
    return desk.startCodes(me.getName());
  }

  @PostMapping("/codes/confirm")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void confirm(Principal me, @Valid @RequestBody Code sent) {
    desk.confirmCodes(me.getName(), sent.code());
  }
}
`),
  file('MotelController.java', `/** The doors. None of them knows anything about tokens. */
@RestController
@RequestMapping("/api")
class MotelController {
  private final GuestRepository guests;

${constructor('MotelController', [['GuestRepository', 'guests']])}
  /** For everybody. */
  @GetMapping("/lobby")
  Map<String, String> lobby() {
    return Map.of("says", "Good evening! There are rooms free.");
  }

  /** For guests. */
  @GetMapping("/room")
  Map<String, String> room(Principal me) {
    return Map.of("says", "Sleep well, " + me.getName() + ".");
  }

  /** For those who work at the desk. */
  @GetMapping("/office")
  Map<String, String> office(Principal me) {
    return Map.of("says", "The safe is behind the picture, " + me.getName() + ".");
  }

  @PutMapping("/office/guests/{name}/role/{role}")
  @Transactional
  public Map<String, String> promote(@PathVariable String name, @PathVariable Role role) {
    guests.findByName(name).orElseThrow().setRole(role);
    return Map.of("name", name, "role", role.name());
  }
}
`),
  file('SeedGuests.java', `/** So that there's somebody to let in, as long as you're trying things out. */
@Component
class SeedGuests implements CommandLineRunner {
  private final GuestRepository guests;
  private final PasswordEncoder encoder;

${constructor('SeedGuests', [['GuestRepository', 'guests'], ['PasswordEncoder', 'encoder']])}
  @Override
  public void run(String... args) {
    if (guests.count() == 0) {
      guests.save(new Guest("ada", encoder.encode("blue-train-7"), Role.GUEST));
      guests.save(new Guest("bo", encoder.encode("red-signal-3"), Role.GUEST));
      guests.save(new Guest("dora", encoder.encode("open-the-gates"), Role.DESK));
    }
  }
}
`),
  file('Playground.java', `/** Turns the clock for the page. It has rules of its own, and without its setting, nobody is at home here. */
@RestController
@RequestMapping("/play")
class Playground {
  private final Watch watch;
  private final boolean on;

  Playground(Watch watch, @Value("\${porter.playground:false}") boolean on) {
    this.watch = watch;
    this.on = on;
  }

  @Bean
  @Order(1)
  SecurityFilterChain rulesOfPlay(HttpSecurity http) throws Exception {
    return http
        .securityMatcher("/play/**")
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
        .build();
  }

  @PostMapping("/clock/{seconds}")
  long forward(@PathVariable long seconds) {
    if (!on) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    watch.forward(seconds);
    return watch.seconds();
  }
}
`),
  file('Base32.java', `/** 32 letters and digits that people don't mix up. That's how apps want their secret. */
class Base32 {
  private static final String LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

  static String encode(byte[] bytes) {
    StringBuilder text = new StringBuilder();
    int bits = 0;
    int waiting = 0;
    for (byte b : bytes) {
      waiting = (waiting << 8 | b & 0xff) & 0xfff;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        text.append(LETTERS.charAt(waiting >> bits & 31));
      }
    }
    if (bits > 0) {
      text.append(LETTERS.charAt(waiting << 5 - bits & 31));
    }
    return text.toString();
  }

  static byte[] decode(String text) {
    byte[] bytes = new byte[text.length() * 5 / 8];
    int bits = 0;
    int waiting = 0;
    int at = 0;
    for (char c : text.toCharArray()) {
      waiting = (waiting << 5 | LETTERS.indexOf(c)) & 0xfff;
      bits += 5;
      if (bits >= 8) {
        bits -= 8;
        bytes[at++] = (byte) (waiting >> bits);
      }
    }
    return bytes;
  }
}
`),
  file('V1__porter.sql', `CREATE TABLE guest (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name varchar(20) NOT NULL UNIQUE,
  hash varchar(100) NOT NULL,
  role varchar(10) NOT NULL,
  wrong_tries integer NOT NULL,
  shut_until bigint NOT NULL,
  code_secret varchar(32),
  codes_on boolean NOT NULL,
  last_code bigint NOT NULL
);

-- One line for each login.
CREATE TABLE stay (
  id varchar(36) PRIMARY KEY,
  guest varchar(20) NOT NULL,
  hash varchar(64) NOT NULL,
  ends_at bigint NOT NULL
);
CREATE INDEX stay_guest ON stay (guest);
`),
  file('application.properties', `# Whoever knows this can make keys for every door. On a real server, the environment sets it.
porter.key=\${PORTER_KEY:only-for-trying-things-out-never-for-a-real-door}
# The page may turn the clock. Take this out before the first real guest comes.
porter.playground=true
# The script makes the tables. Hibernate only looks whether they fit.
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
`),
]

const NOT_YET = n => `throw new UnsupportedOperationException("That's step ${n}.");`

const GUEST = (isShut, wrong, right) => `enum Role { GUEST, DESK }

@Entity
class Guest {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;
  private String hash;
  @Enumerated(EnumType.STRING)
  private Role role;
  private int wrongTries;
  private long shutUntil;
  private String codeSecret;
  private boolean codesOn;
  /** Which code was the last one. Zero if there hasn't been any. */
  private long lastCode;

  protected Guest() {}

  Guest(String name, String hash, Role role) {
    this.name = name;
    this.hash = hash;
    this.role = role;
  }

  /** Too many wrong tries, and not long ago. */
  boolean isShut(long now) {
    ${isShut}
  }

  /** One more wrong try. After five of them, the guest is shut out for 15 minutes. */
  void wrong(long now) {
    ${wrong}
  }

  /** They're in. Forget the wrong tries. */
  void right() {
    ${right}
  }

  /** The app on the phone has this secret now, but nobody has proved yet that it works. */
  void expectCodes(String secret) {
    this.codeSecret = secret;
  }

  void turnCodesOn() {
    this.codesOn = true;
  }

  void usedCode(long number) {
    this.lastCode = number;
  }

  void setRole(Role role) {
    this.role = role;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public String getHash() { return hash; }
  public Role getRole() { return role; }
  public String getCodeSecret() { return codeSecret; }
  public boolean isCodesOn() { return codesOn; }
  public long getLastCode() { return lastCode; }
}
`
const DESK = [['GuestRepository', 'guests'], ['PasswordEncoder', 'encoder'], ['Tokens', 'tokens'], ['Stays', 'stays'], ['Codes', 'codes'], ['Watch', 'watch']]
const fields = list => list.map(([type, field]) => `  private final ${type} ${field};\n`).join('')
const REFUSAL = `  /** Always the same words, whatever was wrong. */
  private static final String NO = "That isn't right. After five wrong tries, nobody gets in for 15 minutes.";
`

export const START = {
  'Tokens.java': `/** Makes tokens that everybody can read and nobody can change. */
@Component
class Tokens {
  private final String secret;
  private final JsonMapper json;
  private final Watch watch;

  Tokens(@Value("\${porter.key}") String secret, JsonMapper json, Watch watch) {
    this.secret = secret;
    this.json = json;
    this.watch = watch;
  }

  /** header.claims.signature */
  String make(Claims claims) {
    ${NOT_YET(1)}
  }

  /** Only gives back what this server has signed, and what isn't over. Everything else is a BadToken. */
  Claims read(String token) {
    ${NOT_YET(1)}
  }
}
`,
  'TokenFilter.java': `/** Stands at every door, and looks at the token before anybody goes in. */
class TokenFilter extends OncePerRequestFilter {
  private final Tokens tokens;

  TokenFilter(Tokens tokens) {
    this.tokens = tokens;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
    // Step 2: who is it?
    chain.doFilter(request, response);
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
  SecurityFilterChain rules(HttpSecurity http, Tokens tokens) throws Exception {
    // Step 2: at the moment, every door is shut.
    return http
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/", "/index.html", "/error").permitAll()
            .anyRequest().denyAll())
        .build();
  }
}
`,
  'Guest.java': GUEST(NOT_YET(4), NOT_YET(4), NOT_YET(4)),
  'Desk.java': `/** Whoever wants to come in has to go past here. */
@Service
class Desk {
${REFUSAL}
${fields(DESK)}
${constructor('Desk', DESK)}
  /** A new guest. If the name is taken, it's a Taken. */
  Guest join(String name, String password) {
    ${NOT_YET(3)}
  }

  /** The keys, or half a ticket if a code is still missing. */
  Keys login(String name, String password) {
    ${NOT_YET(3)}
  }

  /** New keys for an old pass. */
  Keys refresh(String refresh) {
    ${NOT_YET(5)}
  }

  NewSecret startCodes(String name) {
    ${NOT_YET(7)}
  }

  void confirmCodes(String name, String code) {
    ${NOT_YET(7)}
  }

  /** Half a ticket and a code are as good as a whole one. */
  Keys code(String half, String code) {
    ${NOT_YET(8)}
  }
}
`,
  'Stays.java': `/** Who is logged in where. A pass is the number of the stay, a dot, and a secret. It works once. */
@Service
class Stays {
  private final StayRepository stays;
  private final Watch watch;

${constructor('Stays', [['StayRepository', 'stays'], ['Watch', 'watch']])}
  /** Somebody has just logged in. Gives back their first pass. */
  String begin(String guest) {
    ${NOT_YET(5)}
  }

  /** Takes a pass, and gives the next one. */
  Swapped swap(String refresh) {
    ${NOT_YET(5)}
  }

  /** Logged out, here. */
  void end(String refresh) {
    ${NOT_YET(6)}
  }

  /** Logged out, everywhere. */
  void endAll(String guest) {
    ${NOT_YET(6)}
  }
}
`,
  'Codes.java': `/** The six digits that change every 30 seconds. The phone and the server work them out from the same secret. */
@Component
class Codes {
  private final Watch watch;

  Codes(Watch watch) {
    this.watch = watch;
  }

  /** A new secret of 20 bytes, in Base32. */
  String newSecret() {
    ${NOT_YET(7)}
  }

  /** The code with this number. */
  String at(byte[] secret, long number) {
    ${NOT_YET(7)}
  }

  /** The number of this code, if it's from now, or one earlier or later, and newer than the last one. Otherwise -1. */
  long find(String secret, String code, long last) {
    ${NOT_YET(7)}
  }
}
`,
}

export const SOLUTION = {
  'Tokens.java': `/** Makes tokens that everybody can read and nobody can change. */
@Component
class Tokens {
  private static final String HEADER = encode("{\\"alg\\":\\"HS256\\",\\"typ\\":\\"JWT\\"}".getBytes(StandardCharsets.UTF_8));

  private final SecretKeySpec key;
  private final JsonMapper json;
  private final Watch watch;

  Tokens(@Value("\${porter.key}") String secret, JsonMapper json, Watch watch) {
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    this.json = json;
    this.watch = watch;
  }

  /** header.claims.signature */
  String make(Claims claims) {
    String text = HEADER + "." + encode(json.writeValueAsBytes(claims));
    return text + "." + sign(text);
  }

  /** Only gives back what this server has signed, and what isn't over. Everything else is a BadToken. */
  Claims read(String token) {
    String[] parts = token.split("\\\\.", -1);
    if (parts.length != 3 || !same(sign(parts[0] + "." + parts[1]), parts[2])) {
      throw new BadToken("This token isn't from here.");
    }
    Claims claims = json.readValue(Base64.getUrlDecoder().decode(parts[1]), Claims.class);
    if (claims.exp() <= watch.seconds()) {
      throw new BadToken("This token is over.");
    }
    return claims;
  }

  private String sign(String text) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(key);
      return encode(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  /** Takes the same time, whether the first letter is wrong or the last one. */
  private static boolean same(String a, String b) {
    return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
  }

  private static String encode(byte[] bytes) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }
}
`,
  'TokenFilter.java': `/** Stands at every door, and looks at the token before anybody goes in. */
class TokenFilter extends OncePerRequestFilter {
  private static final String BEARER = "Bearer ";

  private final Tokens tokens;

  TokenFilter(Tokens tokens) {
    this.tokens = tokens;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
    String header = request.getHeader("Authorization");
    if (header != null && header.startsWith(BEARER)) {
      try {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(who(header.substring(BEARER.length())));
        SecurityContextHolder.setContext(context);
      } catch (BadToken e) {
        response.setHeader("WWW-Authenticate", "Bearer error=\\"invalid_token\\"");
        response.setStatus(401);
        return;
      }
    }
    chain.doFilter(request, response);
  }

  private Authentication who(String token) {
    Claims claims = tokens.read(token);
    if (!"door".equals(claims.use())) {
      throw new BadToken("This one doesn't open doors.");
    }
    return UsernamePasswordAuthenticationToken.authenticated(claims.sub(), null, List.of(new SimpleGrantedAuthority("ROLE_" + claims.role())));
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
  SecurityFilterChain rules(HttpSecurity http, Tokens tokens) throws Exception {
    return http
        .csrf(csrf -> csrf.disable()) // Browsers don't send a token by themselves.
        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .addFilterBefore(new TokenFilter(tokens), UsernamePasswordAuthenticationFilter.class)
        .exceptionHandling(errors -> errors.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/", "/index.html", "/error", "/api/lobby").permitAll()
            .requestMatchers("/api/guests", "/api/login", "/api/login/code", "/api/refresh", "/api/logout").permitAll()
            .requestMatchers("/api/office/**").hasRole("DESK")
            .anyRequest().authenticated())
        .build();
  }
}
`,
  'Guest.java': GUEST('return now < shutUntil;', `wrongTries++;
    if (wrongTries >= 5) {
      wrongTries = 0;
      shutUntil = now + 15 * 60;
    }`, 'wrongTries = 0;'),
  'Desk.java': `/** Whoever wants to come in has to go past here. */
@Service
class Desk {
${REFUSAL}  private static final long DOOR = 5 * 60;
  private static final long HALF = 5 * 60;

${fields(DESK)}  /** The hash of a password that nobody has, for names that nobody has. */
  private final String nobody;

${constructor('Desk', DESK).replace(/ {2}\}\n$/, '    this.nobody = encoder.encode(UUID.randomUUID().toString());\n  }\n')}
  /** A new guest. If the name is taken, it's a Taken. */
  Guest join(String name, String password) {
    if (guests.findByName(name).isPresent()) {
      throw new Taken("There's a guest with this name already.");
    }
    return guests.save(new Guest(name, encoder.encode(password), Role.GUEST));
  }

  /** The keys, or half a ticket if a code is still missing. */
  @Transactional(noRollbackFor = Refused.class)
  public Keys login(String name, String password) {
    Guest guest = guests.lock(name).orElse(null);
    boolean right = encoder.matches(password, guest == null ? nobody : guest.getHash());
    if (guest == null || guest.isShut(watch.seconds())) {
      throw new Refused(NO);
    }
    if (!right) {
      guest.wrong(watch.seconds());
      throw new Refused(NO);
    }
    if (guest.isCodesOn()) {
      return new Keys(null, null, token(guest, "code", HALF)); // The wrong tries stay, until the code was right, too.
    }
    return letIn(guest);
  }

  /** New keys for an old pass. */
  Keys refresh(String refresh) {
    Swapped swapped = stays.swap(refresh);
    Guest guest = guests.findByName(swapped.guest()).orElseThrow(() -> new Refused(NO));
    return new Keys(token(guest, "door", DOOR), swapped.refresh(), null);
  }

  @Transactional
  public NewSecret startCodes(String name) {
    Guest guest = guests.lock(name).orElseThrow(() -> new Refused(NO));
    if (guest.isCodesOn()) {
      throw new Taken("Your codes are on already.");
    }
    String secret = codes.newSecret();
    guest.expectCodes(secret);
    return new NewSecret(secret, "otpauth://totp/Porter:" + name + "?secret=" + secret + "&issuer=Porter");
  }

  @Transactional
  public void confirmCodes(String name, String code) {
    Guest guest = guests.lock(name).orElseThrow(() -> new Refused(NO));
    check(guest, code);
    guest.turnCodesOn();
  }

  /** Half a ticket and a code are as good as a whole one. */
  @Transactional(noRollbackFor = Refused.class)
  public Keys code(String half, String code) {
    Claims claims = tokens.read(half);
    if (!"code".equals(claims.use())) {
      throw new BadToken("That's not half a ticket.");
    }
    Guest guest = guests.lock(claims.sub()).orElseThrow(() -> new Refused(NO));
    if (guest.isShut(watch.seconds())) {
      throw new Refused(NO);
    }
    try {
      check(guest, code);
    } catch (Refused e) {
      guest.wrong(watch.seconds());
      throw e;
    }
    return letIn(guest);
  }

  /** Each code works once. */
  private void check(Guest guest, String code) {
    long number = guest.getCodeSecret() == null ? -1 : codes.find(guest.getCodeSecret(), code, guest.getLastCode());
    if (number < 0) {
      throw new Refused(NO);
    }
    guest.usedCode(number);
  }

  private Keys letIn(Guest guest) {
    guest.right();
    return new Keys(token(guest, "door", DOOR), stays.begin(guest.getName()), null);
  }

  private String token(Guest guest, String use, long seconds) {
    long now = watch.seconds();
    return tokens.make(new Claims(guest.getName(), use, guest.getRole().name(), now, now + seconds));
  }
}
`,
  'Stays.java': `/** Who is logged in where. A pass is the number of the stay, a dot, and a secret. It works once. */
@Service
class Stays {
  private static final String NO = "This pass isn't good any more. Log in again.";
  private static final long LASTS = 30L * 24 * 60 * 60;

  private final SecureRandom random = new SecureRandom();
  private final StayRepository stays;
  private final Watch watch;

${constructor('Stays', [['StayRepository', 'stays'], ['Watch', 'watch']])}
  /** Somebody has just logged in. Gives back their first pass. */
  @Transactional
  public String begin(String guest) {
    Stay stay = new Stay(UUID.randomUUID().toString(), guest);
    String refresh = renew(stay);
    stays.save(stay);
    return refresh;
  }

  /** Takes a pass, and gives the next one. */
  @Transactional(noRollbackFor = Refused.class)
  public Swapped swap(String refresh) {
    String[] parts = refresh.split("\\\\.", 2);
    Stay stay = stays.lock(parts[0]).orElseThrow(() -> new Refused(NO));
    boolean newest = parts.length == 2 && MessageDigest.isEqual(hash(parts[1]).getBytes(StandardCharsets.UTF_8), stay.getHash().getBytes(StandardCharsets.UTF_8));
    if (!newest || stay.getEndsAt() <= watch.seconds()) {
      stays.delete(stay); // An old pass comes back, so two people have it. Nobody knows who is who.
      throw new Refused(NO);
    }
    return new Swapped(stay.getGuest(), renew(stay));
  }

  /** Logged out, here. */
  void end(String refresh) {
    stays.deleteById(refresh.split("\\\\.", 2)[0]);
  }

  /** Logged out, everywhere. */
  @Transactional
  public void endAll(String guest) {
    stays.deleteByGuest(guest);
  }

  /** From now on, only this new pass is good. The table never sees it. */
  private String renew(Stay stay) {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String secret = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    stay.renew(hash(secret), watch.seconds() + LASTS);
    return stay.getId() + "." + secret;
  }

  private static String hash(String secret) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }
}
`,
  'Codes.java': `/** The six digits that change every 30 seconds. The phone and the server work them out from the same secret. */
@Component
class Codes {
  private final SecureRandom random = new SecureRandom();
  private final Watch watch;

  Codes(Watch watch) {
    this.watch = watch;
  }

  /** A new secret of 20 bytes, in Base32. */
  String newSecret() {
    byte[] bytes = new byte[20];
    random.nextBytes(bytes);
    return Base32.encode(bytes);
  }

  /** The code with this number. */
  String at(byte[] secret, long number) {
    try {
      Mac mac = Mac.getInstance("HmacSHA1");
      mac.init(new SecretKeySpec(secret, "HmacSHA1"));
      byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(number).array());
      int from = hash[19] & 15; // The last half byte says where to look.
      int digits = ByteBuffer.wrap(hash).getInt(from) & 0x7fffffff;
      return "%06d".formatted(digits % 1_000_000);
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  /** The number of this code, if it's from now, or one earlier or later, and newer than the last one. Otherwise -1. */
  long find(String secret, String code, long last) {
    long now = watch.seconds() / 30;
    for (long number = Math.max(now - 1, last + 1); number <= now + 1; number++) {
      if (MessageDigest.isEqual(at(Base32.decode(secret), number).getBytes(StandardCharsets.UTF_8), code.getBytes(StandardCharsets.UTF_8))) {
        return number;
      }
    }
    return -1;
  }
}
`,
}
