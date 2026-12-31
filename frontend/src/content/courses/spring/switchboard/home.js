// What Switchboard gets at home: a rush hour with real threads and real sockets, in which the offices hang up in the
// middle of a sentence, fall asleep, and book without telling anybody.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Make a few calls',
  code('curl -i http://localhost:8080/call/berths/trains/NL7'),
  'Do it three times, and look at `X-Line`: somebody else picks up each time. `GET /offices` shows who’s there, how many calls are open, and whose fuse is out. In the page, that’s the lamps.',
  '## Pull a plug',
  '`docker compose stop berths-1` lets the office say goodbye, and its line is gone at once. This way, nobody says goodbye:',
  code('docker compose kill berths-2'),
  'Keep calling meanwhile. Now and then, a call takes a moment longer, but none of them fails. After six seconds of silence, the board has understood.',
  '## Send in the canary',
  '`berths-3` has the new version. So far, it only helps out when nobody else is there. Now it gets ten passengers of a hundred:',
  code('curl -X PUT http://localhost:8080/offices/berths/canary -H "X-Board-Key: only-for-trying-out" -H "Content-Type: application/json" -d \'{"percent": 10}\''),
  'Whoever says who they are, in `X-Passenger`, always gets the same version.',
  '## An office of your own',
  'Any program can become an office, in any language. It only has to call the board every two seconds, with the key:',
  code('curl -X POST http://localhost:8080/lines -H "X-Board-Key: only-for-trying-out" -H "Content-Type: application/json" -d \'{"office": "weather", "name": "weather-1", "url": "http://192.168.0.7:9000", "version": 1}\''),
  'From then on, it’s there under `/call/weather/…`. If the weather is late, or down, or both, you know who takes care of that.',
]

export const HOME = [
  file('board/RushHourTest.java', `import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

/** Real threads, real sockets, and offices that misbehave on purpose. Nobody waits for long, and nothing is booked twice. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = {
    "board.key=night", "board.rate=100000", "board.burst=100000", "board.at-once=8", "board.failures=3", "board.rest=200ms", "board.silence=1h"})
class RushHourTest {
  @LocalServerPort private int port;
  @Autowired private Registry registry;
  @Autowired private Operator operator;

  private final HttpClient phone = HttpClient.newHttpClient();
  private final List<Office> open = new ArrayList<>();

  /** A small server of its own. It counts how many calls it gets, and how many are inside at the same time. */
  private class Office {
    private final AtomicInteger calls = new AtomicInteger();
    private final AtomicInteger inside = new AtomicInteger();
    private final AtomicInteger most = new AtomicInteger();
    private final HttpServer server;
    private final Line line;

    Office(String office, String name, HttpHandler manners) throws IOException {
      server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
      server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
      server.createContext("/", exchange -> {
        calls.incrementAndGet();
        most.accumulateAndGet(inside.incrementAndGet(), Math::max);
        try (exchange) {
          manners.handle(exchange);
        } finally {
          inside.decrementAndGet();
        }
      });
      server.start();
      line = new Line(office, name, "http://localhost:" + server.getAddress().getPort(), 1);
      registry.report(line);
      open.add(this);
    }
  }

  private static void say(HttpExchange exchange, int status, String text) throws IOException {
    byte[] bytes = text.getBytes();
    exchange.sendResponseHeaders(status, bytes.length);
    exchange.getResponseBody().write(bytes);
  }

  private static void sleep(int ms) {
    try {
      Thread.sleep(ms);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  /** One call, and how it went. */
  private record Call(int status, String text, long ms) {}

  private Call ring(String method, String path, String body) {
    long start = System.nanoTime();
    HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/call/" + path))
        .method(method, HttpRequest.BodyPublishers.ofString(body)).build();
    try {
      HttpResponse<String> answer = phone.send(request, HttpResponse.BodyHandlers.ofString());
      return new Call(answer.statusCode(), answer.body(), (System.nanoTime() - start) / 1_000_000);
    } catch (IOException | InterruptedException e) {
      throw new IllegalStateException("The board itself didn't answer", e);
    }
  }

  /** So many callers, each with a thread of their own. They make their calls one after the other. */
  private List<Call> crowd(int callers, int each, IntFunction<Call> one) throws Exception {
    try (ExecutorService threads = Executors.newVirtualThreadPerTaskExecutor()) {
      List<Future<List<Call>>> all = new ArrayList<>();
      for (int c = 0; c < callers; c++) {
        int first = c * each;
        all.add(threads.submit(() -> IntStream.range(first, first + each).mapToObj(one).toList()));
      }
      List<Call> calls = new ArrayList<>();
      for (Future<List<Call>> it : all) {
        calls.addAll(it.get());
      }
      return calls;
    }
  }

  @AfterEach
  void everybodyHasHungUp() {
    for (Office office : open) {
      office.server.stop(0);
      registry.goodbye(office.line.name());
      assertThat(operator.open(office.line)).as("open calls on " + office.line.name()).isZero();
    }
  }

  @Test
  void nobodyNoticesTheLineThatHangsUp() throws Exception {
    Office good = new Office("berths", "good", exchange -> { sleep(3); say(exchange, 200, "14"); });
    Office bad = new Office("berths", "bad", HttpExchange::close);

    List<Call> calls = crowd(8, 100, i -> ring("GET", "berths/free", ""));

    assertThat(calls).allMatch(call -> call.status() == 200 && call.text().equals("14"));
    assertThat(good.calls.get()).isEqualTo(800);
    assertThat(bad.calls.get()).as("calls to the line whose fuse is out").isLessThan(200);
  }

  @Test
  void aSleepyOfficeKeepsItsTroubleToItself() throws Exception {
    Office sleepy = new Office("berths", "sleepy", exchange -> { sleep(3000); say(exchange, 200, "14"); });
    new Office("meals", "meals", exchange -> say(exchange, 200, "soup"));

    try (ExecutorService other = Executors.newVirtualThreadPerTaskExecutor()) {
      Future<List<Call>> stuck = other.submit(() -> crowd(60, 1, i -> ring("GET", "berths/free", "")));
      sleep(100);
      List<Call> hungry = crowd(4, 50, i -> ring("GET", "meals/today", ""));
      assertThat(hungry).allMatch(call -> call.status() == 200 && call.ms() < 1000);
      assertThat(stuck.get()).allMatch(call -> List.of(503, 504).contains(call.status()) && call.ms() < 2500);
    }
    assertThat(sleepy.most.get()).as("calls that waited at the same time").isLessThanOrEqualTo(8);
  }

  @Test
  void nothingIsBookedTwice() throws Exception {
    Map<String, AtomicInteger> booked = new ConcurrentHashMap<>();
    // It does the work, and then hangs up half of the time, before anybody has heard about it.
    HttpHandler forgetful = exchange -> {
      String who = new String(exchange.getRequestBody().readAllBytes());
      booked.computeIfAbsent(who, it -> new AtomicInteger()).incrementAndGet();
      if (who.hashCode() % 2 == 0) {
        say(exchange, 201, who);
      }
    };
    new Office("berths", "one", forgetful);
    new Office("berths", "two", forgetful);

    List<Call> calls = crowd(8, 50, i -> ring("POST", "berths/bookings", "passenger " + i));

    assertThat(booked.values()).allMatch(times -> times.get() == 1);
    assertThat(calls).filteredOn(call -> call.status() == 201).isNotEmpty().allMatch(call -> booked.containsKey(call.text()));
    assertThat(calls).allMatch(call -> List.of(201, 502, 503).contains(call.status()));
  }
}
`),
]
