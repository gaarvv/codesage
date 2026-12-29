// Module 12: the interview. What a system needs besides its features, and how to talk about it.
import { flow, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { atMost, breaking, fast, fresh, soon, working } from '../../../../traffic/goals.js'
import { draw, evenings } from '../drawn.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

// ---- Our own classes, for the checks ----
const CLOCK = file('TestClock.java test-clock.js', `
/** Only moves on when we say so. */
class TestClock implements Clock {
  private long now = 0;

  @Override
  public long now() {
    return now;
  }

  void forward(long seconds) {
    now += seconds;
  }
}
`, `
/** Only moves on when we say so. */
class TestClock {
  #now = 0

  now() {
    return this.#now
  }

  forward(seconds) {
    this.#now += seconds
  }
}

module.exports = { TestClock }
`)

// ---- What several checks start with ----
/** A trail through these notes: [request, id, who asked, service, from, to]. */
const trail = async (t, ...notes) => {
  const book = await t.make('Book')
  for (const note of notes) await book.write(...note)
  return t.make('Trail', book)
}
/** Ann buys a ticket. As in real life, whoever finishes first writes first. */
const ANN = [
  ['ann', 'c', 'b', 'seats', 60, 160], ['ann', 'e', 'd', 'fraud', 230, 260], ['ann', 'd', 'b', 'bank', 200, 780],
  ['ann', 'b', 'a', 'orders', 40, 860], ['ann', 'a', null, 'door', 0, 900],
]

const PLAN = { 'GET /plan': { seats: ['A1', 'A2', 'B1'] } }
const well = async t => { const { status, body } = await t.http('GET', '/ready'); return [status, body?.state] }
const alive = async t => (await t.http('GET', '/live')).status

const gate = async (t, secret = 'only we know this') => t.make('Tickets', await t.make('Stamp', secret))
const seatOf = async (t, ticket) => [await t.read(ticket, 'guest'), await t.read(ticket, 'seat'), await t.read(ticket, 'day')]
const ann = (t, more) => { const { guest, seat, day } = { guest: 'Ann', seat: 'A1', day: '2030-05-17', ...more }; return t.make('Ticket', guest, seat, day) }
const isBad = async (t, tickets, text, what, today = '2030-05-17') => {
  const { type } = await t.refusal(() => tickets.read(text, today), what)
  t.assert.equal(type, 'BadTicket', `the error for ${what[0].toLowerCase()}${what.slice(1)}`)
}
/** Changes one letter in the middle. */
const bent = text => { const at = Math.floor(text.length / 2); return `${text.slice(0, at)}${text[at] === 'x' ? 'y' : 'x'}${text.slice(at + 1)}` }

const room = async (t, places) => { const clock = await t.make('TestClock'); return { clock, room: await t.make('WaitingRoom', places, clock) } }
const all = async (r, ...names) => { const places = []; for (const name of names) places.push(await r.come(name)); return places }

/** Ten o'clock. The waiting room lets in as many as this system can take. */
const TEN = {
  people: 6000, distance: 40,
  asks: [
    { id: 'poster', name: 'Load the pictures', share: 0.4, file: true },
    { id: 'look', name: 'Look at the hall', share: 0.52, reads: 1 },
    { id: 'buy', name: 'Buy a seat', share: 0.08, writes: 1, changes: true, later: true },
  ],
  things: { count: 2000, skew: 0.6, kb: 4 },
  outside: { name: 'Mail service', can: 600, ms: 200 },
}

/** What the interviewer asks, and three things that somebody might say. The first of them is the good one. */
const MOMENTS = [
  {
    name: 'You ask before you draw', minute: 0,
    asks: 'Good morning! I’d like you to design a platform that sells tickets for big concerts. You have 40 minutes. Where do you begin?',
    replies: [
      { say: 'With a few questions. How many people come at the same moment? Do they pick their seats? And what must never go wrong?', then: 'Good questions. A million people at ten o’clock, for 20,000 seats, and everybody picks their own. No seat may ever be sold twice.' },
      { say: 'With the parts that every platform has: concerts, seats, orders and payments. While I draw them, I’ll tell you what I assume.', then: 'All right. But so that we mean the same thing: a million people at ten o’clock, 20,000 seats, and no seat may ever be sold twice.', why: 'To say what you assume is good. But you’ve begun to draw without knowing how many people come, and what must never go wrong. Two or three questions first, then the drawing.' },
      { say: 'I’d take Kubernetes, with Kafka between the services and Redis in front of the database. With that, we’re ready for anything.', then: 'Let’s slow down a little. It’s about a million people at ten o’clock, 20,000 seats, and no seat may ever be sold twice.', why: 'Those are names of products, and nobody has said yet what the problem is. An interviewer wants to see how you get from a problem to a system, and not which tools you’ve heard of.' },
    ],
  },
  {
    name: 'You work with numbers', minute: 4,
    asks: 'A million people, and 20,000 seats. What does that mean for your system?',
    replies: [
      { say: 'It’s far too much for one database, so I’d take one that grows by itself, over as many machines as it takes. Then the numbers don’t matter.', then: 'Hm. How many sales would that database have to do, all in all?', why: '20,000 sales are nothing for a normal database. It’s the million who only look that make it hard. Without working that out, you pay for something you don’t need.' },
      { say: 'If all of them come within the first minute, that’s about 17,000 requests a second. So I need enough servers for that.', then: 'That’s right for one click each. What do they do after that?', why: 'The sum is right, and that’s more than most people do. But people look again and again, and only a few of them buy. Looking and buying are two different problems.' },
      { say: 'There are 20,000 sales at most, and that’s little. But if a million people look at the hall every five seconds, that’s 200,000 a second. So looking and buying need different answers.', then: 'Exactly. Let’s begin with the buying.' },
    ],
  },
  {
    name: 'No seat is sold twice', minute: 9,
    asks: 'Two people want seat A1 at the same moment. How do you make sure that only one of them gets it?',
    replies: [
      { say: 'There’s one row for each seat. I change it only if it’s still free, in a single step: `UPDATE … WHERE seat = \'A1\' AND state = \'free\'`. If that changes no row, somebody was faster.', then: 'And that also works with ten servers. I like that.' },
      { say: 'I look whether A1 is still free. If it is, I write down the sale right after that. With a fast database, there’s hardly any time in between.', then: '“Hardly any” times a million people. Would you bet on it?', why: 'Between looking and writing, somebody else can come in. With so many people, that happens every time. It has to be one step, and the database has to do it.' },
      { say: 'Before somebody buys, I lock the hall. Then only one person at a time can buy a seat, and nobody can get in between.', then: 'So nobody gets the same seat. But how long do 20,000 sales take then?', why: 'It’s correct, but everybody waits for everybody, although hardly any two of them want the same seat. Lock as little as you can: one seat, not the whole hall.' },
    ],
  },
  {
    name: 'A seat is held, but not for ever', minute: 14,
    asks: 'Now somebody has picked a seat, and gets up to look for their credit card. What happens to that seat?',
    replies: [
      { say: 'The seat stays free until the money is there. If two people pay for it, the second one gets an error and their money back.', then: 'I wouldn’t like to be the second one.', why: 'Somebody pays, and gets nothing. That’s the worst moment to say no. First hold the seat, and then take the money.' },
      { say: 'I hold it for ten minutes. The row says who has it, and until when. Nobody has to clean up, as whoever wants it next looks at the clock.', then: 'So if your clean-up job dies at night, nothing happens. Nice.' },
      { say: 'I write it into Redis, which forgets it after ten minutes. Then the seat is free again, and the database doesn’t notice any of it.', then: 'That’s fast. What if Redis restarts at five past ten?', why: 'That can work, and many do it. But now there are two truths, and if Redis restarts, all holds are gone. If you say it, also say that the database still decides in the end.' },
    ],
  },
  {
    name: 'No answer isn’t a no', minute: 20,
    asks: 'They pay. You ask the bank, and after three seconds, there’s still no answer. What do you tell them?',
    replies: [
      { say: 'That something went wrong, and that they should try again. After all, a time-out is an error like any other.', then: 'And if the bank has taken the money?', why: 'After a time-out, nobody knows whether they’ve paid. If you call it an error, they pay a second time. The honest word is “unknown”.' },
      { say: 'That we’re still working on it. The order stays open, and I ask the bank again with the same key, until there’s a clear answer. With the key, nobody pays twice.', then: 'And that also works if your own service restarts in between. Good.' },
      { say: 'That we’ll be in touch. Every night, we compare our orders with the bank’s list, and then we know who has paid.', then: 'You’ll need that list in any case. But the hold runs out after ten minutes.', why: 'To compare every night is right, but as a net below everything else. Here, somebody would wait until tomorrow for an answer that you could have in five seconds.' },
    ],
  },
  {
    name: 'You know what breaks first', minute: 26,
    asks: 'It’s ten o’clock, and everybody is there. What breaks first?',
    replies: [
      { say: 'The database with the seats, as every sale ends there. So there’s a waiting room in front, which lets in only as many as it can take. The picture of the hall comes from a cache, and may be a few seconds old.', then: 'May it? What if a seat on the picture is already gone?' },
      { say: 'The servers, as a million people is a lot. But they don’t keep anything in their memory. So I can add as many of them as I want, within a minute.', then: 'And all of them ask the same database?', why: 'It’s good that you can add servers. But then more of them ask the one database behind them, and that one gives up. Always follow the request to the last place that it reaches.' },
      { say: 'Nothing, really. The cloud sees that there’s more to do, and adds machines by itself. That’s what we pay it for.', then: 'It takes a few minutes for that. The rush takes one.', why: 'Machines are added when it’s already too much, and a database doesn’t grow like that. Whoever says that nothing breaks hasn’t looked.' },
    ],
  },
  {
    name: 'You know what you don’t know', minute: 32,
    asks: 'For each sale, you send an event through Kafka, and somebody makes a ticket from it. Can you be sure that each event arrives exactly once?',
    replies: [
      { say: 'Honestly, I don’t know how Kafka does that inside. I’d have to read about it before I promise anything.', then: 'That’s fair. And what would you do until then?', why: 'It’s good to be honest, and much better than to guess. But go on from there: “If I can’t be sure, I’d build it so that twice does no harm.”' },
      { say: 'Yes. Kafka has a setting for that, it’s called “exactly once”. If you switch it on, nobody has to think about any of this any more.', then: 'Even if your service dies after it has sent the mail?', why: 'That setting only covers what stays inside of Kafka. As soon as you write into your own database or send a mail, the same event can come twice.' },
      { say: 'No. If a listener dies before it could say that it’s done, the event comes again. So I make sure that twice does no harm: a second ticket for the same seat changes nothing.', then: 'So it doesn’t matter whether it comes once or five times. That’s what I wanted to hear.' },
    ],
  },
  {
    name: 'You say what it costs', minute: 38,
    asks: 'We have two minutes left. Is there anything you’d like to add?',
    replies: [
      { say: 'Yes, there’s still a lot missing: an app, discounts for groups, other languages, and it could suggest concerts that people might like.', then: 'That’s a nice list. We’ll have to stop here, though.', why: 'Those are good wishes, but nobody has asked for them. In the last two minutes, people remember what you say. Say what your system is good at, and what it costs.' },
      { say: 'It never sells a seat twice, and it goes on if a service is away. The price: people wait outside, and see a hall that’s a few seconds old. Next, I’d measure how much the database can take.', then: 'Thank you. That’s a good summary, and I’d begin with that as well.' },
      { say: 'No, I think I’ve covered everything. I’m quite happy with it. How long will it take until I hear from you?', then: 'About a week. Thank you for coming.', why: 'You’ve given away your last two minutes. No system is perfect, and it looks good if you say yourself where yours isn’t. Otherwise, they’ll think that you haven’t noticed.' },
    ],
  },
]

const lessons = {
  'design-trace': {
    mode: 'write', file: either('Trail.java', 'trail.js'),
    story: 'Ann waits a whole second for her ticket. The team that writes `orders` says it’s the bank. The bank says it’s the network. Everybody has notes, and in everybody’s notes, somebody else is slow.',
    learn: [
      'One click goes through many services, and each of them writes its own notes. To find out which notes belong together, the first service makes up a **number for the request**, and everybody passes it on. It travels in a header. The standard one is called `traceparent`.',
      'Each service notes when it was asked, when it was done, and **who asked it**. From that, you can draw the whole request like a tree. Such a note is called a **span**, and all of them together are a **trace**.',
      'The door was busy for 900 ms, but most of that time it only waited for others. So what counts is the time that a service needs **for itself**: all of its time, minus the time in which it waited.',
      'If a service asks two others at the same moment, their times overlap. Count that time only once. «In Spring Boot, Micrometer Tracing writes these notes for you¦In Node.js, OpenTelemetry writes these notes for you», and tools such as Zipkin or Jaeger draw them.',
    ],
    ...lit(`
record Part(String name, int from, int to) {}

class Main {
  /** For how many minutes was at least one of them on the stove? */
  static int onTheStove(List<Part> parts) {
    int minutes = 0;
    int until = 0;
    for (Part part : parts) { ‹1,2,3›
      int from = Math.max(part.from(), until); ‹1,2,3›
      minutes += Math.max(0, part.to() - from); ‹1,2,3›
      until = Math.max(until, part.to()); ‹1,2,3›
    }
    return minutes;
  }

  public static void main(String[] args) {
    var pasta = new Part("pasta", 10, 30); ‹1›
    var sauce = new Part("sauce", 20, 40); ‹2›
    var peas = new Part("peas", 32, 38); ‹3›
    int waited = onTheStove(List.of(pasta, sauce, peas));
    System.out.println("The stove needed " + waited + " minutes"); ‹4›
    System.out.println("The cook needed " + (60 - waited)); ‹4›
  }
}
`, `
/** For how many minutes was at least one of them on the stove? */
function onTheStove(parts) {
  let minutes = 0
  let until = 0
  for (const part of parts) { ‹1,2,3›
    const from = Math.max(part.from, until) ‹1,2,3›
    minutes += Math.max(0, part.to - from) ‹1,2,3›
    until = Math.max(until, part.to) ‹1,2,3›
  }
  return minutes
}

const pasta = { from: 10, to: 30 } ‹1›
const sauce = { from: 20, to: 40 } ‹2›
const peas = { from: 32, to: 38 } ‹3›
const waited = onTheStove([pasta, sauce, peas])
console.log(\`The stove needed \${waited} minutes\`) ‹4›
console.log(\`The cook needed \${60 - waited}\`) ‹4›
`, on => {
      const [cook, pasta, sauce, peas] = [[0, 0, 100, 'dinner'], [1, 16, 50, 'pasta'], [2, 33, 67, 'sauce'], [3, 53, 63, '']].map(([lane, from, to, label]) => ({ lane, from, to, label, tone: 'go' }))
      const waits = to => ({ lane: 0, from: 16, to, label: 'waits', soft: true })
      const start = { ...cook, to: 16, label: '' }
      return {
        kind: 'lanes', lanes: ['Cook', 'Pasta', 'Sauce', 'Peas'],
        frames: [
          { on: on(1), now: 50, say: 'Dinner takes an hour. The pasta is on the stove from minute 10 to 30. That’s 20 minutes.', bars: [start, waits(50), pasta] },
          { on: on(2), now: 67, say: 'The sauce begins at 20, while the pasta is still there. Only the time after 30 is new: 10 more.', bars: [start, waits(67), pasta, sauce] },
          { on: on(3), now: 67, say: 'The peas begin after the pasta, but the sauce lasts longer. They add nothing.', bars: [start, waits(67), pasta, sauce, peas] },
          { on: on(4), now: 100, say: 'The stove needed 30 minutes. The other 30 were the cook’s own work.', bars: [start, waits(67), { ...cook, from: 67, label: 'cooks' }, pasta, sauce, peas] },
        ],
      }
    }),
    task: 'All notes of all services are in the `Book`. Write `Trail(book)`. `lines(request)` gives back one line for each note, such as `“door 0 to 900”`. Whoever was asked stands below the one who asked, two spaces further in, and those with the same parent are sorted by when they began. `slowest(request)` gives back the name of the service that needed the most time for itself. If a service was asked several times, add that up. For a request that nobody knows, the list is empty, and the slowest is `null`.',
    given: [
      file('Book.java book.js', `
/**
 * What one service did for a request, in milliseconds since it began.
 * @param parent the id of the note of the one who asked, or null for the first
 */
record Note(String id, String parent, String service, int from, int to) {}

/** Where the notes of all services end up. Whoever is done first, writes first. */
class Book {
  private final Map<String, List<Note>> notes = new HashMap<>();

  void write(String request, String id, String parent, String service, int from, int to) {
    notes.computeIfAbsent(request, r -> new ArrayList<>()).add(new Note(id, parent, service, from, to));
  }

  /** All notes about one request, in the order in which they were written. */
  List<Note> of(String request) {
    return List.copyOf(notes.getOrDefault(request, List.of()));
  }
}
`, `
/** Where the notes of all services end up. Whoever is done first, writes first. */
class Book {
  #notes = new Map()

  write(request, id, parent, service, from, to) {
    if (!this.#notes.has(request)) this.#notes.set(request, [])
    this.#notes.get(request).push({ id, parent, service, from, to })
  }

  /**
   * All notes about one request, in the order in which they were written. A note is what one service
   * did, in milliseconds since the request began: { id, parent, service, from, to }.
   * \`parent\` is the id of the note of the one who asked, or null for the first.
   */
  of(request) {
    return [...(this.#notes.get(request) ?? [])]
  }
}

module.exports = { Book }
`),
    ],
    starter: code(`
class Trail {
  private final Book book;

  Trail(Book book) {
    this.book = book;
  }

  /** The whole request as a tree. */
  List<String> lines(String request) {
    return List.of();
  }

  /** The service that needed the most time for itself. */
  String slowest(String request) {
    return null;
  }
}
`, `
class Trail {
  #book

  constructor(book) {
    this.#book = book
  }

  /** The whole request as a tree. */
  lines(request) {
    return []
  }

  /** The service that needed the most time for itself. */
  slowest(request) {
    return null
  }
}

module.exports = { Trail }
`),
    solution: code(`
class Trail {
  private final Book book;

  Trail(Book book) {
    this.book = book;
  }

  /** The whole request as a tree. */
  List<String> lines(String request) {
    List<String> lines = new ArrayList<>();
    write(null, "", book.of(request), lines);
    return lines;
  }

  private void write(String parent, String space, List<Note> notes, List<String> lines) {
    for (Note note : askedBy(parent, notes)) {
      lines.add(space + note.service() + " " + note.from() + " to " + note.to());
      write(note.id(), space + "  ", notes, lines);
    }
  }

  /** The service that needed the most time for itself. */
  String slowest(String request) {
    List<Note> notes = book.of(request);
    Map<String, Integer> own = new HashMap<>();
    for (Note note : notes) {
      int time = note.to() - note.from() - waited(askedBy(note.id(), notes));
      own.merge(note.service(), time, Integer::sum);
    }
    return own.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse(null);
  }

  /** For how long at least one of them was at work. */
  private int waited(List<Note> asked) {
    int time = 0;
    int until = 0;
    for (Note note : asked) {
      time += Math.max(0, note.to() - Math.max(note.from(), until));
      until = Math.max(until, note.to());
    }
    return time;
  }

  private List<Note> askedBy(String parent, List<Note> notes) {
    return notes.stream().filter(n -> Objects.equals(n.parent(), parent)).sorted(Comparator.comparingInt(Note::from)).toList();
  }
}
`, `
class Trail {
  #book

  constructor(book) {
    this.#book = book
  }

  /** The whole request as a tree. */
  lines(request) {
    return this.#write(null, '', this.#book.of(request))
  }

  #write(parent, space, notes) {
    return askedBy(parent, notes).flatMap(({ id, service, from, to }) => [
      \`\${space}\${service} \${from} to \${to}\`,
      ...this.#write(id, \`\${space}  \`, notes),
    ])
  }

  /** The service that needed the most time for itself. */
  slowest(request) {
    const notes = this.#book.of(request)
    const own = new Map()
    for (const { id, service, from, to } of notes) {
      const time = to - from - waited(askedBy(id, notes))
      own.set(service, (own.get(service) ?? 0) + time)
    }
    const [first] = [...own].sort((a, b) => b[1] - a[1])
    return first?.[0] ?? null
  }
}

const askedBy = (parent, notes) => notes.filter(n => n.parent === parent).sort((a, b) => a.from - b.from)

/** For how long at least one of them was at work. */
function waited(asked) {
  let time = 0
  let until = 0
  for (const { from, to } of asked) {
    time += Math.max(0, to - Math.max(from, until))
    until = Math.max(until, to)
  }
  return time
}

module.exports = { Trail }
`),
    hints: [
      'Begin with a small method that finds all notes with a certain parent, sorted by `from`. Both `lines` and `slowest` need it. The first note has the parent `null`.',
      'For `lines`, write a method that calls itself: for each note below a parent, add its line, and then do the same for the notes below that one, with two more spaces.',
      'For `slowest`, go through all notes. The own time is `to - from`, minus the time in which at least one of those it asked was at work. The stove in the example does exactly that. Add it up for each service, then take the biggest.',
    ],
    tests: [
      check('One request as a tree', async t => {
        const tr = await trail(t, ...ANN)
        t.assert.equal(await tr.lines('ann'), ['door 0 to 900', '  orders 40 to 860', '    seats 60 to 160', '    bank 200 to 780', '      fraud 230 to 260'], 'the lines for Ann’s request')
      }),
      check('Who was slow?', async t => {
        const tr = await trail(t, ...ANN)
        t.assert.equal(await tr.slowest('ann'), 'bank', 'the slowest for Ann’s request. The bank needed 550 ms for itself, and `orders` only 140. The slowest')
      }),
      check('Two at the same moment', async t => {
        const tr = await trail(t, ['ben', 'b', 'a', 'orders', 100, 500], ['ben', 'c', 'a', 'seats', 200, 600], ['ben', 'a', null, 'door', 0, 1050])
        t.assert.equal(await tr.slowest('ben'), 'door', 'the slowest, when two others took 400 ms each, but at the same time, and the door took 1,050 ms. From 100 to 600, it waited, so 550 ms were its own. The slowest')
      }),
      check('One lasts longer than the next', async t => {
        const tr = await trail(t, ['cem', 'b', 'a', 'orders', 0, 500], ['cem', 'c', 'a', 'seats', 100, 200], ['cem', 'd', 'a', 'bank', 300, 600], ['cem', 'a', null, 'door', 0, 1050])
        t.assert.equal(await tr.slowest('cem'), 'orders', 'the slowest, when the door waited from 0 to 600, and worked for 450 ms itself, and `orders` worked for 500. The slowest')
      }),
      check('Asked again and again', async t => {
        const tr = await trail(t, ['dee', 'b', 'a', 'seats', 0, 200], ['dee', 'c', 'a', 'bank', 200, 500], ['dee', 'd', 'a', 'seats', 500, 700], ['dee', 'e', 'a', 'seats', 700, 900], ['dee', 'a', null, 'door', 0, 950])
        t.assert.equal(await tr.slowest('dee'), 'seats', 'the slowest, when the bank took 300 ms once, and `seats` 200 ms three times. The slowest')
      }),
      check('Everybody has their own request', async t => {
        const tr = await trail(t, ...ANN, ['eva', 'a', null, 'door', 0, 30])
        t.assert.equal([await tr.lines('eva'), await tr.slowest('eva')], [['door 0 to 30'], 'door'], 'the lines and the slowest for Eva, who only looked at the page,')
        t.assert.equal([await tr.lines('nobody'), await tr.slowest('nobody')], [[], null], 'the lines and the slowest for a request that nobody knows')
      }),
    ],
    takeaway: 'Give each request a number at the door, and pass it on. Then you don’t have to argue about who was slow.',
  },

  'design-health': {
    mode: 'write', file: either('seats/Health.java', 'seats/health.js'), services: ['seats'], peers: ['hall'],
    story: 'At ten, tickets go on sale. At one minute to ten, somebody starts five more copies of `seats`. The balancer sends people to them right away. But they’re still loading the plan of the hall. So at ten o’clock sharp, every second visitor sees an error.',
    learn: [
      'There are two different questions. **Are you alive?** If not, somebody has to restart you. **Are you ready?** If not, please don’t send anybody to you right now. But leave you alone.',
      '“Alive” must never ask somebody else. If your database is away for a minute, and you say “I’m dead” because of it, all copies are restarted at the same time. That helps nobody, and afterwards they all have to load everything again.',
      '“Ready” may say no: while you still load something, or shortly before you leave. The answer is **503**. The balancer asks every few seconds, and sends people to the others.',
      'Whoever wants to leave says so first, and still answers for a few seconds. Only then does it stop. That way, an update costs nobody an error. «Spring Boot has both questions built in, at `/actuator/health/liveness` and `/actuator/health/readiness`¦In Kubernetes, they’re called `livenessProbe` and `readinessProbe`».',
    ],
    exampleIn: { file: either('seats/Main.java', 'seats/main.js') },
    ...lit(`
class Shop {
  private boolean stocked = false;
  private boolean closing = false;

  void unpack() { stocked = true; } ‹3›
  void close() { closing = true; } ‹4›

  String areYouAlive() { ‹1,5›
    return "yes"; ‹1,5›
  }

  String areYouReady() { ‹2,3,4›
    if (closing) return "no, closing"; ‹4›
    return stocked ? "yes" : "no, unpacking"; ‹2,3›
  }
}

class Main {
  public static void main(String[] args) {
    Shop shop = new Shop();
    System.out.println("alive: " + shop.areYouAlive()); ‹1›
    System.out.println("ready: " + shop.areYouReady()); ‹2›
    shop.unpack(); ‹3›
    System.out.println("ready: " + shop.areYouReady()); ‹3›
    shop.close(); ‹4›
    System.out.println("ready: " + shop.areYouReady()); ‹4›
    System.out.println("alive: " + shop.areYouAlive()); ‹5›
  }
}
`, `
class Shop {
  #stocked = false
  #closing = false

  unpack() { this.#stocked = true } ‹3›
  close() { this.#closing = true } ‹4›

  areYouAlive() { ‹1,5›
    return 'yes' ‹1,5›
  }

  areYouReady() { ‹2,3,4›
    if (this.#closing) return 'no, closing' ‹4›
    return this.#stocked ? 'yes' : 'no, unpacking' ‹2,3›
  }
}

const shop = new Shop()
console.log(\`alive: \${shop.areYouAlive()}\`) ‹1›
console.log(\`ready: \${shop.areYouReady()}\`) ‹2›
shop.unpack() ‹3›
console.log(\`ready: \${shop.areYouReady()}\`) ‹3›
shop.close() ‹4›
console.log(\`ready: \${shop.areYouReady()}\`) ‹4›
console.log(\`alive: \${shop.areYouAlive()}\`) ‹5›
`, on => watch(
      [on(1), 'A new shop on its first morning. Is anybody there? Yes.', { alive: 'yes' }],
      [on(2), 'Can customers come in? Not yet, everything is still in boxes. But nobody has to call an ambulance.', { ready: 'no, unpacking' }],
      [on(3), 'The shelves are full. From now on, people may come.', { ready: 'yes' }],
      [on(4), 'It’s closing soon. New customers go to the shop next door.', { ready: 'no, closing' }],
      [on(5), 'Those who are inside are still served. It’s alive until the lights go out.', { alive: 'yes' }],
    )),
    task: 'Write the `Health` of the service `seats`. `GET /live` always answers 200 with `{ "state": "alive" }`. `GET /ready` answers 200 with `“ready”` as its state, once the `Plan` is there. Before that, it’s 503 with `“no plan yet”`. After a `POST /leave`, which answers 204, it’s 503 with `“leaving”`, for good. Everything else still works then. And neither of the two questions may ask another service.',
    given: [
      either({ name: 'seats/Plan.java', code: `record Hall(List<String> seats) {}

@Configuration
@EnableScheduling
class Clock {}

/** The plan of the hall. It asks for it at the start, and then every second, until it has it. */
@Component
class Plan {
  private final RestClient hall;
  private volatile List<String> seats = null;

  Plan(@Value("\${hall.url}") String url) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofMillis(500));
    this.hall = RestClient.builder().baseUrl(url).requestFactory(limits).build();
  }

  @Scheduled(fixedDelay = 1000)
  void load() {
    if (isThere()) return;
    try {
      seats = hall.get().uri("/plan").retrieve().body(Hall.class).seats();
    } catch (RestClientException e) {
      System.out.println("Still no plan");
    }
  }

  boolean isThere() {
    return seats != null;
  }

  List<String> seats() {
    return seats;
  }
}
` }, { name: 'seats/plan.js', code: `const HALL = process.env.HALL_URL ?? 'http://localhost:8081'

/** The plan of the hall. It asks for it at the start, and then every second, until it has it. */
class Plan {
  #seats = null

  async load() {
    try {
      const answer = await fetch(\`\${HALL}/plan\`, { signal: AbortSignal.timeout(500) })
      if (!answer.ok) throw new Error(\`The hall said \${answer.status}\`)
      this.#seats = (await answer.json()).seats
    } catch {
      console.log('Still no plan')
      setTimeout(() => this.load(), 1000)
    }
  }

  isThere() {
    return this.#seats !== null
  }

  seats() {
    return this.#seats
  }
}

module.exports = { Plan }
` }),
      either({ name: 'seats/SeatApi.java', code: `/** What people come for. */
@RestController
class SeatApi {
  private final Plan plan;

  SeatApi(Plan plan) {
    this.plan = plan;
  }

  @GetMapping("/seats")
  ResponseEntity<List<String>> all() {
    if (!plan.isThere()) return ResponseEntity.internalServerError().build();
    return ResponseEntity.ok(plan.seats());
  }
}
` }, { name: 'seats/app.js', code: `const express = require('express')
const { health } = require('./health')
const { Plan } = require('./plan')

const plan = new Plan()

const app = express()
app.use(health(plan))
/** What people come for. */
app.get('/seats', (req, res) => {
  if (!plan.isThere()) return res.sendStatus(500)
  res.json(plan.seats())
})

async function start() {
  plan.load()
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}
if (require.main === module) start()

module.exports = { start }
` }),
      either({ name: 'seats/application.properties', code: `# Who else is there
hall.url=\${HALL_URL:http://localhost:8081}
` }, undefined),
    ],
    starter: code(`
@RestController
class Health {
  private final Plan plan;

  Health(Plan plan) {
    this.plan = plan;
  }

  @GetMapping("/live")
  Map<String, String> live() {
    return Map.of("state", "alive");
  }
}
`, `
const express = require('express')

function health(plan) {
  const router = express.Router()

  router.get('/live', (req, res) => {
    res.json({ state: 'alive' })
  })

  return router
}

module.exports = { health }
`),
    solution: code(`
@RestController
class Health {
  private final Plan plan;
  private volatile boolean leaving = false;

  Health(Plan plan) {
    this.plan = plan;
  }

  @GetMapping("/live")
  Map<String, String> live() {
    return Map.of("state", "alive");
  }

  @GetMapping("/ready")
  ResponseEntity<Map<String, String>> ready() {
    if (leaving) return notNow("leaving");
    if (!plan.isThere()) return notNow("no plan yet");
    return ResponseEntity.ok(Map.of("state", "ready"));
  }

  @PostMapping("/leave")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void leave() {
    leaving = true;
  }

  private ResponseEntity<Map<String, String>> notNow(String state) {
    return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("state", state));
  }
}
`, `
const express = require('express')

function health(plan) {
  const router = express.Router()
  let leaving = false

  router.get('/live', (req, res) => {
    res.json({ state: 'alive' })
  })

  router.get('/ready', (req, res) => {
    if (leaving) return res.status(503).json({ state: 'leaving' })
    if (!plan.isThere()) return res.status(503).json({ state: 'no plan yet' })
    res.json({ state: 'ready' })
  })

  router.post('/leave', (req, res) => {
    leaving = true
    res.sendStatus(204)
  })

  return router
}

module.exports = { health }
`),
    hints: [
      '`/live` is done. It only says that the program still runs, and that’s all it has to say. Don’t add anything.',
      '`/ready` has three answers. Look at “leaving” first, then at `plan.isThere()`. «With `ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(…)`, you say no and why¦With `res.status(503).json(…)`, you say no and why».',
      'To leave, you only need to remember something: «a `volatile boolean` in the class. `volatile` because each request may have a thread of its own¦a `let` inside of `health`, next to the router». The service itself goes on as before.',
    ],
    tests: [
      check('It’s alive from the first moment', async t => {
        const { status, body } = await t.http('GET', '/live')
        t.assert.equal([status, body?.state], [200, 'alive'], 'the answer to GET /live, while the hall is still off,')
      }),
      check('No plan yet', async t => {
        t.assert.equal(await well(t), [503, 'no plan yet'], 'the answer to GET /ready, while the hall is still off,')
      }),
      check('The plan is there', async t => {
        await t.service('hall', PLAN)
        await t.forward(1500)
        t.assert.equal(await well(t), [200, 'ready'], 'the answer to GET /ready, a second after the hall came back,')
      }),
      check('The hall goes away again', async t => {
        const hall = await t.service('hall', PLAN)
        await t.forward(1500)
        await hall.stop()
        t.assert.equal([await alive(t), ...await well(t)], [200, 200, 'ready'], 'the status of GET /live, and the answer to GET /ready, when the hall is off, but the plan is there,')
      }),
      check('It asks nobody', async t => {
        await t.service('hall', PLAN)
        await t.forward(1500)
        const before = t.calls('hall').length
        for (let i = 0; i < 5; i++) { await well(t); await alive(t) }
        t.assert.equal(t.calls('hall').length - before, 0, 'how often the hall was asked for five looks at both answers')
      }),
      check('It wants to leave', async t => {
        await t.service('hall', PLAN)
        await t.forward(1500)
        t.assert.equal((await t.http('POST', '/leave')).status, 204, 'the status of POST /leave')
        t.assert.equal(await well(t), [503, 'leaving'], 'the answer to GET /ready after that')
        t.assert.equal([await alive(t), (await t.http('GET', '/seats')).status], [200, 200], 'the status of GET /live and of GET /seats, while it’s leaving,')
      }),
    ],
    takeaway: '“Alive” is about you alone, and “ready” is about whether people should come right now. If you mix them up, a small problem turns into a big one.',
  },

  'design-token': {
    mode: 'write', file: either('Tickets.java', 'tickets.js'),
    story: 'There are four entrances, and each of them asks the same computer whether a ticket is real. At five to eight, that computer goes down. Two thousand people stand in the rain, with good tickets in their hands.',
    learn: [
      'A signed ticket carries its own proof. On it is everything that the entrance needs to know, and a **stamp** that fits only this text. To check it, you don’t have to ask anybody.',
      'The stamp is worked out from the text and a **secret**. If somebody changes one letter, it doesn’t fit any more, and without the secret, nobody can make a new one. Here, whoever can check can also stamp. If strangers have to check it as well, use a pair of keys: one to sign, and another one to check.',
      'Signed doesn’t mean hidden. **Everybody can read it**, as it’s only written in letters that fit into a link. So a password never belongs in there.',
      'Check the stamp **before** you believe a word of the text. And look at the date. You can’t take back what you’ve handed out, so it should run out by itself. The logins of most web pages work like that: they’re called JWT, and have the same parts as our ticket.',
    ],
    ...lit(`
class Main {
  static int stamp(String text) { ‹2,4›
    int sum = 7; // the secret ‹2,4›
    for (char letter : text.toCharArray()) sum = (sum * 31 + letter) % 9973; ‹2,4›
    return sum; ‹2,4›
  }

  static boolean isReal(String note) { ‹3,5›
    String[] parts = note.split("#"); ‹3,5›
    return parts.length == 2 && parts[1].equals("" + stamp(parts[0])); ‹3,5›
  }

  public static void main(String[] args) {
    String text = "one free coffee"; ‹1›
    String note = text + "#" + stamp(text); ‹2›
    System.out.println(note + " " + isReal(note)); ‹3›
    String fake = note.replace("one", "ten"); ‹4›
    System.out.println(fake + " " + isReal(fake)); ‹5›
  }
}
`, `
function stamp(text) { ‹2,4›
  let sum = 7 // the secret ‹2,4›
  for (const letter of text) sum = (sum * 31 + letter.charCodeAt(0)) % 9973 ‹2,4›
  return sum ‹2,4›
}

function isReal(note) { ‹3,5›
  const parts = note.split('#') ‹3,5›
  return parts.length === 2 && parts[1] === String(stamp(parts[0])) ‹3,5›
}

const text = 'one free coffee' ‹1›
const note = \`\${text}#\${stamp(text)}\` ‹2›
console.log(note, isReal(note)) ‹3›
const fake = note.replace('one', 'ten') ‹4›
console.log(fake, isReal(fake)) ‹5›
`, on => watch(
      [on(1), 'The café writes a voucher.', { text: 'one free coffee' }],
      [on(2), 'It works out a number from the text and a secret, and writes it next to it.', { stamp: 9760 }],
      [on(3), 'At the till, somebody works it out again. It’s the same, so the voucher is real.', { answer: 'true' }],
      [on(4), 'Somebody makes ten out of one. They can’t work out the new number, so the old one stays.', { text: 'ten free coffee', 'should be': 9205 }],
      [on(5), 'It doesn’t fit. Our sum is only a toy, though. Real stamps use a method that nobody can turn round.', { answer: 'false' }],
    )),
    task: 'Write `Tickets(stamp)`. `write(ticket)` gives back a code of two parts with a dot in between: the ticket’s `toText()` in Base64 for links, and the stamp of that first part. `read(code, today)` gives back the `Ticket` again. It throws `BadTicket` if there aren’t exactly two parts, if the stamp doesn’t fit, or if the ticket isn’t for `today`.',
    given: [
      file('Ticket.java ticket.js', `
/** @param day when it's good, such as "2030-05-17" */
record Ticket(String guest, String seat, String day) {
  String toText() {
    return seat + "|" + day + "|" + guest;
  }

  static Ticket fromText(String text) {
    String[] parts = text.split("\\\\|", 3);
    return new Ticket(parts[2], parts[0], parts[1]);
  }
}

class BadTicket extends RuntimeException {
  BadTicket(String message) {
    super(message);
  }
}
`, `
/** \`day\` is when it’s good, such as '2030-05-17'. */
class Ticket {
  constructor(guest, seat, day) {
    this.guest = guest
    this.seat = seat
    this.day = day
  }

  toText() {
    return \`\${this.seat}|\${this.day}|\${this.guest}\`
  }

  static fromText(text) {
    const [seat, day, ...guest] = text.split('|')
    return new Ticket(guest.join('|'), seat, day)
  }
}

class BadTicket extends Error {}

module.exports = { Ticket, BadTicket }
`),
      file('Stamp.java stamp.js', `
/** Works out a stamp for a text. Without the secret, nobody can. The method is called HMAC. */
class Stamp {
  private final SecretKeySpec key;

  Stamp(String secret) {
    key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  String of(String text) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(key);
      return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  /** Takes the same time for every wrong stamp. Otherwise, somebody could guess it letter by letter. */
  boolean fits(String text, String stamp) {
    return MessageDigest.isEqual(of(text).getBytes(StandardCharsets.UTF_8), stamp.getBytes(StandardCharsets.UTF_8));
  }
}
`, `
const { createHmac, timingSafeEqual } = require('node:crypto')

/** Works out a stamp for a text. Without the secret, nobody can. The method is called HMAC. */
class Stamp {
  #secret

  constructor(secret) {
    this.#secret = secret
  }

  of(text) {
    return createHmac('sha256', this.#secret).update(text).digest('base64url')
  }

  /** Takes the same time for every wrong stamp. Otherwise, somebody could guess it letter by letter. */
  fits(text, stamp) {
    const right = Buffer.from(this.of(text))
    const sent = Buffer.from(stamp)
    return right.length === sent.length && timingSafeEqual(right, sent)
  }
}

module.exports = { Stamp }
`),
    ],
    starter: code(`
class Tickets {
  private final Stamp stamp;

  Tickets(Stamp stamp) {
    this.stamp = stamp;
  }

  String write(Ticket ticket) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(ticket.toText().getBytes(StandardCharsets.UTF_8));
  }

  Ticket read(String code, String today) {
    return Ticket.fromText(new String(Base64.getUrlDecoder().decode(code), StandardCharsets.UTF_8));
  }
}
`, `
const { Ticket, BadTicket } = require('./ticket')

class Tickets {
  #stamp

  constructor(stamp) {
    this.#stamp = stamp
  }

  write(ticket) {
    return Buffer.from(ticket.toText()).toString('base64url')
  }

  read(code, today) {
    return Ticket.fromText(Buffer.from(code, 'base64url').toString())
  }
}

module.exports = { Tickets }
`),
    solution: code(`
class Tickets {
  private final Stamp stamp;

  Tickets(Stamp stamp) {
    this.stamp = stamp;
  }

  String write(Ticket ticket) {
    String content = Base64.getUrlEncoder().withoutPadding().encodeToString(ticket.toText().getBytes(StandardCharsets.UTF_8));
    return content + "." + stamp.of(content);
  }

  Ticket read(String code, String today) {
    String[] parts = code.split("\\\\.", -1);
    if (parts.length != 2 || !stamp.fits(parts[0], parts[1])) throw new BadTicket("This isn't one of our tickets");
    Ticket ticket = Ticket.fromText(new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8));
    if (!ticket.day().equals(today)) throw new BadTicket("This ticket is for " + ticket.day());
    return ticket;
  }
}
`, `
const { Ticket, BadTicket } = require('./ticket')

class Tickets {
  #stamp

  constructor(stamp) {
    this.#stamp = stamp
  }

  write(ticket) {
    const content = Buffer.from(ticket.toText()).toString('base64url')
    return \`\${content}.\${this.#stamp.of(content)}\`
  }

  read(code, today) {
    const parts = code.split('.')
    if (parts.length !== 2 || !this.#stamp.fits(...parts)) throw new BadTicket('This isn’t one of our tickets')
    const ticket = Ticket.fromText(Buffer.from(parts[0], 'base64url').toString())
    if (ticket.day !== today) throw new BadTicket(\`This ticket is for \${ticket.day}\`)
    return ticket
  }
}

module.exports = { Tickets }
`),
    hints: [
      'In `write`, keep the Base64 in a variable. The code is that text, a dot, and `stamp.of(…)` of that same text.',
      'In `read`, take the code apart first. «`split` takes a pattern, and there a dot means “any letter”. So write `"\\\\."`, and add `-1`, so that empty parts at the end count as well.¦`code.split(\'.\')` does that.» If there aren’t two parts, it’s a `BadTicket`.',
      'Then ask `stamp.fits(…)` with both parts. Only after a yes, turn the first part into a `Ticket`, and compare its day with `today`.',
    ],
    tests: [
      check('Written and read again', async t => {
        const tickets = await gate(t)
        const text = await tickets.write(await ann(t))
        t.assert.equal(await seatOf(t, await tickets.read(text, '2030-05-17')), ['Ann', 'A1', '2030-05-17'], 'the guest, the seat and the day on the ticket')
      }),
      check('Any entrance can check it', async t => {
        const text = await (await gate(t)).write(await ann(t, { guest: 'Zoë | Åsa?', seat: 'B7' }))
        t.assert.ok(/^[\w-]+\.[\w-]+$/.test(text), `A code should have two parts, with a dot in between, and only letters that fit into a link. This one was ${text}`)
        t.assert.equal(await seatOf(t, await (await gate(t)).read(text, '2030-05-17')), ['Zoë | Åsa?', 'B7', '2030-05-17'], 'the guest, the seat and the day, read at another entrance with the same secret,')
      }),
      check('Somebody wants a better seat', async t => {
        const tickets = await gate(t)
        const [content, stamp] = (await tickets.write(await ann(t))).split('.')
        const [better] = (await tickets.write(await ann(t, { seat: 'A2' }))).split('.')
        await isBad(t, tickets, `${better}.${stamp}`, 'Another seat with the stamp of the old one')
        await isBad(t, tickets, `${content}.${bent(stamp ?? 'no stamp')}`, 'A stamp with one wrong letter')
      }),
      check('Somebody else’s stamp', async t => {
        const text = await (await gate(t, 'a guess')).write(await ann(t))
        await isBad(t, await gate(t), text, 'A ticket that was stamped with another secret')
      }),
      check('That’s not even a ticket', async t => {
        const tickets = await gate(t)
        const text = await tickets.write(await ann(t))
        for (const [bad, what] of [['', 'An empty code'], ['hello', 'A code without a dot'], [`${text.split('.')[0]}.`, 'A ticket without a stamp'], [`${text}.${text}`, 'A code with four parts'], ['!?.!?', 'Signs that aren’t Base64']]) await isBad(t, tickets, bad, what)
      }),
      check('Last week’s ticket', async t => {
        const tickets = await gate(t)
        await isBad(t, tickets, await tickets.write(await ann(t, { day: '2030-05-10' })), 'A ticket for another day')
      }),
    ],
    takeaway: 'What’s signed can be checked by everybody who has the key, without asking anyone. But first the stamp, then the words.',
  },

  'design-waiting': {
    mode: 'write', file: either('WaitingRoom.java', 'waiting-room.js'),
    story: 'A hall has 20,000 seats, and at ten o’clock, a million people want one. If all of them press “Buy” at once, the database gives up, and nobody gets a ticket. So there’s a queue outside, as at a bakery on Sunday morning.',
    learn: [
      'You can’t make 20,000 seats enough for a million people. But you can decide how many come in **at the same time**. The rest wait outside, on a page that costs you almost nothing.',
      'Let in as many as the slowest part can take. If the database can do 2,000 orders a minute, and people need three minutes, that’s 6,000 inside.',
      'It should be fair: first come, first served. And show people their place in the queue. Somebody who sees 400 turn into 300 waits. Somebody who sees nothing presses “Reload”, and that’s one more request.',
      'Nobody says goodbye on the internet. They close the window, and that’s it. So the page **asks again** every few seconds, and whoever is silent for too long loses their place. Without that, the room is soon full of people who left long ago.',
    ],
    ...lit(`
class Main {
  public static void main(String[] args) {
    Map<String, Integer> queue = new LinkedHashMap<>(); // name, and when we last saw them
    queue.put("Ann", 0); ‹1›
    queue.put("Ben", 2); ‹1›
    queue.put("Cem", 3); ‹1›
    queue.put("Ann", 9); // still here ‹2›
    System.out.println(queue); ‹2›

    int now = 12;
    queue.values().removeIf(seen -> now - seen > 9); ‹3›
    System.out.println(queue); ‹3›

    String next = queue.keySet().iterator().next(); ‹4›
    queue.remove(next); ‹4›
    System.out.println(next + " is next"); ‹4›
    System.out.println("Cem has place " + (List.copyOf(queue.keySet()).indexOf("Cem") + 1)); ‹5›
  }
}
`, `
const queue = new Map() // name, and when we last saw them
queue.set('Ann', 0) ‹1›
queue.set('Ben', 2) ‹1›
queue.set('Cem', 3) ‹1›
queue.set('Ann', 9) // still here ‹2›
console.log([...queue]) ‹2›

const now = 12
for (const [name, seen] of queue) if (now - seen > 9) queue.delete(name) ‹3›
console.log([...queue]) ‹3›

const [next] = queue.keys() ‹4›
queue.delete(next) ‹4›
console.log(\`\${next} is next\`) ‹4›
console.log(\`Cem has place \${[...queue.keys()].indexOf('Cem') + 1}\`) ‹5›
`, on => watch(
      [on(1), 'Three people come, one after the other. We write down when we saw them.', { Ann: 0, Ben: 2, Cem: 3 }],
      [on(2), 'Ann says that she’s still here. The map changes her time, and she keeps her place.', { Ann: 9 }],
      [on(3), 'At 12, whoever was silent for more than 9 seconds is out. That’s Ben.', { now: 12, Ben: undefined }],
      [on(4), 'The one who has been in the map the longest is next.', { next: 'Ann', Ann: undefined }],
      [on(5), 'Everybody else has moved up.', { answer: 'Cem has place 1' }],
    )),
    task: 'Write `WaitingRoom(places, clock)`. The page calls `come(visitor)` again and again. It gives back `0` if they’re inside, and otherwise their place in the queue, where `1` is next. No more than `places` people are inside at the same time, and whoever came first gets in first. Somebody in the queue who is silent for **more than 30 seconds** is out, and has to line up again. Somebody inside may be silent for up to **300 seconds**. `leave(visitor)` makes room at once.',
    given: [
      file('Clock.java clock.js', `
interface Clock {
  /** In seconds. */
  long now();
}

class RealClock implements Clock {
  @Override
  public long now() {
    return System.currentTimeMillis() / 1000;
  }
}
`, `
class Clock {
  /** In seconds. */
  now() {
    return Math.floor(Date.now() / 1000)
  }
}

module.exports = { Clock }
`),
    ],
    starter: code(`
class WaitingRoom {
  private final int places;
  private final Clock clock;

  WaitingRoom(int places, Clock clock) {
    this.places = places;
    this.clock = clock;
  }

  int come(String visitor) {
    return 0;
  }

  void leave(String visitor) {
  }
}
`, `
class WaitingRoom {
  #places
  #clock

  constructor(places, clock) {
    this.#places = places
    this.#clock = clock
  }

  come(visitor) {
    return 0
  }

  leave(visitor) {
  }
}

module.exports = { WaitingRoom }
`),
    solution: code(`
class WaitingRoom {
  private static final int SILENT_OUTSIDE = 30; // seconds
  private static final int SILENT_INSIDE = 300;

  private final int places;
  private final Clock clock;
  /** When we last saw them. */
  private final Map<String, Long> inside = new HashMap<>();
  private final Map<String, Long> queue = new LinkedHashMap<>();

  WaitingRoom(int places, Clock clock) {
    this.places = places;
    this.clock = clock;
  }

  synchronized int come(String visitor) {
    long now = clock.now();
    queue.values().removeIf(seen -> now - seen > SILENT_OUTSIDE);
    inside.values().removeIf(seen -> now - seen > SILENT_INSIDE);
    (inside.containsKey(visitor) ? inside : queue).put(visitor, now);
    letIn(now);
    return inside.containsKey(visitor) ? 0 : List.copyOf(queue.keySet()).indexOf(visitor) + 1;
  }

  synchronized void leave(String visitor) {
    inside.remove(visitor);
    queue.remove(visitor);
  }

  private void letIn(long now) {
    while (inside.size() < places && !queue.isEmpty()) {
      String next = queue.keySet().iterator().next();
      queue.remove(next);
      inside.put(next, now);
    }
  }
}
`, `
const SILENT_OUTSIDE = 30 // seconds
const SILENT_INSIDE = 300

class WaitingRoom {
  #places
  #clock
  // When we last saw them.
  #inside = new Map()
  #queue = new Map()

  constructor(places, clock) {
    this.#places = places
    this.#clock = clock
  }

  come(visitor) {
    const now = this.#clock.now()
    forget(this.#queue, now - SILENT_OUTSIDE)
    forget(this.#inside, now - SILENT_INSIDE)
    const room = this.#inside.has(visitor) ? this.#inside : this.#queue
    room.set(visitor, now)
    this.#letIn(now)
    return this.#inside.has(visitor) ? 0 : [...this.#queue.keys()].indexOf(visitor) + 1
  }

  leave(visitor) {
    this.#inside.delete(visitor)
    this.#queue.delete(visitor)
  }

  #letIn(now) {
    for (const next of this.#queue.keys()) {
      if (this.#inside.size >= this.#places) return
      this.#queue.delete(next)
      this.#inside.set(next, now)
    }
  }
}

/** Takes out everybody whom we last saw before that. */
function forget(people, before) {
  for (const [visitor, seen] of people) if (seen < before) people.delete(visitor)
}

module.exports = { WaitingRoom }
`),
    hints: [
      'You need two maps, one for those inside and one for the queue. Both keep when you last saw somebody. «For the queue, take a `LinkedHashMap`. It remembers the order, also if you change a value.¦A `Map` remembers the order in which the keys came, also if you change a value.»',
      '`come` always does the same four things: take out who was silent for too long, write down that this visitor is here now, let in as many as there’s room for, and then say where the visitor is.',
      'Take out the silent ones **first**. Otherwise, somebody who comes back after an hour still finds their old place. Whoever is let in gets the time of now, as they may not have noticed yet.',
    ],
    tests: [
      check('There’s room', async t => {
        const { room: r } = await room(t, 2)
        t.assert.equal(await all(r, 'Ann', 'Ben', 'Ann'), [0, 0, 0], 'what `come` says to Ann, to Ben, and to Ann again, with two places,')
      }, { with: [CLOCK] }),
      check('First come, first served', async t => {
        const { room: r } = await room(t, 1)
        t.assert.equal(await all(r, 'Ann', 'Ben', 'Cem', 'Dee'), [0, 1, 2, 3], 'the places of four people, with room for one,')
        t.assert.equal(await all(r, 'Dee', 'Cem', 'Ben'), [3, 2, 1], 'their places, when Dee, Cem and Ben ask again, in this order,')
      }, { with: [CLOCK] }),
      check('Somebody leaves', async t => {
        const { room: r } = await room(t, 1)
        await all(r, 'Ann', 'Ben', 'Cem')
        await r.leave('Ann')
        t.assert.equal(await all(r, 'Cem', 'Ben', 'Ann'), [1, 0, 2], 'what `come` says to Cem, to Ben, and to Ann, who left and wants to come back,')
      }, { with: [CLOCK] }),
      check('Whoever is silent loses their place', async t => {
        const { clock, room: r } = await room(t, 1)
        await all(r, 'Ann', 'Ben', 'Cem')
        await clock.forward(20)
        await all(r, 'Ann', 'Cem')
        await clock.forward(11)
        t.assert.equal(await all(r, 'Cem', 'Ben'), [1, 2], 'the places of Cem and Ben, when Ben was silent for 31 seconds,')
        await clock.forward(30)
        t.assert.equal(await all(r, 'Cem', 'Ben'), [1, 2], 'their places, 30 seconds later. That’s just within the limit. The places')
      }, { with: [CLOCK] }),
      check('Those inside have more time', async t => {
        const { clock, room: r } = await room(t, 1)
        await r.come('Ann')
        for (let i = 0; i < 12; i++) { await clock.forward(25); await r.come('Ben') }
        t.assert.equal(await r.come('Ben'), 1, 'Ben’s place, when Ann was silent for 300 seconds,')
        await clock.forward(1)
        t.assert.equal(await r.come('Ben'), 0, 'what `come` says to Ben one second later')
        t.assert.equal(await r.come('Ann'), 1, 'what it says to Ann when she comes back')
      }, { with: [CLOCK] }),
      check('Whoever gets in has the full time', async t => {
        const { clock, room: r } = await room(t, 1)
        await all(r, 'Ann', 'Ben')
        await clock.forward(25)
        await r.leave('Ann')
        await r.come('Cem')
        await clock.forward(290)
        t.assert.equal(await all(r, 'Dee', 'Ben'), [1, 0], 'what `come` says to Dee and to Ben. Ben got in 290 seconds ago, while somebody else asked, and hasn’t said anything since. It')
      }, { with: [CLOCK] }),
      check('Everybody at ten o’clock sharp', t => t.together({
        start: async x => ({ r: await x.make('WaitingRoom', 1, await x.make('TestClock')) }),
        callers: [['Ann', x => x.r.come('Ann')], ['Ben', x => x.r.come('Ben')]],
        judge: (results, { r }) => {
          const failed = results.find(x => x.error)
          if (failed) return `One of the two got an error: ${failed.error.type}.`
          const places = results.map(x => x.value).sort()
          return places.join() === '0,1' ? null : `There’s room for one. Two people came at the same moment, and heard ${places.join(' and ')}. It should be 0 and 1.`
        },
      }), { with: [CLOCK] }),
    ],
    takeaway: 'If more people come than you can serve, decide yourself who waits, and tell them how long. Otherwise, the database decides.',
  },

  'design-sale': {
    kind: 'traffic', mode: 'draw',
    story: 'This is what you see in many interviews: an empty board, and somebody who says “go”. On Friday at ten, 20,000 tickets for The Night Trains go on sale. You know all the parts by now. So go.',
    learn: [
      'Don’t draw everything at once. Begin with the **simplest thing that works**: a server and a database. Then ask yourself what jams first, and add the part that helps against exactly that.',
      'Look at who wants what. Here, four of ten requests are for pictures that never change, five are for the plan of the hall, and only one buys something. Each of these three needs something else.',
      'Decide **what may be old**. The plan may be a few seconds behind, as the database checks each seat again when somebody buys it. The sale itself is never old.',
      'Then break each part in your head. If one of them is gone, what do people see? Where there’s only one of something, there’s your next question.',
    ],
    visual: evenings(undefined,
      [draw('server', 'database'), 'The simplest thing that works, on a normal Tuesday. On Friday at ten, the only server is the jam.', { at: 30 }],
      [draw('balancer', 'server', 'server', 'server', 'server', 'server', 'database'), 'Five servers share the work. Now the jam is one step further, at the database.', { at: 34 }],
      [draw('balancer', 'server', 'server', 'server', 'server', 'server', 'database', ['cache', { keep: 1 }]), 'A cache takes the looking away from it, and the database can breathe. But who sends the tickets?', { at: 34 }]),
    scene: TEN, shop: ['cdn', 'balancer', 'server', 'cache', 'database', 'copy', 'queue', 'worker'],
    task: 'Draw the whole platform, from an empty board. Each ticket is sent by mail within 10 minutes, and the mail service belongs to somebody else. If a server, the database or the mail service breaks, people should hardly notice. You have $700 a month.',
    starter: draw('outside'),
    solution: draw('cdn', 'balancer', 'server', 'server', 'server', 'database', 'copy', ['cache', { keep: 600, forget: 1 }], 'outside', 'queue', 'worker', 'worker', 'worker', 'worker'),
    hints: [
      'One after the other: a load balancer, a few servers and a database. Open the line, and look where it jams. The pictures don’t have to reach your servers at all. There’s a part that stands close to people.',
      'Most people only look at the hall. A cache helps, but its answers must not get too old. If it hears about each change, it can keep them for long. And with a copy of the database, people can still look when the database is gone.',
      'The tickets go into a queue, so nobody waits for the mail service. A worker can send 100 a second. At the peak, about 480 a second come in, so four of them need a few minutes more, and five have time to spare.',
    ],
    tests: [
      fast(95, 150), working(999), soon('ticket', 10),
      fresh(200, { name: 'At least 800 of 1,000 see the hall as it is right now' }),
      breaking('server'),
      breaking('database', { of: 980, name: 'The database breaks, and people can still look' }),
      breaking('outside', { of: 999, name: 'The mail service is away, and people can still buy' }),
      atMost(700),
    ],
    takeaway: 'Begin small, find the jam, add one part. If you can say for each part what it’s there for, you can defend your drawing.',
  },

  'design-interview': {
    kind: 'interview', mode: 'talk',
    story: 'I’ve sat on both sides of this table. Most people don’t fail because they know too little. They begin to draw before they know what for, or they go quiet at the first question they can’t answer. So let’s practise. Today, you’re the one who’s asked.',
    learn: [
      'An interview is a **conversation**, not an exam. The other person wants to know what it would be like to solve a problem together with you. So think out loud.',
      'There’s no perfect system. Whatever you choose costs something. Whoever says “I take this, and I pay for it with that” sounds like somebody who has done it before.',
      'If you don’t know something, say so, and then say what you’d do. “I don’t know, but I’d build it so that it doesn’t matter” is one of the best answers there are.',
      'Practise it **out loud**, with a clock. The ticket platform is a good beginning. After that, take the systems from this course: short links, a leaderboard, a news feed, a checkout.',
    ],
    visual: flow(['Ask', 'Count', 'Draw', 'Dig', 'Break', 'Sum up'], [
      { on: [], at: 0, card: '5 min', say: 'First, ask. How many people come, what do they do, and what must never go wrong?' },
      { on: [], at: 1, card: '5 min', say: 'Then count, roughly. How many a second, how much data? That tells you which problem is the hard one.' },
      { on: [], at: 2, card: '10 min', say: 'Draw the simplest system that works. A few boxes and arrows, and follow one request all the way.' },
      { on: [], at: 3, card: '10 min', say: 'Now go deep where it’s hard. Which rows, which steps, and what if two come at the same moment?' },
      { on: [], at: 4, card: '7 min', say: 'Break your own system, before the others do. What if this one is away, or that one is slow?' },
      { on: [], at: 5, card: '3 min', say: 'In the end, sum up: what it’s good at, what it costs, and what you’d do next.' },
    ]),
    moments: MOMENTS,
    task: 'You’re in an interview. In each of eight moments, choose what you’d say. At the end, you hear what the interviewer thought of it. Then you can say it again, and better.',
    solution: MOMENTS.map(({ replies }) => 'abc'[replies.findIndex(r => !r.why)]).join(''),
    hints: [
      'At the beginning, nobody expects an answer from you, but a question. And if you’re given numbers, do something with them.',
      'Watch out for answers that sound easy: “hardly any time in between”, “an error like any other”, “the cloud does that”. In a system with a million people, whatever can happen does happen.',
      'The good answers say what happens, why, and what it costs. And they also work if a service restarts in the middle of it.',
    ],
    tests: MOMENTS.map(({ name }) => ({ name })),
    takeaway: 'Ask, count, draw, dig, break, sum up. And if you don’t know something, say what you’d do about it.',
  },
}

export default { lessons, build, test }
