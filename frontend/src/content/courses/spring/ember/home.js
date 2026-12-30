// What Ember gets at home: a real file for its paper, a broom, a door for redis-cli, and tests.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Talk to it with redis-cli',
  'While it’s running, Ember listens on port 6380. If you have Redis installed, its own tool can talk to yours:',
  code('redis-cli -p 6380 SET ada 36\nredis-cli -p 6380 GET ada'),
  'And how fast is it? Redis comes with a program that finds out:',
  code('redis-benchmark -p 6380 -t set,get,incr -n 100000 -q'),
  'What you store is in `data/ember.aof`. Stop the app in the middle of its work, start it again, and everything is still there.',
]

export const HOME = [
  file('home.properties', `# The door for redis-cli. The real Redis has 6379.
ember.port=6380
# The paper. Stop the app, start it again, and everything is still there.
ember.file=data/ember.aof
`),
  file('FilePaper.java', `import java.io.FileOutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/**
 * Real paper: a file. The system may keep the last second or so in its own memory before it's
 * on the disk. The real Redis works like that, too, and forces it onto the disk once a second.
 */
@Component
@Primary
class FilePaper implements Paper {
  private final Path path;
  private FileOutputStream out;

  FilePaper(@Value("\${ember.file}") Path path) {
    this.path = path.toAbsolutePath();
    try {
      Files.createDirectories(this.path.getParent());
      this.out = new FileOutputStream(this.path.toFile(), true);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  @Override
  public synchronized void append(byte[] bytes) {
    try {
      out.write(bytes);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  @Override
  public synchronized byte[] read() {
    try {
      return Files.readAllBytes(path);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  /** Writes a second file first, and swaps them at the end. Whenever the power goes, one of the two is whole. */
  @Override
  public synchronized void replace(byte[] bytes) {
    try {
      Path fresh = path.resolveSibling(path.getFileName() + ".new");
      Files.write(fresh, bytes);
      out.close();
      Files.move(fresh, path, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
      out = new FileOutputStream(path.toFile(), true);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
`),
  file('Broom.java', `/** Comes by every second, and sweeps out whatever is over. */
@Configuration
@EnableScheduling
class Broom {
  private final Machine machine;

  Broom(Machine machine) {
    this.machine = machine;
  }

  @Scheduled(fixedRate = 1000)
  void sweep() {
    machine.ember().sweep();
  }
}
`),
  file('Door.java', `import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;

/**
 * A door to the outside. Anybody who speaks like Redis can come in, and each guest gets a thread.
 * It only opens for programs on this computer, because Ember doesn't ask for a password.
 */
@Component
class Door {
  private final Machine machine;
  private final ServerSocket socket;
  private final ExecutorService guests = Executors.newVirtualThreadPerTaskExecutor();

  Door(Machine machine, @Value("\${ember.port}") int port) throws IOException {
    this.machine = machine;
    this.socket = new ServerSocket(port, 50, InetAddress.getLoopbackAddress());
  }

  int port() {
    return socket.getLocalPort();
  }

  @PostConstruct
  void open() {
    guests.execute(() -> {
      try {
        while (true) {
          Socket guest = socket.accept();
          guests.execute(() -> serve(guest));
        }
      } catch (IOException e) {
        // The door was closed.
      }
    });
  }

  private void serve(Socket guest) {
    try (guest; var in = new BufferedInputStream(guest.getInputStream()); var out = new BufferedOutputStream(guest.getOutputStream())) {
      guest.setTcpNoDelay(true);
      machine.talk(in, out);
    } catch (IOException e) {
      // They've hung up.
    }
  }

  @PreDestroy
  void close() throws IOException {
    socket.close();
    guests.shutdownNow();
  }
}
`),
  file('EmberTest.java', `class EmberTest {
  private final Paper paper = new MemoryPaper();
  private final Watch watch = new Watch();
  private Ember ember = new Ember(paper, watch, 3);

  private String say(String... words) {
    return ember.run(List.of(words)).shown();
  }

  /** The power goes. Only the paper is left. */
  private void crash() {
    ember = new Ember(paper, watch, 3);
  }

  @Test
  void itCounts() {
    assertEquals("(integer) 1", say("INCR", "visits"));
    assertEquals("(integer) 42", say("INCRBY", "visits", "41"));
    assertEquals("\\"42\\"", say("GET", "visits"));
  }

  @Test
  void aNameIsNoNumber() {
    say("SET", "name", "Ada");
    assertEquals("(error) ERR value is not an integer or out of range", say("INCR", "name"));
  }

  @Test
  void thingsBurnOut() {
    say("SET", "code", "4711", "EX", "10");
    watch.forward(9);
    assertEquals("\\"4711\\"", say("GET", "code"));
    watch.forward(2);
    assertEquals("(nil)", say("GET", "code"));
  }

  @Test
  void theLongestUnusedGoesFirst() {
    say("SET", "a", "1");
    say("SET", "b", "2");
    say("SET", "c", "3");
    say("GET", "a");
    say("SET", "d", "4");
    assertEquals(List.of("d", "a", "c"), ember.items().stream().map(item -> item.key).toList());
  }

  @Test
  void aCrashLosesNothing() {
    say("RPUSH", "queue", "ada", "bo");
    say("SET", "code", "4711", "EX", "10");
    watch.forward(4);
    crash();
    assertEquals("1) \\"ada\\"\\n2) \\"bo\\"", say("LRANGE", "queue", "0", "-1"));
    assertEquals("(integer) 6", say("TTL", "code"));
  }

  @Test
  void halfACommandIsThrownAway() {
    say("SET", "a", "1");
    byte[] good = paper.read();
    say("SET", "b", "2");
    paper.replace(Arrays.copyOf(paper.read(), good.length + 7));
    crash();
    assertEquals("(integer) 1", say("DBSIZE"));
    assertArrayEquals(good, paper.read());
  }

  @Test
  void aThousandVisitorsComeAtOnce() {
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      for (int i = 0; i < 1000; i++) {
        pool.submit(() -> say("INCR", "visits"));
      }
    }
    assertEquals("\\"1000\\"", say("GET", "visits"));
  }
}
`),
  file('ApplicationTest.java', `import java.net.InetAddress;
import java.net.Socket;

/** Starts the whole app, and knocks at its door like redis-cli would. */
@SpringBootTest(properties = {"ember.port=0", "ember.file=target/test/ember.aof"})
class ApplicationTest {

  @Autowired
  private Door door;

  @Test
  void somebodyRings() throws IOException {
    try (Socket cable = new Socket(InetAddress.getLoopbackAddress(), door.port())) {
      cable.getOutputStream().write("*2\\r\\n$4\\r\\nECHO\\r\\n$4\\r\\nZo\\u00eb\\r\\n".getBytes(StandardCharsets.UTF_8));
      assertEquals("$4\\r\\nZo\\u00eb\\r\\n", new String(cable.getInputStream().readNBytes(10), StandardCharsets.UTF_8));
    }
  }
}
`),
]
