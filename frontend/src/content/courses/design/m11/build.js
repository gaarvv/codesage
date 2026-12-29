// The build of module 11: a kiosk for what people forgot at home. A shop, a shelf and a bank, and nobody pays for nothing.
import { careful, survives, tidy, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { settingsFile } from '../kafka.js'
import { check, file, neat } from '../parts.js'
import { doorFiles, refusal, start } from '../service.js'
import page from './page.js'

// ---- What the checks do ----
let baskets = 0
const wish = more => ({ basket: `basket-${++baskets}`, item: 'Umbrella', count: 1, card: 'Ann', place: 'Platform 3', ...more })
/** Buys something, and gives back the purchase as the shop answers it. */
async function buy(t, more) {
  const { status, body } = await t.http('POST', '/api/shop/purchases', { body: wish(more) })
  if (status !== 201) throw new Error(`A purchase should be answered with 201, but the answer was ${status}${body?.error ? `, “${body.error}”` : ''}`)
  return body
}
async function list(t, url) {
  const { status, body } = await t.http('GET', url)
  if (status !== 200 || !Array.isArray(body)) throw new Error(`GET ${url} should answer 200 with a list, but answered ${status}`)
  return body
}
const left = async (t, item = 'Umbrella') => (await list(t, '/api/stock/shelf')).find(g => g.item === item)?.pieces
const money = async (t, card = 'Ann') => (await list(t, '/api/bank/cards')).find(c => c.name === card)?.cents
const purchases = t => list(t, '/api/shop/purchases')
const state = async (t, id) => (await purchases(t)).find(p => p.id === id)?.state
const payments = async t => (await list(t, '/api/bank/payments')).map(p => p.state)
/** How it ended: the state, the umbrellas on the shelf, and the money on Ann's card. */
const ending = async (t, id) => ({ state: await state(t, id), umbrellas: await left(t), money: await money(t) })
const BOUGHT = { state: 'done', umbrellas: 4, money: 18100 }
const AS_BEFORE = { state: 'refused', umbrellas: 5, money: 20000 }
/** Otherwise, the answer that gets lost would be one of ours. */
const asked = (t, who) => { if (!t.calls(who).some(c => c.from === 'shop')) throw new Error(`Somebody bought an umbrella, but the shop never asked \`${who}\`.`) }
const hasReason = (t, purchase) => t.assert.ok(typeof purchase?.why === 'string' && purchase.why.trim(), 'A refused purchase should say why, in `why`. That’s the message of the `Refused` that the step has thrown.')
const shelf = (t, method, id, body) => t.at('stock').http(method, `/orders/${id}`, body && { body })
const takes = async (t, id, pieces = 2) => {
  const { status } = await shelf(t, 'PUT', id, { item: 'Umbrella', pieces })
  if (status !== 204) throw new Error(`Taking ${pieces} umbrellas for order ${id} should work, but \`stock\` answered ${status}`)
}
const back = async (t, id) => {
  const { status } = await shelf(t, 'DELETE', id)
  if (status !== 204) throw new Error(`Putting back order ${id} should always work, but \`stock\` answered ${status}`)
}

// ---- What each service gets ----
/** A database, and all or nothing. Services share nothing, so each has its own. */
const database = service => either(undefined, { name: `${service}/db.js`, code: `const fs = require('node:fs')
const path = require('node:path')
const { Pool } = require('pg')

const db = new Pool({ connectionString: process.env.DATABASE_URL })

/** Creates the tables, if they aren’t there yet. */
const prepare = () => db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))

/** Does all of it or nothing: transaction(async one => { await one.query('…'); await one.query('…') }) */
async function transaction(work) {
  const one = await db.connect()
  try {
    await one.query('BEGIN')
    const answer = await work(one)
    await one.query('COMMIT')
    return answer
  } catch (error) {
    await one.query('ROLLBACK')
    throw error
  } finally {
    one.release()
  }
}

module.exports = { db, prepare, transaction }
` })

const stock = [
  either({ name: 'stock/Good.java', code: `/** What lies on the shelf, and how many of them. */
@Entity
@Table(name = "goods")
class Good {
  @Id
  private String item;
  private int pieces;

  protected Good() {}

  Good(String item, int pieces) {
    this.item = item;
    this.pieces = pieces;
  }

  public String getItem() { return item; }
  public int getPieces() { return pieces; }
}

interface Goods extends JpaRepository<Good, String> {
  List<Good> findAllByOrderByItem();

  /** Takes some away, if there are that many. Gives back how many rows it has changed: 1, or 0. */
  @Modifying
  @Query("update Good g set g.pieces = g.pieces - :pieces where g.item = :item and g.pieces >= :pieces")
  int take(@Param("item") String item, @Param("pieces") int pieces);

  @Modifying
  @Query("update Good g set g.pieces = g.pieces + :pieces where g.item = :item")
  int add(@Param("item") String item, @Param("pieces") int pieces);
}

/** On the first day, somebody fills the shelf. */
@Component
class FirstDay implements CommandLineRunner {
  private final Goods goods;

  FirstDay(Goods goods) {
    this.goods = goods;
  }

  @Override
  public void run(String... args) {
    if (goods.count() > 0) return;
    goods.saveAll(List.of(new Good("Umbrella", 5), new Good("Phone charger", 3), new Good("Socks", 8), new Good("Neck pillow", 1), new Good("Toothbrush", 6)));
  }
}
` }, { name: 'stock/schema.sql', code: `-- What lies on the shelf, and how many of them.
CREATE TABLE IF NOT EXISTS goods (
  item text PRIMARY KEY,
  pieces int NOT NULL CHECK (pieces >= 0)
);

-- What was taken for an order, and whether it was put back. The row always stays.
CREATE TABLE IF NOT EXISTS taken (
  order_id int PRIMARY KEY,
  item text NOT NULL,
  pieces int NOT NULL,
  back boolean NOT NULL DEFAULT false
);

INSERT INTO goods VALUES ('Umbrella', 5), ('Phone charger', 3), ('Socks', 8), ('Neck pillow', 1), ('Toothbrush', 6)
ON CONFLICT DO NOTHING;
` }),
  either({ name: 'stock/Taken.java', code: `/** What was taken for an order, and whether it was put back. The row always stays. */
@Entity
@Table(name = "taken")
class Taken {
  @Id
  private Long orderId;
  private String item;
  private int pieces;
  private boolean back = false;

  protected Taken() {}

  Taken(long orderId, String item, int pieces) {
    this.orderId = orderId;
    this.item = item;
    this.pieces = pieces;
  }

  String item() { return item; }
  int pieces() { return pieces; }
}

interface TakenBook extends JpaRepository<Taken, Long> {
  /** Marks it as put back. Gives back 1, or 0 if there's no such order, or if it's back already. */
  @Modifying
  @Query("update Taken t set t.back = true where t.orderId = :order and t.back = false")
  int putBack(@Param("order") long order);
}
` }, undefined),
  either({ name: 'stock/StockController.java', code: `record Wanted(String item, int pieces) {}

/** Turns requests into calls to the shelf. */
@RestController
class StockController {
  private final Shelf shelf;
  private final Goods goods;

  StockController(Shelf shelf, Goods goods) {
    this.shelf = shelf;
    this.goods = goods;
  }

  @GetMapping("/shelf")
  List<Good> all() {
    return goods.findAllByOrderByItem();
  }

  @PutMapping("/orders/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void take(@PathVariable long id, @RequestBody Wanted wanted) {
    shelf.take(id, wanted.item(), wanted.pieces());
  }

  @DeleteMapping("/orders/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void putBack(@PathVariable long id) {
    shelf.putBack(id);
  }
}
` }, { name: 'stock/app.js', code: `const express = require('express')
const { db, prepare, transaction } = require('./db')
const { refusals } = require('./refusal')
const { Shelf } = require('./shelf')

const shelf = new Shelf(transaction)

/** Turns requests into calls to the shelf. */
const app = express()
app.use(express.json())
app.get('/shelf', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM goods ORDER BY item')
  res.json(rows)
})
app.put('/orders/:id', async (req, res) => {
  await shelf.take(Number(req.params.id), req.body.item, req.body.pieces)
  res.sendStatus(204)
})
app.delete('/orders/:id', async (req, res) => {
  await shelf.putBack(Number(req.params.id))
  res.sendStatus(204)
})
app.use(refusals)

${start(8082, `  await prepare()
`)}` }),
  database('stock'),
  refusal('stock'),
]

const bank = [
  either({ name: 'bank/Payment.java', code: `/** Somebody's card, and what's on it, in cents. */
@Entity
@Table(name = "cards")
class Card {
  @Id
  private String name;
  private int cents;

  protected Card() {}

  Card(String name, int cents) {
    this.name = name;
    this.cents = cents;
  }

  public String getName() { return name; }
  public int getCents() { return cents; }
}

interface Cards extends JpaRepository<Card, String> {
  List<Card> findAllByOrderByName();

  @Modifying
  @Query("update Card c set c.cents = c.cents - :cents where c.name = :name and c.cents >= :cents")
  int take(@Param("name") String name, @Param("cents") int cents);

  @Modifying
  @Query("update Card c set c.cents = c.cents + :cents where c.name = :name")
  int give(@Param("name") String name, @Param("cents") int cents);
}

/** A payment. Its id is the key that it came with. The state is "paid", "refused" or "refunded". */
@Entity
@Table(name = "payments")
class Payment {
  @Id
  private String id;
  private String card;
  private int cents;
  private String state;

  protected Payment() {}

  Payment(String id, String card, int cents, String state) {
    this.id = id;
    this.card = card;
    this.cents = cents;
    this.state = state;
  }

  public String getId() { return id; }
  public String getCard() { return card; }
  public int getCents() { return cents; }
  public String getState() { return state; }
}

interface Payments extends JpaRepository<Payment, String> {
  /** Gives back 1, or 0 if it isn't paid, or if the money is back already. */
  @Modifying(clearAutomatically = true)
  @Query("update Payment p set p.state = 'refunded' where p.id = :id and p.state = 'paid'")
  int refund(@Param("id") String id);
}
` }, { name: 'bank/schema.sql', code: `-- Somebody’s card, and what’s on it, in cents.
CREATE TABLE IF NOT EXISTS cards (
  name text PRIMARY KEY,
  cents int NOT NULL CHECK (cents >= 0)
);

-- A payment. Its id is the key that it came with.
CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY,
  card text NOT NULL,
  cents int NOT NULL,
  state text NOT NULL CHECK (state IN ('paid', 'refused', 'refunded'))
);

INSERT INTO cards VALUES ('Ann', 20000), ('Ben', 500) ON CONFLICT DO NOTHING;
` }),
  either({ name: 'bank/Bank.java', code: `/** Takes money, and gives it back. The same key is the same payment, whatever happened to the answer. */
@Service
class Bank implements CommandLineRunner {
  private final Cards cards;
  private final Payments payments;

  Bank(Cards cards, Payments payments) {
    this.cards = cards;
    this.payments = payments;
  }

  @Override
  public void run(String... args) {
    if (cards.count() == 0) cards.saveAll(List.of(new Card("Ann", 20000), new Card("Ben", 500)));
  }

  /** A no is written down as well. So it's still a no if the same payment comes again. */
  @Transactional
  Payment pay(String key, String card, int cents) {
    Payment known = payments.findById(key).orElse(null);
    if (known != null && (!known.getCard().equals(card) || known.getCents() != cents)) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "This key belongs to another payment");
    }
    if (known != null) return known;
    boolean enough = cards.take(card, cents) == 1;
    return payments.save(new Payment(key, card, cents, enough ? "paid" : "refused"));
  }

  @Transactional
  Payment refund(String key) {
    boolean owed = payments.refund(key) == 1;
    Payment payment = payments.findById(key).orElseThrow(() -> new Refusal(HttpStatus.NOT_FOUND, "Nobody has paid with this key"));
    if (owed) cards.give(payment.getCard(), payment.getCents());
    return payment;
  }
}

record NewPayment(String card, int cents) {}

/** Turns requests into calls to the bank. */
@RestController
class BankController {
  private final Bank bank;
  private final Cards cards;
  private final Payments payments;

  BankController(Bank bank, Cards cards, Payments payments) {
    this.bank = bank;
    this.cards = cards;
    this.payments = payments;
  }

  @GetMapping("/cards")
  List<Card> cards() {
    return cards.findAllByOrderByName();
  }

  @GetMapping("/payments")
  List<Payment> payments() {
    return payments.findAll();
  }

  @PostMapping("/payments")
  @ResponseStatus(HttpStatus.CREATED)
  Payment pay(@RequestHeader("Idempotency-Key") String key, @RequestBody NewPayment sent) {
    Payment payment = bank.pay(key, sent.card(), sent.cents());
    if (payment.getState().equals("refused")) throw new Refusal(HttpStatus.PAYMENT_REQUIRED, "There isn't enough money on this card");
    return payment;
  }

  @PostMapping("/payments/{key}/refund")
  Payment refund(@PathVariable String key) {
    return bank.refund(key);
  }
}
` }, { name: 'bank/bank.js', code: `const { Refusal } = require('./refusal')

/** Takes money, and gives it back. The same key is the same payment, whatever happened to the answer. */
class Bank {
  #transaction

  constructor(transaction) {
    this.#transaction = transaction
  }

  /** A no is written down as well. So it’s still a no if the same payment comes again. */
  pay(key, card, cents) {
    return this.#transaction(async one => {
      const { rows: [known] } = await one.query('SELECT * FROM payments WHERE id = $1', [key])
      if (known && (known.card !== card || known.cents !== cents)) throw new Refusal(400, 'This key belongs to another payment')
      if (known) return known
      const { rowCount } = await one.query('UPDATE cards SET cents = cents - $2 WHERE name = $1 AND cents >= $2', [card, cents])
      const { rows: [payment] } = await one.query('INSERT INTO payments VALUES ($1, $2, $3, $4) RETURNING *', [key, card, cents, rowCount ? 'paid' : 'refused'])
      return payment
    })
  }

  refund(key) {
    return this.#transaction(async one => {
      const { rows: [owed] } = await one.query("UPDATE payments SET state = 'refunded' WHERE id = $1 AND state = 'paid' RETURNING *", [key])
      if (owed) {
        await one.query('UPDATE cards SET cents = cents + $2 WHERE name = $1', [owed.card, owed.cents])
        return owed
      }
      const { rows: [payment] } = await one.query('SELECT * FROM payments WHERE id = $1', [key])
      if (!payment) throw new Refusal(404, 'Nobody has paid with this key')
      return payment
    })
  }
}

module.exports = { Bank }
` }),
  either(undefined, { name: 'bank/app.js', code: `const express = require('express')
const { Bank } = require('./bank')
const { db, prepare, transaction } = require('./db')
const { Refusal, refusals } = require('./refusal')

const bank = new Bank(transaction)

/** Turns requests into calls to the bank. */
const app = express()
app.use(express.json())
app.get('/cards', async (req, res) => res.json((await db.query('SELECT * FROM cards ORDER BY name')).rows))
app.get('/payments', async (req, res) => res.json((await db.query('SELECT * FROM payments')).rows))

app.post('/payments', async (req, res) => {
  const key = req.get('Idempotency-Key')
  if (!key) throw new Refusal(400, 'A payment needs a key, in the header Idempotency-Key')
  const payment = await bank.pay(key, req.body.card, req.body.cents)
  if (payment.state === 'refused') throw new Refusal(402, 'There isn’t enough money on this card')
  res.status(201).json(payment)
})
app.post('/payments/:key/refund', async (req, res) => res.json(await bank.refund(req.params.key)))
app.use(refusals)

${start(8083, `  await prepare()
`)}` }),
  database('bank'),
  refusal('bank'),
]

/** What has to be done, one after the other. In Java, @Order does that. */
const steps = (...more) => either(undefined, { name: 'shop/steps.js', code: `const { PayStep } = require('./pay-step')
const { TakeStep } = require('./take-step')
${more.map(([, , line]) => `${line}\n`).join('')}
/** What has to be done for each purchase, one after the other. */
const steps = [
  new TakeStep(process.env.STOCK_URL ?? 'http://localhost:8082'),
  new PayStep(process.env.BANK_URL ?? 'http://localhost:8083'),
${more.map(([name, port]) => `  new ${name}(process.env.${port[0]} ?? 'http://localhost:${port[1]}'),\n`).join('')}]

module.exports = { steps }
` })

const shop = [
  either({ name: 'shop/Purchase.java', code: `/**
 * What somebody buys, and how far it is. \`step\` is how many steps are done. The state is
 * "open", "undoing", "done" or "refused".
 */
@Entity
@Table(name = "purchases")
class Purchase {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(unique = true)
  private String basket;
  private String item;
  private int count;
  private String card;
  private String place;
  private int total;
  private int step = 0;
  private String state = "open";
  private String why;

  protected Purchase() {}

  /** The page makes up the number of the basket. \`total\` is in cents. */
  Purchase(String basket, String item, int count, String card, String place, int total) {
    this.basket = basket;
    this.item = item;
    this.count = count;
    this.card = card;
    this.place = place;
    this.total = total;
  }

  void setStep(int step) { this.step = step; }
  void setState(String state) { this.state = state; }
  void setWhy(String why) { this.why = why; }

  public Long getId() { return id; }
  public String getItem() { return item; }
  public int getCount() { return count; }
  public String getCard() { return card; }
  public String getPlace() { return place; }
  public int getTotal() { return total; }
  public int getStep() { return step; }
  public String getState() { return state; }
  public String getWhy() { return why; }
}

interface Purchases extends JpaRepository<Purchase, Long> {
  Optional<Purchase> findByBasket(String basket);

  List<Purchase> findTop10ByOrderByIdDesc();

  List<Purchase> findByStateInOrderById(List<String> states);
}
` }, { name: 'shop/schema.sql', code: `-- What somebody buys, and how far it is.
CREATE TABLE IF NOT EXISTS purchases (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  basket text NOT NULL UNIQUE, -- the page makes up this number
  item text NOT NULL,
  count int NOT NULL,
  card text NOT NULL,
  place text NOT NULL,
  total int NOT NULL, -- in cents
  step int NOT NULL DEFAULT 0, -- how many steps are done
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'undoing', 'done', 'refused')),
  why text
);
` }),
  either(undefined, { name: 'shop/purchases.js', code: `/** The purchases in the database. Each is { id, item, count, card, place, total, step, state, why }. */
class Purchases {
  #db

  constructor(db) {
    this.#db = db
  }

  /** If this basket is there already, it’s the same purchase. Gives back its id. */
  async add({ basket, item, count, card, place, total }) {
    await this.#db.query(
      'INSERT INTO purchases (basket, item, count, card, place, total) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
      [basket, item, count, card, place, total],
    )
    const { rows: [{ id }] } = await this.#db.query('SELECT id FROM purchases WHERE basket = $1', [basket])
    return id
  }

  /** Writes down how far it is. */
  async save({ id, step, state, why }) {
    await this.#db.query('UPDATE purchases SET step = $2, state = $3, why = $4 WHERE id = $1', [id, step, state, why])
  }

  async find(id) {
    const { rows: [purchase] } = await this.#db.query('SELECT * FROM purchases WHERE id = $1', [id])
    return purchase
  }

  async latest() {
    const { rows } = await this.#db.query('SELECT * FROM purchases ORDER BY id DESC LIMIT 10')
    return rows
  }

  /** All that aren’t finished, forwards or backwards. */
  async open() {
    const { rows } = await this.#db.query("SELECT * FROM purchases WHERE state IN ('open', 'undoing') ORDER BY id")
    return rows
  }
}

module.exports = { Purchases }
` }),
  file('shop/Step.java shop/step.js', `
/** One thing that has to be done for a purchase, and the way back. */
interface Step {
  /** What it says on the page when it's done. */
  String name();

  /** Does it. It may come twice for the same purchase. Throws Refused or NoAnswer if it doesn't work. */
  void run(Purchase purchase);

  /** Undoes it. That may come twice as well. Throws NoAnswer if it doesn't work. */
  void undo(Purchase purchase);
}

/** A clear no. It makes no sense to ask again. The message is for the guest. */
class Refused extends RuntimeException {
  Refused(String message) {
    super(message);
  }
}

/** Nobody knows whether it has worked. */
class NoAnswer extends RuntimeException {
  NoAnswer(String message) {
    super(message);
  }
}
`, `
// A step is one thing that has to be done for a purchase, and the way back. It has
//   name            what it says on the page when it’s done
//   run(purchase)   does it. It may come twice for the same purchase. Throws Refused or NoAnswer if it doesn’t work.
//   undo(purchase)  undoes it. That may come twice as well. Throws NoAnswer if it doesn’t work.

/** A clear no. It makes no sense to ask again. The message is for the guest. */
class Refused extends Error {}

/** Nobody knows whether it has worked. */
class NoAnswer extends Error {}

module.exports = { Refused, NoAnswer }
`),
  file('shop/Calls.java shop/calls.js', `
/** How this shop asks others: never longer than a second. */
class Calls {
  private static final Duration PATIENCE = Duration.ofSeconds(1);

  /** After that second, there's a RestClientException, as if nobody were there. */
  static RestClient to(String url) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(PATIENCE);
    return RestClient.builder().baseUrl(url).requestFactory(limits).build();
  }
}
`, `
const { NoAnswer } = require('./step')

const PATIENCE = 1000 // milliseconds

/**
 * Asks another service: ask('PUT', 'http://…/orders/7', { item: 'Socks' }, { 'Some-Header': '…' }).
 * Gives back { status, body }, whatever the status is. Without an answer within a second, it throws NoAnswer.
 */
async function ask(method, url, body, headers = {}) {
  try {
    const answer = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE),
    })
    const text = await answer.text()
    return { status: answer.status, body: text ? JSON.parse(text) : null }
  } catch (error) {
    throw new NoAnswer(\`\${method} \${url}: \${error.message}\`)
  }
}

module.exports = { ask }
`),
  file('shop/TakeStep.java shop/take-step.js', `
record Wanted(String item, int pieces) {}

/** Takes the goods off the shelf. */
@Component
@Order(1)
class TakeStep implements Step {
  private final RestClient stock;

  TakeStep(@Value("\${stock.url}") String url) {
    this.stock = Calls.to(url);
  }

  @Override
  public String name() {
    return "Taken off the shelf";
  }

  @Override
  public void run(Purchase purchase) {
    try {
      stock.put().uri("/orders/{id}", purchase.getId()).body(new Wanted(purchase.getItem(), purchase.getCount())).retrieve().toBodilessEntity();
    } catch (HttpClientErrorException.Conflict e) {
      throw new Refused("There aren't that many left");
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }

  @Override
  public void undo(Purchase purchase) {
    try {
      stock.delete().uri("/orders/{id}", purchase.getId()).retrieve().toBodilessEntity();
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }
}
`, `
const { ask } = require('./calls')
const { NoAnswer, Refused } = require('./step')

/** Takes the goods off the shelf. */
class TakeStep {
  name = 'Taken off the shelf'
  #stock

  constructor(url) {
    this.#stock = url
  }

  async run({ id, item, count }) {
    const { status } = await ask('PUT', \`\${this.#stock}/orders/\${id}\`, { item, pieces: count })
    if (status === 409) throw new Refused('There aren’t that many left')
    if (status !== 204) throw new NoAnswer(\`The stock said \${status}\`)
  }

  async undo({ id }) {
    const { status } = await ask('DELETE', \`\${this.#stock}/orders/\${id}\`)
    if (status !== 204) throw new NoAnswer(\`The stock said \${status}\`)
  }
}

module.exports = { TakeStep }
`),
  steps(),
  file('shop/Worker.java shop/worker.js', `
@Configuration
@EnableScheduling
class Clock {}

/** Goes on with every purchase that isn't finished: when it comes in, at the start, and then every two seconds. */
@Component
class Worker {
  private final Checkout checkout;
  private final Purchases purchases;
  private final Set<Long> busy = ConcurrentHashMap.newKeySet();

  Worker(Checkout checkout, Purchases purchases) {
    this.checkout = checkout;
    this.purchases = purchases;
  }

  /** Goes on with one of them, but never twice at the same moment. */
  void work(long id) {
    if (!busy.add(id)) return;
    try {
      checkout.goOn(purchases.findById(id).orElseThrow());
    } catch (NoAnswer e) {
      System.out.println("Purchase " + id + " has to wait. " + e.getMessage());
    } finally {
      busy.remove(id);
    }
  }

  @Scheduled(fixedDelay = 2000)
  void round() {
    for (Purchase purchase : purchases.findByStateInOrderById(List.of("open", "undoing"))) {
      try {
        work(purchase.getId());
      } catch (RuntimeException e) {
        System.out.println("Purchase " + purchase.getId() + " is in trouble. " + e);
      }
    }
  }
}
`, `
const { NoAnswer } = require('./step')

const PAUSE = 2000 // milliseconds

/** Goes on with every purchase that isn’t finished: when it comes in, at the start, and then every two seconds. */
class Worker {
  #checkout
  #purchases
  #busy = new Set()

  constructor(checkout, purchases) {
    this.#checkout = checkout
    this.#purchases = purchases
  }

  /** Goes on with one of them, but never twice at the same moment. */
  async work(id) {
    if (this.#busy.has(id)) return
    this.#busy.add(id)
    try {
      await this.#checkout.goOn(await this.#purchases.find(id))
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error
      console.log(\`Purchase \${id} has to wait. \${error.message}\`)
    } finally {
      this.#busy.delete(id)
    }
  }

  async round() {
    try {
      for (const { id } of await this.#purchases.open()) {
        await this.work(id).catch(error => console.log(\`Purchase \${id} is in trouble. \${error}\`))
      }
    } catch (error) {
      console.error(error)
    }
    setTimeout(() => this.round(), PAUSE)
  }
}

module.exports = { Worker }
`),
  either({ name: 'shop/ShopController.java', code: `/** The price is in cents. */
record Offer(String item, int price) {}

record NewPurchase(String basket, String item, int count, String card, String place) {}

/** Takes purchases, and lets the worker begin at once. */
@RestController
class ShopController {
  private static final List<Offer> OFFERS = List.of(new Offer("Umbrella", 1900), new Offer("Phone charger", 2500), new Offer("Socks", 900), new Offer("Neck pillow", 3200), new Offer("Toothbrush", 400));

  private final Purchases purchases;
  private final Worker worker;
  private final List<Step> steps;

  ShopController(Purchases purchases, Worker worker, List<Step> steps) {
    this.purchases = purchases;
    this.worker = worker;
    this.steps = steps;
  }

  @GetMapping("/offers")
  List<Offer> offers() {
    return OFFERS;
  }

  @GetMapping("/steps")
  List<String> steps() {
    return steps.stream().map(Step::name).toList();
  }

  @GetMapping("/purchases")
  List<Purchase> latest() {
    return purchases.findTop10ByOrderByIdDesc();
  }

  @PostMapping("/purchases")
  @ResponseStatus(HttpStatus.CREATED)
  Purchase buy(@RequestBody NewPurchase sent) {
    if (sent.basket() == null || sent.basket().isBlank()) throw new Refusal(HttpStatus.BAD_REQUEST, "Each basket needs a number");
    if (sent.count() < 1 || sent.count() > 9) throw new Refusal(HttpStatus.BAD_REQUEST, "You can buy between 1 and 9");
    if (sent.card() == null || sent.card().isBlank()) throw new Refusal(HttpStatus.BAD_REQUEST, "Who pays?");
    if (sent.place() == null || sent.place().isBlank()) throw new Refusal(HttpStatus.BAD_REQUEST, "Where are you?");
    Offer offer = OFFERS.stream().filter(o -> o.item().equals(sent.item())).findFirst()
        .orElseThrow(() -> new Refusal(HttpStatus.NOT_FOUND, "We don't sell that"));
    long id = write(new Purchase(sent.basket(), sent.item(), sent.count(), sent.card(), sent.place(), offer.price() * sent.count()), sent.basket());
    worker.work(id);
    return purchases.findById(id).orElseThrow();
  }

  /** If this basket is there already, it's the same purchase. */
  private long write(Purchase purchase, String basket) {
    try {
      return purchases.save(purchase).getId();
    } catch (DataIntegrityViolationException e) {
      return purchases.findByBasket(basket).orElseThrow().getId();
    }
  }
}
` }, { name: 'shop/app.js', code: `const express = require('express')
const { Checkout } = require('./checkout')
const { db, prepare } = require('./db')
const { Purchases } = require('./purchases')
const { Refusal, refusals } = require('./refusal')
const { steps } = require('./steps')
const { Worker } = require('./worker')

/** The price is in cents. */
const OFFERS = [
  { item: 'Umbrella', price: 1900 },
  { item: 'Phone charger', price: 2500 },
  { item: 'Socks', price: 900 },
  { item: 'Neck pillow', price: 3200 },
  { item: 'Toothbrush', price: 400 },
]
const purchases = new Purchases(db)
const worker = new Worker(new Checkout(steps, purchases), purchases)
const empty = text => typeof text !== 'string' || !text.trim()

/** Takes purchases, and lets the worker begin at once. */
const app = express()
app.use(express.json())
app.get('/offers', (req, res) => res.json(OFFERS))
app.get('/steps', (req, res) => res.json(steps.map(step => step.name)))
app.get('/purchases', async (req, res) => res.json(await purchases.latest()))

app.post('/purchases', async (req, res) => {
  const { basket, item, count, card, place } = req.body
  if (empty(basket)) throw new Refusal(400, 'Each basket needs a number')
  if (!Number.isInteger(count) || count < 1 || count > 9) throw new Refusal(400, 'You can buy between 1 and 9')
  if (empty(card)) throw new Refusal(400, 'Who pays?')
  if (empty(place)) throw new Refusal(400, 'Where are you?')
  const offer = OFFERS.find(o => o.item === item)
  if (!offer) throw new Refusal(404, 'We don’t sell that')
  const id = await purchases.add({ basket, item, count, card, place, total: offer.price * count })
  await worker.work(id)
  res.status(201).json(await purchases.find(id))
})
app.use(refusals)

${start(8081, `  await prepare()
  worker.round()
`)}` }),
  database('shop'),
  refusal('shop'),
  settingsFile('shop', { stock: 8082, bank: 8083, courier: 8084 }),
]

// ---- The new rule: somebody who brings it, and doesn't go everywhere ----
const courier = [
  either({ name: 'courier/Courier.java', code: `/** A trip for one purchase. If it's called off, the row stays. */
@Entity
@Table(name = "trips")
class Trip {
  @Id
  private Long id;
  private String place;
  private boolean off = false;

  protected Trip() {}

  Trip(long id, String place) {
    this.id = id;
    this.place = place;
  }

  void callOff() { off = true; }

  public Long getId() { return id; }
  public String getPlace() { return place; }
  boolean isOff() { return off; }
}

interface Trips extends JpaRepository<Trip, Long> {
  List<Trip> findByOffFalseOrderById();
}

record To(String place) {}

/** Brings things to people, but not to everywhere. */
@RestController
class Courier {
  private final Trips trips;

  Courier(Trips trips) {
    this.trips = trips;
  }

  @GetMapping("/trips")
  List<Trip> all() {
    return trips.findByOffFalseOrderById();
  }

  @PutMapping("/trips/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void book(@PathVariable long id, @RequestBody To to) {
    if (to.place().equals("The lighthouse")) throw new Refusal(HttpStatus.CONFLICT, "No boat goes to the lighthouse in this weather");
    if (!trips.existsById(id)) trips.save(new Trip(id, to.place()));
  }

  @DeleteMapping("/trips/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void callOff(@PathVariable long id) {
    trips.findById(id).ifPresent(trip -> {
      trip.callOff();
      trips.save(trip);
    });
  }
}
` }, { name: 'courier/app.js', code: `const express = require('express')
const { db, prepare } = require('./db')
const { Refusal, refusals } = require('./refusal')

/** Brings things to people, but not to everywhere. */
const app = express()
app.use(express.json())
app.get('/trips', async (req, res) => res.json((await db.query('SELECT id, place FROM trips WHERE NOT off ORDER BY id')).rows))

app.put('/trips/:id', async (req, res) => {
  if (req.body.place === 'The lighthouse') throw new Refusal(409, 'No boat goes to the lighthouse in this weather')
  await db.query('INSERT INTO trips (id, place) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.params.id, req.body.place])
  res.sendStatus(204)
})
app.delete('/trips/:id', async (req, res) => {
  await db.query('UPDATE trips SET off = true WHERE id = $1', [req.params.id])
  res.sendStatus(204)
})
app.use(refusals)

${start(8084, `  await prepare()
`)}` }),
  either(undefined, { name: 'courier/schema.sql', code: `-- A trip for one purchase. If it’s called off, the row stays.
CREATE TABLE IF NOT EXISTS trips (
  id int PRIMARY KEY,
  place text NOT NULL,
  off boolean NOT NULL DEFAULT false
);
` }),
  database('courier'),
  refusal('courier'),
  file('shop/CourierStep.java shop/courier-step.js', `
record To(String place) {}

/** Books somebody who brings it. */
@Component
@Order(3)
class CourierStep implements Step {
  private final RestClient courier;

  CourierStep(@Value("\${courier.url}") String url) {
    this.courier = Calls.to(url);
  }

  @Override
  public String name() {
    return "On its way";
  }

  @Override
  public void run(Purchase purchase) {
    try {
      courier.put().uri("/trips/{id}", purchase.getId()).body(new To(purchase.getPlace())).retrieve().toBodilessEntity();
    } catch (HttpClientErrorException.Conflict e) {
      throw new Refused("Nobody can bring it there: " + purchase.getPlace());
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }

  @Override
  public void undo(Purchase purchase) {
    try {
      courier.delete().uri("/trips/{id}", purchase.getId()).retrieve().toBodilessEntity();
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }
}
`, `
const { ask } = require('./calls')
const { NoAnswer, Refused } = require('./step')

/** Books somebody who brings it. */
class CourierStep {
  name = 'On its way'
  #courier

  constructor(url) {
    this.#courier = url
  }

  async run({ id, place }) {
    const { status } = await ask('PUT', \`\${this.#courier}/trips/\${id}\`, { place })
    if (status === 409) throw new Refused(\`Nobody can bring it there: \${place}\`)
    if (status !== 204) throw new NoAnswer(\`The courier said \${status}\`)
  }

  async undo({ id }) {
    const { status } = await ask('DELETE', \`\${this.#courier}/trips/\${id}\`)
    if (status !== 204) throw new NoAnswer(\`The courier said \${status}\`)
  }
}

module.exports = { CourierStep }
`),
  steps(['CourierStep', ['COURIER_URL', 8084], "const { CourierStep } = require('./courier-step')"]),
]

export default {
  services: ['door', 'shop', 'stock', 'bank'],
  ports: { door: 8080, shop: 8081, stock: 8082, bank: 8083, courier: 8084 }, // at home
  database: true, // Each service has its own. Java makes its tables from the entities.
  page,
  intro: 'It rains, and the umbrella is at home. The kiosk at the station sells what people forget. Three services work on each purchase: `stock` keeps the shelf, `bank` takes the money, and `shop` leads. There’s no transaction around all three. Each can be away, each answer can get lost, and the shop itself can die at any moment. `door` and `bank` are done. You write the rest, so that in the end, everybody has either their umbrella or their money.',
  steps: [
    'Start with the `Shelf` in `stock`. `take(order, item, pieces)` takes that many off the shelf, and writes down for which order. Both belong into one transaction. If there aren’t enough, refuse with 409. If the same order comes twice, only the first time counts.',
    '`putBack(order)` puts back what was taken for that order. Once is enough here, too. For an order that has taken nothing, nothing happens. And if a `take` for that order arrives afterwards, because it was stuck on the way, nothing is taken any more.',
    'Then the `PayStep` in `shop`. `TakeStep` shows you what a step looks like. `run` sends `{ card, cents }` to `POST /payments` at the bank. The header `Idempotency-Key` is `order-7` for purchase 7, however often you ask. 201 is a yes. 402 is a no, so throw `Refused` with a reason for the guest. Everything else is `NoAnswer`.',
    '`undo` gives the money back, with `POST /payments/order-7/refund`. If the answer isn’t 200, that’s `NoAnswer`, too.',
    'Now the heart of it: `goOn(purchase)` of the `Checkout`. `step` says how many steps are done, so go on with the next one. After each step, count `step` up, and save. After the last one, the state is `done`.',
    'If a step throws `Refused`, write down its message as `why`, and `undoing` as the state. Then go back: undo the steps that are done, the last one first. After each of them, count `step` down, and save. At 0, the state is `refused`.',
    'If a step throws `NoAnswer`, let it pass. The `Worker` catches it, and calls `goOn` with the same purchase again in two seconds. It does that after a restart as well. So look at the state first: an `open` purchase goes forwards, and one that’s `undoing` goes backwards.',
    'Then try to break it. Buy something with the bank off, and switch it on again. Let Ben buy an umbrella: he has 5.00 on his card.',
  ],
  given: [
    ...doorFiles({ shop: 8081, stock: 8082, bank: 8083, courier: 8084 }, '/api/shop/purchases goes to the shop as /purchases'),
    ...stock,
    ...shop,
    ...bank,
  ],
  adds: either({
    'stock/Shelf.java': `/** Knows what was taken for which order. */
@Service
class Shelf {
  private final Goods goods;
  private final TakenBook book;

  Shelf(Goods goods, TakenBook book) {
    this.goods = goods;
    this.book = book;
  }

  void take(long order, String item, int pieces) {
  }

  void putBack(long order) {
  }
}
`,
    'shop/PayStep.java': `record NewPayment(String card, int cents) {}

/** Takes the money. */
@Component
@Order(2)
class PayStep implements Step {
  private final RestClient bank;

  PayStep(@Value("\${bank.url}") String url) {
    this.bank = Calls.to(url);
  }

  @Override
  public String name() {
    return "Paid";
  }

  @Override
  public void run(Purchase purchase) {
    throw new NoAnswer("Nobody asks the bank yet");
  }

  @Override
  public void undo(Purchase purchase) {
    throw new NoAnswer("Nobody asks the bank yet");
  }
}
`,
    'shop/Checkout.java': `/** Leads a purchase through all steps, or all the way back. */
@Service
class Checkout {
  private final List<Step> steps;
  private final Purchases purchases;

  /** The steps come in the order of their @Order. */
  Checkout(List<Step> steps, Purchases purchases) {
    this.steps = steps;
    this.purchases = purchases;
  }

  /** Goes on from where it is, as far as it gets. */
  void goOn(Purchase purchase) {
  }
}
`,
  }, {
    'stock/shelf.js': `const { Refusal } = require('./refusal')

/** Knows what was taken for which order. */
class Shelf {
  #transaction

  /** \`transaction\` does all or nothing: this.#transaction(async one => { await one.query('…') }) */
  constructor(transaction) {
    this.#transaction = transaction
  }

  async take(order, item, pieces) {
  }

  async putBack(order) {
  }
}

module.exports = { Shelf }
`,
    'shop/pay-step.js': `const { ask } = require('./calls')
const { NoAnswer, Refused } = require('./step')

/** Takes the money. */
class PayStep {
  name = 'Paid'
  #bank

  constructor(url) {
    this.#bank = url
  }

  async run(purchase) {
    throw new NoAnswer('Nobody asks the bank yet')
  }

  async undo(purchase) {
    throw new NoAnswer('Nobody asks the bank yet')
  }
}

module.exports = { PayStep }
`,
    'shop/checkout.js': `const { Refused } = require('./step')

/** Leads a purchase through all steps, or all the way back. */
class Checkout {
  #steps
  #purchases

  constructor(steps, purchases) {
    this.#steps = steps
    this.#purchases = purchases
  }

  /** Goes on from where it is, as far as it gets. */
  async goOn(purchase) {
  }
}

module.exports = { Checkout }
`,
  }),
  solution: either({
    'stock/Shelf.java': `/** Knows what was taken for which order. */
@Service
class Shelf {
  private final Goods goods;
  private final TakenBook book;

  Shelf(Goods goods, TakenBook book) {
    this.goods = goods;
    this.book = book;
  }

  /** The row in the book stays for ever. So a request that comes late or twice finds it, and does nothing. */
  @Transactional
  void take(long order, String item, int pieces) {
    if (book.existsById(order)) return;
    if (goods.take(item, pieces) == 0) throw new Refusal(HttpStatus.CONFLICT, "There aren't that many on the shelf");
    book.save(new Taken(order, item, pieces));
  }

  @Transactional
  void putBack(long order) {
    if (book.putBack(order) == 0) return; // Nothing was taken, or it's back already.
    Taken taken = book.findById(order).orElseThrow();
    goods.add(taken.item(), taken.pieces());
  }
}
`,
    'shop/PayStep.java': `record NewPayment(String card, int cents) {}

/** Takes the money. */
@Component
@Order(2)
class PayStep implements Step {
  private final RestClient bank;

  PayStep(@Value("\${bank.url}") String url) {
    this.bank = Calls.to(url);
  }

  @Override
  public String name() {
    return "Paid";
  }

  @Override
  public void run(Purchase purchase) {
    try {
      bank.post().uri("/payments").header("Idempotency-Key", keyOf(purchase))
          .body(new NewPayment(purchase.getCard(), purchase.getTotal())).retrieve().toBodilessEntity();
    } catch (HttpClientErrorException e) {
      if (e.getStatusCode() == HttpStatus.PAYMENT_REQUIRED) throw new Refused("There isn't enough money on the card");
      throw new NoAnswer(e.getMessage());
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }

  @Override
  public void undo(Purchase purchase) {
    try {
      bank.post().uri("/payments/{key}/refund", keyOf(purchase)).retrieve().toBodilessEntity();
    } catch (RestClientException e) {
      throw new NoAnswer(e.getMessage());
    }
  }

  /** The same for every try, so the bank knows that it's the same payment. */
  private static String keyOf(Purchase purchase) {
    return "order-" + purchase.getId();
  }
}
`,
    'shop/Checkout.java': `/** Leads a purchase through all steps, or all the way back. */
@Service
class Checkout {
  private final List<Step> steps;
  private final Purchases purchases;

  /** The steps come in the order of their @Order. */
  Checkout(List<Step> steps, Purchases purchases) {
    this.steps = steps;
    this.purchases = purchases;
  }

  /** Goes on from where it is, as far as it gets. If nobody answers, the worker comes again later. */
  void goOn(Purchase purchase) {
    if (purchase.getState().equals("open")) forwards(purchase);
    if (purchase.getState().equals("undoing")) backwards(purchase);
  }

  private void forwards(Purchase purchase) {
    try {
      while (purchase.getStep() < steps.size()) {
        steps.get(purchase.getStep()).run(purchase);
        write(purchase, purchase.getStep() + 1, "open");
      }
      write(purchase, purchase.getStep(), "done");
    } catch (Refused no) {
      purchase.setWhy(no.getMessage());
      write(purchase, purchase.getStep(), "undoing");
    }
  }

  private void backwards(Purchase purchase) {
    while (purchase.getStep() > 0) {
      steps.get(purchase.getStep() - 1).undo(purchase);
      write(purchase, purchase.getStep() - 1, "undoing");
    }
    write(purchase, 0, "refused");
  }

  /** After each step, so that a crash costs one step at most. That one comes twice, and does no harm. */
  private void write(Purchase purchase, int step, String state) {
    purchase.setStep(step);
    purchase.setState(state);
    purchases.save(purchase);
  }
}
`,
  }, {
    'stock/shelf.js': `const { Refusal } = require('./refusal')

/** Knows what was taken for which order. */
class Shelf {
  #transaction

  /** \`transaction\` does all or nothing: this.#transaction(async one => { await one.query('…') }) */
  constructor(transaction) {
    this.#transaction = transaction
  }

  /** The row in \`taken\` stays for ever. So a request that comes late or twice finds it, and does nothing. */
  async take(order, item, pieces) {
    await this.#transaction(async one => {
      const row = await one.query('INSERT INTO taken (order_id, item, pieces) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [order, item, pieces])
      if (row.rowCount === 0) return
      const goods = await one.query('UPDATE goods SET pieces = pieces - $2 WHERE item = $1 AND pieces >= $2', [item, pieces])
      if (goods.rowCount === 0) throw new Refusal(409, 'There aren’t that many on the shelf')
    })
  }

  async putBack(order) {
    await this.#transaction(async one => {
      const { rows: [taken] } = await one.query('UPDATE taken SET back = true WHERE order_id = $1 AND NOT back RETURNING item, pieces', [order])
      if (!taken) return // Nothing was taken, or it’s back already.
      await one.query('UPDATE goods SET pieces = pieces + $2 WHERE item = $1', [taken.item, taken.pieces])
    })
  }
}

module.exports = { Shelf }
`,
    'shop/pay-step.js': `const { ask } = require('./calls')
const { NoAnswer, Refused } = require('./step')

/** The same for every try, so the bank knows that it’s the same payment. */
const keyOf = purchase => \`order-\${purchase.id}\`

/** Takes the money. */
class PayStep {
  name = 'Paid'
  #bank

  constructor(url) {
    this.#bank = url
  }

  async run(purchase) {
    const payment = { card: purchase.card, cents: purchase.total }
    const { status } = await ask('POST', \`\${this.#bank}/payments\`, payment, { 'Idempotency-Key': keyOf(purchase) })
    if (status === 402) throw new Refused('There isn’t enough money on the card')
    if (status !== 201) throw new NoAnswer(\`The bank said \${status}\`)
  }

  async undo(purchase) {
    const { status } = await ask('POST', \`\${this.#bank}/payments/\${keyOf(purchase)}/refund\`)
    if (status !== 200) throw new NoAnswer(\`The bank said \${status}\`)
  }
}

module.exports = { PayStep }
`,
    'shop/checkout.js': `const { Refused } = require('./step')

/** Leads a purchase through all steps, or all the way back. */
class Checkout {
  #steps
  #purchases

  constructor(steps, purchases) {
    this.#steps = steps
    this.#purchases = purchases
  }

  /** Goes on from where it is, as far as it gets. If nobody answers, the worker comes again later. */
  async goOn(purchase) {
    if (purchase.state === 'open') await this.#forwards(purchase)
    if (purchase.state === 'undoing') await this.#backwards(purchase)
  }

  async #forwards(purchase) {
    try {
      while (purchase.step < this.#steps.length) {
        await this.#steps[purchase.step].run(purchase)
        await this.#write(purchase, { step: purchase.step + 1 })
      }
      await this.#write(purchase, { state: 'done' })
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      await this.#write(purchase, { state: 'undoing', why: error.message })
    }
  }

  async #backwards(purchase) {
    while (purchase.step > 0) {
      await this.#steps[purchase.step - 1].undo(purchase)
      await this.#write(purchase, { step: purchase.step - 1 })
    }
    await this.#write(purchase, { state: 'refused' })
  }

  /** After each step, so that a crash costs one step at most. That one comes twice, and does no harm. */
  async #write(purchase, change) {
    Object.assign(purchase, change)
    await this.#purchases.save(purchase)
  }
}

module.exports = { Checkout }
`,
  }),
  hints: [
    'The row in `taken` tells you that an order has been here before. «Look with `existsById` first, then `goods.take(…)`, which gives back 0 if there aren’t enough, and then `save`. With `@Transactional` above the method, all of it is undone if you throw.¦Begin with the `INSERT … ON CONFLICT DO NOTHING`. If its `rowCount` is 0, you’re done. Then the `UPDATE goods …`, but only if there are enough. If you throw inside of `transaction`, all of it is undone.» Never delete that row. When something is put back, mark it, with «`book.putBack(order)`¦`UPDATE taken SET back = true WHERE order_id = $1 AND NOT back RETURNING item, pieces`». If nothing was marked, there’s nothing to put back.',
    'In the `PayStep`, only two answers are clear: 201 and 402. «A 402 arrives as an `HttpClientErrorException`, and `e.getStatusCode() == HttpStatus.PAYMENT_REQUIRED` tells you. Any other `RestClientException` is `NoAnswer`.¦`ask` throws `NoAnswer` by itself if nobody is there. For every other status, you throw it.»',
    'Make two methods in the `Checkout`, one forwards and one backwards. Each has a `while` that looks at `step`. `goOn` looks at the state, and calls the right one. If the way forwards ends with a `Refused`, the state is `undoing` afterwards, and the way back can begin at once.',
  ],
  checks: [
    ...works(
      check('Everybody says yes', async t => {
        const made = await buy(t)
        t.assert.equal([made.state, made.step], ['done', 2], 'the state of the purchase, and how many steps are done,')
        t.assert.equal(await ending(t, made.id), BOUGHT, 'the state, the umbrellas on the shelf, and the money on Ann’s card')
      }),
      check('Three at once', async t => {
        await buy(t, { item: 'Socks', count: 3 })
        t.assert.equal([await left(t, 'Socks'), await money(t)], [5, 17300], 'the pairs of socks on the shelf, and the money on Ann’s card')
      }),
      check('Ben hasn’t got enough money', async t => {
        const made = await buy(t, { card: 'Ben' })
        t.assert.equal({ state: made.state, umbrellas: await left(t), money: await money(t, 'Ben') }, { state: 'refused', umbrellas: 5, money: 500 }, 'the state, the umbrellas on the shelf, and the money on Ben’s card')
        hasReason(t, made)
      }),
      check('Sold out', async t => {
        const made = await buy(t, { item: 'Neck pillow', count: 2 })
        t.assert.equal(made.state, 'refused', 'the state, when somebody wants two neck pillows, and there’s only one,')
        hasReason(t, made)
        t.assert.equal(t.calls('bank', 'POST /payments').length, 0, 'how often the bank was asked for something that isn’t there')
      }),
      check('The same basket twice', async t => {
        const basket = 'the-same'
        const [one, two] = [await buy(t, { basket }), await buy(t, { basket })]
        t.assert.equal([two.id, (await purchases(t)).length], [one.id, 1], 'the number of the purchase after the second click, and how many there are,')
        t.assert.equal(await ending(t, one.id), BOUGHT, 'the state, the umbrellas on the shelf, and the money on Ann’s card')
      }),
    ),
    ...careful(
      check('The bank’s answer gets lost', async t => {
        t.lose('bank', 1)
        const { id } = await buy(t)
        asked(t, 'bank')
        await t.forward(3000)
        t.assert.equal(await ending(t, id), BOUGHT, 'how it ended, three seconds after the bank’s answer got lost,')
        t.assert.equal((await payments(t)).length, 1, 'how many payments the bank knows')
      }),
      check('The answer of `stock` gets lost', async t => {
        t.lose('stock', 1)
        const { id } = await buy(t)
        asked(t, 'stock')
        await t.forward(3000)
        t.assert.equal(await ending(t, id), BOUGHT, 'how it ended, three seconds after the answer of `stock` got lost,')
      }),
      check('The bank is away for a while', async t => {
        await t.stop('bank')
        const made = await buy(t)
        const { state, step } = (await purchases(t))[0]
        t.assert.equal([made.state, state, step], ['open', 'open', 1], 'the state in the answer, and then the state and the step in the list, while the bank is off,')
        t.assert.equal(await left(t), 4, 'how many umbrellas are left, while the purchase waits')
        await t.start('bank')
        await t.forward(3000)
        t.assert.equal(await ending(t, made.id), BOUGHT, 'how it ended, three seconds after the bank came back,')
      }),
      check('A 500 isn’t a no', async t => {
        let status = 500
        await t.service('bank', { 'POST /payments': () => ({ status, body: status === 500 ? { error: 'The disk is full' } : { id: 'order-1' } }) })
        const made = await buy(t)
        t.assert.equal(made.state, 'open', 'the state, when the bank answers 500,')
        status = 201
        await t.forward(3000)
        t.assert.equal(await state(t, made.id), 'done', 'the state, three seconds after the bank’s disk was changed,')
      }),
      check('Nobody waits long', async t => {
        t.slow('bank', 20_000)
        const reply = await t.at('shop').http('POST', '/purchases', { body: wish() })
        if (reply.ms > 2500) throw new Error(`The bank needed 20 seconds, and the guest waited for ${Math.round(reply.ms / 100) / 10} seconds. Give up after one, and answer with a purchase that’s still open.`)
        t.assert.equal([reply.status, reply.body?.state], [201, 'open'], 'the status and the state, while the bank is that slow,')
      }),
      ...[['stock', 'The shop dies while the shelf is asked'], ['bank', 'The shop dies while Ann pays']].map(([asking, name]) => check(name, async t => {
        t.dies('shop', { asking })
        await t.http('POST', '/api/shop/purchases', { body: wish() })
        await t.start('shop')
        await t.forward(3000)
        t.assert.equal(await ending(t, 1), BOUGHT, `how it ended, when the shop died while it asked \`${asking}\`, and started again,`)
        t.assert.equal((await payments(t)).length, 1, 'how many payments the bank knows')
      })),
      check('The shop dies on the way back', async t => {
        t.dies('shop', { asking: 'stock', method: 'DELETE', before: true })
        await t.http('POST', '/api/shop/purchases', { body: wish({ card: 'Ben' }) })
        await t.stop('stock')
        await t.start('shop')
        await t.forward(2500)
        t.assert.equal(await state(t, 1), 'undoing', 'the state, when Ben can’t pay, the shop dies on the way back, and then `stock` is off,')
        await t.start('stock')
        await t.forward(3000)
        t.assert.equal(await ending(t, 1), AS_BEFORE, 'how it ended, three seconds after `stock` came back,')
        t.assert.equal(t.calls('bank', 'POST /payments').length, 1, 'how often the bank was asked. It had said no, so on the way back, nobody has to ask it again. That')
      }),
      check('Taken once, put back once', async t => {
        await takes(t, 77)
        await takes(t, 77)
        t.assert.equal(await left(t), 3, 'how many of the 5 umbrellas are left, after order 77 has taken two of them, and the same request came again,')
        await back(t, 77)
        await back(t, 77)
        t.assert.equal(await left(t), 5, 'how many umbrellas there are, after order 77 was put back twice,')
        await back(t, 78)
        t.assert.equal(await left(t), 5, 'how many umbrellas there are, after somebody put back order 78, which had never taken any,')
      }),
      check('Too late', async t => {
        await takes(t, 77)
        await back(t, 77)
        const { status } = await shelf(t, 'PUT', 77, { item: 'Umbrella', pieces: 2 })
        t.assert.equal([status < 300 || status === 409, await left(t)], [true, 5], 'whether `stock` had an answer, and how many umbrellas there are, when order 77 was put back, and then an old request to take came in,')
      }),
      check('All of it or nothing', async t => {
        const { status } = await shelf(t, 'PUT', 77, { item: 'Neck pillow', pieces: 2 })
        t.assert.equal([status, await left(t, 'Neck pillow')], [409, 1], 'the status, when an order wants two of the only neck pillow, and how many there are after that,')
        await back(t, 77)
        t.assert.equal(await left(t, 'Neck pillow'), 1, 'how many neck pillows there are, after that order was put back,')
      }),
    ),
    ...survives(
      check('Somebody brings it', async t => {
        const made = await buy(t)
        t.assert.equal([made.state, made.step], ['done', 3], 'the state of the purchase, and how many steps are done,')
        t.assert.equal(await list(t, '/api/courier/trips'), [{ id: made.id, place: 'Platform 3' }], 'the trips of the courier')
        t.assert.equal(await ending(t, made.id), BOUGHT, 'how it ended')
      }),
      check('Nobody goes to the lighthouse', async t => {
        const made = await buy(t, { place: 'The lighthouse' })
        t.assert.equal(await ending(t, made.id), AS_BEFORE, 'how it ended, when everything was paid, and then the courier said no,')
        hasReason(t, made)
        t.assert.equal(await payments(t), ['refunded'], 'the payments that the bank knows')
      }),
      check('The courier is away for a while', async t => {
        await t.stop('courier')
        const { id } = await buy(t)
        t.assert.equal(await state(t, id), 'open', 'the state, while the courier is off,')
        await t.start('courier')
        await t.forward(3000)
        t.assert.equal(await ending(t, id), BOUGHT, 'how it ended, three seconds after the courier came back,')
      }),
      check('The refund gets stuck', async t => {
        t.dies('shop', { asking: 'bank', path: '/payments/', method: 'POST' })
        await t.http('POST', '/api/shop/purchases', { body: wish({ place: 'The lighthouse' }) })
        await t.start('shop')
        await t.forward(3000)
        t.assert.equal(await ending(t, 1), AS_BEFORE, 'how it ended, when the shop died while it gave the money back, and started again,')
      }),
    ),
    ...tidy(
      ['The checkout knows no single step', (all, own) => !/\b(?:Take|Pay|Courier)Step|stock|bank|courier|RestClient|\bask\(/i.test(own[Object.keys(own).find(f => /checkout/i.test(f))] ?? ''), 'The `Checkout` should only know that there are steps, not which ones. Everything about the bank belongs in the `PayStep`. Then a new step doesn’t change the checkout at all.'],
      ['The key comes from the purchase', (all, own) => !/randomUUID|Math\.random|\bRandom\b|currentTimeMillis|nanoTime|Date\.now|Instant\.now|new Date/.test(own[Object.keys(own).find(f => /pay-?step/i.test(f))] ?? ''), 'There’s something random or a time in the `PayStep`. The key must be the same for every try, even after a restart. So make it from the number of the purchase.'],
      ['The shelf does both or nothing', (all, own) => { const text = own[Object.keys(own).find(f => /shelf/i.test(f))] ?? ''; return (text.match(/@Transactional|transaction\(/g) ?? []).length >= (/@Transactional\s+(?:public\s+)?(?:@\w+\s+)*class/.test(text) ? 1 : 2) }, 'To take something and to write down who has it belong together, and so do the two halves of putting it back. Put a transaction around each of them. Otherwise, a crash in between costs you an umbrella.'],
    ),
    ...neat(
      check('Nobody is asked too often', async t => {
        await buy(t)
        await t.forward(3000)
        t.assert.equal([t.calls('stock', 'PUT /orders').length, t.calls('bank', 'POST /payments').length], [1, 1], 'how often `stock` and the bank were asked for one purchase, when everything went well,')
      }),
      check('The bank knows the number of the purchase', async t => {
        const { id } = await buy(t)
        t.assert.equal((await list(t, '/api/bank/payments')).map(p => p.id), [`order-${id}`], 'the keys of the payments at the bank. With it, everybody can find the purchase behind a payment. The list')
      }),
    ),
  ],
  rule: {
    name: 'Somebody brings it',
    story: 'It’s going well, but people have to come to the kiosk in the rain, to buy an umbrella. So now there’s a `courier`, who brings it to them. That’s one more step, after the money: `CourierStep`. Another team has written it, and your `Checkout` has never heard of it. And the courier is the first one who can say no when everything is already paid. Nobody goes to the lighthouse in this weather.',
    files: courier,
  },
  home: [
    file('stock/ShelfTest.java stock/shelf.test.js', `
@SpringBootTest
class ShelfTest {
  @Autowired
  private Shelf shelf;
  @Autowired
  private Goods goods;
  @Autowired
  private TakenBook book;

  @BeforeEach
  void fiveUmbrellas() {
    book.deleteAll();
    goods.deleteAll();
    goods.save(new Good("Umbrella", 5));
  }

  private int left() {
    return goods.findById("Umbrella").orElseThrow().getPieces();
  }

  @Test
  void theSameOrderTakesOnce() {
    shelf.take(7, "Umbrella", 2);
    shelf.take(7, "Umbrella", 2);
    shelf.take(8, "Umbrella", 1);
    assertEquals(2, left());
  }

  @Test
  void itPutsBackOnce() {
    shelf.take(7, "Umbrella", 2);
    shelf.putBack(7);
    shelf.putBack(7);
    shelf.putBack(8);
    assertEquals(5, left());
  }

  @Test
  void aLateRequestTakesNothing() {
    shelf.take(7, "Umbrella", 2);
    shelf.putBack(7);
    shelf.take(7, "Umbrella", 2);
    assertEquals(5, left());
  }

  @Test
  void nobodyTakesMoreThanThereIs() {
    assertThrows(Refusal.class, () -> shelf.take(7, "Umbrella", 6));
    shelf.putBack(7);
    assertEquals(5, left());
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const { Shelf } = require('./shelf')

let db
let shelf
beforeEach(async () => {
  db = await PGlite.create() // a Postgres of its own, only in memory
  await db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'))
  shelf = new Shelf(work => db.transaction(one => work({
    async query(text, values) {
      const result = await one.query(text, values)
      return { ...result, rowCount: result.affectedRows }
    },
  })))
})
/** There are five umbrellas in the beginning. */
const left = async () => (await db.query("SELECT pieces FROM goods WHERE item = 'Umbrella'")).rows[0].pieces

test('the same order takes once', async () => {
  await shelf.take(7, 'Umbrella', 2)
  await shelf.take(7, 'Umbrella', 2)
  await shelf.take(8, 'Umbrella', 1)
  assert.equal(await left(), 2)
})

test('it puts back once', async () => {
  await shelf.take(7, 'Umbrella', 2)
  await shelf.putBack(7)
  await shelf.putBack(7)
  await shelf.putBack(8)
  assert.equal(await left(), 5)
})

test('a late request takes nothing', async () => {
  await shelf.take(7, 'Umbrella', 2)
  await shelf.putBack(7)
  await shelf.take(7, 'Umbrella', 2)
  assert.equal(await left(), 5)
})

test('nobody takes more than there is', async () => {
  await assert.rejects(shelf.take(7, 'Umbrella', 6), { status: 409 })
  await shelf.putBack(7)
  assert.equal(await left(), 5)
})
`),
    file('shop/PayStepTest.java shop/pay-step.test.js', `
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import org.junit.jupiter.api.AfterEach;
import org.springframework.test.util.ReflectionTestUtils;

/** The step alone, with a bank that does what it's told. */
class PayStepTest {
  private final List<String> keys = new ArrayList<>();
  private int status = 201;
  private HttpServer bank;
  private PayStep step;
  private final Purchase purchase = new Purchase("a", "Umbrella", 1, "Ann", "Platform 3", 1900);

  @BeforeEach
  void openTheBank() throws IOException {
    ReflectionTestUtils.setField(purchase, "id", 7L);
    bank = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
    bank.createContext("/payments", request -> {
      keys.add(request.getRequestHeaders().getFirst("Idempotency-Key"));
      request.getRequestBody().readAllBytes();
      request.sendResponseHeaders(status, -1);
      request.close();
    });
    bank.start();
    step = new PayStep("http://localhost:" + bank.getAddress().getPort());
  }

  @AfterEach
  void closeTheBank() {
    bank.stop(0);
  }

  @Test
  void eachTryHasTheSameKey() {
    status = 503;
    assertThrows(NoAnswer.class, () -> step.run(purchase));
    status = 201;
    step.run(purchase);
    assertEquals(List.of("order-7", "order-7"), keys);
  }

  @Test
  void onlyAFourOhTwoIsANo() {
    status = 402;
    assertThrows(Refused.class, () -> step.run(purchase));
    status = 400;
    assertThrows(NoAnswer.class, () -> step.run(purchase));
  }

  @Test
  void withoutABankNobodyKnows() {
    bank.stop(0);
    assertThrows(NoAnswer.class, () -> step.run(purchase));
    assertThrows(NoAnswer.class, () -> step.undo(purchase));
  }
}
`, `
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const { PayStep } = require('./pay-step')
const { NoAnswer, Refused } = require('./step')

/** A bank that does what it’s told. */
let answer = { status: 201, wait: 0 }
const keys = []
const bank = http.createServer((req, res) => {
  const { status, wait } = answer
  keys.push(req.headers['idempotency-key'])
  setTimeout(() => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end('{}')
  }, wait)
})
const purchase = { id: 7, card: 'Ann', total: 1900 }
let step
before(async () => {
  await new Promise(ready => bank.listen(0, ready))
  step = new PayStep(\`http://localhost:\${bank.address().port}\`)
})
after(() => {
  bank.close()
  bank.closeAllConnections()
})

test('each try has the same key', async () => {
  answer = { status: 503, wait: 0 }
  await assert.rejects(step.run(purchase), NoAnswer)
  answer = { status: 201, wait: 0 }
  await step.run(purchase)
  assert.deepEqual(keys, ['order-7', 'order-7'])
})

test('only a 402 is a no', async () => {
  answer = { status: 402, wait: 0 }
  await assert.rejects(step.run(purchase), Refused)
  answer = { status: 400, wait: 0 }
  await assert.rejects(step.run(purchase), NoAnswer)
})

test('nobody waits long for a slow bank', async () => {
  answer = { status: 201, wait: 5000 }
  const start = Date.now()
  await assert.rejects(step.run(purchase), NoAnswer)
  assert.ok(Date.now() - start < 2000)
})
`),
    file('shop/CheckoutTest.java shop/checkout.test.js', `
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** The checkout with steps of our own. The real worker has the day off, so that nobody gets in the way. */
@SpringBootTest
class CheckoutTest {
  static class TestStep implements Step {
    private final String name;
    private final List<String> diary;
    RuntimeException problem = null;
    RuntimeException stuck = null;

    TestStep(String name, List<String> diary) {
      this.name = name;
      this.diary = diary;
    }

    @Override
    public String name() {
      return name;
    }

    @Override
    public void run(Purchase purchase) {
      if (problem != null) throw problem;
      diary.add("do " + name);
    }

    @Override
    public void undo(Purchase purchase) {
      if (stuck != null) throw stuck;
      diary.add("undo " + name);
    }
  }

  @MockitoBean
  private Worker worker;
  @Autowired
  private Purchases purchases;

  private final List<String> diary = new ArrayList<>();
  private final TestStep one = new TestStep("one", diary);
  private final TestStep two = new TestStep("two", diary);
  private final TestStep three = new TestStep("three", diary);
  private Checkout checkout;
  private long id;

  @BeforeEach
  void somebodyBuysAnUmbrella() {
    checkout = new Checkout(List.of(one, two, three), purchases);
    id = purchases.save(new Purchase(UUID.randomUUID().toString(), "Umbrella", 1, "Ann", "Platform 3", 1900)).getId();
  }

  /** As the worker does it. If nobody answers, it comes again later. */
  private String goOn() {
    try {
      checkout.goOn(purchases.findById(id).orElseThrow());
    } catch (NoAnswer e) {
      diary.add("wait");
    }
    return purchases.findById(id).orElseThrow().getState();
  }

  @Test
  void allTheWay() {
    assertEquals("done", goOn());
    assertEquals("done", goOn());
    assertEquals(List.of("do one", "do two", "do three"), diary);
  }

  @Test
  void aNoAtTheEndGoesBackInReverse() {
    three.problem = new Refused("Nobody goes there");
    assertEquals("refused", goOn());
    assertEquals(List.of("do one", "do two", "undo two", "undo one"), diary);
    assertEquals("Nobody goes there", purchases.findById(id).orElseThrow().getWhy());
  }

  @Test
  void withoutAnAnswerItGoesOnLater() {
    two.problem = new NoAnswer("Nobody there");
    assertEquals("open", goOn());
    two.problem = null;
    assertEquals("done", goOn());
    assertEquals(List.of("do one", "wait", "do two", "do three"), diary);
  }

  @Test
  void theWayBackGoesOnLaterAsWell() {
    three.problem = new Refused("Nobody goes there");
    one.stuck = new NoAnswer("Nobody there");
    assertEquals("undoing", goOn());
    one.stuck = null;
    assertEquals("refused", goOn());
    assertEquals(List.of("do one", "do two", "undo two", "wait", "undo one"), diary);
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { Checkout } = require('./checkout')
const { NoAnswer, Refused } = require('./step')

let diary
let steps
let checkout
let saved
beforeEach(() => {
  diary = []
  steps = ['one', 'two', 'three'].map(name => {
    const step = {
      name,
      problem: null,
      stuck: null,
      async run() {
        if (step.problem) throw step.problem
        diary.push(\`do \${name}\`)
      },
      async undo() {
        if (step.stuck) throw step.stuck
        diary.push(\`undo \${name}\`)
      },
    }
    return step
  })
  saved = { id: 7, step: 0, state: 'open', why: null }
  // Think of a table: only what was saved is still there next time.
  checkout = new Checkout(steps, { save: async purchase => { saved = { ...purchase } } })
})

/** As the worker does it. If nobody answers, it comes again later. */
async function goOn() {
  try {
    await checkout.goOn({ ...saved })
  } catch (error) {
    if (!(error instanceof NoAnswer)) throw error
    diary.push('wait')
  }
  return saved.state
}

test('all the way', async () => {
  assert.equal(await goOn(), 'done')
  assert.equal(await goOn(), 'done')
  assert.deepEqual(diary, ['do one', 'do two', 'do three'])
})

test('a no at the end goes back in reverse', async () => {
  steps[2].problem = new Refused('Nobody goes there')
  assert.equal(await goOn(), 'refused')
  assert.deepEqual(diary, ['do one', 'do two', 'undo two', 'undo one'])
  assert.equal(saved.why, 'Nobody goes there')
})

test('without an answer, it goes on later', async () => {
  steps[1].problem = new NoAnswer('Nobody there')
  assert.equal(await goOn(), 'open')
  steps[1].problem = null
  assert.equal(await goOn(), 'done')
  assert.deepEqual(diary, ['do one', 'wait', 'do two', 'do three'])
})

test('the way back goes on later as well', async () => {
  steps[2].problem = new Refused('Nobody goes there')
  steps[0].stuck = new NoAnswer('Nobody there')
  assert.equal(await goOn(), 'undoing')
  steps[0].stuck = null
  assert.equal(await goOn(), 'refused')
  assert.deepEqual(diary, ['do one', 'do two', 'undo two', 'wait', 'undo one'])
})
`),
  ],
  // What's asked when it runs with Docker. A GET may need a moment, as a purchase can take one more round.
  live: [
    ['GET /api/shop/offers', undefined, 200, 'Neck pillow'],
    ['GET /api/stock/shelf', undefined, 200, '"pieces":5'],
    ['POST /api/shop/purchases', { basket: 'a', item: 'Umbrella', count: 1, card: 'Ann', place: 'Platform 3' }, 201, '"state":"done"'],
    ['POST /api/shop/purchases', { basket: 'a', item: 'Umbrella', count: 1, card: 'Ann', place: 'Platform 3' }, 201, '"id":1'],
    ['GET /api/stock/shelf', undefined, 200, '"pieces":4'],
    ['GET /api/bank/cards', undefined, 200, '"cents":18100'],
    ['POST /api/shop/purchases', { basket: 'b', item: 'Umbrella', count: 1, card: 'Ben', place: 'Platform 3' }, 201, '"state":"refused"'],
    ['POST /api/shop/purchases', { basket: 'c', item: 'Socks', count: 1, card: 'Ann', place: 'The lighthouse' }, 201, 'lighthouse'],
    ['GET /api/bank/payments', undefined, 200, '"state":"refunded"'],
    ['stop bank'],
    ['POST /api/shop/purchases', { basket: 'd', item: 'Toothbrush', count: 1, card: 'Ben', place: 'Platform 3' }, 201, '"state":"open"'],
    ['start bank'],
    ['GET /api/bank/cards', undefined, 200, '"cents":100'],
    ['GET /api/courier/trips', undefined, 200, '"place":"Platform 3"'],
  ],
  interview: [
    ['Why don’t you put one transaction around all three services?', 'Because each has its own database, and there’s a network in between. There is something for that, two-phase commit: everybody first says “I could”, and then all of them do it. But in between, all of them hold their locks, and if the one in charge dies at that moment, they wait for it. And most banks don’t offer it. So I do one step after the other, and have a way back for each. That’s a saga.'],
    ['What’s the price of a saga?', 'Others can see what’s in between. For a second, an umbrella is gone from the shelf, although nobody has paid yet. And a refund isn’t the same as no payment: Ann sees both on her statement. So I put the steps that often say no first, and those that are hard to undo last. If something can’t be undone at all, such as an e-mail, it comes at the very end.'],
    ['The shop dies after the bank has taken the money, but before it has written that down. What happens?', 'After the restart, the purchase is still open, and paying is its next step. So it asks the bank again, with the same key. The bank knows it, and gives the same answer as before, without taking anything. That’s why the key is made from the number of the purchase. With a random one, Ann would pay twice.'],
    ['Two copies of the shop are running. Is that a problem?', 'Yes. The `Worker` only knows in its own memory which purchases it’s busy with. Two copies could go on with the same one at the same moment, one forwards and one backwards. I’d let the database decide: `FOR UPDATE SKIP LOCKED`, or a column that says until when somebody has it. And when it’s saved, only from the step that was read, so that whoever is late changes nothing.'],
    ['The bank is away for three days. What about the umbrella?', 'With this code, it lies there for three days, and the purchase stays open. I’d set a limit, 15 minutes for example. After that, it goes back. But careful: nobody knows whether the bank has taken the money. So the way back has to include that step as well, and the refund must also work for a payment that the bank has never seen, and keep one from arriving later.'],
    ['Somebody adds a new step in the middle, while purchases are on their way. What happens to those?', 'That goes wrong here, because I only keep a number. A purchase at step 2 had paid. With a new step in between, 2 means something else, and that step is left out. At the end of the list, it’s harmless. For anything else, I’d write down the names of the finished steps, or the version of the list that a purchase began with.'],
    ['Why does one service lead? They could also listen to each other’s events.', 'Yes, that’s the other way. `stock` hears “ordered”, takes the goods, and says “taken”. The bank hears that, and so on. Nobody is in charge, and that’s nice with two or three steps. With five of them and a way back, nobody can say any more what happens after what. With money, I want one place where I can see how far each purchase is.'],
    ['How do you notice that something is stuck?', 'I count the open purchases, and look at how old the oldest one is. If it’s older than a few minutes, somebody gets a call. And every night, I compare our list with the bank’s. If there’s a payment without a purchase, or the other way round, then there’s a bug that my tests haven’t found.'],
  ],
  takeaway: 'Give every step a way back, write down each one after it’s done, and make it harmless to do it twice. Then it doesn’t matter where it breaks.',
}
