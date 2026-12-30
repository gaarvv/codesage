// Module 1: the Java that servers are made of. A given controller calls the
// learner's plain classes, so every check can still be a real request.
import { ask, gives } from '../../checks.js'
import { watch } from '../../film.js'
import { desk } from './parts.js'
import build from './search/build.js'

const lessons = {
  'spring-values': {
    mode: 'build',
    story: 'Before the ticket office can open, it has to know what a ticket costs. Let’s teach it, one small piece of Java at a time.',
    learn: [
      'Every value in Java has a **type**: `int` is a whole number, `String` is text, `boolean` is true or false, and `double` has decimals.',
      'A **method** takes values in and gives one back. `static int price(int bags)` takes a whole number and must `return` a whole number.',
      'Code lives in a **class**. Every instruction ends with `;` and every `{` needs its `}`.',
    ],
    example: 'class Luggage {\n\n  static int price(int bags) {\n    int handling = 5;\n    return bags * 3 + handling;\n  }\n}',
    visual: watch(
      [3, 'Somebody asks for the price of 4 bags, so `bags` is 4.', { bags: 4 }],
      [4, 'This line makes a box called `handling`, and puts 5 in it.', { handling: 5 }],
      [5, 'Multiplying goes first: 4 times 3 is 12.', { 'bags * 3': 12 }],
      [5, 'Then 5 is added, and `return` hands 17 back to whoever asked.', { answer: 17 }],
    ),
    task: 'Build a class `Fares` with a method `fare`. It takes the number of `zones` and returns 4 for each zone, plus a booking fee of 2.',
    tiles: ['class Fares {', 'static int fare(int zones) {', 'int booking = 2;', 'return zones * 4 + booking;', '}', '}', 'static String fare(int zones) {', 'return zones + 4 * booking;'],
    joiner: '\n',
    solution: 'class Fares {\nstatic int fare(int zones) {\nint booking = 2;\nreturn zones * 4 + booking;\n}\n}',
    given: desk('@GetMapping("/fare")', 'int fare(@RequestParam int zones) {', '  return Fares.fare(zones);', '}'),
    tests: [gives('1 zone costs 6', 'GET /fare?zones=1', 6), gives('3 zones cost 14', 'GET /fare?zones=3', 14)],
    hints: ['Start with the class, then the method inside it.', 'The fare is a whole number, so the method starts with `static int`.', '`zones * 4` is for the zones. Add `booking` to that.'],
    used: 'Every price in a shop, every distance in a map and every score in a game comes out of a method like this one.',
    takeaway: 'A method is a small machine: typed values go in, one typed value comes out. Java checks the types before your program ever runs.',
  },

  'spring-if': {
    mode: 'write',
    story: 'Families have complained: why does a baby pay the same as a grown-up? The ticket office needs to make decisions.',
    learn: [
      '`if` runs its block only when the test in brackets is true. `else` runs when it isn’t.',
      'Compare numbers with `<`, `<=`, `>`, `>=` and `==`. Combine tests with `&&` (and) and `||` (or).',
      'A `return` ends the method at once. So you can deal with special cases first, and the normal case last.',
    ],
    example: 'class Parcels {\n\n  static int price(int kilos) {\n    if (kilos <= 1) {\n      return 3;\n    }\n    if (kilos <= 10) {\n      return 3 + kilos;\n    }\n    return 25;\n  }\n}',
    visual: watch(
      [3, 'What does a parcel of 6 kilos cost?', { kilos: 6 }],
      [4, 'Is 6 at most 1? No, so Java skips this block.', { 'kilos <= 1': false }],
      [7, 'Is 6 at most 10? Yes, so Java goes inside.', { 'kilos <= 10': true }],
      [8, '`return` hands back 9 and ends the method. The last line never runs.', { answer: 9 }],
    ),
    task: 'Finish `fare`. Under 6 travels for 0. Under 16 pays half of the full fare. Everyone else pays the full fare, which is `zones * 4 + 2`.',
    starter: 'class Fares {\n\n  static int fare(int zones, int age) {\n    int full = zones * 4 + 2;\n\n    return full;\n  }\n}\n',
    solution: 'class Fares {\n\n  static int fare(int zones, int age) {\n    int full = zones * 4 + 2;\n    if (age < 6) {\n      return 0;\n    }\n    if (age < 16) {\n      return full / 2;\n    }\n    return full;\n  }\n}\n',
    given: desk('@GetMapping("/fare")', 'int fare(@RequestParam int zones, @RequestParam int age) {', '  return Fares.fare(zones, age);', '}'),
    tests: [gives('An adult pays the full fare', 'GET /fare?zones=2&age=30', 10), gives('A 5-year-old travels for free', 'GET /fare?zones=2&age=5', 0), gives('A 6-year-old pays half', 'GET /fare?zones=2&age=6', 5), gives('A 15-year-old pays half', 'GET /fare?zones=1&age=15', 3), gives('A 16-year-old pays the full fare', 'GET /fare?zones=1&age=16', 6)],
    hints: ['Put the two tests between the `full` line and the last `return`.', 'Start with the youngest: `if (age < 6) { return 0; }`.', 'Then `if (age < 16) { return full / 2; }`. Anyone left pays `full`.'],
    used: 'Rules like these decide who gets a discount, who may read a file, and when a bank asks for a second signature.',
    takeaway: 'Bugs love edges. “Under 16” means `< 16`, so always try the numbers right at the border: 15 and 16.',
  },

  'spring-records': {
    mode: 'write',
    story: 'A ticket isn’t one number. It’s where you start, where you go, and what you paid. Those facts belong together.',
    learn: [
      'A **record** is a small class that holds facts. `record Room(String name, int seats) {}` is a complete one.',
      'Make one with `new Room("Oak", 12)`. Read its parts with `room.name()` and `room.seats()`.',
      'A record can have methods of its own, which use its parts directly. Glue text together with `+`.',
      'A record never changes. If something is different, you make a new one.',
    ],
    example: 'record Room(String name, int seats) {\n\n  boolean fits(int people) {\n    return people <= seats;\n  }\n\n  String sign() {\n    return name + ", " + seats + " seats";\n  }\n}',
    visual: watch(
      [1, '`new Room("Oak", 12)` makes one room. It remembers both facts.', { name: '"Oak"', seats: 12 }],
      [3, 'Somebody calls `room.fits(20)`.', { people: 20 }],
      [4, 'The method can see `seats`, because it’s part of the same room. 20 is not at most 12.', { answer: false }],
      [8, '`sign()` glues text and numbers into one text.', { people: undefined, answer: '"Oak, 12 seats"' }],
    ),
    task: 'Write a record `Ticket` with a `String from`, a `String to` and an `int price`. Give it a method `label()` that returns text like `Calder to Westry, 14`.',
    starter: 'record Ticket() {\n\n}\n',
    solution: 'record Ticket(String from, String to, int price) {\n\n  String label() {\n    return from + " to " + to + ", " + price;\n  }\n}\n',
    given: desk('@GetMapping("/ticket")', 'Ticket ticket() {', '  return new Ticket("Calder", "Westry", 14);', '}', '', '@GetMapping("/label")', 'String label(@RequestParam String from, @RequestParam String to, @RequestParam int price) {', '  return new Ticket(from, to, price).label();', '}'),
    tests: [gives('A ticket keeps its facts', 'GET /ticket', { from: 'Calder', to: 'Westry', price: 14 }), gives('label() describes it', 'GET /label?from=Calder&to=Westry&price=14', 'Calder to Westry, 14'), gives('It works for any ticket', 'GET /label?from=Northam&to=Lakeside&price=6', 'Northam to Lakeside, 6')],
    hints: ['The parts go in the brackets, with their types: `(String from, String to, int price)`.', 'The method starts with `String label() {`.', 'Glue the pieces: `from + " to " + to + ", " + price`. Mind the spaces.'],
    used: 'A message in WhatsApp, a song in Spotify and a payment at Stripe are records: a few facts that belong together.',
    takeaway: 'Records are how modern Java carries data around. In the next module, Spring turns them into JSON for you.',
  },

  'spring-loops': {
    mode: 'write',
    story: 'Most people buy more than one ticket. The till needs to go through the whole basket.',
    learn: [
      'A `List<Integer>` holds many whole numbers in order. Inside `< >`, Java wants `Integer` instead of `int`.',
      '`for (int price : prices)` runs its block once for each item, and `price` is the item of that round.',
      'To add things up, start a box at 0 before the loop and add to it in every round. `total += price` is short for `total = total + price`.',
    ],
    example: 'class Scales {\n\n  static int heaviest(List<Integer> kilos) {\n    int most = 0;\n    for (int k : kilos) {\n      if (k > most) {\n        most = k;\n      }\n    }\n    return most;\n  }\n}',
    visual: watch(
      [4, 'The list is 5, 9, 4. Before the loop, `most` is 0.', { most: 0 }],
      [[5, 6, 7], 'First round: 5 is more than 0, so `most` becomes 5.', { k: 5, most: 5 }],
      [[5, 6, 7], 'Second round: 9 is more than 5, so `most` becomes 9.', { k: 9, most: 9 }],
      [[5, 6], 'Third round: 4 isn’t more than 9. Nothing changes.', { k: 4 }],
      [10, 'The list has ended, so the method returns 9.', { k: undefined, answer: 9 }],
    ),
    task: 'Write `total`, which adds up all the prices in the list. If there are 5 tickets or more, take 10 off the total.',
    starter: 'class Basket {\n\n  static int total(List<Integer> prices) {\n    int total = 0;\n\n    return total;\n  }\n}\n',
    solution: 'class Basket {\n\n  static int total(List<Integer> prices) {\n    int total = 0;\n    for (int price : prices) {\n      total += price;\n    }\n    if (prices.size() >= 5) {\n      total -= 10;\n    }\n    return total;\n  }\n}\n',
    given: desk('@GetMapping("/total")', 'int total(@RequestParam List<Integer> prices) {', '  return Basket.total(prices);', '}'),
    tests: [gives('Two tickets are added up', 'GET /total?prices=6,14', 20), gives('Four tickets get nothing off', 'GET /total?prices=10,10,10,10', 40), gives('Five tickets get 10 off', 'GET /total?prices=10,10,10,10,10', 40), gives('So do six', 'GET /total?prices=6,6,6,6,6,6', 26)],
    hints: ['Loop with `for (int price : prices) { … }` and do `total += price;` inside.', '`prices.size()` says how many items the list has.', 'After the loop: `if (prices.size() >= 5) { total -= 10; }`.'],
    used: 'Your shopping basket, your step count and your bank balance are loops that add something up.',
    takeaway: 'Start a box, loop, change the box. Totals, counts, the biggest and the smallest are all that same pattern.',
  },

  'spring-text': {
    mode: 'write',
    story: 'People type their names in every way there is: “  ada   LOVELACE ”. On the ticket it should say Ada Lovelace. So you need tools for text.',
    learn: [
      'A `String` never changes. `text.toLowerCase()` and `text.toUpperCase()` give you a new one, and so does `text.strip()`, which takes the spaces off both ends.',
      '`text.split(",")` cuts a text at every comma. The text in brackets is a small pattern: `" +"` means one or more spaces, and `"[^a-z]+"` means anything that isn’t a letter from a to z.',
      '`word.substring(0, 1)` is the first letter, and `word.substring(1)` is all the rest. Counting starts at 0.',
      '`String.join(" ", words)` glues a list of words together again.',
    ],
    example: 'class Luggage {\n\n  static String label(String owner) {\n    List<String> letters = new ArrayList<>();\n    for (String word : owner.toUpperCase().split(" +")) {\n      letters.add(word.substring(0, 1));\n    }\n    return String.join(".", letters);\n  }\n}',
    visual: watch(
      [3, 'Somebody hands in a suitcase. The label should have two letters.', { owner: '"Ida van Dam"' }],
      [5, 'The text turns into capital letters, and is cut at the spaces.', { words: '["IDA", "VAN", "DAM"]' }],
      [6, 'From the first word, take the letter at place 0, up to 1.', { word: '"IDA"', letters: '["I"]' }],
      [6, 'The same for the other two.', { word: '"DAM"', letters: '["I", "V", "D"]' }],
      [8, '`join` puts a full stop between the letters.', { word: undefined, words: undefined, answer: '"I.V.D"' }],
    ),
    task: 'Finish `tidy`. It takes a name as somebody typed it, and gives every word a capital letter at the front and small letters after it, with one space in between.',
    starter: 'class Names {\n\n  static String tidy(String typed) {\n    List<String> parts = new ArrayList<>();\n\n    return String.join(" ", parts);\n  }\n}\n',
    solution: 'class Names {\n\n  static String tidy(String typed) {\n    List<String> parts = new ArrayList<>();\n    for (String word : typed.strip().toLowerCase().split(" +")) {\n      parts.add(word.substring(0, 1).toUpperCase() + word.substring(1));\n    }\n    return String.join(" ", parts);\n  }\n}\n',
    given: desk('@GetMapping("/tidy")', 'Map<String, String> tidy(@RequestParam String name) {', '  return Map.of("name", Names.tidy(name));', '}'),
    tests: [gives('Small letters get a capital in front', 'GET /tidy?name=ada%20lovelace', { name: 'Ada Lovelace' }), gives('Capitals in the wrong place disappear', 'GET /tidy?name=gRACE%20HOPPER', { name: 'Grace Hopper' }), gives('Extra spaces go away', 'GET /tidy?name=%20%20alan%20%20%20turing%20', { name: 'Alan Turing' })],
    hints: ['Loop over `typed.strip().toLowerCase().split(" +")`.', 'The first letter is `word.substring(0, 1).toUpperCase()`, and the rest is `word.substring(1)`.', 'In each round: `parts.add(word.substring(0, 1).toUpperCase() + word.substring(1));`.'],
    used: 'Every sign-up form does this to names and e-mail addresses. Cutting text into words is also how a search engine starts, and you’ll build one soon.',
    takeaway: 'Clean up what people type once, at the door. After that, the rest of your code can trust it.',
  },

  'spring-maps': {
    mode: 'write',
    story: 'The manager asks where everyone is going. You have a long list of destinations, and need a number next to each one.',
    learn: [
      'A **map** files values under keys, like a phone book: `Map<String, Integer>` files a number under a text.',
      '`map.put(key, value)` stores, `map.get(key)` reads, and `map.getOrDefault(key, 0)` gives 0 when the key isn’t there yet.',
      'A `HashMap` has no order. A `TreeMap` keeps its keys sorted.',
    ],
    example: 'class Lost {\n\n  static Map<String, Integer> byColour(List<String> umbrellas) {\n    Map<String, Integer> counts = new TreeMap<>();\n    for (String colour : umbrellas) {\n      int soFar = counts.getOrDefault(colour, 0);\n      counts.put(colour, soFar + 1);\n    }\n    return counts;\n  }\n}',
    visual: watch(
      [4, 'The umbrellas are red, blue, red. The map starts empty.', { counts: '{}' }],
      [[6, 7], 'Red isn’t in the map yet, so `soFar` is 0. Then 1 is stored under red.', { colour: '"red"', soFar: 0, counts: '{red=1}' }],
      [[6, 7], 'Blue isn’t there either. A second key appears.', { colour: '"blue"', soFar: 0, counts: '{blue=1, red=1}' }],
      [[6, 7], 'Red is there now, with 1. So 2 is stored in its place.', { colour: '"red"', soFar: 1, counts: '{blue=1, red=2}' }],
      [9, 'One number for each colour, sorted by name.', { colour: undefined, soFar: undefined }],
    ),
    task: 'Write `counts`, which returns how many times each city appears in the list. Use a `TreeMap`, so the cities come out sorted.',
    starter: 'class Popular {\n\n  static Map<String, Integer> counts(List<String> cities) {\n\n  }\n}\n',
    solution: 'class Popular {\n\n  static Map<String, Integer> counts(List<String> cities) {\n    Map<String, Integer> counts = new TreeMap<>();\n    for (String city : cities) {\n      counts.put(city, counts.getOrDefault(city, 0) + 1);\n    }\n    return counts;\n  }\n}\n',
    given: desk('@GetMapping("/popular")', 'Map<String, Integer> popular(@RequestParam List<String> cities) {', '  return Popular.counts(cities);', '}'),
    tests: [gives('Each city is counted', 'GET /popular?cities=Westry,Calder,Westry', { Calder: 1, Westry: 2 }), gives('Every city gets its own number', 'GET /popular?cities=A,B,C,A,A,B', { A: 3, B: 2, C: 1 }), { name: 'The cities are sorted', run: async ({ http, assert }) => assert.equal(Object.keys((await http('GET', '/popular?cities=Westry,Calder,Northam')).body), ['Calder', 'Northam', 'Westry'], 'the order') }],
    hints: ['Begin with `Map<String, Integer> counts = new TreeMap<>();` and end with `return counts;`.', 'Loop over the cities with `for (String city : cities)`.', 'In each round: `counts.put(city, counts.getOrDefault(city, 0) + 1);`.'],
    used: 'A map stands behind every “trending now” list, and behind every cache. The database Redis is one giant map.',
    takeaway: 'Whenever a question has the words “for each” in it, think of a map. It finds a key at once, however many there are.',
  },

  'spring-streams': {
    mode: 'write',
    story: 'The notice board shows only the big trains, in order of name. You could write a loop, but Java has a shorter way to say it.',
    learn: [
      '`list.stream()` sends the items down a line of steps. The list itself stays as it was.',
      '`filter` keeps the items that pass a test. `map` turns each item into something else. `sorted` puts them in order.',
      '`train -> train.seats() > 200` is a **lambda**: a tiny method without a name. When a lambda only calls one method, `Train::name` says the same.',
      '`toList()` at the end collects what’s left into a new list.',
    ],
    example: 'record Dog(String name, int age) {}\n\nclass Kennel {\n\n  static List<String> puppies(List<Dog> dogs) {\n    return dogs.stream()\n        .filter(dog -> dog.age() < 2)\n        .map(Dog::name)\n        .sorted()\n        .toList();\n  }\n}',
    visual: watch(
      [6, 'Four dogs start down the line.', { stream: 'Rex 1, Bo 7, Ivy 0, Max 3' }],
      [7, 'The filter asks each dog: younger than 2? Bo and Max drop out.', { stream: 'Rex 1, Ivy 0' }],
      [8, '`map` swaps each dog for its name.', { stream: '"Rex", "Ivy"' }],
      [[9, 10], 'The names are sorted, and collected into a list.', { stream: undefined, answer: '["Ivy", "Rex"]' }],
    ),
    task: 'Finish `bigTrains`. Return the names of the trains with more than 200 seats, sorted by name.',
    starter: 'record Train(String name, int seats) {}\n\nclass Board {\n\n  static List<String> bigTrains(List<Train> trains) {\n    return trains.stream()\n\n        .toList();\n  }\n}\n',
    solution: 'record Train(String name, int seats) {}\n\nclass Board {\n\n  static List<String> bigTrains(List<Train> trains) {\n    return trains.stream()\n        .filter(train -> train.seats() > 200)\n        .map(Train::name)\n        .sorted()\n        .toList();\n  }\n}\n',
    given: desk('@GetMapping("/board")', 'List<String> board(@RequestParam int extra) {', '  return Board.bigTrains(List.of(', '      new Train("Wren", 210), new Train("Kestrel", 320), new Train("Petal", 140),', '      new Train("Finch", 200), new Train("Heron", 150 + extra)));', '}'),
    tests: [gives('Only trains with more than 200 seats, sorted', 'GET /board?extra=0', ['Kestrel', 'Wren']), gives('A bigger Heron appears in the right place', 'GET /board?extra=100', ['Heron', 'Kestrel', 'Wren'])],
    rules: [{ test: /\.stream\(\)/, message: 'That works. This stop is about streams, so do it with .stream().' }],
    hints: ['The steps go between `.stream()` and `.toList()`, each on its own line.', 'Filter first: `.filter(train -> train.seats() > 200)`.', 'Then `.map(Train::name)` and `.sorted()`.'],
    used: 'Filters in a web shop, unread messages, search results: take a list, keep some, change them, sort them.',
    takeaway: 'A stream reads like the sentence you’d say out loud: take the trains, keep the big ones, take their names, sort them.',
  },

  'spring-fault-null': {
    mode: 'incident',
    story: 'It’s 8:02 on Monday. Since this morning there’s a new ticket for a whole week, and the counter can’t sell it: the screen says 500. There’s a queue, and everybody looks at you. Good news: Java has already written down what’s wrong.',
    log: `2026-03-02T08:02:14.471Z  INFO 1 --- [nio-8080-exec-1] o.s.web.servlet.DispatcherServlet        : Completed initialization in 1 ms
2026-03-02T08:02:14.477Z ERROR 1 --- [nio-8080-exec-1] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] in context with path [] threw exception [Request processing failed] with root cause

java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null
    at com.example.tickets.Prices.label(Prices.java:6)
    at com.example.tickets.Desk.label(Desk.java:6)
    at java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
    at java.base/java.lang.reflect.Method.invoke(Method.java:580)
    ... 41 more lines of Java, Spring and Tomcat`,
    find: {
      ask: 'This is what the server wrote. Which line tells you where in your own code it went wrong? Click it.',
      line: 5,
      leads: 6,
      right: 'That’s the one. In `Prices.java`, line 6, inside the method `label`. Everything below it only says how Java got there.',
      wrong: {
        1: 'A line with `INFO` is only the server talking. Nothing went wrong here.',
        2: 'This line says that a request failed, and when. The reason comes below it, and the place below that.',
        4: 'This is the message, and it says **what** happened: Java needed a number and got nothing. Now find **where**. Look just below.',
        6: 'Close. This is your code as well, but it’s the one that called `label`. The newest call is at the top.',
        '7-9': 'This is Java’s own code. It’s nearly never wrong. Look for a line with a file that you wrote.',
      },
      otherwise: 'Look for a line that begins with `at` and names one of your own files.',
    },
    learn: [
      'The **message** says what happened. `Cannot invoke "java.lang.Integer.intValue()"` means that Java wanted a number, and there was none. It even says who gave it nothing: `Map.get`.',
      'The lines with `at` are the **stack trace**: who called whom, with the newest at the top. The first one with your own package says where to look. `Prices.java:6` is line 6 of that file.',
      '`null` means “nothing”. A map gives `null` for a key it doesn’t have. Put that in an `int` and Java has to give up, because an `int` is always a number.',
      'An `Integer` with a capital letter may be `null`, and an `int` may not. That’s why you can ask an `Integer` whether it’s there.',
    ],
    errors: [
      { name: 'NullPointerException', says: 'Cannot invoke "…" because "…" is null', means: 'You used something that isn’t there. The message names it.', fix: 'Find out why it’s empty. Then either make sure that it never is, or ask first with `if (x == null)`.' },
      { name: 'IndexOutOfBoundsException', says: 'Index 3 out of bounds for length 3', means: 'A list with 3 items has the places 0, 1 and 2. There’s no 3.', fix: 'Loops go on while `i < list.size()`, not `<=`. Better still: `for (String x : list)`, which can’t get it wrong.' },
      { name: 'NumberFormatException', says: 'For input string: "12a"', means: '`Integer.parseInt` was given a text that isn’t a number.', fix: 'Somebody typed that. Say no politely instead of breaking. In module 5 you’ll do that for a whole request at once.' },
      { name: 'UnsupportedOperationException', says: 'null', means: 'You tried to change a list that can’t be changed. `List.of(…)` and `toList()` give such lists.', fix: 'Make a copy that you may change: `new ArrayList<>(list)`.' },
      { name: 'ArithmeticException', says: '/ by zero', means: 'A whole number was divided by 0. Often it’s the size of an empty list.', fix: 'Deal with the empty list first, and divide after that.' },
    ],
    task: 'Repair `label`. For a ticket that has no price in the map, it should return `Ask at the counter`. The others stay as they are.',
    file: 'Prices.java',
    starter: 'class Prices {\n\n  static final Map<String, Integer> CENTS = Map.of("single", 250, "day", 700, "month", 7900);\n\n  static String label(String type, int people) {\n    int each = CENTS.get(type);\n    return people + " x " + type + ": " + each * people + " cents";\n  }\n}\n',
    solution: 'class Prices {\n\n  static final Map<String, Integer> CENTS = Map.of("single", 250, "day", 700, "month", 7900);\n\n  static String label(String type, int people) {\n    Integer each = CENTS.get(type);\n    if (each == null) {\n      return "Ask at the counter";\n    }\n    return people + " x " + type + ": " + each * people + " cents";\n  }\n}\n',
    given: [{ name: 'Desk.java', code: '@RestController\nclass Desk {\n\n  @GetMapping("/label")\n  Map<String, String> label(@RequestParam String type, @RequestParam int people) {\n    return Map.of("label", Prices.label(type, people));\n  }\n}\n' }],
    alarm: [['GET /label?type=week&people=2']],
    tests: [gives('The request that failed gets an answer', 'GET /label?type=week&people=2', { label: 'Ask at the counter' }), gives('A day ticket still has its price', 'GET /label?type=day&people=3', { label: '3 x day: 2100 cents' }), gives('So has a single one', 'GET /label?type=single&people=1', { label: '1 x single: 250 cents' }), gives('Any other unknown ticket works as well', 'GET /label?type=moon&people=1', { label: 'Ask at the counter' })],
    hints: ['Look at line 6 of the code. What does `CENTS.get("week")` give, when nobody ever put a week in?', 'Change `int each` to `Integer each`. An `Integer` may be empty, so you can ask it.', 'Right below: `if (each == null) { return "Ask at the counter"; }`.'],
    takeaway: 'Read the message, then the first line with your own file in it. Two lines out of fifty, and most errors are found.',
    after: {
      first: 'Say what’s going on, and give people a way around it: “Week tickets are sold at the counter today.” If the trouble came with a new version, going back to the old one is quicker than any repair.',
      never: 'Write a test that asks for a ticket nobody knows. And next time you call `get` on a map, ask yourself what should happen when there’s nothing there.',
    },
  },
}

const test = {
  questions: [
    ask('What does `"to  Calder".split(" +")` give?', ['Two words: `to` and `Calder`', 'Three words, one of them empty', 'The text as it was', 'Nine single letters'], '`" +"` means one or more spaces, so two spaces in a row are one cut.'),
    ask('`prices.get("week")` on a map without that key gives …', ['`null`', '0', 'An empty text', 'An exception, right there'], 'A map answers `null`, which means “nothing here”. The exception comes later, when somebody uses that null as if it were a number.'),
    ask('Where do you start reading?', ['At the first line that begins with `at` and names a file of yours', 'At the very last line', 'At the line with `DispatcherServlet`', 'At the time in front of the first line'], 'The message says what happened. The first line in your own code says where. Everything below is how Java got there.', 'java.lang.ArithmeticException: / by zero\n  at com.example.shop.Bill.each(Bill.java:9)\n  at com.example.shop.BillDesk.show(BillDesk.java:21)\n  at org.springframework.web.servlet.DispatcherServlet…'),
    ask('What does this return for `seats(7)`?', ['3', '3.5', '4', 'Nothing, it doesn’t compile'], 'Dividing two whole numbers gives a whole number. Java drops what comes after the point.', 'static int seats(int people) {\n  return people / 2;\n}'),
    ask('Why does Java refuse this method?', ['It can end without returning a number', '`if` needs an `else`', '`age` must be a `String`', 'A method can’t have two brackets'], 'If `age` is 18 or more, the method reaches its end and never returns the `int` it promised.', 'static int price(int age) {\n  if (age < 18) {\n    return 3;\n  }\n}'),
    ask('How do you read the name from `Train train = new Train("Wren", 90)`?', ['`train.name()`', '`train.getName()`', '`train["name"]`', '`Train.name`'], 'A record has a method for each part, with the same name as the part.', 'record Train(String name, int seats) {}'),
    ask('How do you check that two texts are the same?', ['`a.equals(b)`', '`a == b`', '`a = b`', '`a.same(b)`'], '`==` asks if both are the very same object. For text, use `equals`.'),
    ask('What is in `total` at the end?', ['9', '5', '0', '24'], 'The loop adds each number to `total`: 0 + 2 + 3 + 4.', 'int total = 0;\nfor (int n : List.of(2, 3, 4)) {\n  total += n;\n}'),
    ask('What does `counts.getOrDefault("Calder", 0)` give when Calder isn’t in the map?', ['0', '`null`', 'An error', 'An empty text'], 'That’s what the second value is for: the answer when the key is missing. Plain `get` would give `null`.'),
    ask('Which type can hold 12.5?', ['`double`', '`int`', '`boolean`', '`long`'], '`int` and `long` hold whole numbers only.'),
    ask('What does this give?', ['`[4, 6]`', '`[2, 4, 6]`', '`[1, 2, 3]`', '`[2, 3]`'], 'The filter keeps 2 and 3. Then each one is doubled.', 'List.of(1, 2, 3).stream()\n    .filter(n -> n > 1)\n    .map(n -> n * 2)\n    .toList()'),
    ask('Which test is true for exactly the ages 6 to 15?', ['`age >= 6 && age < 16`', '`age > 6 && age < 15`', '`age >= 6 || age < 16`', '`age > 6 && age <= 16`'], 'Both sides must hold, so it’s `&&`. 6 itself counts, so `>=`. 16 doesn’t, so `<`.'),
    ask('A ticket got cheaper. How do you change the price in a record?', ['You make a new record with the new price', 'Call `ticket.setPrice(5)`', 'Write `ticket.price = 5`', 'You delete the old one first'], 'Records never change. That makes them safe to pass around, as nobody can alter yours.'),
  ],
  tasks: [
    { name: 'Late fee', task: 'Write `static int fee(int days)` in a class `Library`. Up to 7 days is free. After that, each extra day costs 2, but never more than 20 in total.', starter: 'class Library {\n\n}\n', solution: 'class Library {\n  static int fee(int days) {\n    if (days <= 7) {\n      return 0;\n    }\n    int fee = (days - 7) * 2;\n    if (fee > 20) {\n      return 20;\n    }\n    return fee;\n  }\n}\n', given: desk('@GetMapping("/fee")', 'int fee(@RequestParam int days) {', '  return Library.fee(days);', '}'), tests: [gives('7 days is free', 'GET /fee?days=7', 0), gives('8 days costs 2', 'GET /fee?days=8', 2), gives('12 days costs 10', 'GET /fee?days=12', 10), gives('17 days costs 20', 'GET /fee?days=17', 20), gives('100 days still costs 20', 'GET /fee?days=100', 20)] },
    { name: 'Average delay', task: 'Write `static double average(List<Integer> minutes)` in a class `Delays`. It returns the average, such as 2.5 for 2 and 3. For an empty list it returns 0.', starter: 'class Delays {\n\n}\n', solution: 'class Delays {\n  static double average(List<Integer> minutes) {\n    if (minutes.isEmpty()) {\n      return 0;\n    }\n    int total = 0;\n    for (int m : minutes) {\n      total += m;\n    }\n    return (double) total / minutes.size();\n  }\n}\n', given: desk('@GetMapping("/average")', 'double average(@RequestParam List<Integer> minutes) {', '  return Delays.average(minutes);', '}'), tests: [gives('The average of 4 and 6 is 5', 'GET /average?minutes=4,6', 5), gives('The average of 2 and 3 is 2.5', 'GET /average?minutes=2,3', 2.5), gives('No delays at all gives 0', 'GET /average?minutes=', 0)] },
    { name: 'A platform', task: 'Write a record `Platform` with an `int number` and a `boolean covered`. Give it a method `String sign()` that returns `Platform 4, covered` or `Platform 4, open air`.', starter: 'record Platform() {\n\n}\n', solution: 'record Platform(int number, boolean covered) {\n  String sign() {\n    if (covered) {\n      return "Platform " + number + ", covered";\n    }\n    return "Platform " + number + ", open air";\n  }\n}\n', given: desk('@GetMapping("/platform")', 'Platform platform() {', '  return new Platform(4, true);', '}', '', '@GetMapping("/sign")', 'String sign(@RequestParam int number, @RequestParam boolean covered) {', '  return new Platform(number, covered).sign();', '}'), tests: [gives('It keeps its facts', 'GET /platform', { number: 4, covered: true }), gives('A covered platform', 'GET /sign?number=4&covered=true', 'Platform 4, covered'), gives('An open one', 'GET /sign?number=7&covered=false', 'Platform 7, open air')] },
    { name: 'Letters per word', task: 'Write `static Map<Integer, Integer> lengths(List<String> words)` in a class `Words`. It returns how many words there are of each length, for example `{3=2, 5=1}`. Use a `TreeMap`.', starter: 'class Words {\n\n}\n', solution: 'class Words {\n  static Map<Integer, Integer> lengths(List<String> words) {\n    Map<Integer, Integer> counts = new TreeMap<>();\n    for (String word : words) {\n      counts.put(word.length(), counts.getOrDefault(word.length(), 0) + 1);\n    }\n    return counts;\n  }\n}\n', given: desk('@GetMapping("/lengths")', 'Map<Integer, Integer> lengths(@RequestParam List<String> words) {', '  return Words.lengths(words);', '}'), tests: [gives('Words of the same length are counted together', 'GET /lengths?words=cat,dog,horse', { 3: 2, 5: 1 }), gives('One word', 'GET /lengths?words=owl', { 3: 1 }), gives('All different', 'GET /lengths?words=a,bb,ccc', { 1: 1, 2: 1, 3: 1 })] },
  ],
}

export default { lessons, build, test }
