// The test of module 1.
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { check, code } from '../parts.js'

export default {
  questions: [
    ask('“A traveller puts snacks into a basket and pays at the till.” Which word most likely becomes a class?',
      ['Basket, because it has to remember what’s in it', 'Puts, because it’s the first thing that happens', 'Traveller, because people always come first', 'None, because one function can do all of it'],
      'A class is worth it when there’s something to remember. The basket remembers snacks. A traveller only matters once the program has to know something about them.'),
    ask('A travel pass runs out on some day. Where does `isExpired(today)` belong?',
      ['Into `TravelPass`, which knows that day', 'Into a class called `Helpers`', 'Into the page that shows the pass', 'Into every class that needs to know'],
      'A method lives where its data is. Anywhere else, the pass would have to give its data away first, and soon three places decide the same thing.'),
    ask('The field is locked. What’s still wrong here?',
      ['Callers get the original list, and can change it', 'A list of names should be a text', 'The method must be locked as well', 'Nothing at all, since the field is locked'],
      'The lock is on the field, not on the list. Whoever gets the original can add and delete. Give out a copy.',
      code(`
class Party {
  private final List<String> guests = new ArrayList<>();

  List<String> guests() {
    return guests;
  }
}
`, `
class Party {
  #guests = []

  guests() {
    return this.#guests
  }
}
`)),
    ask('In a drawing of classes, a line begins with a filled diamond. What does it say?',
      ['This class has the other one as a part', 'This class is a kind of the other one', 'The two classes have to be in one file', 'This class was written before the other'],
      'The diamond sits at the owner: a train ◆— carriage. “Is a kind of” is the dashed line with a triangle.'),
    ask('Somebody writes `class WaitingLine extends «ArrayList<String>¦Array»`. What’s the trouble?',
      ['Everybody can also insert at the front, or in the middle', 'A line of people can’t be kept in a list', 'The class can only be used once', 'Lists are too slow for lines of people'],
      'With `extends` you get everything the parent can do, wanted or not. A line that has a list only offers what a line should: join, and next, please.'),
    ask('Which sentence speaks for `extends`?',
      ['A night train is a train, and fits wherever a train fits', 'A train has a driver, and sometimes two', 'A train and an engine can both pull', 'A train needs a platform to stop at'],
      '“Is a, and fits wherever the other fits” is the whole test. Two things that can do the same aren’t a kind of each other.'),
    ask('`Report` loads sales from the database, adds them up, and prints them nicely. How many reasons to change does it have?',
      ['Three: where the data is, how it’s added up, and how it looks', 'One, because it’s all about the same report', 'None, as long as the numbers are right', 'Two: the database, and everything else'],
      'Three different people could ask for a change: the database team, the bookkeeper and the designer. That makes three jobs.'),
    ask('A method has to refuse a payment. When should it throw?',
      ['Before it has changed anything', 'Right after the money was taken off', 'At the very end, when all is done', 'Never. It should quietly do nothing'],
      'If it throws halfway, the object is left in a state that nobody planned: the money gone, but no trip. So all checks come first.'),
    ask('What makes an object a value?',
      ['It never changes, and two with the same content are equal', 'It’s small, and has only one field', 'It’s saved in a database', 'It has a method for reading each field'],
      'Like the number 5. That’s why it’s safe to share, and why you compare the content and not the object.'),
    ask('A passenger moves house. `Address` is a value that never changes. What do you do?',
      ['Create a new address, and give that to the passenger', 'Change the street inside the old address', 'Create a new passenger with the same name', 'Make `Address` changeable again'],
      'The passenger changes, the address doesn’t. If somebody else in the family shared the old address, they still live there.'),
    ask('Why is money counted in whole cents?',
      ['Because decimals like 0.1 can’t be stored exactly', 'Because whole numbers take up less memory', 'Because nobody pays with cents any more', 'Because databases can’t store decimals'],
      'For a computer, 0.1 + 0.2 is 0.30000000000000004. One ticket doesn’t show it. A year of tickets does.'),
    ask('`TicketMachine` gets its `PriceList` through the constructor. What do you gain?',
      ['You can hand in another list, for example in a test', 'The machine sells tickets faster', 'The prices can never be wrong', 'The machine needs no check for unknown places'],
      'Whoever creates the machine decides which prices it uses. The machine itself doesn’t have to change for that.'),
    ask('“Never more than twelve cars.” Where should that be checked?',
      ['In `CarPark`, where every car has to pass', 'On the page, next to the button', 'In `Ticket`, before it’s printed', 'In the page and in the barrier, to be safe'],
      'A page can be avoided, and tomorrow there’s an app as well. The class that knows the cars is the one place that nobody gets around.'),
    ask('`Station` has 3,000 lines and 90 methods. What’s a good first step?',
      ['Find methods that use the same few fields, and move them out together', 'Cut the file into two halves of 1,500 lines each', 'Throw it away and write it again', 'Put every method into a class of its own'],
      'Fields and the methods that use them belong together. Such a group is a class that hasn’t been found yet.'),
  ],
  tasks: [
    {
      name: 'The waiting room', file: either('WaitingRoom.java', 'waiting-room.js'),
      task: 'Write `WaitingRoom`. `enter(name)` puts somebody at the end, and refuses a name that’s waiting already. `next()` takes out whoever came first and gives their name, or refuses if nobody is there. `waiting()` lists the names, first come first. Nobody outside may change that list.',
      starter: code(`
class WaitingRoom {
}
`, `
class WaitingRoom {
}

module.exports = { WaitingRoom }
`),
      solution: code(`
class WaitingRoom {
  private final List<String> names = new ArrayList<>();

  void enter(String name) {
    if (names.contains(name)) {
      throw new IllegalArgumentException(name + " is waiting already");
    }
    names.add(name);
  }

  String next() {
    if (names.isEmpty()) {
      throw new IllegalStateException("Nobody is waiting");
    }
    return names.remove(0);
  }

  List<String> waiting() {
    return List.copyOf(names);
  }
}
`, `
class WaitingRoom {
  #names = []

  enter(name) {
    if (this.#names.includes(name)) throw new Error(\`\${name} is waiting already\`)
    this.#names.push(name)
  }

  next() {
    if (this.#names.length === 0) throw new Error('Nobody is waiting')
    return this.#names.shift()
  }

  waiting() {
    return [...this.#names]
  }
}

module.exports = { WaitingRoom }
`),
      tests: [
        check('First come, first served', async ({ make, assert }) => {
          const room = await make('WaitingRoom')
          for (const name of ['Cleo', 'Ann', 'Ben']) await room.enter(name)
          assert.equal(await room.next(), 'Cleo', 'who comes first')
          assert.equal(await room.waiting(), ['Ann', 'Ben'], 'who is still waiting')
        }),
        check('Nobody waits twice', async ({ make, assert, refusal }) => {
          const room = await make('WaitingRoom')
          await room.enter('Ann')
          await refusal(() => room.enter('Ann'), 'Ann, who is waiting already,')
          await room.next()
          await room.enter('Ann')
          assert.equal(await room.waiting(), ['Ann'], 'who is waiting, after Ann came back')
        }),
        check('An empty room has no next', async ({ make, refusal }) => { const room = await make('WaitingRoom'); await refusal(() => room.next(), 'Asking an empty room for the next one') }),
        check('Nobody can change the list', async ({ make, meddle, closed }) => { const room = await make('WaitingRoom'); await room.enter('Ann'); await closed(room); await meddle(room, 'waiting') }),
      ],
    },
    {
      name: 'Three wrong codes', file: either('Locker.java', 'locker.js'),
      task: '`Lock` is finished. Write `Locker`, which has one: `new Locker(lock)`. `open(code)` says if the code fits: `true` or `false`. After three wrong codes in a row the locker is blocked, and refuses every code, even the right one. A right code before that starts the count again.',
      starter: code(`
class Lock {
  private final String code;

  Lock(String code) {
    this.code = code;
  }

  boolean fits(String other) {
    return code.equals(other);
  }
}

class Locker {
}
`, `
class Lock {
  #code

  constructor(code) {
    this.#code = code
  }

  fits(other) {
    return this.#code === other
  }
}

class Locker {
}

module.exports = { Lock, Locker }
`),
      solution: code(`
class Lock {
  private final String code;

  Lock(String code) {
    this.code = code;
  }

  boolean fits(String other) {
    return code.equals(other);
  }
}

class Locker {
  private final Lock lock;
  private int wrong = 0;

  Locker(Lock lock) {
    this.lock = lock;
  }

  boolean open(String code) {
    if (wrong == 3) {
      throw new IllegalStateException("This locker is blocked");
    }
    boolean fits = lock.fits(code);
    wrong = fits ? 0 : wrong + 1;
    return fits;
  }
}
`, `
class Lock {
  #code

  constructor(code) {
    this.#code = code
  }

  fits(other) {
    return this.#code === other
  }
}

class Locker {
  #lock
  #wrong = 0

  constructor(lock) {
    this.#lock = lock
  }

  open(code) {
    if (this.#wrong === 3) throw new Error('This locker is blocked')
    const fits = this.#lock.fits(code)
    this.#wrong = fits ? 0 : this.#wrong + 1
    return fits
  }
}

module.exports = { Lock, Locker }
`),
      tests: [
        check('It opens with the right code only', async ({ make, assert }) => {
          const locker = await make('Locker', await make('Lock', '4711'))
          assert.equal(await locker.open('0000'), false, 'open("0000")')
          assert.equal(await locker.open('4711'), true, 'open("4711")')
        }),
        check('Three wrong codes block it', async ({ make, refusal }) => {
          const locker = await make('Locker', await make('Lock', '4711'))
          for (const wrong of ['1', '2', '3']) await locker.open(wrong)
          await refusal(() => locker.open('4711'), 'The right code, after three wrong ones,')
        }),
        check('A right code starts the count again', async ({ make, assert }) => {
          const locker = await make('Locker', await make('Lock', '4711'))
          for (const code of ['1', '2', '4711', '3', '4']) await locker.open(code)
          assert.equal(await locker.open('4711'), true, 'the right code, after two wrong ones')
        }),
        check('Nobody can reset the count from outside', async ({ make, closed }) => closed(await make('Locker', await make('Lock', '4711')))),
      ],
    },
    {
      name: 'Two jobs in one class', file: either('Timesheet.java', 'timesheet.js'),
      task: '`Timesheet` counts hours and writes the payslip. Split it. `new Timesheet()` only counts: `add(hours)` and `total()`. The payslip gets a class of its own: `new Payslip(timesheet, centsPerHour)`, whose `text()` writes the same as before, with the hours of that moment.',
      starter: code(`
class Timesheet {
  private final int centsPerHour;
  private int hours = 0;

  Timesheet(int centsPerHour) {
    this.centsPerHour = centsPerHour;
  }

  void add(int more) {
    hours += more;
  }

  String payslip() {
    return hours + " hours: " + hours * centsPerHour + " cents";
  }
}
`, `
class Timesheet {
  #centsPerHour
  #hours = 0

  constructor(centsPerHour) {
    this.#centsPerHour = centsPerHour
  }

  add(more) {
    this.#hours += more
  }

  payslip() {
    return \`\${this.#hours} hours: \${this.#hours * this.#centsPerHour} cents\`
  }
}

module.exports = { Timesheet }
`),
      solution: code(`
class Timesheet {
  private int hours = 0;

  void add(int more) {
    hours += more;
  }

  int total() {
    return hours;
  }
}

class Payslip {
  private final Timesheet timesheet;
  private final int centsPerHour;

  Payslip(Timesheet timesheet, int centsPerHour) {
    this.timesheet = timesheet;
    this.centsPerHour = centsPerHour;
  }

  String text() {
    return timesheet.total() + " hours: " + timesheet.total() * centsPerHour + " cents";
  }
}
`, `
class Timesheet {
  #hours = 0

  add(more) {
    this.#hours += more
  }

  total() {
    return this.#hours
  }
}

class Payslip {
  #timesheet
  #centsPerHour

  constructor(timesheet, centsPerHour) {
    this.#timesheet = timesheet
    this.#centsPerHour = centsPerHour
  }

  text() {
    const hours = this.#timesheet.total()
    return \`\${hours} hours: \${hours * this.#centsPerHour} cents\`
  }
}

module.exports = { Timesheet, Payslip }
`),
      tests: [
        check('The timesheet counts', async ({ make, assert }) => {
          const sheet = await make('Timesheet')
          assert.equal(await sheet.total(), 0, 'the total at the start')
          await sheet.add(8)
          await sheet.add(6)
          assert.equal(await sheet.total(), 14, 'the total of 8 and 6')
        }),
        check('The payslip says what it said before', async ({ make, assert }) => {
          const sheet = await make('Timesheet')
          await sheet.add(38)
          assert.equal(await (await make('Payslip', sheet, 1500)).text(), '38 hours: 57000 cents', 'the payslip')
        }),
        check('It always shows the latest hours', async ({ make, assert }) => {
          const sheet = await make('Timesheet')
          const slip = await make('Payslip', sheet, 1000)
          await sheet.add(3)
          assert.equal(await slip.text(), '3 hours: 3000 cents', 'the payslip, with hours that were added after it was made')
        }),
      ],
    },
    {
      name: 'How far is it?', file: either('Distance.java', 'distance.js'),
      task: 'Write `Distance`, a value that never changes. `new Distance(metres)` refuses less than zero. `plus(other)` gives a new `Distance`. `isLongerThan(other)` answers `true` or `false`. `equals(other)` is true for the same number of metres. `toString()` writes `850 m`, or `12 km 300 m` from 1,000 metres on.',
      starter: code(`
class Distance {
}
`, `
class Distance {
}

module.exports = { Distance }
`),
      solution: code(`
record Distance(int metres) {
  Distance {
    if (metres < 0) {
      throw new IllegalArgumentException("A distance can't be less than zero");
    }
  }

  Distance plus(Distance other) {
    return new Distance(metres + other.metres);
  }

  boolean isLongerThan(Distance other) {
    return metres > other.metres;
  }

  @Override
  public String toString() {
    return metres < 1000 ? metres + " m" : metres / 1000 + " km " + metres % 1000 + " m";
  }
}
`, `
class Distance {
  constructor(metres) {
    if (!(metres >= 0)) throw new Error('A distance can’t be less than zero')
    this.metres = metres
    Object.freeze(this)
  }

  plus(other) {
    return new Distance(this.metres + other.metres)
  }

  isLongerThan(other) {
    return this.metres > other.metres
  }

  equals(other) {
    return other instanceof Distance && other.metres === this.metres
  }

  toString() {
    if (this.metres < 1000) return \`\${this.metres} m\`
    return \`\${Math.floor(this.metres / 1000)} km \${this.metres % 1000} m\`
  }
}

module.exports = { Distance }
`),
      tests: [
        check('Adding gives a new distance', async ({ make, assert }) => {
          const a = await make('Distance', 850), b = await make('Distance', 400)
          assert.equal(await (await a.plus(b)).toString(), '1 km 250 m', '850 m plus 400 m')
          assert.equal(await a.toString(), '850 m', 'the first distance afterwards')
        }),
        check('It reads well', async ({ make, assert }) => {
          for (const [metres, text] of [[0, '0 m'], [999, '999 m'], [1000, '1 km 0 m'], [12300, '12 km 300 m']]) assert.equal(await (await make('Distance', metres)).toString(), text, `${metres} metres as a text`)
        }),
        check('Distances can be compared', async ({ make, assert }) => {
          const [near, far, same] = [await make('Distance', 500), await make('Distance', 501), await make('Distance', 500)]
          assert.equal(await far.isLongerThan(near), true, '501 longer than 500')
          assert.equal(await near.isLongerThan(same), false, '500 longer than 500')
          assert.equal(await near.equals(same), true, '500 equal to 500')
          assert.equal(await near.equals(far), false, '500 equal to 501')
        }),
        check('Less than zero is refused', async ({ make, refusal }) => { await refusal(() => make('Distance', -1), 'Minus one metre') }),
        check('Nobody can change it', async ({ make, closed }) => closed(await make('Distance', 500))),
      ],
    },
  ],
}
