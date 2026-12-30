// The Java of module 6: Ember, a small Redis. What's given, what the learner starts with, and one way to do it.
import { file } from '../parts.js'

const REPLY = `/** What a server like Redis can answer. There are only these five kinds. */
sealed interface Reply permits Simple, Failure, Whole, Bulk, Many {

  /** The way redis-cli shows it to people. */
  String shown();
}

/** A short word, like OK. */
record Simple(String text) implements Reply {
  public String shown() {
    return text;
  }
}

record Failure(String message) implements Reply {
  public String shown() {
    return "(error) " + message;
  }
}

record Whole(long number) implements Reply {
  public String shown() {
    return "(integer) " + number;
  }
}

/** A text that somebody has stored, or null if there is none. */
record Bulk(String text) implements Reply {
  public String shown() {
    return text == null ? "(nil)" : "\\"" + text.replace("\\\\", "\\\\\\\\").replace("\\"", "\\\\\\"").replace("\\r", "\\\\r").replace("\\n", "\\\\n") + "\\"";
  }
}

record Many(List<Reply> replies) implements Reply {
  public String shown() {
    if (replies.isEmpty()) {
      return "(empty array)";
    }
    List<String> lines = new ArrayList<>();
    int width = String.valueOf(replies.size()).length();
    for (int i = 0; i < replies.size(); i++) {
      String number = String.valueOf(i + 1);
      lines.add(" ".repeat(width - number.length()) + number + ") " + replies.get(i).shown());
    }
    return String.join("\\n", lines);
  }
}

/** Somebody has asked for something that can't be done. The message goes to them as it is. */
class CommandException extends RuntimeException {
  CommandException(String message) {
    super(message);
  }
}
`

const STORED = `/** What a key can hold. For now, there are two kinds. */
sealed interface Stored permits Text, Row {}

record Text(String text) implements Stored {}

/** A list. Things come and go at both ends. */
record Row(LinkedList<String> texts) implements Stored {}
`

const PAPER = `/** What's written here is still there when the power comes back. At home, it's a real file. */
interface Paper {

  /** Writes something behind all the rest. */
  void append(byte[] bytes);

  byte[] read();

  /** Takes these bytes in place of everything that was there. */
  void replace(byte[] bytes);
}

/** Only pretends to be paper. It's good enough for the browser, and for tests. */
@Component
class MemoryPaper implements Paper {
  private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();

  public void append(byte[] more) {
    bytes.writeBytes(more);
  }

  public byte[] read() {
    return bytes.toByteArray();
  }

  public void replace(byte[] others) {
    bytes.reset();
    bytes.writeBytes(others);
  }
}
`

const WATCH = `/** The time. You can turn it forward, so that nobody has to wait for an hour. */
@Component
class Watch {
  private volatile long ahead = 0;

  long millis() {
    return System.currentTimeMillis() + ahead;
  }

  void forward(long seconds) {
    ahead = ahead + seconds * 1000;
  }
}
`

const MACHINE = `/** The machine that Ember runs on. You can pull its plug. */
@Component
class Machine {
  private final Paper paper;
  private final Watch watch;
  private final int most;
  private volatile Ember ember;

  Machine(Paper paper, Watch watch, @Value("\${ember.max-keys}") int most) {
    this.paper = paper;
    this.watch = watch;
    this.most = most;
    this.ember = new Ember(paper, watch, most);
  }

  Ember ember() {
    return ember;
  }

  int most() {
    return most;
  }

  /** Answers everything that comes in over a cable, until nobody says anything any more. */
  void talk(InputStream in, OutputStream out) throws IOException {
    try {
      for (List<String> words = Wire.read(in); words != null; words = Wire.read(in)) {
        out.write(Wire.write(ember.run(words)));
        if (in.available() == 0) {
          out.flush();
        }
      }
    } catch (WireException e) {
      out.write(Wire.write(new Failure("ERR Protocol error: " + e.getMessage())));
    } catch (EOFException e) {
      // They hung up in the middle of a word. There's nobody left to answer.
    }
    out.flush();
  }

  /**
   * The power goes, and comes back. Everything in the memory is lost. If it went while Ember
   * was writing, the last few bytes never made it onto the paper either.
   */
  synchronized void crash(int lost) {
    if (lost > 0) {
      byte[] all = paper.read();
      paper.replace(Arrays.copyOf(all, Math.max(0, all.length - lost)));
    }
    ember = new Ember(paper, watch, most);
  }
}
`

const CONSOLE = `/** Makes words out of a line. What's in quotes stays together. */
class Line {

  static List<String> split(String line) {
    List<String> words = new ArrayList<>();
    StringBuilder word = new StringBuilder();
    boolean open = false;
    boolean started = false;
    for (char c : line.toCharArray()) {
      if (c == '"') {
        open = !open;
        started = true;
      } else if (c == ' ' && !open) {
        if (started) {
          words.add(word.toString());
        }
        word = new StringBuilder();
        started = false;
      } else {
        word.append(c);
        started = true;
      }
    }
    if (started) {
      words.add(word.toString());
    }
    return words;
  }
}

record Typed(String line) {}

record Raw(String raw) {}

record Work(List<String> put, List<String> remove) {}

/** One thing in the memory, for the page. The seconds that are left are null if it stays for ever. */
record Glow(String key, String kind, String value, Long left) {}

record Look(int most, int drawers, int paper, List<Glow> items) {}

/** What the page and the tests talk to. */
@RestController
class Console {
  private final Machine machine;
  private final Paper paper;
  private final Watch watch;

  Console(Machine machine, Paper paper, Watch watch) {
    this.machine = machine;
    this.paper = paper;
    this.watch = watch;
  }

  /** One line, as you'd type it into redis-cli. */
  @PostMapping("/api/command")
  Map<String, String> command(@RequestBody Typed typed) {
    List<String> words = Line.split(typed.line());
    return Map.of("says", words.isEmpty() ? "" : machine.ember().run(words).shown());
  }

  /** What's really in the memory. Looking at it this way doesn't count as using it. */
  @GetMapping("/api/memory")
  Look memory() {
    List<Glow> items = machine.ember().items().stream().map(this::glow).toList();
    return new Look(machine.most(), machine.ember().drawers(), paper.read().length, items);
  }

  private Glow glow(Item item) {
    Long left = item.until == Item.NEVER ? null : (item.until - watch.millis() + 500) / 1000;
    return switch (item.value) {
      case Text text -> new Glow(item.key, "string", text.text(), left);
      case Row row -> new Glow(item.key, "list", String.join(", ", row.texts()), left);
    };
  }

  @PostMapping("/api/clock/{seconds}")
  long forward(@PathVariable long seconds) {
    watch.forward(seconds);
    return seconds;
  }

  @PostMapping("/api/sweep")
  int sweep() {
    return machine.ember().sweep();
  }

  /** So many visitors are counted, and all of them come at the same time. */
  @PostMapping("/api/rush/{visitors}")
  Map<String, String> rush(@PathVariable int visitors) {
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      for (int i = 0; i < visitors; i++) {
        pool.submit(() -> machine.ember().run(List.of("INCR", "visitors")));
      }
    }
    return Map.of("says", machine.ember().run(List.of("GET", "visitors")).shown());
  }

  /** What comes back over the cable if you send this. */
  @PostMapping("/api/wire")
  Map<String, String> wire(@RequestBody Raw raw) throws IOException {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    machine.talk(new ByteArrayInputStream(raw.raw().getBytes(StandardCharsets.UTF_8)), out);
    return Map.of("raw", out.toString(StandardCharsets.UTF_8));
  }

  @GetMapping("/api/paper")
  Map<String, String> paper() {
    return Map.of("raw", new String(paper.read(), StandardCharsets.UTF_8));
  }

  @PostMapping("/api/crash")
  Look crash(@RequestParam(defaultValue = "0") int lost) {
    machine.crash(lost);
    return memory();
  }

  /** Tries out your table: puts all of these in, each with its place in the list, and takes some out again. */
  @PostMapping("/api/table")
  Map<String, Object> table(@RequestBody Work work) {
    HashTable<Integer> table = new HashTable<>();
    for (int i = 0; i < work.put().size(); i++) {
      table.put(work.put().get(i), i);
    }
    List<String> removed = work.remove().stream().map(key -> String.valueOf(table.remove(key))).toList();
    List<String> found = work.put().stream().map(key -> String.valueOf(table.get(key))).toList();
    List<Integer> values = table.values().stream().sorted().toList();
    return Map.of("size", table.size(), "drawers", table.drawers(), "removed", removed, "found", found, "values", values);
  }
}
`

export const GIVEN = [
  file('Reply.java', REPLY),
  file('Stored.java', STORED),
  file('Paper.java', PAPER),
  file('Watch.java', WATCH),
  file('Machine.java', MACHINE),
  file('Console.java', CONSOLE),
  file('application.properties', `# When there are more keys than this, somebody has to go.
ember.max-keys=24
`),
]

// ---- What the learner starts with ----

const ITEM = `/** One thing in the memory: its key, what it holds, and when it's over. */
class Item {
  static final long NEVER = 0;

  final String key;
  Stored value;
  long until = NEVER;

  Item(String key, Stored value) {
    this.key = key;
    this.value = value;
  }
}
`

export const START = {
  'HashTable.java': `/** Finds a value by its key, without looking through all the others. No map from Java in here! */
class HashTable<V> {

  void put(String key, V value) {
  }

  /** The value, or null if there's no such key. */
  V get(String key) {
    return null;
  }

  /** Takes the key out, and gives back what it had, or null. */
  V remove(String key) {
    return null;
  }

  /** All values, in any order. */
  List<V> values() {
    return List.of();
  }

  int size() {
    return 0;
  }

  int drawers() {
    return 0;
  }

  /** Java can't make an array of a generic type by itself. This is how everybody does it. */
  @SuppressWarnings("unchecked")
  private static <T> T[] array(int size) {
    return (T[]) new Object[size];
  }
}
`,
  'Item.java': ITEM,
  'Store.java': `/** Everything that's in the memory right now. */
class Store {
  private final HashTable<Item> table = new HashTable<>();
  private final Watch watch;
  private final int most;
  private final Consumer<String> gone;

  /** Tell \`gone\` the key of everything that you throw out by yourself. You'll need that much later. */
  Store(Watch watch, int most, Consumer<String> gone) {
    this.watch = watch;
    this.most = most;
    this.gone = gone;
  }

  Item find(String key) {
    return null;
  }

  Item put(String key, Stored value) {
    return new Item(key, value);
  }

  boolean remove(String key) {
    return false;
  }

  /** Throws out everything that's over, and says how many it was. */
  int sweep() {
    return 0;
  }

  List<Item> items() {
    return List.of();
  }

  int drawers() {
    return table.drawers();
  }
}
`,
  'Ember.java': `/** Understands the commands, and answers them. */
class Ember {
  /** How many words each command has, with its own name. -3 means: 3 or more. Redis keeps the same list. */
  private static final Map<String, Integer> WORDS = Map.ofEntries(
      Map.entry("PING", -1),
      Map.entry("ECHO", 2));

  private final Paper paper;
  private final Watch watch;
  private final Store store;

  Ember(Paper paper, Watch watch, int most) {
    this.paper = paper;
    this.watch = watch;
    this.store = new Store(watch, most, key -> {});
  }

  Reply run(List<String> words) {
    String name = words.get(0).toUpperCase();
    try {
      check(name, words);
      return answer(name, words);
    } catch (CommandException e) {
      return new Failure(e.getMessage());
    }
  }

  private void check(String name, List<String> words) {
    Integer needed = WORDS.get(name);
    if (needed == null) {
      String others = String.join("", words.stream().skip(1).map(word -> "'" + word + "' ").toList());
      throw new CommandException("ERR unknown command '" + words.get(0) + "', with args beginning with: " + others);
    }
    if (needed > 0 ? words.size() != needed : words.size() < -needed) {
      throw new CommandException("ERR wrong number of arguments for '" + name.toLowerCase() + "' command");
    }
  }

  private Reply answer(String name, List<String> words) {
    return switch (name) {
      case "PING" -> words.size() == 1 ? new Simple("PONG") : new Bulk(words.get(1));
      case "ECHO" -> new Bulk(words.get(1));
      default -> throw new IllegalStateException(name + " is in the list, but nobody answers it");
    };
  }

  int sweep() {
    return store.sweep();
  }

  List<Item> items() {
    return store.items();
  }

  int drawers() {
    return store.drawers();
  }
}
`,
  'Wire.java': `/** Somebody doesn't stick to the protocol. */
class WireException extends RuntimeException {
  WireException(String message) {
    super(message);
  }
}

/** The language that Redis speaks on the cable. */
class Wire {

  /** A reply, ready for the cable. */
  static byte[] write(Reply reply) {
    return new byte[0];
  }

  /** A command, ready for the cable or the paper. */
  static byte[] command(List<String> words) {
    return new byte[0];
  }

  /** The words of the next command, or null if there's none any more. */
  static List<String> read(InputStream in) throws IOException {
    return null;
  }
}
`,
}

// ---- One way to do it ----

export const SOLUTION = {
  'HashTable.java': `/** Finds a value by its key, without looking through all the others. */
class HashTable<V> {

  private static class Entry<V> {
    final String key;
    V value;
    Entry<V> next;

    Entry(String key, V value, Entry<V> next) {
      this.key = key;
      this.value = value;
      this.next = next;
    }
  }

  private Entry<V>[] drawers = array(8);
  private int size = 0;

  void put(String key, V value) {
    Entry<V> found = find(key);
    if (found != null) {
      found.value = value;
      return;
    }
    if (size == drawers.length) {
      grow();
    }
    int drawer = drawerOf(key);
    drawers[drawer] = new Entry<>(key, value, drawers[drawer]);
    size++;
  }

  /** The value, or null if there's no such key. */
  V get(String key) {
    Entry<V> found = find(key);
    return found == null ? null : found.value;
  }

  /** Takes the key out, and gives back what it had, or null. */
  V remove(String key) {
    int drawer = drawerOf(key);
    Entry<V> before = null;
    for (Entry<V> at = drawers[drawer]; at != null; at = at.next) {
      if (at.key.equals(key)) {
        if (before == null) {
          drawers[drawer] = at.next;
        } else {
          before.next = at.next;
        }
        size--;
        return at.value;
      }
      before = at;
    }
    return null;
  }

  /** All values, in any order. */
  List<V> values() {
    List<V> values = new ArrayList<>();
    for (Entry<V> first : drawers) {
      for (Entry<V> at = first; at != null; at = at.next) {
        values.add(at.value);
      }
    }
    return values;
  }

  int size() {
    return size;
  }

  int drawers() {
    return drawers.length;
  }

  private Entry<V> find(String key) {
    for (Entry<V> at = drawers[drawerOf(key)]; at != null; at = at.next) {
      if (at.key.equals(key)) {
        return at;
      }
    }
    return null;
  }

  private int drawerOf(String key) {
    return Math.floorMod(key.hashCode(), drawers.length);
  }

  /** Twice as many drawers. Everybody has to move, because the rest of the division is another one now. */
  private void grow() {
    Entry<V>[] old = drawers;
    drawers = array(old.length * 2);
    for (Entry<V> first : old) {
      Entry<V> at = first;
      while (at != null) {
        Entry<V> next = at.next;
        int drawer = drawerOf(at.key);
        at.next = drawers[drawer];
        drawers[drawer] = at;
        at = next;
      }
    }
  }

  /** Java can't make an array of a generic type by itself. This is how everybody does it. */
  @SuppressWarnings("unchecked")
  private static <V> Entry<V>[] array(int size) {
    return (Entry<V>[]) new Entry[size];
  }
}
`,
  'Item.java': `/** One thing in the memory: its key, what it holds, and when it's over. */
class Item {
  static final long NEVER = 0;

  final String key;
  Stored value;
  long until = NEVER;

  /** Its neighbours in the queue: who was used just after it, and who just before. */
  Item newer;
  Item older;

  Item(String key, Stored value) {
    this.key = key;
    this.value = value;
  }
}
`,
  'Store.java': `/** Everything that's in the memory right now. */
class Store {
  private final HashTable<Item> table = new HashTable<>();
  private final Watch watch;
  private final int most;
  private final Consumer<String> gone;

  private Item newest;
  private Item oldest;

  /** While the paper is read, nothing goes by itself. Whatever has gone is on the paper, too. */
  private boolean reading = false;

  Store(Watch watch, int most, Consumer<String> gone) {
    this.watch = watch;
    this.most = most;
    this.gone = gone;
  }

  void reading(boolean reading) {
    this.reading = reading;
  }

  boolean isReading() {
    return reading;
  }

  /** What's there and still good. From now on it's the one that was used last. */
  Item find(String key) {
    Item item = table.get(key);
    if (item == null) {
      return null;
    }
    if (isOver(item)) {
      drop(item);
      return null;
    }
    unhook(item);
    hook(item);
    return item;
  }

  /** Something new, or something else in its place. If it gets too crowded, the oldest one goes first. */
  Item put(String key, Stored value) {
    remove(key);
    if (table.size() >= most && !reading) {
      drop(oldest);
    }
    Item item = new Item(key, value);
    table.put(key, item);
    hook(item);
    return item;
  }

  boolean remove(String key) {
    Item item = table.remove(key);
    if (item == null) {
      return false;
    }
    unhook(item);
    return true;
  }

  /** Throws out everything that's over, and says how many it was. */
  int sweep() {
    List<Item> over = table.values().stream().filter(this::isOver).toList();
    over.forEach(this::drop);
    return over.size();
  }

  /** From the one that was used last to the one that nobody has asked for in the longest time. */
  List<Item> items() {
    List<Item> items = new ArrayList<>();
    for (Item at = newest; at != null; at = at.older) {
      items.add(at);
    }
    return items;
  }

  int drawers() {
    return table.drawers();
  }

  private boolean isOver(Item item) {
    return !reading && item.until != Item.NEVER && item.until <= watch.millis();
  }

  /** Nobody has asked for this, so somebody has to be told. */
  private void drop(Item item) {
    remove(item.key);
    gone.accept(item.key);
  }

  /** To the front of the queue. */
  private void hook(Item item) {
    item.older = newest;
    item.newer = null;
    if (newest != null) {
      newest.newer = item;
    }
    newest = item;
    if (oldest == null) {
      oldest = item;
    }
  }

  /** Out of the queue. Its neighbours take each other's hands. */
  private void unhook(Item item) {
    if (item.newer == null) {
      newest = item.older;
    } else {
      item.newer.older = item.older;
    }
    if (item.older == null) {
      oldest = item.newer;
    } else {
      item.older.newer = item.newer;
    }
  }
}
`,
  'Ember.java': `/** Understands the commands, and answers them, one after the other. */
class Ember {
  /** How many words each command has, with its own name. -3 means: 3 or more. Redis keeps the same list. */
  private static final Map<String, Integer> WORDS = Map.ofEntries(
      Map.entry("PING", -1), Map.entry("ECHO", 2), Map.entry("SET", -3), Map.entry("GET", 2), Map.entry("DEL", -2),
      Map.entry("EXISTS", -2), Map.entry("INCR", 2), Map.entry("INCRBY", 3), Map.entry("APPEND", 3), Map.entry("STRLEN", 2),
      Map.entry("KEYS", 2), Map.entry("DBSIZE", 1), Map.entry("TYPE", 2), Map.entry("EXPIRE", 3), Map.entry("PEXPIREAT", 3),
      Map.entry("TTL", 2), Map.entry("PERSIST", 2), Map.entry("LPUSH", -3), Map.entry("RPUSH", -3), Map.entry("LPOP", 2),
      Map.entry("RPOP", 2), Map.entry("LLEN", 2), Map.entry("LRANGE", 4), Map.entry("BGREWRITEAOF", 1));

  private final Paper paper;
  private final Watch watch;
  private final Store store;

  Ember(Paper paper, Watch watch, int most) {
    this.paper = paper;
    this.watch = watch;
    this.store = new Store(watch, most, key -> note("DEL", key));
    remember();
  }

  synchronized Reply run(List<String> words) {
    String name = words.get(0).toUpperCase();
    try {
      check(name, words);
      return answer(name, words);
    } catch (CommandException e) {
      return new Failure(e.getMessage());
    }
  }

  private void check(String name, List<String> words) {
    Integer needed = WORDS.get(name);
    if (needed == null) {
      String others = String.join("", words.stream().skip(1).map(word -> "'" + word + "' ").toList());
      throw new CommandException("ERR unknown command '" + words.get(0) + "', with args beginning with: " + others);
    }
    if (needed > 0 ? words.size() != needed : words.size() < -needed) {
      throw new CommandException("ERR wrong number of arguments for '" + name.toLowerCase() + "' command");
    }
  }

  private Reply answer(String name, List<String> words) {
    String key = words.size() > 1 ? words.get(1) : null;
    return switch (name) {
      case "PING" -> words.size() == 1 ? new Simple("PONG") : new Bulk(key);
      case "ECHO" -> new Bulk(key);
      case "SET" -> set(words);
      case "GET" -> new Bulk(text(store.find(key)));
      case "DEL" -> new Whole(words.stream().skip(1).filter(this::delete).count());
      case "EXISTS" -> new Whole(words.stream().skip(1).filter(k -> store.find(k) != null).count());
      case "INCR" -> add(key, 1);
      case "INCRBY" -> add(key, number(words.get(2)));
      case "APPEND" -> append(key, words.get(2));
      case "STRLEN" -> new Whole(length(text(store.find(key))));
      case "KEYS" -> keys(key);
      case "DBSIZE" -> size();
      case "TYPE" -> new Simple(type(store.find(key)));
      case "EXPIRE" -> expire(key, watch.millis() + number(words.get(2)) * 1000);
      case "PEXPIREAT" -> expire(key, number(words.get(2)));
      case "TTL" -> new Whole(left(store.find(key)));
      case "PERSIST" -> persist(key);
      case "LPUSH", "RPUSH" -> push(name, words);
      case "LPOP", "RPOP" -> pop(name, key);
      case "LLEN" -> new Whole(row(store.find(key)).size());
      case "LRANGE" -> range(key, number(words.get(2)), number(words.get(3)));
      case "BGREWRITEAOF" -> rewrite();
      default -> throw new IllegalStateException(name + " is in the list, but nobody answers it");
    };
  }

  // ---- Texts and numbers ----

  private Reply set(List<String> words) {
    String key = words.get(1);
    long until = words.size() == 3 ? Item.NEVER : until(words);
    store.put(key, new Text(words.get(2))).until = until;
    if (until == Item.NEVER) {
      note("SET", key, words.get(2));
    } else {
      note("SET", key, words.get(2), "PXAT", String.valueOf(until));
    }
    return new Simple("OK");
  }

  /** EX says how many seconds from now, PXAT the very millisecond. Only that one still makes sense on the paper. */
  private long until(List<String> words) {
    String option = words.get(3).toUpperCase();
    if (words.size() != 5 || !List.of("EX", "PXAT").contains(option)) {
      throw new CommandException("ERR syntax error");
    }
    long number = number(words.get(4));
    if (number <= 0) {
      throw new CommandException("ERR invalid expire time in 'set' command");
    }
    return option.equals("EX") ? watch.millis() + number * 1000 : number;
  }

  private boolean delete(String key) {
    if (store.find(key) == null) {
      return false;
    }
    store.remove(key);
    note("DEL", key);
    return true;
  }

  private Reply add(String key, long more) {
    Item item = store.find(key);
    long sum = (item == null ? 0 : number(text(item))) + more;
    change(item, key, String.valueOf(sum));
    note("INCRBY", key, String.valueOf(more));
    return new Whole(sum);
  }

  private Reply append(String key, String more) {
    Item item = store.find(key);
    String all = (item == null ? "" : text(item)) + more;
    change(item, key, all);
    note("APPEND", key, more);
    return new Whole(length(all));
  }

  /** Another text for a key. If it was there before, its time goes on. */
  private void change(Item item, String key, String text) {
    if (item == null) {
      store.put(key, new Text(text));
    } else {
      item.value = new Text(text);
    }
  }

  private static long length(String text) {
    return text == null ? 0 : text.getBytes(StandardCharsets.UTF_8).length;
  }

  // ---- Keys and their time ----

  private Reply keys(String pattern) {
    store.sweep();
    boolean open = pattern.endsWith("*");
    String start = open ? pattern.substring(0, pattern.length() - 1) : pattern;
    return new Many(store.items().stream().map(item -> item.key).filter(key -> open ? key.startsWith(start) : key.equals(start))
        .sorted().map(key -> (Reply) new Bulk(key)).toList());
  }

  private Reply size() {
    store.sweep();
    return new Whole(store.items().size());
  }

  private Reply expire(String key, long until) {
    Item item = store.find(key);
    if (item == null) {
      return new Whole(0);
    }
    item.until = until;
    note("PEXPIREAT", key, String.valueOf(until));
    store.find(key);
    return new Whole(1);
  }

  private Reply persist(String key) {
    Item item = store.find(key);
    if (item == null || item.until == Item.NEVER) {
      return new Whole(0);
    }
    item.until = Item.NEVER;
    note("PERSIST", key);
    return new Whole(1);
  }

  private long left(Item item) {
    if (item == null) {
      return -2;
    }
    return item.until == Item.NEVER ? -1 : (item.until - watch.millis() + 500) / 1000;
  }

  // ---- Lists ----

  private Reply push(String name, List<String> words) {
    String key = words.get(1);
    Item item = store.find(key);
    LinkedList<String> row = item == null ? new LinkedList<>() : row(item);
    for (String text : words.subList(2, words.size())) {
      if (name.equals("LPUSH")) {
        row.addFirst(text);
      } else {
        row.addLast(text);
      }
    }
    if (item == null) {
      store.put(key, new Row(row));
    }
    note(words);
    return new Whole(row.size());
  }

  private Reply pop(String name, String key) {
    Item item = store.find(key);
    if (item == null) {
      return new Bulk(null);
    }
    LinkedList<String> row = row(item);
    String text = name.equals("LPOP") ? row.removeFirst() : row.removeLast();
    if (row.isEmpty()) {
      store.remove(key);
    }
    note(name, key);
    return new Bulk(text);
  }

  private Reply range(String key, long first, long last) {
    List<String> row = row(store.find(key));
    int size = row.size();
    long from = Math.max(0, first < 0 ? first + size : first);
    long to = Math.min(size - 1, last < 0 ? last + size : last);
    List<String> part = from > to ? List.of() : row.subList((int) from, (int) to + 1);
    return new Many(part.stream().map(text -> (Reply) new Bulk(text)).toList());
  }

  // ---- What a key holds ----

  private static String type(Item item) {
    if (item == null) {
      return "none";
    }
    return switch (item.value) {
      case Text text -> "string";
      case Row row -> "list";
    };
  }

  private static String text(Item item) {
    if (item == null) {
      return null;
    }
    if (item.value instanceof Text text) {
      return text.text();
    }
    throw new CommandException("WRONGTYPE Operation against a key holding the wrong kind of value");
  }

  private static LinkedList<String> row(Item item) {
    if (item == null) {
      return new LinkedList<>();
    }
    if (item.value instanceof Row row) {
      return row.texts();
    }
    throw new CommandException("WRONGTYPE Operation against a key holding the wrong kind of value");
  }

  private static long number(String text) {
    try {
      return Long.parseLong(text);
    } catch (NumberFormatException e) {
      throw new CommandException("ERR value is not an integer or out of range");
    }
  }

  // ---- The paper ----

  private void note(String... words) {
    note(List.of(words));
  }

  private void note(List<String> words) {
    if (!store.isReading()) {
      paper.append(Wire.command(words));
    }
  }

  /** Does everything again that's on the paper. If the last command was cut off, the paper is cut there, too. */
  private void remember() {
    byte[] all = paper.read();
    ByteArrayInputStream in = new ByteArrayInputStream(all);
    int good = 0;
    store.reading(true);
    try {
      for (List<String> words = Wire.read(in); words != null; words = Wire.read(in)) {
        run(words);
        good = all.length - in.available();
      }
    } catch (EOFException e) {
      paper.replace(Arrays.copyOf(all, good));
    } catch (IOException e) {
      throw new IllegalStateException("The paper can't be read", e);
    }
    store.reading(false);
  }

  /** The shortest way to tell how things are now. The oldest comes first, so that the queue will be the same. */
  private Reply rewrite() {
    store.sweep();
    ByteArrayOutputStream fresh = new ByteArrayOutputStream();
    for (Item item : store.items().reversed()) {
      List<String> words = new ArrayList<>();
      switch (item.value) {
        case Text text -> words.addAll(List.of("SET", item.key, text.text()));
        case Row row -> {
          words.addAll(List.of("RPUSH", item.key));
          words.addAll(row.texts());
        }
      }
      fresh.writeBytes(Wire.command(words));
      if (item.until != Item.NEVER) {
        fresh.writeBytes(Wire.command(List.of("PEXPIREAT", item.key, String.valueOf(item.until))));
      }
    }
    paper.replace(fresh.toByteArray());
    return new Simple("Background append only file rewriting started");
  }

  // ---- For the machine around it ----

  synchronized int sweep() {
    return store.sweep();
  }

  synchronized List<Item> items() {
    return store.items();
  }

  synchronized int drawers() {
    return store.drawers();
  }
}
`,
  'Wire.java': `/** Somebody doesn't stick to the protocol. */
class WireException extends RuntimeException {
  WireException(String message) {
    super(message);
  }
}

/** The language that Redis speaks on the cable. The first character says what comes. */
class Wire {

  /** A reply, ready for the cable. */
  static byte[] write(Reply reply) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    write(reply, out);
    return out.toByteArray();
  }

  private static void write(Reply reply, ByteArrayOutputStream out) {
    switch (reply) {
      case Simple simple -> line(out, "+" + simple.text());
      case Failure failure -> line(out, "-" + failure.message());
      case Whole whole -> line(out, ":" + whole.number());
      case Bulk bulk -> bulk(out, bulk.text());
      case Many many -> {
        line(out, "*" + many.replies().size());
        many.replies().forEach(each -> write(each, out));
      }
    }
  }

  /** A command, ready for the cable or the paper. */
  static byte[] command(List<String> words) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    line(out, "*" + words.size());
    words.forEach(word -> bulk(out, word));
    return out.toByteArray();
  }

  private static void line(ByteArrayOutputStream out, String text) {
    out.writeBytes((text + "\\r\\n").getBytes(StandardCharsets.UTF_8));
  }

  private static void bulk(ByteArrayOutputStream out, String text) {
    if (text == null) {
      line(out, "$-1");
      return;
    }
    byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
    line(out, "$" + bytes.length);
    out.writeBytes(bytes);
    line(out, "");
  }

  /** The words of the next command, or null if there's none any more. */
  static List<String> read(InputStream in) throws IOException {
    while (true) {
      int first = in.read();
      if (first == -1) {
        return null;
      }
      if (first != '*') {
        throw new WireException("expected '*', got '" + (char) first + "'");
      }
      int count = length(in, "invalid multibulk length");
      List<String> words = new ArrayList<>();
      for (int i = 0; i < count; i++) {
        words.add(word(in));
      }
      if (!words.isEmpty()) {
        return words;
      }
    }
  }

  private static String word(InputStream in) throws IOException {
    int first = in.read();
    if (first == -1) {
      throw new EOFException();
    }
    if (first != '$') {
      throw new WireException("expected '$', got '" + (char) first + "'");
    }
    int length = length(in, "invalid bulk length");
    if (length < 0) {
      throw new WireException("invalid bulk length");
    }
    byte[] bytes = in.readNBytes(length);
    if (bytes.length < length || in.readNBytes(2).length < 2) {
      throw new EOFException();
    }
    return new String(bytes, StandardCharsets.UTF_8);
  }

  /** The number that goes on until the end of the line. */
  private static int length(InputStream in, String complaint) throws IOException {
    StringBuilder digits = new StringBuilder();
    for (int next = in.read(); next != '\\r'; next = in.read()) {
      if (next == -1) {
        throw new EOFException();
      }
      digits.append((char) next);
    }
    if (in.read() == -1) {
      throw new EOFException();
    }
    try {
      return Integer.parseInt(digits.toString());
    } catch (NumberFormatException e) {
      throw new WireException(complaint);
    }
  }
}
`,
}
