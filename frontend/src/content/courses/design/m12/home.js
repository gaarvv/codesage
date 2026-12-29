// The tests that come with the ticket platform when somebody takes it home.
import { file } from '../parts.js'

export default [
  file('seats/HallTest.java seats/hall.test.js', `
@SpringBootTest
class HallTest {
  private static final long TEN_MINUTES = 10 * 60 * 1000;

  @Autowired
  private Hall hall;
  @Autowired
  private Seats seats;

  @BeforeEach
  void threeFreeSeats() {
    seats.deleteAll();
    for (String name : List.of("A1", "A2", "A3")) seats.save(new Seat(name));
  }

  private String state(String seat, long now) {
    return seats.findById(seat).orElseThrow().state(now);
  }

  @Test
  void allOfThemOrNone() {
    hall.hold(1, List.of("A2"), 0);
    assertThrows(Refusal.class, () -> hall.hold(2, List.of("A1", "A2", "A3"), 1000));
    assertEquals("free", state("A1", 1000));
    assertEquals("free", state("A3", 1000));
  }

  @Test
  void aHoldEndsByItself() {
    hall.hold(1, List.of("A1"), 0);
    assertThrows(Refusal.class, () -> hall.sell(1, TEN_MINUTES + 1));
    hall.hold(2, List.of("A1"), TEN_MINUTES + 1);
    hall.release(1);
    assertEquals("held", state("A1", TEN_MINUTES + 2));
  }

  @Test
  void soldIsSold() {
    hall.hold(1, List.of("A1"), 0);
    hall.sell(1, 1000);
    hall.sell(1, 2000);
    hall.release(1);
    assertThrows(Refusal.class, () -> hall.hold(2, List.of("A1"), 2 * TEN_MINUTES));
    assertEquals("sold", state("A1", 2 * TEN_MINUTES));
  }

  @Test
  void twentyPeopleWantTheSameSeats() throws InterruptedException {
    AtomicInteger got = new AtomicInteger();
    CountDownLatch doors = new CountDownLatch(1);
    List<Thread> people = new ArrayList<>();
    for (int i = 1; i <= 20; i++) {
      long order = i;
      people.add(new Thread(() -> {
        try {
          doors.await();
          hall.hold(order, List.of("A1", "A2"), 0);
          got.incrementAndGet();
        } catch (InterruptedException | Refusal e) {
          // Somebody was faster.
        }
      }));
    }
    people.forEach(Thread::start);
    doors.countDown();
    for (Thread person : people) person.join();
    assertEquals(1, got.get());
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const { Hall } = require('./hall')

const TEN_MINUTES = 10 * 60 * 1000

let db
let hall
beforeEach(async () => {
  db = await PGlite.create() // a Postgres of its own, only in memory
  await db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'))
  hall = new Hall(work => db.transaction(one => work({
    async query(text, values) {
      const result = await one.query(text, values)
      return { ...result, rowCount: result.rows.length || result.affectedRows }
    },
  })))
})

async function state(seat, now) {
  const { rows: [{ sold, held_until: until }] } = await db.query('SELECT * FROM seats WHERE name = $1', [seat])
  return sold ? 'sold' : Number(until) > now ? 'held' : 'free'
}

test('all of them, or none', async () => {
  await hall.hold(1, ['A2'], 0)
  await assert.rejects(hall.hold(2, ['A1', 'A2', 'A3'], 1000), { status: 409 })
  assert.equal(await state('A1', 1000), 'free')
  assert.equal(await state('A3', 1000), 'free')
})

test('a hold ends by itself', async () => {
  await hall.hold(1, ['A1'], 0)
  await assert.rejects(hall.sell(1, TEN_MINUTES + 1), { status: 409 })
  await hall.hold(2, ['A1'], TEN_MINUTES + 1)
  await hall.release(1)
  assert.equal(await state('A1', TEN_MINUTES + 2), 'held')
})

test('sold is sold', async () => {
  await hall.hold(1, ['A1'], 0)
  await hall.sell(1, 1000)
  await hall.sell(1, 2000)
  await hall.release(1)
  await assert.rejects(hall.hold(2, ['A1'], 2 * TEN_MINUTES), { status: 409 })
  assert.equal(await state('A1', 2 * TEN_MINUTES), 'sold')
})

test('twenty people want the same seats', async () => {
  const all = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => hall.hold(i + 1, ['A1', 'A2'], 0)))
  assert.equal(all.filter(one => one.status === 'fulfilled').length, 1)
})
`),
  file('orders/OrderDeskTest.java orders/order-desk.test.js', `
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** The desk, with others that do what they're told. The real worker has the day off, so that nobody gets in the way. */
@SpringBootTest
class OrderDeskTest {
  @MockitoBean
  private Worker worker;
  @MockitoBean
  private SeatsClient seats;
  @MockitoBean
  private BankClient bank;
  @MockitoBean
  private KafkaTemplate<String, Object> kafka;
  @Autowired
  private OrderDesk desk;
  @Autowired
  private Orders orders;
  private long id;

  @BeforeEach
  void everythingGoesWell() {
    when(seats.hold(any())).thenReturn(true);
    when(seats.sell(any())).thenReturn(true);
    when(bank.pay(any())).thenReturn(true);
    when(kafka.send(any(), any(), any())).thenReturn(CompletableFuture.completedFuture(null));
    id = orders.save(new Order(UUID.randomUUID().toString(), "Ann", List.of("A1", "A2"), 9000)).getId();
  }

  /** As the worker does it. If nobody answers, it comes again later. */
  private String goOn() {
    try {
      desk.goOn(orders.findById(id).orElseThrow());
    } catch (NoAnswer e) {
      // Later, then.
    }
    return orders.findById(id).orElseThrow().getState();
  }

  @Test
  void allTheWay() {
    assertEquals("done", goOn());
    verify(kafka).send(eq("sold"), eq(String.valueOf(id)), any());
  }

  @Test
  void nobodyPaysForSeatsThatAreTaken() {
    when(seats.hold(any())).thenReturn(false);
    assertEquals("refused", goOn());
    verify(bank, never()).pay(any());
  }

  @Test
  void withoutMoneyTheSeatsAreFreeAgain() {
    when(bank.pay(any())).thenReturn(false);
    assertEquals("refused", goOn());
    verify(seats).release(any());
  }

  @Test
  void afterTenMinutesTheMoneyComesBack() {
    when(seats.sell(any())).thenReturn(false);
    assertEquals("refused", goOn());
    verify(bank).refund(any());
    verify(kafka, never()).send(any(), any(), any());
  }

  @Test
  void itGoesOnWhereItWas() {
    when(bank.pay(any())).thenThrow(new NoAnswer("Nobody there"));
    assertEquals("held", goOn());
    clearInvocations(seats, bank);
    doReturn(true).when(bank).pay(any());
    assertEquals("done", goOn());
    verify(seats, never()).hold(any());
  }

  @Test
  void itIsOnlyDoneWhenEverybodyKnows() {
    when(kafka.send(any(), any(), any())).thenReturn(CompletableFuture.failedFuture(new NoAnswer("Kafka is away")));
    assertThrows(RuntimeException.class, this::goOn);
    assertEquals("paid", orders.findById(id).orElseThrow().getState());
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')

// There’s no Kafka here. This writes down what was said.
let kafka
require.cache[require.resolve('./events')] = {
  loaded: true,
  exports: { publish: async (topic, key, value) => kafka(topic, key, value) },
}
const { NoAnswer } = require('./calls')
const { OrderDesk } = require('./order-desk')

/** Others that do what they’re told, and a diary of what they were asked. */
let diary
let says
let saved
let desk
beforeEach(() => {
  diary = []
  says = { hold: true, sell: true, pay: true }
  saved = { id: 7, guest: 'Ann', seats: ['A1', 'A2'], total: 9000, state: 'open', why: null }
  const told = name => async () => {
    diary.push(name)
    if (says[name] instanceof Error) throw says[name]
    return says[name]
  }
  kafka = async (topic, key, value) => { diary.push(\`\${topic} \${key} \${value.seats}\`) }
  // Think of a table: only what was saved is still there next time.
  desk = new OrderDesk(
    { save: async order => { saved = { ...order } } },
    { hold: told('hold'), sell: told('sell'), release: told('release') },
    { pay: told('pay'), refund: told('refund') },
  )
})

/** As the worker does it. If nobody answers, it comes again later. */
async function goOn() {
  try {
    await desk.goOn({ ...saved })
  } catch (error) {
    if (!(error instanceof NoAnswer)) throw error
  }
  return saved.state
}

test('all the way', async () => {
  assert.equal(await goOn(), 'done')
  assert.deepEqual(diary, ['hold', 'pay', 'sell', 'sold 7 A1,A2'])
})

test('nobody pays for seats that are taken', async () => {
  says.hold = false
  assert.equal(await goOn(), 'refused')
  assert.deepEqual(diary, ['hold'])
})

test('without money, the seats are free again', async () => {
  says.pay = false
  assert.equal(await goOn(), 'refused')
  assert.deepEqual(diary, ['hold', 'pay', 'release'])
})

test('after ten minutes, the money comes back', async () => {
  says.sell = false
  assert.equal(await goOn(), 'refused')
  assert.deepEqual(diary, ['hold', 'pay', 'sell', 'refund'])
})

test('it goes on where it was', async () => {
  says.pay = new NoAnswer('Nobody there')
  assert.equal(await goOn(), 'held')
  says.pay = true
  assert.equal(await goOn(), 'done')
  assert.deepEqual(diary, ['hold', 'pay', 'pay', 'sell', 'sold 7 A1,A2'])
})

test('it’s only done when everybody knows', async () => {
  kafka = async () => { throw new Error('Kafka is away') }
  await assert.rejects(goOn())
  assert.equal(saved.state, 'paid')
})
`),
  file('tickets/TicketOfficeTest.java tickets/ticket-office.test.js', `
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.kafka.test.context.EmbeddedKafka;

/** The whole service, with a real Kafka in memory. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EmbeddedKafka(topics = {"sold", "entered"}, bootstrapServersProperty = "spring.kafka.bootstrap-servers")
class TicketOfficeTest {
  record Paper(String seat, String guest, String code) {}

  @Autowired
  private KafkaTemplate<String, Object> kafka;
  @Autowired
  private Codes codes;
  private RestClient http;

  @BeforeEach
  void start(@LocalServerPort int port) {
    http = RestClient.create("http://localhost:" + port);
  }

  private void sell(long order, String... seats) {
    kafka.send("sold", String.valueOf(order), Map.of("order", order, "guest", "Ann", "seats", List.of(seats))).join();
  }

  /** News needs a moment to get round. */
  private List<Paper> tickets(long order, int count) throws InterruptedException {
    List<Paper> all = List.of();
    for (int i = 0; i < 100 && all.size() < count; i++) {
      Thread.sleep(200);
      all = http.get().uri("/tickets/{order}", order).retrieve().body(new ParameterizedTypeReference<List<Paper>>() {});
    }
    return all;
  }

  private int show(String code) {
    return http.post().uri("/entrance").contentType(MediaType.APPLICATION_JSON).body(Map.of("code", code))
        .exchange((request, answer) -> answer.getStatusCode().value());
  }

  @Test
  void oneTicketForEachSeatAndEachWorksOnce() throws InterruptedException {
    sell(1, "A1", "A2");
    List<Paper> papers = tickets(1, 2);
    assertEquals(List.of("A1", "A2"), papers.stream().map(Paper::seat).toList());
    assertEquals(200, show(papers.getFirst().code()));
    assertEquals(409, show(papers.getFirst().code()));
    assertEquals(200, show(papers.getLast().code()));
  }

  @Test
  void theSameEventGivesTheSameCodes() throws InterruptedException {
    sell(2, "B1");
    List<Paper> before = tickets(2, 1);
    sell(2, "B1");
    sell(3, "B2"); // Perhaps another partition, but then it's no slower.
    tickets(3, 1);
    assertEquals(before, tickets(2, 1));
  }

  @Test
  void aForgedCodeIsRefused() {
    String code = codes.write(new Pass("C1", "Ann"));
    assertEquals(400, show(code.substring(0, code.length() - 3)));
    assertEquals(400, show("let me in"));
  }

  @Test
  void whoWasInsideBeforeTheTableWasLostIsStillInside() throws InterruptedException {
    kafka.send("entered", "D1", Map.of("seat", "D1")).join();
    for (int i = 0; i < 100 && !inside().contains("D1"); i++) Thread.sleep(200);
    assertEquals(409, show(codes.write(new Pass("D1", "Ann"))));
  }

  private List<String> inside() {
    return http.get().uri("/inside").retrieve().body(new ParameterizedTypeReference<List<String>>() {});
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

// There’s no Kafka here. This remembers what was said, and can tell the listeners something.
let said
let tell
require.cache[require.resolve('./events')] = {
  loaded: true,
  exports: {
    publish: async (topic, key, value) => { said.push({ topic, key: String(key), value }) },
    listen: async (group, topic, work) => { tell[topic] = work },
  },
}
const { Codes } = require('./codes')
const { TicketOffice } = require('./ticket-office')

const codes = new Codes('a secret for this test')
const code = seat => codes.write({ seat, guest: 'Ann' })
const SOLD = { order: 7, guest: 'Ann', seats: ['A1', 'A2'] }

let db
let office
beforeEach(async () => {
  said = []
  tell = {}
  db = await PGlite.create() // a Postgres of its own, only in memory
  await db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'))
  const query = async (text, values) => {
    const result = await db.query(text, values)
    return { ...result, rowCount: result.rows.length || result.affectedRows }
  }
  office = new TicketOffice({ query }, codes)
  await office.start()
})
const tickets = async () => (await db.query('SELECT seat, code FROM tickets ORDER BY seat')).rows

test('one ticket for each seat, also if the event comes twice', async () => {
  await tell.sold(SOLD, '7')
  await tell.sold(SOLD, '7')
  assert.deepEqual(await tickets(), [{ seat: 'A1', code: code('A1') }, { seat: 'A2', code: code('A2') }])
})

test('each ticket works once', async () => {
  await tell.sold(SOLD, '7')
  assert.equal((await office.enter(code('A1'))).seat, 'A1')
  await assert.rejects(office.enter(code('A1')), { status: 409 })
  await office.enter(code('A2'))
  assert.deepEqual(said.map(({ topic, key }) => [topic, key]), [['entered', 'A1'], ['entered', 'A2']])
})

test('two doors at the same moment', async () => {
  await tell.sold(SOLD, '7')
  const both = await Promise.allSettled([office.enter(code('A1')), office.enter(code('A1'))])
  assert.equal(both.filter(one => one.status === 'fulfilled').length, 1)
})

test('a forged code is refused', async () => {
  await assert.rejects(office.enter(code('A1').slice(0, -3)), { status: 400 })
  await assert.rejects(office.enter('let me in'), { status: 400 })
})

test('who was inside before the table was lost is still inside', async () => {
  await tell.entered({ seat: 'A1' }, 'A1')
  await tell.sold(SOLD, '7')
  await assert.rejects(office.enter(code('A1')), { status: 409 })
})
`),
]
