// The newer stops of module 8: what a transaction undoes, transactions of their own, waiting in turn,
// orders that arrive twice, money that adds up, and a morning on which everything stood still.
import { asks, status } from '../../checks.js'
import { film } from '../../film.js'
import { file } from './parts.js'

const ID = '  @Id\n  @GeneratedValue(strategy = GenerationType.IDENTITY)\n  private Long id;\n'

export const lessons = {
  'spring-rollback': {
    mode: 'write',
    story: 'For two weeks, the night train was fully booked. For two weeks, it was half empty. Each time a card had been refused, the passenger got an error message, and the bed stayed taken all the same.',
    learn: [
      '`@Transactional` undoes everything when the method ends with a `RuntimeException`. With a **checked** exception, one that `extends Exception`, it does the opposite: everything so far is saved.',
      'There’s an old idea behind that: a checked exception is an answer that you had expected, and not an accident. Hardly anybody knows this, and it’s behind a lot of half-finished orders.',
      'Say what you want instead: `@Transactional(rollbackFor = CardRefused.class)`. Many teams write `rollbackFor = Exception.class` everywhere, or don’t use checked exceptions at all.',
      'Spring only sees what **leaves** the method. If you catch the exception inside and carry on, the method ends well, and everything is saved. So let it go, and catch it further out, where the answer is written.',
      'Only the database is undone. A mail that’s been sent stays sent, and a card that’s been charged stays charged. So such things come last.',
    ],
    used: 'Every shop has this moment: the basket is ready, the bank says no. Whether the goods go back on the shelf depends on one word in one annotation. In reviews, `catch` inside a `@Transactional` method is a thing that people look at twice.',
    example: `class NoPaper extends Exception {
  NoPaper(String message) { super(message); }
}

@Service
class Printer {
  private final JobRepository jobs;

  Printer(JobRepository jobs) {
    this.jobs = jobs;
  }

  @Transactional(rollbackFor = NoPaper.class)
  public void print(Long id, int sheets) throws NoPaper {
    Job job = jobs.findById(id).orElseThrow();
    job.start();
    if (job.getPages() > sheets) {
      throw new NoPaper("Only " + sheets + " sheets left");
    }
  }
}`,
    exampleGiven: [file('Job.java', `@Entity
class Job {
${ID}  private int pages;
  private String state;

  void start() { state = "PRINTING"; }

  public int getPages() { return pages; }
}

interface JobRepository extends JpaRepository<Job, Long> {}
`)],
    visual: film('table: job', ['id', 'pages', 'state'], [{ key: 1, id: 1, pages: 80, state: 'WAITING' }])
      .step([13, 14], 'The transaction begins. From now on, Spring notes each change.')
      .step(16, 'The job is `PRINTING`. So far, only this transaction knows.', { rows: [{ key: 1, id: 1, pages: 80, state: 'PRINTING' }], hot: ['state'] })
      .step([17, 18], '80 pages, and 50 sheets of paper. `NoPaper` leaves the method.', { hot: ['pages'] })
      .step(1, '`extends Exception`: it’s checked. Without the rule in line 13, the job would now stay `PRINTING` for ever.', { hot: ['state'] })
      .step(13, 'But `rollbackFor` names it. The change is undone, and the job can be tried again.', { rows: [{ key: 1, id: 1, pages: 80, state: 'WAITING' }], hot: ['state'] })
      .done(),
    task: 'If the bank refuses the card, all beds must stay free, for one guest and for a family. The guest should then get the 402 that’s written in `Counter`. Nobody may pay for a bed that’s taken.',
    file: 'NightTrain.java',
    starter: `@Service
class NightTrain {
  private final BedRepository beds;
  private final Bank bank;

  NightTrain(BedRepository beds, Bank bank) {
    this.beds = beds;
    this.bank = bank;
  }

  @Transactional
  public void book(Long id, String guest) throws CardRefused {
    Bed bed = beds.findById(id).orElseThrow();
    bed.give(guest);
    bank.charge(guest, bed.getCents());
  }

  @Transactional
  public void bookFamily(List<Long> ids, String guest) {
    int cents = 0;
    for (Bed bed : beds.findAllById(ids)) {
      bed.give(guest);
      cents = cents + bed.getCents();
    }
    try {
      bank.charge(guest, cents);
    } catch (CardRefused e) {
      System.out.println("No money: " + e.getMessage());
    }
  }
}
`,
    solution: `@Service
class NightTrain {
  private final BedRepository beds;
  private final Bank bank;

  NightTrain(BedRepository beds, Bank bank) {
    this.beds = beds;
    this.bank = bank;
  }

  @Transactional(rollbackFor = CardRefused.class)
  public void book(Long id, String guest) throws CardRefused {
    Bed bed = beds.findById(id).orElseThrow();
    bed.give(guest);
    bank.charge(guest, bed.getCents());
  }

  @Transactional(rollbackFor = CardRefused.class)
  public void bookFamily(List<Long> ids, String guest) throws CardRefused {
    int cents = 0;
    for (Bed bed : beds.findAllById(ids)) {
      bed.give(guest);
      cents = cents + bed.getCents();
    }
    bank.charge(guest, cents);
  }
}
`,
    given: [file('Bed.java', `@Entity
class Bed {
  @Id
  private Long id;
  private int cents;
  private String guest;

  protected Bed() {}

  Bed(Long id, int cents) {
    this.id = id;
    this.cents = cents;
  }

  void give(String name) {
    if (guest != null) {
      throw new IllegalStateException("Bed " + id + " is taken");
    }
    guest = name;
  }

  public int getCents() { return cents; }
  public String getGuest() { return guest; }
}

interface BedRepository extends JpaRepository<Bed, Long> {}
`), file('Bank.java', `class CardRefused extends Exception {
  CardRefused(String message) { super(message); }
}

/** Stands in for the real bank. Ada has 200.00 on the card, and everybody else has 50.00. */
@Component
class Bank {
  private final Map<String, Integer> money = new HashMap<>(Map.of("Ada", 20000));

  void charge(String guest, int cents) throws CardRefused {
    int left = left(guest) - cents;
    if (left < 0) {
      throw new CardRefused("The card of " + guest + " was refused");
    }
    money.put(guest, left);
  }

  int left(String guest) {
    return money.getOrDefault(guest, 5000);
  }
}
`), file('Counter.java', `@RestController
class Counter {
  private final NightTrain train;
  private final BedRepository beds;
  private final Bank bank;

  Counter(NightTrain train, BedRepository beds, Bank bank) {
    this.train = train;
    this.beds = beds;
    this.bank = bank;
    beds.saveAll(List.of(new Bed(1L, 4900), new Bed(2L, 4900), new Bed(3L, 6900)));
  }

  @PostMapping("/beds/{id}")
  void book(@PathVariable Long id, @RequestParam String guest) throws CardRefused {
    train.book(id, guest);
  }

  @PostMapping("/families")
  void bookFamily(@RequestParam List<Long> beds, @RequestParam String guest) throws CardRefused {
    train.bookFamily(beds, guest);
  }

  @GetMapping("/beds")
  List<String> guests() {
    return beds.findAll(Sort.by("id")).stream().map(b -> b.getGuest() == null ? "free" : b.getGuest()).toList();
  }

  @GetMapping("/cards/{guest}")
  int card(@PathVariable String guest) {
    return bank.left(guest);
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.PAYMENT_REQUIRED)
  String refused(CardRefused e) {
    return e.getMessage();
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  String taken(IllegalStateException e) {
    return e.getMessage();
  }
}
`)],
    tests: [
      asks('Ada gets a bed, and pays for it', ['POST /beds/1?guest=Ada', {}], ['GET /beds', { body: ['Ada', 'free', 'free'] }], ['GET /cards/Ada', { body: 15100 }]),
      asks('A refused card leaves the bed free', ['POST /beds/3?guest=Bo', { status: 402, body: 'The card of Bo was refused' }], ['GET /beds', { body: ['free', 'free', 'free'] }]),
      asks('The same goes for a family', ['POST /families?beds=1,2&guest=Bo', { status: 402 }], ['GET /beds', { body: ['free', 'free', 'free'] }], ['POST /families?beds=1,2&guest=Ada', {}], ['GET /beds', { body: ['Ada', 'Ada', 'free'] }]),
      asks('Nobody pays for a bed that’s taken', ['POST /beds/2?guest=Ada', {}], ['POST /beds/2?guest=Cleo', { status: 409 }], ['POST /families?beds=1,2&guest=Cleo', { status: 409 }], ['GET /cards/Cleo', { body: 5000 }], ['GET /beds', { body: ['free', 'Ada', 'free'] }]),
    ],
    hints: ['`CardRefused` is a checked exception. Above `book`, tell Spring that it counts: `@Transactional(rollbackFor = CardRefused.class)`.', 'In `bookFamily`, Spring never hears about the refused card, as `catch` swallows it. Take out `try` and `catch`.', 'Without `catch`, Java wants to know that it may leave: add `throws CardRefused` to the method, and the rule to its label.'],
    takeaway: 'Undone is what ends with a `RuntimeException`, or with what `rollbackFor` names. And only if it really leaves the method.',
  },

  'spring-propagation': {
    mode: 'write',
    story: 'On Sunday night, somebody tried 41 codes on the safe with the lost property. The 42nd one was right. On Monday, the log had exactly one entry: the last one. Where are the other 41?',
    learn: [
      'If a method with `@Transactional` calls another one, there’s still only one transaction: the second one **joins**. That’s nearly always what you want, all or nothing.',
      'It also means that everything is undone together. A wrong code throws, and takes along the line that was just written into the log.',
      'Some things should stay, whatever happens afterwards. `@Transactional(propagation = Propagation.REQUIRES_NEW)` puts the current transaction on hold and begins one of its own. When the method ends, its work is safe.',
      'The labels are read by the **proxy** in front of a bean. You built one yourself in Sprout. If a class calls its own method, nobody walks past the proxy, and the label is just decoration. So the method has to move to a bean of its own.',
      'It has a price. The one on hold keeps its connection, so you need two at once. And the two don’t see each other’s changes: if both want the same row, they wait for each other until one gives up.',
      'The other way round, there’s `Propagation.MANDATORY`: “never call me alone”. Without a transaction, it throws. That’s good for a method that only does half of a job.',
    ],
    used: 'Logs of who tried what, numbers of invoices, and the note that a job has failed: all of these must survive the failure. Auditors ask for exactly that. And “why does my `REQUIRES_NEW` do nothing?” is a classic in job interviews.',
    example: `@Service
class Kitchen {
  private final JarRepository jars;
  private final Notebook notebook;

  Kitchen(JarRepository jars, Notebook notebook) {
    this.jars = jars;
    this.notebook = notebook;
  }

  @Transactional
  public void take(Long id, String who) {
    Jar jar = jars.findById(id).orElseThrow();
    jar.open();
    notebook.write(who + " was at the jar");
    if (who.equals("the dog")) {
      throw new IllegalStateException("Not for dogs");
    }
  }
}

@Service
class Notebook {
  private final LineRepository lines;

  Notebook(LineRepository lines) {
    this.lines = lines;
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void write(String text) {
    lines.save(new Line(text));
  }
}`,
    exampleGiven: [file('Jar.java', `@Entity
class Jar {
${ID}  private boolean open;

  void open() { open = true; }
}

interface JarRepository extends JpaRepository<Jar, Long> {}

@Entity
class Line {
${ID}  private String text;

  protected Line() {}

  Line(String text) { this.text = text; }
}

interface LineRepository extends JpaRepository<Line, Long> {}
`)],
    visual: film('both tables', ['table', 'content', 'safe'], [{ key: 1, table: 'jar', content: 'shut', safe: 'yes' }])
      .step([11, 14], 'The first transaction begins, and the jar is open. Nothing of it is certain yet.', { rows: [{ key: 1, table: 'jar', content: 'open', safe: 'not yet' }], hot: ['content', 'safe'] })
      .step([15, 29], '`write` belongs to another bean. So its label counts, and the first transaction is put on hold.', { rows: [{ key: 1, table: 'jar', content: 'open', safe: 'on hold' }], hot: ['safe'] })
      .step([30, 31], 'The second transaction writes its line, and ends. This line is safe now.', { rows: [{ key: 1, table: 'jar', content: 'open', safe: 'on hold' }, { key: 2, table: 'line', content: 'the dog was at the jar', safe: 'yes' }], hot: ['table', 'content', 'safe'], fresh: [1] })
      .step([16, 17], 'Back to the first one. It’s the dog, so an exception leaves the method.', { rows: [{ key: 1, table: 'jar', content: 'open', safe: 'not yet' }, { key: 2, table: 'line', content: 'the dog was at the jar', safe: 'yes' }] })
      .step(11, 'The jar is shut again. But the notebook still knows who it was.', { rows: [{ key: 1, table: 'jar', content: 'shut', safe: 'yes' }, { key: 2, table: 'line', content: 'the dog was at the jar', safe: 'yes' }] })
      .done(),
    task: 'Every attempt must stay in the log, even if the code was wrong. Somebody has already tried it with `REQUIRES_NEW`, but it changes nothing. Move `write` to a bean of its own. After three wrong codes the box is locked, and even the right one is refused.',
    file: 'Safe.java',
    starter: `@Service
class Safe {
  private final BoxRepository boxes;
  private final AttemptRepository attempts;

  Safe(BoxRepository boxes, AttemptRepository attempts) {
    this.boxes = boxes;
    this.attempts = attempts;
  }

  @Transactional
  public String open(Long id, String who, String code) {
    Box box = boxes.findById(id).orElseThrow();
    boolean right = box.fits(code);
    write(id, who, right);

    if (!right) {
      throw new IllegalStateException("Wrong code");
    }
    return box.open();
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void write(Long boxId, String who, boolean right) {
    attempts.save(new Attempt(boxId, who, right));
  }
}
`,
    solution: `@Service
class Safe {
  private final BoxRepository boxes;
  private final AttemptRepository attempts;
  private final GuardBook book;

  Safe(BoxRepository boxes, AttemptRepository attempts, GuardBook book) {
    this.boxes = boxes;
    this.attempts = attempts;
    this.book = book;
  }

  @Transactional
  public String open(Long id, String who, String code) {
    Box box = boxes.findById(id).orElseThrow();
    if (attempts.countByBoxIdAndRightFalse(id) >= 3) {
      throw new IllegalStateException("Locked");
    }
    boolean right = box.fits(code);
    book.write(id, who, right);

    if (!right) {
      throw new IllegalStateException("Wrong code");
    }
    return box.open();
  }
}

@Service
class GuardBook {
  private final AttemptRepository attempts;

  GuardBook(AttemptRepository attempts) {
    this.attempts = attempts;
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void write(Long boxId, String who, boolean right) {
    attempts.save(new Attempt(boxId, who, right));
  }
}
`,
    given: [file('Box.java', `@Entity
class Box {
  @Id
  private Long id;
  private String code;
  private String inside;
  private int opened;

  protected Box() {}

  Box(Long id, String code, String inside) {
    this.id = id;
    this.code = code;
    this.inside = inside;
  }

  boolean fits(String other) { return code.equals(other); }

  String open() {
    opened++;
    return inside;
  }

  public int getOpened() { return opened; }
}

interface BoxRepository extends JpaRepository<Box, Long> {}
`), file('Attempt.java', `@Entity
class Attempt {
${ID}  private Long boxId;
  private String who;
  @Column(name = "was_right")
  private boolean right;

  protected Attempt() {}

  Attempt(Long boxId, String who, boolean right) {
    this.boxId = boxId;
    this.who = who;
    this.right = right;
  }

  public String getWho() { return who; }
  public boolean isRight() { return right; }
}

interface AttemptRepository extends JpaRepository<Attempt, Long> {
  long countByBoxIdAndRightFalse(Long boxId);
}
`), file('Vault.java', `@RestController
class Vault {
  private final Safe safe;
  private final BoxRepository boxes;
  private final AttemptRepository attempts;

  Vault(Safe safe, BoxRepository boxes, AttemptRepository attempts) {
    this.safe = safe;
    this.boxes = boxes;
    this.attempts = attempts;
    boxes.save(new Box(1L, "4711", "a gold watch"));
    boxes.save(new Box(2L, "0815", "one glove"));
  }

  @PostMapping("/boxes/{id}/open")
  String open(@PathVariable Long id, @RequestParam String who, @RequestParam String code) {
    return safe.open(id, who, code);
  }

  @GetMapping("/boxes/{id}/opened")
  int opened(@PathVariable Long id) {
    return boxes.findById(id).orElseThrow().getOpened();
  }

  @GetMapping("/attempts")
  List<String> attempts() {
    return attempts.findAll(Sort.by("id")).stream().map(a -> a.getWho() + (a.isRight() ? " got in" : " was wrong")).toList();
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.FORBIDDEN)
  String no(IllegalStateException e) {
    return e.getMessage();
  }
}
`)],
    tests: [
      asks('The right code opens the box', ['POST /boxes/1/open?who=Ada&code=4711', { body: 'a gold watch' }], ['GET /boxes/1/opened', { body: 1 }], ['GET /attempts', { body: ['Ada got in'] }]),
      asks('A wrong one is refused, and stays in the log', ['POST /boxes/1/open?who=Bo&code=0000', { status: 403, body: 'Wrong code' }], ['GET /attempts', { body: ['Bo was wrong'] }], ['GET /boxes/1/opened', { body: 0 }]),
      asks('After three wrong codes, the box is locked', ...['1111', '2222', '3333'].map(c => [`POST /boxes/1/open?who=Bo&code=${c}`, { status: 403, body: 'Wrong code' }]), ['POST /boxes/1/open?who=Bo&code=4711', { status: 403, body: 'Locked' }]),
      asks('The other box doesn’t mind', ...['1111', '2222', '3333'].map(c => [`POST /boxes/1/open?who=Bo&code=${c}`, { status: 403 }]), ['POST /boxes/2/open?who=Ada&code=0815', { body: 'one glove' }]),
    ],
    hints: ['Below `Safe`, write a second class with `@Service`, such as `GuardBook`. It gets the `AttemptRepository` and the method `write`, with its label.', '`Safe` asks for it in its constructor, like for everything else, and calls `book.write(id, who, right)`.', 'For the lock, before you look at the code: `if (attempts.countByBoxIdAndRightFalse(id) >= 3) { throw new IllegalStateException("Locked"); }`.'],
    takeaway: 'Whoever calls joins the same transaction. If something must survive, give it a transaction of its own, in a bean of its own.',
  },

  'spring-turns': {
    mode: 'write',
    story: 'At ten o’clock, tickets for the pancake boat go on sale. With `@Version`, nothing goes wrong, and yet the inbox is full by a quarter past: 200 people read “somebody was faster”, although 80 places were free.',
    learn: [
      'A version is **optimistic**: everybody goes ahead, and the slower one has to start again. That’s perfect as long as it’s rare. If all of them want the same row, nearly everybody fails.',
      'A **lock** makes them queue instead. `@Lock(LockModeType.PESSIMISTIC_WRITE)` above a query adds `for update` to the SQL. The row now belongs to you until your transaction ends. Whoever comes next waits at that line, and then sees your new number.',
      'So there has to be a transaction. Without one, Spring says `No active transaction`.',
      'Lock first, then look. If you’ve already read the row and lock it afterwards, you wait nicely, and then decide with the old number.',
      'Be quick while you have it, as others are waiting. No mails, no other servers.',
      'If you need two rows, always take them in the same order, such as the smaller id first. Otherwise A holds row 1 and wants 2, B holds 2 and wants 1, and both wait for ever. That’s a **deadlock**. The database notices after a while, and throws one of them out.',
    ],
    used: 'Ticket sales, stock, bank accounts: wherever a crowd wants the same row, somebody queues them up. In the module’s project it’s a stock exchange, where all of them want the same share at the same moment.',
    example: `interface TankRepository extends JpaRepository<Tank, Long> {
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT t FROM Tank t WHERE t.id = :id")
  Optional<Tank> findAndLock(Long id);
}

@Service
class PumpService {
  private final TankRepository tanks;

  PumpService(TankRepository tanks) {
    this.tanks = tanks;
  }

  @Transactional
  public int pump(Long id, int litres) {
    Tank tank = tanks.findAndLock(id).orElseThrow();
    tank.take(litres);
    return tank.getLitres();
  }
}`,
    exampleGiven: [file('Tank.java', `@Entity
class Tank {
  @Id
  private Long id;
  private int litres;

  void take(int n) {
    if (litres < n) throw new IllegalStateException("Only " + litres + " left");
    litres = litres - n;
  }

  public int getLitres() { return litres; }
}
`)],
    visual: film('table: tank', ['id', 'litres', 'belongs to'], [{ key: 1, id: 1, litres: 100, 'belongs to': null }])
      .step([14, 16], 'Ada’s request asks for the row with a lock. It’s free, so Ada gets it.', { rows: [{ key: 1, id: 1, litres: 100, 'belongs to': 'Ada' }], hot: ['belongs to'] })
      .step([2, 3], 'Bo asks for the same row. There’s no answer yet, so Bo waits in this line.', { hot: ['belongs to'] })
      .step(17, 'Ada takes 70 litres. Nobody can get in between.', { rows: [{ key: 1, id: 1, litres: 30, 'belongs to': 'Ada' }], hot: ['litres'] })
      .step(19, 'Ada’s transaction ends. The number is saved, and the row is free.', { rows: [{ key: 1, id: 1, litres: 30, 'belongs to': null }], hot: ['belongs to'] })
      .step(16, 'Now Bo gets an answer, and it’s 30, not 100. Nobody had to start again.', { rows: [{ key: 1, id: 1, litres: 30, 'belongs to': 'Bo' }], hot: ['litres', 'belongs to'] })
      .done(),
    task: 'Write `findAndLock` in `BoatRepository`, and use it in both methods. Two bookings at the same moment should both succeed as long as there’s room. `move` takes people from one boat to another. Two moves in opposite directions must not get stuck, so always lock the boat with the smaller id first.',
    file: 'Harbour.java',
    starter: `interface BoatRepository extends JpaRepository<Boat, Long> {
}

@Service
class Harbour {
  private final BoatRepository boats;

  Harbour(BoatRepository boats) {
    this.boats = boats;
  }

  @Transactional
  public void book(Long id, int people) {
    Boat boat = boats.findById(id).orElseThrow();
    boat.board(people);
  }

  @Transactional
  public void move(Long from, Long to, int people) {
    Boat old = boats.findById(from).orElseThrow();
    Boat other = boats.findById(to).orElseThrow();
    old.leave(people);
    other.board(people);
  }
}
`,
    solution: `interface BoatRepository extends JpaRepository<Boat, Long> {
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT b FROM Boat b WHERE b.id = :id")
  Optional<Boat> findAndLock(Long id);
}

@Service
class Harbour {
  private final BoatRepository boats;

  Harbour(BoatRepository boats) {
    this.boats = boats;
  }

  @Transactional
  public void book(Long id, int people) {
    Boat boat = boats.findAndLock(id).orElseThrow();
    boat.board(people);
  }

  @Transactional
  public void move(Long from, Long to, int people) {
    boats.findAndLock(Math.min(from, to));
    boats.findAndLock(Math.max(from, to));
    Boat old = boats.findById(from).orElseThrow();
    Boat other = boats.findById(to).orElseThrow();
    old.leave(people);
    other.board(people);
  }
}
`,
    given: [file('Boat.java', `@Entity
class Boat {
  @Id
  private Long id;
  private int places;
  private int people;

  protected Boat() {}

  Boat(Long id, int places) {
    this.id = id;
    this.places = places;
  }

  void board(int n) {
    if (people + n > places) {
      throw new IllegalStateException("Only " + (places - people) + " places left");
    }
    people = people + n;
  }

  void leave(int n) {
    if (people < n) {
      throw new IllegalStateException("There are only " + people + " on board");
    }
    people = people - n;
  }

  public int getPeople() { return people; }
}
`), file('Pier.java', `@RestController
class Pier {
  private final Harbour harbour;
  private final BoatRepository boats;

  Pier(Harbour harbour, BoatRepository boats) {
    this.harbour = harbour;
    this.boats = boats;
    boats.save(new Boat(1L, 80));
    boats.save(new Boat(2L, 40));
  }

  @PostMapping("/boats/{id}")
  void book(@PathVariable Long id, @RequestParam int people) {
    harbour.book(id, people);
  }

  @PostMapping("/moves")
  void move(@RequestParam Long from, @RequestParam Long to, @RequestParam int people) {
    harbour.move(from, to, people);
  }

  @GetMapping("/boats/{id}")
  int people(@PathVariable Long id) {
    return boats.findById(id).orElseThrow().getPeople();
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  String no(IllegalStateException e) {
    return e.getMessage();
  }
}
`)],
    tests: [
      asks('People come on board, and change the boat', ['POST /boats/1?people=5', {}], ['POST /moves?from=1&to=2&people=2', {}], ['GET /boats/1', { body: 3 }], ['GET /boats/2', { body: 2 }], ['POST /boats/2?people=39', { status: 409 }]),
      {
        name: 'Two bookings at the same moment: both get in', hereOnly: true, run: t => t.atOnce({
          callers: [['Ada', u => u.http('POST', '/boats/1?people=3')], ['Bo', u => u.http('POST', '/boats/1?people=4')]],
          judge: ([a, b], u) => {
            if (a.status !== 200 || b.status !== 200) return 'There was room for both, but one of them was refused.'
            const people = u.http('GET', '/boats/1').body
            return people === 7 ? null : `3 and 4 people came on board, but the boat counts ${people}.`
          },
        }),
      },
      {
        name: 'The last places go to one of them', hereOnly: true, run: t => t.atOnce({
          callers: [['Ada', u => u.http('POST', '/boats/2?people=30')], ['Bo', u => u.http('POST', '/boats/2?people=20')]],
          judge: ([a, b], u) => ([a.status, b.status].sort().join() === '200,409' ? null : `There are 40 places. The answers for 30 and for 20 people were ${a.status} and ${b.status}, and the boat counts ${u.http('GET', '/boats/2').body}.`),
        }),
      },
      {
        name: 'There and back at the same moment, and nobody gets stuck', hereOnly: true, run: t => t.atOnce({
          start: u => { u.http('POST', '/boats/1?people=10'); u.http('POST', '/boats/2?people=10') },
          callers: [['Ada', u => u.http('POST', '/moves?from=1&to=2&people=3')], ['Bo', u => u.http('POST', '/moves?from=2&to=1&people=1')]],
          judge: (_, u) => { const [one, two] = [1, 2].map(id => u.http('GET', `/boats/${id}`).body); return one === 8 && two === 12 ? null : `Afterwards, there should be 8 and 12 people on board, but there are ${one} and ${two}.` },
        }),
      },
    ],
    hints: ['In the repository: `@Lock(LockModeType.PESSIMISTIC_WRITE)`, below it `@Query("SELECT b FROM Boat b WHERE b.id = :id")`, and then `Optional<Boat> findAndLock(Long id);`.', 'In `book`, one word changes: `boats.findAndLock(id)`. Nothing may read the boat before.', 'In `move`, begin with `boats.findAndLock(Math.min(from, to));` and `boats.findAndLock(Math.max(from, to));`. After that, both are yours, and you can fetch them as before.'],
    takeaway: 'If it’s rare, use a version. If there’s a crowd, use a lock: first lock, then look, be quick, and always in the same order.',
  },

  'spring-once': {
    mode: 'write',
    story: 'Cleo presses “Pay”, and the train enters a tunnel. The app waits, hears nothing, and sends the order again. Both of them had arrived. Cleo has one ticket, and has paid for two.',
    learn: [
      'If no answer comes, you can’t know whether the question got lost, or only the answer. So the app has to ask again. It’s your job to make sure that this does no harm.',
      'The trick: before the first try, the app thinks up a **key** for this order, and sends the same one each time. Many APIs use the header `Idempotency-Key` for it. Read it with `@RequestHeader("Idempotency-Key") String key`.',
      'Save the key together with the payment. If it’s already there, take no money, and give back the payment from the first time. For the app, both tries look the same.',
      'Looking first isn’t enough: two tries at the same moment both find nothing. The table has to refuse the second one, with `@Column(unique = true)` on the key. Then `save` throws a `DataIntegrityViolationException`, and the transaction is undone, together with the money.',
      'Catch it **outside** of the transaction, where the answer is written. In there, everything is spoilt after an error. Out here, you simply look up the payment that was faster.',
    ],
    used: 'Every payment API wants such a key, from the big card companies to your bank. Queues need it too, as most of them would rather deliver a message twice than not at all.',
    example: `@Entity
class Parcel {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(unique = true)
  private String slip;

  protected Parcel() {}
  Parcel(String slip) { this.slip = slip; }
}

@RestController
class Counter {
  private final ParcelRepository parcels;

  Counter(ParcelRepository parcels) {
    this.parcels = parcels;
  }

  @PostMapping("/parcels")
  Parcel send(@RequestHeader("Idempotency-Key") String slip) {
    Optional<Parcel> known = parcels.findBySlip(slip);
    if (known.isPresent()) {
      return known.get();
    }
    try {
      return parcels.save(new Parcel(slip));
    } catch (DataIntegrityViolationException e) {
      return parcels.findBySlip(slip).orElseThrow();
    }
  }
}`,
    exampleGiven: [file('ParcelRepository.java', `interface ParcelRepository extends JpaRepository<Parcel, Long> {
  Optional<Parcel> findBySlip(String slip);
}
`)],
    visual: film('table: parcel', ['id', 'slip'], [])
      .step([22, 28], 'The first try, with the slip `k7`. Nobody knows it, so the parcel is saved.', { rows: [{ key: 1, id: 1, slip: 'k7' }], fresh: [1], hot: ['slip'] })
      .step([22, 24], 'The answer gets lost, and the app asks again with `k7`. It’s known, so it gets the same parcel.', { rows: [{ key: 1, id: 1, slip: 'k7' }], hot: ['id', 'slip'] })
      .step(22, 'Now two tries with `k8` at the same moment. Both look, and both find nothing.')
      .step(28, 'One of them is faster, and its row is there.', { rows: [{ key: 1, id: 1, slip: 'k7' }, { key: 2, id: 2, slip: 'k8' }], fresh: [2], hot: ['slip'] })
      .step([5, 6], 'The other one wants to write `k8` as well. The table says no.', { hot: ['slip'] })
      .step([29, 30], 'It looks up who was faster, and gives back the same parcel. Nobody notices anything.', { hot: ['id'] })
      .done(),
    task: 'Make paying safe, however often the app asks. `Till.pay` gives back the payment that’s there if the key is known. The table refuses the same key twice, and `Counter` then answers with the payment that was faster.',
    file: 'Till.java',
    starter: `@Entity
class Payment {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String orderKey;
  private int cents;

  protected Payment() {}
  Payment(String orderKey, int cents) { this.orderKey = orderKey; this.cents = cents; }

  public Long getId() { return id; }
  public int getCents() { return cents; }
}

interface PaymentRepository extends JpaRepository<Payment, Long> {
  Optional<Payment> findByOrderKey(String orderKey);
}

@Service
class Till {
  private final PaymentRepository payments;
  private final WalletRepository wallets;

  Till(PaymentRepository payments, WalletRepository wallets) {
    this.payments = payments;
    this.wallets = wallets;
  }

  @Transactional
  public Payment pay(String key, String guest, int cents) {
    wallets.findById(guest).orElseThrow().take(cents);
    return payments.save(new Payment(key, cents));
  }
}

@RestController
class Counter {
  private final PaymentRepository payments;
  private final Till till;

  Counter(PaymentRepository payments, Till till) {
    this.payments = payments;
    this.till = till;
  }

  @PostMapping("/payments")
  Payment pay(@RequestHeader("Idempotency-Key") String key, @RequestParam String guest, @RequestParam int cents) {
    return till.pay(key, guest, cents);
  }
}
`,
    solution: `@Entity
class Payment {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(unique = true)
  private String orderKey;
  private int cents;

  protected Payment() {}
  Payment(String orderKey, int cents) { this.orderKey = orderKey; this.cents = cents; }

  public Long getId() { return id; }
  public int getCents() { return cents; }
}

interface PaymentRepository extends JpaRepository<Payment, Long> {
  Optional<Payment> findByOrderKey(String orderKey);
}

@Service
class Till {
  private final PaymentRepository payments;
  private final WalletRepository wallets;

  Till(PaymentRepository payments, WalletRepository wallets) {
    this.payments = payments;
    this.wallets = wallets;
  }

  @Transactional
  public Payment pay(String key, String guest, int cents) {
    Optional<Payment> known = payments.findByOrderKey(key);
    if (known.isPresent()) {
      return known.get();
    }
    wallets.findById(guest).orElseThrow().take(cents);
    return payments.save(new Payment(key, cents));
  }
}

@RestController
class Counter {
  private final PaymentRepository payments;
  private final Till till;

  Counter(PaymentRepository payments, Till till) {
    this.payments = payments;
    this.till = till;
  }

  @PostMapping("/payments")
  Payment pay(@RequestHeader("Idempotency-Key") String key, @RequestParam String guest, @RequestParam int cents) {
    try {
      return till.pay(key, guest, cents);
    } catch (DataIntegrityViolationException e) {
      return payments.findByOrderKey(key).orElseThrow();
    }
  }
}
`,
    given: [file('Wallet.java', `@Entity
class Wallet {
  @Id
  private String guest;
  private int cents;

  protected Wallet() {}

  Wallet(String guest, int cents) {
    this.guest = guest;
    this.cents = cents;
  }

  void take(int amount) {
    if (cents < amount) {
      throw new IllegalStateException("Not enough money");
    }
    cents = cents - amount;
  }

  public int getCents() { return cents; }
}

interface WalletRepository extends JpaRepository<Wallet, String> {}
`), file('WalletController.java', `@RestController
class WalletController {
  private final WalletRepository wallets;
  private final PaymentRepository payments;

  WalletController(WalletRepository wallets, PaymentRepository payments) {
    this.wallets = wallets;
    this.payments = payments;
    wallets.save(new Wallet("Cleo", 5000));
  }

  @GetMapping("/wallets/{guest}")
  int cents(@PathVariable String guest) {
    return wallets.findById(guest).orElseThrow().getCents();
  }

  @GetMapping("/payments/count")
  long count() {
    return payments.count();
  }
}
`)],
    tests: [
      asks('One order, one payment', ['POST /payments?guest=Cleo&cents=1800', { headers: { 'Idempotency-Key': 'k7' }, body: { id: 1, cents: 1800 } }], ['GET /wallets/Cleo', { body: 3200 }]),
      asks('The same order again costs nothing, and gets the same answer', ...[1, 2, 3].map(() => ['POST /payments?guest=Cleo&cents=1800', { headers: { 'Idempotency-Key': 'k7' }, body: { id: 1, cents: 1800 } }]), ['GET /wallets/Cleo', { body: 3200 }], ['GET /payments/count', { body: 1 }]),
      asks('Another key is another order', ['POST /payments?guest=Cleo&cents=1800', { headers: { 'Idempotency-Key': 'k7' } }], ['POST /payments?guest=Cleo&cents=1800', { headers: { 'Idempotency-Key': 'k8' }, has: { cents: 1800 } }], ['GET /wallets/Cleo', { body: 1400 }]),
      {
        name: 'Both tries at the same moment', hereOnly: true, run: t => {
          const pay = u => u.http('POST', '/payments?guest=Cleo&cents=1800', { headers: { 'Idempotency-Key': 'k7' } })
          return t.atOnce({
            callers: [['The first try', pay], ['the second try', pay]],
            judge: ([a, b], u) => {
              const [left, count] = [u.http('GET', '/wallets/Cleo').body, u.http('GET', '/payments/count').body]
              if (count !== 1) return `There should be one payment, but there are ${count}.`
              if (left !== 3200) return `There should be 3200 cents left, but there are ${left}.`
              return a.status === 200 && b.status === 200 && a.body.id === b.body.id ? null : `Both should get the same payment. The answers were ${a.status} and ${b.status}.`
            },
          })
        },
      },
    ],
    hints: ['In `pay`, look first: `Optional<Payment> known = payments.findByOrderKey(key);`, and if it’s there, `return known.get();`.', 'Now for the same moment: put `@Column(unique = true)` above `orderKey`. Then the table refuses the second one.', 'In `Counter`, wrap the call in `try`, and `catch (DataIntegrityViolationException e)`. There, `return payments.findByOrderKey(key).orElseThrow();`.'],
    takeaway: 'Whatever is sent over a network can arrive twice. Give each order a key, let the table refuse the second one, and answer as if nothing had happened.',
  },

  'spring-ledger': {
    mode: 'write',
    story: '“Yesterday, I had 50 euros in here. Today it’s 8.80.” The people at the lost property office look into the table. It says 8.80. Nobody can say why, as the table only knows what’s left.',
    learn: [
      'A balance is one number, and each change wipes out the one before. So don’t store it at all. Store every **movement**, and never change or delete one.',
      'Money never comes from nowhere. If Ada pays Bo 3.00, that’s two rows: −300 for Ada, and +300 for Bo. This is called **double entry**, and it’s more than 500 years old.',
      'All rows together make zero, always. If they don’t, something is broken, and you find out on the same evening, not after a year.',
      'What about money that somebody brings along? It comes from an account that you call `world`. That one may go below zero, nobody else may.',
      'The balance is what the rows add up to: `SELECT COALESCE(SUM(e.cents), 0) FROM Entry e WHERE e.account = :account`. Without any rows, `SUM` is `null`, and `COALESCE` turns that into 0.',
      'Somebody made a mistake? Then you write the opposite of it. The mistake stays readable, and so does its repair.',
      'Count in cents, with a `long`. A `double` thinks that 0.1 + 0.2 is 0.30000000000000004.',
    ],
    used: 'Banks, payment companies and every accounting program work like this. If you’ve ever wondered why a bank writes “correction” and takes money back, instead of deleting the wrong line: that’s why.',
    example: `@Entity
class Entry {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private Long transferId;
  private String account;
  private long cents;

  protected Entry() {}
  Entry(Long transferId, String account, long cents) {
    this.transferId = transferId;
    this.account = account;
    this.cents = cents;
  }
}

@Service
class PocketMoney {
  private final EntryRepository entries;

  PocketMoney(EntryRepository entries) {
    this.entries = entries;
  }

  @Transactional
  public void sunday(Long transferId) {
    entries.save(new Entry(transferId, "parents", -500));
    entries.save(new Entry(transferId, "Finn", 500));
  }
}`,
    exampleGiven: [file('EntryRepository.java', `interface EntryRepository extends JpaRepository<Entry, Long> {
  @Query("SELECT COALESCE(SUM(e.cents), 0) FROM Entry e WHERE e.account = :account")
  long balance(String account);
}
`)],
    visual: film('table: entry', ['transfer', 'account', 'cents'], [{ key: 1, transfer: 1, account: 'parents', cents: '−500' }, { key: 2, transfer: 1, account: 'Finn', cents: '+500' }])
      .step([25, 26], 'Last Sunday, 5.00 went from the parents to Finn. Two rows, and together they make zero.', { hot: ['cents'] })
      .step(25, 'The next Sunday. What the parents give is a new row, and the old ones stay as they are.', { rows: [{ key: 1, transfer: 1, account: 'parents', cents: '−500' }, { key: 2, transfer: 1, account: 'Finn', cents: '+500' }, { key: 3, transfer: 2, account: 'parents', cents: '−500' }], fresh: [3] })
      .step(26, 'And what Finn gets. Without this row, 5.00 would be gone, and the sum would tell.', { rows: [{ key: 1, transfer: 1, account: 'parents', cents: '−500' }, { key: 2, transfer: 1, account: 'Finn', cents: '+500' }, { key: 3, transfer: 2, account: 'parents', cents: '−500' }, { key: 4, transfer: 2, account: 'Finn', cents: '+500' }], fresh: [4] })
      .step(23, '`@Transactional` around both: either two rows or none. Half a movement can’t happen.')
      .step([5, 7], 'Finn’s balance is 500 + 500. It’s in no table, and still everybody can check it.', { off: [1, 3], hot: ['cents'] })
      .done(),
    task: 'Write the query for the `balance`. `move` writes the two rows of a transfer, and gives back its number. Nobody but `world` can spend more than there is: then throw an `IllegalStateException`. `undo` writes a new transfer with the opposite of each row.',
    file: 'Ledger.java',
    starter: `interface EntryRepository extends JpaRepository<Entry, Long> {
  List<Entry> findByTransferId(Long transferId);

  long balance(String account);
}

@Service
class Ledger {
  private final TransferRepository transfers;
  private final EntryRepository entries;

  Ledger(TransferRepository transfers, EntryRepository entries) {
    this.transfers = transfers;
    this.entries = entries;
  }

  @Transactional
  public Long move(String from, String to, long cents, String reason) {
    Transfer transfer = transfers.save(new Transfer(reason));

    return transfer.getId();
  }

  @Transactional
  public Long undo(Long id) {
    Transfer transfer = transfers.save(new Transfer("undo " + id));

    return transfer.getId();
  }
}
`,
    solution: `interface EntryRepository extends JpaRepository<Entry, Long> {
  List<Entry> findByTransferId(Long transferId);

  @Query("SELECT COALESCE(SUM(e.cents), 0) FROM Entry e WHERE e.account = :account")
  long balance(String account);
}

@Service
class Ledger {
  private final TransferRepository transfers;
  private final EntryRepository entries;

  Ledger(TransferRepository transfers, EntryRepository entries) {
    this.transfers = transfers;
    this.entries = entries;
  }

  @Transactional
  public Long move(String from, String to, long cents, String reason) {
    if (!from.equals("world") && entries.balance(from) < cents) {
      throw new IllegalStateException("Not enough money");
    }
    Transfer transfer = transfers.save(new Transfer(reason));
    entries.save(new Entry(transfer.getId(), from, -cents));
    entries.save(new Entry(transfer.getId(), to, cents));
    return transfer.getId();
  }

  @Transactional
  public Long undo(Long id) {
    Transfer transfer = transfers.save(new Transfer("undo " + id));
    for (Entry entry : entries.findByTransferId(id)) {
      entries.save(new Entry(transfer.getId(), entry.getAccount(), -entry.getCents()));
    }
    return transfer.getId();
  }
}
`,
    given: [file('Entry.java', `@Entity
class Entry {
${ID}  private Long transferId;
  private String account;
  private long cents;

  protected Entry() {}

  Entry(Long transferId, String account, long cents) {
    this.transferId = transferId;
    this.account = account;
    this.cents = cents;
  }

  public Long getTransferId() { return transferId; }
  public String getAccount() { return account; }
  public long getCents() { return cents; }
}

@Entity
class Transfer {
${ID}  private String reason;

  protected Transfer() {}

  Transfer(String reason) { this.reason = reason; }

  public Long getId() { return id; }
  public String getReason() { return reason; }
}

interface TransferRepository extends JpaRepository<Transfer, Long> {}
`), file('Office.java', `record Move(String from, String to, long cents, String reason) {}

@RestController
class Office {
  private final Ledger ledger;
  private final EntryRepository entries;

  Office(Ledger ledger, EntryRepository entries) {
    this.ledger = ledger;
    this.entries = entries;
  }

  @PostMapping("/transfers")
  Long move(@RequestBody Move move) {
    return ledger.move(move.from(), move.to(), move.cents(), move.reason());
  }

  @PostMapping("/transfers/{id}/undo")
  Long undo(@PathVariable Long id) {
    return ledger.undo(id);
  }

  @GetMapping("/accounts/{name}")
  long balance(@PathVariable String name) {
    return entries.balance(name);
  }

  @GetMapping("/entries")
  List<String> all() {
    return entries.findAll(Sort.by("id")).stream().map(e -> e.getTransferId() + " " + e.getAccount() + " " + e.getCents()).toList();
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  String no(IllegalStateException e) {
    return e.getMessage();
  }
}
`)],
    tests: [
      asks('Money comes from the world', ['POST /transfers', { send: { from: 'world', to: 'Ada', cents: 5000, reason: 'cash' }, body: 1 }], ['GET /accounts/Ada', { body: 5000 }], ['GET /accounts/world', { body: -5000 }], ['GET /accounts/Bo', { body: 0 }]),
      asks('Each transfer is two rows', ['POST /transfers', { send: { from: 'world', to: 'Ada', cents: 5000, reason: 'cash' } }], ['POST /transfers', { send: { from: 'Ada', to: 'Bo', cents: 300, reason: 'an umbrella' }, body: 2 }], ['GET /entries', { body: ['1 world -5000', '1 Ada 5000', '2 Ada -300', '2 Bo 300'] }]),
      asks('Nobody spends what isn’t there', ['POST /transfers', { send: { from: 'world', to: 'Ada', cents: 200, reason: 'cash' } }], ['POST /transfers', { send: { from: 'Ada', to: 'Bo', cents: 201, reason: 'a hat' }, status: 409 }], ['POST /transfers', { send: { from: 'Bo', to: 'Ada', cents: 1, reason: 'a joke' }, status: 409 }], ['GET /entries', { body: ['1 world -200', '1 Ada 200'] }]),
      asks('A mistake is not deleted, but undone', ['POST /transfers', { send: { from: 'world', to: 'Ada', cents: 900, reason: 'cash' } }], ['POST /transfers', { send: { from: 'Ada', to: 'Bo', cents: 900, reason: 'the wrong one' } }], ['POST /transfers/2/undo', { body: 3 }], ['GET /accounts/Ada', { body: 900 }], ['GET /entries', { that: ({ body }) => (body?.length !== 6 ? `There should be 6 rows, but there are ${body?.length}.` : body.slice(4).sort().join() === '3 Ada 900,3 Bo -900' ? null : `The last two rows should give 900 back to Ada, and take 900 from Bo. They are “${body.slice(4).join('” and “')}”.`) }]),
    ],
    hints: ['The query is in the text on the left. It goes above `long balance(String account);`, as `@Query("SELECT COALESCE(SUM(e.cents), 0) FROM Entry e WHERE e.account = :account")`.', 'In `move`, look first: `if (!from.equals("world") && entries.balance(from) < cents)`. Then two times `entries.save(new Entry(transfer.getId(), …))`, with `-cents` for the one who gives.', 'In `undo`, go through `entries.findByTransferId(id)`, and save a new `Entry` for each: the same account, but `-entry.getCents()`.'],
    takeaway: 'Write down what has happened, not what’s left. Then you can always say why, and a sum of zero proves that nothing got lost.',
  },

  'spring-fault-pool': {
    mode: 'incident',
    home: 'tickets',
    story: 'Monday, five past eight. The ticket app answers nobody any more. Even the timetable, which only reads three rows, shows an error after half a minute. The processor is bored, at three per cent, and so is the database. A restart helps for exactly two minutes.',
    log: `2026-07-06T08:05:29.610Z  WARN 1 --- [l-1:housekeeper] com.zaxxer.hikari.pool.ProxyLeakTask     : Connection leak detection triggered for conn1: url=jdbc:h2:file:/srv/data/tickets user=SA on thread http-nio-8080-exec-1, stack trace follows

java.lang.Exception: Apparent connection leak detected
    at com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:127)
    at org.hibernate.engine.jdbc.connections.internal.DataSourceConnectionProvider.getConnection(DataSourceConnectionProvider.java:149)
    ... 17 more lines of Java, Spring and Tomcat
    at com.example.tickets.TicketController.buy(TicketController.java:15)
    at java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
    at java.base/java.lang.reflect.Method.invoke(Method.java:580)
    ... 41 more lines of Java, Spring and Tomcat

(nine more of these)

2026-07-06T08:05:41.014Z  WARN 1 --- [io-8080-exec-11] org.hibernate.orm.jdbc.error             : HHH000247: ErrorCode: 0, SQLState: null
2026-07-06T08:05:41.014Z  WARN 1 --- [io-8080-exec-11] org.hibernate.orm.jdbc.error             : HikariPool-1 - Connection is not available, request timed out after 30000ms (total=10, active=10, idle=0, waiting=0)
2026-07-06T08:05:41.021Z ERROR 1 --- [io-8080-exec-11] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] in context with path [] threw exception [Request processing failed: org.springframework.transaction.CannotCreateTransactionException: Could not open JPA EntityManager for transaction] with root cause

java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms (total=10, active=10, idle=0, waiting=0)
    at com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:714)
    at com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:184)
    ... 20 more lines of Java, Spring and Tomcat
    at com.example.tickets.$Proxy131.findAll(Unknown Source)
    at com.example.tickets.TimetableController.all(TimetableController.java:13)
    at java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
    at java.base/java.lang.reflect.Method.invoke(Method.java:580)
    ... 41 more lines of Java, Spring and Tomcat

$ jcmd 1 Thread.print

"http-nio-8080-exec-1" #33 [41] daemon prio=5 os_prio=0 cpu=16.76ms elapsed=128.24s tid=0x00007f0e32a25d20 nid=41 waiting on condition  [0x00007f0e20e8c000]
   java.lang.Thread.State: TIMED_WAITING (sleeping)
    at java.lang.Thread.sleep0(java.base@21.0.13.1/Native Method)
    at java.lang.Thread.sleep(java.base@21.0.13.1/Thread.java:509)
    at com.example.tickets.Bank.charge(Bank.java:18)
    at com.example.tickets.TicketService.buy(TicketService.java:18)
    ... 12 more lines of Java, Spring and Tomcat
    at com.example.tickets.TicketController.buy(TicketController.java:15)
    ... 46 more lines of Java, Spring and Tomcat`,
    find: {
      ask: 'The timetable complains, but it isn’t to blame. At the end, somebody asked the app what each thread is doing right now. Which line of **your** code has a connection, and is waiting for something that isn’t the database? Click it.',
      line: [34, 35],
      leads: 18,
      right: 'Yes. `buy` got a connection when its transaction began. Now it’s standing in line 18, where it talks to the bank, and the connection is just lying there. Ten customers do that, and the pool is empty.',
      wrong: {
        1: 'Good, that’s the trail! Somebody has had a connection for more than 20 seconds. Who, and what for?',
        '3-6': 'That’s how the connection was borrowed. These lines belong to the pool and to Hibernate.',
        7: 'Very close. This request has **taken** the connection. What’s it doing with it, all that time? The end of the log says so.',
        12: 'Ten warnings, and the pool has ten connections. So all of them are gone. Who has them?',
        '14-16': 'Those are the victims. All ten connections are lent out, and the timetable has waited 30 seconds for one. Who has them?',
        '18-22': 'It didn’t get a connection. That’s the consequence. You’re looking for the one who doesn’t give theirs back.',
        23: 'This is where the timetable asks for its rows. It’s only next in the queue. Who’s in front of it?',
        28: 'With this command, you ask a running app what each of its threads is doing. It’s called a **thread dump**. The answer is below.',
        30: 'That’s the name of the thread, and it’s the same one as in the warning at the top. What is it doing?',
        31: 'It’s asleep, so it isn’t computing anything. That’s why the processor is bored. In which of your lines?',
        '32-33': 'It’s waiting. These two lines belong to Java. Your own code is right below.',
        37: 'That’s where the request came in. Go two steps further up: the topmost line is where it is now.',
      },
      otherwise: 'Look at the lowest part, below `jcmd`. The topmost line of your own code says where the thread is standing.',
    },
    learn: [
      'Opening a connection to the database is slow, so an app keeps a few of them open and lends them out. That’s the **pool**. It’s called HikariCP here, and it has 10.',
      '`total=10, active=10, idle=0`: all ten are lent out. Whoever comes now waits, up to 30 seconds, and then gives up. That’s why **every** page fails, even the most harmless one. The one that complains is hardly ever the one that’s to blame.',
      'Who has them? `@Transactional` borrows one connection for the whole method. In `buy`, that includes the call to the bank. On other days it takes 80 ms, and nobody notices. Today it takes 45 seconds, so ten customers are enough.',
      'When an app hangs, take a **thread dump** with `jcmd 1 Thread.print`. The 1 is the number of the process. It shows the line in which each thread is standing right now. Take a second one ten seconds later: whoever is still in the same line is stuck there.',
      'So: **no slow call inside of a transaction**. Take the seat, and end the transaction. Talk to the bank, without any connection. Then begin a new one, and write down how it went.',
      'For a few lines, there’s `TransactionTemplate`. Ask for it in the constructor. `tx.execute(status -> hold(tripId, guest))` runs the method in a transaction and gives back its result, and `tx.executeWithoutResult(status -> …)` is for methods without one.',
      'Between the two, the ticket has to say that it’s not paid yet. That’s what `WAITING` is for. If the bank says no, the seat goes back, and the ticket is deleted.',
      'One more thing keeps connections: by default, Spring holds one until the whole answer is sent. This app has already switched that off, with `spring.jpa.open-in-view=false`.',
    ],
    errors: [
      { name: 'CannotCreateTransactionException', says: 'Could not open JPA EntityManager for transaction', means: 'A transaction should begin, but there’s no connection. Either the pool is empty, or the database can’t be reached.', fix: 'Read the last “Caused by”. With “request timed out” and `active=10`, look for whoever keeps them. With “Connection refused”, look for the database.' },
      { name: 'SQLTransientConnectionException', says: 'HikariPool-1 - Connection is not available, request timed out after 30000ms', means: 'All connections are lent out, and none came back in time.', fix: 'Take slow calls out of transactions. Only then think about `maximum-pool-size`: a bigger pool is just full a bit later.' },
      { name: 'UnexpectedRollbackException', says: 'Transaction silently rolled back because it has been marked as rollback-only', means: 'A method that had joined the transaction failed. You caught the error and went on, but it was already spoilt.', fix: 'Let the exception go. If the inner part may fail, give it a transaction of its own with `REQUIRES_NEW`.' },
      { name: 'IllegalTransactionStateException', says: 'No existing transaction found for transaction marked with propagation \'mandatory\'', means: 'Somebody calls a method alone that’s only half of a job.', fix: 'Put `@Transactional` above the method that does the whole job.' },
      { name: 'CannotAcquireLockException', says: 'Timeout trying to lock table "BOAT"', means: 'A row belongs to somebody else, for too long. In Postgres it’s also what you read after a deadlock.', fix: 'Lock rows in the same order everywhere, and end transactions quickly. Look for a `REQUIRES_NEW` that wants the row of its own caller.' },
      { name: 'ObjectOptimisticLockingFailureException', says: 'Row was already updated or deleted by another transaction', means: 'Two people had the same object, and the other one was faster. `@Version` has noticed.', fix: 'Answer with a 409, or try the whole thing once more from the start, with fresh data.' },
    ],
    task: 'Change `buy`, so that nobody holds a connection while the bank is thinking. Take the seat first, then charge the card, and then mark the ticket as paid. If the card is refused, the seat is free again and the ticket is gone. If the trip is full, the bank isn’t even asked.',
    file: 'TicketService.java',
    starter: `@Service
class TicketService {
  private final TripRepository trips;
  private final TicketRepository tickets;
  private final Bank bank;

  TicketService(TripRepository trips, TicketRepository tickets, Bank bank) {
    this.trips = trips;
    this.tickets = tickets;
    this.bank = bank;
  }

  @Transactional
  public Ticket buy(Long tripId, String guest) {
    Trip trip = trips.findById(tripId).orElseThrow();
    trip.takeSeat();
    Ticket ticket = tickets.save(new Ticket(tripId, guest, trip.getCents()));
    bank.charge(guest, ticket.getCents());
    ticket.paid();
    return ticket;
  }
}
`,
    solution: `@Service
class TicketService {
  private final TripRepository trips;
  private final TicketRepository tickets;
  private final Bank bank;
  private final TransactionTemplate tx;

  TicketService(TripRepository trips, TicketRepository tickets, Bank bank, TransactionTemplate tx) {
    this.trips = trips;
    this.tickets = tickets;
    this.bank = bank;
    this.tx = tx;
  }

  public Ticket buy(Long tripId, String guest) {
    Ticket ticket = tx.execute(status -> hold(tripId, guest));
    try {
      bank.charge(guest, ticket.getCents());
    } catch (CardRefused e) {
      tx.executeWithoutResult(status -> giveBack(ticket));
      throw e;
    }
    return tx.execute(status -> finish(ticket.getId()));
  }

  private Ticket hold(Long tripId, String guest) {
    Trip trip = trips.findById(tripId).orElseThrow();
    trip.takeSeat();
    return tickets.save(new Ticket(tripId, guest, trip.getCents()));
  }

  private Ticket finish(Long id) {
    Ticket ticket = tickets.findById(id).orElseThrow();
    ticket.paid();
    return ticket;
  }

  private void giveBack(Ticket ticket) {
    trips.findById(ticket.getTripId()).orElseThrow().giveSeatBack();
    tickets.deleteById(ticket.getId());
  }
}
`,
    given: [file('Trip.java', `@Entity
class Trip {
  @Id
  private Long id;
  private String destination;
  private int cents;
  private int seats;

  protected Trip() {}

  Trip(Long id, String destination, int cents, int seats) {
    this.id = id;
    this.destination = destination;
    this.cents = cents;
    this.seats = seats;
  }

  void takeSeat() {
    if (seats == 0) {
      throw new IllegalStateException("This trip is full");
    }
    seats--;
  }

  void giveSeatBack() { seats++; }

  public Long getId() { return id; }
  public String getDestination() { return destination; }
  public int getCents() { return cents; }
  public int getSeats() { return seats; }
}

interface TripRepository extends JpaRepository<Trip, Long> {}
`), file('Ticket.java', `enum TicketState { WAITING, PAID }

@Entity
class Ticket {
${ID}  private Long tripId;
  private String guest;
  private int cents;
  @Enumerated(EnumType.STRING)
  private TicketState state = TicketState.WAITING;

  protected Ticket() {}

  Ticket(Long tripId, String guest, int cents) {
    this.tripId = tripId;
    this.guest = guest;
    this.cents = cents;
  }

  void paid() { state = TicketState.PAID; }

  public Long getId() { return id; }
  public Long getTripId() { return tripId; }
  public String getGuest() { return guest; }
  public int getCents() { return cents; }
  public TicketState getState() { return state; }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {}
`), file('Bank.java', `class CardRefused extends RuntimeException {
  CardRefused(String message) { super(message); }
}

/** Stands in for the real bank, which sits at the other end of a long cable. */
@Component
class Bank {
  private final int answersAfterMs;
  private final List<String> calls = new ArrayList<>();

  Bank(@Value("\${bank.answers-after-ms:80}") int answersAfterMs) {
    this.answersAfterMs = answersAfterMs;
  }

  void charge(String guest, int cents) {
    calls.add(guest + " " + cents);
    try {
      Thread.sleep(answersAfterMs);
    } catch (InterruptedException e) {
      throw new IllegalStateException(e);
    }
    if (guest.equals("Bo")) {
      throw new CardRefused("The card of Bo was refused");
    }
  }

  List<String> calls() { return calls; }
}
`), file('TimetableController.java', `@RestController
class TimetableController {
  private final TripRepository trips;

  TimetableController(TripRepository trips) {
    this.trips = trips;
    trips.save(new Trip(1L, "Calder", 1850, 80));
    trips.save(new Trip(2L, "Westry", 2400, 1));
  }

  @GetMapping("/trips")
  List<Trip> all() {
    return trips.findAll(Sort.by("id"));
  }
}
`), file('TicketController.java', `@RestController
class TicketController {
  private final TicketService service;
  private final TicketRepository tickets;
  private final Bank bank;

  TicketController(TicketService service, TicketRepository tickets, Bank bank) {
    this.service = service;
    this.tickets = tickets;
    this.bank = bank;
  }

  @PostMapping("/trips/{id}/tickets")
  Ticket buy(@PathVariable Long id, @RequestParam String guest) {
    return service.buy(id, guest);
  }

  @GetMapping("/tickets")
  List<Ticket> all() {
    return tickets.findAll(Sort.by("id"));
  }

  @GetMapping("/bank")
  List<String> calls() {
    return bank.calls();
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.PAYMENT_REQUIRED)
  String refused(CardRefused e) {
    return e.getMessage();
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.CONFLICT)
  String full(IllegalStateException e) {
    return e.getMessage();
  }
}
`), file('application.properties', `# Give the connection back when the transaction is over, not when the answer is sent.
spring.jpa.open-in-view=false
# Tell us who keeps one for longer than 20 seconds.
spring.datasource.hikari.leak-detection-threshold=20000
`)],
    alarm: [['POST /trips/1/tickets?guest=Ada'], ['GET /trips']],
    crowd: 10,
    threads: 1,
    slow: { 'bank.answers-after-ms': 45000 },
    tests: [
      asks('Buying a ticket still works', ['POST /trips/1/tickets?guest=Ada', { body: { id: 1, tripId: 1, guest: 'Ada', cents: 1850, state: 'PAID' } }], ['GET /tickets', { has: [{ guest: 'Ada', state: 'PAID' }] }], ['GET /trips', { has: [{ id: 1, seats: 79 }, { id: 2, seats: 1 }] }]),
      {
        name: 'The timetable answers, even while the bank is thinking',
        settings: { 'bank.answers-after-ms': '3000', 'spring.datasource.hikari.maximum-pool-size': '1', 'spring.datasource.hikari.connection-timeout': '1000' },
        run: async t => {
          const [bought, page] = await t.meanwhile(['POST', '/trips/1/tickets?guest=Ada'], [['GET', '/trips']])
          t.assert.ok(page.status === 200, `There’s one connection, and Ada is buying a ticket. Somebody else asks for the timetable, and gets a ${page.status}: Ada still has the connection, while the bank is thinking.`)
          t.assert.equal(bought.status, 200, 'the status for Ada')
        },
      },
      asks('A refused card gives the seat back', ['POST /trips/2/tickets?guest=Bo', { status: 402 }], ['GET /trips', { has: [{ id: 1, seats: 80 }, { id: 2, seats: 1 }] }], ['GET /tickets', { body: [] }]),
      asks('If the trip is full, the bank isn’t asked', ['POST /trips/2/tickets?guest=Ada', {}], ['POST /trips/2/tickets?guest=Cleo', { status: 409 }], ['GET /bank', { body: ['Ada 2400'] }]),
    ],
    hints: ['Take `@Transactional` away from `buy`, and ask for a `TransactionTemplate tx` in the constructor. Then cut the method into three parts: before the bank, the bank, and after it.', 'Before: `Ticket ticket = tx.execute(status -> hold(tripId, guest));`, where `hold` takes the seat and saves the ticket. After: load the ticket **again** with `findById`, inside the second transaction, and call `paid()` there.', 'Put `try` around `bank.charge`, and `catch (CardRefused e)`. There, a third transaction gives the seat back and deletes the ticket. Then `throw e;`, so that the guest hears about it.'],
    takeaway: 'A transaction holds a connection, and there are only ten. Whatever is slow belongs before it or after it, never inside.',
    after: {
      first: 'Restart, and people can use the app again for two minutes. That’s time enough to switch off what’s slow: sell no tickets for the moment, but show the timetable. Don’t just make the pool bigger. With 50 connections, it would have been full a bit later, and the database busier.',
      never: 'Give every call to another server a short timeout, two seconds instead of 45. Keep the leak detection switched on. Let an alarm ring when no connection has been free for ten seconds. And if the app dies between the two transactions, a ticket stays `WAITING`: a small job should ask the bank about those every few minutes.',
    },
  },
}
