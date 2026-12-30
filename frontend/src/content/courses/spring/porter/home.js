// What Porter gets at home: a database that stays, a key of its own, and tests with a thief in them.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Give it a key of its own',
  'Whoever knows `porter.key` can make tokens for every door. The one in `application.properties` is on GitHub, so it’s only good for trying things out. Make another one, and give it to the app when it starts:',
  code('export PORTER_KEY="$(openssl rand -base64 48)"\n./mvnw spring-boot:run'),
  'Take out the line `porter.playground=true` as well before anybody else uses it. It lets the page turn the clock.',
  '## Try it with your phone',
  'Log in as ada with `blue-train-7`, turn the codes on, and scan the picture with an app like Google Authenticator, Aegis or 1Password. The codes on your phone will be the right ones, although your server has never spoken to it.',
  'Then take a token to [jwt.io](https://jwt.io), and look at what’s inside. Everybody can read it, so never write a secret into one.',
]

export const HOME = [
  file('home.properties', `# The database is a file, so the guests are still there tomorrow.
spring.datasource.url=jdbc:h2:file:./data/porter
`),
  file('TokensTest.java', `/** Tokens need no database and no Spring, so these take a few milliseconds. */
class TokensTest {
  private final Watch watch = new Watch();
  private final Tokens tokens = new Tokens("a-key-for-tests-that-is-long-enough", new JsonMapper(), watch);

  private String token() {
    return tokens.make(new Claims("ada", "door", "GUEST", watch.seconds(), watch.seconds() + 300));
  }

  @Test
  void whatGoesInComesOut() {
    Claims claims = tokens.read(token());
    assertEquals("ada", claims.sub());
    assertEquals("door", claims.use());
    assertEquals("GUEST", claims.role());
  }

  @Test
  void nobodyCanChangeWhatIsInside() {
    String[] parts = token().split("\\\\.");
    String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8).replace("GUEST", "DESK");
    String changed = Base64.getUrlEncoder().withoutPadding().encodeToString(claims.getBytes(StandardCharsets.UTF_8));
    assertThrows(BadToken.class, () -> tokens.read(parts[0] + "." + changed + "." + parts[2]));
  }

  @Test
  void aTokenOfAnotherServerIsWorthNothing() {
    Tokens other = new Tokens("the-key-of-another-motel-down-the-road", new JsonMapper(), watch);
    assertThrows(BadToken.class, () -> other.read(token()));
  }

  @Test
  void itHasAnEnd() {
    String token = token();
    watch.forward(301);
    assertThrows(BadToken.class, () -> tokens.read(token));
  }

  @Test
  void nonsenseIsRefused() {
    for (String nonsense : List.of("", ".", "..", "ada", "a.b.c", "a.b.c.d", token() + ".")) {
      assertThrows(BadToken.class, () -> tokens.read(nonsense), nonsense);
    }
  }
}
`),
  file('CodesTest.java', `/** The numbers are from the standards: RFC 4226 and RFC 6238. */
class CodesTest {
  private static final byte[] SECRET = "12345678901234567890".getBytes(StandardCharsets.UTF_8);

  private final Watch watch = new Watch();
  private final Codes codes = new Codes(watch);

  @Test
  void theCodesOfTheStandard() {
    List<String> first = List.of("755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489");
    for (int number = 0; number < first.size(); number++) {
      assertEquals(first.get(number), codes.at(SECRET, number));
    }
    assertEquals("081804", codes.at(SECRET, 1111111109 / 30));
  }

  @Test
  void aClockMayBeALittleWrong() {
    String secret = Base32.encode(SECRET);
    long now = watch.seconds() / 30;
    assertEquals(now, codes.find(secret, codes.at(SECRET, now), 0));
    assertEquals(now + 1, codes.find(secret, codes.at(SECRET, now + 1), 0));
    assertEquals(-1, codes.find(secret, codes.at(SECRET, now - 10), 0));
  }

  @Test
  void eachCodeWorksOnce() {
    long now = watch.seconds() / 30;
    assertEquals(-1, codes.find(Base32.encode(SECRET), codes.at(SECRET, now), now));
  }
}
`),
  file('ApplicationTest.java', `/** Starts the whole motel with an empty database, and tries to break in. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "spring.datasource.url=jdbc:h2:mem:test")
class ApplicationTest {
  private static final String PASSWORD = "yellow-lamp-9";

  @LocalServerPort
  private int port;

  @Autowired
  private Codes codes;

  @Autowired
  private Watch watch;

  private RestTestClient motel;

  @BeforeEach
  void arrive() {
    motel = RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
  }

  private RestTestClient.ResponseSpec send(String address, Object body) {
    return motel.post().uri(address).body(body).exchange();
  }

  private Keys keys(String address, Object body) {
    return send(address, body).expectStatus().isOk().expectBody(Keys.class).returnResult().getResponseBody();
  }

  /** Each test has a guest of its own, so that they don't get in each other's way. */
  private Keys arriveAs(String name) {
    send("/api/guests", new NewGuest(name, PASSWORD)).expectStatus().isCreated();
    return keys("/api/login", new Login(name, PASSWORD));
  }

  private RestTestClient.ResponseSpec room(String token) {
    return motel.get().uri("/api/room").headers(headers -> headers.setBearerAuth(token)).exchange();
  }

  @Test
  void aKeyOpensTheRoomAndNothingElse() {
    Keys keys = arriveAs("cleo");
    room(keys.access()).expectStatus().isOk();
    room(keys.refresh()).expectStatus().isUnauthorized();
    motel.get().uri("/api/room").exchange().expectStatus().isUnauthorized();
    motel.get().uri("/api/office").headers(headers -> headers.setBearerAuth(keys.access())).exchange().expectStatus().isForbidden();
  }

  @Test
  void aStolenPassEndsTheStayForBoth() {
    Keys stolen = arriveAs("dev");
    Keys next = keys("/api/refresh", new Pass(stolen.refresh()));
    send("/api/refresh", new Pass(stolen.refresh())).expectStatus().isUnauthorized();
    send("/api/refresh", new Pass(next.refresh())).expectStatus().isUnauthorized();
  }

  @Test
  void twentyGuessesAtOnceAreTooMany() {
    arriveAs("eve");
    try (var thieves = Executors.newVirtualThreadPerTaskExecutor()) {
      for (int i = 0; i < 20; i++) {
        String guess = "guess-number-" + i;
        thieves.submit(() -> send("/api/login", new Login("eve", guess)));
      }
    }
    send("/api/login", new Login("eve", PASSWORD)).expectStatus().isUnauthorized();
  }

  @Test
  void theCodeFromThePhone() {
    Keys keys = arriveAs("finn");
    NewSecret phone = motel.post().uri("/api/codes").headers(headers -> headers.setBearerAuth(keys.access())).exchange()
        .expectStatus().isOk().expectBody(NewSecret.class).returnResult().getResponseBody();
    byte[] secret = Base32.decode(phone.secret());
    long now = watch.seconds() / 30;
    motel.post().uri("/api/codes/confirm").headers(headers -> headers.setBearerAuth(keys.access())).body(new Code(codes.at(secret, now))).exchange()
        .expectStatus().isNoContent();

    Keys half = keys("/api/login", new Login("finn", PASSWORD));
    assertNull(half.access());
    room(half.half()).expectStatus().isUnauthorized();
    send("/api/login/code", new SecondStep(half.half(), codes.at(secret, now))).expectStatus().isUnauthorized();
    Keys whole = keys("/api/login/code", new SecondStep(half.half(), codes.at(secret, now + 1)));
    room(whole.access()).expectStatus().isOk();
  }
}
`),
]
