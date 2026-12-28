// The build of module 10: food orders for people on the train. Four services that go on when one of them is away.
import { careful, survives, tidy, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { kafkaFiles, settingsFile } from '../kafka.js'
import { check, code, file, neat } from '../parts.js'
import page from './page.js'

// ---- What the checks do ----
const wish = more => ({ guest: 'Ann', dish: 1, count: 2, ...more })
const order = (t, more) => t.http('POST', '/api/orders/orders', { body: wish(more) })
/** Orders something, and gives back the order. */
async function buy(t, more) {
  const { status, body } = await order(t, more)
  if (status !== 201) throw new Error(`An order for ${JSON.stringify(wish(more))} should be answered with 201, but the answer was ${status}`)
  return body
}
async function list(t, url) {
  const { status, body } = await t.http('GET', url)
  if (status !== 200 || !Array.isArray(body)) throw new Error(`GET ${url} should answer 200 with a list, but answered ${status}`)
  return body
}
const orders = t => list(t, '/api/orders/orders')
const tickets = async t => (await list(t, '/api/kitchen/tickets')).map(({ id, guest, dish, count }) => ({ id, guest, dish, count }))
const cooked = (t, id) => t.http('POST', `/api/kitchen/tickets/${id}/ready`)
const states = async t => Object.fromEntries((await orders(t)).map(o => [o.id, o.state]))
const says = r => (typeof r.body?.error === 'string' && r.body.error.trim() ? null : 'A refusal should say why, as {"error": "…"}. Throw a Refusal, and that happens by itself.')
const refused = (reply, status, what) => {
  if (reply.status !== status) throw new Error(`${what} should be refused with ${status}, but the answer was ${reply.status}.`)
  const complaint = says(reply)
  if (complaint) throw new Error(complaint)
}
const points = async (t, guest) => (await t.http('GET', `/api/rewards/points/${guest}`)).body?.points

// ---- What orders and the kitchen both have. They share nothing, so each has its own. ----
const refusal = service => file(`${service}/Refusal.java ${service}/refusal.js`, `
/** Throw one of these to say no: new Refusal(HttpStatus.NOT_FOUND, "There's no ticket 7"). */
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
/** Throw one of these to say no: new Refusal(404, 'There’s no ticket 7'). */
class Refusal extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Turns each Refusal into an answer that the web page can read. */
function refusals(err, req, res, next) {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
}

module.exports = { Refusal, refusals }
`)
/** The end of every app.js: it starts everything, and then takes requests. */
const start = (port, steps) => `/** Starts everything this service needs, and then takes requests. */
async function start() {
${steps}  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? ${port}, () => done(server))
  })
}
if (require.main === module) start()

module.exports = { start }
`

const rewards = [
  either({ name: 'rewards/Rewards.java', code: `/** What this service wants to know about an order. The event may say more. */
record Placed(long id, String guest, Integer total) {}

/** One row for each order, so that none is counted twice. */
@Entity
@Table(name = "points")
class Points {
  @Id
  private Long orderId;
  private String guest;
  private int points;

  protected Points() {}

  Points(long orderId, String guest, int points) {
    this.orderId = orderId;
    this.guest = guest;
    this.points = points;
  }

  int points() {
    return points;
  }
}

interface PointsBook extends JpaRepository<Points, Long> {
  List<Points> findByGuest(String guest);
}

/** Whoever orders something gets a point for each full euro. Nobody has to call this service. */
@RestController
class Rewards {
  private final PointsBook book;

  Rewards(PointsBook book) {
    this.book = book;
  }

  @KafkaListener(topics = "placed", groupId = "rewards")
  void hear(Placed order) {
    if (order.guest() == null || order.total() == null) throw new IllegalStateException("An event in \`placed\` should say who ordered (guest) and what it cost in cents (total). Otherwise, rewards has to ask somebody.");
    book.save(new Points(order.id(), order.guest(), order.total() / 100));
  }

  @GetMapping("/points/{guest}")
  Map<String, Integer> of(@PathVariable String guest) {
    return Map.of("points", book.findByGuest(guest).stream().mapToInt(Points::points).sum());
  }
}
` }, { name: 'rewards/app.js', code: `const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { Pool } = require('pg')
const { listen } = require('./events')

const db = new Pool({ connectionString: process.env.DATABASE_URL })

/** Whoever orders something gets a point for each full euro. Nobody has to call this service. */
async function hear({ id, guest, total }) {
  if (!guest || !Number.isInteger(total)) throw new Error('An event in \`placed\` should say who ordered (guest) and what it cost in cents (total). Otherwise, rewards has to ask somebody.')
  await db.query('INSERT INTO points VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, guest, Math.floor(total / 100)])
}

const app = express()
app.get('/points/:guest', async (req, res) => {
  const { rows: [{ points }] } = await db.query('SELECT coalesce(sum(points), 0)::int AS points FROM points WHERE guest = $1', [req.params.guest])
  res.json({ points })
})

${start(8084, `  await db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  await listen('rewards', 'placed', hear)
`)}` }),
  either(undefined, { name: 'rewards/schema.sql', code: `-- One row for each order, so that none is counted twice.
CREATE TABLE IF NOT EXISTS points (
  order_id int PRIMARY KEY,
  guest text NOT NULL,
  points int NOT NULL
);
` }),
  ...kafkaFiles('rewards'),
]

export default {
  services: ['door', 'menu', 'orders', 'kitchen'],
  ports: { door: 8080, menu: 8081, orders: 8082, kitchen: 8083, rewards: 8084 }, // at home
  database: true, // Each service has its own. Java makes its tables from the entities.
  page,
  intro: 'People on the train are hungry. They order while they’re still on their way, and pick it up at the next station. So far, one program did all of that, and when the kitchen’s printer jammed, nobody could even look at the menu. Now there are four services. `door` and `menu` are done. You write the two in the middle: `orders` takes the orders, and `kitchen` cooks them. They never call each other.',
  steps: [
    'First, `find(id)` of the `MenuClient` in `orders`. It asks the menu for `GET /dishes/{id}` and gives back the dish, with `name` and `price`. If the menu says 404, it’s «an empty `Optional`¦`null`». If anything else goes wrong, or if it takes longer than a second, throw a `Refusal` with 503.',
    'Then `place` of the `OrderDesk`. It looks for the dish, and refuses with 404 if there’s none. It writes down the order with the name of the dish and the `total` in cents, and gives it back. `latest` gives back the last 20, the newest first.',
    'After that, it tells everybody: an event in `placed`, with the `id` of the order as key. Put in who has ordered, what, how many, and for how much, with the same names as in the table.',
    'The `Kitchen` listens to `placed`, as the group `kitchen`, and writes a ticket with the `id` of the order. The same event can come twice. There’s still only one ticket.',
    '`open` gives back the tickets that aren’t done, the oldest first. `ready(id)` marks one as done, and tells everybody in `ready`: `{ id }`, again with the `id` as key. If there’s no such ticket, that’s a 404. If it was done already, nothing happens.',
    'Back to `orders`: the `OrderDesk` listens to `ready`, as the group `orders`, and changes the `state` of that order to `ready`.',
    'Then play with the switches above the web page. Order with the kitchen off, and switch it on again. Look at the orders with the menu off.',
  ],
  given: [
    either({ name: 'door/Door.java', code: `/** The only way in. /api/menu/dishes goes to the menu as /dishes, and so on. */
@RestController
class Door {
  private final Map<String, String> addresses;
  private final RestClient http;

  Door(@Value("\${menu.url}") String menu, @Value("\${orders.url}") String orders, @Value("\${kitchen.url}") String kitchen, @Value("\${rewards.url}") String rewards) {
    addresses = Map.of("menu", menu, "orders", orders, "kitchen", kitchen, "rewards", rewards);
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofSeconds(3));
    http = RestClient.builder().requestFactory(limits).build();
  }

  @RequestMapping("/api/{service}/{*path}")
  ResponseEntity<String> pass(@PathVariable String service, @PathVariable String path, HttpServletRequest sent, @RequestBody(required = false) String body) {
    String address = addresses.get(service);
    if (address == null) return no(HttpStatus.NOT_FOUND, "There is nothing here");
    var call = http.method(HttpMethod.valueOf(sent.getMethod())).uri(address + path);
    if (body != null) call = call.contentType(MediaType.APPLICATION_JSON).body(body);
    try {
      return call.exchange((request, answer) -> ResponseEntity.status(answer.getStatusCode()).contentType(MediaType.APPLICATION_JSON).body(answer.bodyTo(String.class)));
    } catch (ResourceAccessException e) {
      return no(HttpStatus.SERVICE_UNAVAILABLE, "The service “" + service + "” doesn't answer. Try again in a moment.");
    }
  }

  private ResponseEntity<String> no(HttpStatus status, String why) {
    return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body("{\\"error\\": \\"" + why + "\\"}");
  }
}
` }, { name: 'door/app.js', code: `const express = require('express')
const path = require('node:path')

const app = express()
app.use(express.static(path.join(__dirname, 'public')))
app.use(express.text({ type: 'application/json' }))

/** The only way in. /api/menu/dishes goes to the menu as /dishes, and so on. */
const addresses = {
  menu: process.env.MENU_URL ?? 'http://localhost:8081',
  orders: process.env.ORDERS_URL ?? 'http://localhost:8082',
  kitchen: process.env.KITCHEN_URL ?? 'http://localhost:8083',
  rewards: process.env.REWARDS_URL ?? 'http://localhost:8084',
}

app.all('/api/:service/*path', async (req, res) => {
  const { service, path } = req.params
  const address = addresses[service]
  if (!address) return res.status(404).json({ error: 'There is nothing here' })
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req.body
  try {
    const answer = await fetch(\`\${address}/\${path.map(encodeURIComponent).join('/')}\`, { method: req.method, headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(3000) })
    res.status(answer.status).type('json').send(await answer.text())
  } catch {
    res.status(503).json({ error: \`The service “\${service}” doesn’t answer. Try again in a moment.\` })
  }
})

${start(8080, '')}` }),
    settingsFile('door', { menu: 8081, orders: 8082, kitchen: 8083, rewards: 8084 }),
    either({ name: 'menu/Menu.java', code: `/** The price is in cents. */
record Dish(long id, String name, int price) {}

record NewPrice(int price) {}

/** Knows what there is to eat, and what it costs today. */
@RestController
class Menu {
  private final Map<Long, Dish> dishes = new TreeMap<>();

  Menu() {
    for (Dish dish : List.of(new Dish(1, "Soup", 450), new Dish(2, "Pie", 320), new Dish(3, "Salad", 540), new Dish(4, "Fish & chips", 990), new Dish(5, "Apple cake", 280))) {
      dishes.put(dish.id(), dish);
    }
  }

  @GetMapping("/dishes")
  List<Dish> all() {
    return List.copyOf(dishes.values());
  }

  @GetMapping("/dishes/{id}")
  ResponseEntity<Dish> one(@PathVariable long id) {
    return ResponseEntity.of(Optional.ofNullable(dishes.get(id)));
  }

  @PutMapping("/dishes/{id}")
  ResponseEntity<Dish> change(@PathVariable long id, @RequestBody NewPrice sent) {
    return ResponseEntity.of(Optional.ofNullable(dishes.computeIfPresent(id, (key, dish) -> new Dish(id, dish.name(), sent.price()))));
  }
}
` }, { name: 'menu/app.js', code: `const express = require('express')

/** Knows what there is to eat, and what it costs today. The price is in cents. */
const dishes = new Map([
  { id: 1, name: 'Soup', price: 450 },
  { id: 2, name: 'Pie', price: 320 },
  { id: 3, name: 'Salad', price: 540 },
  { id: 4, name: 'Fish & chips', price: 990 },
  { id: 5, name: 'Apple cake', price: 280 },
].map(dish => [String(dish.id), dish]))

const app = express()
app.use(express.json())
app.get('/dishes', (req, res) => res.json([...dishes.values()]))

app.get('/dishes/:id', (req, res) => {
  const dish = dishes.get(req.params.id)
  if (!dish) return res.status(404).json({ error: 'That isn’t on the menu' })
  res.json(dish)
})
app.put('/dishes/:id', (req, res) => {
  const dish = dishes.get(req.params.id)
  if (!dish) return res.status(404).json({ error: 'That isn’t on the menu' })
  dish.price = req.body.price
  res.json(dish)
})

${start(8081, '')}` }),
    either({ name: 'orders/Order.java', code: `/** What somebody has agreed to. The menu can change, but this doesn't. That's a word of SQL, so the table is called orders. */
@Entity
@Table(name = "orders")
class Order {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  private String dish;
  private int count;
  private int total;
  private String state = "placed";

  protected Order() {}

  /** \`dish\` is its name, and \`total\` is in cents. */
  Order(String guest, String dish, int count, int total) {
    this.guest = guest;
    this.dish = dish;
    this.count = count;
    this.total = total;
  }

  void ready() {
    this.state = "ready";
  }

  public Long getId() { return id; }
  public String getGuest() { return guest; }
  public String getDish() { return dish; }
  public int getCount() { return count; }
  public int getTotal() { return total; }
  public String getState() { return state; }
}

interface Orders extends JpaRepository<Order, Long> {
  List<Order> findTop20ByOrderByIdDesc();
}
` }, { name: 'orders/schema.sql', code: `-- What somebody has agreed to. The menu can change, but this doesn’t.
CREATE TABLE IF NOT EXISTS orders (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  guest text NOT NULL,
  dish text NOT NULL, -- its name
  count int NOT NULL,
  total int NOT NULL, -- in cents
  state text NOT NULL DEFAULT 'placed' CHECK (state IN ('placed', 'ready'))
);
` }),
    either({ name: 'orders/OrderController.java', code: `/** \`dish\` is its number on the menu. */
record NewOrder(String guest, long dish, int count) {}

/** Turns requests into calls to the desk. */
@RestController
class OrderController {
  private final OrderDesk desk;

  OrderController(OrderDesk desk) {
    this.desk = desk;
  }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  Order place(@RequestBody NewOrder sent) {
    if (sent.guest() == null || sent.guest().isBlank()) throw new Refusal(HttpStatus.BAD_REQUEST, "Who is it for?");
    if (sent.count() < 1 || sent.count() > 9) throw new Refusal(HttpStatus.BAD_REQUEST, "You can order between 1 and 9");
    return desk.place(sent.guest().strip(), sent.dish(), sent.count());
  }

  @GetMapping("/orders")
  List<Order> latest() {
    return desk.latest();
  }
}
` }, { name: 'orders/app.js', code: `const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { Pool } = require('pg')
const { MenuClient } = require('./menu-client')
const { OrderDesk } = require('./order-desk')
const { Refusal, refusals } = require('./refusal')

const db = new Pool({ connectionString: process.env.DATABASE_URL })
const desk = new OrderDesk(db, new MenuClient(process.env.MENU_URL ?? 'http://localhost:8081'))

/** Turns requests into calls to the desk. */
const app = express()
app.use(express.json())
app.post('/orders', async (req, res) => {
  const { guest, dish, count } = req.body // \`dish\` is its number on the menu
  if (typeof guest !== 'string' || !guest.trim()) throw new Refusal(400, 'Who is it for?')
  if (!Number.isInteger(count) || count < 1 || count > 9) throw new Refusal(400, 'You can order between 1 and 9')
  res.status(201).json(await desk.place(guest.trim(), dish, count))
})
app.get('/orders', async (req, res) => res.json(await desk.latest()))
app.use(refusals)

${start(8082, `  await db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  await desk.start()
`)}` }),
    refusal('orders'),
    ...kafkaFiles('orders', { menu: 8081 }),
    either({ name: 'kitchen/Ticket.java', code: `/** One order, as the cooks need it. It has the same number as the order. */
@Entity
@Table(name = "tickets")
class Ticket {
  @Id
  private Long id;
  private String guest;
  private String dish;
  private int count;
  private boolean done = false;

  protected Ticket() {}

  Ticket(long id, String guest, String dish, int count) {
    this.id = id;
    this.guest = guest;
    this.dish = dish;
    this.count = count;
  }

  void finish() {
    this.done = true;
  }

  public Long getId() { return id; }
  public String getGuest() { return guest; }
  public String getDish() { return dish; }
  public int getCount() { return count; }
  public boolean isDone() { return done; }
}

interface Tickets extends JpaRepository<Ticket, Long> {
  List<Ticket> findByDoneFalseOrderById();
}
` }, { name: 'kitchen/schema.sql', code: `-- One order, as the cooks need it. It has the same number as the order.
CREATE TABLE IF NOT EXISTS tickets (
  id int PRIMARY KEY,
  guest text NOT NULL,
  dish text NOT NULL,
  count int NOT NULL,
  done boolean NOT NULL DEFAULT false
);
` }),
    either({ name: 'kitchen/KitchenController.java', code: `/** Turns requests into calls to the kitchen. */
@RestController
class KitchenController {
  private final Kitchen kitchen;

  KitchenController(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @GetMapping("/tickets")
  List<Ticket> open() {
    return kitchen.open();
  }

  @PostMapping("/tickets/{id}/ready")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void ready(@PathVariable long id) {
    kitchen.ready(id);
  }
}
` }, { name: 'kitchen/app.js', code: `const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { Pool } = require('pg')
const { Kitchen } = require('./kitchen')
const { refusals } = require('./refusal')

const db = new Pool({ connectionString: process.env.DATABASE_URL })
const kitchen = new Kitchen(db)

/** Turns requests into calls to the kitchen. */
const app = express()
app.get('/tickets', async (req, res) => res.json(await kitchen.open()))
app.post('/tickets/:id/ready', async (req, res) => {
  await kitchen.ready(Number(req.params.id))
  res.sendStatus(204)
})
app.use(refusals)

${start(8083, `  await db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  await kitchen.start()
`)}` }),
    refusal('kitchen'),
    ...kafkaFiles('kitchen'),
  ],
  adds: either({
    'orders/MenuClient.java': `/** What an order has to know about a dish. The price is in cents. */
record Dish(String name, int price) {}

/** Asks the menu. Nobody else in here has to know that it's another service. */
@Component
class MenuClient {
  private final RestClient menu;

  MenuClient(@Value("\${menu.url}") String url) {
    this.menu = RestClient.create(url);
  }

  /** Empty if it isn't on the menu. */
  Optional<Dish> find(long id) {
    return Optional.empty();
  }
}
`,
    'orders/OrderDesk.java': `/** Takes orders, and knows how far each of them is. */
@Service
class OrderDesk {
  private final MenuClient menu;
  private final Orders orders;
  private final KafkaTemplate<String, Object> kafka;

  OrderDesk(MenuClient menu, Orders orders, KafkaTemplate<String, Object> kafka) {
    this.menu = menu;
    this.orders = orders;
    this.kafka = kafka;
  }

  Order place(String guest, long dish, int count) {
    throw new Refusal(HttpStatus.NOT_IMPLEMENTED, "Nobody takes orders yet");
  }

  List<Order> latest() {
    return List.of();
  }

  // Listen to \`ready\`.
}
`,
    'kitchen/Kitchen.java': `/** Writes a ticket for each order, and says when it's ready. */
@Service
class Kitchen {
  private final Tickets tickets;
  private final KafkaTemplate<String, Object> kafka;

  Kitchen(Tickets tickets, KafkaTemplate<String, Object> kafka) {
    this.tickets = tickets;
    this.kafka = kafka;
  }

  // Listen to \`placed\`.

  List<Ticket> open() {
    return List.of();
  }

  void ready(long id) {
  }
}
`,
  }, {
    'orders/menu-client.js': `const { Refusal } = require('./refusal')

/** Asks the menu. Nobody else in here has to know that it’s another service. */
class MenuClient {
  #url

  constructor(url) {
    this.#url = url
  }

  /** Gives back { name, price }, or null if it isn’t on the menu. */
  async find(id) {
    return null
  }
}

module.exports = { MenuClient }
`,
    'orders/order-desk.js': `const { publish, listen } = require('./events')
const { Refusal } = require('./refusal')

/** Takes orders, and knows how far each of them is. */
class OrderDesk {
  #db
  #menu

  constructor(db, menu) {
    this.#db = db
    this.#menu = menu
  }

  async start() {
    // Listen to \`ready\`.
  }

  async place(guest, dish, count) {
    throw new Refusal(501, 'Nobody takes orders yet')
  }

  async latest() {
    return []
  }
}

module.exports = { OrderDesk }
`,
    'kitchen/kitchen.js': `const { publish, listen } = require('./events')
const { Refusal } = require('./refusal')

/** Writes a ticket for each order, and says when it’s ready. */
class Kitchen {
  #db

  constructor(db) {
    this.#db = db
  }

  async start() {
    // Listen to \`placed\`.
  }

  async open() {
    return []
  }

  async ready(id) {
  }
}

module.exports = { Kitchen }
`,
  }),
  solution: either({
    'orders/MenuClient.java': `/** What an order has to know about a dish. The price is in cents. */
record Dish(String name, int price) {}

/** Asks the menu. Nobody else in here has to know that it's another service. */
@Component
class MenuClient {
  private static final Duration PATIENCE = Duration.ofSeconds(1);

  private final RestClient menu;

  MenuClient(@Value("\${menu.url}") String url) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(PATIENCE);
    this.menu = RestClient.builder().baseUrl(url).requestFactory(limits).build();
  }

  /** Empty if it isn't on the menu. */
  Optional<Dish> find(long id) {
    try {
      return Optional.ofNullable(menu.get().uri("/dishes/{id}", id).retrieve().body(Dish.class));
    } catch (HttpClientErrorException.NotFound e) {
      return Optional.empty();
    } catch (RestClientException e) {
      throw new Refusal(HttpStatus.SERVICE_UNAVAILABLE, "We can't look at the menu right now. Please try again in a moment.");
    }
  }
}
`,
    'orders/OrderDesk.java': `/** What has happened, with everything that others may want to know about it. */
record Placed(long id, String guest, String dish, int count, int total) {}

record Ready(long id) {}

/** Takes orders, and knows how far each of them is. */
@Service
class OrderDesk {
  private final MenuClient menu;
  private final Orders orders;
  private final KafkaTemplate<String, Object> kafka;

  OrderDesk(MenuClient menu, Orders orders, KafkaTemplate<String, Object> kafka) {
    this.menu = menu;
    this.orders = orders;
    this.kafka = kafka;
  }

  Order place(String guest, long dish, int count) {
    Dish found = menu.find(dish).orElseThrow(() -> new Refusal(HttpStatus.NOT_FOUND, "That isn't on the menu"));
    int total = found.price() * count;
    Order order = orders.save(new Order(guest, found.name(), count, total));
    kafka.send("placed", String.valueOf(order.getId()), new Placed(order.getId(), guest, found.name(), count, total));
    return order;
  }

  List<Order> latest() {
    return orders.findTop20ByOrderByIdDesc();
  }

  @KafkaListener(topics = "ready", groupId = "orders")
  void hear(Ready meal) {
    orders.findById(meal.id()).ifPresent(order -> {
      order.ready();
      orders.save(order);
    });
  }
}
`,
    'kitchen/Kitchen.java': `/** What the kitchen wants to know about an order. */
record Placed(long id, String guest, String dish, int count) {}

record Ready(long id) {}

/** Writes a ticket for each order, and says when it's ready. */
@Service
class Kitchen {
  private final Tickets tickets;
  private final KafkaTemplate<String, Object> kafka;

  Kitchen(Tickets tickets, KafkaTemplate<String, Object> kafka) {
    this.tickets = tickets;
    this.kafka = kafka;
  }

  @KafkaListener(topics = "placed", groupId = "kitchen")
  void hear(Placed order) {
    if (tickets.existsById(order.id())) return; // It came twice.
    tickets.save(new Ticket(order.id(), order.guest(), order.dish(), order.count()));
  }

  List<Ticket> open() {
    return tickets.findByDoneFalseOrderById();
  }

  void ready(long id) {
    Ticket ticket = tickets.findById(id).orElseThrow(() -> new Refusal(HttpStatus.NOT_FOUND, "There's no ticket " + id));
    if (ticket.isDone()) return;
    ticket.finish();
    tickets.save(ticket);
    kafka.send("ready", String.valueOf(id), new Ready(id));
  }
}
`,
  }, {
    'orders/menu-client.js': `const { Refusal } = require('./refusal')

const PATIENCE = 1000 // milliseconds

/** Asks the menu. Nobody else in here has to know that it’s another service. */
class MenuClient {
  #url

  constructor(url) {
    this.#url = url
  }

  /** Gives back { name, price }, or null if it isn’t on the menu. */
  async find(id) {
    let answer
    try {
      answer = await fetch(\`\${this.#url}/dishes/\${encodeURIComponent(id)}\`, { signal: AbortSignal.timeout(PATIENCE) })
    } catch {
      throw away()
    }
    if (answer.status === 404) return null
    if (!answer.ok) throw away()
    return answer.json()
  }
}

const away = () => new Refusal(503, 'We can’t look at the menu right now. Please try again in a moment.')

module.exports = { MenuClient }
`,
    'orders/order-desk.js': `const { publish, listen } = require('./events')
const { Refusal } = require('./refusal')

/** Takes orders, and knows how far each of them is. */
class OrderDesk {
  #db
  #menu

  constructor(db, menu) {
    this.#db = db
    this.#menu = menu
  }

  async start() {
    await listen('orders', 'ready', meal => this.hear(meal))
  }

  async place(guest, dish, count) {
    const found = await this.#menu.find(dish)
    if (!found) throw new Refusal(404, 'That isn’t on the menu')
    const { rows: [order] } = await this.#db.query(
      'INSERT INTO orders (guest, dish, count, total) VALUES ($1, $2, $3, $4) RETURNING *',
      [guest, found.name, count, found.price * count],
    )
    const { id, total } = order
    // What has happened, with everything that others may want to know about it.
    await publish('placed', id, { id, guest, dish: found.name, count, total })
    return order
  }

  async latest() {
    const { rows } = await this.#db.query('SELECT * FROM orders ORDER BY id DESC LIMIT 20')
    return rows
  }

  async hear({ id }) {
    await this.#db.query("UPDATE orders SET state = 'ready' WHERE id = $1", [id])
  }
}

module.exports = { OrderDesk }
`,
    'kitchen/kitchen.js': `const { publish, listen } = require('./events')
const { Refusal } = require('./refusal')

/** Writes a ticket for each order, and says when it’s ready. */
class Kitchen {
  #db

  constructor(db) {
    this.#db = db
  }

  async start() {
    await listen('kitchen', 'placed', order => this.hear(order))
  }

  /** If it comes twice, there’s a ticket with this number already. */
  async hear({ id, guest, dish, count }) {
    await this.#db.query('INSERT INTO tickets (id, guest, dish, count) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [id, guest, dish, count])
  }

  async open() {
    const { rows } = await this.#db.query('SELECT * FROM tickets WHERE NOT done ORDER BY id')
    return rows
  }

  async ready(id) {
    const { rows: [ticket] } = await this.#db.query('SELECT done FROM tickets WHERE id = $1', [id])
    if (!ticket) throw new Refusal(404, \`There’s no ticket \${id}\`)
    if (ticket.done) return
    await this.#db.query('UPDATE tickets SET done = true WHERE id = $1', [id])
    await publish('ready', id, { id })
  }
}

module.exports = { Kitchen }
`,
  }),
  hints: [
    'Go along with one order: `MenuClient` first, then `place`, then `hear` in the kitchen. After each step, order something on the web page, and look at who asks whom on the right.',
    'A listener is a method «with `@KafkaListener(topics = "placed", groupId = "kitchen")` above it. Its parameter is a record with the fields you want to know. Leave out the others.¦that you hand to `listen` in `start()`: `listen(\'kitchen\', \'placed\', order => this.hear(order))`. It gets the event as an object.»',
    'If the menu is off, `place` never gets to the point where it writes anything down. If the kitchen is off, `place` doesn’t even notice: the event waits in Kafka until the kitchen is back.',
  ],
  checks: [
    ...works(
      check('An order is taken, with today’s price', async t => {
        const made = await buy(t)
        t.assert.equal({ guest: made.guest, dish: made.dish, count: made.count, total: made.total, state: made.state }, { guest: 'Ann', dish: 'Soup', count: 2, total: 900, state: 'placed' }, 'the order in the answer')
        if (!Number.isInteger(made.id)) throw new Error('The answer to an order should have its number, as `id`.')
      }),
      check('The newest order comes first', async t => {
        await buy(t)
        await buy(t, { guest: 'Ben', dish: 5, count: 1 })
        t.assert.equal((await orders(t)).map(o => [o.guest, o.dish, o.total]), [['Ben', 'Apple cake', 280], ['Ann', 'Soup', 900]], 'the list of orders, as guest, dish and total,')
      }),
      check('The kitchen hears of it', async t => {
        const { id } = await buy(t)
        const other = await buy(t, { guest: 'Ben', dish: 4, count: 1 })
        await t.settle()
        t.assert.equal(await tickets(t), [{ id, guest: 'Ann', dish: 'Soup', count: 2 }, { id: other.id, guest: 'Ben', dish: 'Fish & chips', count: 1 }], 'the tickets in the kitchen')
      }),
      check('When it’s ready, everybody knows', async t => {
        const { id } = await buy(t)
        const other = await buy(t, { guest: 'Ben' })
        await t.settle()
        await cooked(t, id)
        await t.settle()
        t.assert.equal((await tickets(t)).map(x => x.guest), ['Ben'], 'whose tickets are still in the kitchen')
        t.assert.equal(await states(t), { [id]: 'ready', [other.id]: 'placed' }, 'how far the orders are')
      }),
      check('What isn’t on the menu can’t be ordered', async t => {
        refused(await order(t, { dish: 77 }), 404, 'A dish that the menu doesn’t have')
        await t.settle()
        t.assert.equal([(await orders(t)).length, (await tickets(t)).length], [0, 0], 'how many orders and tickets there are after that')
      }),
    ),
    ...careful(
      check('Without the menu, nobody orders, but everybody can look', async t => {
        await buy(t)
        await t.stop('menu')
        refused(await order(t), 503, 'An order while the menu is off')
        t.assert.equal((await orders(t)).map(o => [o.dish, o.total]), [['Soup', 900]], 'the orders from before, with the menu off,')
        await t.start('menu')
        await buy(t)
      }),
      check('Nobody waits long for a slow menu', async t => {
        t.slow('menu', 20_000)
        const reply = await t.at('orders').http('POST', '/orders', { body: wish() })
        if (reply.ms > 1500) throw new Error(`The menu needed 20 seconds, and the guest waited for ${Math.round(reply.ms / 100) / 10} seconds. Give up after one.`)
        refused(reply, 503, 'An order while the menu is that slow')
      }),
      check('“I don’t know” isn’t “no”', async t => {
        await t.service('menu', { 'GET /dishes/:id': { status: 500, body: { error: 'The disk is full' } } })
        refused(await order(t), 503, 'An order while the menu only answers with 500')
      }),
      check('The bill stays as it was', async t => {
        await buy(t)
        await t.http('PUT', '/api/menu/dishes/1', { body: { price: 600 } })
        t.assert.equal((await orders(t))[0]?.total, 900, 'the total of an old order, after the soup got dearer,')
        t.assert.equal((await buy(t)).total, 1200, 'the total of a new one')
      }),
      check('With the kitchen off, orders wait', async t => {
        await t.stop('kitchen')
        const { id } = await buy(t)
        await buy(t, { guest: 'Ben' })
        await t.start('kitchen')
        await t.settle()
        t.assert.equal((await tickets(t)).map(x => x.guest), ['Ann', 'Ben'], 'the tickets, when the kitchen is back,')
        await t.stop('orders')
        await cooked(t, id)
        await t.start('orders')
        await t.settle()
        t.assert.equal((await states(t))[id], 'ready', 'the state of an order that was ready while `orders` was off')
      }),
      check('The same event twice, but only one ticket', async t => {
        const { id } = await buy(t)
        await t.settle()
        const upset = await t.again('kitchen', 'placed')
        if (upset) throw new Error(`The kitchen got the same event twice, and broke on it: ${upset}`)
        t.assert.equal((await tickets(t)).length, 1, 'how many tickets there are after the same event came twice')
        await cooked(t, id)
        await t.again('kitchen', 'placed')
        t.assert.equal((await tickets(t)).length, 0, 'how many tickets there are, if the event comes again after the meal is done,')
      }),
      check('Ready is ready', async t => {
        const { id } = await buy(t)
        await t.settle()
        await cooked(t, id)
        const { status } = await cooked(t, id)
        if (status >= 400) throw new Error(`Somebody pressed “Ready” twice, and the second time, the answer was ${status}. It’s ready, so there’s nothing to complain about.`)
        t.assert.equal((await t.events('ready')).map(e => e.value?.id), [id], 'what’s in `ready` after somebody pressed the button twice')
        refused(await cooked(t, 99), 404, 'A ticket that doesn’t exist')
      }),
    ),
    ...survives(
      check('A point for each euro', async t => {
        await buy(t)
        await buy(t, { dish: 2, count: 1 })
        await buy(t, { guest: 'Ben', dish: 4, count: 1 })
        await t.settle()
        t.assert.equal([await points(t, 'Ann'), await points(t, 'Ben'), await points(t, 'Zoe')], [12, 9, 0], 'the points of Ann, Ben and Zoe')
      }),
      check('It’s never in the way', async t => {
        await t.stop('rewards')
        await buy(t)
        await t.start('rewards')
        await t.settle()
        t.assert.equal(await points(t, 'Ann'), 9, 'Ann’s points for an order while `rewards` was off')
      }),
      check('It doesn’t have to ask anybody', async t => {
        await buy(t)
        await t.stop('orders', 'menu', 'kitchen')
        await t.settle()
        t.assert.equal(await points(t, 'Ann'), 9, 'Ann’s points, if all the others are off when the event arrives,')
      }),
      check('The same event twice, but only once the points', async t => {
        await buy(t)
        await t.settle()
        await t.again('rewards', 'placed')
        t.assert.equal(await points(t, 'Ann'), 9, 'Ann’s points after the same event came twice')
      }),
    ),
    ...tidy(
      ['Only the client knows the menu', (all, own) => Object.entries(own).filter(([f]) => !/menu-?client/i.test(f)).every(([, text]) => !/RestClient|\bfetch\(|\/dishes/.test(text)), 'Asking the menu belongs in the `MenuClient`, and nowhere else. If the menu gets another address or another answer, there’s one file to change.'],
      ['The time limit has a name', (all, own) => !/(?:ofSeconds|ofMillis|timeout|setReadTimeout)\(\s*\d+/.test((own[Object.keys(own).find(f => /menu-?client/i.test(f))] ?? '').replace(/^.*(?:static final|\bconst\b)\s+(?:\w+\s+)?[A-Z][A-Z_]*\s*=.*$/gm, '')), 'There’s a bare number where you say how long you’ll wait. Give it a name, such as `PATIENCE`. Then everybody sees what it means, and finds it.'],
    ),
    ...neat(
      check('Nobody calls the kitchen', async t => {
        await buy(t)
        await t.settle()
        const calls = [...t.calls('kitchen'), ...t.calls('orders')].filter(c => c.from === 'orders' || c.from === 'kitchen')
        if (calls.length) throw new Error(`${calls[0].from} asked another service for ${calls[0].method} ${calls[0].path}. These two only tell each other what has happened, with events. Otherwise, one can’t work without the other.`)
        t.assert.equal((await t.events('placed')).length, 1, 'how many events are in `placed` after one order')
      }),
      check('The event has the number of the order as key', async t => {
        const { id } = await buy(t)
        t.assert.equal((await t.events('placed')).map(e => e.key), [String(id)], 'the key of the event in `placed`. With it, everything about one order stays in the right order. The key')
      }),
    ),
  ],
  rule: {
    name: 'Points for hungry people',
    story: 'It’s going well, and somebody has an idea: whoever orders often should get points, one for each full euro. That’s a new service, `rewards`. Another team has written it, and you’ve never talked to them. They don’t want to be called, and they don’t want to call anybody. They just listen to `placed`. Is everything in there that they need?',
    files: rewards,
  },
  home: [
    file('orders/OrdersTest.java orders/orders.test.js', `
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.kafka.test.context.EmbeddedKafka;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The whole service, with a real Kafka in memory, and a menu that does what it's told. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EmbeddedKafka(topics = {"placed", "ready"}, bootstrapServersProperty = "spring.kafka.bootstrap-servers")
class OrdersTest {
  record Taken(long id, String guest, String dish, int count, int total, String state) {}

  record Done(long id) {}

  static final BlockingQueue<ConsumerRecord<String, String>> said = new LinkedBlockingQueue<>();
  static int status = 200;

  @TestConfiguration
  static class Ear {
    @KafkaListener(topics = "placed", groupId = "test")
    void hear(ConsumerRecord<String, String> event) {
      said.add(event);
    }
  }

  @DynamicPropertySource
  static void aMenuOfOurOwn(DynamicPropertyRegistry settings) throws IOException {
    HttpServer menu = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
    menu.createContext("/dishes/1", request -> {
      byte[] soup = "{\\"id\\": 1, \\"name\\": \\"Soup\\", \\"price\\": 450}".getBytes();
      request.getResponseHeaders().add("Content-Type", "application/json");
      request.sendResponseHeaders(status, soup.length);
      request.getResponseBody().write(soup);
      request.close();
    });
    menu.start();
    settings.add("menu.url", () -> "http://localhost:" + menu.getAddress().getPort());
  }

  @Autowired
  private KafkaTemplate<String, Object> kafka;
  private RestClient http;

  @BeforeEach
  void start(@LocalServerPort int port) {
    http = RestClient.create("http://localhost:" + port);
    status = 200;
    said.clear();
  }

  private Taken order(long dish) {
    return http.post().uri("/orders").contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("guest", "Ann", "dish", dish, "count", 2)).retrieve().body(Taken.class);
  }

  private List<Taken> orders() {
    return http.get().uri("/orders").retrieve().body(new ParameterizedTypeReference<List<Taken>>() {});
  }

  @Test
  void anOrderHasTodaysPriceAndEverybodyHearsOfIt() throws InterruptedException {
    Taken order = order(1);
    assertEquals(900, order.total());
    var event = said.poll(20, TimeUnit.SECONDS);
    assertNotNull(event);
    assertEquals(String.valueOf(order.id()), event.key());
    assertTrue(event.value().contains("Soup"));
  }

  @Test
  void withoutTheMenuNobodyOrdersButEverybodyCanLook() {
    Taken before = order(1);
    status = 500;
    assertThrows(HttpServerErrorException.ServiceUnavailable.class, () -> order(1));
    assertEquals(before, orders().getFirst());
  }

  @Test
  void whatIsNotOnTheMenuCannotBeOrdered() {
    assertThrows(HttpClientErrorException.NotFound.class, () -> order(2));
  }

  @Test
  void itIsReadyWhenTheKitchenSaysSo() throws InterruptedException {
    long id = order(1).id();
    kafka.send("ready", String.valueOf(id), new Done(id));
    for (int i = 0; i < 100 && !orders().getFirst().state().equals("ready"); i++) Thread.sleep(200);
    assertEquals("ready", orders().getFirst().state());
  }
}
`, `
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const http = require('node:http')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

// There’s no Kafka here. This remembers what was said, and can tell the listeners something.
const said = []
const tell = {}
require.cache[require.resolve('./events')] = {
  loaded: true,
  exports: {
    publish: async (topic, key, value) => { said.push({ topic, key: String(key), value }) },
    listen: async (group, topic, work) => { tell[topic] = work },
  },
}
const { MenuClient } = require('./menu-client')
const { OrderDesk } = require('./order-desk')

/** A menu that does what it’s told. */
let answer = { status: 200, wait: 0 }
const menu = http.createServer((req, res) => {
  const { status, wait } = req.url === '/dishes/1' ? answer : { status: 404, wait: 0 }
  setTimeout(() => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ id: 1, name: 'Soup', price: 450 }))
  }, wait)
})
let desk
before(async () => {
  await new Promise(ready => menu.listen(0, ready))
  const db = new PGlite()
  await db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'))
  desk = new OrderDesk(db, new MenuClient(\`http://localhost:\${menu.address().port}\`))
  await desk.start()
})
after(() => {
  menu.close()
  menu.closeAllConnections()
})

test('an order has today’s price, and everybody hears of it', async () => {
  const order = await desk.place('Ann', 1, 2)
  assert.equal(order.total, 900)
  const { topic, key, value } = said.at(-1)
  assert.deepEqual([topic, key, value.id], ['placed', String(order.id), order.id])
})

test('without the menu, nobody orders, but everybody can look', async () => {
  answer = { status: 500, wait: 0 }
  await assert.rejects(desk.place('Ben', 1, 1), { status: 503 })
  assert.equal((await desk.latest())[0].guest, 'Ann')
})

test('nobody waits long for a slow menu', async () => {
  answer = { status: 200, wait: 5000 }
  const start = Date.now()
  await assert.rejects(desk.place('Ben', 1, 1), { status: 503 })
  assert.ok(Date.now() - start < 2000)
  answer = { status: 200, wait: 0 }
})

test('what isn’t on the menu can’t be ordered', async () => {
  await assert.rejects(desk.place('Ben', 77, 1), { status: 404 })
})

test('it’s ready when the kitchen says so', async () => {
  const { id } = await desk.place('Zoe', 1, 1)
  await tell.ready({ id }, String(id))
  assert.equal((await desk.latest())[0].state, 'ready')
})
`),
    file('kitchen/KitchenTest.java kitchen/kitchen.test.js', `
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.kafka.test.context.EmbeddedKafka;

/** The whole service, with a real Kafka in memory. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EmbeddedKafka(topics = {"placed", "ready"}, bootstrapServersProperty = "spring.kafka.bootstrap-servers")
class KitchenTest {
  record Slip(long id, String guest, String dish, int count) {}

  static final BlockingQueue<String> ready = new LinkedBlockingQueue<>();

  @TestConfiguration
  static class Ear {
    @KafkaListener(topics = "ready", groupId = "test")
    void hear(ConsumerRecord<String, String> event) {
      ready.add(event.key());
    }
  }

  @Autowired
  private KafkaTemplate<String, Object> kafka;
  private RestClient http;

  @BeforeEach
  void start(@LocalServerPort int port) {
    http = RestClient.create("http://localhost:" + port);
  }

  private void order(long id, String guest) {
    // The same key goes to the same partition. So what comes later is also heard later.
    kafka.send("placed", "1", new Slip(id, guest, "Soup", 2));
  }

  private List<String> guests() {
    return http.get().uri("/tickets").retrieve().body(new ParameterizedTypeReference<List<Slip>>() {}).stream().map(Slip::guest).toList();
  }

  private void waitFor(String... guests) throws InterruptedException {
    for (int i = 0; i < 100 && !guests().equals(List.of(guests)); i++) Thread.sleep(200);
    assertEquals(List.of(guests), guests());
  }

  @Test
  void oneTicketForEachOrderAndNoneTwice() throws InterruptedException {
    order(1, "Ann");
    order(1, "Ann");
    order(2, "Ben");
    waitFor("Ann", "Ben");

    http.post().uri("/tickets/1/ready").retrieve().toBodilessEntity();
    http.post().uri("/tickets/1/ready").retrieve().toBodilessEntity();
    http.post().uri("/tickets/2/ready").retrieve().toBodilessEntity();
    assertEquals("1", ready.poll(20, TimeUnit.SECONDS));
    assertEquals("2", ready.poll(20, TimeUnit.SECONDS));

    // The first order comes again, after it's done.
    order(1, "Ann");
    order(3, "Zoe");
    waitFor("Zoe");
  }

  @Test
  void anUnknownTicketIsNotReady() {
    assertThrows(HttpClientErrorException.NotFound.class, () -> http.post().uri("/tickets/99/ready").retrieve().toBodilessEntity());
  }
}
`, `
const { test, before } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

// There’s no Kafka here. This remembers what was said, and can tell the listeners something.
const said = []
const tell = {}
require.cache[require.resolve('./events')] = {
  loaded: true,
  exports: {
    publish: async (topic, key, value) => { said.push({ topic, key: String(key), value }) },
    listen: async (group, topic, work) => { tell[topic] = work },
  },
}
const { Kitchen } = require('./kitchen')

let kitchen
before(async () => {
  const db = new PGlite()
  await db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'))
  kitchen = new Kitchen(db)
  await kitchen.start()
})
const order = (id, guest) => tell.placed({ id, guest, dish: 'Soup', count: 2, total: 900 }, String(id))
const guests = async () => (await kitchen.open()).map(ticket => ticket.guest)

test('one ticket for each order, and none twice', async () => {
  await order(1, 'Ann')
  await order(1, 'Ann')
  await order(2, 'Ben')
  assert.deepEqual(await guests(), ['Ann', 'Ben'])
})

test('it says once that something is ready', async () => {
  await kitchen.ready(1)
  await kitchen.ready(1)
  assert.deepEqual(said, [{ topic: 'ready', key: '1', value: { id: 1 } }])
  assert.deepEqual(await guests(), ['Ben'])
})

test('an order that comes again after it’s done stays done', async () => {
  await order(1, 'Ann')
  assert.deepEqual(await guests(), ['Ben'])
})

test('an unknown ticket is not ready', async () => {
  await assert.rejects(kitchen.ready(99), { status: 404 })
})
`),
  ],
  // What's asked when it runs with Docker. A GET may need a moment, as events take one.
  live: [
    ['GET /api/menu/dishes', undefined, 200, 'Fish & chips'],
    ['GET /api/orders/orders', undefined, 200, '[]'],
    ['GET /api/kitchen/tickets', undefined, 200, '[]'],
    ['POST /api/orders/orders', { guest: 'Ann', dish: 1, count: 2 }, 201, '"total":900'],
    ['GET /api/kitchen/tickets', undefined, 200, '"guest":"Ann"'],
    ['stop kitchen'],
    ['GET /api/kitchen/tickets', undefined, 503, 'kitchen'],
    ['POST /api/orders/orders', { guest: 'Ben', dish: 4, count: 1 }, 201, '"state":"placed"'],
    ['start kitchen'],
    ['GET /api/kitchen/tickets', undefined, 200, '"guest":"Ben"'],
    ['POST /api/kitchen/tickets/1/ready', undefined, 204, ''],
    ['GET /api/orders/orders', undefined, 200, '"state":"ready"'],
    ['stop menu'],
    ['POST /api/orders/orders', { guest: 'Zoe', dish: 1, count: 1 }, 503, 'error'],
    ['GET /api/orders/orders', undefined, 200, '"guest":"Ben"'],
    ['GET /api/rewards/points/Ann', undefined, 200, '"points":9'],
  ],
  interview: [
    ['Why four services? One program would have been simpler.', 'Yes, it would, and I’d start with one. Here, there are reasons to cut: the kitchen has to go on when the page is being changed, and at noon, `orders` has ten times as much to do as the rest. The price is a network in between, four things to start, and data that’s not the same everywhere at every moment. If nobody can name a reason like that, I’d leave it in one piece.'],
    ['When does `orders` ask, and when does it only tell?', 'It asks if it can’t go on without the answer. Without a price, there’s no order. It tells if it doesn’t need anything back: the kitchen has to know, but the guest doesn’t have to wait for it. Each question means that both have to be there at the same moment. So I ask as little as I can.'],
    ['The menu is off for ten minutes, and nobody can order. Can you do something about that?', 'Yes. `orders` can keep a copy of the menu. The menu would tell everybody about each change, in an event of its own, and `orders` writes it down. Then it never has to ask. The price: for a second after a change, somebody may still order at the old price. For a café that’s fine.'],
    ['What happens if `orders` dies after it has saved the order, but before it has told anybody?', 'Then there’s an order that the kitchen never hears of. The database and Kafka aren’t one transaction. I’d use an outbox: the event goes into a table, in the same transaction as the order, and a worker sends it. It’s left out here to keep it small, but I’d put it in before real people order something.'],
    ['Why is the number of the order the key of the event?', 'Kafka only keeps things in order within a partition, and the key decides which one it is. So everything about order 17 arrives in the order in which it happened. Other orders can overtake it, and that doesn’t matter. With the guest as key, somebody with a thousand orders would fill one partition.'],
    ['Somebody wants to change what’s in `placed`. What do you tell them?', 'Adding a field is fine, as readers ignore what they don’t know. Renaming or removing one isn’t, because I don’t know who’s listening. That’s the point of events, and also their danger. So the event is a contract, like an API. For a big change, I’d send a second kind of event beside the old one until everybody has moved.'],
    ['How do you find out why Ann’s soup never arrived?', 'With the number of the order. Every service writes it into its logs, so I can follow it: taken by `orders`, told to Kafka, heard by the kitchen. I’d also look at how far behind each listener is. If the kitchen’s group is 500 events behind, it isn’t about Ann, it’s about everybody.'],
    ['Kitchen and orders both have a `Refusal` class and an `Order`-like table. Isn’t that the same thing twice?', 'It looks like it, but they change for different reasons. The ticket has what a cook needs, the order has what somebody pays. If I put both into one library, each change means that two teams have to release together, and I’d have one program again, only spread out. For something small like `Refusal`, a copy is cheaper than that.'],
  ],
  takeaway: 'Ask if you can’t go on without the answer. For everything else, say what has happened, and let the others listen. Then one of them can be away, and the rest goes on.',
}
