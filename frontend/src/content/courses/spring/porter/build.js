// The build of module 9: a server that people sign in at, with everything written by hand. Spring's own tools
// make and read the same tokens in the checks, and the codes are compared with the numbers in the standard.
import { asks, careful, step, telling, tidy, works } from '../../../checks.js'
import { file, forged, inside } from '../parts.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const PASSWORDS = { ada: 'blue-train-7', bo: 'red-signal-3', dora: 'open-the-gates' }
const MINUTE = 60
const DAY = 24 * 60 * MINUTE
const refused = { status: 401 }

const JUDGE = {
  ...file('Judge.java', `// Only for the checks: looks behind the desk, and has Spring's own tools for tokens.
record Wanted(String token) {}

@RestController
@RequestMapping("/judge")
class Judge {
  private final Tokens tokens;
  private final Codes codes;
  private final GuestRepository guests;
  private final StayRepository stays;
  private final Watch watch;
  private final SecretKeySpec key;

  Judge(Tokens tokens, Codes codes, GuestRepository guests, StayRepository stays, Watch watch, @Value("\${porter.key}") String secret) {
    this.tokens = tokens;
    this.codes = codes;
    this.guests = guests;
    this.stays = stays;
    this.watch = watch;
    this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  @Bean
  @Order(2)
  SecurityFilterChain judges(HttpSecurity http) throws Exception {
    return http
        .securityMatcher("/judge/**")
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
        .build();
  }

  @PostMapping("/make")
  String make(@RequestBody Claims claims) {
    return tokens.make(claims);
  }

  @PostMapping("/read")
  Claims read(@RequestBody Wanted wanted) {
    return tokens.read(wanted.token());
  }

  @PostMapping("/spring/make")
  String springMakes(@RequestBody Claims claims) {
    JwtClaimsSet set = JwtClaimsSet.builder()
        .subject(claims.sub())
        .claim("use", claims.use())
        .claim("role", claims.role())
        .issuedAt(Instant.ofEpochSecond(claims.iat()))
        .expiresAt(Instant.ofEpochSecond(claims.exp()))
        .build();
    JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
    return NimbusJwtEncoder.withSecretKey(key).build().encode(JwtEncoderParameters.from(header, set)).getTokenValue();
  }

  @PostMapping("/spring/read")
  Map<String, Object> springReads(@RequestBody Wanted wanted) {
    Jwt jwt = NimbusJwtDecoder.withSecretKey(key).build().decode(wanted.token());
    return Map.of("sub", jwt.getSubject(), "use", jwt.getClaimAsString("use"), "until", jwt.getExpiresAt().getEpochSecond());
  }

  @GetMapping("/guests/{name}")
  Guest guest(@PathVariable String name) {
    return guests.findByName(name).orElseThrow();
  }

  @GetMapping("/stays")
  List<Stay> stays() {
    return stays.findAll();
  }

  /** The code with this number, for the secret of the standard. */
  @GetMapping("/codes/{number}")
  String code(@PathVariable long number) {
    return codes.at("12345678901234567890".getBytes(StandardCharsets.UTF_8), number);
  }

  /** What the app on a phone shows now, or so many codes later. */
  @GetMapping("/phone/{secret}/{later}")
  String phone(@PathVariable String secret, @PathVariable long later) throws GeneralSecurityException {
    byte[] number = new byte[8];
    long rest = watch.seconds() / 30 + later;
    for (int i = 7; i >= 0; i--) {
      number[i] = (byte) (rest % 256);
      rest /= 256;
    }
    Mac mac = Mac.getInstance("HmacSHA1");
    mac.init(new SecretKeySpec(Base32.decode(secret), "HmacSHA1"));
    byte[] hash = mac.doFinal(number);
    int at = hash[hash.length - 1] & 0xf;
    long code = (hash[at] & 0x7f) * 16777216L + (hash[at + 1] & 0xff) * 65536L + (hash[at + 2] & 0xff) * 256L + (hash[at + 3] & 0xff);
    String digits = String.valueOf(code % 1000000);
    return "0".repeat(6 - digits.length()) + digits;
  }
}
`), forChecks: true }
/** Counts how often somebody does the slow work for a password. */
const COUNTER = file('CountingEncoder.java', `@Component
@Primary
class CountingEncoder implements PasswordEncoder {
  private final PasswordEncoder real = new BCryptPasswordEncoder();
  int times;

  @Override
  public String encode(CharSequence password) {
    times++;
    return real.encode(password);
  }

  @Override
  public boolean matches(CharSequence password, String hash) {
    times++;
    return real.matches(password, hash);
  }
}

@RestController
class HowOften {
  private final CountingEncoder encoder;

  HowOften(CountingEncoder encoder) {
    this.encoder = encoder;
  }

  @GetMapping("/judge/times")
  int times() {
    int now = encoder.times;
    encoder.times = 0;
    return now;
  }
}
`)
const CELLAR = file('Cellar.java', `@RestController
class Cellar {

  @GetMapping("/api/cellar")
  Map<String, String> cellar() {
    return Map.of("says", "Nobody should be here.");
  }
}
`)

// ---- Tokens ----
const now = () => Math.floor(Date.now() / 1000)
const claims = (sub, more) => ({ sub, use: 'door', role: 'GUEST', iat: now(), exp: now() + 5 * MINUTE, ...more })
// The time is read when the check runs. Somebody may have had the page open for hours by then.
const makes = (sub, more, { from = 'make', ...want } = {}) => [`POST /judge/${from}`, { send: () => claims(sub, typeof more === 'function' ? more() : more), keep: (k, r) => { k.token = r.body }, ...want }]
const reads = (token, want, by = 'read') => [`POST /judge/${by}`, { send: k => ({ token: typeof token === 'function' ? token(k) : token }), ...want }]
const url = text => btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
/** The key of these is "only-for-trying-things-out-never-for-a-real-door", and they last until 2100. */
const OLD = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhZGEiLCJ1c2UiOiJkb29yIiwicm9sZSI6IkdVRVNUIiwiaWF0IjoxNzY3MjI1NjAwLCJleHAiOjQxMDI0NDQ4MDB9.N8hIpnUqGkjj1rEhYlrZ5Tw7_JbjwHCddasK1Mp9bkE'

// ---- People ----
const room = (token, want) => ['GET /api/room', { ...(token && { bearer: token }), ...want }]
const office = (token, want) => ['GET /api/office', { ...(token && { bearer: token }), ...want }]
/** Logs in, and keeps the keys under this name. */
const login = (name, want, { as = name, password = PASSWORDS[name] } = {}) => ['POST /api/login', { send: { name, password }, keep: (k, r) => { k[as] = r.body }, ...want }]
const wrong = (name = 'ada', want) => login(name, { ...refused, ...want }, { as: 'nobody', password: 'not-this-one' })
const tries = (n, name) => Array.from({ length: n }, () => wrong(name))
const access = as => k => k[as].access
const enters = (as, want) => room(access(as), want)
const later = seconds => [`POST /play/clock/${seconds}`, {}]
/** Changes the pass of this login for new keys. What was there before is kept as `old`. */
const swaps = (as, want, { pass = k => k[as].refresh } = {}) => ['POST /api/refresh', { send: k => ({ refresh: pass(k) }), keep: (k, r) => { if (r.status === 200) { k.old = k[as]; k[as] = r.body } }, ...want }]
const leaves = (as, want) => ['POST /api/logout', { send: k => ({ refresh: k[as].refresh }), status: 204, ...want }]
const keys = ({ body }) => (typeof body?.access === 'string' && typeof body?.refresh === 'string' ? null : 'There should be two keys, access and refresh.')

// ---- Codes ----
/** Goes on to the next half minute, so that none of them ends in the middle of a check. */
const FRESH = [() => `POST /play/clock/${30 - (now() % 30)}`, {}]
const wantsCodes = (as, want) => ['POST /api/codes', { bearer: access(as), keep: (k, r) => { if (r.status === 200) k.secret = r.body.secret }, ...want }]
const phone = (later = 0) => [k => `GET /judge/phone/${k.secret}/${later}`, { keep: (k, r) => { k.code = r.body } }]
const confirms = (as, want, code = k => k.code) => ['POST /api/codes/confirm', { bearer: access(as), send: k => ({ code: code(k) }), status: 204, ...want }]
const types = (as, want, code = k => k.code) => ['POST /api/login/code', { send: k => ({ half: k[as].half, code: code(k) }), keep: (k, r) => { if (r.status === 200) k[as] = r.body }, ...want }]
/** A code that's certainly wrong. */
const other = k => String((Number(k.code) + 500000) % 1000000).padStart(6, '0')
const half = ({ body }) => (body?.access || body?.refresh ? 'A code is still missing, so there should be no keys yet.' : typeof body?.half === 'string' ? null : 'There should be half a ticket, in half.')
/** Ada has codes on her phone. A code works once, so the next one comes 30 seconds later. */
const WITH_CODES = [FRESH, login('ada'), wantsCodes('ada'), phone(), confirms('ada'), later(30)]

/** The real thing, asked from several threads at once. */
const send = (u, address, body, token) => u.http('POST', address, { body, ...(token && { headers: { Authorization: `Bearer ${token}` } }) })

export default {
  page,
  intro: 'You arrive at a motel late in the evening. At the desk, you show who you are, **once**. Then you get a key. It opens your room, and nobody at the doors asks for your name again. After a while, it stops working. That’s how nearly every app on your phone lets you in, and there are companies that sell nothing else. Today you build the whole thing with your own hands: keys that can’t be forged, passes that notice a thief, and the six digits from your phone. On the page, you’ll have a real QR code to scan, and somebody who tries hard to break in.',
  steps: [
    '**A key that can’t be forged.** In `Tokens.java`, make a real JWT. It has three parts with dots between them: a header `{"alg":"HS256","typ":"JWT"}`, the claims as JSON, and the signature, each of them in Base64 for addresses, without padding. The signature is HMAC-SHA256 of the first two parts, with the key from the setting `porter.key`. `read` gives the claims back, but only if this server has signed them, and if `exp` isn’t over. Everything else is a `BadToken`.',
    '**At the doors.** `TokenFilter` looks for the header `Authorization: Bearer …`, reads the token, and tells Spring who that is. Only tokens with `use` = `door` open doors. A bad one gets a 401 at once, with `WWW-Authenticate: Bearer error="invalid_token"`. In `SecurityConfig`, put your filter in, and write the rules. The page, `/error`, the lobby and the desk (`/api/guests`, `/api/login`, `/api/login/code`, `/api/refresh`, `/api/logout`) are for everybody. The office is for `DESK`. All other doors need a key. Without one, it’s a 401. There are no sessions.',
    '**At the desk.** In `Desk.java`, write `join` and `login`. The `access` key is a token for the `door`, with the name and the role in it, and it’s good for 5 minutes. (`refresh` and `half` stay `null` for now.) If something is wrong, throw `Refused`, always with the same words. Nobody may find out which names exist: not from the answer, and not from **how long it takes**.',
    '**Enough is enough.** Somebody has a list with a million passwords, and a lot of time. In `Guest.java`, count the wrong tries. After five of them, the guest is shut out for 15 minutes, even with the right password. A right one before that sets the count back to zero. Then use it in `login`. A thief doesn’t queue, so it has to work if all guesses come at the same moment.',
    '**A pass for the next key.** Five minutes are short, and nobody wants to type a password 200 times a day. So `login` gives a `refresh` pass, too. It’s good for 30 days, but only **once**: `refresh` in `Desk` takes it, and gives a new key and a new pass. If an old pass comes back, two people have it, and one of them is a thief. Then the whole stay ends, for both. In `Stays.java`, write `begin` and `swap`. The table may only hold a hash.',
    '**Good night.** `end` logs out here, and `endAll` everywhere, for the evening when you’ve lost your phone. Whoever logs out twice, or with a pass that’s long gone, gets a 204 as well. They’re out, and that’s what they wanted.',
    '**Six digits.** In `Codes.java`, write the codes that the app on a phone shows. The number of a code is the seconds since 1970, divided by 30. Make 8 bytes of it, and an HMAC-**SHA1** with the secret. The last 4 bits of that say where to look: take the 4 bytes from there, throw away the first bit, and keep the last six digits. `find` also takes the code before and the one after, as clocks are never the same. In `Desk`, `startCodes` gives a secret and the link for the QR code: `otpauth://totp/Porter:ada?secret=…&issuer=Porter`. Only when `confirmCodes` has seen a right code are they on. From then on, nobody can start anew: that’s a `Taken`.',
    '**Two steps.** If the codes are on, `login` only gives `half` a ticket: a token with `use` = `code`, for 5 minutes. It opens no door. `code` takes it together with the six digits, and gives the keys. Each code works once, even if a thief has read it over your shoulder. And a wrong code is a wrong try, like a wrong password.',
  ],
  tips: [
    'You wrote `sign` in the stop about links. This time, let it give back Base64: `Base64.getUrlEncoder().withoutPadding().encodeToString(…)`. For `read`, take the token apart with `token.split("\\\\.", -1)`, sign the first two parts **yourself**, and compare your signature with the third part, using `MessageDigest.isEqual`. Then there’s no need to look at the header at all. JSON: `json.writeValueAsBytes(claims)` and `json.readValue(bytes, Claims.class)`.',
    'In the filter: `UsernamePasswordAuthenticationToken.authenticated(name, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)))`. Put it into `SecurityContextHolder.createEmptyContext()`, and that into the `SecurityContextHolder`. In the rules: `.addFilterBefore(new TokenFilter(tokens), UsernamePasswordAuthenticationFilter.class)`, `SessionCreationPolicy.STATELESS`, and `.exceptionHandling(errors -> errors.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))`.',
    '`matches` is slow on purpose. If you only call it for names that exist, the others get their answer 80 ms sooner, and that’s how a thief collects names. So give `Desk` the hash of a password that nobody has, made in the constructor, and compare with that one if there’s no such guest. Do it before you look at anything else.',
    'Get the guest with `guests.lock(name)`, in a `@Transactional` method, and guesses that come together have to queue. But then: you call `guest.wrong(…)`, you throw a `Refused`, and the transaction is rolled back, **with your count**. You know the cure: `@Transactional(noRollbackFor = Refused.class)`.',
    'A pass is `stay.getId() + "." + secret`. The secret is 32 bytes from a `SecureRandom`, in Base64. Store its SHA-256 with `stay.renew(…)`. bcrypt isn’t necessary: nobody can guess 32 random bytes. In `swap`, get the stay with `stays.lock(id)`. If the hash isn’t the newest one, delete the stay, and throw. It’s the same trap as before: without `noRollbackFor`, the stay comes back. And leave `@Transactional` off `refresh` in `Desk`, or that one would roll it back.',
    'For `end`, the part before the dot is enough: `deleteById` doesn’t mind if there’s nothing. `deleteByGuest` changes several rows, so it needs a `@Transactional` around it.',
    '`ByteBuffer.allocate(8).putLong(number).array()` makes the 8 bytes. `ByteBuffer.wrap(hash).getInt(from) & 0x7fffffff` reads 4 of them without the first bit. `"%06d".formatted(…)` keeps the zeros in front. In `find`, begin at `Math.max(now - 1, last + 1)`. The entity has what you need: `expectCodes`, `turnCodesOn` and `usedCode`.',
    'Think of a thief who has the password, but not the phone. If `login` sets the wrong tries back to zero as soon as the password is right, they can guess four codes, log in again, guess four more, and so on. A million codes are soon through. So only forget the wrong tries when everything was right.',
  ],
  given: [...GIVEN, JUDGE],
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        asks('What goes in comes out again', makes('ada', { exp: 4102444800, iat: 1767225600 }), reads(k => k.token, { body: claims('ada', { exp: 4102444800, iat: 1767225600 }) })),
        asks('It’s a real JWT, and Spring can read it', makes('ada', {}, { that: ({ body }) => {
          const parts = String(body).split('.')
          if (parts.length !== 3) return `A token has three parts with dots between them, but yours has ${parts.length}.`
          if (/[^\w.-]/.test(body)) return 'There’s a letter in the token that can’t be in an address. Use the Base64 encoder for addresses, without padding.'
          const { alg, typ } = inside(`.${parts[0]}`)
          return alg === 'HS256' && typ === 'JWT' ? null : 'The header should say {"alg":"HS256","typ":"JWT"}.'
        } }), reads(k => k.token, { has: { sub: 'ada', use: 'door' } }, 'spring/read')),
        asks('You can read what Spring has made', makes('bo', { role: 'DESK' }, { from: 'spring/make' }), reads(k => k.token, { has: { sub: 'bo', use: 'door', role: 'DESK' } })),
      ),
      ...careful(
        telling('Somebody writes `DESK` into their token, or another name. The signature stays the same.', asks('Nobody can change what’s in it', makes('ada'), reads(k => forged(k.token, { role: 'DESK' }), refused), reads(k => forged(k.token, { sub: 'dora' }), refused), reads(k => forged(k.token, { exp: 4102444800 }), refused), reads(k => k.token))),
        telling('The header says `"alg":"none"`, and there’s no signature. Many servers have fallen for this.', asks('“No signature needed” fools nobody', makes('ada'), reads(k => `${url('{"alg":"none","typ":"JWT"}')}.${k.token.split('.')[1]}.`, refused), reads(k => `${url('{"alg":"none","typ":"JWT"}')}.${k.token.split('.').slice(1).join('.')}`, refused))),
        asks('A token has an end', makes('ada', () => ({ exp: now() + 100 })), reads(k => k.token), later(200), reads(k => k.token, refused)),
        asks('Nonsense is refused, too', ...['', '.', '..', 'ada', 'a.b', 'a.b.c', 'a.b.c.d', '{}.{}.{}', 'ü.ü.ü', `${url('{}')}.${url('{}')}.`].map(t => reads(t, refused)), makes('ada'), reads(k => `${k.token}.`, refused), reads(k => k.token.slice(0, -1), refused), reads(k => `${k.token}A`, refused)),
        { ...telling('This server has another key than the one that has signed the token.', asks('A token from another server is worth nothing here', reads(OLD, refused))), settings: { 'porter.key': 'the-key-of-another-motel-three-streets-away' } },
      ),
    ),
    ...step(2,
      ...works(
        asks('With a key, you get in', makes('ada'), room(k => k.token, { body: { says: 'Sleep well, ada.' } }), makes('bo'), room(k => k.token, { body: { says: 'Sleep well, bo.' } })),
        asks('Without one, you don’t', room(null, refused), ['GET /api/lobby', {}]),
        asks('The office is for the desk', makes('ada'), office(k => k.token, { status: 403 }), makes('dora', { role: 'DESK' }), office(k => k.token, { has: { says: 'The safe is behind the picture, dora.' } }), office(null, refused)),
      ),
      ...careful(
        asks('A bad key is a 401, and says why', makes('ada'), room(k => forged(k.token, { sub: 'dora' }), { ...refused, that: ({ headers }) => (/Bearer.*invalid_token/.test(headers['www-authenticate'] ?? '') ? null : 'The answer should have the header WWW-Authenticate: Bearer error="invalid_token".') }), room('nonsense', refused), later(301), room(k => k.token, refused)),
        asks('Not every token opens doors', makes('ada', { use: 'code' }), room(k => k.token, refused), office(k => k.token, refused)),
        { ...telling('Somebody has added `/api/cellar`, and has forgotten to write a rule for it.', asks('A door that nobody thought of is shut', ['GET /api/cellar', refused], makes('ada'), ['GET /api/cellar', { bearer: k => k.token }])), with: [CELLAR] },
        asks('Nobody gets a session', makes('ada'), room(k => k.token, { that: ({ headers }) => (headers['set-cookie'] ? 'There’s a cookie in the answer. With tokens, the server has nothing to remember, so switch the sessions off.' : null) }), room(null, refused)),
        asks('What a key changes, isn’t blocked', makes('dora', { role: 'DESK' }), ['PUT /api/office/guests/bo/role/DESK', { bearer: k => k.token, body: { name: 'bo', role: 'DESK' } }]),
      ),
    ),
    ...step(3,
      ...works(
        asks('Show your password once, and get a key', login('ada', { that: ({ body }) => { const c = body?.access ? inside(body.access) : null; return !c ? 'There should be a token in access.' : c.sub !== 'ada' || c.use !== 'door' || c.role !== 'GUEST' ? `The token should be for the door, for ada, a GUEST. It says ${JSON.stringify(c)}.` : c.exp - c.iat !== 5 * MINUTE ? `The key should be good for 300 seconds, but it’s ${c.exp - c.iat}.` : null } }), enters('ada', { body: { says: 'Sleep well, ada.' } })),
        asks('New guests can come', ['POST /api/guests', { send: { name: 'cleo', password: 'yellow-lamp-9' }, status: 201, body: { name: 'cleo' } }], login('cleo', {}, { password: 'yellow-lamp-9' }), enters('cleo', { body: { says: 'Sleep well, cleo.' } }), office(access('cleo'), { status: 403 })),
        asks('Dora works at the desk', login('dora'), office(access('dora'))),
      ),
      ...careful(
        asks('A wrong password and a wrong name get the same answer', wrong('ada', { keep: (k, r) => { k.said = JSON.stringify(r.body) } }), wrong('nobody', { that: (r, k) => (JSON.stringify(r.body) === k.said ? null : 'The two answers are different, so a thief learns which names exist.') })),
        { ...telling('Counts how often somebody does the slow work with bcrypt.', asks('And both of them take the same time', wrong('ada'), ['GET /judge/times', {}], wrong('ada'), ['GET /judge/times', { body: 1 }], wrong('nobody'), ['GET /judge/times', { that: ({ body }) => (body === 1 ? null : `For a name that exists, there’s one slow comparison. For one that doesn’t, there ${body === 1 ? 'is' : 'are'} ${body}. A thief only needs a stopwatch.`) }])), with: [COUNTER] },
        asks('The table never sees a password', ['POST /api/guests', { send: { name: 'cleo', password: 'yellow-lamp-9' }, status: 201 }], ['GET /judge/guests/cleo', { that: ({ body }) => (/^\$2[aby]\$/.test(body?.hash) ? null : `A thief would read “${body?.hash}” in the table.`) }]),
        asks('A name is taken once', ['POST /api/guests', { send: { name: 'ada', password: 'something-else' }, status: 409 }], login('ada')),
        asks('Too short, and too long', ['POST /api/guests', { send: { name: 'cleo', password: 'short' }, status: 400 }], ['POST /api/guests', { send: { name: 'cleo', password: 'ü'.repeat(40) }, status: 400 }]),
      ),
    ),
    ...step(4,
      ...works(
        asks('After five wrong tries, even the right password is refused', ...tries(5), login('ada', refused)),
        asks('A quarter of an hour later, it works again', ...tries(5), later(14 * MINUTE), login('ada', refused), later(2 * MINUTE), login('ada'), enters('ada')),
        asks('Getting it right sets the count back', ...tries(4), login('ada'), ...tries(4), login('ada')),
      ),
      ...careful(
        asks('Nobody notices that it’s shut', ...tries(4), wrong('ada', { keep: (k, r) => { k.said = JSON.stringify(r.body) } }), login('ada', { ...refused, that: (r, k) => (JSON.stringify(r.body) === k.said ? null : 'The answer has changed, so a thief learns that ada exists, and when to come back.') })),
        asks('Everybody else can still come in', ...tries(5), login('bo'), enters('bo')),
        asks('Trying again doesn’t make it longer', ...tries(5), later(10 * MINUTE), ...tries(3), later(6 * MINUTE), login('ada')),
        asks('Afterwards, there are five new tries', ...tries(5), later(16 * MINUTE), ...tries(4), login('ada')),
        { name: 'Two guesses at the same moment are two', hereOnly: true, run: t => t.atOnce({
          start: u => { for (let i = 0; i < 3; i++) send(u, '/api/login', { name: 'ada', password: 'not-this-one' }) },
          callers: ['one thief', 'another one'].map((who, i) => [who, u => send(u, '/api/login', { name: 'ada', password: `guess-${i}` })]),
          judge: (_, u) => (send(u, '/api/login', { name: 'ada', password: PASSWORDS.ada }).status === 401 ? null : 'Three wrong tries, and then two more at the same moment, are five. But the right password still works, so one of them wasn’t counted.'),
        }) },
      ),
    ),
    ...step(5,
      ...works(
        asks('A pass gives you the next key', login('ada', { that: keys }), later(6 * MINUTE), enters('ada', refused), swaps('ada', { that: keys }), enters('ada', { body: { says: 'Sleep well, ada.' } })),
        asks('And so on, all week', login('ada'), ...Array.from({ length: 7 }, () => [later(DAY), swaps('ada'), enters('ada')]).flat()),
        telling('The page, the thief: both have the same pass. Whoever comes second gives it away.', asks('An old pass comes back, and it’s over for both', login('ada'), swaps('ada'), swaps('ada', refused, { pass: k => k.old.refresh }), swaps('ada', refused))),
      ),
      ...careful(
        asks('The table only has a hash', login('ada'), ['GET /judge/stays', { that: ({ body }, k) => (body?.length !== 1 ? `Ada has logged in once, so there should be one stay. There ${body?.length === 1 ? 'is' : 'are'} ${body?.length ?? 'none'}.` : k.ada.refresh.split('.').slice(1).some(part => JSON.stringify(body).includes(part)) ? 'The secret of the pass is in the table. Whoever steals the table has a pass for every guest.' : null) }]),
        asks('Two phones are two stays', login('ada', {}, { as: 'phone' }), login('ada', {}, { as: 'laptop' }), swaps('phone'), swaps('phone', refused, { pass: k => k.old.refresh }), swaps('laptop'), enters('laptop')),
        asks('After 30 days without a visit, it’s over', login('ada'), later(29 * DAY), swaps('ada'), later(29 * DAY), swaps('ada'), later(31 * DAY), swaps('ada', refused)),
        asks('A made-up pass is refused', ...['ada', '.', 'a.b', '1.2.3', '….…'].map(t => swaps('ada', refused, { pass: () => t })), login('ada'), swaps('ada', refused, { pass: k => k.ada.access })),
        asks('Every pass is another one', login('ada', { keep: (k, r) => { k.ada = r.body; k.all = [r.body.refresh] } }), ...Array.from({ length: 4 }, () => swaps('ada', { that: ({ body }, k) => (k.all.includes(body.refresh) ? 'This pass was given out before.' : body.refresh.split('.').slice(1).join('.').length < 32 ? 'The secret of the pass is so short that somebody could guess it.' : void k.all.push(body.refresh)) }))),
        asks('A new role counts from the next key on', login('bo'), login('dora'), ['PUT /api/office/guests/bo/role/DESK', { bearer: access('dora') }], office(access('bo'), { status: 403 }), swaps('bo'), office(access('bo'))),
        { name: 'The same pass, twice at the same moment', hereOnly: true, run: t => {
          const seen = {}
          return t.atOnce({
            start: u => { seen.pass = send(u, '/api/login', { name: 'ada', password: PASSWORDS.ada }).body.refresh },
            callers: ['Ada', 'the thief'].map(who => [who, u => send(u, '/api/refresh', { refresh: seen.pass })]),
            judge: (replies, u) => {
              const good = replies.filter(r => r.status === 200)
              if (good.length !== 1) return `One of them should get new keys, and the other one a 401. The answers were ${replies.map(r => r.status).join(' and ')}.`
              return send(u, '/api/refresh', { refresh: good[0].body.refresh }).status === 401 ? null : 'Two people have used the same pass, so the whole stay should be over. But the next pass still works.'
            },
          })
        } },
      ),
    ),
    ...step(6,
      ...works(
        asks('Whoever logs out needs the password again', login('ada'), leaves('ada'), swaps('ada', refused), login('ada'), swaps('ada')),
        asks('Everywhere means everywhere', login('ada', {}, { as: 'phone' }), login('ada', {}, { as: 'laptop' }), ['POST /api/logout/everywhere', { bearer: access('laptop'), status: 204 }], swaps('phone', refused), swaps('laptop', refused)),
      ),
      ...careful(
        asks('Here only means here', login('ada', {}, { as: 'phone' }), login('ada', {}, { as: 'laptop' }), leaves('phone'), swaps('laptop'), swaps('phone', refused)),
        asks('Other guests stay', login('ada'), login('bo'), ['POST /api/logout/everywhere', { bearer: access('ada'), status: 204 }], swaps('bo'), enters('bo')),
        asks('Twice is fine', login('ada'), leaves('ada'), leaves('ada'), ['POST /api/logout', { send: { refresh: 'never-heard-of-it' }, status: 204 }], ['POST /api/logout/everywhere', refused]),
      ),
    ),
    ...step(7,
      ...works(
        telling('The secret is `12345678901234567890`. These ten codes are in the standard, RFC 4226.', asks('The ten codes of the standard', ...['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'].map((code, i) => [`GET /judge/codes/${i}`, { that: ({ body }) => (String(body) === code ? null : `The code with the number ${i} should be ${code}, but it’s ${body}.`) }]))),
        asks('A phone gets its secret', FRESH, login('ada'), wantsCodes('ada', { that: ({ body }) => (!/^[A-Z2-7]{32}$/.test(body?.secret) ? 'The secret should be 20 random bytes in Base32. That makes 32 letters and digits.' : body.link !== `otpauth://totp/Porter:ada?secret=${body.secret}&issuer=Porter` ? `The link should be otpauth://totp/Porter:ada?secret=${body.secret}&issuer=Porter, but it’s ${body.link}.` : null) }), phone(), confirms('ada'), ['GET /judge/guests/ada', { has: { codesOn: true } }]),
      ),
      ...careful(
        asks('Zeros in front are digits, too', ...[[37037036, '081804'], [37037037, '050471'], [41152263, '005924']].map(([number, code]) => [`GET /judge/codes/${number}`, { that: ({ body }) => (String(body) === code ? null : `The code with the number ${number} should be ${code}, but it’s ${body}.`) }])),
        asks('A clock may be a little wrong', FRESH, login('ada'), wantsCodes('ada'), phone(-1), confirms('ada'), login('bo'), wantsCodes('bo'), phone(1), confirms('bo')),
        asks('But not by a minute', FRESH, login('ada'), wantsCodes('ada'), phone(-2), confirms('ada', refused), phone(2), confirms('ada', refused)),
        asks('A wrong code turns nothing on', FRESH, login('ada'), confirms('ada', refused, () => '123456'), wantsCodes('ada'), phone(), confirms('ada', refused, other), ['GET /judge/guests/ada', { has: { codesOn: false } }]),
        asks('Until then, you can start anew', FRESH, login('ada'), wantsCodes('ada', { keep: (k, r) => { k.first = r.body.secret } }), wantsCodes('ada', { that: ({ body }, k) => (body.secret === k.first ? 'It’s the same secret again.' : null) }), phone(), confirms('ada')),
        telling('A thief has the key of somebody who has gone for a coffee. With a new secret, the codes would come to another phone.', asks('Afterwards, nobody can swap the phone', FRESH, login('ada'), wantsCodes('ada'), phone(), confirms('ada'), wantsCodes('ada', { status: 409 }), ['GET /judge/guests/ada', { that: ({ body }, k) => (body.codesOn && body.codeSecret === k.secret ? null : 'The old secret is gone.') }])),
      ),
    ),
    ...step(8,
      ...works(
        asks('First the password, then the code', ...WITH_CODES, login('ada', { that: half }), phone(), types('ada', { that: keys }), enters('ada'), swaps('ada'), enters('ada')),
        asks('Without codes, nothing has changed', ...WITH_CODES, login('bo', { that: keys }), enters('bo')),
        asks('A wrong code doesn’t help', ...WITH_CODES, login('ada'), phone(), types('ada', refused, other), types('ada')),
      ),
      ...careful(
        asks('Half a ticket opens no door', ...WITH_CODES, login('ada'), room(k => k.ada.half, refused), swaps('ada', refused, { pass: k => k.ada.half })),
        asks('A key isn’t half a ticket', ...WITH_CODES, login('ada'), phone(), types('ada'), later(30), phone(), ['POST /api/login/code', { send: k => ({ half: k.ada.access, code: k.code }), ...refused }]),
        telling('Somebody looks over Ada’s shoulder. They know her password, too.', asks('A code that was used is worth nothing', ...WITH_CODES, login('ada'), login('ada', {}, { as: 'thief' }), phone(), types('ada'), types('thief', refused))),
        asks('Five wrong codes, and it’s shut', ...WITH_CODES, login('ada'), phone(), ...Array.from({ length: 5 }, () => types('ada', refused, other)), types('ada', refused), login('ada', refused), later(16 * MINUTE), login('ada'), phone(), types('ada')),
        telling('A thief has the password, but not the phone. After four wrong codes, they log in again.', asks('Logging in again gives no new tries', ...WITH_CODES, login('ada'), phone(), ...Array.from({ length: 4 }, () => types('ada', refused, other)), login('ada'), types('ada', refused, other), types('ada', refused))),
        asks('Half a ticket is good for five minutes', ...WITH_CODES, login('ada'), later(6 * MINUTE), phone(), types('ada', refused)),
        asks('The wrong password is still a wrong password', ...WITH_CODES, wrong('ada'), login('ada', { that: half })),
      ),
    ),
    ...tidy(
      ['Every time comes from the watch', (_, files) => Object.entries(files).every(([name, code]) => name === 'Watch.java' || name === 'Judge.java' || !/System\.currentTimeMillis|Instant\.now|LocalDateTime\.now|new Date\(/.test(code)), 'If one class looks at another clock, you can’t test what happens in 30 days. Ask `watch.seconds()`.'],
      ['Secrets are compared slowly', (_, files) => ['Tokens.java', 'Codes.java', 'Stays.java'].every(name => /MessageDigest\s*\.\s*isEqual/.test(files[name] ?? '')), '`equals` stops at the first letter that’s wrong. Whoever measures the time very often can find one letter after the other. `MessageDigest.isEqual` always looks at all of them: use it in `Tokens`, `Stays` and `Codes`.'],
      ['Nobody can foresee a secret', code => !/new Random\(|Math\.random\(|ThreadLocalRandom/.test(code) && /new SecureRandom\(/.test(code), 'After a few numbers from a `Random`, one can work out all the others. For secrets, there’s `SecureRandom`.'],
      ['Only one class knows how to sign', (_, files) => Object.entries(files).every(([name, code]) => name === 'Tokens.java' || name === 'Judge.java' || !/HmacSHA256/.test(code)), 'If a second class can make tokens, it’s only a matter of time until one of them forgets a check.'],
    ),
  ],
  hints: [
    'If a check says 500, look at the log below: it names the line. If it’s a 403 where you expected a 401, Spring doesn’t know how to ask for a login. The `authenticationEntryPoint` is missing.',
    'You’ve counted, or ended a stay, and afterwards it’s as if nothing had happened? You threw an exception, and the transaction was rolled back. Look for a `@Transactional` without `noRollbackFor`, also in the method that called yours.',
    'If only the checks with two at the same moment fail, something is read before the lock. Get the guest or the stay with `lock`, and only then look at what’s in it.',
  ],
  takeaway: 'You’ve built what companies like Okta and Auth0 live on. A password is shown once, a key opens doors for five minutes, a pass notices when there are two of it, and a stolen password alone is worth nothing. And you know why each part is there, because you’ve seen what happens without it.',
  ideas: [
    '**Lost phone.** Whoever loses their phone is shut out for ever at the moment. When the codes are turned on, give out ten long words to print, each of them good for one login. Store only their hashes.',
    '**A new key for the motel.** One day, `porter.key` has to be changed, and nobody should be thrown out. Write the name of the key into the header, as `kid`, and keep two: the new one signs, and both can read. After five minutes, the old one can go.',
    '**Where am I logged in?** Show each guest the list of their stays: which browser, since when, last used when, and a button for each of them that ends it. Google and Instagram have this page, and now you know how it works.',
  ],
  interview: [
    ['Why two tokens, and not one?', 'The access token is checked with a signature only, without the database. That’s fast, and every service can do it, but nobody can take it back. So it’s short. The refresh token lasts for weeks, but it’s only ever sent to one address, and that one looks into the database. So I can end it at any time.'],
    ['Somebody steals a refresh token. What happens?', 'Each one works once. If the thief uses it first, the owner’s app comes with an old one a few minutes later, and I see that two people have the same token. I can’t know which of them is the thief, so I end the whole stay. The owner has to log in again, and the thief is out.'],
    ['Two tabs refresh at the same moment, and the user is thrown out. What do you do?', 'That happens for real, because to the server it looks like a theft. The best cure is in the browser: only one tab refreshes, and the others wait for it, for example with a lock. Some servers also accept the last token for another ten seconds. That’s more comfortable, but it gives a thief those ten seconds, too.'],
    ['Why bcrypt for the password, but SHA-256 for the refresh token?', 'People choose passwords that others can guess, so guessing has to be slow. The token is 32 random bytes. Nobody can guess that, however fast they are, so a fast hash is enough. It’s there for the day when somebody steals the table.'],
    ['What’s wrong with a JWT for the session of a website?', 'I can’t take it back. If somebody is fired at nine, their token still works until it’s over. With five minutes, that’s fine for most things. For a website with a single server, a session cookie is simpler, and it can be ended at once. Tokens are worth it if several services have to know who’s asking.'],
    ['Can I shut out my boss by typing five wrong passwords?', 'Yes, with this one. It’s the price of locking accounts. So many big sites don’t lock, they slow down, and they count by address as well as by name. A login on a phone that they know isn’t affected. That’s called rate limiting, and it’s the next thing I’ve built.'],
    ['Why do all wrong logins get the same answer?', 'If “no such user” and “wrong password” sound different, I can find out who has an account, for example at a clinic. The time counts as well: comparing a password takes 80 ms. So I compare with a made-up hash if the name doesn’t exist.'],
    ['How do the six digits work without the internet?', 'The phone and the server share a secret since the QR code. Both take the current half minute, make an HMAC of it with the secret, and cut six digits out of the result. Nothing is sent, they only do the same sum. I also accept the code before and the one after, because clocks differ, and each code only once.'],
    ['Would you put this into production?', 'I’d rather take Spring Authorization Server or Keycloak, because thousands of people have tried to break them. But I’d know which settings matter, and why. And I’d find it when something goes wrong.'],
  ],
  readme: NOTES,
  home: HOME,
}
