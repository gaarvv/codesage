// Module 10: split it up. Where to cut one program into services, and how they get along afterwards.
import { watch } from '../../../film.js'
import { either } from '../../../language.js'
import { talk } from '../../../talk.js'
import { kafkaFiles, settingsFile } from '../kafka.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

// ---- Our own classes, for the checks ----
const TEST_MENU = file('TestMenu.java test-menu.js', `
/** A menu that changes when we want it to. It counts how often it was asked. */
class TestMenu implements Menu {
  private final Map<String, Dish> dishes = new HashMap<>();
  private int asked = 0;

  void put(String name, int price) {
    dishes.put(name, new Dish(name, price));
  }

  void remove(String name) {
    dishes.remove(name);
  }

  @Override
  public Optional<Dish> find(String name) {
    asked++;
    return Optional.ofNullable(dishes.get(name));
  }

  int asked() {
    return asked;
  }
}
`, `
/** A menu that changes when we want it to. It counts how often it was asked. */
class TestMenu {
  #dishes = new Map()
  #asked = 0

  put(name, price) {
    this.#dishes.set(name, { name, price })
  }

  remove(name) {
    this.#dishes.delete(name)
  }

  find(name) {
    this.#asked++
    return this.#dishes.get(name) ?? null
  }

  asked() {
    return this.#asked
  }
}

module.exports = { TestMenu }
`)

// ---- What several checks start with ----
const cafe = async t => {
  const menu = await t.make('TestMenu')
  await menu.put('Soup', 450)
  await menu.put('Pie', 320)
  return { menu, book: await t.make('OrderBook', menu) }
}
const billOf = async (book, number) => { const { dish, count, price, total } = await book.bill(number); return { dish, count, price, total } }

const DISHES = { Soup: { id: 7, name: 'Soup', price: 450, photo: 'soup.jpg' }, 'Fish & chips': { id: 8, name: 'Fish & chips', price: 990, photo: 'fish.jpg' } }
const asking = async (t, routes) => {
  const menu = await t.service('menu', routes ?? { 'GET /dishes/:name': ({ params }) => DISHES[params.name] ?? { status: 404, body: { error: 'Not on the menu' } } })
  return { menu, client: await t.make('MenuClient', menu.url) }
}

const riding = async (t, answer) => {
  const riders = await t.service('riders', { 'GET /rides/:number': answer })
  return { riders, page: await t.make('OrderPage', riders.url) }
}
const HERE = 'On the way'
const NOBODY = 'Waiting for a rider'
const UNKNOWN = 'We can’t say right now'
/** What the page shows, and how long that took. */
const shows = async (t, page, number, wanted, why) => {
  const before = t.now()
  const { number: own, minutes, note } = await page.show(number)
  t.assert.equal({ number: own, minutes, note }, { number, ...wanted }, why)
  return t.now() - before
}

const passing = async t => {
  const answer = ({ params, query, body, headers }) => ({ status: 200, body: { from: params.path, ...query, ...(body && { body }), id: headers['x-request-id'] } })
  const menu = await t.service('menu', { 'GET /dishes': answer, 'GET /dishes/:path': answer, 'GET /internal/prices': { cost: 120 }, 'GET /broken': { status: 500, body: { error: 'Oh no' } } })
  const orders = await t.service('orders', { 'POST /orders': ({ body, headers }) => ({ status: 201, body: { ...body, id: headers['x-request-id'] } }) })
  return { menu, orders }
}

const placed = (t, id, dish, count) => t.tell('placed', id, { id, guest: 'Ann', dish, count, total: 900 })
const left = async (t, dish) => (await t.http('GET', `/left/${dish}`)).body?.left

const lessons = {
  'design-cut': {
    mode: 'write', file: either('OrderBook.java', 'order-book.js'),
    story: 'The station café has one program for everything: the menu, the orders, the kitchen. On Monday, the soup went from 4.50 to 6.00. On Tuesday, Ann wanted last week’s bill for her boss. It said 6.00. That isn’t what she had paid.',
    learn: [
      'Start with **one** program. It’s quicker to build, easier to test, and nothing gets lost on the way. Cut it if there’s a reason: two teams that always wait for each other, or a part that needs ten times as many machines as the rest.',
      'Cut where the words change their meaning. For the menu, a dish has a photo and today’s price. For an order, it’s a line with what somebody has agreed to pay. The same word, but two things. That’s a good place.',
      'After the cut, each service has **its own data**, and nobody else reads its tables. Two services with one table are still one program. They’re only slower.',
      'So a service writes down what it has to know later. The order keeps the name and the price of that moment. That isn’t the same thing twice: the menu knows what a soup costs **today**, and the order knows what Ann has **agreed to**.',
    ],
    ...lit(`
record Dish(String name, int price) {}
record Line(String dish, int price) {}

class Main {
  public static void main(String[] args) {
    Map<String, Dish> menu = new HashMap<>();
    menu.put("Soup", new Dish("Soup", 450)); ‹1›

    Dish soup = menu.get("Soup"); ‹2›
    Line line = new Line(soup.name(), soup.price()); ‹2›

    menu.put("Soup", new Dish("Soup", 600)); ‹3›
    System.out.println("Today, a soup is " + menu.get("Soup").price()); ‹3›
    System.out.println("Ann has agreed to " + line.price()); ‹4›
  }
}
`, `
const menu = new Map()
menu.set('Soup', { name: 'Soup', price: 450 }) ‹1›

const soup = menu.get('Soup') ‹2›
const line = { dish: soup.name, price: soup.price } ‹2›

menu.set('Soup', { name: 'Soup', price: 600 }) ‹3›
console.log(\`Today, a soup is \${menu.get('Soup').price}\`) ‹3›
console.log(\`Ann has agreed to \${line.price}\`) ‹4›
`, on => watch(
      [on(1), 'The menu knows the dishes, and what they cost today.', { Menu: 'Soup 450' }],
      [on(2), 'Ann orders a soup. The order writes down its name and its price.', { Order: 'Soup 450' }],
      [on(3), 'On Monday, the soup gets dearer. That’s the menu’s business.', { Menu: 'Soup 600' }],
      [on(4), 'Ann’s order stays as it was. It doesn’t have to ask anybody any more.', { Bill: '450' }],
    )),
    task: 'Write `OrderBook(menu)`. `place(dish, count)` asks the menu with `find(dish)` and gives back the number of the order: 1, 2, 3 and so on. If it isn’t on the menu, that’s an error. `bill(number)` gives back what was agreed on: `dish`, `count`, `price` for one, and `total`. Whatever happens to the menu afterwards, the bill stays the same.',
    given: [
      file('Menu.java menu.js', `
/** What it costs today, in cents. */
record Dish(String name, int price) {}

interface Menu {
  /** Empty if it isn't on the menu. */
  Optional<Dish> find(String name);
}
`, `
/** The menu knows what each dish costs today, in cents. This only shows what it can do. */
class Menu {
  /** Gives back { name, price }, or null if it isn’t on the menu. */
  find(name) {
    throw new Error('Every menu needs a find of its own')
  }
}

module.exports = { Menu }
`),
    ],
    starter: code(`
record Bill(String dish, int count, int price, int total) {}

class OrderBook {
  private record Order(String dish, int count) {}

  private final Menu menu;
  private final List<Order> orders = new ArrayList<>();

  OrderBook(Menu menu) {
    this.menu = menu;
  }

  int place(String dish, int count) {
    orders.add(new Order(dish, count));
    return orders.size();
  }

  Bill bill(int number) {
    Order order = orders.get(number - 1);
    int price = menu.find(order.dish()).orElseThrow().price();
    return new Bill(order.dish(), order.count(), price, price * order.count());
  }
}
`, `
class OrderBook {
  #menu
  #orders = []

  constructor(menu) {
    this.#menu = menu
  }

  place(dish, count) {
    this.#orders.push({ dish, count })
    return this.#orders.length
  }

  bill(number) {
    const { dish, count } = this.#orders[number - 1]
    const { price } = this.#menu.find(dish)
    return { dish, count, price, total: price * count }
  }
}

module.exports = { OrderBook }
`),
    solution: code(`
record Bill(String dish, int count, int price, int total) {}

class OrderBook {
  private final Menu menu;
  private final List<Bill> bills = new ArrayList<>();

  OrderBook(Menu menu) {
    this.menu = menu;
  }

  int place(String name, int count) {
    Dish dish = menu.find(name).orElseThrow(() -> new IllegalArgumentException(name + " isn't on the menu"));
    bills.add(new Bill(dish.name(), count, dish.price(), dish.price() * count));
    return bills.size();
  }

  Bill bill(int number) {
    return bills.get(number - 1);
  }
}
`, `
class OrderBook {
  #menu
  #bills = []

  constructor(menu) {
    this.#menu = menu
  }

  place(name, count) {
    const dish = this.#menu.find(name)
    if (!dish) throw new Error(\`\${name} isn’t on the menu\`)
    this.#bills.push({ dish: dish.name, count, price: dish.price, total: dish.price * count })
    return this.#bills.length
  }

  bill(number) {
    return { ...this.#bills[number - 1] }
  }
}

module.exports = { OrderBook }
`),
    hints: [
      'Ask the menu when somebody orders, and not when somebody wants to see the bill.',
      'So `place` already knows everything that’s on the bill. Write all of it down: name, count, price and total.',
      'Then `bill` has nothing to work out any more. It only looks up what was written down.',
    ],
    tests: [
      check('Orders get numbers, and their bills add up', async t => {
        const { book } = await cafe(t)
        t.assert.equal([await book.place('Soup', 2), await book.place('Pie', 1)], [1, 2], 'the numbers of two orders')
        t.assert.equal(await billOf(book, 1), { dish: 'Soup', count: 2, price: 450, total: 900 }, 'the bill for two soups')
        t.assert.equal(await billOf(book, 2), { dish: 'Pie', count: 1, price: 320, total: 320 }, 'the bill for a pie')
      }, { with: [TEST_MENU] }),
      check('What was agreed on stays', async t => {
        const { menu, book } = await cafe(t)
        await book.place('Soup', 2)
        await menu.put('Soup', 600)
        t.assert.equal(await billOf(book, 1), { dish: 'Soup', count: 2, price: 450, total: 900 }, 'the bill, after the soup got dearer,')
        await book.place('Soup', 1)
        t.assert.equal((await billOf(book, 2)).price, 600, 'what a new order pays for a soup')
      }, { with: [TEST_MENU] }),
      check('A bill is still there when the dish is gone', async t => {
        const { menu, book } = await cafe(t)
        await book.place('Pie', 3)
        await menu.remove('Pie')
        t.assert.equal(await billOf(book, 1), { dish: 'Pie', count: 3, price: 320, total: 960 }, 'the bill for something that isn’t on the menu any more')
      }, { with: [TEST_MENU] }),
      check('What isn’t on the menu can’t be ordered', async t => {
        const { book } = await cafe(t)
        await t.refusal(() => book.place('Caviar', 1), 'Caviar, which isn’t on the menu,')
        t.assert.equal(await book.place('Pie', 1), 1, 'the number of the first real order')
      }, { with: [TEST_MENU] }),
      check('Only an order asks the menu', async t => {
        const { menu, book } = await cafe(t)
        await book.place('Soup', 1)
        for (let i = 0; i < 3; i++) await book.bill(1)
        t.assert.equal(await menu.asked(), 1, 'how often the menu was asked for one order and three looks at the bill')
      }, { with: [TEST_MENU] }),
    ],
    takeaway: 'Cut where a word means two things. Then each side keeps its own data, and writes down what it has to know later.',
  },

  'design-client': {
    mode: 'write', file: either('orders/MenuClient.java', 'orders/menu-client.js'), services: ['orders'], peers: ['menu'],
    story: 'Now they’re two programs. `menu` knows the dishes, and `orders` takes the orders. On the first day, somebody ordered fish & chips, and got a page full of red text. Somebody else ordered a dish that didn’t exist, and got a bill for nothing.',
    learn: [
      'Between two methods, nothing gets lost. Between two programs, there’s a network, and a lot can go wrong. So put everything about it in one class, a **client**. The rest of your code calls a method, and never sees a status.',
      'The status says what happened. With 200, there’s an answer. 404 means there’s no such thing, and that’s a normal answer, too. With 500, the other one has a problem, and you know nothing.',
      'So never mix up those two. “There’s no soup” and “I couldn’t find out” are different things. If you turn a 500 into “not on the menu”, people go home hungry, and nobody looks for the mistake.',
      'A name can have anything in it. In an address, `&`, `/` and spaces mean something else, so they have to be packed. «With `uri("/dishes/{name}", name)`, that happens by itself.¦That’s what `encodeURIComponent(name)` is for.»',
    ],
    exampleIn: {
      file: either('orders/Main.java', 'orders/main.js'),
      peers: { riders: { 'GET /riders/Ben': { name: 'Ben', bike: 'red', since: 2019 } } },
    },
    ...lit(`
record Rider(String name, String bike) {}

class Main {
  public static void main(String[] args) {
    RestClient riders = RestClient.create("http://riders:8080"); ‹1›

    Rider ben = riders.get().uri("/riders/{name}", "Ben") ‹2›
        .retrieve().body(Rider.class); ‹3›
    System.out.println(ben.name() + " has a " + ben.bike() + " bike"); ‹3›

    try {
      riders.get().uri("/riders/{name}", "Zoe").retrieve().body(Rider.class); ‹4›
    } catch (HttpClientErrorException.NotFound e) { ‹5›
      System.out.println("Nobody is called Zoe"); ‹5›
    }
  }
}
`, `
const riders = 'http://riders:8080' ‹1›

async function main() {
  const answer = await fetch(\`\${riders}/riders/\${encodeURIComponent('Ben')}\`) ‹2›
  const ben = await answer.json() ‹3›
  console.log(\`\${ben.name} has a \${ben.bike} bike\`) ‹3›

  const other = await fetch(\`\${riders}/riders/\${encodeURIComponent('Zoe')}\`) ‹4›
  if (other.status === 404) { ‹5›
    console.log('Nobody is called Zoe') ‹5›
  }
}

main()
`, on => talk(['orders', 'riders'],
      [on(1), 'The other service has an address. Here, everybody has a name.'],
      [on(2), 'We ask for Ben. The name is packed, in case there’s something odd in it.', 'orders -> riders: GET /riders/Ben'],
      [on(3), 'The answer is 200, and we take what we need from it.', 'orders <- riders: 200'],
      [on(4), 'Then we ask for somebody who isn’t there.', 'orders -> riders: GET /riders/Zoe'],
      [on(5), 'That’s 404. Nothing is broken, so it’s an answer like any other.', 'orders <- riders: 404'],
    )),
    task: 'Write `MenuClient(url)` for the service `orders`. `find(name)` asks the menu for `GET /dishes/{name}` and gives back the dish, with `name` and `price`. If the menu says 404, it’s «an empty `Optional`¦`null`». If the menu says anything else that isn’t fine, throw a `MenuTrouble`.',
    given: [
      either({ name: 'orders/Dish.java', code: '/** What we have to know about a dish. The menu knows more. The price is in cents. */\nrecord Dish(String name, int price) {}\n' }, undefined),
      file('orders/MenuTrouble.java orders/menu-trouble.js', `
/** The menu couldn't tell us. That's something else than "there's no such dish". */
class MenuTrouble extends RuntimeException {
  MenuTrouble(String message) {
    super(message);
  }
}
`, `
/** The menu couldn’t tell us. That’s something else than “there’s no such dish”. */
class MenuTrouble extends Error {}

module.exports = { MenuTrouble }
`),
    ],
    starter: code(`
class MenuClient {
  private final RestClient menu;

  MenuClient(String url) {
    this.menu = RestClient.create(url);
  }

  Optional<Dish> find(String name) {
    return Optional.empty();
  }
}
`, `
const { MenuTrouble } = require('./menu-trouble')

class MenuClient {
  #url

  constructor(url) {
    this.#url = url
  }

  async find(name) {
    const answer = await fetch(\`\${this.#url}/dishes/\${name}\`)
    return answer.json()
  }
}

module.exports = { MenuClient }
`),
    solution: code(`
class MenuClient {
  private final RestClient menu;

  MenuClient(String url) {
    this.menu = RestClient.create(url);
  }

  Optional<Dish> find(String name) {
    try {
      Dish dish = menu.get().uri("/dishes/{name}", name).retrieve().body(Dish.class);
      return Optional.of(dish);
    } catch (HttpClientErrorException.NotFound e) {
      return Optional.empty();
    } catch (RestClientException e) {
      throw new MenuTrouble("The menu couldn't tell us about " + name);
    }
  }
}
`, `
const { MenuTrouble } = require('./menu-trouble')

class MenuClient {
  #url

  constructor(url) {
    this.#url = url
  }

  async find(name) {
    const answer = await fetch(\`\${this.#url}/dishes/\${encodeURIComponent(name)}\`)
    if (answer.status === 404) return null
    if (!answer.ok) throw new MenuTrouble(\`The menu answered \${answer.status}\`)
    return answer.json()
  }
}

module.exports = { MenuClient }
`),
    hints: [
      '«`retrieve().body(Dish.class)` makes a `Dish` out of the answer, and throws an exception for 4xx and 5xx.¦`fetch` doesn’t complain about 404 or 500. You have to look at `answer.status` yourself.»',
      'First 404, then everything else: «`catch (HttpClientErrorException.NotFound e)` comes before `catch (RestClientException e)`, as it’s the special case.¦return `null` for 404, and after that throw a `MenuTrouble` if `answer.ok` is false.»',
      '«Let `uri` put the name in: `uri("/dishes/{name}", name)`. If you glue the text together yourself, `Fish & chips` breaks.¦Put the name in with `encodeURIComponent(name)`. Without it, `Fish & chips` isn’t one word any more.»',
    ],
    tests: [
      check('It finds a dish', async t => {
        const { menu, client } = await asking(t)
        const dish = await client.find('Soup')
        t.assert.ok(dish, 'The menu has a soup, but find("Soup") gave back nothing.')
        t.assert.equal([dish.name, dish.price], ['Soup', 450], 'the name and the price of the soup')
        t.assert.equal(menu.calls.length, 1, 'how often the menu was asked')
      }),
      check('Whatever its name is', async t => {
        const { client } = await asking(t)
        const dish = await client.find('Fish & chips')
        t.assert.equal(dish?.price, 990, 'the price of “Fish & chips”')
      }),
      check('Not on the menu is an answer', async t => {
        const { client } = await asking(t)
        t.assert.equal(await client.find('Caviar'), null, 'find("Caviar"), which the menu doesn’t have,')
      }),
      check('Trouble isn’t the same as “no”', async t => {
        const { client } = await asking(t, { 'GET /dishes/:name': { status: 500, body: { error: 'The disk is full' } } })
        const { type } = await t.refusal(() => client.find('Soup'), 'An answer of 500')
        t.assert.equal(type, 'MenuTrouble', 'the error, if the menu says 500,')
      }),
      check('The address isn’t written in the code', async t => {
        const other = await t.service('menu', { 'GET /night/dishes/:name': { name: 'Toast', price: 280 } })
        const client = await t.make('MenuClient', `${other.url}/night`)
        t.assert.equal((await client.find('Toast'))?.price, 280, 'the price of a toast from the menu at another address')
      }),
    ],
    takeaway: 'One class knows how to ask the other service. For everybody else, there are three answers: here it is, there’s none, and I couldn’t find out.',
  },

  'design-alone': {
    mode: 'write', file: either('orders/OrderPage.java', 'orders/order-page.js'), services: ['orders'], peers: ['riders'],
    story: 'Friday, seven in the evening. The service with the riders needs half a minute for every answer. So the page with the order needs half a minute, too. All it wanted from there was one line: “here in 12 minutes”. People think their food is lost, and order again.',
    learn: [
      'Without a limit, you wait as long as the other one likes. So every call needs a **time limit**. It has to be shorter than the time your own reader is going to wait for you.',
      'Then decide what happens without the answer. The minutes are nice to have. So leave them out, say so, and show the rest. That’s called **graceful degradation**: the page has a gap, but it’s there.',
      'It doesn’t work for everything. Without a price, there’s no order. Then a clear “not now” with 503 is better than something you’ve made up.',
      'Do the sum: if you need five services, and each of them is there 99 % of the time, then all five are there only 95 % of the time. Each one that you can do without doesn’t count any more.',
    ],
    exampleIn: {
      file: either('orders/Main.java', 'orders/main.js'),
      peers: { weather: { 'GET /today': { sky: 'rain' } } }, slow: { weather: 9000 },
    },
    ...lit(`
class Main {
  public static void main(String[] args) {
    var limits = new JdkClientHttpRequestFactory(); ‹1›
    limits.setReadTimeout(Duration.ofMillis(300)); ‹1›
    RestClient weather = RestClient.builder() ‹1›
        .baseUrl("http://weather:8080").requestFactory(limits).build(); ‹1›

    String sky;
    try {
      sky = weather.get().uri("/today").retrieve().body(String.class); ‹2›
    } catch (RestClientException e) { ‹3›
      sky = "no idea, look out of the window"; ‹3›
    }
    System.out.println("Train 12 leaves at 9:05"); ‹4›
    System.out.println("Weather: " + sky); ‹4›
  }
}
`, `
async function main() {
  let sky
  try {
    const answer = await fetch('http://weather:8080/today', { ‹2›
      signal: AbortSignal.timeout(300), ‹1›
    })
    sky = answer.ok ? (await answer.json()).sky : 'no idea' ‹2›
  } catch { ‹3›
    sky = 'no idea, look out of the window' ‹3›
  }
  console.log('Train 12 leaves at 9:05') ‹4›
  console.log(\`Weather: \${sky}\`) ‹4›
}

main()
`, on => talk(['orders', 'weather'],
      [on(1), 'Nobody wants to wait long for the weather. 300 milliseconds are enough.'],
      [on(2), 'We ask. The weather service has a bad day, and thinks about it for nine seconds.', 'orders -> weather: GET /today'],
      [on(3), 'After 300 milliseconds, we stop waiting. That’s an error, and we catch it.', 'orders .. weather: 300'],
      [on(4), 'What matters is there: the train. The weather has a gap.'],
    )),
    task: 'Write `OrderPage(ridersUrl)`. `show(number)` asks for `GET /rides/{number}`. The answer looks like `{ "minutes": 12 }`. Give back `number`, `minutes` and `note`. If there’s an answer, the note is `“On the way”`. If the riders say 404, nobody has taken it yet: no minutes, and `“Waiting for a rider”`. In every other case: no minutes, and `“We can’t say right now”`. `show` never takes longer than half a second.',
    given: [
      either({ name: 'orders/OrderView.java', code: '/** What the page shows. `minutes` is null if we don\'t know. */\nrecord OrderView(int number, Integer minutes, String note) {}\n\n/** The answer of the riders. */\nrecord Ride(int minutes) {}\n' }, undefined),
      file('orders/Notes.java orders/notes.js', `
class Notes {
  static final String HERE = "On the way";
  static final String NOBODY = "Waiting for a rider";
  static final String UNKNOWN = "We can’t say right now";
}
`, `
const HERE = 'On the way'
const NOBODY = 'Waiting for a rider'
const UNKNOWN = 'We can’t say right now'

module.exports = { HERE, NOBODY, UNKNOWN }
`),
    ],
    starter: code(`
class OrderPage {
  private final RestClient riders;

  OrderPage(String ridersUrl) {
    this.riders = RestClient.create(ridersUrl);
  }

  OrderView show(int number) {
    Ride ride = riders.get().uri("/rides/{number}", number).retrieve().body(Ride.class);
    return new OrderView(number, ride.minutes(), Notes.HERE);
  }
}
`, `
const { HERE, NOBODY, UNKNOWN } = require('./notes')

class OrderPage {
  #url

  constructor(ridersUrl) {
    this.#url = ridersUrl
  }

  async show(number) {
    const answer = await fetch(\`\${this.#url}/rides/\${number}\`)
    const { minutes } = await answer.json()
    return { number, minutes, note: HERE }
  }
}

module.exports = { OrderPage }
`),
    solution: code(`
class OrderPage {
  private final RestClient riders;

  OrderPage(String ridersUrl) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofMillis(500));
    this.riders = RestClient.builder().baseUrl(ridersUrl).requestFactory(limits).build();
  }

  OrderView show(int number) {
    try {
      Ride ride = riders.get().uri("/rides/{number}", number).retrieve().body(Ride.class);
      return new OrderView(number, ride.minutes(), Notes.HERE);
    } catch (HttpClientErrorException.NotFound e) {
      return new OrderView(number, null, Notes.NOBODY);
    } catch (RestClientException e) {
      return new OrderView(number, null, Notes.UNKNOWN);
    }
  }
}
`, `
const { HERE, NOBODY, UNKNOWN } = require('./notes')

class OrderPage {
  #url

  constructor(ridersUrl) {
    this.#url = ridersUrl
  }

  async show(number) {
    try {
      const answer = await fetch(\`\${this.#url}/rides/\${number}\`, { signal: AbortSignal.timeout(500) })
      if (answer.status === 404) return { number, minutes: null, note: NOBODY }
      if (!answer.ok) return { number, minutes: null, note: UNKNOWN }
      const { minutes } = await answer.json()
      return { number, minutes, note: HERE }
    } catch {
      return { number, minutes: null, note: UNKNOWN }
    }
  }
}

module.exports = { OrderPage }
`),
    hints: [
      '«Build the client with a `JdkClientHttpRequestFactory`, and give that `setReadTimeout(Duration.ofMillis(500))`.¦Give `fetch` a second argument: `{ signal: AbortSignal.timeout(500) }`.»',
      'If the time is up, or nobody is there, «`RestClient` throws a `ResourceAccessException`. With 500, it’s an `HttpServerErrorException`. Both are a `RestClientException`.¦`fetch` throws an error. With 404 or 500 it doesn’t, so look at `answer.status` and `answer.ok`.»',
      '404 is special: it’s an answer, and it means that nobody has taken the order yet. «So catch `HttpClientErrorException.NotFound` first.¦So look for it before you look at `answer.ok`.»',
    ],
    tests: [
      check('It says how long it takes', async t => {
        const { riders, page } = await riding(t, { minutes: 12 })
        await shows(t, page, 5, { minutes: 12, note: HERE }, 'what the page shows for order 5')
        t.assert.equal(riders.calls.map(c => c.path), ['/rides/5'], 'what the riders were asked')
      }),
      check('Nobody has taken it yet', async t => {
        const { page } = await riding(t, { status: 404, body: { error: 'No such ride' } })
        await shows(t, page, 6, { minutes: null, note: NOBODY }, 'what the page shows if the riders say 404')
      }),
      check('The riders have a problem', async t => {
        const { page } = await riding(t, { status: 500, body: { error: 'Oh no' } })
        await shows(t, page, 7, { minutes: null, note: UNKNOWN }, 'what the page shows if the riders say 500')
      }),
      check('The riders are off', async t => {
        const { riders, page } = await riding(t, { minutes: 12 })
        await riders.stop()
        await shows(t, page, 8, { minutes: null, note: UNKNOWN }, 'what the page shows if nobody is there')
        await riders.start()
        await shows(t, page, 8, { minutes: 12, note: HERE }, 'what the page shows when the riders are back')
      }),
      check('It never takes longer than half a second', async t => {
        const { riders, page } = await riding(t, { minutes: 12 })
        riders.slow(30_000)
        const took = await shows(t, page, 9, { minutes: null, note: UNKNOWN }, 'what the page shows if the riders need half a minute')
        if (took > 600) throw new Error(`The riders needed half a minute, and so the page took ${Math.round(took / 100) / 10} seconds. Half a second is the most.`)
        riders.slow(300)
        await shows(t, page, 9, { minutes: 12, note: HERE }, 'what the page shows if the riders need 300 milliseconds')
      }),
    ],
    takeaway: 'Every call to another service has a time limit, and a plan for what to do without the answer.',
  },

  'design-contract': {
    mode: 'write', file: either('orders/OrderApi.java', 'orders/order-api.js'), services: ['orders'],
    story: 'So far, an order was one dish. Now, it can be several, and `dish` became `items`. The new web page was ready on Tuesday at nine. But 2,000 people have the old app on their phone, and that still sends `dish`. At ten past nine, the telephone rang.',
    learn: [
      'You can’t change two programs at the same moment. For a while, old and new talk to each other. With apps on people’s phones, that can be years.',
      'What you take and what you give is a **contract**. It’s safe to add something, as long as nobody has to send it. It isn’t safe to take something away, to give it another name, or another meaning.',
      'So a big change has three steps. First, **add** the new beside the old. Then, everybody **moves**, one after the other. And only when nobody needs the old any more, **take it away**.',
      'The other side can help. Read what you need, and ignore what you don’t know. If you refuse an order because there’s a field too many, nobody can ever add one.',
    ],
    exampleIn: { file: either('orders/Rides.java', 'orders/app.js') },
    ...lit(`
record Ride(String name, String fullName) {} ‹2›

@RestController
class Rides {
  private Ride last = new Ride("Ben", "Ben Ford"); ‹3›

  @GetMapping("/rides/last")
  Ride last() {
    return last; ‹3,4›
  }

  @PutMapping("/rides/last")
  void change(@RequestBody Ride sent) {
    String full = sent.fullName() != null ? sent.fullName() : sent.name(); ‹1,2›
    last = new Ride(full.split(" ")[0], full); ‹3›
    System.out.println(full + " is riding");
  }
}
// PUT /rides/last {"name": "Zoe"}
// PUT /rides/last {"fullName": "Kim Lang", "bike": "red"}
// GET /rides/last
`, `
const express = require('express')

const app = express()
app.use(express.json())
let last = { name: 'Ben', fullName: 'Ben Ford' } ‹3›

app.get('/rides/last', (req, res) => {
  res.json(last) ‹3,4›
})

app.put('/rides/last', (req, res) => {
  const full = req.body.fullName ?? req.body.name ‹1,2›
  last = { name: full.split(' ')[0], fullName: full } ‹3›
  console.log(\`\${full} is riding\`)
  res.sendStatus(200)
})

const start = async () => app.listen(process.env.PORT)
module.exports = { start }
// PUT /rides/last {"name": "Zoe"}
// PUT /rides/last {"fullName": "Kim Lang", "bike": "red"}
// GET /rides/last
`, on => talk(['app', 'page', 'orders'],
      [on(1), 'The old app only knows `name`. That still works.', 'app -> orders: PUT {"name": "Zoe"}', 'app <- orders: 200'],
      [on(2), 'The new page sends `fullName`, and that counts more, if it’s there.', 'page -> orders: PUT {"fullName": "Kim Lang"}', 'page <- orders: 200'],
      [on(3), 'The answer has both. So nobody has to know who is asking.', 'app -> orders: GET', 'app <- orders: name, fullName'],
      [on(4), 'One day, no app asks for `name` any more. Only then can it go.'],
    )),
    task: 'The new page sends `{"items": [{"dish": "Soup", "count": 2}, …]}`. The old app still sends `{"dish": "Soup", "count": 2}`, and leaves out `count` if it’s one. Take both. Answer in a way that both can read, for `POST /orders` as well as for `GET /orders/{id}`: `id` and all `items`, and for the old app `dish` and `count` of the first one.',
    given: [
      file('orders/OrderBook.java orders/order-book.js', `
record Item(String dish, int count) {}
record Order(long id, List<Item> items) {}

/** Keeps the orders. In here, an order can have several dishes already. */
@Component
class OrderBook {
  private final Map<Long, Order> orders = new HashMap<>();

  Order add(List<Item> items) {
    Order order = new Order(orders.size() + 1, List.copyOf(items));
    orders.put(order.id(), order);
    return order;
  }

  /** Null if there's no such order. */
  Order find(long id) {
    return orders.get(id);
  }
}
`, `
/** Keeps the orders. In here, an order can have several dishes already. */
class OrderBook {
  #orders = new Map()

  /** Each item is { dish, count }. Gives back { id, items }. */
  add(items) {
    const order = { id: this.#orders.size + 1, items: [...items] }
    this.#orders.set(order.id, order)
    return order
  }

  /** Undefined if there’s no such order. */
  find(id) {
    return this.#orders.get(Number(id))
  }
}

module.exports = { OrderBook }
`),
      either(undefined, { name: 'orders/app.js', code: `const express = require('express')
const { orderApi } = require('./order-api')
const { OrderBook } = require('./order-book')

const app = express()
app.use(express.json())
app.use(orderApi(new OrderBook()))

async function start() {
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}

module.exports = { start }
` }),
    ],
    starter: code(`
record NewOrder(String dish, Integer count) {}
record OrderAnswer(long id, String dish, int count) {}

@RestController
class OrderApi {
  private final OrderBook book;

  OrderApi(OrderBook book) {
    this.book = book;
  }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  OrderAnswer place(@RequestBody NewOrder sent) {
    int count = sent.count() == null ? 1 : sent.count();
    return answer(book.add(List.of(new Item(sent.dish(), count))));
  }

  @GetMapping("/orders/{id}")
  OrderAnswer one(@PathVariable long id) {
    return answer(book.find(id));
  }

  private OrderAnswer answer(Order order) {
    Item first = order.items().getFirst();
    return new OrderAnswer(order.id(), first.dish(), first.count());
  }
}
`, `
const express = require('express')

function orderApi(book) {
  const api = express.Router()

  api.post('/orders', (req, res) => {
    const { dish, count = 1 } = req.body
    res.status(201).json(answer(book.add([{ dish, count }])))
  })

  api.get('/orders/:id', (req, res) => {
    res.json(answer(book.find(req.params.id)))
  })

  return api
}

function answer({ id, items }) {
  const [first] = items
  return { id, dish: first.dish, count: first.count }
}

module.exports = { orderApi }
`),
    solution: code(`
record NewOrder(String dish, Integer count, List<Item> items) {
  List<Item> wanted() {
    if (items != null) return items;
    return List.of(new Item(dish, count == null ? 1 : count));
  }
}

record OrderAnswer(long id, List<Item> items, String dish, int count) {}

@RestController
class OrderApi {
  private final OrderBook book;

  OrderApi(OrderBook book) {
    this.book = book;
  }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  OrderAnswer place(@RequestBody NewOrder sent) {
    return answer(book.add(sent.wanted()));
  }

  @GetMapping("/orders/{id}")
  OrderAnswer one(@PathVariable long id) {
    return answer(book.find(id));
  }

  private OrderAnswer answer(Order order) {
    Item first = order.items().getFirst();
    return new OrderAnswer(order.id(), order.items(), first.dish(), first.count());
  }
}
`, `
const express = require('express')

function orderApi(book) {
  const api = express.Router()

  api.post('/orders', (req, res) => {
    res.status(201).json(answer(book.add(wanted(req.body))))
  })

  api.get('/orders/:id', (req, res) => {
    res.json(answer(book.find(req.params.id)))
  })

  return api
}

function wanted({ items, dish, count = 1 }) {
  if (items) return items
  return [{ dish, count }]
}

function answer({ id, items }) {
  const [first] = items
  return { id, items, dish: first.dish, count: first.count }
}

module.exports = { orderApi }
`),
    hints: [
      'Turn whatever comes in into the new form right at the door: a list of items. Behind it, nobody has to know that there was ever an old one.',
      '«Add `List<Item> items` to `NewOrder`. Whoever doesn’t send it gets `null` there.¦If `req.body.items` is there, take it. Otherwise, make a list with one item out of `dish` and `count`.»',
      'The answer only gets more: put `items` in, and leave `dish` and `count` where they are.',
    ],
    tests: [
      check('The old app still works', async t => {
        const { status, body } = await t.http('POST', '/orders', { body: { dish: 'Soup', count: 2 } })
        t.assert.equal([status, body?.id, body?.dish, body?.count], [201, 1, 'Soup', 2], 'the answer to the old app, as status, id, dish and count,')
        const one = await t.http('POST', '/orders', { body: { dish: 'Pie' } })
        t.assert.equal([one.body?.dish, one.body?.count], ['Pie', 1], 'what the old app gets if it leaves out the count')
      }),
      check('The new page can order several dishes', async t => {
        const items = [{ dish: 'Soup', count: 2 }, { dish: 'Pie', count: 1 }]
        const { status, body } = await t.http('POST', '/orders', { body: { items } })
        t.assert.equal([status, body?.items], [201, items], 'the answer to an order with two dishes, as status and items,')
        t.assert.equal((await t.http('GET', '/orders/1')).body?.items, items, 'the items in the answer to GET /orders/1')
      }),
      check('The page can read what the app has ordered', async t => {
        await t.http('POST', '/orders', { body: { dish: 'Soup', count: 2 } })
        t.assert.equal((await t.http('GET', '/orders/1')).body?.items, [{ dish: 'Soup', count: 2 }], 'the items of an order from the old app')
      }),
      check('The app can read what the page has ordered', async t => {
        await t.http('POST', '/orders', { body: { items: [{ dish: 'Pie', count: 3 }, { dish: 'Soup', count: 1 }] } })
        const { body } = await t.http('GET', '/orders/1')
        t.assert.equal([body?.dish, body?.count], ['Pie', 3], 'the dish and the count that the old app sees for an order from the new page')
      }),
      check('Something new doesn’t bother it', async t => {
        const { status, body } = await t.http('POST', '/orders', { body: { items: [{ dish: 'Soup', count: 1 }], table: 4 } })
        t.assert.equal([status, body?.items], [201, [{ dish: 'Soup', count: 1 }]], 'the answer to an order with a table, which nobody here has heard of,')
      }),
    ],
    takeaway: 'Add the new, move everybody over, and only then take away the old. Until then, both work.',
  },

  'design-door': {
    mode: 'write', file: either('door/Door.java', 'door/door.js'), services: ['door'], peers: ['menu', 'orders'],
    story: 'Four services have four addresses, and the page has to know them all. When the kitchen moved to another machine, the page looked for it for a whole day. And yesterday, somebody found out that `/internal/prices` of the menu also works from outside. It shows what the café pays for a soup.',
    learn: [
      'Put one service in front of all the others, a **gateway**. From outside, only this one can be reached. It looks at the beginning of the address, and passes the rest on: `/api/menu/dishes/7` goes to `menu` as `/dishes/7`.',
      'What everybody needs is done here once: who are you, not so fast, and no way in for `/internal`.',
      'It also gives each request a **number**, and sends it along. Whoever writes a note about it puts that number in. Then you can find out later what belongs together, across all services.',
      'It passes on, and that’s all. It knows no dishes and works out no prices. Otherwise, every change goes through this one program again, and you’ve cut it up for nothing.',
    ],
    ...lit(`
class Main {
  static final Map<String, String> OFFICES = Map.of("lost", "Room 3", "tickets", "Room 1"); ‹1›

  static String send(String letter) {
    String[] parts = letter.split("/", 2); ‹2›
    String room = OFFICES.get(parts[0]); ‹2›
    if (room == null) return "Back to sender: " + letter; ‹4›
    return "To " + room + ": " + parts[1]; ‹3›
  }

  public static void main(String[] args) {
    System.out.println(send("lost/umbrella, black")); ‹2,3›
    System.out.println(send("director/a complaint")); ‹4›
  }
}
`, `
const OFFICES = { lost: 'Room 3', tickets: 'Room 1' } ‹1›

function send(letter) {
  const [office, ...rest] = letter.split('/') ‹2›
  const room = OFFICES[office] ‹2›
  if (!room) return \`Back to sender: \${letter}\` ‹4›
  return \`To \${room}: \${rest.join('/')}\` ‹3›
}

console.log(send('lost/umbrella, black')) ‹2,3›
console.log(send('director/a complaint')) ‹4›
`, on => talk(['door', 'lost', 'tickets'],
      [on(1), 'The door has a list: who’s there, and in which room.'],
      [on(2), 'A letter comes in. Its first word says where it has to go.', 'browser -> door: lost/umbrella, black'],
      [on(3), 'The door passes the rest on, and gives back what it hears.', 'door -> lost: umbrella, black', 'door <- lost: We have it!', 'browser <- door: We have it!'],
      [on(4), 'Nobody is called “director”. So it goes back, and no office has any work.', 'browser -> door: director/a complaint', 'browser <- door: 404'],
    )),
    task: 'Write `pass(service, path, request)` of the `Door`. `addresses` says where each service is, and `messenger.send(url, request)` asks it and gives back its `Answer`. Pass on what comes back, whatever it is. If there’s no such service, or if the path begins with `/internal`, answer 404 and ask nobody. If nobody is there, the messenger throws `NobodyThere`: answer 503. Each request has an `id`. If it has none yet, it gets a new one from `«UUID.randomUUID().toString()¦randomUUID()»`. Every answer has the same `id` as its request.',
    given: [
      file('door/Messenger.java door/messenger.js', `
/** What somebody wants. \`id\` is null if it has no number yet. */
record Request(String method, String body, String id) {
  Request withId(String id) {
    return new Request(method, body, id);
  }
}

record Answer(int status, String body, String id) {}

class NobodyThere extends RuntimeException {}

/** Asks another service, and waits two seconds at most. The number goes along as a header. */
@Component
class Messenger {
  private final RestClient http;

  Messenger() {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofSeconds(2));
    http = RestClient.builder().requestFactory(limits).build();
  }

  Answer send(String url, Request request) {
    var call = http.method(HttpMethod.valueOf(request.method())).uri(URI.create(url)).header("X-Request-Id", String.valueOf(request.id()));
    if (request.body() != null) call = call.contentType(MediaType.APPLICATION_JSON).body(request.body());
    try {
      return call.exchange((sent, answer) -> new Answer(answer.getStatusCode().value(), answer.bodyTo(String.class), request.id()));
    } catch (ResourceAccessException e) {
      throw new NobodyThere();
    }
  }
}
`, `
class NobodyThere extends Error {}

/** Asks another service, and waits two seconds at most. The number goes along as a header. */
class Messenger {
  /** A request is { method, body, id }, and an answer is { status, body, id }. Both bodies are text. */
  async send(url, { method, body, id }) {
    let answer
    try {
      answer = await fetch(url, { method, body, headers: { 'Content-Type': 'application/json', 'X-Request-Id': String(id) }, signal: AbortSignal.timeout(2000) })
    } catch {
      throw new NobodyThere()
    }
    return { status: answer.status, body: await answer.text(), id }
  }
}

module.exports = { Messenger, NobodyThere }
`),
      settingsFile('door', { menu: 8081, orders: 8082 }),
      either({ name: 'door/DoorController.java', code: `/** Everything that comes from outside goes through here. */
@RestController
class DoorController {
  private final Door door;

  DoorController(Messenger messenger, @Value("\${menu.url}") String menu, @Value("\${orders.url}") String orders) {
    this.door = new Door(Map.of("menu", menu, "orders", orders), messenger);
  }

  @RequestMapping("/api/{service}/{*path}")
  ResponseEntity<String> pass(@PathVariable String service, @PathVariable String path, HttpServletRequest sent, @RequestBody(required = false) String body) {
    String search = sent.getQueryString() == null ? "" : "?" + sent.getQueryString();
    Answer answer = door.pass(service, path + search, new Request(sent.getMethod(), body, sent.getHeader("X-Request-Id")));
    return ResponseEntity.status(answer.status()).header("X-Request-Id", answer.id()).contentType(MediaType.APPLICATION_JSON).body(answer.body());
  }
}
` }, { name: 'door/app.js', code: `const express = require('express')
const { Door } = require('./door')
const { Messenger } = require('./messenger')

const door = new Door({ menu: process.env.MENU_URL, orders: process.env.ORDERS_URL }, new Messenger())

/** Everything that comes from outside goes through here. */
const app = express()
app.use(express.text({ type: 'application/json' }))
app.all('/api/:service/*path', async (req, res) => {
  const [, , , ...rest] = req.originalUrl.split('/')
  const request = { method: req.method, body: ['GET', 'HEAD'].includes(req.method) ? undefined : req.body, id: req.get('X-Request-Id') }
  const answer = await door.pass(req.params.service, \`/\${rest.join('/')}\`, request)
  res.status(answer.status).set('X-Request-Id', String(answer.id)).type('json').send(answer.body)
})

async function start() {
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}

module.exports = { start }
` }),
    ],
    starter: code(`
class Door {
  private final Map<String, String> addresses;
  private final Messenger messenger;

  Door(Map<String, String> addresses, Messenger messenger) {
    this.addresses = addresses;
    this.messenger = messenger;
  }

  Answer pass(String service, String path, Request request) {
    return messenger.send(addresses.get(service) + path, request);
  }
}
`, `
const { randomUUID } = require('node:crypto')
const { NobodyThere } = require('./messenger')

class Door {
  #addresses
  #messenger

  constructor(addresses, messenger) {
    this.#addresses = addresses
    this.#messenger = messenger
  }

  async pass(service, path, request) {
    return this.#messenger.send(this.#addresses[service] + path, request)
  }
}

module.exports = { Door }
`),
    solution: code(`
class Door {
  private final Map<String, String> addresses;
  private final Messenger messenger;

  Door(Map<String, String> addresses, Messenger messenger) {
    this.addresses = addresses;
    this.messenger = messenger;
  }

  Answer pass(String service, String path, Request request) {
    String id = request.id() != null ? request.id() : UUID.randomUUID().toString();
    String address = addresses.get(service);
    if (address == null || path.startsWith("/internal")) return no(404, "There is nothing here", id);
    try {
      return messenger.send(address + path, request.withId(id));
    } catch (NobodyThere e) {
      return no(503, "Please try again in a moment", id);
    }
  }

  private Answer no(int status, String why, String id) {
    return new Answer(status, "{\\"error\\": \\"" + why + "\\"}", id);
  }
}
`, `
const { randomUUID } = require('node:crypto')
const { NobodyThere } = require('./messenger')

class Door {
  #addresses
  #messenger

  constructor(addresses, messenger) {
    this.#addresses = addresses
    this.#messenger = messenger
  }

  async pass(service, path, request) {
    const id = request.id ?? randomUUID()
    const address = this.#addresses[service]
    if (!address || path.startsWith('/internal')) return no(404, 'There is nothing here', id)
    try {
      return await this.#messenger.send(address + path, { ...request, id })
    } catch (e) {
      if (e instanceof NobodyThere) return no(503, 'Please try again in a moment', id)
      throw e
    }
  }
}

const no = (status, error, id) => ({ status, body: JSON.stringify({ error }), id })

module.exports = { Door }
`),
    hints: [
      'Begin with the number. Everything else needs it, also the answers with 404 and 503.',
      'Look up the address. If there’s none, or if the path begins with `/internal`, you’re done already: 404, without asking anybody.',
      'Then send it, with the number: «`request.withId(id)`¦`{ ...request, id }`». Only `NobodyThere` becomes a 503. A 404 or 500 from a service is an answer, and goes back as it is.',
    ],
    tests: [
      check('It finds the right service', async t => {
        const { menu, orders } = await passing(t)
        t.assert.equal((await t.http('GET', '/api/menu/dishes/7')).body?.from, '7', 'what came back from /api/menu/dishes/7')
        t.assert.equal((await t.http('GET', '/api/menu/dishes?sort=price')).body?.sort, 'price', 'how the menu was asked to sort')
        const { status, body } = await t.http('POST', '/api/orders/orders', { body: { dish: 'Soup' } })
        t.assert.equal([status, body?.dish], [201, 'Soup'], 'the answer to an order through the door, as status and dish,')
        t.assert.equal([menu.calls.length, orders.calls.length], [2, 1], 'how often the menu and the orders were asked')
      }),
      check('It passes on every answer as it is', async t => {
        await passing(t)
        t.assert.equal((await t.http('GET', '/api/menu/nothing')).status, 404, 'the status, if the menu says 404,')
        const { status, body } = await t.http('GET', '/api/menu/broken')
        t.assert.equal([status, body], [500, { error: 'Oh no' }], 'the answer, if the menu says 500,')
      }),
      check('Nobody there means 404 or 503', async t => {
        const { menu } = await passing(t)
        t.assert.equal((await t.http('GET', '/api/director/office')).status, 404, 'the answer if there’s no such service')
        await menu.stop()
        t.assert.equal((await t.http('GET', '/api/menu/dishes/7')).status, 503, 'the answer while the menu is off')
      }),
      check('What’s internal stays inside', async t => {
        const { menu } = await passing(t)
        const { status, body } = await t.http('GET', '/api/menu/internal/prices')
        t.assert.equal([status, body?.cost], [404, undefined], 'the answer to /api/menu/internal/prices from outside')
        t.assert.equal(menu.calls.length, 0, 'how often the menu was asked for something internal')
      }),
      check('Every request has a number', async t => {
        const { menu } = await passing(t)
        const own = await t.http('GET', '/api/menu/dishes/7', { headers: { 'X-Request-Id': 'ann-1' } })
        t.assert.equal([menu.calls[0]?.headers['x-request-id'], own.headers['x-request-id']], ['ann-1', 'ann-1'], 'the number that the menu got, and the one in the answer, for a request that had one already,')
        const [one, two] = [await t.http('GET', '/api/menu/dishes/7'), await t.http('GET', '/api/menu/dishes/7')].map(r => r.headers['x-request-id'])
        if (!one || one === 'null' || one === 'undefined' || one === two) throw new Error(`Two requests without a number should get two different ones, but they got ${one} and ${two}.`)
        t.assert.equal(menu.calls.slice(1).map(c => c.headers['x-request-id']), [one, two], 'the numbers that the menu got for them')
      }),
    ],
    takeaway: 'One door for everybody outside. It knows who is where, gives each request a number, and has no idea about soup.',
  },

  'design-events': {
    mode: 'write', file: either('stock/Shelf.java', 'stock/shelf.js'), services: ['stock'], topics: ['placed', 'low'],
    story: 'After each order, `orders` called the kitchen, the cashier and the mail. Then somebody wanted points for guests who come often. One more call. On Saturday evening, the points were away, and nobody could order anything to eat. Because of points!',
    learn: [
      'Turn it round. `orders` calls nobody. It only says what has **happened**: “order 17 was placed”. That’s an **event**. Who listens to it is none of its business. So the next idea doesn’t change a line in there.',
      'Events go to **Kafka**, into a **topic**. They aren’t gone when somebody has read them. Each group of listeners has a bookmark of its own. If one of them was off, it goes on where it stopped.',
      'Put in the event what others may want to know: which dish, how many, for whom. Otherwise they all come back and ask, and you have your calls again.',
      'It has a price. The guest already has a number, and the kitchen hears of it a moment later. So for a moment, not everybody knows the same. If you can’t live with that, ask instead.',
    ],
    exampleIn: { file: either('orders/Station.java', 'orders/app.js'), given: kafkaFiles('orders') },
    ...lit(`
record Arrived(String train, int track) {}

@RestController
class Station {
  private final KafkaTemplate<String, Object> kafka;

  Station(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/arrivals")
  void arrive(@RequestBody Arrived train) {
    kafka.send("arrived", train.train(), train); ‹1›
    System.out.println("The station has said it once"); ‹1›
  }

  @KafkaListener(topics = "arrived", groupId = "cleaning")
  void clean(Arrived train) {
    System.out.println("Cleaning goes to track " + train.track()); ‹2›
  }

  @KafkaListener(topics = "arrived", groupId = "signs")
  void show(Arrived train) {
    System.out.println(train.train() + " is here"); ‹3›
  }
}
// POST /arrivals {"train": "Train 12", "track": 4}
`, `
const express = require('express')
const { publish, listen } = require('./events')

const app = express()
app.use(express.json())
app.post('/arrivals', async (req, res) => {
  await publish('arrived', req.body.train, req.body) ‹1›
  console.log('The station has said it once') ‹1›
  res.sendStatus(200)
})

async function start() {
  await listen('cleaning', 'arrived', train => {
    console.log(\`Cleaning goes to track \${train.track}\`) ‹2›
  })
  await listen('signs', 'arrived', train => {
    console.log(\`\${train.train} is here\`) ‹3›
  })
  return app.listen(process.env.PORT)
}

module.exports = { start }
// POST /arrivals {"train": "Train 12", "track": 4}
`, on => talk(['station', 'cleaning', 'signs'],
      [on(1), 'A train is here. The station says so once, and goes on with its work.', 'browser -> station: POST /arrivals', 'station => arrived: Train 12', 'browser <- station: 200'],
      [on(2), 'The cleaning team listens. It knows the track, as it’s in the event.', 'cleaning <= arrived: Train 12'],
      [on(3), 'The signs listen, too. Tomorrow, somebody else may. The station won’t notice.', 'signs <= arrived: Train 12'],
    )),
    task: 'Write the `Shelf` of a new service, `stock`. At the beginning, there are 20 × `Soup` and 12 × `Pie`. It listens to `placed`, as the group `stock`. Each event has a `dish` and a `count`: take that many off the shelf. If what’s left drops **below 10** with this order, tell everybody in `low`, with the `dish` as key: `{ dish, left }`. But only once, and not again with every order after that. What isn’t on this shelf doesn’t matter. `left(dish)` says how many are left.',
    given: [
      ...kafkaFiles('stock'),
      either({ name: 'stock/ShelfApi.java', code: `/** Shows what's left, so that we can look. */
@RestController
class ShelfApi {
  private final Shelf shelf;

  ShelfApi(Shelf shelf) {
    this.shelf = shelf;
  }

  @GetMapping("/left/{dish}")
  Map<String, Integer> left(@PathVariable String dish) {
    return Map.of("left", shelf.left(dish));
  }
}
` }, { name: 'stock/app.js', code: `const express = require('express')
const { Shelf } = require('./shelf')

const shelf = new Shelf()

/** Shows what’s left, so that we can look. */
const app = express()
app.get('/left/:dish', (req, res) => res.json({ left: shelf.left(req.params.dish) }))

async function start() {
  await shelf.start()
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}

module.exports = { start }
` }),
    ],
    starter: code(`
record Placed(String dish, int count) {}
record Low(String dish, int left) {}

@Component
class Shelf {
  private final Map<String, Integer> left = new HashMap<>(Map.of("Soup", 20, "Pie", 12));
  private final KafkaTemplate<String, Object> kafka;

  Shelf(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  void hear(Placed order) {
  }

  int left(String dish) {
    return left.getOrDefault(dish, 0);
  }
}
`, `
const { publish, listen } = require('./events')

class Shelf {
  #left = new Map([['Soup', 20], ['Pie', 12]])

  async start() {
  }

  async hear({ dish, count }) {
  }

  left(dish) {
    return this.#left.get(dish) ?? 0
  }
}

module.exports = { Shelf }
`),
    solution: code(`
record Placed(String dish, int count) {}
record Low(String dish, int left) {}

@Component
class Shelf {
  private static final int FEW = 10;

  private final Map<String, Integer> left = new HashMap<>(Map.of("Soup", 20, "Pie", 12));
  private final KafkaTemplate<String, Object> kafka;

  Shelf(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @KafkaListener(topics = "placed", groupId = "stock")
  void hear(Placed order) {
    String dish = order.dish();
    if (!left.containsKey(dish)) return;
    int before = left.get(dish);
    int now = before - order.count();
    left.put(dish, now);
    if (before >= FEW && now < FEW) kafka.send("low", dish, new Low(dish, now));
  }

  int left(String dish) {
    return left.getOrDefault(dish, 0);
  }
}
`, `
const { publish, listen } = require('./events')

const FEW = 10

class Shelf {
  #left = new Map([['Soup', 20], ['Pie', 12]])

  async start() {
    await listen('stock', 'placed', order => this.hear(order))
  }

  async hear({ dish, count }) {
    if (!this.#left.has(dish)) return
    const before = this.#left.get(dish)
    const now = before - count
    this.#left.set(dish, now)
    if (before >= FEW && now < FEW) await publish('low', dish, { dish, left: now })
  }

  left(dish) {
    return this.#left.get(dish) ?? 0
  }
}

module.exports = { Shelf }
`),
    hints: [
      '«Put `@KafkaListener(topics = "placed", groupId = "stock")` above `hear`. Then Spring calls it for every event.¦In `start`, call `listen(\'stock\', \'placed\', order => this.hear(order))`. Then `hear` runs for every event.»',
      'If the dish isn’t on the shelf, just go back. Don’t throw an error: then the same event comes again and again, and all the others wait behind it.',
      'Look at the number before and after. Only one order takes it from “10 or more” to “less than 10”. That’s the moment to «call `kafka.send("low", dish, new Low(dish, now))`¦call `publish(\'low\', dish, { dish, left: now })`».',
    ],
    tests: [
      check('It listens', async t => {
        await placed(t, 1, 'Soup', 3)
        await t.settle()
        t.assert.equal([await left(t, 'Soup'), await left(t, 'Pie')], [17, 12], 'how many soups and pies are left, after somebody has ordered three soups,')
      }),
      check('It speaks up when there are few', async t => {
        await placed(t, 1, 'Pie', 4)
        await t.settle()
        t.assert.equal((await t.events('low')).map(e => [e.key, e.value]), [['Pie', { dish: 'Pie', left: 8 }]], 'what’s in `low` after four of twelve pies are gone')
      }),
      check('Ten are enough', async t => {
        await placed(t, 1, 'Soup', 10)
        await t.settle()
        t.assert.equal((await t.events('low')).length, 0, 'how many events are in `low` while there are exactly ten soups')
        await placed(t, 2, 'Soup', 1)
        await t.settle()
        t.assert.equal((await t.events('low')).map(e => e.value), [{ dish: 'Soup', left: 9 }], 'what’s in `low` after one more')
      }),
      check('But only once', async t => {
        for (const id of [1, 2, 3, 4]) await placed(t, id, 'Pie', 2)
        await t.settle()
        t.assert.equal(await left(t, 'Pie'), 4, 'how many pies are left')
        t.assert.equal((await t.events('low')).length, 1, 'how many events are in `low`, after four orders of two pies,')
      }),
      check('What isn’t on the shelf doesn’t stop it', async t => {
        await placed(t, 1, 'Caviar', 1)
        await placed(t, 1, 'Soup', 2)
        await t.settle()
        t.assert.equal(await left(t, 'Soup'), 18, 'how many soups are left, after somebody has ordered caviar, and then two soups,')
      }),
      check('What was said while it was off isn’t lost', async t => {
        await t.stop('stock')
        await placed(t, 1, 'Soup', 5)
        await t.start('stock')
        await t.settle()
        t.assert.equal(await left(t, 'Soup'), 15, 'how many soups are left, if somebody ordered five while `stock` was off,')
      }),
    ],
    takeaway: 'Say what has happened, once, with everything others need to know. Who listens is up to them.',
  },
}

export default { lessons, build, test }
