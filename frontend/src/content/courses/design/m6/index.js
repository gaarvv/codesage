// Module 6: how big is it? Estimates first, and then real traffic through a drawing.
import { atMost, breaking, fast, working } from '../../../../traffic/goals.js'
import { watch } from '../../../film.js'
import { either } from '../../../language.js'
import { draw, evenings } from '../drawn.js'
import { check, code, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

const TIMES = {
  people: 4400, distance: 40,
  asks: [{ id: 'look', name: 'Look up a train', share: 1, reads: 1 }],
  things: { count: 200_000, skew: 1.1, kb: 1 },
}

const lessons = {
  'design-napkin': {
    mode: 'write', file: either('Estimate.java', 'estimate.js'),
    story: '“We’ll save a photo of every passenger’s ticket”, says the boss. “Will one disk do?” Nobody knows. You take a napkin and a pencil, and two minutes later, everybody does.',
    learn: [
      'Before you draw a system, work out roughly how much is coming. Is it 10, 1,000 or 100,000 requests a second? Each answer needs another drawing.',
      'A day has 86,400 seconds. So a million requests a day are only about 12 a second.',
      'But nobody comes evenly. At rush hour, it’s often three to ten times the average. Plan for that hour, not for the average.',
      'Round up, and only at the end. «And mind `int`: it ends at about 2.1 billion. 50 million people with 100 requests each are more than that. A `long` has room¦If you round after every step, small mistakes add up. `Math.ceil` rounds up».',
    ],
    ...lit(`
class Main {
  public static void main(String[] args) {
    long postcards = 30_000_000; ‹1›
    long perSecond = postcards / 86_400; ‹2›
    long beforeChristmas = postcards * 4 / 86_400; ‹3›
    long kilobytesADay = postcards * 200; ‹4›
    long terabytesAYear = kilobytesADay * 365 / 1_000_000_000; ‹5›

    System.out.println("Postcards a second: " + perSecond); ‹2›
    System.out.println("Before Christmas: " + beforeChristmas); ‹3›
    System.out.println("Terabytes a year: " + terabytesAYear); ‹5›
  }
}
`, `
const postcards = 30_000_000 ‹1›
const perSecond = postcards / 86_400 ‹2›
const beforeChristmas = postcards * 4 / 86_400 ‹3›
const kilobytesADay = postcards * 200 ‹4›
const terabytesAYear = kilobytesADay * 365 / 1_000_000_000 ‹5›

console.log('Postcards a second:', Math.floor(perSecond)) ‹2›
console.log('Before Christmas:', Math.floor(beforeChristmas)) ‹3›
console.log('Terabytes a year:', terabytesAYear) ‹5›
`, on => watch(
      [on(1), 'A shop for postcards sells 30 million of them a day. Is that a lot?', { 'A day': '30 million' }],
      [on(2), 'There are 86,400 seconds in a day. So it’s about 350 a second, and a few servers can do that.', { 'A second': 347 }],
      [on(3), 'Before Christmas, four times as many are sold. That’s what the servers have to be ready for.', { 'Before Christmas': '1,388 a second' }],
      [on(4), 'Each postcard has a photo of 200 KB. That makes 6 billion KB a day, or 6 terabytes.', { 'New a day': '6 TB' }],
      [on(5), 'After a year, that’s more than 2,000 terabytes. No single disk is that big. The photos are the hard part.', { 'After a year': '2,190 TB', answer: 'Many disks' }],
    )),
    task: 'Write `Estimate(people, requestsEach, rush)`: how many people come a day, how many requests each of them sends, and how many times busier rush hour is than the average. Round everything up. `perSecond()` is the average, and `atRushHour()` is what comes at the busiest time. `servers(canDo)` says how many servers it takes at rush hour, if one can do `canDo` requests a second. None of them should be more than 70% busy, and there’s **one more** than that, as one may break. `gigabytes(things, kilobytes, years)` is the room for `things` new things a day, for that many years of 365 days. A gigabyte is 1,000,000 KB.',
    starter: code(`
class Estimate {
  private static final int SECONDS_A_DAY = 86_400;

  private final int people;
  private final int requestsEach;
  private final int rush;

  Estimate(int people, int requestsEach, int rush) {
    this.people = people;
    this.requestsEach = requestsEach;
    this.rush = rush;
  }

  int perSecond() {
    return people * requestsEach / SECONDS_A_DAY;
  }

  // What's missing? And will the numbers always fit?
}
`, `
const SECONDS_A_DAY = 86_400

class Estimate {
  #people
  #requestsEach
  #rush

  constructor(people, requestsEach, rush) {
    this.#people = people
    this.#requestsEach = requestsEach
    this.#rush = rush
  }

  perSecond() {
    return Math.round(this.#people * this.#requestsEach / SECONDS_A_DAY)
  }

  // What's missing? And is it rounded the right way?
}

module.exports = { Estimate }
`),
    solution: code(`
class Estimate {
  private static final long SECONDS_A_DAY = 86_400;
  private static final long KILOBYTES_IN_A_GIGABYTE = 1_000_000;

  private final long people;
  private final long requestsEach;
  private final long rush;

  Estimate(long people, long requestsEach, long rush) {
    this.people = people;
    this.requestsEach = requestsEach;
    this.rush = rush;
  }

  long perSecond() {
    return roundUp(people * requestsEach, SECONDS_A_DAY);
  }

  long atRushHour() {
    return roundUp(people * requestsEach * rush, SECONDS_A_DAY);
  }

  long servers(long canDo) {
    return roundUp(atRushHour() * 100, canDo * 70) + 1;
  }

  long gigabytes(long things, long kilobytes, long years) {
    return roundUp(things * kilobytes * 365 * years, KILOBYTES_IN_A_GIGABYTE);
  }

  private static long roundUp(long amount, long by) {
    return (amount + by - 1) / by;
  }
}
`, `
const SECONDS_A_DAY = 86_400
const KILOBYTES_IN_A_GIGABYTE = 1_000_000

class Estimate {
  #people
  #requestsEach
  #rush

  constructor(people, requestsEach, rush) {
    this.#people = people
    this.#requestsEach = requestsEach
    this.#rush = rush
  }

  perSecond() {
    return Math.ceil(this.#people * this.#requestsEach / SECONDS_A_DAY)
  }

  atRushHour() {
    return Math.ceil(this.#people * this.#requestsEach * this.#rush / SECONDS_A_DAY)
  }

  servers(canDo) {
    return Math.ceil(this.atRushHour() * 100 / (canDo * 70)) + 1
  }

  gigabytes(things, kilobytes, years) {
    return Math.ceil(things * kilobytes * 365 * years / KILOBYTES_IN_A_GIGABYTE)
  }
}

module.exports = { Estimate }
`),
    hints: [
      '«A division of whole numbers cuts off the rest. To round up, write `(amount + by - 1) / by`, or use `Math.ceil` on a `double`¦`Math.ceil` rounds up. Use it on the result, not on the numbers on the way there».',
      '`atRushHour()` is `people * requestsEach * rush / 86,400`. If you use the rounded `perSecond()` for it, you count too many.',
      'A server that can do 1,000 may only get 700. So divide what comes at rush hour by 70% of `canDo`, round up, and add one.',
    ],
    tests: [
      check('Requests a second', async ({ make, assert }) => {
        const shop = await make('Estimate', 2_000_000, 10, 3)
        assert.equal([await shop.perSecond(), await shop.atRushHour()], [232, 695], 'perSecond() and atRushHour(), if 2,000,000 people send 10 requests each, and rush hour is 3 times as busy,')
      }),
      check('It rounds up, but only at the end', async ({ make, assert }) => {
        const small = await make('Estimate', 90_000, 1, 10)
        assert.equal([await small.perSecond(), await small.atRushHour()], [2, 11], 'perSecond() and atRushHour(), if 90,000 people send 1 request each, and rush hour is 10 times as busy,')
        const exact = await make('Estimate', 86_400, 5, 2)
        assert.equal([await exact.perSecond(), await exact.atRushHour()], [5, 10], 'the same for 86,400 people with 5 requests each, and 2 times as busy,')
      }),
      check('Billions of requests fit, too', async ({ make, assert }) => {
        const big = await make('Estimate', 50_000_000, 100, 4)
        assert.equal([await big.perSecond(), await big.atRushHour()], [57_871, 231_482], 'perSecond() and atRushHour(), if 50 million people send 100 requests each, and rush hour is 4 times as busy,')
      }),
      check('Servers, with some room and a spare one', async ({ make, assert }) => {
        const shop = await make('Estimate', 8_640_000, 7, 5)
        assert.equal([await shop.servers(1000), await shop.servers(5000), await shop.servers(2500)], [6, 2, 3], 'servers(1000), servers(5000) and servers(2500), if 3,500 requests a second come at rush hour,')
      }),
      check('Room for everything', async ({ make, assert }) => {
        const shop = await make('Estimate', 1000, 1, 1)
        assert.equal([await shop.gigabytes(3_000_000, 200, 5), await shop.gigabytes(100, 5, 1)], [1_095_000, 1], 'gigabytes(3000000, 200, 5) and gigabytes(100, 5, 1)')
      }),
    ],
    takeaway: 'Two minutes with a napkin tell you which part is going to be hard. Everything else you can keep simple.',
  },

  'design-jam': {
    kind: 'traffic', mode: 'draw',
    story: 'It’s the evening before a holiday, and everyone looks up their train. The page gets slower and slower. “Buy more servers!”, somebody shouts. Will that help?',
    learn: [
      'Every part can do a certain number of requests a second. If more arrive, a line forms, and it grows until people give up.',
      'The part with the longest line is the **bottleneck**. Making any other part stronger changes nothing.',
      'A part is slow before it’s full: from about 80% on, people wait noticeably longer. So plan for some room.',
      'There are two ways out: let the part do more, or give it less to do. A **cache** gives the database less to do, because it remembers answers.',
    ],
    visual: evenings(TIMES,
      [draw('balancer', 'server', 'server', 'database'), 'Each part says how much it can do. At rush hour, 4,400 requests a second arrive.'],
      [draw('balancer', 'server', 'server', 'database'), 'The servers are fine. But the database can do 1,500 a second, and it gets three times as many. That’s the jam.', { at: 40 }],
      [draw('balancer', 'server', 'server', 'server', 'server', 'database'), 'Two more servers don’t help. They only bring more people to the same line.', { at: 40 }],
      [draw('balancer', 'server', 'server', 'database', 'cache'), 'A cache remembers the trains that everyone asks for. Now the database hardly has anything to do.', { at: 40 }]),
    scene: { ...TIMES, people: 2000, asks: [{ ...TIMES.asks[0], work: 2 }] }, shop: ['server', 'copy', 'cache'],
    task: 'This one jams in **two** places. Open the line, find the first jam and take it away. Then look for the next one.',
    starter: draw('balancer', 'server', 'database'),
    solution: draw('balancer', 'server', 'server', 'database', 'cache'),
    hints: [
      'Open the line, and look for the red bubble. It shows where people are waiting.',
      'First it’s the server: 2,000 requests a second arrive, and it can do 1,250. Add another one, and open the line again.',
      'Now the database is the jam. Two copies would be too expensive, but most people ask for the same trains. So add a cache.',
    ],
    tests: [fast(95, 150), working(999), atMost(300)],
    takeaway: 'Find the jam before you buy anything. When it’s gone, look for the next one.',
  },

  'design-turns': {
    mode: 'write', file: either('Balancer.java', 'balancer.js'),
    story: 'Three servers share the work, and one of them has a fever. It still takes every third request, and answers each one with an error. Now a third of the people think that the whole shop is broken.',
    learn: [
      'A load balancer is what people really talk to. It passes each request on to one of the servers, and the simplest way is to take turns.',
      'It also asks every server again and again: are you well? That’s a **health check**. A server that isn’t well gets no more requests.',
      'One bad answer can be bad luck. So most balancers wait for a few in a row before they give up on a server, and one good answer brings it back.',
      'If you skip the sick ones, think of the day when all of them are sick. A loop that looks for a healthy one would never end.',
    ],
    ...lit(`
class TaxiRank {
  private final List<String> taxis = List.of("Ann", "Ben", "Cem"); ‹1›
  private final Set<String> flat = new HashSet<>(); ‹3›
  private int last = -1; ‹1›

  String next() {
    do {
      last = (last + 1) % taxis.size(); ‹2›
    } while (flat.contains(taxis.get(last))); ‹4›
    return taxis.get(last);
  }

  void flatTyre(String taxi) {
    flat.add(taxi); ‹3›
  }
}

class Main {
  public static void main(String[] args) {
    TaxiRank rank = new TaxiRank();
    System.out.println(rank.next() + ", " + rank.next()); ‹1›
    System.out.println(rank.next() + ", " + rank.next()); ‹2›
    rank.flatTyre("Ben"); ‹3›
    System.out.println(rank.next() + ", " + rank.next()); ‹4›
  }
}
`, `
class TaxiRank {
  #taxis = ['Ann', 'Ben', 'Cem'] ‹1›
  #flat = new Set() ‹3›
  #last = -1 ‹1›

  next() {
    do {
      this.#last = (this.#last + 1) % this.#taxis.length ‹2›
    } while (this.#flat.has(this.#taxis[this.#last])) ‹4›
    return this.#taxis[this.#last]
  }

  flatTyre(taxi) {
    this.#flat.add(taxi) ‹3›
  }
}

const rank = new TaxiRank()
console.log(rank.next(), rank.next()) ‹1›
console.log(rank.next(), rank.next()) ‹2›
rank.flatTyre('Ben') ‹3›
console.log(rank.next(), rank.next()) ‹4›
`, on => watch(
      [on(1), 'Three taxis take turns. The rank only remembers who was last.', { last: 'Ben', 'Out so far': 'Ann, Ben' }],
      [on(2), 'After the end of the list comes the beginning. That’s what the `%` is for.', { last: 'Ann', 'Out so far': 'Ann, Ben, Cem, Ann' }],
      [on(3), 'Ben has a flat tyre. He stays on the list, as he’ll be back tomorrow.', { flat: 'Ben' }],
      [on(4), 'Now it would be his turn. The loop goes one further, so Cem gets it, and then Ann.', { last: 'Ann', 'Out so far': 'Ann, Ben, Cem, Ann, Cem, Ann' }],
    )),
    task: 'Write `Balancer(servers)`, which gets a list of names. `next()` says who gets the next request: the servers take turns, in the order of the list. After every health check, somebody calls `worked(server)` or `failed(server)`. A server that has failed **three times in a row** is sick, and `next()` skips it until it has worked once. If all of them are sick, `next()` is an error. Many requests come at the same moment, and each still has to get its own turn.',
    starter: code(`
class Balancer {
  private final List<String> servers;

  Balancer(List<String> servers) {
    this.servers = servers;
  }

  String next() {
    return servers.get(0);
  }

  void worked(String server) {
  }

  void failed(String server) {
  }
}
`, `
class Balancer {
  #servers

  constructor(servers) {
    this.#servers = servers
  }

  next() {
    return this.#servers[0]
  }

  worked(server) {
  }

  failed(server) {
  }
}

module.exports = { Balancer }
`),
    solution: code(`
class Balancer {
  private static final int SICK = 3;

  private final List<String> servers;
  private final Map<String, Integer> failures = new HashMap<>();
  private int last = -1;

  Balancer(List<String> servers) {
    this.servers = List.copyOf(servers);
  }

  synchronized String next() {
    for (int i = 0; i < servers.size(); i++) {
      last = (last + 1) % servers.size();
      if (isWell(servers.get(last))) {
        return servers.get(last);
      }
    }
    throw new IllegalStateException("No server is well");
  }

  synchronized void worked(String server) {
    failures.remove(server);
  }

  synchronized void failed(String server) {
    failures.merge(server, 1, Integer::sum);
  }

  private boolean isWell(String server) {
    return failures.getOrDefault(server, 0) < SICK;
  }
}
`, `
const SICK = 3

class Balancer {
  #servers
  #failures = new Map()
  #last = -1

  constructor(servers) {
    this.#servers = [...servers]
  }

  next() {
    for (let i = 0; i < this.#servers.length; i++) {
      this.#last = (this.#last + 1) % this.#servers.length
      const server = this.#servers[this.#last]
      if (this.#isWell(server)) return server
    }
    throw new Error('No server is well')
  }

  worked(server) {
    this.#failures.delete(server)
  }

  failed(server) {
    this.#failures.set(server, (this.#failures.get(server) ?? 0) + 1)
  }

  #isWell(server) {
    return (this.#failures.get(server) ?? 0) < SICK
  }
}

module.exports = { Balancer }
`),
    hints: [
      'Remember two things: who was last, and how often in a row each server has failed. `worked` sets that number back to zero.',
      'Go around the list once at most. If you’ve passed all of them and nobody is well, it’s an error.',
      '«Two requests at once must not both read the same `last`. `synchronized` on the methods takes care of it, just like with the seats in module 4¦Keep `await` out of `next()`. Then nobody can come in between, just like with the seats in module 4».',
    ],
    tests: [
      check('They take turns', async ({ make, assert }) => {
        const balancer = await make('Balancer', ['A', 'B', 'C'])
        const seen = []
        for (let i = 0; i < 7; i++) seen.push(await balancer.next())
        assert.equal(seen.join(' '), 'A B C A B C A', 'who gets seven requests, if there are A, B and C,')
      }),
      check('A sick one is skipped, and nobody else loses a turn', async ({ make, assert }) => {
        const balancer = await make('Balancer', ['A', 'B', 'C'])
        const seen = [await balancer.next()]
        for (let i = 0; i < 3; i++) await balancer.failed('B')
        for (let i = 0; i < 4; i++) seen.push(await balancer.next())
        assert.equal(seen.join(' '), 'A C A C A', 'who gets five requests, if B gets sick after the first one,')
      }),
      check('One bad answer isn’t enough', async ({ make, assert }) => {
        const balancer = await make('Balancer', ['A', 'B'])
        for (const how of ['failed', 'failed', 'worked', 'failed', 'failed']) await balancer[how]('B')
        assert.equal([await balancer.next(), await balancer.next()].join(' '), 'A B', 'who gets two requests, if B failed twice, worked, and failed twice again,')
      }),
      check('Whoever is well again gets work again', async ({ make, assert }) => {
        const balancer = await make('Balancer', ['A', 'B'])
        for (let i = 0; i < 5; i++) await balancer.failed('A')
        const seen = [await balancer.next(), await balancer.next()]
        await balancer.worked('A')
        seen.push(await balancer.next(), await balancer.next())
        assert.equal(seen.join(' '), 'B B A B', 'who gets four requests, if A is sick for the first two,')
      }),
      check('If all are sick, it says so', async ({ make, refusal, assert }) => {
        const balancer = await make('Balancer', ['A', 'B'])
        for (let i = 0; i < 3; i++) { await balancer.failed('A'); await balancer.failed('B') }
        await refusal(() => balancer.next(), 'A request while all servers are sick')
        await balancer.worked('B')
        assert.equal(await balancer.next(), 'B', 'who gets the next request, once B is well,')
      }),
      check('Two requests at the same moment', t => t.together({
        start: ({ make }) => make('Balancer', ['A', 'B', 'C']),
        callers: [['Ann', b => b.next()], ['Ben', b => b.next()]],
        judge: async (results, balancer) => {
          const both = results.map(r => r.value).sort().join(' and ')
          if (both !== 'A and B') return `The first two requests should go to A and B, but went to ${both}.`
          const third = await balancer.next()
          if (third !== 'C') return `The third request should go to C, but went to ${third}.`
        },
      })),
    ],
    takeaway: 'A balancer shares the work, and notices who’s sick. That’s why one broken server is no reason to get up at night.',
  },

  'design-slowest': {
    mode: 'write', file: either('Answers.java', 'answers.js'),
    story: '“The average is 80 ms”, says the report. “Everything is fine.” But every day, people write that the shop is terribly slow. Both are telling the truth.',
    learn: [
      'An average hides the bad ones. If 19 answers take 20 ms and one takes two seconds, the average is about 120 ms. Nobody has ever waited that long.',
      'So sort all times, and look at the one at position 95 of 100. That’s the **95th percentile**, or p95: 95 of 100 answers were at least that fast.',
      'One in twenty sounds like very few. But a page often needs 20 answers, and then more than half of all pages have a slow one.',
      'Two percentiles can’t be put together. To know the p95 of two servers, you need all the times of both.',
    ],
    ...lit(`
class Main {
  public static void main(String[] args) {
    List<Integer> minutes = new ArrayList<>(List.of(2, 3, 1, 22, 2, 2, 1, 3, 2, 2)); ‹1›

    int sum = 0;
    for (int m : minutes) {
      sum += m; ‹2›
    }
    System.out.println("Average: " + sum / minutes.size()); ‹2›

    Collections.sort(minutes); ‹3›
    System.out.println("5 of 10 waited at most " + minutes.get(5 - 1)); ‹4›
    System.out.println("9 of 10 waited at most " + minutes.get(9 - 1)); ‹4›
    System.out.println("The longest: " + minutes.get(10 - 1)); ‹5›
  }
}
`, `
const minutes = [2, 3, 1, 22, 2, 2, 1, 3, 2, 2] ‹1›

let sum = 0
for (const m of minutes) sum += m ‹2›
console.log('Average:', sum / minutes.length) ‹2›

minutes.sort((a, b) => a - b) ‹3›
console.log('5 of 10 waited at most', minutes[5 - 1]) ‹4›
console.log('9 of 10 waited at most', minutes[9 - 1]) ‹4›
console.log('The longest:', minutes[10 - 1]) ‹5›
`, on => watch(
      [on(1), 'Ten people waited at the bakery. This is how many minutes it took each of them.', { minutes: '2 3 1 22 2 2 1 3 2 2' }],
      [on(2), 'The average is 4 minutes. But look at the list: not a single person waited 4 minutes.', { average: 4 }],
      [on(3), 'Sorted, it’s much easier to see what went on.', { minutes: '1 1 2 2 2 2 2 3 3 22' }],
      [on(4), 'Half of them waited 2 minutes at most, and 9 of 10 waited 3 at most. That’s a good bakery.', { '5 of 10': 2, '9 of 10': 3 }],
      [on(5), 'And one of them waited 22 minutes. That’s the one who tells everybody about it.', { 'the longest': 22 }],
    )),
    task: 'Write `Answers`. `add(ms)` remembers how long one answer took. `average()` is the average, cut off to a whole number. `within(share)` says within how many ms `share` of 100 answers came: `within(95)` is the smallest time that at least 95% of them kept to. `with(other)` gives **new** `Answers` that have the times of both, and changes neither. If there are no times yet, everything is 0.',
    starter: code(`
class Answers {
  private final List<Integer> times = new ArrayList<>();

  void add(int ms) {
    times.add(ms);
  }

  int average() {
    return 0;
  }

  int within(int share) {
    return average();
  }

  Answers with(Answers other) {
    return this;
  }
}
`, `
class Answers {
  #times = []

  add(ms) {
    this.#times.push(ms)
  }

  average() {
    return 0
  }

  within(share) {
    return this.average()
  }

  with(other) {
    return this
  }
}

module.exports = { Answers }
`),
    solution: code(`
class Answers {
  private final List<Integer> times = new ArrayList<>();

  void add(int ms) {
    times.add(ms);
  }

  int average() {
    if (times.isEmpty()) {
      return 0;
    }
    long sum = 0;
    for (int ms : times) {
      sum += ms;
    }
    return (int) (sum / times.size());
  }

  int within(int share) {
    if (times.isEmpty()) {
      return 0;
    }
    List<Integer> sorted = new ArrayList<>(times);
    Collections.sort(sorted);
    int place = (share * sorted.size() + 99) / 100;
    return sorted.get(place - 1);
  }

  Answers with(Answers other) {
    Answers both = new Answers();
    both.times.addAll(times);
    both.times.addAll(other.times);
    return both;
  }
}
`, `
class Answers {
  #times = []

  add(ms) {
    this.#times.push(ms)
  }

  average() {
    if (!this.#times.length) return 0
    const sum = this.#times.reduce((a, b) => a + b, 0)
    return Math.floor(sum / this.#times.length)
  }

  within(share) {
    if (!this.#times.length) return 0
    const sorted = this.#times.toSorted((a, b) => a - b)
    const place = Math.ceil(share * sorted.length / 100)
    return sorted[place - 1]
  }

  with(other) {
    const both = new Answers()
    both.#times = [...this.#times, ...other.#times]
    return both
  }
}

module.exports = { Answers }
`),
    hints: [
      'Sort a copy of the times. «`Collections.sort` changes the list itself¦And mind that `sort()` without anything compares words: it puts 100 before 20. It needs `(a, b) => a - b`».',
      'With 20 times, 95 of 100 are 19 of them. So the answer is at place 19, and a list begins to count at 0. If the place isn’t a whole number, round it up.',
      '`with` makes new `Answers` and puts the times of both into them. «A class can read the private fields of another object of the same class¦A class can read the `#times` of another object of the same class».',
    ],
    tests: [
      check('The average, and why it isn’t enough', async ({ make, assert }) => {
        const answers = await make('Answers')
        for (let i = 0; i < 18; i++) await answers.add(20)
        await answers.add(1000); await answers.add(2000)
        assert.equal([await answers.average(), await answers.within(50), await answers.within(90), await answers.within(95), await answers.within(100)], [168, 20, 20, 1000, 2000], 'average(), within(50), within(90), within(95) and within(100) for 18 times 20 ms, 1,000 ms and 2,000 ms')
      }),
      check('The order in which they came doesn’t matter', async ({ make, assert }) => {
        const answers = await make('Answers')
        for (const ms of [100, 20, 3, 1000, 9]) await answers.add(ms)
        assert.equal([await answers.within(20), await answers.within(40), await answers.within(60), await answers.within(80)], [3, 9, 20, 100], 'within(20), within(40), within(60) and within(80) for 100, 20, 3, 1,000 and 9 ms')
      }),
      check('A share that doesn’t come out even', async ({ make, assert }) => {
        const answers = await make('Answers')
        for (const ms of [10, 20, 30]) await answers.add(ms)
        assert.equal([await answers.within(1), await answers.within(34), await answers.within(66), await answers.within(67), await answers.within(99)], [10, 20, 20, 30, 30], 'within(1), within(34), within(66), within(67) and within(99) for 10, 20 and 30 ms')
      }),
      check('More times can come later', async ({ make, assert }) => {
        const answers = await make('Answers')
        const seen = [await answers.within(95), await answers.average()]
        await answers.add(50); seen.push(await answers.within(95))
        await answers.add(10); seen.push(await answers.within(50), await answers.average())
        assert.equal(seen, [0, 0, 50, 10, 30], 'within(95) and average() at first, within(95) after 50 ms, and within(50) and average() after another 10 ms')
      }),
      check('Two servers together', async ({ make, assert }) => {
        const [quick, slow] = [await make('Answers'), await make('Answers')]
        for (let i = 0; i < 98; i++) await quick.add(10)
        for (let i = 0; i < 2; i++) await slow.add(900)
        const both = await quick.with(slow)
        assert.equal([await both.within(95), await both.within(99), await both.average()], [10, 900, 27], 'within(95), within(99) and average() of a server with 98 times 10 ms and one with 2 times 900 ms')
        await both.add(5000)
        assert.equal([await quick.within(100), await slow.within(100)], [10, 900], 'within(100) of the two servers themselves')
      }),
    ],
    takeaway: 'Never trust an average alone. Look at the slowest one in a hundred, because that’s who’s about to leave.',
  },

  'design-spare': {
    kind: 'traffic', mode: 'draw',
    story: 'At 19:35, a server at the ticket shop dies. It was the only one. Until somebody drives over and restarts it, nobody in the whole country can buy a ticket.',
    learn: [
      'Every machine breaks at some point. With one machine that’s once in a few years. With a thousand of them, it’s every day.',
      'A part that everything depends on, and that exists only once, is a **single point of failure**.',
      'Two servers need a **load balancer** in front: it notices when one of them is gone. And each must have enough room to carry everyone alone.',
      'A **copy** of the database takes over when the database dies. That takes a few seconds, and until then nothing can be saved.',
    ],
    visual: evenings(undefined,
      [draw('server', 'database'), 'One server, one database. On a good evening, that’s enough.', { at: 40 }],
      [draw('server', 'database'), 'At 19:35 the server dies, and it takes the whole shop with it.', { at: 42, broken: 'server-1' }],
      [draw('server', 'database', 'server', 'balancer'), 'With a balancer and a second server, the shop goes on. The other one takes over all the work.', { at: 42, broken: 'server-1' }],
      [draw('server', 'database', 'server', 'balancer'), 'But the database is still alone. If that one dies, two healthy servers have nothing to tell anybody.', { at: 42, broken: 'database-1' }]),
    scene: {
      people: 1300, distance: 40,
      asks: [{ id: 'look', name: 'Look for a trip', share: 0.93, reads: 1 }, { id: 'buy', name: 'Buy a ticket', share: 0.07, writes: 1 }],
      things: { count: 50_000, skew: 0.9, kb: 1 },
    },
    shop: ['balancer', 'server', 'copy', 'cache'],
    task: 'Change the shop so that it survives **any** broken machine: first a server, then the database. You can break things yourself, too.',
    starter: draw('server', 'database'),
    solution: draw('server', 'database', 'server', 'balancer', 'copy'),
    hints: [
      'Which parts exist only once? Each of them needs a second one.',
      'People know only one address. So a second server is no use without a load balancer that sends them there.',
      'A cache doesn’t save the shop: when the database dies, nobody can buy a ticket. A copy of the database takes over its work.',
    ],
    tests: [breaking('server'), breaking('database', { of: 985 }), fast(95, 150), atMost(350)],
    takeaway: 'For each part, ask: what if this one is gone? If the answer is “everything stops”, it needs a second one.',
  },

  'design-closer': {
    kind: 'traffic', mode: 'draw',
    story: 'The holiday page shows large pictures of mountains and beaches. People far away complain: every picture takes ages. Yet the servers do nothing wrong.',
    learn: [
      'Light needs time, too. To the other side of the world and back, a request travels for more than 150 ms, however fast your server is.',
      'So bring the files closer. A **CDN** has machines in many cities, and keeps your pictures, styles and scripts there.',
      'Only what’s the same for everybody belongs there. Your own tickets still come from the server.',
      'It also takes work off your servers: the biggest and most frequent files never reach them.',
    ],
    visual: evenings(undefined,
      [draw('balancer', 'server', 'server', 'server', 'database'), 'Most requests are for pictures. All of them travel around the world, and keep three servers busy.', { at: 40 }],
      [draw('balancer', 'server', 'server', 'server', 'database', 'cdn'), 'A CDN sits next to the people. Pictures come from there, and the servers have almost nothing left to do.', { at: 40 }]),
    scene: {
      people: 5200, distance: 160,
      asks: [{ id: 'picture', name: 'See a picture', share: 0.85, file: true }, { id: 'page', name: 'Open a page', share: 0.15, reads: 1 }],
      things: { count: 5000, skew: 1, kb: 20 },
    },
    shop: ['server', 'cache', 'copy', 'cdn'],
    task: 'Half of all answers should come within **50 ms**, though people are 160 ms away. And it has to get cheaper: at most $300 a month.',
    starter: draw('balancer', 'server', 'server', 'server', 'database'),
    solution: draw('balancer', 'server', 'server', 'database', 'cdn'),
    hints: [
      'No server is fast enough here: the way there and back alone takes 160 ms. So the answer has to come from somewhere closer.',
      'Add a CDN. Then look at how busy the servers still are.',
      'With the CDN, three servers are too many. Tap one of them, and take it out.',
    ],
    tests: [fast(50, 50), working(999), breaking('server'), atMost(300)],
    takeaway: 'The fastest request is the one that doesn’t have to travel. Files that are the same for everybody belong close to people.',
  },
}

export default { lessons, build, test }
