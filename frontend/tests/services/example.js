// Three small services that use everything the stand-ins have: calls with a time limit, events, and a database.
// services.test.js runs them in our world, and compare.mjs also with a real Kafka and a real network.
const ORDERS_JAVA = `record Dish(long id, String name, int price) {}
record Wish(long dish, int count) {}

@Entity @Table(name = "orders")
class Order {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  private String dish;
  private int price;

  protected Order() {}
  Order(String dish, int price) { this.dish = dish; this.price = price; }

  public Long getId() { return id; }
  public String getDish() { return dish; }
  public int getPrice() { return price; }
}

interface OrderRepository extends JpaRepository<Order, Long> {}

@Service
class Menu {
  private final RestClient http;

  Menu(@Value("\${menu.url}") String url) {
    var factory = new JdkClientHttpRequestFactory();
    factory.setReadTimeout(Duration.ofSeconds(1));
    http = RestClient.builder().baseUrl(url).requestFactory(factory).build();
  }

  Optional<Dish> dish(long id) {
    try {
      return Optional.of(http.get().uri("/dishes/{id}", id).retrieve().body(Dish.class));
    } catch (HttpClientErrorException.NotFound e) {
      return Optional.empty();
    }
  }
}

@RestController
class OrderController {
  private final Menu menu;
  private final OrderRepository orders;
  private final KafkaTemplate<String, Object> kafka;

  OrderController(Menu menu, OrderRepository orders, KafkaTemplate<String, Object> kafka) { this.menu = menu; this.orders = orders; this.kafka = kafka; }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  Order place(@RequestBody Wish wish) {
    Dish dish = menu.dish(wish.dish()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    Order order = orders.save(new Order(dish.name(), dish.price() * wish.count()));
    kafka.send("orders", String.valueOf(order.getId()), order).join();
    return order;
  }

  @GetMapping("/orders")
  List<Order> all() { return orders.findAll(); }

  @ExceptionHandler
  ResponseEntity<Map<String, String>> away(ResourceAccessException e) {
    return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("error", "The menu doesn't answer"));
  }
}`

const MENU_JAVA = `record Dish(long id, String name, int price) {}

@Configuration
@EnableScheduling
class Clock {}

@RestController
class Menu {
  private final Map<Long, Dish> dishes = Map.of(7L, new Dish(7, "Soup", 450));
  private int rounds = 0;

  @Scheduled(fixedDelay = 1000)
  void round() { rounds++; }

  @GetMapping("/rounds")
  int rounds() { return rounds; }

  @GetMapping("/dishes/{id}")
  Dish one(@PathVariable long id) {
    Dish dish = dishes.get(id);
    if (dish == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    return dish;
  }
}`

const KITCHEN_JAVA = `record Ordered(long id, String dish) {}

@RestController
class Kitchen {
  private final List<String> tickets = new ArrayList<>();
  private int tries = 0;

  @KafkaListener(topics = "orders", groupId = "kitchen")
  void cook(Ordered order, @Header(KafkaHeaders.RECEIVED_KEY) String key) {
    if (order.dish().equals("Stone")) {
      tries++;
      throw new IllegalStateException("Nobody can cook a stone");
    }
    tickets.add(key + " " + order.dish());
  }

  @GetMapping("/tickets")
  List<String> tickets() { return tickets; }

  @GetMapping("/tries")
  int tries() { return tries; }
}`

const DOOR_JAVA = `@RestController
class Door {
  private final Map<String, RestClient> services;

  Door(@Value("\${orders.url}") String orders, @Value("\${kitchen.url}") String kitchen) {
    services = Map.of("orders", RestClient.create(orders), "kitchen", RestClient.create(kitchen));
  }

  @RequestMapping("/api/{service}/{*path}")
  ResponseEntity<String> pass(@PathVariable String service, @PathVariable String path, HttpServletRequest request, @RequestBody(required = false) String body) {
    var ask = services.get(service).method(HttpMethod.valueOf(request.getMethod())).uri(path);
    if (body != null) ask = ask.contentType(MediaType.APPLICATION_JSON).body(body);
    return ask.exchange((sent, answer) -> ResponseEntity.status(answer.getStatusCode()).contentType(MediaType.APPLICATION_JSON).body(answer.bodyTo(String.class)));
  }

  @ExceptionHandler
  ResponseEntity<Map<String, String>> away(ResourceAccessException e) {
    return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("error", "Nobody answers"));
  }
}`

const SETUP_JAVA = `@Configuration
class KafkaSetup {
  /** Events are JSON. Each listener says itself which record it wants. */
  @Bean
  RecordMessageConverter converter() { return new StringJacksonJsonMessageConverter(); }
}`
const KAFKA_SETTINGS = `spring.kafka.bootstrap-servers=\${KAFKA:localhost:9092}
spring.kafka.producer.value-serializer=org.springframework.kafka.support.serializer.JacksonJsonSerializer
spring.kafka.producer.properties.spring.json.add.type.headers=false
spring.kafka.consumer.auto-offset-reset=earliest`

export const java = {
  'door/Door.java': DOOR_JAVA,
  'door/application.properties': 'orders.url=${ORDERS_URL:http://localhost:8081}\nkitchen.url=${KITCHEN_URL:http://localhost:8083}',
  'orders/Orders.java': ORDERS_JAVA,
  'orders/KafkaSetup.java': SETUP_JAVA,
  'orders/application.properties': `menu.url=\${MENU_URL:http://localhost:8082}\n${KAFKA_SETTINGS}`,
  'menu/Menu.java': MENU_JAVA,
  'kitchen/Kitchen.java': KITCHEN_JAVA,
  'kitchen/KafkaSetup.java': SETUP_JAVA,
  'kitchen/application.properties': KAFKA_SETTINGS,
}

const EVENTS_JS = `const { Kafka } = require('@confluentinc/kafka-javascript').KafkaJS

const kafka = new Kafka({ kafkaJS: { clientId: 'example', brokers: [process.env.KAFKA ?? 'localhost:9092'] } })
let producer = null

async function publish(topic, key, value) {
  if (!producer) {
    producer = kafka.producer()
    await producer.connect()
  }
  await producer.send({ topic, messages: [{ key: String(key), value: JSON.stringify(value) }] })
}

async function listen(groupId, topic, work) {
  // Who listens to a topic that nobody has made yet would hear nothing for minutes. So this makes it first.
  const admin = kafka.admin()
  await admin.connect()
  await admin.createTopics({ topics: [{ topic }] })
  await admin.disconnect()

  // A new topic takes a moment to get round. So this also looks for it every second.
  const consumer = kafka.consumer({ kafkaJS: { groupId, fromBeginning: true }, 'topic.metadata.refresh.interval.ms': 1000 })
  await consumer.connect()
  await consumer.subscribe({ topics: [topic] })
  await consumer.run({ eachMessage: async ({ message }) => work(JSON.parse(message.value.toString()), message.key.toString()) })
  // Without a goodbye, Kafka waits for this service to come back before it lets another one take over.
  process.once('SIGTERM', async () => {
    await consumer.disconnect()
    process.exit(0)
  })
}

module.exports = { publish, listen }`
const start = (setup = '') => `
async function start() {${setup}
  return new Promise(done => { const server = app.listen(process.env.PORT ?? 8080, () => done(server)) })
}
if (require.main === module) start()

module.exports = { start }`

export const js = {
  'door/app.js': `const express = require('express')

const app = express()
app.use(express.text({ type: 'application/json' }))

app.all('/api/:service/*path', async (req, res) => {
  const url = process.env[\`\${req.params.service.toUpperCase()}_URL\`]
  const answer = await fetch(\`\${url}/\${req.params.path.join('/')}\`, { method: req.method, headers: { 'content-type': 'application/json' }, body: req.body })
  res.status(answer.status).type('json').send(await answer.text())
})
app.use((error, req, res, next) => res.status(503).json({ error: 'Nobody answers' }))
${start()}`,
  'orders/schema.sql': `CREATE TABLE IF NOT EXISTS orders (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dish text NOT NULL,
  price int NOT NULL
)`,
  'orders/events.js': EVENTS_JS,
  'orders/app.js': `const express = require('express')
const fs = require('node:fs')
const { Pool } = require('pg')
const { publish } = require('./events')

const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const app = express()
app.use(express.json())

async function dish(id) {
  const answer = await fetch(\`\${process.env.MENU_URL}/dishes/\${id}\`, { signal: AbortSignal.timeout(1000) })
  if (answer.status === 404) return null
  return answer.json()
}

app.post('/orders', async (req, res) => {
  const found = await dish(req.body.dish)
  if (!found) return res.status(404).json({ error: 'Not on the menu' })
  const { rows: [order] } = await pool.query('INSERT INTO orders (dish, price) VALUES ($1, $2) RETURNING *', [found.name, found.price * req.body.count])
  await publish('orders', order.id, order)
  res.status(201).json(order)
})
app.get('/orders', async (req, res) => res.json((await pool.query('SELECT * FROM orders ORDER BY id')).rows))
app.use((error, req, res, next) => {
  if (error.message !== 'fetch failed' && error.name !== 'TimeoutError') return next(error)
  res.status(503).json({ error: "The menu doesn't answer" })
})
${start("\n  await pool.query(fs.readFileSync('schema.sql', 'utf8'))")}`,
  'menu/app.js': `const express = require('express')

const dishes = new Map([['7', { id: 7, name: 'Soup', price: 450 }]])
const app = express()
app.get('/dishes/:id', (req, res) => {
  const dish = dishes.get(req.params.id)
  if (!dish) return res.status(404).json({ error: 'Not on the menu' })
  res.json(dish)
})

let rounds = 0
app.get('/rounds', (req, res) => res.json(rounds))
${start('\n  setInterval(() => { rounds++ }, 1000)')}`,
  'kitchen/events.js': EVENTS_JS,
  'kitchen/app.js': `const express = require('express')
const { listen } = require('./events')

const tickets = []
const app = express()
app.get('/tickets', (req, res) => res.json(tickets))

function cook(order, key) { tickets.push(\`\${key} \${order.dish}\`) }
${start("\n  await listen('kitchen', 'orders', cook)")}`,
}

export const services = ['door', 'orders', 'menu', 'kitchen']
/** The example as a level, with checks that fit both languages. */
export const level = (kind, checks, more = {}) => ({ kind, services, database: true, given: [], checks, ...more })

export const wish = { dish: 7, count: 2 }
export const order = (t, body = wish) => t.http('POST', '/api/orders/orders', { body })
/** What must be the same in our world and in the real one, in both languages. */
export const CHECKS = [
  { name: 'ask each other', async run(t) {
    const { status, body } = await order(t)
    t.assert.equal(status, 201)
    t.assert.equal(body, { id: 1, dish: 'Soup', price: 900 })
    t.assert.equal((await order(t, { dish: 9, count: 1 })).status, 404)
    t.assert.equal(t.calls('menu').map(c => `${c.from} ${c.path} ${c.status}`), ['orders /dishes/7 200', 'orders /dishes/9 404'])
  } },
  { name: 'live without each other', async run(t) {
    await t.stop('menu')
    const off = await order(t)
    t.assert.equal([off.status, off.body], [503, { error: 'The menu doesn\'t answer' }])
    await t.start('menu')
    t.slow('menu', 5000)
    const late = await order(t)
    t.assert.equal(late.status, 503)
    t.assert.ok(late.ms > 990 && late.ms < 1500, `It took ${late.ms} ms`)
    t.slow('menu', 0)
    t.lose('menu')
    t.assert.equal((await order(t)).status, 503)
    t.assert.equal((await order(t)).status, 201)
    await t.stop('orders')
    t.assert.equal((await order(t)).body, { error: 'Nobody answers' })
  } },
  { name: 'hear events, also those from when they were off', async run(t) {
    await order(t)
    await t.settle()
    t.assert.equal((await t.at('kitchen').http('GET', '/tickets')).body, ['1 Soup'])
    await t.stop('kitchen')
    await order(t)
    await t.settle()
    await t.start('kitchen')
    await t.settle()
    t.assert.equal((await t.http('GET', '/api/kitchen/tickets')).body, ['2 Soup']) // Its list was only in its memory.
    await t.again('kitchen', 'orders')
    t.assert.ok((await t.http('GET', '/api/kitchen/tickets')).body.length > 1, 'It hears the last events again')
    t.assert.equal((await t.events('orders')).map(e => [e.key, e.value.price]), [['1', 900], ['2', 900]])
  } },
  { name: 'keep their database when they start again', async run(t) {
    await order(t)
    await t.restart('orders')
    await order(t)
    t.assert.equal((await t.at('orders').http('GET', '/orders')).body.map(o => o.id), [1, 2])
  } },
  { name: 'die while they ask', async run(t) {
    await order(t)
    t.dies('orders', { asking: 'menu' })
    t.assert.equal((await order(t)).status, 503)
    t.assert.equal(t.calls('menu').length, 2)
    await t.start('orders')
    t.dies('orders', { asking: 'menu', before: true })
    t.assert.equal((await order(t)).status, 503)
    await t.start('orders')
    t.assert.equal((await t.at('orders').http('GET', '/orders')).body.length, 1)
  } },
  { name: 'die before they tell', async run(t) {
    t.dies('orders', { telling: 'orders' })
    t.assert.equal((await order(t)).status, 503)
    t.assert.equal(t.events('orders'), [])
    await t.start('orders')
    t.assert.equal((await t.at('orders').http('GET', '/orders')).body.length, 1)
  } },
  { name: 'get a stand-in from a check', async run(t) {
    const menu = await t.service('menu', { 'GET /dishes/:id': ({ params }) => ({ id: Number(params.id), name: 'Stew', price: 100 }) })
    t.assert.equal((await order(t, { dish: 3, count: 3 })).body.price, 300)
    t.assert.equal(menu.calls.map(c => c.path), ['/dishes/3'])
    await menu.stop()
    t.assert.equal((await order(t)).status, 503)
  } },
  { name: 'do something every second, as long as they are on', async run(t) {
    const rounds = async () => (await t.at('menu').http('GET', '/rounds')).body
    const before = await rounds()
    await t.forward(2500)
    const after = await rounds()
    t.assert.ok([2, 3].includes(after - before), `${after - before} rounds in 2.5 seconds`)
    await t.stop('menu')
    await t.forward(2000)
    await t.start('menu')
    t.assert.ok(await rounds() < 2, 'It has forgotten everything, and begins again')
  } },
  { name: 'hear what others tell them, by key', async run(t) {
    for (const [key, dish] of [['8', 'Pie'], ['5', 'Rice'], ['8', 'Jam']]) await t.tell('orders', key, { id: Number(key), dish, price: 1 })
    await t.settle()
    const { body } = await t.at('kitchen').http('GET', '/tickets')
    t.assert.equal([...body].sort(), ['5 Rice', '8 Jam', '8 Pie'])
    t.assert.ok(body.indexOf('8 Pie') < body.indexOf('8 Jam'), 'One key keeps its order')
  } },
]
