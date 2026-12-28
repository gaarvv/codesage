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

@RestController
class Menu {
  private final Map<Long, Dish> dishes = Map.of(7L, new Dish(7, "Soup", 450));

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
  // Who listens to a topic that nobody has made yet would hear nothing for minutes.
  const admin = kafka.admin()
  await admin.connect()
  await admin.createTopics({ topics: [{ topic }] })
  await admin.disconnect()

  const consumer = kafka.consumer({ kafkaJS: { groupId, fromBeginning: true } })
  await consumer.connect()
  await consumer.subscribe({ topics: [topic] })
  await consumer.run({ eachMessage: async ({ message }) => work(JSON.parse(message.value.toString()), message.key.toString()) })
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
${start()}`,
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
