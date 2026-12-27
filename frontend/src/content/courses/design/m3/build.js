// The build of module 3: passengers want to know when their train is late, but not at three in the morning.
import { asks, survives, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, drawn, file, neat } from '../parts.js'
import page from './page.js'

const NOTES = file('NoteChannel.java note-channel.js', `
/** Writes down what it sends. Fails a few times first, if you ask it to. */
class NoteChannel implements Channel {
  private final List<String> sent = new ArrayList<>();
  private int failures;

  NoteChannel(int failures) {
    this.failures = failures;
  }

  @Override
  public String name() {
    return "note";
  }

  @Override
  public void send(String to, String text) {
    if (failures > 0) {
      failures--;
      throw new IllegalStateException("The note got lost, " + failures + " to go");
    }
    sent.add(to + ": " + text);
  }

  List<String> sent() {
    return sent;
  }
}
`, `
const { Channel } = require('./channel')

/** Writes down what it sends. Fails a few times first, if you ask it to. */
class NoteChannel extends Channel {
  #sent = []
  #failures

  constructor(failures) {
    super()
    this.#failures = failures
  }

  name() {
    return 'note'
  }

  send(to, text) {
    if (this.#failures > 0) {
      this.#failures--
      throw new Error(\`The note got lost, \${this.#failures} to go\`)
    }
    this.#sent.push(\`\${to}: \${text}\`)
  }

  sent() {
    return this.#sent
  }
}

module.exports = { NoteChannel }
`)
const NEVER = [0, 0]
const NIGHT = [22, 6]
/** Somebody who follows train 12 from 5 minutes on, unless you say otherwise. */
const person = async ({ make }, name, channel, { train = 12, minutes = 5, quiet = NEVER } = {}) => make('Subscriber', name, channel, train, minutes, await make('QuietHours', ...quiet))
/** An Alerts with these people in it, who all get their messages through one channel. */
async function desk(t, people) {
  const [alerts, notes] = [await t.make('Alerts'), await t.make('NoteChannel', 0)]
  for (const [name, more] of Object.entries(people)) await alerts.subscribe(await person(t, name, notes, more))
  return { alerts, notes }
}
const names = async (t, report) => ({ told: await t.read(report, 'told'), waiting: await t.read(report, 'waiting'), failed: await t.read(report, 'failed') })
const report = (told, waiting = [], failed = []) => ({ told, waiting, failed })

export default {
  open: ({ load }) => load('app.js'),
  page,
  intro: 'Passengers can sign up, and the railway tells them when their train is late. By e-mail or by text message, from five minutes on or from fifteen. But not at three in the morning. The page for the desk is finished. What decides who hears what, and when, is up to you.',
  steps: [
    '`QuietHours(from, to)` knows when somebody sleeps. Made with 22 and 6, `covers(hour)` is true from 22 on, and false again at 6. It also works within one day, such as from 13 to 15. If both hours are the same, it never covers anything.',
    '`Subscriber(name, channel, train, minutes, quiet)` remembers these five, and never changes. `wants(delay)` is true if it’s their train, and if it’s late by at least that many minutes.',
    '`RetryChannel(channel, times)` is a `Channel` with the name of the one inside. It makes `times` tries at most. If the last one fails as well, the error goes on.',
    '`Alerts` has `subscribe(subscriber)` and `announce(delay, hour)`. That sends the `text()` of the delay to everybody who wants it, in the order they signed up. Whoever has quiet hours has to wait. A channel that fails doesn’t stop the rest. It gives back a `Report` with three lists of names: `told`, `waiting` and `failed`.',
    '`morning()` sends what had to wait, and gives back a `Report` as well. Nobody gets old news: of several delays in one night, only the last one counts. If somebody was told something newer in the meantime, what waited is dropped.',
  ],
  given: [
    file('Channel.java channel.js', `
/** A way to reach somebody. */
interface Channel {
  /** What people call it, such as "e-mail". */
  String name();

  /** Throws an exception if the message doesn't get through. */
  void send(String to, String text);
}
`, `
/** A way to reach somebody. Every channel extends this class. */
class Channel {
  /** What people call it, such as 'e-mail'. */
  name() {
    throw new Error('Every channel needs a name of its own')
  }

  /** Throws an error if the message doesn’t get through. */
  send(to, text) {
    throw new Error('Every channel needs a send of its own')
  }
}

module.exports = { Channel }
`),
    file('Delay.java delay.js', `
/** This train is late by so many minutes. */
record Delay(int train, int minutes) {
  String text() {
    return "Train " + train + ": " + minutes + (minutes == 1 ? " minute late" : " minutes late");
  }
}
`, `
/** This train is late by so many minutes. */
class Delay {
  constructor(train, minutes) {
    this.train = train
    this.minutes = minutes
    Object.freeze(this)
  }

  text() {
    return \`Train \${this.train}: \${this.minutes} \${this.minutes === 1 ? 'minute' : 'minutes'} late\`
  }
}

module.exports = { Delay }
`),
    file('Report.java report.js', `
/** Who heard about it, who has to wait until morning, and who couldn't be reached. All by name. */
record Report(List<String> told, List<String> waiting, List<String> failed) {}
`, `
/** Who heard about it, who has to wait until morning, and who couldn’t be reached. All by name. */
class Report {
  constructor(told, waiting, failed) {
    this.told = told
    this.waiting = waiting
    this.failed = failed
    Object.freeze(this)
  }
}

module.exports = { Report }
`),
    file('Outbox.java outbox.js', `
/** Stands for everybody's phone and mailbox, and remembers what arrived. */
class Outbox {
  record Message(String by, String to, String text) {}

  private final List<Message> messages = new ArrayList<>();

  void add(String by, String to, String text) {
    messages.add(new Message(by, to, text));
  }

  List<Message> messages() {
    return List.copyOf(messages);
  }
}
`, `
/** Stands for everybody’s phone and mailbox, and remembers what arrived. */
class Outbox {
  #messages = []

  add(by, to, text) {
    this.#messages.push({ by, to, text })
  }

  messages() {
    return [...this.#messages]
  }
}

module.exports = { Outbox }
`),
    file('EmailChannel.java email-channel.js', `
class EmailChannel implements Channel {
  private final Outbox outbox;

  EmailChannel(Outbox outbox) {
    this.outbox = outbox;
  }

  @Override
  public String name() {
    return "e-mail";
  }

  @Override
  public void send(String to, String text) {
    outbox.add(name(), to, text);
  }
}
`, `
const { Channel } = require('./channel')

class EmailChannel extends Channel {
  #outbox

  constructor(outbox) {
    super()
    this.#outbox = outbox
  }

  name() {
    return 'e-mail'
  }

  send(to, text) {
    this.#outbox.add(this.name(), to, text)
  }
}

module.exports = { EmailChannel }
`),
    file('SmsChannel.java sms-channel.js', `
class SmsChannel implements Channel {
  private final Outbox outbox;
  private int toLose = 0;

  SmsChannel(Outbox outbox) {
    this.outbox = outbox;
  }

  /** The network loses the next few messages. That's for trying things out. */
  void lose(int messages) {
    toLose = messages;
  }

  @Override
  public String name() {
    return "text message";
  }

  @Override
  public void send(String to, String text) {
    if (toLose > 0) {
      toLose--;
      throw new IllegalStateException("There's no network");
    }
    outbox.add(name(), to, text);
  }
}
`, `
const { Channel } = require('./channel')

class SmsChannel extends Channel {
  #outbox
  #toLose = 0

  constructor(outbox) {
    super()
    this.#outbox = outbox
  }

  /** The network loses the next few messages. That’s for trying things out. */
  lose(messages) {
    this.#toLose = messages
  }

  name() {
    return 'text message'
  }

  send(to, text) {
    if (this.#toLose > 0) {
      this.#toLose--
      throw new Error('There’s no network')
    }
    this.#outbox.add(this.name(), to, text)
  }
}

module.exports = { SmsChannel }
`),
    file('DeskController.java app.js', `
/** Turns requests from the web page into calls to the alerts. One at a time: that's what synchronized is for. */
@RestController
@RequestMapping("/api")
class DeskController {
  private final Outbox outbox = new Outbox();
  private final SmsChannel sms = new SmsChannel(outbox);
  private final Alerts alerts = new Alerts();
  private final List<Subscriber> people;

  DeskController() {
    Channel email = new EmailChannel(outbox);
    Channel patientSms = new RetryChannel(sms, 3);
    people = List.of(
        new Subscriber("Ann", patientSms, 12, 5, new QuietHours(22, 6)),
        new Subscriber("Ben", email, 12, 15, new QuietHours(0, 0)),
        new Subscriber("Cleo", patientSms, 7, 5, new QuietHours(23, 7)),
        new Subscriber("Dirk", email, 12, 1, new QuietHours(13, 15)));
    people.forEach(alerts::subscribe);
  }

  record Person(String name, String by, int train, int minutes, boolean asleep) {}

  record NewDelay(int train, int minutes, int hour) {}

  record Network(int lost) {}

  @GetMapping("/desk")
  synchronized Map<String, Object> show(@RequestParam int hour) {
    List<Person> rows = people.stream()
        .map(p -> new Person(p.name(), p.channel().name(), p.train(), p.minutes(), p.quiet().covers(hour)))
        .toList();
    return Map.of("people", rows, "messages", outbox.messages());
  }

  @PostMapping("/delays")
  @ResponseStatus(HttpStatus.CREATED)
  synchronized Report announce(@RequestBody NewDelay delay) {
    return alerts.announce(new Delay(delay.train(), delay.minutes()), delay.hour());
  }

  @PostMapping("/morning")
  synchronized Report morning() {
    return alerts.morning();
  }

  @PutMapping("/network")
  synchronized Network network(@RequestBody Network network) {
    sms.lose(network.lost());
    return network;
  }
}
`, `
const path = require('node:path')
const express = require('express')
const { Alerts } = require('./alerts')
const { Delay } = require('./delay')
const { EmailChannel } = require('./email-channel')
const { Outbox } = require('./outbox')
const { QuietHours } = require('./quiet-hours')
const { RetryChannel } = require('./retry-channel')
const { SmsChannel } = require('./sms-channel')
const { Subscriber } = require('./subscriber')

// Turns requests from the web page into calls to the alerts.
const outbox = new Outbox()
const email = new EmailChannel(outbox)
const sms = new SmsChannel(outbox)
const patientSms = new RetryChannel(sms, 3)
const people = [
  new Subscriber('Ann', patientSms, 12, 5, new QuietHours(22, 6)),
  new Subscriber('Ben', email, 12, 15, new QuietHours(0, 0)),
  new Subscriber('Cleo', patientSms, 7, 5, new QuietHours(23, 7)),
  new Subscriber('Dirk', email, 12, 1, new QuietHours(13, 15)),
]
const alerts = new Alerts()
people.forEach(person => alerts.subscribe(person))

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

app.get('/api/desk', (req, res) => {
  const hour = Number(req.query.hour)
  const rows = people.map(p => ({ name: p.name, by: p.channel.name(), train: p.train, minutes: p.minutes, asleep: p.quiet.covers(hour) }))
  res.json({ people: rows, messages: outbox.messages() })
})

app.post('/api/delays', (req, res) => {
  const { train, minutes, hour } = req.body
  res.status(201).json(alerts.announce(new Delay(train, minutes), hour))
})

app.post('/api/morning', (req, res) => {
  res.json(alerts.morning())
})

app.put('/api/network', (req, res) => {
  sms.lose(req.body.lost)
  res.json({ lost: req.body.lost })
})

module.exports = app
`),
  ],
  adds: either({
    'QuietHours.java': `record QuietHours(int from, int to) {

  /** Is it quiet in this hour, from 0 to 23? */
  boolean covers(int hour) {
    return false;
  }
}
`,
    'Subscriber.java': `record Subscriber(String name, Channel channel, int train, int minutes, QuietHours quiet) {

  /** Does this person want to hear about it? */
  boolean wants(Delay delay) {
    return false;
  }
}
`,
    'RetryChannel.java': `class RetryChannel implements Channel {

  RetryChannel(Channel channel, int times) {
    // What does it have to remember?
  }

  @Override
  public String name() {
    return "";
  }

  @Override
  public void send(String to, String text) {
    // Try it, and try again
  }
}
`,
    'Alerts.java': `class Alerts {

  void subscribe(Subscriber subscriber) {
  }

  /** Tells everybody who wants to know. Whoever has quiet hours has to wait. */
  Report announce(Delay delay, int hour) {
    return new Report(List.of(), List.of(), List.of());
  }

  /** Sends what had to wait. */
  Report morning() {
    return new Report(List.of(), List.of(), List.of());
  }
}
`,
  }, {
    'quiet-hours.js': `class QuietHours {
  constructor(from, to) {
    // What does it have to remember?
  }

  /** Is it quiet in this hour, from 0 to 23? */
  covers(hour) {
    return false
  }
}

module.exports = { QuietHours }
`,
    'subscriber.js': `class Subscriber {
  constructor(name, channel, train, minutes, quiet) {
    // What does it have to remember?
  }

  /** Does this person want to hear about it? */
  wants(delay) {
    return false
  }
}

module.exports = { Subscriber }
`,
    'retry-channel.js': `const { Channel } = require('./channel')

class RetryChannel extends Channel {
  constructor(channel, times) {
    super()
    // What does it have to remember?
  }

  name() {
    return ''
  }

  send(to, text) {
    // Try it, and try again
  }
}

module.exports = { RetryChannel }
`,
    'alerts.js': `const { Report } = require('./report')

class Alerts {
  subscribe(subscriber) {
  }

  /** Tells everybody who wants to know. Whoever has quiet hours has to wait. */
  announce(delay, hour) {
    return new Report([], [], [])
  }

  /** Sends what had to wait. */
  morning() {
    return new Report([], [], [])
  }
}

module.exports = { Alerts }
`,
  }),
  solution: either({
    'QuietHours.java': `record QuietHours(int from, int to) {

  /** Is it quiet in this hour, from 0 to 23? */
  boolean covers(int hour) {
    if (from <= to) {
      return hour >= from && hour < to;
    }
    return hour >= from || hour < to; // over midnight
  }
}
`,
    'Subscriber.java': `record Subscriber(String name, Channel channel, int train, int minutes, QuietHours quiet) {

  /** Does this person want to hear about it? */
  boolean wants(Delay delay) {
    return delay.train() == train && delay.minutes() >= minutes;
  }
}
`,
    'RetryChannel.java': `class RetryChannel implements Channel {
  private final Channel channel;
  private final int times;

  RetryChannel(Channel channel, int times) {
    this.channel = channel;
    this.times = times;
  }

  @Override
  public String name() {
    return channel.name();
  }

  @Override
  public void send(String to, String text) {
    for (int attempt = 1; ; attempt++) {
      try {
        channel.send(to, text);
        return;
      } catch (RuntimeException e) {
        if (attempt >= times) {
          throw e;
        }
      }
    }
  }
}
`,
    'Alerts.java': `class Alerts {
  private final List<Subscriber> subscribers = new ArrayList<>();
  /** What has to wait until morning. There's one place for each subscriber, so a newer delay takes the place of the older one. */
  private final Map<Subscriber, Delay> held = new LinkedHashMap<>();

  void subscribe(Subscriber subscriber) {
    subscribers.add(subscriber);
  }

  /** Tells everybody who wants to know. Whoever has quiet hours has to wait. */
  Report announce(Delay delay, int hour) {
    Report report = new Report(new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
    for (Subscriber subscriber : subscribers) {
      if (!subscriber.wants(delay)) {
        continue;
      }
      if (subscriber.quiet().covers(hour)) {
        held.put(subscriber, delay);
        report.waiting().add(subscriber.name());
      } else {
        held.remove(subscriber);
        send(delay, subscriber, report);
      }
    }
    return report;
  }

  /** Sends what had to wait. */
  Report morning() {
    Report report = new Report(new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
    held.forEach((subscriber, delay) -> send(delay, subscriber, report));
    held.clear();
    return report;
  }

  private void send(Delay delay, Subscriber subscriber, Report report) {
    try {
      subscriber.channel().send(subscriber.name(), delay.text());
      report.told().add(subscriber.name());
    } catch (RuntimeException e) {
      report.failed().add(subscriber.name());
    }
  }
}
`,
  }, {
    'quiet-hours.js': `class QuietHours {
  constructor(from, to) {
    this.from = from
    this.to = to
    Object.freeze(this)
  }

  /** Is it quiet in this hour, from 0 to 23? */
  covers(hour) {
    if (this.from <= this.to) return hour >= this.from && hour < this.to
    return hour >= this.from || hour < this.to // over midnight
  }
}

module.exports = { QuietHours }
`,
    'subscriber.js': `class Subscriber {
  constructor(name, channel, train, minutes, quiet) {
    this.name = name
    this.channel = channel
    this.train = train
    this.minutes = minutes
    this.quiet = quiet
    Object.freeze(this)
  }

  /** Does this person want to hear about it? */
  wants(delay) {
    return delay.train === this.train && delay.minutes >= this.minutes
  }
}

module.exports = { Subscriber }
`,
    'retry-channel.js': `const { Channel } = require('./channel')

class RetryChannel extends Channel {
  /** @type {Channel} */
  #channel
  #times

  constructor(channel, times) {
    super()
    this.#channel = channel
    this.#times = times
  }

  name() {
    return this.#channel.name()
  }

  send(to, text) {
    for (let attempt = 1; ; attempt++) {
      try {
        this.#channel.send(to, text)
        return
      } catch (error) {
        if (attempt >= this.#times) throw error
      }
    }
  }
}

module.exports = { RetryChannel }
`,
    'alerts.js': `const { Report } = require('./report')

class Alerts {
  /** @type {Subscriber[]} */
  #subscribers = []
  /** What has to wait until morning. There’s one place for each subscriber, so a newer delay takes the place of the older one. */
  #held = new Map()

  subscribe(subscriber) {
    this.#subscribers.push(subscriber)
  }

  /** Tells everybody who wants to know. Whoever has quiet hours has to wait. */
  announce(delay, hour) {
    const report = new Report([], [], [])
    for (const subscriber of this.#subscribers.filter(s => s.wants(delay))) {
      if (subscriber.quiet.covers(hour)) {
        this.#held.set(subscriber, delay)
        report.waiting.push(subscriber.name)
      } else {
        this.#held.delete(subscriber)
        this.#send(delay, subscriber, report)
      }
    }
    return report
  }

  /** Sends what had to wait. */
  morning() {
    const report = new Report([], [], [])
    for (const [subscriber, delay] of this.#held) this.#send(delay, subscriber, report)
    this.#held.clear()
    return report
  }

  #send(delay, subscriber, report) {
    try {
      subscriber.channel.send(subscriber.name, delay.text())
      report.told.push(subscriber.name)
    } catch {
      report.failed.push(subscriber.name)
    }
  }
}

module.exports = { Alerts }
`,
  }),
  hints: [
    'Begin with `QuietHours`. There are two cases. If `from` comes before `to`, the hour has to lie between them. If it goes over midnight, it’s enough that the hour is `from` or later, or that it’s before `to`.',
    'Sending happens in two places, in `announce` and in `morning()`. So write one private method for it. Inside is the `try`: if it works, the name goes to `told`, and in the `catch`, it goes to `failed`.',
    'For what has to wait, use a map from the subscriber to the delay. If a second delay comes in the same night, it takes the place of the first all by itself. And whoever gets a message right away is taken out of the map.',
  ],
  checks: [
    ...works(
      check('`QuietHours` works within one day', async ({ make, assert }) => {
        const nap = await make('QuietHours', 13, 15)
        const seen = []
        for (const hour of [12, 13, 14, 15]) seen.push(await nap.covers(hour))
        assert.equal(seen, [false, true, true, false], 'the answers for 12, 13, 14 and 15, with quiet hours from 13 to 15,')
      }),
      check('It works over midnight as well', async ({ make, assert }) => {
        const night = await make('QuietHours', 22, 6)
        const seen = []
        for (const hour of [21, 22, 23, 0, 5, 6, 12]) seen.push(await night.covers(hour))
        assert.equal(seen, [false, true, true, true, true, false, false], 'the answers for 21, 22, 23, 0, 5, 6 and 12, with quiet hours from 22 to 6,')
      }),
      check('With twice the same hour, it’s never quiet', async ({ make, assert }) => {
        const [zero, eight] = [await make('QuietHours', 0, 0), await make('QuietHours', 8, 8)]
        assert.equal([await zero.covers(0), await zero.covers(3), await eight.covers(8), await eight.covers(7)], [false, false, false, false], 'the answers with quiet hours from 0 to 0, and from 8 to 8,')
      }),
      check('A subscriber wants their own train, from their own number of minutes on', async t => {
        const ann = await person(t, 'Ann', await t.make('NoteChannel', 0), { train: 12, minutes: 5 })
        const seen = []
        for (const [train, minutes] of [[12, 5], [12, 40], [12, 4], [7, 40]]) seen.push(await ann.wants(await t.make('Delay', train, minutes)))
        t.assert.equal(seen, [true, true, false, false], 'whether Ann wants to know about train 12 with 5, 40 and 4 minutes, and about train 7,')
        t.assert.equal([await t.read(ann, 'name'), await t.read(ann, 'train'), await t.read(ann, 'minutes')], ['Ann', 12, 5], 'the name, train and minutes of Ann')
      }, { with: [NOTES] }),
      check('`RetryChannel` tries until it works, and then stops', async ({ make, assert }) => {
        const notes = await make('NoteChannel', 2)
        const retry = await make('RetryChannel', notes, 3)
        await retry.send('Ann', 'Hello')
        await retry.send('Ben', 'Hello')
        assert.equal(await notes.sent(), ['Ann: Hello', 'Ben: Hello'], 'what arrived, though the first two tries failed,')
        assert.equal(await retry.name(), 'note', 'the name of a RetryChannel around a channel called note')
      }, { with: [NOTES] }),
      check('It gives up after the last try, and passes the error on', async ({ make, refusal, assert }) => {
        const notes = await make('NoteChannel', 9)
        const retry = await make('RetryChannel', notes, 3)
        const { message } = await refusal(() => retry.send('Ann', 'Hello'), 'A message that failed three times')
        assert.equal(message, 'The note got lost, 6 to go', 'the message of the error after three tries')
      }, { with: [NOTES] }),
      check('Everybody hears about their own train', async t => {
        const { alerts, notes } = await desk(t, { Ann: {}, Ben: { minutes: 15 }, Cleo: { train: 7 }, Dirk: { minutes: 1 } })
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 12, 8), 10)), report(['Ann', 'Dirk']), 'the report about train 12, 8 minutes late,')
        t.assert.equal(await notes.sent(), ['Ann: Train 12: 8 minutes late', 'Dirk: Train 12: 8 minutes late'], 'what was sent')
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 7, 30), 10)), report(['Cleo']), 'the report about train 7')
      }, { with: [NOTES] }),
      check('Whoever sleeps has to wait until morning', async t => {
        const { alerts, notes } = await desk(t, { Ann: { quiet: NIGHT }, Ben: {} })
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 12, 8), 23)), report(['Ben'], ['Ann']), 'the report at 23:00')
        t.assert.equal(await notes.sent(), ['Ben: Train 12: 8 minutes late'], 'what was sent at night')
        t.assert.equal(await names(t, await alerts.morning()), report(['Ann']), 'the report in the morning')
        t.assert.equal(await notes.sent(), ['Ben: Train 12: 8 minutes late', 'Ann: Train 12: 8 minutes late'], 'what was sent by then')
        t.assert.equal(await names(t, await alerts.morning()), report([]), 'the report of a second morning')
      }, { with: [NOTES] }),
      check('Nobody gets old news', async t => {
        const { alerts, notes } = await desk(t, { Ann: { quiet: NIGHT } })
        for (const [minutes, hour] of [[10, 22], [25, 23], [40, 2]]) await alerts.announce(await t.make('Delay', 12, minutes), hour)
        await alerts.morning()
        t.assert.equal(await notes.sent(), ['Ann: Train 12: 40 minutes late'], 'what Ann gets after three delays in one night')
        await alerts.announce(await t.make('Delay', 12, 10), 5)
        await alerts.announce(await t.make('Delay', 12, 20), 7)
        t.assert.equal(await names(t, await alerts.morning()), report([]), 'the report in the morning, if Ann was told something newer at 7:00,')
      }, { with: [NOTES] }),
      check('A channel that fails doesn’t stop the rest', async t => {
        const { alerts, notes } = await desk(t, { Ann: { quiet: NIGHT } })
        await alerts.subscribe(await person(t, 'Ben', await t.make('NoteChannel', 99), { quiet: NIGHT }))
        await alerts.subscribe(await person(t, 'Cleo', notes, { quiet: NIGHT }))
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 12, 8), 10)), report(['Ann', 'Cleo'], [], ['Ben']), 'the report, if Ben’s channel is broken,')
        await alerts.announce(await t.make('Delay', 12, 9), 23)
        t.assert.equal(await names(t, await alerts.morning()), report(['Ann', 'Cleo'], [], ['Ben']), 'the report in the morning, with the same broken channel,')
      }, { with: [NOTES] }),
      asks('The app works with your classes',
        ['GET /api/desk?hour=23', { has: { people: [{ name: 'Ann', by: 'text message', asleep: true }, { name: 'Ben', by: 'e-mail', asleep: false }, { name: 'Cleo', asleep: true }, { name: 'Dirk', asleep: false }], messages: [] } }],
        ['PUT /api/network', { send: { lost: 2 } }],
        ['POST /api/delays', { send: { train: 12, minutes: 20, hour: 10 }, status: 201, has: { told: ['Ann', 'Ben', 'Dirk'], waiting: [], failed: [] } }],
        ['PUT /api/network', { send: { lost: 99 } }],
        ['POST /api/delays', { send: { train: 7, minutes: 20, hour: 23 }, status: 201, has: { told: [], waiting: ['Cleo'], failed: [] } }],
        ['POST /api/morning', { has: { told: [], waiting: [], failed: ['Cleo'] } }],
        ['GET /api/desk?hour=10', { has: { messages: [{ to: 'Ann', text: 'Train 12: 20 minutes late' }, { to: 'Ben' }, { to: 'Dirk' }] } }],
      ),
    ),
    ...survives(
      check('The waiting room can read it, as far as it fits', async t => {
        const { alerts, notes } = await desk(t, { Ann: {} })
        const screen = await t.make('ScreenChannel', 0)
        await alerts.subscribe(await person(t, 'Waiting room', screen, { minutes: 1 }))
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 12, 8), 10)), report(['Ann', 'Waiting room']), 'the report with a screen in the list')
        t.assert.equal([await screen.shows(), await notes.sent()], ['Train 12: 8 minutes…', ['Ann: Train 12: 8 minutes late']], 'what the screen shows, and what Ann got,')
      }, { with: [NOTES] }),
      check('A screen that won’t wake up doesn’t hold up the rest', async t => {
        const { notes, alerts } = await desk(t, {})
        await alerts.subscribe(await person(t, 'Waiting room', await t.make('ScreenChannel', 5)))
        await alerts.subscribe(await person(t, 'Ben', notes))
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 12, 8), 10)), report(['Ben'], [], ['Waiting room']), 'the report with a screen that’s asleep')
      }, { with: [NOTES] }),
      check('Your `RetryChannel` wakes it up', async t => {
        const alerts = await t.make('Alerts')
        const screen = await t.make('ScreenChannel', 2)
        const patient = await t.make('RetryChannel', screen, 3)
        await alerts.subscribe(await person(t, 'Waiting room', patient))
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 7, 8), 10)), report([]), 'the report about a train that nobody follows')
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 12, 1), 10)), report([]), 'the report about one minute, if the screen wants five,')
        t.assert.equal(await names(t, await alerts.announce(await t.make('Delay', 12, 8), 10)), report(['Waiting room']), 'the report with a RetryChannel around the screen')
        t.assert.equal([await screen.shows(), await patient.name()], ['Train 12: 8 minutes…', 'screen'], 'what the screen shows, and the name of the RetryChannel,')
      }),
    ),
    ...neat(
      { name: 'The alerts don’t know any channel', look: all => { const alerts = bodyOf(all, 'Alerts'); return alerts !== '' && !/\b(EmailChannel|SmsChannel|RetryChannel|instanceof)\b/.test(alerts) }, tip: '`Alerts` should only call `send` on the channel that each subscriber has.' },
      drawn('`RetryChannel` is a `Channel`, and has one', ({ links }) => ['is', 'has'].every(type => links.some(l => l.type === type && l.from === 'RetryChannel' && l.to === 'Channel')), 'Write «`implements Channel`¦`extends Channel`» behind its name, and keep the one inside in a field: «`private final Channel channel;`¦`#channel`, with `/** @type {Channel} */` above it».'),
      check('Nobody can change a subscriber, or the quiet hours', async t => {
        const ann = await person(t, 'Ann', await t.make('NoteChannel', 0))
        await t.closed(ann)
        await t.closed(await t.make('QuietHours', 22, 6))
      }, { with: [NOTES] }),
      check('Nobody can reach into the alerts', async t => {
        const { alerts } = await desk(t, { Ann: { quiet: NIGHT } })
        await alerts.announce(await t.make('Delay', 12, 8), 23)
        await t.closed(alerts)
      }, { with: [NOTES] }),
      { name: 'Every class has its own file', look: (all, own) => Object.values(own).every(text => (text.match(/^\s*(?:\w+\s+)*(?:class|record|interface|enum)\s+[A-Z]\w*/gm) ?? []).length <= 1), tip: 'Give each class a file with its name.' },
    ),
  ],
  rule: {
    name: 'A screen in the waiting room',
    story: 'The waiting room gets a small screen, and wants to be in the list as well. It has room for 20 characters, and it takes a few tries to wake up. We’ve written `ScreenChannel` for it. It’s a `Channel` like all the others, so your classes shouldn’t even notice.',
    files: [
      file('ScreenChannel.java screen-channel.js', `
/** The small screen in the waiting room. It has room for 20 characters, and doesn't wake up at once. */
class ScreenChannel implements Channel {
  private static final int ROOM = 20;
  private int naps;
  private String shows = "";

  ScreenChannel(int naps) {
    this.naps = naps;
  }

  @Override
  public String name() {
    return "screen";
  }

  @Override
  public void send(String to, String text) {
    if (naps > 0) {
      naps--;
      throw new IllegalStateException("The screen is still asleep");
    }
    shows = text.length() <= ROOM ? text : text.substring(0, ROOM - 1) + "…";
  }

  String shows() {
    return shows;
  }
}
`, `
const { Channel } = require('./channel')

const ROOM = 20

/** The small screen in the waiting room. It has room for 20 characters, and doesn’t wake up at once. */
class ScreenChannel extends Channel {
  #naps
  #shows = ''

  constructor(naps) {
    super()
    this.#naps = naps
  }

  name() {
    return 'screen'
  }

  send(to, text) {
    if (this.#naps > 0) {
      this.#naps--
      throw new Error('The screen is still asleep')
    }
    this.#shows = text.length <= ROOM ? text : \`\${text.slice(0, ROOM - 1)}…\`
  }

  shows() {
    return this.#shows
  }
}

module.exports = { ScreenChannel }
`),
    ],
  },
  home: [
    file('AlertsTest.java alerts.test.js', `
class AlertsTest {
  private final Outbox outbox = new Outbox();
  private final SmsChannel sms = new SmsChannel(outbox);
  private final Alerts alerts = new Alerts();

  private Subscriber ann(Channel channel) {
    return new Subscriber("Ann", channel, 12, 5, new QuietHours(22, 6));
  }

  @Test
  void whoeverSleepsHasToWaitUntilMorning() {
    alerts.subscribe(ann(sms));
    assertEquals(List.of("Ann"), alerts.announce(new Delay(12, 8), 23).waiting());
    assertEquals(0, outbox.messages().size());
    assertEquals(List.of("Ann"), alerts.morning().told());
    assertEquals("Train 12: 8 minutes late", outbox.messages().get(0).text());
  }

  @Test
  void nobodyGetsOldNews() {
    alerts.subscribe(ann(sms));
    alerts.announce(new Delay(12, 10), 23);
    alerts.announce(new Delay(12, 40), 2);
    alerts.morning();
    assertEquals(1, outbox.messages().size());
    assertEquals("Train 12: 40 minutes late", outbox.messages().get(0).text());
  }

  @Test
  void oneBrokenChannelDoesNotStopTheRest() {
    sms.lose(99);
    alerts.subscribe(ann(sms));
    alerts.subscribe(new Subscriber("Ben", new EmailChannel(outbox), 12, 1, new QuietHours(0, 0)));
    Report report = alerts.announce(new Delay(12, 8), 10);
    assertEquals(List.of("Ben"), report.told());
    assertEquals(List.of("Ann"), report.failed());
  }

  @Test
  void tryingAgainHelpsIfTheNetworkIsShortlyGone() {
    sms.lose(2);
    alerts.subscribe(ann(new RetryChannel(sms, 3)));
    assertEquals(List.of("Ann"), alerts.announce(new Delay(12, 8), 10).told());
  }

  @Test
  void theScreenInTheWaitingRoomIsAChannelLikeAllTheOthers() {
    ScreenChannel screen = new ScreenChannel(2);
    alerts.subscribe(new Subscriber("Waiting room", new RetryChannel(screen, 3), 12, 1, new QuietHours(0, 0)));
    alerts.announce(new Delay(12, 8), 10);
    assertEquals("Train 12: 8 minutes…", screen.shows());
  }
}
`, `
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Alerts } = require('./alerts')
const { Delay } = require('./delay')
const { EmailChannel } = require('./email-channel')
const { Outbox } = require('./outbox')
const { QuietHours } = require('./quiet-hours')
const { RetryChannel } = require('./retry-channel')
const { ScreenChannel } = require('./screen-channel')
const { SmsChannel } = require('./sms-channel')
const { Subscriber } = require('./subscriber')

function open() {
  const outbox = new Outbox()
  return { outbox, sms: new SmsChannel(outbox), alerts: new Alerts() }
}
const ann = channel => new Subscriber('Ann', channel, 12, 5, new QuietHours(22, 6))

test('whoever sleeps has to wait until morning', () => {
  const { outbox, sms, alerts } = open()
  alerts.subscribe(ann(sms))
  assert.deepEqual(alerts.announce(new Delay(12, 8), 23).waiting, ['Ann'])
  assert.equal(outbox.messages().length, 0)
  assert.deepEqual(alerts.morning().told, ['Ann'])
  assert.equal(outbox.messages()[0].text, 'Train 12: 8 minutes late')
})

test('nobody gets old news', () => {
  const { outbox, sms, alerts } = open()
  alerts.subscribe(ann(sms))
  alerts.announce(new Delay(12, 10), 23)
  alerts.announce(new Delay(12, 40), 2)
  alerts.morning()
  assert.deepEqual(outbox.messages().map(m => m.text), ['Train 12: 40 minutes late'])
})

test('one broken channel does not stop the rest', () => {
  const { outbox, sms, alerts } = open()
  sms.lose(99)
  alerts.subscribe(ann(sms))
  alerts.subscribe(new Subscriber('Ben', new EmailChannel(outbox), 12, 1, new QuietHours(0, 0)))
  const report = alerts.announce(new Delay(12, 8), 10)
  assert.deepEqual([report.told, report.failed], [['Ben'], ['Ann']])
})

test('trying again helps if the network is shortly gone', () => {
  const { sms, alerts } = open()
  sms.lose(2)
  alerts.subscribe(ann(new RetryChannel(sms, 3)))
  assert.deepEqual(alerts.announce(new Delay(12, 8), 10).told, ['Ann'])
})

test('the screen in the waiting room is a channel like all the others', () => {
  const { alerts } = open()
  const screen = new ScreenChannel(2)
  alerts.subscribe(new Subscriber('Waiting room', new RetryChannel(screen, 3), 12, 1, new QuietHours(0, 0)))
  alerts.announce(new Delay(12, 8), 10)
  assert.equal(screen.shows(), 'Train 12: 8 minutes…')
})
`),
  ],
  live: [
    ['GET /api/desk?hour=23', undefined, 200, '"asleep":true'],
    ['POST /api/delays', { train: 12, minutes: 20, hour: 23 }, 201, '"waiting":["Ann"]'],
    ['POST /api/morning', {}, 200, '"told":["Ann"]'],
    ['PUT /api/network', { lost: 99 }, 200, '99'],
    ['POST /api/delays', { train: 7, minutes: 20, hour: 10 }, 201, '"failed":["Cleo"]'],
  ],
  interview: [
    ['Which patterns are in here, and what did each of them save you?', '`Alerts` is the sender in the observer pattern: people sign up, and it never changes for a new one. `RetryChannel` is a decorator: trying again is written once, for every channel there will ever be. And each `Channel` is a strategy for reaching somebody. Say what each one saved you. The names alone convince nobody.'],
    ['What happens if the server restarts at four in the morning?', 'Everything that waits is gone, because it only lives in memory. Write it into a table, with the name, the text and the time it’s due. Then a job in the morning sends what’s due and ticks it off. It’s also the first step to more than one server.'],
    ['There are now 100,000 subscribers. What breaks first?', '`announce` sends one after the other, and somebody at the desk waits for all of them. So `announce` should only write down who has to be told, and other processes work through that list, several at a time. That’s a queue, and you’ll build one later in this course.'],
    ['Trying again can send a message twice. How?', 'The message arrives, but the answer gets lost on the way back. We think it failed, and send it again. Two text messages are only a nuisance, but two payments aren’t. So give every message an id, and let the other side ignore an id that it knows already.'],
    ['Would you try again at once?', 'No, not for real. If a network is down, three tries within a millisecond all fail. Wait a little, then longer, and add a bit of chance, so that not everybody comes back in the same second. And make sure you can test it without waiting: hand the waiting in, like a clock.'],
    ['How would somebody sign off?', 'With an `unsubscribe` in `Alerts`, which also takes out what still waits for them. That’s easy to forget: they sign off at night, and in the morning the message comes anyway.'],
  ],
  takeaway: 'Signing up, wrapping and swapping each took one small class. That’s why a screen in the waiting room was no work at all.',
}
