// Programs about what Hibernate asks the database, and when. With `sql`, each request must
// lead to the same statements, word for word. Elsewhere only their number is compared.

const get = (...urls) => urls.map(u => ['GET', u])
const HARBOUR = `enum Kind { EXPRESS, SLOW }
@Entity class Company { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; String name; @Column(unique = true) String code;
  protected Company() {} Company(String name, String code) { this.name = name; this.code = code; } public Long getId() { return id; } public String getName() { return name; } }
@Entity @Table(name = "trips") class Trip {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
  @Column(nullable = false) String destination; LocalTime departsAt; boolean open; @Enumerated(EnumType.STRING) Kind kind; int delayMin;
  @ManyToOne(fetch = FetchType.LAZY) Company company;
  @OneToMany(mappedBy = "trip", cascade = CascadeType.ALL, orphanRemoval = true) List<Booking> bookings = new ArrayList<>();
  protected Trip() {} Trip(String destination, LocalTime at, boolean open, Kind kind, int delay, Company company) { this.destination = destination; this.departsAt = at; this.open = open; this.kind = kind; this.delayMin = delay; this.company = company; }
  public Long getId() { return id; } public String getDestination() { return destination; } public Company getCompany() { return company; } public List<Booking> getBookings() { return bookings; } public int getDelayMin() { return delayMin; } void setDelayMin(int d) { delayMin = d; } void setDestination(String d) { destination = d; } void setCompany(Company c) { company = c; }
  Booking book(String who, int seats) { Booking b = new Booking(this, who, seats); bookings.add(b); return b; }
}
@Entity class Booking { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; @ManyToOne(optional = false) @JoinColumn(name = "trip_id") Trip trip; String who; int seats;
  protected Booking() {} Booking(Trip trip, String who, int seats) { this.trip = trip; this.who = who; this.seats = seats; } public Long getId() { return id; } public Trip getTrip() { return trip; } public String getWho() { return who; } public int getSeats() { return seats; } void setSeats(int s) { seats = s; } }
`
const FULL = `@Component class Fill implements CommandLineRunner { private final Trips trips; private final Companies companies; Fill(Trips trips, Companies companies) { this.trips = trips; this.companies = companies; }
  public void run(String... args) {
    Company a = companies.save(new Company("Anker", "A")); Company b = companies.save(new Company("Boje", "B"));
    Trip t = new Trip("Calder", LocalTime.of(7, 30), true, Kind.EXPRESS, 0, a); t.book("Ada", 2); t.book("Ben", 1); trips.save(t);
    Trip u = new Trip("Brill", LocalTime.of(9, 0), true, Kind.SLOW, 12, b); u.book("Ada", 1); u.book("Cem", 4); trips.save(u);
    trips.save(new Trip("Calder", LocalTime.of(12, 15), false, Kind.SLOW, 5, a)); trips.save(new Trip("Dorn", null, true, null, 40, null));
  } }
`
const web = (fields, body) => `@RestController class Probe {
  ${fields.map(([type, name]) => `private final ${type} ${name};`).join(' ')} Probe(${fields.map(f => f.join(' ')).join(', ')}) { ${fields.map(([, name]) => `this.${name} = ${name};`).join(' ')} }
${body}
}`

const SEATS = `@Entity class Seat { @Id Long id; String owner; int cents; @Version int version;
  protected Seat() {} Seat(Long id, String owner) { this.id = id; this.owner = owner; }
  public Long getId() { return id; } public String getOwner() { return owner; } public void setOwner(String o) { owner = o; } }
@Entity class Label { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; @Column(unique = true) String text; @ManyToOne(fetch = FetchType.LAZY) Seat seat; protected Label() {} Label(String text, Seat seat) { this.text = text; this.seat = seat; } public String getText() { return text; } }
`

export const DATA = [
  { name: 'data: what a request asks', sql: true, code: `${HARBOUR}
record Line(String who, int seats) {}
record Stop(String destination, long bookings) {}
interface Companies extends JpaRepository<Company, Long> { Optional<Company> findByCode(String code); }
interface Trips extends JpaRepository<Trip, Long> {
  List<Trip> findByOpenTrueAndKind(Kind kind);
  List<Trip> findByDestinationIgnoreCaseOrDelayMinGreaterThan(String d, int m);
  List<Trip> findByDestinationContainingOrderByDelayMinDescId(String part);
  List<Trip> findByDepartsAtBetween(LocalTime a, LocalTime b);
  List<Trip> findByKindIn(List<Kind> kinds);
  List<Trip> findByKindNot(Kind kind);
  List<Trip> findByCompany(Company company);
  List<Trip> findByCompanyId(Long id);
  List<Trip> findByCompanyName(String name);
  List<Trip> findByCompanyIsNullOrOpenFalse();
  Optional<Trip> findFirstByOrderByDelayMinDesc();
  List<Trip> findTop2ByOpenTrueOrderByDestination();
  long countByOpenTrue();
  boolean existsByDestination(String d);
  Page<Trip> findByOpenTrue(Pageable page);
  Slice<Trip> findByDelayMinGreaterThanEqual(int m, Pageable page);
  @EntityGraph(attributePaths = "company") List<Trip> findByDelayMinLessThan(int m);
  @EntityGraph(attributePaths = "bookings") List<Trip> findByOpen(boolean open);
  @Query("SELECT t FROM Trip t JOIN FETCH t.company") List<Trip> withCompany();
  @Query("SELECT t FROM Trip t LEFT JOIN FETCH t.company WHERE t.delayMin >= :min ORDER BY t.destination, t.id") List<Trip> late(int min);
  @Query("SELECT t FROM Trip t LEFT JOIN FETCH t.bookings") List<Trip> withBookings();
  @Query("SELECT t FROM Trip t JOIN FETCH t.bookings b WHERE b.who = :who") List<Trip> bookedBy(String who);
  @Query("SELECT t FROM Trip t JOIN t.bookings b WHERE b.who = :who") List<Trip> alsoBookedBy(String who);
  @Query("SELECT DISTINCT t.destination FROM Trip t ORDER BY t.destination") List<String> places();
  @Query("SELECT t.destination, count(b) FROM Trip t LEFT JOIN t.bookings b GROUP BY t.destination ORDER BY t.destination") List<Stop> stops();
  @Query("SELECT max(t.delayMin) FROM Trip t WHERE t.open = true") Integer worst();
  @Query("SELECT count(t) FROM Trip t WHERE t.destination LIKE 'C%'") long withC();
  @Query("SELECT t FROM Trip t WHERE t.company.code = ?1 AND NOT (t.delayMin = 0 OR t.delayMin > 30)") List<Trip> of(String code);
  @Query("SELECT t FROM Trip t WHERE t.departsAt IS NOT NULL AND t.delayMin * 2 + 1 BETWEEN 5 AND 30 AND t.id IN (1, 2, 3)") List<Trip> odd();
}
interface Bookings extends JpaRepository<Booking, Long> { List<Line> findByWhoOrderBySeats(String who); List<Booking> findByTrip(Trip trip); List<Booking> findByTripDestination(String d); List<Booking> findByTripCompanyName(String n); int countByTripId(Long id);
  @Query("SELECT b.who, b.seats FROM Booking b WHERE b.trip.destination = :d ORDER BY b.id") List<Line> lines(String d);
  @Query("SELECT b.who, sum(b.seats) FROM Booking b GROUP BY b.who ORDER BY sum(b.seats) DESC, b.who") List<Object[]> totals();
  @Query("SELECT b.who, count(b) FROM Booking b GROUP BY b.who HAVING sum(b.seats) > :seats AND count(b) < 9 ORDER BY b.who") List<Object[]> big(long seats);
  @Query("SELECT b.trip.destination, avg(b.seats) FROM Booking b WHERE b.seats > 0 GROUP BY b.trip.destination HAVING avg(b.seats) >= 2 OR b.trip.destination = 'Dorn' ORDER BY avg(b.seats) DESC, b.trip.destination") List<Object[]> average(); }
${FULL}
${web([['Trips', 'trips'], ['Bookings', 'bookings'], ['Companies', 'companies']], `
  private List<Object> ids(List<Trip> all) { return all.stream().map(t -> (Object) t.getId()).toList(); }
  @GetMapping("/a/{what}") Object a(@PathVariable String what) {
    return switch (what) {
      case "all" -> ids(trips.findAll());
      case "sorted" -> ids(trips.findAll(Sort.by("destination").descending().and(Sort.by("id"))));
      case "one" -> trips.findById(1L).get().getDestination();
      case "none" -> trips.findById(99L).isPresent() + "" + trips.findById(99L).isPresent();
      case "twice" -> trips.findById(1L).get() == trips.findById(1L).get();
      case "some" -> ids(trips.findAllById(List.of(3L, 1L, 77L)));
      case "nothing" -> trips.findAllById(List.of()).size();
      case "count" -> trips.count();
      case "exists" -> trips.existsById(2L) + "" + trips.existsById(55L);
      case "kind" -> ids(trips.findByOpenTrueAndKind(Kind.EXPRESS));
      case "ignore" -> ids(trips.findByDestinationIgnoreCaseOrDelayMinGreaterThan("bRILL", 30));
      case "part" -> ids(trips.findByDestinationContainingOrderByDelayMinDescId("r"));
      case "between" -> ids(trips.findByDepartsAtBetween(LocalTime.of(8, 0), LocalTime.of(12, 15)));
      case "in" -> ids(trips.findByKindIn(List.of(Kind.SLOW, Kind.EXPRESS)));
      case "not" -> ids(trips.findByKindNot(Kind.SLOW));
      case "ofcompany" -> ids(trips.findByCompany(companies.getReferenceById(1L)));
      case "ofid" -> ids(trips.findByCompanyId(1L));
      case "ofname" -> ids(trips.findByCompanyName("Boje"));
      case "ofnobody" -> ids(trips.findByCompany(null));
      case "null" -> ids(trips.findByCompanyIsNullOrOpenFalse());
      case "first" -> trips.findFirstByOrderByDelayMinDesc().get().getId();
      case "top" -> ids(trips.findTop2ByOpenTrueOrderByDestination());
      case "howmany" -> trips.countByOpenTrue();
      case "isthere" -> trips.existsByDestination("Dorn") + "" + trips.existsByDestination("Mars");
      case "code" -> companies.findByCode("B").get().getName();
      case "reference" -> companies.getReferenceById(2L).getId();
      case "reference2" -> companies.getReferenceById(2L).getName();
      default -> "?";
    };
  }
  @GetMapping("/page/{n}/{size}") Object page(@PathVariable int n, @PathVariable int size) { Page<Trip> p = trips.findByOpenTrue(PageRequest.of(n, size, Sort.by("id"))); return p.getTotalElements() + "/" + p.getTotalPages() + "/" + ids(p.getContent()); }
  @GetMapping("/every/{n}/{size}") Object every(@PathVariable int n, @PathVariable int size) { return trips.findAll(PageRequest.of(n, size, Sort.by("destination").descending().and(Sort.by("id")))).map(Trip::getId); }
  @GetMapping("/slice/{n}/{size}") Object slice(@PathVariable int n, @PathVariable int size) { return trips.findByDelayMinGreaterThanEqual(1, PageRequest.of(n, size, Sort.by("id"))).map(Trip::getDestination); }
  @GetMapping("/lazy") Object lazy() { return trips.findAll().stream().map(t -> t.getCompany() == null ? "-" : t.getCompany().getName()).toList(); }
  @GetMapping("/lazyid") Object lazyid() { return trips.findAll().stream().map(t -> t.getCompany() == null ? 0L : t.getCompany().getId()).toList(); }
  @GetMapping("/lists") Object lists() { return trips.findAll().stream().map(t -> t.getBookings().size()).toList(); }
  @GetMapping("/eager") Object eager() { return bookings.findAll().stream().map(b -> b.getTrip().getDestination()).toList(); }
  @GetMapping("/eagerone") Object eagerone() { return bookings.findById(2L).get().getTrip().getDestination(); }
  @GetMapping("/graph") Object graph() { return trips.findByDelayMinLessThan(20).stream().map(t -> t.getCompany() == null ? "-" : t.getCompany().getName()).toList(); }
  @GetMapping("/graphlist") Object graphlist() { return trips.findByOpen(true).stream().map(t -> t.getBookings().stream().map(Booking::getWho).toList()).toList(); }
  @GetMapping("/fetch/{what}") Object fetch(@PathVariable String what) {
    return switch (what) {
      case "company" -> trips.withCompany().stream().map(t -> t.getCompany().getName()).toList();
      case "late" -> trips.late(5).stream().map(t -> t.getId() + (t.getCompany() == null ? "-" : t.getCompany().getName())).toList();
      case "bookings" -> trips.withBookings().stream().map(t -> t.getId() + ":" + t.getBookings().size()).toList();
      case "by" -> trips.bookedBy("Ada").stream().map(t -> t.getId() + ":" + t.getBookings().size()).toList();
      case "also" -> trips.alsoBookedBy("Ada").stream().map(t -> t.getId() + ":" + t.getBookings().size()).toList();
      default -> "?";
    };
  }
  @GetMapping("/v/{what}") Object v(@PathVariable String what) {
    return switch (what) {
      case "places" -> trips.places();
      case "stops" -> trips.stops();
      case "worst" -> trips.worst();
      case "c" -> trips.withC();
      case "of" -> ids(trips.of("A"));
      case "odd" -> ids(trips.odd());
      case "line" -> bookings.findByWhoOrderBySeats("Ada");
      case "lines" -> bookings.lines("Brill");
      case "totals" -> bookings.totals();
      case "big" -> bookings.big(2);
      case "average" -> bookings.average();
      case "trip" -> bookings.findByTrip(trips.getReferenceById(1L)).size();
      case "dest" -> bookings.findByTripDestination("Calder").size();
      case "deep" -> bookings.findByTripCompanyName("Boje").size();
      case "ofid" -> bookings.countByTripId(2L);
      default -> "?";
    };
  }`)}`,
    requests: get(...'all sorted one none twice some nothing count exists kind ignore part between in not ofcompany ofid ofname ofnobody null first top howmany isthere code reference reference2'.split(' ').map(w => `/a/${w}`),
      '/page/0/2', '/page/1/2', '/page/0/9', '/page/7/2', '/every/0/3', '/every/1/3', '/slice/0/2', '/slice/1/2', '/slice/9/2', '/lazy', '/lazyid', '/lists', '/eager', '/eagerone', '/graph', '/graphlist',
      ...'company late bookings by also'.split(' ').map(w => `/fetch/${w}`), ...'places stops worst c of odd line lines totals trip dest deep ofid'.split(' ').map(w => `/v/${w}`)) },

  { name: 'data: what a transaction writes', sql: true, code: `${HARBOUR}
interface Companies extends JpaRepository<Company, Long> { @Modifying @Query("UPDATE Company c SET c.name = :name WHERE c.code = :code") int rename(String code, String name); }
interface Trips extends JpaRepository<Trip, Long> { List<Trip> findByDestination(String d); }
interface Bookings extends JpaRepository<Booking, Long> { List<Booking> findByWho(String who); void deleteByWho(String who); }
${FULL}
@Service class Office {
  private final Trips trips; private final Bookings bookings; private final Companies companies; Office(Trips trips, Bookings bookings, Companies companies) { this.trips = trips; this.bookings = bookings; this.companies = companies; }
  @Transactional public Object change() { Trip t = trips.findById(1L).get(); t.setDelayMin(33); t.setDestination("Calder"); return t.getDelayMin(); }
  @Transactional public Object same() { Trip t = trips.findById(1L).get(); t.setDelayMin(33); trips.save(t); return "same"; }
  @Transactional(readOnly = true) public Object reading() { Trip t = trips.findById(1L).get(); t.setDelayMin(99); return t.getDelayMin(); }
  @Transactional public Object book() { Trip t = trips.findById(3L).get(); t.book("Dan", 2); t.book("Eva", 3); return "booked"; }
  @Transactional public Object count() { Trip t = trips.findById(3L).get(); t.book("Fay", 1); return t.getBookings().size(); }
  @Transactional public Object unbook() { Trip t = trips.findById(1L).get(); t.getBookings().remove(0); return t.getBookings().size(); }
  @Transactional public Object change2() { Trip t = trips.findById(2L).get(); t.setDelayMin(1); t.getBookings().get(0).setSeats(9); return "two"; }
  @Transactional public Object look() { Trip t = trips.findById(2L).get(); t.setDelayMin(2); long a = companies.count(); long b = trips.count(); t.setDelayMin(3); int c = trips.findByDestination("Brill").size(); int d = bookings.findByWho("Ada").size(); return a + "," + b + "," + c + "," + d; }
  @Transactional public Object rename() { Company c = companies.findById(1L).get(); int n = companies.rename("A", "Anton"); return n + c.getName(); }
  @Transactional public Object link() { Trip t = trips.findById(4L).get(); t.setCompany(companies.getReferenceById(2L)); return "linked"; }
  @Transactional public Object flush() { Trip t = trips.save(new Trip("Elm", null, true, Kind.SLOW, 0, null)); t.setDelayMin(4); trips.flush(); t.setDelayMin(5); return t.getId(); }
  @Transactional public Object drop() { trips.deleteById(3L); return trips.findById(3L).isPresent(); }
  @Transactional public Object dropWho() { bookings.deleteByWho("Ada"); return "gone"; }
  @Transactional public Object both() { Trip t = trips.findById(2L).get(); companies.save(new Company("Cora", "C")); t.setDelayMin(17); bookings.deleteAll(bookings.findByWho("Cem")); return "both"; }
  @Transactional public Object undone() { Trip t = trips.findById(2L).get(); t.setDelayMin(500); trips.flush(); throw new IllegalStateException("no"); }
}
${web([['Office', 'office'], ['Trips', 'trips'], ['Bookings', 'bookings'], ['Companies', 'companies']], `
  @ExceptionHandler(IllegalStateException.class) @ResponseStatus(HttpStatus.CONFLICT) Map<String, String> no(IllegalStateException e) { return Map.of("no", e.getMessage()); }
  @GetMapping("/t/{what}") Object t(@PathVariable String what) {
    return switch (what) {
      case "change" -> office.change(); case "same" -> office.same(); case "reading" -> office.reading(); case "book" -> office.book(); case "count" -> office.count(); case "unbook" -> office.unbook(); case "change2" -> office.change2();
      case "look" -> office.look(); case "rename" -> office.rename(); case "link" -> office.link(); case "flush" -> office.flush(); case "drop" -> office.drop(); case "dropWho" -> office.dropWho(); case "both" -> office.both(); case "undone" -> office.undone();
      default -> "?"; };
  }
  @GetMapping("/o/{what}") Object o(@PathVariable String what) {
    switch (what) {
      case "change": { Trip t = trips.findById(2L).get(); t.setDelayMin(77); return trips.findById(2L).get().getDelayMin() + "," + trips.findAll().size(); }
      case "save": { Trip t = trips.findById(2L).get(); t.setDelayMin(78); trips.save(t); return t.getDelayMin(); }
      case "savetwice": { Trip t = trips.save(new Trip("Fen", null, false, null, 0, null)); t.setDelayMin(6); trips.save(t); return t.getId(); }
      case "delete": { trips.delete(trips.findById(1L).get()); return trips.count(); }
      case "deletenone": { trips.deleteById(888L); return trips.count(); }
      case "twin": { try { companies.save(new Company("Again", "B")); return "saved"; } catch (DataIntegrityViolationException e) { return "refused"; } }
      case "empty": { try { trips.save(new Trip(null, null, false, null, 0, null)); return "saved"; } catch (DataIntegrityViolationException e) { return "refused"; } }
      case "used": { try { companies.deleteById(2L); return "deleted"; } catch (DataIntegrityViolationException e) { return "refused"; } }
      case "deleteAll": { bookings.deleteAll(); return bookings.count(); }
      case "batch": { bookings.deleteAllInBatch(); return bookings.count(); }
      default: return "?"; }
  }
  @GetMapping("/now") Object now() { return trips.findAll(Sort.by("id")).stream().map(t -> t.getId() + t.getDestination() + t.getDelayMin() + (t.getCompany() == null ? "" : t.getCompany().getName()) + t.getBookings().stream().map(b -> b.getWho() + b.getSeats()).toList()).toList(); }`)}`,
    requests: get(...'change same reading book count unbook change2 look rename link flush'.split(' ').flatMap(w => [`/t/${w}`, '/now']), ...'change save savetwice twin empty used'.split(' ').flatMap(w => [`/o/${w}`, '/now']), ...'both undone dropWho drop'.split(' ').flatMap(w => [`/t/${w}`, '/now']), '/o/deletenone', '/o/deleteAll', '/o/delete', '/o/batch', '/now') },

  { name: 'data: objects with an id of their own', sql: true, code: `@Entity class Leaf { @Id String hash; String message; @ManyToOne(fetch = FetchType.LAZY) Leaf parent; protected Leaf() {} Leaf(String hash, String message, Leaf parent) { this.hash = hash; this.message = message; this.parent = parent; } public String getHash() { return hash; } public String getMessage() { return message; } public Leaf getParent() { return parent; } void setMessage(String m) { message = m; } }
@Entity class Tag { @Id @Column(length = 12) String name; @ManyToOne(optional = false) Leaf leaf; protected Tag() {} Tag(String name, Leaf leaf) { this.name = name; this.leaf = leaf; } public String getName() { return name; } public Leaf getLeaf() { return leaf; } void setLeaf(Leaf l) { leaf = l; } }
@Entity class Numbered { @Id @GeneratedValue Long id; String name; @Version int version; protected Numbered() {} Numbered(String name) { this.name = name; } public Long getId() { return id; } public String getName() { return name; } public int getVersion() { return version; } void setName(String n) { name = n; } }
@Entity class Keyed { @Id @GeneratedValue UUID id; String name; protected Keyed() {} Keyed(String name) { this.name = name; } public UUID getId() { return id; } public String getName() { return name; } }
interface Leaves extends JpaRepository<Leaf, String> { List<Leaf> findByHashStartingWith(String start); List<Leaf> findByParent(Leaf parent); List<Leaf> findByMessageNot(String m); @Query("SELECT l FROM Leaf l LEFT JOIN FETCH l.parent ORDER BY l.hash") List<Leaf> pairs(); }
interface Tags extends JpaRepository<Tag, String> { Optional<Tag> findByLeafHash(String hash); }
interface Numbers extends JpaRepository<Numbered, Long> {}
interface Keys extends JpaRepository<Keyed, UUID> {}
@Service class Tree { private final Leaves leaves; private final Tags tags; private final Numbers numbers; private final Keys keys; Tree(Leaves leaves, Tags tags, Numbers numbers, Keys keys) { this.leaves = leaves; this.tags = tags; this.numbers = numbers; this.keys = keys; }
  @Transactional public String fill() { Leaf a = leaves.save(new Leaf("a", "one", null)); Leaf b = leaves.save(new Leaf("b", "two", a)); leaves.save(new Leaf("c", "three", b)); tags.save(new Tag("main", b)); return "ok"; }
  @Transactional public String move() { Tag t = tags.findById("main").get(); t.setLeaf(leaves.getReferenceById("c")); return t.getLeaf().getHash(); }
  @Transactional public String copy() { Leaf mine = new Leaf("d", "four", null); Leaf kept = leaves.save(mine); mine.setMessage("lost"); return (mine == kept) + kept.getMessage(); }
  @Transactional public String again() { Leaf kept = leaves.save(new Leaf("d", "five", leaves.getReferenceById("a"))); return kept.getMessage(); }
  @Transactional public String nobody() { Leaf l = leaves.getReferenceById("zz"); return l.getHash(); }
  @Transactional public String nobody2() { try { return leaves.getReferenceById("zz").getMessage(); } catch (EntityNotFoundException e) { return "not there"; } }
  @Transactional public String to() { leaves.save(new Leaf("e", "six", leaves.getReferenceById("zz"))); return "linked"; }
  @Transactional public List<Long> numbers() { List<Long> ids = new ArrayList<>(); for (String n : List.of("x", "y", "z")) ids.add(numbers.save(new Numbered(n)).getId()); return ids; }
  @Transactional public String renamed() { Numbered n = numbers.findById(2L).get(); n.setName("why"); numbers.flush(); return n.getName() + n.getVersion(); }
  @Transactional public String keyed() { Keyed k = keys.save(new Keyed("key")); return k.getId().toString().length() + k.getName(); }
  @Transactional public String wipe() { leaves.deleteAll(); return "wiped"; }
}
${web([['Tree', 'tree'], ['Leaves', 'leaves'], ['Tags', 'tags'], ['Numbers', 'numbers']], `
  @ExceptionHandler(DataIntegrityViolationException.class) @ResponseStatus(HttpStatus.CONFLICT) String no(DataIntegrityViolationException e) { return "refused"; }
  @GetMapping("/{what}") Object it(@PathVariable String what) {
    return switch (what) {
      case "fill" -> tree.fill(); case "move" -> tree.move(); case "copy" -> tree.copy(); case "again" -> tree.again(); case "nobody" -> tree.nobody(); case "nobody2" -> tree.nobody2(); case "to" -> tree.to(); case "numbers" -> tree.numbers(); case "renamed" -> tree.renamed(); case "keyed" -> tree.keyed(); case "wipe" -> tree.wipe();
      case "pairs" -> leaves.pairs().stream().map(l -> l.getHash() + (l.getParent() == null ? "" : l.getParent().getMessage())).toList();
      case "starting" -> leaves.findByHashStartingWith("b").size() + leaves.findByMessageNot("one").size() + leaves.findByMessageNot(null).size();
      case "children" -> leaves.findByParent(leaves.getReferenceById("a")).stream().map(Leaf::getHash).toList();
      case "chain" -> { Leaf l = leaves.findById("c").get(); String s = ""; while (l != null) { s += l.getMessage() + " "; l = l.getParent(); } yield s; }
      case "tag" -> tags.findById("main").get().getLeaf().getMessage();
      case "tagof" -> tags.findByLeafHash("b").isPresent();
      case "refs" -> { Leaf r = leaves.getReferenceById("b"); Leaf f = leaves.findById("b").get(); yield (r == f) + r.getMessage(); }
      case "json" -> leaves.findById("c").get();
      case "same" -> { try { leaves.save(new Leaf("a", "other", null)); yield leaves.findById("a").get().getMessage(); } catch (RuntimeException e) { yield "refused"; } }
      case "nothing" -> { try { tags.save(new Tag("empty", null)); yield "saved"; } catch (DataIntegrityViolationException e) { yield "refused"; } }
      case "long" -> { try { tags.save(new Tag("a name that is too long", leaves.getReferenceById("a"))); yield "saved"; } catch (DataIntegrityViolationException e) { yield "refused"; } }
      case "used" -> { try { leaves.deleteById("b"); yield "deleted"; } catch (DataIntegrityViolationException e) { yield "refused"; } }
      case "untag" -> { tags.deleteAll(); yield tags.count(); }
      case "all" -> leaves.findAll(Sort.by("hash")).stream().map(l -> l.getHash() + l.getMessage()).toList();
      default -> "?";
    };
  }`)}`,
    requests: get(...'/fill /all /pairs /starting /children /chain /tag /tagof /refs /json /move /tag /copy /all /again /all /nobody /nobody2 /to /all /numbers /numbers /renamed /keyed /same /nothing /long /used /untag /wipe /all'.split(' ')) },

  { name: 'data: lazy links without a session', settings: { 'spring.jpa.open-in-view': 'false' }, sql: true, code: `${HARBOUR}
interface Companies extends JpaRepository<Company, Long> {}
interface Trips extends JpaRepository<Trip, Long> { @EntityGraph(attributePaths = {"company", "bookings"}) Optional<Trip> findWithAllById(Long id); }
${FULL}
@Service class Office { private final Trips trips; Office(Trips trips) { this.trips = trips; }
  @Transactional(readOnly = true) public Trip half(Long id) { return trips.findById(id).get(); }
  @Transactional(readOnly = true) public String whole(Long id) { Trip t = trips.findById(id).get(); return t.getCompany().getName() + t.getBookings().size(); }
}
${web([['Office', 'office'], ['Trips', 'trips']], `
  @GetMapping("/half") String half() { return office.half(1L).getDestination() + office.half(1L).getCompany().getId(); }
  @GetMapping("/company") String company() { try { return office.half(1L).getCompany().getName(); } catch (RuntimeException e) { return e.getClass().getSimpleName() + e.getMessage(); } }
  @GetMapping("/bookings") String bookings() { try { return "" + office.half(1L).getBookings().size(); } catch (RuntimeException e) { return e.getClass().getSimpleName() + e.getMessage(); } }
  @GetMapping("/whole") String whole() { return office.whole(1L); }
  @GetMapping("/graph") String graph() { Trip t = trips.findWithAllById(1L).get(); return t.getCompany().getName() + t.getBookings().size(); }
  @GetMapping("/twice") boolean twice() { return trips.findById(1L).get() == trips.findById(1L).get(); }
  @GetMapping("/json") Object json() { return trips.findById(4L).get().getCompany(); }
  @GetMapping("/thrown") Object thrown() { return office.half(1L).getCompany().getName(); }`)}`,
    requests: get('/half', '/company', '/bookings', '/whole', '/graph', '/twice', '/json', '/thrown') },

  { name: 'data: tables made by migrations', sql: true, settings: { 'spring.jpa.hibernate.ddl-auto': 'validate' }, code: `enum Kind { BLOB, TREE }
@Entity @Table(name = "things") class Thing { @Id @Column(length = 40) String hash; @Enumerated(EnumType.STRING) @Column(nullable = false) Kind kind; @Column(length = 100000) String text; int size; Long views; boolean open; double rate; LocalDateTime savedAt; LocalDate onDay; LocalTime at; @ManyToOne(fetch = FetchType.LAZY) Thing parent; @Version int version;
  protected Thing() {} Thing(String hash, Kind kind, String text, Thing parent) { this.hash = hash; this.kind = kind; this.text = text; this.size = text.length(); this.parent = parent; this.savedAt = LocalDateTime.of(2026, 3, 1, 9, 30); this.onDay = LocalDate.of(2026, 3, 1); this.at = LocalTime.of(9, 30); }
  public String getHash() { return hash; } public Kind getKind() { return kind; } public String getText() { return text; } public int getSize() { return size; } public Long getViews() { return views; } public boolean isOpen() { return open; } public double getRate() { return rate; } public LocalDateTime getSavedAt() { return savedAt; } public LocalDate getOnDay() { return onDay; } public LocalTime getAt() { return at; } }
@Entity class Note { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; String text; @ManyToOne Thing thing; protected Note() {} Note(String text, Thing thing) { this.text = text; this.thing = thing; } public Long getId() { return id; } public String getText() { return text; } }
interface Things extends JpaRepository<Thing, String> { List<Thing> findByKindOrderByHash(Kind kind); }
interface Notes extends JpaRepository<Note, Long> { int countByThingHash(String hash); }
${web([['Things', 'things'], ['Notes', 'notes']], `
  @GetMapping("/all") Object all() { return things.findAll(Sort.by("hash")); }
  @GetMapping("/trees") Object trees() { return things.findByKindOrderByHash(Kind.TREE).stream().map(Thing::getHash).toList(); }
  @GetMapping("/notes") Object notes() { return notes.findAll(Sort.by("id")); }
  @GetMapping("/add") Object add() { things.save(new Thing("n1", Kind.BLOB, "new", things.getReferenceById("t1"))); return notes.save(new Note("mine", things.getReferenceById("n1"))).getId(); }
  @GetMapping("/try/{what}") Object tryIt(@PathVariable String what) {
    try { switch (what) {
      case "twin" -> notes.save(new Note("first", null));
      case "short" -> notes.save(new Note("ab", null));
      case "long" -> notes.save(new Note("x".repeat(31), null));
      case "nothing" -> notes.save(new Note(null, null));
      case "used" -> things.deleteById("t1");
      default -> things.deleteById("t2");
    } return "fine"; } catch (DataIntegrityViolationException e) { return "refused"; }
  }
  @GetMapping("/count") Object count() { return notes.count() + "," + notes.countByThingHash("t2") + "," + things.count(); }`)}`,
    files: [
      { name: 'V1__things.sql', code: `-- What everybody starts with
create table things (
  hash varchar(40) primary key,
  kind varchar(10) not null,
  text varchar(100000),
  size int not null default 0,
  views bigint,
  open boolean not null default false,
  rate double precision not null default 1.5,
  saved_at timestamp,
  on_day date,
  at time,
  parent_hash varchar(40) references things,
  version int not null default 0
);
create table note (id bigint generated by default as identity primary key, text varchar(30) not null unique, thing_hash varchar(40), constraint thing_there foreign key (thing_hash) references things (hash) on delete cascade, check (length(text) > 2));
insert into things (hash, kind, text, size) values ('t1', 'TREE', 'it''s a tree', 11), ('t2', 'TREE', 'zwei', 4);
insert into things (hash, kind, text, saved_at, on_day, at) values ('b1', 'BLOB', 'one; two', timestamp '2026-02-03 04:05:06', date '2026-02-03', '04:05');
insert into note (text, thing_hash) values ('first', 't2'), ('second', null);
` },
      { name: 'V2__more.sql', code: `alter table things add column stars int default 3 not null;
update things set views = 7 where kind = 'TREE';
update note set text = concat('the ', text) where id = 2;
alter table things alter column views set default 0;
create index by_kind on things (kind);` },
      { name: 'V10__last.sql', code: `delete from things where hash = 'b1' and views > 3;
insert into things (hash, kind, text) select 'c' || hash, kind, text from things where kind = 'BLOB';` },
    ],
    requests: get('/all', '/trees', '/notes', '/count', '/add', '/all', '/notes', ...'twin short long nothing used other'.split(' ').map(w => `/try/${w}`), '/count', '/notes') },

  { name: 'data: a tree that is loaded at once', sql: true, code: `@Entity class Folder { @Id String name; @ManyToOne Folder parent; protected Folder() {} Folder(String name, Folder parent) { this.name = name; this.parent = parent; } public String getName() { return name; } public Folder getParent() { return parent; } }
@Entity class Paper { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; String title; @ManyToOne Folder folder; @ManyToOne(fetch = FetchType.LAZY) Folder copy; protected Paper() {} Paper(String title, Folder folder, Folder copy) { this.title = title; this.folder = folder; this.copy = copy; } public Long getId() { return id; } public String getTitle() { return title; } public Folder getFolder() { return folder; } public Folder getCopy() { return copy; } }
interface Folders extends JpaRepository<Folder, String> { List<Folder> findByNameNotOrderByNameDesc(String n); @Query("SELECT f FROM Folder f LEFT JOIN FETCH f.parent ORDER BY f.name") List<Folder> pairs(); }
interface Papers extends JpaRepository<Paper, Long> { @EntityGraph(attributePaths = "folder.parent") List<Paper> findByTitleNot(String t); List<Paper> findByFolderName(String n); @Query("SELECT p FROM Paper p ORDER BY p.folder.parent.name, p.title") List<Paper> byParent(); }
@Component class Fill implements CommandLineRunner { private final Folders folders; private final Papers papers; Fill(Folders folders, Papers papers) { this.folders = folders; this.papers = papers; }
  public void run(String... args) { Folder root = folders.save(new Folder("m", null)); Folder a = folders.save(new Folder("a", root)); Folder z = folders.save(new Folder("z", a)); Folder b = folders.save(new Folder("b", z)); folders.save(new Folder("y", b));
    papers.saveAll(List.of(new Paper("one", b, root), new Paper("two", a, z), new Paper("three", null, b), new Paper("four", root, null))); } }
${web([['Folders', 'folders'], ['Papers', 'papers']], `
  private String path(Folder f) { return f == null ? "" : path(f.getParent()) + "/" + f.getName(); }
  @GetMapping("/folders") Object all() { return folders.findAll(Sort.by("name")).stream().map(this::path).toList(); }
  @GetMapping("/down") Object down() { return folders.findByNameNotOrderByNameDesc("a").stream().map(this::path).toList(); }
  @GetMapping("/one/{n}") Object one(@PathVariable String n) { return path(folders.findById(n).get()); }
  @GetMapping("/pairs") Object pairs() { return folders.pairs().stream().map(this::path).toList(); }
  @GetMapping("/papers") Object papers() { return papers.findAll(Sort.by("id")).stream().map(p -> p.getTitle() + path(p.getFolder())).toList(); }
  @GetMapping("/copies") Object copies() { return papers.findAll(Sort.by("id")).stream().map(p -> p.getTitle() + path(p.getCopy())).toList(); }
  @GetMapping("/graph") Object graph() { return papers.findByTitleNot("two").stream().map(p -> p.getTitle() + path(p.getFolder())).toList(); }
  @GetMapping("/in/{n}") Object in(@PathVariable String n) { return papers.findByFolderName(n).stream().map(Paper::getTitle).toList(); }
  @GetMapping("/byparent") Object byparent() { return papers.byParent().stream().map(Paper::getTitle).toList(); }
  @GetMapping("/paper/{id}") Object paper(@PathVariable long id) { return papers.findById(id).get(); }`)}`,
    requests: get('/folders', '/down', '/one/y', '/one/m', '/pairs', '/papers', '/copies', '/graph', '/in/b', '/byparent', '/paper/1', '/paper/2', '/paper/3') },

  { name: 'data: lists on objects that bring their own id', sql: true, code: `@Entity class Text { @Id String hash; String words; protected Text() {} Text(String hash, String words) { this.hash = hash; this.words = words; } public String getHash() { return hash; } public String getWords() { return words; } }
@Entity class Shelf { @Id String hash; @OneToMany(mappedBy = "shelf", cascade = CascadeType.ALL) List<Place> places = new ArrayList<>(); protected Shelf() {} Shelf(String hash) { this.hash = hash; } void add(String path, Text text) { places.add(new Place(this, path, text)); } public String getHash() { return hash; } List<Place> places() { return places; } }
@Entity class Place { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; @ManyToOne(fetch = FetchType.LAZY, optional = false) Shelf shelf; String path; @ManyToOne(fetch = FetchType.LAZY, optional = false) Text text; protected Place() {} Place(Shelf shelf, String path, Text text) { this.shelf = shelf; this.path = path; this.text = text; } public Long getId() { return id; } public String getPath() { return path; } public Text getText() { return text; } }
@Entity class Bench { @Id String hash; @OneToMany(mappedBy = "bench", cascade = CascadeType.ALL) List<Seat> seats = new ArrayList<>(); protected Bench() {} Bench(String hash) { this.hash = hash; } void add(String name) { seats.add(new Seat(this, name)); } public String getHash() { return hash; } }
@Entity class Seat { @Id @GeneratedValue Long id; @ManyToOne(fetch = FetchType.LAZY) Bench bench; String name; protected Seat() {} Seat(Bench bench, String name) { this.bench = bench; this.name = name; } public Long getId() { return id; } public String getName() { return name; } }
interface Texts extends JpaRepository<Text, String> {}
interface Shelves extends JpaRepository<Shelf, String> {}
interface Benches extends JpaRepository<Bench, String> {}
interface Places extends JpaRepository<Place, Long> { List<Place> findByShelfOrderByPath(Shelf shelf); @Query("SELECT p FROM Place p JOIN FETCH p.text WHERE p.shelf = :shelf ORDER BY p.path") List<Place> withTexts(Shelf shelf); }
${web([['Texts', 'texts'], ['Shelves', 'shelves'], ['Places', 'places'], ['Benches', 'benches']], `
  @GetMapping("/new") @Transactional Object fresh() { Shelf s = new Shelf("s1"); s.add("b", texts.save(new Text("t1", "one"))); s.add("a", texts.save(new Text("t2", "two"))); Shelf saved = shelves.save(s); return List.of(saved == s, saved.places().size(), saved.places().get(0).getId() != null, String.valueOf(s.places().get(0).getId())); }
  @GetMapping("/loose") Object loose() { Shelf s = new Shelf("s2"); s.add("c", texts.save(new Text("t3", "three"))); s.add("d", texts.findById("t1").get()); return shelves.save(s).getHash(); }
  @GetMapping("/more") @Transactional Object more() { Shelf s = shelves.findById("s1").get(); s.add("z", texts.findById("t3").get()); return s.places().size(); }
  @GetMapping("/again") @Transactional Object again() { Shelf s = new Shelf("s1"); s.add("y", texts.getReferenceById("t2")); return shelves.save(s).places().size(); }
  @GetMapping("/row") @Transactional Object row() { Bench r = new Bench("r"); r.add("1a"); r.add("1b"); return benches.save(r).getHash(); }
  @GetMapping("/row2") Object row2() { Bench r = new Bench("r2"); r.add("2a"); return benches.save(r).getHash(); }
  @GetMapping("/in/{h}") Object in(@PathVariable String h) { return places.findByShelfOrderByPath(shelves.getReferenceById(h)).stream().map(p -> p.getPath() + p.getText().getHash()).toList(); }
  @GetMapping("/texts/{h}") Object texts(@PathVariable String h) { return places.withTexts(shelves.findById(h).get()).stream().map(p -> p.getPath() + p.getText().getWords()).toList(); }
  @GetMapping("/lost") @Transactional Object lost() { Shelf s = new Shelf("s9"); s.add("q", new Text("nobody", "x")); return shelves.save(s).getHash(); }`)}`,
    requests: get('/new', '/loose', '/in/s1', '/in/s2', '/more', '/again', '/in/s1', '/row', '/row2', '/texts/s1', '/texts/s2', '/lost', '/in/s9') },
  { name: 'data: which exceptions undo what was done', sql: true, code: `${SEATS}
interface Seats extends JpaRepository<Seat, Long> {}
class Refused extends Exception { Refused(String m) { super(m); } }
class Hard extends RuntimeException { Hard(String m) { super(m); } }
class Harder extends Hard { Harder(String m) { super(m); } }
@Service class Steps { private final Seats seats; Steps(Seats seats) { this.seats = seats; }
  void name(String n) { seats.findById(1L).orElseThrow().setOwner(n); }
  @Transactional public void set(String n) { name(n); }
  @Transactional(rollbackFor = Refused.class) public void a() throws Refused { name("a"); throw new Refused("a"); }
  @Transactional public void b() throws Refused { name("b"); throw new Refused("b"); }
  @Transactional(noRollbackFor = Hard.class) public void c() { name("c"); throw new Hard("c"); }
  @Transactional(rollbackFor = Exception.class, noRollbackFor = Refused.class) public void d() throws Exception { name("d"); throw new Refused("d"); }
  @Transactional(noRollbackFor = Hard.class) public void e() { name("e"); throw new Harder("e"); }
  @Transactional(rollbackFor = Harder.class, noRollbackFor = Hard.class) public void f() { name("f"); throw new Harder("f"); }
  @Transactional(rollbackForClassName = "Refused") public void g() throws Refused { name("g"); throw new Refused("g"); }
  @Transactional(rollbackFor = {Refused.class, IllegalStateException.class}) public void h() throws Refused { name("h"); throw new Refused("h"); }
  @Transactional public void i() { name("i"); throw new Hard("i"); }
  @Transactional public void j() throws Refused { name("j"); try { throw new Hard("j"); } catch (Hard e) { throw new Refused("j2"); } }
  @Transactional public void k() { name("k"); try { l(); } catch (Hard e) { } }
  @Transactional public void l() { throw new Hard("l"); }
}
@Service class Outer { private final Steps steps; Outer(Steps steps) { this.steps = steps; }
  @Transactional public void quiet() { steps.set("quiet"); try { steps.i(); } catch (Hard e) { } }
  @Transactional public void checked() { steps.set("checked"); try { steps.b(); } catch (Refused e) { } }
  @Transactional public void strict() { steps.set("strict"); try { steps.a(); } catch (Refused e) { } }
  @Transactional public void lenient() { steps.set("lenient"); try { steps.c(); } catch (Hard e) { } }
}
@RestController class Web { private final Seats seats; private final Steps steps; private final Outer outer;
  Web(Seats seats, Steps steps, Outer outer) { this.seats = seats; this.steps = steps; this.outer = outer; seats.save(new Seat(1L, "start")); }
  @GetMapping("/roll") String roll(@RequestParam String how) {
    steps.set("start"); String got = "nothing";
    try { switch (how) { case "a" -> steps.a(); case "b" -> steps.b(); case "c" -> steps.c(); case "d" -> steps.d(); case "e" -> steps.e(); case "f" -> steps.f(); case "g" -> steps.g(); case "h" -> steps.h(); case "i" -> steps.i(); case "j" -> steps.j(); case "k" -> steps.k(); case "quiet" -> outer.quiet(); case "checked" -> outer.checked(); case "strict" -> outer.strict(); default -> outer.lenient(); } }
    catch (Exception e) { got = e.getClass().getSimpleName() + " " + e.getMessage(); }
    return got; }
  @GetMapping("/owner") String owner() { return seats.findById(1L).orElseThrow().getOwner(); }
}`, requests: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'quiet', 'checked', 'strict', 'lenient'].flatMap(h => get(`/roll?how=${h}`, '/owner')) },

  { name: 'data: join a transaction, or begin one', sql: true, code: `${SEATS}
interface Seats extends JpaRepository<Seat, Long> {}
@Service class Steps { private final Seats seats; Steps(Seats seats) { this.seats = seats; }
  private String name(Long id, String n) { Seat s = seats.findById(id).orElseThrow(); String was = s.getOwner(); s.setOwner(n); return was; }
  @Transactional public String set(String n) { return name(1L, n); }
  @Transactional(propagation = Propagation.MANDATORY) public String must() { return name(1L, "must"); }
  @Transactional(propagation = Propagation.NEVER) public String never() { return name(1L, "never"); }
  @Transactional(propagation = Propagation.SUPPORTS) public String supports() { return name(1L, "supports"); }
  @Transactional(propagation = Propagation.NOT_SUPPORTED) public String not() { return name(1L, "not"); }
  @Transactional(propagation = Propagation.NESTED) public String nested() { return name(1L, "nested"); }
  @Transactional(propagation = Propagation.REQUIRES_NEW) public String fresh() { return name(2L, "fresh"); }
  @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true) public String look() { return seats.findById(1L).orElseThrow().getOwner(); }
}
@Service class Outer { private final Steps steps; private final Seats seats; Outer(Steps steps, Seats seats) { this.steps = steps; this.seats = seats; }
  @Transactional public String in(String how) { return go(how); }
  public String go(String how) { return switch (how) { case "must" -> steps.must(); case "never" -> steps.never(); case "supports" -> steps.supports(); case "not" -> steps.not(); case "nested" -> steps.nested(); case "look" -> steps.look(); default -> steps.fresh(); }; }
  @Transactional public String unseen() { steps.set("unseen"); seats.flush(); return steps.look(); }
  @Transactional public void lost() { steps.fresh(); steps.set("lost"); throw new IllegalStateException("no"); }
}
@RestController class Web { private final Seats seats; private final Steps steps; private final Outer outer;
  Web(Seats seats, Steps steps, Outer outer) { this.seats = seats; this.steps = steps; this.outer = outer; seats.save(new Seat(1L, "start")); seats.save(new Seat(2L, "second")); }
  private String said(Exception e) { return e.getClass().getSimpleName() + " " + e.getMessage(); }
  @GetMapping("/out") String out(@RequestParam String how) { try { return outer.go(how); } catch (Exception e) { return said(e); } }
  @GetMapping("/in") String in(@RequestParam String how) { try { return outer.in(how); } catch (Exception e) { return said(e); } }
  @GetMapping("/unseen") String unseen() { return outer.unseen(); }
  @GetMapping("/lost") String lost() { try { outer.lost(); return "fine"; } catch (Exception e) { return said(e); } }
  @GetMapping("/owners") List<String> owners() { return seats.findAll(Sort.by("id")).stream().map(Seat::getOwner).toList(); }
}`, requests: [...['must', 'never', 'supports', 'not', 'nested', 'look', 'fresh'].flatMap(h => get(`/out?how=${h}`, '/owners', `/in?how=${h}`, '/owners')), ...get('/unseen', '/owners', '/lost', '/owners')] },

  { name: 'data: a transaction for a few lines', sql: true, code: `${SEATS}
interface Seats extends JpaRepository<Seat, Long> {}
@Service class Inner { private final Seats seats; private final TransactionTemplate tx; Inner(Seats seats, TransactionTemplate tx) { this.seats = seats; this.tx = tx; }
  public String set(String n, String how) { return tx.execute(status -> { seats.findById(1L).orElseThrow().setOwner(n); if (how.equals("only")) status.setRollbackOnly(); if (how.equals("throw")) throw new IllegalStateException("t"); return n + status.isNewTransaction() + status.isRollbackOnly(); }); }
}
@Service class Outer { private final Inner inner; Outer(Inner inner) { this.inner = inner; }
  @Transactional public String in(String n, String how) { return inner.set(n, how); }
  @Transactional public String caught(String n) { try { return inner.set(n, "throw"); } catch (IllegalStateException e) { return "caught"; } }
}
@RestController class Web { private final Seats seats; private final Inner inner; private final Outer outer; private final TransactionTemplate tx;
  Web(Seats seats, Inner inner, Outer outer, TransactionTemplate tx) { this.seats = seats; this.inner = inner; this.outer = outer; this.tx = tx; seats.save(new Seat(1L, "start")); }
  @GetMapping("/out") String out(@RequestParam String n, @RequestParam String how) { try { return inner.set(n, how); } catch (Exception e) { return e.getClass().getSimpleName() + " " + e.getMessage(); } }
  @GetMapping("/in") String in(@RequestParam String n, @RequestParam String how) { try { return outer.in(n, how); } catch (Exception e) { return e.getClass().getSimpleName() + " " + e.getMessage(); } }
  @GetMapping("/caught") String caught() { try { return outer.caught("c"); } catch (Exception e) { return e.getClass().getSimpleName() + " " + e.getMessage(); } }
  @GetMapping("/nothing") String nothing() { Object o = tx.execute(s -> null); tx.executeWithoutResult(s -> seats.findById(1L).orElseThrow().setOwner("quiet")); return "" + o; }
  @GetMapping("/owner") String owner() { return seats.findById(1L).orElseThrow().getOwner(); }
}`, requests: get('/out?n=a&how=ok', '/owner', '/out?n=b&how=only', '/owner', '/out?n=c&how=throw', '/owner', '/in?n=d&how=ok', '/owner', '/in?n=e&how=only', '/owner', '/in?n=f&how=throw', '/owner', '/caught', '/owner', '/nothing', '/owner') },

  { name: 'data: rows with a lock', sql: true, code: `${SEATS}
interface Seats extends JpaRepository<Seat, Long> {
  @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("SELECT s FROM Seat s WHERE s.id = :id") Optional<Seat> locked(Long id);
  @Lock(LockModeType.PESSIMISTIC_WRITE) Optional<Seat> findWithLockById(Long id);
  @Lock(LockModeType.PESSIMISTIC_WRITE) List<Seat> findByOwnerOrderById(String owner);
  @Lock(LockModeType.PESSIMISTIC_READ) @Query("SELECT s FROM Seat s WHERE s.id = :id") Optional<Seat> shared(Long id);
}
interface Labels extends JpaRepository<Label, Long> {
  @Lock(LockModeType.PESSIMISTIC_WRITE) Optional<Label> findFirstByText(String text);
  @Lock(LockModeType.PESSIMISTIC_WRITE) List<Label> findByTextNot(String text);
  @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("SELECT l FROM Label l JOIN FETCH l.seat WHERE l.text = :t") List<Label> joined(String t);
}
@Service class News { private final Seats seats; News(Seats seats) { this.seats = seats; }
  @Transactional(propagation = Propagation.REQUIRES_NEW) public void name(Long id, String n) { seats.findById(id).orElseThrow().setOwner(n); }
}
@RestController class Web { private final Seats seats; private final Labels labels; private final News news;
  Web(Seats seats, Labels labels, News news) { this.seats = seats; this.labels = labels; this.news = news; Seat s = seats.save(new Seat(1L, "start")); seats.save(new Seat(2L, "two")); labels.save(new Label("x", s)); }
  @Transactional @GetMapping("/lock") public String lock(@RequestParam String how) { return switch (how) { case "query" -> seats.locked(1L).get().getOwner(); case "name" -> seats.findWithLockById(1L).get().getOwner(); case "list" -> "" + seats.findByOwnerOrderById("two").size(); case "read" -> seats.shared(1L).get().getOwner(); case "first" -> labels.findFirstByText("x").get().getText(); case "not" -> "" + labels.findByTextNot("y").size(); case "join" -> "" + labels.joined("x").size(); case "twice" -> seats.findById(1L).get().getOwner() + seats.locked(1L).get().getOwner(); default -> "none"; }; }
  @Transactional @GetMapping("/change") public String change() { Seat s = seats.locked(1L).get(); s.setOwner("changed"); return seats.locked(1L).get().getOwner(); }
  @Transactional @GetMapping("/stale") public String stale() { seats.findById(1L); news.name(1L, "faster"); try { return seats.locked(1L).get().getOwner(); } catch (ObjectOptimisticLockingFailureException e) { return "too late"; } }
  @Transactional @GetMapping("/same") public String same() { seats.locked(1L); try { news.name(1L, "never"); return "fine"; } catch (CannotAcquireLockException e) { return "locked"; } }
  @GetMapping("/without") String without() { try { return seats.locked(1L).get().getOwner(); } catch (InvalidDataAccessApiUsageException e) { return e.getMessage(); } }
  @GetMapping("/without2") String without2() { try { return seats.findWithLockById(1L).get().getOwner(); } catch (InvalidDataAccessApiUsageException e) { return e.getMessage(); } }
  @GetMapping("/owner") String owner() { return seats.findById(1L).orElseThrow().getOwner(); }
}`, requests: get(...['query', 'name', 'list', 'read', 'first', 'not', 'join', 'twice', 'none'].map(h => `/lock?how=${h}`), '/without', '/without2', '/change', '/owner', '/same', '/owner', '/stale', '/owner') },

  { name: 'data: something instead of nothing', sql: true, code: `@Entity class Entry { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; String account; String note; long cents; int pages; protected Entry() {} Entry(String account, String note, long cents, int pages) { this.account = account; this.note = note; this.cents = cents; this.pages = pages; } public String getAccount() { return account; } }
record Total(String account, long cents) {}
interface Entries extends JpaRepository<Entry, Long> {
  @Query("SELECT COALESCE(SUM(e.cents), 0) FROM Entry e WHERE e.account = :account") long balance(String account);
  @Query("SELECT COALESCE(SUM(e.pages), 0) FROM Entry e WHERE e.account = :account") long pages(String account);
  @Query("SELECT COALESCE(MAX(e.cents), -1) FROM Entry e WHERE e.account = :account") long most(String account);
  @Query("SELECT SUM(e.cents) FROM Entry e WHERE e.account = :account") Long bare(String account);
  @Query("SELECT COALESCE(e.note, e.account) FROM Entry e ORDER BY e.id") List<String> notes();
  @Query("SELECT e FROM Entry e WHERE COALESCE(e.note, 'none') = :note") List<Entry> noted(String note);
  @Query("SELECT e.account, COALESCE(SUM(e.cents), 0) FROM Entry e GROUP BY e.account ORDER BY e.account") List<Total> totals();
}
@RestController class Web { private final Entries entries; Web(Entries entries) { this.entries = entries; entries.save(new Entry("ada", null, 500, 3)); entries.save(new Entry("ada", "x", -200, 4)); entries.save(new Entry("bo", "y", 70, 5)); }
  @GetMapping("/{of}") Object one(@PathVariable String of, @RequestParam(defaultValue = "ada") String account) { return switch (of) { case "balance" -> entries.balance(account); case "pages" -> entries.pages(account); case "most" -> entries.most(account); case "bare" -> "" + entries.bare(account); case "notes" -> entries.notes(); case "noted" -> entries.noted(account).stream().map(Entry::getAccount).toList(); default -> entries.totals(); }; }
}`, requests: ['balance', 'pages', 'most', 'bare'].flatMap(n => get(`/${n}`, `/${n}?account=nobody`)).concat(get('/notes', '/noted?account=none', '/noted?account=x', '/totals')) },

  { name: 'data: only one connection', sql: true, settings: { 'spring.datasource.hikari.maximum-pool-size': 1, 'spring.datasource.hikari.connection-timeout': 300 }, code: `${SEATS}
interface Seats extends JpaRepository<Seat, Long> { @Query("SELECT s FROM Seat s") List<Seat> all(); }
@Service class News { private final Seats seats; News(Seats seats) { this.seats = seats; }
  @Transactional(propagation = Propagation.REQUIRES_NEW) public void name(Long id, String n) { seats.findById(id).orElseThrow().setOwner(n); }
  @Transactional(propagation = Propagation.NOT_SUPPORTED) public int plain() { return seats.all().size(); }
}
@RestController class Web { private final Seats seats; private final News news; Web(Seats seats, News news) { this.seats = seats; this.news = news; seats.save(new Seat(1L, "start")); }
  private String chain(Throwable e) { String s = ""; for (; e != null; e = e.getCause()) s += e.getClass().getSimpleName() + ": " + e.getMessage().replaceAll("after \\\\d+ms", "in time").replaceAll("Pool-\\\\d+", "Pool") + " | "; return s; }
  @GetMapping("/alone") String alone() { news.name(1L, "alone"); return seats.findById(1L).get().getOwner(); }
  @Transactional @GetMapping("/new") public String fresh() { try { news.name(1L, "new"); return "fine"; } catch (Exception e) { return chain(e); } }
  @Transactional @GetMapping("/plain") public String plain() { try { return "" + news.plain(); } catch (Exception e) { return chain(e); } }
  @GetMapping("/view") String view() { seats.findById(1L); try { news.name(1L, "view"); return "fine"; } catch (Exception e) { return chain(e); } }
  @Transactional @GetMapping("/loud") public String loud() { news.name(1L, "loud"); return "fine"; }
}`, requests: get('/alone', '/new', '/plain', '/view', '/loud', '/alone') },
  { name: 'data: a question inside a question', sql: true, code: `enum State { WAITING, RUNNING, DONE, BLOCKED }
@Entity class Job { @Id @GeneratedValue private Long id; private String type; @Enumerated(EnumType.STRING) private State state; private int attempt = 0; private int priority; private Instant runAt;
  protected Job() {} Job(String type, State state, int priority) { this.type = type; this.state = state; this.priority = priority; this.runAt = Instant.EPOCH.plusSeconds(priority); }
  public Long getId() { return id; } public String getType() { return type; } public State getState() { return state; } public int getAttempt() { return attempt; } }
@Entity class Hold { @Id @GeneratedValue private Long id; private Long jobId; private Long forId; protected Hold() {} Hold(Long jobId, Long forId) { this.jobId = jobId; this.forId = forId; } }
interface Holds extends JpaRepository<Hold, Long> {
  @Modifying @Transactional @Query("delete from Hold h where h.forId in (select j.id from Job j where j.state = :state)") int settle(State state);
}
interface Jobs extends JpaRepository<Job, Long> {
  @Query("select j.id from Job j where j.state = :state and j.runAt <= :now order by j.priority desc, j.id") List<Long> due(State state, Instant now, Pageable page);
  @Modifying @Transactional @Query("update Job j set j.state = :to, j.attempt = j.attempt + 1 where j.id = :id and j.state = :from") int move(Long id, State from, State to);
  @Modifying @Transactional @Query("update Job j set j.state = :to where j.state = :from and j.id not in (select h.jobId from Hold h)") int release(State from, State to);
  @Modifying @Transactional @Query("update Job j set j.state = :to where j.state = :from and not exists (select h.id from Hold h where h.jobId = j.id)") int free(State from, State to);
  @Query("select j from Job j where exists (select h.id from Hold h where h.jobId = j.id and h.forId > :least) order by j.id") List<Job> held(Long least);
  @Query("select j.type from Job j where j.id in (select h.forId from Hold h where h.jobId = :id) order by j.id") List<String> before(Long id);
  long countByState(State state);
}
@RestController class Web {
  private final Jobs jobs; private final Holds holds;
  Web(Jobs jobs, Holds holds) { this.jobs = jobs; this.holds = holds; }
  @PostMapping("/seed") void seed() {
    Long a = jobs.save(new Job("a", State.WAITING, 1)).getId(); Long b = jobs.save(new Job("b", State.WAITING, 5)).getId();
    Long c = jobs.save(new Job("c", State.BLOCKED, 9)).getId(); jobs.save(new Job("d", State.BLOCKED, 9));
    holds.save(new Hold(c, a)); holds.save(new Hold(c, b));
  }
  @GetMapping("/due") List<Long> due(@RequestParam int n, @RequestParam long now) { return jobs.due(State.WAITING, Instant.EPOCH.plusSeconds(now), PageRequest.of(0, n)); }
  @PostMapping("/move/{id}") int move(@PathVariable Long id, @RequestParam State from, @RequestParam State to) { return jobs.move(id, from, to); }
  @PostMapping("/release") int release() { return jobs.release(State.BLOCKED, State.WAITING); }
  @PostMapping("/free") int free() { return jobs.free(State.BLOCKED, State.WAITING); }
  @PostMapping("/settle") int settle() { return holds.settle(State.DONE); }
  @GetMapping("/held") List<Job> held(@RequestParam Long least) { return jobs.held(least); }
  @GetMapping("/before/{id}") List<String> before(@PathVariable Long id) { return jobs.before(id); }
  @GetMapping("/count") long count(@RequestParam State state) { return jobs.countByState(state); }
  @GetMapping("/jobs") List<Job> all() { return jobs.findAll(); }
}`, requests: [['POST', '/seed'], ['GET', '/due?n=5&now=100'], ['GET', '/due?n=1&now=100'], ['GET', '/due?n=5&now=3'], ['GET', '/held?least=0'], ['GET', '/held?least=2'], ['GET', '/before/3'], ['POST', '/release'], ['POST', '/release'], ['POST', '/move/1?from=WAITING&to=RUNNING'], ['POST', '/move/1?from=WAITING&to=RUNNING'], ['POST', '/move/1?from=RUNNING&to=DONE'], ['POST', '/settle'], ['POST', '/free'], ['GET', '/held?least=0'], ['POST', '/move/2?from=WAITING&to=DONE'], ['POST', '/settle'], ['POST', '/free'], ['GET', '/jobs'], ['GET', '/count?state=WAITING'], ['GET', '/due?n=5&now=100']] },
  { name: 'data: names of an enum in a query', sql: true, code: `enum State { WAITING, RUNNING, DONE, BLOCKED }
enum Size { SMALL, LARGE }
@Entity class Job { @Id @GeneratedValue private Long id; @Enumerated(EnumType.STRING) private State state; private Size size; private int attempt; private String porter; private Instant heldUntil; @Column(unique = true) private String onceKey;
  protected Job() {} Job(State state, Size size) { this.state = state; this.size = size; }
  public Long getId() { return id; } public State getState() { return state; } public Size getSize() { return size; } public int getAttempt() { return attempt; } public String getPorter() { return porter; } public Instant getHeldUntil() { return heldUntil; } }
@Entity class Hold { @Id @GeneratedValue private Long id; private Long jobId; private Long forId; protected Hold() {} Hold(Long jobId, Long forId) { this.jobId = jobId; this.forId = forId; } }
interface Holds extends JpaRepository<Hold, Long> {}
interface Jobs extends JpaRepository<Job, Long> {
  @Modifying @Transactional @Query("""
      update Job j set j.state = RUNNING, j.porter = :porter, j.heldUntil = :until, j.attempt = j.attempt + 1
      where j.id = :id and j.state = WAITING and j.attempt = :attempt""") int claim(Long id, int attempt, String porter, Instant until);
  @Modifying @Transactional @Query("update Job j set j.state = DONE, j.heldUntil = null, j.porter = null where j.id = :id and RUNNING = j.state") int finish(Long id);
  @Modifying @Transactional @Query("""
      update Job j set j.state = WAITING where j.state = BLOCKED and not exists (
        select h.id from Hold h where h.jobId = j.id and h.forId in (select p.id from Job p where p.state <> DONE))""") int release();
  @Query("select j from Job j where j.state in (WAITING, State.BLOCKED) and j.size = LARGE order by j.id") List<Job> large();
  @Query("select count(j) from Job j where j.size <> SMALL and j.state not in (DONE)") long open();
  Optional<Job> findFirstByStateAndSizeOrderByAttemptDescIdAsc(State state, Size size);
}
@RestController class Web {
  private final Jobs jobs; private final Holds holds;
  Web(Jobs jobs, Holds holds) { this.jobs = jobs; this.holds = holds; }
  @PostMapping("/seed") void seed() {
    Long a = jobs.save(new Job(State.WAITING, Size.SMALL)).getId(); Long b = jobs.save(new Job(State.WAITING, Size.LARGE)).getId();
    Long c = jobs.save(new Job(State.BLOCKED, Size.LARGE)).getId(); jobs.save(new Job(State.BLOCKED, Size.SMALL));
    holds.save(new Hold(c, a)); holds.save(new Hold(c, b));
  }
  @PostMapping("/claim/{id}") int claim(@PathVariable Long id, @RequestParam int attempt) { return jobs.claim(id, attempt, "Ada", Instant.EPOCH.plusSeconds(90)); }
  @PostMapping("/finish/{id}") int finish(@PathVariable Long id) { return jobs.finish(id); }
  @PostMapping("/release") int release() { return jobs.release(); }
  @GetMapping("/large") List<Job> large() { return jobs.large(); }
  @GetMapping("/open") long open() { return jobs.open(); }
  @GetMapping("/first") Job first() { return jobs.findFirstByStateAndSizeOrderByAttemptDescIdAsc(State.WAITING, Size.LARGE).orElse(null); }
  @GetMapping("/jobs") List<Job> all() { return jobs.findAll(Sort.by("id")); }
}`, requests: [['POST', '/seed'], ['GET', '/large'], ['GET', '/open'], ['GET', '/first'], ['POST', '/release'], ['POST', '/claim/1?attempt=0'], ['POST', '/claim/1?attempt=0'], ['GET', '/jobs'], ['POST', '/finish/1'], ['POST', '/finish/1'], ['POST', '/release'], ['POST', '/claim/2?attempt=1'], ['POST', '/claim/2?attempt=0'], ['POST', '/finish/2'], ['POST', '/release'], ['POST', '/release'], ['GET', '/large'], ['GET', '/open'], ['GET', '/jobs']] },
]
