// The Java of module 14: Jukebox, a small Kafka. What's given, what the learner starts with, and one way to do it.
import { file } from '../parts.js'

export const GIVEN = [
  file('Event.java', `/**
 * One event, as it lies in the log. Key, value and headers are only bytes: the log never looks inside.
 * A sender who wants to be sure that nothing counts twice says who it is, and numbers its events.
 */
record Event(long offset, long time, byte[] key, byte[] value, byte[] headers, long sender, int number) {
  /** The sender of an event that has no name and no number on it. */
  static final long NOBODY = -1;

  static Event of(long time, String key, String value) {
    return new Event(-1, time, bytes(key), bytes(value), null, NOBODY, -1);
  }

  /** The same event, with its place in the log. */
  Event at(long offset) {
    return new Event(offset, time, key, value, headers, sender, number);
  }

  /** The event as bytes, ready for the disc. */
  byte[] toBytes() {
    ByteBuffer out = ByteBuffer.allocate(40 + length(key) + length(value) + length(headers));
    out.putLong(offset).putLong(time).putLong(sender).putInt(number);
    write(out, key);
    write(out, value);
    write(out, headers);
    return out.array();
  }

  /** Makes an event of the bytes that toBytes() has made. */
  static Event fromBytes(byte[] bytes) {
    ByteBuffer in = ByteBuffer.wrap(bytes);
    long offset = in.getLong();
    long time = in.getLong();
    long sender = in.getLong();
    int number = in.getInt();
    return new Event(offset, time, read(in), read(in), read(in), sender, number);
  }

  String keyText() {
    return text(key);
  }

  String valueText() {
    return text(value);
  }

  static byte[] bytes(String text) {
    return text == null ? null : text.getBytes(StandardCharsets.UTF_8);
  }

  static String text(byte[] bytes) {
    return bytes == null ? null : new String(bytes, StandardCharsets.UTF_8);
  }

  private static int length(byte[] part) {
    return part == null ? 0 : part.length;
  }

  /** First how long it is, then the bytes. For nothing at all, the length is -1. */
  private static void write(ByteBuffer out, byte[] part) {
    out.putInt(part == null ? -1 : part.length);
    if (part != null) {
      out.put(part);
    }
  }

  private static byte[] read(ByteBuffer in) {
    int length = in.getInt();
    if (length < 0) {
      return null;
    }
    byte[] part = new byte[length];
    in.get(part);
    return part;
  }
}
`),
  file('Discs.java', `/** One file. You can add something at its end, or cut something off there. What's in the middle stays as it is. */
interface Disc {

  /** How many bytes there are. */
  int size();

  /** So many bytes, from that place on. There are fewer of them if the file ends before that. */
  byte[] read(int from, int count);

  void append(byte[] bytes);

  /** Keeps the first so many bytes, and throws away the rest. */
  void cut(int size);

  /** Takes these bytes in place of everything that was there. */
  void replace(byte[] bytes);
}

/** All the files. Whatever is on them is still there when the power comes back. */
interface Discs {

  /** The file with this name. If there is none, it's made. */
  Disc open(String name);

  /** The names of all files that begin like this, in order. */
  List<String> names(String beginning);

  void remove(String name);

  /** The file for the events from \`first\` on. With all the zeros, names are in the same order as numbers. */
  static String name(String log, long first) {
    return log + "/" + String.format("%020d", first) + ".log";
  }

  /** The number in such a name. */
  static long first(String name) {
    return Long.parseLong(name.substring(name.length() - 24, name.length() - 4));
  }
}

/** Only pretends to be a disc. It's good enough for the browser, and for tests. */
@Component
class MemoryDiscs implements Discs {
  private final Map<String, MemoryDisc> files = new ConcurrentSkipListMap<>();
  private final AtomicLong read = new AtomicLong();
  private volatile MemoryDisc last;

  @Override
  public Disc open(String name) {
    return files.computeIfAbsent(name, n -> new MemoryDisc());
  }

  @Override
  public List<String> names(String beginning) {
    return files.keySet().stream().filter(name -> name.startsWith(beginning)).toList();
  }

  @Override
  public void remove(String name) {
    files.remove(name);
  }

  /** How many bytes have been read since the last time somebody asked. */
  long read() {
    return read.getAndSet(0);
  }

  /** The power goes in the middle of writing: the last bytes are missing, or there are only zeros. */
  void tear(int lost, int zeros) {
    if (last != null) {
      last.cut(Math.max(0, last.size() - lost));
      last.append(new byte[zeros]);
    }
  }

  private class MemoryDisc implements Disc {
    private byte[] bytes = new byte[256];
    private int size;

    @Override
    public synchronized int size() {
      return size;
    }

    @Override
    public synchronized byte[] read(int from, int count) {
      int start = Math.min(Math.max(from, 0), size);
      int end = (int) Math.min((long) start + Math.max(count, 0), size);
      read.addAndGet(end - start);
      return Arrays.copyOfRange(bytes, start, end);
    }

    @Override
    public synchronized void append(byte[] more) {
      if (size + more.length > bytes.length) {
        bytes = Arrays.copyOf(bytes, Math.max(2 * bytes.length, size + more.length));
      }
      System.arraycopy(more, 0, bytes, size, more.length);
      size += more.length;
      last = this;
    }

    @Override
    public synchronized void cut(int size) {
      this.size = Math.min(size, this.size);
    }

    @Override
    public synchronized void replace(byte[] others) {
      bytes = others.clone();
      size = others.length;
    }
  }
}
`),
  file('Keys.java', `/** Makes a number of a key, exactly like Kafka does it. That's why the same key ends up in the same partition there. */
class Keys {

  /** It's called murmur2. It mixes the bytes so well that similar keys get very different numbers. Half of those are negative. */
  static int hash(byte[] key) {
    int mix = 0x5bd1e995;
    int hash = 0x9747b28c ^ key.length;
    int at = 0;
    for (; key.length - at >= 4; at += 4) {
      int four = (key[at] & 0xff) | (key[at + 1] & 0xff) << 8 | (key[at + 2] & 0xff) << 16 | (key[at + 3] & 0xff) << 24;
      four *= mix;
      four ^= four >>> 24;
      four *= mix;
      hash *= mix;
      hash ^= four;
    }
    int rest = 0;
    for (int i = key.length - 1; i >= at; i--) {
      rest = rest << 8 | (key[i] & 0xff);
    }
    if (at < key.length) {
      hash ^= rest;
      hash *= mix;
    }
    hash ^= hash >>> 13;
    hash *= mix;
    hash ^= hash >>> 15;
    return hash;
  }
}
`),
  file('Watch.java', `/** The time. You can turn it forward, so that nobody has to wait for an hour. */
@Component
class Watch {
  private final AtomicLong ahead = new AtomicLong();

  long millis() {
    return System.currentTimeMillis() + ahead.get();
  }

  void forward(long seconds) {
    ahead.addAndGet(seconds * 1000);
  }
}
`),
  file('Refusals.java', `/** Somebody wants to read from a place that isn't there: before the first event, or behind the end. */
@ResponseStatus(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
class OutOfRange extends RuntimeException {
  OutOfRange(long from, long start, long end) {
    super("There is no event " + from + ". You can read from " + start + " to " + end);
  }
}

/** Partitions have been dealt anew since then, or this member isn't in the group any more. */
@ResponseStatus(HttpStatus.CONFLICT)
class JoinAgain extends RuntimeException {
  JoinAgain(String member) {
    super(member + " has to join again");
  }
}

/** A sender has jumped over a number, so something of it must have been lost on the way. */
@ResponseStatus(HttpStatus.CONFLICT)
class Skipped extends RuntimeException {
  Skipped(long sender, int expected, int number) {
    super("Number " + expected + " of sender " + sender + " is missing, and here comes " + number);
  }
}

@ResponseStatus(HttpStatus.BAD_REQUEST)
class BadName extends RuntimeException {
  BadName(String name) {
    super("A topic can't be called " + name + ". Take letters, digits, dots, - and _");
  }
}

@ResponseStatus(HttpStatus.NOT_FOUND)
class NoSuchTopic extends RuntimeException {
  NoSuchTopic(String name) {
    super("There is no topic " + name);
  }
}
`),
  file('Jukebox.java', `/** How a topic was ordered. In a compacted one, only the last event of each key has to stay. */
record Order(String name, int partitions, Boolean compacted) {
  Order {
    compacted = compacted != null && compacted;
  }
}

/** The box itself: all topics and groups, and the discs that they live on. */
@Component
class Jukebox {
  /** The needles are kept in a topic of their own, like in Kafka. */
  static final String NEEDLES = "__consumer_offsets";

  private final Discs discs;
  private final Watch watch;
  private final int most;
  private final Duration keep;
  private Map<String, Order> orders;
  private Map<String, Topic> topics;
  private Map<String, Group> groups;
  private Needles needles;

  Jukebox(Discs discs, Watch watch, @Value("\${jukebox.segment-bytes}") int most, @Value("\${jukebox.keep}") Duration keep) {
    this.discs = discs;
    this.watch = watch;
    this.most = most;
    this.keep = keep;
    start();
  }

  /** Everything begins anew, with nothing but what's on the discs. */
  synchronized void start() {
    orders = new LinkedHashMap<>();
    topics = new ConcurrentSkipListMap<>();
    groups = new ConcurrentSkipListMap<>();
    needles = new Needles(new Log(discs, NEEDLES + "-0", most), watch);
    Disc list = discs.open("topics");
    for (String line : Event.text(list.read(0, list.size())).lines().toList()) {
      String[] words = line.split(" ");
      open(new Order(words[0], Integer.parseInt(words[1]), Boolean.parseBoolean(words[2])));
    }
  }

  private Topic open(Order order) {
    List<Log> logs = new ArrayList<>();
    for (int i = 0; i < order.partitions(); i++) {
      logs.add(new Log(discs, order.name() + "-" + i, most));
    }
    Topic topic = new Topic(order.name(), logs);
    orders.put(order.name(), order);
    topics.put(order.name(), topic);
    return topic;
  }

  /** Makes the topic, unless it's there already. */
  synchronized Topic create(Order order) {
    if (!order.name().matches("[a-zA-Z0-9._-]+")) {
      throw new BadName(order.name());
    }
    Topic known = topics.get(order.name());
    if (known != null) {
      return known;
    }
    discs.open("topics").append(Event.bytes(order.name() + " " + order.partitions() + " " + order.compacted() + "\\n"));
    return open(order);
  }

  Topic topic(String name) {
    Topic topic = topics.get(name);
    if (topic == null) {
      throw new NoSuchTopic(name);
    }
    return topic;
  }

  synchronized List<Order> orders() {
    return List.copyOf(orders.values());
  }

  Needles needles() {
    return needles;
  }

  Group group(String name) {
    return groups.computeIfAbsent(name, n -> new Group(topic -> topics.containsKey(topic) ? topics.get(topic).size() : 0, watch));
  }

  Set<String> groups() {
    return new TreeSet<>(groups.keySet());
  }

  /** A number for a sender. It's so big that nobody else is going to have the same. */
  long newSender() {
    return ThreadLocalRandom.current().nextLong(1L << 48);
  }

  /** Clears up, and says how many events have gone. */
  synchronized int sweep() {
    int gone = needles.sweep();
    for (Order order : orders.values()) {
      Topic topic = topics.get(order.name());
      for (int i = 0; i < order.partitions(); i++) {
        gone += order.compacted() ? topic.partition(i).compact() : topic.partition(i).dropBefore(watch.millis() - keep.toMillis());
      }
    }
    return gone;
  }
}
`),
  file('Counter.java', `record Said(String key, String value, Integer partition, Long sender, Integer number) {}

record Written(int partition, long offset) {}

record Heard(long offset, long time, String key, String value) {}

record PartitionLook(int number, long start, long end, List<String> files) {}

record TopicLook(String name, boolean compacted, List<PartitionLook> partitions) {}

record Joining(String member, List<String> topics, Long session) {}

record Moving(String topic, int partition, long offset, String member, Integer generation) {}

record NeedleLook(String topic, int partition, long offset, long lag) {}

record GroupLook(String name, int generation, List<Seat> members, List<NeedleLook> needles) {}

/** What the page and the tests talk to. At home, there's a second door, for programs that speak Kafka's own language. */
@RestController
class Counter {
  private final Jukebox jukebox;
  private final Watch watch;
  private final Discs discs;

  Counter(Jukebox jukebox, Watch watch, Discs discs) {
    this.jukebox = jukebox;
    this.watch = watch;
    this.discs = discs;
  }

  // ---- Topics and events ----

  @PostMapping("/topics")
  @ResponseStatus(HttpStatus.CREATED)
  void create(@RequestBody Order order) {
    jukebox.create(order);
  }

  @GetMapping("/topics")
  List<TopicLook> topics() {
    return jukebox.orders().stream().map(this::look).toList();
  }

  private TopicLook look(Order order) {
    List<PartitionLook> partitions = new ArrayList<>();
    for (int i = 0; i < order.partitions(); i++) {
      Log log = jukebox.topic(order.name()).partition(i);
      partitions.add(new PartitionLook(i, log.start(), log.end(), discs.names(order.name() + "-" + i + "/")));
    }
    return new TopicLook(order.name(), order.compacted(), partitions);
  }

  @PostMapping("/topics/{topic}/events")
  @ResponseStatus(HttpStatus.CREATED)
  Written say(@PathVariable String topic, @RequestBody Said said) {
    return write(jukebox.topic(topic), said);
  }

  /** The same event so many times, to fill the log. */
  @PostMapping("/topics/{topic}/events/{times}")
  @ResponseStatus(HttpStatus.CREATED)
  Written say(@PathVariable String topic, @PathVariable int times, @RequestBody Said said) {
    Written last = null;
    for (int i = 0; i < times; i++) {
      last = write(jukebox.topic(topic), said);
    }
    return last;
  }

  private Written write(Topic topic, Said said) {
    byte[] key = Event.bytes(said.key());
    int partition = said.partition() != null ? said.partition() : topic.choose(key);
    boolean named = said.sender() != null;
    Event event = new Event(-1, watch.millis(), key, Event.bytes(said.value()), null, named ? said.sender() : Event.NOBODY, named ? said.number() : -1);
    return new Written(partition, topic.partition(partition).append(event));
  }

  @GetMapping("/topics/{topic}/{partition}/events")
  List<Heard> hear(@PathVariable String topic, @PathVariable int partition, @RequestParam(defaultValue = "0") long from,
      @RequestParam(defaultValue = "100") int max, @RequestParam(defaultValue = "0") long wait) throws InterruptedException {
    return jukebox.topic(topic).partition(partition).read(from, max, wait).stream()
        .map(e -> new Heard(e.offset(), e.time(), e.keyText(), e.valueText())).toList();
  }

  @PostMapping("/senders")
  long sender() {
    return jukebox.newSender();
  }

  // ---- Groups ----

  @PostMapping("/groups/{group}/members")
  Seat join(@PathVariable String group, @RequestBody Joining joining) {
    return jukebox.group(group).join(joining.member(), joining.topics(), joining.session() == null ? 10_000 : joining.session());
  }

  @PostMapping("/groups/{group}/members/{member}/heartbeat")
  void beat(@PathVariable String group, @PathVariable String member, @RequestParam int generation) {
    jukebox.group(group).beat(member, generation);
  }

  @DeleteMapping("/groups/{group}/members/{member}")
  void leave(@PathVariable String group, @PathVariable String member) {
    jukebox.group(group).leave(member);
  }

  /** Whoever is a member has to show that it still is. Others may move the needle as they like. */
  @PostMapping("/groups/{group}/needles")
  void move(@PathVariable String group, @RequestBody Moving moving) {
    if (moving.member() != null) {
      jukebox.group(group).beat(moving.member(), moving.generation());
    }
    jukebox.needles().move(group, moving.topic(), moving.partition(), moving.offset());
  }

  @GetMapping("/groups/{group}")
  GroupLook group(@PathVariable String group) {
    List<Seat> members = jukebox.group(group).members();
    List<NeedleLook> needles = new ArrayList<>();
    for (Order order : jukebox.orders()) {
      for (int i = 0; i < order.partitions(); i++) {
        Long offset = jukebox.needles().offset(group, order.name(), i);
        if (offset != null) {
          needles.add(new NeedleLook(order.name(), i, offset, jukebox.topic(order.name()).partition(i).end() - offset));
        }
      }
    }
    return new GroupLook(group, jukebox.group(group).generation(), members, needles);
  }

  @GetMapping("/groups")
  List<GroupLook> groups() {
    return jukebox.groups().stream().map(this::group).toList();
  }

  // ---- What only somebody can do who stands beside the box ----

  @PostMapping("/box/clock/{seconds}")
  void forward(@PathVariable long seconds) {
    watch.forward(seconds);
  }

  @PostMapping("/box/sweep")
  int sweep() {
    return jukebox.sweep();
  }

  /** The power goes, and comes back. If the box was just writing, some bytes are missing, or there are zeros in their place. */
  @PostMapping("/box/crash")
  void crash(@RequestParam(defaultValue = "0") int lost, @RequestParam(defaultValue = "0") int zeros) {
    if (discs instanceof MemoryDiscs memory) {
      memory.tear(lost, zeros);
    }
    jukebox.start();
  }

  /** How many bytes were read from the discs since the last time you asked. */
  @GetMapping("/box/read")
  long read() {
    return discs instanceof MemoryDiscs memory ? memory.read() : 0;
  }
}
`),
  file('application.properties', `# After so many bytes, a log begins a new file. With real Kafka, that's a gigabyte.
jukebox.segment-bytes=2048
# Whatever is older than this may go.
jukebox.keep=1h
`),
]

export const START = {
  'Segment.java': `/** One file of a log. Each event is written as: how many bytes, the checksum, and then those bytes. */
class Segment {
  private final Disc disc;
  private final long first;

  Segment(Disc disc, long first) {
    this.disc = disc;
    this.first = first;
  }

  void append(Event event) {
  }

  /** At most \`max\` events, from this offset on. */
  List<Event> read(long from, int max) {
    return List.of();
  }

  /** Writes the file anew, with only the events that may stay. Says how many had to go. */
  int keep(Predicate<Event> stays) {
    return 0;
  }

  /** The offset that the next event gets. */
  long next() {
    return first;
  }

  /** The time of the newest event in here. */
  long newest() {
    return 0;
  }

  int size() {
    return disc.size();
  }
}
`,
  'Log.java': `/** All events of one partition, one after the other. For now, they lie in a single file. */
class Log {
  /** For an event that has been here before, but nobody remembers where. */
  static final long KNOWN = -1;

  private final Discs discs;
  private final String name;
  private final int most;
  private final Segment segment;

  /** \`most\` says after how many bytes a new file begins. */
  Log(Discs discs, String name, int most) {
    this.discs = discs;
    this.name = name;
    this.most = most;
    this.segment = new Segment(discs.open(Discs.name(name, 0)), 0);
  }

  /** Writes the event at the end, and says which offset it has now. */
  long append(Event event) {
    Event written = event.at(segment.next());
    segment.append(written);
    return written.offset();
  }

  /** At most \`max\` events, from this offset on. If there are none yet, it waits for so many milliseconds. */
  List<Event> read(long from, int max, long wait) throws InterruptedException {
    return segment.read(from, max);
  }

  /** The first offset that you can read from. */
  long start() {
    return 0;
  }

  /** The offset that the next event gets. */
  long end() {
    return segment.next();
  }

  /** Throws away the files that have nothing newer than this in them. The last one stays. Says how many events have gone. */
  int dropBefore(long time) {
    return 0;
  }

  /** Of each key, only the last event stays. The file that's being written to is left alone. Says how many events have gone. */
  int compact() {
    return 0;
  }
}
`,
  'Topic.java': `/** A topic, and its partitions. Each of them is a log of its own. */
class Topic {
  private final String name;
  private final List<Log> partitions;

  Topic(String name, List<Log> partitions) {
    this.name = name;
    this.partitions = partitions;
  }

  /** Where an event with this key belongs. Without a key, everybody has a turn. */
  int choose(byte[] key) {
    return 0;
  }

  Log partition(int number) {
    if (number < 0 || number >= partitions.size()) {
      throw new NoSuchTopic(name + "-" + number);
    }
    return partitions.get(number);
  }

  int size() {
    return partitions.size();
  }
}
`,
  'Needles.java': `/** How far each group has got. It's written into a log, so that nobody has to begin anew after a crash. */
class Needles {
  private final Log log;
  private final Watch watch;

  Needles(Log log, Watch watch) {
    this.log = log;
    this.watch = watch;
  }

  /** The group has dealt with everything before this offset. */
  void move(String group, String topic, int partition, long offset) {
  }

  /** The offset where the group goes on, or null if it has never been here. */
  Long offset(String group, String topic, int partition) {
    return null;
  }

  /** Only the last place of each needle counts. */
  int sweep() {
    return 0;
  }
}
`,
  'Group.java': `/** One partition of a topic. */
record Place(String topic, int partition) {}

/** What a member gets when it joins. The number of the generation changes whenever the partitions are dealt anew. */
record Seat(String member, int generation, List<Place> places) {}

/** Some who share the work. Each partition belongs to one of them only. */
class Group {
  private final ToIntFunction<String> partitions;
  private final Watch watch;

  /** \`partitions\` says how many partitions a topic has. */
  Group(ToIntFunction<String> partitions, Watch watch) {
    this.partitions = partitions;
    this.watch = watch;
  }

  /** Somebody wants to hear these topics. If it's silent for longer than its session, it's out again. */
  synchronized Seat join(String name, List<String> topics, long session) {
    return new Seat(name, 0, List.of());
  }

  /** A sign of life. Throws JoinAgain if the partitions have been dealt anew since then. */
  synchronized void beat(String name, int known) {
  }

  synchronized void leave(String name) {
  }

  synchronized int generation() {
    return 0;
  }

  synchronized List<Seat> members() {
    return List.of();
  }
}
`,
}

export const SOLUTION = {
  'Segment.java': `/** One file of a log. Each event is written as: how many bytes, the checksum, and then those bytes. */
class Segment {
  private static final int HEAD = 8;
  /** After so many bytes at the latest, there's a mark where an event begins. */
  private static final int STEP = 512;

  private final Disc disc;
  private final long first;
  private final TreeMap<Long, Integer> marks = new TreeMap<>();
  private long next;
  private long newest;

  private record Found(Event event, int end) {}

  Segment(Disc disc, long first) {
    this.disc = disc;
    this.first = first;
    lookThrough();
  }

  /** Goes over everything once. If the last event is only there in part, it's cut off. */
  private void lookThrough() {
    marks.clear();
    next = first;
    newest = 0;
    int at = 0;
    for (Found found = look(at); found != null; found = look(at)) {
      note(found.event(), at);
      at = found.end();
    }
    disc.cut(at);
  }

  private void note(Event event, int at) {
    if (marks.isEmpty() || at - marks.lastEntry().getValue() >= STEP) {
      marks.put(event.offset(), at);
    }
    next = event.offset() + 1;
    newest = Math.max(newest, event.time());
  }

  /** The event that begins here, or null if there is none, or not all of it. */
  private Found look(int at) {
    byte[] head = disc.read(at, HEAD);
    if (head.length < HEAD) {
      return null;
    }
    ByteBuffer numbers = ByteBuffer.wrap(head);
    int length = numbers.getInt();
    int checksum = numbers.getInt();
    byte[] bytes = disc.read(at + HEAD, length);
    if (length <= 0 || bytes.length < length || checksum(bytes) != checksum) {
      return null;
    }
    return new Found(Event.fromBytes(bytes), at + HEAD + length);
  }

  private static byte[] pack(Event event) {
    byte[] bytes = event.toBytes();
    return ByteBuffer.allocate(HEAD + bytes.length).putInt(bytes.length).putInt(checksum(bytes)).put(bytes).array();
  }

  private static int checksum(byte[] bytes) {
    CRC32 sum = new CRC32();
    sum.update(bytes);
    return (int) sum.getValue();
  }

  void append(Event event) {
    note(event, disc.size());
    disc.append(pack(event));
  }

  /** At most \`max\` events, from this offset on. */
  List<Event> read(long from, int max) {
    List<Event> events = new ArrayList<>();
    Map.Entry<Long, Integer> mark = marks.floorEntry(from);
    Found found = look(mark == null ? 0 : mark.getValue());
    while (found != null && events.size() < max) {
      if (found.event().offset() >= from) {
        events.add(found.event());
      }
      found = look(found.end());
    }
    return events;
  }

  /** Writes the file anew, with only the events that may stay. Says how many had to go. */
  int keep(Predicate<Event> stays) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    int gone = 0;
    for (Event event : read(first, Integer.MAX_VALUE)) {
      if (stays.test(event)) {
        out.writeBytes(pack(event));
      } else {
        gone++;
      }
    }
    if (gone > 0) {
      disc.replace(out.toByteArray());
      lookThrough();
    }
    return gone;
  }

  /** The offset that the next event gets. */
  long next() {
    return next;
  }

  /** The time of the newest event in here. */
  long newest() {
    return newest;
  }

  int size() {
    return disc.size();
  }
}
`,
  'Log.java': `/** All events of one partition, one after the other. They lie in several files, so that the old ones can go. */
class Log {
  /** For an event that has been here before, but nobody remembers where. */
  static final long KNOWN = -1;

  private final Discs discs;
  private final String name;
  private final int most;
  private final TreeMap<Long, Segment> segments = new TreeMap<>();
  private final Map<Long, Last> senders = new HashMap<>();

  private record Last(int number, long offset) {}

  /** \`most\` says after how many bytes a new file begins. */
  Log(Discs discs, String name, int most) {
    this.discs = discs;
    this.name = name;
    this.most = most;
    for (String file : discs.names(name + "/")) {
      begin(Discs.first(file));
    }
    if (segments.isEmpty()) {
      begin(0);
    }
    for (Segment segment : segments.values()) {
      segment.read(0, Integer.MAX_VALUE).forEach(this::remember);
    }
  }

  private Segment begin(long first) {
    Segment segment = new Segment(discs.open(Discs.name(name, first)), first);
    segments.put(first, segment);
    return segment;
  }

  private void remember(Event event) {
    if (event.sender() != Event.NOBODY) {
      senders.put(event.sender(), new Last(event.number(), event.offset()));
    }
  }

  /** Writes the event at the end, and says which offset it has now. */
  synchronized long append(Event event) {
    Last last = senders.get(event.sender());
    if (last != null && event.number() <= last.number()) {
      return event.number() == last.number() ? last.offset() : KNOWN;
    }
    if (last != null && event.number() > last.number() + 1) {
      throw new Skipped(event.sender(), last.number() + 1, event.number());
    }
    Segment segment = segments.lastEntry().getValue();
    if (segment.size() >= most) {
      segment = begin(segment.next());
    }
    Event written = event.at(segment.next());
    segment.append(written);
    remember(written);
    notifyAll();
    return written.offset();
  }

  /** At most \`max\` events, from this offset on. If there are none yet, it waits for so many milliseconds. */
  synchronized List<Event> read(long from, int max, long wait) throws InterruptedException {
    if (from < start() || from > end()) {
      throw new OutOfRange(from, start(), end());
    }
    long until = System.currentTimeMillis() + wait;
    while (from == end()) {
      long left = until - System.currentTimeMillis();
      if (left <= 0) {
        return List.of();
      }
      wait(left);
    }
    List<Event> events = new ArrayList<>();
    for (Segment segment : segments.tailMap(segments.floorKey(from)).values()) {
      if (events.size() == max) {
        break;
      }
      events.addAll(segment.read(from, max - events.size()));
    }
    return events;
  }

  /** The first offset that you can read from. */
  synchronized long start() {
    return segments.firstKey();
  }

  /** The offset that the next event gets. */
  synchronized long end() {
    return segments.lastEntry().getValue().next();
  }

  /** Throws away the files that have nothing newer than this in them. The last one stays. Says how many events have gone. */
  synchronized int dropBefore(long time) {
    int gone = 0;
    while (segments.size() > 1 && segments.firstEntry().getValue().newest() < time) {
      gone += segments.firstEntry().getValue().read(0, Integer.MAX_VALUE).size();
      discs.remove(Discs.name(name, segments.firstKey()));
      segments.remove(segments.firstKey());
    }
    return gone;
  }

  /** Of each key, only the last event stays. The file that's being written to is left alone. Says how many events have gone. */
  synchronized int compact() {
    Map<ByteBuffer, Long> last = new HashMap<>();
    for (Segment segment : segments.values()) {
      for (Event event : segment.read(0, Integer.MAX_VALUE)) {
        if (event.key() != null) {
          last.put(ByteBuffer.wrap(event.key()), event.offset());
        }
      }
    }
    int gone = 0;
    for (Segment segment : segments.headMap(segments.lastKey()).values()) {
      gone += segment.keep(event -> event.key() == null || last.get(ByteBuffer.wrap(event.key())) == event.offset());
    }
    return gone;
  }
}
`,
  'Topic.java': `/** A topic, and its partitions. Each of them is a log of its own. */
class Topic {
  private final String name;
  private final List<Log> partitions;
  private final AtomicInteger turn = new AtomicInteger();

  Topic(String name, List<Log> partitions) {
    this.name = name;
    this.partitions = partitions;
  }

  /** Where an event with this key belongs. Without a key, everybody has a turn. */
  int choose(byte[] key) {
    int number = key == null ? turn.getAndIncrement() : Keys.hash(key);
    return (number & Integer.MAX_VALUE) % partitions.size();
  }

  Log partition(int number) {
    if (number < 0 || number >= partitions.size()) {
      throw new NoSuchTopic(name + "-" + number);
    }
    return partitions.get(number);
  }

  int size() {
    return partitions.size();
  }
}
`,
  'Needles.java': `/** How far each group has got. It's written into a log, so that nobody has to begin anew after a crash. */
class Needles {
  private final Log log;
  private final Watch watch;
  private final Map<String, Long> offsets = new ConcurrentHashMap<>();

  Needles(Log log, Watch watch) {
    this.log = log;
    this.watch = watch;
    try {
      for (Event event : log.read(log.start(), Integer.MAX_VALUE, 0)) {
        offsets.put(event.keyText(), Long.parseLong(event.valueText()));
      }
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  /** With a slash between them, as there's none in the name of a topic. */
  private static String key(String group, String topic, int partition) {
    return group + "/" + topic + "/" + partition;
  }

  /** The group has dealt with everything before this offset. */
  void move(String group, String topic, int partition, long offset) {
    log.append(Event.of(watch.millis(), key(group, topic, partition), String.valueOf(offset)));
    offsets.put(key(group, topic, partition), offset);
  }

  /** The offset where the group goes on, or null if it has never been here. */
  Long offset(String group, String topic, int partition) {
    return offsets.get(key(group, topic, partition));
  }

  /** Only the last place of each needle counts. */
  int sweep() {
    return log.compact();
  }
}
`,
  'Group.java': `/** One partition of a topic. */
record Place(String topic, int partition) {}

/** What a member gets when it joins. The number of the generation changes whenever the partitions are dealt anew. */
record Seat(String member, int generation, List<Place> places) {}

/** Some who share the work. Each partition belongs to one of them only. */
class Group {
  private final ToIntFunction<String> partitions;
  private final Watch watch;
  private final Map<String, Member> members = new TreeMap<>();
  private int generation;

  private static class Member {
    private List<String> topics;
    private long session;
    private long seen;
    private final List<Place> places = new ArrayList<>();
  }

  /** \`partitions\` says how many partitions a topic has. */
  Group(ToIntFunction<String> partitions, Watch watch) {
    this.partitions = partitions;
    this.watch = watch;
  }

  /** Somebody wants to hear these topics. If it's silent for longer than its session, it's out again. */
  synchronized Seat join(String name, List<String> topics, long session) {
    lookAround();
    Member member = members.computeIfAbsent(name, n -> new Member());
    boolean changed = !topics.equals(member.topics);
    member.topics = topics;
    member.session = session;
    member.seen = watch.millis();
    if (changed) {
      deal();
    }
    return new Seat(name, generation, List.copyOf(member.places));
  }

  /** A sign of life. Throws JoinAgain if the partitions have been dealt anew since then. */
  synchronized void beat(String name, int known) {
    lookAround();
    Member member = members.get(name);
    if (member == null || known != generation) {
      throw new JoinAgain(name);
    }
    member.seen = watch.millis();
  }

  synchronized void leave(String name) {
    lookAround();
    if (members.remove(name) != null) {
      deal();
    }
  }

  /** Whoever has been silent for too long is out. */
  private void lookAround() {
    if (members.values().removeIf(member -> watch.millis() - member.seen > member.session)) {
      deal();
    }
  }

  /** Everybody lays down their cards, and all partitions are dealt anew. */
  private void deal() {
    generation++;
    members.values().forEach(member -> member.places.clear());
    Set<String> topics = new TreeSet<>();
    members.values().forEach(member -> topics.addAll(member.topics));
    for (String topic : topics) {
      List<Member> wanting = members.values().stream().filter(m -> m.topics.contains(topic)).toList();
      for (int i = 0; i < partitions.applyAsInt(topic); i++) {
        wanting.stream().min(Comparator.comparingInt(m -> m.places.size())).orElseThrow().places.add(new Place(topic, i));
      }
    }
  }

  synchronized int generation() {
    return generation;
  }

  synchronized List<Seat> members() {
    lookAround();
    return members.entrySet().stream().map(e -> new Seat(e.getKey(), generation, List.copyOf(e.getValue().places))).toList();
  }
}
`,
}
