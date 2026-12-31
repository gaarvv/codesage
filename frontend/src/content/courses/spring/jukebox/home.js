// What Jukebox gets at home: real files, a broom, a door for programs that speak Kafka's language, and tests with them.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Talk to it with Kafka’s own programs',
  'While it’s running, Jukebox listens on port 9092, the port of a real Kafka. So programs for Kafka find it without any settings. If you’ve downloaded Kafka, try its own tools. Play a few songs, one per line, and listen in a second window:',
  code('bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic songs'),
  code('bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic songs --from-beginning'),
  'Even better: start one of the apps that you’ve written in this module, for example the kitchen of the diner. It takes your Jukebox for a real Kafka. Give it another port, since this one has 8080 already:',
  code('mvn spring-boot:run -Dspring-boot.run.arguments=--server.port=8081'),
  'The files are in `data`. Look into one with `hexdump -C data/songs-0/00000000000000000000.log`: you’ll recognise the length, the checksum, and your songs.',
  '## What the real one does in another way',
  'A real Kafka runs on several computers, and each partition is on three of them. When a member joins a group, it lets the others finish and put their needles down before it deals anew. It writes whole parcels to the disc, not single events. And it knows transactions, passwords, and a lot of settings. But the ideas are the ones that you’ve built.',
]

export const HOME = [
  file('home.properties', `# The door for programs that speak Kafka's language. If a real Kafka is running already, take another number.
jukebox.port=9092
# Stop the app, start it again, and everything is still there.
jukebox.folder=data
jukebox.segment-bytes=1048576
jukebox.keep=7d
`),
  file('FileDiscs.java', `import java.io.UncheckedIOException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.stream.Stream;

/**
 * Real files, in the folder \`data\`. The system may keep the last second or so in its own memory before
 * it's on the disc. The real Kafka works like that, too: it trusts that not all copies die at once.
 */
@Component
@Primary
class FileDiscs implements Discs {
  private final Path folder;
  private final Map<String, FileDisc> open = new ConcurrentHashMap<>();

  FileDiscs(@Value("\${jukebox.folder}") Path folder) {
    this.folder = folder.toAbsolutePath();
  }

  @Override
  public Disc open(String name) {
    return open.computeIfAbsent(name, n -> new FileDisc(folder.resolve(n)));
  }

  @Override
  public List<String> names(String beginning) {
    if (!Files.isDirectory(folder)) {
      return List.of();
    }
    try (Stream<Path> files = Files.walk(folder)) {
      return files.filter(Files::isRegularFile)
          .map(file -> folder.relativize(file).toString().replace('\\\\', '/'))
          .filter(name -> name.startsWith(beginning) && !name.endsWith(".new")).sorted().toList();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  @Override
  public void remove(String name) {
    ((FileDisc) open(name)).delete();
    open.remove(name);
  }

  @PreDestroy
  void close() {
    open.values().forEach(FileDisc::close);
  }

  private static class FileDisc implements Disc {
    private final Path path;
    private FileChannel file;

    private FileDisc(Path path) {
      this.path = path;
      try {
        Files.createDirectories(path.getParent());
        reopen();
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
    }

    private void reopen() throws IOException {
      file = FileChannel.open(path, StandardOpenOption.CREATE, StandardOpenOption.READ, StandardOpenOption.WRITE);
    }

    @Override
    public synchronized int size() {
      try {
        return (int) file.size();
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
    }

    @Override
    public synchronized byte[] read(int from, int count) {
      ByteBuffer bytes = ByteBuffer.allocate(Math.max(0, Math.min(count, size() - from)));
      try {
        while (bytes.hasRemaining() && file.read(bytes, from + bytes.position()) >= 0) {
          // A single call may bring only a part of it.
        }
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
      return Arrays.copyOf(bytes.array(), bytes.position());
    }

    @Override
    public synchronized void append(byte[] bytes) {
      ByteBuffer rest = ByteBuffer.wrap(bytes);
      try {
        for (long at = file.size(); rest.hasRemaining(); ) {
          at += file.write(rest, at);
        }
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
    }

    @Override
    public synchronized void cut(int size) {
      try {
        file.truncate(size);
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
        file.close();
        Files.move(fresh, path, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        reopen();
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
    }

    private synchronized void delete() {
      close();
      try {
        Files.deleteIfExists(path);
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
    }

    private synchronized void close() {
      try {
        file.close();
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
    }
  }
}
`),
  file('Broom.java', `/** Comes by every minute, and clears up whatever is too old, or has been said anew since then. */
@Configuration
@EnableScheduling
class Broom {
  private static final Logger log = LoggerFactory.getLogger(Broom.class);
  private final Jukebox jukebox;

  Broom(Jukebox jukebox) {
    this.jukebox = jukebox;
  }

  @Scheduled(fixedDelay = 60_000)
  void sweep() {
    int gone = jukebox.sweep();
    if (gone > 0) {
      log.info("{} events were swept out", gone);
    }
  }
}
`),
  file('Letters.java', `import java.util.function.Consumer;

/** A question, the way Kafka's programs write it: numbers of a fixed size, and before each text and each list, its length. */
class Question {
  private final ByteBuffer in;

  Question(byte[] bytes) {
    in = ByteBuffer.wrap(bytes);
  }

  boolean yes() {
    return in.get() != 0;
  }

  short code() {
    return in.getShort();
  }

  int number() {
    return in.getInt();
  }

  long big() {
    return in.getLong();
  }

  String text() {
    int length = in.getShort();
    return length < 0 ? null : new String(next(length), StandardCharsets.UTF_8);
  }

  byte[] bytes() {
    int length = in.getInt();
    return length < 0 ? null : next(length);
  }

  private byte[] next(int length) {
    byte[] bytes = new byte[length];
    in.get(bytes);
    return bytes;
  }

  /** Reads each of them with this. Null stands for no list at all, which often means: everything. */
  <T> List<T> list(Supplier<T> one) {
    int size = in.getInt();
    if (size < 0) {
      return null;
    }
    List<T> all = new ArrayList<>();
    for (int i = 0; i < size; i++) {
      all.add(one.get());
    }
    return all;
  }
}

/** An answer, written in the same way. */
class Answer {
  private final ByteArrayOutputStream out = new ByteArrayOutputStream();

  private Answer write(long value, int bytes) {
    for (int i = bytes - 1; i >= 0; i--) {
      out.write((int) (value >>> 8 * i));
    }
    return this;
  }

  Answer yes(boolean value) {
    return write(value ? 1 : 0, 1);
  }

  Answer code(int value) {
    return write(value, 2);
  }

  Answer number(int value) {
    return write(value, 4);
  }

  Answer big(long value) {
    return write(value, 8);
  }

  Answer text(String text) {
    if (text == null) {
      return code(-1);
    }
    byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
    code(bytes.length);
    out.writeBytes(bytes);
    return this;
  }

  Answer bytes(byte[] bytes) {
    number(bytes == null ? -1 : bytes.length);
    if (bytes != null) {
      out.writeBytes(bytes);
    }
    return this;
  }

  <T> Answer list(Collection<T> all, Consumer<T> one) {
    number(all.size());
    all.forEach(one);
    return this;
  }

  byte[] toBytes() {
    return out.toByteArray();
  }
}
`),
  file('Parcels.java', `import java.util.zip.CRC32C;
import java.util.zip.GZIPInputStream;

/**
 * Kafka's programs don't send single events, but parcels: what they have in common stands at the front, once,
 * and after that, small numbers take little space. That's version 2 of this format, and all of them speak it since 2017.
 */
class Parcels {
  private static final int HEAD = 61;

  /** Somebody has pressed the parcel in a way that this box doesn't know. */
  static class Pressed extends RuntimeException {}

  /** All events in these parcels, one after the other. */
  static List<Event> open(byte[] bytes) {
    List<Event> events = new ArrayList<>();
    ByteBuffer in = ByteBuffer.wrap(bytes);
    while (in.remaining() >= HEAD) {
      int start = in.position();
      int end = start + 12 + in.getInt(start + 8);
      int how = in.getShort(start + 21) & 7;
      long time = in.getLong(start + 27);
      long sender = sender(in.getLong(start + 43), in.getShort(start + 51));
      int number = in.getInt(start + 53);
      int count = in.getInt(start + 57);
      ByteBuffer rest = ByteBuffer.wrap(unpress(Arrays.copyOfRange(bytes, start + HEAD, end), how));
      for (int i = 0; i < count; i++) {
        events.add(event(rest, time, sender, number < 0 ? -1 : number + i));
      }
      in.position(end);
    }
    return events;
  }

  /** After trouble, a sender keeps its id, but counts its new life and begins with 0 again. So both make up its name here. */
  private static long sender(long id, short life) {
    return id < 0 ? Event.NOBODY : id << 15 | life;
  }

  private static byte[] unpress(byte[] bytes, int how) {
    if (how == 0) {
      return bytes;
    }
    if (how != 1) {
      throw new Pressed();
    }
    try (GZIPInputStream in = new GZIPInputStream(new ByteArrayInputStream(bytes))) {
      return in.readAllBytes();
    } catch (IOException e) {
      throw new Pressed();
    }
  }

  private static Event event(ByteBuffer in, long time, long sender, int number) {
    int length = (int) small(in);
    int end = in.position() + length;
    in.get();
    long later = small(in);
    small(in);
    byte[] key = part(in);
    byte[] value = part(in);
    byte[] headers = new byte[end - in.position()];
    in.get(headers);
    return new Event(-1, time + later, key, value, headers, sender, number);
  }

  private static byte[] part(ByteBuffer in) {
    int length = (int) small(in);
    if (length < 0) {
      return null;
    }
    byte[] part = new byte[length];
    in.get(part);
    return part;
  }

  /** Small numbers take one byte only: seven bits of the number, and one that says whether there are more. */
  private static long small(ByteBuffer in) {
    long value = 0;
    for (int shift = 0; ; shift += 7) {
      byte next = in.get();
      value |= (next & 0x7fL) << shift;
      if (next >= 0) {
        return value >>> 1 ^ -(value & 1);
      }
    }
  }

  private static void small(ByteArrayOutputStream out, long value) {
    long rest = value << 1 ^ value >> 63;
    while ((rest & ~0x7fL) != 0) {
      out.write((int) (rest & 0x7f | 0x80));
      rest >>>= 7;
    }
    out.write((int) rest);
  }

  private static void part(ByteArrayOutputStream out, byte[] part) {
    small(out, part == null ? -1 : part.length);
    if (part != null) {
      out.writeBytes(part);
    }
  }

  /** Makes one parcel of these events. Their offsets may have gaps. */
  static byte[] pack(List<Event> events) {
    if (events.isEmpty()) {
      return new byte[0];
    }
    Event first = events.getFirst();
    ByteArrayOutputStream inside = new ByteArrayOutputStream();
    for (Event event : events) {
      ByteArrayOutputStream one = new ByteArrayOutputStream();
      one.write(0);
      small(one, event.time() - first.time());
      small(one, event.offset() - first.offset());
      part(one, event.key());
      part(one, event.value());
      one.writeBytes(event.headers() == null ? new byte[1] : event.headers());
      small(inside, one.size());
      inside.writeBytes(one.toByteArray());
    }
    ByteBuffer out = ByteBuffer.allocate(HEAD + inside.size());
    out.putLong(first.offset()).putInt(HEAD - 12 + inside.size()).putInt(0).put((byte) 2).putInt(0).putShort((short) 0);
    out.putInt((int) (events.getLast().offset() - first.offset()));
    out.putLong(first.time()).putLong(events.stream().mapToLong(Event::time).max().orElseThrow());
    out.putLong(-1).putShort((short) -1).putInt(-1).putInt(events.size());
    out.put(inside.toByteArray());
    CRC32C sum = new CRC32C();
    sum.update(out.array(), 21, out.capacity() - 21);
    return out.putInt(17, (int) sum.getValue()).array();
  }
}
`),
  file('KafkaDoor.java', `import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;

/**
 * A door for everybody who speaks Kafka's own language. Each guest gets a thread, asks one question after the other,
 * and gets the answers in the same order. It only opens for programs on this computer, because nobody asks for a password.
 */
@Component
class KafkaDoor {
  private static final Logger log = LoggerFactory.getLogger(KafkaDoor.class);
  /** Which questions this box knows, and in which versions. A guest looks at this first, and speaks accordingly. */
  private static final int PRODUCE = 0, FETCH = 1, LIST_OFFSETS = 2, METADATA = 3, OFFSET_COMMIT = 8, OFFSET_FETCH = 9, FIND_COORDINATOR = 10,
      JOIN_GROUP = 11, HEARTBEAT = 12, LEAVE_GROUP = 13, SYNC_GROUP = 14, API_VERSIONS = 18, CREATE_TOPICS = 19, INIT_PRODUCER_ID = 22;
  private static final int[][] KNOWN = {{PRODUCE, 3, 3}, {FETCH, 4, 4}, {LIST_OFFSETS, 1, 1}, {METADATA, 4, 4}, {OFFSET_COMMIT, 2, 2}, {OFFSET_FETCH, 2, 2},
      {FIND_COORDINATOR, 0, 0}, {JOIN_GROUP, 2, 2}, {HEARTBEAT, 0, 0}, {LEAVE_GROUP, 0, 0}, {SYNC_GROUP, 0, 0}, {API_VERSIONS, 0, 0}, {CREATE_TOPICS, 2, 4}, {INIT_PRODUCER_ID, 0, 0}};
  /** What can go wrong. All of Kafka's programs know these numbers. */
  private static final int OK = 0, OUT_OF_RANGE = 1, NO_SUCH_TOPIC = 3, BAD_NAME = 17, REBALANCE = 27, THERE_ALREADY = 36, OLD_VERSION = 35, SKIPPED = 45, KNOWN_ALREADY = 46, PRESSED = 76;
  private static final int ME = 0;
  private static final int NOW = 0;

  private final Jukebox jukebox;
  private final Watch watch;
  private final ServerSocket socket;
  private final ExecutorService threads = Executors.newCachedThreadPool();
  private final Set<Socket> guests = ConcurrentHashMap.newKeySet();

  KafkaDoor(Jukebox jukebox, Watch watch, @Value("\${jukebox.port}") int port) throws IOException {
    this.jukebox = jukebox;
    this.watch = watch;
    this.socket = new ServerSocket(port, 50, InetAddress.getLoopbackAddress());
  }

  int port() {
    return socket.getLocalPort();
  }

  @PostConstruct
  void open() {
    log.info("Kafka's programs can come in on port {}", port());
    threads.execute(() -> {
      try {
        while (true) {
          Socket guest = socket.accept();
          threads.execute(() -> serve(guest));
        }
      } catch (IOException e) {
        // The door was closed.
      }
    });
  }

  @PreDestroy
  void close() throws IOException {
    socket.close();
    for (Socket guest : guests) {
      guest.close();
    }
    threads.shutdownNow();
  }

  private void serve(Socket guest) {
    guests.add(guest);
    try (guest; DataInputStream in = new DataInputStream(new BufferedInputStream(guest.getInputStream()))) {
      guest.setTcpNoDelay(true);
      while (true) {
        byte[] bytes = new byte[in.readInt()];
        in.readFully(bytes);
        Question question = new Question(bytes);
        int what = question.code();
        int version = question.code();
        Answer answer = new Answer().number(question.number());
        if (what == API_VERSIONS) {
          versions(answer, version);
        } else {
          String name = question.text();
          if (!answer(what, question, answer, name == null ? "guest" : name)) {
            continue;
          }
        }
        guest.getOutputStream().write(new Answer().bytes(answer.toBytes()).toBytes());
      }
    } catch (EOFException e) {
      // They've hung up.
    } catch (IOException e) {
      log.debug("Lost a guest: {}", e.getMessage());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    } catch (RuntimeException e) {
      log.warn("Didn't understand a guest, and hung up", e);
    } finally {
      guests.remove(guest);
    }
  }

  private void versions(Answer answer, int version) {
    answer.code(version == 0 ? OK : OLD_VERSION).list(List.of(KNOWN), known -> answer.code(known[0]).code(known[1]).code(known[2]));
  }

  /** Says whether the guest wants an answer at all. */
  private boolean answer(int what, Question question, Answer answer, String guest) throws InterruptedException {
    switch (what) {
      case PRODUCE -> {
        return produce(question, answer);
      }
      case FETCH -> fetch(question, answer);
      case LIST_OFFSETS -> listOffsets(question, answer);
      case METADATA -> metadata(question, answer);
      case OFFSET_COMMIT -> commit(question, answer);
      case OFFSET_FETCH -> needles(question, answer);
      case FIND_COORDINATOR -> answer.code(OK).number(ME).text("localhost").number(port());
      case JOIN_GROUP -> join(question, answer, guest);
      case SYNC_GROUP -> sync(question, answer);
      case HEARTBEAT -> answer.code(beat(question.text(), question.number(), question.text()));
      case LEAVE_GROUP -> {
        jukebox.group(question.text()).leave(question.text());
        answer.code(OK);
      }
      case CREATE_TOPICS -> createTopics(question, answer);
      case INIT_PRODUCER_ID -> answer.number(NOW).code(OK).big(jukebox.newSender()).code(0);
      default -> throw new IllegalArgumentException("Nobody here knows question " + what);
    }
    return true;
  }

  // ---- Which topics there are ----

  private void metadata(Question question, Answer answer) {
    List<String> names = question.list(question::text);
    boolean mayCreate = question.yes();
    if (names == null) {
      names = jukebox.orders().stream().map(Order::name).toList();
    }
    answer.number(NOW).list(List.of(ME), me -> answer.number(me).text("localhost").number(port()).text(null)).text("jukebox").number(ME);
    answer.list(names, name -> {
      int size = 0;
      int code = OK;
      try {
        size = (mayCreate ? jukebox.create(new Order(name, 1, false)) : jukebox.topic(name)).size();
      } catch (NoSuchTopic e) {
        code = NO_SUCH_TOPIC;
      } catch (BadName e) {
        code = BAD_NAME;
      }
      answer.code(code).text(name).yes(false);
      answer.list(IntStream.range(0, size).boxed().toList(), i -> answer.code(OK).number(i).number(ME).list(List.of(ME), answer::number).list(List.of(ME), answer::number));
    });
  }

  private void createTopics(Question question, Answer answer) {
    record Wish(String name, int partitions, List<List<Integer>> places, Map<String, String> settings) {}
    List<Wish> wishes = question.list(() -> {
      String name = question.text();
      int partitions = question.number();
      question.code();
      List<List<Integer>> places = question.list(() -> {
        question.number();
        return question.list(question::number);
      });
      Map<String, String> settings = new HashMap<>();
      question.list(() -> settings.put(question.text(), question.text()));
      return new Wish(name, partitions, places, settings);
    });
    question.number();
    boolean onlyAsking = question.yes();
    answer.number(NOW).list(wishes, wish -> {
      int code = OK;
      try {
        if (jukebox.orders().stream().anyMatch(order -> order.name().equals(wish.name()))) {
          code = THERE_ALREADY;
        } else if (!onlyAsking) {
          int partitions = wish.partitions() > 0 ? wish.partitions() : Math.max(1, wish.places().size());
          jukebox.create(new Order(wish.name(), partitions, wish.settings().getOrDefault("cleanup.policy", "delete").contains("compact")));
        }
      } catch (BadName e) {
        code = BAD_NAME;
      }
      answer.text(wish.name()).code(code).text(null);
    });
  }

  // ---- Events come in, and go out ----

  private boolean produce(Question question, Answer answer) {
    question.text();
    boolean wantsAnswer = question.code() != 0;
    question.number();
    List<Runnable> work = question.list(() -> {
      String topic = question.text();
      List<Runnable> parts = question.list(() -> {
        int partition = question.number();
        byte[] parcels = question.bytes();
        return () -> written(topic, partition, parcels, answer);
      });
      return () -> answer.text(topic).list(parts, Runnable::run);
    });
    answer.list(work, Runnable::run).number(NOW);
    return wantsAnswer;
  }

  private void written(String topic, int partition, byte[] parcels, Answer answer) {
    int code = OK;
    long first = -1;
    try {
      Log log = jukebox.topic(topic).partition(partition);
      List<Event> events = Parcels.open(parcels);
      long last = -1;
      for (Event event : events) {
        last = log.append(event);
      }
      first = last < 0 ? -1 : last - events.size() + 1;
      code = last == Log.KNOWN ? KNOWN_ALREADY : OK;
    } catch (NoSuchTopic e) {
      code = NO_SUCH_TOPIC;
    } catch (Skipped e) {
      code = SKIPPED;
    } catch (Parcels.Pressed e) {
      code = PRESSED;
    }
    answer.number(partition).code(code).big(first).big(-1);
  }

  private record Ear(String topic, int partition, long from, int most) {}

  private record Heard(int code, long end, List<Event> events) {}

  private void fetch(Question question, Answer answer) throws InterruptedException {
    question.number();
    long until = System.currentTimeMillis() + question.number();
    question.number();
    question.number();
    question.yes();
    Map<String, List<Ear>> ears = new LinkedHashMap<>();
    question.list(() -> {
      String topic = question.text();
      return ears.put(topic, question.list(() -> new Ear(topic, question.number(), question.big(), question.number())));
    });
    List<Ear> all = ears.values().stream().flatMap(List::stream).toList();
    Map<Ear, Heard> heard = new HashMap<>();
    while (true) {
      all.forEach(ear -> heard.put(ear, listen(ear, 0)));
      long left = until - System.currentTimeMillis();
      if (left <= 0 || all.isEmpty() || heard.values().stream().anyMatch(h -> h.code() != OK || !h.events().isEmpty())) {
        break;
      }
      // Nobody can wait at two doors at once. So with several partitions, we wait at one for a moment, and look at all again.
      listen(all.getFirst(), all.size() == 1 ? left : Math.min(left, 25));
    }
    answer.number(NOW).list(ears.keySet(), topic -> answer.text(topic).list(ears.get(topic), ear -> {
      Heard h = heard.get(ear);
      answer.number(ear.partition()).code(h.code()).big(h.end()).big(h.end()).number(-1).bytes(Parcels.pack(h.events()));
    }));
  }

  private Heard listen(Ear ear, long wait) {
    try {
      Log log = jukebox.topic(ear.topic()).partition(ear.partition());
      List<Event> events = new ArrayList<>();
      int size = 0;
      for (Event event : log.read(ear.from(), 500, wait)) {
        size += event.toBytes().length;
        if (!events.isEmpty() && size > ear.most()) {
          break;
        }
        events.add(event);
      }
      return new Heard(OK, log.end(), events);
    } catch (NoSuchTopic e) {
      return new Heard(NO_SUCH_TOPIC, -1, List.of());
    } catch (OutOfRange e) {
      return new Heard(OUT_OF_RANGE, -1, List.of());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return new Heard(OK, -1, List.of());
    }
  }

  private void listOffsets(Question question, Answer answer) {
    question.number();
    List<Runnable> work = question.list(() -> {
      String topic = question.text();
      List<Runnable> parts = question.list(() -> {
        int partition = question.number();
        long time = question.big();
        return () -> offset(topic, partition, time, answer);
      });
      return () -> answer.text(topic).list(parts, Runnable::run);
    });
    answer.list(work, Runnable::run);
  }

  /** The time -1 stands for the end, and -2 for the beginning. */
  private void offset(String topic, int partition, long time, Answer answer) {
    int code = OK;
    long offset = -1;
    try {
      Log log = jukebox.topic(topic).partition(partition);
      offset = time == -1 ? log.end() : time == -2 ? log.start()
          : log.read(log.start(), Integer.MAX_VALUE, 0).stream().filter(event -> event.time() >= time).findFirst().map(Event::offset).orElse(-1L);
    } catch (NoSuchTopic e) {
      code = NO_SUCH_TOPIC;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
    answer.number(partition).code(code).big(time < 0 || offset < 0 ? -1 : time).big(offset);
  }

  // ---- Groups ----

  /**
   * In the real Kafka, one of the members deals the partitions, and the box only passes on the result. Here, your \`Group\`
   * has done it already. So each member hears that somebody else is the leader, and gets its places with the next question.
   */
  private void join(Question question, Answer answer, String guest) {
    String group = question.text();
    int session = question.number();
    question.number();
    String known = question.text();
    question.text();
    record Way(String name, byte[] wishes) {}
    Way way = question.list(() -> new Way(question.text(), question.bytes())).getFirst();
    Question wishes = new Question(way.wishes());
    wishes.code();
    List<String> topics = wishes.list(wishes::text).stream().sorted().toList();
    String member = known.isEmpty() ? guest + "-" + UUID.randomUUID() : known;
    Seat seat = jukebox.group(group).join(member, topics, session);
    answer.number(NOW).code(OK).number(seat.generation()).text(way.name()).text("the box").text(member).list(List.of(), nobody -> {});
  }

  private void sync(Question question, Answer answer) {
    String group = question.text();
    int generation = question.number();
    String member = question.text();
    int code = beat(group, generation, member);
    Answer places = new Answer();
    if (code == OK) {
      Map<String, List<Integer>> mine = new TreeMap<>();
      jukebox.group(group).members().stream().filter(seat -> seat.member().equals(member)).flatMap(seat -> seat.places().stream())
          .forEach(place -> mine.computeIfAbsent(place.topic(), t -> new ArrayList<>()).add(place.partition()));
      places.code(0).list(mine.keySet(), topic -> places.text(topic).list(mine.get(topic), places::number)).bytes(null);
    }
    answer.code(code).bytes(places.toBytes());
  }

  private int beat(String group, int generation, String member) {
    try {
      jukebox.group(group).beat(member, generation);
      return OK;
    } catch (JoinAgain e) {
      return REBALANCE;
    }
  }

  private void commit(Question question, Answer answer) {
    String group = question.text();
    int generation = question.number();
    String member = question.text();
    question.big();
    int code = member.isEmpty() ? OK : beat(group, generation, member);
    List<Runnable> work = question.list(() -> {
      String topic = question.text();
      List<Runnable> parts = question.list(() -> {
        int partition = question.number();
        long offset = question.big();
        question.text();
        return () -> {
          if (code == OK) {
            jukebox.needles().move(group, topic, partition, offset);
          }
          answer.number(partition).code(code);
        };
      });
      return () -> answer.text(topic).list(parts, Runnable::run);
    });
    answer.list(work, Runnable::run);
  }

  private void needles(Question question, Answer answer) {
    String group = question.text();
    Map<String, List<Integer>> wanted = new LinkedHashMap<>();
    if (question.list(() -> wanted.put(question.text(), question.list(question::number))) == null) {
      for (Order order : jukebox.orders()) {
        wanted.put(order.name(), IntStream.range(0, order.partitions()).filter(i -> jukebox.needles().offset(group, order.name(), i) != null).boxed().toList());
      }
    }
    answer.list(wanted.keySet(), topic -> answer.text(topic).list(wanted.get(topic), partition -> {
      Long offset = jukebox.needles().offset(group, topic, partition);
      answer.number(partition).big(offset == null ? -1 : offset).text("").code(OK);
    })).code(OK);
  }
}
`),
  file('JukeboxTest.java', `/** The box without any app around it, on discs that only pretend to be some. */
class JukeboxTest {
  private final MemoryDiscs discs = new MemoryDiscs();
  private final Watch watch = new Watch();
  private final Jukebox jukebox = new Jukebox(discs, watch, 512, Duration.ofHours(1));

  private long play(String key, String value) {
    return log().append(Event.of(watch.millis(), key, value));
  }

  private Log log() {
    return jukebox.create(new Order("music", 1, true)).partition(0);
  }

  private List<String> hear(long from) throws InterruptedException {
    return log().read(from, 100, 0).stream().map(Event::valueText).toList();
  }

  @Test
  void aPowerCutLosesNothing() throws InterruptedException {
    play("a", "Rosalie");
    play("a", "Diana");
    jukebox.start();
    assertEquals(List.of("Rosalie", "Diana"), hear(0));
    assertEquals(2, play("a", "Moonlight"));
  }

  @Test
  void halfAnEventIsCutOff() throws InterruptedException {
    play("a", "Rosalie");
    play("a", "Diana");
    discs.tear(3, 3);
    jukebox.start();
    assertEquals(List.of("Rosalie"), hear(0));
    assertEquals(1, play("a", "Moonlight"));
  }

  @ParameterizedTest
  @CsvSource({"0, 2", "42, 1", "abc, 0", "order-2, 0", "abcde, 1"})
  void keysLandWhereKafkaPutsThem(String key, int partition) {
    assertEquals(partition, jukebox.create(new Order("orders", 3, false)).choose(Event.bytes(key)));
  }

  @Test
  void whoeverWaitsHearsItAtOnce() throws Exception {
    log();
    try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
      Future<List<Event>> waiting = pool.submit(() -> log().read(0, 1, 5000));
      Thread.sleep(100);
      play("a", "Diana");
      assertEquals("Diana", waiting.get(1, TimeUnit.SECONDS).getFirst().valueText());
    }
  }

  @Test
  void aThousandAtOnceGetAThousandOffsets() throws InterruptedException {
    Set<Long> offsets = ConcurrentHashMap.newKeySet();
    try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
      for (int i = 0; i < 1000; i++) {
        String value = "song " + i;
        pool.execute(() -> offsets.add(play("a", value)));
      }
    }
    assertEquals(1000, offsets.size());
    jukebox.start();
    assertEquals(1000, log().end());
  }

  @Test
  void whoeverIsSilentLosesTheirPlaces() {
    log();
    Group group = jukebox.group("dancers");
    Seat ann = group.join("ann", List.of("music"), 5000);
    watch.forward(6);
    Seat bo = group.join("bo", List.of("music"), 5000);
    assertEquals(List.of(new Place("music", 0)), bo.places());
    assertThrows(JoinAgain.class, () -> group.beat("ann", ann.generation()));
  }

  @Test
  void onlyTheLastWordOnEachKeyStays() throws InterruptedException {
    for (int i = 0; i < 50; i++) {
      play("key " + i % 3, "word " + i);
    }
    jukebox.sweep();
    assertEquals(List.of("word 47", "word 48", "word 49"), hear(47));
    assertTrue(hear(0).size() < 15);
  }

  @Test
  void sentTwiceItsThereOnce() throws InterruptedException {
    Event event = new Event(-1, 0, Event.bytes("a"), Event.bytes("Diana"), null, 7, 0);
    assertEquals(0, log().append(event));
    jukebox.start();
    assertEquals(0, log().append(event));
    assertEquals(List.of("Diana"), hear(0));
    assertThrows(Skipped.class, () -> log().append(new Event(-1, 0, null, null, null, 7, 2)));
  }
}
`),
  file('ApplicationTest.java', `import org.apache.kafka.clients.admin.Admin;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.clients.producer.KafkaProducer;

/** Starts the box, and lets the programs of the real Kafka talk to it. They don't notice anything. */
@SpringBootTest(properties = {"jukebox.port=0", "jukebox.folder=target/box/\${random.uuid}"})
class ApplicationTest {

  @Autowired
  private KafkaDoor door;

  private Map<String, Object> settings(Map<String, Object> more) {
    Map<String, Object> all = new HashMap<>(more);
    all.put("bootstrap.servers", "localhost:" + door.port());
    return all;
  }

  private void create(String topic) throws Exception {
    try (Admin admin = Admin.create(settings(Map.of()))) {
      admin.createTopics(List.of(new NewTopic(topic, 3, (short) 1))).all().get(10, TimeUnit.SECONDS);
    }
  }

  private KafkaProducer<String, String> producer() {
    return new KafkaProducer<>(settings(Map.of()), new StringSerializer(), new StringSerializer());
  }

  private KafkaConsumer<String, String> consumer(String group) {
    return new KafkaConsumer<>(settings(Map.of("group.id", group, "auto.offset.reset", "earliest", "heartbeat.interval.ms", 100, "enable.auto.commit", false)),
        new StringDeserializer(), new StringDeserializer());
  }

  /** Polls until so many events are there, or ten seconds are over. */
  private List<ConsumerRecord<String, String>> hear(KafkaConsumer<String, String> consumer, int count) {
    List<ConsumerRecord<String, String>> all = new ArrayList<>();
    long until = System.currentTimeMillis() + 10_000;
    while (all.size() < count && System.currentTimeMillis() < until) {
      consumer.poll(Duration.ofMillis(200)).forEach(all::add);
    }
    return all;
  }

  @Test
  void aRealProducerAndARealConsumer() throws Exception {
    create("orders");
    try (var producer = producer(); var consumer = consumer("kitchen")) {
      for (int i = 0; i < 300; i++) {
        var order = new ProducerRecord<>("orders", "table " + i % 7, "order " + i);
        order.headers().add("from", "Zo\\u00eb".getBytes(StandardCharsets.UTF_8));
        producer.send(order);
      }
      producer.flush();
      consumer.subscribe(List.of("orders"));
      var heard = hear(consumer, 300);
      assertEquals(300, heard.size());
      assertEquals("Zo\\u00eb", new String(heard.getFirst().headers().lastHeader("from").value(), StandardCharsets.UTF_8));
      var firstTable = heard.stream().filter(order -> order.key().equals("table 0")).map(ConsumerRecord::value).toList();
      assertEquals(IntStream.range(0, 43).mapToObj(i -> "order " + i * 7).toList(), firstTable);
    }
  }

  @Test
  void aGroupGoesOnWhereItWas() throws Exception {
    create("songs");
    try (var producer = producer()) {
      producer.send(new ProducerRecord<>("songs", "a", "Rosalie")).get(5, TimeUnit.SECONDS);
      try (var consumer = consumer("dancers")) {
        consumer.subscribe(List.of("songs"));
        assertEquals("Rosalie", hear(consumer, 1).getFirst().value());
        consumer.commitSync();
      }
      producer.send(new ProducerRecord<>("songs", "a", "Diana")).get(5, TimeUnit.SECONDS);
      try (var consumer = consumer("dancers")) {
        consumer.subscribe(List.of("songs"));
        assertEquals(List.of("Diana"), hear(consumer, 1).stream().map(ConsumerRecord::value).toList());
      }
    }
  }

  @Test
  void twoShareTheWork() throws Exception {
    create("plates");
    try (var ann = consumer("waiters"); var bo = consumer("waiters")) {
      ann.subscribe(List.of("plates"));
      bo.subscribe(List.of("plates"));
      long until = System.currentTimeMillis() + 10_000;
      while ((ann.assignment().size() + bo.assignment().size() != 3 || ann.assignment().size() == 3 || bo.assignment().size() == 3) && System.currentTimeMillis() < until) {
        ann.poll(Duration.ofMillis(100));
        bo.poll(Duration.ofMillis(100));
      }
      Set<TopicPartition> all = new HashSet<>(ann.assignment());
      all.addAll(bo.assignment());
      assertEquals(3, all.size());
      assertFalse(ann.assignment().isEmpty() || bo.assignment().isEmpty());
    }
  }
}
`),
]
