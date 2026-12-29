// What the ticket platform starts with: everything around the three classes that the learner writes.
import { either } from '../../../language.js'
import { bankFiles } from '../bank.js'
import { kafkaFiles, settingsFile } from '../kafka.js'
import { file } from '../parts.js'
import { database, doorFiles, refusal, start } from '../service.js'

const seats = [
  either({ name: 'seats/Seat.java', code: `/** One seat in the hall. Somebody holds it until a certain moment, or has bought it for good. */
@Entity
@Table(name = "seats")
class Seat {
  @Id
  private String name;
  private Long orderId; // null as long as nobody has it
  private long heldUntil = 0; // in milliseconds, as from System.currentTimeMillis()
  private boolean sold = false;

  protected Seat() {}

  Seat(String name) {
    this.name = name;
  }

  String name() { return name; }

  /** Nobody has to clean up. Whoever looks also looks at the clock. */
  String state(long now) {
    if (sold) return "sold";
    return heldUntil > now ? "held" : "free";
  }
}

/** On the first day, somebody puts the chairs in: A1 to E8. */
@Component
class FirstDay implements CommandLineRunner {
  private final Seats seats;

  FirstDay(Seats seats) {
    this.seats = seats;
  }

  @Override
  public void run(String... args) {
    if (seats.count() > 0) return;
    for (String row : List.of("A", "B", "C", "D", "E")) {
      for (int number = 1; number <= 8; number++) seats.save(new Seat(row + number));
    }
  }
}
` }, { name: 'seats/schema.sql', code: `-- One row for each seat. Somebody holds it until a certain moment, or has bought it for good.
CREATE TABLE IF NOT EXISTS seats (
  name text PRIMARY KEY,
  order_id int, -- null as long as nobody has it
  held_until bigint NOT NULL DEFAULT 0, -- in milliseconds, as from Date.now()
  sold boolean NOT NULL DEFAULT false
);

INSERT INTO seats (name)
SELECT letter || number FROM unnest(ARRAY['A', 'B', 'C', 'D', 'E']) AS letter, generate_series(1, 8) AS number
ON CONFLICT DO NOTHING;
` }),
  either({ name: 'seats/SeatController.java', code: `record SeatView(String seat, String state) {}

record Wanted(List<String> seats) {}

/** Turns requests into calls to the hall. */
@RestController
class SeatController {
  private final Hall hall;
  private final Seats seats;

  SeatController(Hall hall, Seats seats) {
    this.hall = hall;
    this.seats = seats;
  }

  @GetMapping("/hall")
  List<SeatView> all() {
    long now = System.currentTimeMillis();
    return seats.findAllByOrderByName().stream().map(seat -> new SeatView(seat.name(), seat.state(now))).toList();
  }

  @PutMapping("/holds/{order}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void hold(@PathVariable long order, @RequestBody Wanted wanted) {
    hall.hold(order, wanted.seats(), System.currentTimeMillis());
  }

  @PostMapping("/holds/{order}/sell")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void sell(@PathVariable long order) {
    hall.sell(order, System.currentTimeMillis());
  }

  @DeleteMapping("/holds/{order}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void release(@PathVariable long order) {
    hall.release(order);
  }
}
` }, { name: 'seats/app.js', code: `const express = require('express')
const { db, prepare, transaction } = require('./db')
const { Hall } = require('./hall')
const { refusals } = require('./refusal')

const hall = new Hall(transaction)

/** Turns requests into calls to the hall. */
const app = express()
app.use(express.json())
app.get('/hall', async (req, res) => {
  // Nobody has to clean up. Whoever looks also looks at the clock.
  const { rows } = await db.query(
    "SELECT name AS seat, CASE WHEN sold THEN 'sold' WHEN held_until > $1 THEN 'held' ELSE 'free' END AS state FROM seats ORDER BY name",
    [Date.now()],
  )
  res.json(rows)
})
app.put('/holds/:order', async (req, res) => {
  await hall.hold(Number(req.params.order), req.body.seats, Date.now())
  res.sendStatus(204)
})
app.post('/holds/:order/sell', async (req, res) => {
  await hall.sell(Number(req.params.order), Date.now())
  res.sendStatus(204)
})
app.delete('/holds/:order', async (req, res) => {
  await hall.release(Number(req.params.order))
  res.sendStatus(204)
})
app.use(refusals)

${start(8081, `  await prepare()
`)}` }),
  database('seats'),
  refusal('seats'),
]

const orders = [
  either({ name: 'orders/Order.java', code: `/** What somebody wants, and how far it is. The state is "open", "held", "paid", "done" or "refused". */
@Entity
@Table(name = "orders")
class Order {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(unique = true)
  private String basket;
  private String guest;
  private String seats; // with spaces in between: "A1 A2"
  private int total;
  private String state = "open";
  private String why;

  protected Order() {}

  /** The page makes up the number of the basket. \`total\` is in cents. */
  Order(String basket, String guest, List<String> seats, int total) {
    this.basket = basket;
    this.guest = guest;
    this.seats = String.join(" ", seats);
    this.total = total;
  }

  void setState(String state) { this.state = state; }
  void setWhy(String why) { this.why = why; }

  public Long getId() { return id; }
  public String getGuest() { return guest; }
  public List<String> getSeats() { return List.of(seats.split(" ")); }
  public int getTotal() { return total; }
  public String getState() { return state; }
  public String getWhy() { return why; }
}

interface Orders extends JpaRepository<Order, Long> {
  Optional<Order> findByBasket(String basket);

  List<Order> findTop10ByOrderByIdDesc();

  List<Order> findByStateInOrderById(List<String> states);
}
` }, { name: 'orders/schema.sql', code: `-- What somebody wants, and how far it is.
CREATE TABLE IF NOT EXISTS orders (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  basket text NOT NULL UNIQUE, -- the page makes up this number
  guest text NOT NULL,
  seats text[] NOT NULL,
  total int NOT NULL, -- in cents
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'held', 'paid', 'done', 'refused')),
  why text
);
` }),
  either(undefined, { name: 'orders/orders.js', code: `/** The orders in the database. Each is { id, guest, seats, total, state, why }, and \`seats\` is a list. */
class Orders {
  #db

  constructor(db) {
    this.#db = db
  }

  /** If this basket is there already, it’s the same order. Gives back its id. */
  async add({ basket, guest, seats, total }) {
    await this.#db.query('INSERT INTO orders (basket, guest, seats, total) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [basket, guest, seats, total])
    const { rows: [{ id }] } = await this.#db.query('SELECT id FROM orders WHERE basket = $1', [basket])
    return id
  }

  /** Writes down how far it is. */
  async save({ id, state, why }) {
    await this.#db.query('UPDATE orders SET state = $2, why = $3 WHERE id = $1', [id, state, why])
  }

  async find(id) {
    const { rows: [order] } = await this.#db.query('SELECT * FROM orders WHERE id = $1', [id])
    return order
  }

  async latest() {
    const { rows } = await this.#db.query('SELECT * FROM orders ORDER BY id DESC LIMIT 10')
    return rows
  }

  /** All that aren’t finished. */
  async open() {
    const { rows } = await this.#db.query("SELECT * FROM orders WHERE state IN ('open', 'held', 'paid') ORDER BY id")
    return rows
  }
}

module.exports = { Orders }
` }),
  file('orders/Calls.java orders/calls.js', `
/** How this service asks others: never longer than a second. */
class Calls {
  private static final Duration PATIENCE = Duration.ofSeconds(1);

  static RestClient to(String url) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(PATIENCE);
    return RestClient.builder().baseUrl(url).requestFactory(limits).build();
  }
}

/** Nobody knows whether it has worked. */
class NoAnswer extends RuntimeException {
  NoAnswer(String message) {
    super(message);
  }
}
`, `
const PATIENCE = 1000 // milliseconds

/** Nobody knows whether it has worked. */
class NoAnswer extends Error {}

/** Asks another service, and gives back the status. Without an answer within a second, it throws NoAnswer. */
async function ask(method, url, body, headers = {}) {
  try {
    const { status } = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE),
    })
    return status
  } catch (error) {
    throw new NoAnswer(\`\${method} \${url}: \${error.message}\`)
  }
}

module.exports = { ask, NoAnswer }
`),
  file('orders/SeatsClient.java orders/seats-client.js', `
record Wanted(List<String> seats) {}

/** Asks \`seats\`. All of this may come twice for the same order. If the answer isn't clear, it throws NoAnswer. */
@Component
class SeatsClient {
  private final RestClient seats;

  SeatsClient(@Value("\${seats.url}") String url) {
    this.seats = Calls.to(url);
  }

  /** Holds the seats of this order for ten minutes. False if somebody else has one of them. */
  boolean hold(Order order) {
    return isYes(() -> seats.put().uri("/holds/{order}", order.getId()).body(new Wanted(order.getSeats())).retrieve().toBodilessEntity());
  }

  /** False if the ten minutes are over. Then it stays a no, however often you ask. */
  boolean sell(Order order) {
    return isYes(() -> seats.post().uri("/holds/{order}/sell", order.getId()).retrieve().toBodilessEntity());
  }

  /** Lets go of the seats of this order. */
  void release(Order order) {
    isYes(() -> seats.delete().uri("/holds/{order}", order.getId()).retrieve().toBodilessEntity());
  }

  private boolean isYes(Runnable question) {
    try {
      question.run();
      return true;
    } catch (HttpClientErrorException.Conflict e) {
      return false;
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }
}
`, `
const { ask, NoAnswer } = require('./calls')

/** Asks \`seats\`. All of this may come twice for the same order. If the answer isn’t clear, it throws NoAnswer. */
class SeatsClient {
  #url

  constructor(url) {
    this.#url = url
  }

  /** Holds the seats of this order for ten minutes. False if somebody else has one of them. */
  hold({ id, seats }) {
    return this.#isYes('PUT', \`/holds/\${id}\`, { seats })
  }

  /** False if the ten minutes are over. Then it stays a no, however often you ask. */
  sell({ id }) {
    return this.#isYes('POST', \`/holds/\${id}/sell\`)
  }

  /** Lets go of the seats of this order. */
  async release({ id }) {
    await this.#isYes('DELETE', \`/holds/\${id}\`)
  }

  async #isYes(method, path, body) {
    const status = await ask(method, this.#url + path, body)
    if (status === 204) return true
    if (status === 409) return false
    throw new NoAnswer(\`\${method} \${path}: the answer was \${status}\`)
  }
}

module.exports = { SeatsClient }
`),
  file('orders/BankClient.java orders/bank-client.js', `
record NewPayment(String card, int cents) {}

/** Asks the bank. The key comes from the number of the order, so nobody ever pays twice. */
@Component
class BankClient {
  private final RestClient bank;

  BankClient(@Value("\${bank.url}") String url) {
    this.bank = Calls.to(url);
  }

  /** False if there isn't enough money on the card. Throws NoAnswer if nobody knows. */
  boolean pay(Order order) {
    try {
      bank.post().uri("/payments").header("Idempotency-Key", "order-" + order.getId()).body(new NewPayment(order.getGuest(), order.getTotal())).retrieve().toBodilessEntity();
      return true;
    } catch (HttpClientErrorException e) {
      if (e.getStatusCode() == HttpStatus.PAYMENT_REQUIRED) return false;
      throw new NoAnswer(e.getMessage());
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }

  /** Gives the money back. That may come twice as well. */
  void refund(Order order) {
    try {
      bank.post().uri("/payments/{key}/refund", "order-" + order.getId()).retrieve().toBodilessEntity();
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }
}
`, `
const { ask, NoAnswer } = require('./calls')

/** Asks the bank. The key comes from the number of the order, so nobody ever pays twice. */
class BankClient {
  #url

  constructor(url) {
    this.#url = url
  }

  /** False if there isn’t enough money on the card. Throws NoAnswer if nobody knows. */
  async pay({ id, guest, total }) {
    const status = await ask('POST', \`\${this.#url}/payments\`, { card: guest, cents: total }, { 'Idempotency-Key': \`order-\${id}\` })
    if (status === 201) return true
    if (status === 402) return false
    throw new NoAnswer(\`The bank said \${status}\`)
  }

  /** Gives the money back. That may come twice as well. */
  async refund({ id }) {
    const status = await ask('POST', \`\${this.#url}/payments/order-\${id}/refund\`)
    if (status !== 200) throw new NoAnswer(\`The bank said \${status}\`)
  }
}

module.exports = { BankClient }
`),
  file('orders/Worker.java orders/worker.js', `
@Configuration
@EnableScheduling
class Timer {}

/** Goes on with every order that isn't finished: when it comes in, at the start, and then every two seconds. */
@Component
class Worker {
  private final OrderDesk desk;
  private final Orders orders;
  private final Set<Long> busy = ConcurrentHashMap.newKeySet();

  Worker(OrderDesk desk, Orders orders) {
    this.desk = desk;
    this.orders = orders;
  }

  /** Goes on with one of them, but never twice at the same moment. */
  void work(long id) {
    if (!busy.add(id)) return;
    try {
      desk.goOn(orders.findById(id).orElseThrow());
    } catch (NoAnswer e) {
      System.out.println("Order " + id + " has to wait. " + e.getMessage());
    } finally {
      busy.remove(id);
    }
  }

  @Scheduled(fixedDelay = 2000)
  void round() {
    for (Order order : orders.findByStateInOrderById(List.of("open", "held", "paid"))) {
      try {
        work(order.getId());
      } catch (RuntimeException e) {
        System.out.println("Order " + order.getId() + " is in trouble. " + e);
      }
    }
  }
}
`, `
const { NoAnswer } = require('./calls')

const PAUSE = 2000 // milliseconds

/** Goes on with every order that isn’t finished: when it comes in, at the start, and then every two seconds. */
class Worker {
  #desk
  #orders
  #busy = new Set()

  constructor(desk, orders) {
    this.#desk = desk
    this.#orders = orders
  }

  /** Goes on with one of them, but never twice at the same moment. */
  async work(id) {
    if (this.#busy.has(id)) return
    this.#busy.add(id)
    try {
      await this.#desk.goOn(await this.#orders.find(id))
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error
      console.log(\`Order \${id} has to wait. \${error.message}\`)
    } finally {
      this.#busy.delete(id)
    }
  }

  async round() {
    try {
      for (const { id } of await this.#orders.open()) {
        await this.work(id).catch(error => console.log(\`Order \${id} is in trouble. \${error}\`))
      }
    } catch (error) {
      console.error(error)
    }
    setTimeout(() => this.round(), PAUSE)
  }
}

module.exports = { Worker }
`),
  either({ name: 'orders/OrderController.java', code: `record NewOrder(String basket, String guest, List<String> seats) {}

/** Takes orders, and lets the worker begin at once. */
@RestController
class OrderController {
  private static final int PRICE = 4500; // in cents
  private static final int MOST = 6;

  private final Orders orders;
  private final Worker worker;

  OrderController(Orders orders, Worker worker) {
    this.orders = orders;
    this.worker = worker;
  }

  @GetMapping("/orders")
  List<Order> latest() {
    return orders.findTop10ByOrderByIdDesc();
  }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  Order place(@RequestBody NewOrder sent) {
    if (sent.basket() == null || sent.basket().isBlank()) throw new Refusal(HttpStatus.BAD_REQUEST, "Each basket needs a number");
    if (sent.guest() == null || sent.guest().isBlank()) throw new Refusal(HttpStatus.BAD_REQUEST, "Who pays?");
    if (sent.seats() == null || sent.seats().isEmpty() || sent.seats().size() > MOST) throw new Refusal(HttpStatus.BAD_REQUEST, "Pick between 1 and " + MOST + " seats");
    long id = write(new Order(sent.basket(), sent.guest(), sent.seats(), PRICE * sent.seats().size()), sent.basket());
    worker.work(id);
    return orders.findById(id).orElseThrow();
  }

  /** If this basket is there already, it's the same order. */
  private long write(Order order, String basket) {
    try {
      return orders.save(order).getId();
    } catch (DataIntegrityViolationException e) {
      return orders.findByBasket(basket).orElseThrow().getId();
    }
  }
}
` }, { name: 'orders/app.js', code: `const express = require('express')
const { BankClient } = require('./bank-client')
const { db, prepare } = require('./db')
const { OrderDesk } = require('./order-desk')
const { Orders } = require('./orders')
const { Refusal, refusals } = require('./refusal')
const { SeatsClient } = require('./seats-client')
const { Worker } = require('./worker')

const PRICE = 4500 // in cents
const MOST = 6

const orders = new Orders(db)
const seats = new SeatsClient(process.env.SEATS_URL ?? 'http://localhost:8081')
const bank = new BankClient(process.env.BANK_URL ?? 'http://localhost:8084')
const worker = new Worker(new OrderDesk(orders, seats, bank), orders)
const empty = text => typeof text !== 'string' || !text.trim()

/** Takes orders, and lets the worker begin at once. */
const app = express()
app.use(express.json())
app.get('/orders', async (req, res) => res.json(await orders.latest()))

app.post('/orders', async (req, res) => {
  const { basket, guest, seats } = req.body
  if (empty(basket)) throw new Refusal(400, 'Each basket needs a number')
  if (empty(guest)) throw new Refusal(400, 'Who pays?')
  if (!Array.isArray(seats) || seats.length < 1 || seats.length > MOST) throw new Refusal(400, \`Pick between 1 and \${MOST} seats\`)
  const id = await orders.add({ basket, guest, seats, total: PRICE * seats.length })
  await worker.work(id)
  res.status(201).json(await orders.find(id))
})
app.use(refusals)

${start(8082, `  await prepare()
  worker.round()
`)}` }),
  database('orders'),
  refusal('orders'),
  ...kafkaFiles('orders', { seats: 8081, bank: 8084 }),
]

const tickets = [
  either({ name: 'tickets/Ticket.java', code: `/** What somebody can show at the entrance. There's one for each seat. */
@Entity
@Table(name = "tickets")
class Ticket {
  @Id
  private String seat;
  private long orderId;
  private String guest;
  private String code;

  protected Ticket() {}

  Ticket(String seat, long orderId, String guest, String code) {
    this.seat = seat;
    this.orderId = orderId;
    this.guest = guest;
    this.code = code;
  }

  public String getSeat() { return seat; }
  public String getGuest() { return guest; }
  public String getCode() { return code; }
}

interface Tickets extends JpaRepository<Ticket, String> {
  List<Ticket> findByOrderIdOrderBySeat(long orderId);
}

/** A seat whose guest has come in. It stands in a table of its own, as the entrance also works without the other one. */
@Entity
@Table(name = "inside")
class Inside {
  @Id
  private String seat;
  @Version
  private Integer version; // Because of this, save() doesn't look first. If the seat is there already, it fails.

  protected Inside() {}

  Inside(String seat) {
    this.seat = seat;
  }

  public String getSeat() { return seat; }
}

/** save() throws a DataIntegrityViolationException if this seat is in here already. */
interface Guests extends JpaRepository<Inside, String> {}
` }, { name: 'tickets/schema.sql', code: `-- What somebody can show at the entrance. There’s one for each seat.
CREATE TABLE IF NOT EXISTS tickets (
  seat text PRIMARY KEY,
  order_id int NOT NULL,
  guest text NOT NULL,
  code text NOT NULL
);

-- A seat whose guest has come in. It’s a table of its own, as the entrance also works without the other one.
CREATE TABLE IF NOT EXISTS inside (
  seat text PRIMARY KEY
);
` }),
  file('tickets/Codes.java tickets/codes.js', `
/** What a code says. */
record Pass(String seat, String guest) {}

/** Writes codes that nobody else can write, as in the lesson. The same pass always has the same code. */
@Component
class Codes {
  private final SecretKeySpec key;

  Codes(@Value("\${ticket.secret}") String secret) {
    key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  String write(Pass pass) {
    String content = letters((pass.seat() + "|" + pass.guest()).getBytes(StandardCharsets.UTF_8));
    return content + "." + stamp(content);
  }

  /** Refuses with 400 if this isn't one of ours. */
  Pass read(String code) {
    String[] parts = code == null ? new String[0] : code.split("\\\\.", -1);
    if (parts.length != 2 || !MessageDigest.isEqual(stamp(parts[0]).getBytes(StandardCharsets.UTF_8), parts[1].getBytes(StandardCharsets.UTF_8))) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "This isn't one of our tickets");
    }
    String[] words = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8).split("\\\\|", 2);
    return new Pass(words[0], words[1]);
  }

  private String stamp(String text) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(key);
      return letters(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  private static String letters(byte[] bytes) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }
}
`, `
const { createHmac, timingSafeEqual } = require('node:crypto')
const { Refusal } = require('./refusal')

/** Writes codes that nobody else can write, as in the lesson. The same seat and guest always have the same code. */
class Codes {
  #secret

  constructor(secret) {
    this.#secret = secret
  }

  write({ seat, guest }) {
    const content = Buffer.from(\`\${seat}|\${guest}\`).toString('base64url')
    return \`\${content}.\${this.#stamp(content)}\`
  }

  /** Gives back { seat, guest }, or refuses with 400 if this isn’t one of ours. */
  read(code) {
    const [content, stamp, ...rest] = String(code ?? '').split('.')
    if (!stamp || rest.length || !same(this.#stamp(content), stamp)) throw new Refusal(400, 'This isn’t one of our tickets')
    const [seat, ...guest] = Buffer.from(content, 'base64url').toString().split('|')
    return { seat, guest: guest.join('|') }
  }

  #stamp(text) {
    return createHmac('sha256', this.#secret).update(text).digest('base64url')
  }
}

function same(one, other) {
  const [a, b] = [Buffer.from(one), Buffer.from(other)]
  return a.length === b.length && timingSafeEqual(a, b)
}

module.exports = { Codes }
`),
  either({ name: 'tickets/TicketController.java', code: `record Shown(String code) {}

/** Gives out the tickets, and stands at the entrance. */
@RestController
class TicketController {
  private final TicketOffice office;
  private final Tickets tickets;
  private final Guests guests;

  TicketController(TicketOffice office, Tickets tickets, Guests guests) {
    this.office = office;
    this.tickets = tickets;
    this.guests = guests;
  }

  @GetMapping("/tickets/{order}")
  List<Ticket> of(@PathVariable long order) {
    return tickets.findByOrderIdOrderBySeat(order);
  }

  /** The seats of everybody who has come in. */
  @GetMapping("/inside")
  List<String> inside() {
    return guests.findAll().stream().map(Inside::getSeat).sorted().toList();
  }

  @PostMapping("/entrance")
  Pass enter(@RequestBody Shown shown) {
    return office.enter(shown.code());
  }
}
` }, { name: 'tickets/app.js', code: `const express = require('express')
const { Codes } = require('./codes')
const { db, prepare } = require('./db')
const { refusals } = require('./refusal')
const { TicketOffice } = require('./ticket-office')

const office = new TicketOffice(db, new Codes(process.env.TICKET_SECRET ?? 'only-for-trying-out'))

/** Gives out the tickets, and stands at the entrance. */
const app = express()
app.use(express.json())
app.get('/tickets/:order', async (req, res) => {
  const { rows } = await db.query('SELECT seat, guest, code FROM tickets WHERE order_id = $1 ORDER BY seat', [req.params.order])
  res.json(rows)
})
/** The seats of everybody who has come in. */
app.get('/inside', async (req, res) => {
  const { rows } = await db.query('SELECT seat FROM inside ORDER BY seat')
  res.json(rows.map(r => r.seat))
})
app.post('/entrance', async (req, res) => res.json(await office.enter(req.body.code)))
app.use(refusals)

${start(8083, `  await prepare()
  await office.start()
`)}` }),
  database('tickets'),
  refusal('tickets'),
  ...kafkaFiles('tickets', {}, '# What the stamp is made with. Whoever knows it can print tickets\nticket.secret=${TICKET_SECRET:only-for-trying-out}\n'),
]

export const given = [
  ...doorFiles({ seats: 8081, orders: 8082, tickets: 8083, bank: 8084 }, '/api/seats/hall goes to the service seats as /hall'),
  ...seats,
  ...orders,
  ...tickets,
  ...bankFiles(8084),
]

/** What the people do who look after the servers. It comes with the new rule. */
export const recover = [{ name: 'tickets/recover.sh', readme: ['When the database of `tickets` is lost', 'Everything that has ever happened is still in Kafka. This makes a new, empty database, and lets `tickets` hear all of it again. The codes and the people inside should be the same after that:'], code: `#!/bin/sh
# What to do when the database of tickets is lost. Run this in the folder with compose.yaml:
#   sh tickets/recover.sh
set -e

docker compose stop tickets

# A new database, with nothing in it
docker compose exec -T database psql -U postgres -c 'DROP DATABASE IF EXISTS tickets' -c 'CREATE DATABASE tickets'

# Kafka remembers how far tickets has come. Now it has to begin again
docker compose exec -T kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 \\
  --group tickets --all-topics --reset-offsets --to-earliest --execute

docker compose start tickets
` }]
