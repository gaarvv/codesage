// Other answers than ours, above all where many people come at once. Each is [item, language, what's different,
// changes], and changes are [what to replace in our answer, by what].
//
// RIGHT has other ways that also work, so nobody may be told that they're wrong.
// WRONG has mistakes that only show if two people come at the same moment. `true` at the end marks one
// that takes a tiny moment, so a real run may never show it here.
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
  ['design-stampede', 'java', 'looks first', [['return known.computeIfAbsent(station, trains::leavingFrom);', 'String board = known.get(station);\n    return board != null ? board : known.computeIfAbsent(station, trains::leavingFrom);']]],
  ['design-stampede', 'js', 'a chain', [['      return await this.#trains.leavingFrom(station)\n    } catch (error) {\n      this.#known.delete(station) // The next one may have more luck.\n      throw error\n    }', '      return await this.#trains.leavingFrom(station).catch(error => { this.#known.delete(station); throw error })\n    } finally { /* nothing */ }']]],
  ['design-sorted-set', 'java', 'streams and scores', [['return new ArrayList<>(redis.opsForZSet().reverseRange(KEY, 0, n - 1));', 'return redis.opsForZSet().reverseRangeWithScores(KEY, 0, n - 1).stream().map(TypedTuple::getValue).toList();'], ['return new ArrayList<>(redis.opsForZSet().reverseRange(KEY, Math.max(0, before - 1), before + 1));', 'return List.copyOf(redis.opsForZSet().reverseRange(KEY, before == 0 ? 0 : before - 1, before + 1));']]],
  ['design-sorted-set', 'js', 'with scores', [['return this.#redis.zRange(KEY, 0, n - 1, { REV: true })', 'return (await this.#redis.zRangeWithScores(KEY, 0, n - 1, { REV: true })).map(({ value }) => value)'], ['before === null ? null : before + 1', '(before ?? null) === null ? null : before + 1']]],
  ['design-m7-t2', 'java', 'time only after the first', [['    redis.opsForValue().setIfAbsent(key, "0", Duration.ofMinutes(1));\n    return redis.opsForValue().increment(key) <= MOST;', '    long tries = redis.opsForValue().increment(key);\n    if (tries == 1) redis.expire(key, Duration.ofSeconds(60));\n    return tries <= MOST;']]],
  ['design-m7-t2', 'js', 'time only after the first', [["    await this.#redis.set(key, 0, { condition: 'NX', expiration: { type: 'EX', value: 60 } })\n    return await this.#redis.incr(key) <= MOST", '    const tries = await this.#redis.incr(key)\n    if (tries === 1) await this.#redis.expire(key, 60)\n    return tries <= MOST']]],
  ['design-m7-t3', 'java', 'time only at the first', [['    redis.opsForZSet().incrementScore(key(day), article, 1);\n    redis.expire(key(day), KEEP);', '    if (redis.opsForZSet().incrementScore(key(day), article, 1) == 1) redis.expire(key(day), KEEP);']]],
  ['design-later', 'java', 'one that waits by itself', [['Queue<Job> waiting = new ArrayDeque<>()', 'Deque<Job> waiting = new LinkedList<>()'], ['Map<Integer, String> states = new HashMap<>()', 'Map<Integer, String> states = new ConcurrentHashMap<>()'], ['private synchronized void finish', 'private void finish'], ['synchronized String state', 'String state']]],
  ['design-later', 'js', 'jobs that know their state', [['      await this.#printer.print(job.title)\n      this.#states.set(job.number, \'done\')\n    } catch {\n      this.#states.set(job.number, \'failed\')\n    }\n    return true', "      await this.#printer.print(job.title)\n    } catch {\n      this.#states.set(job.number, 'failed')\n      return true\n    }\n    this.#states.set(job.number, 'done')\n    return true"]]],
  whole('design-once', 'java', 'a lock for each id', `class PointsDesk {
  private final Book book;
  private final Map<String, Object> locks = new ConcurrentHashMap<>();
  private final Set<String> done = ConcurrentHashMap.newKeySet();
  PointsDesk(Book book) { this.book = book; }
  void handle(Message message) {
    synchronized (locks.computeIfAbsent(message.id(), id -> new Object())) {
      if (done.contains(message.id())) return;
      book.add(message.name(), message.points());
      done.add(message.id());
    }
  }
}`),
  ['design-once', 'java', 'one lock for all', [['  void handle(', '  synchronized void handle(']]],
  ['design-once', 'js', 'forgets where it happens', [['this.#done.set(id, this.#book.add(name, points))\n    try {\n      await this.#done.get(id) // Whoever comes second waits for the same work.\n    } catch (error) {\n      this.#done.delete(id)\n      throw error\n    }', 'this.#done.set(id, this.#book.add(name, points).catch(error => { this.#done.delete(id); throw error }))\n    await this.#done.get(id)']]],
  ['design-breaker', 'java', 'a new break while one is trying', [['    if (isTrying || clock.now() < breakUntil) throw new IllegalStateException("The weather service has a break");\n    isTrying = true;', '    if (clock.now() < breakUntil) throw new IllegalStateException("Break");\n    breakUntil = clock.now() + BREAK;']]],
  ['design-breaker', 'js', 'a new break while one is trying', [["    if (this.#isTrying || this.#clock.now() < this.#breakUntil) throw new Error('The weather service has a break')\n    this.#isTrying = true", "    if (this.#clock.now() < this.#breakUntil) throw new Error('Break')\n    this.#breakUntil = this.#clock.now() + BREAK"]]],
  ['design-m9-t2', 'java', 'streams', [['    List<String> dead = new ArrayList<>();\n    for (Map.Entry<String, Entry> job : jobs.entrySet()) {\n      if (job.getValue().times >= MOST_TIMES && job.getValue().freeAt <= now) dead.add(job.getKey());\n    }\n    return dead;', '    return jobs.entrySet().stream().filter(j -> j.getValue().times >= MOST_TIMES && j.getValue().freeAt <= now).map(Map.Entry::getKey).toList();']]],
  whole('design-m9-t3', 'java', 'a semaphore', `class PhotoDesk {
  private final Studio studio;
  private final Semaphore places;
  PhotoDesk(Studio studio, int places) { this.studio = studio; this.places = new Semaphore(places); }
  String shrink(String photo) {
    if (!places.tryAcquire()) throw new IllegalStateException("Full");
    try { return studio.shrink(photo); } finally { places.release(); }
  }
}`),
  ['design-m9-t3', 'java', 'counts first, then looks', [['private int taken = 0;', 'private final AtomicInteger taken = new AtomicInteger();'], ['  private synchronized void comeIn() {\n    if (taken >= places) throw new IllegalStateException("All places are taken. Please try again in a moment");\n    taken++;', '  private void comeIn() {\n    if (taken.incrementAndGet() > places) { taken.decrementAndGet(); throw new IllegalStateException("Full"); }'], ['  private synchronized void leave() {\n    taken--;', '  private void leave() {\n    taken.decrementAndGet();']]],
  ['design-m9-t3', 'js', 'counts places that are free', [['  #taken = 0', '  #free'], ['    this.#places = places', '    this.#free = places'], ['  #places\n', ''], ['this.#taken >= this.#places', '!this.#free'], ['this.#taken++', 'this.#free--'], ['this.#taken--', 'this.#free++']]],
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
  ['design-stampede', 'java', 'looks, then asks', [['return known.computeIfAbsent(station, trains::leavingFrom);', 'if (!known.containsKey(station)) known.put(station, trains.leavingFrom(station));\n    return known.get(station);']]],
  ['design-stampede', 'java', 'one lock for all stations', [['  String board(String station) {\n    return known.computeIfAbsent(station, trains::leavingFrom);', '  synchronized String board(String station) {\n    if (!known.containsKey(station)) known.put(station, trains.leavingFrom(station));\n    return known.get(station);']]],
  ['design-stampede', 'js', 'keeps the answer, not the promise', [['    if (!this.#known.has(station)) this.#known.set(station, this.#ask(station))\n', '    if (!this.#known.has(station)) this.#known.set(station, await this.#ask(station))\n'], ['  board(station) {', '  async board(station) {']]],
  ['design-sorted-set', 'java', 'reads and writes', [['redis.opsForZSet().incrementScore(KEY, name, points);', 'Double now = redis.opsForZSet().score(KEY, name);\n    redis.opsForZSet().add(KEY, name, (now == null ? 0 : now) + points);']]],
  ['design-sorted-set', 'js', 'reads and writes', [['await this.#redis.zIncrBy(KEY, points, name)', 'const now = await this.#redis.zScore(KEY, name)\n    await this.#redis.zAdd(KEY, { score: (now ?? 0) + points, value: name })']]],
  ['design-m7-t2', 'java', 'looks, then counts', [['return redis.opsForValue().increment(key) <= MOST;', 'if (Integer.parseInt(redis.opsForValue().get(key)) >= MOST) return false;\n    redis.opsForValue().increment(key);\n    return true;']]],
  ['design-m7-t2', 'js', 'looks, then counts', [['return await this.#redis.incr(key) <= MOST', 'if (Number(await this.#redis.get(key)) >= MOST) return false\n    await this.#redis.incr(key)\n    return true']]],
  ['design-m7-t3', 'java', 'reads and writes', [['redis.opsForZSet().incrementScore(key(day), article, 1);', 'redis.opsForZSet().add(key(day), article, readers(day, article) + 1);']]],
  ['design-m7-t3', 'js', 'reads and writes', [['await this.#redis.zIncrBy(keyOf(day), 1, article)', 'await this.#redis.zAdd(keyOf(day), { score: await this.readers(day, article) + 1, value: article })']]],
  ['design-m7-build', 'java', 'fills over what is there', [['addIfAbsent', 'add']], true],
  ['design-m7-build', 'js', 'fills over what is there', [["{ condition: 'NX' }", '{}']], true],
  ['design-later', 'java', 'looks, then takes', [['    Job job = waiting.poll();\n', '    Job job = waiting.peek();\n    if (job != null) waiting.remove();\n'], ['private synchronized Job next', 'private Job next']]],
  ['design-later', 'java', 'holds the lock while it prints', [['  boolean work() {', '  synchronized boolean work() {']]],
  ['design-later', 'js', 'takes it out when it is done', [['this.#waiting.shift() // It’s out of the queue before anybody waits. So no other worker gets it.', 'this.#waiting[0]'], ["      this.#states.set(job.number, 'done')", "      this.#waiting.shift()\n      this.#states.set(job.number, 'done')"]]],
  ['design-once', 'java', 'looks, then adds', [['done.computeIfAbsent(message.id(), id -> {\n      book.add(message.name(), message.points());\n      return true;\n    });', 'if (done.containsKey(message.id())) return;\n    book.add(message.name(), message.points());\n    done.put(message.id(), true);']]],
  ['design-once', 'java', 'notes it before', [['done.computeIfAbsent(message.id(), id -> {\n      book.add(message.name(), message.points());\n      return true;\n    });', 'if (done.putIfAbsent(message.id(), true) != null) return;\n    try {\n      book.add(message.name(), message.points());\n    } catch (RuntimeException e) {\n      done.remove(message.id());\n      throw e;\n    }']]],
  ['design-once', 'js', 'notes it afterwards', [['this.#done.set(id, this.#book.add(name, points))', 'this.#done.set(id, await this.#book.add(name, points))']]],
  ['design-breaker', 'java', 'everybody tries', [['isTrying || ', '']]],
  ['design-breaker', 'java', 'asks with the lock', [['  String at(String place) {', '  synchronized String at(String place) {']]],
  ['design-breaker', 'js', 'everybody tries', [['this.#isTrying || ', '']]],
  ['design-m9-t2', 'java', 'takes without the lock', [['synchronized String take', 'String take']], true],
  ['design-m9-t3', 'java', 'counts without the lock', [['private synchronized void comeIn', 'private void comeIn']], true],
  ['design-m9-t3', 'java', 'waits in line', [['  String shrink(String photo) {', '  synchronized String shrink(String photo) {']]],
  ['design-m9-t3', 'js', 'counts afterwards', [['    this.#taken++\n    try {\n      return await this.#studio.shrink(photo)', '    try {\n      const small = await this.#studio.shrink(photo)\n      this.#taken++\n      return small']]],
]
