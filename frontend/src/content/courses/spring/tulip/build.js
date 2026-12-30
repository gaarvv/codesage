// The build of module 8: a small stock exchange. A second one, in JavaScript, gets the same orders, and
// both must agree on every trade and every cent.
import { asks, careful, step, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const NAMES = ['Ada', 'Bo', 'Cleo', 'Dev']
const show = v => JSON.stringify(v)
const euros = cents => (cents / 100).toFixed(2)
const joins = (name, cents, want) => ['POST /api/traders', { send: { name, cents }, status: 201, ...want }]
const lists = (founder, want, shares = 100, symbol = 'TULP') => ['POST /api/listings', { send: { symbol, name: `The ${symbol} company`, founder, shares }, status: 201, ...want }]
const sends = (side, trader, shares, cents, want, more) => ['POST /api/orders', { send: { trader, symbol: 'TULP', side, shares, ...(cents && { cents }), ...more }, status: 201, ...want }]
const buy = (...order) => sends('BUY', ...order)
const sell = (...order) => sends('SELL', ...order)
const is = (state, remaining) => ({ has: { state, remaining } })
const takesBack = (id, want) => [`DELETE /api/orders/${id}`, want]
/** Ada, Bo and Cleo have 1,000 euros each, and Bo has 100 shares of TULP as well. */
const OPEN = [joins('Ada', 100000), joins('Bo', 100000), joins('Cleo', 100000), lists(2)]

/** What somebody has: money that's free, money that's set aside, and the same for shares. */
const has = (id, cash, cashHeld, free = 0, held = 0) => [`GET /api/traders/${id}`, { that: ({ body }) => purse(NAMES[id - 1], body, { cash, cashHeld, shares: free + held ? [{ symbol: 'TULP', free, held }] : [] }) }]
function purse(name, got, want) {
  if (got?.cash !== want.cash || got?.cashHeld !== want.cashHeld) return `${name} should have ${euros(want.cash)} free and ${euros(want.cashHeld)} set aside, but has ${euros(got?.cash)} and ${euros(got?.cashHeld)}.`
  if (show(sorted(got.shares)) === show(sorted(want.shares))) return null
  const [mine, yours] = [want.shares, got.shares ?? []].map(l => l.map(s => `${s.free} ${s.symbol} free and ${s.held} set aside`).join(', ') || 'no shares')
  return `${name} should have ${mine}, but has ${yours}.`
}
const sorted = shares => shares?.map(({ symbol, free, held }) => [symbol, free, held])
const level = ([cents, shares, orders = 1]) => ({ cents, shares, orders })
const book = (bids, asks) => ['GET /api/book/TULP', { body: { symbol: 'TULP', bids: bids.map(level), asks: asks.map(level) } }]
/** The trades as [shares, cents, buyer, seller], the newest first. */
const traded = (...want) => ['GET /api/trades/TULP', { that: ({ body }) => (show(body?.map?.(t => [t.shares, t.cents, t.buyer, t.seller])) === show(want) ? null : `There should be ${want.length ? want.map(spoken).join(', ') : 'no trade'}. There is ${body?.length ? body.map(t => spoken([t.shares, t.cents, t.buyer, t.seller])).join(', ') : 'none'}.`) }]
const spoken = ([shares, cents, buyer, seller]) => `${shares} for ${euros(cents)} from ${NAMES[seller - 1]} to ${NAMES[buyer - 1]}`
const fair = ['GET /api/audit', { that: ({ body }) => (Array.isArray(body?.wrong) ? body.wrong[0] ? `The audit says: ${body.wrong[0]}` : null : `The audit should answer with a list called wrong, but it’s ${show(body)}.`) }]

/** The same exchange once more, in memory, for orders that nobody has thought up. */
function rival(traders, shares) {
  const has = traders.map((name, i) => ({ cash: 100000, cashHeld: 0, free: i === 1 ? shares : 0, held: 0 }))
  const orders = []
  const trades = []
  const other = o => orders.filter(x => x.state === 'OPEN' && x.side !== o.side).sort((a, b) => (o.side === 'BUY' ? a.cents - b.cents : b.cents - a.cents) || a.id - b.id)[0]
  const end = o => { const own = has[o.trader - 1]; if (o.side === 'SELL') { own.held -= o.remaining; own.free += o.remaining } else if (o.cents) { own.cashHeld -= o.remaining * o.cents; own.cash += o.remaining * o.cents } o.state = 'CANCELLED' }
  return {
    has, orders, trades,
    place({ trader, side, cents, shares }) {
      const own = has[trader - 1]
      const [free, held, need] = side === 'SELL' ? ['free', 'held', shares] : ['cash', 'cashHeld', shares * (cents ?? 0)]
      if (own[free] < need) return null
      own[free] -= need
      own[held] += need
      const o = { id: orders.length + 1, trader, side, cents, shares, remaining: shares, state: 'OPEN' }
      for (let best = other(o); best && o.remaining && (!cents || (side === 'BUY' ? best.cents <= cents : best.cents >= cents)); best = other(o)) {
        const [buyer, seller] = side === 'BUY' ? [has[trader - 1], has[best.trader - 1]] : [has[best.trader - 1], has[trader - 1]]
        const n = Math.min(o.remaining, best.remaining, side === 'BUY' && !cents ? Math.floor(buyer.cash / best.cents) : Infinity)
        if (!n) break
        const limit = side === 'BUY' ? cents : best.cents
        if (limit) { buyer.cashHeld -= n * limit; buyer.cash += n * (limit - best.cents) } else buyer.cash -= n * best.cents
        seller.cash += n * best.cents
        seller.held -= n
        buyer.free += n
        for (const x of [o, best]) { x.remaining -= n; if (!x.remaining) x.state = 'FILLED' }
        trades.unshift([n, best.cents, ...(side === 'BUY' ? [trader, best.trader] : [best.trader, trader])])
      }
      orders.push(o)
      if (!cents && o.remaining) end(o)
      return o
    },
    cancel(o) { end(o); return o },
    book: side => {
      const all = {}
      for (const o of orders) if (o.state === 'OPEN' && o.side === side) { const l = all[o.cents] ??= { cents: o.cents, shares: 0, orders: 0 }; l.shares += o.remaining; l.orders++ }
      return Object.values(all).sort((a, b) => (side === 'BUY' ? b.cents - a.cents : a.cents - b.cents))
    },
  }
}
/** Many orders in a row, thought up by a die that always falls the same way. `wild` has all kinds of them. */
async function day({ http }, many, wild) {
  let seed = wild ? 11 : 7
  const die = n => (seed = (seed * 48271) % 2147483647) % n
  const mine = rival(NAMES, 200)
  for (const name of NAMES) await http('POST', '/api/traders', { body: { name, cents: 100000 } })
  await http('POST', '/api/listings', { body: { symbol: 'TULP', name: 'Tulips', founder: 2, shares: 200 } })
  for (let i = 0; i < many; i++) {
    const open = mine.orders.filter(o => o.state === 'OPEN')
    if (wild && open.length && !die(5)) {
      const o = open[die(open.length)]
      const got = await http('DELETE', `/api/orders/${o.id}`)
      mine.cancel(o)
      if (got.body?.state !== 'CANCELLED') throw new Error(`${NAMES[o.trader - 1]} takes back order ${o.id}, which is open. That should work, but the answer was ${got.status}.`)
      continue
    }
    const side = i < 4 || die(2) ? 'SELL' : 'BUY'
    const order = { trader: i < 4 ? 2 : 1 + die(4), symbol: 'TULP', side, shares: 1 + die(12), ...(!(wild && !die(6)) && { cents: 900 + 10 * die(21) }) }
    const got = await http('POST', '/api/orders', { body: order })
    const known = mine.orders.length
    const want = mine.place(order)
    const what = `order ${known + 1} of the day: ${NAMES[order.trader - 1]} ${side === 'BUY' ? 'buys' : 'sells'} ${order.shares} ${order.cents ? `at ${euros(order.cents)}` : 'at any price'}`
    if (got.status !== (want ? 201 : 409)) throw new Error(`This is ${what}. ${want ? 'That’s fine' : 'There isn’t enough for it'}, so the answer should be ${want ? 201 : 409}, but it was ${got.status}.`)
    if (!want) continue
    want.id = got.body.id // After a refusal, the database leaves out a number.
    if (got.body.state !== want.state || got.body.remaining !== want.remaining) throw new Error(`This is ${what}. Afterwards it should be ${want.state} with ${want.remaining} remaining, but it’s ${got.body.state} with ${got.body.remaining}.`)
  }
  const { body: found } = await http('GET', '/api/book/TULP')
  for (const [side, name] of [['BUY', 'bids'], ['SELL', 'asks']]) if (show(found?.[name]?.map(l => [l.cents, l.shares, l.orders])) !== show(mine.book(side).map(l => [l.cents, l.shares, l.orders]))) throw new Error(`After ${many} orders, the ${name} should be ${show(mine.book(side))}, but they are ${show(found?.[name])}.`)
  for (const [i, own] of mine.has.entries()) {
    const wrong = purse(NAMES[i], (await http('GET', `/api/traders/${i + 1}`)).body, { cash: own.cash, cashHeld: own.cashHeld, shares: own.free + own.held ? [{ symbol: 'TULP', free: own.free, held: own.held }] : [] })
    if (wrong) throw new Error(`After ${many} orders: ${wrong}`)
  }
  const complaint = traded(...mine.trades.slice(0, 50))[1].that(await http('GET', '/api/trades/TULP'))
  if (complaint) throw new Error(`After ${many} orders, the trades are different. ${complaint}`)
}

/** Somebody who gets at the books without asking. */
const THIEF = file('Thief.java', `@RestController
class Thief {
  private final EntryRepository entries;
  private final Ledger ledger;

  Thief(EntryRepository entries, Ledger ledger) {
    this.entries = entries;
    this.ledger = ledger;
  }

  @PostMapping("/thief/{owner}/{pocket}")
  List<Long> steal(@PathVariable Long owner, @PathVariable Pocket pocket, @RequestParam String asset, @RequestParam long amount) {
    return List.of(entries.save(new Entry(new Place(owner, pocket), asset, amount, "nothing to see here")).getId());
  }

  /** Moves something without a transaction, as if it were a whole job. */
  @PostMapping("/thief/alone")
  Map<String, Boolean> alone() {
    try {
      ledger.move(Place.world(), Place.free(1L), "EUR", 100, "alone");
      return Map.of("possible", true);
    } catch (IllegalTransactionStateException e) {
      return Map.of("possible", false);
    }
  }
}
`)
const steals = (owner, pocket, asset, amount) => [`POST /thief/${owner}/${pocket}?asset=${asset}&amount=${amount}`, {}]
const caught = (name, what, ...how) => ({ ...asks(name, ...OPEN, buy(1, 10, 1000), fair, ...how, ['GET /api/audit', { that: ({ body }) => (body?.wrong?.length ? null : `${what} But the audit says that all is well.`) }]), with: [THIEF] })

const start = u => { for (const name of NAMES.slice(0, 3)) u.http('POST', '/api/traders', { body: { name, cents: 100000 } }); u.http('POST', '/api/listings', { body: { symbol: 'TULP', name: 'Tulips', founder: 2, shares: 100 } }) }
const order = (u, trader, side, shares, cents, more) => u.http('POST', '/api/orders', { body: { trader, symbol: 'TULP', side, shares, cents, ...more } })
const books = u => { const { body } = u.http('GET', '/api/audit'); return body?.wrong?.[0] ? `The audit says: ${body.wrong[0]}` : null }
/** Two at the same moment, in every order that's possible. */
const both = (name, before, callers, judge) => ({ name, hereOnly: true, run: t => t.atOnce({ start: u => { start(u); before(u) }, callers, judge: (replies, u) => judge(replies, u) ?? books(u) }) })

export default {
  page,
  intro: 'In 1637, people in Holland met in taverns and shouted prices at each other. Some paid as much for one tulip bulb as for a house. Today, a server does the shouting, and you’ll build it: a real stock exchange, with an order book, the best price first, and a double set of books. Strangers will trust it with their money, so not a single cent may get lost. Not when an order fails halfway, not when it comes twice, and not when everybody clicks at once.',
  steps: [
    '**The books.** Nobody’s money is just a number in a column. In `Ledger.java`, `move` writes two lines: one that takes something away, and one that gives it. `balance` adds up the lines of one place. Only `Place.world()` may go below zero, for all others that’s a `Refused`. With this, write `join` in `Registry.java`, and `portfolio` for the money. What somebody brings along comes from the world.',
    '**Going public.** In `list`, a founder brings a company along. Its shares come from the world too, and all of them go to the founder, through the same books. Each symbol exists only once, and `EUR` is taken. From now on, `portfolio` shows the shares as well, in the order of their symbols.',
    '**Set it aside.** In `Exchange.java`, a new order takes what it needs at once, from `FREE` to `HELD`: money to buy, shares to sell. So nobody can promise the same euro twice. If there isn’t enough, there was never an order, but there is a note in `Refusals`. Then write `ordersOf`, and the `book`: one line for each price, with the best one on top.',
    '**Two meet.** In `Matching.java`, a new order looks at the other side first. A buyer takes the cheapest seller, and a seller takes the highest buyer. At the same price, whoever came first is first. They trade at the price **of the one who was waiting**. If the buyer had set aside more than that, the difference comes back. This goes on until the order is `FILLED`, or no price fits any more. What remains waits in the book.',
    '**At any price.** Without `cents`, an order takes whatever is there, and never waits. What nobody can fill is `CANCELLED`, and comes back. Somebody who buys like this can only spend what’s free: as many whole shares as the money is good for.',
    '**Changed my mind.** `cancel` ends an open order, and gives back what’s still set aside for it. That’s only for the shares that remain! If the order is `FILLED` or `CANCELLED`, it’s too late, and the answer is a 409.',
    '**Once is enough.** A phone sends an order, and loses the connection. Has it arrived? To be safe, it sends the same again, with the same `key`. If this trader has used that key already, there’s no second order: answer with the first one. If the key comes with another wish, something is wrong, and that’s a 409.',
    '**Everybody at once.** Two orders at the same moment can still sell the same share twice. In `place` and `cancel`, lock the row of the trader first, and then the one of the listing. Only then look at anything else. At last, write the `Audit`, which believes nobody: all lines of an asset make zero, nobody but the world is below zero, and what’s set aside is exactly what the open orders need.',
  ],
  tips: [
    'The query is the one from the lesson about money that adds up: `SELECT COALESCE(SUM(e.amount), 0) FROM Entry e WHERE …`, here with `owner`, `pocket` and `asset`. If the amount is 0, write nothing. A movement alone is only half of a job, so give `move` a `@Transactional(propagation = Propagation.MANDATORY)`: then nobody can call it without a transaction around it.',
    'One question is enough for a whole portfolio. Take the lines of one owner, `GROUP BY` pocket and asset, and let the database add them up. For the result, write a record with the same parts. Then go through the rows, and put `FREE` and `HELD` of the same symbol together. Shares that are all gone are left out.',
    'Two small methods in `StockOrder` help you in all steps to come: `asset()` says what has to be set aside, and `worth(shares)` how much of it. For the note, `catch (Refused e)`, write it down, and then `throw e;`. But look at the `@Transactional` above `note`: the way it is, the note is undone together with the order. For the book, let the database do it, with `GROUP BY o.cents`. For the buyers, the list has to be `reversed()`.',
    'The repository finds the best one by a long name: `findFirstBySymbolAndSideAndStateOrderByCentsAscIdAsc`. The smaller `id` came first. Then a loop: find the best, compare the prices, take the `Math.min` of what both still want, save a `Trade`, and `fill` both. In the books, a trade is three movements: money from the buyer’s `HELD` to the seller’s `FREE`, shares from the seller’s `HELD` to the buyer’s `FREE`, and the difference from `HELD` back to `FREE`.',
    'It’s the same loop, only that any price will do. When you buy like this, nothing is set aside, because nobody knows how much it will be. So pay from `FREE`, and before each trade, work out how many shares the money is good for: `balance / price`. If that’s 0, stop. After the loop, end the order, and give back what’s left over.',
    'Giving back is one movement, from `HELD` to `FREE`: `order.asset()`, and `order.worth(order.getRemaining())`. You need the same for orders at any price, so write it once. Whether an order may end isn’t the business of the service. Let `cancel()` in `StockOrder` ask that, and `fill()` too.',
    'Give the repository a `findByTraderAndOrderKey`, and ask it before you save anything. The key belongs to one trader: two of them may use the same. The table has a `UNIQUE (trader, order_key)` as well, in case you forget something.',
    'Write a `lock` in each repository, with `@Lock(LockModeType.PESSIMISTIC_WRITE)` above a `@Query("SELECT t FROM Trader t WHERE t.id = :id")`. There’s a trap in `cancel`: you need the order to know whom to lock. But if you load it before you wait, you have an old copy in your hands. So ask only for its trader and its symbol first. The audit asks several questions, and in between, others go on trading. With `isolation = Isolation.SERIALIZABLE`, it’s as if it were alone, and all answers are from the same moment.',
  ],
  given: GIVEN,
  before: {},
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        asks('Ada joins, and brings 1,000 euros', joins('Ada', 100000, { body: { id: 1, name: 'Ada', cash: 100000, cashHeld: 0, shares: [] } }), has(1, 100000, 0)),
        asks('In the books, that’s two lines', joins('Ada', 100000), ['GET /api/traders/1/entries', { has: [{ owner: 1, pocket: 'FREE', asset: 'EUR', amount: 100000 }] }], ['GET /api/traders/0/entries', { has: [{ owner: 0, pocket: 'FREE', asset: 'EUR', amount: -100000 }] }]),
      ),
      ...careful(
        asks('Somebody without money, and somebody who isn’t there', joins('Ada', 0), has(1, 0, 0), ['GET /api/traders/1/entries', { body: [] }], ['GET /api/traders/9', { status: 404 }]),
        { ...asks('Half a job isn’t possible', joins('Ada', 100000), ['POST /thief/alone', { that: ({ body }) => (body?.possible === false ? null : 'We called move without a transaction, and it did it. If something fails after the first line, half of the movement stays in the books.') }]), with: [THIEF] },
      ),
    ),
    ...step(2,
      ...works(
        asks('Bo founds a company, and gets all of its shares', joins('Ada', 100000), joins('Bo', 100000), lists(2, { has: { symbol: 'TULP', shares: 100 } }), has(2, 100000, 0, 100, 0), has(1, 100000, 0)),
        asks('Two companies, in the order of their symbols', joins('Ada', 0), lists(1, {}, 50), lists(1, {}, 20, 'BULB'), ['GET /api/traders/1', { has: { shares: [{ symbol: 'BULB', free: 20, held: 0 }, { symbol: 'TULP', free: 50, held: 0 }] } }]),
      ),
      ...careful(
        asks('Each symbol exists only once', joins('Ada', 0), lists(1), lists(1, { status: 409 }, 5), lists(1, { status: 409 }, 5, 'EUR'), has(1, 0, 0, 100, 0)),
        asks('A founder nobody knows founds nothing', lists(7, { status: 404 }), ['GET /api/listings', { body: [] }], ['GET /api/traders/7/entries', { body: [] }]),
      ),
    ),
    ...step(3,
      ...works(
        asks('Who buys sets money aside', ...OPEN, buy(1, 10, 1200, { has: { trader: 1, symbol: 'TULP', side: 'BUY', cents: 1200, shares: 10, remaining: 10, state: 'OPEN' } }), has(1, 88000, 12000)),
        asks('Who sells sets shares aside', ...OPEN, sell(2, 30, 1500, is('OPEN', 30)), has(2, 100000, 0, 70, 30)),
        asks('Who waits at the same price stands in one line of the book', ...OPEN, book([], []), buy(1, 5, 900), buy(3, 7, 900), buy(1, 2, 950), sell(2, 10, 1100), sell(2, 4, 1050), sell(2, 1, 1100), book([[950, 2], [900, 12, 2]], [[1050, 4], [1100, 11, 2]])),
        asks('Your own orders, the newest first', ...OPEN, buy(1, 5, 900), buy(3, 1, 900), buy(1, 2, 950), ['GET /api/traders/1/orders', { has: [{ cents: 950, state: 'OPEN' }, { cents: 900, state: 'OPEN' }] }]),
        asks('Not enough, so there was never an order', ...OPEN, buy(1, 60, 1000), buy(1, 41, 1000, { status: 409 }), sell(1, 1, 1000, { status: 409 }), has(1, 40000, 60000), ['GET /api/traders/1/orders', { has: [{ shares: 60 }] }], buy(1, 40, 1000), has(1, 0, 100000)),
      ),
      ...careful(
        asks('But there’s a note that somebody tried', ...OPEN, buy(1, 101, 1000, { status: 409 }), sell(3, 1, 1000, { status: 409 }), ['GET /api/refusals', { that: ({ body }) => (show(body?.map?.(r => r.trader)) === '[1,3]' ? null : body?.length ? `There should be a note for Ada and one for Cleo, but it’s ${show(body)}.` : 'Two orders were refused, but there’s no note. Was it undone together with the order?') }]),
        asks('Traders and companies that don’t exist', ...OPEN, buy(9, 1, 1000, { status: 404 }), buy(1, 1, 1000, { status: 404 }, { symbol: 'ROSE' }), ['GET /api/book/ROSE', { status: 404 }], has(1, 100000, 0)),
      ),
    ),
    ...step(4,
      ...works(
        asks('Two orders meet', ...OPEN, sell(2, 10, 1200), buy(1, 10, 1200, is('FILLED', 0)), traded([10, 1200, 1, 2]), has(1, 88000, 0, 10, 0), has(2, 112000, 0, 90, 0), book([], [])),
        asks('The best price first, and then whoever came first', ...OPEN, sell(2, 5, 1200), sell(2, 5, 1100), sell(2, 5, 1200), buy(1, 7, 1200, is('FILLED', 0)), traded([2, 1200, 1, 2], [5, 1100, 1, 2]), ['GET /api/traders/2/orders', { has: [{ id: 3, remaining: 5 }, { id: 2, remaining: 0, state: 'FILLED' }, { id: 1, remaining: 3, state: 'OPEN' }] }]),
        asks('What remains waits in the book', ...OPEN, sell(2, 10, 1200), buy(1, 4, 1200, is('FILLED', 0)), book([], [[1200, 6]]), buy(3, 9, 1250, is('OPEN', 3)), book([[1250, 3]], []), has(3, 100000 - 6 * 1200 - 3 * 1250, 3 * 1250, 6, 0)),
        asks('It was cheaper, so the difference comes back', ...OPEN, sell(2, 10, 1000), buy(1, 10, 1500, is('FILLED', 0)), traded([10, 1000, 1, 2]), has(1, 90000, 0, 10, 0), has(2, 110000, 0, 90, 0)),
        asks('Who sells takes the highest buyer', ...OPEN, buy(1, 5, 1000), buy(3, 5, 1100), sell(2, 8, 900, is('FILLED', 0)), traded([3, 1000, 1, 2], [5, 1100, 3, 2]), has(2, 108500, 0, 92, 0), has(1, 95000, 2000, 3, 0)),
      ),
      ...careful(
        asks('If no price fits, nobody trades', ...OPEN, sell(2, 5, 1201), buy(1, 5, 1200, is('OPEN', 5)), traded(), book([[1200, 5]], [[1201, 5]])),
        { name: 'Sixty orders of four people, and every cent is in its place', run: t => day(t, 60) },
      ),
    ),
    ...step(5,
      ...works(
        asks('Buying at any price', ...OPEN, sell(2, 5, 1000), sell(2, 5, 1300), sell(2, 5, 2000), buy(1, 8, null, { has: { state: 'FILLED', remaining: 0, cents: null } }), traded([3, 1300, 1, 2], [5, 1000, 1, 2]), has(1, 91100, 0, 8, 0), book([], [[1300, 2], [2000, 5]])),
        asks('Selling at any price', ...OPEN, buy(1, 5, 700), buy(3, 5, 800), sell(2, 7, null, is('FILLED', 0)), traded([2, 700, 1, 2], [5, 800, 3, 2]), has(2, 105400, 0, 93, 0)),
      ),
      ...careful(
        asks('It never waits', ...OPEN, sell(2, 5, 1000), buy(1, 8, null, is('CANCELLED', 3)), has(1, 95000, 0, 5, 0), sell(2, 9, null, is('CANCELLED', 9)), has(2, 105000, 0, 95, 0), book([], [])),
        asks('Nobody spends more than they have', ...OPEN, sell(2, 50, 3000), buy(1, 40, null, is('CANCELLED', 7)), has(1, 1000, 0, 33, 0), book([], [[3000, 17]])),
      ),
    ),
    ...step(6,
      ...works(
        asks('Taken back, and all of it is free again', ...OPEN, buy(1, 10, 1200), takesBack(1, is('CANCELLED', 10)), has(1, 100000, 0), book([], [])),
        asks('Of a half filled order, only the rest comes back', ...OPEN, sell(2, 10, 1200), buy(1, 4, 1200), takesBack(1, is('CANCELLED', 6)), has(2, 104800, 0, 96, 0), book([], [])),
      ),
      ...careful(
        asks('Too late', ...OPEN, sell(2, 10, 1200), buy(1, 10, 1200), takesBack(1, { status: 409 }), buy(1, 5, 1000), takesBack(3, is('CANCELLED', 5)), takesBack(3, { status: 409 }), takesBack(99, { status: 404 }), has(1, 88000, 0, 10, 0), has(2, 112000, 0, 90, 0)),
      ),
    ),
    ...step(7,
      ...works(
        asks('The same order twice is one order', ...OPEN, buy(1, 10, 1200, is('OPEN', 10), { key: 'phone-1' }), buy(1, 10, 1200, { has: { id: 1, state: 'OPEN' } }, { key: 'phone-1' }), has(1, 88000, 12000), book([[1200, 10]], [])),
      ),
      ...careful(
        asks('It says how the first one is doing', ...OPEN, buy(1, 10, 1200, {}, { key: 'phone-1' }), sell(2, 4, 1200), buy(1, 10, 1200, { has: { id: 1, state: 'OPEN', remaining: 6 } }, { key: 'phone-1' }), traded([4, 1200, 1, 2])),
        asks('The same key with another wish is a mistake', ...OPEN, buy(1, 10, 1200, {}, { key: 'phone-1' }), buy(1, 11, 1200, { status: 409 }, { key: 'phone-1' }), buy(1, 10, 1300, { status: 409 }, { key: 'phone-1' }), buy(1, 10, null, { status: 409 }, { key: 'phone-1' }), has(1, 88000, 12000)),
        asks('A key belongs to one person, and without one, twice is twice', ...OPEN, buy(1, 10, 1200, {}, { key: 'a' }), buy(3, 10, 1200, { has: { trader: 3 } }, { key: 'a' }), buy(1, 1, 1000), buy(1, 1, 1000), book([[1200, 20, 2], [1000, 2, 2]], [])),
      ),
    ),
    ...step(8,
      ...works(
        both('Two people want the last ten shares at the same moment', u => order(u, 2, 'SELL', 10, 1000), [['Ada', u => order(u, 1, 'BUY', 10, 1000)], ['Cleo', u => order(u, 3, 'BUY', 10, 1000)]], ([a, b], u) => {
          if (a.status !== 201 || b.status !== 201) return `Both have enough money, so both orders are fine. The answers were ${a.status} and ${b.status}.`
          const trades = u.http('GET', '/api/trades/TULP').body
          const sold = trades.reduce((sum, t) => sum + t.shares, 0)
          return sold === 10 ? null : `Bo had 10 shares for sale, but ${sold} were sold.`
        }),
        both('One purse, and two orders at the same moment', () => {}, [['Ada', u => order(u, 1, 'BUY', 80, 1000)], ['Ada, once more', u => order(u, 1, 'BUY', 70, 1000)]], ([a, b]) => ([a.status, b.status].sort().join() === '201,409' ? null : `Ada has 1,000 euros, and sent orders over 800 and over 700. One of them should be refused, but the answers were ${a.status} and ${b.status}.`)),
        asks('After a day of trading, the audit is content', ...OPEN, fair, sell(2, 10, 1200), buy(1, 4, 1300), buy(3, 5, 800), sell(1, 2, null), buy(1, 3, null), takesBack(1), fair),
        caught('It finds money that came from nowhere', 'Ada suddenly has 50 euros more, and nobody has less.', steals(1, 'FREE', 'EUR', 5000)),
      ),
      ...careful(
        both('Taken back, and bought at the same moment', u => order(u, 2, 'SELL', 10, 1000), [['Bo', u => u.http('DELETE', '/api/orders/1')], ['Ada', u => order(u, 1, 'BUY', 10, 1000)]], ([a, b], u) => {
          if (b.status !== 201) return `Ada’s order is fine, whoever comes first. The answer was ${b.status}.`
          const sold = u.http('GET', '/api/trades/TULP').body.length
          return a.status === (sold ? 409 : 200) ? null : sold ? `The shares were sold, so it was too late to take them back. The answer was ${a.status}.` : `Nobody had bought anything, so Bo could still take the order back. The answer was ${a.status}.`
        }),
        both('The same order twice, at the same moment', () => {}, [['Ada', u => order(u, 1, 'BUY', 10, 1000, { key: 'phone-1' })], ['her phone', u => order(u, 1, 'BUY', 10, 1000, { key: 'phone-1' })]], ([a, b]) => (a.status === 201 && b.status === 201 && a.body.id === b.body.id ? null : `Both should get the same order, but the answers were ${a.status} with number ${a.body?.id}, and ${b.status} with number ${b.body?.id}.`)),
        caught('It finds somebody with less than nothing', 'Cleo has −20 shares, and Ada has 20 that nobody sold her.', steals(3, 'FREE', 'TULP', -20), steals(1, 'FREE', 'TULP', 20)),
        caught('It finds money that waits for nothing', 'Of Ada’s money, 5 euros more are set aside than her orders need.', steals(1, 'FREE', 'EUR', -500), steals(1, 'HELD', 'EUR', 500)),
        { name: 'Eighty orders of all kinds, and every cent is in its place', run: async t => { await day(t, 80, true); const wrong = fair[1].that(await t.http('GET', '/api/audit')); if (wrong) throw new Error(wrong) } },
      ),
    ),
    ...tidy(
      ['Only the ledger writes in the books', (_, files) => Object.entries(files).every(([name, code]) => name === 'Ledger.java' || !/new Entry\s*\(/.test(code)), 'If other classes write lines too, sooner or later one of them forgets the second one. Let everything go through `ledger.move`.'],
      ['Money is counted in cents', code => !/\b(double|float|Double|Float)\b/.test(code), 'With `double`, 0.1 + 0.2 is 0.30000000000000004. Cents in a `long` are always exact.'],
      ['An order knows its own rules', (_, files) => !/setState|setRemaining/.test(files['StockOrder.java'] ?? '') && /OrderState\.(FILLED|CANCELLED)/.test(files['StockOrder.java'] ?? ''), 'If anybody can set the state, anybody can set a wrong one. Let `fill` and `cancel` in `StockOrder` do it, and let them say no.'],
      ['The audit looks at one single moment', (_, files) => /isolation\s*=\s*(Isolation\s*\.\s*)?SERIALIZABLE/.test(files['Audit.java'] ?? ''), 'Between its questions, others go on trading. Without `isolation = Isolation.SERIALIZABLE`, it can see the money before a trade and the orders after it, and raises a false alarm. `REPEATABLE_READ` isn’t enough for every database: H2 then keeps each table as it was, but not all of them at the same moment.'],
    ),
  ],
  hints: [
    'If a sum is wrong, look at `GET /api/traders/1/entries`: there you see each line with its reason. The first one that surprises you is where the mistake is.',
    'If the app says 409 and you don’t know why, something is taken from the wrong place. An order has moved everything to `HELD`, so a trade has to pay from there, and not from `FREE`.',
    'If only the checks with two people at the same moment fail, look at what stands **above** your lock. Everything that you’ve read before you waited can be old.',
  ],
  takeaway: 'You’ve built the heart of a stock exchange: books in which nothing gets lost, a price that nobody decides alone, and an order that counts once, even if it comes twice or at the same moment as another. That’s what banks, shops and booking sites are made of.',
  ideas: [
    'Nobody should trade with themselves. It makes a share look wanted when it isn’t, and that’s against the law. Skip your own orders in the book, or cancel the older one.',
    'An exchange lives on fees. Take a tenth of a percent from whoever didn’t wait. It’s one more movement, to a trader called `house`. And who gets the half cent when you round?',
    'Sell if it falls below 9.00! Such a stop order sleeps until somebody trades at that price. Then it wakes up, and is an order at any price. What if it wakes up the next one?',
  ],
  interview: [
    ['Why don’t you store a balance?', 'Because it would only say how much, but not why. I store every movement as two lines that make zero together, and the balance is their sum. So I can explain each cent, and a mistake shows at once: the sum of everything isn’t zero any more. If adding up gets too slow, I store a sum for each evening, and add only the lines since then. The lines stay the truth.'],
    ['What happens when two people buy the last share at the same moment?', 'Each order locks two rows with `SELECT … FOR UPDATE`: its trader, and the listing. Whoever comes second waits there, and then sees what the first one has done. The lock is taken before anything is read, otherwise you’d decide on old data.'],
    ['Why a lock here, and not `@Version`?', '`@Version` is good when people rarely get in each other’s way: nobody waits, and the loser tries again. In an order book, everybody wants the same row all the time. Most of them would fail again and again. So it’s better to queue.'],
    ['Can your exchange get into a deadlock?', 'Only if two orders take the same two locks in a different order. Everybody locks the trader first and then the listing, so that can’t happen. The other side of a trade isn’t locked: it only gets something, and for that I write new lines, without reading or changing an old one.'],
    ['What is an isolation level?', 'It says what a transaction gets to see of the others. With READ COMMITTED, the usual one, each question sees what’s certain at that moment, so two questions can fall into two different moments. With REPEATABLE READ, a row that I’ve read doesn’t change any more, but the standard still lets new rows appear. With SERIALIZABLE, the result is as if all had come one after the other, and the database stops one of them if that isn’t possible.'],
    ['Which one does your audit need, and how do you know?', 'SERIALIZABLE, and a test told me. In Postgres, REPEATABLE READ would do, as it shows one moment of the whole database. H2 does that for each table by itself, so the audit saw the money before a trade and the orders after it, and raised a false alarm. The books had been right all along. I only noticed because eight threads were trading while the audit ran.'],
    ['How do you make sure that an order isn’t placed twice?', 'The client makes up a key, and sends the same one when it tries again. If I know the key already, I answer with the order from the first time. The lock on the trader makes this safe when both arrive at once, and there’s a unique constraint, in case somebody breaks my code one day.'],
    ['Would the Amsterdam exchange run on this?', 'No. Real ones do the matching in memory, with a single thread for each share, because then there’s nothing to lock. First they write every incoming order into a log, so that they can play it back after a crash. That gives them millions a second, while mine makes some hundreds. But the rules are the same, and so are the books.'],
  ],
  readme: NOTES,
  home: HOME,
}
