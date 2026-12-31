// The test of module 13.
import { ask, telling } from '../../checks.js'
import { among, askedOnly, file } from './parts.js'

const within = ms => reply => (reply.ms <= ms ? null : `The answer took ${(reply.ms / 1000).toFixed(1)} s. It should be there after ${ms / 1000} s at the latest.`)
/** The third comes while the second waits, and the second while the first does. */
const together = (who, line, want) => async t => {
  const got = []
  const go = n => async () => { if (n + 1 < want.length) t.during(who, go(n + 1)); const reply = await t.http(...line); got[n] = reply.status; return reply }
  await go(0)()
  t.assert.equal([...got], want, 'the answers to those who came at the same time')
}

const OLD_TIDE = { place: 'Rye', high: '14:20', metres: 3.1 }
const NEW_TIDE = { place: 'Rye', highWater: '14:20', height: { metres: 3.1, feet: 10.2 } }
const tides = body => ({ tides: { 'GET /tides/:place': body } })
const PLAN = () => ({ trains: { 'GET /trains/:train': { train: 'NL7', departs: '21:14', arrives: '07:40' } }, berths: { 'GET /berths/:train': { free: 12 } } })
const LIGHT = () => ({ lighthouse: { 'GET /report': { wind: 'west', metres: 2 } } })
const KNIVES = () => ({ engraver: { 'POST /jobs': ({ body }) => ({ status: 201, body: { text: `for ${body.name}` } }) } })
const BANK = () => ({ bank: { 'POST /payments': { status: 201, body: { number: 4711 } } } })
const ORDER = (id, more) => [`POST /orders/${id}/payment`, more]
/** All tries carried the same number, and another order has another one. */
const keys = (...want) => t => {
  const got = t.calls('bank').map(c => c.headers['idempotency-key'])
  if (got.some(k => !k)) return 'The bank was asked without the header Idempotency-Key.'
  const names = [...new Set(got)]
  t.assert.equal(got.map(k => names.indexOf(k)), want, 'which try had which key (0 is the first one, 1 the second)')
}

export default {
  questions: [
    ask('You ask another service with a `RestClient` that has no time limit. It takes the call, and then says nothing. What happens to your thread?', ['It waits, for as long as the other one likes', 'It gets a 504 after a second', 'It goes on, and the answer comes later', 'Spring asks another copy'], 'Nobody ends it for you. Two hundred of those, and your own app is as silent as the other one. So each call needs a limit.'),
    ask('What does the fares office hear if somebody travels from `Rye & Sea`?', ['`from=Rye `, and a second parameter with the name ` Sea`', '`from=Rye & Sea`', 'Nothing, Spring throws an exception', '`from=Rye%20%26%20Sea`'], 'The `&` begins a new parameter. With `uri("/fares?from={from}", from)`, it’s packed, and arrives as part of the name.', 'http.get().uri("/fares?from=" + from)'),
    ask('A `POST /payments` ends with a timeout. What do you know?', ['Nothing. Perhaps it was paid, perhaps not', 'It wasn’t paid', 'It was paid', 'The bank is down'], 'The limit has ended your waiting, but not their work. Whoever tries again needs a key by which the bank knows the first try.'),
    ask('Three services stand in a row, and each of them tries three times if the next one fails. The last one is down. How often is it asked for one click?', ['27 times', '3 times', '9 times', '6 times'], '3 × 3 × 3. So repeat in one place only, best close to the one who fails, with a pause that grows.'),
    ask('A fuse is out, and its pause is over. Ten calls come at once. How many should get through?', ['One, to see whether it works again', 'All ten', 'None', 'Five, to be careful'], 'Somebody who’s just getting up again shouldn’t be trampled down. If the one works, all the others follow.'),
    ask('Which answer of a neighbour shouldn’t count for the fuse?', ['`404`, there’s no such train', '`503`, come back later', 'No answer within the limit', '`Connection refused`'], 'It works perfectly, and has said no. If that counted, three typing mistakes would cut the line for everybody.'),
    ask('The recommendations at the bottom of your shop take 30 seconds today. Nobody can pay any more. What was missing?', ['A limit for how many calls may wait for the recommendations at the same time', 'More memory', 'A bigger database', 'A second try'], 'All threads or connections waited for something that nobody needs in order to pay. With a wall around each neighbour, only its own places are full.'),
    ask('Each copy of a service calls the registry every 2 seconds, and is left out after 6 seconds of silence. One copy loses its power. What will some callers see?', ['For up to 6 seconds, they’re still sent there, and have to try another one', 'Nothing, the registry knows at once', 'All copies are gone', 'The copy says goodbye first'], 'A list of who’s there is always a little old. So whoever uses it must be able to cope with a wrong address.'),
    ask('Which change can break the apps of others that use your API?', ['`price` is now called `amount`', 'There’s a new field `currency`', 'There’s a new address `/trains/{id}/map`', 'The answer comes twice as fast'], 'Adding is harmless, as long as everybody skips what they don’t know. Renaming, removing and changing a type break a promise.'),
    ask('Version 2 of your API is out. When may you switch off version 1?', ['When its answers have carried the date for a while, and your numbers show that hardly anybody uses it', 'At once, as version 2 can do more', 'After one release', 'Never'], '`Deprecation` and `Sunset` tell programs, and your logs tell you who’s still there. Then you can talk to exactly those.'),
    ask('One request goes through five services, and one of them has written an error into its log. How do you find the lines of the other four?', ['By a number that the first one makes, and that everybody passes on and writes into each line', 'By the time', 'By the name of the user', 'By the thread'], 'With 400 requests in a second, the time isn’t enough. The number goes along in a header, from the first door to the last.'),
    ask('Two copies of the berths office get turns, one call each. Since noon, one of them needs ten times as long. What’s better than turns?', ['Always the copy with the fewest open calls', 'Ask both each time', 'A longer time limit', 'Three tries'], 'With turns, the slow one gets as much as the other, and everything piles up there. If you count open calls, it gets less by itself.'),
    ask('The desk can also sell without the weather office. That’s down now. What should the readiness of the desk say?', ['Ready, as it can still do its work', 'Not ready, until the weather is back', 'It should restart', 'It should crash, so that somebody notices'], 'Otherwise, one small service would take down everybody who knows it, and then everybody who knows those.'),
    ask('Two people build an app that few use so far. Somebody wants to begin with twelve services. What do you say?', ['One program with clear parts is quicker to change, and can be split later, where it hurts', 'Good, all big companies do it', 'Twelve are too few', 'Only if each has its own language'], 'Each cut costs you: networks that fail, versions, logs in twelve places. It pays when several teams get in each other’s way, or one part needs much more power than the rest.'),
  ],
  tasks: [
    {
      name: 'High water at null', file: 'beach/Tides.java', services: ['beach'], peers: ['tides'],
      task: 'The surf school shows when high water is. Since this morning, its board says `null`. The tide office has tidied up its answers: `high` is called `highWater` now, and `metres` has moved into `height`. But half of its machines still run the old program, so **both** kinds of answer come, in no order. Teach `Tides` to read both. And if there’s no time in the answer at all, throw `TidesUnclear`, rather than sending somebody into the water at `null`. What your own app answers stays as it is, as others rely on it.',
      given: [file('beach/Beach.java', `/** What the board shows. This is our promise to the others: these names stay. */
record Today(String high, Double metres) {}

/** The tide office has answered, but we can't make anything of it. */
@ResponseStatus(HttpStatus.BAD_GATEWAY)
class TidesUnclear extends RuntimeException {}

@RestController
class Beach {
  private final Tides tides;

  Beach(Tides tides) {
    this.tides = tides;
  }

  @GetMapping("/beach/{place}")
  Today today(@PathVariable String place) { return tides.at(place); }
}

/* An old machine:  {"place": "Rye", "high": "14:20", "metres": 3.1}
   A new one:       {"place": "Rye", "highWater": "14:20", "height": {"metres": 3.1, "feet": 10.2}} */
`)],
      starter: `@Component
class Tides {
  record News(String high, Double metres) {}

  private final RestClient http;

  Tides(RestClient.Builder builder, @Value("\${TIDES_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Today at(String place) {
    News news = http.get().uri("/tides/{place}", place).retrieve().body(News.class);
    return new Today(news.high(), news.metres());
  }
}
`,
      solution: `@Component
class Tides {
  record Height(Double metres) {}

  /** The old answer and the new one in one. Whatever isn't there is null. */
  record News(String high, Double metres, String highWater, Height height) {
    String when() { return highWater != null ? highWater : high; }

    Double how() { return height != null ? height.metres() : metres; }
  }

  private final RestClient http;

  Tides(RestClient.Builder builder, @Value("\${TIDES_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Today at(String place) {
    News news = http.get().uri("/tides/{place}", place).retrieve().body(News.class);
    if (news == null || news.when() == null || news.how() == null) {
      throw new TidesUnclear();
    }
    return new Today(news.when(), news.how());
  }
}
`,
      tests: [
        among('A new machine picks up', tides(NEW_TIDE), [['GET /beach/Rye', { body: { high: '14:20', metres: 3.1 } }]]),
        among('An old machine picks up', tides(OLD_TIDE), [['GET /beach/Rye', { body: { high: '14:20', metres: 3.1 } }]]),
        telling('First an old machine, then a new one, then an old one again.', among('Both, one after the other', () => tides((n => () => [OLD_TIDE, NEW_TIDE][n++ % 2])(0)), [1, 2, 3].map(() => ['GET /beach/Rye', { body: { high: '14:20', metres: 3.1 } }]))),
        telling('The answer is `{"place": "Rye"}`, and nothing else.', among('An answer without a time', tides({ place: 'Rye' }), [['GET /beach/Rye', { status: 502 }]])),
      ],
    },
    {
      name: 'Two needles', file: 'shop/Engraver.java', services: ['shop'], peers: ['engraver'],
      task: 'A shop at the harbour engraves names on knives. The machine has two needles. If a third knife comes in the same moment, it jams, and that costs a day. This time, don’t count yourself: Spring has an annotation for the method. At most **two** at a time, and whoever comes third hears no **at once**, as a `503` with `Retry-After: 20`.',
      given: [file('shop/Shop.java', `record Job(String name) {}
record Knife(String text) {}

@RestController
class Shop {
  private final Engraver engraver;

  Shop(Engraver engraver) {
    this.engraver = engraver;
  }

  @PostMapping("/knives")
  @ResponseStatus(HttpStatus.CREATED)
  Knife order(@RequestParam String name) { return engraver.engrave(new Job(name)); }
}
`)],
      starter: `@Component
class Engraver {
  private final RestClient http;

  Engraver(RestClient.Builder builder, @Value("\${ENGRAVER_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  public Knife engrave(Job job) {
    return http.post().uri("/jobs").body(job).retrieve().body(Knife.class);
  }
}
`,
      solution: `@Component
class Engraver {
  private final RestClient http;

  Engraver(RestClient.Builder builder, @Value("\${ENGRAVER_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  @ConcurrencyLimit(limit = 2, policy = ConcurrencyLimit.ThrottlePolicy.REJECT)
  public Knife engrave(Job job) {
    return http.post().uri("/jobs").body(job).retrieve().body(Knife.class);
  }
}

@Configuration
@EnableResilientMethods
class Resilience {}

@RestControllerAdvice
class Jam {
  @ExceptionHandler(InvocationRejectedException.class)
  ResponseEntity<Void> bothNeedlesBusy() {
    return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).header("Retry-After", "20").build();
  }
}
`,
      rules: [{ test: /@ConcurrencyLimit\b/, message: 'Let Spring count: there’s an annotation for exactly this, `@ConcurrencyLimit`.' }],
      tests: [
        among('One knife', KNIVES(), [['POST /knives?name=Ida', { status: 201, body: { text: 'for Ida' } }]]),
        telling('While the first knife is under the needle, a second one comes.', among('Two at the same time are fine', KNIVES(), [together('engraver', ['POST', '/knives?name=Ida'], [201, 201])])),
        telling('While two are under the needles, a third one comes.', among('The third never gets to the machine', KNIVES(), [together('engraver', ['POST', '/knives?name=Ida'], [201, 201, 503]), askedOnly('engraver', 2)])),
        telling('The same three knives, and the third customer reads what’s in the answer.', among('The third hears when to come back', KNIVES(), [async t => {
          let third
          t.during('engraver', async () => { t.during('engraver', async () => { third = await t.http('POST', '/knives?name=Bo') }); await t.http('POST', '/knives?name=Cleo') })
          await t.http('POST', '/knives?name=Ida')
          t.assert.equal(third?.headers['retry-after'], '20', 'the header Retry-After')
        }])),
        among('Later, there’s room again', KNIVES(), [together('engraver', ['POST', '/knives?name=Ida'], [201, 201, 503]), ['POST /knives?name=Bo', { status: 201, body: { text: 'for Bo' } }], together('engraver', ['POST', '/knives?name=Ida'], [201, 201, 503])]),
      ],
    },
    {
      name: 'One page, two offices', file: 'desk/TripService.java', services: ['desk'], peers: ['trains', 'berths'],
      task: 'The page of a train needs its times and its free berths. They come from two offices, and each of them needs 300 ms. Ask both **at the same time**. Nobody can do anything with the page without the times, so if the trains office fails, it’s a 502, and the `Offices` see to that already. But the berths are only nice to have: if they fail, or aren’t there after a second, then `free` is `null`, and everything else is shown.',
      given: [file('desk/Trip.java', `record Times(String departs, String arrives) {}
record Berths(int free) {}

/** What the page shows. \`free\` can be null. */
record Trip(String departs, String arrives, Integer free) {}

@Component
class Offices {
  private final RestClient trains;
  private final RestClient berths;

  Offices(RestClient.Builder builder, @Value("\${TRAINS_URL}") String trains, @Value("\${BERTHS_URL}") String berths) {
    this.trains = builder.baseUrl(trains).build();
    this.berths = builder.baseUrl(berths).build();
  }

  Times times(String train) { return trains.get().uri("/trains/{train}", train).retrieve().body(Times.class); }

  int free(String train) { return berths.get().uri("/berths/{train}", train).retrieve().body(Berths.class).free(); }
}

@RestController
class TripController {
  private final TripService trips;

  TripController(TripService trips) {
    this.trips = trips;
  }

  @GetMapping("/trips/{train}")
  Trip trip(@PathVariable String train) { return trips.trip(train); }

  @ExceptionHandler(RestClientException.class)
  ResponseEntity<Void> officeAway() { return ResponseEntity.status(HttpStatus.BAD_GATEWAY).build(); }
}
`)],
      starter: `@Service
class TripService {
  private final Offices offices;

  TripService(Offices offices) {
    this.offices = offices;
  }

  Trip trip(String train) {
    Times times = offices.times(train);
    int free = offices.free(train);
    return new Trip(times.departs(), times.arrives(), free);
  }
}
`,
      solution: `@Service
class TripService {
  private final ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor();
  private final Offices offices;

  TripService(Offices offices) {
    this.offices = offices;
  }

  Trip trip(String train) {
    // This one is on its way while we ask for the times ourselves.
    CompletableFuture<Integer> free = CompletableFuture.supplyAsync(() -> offices.free(train), pool)
        .completeOnTimeout(null, 1, TimeUnit.SECONDS)
        .exceptionally(e -> null);
    Times times = offices.times(train);
    return new Trip(times.departs(), times.arrives(), free.join());
  }
}
`,
      tests: [
        among('Both answer', PLAN(), [['GET /trips/NL7', { body: { departs: '21:14', arrives: '07:40', free: 12 } }]]),
        telling('Each office needs 300 ms.', among('Nobody waits twice', PLAN(), [t => { t.slow('trains', 300); t.slow('berths', 300) }, ['GET /trips/NL7', { has: { free: 12 }, that: within(500) }]])),
        telling('The berths office is switched off.', among('A page without berths is still a page', PLAN(), [t => t.stop('berths'), ['GET /trips/NL7', { body: { departs: '21:14', arrives: '07:40', free: null } }]])),
        telling('The berths office needs five seconds today.', among('Nobody waits for the berths for longer than a second', PLAN(), [t => { t.slow('berths', 5000) }, ['GET /trips/NL7', { body: { departs: '21:14', arrives: '07:40', free: null }, that: within(1500) }]])),
        telling('The trains office is switched off.', among('Without times, there’s no page', PLAN(), [t => t.stop('trains'), ['GET /trips/NL7', { status: 502 }]])),
      ],
    },
    {
      name: 'The lighthouse is silent', file: 'ferry/Lighthouse.java', services: ['ferry'], peers: ['lighthouse'],
      task: 'The ferry asks the lighthouse for the wind and the waves. In fog, the line often breaks. Then the captain would rather have the last report than none, if they know how old it is. So remember it: if there’s no answer, `latest()` gives back the last report, with its age in whole `minutes`. But only for up to **10 minutes**. A report that’s older is dangerous, so throw `NoReport`, just as if there had never been one. Ask the `clock` what time it is. Many people look at the same moment.',
      given: [file('ferry/Bridge.java', `record Report(String wind, int metres) {}

/** What the captain sees. A fresh report is 0 minutes old. */
record Shown(String wind, int metres, long minutes) {}

@ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
class NoReport extends RuntimeException {}

@Configuration
class BridgeConfig {
  @Bean
  Clock clock() { return Clock.systemUTC(); }
}

@RestController
class Bridge {
  private final Lighthouse lighthouse;

  Bridge(Lighthouse lighthouse) {
    this.lighthouse = lighthouse;
  }

  @GetMapping("/bridge")
  Shown look() { return lighthouse.latest(); }
}
`), file('ferry/application.properties', '# Whoever is silent for longer than this isn’t going to answer.\nspring.http.clients.read-timeout=1s\nspring.http.clients.connect-timeout=1s\n')],
      starter: `@Component
class Lighthouse {
  private final RestClient http;
  private final Clock clock;

  Lighthouse(RestClient.Builder builder, @Value("\${LIGHTHOUSE_URL}") String url, Clock clock) {
    this.http = builder.baseUrl(url).build();
    this.clock = clock;
  }

  Shown latest() {
    Report report = http.get().uri("/report").retrieve().body(Report.class);
    return new Shown(report.wind(), report.metres(), 0);
  }
}
`,
      solution: `@Component
class Lighthouse {
  private static final Duration TOO_OLD = Duration.ofMinutes(10);

  /** A report and its time belong together, so they're always replaced together. */
  private record Heard(Report report, Instant at) {}

  private final RestClient http;
  private final Clock clock;
  private volatile Heard last;

  Lighthouse(RestClient.Builder builder, @Value("\${LIGHTHOUSE_URL}") String url, Clock clock) {
    this.http = builder.baseUrl(url).build();
    this.clock = clock;
  }

  Shown latest() {
    try {
      last = new Heard(http.get().uri("/report").retrieve().body(Report.class), clock.instant());
    } catch (RestClientException e) {
      // Fog. The last one will do, if there is one.
    }
    Heard heard = last;
    if (heard == null) {
      throw new NoReport();
    }
    Duration age = Duration.between(heard.at(), clock.instant());
    if (age.compareTo(TOO_OLD) > 0) {
      throw new NoReport();
    }
    return new Shown(heard.report().wind(), heard.report().metres(), age.toMinutes());
  }
}
`,
      tests: [
        among('On a clear day', LIGHT(), [['GET /bridge', { body: { wind: 'west', metres: 2, minutes: 0 } }]]),
        telling('One report came through. Then the line breaks, and nobody asks for four minutes.', among('Four minutes old is better than nothing', LIGHT(), [['GET /bridge', {}], t => t.stop('lighthouse'), t => t.forward(240_000), ['GET /bridge', { body: { wind: 'west', metres: 2, minutes: 4 } }]], { hereOnly: true })),
        telling('One report came through. Then the lighthouse takes each call, but needs five seconds.', among('Too slow is as bad as silent', LIGHT(), [['GET /bridge', {}], t => { t.slow('lighthouse', 5000) }, ['GET /bridge', { body: { wind: 'west', metres: 2, minutes: 0 }, that: within(1500) }]])),
        telling('The last report is eleven minutes old.', among('Too old is dangerous', LIGHT(), [['GET /bridge', {}], t => t.stop('lighthouse'), t => t.forward(660_000), ['GET /bridge', { status: 503 }]], { hereOnly: true })),
        among('Nobody has ever heard anything', LIGHT(), [t => t.stop('lighthouse'), ['GET /bridge', { status: 503 }]]),
        telling('It was silent for 20 minutes, and now it’s back.', among('When the fog is gone, everything is fresh again', LIGHT(), [['GET /bridge', {}], t => t.stop('lighthouse'), t => t.forward(1_200_000), ['GET /bridge', { status: 503 }], t => t.start('lighthouse'), ['GET /bridge', { body: { wind: 'west', metres: 2, minutes: 0 } }]], { hereOnly: true })),
      ],
    },
    {
      name: 'Paid, but how often?', file: 'shop/Bank.java', services: ['shop'], peers: ['bank'],
      task: 'The bank takes `POST /payments`, and knows the header `Idempotency-Key`: the same key means the same payment, and it’s only taken once. If its answer gets lost, or if it says `503`, ask again, **three times in all**, with 200 ms in between. After that, throw `BankAway`. If it says `402`, the card has been declined, and it won’t change its mind: throw `CardDeclined`, and don’t ask again. Two clicks for the same order are one payment, too.',
      given: [file('shop/Shop.java', `record Payment(long order, int cents) {}
record Paid(long number) {}

@ResponseStatus(HttpStatus.PAYMENT_REQUIRED)
class CardDeclined extends RuntimeException {}

@ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
class BankAway extends RuntimeException {}

@RestController
class Shop {
  private final Bank bank;

  Shop(Bank bank) {
    this.bank = bank;
  }

  @PostMapping("/orders/{id}/payment")
  @ResponseStatus(HttpStatus.CREATED)
  Paid pay(@PathVariable long id) { return bank.pay(new Payment(id, 2450)); }
}
`)],
      starter: `@Component
class Bank {
  private final RestClient http;

  Bank(RestClient.Builder builder, @Value("\${BANK_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Paid pay(Payment payment) {
    return http.post().uri("/payments").body(payment).retrieve().body(Paid.class);
  }
}
`,
      solution: `@Component
class Bank {
  private static final int TRIES = 3;

  private final RestClient http;

  Bank(RestClient.Builder builder, @Value("\${BANK_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Paid pay(Payment payment) {
    for (int i = 1; i <= TRIES; i++) {
      try {
        return http.post().uri("/payments").header("Idempotency-Key", "order-" + payment.order()).body(payment).retrieve().body(Paid.class);
      } catch (HttpClientErrorException e) {
        // A clear answer. It would be the same again.
        throw e.getStatusCode() == HttpStatus.PAYMENT_REQUIRED ? new CardDeclined() : e;
      } catch (RestClientException e) {
        if (i < TRIES) {
          rest();
        }
      }
    }
    throw new BankAway();
  }

  private void rest() {
    try {
      Thread.sleep(200);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }
}
`,
      tests: [
        among('It works at once', BANK(), [ORDER(17, { status: 201, body: { number: 4711 } }), askedOnly('bank', 1), keys(0)]),
        telling('The bank has taken the money, but the answer gets lost.', among('A lost answer, and the same key again', BANK(), [t => { t.lose('bank', 1) }, ORDER(17, { status: 201, body: { number: 4711 } }), askedOnly('bank', 2), keys(0, 0)])),
        telling('The first two answers are 503, and the third is fine.', among('The third time works', () => ({ bank: { 'POST /payments': (n => () => (++n < 3 ? { status: 503 } : { status: 201, body: { number: 4711 } }))(0) } }), [ORDER(17, { status: 201, that: r => (r.ms >= 400 && r.ms < 1500 ? null : `There should be 200 ms between two tries. All three together took ${Math.round(r.ms)} ms.`) }), askedOnly('bank', 3), keys(0, 0, 0)])),
        telling('The bank says 503 to everybody.', among('After three times, that’s enough', { bank: { 'POST /payments': { status: 503 } } }, [ORDER(17, { status: 503 }), askedOnly('bank', 3)])),
        telling('The bank says 402.', among('A declined card stays declined', { bank: { 'POST /payments': { status: 402, body: { detail: 'No money' } } } }, [ORDER(17, { status: 402 }), askedOnly('bank', 1)])),
        telling('Order 17 is paid twice, because somebody has clicked twice. Then comes order 18.', among('Two clicks are one payment, two orders are two', BANK(), [ORDER(17, { status: 201 }), ORDER(17, { status: 201 }), ORDER(18, { status: 201 }), keys(0, 0, 1)])),
      ],
    },
  ],
}
