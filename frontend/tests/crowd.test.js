// Two requests at the same moment, and a pool of connections that runs dry: what the engine
// lets happen must be what a real database lets happen, and no more.
import { describe, expect, it } from 'vitest'
import { grade } from '../src/engine/springEngine.js'

const SHOW = `@Entity class Show { @Id Long id; int seats; protected Show() {} Show(Long id, int seats) { this.id = id; this.seats = seats; } public Long getId() { return id; } public int getSeats() { return seats; } void take(int n) { if (seats < n) throw new IllegalStateException("sold out"); seats = seats - n; } void give(int n) { seats = seats + n; } }
@Entity class Sold { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id; @Column(unique = true) String who; int seats; protected Sold() {} Sold(String who, int seats) { this.who = who; this.seats = seats; } public String getWho() { return who; } public int getSeats() { return seats; } }
interface Shows extends JpaRepository<Show, Long> { @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("SELECT s FROM Show s WHERE s.id = :id") Optional<Show> locked(Long id); @Modifying @Query("UPDATE Show s SET s.seats = s.seats - :n WHERE s.id = :id AND s.seats >= :n") int take(Long id, int n); }
interface Sales extends JpaRepository<Sold, Long> { boolean existsByWho(String who); }
@RestControllerAdvice class Errors { @ExceptionHandler @ResponseStatus(HttpStatus.CONFLICT) String full(IllegalStateException e) { return e.getMessage(); } @ExceptionHandler @ResponseStatus(HttpStatus.CONFLICT) String twice(DataIntegrityViolationException e) { return "twice"; } @ExceptionHandler @ResponseStatus(HttpStatus.CONFLICT) String faster(OptimisticLockingFailureException e) { return "faster"; } }
@Service class Office { private final Shows shows; private final Sales sales; Office(Shows shows, Sales sales) { this.shows = shows; this.sales = sales; shows.save(new Show(1L, 10)); shows.save(new Show(2L, 10)); }
  @Transactional public int buy(String who, int n) { BUY sales.save(new Sold(who, n)); return n; }
  @Transactional public void move(Long from, Long to, int n) { MOVE }
}
@RestController class Web { private final Office office; private final Shows shows; private final Sales sales; Web(Office office, Shows shows, Sales sales) { this.office = office; this.shows = shows; this.sales = sales; }
  @PostMapping("/buy") int buy(@RequestParam String who, @RequestParam int n) { return office.buy(who, n); }
  @PostMapping("/move") String move(@RequestParam Long from, @RequestParam Long to) { office.move(from, to, 1); return "moved"; }
  @GetMapping("/left") int left(@RequestParam Long id) { return shows.findById(id).get().getSeats(); }
  @GetMapping("/sold") int sold() { return sales.findAll().stream().mapToInt(Sold::getSeats).sum(); }
  @GetMapping("/names") List<String> names() { return sales.findAll().stream().map(Sold::getWho).toList(); }
}`
const PLAIN = 'Show show = shows.findById(1L).orElseThrow(); show.take(n);'
const LOCKED = 'Show show = shows.locked(1L).orElseThrow(); show.take(n);'
const app = ({ buy = PLAIN, move = '', version = false }) => SHOW.replace('BUY', buy).replace('MOVE', move).replace('int seats; protected Show()', `int seats; ${version ? '@Version int version; ' : ''}protected Show()`)
const post = url => t => t.http('POST', url)
/** Two people want seats. In the end, what's sold and what's left must be ten. */
const buying = (a, b, look = () => {}) => ({
  name: 'both at once', run: t => t.atOnce({
    callers: [['Ada', post(a)], ['Ben', post(b)]],
    judge: ([x, y], after) => {
      const [left, sold] = [after.http('GET', '/left?id=1').body, after.http('GET', '/sold').body]
      if (left + sold !== 10) return `${left} are left and ${sold} are sold, which makes ${left + sold}.`
      return look(x, y, left)
    },
  }),
})
const run = async (code, check) => { const { tests } = await grade({ level: { file: 'App.java', tests: [check] }, code }); return tests[0] }

describe('two requests at the same moment', () => {
  it('loses an update if nobody takes care', async () => {
    const { ok, message } = await run(app({}), buying('/buy?who=a&n=4', '/buy?who=b&n=3'))
    expect(ok).toBe(false)
    expect(message).toMatch(/which makes 1[34]\. This is how: (Ada|Ben) was at line \d+ when (Ada|Ben) came, and was done/)
  })
  it('tells the second one with a version, and nothing is lost', async () => {
    const seen = new Set()
    const { ok, message } = await run(app({ version: true }), buying('/buy?who=a&n=4', '/buy?who=b&n=3', (x, y) => { seen.add(`${x.status} ${y.status}`) }))
    expect(message ?? '').toBe('')
    expect(ok).toBe(true)
    expect([...seen].sort()).toEqual(['200 200', '200 409', '409 200'])
  })
  it('lets the second one wait for a lock, and then see what’s new', async () => {
    const { ok, message, trace } = await run(app({ buy: LOCKED }), buying('/buy?who=a&n=6', '/buy?who=b&n=6', (x, y, left) => (left !== 4 || [x.status, y.status].sort().join() !== '200,409' ? `left ${left}, ${x.status} ${y.status}` : null)))
    expect(message ?? '').toBe('')
    expect(ok).toBe(true)
    expect(trace.at(-1).gave).toMatch(/in all \d+ orders/)
  })
  it('gives no new data to whoever looked before the lock', async () => {
    const { ok, message } = await run(app({ buy: `if (who.equals("b")) shows.findById(1L); ${LOCKED}` }), buying('/buy?who=a&n=4', '/buy?who=b&n=3'))
    expect(ok).toBe(false)
    expect(message).toMatch(/had to wait \(line \d+\) until Ada was done/)
    expect((await run(app({ version: true, buy: `shows.findById(1L); ${LOCKED}` }), buying('/buy?who=a&n=4', '/buy?who=b&n=3'))).ok).toBe(true)
  })
  it('is safe with one UPDATE that checks and changes', async () => {
    const { ok, message } = await run(app({ buy: 'if (shows.take(1L, n) == 0) throw new IllegalStateException("sold out");' }), buying('/buy?who=a&n=6', '/buy?who=b&n=6', (x, y, left) => (left === 4 ? null : `left ${left}`)))
    expect(message ?? '').toBe('')
    expect(ok).toBe(true)
  })
  it('refuses the same unique value, also while the first isn’t certain yet', async () => {
    const seen = new Set()
    const { ok, message } = await run(app({ buy: 'if (sales.existsByWho(who)) throw new IllegalStateException("known");' }), {
      name: 'the same twice', run: t => t.atOnce({ callers: [['Ada', post('/buy?who=a&n=1')], ['Ben', post('/buy?who=a&n=1')]], judge: ([x, y], after) => { seen.add([x, y].find(r => r.status !== 200)?.body); return after.http('GET', '/names').body.length === 1 && [x.status, y.status].sort().join() === '200,409' ? null : 'two' } }),
    })
    expect(message ?? '').toBe('')
    expect(ok).toBe(true)
    expect([...seen].sort()).toEqual(['known', 'twice'])
  })
  it('notices when two wait for each other', async () => {
    const move = 'Show a = shows.locked(from).orElseThrow(); Show b = shows.locked(to).orElseThrow(); a.take(n); b.give(n);'
    const both = { name: 'there and back', run: t => t.atOnce({ callers: [['Ada', post('/move?from=1&to=2')], ['Ben', post('/move?from=2&to=1')]], judge: (_, after) => (after.http('GET', '/left?id=1').body === 10 ? null : 'lost') }) }
    const { ok, message } = await run(app({ move }), both)
    expect(ok).toBe(false)
    expect(message).toMatch(/^Nobody can move any more\./)
    const sorted = 'Show first = shows.locked(Math.min(from, to)).orElseThrow(); Show second = shows.locked(Math.max(from, to)).orElseThrow(); (from < to ? first : second).take(n); (from < to ? second : first).give(n);'
    const right = await run(app({ move: sorted }), both)
    expect(right.message ?? '').toBe('')
    expect(right.ok).toBe(true)
  })
})

describe('a pool that runs dry', () => {
  const slow = inside => `@Entity class Seat { @Id Long id; String owner; protected Seat() {} Seat(Long id) { this.id = id; } void setOwner(String o) { owner = o; } public String getOwner() { return owner; } }
interface Seats extends JpaRepository<Seat, Long> {}
@Component class Bank { void pay() { try { Thread.sleep(5000); } catch (InterruptedException e) { throw new IllegalStateException(e); } } }
@Service class Office { private final Seats seats; private final Bank bank; private final TransactionTemplate tx; Office(Seats seats, Bank bank, TransactionTemplate tx) { this.seats = seats; this.bank = bank; this.tx = tx; seats.save(new Seat(1L)); }
  ${inside ? '@Transactional public void buy() { seats.findById(1L).get().setOwner("held"); bank.pay(); seats.findById(1L).get().setOwner("paid"); }' : 'public void buy() { tx.executeWithoutResult(s -> seats.findById(1L).get().setOwner("held")); bank.pay(); tx.executeWithoutResult(s -> seats.findById(1L).get().setOwner("paid")); }'} }
@RestController class Web { private final Seats seats; private final Office office; Web(Seats seats, Office office) { this.seats = seats; this.office = office; }
  @PostMapping("/buy") String buy() { office.buy(); return "done"; }
  @GetMapping("/owner") String owner() { return "owner " + seats.findById(1L).get().getOwner(); }
  @GetMapping("/open") String open() { return "yes"; } }`
  const asked = async (code, settings) => {
    let replies
    const { ok, message } = await run(code, { name: 'meanwhile', settings: { 'spring.datasource.hikari.maximum-pool-size': '1', ...settings }, run: async t => { replies = await t.meanwhile(['POST', '/buy'], [['GET', '/owner'], ['GET', '/open']]) } })
    expect(message ?? '').toBe('')
    expect(ok).toBe(true)
    return replies.map(r => (r.status === 200 ? r.body : r.status))
  }
  const short = { 'spring.datasource.hikari.connection-timeout': '1000' }
  it('refuses others while a transaction waits for something slow', async () => {
    expect(await asked(slow(true), short)).toEqual(['done', 500, 'yes'])
  })
  it('makes them wait if that’s shorter than their patience', async () => {
    expect(await asked(slow(true))).toEqual(['done', 'owner paid', 'yes'])
  })
  it('keeps the connection until the answer is sent, unless open-in-view is off', async () => {
    expect(await asked(slow(false), short)).toEqual(['done', 500, 'yes'])
    expect(await asked(slow(false), { ...short, 'spring.jpa.open-in-view': 'false' })).toEqual(['done', 'owner held', 'yes'])
  })
})
