// The test of module 6.
import { ask, asks, gives } from '../../checks.js'
import { desk, file } from './parts.js'

/** The first bytes of a GIF, as they stand in every such file. */
const gif = (...bytes) => Buffer64([71, 73, 70, 56, 57, 97, ...bytes])
const Buffer64 = bytes => btoa(String.fromCharCode(...bytes))

export default {
  questions: [
    ask('What does this print?', ['[Ada, Bo]', '[Ada]', '[Bo]', 'It doesn’t compile'], '`b = a` copies the way to the list, and not the list. Both names lead to the same one.', 'List<String> a = new ArrayList<>(List.of("Ada"));\nList<String> b = a;\nb.add("Bo");\nSystem.out.println(a);'),
    ask('What’s forbidden here?', ['The second line of `use`', 'The first line of `use`', 'Both lines', 'Neither of them'], '`final` says that the name always leads to the same list. What’s in the list can change.', 'private final List<String> names = new ArrayList<>();\n\nvoid use() {\n  names.add("Ada");\n  names = new ArrayList<>();\n}'),
    ask('A class has its own `equals`, but no `hashCode`. What happens in a `HashMap`?', ['Equal keys are usually not found', 'It’s slower, but right', 'It doesn’t compile', 'All keys count as equal'], 'Two equal keys have different numbers, so the map looks in the wrong drawer and never gets to ask `equals`.'),
    ask('Two different keys have the same `hashCode`. What does a `HashMap` do?', ['It keeps both in one drawer, and asks `equals` which is which', 'It replaces the first one', 'It throws an exception', 'It looks for a free drawer next to it'], 'That’s allowed, and happens all the time. It only costs an extra look.'),
    ask('A key was changed after it had been put into a `HashMap`. What now?', ['It’s in the drawer of its old number, so nobody finds it any more', 'The map moves it to its new drawer', 'It’s thrown out', 'Nothing special happens'], 'The map doesn’t hear about it. The entry is still there and takes up room, but it’s lost. So take keys that can’t change, like texts and records.'),
    ask('Why does a hash map take more drawers when it gets full?', ['So that the chains stay short, and finding stays fast', 'Because each drawer can only hold one key', 'So that the keys are in order', 'To save memory'], 'With 8 drawers and a million keys, each chain would have 125,000 links, and each search would walk along one.'),
    ask('When may Java throw an object away?', ['When nothing that’s still in use leads to it', 'When the method that made it ends', 'After some time without use', 'When it’s set to `null`'], 'How old it is doesn’t matter, and neither does where it was made. As long as somebody can reach it, it stays.'),
    ask('Which of these is a memory leak?', ['A bean with a map that gets an entry for each visitor, and never loses one', 'A method that makes a million texts', 'A list of 10,000 stations', 'A recursion without an end'], 'The bean lives as long as the app, so its map does as well. The million texts can be thrown away at once, since nobody holds on to them.'),
    ask('An app died with `OutOfMemoryError`. What does the line in the stack trace tell you?', ['Only who asked for memory last', 'Who has used up the memory', 'Where the leak is', 'How much memory was missing'], 'It could be anybody. To see what fills the memory, count the objects: `jcmd 1 GC.class_histogram`.'),
    ask('Three tasks take 100, 200 and 300 milliseconds, and mostly wait. How long does this take?', ['About 300 milliseconds', 'About 600 milliseconds', 'About 100 milliseconds', 'About 200 milliseconds'], 'All three were handed over before anybody waited. The slowest one decides.', 'var a = pool.submit(this::first);\nvar b = pool.submit(this::second);\nvar c = pool.submit(this::third);\nreturn a.get() + b.get() + c.get();'),
    ask('And this one?', ['About 600 milliseconds', 'About 300 milliseconds', 'About 100 milliseconds', 'It never ends'], 'Each `get()` waits before the next task is even handed over. There’s a pool, but it’s still one after the other.', 'int sum = pool.submit(this::first).get();\nsum += pool.submit(this::second).get();\nsum += pool.submit(this::third).get();\nreturn sum;'),
    ask('A controller has a field `private int count` and does `count++` for each request. What can go wrong?', ['With many requests at once, some of them aren’t counted', 'Nothing, each request has its own controller', 'Only the first request is counted', 'It doesn’t compile'], 'There’s one controller for all requests, and `count++` is three steps. Two threads can read the same number.'),
    ask('Only `add` is `synchronized`, and `list` isn’t. Is that enough?', ['No. Whoever reads the list needs the same lock', 'Yes, because reading changes nothing', 'Yes, as long as the list is `final`', 'No, but only because `add` is too slow'], 'While one thread adds, another may be going through the list. That ends in a `ConcurrentModificationException`, or in half a list.', 'synchronized void add(String name) {\n  names.add(name);\n}\n\nString list() {\n  return String.join(", ", names);\n}'),
    ask('How many bytes does `"Zoë"` have in UTF-8?', ['4', '3', '6', '2'], '`Z` and `o` have one each, `ë` has two. `"Zoë".length()` is 3.'),
  ],
  tasks: [
    {
      name: 'The same letters', task: 'Out of LISTEN, you can make SILENT. Repair `Letters`, so that two of them are equal if they consist of the same letters, just as often, in any order. Big or small doesn’t matter. The app uses it as a key to find words that belong together.',
      starter: 'class Letters {\n  private final String word;\n\n  Letters(String word) {\n    this.word = word;\n  }\n\n  @Override\n  public boolean equals(Object other) {\n    return other instanceof Letters l && l.word.length() == word.length();\n  }\n}\n',
      solution: 'class Letters {\n  private final String sorted;\n\n  Letters(String word) {\n    char[] letters = word.toLowerCase().toCharArray();\n    Arrays.sort(letters);\n    this.sorted = new String(letters);\n  }\n\n  @Override\n  public boolean equals(Object other) {\n    return other instanceof Letters l && l.sorted.equals(sorted);\n  }\n\n  @Override\n  public int hashCode() {\n    return sorted.hashCode();\n  }\n}\n',
      given: desk('@PostMapping("/words")', 'List<List<String>> together(@RequestBody List<String> words) {', '  Map<Letters, List<String>> groups = new HashMap<>();', '  for (String word : words) {', '    groups.computeIfAbsent(new Letters(word), l -> new ArrayList<>()).add(word);', '  }', '  return groups.values().stream().sorted(Comparator.comparing(group -> group.get(0))).toList();', '}', '', '@GetMapping("/same")', 'boolean same(@RequestParam String a, @RequestParam String b) {', '  return new Letters(a).equals(new Letters(b));', '}'),
      tests: [
        gives('Listen and silent find each other', 'POST /words', [['listen', 'silent', 'tinsel'], ['tea', 'eat']], { send: ['listen', 'tea', 'silent', 'eat', 'tinsel'] }),
        gives('Big or small doesn’t matter', 'POST /words', [['Regal', 'large', 'LAGER']], { send: ['Regal', 'large', 'LAGER'] }),
        asks('Every letter counts, as often as it’s there', ['GET /same?a=aab&b=abb', { body: false }], ['GET /same?a=ab&b=aab', { body: false }], ['GET /same?a=noon&b=onno', { body: true }]),
      ],
    },
    {
      name: 'What you looked at last', task: 'The shop remembers the last 5 things that you’ve looked at, the newest first. If you look at something again, it moves to the front, and isn’t there twice. Write `Recent`: `look(name)` and `list()`. Whoever gets the list can’t change it.',
      starter: 'class Recent {\n\n  void look(String name) {\n  }\n\n  List<String> list() {\n    return List.of();\n  }\n}\n',
      solution: 'class Recent {\n  private static final int MOST = 5;\n  private final LinkedList<String> names = new LinkedList<>();\n\n  void look(String name) {\n    names.remove(name);\n    names.addFirst(name);\n    if (names.size() > MOST) {\n      names.removeLast();\n    }\n  }\n\n  List<String> list() {\n    return List.copyOf(names);\n  }\n}\n',
      given: desk('private final Recent recent = new Recent();', '', '@PostMapping("/look/{name}")', 'List<String> look(@PathVariable String name) {', '  recent.look(name);', '  return recent.list();', '}', '', '/** Tries to put something in from outside. */', '@PostMapping("/advert")', 'List<String> advert() {', '  try {', '    recent.list().add("Buy me!");', '  } catch (UnsupportedOperationException e) {', '    // Good, nobody can do that.', '  }', '  return recent.list();', '}'),
      tests: [
        asks('The newest comes first', ['POST /look/lamp', { body: ['lamp'] }], ['POST /look/rug', { body: ['rug', 'lamp'] }]),
        asks('There are never more than five', ...['a', 'b', 'c', 'd', 'e'].map(n => [`POST /look/${n}`, {}]), ['POST /look/f', { body: ['f', 'e', 'd', 'c', 'b'] }]),
        asks('Again means: to the front', ...['a', 'b', 'c', 'd', 'e'].map(n => [`POST /look/${n}`, {}]), ['POST /look/b', { body: ['b', 'e', 'd', 'c', 'a'] }], ['POST /look/b', { body: ['b', 'e', 'd', 'c', 'a'] }]),
        asks('Nobody puts anything in from outside', ['POST /look/lamp', {}], ['POST /advert', { body: ['lamp'] }]),
      ],
    },
    {
      name: 'Which copy is the biggest?', task: 'A file is on several servers. Write `Mirrors.sizes(servers)`: ask all of them at the same time, and give back a map from the name of each server to the size. If a server throws something, its size is -1.',
      starter: 'class Mirrors {\n\n  Map<String, Long> sizes(List<Mirror> servers) throws InterruptedException {\n    Map<String, Long> sizes = new TreeMap<>();\n    for (Mirror server : servers) {\n      sizes.put(server.name(), server.size());\n    }\n    return sizes;\n  }\n}\n',
      solution: 'class Mirrors {\n\n  Map<String, Long> sizes(List<Mirror> servers) throws InterruptedException {\n    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {\n      Map<String, Future<Long>> answers = new TreeMap<>();\n      for (Mirror server : servers) {\n        answers.put(server.name(), pool.submit(() -> server.size()));\n      }\n      Map<String, Long> sizes = new TreeMap<>();\n      for (String name : answers.keySet()) {\n        try {\n          sizes.put(name, answers.get(name).get());\n        } catch (ExecutionException e) {\n          sizes.put(name, -1L);\n        }\n      }\n      return sizes;\n    }\n  }\n}\n',
      given: [file('Mirror.java', `record Mirror(String name, long bytes, int millis) {

  long size() throws InterruptedException {
    Thread.sleep(millis);
    if (bytes < 0) {
      throw new IllegalStateException(name + " is down");
    }
    return bytes;
  }
}

@RestController
class MirrorController {

  @GetMapping("/sizes")
  Map<String, Long> sizes() throws InterruptedException {
    return new Mirrors().sizes(List.of(new Mirror("berlin", 700, 300), new Mirror("lima", 700, 300), new Mirror("osaka", 699, 300), new Mirror("oslo", 700, 200)));
  }

  @GetMapping("/storm")
  Map<String, Long> storm() throws InterruptedException {
    return new Mirrors().sizes(List.of(new Mirror("oslo", -5, 300), new Mirror("lima", 12, 300)));
  }
}
`)],
      tests: [
        gives('Every server has a size', 'GET /sizes', { berlin: 700, lima: 700, osaka: 699, oslo: 700 }),
        asks('All of them are asked at once', ['GET /sizes', { that: ({ ms }) => (ms < 700 ? null : `300 milliseconds would be enough, but it took ${Math.round(ms)}. Hand over all tasks before you wait for the first one.`) }]),
        gives('One of them is down', 'GET /storm', { lima: 12, oslo: -1 }),
      ],
    },
    {
      name: 'The till', task: 'Five people sell cakes, and one `Till` counts. `sell(cents)` adds a sale, and `report()` gives back how many sales there were, how many cents, and the biggest one. In the evening, the numbers are never right. Make it safe for many at once. The three numbers of a report must belong together.',
      starter: 'record Report(int sales, int cents, int biggest) {}\n\n@Service\nclass Till {\n  private int sales = 0;\n  private int cents = 0;\n  private int biggest = 0;\n\n  void sell(int price) {\n    sales++;\n    cents += price;\n    biggest = Math.max(biggest, price);\n  }\n\n  Report report() {\n    return new Report(sales, cents, biggest);\n  }\n}\n',
      solution: 'record Report(int sales, int cents, int biggest) {}\n\n@Service\nclass Till {\n  private int sales = 0;\n  private int cents = 0;\n  private int biggest = 0;\n\n  synchronized void sell(int price) {\n    sales++;\n    cents += price;\n    biggest = Math.max(biggest, price);\n  }\n\n  synchronized Report report() {\n    return new Report(sales, cents, biggest);\n  }\n}\n',
      given: [file('TillController.java', `@RestController
class TillController {
  private final Till till;

  TillController(Till till) {
    this.till = till;
  }

  @PostMapping("/sales/{cents}")
  Report sell(@PathVariable int cents) {
    till.sell(cents);
    return till.report();
  }

  @PostMapping("/rush")
  Report rush() {
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      for (int i = 0; i < 1000; i++) {
        pool.submit(() -> till.sell(250));
      }
    }
    return till.report();
  }
}
`)],
      tests: [
        asks('It counts, one after the other', ['POST /sales/250', { body: { sales: 1, cents: 250, biggest: 250 } }], ['POST /sales/400', { body: { sales: 2, cents: 650, biggest: 400 } }], ['POST /sales/100', { body: { sales: 3, cents: 750, biggest: 400 } }]),
        gives('A rush of a thousand', 'POST /rush', { sales: 1000, cents: 250000, biggest: 250 }),
        { name: 'Two sell something at the same moment', hereOnly: true, run: t => t.together({ start: ({ make }) => make('Till'), callers: [['Ada', x => x.sell(250)], ['Bo', x => x.sell(400)]], judge: async (_, x) => { const r = await x.report(); return r.sales === 2 && r.cents === 650 && r.biggest === 400 ? null : `there were two sales of 250 and 400, but the report says ${r.sales} sales, ${r.cents} cents, and ${r.biggest} for the biggest` } }) },
        { name: 'A report while somebody sells', hereOnly: true, run: t => t.together({ start: ({ make }) => make('Till'), callers: [['Ada', x => x.sell(250)], ['The boss', x => x.report()]], judge: ([, boss]) => (boss.value.cents === boss.value.sales * 250 ? null : `the report says ${boss.value.sales} sales and ${boss.value.cents} cents, which don’t belong together`) }) },
      ],
    },
    {
      name: 'How big is the picture?', task: 'A GIF begins with 6 bytes that spell `GIF89a` or `GIF87a`. Then come the width and the height, 2 bytes each, and the **smaller** part first: `64 1` means 64 + 1 × 256 = 320. Write `Gif.size(in)`: it gives back `320 x 200`, or `not a GIF` if it begins with something else or is too short.',
      starter: 'class Gif {\n\n  static String size(InputStream in) throws IOException {\n    return "";\n  }\n}\n',
      solution: 'class Gif {\n\n  static String size(InputStream in) throws IOException {\n    String name = new String(in.readNBytes(6), StandardCharsets.UTF_8);\n    if (!name.equals("GIF89a") && !name.equals("GIF87a")) {\n      return "not a GIF";\n    }\n    int width = in.read() + in.read() * 256;\n    int low = in.read();\n    int high = in.read();\n    return high == -1 ? "not a GIF" : width + " x " + (low + high * 256);\n  }\n}\n',
      given: desk('@PostMapping("/size")', 'String size(@RequestBody Map<String, String> sent) throws IOException {', '  return Gif.size(new ByteArrayInputStream(Base64.getDecoder().decode(sent.get("file"))));', '}'),
      tests: [
        gives('320 x 200', 'POST /size', '320 x 200', { send: { file: gif(64, 1, 200, 0, 0, 59) } }),
        gives('Bytes over 127 are positive as well', 'POST /size', '1023 x 65535', { send: { file: gif(255, 3, 255, 255) } }),
        gives('The older kind', 'POST /size', '1 x 2', { send: { file: Buffer64([71, 73, 70, 56, 55, 97, 1, 0, 2, 0]) } }),
        asks('Something else', ...[[137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 1, 0], [71, 73, 70], [], [71, 73, 70, 56, 57, 97, 64, 1, 200]].map(bytes => ['POST /size', { send: { file: Buffer64(bytes) }, body: 'not a GIF' }])),
      ],
    },
  ],
}
