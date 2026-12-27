// The test of module 3.
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, drawn, file } from '../parts.js'

const LISTENER = file('Diary.java diary.js', `
class Diary implements WeatherListener {
  private final List<Integer> seen = new ArrayList<>();

  @Override
  public void changed(int degrees) {
    seen.add(degrees);
  }

  List<Integer> seen() {
    return seen;
  }
}
`, `
class Diary {
  #seen = []

  changed(degrees) {
    this.#seen.push(degrees)
  }

  seen() {
    return this.#seen
  }
}

module.exports = { Diary }
`)
const SLOW = file('SlowRoutes.java slow-routes.js', `
/** Needs a second for each answer, so we count how often it's asked. */
class SlowRoutes implements Routes {
  private int asked = 0;

  @Override
  public int minutes(String from, String to) {
    asked++;
    if (to.equals("Atlantis")) {
      throw new IllegalArgumentException("No train goes to Atlantis");
    }
    return from.length() * 10 + to.length();
  }

  int asked() {
    return asked;
  }
}
`, `
/** Needs a second for each answer, so we count how often it’s asked. */
class SlowRoutes {
  #asked = 0

  minutes(from, to) {
    this.#asked++
    if (to === 'Atlantis') throw new Error('No train goes to Atlantis')
    return from.length * 10 + to.length
  }

  asked() {
    return this.#asked
  }
}

module.exports = { SlowRoutes }
`)
const SCALE = file('TestScale.java test-scale.js', `
class TestScale implements OldScale {
  private final String line;

  TestScale(String line) {
    this.line = line;
  }

  @Override
  public String readLine() {
    return line;
  }
}
`, `
class TestScale {
  #line

  constructor(line) {
    this.#line = line
  }

  readLine() {
    return this.#line
  }
}

module.exports = { TestScale }
`)

export default {
  questions: [
    ask('A class calls the screen, the app and the loudspeaker one by one. Next month, there will be a fourth. What helps?',
      ['Let everybody who wants to know sign up in a list', 'Call the fourth one before the other three', 'Make one big class out of all four', 'Copy the class, and change the copy'],
      'Then the sender goes through its list, and never changes for a new one. That’s the observer pattern.'),
    ask('Three listeners are in the list, and the second one throws an error. What happens here?',
      ['The third one never hears about it', 'The first one hears it twice', 'All three hear it, and then the error comes', 'Nobody hears it, not even the first'],
      'The error leaves the loop. Put the `try` around each single call, and write the error down.',
      code(`
void announce(String text) {
  for (Listener listener : listeners) {
    listener.hear(text);
  }
}
`, `
announce(text) {
  for (const listener of this.#listeners) {
    listener.hear(text)
  }
}
`)),
    ask('Screens sign up when they’re opened, and nobody ever signs off. What goes wrong after some weeks?',
      ['The list grows, and closed screens are still told', 'New screens can’t sign up any more', 'The oldest screens are told last', 'Nothing, as closed screens leave by themselves'],
      'As long as the list holds them, they stay in memory. It’s one of the most common leaks. Signing off belongs to signing up.'),
    ask('What’s special about a decorator?',
      ['It’s of the same kind as the thing it wraps', 'It’s always the only one of its kind', 'It’s made by a factory', 'It has more methods than the thing it wraps'],
      'So whoever uses it doesn’t notice the difference, and you can wrap a wrapper as well.'),
    ask('A `CountingSender` counts how often it’s asked. The network fails twice, and then works. What does it count here?',
      ['3, because every try goes through it', '1, because one message was sent', '2, because two of them failed', '0, because the counter is on the inside'],
      'It sits inside the one that tries again, so it sees each try. The other way round, it would count 1.',
      code(`
new RetrySender(new CountingSender(network), 5).send("Ann", "Hello");
`, `
new RetrySender(new CountingSender(network), 5).send('Ann', 'Hello')
`)),
    ask('Which of these can you safely put into a wrapper that tries again?',
      ['Looking up the weather', 'Charging a credit card', 'Selling the last seat', 'Adding ten points to a score'],
      'Looking something up twice changes nothing. The other three do something each time, and an answer can get lost after it was done.'),
    ask('What’s the job of an adapter?',
      ['It makes a class fit that has other names and other units', 'It makes a slow class faster', 'It chooses between several classes', 'It lets several people use a class at once'],
      'It’s what the rest of your program expects, and translates for the one inside. It adds nothing new.'),
    ask('A bought library is used in 40 files, and now it’s replaced by another one. How do you get there with the least risk?',
      ['Put one class around it first, and then swap what’s inside', 'Change all 40 files in one evening', 'Keep both, and use the new one in new files only', 'Rename the new library to the name of the old one'],
      'First the wrapper around the old one, with nothing else changed. Then a second one around the new library. That can be tested, and taken back.'),
    ask('An order has the switches `paid`, `sent` and `returned`. How many combinations can it be in?',
      ['8, and some of them make no sense', '3, one for each switch', '4, because one can also be off', '6, as each one is on or off'],
      'Two times two times two. An order that’s returned, but was never sent, is possible as well. One state from a list has no such holes.'),
    ask('Where’s the best place for “a parcel that’s delivered can’t be cancelled”?',
      ['In one table that says which state may follow which', 'In the button on the web page', 'In every method, each with its own `if`', 'In the text of the help page'],
      'Every method looks there first. The web page may use the same table to hide the button, but it can’t be the only place: anybody can send a request.'),
    ask('A command changes a price, and has to be able to take that back. What does it have to remember?',
      ['The old price, from when it ran', 'The new price, and the time', 'All prices of the whole shop', 'Nothing, because it can work the old one out'],
      'It writes the old value down before it overwrites it. When it’s created would be too early, as the price may change until it runs.'),
    ask('You undo two steps, and then type something new. What should happen to “Redo”?',
      ['There’s nothing to redo any more', 'It brings back both steps after the new one', 'It brings back the last step only', 'It undoes the new thing'],
      'The two steps were made for a text that looks different now. So the pile for “Redo” is emptied.'),
    ask('Which of these is a good reason for a pattern?',
      ['A third kind of discount has just arrived', 'The book says that good code uses patterns', 'There might be a second database one day', 'The class has only one method'],
      'Something really changes, again and again. For “one day”, a small class and good tests are the better preparation.'),
    ask('In an interview, you’re asked for a parking meter. What do you say first?',
      ['“I’d start simple, and show you where it can grow”', '“I’d use a factory, a strategy and an observer”', '“I need a week to plan the classes”', '“Parking meters exist already”'],
      'They want to see that you solve the problem in front of you, and know what you’d do when it grows. Patterns are the answer to “and now?”.'),
  ],
  tasks: [
    {
      name: 'The weather station', file: either('WeatherStation.java', 'weather-station.js'),
      task: 'Write `WeatherStation`. Listeners sign up with `subscribe(listener)`. `measure(degrees)` calls `changed(degrees)` for all of them, but only if the temperature isn’t the same as the last time. The first one always counts. Somebody who signs up later is told the last temperature right away, if there is one.',
      starter: code(`
interface WeatherListener {
  void changed(int degrees);
}

class WeatherStation {
}
`, `
class WeatherListener {
  changed(degrees) {
    throw new Error('Every listener needs a changed of its own')
  }
}

class WeatherStation {
}

module.exports = { WeatherListener, WeatherStation }
`),
      solution: code(`
interface WeatherListener {
  void changed(int degrees);
}

class WeatherStation {
  private final List<WeatherListener> listeners = new ArrayList<>();
  private Integer last;

  void subscribe(WeatherListener listener) {
    listeners.add(listener);
    if (last != null) {
      listener.changed(last);
    }
  }

  void measure(int degrees) {
    if (last != null && last == degrees) {
      return;
    }
    last = degrees;
    listeners.forEach(listener -> listener.changed(degrees));
  }
}
`, `
class WeatherListener {
  changed(degrees) {
    throw new Error('Every listener needs a changed of its own')
  }
}

class WeatherStation {
  #listeners = []
  #last

  subscribe(listener) {
    this.#listeners.push(listener)
    if (this.#last !== undefined) listener.changed(this.#last)
  }

  measure(degrees) {
    if (degrees === this.#last) return
    this.#last = degrees
    this.#listeners.forEach(listener => listener.changed(degrees))
  }
}

module.exports = { WeatherListener, WeatherStation }
`),
      tests: [
        check('Everybody hears about a change', async ({ make, assert }) => {
          const station = await make('WeatherStation')
          const [ann, ben] = [await make('Diary'), await make('Diary')]
          await station.subscribe(ann)
          await station.subscribe(ben)
          for (const degrees of [18, 21]) await station.measure(degrees)
          assert.equal([await ann.seen(), await ben.seen()], [[18, 21], [18, 21]], 'what both heard after 18 and 21 degrees')
        }, { with: [LISTENER] }),
        check('Nobody hears the same temperature twice', async ({ make, assert }) => {
          const station = await make('WeatherStation')
          const ann = await make('Diary')
          await station.subscribe(ann)
          for (const degrees of [0, 0, 5, 5, 5, 0]) await station.measure(degrees)
          assert.equal(await ann.seen(), [0, 5, 0], 'what she heard after 0, 0, 5, 5, 5 and 0 degrees')
        }, { with: [LISTENER] }),
        check('Whoever comes later hears the last one at once', async ({ make, assert }) => {
          const station = await make('WeatherStation')
          for (const degrees of [3, 0]) await station.measure(degrees)
          const late = await make('Diary')
          await station.subscribe(late)
          assert.equal(await late.seen(), [0], 'what somebody hears who signs up after 3 and 0 degrees')
          await station.measure(4)
          assert.equal(await late.seen(), [0, 4], 'the same after 4 more degrees')
        }, { with: [LISTENER] }),
      ],
    },
    {
      name: 'Remember the way', file: either('RememberingRoutes.java', 'remembering-routes.js'),
      task: 'Asking the timetable takes a second each time. Write `RememberingRoutes(routes)`, which is a `Routes` as well. `minutes(from, to)` asks the one inside only once for each trip, and remembers the answer. There and back are two different trips. If the one inside throws an error, it goes on to the caller, and nothing is remembered.',
      starter: code(`
interface Routes {
  /** How long the trip takes. */
  int minutes(String from, String to);
}

class RememberingRoutes {
}
`, `
class Routes {
  /** How long the trip takes. */
  minutes(from, to) {
    throw new Error('Every timetable needs minutes of its own')
  }
}

class RememberingRoutes {
}

module.exports = { Routes, RememberingRoutes }
`),
      solution: code(`
interface Routes {
  /** How long the trip takes. */
  int minutes(String from, String to);
}

class RememberingRoutes implements Routes {
  private record Trip(String from, String to) {}

  private final Routes routes;
  private final Map<Trip, Integer> known = new HashMap<>();

  RememberingRoutes(Routes routes) {
    this.routes = routes;
  }

  @Override
  public int minutes(String from, String to) {
    Trip trip = new Trip(from, to);
    if (!known.containsKey(trip)) {
      known.put(trip, routes.minutes(from, to));
    }
    return known.get(trip);
  }
}
`, `
class Routes {
  /** How long the trip takes. */
  minutes(from, to) {
    throw new Error('Every timetable needs minutes of its own')
  }
}

class RememberingRoutes extends Routes {
  /** @type {Routes} */
  #routes
  #known = new Map()

  constructor(routes) {
    super()
    this.#routes = routes
  }

  minutes(from, to) {
    const trip = JSON.stringify([from, to])
    if (!this.#known.has(trip)) this.#known.set(trip, this.#routes.minutes(from, to))
    return this.#known.get(trip)
  }
}

module.exports = { Routes, RememberingRoutes }
`),
      tests: [
        check('It gives the right answer, and asks once', async ({ make, assert }) => {
          const slow = await make('SlowRoutes')
          const routes = await make('RememberingRoutes', slow)
          assert.equal([await routes.minutes('Ghent', 'Lille'), await routes.minutes('Ghent', 'Lille'), await routes.minutes('Ghent', 'Lille')], [55, 55, 55], 'three answers for Ghent to Lille')
          assert.equal(await slow.asked(), 1, 'how often the slow one was asked')
        }, { with: [SLOW] }),
        check('Different trips have different answers', async ({ make, assert }) => {
          const slow = await make('SlowRoutes')
          const routes = await make('RememberingRoutes', slow)
          assert.equal([await routes.minutes('Rome', 'Bern Ost'), await routes.minutes('Bern Ost', 'Rome')], [48, 84], 'the answers for Rome to Bern Ost, and back,')
          assert.equal([await routes.minutes('Bad', 'Ems Ost'), await routes.minutes('Bad Ems', 'Ost')], [37, 73], 'the answers for Bad to Ems Ost, and for Bad Ems to Ost,')
          assert.equal([await routes.minutes('Rome', 'Bern Ost'), await slow.asked()], [48, 4], 'the first one again, and how often the slow one was asked')
        }, { with: [SLOW] }),
        check('An error goes on, and isn’t remembered', async ({ make, refusal, assert }) => {
          const slow = await make('SlowRoutes')
          const routes = await make('RememberingRoutes', slow)
          for (let i = 0; i < 2; i++) await refusal(() => routes.minutes('Rome', 'Atlantis'), 'A trip to Atlantis')
          assert.equal(await slow.asked(), 2, 'how often the slow one was asked about Atlantis')
        }, { with: [SLOW] }),
        drawn('It is a `Routes`, and has one', ({ links }) => ['is', 'has'].every(type => links.some(l => l.type === type && l.from === 'RememberingRoutes' && l.to === 'Routes')), 'Write «`implements Routes`¦`extends Routes`» behind its name, and keep the one inside in a field: «`private final Routes routes;`¦`#routes`, with `/** @type {Routes} */` above it».'),
      ],
    },
    {
      name: 'The old scale', file: either('ScaleAdapter.java', 'scale-adapter.js'),
      task: 'The old scale for luggage answers with a line such as `OK;012.50;KG`. First comes the status, then the weight, then the unit. Write `ScaleAdapter(oldScale)`, which is a `Scale`. `grams()` gives whole grams, 12500 for that line. The unit can also be `LB`. One pound is 453.592 grams, and you round to whole grams. If the status isn’t `OK`, it’s an error, and so is any other unit.',
      starter: code(`
interface Scale {
  int grams();
}

/** Twenty years old. Nobody can change it any more. */
interface OldScale {
  /** For example OK;012.50;KG */
  String readLine();
}

class ScaleAdapter {
}
`, `
class Scale {
  grams() {
    throw new Error('Every scale needs grams of its own')
  }
}

/** Twenty years old. Nobody can change it any more. */
class OldScale {
  /** For example OK;012.50;KG */
  readLine() {
    throw new Error('There’s no real scale in here')
  }
}

class ScaleAdapter {
}

module.exports = { Scale, OldScale, ScaleAdapter }
`),
      solution: code(`
interface Scale {
  int grams();
}

/** Twenty years old. Nobody can change it any more. */
interface OldScale {
  /** For example OK;012.50;KG */
  String readLine();
}

class ScaleAdapter implements Scale {
  private final OldScale scale;

  ScaleAdapter(OldScale scale) {
    this.scale = scale;
  }

  @Override
  public int grams() {
    String[] parts = scale.readLine().split(";");
    if (!parts[0].equals("OK")) {
      throw new IllegalStateException("The scale isn't ready: " + parts[0]);
    }
    double gramsPerUnit = switch (parts[2]) {
      case "KG" -> 1000;
      case "LB" -> 453.592;
      default -> throw new IllegalStateException("The scale uses an unknown unit: " + parts[2]);
    };
    return (int) Math.round(Double.parseDouble(parts[1]) * gramsPerUnit);
  }
}
`, `
class Scale {
  grams() {
    throw new Error('Every scale needs grams of its own')
  }
}

/** Twenty years old. Nobody can change it any more. */
class OldScale {
  /** For example OK;012.50;KG */
  readLine() {
    throw new Error('There’s no real scale in here')
  }
}

const GRAMS = { KG: 1000, LB: 453.592 }

class ScaleAdapter extends Scale {
  /** @type {OldScale} */
  #scale

  constructor(scale) {
    super()
    this.#scale = scale
  }

  grams() {
    const [status, weight, unit] = this.#scale.readLine().split(';')
    if (status !== 'OK') throw new Error(\`The scale isn’t ready: \${status}\`)
    if (!(unit in GRAMS)) throw new Error(\`The scale uses an unknown unit: \${unit}\`)
    return Math.round(Number(weight) * GRAMS[unit])
  }
}

module.exports = { Scale, OldScale, ScaleAdapter }
`),
      tests: [
        check('Kilos become grams', async ({ make, assert }) => {
          const seen = []
          for (const line of ['OK;012.50;KG', 'OK;000.07;KG', 'OK;008.29;KG']) seen.push(await (await make('ScaleAdapter', await make('TestScale', line))).grams())
          assert.equal(seen, [12500, 70, 8290], 'the grams for 012.50, 000.07 and 008.29 kilos')
        }, { with: [SCALE] }),
        check('Pounds do, too', async ({ make, assert }) => {
          const seen = []
          for (const line of ['OK;010.00;LB', 'OK;001.00;LB']) seen.push(await (await make('ScaleAdapter', await make('TestScale', line))).grams())
          assert.equal(seen, [4536, 454], 'the grams for 10 pounds and for 1 pound')
        }, { with: [SCALE] }),
        check('A scale that isn’t ready is an error, and so is a strange unit', async ({ make, refusal }) => {
          for (const [line, what] of [['MOVING;012.50;KG', 'A scale that says MOVING'], ['ERROR;000.00;KG', 'A scale that says ERROR'], ['OK;012.50;ST', 'A weight in ST, a unit that you don’t know,']]) {
            const scale = await make('ScaleAdapter', await make('TestScale', line))
            await refusal(() => scale.grams(), what)
          }
        }, { with: [SCALE] }),
      ],
    },
    {
      name: 'The way of a parcel', file: either('Parcel.java', 'parcel.js'),
      task: 'A parcel begins as `PACKED`. Then it’s `SENT`. From there it’s either `DELIVERED` or `LOST`. A lost one can still be delivered, and what’s delivered can be `RETURNED`. That’s the end. Write `Parcel` with `state()`, `moveTo(state)` and `history()`, which gives a list of all states so far, beginning with `PACKED`. A step that isn’t allowed is refused, and leaves no trace.',
      starter: code(`
enum State {
  PACKED, SENT, DELIVERED, LOST, RETURNED
}

class Parcel {
}
`, `
const STATES = ['PACKED', 'SENT', 'DELIVERED', 'LOST', 'RETURNED']

class Parcel {
}

module.exports = { Parcel }
`),
      solution: code(`
enum State {
  PACKED, SENT, DELIVERED, LOST, RETURNED;

  Set<State> next() {
    return switch (this) {
      case PACKED -> Set.of(SENT);
      case SENT -> Set.of(DELIVERED, LOST);
      case LOST -> Set.of(DELIVERED);
      case DELIVERED -> Set.of(RETURNED);
      case RETURNED -> Set.of();
    };
  }
}

class Parcel {
  private final List<State> history = new ArrayList<>(List.of(State.PACKED));

  State state() {
    return history.get(history.size() - 1);
  }

  void moveTo(State wanted) {
    if (!state().next().contains(wanted)) {
      throw new IllegalStateException("A parcel that is " + state() + " can't become " + wanted);
    }
    history.add(wanted);
  }

  List<State> history() {
    return List.copyOf(history);
  }
}
`, `
const NEXT = {
  PACKED: ['SENT'],
  SENT: ['DELIVERED', 'LOST'],
  LOST: ['DELIVERED'],
  DELIVERED: ['RETURNED'],
  RETURNED: [],
}

class Parcel {
  #history = ['PACKED']

  state() {
    return this.#history.at(-1)
  }

  moveTo(wanted) {
    if (!NEXT[this.state()].includes(wanted)) throw new Error(\`A parcel that is \${this.state()} can’t become \${wanted}\`)
    this.#history.push(wanted)
  }

  history() {
    return [...this.#history]
  }
}

module.exports = { Parcel }
`),
      tests: [
        check('A parcel that arrives', async ({ make, assert }) => {
          const parcel = await make('Parcel')
          assert.equal(await parcel.state(), 'PACKED', 'the first state')
          for (const state of ['SENT', 'DELIVERED']) await parcel.moveTo(state)
          assert.equal([await parcel.state(), await parcel.history()], ['DELIVERED', ['PACKED', 'SENT', 'DELIVERED']], 'the state and the history')
        }),
        check('One that’s lost, found and sent back', async ({ make, assert }) => {
          const parcel = await make('Parcel')
          for (const state of ['SENT', 'LOST', 'DELIVERED', 'RETURNED']) await parcel.moveTo(state)
          assert.equal(await parcel.history(), ['PACKED', 'SENT', 'LOST', 'DELIVERED', 'RETURNED'], 'the history')
        }),
        check('Every other step is refused, and leaves no trace', async ({ make, refusal, assert }) => {
          const ways = { PACKED: [], SENT: ['SENT'], LOST: ['SENT', 'LOST'], DELIVERED: ['SENT', 'DELIVERED'], RETURNED: ['SENT', 'DELIVERED', 'RETURNED'] }
          const wrong = { PACKED: ['PACKED', 'DELIVERED', 'LOST', 'RETURNED'], SENT: ['PACKED', 'SENT', 'RETURNED'], LOST: ['SENT', 'RETURNED'], DELIVERED: ['SENT', 'LOST'], RETURNED: ['PACKED', 'SENT', 'DELIVERED'] }
          for (const [at, steps] of Object.entries(ways)) {
            const parcel = await make('Parcel')
            for (const state of steps) await parcel.moveTo(state)
            for (const no of wrong[at]) await refusal(() => parcel.moveTo(no), `Going from ${at} to ${no}`)
            assert.equal(await parcel.history(), ['PACKED', ...steps], `the history of a parcel that’s ${at}, after some steps were refused,`)
          }
        }),
        check('Nobody can change the history', async ({ make, meddle }) => {
          const parcel = await make('Parcel')
          await parcel.moveTo('SENT')
          await meddle(parcel, 'history')
        }),
      ],
    },
  ],
}
