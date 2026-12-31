// Module 13: many small services. Calling a neighbour, waiting for one, leaving a sick one alone, finding
// all copies of one, doing nothing twice, old versions, one number through all, and a storm of second tries.
import { asks, telling } from '../../checks.js'
import { film, travel } from '../../film.js'
import { talk } from '../../talk.js'
import { among, askedOnly, file } from './parts.js'
import test from './services-test.js'
import build from './switchboard/build.js'

/** The answer must be there in time. A real network needs a little longer than ours, so there’s some room. */
const within = ms => reply => (reply.ms <= ms ? null : `The answer took ${(reply.ms / 1000).toFixed(1)} s. It should be there after ${ms / 1000} s at the latest.`)

// ---- What the neighbours say in the checks ----
const FARES = () => ({ fares: { 'GET /fares': ({ query: { from, to } }) => {
  const cents = { 'Calder to Rye': 2450, 'Rye & Sea to Calder': 900 }[`${from} to ${to}`]
  return cents ? { from, to, cents, valid: '2027' } : { status: 404, body: { title: 'We don’t sell that' } }
} } })
const BERTHS = () => ({ berths: {
  'GET /trains/:train/berths': ({ params, query }) => (params.train === 'NL7' && query.type === 'lower' ? [{ number: 3, type: 'lower' }, { number: 11, type: 'lower' }] : []),
  'POST /trains/:train/bookings': ({ body }) => (body.berth === 3 ? { status: 409, body: { title: 'Taken' } } : { status: 201, body: { number: 501, ...body } }),
  'DELETE /bookings/:number': { status: 204 },
} })
const PAGE = () => ({ berths: { 'GET /trains/:train/free': 12 }, weather: { 'GET /sky/:city': 'Sunny' } })
/** The last thing that `who` was sent. */
const heard = (who, line, body) => t => t.assert.equal(t.calls(who, line).at(-1)?.body, body, `what ${who} was sent`)

const KITCHEN = () => ({ kitchen: { 'GET /soup': 'Goulash' } })
const FIRE = () => ({ kitchen: { 'GET /soup': { status: 500, body: 'Smoke' } } })
/** Somebody wants soup, once for each status. */
const SOUP = (...statuses) => statuses.map(status => ['GET /soup', { status }])
/** Three failures, then it’s put out, and two seconds go by. */
function fireIsOut(name, steps) {
  let burning = true
  return among(name, { kitchen: { 'GET /soup': () => (burning ? { status: 500, body: 'Smoke' } : 'Goulash') } }, [() => { burning = true }, ...SOUP(502, 502, 502), t => { burning = false; return t.forward(2100) }, ...steps])
}
/** While the first question is still on its way, the others come. */
async function meanwhile(t, who, first, others) {
  const replies = t.during(who, ...others.map(() => () => t.http('GET', '/soup')))
  const { status } = await t.http('GET', '/soup')
  t.assert.equal([status, ...others.map((_, i) => replies[i]?.status)], [first, ...others], 'the status for the first one, and for those who came in the meantime')
}

const PANS = () => ({ kitchen: { 'POST /orders': ({ body }) => ({ status: 201, body: { number: 7, dish: body.dish } }) } })
/** Orders that overlap: the second comes while the first is at the kitchen, and all others while both are. */
async function crowd(t, count, want) {
  const got = []
  const go = (n, ...inside) => async () => {
    if (inside.length) t.during('kitchen', ...inside)
    const reply = await t.http('POST', `/orders/${['Pie', 'Soup', 'Fish', 'Rice'][n]}`)
    got[n] = reply.status
    return reply
  }
  await go(0, go(1, ...[go(2), go(3)].slice(0, count - 2)))()
  t.assert.equal([...got], want, 'the answers to the orders that came at the same time')
}

const HERE = (service, n) => [`POST /registry/${service}`, { send: { url: `http://10.0.0.${n}:8080` }, status: 204 }]
const FOUND = (service, ...copies) => [`GET /registry/${service}`, { body: copies.map(n => `http://10.0.0.${n}:8080`) }]

const COPY = ['berths-1', 'berths-2', 'berths-3']
const COPIES = () => Object.fromEntries(COPY.map((name, i) => [name, { 'GET /trains/:train/free': ({ params }) => (params.train === 'NL7' ? `copy ${i + 1} has 12` : { status: 404, body: { title: 'No such train' } }) }]))
const FREE = count => Array.from({ length: count }, () => ['GET /trains/NL7/free', {}])
const shares = (t, ...want) => t.assert.equal(COPY.map(c => t.calls(c).length), want, 'how often copy 1, 2 and 3 were asked')

const BOOK = (key, name, more) => ['POST /bookings', { headers: { 'Idempotency-Key': key }, send: { name, train: 'NL7' }, status: 201, ...more }]
const COUNT = n => ['GET /bookings/count', { body: n }]

/** Whether version 1 says goodbye, and nobody else does. */
const bye = (since, until) => ({ headers }) => {
  const [a, b] = [headers.deprecation, headers.sunset]
  if (a === since && b === until) return null
  return since ? `The headers should be Deprecation: ${since} and Sunset: ${until}, but they were ${a ?? 'missing'} and ${b ?? 'missing'}.` : 'Version 2 isn’t going anywhere, but its answer has a header Deprecation or Sunset.'
}

const OFFERS = () => ({ berths: { 'GET /trains/:train/free': 12 }, fares: { 'GET /fares/:train': 2450 } })
/** Which numbers `who` was sent, one for each call. */
const numbers = (who, ...want) => t => t.assert.equal(t.calls(who).map(c => c.headers['x-request-id']), want, `the numbers that ${who} was sent`)
const sameForBoth = t => {
  const [berths, fares] = ['berths', 'fares'].map(who => t.calls(who).map(c => c.headers['x-request-id']))
  if (!berths.every(Boolean)) return 'The berths office was asked without a number.'
  if (berths.join() !== fares.join()) return `For the same request, the berths office heard ${berths[0]}, and the fares office ${fares[0]}.`
  return berths[0] === berths[1] ? 'Two requests had the same number.' : null
}

const lessons = {
  'spring-ask': {
    mode: 'write', file: 'desk/Fares.java', services: ['desk'], peers: ['fares'],
    story: 'Night Line sells beds in trains that cross half a continent while you sleep. It used to be one big program. Now it’s six small ones, and each knows one thing. You sit at the desk. Somebody asks what Calder to Rye costs. You don’t know. But you know who does.',
    learn: [
      'Another service is a computer that you ask over the network, and Spring’s telephone for it is the `RestClient`. Don’t build it from nothing: let Spring give you a `RestClient.Builder` in the constructor. It already knows your settings and your JSON.',
      'The address belongs into the settings, not into the code: `@Value("${fares.url}")`. On your computer it’s another one than in production.',
      'Values go into the address through gaps: `uri("/fares?from={from}", from)`. Then a `&` or a space in a name is packed properly. Glued together with `+`, “Rye & Sea” would end at the `&`.',
      '`404` is an answer: there’s no such thing. Anything else that goes wrong means: I don’t know. Those are two different sentences for the person at your desk, so keep them apart: an empty `Optional` for the first, and an exception of your own for the second.',
    ],
    exampleIn: {
      file: 'desk/Window.java',
      peers: { weather: { 'GET /sky': ({ query }) => (query.place === 'Rye' ? { place: 'Rye', degrees: 9, wind: 'west' } : { status: 404, body: { title: 'Never heard of it' } }) } },
    },
    example: `record Sky(String place, int degrees) {}

@Component
class Weather {
  private final RestClient http;

  Weather(RestClient.Builder builder, @Value("\${WEATHER_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Optional<Sky> over(String place) {
    try {
      Sky sky = http.get().uri("/sky?place={place}", place).retrieve().body(Sky.class);
      return Optional.of(sky);
    } catch (HttpClientErrorException.NotFound e) {
      return Optional.empty();
    }
  }
}

@RestController
class Window {
  private final Weather weather;

  Window(Weather weather) {
    this.weather = weather;
  }

  @GetMapping("/window/{place}")
  String look(@PathVariable String place) {
    return weather.over(place).map(s -> s.degrees() + " degrees").orElse("Nobody knows " + place);
  }
}

// GET /window/Rye
// GET /window/Atlantis`,
    visual: talk(['desk', 'weather'],
      [[7, 8], 'Spring hands us a builder. It gets the address from the settings, and becomes our telephone to the weather office.'],
      [[31, 32], 'Somebody at the desk wants to know how warm it is in Rye.'],
      [13, 'So we ask. The name goes into the gap of the address.', 'desk -> weather: GET /sky?place=Rye'],
      [[1, 14], 'The answer has three fields. We take the two that our record knows, and leave the wind out.', 'desk <- weather: 200'],
      [13, 'Then somebody asks for Atlantis.', 'desk -> weather: GET /sky?place=Atlantis'],
      [[15, 16], '404 isn’t an accident. It’s an answer: there’s no such place.', 'desk <- weather: 404'],
    ),
    task: 'Write `Fares`. `find(from, to)` asks the fares office for `GET /fares?from=…&to=…` and gives back the `Fare`. If the office says 404, the `Optional` is empty. In every other trouble (an error over there, or nobody there at all), throw a `NoAnswer`. The desk makes a 502 of it: “the one I asked has let me down”.',
    given: [file('desk/Desk.java', `record Fare(String from, String to, int cents) {}

/** We couldn't find out. That's something else than "there's no such train". */
class NoAnswer extends RuntimeException {
  NoAnswer(String who, Exception why) {
    super(who + " doesn't answer", why);
  }
}

@RestController
class Desk {
  private final Fares fares;

  Desk(Fares fares) {
    this.fares = fares;
  }

  @GetMapping("/price")
  Fare price(@RequestParam String from, @RequestParam String to) {
    return fares.find(from, to)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No night train from " + from + " to " + to));
  }
}

@RestControllerAdvice
class Troubles {
  @ExceptionHandler(NoAnswer.class)
  ProblemDetail noAnswer(NoAnswer e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_GATEWAY, e.getMessage());
  }
}
`), file('desk/application.properties', `# Where the fares office is. On your own computer, it's next door.
fares.url=\${FARES_URL:http://localhost:8081}
`)],
    starter: `@Component
class Fares {
  private final RestClient http = RestClient.create("http://localhost:8081");

  Optional<Fare> find(String from, String to) {
    Fare fare = http.get().uri("/fares?from=" + from + "&to=" + to).retrieve().body(Fare.class);
    return Optional.of(fare);
  }
}
`,
    solution: `@Component
class Fares {
  private final RestClient http;

  Fares(RestClient.Builder builder, @Value("\${fares.url}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Optional<Fare> find(String from, String to) {
    try {
      Fare fare = http.get()
          .uri("/fares?from={from}&to={to}", from, to)
          .retrieve()
          .body(Fare.class);
      return Optional.of(fare);
    } catch (HttpClientErrorException.NotFound e) {
      return Optional.empty();
    } catch (RestClientException e) {
      throw new NoAnswer("The fares office", e);
    }
  }
}
`,
    tests: [
      telling('The fares office knows that Calder to Rye costs 24.50.', among('The price comes from the fares office', FARES(), [['GET /price?from=Calder&to=Rye', { body: { from: 'Calder', to: 'Rye', cents: 2450 } }]])),
      telling('A station is really called “Rye & Sea”.', among('Every name arrives as it is', FARES(), [['GET /price?from=Rye%20%26%20Sea&to=Calder', { body: { from: 'Rye & Sea', to: 'Calder', cents: 900 } }]])),
      telling('The office answers 404.', among('No such train is an answer', FARES(), [['GET /price?from=Calder&to=Atlantis', { status: 404 }]])),
      telling('The office answers 500, because its disk is full.', among('Its trouble isn’t “no such train”', { fares: { 'GET /fares': { status: 500, body: { title: 'The disk is full' } } } }, [['GET /price?from=Calder&to=Rye', { status: 502, has: { detail: "The fares office doesn't answer" } }]])),
      telling('The fares office is switched off.', among('Nobody is there at all', FARES(), [t => t.stop('fares'), ['GET /price?from=Calder&to=Rye', { status: 502, has: { detail: "The fares office doesn't answer" } }]])),
    ],
    rules: [{ test: /RestClient\.Builder/, message: 'It works! But let Spring hand you the RestClient.Builder in the constructor. Only that one knows the settings of your app.' }],
    hints: ['Two parameters for the constructor: `RestClient.Builder builder, @Value("${fares.url}") String url`. Then `this.http = builder.baseUrl(url).build();`.', 'The address with gaps: `.uri("/fares?from={from}&to={to}", from, to)`.', 'Two `catch`, and the order matters: first `HttpClientErrorException.NotFound` with `Optional.empty()`, then `RestClientException` with `throw new NoAnswer("The fares office", e)`.'],
    takeaway: 'One class per neighbour. It knows the address and the statuses. For everybody else, there are three answers: here it is, there’s none, and I couldn’t find out.',
    used: 'In any company with microservices, you’ll find these classes under names like `PaymentClient` or `InventoryGateway`. When something breaks at night, they’re the first place to look.',
  },

  'spring-exchange': {
    mode: 'write', file: 'desk/Berths.java', services: ['desk'], peers: ['berths'],
    story: 'The berths office knows which beds are free. It can do three things: list the free ones, book one, and give one back. You’ve written `http.get().uri(…).retrieve().body(…)` for the fares already, and the next five offices are waiting. It’s getting boring, and what’s boring gets copied, with its mistakes.',
    learn: [
      'You know this from the database: you write an interface, and Spring writes the class. It works for the telephone, too.',
      '`@GetExchange("/trains/{train}/berths")` above a method says what is asked. The parameters look like the ones in a controller: `@PathVariable`, `@RequestParam`, `@RequestBody`. Only this time, you’re the one who asks.',
      '`@ImportHttpServices(group = "berths", types = Berths.class)` on a `@Configuration` class makes a bean of it. The address stands in the settings, under the name of the group: `spring.http.serviceclient.berths.base-url=…`.',
      'What the interface doesn’t do: it doesn’t know what a 409 means for you. An answer of 400 or more is an exception, as before. So a small class of yours around it is still a good idea, once there’s something to decide.',
    ],
    exampleIn: {
      file: 'desk/Menu.java',
      peers: { kitchen: { 'GET /dishes': ({ query }) => (query.hot === 'true' ? [{ id: 1, name: 'Goulash' }] : [{ id: 2, name: 'Cheese roll' }]), 'POST /orders': ({ body }) => ({ status: 201, body: { number: 41, dish: body.dish } }) } },
      given: [file('desk/application.properties', 'spring.http.serviceclient.kitchen.base-url=${KITCHEN_URL}\n')],
    },
    example: `record Dish(int id, String name) {}
record Order(int dish, String cabin) {}
record Receipt(int number) {}

interface Kitchen {
  @GetExchange("/dishes")
  List<Dish> dishes(@RequestParam boolean hot);

  @PostExchange("/orders")
  Receipt order(@RequestBody Order order);
}

@Configuration
@ImportHttpServices(group = "kitchen", types = Kitchen.class)
class Neighbours {}

@RestController
class DiningCar {
  private final Kitchen kitchen;

  DiningCar(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @PostMapping("/hungry/{cabin}")
  Receipt somethingHot(@PathVariable String cabin) {
    Dish first = kitchen.dishes(true).getFirst();
    return kitchen.order(new Order(first.id(), cabin));
  }
}

// POST /hungry/12B`,
    visual: talk(['desk', 'kitchen'],
      [[5, 6, 7, 9, 10], 'Only an interface. It says what can be asked, and what comes back. There’s no code in it.'],
      [[13, 14, 15], 'Spring writes the class, and makes a bean of it. The address of the group `kitchen` is in the settings.'],
      [27, 'It looks like calling a method. In truth, the desk picks up the phone.', 'desk -> kitchen: GET /dishes?hot=true'],
      [[1, 7], 'The answer becomes a list of dishes.', 'desk <- kitchen: 200'],
      [[10, 28], 'And here, the order goes out as JSON.', 'desk -> kitchen: POST /orders'],
      [[3, 28], 'The receipt has the number 41.', 'desk <- kitchen: 201'],
    ),
    task: 'Describe the berths office, and switch it on. `free(train, type)` asks for `GET /trains/{train}/berths?type=…`. `book(train, guest)` sends the guest to `POST /trains/{train}/bookings`. `cancel(number)` sends `DELETE /bookings/{number}`. Then bring in the interface with `@ImportHttpServices`, for the group `berths`. Its address is already in the settings.',
    given: [file('desk/Desk.java', `record Berth(int number, String type) {}
record Guest(String name, int berth) {}
record Booking(long number, String name, int berth) {}

@RestController
class Desk {
  private final Berths berths;

  Desk(Berths berths) {
    this.berths = berths;
  }

  @GetMapping("/free/{train}")
  List<Integer> free(@PathVariable String train, @RequestParam String type) {
    return berths.free(train, type).stream().map(Berth::number).toList();
  }

  @PostMapping("/book/{train}")
  @ResponseStatus(HttpStatus.CREATED)
  Booking book(@PathVariable String train, @RequestBody Guest guest) {
    return berths.book(train, guest);
  }

  @DeleteMapping("/book/{number}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void cancel(@PathVariable long number) {
    berths.cancel(number);
  }

  @ExceptionHandler(HttpClientErrorException.Conflict.class)
  ProblemDetail taken() {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Somebody else was faster");
  }
}
`), file('desk/application.properties', `spring.http.serviceclient.berths.base-url=\${BERTHS_URL:http://localhost:8082}
`)],
    starter: `interface Berths {
  List<Berth> free(String train, String type);

  Booking book(String train, Guest guest);

  void cancel(long number);
}
`,
    solution: `interface Berths {
  @GetExchange("/trains/{train}/berths")
  List<Berth> free(@PathVariable String train, @RequestParam String type);

  @PostExchange("/trains/{train}/bookings")
  Booking book(@PathVariable String train, @RequestBody Guest guest);

  @DeleteExchange("/bookings/{number}")
  void cancel(@PathVariable long number);
}

@Configuration
@ImportHttpServices(group = "berths", types = Berths.class)
class Neighbours {}
`,
    tests: [
      telling('In train NL7, the lower beds 3 and 11 are free.', among('It asks for free beds', BERTHS(), [['GET /free/NL7?type=lower', { body: [3, 11] }], ['GET /free/NL7?type=upper', { body: [] }]])),
      among('It books one', BERTHS(), [['POST /book/NL7', { send: { name: 'Ida', berth: 11 }, status: 201, body: { number: 501, name: 'Ida', berth: 11 } }], heard('berths', 'POST /trains/NL7/bookings', { name: 'Ida', berth: 11 })]),
      among('It gives one back', BERTHS(), [['DELETE /book/501', { status: 204 }], askedOnly('berths', 1, 'DELETE /bookings/501')]),
      telling('Bed 3 has just been sold. The berths office answers 409.', among('Somebody else was faster', BERTHS(), [['POST /book/NL7', { send: { name: 'Bo', berth: 3 }, status: 409, has: { detail: 'Somebody else was faster' } }]])),
    ],
    hints: ['Above each method stands what it sends: `@GetExchange("/trains/{train}/berths")`, `@PostExchange("/trains/{train}/bookings")`, `@DeleteExchange("/bookings/{number}")`.', 'The parameters: `@PathVariable` for a gap in the path, `@RequestParam` for what’s behind the `?`, and `@RequestBody` for the guest.', 'And below the interface: `@Configuration @ImportHttpServices(group = "berths", types = Berths.class) class Neighbours {}`.'],
    takeaway: 'An interface says what a neighbour can do, and Spring does the telephoning. Its address stands in the settings, under the name of its group.',
    used: 'This is new in Spring Boot 4. Before, teams used OpenFeign for the same thing: `@FeignClient` with an interface. You’ll meet it in older projects, and you can already read it.',
  },

  'spring-patience': {
    mode: 'write', file: 'desk/Neighbours.java', services: ['desk'], peers: ['berths', 'weather'],
    story: 'Next to each train, the page shows how the weather will be when you wake up. Lovely idea. On Friday at six, the weather office takes a minute for each answer. So does the page. Four hundred people look at a little wheel, and nobody buys a bed, because of a little sun.',
    learn: [
      'If you don’t say how long you’re prepared to wait, you wait as long as the other one likes. So **every call needs a limit**. For all clients of your app at once, there are two settings: `spring.http.clients.connect-timeout` (does anybody pick up?) and `spring.http.clients.read-timeout` (does an answer come?).',
      'One neighbour can have its own limit: make a `JdkClientHttpRequestFactory`, give it a `setReadTimeout(Duration.ofMillis(300))`, and hand it to the builder with `requestFactory(…)`.',
      'And then? Without the weather, you can sell a bed. So write “unknown”, and go on. Without the free beds, you can’t. Then say so, honestly and fast.',
      'There are two statuses for it. `504 Gateway Timeout`: I’ve asked, but no answer came in time. `502 Bad Gateway`: I couldn’t reach anybody, or got nonsense. Both reach you as a `ResourceAccessException`. If its `getCause()` is an `HttpTimeoutException`, it was too slow.',
      'Limits add up. If you ask three neighbours one after the other, and give each two seconds, somebody may wait for six.',
    ],
    exampleIn: {
      file: 'desk/News.java',
      peers: { news: { 'GET /headline': 'Snow in the Alps' } }, slow: { news: 60_000 },
    },
    example: `@Component
class News {
  private final RestClient http;

  News(RestClient.Builder builder, @Value("\${NEWS_URL}") String url) {
    var patience = new JdkClientHttpRequestFactory();
    patience.setReadTimeout(Duration.ofMillis(200));
    this.http = builder.baseUrl(url).requestFactory(patience).build();
  }

  String headline() {
    try {
      return http.get().uri("/headline").retrieve().body(String.class);
    } catch (RestClientException e) {
      return "";
    }
  }
}

@RestController
class FrontPage {
  private final News news;

  FrontPage(News news) {
    this.news = news;
  }

  @GetMapping("/page")
  Map<String, String> page() {
    return Map.of("train", "NL7 leaves at 21:40", "news", news.headline());
  }
}

// GET /page`,
    visual: talk(['desk', 'news'],
      [[6, 7, 8], 'The news are nice to have. So they get 200 milliseconds, and not one more.'],
      [13, 'We ask. The news office has a bad day, and thinks about it for a minute.', 'desk -> news: GET /headline'],
      [14, 'After 200 milliseconds, we hang up. That’s an exception, and we catch it.', 'desk .. news: 200'],
      [[15, 29], 'The page is there at once, with a gap where the headline would be. The train is what people came for.'],
    ),
    task: 'Two neighbours, two kinds of patience. All clients of this app already have a limit of 1.5 seconds, from the settings. The weather gets only 300 ms: if there’s no answer by then, or an error, it’s `"unknown"`. The free beds are needed. If the berths office is too slow, throw a `ResponseStatusException` with `GATEWAY_TIMEOUT`, and in any other trouble one with `BAD_GATEWAY`.',
    given: [file('desk/Desk.java', `record TrainPage(String train, int freeBeds, String weather) {}

@RestController
class Desk {
  private final Neighbours neighbours;

  Desk(Neighbours neighbours) {
    this.neighbours = neighbours;
  }

  @GetMapping("/trains/{train}")
  TrainPage page(@PathVariable String train, @RequestParam String to) {
    return new TrainPage(train, neighbours.freeBeds(train), neighbours.weatherIn(to));
  }
}
`), file('desk/application.properties', `berths.url=\${BERTHS_URL:http://localhost:8082}
weather.url=\${WEATHER_URL:http://localhost:8083}

# Nobody at this desk waits longer than this, unless a client says something else
spring.http.clients.connect-timeout=500ms
spring.http.clients.read-timeout=1500ms
`)],
    starter: `@Component
class Neighbours {
  private final RestClient berths;
  private final RestClient weather;

  Neighbours(RestClient.Builder builder, @Value("\${berths.url}") String berthsUrl, @Value("\${weather.url}") String weatherUrl) {
    this.berths = builder.clone().baseUrl(berthsUrl).build();
    this.weather = builder.clone().baseUrl(weatherUrl).build();
  }

  int freeBeds(String train) {
    return berths.get().uri("/trains/{train}/free", train).retrieve().body(Integer.class);
  }

  String weatherIn(String city) {
    return weather.get().uri("/sky/{city}", city).retrieve().body(String.class);
  }
}
`,
    solution: `@Component
class Neighbours {
  private final RestClient berths;
  private final RestClient weather;

  Neighbours(RestClient.Builder builder, @Value("\${berths.url}") String berthsUrl, @Value("\${weather.url}") String weatherUrl) {
    var patience = new JdkClientHttpRequestFactory();
    patience.setReadTimeout(Duration.ofMillis(300));
    this.berths = builder.clone().baseUrl(berthsUrl).build();
    this.weather = builder.clone().baseUrl(weatherUrl).requestFactory(patience).build();
  }

  int freeBeds(String train) {
    try {
      return berths.get().uri("/trains/{train}/free", train).retrieve().body(Integer.class);
    } catch (RestClientException e) {
      boolean tooSlow = e.getCause() instanceof HttpTimeoutException;
      throw new ResponseStatusException(tooSlow ? HttpStatus.GATEWAY_TIMEOUT : HttpStatus.BAD_GATEWAY, "We can't see the beds right now");
    }
  }

  String weatherIn(String city) {
    try {
      return weather.get().uri("/sky/{city}", city).retrieve().body(String.class);
    } catch (RestClientException e) {
      return "unknown";
    }
  }
}
`,
    tests: [
      among('On a good day, everything is there', PAGE(), [['GET /trains/NL7?to=Rye', { body: { train: 'NL7', freeBeds: 12, weather: 'Sunny' } }]]),
      telling('The weather office takes a minute for each answer.', among('Nobody waits a minute for the weather', PAGE(), [t => t.slow('weather', 60_000), ['GET /trains/NL7?to=Rye', { body: { train: 'NL7', freeBeds: 12, weather: 'unknown' }, that: within(900) }]])),
      telling('The weather office answers 500.', among('An error isn’t weather', { ...PAGE(), weather: { 'GET /sky/:city': { status: 500, body: 'The thermometer has burst' } } }, [['GET /trains/NL7?to=Rye', { body: { train: 'NL7', freeBeds: 12, weather: 'unknown' } }]])),
      telling('The berths office takes a minute for each answer.', among('Without beds, there’s an honest answer in time', PAGE(), [t => t.slow('berths', 60_000), ['GET /trains/NL7?to=Rye', { status: 504, that: within(2400) }]])),
      telling('The berths office is switched off.', among('Nobody there is something else than too slow', PAGE(), [t => t.stop('berths'), ['GET /trains/NL7?to=Rye', { status: 502 }]])),
    ],
    hints: ['In the constructor: `var patience = new JdkClientHttpRequestFactory(); patience.setReadTimeout(Duration.ofMillis(300));`, and for the weather `.requestFactory(patience)` before `.build()`.', '`weatherIn` catches `RestClientException`. That’s the parent of all of them: too slow, switched off, and every status from 400 on. Then `return "unknown";`.', 'In `freeBeds`: `catch (RestClientException e)`, then `e.getCause() instanceof HttpTimeoutException` says whether it was too slow. Throw `new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT, …)` or `BAD_GATEWAY`.'],
    takeaway: 'Every call gets a limit, and every neighbour gets a decision: can I go on without it? If yes, leave a gap. If no, say so quickly.',
    used: 'Netflix became famous for it: if the service with your personal suggestions is away, you get the general ones, and you never find out. The film starts all the same.',
  },

  'spring-breaker': {
    mode: 'write', file: 'desk/Fuse.java', services: ['desk'], peers: ['kitchen'],
    story: 'There’s a small fire in the kitchen of the dining car. Everybody who orders soup waits for two seconds, and then hears that there’s none. And the cook, who’s trying to put it out, has to pick up the phone forty times a minute, to say that there’s no soup.',
    learn: [
      'If somebody has let you down three times in a row, the fourth call won’t go better. So don’t make it. That’s good for the people who wait, as they hear “no” at once. And it’s good for the kitchen, as it gets some rest.',
      'You know such a thing from the wall at home: a fuse, or **circuit breaker**. **Closed**: all is well, the questions go through. **Open**: nobody is asked, there’s an exception at once. After a pause it’s **half-open**: a single question may try. If it works, the fuse closes. If it doesn’t, the next pause begins.',
      'A `Supplier<T>` is a question that hasn’t been asked yet. Whoever gets one decides whether and when: `question.get()`. So one class fits every neighbour.',
      'Many threads share the fuse. Whatever looks at its state and changes it has to be `synchronized`. The question itself must **not** be: otherwise everybody queues up behind the one who’s waiting for the kitchen.',
    ],
    example: `/** Like the one in the cellar: it jumps at the first trouble, and somebody has to push it back. */
class HandFuse {
  private boolean open = false;

  <T> T call(Supplier<T> question) {
    if (isOpen()) {
      throw new IllegalStateException("The fuse is out, nobody was asked");
    }
    try {
      return question.get();
    } catch (RuntimeException e) {
      jump();
      throw e;
    }
  }

  private synchronized boolean isOpen() { return open; }

  private synchronized void jump() { open = true; }

  synchronized void pushBack() { open = false; }
}

class Cellar {
  public static void main(String[] args) {
    var fuse = new HandFuse();
    System.out.println(fuse.call(() -> "Light"));

    for (int i = 1; i <= 2; i++) {
      try {
        fuse.call(() -> { throw new IllegalStateException("Smoke in the kettle"); });
      } catch (IllegalStateException e) {
        System.out.println(e.getMessage());
      }
    }

    fuse.pushBack();
    System.out.println(fuse.call(() -> "Light again"));
  }
}`,
    visual: travel(['somebody asks', 'the fuse', 'the neighbour'],
      [[27, 6, 10], 2, 'closed: Light', 'The fuse is closed. The question goes through, and the answer comes back.'],
      [[31, 11, 12], 1, 'smoke!', 'The first trouble. The fuse writes it down, and lets the exception go on to whoever asked.', { tone: 'bad' }],
      [[31, 6, 7], 1, 'open', 'The second call doesn’t even reach the kettle. There’s a “no” at once.', { tone: 'bad' }],
      [[37, 21], 1, 'closed', 'Somebody has gone down to the cellar and pushed it back.'],
      [[38, 10], 2, 'closed: Light again', 'And questions go through again. Yours will do this by itself, after a pause.', { tone: 'good' }],
    ),
    task: 'Write a `Fuse` that needs no walk to the cellar. After `limit` failures **in a row**, it opens. While it’s open, `call` throws `FuseOpen` and asks nobody. After the `pause`, exactly one question may try. If that works, everything is as before. If it fails, the next pause begins.',
    given: [file('desk/Kitchen.java', `/** The fuse is open, so nobody was asked. */
class FuseOpen extends RuntimeException {
  FuseOpen() {
    super("We leave the kitchen alone for a moment");
  }
}

@Component
class Kitchen {
  private final RestClient http;
  private final Fuse fuse;

  Kitchen(RestClient.Builder builder, @Value("\${KITCHEN_URL}") String url) {
    this.http = builder.baseUrl(url).build();
    this.fuse = new Fuse(Clock.systemUTC(), 3, Duration.ofSeconds(2));
  }

  String soup() {
    return fuse.call(() -> http.get().uri("/soup").retrieve().body(String.class));
  }
}

@RestController
class DiningCar {
  private final Kitchen kitchen;

  DiningCar(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @GetMapping("/soup")
  String soup() { return kitchen.soup(); }

  @ExceptionHandler(FuseOpen.class)
  ResponseEntity<String> open(FuseOpen e) {
    return ResponseEntity.status(503).header("Retry-After", "2").body(e.getMessage());
  }

  @ExceptionHandler(RestClientException.class)
  ResponseEntity<String> trouble() {
    return ResponseEntity.status(502).body("The kitchen has a problem");
  }
}
`)],
    starter: `class Fuse {
  private final Clock clock;
  private final int limit;
  private final Duration pause;

  Fuse(Clock clock, int limit, Duration pause) {
    this.clock = clock;
    this.limit = limit;
    this.pause = pause;
  }

  <T> T call(Supplier<T> question) {
    return question.get();
  }
}
`,
    solution: `class Fuse {
  private final Clock clock;
  private final int limit;
  private final Duration pause;
  private int failures = 0;
  private Instant closedUntil = Instant.MIN;

  Fuse(Clock clock, int limit, Duration pause) {
    this.clock = clock;
    this.limit = limit;
    this.pause = pause;
  }

  <T> T call(Supplier<T> question) {
    letIn();
    try {
      T answer = question.get();
      worked();
      return answer;
    } catch (RuntimeException e) {
      failed();
      throw e;
    }
  }

  private synchronized void letIn() {
    if (failures < limit) {
      return;
    }
    Instant now = clock.instant();
    if (now.isBefore(closedUntil)) {
      throw new FuseOpen();
    }
    closedUntil = now.plus(pause); // This one may try. All the others wait for another pause.
  }

  private synchronized void worked() {
    failures = 0;
  }

  private synchronized void failed() {
    failures++;
    closedUntil = clock.instant().plus(pause);
  }
}
`,
    tests: [
      among('On a good day, you don’t notice it', KITCHEN(), [['GET /soup', { body: 'Goulash' }], ['GET /soup', { body: 'Goulash' }]]),
      telling('The kitchen answers 500 to everything.', among('After three failures, nobody asks any more', FIRE(), [...SOUP(502, 502, 502, 503, 503), askedOnly('kitchen', 3)])),
      telling('Two failures, one bowl of soup, two failures, one bowl of soup.', among('Only failures in a row count', () => ({ kitchen: { 'GET /soup': (n => () => (++n % 3 ? { status: 500 } : 'Goulash'))(0) } }), [...SOUP(502, 502, 200, 502, 502, 200), askedOnly('kitchen', 6)])),
      telling('After three failures, the fire is put out. Then two seconds go by.', fireIsOut('It finds out by itself that all is well', [...SOUP(200, 200, 200), askedOnly('kitchen', 6)])),
      telling('After three failures and two seconds, the kitchen is still burning.', among('If the try fails, the next pause begins', FIRE(), [...SOUP(502, 502, 502), t => t.forward(2100), ...SOUP(502, 503, 503), askedOnly('kitchen', 4)])),
      telling('After the pause, somebody tries. While the kitchen is thinking, two others come.', fireIsOut('Only one may try, the others don’t queue up', [t => meanwhile(t, 'kitchen', 200, [503, 503]), askedOnly('kitchen', 4), ...SOUP(200)])),
      telling('Three people order at the same time.', among('If all is well, nobody waits for the others', KITCHEN(), [t => meanwhile(t, 'kitchen', 200, [200, 200])])),
    ],
    hints: ['Two fields are enough: `private int failures = 0;` and `private Instant closedUntil = Instant.MIN;`. As long as `failures < limit`, the fuse lets everybody in.', '`call` has three small helpers, each `private synchronized void`: `letIn()` before the question, `worked()` after an answer, `failed()` in the `catch`, before `throw e;`.', 'In `letIn()`: if `clock.instant()` is before `closedUntil`, throw `new FuseOpen()`. Otherwise, this one may try: move `closedUntil` on by a `pause` at once, so that the next one is refused.'],
    takeaway: 'Three failures in a row, then a pause, then one careful try. Whoever is on fire gets some peace, and nobody waits for a “no” that you know already.',
    used: 'In most companies, this comes from the library Resilience4j: `@CircuitBreaker(name = "kitchen")`. Now you know what’s behind its settings: `failureRateThreshold`, `waitDurationInOpenState`, `permittedNumberOfCallsInHalfOpenState`.',
  },

  'spring-bulkhead': {
    mode: 'write', file: 'desk/Kitchen.java', services: ['desk'], peers: ['kitchen'],
    story: 'The fire is out, but the cook has only two pans left. At eight, the whole train is hungry. Two hundred requests wait for the kitchen, and Tomcat has two hundred threads. So Bo, who only wants to see a ticket and doesn’t eat soup at all, can’t get through either.',
    learn: [
      'A slow neighbour doesn’t break your app. It **fills** it: each question that waits holds a thread. Once all are taken, nobody gets in any more, not even to a page that doesn’t need the neighbour at all.',
      'Ships have walls inside, so that one hole only floods one room. That’s called a **bulkhead**. Here, it’s a number: at most so many calls to the kitchen at the same time.',
      'A `Semaphore(2)` has two tickets. `tryAcquire()` takes one, or says `false` at once if there’s none. `release()` gives it back. That has to happen in `finally`, or a ticket is lost with every error, and after two of them, the kitchen is closed for ever.',
      'Only give back what you’ve got. If `tryAcquire()` stands inside the `try`, somebody who was refused gives back a ticket, too, and there are suddenly three.',
      'Spring can do it with one line: `@ConcurrencyLimit(limit = 2, policy = REJECT)`. Without the `policy`, the others wait in a line, and that’s just what you don’t want here. And virtual threads? They save your threads, not the cook.',
    ],
    example: `/** Three phone booths for the whole platform. */
class Booths {
  private final Semaphore free = new Semaphore(3);

  String call(String who) {
    if (!free.tryAcquire()) {
      return who + " walks on, all booths are taken";
    }
    try {
      if (who.isBlank()) {
        throw new IllegalArgumentException("Wrong number");
      }
      return who + " says hello, " + free.availablePermits() + " booths left";
    } finally {
      free.release();
    }
  }

  int free() { return free.availablePermits(); }
}

class Platform {
  public static void main(String[] args) {
    var booths = new Booths();
    System.out.println(booths.call("Ida"));

    try {
      booths.call("");
    } catch (IllegalArgumentException e) {
      System.out.println(e.getMessage() + ", but " + booths.free() + " booths are free again");
    }
  }
}`,
    visual: travel(['the platform', 'a booth', 'on the phone'],
      [[3, 6], 1, 'Ida, 2 left', '`tryAcquire()` takes one of three tickets. There’s one for Ida.'],
      [13, 2, 'Ida, 2 left', 'Ida talks. In the meantime, two others could still get in.'],
      [[14, 15], 0, 'nobody, 3 free', '`finally` runs after the `return`, too. The booth is free again.', { tone: 'good' }],
      [[10, 11], 2, 'wrong number', 'This call goes wrong. An exception leaves the method in the middle.', { tone: 'bad' }],
      [[14, 15], 0, 'nobody, 3 free', 'And still, `finally` gives the ticket back. Without it, this booth would be locked for ever.', { tone: 'good' }],
    ),
    task: 'At most **two** orders may be at the kitchen at the same time. Whoever comes third hears at once that it’s engaged: throw `Engaged`, and the desk makes a 503 of it. After each order, the place must be free again, whatever has happened.',
    given: [file('desk/DiningCar.java', `record Wish(String dish) {}
record Order(int number, String dish) {}

/** All lines are taken. Nobody was asked. */
class Engaged extends RuntimeException {
  Engaged(String who) {
    super(who + " is engaged");
  }
}

@RestController
class DiningCar {
  private final Kitchen kitchen;

  DiningCar(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @PostMapping("/orders/{dish}")
  @ResponseStatus(HttpStatus.CREATED)
  Order order(@PathVariable String dish) { return kitchen.cook(new Wish(dish)); }

  @ExceptionHandler(Engaged.class)
  ResponseEntity<String> engaged(Engaged e) {
    return ResponseEntity.status(503).header("Retry-After", "5").body(e.getMessage());
  }

  @ExceptionHandler(RestClientException.class)
  ResponseEntity<String> trouble() {
    return ResponseEntity.status(502).body("The kitchen has a problem");
  }
}
`)],
    starter: `@Component
class Kitchen {
  private final RestClient http;

  Kitchen(RestClient.Builder builder, @Value("\${KITCHEN_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Order cook(Wish wish) {
    return http.post().uri("/orders").body(wish).retrieve().body(Order.class);
  }
}
`,
    solution: `@Component
class Kitchen {
  private final RestClient http;
  private final Semaphore pans = new Semaphore(2);

  Kitchen(RestClient.Builder builder, @Value("\${KITCHEN_URL}") String url) {
    this.http = builder.baseUrl(url).build();
  }

  Order cook(Wish wish) {
    if (!pans.tryAcquire()) {
      throw new Engaged("The kitchen");
    }
    try {
      return http.post().uri("/orders").body(wish).retrieve().body(Order.class);
    } finally {
      pans.release();
    }
  }
}
`,
    tests: [
      among('One order goes through', PANS(), [['POST /orders/Pie', { status: 201, has: { dish: 'Pie' } }]]),
      telling('While the kitchen cooks the first, a second order comes.', among('Two at the same time are fine', PANS(), [t => crowd(t, 2, [201, 201])])),
      telling('While two are cooking, two more orders come.', among('The third and the fourth hear “engaged” at once', PANS(), [t => crowd(t, 4, [201, 201, 503, 503]), askedOnly('kitchen', 2)])),
      telling('Four orders at once, and then one more, when it’s quiet again.', among('Later, there’s room again', PANS(), [t => crowd(t, 4, [201, 201, 503, 503]), ['POST /orders/Pie', { status: 201 }], t => crowd(t, 3, [201, 201, 503])])),
      telling('The kitchen drops the first three orders, and answers 500.', among('A mishap doesn’t block a pan for ever', () => ({ kitchen: { 'POST /orders': (n => ({ body }) => (++n <= 3 ? { status: 500 } : { status: 201, body: { number: n, dish: body.dish } }))(0) } }), [
        ['POST /orders/Pie', { status: 502 }], ['POST /orders/Pie', { status: 502 }], ['POST /orders/Pie', { status: 502 }], t => crowd(t, 3, [201, 201, 503]),
      ])),
    ],
    hints: ['A field: `private final Semaphore pans = new Semaphore(2);`.', 'First the question, outside of the `try`: `if (!pans.tryAcquire()) { throw new Engaged("The kitchen"); }`.', 'Then `try { return http.post()…; } finally { pans.release(); }`. The `finally` runs after an answer and after an exception.'],
    takeaway: 'Give each neighbour only a part of your threads. If one of them is slow, that part is full, and the rest of your app goes on.',
    used: 'In 2011, the engineers of Netflix wrote down that this was how one slow service had taken everything down with it. Their cure was a wall per neighbour, and today, every big service has some.',
  },

  'spring-discovery': {
    mode: 'write', file: 'Registry.java',
    story: 'Holidays. The berths office now runs three times, on three computers. Yesterday, one of them moved. This morning, there was a fourth, and since noon, the second one doesn’t answer any more. And in your settings stands one address, from last week.',
    learn: [
      'If services come and go, somebody has to know who’s there. That’s a **registry**, a phone book that writes itself. Each copy calls when it starts: “berths, here I am”, with its address.',
      'Whoever goes home properly says goodbye. Whoever crashes doesn’t. So each one also calls every few seconds: “still here”. That’s a **heartbeat**. If somebody hasn’t been heard of for a while, they’re left out.',
      'So the registry needs no list of the dead. It only remembers for each address **when it last heard from it**, and asks the clock when somebody looks.',
      'Many call at the same time, so take a `ConcurrentHashMap`. In it, there’s another one for each service: `books.computeIfAbsent(service, s -> new ConcurrentHashMap<>())` finds it, or makes it.',
    ],
    exampleIn: {
      file: 'berths/Heartbeat.java',
      peers: { registry: { 'POST /registry/berths': { status: 204 } } },
    },
    example: `/** The other side: how a service says every second that it's still here. */
@Configuration
@EnableScheduling
class Timetable {}

@Component
class Heartbeat {
  private final RestClient registry;

  Heartbeat(RestClient.Builder builder, @Value("\${REGISTRY_URL}") String url) {
    this.registry = builder.baseUrl(url).build();
  }

  @Scheduled(fixedRate = 1000)
  void stillHere() {
    try {
      registry.post().uri("/registry/berths").body(Map.of("url", "http://10.0.0.7:8080")).retrieve().toBodilessEntity();
    } catch (RestClientException e) {
      System.out.println("The phone book doesn't answer. Never mind, I'll try again in a second.");
    }
  }
}`,
    visual: talk(['berths', 'registry'],
      [[14, 15], 'When the service starts, the first heartbeat goes out, and then one every second.'],
      [17, '“berths can be reached at this address.”', 'berths -> registry: POST /registry/berths', 'berths <- registry: 204'],
      [[14, 17], 'A second later, again. The registry only notes the new time.', 'berths -> registry: POST /registry/berths', 'berths <- registry: 204'],
      [14, 'Now the service crashes. Nobody says goodbye.', 'berths dies'],
      [14, 'The registry hears nothing. After three seconds, it leaves this address out. Nobody had to tell it.'],
    ),
    task: 'Write the `Registry`. `here(service, url)` remembers that this copy was just heard of. `bye(service, url)` forgets it at once. `find(service)` gives the addresses of all copies that were heard of in the last **three seconds**, in alphabetical order.',
    given: [file('RegistryController.java', `record Address(String url) {}

@RestController
@RequestMapping("/registry/{service}")
class RegistryController {
  private final Registry registry;

  RegistryController(Registry registry) {
    this.registry = registry;
  }

  @GetMapping
  List<String> find(@PathVariable String service) { return registry.find(service); }

  @PostMapping
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void here(@PathVariable String service, @RequestBody Address address) { registry.here(service, address.url()); }

  @DeleteMapping
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void bye(@PathVariable String service, @RequestParam String url) { registry.bye(service, url); }
}

@Configuration
class Time {
  @Bean
  Clock clock() { return Clock.systemUTC(); }
}
`)],
    starter: `@Service
class Registry {
  private final Clock clock;

  Registry(Clock clock) {
    this.clock = clock;
  }

  void here(String service, String url) {
  }

  void bye(String service, String url) {
  }

  List<String> find(String service) {
    return List.of();
  }
}
`,
    solution: `@Service
class Registry {
  private static final Duration PATIENCE = Duration.ofSeconds(3);

  private final Map<String, Map<String, Instant>> books = new ConcurrentHashMap<>();
  private final Clock clock;

  Registry(Clock clock) {
    this.clock = clock;
  }

  void here(String service, String url) {
    copiesOf(service).put(url, clock.instant());
  }

  void bye(String service, String url) {
    copiesOf(service).remove(url);
  }

  List<String> find(String service) {
    Instant oldest = clock.instant().minus(PATIENCE);
    return copiesOf(service).entrySet().stream()
        .filter(e -> e.getValue().isAfter(oldest))
        .map(Map.Entry::getKey)
        .sorted()
        .toList();
  }

  private Map<String, Instant> copiesOf(String service) {
    return books.computeIfAbsent(service, s -> new ConcurrentHashMap<>());
  }
}
`,
    tests: [
      asks('Whoever calls is in the book', HERE('berths', 2), HERE('berths', 1), HERE('fares', 9), FOUND('berths', 1, 2), FOUND('fares', 9)),
      asks('Nobody has called', FOUND('kitchen')),
      asks('Two calls, one entry', HERE('berths', 1), HERE('berths', 1), FOUND('berths', 1)),
      asks('Goodbye counts at once', HERE('berths', 1), HERE('berths', 2), ['DELETE /registry/berths?url=http://10.0.0.1:8080', { status: 204 }], FOUND('berths', 2)),
      telling('Copy 1 calls every two seconds. Copy 2 calls once, and then never again.', asks('Whoever falls silent is left out', HERE('berths', 1), HERE('berths', 2), ['WAIT 2s'], HERE('berths', 1), FOUND('berths', 1, 2), ['WAIT 2s'], FOUND('berths', 1))),
      asks('And whoever comes back is there again', HERE('berths', 1), ['WAIT 4s'], FOUND('berths'), HERE('berths', 1), FOUND('berths', 1)),
    ],
    hints: ['The field: `private final Map<String, Map<String, Instant>> books = new ConcurrentHashMap<>();`. Outside is the service, inside the address, and behind it the time of the last call.', '`here` puts `clock.instant()` in, and `bye` removes the address. Both start with `books.computeIfAbsent(service, s -> new ConcurrentHashMap<>())`.', 'In `find`: `Instant oldest = clock.instant().minus(Duration.ofSeconds(3));`, then keep the entries whose value `isAfter(oldest)`, take their keys, sort them.'],
    takeaway: 'Don’t ask who has died. Ask who was heard of lately. Then a crash needs no goodbye.',
    used: 'That’s how Eureka works, and Consul. In Kubernetes, you don’t see it any more: it knows its containers, asks their health page, and gives you one name for all of them.',
  },

  'spring-balance': {
    mode: 'write', file: 'desk/Balancer.java', services: ['desk'], peers: ['berths-1', 'berths-2', 'berths-3'],
    story: 'Three copies of the berths office are in the book. The first one is sweating. The other two are playing cards, because everybody takes the first address in the list. Then the first one faints, and everybody stands there with a dead line in their hands, although two more are sitting right next to it.',
    learn: [
      'Taking turns is called **round robin**: the first request goes to copy 1, the next to copy 2, and after the last one, it starts again. It only needs a counter: `turn % copies`.',
      'Many threads count at once, so it’s an `AtomicInteger`. And after two billion calls, an `int` jumps to minus two billion. `Math.floorMod(turn, copies)` still gives a number from 0 on then. A plain `%` gives you -1, and an exception on some day in the third year.',
      'If nobody is there (`ResourceAccessException`), the next one gets a try. That’s called **failover**.',
      'But if there’s an answer, it’s an answer, even if it’s 404 or 500. Whoever takes that to the next copy asks everybody the same silly question.',
      'And take care: “no answer” doesn’t mean “not done”. Reading twice does no harm. Booking twice does. So only repeat what may happen twice.',
    ],
    example: `/** Three taxis at the station, and everybody gets a turn. */
class TaxiRank {
  private final List<String> taxis;
  private final AtomicInteger turn = new AtomicInteger(Integer.MAX_VALUE - 1);

  TaxiRank(List<String> taxis) {
    this.taxis = taxis;
  }

  String next() {
    int place = Math.floorMod(turn.getAndIncrement(), taxis.size());
    return taxis.get(place);
  }
}

class Station {
  public static void main(String[] args) {
    var rank = new TaxiRank(List.of("Ada's taxi", "Bo's taxi", "Cy's taxi"));
    for (int i = 1; i <= 4; i++) {
      System.out.println("Guest " + i + " takes " + rank.next());
    }
    System.out.println("With %, it would be place " + Integer.MIN_VALUE % 3);
  }
}`,
    visual: film('Whose turn is it?', ['who', 'turn', 'taxi'], [])
      .step([3, 4], 'Three taxis, and one counter for all guests. To show you the jump, it starts just below the highest number that an `int` can hold.')
      .step([11, 12], 'The first guest gets place 0, since 2147483646 can be divided by three.', { rows: [{ key: 1, who: 'guest 1', turn: '2147483646', taxi: 'Ada’s' }] })
      .step(11, '`getAndIncrement()` reads and counts in one go. Two guests at the same moment still get two different numbers.', { rows: [{ key: 1, who: 'guest 1', turn: '2147483646', taxi: 'Ada’s' }, { key: 2, who: 'guest 2', turn: '2147483647', taxi: 'Bo’s' }], fresh: [2] })
      .step(11, 'Now the counter jumps to a negative number. `floorMod` gives a place all the same.', { rows: [{ key: 1, who: 'guest 1', turn: '2147483646', taxi: 'Ada’s' }, { key: 2, who: 'guest 2', turn: '2147483647', taxi: 'Bo’s' }, { key: 3, who: 'guest 3', turn: '-2147483648', taxi: 'Bo’s' }], fresh: [3] })
      .step(22, 'With `%`, it would be place -2, and `get(-2)` is an exception. Once in two billion calls, and never on your own computer.', { bad: [3] })
      .done(),
    task: 'Write `ask`. It gets a question that needs an address, and asks one copy: a different one each time, in turn. If nobody is there, the next copy gets a try, until each had one. If none of them is there, throw `NobodyThere`. Any answer counts, a 404 as well: then don’t ask anybody else.',
    given: [file('desk/Berths.java', `/** All copies of the berths office are away. */
class NobodyThere extends RuntimeException {
  NobodyThere() {
    super("Nobody is at the berths office");
  }
}

@RestController
class Desk {
  private final RestClient http;
  private final Balancer berths;

  Desk(RestClient.Builder builder, @Value("\${berths.urls}") List<String> urls) {
    this.http = builder.build();
    this.berths = new Balancer(urls);
  }

  @GetMapping("/trains/{train}/free")
  String free(@PathVariable String train) {
    return berths.ask(url -> http.get().uri(url + "/trains/{train}/free", train).retrieve().body(String.class));
  }

  @ExceptionHandler(HttpClientErrorException.NotFound.class)
  ResponseEntity<String> unknown() { return ResponseEntity.status(404).body("There's no such train"); }

  @ExceptionHandler(NobodyThere.class)
  ResponseEntity<String> nobody(NobodyThere e) { return ResponseEntity.status(503).body(e.getMessage()); }
}
`), file('desk/application.properties', `# For now, the three addresses stand here. Later, they'll come from the registry.
berths.urls=\${BERTHS_1_URL},\${BERTHS_2_URL},\${BERTHS_3_URL}
spring.http.clients.connect-timeout=500ms
`)],
    starter: `class Balancer {
  private final List<String> urls;

  Balancer(List<String> urls) {
    this.urls = urls;
  }

  <T> T ask(Function<String, T> question) {
    return question.apply(urls.getFirst());
  }
}
`,
    solution: `class Balancer {
  private final List<String> urls;
  private final AtomicInteger turn = new AtomicInteger();

  Balancer(List<String> urls) {
    this.urls = urls;
  }

  <T> T ask(Function<String, T> question) {
    int first = Math.floorMod(turn.getAndIncrement(), urls.size());
    for (int i = 0; i < urls.size(); i++) {
      String url = urls.get((first + i) % urls.size());
      try {
        return question.apply(url);
      } catch (ResourceAccessException e) {
        System.out.println("Nobody at " + url + ", so the next one gets a try");
      }
    }
    throw new NobodyThere();
  }
}
`,
    tests: [
      telling('Each copy says its own number.', among('Everybody gets a turn', COPIES(), [...FREE(3), t => shares(t, 1, 1, 1)])),
      among('And then it starts again from the front', COPIES(), [...FREE(9), t => shares(t, 3, 3, 3)]),
      telling('Copy 2 is switched off. All six callers must get an answer.', among('If nobody is there, the next one gets a try', COPIES(), [t => t.stop('berths-2'), ...FREE(6), t => (t.calls('berths-1').length + t.calls('berths-3').length === 6 ? null : 'Each question should be answered once, by copy 1 or copy 3.')])),
      telling('Train NL99 doesn’t exist. The copy that is asked answers 404.', among('A “no” is an answer, too', COPIES(), [['GET /trains/NL99/free', { status: 404 }], t => t.assert.equal(COPY.reduce((n, c) => n + t.calls(c).length, 0), 1, 'how many copies were asked')])),
      among('If all of them are away, you hear that', COPIES(), [t => t.stop(...COPY), ['GET /trains/NL7/free', { status: 503, body: 'Nobody is at the berths office' }], t => t.start('berths-3'), ['GET /trains/NL7/free', { body: 'copy 3 has 12' }]]),
    ],
    hints: ['A field `private final AtomicInteger turn = new AtomicInteger();`. Then `int first = Math.floorMod(turn.getAndIncrement(), urls.size());` says who begins.', 'A loop over `urls.size()` tries: the address is `urls.get((first + i) % urls.size())`. If `question.apply(url)` gives an answer, `return` it at once.', 'Only catch `ResourceAccessException`, that means “nobody there”. Everything else is an answer, and flies on. After the loop: `throw new NobodyThere();`.'],
    takeaway: 'Take turns, and step over whoever is away. But only repeat what may happen twice.',
    used: 'Spring Cloud LoadBalancer does this between services, and nginx, Envoy or the cloud’s own load balancer in front of them. In Kubernetes, it’s behind every `Service`.',
  },

  'spring-twice': {
    mode: 'write', file: 'BookingService.java',
    story: 'Ida presses “Book” just as the train enters a tunnel. A little wheel turns. No network. Behind the tunnel, Ida presses again. On Monday, Ida has two beds in one night, two bills, and a rather long phone call with your colleague.',
    learn: [
      'If no answer comes, nobody knows whether the booking was made. Maybe the question got lost, maybe only the answer. So the app has to ask again, and the server has to notice that it’s **the same** question.',
      'It can’t be seen from the content: somebody may really want two beds. So whoever asks makes up a key for each click, and sends it along in the header `Idempotency-Key`. If they ask again, it’s with the same key.',
      'The server keeps a note: under this key, I’ve made booking 7. If the key comes again, it gives back booking 7, and books nothing. The note and the booking belong into **one transaction**, or a crash between them brings back the second bed.',
      'Two of them can arrive at the same moment, and neither sees the other’s note. The column of the key is `unique`, so the database only takes one. The second gets an exception, and its booking is undone with it. (Don’t make the key the `@Id`: `save` with an id that exists already writes over the old row, without a word.)',
      'If the same key comes with another content, something’s wrong with the caller. That’s a 422, not a silent “here’s your old booking”.',
    ],
    example: `@Entity
class Cup {
  @Id
  @GeneratedValue
  private Long id;
  @Column(unique = true)
  private String token;
  private String drink;

  protected Cup() {}

  Cup(String token, String drink) {
    this.token = token;
    this.drink = drink;
  }

  public String getDrink() { return drink; }
}

interface CupRepository extends JpaRepository<Cup, Long> {
  Optional<Cup> findByToken(String token);
}

@Service
class CoffeeMachine {
  private final CupRepository cups;

  CoffeeMachine(CupRepository cups) {
    this.cups = cups;
  }

  @Transactional
  public String make(String token, String drink) {
    Optional<Cup> earlier = cups.findByToken(token);
    if (earlier.isPresent()) {
      return "Here's your " + earlier.get().getDrink() + " again";
    }
    cups.save(new Cup(token, drink));
    return "A fresh " + drink;
  }
}

@RestController
class Kitchenette {
  private final CoffeeMachine machine;

  Kitchenette(CoffeeMachine machine) {
    this.machine = machine;
  }

  @PostMapping("/coffee")
  String coffee(@RequestParam String token, @RequestParam String drink) {
    return machine.make(token, drink);
  }
}

// POST /coffee?token=a1&drink=latte
// POST /coffee?token=a1&drink=latte
// POST /coffee?token=b2&drink=latte`,
    visual: film('The table cup', ['token', 'drink'], [])
      .step([57, 33], 'The first click, with the token a1. Nobody has ever heard of it.')
      .step([38, 39], 'So there’s fresh coffee, and a note under a1. Both in one transaction.', { rows: [{ key: 1, token: 'a1', drink: 'latte' }], fresh: [1] })
      .step([58, 33], 'The same click comes once more, because the answer got lost.', { hot: ['token'] })
      .step([34, 35, 36], 'The note is there. So the machine doesn’t brew anything, and says the same as before.')
      .step([59, 33], 'Another token, the same drink. That’s somebody who really wants a second cup.')
      .step([38, 39], 'And gets one.', { rows: [{ key: 1, token: 'a1', drink: 'latte' }, { key: 2, token: 'b2', drink: 'latte' }], fresh: [2] })
      .done(),
    task: 'Make `book` safe. If there’s no `Receipt` for this key yet, save the booking and a receipt for it. If there’s one, give back the booking from back then. If it was for something else (`isFor(wish)` says no), answer with `UNPROCESSABLE_CONTENT`. And all of it in one transaction.',
    given: [file('Booking.java', `record Wish(String name, String train) {}

@Entity
class Booking {
  @Id
  @GeneratedValue
  private Long id;
  private String name;
  private String train;

  protected Booking() {}

  Booking(Wish wish) {
    this.name = wish.name();
    this.train = wish.train();
  }

  public Long getId() { return id; }
  public String getName() { return name; }
  public String getTrain() { return train; }
}

/** The note: under this key, that booking was made. */
@Entity
class Receipt {
  @Id
  @GeneratedValue
  private Long id;
  @Column(unique = true)
  private String idempotencyKey;
  private String name;
  private String train;
  private Long booking;

  protected Receipt() {}

  Receipt(String idempotencyKey, Wish wish, Long booking) {
    this.idempotencyKey = idempotencyKey;
    this.name = wish.name();
    this.train = wish.train();
    this.booking = booking;
  }

  boolean isFor(Wish wish) { return name.equals(wish.name()) && train.equals(wish.train()); }

  Long getBooking() { return booking; }
}

interface BookingRepository extends JpaRepository<Booking, Long> {}

interface ReceiptRepository extends JpaRepository<Receipt, Long> {
  Optional<Receipt> findByIdempotencyKey(String key);
}
`), file('Desk.java', `@RestController
class Desk {
  private final BookingService service;
  private final BookingRepository bookings;

  Desk(BookingService service, BookingRepository bookings) {
    this.service = service;
    this.bookings = bookings;
  }

  @PostMapping("/bookings")
  @ResponseStatus(HttpStatus.CREATED)
  Booking book(@RequestHeader("Idempotency-Key") String key, @RequestBody Wish wish) {
    return service.book(key, wish);
  }

  @GetMapping("/bookings/count")
  long count() { return bookings.count(); }

  /** The same key twice in the same moment: the database took only one of them. */
  @ExceptionHandler(DataIntegrityViolationException.class)
  ProblemDetail sameMoment() {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "This booking is just being made. Ask again in a moment.");
  }
}
`)],
    starter: `@Service
class BookingService {
  private final BookingRepository bookings;
  private final ReceiptRepository receipts;

  BookingService(BookingRepository bookings, ReceiptRepository receipts) {
    this.bookings = bookings;
    this.receipts = receipts;
  }

  public Booking book(String key, Wish wish) {
    return bookings.save(new Booking(wish));
  }
}
`,
    solution: `@Service
class BookingService {
  private final BookingRepository bookings;
  private final ReceiptRepository receipts;

  BookingService(BookingRepository bookings, ReceiptRepository receipts) {
    this.bookings = bookings;
    this.receipts = receipts;
  }

  @Transactional
  public Booking book(String key, Wish wish) {
    Optional<Receipt> earlier = receipts.findByIdempotencyKey(key);
    if (earlier.isPresent()) {
      Receipt receipt = earlier.get();
      if (!receipt.isFor(wish)) {
        throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "This key belongs to another booking");
      }
      return bookings.findById(receipt.getBooking()).orElseThrow();
    }
    Booking booking = bookings.save(new Booking(wish));
    receipts.save(new Receipt(key, wish, booking.getId()));
    return booking;
  }
}
`,
    tests: [
      asks('One click, one bed', BOOK('a1', 'Ida', { has: { name: 'Ida', train: 'NL7' } }), COUNT(1)),
      telling('The answer to the first click got lost in the tunnel. So the app sends it again, with the same key.', asks('The same click again, and still one bed', BOOK('a1', 'Ida', { keep: (k, r) => { k.id = r.body.id } }), BOOK('a1', 'Ida', { that: (r, k) => (r.body.id === k.id ? null : `The second answer should be booking ${k.id} again, but it was booking ${r.body.id}.`) }), COUNT(1))),
      telling('Ida books for a friend as well. Same name, same train, but it’s another click.', asks('Two clicks, two beds', BOOK('a1', 'Ida'), BOOK('b2', 'Ida'), COUNT(2))),
      asks('One key for two different things', BOOK('a1', 'Ida'), BOOK('a1', 'Bo', { status: 422 }), COUNT(1)),
      asks('No key, no booking', ['POST /bookings', { send: { name: 'Ida', train: 'NL7' }, status: 400 }], COUNT(0)),
      { name: 'The same click twice in the same moment', given: 'Both have looked, and neither has seen a receipt.', hereOnly: true, run: t => t.atOnce({
        callers: ['the first', 'the second'].map(who => [who, u => u.http('POST', '/bookings', { body: { name: 'Ida', train: 'NL7' }, headers: { 'Idempotency-Key': 'a1' } })]),
        judge: (replies, u) => {
          const beds = u.http('GET', '/bookings/count').body
          if (beds !== 1) return `Both came with the same key, and now there are ${beds} bookings.`
          return replies.every(r => [201, 409].includes(r.status)) ? null : `One of them was answered with ${replies.find(r => ![201, 409].includes(r.status)).status}.`
        },
      }) },
    ],
    hints: ['First look: `Optional<Receipt> earlier = receipts.findByIdempotencyKey(key);`. If it’s there, `bookings.findById(earlier.get().getBooking()).orElseThrow()` is the booking from back then.', 'Before you give it back, ask `isFor(wish)`. If it says no: `throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "…")`.', 'If there’s none: save the booking, then `receipts.save(new Receipt(key, wish, booking.getId()))`. And `@Transactional` above the method, so that both are there, or neither.'],
    takeaway: 'Whoever asks twice needs a key, and whoever answers needs a memory. Note and deed go into one transaction.',
    used: 'Every payment service has this header. At Stripe, you send an `Idempotency-Key` with each payment, and may repeat it for a day without paying twice.',
  },

  'spring-versions': {
    mode: 'write', file: 'TripController.java',
    story: 'On Monday, somebody finally tidies up. The field `price` with its “24.50 €” as text becomes `cents` and `currency`. Much nicer. On Tuesday, three thousand phones show “Price: null”. They still have the app from last year, and nobody can update it for them.',
    learn: [
      'As soon as others read your answers, they’re a promise. **Adding** a field is fine, as whoever doesn’t know it leaves it out. **Renaming** or **removing** one, or giving it another meaning, breaks those who rely on it.',
      'If you must break it, offer both for a while. In Spring Boot 4, a mapping can have a version: `@GetMapping(version = "2")`. Two methods with the same path live next to each other, and the version decides.',
      'Where the version is written is up to a setting: `spring.mvc.apiversion.use.header=X-Api-Version` reads it from a header. And with `spring.mvc.apiversion.default=1`, all those who’ve never heard of versions get the first one.',
      'A mapping without a `version` is there for everybody. So you only write down what has changed.',
      'And one day, the old one has to go. A `StandardApiVersionDeprecationHandler` announces it in the headers: `Deprecation` says since when it’s old, `Sunset` when it ends. Your own code only ever knows the new form inside. The old one is made from it at the door.',
    ],
    example: `@RestController
class Lunch {
  @GetMapping(path = "/lunch", version = "1")
  String oneDish() {
    return "Soup";
  }

  @GetMapping(path = "/lunch", version = "2")
  List<String> choice() {
    return List.of("Soup", "Pie");
  }

  @GetMapping("/opening")
  String opening() {
    return "From 12 to 2";
  }
}

// GET /lunch
// GET /lunch?v=1
// GET /lunch?v=2
// GET /opening?v=2`,
    exampleGiven: [file('application.properties', 'spring.mvc.apiversion.use.query-parameter=v\nspring.mvc.apiversion.default=1\n')],
    visual: travel(['request', 'which version?', 'method'],
      [19, 0, 'GET /lunch', 'In this example, the version stands in the address, as `v`. This one says nothing about it.'],
      [[19, 3], 1, 'the default: 1', 'The setting says: whoever says nothing gets version 1.'],
      [[4, 5], 2, 'Soup', 'So the old app still gets the text that it knows.'],
      [[21, 8], 1, 'v=2', 'A new app asks for version 2. The path is the same.'],
      [[9, 10], 2, 'Soup, Pie', 'And another method answers, with a list.', { tone: 'good' }],
      [[22, 13], 2, 'From 12 to 2', 'The opening hours never changed. Without a version, the method is there for everybody.'],
    ),
    task: 'Version 1 of `GET /trips/{id}` gives an `OldTrip` with the price as text, such as `"24.50"`. Version 2 gives a `NewTrip`. `GET /trips/{id}/stops` is the same for all. Then announce the end of version 1 with a bean of the type `ApiVersionDeprecationHandler`: old since 1 January 2027, gone from 1 July 2027.',
    given: [file('Trips.java', `/** Inside, there's only this one form. */
record Trip(int id, String train, int cents, String currency, List<String> stops) {}

/** What version 1 promised. */
record OldTrip(String train, String price) {}

/** What version 2 promises. */
record NewTrip(String train, int cents, String currency) {}

@Component
class Trips {
  private final List<Trip> all = List.of(
      new Trip(1, "NL7", 2450, "EUR", List.of("Calder", "Rye")),
      new Trip(2, "NL12", 9905, "CHF", List.of("Rye", "Basel", "Milan")));

  Trip find(int id) {
    return all.stream().filter(t -> t.id() == id).findFirst()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`), file('application.properties', `# The version of our answers stands in this header
spring.mvc.apiversion.use.header=X-Api-Version
# The first app didn't know about versions, so it says nothing
spring.mvc.apiversion.default=1
`)],
    starter: `@RestController
@RequestMapping("/trips/{id}")
class TripController {
  private final Trips trips;

  TripController(Trips trips) {
    this.trips = trips;
  }

  @GetMapping
  NewTrip trip(@PathVariable int id) {
    Trip trip = trips.find(id);
    return new NewTrip(trip.train(), trip.cents(), trip.currency());
  }

  @GetMapping("/stops")
  List<String> stops(@PathVariable int id) {
    return trips.find(id).stops();
  }
}
`,
    solution: `@RestController
@RequestMapping("/trips/{id}")
class TripController {
  private final Trips trips;

  TripController(Trips trips) {
    this.trips = trips;
  }

  @GetMapping(version = "1")
  OldTrip oldTrip(@PathVariable int id) {
    Trip trip = trips.find(id);
    return new OldTrip(trip.train(), "%d.%02d".formatted(trip.cents() / 100, trip.cents() % 100));
  }

  @GetMapping(version = "2")
  NewTrip trip(@PathVariable int id) {
    Trip trip = trips.find(id);
    return new NewTrip(trip.train(), trip.cents(), trip.currency());
  }

  @GetMapping("/stops")
  List<String> stops(@PathVariable int id) {
    return trips.find(id).stops();
  }
}

@Configuration
class OldVersions {
  @Bean
  ApiVersionDeprecationHandler farewell() {
    var farewell = new StandardApiVersionDeprecationHandler();
    farewell.configureVersion("1")
        .setDeprecationDate(ZonedDateTime.parse("2027-01-01T00:00:00Z"))
        .setSunsetDate(ZonedDateTime.parse("2027-07-01T00:00:00Z"));
    return farewell;
  }
}
`,
    tests: [
      telling('Last year’s app sends no version at all.', asks('Old phones get what they know', ['GET /trips/1', { body: { train: 'NL7', price: '24.50' } }], ['GET /trips/2', { body: { train: 'NL12', price: '99.05' } }])),
      asks('New ones get the new form', ['GET /trips/2', { headers: { 'X-Api-Version': '2' }, body: { train: 'NL12', cents: 9905, currency: 'CHF' } }]),
      asks('What hasn’t changed is there for both', ['GET /trips/2/stops', { headers: { 'X-Api-Version': '1' }, body: ['Rye', 'Basel', 'Milan'] }], ['GET /trips/2/stops', { headers: { 'X-Api-Version': '2' }, body: ['Rye', 'Basel', 'Milan'] }]),
      asks('A version that doesn’t exist', ['GET /trips/1', { headers: { 'X-Api-Version': '7' }, status: 400 }]),
      asks('Version 1 says that it’s going', ['GET /trips/1', { that: bye('@1798761600', 'Thu, 01 Jul 2027 00:00:00 GMT') }], ['GET /trips/1', { headers: { 'X-Api-Version': '2' }, that: bye(undefined, undefined) }]),
    ],
    hints: ['Two methods with the same path: `@GetMapping(version = "1") OldTrip oldTrip(…)` and `@GetMapping(version = "2") NewTrip trip(…)`. The stops stay without a version.', 'The price as text: `"%d.%02d".formatted(trip.cents() / 100, trip.cents() % 100)`. With `%02d`, 5 cents become `05`.', 'In a `@Configuration`: a `@Bean` that makes a `new StandardApiVersionDeprecationHandler()` and says `configureVersion("1").setDeprecationDate(ZonedDateTime.parse("2027-01-01T00:00:00Z")).setSunsetDate(…)`.'],
    takeaway: 'An answer is a promise. Add whatever you like, but if you have to break something, make a new version, and say goodbye to the old one with a date.',
    used: 'GitHub reads its version from a header, too, with a date as its name: `X-GitHub-Api-Version: 2022-11-28`. The old ones keep working for at least two years.',
  },

  'spring-relay': {
    mode: 'write', file: 'desk/Relay.java', services: ['desk'], peers: ['berths', 'fares'],
    story: 'Your filter gives each request a number, and at your desk, that works very well. But now somebody complains, and the mistake is at the berths office. Its log has nine thousand lines from the same minute, and none of them knows a number. The two of you compare clock times by phone. The clocks differ by four seconds.',
    learn: [
      'The number has to travel along. Each call to a neighbour needs the header `X-Request-Id`, with the number of the request that it’s for. The neighbour has the same filter, keeps the number, and passes it on in turn.',
      'You could write it into every call. And forget it in the next. Better: a `ClientHttpRequestInterceptor` stands at the exit and sees every question of a `RestClient`, just as a filter sees every request at the entrance.',
      'It gets the request, its body, and `next`. With `next.execute(request, body)` the question goes out. Before it, you can change the headers. After it, you know the status and how long it took.',
      'With a `RestClientCustomizer`, it’s there for all of them: Spring calls it for each `RestClient.Builder` that it hands out, and also for the clients behind your HTTP interfaces. Not for `RestClient.create()`, though. That one is made without Spring.',
    ],
    exampleIn: {
      file: 'desk/Polite.java',
      peers: { weather: { 'GET /sky': ({ headers }) => `${headers['x-from'] ?? 'Somebody'} asks, and it’s sunny` } },
    },
    example: `/** Says at every neighbour who's asking. */
@Component
class Polite implements ClientHttpRequestInterceptor {
  @Override
  public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution next) throws IOException {
    request.getHeaders().set("X-From", "desk");
    ClientHttpResponse response = next.execute(request, body);
    System.out.println(request.getMethod() + " " + request.getURI().getPath() + ": " + response.getStatusCode().value());
    return response;
  }
}

@Configuration
class Phones {
  @Bean
  RestClientCustomizer politePhones(Polite polite) {
    return builder -> builder.requestInterceptor(polite);
  }
}

@RestController
class Window {
  private final RestClient weather;

  Window(RestClient.Builder builder, @Value("\${WEATHER_URL}") String url) {
    this.weather = builder.baseUrl(url).build();
  }

  @GetMapping("/window")
  String look() {
    return weather.get().uri("/sky").retrieve().body(String.class);
  }
}

// GET /window`,
    visual: talk(['desk', 'weather'],
      [[15, 16, 17], 'Spring calls this for every builder that it hands out. So each `RestClient` gets the interceptor.'],
      [31, 'This line knows nothing about it. It only wants to know the weather.'],
      [6, 'On its way out, the question passes the interceptor, and gets one more header.'],
      [7, 'Now it goes out.', 'desk -> weather: GET /sky, X-From: desk'],
      [[8, 9], 'The answer comes by here, too. So this is a good place for a line in the log.', 'desk <- weather: 200'],
    ),
    task: 'Write the interceptor `Relay`. It takes the number from the MDC (`MDC.get("request")`) and sends it along as `X-Request-Id`. If there’s none, as in a job at night, it adds no header at all. After each call, it writes one line to the log, at the level `info`: method, address, status, and how many milliseconds it took. Then make sure that every `RestClient` in this app has it.',
    given: [file('desk/Desk.java', `record Offer(int freeBeds, int cents) {}

/** What the fares office can do, as an interface. */
interface Fares {
  @GetExchange("/fares/{train}")
  Integer of(@PathVariable String train);
}

@Configuration
@ImportHttpServices(group = "fares", types = Fares.class)
class Neighbours {}

@RestController
class Desk {
  private final RestClient berths;
  private final Fares fares;

  Desk(RestClient.Builder builder, @Value("\${BERTHS_URL}") String url, Fares fares) {
    this.berths = builder.baseUrl(url).build();
    this.fares = fares;
  }

  /** The second path is for the job that runs at night. It has no number. */
  @GetMapping({"/offers/{train}", "/night/{train}"})
  Offer offer(@PathVariable String train) {
    Integer free = berths.get().uri("/trains/{train}/free", train).retrieve().body(Integer.class);
    return new Offer(free, fares.of(train));
  }
}
`), file('desk/RequestIdFilter.java', `/** You know this one: each request gets a number, or keeps the one it has. */
@Component
class RequestIdFilter extends OncePerRequestFilter {

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return request.getRequestURI().startsWith("/night");
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String id = request.getHeader("X-Request-Id");
    if (id == null || !id.matches("[A-Za-z0-9-]{1,40}")) {
      id = UUID.randomUUID().toString();
    }
    response.setHeader("X-Request-Id", id);
    MDC.put("request", id);
    try {
      chain.doFilter(request, response);
    } finally {
      MDC.clear();
    }
  }
}
`), file('desk/application.properties', `logging.pattern.level=%5p [%X{request:-}]
spring.http.serviceclient.fares.base-url=\${FARES_URL}
`)],
    starter: `@Component
class Relay implements ClientHttpRequestInterceptor {
  private static final Logger log = LoggerFactory.getLogger(Relay.class);

  @Override
  public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution next) throws IOException {
    return next.execute(request, body);
  }
}
`,
    solution: `@Component
class Relay implements ClientHttpRequestInterceptor {
  private static final Logger log = LoggerFactory.getLogger(Relay.class);

  @Override
  public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution next) throws IOException {
    String id = MDC.get("request");
    if (id != null) {
      request.getHeaders().set("X-Request-Id", id);
    }
    long start = System.currentTimeMillis();
    ClientHttpResponse response = next.execute(request, body);
    long millis = System.currentTimeMillis() - start;
    log.info("{} {}: {} in {} ms", request.getMethod(), request.getURI(), response.getStatusCode().value(), millis);
    return response;
  }
}

@Configuration
class Phones {
  @Bean
  RestClientCustomizer relaysTheNumber(Relay relay) {
    return builder -> builder.requestInterceptor(relay);
  }
}
`,
    tests: [
      telling('A request comes with the number ida-7.', among('The number goes along to the berths office', OFFERS(), [['GET /offers/NL7', { headers: { 'X-Request-Id': 'ida-7' }, body: { freeBeds: 12, cents: 2450 } }], numbers('berths', 'ida-7')])),
      among('The interface to the fares office does it, too', OFFERS(), [['GET /offers/NL7', { headers: { 'X-Request-Id': 'ida-7' } }], numbers('fares', 'ida-7')]),
      telling('Two requests without a number. The filter makes one for each.', among('Each request has its own number, and all neighbours hear the same', OFFERS(), [['GET /offers/NL7', {}], ['GET /offers/NL8', {}], sameForBoth])),
      telling('The job at night doesn’t come through the filter.', among('Without a number, there’s no header', OFFERS(), [['GET /offers/NL7', { headers: { 'X-Request-Id': 'ida-7' } }], ['GET /night/NL7', {}], numbers('berths', 'ida-7', undefined)])),
      { ...among('Each call leaves a line in the log', OFFERS(), [['GET /offers/NL7', { headers: { 'X-Request-Id': 'ida-7' } }], t => (['berths', 'fares'].every(who => t.logs.some(l => l.level === 'log' && l.text.startsWith('[ida-7]') && ['GET', who, 'NL7', '200'].every(x => l.text.includes(x)))) ? null : 'For each of the two calls, there should be a line in the log with GET, the address and the status 200.')]), hereOnly: true },
    ],
    hints: ['Before the call: `String id = MDC.get("request");`, and if it isn’t `null`, `request.getHeaders().set("X-Request-Id", id);`.', 'For the log: note `System.currentTimeMillis()` before, keep the answer in a variable, then `log.info("{} {}: {} in {} ms", request.getMethod(), request.getURI(), response.getStatusCode().value(), …)`, and give the answer back.', 'To have it everywhere: a `@Configuration` with `@Bean RestClientCustomizer relaysTheNumber(Relay relay) { return builder -> builder.requestInterceptor(relay); }`.'],
    takeaway: 'What every call needs belongs at the exit, not into every call. One number then leads through all your services.',
    used: 'That’s called **tracing**. Tools such as Jaeger or Zipkin draw a picture of it: who asked whom, and who took how long. With `spring-boot-starter-opentelemetry`, Spring sends their header, `traceparent`, by itself.',
  },

  'spring-fault-storm': {
    mode: 'incident',
    home: 'counter',
    story: 'At eight, the fares office was restarted. It took twenty seconds. That was two hours ago, and it still isn’t back. Each time somebody switches it on, it lives for a second, and then falls over. It can answer 200 calls a second, and there are only 30 people a second at your counters. Yet it says that it gets eight hundred calls.',
    log: `2027-01-14T10:02:38.529Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.529Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.529Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 1 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 2 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 3 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Counter              : No quote for NL7, attempt 1 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.530Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 1 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Counter              : No quote for NL7, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 1 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 1 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 2 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.FaresLine            : The fares office can't answer, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Quotes               : No fare for NL7, attempt 3 of 3
2027-01-14T10:02:38.531Z  WARN [ida-7] 1 --- [nio-8080-exec-2] com.example.counter.Counter              : No quote for NL7, attempt 3 of 3`,
    alarm: [['POST /office/down'], ['GET /price/NL7', null, { 'X-Request-Id': 'ida-7' }]],
    find: {
      ask: 'This is everything in the log about **one** person who wanted **one** price: 39 lines. Three tries would be fine. Click the line after which it should have been over, but somebody starts all over again.',
      line: 4,
      leads: 35,
      right: 'Yes. `FaresLine` has tried three times and given up. Then `Quotes` says “attempt 1 of 3”, and sends it off again, for another three. And around that, there’s the counter, which does the same.',
      wrong: {
        '1-3': 'The phone line tries three times. That’s sensible, and after the third time, it gives up. So why does it go on? Read the next line.',
        '5-7': 'The same three tries once more. But who has asked for them? Look at the line above.',
        8: 'The right class! But this is already its second attempt. Where did it begin?',
        12: 'The right class! But this is already its third attempt. Where did it begin?',
        '9-11': 'Three tries for the third time. Who keeps asking for them?',
        13: 'Good eye: that’s even a third class that repeats, around the other two. But somebody has started over before that. Look further up.',
        '14-25': 'It’s the whole thing again, all thirteen lines. The reason is in the first few already.',
        26: 'The counter, for the second time. But somebody has started over long before that. Look at the first few lines.',
        '27-39': 'And the whole thing for the third time. Now count the lines of `FaresLine`: 27 calls, for one person. The reason is in the first few lines already.',
      },
      otherwise: 'Watch the names of the classes. `FaresLine` counts to three. Which line comes right after that?',
    },
    learn: [
      'Everybody here has done something sensible: a network can hiccup, so try three times. But they stand **behind each other**. The counter tries three times, and for each of these, the quotes try three times, and for each of those, the line does. That’s 3 × 3 × 3 = 27 calls for one person.',
      'As long as all goes well, nobody sees it. It’s only when somebody stumbles that everybody pushes. 30 people a second become 810 calls, and the office can do 200. So it’s the help that keeps it on the ground, long after the first trouble is gone. This is a **retry storm**.',
      '**Only one place repeats**, and it’s the one next to the neighbour. It knows what may be repeated, and what has happened. All the others just pass the exception on.',
      'And it doesn’t repeat at once. After a hiccup of 200 ms, three tries within 5 ms are one try. So wait, longer each time, and add a bit of chance: otherwise all who failed together come back together. In Spring: `@Retryable(delay = 200, multiplier = 2, jitter = 50)`.',
      'Never repeat a “no”. A 404 stays a 404, and a 400 doesn’t get better. Only what passes by itself is worth a second try: 503, 429, or no answer at all.',
      'And if the neighbour is really down, even one repeat is one too many. That’s what the fuse is for, a few stops back.',
    ],
    errors: [
      { name: 'ResourceAccessException', says: 'org.springframework.web.client.ResourceAccessException: I/O error on GET request for "http://fares:8080/fares": null', means: 'There was no answer at all. Look at the cause: `ConnectException` means that nobody is there, `HttpTimeoutException` that it took longer than your limit.', fix: 'Does the address in the settings belong to a service that runs? If it’s only too slow: decide whether you can do without it, before you raise the limit.' },
      { name: 'UnknownContentTypeException', says: 'org.springframework.web.client.UnknownContentTypeException: Could not extract response: no suitable HttpMessageConverter found for response type [class Fare] and content type [text/html]', means: 'You wanted JSON, but got a web page. Mostly it’s an error page of something in between, or a login page. The status was 200, so nobody noticed.', fix: 'Ask with `curl -i` for the same address, and read what comes. Often, the path is wrong, or a key is missing.' },
      { name: 'Error while extracting response', says: 'org.springframework.web.client.RestClientException: Error while extracting response for type [Fare] and content type [application/json]', means: 'It was JSON, but it doesn’t fit your record: a text where you wanted a number, or a list where you wanted one thing. The neighbour has changed something.', fix: 'The cause names the field. Talk to the others: a change like this needs a new version. And let a test of yours read a real answer of theirs.' },
      { name: 'URI with undefined scheme', says: 'java.lang.IllegalArgumentException: URI with undefined scheme', means: 'The address has no `http://` in front. Mostly, the `baseUrl` is missing, so that only the path was left.', fix: 'Is the setting there, and has the client got it? For an HTTP interface, it’s `spring.http.serviceclient.<group>.base-url`, with the right name of the group.' },
      { name: 'TooManyRequests', says: 'org.springframework.web.client.HttpClientErrorException$TooManyRequests: 429 Too Many Requests: [no body]', means: 'You’ve asked too often, and the other side protects itself. That’s your mistake, not theirs.', fix: 'Respect the header `Retry-After`. Then look for the reason: a loop, a missing cache, or several places that repeat, one behind the other.' },
    ],
    task: 'Repair `Counter.java`. For one person, the office gets three calls at most, however bad things are. A single hiccup must still go unnoticed. And between two tries, there’s a pause of at least 100 ms.',
    file: 'Counter.java',
    starter: `/** The counter. Nobody should have to see an error, so it tries three times. */
@RestController
class Counter {
  private static final Logger log = LoggerFactory.getLogger(Counter.class);
  private final Quotes quotes;

  Counter(Quotes quotes) {
    this.quotes = quotes;
  }

  @GetMapping("/price/{train}")
  int price(@PathVariable String train) {
    for (int attempt = 1; ; attempt++) {
      try {
        return quotes.of(train);
      } catch (OfficeDown e) {
        log.warn("No quote for {}, attempt {} of 3", train, attempt);
        if (attempt == 3) throw e;
      }
    }
  }
}

/** The fare, and our fee of 1.50. Calls can go wrong, so it tries three times. */
@Service
class Quotes {
  private static final Logger log = LoggerFactory.getLogger(Quotes.class);
  private final FaresLine line;

  Quotes(FaresLine line) {
    this.line = line;
  }

  int of(String train) {
    for (int attempt = 1; ; attempt++) {
      try {
        return line.ask(train) + 150;
      } catch (OfficeDown e) {
        log.warn("No fare for {}, attempt {} of 3", train, attempt);
        if (attempt == 3) throw e;
      }
    }
  }
}

/** The phone line to the fares office. Lines can crackle, so it tries three times. */
@Component
class FaresLine {
  private static final Logger log = LoggerFactory.getLogger(FaresLine.class);
  private final FaresOffice office;

  FaresLine(FaresOffice office) {
    this.office = office;
  }

  int ask(String train) {
    for (int attempt = 1; ; attempt++) {
      try {
        return office.fareOf(train);
      } catch (OfficeDown e) {
        log.warn("{}, attempt {} of 3", e.getMessage(), attempt);
        if (attempt == 3) throw e;
      }
    }
  }
}
`,
    solution: `/** The counter. It passes on what it hears. */
@RestController
class Counter {
  private final Quotes quotes;

  Counter(Quotes quotes) {
    this.quotes = quotes;
  }

  @GetMapping("/price/{train}")
  int price(@PathVariable String train) {
    return quotes.of(train);
  }
}

/** The fare, and our fee of 1.50. */
@Service
class Quotes {
  private final FaresLine line;

  Quotes(FaresLine line) {
    this.line = line;
  }

  int of(String train) {
    return line.ask(train) + 150;
  }
}

/** The phone line to the fares office. Only here, somebody tries again, and takes a breath before it. */
@Component
class FaresLine {
  private final FaresOffice office;

  FaresLine(FaresOffice office) {
    this.office = office;
  }

  @Retryable(includes = OfficeDown.class, maxRetries = 2, delay = 200, multiplier = 2, jitter = 50)
  int ask(String train) {
    return office.fareOf(train);
  }
}

@Configuration
@EnableResilientMethods
class Resilience {}
`,
    given: [file('FaresOffice.java', `/** The office is there, but it can't answer right now. That passes. */
class OfficeDown extends RuntimeException {
  OfficeDown() { super("The fares office can't answer"); }
}

/** The office has answered: there's no such train. That doesn't pass. */
class NoSuchTrain extends RuntimeException {
  NoSuchTrain(String train) { super("There's no train " + train); }
}

/** Plays the fares office, and counts how often it's called. */
@Component
class FaresOffice {
  private final AtomicInteger calls = new AtomicInteger();
  private final AtomicInteger failures = new AtomicInteger();

  int fareOf(String train) {
    calls.incrementAndGet();
    if (!train.startsWith("NL")) {
      throw new NoSuchTrain(train);
    }
    if (failures.getAndUpdate(n -> Math.max(0, n - 1)) > 0) {
      throw new OfficeDown();
    }
    return 2450;
  }

  void failNext(int times) { failures.set(times); }
  int calls() { return calls.get(); }
}

@RestController
class OfficeController {
  private final FaresOffice office;

  OfficeController(FaresOffice office) { this.office = office; }

  @PostMapping("/office/down")
  void down() { office.failNext(1_000_000); }

  @PostMapping("/office/up")
  void up() { office.failNext(0); }

  @PostMapping("/office/hiccup")
  void hiccup() { office.failNext(1); }

  @GetMapping("/office/calls")
  int calls() { return office.calls(); }
}

@RestControllerAdvice
class Troubles {
  @ExceptionHandler(OfficeDown.class)
  ResponseEntity<String> down(OfficeDown e) {
    return ResponseEntity.status(503).header("Retry-After", "30").body(e.getMessage());
  }

  @ExceptionHandler(NoSuchTrain.class)
  ResponseEntity<String> none(NoSuchTrain e) {
    return ResponseEntity.status(404).body(e.getMessage());
  }
}
`), file('RequestIdFilter.java', `@Component
class RequestIdFilter extends OncePerRequestFilter {

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String id = request.getHeader("X-Request-Id");
    MDC.put("request", id == null ? UUID.randomUUID().toString() : id);
    try {
      chain.doFilter(request, response);
    } finally {
      MDC.clear();
    }
  }
}
`), file('application.properties', 'logging.pattern.level=%5p [%X{request:-}]\n')],
    tests: [
      asks('On a normal day, one call is enough', ['GET /price/NL7', { body: 2600 }], ['GET /office/calls', { body: 1 }]),
      telling('The office is down, and one person wants a price.', asks('One person, three calls at most', ['POST /office/down', {}], ['GET /price/NL7', { status: 503 }], ['GET /office/calls', { that: r => (r.body <= 3 ? null : `For one person, the fares office was called ${r.body} times.`) }])),
      telling('The first call fails, the second would work.', asks('A hiccup goes unnoticed, after a breath', ['POST /office/hiccup', {}], ['GET /price/NL7', { body: 2600, that: r => (r.ms >= 100 ? null : `The second try came after ${Math.round(r.ms)} ms. That’s too soon to help.`) }], ['GET /office/calls', { body: 2 }])),
      asks('A “no” isn’t asked twice', ['GET /price/X1', { status: 404 }], ['GET /office/calls', { body: 1 }]),
      asks('When the office is back, there are prices again', ['POST /office/down', {}], ['GET /price/NL7', { status: 503 }], ['POST /office/up', {}], ['GET /price/NL7', { body: 2600 }]),
    ],
    hints: ['Count the lines of `FaresLine` for this one request. Then look at which classes have a loop around their call.', 'Take the loops out of `Counter` and `Quotes`. They only call, and let the exception fly on.', 'In `FaresLine`, `@Retryable(includes = OfficeDown.class, maxRetries = 2, delay = 200, multiplier = 2, jitter = 50)` takes the place of the loop. It has to be switched on with `@EnableResilientMethods` on a `@Configuration` class.'],
    takeaway: 'Three tries behind three tries behind three tries are 27. Repeat in one place only, with a pause, and only what passes by itself.',
    after: {
      first: 'Compare two numbers: how many requests come in, and how many go out to the neighbour. If far more go out, somebody is repeating. To let it get up again, switch off the repeats, or let in only a part of the callers for a while.',
      never: 'One place repeats, at most twice, with growing pauses and some chance. A fuse in front of it stops even that if the neighbour stays down. And a lamp on the number of repeats: it should be close to zero.',
    },
  },
}

export default { lessons, build, test }
