// Other answers than ours, for "Many people at once". Each is [item, language, what's different,
// changes], and changes are [what to replace in our answer, by what].
//
// RIGHT has other ways that also work, so nobody may be told that they're wrong.
// WRONG has mistakes that only show if two people come at the same moment. `true` at the end marks one
// that takes a few nanoseconds, so real threads may never show it here.
const whole = (item, language, what, code) => [item, language, what, [[/^[\s\S]*$/, code]]]

export const RIGHT = [
  whole('design-race', 'java', 'putIfAbsent', `class Seats {
  private final Map<String, String> names = new ConcurrentHashMap<>();
  void book(String seat, String name) {
    if (names.putIfAbsent(seat, name) != null) throw new IllegalStateException("Taken");
  }
  String who(String seat) { return names.get(seat); }
  int sold() { return names.size(); }
}`),
  whole('design-race', 'java', 'lock and counter', `class Seats {
  private final Map<String, String> names = new HashMap<>();
  private final Lock lock = new ReentrantLock();
  private int sold = 0;
  void book(String seat, String name) {
    lock.lock();
    try {
      if (names.containsKey(seat)) throw new IllegalStateException("Taken");
      names.put(seat, name);
      sold++;
    } finally { lock.unlock(); }
  }
  String who(String seat) { lock.lock(); try { return names.get(seat); } finally { lock.unlock(); } }
  int sold() { lock.lock(); try { return sold; } finally { lock.unlock(); } }
}`),
  whole('design-race', 'java', 'compute with atomic count', `class Seats {
  private final ConcurrentHashMap<String, String> names = new ConcurrentHashMap<>();
  private final AtomicInteger sold = new AtomicInteger();
  void book(String seat, String name) {
    names.compute(seat, (s, was) -> {
      if (was != null) throw new IllegalStateException("Taken");
      sold.incrementAndGet();
      return name;
    });
  }
  String who(String seat) { return names.get(seat); }
  int sold() { return sold.get(); }
}`),
  ['design-race', 'js', 'a note before the first await', [["if (!await this.#table.add(seat, name)) throw new Error(`Seat ${seat} is taken`)", "if (this.#busy.has(seat)) throw new Error('Taken')\n    this.#busy.add(seat)\n    await this.#table.put(seat, name)"], ['  #table = new SeatTable()', '  #table = new SeatTable()\n  #busy = new Set()']]],
  ['design-race', 'js', 'one after the other', [["if (!await this.#table.add(seat, name)) throw new Error(`Seat ${seat} is taken`)", "const mine = this.#last.then(async () => {\n      if (await this.#table.get(seat)) throw new Error('Taken')\n      await this.#table.put(seat, name)\n    })\n    this.#last = mine.catch(() => {})\n    return mine"], ['  #table = new SeatTable()', '  #table = new SeatTable()\n  #last = Promise.resolve()']]],
  ['design-locks', 'java', 'one lock for all', [['  void transfer(', '  synchronized void transfer('], ['    synchronized (first) {\n      synchronized (second) {', '    {\n      {']]],
  ['design-locks', 'java', 'higher number first', [['from.number() < to.number() ? from : to', 'from.number() > to.number() ? from : to']]],
  ['design-locks', 'java', 'locks in the accounts', [['  private int cents;\n', '  private int cents;\n  final ReentrantLock lock = new ReentrantLock();\n'], ['    synchronized (first) {\n      synchronized (second) {', '    first.lock.lock();\n    try {\n      second.lock.lock();\n      try {'], ['        to.change(cents);\n      }\n    }', '        to.change(cents);\n      } finally { second.lock.unlock(); }\n    } finally { first.lock.unlock(); }']]],
  ['design-locks', 'js', 'one lock for all', [['await first.lock.run(() => second.lock.run(async () => {', 'await this.#lock.run(() => (async () => {'], ['    }))\n', '    })())\n'], ['class Bank {', 'class Bank {\n  #lock = new Lock()']]],
  ['design-locks', 'js', 'sorted array', [['from.number < to.number ? [from, to] : [to, from]', '[from, to].sort((a, b) => a.number - b.number)']]],
  ['design-hold', 'java', 'compute', [[/ {2}synchronized void hold[\s\S]*?\n {2}\}\n/, '  void hold(String seat, String who) {\n    long now = clock.now();\n    holds.compute(seat, (s, was) -> {\n      if (was != null && now < was.until() && !was.who().equals(who)) throw new IllegalStateException("Held");\n      return new Hold(who, now + 600);\n    });\n  }\n'], ['new HashMap<>()', 'new ConcurrentHashMap<>()'], ['synchronized boolean isFree', 'boolean isFree'], [/ {2}synchronized void release[\s\S]*?\n {2}\}\n/, '  void release(String seat, String who) {\n    holds.computeIfPresent(seat, (s, was) -> was.who().equals(who) ? null : was);\n  }\n']]],
  ['design-hold', 'js', 'two maps', [['this.#holds.set(seat, { who, until: this.#clock.now() + TEN_MINUTES })', 'this.#holds.set(seat, { who, until: this.#clock.now() + 600 })']]],
  whole('design-lru', 'java', 'access order', `class MapDrawer {
  private final Map<String, String> maps;
  MapDrawer(int size) {
    maps = new LinkedHashMap<>(16, 0.75f, true) {
      @Override
      protected boolean removeEldestEntry(Map.Entry<String, String> eldest) {
        return size() > size;
      }
    };
  }
  synchronized void put(String line, String map) { maps.put(line, map); }
  synchronized String get(String line) { return maps.get(line); }
}`),
  whole('design-lru', 'java', 'synchronizedMap', `class MapDrawer {
  private final Map<String, String> maps;
  MapDrawer(int size) {
    maps = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
      @Override
      protected boolean removeEldestEntry(Map.Entry<String, String> eldest) {
        return size() > size;
      }
    });
  }
  void put(String line, String map) { maps.put(line, map); }
  String get(String line) { return maps.get(line); }
}`),
  whole('design-lru', 'java', 'linked by hand', `class MapDrawer {
  private static class Node { String line; String map; Node before; Node after; }
  private final int size;
  private final Map<String, Node> nodes = new HashMap<>();
  private final Node head = new Node();
  private final Node tail = new Node();
  MapDrawer(int size) { this.size = size; head.after = tail; tail.before = head; }
  private void out(Node n) { n.before.after = n.after; n.after.before = n.before; }
  private void in(Node n) { n.before = tail.before; n.after = tail; n.before.after = n; tail.before = n; }
  synchronized String get(String line) { Node n = nodes.get(line); if (n == null) return null; out(n); in(n); return n.map; }
  synchronized void put(String line, String map) {
    Node n = nodes.get(line);
    if (n == null) { n = new Node(); n.line = line; nodes.put(line, n); } else { out(n); }
    n.map = map;
    in(n);
    if (nodes.size() > size) { Node old = head.after; out(old); nodes.remove(old.line); }
  }
}`),
  whole('design-lru', 'js', 'an array', `class MapDrawer {
  #size
  #maps = []
  constructor(size) { this.#size = size }
  put(line, map) {
    this.#maps = [...this.#maps.filter(m => m.line !== line), { line, map }].slice(-this.#size)
  }
  get(line) {
    const found = this.#maps.find(m => m.line === line)
    if (!found) return null
    this.put(line, found.map)
    return found.map
  }
}
module.exports = { MapDrawer }`),
  whole('design-limiter', 'java', 'compute per visitor', `interface Clock {
  long now();
}
class RateLimiter {
  private final int limit;
  private final int seconds;
  private final Clock clock;
  private final Map<String, List<Long>> requests = new ConcurrentHashMap<>();
  RateLimiter(int limit, int seconds, Clock clock) { this.limit = limit; this.seconds = seconds; this.clock = clock; }
  boolean allows(String who) {
    long now = clock.now();
    AtomicBoolean yes = new AtomicBoolean();
    requests.compute(who, (w, old) -> {
      List<Long> times = new ArrayList<>(old == null ? List.of() : old);
      times.removeIf(t -> t <= now - seconds);
      if (times.size() < limit) { times.add(now); yes.set(true); }
      return times;
    });
    return yes.get();
  }
}`),
  whole('design-limiter', 'java', 'lock per visitor', `interface Clock {
  long now();
}
class RateLimiter {
  private final int limit;
  private final int seconds;
  private final Clock clock;
  private final Map<String, Deque<Long>> requests = new ConcurrentHashMap<>();
  RateLimiter(int limit, int seconds, Clock clock) { this.limit = limit; this.seconds = seconds; this.clock = clock; }
  boolean allows(String who) {
    Deque<Long> times = requests.computeIfAbsent(who, w -> new ArrayDeque<>());
    synchronized (times) {
      long now = clock.now();
      while (!times.isEmpty() && times.peekFirst() <= now - seconds) times.pollFirst();
      if (times.size() >= limit) return false;
      times.addLast(now);
      return true;
    }
  }
}`),
  ['design-m4-build', 'java', 'money back instead', [[/ {2}\/\*\* Charges for a hold[\s\S]*$/, `  /** Charges first, and gives the money back if it took too long. */
  Ticket pay(int id) {
    Hold hold = beginPaying(id);
    int total = cents * hold.seats().size();
    try {
      payments.charge(hold.who(), total);
    } catch (RuntimeException e) {
      synchronized (this) { busy.remove(id); }
      throw e;
    }
    boolean inTime;
    synchronized (this) {
      busy.remove(id);
      inTime = !hold.isOver(clock.now());
      if (inTime) { holds.remove(id); sold.addAll(hold.seats()); }
    }
    if (!inTime) {
      payments.refund(hold.who(), total);
      throw new IllegalStateException("The bank took too long. You have your money back.");
    }
    return new Ticket(hold.who(), hold.seats(), total);
  }

  private final Set<Integer> busy = new HashSet<>();

  private synchronized Hold beginPaying(int id) {
    Hold hold = holds.get(id);
    if (hold == null || hold.isOver(clock.now()) || !busy.add(id)) throw new IllegalStateException("Nothing to pay");
    return hold;
  }
}
`]]],
  ['design-m4-build', 'java', 'explicit locks', [[/synchronized /g, ''], ['  private int lastId = 0;', '  private int lastId = 0;\n  private final ReentrantLock lock = new ReentrantLock();\n  private <T> T alone(Supplier<T> work) { lock.lock(); try { return work.get(); } finally { lock.unlock(); } }'], ['  List<String> free() {', '  List<String> free() { return alone(this::freeNow); }\n  private List<String> freeNow() {'], ['  Hold hold(String who, List<String> wanted) {', '  Hold hold(String who, List<String> wanted) { return alone(() -> holdNow(who, wanted)); }\n  private Hold holdNow(String who, List<String> wanted) {'], ['Hold hold = beginPaying(id);', 'Hold hold = alone(() -> beginPaying(id));'], ['      putBack(hold);', '      alone(() -> { putBack(hold); return null; });'], ['    sell(hold);', '    alone(() -> { sell(hold); return null; });']]],
  ['design-m4-build', 'js', 'money back instead', [[/ {2}\/\*\* Charges for a hold[\s\S]*$/, `  async pay(id) {
    const hold = this.#holds.get(id)
    if (!hold || hold.isOver(this.#clock.now()) || this.#paying.has(id)) throw new Error('Nothing to pay')
    this.#paying.set(id, { seats: [] })
    const total = this.#cents * hold.seats.length
    try { await this.#payments.charge(hold.who, total) } finally { this.#paying.delete(id) }
    if (hold.isOver(this.#clock.now())) {
      await this.#payments.refund(hold.who, total)
      throw new Error('The bank took too long. You have your money back.')
    }
    this.#holds.delete(id)
    hold.seats.forEach(seat => this.#sold.add(seat))
    return new Ticket(hold.who, hold.seats, total)
  }
}

module.exports = { Cinema }
`]]],
  ['design-m4-build', 'js', 'hold is async', [['  hold(who, seats) {', '  async hold(who, seats) {']]],
  ['design-m4-t1', 'java', 'synchronized', [['private final AtomicInteger last = new AtomicInteger();', 'private int last = 0;'], ['  int next() {\n    return last.incrementAndGet();', '  synchronized int next() {\n    return ++last;'], ['  int last() {\n    return last.get();', '  synchronized int last() {\n    return last;']]],
  ['design-m4-t1', 'java', 'updateAndGet', [['last.incrementAndGet()', 'last.updateAndGet(n -> n + 1)']]],
  ['design-m4-t2', 'java', 'counted keys', [['UUID.randomUUID().toString()', '"key-" + ++count'], ['  private final Clock clock;', '  private int count = 0;\n  private final Clock clock;']]],
  ['design-m4-t3', 'java', 'synchronized', [['new ConcurrentHashMap<>()', 'new HashMap<>()'], ['  String order(String id, String dish) {\n    return plates.computeIfAbsent(id, i -> kitchen.cook(dish));', '  synchronized String order(String id, String dish) {\n    String plate = plates.get(id);\n    if (plate == null) {\n      plate = kitchen.cook(dish);\n      plates.put(id, plate);\n    }\n    return plate;']]],
  ['design-m4-t4', 'java', 'two lists', [[/^[\s\S]*$/, 'class Course {\n  private final int places;\n  private final Set<String> in = new LinkedHashSet<>();\n  private final Deque<String> line = new ArrayDeque<>();\n  Course(int places) { this.places = places; }\n  synchronized boolean join(String who) {\n    if (in.contains(who) || line.contains(who)) throw new IllegalStateException("Already");\n    if (in.size() < places) { in.add(who); return true; }\n    line.add(who);\n    return false;\n  }\n  synchronized void leave(String who) {\n    if (in.remove(who) && !line.isEmpty()) in.add(line.poll());\n    else line.remove(who);\n  }\n  synchronized List<String> members() { return new ArrayList<>(in); }\n  synchronized List<String> waiting() { return new ArrayList<>(line); }\n}']]],
  ['design-names', 'java', 'BigInteger-free powers', [['int length = 1;\n    for (long names = BASE; names < many; names *= BASE) length++;\n    return length;', 'long names = 1;\n    int length = 0;\n    do {\n      names *= BASE;\n      length++;\n    } while (names < many);\n    return length;']]],
  ['design-names', 'js', 'only strings', [['  for (const sign of name) {', '  for (const sign of name.split(\'\')) {']]],
  ['design-m5-build', 'java', 'counts under a lock', [['  @Query("UPDATE Link l SET l.visits = l.visits + 1 WHERE l.id = :id")\n  void countVisit(long id);', '  @Query("UPDATE Link SET visits = 1 + visits WHERE id = ?1")\n  int countVisit(long id);']]],
  ['design-m5-build', 'js', 'catches the error of the database', [[' ON CONFLICT (code) DO NOTHING RETURNING *', ' RETURNING *'], ["    const { rows } = await this.#db.query(\n      'INSERT", "    const { rows } = await this.#answered(\n      'INSERT"], ['  async find(code) {', "  async #answered(...query) {\n    try {\n      return await this.#db.query(...query)\n    } catch (err) {\n      if (err.code === '23505') return { rows: [] }\n      throw err\n    }\n  }\n\n  async find(code) {"]]],
  ['design-stateless', 'java', 'no empty take', [['    if (things.isEmpty()) throw', '    if (things.size() == 0) throw']]],
]

export const WRONG = [
  ['design-race', 'java', 'book without the lock', [['synchronized void book', 'void book']]],
  ['design-race', 'java', 'a ConcurrentHashMap, but looks first', [['new HashMap<>()', 'new ConcurrentHashMap<>()'], [/synchronized /g, '']]],
  ['design-race', 'java', 'counts with ++ outside', [['  synchronized void book(String seat, String name) {\n    if (names.containsKey(seat)) {\n      throw new IllegalStateException("Seat " + seat + " is taken");\n    }\n    names.put(seat, name);\n  }', '  private int n = 0;\n  void book(String seat, String name) {\n    if (names.putIfAbsent(seat, name) != null) throw new IllegalStateException("Taken");\n    n++;\n  }'], ['new HashMap<>()', 'new ConcurrentHashMap<>()'], ['return names.size()', 'return n']], true],
  ['design-race', 'js', 'looks twice', [["if (!await this.#table.add(seat, name)) throw new Error(`Seat ${seat} is taken`)", "if (await this.#table.get(seat)) throw new Error('Taken')\n    if (await this.#table.get(seat)) throw new Error('Taken')\n    await this.#table.put(seat, name)"]]],
  ['design-locks', 'java', 'own order', [['from.number() < to.number() ? from : to', 'from']]],
  ['design-locks', 'java', 'one lock only', [['      synchronized (second) {', '      {']]],
  ['design-locks', 'java', 'order by money', [['from.number() < to.number() ? from : to', 'from.cents() < to.cents() ? from : to']]],
  ['design-locks', 'java', 'checks before the lock', [['    Account first', '    if (from.cents() < cents) throw new IllegalStateException("no");\n    Account first'], ['        if (from.cents() < cents) {\n          throw new IllegalStateException("There isn\'t enough money");\n        }\n', '']]],
  ['design-locks', 'js', 'own order', [['from.number < to.number ? [from, to] : [to, from]', '[from, to]']]],
  ['design-locks', 'js', 'only from', [['await first.lock.run(() => second.lock.run(async () => {', 'await from.lock.run(() => (async () => {'], ['    }))\n', '    })())\n']]],
  ['design-locks', 'js', 'reads before the locks', [['    await first.lock', '    const [mine, theirs] = [await from.cents(), await to.cents()]\n    await first.lock'], ['      const [mine, theirs] = [await from.cents(), await to.cents()]\n', '']]],
  ['design-hold', 'java', 'no lock on hold', [['synchronized void hold', 'void hold']]],
  ['design-hold', 'js', 'async in between', [['  hold(seat, who) {', '  async hold(seat, who) {'], ['    this.#holds.set(seat, {', '    await new Promise(done => { setTimeout(done, 5) })\n    this.#holds.set(seat, {']]],
  ['design-lru', 'java', 'get without lock', [['synchronized String get', 'String get']]],
  ['design-lru', 'java', 'put without lock', [['synchronized void put', 'void put']]],
  ['design-limiter', 'java', 'no lock', [['synchronized ', '']]],
  ['design-m4-build', 'java', 'no lock on hold', [['synchronized Hold hold', 'Hold hold']]],
  ['design-m4-build', 'java', 'begins without lock', [['private synchronized Hold beginPaying', 'private Hold beginPaying']]],
  ['design-m4-build', 'js', 'marks after the bank', [['    this.#holds.delete(id)\n    this.#paying.set(id, hold)\n', ''], ['      hold.seats.forEach', '      this.#holds.delete(id)\n      hold.seats.forEach']]],
  ['design-m4-t1', 'java', 'volatile', [['new AtomicInteger();', 'new AtomicInteger(); private volatile int n = 0;'], ['last.incrementAndGet()', '++n'], ['last.get()', 'n']]],
  ['design-m4-t1', 'java', 'adds and then reads', [['return last.incrementAndGet();', 'last.incrementAndGet();\n    return last.get();']]],
  ['design-m4-t1', 'js', 'adds and then reads', [['return this.#counter.add(1)', 'return this.#counter.add(1).then(() => this.#counter.read())']]],
  ['design-m4-t3', 'java', 'look first', [['plates.computeIfAbsent(id, i -> kitchen.cook(dish))', 'plates.containsKey(id) ? plates.get(id) : cooked(id, dish)'], ['  String order(', '  private String cooked(String id, String dish) { String p = kitchen.cook(dish); plates.put(id, p); return p; }\n  String order(']]],
  ['design-m4-t3', 'js', 'keeps the plate, not the promise', [['this.#plates.set(id, this.#kitchen.cook(dish))', 'this.#plates.set(id, await this.#kitchen.cook(dish))']]],
  ['design-m4-t4', 'java', 'answers before', [['    people.add(who);\n    return people.size() <= places;', '    boolean in = people.size() <= places;\n    people.add(who);\n    return in;']]],
  ['design-m4-t4', 'java', 'no lock', [['synchronized boolean join', 'boolean join']]],
  ['design-stateless', 'java', 'reads and writes', [['store.add(keyOf(visitor), thing);', 'List<String> now = new ArrayList<>(store.read(keyOf(visitor)));\n    now.add(thing);\n    store.write(keyOf(visitor), now);']]],
  ['design-stateless', 'java', 'reads and then takes', [['List<String> things = store.take(keyOf(visitor));', 'List<String> things = store.read(keyOf(visitor));\n    store.take(keyOf(visitor));']]],
  ['design-stateless', 'js', 'reads and writes', [['await this.#store.add(keyOf(visitor), thing)', 'await this.#store.write(keyOf(visitor), [...await this.#store.read(keyOf(visitor)), thing])']]],
  ['design-stateless', 'js', 'reads and then takes', [['const things = await this.#store.take(keyOf(visitor))', 'const things = await this.#store.read(keyOf(visitor))\n    await this.#store.take(keyOf(visitor))']]],
]
