// Two callers at the same moment: mistakes that only show when somebody comes in between.
import { describe, expect, it } from 'vitest'
import { grade as gradeNode } from '../src/engine/nodeEngine.js'
import { grade as gradeSpring } from '../src/engine/springEngine.js'

const run = (engine, given) => async (code, check) => {
  const { tests, error } = await engine({ level: { file: engine === gradeSpring ? 'Seats.java' : 'seats.js', given, tests: [{ name: 'check', run: check }] }, code })
  if (error) throw new Error(error.message)
  return tests[0]
}
const java = run(gradeSpring)
const js = run(gradeNode, [{ name: 'store.js', code: `
/** Remembers things somewhere else, so every call takes a moment. */
class Store {
  #data = new Map()
  async get(key) { await moment(); return this.#data.get(key) }
  async put(key, value) { await moment(); this.#data.set(key, value) }
  /** One step: true if the place was free, and is ours now. */
  async claim(key, value) { await moment(); if (this.#data.has(key)) return false; this.#data.set(key, value); return true }
}
const moment = () => new Promise(done => { setTimeout(done, 5) })
module.exports = { Store }` }])

// ---- One seat, two buyers ----
const oneSeat = make => t => t.together({
  start: make,
  callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A1', 'Ben')]],
  judge: async (results, seats) => {
    const got = results.filter(r => !r.error).length
    if (got !== 1) return got ? 'Ann and Ben both got seat A1.' : 'Nobody got seat A1.'
    if (await seats.who('A1') !== (results[0].error ? 'Ben' : 'Ann')) return 'The seat belongs to somebody else than the one who was told so.'
  },
})
const javaSeat = oneSeat(t => t.make('Seats'))
const jsSeat = oneSeat(async t => t.make('Seats', await t.make('Store')))

const seats = (book, fields = 'private final Map<String, String> sold = new HashMap<>();') => `
class Seats {
  ${fields}

${book}

  synchronized String who(String seat) {
    return sold.get(seat);
  }
}`
const LOOK_FIRST = `  void book(String seat, String name) {
    if (sold.containsKey(seat)) {
      throw new IllegalStateException("Taken");
    }
    sold.put(seat, name);
  }`

describe('Java', () => {
  it('finds the moment between looking and doing', async () => {
    const { ok, message, trace } = await java(seats(LOOK_FIRST), javaSeat)
    expect(ok).toBe(false)
    expect(message).toBe('Ann and Ben both got seat A1. This is how: Ann was at line 9 when Ben came, and was done. Then Ann went on.')
    expect(trace.map(t => t.call)).toEqual(expect.arrayContaining(['seats.book("A1", "Ann")', 'seats.book("A1", "Ben")']))
  })
  it.each([
    ['a synchronized method', seats(LOOK_FIRST.replace('void', 'synchronized void'))],
    ['a synchronized block', seats(LOOK_FIRST.replace('{\n', '{\n    synchronized (this) {\n').replace(/\n {2}\}$/, '\n    }\n  }'))],
    ['a ReentrantLock', seats(LOOK_FIRST.replace('{\n', '{\n    lock.lock();\n    try {\n').replace(/\n {2}\}$/, '\n    } finally {\n      lock.unlock();\n    }\n  }') + '\n\n  private final ReentrantLock lock = new ReentrantLock();').replace('synchronized String who(String seat) {', 'String who(String seat) {\n    lock.lock();\n    try { return find(seat); } finally { lock.unlock(); }\n  }\n\n  private String find(String seat) {')],
    ['putIfAbsent on a ConcurrentHashMap', seats('  void book(String seat, String name) {\n    if (sold.putIfAbsent(seat, name) != null) throw new IllegalStateException("Taken");\n  }', 'private final Map<String, String> sold = new ConcurrentHashMap<>();')],
  ])('is happy with %s', async (_, code) => {
    expect(await java(code, javaSeat)).toMatchObject({ ok: true })
  })
  it('knows a Semaphore: one place is a lock, two aren’t, and whoever takes the last one shuts others out', async () => {
    const code = (places, get, free = 'free.release();') => seats(`  void book(String seat, String name) {\n    ${get}\n    try {\n      if (sold.containsKey(seat)) throw new IllegalStateException("Taken");\n      sold.put(seat, name);\n    } finally {\n      ${free}\n    }\n  }`, `private final Semaphore free = new Semaphore(${places});\n  private final Map<String, String> sold = new HashMap<>();\n  `)
    const waits = 'free.acquireUninterruptibly();'
    expect(await java(code(1, waits), javaSeat)).toMatchObject({ ok: true })
    expect(await java(code(1, 'while (!free.tryAcquire()) { }'), javaSeat)).toMatchObject({ ok: true })
    expect((await java(code(2, waits), javaSeat)).message).toMatch(/^Ann and Ben both got seat A1/)
    expect((await java(code(1, waits, ''), javaSeat)).message).toMatch(/^Ben’s call never ends \(line \d+\)/)
    expect((await java(code(0, waits), javaSeat)).message).toMatch(/^Ben’s call never ends/)
    expect((await java(code(0, waits), async t => { const all = await t.make('Seats'); await all.book('A1', 'Ann') })).message).toMatch(/No place is free here, and nobody is going to give one back/)
  })
  it('is happy with a set that many can share', async () => {
    const code = set => `class Seats {\n  private final Set<String> sold = ${set};\n  void book(String seat, String name) { if (!sold.add(seat)) throw new IllegalStateException("Taken"); }\n}`
    const only = t => t.together({ start: t2 => t2.make('Seats'), callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A1', 'Ben')]], judge: r => (r.filter(x => !x.error).length === 1 ? null : 'Not one of them.') })
    expect(await java(code('ConcurrentHashMap.newKeySet()'), only)).toMatchObject({ ok: true })
    expect(await java(code('Collections.synchronizedSet(new HashSet<>())'), only)).toMatchObject({ ok: true })
    expect((await java(code('new HashSet<>()'), only)).message).toMatch(/in the same HashSet at once \(line 3\), and a HashSet can lose things/)
  })
  it('knows that looking first stays wrong on a ConcurrentHashMap', async () => {
    expect((await java(seats(LOOK_FIRST, 'private final Map<String, String> sold = new ConcurrentHashMap<>();'), javaSeat)).message).toMatch(/^Ann and Ben both got seat A1/)
  })
  it('knows that a ConcurrentHashMap works on one key at a time', async () => {
    const body = work => seats(`  void book(String seat, String name) {\n    ${work}\n  }`, 'private final Map<String, String> sold = new ConcurrentHashMap<>();\n  private final AtomicInteger count = new AtomicInteger();')
    const compute = 'sold.compute(seat, (s, was) -> {\n      count.incrementAndGet();\n      if (was != null) throw new IllegalStateException("Taken");\n      return name;\n    });'
    expect(await java(body(compute), javaSeat)).toMatchObject({ ok: true })
    // Looking doesn't wait, so this is two steps again.
    expect((await java(body('if (sold.get(seat) != null) throw new IllegalStateException("Taken");\n    sold.compute(seat, (s, was) -> name);'), javaSeat)).message).toMatch(/^Ann and Ben both got seat A1/)
    // The other key is free, even while somebody is busy with the first.
    const two = t => t.together({ start: t2 => t2.make('Seats'), callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A2', 'Ben')]], judge: async (r, s) => (r.some(x => x.error) || await s.who('A2') !== 'Ben' ? 'Not both.' : null) })
    expect(await java(body(compute), two)).toMatchObject({ ok: true })
    expect((await java(body(compute.replace('count.incrementAndGet();', 'try { Thread.sleep(200); } catch (InterruptedException e) { }')), javaSeat)).message).toMatch(/^Ben can’t get in, because Ann keeps the lock while waiting/)
  })
  it('knows that updateAndGet begins again if somebody was faster', async () => {
    const code = 'class Counter {\n  private final AtomicInteger n = new AtomicInteger();\n  private final AtomicInteger tries = new AtomicInteger();\n  void add() { n.updateAndGet(x -> { tries.incrementAndGet(); return x + 1; }); }\n  int read() { return n.get(); }\n}'
    const both = t => t.together({ start: t2 => t2.make('Counter'), callers: [['Ann', c => c.add()], ['Ben', c => c.add()]], judge: async (_, c) => ((await c.read()) === 2 ? null : 'One was lost.') })
    expect(await java(code, both)).toMatchObject({ ok: true })
  })
  it('gives every call to a synchronizedMap the same lock, also around a class of one’s own', async () => {
    const map = inside => `class Seats {\n  private final Map<String, String> sold = Collections.synchronizedMap(${inside});\n  void book(String seat, String name) {\n    if (sold.putIfAbsent(seat, name) != null) throw new IllegalStateException("Taken");\n  }\n  String who(String seat) { return sold.get(seat); }\n}`
    const own = 'new LinkedHashMap<>(16, 0.75f, true) {\n    @Override protected boolean removeEldestEntry(Map.Entry<String, String> e) { return size() > 3; }\n  }'
    for (const inside of ['new HashMap<>()', own]) expect(await java(map(inside), javaSeat)).toMatchObject({ ok: true })
    const looksFirst = map(own).replace('sold.putIfAbsent(seat, name) != null) throw new IllegalStateException("Taken");', 'sold.containsKey(seat)) throw new IllegalStateException("Taken");\n    sold.put(seat, name);')
    expect((await java(looksFirst, javaSeat)).message).toMatch(/^Ann and Ben both got seat A1/)
    expect(await java(looksFirst.replace('    if (sold', '    synchronized (sold) { if (sold').replace('sold.put(seat, name);', 'sold.put(seat, name); }'), javaSeat)).toMatchObject({ ok: true })
  })
  it('sees locks that are taken the other way round, even if nobody got stuck yet', async () => {
    const pair = order => `class Pair {\n  private final Object a = new Object();\n  private final Object b = new Object();\n  private final Object gate = new Object();\n  private int turn = 0;\n  private synchronized int turn() { return turn++; }\n  void both() {\n    boolean even = turn() % 2 == 0;\n    Object first = ${order};\n    Object second = first == a ? b : a;\n    synchronized (first) { synchronized (second) { } }\n  }\n}`
    const both = t => t.together({ start: t2 => t2.make('Pair'), callers: [['Ann', p => p.both()], ['Ben', p => p.both()]], judge: () => null })
    expect((await java(pair('even ? a : b'), both)).message).toMatch(/^Ann and Ben can get stuck for good\. Both need the same two locks, but each of them begins with the other one \(line 11\)|^Nobody can move any more/)
    expect(await java(pair('a'), both)).toMatchObject({ ok: true })
    expect(await java(pair('even ? a : b').replace('    synchronized (first)', '    synchronized (gate) { synchronized (first)').replace('{ } }', '{ } } }'), both)).toMatchObject({ ok: true })
  })
  it('tells when looking is outside the lock', async () => {
    const code = seats(LOOK_FIRST.replace('    sold.put(seat, name);', '    synchronized (this) {\n      sold.put(seat, name);\n    }'))
    expect((await java(code, javaSeat)).message).toMatch(/^Ann and Ben both got seat A1/)
  })
  it('reports a plain map that nobody guards, even if no order goes wrong', async () => {
    const { ok, message } = await java(seats('  void book(String seat, String name) {\n    if (sold.putIfAbsent(seat, name) != null) throw new IllegalStateException("Taken");\n  }'), javaSeat)
    expect(ok).toBe(false)
    expect(message).toBe('Ann and Ben can both be in the same HashMap at once (line 6), and a HashMap can lose things that way. Let everything that uses it take the same lock, or use a ConcurrentHashMap.')
  })

  // ---- A count that two people change ----
  const counter = body => `class Counter {\n${body}\n}`
  const twoMore = t => t.together({
    start: t2 => t2.make('Counter'),
    callers: [['Ann', c => c.add()], ['Ben', c => c.add()]],
    judge: async (_, c) => ((await c.read()) === 2 ? undefined : `Two people were counted as ${await c.read()}.`),
  })
  it('finds a lost update, also in a single ++', async () => {
    const { message } = await java(counter('  private int n;\n  void add() {\n    n++;\n  }\n  int read() { return n; }'), twoMore)
    expect(message).toBe('Two people were counted as 1. This is how: Ann was at line 4 when Ben came, and was done. Then Ann went on.')
    expect((await java(counter('  private volatile int n;\n  void add() {\n    n++;\n  }\n  int read() { return n; }'), twoMore)).message).toMatch(/^Two people were counted as 1/)
  })
  it('is happy with an AtomicInteger', async () => {
    expect(await java(counter('  private final AtomicInteger n = new AtomicInteger();\n  void add() { n.incrementAndGet(); }\n  int read() { return n.get(); }'), twoMore)).toMatchObject({ ok: true })
    expect((await java(counter('  private final AtomicInteger n = new AtomicInteger();\n  void add() { n.set(n.get() + 1); }\n  int read() { return n.get(); }'), twoMore)).message).toMatch(/^Two people were counted as 1/)
  })
  it('reports a field that is read without the lock it is written with', async () => {
    const readers = t => t.together({ start: t2 => t2.make('Counter'), callers: [['Ann', c => c.add()], ['Ben', c => c.read()]], judge: () => {} })
    const code = lock => counter(`  private int n;\n  synchronized void add() { n++; }\n  ${lock}int read() { return n; }`)
    expect((await java(code(''), readers)).message).toBe('Ann changes n (line 3) while Ben can be using it (line 4), and nothing makes them take turns. Let everything that uses n take the same lock.')
    expect(await java(code('synchronized '), readers)).toMatchObject({ ok: true })
    expect(await java(code('').replace('private int', 'private volatile int'), readers)).toMatchObject({ ok: true })
  })
  it('lets somebody prepare an object before others can see it', async () => {
    const both = t => t.together({ start: t2 => t2.make('Board'), callers: [['Ann', b => b.pin()], ['Ben', b => b.readAll()]], judge: () => {} })
    const board = (pin, lock = 'synchronized ') => `class Note {\n  int seen;\n  Note(int seen) { this.seen = seen; }\n}\nclass Board {\n  private final List<Note> notes = new ArrayList<>();\n${pin}\n  private synchronized void add(Note n) { notes.add(n); }\n  ${lock}int readAll() { return notes.stream().mapToInt(n -> n.seen).sum(); }\n}`
    expect(await java(board('  void pin() { Note n = new Note(1); n.seen = 2; add(n); }'), both)).toMatchObject({ ok: true })
    // Once it hangs on the board, everybody can see it.
    expect((await java(board('  void pin() { Note n = new Note(1); add(n); n.seen = 2; }'), both)).message).toMatch(/^Ann changes seen/)
    expect((await java(board('  void pin() { Note n = new Note(1); add(n); }', ''), both)).message).toMatch(/can both be in the same ArrayList at once/)
  })
  it('lets readers in together, but not with a writer', async () => {
    const both = t => t.together({ start: t2 => t2.make('Counter'), callers: [['Ann', c => c.add()], ['Ben', c => c.read()]], judge: () => {} })
    const code = lock => counter(`  private int n;\n  private final ReadWriteLock lock = new ReentrantReadWriteLock();\n  void add() { lock.${lock}().lock(); try { n++; } finally { lock.${lock}().unlock(); } }\n  int read() { lock.readLock().lock(); try { return n; } finally { lock.readLock().unlock(); } }`)
    expect(await java(code('writeLock'), both)).toMatchObject({ ok: true })
    expect((await java(code('readLock'), both)).message).toMatch(/^Ann changes n/)
  })

  // ---- Two locks ----
  const bank = body => `
class Account {
  final int number;
  private int cents;
  Account(int number, int cents) { this.number = number; this.cents = cents; }
  synchronized int cents() { return cents; }
  void change(int by) { cents += by; }
}
class Bank {
  void transfer(Account from, Account to, int cents) {
${body}
  }
}`
  const swap = t => t.together({
    start: async t2 => ({ bank: await t2.make('Bank'), a: await t2.make('Account', 1, 100), b: await t2.make('Account', 2, 100) }),
    callers: [['Ann', s => s.bank.transfer(s.a, s.b, 10)], ['Ben', s => s.bank.transfer(s.b, s.a, 30)]],
    judge: async (_, s) => { const now = [await s.a.cents(), await s.b.cents()]; if (now.join() !== '120,80') return `The accounts should hold 120 and 80, but hold ${now.join(' and ')}.` },
  })
  it('finds two callers who wait for each other', async () => {
    const { ok, message } = await java(bank('    synchronized (from) {\n      synchronized (to) {\n        from.change(-cents);\n        to.change(cents);\n      }\n    }'), swap)
    expect(ok).toBe(false)
    expect(message).toBe('Nobody can move any more. Ann has one lock and waits for a second one (line 12). Ben has that one, and waits for Ann’s (line 12). Always take the locks in the same order, whoever asks.')
  })
  it('is happy when the locks have an order', async () => {
    const code = bank('    Account first = from.number < to.number ? from : to;\n    Account second = first == from ? to : from;\n    synchronized (first) {\n      synchronized (second) {\n        from.change(-cents);\n        to.change(cents);\n      }\n    }')
    expect(await java(code, swap)).toMatchObject({ ok: true })
  })
  it('notices a lock that is never given back', async () => {
    const code = seats('  private final ReentrantLock lock = new ReentrantLock();\n  void book(String seat, String name) {\n    lock.lock();\n    if (sold.containsKey(seat)) throw new IllegalStateException("Taken");\n    sold.put(seat, name);\n    lock.unlock();\n  }')
    const never = code.replace('    lock.unlock();\n', '')
    expect((await java(never, javaSeat)).message).toBe('Ann is done, but never gave the lock back, so nobody gets in any more. Unlock in a finally block. This is how: Ann came first, then Ben.')
    expect((await java(code, javaSeat)).message).toBe('Ben is done, but never gave the lock back, so nobody gets in any more. Unlock in a finally block. This is how: Ann came first, then Ben.')
  })
  it('lets somebody try again and again', async () => {
    const lock = 'private final ReentrantLock lock = new ReentrantLock();\n  private final AtomicBoolean busy = new AtomicBoolean();\n  private final Map<String, String> sold = new HashMap<>();\n  '
    const code = (get, back) => seats(`  void book(String seat, String name) {\n    ${get}\n    try {\n      if (sold.containsKey(seat)) throw new IllegalStateException("Taken");\n      sold.put(seat, name);\n    } finally {\n      ${back}\n    }\n  }`, lock)
    expect(await java(code('while (!lock.tryLock()) { }', 'lock.unlock();'), javaSeat)).toMatchObject({ ok: true })
    expect(await java(code('while (!busy.compareAndSet(false, true)) { }', 'busy.set(false);'), javaSeat)).toMatchObject({ ok: true })
    expect((await java(code('while (!busy.compareAndSet(false, true)) { }', ''), javaSeat)).message).toBe('Ann is done, but never gave the lock back, so nobody gets in any more. Unlock in a finally block. This is how: Ann came first, then Ben.')
    // Two steps again: look, and then say that it's busy. It takes two people in between to see it go wrong, but no lock was taken.
    expect((await java(code('while (busy.get()) { }\n    busy.set(true);', 'busy.set(false);'), javaSeat)).message).toMatch(/^Ann and Ben can both be in the same HashMap at once/)
  })
  it('doesn’t let anybody keep a lock while something slow is going on', async () => {
    const pay = (before, after) => `class Till {
  private int paid;
  private void change(int by) { synchronized (this) { paid += by; } }
  ${before}void pay(int cents) throws InterruptedException {
    Thread.sleep(200);
    change(cents);
  }
}`
    const till = t => t.together({ start: t2 => t2.make('Till'), callers: [['Ann', s => s.pay(5)], ['Ben', s => s.pay(5)]], judge: () => {} })
    expect((await java(pay('synchronized '), till)).message).toBe('Ben can’t get in, because Ann keeps the lock while waiting for something slow (line 5). Give the lock back before that, and take it again afterwards.')
    expect(await java(pay(''), till)).toMatchObject({ ok: true })
  })
  it('tells when the second caller makes the first one break', async () => {
    const code = seats('  void book(String seat, String name) {\n    for (String s : sold.keySet()) {\n      if (s.equals(seat)) throw new IllegalStateException("Taken");\n    }\n    sold.put(seat, name);\n  }')
    const filled = t => t.together({ start: async t2 => { const s = await t2.make('Seats'); await s.book('A7', 'Cas'); await s.book('A8', 'Dee'); return s }, callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A2', 'Ben')]], judge: () => {} })
    expect((await java(code, filled)).message).toMatch(/^Ann’s call broke: line 6: ConcurrentModificationException.* This is how: Ann was at line \d+ when Ben came, and was done\. Then Ann went on\.$/)
  })
})

describe('JavaScript', () => {
  const booking = (body, more = '') => `const { Store } = require('./store')
class Seats {
  #sold
  constructor(store) { this.#sold = store }
  ${more}
  async book(seat, name) {
${body}
  }
  who(seat) { return this.#sold.get(seat) }
}
module.exports = { Seats }`
  const LOOK = `    if (await this.#sold.get(seat)) throw new Error('Taken')
    await this.#sold.put(seat, name)`
  const LOCK = `#last = Promise.resolve()
  async #alone(work) {
    const before = this.#last
    let done
    this.#last = new Promise(resolve => { done = resolve })
    await before
    try { return await work() } finally { done() }
  }`

  it('finds the moment between looking and doing', async () => {
    const { ok, message, trace } = await js(booking(LOOK), jsSeat)
    expect(ok).toBe(false)
    expect(message).toBe('Ann and Ben both got seat A1. This is how: Ann was at line 8 when Ben came, and was done. Then Ann went on.')
    expect(trace.map(t => t.call)).toEqual(expect.arrayContaining(['seats.book("A1", "Ann")', 'seats.book("A1", "Ben")']))
  })
  it.each([
    ['one step in the store', booking('    if (!await this.#sold.claim(seat, name)) throw new Error(\'Taken\')')],
    ['a lock made of promises', booking(`    return this.#alone(async () => {\n${LOOK}\n    })`, LOCK)],
    ['a note that is made before waiting', booking(`    if (this.#busy.has(seat)) throw new Error('Taken')\n    this.#busy.add(seat)\n    await this.#sold.put(seat, name)`, '#busy = new Set()')],
  ])('is happy with %s', async (_, code) => {
    expect(await js(code, jsSeat)).toMatchObject({ ok: true })
  })
  it('notices a lock that is never given back', async () => {
    const code = booking(`    return this.#alone(async () => {\n${LOOK}\n    })`, LOCK.replace('try { return await work() } finally { done() }', 'const out = await work()\n    done()\n    return out'))
    const third = t => t.together({ start: async t2 => t2.make('Seats', await t2.make('Store')), callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A1', 'Ben')]], judge: async (_, s) => { await s.book('B2', 'Cas') } })
    expect((await js(code, third)).message).toBe('Whoever comes next waits for ever. Did Ann or Ben keep a lock? Give it back in a finally block, so that it also happens after an error. This is how: Ann came first, then Ben.')
    const never = code.replace('done()\n    return out', 'return out')
    expect((await js(never, third)).message).toBe('Ben’s call never ends. Did Ann keep a lock? Give it back in a finally block, so that it also happens after an error. This is how: Ann came first, then Ben.')
  })
  it('finds two callers who wait for each other', async () => {
    const code = `class Account {
  #last = Promise.resolve()
  constructor(cents) { this.cents = cents }
  async lock() {
    const before = this.#last
    let done
    this.#last = new Promise(resolve => { done = resolve })
    await before
    return done
  }
}
const moment = () => new Promise(done => { setTimeout(done, 5) })
class Bank {
  async transfer(from, to, cents) {
    const one = await from.lock()
    await moment()
    const two = await to.lock()
    from.cents -= cents
    to.cents += cents
    two()
    one()
  }
}
module.exports = { Account, Bank }`
    const swap = t => t.together({
      start: async t2 => ({ bank: await t2.make('Bank'), a: await t2.make('Account', 100), b: await t2.make('Account', 100) }),
      callers: [['Ann', s => s.bank.transfer(s.a, s.b, 10)], ['Ben', s => s.bank.transfer(s.b, s.a, 30)]],
      judge: () => {},
    })
    expect((await js(code, swap)).message).toBe('Nobody can move any more: Ann and Ben wait for each other. This is how: Ann was at line 16 when Ben came, and had to wait. Then Ann went on, and had to wait too. If they each hold what the other one needs, always take the locks in the same order.')
  })
  it('doesn’t let anybody keep a lock while something slow is going on', async () => {
    const till = body => `class Till {
  #paid = 0
  ${LOCK}
  async pay(cents) {
${body}
  }
}
const slow = () => new Promise(done => { setTimeout(done, 200) })
module.exports = { Till }`
    const pay = t => t.together({ start: t2 => t2.make('Till'), callers: [['Ann', s => s.pay(5)], ['Ben', s => s.pay(5)]], judge: () => {} })
    expect((await js(till('    await this.#alone(async () => { await slow(); this.#paid += cents })'), pay)).message).toBe('Ben can’t get in, because Ann keeps the lock while waiting for something slow (line 12). Give the lock back before that, and take it again afterwards.')
    expect(await js(till('    await slow()\n    await this.#alone(async () => { this.#paid += cents })'), pay)).toMatchObject({ ok: true })
  })
  it('lets somebody ask again and again whether it’s their turn', async () => {
    const code = again => booking(`    while (this.#busy) await new Promise(done => { setTimeout(done, 10) })
    this.#busy = true
    try {
${LOOK}
    } finally { ${again} }`, '#busy = false')
    expect(await js(code('this.#busy = false'), jsSeat)).toMatchObject({ ok: true })
    expect((await js(code(''), jsSeat)).message).toMatch(/^Ben’s call never ends\. Did Ann keep a lock\?/)
  })
  it('leaves long timers alone, and is quick', async () => {
    const code = booking(`    setTimeout(() => {}, 600_000)\n${LOOK.replaceAll('\n', '\n    await this.#sold.get("x")\n')}\n    await this.#sold.get("y")`)
    const start = performance.now()
    const free = t => t.together({ start: async t2 => t2.make('Seats', await t2.make('Store')), callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('B2', 'Ben')]], judge: r => (r.some(x => x.error) ? 'Both seats were free.' : null) })
    expect(await js(code, free)).toMatchObject({ ok: true })
    expect(performance.now() - start).toBeLessThan(3500)
  })
  it('says what broke in a call', async () => {
    const code = booking('    await this.#sold.put(seat, name)\n    if (this.busy) this.nobody.home()\n    this.busy = true\n    await this.#sold.get(seat)\n    this.busy = false')
    const both = t => t.together({ start: async t2 => t2.make('Seats', await t2.make('Store')), callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('B2', 'Ben')]], judge: () => {} })
    expect((await js(code, both)).message).toMatch(/^Ben’s call broke: line 8: TypeError: Cannot read properties of undefined \(reading 'home'\)\. This is how: Ann was at line 10 when Ben came/)
  })
})
