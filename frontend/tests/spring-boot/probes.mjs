// Small programs that poke at behaviour learners run into. Real Spring Boot and
// the browser version must answer each request the same way, or both refuse to start.

const controller = body => `@RestController\nclass Probe {\n${body}\n}`
const get = (...urls) => urls.map(u => ['GET', u])
const BOOK = `@Entity
class Book {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  private String title; private String author; private int pages; private boolean read;
  protected Book() {}
  Book(String title, String author, int pages, boolean read) { this.title = title; this.author = author; this.pages = pages; this.read = read; }
  void setPages(int pages) { this.pages = pages; }
  public Long getId() { return id; } public String getTitle() { return title; } public String getAuthor() { return author; } public int getPages() { return pages; } public boolean isRead() { return read; }
}
@Component
class Seed implements CommandLineRunner {
  private final BookRepository books;
  Seed(BookRepository books) { this.books = books; }
  public void run(String... args) {
    books.saveAll(List.of(new Book("Dune", "Herbert", 612, true), new Book("Emma", "Austen", 474, false), new Book("Persuasion", "Austen", 249, true), new Book("Kim", "Kipling", 368, false)));
  }
}
`
const ONLY_BOOK = BOOK.slice(0, BOOK.indexOf('\n}\n') + 3)

const TIMED = '@Retention(RetentionPolicy.RUNTIME) @interface Timed { String value() default "x"; }\n'
export const PROBES = [
  { name: 'an answer that is put together bit by bit', code: controller(`
  @GetMapping("/one/{n}") ResponseEntity<String> one(@PathVariable int n) { var answer = ResponseEntity.status(503); if (n > 0) { answer.header("Retry-After", String.valueOf(n)); } if (n > 1) { answer.eTag("v" + n); answer.contentType(MediaType.TEXT_HTML); } return answer.body("no"); }
  @GetMapping("/cookies") ResponseEntity<String> cookies() { return ResponseEntity.ok().header("X-Two", "1").header("X-Two", "2").header("X-Three", "a", "b").eTag("W/\\"w\\"").body("yes"); }
  @GetMapping("/more") ResponseEntity<Void> more() { HttpHeaders h = new HttpHeaders(); h.add("X-A", "1"); var answer = ResponseEntity.accepted().header("X-A", "0").headers(h); h.set("X-A", "2"); answer.headers(x -> x.add("X-B", "3")); return answer.build(); }`), watch: ['retry-after', 'etag', 'x-two', 'x-three', 'x-a', 'x-b'], requests: get('/one/0', '/one/1', '/one/2', '/cookies', '/more') },
  { name: 'filters around a request', code: `@Component class Diary { final List<String> lines = new ArrayList<>(); }
@Component @Order(2) class Second extends OncePerRequestFilter {
  private final Diary diary; Second(Diary diary) { this.diary = diary; }
  @Override protected boolean shouldNotFilter(HttpServletRequest request) { return request.getRequestURI().startsWith("/diary"); }
  @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
    diary.lines.add("2 in " + request.getAttribute("id")); response.setHeader("X-Early", "yes");
    if (request.getRequestURI().equals("/text")) { chain.doFilter(request, response); response.setHeader("X-Late", "yes"); response.setStatus(299); return; }
    try { chain.doFilter(request, response); } finally { diary.lines.add("2 out " + response.getStatus() + " " + response.isCommitted()); response.setHeader("X-Late", "yes"); response.setStatus(299); }
  }
}
@Component @Order(1) class First extends OncePerRequestFilter {
  private final Diary diary; First(Diary diary) { this.diary = diary; }
  @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
    diary.lines.add("1 in " + request.getMethod() + " " + request.getRequestURI() + " " + request.getQueryString() + " " + request.getHeader("X-Who"));
    request.setAttribute("id", "r" + diary.lines.size());
    if ("no".equals(request.getHeader("X-Who"))) { response.sendError(403, "not you"); return; }
    if ("text".equals(request.getHeader("X-Who"))) { response.setStatus(429); response.setContentType("application/json"); response.getWriter().write("{\\"slow\\":true}"); return; }
    if ("empty".equals(request.getHeader("X-Who"))) { return; }
    try { chain.doFilter(request, response); } catch (ServletException e) { diary.lines.add("1 caught " + e.getMessage() + " / " + e.getCause().getMessage()); throw e; }
    diary.lines.add("1 out");
  }
}
class LostException extends RuntimeException { LostException() { super("lost"); } }
@RestControllerAdvice class Advice { @ExceptionHandler LostException.class @ResponseStatus(HttpStatus.NOT_FOUND) Map<String, Object> lost(LostException e, HttpServletRequest request) { return Map.of("lost", request.getRequestURI(), "id", request.getAttribute("id")); } }
@RestController class Probe {
  private final Diary diary; Probe(Diary diary) { this.diary = diary; }
  @GetMapping("/diary") List<String> diary() { return diary.lines; }
  @GetMapping("/fine") List<Object> fine(HttpServletRequest request) { return List.of("fine", request.getAttribute("id")); } @GetMapping("/text") String text() { return "text"; }
  @GetMapping("/header") Map<String, Integer> header(HttpServletResponse response) { response.setHeader("X-Mine", "1"); return Map.of("a", 1); }
  @PostMapping("/quiet") void quiet() { }
  @PostMapping("/entity") ResponseEntity<Void> entity() { return ResponseEntity.accepted().header("X-E", "e").build(); }
  @GetMapping("/lost") String lost() { throw new LostException(); }
  @GetMapping("/crash") String crash() { throw new IllegalStateException("crash"); }
  @GetMapping("/gone") String gone() { throw new ResponseStatusException(HttpStatus.GONE); }
  @GetMapping("/number") int number(@RequestParam int n) { return n; }
}`.replace('@ExceptionHandler LostException.class ', '@ExceptionHandler '), requests: [['GET', '/fine?a=1', { headers: { 'X-Who': 'me' } }], ['GET', '/header'], ['POST', '/quiet'], ['POST', '/entity'], ['GET', '/lost'], ['GET', '/crash'], ['GET', '/gone'], ['GET', '/number?n=x'], ['GET', '/nowhere'], ['PUT', '/fine'], ['GET', '/fine', { headers: { 'X-Who': 'no' } }], ['GET', '/fine', { headers: { 'X-Who': 'text' } }], ['GET', '/fine', { headers: { 'X-Who': 'empty' } }], ['GET', '/diary'], ['GET', '/text']], watch: ['x-early', 'x-late', 'x-mine', 'x-e'] },
  { name: 'a plain Filter, and one that fails', code: `@Component class Door implements Filter {
  @Override public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws IOException, ServletException {
    HttpServletRequest sent = (HttpServletRequest) request; HttpServletResponse back = (HttpServletResponse) response;
    if (sent.getContentLengthLong() > 10) { back.sendError(HttpStatus.CONTENT_TOO_LARGE.value()); return; }
    if (sent.getParameter("bad") != null) throw new IllegalArgumentException("a filter fails");
    if (sent.getParameter("swallow") != null) { try { chain.doFilter(request, response); } catch (ServletException e) { back.setStatus(503); back.getWriter().print("sorry"); } return; }
    chain.doFilter(request, response);
  }
}
@RestControllerAdvice class Advice { @ExceptionHandler IllegalArgumentException.class @ResponseStatus(HttpStatus.BAD_REQUEST) Map<String, String> bad(IllegalArgumentException e) { return Map.of("caught", e.getMessage()); } }
@RestController class Probe { @PostMapping("/") String post(@RequestBody String body) { return body; } @GetMapping("/") String get() { return "ok"; } @GetMapping("/bad") String bad() { throw new IllegalArgumentException("mine"); } @GetMapping("/crash") String crash() { throw new IllegalStateException("mine"); } }`.replace('@ExceptionHandler IllegalArgumentException.class ', '@ExceptionHandler '), requests: [['POST', '/', { rawBody: '"short"' }], ['POST', '/', { rawBody: '"much too long"' }], ['GET', '/'], ['GET', '/?bad=1'], ['GET', '/bad'], ['GET', '/crash?swallow=1'], ['GET', '/crash'], ['GET', '/nowhere?swallow=1']] },
  { name: 'filters before and after Spring Security', code: `@Component class Diary { final List<String> lines = new ArrayList<>(); }
@Component @Order(Ordered.HIGHEST_PRECEDENCE + 10) class Early extends OncePerRequestFilter { private final Diary diary; Early(Diary diary) { this.diary = diary; }
  @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException { diary.lines.add("early " + request.getRequestURI()); response.setHeader("X-Early", "1"); chain.doFilter(request, response); diary.lines.add("status " + response.getStatus()); } }
@Component class Late extends OncePerRequestFilter { private final Diary diary; Late(Diary diary) { this.diary = diary; }
  @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException { diary.lines.add("late " + request.getRemoteUser()); chain.doFilter(request, response); } }
@Configuration @EnableWebSecurity class Doors { @Bean SecurityFilterChain chain(HttpSecurity http) throws Exception { return http.csrf(c -> c.disable()).httpBasic(Customizer.withDefaults()).authorizeHttpRequests(r -> r.requestMatchers("/diary").permitAll().anyRequest().authenticated()).build(); }
  @Bean UserDetailsService people() { return new InMemoryUserDetailsManager(User.withUsername("ada").password("{noop}pw").roles("USER").build()); } }
@RestController class Probe { private final Diary diary; Probe(Diary diary) { this.diary = diary; } @GetMapping("/diary") List<String> all() { return diary.lines; } @GetMapping("/in") List<String> in() { return List.of("in"); } }`, requests: [['GET', '/in'], ['GET', '/in', { headers: { authorization: `Basic ${btoa('ada:pw')}` } }], ['GET', '/in', { headers: { authorization: `Basic ${btoa('ada:no')}` } }], ['GET', '/diary']], watch: ['x-early'] },
  { name: 'rules of your own', code: `@Constraint(validatedBy = EvenCheck.class) @Retention(RetentionPolicy.RUNTIME) @Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT, ElementType.TYPE_USE}) @interface Even { String message() default "must be even, like {like}"; int like() default 2; Class<?>[] groups() default {}; Class<? extends Payload>[] payload() default {}; }
class EvenCheck implements ConstraintValidator<Even, Integer> { private int like; @Override public void initialize(Even rule) { like = rule.like(); } @Override public boolean isValid(Integer value, ConstraintValidatorContext context) { return value == null || value % 2 == like % 2; } }
@Service class Codes { boolean knows(String code) { return Set.of("A1", "B2").contains(code); } }
@Constraint(validatedBy = CodeCheck.class) @Retention(RetentionPolicy.RUNTIME) @interface KnownCode { String message() default "unknown"; Class<?>[] groups() default {}; Class<? extends Payload>[] payload() default {}; }
class CodeCheck implements ConstraintValidator<KnownCode, String> { private final Codes codes; CodeCheck(Codes codes) { this.codes = codes; }
  @Override public boolean isValid(String code, ConstraintValidatorContext context) { if (code == null || codes.knows(code)) return true; context.disableDefaultConstraintViolation(); context.buildConstraintViolationWithTemplate("nobody knows " + code).addConstraintViolation(); return false; } }
@Constraint(validatedBy = OrderCheck.class) @Retention(RetentionPolicy.RUNTIME) @interface InOrder { String message() default "from must come before to"; Class<?>[] groups() default {}; Class<? extends Payload>[] payload() default {}; }
class OrderCheck implements ConstraintValidator<InOrder, Trip> { @Override public boolean isValid(Trip trip, ConstraintValidatorContext context) { return trip.from() <= trip.to(); } }
@Constraint(validatedBy = EvenCheck.class) @interface Forgotten { String message() default "x"; Class<?>[] groups() default {}; Class<? extends Payload>[] payload() default {}; }
@InOrder record Trip(@Even Integer from, @Even(like = 3, message = "odd please, not \${validatedValue}") Integer to, @KnownCode String code, @Forgotten Integer lost, List<@Even Integer> stops, @Min(value = 3, message = "at least {value}") int seats, @Size(max = 3, message = "{min} to {max}") String name) {}
@RestControllerAdvice class Advice { @ExceptionHandler @ResponseStatus(HttpStatus.BAD_REQUEST) Map<String, Object> bad(MethodArgumentNotValidException e) {
  Map<String, String> fields = new TreeMap<>(); for (FieldError f : e.getBindingResult().getFieldErrors()) fields.merge(f.getField(), f.getDefaultMessage(), (a, b) -> a + "+" + b);
  return Map.of("fields", fields, "all", e.getBindingResult().getGlobalErrors().stream().map(x -> x.getObjectName() + ": " + x.getDefaultMessage()).toList(), "count", e.getBindingResult().getErrorCount(), "codes", e.getBindingResult().getAllErrors().stream().map(ObjectError::getCode).sorted().toList()); } }
@RestController class Probe { @PostMapping("/") int post(@Valid @RequestBody Trip trip) { return trip.seats(); } }`, requests: [{ from: 2, to: 5, code: 'A1', lost: 3, stops: [4], seats: 3, name: 'abc' }, { from: 3, to: 2, code: 'C3', lost: 3, stops: [4, 5, 6], seats: 2, name: 'abcd' }, { from: 8, to: 5, code: 'B2', stops: [], seats: 3 }].map(body => ['POST', '/', { body }]) },
  { name: 'a rule that misses a part', code: `@Constraint(validatedBy = NoCheck.class) @Retention(RetentionPolicy.RUNTIME) @interface No { String message() default "no"; }
class NoCheck implements ConstraintValidator<No, String> { @Override public boolean isValid(String value, ConstraintValidatorContext context) { return false; } }
record In(@No String a) {} @RestController class Probe { @PostMapping("/") String post(@Valid @RequestBody In in) { return "ok"; } }`, requests: [['POST', '/', { body: { a: 'x' } }]] },
  { name: 'a validator that throws', code: `@Constraint(validatedBy = NoCheck.class) @Retention(RetentionPolicy.RUNTIME) @interface No { String message() default "no"; Class<?>[] groups() default {}; Class<? extends Payload>[] payload() default {}; }
class NoCheck implements ConstraintValidator<No, String> { @Override public boolean isValid(String value, ConstraintValidatorContext context) { return value.length() > 2; } }
record In(@No String a) {} @RestController class Probe { @PostMapping("/") String post(@Valid @RequestBody In in) { return "ok"; } }`, requests: [['POST', '/', { body: { a: 'abc' } }], ['POST', '/', { body: { a: 'x' } }], ['POST', '/', { body: {} }]] },
  { name: 'rules on parameters', code: `record In(@NotBlank String name) {}
@RestControllerAdvice class Advice { @ExceptionHandler @ResponseStatus(HttpStatus.BAD_REQUEST) String body(MethodArgumentNotValidException e) { return "body " + e.getBindingResult().getFieldErrors().size(); } }
@RestController class Probe { @GetMapping("/page") int page(@RequestParam @Min(1) int page, @RequestParam(defaultValue = "x") @Size(max = 2) String q) { return page; } @GetMapping("/{code}") String code(@PathVariable @Pattern(regexp = "[a-z]+") String code) { return code; }
  @PostMapping("/a") String a(@Valid @RequestBody In in) { return "a"; } @PostMapping("/b") String b(@Valid @RequestBody In in, @RequestParam @Min(1) int n) { return "b"; } @GetMapping("/ages") int ages(@RequestParam List<@Min(0) Integer> ages) { return ages.size(); } }`, requests: [...get('/page?page=1', '/page?page=0', '/page?page=2&q=abc', '/abc', '/ABC', '/ages?ages=1,2', '/ages?ages=1,-2'), ['POST', '/a', { body: { name: '' } }], ['POST', '/b?n=1', { body: { name: '' } }], ['POST', '/b?n=0', { body: { name: 'x' } }], ['POST', '/b?n=1', { body: { name: 'x' } }]] },
  { name: 'method validation in an advice', code: `@RestControllerAdvice class Advice { @ExceptionHandler @ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT) List<String> bad(HandlerMethodValidationException e) { return e.getAllErrors().stream().map(x -> x.getDefaultMessage()).sorted().toList(); } }
@RestController class Probe { @GetMapping("/") int page(@RequestParam @Min(1) int page, @RequestParam @NotBlank String q) { return page; } }`, requests: get('/?page=0&q=', '/?page=1&q=a') },
  { name: 'who handles it first', code: `class OddException extends RuntimeException { OddException() { super("odd"); } }
@RestControllerAdvice @Order(2) class A { @ExceptionHandler String a(OddException e) { return "A"; } @ExceptionHandler String i(IllegalStateException e) { return "A state"; } }
@RestControllerAdvice @Order(1) class B { @ExceptionHandler String b(RuntimeException e) { return "B"; } }
@RestController class Probe { @GetMapping("/odd") String odd() { throw new OddException(); } @GetMapping("/state") String state() { throw new IllegalStateException(); } }`, requests: get('/odd', '/state') },
  { name: 'problem details', code: `class NoSuchThing extends RuntimeException { NoSuchThing() { super("no such thing"); } }
@RestControllerAdvice class Advice { @ExceptionHandler ProblemDetail lost(NoSuchThing e) { ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage()); p.setTitle("Lost"); p.setType(URI.create("https://example.com/lost")); p.setProperty("things", List.of(1, 2)); return p; }
  @ExceptionHandler ProblemDetail bad(IllegalStateException e) { ProblemDetail p = ProblemDetail.forStatus(409); p.setInstance(URI.create("/elsewhere")); return p; } }
@RestController class Probe { @GetMapping("/a") String a() { throw new NoSuchThing(); } @GetMapping("/b") String b() { throw new IllegalStateException(); } @GetMapping("/c") ResponseEntity<ProblemDetail> c() { return ResponseEntity.of(ProblemDetail.forStatusAndDetail(HttpStatus.GONE, "gone")).build(); } @GetMapping("/d") ProblemDetail d() { return ProblemDetail.forStatus(HttpStatus.I_AM_A_TEAPOT); } }`, requests: get('/a', '/b', '/c', '/d'), watch: ['content-type'] },
  { name: 'problem details for everything', code: `record In(@NotBlank String name, int size) {} @ResponseStatus(HttpStatus.CONFLICT) class Mine extends RuntimeException { Mine() { super("mine"); } }
@RestController class Probe { @PostMapping("/") String post(@Valid @RequestBody In in) { return "ok"; } @GetMapping("/n") int n(@RequestParam int n) { return n; } @GetMapping("/p") int p(@RequestParam @Min(1) int p) { return p; } @GetMapping("/gone") int gone() { throw new ResponseStatusException(HttpStatus.GONE, "sold out"); } @GetMapping("/mine") int mine() { throw new Mine(); } @GetMapping("/crash") int crash() { throw new IllegalStateException("x"); } }`, settings: { 'spring.mvc.problemdetails.enabled': 'true' }, requests: [['POST', '/', { body: { name: '' } }], ['POST', '/', { rawBody: '{' }], ['POST', '/'], ['POST', '/', { body: { name: 'a', size: 'b' } }], ...get('/n', '/n?n=x', '/p?p=0', '/gone', '/mine', '/crash', '/nowhere', '/')] },
  { name: 'a handler and the cause', code: `class BadLine extends RuntimeException { BadLine(String m, Throwable cause) { super(m, cause); } }
@RestControllerAdvice class A { @ExceptionHandler String bad(BadLine e) { return "bad line: " + e.getMessage() + " / " + (e.getCause() == null ? "none" : e.getCause().getMessage()); } }
@RestControllerAdvice class B { @ExceptionHandler String state(IllegalStateException e) { return "state: " + e.getMessage(); } @ExceptionHandler String number(NumberFormatException e) { return "number"; } }
@RestController class Probe { @GetMapping("/plain") String plain() { throw new BadLine("one", null); } @GetMapping("/inside") String inside() { throw new IllegalArgumentException("outer", new BadLine("two", null)); } @GetMapping("/deep") String deep() { throw new RuntimeException("x", new IllegalArgumentException("outer", new BadLine("three", null))); } @GetMapping("/both") String both() { throw new IllegalStateException("outer", new BadLine("four", null)); } @GetMapping("/number") String number() { try { return "" + Integer.parseInt("x"); } catch (NumberFormatException e) { throw new BadLine("five", e); } } }`, requests: get('/plain', '/inside', '/deep', '/both', '/number') },
  { name: 'times that cannot be read', code: `@RestController class Probe { String why(String text) { try { return LocalTime.parse(text).toString(); } catch (DateTimeParseException e) { return e.getMessage() + " <- " + (e.getCause() == null ? "none" : e.getCause().getClass().getSimpleName() + ": " + e.getCause().getMessage()); } } String day(String text) { try { return LocalDate.parse(text).toString(); } catch (DateTimeParseException e) { return e.getMessage() + " <- " + (e.getCause() == null ? "none" : e.getCause().getClass().getSimpleName() + ": " + e.getCause().getMessage()); } }
  @GetMapping("/") List<String> all() { return List.of(why("07:45"), why("24:10"), why("12:61"), why("noon"), why("7:45"), why("12:5"), why(""), why("12:30:61"), why("12:30x"), day("2026-02-31"), day("2026-13-01"), day("31.02.2026"), day("2026-1-1"), day("2026-02-32"), day("2026-02-29")); }
  String moment(String text) { try { return LocalDateTime.parse(text).toString(); } catch (DateTimeParseException e) { return e.getMessage(); } }
  @GetMapping("/more") List<String> more() { return List.of(day("2026-02-32"), day("2026-02-29"), day("2026-04-31"), day("2026-04-3"), day("2026-04-30x"), day("26-04-30"), moment("2026-04-30T24:00")); }
  @GetMapping("/moments") List<String> moments() { return List.of(moment("2026-04-30"), moment("2026-04-30 12:00"), moment("2026-04-30T12"), moment("2026-04-30T12:00"), moment("2026-13-30T12:00"), moment(""), why("12"), why("12.30")); }
  @GetMapping("/of") List<String> of() { List<String> all = new ArrayList<>(); try { LocalDate.of(2026, 2, 31); } catch (DateTimeException e) { all.add(e.toString()); } try { LocalTime.of(24, 0); } catch (DateTimeException e) { all.add(e.toString()); } try { LocalDateTime.of(2026, 1, 1, 0, 60); } catch (DateTimeException e) { all.add(e.toString()); } return all; } }`, requests: get('/', '/more', '/moments', '/of') },
  { name: 'two handlers for one exception', fails: true, code: `@RestControllerAdvice class A { @ExceptionHandler String a(IllegalArgumentException e) { return "a"; } @ExceptionHandler String b(IllegalArgumentException e) { return "b"; } } @RestController class Probe { @GetMapping("/") String a() { throw new IllegalArgumentException("x"); } }`, requests: get('/') },
  { name: 'rules on the wrong type', code: `record A(@NotBlank Integer size) {} record B(@Min(1) String count) {} record C(@Size(max = 2) int many) {} record D(@Past String day) {} record E(@NotEmpty List<String> all, @NotNull int n, @Positive double d) {} record F(List<@Email Integer> list) {} record G(@Min(1) List<String> list) {} record H(@AssertTrue String yes) {} record I(@NotBlank int size) {}
@RestControllerAdvice class Wrong { @ExceptionHandler String a(ValidationException e) { return e.getClass().getSimpleName() + ": " + e.getMessage(); } @ExceptionHandler String b(MethodArgumentNotValidException e) { return "refused " + e.getErrorCount(); } }
@RestController class Probe { @PostMapping("/a") String a(@Valid @RequestBody A x) { return "x"; } @PostMapping("/b") String b(@Valid @RequestBody B x) { return "x"; } @PostMapping("/c") String c(@Valid @RequestBody C x) { return "x"; } @PostMapping("/d") String d(@Valid @RequestBody D x) { return "x"; } @PostMapping("/e") String e(@Valid @RequestBody E x) { return "x"; } @PostMapping("/f") String f(@Valid @RequestBody F x) { return "x"; } @PostMapping("/g") String g(@Valid @RequestBody G x) { return "x"; } @PostMapping("/h") String h(@Valid @RequestBody H x) { return "x"; } @PostMapping("/i") String i(@Valid @RequestBody I x) { return "x"; } }`, requests: [['POST', '/a', { body: { size: 1 } }], ['POST', '/a', { body: {} }], ['POST', '/b', { body: { count: '2' } }], ['POST', '/b', { body: { count: '0' } }], ['POST', '/c', { body: { many: 1 } }], ['POST', '/d', { body: { day: '2020-01-01' } }], ['POST', '/e', { body: { all: ['a'], n: 1, d: 1 } }], ['POST', '/f', { body: { list: [1] } }], ['POST', '/g', { body: { list: ['a'] } }], ['POST', '/h', { body: { yes: 'a' } }], ['POST', '/i', { body: { size: 1 } }]] },
  { name: 'rules with braces in their message', code: `@Retention(RetentionPolicy.RUNTIME) @Constraint(validatedBy = SaysValidator.class) @interface Says { String message() default "no"; Class<?>[] groups() default {}; Class<? extends Payload>[] payload() default {}; int size() default 7; }
class SaysValidator implements ConstraintValidator<Says, String> { @Override public boolean isValid(String v, ConstraintValidatorContext c) { c.disableDefaultConstraintViolation(); String text = v.startsWith("safe ") ? v.replace("\\\\", "\\\\\\\\").replace("{", "\\\\{").replace("}", "\\\\}").replace("$", "\\\\$") : v; c.buildConstraintViolationWithTemplate(text).addConstraintViolation(); return false; } }
record In(@Says String text) {}
@RestControllerAdvice class Wrong { @ExceptionHandler String a(ValidationException e) { return e.getClass().getSimpleName() + ": " + e.getMessage() + " <- " + (e.getCause() == null ? "none" : e.getCause().getMessage()); } @ExceptionHandler String b(MethodArgumentNotValidException e) { return "says " + e.getBindingResult().getFieldError().getDefaultMessage(); } }
@RestController class Probe { @PostMapping("/") String a(@Valid @RequestBody In x) { return "x"; } }`, requests: ['plain', 'size {size}', 'unknown {nothing}', 'I expected { here', 'I expected } here', 'safe I expected { here, not }', 'safe {size} and ${1 + 1} and $5', '${1 + 1} two', 'cost $5', 'safe back\\\\slash'].map(text => ['POST', '/', { body: { text } }]) },
  { name: 'beans with a parent class', code: `abstract class Shape { final List<String> log = new ArrayList<>(); @PostConstruct void base() { log.add("base " + name()); } String name() { return "shape"; } String full() { return name() + "/" + name(); } }
@Component class Circle extends Shape { @PostConstruct void own() { log.add("own"); } @Override String name() { return "circle"; } }
@RestController class Probe { private final Circle circle; Probe(Circle circle) { this.circle = circle; } @GetMapping("/") List<Object> all() { return List.of(circle.name(), circle.full(), circle.log); } }`, requests: get('/') },
  { name: 'the life of a bean', code: `@Component class Diary { final List<String> lines = new ArrayList<>(); void add(String line) { lines.add(line); } }
@Component class Oven { private final Diary diary; Oven(Diary diary) { this.diary = diary; diary.add("oven made"); } @PostConstruct void heat() { diary.add("oven hot"); } }
@Component class Baker { private final Diary diary; private final Oven oven; Baker(Diary diary, Oven oven) { this.diary = diary; this.oven = oven; diary.add("baker made"); } @PostConstruct private void wash() { diary.add("baker washed"); } }
class Cat { private final Diary diary; Cat(Diary diary) { this.diary = diary; } @PostConstruct void purr() { diary.add("cat purrs"); } }
@Configuration class Zoo { @Bean Cat cat(Diary diary) { return new Cat(diary); } }
@RestController class Probe { private final Diary diary; Probe(Diary diary, Baker baker, Cat cat) { this.diary = diary; } @GetMapping("/") List<String> all() { return diary.lines; } }`, requests: get('/') },
  { name: 'a start that fails in @PostConstruct', code: `@Component class A { @PostConstruct void go() { throw new IllegalStateException("no"); } }`, requests: [], fails: true },
  { name: '@PostConstruct with a parameter', code: `@Component class B { } @Component class A { @PostConstruct void go(B b) { } }`, requests: [], fails: true },
  { name: 'an unknown scope', code: `@Component @Scope("week") class A { } @RestController class P { P(A a) { } }`, requests: [], fails: true },
  { name: 'one for all, or one each', code: `@Component class One { int n; int next() { return ++n; } }
@Component @Scope("prototype") class Each { private final One one; int n; Each(One one) { this.one = one; n = one.next() * 100; } int next() { return ++n; } }
@Service class Left { final Each each; Left(Each each) { this.each = each; } } @Service class Right { final Each each; Right(Each each) { this.each = each; } }
@Configuration class More { @Bean @Scope("prototype") StringBuilder pad() { return new StringBuilder("pad"); } }
interface Nobody { }
@RestController class Probe { private final Left left; private final Right right; private final ObjectProvider<Each> eachs; private final ObjectProvider<StringBuilder> pads; private final ObjectProvider<Nobody> nobody; private final ObjectProvider<One> one;
  Probe(Left left, Right right, ObjectProvider<Each> eachs, ObjectProvider<StringBuilder> pads, ObjectProvider<Nobody> nobody, ObjectProvider<One> one) { this.left = left; this.right = right; this.eachs = eachs; this.pads = pads; this.nobody = nobody; this.one = one; }
  @GetMapping("/a") List<Integer> a() { return List.of(left.each.next(), left.each.next(), right.each.next(), eachs.getObject().next(), eachs.getObject().next()); }
  @GetMapping("/b") String b() { pads.getObject().append("1"); return pads.getObject().append("2").toString() + (nobody.getIfAvailable() == null) + (one.getObject() == one.getObject()); }
  @GetMapping("/c") String c() { return nobody.getObject().toString(); }
}`, requests: get('/a', '/a', '/b', '/c') },
  { name: 'advice around calls', code: `${TIMED}@Component class Diary { final List<String> lines = new ArrayList<>(); }
@Aspect @Component class Watch {
  private final Diary diary; Watch(Diary diary) { this.diary = diary; }
  @Around("@annotation(Timed)") Object time(ProceedingJoinPoint call) throws Throwable {
    diary.lines.add("before " + call.getSignature().getName() + Arrays.toString(call.getArgs()));
    try { Object out = call.proceed(); diary.lines.add("got " + out); return out; } catch (RuntimeException e) { diary.lines.add("failed " + e.getMessage()); throw e; }
  }
  @Around("execution(int Shop.price(..))") Object twice(ProceedingJoinPoint call) throws Throwable { return (int) call.proceed() * 2; }
  @Around("execution(* Shop.name(String))") Object swap(ProceedingJoinPoint call) throws Throwable { return call.proceed(new Object[] { "other " + call.getArgs()[0] }); }
  @Before("within(Bank)") void b(JoinPoint at) { diary.lines.add(at.getSignature().toShortString() + " " + at.getTarget().getClass().getSimpleName()); }
  @AfterReturning(pointcut = "within(Bank) && !execution(* fail(..))", returning = "sum") void r(Object sum) { diary.lines.add("returned " + sum); }
  @AfterThrowing(value = "within(Bank)", throwing = "e") void t(IllegalStateException e) { diary.lines.add("threw " + e.getMessage()); }
  @After("bean(bank) || bean(nothing*)") void a() { diary.lines.add("done"); }
}
@Service class Shop {
  @Timed int half(int n) { if (n < 0) throw new IllegalArgumentException("below"); return n / 2; }
  @Timed void nothing() { }
  int price(int n) { return n + 1; }
  String name(String n) { return "<" + n + ">"; }
  int inside(int n) { return half(n); }
}
@Service class Bank { int add(int a, int b) { return a + b; } void fail() { throw new IllegalStateException("closed"); } void other() { throw new IllegalArgumentException("odd"); } }
@RestController class Probe {
  private final Diary diary; private final Shop shop; private final Bank bank; Probe(Diary diary, Shop shop, Bank bank) { this.diary = diary; this.shop = shop; this.bank = bank; }
  private List<String> told(Runnable run) { diary.lines.clear(); try { run.run(); } catch (RuntimeException e) { diary.lines.add("out: " + e.getMessage()); } return List.copyOf(diary.lines); }
  @GetMapping("/half") List<String> half() { return told(() -> diary.lines.add("is " + shop.half(9))); }
  @GetMapping("/below") List<String> below() { return told(() -> shop.half(-1)); }
  @GetMapping("/nothing") List<String> nothing() { return told(() -> shop.nothing()); }
  @GetMapping("/inside") List<String> inside() { return told(() -> diary.lines.add("is " + shop.inside(9))); }
  @GetMapping("/price") int price() { return shop.price(4); }
  @GetMapping("/name") String name() { return shop.name("x"); }
  @GetMapping("/add") List<String> add() { return told(() -> bank.add(2, 3)); }
  @GetMapping("/fail") List<String> fail() { return told(() -> bank.fail()); }
  @GetMapping("/other") List<String> other() { return told(() -> bank.other()); }
}`, requests: get('/half', '/below', '/nothing', '/inside', '/price', '/name', '/add', '/fail', '/other') },
  { name: 'advice with the annotation, on classes and on controllers', code: `@Retention(RetentionPolicy.RUNTIME) @interface Limit { int value(); }
@Retention(RetentionPolicy.RUNTIME) @interface Loud { }
@Aspect @Component @Order(2) class Limits { @Around("@annotation(limit)") Object check(ProceedingJoinPoint call, Limit limit) throws Throwable { Object out = call.proceed(); return out instanceof Integer n && n > limit.value() ? limit.value() : out; } }
@Aspect @Component @Order(1) class Plus { @Around("@annotation(Limit)") Object plus(ProceedingJoinPoint call) throws Throwable { return (int) call.proceed() + 1000; } }
@Aspect @Component class Shout { @Around("@within(Loud) && execution(String *(..))") Object shout(ProceedingJoinPoint call) throws Throwable { return call.proceed().toString().toUpperCase() + "!"; } }
@Aspect @Component class Broken { @Around("execution(int Sums.zero())") Object none(ProceedingJoinPoint call) { return null; } @Around("execution(* Sums.text())") void nothing(ProceedingJoinPoint call) throws Throwable { call.proceed(); } }
@Service class Sums { @Limit(10) int times(int a, int b) { return a * b; } int zero() { return 0; } String text() { return "text"; } }
@Loud @RestController class Probe { private final Sums sums; Probe(Sums sums) { this.sums = sums; }
  @GetMapping("/a") String a(@RequestParam int n) { return "times " + sums.times(n, 3); } @GetMapping("/b") int b() { return sums.zero(); } @GetMapping("/c") String c() { return "got " + sums.text(); } }`, requests: get('/a?n=2', '/a?n=20', '/b', '/c') },
  { name: 'text, numbers and rounding', code: controller(`
  @GetMapping("/a") Map<String, Object> a() {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("intDiv", 7 / 2); m.put("neg", -7 / 2); m.put("mod", -7 % 3); m.put("dbl", 7 / 2.0); m.put("whole", 4.0); m.put("sum", 0.1 + 0.2);
    m.put("round", Math.round(2.5)); m.put("round2", Math.round(-2.5)); m.put("cast", (int) 3.99); m.put("text", "a" + 1 + 2); m.put("text2", 1 + 2 + "a"); m.put("big", 1e7); m.put("char", 'x');
    m.put("fmt", String.format("%.2f|%5d|%-5s|%05d", 3.14159, 42, "ab", 7)); m.put("n", null); m.put("max", Math.max(2, 3.5)); m.put("avg", (3 + 4) / 2); m.put("print", "" + 4.0 + 'c' + true + null);
    return m;
  }
  @GetMapping("/b") String b() { return "x=" + 10.0 / 4 + ", " + 100.0 / 3 + ", " + (1 == 1.0); }
  @GetMapping("/c") double c() { return 5; }
  @GetMapping("/d") boolean d() { return "Calder".equalsIgnoreCase("CALDER"); }
  @GetMapping("/e") List<String> e() { return List.of("b,a".split(",")); }
  @GetMapping("/f") String f() { return "Hello".substring(1, 3) + "Hello".indexOf("l") + "a-b".replace("-", "+") + " x ".trim() + "ab".repeat(2) + "Hello".charAt(0); }`),
    requests: get('/a', '/b', '/c', '/d', '/e', '/f') },

  { name: 'collections and streams', code: `record P(String name, int age, String city) {}\n${controller(`
  private final List<P> all = List.of(new P("Ana", 31, "Calder"), new P("Bo", 25, "Westry"), new P("Cy", 40, "Calder"), new P("Di", 25, "Northam"));
  @GetMapping("/sorted") List<P> sorted() { return all.stream().sorted(Comparator.comparingInt(P::age).thenComparing(P::name, Comparator.reverseOrder())).toList(); }
  @GetMapping("/group") Map<String, Long> group() { return new TreeMap<>(all.stream().collect(Collectors.groupingBy(P::city, Collectors.counting()))); }
  @GetMapping("/names") String names() { return all.stream().filter(p -> p.age() > 25).map(P::name).collect(Collectors.joining(", ", "[", "]")); }
  @GetMapping("/avg") double avg() { return all.stream().mapToInt(P::age).average().orElse(0); }
  @GetMapping("/sum") int sum() { return all.stream().mapToInt(P::age).sum(); }
  @GetMapping("/oldest") P oldest() { return all.stream().max(Comparator.comparing(P::age)).get(); }
  @GetMapping("/text") String text() { return all.get(0) + " " + List.of(1, 2) + " " + Map.of("a", 1.5) + " " + Optional.of("x") + " " + Optional.empty(); }
  @GetMapping("/same") boolean same() { return new P("Ana", 31, "Calder").equals(all.get(0)) && all.contains(new P("Bo", 25, "Westry")); }
  @GetMapping("/loop") String loop() { int n = 0; for (P p : all) { if (p.age() == 40) continue; n += p.age(); } for (int i = 0; i < 3; i++) n++; while (n > 80) n -= 1; return "n" + n; }
  @GetMapping("/fixed") String fixed() { try { all.add(null); return "no"; } catch (UnsupportedOperationException e) { return "fixed " + e.getMessage(); } finally { int x = 1; } }
  @GetMapping("/get") String get() { try { return "" + new ArrayList<>(all).get(9); } catch (IndexOutOfBoundsException e) { return e.getMessage(); } }
  @GetMapping("/merge") Map<String, Integer> merge() { Map<String, Integer> m = new TreeMap<>(); for (String w : "b a b c b".split(" ")) m.merge(w, 1, Integer::sum); return m; }
  @GetMapping("/switch/{n}") String sw(@PathVariable int n) { return switch (n) { case 1, 2 -> "low"; case 3 -> { String s = "mid"; yield s + "dle"; } default -> "high"; }; }`)}`,
    requests: get('/sorted', '/group', '/names', '/avg', '/sum', '/oldest', '/text', '/same', '/loop', '/fixed', '/get', '/merge', '/switch/2', '/switch/3', '/switch/9') },

  { name: 'what comes back', code: `record R(int id, Double price, List<String> tags, Optional<String> note) {}\nenum Colour { RED, BLUE }\nrecord E(Colour colour, boolean isBig, R inner) {}\nclass Bean { private int size = 3; private String secret = "no"; public int getSize() { return size; } public boolean isOpen() { return true; } public String getURLName() { return "u"; } }\nclass Closed { int x = 1; }\n${controller(`
  @GetMapping("/record") R r() { return new R(1, null, List.of("a"), Optional.of("n")); }
  @GetMapping("/enum") E e() { return new E(Colour.BLUE, true, new R(2, 2.0, null, Optional.empty())); }
  @GetMapping("/bean") Object bean() { Bean b = new Bean(); return Map.of("size", b.getSize()); }
  @GetMapping("/closed") Closed closed() { return new Closed(); }
  @GetMapping("/void") void nothing() {}
  @GetMapping("/null") R none() { return null; }
  @GetMapping("/nulltext") String nullText() { return null; }
  @GetMapping("/optional") Optional<R> optional() { return Optional.empty(); }
  @GetMapping("/created") ResponseEntity<R> created() { return ResponseEntity.created(URI.create("/record/5")).body(new R(5, 1.5, List.of(), null)); }
  @GetMapping("/teapot") ResponseEntity<String> status() { return ResponseEntity.status(HttpStatus.CONFLICT).body("no"); }
  @GetMapping("/empty") ResponseEntity<Void> empty() { return ResponseEntity.noContent().build(); }
  @GetMapping("/of") ResponseEntity<R> of() { return ResponseEntity.of(Optional.empty()); }
  @ResponseStatus(HttpStatus.ACCEPTED) @GetMapping("/accepted") String accepted() { return "ok"; }
  @GetMapping("/int") Integer number() { return 5; }`)}`,
    requests: get('/record', '/enum', '/bean', '/closed', '/void', '/null', '/nulltext', '/optional', '/created', '/teapot', '/empty', '/of', '/accepted', '/int', '/nowhere') },

  { name: 'reading requests', code: `record Item(@NotBlank String name, @Min(1) @Max(5) int count, @Email String mail, @Size(min = 2, max = 4) List<String> tags, @Positive Double price) {}\n@RestController\n@RequestMapping("/api/items")\nclass Probe {
  @GetMapping String list(@RequestParam(required = false) String q, @RequestParam(defaultValue = "10") int size) { return q + size; }
  @GetMapping("/{id}") String one(@PathVariable Long id) { return "id" + id; }
  @GetMapping("/special") String special() { return "special"; }
  @GetMapping("/need") String need(@RequestParam int n) { return "n" + n; }
  @GetMapping("/bare") String bare(String q, Integer n) { return q + n; }
  @GetMapping("/many") int many(@RequestParam List<Integer> n) { return n.size(); }
  @GetMapping("/opt") String opt(@RequestParam Optional<String> q) { return q.orElse("none"); }
  @GetMapping("/head") String head(@RequestHeader("X-Token") String token) { return token; }
  @GetMapping("/{id}/parts/{part}") String part(@PathVariable("id") int item, @PathVariable String part) { return item + part; }
  @PostMapping Item add(@Valid @RequestBody Item item) { return item; }
  @PostMapping("/loose") Item loose(@RequestBody Item item) { return item; }
  @PostMapping("/map") Object map(@RequestBody Map<String, Object> body) { return body.get("a"); }
  @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) void remove(@PathVariable int id) {}
}`,
    requests: [
      ...get('/api/items', '/api/items?q=a&size=3', '/api/items/7', '/api/items/x', '/api/items/special', '/api/items/need', '/api/items/need?n=4', '/api/items/need?n=', '/api/items/need?n=z', '/api/items/bare', '/api/items/bare?q=s&n=2', '/api/items/many?n=1,2,3', '/api/items/opt', '/api/items/opt?q=1', '/api/items/head', '/api/items/3/parts/wheel', '/items', '/api/items/', '/api/items?q=caf%C3%A9%20au'),
      ['GET', '/api/items/head', { headers: { 'X-Token': 'k' } }],
      ['PUT', '/api/items'], ['DELETE', '/api/items/3'],
      ['POST', '/api/items'], ['POST', '/api/items', { rawBody: '{ oops' }], ['POST', '/api/items', { body: { name: 'a', count: 2, mail: 'a@b.c', tags: ['x', 'y'], price: 2 } }],
      ['POST', '/api/items', { body: { name: '', count: 2 } }], ['POST', '/api/items', { body: { name: 'a', count: 6 } }], ['POST', '/api/items', { body: { name: 'a', count: 1, mail: 'zz' } }], ['POST', '/api/items', { body: { name: 'a', count: 1, tags: ['x'] } }], ['POST', '/api/items', { body: { name: 'a', count: 1, price: 0 } }],
      ['POST', '/api/items/loose', { body: { name: 'a' } }], ['POST', '/api/items/loose', { body: { name: 5, count: '3', extra: 1 } }], ['POST', '/api/items/loose', { body: { name: 'a', count: 'x' } }], ['POST', '/api/items/loose', { body: { name: 'a', count: null } }], ['POST', '/api/items/loose', { body: [] }],
      ['POST', '/api/items/map', { body: { a: [1, 'b', { c: 2.5 }] } }],
    ] },

  { name: 'errors', code: `class Lost extends RuntimeException { Lost(String m) { super(m); } }\n@ResponseStatus(HttpStatus.GONE) class Gone extends RuntimeException {}\nclass Checked extends Exception { Checked() { super("checked"); } }\n${controller(`
  @GetMapping("/lost") String lost() { throw new Lost("lost it"); }
  @GetMapping("/gone") String gone() { throw new Gone(); }
  @GetMapping("/status") String status() { throw new ResponseStatusException(HttpStatus.FORBIDDEN, "no entry"); }
  @GetMapping("/state") String state() { throw new IllegalStateException("bad state"); }
  @GetMapping("/arg") String arg() { throw new IllegalArgumentException("bad arg"); }
  @GetMapping("/null") int nul() { String s = null; return s.length(); }
  @GetMapping("/zero") int zero() { int z = 0; return 1 / z; }
  @GetMapping("/optional") String optional() { return Optional.<String>empty().orElseThrow(); }
  @GetMapping("/checked") String checked() throws Checked { throw new Checked(); }
  @GetMapping("/local") String local() { throw new NoSuchElementException("local"); }
  @ExceptionHandler(NoSuchElementException.class) ResponseEntity<String> here(NoSuchElementException e) { return ResponseEntity.status(404).body("here " + e.getMessage()); }`)}
@RestControllerAdvice class Advice {
  @ExceptionHandler @ResponseStatus(HttpStatus.NOT_FOUND) Map<String, String> lost(Lost e) { return Map.of("error", e.getMessage()); }
  @ExceptionHandler({ IllegalStateException.class, IllegalArgumentException.class }) ProblemDetail bad(RuntimeException e) { return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage()); }
}`, requests: get('/lost', '/gone', '/status', '/state', '/arg', '/null', '/zero', '/optional', '/checked', '/local') },

  { name: 'repositories', code: `${BOOK}
interface BookRepository extends JpaRepository<Book, Long> {
  List<Book> findByAuthor(String author); List<Book> findByAuthorAndReadTrue(String author); List<Book> findByPagesBetweenOrderByPagesDesc(int a, int b); List<Book> findByAuthorOrPagesLessThan(String a, int p);
  Optional<Book> findByTitle(String title); long countByRead(boolean read); boolean existsByTitle(String title); List<Book> findTop2ByOrderByPagesDesc(); Book findFirstByOrderByPagesAsc();
  List<Book> findByTitleContainingIgnoreCaseOrderByTitleAsc(String part); List<Book> findByAuthorIn(List<String> names); List<Book> findByAuthorNot(String a); List<Book> findByAuthorOrderByReadDescTitleAsc(String a);
}
${controller(`
  private final BookRepository books;
  Probe(BookRepository books) { this.books = books; }
  @GetMapping("/all") List<Book> all() { return books.findAll(); }
  @GetMapping("/austen") List<Book> a() { return books.findByAuthor("Austen"); }
  @GetMapping("/austen/read") List<Book> b() { return books.findByAuthorAndReadTrue("Austen"); }
  @GetMapping("/between") List<Book> c() { return books.findByPagesBetweenOrderByPagesDesc(249, 474); }
  @GetMapping("/or") List<Book> d() { return books.findByAuthorOrPagesLessThan("Herbert", 300); }
  @GetMapping("/title/{t}") ResponseEntity<Book> e(@PathVariable String t) { return ResponseEntity.of(books.findByTitle(t)); }
  @GetMapping("/counts") List<Object> f() { return List.of(books.count(), books.countByRead(true), books.existsByTitle("Kim"), books.existsByTitle("It"), books.existsById(9L)); }
  @GetMapping("/top") List<Book> g() { return books.findTop2ByOrderByPagesDesc(); }
  @GetMapping("/first") Book h() { return books.findFirstByOrderByPagesAsc(); }
  @GetMapping("/part") List<Book> i() { return books.findByTitleContainingIgnoreCaseOrderByTitleAsc("M"); }
  @GetMapping("/in") List<Book> j() { return books.findByAuthorIn(List.of("Kipling", "Herbert")); }
  @GetMapping("/not") List<Book> k() { return books.findByAuthorNot("Austen"); }
  @GetMapping("/two") List<Book> l() { return books.findByAuthorOrderByReadDescTitleAsc("Austen"); }
  @PostMapping("/add") Book add() { return books.save(new Book("New", "Me", 10, false)); }
  @DeleteMapping("/{id}") void remove(@PathVariable Long id) { books.deleteById(id); }
  @PostMapping("/forget/{id}") int unsaved(@PathVariable Long id) { Book b = books.findById(id).orElseThrow(); b.setPages(1); return b.getPages(); }
  @PostMapping("/save/{id}") int saved(@PathVariable Long id) { Book b = books.findById(id).orElseThrow(); b.setPages(2); return books.save(b).getPages(); }`)}`,
    requests: [...get('/all', '/austen', '/austen/read', '/between', '/or', '/title/Kim', '/title/Zed', '/counts', '/top', '/first', '/part', '/in', '/not', '/two'), ['POST', '/add'], ['DELETE', '/1'], ['DELETE', '/99'], ['POST', '/forget/2'], ['POST', '/save/3'], ['POST', '/save/77'], ...get('/all')] },

  { name: 'transactions', code: `${BOOK}
interface BookRepository extends JpaRepository<Book, Long> {}
class Checked extends Exception {}
@Service class Shelf {
  private final BookRepository books;
  Shelf(BookRepository books) { this.books = books; }
  private void set(long id, int pages) { Book b = books.findById(id).orElseThrow(); b.setPages(pages); books.save(b); }
  void plain() { set(1, 1001); throw new IllegalStateException(); }
  @Transactional void undone() { set(2, 1002); throw new IllegalStateException(); }
  @Transactional void checked() throws Checked { set(3, 1003); throw new Checked(); }
  void self() { undone(); }
  @Transactional void dirty() { books.findById(4L).orElseThrow().setPages(1004); }
  @Transactional void dirtyUndone() { books.findById(4L).orElseThrow().setPages(9); throw new RuntimeException(); }
  @Transactional public void caught() { try { set(1, 5); throw new RuntimeException(); } catch (RuntimeException e) { set(2, 6); } }
}
${controller(`
  private final Shelf shelf; private final BookRepository books;
  Probe(Shelf shelf, BookRepository books) { this.shelf = shelf; this.books = books; }
  @GetMapping("/pages") List<Integer> pages() { return books.findAll().stream().map(Book::getPages).toList(); }
  @PostMapping("/plain") void a() { shelf.plain(); } @PostMapping("/undone") void b() { shelf.undone(); } @PostMapping("/checked") void c() throws Checked { shelf.checked(); }
  @PostMapping("/self") void d() { shelf.self(); } @PostMapping("/dirty") void e() { shelf.dirty(); } @PostMapping("/dirtyundone") void f() { shelf.dirtyUndone(); } @PostMapping("/caught") void g() { shelf.caught(); }`)}`,
    requests: ['/plain', '/undone', '/checked', '/self', '/dirty', '/dirtyundone', '/caught'].flatMap(p => [['POST', p], ['GET', '/pages']]) },

  { name: 'beans', code: `interface Greeter { String greet(); }\n@Service class English implements Greeter { public String greet() { return "Hello"; } }\n@Service @Primary class French implements Greeter { public String greet() { return "Bonjour"; } }\nclass Counter { private int n; int next() { return ++n; } }\n@Configuration class Config { @Bean Counter counter() { return new Counter(); } }\n@Component class Lucky { @Autowired private Counter counter; int next() { return counter.next(); } }\n${controller(`
  private final Greeter one; private final List<Greeter> all; private final Counter counter; private final Lucky lucky;
  Probe(Greeter one, List<Greeter> all, Counter counter, Lucky lucky) { this.one = one; this.all = all; this.counter = counter; this.lucky = lucky; }
  @GetMapping("/one") String one() { return one.greet(); } @GetMapping("/all") int all() { return all.size(); } @GetMapping("/next") int next() { return counter.next(); } @GetMapping("/lucky") int lucky() { return lucky.next(); }`)}`, requests: get('/one', '/all', '/next', '/lucky', '/next') },

  { name: 'more Java', code: `interface Shape { double area(); default String label() { return "shape " + area(); } }\nrecord Square(double side) implements Shape { Square { if (side < 0) throw new IllegalArgumentException("negative"); } public double area() { return side * side; } static Square unit() { return new Square(1); } }\nrecord Dot() implements Shape { public double area() { return 0; } public String label() { return "dot"; } }\nabstract class Animal { protected final String name; Animal(String name) { this.name = name; } abstract String sound(); public String toString() { return name + " says " + sound(); } }\nclass Dog extends Animal { Dog() { super("Rex"); } String sound() { return "woof"; } }\nenum Level { LOW(1), HIGH(9); private final int n; Level(int n) { this.n = n; } int n() { return n; } }\n${controller(`
  private static final int LIMIT = 3; private int calls;
  @GetMapping("/shapes") String shapes() { List<Shape> l = List.of(Square.unit(), new Dot(), new Square(2.5)); String out = ""; for (Shape s : l) out += s.label() + ";"; return out; }
  @GetMapping("/bad") String bad() { try { new Square(-1); return "ok"; } catch (IllegalArgumentException e) { return e.getMessage(); } }
  @GetMapping("/dog") String dog() { return new Dog().toString(); }
  @GetMapping("/enum") String en() { return Level.valueOf("HIGH").n() + Level.LOW.name() + Level.values().length + Level.HIGH; }
  @GetMapping("/match") String match() { Object o = 5; if (o instanceof Integer i && i > 3) return "int " + (i + 1); return "no"; }
  @GetMapping("/calls") String calls() { calls++; ++calls; calls += 2; return calls > LIMIT ? "over" + calls : "under" + calls; }
  @GetMapping("/lambda") int lambda() { Function<Integer, Integer> f = x -> x * 2; BiFunction<Integer, Integer, Integer> g = (a, b) -> a + b; Supplier<Integer> s = () -> 10; return f.apply(3) + g.apply(1, 2) + s.get(); }
  @GetMapping("/array") String arr() { int[] a = { 3, 1, 2 }; a[0]++; int t = 0; for (int x : a) t += x; return a.length + ":" + t; }
  @GetMapping("/block") String block() { return """
      Dear guest,
        welcome
      """; }
  @GetMapping("/builder") String builder() { StringBuilder b = new StringBuilder(); for (char c = 'a'; c < 'd'; c++) b.append(c).append(1); return b.reverse().toString(); }
  @GetMapping("/tern") String tern() { Integer a = 1000, b = 1000; return a.equals(b) ? "eq" : "ne"; }`)}`,
    requests: get('/shapes', '/bad', '/dog', '/enum', '/match', '/calls', '/calls', '/lambda', '/array', '/block', '/builder', '/tern') },

  { name: 'nulls, JSON input and shapes', code: `record In(String a, int b, Boolean c, double d, Inner in, Set<Integer> s, Kind k) {}\nrecord Inner(Long id) {}\nenum Kind { ONE, TWO }\nclass Form { private String name; private int n = 4; public String getName() { return name; } public void setName(String name) { this.name = name; } public int getN() { return n; } public void setN(int n) { this.n = n; } }\n${controller(`
  record Pair(String l, Integer r) {}
  private String unset; private int zero; private Integer boxed;
  @PostMapping("/in") In in(@RequestBody In in) { return in; }
  @PostMapping("/form") Form form(@RequestBody Form f) { return f; }
  @PostMapping("/list") List<Inner> list(@RequestBody List<Inner> l) { return l; }
  @PostMapping("/text") String text(@RequestBody String t) { return t + "!"; }
  @GetMapping("/fields") String fields() { return unset + zero + boxed; }
  @GetMapping("/pair") String pair() { Pair p = new Pair(null, null); return p.l() + p.r() + p; }
  @GetMapping("/npe") int npe() { return boxed + 1; }
  @GetMapping("/unbox") int unbox() { int x = boxed; return x; }
  @GetMapping("/long") long big() { long x = 3_000_000_000L; return x * 2; }
  @GetMapping("/over") int over() { int x = Integer.MAX_VALUE; return x + 1; }
  @GetMapping("/hash") int hash() { return "Calder".hashCode() % 7; }
  @GetMapping("/cmp") int cmp() { return "apple".compareTo("banana"); }
  @GetMapping("/log") String log() { System.out.println("hi"); return "ok"; }`)}`,
    requests: [
      ['POST', '/in', { body: { a: 'x', b: 1, c: null, d: 2, in: { id: 4 }, s: [3, 3], k: 'TWO' } }], ['POST', '/in', { body: { b: 1, d: 1.25 } }], ['POST', '/in', { body: { a: 'x', b: 1.7, d: 1 } }], ['POST', '/in', { body: { b: 1, d: 1, k: 'SIX' } }], ['POST', '/in', { body: { b: 1, d: 1, in: 5 } }], ['POST', '/in', { body: { b: true, d: 1 } }],
      ['POST', '/form', { body: { name: 'z' } }], ['POST', '/form', { body: {} }], ['POST', '/form', { body: { n: 9, extra: 2 } }], ['POST', '/form', { rawBody: 'null' }], ['POST', '/form', { rawBody: '' }],
      ['POST', '/list', { body: [{ id: 1 }, {}] }], ['POST', '/list', { body: { id: 1 } }], ['POST', '/text', { rawBody: 'plain' }],
      ...get('/fields', '/pair', '/npe', '/unbox', '/long', '/over', '/hash', '/cmp', '/log'),
    ] },

  // Things that must stop the app from starting
  { name: 'a service with no annotation', fails: true, code: `class Prices { int p() { return 1; } }\n@RestController class Probe { private final Prices p; Probe(Prices p) { this.p = p; } @GetMapping("/") int x() { return p.p(); } }` },
  { name: 'two beans that need each other', fails: true, code: '@Service class A { A(B b) {} }\n@Service class B { B(A a) {} }' },
  { name: 'a bean from a controller, and one from a service', code: '@RestController class A { @Bean B made() { return new B(7); } @GetMapping("/a") int a() { return 1; } }\n@Service class S { @Bean C also(B b) { return new C(b.n * 2); } }\nrecord C(int n) {}\nclass B { int n; B(int n) { this.n = n; } }\n@RestController class D { private final B b; private final C c; D(B b, C c) { this.b = b; this.c = c; } @GetMapping("/") int n() { return b.n + c.n(); } }', requests: get('/', '/a') },
  { name: 'a class and a method with one name', fails: true, code: '@RestController class Clock { @Bean String clock() { return "x"; } }' },
  { name: 'two methods with one name', fails: true, code: '@Configuration class A { @Bean String clock() { return "x"; } }\n@Configuration class B { @Bean Integer clock() { return 1; } }' },
  { name: 'two candidates', fails: true, code: 'interface I {}\n@Service class A implements I {}\n@Service class B implements I {}\n@Service class C { C(I i) {} }' },
  { name: 'a query on a field that isn’t there', fails: true, code: `${BOOK}\ninterface BookRepository extends JpaRepository<Book, Long> { List<Book> findByWriter(String w); }` },
  { name: 'the same route twice', fails: true, code: '@RestController class A { @GetMapping("/x") String a() { return ""; } @GetMapping("/x") String b() { return ""; } }' },

  { name: 'settings, clocks and dates', code: `@Configuration class Time { @Bean Clock clock() { return Clock.fixed(Instant.parse("2026-03-02T07:45:30Z"), ZoneOffset.UTC); } }
record Plan(LocalDate day, LocalTime at, LocalDateTime when, Instant exact, Duration length) {}
record Ask(@NotNull @Future LocalDate day, @Past LocalDate born, LocalTime at) {}
@RestController class Probe {
  private final Clock clock; private final int zone; private final String name; private final double rate; private final boolean open;
  @Value("\${shop.motto:none}") private String motto;
  Probe(Clock clock, @Value("\${fare.zone}") int zone, @Value("\${shop.name:Harbour}") String name, @Value("\${fare.rate:1.5}") double rate, @Value("\${shop.open:true}") boolean open) { this.clock = clock; this.zone = zone; this.name = name; this.rate = rate; this.open = open; }
  @GetMapping("/settings") String settings() { return zone + name + rate + open + motto; }
  @GetMapping("/plan") Plan plan() { LocalDateTime now = LocalDateTime.now(clock); return new Plan(now.toLocalDate(), now.toLocalTime(), now, Instant.now(clock), Duration.ofMinutes(90)); }
  @GetMapping("/short") Plan small() { return new Plan(LocalDate.of(2026, 1, 31).plusMonths(1), LocalTime.of(9, 5), LocalDateTime.of(2026, 3, 2, 9, 0), Instant.parse("2026-03-02T07:45:00Z"), Duration.ofSeconds(45)); }
  @GetMapping("/words") String words() { LocalDate d = LocalDate.parse("2026-03-02"); return d + " " + d.getDayOfWeek() + " " + d.plusDays(5).getDayOfWeek() + " " + LocalTime.of(9, 5) + " " + LocalTime.of(23, 30).plusHours(2) + " " + LocalDateTime.of(2026, 3, 2, 9, 0) + " " + Duration.ofMinutes(125) + " " + Duration.between(LocalTime.of(9, 0), LocalTime.of(9, 50)).toMinutes() + " " + d.isBefore(LocalDate.of(2026, 3, 3)) + d.equals(LocalDate.of(2026, 3, 2)) + d.getMonthValue() + d.getDayOfMonth() + Instant.now(clock); }
  @GetMapping("/bad") LocalDate bad() { return LocalDate.parse("2026-02-30"); }
  @GetMapping("/day") String day(@RequestParam LocalDate d) { return d.plusDays(1).toString(); }
  @GetMapping("/time/{t}") LocalTime time(@PathVariable LocalTime t) { return t.plusMinutes(90); }
  @PostMapping("/ask") Ask ask(@Valid @RequestBody Ask ask) { return ask; }
  @GetMapping("/sorted") List<LocalDate> sorted() { return Stream.of(LocalDate.of(2026, 5, 1), LocalDate.of(2025, 5, 1)).sorted().toList(); }
  @GetMapping("/map") Map<LocalDate, Integer> map() { Map<LocalDate, Integer> m = new TreeMap<>(); m.put(LocalDate.of(2026, 5, 1), 2); m.merge(LocalDate.of(2026, 5, 1), 3, Integer::sum); return m; }
}`, settings: { 'fare.zone': '4', 'shop.motto': 'on time' },
    requests: [...get('/settings', '/plan', '/short', '/words', '/bad', '/day?d=2026-03-02', '/day?d=x', '/time/09:30', '/sorted', '/map'), ['POST', '/ask', { body: { day: '2099-01-01', born: '2000-01-01', at: '10:30' } }], ['POST', '/ask', { body: { day: '2001-01-01' } }], ['POST', '/ask', { body: { day: 'soon' } }]] },
  { name: 'a setting that’s missing', fails: true, code: '@Service class A { A(@Value("${no.such}") int x) {} }' },
  { name: 'a setting of the wrong type', fails: true, settings: { size: 'big' }, code: '@Service class A { A(@Value("${size}") int x) {} }' },

  { name: 'validation inside lists', code: `record Seat(@NotBlank String name, @Min(0) @Max(120) int age) {}
record Group(@NotEmpty List<@Valid Seat> seats, @NotNull @Valid Contact contact, @Size(max = 2) List<@NotBlank String> tags) {}
record Contact(@NotBlank @Email String mail) {}
@RestController class Probe { @PostMapping("/g") int g(@Valid @RequestBody Group g) { return g.seats().size(); } }
@RestControllerAdvice class Errors { @ExceptionHandler(MethodArgumentNotValidException.class) ResponseEntity<List<String>> bad(MethodArgumentNotValidException e) { return ResponseEntity.badRequest().body(e.getBindingResult().getFieldErrors().stream().map(f -> f.getField() + " " + f.getDefaultMessage()).sorted().toList()); } }`,
    requests: [['POST', '/g', { body: { seats: [{ name: 'a', age: 3 }], contact: { mail: 'a@b.c' } } }], ['POST', '/g', { body: { seats: [{ name: '', age: 3 }, { name: 'b', age: 200 }], contact: { mail: 'x' }, tags: ['a', '', 'c'] } }], ['POST', '/g', { body: { seats: [] } }], ['POST', '/g', { body: { contact: { mail: '' } } }]] },

  { name: 'relationships, pages and versions', code: `@Entity class Trip { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id; @Column(nullable = false) private String city; private int seats; @Column(unique = true) private String code; @Version private int version;
  protected Trip() {} Trip(String city, int seats, String code) { this.city = city; this.seats = seats; this.code = code; }
  public Long getId() { return id; } public String getCity() { return city; } public int getSeats() { return seats; } public int getVersion() { return version; } public String getCode() { return code; } void setCity(String c) { city = c; } void setCode(String c) { code = c; } void take() { seats--; } }
interface Trips extends JpaRepository<Trip, Long> { Page<Trip> findByCity(String city, Pageable page); List<Trip> findBySeatsGreaterThan(int n, Sort sort); long deleteByCity(String city); }
@Entity class Booking { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id; @ManyToOne(optional = false) private Trip trip; private String name; private LocalDate travelDay; protected Booking() {} Booking(Trip trip, String name) { this.trip = trip; this.name = name; travelDay = LocalDate.of(2026, 3, 2); } public Long getId() { return id; } public Trip getTrip() { return trip; } public String getName() { return name; } public LocalDate getTravelDay() { return travelDay; } }
interface Bookings extends JpaRepository<Booking, Long> { List<Booking> findByTripId(Long id); List<Booking> findByTripCityAndName(String city, String name); long countByTrip(Trip trip); List<Booking> findByTravelDayAfter(LocalDate day); }
@Service class Rival { private final Trips trips; Rival(Trips trips) { this.trips = trips; } @Transactional(propagation = Propagation.REQUIRES_NEW) public void take(Long id) { trips.findById(id).orElseThrow().take(); } }
@Service class Desk { private final Trips trips; private final Bookings bookings; private final Rival rival; Desk(Trips trips, Bookings bookings, Rival rival) { this.trips = trips; this.bookings = bookings; this.rival = rival; }
  @Transactional public int slow(Long id) { Trip t = trips.findById(id).orElseThrow(); rival.take(id); t.take(); return t.getSeats(); }
  @Transactional public Booking book(Long id, String name) { Trip t = trips.findById(id).orElseThrow(); t.take(); Booking b = bookings.save(new Booking(t, name)); if (name.equals("boom")) throw new IllegalStateException("boom"); return b; }
  @Transactional public void rename(Long id, String city) { trips.findById(id).orElseThrow().setCity(city); }
  @Transactional public void rivalThenFail(Long id) { rival.take(id); throw new IllegalStateException("late"); }
  @Transactional(readOnly = true) public void quiet(Long id) { trips.findById(id).orElseThrow().setCity("quiet"); }
  @Transactional public long clear(String city) { return trips.deleteByCity(city); }
  public long clearLoose(String city) { return trips.deleteByCity(city); }
  @Transactional public String recode(Long id, String code) { trips.findById(id).orElseThrow().setCode(code); return "done"; } }
@Component class Seed implements CommandLineRunner { private final Trips trips; Seed(Trips trips) { this.trips = trips; } public void run(String... args) { trips.saveAll(List.of(new Trip("A", 3, "a1"), new Trip("B", 5, "b1"), new Trip("A", 9, "a2"), new Trip("A", 1, "a3"), new Trip("C", 2, null), new Trip("C", 2, null))); } }
@RestController class Probe { private final Trips trips; private final Bookings bookings; private final Desk desk; Probe(Trips trips, Bookings bookings, Desk desk) { this.trips = trips; this.bookings = bookings; this.desk = desk; }
  @GetMapping("/trips") List<Trip> all(@RequestParam(defaultValue = "id") String by) { return trips.findAll(Sort.by(by)); }
  @GetMapping("/down") List<Integer> down() { return trips.findAll(Sort.by("city").descending().and(Sort.by("seats"))).stream().map(Trip::getSeats).toList(); }
  @GetMapping("/some") List<Trip> some() { return trips.findBySeatsGreaterThan(2, Sort.by(Sort.Direction.DESC, "seats")); }
  @GetMapping("/page") Map<String, Object> page(@RequestParam int page, @RequestParam(defaultValue = "2") int size) { Page<Trip> p = trips.findByCity("A", PageRequest.of(page, size, Sort.by("seats"))); return Map.of("n", p.getTotalElements(), "pages", p.getTotalPages(), "seats", p.getContent().stream().map(Trip::getSeats).toList(), "more", p.hasNext(), "first", p.isFirst(), "at", p.getNumber(), "here", p.getNumberOfElements(), "cities", p.map(Trip::getCity).getContent()); }
  @GetMapping("/raw") Page<Integer> raw() { return trips.findAll(PageRequest.of(0, 2, Sort.by("id"))).map(Trip::getSeats); }
  @PostMapping("/book/{id}") Booking book(@PathVariable Long id, @RequestParam String name) { return desk.book(id, name); }
  @PostMapping("/slow/{id}") int slow(@PathVariable Long id) { return desk.slow(id); }
  @PostMapping("/caught/{id}") String caught(@PathVariable Long id) { try { desk.slow(id); return "ok"; } catch (OptimisticLockingFailureException e) { return "conflict"; } }
  @PostMapping("/rename/{id}") Trip rename(@PathVariable Long id, @RequestParam(required = false) String city) { desk.rename(id, city); return trips.findById(id).orElseThrow(); }
  @PostMapping("/late/{id}") String late(@PathVariable Long id) { try { desk.rivalThenFail(id); } catch (IllegalStateException e) { return e.getMessage(); } return "?"; }
  @PostMapping("/quiet/{id}") String quiet(@PathVariable Long id) { desk.quiet(id); return "ok"; }
  @PostMapping("/loose/{id}") String loose(@PathVariable Long id) { trips.findById(id).orElseThrow().setCity("loose"); return "ok"; }
  @PostMapping("/loosefind/{id}") long looseFind(@PathVariable Long id) { trips.findById(id).orElseThrow().setCity("loose"); return trips.count(); }
  @PostMapping("/new") String add(@RequestParam String code) { try { trips.save(new Trip("N", 1, code)); return "ok"; } catch (DataIntegrityViolationException e) { return "taken"; } }
  @PostMapping("/recode/{id}") String recode(@PathVariable Long id, @RequestParam String code) { try { return desk.recode(id, code); } catch (DataIntegrityViolationException e) { return "taken"; } }
  @PostMapping("/orphan") Booking orphan() { return bookings.save(new Booking(new Trip("X", 1, "x"), "x")); }
  @PostMapping("/nobody") Booking nobody() { return bookings.save(new Booking(null, "x")); }
  @GetMapping("/for") List<Booking> of(@RequestParam Long trip) { return bookings.findByTripId(trip); }
  @GetMapping("/city") List<String> city(@RequestParam String city, @RequestParam String name) { return bookings.findByTripCityAndName(city, name).stream().map(b -> b.getTrip().getCode()).toList(); }
  @GetMapping("/count/{id}") long count(@PathVariable Long id) { return bookings.countByTrip(trips.findById(id).orElseThrow()); }
  @GetMapping("/after") int after() { return bookings.findByTravelDayAfter(LocalDate.of(2026, 3, 1)).size(); }
  @DeleteMapping("/trips/{id}") void del(@PathVariable Long id) { trips.deleteById(id); }
  @DeleteMapping("/clear") long clear(@RequestParam String city) { return desk.clear(city); }
  @DeleteMapping("/clearloose") long clearLoose(@RequestParam String city) { return desk.clearLoose(city); } }`,
    requests: [...get('/trips', '/trips?by=seats', '/trips?by=nothing', '/down', '/some', '/page?page=0', '/page?page=1', '/page?page=5', '/page?page=-1', '/page?page=0&size=0', '/raw'),
      ['POST', '/book/1?name=x'], ['POST', '/book/1?name=boom'], ['GET', '/trips'], ['POST', '/slow/2'], ['GET', '/trips'], ['POST', '/caught/2'], ['GET', '/trips'], ['POST', '/rename/2?city=Z'], ['POST', '/rename/2'], ['GET', '/trips'], ['POST', '/late/2'], ['GET', '/trips'],
      ['POST', '/quiet/3'], ['POST', '/loose/3'], ['POST', '/loosefind/3'], ['GET', '/trips'], ['POST', '/new?code=a1'], ['POST', '/new?code=n1'], ['GET', '/trips'], ['POST', '/recode/2?code=a1'], ['POST', '/recode/2?code=b2'], ['GET', '/trips'], ['POST', '/orphan'], ['POST', '/nobody'],
      ...get('/for?trip=1', '/for?trip=9', '/city?city=A&name=x', '/count/1', '/after'), ['DELETE', '/trips/1'], ['DELETE', '/trips/4'], ['DELETE', '/trips/99'], ['DELETE', '/clearloose?city=C'], ['DELETE', '/clear?city=C'], ['GET', '/trips']] },

  { name: 'logins and roles', code: `@Configuration class Security {
  @Bean PasswordEncoder encoder() { return new BCryptPasswordEncoder(); }
  @Bean SecurityFilterChain rules(HttpSecurity http) throws Exception { return http.csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults()).authorizeHttpRequests(auth -> auth.requestMatchers(HttpMethod.GET, "/open/**").permitAll().requestMatchers("/staff/*", "/boss").hasRole("STAFF").requestMatchers("/never").denyAll().anyRequest().authenticated()).build(); } }
@Service class People implements UserDetailsService { private final PasswordEncoder encoder; People(PasswordEncoder encoder) { this.encoder = encoder; }
  public UserDetails loadUserByUsername(String name) { return switch (name) { case "ada" -> User.withUsername("ada").password(encoder.encode("pw")).roles("USER").build(); case "bo" -> User.withUsername("bo").password(encoder.encode("pw2")).roles("USER", "STAFF").build(); default -> throw new UsernameNotFoundException(name); }; } }
@RestController class Probe {
  @GetMapping("/open/a") String a() { return "open"; } @GetMapping("/open") String base() { return "base"; } @GetMapping("/open/a/b") String deep() { return "deep"; } @PostMapping("/open/a") String post() { return "posted"; }
  @GetMapping("/me") String me(Principal me) { return me.getName(); } @GetMapping("/auth") List<String> auth(Authentication a) { return a.getAuthorities().stream().map(x -> x.getAuthority()).filter(x -> x.startsWith("ROLE")).sorted().toList(); }
  @GetMapping("/open/who") String who(Principal me) { return me == null ? "nobody" : me.getName(); }
  @GetMapping("/staff/x") String staff() { return "staff"; } @GetMapping("/staff/x/y") String under() { return "under"; } @GetMapping("/boss") String boss() { return "boss"; } @GetMapping("/never") String never() { return "never"; }
  @GetMapping("/open/lost") String lost() { throw new ResponseStatusException(HttpStatus.NOT_FOUND); } @GetMapping("/open/crash") String crash() { throw new IllegalStateException("x"); } @GetMapping("/lost") String lost2() { throw new ResponseStatusException(HttpStatus.NOT_FOUND); }
  @GetMapping("/open/hash") boolean hash() { PasswordEncoder e = new BCryptPasswordEncoder(); String h = e.encode("x"); return h.startsWith("$2a$10$") && h.length() == 60 && e.matches("x", h) && !e.matches("y", h) && !h.equals(e.encode("x")); } }`,
    requests: ['/open/a', '/open', '/open/a/b', '/me', '/auth', '/open/who', '/staff/x', '/staff/x/y', '/boss', '/never', '/open/lost', '/open/crash', '/lost', '/nothing', '/open/nothing', '/open/hash'].flatMap(url => [[], ['ada', 'pw'], ['bo', 'pw2'], ['ada', 'nope'], ['zed', 'pw']].map(who => ['GET', url, { headers: who.length ? { Authorization: `Basic ${btoa(who.join(':'))}` } : {} }])).concat([['POST', '/open/a'], ['POST', '/open/a', { headers: { Authorization: `Basic ${btoa('ada:pw')}` } }]]) },
  { name: 'CSRF left on', code: `@Configuration class Security { @Bean UserDetailsService people() { return new InMemoryUserDetailsManager(User.withUsername("ada").password("{noop}pw").roles("USER").build()); } @Bean SecurityFilterChain rules(HttpSecurity http) throws Exception { return http.httpBasic(Customizer.withDefaults()).authorizeHttpRequests(auth -> auth.requestMatchers("/open").permitAll().anyRequest().authenticated()).build(); } }
@RestController class Probe { @GetMapping("/open") String a() { return "open"; } @PostMapping("/open") String b() { return "posted"; } @GetMapping("/x") String x() { return "x"; } @PostMapping("/x") String y() { return "y"; } }`,
    requests: [['GET', '/open'], ['POST', '/open'], ['POST', '/x'], ...['GET', 'POST'].map(m => [m, '/x', { headers: { Authorization: `Basic ${btoa('ada:pw')}` } }]), ['POST', '/open', { headers: { Authorization: `Basic ${btoa('ada:pw')}` } }]] },

  { name: 'caching', code: `@Configuration @EnableCaching class Caching {}
record Ask(int id, String city) {}
@Service class Prices { private int calls; @Cacheable("prices") public int get(int id) { calls++; return id * 2; } @CacheEvict("prices") public void drop(int id) {} @CacheEvict(value = "prices", allEntries = true) public void clear() {} @Cacheable(value = "cities", key = "#ask.city()") public int by(Ask ask) { calls++; return ask.id(); } @CachePut(value = "prices", key = "#id") public int put(int id, int price) { return price; } public int twice(int id) { return get(id) + get(id); } public int calls() { return calls; } }
@RestController class Probe { private final Prices prices; Probe(Prices prices) { this.prices = prices; } @GetMapping("/get") int get(@RequestParam int id) { return prices.get(id); } @GetMapping("/calls") int calls() { return prices.calls(); } @GetMapping("/drop") void drop(@RequestParam int id) { prices.drop(id); } @GetMapping("/clear") void clear() { prices.clear(); } @GetMapping("/by") int by(@RequestParam int id, @RequestParam String city) { return prices.by(new Ask(id, city)); } @GetMapping("/twice") int twice() { return prices.twice(9); } @GetMapping("/put") int put() { return prices.put(1, 77); } }`,
    requests: get('/get?id=1', '/get?id=1', '/calls', '/drop?id=1', '/get?id=1', '/calls', '/get?id=2', '/clear', '/get?id=2', '/calls', '/by?id=1&city=A', '/by?id=2&city=A', '/calls', '/twice', '/calls', '/put', '/get?id=1', '/calls') },

  { name: 'collections in JSON', code: `enum Kind { SLOW, FAST } record Ask(Set<String> cities, Map<Kind, Integer> prices, ArrayList<Integer> list, int[] row, String[] words, char letter, Deque<Integer> queue, Map<Integer, List<String>> byId) {} class Bag extends ArrayList<String> { public int getWeight() { return 5; } }
record Box(Bag bag, Map<Kind, Integer> prices, Set<String> keys, Collection<Integer> values, int[][] grid, char letter, Object[] mixed, Optional<String> none, Deque<String> line, List<Integer> asList) {}
@RestController class Probe { @PostMapping("/ask") Ask ask(@RequestBody Ask ask) { return ask; } @PostMapping("/first") String first(@RequestBody Ask ask) { ask.queue().addFirst(9); ask.list().add(1); return ask.queue().peek() + " " + ask.list() + " " + ask.prices().get(Kind.FAST) + " " + ask.byId().get(7) + " " + ask.row().length + " " + ask.cities().contains("Westry"); }
  @GetMapping("/box") Box box() { Bag bag = new Bag(); bag.add("a"); bag.add("b"); Map<Kind, Integer> m = new EnumMap<>(Kind.class); m.put(Kind.FAST, 9); m.put(Kind.SLOW, 3); Map<String, Integer> h = new HashMap<>(); for (String s : List.of("Northam", "Calder", "Westry", "Ostby")) h.put(s, s.length()); return new Box(bag, m, h.keySet(), h.values(), new int[2][2], 'x', new Object[] {1, "a", null, 2.5}, Optional.empty(), new ArrayDeque<>(List.of("p", "q")), Arrays.asList(1, null)); }
  @GetMapping("/entries") Set<Map.Entry<String, Integer>> entries() { return new TreeMap<>(Map.of("b", 2, "a", 1)).entrySet(); } @PostMapping("/any") Object any(@RequestBody Map<String, Object> any) { return any.values(); } }`,
    requests: [...['/ask', '/first'].map(url => ['POST', url, { body: { cities: ['Northam', 'Calder', 'Westry', 'Ostby', 'Calder'], prices: { FAST: 9, SLOW: 3 }, list: [3, 1, 2], row: [1, 2], words: ['a', 'b'], letter: 'z', queue: [1, 2], byId: { 7: ['x'] } } }]), ['POST', '/ask', { body: { row: null, letter: 'q' } }], ['POST', '/ask', { body: { letter: 'ab' } }], ['POST', '/ask', { body: { letter: 'a', prices: { NONE: 1 } } }], ['POST', '/ask', { body: { letter: 'a', row: 5 } }], ['POST', '/any', { body: { a: [1, { b: 2 }], c: { d: 1.5 } } }], ...get('/box', '/entries')] },
  { name: 'choosing between beans', code: `interface Pay { String name(); default String hello() { return "Paid by " + name(); } }
@Service class Card implements Pay { public String name() { return "card"; } } @Primary @Service class Cash implements Pay { public String name() { return "cash"; } } @Service("points") class Loyalty implements Pay { public String name() { return "points"; } }
@Configuration class More { @Bean Pay voucher() { return () -> "voucher"; } @Bean @Order(1) CommandLineRunner first() { return args -> System.out.println("hi"); } }
@RestController class Probe { private final Pay main; private final Pay other; private final List<Pay> all; private final Map<String, Pay> byName; Probe(Pay main, @Qualifier("card") Pay other, List<Pay> all, Map<String, Pay> byName) { this.main = main; this.other = other; this.all = all; this.byName = byName; }
  @GetMapping("/main") String main() { return main.name() + other.name(); } @GetMapping("/all") List<String> all() { return all.stream().map(Pay::hello).sorted().toList(); } @GetMapping("/names") List<String> names() { return byName.keySet().stream().sorted().toList(); } @GetMapping("/by/{name}") String by(@PathVariable String name) { return byName.containsKey(name) ? byName.get(name).name() : "none"; } }`,
    requests: get('/main', '/all', '/names', '/by/points', '/by/voucher', '/by/x') },
  { name: 'a link with no @ManyToOne', fails: true, code: '@Entity class A { @Id Long id; }\n@Entity class B { @Id Long id; A a; }\ninterface Bs extends JpaRepository<B, Long> {}' },
  { name: 'own classes named like the library’s', code: `class Lock { private final String code; private int tries; Lock(String code) { this.code = code; } boolean fits(String other) { tries++; return code.equals(other); } int tries() { return tries; } static Lock of(String code) { return new Lock(code); } }
interface Clock { int now(); }
class Fixed implements Clock { private int at; Fixed(int at) { this.at = at; } public int now() { return at; } void later(int by) { at += by; } }
class Queue { private final List<String> names = new ArrayList<>(); void add(String name) { names.add(name); } String next() { return names.remove(0); } int size() { return names.size() * 10; } }
class Stack<T> { private final List<T> items = new ArrayList<>(); void push(T item) { items.add(item); } T top() { return items.get(items.size() - 1); } }
record Entry(String key, int value) {}
record Page(int number, String text) { static final int MOST = 12; }
record User(String name, Lock lock) {}
class Random { int nextInt(int most) { return most - 1; } }
interface Function { int apply(int x); }
enum Sort { FAST, SLOW; Sort other() { return this == FAST ? SLOW : FAST; } }
class Duration { final int days; Duration(int days) { this.days = days; } Duration plus(Duration other) { return new Duration(days + other.days); } }
@RestController class Probe {
  private Lock lock = new Lock("47"); private final Fixed clock = new Fixed(5); private final Map<String, Lock> locks = new TreeMap<>();
  private int read(Clock clock) { return clock.now(); }
  private boolean open(Lock lock, String code) { return lock.fits(code); }
  @GetMapping("/lock") List<Object> lock() { Lock other = Lock.of("11"); locks.put("a", other); boolean one = open(lock, "47"); lock = other; return List.of(one, open(lock, "47"), lock.tries(), locks.get("a") == lock); }
  @GetMapping("/clock") int clock() { clock.later(2); Clock c = () -> 40; return read(clock) + read(c); }
  @GetMapping("/queue") String queue() { Queue q = new Queue(); q.add("Ann"); q.add("Ben"); return q.next() + q.size(); }
  @GetMapping("/stack") int stack() { Stack<Integer> s = new Stack<>(); s.push(3); s.push(4); return s.top() + 1; }
  @GetMapping("/records") List<Object> records() { Entry e = new Entry("a", 1); Page p = new Page(Page.MOST, "x"); User u = new User("Ann", lock); return List.of(e, p, u.name(), e.equals(new Entry("a", 1)), e.toString()); }
  @GetMapping("/more") List<Object> more() { Random r = new Random(); Function f = x -> x * 2; Duration d = new Duration(2).plus(new Duration(3)); return List.of(r.nextInt(6), f.apply(4), Sort.FAST.other(), Sort.valueOf("SLOW"), d.days); }
}`,
    requests: get('/lock', '/clock', '/queue', '/stack', '/records', '/more') },

  { name: 'texts that are too long for their column', code: `
@Entity class Note { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; @Column(length = 5) String code; String text; protected Note() {} Note(String code, String text) { this.code = code; this.text = text; } void setCode(String code) { this.code = code; } }
interface Notes extends JpaRepository<Note, Long> { List<Note> findByCode(String code); }
@Service class Desk { private final Notes notes; Desk(Notes notes) { this.notes = notes; } @Transactional public void rename(String to) { notes.findAll().get(0).setCode(to); } }
${controller(`  private final Notes notes; private final Desk desk; Probe(Notes notes, Desk desk) { this.notes = notes; this.desk = desk; }
  private String tried(Runnable work) { try { work.run(); return "fine " + notes.count(); } catch (DataIntegrityViolationException e) { return "too long " + notes.count(); } }
  @GetMapping("/five") String five() { return tried(() -> notes.save(new Note("abcde", "x"))); }
  @GetMapping("/six") String six() { return tried(() -> notes.save(new Note("abcdef", "x"))); }
  @GetMapping("/most") String most() { return tried(() -> notes.save(new Note("m", "x".repeat(255)))); }
  @GetMapping("/more") String more() { return tried(() -> notes.save(new Note("n", "x".repeat(256)))); }
  @GetMapping("/rename") String rename() { return tried(() -> desk.rename("toolong")) + tried(() -> desk.rename("short")) + notes.findByCode("short").size() + notes.findByCode("toolong").size(); }
  @GetMapping("/none") String none() { return tried(() -> notes.save(new Note(null, null))); }
  @GetMapping("/crash") String crash() { notes.save(new Note("abcdef", "x")); return "never"; }`)}`,
    requests: get('/five', '/six', '/most', '/more', '/rename', '/none', '/crash') },

  { name: 'a number of its own, and a version', code: `
@Entity class Seat { @Id String name; int holder; @Version Integer version; protected Seat() {} Seat(String name, int holder) { this.name = name; this.holder = holder; } }
interface Seats extends JpaRepository<Seat, String> { }
${controller(`  private final Seats seats; Probe(Seats seats) { this.seats = seats; }
  @GetMapping("/take/{holder}") String take(@PathVariable int holder) { try { return "taken " + seats.save(new Seat("A1", holder)).version; } catch (DataIntegrityViolationException e) { return "too late " + seats.findById("A1").get().holder; } }
  @GetMapping("/change/{holder}") String change(@PathVariable int holder) { Seat s = seats.findById("A1").get(); s.holder = holder; return "changed " + seats.save(s).version + " " + seats.count(); }`)}`,
    requests: get('/take/1', '/take/2', '/change/3', '/take/4') },

  { name: 'queries written by hand', code: `${ONLY_BOOK}
interface Books extends JpaRepository<Book, Long> {
  @Query("SELECT b FROM Book b WHERE b.pages > :least AND b.read = false ORDER BY b.pages DESC, b.title")
  List<Book> unread(@Param("least") int least);
  @Query("select b from Book as b where b.author = ?1 or b.title in ?2 order by b.id")
  List<Book> some(String author, List<String> titles);
  @Query("SELECT COUNT(b) FROM Book b WHERE NOT (b.pages BETWEEN 200 AND 300) AND b.author <> 'X'") long outside();
  @Query("SELECT b FROM Book b WHERE b.author IS NULL") Optional<Book> nobody();
  @Query("SELECT b FROM Book b WHERE b.id < :before ORDER BY b.id DESC") List<Book> older(long before, Pageable page);
  @Transactional @Modifying @Query("UPDATE Book b SET b.pages = b.pages + :more WHERE b.id = :id") int grow(long id, int more);
  @Transactional @Modifying @Query("UPDATE Book b SET b.pages = b.pages * 2 - 1, b.title = 'New ' WHERE b.author = 'Ann' AND b.pages - 10 >= 100") int many();
  @Transactional @Modifying @Query("DELETE FROM Book b WHERE b.pages < :most") int thin(int most);
  @Modifying @Query("UPDATE Book b SET b.pages = 1") int bare();
  @Transactional @Query("UPDATE Book b SET b.pages = 1") int silent();
}
@Component class Shelf implements CommandLineRunner {
  private final Books books; Shelf(Books books) { this.books = books; }
  public void run(String... args) { books.save(new Book("Rails", "Ann", 200, false)); books.save(new Book("Tides", "Ben", 320, false)); books.save(new Book("Fog", "Ann", 90, true)); books.save(new Book("Salt", null, 150, false)); books.save(new Book("Bridges", "Cem", 320, false)); }
}
@Service class Desk {
  private final Books books; Desk(Books books) { this.books = books; }
  @Transactional public String stale() { Book b = books.findById(1L).orElseThrow(); books.grow(1, 5); return b.getPages() + " " + books.findById(1L).orElseThrow().getPages(); }
  @Transactional public int joined() { return books.bare(); }
}
${controller(`
  private final Books books; private final Desk desk; Probe(Books books, Desk desk) { this.books = books; this.desk = desk; }
  @GetMapping("/unread") List<Book> unread() { return books.unread(100); }
  @GetMapping("/some") List<Book> some() { return books.some("Ann", List.of("Tides", "Nope")); }
  @GetMapping("/outside") long outside() { return books.outside(); }
  @GetMapping("/nobody") Book nobody() { return books.nobody().orElseThrow(); }
  @GetMapping("/older") List<Book> older() { return books.older(5, PageRequest.of(0, 2)); }
  @GetMapping("/grow") String grow() { return books.grow(1, 7) + " " + books.grow(99, 7) + " " + books.findById(1L).orElseThrow().getPages(); }
  @GetMapping("/stale") String stale() { return desk.stale(); }
  @GetMapping("/many") int many() { return books.many(); }
  @GetMapping("/thin") int thin() { return books.thin(100); }
  @GetMapping("/bare") int bare() { return books.bare(); }
  @GetMapping("/silent") int silent() { return books.silent(); }
  @GetMapping("/joined") int joined() { return desk.joined(); }
  @GetMapping("/all") List<Book> all() { return books.findAll(Sort.by("id")); }`)}`,
    requests: get('/unread', '/some', '/outside', '/nobody', '/older', '/grow', '/all', '/stale', '/many', '/all', '/thin', '/bare', '/silent', '/joined', '/all') },
  { name: 'queries without a short name', code: `${ONLY_BOOK}
interface Books extends JpaRepository<Book, Long> {
  @Transactional @Modifying @Query("UPDATE Book SET pages = pages + 1 WHERE id = :id") int grow(long id);
  @Transactional @Modifying @Query("update Book set author = ?2 where title = ?1") int by(String title, String author);
  @Transactional @Modifying @Query("DELETE Book WHERE pages < 100") int thin();
  @Query("FROM Book WHERE pages > 100 ORDER BY title") List<Book> thick();
  @Query("SELECT b FROM Book b WHERE author = 'Ann' AND b.pages > 0") List<Book> mixed();
}
@Component class Shelf implements CommandLineRunner {
  private final Books books; Shelf(Books books) { this.books = books; }
  public void run(String... args) { books.save(new Book("Rails", "Ann", 200, false)); books.save(new Book("Tides", "Ben", 320, false)); books.save(new Book("Fog", "Ann", 90, true)); }
}
${controller(`
  private final Books books; Probe(Books books) { this.books = books; }
  @GetMapping("/grow") int grow() { return books.grow(1); }
  @GetMapping("/by") int by() { return books.by("Fog", "Cem"); }
  @GetMapping("/thick") List<Book> thick() { return books.thick(); }
  @GetMapping("/mixed") List<Book> mixed() { return books.mixed(); }
  @GetMapping("/thin") int thin() { return books.thin(); }
  @GetMapping("/all") List<Book> all() { return books.findAll(Sort.by("id")); }`)}`,
    requests: get('/grow', '/by', '/thick', '/mixed', '/thin', '/all') },
  { name: 'a query about a class that is not there', fails: true, code: `${ONLY_BOOK}
interface Books extends JpaRepository<Book, Long> { @Query("SELECT b FROM Books b") List<Book> all(); }` },
  { name: 'fields with an older name', code: `record Bill(long number, @JsonAlias({"total", "sum"}) int cents, @JsonAlias("tisch") String table, Integer tip) { Bill { if (tip == null) tip = 0; } }
class Tab { private String name; @JsonAlias("total") private int cents; public String getName() { return name; } public void setName(String name) { this.name = name; } public int getCents() { return cents; } public void setCents(int cents) { this.cents = cents; } }
${controller(`
  @PostMapping("/bill") Bill bill(@RequestBody Bill bill) { return bill; }
  @PostMapping("/tab") Tab tab(@RequestBody Tab tab) { return tab; }`)}`,
    requests: [...[{ number: 1, cents: 5 }, { number: 1, total: 6, tisch: '4' }, { number: 1, sum: 7, table: '5', tip: 2 }, { number: 1, other: 8 }].map(b => ['POST', '/bill', b]), ...[{ name: 'a', total: 6 }, { name: 'b', cents: 7 }, { name: 'c' }].map(b => ['POST', '/tab', b])] },
  { name: 'a query that names a record without its package', fails: true, code: `${ONLY_BOOK}
record Pages(String author, long pages) {}
interface BookRepository extends JpaRepository<Book, Long> { @Query("SELECT NEW Pages(b.author, SUM(b.pages)) FROM Book b GROUP BY b.author") List<Pages> pages(); }` },
  { name: 'a query about a field that is not there', fails: true, code: `${ONLY_BOOK}
interface Books extends JpaRepository<Book, Long> { @Query("SELECT b FROM Book b WHERE b.size > 3") List<Book> big(); }` },
  { name: 'a transaction that somebody spoilt', code: `@Entity class Code { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id; @Column(unique = true, nullable = false) private String name; protected Code() {} Code(String name) { this.name = name; } public Long getId() { return id; } public String getName() { return name; } }
interface Codes extends JpaRepository<Code, Long> { Optional<Code> findByName(String name); }
@Service class Maker {
  private final Codes codes; Maker(Codes codes) { this.codes = codes; }
  public Code twice(String a, String b) { try { return codes.save(new Code(a)); } catch (DataIntegrityViolationException e) { return codes.save(new Code(b)); } }
  @Transactional public Code together(String a, String b) { try { return codes.save(new Code(a)); } catch (DataIntegrityViolationException e) { return null; } }
}
${controller(`
  private final Maker maker; private final Codes codes; Probe(Maker maker, Codes codes) { this.maker = maker; this.codes = codes; }
  @GetMapping("/twice") Code twice() { return maker.twice("a", "b"); }
  @GetMapping("/together") String together(@RequestParam String a) { try { Code c = maker.together(a, "z"); return "fine " + (c == null); } catch (UnexpectedRollbackException e) { return "spoilt"; } }
  @GetMapping("/names") List<String> names() { return codes.findAll(Sort.by("name")).stream().map(Code::getName).toList(); }`)}`,
    requests: get('/twice', '/twice', '/together?a=a', '/together?a=c', '/names') },
  { name: 'addresses and ways to somewhere else', code: `${controller(`
  @GetMapping("/parts") String parts(@RequestParam String of) { try { URI u = URI.create(of); return u.getScheme() + "|" + u.getHost() + "|" + u.getPort() + "|" + u.getPath() + "|" + u.getQuery() + "|" + u.getFragment() + "|" + u.isAbsolute() + "|" + u; } catch (IllegalArgumentException e) { return "refused"; } }
  @GetMapping("/found") ResponseEntity<Void> found() { return ResponseEntity.status(HttpStatus.FOUND).location(URI.create("https://example.com/a?b=c")).build(); }
  @GetMapping("/moved") ResponseEntity<String> moved() { return ResponseEntity.status(301).header("Location", "/found").body("over there"); }
  @GetMapping("/gone") ResponseEntity<Map<String, String>> gone() { return ResponseEntity.status(HttpStatus.GONE).body(Map.of("error", "gone")); }
  @PostMapping("/made") ResponseEntity<Map<String, String>> made() { return ResponseEntity.created(URI.create("/made/1")).body(Map.of("a", "b")); }
  @GetMapping("/empty") String empty(@RequestParam String a, @RequestParam(required = false) String b, @RequestParam(defaultValue = "x") String c, @RequestParam Optional<String> d, @RequestParam Optional<Integer> e) { return a + "|" + b + "|" + c + "|" + d + "|" + e; }
  @GetMapping("/number") String number(@RequestParam Integer n) { return "n" + n; }
  @GetMapping("/names") String names() { return HttpStatus.FOUND.value() + HttpStatus.SEE_OTHER.getReasonPhrase() + HttpStatus.MOVED_PERMANENTLY + HttpStatus.valueOf(308); }`)}`,
    requests: [...get('/gone', '/names', '/empty?a=&b=&c=&d=&e=', '/empty?a=1', '/empty', '/number?n=', '/number'), ['POST', '/made'], ...['https://example.com', 'https://example.com:8443/a/b?c=d&e=f#g', 'http://a_b.com/', 'http://', 'http:', 'https:///x', 'example.com', 'example.com/x', 'mailto:ann@example.com', 'javascript:alert(1)', 'not a link', '', ':x', '1a:b', 'http://exa mple.com', 'http://1.2.3.4/x', 'http://[::1]:80/', 'http://user@host.org/', 'http://example.com:abc/', 'http://example.com/{id}', 'http://example.com/50%', 'http://example.com/a%20b', '//host/x', '/only/a/path?x', 'http://-a.com', 'http://a.b-', 'ftp://files.example.com', 'HTTPS://EXAMPLE.com', 'http://example.com/ü', 'http://ü.example/', 'http://example.123', 'http://localhost', 'a:b:c'].map(u => ['GET', `/parts?of=${encodeURIComponent(u)}`])] },
  { name: 'paths that only fit some words', code: `${controller(`
  @GetMapping("/{code:[0-9A-Za-z-]+}") String code(@PathVariable String code) { return "code " + code; }
  @GetMapping("/links") String links() { return "links"; }
  @GetMapping("/links/{id:[0-9]{1,3}}") String number(@PathVariable("id") int n) { return "number " + n; }
  @GetMapping("/links/{name}") String name(@PathVariable String name) { return "name " + name; }
  @GetMapping("/day/{day:(?:mon|tues)day}/{hour:(1|2)[0-9]}") String day(@PathVariable String day, @PathVariable int hour) { return day + hour; }`)}`,
    requests: get('/links', '/abc-1', '/some.html', '/links/12', '/links/1234', '/links/ann', '/day/monday/15', '/day/sunday/15', '/day/tuesday/9') },
]
