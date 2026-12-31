// The test of module 11.
import { ask, asks, gives, telling } from '../../checks.js'
import { file, logged, refuses } from './parts.js'

const PAGE = 'GET /actuator/prometheus'
/** A line on the page with the numbers. */
const shows = (series, want) => ({ that: ({ body }) => { const line = String(body).split('\n').find(l => l.startsWith(`${series} `)); return Number(line?.split(' ').at(-1)) === want ? null : `There should be ${series} ${want}.0, but there’s ${line ?? 'no such line'}` } })
const image = (name, given, run) => ({ name, given, hereOnly: true, run })

export default {
  questions: [
    ask('Which line helps most at three in the morning?', ['`Booking 4711: payment refused, 42.00`', '`error!!!`', '`here 2`', '`Booking failed for ada@example.com, card 5100-1111`'], 'It says what happened, and to which booking. The last one does too, but it gives away private things.'),
    ask('Which level fits “a customer typed a wrong password”?', ['`info` or `warn`: it’s normal, and handled', '`error`: somebody must get up', '`debug`: nobody may know', 'It should stop the app'], 'If every wrong password were an `error`, nobody would notice the real ones.'),
    ask('There are two requests at the same time. In the log, their lines are mixed. How do you find out which ones belong together?', ['Each request gets a number at the door, and every line shows it', 'You look at the times', 'You only let one request in at a time', 'You give every class a log of its own'], 'A filter puts the number into the `MDC`, and the pattern of the log prints it. If it also goes to the next service, you can follow a request through all of them.'),
    ask('Why does `MDC.clear()` stand in a `finally`?', ['The thread is used again, and the next request would carry the old number', 'Otherwise, the memory runs full', 'The log is only written at that point', 'So that the number is written at the end of the line'], 'Threads come back from the pool with everything that was stuck to them. And in a `finally`, it also happens if something goes wrong.'),
    ask('In production, somebody forgets to set `TICKET_PRICE`. What happens?', ['The app starts, and every ticket costs nothing', 'The app doesn’t start', 'The price is empty', 'Spring asks for the price at the first request'], 'What stands behind the colon is taken if there’s nothing else, and nobody hears about it. For a setting that has to be there, leave it out, or let a `@Positive` guard it.', 'ticket.price=${TICKET_PRICE:0}'),
    ask('`ferry.places` is 4 in `application.properties`, 8 in `application-prod.properties`, and the machine has `FERRY_PLACES=12`. The profile `prod` is active. How many places are there?', ['12', '8', '4', 'The app doesn’t start'], 'First the usual file, then the one of the profile, and the machine has the last word. That’s how the same jar runs everywhere.'),
    ask('Two beans send text messages: one with `@Profile("prod")`, the other with `@Profile("!prod")`. Somebody starts the app with the profile `test`. Who’s there?', ['Only the second one', 'Only the first one', 'Both of them', 'None of them, so the app doesn’t start'], '`!prod` is true for everything that isn’t `prod`: for `test`, and also if there’s no profile at all.'),
    ask('The database is away for ten minutes. The liveness address says `DOWN` because of it. What does the platform do?', ['It starts all copies again and again, and that helps nobody', 'It starts the database again', 'It waits for ten minutes', 'It only sends no more requests'], 'Not alive means: throw me away and take a new one. The new one has no database either. What others do belongs into readiness, if at all.'),
    ask('After the start, an app needs 40 seconds to load its timetable. Until then, it can’t answer anything. Who has to say so?', ['Readiness: it’s alive, but not ready yet', 'Liveness: it’s not alive yet', 'Both of them', 'Nobody, the first ones have to wait'], 'Not ready means: send me nobody for now. With liveness, it would be started again after 30 seconds, and never get to the end.'),
    ask('What will become of this counter in a shop with a million customers?', ['A million numbers, in the app and in the monitoring', 'One number that goes up to a million', 'It’s refused, because a label can’t be a number', 'It only keeps the last customer'], 'Each value of a label makes a number of its own, and none of them ever goes away. Who it was belongs into the log.', 'registry.counter("orders", "customer", customerId).increment();'),
    ask('A counter was read four times: 100, 120, 5, 8. How many were counted since the first time?', ['28', 'Minus 92', '8', '108'], 'Between 120 and 5, the app was started again, and its counter began from zero. So it’s 20, then 5, then 3.'),
    ask('99 people wait for 0.1 seconds, and one for 30. Which number tells you that something’s wrong?', ['The p99.5 or the longest time', 'The median', 'The p95', 'How many requests there are per second'], 'Half of them, and even 95 %, are perfectly happy. The average would be 0.4 seconds, which nobody has waited for at all.'),
    ask('A container has ended with the code 137. What does that say?', ['Somebody has killed it, often because it wanted more memory than it may have', 'The app has ended normally', 'It couldn’t find the jar', 'Its port was taken'], '137 is 128 + 9, and 9 is the signal that nobody can ignore. If the app ends by itself after a polite `docker stop`, it’s 143.'),
    ask('With this `Dockerfile`, a build takes a minute, even if only one letter in one class has changed. Why?', ['`COPY . .` has changed, so everything after it runs again', 'Maven always fetches everything', 'Docker never keeps anything', '`WORKDIR` stands in the wrong place'], 'Docker keeps each layer until something below it changes. So first copy only the `pom.xml` and fetch the libraries, and then copy the code.', 'FROM maven:3.9-eclipse-temurin-21\nWORKDIR /build\nCOPY . .\nRUN mvn -B dependency:go-offline\nRUN mvn -B package'),
  ],
  tasks: [
    { name: 'A useful log', task: 'Make `GateService` log with a logger. When a gate opens, log `Gate 4 opened` at `info`. When it’s stuck, log `Gate 4 is stuck` at `error`. No other lines, and no staff code in the log.', starter: `@Service
class GateService {

  boolean open(int gate, String staffCode) {
    System.out.println("trying with " + staffCode);
    boolean stuck = gate == 13;
    return !stuck;
  }
}
`, solution: `@Service
class GateService {
  private static final Logger log = LoggerFactory.getLogger(GateService.class);

  boolean open(int gate, String staffCode) {
    boolean stuck = gate == 13;
    if (stuck) {
      log.error("Gate {} is stuck", gate);
    } else {
      log.info("Gate {} opened", gate);
    }
    return !stuck;
  }
}
`, given: [file('GateController.java', `@RestController
class GateController {
  private final GateService gates;

  GateController(GateService gates) {
    this.gates = gates;
  }

  @PostMapping("/gates/{gate}")
  boolean open(@PathVariable int gate, @RequestParam String code) {
    return gates.open(gate, code);
  }
}
`)], tests: [logged('Gate 4 opened, at info', [['POST /gates/4?code=s3cret', { body: true }]], logs => (logs.some(l => l.level === 'log' && l.text === 'Gate 4 opened') ? null : 'The log should have the line “Gate 4 opened”')), logged('Gate 13 is stuck, at error', [['POST /gates/13?code=s3cret', { body: false }]], logs => (logs.some(l => l.level === 'error' && l.text === 'Gate 13 is stuck') ? null : 'The log should have the line “Gate 13 is stuck”, at the level error')), logged('One line for each try, and nothing secret', [['POST /gates/4?code=s3cret', { body: true }], ['POST /gates/5?code=s3cret', { body: true }]], logs => (logs.some(l => /s3cret/.test(l.text)) ? 'The staff code is in the log' : logs.length === 2 ? null : `There should be 2 lines in the log, but there are ${logs.length}`)), { ...gives('Gates still open', 'POST /gates/4?code=x', true), run: async t => { await gives('Gates still open', 'POST /gates/4?code=x', true).run(t); if (t.logs && !t.logs.length) throw new Error('It opens, but nothing is in the log') } }] },
    {
      name: 'The settings of a bike courier', task: 'Make `CourierSettings` strict. `city` has to be there, and not empty. `maxKilos` is at least 1 and at most 30, and 20 if nobody says anything. `slot` says how long a delivery may take, and is 2 hours if nobody says anything. With wrong settings, the app doesn’t start.',
      starter: '@ConfigurationProperties("courier")\nrecord CourierSettings(String city, int maxKilos, Duration slot) {}\n',
      solution: '@Validated\n@ConfigurationProperties("courier")\nrecord CourierSettings(\n    @NotBlank String city,\n    @Min(1) @Max(30) @DefaultValue("20") int maxKilos,\n    @DefaultValue("2h") Duration slot) {}\n',
      given: [file('CourierController.java', `@Configuration
@ConfigurationPropertiesScan
class CourierConfig {}

@RestController
class CourierController {
  private final CourierSettings settings;

  CourierController(CourierSettings settings) {
    this.settings = settings;
  }

  @GetMapping("/courier")
  CourierSettings settings() {
    return settings;
  }
}
`), file('application.properties', 'courier.city=Calder\n')],
      tests: [
        gives('What nobody has said', 'GET /courier', { city: 'Calder', maxKilos: 20, slot: 'PT2H' }),
        { ...gives('What the machine says', 'GET /courier', { city: 'Calder', maxKilos: 30, slot: 'PT45M' }), settings: { 'courier.max-kilos': '30', 'courier.slot': '45m' } },
        refuses('Without a city, it doesn’t start', { 'courier.city': ' ' }, /city/),
        refuses('Nobody carries 31 kilos on a bike', { 'courier.max-kilos': '31' }, /max-?kilos/i),
        refuses('And 0 kilos isn’t a job', { 'courier.max-kilos': '0' }, /max-?kilos/i),
      ],
    },
    {
      name: 'Nobody pays for a test', task: 'In production, `PaidSms` sends real text messages, for 9 cents each. Everywhere else, nobody should pay, but the app has no `Sms` there, and doesn’t start. Write `SmsDiary`: it’s there everywhere **but** in `prod`, writes down each message as `number: text`, and costs 0 cents. `DiaryController` shows the diary at `GET /diary`, and isn’t there in `prod` either.',
      starter: `class SmsDiary {

}

@RestController
class DiaryController {

}
`,
      solution: `@Component
@Profile("!prod")
class SmsDiary implements Sms {
  private final List<String> messages = new CopyOnWriteArrayList<>();

  @Override
  public int send(String number, String text) {
    messages.add(number + ": " + text);
    return 0;
  }

  List<String> messages() {
    return messages;
  }
}

@RestController
@Profile("!prod")
class DiaryController {
  private final SmsDiary diary;

  DiaryController(SmsDiary diary) {
    this.diary = diary;
  }

  @GetMapping("/diary")
  List<String> diary() {
    return diary.messages();
  }
}
`,
      given: [file('Sms.java', `interface Sms {
  /** Gives back what it has cost, in cents. */
  int send(String number, String text);
}

/** Really sends it, and that costs real money. */
@Component
@Profile("prod")
class PaidSms implements Sms {

  @Override
  public int send(String number, String text) {
    return 9;
  }
}
`), file('StormController.java', `@RestController
class StormController {
  private final Sms sms;

  StormController(Sms sms) {
    this.sms = sms;
  }

  @PostMapping("/storm")
  String storm(@RequestBody List<String> numbers) {
    int cents = 0;
    for (String number : numbers) {
      cents += sms.send(number, "A storm is coming");
    }
    return numbers.size() + " messages, " + cents + " cents";
  }
}
`)],
      tests: [
        asks('At home, it costs nothing', ['POST /storm', { send: ['0171', '0172'], body: '2 messages, 0 cents' }], ['GET /diary', { body: ['0171: A storm is coming', '0172: A storm is coming'] }]),
        { ...asks('In production, it’s the real thing', ['POST /storm', { send: ['0171', '0172'], body: '2 messages, 18 cents' }]), settings: { 'spring.profiles.active': 'prod' } },
        { ...asks('In production, nobody can read the diary', ['GET /diary', { status: 404 }]), settings: { 'spring.profiles.active': 'prod' } },
        { ...asks('With the profile test, it’s like at home', ['POST /storm', { send: ['0173'], body: '1 messages, 0 cents' }], ['GET /diary', { body: ['0173: A storm is coming'] }]), settings: { 'spring.profiles.active': 'test' } },
      ],
    },
    {
      name: 'How is the kitchen?', task: 'Write the part `kitchen` for the health of a restaurant. If the kitchen is closed, it’s `OUT_OF_SERVICE`. If it’s open, but more than 20 orders are waiting, it’s `DOWN`. Otherwise it’s `UP`. In all three cases, `waiting` says how many orders there are.',
      starter: `@Component
class KitchenHealthIndicator implements HealthIndicator {
  private final Kitchen kitchen;

  KitchenHealthIndicator(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @Override
  public Health health() {
    return Health.up().build();
  }
}
`,
      solution: `@Component
class KitchenHealthIndicator implements HealthIndicator {
  private final Kitchen kitchen;

  KitchenHealthIndicator(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @Override
  public Health health() {
    int waiting = kitchen.waiting();
    Health.Builder health = !kitchen.isOpen() ? Health.outOfService() : waiting > 20 ? Health.down() : Health.up();
    return health.withDetail("waiting", waiting).build();
  }
}
`,
      given: [file('Kitchen.java', `@Service
class Kitchen {
  private volatile boolean open = true;
  private volatile int waiting = 3;

  boolean isOpen() { return open; }

  int waiting() { return waiting; }

  void set(boolean open, int waiting) {
    this.open = open;
    this.waiting = waiting;
  }
}

@RestController
class KitchenController {
  private final Kitchen kitchen;

  KitchenController(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @PostMapping("/kitchen")
  void set(@RequestParam boolean open, @RequestParam int waiting) {
    kitchen.set(open, waiting);
  }
}
`), file('application.properties', 'management.endpoint.health.show-details=always\nmanagement.endpoint.health.group.readiness.include=readinessState,kitchen\nmanagement.endpoint.health.group.liveness.include=livenessState\n')],
      tests: [
        asks('Open, and three are waiting', ['GET /actuator/health', { has: { status: 'UP', components: { kitchen: { status: 'UP', details: { waiting: 3 } } } } }]),
        asks('21 are too many, 20 aren’t', ['POST /kitchen?open=true&waiting=21'], ['GET /actuator/health', { status: 503, has: { components: { kitchen: { status: 'DOWN', details: { waiting: 21 } } } } }], ['POST /kitchen?open=true&waiting=20'], ['GET /actuator/health', { has: { components: { kitchen: { status: 'UP', details: { waiting: 20 } } } } }]),
        asks('Closed is closed, however many are waiting', ['POST /kitchen?open=false&waiting=0'], ['GET /actuator/health', { status: 503, has: { components: { kitchen: { status: 'OUT_OF_SERVICE', details: { waiting: 0 } } } } }], ['POST /kitchen?open=false&waiting=50'], ['GET /actuator/health', { status: 503, has: { components: { kitchen: { status: 'OUT_OF_SERVICE', details: { waiting: 50 } } } } }]),
        asks('Closed isn’t dead', ['POST /kitchen?open=false&waiting=0'], ['GET /actuator/health/readiness', { status: 503 }], ['GET /actuator/health/liveness', {}]),
      ],
    },
    {
      name: 'The numbers of a night bus', task: 'A bus has 30 places. Show how many people are in it right now, as `bus.passengers`, and count how many had to stay behind, as `bus.left.behind`. This counter is there from the start, with a 0. `getOn(people)` lets in as many as fit, and gives back how many that were. `getOff(people)` lets them out.',
      starter: `@Service
class Bus {
  private static final int PLACES = 30;

  Bus(MeterRegistry registry) {
  }

  int getOn(int people) {
    return people;
  }

  void getOff(int people) {
  }
}
`,
      solution: `@Service
class Bus {
  private static final int PLACES = 30;
  private final AtomicInteger passengers;
  private final Counter leftBehind;

  Bus(MeterRegistry registry) {
    this.passengers = registry.gauge("bus.passengers", new AtomicInteger());
    this.leftBehind = registry.counter("bus.left.behind");
  }

  synchronized int getOn(int people) {
    int fit = Math.min(people, PLACES - passengers.get());
    passengers.addAndGet(fit);
    leftBehind.increment(people - fit);
    return fit;
  }

  synchronized void getOff(int people) {
    passengers.addAndGet(-people);
  }
}
`,
      given: [file('BusController.java', `@RestController
class BusController {
  private final Bus bus;

  BusController(Bus bus) {
    this.bus = bus;
  }

  @PostMapping("/on/{people}")
  int on(@PathVariable int people) {
    return bus.getOn(people);
  }

  @PostMapping("/off/{people}")
  void off(@PathVariable int people) {
    bus.getOff(people);
  }
}
`), file('application.properties', 'management.endpoints.web.exposure.include=health,prometheus\n')],
      tests: [
        asks('How many are in it right now?', ['POST /on/12', { body: 12 }], [PAGE, shows('bus_passengers', 12)], ['POST /off/5'], [PAGE, shows('bus_passengers', 7)]),
        asks('Whoever doesn’t fit is counted', ['POST /on/25', { body: 25 }], ['POST /on/8', { body: 5 }], ['POST /on/2', { body: 0 }], [PAGE, shows('bus_passengers', 30)], [PAGE, shows('bus_left_behind_total', 5)]),
        telling('An alarm on a number that doesn’t exist never rings.', asks('The counter is there before anybody needs it', [PAGE, shows('bus_left_behind_total', 0)], [PAGE, shows('bus_passengers', 0)])),
        asks('After the depot, everybody fits again', ['POST /on/30'], ['POST /off/30'], ['POST /on/3', { body: 3 }], [PAGE, shows('bus_passengers', 3)], [PAGE, shows('bus_left_behind_total', 0)]),
      ],
    },
    {
      name: 'The box of a bike courier', task: 'This `Dockerfile` has two stages already, and still nearly everything is wrong. Repair it. The box to ship has less than 600 MB, and only the jar of the app in it. A change in a class doesn’t fetch all libraries again. The app runs as somebody called `courier`, and hears when it should stop.', file: 'Dockerfile',
      starter: `FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY . .
RUN mvn -B package

FROM eclipse-temurin:21-jdk
WORKDIR /app
COPY --from=build /build .
CMD java -jar target/app.jar
`,
      solution: `FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src src
RUN mvn -B package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system courier
COPY --from=build /build/target/app.jar .
USER courier
ENTRYPOINT ["java", "-jar", "app.jar"]
`,
      tests: [
        image('It’s small, and only has the jar in it', 'What’s in the last box, after everything is built.', ({ docker, assert }) => {
          const box = docker.build()
          box.run()
          assert.ok(box.size < 600, `The image has ${box.size} MB. To run a jar, the JRE is enough: FROM eclipse-temurin:21-jre`)
          assert.ok(!box.finds('src'), 'Your source code is still in there')
          assert.ok(!box.finds('.env'), 'The file .env with the password is still in there')
        }),
        image('A small change is quick', 'Somebody changes one class, and builds again.', ({ docker, assert }) => {
          docker.build()
          const { seconds, again } = docker.change('src/main/java/App.java')
          assert.ok(seconds < 60, `One changed class takes ${seconds} seconds, because all libraries are fetched again. This starts at “${again[0].text}”`)
        }),
        image('It doesn’t run as root', 'Who is it that runs the app?', ({ docker, assert }) => { assert.equal(docker.build().run().user, 'courier', 'the user in the box') }),
        image('It hears when it should stop', '`docker stop`: first a polite signal, and after ten seconds the end.', ({ docker, assert }) => { assert.ok(docker.build().run().stop().finished, 'The app never heard the signal, because a shell stands in front of it. After 10 seconds, it was killed. Start it with a list: ENTRYPOINT ["java", …]') }),
      ],
    },
  ],
}
