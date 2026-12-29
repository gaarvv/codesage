// The build of module 12: a ticket platform. Seats, orders, tickets and a bank, on the morning of a big sale.
import { careful, survives, tidy, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { check, neat } from '../parts.js'
import { given, recover } from './given.js'
import home from './home.js'
import page from './page.js'

// ---- What the checks do ----
let baskets = 0
const wish = more => ({ basket: `basket-${++baskets}`, guest: 'Ann', seats: ['A1', 'A2'], ...more })
/** Orders seats, and gives back the order as the service answers it. */
async function buy(t, more) {
  const { status, body } = await t.http('POST', '/api/orders/orders', { body: wish(more) })
  if (status !== 201) throw new Error(`An order should be answered with 201, but the answer was ${status}${body?.error ? `, “${body.error}”` : ''}`)
  return body
}
async function list(t, url) {
  const { status, body } = await t.http('GET', url)
  if (status !== 200 || !Array.isArray(body)) throw new Error(`GET ${url} should answer 200 with a list, but answered ${status}`)
  return body
}
const money = async (t, card = 'Ann') => (await list(t, '/api/bank/cards')).find(c => c.name === card)?.cents
const orderOf = async (t, id) => (await list(t, '/api/orders/orders')).find(o => o.id === id)
const state = async (t, id) => (await orderOf(t, id))?.state
/** What these seats are: free, held or sold. */
async function seats(t, ...names) {
  const all = await list(t, '/api/seats/hall')
  return names.map(n => all.find(s => s.seat === n)?.state)
}
const payments = async t => (await list(t, '/api/bank/payments')).map(p => p.state)
/** How it ended: the state of the order, the seats A1 and A2, and the money on Ann's card. */
const ending = async (t, id) => ({ state: await state(t, id), seats: await seats(t, 'A1', 'A2'), money: await money(t) })
const BOUGHT = { state: 'done', seats: ['sold', 'sold'], money: 11000 }
const NOTHING = { state: 'refused', seats: ['free', 'free'], money: 20000 }
const hasReason = (t, order) => t.assert.ok(typeof order?.why === 'string' && order.why.trim(), 'A refused order should say why, in `why`. The guest reads that.')
/** Otherwise, the answer that gets lost would be one of ours. */
const asked = (t, who) => { if (!t.calls(who).some(c => c.from === 'orders')) throw new Error(`Somebody ordered two seats, but \`orders\` never asked \`${who}\`.`) }

// ---- The hall alone ----
const TEN = 10 * 60_000
const hall = (t, method, path, body) => t.at('seats').http(method, `/holds/${path}`, body && { body })
async function goes(t, what, ...wanted) {
  const { status, body } = await hall(t, ...wanted)
  if (status !== 204) throw new Error(`${what} should work, but \`seats\` answered ${status}${body?.error ? `, “${body.error}”` : ''}`)
}
async function fails(t, what, ...wanted) {
  const { status } = await hall(t, ...wanted)
  if (status !== 409) throw new Error(`${what} should be refused with 409, but \`seats\` answered ${status}`)
}

// ---- The entrance ----
/** The codes of an order, by seat. */
async function codes(t, id) {
  const all = await list(t, `/api/tickets/tickets/${id}`)
  return Object.fromEntries(all.map(({ seat, code }) => [seat, code]))
}
/** Buys two seats, and waits for the tickets. */
async function withTickets(t, more) {
  const { id } = await buy(t, more)
  await t.settle()
  const own = await codes(t, id)
  if (!Object.keys(own).length) throw new Error(`There are no tickets for order ${id}, whose state is “${await state(t, id)}”. Does \`orders\` say \`sold\`, and does \`tickets\` listen?`)
  return { id, own }
}
const show = async (t, code) => (await t.http('POST', '/api/tickets/entrance', { body: { code } })).status
/** One letter of a stamp is another one. */
const forged = code => `${code.slice(0, -5)}${code.at(-5) === 'A' ? 'B' : 'A'}${code.slice(-4)}`

/** The ticket for A1 that Ann gets, with the secret that’s only there for trying out. */
const A1 = 'QTF8QW5u.eiQanLY2_gVaCs8CdTQv22ZcDIeS5rZql3DCn695YiI'

export default {
  services: ['door', 'seats', 'orders', 'tickets', 'bank'],
  ports: { door: 8080, seats: 8081, orders: 8082, tickets: 8083, bank: 8084 }, // at home
  database: true, // Each service has its own. Java makes its tables from the entities.
  loses: ['tickets'], // Its database can be thrown away beside the page, as soon as the new rule is known.
  page,
  intro: 'On Friday, The Night Trains play in the old engine shed, and today the tickets go on sale. This is the last build of the course, and nearly everything you’ve learned is in it. `seats` knows who has which seat. `orders` leads each order from the first click to the ticket, and `bank` takes the money. `tickets` hears about it, writes codes that nobody can forge, and stands at the entrance. You write the heart of three of them. Nobody may get a seat that’s taken, nobody pays for nothing, and nobody comes in twice.',
  steps: [
    'Start with the `Hall` in `seats`. `hold(order, seats, now)` holds all of these seats for ten minutes, or none of them. A seat can be held if it isn’t sold, and if nobody holds it, or if their time is over, or if it’s the same order again. If one of them can’t, refuse with 409. Let the database look and change in one step, as two people may want A1 at the same moment.',
    '`sell(order, now)` turns what an order holds into sold. If its ten minutes are over, that’s a 409, even if nobody else wants the seats. If the same order comes again after it was sold, that’s fine. `release(order)` lets go of what this order holds, but never of what’s sold.',
    'Then the `OrderDesk` in `orders`. `goOn(order)` leads an order from state to state: `open`, `held`, `paid`, `done`. First hold the seats, then take the money, then sell the seats. Save the state after each step. If somebody has no answer, let `NoAnswer` pass: the `Worker` calls `goOn` again in two seconds, also after a restart.',
    'Each step can be a no. If the seats are gone, the order is `refused`. If there’s no money on the card, let go of the seats first. And if the ten minutes were over before the money came, give the money back. Write down in `why` what the guest should read.',
    'Before an order is `done`, tell everybody, in `sold`: `{ order, guest, seats }`, with the number of the order as key. «Wait until Kafka has it, with `.join()`.¦Wait until Kafka has it, with `await`.» If you say `done` first and die, nobody ever makes the tickets.',
    'The `TicketOffice` in `tickets` listens to `sold`, as the group `tickets`. It writes one ticket for each seat, with a code from `codes`. The same event may come twice.',
    '`enter(code)` is for the people at the entrance. `codes.read(code)` tells you whose seat it is, or refuses. Then the seat goes into `inside`. If it’s in there already, somebody has come in with this ticket before, and that’s a 409. If not, tell everybody, in `entered`: `{ seat }`, with the seat as key. The screen in the hall counts the guests with it.',
    'Then try to break it. Buy with the bank off. Switch `tickets` off, and buy. And show the same ticket twice.',
  ],
  given,
  adds: either({
    'seats/Hall.java': `interface Seats extends JpaRepository<Seat, String> {
  List<Seat> findAllByOrderByName();

  // Your own changes go here, each with @Modifying and @Query.
}

/** Knows who has which seat. An order gets all of its seats, or none. */
@Service
class Hall {
  private static final long HOLD = 10 * 60 * 1000; // milliseconds

  private final Seats seats;

  Hall(Seats seats) {
    this.seats = seats;
  }

  void hold(long order, List<String> names, long now) {
  }

  void sell(long order, long now) {
  }

  void release(long order) {
  }
}
`,
    'orders/OrderDesk.java': `/** Leads an order from the first click to the ticket. */
@Service
class OrderDesk {
  private final Orders orders;
  private final SeatsClient seats;
  private final BankClient bank;
  private final KafkaTemplate<String, Object> kafka;

  OrderDesk(Orders orders, SeatsClient seats, BankClient bank, KafkaTemplate<String, Object> kafka) {
    this.orders = orders;
    this.seats = seats;
    this.bank = bank;
    this.kafka = kafka;
  }

  /** Goes on from where it is, as far as it gets. */
  void goOn(Order order) {
  }
}
`,
    'tickets/TicketOffice.java': `/** Writes the tickets, and knows who is inside. */
@Service
class TicketOffice {
  private final Tickets tickets;
  private final Guests inside;
  private final Codes codes;
  private final KafkaTemplate<String, Object> kafka;

  TicketOffice(Tickets tickets, Guests inside, Codes codes, KafkaTemplate<String, Object> kafka) {
    this.tickets = tickets;
    this.inside = inside;
    this.codes = codes;
    this.kafka = kafka;
  }

  // Listen to \`sold\`.

  /** Lets somebody in, once. Gives back what the code says. */
  Pass enter(String code) {
    throw new Refusal(HttpStatus.NOT_IMPLEMENTED, "The entrance is still closed");
  }
}
`,
  }, {
    'seats/hall.js': `const { Refusal } = require('./refusal')

const HOLD = 10 * 60 * 1000 // milliseconds

/** Knows who has which seat. An order gets all of its seats, or none. */
class Hall {
  #transaction

  /** \`transaction\` does all or nothing: this.#transaction(async one => { await one.query('…') }) */
  constructor(transaction) {
    this.#transaction = transaction
  }

  async hold(order, names, now) {
  }

  async sell(order, now) {
  }

  async release(order) {
  }
}

module.exports = { Hall }
`,
    'orders/order-desk.js': `const { publish } = require('./events')

/** Leads an order from the first click to the ticket. */
class OrderDesk {
  #orders
  #seats
  #bank

  constructor(orders, seats, bank) {
    this.#orders = orders
    this.#seats = seats
    this.#bank = bank
  }

  /** Goes on from where it is, as far as it gets. */
  async goOn(order) {
  }
}

module.exports = { OrderDesk }
`,
    'tickets/ticket-office.js': `const { listen, publish } = require('./events')
const { Refusal } = require('./refusal')

/** Writes the tickets, and knows who is inside. */
class TicketOffice {
  #db
  #codes

  constructor(db, codes) {
    this.#db = db
    this.#codes = codes
  }

  async start() {
    // Listen to \`sold\`.
  }

  /** Lets somebody in, once. Gives back { seat, guest }. */
  async enter(code) {
    throw new Refusal(501, 'The entrance is still closed')
  }
}

module.exports = { TicketOffice }
`,
  }),
  solution: either({
    'seats/Hall.java': `interface Seats extends JpaRepository<Seat, String> {
  List<Seat> findAllByOrderByName();

  /** Gives back how many seats it got. It looks and changes in one step, so nobody can come in between. */
  @Modifying
  @Query("""
      update Seat s set s.orderId = :order, s.heldUntil = :until
      where s.name in :names and s.sold = false and (s.orderId is null or s.orderId = :order or s.heldUntil <= :now)""")
  int hold(@Param("order") long order, @Param("names") List<String> names, @Param("until") long until, @Param("now") long now);

  @Modifying
  @Query("update Seat s set s.sold = true where s.orderId = :order and s.heldUntil > :now")
  int sell(@Param("order") long order, @Param("now") long now);

  @Modifying
  @Query("update Seat s set s.orderId = null, s.heldUntil = 0 where s.orderId = :order and s.sold = false")
  void release(@Param("order") long order);

  boolean existsByOrderIdAndSoldTrue(long order);
}

/** Knows who has which seat. An order gets all of its seats, or none. */
@Service
class Hall {
  private static final long HOLD = 10 * 60 * 1000; // milliseconds

  private final Seats seats;

  Hall(Seats seats) {
    this.seats = seats;
  }

  /** If it throws, the transaction gives back what it got so far. */
  @Transactional
  void hold(long order, List<String> names, long now) {
    if (seats.hold(order, names, now + HOLD, now) < names.size()) throw new Refusal(HttpStatus.CONFLICT, "Somebody else has one of these seats");
  }

  @Transactional
  void sell(long order, long now) {
    if (seats.sell(order, now) > 0 || seats.existsByOrderIdAndSoldTrue(order)) return;
    throw new Refusal(HttpStatus.CONFLICT, "The ten minutes are over");
  }

  @Transactional
  void release(long order) {
    seats.release(order);
  }
}
`,
    'orders/OrderDesk.java': `/** What has happened, with everything that a ticket needs. */
record Sold(long order, String guest, List<String> seats) {}

/** Leads an order from the first click to the ticket. */
@Service
class OrderDesk {
  private final Orders orders;
  private final SeatsClient seats;
  private final BankClient bank;
  private final KafkaTemplate<String, Object> kafka;

  OrderDesk(Orders orders, SeatsClient seats, BankClient bank, KafkaTemplate<String, Object> kafka) {
    this.orders = orders;
    this.seats = seats;
    this.bank = bank;
    this.kafka = kafka;
  }

  /** Goes on from where it is, as far as it gets. Each step can be done twice without any harm. */
  void goOn(Order order) {
    if (order.getState().equals("open")) hold(order);
    if (order.getState().equals("held")) pay(order);
    if (order.getState().equals("paid")) finish(order);
  }

  private void hold(Order order) {
    if (seats.hold(order)) save(order, "held");
    else refuse(order, "Somebody was faster. Please pick other seats.");
  }

  private void pay(Order order) {
    if (bank.pay(order)) {
      save(order, "paid");
      return;
    }
    seats.release(order);
    refuse(order, "There isn't enough money on this card.");
  }

  private void finish(Order order) {
    if (!seats.sell(order)) {
      bank.refund(order);
      refuse(order, "The bank took more than ten minutes, and your seats are gone. You have your money back.");
      return;
    }
    kafka.send("sold", String.valueOf(order.getId()), new Sold(order.getId(), order.getGuest(), order.getSeats())).join();
    save(order, "done"); // Only now. Whoever dies before this line says it once more.
  }

  private void refuse(Order order, String why) {
    order.setWhy(why);
    save(order, "refused");
  }

  private void save(Order order, String state) {
    order.setState(state);
    orders.save(order);
  }
}
`,
    'tickets/TicketOffice.java': `/** What the tickets have to know about an order. */
record Sold(long order, String guest, List<String> seats) {}

record Entered(String seat) {}

/** Writes the tickets, and knows who is inside. */
@Service
class TicketOffice {
  private final Tickets tickets;
  private final Guests inside;
  private final Codes codes;
  private final KafkaTemplate<String, Object> kafka;

  TicketOffice(Tickets tickets, Guests inside, Codes codes, KafkaTemplate<String, Object> kafka) {
    this.tickets = tickets;
    this.inside = inside;
    this.codes = codes;
    this.kafka = kafka;
  }

  /** If it comes twice, the same tickets are written once more. */
  @KafkaListener(topics = "sold", groupId = "tickets")
  void hear(Sold sold) {
    for (String seat : sold.seats()) {
      tickets.save(new Ticket(seat, sold.order(), sold.guest(), codes.write(new Pass(seat, sold.guest()))));
    }
  }

  /** Lets somebody in, once. Gives back what the code says. */
  Pass enter(String code) {
    Pass pass = codes.read(code);
    try {
      inside.save(new Inside(pass.seat()));
    } catch (DataIntegrityViolationException e) {
      throw new Refusal(HttpStatus.CONFLICT, "Somebody has come in with this ticket already");
    }
    kafka.send("entered", pass.seat(), new Entered(pass.seat())).join();
    return pass;
  }

  /** We've said that ourselves. If our table is ever lost, we hear it from here. */
  @KafkaListener(topics = "entered", groupId = "tickets")
  void remember(Entered guest) {
    if (!inside.existsById(guest.seat())) inside.save(new Inside(guest.seat()));
  }
}
`,
  }, {
    'seats/hall.js': `const { Refusal } = require('./refusal')

const HOLD = 10 * 60 * 1000 // milliseconds

/** Knows who has which seat. An order gets all of its seats, or none. */
class Hall {
  #transaction

  /** \`transaction\` does all or nothing: this.#transaction(async one => { await one.query('…') }) */
  constructor(transaction) {
    this.#transaction = transaction
  }

  /** It looks and changes in one step, so nobody can come in between. If it throws, everything is undone. */
  async hold(order, names, now) {
    await this.#transaction(async one => {
      const { rowCount } = await one.query(
        \`UPDATE seats SET order_id = $1, held_until = $3
         WHERE name = ANY($2) AND NOT sold AND (order_id IS NULL OR order_id = $1 OR held_until <= $4)\`,
        [order, names, now + HOLD, now],
      )
      if (rowCount < names.length) throw new Refusal(409, 'Somebody else has one of these seats')
    })
  }

  async sell(order, now) {
    await this.#transaction(async one => {
      await one.query('UPDATE seats SET sold = true WHERE order_id = $1 AND held_until > $2', [order, now])
      const { rowCount } = await one.query('SELECT name FROM seats WHERE order_id = $1 AND sold', [order])
      if (!rowCount) throw new Refusal(409, 'The ten minutes are over')
    })
  }

  async release(order) {
    await this.#transaction(one => one.query('UPDATE seats SET order_id = NULL, held_until = 0 WHERE order_id = $1 AND NOT sold', [order]))
  }
}

module.exports = { Hall }
`,
    'orders/order-desk.js': `const { publish } = require('./events')

/** Leads an order from the first click to the ticket. */
class OrderDesk {
  #orders
  #seats
  #bank

  constructor(orders, seats, bank) {
    this.#orders = orders
    this.#seats = seats
    this.#bank = bank
  }

  /** Goes on from where it is, as far as it gets. Each step can be done twice without any harm. */
  async goOn(order) {
    if (order.state === 'open') await this.#hold(order)
    if (order.state === 'held') await this.#pay(order)
    if (order.state === 'paid') await this.#finish(order)
  }

  async #hold(order) {
    if (await this.#seats.hold(order)) await this.#save(order, 'held')
    else await this.#refuse(order, 'Somebody was faster. Please pick other seats.')
  }

  async #pay(order) {
    if (await this.#bank.pay(order)) return this.#save(order, 'paid')
    await this.#seats.release(order)
    await this.#refuse(order, 'There isn’t enough money on this card.')
  }

  async #finish(order) {
    if (!(await this.#seats.sell(order))) {
      await this.#bank.refund(order)
      return this.#refuse(order, 'The bank took more than ten minutes, and your seats are gone. You have your money back.')
    }
    // What has happened, with everything that a ticket needs.
    await publish('sold', order.id, { order: order.id, guest: order.guest, seats: order.seats })
    await this.#save(order, 'done') // Only now. Whoever dies before this line says it once more.
  }

  async #refuse(order, why) {
    order.why = why
    await this.#save(order, 'refused')
  }

  async #save(order, state) {
    order.state = state
    await this.#orders.save(order)
  }
}

module.exports = { OrderDesk }
`,
    'tickets/ticket-office.js': `const { listen, publish } = require('./events')
const { Refusal } = require('./refusal')

/** Writes the tickets, and knows who is inside. */
class TicketOffice {
  #db
  #codes

  constructor(db, codes) {
    this.#db = db
    this.#codes = codes
  }

  async start() {
    await listen('tickets', 'sold', sold => this.hear(sold))
    // We say that ourselves. If our table is ever lost, we hear it from here.
    await listen('tickets', 'entered', ({ seat }) => this.#mark(seat))
  }

  /** If it comes twice, the tickets are there already. */
  async hear({ order, guest, seats }) {
    for (const seat of seats) {
      await this.#db.query('INSERT INTO tickets VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [seat, order, guest, this.#codes.write({ seat, guest })])
    }
  }

  /** Lets somebody in, once. Gives back { seat, guest }. */
  async enter(code) {
    const pass = this.#codes.read(code)
    if (!(await this.#mark(pass.seat))) throw new Refusal(409, 'Somebody has come in with this ticket already')
    await publish('entered', pass.seat, { seat: pass.seat })
    return pass
  }

  /** Gives back whether this seat is new in here. */
  async #mark(seat) {
    const { rowCount } = await this.#db.query('INSERT INTO inside VALUES ($1) ON CONFLICT DO NOTHING', [seat])
    return rowCount === 1
  }
}

module.exports = { TicketOffice }
`,
  }),
  hints: [
    'All or none: change all seats with one `UPDATE`, and count how many it has changed. «A `@Modifying` query gives back that number. With `@Transactional` above `hold`, everything is undone if you throw.¦`rowCount` has that number. If you throw inside of `transaction`, everything is undone.» If it’s fewer than you wanted, somebody else has one of them. What may be changed stands in the `WHERE`: not sold, and either nobody has it, or this same order, or their time is over.',
    'Write `goOn` as three questions, one below the other: is it `open`, is it `held`, is it `paid`? Each of them does one step, and saves the next state. So an order that comes in for the second time begins at the right place by itself. Every way out ends with `refused` and a `why`.',
    'At the entrance, don’t look first and write then. Two people with the same ticket can stand at two doors. «`inside.save(new Inside(seat))` throws a `DataIntegrityViolationException` if the seat is in there already.¦`INSERT INTO inside … ON CONFLICT DO NOTHING` changes one row, or none if the seat is in there already.» And if the table is lost one day, who still knows who’s inside? You’ve told everybody.',
  ],
  checks: [
    ...works(
      check('Two seats, paid and sold', async t => {
        const made = await buy(t)
        t.assert.equal(made.state, 'done', 'the state of the order in the answer')
        t.assert.equal(await ending(t, made.id), BOUGHT, 'the state, the seats A1 and A2, and the money on Ann’s card')
      }),
      check('Somebody was faster', async t => {
        await buy(t)
        const made = await buy(t, { guest: 'Ben', seats: ['A3', 'A2'] })
        t.assert.equal([made.state, ...await seats(t, 'A2', 'A3')], ['refused', 'sold', 'free'], 'the state of Ben’s order for A3 and A2, when Ann had A2, and then those two seats,')
        hasReason(t, made)
        t.assert.equal(t.calls('bank', 'POST /payments').length, 1, 'how often somebody had to pay')
      }),
      check('Ben hasn’t got enough money', async t => {
        const made = await buy(t, { guest: 'Ben' })
        t.assert.equal([made.state, ...await seats(t, 'A1', 'A2')], ['refused', 'free', 'free'], 'the state of Ben’s order, and the seats A1 and A2 after that,')
        hasReason(t, made)
      }),
      check('Everybody hears of it', async t => {
        const { id } = await buy(t)
        t.assert.equal((await t.events('sold')).map(e => [e.key, e.value]), [[String(id), { order: id, guest: 'Ann', seats: ['A1', 'A2'] }]], 'the events in `sold`, each with its key,')
      }),
      check('A ticket for each seat', async t => {
        const { own } = await withTickets(t)
        t.assert.equal(Object.keys(own), ['A1', 'A2'], 'the seats on Ann’s tickets')
        t.assert.equal([await show(t, own.A1), await show(t, own.A2)], [200, 200], 'what the entrance says to both of them')
        t.assert.equal(await list(t, '/api/tickets/inside'), ['A1', 'A2'], 'who is inside')
      }),
      check('Nobody comes in twice', async t => {
        const { own } = await withTickets(t)
        t.assert.equal([await show(t, own.A1), await show(t, own.A1), await show(t, own.A2)], [200, 409, 200], 'what the entrance says to A1, to A1 once more, and to A2,')
        t.assert.equal((await t.events('entered')).map(e => [e.key, e.value?.seat]), [['A1', 'A1'], ['A2', 'A2']], 'the events in `entered`, with their keys and seats,')
      }),
      check('Two doors, one ticket', async t => {
        const { own } = await withTickets(t)
        const both = await Promise.all([show(t, own.A1), show(t, own.A1)])
        t.assert.equal(both.sort(), [200, 409], 'what two doors say, when the same ticket is shown at both of them at the same moment,')
      }),
      check('A forged ticket', async t => {
        const { own } = await withTickets(t)
        t.assert.equal([await show(t, forged(own.A1)), await show(t, 'let.me.in'), await list(t, '/api/tickets/inside')], [400, 400, []], 'what the entrance says to two forged tickets, and who is inside after that,')
      }),
    ),
    ...careful(
      check('A hold ends by itself', async t => {
        await goes(t, 'Holding A1 for order 77', 'PUT', '77', { seats: ['A1'] })
        await fails(t, 'Holding A1 for order 78, while order 77 has it,', 'PUT', '78', { seats: ['A1'] })
        await goes(t, 'Holding A1 again for the same order', 'PUT', '77', { seats: ['A1'] })
        await t.forward(TEN + 1000)
        t.assert.equal(await seats(t, 'A1'), ['free'], 'the state of A1, ten minutes later,')
        await fails(t, 'Selling A1 to order 77, after its time was over,', 'POST', '77/sell')
        await goes(t, 'Holding A1 for order 78, after the time of order 77 was over,', 'PUT', '78', { seats: ['A1'] })
        await goes(t, 'Letting go of whatever order 77 still has', 'DELETE', '77')
        t.assert.equal(await seats(t, 'A1'), ['held'], 'the state of A1, which order 78 holds, after order 77 has let go,')
      }),
      check('All of them, or none', async t => {
        await goes(t, 'Holding B2 for order 77', 'PUT', '77', { seats: ['B2'] })
        await fails(t, 'Holding B1, B2 and B3 for order 78, while order 77 has B2,', 'PUT', '78', { seats: ['B1', 'B2', 'B3'] })
        t.assert.equal(await seats(t, 'B1', 'B2', 'B3'), ['free', 'held', 'free'], 'the seats B1, B2 and B3 after that')
      }),
      check('Sold is sold', async t => {
        await goes(t, 'Holding A1 for order 77', 'PUT', '77', { seats: ['A1'] })
        await goes(t, 'Selling it', 'POST', '77/sell')
        await goes(t, 'Letting go of what order 77 still holds', 'DELETE', '77')
        t.assert.equal(await seats(t, 'A1'), ['sold'], 'the state of A1, after it was sold, and the same order has let go of everything,')
        await goes(t, 'Selling it again to the same order', 'POST', '77/sell')
        await t.forward(TEN + 1000)
        await fails(t, 'Holding a seat that was sold more than ten minutes ago', 'PUT', '78', { seats: ['A1'] })
        await fails(t, 'Selling something to order 79, which holds nothing,', 'POST', '79/sell')
      }),
      ...[['bank', 'The bank’s answer gets lost'], ['seats', 'The answer of `seats` gets lost']].map(([who, name]) => check(name, async t => {
        t.lose(who, 1)
        const { id } = await buy(t)
        asked(t, who)
        await t.forward(3000)
        t.assert.equal(await ending(t, id), BOUGHT, `how it ended, three seconds after an answer of \`${who}\` got lost,`)
        t.assert.equal(await payments(t), ['paid'], 'the payments that the bank knows')
      })),
      ...[[{ asking: 'seats', method: 'PUT' }, 'while it holds the seats'], [{ asking: 'bank' }, 'while Ann pays'], [{ asking: 'seats', method: 'POST' }, 'while it sells the seats']].map(([plan, when]) => check(`\`orders\` dies ${when}`, async t => {
        t.dies('orders', plan)
        await t.http('POST', '/api/orders/orders', { body: wish() })
        await t.start('orders')
        await t.forward(3000)
        t.assert.equal(await ending(t, 1), BOUGHT, `how it ended, when \`orders\` died ${when}, and started again,`)
      })),
      check('`orders` dies before it can tell anybody', async t => {
        t.dies('orders', { telling: 'sold' })
        await t.http('POST', '/api/orders/orders', { body: wish() })
        await t.start('orders')
        await t.forward(3000)
        await t.settle()
        t.assert.equal([await state(t, 1), Object.keys(await codes(t, 1))], ['done', ['A1', 'A2']], 'the state of the order, and the seats on its tickets, when `orders` died just before it said `sold`, and started again,')
      }),
      check('The bank is away for eleven minutes', async t => {
        await t.stop('bank')
        const { id } = await buy(t)
        t.assert.equal([await state(t, id), ...await seats(t, 'A1', 'A2')], ['held', 'held', 'held'], 'the state of the order and of its seats, while the bank is off,')
        await t.forward(TEN + 60_000)
        await goes(t, 'Holding A1 for order 77, after Ann’s ten minutes,', 'PUT', '77', { seats: ['A1'] })
        await t.start('bank')
        await t.forward(3000)
        const order = await orderOf(t, id)
        t.assert.equal([order?.state, await money(t), ...await seats(t, 'A1', 'A2')], ['refused', 20000, 'held', 'free'], 'the state of Ann’s order, the money on her card, and the seats A1 and A2, when somebody else had A1 before the bank came back,')
        hasReason(t, order)
      }),
      check('The refund gets stuck', async t => {
        await t.stop('bank')
        const { id } = await buy(t)
        await t.forward(TEN + 60_000)
        t.dies('orders', { asking: 'bank', path: '/payments/' })
        await t.start('bank')
        await t.forward(3000)
        await t.start('orders')
        await t.forward(3000)
        t.assert.equal(await ending(t, id), NOTHING, 'how it ended, when the bank came back too late, and `orders` died while it gave the money back,')
        t.assert.equal(await payments(t), ['refunded'], 'the payments that the bank knows')
      }),
      check('`tickets` is away for a while', async t => {
        await t.stop('tickets')
        const { id } = await buy(t)
        t.assert.equal(await state(t, id), 'done', 'the state of the order, while `tickets` is off,')
        await t.start('tickets')
        await t.settle()
        t.assert.equal(Object.keys(await codes(t, id)), ['A1', 'A2'], 'the seats on Ann’s tickets, after `tickets` was switched on again,')
      }),
      check('The same event twice', async t => {
        const { id, own } = await withTickets(t)
        await show(t, own.A1)
        const upset = await t.again('tickets', 'sold')
        if (upset) throw new Error(`When \`sold\` came twice, \`tickets\` didn’t get past it. ${upset}`)
        t.assert.equal(await codes(t, id), own, 'Ann’s codes, after the same event came once more,')
        t.assert.equal([await show(t, own.A1), await show(t, own.A2)], [409, 200], 'what the entrance says to A1, who’s inside already, and to A2, after the same event came once more,')
      }),
    ),
    ...survives(
      check('The codes stay the same', async t => {
        const { id, own } = await withTickets(t)
        await t.wipe('tickets')
        t.assert.equal(await codes(t, id), own, 'Ann’s codes, after `tickets` has lost its data, and everything was told again,')
        t.assert.equal([await show(t, own.A1), await show(t, own.A2)], [200, 200], 'what the entrance says to both of them')
      }),
      check('Whoever is inside stays inside', async t => {
        const { own } = await withTickets(t)
        await show(t, own.A1)
        await t.settle()
        await t.wipe('tickets')
        t.assert.equal(await list(t, '/api/tickets/inside'), ['A1'], 'who is inside, after `tickets` has lost its data,')
        t.assert.equal([await show(t, own.A1), await show(t, own.A2)], [409, 200], 'what the entrance says to A1, who had come in before that, and to A2,')
      }),
      check('In any order', async t => {
        // Nobody promises that two topics are heard in the order in which things happened.
        await t.tell('entered', 'A1', { seat: 'A1' })
        await t.settle()
        const { own } = await withTickets(t)
        t.assert.equal([await show(t, own.A1), await show(t, own.A2)], [409, 200], 'what the entrance says to A1 and A2, when `tickets` had heard that A1 is inside before it heard that A1 is sold,')
      }),
    ),
    ...tidy(
      ['The database decides who gets a seat', (all, own) => { const text = own[Object.keys(own).find(f => /hall/i.test(f))] ?? ''; return /FOR UPDATE|PESSIMISTIC_WRITE/i.test(text) || /\bupdate\s+seats?\b[^;`]*?\bset\b[^;`]*?\bwhere\b[^;`]*?(?:held_?until|order_?id)/i.test(text) }, 'If you look first and write then, two people can both see that A1 is free. Put the condition into the `WHERE` of the `UPDATE`. Then the second one changes nothing.'],
      ['A code has nothing random in it', (all, own) => !/randomUUID|Math\.random|\bRandom\b|currentTimeMillis|nanoTime|Date\.now|Instant\.now|new Date/.test(own[Object.keys(own).find(f => /ticket-?office/i.test(f))] ?? ''), 'There’s something random or a time in the `TicketOffice`. A code has to come from the seat and the guest alone. Otherwise, the ticket in Ann’s pocket is worthless as soon as you have to write it again.'],
      ['Nobody asks the bank but the desk', (all, own) => !/bank/i.test([...Object.entries(own)].filter(([f]) => !/order-?desk/i.test(f)).map(([, text]) => text).join('\n')), 'Only `orders` should know that there’s a bank. `seats` and `tickets` have nothing to do with money.'],
    ),
    ...neat(
      check('Nobody is asked too often', async t => {
        await buy(t)
        await t.forward(3000)
        t.assert.equal([t.calls('seats', 'PUT').length, t.calls('bank', 'POST').length, t.calls('seats', 'POST').length], [1, 1, 1], 'how often `orders` asked for a hold, for the money and for the sale, when everything went well,')
      }),
    ),
  ],
  rule: {
    name: 'All data is gone',
    story: 'Friday, 19:40. Half of the people are inside, the others stand in line. Somebody deletes the wrong database, and it’s the one of `tickets`. There’s a backup from last night, but that’s no help. Then somebody says: “Isn’t all of it still in Kafka?” The operations people have a script for that, `recover.sh`. It makes an empty database, and lets `tickets` hear every event from the beginning. The tickets in people’s pockets have to stay good, and whoever is inside can’t come in again. Does your code know enough after that?',
    files: recover,
  },
  home,
  // What's asked when it runs with Docker. A GET may need a moment, as events take one.
  live: [
    ['GET /api/seats/hall', undefined, 200, '"state":"free"'],
    ['GET /api/orders/orders', undefined, 200, '[]'],
    ['GET /api/tickets/inside', undefined, 200, '[]'],
    ['GET /api/bank/cards', undefined, 200, '"cents":20000'],
    ['POST /api/orders/orders', { basket: 'a', guest: 'Ann', seats: ['A1', 'A2'] }, 201, '"state":"done"'],
    ['POST /api/orders/orders', { basket: 'a', guest: 'Ann', seats: ['A1', 'A2'] }, 201, '"id":1'],
    ['POST /api/orders/orders', { basket: 'b', guest: 'Ben', seats: ['A2'] }, 201, 'faster'],
    ['POST /api/orders/orders', { basket: 'c', guest: 'Ben', seats: ['B1'] }, 201, 'money'],
    ['GET /api/bank/cards', undefined, 200, '"cents":11000'],
    ['GET /api/tickets/tickets/1', undefined, 200, '"seat":"A2"'],
    ['POST /api/tickets/entrance', { code: 'QTF8QW5u.aaaa' }, 400, 'our tickets'],
    ['POST /api/tickets/entrance', { code: A1 }, 200, 'Ann'],
    ['stop tickets'],
    ['POST /api/orders/orders', { basket: 'd', guest: 'Ann', seats: ['C4'] }, 201, '"state":"done"'],
    ['start tickets'],
    ['stop bank'],
    ['POST /api/orders/orders', { basket: 'e', guest: 'Ann', seats: ['D5'] }, 201, '"state":"held"'],
    ['start bank'],
    ['GET /api/seats/hall', undefined, 200, '"seat":"D5","state":"sold"'],
    // The database of `tickets` is lost, and comes back.
    ['sh tickets/recover.sh'],
    ['GET /api/tickets/inside', undefined, 200, '["A1"]'],
    ['GET /api/tickets/tickets/1', undefined, 200, A1],
    ['POST /api/tickets/entrance', { code: A1 }, 409, 'already'],
  ],
  interview: [
    ['Walk me through it. What happens from the click to the ticket?', '`orders` writes the order down first, so that it’s still there if anything breaks. Then it holds the seats, takes the money, and turns the hold into a sale. After that, it says “sold”, and `tickets` writes one signed code for each seat. The guest waits for the first three, as each of them can be a no. For the ticket, nobody has to wait: if `tickets` is down, it comes later.'],
    ['Why do you hold the seats before you take the money, and not after?', 'Because the hold often fails, and it costs nothing to undo. If I took the money first, half of the people would get a refund a minute later, and that’s the worst thing that can happen to them. The ten minutes are there for a bank that’s slow. If it takes even longer, the seats go to somebody else, and Ann gets her money back.'],
    ['Would you use Redis for the seats?', 'Not to begin with. There are 40 seats here, and 20,000 in a big hall. Each is sold once, and one database can do that in a few seconds. With Redis, there’d be two places that know who has A1, and they could disagree. I’d use it for the picture of the hall, which a million people look at. That one may be a few seconds old, as the database checks each seat again when somebody buys it.'],
    ['A million people come at ten o’clock. What breaks first?', 'The database of `seats`, because everybody wants to see the hall, and to hold a seat. So in front of all this, there’s a waiting room, which lets in only as many as the database can take. The picture of the hall comes from a cache. The rest hardly notices: there are only 20,000 sales, and events wait in line by themselves.'],
    ['Who may come in while `tickets` hears everything again?', 'Good question. For a few seconds, it doesn’t know yet that A1 is inside, and would let somebody in with a copy of that ticket. So `/ready` should say no until it has caught up. Kafka tells me how far behind a group is. If people stand in the rain, I’d rather let them in, and take the risk of two copies. But somebody has to decide that, and not find out by accident.'],
    ['How long does Kafka keep all this?', 'A week, if nobody says anything else, and then this plan wouldn’t work any more. Here, it’s set to keep everything. For `entered`, only the last event for each key matters, so I could let Kafka throw away older ones with the same key. That’s called compaction. And I’d still make backups: whoever deletes one database can also delete a topic.'],
    ['The database says that A1 is inside, but `entered` was never sent. Can that happen?', 'Yes, if `tickets` dies between the two. Nobody notices, until the table is lost one day, and then A1 can come in twice. An outbox closes that gap: the event goes into the same transaction, and somebody sends it later. For a concert, I’d live with it. For money, I wouldn’t.'],
    ['The secret for the stamps ends up on the internet. What now?', 'Then everybody can print tickets. I need a new secret, but the old tickets were made with the old one. So the code should say which key it was made with. For a while, I accept both, but the old one only for seats that are in my table. Everybody gets a new code by mail. And the next secret lives in a vault, and not in a settings file.'],
    ['How do you find out why Ann hasn’t got her ticket?', 'With the number of her order. It’s in the key of the event, and in every line of the logs. I see how far the order is, whether “sold” was said, and whether `tickets` is behind. If each request also carries an id through all services, I see on one picture where the time went. And I don’t want to hear it from Ann: if an order is open for more than a minute, somebody should get a call.'],
    ['What would you do differently for a concert with free seating?', 'Then there are no seats, only a number, and everybody wants to change that one row. A single row can take a few hundred changes a second, and then they wait for each other. So I’d split it up into ten counters with 2,000 tickets each. Or I count in Redis, which does it one after the other anyway, and write down each sale in the database. Everything else stays as it is.'],
  ],
  takeaway: 'Ask, count, draw, dig, and then break it yourself. You’ve built a system in which any part can go down, and in the end everybody has either their seat or their money.',
}
