// The test of module 12.
import { ask, asks, telling } from '../../checks.js'
import { file, seed } from './parts.js'

const quick = ms => reply => (reply.ms <= ms ? null : `The answer took ${(reply.ms / 1000).toFixed(1)} s. It should be there after ${ms / 1000} s at the latest.`)

export default {
  questions: [
    ask('What happens on the second call with the same city?', ['The method doesn’t run, and the remembered answer comes back', 'The method runs again', 'It throws, as the answer exists already', 'It waits until the first is done'], 'That’s the point of a cache: do the slow work once.', '@Cacheable("weather")\npublic String forecast(String city) { … }'),
    ask('A price is changed in the database by another program. For how long does your cache show the old one?', ['Until the answer expires, or for ever if it never does', 'Until somebody asks again', 'Not at all, `@CacheEvict` sees to that', 'Until the transaction is over'], '`@CacheEvict` only knows about changes that go through your method. For all the others, an answer needs an age at which it’s thrown away.'),
    ask('Three offices need 1, 2 and 3 seconds for an answer. You ask all of them at the same time, and then wait for all of them. When do you have everything?', ['After 3 seconds', 'After 6 seconds', 'After 2 seconds', 'After 1 second'], 'You wait for the slowest one. So a time limit for the slowest helps more than anything else.'),
    ask('This should ask all offices at once, but it takes as long as before. Why?', ['A stream takes one office after the other, and waits for its answer before the next one is asked', 'The pool is too small', '`join()` starts the work', 'Virtual threads are slower'], 'Each element goes through all steps before the next one begins. Collect the promises with `toList()` first, and only then wait for them.', 'offices.stream()\n    .map(office -> CompletableFuture.supplyAsync(office::ask, pool))\n    .map(CompletableFuture::join)\n    .toList();'),
    ask('A method with `@Async` and `void` throws an exception. Who hears about it?', ['Nobody but the log', 'Whoever has called it', 'The `@ExceptionHandler`', 'The browser gets a 500'], 'The caller has long gone on. So something that matters needs a place where it can say how it went: a row in the database, for example.'),
    ask('The pool has 8 threads and a queue without an end. Each minute, 1,000 jobs come in, and 800 get done. What will happen?', ['The queue grows until the memory is full, and nobody notices until then', 'Spring starts more threads', 'The jobs get quicker', 'After the 1,000th job, there’s an exception'], 'A queue only helps with a rush that ends. Give it a limit, so that somebody hears “no” in time.'),
    ask('A confirmation goes out by mail, but the booking isn’t in the database. How can that be?', ['The mail went out inside the transaction, and then the transaction was rolled back', 'The mail server was too quick', 'The listener was called twice', 'The database is on another machine'], 'With `@TransactionalEventListener`, the mail waits until the booking is saved for good.'),
    ask('Which method runs at half past six on weekdays?', ['`@Scheduled(cron = "0 30 6 * * MON-FRI")`', '`@Scheduled(cron = "30 6 * * MON-FRI")`', '`@Scheduled(cron = "0 6 30 * * MON-FRI")`', '`@Scheduled(fixedRate = 630)`'], 'Spring has six fields, and the seconds come first. On Linux there are only five, and that’s what the second one looks like.'),
    ask('A round takes 40 seconds. It has `fixedDelay = 60_000`. How much time is there between two beginnings?', ['100 seconds', '60 seconds', '40 seconds', '20 seconds'], '`fixedDelay` rests after each round: 40 of work, and 60 of rest. With `fixedRate`, it would be 60.'),
    ask('The app runs three times, and each copy has the same `@Scheduled` method. How often does each customer get the reminder?', ['Three times, unless they agree on who does it', 'Once, Spring sees to that', 'Once, if the database is the same', 'Not at all, as they block each other'], 'None of the copies knows about the others. One row in a table that only one of them can take is enough to agree.'),
    ask('None of the timetables in an app has run for an hour, and there’s no error in the log. What’s your first guess?', ['One round hangs, and all of them share a single thread', 'The clocks have changed', 'The database has thrown away the timetable', 'The cache is full'], 'By default, there’s only `scheduling-1`. Whoever waits for ever in there stops all the others. Look at what the thread is doing, and give every wait an end.'),
    ask('Which of these calls shouldn’t be tried again?', ['“There’s no customer with this number”', '“The line is busy”', '“Try again in a moment”', 'No answer after two seconds'], 'It won’t get better by asking. All the others can be over in a moment.'),
    ask('You ask a bank to take 40.00 from a card. There’s no answer. What has to be true before you try again?', ['Both tries carry the same number, so that the bank can tell', 'A second must have passed', 'The first one must be rolled back', 'Nothing, no answer means that nothing has happened'], 'Perhaps only the answer got lost, and the money is already gone.'),
    ask('What does it mean if 0 comes back from this?', ['Somebody else was quicker, and nothing has changed', 'The job has the number 0', 'It worked, without any errors', 'The transaction is still running'], 'Look and take is one single step here. The database lets only one of them through, however many come at the same moment.', '@Modifying\n@Query("update Job j set j.state = RUNNING where j.id = :id and j.state = WAITING")\nint claim(Long id);'),
  ],
  tasks: [
    {
      name: 'Forty languages, one translator', task: 'A restaurant has its menu in every language. Each translated dish costs 9 cents. Somebody has written `@Cacheable` above `translate`, and still, every guest who opens the menu costs 27 cents. Find out why, and put it right: each dish is paid once for each language. And if the cook changes the text of a dish, everybody must see the new one.',
      starter: `@Configuration
@EnableCaching
class CacheConfig {}

@Service
class MenuService {
  private final Kitchen kitchen;
  private final Translator translator;

  MenuService(Kitchen kitchen, Translator translator) {
    this.kitchen = kitchen;
    this.translator = translator;
  }

  public List<String> menu(String language) {
    return kitchen.dishes().stream().map(dish -> translate(dish, language)).toList();
  }

  @Cacheable("dishes")
  public String translate(int dish, String language) {
    return translator.translate(kitchen.text(dish), language);
  }

  public void change(int dish, String text) {
    kitchen.write(dish, text);
  }
}
`,
      solution: `@Configuration
@EnableCaching
class CacheConfig {}

@Service
class MenuService {
  private final Kitchen kitchen;
  private final Dictionary dictionary;

  MenuService(Kitchen kitchen, Dictionary dictionary) {
    this.kitchen = kitchen;
    this.dictionary = dictionary;
  }

  public List<String> menu(String language) {
    return kitchen.dishes().stream().map(dish -> dictionary.translate(kitchen.text(dish), language)).toList();
  }

  public void change(int dish, String text) {
    kitchen.write(dish, text);
  }
}

/** It only knows texts. A new text is a new question, so nothing has to be thrown away. */
@Service
class Dictionary {
  private final Translator translator;

  Dictionary(Translator translator) {
    this.translator = translator;
  }

  @Cacheable("dishes")
  public String translate(String text, String language) {
    return translator.translate(text, language);
  }
}
`,
      given: [file('Restaurant.java', `@Component
class Kitchen {
  private final Map<Integer, String> texts = new TreeMap<>(Map.of(1, "Soup", 2, "Fish", 3, "Cake"));

  List<Integer> dishes() { return List.copyOf(texts.keySet()); }

  String text(int dish) { return texts.get(dish); }

  void write(int dish, String text) { texts.put(dish, text); }
}

/** Very good, and not for free. */
@Component
class Translator {
  private int cents = 0;

  String translate(String text, String language) {
    cents += 9;
    return text + " (" + language + ")";
  }

  int cents() { return cents; }
}

@RestController
class MenuController {
  private final MenuService menus;
  private final Translator translator;

  MenuController(MenuService menus, Translator translator) {
    this.menus = menus;
    this.translator = translator;
  }

  @GetMapping("/menu/{language}")
  List<String> menu(@PathVariable String language) { return menus.menu(language); }

  @PutMapping("/dishes/{dish}")
  void change(@PathVariable int dish, @RequestParam String text) { menus.change(dish, text); }

  @GetMapping("/cents")
  int cents() { return translator.cents(); }
}
`)],
      tests: [
        asks('The second guest costs nothing', ['GET /menu/fr', { body: ['Soup (fr)', 'Fish (fr)', 'Cake (fr)'] }], ['GET /menu/fr', { body: ['Soup (fr)', 'Fish (fr)', 'Cake (fr)'] }], ['GET /cents', { body: 27 }]),
        asks('Each language has its own menu', ['GET /menu/fr', {}], ['GET /menu/it', { body: ['Soup (it)', 'Fish (it)', 'Cake (it)'] }], ['GET /menu/fr', { body: ['Soup (fr)', 'Fish (fr)', 'Cake (fr)'] }], ['GET /cents', { body: 54 }]),
        telling('The fish is sold out, and becomes a pie.', asks('Everybody sees the new dish', ['GET /menu/fr', {}], ['GET /menu/it', {}], ['PUT /dishes/2?text=Pie', {}], ['GET /menu/fr', { body: ['Soup (fr)', 'Pie (fr)', 'Cake (fr)'] }], ['GET /menu/it', { body: ['Soup (it)', 'Pie (it)', 'Cake (it)'] }])),
      ],
    },
    {
      name: 'Who’s the cheapest?', task: 'Four companies sail to the island, and each of them needs its time for a price. Ask all of them **at the same time**. Whoever hasn’t answered after 400 ms, or has an error, is left out. The cheapest comes first.',
      starter: `record Quote(String company, int cents) {}

@Service
class CrossingService {
  private final List<Company> companies;

  CrossingService(List<Company> companies) {
    this.companies = companies;
  }

  List<Quote> quotes(int cars) {
    return companies.stream()
        .map(company -> new Quote(company.name(), company.price(cars)))
        .toList();
  }
}
`,
      solution: `record Quote(String company, int cents) {}

@Service
class CrossingService {
  private final ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor();
  private final List<Company> companies;

  CrossingService(List<Company> companies) {
    this.companies = companies;
  }

  List<Quote> quotes(int cars) {
    List<CompletableFuture<Quote>> asked = companies.stream().map(company -> ask(company, cars)).toList();
    return asked.stream()
        .map(CompletableFuture::join)
        .filter(quote -> quote != null)
        .sorted(Comparator.comparing(Quote::cents))
        .toList();
  }

  private CompletableFuture<Quote> ask(Company company, int cars) {
    return CompletableFuture.supplyAsync(() -> new Quote(company.name(), company.price(cars)), pool)
        .completeOnTimeout(null, 400, TimeUnit.MILLISECONDS)
        .exceptionally(e -> null);
  }
}
`,
      given: [file('Companies.java', `interface Company {
  String name();

  /** Takes a while, and can go wrong. */
  int price(int cars);
}

@Configuration
class Harbour {

  @Bean
  Company red() { return new Ship("Red Line", 5200, 200); }

  @Bean
  Company north() { return new Ship("North", 4100, 200); }

  @Bean
  Company gull() { return new Ship("Gull", 4700, 200); }

  /** The cheapest of all. But it writes its prices by hand. */
  @Bean
  Company oldOle() { return new Ship("Old Ole", 900, 3000); }
}

record Ship(String name, int cents, int millis) implements Company {

  @Override
  public int price(int cars) {
    try {
      Thread.sleep(millis);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
    if (name.equals("Gull") && cars > 3) {
      throw new IllegalArgumentException("A gull can't carry that much");
    }
    return cents * cars;
  }
}

@RestController
class CrossingController {
  private final CrossingService crossings;

  CrossingController(CrossingService crossings) {
    this.crossings = crossings;
  }

  @GetMapping("/quotes")
  List<Quote> quotes(@RequestParam int cars) { return crossings.quotes(cars); }
}
`)],
      tests: [
        asks('The cheapest comes first', ['GET /quotes?cars=1', { body: [{ company: 'North', cents: 4100 }, { company: 'Gull', cents: 4700 }, { company: 'Red Line', cents: 5200 }] }]),
        telling('Three of them need 0.2 s, and Old Ole needs 3.', asks('Nobody waits for Old Ole', ['GET /quotes?cars=2', { that: quick(800) }])),
        telling('With four cars, the Gull throws an exception.', asks('One error doesn’t spoil the others', ['GET /quotes?cars=4', { body: [{ company: 'North', cents: 16400 }, { company: 'Red Line', cents: 20800 }], that: quick(800) }])),
      ],
    },
    {
      name: 'Goal!', task: 'After each goal, the app sends a message to a million phones. But sometimes, the referee looks at the pictures and takes the goal back. Then `Referee.check` throws `Offside`, everything is undone, and a million people are happy about nothing. Let `MatchService` only say `GoalScored`. The message goes out once the goal is saved for good, and if the message service is away, the goal still counts.',
      starter: `record GoalScored(String team, int minute) {}

@Service
class MatchService {
  private final GoalRepository goals;
  private final Referee referee;
  private final Phones phones;

  MatchService(GoalRepository goals, Referee referee, Phones phones) {
    this.goals = goals;
    this.referee = referee;
    this.phones = phones;
  }

  @Transactional
  public void goal(String team, int minute) {
    goals.save(new Goal(team, minute));
    phones.tell("Goal for " + team + "!");
    referee.check(team, minute);
  }
}
`,
      solution: `record GoalScored(String team, int minute) {}

@Service
class MatchService {
  private final GoalRepository goals;
  private final Referee referee;
  private final ApplicationEventPublisher events;

  MatchService(GoalRepository goals, Referee referee, ApplicationEventPublisher events) {
    this.goals = goals;
    this.referee = referee;
    this.events = events;
  }

  @Transactional
  public void goal(String team, int minute) {
    goals.save(new Goal(team, minute));
    events.publishEvent(new GoalScored(team, minute));
    referee.check(team, minute);
  }
}

@Component
class Shout {
  private final Phones phones;

  Shout(Phones phones) {
    this.phones = phones;
  }

  @TransactionalEventListener
  void shout(GoalScored goal) {
    phones.tell("Goal for " + goal.team() + "!");
  }
}
`,
      given: [file('Match.java', `@Entity
class Goal {
  @Id
  @GeneratedValue
  private Long id;
  private String team;
  private int atMinute;

  protected Goal() {}

  Goal(String team, int atMinute) {
    this.team = team;
    this.atMinute = atMinute;
  }
}

interface GoalRepository extends JpaRepository<Goal, Long> {
  long countByTeam(String team);
}

@ResponseStatus(HttpStatus.CONFLICT)
class Offside extends RuntimeException {}

@Component
class Referee {

  /** In minute 13, somebody always stands too far in front. */
  void check(String team, int minute) {
    if (minute == 13) {
      throw new Offside();
    }
  }
}

@Component
class Phones {
  private final List<String> messages = new ArrayList<>();
  private boolean away = false;

  void tell(String text) {
    if (away) {
      throw new IllegalStateException("The message service is away");
    }
    messages.add(text);
  }

  List<String> messages() { return messages; }
  void goAway() { away = true; }
}

@RestController
class MatchController {
  private final MatchService match;
  private final GoalRepository goals;
  private final Phones phones;

  MatchController(MatchService match, GoalRepository goals, Phones phones) {
    this.match = match;
    this.goals = goals;
    this.phones = phones;
  }

  @PostMapping("/goals")
  void goal(@RequestParam String team, @RequestParam int minute) { match.goal(team, minute); }

  @GetMapping("/goals/{team}")
  long goals(@PathVariable String team) { return goals.countByTeam(team); }

  @GetMapping("/messages")
  List<String> messages() { return phones.messages(); }

  @PostMapping("/phones/away")
  void away() { phones.goAway(); }
}
`)],
      rules: [{ test: /^(?![\s\S]*class MatchService \{(?:(?!\n\}\n)[\s\S])*\bPhones\b)/, message: '`MatchService` still knows about the phones. It should only say what has happened.' }],
      tests: [
        asks('A goal, and everybody hears about it', ['POST /goals?team=Harbour&minute=7', {}], ['GET /goals/Harbour', { body: 1 }], ['GET /messages', { body: ['Goal for Harbour!'] }]),
        telling('Minute 13. The referee takes it back.', asks('Nobody is happy about nothing', ['POST /goals?team=Harbour&minute=13', { status: 409 }], ['GET /goals/Harbour', { body: 0 }], ['GET /messages', { body: [] }])),
        asks('The goal counts, even if nobody can be told', ['POST /phones/away', {}], ['POST /goals?team=Harbour&minute=80', { status: 200 }], ['GET /goals/Harbour', { body: 1 }]),
        asks('After a goal that didn’t count, the next one does', ['POST /goals?team=Harbour&minute=13', { status: 409 }], ['POST /goals?team=Harbour&minute=14', {}], ['GET /goals/Harbour', { body: 1 }], ['GET /messages', { body: ['Goal for Harbour!'] }]),
      ],
    },
    {
      name: 'Table 7 is free again', task: 'Whoever picks a table in a restaurant has it for 15 minutes to confirm. Then it’s free again, by itself. In `DinnerTables`, write `hold` and `setFree` as **one update each**: two people may click at the same moment, and there are two copies of the app. `Waiter` looks at the tables again and again, with a rest of `tables.rest` after each round, or a minute if there’s no such setting.',
      starter: `interface DinnerTables extends JpaRepository<DinnerTable, Integer> {
  List<DinnerTable> findByGuestIsNullOrderByNumber();

  // hold: gives a free table to a guest, until then. 1: you've got it. 0: somebody else has.

  // setFree: takes the guest away from all tables whose time is over.

}

@Service
class Waiter {
  private final DinnerTables tables;
  private final Duration hold;

  Waiter(DinnerTables tables, @Value("\${tables.hold:15m}") Duration hold) {
    this.tables = tables;
    this.hold = hold;
  }

  /** Does the guest get the table? */
  boolean hold(int number, String guest) {
    return false;
  }

  void lookAround() {
  }
}
`,
      solution: `@Configuration
@EnableScheduling
class Timetable {}

interface DinnerTables extends JpaRepository<DinnerTable, Integer> {
  List<DinnerTable> findByGuestIsNullOrderByNumber();

  @Modifying
  @Transactional
  @Query("update DinnerTable t set t.guest = :guest, t.heldUntil = :until where t.number = :number and t.guest is null")
  int hold(int number, String guest, Instant until);

  @Modifying
  @Transactional
  @Query("update DinnerTable t set t.guest = null, t.heldUntil = null where t.heldUntil <= :now")
  int setFree(Instant now);
}

@Service
class Waiter {
  private final DinnerTables tables;
  private final Duration hold;

  Waiter(DinnerTables tables, @Value("\${tables.hold:15m}") Duration hold) {
    this.tables = tables;
    this.hold = hold;
  }

  /** Does the guest get the table? */
  boolean hold(int number, String guest) {
    return tables.hold(number, guest, Instant.now().plus(hold)) == 1;
  }

  @Scheduled(fixedDelayString = "\${tables.rest:1m}")
  void lookAround() {
    tables.setFree(Instant.now());
  }
}
`,
      given: [file('DinnerTable.java', `@Entity
class DinnerTable {
  @Id
  private Integer number;
  private String guest;
  private Instant heldUntil;

  protected DinnerTable() {}

  DinnerTable(int number) { this.number = number; }

  public Integer getNumber() { return number; }
  public String getGuest() { return guest; }
  public Instant getHeldUntil() { return heldUntil; }
}

@RestController
class TableController {
  private final DinnerTables tables;
  private final Waiter waiter;

  TableController(DinnerTables tables, Waiter waiter) {
    this.tables = tables;
    this.waiter = waiter;
  }

  @GetMapping("/tables/free")
  List<Integer> free() {
    return tables.findByGuestIsNullOrderByNumber().stream().map(DinnerTable::getNumber).toList();
  }

  @GetMapping("/tables/{number}")
  Optional<DinnerTable> table(@PathVariable int number) { return tables.findById(number); }

  @PostMapping("/tables/{number}/hold")
  ResponseEntity<Void> hold(@PathVariable int number, @RequestParam String guest) {
    return ResponseEntity.status(waiter.hold(number, guest) ? HttpStatus.OK : HttpStatus.CONFLICT).build();
  }
}
`), seed('DinnerTable', 'DinnerTables', 'tables', ['5', '7', '9'])],
      tests: [
        asks('Ada gets the table, and Bo doesn’t', ['POST /tables/7/hold?guest=Ada', { status: 200 }], ['POST /tables/7/hold?guest=Bo', { status: 409 }], ['GET /tables/7', { has: { guest: 'Ada' } }], ['GET /tables/free', { body: [5, 9] }]),
        { ...telling('Ada never confirms.', asks('After a quarter of an hour, the table is free', ['POST /tables/7/hold?guest=Ada', { status: 200 }], ['WAIT 840s'], ['GET /tables/free', { body: [5, 9] }], ['WAIT 125s'], ['GET /tables/free', { body: [5, 7, 9] }], ['POST /tables/7/hold?guest=Bo', { status: 200 }], ['GET /tables/7', { has: { guest: 'Bo' } }])), hereOnly: true },
        { ...telling('With `tables.hold=2s` and `tables.rest=200ms`.', asks('Both times come from the settings', ['POST /tables/7/hold?guest=Ada', { status: 200 }], ['GET /tables/free', { body: [5, 9] }], ['WAIT 3s'], ['GET /tables/free', { body: [5, 7, 9] }])), settings: { 'tables.hold': '2s', 'tables.rest': '200ms' } },
        { name: 'Two clicks at the same moment', given: 'Ada and Bo click on table 7. Both have seen that it’s free.', hereOnly: true, run: t => t.atOnce({ callers: [['Ada', u => u.http('POST', '/tables/7/hold?guest=Ada')], ['Bo', u => u.http('POST', '/tables/7/hold?guest=Bo')]], judge: replies => { const won = replies.filter(r => r.status === 200).length; return won === 1 ? null : won ? 'Both have been told that they have table 7' : 'Nobody has got table 7' } }) },
      ],
    },
    {
      name: 'Cent by cent', task: 'A machine at the harbour counts coins, and the bank wants to hear about each full bag. Its line is often busy. Then `Bank.bring` throws `LineBusy`: try it again up to three times, after 100, 200 and 400 ms. If a bag has the wrong weight, it throws `WrongWeight`, and that won’t get better. And sometimes the bag is counted, but the answer gets lost, so all tries for a bag must carry the same number.',
      starter: `@Service
class CoinService {
  private final Bank bank;

  CoinService(Bank bank) {
    this.bank = bank;
  }

  public String bring(int bag, int cents) {
    return bank.bring(UUID.randomUUID().toString(), cents);
  }
}
`,
      solution: `@Configuration
@EnableResilientMethods
class RetryConfig {}

@Service
class CoinService {
  private final Bank bank;

  CoinService(Bank bank) {
    this.bank = bank;
  }

  @Retryable(includes = LineBusy.class, maxRetries = 3, delay = 100, multiplier = 2)
  public String bring(int bag, int cents) {
    return bank.bring("bag-" + bag, cents);
  }
}
`,
      given: [file('Bank.java', `@ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
class LineBusy extends RuntimeException {}

@ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT)
class WrongWeight extends RuntimeException {}

@Component
class Bank {
  private final Map<String, Integer> bags = new HashMap<>();
  private int calls = 0;
  private int busyFor = 0;
  private boolean losesAnswer = false;

  synchronized String bring(String number, int cents) {
    calls++;
    if (busyFor > 0) {
      busyFor--;
      throw new LineBusy();
    }
    if (cents % 5 != 0) {
      throw new WrongWeight();
    }
    bags.put(number, cents);
    if (losesAnswer) {
      losesAnswer = false;
      throw new LineBusy();
    }
    return "Thank you";
  }

  synchronized int total() { return bags.values().stream().mapToInt(Integer::intValue).sum(); }
  synchronized int calls() { return calls; }
  synchronized void busyFor(int times) { busyFor = times; }
  synchronized void loseAnswer() { losesAnswer = true; }
}

@RestController
class CoinController {
  private final CoinService coins;
  private final Bank bank;

  CoinController(CoinService coins, Bank bank) {
    this.coins = coins;
    this.bank = bank;
  }

  @PostMapping("/bags/{bag}")
  String bring(@PathVariable int bag, @RequestParam int cents) { return coins.bring(bag, cents); }

  @GetMapping("/bank/total")
  int total() { return bank.total(); }

  @GetMapping("/bank/calls")
  int calls() { return bank.calls(); }

  @PostMapping("/bank/busy/{times}")
  void busy(@PathVariable int times) { bank.busyFor(times); }

  @PostMapping("/bank/loses-answer")
  void lose() { bank.loseAnswer(); }
}
`)],
      tests: [
        asks('If the line is free, one call is enough', ['POST /bags/1?cents=500', { body: 'Thank you' }], ['GET /bank/total', { body: 500 }], ['GET /bank/calls', { body: 1 }]),
        telling('100 + 200 + 400 ms are 0.7 s.', asks('Busy three times, and then it works', ['POST /bank/busy/3', {}], ['POST /bags/1?cents=500', { body: 'Thank you', that: r => (r.ms >= 650 ? null : `It only took ${Math.round(r.ms)} ms. The pauses should be 100, 200 and 400 ms.`) }], ['GET /bank/calls', { body: 4 }])),
        asks('Busy four times: that’s it', ['POST /bank/busy/4', {}], ['POST /bags/1?cents=500', { status: 503 }], ['GET /bank/calls', { body: 4 }], ['GET /bank/total', { body: 0 }]),
        asks('The wrong weight stays wrong', ['POST /bags/1?cents=503', { status: 422 }], ['GET /bank/calls', { body: 1 }]),
        telling('The bank counts bag 1, but the answer never arrives.', asks('No bag is counted twice', ['POST /bank/loses-answer', {}], ['POST /bags/1?cents=500', { body: 'Thank you' }], ['POST /bags/2?cents=200', { body: 'Thank you' }], ['GET /bank/total', { body: 700 }])),
      ],
    },
  ],
}
