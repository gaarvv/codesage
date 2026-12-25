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

export const PROBES = [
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
  { name: 'two candidates', fails: true, code: 'interface I {}\n@Service class A implements I {}\n@Service class B implements I {}\n@Service class C { C(I i) {} }' },
  { name: 'a query on a field that isn’t there', fails: true, code: `${BOOK}\ninterface BookRepository extends JpaRepository<Book, Long> { List<Book> findByWriter(String w); }` },
  { name: 'the same route twice', fails: true, code: '@RestController class A { @GetMapping("/x") String a() { return ""; } @GetMapping("/x") String b() { return ""; } }' },
]
