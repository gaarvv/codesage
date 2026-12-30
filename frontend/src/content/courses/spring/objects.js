// Module 3: classes that remember, types that can only be a few things, and methods that call
// themselves. Every stop is a piece of the language that the learner builds at the end.
import { asks, gives, status } from '../../checks.js'
import { watch } from '../../film.js'
import build from './newt/build.js'
import { desk } from './parts.js'
import test from './objects-test.js'

const lessons = {
  'spring-object': {
    mode: 'write',
    story: 'Until now, your methods forgot everything as soon as they were done. The ferry can’t work like that. It has to remember who’s already on board.',
    learn: [
      'A class can have **fields**: values that belong to an object and stay there between two calls. `private` means that nobody outside the class can touch them.',
      'A **constructor** has the name of the class and no return type. It runs once, when somebody writes `new Tank(50)`, and gives the fields their first values.',
      '`this.size = size` means: the field called `size` gets the value that came in. `final` is for fields that never change afterwards.',
      'Methods without `static` belong to one object. Two tanks each have their own `litres`.',
    ],
    example: 'class Tank {\n  private final int size;\n  private int litres = 0;\n\n  Tank(int size) {\n    this.size = size;\n  }\n\n  boolean fill(int more) {\n    if (litres + more > size) {\n      return false;\n    }\n    litres += more;\n    return true;\n  }\n}',
    visual: watch(
      [[5, 6, 7], '`new Tank(50)` runs the constructor. The tank knows its size now.', { size: 50, litres: 0 }],
      [[9, 13, 14], '`fill(30)`: there’s room, so the field `litres` changes.', { litres: 30, answer: true }],
      [[9, 10, 11], '`fill(40)`: 30 and 40 are too much. Nothing changes.', { answer: false }],
      [[9, 13, 14], '`fill(20)`: the tank still knew about the 30. Now it’s full.', { litres: 50, answer: true }],
    ),
    task: 'Write the class `Ferry`. It’s made with a number of seats. `board(people)` answers `true` and takes them on if there’s room for all of them, and otherwise answers `false` and changes nothing. `free()` says how many seats are left.',
    starter: 'class Ferry {\n\n  Ferry(int seats) {\n  }\n\n  boolean board(int people) {\n    return false;\n  }\n\n  int free() {\n    return 0;\n  }\n}\n',
    solution: 'class Ferry {\n  private final int seats;\n  private int taken = 0;\n\n  Ferry(int seats) {\n    this.seats = seats;\n  }\n\n  boolean board(int people) {\n    if (people > free()) {\n      return false;\n    }\n    taken += people;\n    return true;\n  }\n\n  int free() {\n    return seats - taken;\n  }\n}\n',
    given: desk('private final Ferry big = new Ferry(12);', 'private final Ferry small = new Ferry(4);', '', '@PostMapping("/{ferry}/board")', 'Map<String, Object> board(@PathVariable String ferry, @RequestParam int people) {', '  Ferry chosen = ferry.equals("big") ? big : small;', '  return Map.of("ok", chosen.board(people), "free", chosen.free());', '}'),
    tests: [
      asks('Five people go on the big ferry', ['POST /big/board?people=5', { body: { ok: true, free: 7 } }]),
      asks('It remembers the ones before', ['POST /big/board?people=5', { body: { ok: true, free: 7 } }], ['POST /big/board?people=7', { body: { ok: true, free: 0 } }]),
      asks('Too many are turned away, and nobody loses a seat', ['POST /big/board?people=10', { body: { ok: true, free: 2 } }], ['POST /big/board?people=3', { body: { ok: false, free: 2 } }], ['POST /big/board?people=2', { body: { ok: true, free: 0 } }]),
      asks('Each ferry counts for itself', ['POST /big/board?people=4', { body: { ok: true, free: 8 } }], ['POST /small/board?people=4', { body: { ok: true, free: 0 } }]),
    ],
    hints: ['The ferry needs two fields: how many seats it has, and how many are taken.', 'In the constructor: `this.seats = seats;`. The free seats are `seats - taken`.', '`if (people > free()) { return false; }`, then `taken += people;` and `return true;`.'],
    used: 'A shopping basket, an open connection to a database and a chess game are all objects that remember something, with methods that watch over it.',
    takeaway: 'Keep the fields private, and let methods change them. Then a wrong number of passengers can only come from one place.',
  },

  'spring-enum': {
    mode: 'write',
    story: 'A signal is red, green or yellow. It’s never “grene”, and never purple. A text could be any of those, so a text is the wrong type.',
    learn: [
      'An **enum** is a type with a fixed list of values: `enum Size { SMALL, LARGE }`. Everything else doesn’t even compile.',
      'An enum can have methods. Inside, `this` is the value the method was called on. The list ends with a `;` when methods follow.',
      '`switch` can give back a value: `return switch (this) { case SMALL -> 3; … };`. With an enum, Java checks that you haven’t forgotten one.',
    ],
    example: 'enum Size {\n  SMALL, MEDIUM, LARGE;\n\n  int price() {\n    return switch (this) {\n      case SMALL -> 3;\n      case MEDIUM -> 4;\n      case LARGE -> 5;\n    };\n  }\n\n  boolean needsTwoHands() {\n    return this == LARGE;\n  }\n}',
    visual: watch(
      [2, 'There are exactly three sizes. Nobody can order a fourth.', { cup: 'MEDIUM' }],
      [[4, 5], '`cup.price()`: inside the method, `this` is MEDIUM.', { this: 'MEDIUM' }],
      [7, 'The switch goes to the line for MEDIUM.', { answer: 4 }],
      [[11, 12], 'Two values of an enum may be compared with `==`.', { answer: false }],
    ),
    task: 'Give `Light` two methods. `next()` is the light that comes after this one: red, green, yellow, and then red again. `mayGo()` is `true` only for green.',
    starter: 'enum Light {\n  RED, GREEN, YELLOW;\n\n  Light next() {\n    return this;\n  }\n\n  boolean mayGo() {\n    return true;\n  }\n}\n',
    solution: 'enum Light {\n  RED, GREEN, YELLOW;\n\n  Light next() {\n    return switch (this) {\n      case RED -> GREEN;\n      case GREEN -> YELLOW;\n      case YELLOW -> RED;\n    };\n  }\n\n  boolean mayGo() {\n    return this == GREEN;\n  }\n}\n',
    given: desk('@GetMapping("/lights/{light}")', 'Map<String, Object> light(@PathVariable Light light) {', '  return Map.of("next", light.next(), "mayGo", light.mayGo());', '}'),
    tests: [gives('After red comes green', 'GET /lights/RED', { next: 'GREEN', mayGo: false }), gives('Green means go, and yellow is next', 'GET /lights/GREEN', { next: 'YELLOW', mayGo: true }), gives('After yellow, it starts again', 'GET /lights/YELLOW', { next: 'RED', mayGo: false }), status('Spring refuses a light that doesn’t exist', 'GET /lights/PURPLE', 400)],
    hints: ['`next()` is a switch with three lines, one for each light.', '`return switch (this) { case RED -> GREEN; … };`. Mind the `;` at the very end.', '`mayGo()` needs only one line: `return this == GREEN;`.'],
    used: 'The state of an order, a payment or a parcel is an enum in nearly every company: NEW, PAID, SENT, DELIVERED.',
    takeaway: 'When something can only be one of a few things, make it an enum. Then a typing mistake is found by the compiler and not by a customer.',
  },

  'spring-generic': {
    mode: 'write',
    story: 'Ctrl+Z takes back the last thing you did, then the one before. That needs a pile: what went on last comes off first. You want one pile for words, one for numbers, and to write it only once.',
    learn: [
      'A class can leave a type open: `class Box<T>`. The `T` stands for a type that’s chosen later: `Box<String>`, or `Box<Integer>`.',
      'Inside the class, use `T` like any other type: for fields, for what comes in, and for what you return.',
      '`new Box<>()` with empty brackets lets Java work the type out by itself. You’ve been using such a class all along: `List<T>`.',
      'A pile like this is called a **stack**. You **push** something on, and **pop** it off again.',
    ],
    example: 'class Shelf<T> {\n  private final List<T> things = new ArrayList<>();\n\n  void put(T thing) {\n    things.add(thing);\n  }\n\n  T first() {\n    return things.get(0);\n  }\n\n  int size() {\n    return things.size();\n  }\n}',
    visual: watch(
      [1, '`Shelf<String> shelf = new Shelf<>()`. For this shelf, `T` is String.', { T: 'String', things: '[]' }],
      [[4, 5], '`shelf.put("tea")`. A number wouldn’t compile here.', { things: '["tea"]' }],
      [[4, 5], '`shelf.put("jam")`.', { things: '["tea", "jam"]' }],
      [[8, 9], '`first()` gives back a String, as promised, and nobody has to check.', { answer: '"tea"' }],
    ),
    task: 'Write `Pile<T>` with three methods. `push(thing)` puts something on top. `pop()` takes the top one off and returns it. `isEmpty()` says whether nothing is left.',
    starter: 'class Pile<T> {\n  private final List<T> things = new ArrayList<>();\n\n  void push(T thing) {\n  }\n\n  T pop() {\n    return null;\n  }\n\n  boolean isEmpty() {\n    return true;\n  }\n}\n',
    solution: 'class Pile<T> {\n  private final List<T> things = new ArrayList<>();\n\n  void push(T thing) {\n    things.add(thing);\n  }\n\n  T pop() {\n    return things.remove(things.size() - 1);\n  }\n\n  boolean isEmpty() {\n    return things.isEmpty();\n  }\n}\n',
    given: desk('private final Pile<String> before = new Pile<>();', 'private String text = "";', '', '@PostMapping("/type")', 'Map<String, String> type(@RequestParam String word) {', '  before.push(text);', '  text = text + word;', '  return Map.of("text", text);', '}', '', '@PostMapping("/undo")', 'Map<String, String> undo() {', '  if (!before.isEmpty()) {', '    text = before.pop();', '  }', '  return Map.of("text", text);', '}', '', '@GetMapping("/backwards")', 'List<Integer> backwards(@RequestParam List<Integer> numbers) {', '  Pile<Integer> pile = new Pile<>();', '  numbers.forEach(pile::push);', '  List<Integer> result = new ArrayList<>();', '  while (!pile.isEmpty()) {', '    result.add(pile.pop());', '  }', '  return result;', '}'),
    tests: [
      asks('Undo takes back the last word', ['POST /type?word=Hello', { body: { text: 'Hello' } }], ['POST /type?word=World', { body: { text: 'HelloWorld' } }], ['POST /undo', { body: { text: 'Hello' } }]),
      asks('Undo works again and again, down to nothing', ['POST /type?word=a', { body: { text: 'a' } }], ['POST /type?word=b', { body: { text: 'ab' } }], ['POST /type?word=c', { body: { text: 'abc' } }], ['POST /undo', { body: { text: 'ab' } }], ['POST /undo', { body: { text: 'a' } }], ['POST /undo', { body: { text: '' } }], ['POST /undo', { body: { text: '' } }]),
      gives('The same pile holds numbers, and turns them round', 'GET /backwards?numbers=1,2,3', [3, 2, 1]),
    ],
    hints: ['The top of the pile is the end of the list. So `push` is just `things.add(thing);`.', 'The last item stands at `things.size() - 1`, because counting starts at 0.', '`return things.remove(things.size() - 1);` takes it out and returns it at once.'],
    used: 'Undo in every editor, the “back” button of your browser, and Java itself, which remembers on a stack which method called which.',
    takeaway: 'A type in `< >` lets you write something once and use it for everything, without giving up the compiler’s help.',
  },

  'spring-throw': {
    mode: 'write',
    story: 'A ticket says 25:70. There is no such time. A method that should return a number can’t return “I don’t know”. It has to stop, and tell somebody.',
    learn: [
      '`throw new SomeException(…)` ends the method at once. The one that called it ends too, and so on, until somebody **catches** it.',
      'Your own exception is a small class: `class TooHeavyException extends RuntimeException`. `super(message)` hands the message on to Java’s own part.',
      'It may carry more than a message. A field with the weight lets whoever catches it do something sensible.',
      '`try { … } catch (TooHeavyException e) { … }`: if something in the first block throws it, Java jumps to the second one. `e.getMessage()` is the text.',
    ],
    example: 'class TooHeavyException extends RuntimeException {\n  private final int kilos;\n\n  TooHeavyException(int kilos) {\n    super("That’s " + kilos + " kilos, and 20 are allowed.");\n    this.kilos = kilos;\n  }\n\n  int tooMuch() {\n    return kilos - 20;\n  }\n}\n\nclass Scales {\n  static void check(int kilos) {\n    if (kilos > 20) {\n      throw new TooHeavyException(kilos);\n    }\n  }\n\n  static String label(int kilos) {\n    try {\n      check(kilos);\n      return "Fine";\n    } catch (TooHeavyException e) {\n      return "Take out " + e.tooMuch();\n    }\n  }\n}',
    visual: watch(
      [[21, 23], '`label(26)` calls `check(26)`.', { kilos: 26 }],
      [[16, 17], '26 is too much. An exception is made, and thrown.', { e: 'TooHeavyException' }],
      [[23, 24], '`check` is over at once. The line with “Fine” never runs.'],
      [[25, 26], 'Here it’s caught. It still knows the weight.', { answer: '"Take out 6"' }],
    ),
    task: 'Finish `BadTimeException`: its message is `25:70 is not a time`, for the text it’s made with. In `Clock`, `minutes(text)` throws it when the hour is above 23 or the minute above 59. `check(times)` returns the messages for all the wrong times in the list.',
    starter: 'class BadTimeException extends RuntimeException {\n\n  BadTimeException(String text) {\n  }\n}\n\nclass Clock {\n\n  /** Minutes since midnight: "01:30" is 90. */\n  static int minutes(String text) {\n    String[] parts = text.split(":");\n    int hour = Integer.parseInt(parts[0]);\n    int minute = Integer.parseInt(parts[1]);\n\n    return hour * 60 + minute;\n  }\n\n  static List<String> check(List<String> times) {\n    List<String> problems = new ArrayList<>();\n    for (String time : times) {\n      minutes(time);\n    }\n    return problems;\n  }\n}\n',
    solution: 'class BadTimeException extends RuntimeException {\n\n  BadTimeException(String text) {\n    super(text + " is not a time");\n  }\n}\n\nclass Clock {\n\n  /** Minutes since midnight: "01:30" is 90. */\n  static int minutes(String text) {\n    String[] parts = text.split(":");\n    int hour = Integer.parseInt(parts[0]);\n    int minute = Integer.parseInt(parts[1]);\n    if (hour > 23 || minute > 59) {\n      throw new BadTimeException(text);\n    }\n    return hour * 60 + minute;\n  }\n\n  static List<String> check(List<String> times) {\n    List<String> problems = new ArrayList<>();\n    for (String time : times) {\n      try {\n        minutes(time);\n      } catch (BadTimeException e) {\n        problems.add(e.getMessage());\n      }\n    }\n    return problems;\n  }\n}\n',
    given: desk('@GetMapping("/minutes")', 'int minutes(@RequestParam String time) {', '  return Clock.minutes(time);', '}', '', '@GetMapping("/check")', 'List<String> check(@RequestParam List<String> times) {', '  return Clock.check(times);', '}', '', '@ExceptionHandler(BadTimeException.class)', '@ResponseStatus(HttpStatus.BAD_REQUEST)', 'Map<String, String> bad(BadTimeException e) {', '  return Map.of("problem", e.getMessage());', '}'),
    tests: [gives('A good time is worked out', 'GET /minutes?time=01:30', 90), gives('23:59 is still fine', 'GET /minutes?time=23:59', 1439), asks('25:70 is refused, with a reason', ['GET /minutes?time=25:70', { status: 400, body: { problem: '25:70 is not a time' } }]), asks('So is 24:00', ['GET /minutes?time=24:00', { status: 400, body: { problem: '24:00 is not a time' } }]), gives('One bad time doesn’t stop the rest from being checked', 'GET /check?times=08:15,25:00,12:00,11:60', ['25:00 is not a time', '11:60 is not a time'])],
    hints: ['The message goes to Java’s part of the exception: `super(text + " is not a time");`.', 'After reading the two numbers: `if (hour > 23 || minute > 59) { throw new BadTimeException(text); }`.', 'Put the `try` inside the loop, around `minutes(time);`, and in the `catch`: `problems.add(e.getMessage());`.'],
    used: '“Your card was declined” began as an exception deep inside, thrown by a method that had never heard of a web page.',
    takeaway: 'Throw where you notice the problem, catch where you can do something about it. Those are rarely the same place.',
  },

  'spring-read': {
    mode: 'write',
    story: 'A stationmaster writes notes like “12 adults and 3 dogs, -4 degrees”. You need the numbers. There’s no comma to cut at, so you’ll read it the way people do: letter by letter.',
    learn: [
      '`text.charAt(i)` is the letter at place `i`. It’s a `char`: one letter, in single quotes, like `\'a\'`.',
      '`Character.isDigit(c)` and `Character.isLetter(c)` tell you what kind it is.',
      'The trick is a number that says **where you are**. When something begins, remember the place, go on as long as it lasts, and cut out the piece with `text.substring(start, at)`.',
      'Always check `at < text.length()` first. Behind the last letter, there’s nothing to look at.',
    ],
    example: 'class Reader {\n\n  static List<String> words(String text) {\n    List<String> words = new ArrayList<>();\n    int at = 0;\n    while (at < text.length()) {\n      int start = at;\n      while (at < text.length() && Character.isLetter(text.charAt(at))) {\n        at++;\n      }\n      if (at > start) {\n        words.add(text.substring(start, at));\n      } else {\n        at++;\n      }\n    }\n    return words;\n  }\n}',
    visual: watch(
      [[5, 7], 'The text is `go, now`. We begin at place 0.', { at: 0, start: 0, words: '[]' }],
      [[8, 9], 'g and o are letters. The comma isn’t, so we stop there.', { at: 2 }],
      [[11, 12], 'From 0 up to 2: that’s a word.', { words: '["go"]' }],
      [[13, 14], 'At the comma, no word begins. One step on, and the same at the space.', { start: 3, at: 4 }],
      [[8, 9, 12], 'Then n, o, w, until the text is over.', { start: 4, at: 7, words: '["go", "now"]' }],
    ),
    task: 'Write `numbers(text)`, which returns all whole numbers in a text. A minus sign right in front of a digit belongs to the number.',
    starter: 'class Reader {\n\n  static List<Integer> numbers(String text) {\n    List<Integer> numbers = new ArrayList<>();\n    int at = 0;\n\n    return numbers;\n  }\n}\n',
    solution: 'class Reader {\n\n  static List<Integer> numbers(String text) {\n    List<Integer> numbers = new ArrayList<>();\n    int at = 0;\n    while (at < text.length()) {\n      int start = at;\n      while (at < text.length() && Character.isDigit(text.charAt(at))) {\n        at++;\n      }\n      if (at > start) {\n        int number = Integer.parseInt(text.substring(start, at));\n        boolean minus = start > 0 && text.charAt(start - 1) == \'-\';\n        numbers.add(minus ? -number : number);\n      } else {\n        at++;\n      }\n    }\n    return numbers;\n  }\n}\n',
    given: desk('record Note(String text) {}', '', '@PostMapping("/numbers")', 'List<Integer> numbers(@RequestBody Note note) {', '  return Reader.numbers(note.text());', '}'),
    tests: [asks('Two numbers in a sentence', ['POST /numbers', { send: { text: '12 adults and 3 dogs' }, body: [12, 3] }]), asks('A number at the very end counts', ['POST /numbers', { send: { text: 'Platform 9' }, body: [9] }]), asks('No numbers, no problem', ['POST /numbers', { send: { text: 'All quiet.' }, body: [] }], ['POST /numbers', { send: { text: '' }, body: [] }]), asks('Letters may touch them', ['POST /numbers', { send: { text: 'a1b22c333' }, body: [1, 22, 333] }]), asks('It can be cold', ['POST /numbers', { send: { text: '-4 at night, 11 at noon - nice' }, body: [-4, 11] }])],
    hints: ['Take the example as a pattern. Only the question is another one: `Character.isDigit` in place of `Character.isLetter`.', '`Integer.parseInt(text.substring(start, at))` turns the piece into a number.', 'The sign stands one place before: `start > 0 && text.charAt(start - 1) == \'-\'`. If it does, add `-number`.'],
    used: 'This is how a browser reads HTML, how a database reads your SQL, and how the Java compiler reads the code you type here.',
    takeaway: 'One number that says where you are, and one loop that moves it. That’s all the magic there is in reading a text.',
  },

  'spring-sealed': {
    mode: 'write',
    story: 'The news on the station board come in three kinds: a train is late, it’s cancelled, or it leaves from another platform. Each kind has its own facts, and the board has a sentence for each.',
    learn: [
      '`sealed interface Payment {}` is a type with a fixed set of kinds. Each kind is a record that `implements Payment`, with its own fields.',
      '`switch (payment)` can ask which kind it is: `case Cash cash -> …`. In that line, `cash` is a `Cash` with all its fields.',
      'Because the interface is sealed, Java knows all the kinds. If a new one is added, every switch that forgot it stops compiling.',
    ],
    example: 'sealed interface Payment {}\nrecord Cash(int given) implements Payment {}\nrecord Card(String number) implements Payment {}\nrecord Voucher(String code, int worth) implements Payment {}\n\nclass Till {\n\n  static String say(Payment payment) {\n    return switch (payment) {\n      case Cash cash -> "Thanks for the " + cash.given();\n      case Card card -> "Paid with card " + card.number();\n      case Voucher voucher -> voucher.code() + " was worth " + voucher.worth();\n    };\n  }\n}',
    visual: watch(
      [[1, 2, 3, 4], 'A payment is one of these three, and nothing else.'],
      [8, 'Somebody pays. The method only knows that it’s a payment.', { payment: 'Voucher("SUN", 10)' }],
      [[10, 11], 'Is it cash? No. A card? No.'],
      [12, 'A voucher! Under the name `voucher`, its own facts can be read.', { voucher: 'Voucher("SUN", 10)', answer: '"SUN was worth 10"' }],
    ),
    task: 'Write the three records: `Late` with a train and minutes, `Cancelled` with a train, and `Moved` with a train and a platform. Then let `say` answer `Wren is 5 minutes late`, `Wren is cancelled` or `Wren leaves from platform 3`.',
    starter: 'sealed interface News {}\n\n// Three records that implement News\n\n\nclass Board {\n\n  static String say(News news) {\n    return "";\n  }\n}\n',
    solution: 'sealed interface News {}\nrecord Late(String train, int minutes) implements News {}\nrecord Cancelled(String train) implements News {}\nrecord Moved(String train, int platform) implements News {}\n\nclass Board {\n\n  static String say(News news) {\n    return switch (news) {\n      case Late late -> late.train() + " is " + late.minutes() + " minutes late";\n      case Cancelled cancelled -> cancelled.train() + " is cancelled";\n      case Moved moved -> moved.train() + " leaves from platform " + moved.platform();\n    };\n  }\n}\n',
    given: desk('@GetMapping("/late")', 'String late(@RequestParam String train, @RequestParam int minutes) {', '  return Board.say(new Late(train, minutes));', '}', '', '@GetMapping("/cancelled")', 'String cancelled(@RequestParam String train) {', '  return Board.say(new Cancelled(train));', '}', '', '@GetMapping("/moved")', 'String moved(@RequestParam String train, @RequestParam int platform) {', '  return Board.say(new Moved(train, platform));', '}'),
    tests: [gives('A late train', 'GET /late?train=Wren&minutes=5', 'Wren is 5 minutes late'), gives('A cancelled one', 'GET /cancelled?train=Robin', 'Robin is cancelled'), gives('One that moved', 'GET /moved?train=Heron&platform=3', 'Heron leaves from platform 3')],
    rules: [{ test: /switch\s*\(/, message: 'The answers are right. Now let a `switch` find out which kind it is, so that Java can check that you’ve thought of all of them.' }],
    hints: ['`record Late(String train, int minutes) implements News {}`, and two more like it.', '`return switch (news) { case Late late -> … };`', 'In each line, you can use the facts of that kind: `late.train() + " is " + late.minutes() + " minutes late"`.'],
    used: 'A message in a chat is a text, a picture or a voice note. A step of a payment has worked, failed or needs a code. In modern Java, those are sealed types.',
    takeaway: 'An enum is for a few fixed values. A sealed type is for a few kinds that each bring their own facts.',
  },

  'spring-recursion': {
    mode: 'write',
    story: 'What’s 2 + 3 × 4? A computer doesn’t see a line there. It sees a tree: at the top a plus, on its left a 2, and on its right a whole other sum. A method that can deal with trees has to call itself.',
    learn: [
      'A method may call itself. That’s **recursion**. Each call has its own values, and waits until the inner one is done.',
      'Two parts are always needed. The **simple case** answers at once. The **other case** makes the problem smaller, and asks itself again.',
      'Trees are made for it. A folder holds folders, a comment has answers, and those have answers too.',
      'Don’t try to follow every call in your head. Trust that the method works for the smaller parts, and only think about how to put them together.',
    ],
    example: 'record Folder(String name, int size, List<Folder> inside) {}\n\nclass Disk {\n\n  static int total(Folder folder) {\n    int total = folder.size();\n    for (Folder inner : folder.inside()) {\n      total += total(inner);\n    }\n    return total;\n  }\n}',
    visual: watch(
      [5, 'The folder “trips” has 2 of its own, and two folders inside.', { folder: 'trips', total: 2 }],
      [8, 'For the first one, the method calls itself. That one is empty inside.', { inner: 'rome', 'total(rome)': 5 }],
      [8, 'The answer comes back, and is added.', { total: 7 }],
      [8, 'The same for the second.', { inner: 'oslo', 'total(rome)': undefined, 'total(oslo)': 3, total: 10 }],
      [10, 'Nothing left inside. That’s the answer for the whole tree.', { inner: undefined, 'total(oslo)': undefined, answer: 10 }],
    ),
    task: 'A `Sum` is a tree. Write `value(sum)`: a `Num` is worth its number, a `Plus` is the value of its left side plus the value of its right side, and a `Times` multiplies them.',
    starter: 'sealed interface Sum {}\nrecord Num(int number) implements Sum {}\nrecord Plus(Sum left, Sum right) implements Sum {}\nrecord Times(Sum left, Sum right) implements Sum {}\n\nclass Calculator {\n\n  static int value(Sum sum) {\n    return switch (sum) {\n      case Num num -> num.number();\n      case Plus plus -> 0;\n      case Times times -> 0;\n    };\n  }\n}\n',
    solution: 'sealed interface Sum {}\nrecord Num(int number) implements Sum {}\nrecord Plus(Sum left, Sum right) implements Sum {}\nrecord Times(Sum left, Sum right) implements Sum {}\n\nclass Calculator {\n\n  static int value(Sum sum) {\n    return switch (sum) {\n      case Num num -> num.number();\n      case Plus plus -> value(plus.left()) + value(plus.right());\n      case Times times -> value(times.left()) * value(times.right());\n    };\n  }\n}\n',
    given: desk('@GetMapping("/number")', 'int number() {', '  return Calculator.value(new Num(7));', '}', '', '@GetMapping("/small")', 'int small(@RequestParam int a, @RequestParam int b) {', '  return Calculator.value(new Plus(new Num(a), new Num(b)));', '}', '', '/** a + b * c */', '@GetMapping("/mixed")', 'int mixed(@RequestParam int a, @RequestParam int b, @RequestParam int c) {', '  return Calculator.value(new Plus(new Num(a), new Times(new Num(b), new Num(c))));', '}', '', '/** 1 + 1 + 1 + …, a very crooked tree. */', '@GetMapping("/deep")', 'int deep(@RequestParam int times) {', '  Sum sum = new Num(0);', '  for (int i = 0; i < times; i++) {', '    sum = new Plus(new Num(1), sum);', '  }', '  return Calculator.value(sum);', '}'),
    tests: [gives('2 + 3', 'GET /small?a=2&b=3', 5), gives('2 + 3 × 4', 'GET /mixed?a=2&b=3&c=4', 14), gives('5 + 6 × 0', 'GET /mixed?a=5&b=6&c=0', 5), gives('A tree that’s 50 levels deep', 'GET /deep?times=50', 50)],
    hints: ['The simple case is there already: a `Num` knows its number.', 'The left side of a `Plus` is a `Sum` again, so ask the same method: `value(plus.left())`.', '`case Plus plus -> value(plus.left()) + value(plus.right());`, and the same with `*` for `Times`.'],
    used: 'Folders on your disk, the comments below a video, the parts of a web page and every line of code are trees, and methods like this walk through them.',
    takeaway: 'Answer the smallest case yourself, and let the method do the rest. If you forget the smallest case, it never ends. You’ll see what that looks like in a moment.',
  },

  'spring-fault-overflow': {
    mode: 'incident',
    story: 'The city map shows for every place where it belongs: Harbour, Old Town, City. Last night somebody tidied up the places. Since then, one page shows an error, and only that one.',
    log: `2026-03-12T08:04:51.233Z ERROR 1 --- [nio-8080-exec-6] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] in context with path [] threw exception [Handler dispatch failed: java.lang.StackOverflowError] with root cause
java.lang.StackOverflowError
    at java.base/java.util.HashMap.hash(HashMap.java:338)
    at java.base/java.util.HashMap.getNode(HashMap.java:576)
    at java.base/java.util.HashMap.containsKey(HashMap.java:602)
    at com.example.places.Places.path(Places.java:15)
    at com.example.places.Places.path(Places.java:15)
    at com.example.places.Places.path(Places.java:15)
    at com.example.places.Places.path(Places.java:15)
    at com.example.places.Places.path(Places.java:15)
    at com.example.places.Places.path(Places.java:15)`,
    find: {
      ask: 'The error is a `StackOverflowError`, and the list of calls below it was more than a thousand lines long. Click the line that goes round and round.',
      line: [6, 7, 8, 9, 10, 11],
      leads: 15,
      right: 'Yes. `path` was called by `path`, at the same line, again and again. When a stack trace repeats itself, a method calls itself and never reaches the case where it should stop.',
      wrong: {
        1: 'That’s the wrapping. It says which request failed, and in which thread. The reason stands at its end, and then again on the next line.',
        2: 'That’s the kind of error, and it helps: something called itself too often. But where?',
        '3-5': 'That’s Java’s own map. It did nothing wrong. It was only the call for which there was no room left.',
      },
      otherwise: 'Look at the lines that begin with `at`. Which one stands there again and again?',
    },
    learn: [
      'Java remembers on a **stack** which method called which. It’s big enough for some thousand calls. When it’s full, there’s a `StackOverflowError`.',
      'It nearly always means a recursion that never ends. Either the simple case is missing, or it’s **never reached**.',
      'Here the code was fine for years. The **data** changed: somebody made City a part of Harbour, so the way up goes in a circle.',
      'Data that points to other data can always hold a circle, whatever the screen allows. Code that follows it must remember where it’s been.',
    ],
    errors: [
      { name: 'StackOverflowError', says: 'at Places.path(Places.java:15), a thousand times', means: 'A method calls itself, directly or through others, and doesn’t stop.', fix: 'Look at the repeating line. Which case should end it, and why isn’t it reached?' },
      { name: 'OutOfMemoryError', says: 'Java heap space', means: 'The memory is full. Often a loop that never ends adds to a list.', fix: 'Look for a list or a map that only ever grows. Module 6 is all about that.' },
      { name: 'ClassCastException', says: 'class Late cannot be cast to class Moved', means: 'You claimed that something is of a kind, and it’s of another.', fix: 'Use `switch` with a `case` for each kind, and you’ll never need a cast.' },
      { name: 'IndexOutOfBoundsException', says: 'Index 3 out of bounds for length 3', means: 'You looked behind the end. The last place is the length minus 1.', fix: 'In a loop, check with `<` and not with `<=`.' },
      { name: 'EmptyStackException', says: 'null', means: 'Something was popped off an empty stack.', fix: 'Ask `isEmpty()` first. If it should never be empty there, then something was popped twice.' },
    ],
    task: 'Repair `path`, so that a circle in the data can’t do any harm: when a place comes up for the second time, the path simply ends there. All other paths stay as they are.',
    file: 'Places.java',
    starter: '@RestController\nclass Places {\n  /** Every place, and the one it belongs to. */\n  private final Map<String, String> partOf = new HashMap<>(Map.of(\n      "Castle", "Hill", "Hill", "Land",\n      "Harbour", "Old Town", "Old Town", "City", "City", "Harbour"));\n\n  @GetMapping("/places/{place}/path")\n  List<String> show(@PathVariable String place) {\n    return path(place, new ArrayList<>());\n  }\n\n  private List<String> path(String place, List<String> soFar) {\n    soFar.add(place);\n    return partOf.containsKey(place) ? path(partOf.get(place), soFar) : soFar;\n  }\n}\n',
    solution: '@RestController\nclass Places {\n  /** Every place, and the one it belongs to. */\n  private final Map<String, String> partOf = new HashMap<>(Map.of(\n      "Castle", "Hill", "Hill", "Land",\n      "Harbour", "Old Town", "Old Town", "City", "City", "Harbour"));\n\n  @GetMapping("/places/{place}/path")\n  List<String> show(@PathVariable String place) {\n    return path(place, new ArrayList<>());\n  }\n\n  private List<String> path(String place, List<String> soFar) {\n    if (soFar.contains(place)) {\n      return soFar;\n    }\n    soFar.add(place);\n    return partOf.containsKey(place) ? path(partOf.get(place), soFar) : soFar;\n  }\n}\n',
    alarm: [['GET /places/Harbour/path']],
    home: 'places',
    tests: [gives('The page of the harbour is back', 'GET /places/Harbour/path', ['Harbour', 'Old Town', 'City']), gives('It works from every place in the circle', 'GET /places/City/path', ['City', 'Harbour', 'Old Town']), gives('A path without a circle is as before', 'GET /places/Castle/path', ['Castle', 'Hill', 'Land']), gives('So is one that’s at the top already', 'GET /places/Land/path', ['Land'])],
    hints: ['The method has a list of all the places it’s been to: `soFar`.', 'Before adding a place, ask whether it’s in there: `soFar.contains(place)`.', 'As the first thing in `path`: `if (soFar.contains(place)) { return soFar; }`.'],
    takeaway: 'A recursion needs an end that’s reached for every data there can be, not just for the data you had in mind.',
    after: {
      first: 'One page is broken, the rest is fine, so there’s no need to go back to an old version. Compare with yesterday: the code is the same, so it’s the data. Setting that one place right helps people at once, and the code can be repaired in peace.',
      never: 'Refuse the circle when it’s saved: before City becomes a part of Harbour, check whether Harbour is already a part of City. And write a test with a circle in it, because next time somebody will put it straight into the database.',
    },
  },
}

export default { lessons, build, test }
