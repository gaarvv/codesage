// What Tulip gets at home: a database that stays, and tests with a real crowd.
import { file } from '../parts.js'

export const NOTES = [
  '## Try it with a crowd',
  'Open the page in two windows, be Ada in one of them and Bo in the other, and trade with yourself. Or let the robots do it. The lamp at the top asks the audit after each order whether the books are still right. Click it to ask again.',
  '`ExchangeTest` is less polite: eight threads send 400 orders at once, while the audit looks at the books again and again. Take the `@Lock` away in `Registry.java`, and run it once more. It’s worth seeing.',
  'Your exchange is in the folder `data`, and is still there after a restart.',
]

export const HOME = [
  file('home.properties', `# The database is a file, so the market is still there tomorrow.
spring.datasource.url=jdbc:h2:file:./data/tulip
`),
  file('StockOrderTest.java', `/** The rules of a single order. They need no database and no Spring, so this takes a few milliseconds. */
class StockOrderTest {

  private StockOrder buying(long shares) {
    return new StockOrder(1L, "TULP", Side.BUY, 1000L, shares, null);
  }

  @Test
  void itIsFilledWhenNothingRemains() {
    StockOrder order = buying(10);
    order.fill(4);
    assertEquals(6, order.getRemaining());
    assertEquals(OrderState.OPEN, order.getState());

    order.fill(6);
    assertEquals(OrderState.FILLED, order.getState());
  }

  @Test
  void itCannotEndTwice() {
    StockOrder order = buying(10);
    order.cancel();
    assertThrows(Refused.class, order::cancel);
    assertThrows(Refused.class, () -> order.fill(1));
  }

  @Test
  void itCannotBeFilledFurtherThanItsEnd() {
    StockOrder order = buying(10);
    assertThrows(RuntimeException.class, () -> order.fill(11));
    assertEquals(10, order.getRemaining());
  }
}
`),
  file('ExchangeTest.java', `import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Starts the whole app with an empty database, and lets a crowd in. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:test", "spring.jpa.show-sql=false"})
class ExchangeTest {

  @Autowired
  private Registry registry;

  @Autowired
  private Exchange exchange;

  @Autowired
  private Audit audit;

  @Test
  void aBuyerPaysThePriceOfTheOneWhoWaited() {
    Long bo = registry.join("Bo", 0).id();
    Long ada = registry.join("Ada", 100000).id();
    registry.list("ROSE", "Roses", bo, 10);

    exchange.place(bo, "ROSE", Side.SELL, 1000L, 10, null);
    OrderView order = exchange.place(ada, "ROSE", Side.BUY, 1500L, 10, null);

    assertEquals(OrderState.FILLED, order.state());
    assertEquals(90000, registry.portfolio(ada).cash());
    assertEquals(10000, registry.portfolio(bo).cash());
  }

  @Test
  void whateverTheCrowdDoesTheBooksAreRight() throws Exception {
    List<Long> people = new ArrayList<>();
    for (int i = 1; i <= 8; i++) {
      people.add(registry.join("Trader " + i, 100000).id());
    }
    registry.list("TULP", "Tulips", people.getFirst(), 800);
    for (Long trader : people.subList(1, 8)) {
      exchange.place(trader, "TULP", Side.BUY, 100L, 100, null);
    }
    exchange.place(people.getFirst(), "TULP", Side.SELL, 100L, 700, null);

    try (ExecutorService crowd = Executors.newFixedThreadPool(9)) {
      List<Callable<Void>> days = new ArrayList<>();
      for (Long trader : people) {
        days.add(() -> trade(trader, new Random(trader)));
      }
      days.add(this::lookAtTheBooks);
      for (Future<Void> day : crowd.invokeAll(days)) {
        day.get();
      }
    }

    long money = 0;
    long shares = 0;
    for (Long trader : people) {
      Portfolio portfolio = registry.portfolio(trader);
      money += portfolio.cash() + portfolio.cashHeld();
      shares += portfolio.shares().stream().mapToLong(s -> s.free() + s.held()).sum();
    }
    assertEquals(800000, money);
    assertEquals(800, shares);
    assertEquals(List.of(), audit.check().wrong());
  }

  /** Fifty orders of one trader. Being refused is part of the game, but anything else is a mistake. */
  private Void trade(Long trader, Random random) {
    for (int i = 0; i < 50; i++) {
      Side side = random.nextBoolean() ? Side.BUY : Side.SELL;
      Long cents = random.nextInt(6) == 0 ? null : 90L + random.nextInt(21);
      try {
        OrderView order = exchange.place(trader, "TULP", side, cents, 1 + random.nextInt(20), trader + "-" + i);
        if (order.state() == OrderState.OPEN && random.nextInt(4) == 0) {
          exchange.cancel(order.id());
        }
      } catch (Refused e) {
        // Not enough money or shares, or somebody was faster than the cancel.
      }
    }
    return null;
  }

  private Void lookAtTheBooks() {
    for (int i = 0; i < 40; i++) {
      assertEquals(List.of(), audit.check().wrong());
    }
    return null;
  }
}
`),
]
