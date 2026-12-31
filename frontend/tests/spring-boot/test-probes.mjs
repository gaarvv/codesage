// Programs with tests of their own. Real JUnit and ours must run the same tests, say the same about
// each of them, and give the same reason where one fails.

const MAILER = `interface Mailer { void send(String to, String text); boolean isOpen(); int count(String to); }
interface Prices { int of(String city, int zones); Optional<String> note(String city); List<String> cities(); String name(); }
class Desk {
  private final Mailer mailer; private final Prices prices;
  Desk(Mailer mailer, Prices prices) { this.mailer = mailer; this.prices = prices; }
  int sell(String who, String city) { int cents = prices.of(city, 3); mailer.send(who, city + " " + cents); return cents; }
  void quiet() {}
}
`
const SHOP = `record Fare(String city, int cents) {}
@Service class Fares {
  int of(String city) { if (city.equals("Atlantis")) throw new NoSuchElementException(city); return city.length() * 100; }
  List<Fare> all() { return List.of(new Fare("Calder", 600), new Fare("Rye", 300)); }
}
@RestController class FareController {
  private final Fares fares; FareController(Fares fares) { this.fares = fares; }
  @GetMapping("/fares") List<Fare> all() { return fares.all(); }
  @GetMapping("/fares/{city}") Fare one(@PathVariable String city, @RequestParam(defaultValue = "0") int off) { return new Fare(city, fares.of(city) - off); }
  @PostMapping("/fares") ResponseEntity<Fare> add(@RequestBody Fare fare) { if (fare.cents() < 0) return ResponseEntity.badRequest().build(); return ResponseEntity.status(HttpStatus.CREATED).header("Location", "/fares/" + fare.city()).body(fare); }
  @GetMapping("/hello") String hello(@RequestHeader(value = "X-Name", required = false) String name) { return "Hello " + name; }
  @DeleteMapping("/fares/{city}") @ResponseStatus(HttpStatus.NO_CONTENT) void remove(@PathVariable String city) {}
}
@RestControllerAdvice class Errors { @ExceptionHandler @ResponseStatus(HttpStatus.NOT_FOUND) Map<String, String> none(NoSuchElementException e) { return Map.of("error", "No " + e.getMessage()); } }
@RestController class Other { @GetMapping("/other") String other() { return "other"; } }
`
const TRIPS = `@Entity class Trip { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id; @Column(nullable = false) private String city; private int seats;
  protected Trip() {} Trip(String city, int seats) { this.city = city; this.seats = seats; }
  public Long getId() { return id; } public String getCity() { return city; } public int getSeats() { return seats; } void setSeats(int seats) { this.seats = seats; } }
interface TripRepository extends JpaRepository<Trip, Long> { List<Trip> findByCityOrderBySeats(String city); @Query("select t from Trip t where t.seats > :n") List<Trip> roomy(@Param("n") int n); }
@Service class TripService { private final TripRepository trips; TripService(TripRepository trips) { this.trips = trips; } @Transactional void fill(Long id) { trips.findById(id).orElseThrow().setSeats(0); } }
@RestController class TripController { private final TripRepository trips; TripController(TripRepository trips) { this.trips = trips; } @GetMapping("/trips") long count() { return trips.count(); } @PostMapping("/trips") Trip add(@RequestParam String city) { return trips.save(new Trip(city, 5)); } }
`
const DOORS = `@Configuration @EnableMethodSecurity class SecurityConfig {
  @Bean PasswordEncoder encoder() { return new BCryptPasswordEncoder(); }
  @Bean UserDetailsService people(PasswordEncoder e) { return new InMemoryUserDetailsManager(User.withUsername("ada").password(e.encode("blue")).roles("STAFF").build()); }
  @Bean SecurityFilterChain rules(HttpSecurity http) throws Exception { return http.httpBasic(Customizer.withDefaults()).authorizeHttpRequests(a -> a.requestMatchers("/open").permitAll().requestMatchers("/staff").hasRole("STAFF").anyRequest().authenticated()).build(); }
}
@RestController class Doors { @GetMapping("/open") String open() { return "open"; } @GetMapping("/staff") String staff(Principal me) { return me.getName(); } @PostMapping("/mine") String mine(Authentication me) { return me.getName() + " " + me.getAuthorities(); } }
`

export const TESTS = [
  { name: 'JUnit: what it says when something is wrong', code: `class SayTest {
  @Test void equal() { assertEquals(14, 15); }
  @Test void equalWords() { assertEquals("a", "b", "the letters"); }
  @Test void equalLists() { assertEquals(List.of(1, 2), List.of(2, 1)); }
  @Test void equalNull() { assertEquals("a", null); }
  @Test void near() { assertEquals(0.3, 0.1 + 0.2, 0.001); }
  @Test void notNear() { assertEquals(0.3, 0.4, 0.001); }
  @Test void different() { assertNotEquals(3, 3); }
  @Test void yes() { assertTrue(1 > 2); }
  @Test void yesWithWords() { assertTrue(1 > 2, "one is small"); }
  @Test void no() { assertFalse(2 > 1); }
  @Test void nothing() { assertNull("x"); }
  @Test void something() { assertNotNull(null); }
  @Test void thrown() { assertThrows(IllegalStateException.class, () -> { throw new IllegalArgumentException("x"); }); }
  @Test void notThrown() { assertThrows(IllegalStateException.class, () -> List.of()); }
  @Test void thrownBelow() { RuntimeException e = assertThrows(RuntimeException.class, () -> { throw new IllegalStateException("shut"); }); assertEquals("shut", e.getMessage()); }
  @Test void quiet() { assertDoesNotThrow(() -> { throw new IllegalStateException("loud"); }); }
  @Test void quietValue() { assertEquals(3, assertDoesNotThrow(() -> 3)); }
  @Test void arrays() { assertArrayEquals(new int[] {1, 2, 3}, new int[] {1, 5, 3}); }
  @Test void arraysOfOtherLength() { assertArrayEquals(new int[] {1, 2, 3}, new int[] {1, 2}); }
  @Test void sameOne() { assertSame(List.of(1), new ArrayList<>(List.of(1))); }
  @Test void kind() { assertInstanceOf(String.class, 3); }
  @Test void all() { assertAll(() -> assertEquals(1, 2), () -> assertTrue(true), () -> assertEquals(3, 4)); }
  @Test void allNamed() { assertAll("both", () -> assertEquals(1, 2), () -> assertEquals(3, 4)); }
  @Test void breaks() { throw new IllegalStateException("broken"); }
  @Test void failed() { fail("not yet"); }
  @Test @DisplayName("It has a name of its own") void named() {}
  @Test @Disabled("later") void later() { fail("never"); }
}`, loose: ['sameOne'] },
  { name: 'JUnit: before, after, and a new object each time', code: `class LifeTest {
  static final List<String> SAID = new ArrayList<>();
  private int count = 0;
  @BeforeAll static void first() { SAID.add("first"); }
  @BeforeEach void before() { count++; SAID.add("before"); }
  @AfterEach void after() { SAID.add("after"); }
  @Test void one() { count++; assertEquals(2, count); }
  @Test void two() { count++; assertEquals(2, count); }
  @RepeatedTest(3) void again() { assertEquals(1, count); }
}
class BrokenTest {
  @BeforeEach void before() { throw new IllegalStateException("no ground"); }
  @Test void one() {}
}`, loose: [] },
  { name: 'JUnit: one test, many cases', code: `enum Light { RED, GREEN }
class ManyTest {
  static int price(int age) { return age < 6 ? 0 : age < 16 ? 7 : 14; }
  @ParameterizedTest @CsvSource({"5, 0", "6, 7", "15, 7", "16, 13"}) void prices(int age, int price) { assertEquals(price, price(age)); }
  @ParameterizedTest(name = "at {0} it costs {1}") @CsvSource({"5, 0", "6, 7"}) void named(int age, int price) { assertEquals(price, price(age)); }
  @ParameterizedTest @ValueSource(ints = {1, 2, 3}) void small(int n) { assertTrue(n < 3); }
  @ParameterizedTest @ValueSource(strings = {"", " ", "a"}) void blank(String text) { assertTrue(text.isBlank()); }
  @ParameterizedTest @NullAndEmptySource @ValueSource(strings = {"x"}) void maybe(String text) { assertTrue(text == null || text.length() < 2); }
  @ParameterizedTest @EnumSource(Light.class) void lights(Light light) { assertNotNull(light); }
  @ParameterizedTest @EnumSource(value = Light.class, names = "RED") void red(Light light) { assertEquals(Light.RED, light); }
  @ParameterizedTest @MethodSource("pairs") void made(String word, int length) { assertEquals(length, word.length()); }
  static Stream<Arguments> pairs() { return Stream.of(Arguments.of("ada", 3), Arguments.of("bo", 3)); }
  @ParameterizedTest @MethodSource("words") void single(String word) { assertEquals(3, word.length()); }
  static List<String> words() { return List.of("ada", "tea"); }
  @ParameterizedTest @CsvSource(textBlock = """
      Calder, 3, true
      'Rye, New', 8, false
      """) void block(String city, int length, boolean small) { assertEquals(small, city.length() < 7); }
  @ParameterizedTest @CsvSource({"a,", "b,''"}) void gaps(String letter, String rest) { assertEquals(letter.equals("a"), rest == null); }
  @ParameterizedTest @CsvSource({"2026-01-31, 2.5, GREEN"}) void kinds(LocalDate day, double much, Light light) { assertEquals(31, day.getDayOfMonth()); assertEquals(2.5, much); assertEquals(Light.GREEN, light); }
  @ParameterizedTest @CsvSource({"x, 1"}) void wrongKind(int n, int m) {}
}` },
  { name: 'Mockito: stand-ins that answer', code: `${MAILER}class AnswerTest {
  private final Mailer mailer = mock(Mailer.class);
  private final Prices prices = mock(Prices.class);
  private final Desk desk = new Desk(mailer, prices);
  @Test void sayNothing() { assertEquals(0, prices.of("x", 1)); assertEquals(Optional.empty(), prices.note("x")); assertEquals(List.of(), prices.cities()); assertNull(prices.name()); assertFalse(mailer.isOpen()); }
  @Test void sayWhatTheyWereTold() { when(prices.of("Calder", 3)).thenReturn(600); assertEquals(600, desk.sell("ada", "Calder")); assertEquals(0, prices.of("Calder", 4)); }
  @Test void oneAfterTheOther() { when(prices.name()).thenReturn("a", "b"); assertEquals("a", prices.name()); assertEquals("b", prices.name()); assertEquals("b", prices.name()); }
  @Test void theLastWordCounts() { when(prices.name()).thenReturn("a"); when(prices.name()).thenReturn("b"); assertEquals("b", prices.name()); }
  @Test void anything() { when(prices.of(anyString(), anyInt())).thenReturn(5); when(prices.of(eq("Rye"), anyInt())).thenReturn(7); assertEquals(5, prices.of("a", 1)); assertEquals(7, prices.of("Rye", 9)); assertEquals(0, prices.of(null, 1)); }
  @Test void anyTakesNull() { when(prices.note(any())).thenReturn(Optional.of("n")); assertEquals("n", prices.note(null).get()); }
  @Test void throwing() { when(prices.of("Atlantis", 3)).thenThrow(new NoSuchElementException("Atlantis")); assertThrows(NoSuchElementException.class, () -> desk.sell("ada", "Atlantis")); verify(mailer, never()).send(anyString(), anyString()); }
  @Test void throwingFromVoid() { doThrow(new IllegalStateException("shut")).when(mailer).send("ada", "x"); assertThrows(IllegalStateException.class, () -> mailer.send("ada", "x")); mailer.send("bo", "x"); }
  @Test void working() { when(prices.of(anyString(), anyInt())).thenAnswer(call -> call.getArgument(0, String.class).length() * (int) call.getArgument(1)); assertEquals(9, prices.of("ada", 3)); }
  @Test void ofAClass() { Desk other = mock(Desk.class); when(other.sell("a", "b")).thenReturn(3); assertEquals(3, other.sell("a", "b")); other.quiet(); verify(other).quiet(); }
  @Test void withAnOwnRule() { when(prices.of(argThat(c -> c != null && c.startsWith("C")), anyInt())).thenReturn(1); assertEquals(1, prices.of("Calder", 0)); assertEquals(0, prices.of("Rye", 0)); }
  @Test void theyAreNotEqual() { assertNotEquals(mock(Mailer.class), mailer); assertEquals(mailer, mailer); }
  @Test void inText() { Mailer named = mock(Mailer.class, "post"); assertEquals("post", named.toString()); }
}` },
  { name: 'Mockito: what was asked of them', code: `${MAILER}class AskedTest {
  private final Mailer mailer = mock(Mailer.class);
  private final Prices prices = mock(Prices.class);
  @Test void fine() { mailer.send("ada", "hi"); verify(mailer).send("ada", "hi"); verifyNoMoreInteractions(mailer); verifyNoInteractions(prices); }
  @Test void neverAsked() { verify(mailer).send("ada", "hi"); }
  @Test void askedForSomethingElse() { mailer.send("bo", "hi"); verify(mailer).send("ada", "hi"); }
  @Test void askedAnotherWay() { mailer.isOpen(); verify(mailer).send("ada", "hi"); }
  @Test void tooOften() { mailer.send("ada", "hi"); mailer.send("ada", "hi"); verify(mailer).send("ada", "hi"); }
  @Test void tooSeldom() { mailer.send("ada", "hi"); verify(mailer, times(2)).send("ada", "hi"); }
  @Test void notAtAll() { mailer.send("ada", "hi"); verify(mailer, never()).send("ada", "hi"); }
  @Test void moreThanSaid() { mailer.send("ada", "hi"); mailer.isOpen(); verify(mailer).send("ada", "hi"); verifyNoMoreInteractions(mailer); }
  @Test void silence() { mailer.isOpen(); verifyNoInteractions(mailer); }
  @Test void leastOften() { mailer.isOpen(); verify(mailer, atLeastOnce()).isOpen(); verify(mailer, atLeast(2)).isOpen(); }
  @Test void mostOften() { mailer.isOpen(); mailer.isOpen(); verify(mailer, atMost(1)).isOpen(); }
  @Test void caught() { mailer.send("ada", "one"); mailer.send("bo", "two"); ArgumentCaptor<String> text = ArgumentCaptor.forClass(String.class); verify(mailer, times(2)).send(anyString(), text.capture()); assertEquals("two", text.getValue()); assertEquals(List.of("one", "two"), text.getAllValues()); }
  @Test void mixed() { mailer.send("ada", "hi"); verify(mailer).send(anyString(), "hi"); }
  @Test void notAMock() { verify("text").length(); }
  @Test void whenNothingWasCalled() { when(3).thenReturn(4); }
  @Test void wrongAnswer() { doReturn("x").when(prices).of("a", 1); }
  @Test void inOrderOfTime() { mailer.isOpen(); mailer.send("a", "b"); var order = inOrder(mailer); order.verify(mailer).isOpen(); order.verify(mailer).send("a", "b"); }
}` },
  { name: 'Mockito: with annotations', code: `${MAILER}@ExtendWith(MockitoExtension.class) class MockedTest {
  @Mock private Mailer mailer;
  @Mock private Prices prices;
  @InjectMocks private Desk desk;
  @Captor private ArgumentCaptor<String> text;
  @Test void sells() { when(prices.of("Calder", 3)).thenReturn(600); assertEquals(600, desk.sell("ada", "Calder")); verify(mailer).send(eq("ada"), text.capture()); assertEquals("Calder 600", text.getValue()); }
  @Test void toldTooMuch() { when(prices.of("Calder", 3)).thenReturn(600); assertEquals(0, prices.of(null, 0)); }
  @Test void toldForNothing() { when(prices.name()).thenReturn("x"); }
  @Test void lenient() { Mockito.lenient().when(prices.name()).thenReturn("x"); }
  @Test void named() { assertEquals("mailer", mailer.toString()); }
}
class ForgottenTest {
  @Mock private Mailer mailer;
  @Test void nobodyMadeIt() { when(mailer.isOpen()).thenReturn(true); }
}`, loose: ['nobodyMadeIt'] },
  { name: 'MockMvc: one controller, and a stand-in behind it', code: `${SHOP}@WebMvcTest(FareController.class) class FareControllerTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private Fares fares;
  @Test void one() throws Exception { when(fares.of("Calder")).thenReturn(600); mvc.perform(get("/fares/Calder")).andExpect(status().isOk()).andExpect(jsonPath("$.city").value("Calder")).andExpect(jsonPath("$.cents").value(600)); }
  @Test void forgotten() throws Exception { mvc.perform(get("/fares/Calder")).andExpect(status().isOk()).andExpect(jsonPath("$.cents").value(600)); }
  @Test void withLess() throws Exception { when(fares.of("Rye")).thenReturn(300); mvc.perform(get("/fares/Rye").param("off", "50")).andExpect(jsonPath("$.cents").value(250)); verify(fares).of("Rye"); }
  @Test void missing() throws Exception { when(fares.of(anyString())).thenThrow(new NoSuchElementException("Atlantis")); mvc.perform(get("/fares/Atlantis")).andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("No Atlantis")); }
  @Test void missingButWanted() throws Exception { when(fares.of(anyString())).thenThrow(new NoSuchElementException("Atlantis")); mvc.perform(get("/fares/Atlantis")).andExpect(status().isOk()); }
  @Test void list() throws Exception { when(fares.all()).thenReturn(List.of(new Fare("A", 1), new Fare("B", 2))); mvc.perform(get("/fares")).andExpect(jsonPath("$.length()").value(2)).andExpect(jsonPath("$[1].city").value("B")).andExpect(jsonPath("$[*].cents").isArray()); }
  @Test void noSuchField() throws Exception { mvc.perform(get("/fares/Calder")).andExpect(jsonPath("$.price").value(600)); }
  @Test void exists() throws Exception { mvc.perform(get("/fares/Calder")).andExpect(jsonPath("$.city").exists()).andExpect(jsonPath("$.price").doesNotExist()).andExpect(jsonPath("$.city").doesNotExist()); }
  @Test void adding() throws Exception { mvc.perform(post("/fares").contentType(org.springframework.http.MediaType.APPLICATION_JSON).content("""
      {"city": "Rye", "cents": 3}
      """)).andExpect(status().isCreated()).andExpect(header().string("Location", "/fares/Rye")).andExpect(content().json("{\\"city\\":\\"Rye\\"}")); }
  @Test void wrongKind() throws Exception { mvc.perform(post("/fares").content("{}")).andExpect(status().isUnsupportedMediaType()); }
  @Test void text() throws Exception { mvc.perform(get("/hello").header("X-Name", "Ada")).andExpect(content().string("Hello Ada")).andExpect(content().contentTypeCompatibleWith("text/plain")); }
  @Test void otherText() throws Exception { mvc.perform(get("/hello")).andExpect(content().string("Hello Ada")); }
  @Test void otherHeader() throws Exception { mvc.perform(get("/hello")).andExpect(header().string("Location", "x")); }
  @Test void noHeader() throws Exception { mvc.perform(get("/hello")).andExpect(header().exists("Location")); }
  @Test void otherController() throws Exception { mvc.perform(get("/other")).andExpect(status().isNotFound()); }
  @Test void byNumber() throws Exception { mvc.perform(delete("/fares/x")).andExpect(status().is(200)); }
  @Test void notWord() throws Exception { mvc.perform(get("/fares/x?off=abc")).andExpect(status().isBadRequest()); }
  @Test void reading() throws Exception { String body = mvc.perform(get("/hello")).andReturn().getResponse().getContentAsString(); assertEquals("Hello null", body); assertEquals(200, mvc.perform(get("/hello")).andReturn().getResponse().getStatus()); }
  @Test void breaks() throws Exception { when(fares.of("x")).thenThrow(new IllegalStateException("shut")); mvc.perform(get("/fares/x")).andExpect(status().isInternalServerError()); }
}` },
  { name: 'MockMvc: a controller whose service is nowhere', code: `${SHOP}@WebMvcTest(FareController.class) class AloneTest { @Autowired private MockMvc mvc; @Test void one() throws Exception { mvc.perform(get("/fares")).andExpect(status().isOk()); } @Test void two() {} }` },
  { name: 'The whole app, without a port', code: `${SHOP}@SpringBootTest @AutoConfigureMockMvc class WholeTest {
  @Autowired private MockMvc mvc; @Autowired private Fares fares;
  @Test void all() throws Exception { mvc.perform(get("/fares")).andExpect(status().isOk()).andExpect(jsonPath("$[0].city").value("Calder")); }
  @Test void bean() { assertEquals(300, fares.of("Rye")); }
  @Test void other() throws Exception { mvc.perform(get("/other")).andExpect(content().string("other")); }
}
@SpringBootTest class NoMvcTest { @Autowired private Fares fares; @Test void bean() { assertEquals(300, fares.of("Rye")); } }
@SpringBootTest class SpiedTest { @MockitoSpyBean private Fares fares; @Autowired private FareController controller; @Test void both() { doReturn(1).when(fares).of("Rye"); assertEquals(1, controller.one("Rye", 0).cents()); assertEquals(600, controller.one("Calder", 0).cents()); verify(fares, times(2)).of(anyString()); } }
@SpringBootTest class HeldTest { @Autowired private MockMvc mvc; @Test void none() {} }` },
  { name: 'The database, and back to nothing after each test', code: `${TRIPS}@DataJpaTest class TripRepositoryTest {
  @Autowired private TripRepository trips;
  @Autowired private TestEntityManager entities;
  @Test void one() { trips.save(new Trip("Calder", 5)); assertEquals(1, trips.count()); }
  @Test void two() { trips.save(new Trip("Rye", 5)); assertEquals(1, trips.count()); }
  @Test void sorted() { trips.save(new Trip("Rye", 9)); trips.save(new Trip("Rye", 2)); trips.save(new Trip("Calder", 1)); assertEquals(List.of(2, 9), trips.findByCityOrderBySeats("Rye").stream().map(Trip::getSeats).toList()); }
  @Test void query() { trips.saveAll(List.of(new Trip("A", 1), new Trip("B", 5), new Trip("C", 6))); assertEquals(2, trips.roomy(4).size()); }
  @Test void refused() { assertThrows(DataIntegrityViolationException.class, () -> trips.saveAndFlush(new Trip(null, 1))); }
  @Test void sameObject() { Trip trip = trips.save(new Trip("Rye", 5)); trip.setSeats(1); assertSame(trip, trips.findById(trip.getId()).orElseThrow()); }
  @Test void read() { Trip trip = entities.persistFlushFind(new Trip("Rye", 5)); assertEquals("Rye", trip.getCity()); }
}
@DataJpaTest class NoServiceTest { @Autowired private TripService service; @Test void none() {} }
@SpringBootTest class StaysTest {
  @Autowired private TripRepository trips; @Autowired private TripService service;
  @Test void filled() { Trip trip = trips.save(new Trip("Calder", 5)); service.fill(trip.getId()); assertEquals(0, trips.findById(trip.getId()).orElseThrow().getSeats()); trips.deleteAll(); }
}
@SpringBootTest @AutoConfigureMockMvc @Transactional class GoneTest {
  @Autowired private TripRepository trips; @Autowired private MockMvc mvc;
  @Test void one() throws Exception { mvc.perform(post("/trips").param("city", "Rye")).andExpect(status().isOk()); assertEquals(1, trips.count()); }
  @Test void two() throws Exception { mvc.perform(post("/trips").param("city", "Rye")); mvc.perform(get("/trips")).andExpect(content().string("1")); }
}` },
  { name: 'As somebody', secure: true, code: `${DOORS}@WebMvcTest(Doors.class) @Import(SecurityConfig.class) class DoorsTest {
  @Autowired private MockMvc mvc;
  @Test void open() throws Exception { mvc.perform(get("/open")).andExpect(status().isOk()); }
  @Test void nobody() throws Exception { mvc.perform(get("/staff")).andExpect(status().isUnauthorized()); }
  @Test @WithMockUser(roles = "STAFF") void staff() throws Exception { mvc.perform(get("/staff")).andExpect(status().isOk()).andExpect(content().string("user")); }
  @Test @WithMockUser("bo") void guest() throws Exception { mvc.perform(get("/staff")).andExpect(status().isForbidden()); }
  @Test void withUser() throws Exception { mvc.perform(get("/staff").with(user("cleo").roles("STAFF"))).andExpect(content().string("cleo")); }
  @Test void noSecret() throws Exception { mvc.perform(post("/mine").with(user("cleo"))).andExpect(status().isForbidden()); }
  @Test void secret() throws Exception { mvc.perform(post("/mine").with(user("cleo")).with(csrf())).andExpect(content().string("cleo [ROLE_USER]")); }
  @Test void realLogin() throws Exception { mvc.perform(get("/staff").with(httpBasic("ada", "blue"))).andExpect(content().string("ada")); mvc.perform(get("/staff").with(httpBasic("ada", "red"))).andExpect(status().isUnauthorized()); }
}
@WebMvcTest(Doors.class) class NoRulesTest { @Autowired private MockMvc mvc;
  @Test void shut() throws Exception { mvc.perform(get("/open")).andExpect(status().isUnauthorized()); }
  @Test @WithMockUser void inside() throws Exception { mvc.perform(get("/open")).andExpect(status().isOk()); }
}` },
  { name: 'AssertJ', code: `record Snack(String name, int cents) {}
class ThatTest {
  private final List<Snack> snacks = List.of(new Snack("bun", 120), new Snack("tea", 90));
  @Test void fine() { assertThat(3).isEqualTo(3).isNotEqualTo(4).isGreaterThan(2).isLessThanOrEqualTo(3).isBetween(1, 5).isPositive(); assertThat("bun").startsWith("b").endsWith("n").contains("u").hasSize(3).isNotBlank().doesNotContain("x").isEqualToIgnoringCase("BUN").matches("[a-z]+"); }
  @Test void lists() { assertThat(snacks).hasSize(2).isNotEmpty().extracting(Snack::name).containsExactly("bun", "tea"); assertThat(List.of(1, 2, 3)).contains(2).doesNotContain(9).containsExactlyInAnyOrder(3, 2, 1).allMatch(n -> n > 0).anyMatch(n -> n > 2); assertThat(List.of()).isEmpty(); }
  @Test void others() { assertThat(Optional.of("x")).isPresent().contains("x"); assertThat(Optional.empty()).isEmpty(); assertThat(true).isTrue(); assertThat((Object) null).isNull(); assertThat(Map.of("a", 1)).containsEntry("a", 1).containsKey("a").hasSize(1); assertThat(snacks.get(0)).isInstanceOf(Snack.class).isSameAs(snacks.get(0)); }
  @Test void thrown() { assertThatThrownBy(() -> { throw new IllegalStateException("shut today"); }).isInstanceOf(IllegalStateException.class).hasMessage("shut today").hasMessageContaining("shut"); assertThatThrownBy(() -> List.of().getFirst()).isInstanceOf(NoSuchElementException.class); }
  @Test void number() { assertThat(3).isEqualTo(4); }
  @Test void text() { assertThat("bun").isEqualTo("tea"); }
  @Test void described() { assertThat(3).as("the price of %s", "tea").isEqualTo(4); }
  @Test void order() { assertThat(List.of("a", "b")).containsExactly("b", "a"); }
  @Test void size() { assertThat(List.of("a", "b")).hasSize(3); }
  @Test void empty() { assertThat(List.of("a")).isEmpty(); }
  @Test void has() { assertThat(List.of("a", "b")).contains("c"); }
  @Test void small() { assertThat(2).isGreaterThan(5); }
  @Test void yes() { assertThat(false).isTrue(); }
  @Test void begins() { assertThat("bun").startsWith("x"); }
  @Test void includes() { assertThat("bun").contains("x"); }
  @Test void notThrown() { assertThatThrownBy(() -> List.of()).isInstanceOf(IllegalStateException.class); }
  @Test void otherThrown() { assertThatThrownBy(() -> { throw new IllegalStateException("shut"); }).hasMessage("open"); }
  @Test void nothing() { assertThat("x").isNull(); }
}` },
  { name: 'AssertJ: more of what it says', code: `record Snack(String name, int cents) {}
class MoreTest {
  private final List<Snack> snacks = List.of(new Snack("bun", 120), new Snack("tea", 90));
  @Test void notEqual() { assertThat(3).isNotEqualTo(3); }
  @Test void notNull() { assertThat((String) null).isNotNull(); }
  @Test void no() { assertThat(true).isFalse(); }
  @Test void least() { assertThat(2).isGreaterThanOrEqualTo(5); }
  @Test void less() { assertThat(7).isLessThan(5); }
  @Test void most() { assertThat(7).isLessThanOrEqualTo(5); }
  @Test void between() { assertThat(7).isBetween(1, 5); }
  @Test void positive() { assertThat(-1).isPositive(); }
  @Test void zero() { assertThat(4).isZero(); }
  @Test void near() { assertThat(1.0).isCloseTo(1.1, within(0.01)); }
  @Test void closeEnough() { assertThat(1.0).isCloseTo(1.005, within(0.01)); }
  @Test void ends() { assertThat("bun").endsWith("x"); }
  @Test void lacks() { assertThat("bun").doesNotContain("u"); }
  @Test void emptyText() { assertThat("bun").isEmpty(); }
  @Test void blankText() { assertThat(" ").isNotBlank(); }
  @Test void sizeOfText() { assertThat("bun").hasSize(4); }
  @Test void pattern() { assertThat("bun").matches("[0-9]+"); }
  @Test void notEmpty() { assertThat(List.of()).isNotEmpty(); }
  @Test void notThere() { assertThat(List.of("a", "b")).doesNotContain("b"); }
  @Test void anyOrder() { assertThat(List.of("a", "b")).containsExactlyInAnyOrder("b", "c"); }
  @Test void onlyThese() { assertThat(List.of("a", "b")).containsOnly("a"); }
  @Test void tooFew() { assertThat(List.of("a", "b")).containsExactly("a"); }
  @Test void tooMany() { assertThat(List.of("a", "b")).containsExactly("a", "b", "c"); }
  @Test void every() { assertThat(List.of(1, 2)).allMatch(n -> n > 1); }
  @Test void some() { assertThat(List.of(1, 2)).anyMatch(n -> n > 5); }
  @Test void none() { assertThat(List.of(1, 2)).noneMatch(n -> n > 1); }
  @Test void parts() { assertThat(snacks).extracting(Snack::name).containsExactly("tea", "bun"); }
  @Test void twoParts() { assertThat(snacks).extracting(Snack::name, Snack::cents).containsExactly(tuple("bun", 120), tuple("tea", 95)); }
  @Test void filtered() { assertThat(snacks).filteredOn(s -> s.cents() > 100).hasSize(1).first().isEqualTo(new Snack("bun", 120)); }
  @Test void record() { assertThat(snacks.get(0)).isEqualTo(new Snack("bun", 121)); }
  @Test void present() { assertThat(Optional.empty()).isPresent(); }
  @Test void absent() { assertThat(Optional.of("a")).isEmpty(); }
  @Test void otherValue() { assertThat(Optional.of("a")).contains("b"); }
  @Test void kind() { assertThat("x").isInstanceOf(Integer.class); }
  @Test void sameOne() { assertThat(snacks.get(0)).isSameAs(snacks.get(1)); }
  @Test void key() { assertThat(Map.of("a", 1)).containsKey("b"); }
  @Test void entry() { assertThat(Map.of("a", 1)).containsEntry("a", 2); }
  @Test void messagePart() { assertThatThrownBy(() -> { throw new IllegalStateException("shut"); }).hasMessageContaining("open"); }
  @Test void otherKind() { assertThatThrownBy(() -> { throw new IllegalStateException("shut"); }).isInstanceOf(IllegalArgumentException.class); }
  @Test void quiet() { assertThatCode(() -> { throw new IllegalStateException("loud"); }).doesNotThrowAnyException(); }
  @Test void quietFine() { assertThatCode(() -> List.of()).doesNotThrowAnyException(); }
  @Test void later() { assertThat(LocalDate.of(2026, 1, 2)).isBefore(LocalDate.of(2026, 1, 1)); }
  @Test void sooner() { assertThat(LocalDate.of(2026, 1, 2)).isAfter(LocalDate.of(2026, 1, 1)).isEqualTo(LocalDate.of(2026, 1, 2)); }
  @Test void among() { assertThat("a").isIn("b", "c"); }
  @Test void checked() { assertThat(snacks.get(0)).satisfies(s -> assertThat(s.cents()).isEqualTo(1)); }
  @Test void everyone() { assertThat(snacks).allSatisfy(s -> assertThat(s.cents()).isGreaterThan(100)); }
}` },
  { name: 'MockMvc: more of what it says', code: `${SHOP}@RestController class Kinds {
  @GetMapping("/kinds") Map<String, Object> kinds() { return new TreeMap<>(Map.of("n", 5, "d", 2.5, "t", "x", "b", true, "l", List.of(1, 2), "e", List.of())); }
  @GetMapping("/limited") ResponseEntity<Void> limited() { return ResponseEntity.status(429).header("Retry-After", "7").build(); }
  @GetMapping("/gone") ResponseEntity<Void> gone() { return ResponseEntity.status(302).header("Location", "/fares").build(); }
  @GetMapping("/asked") String asked(@RequestParam String city) { return city; }
  @GetMapping("/why") String why() { throw new ResponseStatusException(HttpStatus.CONFLICT, "taken"); }
}
@SpringBootTest @AutoConfigureMockMvc class KindsTest {
  @Autowired private MockMvc mvc; @MockitoBean private Fares fares;
  @Test void ranges() throws Exception { mvc.perform(get("/kinds")).andExpect(status().is2xxSuccessful()).andExpect(status().is4xxClientError()); }
  @Test void tooMany() throws Exception { mvc.perform(get("/limited")).andExpect(status().isTooManyRequests()).andExpect(header().string("Retry-After", "7")).andExpect(header().doesNotExist("Location")).andExpect(content().string("")); }
  @Test void otherLimit() throws Exception { mvc.perform(get("/limited")).andExpect(header().string("Retry-After", "8")); }
  @Test void numberInHeader() throws Exception { mvc.perform(get("/limited")).andExpect(header().longValue("Retry-After", 7)).andExpect(header().longValue("Retry-After", 8)); }
  @Test void headerThere() throws Exception { mvc.perform(get("/limited")).andExpect(header().doesNotExist("Retry-After")); }
  @Test void moved() throws Exception { mvc.perform(get("/gone")).andExpect(redirectedUrl("/fares")).andExpect(redirectedUrl("/other")); }
  @Test void number() throws Exception { mvc.perform(get("/kinds")).andExpect(jsonPath("$.n").isNumber()).andExpect(jsonPath("$.d").value(2.5)).andExpect(jsonPath("$.b").value(true)).andExpect(jsonPath("$.l").isArray()).andExpect(jsonPath("$.e").isEmpty()).andExpect(jsonPath("$.l").isNotEmpty()).andExpect(jsonPath("$.n").isArray()); }
  @Test void textForNumber() throws Exception { mvc.perform(get("/kinds")).andExpect(jsonPath("$.n").value("5")); }
  @Test void otherText() throws Exception { mvc.perform(get("/kinds")).andExpect(jsonPath("$.t").value("y")); }
  @Test void emptyList() throws Exception { mvc.perform(get("/kinds")).andExpect(jsonPath("$.l").isEmpty()); }
  @Test void notEmpty() throws Exception { mvc.perform(get("/kinds")).andExpect(jsonPath("$.e").isNotEmpty()); }
  @Test void inList() throws Exception { mvc.perform(get("/kinds")).andExpect(jsonPath("$.l[0]").value(1)).andExpect(jsonPath("$.l[5]").value(1)); }
  @Test void wholeJson() throws Exception { mvc.perform(get("/kinds")).andExpect(content().json("{\\"n\\": 5, \\"l\\": [2, 1]}")).andExpect(content().json("{\\"n\\": 6}")); }
  @Test void typed() throws Exception { mvc.perform(get("/kinds")).andExpect(content().contentType("application/json")).andExpect(content().contentType("text/plain")); }
  @Test void compatible() throws Exception { mvc.perform(get("/kinds")).andExpect(content().contentTypeCompatibleWith("text/plain")); }
  @Test void unasked() throws Exception { mvc.perform(get("/asked")).andExpect(status().isBadRequest()).andExpect(content().string("")); }
  @Test void asked() throws Exception { mvc.perform(get("/asked").param("city", "Rye, New")).andExpect(content().string("Rye, New")); }
  @Test void inPath() throws Exception { when(fares.of("Rye New")).thenReturn(4); mvc.perform(get("/fares/{city}", "Rye New")).andExpect(jsonPath("$.cents").value(4)); }
  @Test void reason() throws Exception { mvc.perform(get("/why")).andExpect(status().isConflict()).andExpect(status().reason("taken")).andExpect(status().reason("free")); }
  @Test void together() throws Exception { mvc.perform(get("/kinds")).andExpectAll(status().isCreated(), jsonPath("$.n").value(6), jsonPath("$.t").value("x")); }
  @Test void ownRule() throws Exception { mvc.perform(get("/kinds")).andExpect(result -> assertEquals(201, result.getResponse().getStatus())); }
  @Test void read() throws Exception { MvcResult result = mvc.perform(get("/limited")).andReturn(); assertEquals("7", result.getResponse().getHeader("Retry-After")); assertNull(result.getResponse().getContentType()); }
  @Test void unknownMock() throws Exception { mvc.perform(get("/fares/Rye")); verify(fares).of("Calder"); }
  @Test void fresh() { verifyNoInteractions(fares); assertEquals(0, fares.of("Rye New")); }
  @Test void notWritten() throws Exception { mvc.perform(delete("/kinds")).andExpect(status().isMethodNotAllowed()); }
}
@WebMvcTest(FareController.class) class NamedTest { @Autowired private MockMvc mvc; @MockitoBean private Fares fares; @Test void name() throws Exception { mvc.perform(get("/fares/Rye")); verify(fares).of("Calder"); } }` },
  { name: 'settings and profiles in tests', code: `@Configuration @ConfigurationPropertiesScan class On {}
@ConfigurationProperties("tram") record Tram(@DefaultValue("4") int fare, String town) {}
interface Sender { String who(); }
@Service @Profile("prod") class Real implements Sender { public String who() { return "real"; } }
@Service @Profile("!prod") class Fake implements Sender { public String who() { return "fake"; } }
@RestController class Web { private final Tram tram; private final Sender sender; Web(Tram tram, Sender sender) { this.tram = tram; this.sender = sender; } @GetMapping("/tram") String tram() { return tram.fare() + " " + sender.who(); } }
@SpringBootTest class PlainTest { @Autowired Sender sender; @Autowired Tram tram; @Autowired Environment env; @Test void fake() { assertEquals("fake", sender.who()); assertEquals(4, tram.fare()); assertNull(tram.town()); } @Test void none() { assertEquals(0, env.getActiveProfiles().length); } @Test void real() { assertEquals("real", sender.who()); } }
@SpringBootTest(properties = "tram.fare=9") @ActiveProfiles("prod") class ProdTest { @Autowired Sender sender; @Autowired Tram tram; @Autowired Environment env; @Test void real() { assertEquals("real", sender.who()); assertEquals(9, tram.fare()); } @Test void one() { assertArrayEquals(new String[] { "prod" }, env.getActiveProfiles()); } }
@SpringBootTest @ActiveProfiles({"dev", "prod"}) class TwoTest { @Autowired Sender sender; @Autowired Environment env; @Test void real() { assertEquals("real", sender.who()); } @Test void two() { assertEquals(List.of("dev", "prod"), List.of(env.getActiveProfiles())); } }
@WebMvcTest(Web.class) class SliceTest { @Autowired MockMvc mvc; @MockitoBean Sender sender; @Test void starts() {} }
@WebMvcTest(Web.class) @EnableConfigurationProperties(Tram.class) class GivenTest { @Autowired MockMvc mvc; @MockitoBean Sender sender; @Test void starts() throws Exception { when(sender.who()).thenReturn("mock"); mvc.perform(get("/tram")).andExpect(content().string("4 mock")); } }
class HandMadeTest { @Test void counts() { SimpleMeterRegistry numbers = new SimpleMeterRegistry(); numbers.counter("boats", "kind", "ferry").increment(); assertEquals(1, numbers.get("boats").tag("kind", "ferry").counter().count()); assertThat(numbers.get("boats").counter().count()).isEqualTo(1.0); } @Test void missing() { new SimpleMeterRegistry().get("boats").counter(); } }` },
]
