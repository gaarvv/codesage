// Module 6: what happens below the code. Names and objects, how a map finds things, what Java
// throws away, and several threads at once. Each stop is a piece of the Redis that's built at the end.
import { asks, gives } from '../../checks.js'
import { memory, travel } from '../../film.js'
import build from './ember/build.js'
import { desk, file } from './parts.js'
import test from './memory-test.js'

const check = (name, run) => ({ name, run, hereOnly: true })

const lessons = {
  'spring-references': {
    mode: 'write',
    story: 'For tomorrow’s train, somebody copies today’s seating plan and books 12C in the copy. Five minutes later there’s a passenger at the counter who bought 12C for today, and the screen says it’s taken. By whom?',
    learn: [
      'A variable doesn’t hold an object. It holds the way to it, a **reference**. `b = a` copies the way, so now two names lead to one and the same object.',
      'It’s the same with methods: whoever gets your list gets the way to it, and can change it. And if you return your own list, everybody else has a key to your house.',
      '`new ArrayList<>(list)` makes a new list, but with the same things in it. If those can change too, copy them as well.',
      'Texts, numbers and records of them never change, so you can share them without fear. `List.copyOf(list)` makes a list that nobody can change any more. `final`, on the other hand, only says that the **name** can’t lead anywhere else.',
    ],
    used: 'Copying too little is behind many bugs that “can’t be”: a form that changes the saved data before anybody clicks on Save, or a basket that suddenly belongs to two customers.',
    example: `class Coach {
  final List<String> taken;

  Coach(List<String> taken) {
    this.taken = taken;
  }

  static List<String> plan() {
    Coach today = new Coach(new ArrayList<>());
    Coach same = today;
    same.taken.add("12C");
    Coach half = new Coach(today.taken);
    half.taken.add("7A");
    Coach tomorrow = new Coach(new ArrayList<>(today.taken));
    tomorrow.taken.add("30F");
    return today.taken;
  }
}`,
    visual: memory(
      [9, 'Two objects: a coach, and the list in it. The name `today` leads to the coach.', { names: { today: '@one' }, things: { one: ['Coach', { taken: '@list' }], list: ['ArrayList', { size: 0 }] } }],
      [10, 'No second coach! `same` is only another name for it.', { names: { same: '@one' } }],
      [11, 'So it doesn’t matter which name you use. 12C is taken for both.', { things: { list: ['ArrayList', { 0: '12C' }] } }],
      [12, 'Now there are two coaches. But the new one got the way to the old list.', { names: { half: '@two' }, things: { two: ['Coach', { taken: '@list' }] } }],
      [13, 'And so 7A is taken for today as well. That’s half a copy, and that’s the bug.', { things: { list: ['ArrayList', { 0: '12C', 1: '7A' }] } }],
      [[14, 15], 'This one has a list of its own. What happens tomorrow stays there.', { names: { tomorrow: '@three' }, things: { three: ['Coach', { taken: '@own' }], own: ['ArrayList', { 0: '12C', 1: '7A', 2: '30F' }] } }],
    ),
    task: 'Repair `Plan`. `copy()` gives back a plan that has nothing to do with the first one any more: whatever is booked in one of them doesn’t show in the other. And `taken(coach)` gives away a list with which nobody can change the plan.',
    starter: `class Plan {
  private final Map<String, List<String>> taken = new TreeMap<>();

  void book(String coach, String seat) {
    taken.computeIfAbsent(coach, c -> new ArrayList<>()).add(seat);
  }

  List<String> taken(String coach) {
    return taken.getOrDefault(coach, new ArrayList<>());
  }

  Plan copy() {
    Plan copy = new Plan();
    copy.taken.putAll(taken);
    return copy;
  }
}
`,
    solution: `class Plan {
  private final Map<String, List<String>> taken = new TreeMap<>();

  void book(String coach, String seat) {
    taken.computeIfAbsent(coach, c -> new ArrayList<>()).add(seat);
  }

  List<String> taken(String coach) {
    return List.copyOf(taken.getOrDefault(coach, List.of()));
  }

  Plan copy() {
    Plan copy = new Plan();
    taken.forEach((coach, seats) -> copy.taken.put(coach, new ArrayList<>(seats)));
    return copy;
  }
}
`,
    given: [file('Counter.java', `@RestController
class Counter {
  private final Map<String, Plan> plans = new HashMap<>(Map.of("today", new Plan()));

  @PostMapping("/{day}/{coach}/{seat}")
  List<String> book(@PathVariable String day, @PathVariable String coach, @PathVariable String seat) {
    plans.get(day).book(coach, seat);
    return plans.get(day).taken(coach);
  }

  @GetMapping("/{day}/{coach}")
  List<String> taken(@PathVariable String day, @PathVariable String coach) {
    return plans.get(day).taken(coach);
  }

  @PostMapping("/tomorrow")
  void copy() {
    plans.put("tomorrow", plans.get("today").copy());
  }

  /** A colleague wrote this. The list is empty at the end, but it's only theirs. Isn't it? */
  @GetMapping("/sign/{coach}")
  String sign(@PathVariable String coach) {
    List<String> seats = plans.get("today").taken(coach);
    String text = String.join(", ", seats);
    try {
      seats.clear();
    } catch (UnsupportedOperationException e) {
      text += " (nobody may touch this list)";
    }
    return "Reserved: " + text;
  }
}
`)],
    tests: [
      asks('The copy knows what was booked before', ['POST /today/A/12C', { body: ['12C'] }], ['POST /tomorrow', {}], ['GET /tomorrow/A', { body: ['12C'] }]),
      asks('A booking for tomorrow isn’t one for today', ['POST /today/A/12C', { body: ['12C'] }], ['POST /tomorrow', {}], ['POST /tomorrow/A/7A', { body: ['12C', '7A'] }], ['GET /today/A', { body: ['12C'] }]),
      asks('And not the other way round either', ['POST /today/A/12C', {}], ['POST /tomorrow', {}], ['POST /today/A/1D', {}], ['POST /today/B/2B', {}], ['GET /tomorrow/A', { body: ['12C'] }], ['GET /tomorrow/B', { body: [] }]),
      asks('Nobody empties the plan from outside', ['POST /today/A/12C', {}], ['GET /sign/A', { that: ({ body }) => (String(body).startsWith('Reserved: 12C') ? null : `The sign should say “Reserved: 12C”, but it says “${body}”.`) }], ['GET /today/A', { body: ['12C'] }]),
    ],
    hints: ['`putAll` copies the ways to the lists, not the lists. Both plans then have the same lists in them.', 'Go through the map, and make a new list for each coach: `copy.taken.put(coach, new ArrayList<>(seats))`.', 'In `taken(coach)`, don’t return your own list. `List.copyOf( … )` makes one that nobody can change.'],
    takeaway: 'Ask of every object that you hand over or take in: who else has a way to it? If it can change, give away a copy.',
  },

  'spring-equals': {
    mode: 'write',
    story: 'Ada has booked seat 12C. The conductor asks the app who’s sitting in 12C, and it says: nobody. She’s in the map, you can see her with your own eyes when you print it. The map just doesn’t find her.',
    learn: [
      '`==` asks: is it the same object? `equals` asks: do they mean the same? But unless you write it yourself, `equals` does nothing else than `==`.',
      'A `HashMap` doesn’t look through everything. It asks the key for a number, its `hashCode()`, and opens only the one drawer with that number. There it compares with `equals`.',
      'So the two belong together: if two objects are equal, their numbers **must** be the same. Different objects may have the same number, that only costs time.',
      'A record writes both for you, from all of its parts. A class has to do it itself, with `Objects.hash(…)`. And never change a key while it’s in a map: its number changes, and it’s in the wrong drawer for ever.',
    ],
    used: '`HashMap`, `HashSet`, `distinct()`, `@Cacheable` and the memory of Hibernate all rely on these two methods. If one of them is wrong, a cache never finds anything again.',
    example: `class Locker {
  private final String hall;
  private final int number;

  Locker(String hall, int number) {
    this.hall = hall;
    this.number = number;
  }

  @Override
  public boolean equals(Object other) {
    return other instanceof Locker l && l.number == number && l.hall.equals(hall);
  }

  @Override
  public int hashCode() {
    return Objects.hash(hall, number);
  }

  static String whose() {
    Map<Locker, String> owners = new HashMap<>();
    owners.put(new Locker("North", 7), "Ada");
    return owners.get(new Locker("North", 7));
  }
}`,
    visual: memory(
      [[17, 22], 'Ada’s locker becomes a key. Its number says which drawer it goes into.', { things: { map: ['HashMap', { 'drawer 3': '@ada' }], ada: ['Locker', { hall: 'North', number: 7, hash: '…411' }] } }],
      [23, 'Somebody asks with a **new** locker. It’s not the same object.', { names: { asked: '@new' }, things: { new: ['Locker', { hall: 'North', number: 7, hash: '?' }] } }],
      [[17, 18], 'Same hall, same number: `hashCode()` gives the same result. So the map opens the right drawer.', { names: { drawer: 3 }, things: { new: ['Locker', { hall: 'North', number: 7, hash: '…411' }] } }],
      [[12, 13], 'In there is one key. Is it the one? `equals` compares hall and number, and says yes.', { names: { equals: true } }],
      [23, 'Without `hashCode`, the map would have opened some other drawer, and found nothing.', { names: { answer: 'Ada' } }],
    ),
    task: 'Write `equals` and `hashCode` for `Seat`. Two seats are the same if the coach, the row and the letter are. But people type the letter as they like, so `12c` is the same seat as `12C`. The rest of the class stays as it is.',
    starter: `class Seat {
  private final String coach;
  private final int row;
  private final char letter;

  Seat(String coach, int row, char letter) {
    this.coach = coach;
    this.row = row;
    this.letter = letter;
  }

}
`,
    solution: `class Seat {
  private final String coach;
  private final int row;
  private final char letter;

  Seat(String coach, int row, char letter) {
    this.coach = coach;
    this.row = row;
    this.letter = letter;
  }

  @Override
  public boolean equals(Object other) {
    return other instanceof Seat s
        && s.row == row
        && s.coach.equals(coach)
        && Character.toUpperCase(s.letter) == Character.toUpperCase(letter);
  }

  @Override
  public int hashCode() {
    return Objects.hash(coach, row, Character.toUpperCase(letter));
  }
}
`,
    given: [file('Bookings.java', `@RestController
class Bookings {
  private final Map<Seat, String> who = new HashMap<>();

  @PostMapping("/seats/{coach}/{row}/{letter}")
  int book(@PathVariable String coach, @PathVariable int row, @PathVariable String letter, @RequestParam String name) {
    who.put(new Seat(coach, row, letter.charAt(0)), name);
    return who.size();
  }

  @GetMapping("/seats/{coach}/{row}/{letter}")
  String find(@PathVariable String coach, @PathVariable int row, @PathVariable String letter) {
    return who.getOrDefault(new Seat(coach, row, letter.charAt(0)), "nobody");
  }

  /** Compares a seat with things that aren't one. */
  @GetMapping("/strange")
  List<Boolean> strange() {
    Seat seat = new Seat("A", 1, 'B');
    return List.of(seat.equals(seat), seat.equals(null), seat.equals("A1B"));
  }

  /** Do two seats that are equal go into the same drawer? */
  @GetMapping("/numbers")
  List<Boolean> numbers() {
    Seat seat = new Seat("A", 12, 'C');
    return List.of(seat.hashCode() == new Seat("A", 12, 'C').hashCode(), seat.hashCode() == new Seat("A", 12, 'c').hashCode());
  }
}
`)],
    tests: [
      asks('Ada is found', ['POST /seats/A/12/C?name=Ada', { body: 1 }], ['GET /seats/A/12/C', { body: 'Ada' }]),
      asks('Another coach, row or letter is another seat', ['POST /seats/A/12/C?name=Ada', { body: 1 }], ['GET /seats/B/12/C', { body: 'nobody' }], ['GET /seats/A/13/C', { body: 'nobody' }], ['GET /seats/A/12/D', { body: 'nobody' }]),
      asks('12c is 12C', ['POST /seats/A/12/C?name=Ada', { body: 1 }], ['GET /seats/A/12/c', { body: 'Ada' }], ['POST /seats/A/12/c?name=Bo', { body: 1 }], ['GET /seats/A/12/C', { body: 'Bo' }]),
      gives('A seat isn’t null, and it isn’t a text', 'GET /strange', [true, false, false]),
      gives('Equal seats have equal numbers', 'GET /numbers', [true, true]),
    ],
    hints: ['Begin with `@Override public boolean equals(Object other)`, and in there `other instanceof Seat s && …`. That’s false for `null` too.', 'Compare the letters with `Character.toUpperCase(s.letter) == Character.toUpperCase(letter)`.', '`hashCode` has to forget the difference between `c` and `C` as well: `Objects.hash(coach, row, Character.toUpperCase(letter))`.'],
    takeaway: '`equals` and `hashCode` come in pairs. Whatever one of them ignores, the other one must ignore as well. If you can, take a record, and you’re done.',
  },

  'spring-drawers': {
    mode: 'write',
    story: 'Everybody uses a `HashMap`, and hardly anybody has ever seen the inside. Yet it’s only an array and a few lines of code. You’ve just learned the trick with the drawers. Now build the cupboard.',
    learn: [
      'The drawers are an array. The number of the key says which one: `hashCode()` can be anything, so take what’s left over when you divide by how many there are.',
      'Take `Math.floorMod(a, b)` for that and not `a % b`. A hash can be negative, and `-7 % 8` is -7. There’s no such drawer.',
      'Two keys can land in the same drawer. So each drawer holds a chain: an entry knows its key, its value, and the `next` entry.',
      'To find something, you walk down that one chain, and nowhere else. With a million entries in a million drawers, that’s one or two looks.',
    ],
    used: 'That’s the real thing. `java.util.HashMap`, the dictionaries of Python and the tables in Redis all work like this. Java even turns a very long chain into a tree.',
    example: `class Link {
  final String stop;
  Link next;

  Link(String stop, Link next) {
    this.stop = stop;
    this.next = next;
  }

  static List<String> walk() {
    Link line = null;
    line = new Link("Calder", line);
    line = new Link("Brill", line);
    line = new Link("Ardmore", line);
    List<String> stops = new ArrayList<>();
    for (Link at = line; at != null; at = at.next) {
      stops.add(at.stop);
    }
    return stops;
  }
}`,
    visual: memory(
      [[11, 12], 'A chain begins with nothing. The first link has no `next`.', { names: { line: '@c' }, things: { c: ['Link', { stop: 'Calder', next: 'null' }] } }],
      [13, 'A new link goes in front: its `next` is what `line` was until now.', { names: { line: '@b' }, things: { b: ['Link', { stop: 'Brill', next: '@c' }] } }],
      [14, 'And another one. Nothing had to be moved.', { names: { line: '@a' }, things: { a: ['Link', { stop: 'Ardmore', next: '@b' }] } }],
      [[16, 17], 'To walk along, start at `line`…', { names: { at: '@a' } }],
      [[16, 17], '… and go to `at.next` each time.', { names: { at: '@b' } }],
      [[16, 17], 'After Calder comes `null`, and that’s the end.', { names: { at: '@c' } }],
    ),
    task: 'Write `Drawers`, a map from text to a number, with 16 drawers. `put(key, value)` adds an entry, or changes the value if the key is there already. `get(key)` gives back the value or `null`. `size()` says how many keys there are. Don’t use any map from Java.',
    starter: `class Entry {
  final String key;
  int value;
  Entry next;

  Entry(String key, int value, Entry next) {
    this.key = key;
    this.value = value;
    this.next = next;
  }
}

class Drawers {
  private final Entry[] drawers = new Entry[16];
  private int size = 0;

  void put(String key, int value) {
  }

  Integer get(String key) {
    return null;
  }

  int size() {
    return size;
  }
}
`,
    solution: `class Entry {
  final String key;
  int value;
  Entry next;

  Entry(String key, int value, Entry next) {
    this.key = key;
    this.value = value;
    this.next = next;
  }
}

class Drawers {
  private final Entry[] drawers = new Entry[16];
  private int size = 0;

  void put(String key, int value) {
    Entry found = find(key);
    if (found != null) {
      found.value = value;
      return;
    }
    int drawer = drawerOf(key);
    drawers[drawer] = new Entry(key, value, drawers[drawer]);
    size++;
  }

  Integer get(String key) {
    Entry found = find(key);
    return found == null ? null : found.value;
  }

  int size() {
    return size;
  }

  private int drawerOf(String key) {
    return Math.floorMod(key.hashCode(), drawers.length);
  }

  private Entry find(String key) {
    for (Entry at = drawers[drawerOf(key)]; at != null; at = at.next) {
      if (at.key.equals(key)) {
        return at;
      }
    }
    return null;
  }
}
`,
    given: desk('private final Drawers drawers = new Drawers();', '', '@PutMapping("/{key}")', 'int put(@PathVariable String key, @RequestParam int value) {', '  drawers.put(key, value);', '  return drawers.size();', '}', '', '@GetMapping("/{key}")', 'String get(@PathVariable String key) {', '  return String.valueOf(drawers.get(key));', '}', '', '/** Counts how often each word is there, only with your drawers. */', '@PostMapping("/count")', 'Map<String, Integer> count(@RequestParam String text) {', '  Drawers counts = new Drawers();', '  for (String word : text.split(" ")) {', '    Integer before = counts.get(word);', '    counts.put(word, before == null ? 1 : before + 1);', '  }', '  return Map.of("words", counts.size(), "the", counts.get("the"), "end", counts.get("end"));', '}'),
    rules: [{ test: /^(?![\s\S]*\b\w*Map\b)/, message: 'That works, but it’s Java’s own map that does the work. Do it with the array of drawers.' }, { test: /hashCode\(\)/, message: 'The answers are right. But you look through every entry. Let key.hashCode() say which drawer to open.' }],
    tests: [
      asks('What goes in comes out again', ['PUT /ada?value=36', { body: 1 }], ['PUT /bo?value=28', { body: 2 }], ['GET /ada', { body: '36' }], ['GET /bo', { body: '28' }]),
      asks('Nobody else is in there', ['PUT /ada?value=36', { body: 1 }], ['GET /cleo', { body: 'null' }]),
      asks('A key is there only once', ['PUT /ada?value=36', { body: 1 }], ['PUT /ada?value=37', { body: 1 }], ['GET /ada', { body: '37' }]),
      asks('Two in one drawer get along', ['PUT /Aa?value=1', { body: 1 }], ['PUT /BB?value=2', { body: 2 }], ['GET /Aa', { body: '1' }], ['GET /BB', { body: '2' }]),
      asks('A negative number finds its drawer, too', ['PUT /polygenelubricants?value=5', { body: 1 }], ['PUT /locomotive?value=7', { body: 2 }], ['GET /polygenelubricants', { body: '5' }], ['GET /locomotive', { body: '7' }]),
      asks('More keys than drawers', ...Array.from({ length: 40 }, (_, i) => [`PUT /k${i}?value=${i}`, { body: i + 1 }]), ['GET /k0', { body: '0' }], ['GET /k39', { body: '39' }]),
      gives('It can count words', 'POST /count?text=the train at the end of the line at the end', { words: 6, the: 4, end: 2 }),
    ],
    hints: ['Write a helper first: `private Entry find(String key)`. It opens the right drawer, walks down the chain, and gives back the entry or `null`.', 'The drawer is `Math.floorMod(key.hashCode(), drawers.length)`. Then `for (Entry at = drawers[drawer]; at != null; at = at.next)`.', 'A new entry goes in front of the chain: `drawers[drawer] = new Entry(key, value, drawers[drawer]);`, and `size++`.'],
    takeaway: 'A number instead of a search: that’s why a map is fast. You’ll need these drawers again, because they’re the heart of the Redis that you’re about to build.',
  },

  'spring-forget': {
    mode: 'write',
    story: 'The app runs well for eleven days. On the twelfth it gets slow, and on the thirteenth it’s gone. After a restart, everything is fine again, for eleven days. Nobody has changed anything. What piles up in there?',
    learn: [
      'Nobody deletes an object in Java. The **garbage collector** walks along all references, beginning with the running methods, the static fields and Spring’s beans. Whatever it can’t reach is thrown away.',
      'So an object stays for as long as anybody still leads to it. A bean lives as long as the app, and so does everything in its maps and lists.',
      'That’s what a **memory leak** is in Java: you’ve forgotten something, but a collection hasn’t. It doesn’t show in any test, only after days.',
      'Every map that grows with your visitors needs an answer to: who takes things out? Either ask for the age when somebody looks (that’s late, but free), or sweep now and then. Best do both.',
    ],
    used: 'Logins, baskets, caches, codes by text message: all of them should end at some point. Redis does both as well. It checks the age on every access, and ten times a second it sweeps a little.',
    example: `class Lounge {
  private static final int LIMIT = 30;
  private final Map<String, Integer> seen = new HashMap<>();

  void enter(String guest, int minute) {
    seen.put(guest, minute);
  }

  boolean isIn(String guest, int minute) {
    Integer last = seen.get(guest);
    if (last == null || minute - last >= LIMIT) {
      seen.remove(guest);
      return false;
    }
    return true;
  }

  int sweep(int minute) {
    seen.values().removeIf(last -> minute - last >= LIMIT);
    return seen.size();
  }
}`,
    visual: memory(
      [6, 'Ada and Bo come in. The map leads to both of them, and the lounge leads to the map.', { names: { lounge: '@map' }, things: { map: ['HashMap', { Ada: '@a', Bo: '@b' }], a: ['Integer', { value: 0 }], b: ['Integer', { value: 5 }] } }],
      [10, 'In minute 40, somebody asks about Ada. That’s too long ago.', { names: { minute: 40, last: '@a' } }],
      [[11, 12], 'So she’s taken out. From now on, nothing leads to that object.', { names: { last: undefined }, things: { map: ['HashMap', { Bo: '@b' }] }, lost: ['a'] }],
      [12, 'Some time later, the garbage collector comes by and throws it away.', { things: { a: undefined } }],
      [19, 'But nobody ever asks about Bo. Without `sweep`, he’d stay until the next restart.', { things: { map: ['HashMap', {}] }, lost: ['b'] }],
    ),
    task: 'Repair `Logins`. A login ends when it hasn’t been used for 30 minutes. `name(key)` gives back who it belongs to, or `null` if it’s unknown or over, and each use counts from then on. What’s over must also leave the map. `sweep()` throws out everything that’s over, and says how many it was.',
    starter: `record Login(String name, long lastUse) {}

@Component
class Logins {
  private final Map<String, Login> logins = new HashMap<>();
  private final StationClock clock;
  private int count = 0;

  Logins(StationClock clock) {
    this.clock = clock;
  }

  String open(String name) {
    String key = "k" + ++count;
    logins.put(key, new Login(name, clock.minute()));
    return key;
  }

  String name(String key) {
    Login login = logins.get(key);
    return login == null ? null : login.name();
  }

  int sweep() {
    return 0;
  }

  int size() {
    return logins.size();
  }
}
`,
    solution: `record Login(String name, long lastUse) {}

@Component
class Logins {
  private static final long LIMIT = 30;
  private final Map<String, Login> logins = new HashMap<>();
  private final StationClock clock;
  private int count = 0;

  Logins(StationClock clock) {
    this.clock = clock;
  }

  String open(String name) {
    String key = "k" + ++count;
    logins.put(key, new Login(name, clock.minute()));
    return key;
  }

  String name(String key) {
    Login login = logins.get(key);
    if (login == null) {
      return null;
    }
    if (isOver(login)) {
      logins.remove(key);
      return null;
    }
    logins.put(key, new Login(login.name(), clock.minute()));
    return login.name();
  }

  int sweep() {
    int before = logins.size();
    logins.values().removeIf(this::isOver);
    return before - logins.size();
  }

  int size() {
    return logins.size();
  }

  private boolean isOver(Login login) {
    return clock.minute() - login.lastUse() >= LIMIT;
  }
}
`,
    given: [file('StationClock.java', `/** A clock that only moves when somebody tells it to. In a test, that's worth gold. */
@Component
class StationClock {
  private long minute = 0;

  long minute() {
    return minute;
  }

  void pass(long minutes) {
    minute += minutes;
  }
}

@RestController
class FrontDoor {
  private final Logins logins;
  private final StationClock clock;

  FrontDoor(Logins logins, StationClock clock) {
    this.logins = logins;
    this.clock = clock;
  }

  @PostMapping("/login/{name}")
  String open(@PathVariable String name) {
    return logins.open(name);
  }

  @GetMapping("/me/{key}")
  String me(@PathVariable String key) {
    String name = logins.name(key);
    return name == null ? "Please log in" : "Hello " + name;
  }

  @PostMapping("/wait/{minutes}")
  int pass(@PathVariable int minutes) {
    clock.pass(minutes);
    return logins.size();
  }

  @PostMapping("/sweep")
  List<Integer> sweep() {
    return List.of(logins.sweep(), logins.size());
  }
}
`)],
    tests: [
      asks('A fresh login works', ['POST /login/Ada', { body: 'k1' }], ['GET /me/k1', { body: 'Hello Ada' }], ['GET /me/k9', { body: 'Please log in' }]),
      asks('After 29 minutes it’s still fine, after 30 it’s over', ['POST /login/Ada', {}], ['POST /login/Bo', {}], ['POST /wait/29', { body: 2 }], ['GET /me/k1', { body: 'Hello Ada' }], ['POST /wait/1', {}], ['GET /me/k2', { body: 'Please log in' }]),
      asks('Whoever keeps using it stays', ['POST /login/Ada', {}], ['POST /wait/20', {}], ['GET /me/k1', { body: 'Hello Ada' }], ['POST /wait/20', {}], ['GET /me/k1', { body: 'Hello Ada' }]),
      asks('What’s over leaves the map', ['POST /login/Ada', {}], ['POST /wait/30', { body: 1 }], ['GET /me/k1', { body: 'Please log in' }], ['POST /wait/0', { body: 0 }]),
      asks('The broom finds those that nobody asks about', ['POST /login/Ada', {}], ['POST /login/Bo', {}], ['POST /wait/20', {}], ['POST /login/Cleo', {}], ['POST /wait/10', { body: 3 }], ['POST /sweep', { body: [2, 1] }], ['GET /me/k3', { body: 'Hello Cleo' }]),
    ],
    hints: ['Write a helper `isOver(login)`: `clock.minute() - login.lastUse() >= 30`. Both methods need it.', 'A record can’t change. So each use puts a new one into the map: `logins.put(key, new Login(login.name(), clock.minute()))`.', '`logins.values().removeIf(this::isOver)` takes all of them out. Compare the size before and after.'],
    takeaway: 'Java throws away what nobody leads to any more. Your job is to let go. For every map in a bean, know who takes things out.',
  },

  'spring-threads': {
    mode: 'write',
    story: 'Four stations measure the temperature, and each of them takes its time with the answer. You ask one, wait, ask the next one, wait. The page needs more than a second, and nearly all of that is waiting. Why not ask all of them at once?',
    learn: [
      'A **thread** works off one line after the other. While it waits for an answer, it does nothing. For several things at once, you need several threads.',
      'Don’t make them yourself, but use a pool. `pool.submit(() -> …)` hands over a task and is back at once, with a `Future`: a ticket for the result. `future.get()` waits until it’s there.',
      '**Virtual threads** cost nearly nothing. For tasks that mostly wait, take a new one for each: `Executors.newVirtualThreadPerTaskExecutor()`. In brackets after `try`, the pool is closed at the end by itself.',
      'If a task throws, you only learn of it at `get()`: it throws an `ExecutionException`, and the real reason is its `getCause()`.',
      'You’ve had threads all along: Tomcat takes one for each request. That’s the `[nio-8080-exec-1]` in every log.',
    ],
    used: 'A page of a big shop asks thirty services or more: price, stock, reviews, “others also bought”. One after the other, nobody would wait for that.',
    example: `class Kitchen {

  static String cook(String dish) throws InterruptedException {
    Thread.sleep(200);
    return dish + " is ready";
  }

  static List<String> menu() throws Exception {
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      Future<String> soup = pool.submit(() -> cook("Soup"));
      Future<String> cake = pool.submit(() -> cook("Cake"));
      return List.of(soup.get(), cake.get());
    }
  }
}`,
    visual: {
      kind: 'lanes', lanes: ['menu()', 'thread 1', 'thread 2'],
      frames: [
        { on: [10], now: 4, say: 'The first task is handed over. `menu()` doesn’t wait. It has a ticket now, `soup`.', bars: [{ lane: 0, from: 0, to: 4, label: '' }] },
        { on: [11], now: 8, say: 'The second one as well. Both are being cooked at the same time.', bars: [{ lane: 0, from: 0, to: 8, label: '' }, { lane: 1, from: 4, to: 8, label: '' }] },
        { on: [12], now: 60, say: '`soup.get()` waits. Meanwhile, the cake is getting on, too.', bars: [{ lane: 0, from: 0, to: 8, label: '' }, { lane: 0, from: 8, to: 60, label: 'waits', soft: true }, { lane: 1, from: 4, to: 60, label: 'cook("Soup")' }, { lane: 2, from: 8, to: 60, label: 'cook("Cake")' }] },
        { on: [12], now: 92, say: '`cake.get()` hardly has to wait at all. 200 milliseconds for both, and not 400.', bars: [{ lane: 0, from: 0, to: 8, label: '' }, { lane: 0, from: 8, to: 88, label: 'waits', soft: true }, { lane: 0, from: 88, to: 92, label: '' }, { lane: 1, from: 4, to: 84, label: 'cook("Soup")' }, { lane: 2, from: 8, to: 88, label: 'cook("Cake")' }] },
      ],
    },
    task: 'Write `Weather.all(stations)`. It asks all stations at the same time, and gives back one line for each, in their order: `Calder: 14 degrees`. If a station throws something, its line is `Brill: no answer`, and the others don’t suffer.',
    starter: `@Service
class Weather {

  List<String> all(List<Station> stations) throws InterruptedException {
    List<String> lines = new ArrayList<>();
    for (Station station : stations) {
      lines.add(station.name() + ": " + station.degrees() + " degrees");
    }
    return lines;
  }
}
`,
    solution: `@Service
class Weather {

  List<String> all(List<Station> stations) throws InterruptedException {
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      List<Future<Integer>> answers = new ArrayList<>();
      for (Station station : stations) {
        answers.add(pool.submit(() -> station.degrees()));
      }
      List<String> lines = new ArrayList<>();
      for (int i = 0; i < stations.size(); i++) {
        lines.add(stations.get(i).name() + ": " + read(answers.get(i)));
      }
      return lines;
    }
  }

  private String read(Future<Integer> answer) throws InterruptedException {
    try {
      return answer.get() + " degrees";
    } catch (ExecutionException e) {
      return "no answer";
    }
  }
}
`,
    given: [file('Station.java', `/** Measures the temperature, and needs some time for it. */
record Station(String name, int temperature, int millis) {

  int degrees() throws InterruptedException {
    Thread.sleep(millis);
    if (temperature < -200) {
      throw new IllegalStateException("The thermometer of " + name + " is broken");
    }
    return temperature;
  }
}

@RestController
class WeatherController {
  private final Weather weather;

  WeatherController(Weather weather) {
    this.weather = weather;
  }

  @GetMapping("/weather")
  List<String> weather() throws InterruptedException {
    return weather.all(List.of(new Station("Ardmore", 12, 300), new Station("Calder", 14, 100), new Station("Dunmore", 9, 400), new Station("Elm", 11, 300)));
  }

  @GetMapping("/storm")
  List<String> storm() throws InterruptedException {
    return weather.all(List.of(new Station("Ardmore", 12, 300), new Station("Brill", -300, 200), new Station("Calder", 14, 300)));
  }
}
`)],
    tests: [
      gives('Everybody’s temperature, in the right order', 'GET /weather', ['Ardmore: 12 degrees', 'Calder: 14 degrees', 'Dunmore: 9 degrees', 'Elm: 11 degrees']),
      asks('It takes as long as the slowest, not as all of them together', ['GET /weather', { that: ({ ms }) => (ms < 800 ? null : `The slowest station needs 400 milliseconds, but your answer took ${Math.round(ms)}. Hand over all tasks first, and only then ask for the results.`) }]),
      gives('A broken station doesn’t spoil it for the others', 'GET /storm', ['Ardmore: 12 degrees', 'Brill: no answer', 'Calder: 14 degrees']),
      asks('With a broken one, it isn’t slower either', ['GET /storm', { that: ({ ms }) => (ms < 580 ? null : `300 milliseconds would be enough, but it took ${Math.round(ms)}.`) }]),
    ],
    hints: ['Two loops, one after the other: the first hands over the tasks and collects the `Future`s in a list. The second one asks for the results.', 'The first loop: `answers.add(pool.submit(() -> station.degrees()));`, with `List<Future<Integer>> answers`.', 'Around `answer.get()`, catch the `ExecutionException`, and use `no answer`. A small method for that keeps the loop readable.'],
    takeaway: 'Hand over everything first, then collect. If you call `get()` in the same loop as `submit()`, you’re back to one after the other.',
  },

  'spring-race': {
    mode: 'write',
    story: 'The station votes for the ugliest coat. In the evening, 412 people have voted, and 409 votes are in the result. In your tests it’s always right. So who eats the votes?',
    learn: [
      'Spring makes **one** object of each class, and all requests use it at the same time, each in its own thread. A field in a service or a controller is shared by everybody.',
      '`votes = votes + 1` is three steps: read, add, write. If two threads read 5 at the same moment, both of them write 6. One vote is gone. That’s called a **race**.',
      '`synchronized` in front of a method: only one thread at a time may be in any such method of this object. The others wait outside.',
      'It only helps if **everybody** who uses the data takes the same lock, those who only read as well. And keep it short: no slow calls inside.',
      'For a single number, an `AtomicInteger` is enough, and for a single map, a `ConcurrentHashMap` with `merge`. As soon as two things have to fit together, you need a lock around both.',
    ],
    used: 'The last seat that was sold twice, the voucher that worked five times, the balance that’s off by a few cents: all of them are races. Banks and shops look for them with tests like the ones below.',
    example: `@Service
class Turnstile {
  private int visitors = 0;
  private int busiest = 0;

  synchronized void enter() {
    visitors = visitors + 1;
    busiest = Math.max(busiest, visitors);
  }

  synchronized void leave() {
    visitors = visitors - 1;
  }

  synchronized List<Integer> state() {
    return List.of(visitors, busiest);
  }
}`,
    visual: travel(['Ada’s thread', 'visitors', 'Bo’s thread'],
      [7, 0, 'reads 5', 'First, without `synchronized`. Ada’s thread reads the field: 5.', { notes: ['', '5', ''] }],
      [7, 2, 'reads 5', 'At the same moment, Bo’s thread reads it as well. It’s still 5.', { notes: ['has 5', '5', ''], tone: 'bad' }],
      [7, 1, '6', 'Ada’s thread adds one, and writes 6.', { notes: ['done', '6', 'has 5'] }],
      [7, 1, '6', 'Bo’s thread adds one to **its** 5, and writes 6 again. One of them was never here.', { notes: ['done', '6', 'done'], tone: 'bad' }],
      [6, 2, 'waits', 'With `synchronized`, Bo’s thread has to wait until Ada’s is out of the method again.', { notes: ['is inside', '5', 'waits'] }],
      [[6, 7], 1, '7', 'Then it reads 6, and writes 7. Nobody gets lost.', { notes: ['done', '7', 'done'], tone: 'good' }],
    ),
    task: 'Make `Poll` safe, even if a hundred people vote at the same moment. Everybody has one vote: `vote(voter, coat)` gives back `false` if somebody has voted already, and then changes nothing. The result and the list of voters must always fit together.',
    starter: `@Service
class Poll {
  private final Set<String> voters = new HashSet<>();
  private final Map<String, Integer> votes = new TreeMap<>();

  boolean vote(String voter, String coat) {
    if (voters.contains(voter)) {
      return false;
    }
    voters.add(voter);
    int before = votes.getOrDefault(coat, 0);
    votes.put(coat, before + 1);
    return true;
  }

  Map<String, Integer> result() {
    return votes;
  }

  int voters() {
    return voters.size();
  }
}
`,
    solution: `@Service
class Poll {
  private final Set<String> voters = new HashSet<>();
  private final Map<String, Integer> votes = new TreeMap<>();

  synchronized boolean vote(String voter, String coat) {
    if (!voters.add(voter)) {
      return false;
    }
    votes.merge(coat, 1, Integer::sum);
    return true;
  }

  synchronized Map<String, Integer> result() {
    return new TreeMap<>(votes);
  }

  synchronized int voters() {
    return voters.size();
  }
}
`,
    given: [file('PollController.java', `@RestController
class PollController {
  private final Poll poll;

  PollController(Poll poll) {
    this.poll = poll;
  }

  @PostMapping("/votes/{coat}")
  boolean vote(@PathVariable String coat, @RequestParam String voter) {
    return poll.vote(voter, coat);
  }

  @GetMapping("/votes")
  Map<String, Integer> result() {
    return poll.result();
  }

  /** Two thousand people, and all of them vote right now. */
  @PostMapping("/rush")
  Map<String, Object> rush() {
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      for (int i = 0; i < 2000; i++) {
        String voter = "visitor " + i / 2;
        pool.submit(() -> poll.vote(voter, "green"));
      }
    }
    return Map.of("voters", poll.voters(), "votes", poll.result());
  }
}
`)],
    tests: [
      asks('Everybody has one vote', ['POST /votes/green?voter=Ada', { body: true }], ['POST /votes/pink?voter=Ada', { body: false }], ['POST /votes/green?voter=Bo', { body: true }], ['GET /votes', { body: { green: 2 } }]),
      asks('After a rush, nobody is missing, and nobody is there twice', ['POST /rush', { body: { voters: 1000, votes: { green: 1000 } } }]),
      check('Ada and Bo vote at the same moment', t => t.together({
        start: ({ make }) => make('Poll'),
        callers: [['Ada', p => p.vote('Ada', 'green')], ['Bo', p => p.vote('Bo', 'green')]],
        judge: async (_, p) => { const { green } = await p.result(); return green === 2 ? null : `two people voted for green, but the result says ${green ?? 'nothing'}` },
      })),
      check('A double click is one vote', t => t.together({
        start: ({ make }) => make('Poll'),
        callers: [['Ada’s first click', p => p.vote('Ada', 'green')], ['Ada’s second click', p => p.vote('Ada', 'green')]],
        judge: ([a, b]) => ([a.value, b.value].filter(Boolean).length === 1 ? null : 'Ada has one vote, but it was counted for both clicks'),
      })),
      check('Somebody looks while somebody votes', t => t.together({
        start: ({ make }) => make('Poll'),
        callers: [['Ada', p => p.vote('Ada', 'green')], ['The screen', p => p.result()]],
        judge: ([, screen]) => (screen.error ? `the screen got an exception: ${screen.error.type}` : null),
      })),
    ],
    hints: ['Write `synchronized` in front of `vote`. Then looking and adding are one step for everybody else.', 'Those who read need the same lock, so put it in front of `result()` and `voters()` as well.', '`result()` gives your own map away. Outside, somebody reads it while you’re writing. Return a copy: `new TreeMap<>(votes)`.'],
    takeaway: 'One object, many threads. For every field in a bean that changes, know which lock guards it. If you can, have no such field at all.',
  },

  'spring-bytes': {
    mode: 'write',
    story: 'Two servers talk to each other over a cable. All that goes through it is bytes, one after the other. Where does one message end, and where does the next one begin? A colleague has written the length in front of each. It worked until Zoë signed up.',
    learn: [
      'A cable, a file, a disk: they only know **bytes**, numbers from 0 to 255. A text becomes bytes with `text.getBytes(StandardCharsets.UTF_8)`, and a text again with `new String(bytes, StandardCharsets.UTF_8)`.',
      'In UTF-8, `Z` is one byte, but `ë` is two, and an emoji is four. So `"Zoë".length()` is 3, and it has 4 bytes. On a cable, only the bytes count.',
      'An `InputStream` gives you what comes in. `read()` takes the next byte, or gives -1 at the end. `readNBytes(n)` takes the next n. What you’ve read is gone from the stream.',
      'A **protocol** is an agreement about where something begins and ends. Either there’s a mark, like the end of a line, or the length comes first. With the length, anything at all can be inside, even the mark.',
    ],
    used: 'HTTP says `Content-Length: 27` before the body. Redis writes `$4` in front of a text of four bytes, and you’ll read exactly that when you build your own.',
    example: `class Mail {

  static byte[] letter(String text) {
    byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    out.write(bytes.length);
    out.writeBytes(bytes);
    return out.toByteArray();
  }

  static String open(InputStream in) throws IOException {
    int length = in.read();
    byte[] bytes = in.readNBytes(length);
    return new String(bytes, StandardCharsets.UTF_8);
  }
}`,
    visual: travel(['letter("Zoë")', 'the cable', 'open(in)'],
      [4, 0, 'Z o ë', 'Three letters. But `ë` is not among the first 128 characters, so it takes two bytes.'],
      [4, 0, '90 111 195 171', 'That makes four bytes.'],
      [[6, 7], 1, '4 90 111 195 171', 'The length goes first, then the bytes. That’s all that’s on the cable.'],
      [12, 2, '4', 'The other side reads one byte: four are coming.', { notes: ['', '90 111 195 171', ''] }],
      [[13, 14], 2, 'Zoë', 'It takes exactly four, and makes a text of them. What comes next is the next letter.', { tone: 'good' }],
    ),
    task: 'Write `Parcels`. `pack(texts)` writes each text as `length:text,` with the number of its **bytes**, so `hi` and `Zoë` become `2:hi,4:Zoë,`. `unpack(in)` reads such a stream to the end, and gives back the texts. If it breaks off in the middle, or a comma is missing, throw a `BadParcelException`.',
    starter: `class BadParcelException extends RuntimeException {
  BadParcelException(String message) {
    super(message);
  }
}

class Parcels {

  static byte[] pack(List<String> texts) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    for (String text : texts) {
      String parcel = text.length() + ":" + text + ",";
      out.writeBytes(parcel.getBytes(StandardCharsets.UTF_8));
    }
    return out.toByteArray();
  }

  static List<String> unpack(InputStream in) throws IOException {
    return new ArrayList<>();
  }
}
`,
    solution: `class BadParcelException extends RuntimeException {
  BadParcelException(String message) {
    super(message);
  }
}

class Parcels {

  static byte[] pack(List<String> texts) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    for (String text : texts) {
      byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
      out.writeBytes((bytes.length + ":").getBytes(StandardCharsets.UTF_8));
      out.writeBytes(bytes);
      out.write(',');
    }
    return out.toByteArray();
  }

  static List<String> unpack(InputStream in) throws IOException {
    List<String> texts = new ArrayList<>();
    for (int next = in.read(); next != -1; next = in.read()) {
      int length = length(next, in);
      byte[] bytes = in.readNBytes(length);
      if (bytes.length < length || in.read() != ',') {
        throw new BadParcelException("Parcel " + (texts.size() + 1) + " is broken");
      }
      texts.add(new String(bytes, StandardCharsets.UTF_8));
    }
    return texts;
  }

  /** Reads the digits up to the colon. The first one has been read already. */
  private static int length(int first, InputStream in) throws IOException {
    int length = 0;
    for (int digit = first; digit != ':'; digit = in.read()) {
      if (digit < '0' || digit > '9') {
        throw new BadParcelException("A length has only digits");
      }
      length = length * 10 + (digit - '0');
    }
    return length;
  }
}
`,
    given: [file('Cable.java', `record Post(List<String> texts, String raw) {}

@RestController
class Cable {

  /** What would go through the cable? */
  @PostMapping("/pack")
  Map<String, Object> pack(@RequestBody Post post) {
    byte[] bytes = Parcels.pack(post.texts());
    return Map.of("raw", new String(bytes, StandardCharsets.UTF_8), "bytes", bytes.length);
  }

  @PostMapping("/unpack")
  List<String> unpack(@RequestBody Post post) throws IOException {
    return Parcels.unpack(new ByteArrayInputStream(post.raw().getBytes(StandardCharsets.UTF_8)));
  }

  /** There and back again. */
  @PostMapping("/both")
  List<String> both(@RequestBody Post post) throws IOException {
    return Parcels.unpack(new ByteArrayInputStream(Parcels.pack(post.texts())));
  }

  @ExceptionHandler
  ResponseEntity<String> broken(BadParcelException e) {
    return ResponseEntity.badRequest().body("Broken");
  }
}
`)],
    tests: [
      gives('Two texts are packed', 'POST /pack', { raw: '2:hi,5:hello,', bytes: 13 }, { send: { texts: ['hi', 'hello'] } }),
      gives('Zoë has four bytes', 'POST /pack', { raw: '4:Zoë,4:🚂,', bytes: 14 }, { send: { texts: ['Zoë', '🚂'] } }),
      gives('And unpacked again', 'POST /unpack', ['hi', 'hello', ''], { send: { raw: '2:hi,5:hello,0:,' } }),
      gives('What’s inside doesn’t matter', 'POST /both', ['Zoë', '3:abc,', '', 'a\r\nb', '🚂'], { send: { texts: ['Zoë', '3:abc,', '', 'a\r\nb', '🚂'] } }),
      gives('A length can have several digits', 'POST /both', ['x'.repeat(120), 'y'], { send: { texts: ['x'.repeat(120), 'y'] } }),
      asks('Half a parcel is broken', ...['5:hel', '2:hi', '2:hi;', '2x:hi,', '12'].map(raw => ['POST /unpack', { send: { raw }, status: 400, body: 'Broken' }])),
    ],
    hints: ['In `pack`, make the bytes first: `byte[] bytes = text.getBytes(StandardCharsets.UTF_8);`. Then `bytes.length` is the right number.', 'For the length, read one byte after the other until the `:` comes. `digit - \'0\'` makes the number 7 out of the character `7`, and `length = length * 10 + …` puts them together.', 'After `in.readNBytes(length)`, look at whether you really got that many, and whether the next `read()` is the comma. The stream ends with -1, and that’s fine only where a new parcel would begin.'],
    takeaway: 'Letters aren’t bytes. When you say how long something is, always say of what.',
  },

  'spring-fault-memory': {
    mode: 'incident',
    home: 'maps',
    jvm: ['-Xmx128m', '-XX:+UseSerialGC'],
    heap: 5,
    story: 'The app that draws the maps of our twelve lines has run without a hitch since Monday. On Thursday at five to six, it only says 500, to everybody and for everything. Somebody restarts it, and all is well. “Just restart it every Wednesday”, says a colleague. You’d rather know why.',
    log: `2026-03-26T17:55:02.641Z ERROR 1 --- [nio-8080-exec-4] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] in context with path [] threw exception [Handler dispatch failed: java.lang.OutOfMemoryError: Java heap space] with root cause

java.lang.OutOfMemoryError: Java heap space
    at com.example.maps.Painter.paint(Painter.java:7)
    at com.example.maps.Maps.get(Maps.java:26)
    at com.example.maps.MapController.map(MapController.java:13)
    ... 29 more lines of Java, Spring and Tomcat

$ jcmd 1 GC.class_histogram
 num     #instances         #bytes  class name (module)
-------------------------------------------------------
   1:         78348      112698280  [B (java.base@21.0.13)
   2:         16415        1931304  java.lang.Class (java.base@21.0.13)
   3:         74866        1796784  java.lang.String (java.base@21.0.13)
 319:            64           1536  com.example.maps.MapKey
3111:             1             24  com.example.maps.Maps
3115:             1             16  com.example.maps.Painter`,
    find: {
      ask: 'Before the restart, somebody quickly asked the app what’s in its memory: how many objects of each class, and how many bytes. There are twelve maps. Which line can’t be right? Click it.',
      line: 15,
      leads: 2,
      right: 'Yes. There are 64 keys for only 12 maps. So the same map is in there five times and more, and each has its own picture.',
      wrong: {
        '1-3': 'The memory is full, that’s all it says. **What** has filled it, you’ll find further down.',
        '4-6': 'Careful, that’s only who came last! It wanted a bit of memory when none was left. It could have been any other line. Who has used up the rest?',
        7: 'These lines belong to Java and Spring. They only pass it on.',
        9: 'With this command, you ask a running app what’s in its memory. The answer is below.',
        '10-11': 'Those are the headings: how many objects, how many bytes, and of which class. `[B` is Java’s way to write `byte[]`.',
        12: 'That’s where the memory went: 112 MB of `byte[]`, so of pictures. It’s the right scent! But who holds on to so many of them? Look for your own classes.',
        '13-14': 'Every app has thousands of these. 2 MB is nothing to worry about.',
        '16-17': 'One of them, and that’s how it should be: a bean is there only once.',
      },
      otherwise: 'Look at the lower half, at your own classes. How many of each should there be?',
    },
    learn: [
      'With an `OutOfMemoryError`, the **stack trace is nearly worthless**. It shows who asked for the last bit, not who took all the rest.',
      'So ask what’s in there. `jcmd 1 GC.class_histogram` counts the objects of each class, in the running app. Then look at your own classes, and ask of each: how many should there be?',
      'Here, `MapKey` has no `equals` and no `hashCode`. Each request makes a new key, the map never finds the old one, and puts another picture next to it.',
      'With that repaired, there’s a second leak: `?width=801`, `?width=802`, … Whoever feels like it can fill your memory from outside. What comes from outside always needs an **upper limit**.',
      'A `LinkedHashMap` can do that: after each `put`, it asks its method `removeEldestEntry` whether the first one shall go.',
    ],
    errors: [
      { name: 'OutOfMemoryError', says: 'Java heap space', means: 'The memory is full, and nothing in it can be thrown away.', fix: 'Count with `jcmd 1 GC.class_histogram`, and look for a map or a list that only ever grows. More memory only moves the day.' },
      { name: 'OutOfMemoryError', says: 'GC overhead limit exceeded', means: 'Java does hardly anything but tidy up, and finds nothing to throw away. A bit later, it would have been “heap space”.', fix: 'The same leak, the same search. If an app gets slower and slower first, this is often why.' },
      { name: 'OutOfMemoryError', says: 'unable to create native thread: possibly out of memory or process/resource limits reached', means: 'Somebody makes thread after thread, and never ends them.', fix: 'Use one pool for the whole app, or virtual threads. A `new Thread` in a request is nearly always wrong.' },
      { name: 'OutOfMemoryError', says: 'Requested array size exceeds VM limit', means: 'Somebody asks for one giant array. Usually it’s a wrong number, and not a big need.', fix: 'Look at where the size comes from. If it comes from a request, check it first.' },
      { name: 'ConcurrentModificationException', says: 'null', means: 'A map or a list was changed while somebody was going through it. It can even be the same thread.', fix: 'Let everybody take the same lock, or go through a copy. To take things out, use `removeIf`.' },
    ],
    task: 'Repair both leaks in `Maps`. A map that has been drawn once must be found again, whoever asks for it. And there are never more than 20 of them in the memory: when one too many comes in, the one goes that nobody has looked at for the longest time.',
    file: 'Maps.java',
    starter: `/** Which map it is, and how wide. */
class MapKey {
  private final String line;
  private final int width;

  MapKey(String line, int width) {
    this.line = line;
    this.width = width;
  }
}

/** Drawing takes long, so every map is drawn only once. That was the idea. */
@Component
class Maps {
  private final Map<MapKey, byte[]> drawn = new HashMap<>();
  private final Painter painter;

  Maps(Painter painter) {
    this.painter = painter;
  }

  byte[] get(String line, int width) {
    MapKey key = new MapKey(line, width);
    byte[] picture = drawn.get(key);
    if (picture == null) {
      picture = painter.paint(line, width);
      drawn.put(key, picture);
    }
    return picture;
  }

  int size() {
    return drawn.size();
  }
}
`,
    solution: `/** Which map it is, and how wide. */
record MapKey(String line, int width) {}

/** Drawing takes long, so every map is drawn only once. */
@Component
class Maps {
  private static final int MOST = 20;
  private final Map<MapKey, byte[]> drawn = new LinkedHashMap<>(16, 0.75f, true) {
    @Override
    protected boolean removeEldestEntry(Map.Entry<MapKey, byte[]> eldest) {
      return size() > MOST;
    }
  };
  private final Painter painter;

  Maps(Painter painter) {
    this.painter = painter;
  }

  synchronized byte[] get(String line, int width) {
    MapKey key = new MapKey(line, width);
    byte[] picture = drawn.get(key);
    if (picture == null) {
      picture = painter.paint(line, width);
      drawn.put(key, picture);
    }
    return picture;
  }

  synchronized int size() {
    return drawn.size();
  }
}
`,
    given: [file('Painter.java', `@Component
class Painter {
  private int painted = 0;

  byte[] paint(String line, int width) {
    painted++;
    return new byte[width * 200];
  }

  int painted() {
    return painted;
  }
}
`), file('MapController.java', `@RestController
class MapController {
  private final Maps maps;
  private final Painter painter;

  MapController(Maps maps, Painter painter) {
    this.maps = maps;
    this.painter = painter;
  }

  @GetMapping("/maps/{line}")
  int map(@PathVariable String line, @RequestParam(defaultValue = "400") int width) {
    return maps.get(line, width).length;
  }

  /** How many were painted, and how many of them are still in the memory. */
  @GetMapping("/state")
  List<Integer> state() {
    return List.of(painter.painted(), maps.size());
  }
}
`)],
    alarm: Array.from({ length: 900 }, (_, i) => [`GET /maps/line-${i % 12}?width=8000`]),
    tests: [
      asks('The same map is only painted once', ['GET /maps/red', { body: 80000 }], ['GET /maps/red', { body: 80000 }], ['GET /state', { body: [1, 1] }]),
      asks('Another line or another width is another map', ['GET /maps/red', {}], ['GET /maps/blue', {}], ['GET /maps/red?width=300', { body: 60000 }], ['GET /state', { body: [3, 3] }]),
      asks('Somebody tries out all the widths', ...Array.from({ length: 30 }, (_, i) => [`GET /maps/red?width=${i + 1}`, { body: (i + 1) * 200 }]), ['GET /state', { body: [30, 20] }]),
      asks('What’s looked at often stays', ['GET /maps/red', {}], ...Array.from({ length: 30 }, (_, i) => [[`GET /maps/blue?width=${i + 1}`, {}], ['GET /maps/red', {}]]).flat(), ['GET /state', { body: [31, 20] }]),
    ],
    hints: ['Make `MapKey` a record: `record MapKey(String line, int width) {}`. That repairs the first leak.', 'A `LinkedHashMap` knows the order. With `new LinkedHashMap<>(16, 0.75f, true)`, whatever is looked at moves to the back, so the first one is the one to go.', 'Write a body behind it, `{ … }`, with the method `protected boolean removeEldestEntry(Map.Entry<MapKey, byte[]> eldest)`, and in there `return size() > 20;`.'],
    takeaway: 'A cache without a limit is a memory leak with a good reason. Give each one a key that can be found again, and an upper limit.',
    after: {
      first: 'Save the evidence before you restart: `jcmd 1 GC.heap_dump /tmp/maps.hprof` writes the whole memory into a file, and a program like Eclipse MAT shows you later who holds on to what. Then restart, so that people have their maps again.',
      never: 'Start the app with `-XX:+HeapDumpOnOutOfMemoryError`, and it saves the evidence by itself. Watch the memory **after** each tidying up: if that line climbs from day to day, you have a leak, long before Thursday. And for caches in earnest, take Caffeine. It has limits, times and counters.',
    },
  },
}

export default { lessons, build, test }
