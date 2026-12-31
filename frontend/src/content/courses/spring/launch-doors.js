// Module 15, the first stops: a page that stays open, a waiting room for the first minute, and a switch for a few people only.
import { asks, telling } from '../../checks.js'
import { watch } from '../../film.js'
import { talk } from '../../talk.js'
import { file } from './parts.js'

// ---- The screen that says how many tickets are left ----
const sold = async (t, ...counts) => { for (const n of counts) { const { status } = await t.http('POST', `/sales/${n}`); t.assert.equal(status, 200, `the status of POST /sales/${n}`) } }
/** The numbers that have come over a line. Comments and the like don't count. */
const numbers = async line => (await line.heard()).filter(e => e.event === 'left' && e.data).map(e => e.data.tickets)
const live = (t, last) => t.listen('/live', last === undefined ? {} : { headers: { 'Last-Event-ID': String(last) } })
const showed = async (t, line, want, who) => t.assert.equal(await numbers(line), want, `what ${who} showed, one after the other`)

// ---- The waiting room ----
const five = [1, 2, 3, 4, 5]
/** Five people draw a number. Their passes go into `kept`, in this order. */
const arrive = five.map(n => ['POST /room', { status: 201, keep: (kept, r) => { kept[n] = r.body.pass } }])
const place = (n, want) => [kept => `GET /room/${kept[n]}`, { that: ({ body }) => (body.place === want ? null : `Number ${n} has the place ${body.place}. It should be ${want}${want ? '' : ', which means: come in'}.`) }]
const buys = (n, status) => ['POST /tickets', { headers: kept => ({ 'X-Pass': kept[n] }), status }]

// ---- The switch ----
const CROWD = 1000
const set = (name, percent, ...always) => [`PUT /flags/${name}`, { send: { percent, always } }]
const crowd = (name, look) => [`GET /flags/${name}/crowd`, { that: ({ body }, kept) => look(body.guests, kept) }]
const about = (name, percent) => crowd(name, g => (Math.abs(g.length - percent * 10) <= 5 * Math.sqrt(percent * 10) ? null : `Of ${CROWD} guests, ${g.length} see it. With ${percent} percent, it should be about ${percent * 10}.`))
const saw = (guest, want) => [`GET /checkout?guest=${guest}`, { body: { checkout: want } }]

export const lessons = {
  'spring-live': {
    mode: 'write', file: 'Screens.java',
    story: 'Tonight at nine, the tickets for the Blossom Festival go on sale. On a big screen in the office, and on everybody’s phone, it says how many are left. The page asks for it once a second. That’s 8,000 phones, so 8,000 requests a second. And 7,999 times, the answer is: still 412.',
    learn: [
      'Usually, an answer has an end. But a server may also leave it open, and add a line whenever something happens. That’s called **server-sent events**. In the browser, it takes one line: `new EventSource("/live")`.',
      'In Spring, your method gives back an `SseEmitter`. With `new SseEmitter(0L)`, the line stays open for as long as somebody listens. `line.send(SseEmitter.event().id("7").name("left").data(left))` sends an event. A record becomes JSON.',
      'Spring sends **nothing** before your first `send`, not even “200, I’m here”. The page would stand there and wait. So say something at once, even if it’s only `SseEmitter.event().comment("hello")`, which no page ever shows.',
      'People close their laptops, and drive into tunnels. Nobody says goodbye. You find out when a `send` ends in an `IOException`. Catch it **for each line**, or else one tunnel silences all the others. And take the line off your list: `line.onCompletion(() -> lines.remove(line))`.',
      'If the line breaks, the browser calls again by itself. In the header `Last-Event-ID`, it says which event was the last one it heard. So you can send what it has missed. For that, each event needs a number.',
      'You look up the number, and a moment later you put the line on the list. A sale in between would get lost: it comes too late for the one, and too early for the other. With `synchronized` on `open` and `show`, nobody can get in between.',
    ],
    example: `@RestController
class Bakery {
  private final List<SseEmitter> windows = new CopyOnWriteArrayList<>();
  private int batch = 0;

  /** Whoever stands at the window hears what comes out of the oven. */
  @GetMapping("/window")
  SseEmitter look() throws IOException {
    SseEmitter window = new SseEmitter(0L);
    window.onCompletion(() -> windows.remove(window));
    window.send(SseEmitter.event().comment("The oven is on"));
    windows.add(window);
    return window;
  }

  @PostMapping("/oven/{what}")
  void done(@PathVariable String what) {
    batch++;
    for (SseEmitter window : windows) {
      try {
        window.send(SseEmitter.event().id("" + batch).name("fresh").data(what));
      } catch (IOException e) {
        windows.remove(window);
      }
    }
  }
}

// LISTEN /window
// POST /oven/Rolls
// POST /oven/Pretzels`,
    visual: talk(['Ada', 'bakery', 'Bo'],
      [[8, 9, 10, 11], 'Ada opens the page. The bakery says something at once, so the page knows that the line is open.', 'Ada -> bakery: GET /window', 'Ada <- bakery: 200, and it stays open'],
      [[12, 13], 'Bo comes as well. Now there are two windows in the list.', 'Bo -> bakery: GET /window', 'Bo <- bakery: 200, and it stays open'],
      [[19, 20, 21], 'The rolls are done. Nobody has asked, and still both of them know it.', 'bakery ~> Ada: fresh, Rolls', 'bakery ~> Bo: fresh, Rolls'],
      [21, 'Bo’s train drives into a tunnel. The bakery doesn’t notice.', 'Bo off'],
      [[21, 22, 23], 'With the pretzels, it finds out: an IOException. Bo’s window goes off the list, and Ada hears about the pretzels anyway.', 'bakery ~> Ada: fresh, Pretzels'],
    ),
    task: 'Write `Screens`. `GET /live` opens a line. A new screen gets the number that counts right now: `counter.now()`. If it was there before, it says so in `Last-Event-ID`, and gets everything since then: `counter.since(id)`. `show(left)` sends the new number to every screen: with its `id`, the name `left`, and the record as `data`. If one of them has gone, that must not disturb anybody else.',
    given: [file('Counter.java', `/** So many tickets were left after sale number id. */
record Left(int id, int tickets) {}

@Service
class Counter {
  private final List<Left> all = new ArrayList<>(List.of(new Left(1, 500)));

  synchronized Left sell(int count) {
    Left left = new Left(now().id() + 1, now().tickets() - count);
    all.add(left);
    return left;
  }

  synchronized Left now() {
    return all.getLast();
  }

  /** Everything that came after this number. */
  synchronized List<Left> since(int id) {
    return all.stream().filter(left -> left.id() > id).toList();
  }
}
`), file('Sales.java', `@RestController
class Sales {
  private final Counter counter;
  private final Screens screens;

  Sales(Counter counter, Screens screens) {
    this.counter = counter;
    this.screens = screens;
  }

  /** One sale after the other, so that the screens hear of them in the right order. */
  @PostMapping("/sales/{count}")
  synchronized Left sell(@PathVariable int count) {
    Left left = counter.sell(count);
    screens.show(left);
    return left;
  }
}
`)],
    starter: `@RestController
class Screens {
  private final Counter counter;
  private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();

  Screens(Counter counter) {
    this.counter = counter;
  }

  /** A screen is switched on, or comes back. Without a header, last is 0. */
  @GetMapping("/live")
  SseEmitter open(@RequestHeader(name = "Last-Event-ID", defaultValue = "0") int last) {
    return new SseEmitter(0L);
  }

  /** Every screen gets the new number. */
  void show(Left left) {
  }
}
`,
    solution: `@RestController
class Screens {
  private final Counter counter;
  private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();

  Screens(Counter counter) {
    this.counter = counter;
  }

  /** A screen is switched on, or comes back. Without a header, last is 0. */
  @GetMapping("/live")
  synchronized SseEmitter open(@RequestHeader(name = "Last-Event-ID", defaultValue = "0") int last) {
    SseEmitter line = new SseEmitter(0L);
    line.onCompletion(() -> lines.remove(line));
    send(line, SseEmitter.event().comment("hello"));
    List<Left> missed = last == 0 ? List.of(counter.now()) : counter.since(last);
    missed.forEach(left -> send(line, event(left)));
    lines.add(line);
    return line;
  }

  /** Every screen gets the new number. */
  synchronized void show(Left left) {
    for (SseEmitter line : lines) {
      send(line, event(left));
    }
  }

  private SseEmitter.SseEventBuilder event(Left left) {
    return SseEmitter.event().id("" + left.id()).name("left").data(left);
  }

  private void send(SseEmitter line, SseEmitter.SseEventBuilder event) {
    try {
      line.send(event);
    } catch (IOException e) {
      lines.remove(line);
    }
  }
}
`,
    tests: [
      telling('Somebody opens the page. Nothing has been sold yet.', { name: 'A new screen shows the number at once', run: async t => showed(t, await live(t), [500], 'the screen') }),
      telling('Two screens are on. Then 2 tickets are sold, and another 4.', { name: 'Every sale reaches every screen', run: async t => {
        const [one, two] = [await live(t), await live(t)]
        await sold(t, 2, 4)
        await showed(t, one, [500, 498, 494], 'the first screen')
        await showed(t, two, [500, 498, 494], 'the second screen')
      } }),
      telling('A screen has heard number 2 last. Since then, three more sales have come.', { name: 'Who comes back gets what they’ve missed', run: async t => {
        await sold(t, 1, 2, 3, 4)
        await showed(t, await live(t, 2), [497, 494, 490], 'the screen')
      } }),
      telling('A screen comes back, and nothing has happened in between. Then a ticket is sold.', { name: 'Who has missed nothing hears nothing twice', run: async t => {
        await sold(t, 1)
        const line = await live(t, 2)
        await sold(t, 1)
        await showed(t, line, [498], 'the screen')
      } }),
      telling('One of two people closes their laptop. Four sales follow.', { name: 'One who has gone doesn’t disturb the others', run: async t => {
        const [gone, there] = [await live(t), await live(t)]
        await gone.leave()
        for (const n of [1, 1, 1, 1]) { await sold(t, n); await t.forward(100) }
        await showed(t, there, [500, 499, 498, 497, 496], 'the one that’s still there')
      } }),
      telling('In the same moment in which a screen is switched on, a ticket is sold.', { name: 'No sale gets lost in between', hereOnly: true, run: t => t.together({
        start: own => own,
        callers: [['Ada’s screen', own => own.listen('/live')], ['Bo’s sale', own => own.request('POST', '/sales/1')]],
        judge: async ([screen]) => { const last = (await numbers(screen.value)).at(-1); return last === 499 ? null : `499 tickets are left, but the screen shows ${last}, until the next sale` },
      }) }),
    ],
    hints: ['Begin with `open`: make the emitter, `send` a comment, then the number that counts now, and add the line to `lines`. `send` can throw an `IOException`, so it needs a `try`.', 'Four things happen for each `Left`: `SseEmitter.event().id("" + left.id()).name("left").data(left)`. Write a small method for it, as you need it twice.', 'The missed ones: `List<Left> missed = last == 0 ? List.of(counter.now()) : counter.since(last);`. In `show`, the `try` stands **inside** the loop, so that the others get their turn. And both methods are `synchronized`.'],
    takeaway: 'Say something at once, give each event a number, and let nobody who has left hold up the others.',
    used: 'The answers of AI assistants appear word by word because of this: each word is an event over an open line. Football scores, build logs and the taxi on the map come the same way.',
  },

  'spring-room': {
    mode: 'write', file: 'WaitingRoom.java',
    story: 'Last year at nine, forty thousand people came in the same second. The shop could take two hundred. It got slower and slower, everybody pressed “reload”, and that made eighty thousand. Then it was dark for two hours. This year, there’s a rope in front of the door, and a machine that hands out numbers.',
    learn: [
      'Every program has a limit: so many threads, so many connections. If more people come, it doesn’t serve all of them slowly. It serves **nobody**. So let in only as many as it can bear, and let the others wait where it costs almost nothing.',
      'For that, two numbers are enough: how many have **drawn** a number, and up to which number they’re **let in**. Whoever has a number that’s not higher may enter. A `@Scheduled` method moves the second one on, every second.',
      'A trap: if nobody’s there for an hour, 7,200 places get free at two a second. Then the crowd comes, and all of them run in at once. So the second number must never get ahead of the first: `Math.min(letIn + 2, drawn)`.',
      'Whoever gets “you’re number 812” will try “I’m number 3”. So hand out a **pass** that nobody can guess, `UUID.randomUUID().toString()`, and keep the number yourself.',
      'Requests and the timetable come from different threads, and they share both numbers. So each method that touches them is `synchronized`.',
    ],
    example: `@Configuration
@EnableScheduling
class Fair {}

@RestController
class GhostTrain {
  private static final int SEATS = 2;
  private long inLine = 0;
  private long gone = 0;

  @PostMapping("/line")
  synchronized String join() {
    inLine++;
    return "Number " + inLine + ", and " + (inLine - gone) + " still to ride";
  }

  /** Every five seconds, a train leaves, even if it isn't full. */
  @Scheduled(fixedRate = 5000)
  synchronized void leave() {
    gone = Math.min(gone + SEATS, inLine);
    System.out.println("All up to number " + gone + " have ridden");
  }
}

// WAIT 6s
// POST /line
// POST /line
// POST /line
// WAIT 4s
// POST /line
// WAIT 5s`,
    visual: watch(
      [[8, 9], 'Two numbers: who’s in line, and who has gone.', { inLine: 0, gone: 0 }],
      [[18, 19, 20], 'The first train leaves with nobody in it. 0 + 2 would be 2, but `min` says: not more than are in line.', { gone: 0 }],
      [[12, 13, 14], 'Three people come, one after the other.', { inLine: 3 }],
      [[19, 20, 21], 'The next train takes two of them. Number 3 stays.', { gone: 2 }],
      [[12, 13, 14], 'Number 4 comes, and only has one person in front of them.', { inLine: 4 }],
      [[19, 20, 21], 'The next train takes both.', { gone: 4 }],
    ),
    task: 'Write `WaitingRoom`. `draw()` gives somebody a new pass that nobody can guess. `place(pass)` says how far back they stand: the first one in line is 1, and 0 means “come in”. For a pass that doesn’t exist, it’s a 404. Every second, `PER_SECOND` people are let in, and a quiet hour must not save up places.',
    given: [file('Doors.java', `record Place(String pass, long place) {}

record Ticket(int number) {}

@RestController
class Doors {
  private final WaitingRoom room;
  private final AtomicInteger sold = new AtomicInteger();

  Doors(WaitingRoom room) {
    this.room = room;
  }

  @PostMapping("/room")
  @ResponseStatus(HttpStatus.CREATED)
  Place arrive() {
    String pass = room.draw();
    return new Place(pass, room.place(pass));
  }

  /** The page asks this every few seconds, and moves the little figure forward. */
  @GetMapping("/room/{pass}")
  Place where(@PathVariable String pass) {
    return new Place(pass, room.place(pass));
  }

  @PostMapping("/tickets")
  @ResponseStatus(HttpStatus.CREATED)
  Ticket buy(@RequestHeader("X-Pass") String pass) {
    if (room.place(pass) > 0) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "It isn't your turn yet");
    }
    return new Ticket(sold.incrementAndGet());
  }
}

@Configuration
@EnableScheduling
class Timetable {}
`)],
    starter: `@Component
class WaitingRoom {
  /** That's what the shop can bear. */
  private static final int PER_SECOND = 2;

  /** Somebody new gets a pass. */
  String draw() {
    return "1";
  }

  /** How far back they stand. 0 means: come in. */
  long place(String pass) {
    return 0;
  }

  /** Every second, a few more may enter. */
  void open() {
  }
}
`,
    solution: `@Component
class WaitingRoom {
  /** That's what the shop can bear. */
  private static final int PER_SECOND = 2;

  private final Map<String, Long> numbers = new HashMap<>();
  private long drawn = 0;
  private long letIn = 0;

  /** Somebody new gets a pass. */
  synchronized String draw() {
    String pass = UUID.randomUUID().toString();
    drawn++;
    numbers.put(pass, drawn);
    return pass;
  }

  /** How far back they stand. 0 means: come in. */
  synchronized long place(String pass) {
    Long number = numbers.get(pass);
    if (number == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Nobody has this pass");
    }
    return Math.max(0, number - letIn);
  }

  /** Every second, a few more may enter. */
  @Scheduled(fixedRate = 1000)
  synchronized void open() {
    letIn = Math.min(letIn + PER_SECOND, drawn);
  }
}
`,
    tests: [
      telling('Five people come at once, and the fifth one wants to buy.', asks('The rope holds', ...arrive, buys(5, 403))),
      telling('Five people come. Four seconds later, the fifth one wants to buy.', asks('Everybody gets their turn', ...arrive, ['WAIT 4s'], buys(1, 201), buys(5, 201))),
      { ...telling('Five people come. We look at the places at once, after one second, and after two.', asks('Two get in per second, and the others move up', ...arrive, place(1, 1), place(5, 5), ['WAIT 1s'], place(1, 0), place(2, 0), place(3, 1), place(5, 3), ['WAIT 1s'], place(5, 1))), hereOnly: true },
      telling('For five seconds, nobody comes. Then there are five at once.', asks('A quiet hour saves up nothing', ['WAIT 5s'], ...arrive, buys(5, 403))),
      telling('Somebody makes up a pass: 1.', asks('Nobody can make up a pass', ...arrive, ['GET /room/1', { status: 404 }], ['POST /tickets', { headers: { 'X-Pass': '1' }, status: 404 }], ['GET /room/2', { status: 404 }])),
      telling('Ada and Bo draw a number in the same moment.', { name: 'Nobody shares a place', hereOnly: true, run: t => t.together({
        start: own => own,
        callers: [['Ada', own => own.request('POST', '/room')], ['Bo', own => own.request('POST', '/room')]],
        judge: async (_, own) => { const next = (await own.request('POST', '/room')).body; return next.place === 3 ? null : `the next one after them gets the place ${next.place}, and not 3` },
      }) }),
    ],
    hints: ['You need three fields: a `Map<String, Long>` from the pass to its number, `drawn` and `letIn`.', '`place` is the number minus `letIn`, but never below 0: `Math.max(0, number - letIn)`. If the map doesn’t know the pass, throw a `ResponseStatusException` with `NOT_FOUND`.', '`@Scheduled(fixedRate = 1000)` above `open`, and in it `letIn = Math.min(letIn + PER_SECOND, drawn);`. All three methods are `synchronized`.'],
    takeaway: 'A program that says “please wait” to most people is up. One that lets everybody in is down.',
    used: 'Big ticket shops, vaccination dates, and the release of new game consoles all have such a room. With several copies of the app, both numbers live in Redis, where all of them can see them.',
  },

  'spring-flag': {
    mode: 'write', file: 'Flags.java',
    story: 'The new checkout is ready. The last time something was ready, everybody got it at once, on a Friday at five. On old phones, the button was behind the picture. This time, five percent get it first. If all goes well, it’s twenty on Tuesday. And there’s a switch to turn it off again, without a new version, by somebody who’s standing in a supermarket.',
    learn: [
      'A **feature flag** is an `if` that somebody can change while the program is running. The new code is already there, but asleep. So bringing it out and switching it on are two different things, and switching it off takes a second.',
      'Five percent of whom? Rolling dice at each click won’t do: the page would change between two clicks. The same guest must always get the same answer, so work it out **from their name**: a hash gives each one a number from 0 to 99, for ever. Whoever is below the percentage sees the new one.',
      'That has a nice consequence. At 20 percent, the first five are still among them, as their numbers haven’t changed.',
      '`hashCode()` can be negative, and then `%` is negative too. `Math.floorMod(hash, 100)` always gives a number from 0 to 99.',
      'Put the name of the flag into the hash as well: `(name + ":" + guest).hashCode()`. Otherwise, it’s always the same five percent who get everything that’s unfinished.',
    ],
    example: `@RestController
class Cloakroom {
  /** The theatre has four desks. Whoever brings a coat gets it back at the same one. */
  @GetMapping("/desk/{guest}")
  int desk(@PathVariable String guest) {
    return Math.floorMod(("coats:" + guest).hashCode(), 4) + 1;
  }

  @GetMapping("/broken/{guest}")
  int broken(@PathVariable String guest) {
    return ("coats:" + guest).hashCode() % 4 + 1;
  }
}

// GET /desk/Ada
// GET /desk/Ada
// GET /desk/Bo
// GET /broken/Bo`,
    visual: watch(
      [6, 'The text “coats:Ada” becomes a number. It’s always the same one.', { guest: 'Ada', hash: '…' }],
      [6, 'Divided by four, something from 0 to 3 is left. So Ada goes to the same desk before and after the play.', { hash: '…', desk: '1 to 4' }],
      [6, 'Bo’s hash is negative. floorMod doesn’t mind.', { guest: 'Bo', hash: 'negative', desk: '1 to 4' }],
      [11, 'With %, the rest is negative as well. There’s no such desk.', { desk: '-2 to 1' }],
    ),
    task: 'Repair `Flags`. A guest sees the new thing if they’re in `always`, as those who build it are, or if their number from 0 to 99 is below the percentage. The same guest always gets the same answer. If the percentage grows, nobody loses it again. Two flags hit different people. A flag that nobody has set is off.',
    given: [file('Shop.java', `record Change(int percent, Set<String> always) {}

record Page(String checkout) {}

record Crowd(List<String> guests) {}

@RestController
class Shop {
  private final Flags flags;

  Shop(Flags flags) {
    this.flags = flags;
  }

  @GetMapping("/checkout")
  Page checkout(@RequestParam String guest) {
    return new Page(flags.on("new-checkout", guest) ? "new" : "old");
  }

  @PutMapping("/flags/{name}")
  void set(@PathVariable String name, @RequestBody Change change) {
    flags.set(new Flag(name, change.percent(), change.always()));
  }

  /** Before you turn it on: who of guest-1 to guest-1000 would see it? */
  @GetMapping("/flags/{name}/crowd")
  Crowd crowd(@PathVariable String name) {
    return new Crowd(IntStream.rangeClosed(1, ${CROWD}).mapToObj(n -> "guest-" + n).filter(guest -> flags.on(name, guest)).toList());
  }
}
`)],
    starter: `/** always holds the names of those who see it in any case. */
record Flag(String name, int percent, Set<String> always) {}

@Component
class Flags {
  private final Map<String, Flag> flags = new ConcurrentHashMap<>();

  void set(Flag flag) {
    flags.put(flag.name(), flag);
  }

  boolean on(String name, String guest) {
    Flag flag = flags.get(name);
    return Math.random() * 100 < flag.percent();
  }
}
`,
    solution: `/** always holds the names of those who see it in any case. */
record Flag(String name, int percent, Set<String> always) {}

@Component
class Flags {
  private final Map<String, Flag> flags = new ConcurrentHashMap<>();

  void set(Flag flag) {
    flags.put(flag.name(), flag);
  }

  boolean on(String name, String guest) {
    Flag flag = flags.get(name);
    if (flag == null) {
      return false;
    }
    return flag.always().contains(guest) || number(name, guest) < flag.percent();
  }

  /** Every guest has a number from 0 to 99 for each flag, and keeps it. */
  private int number(String name, String guest) {
    return Math.floorMod((name + ":" + guest).hashCode(), 100);
  }
}
`,
    tests: [
      telling('The switch is at 5 percent. We count among a thousand guests.', asks('Five percent see it', set('new-checkout', 5), about('new-checkout', 5))),
      telling('We ask twice who sees it.', asks('The page doesn’t change between two clicks', set('new-checkout', 20), crowd('new-checkout', (g, kept) => { kept.first = g; return null }), crowd('new-checkout', (g, kept) => (g.join() === kept.first.join() ? null : 'The second time, it’s other guests than the first time.')))),
      telling('From 5 percent, it goes up to 40.', asks('Who has it keeps it', set('new-checkout', 5), crowd('new-checkout', (g, kept) => { kept.few = g; return null }), set('new-checkout', 40), about('new-checkout', 40),
        crowd('new-checkout', (g, kept) => { const lost = kept.few.filter(x => !g.includes(x)); return lost.length ? `${lost[0]} had it at 5 percent, and has lost it at 40.` : null }))),
      telling('Two flags, both at 30 percent.', asks('Two flags hit different people', set('new-checkout', 30), set('dark-mode', 30), crowd('new-checkout', (g, kept) => { kept.one = g; return null }),
        crowd('dark-mode', (g, kept) => { const both = g.filter(x => kept.one.includes(x)).length; return both > 0.8 * g.length ? `${both} of the ${g.length} guests with the second flag have the first one as well. It’s always the same people.` : null }))),
      telling('At 0 percent, only Rosa sees it, who built it. At 100, everybody does.', asks('The builders see it first', set('new-checkout', 0, 'rosa'), saw('rosa', 'new'), saw('ada', 'old'), crowd('new-checkout', g => (g.length ? `At 0 percent, ${g.length} guests still see it.` : null)), set('new-checkout', 100), saw('ada', 'new'), crowd('new-checkout', g => (g.length === CROWD ? null : `At 100 percent, only ${g.length} of ${CROWD} guests see it.`)))),
      telling('Nobody has ever set this flag.', asks('What nobody has switched on is off', saw('ada', 'old'))),
    ],
    hints: ['Away with `Math.random()`. The guest’s number has to come from their name: `(name + ":" + guest).hashCode()`.', 'From the hash to a number from 0 to 99: `Math.floorMod(hash, 100)`. The guest sees the new thing if it’s `< flag.percent()`.', 'If `flags.get(name)` is `null`, the answer is `false`. And before the number counts, look whether `flag.always().contains(guest)`.'],
    takeaway: 'Bring new code out asleep, wake it for a few, and keep your hand on the switch.',
    used: 'At companies like GitHub, most new things are switched on for the people who work there first, then for one percent, and so on. Tools like Unleash or LaunchDarkly do it with exactly this trick: a hash and a percentage. And don’t forget the last step: when everybody has it, take the `if` out again.',
  },
}

export default { lessons }
