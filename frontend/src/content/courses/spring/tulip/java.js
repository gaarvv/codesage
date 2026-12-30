// The Java of Tulip: a small stock exchange. What comes with it, what the learner starts from, and Sage's solution.
import { file } from '../parts.js'

export const GIVEN = [
  file('Entry.java', `/** Free to use, or set aside for an order. */
enum Pocket { FREE, HELD }

/** In whose hands something is. The owner 0 is the world outside, where everything comes from. */
record Place(Long owner, Pocket pocket) {

  static Place world() { return new Place(0L, Pocket.FREE); }

  static Place free(Long trader) { return new Place(trader, Pocket.FREE); }

  static Place held(Long trader) { return new Place(trader, Pocket.HELD); }
}

/** One line in the books. Nobody can change it, that's why there are no setters. */
@Entity
class Entry {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private Long owner;
  @Enumerated(EnumType.STRING)
  private Pocket pocket;
  private String asset;
  private long amount;
  private String why;

  protected Entry() {}

  Entry(Place place, String asset, long amount, String why) {
    this.owner = place.owner();
    this.pocket = place.pocket();
    this.asset = asset;
    this.amount = amount;
    this.why = why;
  }

  public Long getId() { return id; }
  public Long getOwner() { return owner; }
  public Pocket getPocket() { return pocket; }
  public String getAsset() { return asset; }
  public long getAmount() { return amount; }
  public String getWhy() { return why; }
}
`),
  file('Trader.java', `@Entity
class Trader {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String name;

  protected Trader() {}

  Trader(String name) {
    this.name = name;
  }

  public Long getId() { return id; }
  public String getName() { return name; }
}

/** A company whose shares can be traded here. Its symbol is a short name, like TULP. */
@Entity
class Listing {
  @Id
  private String symbol;
  private String name;
  private long shares;

  protected Listing() {}

  Listing(String symbol, String name, long shares) {
    this.symbol = symbol;
    this.name = name;
    this.shares = shares;
  }

  public String getSymbol() { return symbol; }
  public String getName() { return name; }
  public long getShares() { return shares; }
}

/** Two orders have met. The price is for one share. */
@Entity
class Trade {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String symbol;
  private long cents;
  private long shares;
  private Long buyer;
  private Long seller;
  private Instant madeAt;

  protected Trade() {}

  Trade(String symbol, long cents, long shares, Long buyer, Long seller) {
    this.symbol = symbol;
    this.cents = cents;
    this.shares = shares;
    this.buyer = buyer;
    this.seller = seller;
    this.madeAt = Instant.now();
  }

  public Long getId() { return id; }
  public String getSymbol() { return symbol; }
  public long getCents() { return cents; }
  public long getShares() { return shares; }
  public Long getBuyer() { return buyer; }
  public Long getSeller() { return seller; }
  public Instant getMadeAt() { return madeAt; }
}

interface TradeRepository extends JpaRepository<Trade, Long> {
  List<Trade> findTop50BySymbolOrderByIdDesc(String symbol);
}
`),
  file('Views.java', `/** What somebody has: money in cents, and shares. */
record Portfolio(Long id, String name, long cash, long cashHeld, List<Holding> shares) {}

record Holding(String symbol, long free, long held) {}

/** \`cents\` is null if the price doesn't matter. */
record OrderView(Long id, Long trader, String symbol, Side side, Long cents, long shares, long remaining, OrderState state) {
  static OrderView of(StockOrder order) {
    return new OrderView(order.getId(), order.getTrader(), order.getSymbol(), order.getSide(), order.getCents(), order.getShares(), order.getRemaining(), order.getState());
  }
}

/** One price in the book, with all shares that wait there, and the number of orders. */
record Level(Long cents, Long shares, Long orders) {}

/** The best price comes first, on both sides. */
record Book(String symbol, List<Level> bids, List<Level> asks) {}

/** If the list is empty, the books are right. */
record AuditReport(List<String> wrong) {}
`),
  file('Problems.java', `/** There's no such thing: 404. */
class NotFound extends RuntimeException {
  NotFound(String message) {
    super(message);
  }
}

/** The rules don't allow it: 409. */
class Refused extends RuntimeException {
  Refused(String message) {
    super(message);
  }
}

@RestControllerAdvice
class Problems {

  @ExceptionHandler
  ProblemDetail notFound(NotFound e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail refused(Refused e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }
}
`),
  file('ExchangeController.java', `record NewTrader(@NotBlank @Size(max = 40) String name, @PositiveOrZero @Max(100000000) long cents) {}

record NewListing(@NotNull @Pattern(regexp = "[A-Z]{2,5}") String symbol, @NotBlank @Size(max = 60) String name, @NotNull Long founder, @Positive @Max(1000000) long shares) {}

/** Without a price, it's an order at any price. The key is made up by whoever sends it, and new for each order. */
record NewOrder(@NotNull Long trader, @NotBlank String symbol, @NotNull Side side, @Positive @Max(1000000) Long cents, @Positive @Max(1000000) long shares, @Size(max = 40) String key) {}

@RestController
@RequestMapping("/api")
class ExchangeController {
  private final Registry registry;
  private final Exchange exchange;
  private final Refusals refusals;
  private final Audit audit;
  private final TraderRepository traders;
  private final ListingRepository listings;
  private final EntryRepository entries;
  private final TradeRepository trades;

  ExchangeController(Registry registry, Exchange exchange, Refusals refusals, Audit audit, TraderRepository traders, ListingRepository listings, EntryRepository entries, TradeRepository trades) {
    this.registry = registry;
    this.exchange = exchange;
    this.refusals = refusals;
    this.audit = audit;
    this.traders = traders;
    this.listings = listings;
    this.entries = entries;
    this.trades = trades;
  }

  @PostMapping("/traders")
  @ResponseStatus(HttpStatus.CREATED)
  Portfolio join(@Valid @RequestBody NewTrader sent) {
    return registry.join(sent.name().strip(), sent.cents());
  }

  @GetMapping("/traders")
  List<Trader> traders() {
    return traders.findAll(Sort.by("id"));
  }

  @GetMapping("/traders/{id}")
  Portfolio portfolio(@PathVariable Long id) {
    return registry.portfolio(id);
  }

  /** The last lines in the books of this trader, the newest first. */
  @GetMapping("/traders/{id}/entries")
  List<Entry> entries(@PathVariable Long id) {
    return entries.findTop30ByOwnerOrderByIdDesc(id);
  }

  @PostMapping("/listings")
  @ResponseStatus(HttpStatus.CREATED)
  Listing list(@Valid @RequestBody NewListing sent) {
    return registry.list(sent.symbol(), sent.name().strip(), sent.founder(), sent.shares());
  }

  @GetMapping("/listings")
  List<Listing> listings() {
    return listings.findAll(Sort.by("symbol"));
  }

  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  OrderView place(@Valid @RequestBody NewOrder sent) {
    return exchange.place(sent.trader(), sent.symbol(), sent.side(), sent.cents(), sent.shares(), sent.key());
  }

  @DeleteMapping("/orders/{id}")
  OrderView cancel(@PathVariable Long id) {
    return exchange.cancel(id);
  }

  @GetMapping("/traders/{id}/orders")
  List<OrderView> orders(@PathVariable Long id) {
    return exchange.ordersOf(id);
  }

  @GetMapping("/book/{symbol}")
  Book book(@PathVariable String symbol) {
    return exchange.book(symbol);
  }

  @GetMapping("/trades/{symbol}")
  List<Trade> trades(@PathVariable String symbol) {
    return trades.findTop50BySymbolOrderByIdDesc(symbol);
  }

  @GetMapping("/refusals")
  List<Refusal> refusals() {
    return refusals.all();
  }

  @GetMapping("/audit")
  AuditReport audit() {
    return audit.check();
  }
}
`),
  file('V1__exchange.sql', `CREATE TABLE trader (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name varchar(40) NOT NULL
);

CREATE TABLE listing (
  symbol varchar(5) PRIMARY KEY,
  name varchar(60) NOT NULL,
  shares bigint NOT NULL
);

-- The books. Amounts are cents for EUR, and a number of shares for everything else.
CREATE TABLE entry (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  owner bigint NOT NULL,
  pocket varchar(10) NOT NULL,
  asset varchar(5) NOT NULL,
  amount bigint NOT NULL CHECK (amount <> 0),
  why varchar(60) NOT NULL
);
CREATE INDEX entry_place ON entry (owner, asset, pocket);

CREATE TABLE stock_order (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  trader bigint NOT NULL,
  symbol varchar(5) NOT NULL,
  side varchar(10) NOT NULL,
  cents bigint,
  shares bigint NOT NULL,
  remaining bigint NOT NULL,
  state varchar(20) NOT NULL,
  order_key varchar(40),
  UNIQUE (trader, order_key)
);
-- For the question that's asked most often: who offers the best price, and came first?
CREATE INDEX stock_order_best ON stock_order (symbol, side, state, cents, id);

CREATE TABLE trade (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  symbol varchar(5) NOT NULL,
  cents bigint NOT NULL,
  shares bigint NOT NULL,
  buyer bigint NOT NULL,
  seller bigint NOT NULL,
  made_at timestamp(6) with time zone NOT NULL
);

CREATE TABLE refusal (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  trader bigint NOT NULL,
  wanted varchar(80) NOT NULL,
  reason varchar(200) NOT NULL
);
`),
  file('application.properties', `# The script makes the tables. Hibernate only looks whether they fit.
spring.jpa.hibernate.ddl-auto=validate
# Everything that the database is asked, so that you can count along.
spring.jpa.show-sql=true
# Give the connection back when the transaction is over, not when the answer is sent.
spring.jpa.open-in-view=false
`),
]

const NOT_YET = n => `throw new UnsupportedOperationException("That's step ${n}.");`

export const START = {
  'Ledger.java': `interface EntryRepository extends JpaRepository<Entry, Long> {
  List<Entry> findTop30ByOwnerOrderByIdDesc(Long owner);
}

/** The books. Whatever changes hands does it here, and nowhere else. */
@Service
class Ledger {
  static final String EUR = "EUR";

  private final EntryRepository entries;

  Ledger(EntryRepository entries) {
    this.entries = entries;
  }

  /** Step 1: how much of something is in this place. */
  long balance(Place place, String asset) {
    return 0;
  }

  /** Step 1: moves something from one place to another. Only the world may go below zero. */
  public void move(Place from, Place to, String asset, long amount, String why) {
  }
}
`,
  'Registry.java': `interface TraderRepository extends JpaRepository<Trader, Long> {
}

interface ListingRepository extends JpaRepository<Listing, String> {
}

/** Who trades here, and what can be traded. */
@Service
class Registry {
  private final TraderRepository traders;
  private final ListingRepository listings;
  private final EntryRepository entries;
  private final Ledger ledger;

  Registry(TraderRepository traders, ListingRepository listings, EntryRepository entries, Ledger ledger) {
    this.traders = traders;
    this.listings = listings;
    this.entries = entries;
    this.ledger = ledger;
  }

  /** Step 1: somebody new, and the money that they bring along. */
  @Transactional
  public Portfolio join(String name, long cents) {
    ${NOT_YET(1)}
  }

  /** Step 2: a company goes public. All of its shares go to the founder. */
  @Transactional
  public Listing list(String symbol, String name, Long founder, long shares) {
    ${NOT_YET(2)}
  }

  /** Step 1: the money. Step 2: the shares, in the order of their symbols. */
  @Transactional(readOnly = true)
  public Portfolio portfolio(Long id) {
    ${NOT_YET(1)}
  }
}
`,
  'StockOrder.java': `enum Side { BUY, SELL }

enum OrderState { OPEN, FILLED, CANCELLED }

/** Somebody wants to buy or sell. It's not called Order, because ORDER is a word in SQL. */
@Entity
class StockOrder {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private Long trader;
  private String symbol;
  @Enumerated(EnumType.STRING)
  private Side side;
  private Long cents;
  private long shares;
  private long remaining;
  @Enumerated(EnumType.STRING)
  private OrderState state = OrderState.OPEN;
  private String orderKey;

  protected StockOrder() {}

  StockOrder(Long trader, String symbol, Side side, Long cents, long shares, String orderKey) {
    this.trader = trader;
    this.symbol = symbol;
    this.side = side;
    this.cents = cents;
    this.shares = shares;
    this.remaining = shares;
    this.orderKey = orderKey;
  }

  /** Step 4: so many shares have found somebody. When none remain, the order is FILLED. */
  void fill(long shares) {
  }

  /** Step 5: what remains isn't wanted any more. */
  void cancel() {
  }

  boolean isAtAnyPrice() { return cents == null; }

  public Long getId() { return id; }
  public Long getTrader() { return trader; }
  public String getSymbol() { return symbol; }
  public Side getSide() { return side; }
  public Long getCents() { return cents; }
  public long getShares() { return shares; }
  public long getRemaining() { return remaining; }
  public OrderState getState() { return state; }
  public String getOrderKey() { return orderKey; }
}

interface OrderRepository extends JpaRepository<StockOrder, Long> {
}
`,
  'Refusals.java': `/** Step 3: an order that wasn't allowed. The law wants to know about those too. */
@Entity
class Refusal {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private Long trader;
  private String wanted;
  private String reason;

  protected Refusal() {}

  Refusal(Long trader, String wanted, String reason) {
    this.trader = trader;
    this.wanted = wanted;
    this.reason = reason;
  }

  public Long getId() { return id; }
  public Long getTrader() { return trader; }
  public String getWanted() { return wanted; }
  public String getReason() { return reason; }
}

interface RefusalRepository extends JpaRepository<Refusal, Long> {}

@Service
class Refusals {
  private final RefusalRepository refusals;

  Refusals(RefusalRepository refusals) {
    this.refusals = refusals;
  }

  @Transactional
  public void note(Long trader, String wanted, String reason) {
    refusals.save(new Refusal(trader, wanted, reason));
  }

  @Transactional(readOnly = true)
  public List<Refusal> all() {
    return refusals.findAll(Sort.by("id"));
  }
}
`,
  'Matching.java': `/** Finds somebody for an order, and lets the two trade. */
@Component
class Matching {
  private final OrderRepository orders;
  private final TradeRepository trades;
  private final Ledger ledger;

  Matching(OrderRepository orders, TradeRepository trades, Ledger ledger) {
    this.orders = orders;
    this.trades = trades;
    this.ledger = ledger;
  }

  /** Step 4: trades with the best orders of the other side, for as long as the price is right. */
  void match(StockOrder order) {
  }
}
`,
  'Exchange.java': `/** Where orders come in. */
@Service
class Exchange {
  private final TraderRepository traders;
  private final ListingRepository listings;
  private final OrderRepository orders;
  private final Matching matching;
  private final Refusals refusals;
  private final Ledger ledger;

  Exchange(TraderRepository traders, ListingRepository listings, OrderRepository orders, Matching matching, Refusals refusals, Ledger ledger) {
    this.traders = traders;
    this.listings = listings;
    this.orders = orders;
    this.matching = matching;
    this.refusals = refusals;
    this.ledger = ledger;
  }

  /** Step 3: a new order. \`cents\` is null if the price doesn't matter, and \`key\` can be null as well. */
  @Transactional
  public OrderView place(Long trader, String symbol, Side side, Long cents, long shares, String key) {
    ${NOT_YET(3)}
  }

  /** Step 6: takes an order back. */
  @Transactional
  public OrderView cancel(Long id) {
    ${NOT_YET(6)}
  }

  /** Step 3: all orders of a trader, the newest first. */
  @Transactional(readOnly = true)
  public List<OrderView> ordersOf(Long trader) {
    return List.of();
  }

  /** Step 3: who waits at which price. */
  @Transactional(readOnly = true)
  public Book book(String symbol) {
    ${NOT_YET(3)}
  }
}
`,
  'Audit.java': `/** Step 8: checks the books, and believes nobody. */
@Service
class Audit {

  @Transactional(readOnly = true)
  public AuditReport check() {
    ${NOT_YET(8)}
  }
}
`,
}

export const SOLUTION = {
  'Ledger.java': `/** What the lines of one asset in one pocket add up to. */
record Sum(Long owner, Pocket pocket, String asset, Long amount) {}

record Leak(String asset, Long amount) {}

interface EntryRepository extends JpaRepository<Entry, Long> {
  List<Entry> findTop30ByOwnerOrderByIdDesc(Long owner);

  @Query("SELECT COALESCE(SUM(e.amount), 0) FROM Entry e WHERE e.owner = :owner AND e.pocket = :pocket AND e.asset = :asset")
  long sum(Long owner, Pocket pocket, String asset);

  @Query("SELECT e.owner, e.pocket, e.asset, SUM(e.amount) FROM Entry e WHERE e.owner = :owner GROUP BY e.owner, e.pocket, e.asset ORDER BY e.asset")
  List<Sum> sumsOf(Long owner);

  /** Everything that isn't zero, apart from the world. */
  @Query("SELECT e.owner, e.pocket, e.asset, SUM(e.amount) FROM Entry e WHERE e.owner <> 0 GROUP BY e.owner, e.pocket, e.asset HAVING SUM(e.amount) <> 0 ORDER BY e.owner, e.asset")
  List<Sum> sums();

  @Query("SELECT e.asset, SUM(e.amount) FROM Entry e GROUP BY e.asset HAVING SUM(e.amount) <> 0 ORDER BY e.asset")
  List<Leak> leaks();
}

/** The books. Whatever changes hands does it here, and nowhere else. */
@Service
class Ledger {
  static final String EUR = "EUR";

  private final EntryRepository entries;

  Ledger(EntryRepository entries) {
    this.entries = entries;
  }

  long balance(Place place, String asset) {
    return entries.sum(place.owner(), place.pocket(), asset);
  }

  /** Alone, a movement is only half of a job, so somebody else has to begin the transaction. */
  @Transactional(propagation = Propagation.MANDATORY)
  public void move(Place from, Place to, String asset, long amount, String why) {
    if (amount == 0) {
      return;
    }
    if (!from.equals(Place.world()) && balance(from, asset) < amount) {
      throw new Refused("Not enough " + asset + " for that.");
    }
    entries.save(new Entry(from, asset, -amount, why));
    entries.save(new Entry(to, asset, amount, why));
  }
}
`,
  'Registry.java': `interface TraderRepository extends JpaRepository<Trader, Long> {

  /** Whoever comes second waits here until the first one is done. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT t FROM Trader t WHERE t.id = :id")
  Optional<Trader> lock(Long id);
}

interface ListingRepository extends JpaRepository<Listing, String> {

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT l FROM Listing l WHERE l.symbol = :symbol")
  Optional<Listing> lock(String symbol);
}

/** Who trades here, and what can be traded. */
@Service
class Registry {
  private final TraderRepository traders;
  private final ListingRepository listings;
  private final EntryRepository entries;
  private final Ledger ledger;

  Registry(TraderRepository traders, ListingRepository listings, EntryRepository entries, Ledger ledger) {
    this.traders = traders;
    this.listings = listings;
    this.entries = entries;
    this.ledger = ledger;
  }

  @Transactional
  public Portfolio join(String name, long cents) {
    Trader trader = traders.save(new Trader(name));
    ledger.move(Place.world(), Place.free(trader.getId()), Ledger.EUR, cents, "brought along");
    return portfolio(trader.getId());
  }

  @Transactional
  public Listing list(String symbol, String name, Long founder, long shares) {
    if (!traders.existsById(founder)) {
      throw new NotFound("There's no trader " + founder + ".");
    }
    if (symbol.equals(Ledger.EUR) || listings.existsById(symbol)) {
      throw new Refused(symbol + " is taken already.");
    }
    ledger.move(Place.world(), Place.free(founder), symbol, shares, "founded " + symbol);
    return listings.save(new Listing(symbol, name, shares));
  }

  @Transactional(readOnly = true)
  public Portfolio portfolio(Long id) {
    Trader trader = traders.findById(id).orElseThrow(() -> new NotFound("There's no trader " + id + "."));
    Map<String, Holding> all = new TreeMap<>();
    for (Sum sum : entries.sumsOf(id)) {
      boolean free = sum.pocket() == Pocket.FREE;
      Holding holding = new Holding(sum.asset(), free ? sum.amount() : 0, free ? 0 : sum.amount());
      all.merge(sum.asset(), holding, (a, b) -> new Holding(a.symbol(), a.free() + b.free(), a.held() + b.held()));
    }
    Holding cash = all.remove(Ledger.EUR);
    List<Holding> shares = all.values().stream().filter(h -> h.free() + h.held() > 0).toList();
    return new Portfolio(id, trader.getName(), cash == null ? 0 : cash.free(), cash == null ? 0 : cash.held(), shares);
  }
}
`,
  'StockOrder.java': `enum Side { BUY, SELL }

enum OrderState { OPEN, FILLED, CANCELLED }

/** Somebody wants to buy or sell. It's not called Order, because ORDER is a word in SQL. */
@Entity
class StockOrder {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private Long trader;
  private String symbol;
  @Enumerated(EnumType.STRING)
  private Side side;
  private Long cents;
  private long shares;
  private long remaining;
  @Enumerated(EnumType.STRING)
  private OrderState state = OrderState.OPEN;
  private String orderKey;

  protected StockOrder() {}

  StockOrder(Long trader, String symbol, Side side, Long cents, long shares, String orderKey) {
    this.trader = trader;
    this.symbol = symbol;
    this.side = side;
    this.cents = cents;
    this.shares = shares;
    this.remaining = shares;
    this.orderKey = orderKey;
  }

  void fill(long shares) {
    mustBeOpen();
    if (shares > remaining) {
      throw new IllegalStateException("Only " + remaining + " shares of order " + id + " remain.");
    }
    remaining -= shares;
    if (remaining == 0) {
      state = OrderState.FILLED;
    }
  }

  void cancel() {
    mustBeOpen();
    state = OrderState.CANCELLED;
  }

  private void mustBeOpen() {
    if (state != OrderState.OPEN) {
      throw new Refused("Order " + id + " is " + state + " already.");
    }
  }

  boolean isAtAnyPrice() { return cents == null; }

  /** Whether this order would trade at that price. */
  boolean accepts(long price) {
    return isAtAnyPrice() || (side == Side.BUY ? price <= cents : price >= cents);
  }

  /** What has to be set aside: money to buy, shares to sell. */
  String asset() {
    return side == Side.BUY ? Ledger.EUR : symbol;
  }

  /** How much of it, for so many shares. Buying at any price, nobody knows that in advance. */
  long worth(long shares) {
    return side == Side.SELL ? shares : isAtAnyPrice() ? 0 : shares * cents;
  }

  /** Whether it's the same wish as this one. */
  boolean isLike(String symbol, Side side, Long cents, long shares) {
    return this.symbol.equals(symbol) && this.side == side && Objects.equals(this.cents, cents) && this.shares == shares;
  }

  public Long getId() { return id; }
  public Long getTrader() { return trader; }
  public String getSymbol() { return symbol; }
  public Side getSide() { return side; }
  public Long getCents() { return cents; }
  public long getShares() { return shares; }
  public long getRemaining() { return remaining; }
  public OrderState getState() { return state; }
  public String getOrderKey() { return orderKey; }
}

/** Which rows have to be locked before an order can be touched. */
record Whose(Long trader, String symbol) {}

interface OrderRepository extends JpaRepository<StockOrder, Long> {
  List<StockOrder> findByTraderOrderByIdDesc(Long trader);

  List<StockOrder> findByState(OrderState state);

  Optional<StockOrder> findByTraderAndOrderKey(Long trader, String orderKey);

  Optional<StockOrder> findFirstBySymbolAndSideAndStateOrderByCentsAscIdAsc(String symbol, Side side, OrderState state);

  Optional<StockOrder> findFirstBySymbolAndSideAndStateOrderByCentsDescIdAsc(String symbol, Side side, OrderState state);

  @Query("SELECT o.cents, SUM(o.remaining), COUNT(o) FROM StockOrder o WHERE o.symbol = :symbol AND o.side = :side AND o.state = :state GROUP BY o.cents ORDER BY o.cents")
  List<Level> levels(String symbol, Side side, OrderState state);

  @Query("SELECT o.trader, o.symbol FROM StockOrder o WHERE o.id = :id")
  Optional<Whose> whose(Long id);
}
`,
  'Refusals.java': START['Refusals.java'].replace(`  @Transactional
  public void note`, `  /** In a transaction of its own, so that it stays when the order is undone. */
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void note`),
  'Matching.java': `/** Finds somebody for an order, and lets the two trade. */
@Component
class Matching {
  private final OrderRepository orders;
  private final TradeRepository trades;
  private final Ledger ledger;

  Matching(OrderRepository orders, TradeRepository trades, Ledger ledger) {
    this.orders = orders;
    this.trades = trades;
    this.ledger = ledger;
  }

  void match(StockOrder order) {
    while (order.getState() == OrderState.OPEN) {
      StockOrder best = best(order).filter(other -> order.accepts(other.getCents())).orElse(null);
      long shares = best == null ? 0 : howMany(order, best);
      if (shares == 0) {
        break;
      }
      settle(order, best, shares);
    }
    if (order.isAtAnyPrice() && order.getState() == OrderState.OPEN) {
      close(order);
    }
  }

  /** Gives back what's still set aside, and ends the order. */
  void close(StockOrder order) {
    ledger.move(Place.held(order.getTrader()), Place.free(order.getTrader()), order.asset(), order.worth(order.getRemaining()), "order " + order.getId() + " ends");
    order.cancel();
  }

  /** The best price of the other side. If there are several, whoever came first. */
  private Optional<StockOrder> best(StockOrder order) {
    return order.getSide() == Side.BUY
        ? orders.findFirstBySymbolAndSideAndStateOrderByCentsAscIdAsc(order.getSymbol(), Side.SELL, OrderState.OPEN)
        : orders.findFirstBySymbolAndSideAndStateOrderByCentsDescIdAsc(order.getSymbol(), Side.BUY, OrderState.OPEN);
  }

  private long howMany(StockOrder order, StockOrder best) {
    long shares = Math.min(order.getRemaining(), best.getRemaining());
    if (order.getSide() == Side.BUY && order.isAtAnyPrice()) {
      return Math.min(shares, ledger.balance(Place.free(order.getTrader()), Ledger.EUR) / best.getCents());
    }
    return shares;
  }

  /** The one who has waited decides the price. */
  private void settle(StockOrder order, StockOrder best, long shares) {
    StockOrder buy = order.getSide() == Side.BUY ? order : best;
    StockOrder sell = order.getSide() == Side.BUY ? best : order;
    long price = best.getCents();
    Trade trade = trades.save(new Trade(order.getSymbol(), price, shares, buy.getTrader(), sell.getTrader()));
    String why = "trade " + trade.getId();

    if (buy.isAtAnyPrice()) {
      ledger.move(Place.free(buy.getTrader()), Place.free(sell.getTrader()), Ledger.EUR, shares * price, why);
    } else {
      ledger.move(Place.held(buy.getTrader()), Place.free(sell.getTrader()), Ledger.EUR, shares * price, why);
      ledger.move(Place.held(buy.getTrader()), Place.free(buy.getTrader()), Ledger.EUR, shares * (buy.getCents() - price), why + " was cheaper");
    }
    ledger.move(Place.held(sell.getTrader()), Place.free(buy.getTrader()), order.getSymbol(), shares, why);
    order.fill(shares);
    best.fill(shares);
  }
}
`,
  'Exchange.java': `/** Where orders come in. */
@Service
class Exchange {
  private final TraderRepository traders;
  private final ListingRepository listings;
  private final OrderRepository orders;
  private final Matching matching;
  private final Refusals refusals;
  private final Ledger ledger;

  Exchange(TraderRepository traders, ListingRepository listings, OrderRepository orders, Matching matching, Refusals refusals, Ledger ledger) {
    this.traders = traders;
    this.listings = listings;
    this.orders = orders;
    this.matching = matching;
    this.refusals = refusals;
    this.ledger = ledger;
  }

  @Transactional
  public OrderView place(Long trader, String symbol, Side side, Long cents, long shares, String key) {
    lock(trader, symbol);
    if (key != null) {
      Optional<StockOrder> before = orders.findByTraderAndOrderKey(trader, key);
      if (before.isPresent()) {
        if (!before.get().isLike(symbol, side, cents, shares)) {
          throw new Refused("The key " + key + " belongs to another order.");
        }
        return OrderView.of(before.get());
      }
    }
    StockOrder order = orders.save(new StockOrder(trader, symbol, side, cents, shares, key));
    setAside(order);
    matching.match(order);
    return OrderView.of(order);
  }

  @Transactional
  public OrderView cancel(Long id) {
    Whose whose = orders.whose(id).orElseThrow(() -> new NotFound("There's no order " + id + "."));
    lock(whose.trader(), whose.symbol());
    // Only now, or it would be the order as it was before somebody else has traded with it.
    StockOrder order = orders.findById(id).orElseThrow();
    matching.close(order);
    return OrderView.of(order);
  }

  @Transactional(readOnly = true)
  public List<OrderView> ordersOf(Long trader) {
    return orders.findByTraderOrderByIdDesc(trader).stream().map(OrderView::of).toList();
  }

  @Transactional(readOnly = true)
  public Book book(String symbol) {
    if (!listings.existsById(symbol)) {
      throw new NotFound("Nobody trades " + symbol + " here.");
    }
    List<Level> bids = orders.levels(symbol, Side.BUY, OrderState.OPEN);
    List<Level> asks = orders.levels(symbol, Side.SELL, OrderState.OPEN);
    return new Book(symbol, bids.reversed(), asks);
  }

  /** Always in this order: first the trader, then the listing. */
  private void lock(Long trader, String symbol) {
    traders.lock(trader).orElseThrow(() -> new NotFound("There's no trader " + trader + "."));
    listings.lock(symbol).orElseThrow(() -> new NotFound("Nobody trades " + symbol + " here."));
  }

  private void setAside(StockOrder order) {
    try {
      ledger.move(Place.free(order.getTrader()), Place.held(order.getTrader()), order.asset(), order.worth(order.getShares()), "order " + order.getId());
    } catch (Refused e) {
      refusals.note(order.getTrader(), order.getSide() + " " + order.getShares() + " " + order.getSymbol(), e.getMessage());
      throw e;
    }
  }
}
`,
  'Audit.java': `/** Checks the books, and believes nobody. While it asks one question after the other, everybody else goes on trading, so it looks at one moment only. */
@Service
class Audit {
  private final EntryRepository entries;
  private final OrderRepository orders;

  Audit(EntryRepository entries, OrderRepository orders) {
    this.entries = entries;
    this.orders = orders;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public AuditReport check() {
    List<String> wrong = new ArrayList<>();
    for (Leak leak : entries.leaks()) {
      wrong.add("All lines of " + leak.asset() + " should make 0, but they make " + leak.amount() + ".");
    }

    Map<Place, Map<String, Long>> held = new LinkedHashMap<>();
    for (Sum sum : entries.sums()) {
      Place place = new Place(sum.owner(), sum.pocket());
      if (sum.amount() < 0) {
        wrong.add("Trader " + sum.owner() + " has " + sum.amount() + " " + sum.asset() + ".");
      }
      if (sum.pocket() == Pocket.HELD) {
        held.computeIfAbsent(place, p -> new TreeMap<>()).put(sum.asset(), sum.amount());
      }
    }
    for (StockOrder order : orders.findByState(OrderState.OPEN)) {
      held.computeIfAbsent(Place.held(order.getTrader()), p -> new TreeMap<>()).merge(order.asset(), -order.worth(order.getRemaining()), Long::sum);
    }
    held.forEach((place, assets) -> assets.forEach((asset, amount) -> {
      if (amount != 0) {
        wrong.add("Trader " + place.owner() + " has " + amount + " " + asset + " set aside, and no order needs it.");
      }
    }));
    return new AuditReport(wrong);
  }
}
`,
}
