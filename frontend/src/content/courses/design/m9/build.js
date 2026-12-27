// The build of module 9: orders with an e-mail, which is sent once, whatever breaks.
import { asks, careful, survives, tidy, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, file, neat } from '../parts.js'
import page from './page.js'

const SCHEMA = `CREATE TABLE orders (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  item text NOT NULL,
  count int NOT NULL,
  note text
);

-- The outbox: what has to be sent, and how far it is.
CREATE TABLE mails (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id int NOT NULL UNIQUE REFERENCES orders,
  address text NOT NULL,
  text varchar(200) NOT NULL,
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'sent', 'failed')),
  tries int NOT NULL DEFAULT 0,
  due timestamptz NOT NULL -- not before this moment
);

-- The worker asks for these all day long.
CREATE INDEX mails_due ON mails (due) WHERE state = 'waiting';
`

const says = r => (typeof r.body?.error === 'string' && r.body.error.trim() ? null : 'A refusal should say why, as {"error": "…"}. Throw a Refusal, and that happens by itself.')
const TRAIN = { email: 'ann@example.com', item: 'Model train', count: 2 }
const CAP = { email: 'ben@example.com', item: 'Conductor’s cap', count: 1, note: 'It’s a present' }
const WHISTLE = { email: 'cem@example.com', item: 'Whistle', count: 3 }

// ---- What the checks do ----
async function buy({ http }, ...all) {
  const made = []
  for (const body of all) {
    const reply = await http('POST', '/orders', { body })
    if (reply.status !== 201) throw new Error(`POST /orders with ${JSON.stringify(body)} should answer 201, but answered ${reply.status}`)
    made.push(reply.body)
  }
  return made
}
/** The worker makes a round, and says how many it sent. */
async function round({ http }) {
  const { status, body } = await http('POST', '/rounds')
  if (status !== 200) throw new Error(`The worker made a round, and it ended with an error: ${status}. If a mail can’t be sent, that’s no reason to stop. Write it down, and go on with the next one.`)
  return body.sent
}
const later = ({ http }, minutes) => http('POST', '/clock', { body: { minutes } })
const service = ({ http }, mood) => http('PUT', '/office', { body: { mood } })
const office = async ({ http }) => (await http('GET', '/office')).body
/** What arrived, as [address, how many]. */
const letters = async t => (await office(t)).letters
const states = async ({ http }) => {
  const { status, body } = await http('GET', '/orders')
  if (status !== 200 || !Array.isArray(body)) throw new Error(`GET /orders should answer 200 with a list, but answered ${status}`)
  return Object.fromEntries(body.map(o => [o.item, o.mail]))
}
/** Goes on for so many minutes, and lets the worker make a round in each of them. */
async function minutes(t, count) { for (let i = 0; i < count; i++) { await later(t, 1); await round(t) } }
const pause = ms => new Promise(done => setTimeout(done, ms))
/** The lights go out while the worker sends something. In JavaScript, that round never ends. */
async function lightsOut(t) {
  await service(t, 'dark')
  await Promise.race([pause(0).then(() => t.http('POST', '/rounds')).catch(() => {}), pause(150)])
}

export default {
  open: ({ load }) => load('app.js'),
  database: SCHEMA, // Java makes its tables from the entities
  page,
  intro: 'The museum has a shop. Whoever orders something gets an e-mail. So far, the shop has sent it while people were waiting. When the mail service was slow, the shop was slow. When it was away, nobody could order anything. And once, somebody got the same mail eleven times. Now the shop only writes down what has to be sent, and a worker takes care of the rest: once for each order, whatever breaks.',
  steps: [
    '`POST /orders` with `{"email": "ann@example.com", "item": "Model train", "count": 2, "note": "Please wrap it"}` answers 201 with the order, its `id`, and `"mail": "waiting"`. The e-mail needs an `@`, the item has 1 to 60 characters, the count is 1 to 10, and the note may be missing. Anything else is a 400.',
    'The mail goes into the outbox, next to the order: both or neither. The mail service isn’t asked here. The text is `Order 7: 2 × Model train.`, and if there’s a note, ` Your note: Please wrap it` comes after it.',
    '`GET /orders` is a list of the last 20 orders, the newest first. `mail` says how far each one is: `waiting`, `sent` or `failed`.',
    '`round()` of your `MailWorker` sends what’s due, the oldest first, at most 20 at a time. It gives back how many it sent. Look at `MailService` first: each mail needs a key.',
    'There may be several workers. So whoever wants to send a mail takes it first, and then nobody else gets it. If a worker dies in the middle of it, the mail is due again five minutes later.',
    '`MailTrouble` means: not now. Try it again after 1 minute, and then after 2, 4 and 8. If the fifth try fails as well, it’s `failed`.',
    '`BadAddress` means: never. That’s `failed` at once.',
    'On the web page, you ring for the worker and turn the clock forward yourself. In a real shop, a timer does that every few seconds.',
  ],
  given: [
    file('MailService.java mail-service.js', `
/** Sends e-mails. It belongs to somebody else, so anything can happen. */
interface MailService {
  /**
   * Sends one e-mail. Whoever comes twice with the same key is only served once.
   *
   * @throws MailTrouble if it doesn't work right now
   * @throws BadAddress if it will never work
   */
  void send(String key, String to, String text);
}

class MailTrouble extends RuntimeException {
  MailTrouble(String message) {
    super(message);
  }
}

class BadAddress extends RuntimeException {
  BadAddress(String message) {
    super(message);
  }
}
`, `
/** It doesn’t work right now. */
class MailTrouble extends Error {}

/** It will never work. */
class BadAddress extends Error {}

/**
 * Sends e-mails. It belongs to somebody else, so anything can happen. JavaScript
 * has no interfaces, so this class only shows what every mail service can do.
 */
class MailService {
  /**
   * Sends one e-mail. Whoever comes twice with the same key is only served once.
   * Throws MailTrouble or BadAddress.
   */
  async send(key, to, text) {
    throw new Error('Every mail service needs a send of its own')
  }
}

module.exports = { BadAddress, MailService, MailTrouble }
`),
    either({ name: 'Order.java', code: `/** An order. That's a word of SQL, so the table is called orders. */
@Entity
@Table(name = "orders")
class Order {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(nullable = false)
  private String email;
  @Column(nullable = false)
  private String item;
  private int count;
  @Column(length = 1000)
  private String note;

  protected Order() {}

  Order(String email, String item, int count, String note) {
    this.email = email;
    this.item = item;
    this.count = count;
    this.note = note;
  }

  Long getId() {
    return id;
  }

  String getEmail() {
    return email;
  }

  String getItem() {
    return item;
  }

  int getCount() {
    return count;
  }

  String getNote() {
    return note;
  }
}

interface Orders extends JpaRepository<Order, Long> {
  List<Order> findTop20ByOrderByIdDesc();
}
` }, undefined),
    either({ name: 'Mail.java', code: `/** One row in the outbox: what has to be sent, and how far it is. */
@Entity
@Table(name = "mails")
class Mail {
  static final String WAITING = "waiting";
  static final String SENT = "sent";
  static final String FAILED = "failed";

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @Column(nullable = false, unique = true)
  private Long orderId;
  @Column(nullable = false)
  private String address;
  @Column(nullable = false, length = 200)
  private String text;
  @Column(nullable = false)
  private String state = WAITING;
  private int tries = 0;
  @Column(nullable = false)
  private Instant due; // not before this moment

  protected Mail() {}

  Mail(Long orderId, String address, String text, Instant due) {
    this.orderId = orderId;
    this.address = address;
    this.text = text;
    this.due = due;
  }

  Long getId() {
    return id;
  }

  Long getOrderId() {
    return orderId;
  }

  String getAddress() {
    return address;
  }

  String getText() {
    return text;
  }

  String getState() {
    return state;
  }

  int getTries() {
    return tries;
  }

  Instant getDue() {
    return due;
  }
}
` }, undefined),
    file('PostOffice.java post-office.js', `
/** Stands in for a real mail service. On the web page, you can put it out of order. */
@Component
class PostOffice implements MailService {
  record Letter(String to, String text) {}

  private final List<Letter> letters = new CopyOnWriteArrayList<>();
  private final Set<String> keys = ConcurrentHashMap.newKeySet();
  private final AtomicInteger asked = new AtomicInteger();
  private volatile String mood = "fine";

  @Override
  public void send(String key, String to, String text) {
    asked.incrementAndGet();
    try {
      Thread.sleep(20); // It's on the other side of the world.
    } catch (InterruptedException e) {
      throw new MailTrouble("Somebody hung up");
    }
    if (mood.equals("down")) throw new MailTrouble("The mail service is out of order");
    if (mood.equals("dark")) throw new PowerCut();
    if (to.endsWith(".nowhere")) throw new BadAddress("Nobody lives at " + to);
    if (keys.add(key)) letters.add(new Letter(to, text));
  }

  List<Letter> letters() {
    return letters;
  }

  /** How often somebody wanted to send something. */
  int asked() {
    return asked.get();
  }

  String mood() {
    return mood;
  }

  void mood(String mood) {
    this.mood = mood;
  }

  /** The lights go out, and the worker is gone. No program catches that. */
  static class PowerCut extends Error {}
}
`, `
const { BadAddress, MailService, MailTrouble } = require('./mail-service')

/** Stands in for a real mail service. On the web page, you can put it out of order. */
class PostOffice extends MailService {
  #keys = new Set()

  /** How often somebody wanted to send something. */
  asked = 0
  letters = []
  mood = 'fine'

  async send(key, to, text) {
    this.asked++
    await new Promise(done => setTimeout(done, 20)) // It’s on the other side of the world.
    if (this.mood === 'down') throw new MailTrouble('The mail service is out of order')
    // The lights go out, and the worker is gone. Nobody ever hears how it ended.
    if (this.mood === 'dark') await new Promise(() => {})
    if (to.endsWith('.nowhere')) throw new BadAddress(\`Nobody lives at \${to}\`)
    if (this.#keys.has(key)) return
    this.#keys.add(key)
    this.letters.push({ to, text })
  }
}

module.exports = { PostOffice }
`),
    file('ShopClock.java shop-clock.js', `
/** The clock on the wall of the shop. You can turn it forward, so that nobody has to wait. */
@Component
class ShopClock {
  private final AtomicLong ahead = new AtomicLong();

  Instant now() {
    return Instant.now().plus(Duration.ofMinutes(ahead.get()));
  }

  void forward(long minutes) {
    ahead.addAndGet(minutes);
  }
}
`, `
const MINUTE = 60_000

/** The clock on the wall of the shop. You can turn it forward, so that nobody has to wait. */
class ShopClock {
  #ahead = 0

  now() {
    return new Date(Date.now() + this.#ahead)
  }

  forward(minutes) {
    this.#ahead += minutes * MINUTE
  }
}

module.exports = { MINUTE, ShopClock }
`),
    file('Refusal.java refusal.js', `
/** Throw one of these to say no: new Refusal(HttpStatus.BAD_REQUEST, "The count is from 1 to 10"). */
class Refusal extends RuntimeException {
  final HttpStatus status;

  Refusal(HttpStatus status, String message) {
    super(message);
    this.status = status;
  }
}

/** Turns each Refusal into an answer that the web page can read. */
@RestControllerAdvice
class Refusals {
  @ExceptionHandler(Refusal.class)
  ResponseEntity<Map<String, String>> refused(Refusal refusal) {
    return ResponseEntity.status(refusal.status).body(Map.of("error", refusal.getMessage()));
  }
}
`, `
/** Throw one of these to say no: new Refusal(400, 'The count is from 1 to 10'). */
class Refusal extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

module.exports = { Refusal }
`),
    file('BackOffice.java back-office.js', `
/** What only the web page needs: the bell for the worker, the clock, and a look into the books. */
@RestController
class BackOffice {
  private final MailWorker worker;
  private final PostOffice post;
  private final ShopClock clock;
  private final Orders orders;
  private final Mails mails;

  BackOffice(MailWorker worker, PostOffice post, ShopClock clock, Orders orders, Mails mails) {
    this.worker = worker;
    this.post = post;
    this.clock = clock;
    this.orders = orders;
    this.mails = mails;
  }

  record Books(long orders, long mails, String mood, int asked, List<PostOffice.Letter> letters, Instant now) {}

  record Mood(String mood) {}

  record Turn(int minutes) {}

  @PostMapping("/rounds")
  Map<String, Integer> round() {
    return Map.of("sent", worker.round());
  }

  @PostMapping("/clock")
  void forward(@RequestBody Turn turn) {
    clock.forward(turn.minutes());
  }

  @GetMapping("/office")
  Books books() {
    return new Books(orders.count(), mails.count(), post.mood(), post.asked(), post.letters(), clock.now());
  }

  @PutMapping("/office")
  void mood(@RequestBody Mood mood) {
    post.mood(mood.mood());
  }
}
`, `
const express = require('express')

/** What only the web page needs: the bell for the worker, the clock, and a look into the books. */
function backOffice({ worker, post, clock, db }) {
  const router = express.Router()

  router.post('/rounds', async (req, res) => {
    res.json({ sent: await worker.round() })
  })

  router.post('/clock', (req, res) => {
    clock.forward(req.body.minutes)
    res.end()
  })

  router.get('/office', async (req, res) => {
    const { rows: [books] } = await db.query('SELECT (SELECT count(*)::int FROM orders) AS orders, (SELECT count(*)::int FROM mails) AS mails')
    res.json({ ...books, mood: post.mood, asked: post.asked, letters: post.letters, now: clock.now() })
  })

  router.put('/office', (req, res) => {
    post.mood = req.body.mood
    res.end()
  })

  return router
}

module.exports = { backOffice }
`),
    either(undefined, { name: 'schema.sql', code: SCHEMA }),
    either(undefined, { name: 'db.js', code: `const { Pool } = require('pg')

module.exports = new Pool({ connectionString: process.env.DATABASE_URL })
` }),
    either(undefined, { name: 'app.js', code: `const path = require('node:path')
const express = require('express')
const { backOffice } = require('./back-office')
const db = require('./db')
const { MailWorker } = require('./mail-worker')
const { PostOffice } = require('./post-office')
const { Refusal } = require('./refusal')
const { Shop } = require('./shop')
const { ShopClock } = require('./shop-clock')
const { shopRoutes } = require('./shop-routes')

const clock = new ShopClock()
const post = new PostOffice()
const worker = new MailWorker(db, post, clock)

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))
app.use(shopRoutes(new Shop(db, clock)))
app.use(backOffice({ worker, post, clock, db }))

// Turns each Refusal into an answer that the web page can read.
app.use((err, req, res, next) => {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
})

module.exports = app
` }),
  ],
  adds: either({
    'Shop.java': `/** The rules of the shop. It writes down what has to be sent, and never sends anything itself. */
@Service
class Shop {
  private final Orders orders;
  private final Mails mails;
  private final ShopClock clock;

  Shop(Orders orders, Mails mails, ShopClock clock) {
    this.orders = orders;
    this.mails = mails;
    this.clock = clock;
  }

  // Take an order, and list the last ones.
}
`,
    'ShopController.java': `/** Turns requests into calls to the shop. */
@RestController
class ShopController {
  private final Shop shop;

  ShopController(Shop shop) {
    this.shop = shop;
  }

  // POST /orders and GET /orders
}
`,
    'Mails.java': `/** The outbox. */
interface Mails extends JpaRepository<Mail, Long> {
  // Which ones are due? Take one, so that nobody else gets it. And how did it end?
}
`,
    'MailWorker.java': `/** Sends what's in the outbox. There may be several of them. */
@Component
class MailWorker {
  private final Mails mails;
  private final MailService service;
  private final ShopClock clock;

  MailWorker(Mails mails, MailService service, ShopClock clock) {
    this.mails = mails;
    this.service = service;
    this.clock = clock;
  }

  /** Sends what's due, and says how many it sent. */
  int round() {
    return 0;
  }
}
`,
  }, {
    'shop.js': `const { Refusal } = require('./refusal')

/** The rules of the shop. It writes down what has to be sent, and never sends anything itself. */
class Shop {
  #db
  #clock

  constructor(db, clock) {
    this.#db = db
    this.#clock = clock
  }

  // Take an order, and list the last ones.
}

module.exports = { Shop }
`,
    'shop-routes.js': `const express = require('express')

/** Turns requests into calls to the shop. */
function shopRoutes(shop) {
  const router = express.Router()

  // POST /orders and GET /orders

  return router
}

module.exports = { shopRoutes }
`,
    'mail-worker.js': `const { BadAddress } = require('./mail-service')
const { MINUTE } = require('./shop-clock')

/** Sends what’s in the outbox. There may be several of them. */
class MailWorker {
  #db
  #service
  #clock

  constructor(db, service, clock) {
    this.#db = db
    this.#service = service
    this.#clock = clock
  }

  /** Sends what’s due, and says how many it sent. */
  async round() {
    return 0
  }
}

module.exports = { MailWorker }
`,
  }),
  solution: either({
    'Shop.java': `/** The rules of the shop. It writes down what has to be sent, and never sends anything itself. */
@Service
class Shop {
  private static final int LONGEST_ITEM = 60;
  private static final int MOST_AT_ONCE = 10;

  private final Orders orders;
  private final Mails mails;
  private final ShopClock clock;

  Shop(Orders orders, Mails mails, ShopClock clock) {
    this.orders = orders;
    this.mails = mails;
    this.clock = clock;
  }

  /** @param mail how far its e-mail is */
  record View(Long id, String email, String item, int count, String note, String mail) {}

  /** The order and its mail are written down in one transaction: both or neither. */
  @Transactional
  View order(String email, String item, int count, String note) {
    check(email != null && email.contains("@"), "An e-mail address has an @");
    check(item != null && !item.isBlank() && item.length() <= LONGEST_ITEM, "An item has 1 to " + LONGEST_ITEM + " characters");
    check(count >= 1 && count <= MOST_AT_ONCE, "The count is from 1 to " + MOST_AT_ONCE);
    Order order = orders.save(new Order(email, item, count, note));
    Mail mail = mails.save(new Mail(order.getId(), email, thanks(order), clock.now()));
    return view(order, mail.getState());
  }

  List<View> latest() {
    List<Order> latest = orders.findTop20ByOrderByIdDesc();
    Map<Long, String> states = mails.findByOrderIdIn(latest.stream().map(Order::getId).toList()).stream()
        .collect(Collectors.toMap(Mail::getOrderId, Mail::getState));
    return latest.stream().map(order -> view(order, states.get(order.getId()))).toList();
  }

  private static String thanks(Order order) {
    String text = "Order " + order.getId() + ": " + order.getCount() + " × " + order.getItem() + ".";
    return order.getNote() == null ? text : text + " Your note: " + order.getNote();
  }

  private static View view(Order order, String mail) {
    return new View(order.getId(), order.getEmail(), order.getItem(), order.getCount(), order.getNote(), mail);
  }

  private static void check(boolean fine, String message) {
    if (!fine) throw new Refusal(HttpStatus.BAD_REQUEST, message);
  }
}
`,
    'ShopController.java': `/** Turns requests into calls to the shop. */
@RestController
class ShopController {
  private final Shop shop;

  ShopController(Shop shop) {
    this.shop = shop;
  }

  record NewOrder(String email, String item, int count, String note) {}

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  Shop.View order(@RequestBody NewOrder order) {
    return shop.order(order.email(), order.item(), order.count(), order.note());
  }

  @GetMapping("/orders")
  List<Shop.View> latest() {
    return shop.latest();
  }
}
`,
    'Mails.java': `/** The outbox. Each change is a transaction of its own, so nothing stays locked while a mail is on its way. */
interface Mails extends JpaRepository<Mail, Long> {
  List<Mail> findByOrderIdIn(List<Long> orderIds);

  List<Mail> findTop20ByStateAndDueLessThanEqualOrderById(String state, Instant now);

  /** Takes a mail until then. Says 1, or 0 if somebody else was quicker. */
  @Transactional
  @Modifying
  @Query("UPDATE Mail m SET m.due = :until, m.tries = m.tries + 1 WHERE m.id = :id AND m.state = 'waiting' AND m.due <= :now")
  int take(Long id, Instant now, Instant until);

  @Transactional
  @Modifying
  @Query("UPDATE Mail m SET m.state = :state WHERE m.id = :id")
  void finish(Long id, String state);

  @Transactional
  @Modifying
  @Query("UPDATE Mail m SET m.due = :due WHERE m.id = :id")
  void putOff(Long id, Instant due);
}
`,
    'MailWorker.java': `/** Sends what's in the outbox. There may be several of them. */
@Component
class MailWorker {
  private static final int MOST_TRIES = 5;
  private static final Duration MINE = Duration.ofMinutes(5); // If I die, somebody else gets it after that.

  private final Mails mails;
  private final MailService service;
  private final ShopClock clock;

  MailWorker(Mails mails, MailService service, ShopClock clock) {
    this.mails = mails;
    this.service = service;
    this.clock = clock;
  }

  /** Sends what's due, and says how many it sent. */
  int round() {
    int sent = 0;
    for (Mail mail : mails.findTop20ByStateAndDueLessThanEqualOrderById(Mail.WAITING, clock.now())) {
      Instant now = clock.now();
      if (mails.take(mail.getId(), now, now.plus(MINE)) == 1 && send(mail, mail.getTries() + 1)) sent++;
    }
    return sent;
  }

  /** The key is the same for every try. So if a mail got through, and only the answer didn't, nobody gets it twice. */
  private boolean send(Mail mail, int tries) {
    try {
      service.send("order-" + mail.getOrderId(), mail.getAddress(), mail.getText());
      mails.finish(mail.getId(), Mail.SENT);
      return true;
    } catch (BadAddress e) {
      mails.finish(mail.getId(), Mail.FAILED);
    } catch (MailTrouble e) {
      if (tries >= MOST_TRIES) mails.finish(mail.getId(), Mail.FAILED);
      else mails.putOff(mail.getId(), clock.now().plus(breakAfter(tries)));
    }
    return false;
  }

  /** 1, 2, 4 and then 8 minutes. */
  private static Duration breakAfter(int tries) {
    return Duration.ofMinutes(1L << (tries - 1));
  }
}
`,
  }, {
    'shop.js': `const { Refusal } = require('./refusal')

const LONGEST_ITEM = 60
const MOST_AT_ONCE = 10

const thanks = ({ id, item, count, note }) => \`Order \${id}: \${count} × \${item}.\${note ? \` Your note: \${note}\` : ''}\`

/** The rules of the shop. It writes down what has to be sent, and never sends anything itself. */
class Shop {
  #db
  #clock

  constructor(db, clock) {
    this.#db = db
    this.#clock = clock
  }

  /** The order and its mail are written down in one transaction: both or neither. */
  async order({ email, item, count, note = null }) {
    if (typeof email !== 'string' || !email.includes('@')) throw new Refusal(400, 'An e-mail address has an @')
    if (typeof item !== 'string' || !item.trim() || item.length > LONGEST_ITEM) {
      throw new Refusal(400, \`An item has 1 to \${LONGEST_ITEM} characters\`)
    }
    if (!Number.isInteger(count) || count < 1 || count > MOST_AT_ONCE) {
      throw new Refusal(400, \`The count is from 1 to \${MOST_AT_ONCE}\`)
    }
    const client = await this.#db.connect()
    try {
      await client.query('BEGIN')
      const { rows: [order] } = await client.query(
        'INSERT INTO orders (email, item, count, note) VALUES ($1, $2, $3, $4) RETURNING *',
        [email, item, count, note],
      )
      const { rows: [mail] } = await client.query(
        'INSERT INTO mails (order_id, address, text, due) VALUES ($1, $2, $3, $4) RETURNING state',
        [order.id, email, thanks(order), this.#clock.now()],
      )
      await client.query('COMMIT')
      return { ...order, mail: mail.state }
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async latest() {
    const { rows } = await this.#db.query(
      \`SELECT orders.*, mails.state AS mail
       FROM orders LEFT JOIN mails ON mails.order_id = orders.id
       ORDER BY orders.id DESC LIMIT 20\`,
    )
    return rows
  }
}

module.exports = { Shop }
`,
    'shop-routes.js': `const express = require('express')

/** Turns requests into calls to the shop. */
function shopRoutes(shop) {
  const router = express.Router()

  router.post('/orders', async (req, res) => {
    res.status(201).json(await shop.order(req.body))
  })

  router.get('/orders', async (req, res) => {
    res.json(await shop.latest())
  })

  return router
}

module.exports = { shopRoutes }
`,
    'mail-worker.js': `const { BadAddress } = require('./mail-service')
const { MINUTE } = require('./shop-clock')

const AT_ONCE = 20
const MOST_TRIES = 5
const MINE = 5 * MINUTE // If I die, somebody else gets it after that.

/** 1, 2, 4 and then 8 minutes. */
const breakAfter = tries => 2 ** (tries - 1) * MINUTE

/** Sends what’s in the outbox. There may be several of them. */
class MailWorker {
  #db
  #service
  #clock

  constructor(db, service, clock) {
    this.#db = db
    this.#service = service
    this.#clock = clock
  }

  /** Sends what’s due, and says how many it sent. */
  async round() {
    let sent = 0
    for (const mail of await this.#take()) {
      if (await this.#send(mail)) sent++
    }
    return sent
  }

  /** Takes what’s due. One statement finds and changes the rows, so no other worker gets the same ones. */
  async #take() {
    const { rows } = await this.#db.query(
      \`UPDATE mails SET due = $2, tries = tries + 1
       WHERE id IN (
         SELECT id FROM mails WHERE state = 'waiting' AND due <= $1
         ORDER BY id LIMIT $3 FOR UPDATE SKIP LOCKED
       )
       RETURNING *\`,
      [this.#clock.now(), this.#in(MINE), AT_ONCE],
    )
    return rows.sort((a, b) => a.id - b.id) // RETURNING has no order.
  }

  /** The key is the same for every try. So if a mail got through, and only the answer didn’t, nobody gets it twice. */
  async #send({ id, order_id: orderId, address, text, tries }) {
    try {
      await this.#service.send(\`order-\${orderId}\`, address, text)
      await this.#db.query("UPDATE mails SET state = 'sent' WHERE id = $1", [id])
      return true
    } catch (error) {
      if (error instanceof BadAddress || tries >= MOST_TRIES) {
        await this.#db.query("UPDATE mails SET state = 'failed' WHERE id = $1", [id])
      } else {
        await this.#db.query('UPDATE mails SET due = $2 WHERE id = $1', [id, this.#in(breakAfter(tries))])
      }
      return false
    }
  }

  #in(ms) {
    return new Date(this.#clock.now().getTime() + ms)
  }
}

module.exports = { MailWorker }
`,
  }),
  hints: [
    'Begin with the shop. Write the order, and right after it a row for its mail, whose `due` is now. Both belong into one transaction: «`@Transactional` above `order(…)`¦`BEGIN`, both inserts and `COMMIT` on one client from `connect()`, and `ROLLBACK` if anything fails».',
    'Taking a mail is one `UPDATE` that sets `due` to five minutes from now, and only if it’s still waiting and due: «`UPDATE Mail m SET m.due = :until, m.tries = m.tries + 1 WHERE m.id = :id AND m.state = \'waiting\' AND m.due <= :now`. With `@Modifying`, it says how many rows it changed. If that’s 0, somebody else was quicker¦`UPDATE mails SET due = $2, tries = tries + 1 WHERE id IN (SELECT id FROM mails WHERE … FOR UPDATE SKIP LOCKED) RETURNING *`». If you die, the five minutes are over at some point, and it’s due again, all by itself.',
    'After that, send it, with no transaction open. If it worked, the state is `sent`. With `BadAddress` or after the fifth try, it’s `failed`. With `MailTrouble`, set `due` to now plus 1, 2, 4 or 8 minutes. And the key says which mail this is. It’s the same at every try, so make it from the number of the order.',
  ],
  checks: [
    ...works(
      asks('An order is taken, and its mail is waiting',
        ['POST /orders', { send: { ...TRAIN, note: 'Please wrap it' }, status: 201, has: { ...TRAIN, note: 'Please wrap it', mail: 'waiting' } }],
        ['GET /orders', { that: r => (r.body?.length === 1 && r.body[0].mail === 'waiting' ? null : 'There’s one order now, and its mail should be waiting.') }]),
      check('The newest order comes first', async t => {
        await buy(t, TRAIN, CAP, WHISTLE)
        const { body } = await t.http('GET', '/orders')
        t.assert.equal(body?.map(o => [o.item, o.count, o.mail]), [['Whistle', 3, 'waiting'], ['Conductor’s cap', 1, 'waiting'], ['Model train', 2, 'waiting']], 'the answer to GET /orders, as item, count and mail,')
      }),
      check('Whoever orders doesn’t wait for the mail', async t => {
        await buy(t, TRAIN, CAP)
        t.assert.equal((await office(t)).asked, 0, 'how often the mail service was asked while two people ordered something')
      }),
      check('The worker sends it', async t => {
        const [{ id }] = await buy(t, TRAIN)
        t.assert.equal(await round(t), 1, 'what round() gives back')
        t.assert.equal(await letters(t), [{ to: 'ann@example.com', text: `Order ${id}: 2 × Model train.` }], 'what arrived')
        t.assert.equal(await states(t), { 'Model train': 'sent' }, 'how far the mail is')
      }),
      check('The note is in it', async t => {
        const [{ id }] = await buy(t, CAP)
        await round(t)
        t.assert.equal((await letters(t))[0]?.text, `Order ${id}: 1 × Conductor’s cap. Your note: It’s a present`, 'the text of the mail')
      }),
      check('Sent is sent', async t => {
        await buy(t, TRAIN, CAP)
        await round(t)
        t.assert.equal(await round(t), 0, 'what the second round gives back')
        await later(t, 60)
        await round(t)
        t.assert.equal((await office(t)).asked, 2, 'how often the mail service was asked for two mails in three rounds')
      }),
      check('Two orders, two mails', async t => {
        await buy(t, TRAIN, TRAIN)
        await round(t)
        t.assert.equal((await letters(t)).length, 2, 'how many mails arrived, after Ann ordered the same thing twice. Does each mail have a key of its own?')
      }),
      check('The oldest first, and twenty at a time', async t => {
        await buy(t, ...Array.from({ length: 23 }, (_, i) => ({ ...TRAIN, item: `Postcard ${i + 1}` })))
        t.assert.equal([await round(t), await round(t)], [20, 3], 'how many of 23 mails were sent in two rounds')
        const order = (await letters(t)).map(l => Number(/Postcard (\d+)/.exec(l.text)?.[1]))
        t.assert.equal(order.slice(0, 5), [1, 2, 3, 4, 5], 'which postcards were first')
      }),
    ),
    ...careful(
      check('Only real orders count', async t => {
        for (const body of [{ ...TRAIN, email: 'ann' }, { ...TRAIN, email: undefined }, { ...TRAIN, item: ' ' }, { ...TRAIN, item: 'x'.repeat(61) }, { ...TRAIN, item: undefined }, { ...TRAIN, count: 0 }, { ...TRAIN, count: 11 }, { ...TRAIN, count: undefined }]) {
          const reply = await t.http('POST', '/orders', { body })
          if (reply.status !== 400) throw new Error(`${JSON.stringify(body)} should be refused with 400, but the answer was ${reply.status}.`)
          const complaint = says(reply)
          if (complaint) throw new Error(complaint)
        }
        const books = await office(t)
        t.assert.equal([books.orders, books.mails], [0, 0], 'how many orders and mails were written down, after eight that were refused,')
      }),
      check('An order always comes with its mail', async t => {
        await buy(t, TRAIN)
        await t.http('POST', '/orders', { body: { ...CAP, note: `Please write on it: ${'thank you '.repeat(20)}` } })
        const { orders, mails } = await office(t)
        if (orders !== mails) throw new Error(`Somebody wrote a long note. The text of a mail has room for 200 characters, so the database refused it. But the order was there already: now there are ${orders} orders and ${mails === 1 ? 'one mail' : `${mails} mails`}, and nobody will ever notice. Write both in one transaction.`)
      }),
      check('The shop is open, also without the mail service', async t => {
        await service(t, 'down')
        await buy(t, TRAIN, CAP)
        t.assert.equal(await round(t), 0, 'how many mails were sent while the mail service was out of order')
        t.assert.equal(await states(t), { 'Conductor’s cap': 'waiting', 'Model train': 'waiting' }, 'how far the mails are')
        await service(t, 'fine')
        await later(t, 1)
        t.assert.equal(await round(t), 2, 'how many were sent one minute later, when the mail service was fine again,')
      }),
      check('The breaks get longer', async t => {
        await buy(t, TRAIN)
        await service(t, 'down')
        await round(t)
        await round(t)
        const tried = [(await office(t)).asked]
        for (let minute = 1; minute <= 8; minute++) { await minutes(t, 1); tried.push((await office(t)).asked) }
        t.assert.equal(tried, [1, 2, 2, 3, 3, 3, 3, 4, 4], 'how often the mail was tried by the end of minute 0, 1, 2 and so on, with breaks of 1, 2 and 4 minutes,')
      }),
      check('After five tries, that’s it', async t => {
        await buy(t, TRAIN)
        await service(t, 'down')
        await round(t)
        await minutes(t, 14)
        t.assert.equal(await states(t), { 'Model train': 'waiting' }, 'how far the mail is after four tries')
        await minutes(t, 20)
        t.assert.equal([(await office(t)).asked, await states(t)], [5, { 'Model train': 'failed' }], 'how often it was tried in 34 minutes, and how it ended,')
      }),
      check('An address that doesn’t exist is only tried once', async t => {
        await buy(t, { ...TRAIN, email: 'ann@station.nowhere' })
        await round(t)
        await minutes(t, 3)
        t.assert.equal([(await office(t)).asked, await states(t)], [1, { 'Model train': 'failed' }], 'how often it was tried, and how it ended,')
      }),
      check('One bad mail doesn’t stop the others', async t => {
        await buy(t, { ...TRAIN, email: 'ann@station.nowhere' }, CAP, WHISTLE)
        t.assert.equal(await round(t), 2, 'how many of three mails were sent, when the first one has a bad address,')
        t.assert.equal(await states(t), { Whistle: 'sent', 'Conductor’s cap': 'sent', 'Model train': 'failed' }, 'how it ended')
      }),
      check('Two workers never send the same mail', t => t.together({
        start: async x => { await buy(x, TRAIN); return x },
        callers: [['The first worker', x => x.http('POST', '/rounds')], ['The second worker', x => x.http('POST', '/rounds')]],
        judge: async (results, x) => {
          const { asked, letters: arrived } = await office(x)
          if (asked === 1 && arrived.length === 1) return null
          return asked > 1 ? 'Both of them saw the same mail, and both sent it. It has to belong to one of them before it’s sent: one UPDATE that only works if nobody else has it.' : 'And nobody sent the mail.'
        },
      })),
      check('A worker dies, and another one goes on', async t => {
        await buy(t, TRAIN)
        await lightsOut(t)
        await service(t, 'fine')
        t.assert.equal((await office(t)).asked, 1, 'how often the mail was tried before the lights went out')
        await minutes(t, 10)
        t.assert.equal([await states(t), (await letters(t)).length], [{ 'Model train': 'sent' }, 1], 'how far the mail is ten minutes later, and how many arrived,')
      }),
    ),
    ...survives(
      check('The answer got lost, but the mail is there', async t => {
        await buy(t, TRAIN)
        await round(t)
        t.assert.equal([(await letters(t)).length, await states(t)], [1, { 'Model train': 'waiting' }], 'how many mails arrived in the first round, and how far the worker thinks it is. It heard an error, so it has to be “waiting”,')
        await minutes(t, 5)
        t.assert.equal([(await letters(t)).length, await states(t)], [1, { 'Model train': 'sent' }], 'how many arrived in the end, and how far it is,')
      }),
      check('Three orders, three mails', async t => {
        await buy(t, TRAIN, TRAIN, CAP)
        await round(t)
        await minutes(t, 5)
        const arrived = (await letters(t)).map(l => l.to).sort()
        t.assert.equal(arrived, ['ann@example.com', 'ann@example.com', 'ben@example.com'], 'who got a mail, after Ann ordered the same thing twice and Ben something else,')
      }),
      check('A whole night with a bad line', async t => {
        const all = Array.from({ length: 12 }, (_, i) => ({ email: `guest${i + 1}@example.com`, item: `Postcard ${i + 1}`, count: 1 }))
        for (const order of all) { await buy(t, order); await minutes(t, 1) }
        await minutes(t, 4)
        const arrived = (await letters(t)).map(l => l.to)
        const twice = arrived.filter((to, i) => arrived.indexOf(to) !== i)
        t.assert.equal([arrived.length, twice.length], [12, 0], 'how many mails arrived for 12 orders, and how many of them for the second time,')
      }),
    ),
    ...tidy(
      ['The shop doesn’t send', (all, own) => !/MailService|PostOffice|\.send\(|post-office/.test(bodyOf(all, 'Shop')) && !/mail-service|post-office/.test(own['shop.js'] ?? ''), 'The `Shop` only writes into the outbox. If it knows the mail service, sooner or later somebody will call it from there, and people will wait again.'],
      ['Requests here, rules there', (all, own) => { const web = Object.entries(own).find(([f]) => /controller|routes/i.test(f))?.[1] ?? ''; return !/\b(?:Mails?|Orders)\b|query\(|INSERT|repository/i.test(web.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').replace(/["'`][^"'`\n]*["'`]/g, '')) }, 'The «controller¦routes» only turn requests into calls to the `Shop`. What’s allowed and what’s written down is decided there.'],
      ['The worker holds no transaction', all => { const worker = bodyOf(all, 'MailWorker'); return !/@Transactional|['"`]\s*BEGIN/i.test(worker) }, 'A mail can take ten seconds. With a transaction around it, a row stays locked and a connection is taken for all that time. Take the mail in one short step, send it, and write down the result in another one.'],
      ['Two workers can’t read the same row', all => !/\bIN\s*\(\s*SELECT\b(?:(?!\bFOR\s+UPDATE\b)[^)])*\)/i.test(all) || !/\bUPDATE\s+mails?\b/i.test(all), 'With a `SELECT` inside the `UPDATE`, two workers can read the same rows before either of them has changed one. End the `SELECT` with `FOR UPDATE SKIP LOCKED`: then each of them only sees what the other one isn’t holding.'],
      ['The number of tries has a name', all => { const worker = bodyOf(all, 'MailWorker'); return !/(?:>=?|<=?|===?)\s*(?:[2-9]|\d{2,})\b/.test(worker) }, 'There’s a bare number in a comparison in `MailWorker`. Give it a name, such as `MOST_TRIES`. Then everybody sees what it means.'],
    ),
    ...neat(
      check('Nothing is locked while a mail is on its way', async t => {
        await buy(t, TRAIN)
        await lightsOut(t)
        const { status } = await t.http('POST', '/orders', { body: CAP })
        t.assert.equal(status, 201, 'the answer to an order while the worker is still waiting for the mail service. If a transaction is open during that time, others have to wait for it, too. So take the mail, end the transaction, and send it then. The status')
      }),
    ),
  ],
  rule: {
    name: 'The bad line',
    story: 'It has been running for a week, and everybody is happy. Then a storm comes up, and the line to the mail service crackles. The mail goes out. But just when the service wants to say “done”, the line goes dead. Your worker hears an error, and thinks that nothing was sent. Tomorrow morning, who has the same mail twice?',
    stays: true, // it's only there to lose answers, and nobody wants that at home
    files: [
      file('BadLine.java bad-line.js', `
/** A mail gets through to the service. But the first answer for each one gets lost on the way back. */
@Primary
@Component
class BadLine implements MailService {
  private final PostOffice post;
  private final Set<String> lost = ConcurrentHashMap.newKeySet();

  BadLine(PostOffice post) {
    this.post = post;
  }

  @Override
  public void send(String key, String to, String text) {
    post.send(key, to, text);
    if (lost.add(text)) throw new MailTrouble("No answer");
  }
}
`, `
const { MailService, MailTrouble } = require('./mail-service')

/** A mail gets through to the service. But the first answer for each one gets lost on the way back. */
class BadLine extends MailService {
  #lost = new Set()
  #post

  constructor(post) {
    super()
    this.#post = post
  }

  async send(key, to, text) {
    await this.#post.send(key, to, text)
    if (this.#lost.has(text)) return
    this.#lost.add(text)
    throw new MailTrouble('No answer')
  }
}

module.exports = { BadLine }
`),
      either(undefined, { name: 'app.js', code: `const express = require('express')
const { backOffice } = require('./back-office')
const { BadLine } = require('./bad-line')
const db = require('./db')
const { MailWorker } = require('./mail-worker')
const { PostOffice } = require('./post-office')
const { Refusal } = require('./refusal')
const { Shop } = require('./shop')
const { ShopClock } = require('./shop-clock')
const { shopRoutes } = require('./shop-routes')

const clock = new ShopClock()
const post = new PostOffice()
const worker = new MailWorker(db, new BadLine(post), clock)

const app = express()
app.use(express.json())
app.use(shopRoutes(new Shop(db, clock)))
app.use(backOffice({ worker, post, clock, db }))
app.use((err, req, res, next) => {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
})

module.exports = app
` }),
    ],
  },
  home: [
    file('MailWorkerTest.java mail-worker.test.js', `
@SpringBootTest
class MailWorkerTest {
  /** A mail service that does what it's told. It remembers every key. */
  static class TestMail implements MailService {
    final List<String> keys = new ArrayList<>();
    RuntimeException problem = null;

    @Override
    public void send(String key, String to, String text) {
      keys.add(key);
      if (problem != null) throw problem;
    }
  }

  @Autowired
  private Shop shop;
  @Autowired
  private Orders orders;
  @Autowired
  private Mails mails;
  @Autowired
  private ShopClock clock;

  private final TestMail service = new TestMail();
  private MailWorker worker;

  @BeforeEach
  void anEmptyShop() {
    mails.deleteAll();
    orders.deleteAll();
    worker = new MailWorker(mails, service, clock);
  }

  private void order(String item) {
    shop.order("ann@example.com", item, 1, null);
  }

  private String state() {
    return shop.latest().getFirst().mail();
  }

  @Test
  void eachOrderGetsOneMail() {
    order("Whistle");
    order("Whistle");
    assertEquals(2, worker.round());
    assertEquals(0, worker.round());
    assertEquals(2, Set.copyOf(service.keys).size());
    assertEquals("sent", state());
  }

  @Test
  void aSecondTryHasTheSameKey() {
    order("Whistle");
    service.problem = new MailTrouble("No answer");
    assertEquals(0, worker.round());
    service.problem = null;
    assertEquals(0, worker.round());
    clock.forward(1);
    assertEquals(1, worker.round());
    assertEquals(service.keys.getFirst(), service.keys.getLast());
  }

  @Test
  void aBadAddressIsOnlyTriedOnce() {
    order("Whistle");
    service.problem = new BadAddress("Nobody lives there");
    worker.round();
    clock.forward(60);
    worker.round();
    assertEquals(1, service.keys.size());
    assertEquals("failed", state());
  }

  @Test
  void noOrderWithoutItsMail() {
    String note = "Thank you! ".repeat(30);
    assertThrows(RuntimeException.class, () -> shop.order("ann@example.com", "Whistle", 1, note));
    assertEquals(0, orders.count());
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const { BadAddress, MailTrouble } = require('./mail-service')
const { MailWorker } = require('./mail-worker')
const { Shop } = require('./shop')
const { ShopClock } = require('./shop-clock')

/** A mail service that does what it’s told. It remembers every key. */
class TestMail {
  keys = []
  problem = null

  async send(key) {
    this.keys.push(key)
    if (this.problem) throw this.problem
  }
}

let db
let shop
let service
let clock
let worker
beforeEach(async () => {
  const lite = await PGlite.create() // a Postgres of its own, only in memory
  await lite.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'))
  // The shop asks for a client, as it does with a pool. Here, there's only one.
  db = { query: (...args) => lite.query(...args), connect: async () => ({ query: (...args) => lite.query(...args), release() {} }) }
  service = new TestMail()
  clock = new ShopClock()
  shop = new Shop(db, clock)
  worker = new MailWorker(db, service, clock)
})

const order = item => shop.order({ email: 'ann@example.com', item, count: 1 })
const state = async () => (await shop.latest())[0].mail

test('each order gets one mail', async () => {
  await order('Whistle')
  await order('Whistle')
  assert.equal(await worker.round(), 2)
  assert.equal(await worker.round(), 0)
  assert.equal(new Set(service.keys).size, 2)
  assert.equal(await state(), 'sent')
})

test('a second try has the same key', async () => {
  await order('Whistle')
  service.problem = new MailTrouble('No answer')
  assert.equal(await worker.round(), 0)
  service.problem = null
  assert.equal(await worker.round(), 0)
  clock.forward(1)
  assert.equal(await worker.round(), 1)
  assert.equal(service.keys[0], service.keys[1])
})

test('a bad address is only tried once', async () => {
  await order('Whistle')
  service.problem = new BadAddress('Nobody lives there')
  await worker.round()
  clock.forward(60)
  await worker.round()
  assert.equal(service.keys.length, 1)
  assert.equal(await state(), 'failed')
})

test('no order without its mail', async () => {
  const note = 'Thank you! '.repeat(30)
  await assert.rejects(shop.order({ email: 'ann@example.com', item: 'Whistle', count: 1, note }))
  assert.deepEqual(await shop.latest(), [])
})
`),
  ],
  live: [
    ['POST /orders', { email: 'ann@example.com', item: 'Model train', count: 2 }, 201, '"mail":"waiting"'],
    ['PUT /office', { mood: 'down' }, 200, ''],
    ['POST /orders', { email: 'ben@station.nowhere', item: 'Whistle', count: 1, note: 'It’s a present' }, 201, '"id":2'],
    ['POST /rounds', undefined, 200, '"sent":0'],
    ['PUT /office', { mood: 'fine' }, 200, ''],
    ['POST /clock', { minutes: 1 }, 200, ''],
    ['POST /rounds', undefined, 200, '"sent":1'],
    ['GET /orders', undefined, 200, '"failed"'],
    ['GET /office', undefined, 200, '"asked":4'],
    ['POST /orders', { email: 'ann', item: 'Model train', count: 2 }, 400, 'error'],
  ],
  interview: [
    ['Why is there an outbox? You could send the mail right after saving the order.', 'Between the two, the program can die, or the mail service can be away. Then there’s an order and no mail, and nobody ever finds out. The other way round, there’s a mail for an order that was rolled back. The outbox is a table in the same database, so the order and the mail are one transaction. After that, somebody can try as often as needed.'],
    ['Can you promise that each mail is sent exactly once?', 'No, and nobody can. If the answer gets lost, the worker can’t know whether the mail went out. It can either try again, or leave it. That’s “at least once” or “at most once”. I try again, and give each mail a key that stays the same, so the other side can throw away what it has already. For the customer, that looks like once.'],
    ['Why not a real queue, like RabbitMQ, SQS or Kafka?', 'For this shop, a table is enough: it’s there anyway, it’s in the same transaction, and with `SKIP LOCKED` it does a few thousand jobs a second. A queue is worth it if there’s a lot more, or if several services need the same news. You need the outbox even then, because the order and a message to the queue aren’t one transaction, either. The worker then sends to the queue.'],
    ['Two workers are running. How do they not send the same mail?', 'Each one takes a mail before sending it, with one `UPDATE` that only works if it’s still due. The database lets one of them win. Taking it means: it’s due again in five minutes. So a worker that dies doesn’t have to tidy up.'],
    ['What if a worker is only slow, and needs six minutes for a mail?', 'Then a second one takes it as well, and both send it. That’s why there’s the key: the service only serves it once. So the five minutes should be a lot longer than one mail usually takes. And calls to others need a time limit that’s shorter than that.'],
    ['The mail service was away for an hour, and now 50,000 mails are waiting. What happens when it’s back?', 'They all come at once, and it falls over again. With breaks that get longer, they’re already spread out a bit. I’d add some chance to each break, so that those which failed together don’t come back together. And I’d limit how many a worker sends each second.'],
    ['How do you find out that something is wrong?', 'I’d look at two numbers: how old the oldest waiting mail is, and how many have failed. If the oldest one is more than ten minutes old, somebody gets a call. The failed ones stay in the table with the last error, so somebody can look at them, correct the address and set them back to `waiting`.'],
    ['The outbox gets longer every day. Is that a problem?', 'Not for the worker, as its index only has those that are waiting. But the table grows for ever. So a job deletes what was sent more than a month ago, a few thousand rows at a time.'],
  ],
  takeaway: 'Write down what has to be done, in the same breath as the reason for it. Then somebody can do it later, and again if need be. And if the other side can recognise it, twice looks like once.',
}
