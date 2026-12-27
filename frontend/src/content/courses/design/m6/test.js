// The test of module 6: estimates, jams, and what happens when something breaks.
import { atMost, breaking, fast, needed, working } from '../../../../traffic/goals.js'
import { ask } from '../../../checks.js'
import { either } from '../../../language.js'
import { draw } from '../drawn.js'
import { check, code } from '../parts.js'

/** A few people look, but most of them write. No cache helps with that. */
const CONCERT = {
  people: 2400, distance: 40,
  asks: [{ id: 'buy', name: 'Reserve a seat', share: 0.7, writes: 1 }, { id: 'look', name: 'Look at the hall', share: 0.3, reads: 1 }],
  things: { count: 30_000, skew: 0.8, kb: 1 },
}
const LIBRARY = {
  people: 3200, distance: 40,
  asks: [{ id: 'search', name: 'Look up a book', share: 0.92, reads: 1 }, { id: 'borrow', name: 'Borrow a book', share: 0.08, writes: 1 }],
  things: { count: 300_000, skew: 1.1, kb: 1 },
}

export default {
  questions: [
    ask('A million requests a day. About how many is that a second, on average?',
      ['12', '120', '1,200', '12,000'],
      'A day has 86,400 seconds. If you round that to 100,000, it’s easy to do in your head: a million a day are about ten a second.'),
    ask('You have the average number of requests a second. Why isn’t it enough to plan the servers?',
      ['At rush hour, it’s several times as many', 'The average is always too high', 'Servers don’t work at night', 'Requests can’t be counted exactly'],
      'People come after work, before Christmas, or when something is on the news. If you plan for the average, it breaks just when everybody is there.'),
    ask('The servers are 40% busy, and the database is 100% busy. You add two servers. What happens?',
      ['Nothing gets better', 'Everything is twice as fast', 'The database gets less to do', 'Half of the requests get faster'],
      'The database is the bottleneck. More servers only bring more people to the same line.'),
    ask('You’ve taken the jam at the database away, and it’s still too slow. What do you do now?',
      ['Look where the next jam is', 'Make the database even stronger', 'Undo it, as it didn’t help', 'Add one of everything'],
      'The second jam was there all the time. The first one was only hiding it.'),
    ask('A server is 95% busy. Why is that a problem, although it isn’t full?',
      ['Requests come unevenly, so lines form again and again', 'It gets too hot', 'The last 5% belong to the database', 'It isn’t a problem'],
      'Requests don’t come one after the other like on a string. From about 80% on, there’s often no place free when somebody comes.'),
    ask('The average answer takes 80 ms. What do you know about the slowest ones?',
      ['Nothing', 'They take 160 ms at most', 'They’re rare', 'They take about 95 ms'],
      'An average says nothing about how far the times are apart. For that, you need percentiles.'),
    ask('The 95th percentile is 300 ms. What does that mean?',
      ['95 of 100 answers took 300 ms or less', 'An answer takes 300 ms on average', '95 answers took exactly 300 ms', '5 of 100 answers took less than 300 ms'],
      'Sort all answers from fast to slow, and look at place 95 of 100. The five after it are slower.'),
    ask('Server A has a p95 of 100 ms, and server B one of 300 ms. What’s the p95 of both together?',
      ['You can’t tell from these two numbers', '200 ms', '300 ms', '400 ms'],
      'It depends on how many answers each of them gave, and on how slow they were. You need all the times, or counts of them.'),
    ask('What’s a single point of failure?',
      ['A part that exists once, and that everything needs', 'A server that breaks once a year', 'A mistake in a single line of code', 'The first request that fails'],
      'If it breaks, everything stops, no matter how many there are of everything else.'),
    ask('Two servers carry the work, and each of them is 70% busy. What happens when one breaks?',
      ['The other one gets 140%, and it jams', 'The other one takes over, and all is well', 'Half of the people wait until it’s repaired', 'The balancer does the work'],
      'A spare server only helps if it has enough room. With two of them, neither may be more than half busy.'),
    ask('How does a load balancer know that a server is sick?',
      ['It asks it again and again, and counts bad answers', 'The server says goodbye before it breaks', 'It looks at the price', 'People report it'],
      'That’s the health check. After a few bad answers in a row, the server gets nothing more to do.'),
    ask('Which of these belongs into a CDN?',
      ['The logo of the shop', 'Your basket', 'How many seats are left', 'Your bill'],
      'It’s the same for everybody, and it hardly ever changes. The others are different for each person or each second.'),
    ask('Your server answers within 5 ms. For somebody on the other side of the world, it still takes 200 ms. What helps?',
      ['An answer from a place closer to them', 'A stronger server', 'A second database', 'Less code'],
      'The time is lost on the way, not at the server. Only a shorter way helps.'),
    ask('You save 1 million photos a day, of 1 MB each. About how much is that in a year?',
      ['365 terabytes', '365 gigabytes', '36 terabytes', '3,650 terabytes'],
      'A million megabytes are a terabyte. That’s one a day, and there are 365 days.'),
  ],
  tasks: [
    {
      name: 'Watching the platforms', file: either('Cameras.java', 'cameras.js'),
      task: 'The railway wants to film its platforms. Write `Cameras(cameras, picturesPerMinute, kilobytes)`: every camera takes that many pictures a minute, and each has that many KB. `megabytesPerSecond()` is what arrives from all of them. `terabytes(days)` is the room for that many days. `disks(days, terabytesPerDisk)` says how many disks that takes, if everything is saved **twice**. Round everything up, but only at the end. A megabyte is 1,000 KB, and a terabyte is 1,000,000,000 KB.',
      starter: code(`
class Cameras {
  Cameras(int cameras, int picturesPerMinute, int kilobytes) {
  }

  int megabytesPerSecond() {
    return 0;
  }

  int terabytes(int days) {
    return 0;
  }

  int disks(int days, int terabytesPerDisk) {
    return 0;
  }
}
`, `
class Cameras {
  constructor(cameras, picturesPerMinute, kilobytes) {
  }

  megabytesPerSecond() {
    return 0
  }

  terabytes(days) {
    return 0
  }

  disks(days, terabytesPerDisk) {
    return 0
  }
}

module.exports = { Cameras }
`),
      solution: code(`
class Cameras {
  private static final long MINUTES_A_DAY = 24 * 60;
  private static final long MEGABYTE = 1_000;
  private static final long TERABYTE = 1_000_000_000;

  private final long kilobytesAMinute;

  Cameras(int cameras, int picturesPerMinute, int kilobytes) {
    this.kilobytesAMinute = (long) cameras * picturesPerMinute * kilobytes;
  }

  long megabytesPerSecond() {
    return roundUp(kilobytesAMinute, 60 * MEGABYTE);
  }

  long terabytes(int days) {
    return roundUp(kilobytes(days), TERABYTE);
  }

  long disks(int days, int terabytesPerDisk) {
    return roundUp(2 * kilobytes(days), terabytesPerDisk * TERABYTE);
  }

  private long kilobytes(int days) {
    return kilobytesAMinute * MINUTES_A_DAY * days;
  }

  private static long roundUp(long amount, long by) {
    return (amount + by - 1) / by;
  }
}
`, `
const MINUTES_A_DAY = 24 * 60
const MEGABYTE = 1_000
const TERABYTE = 1_000_000_000

class Cameras {
  #kilobytesAMinute

  constructor(cameras, picturesPerMinute, kilobytes) {
    this.#kilobytesAMinute = cameras * picturesPerMinute * kilobytes
  }

  megabytesPerSecond() {
    return Math.ceil(this.#kilobytesAMinute / (60 * MEGABYTE))
  }

  terabytes(days) {
    return Math.ceil(this.#kilobytes(days) / TERABYTE)
  }

  disks(days, terabytesPerDisk) {
    return Math.ceil(2 * this.#kilobytes(days) / (terabytesPerDisk * TERABYTE))
  }

  #kilobytes(days) {
    return this.#kilobytesAMinute * MINUTES_A_DAY * days
  }
}

module.exports = { Cameras }
`),
      tests: [
        check('What arrives every second', async ({ make, assert }) => {
          const [big, small] = [await make('Cameras', 2000, 600, 100), await make('Cameras', 3, 10, 100)]
          assert.equal([await big.megabytesPerSecond(), await small.megabytesPerSecond()], [2000, 1], 'megabytesPerSecond() for 2,000 cameras with 600 pictures a minute, and for 3 with 10, all of 100 KB,')
        }),
        check('Room for a few days', async ({ make, assert }) => {
          const [big, small] = [await make('Cameras', 2000, 600, 100), await make('Cameras', 3, 10, 100)]
          assert.equal([await big.terabytes(1), await big.terabytes(30), await small.terabytes(30)], [173, 5184, 1], 'terabytes(1) and terabytes(30) for 2,000 cameras with 600 pictures a minute, and terabytes(30) for 3 with 10, all of 100 KB,')
        }),
        check('Enough disks for two copies', async ({ make, assert }) => {
          const big = await make('Cameras', 2000, 600, 100)
          assert.equal([await big.disks(30, 20), await big.disks(1, 100), await big.disks(1, 400)], [519, 4, 1], 'disks(30, 20), disks(1, 100) and disks(1, 400)')
        }),
      ],
    },
    {
      name: 'Who has the least to do?', file: either('LeastBusy.java', 'least-busy.js'),
      task: 'Taking turns is unfair if some requests take much longer than others. Write `LeastBusy(servers)`, which gets a list of names. `next()` gives the server that’s working on the fewest requests right now. If there are several, it’s the first of them in the list. `done(server)` says that a server has finished one. If it wasn’t working on any, that’s an error. `busy(server)` says how many it’s working on. That also has to be right if two requests come at the same moment.',
      starter: code(`
class LeastBusy {
  LeastBusy(List<String> servers) {
  }
}
`, `
class LeastBusy {
  constructor(servers) {
  }
}

module.exports = { LeastBusy }
`),
      solution: code(`
class LeastBusy {
  private final Map<String, Integer> open = new LinkedHashMap<>();

  LeastBusy(List<String> servers) {
    for (String server : servers) {
      open.put(server, 0);
    }
  }

  synchronized String next() {
    String best = null;
    for (String server : open.keySet()) {
      if (best == null || open.get(server) < open.get(best)) {
        best = server;
      }
    }
    open.merge(best, 1, Integer::sum);
    return best;
  }

  synchronized void done(String server) {
    if (busy(server) == 0) {
      throw new IllegalStateException(server + " isn't working on anything");
    }
    open.merge(server, -1, Integer::sum);
  }

  synchronized int busy(String server) {
    return open.getOrDefault(server, 0);
  }
}
`, `
class LeastBusy {
  #open = new Map()

  constructor(servers) {
    for (const server of servers) this.#open.set(server, 0)
  }

  next() {
    let best
    for (const [server, count] of this.#open) {
      if (best === undefined || count < this.#open.get(best)) best = server
    }
    this.#open.set(best, this.#open.get(best) + 1)
    return best
  }

  done(server) {
    if (this.busy(server) === 0) throw new Error(\`\${server} isn't working on anything\`)
    this.#open.set(server, this.#open.get(server) - 1)
  }

  busy(server) {
    return this.#open.get(server) ?? 0
  }
}

module.exports = { LeastBusy }
`),
      tests: [
        check('The one with the least to do is next', async ({ make, assert }) => {
          const balancer = await make('LeastBusy', ['A', 'B', 'C'])
          const seen = []
          for (let i = 0; i < 4; i++) seen.push(await balancer.next())
          await balancer.done('C')
          seen.push(await balancer.next(), await balancer.next(), await balancer.next())
          assert.equal(seen.join(' '), 'A B C A C B C', 'who gets seven requests, if C is done with one after the fourth,')
          assert.equal([await balancer.busy('A'), await balancer.busy('B'), await balancer.busy('C')], [2, 2, 2], 'how many each of them is working on after that')
        }),
        check('Nobody can finish what they don’t have', async ({ make, refusal, assert }) => {
          const balancer = await make('LeastBusy', ['A', 'B'])
          await refusal(() => balancer.done('A'), 'done() for a server without a request')
          await balancer.next()
          await balancer.done('A')
          await refusal(() => balancer.done('A'), 'done() twice for one request')
          assert.equal([await balancer.busy('A'), await balancer.next()], [0, 'A'], 'what A is working on, and who’s next,')
        }),
        check('Two requests at the same moment', t => t.together({
          start: ({ make }) => make('LeastBusy', ['A', 'B']),
          callers: [['Ann', b => b.next()], ['Ben', b => b.next()]],
          judge: async (results, balancer) => {
            const both = results.map(r => r.value).sort().join(' and ')
            if (both !== 'A and B') return `The two requests should go to A and B, but went to ${both}.`
            const busy = [await balancer.busy('A'), await balancer.busy('B')].join(' and ')
            if (busy !== '1 and 1') return `A and B should each be working on 1 request, but it’s ${busy}.`
          },
        })),
      ],
    },
    {
      kind: 'traffic', name: 'The concert everybody wants to see',
      task: 'At seven, the tickets for a big concert go on sale. Most people don’t look around, they reserve a seat at once. Find out what jams, and what helps against it.',
      scene: CONCERT, shop: ['server', 'cache', 'copy', 'cdn'],
      starter: draw('balancer', 'server', 'server', 'database'),
      solution: draw('balancer', 'server', 'server', ['database', { size: 2 }]),
      tests: [fast(95, 150), working(999), atMost(400)],
    },
    {
      kind: 'traffic', name: 'Somebody bought too much',
      task: 'This library has far more machines than it needs. Make it much cheaper, without anybody noticing.',
      scene: LIBRARY, shop: ['server', 'cache', 'copy', 'cdn'],
      starter: draw('balancer', 'server', 'server', 'server', 'server', 'server', ['database', { size: 4 }], 'copy', 'cdn'),
      solution: draw('balancer', 'server', 'server', 'server', 'database', 'cache'),
      tests: [fast(95, 150), working(999), breaking('server'), needed(), atMost(360)],
    },
  ],
}
