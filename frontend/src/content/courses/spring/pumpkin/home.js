// What Pumpkin gets at home: the stroke of midnight with real threads and real sockets. Sixty guests want to go home at
// the same time, two dozen coachmen answer all at once, and the bank loses an answer now and then.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## A night in the terminal',
  'Gus is on the road. This is what his phone says once a second:',
  code('curl -X PUT http://localhost:8080/coaches/Gus -H "Content-Type: application/json" -d \'{"x": 900, "y": 700}\''),
  'If you don’t repeat it within ten seconds, he’s asleep. So let it run in a second window:',
  code('while true; do curl -s -X PUT http://localhost:8080/coaches/Gus -H "Content-Type: application/json" -d \'{"x": 900, "y": 700}\'; echo; sleep 1; done'),
  'Now Ada wants to go home, and listens:',
  code(`curl -X POST http://localhost:8080/trips -H "Content-Type: application/json" -d '{"guest": "Ada", "from": {"x": 1000, "y": 700}, "to": {"x": 200, "y": 300}}'
curl -N http://localhost:8080/trips/1/live`),
  'In a third window, Gus says yes. Look at Ada’s line meanwhile:',
  code(`curl -X POST "http://localhost:8080/trips/1/accept?coach=Gus"
curl -X POST "http://localhost:8080/trips/1/arrive?coach=Gus"
curl -X POST "http://localhost:8080/trips/1/start?coach=Gus"`),
  '## Close the bank',
  code('docker compose stop bank'),
  'Finish the trip now. The guest gets out, Gus is free again, and the trip says `OPEN`. The log complains every two seconds, but nobody has to wait. Then open the bank again, and count the payments: there’s exactly one.',
  code('docker compose start bank'),
  'Without Docker, you see the payments at `http://localhost:8081/payments`.',
  '## A new version in the middle of the night',
  'Leave Ada’s line open, and restart the app:',
  code('docker compose restart rides'),
  'It doesn’t take half a minute, but a second or two. The last thing on the line is `bye`. In the page, the line comes back by itself, and the trip is where it was.',
]

export const HOME = [
  file('rides/MidnightTest.java', `import com.sun.net.httpserver.HttpServer;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

/** The stroke of midnight: real threads, real sockets, and a bank that loses every twelfth answer. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Timeout(60)
class MidnightTest {
  private static final int COACHES = 24;
  private static final int GUESTS = 60;

  /** Each payment that the bank has made, by its key. It must be the same one if somebody asks again. */
  private static final Map<String, Integer> PAID = new ConcurrentHashMap<>();
  private static final AtomicInteger QUESTIONS = new AtomicInteger();
  private static HttpServer bank;

  @LocalServerPort private int port;
  @Autowired private TripRepository trips;
  @Autowired private Coaches coaches;
  @Autowired private JsonMapper json;

  private final HttpClient phone = HttpClient.newHttpClient();

  @DynamicPropertySource
  static void openTheBank(DynamicPropertyRegistry settings) throws IOException {
    bank = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
    bank.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
    bank.createContext("/payments", exchange -> {
      try (exchange) {
        int question = QUESTIONS.incrementAndGet();
        Bill bill = JsonMapper.shared().readValue(exchange.getRequestBody(), Bill.class);
        PAID.merge(exchange.getRequestHeaders().getFirst("Idempotency-Key"), bill.cents(), (before, again) -> before);
        if (question % 12 != 0) { // Otherwise, it has the money, and hangs up without a word.
          exchange.sendResponseHeaders(201, -1);
        }
      }
    });
    bank.start();
    settings.add("bank.url", () -> "http://localhost:" + bank.getAddress().getPort());
  }

  @AfterAll
  static void closeTheBank() {
    bank.stop(0);
  }

  @BeforeEach
  void anEmptyTown() {
    List.copyOf(coaches.all().keySet()).forEach(coaches::goHome);
    trips.deleteAll();
    PAID.clear();
  }

  private HttpResponse<String> call(String method, String path, Object body) {
    HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
        .header("Content-Type", "application/json")
        .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
        .build();
    try {
      return phone.send(request, HttpResponse.BodyHandlers.ofString());
    } catch (IOException | InterruptedException e) {
      throw new IllegalStateException("Nobody has answered " + method + " " + path, e);
    }
  }

  private TripView order(String guest, Place from, Place to) {
    HttpResponse<String> answer = call("POST", "/trips", new Wish(guest, from, to, null));
    assertThat(answer.statusCode()).as("the order of " + guest).isEqualTo(201);
    return json.readValue(answer.body(), TripView.class);
  }

  /** All of them at the same moment, each with a thread of their own. */
  private static <T> List<T> atOnce(int count, IntFunction<T> one) throws Exception {
    CyclicBarrier midnight = new CyclicBarrier(count);
    try (ExecutorService threads = Executors.newVirtualThreadPerTaskExecutor()) {
      List<Future<T>> all = new ArrayList<>();
      for (int i = 0; i < count; i++) {
        int number = i;
        all.add(threads.submit(() -> {
          midnight.await();
          return one.apply(number);
        }));
      }
      List<T> results = new ArrayList<>();
      for (Future<T> it : all) {
        results.add(it.get());
      }
      return results;
    }
  }

  private static Place somewhere(int number) {
    return new Place(number * 733 % 2001, number * 419 % 1401);
  }

  /** What a coachman does all night. If the phone gets no answer in time, they press the button again. */
  private int drive(String coach, int number, BooleanSupplier isOver) {
    int rides = 0;
    while (!isOver.getAsBoolean()) {
      Job job = json.readValue(call("PUT", "/coaches/" + coach, somewhere(number + rides)).body(), Job.class);
      if (job.offer() != null && call("POST", "/trips/" + job.offer().id() + "/accept?coach=" + coach, null).statusCode() == 200) {
        for (String step : List.of("arrive", "start", "finish", "finish")) {
          HttpResponse<String> answer = call("POST", "/trips/" + job.offer().id() + "/" + step + "?coach=" + coach, null);
          assertThat(answer.statusCode()).as(coach + ": " + step + " says " + answer.body()).isEqualTo(200);
        }
        rides++;
      }
    }
    return rides;
  }

  /** What a guest hears until the line ends. */
  private List<String> listen(Long trip) {
    String all = call("GET", "/trips/" + trip + "/live", null).body();
    return all.lines().filter(line -> line.startsWith("data:") && line.contains("\\"state\\""))
        .map(line -> json.readValue(line.substring(5), TripView.class))
        .map(view -> view.state() + (view.payment() == Payment.OPEN ? "" : " and " + view.payment())).toList();
  }

  @Test
  void everybodyGetsHome() throws Exception {
    Map<Long, List<String>> heard = new ConcurrentHashMap<>(); // It's in here as soon as the guest is at home and has paid.
    List<Integer> rides = atOnce(COACHES + GUESTS, i -> {
      if (i < COACHES) {
        return drive("coach-" + i, i, () -> heard.size() == GUESTS);
      }
      TripView trip = order("guest-" + i, somewhere(i * 7), somewhere(i * 11 + 5));
      heard.put(trip.id(), listen(trip.id()));
      return 0;
    });

    assertThat(rides.stream().mapToInt(Integer::intValue).sum()).as("rides that the coachmen have counted").isEqualTo(GUESTS);
    assertThat(heard.values()).as("what the guests have heard").allSatisfy(all ->
        assertThat(all).endsWith("DONE and PAID").doesNotHaveDuplicates());
    assertThat(trips.findAll()).hasSize(GUESTS).allSatisfy(trip -> {
      assertThat(trip.getState()).isEqualTo(State.DONE);
      assertThat(trip.getPayment()).isEqualTo(Payment.PAID);
      assertThat(PAID).containsEntry("trip-" + trip.getId(), trip.getCents());
    });
    assertThat(PAID).as("payments at the bank").hasSize(GUESTS);
    assertThat(QUESTIONS.get()).as("questions to a bank that loses every twelfth answer").isGreaterThan(GUESTS);
  }

  /** Whoever changes a trip has a connection to the database, and wants to tell the open lines. Whoever opens a line wants a connection. */
  @Test
  void nobodyWaitsInACircle() throws Exception {
    for (int round = 0; round < 10; round++) {
      List<TripView> asked = atOnce(40, i -> order("guest-" + i, somewhere(i), somewhere(i + 1)));
      long start = System.nanoTime();

      List<Object> all = atOnce(80, i -> {
        Long trip = asked.get(i / 2).id();
        return i % 2 == 0 ? listen(trip) : call("POST", "/trips/" + trip + "/cancel", null).statusCode();
      });

      for (int i = 0; i < 80; i += 2) {
        assertThat((List<?>) all.get(i)).as("the line of " + asked.get(i / 2).guest()).last().isEqualTo("CANCELLED");
        assertThat(all.get(i + 1)).as("the answer to a guest who cancels").isEqualTo(200);
      }
      assertThat(Duration.ofNanos(System.nanoTime() - start)).as("the time for all of them").isLessThan(Duration.ofSeconds(5));
    }
  }

  @Test
  void oneCoachAndTwentyGuests() throws Exception {
    call("PUT", "/coaches/Gus", new Place(1000, 700));
    List<TripView> asked = atOnce(20, i -> order("guest-" + i, new Place(1000 + i, 700), new Place(100, 100)));

    List<Integer> answers = atOnce(20, i -> call("POST", "/trips/" + asked.get(i).id() + "/accept?coach=Gus", null).statusCode());

    assertThat(answers).as("the answers to Gus, who says yes to everybody").containsOnly(200, 409).containsOnlyOnce(200);
    assertThat(trips.findAll()).filteredOn(trip -> "Gus".equals(trip.getCoach())).as("the trips of Gus").hasSize(1);
  }

  @Test
  void theGuestCancelsWhileTheCoachStarts() throws Exception {
    for (int round = 0; round < 30; round++) {
      String coach = "coach-" + round;
      call("PUT", "/coaches/" + coach, new Place(1000, 700));
      Long trip = order("Ada", new Place(1010, 700), new Place(100, 100)).id();
      assertThat(call("POST", "/trips/" + trip + "/accept?coach=" + coach, null).statusCode()).isEqualTo(200);
      assertThat(call("POST", "/trips/" + trip + "/arrive?coach=" + coach, null).statusCode()).isEqualTo(200);
      List<String> steps = List.of("/cancel", "/start?coach=" + coach);

      List<Integer> answers = atOnce(2, i -> call("POST", "/trips/" + trip + steps.get(i), null).statusCode());

      assertThat(answers).as("the guest cancels, and the coach starts. Only one of them can be right").containsExactlyInAnyOrder(200, 409);
      assertThat(trips.findById(trip).orElseThrow().getState()).isEqualTo(answers.getFirst() == 200 ? State.CANCELLED : State.RIDING);
      call("DELETE", "/coaches/" + coach, null);
    }
  }
}
`),
]
