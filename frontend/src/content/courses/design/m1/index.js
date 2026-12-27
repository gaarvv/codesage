// Module 1: from a few sentences to classes that each have one job.
import { classes, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, drawn, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

const lessons = {
  'design-words': {
    mode: 'write', file: either('Luggage.java', 'luggage.js'),
    story: 'The left luggage office works with paper slips. Last week somebody used the same slip twice, and walked off with a cello. Now they want a program, and all you get is three sentences. That’s more than most people get.',
    learn: [
      'Read what people ask for, and look at the words. A noun that has something to remember may become a class. A verb may become a method.',
      'Leave out what has nothing to remember. The counter, the colour of the slip and the weather don’t matter to the program.',
      'A method belongs where its data is. Who knows all the books? The library. So `lend` goes there, and not into `Book`.',
      'If something can’t be done, say so: «`throw new IllegalArgumentException("…")`¦`throw new Error(\'…\')`» stops right there, and tells whoever asked.',
    ],
    ...lit(`
// "The library lends books.
//  A book that's out can't be lent again."
record Book(String title, String author) {} ‹1›

class Library { ‹2›
  Map<String, Book> shelf = new HashMap<>(); ‹2›

  void add(Book book) {
    shelf.put(book.title(), book);
  }

  Book lend(String title) { ‹3›
    Book book = shelf.remove(title); ‹3›
    if (book == null) { ‹4›
      throw new IllegalArgumentException(title + " isn't here"); ‹4›
    }
    return book;
  }
}

class Main {
  public static void main(String[] args) {
    Library library = new Library();
    library.add(new Book("Night Train", "E. Vos")); ‹5›
    System.out.println(library.lend("Night Train").author()); ‹5›
  }
}
`, `
// “The library lends books.
//  A book that’s out can’t be lent again.”
class Book { ‹1›
  constructor(title, author) { ‹1›
    this.title = title ‹1›
    this.author = author ‹1›
  }
}

class Library { ‹2›
  shelf = new Map() ‹2›

  add(book) {
    this.shelf.set(book.title, book)
  }

  lend(title) { ‹3›
    const book = this.shelf.get(title) ‹3›
    if (!book) throw new Error(\`\${title} isn’t here\`) ‹4›
    this.shelf.delete(title)
    return book
  }
}

const library = new Library()
library.add(new Book('Night Train', 'E. Vos')) ‹5›
console.log(library.lend('Night Train').author) ‹5›
`, on => classes(
      [on(1), '“Book” is a noun, and it has something to remember: a title and an author.', ['Book']],
      [on(2), '“Library” is one too. It remembers many books. The diamond means “has”.', ['Library']],
      [on(3), '“Lends” is a verb. The library knows all the books, so `lend` goes there.', ['Library']],
      [on(4), '“Can’t be lent again”: a book that’s out isn’t on the shelf, so the next reader hears no.', ['Library']],
      [on(5), 'Outside, nobody needs to know about shelves. They just ask the library.'],
    )),
    task: 'The office says: “You hand in a bag and get a number. With that number you get your bag back, once.” `Bag` is there already. Write `Luggage`: `store(owner, what)` keeps a new `Bag` and gives its number, 1 for the first bag, then 2, and so on. `collect(number)` gives that bag back. For a number that nobody has, or that was used already, throw «an exception¦an error».',
    starter: code(`
record Bag(String owner, String what) {}

class Luggage {
  // What does the office have to remember?

  int store(String owner, String what) {
    return 0;
  }

  Bag collect(int number) {
    return null;
  }
}
`, `
class Bag {
  constructor(owner, what) {
    this.owner = owner
    this.what = what
  }
}

class Luggage {
  // What does the office have to remember?

  store(owner, what) {
    return 0
  }

  collect(number) {
    return null
  }
}

module.exports = { Luggage }
`),
    solution: code(`
record Bag(String owner, String what) {}

class Luggage {
  Map<Integer, Bag> bags = new HashMap<>();
  int last = 0;

  int store(String owner, String what) {
    last++;
    bags.put(last, new Bag(owner, what));
    return last;
  }

  Bag collect(int number) {
    Bag bag = bags.remove(number);
    if (bag == null) {
      throw new IllegalArgumentException("There is no bag with number " + number);
    }
    return bag;
  }
}
`, `
class Bag {
  constructor(owner, what) {
    this.owner = owner
    this.what = what
  }
}

class Luggage {
  bags = new Map()
  last = 0

  store(owner, what) {
    this.last++
    this.bags.set(this.last, new Bag(owner, what))
    return this.last
  }

  collect(number) {
    const bag = this.bags.get(number)
    if (!bag) throw new Error(\`There is no bag with number \${number}\`)
    this.bags.delete(number)
    return bag
  }
}

module.exports = { Luggage }
`),
    tests: [
      check('Every bag gets a number of its own', async ({ make, assert }) => {
        const office = await make('Luggage')
        assert.equal(await office.store('Ann', 'red suitcase'), 1, 'the number of the first bag')
        assert.equal(await office.store('Ben', 'cello'), 2, 'the number of the second bag')
      }),
      check('With your number, you get your own bag', async ({ make, assert }) => {
        const office = await make('Luggage')
        await office.store('Ann', 'red suitcase')
        await office.store('Ben', 'cello')
        assert.equal(await office.collect(2), { owner: 'Ben', what: 'cello' }, 'the bag with number 2')
        assert.equal(await office.collect(1), { owner: 'Ann', what: 'red suitcase' }, 'the bag with number 1')
      }),
      check('A number works only once', async ({ make, refusal }) => {
        const office = await make('Luggage')
        await office.store('Ben', 'cello')
        await office.collect(1)
        await refusal(() => office.collect(1), 'Using number 1 a second time')
      }),
      check('A number that nobody has is refused', async ({ make, refusal }) => {
        const office = await make('Luggage')
        await office.store('Ben', 'cello')
        await refusal(() => office.collect(7), 'Number 7, when there’s only one bag,')
      }),
      check('A number is never given out again', async ({ make, assert }) => {
        const office = await make('Luggage')
        await office.store('Ann', 'red suitcase')
        await office.store('Ben', 'cello')
        await office.collect(1)
        assert.equal(await office.store('Cleo', 'umbrella'), 3, 'the third number, after the first bag was collected')
      }),
    ],
    hints: [
      'The office looks up a bag by its number, so it needs something that keeps things under a number: «`Map<Integer, Bag> bags = new HashMap<>();`¦`bags = new Map()`».',
      'Keep the last number in a field of its own, and count it up. The number of bags won’t do: it goes down when somebody collects one.',
      'In `collect`: «`Bag bag = bags.remove(number);` finds the bag and takes it out at once. If it’s `null`, throw.¦get the bag with `this.bags.get(number)`. If there is none, throw. Otherwise `this.bags.delete(number)`, and return it.»',
    ],
    takeaway: 'Look at the words. A noun with something to remember becomes a class, a verb becomes a method, and a method lives where its data is.',
  },

  'design-private': {
    mode: 'write', file: either('TravelCard.java', 'travel-card.js'),
    story: 'Somebody rode home with minus three euros on their travel card. No method allows that. But forty programs use the card, and one of them wrote into `balance` by itself.',
    learn: [
      'A rule like “never below zero” needs one place that watches over it. If everybody can write into the balance, everybody has to watch.',
      '«Write `private` in front of a field¦Begin the name of a field with `#`, as in `#degrees`», and only code inside the class gets in.',
      'Then offer methods that say what people want to do, such as `pay`. A method can say no. A field can’t.',
      'Watch out for lists. If you give out your own list, others can change it behind your back. Give out a copy: «`List.copyOf(changes)`¦`[...this.#changes]`».',
    ],
    ...lit(`
class Thermostat {
  private int degrees = 18; ‹1›
  private final List<String> changes = new ArrayList<>(); ‹1›

  void turnUp(int by) { ‹2,3›
    if (degrees + by > 24) { ‹2,3›
      throw new IllegalStateException("That's too hot"); ‹3›
    }
    degrees += by; ‹2›
    changes.add("+" + by); ‹2›
  }

  int degrees() { ‹4›
    return degrees; ‹4›
  }

  List<String> changes() { ‹5›
    return List.copyOf(changes); ‹5›
  }
}

class Main {
  public static void main(String[] args) {
    Thermostat hall = new Thermostat(); ‹1›
    hall.turnUp(3); ‹2›
    try {
      hall.turnUp(9); ‹3›
    } catch (IllegalStateException e) {
      System.out.println(e.getMessage()); ‹3›
    }
    System.out.println(hall.degrees() + " " + hall.changes()); ‹4,5›
  }
}
`, `
class Thermostat {
  #degrees = 18 ‹1›
  #changes = [] ‹1›

  turnUp(by) { ‹2,3›
    if (this.#degrees + by > 24) throw new Error('That’s too hot') ‹2,3›
    this.#degrees += by ‹2›
    this.#changes.push(\`+\${by}\`) ‹2›
  }

  degrees() { ‹4›
    return this.#degrees ‹4›
  }

  changes() { ‹5›
    return [...this.#changes] ‹5›
  }
}

const hall = new Thermostat() ‹1›
hall.turnUp(3) ‹2›
try {
  hall.turnUp(9) ‹3›
} catch (err) {
  console.log(err.message) ‹3›
}
console.log(hall.degrees(), hall.changes()) ‹4,5›
`, on => watch(
      [on(1), 'A new thermostat. Both fields are locked, so nobody outside can write into them.', { degrees: '18', changes: '[]' }],
      [on(2), 'Three more degrees? That makes 21. The method allows it, and changes both fields.', { degrees: '21', changes: '["+3"]' }],
      [on(3), 'Nine more would make 30. The method says no, before anything has changed.', { answer: 'That’s too hot' }],
      [on(4), 'Everybody may read the degrees. A number is a copy anyway.', { answer: '21' }],
      [on(5), 'The list goes out as a copy too. What others do with it doesn’t reach the thermostat.', { answer: '["+3"]' }],
    )),
    task: 'Make a `TravelCard` that nobody can cheat. `topUp(cents)` puts money on it. `pay(cents, what)` takes it off, and adds `what` to the trips. `balance()` gives the cents that are left, `trips()` the list of trips. Refuse amounts of zero or less, and paying more than there is. Nobody outside may change the money or the list.',
    starter: code(`
class TravelCard {
  long money = 0;
  List<String> trips = new ArrayList<>();

  void topUp(long cents) {
    money += cents;
  }

  void pay(long cents, String what) {
    money -= cents;
    trips.add(what);
  }

  long balance() {
    return money;
  }

  List<String> trips() {
    return trips;
  }
}
`, `
class TravelCard {
  money = 0
  list = []

  topUp(cents) {
    this.money += cents
  }

  pay(cents, what) {
    this.money -= cents
    this.list.push(what)
  }

  balance() {
    return this.money
  }

  trips() {
    return this.list
  }
}

module.exports = { TravelCard }
`),
    solution: code(`
class TravelCard {
  private long money = 0;
  private final List<String> trips = new ArrayList<>();

  void topUp(long cents) {
    checkAmount(cents);
    money += cents;
  }

  void pay(long cents, String what) {
    checkAmount(cents);
    if (cents > money) {
      throw new IllegalStateException("There are only " + money + " cents on this card");
    }
    money -= cents;
    trips.add(what);
  }

  long balance() {
    return money;
  }

  List<String> trips() {
    return List.copyOf(trips);
  }

  private void checkAmount(long cents) {
    if (cents <= 0) {
      throw new IllegalArgumentException("An amount has to be more than zero");
    }
  }
}
`, `
class TravelCard {
  #money = 0
  #trips = []

  topUp(cents) {
    this.#checkAmount(cents)
    this.#money += cents
  }

  pay(cents, what) {
    this.#checkAmount(cents)
    if (cents > this.#money) throw new Error(\`There are only \${this.#money} cents on this card\`)
    this.#money -= cents
    this.#trips.push(what)
  }

  balance() {
    return this.#money
  }

  trips() {
    return [...this.#trips]
  }

  #checkAmount(cents) {
    if (!(cents > 0)) throw new Error('An amount has to be more than zero')
  }
}

module.exports = { TravelCard }
`),
    tests: [
      check('You can top up, and pay', async ({ make, assert }) => {
        const card = await make('TravelCard')
        await card.topUp(1000)
        await card.pay(350, 'Delft')
        await card.pay(650, 'Utrecht')
        assert.equal(await card.balance(), 0, 'the balance after 350 and 650 of 1000 cents')
        assert.equal(await card.trips(), ['Delft', 'Utrecht'], 'the trips')
      }),
      check('You can’t pay more than there is', async ({ make, assert, refusal }) => {
        const card = await make('TravelCard')
        await card.topUp(200)
        await refusal(() => card.pay(350, 'Delft'), 'Paying 350 cents with 200 on the card')
        assert.equal(await card.balance(), 200, 'the balance after a payment that was refused')
        assert.equal(await card.trips(), [], 'the trips after a payment that was refused')
      }),
      check('Zero and less are refused', async ({ make, assert, refusal }) => {
        const card = await make('TravelCard')
        await card.topUp(500)
        await refusal(() => card.topUp(0), 'Topping up 0 cents')
        await refusal(() => card.topUp(-100), 'Topping up -100 cents')
        await refusal(() => card.pay(-100, 'Delft'), 'Paying -100 cents')
        assert.equal(await card.balance(), 500, 'the balance after three refusals')
      }),
      check('Nobody can write into the card', async ({ make, closed }) => closed(await make('TravelCard'))),
      check('Nobody can change the list of trips', async ({ make, meddle }) => {
        const card = await make('TravelCard')
        await card.topUp(1000)
        await card.pay(350, 'Delft')
        await meddle(card, 'trips')
      }),
    ],
    hints: [
      '«Write `private` in front of both fields.¦Rename both fields to `#money` and `#trips`, and write `this.#money` and `this.#trips` wherever they’re used.»',
      'First say no, then change something. All lines with `throw` go to the top of a method.',
      'Two methods need the same check for zero and less, so give it a small method of its own. And `trips()` returns a copy: «`List.copyOf(trips)`¦`[...this.#trips]`».',
    ],
    takeaway: 'Lock the data, and offer methods that can say no. Then a rule holds everywhere, because one class watches over it.',
  },

  'design-parts': {
    mode: 'write', file: either('Train.java', 'train.js'),
    story: 'Somebody thought: an engine pulls, a train pulls, so a train is a kind of engine. Today the engine broke down. You can swap an engine that a train has. You can’t swap what a train is.',
    learn: [
      '`extends` means “is a”. A solar battery is a battery, so it fits wherever a battery fits. In a drawing, that’s a dashed line with a triangle.',
      'A field means “has a”. A torch has a battery, and you can put in another one. That’s the line with the diamond.',
      'Say both sentences aloud before you type: “a train is an engine”, “a train has an engine”. Usually one of them sounds silly.',
      'With `extends`, you also get everything that the parent can do, wanted or not, and you keep it forever. So if in doubt, take a part.',
    ],
    ...lit(`
class Battery { ‹1›
  private int charge = 1; ‹1›

  boolean use() { ‹1›
    return charge-- > 0; ‹1›
  }
}

class SolarBattery extends Battery { ‹2›
  @Override
  boolean use() { ‹2›
    return true; ‹2›
  }
}

class Torch { ‹3›
  private Battery battery = new Battery(); ‹3›

  void insert(Battery other) { ‹4›
    battery = other; ‹4›
  }

  String shine() {
    return battery.use() ? "light" : "dark";
  }
}

class Main {
  public static void main(String[] args) {
    Torch torch = new Torch();
    System.out.println(torch.shine() + ", " + torch.shine());
    torch.insert(new SolarBattery()); ‹5›
    System.out.println(torch.shine() + ", " + torch.shine()); ‹5›
  }
}
`, `
class Battery { ‹1›
  #charge = 1 ‹1›

  use() { ‹1›
    return this.#charge-- > 0 ‹1›
  }
}

class SolarBattery extends Battery { ‹2›
  use() { ‹2›
    return true ‹2›
  }
}

class Torch { ‹3›
  #battery = new Battery() ‹3›

  insert(other) { ‹4›
    this.#battery = other ‹4›
  }

  shine() {
    return this.#battery.use() ? 'light' : 'dark'
  }
}

const torch = new Torch()
console.log(torch.shine(), torch.shine())
torch.insert(new SolarBattery()) ‹5›
console.log(torch.shine(), torch.shine()) ‹5›
`, on => classes(
      [on(1), 'A battery. This one is empty after a single use.', ['Battery']],
      [on(2), 'A solar battery is a battery, so it fits wherever a battery fits.', ['SolarBattery']],
      [on(3), 'A torch isn’t a battery. It has one.', ['Torch']],
      [on(4), 'And what you have, you can swap for another.', ['Torch']],
      [on(5), 'With the first battery: light, dark. With the solar one: light, light. The torch didn’t change.', ['SolarBattery']],
    )),
    task: 'Take this `Train` apart. `new Train(engine)` starts with one `Engine` and no carriages. `add(carriage)` hangs a `Carriage` on, but refuses it if all carriages together weigh more tons than the engine pulls. `seats()` counts the seats. `swapEngine(engine)` puts another engine in front, and refuses one that’s too weak for the carriages that are there.',
    starter: code(`
class Engine {
  private final int pulls;

  Engine(int pulls) {
    this.pulls = pulls;
  }

  /** How many tons it can pull. */
  int pulls() {
    return pulls;
  }
}

record Carriage(int seats, int tons) {}

class Train extends Engine {
  private int seats = 0;

  Train(int pulls) {
    super(pulls);
  }

  void add(Carriage carriage) {
    seats += carriage.seats();
  }

  int seats() {
    return seats;
  }
}
`, `
class Engine {
  constructor(pulls) {
    this.pulls = pulls // how many tons it can pull
  }
}

class Carriage {
  constructor(seats, tons) {
    this.seats = seats
    this.tons = tons
  }
}

class Train extends Engine {
  #seats = 0

  add(carriage) {
    this.#seats += carriage.seats
  }

  seats() {
    return this.#seats
  }
}

module.exports = { Engine, Carriage, Train }
`),
    solution: code(`
class Engine {
  private final int pulls;

  Engine(int pulls) {
    this.pulls = pulls;
  }

  /** How many tons it can pull. */
  int pulls() {
    return pulls;
  }
}

record Carriage(int seats, int tons) {}

class Train {
  private Engine engine;
  private final List<Carriage> carriages = new ArrayList<>();

  Train(Engine engine) {
    this.engine = engine;
  }

  void add(Carriage carriage) {
    if (tons() + carriage.tons() > engine.pulls()) {
      throw new IllegalStateException("The engine can't pull that much");
    }
    carriages.add(carriage);
  }

  void swapEngine(Engine other) {
    if (tons() > other.pulls()) {
      throw new IllegalArgumentException("That engine is too weak for this train");
    }
    engine = other;
  }

  int seats() {
    return carriages.stream().mapToInt(Carriage::seats).sum();
  }

  private int tons() {
    return carriages.stream().mapToInt(Carriage::tons).sum();
  }
}
`, `
class Engine {
  constructor(pulls) {
    this.pulls = pulls // how many tons it can pull
  }
}

class Carriage {
  constructor(seats, tons) {
    this.seats = seats
    this.tons = tons
  }
}

class Train {
  #engine
  #carriages = []

  constructor(engine) {
    this.#engine = engine
  }

  add(carriage) {
    if (this.#tons() + carriage.tons > this.#engine.pulls) throw new Error('The engine can’t pull that much')
    this.#carriages.push(carriage)
  }

  swapEngine(engine) {
    if (this.#tons() > engine.pulls) throw new Error('That engine is too weak for this train')
    this.#engine = engine
  }

  seats() {
    return this.#carriages.reduce((sum, carriage) => sum + carriage.seats, 0)
  }

  #tons() {
    return this.#carriages.reduce((sum, carriage) => sum + carriage.tons, 0)
  }
}

module.exports = { Engine, Carriage, Train }
`),
    tests: [
      check('A train counts the seats of its carriages', async ({ make, assert }) => {
        const train = await make('Train', await make('Engine', 200))
        assert.equal(await train.seats(), 0, 'the seats of an engine on its own')
        await train.add(await make('Carriage', 60, 40))
        await train.add(await make('Carriage', 80, 45))
        assert.equal(await train.seats(), 140, 'the seats of a train with 60 and 80')
      }),
      check('What’s too heavy stays behind', async ({ make, assert, refusal }) => {
        const train = await make('Train', await make('Engine', 100))
        await train.add(await make('Carriage', 60, 50))
        await train.add(await make('Carriage', 60, 50)) // exactly as much as it can pull
        const third = await make('Carriage', 20, 1)
        await refusal(() => train.add(third), 'One more ton than the engine can pull')
        assert.equal(await train.seats(), 120, 'the seats after a carriage was refused')
      }),
      check('A stronger engine pulls more', async ({ make, assert }) => {
        const train = await make('Train', await make('Engine', 50))
        await train.add(await make('Carriage', 60, 50))
        await train.swapEngine(await make('Engine', 100))
        await train.add(await make('Carriage', 60, 50))
        assert.equal(await train.seats(), 120, 'the seats after the engine was swapped')
      }),
      check('An engine that’s too weak is refused', async ({ make, assert, refusal }) => {
        const train = await make('Train', await make('Engine', 100))
        await train.add(await make('Carriage', 60, 50))
        const weak = await make('Engine', 49)
        await refusal(() => train.swapEngine(weak), 'An engine that pulls 49 tons, in front of 50,')
        await train.add(await make('Carriage', 60, 50)) // the old engine is still there
        assert.equal(await train.seats(), 120, 'the seats, with the old engine still in front')
      }),
      drawn('A train has an engine, and isn’t one', ({ links }) => links.some(l => l.from === 'Train' && l.to === 'Engine' && l.type === 'has') && !links.some(l => l.from === 'Train' && l.type === 'is'), 'Take `extends Engine` away, and keep the engine in a field instead.'),
    ],
    hints: [
      'A train has two things: an engine and a list of carriages. «`private Engine engine;` and `private final List<Carriage> carriages = new ArrayList<>();`¦`#engine`, which the constructor fills, and `#carriages = []`.»',
      'The engine doesn’t have to be asked for its tons before you know yours. Write a small «`private int tons()`¦`#tons()`» that adds up the carriages.',
      'In `add`: if «`tons() + carriage.tons() > engine.pulls()`¦`this.#tons() + carriage.tons > this.#engine.pulls`», throw. In `swapEngine` it’s the same question, without a new carriage.',
    ],
    takeaway: 'Say it aloud: is a, or has a? What you have can be swapped. What you are can’t. If in doubt, take a part.',
  },

  'design-one-job': {
    mode: 'write', file: either('TicketMachine.java', 'ticket-machine.js'),
    story: 'The ticket machine knows the prices, sells the tickets and writes the receipts, all in one class. Marketing only wanted a friendlier receipt. Now a ticket to Delft costs nothing.',
    learn: [
      'Ask of every class: who could want it changed? If the answer is two different people, the class has two jobs.',
      'The timetable office changes times, the announcer changes words. In classes of their own, neither can break the work of the other.',
      'Hand the parts in through the constructor. Then the class doesn’t choose them itself, and you can give it others, for example in a test.',
      'This is the S in SOLID, five rules that interviewers like to ask about: single responsibility. One class, one reason to change.',
    ],
    ...lit(`
class Timetable { ‹1›
  int minutesTo(String place) { ‹1›
    return place.equals("Delft") ? 12 : 55; ‹1›
  }
}

class Voice { ‹2›
  String say(String place, int minutes) { ‹2›
    return "To " + place + " in " + minutes + " minutes."; ‹2›
  }
}

class Speaker { ‹3›
  private final Timetable timetable; ‹3›
  private final Voice voice; ‹3›

  Speaker(Timetable timetable, Voice voice) { ‹3›
    this.timetable = timetable; ‹3›
    this.voice = voice; ‹3›
  }

  String announce(String place) { ‹4›
    return voice.say(place, timetable.minutesTo(place)); ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    Speaker speaker = new Speaker(new Timetable(), new Voice()); ‹5›
    System.out.println(speaker.announce("Delft")); ‹5›
  }
}
`, `
class Timetable { ‹1›
  minutesTo(place) { ‹1›
    return place === 'Delft' ? 12 : 55 ‹1›
  }
}

class Voice { ‹2›
  say(place, minutes) { ‹2›
    return \`To \${place} in \${minutes} minutes.\` ‹2›
  }
}

class Speaker { ‹3›
  #timetable ‹3›
  #voice ‹3›

  constructor(timetable, voice) { ‹3›
    this.#timetable = timetable ‹3›
    this.#voice = voice ‹3›
  }

  announce(place) { ‹4›
    return this.#voice.say(place, this.#timetable.minutesTo(place)) ‹4›
  }
}

const speaker = new Speaker(new Timetable(), new Voice()) ‹5›
console.log(speaker.announce('Delft')) ‹5›
`, on => classes(
      [on(1), 'The timetable office changes the times. So the times get a class of their own.', ['Timetable']],
      [on(2), 'Somebody else looks after the words, and they change on other days.', ['Voice']],
      [on(3), 'The speaker has one of each. They’re handed in, so it doesn’t choose them itself.', ['Speaker']],
      [on(4), 'What’s left is its own job: ask the one, and pass the answer to the other.', ['Speaker']],
      [on(5), 'Announcements in Dutch? Hand in another voice. Nothing else has to change.', ['Voice']],
    )),
    task: 'Split this machine into three classes. `PriceList` has «`int priceOf(String to)`¦`priceOf(to)`», and refuses places it doesn’t know. `Receipt` has «`String textFor(String to, int count, int cents)`¦`textFor(to, count, cents)`», which writes the receipt. `new TicketMachine(prices, receipt)` keeps `sell(to, count)` and asks the other two. What comes out stays the same, letter by letter.',
    starter: code(`
class TicketMachine {
  private final Map<String, Integer> prices = Map.of("Delft", 350, "Leiden", 620, "Utrecht", 980);

  String sell(String to, int count) {
    if (count < 1) {
      throw new IllegalArgumentException("Take at least one ticket");
    }
    if (!prices.containsKey(to)) {
      throw new IllegalArgumentException("No trains go to " + to);
    }
    int cents = prices.get(to) * count;
    return count + " x " + to + ": " + cents + " cents. Have a good journey!";
  }
}
`, `
class TicketMachine {
  #prices = { Delft: 350, Leiden: 620, Utrecht: 980 }

  sell(to, count) {
    if (count < 1) throw new Error('Take at least one ticket')
    if (!(to in this.#prices)) throw new Error(\`No trains go to \${to}\`)
    const cents = this.#prices[to] * count
    return \`\${count} x \${to}: \${cents} cents. Have a good journey!\`
  }
}

module.exports = { TicketMachine }
`),
    solution: code(`
class PriceList {
  private final Map<String, Integer> prices = Map.of("Delft", 350, "Leiden", 620, "Utrecht", 980);

  int priceOf(String to) {
    if (!prices.containsKey(to)) {
      throw new IllegalArgumentException("No trains go to " + to);
    }
    return prices.get(to);
  }
}

class Receipt {
  String textFor(String to, int count, int cents) {
    return count + " x " + to + ": " + cents + " cents. Have a good journey!";
  }
}

class TicketMachine {
  private final PriceList prices;
  private final Receipt receipt;

  TicketMachine(PriceList prices, Receipt receipt) {
    this.prices = prices;
    this.receipt = receipt;
  }

  String sell(String to, int count) {
    if (count < 1) {
      throw new IllegalArgumentException("Take at least one ticket");
    }
    return receipt.textFor(to, count, prices.priceOf(to) * count);
  }
}
`, `
class PriceList {
  #prices = { Delft: 350, Leiden: 620, Utrecht: 980 }

  priceOf(to) {
    if (!(to in this.#prices)) throw new Error(\`No trains go to \${to}\`)
    return this.#prices[to]
  }
}

class Receipt {
  textFor(to, count, cents) {
    return \`\${count} x \${to}: \${cents} cents. Have a good journey!\`
  }
}

class TicketMachine {
  #prices
  #receipt

  constructor(prices, receipt) {
    this.#prices = prices
    this.#receipt = receipt
  }

  sell(to, count) {
    if (count < 1) throw new Error('Take at least one ticket')
    return this.#receipt.textFor(to, count, this.#prices.priceOf(to) * count)
  }
}

module.exports = { PriceList, Receipt, TicketMachine }
`),
    tests: [
      check('`PriceList` knows the prices', async ({ make, assert, refusal }) => {
        const prices = await make('PriceList')
        assert.equal(await prices.priceOf('Delft'), 350, 'the price for Delft')
        assert.equal(await prices.priceOf('Utrecht'), 980, 'the price for Utrecht')
        await refusal(() => prices.priceOf('Atlantis'), 'The price for Atlantis')
      }),
      check('`Receipt` writes the text', async ({ make, assert }) => assert.equal(await (await make('Receipt')).textFor('Leiden', 3, 1860), '3 x Leiden: 1860 cents. Have a good journey!', 'the receipt')),
      check('The machine sells what it sold before', async ({ make, assert, refusal }) => {
        const machine = await make('TicketMachine', await make('PriceList'), await make('Receipt'))
        assert.equal(await machine.sell('Delft', 2), '2 x Delft: 700 cents. Have a good journey!', 'the receipt for two tickets to Delft')
        await refusal(() => machine.sell('Delft', 0), 'Buying zero tickets')
        await refusal(() => machine.sell('Atlantis', 1), 'A ticket to Atlantis')
      }),
      check('It uses the price list and the receipt it was given', async ({ make, assert }) => {
        const machine = await make('TicketMachine', await make('NightPrices'), await make('ShortReceipt'))
        assert.equal(await machine.sell('Delft', 3), 'Delft, 300', 'the receipt, with our own price list (100 cents for every place) and our own short receipt')
      }, {
        with: [file('NightPrices.java night-prices.js', `
class NightPrices extends PriceList {
  @Override
  int priceOf(String to) {
    return 100;
  }
}
`, `
class NightPrices {
  priceOf(to) {
    return 100
  }
}

module.exports = { NightPrices }
`), file('ShortReceipt.java short-receipt.js', `
class ShortReceipt extends Receipt {
  @Override
  String textFor(String to, int count, int cents) {
    return to + ", " + cents;
  }
}
`, `
class ShortReceipt {
  textFor(to, count, cents) {
    return \`\${to}, \${cents}\`
  }
}

module.exports = { ShortReceipt }
`)],
      }),
      { name: 'The machine itself knows no prices and no receipts', look: all => { const machine = bodyOf(all, 'TicketMachine'); return machine !== '' && !/350|620|980|journey/.test(machine) }, tip: 'Move the prices into `PriceList`, and the text into `Receipt`.' },
    ],
    hints: [
      'Move, don’t rewrite. The «map¦object» with the prices and the check for unknown places go into `PriceList`. The line that builds the text goes into `Receipt`.',
      'The machine keeps two fields, and its constructor fills them: «`TicketMachine(PriceList prices, Receipt receipt)`¦`constructor(prices, receipt)`».',
      'What’s left of `sell` is the check for at least one ticket, and one line: «`return receipt.textFor(to, count, prices.priceOf(to) * count);`¦`return this.#receipt.textFor(to, count, this.#prices.priceOf(to) * count)`».',
    ],
    takeaway: 'One class, one reason to change. Hand its helpers in from outside, and each of them can change without the others.',
  },

  'design-values': {
    mode: 'write', file: either('Money.java', 'money.js'),
    story: 'Two passengers bought a ticket, and both tickets hold the same price object. The office added a booking fee of ten cents to the first one. Now the second passenger wants to know what they’re paying for.',
    learn: [
      'A number is safe to share: 5 stays 5. An object that can change isn’t. Everybody who holds it sees the change, wanted or not.',
      'So let small things like money, dates and addresses never change. `plus` gives back a new object, and leaves the old one alone.',
      '«A `record` is made for this: its parts can’t be changed, and two with the same parts are equal.¦`Object.freeze(this)` at the end of the constructor locks an object. Write your own `equals`, because `===` only asks if it’s the very same object.»',
      'Count money in whole cents. For a computer, 0.1 + 0.2 isn’t 0.3, and after a thousand tickets somebody notices.',
    ],
    ...lit(`
record Time(int hour, int minute) { ‹1›
  Time { ‹1›
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) { ‹1›
      throw new IllegalArgumentException("There's no such time"); ‹1›
    }
  }

  Time later(int minutes) { ‹2›
    int all = hour * 60 + minute + minutes; ‹2›
    return new Time(all / 60 % 24, all % 60); ‹2,3›
  }

  @Override
  public String toString() { ‹4›
    return String.format("%02d:%02d", hour, minute); ‹4›
  }
}

class Main {
  public static void main(String[] args) {
    Time first = new Time(9, 55); ‹1›
    Time second = first.later(10); ‹2,3›
    System.out.println(first + " and " + second); ‹4›
    System.out.println(second.equals(new Time(10, 5))); ‹5›
  }
}
`, `
class Time {
  constructor(hour, minute) { ‹1›
    if (!(hour >= 0 && hour < 24 && minute >= 0 && minute < 60)) throw new Error('There’s no such time') ‹1›
    this.hour = hour ‹1›
    this.minute = minute ‹1›
    Object.freeze(this) ‹1›
  }

  later(minutes) { ‹2›
    const all = this.hour * 60 + this.minute + minutes ‹2›
    return new Time(Math.floor(all / 60) % 24, all % 60) ‹2,3›
  }

  equals(other) { ‹5›
    return other instanceof Time && other.hour === this.hour && other.minute === this.minute ‹5›
  }

  toString() { ‹4›
    const two = n => String(n).padStart(2, '0') ‹4›
    return \`\${two(this.hour)}:\${two(this.minute)}\` ‹4›
  }
}

const first = new Time(9, 55) ‹1›
const second = first.later(10) ‹2,3›
console.log(\`\${first} and \${second}\`) ‹4›
console.log(second.equals(new Time(10, 5))) ‹5›
`, on => watch(
      [on(1), 'A time that doesn’t exist is refused. One that does can’t be changed any more.', { first: '9, 55' }],
      [on(2), 'Ten minutes later: 9 × 60 + 55 + 10 makes 605 minutes.', { all: '605' }],
      [on(3), 'That becomes a new time. The first one is still 9:55.', { all: undefined, second: '10, 5' }],
      [on(4), '`toString` says how it looks, in one place, for everybody.', { answer: '09:55 and 10:05' }],
      [on(5), 'Another object with the same hour and minute is equal. That’s what makes it a value.', { answer: 'true' }],
    )),
    task: 'Turn `Money` into a value that never changes. `new Money(cents)` holds whole cents, and refuses less than zero. `plus(other)` and `times(count)` give back new `Money`. `equals(other)` is true for the same amount, and `toString()` writes `€4.50` for 450 cents.',
    starter: code(`
class Money {
  long cents;

  Money(long cents) {
    this.cents = cents;
  }

  Money plus(Money other) {
    cents += other.cents;
    return this;
  }

  Money times(int count) {
    cents *= count;
    return this;
  }
}
`, `
class Money {
  constructor(cents) {
    this.cents = cents
  }

  plus(other) {
    this.cents += other.cents
    return this
  }

  times(count) {
    this.cents *= count
    return this
  }
}

module.exports = { Money }
`),
    solution: code(`
record Money(long cents) {
  Money {
    if (cents < 0) {
      throw new IllegalArgumentException("Money can't be less than zero");
    }
  }

  Money plus(Money other) {
    return new Money(cents + other.cents);
  }

  Money times(int count) {
    return new Money(cents * count);
  }

  @Override
  public String toString() {
    return String.format("€%d.%02d", cents / 100, cents % 100);
  }
}
`, `
class Money {
  constructor(cents) {
    if (!Number.isInteger(cents) || cents < 0) throw new Error('Money is a whole number of cents, zero or more')
    this.cents = cents
    Object.freeze(this)
  }

  plus(other) {
    return new Money(this.cents + other.cents)
  }

  times(count) {
    return new Money(this.cents * count)
  }

  equals(other) {
    return other instanceof Money && other.cents === this.cents
  }

  toString() {
    return \`€\${(this.cents / 100).toFixed(2)}\`
  }
}

module.exports = { Money }
`),
    tests: [
      check('Adding gives new money, and the old stays as it was', async ({ make, read, assert }) => {
        const price = await make('Money', 450)
        const fee = await make('Money', 10)
        const sum = await price.plus(fee)
        assert.equal(await read(sum, 'cents'), 460, 'the cents of 450 plus 10')
        assert.equal(await read(price, 'cents'), 450, 'the cents of the first price afterwards')
        assert.equal(await read(fee, 'cents'), 10, 'the cents of the fee afterwards')
      }),
      check('So does multiplying', async ({ make, read, assert }) => {
        const price = await make('Money', 350)
        assert.equal(await read(await price.times(3), 'cents'), 1050, 'the cents of 3 times 350')
        assert.equal(await read(price, 'cents'), 350, 'the cents of the price afterwards')
      }),
      check('The same amount is equal', async ({ make, assert }) => {
        const [a, b, c] = [await make('Money', 450), await make('Money', 450), await make('Money', 451)]
        assert.equal(await a.equals(b), true, '450 cents equal to 450 cents')
        assert.equal(await a.equals(c), false, '450 cents equal to 451 cents')
        assert.equal(await a.equals(null), false, '450 cents equal to nothing at all')
      }),
      check('It reads like a price', async ({ make, assert }) => {
        for (const [cents, text] of [[450, '€4.50'], [5, '€0.05'], [0, '€0.00'], [123456, '€1234.56']]) assert.equal(await (await make('Money', cents)).toString(), text, `${cents} cents as a text`)
      }),
      check('Less than zero is refused', async ({ make, refusal }) => { await refusal(() => make('Money', -1), 'Minus one cent') }),
      either(undefined, check('Half a cent is refused', async ({ make, refusal }) => { await refusal(() => make('Money', 4.5), 'Four and a half cents') })),
      check('Nobody can change the amount', async ({ make, closed }) => closed(await make('Money', 450))),
    ],
    hints: [
      '«Make it a record: `record Money(long cents) { … }`. The fields and `equals` come for free. A check goes into `Money { if (cents < 0) … }`.¦Check the cents at the top of the constructor, with `Number.isInteger(cents)`, and end it with `Object.freeze(this)`.»',
      '`plus` and `times` change nothing. They only return: «`return new Money(cents + other.cents);`¦`return new Money(this.cents + other.cents)`».',
      'For the text: «`String.format("€%d.%02d", cents / 100, cents % 100)`, where `%02d` means two digits, with a zero in front if needed.¦`(this.cents / 100).toFixed(2)` gives two digits after the point. And `equals` first asks if `other instanceof Money`.»',
    ],
    takeaway: 'Small things such as money and dates are safest as values: they never change, and two with the same content are equal.',
  },
}

export default { lessons, build, test }
