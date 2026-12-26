// Module 1: the Java that servers are made of. A given controller calls the
// learner's plain classes, so every check can still be a real request.
import { ask, careful, gives, status, tidy, works } from '../../checks.js'
import { watch } from '../../film.js'

const desk = (...methods) => [{ name: 'Desk.java', code: `@RestController\nclass Desk {\n${methods.map(m => `  ${m}`).join('\n')}\n}\n` }]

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
    takeaway: 'Start a box, loop, change the box. Totals, counts, the biggest and the smallest are all that same pattern.',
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
    takeaway: 'A stream reads like the sentence you’d say out loud: take the trains, keep the big ones, take their names, sort them.',
  },
}

const DESK = [{ name: 'Desk.java', code: `// The counter. It passes questions to your code.
@RestController
class Desk {

  @GetMapping("/price")
  int price(@RequestParam int zones, @RequestParam int age) {
    return Fares.price(zones, age);
  }

  @GetMapping("/quote")
  Quote quote(@RequestParam int zones, @RequestParam List<Integer> ages) {
    return Fares.quote(zones, ages);
  }

  @ExceptionHandler(IllegalArgumentException.class)
  ResponseEntity<String> refuse(IllegalArgumentException e) {
    return ResponseEntity.badRequest().body(e.getMessage());
  }
}
` }]

const build = {
  intro: 'This is the start of your own ticket office. By the end of the course it’s a complete server, and you can put it on GitHub. It begins with the most important question of all: what does it cost?',
  steps: [
    'In `Quote.java`, write a record `Quote` with three whole numbers: `zones`, `people` and `total`.',
    'In `Fares.java`, write `static int price(int zones, int age)`. The full fare is 4 for each zone plus 2 for booking. Under 6 is free, and under 16 pays half.',
    'Write `static Quote quote(int zones, List<Integer> ages)`. It adds up the price for every age. A group of 5 or more gets 10% off the total: `total * 90 / 100`.',
    'Refuse nonsense. When `zones` isn’t 1 to 9, an age is below 0, or the list is empty, do `throw new IllegalArgumentException("…")` with a sentence that explains it. `Desk.java` turns that into a 400.',
  ],
  adds: {
    'Quote.java': 'record Quote() {}\n',
    'Fares.java': 'class Fares {\n\n  static int price(int zones, int age) {\n    return 0;\n  }\n\n  static Quote quote(int zones, List<Integer> ages) {\n    return null;\n  }\n}\n',
  },
  given: DESK,
  solution: {
    'Quote.java': 'record Quote(int zones, int people, int total) {}\n',
    'Fares.java': `class Fares {

  static final int PER_ZONE = 4;
  static final int BOOKING = 2;
  static final int GROUP_SIZE = 5;

  static int price(int zones, int age) {
    if (zones < 1 || zones > 9) {
      throw new IllegalArgumentException("Zones must be 1 to 9.");
    }
    if (age < 0) {
      throw new IllegalArgumentException("An age can't be below 0.");
    }
    int full = zones * PER_ZONE + BOOKING;
    if (age < 6) {
      return 0;
    }
    if (age < 16) {
      return full / 2;
    }
    return full;
  }

  static Quote quote(int zones, List<Integer> ages) {
    if (ages.isEmpty()) {
      throw new IllegalArgumentException("Somebody has to travel.");
    }
    int total = 0;
    for (int age : ages) {
      total += price(zones, age);
    }
    if (ages.size() >= GROUP_SIZE) {
      total = total * 90 / 100;
    }
    return new Quote(zones, ages.size(), total);
  }
}
`,
  },
  checks: [
    ...works(
      gives('An adult pays 4 for each zone, plus 2', 'GET /price?zones=3&age=40', 14),
      gives('A child of 15 pays half', 'GET /price?zones=3&age=15', 7),
      gives('A child of 5 travels for free', 'GET /price?zones=3&age=5', 0),
      gives('A quote adds up a family', 'GET /quote?zones=2&ages=40,38,10,3', { zones: 2, people: 4, total: 25 }),
      gives('Five people get 10% off', 'GET /quote?zones=2&ages=30,30,30,30,30', { zones: 2, people: 5, total: 45 }),
    ),
    ...careful(
      status('0 zones are refused', 'GET /price?zones=0&age=30', 400), status('10 zones are refused', 'GET /price?zones=10&age=30', 400),
      status('An age of -1 is refused', 'GET /quote?zones=2&ages=30,-1', 400), status('A quote for nobody is refused', 'GET /quote?zones=2&ages=', 400),
    ),
    ...tidy(
      ['quote() uses price()', code => /static Quote quote[\s\S]*price\(/.test(code), 'Don’t work the fare out twice. Let `quote` call `price`, so a new price changes in one place.'],
      ['The important numbers have names', /static final int/, 'What is 4? Give it a name at the top of the class: `static final int PER_ZONE = 4;`.'],
    ),
  ],
  hints: ['Write `Quote` first, since `Fares` needs it: `record Quote(int zones, int people, int total) {}`.', 'Put the checks at the top of `price`, before any sums. `quote` calls `price`, so it gets them for free.', 'In `quote`, loop over the ages and do `total += price(zones, age);`. After the loop, apply the group discount and `return new Quote(zones, ages.size(), total);`.'],
  takeaway: 'Rules like these are the heart of every server. Keeping them in plain classes, away from the web, makes them easy to read, test and change.',
}

const test = {
  questions: [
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
