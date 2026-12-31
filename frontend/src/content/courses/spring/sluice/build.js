// The build of module 10: a rate limiter, written tests first. The learner's tests run against gates of ours, one that's
// right and many with a mistake in them. Their own gates are asked by a judge who can turn the clock.
import { asks, careful, step, telling, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { catches, passes } from '../trust.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const JUDGE = {
  ...file('Judge.java', `// Only for the checks: a clock that you can turn, a pager that remembers, and gates with any rule.
@Component
@Primary
class HandWatch implements Watch {
  private final AtomicLong now = new AtomicLong(1_200_000_000L);

  @Override
  public long millis() {
    return now.get();
  }

  void forward(long millis) {
    now.addAndGet(millis);
  }
}

@Component
@Primary
class Bell implements Pager {
  final List<String> rings = new CopyOnWriteArrayList<>();
  volatile boolean broken;

  @Override
  public void ring(String text) {
    if (broken) {
      throw new IllegalStateException("No signal");
    }
    rings.add(text);
  }
}

@RestController
@RequestMapping("/judge")
class Judge {
  private final HandWatch watch;
  private final Bell bell;
  private volatile Limiter gate;

  Judge(HandWatch watch, Bell bell) {
    this.watch = watch;
    this.bell = bell;
  }

  @PostMapping("/gate/{kind}/{limit}/{millis}")
  void build(@PathVariable String kind, @PathVariable int limit, @PathVariable long millis) {
    Rule rule = new Rule(limit, Duration.ofMillis(millis));
    gate = switch (kind) {
      case "fixed" -> new FixedWindow(rule, watch);
      case "sliding" -> new SlidingWindow(rule, watch);
      default -> new TokenBucket(rule, watch);
    };
  }

  @PostMapping("/ask/{visitor}/{cost}")
  Verdict ask(@PathVariable String visitor, @PathVariable int cost) {
    return gate.ask(visitor, cost);
  }

  @PostMapping("/forget")
  int forget() {
    gate.forget();
    return gate.remembers();
  }

  @GetMapping("/remembers")
  int remembers() {
    return gate.remembers();
  }

  @PostMapping("/clock/{millis}")
  void forward(@PathVariable long millis) {
    watch.forward(millis);
  }

  @GetMapping("/rings")
  List<String> rings() {
    return bell.rings;
  }

  @PostMapping("/bell/break")
  void breakBell() {
    bell.broken = true;
  }

  @ExceptionHandler(IllegalArgumentException.class)
  ResponseEntity<String> never(IllegalArgumentException e) {
    return ResponseEntity.badRequest().body(e.getMessage());
  }
}
`), forChecks: true }

// ---- The learner's tests, against code of ours ----
/** One of our files with a mistake in it. */
const wrong = (name, ...changes) => {
  let code = SOLUTION[name]
  for (const [from, to] of changes) { if (!code.includes(from)) throw new Error(`${name} has no ${from}`); code = code.replace(from, to) }
  return { [name]: code }
}
/** What the tests of one class have to do: agree with the right one, and notice each of these mistakes. */
const suite = (name, right = `${name}.java`) => {
  const more = { only: [`${name}Test`], right: { [right]: SOLUTION[right] } }
  return { agrees: said => passes(said, more), notice: (said, ...changes) => catches(said, wrong(right, ...changes), more), own: said => passes(said, { only: more.only }) }
}
const fixed = suite('FixedWindow')
const sliding = suite('SlidingWindow')
const bucket = suite('TokenBucket')
const filter = suite('LimitFilter')
const alarm = suite('Alarm')

// ---- The learner's code, asked by the judge ----
/** Every address has a gate, except for these. The judge needs none. */
const judged = (...given) => ({ ...asks(...given), settings: { 'sluice.open': '/,/index.html,/error,/judge' } })
const KINDS = { fixed: 'the fixed window', sliding: 'the sliding window', bucket: 'the bucket' }
const gate = (kind, limit = 3, millis = 10_000) => [`POST /judge/gate/${kind}/${limit}/${millis}`, {}]
const bring = (cost, has, who) => [`POST /judge/ask/${who}/${cost}`, { has }]
const yes = (cost = 1, left, who = 'baker') => bring(cost, { passes: true, ...(left !== undefined && { left }) }, who)
const no = (cost = 1, waitMillis, who = 'baker') => bring(cost, { passes: false, ...(waitMillis !== undefined && { waitMillis }) }, who)
const later = millis => [`POST /judge/clock/${millis}`, {}]
const never = kind => [gate(kind), ...[0, -1, 4].map(cost => [`POST /judge/ask/baker/${cost}`, { status: 400 }]), yes(3)]
const forget = left => ['POST /judge/forget', { body: left }]

// ---- Real requests, through the filter ----
const boat = (want, { at = 'bucket', headers, what = 'boat' } = {}) => [`GET /mill/${at}/${what}`, { ...(headers && { headers }), ...want }]
const shut = { status: 429 }
const BAKER = { headers: { 'X-Api-Key': 'baker-7f3a91' } }
const BREWER = { headers: { 'X-Api-Key': 'brewer-c04e55' } }
const boats = (n, want = {}, more) => Array.from({ length: n }, () => boat(want, more))
const head = (name, value) => ({ headers }) => (String(headers[name.toLowerCase()] ?? '') === String(value) ? null : `The answer should have the header ${name}: ${value}. ${headers[name.toLowerCase()] === undefined ? 'It has none.' : `But it says ${headers[name.toLowerCase()]}.`}`)
const both = (...looks) => reply => looks.map(look => look(reply)).find(Boolean) ?? null
const rings = (n, name) => ['GET /judge/rings', { that: ({ body }) => (body.length !== n ? `It should have rung ${n === 1 ? 'once' : `${n} times`} by now, but it was ${body.length === 1 ? 'once' : `${body.length} times`}.` : name && !body.some(text => text.includes(name)) ? `Nobody knows who it was. It should say ${name}, but it says “${body[0]}”.` : null) }]

export default {
  page,
  intro: 'There’s a mill by a canal. It grinds what the boats bring, and it can’t say no. One morning, a program with a mistake in it sends four thousand boats a minute, and the wheel breaks. So a gate has to be built in front of it. **Every big app has one**: GitHub lets you ask 5,000 times an hour, and whoever wants more gets a 429. You’ll build three kinds of it, and see which of them leaks. And you’ll do it the way that people love after a week of hating it: **first the test, then the code.** So your first test is for a class that can’t do anything yet.',
  steps: [
    '**First the tests.** Read the comment at the top of `FixedWindow.java`. It’s the whole order: that’s how the first gate should work. Now write the tests for it in `FixedWindowTest.java`. The gate itself is still open, so don’t wonder that your tests are red here. We’ll run them against a gate that’s right, and there, all of them should pass. Then against nine that are wrong, and there, at least one should fail.',
    '**Then the gate.** Now write `FixedWindow`. For each visitor, remember the piece of time and how many sacks they’ve brought in it. `watch.millis() / rule.millis()` is the number of the piece. When your own tests are green, you’re done. That’s the best part of this way of working: somebody tells you when to stop. Then open the app, and send twenty boats at once.',
    '**It leaks.** Three sacks at 9 seconds, three more at 10 seconds, and all of them pass: six in one second, with a rule that says three in ten. Flood the canals on the page, and look at the first one. The cure is a window that slides. Write its tests in `SlidingWindowTest`, and begin with one that finds this leak. What happens at 18,999 ms, and what at 19,000?',
    '**The window that slides.** Write `SlidingWindow`. For each visitor, remember when they brought how many sacks, and forget what’s too old. The wait is the tricky part: whoever wants two sacks may have to wait for two old ones to be forgotten.',
    '**The bucket.** The sliding window is exact, but it remembers every single boat. A bucket needs only two numbers for each visitor, and it’s kind to people who come in bursts. That’s why Stripe and Amazon use it. From now on, each step has both: write `TokenBucketTest`, and then `TokenBucket`. One mistake is so common that it’s worth a test of its own: somebody asks every 100 ms, and each time, not even one token has dripped in. If you round it down to nothing and start to count anew, they’ll wait for ever.',
    '**A polite no.** So far, `LimitFilter` is rude: it says 429, and nothing else. A good client wants to know more, and slows down by itself. So all answers get the headers `RateLimit-Limit` and `RateLimit-Remaining`. If the gate is shut, there’s a `Retry-After` in whole seconds, rounded up, a body in JSON with the `status` in it, and `alarm.refused(visitor)` hears about it. The visitor is the customer whose key is in the header `X-Api-Key`, and everybody else goes by their address, `getRemoteAddr()`. Test the filter alone in `LimitFilterTest`: the gate, the customers and the alarm are mocks.',
    '**Ring once.** Whoever knocks at a shut gate mostly does it a thousand times. If the pager rings a thousand times, somebody throws it into the canal. Write `Alarm` and its tests, with a mock of the `Pager`. What the class should do is in the comment above it.',
    '**A million visitors.** Each new address makes the memory a little fuller, and a day has many of them. In all three gates, write `forget`, which throws out everybody for whom it makes no difference, and `remembers`. The sluice calls `forget` once a minute. Careful, nobody may get a new bucket this way! And then the boats come at the same moment: two of them must never get the last place.',
  ],
  tips: [
    '`gate.ask("baker", 3)` uses up everything at once, and `now = 9_999;` turns the clock. Go through the comment sentence by sentence: how many pass, when does it start anew, how long is the wait, does everybody have their own, and does it cost anything to be refused? For the last one, use sacks: bring 2, then 2 more, which is refused, and then 1.',
    'A `record Used(long window, int sacks)` in a `Map<String, Used>` is enough. If the piece in it isn’t the one from now, it counts as 0. Call `rule.check(cost)` first. The wait is `(window + 1) * rule.millis() - now`.',
    'The mistakes that we plant: the old window with another name, a sack that counts one millisecond too long or too short, a wait for the wrong sack, and refused boats that count as well. For the last one: bring 3, knock every second, and at 10,000 ms, it has to open.',
    'An `ArrayDeque` for each visitor, with the oldest in front. A `while` loop drops everything with `at + rule.millis() <= now`. For the wait, go through the old ones from the front, until enough sacks are gone. The last one that you’ve looked at says when.',
    'Don’t count tokens, count **drops**. Each millisecond, as many drops fall in as `rule.limit()`, and a token has `rule.millis()` drops. Then there are only whole numbers, and nothing gets lost: `Math.min(full, drops + (now - at) * rule.limit())`. The wait is `Math.ceilDiv(missing, rule.limit())`.',
    'If a mock isn’t told anything, `byKey` gives an empty `Optional`, and `ask` gives `null`. In the filter: `response.setStatus(429)`, the headers, `response.setContentType("application/problem+json")`, and `response.getWriter().write(…)` with some JSON. For the seconds: `Math.ceilDiv(verdict.waitMillis(), 1000)`. In the test, send the key with `.header("X-Api-Key", "…")`.',
    '`rang.values().removeIf(at -> now - at >= HOUR)` first, and then `rang.putIfAbsent(visitor, now) == null` says if they’re new. For a broken pager, `doThrow(new IllegalStateException()).when(pager).ring(any())`. In your tests, `verify(pager).ring(contains("baker"))` means exactly once.',
    'Who can go? In the fixed window, everybody from an old piece of time. In the sliding one, whoever has no sacks left that count. With the bucket, only those whose bucket is full again. For the same moment: `synchronized` in front of `ask`, `forget` and `remembers`. The work in there takes less than a thousandth of a millisecond, so nobody waits long.',
  ],
  given: [...GIVEN, JUDGE],
  before: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        fixed.agrees('Your tests agree with a gate that’s right'),
        fixed.notice('They notice when a fourth sack passes', ['used + cost > rule.limit()', 'used >= rule.limit()'], ['int used = last', 'cost = 1;\n    int used = last']),
        fixed.notice('They notice when it never opens again', ['last == null || last.window() != window', 'last == null']),
        fixed.notice('They notice when all visitors share three sacks', ['visitors.get(visitor)', 'visitors.get("all")'], ['visitors.put(visitor', 'visitors.put("all"']),
        fixed.notice('They notice when the wait is wrong', ['(window + 1) * rule.millis() - now', 'rule.millis()']),
      ),
      ...careful(
        fixed.notice('They notice when it opens a millisecond too late', ['long window = now / rule.millis();', 'long window = (now - 1) / rule.millis();']),
        fixed.notice('They notice when it opens a millisecond too soon', ['long window = now / rule.millis();', 'long window = (now + 1) / rule.millis();']),
        fixed.notice('They notice when a refused visitor pays as well', ['      return Verdict.no', '      visitors.put(visitor, new Used(window, used + cost));\n      return Verdict.no']),
        fixed.notice('They notice when it says a wrong number of sacks that are left', ['return Verdict.yes(rule, rule.limit() - used - cost)', 'return Verdict.yes(rule, rule.limit() - used)']),
        fixed.notice('They notice somebody who’d have to wait for ever', ['    rule.check(cost);\n', '']),
      ),
    ),
    ...step(2,
      ...works(
        fixed.own('Your own tests are green'),
        judged('Three sacks in ten seconds, and then it’s shut', gate('fixed'), yes(1, 2), yes(1, 1), yes(1, 0), no(1)),
        judged('In the next ten seconds, there are three new ones', gate('fixed'), later(4_000), yes(3, 0), no(1, 6_000), later(5_999), no(1, 1), later(1), yes(3, 0)),
      ),
      ...careful(
        judged('Everybody has their own', gate('fixed'), yes(3, 0), yes(2, 1, 'brewer'), no(1), yes(1, 0, 'brewer')),
        judged('Whoever is refused has used up nothing', gate('fixed'), yes(2, 1), no(2), no(3), yes(1, 0)),
        judged('With another rule, it’s another gate', gate('fixed', 100, 60_000), yes(60, 40), no(41, 60_000), yes(40, 0), later(59_999), no(1, 1), later(1), yes(100, 0)),
        judged('A sack too few, or too many for ever', ...never('fixed')),
      ),
    ),
    ...step(3,
      ...works(
        sliding.agrees('Your tests agree with a window that slides'),
        { ...catches('They notice the leak', { 'SlidingWindow.java': SOLUTION['FixedWindow.java'].replaceAll('FixedWindow', 'SlidingWindow') }, { only: ['SlidingWindowTest'], right: { 'SlidingWindow.java': SOLUTION['SlidingWindow.java'] } }) },
        sliding.notice('They notice a sack that counts for too long', ['rule.millis() <= now', 'rule.millis() < now']),
        sliding.notice('They notice when knocking makes it longer', ['      return Verdict.no', '      passed.addLast(new Passed(now, cost));\n      return Verdict.no']),
      ),
      ...careful(
        sliding.notice('They notice a sack that’s forgotten too soon', ['rule.millis() <= now', 'rule.millis() <= now + 1']),
        sliding.notice('They notice when one old sack is enough to forget them all', ['      passed.removeFirst();', '      passed.clear();']),
        sliding.notice('They notice when everybody waits for the first sack only', ['      if (sacks <= 0) {', '      if (until > now) {']),
        sliding.notice('They notice when everybody waits for the last sack', ['      if (sacks <= 0) {', '      if (sacks < -100) {']),
        sliding.notice('They notice when all visitors share a window', ['computeIfAbsent(visitor,', 'computeIfAbsent("all",']),
      ),
    ),
    ...step(4,
      ...works(
        sliding.own('Your own tests are green again'),
        judged('The leak is closed', gate('sliding'), later(9_000), yes(3, 0), later(1_000), no(1, 9_000), later(8_999), no(1, 1), later(1), yes(3, 0)),
        judged('One place after the other gets free', gate('sliding'), yes(1, 2), later(4_000), yes(2, 0), later(6_000), no(2, 4_000), yes(1, 0), later(4_000), yes(2, 0)),
      ),
      ...careful(
        judged('Everybody waits for exactly as long as they have to', gate('sliding'), yes(1), later(4_000), yes(1), later(2_000), yes(1), later(2_000), no(1, 2_000), no(2, 6_000), no(3, 8_000)),
        judged('Knocking costs nothing', gate('sliding'), yes(3), ...Array.from({ length: 9 }, () => [later(1_000), no(1)]).flat(), later(1_000), yes(3)),
        judged('In no ten seconds, there are more than three', gate('sliding'), ...[700, 2_900, 3_300, 1_100, 2_800, 3_200, 600, 2_200].flatMap((ms, i) => [later(ms), [yes, yes, yes, no, yes, yes, no, no][i](1)])),
        judged('The brewer has a window of their own', gate('sliding'), yes(3), yes(3, 0, 'brewer'), no(1)),
        judged('No sack at all, or too many for ever', ...never('sliding')),
      ),
    ),
    ...step(5,
      ...works(
        bucket.agrees('Your tests agree with a bucket that’s right'),
        bucket.notice('They notice an empty bucket at the beginning', ['bucket.drops = full;', 'bucket.drops = 0;']),
        bucket.notice('They notice a bucket that never runs over', ['Math.min(full, bucket.drops + (now - bucket.at) * rule.limit())', 'bucket.drops + (now - bucket.at) * rule.limit()']),
        bucket.notice('They notice when nothing drips in', ['(now - bucket.at) * rule.limit()', '0']),
        bucket.own('Your bucket passes your tests, too'),
        judged('A full bucket for the start, and then one each second', gate('bucket', 10), yes(10, 0), no(1, 1_000), later(999), no(1, 1), later(1), yes(1, 0), later(3_500), yes(3, 0), later(500), yes(1, 0)),
      ),
      ...careful(
        bucket.notice('They notice when somebody who asks often gets nothing', ['bucket.at = now;\n  }\n\n  private int', 'if (now - bucket.at >= 0) bucket.at = now;\n  }\n\n  private int'], ['bucket.drops + (now - bucket.at) * rule.limit()', 'bucket.drops + (now - bucket.at) * rule.limit() / rule.millis() * rule.millis()']),
        bucket.notice('They notice a wait that’s a millisecond too short', ['Math.ceilDiv(price - bucket.drops, rule.limit())', '(price - bucket.drops) / rule.limit()']),
        bucket.notice('They notice when a refused visitor pays for it', ['    if (bucket.drops < price) {\n', '    if (bucket.drops < price) {\n      bucket.drops = 0;\n']),
        bucket.notice('They notice when all visitors drink from one bucket', ['computeIfAbsent(visitor,', 'computeIfAbsent("all",']),
        judged('A full bucket stays full', gate('bucket', 10), yes(1, 9), later(3_600_000), yes(10, 0), no(1, 1_000)),
        judged('Whoever asks often loses nothing', gate('bucket', 10), yes(10), ...Array.from({ length: 9 }, () => [later(100), no(1)]).flat(), later(100), yes(1)),
        judged('Thirds of a second add up, too', gate('bucket', 3), yes(3), no(1, 3_334), no(2, 6_667), no(3, 10_000), later(3_333), no(1, 1), later(1), yes(1), no(1, 3_333), later(3_333), yes(1), later(3_333), yes(1)),
        judged('Asking for too much empties no bucket', gate('bucket', 10), yes(8, 2), no(3, 1_000), no(10, 8_000), yes(2, 0), ...never('bucket')),
      ),
    ),
    ...step(6,
      ...works(
        filter.agrees('Your tests agree with a filter that’s right'),
        filter.notice('They notice when people don’t learn how many are left', ['    response.setHeader("RateLimit-Remaining", String.valueOf(verdict.left()));\n', '']),
        filter.notice('They notice when a shut gate says 503', ['HttpStatus.TOO_MANY_REQUESTS', 'HttpStatus.SERVICE_UNAVAILABLE']),
        filter.notice('They notice when nobody says when to come back', ['    response.setHeader("Retry-After", String.valueOf(seconds));\n', '']),
        judged('Ten boats pass, and the eleventh gets a 429', ...boats(10, { has: { sacks: 1 } }), boat({ ...shut, has: { status: 429 } })),
        judged('Everybody hears how many are left', boat({ that: both(head('RateLimit-Limit', 10), head('RateLimit-Remaining', 9)) }), boat({ that: head('RateLimit-Remaining', 4), has: { sacks: 5 } }, { what: 'barge' }), boat({ ...shut, that: both(head('RateLimit-Limit', 10), head('RateLimit-Remaining', 4), head('Retry-After', 1)) }, { what: 'barge' })),
        judged('Whoever comes back in time gets in', ...boats(10), boat({ ...shut, that: head('Retry-After', 1) }), later(1_000), boat({}), boat(shut)),
      ),
      ...careful(
        filter.notice('They notice when a second too few is said', ['Math.ceilDiv(verdict.waitMillis(), 1000)', 'verdict.waitMillis() / 1000']),
        filter.notice('They notice when somebody ignores the keys', ['customers.byKey(request.getHeader("X-Api-Key")).orElse(request.getRemoteAddr())', 'request.getRemoteAddr()']),
        filter.notice('They notice when nobody tells the alarm', ['    alarm.refused(visitor);\n', '']),
        filter.notice('They notice an alarm for people who got in', ['    if (verdict.passes()) {\n', '    if (verdict.passes()) {\n      alarm.refused(visitor);\n']),
        telling('The baker has used up everything. The brewer has a key, too, and somebody has none.', judged('Everybody has their own ten', ...boats(10, {}, BAKER), boat(shut, BAKER), boat({ that: head('RateLimit-Remaining', 9) }, BREWER), boat({ that: head('RateLimit-Remaining', 9) }))),
        telling('Somebody writes another made-up key into each request, or another address into `X-Forwarded-For`.', judged('A made-up key isn’t a new visitor', ...Array.from({ length: 10 }, (_, i) => boat({}, { headers: i % 2 ? { 'X-Api-Key': `made-up-${i}` } : { 'X-Forwarded-For': `10.0.0.${i}` } })), boat(shut, { headers: { 'X-Api-Key': 'made-up-again' } }), boat(shut, { headers: { 'X-Forwarded-For': '10.9.9.9' } }))),
        judged('Each of the three gates counts for itself', ...boats(10, {}, { at: 'fixed' }), boat({ ...shut, that: head('Retry-After', 10) }, { at: 'fixed' }), boat({}, { at: 'sliding' }), boat({}, { at: 'bucket' })),
        judged('An address that nobody thought of has a gate, too', ['GET /mill', { status: 404, that: head('RateLimit-Remaining', 9) }], ...boats(9), ['GET /mill', shut]),
      ),
    ),
    ...step(7,
      ...works(
        alarm.agrees('Your tests agree with an alarm that’s right'),
        alarm.notice('They notice an alarm that rings all the time', ['rang.putIfAbsent(visitor, now) == null', 'true']),
        alarm.notice('They notice one that never rings again', ['now - at >= HOUR', 'false']),
        alarm.own('Your alarm passes your tests, too'),
        judged('It rings once, and says who it is', ...boats(10, {}, BAKER), rings(0), boat(shut, BAKER), rings(1, 'baker'), boat(shut, BAKER), boat(shut, BAKER), rings(1)),
      ),
      ...careful(
        alarm.notice('They notice an alarm for one visitor only', ['rang.putIfAbsent(visitor,', 'rang.putIfAbsent("all",']),
        alarm.notice('They notice when each knock makes the hour longer', ['    return rang.putIfAbsent(visitor, now) == null;', '    return rang.put(visitor, now) == null;']),
        alarm.notice('They notice a text without a name', ['visitor + " stands', '"Somebody stands']),
        alarm.notice('They notice when a broken pager breaks the app', ['log.error("The pager is broken", e);', 'throw e;']),
        judged('An hour later, it rings again', ...boats(11, {}, BAKER).map((b, i) => (i < 10 ? b : boat(shut, BAKER))), rings(1), later(3_599_000), ...boats(10, {}, BAKER), boat(shut, BAKER), rings(1), later(1_000), boat({}, BAKER), boat(shut, BAKER), rings(2)),
        judged('The pager is broken, and the gate still works', ['POST /judge/bell/break', {}], ...boats(10), boat({ ...shut, that: head('Retry-After', 1) }), boat(shut)),
      ),
    ),
    ...step(8,
      ...works(
        ...Object.entries(KINDS).map(([kind, name]) => judged(`After a quiet while, ${name} remembers nobody`, gate(kind), ...['ada', 'bo', 'cleo', 'dora'].map(who => yes(2, 1, who)), ['GET /judge/remembers', { body: 4 }], later(20_000), forget(0), yes(3, 0, 'ada'))),
        judged('Forgetting gives nothing away', ...Object.keys(KINDS).flatMap(kind => [gate(kind), yes(3, 0), forget(1), no(1), forget(1), no(1)])),
      ),
      ...careful(
        judged('A bucket that’s nearly full isn’t full', gate('bucket', 10), yes(2, 8), later(1_999), forget(1), no(10, 1), later(1), forget(0)),
        judged('A window with a single sack in it stays', gate('sliding'), yes(1, 2), later(5_000), yes(1, 1), later(5_000), forget(1), yes(2, 0), later(4_999), forget(1), later(5_001), forget(0)),
        judged('Whoever is still counted stays, and the others go', gate('fixed'), yes(1, 2, 'ada'), later(9_000), yes(1, 2, 'bo'), forget(2), later(1_000), yes(1, 2, 'cleo'), forget(1)),
        ...Object.entries(KINDS).map(([kind, name]) => ({ name: `One place left, two boats at the same moment: ${name}`, hereOnly: true, run: t => t.together({
          start: u => { u.http('POST', `/judge/gate/${kind}/3/10000`); u.http('POST', '/judge/ask/baker/2'); return u },
          callers: ['one boat', 'another one'].map(who => [who, u => u.http('POST', '/judge/ask/baker/1')]),
          judge: replies => { const n = replies.filter(r => r.value?.body?.passes).length; return n === 1 ? null : `There was one place left, and ${n === 0 ? 'nobody got it' : 'both of them got it'}.` },
        }) })),
      ),
    ),
    ...tidy(
      ['No test waits', code => !/Thread\s*\.\s*sleep|TimeUnit\s*\.\s*\w+\s*\.\s*sleep/.test(code), 'A test that sleeps for ten seconds is a test that nobody runs. Turn the clock with `now = 10_000;`.'],
      ['Every test checks something', (_, files) => Object.entries(files).filter(([name]) => name.endsWith('Test.java')).every(([, code]) => code.split(/@(?:Test|ParameterizedTest)\b/).slice(1).every(one => /assert|verify|andExpect/.test(one))), 'There’s a test without `assert…`, `verify` or `andExpect`. It’s green whatever the code does.'],
      ['Only the watch knows the time', (_, files) => Object.entries(files).every(([name, code]) => ['Watch.java', 'Judge.java'].includes(name) || !/System\s*\.\s*(currentTimeMillis|nanoTime)|Instant\s*\.\s*now|LocalDateTime\s*\.\s*now/.test(code)), 'If a class looks at another clock, your tests can’t turn it. Ask `watch.millis()`.'],
      ['The bucket counts in whole numbers', (_, files) => !/\b(double|float)\b/.test(files['TokenBucket.java'] ?? ''), 'In a computer, 0.1 + 0.2 isn’t 0.3. After a few thousand boats, somebody is refused who should get in. Count in drops, as the tip for step 5 says.'],
      ['The names of the tests say what they’re about', (_, files) => Object.entries(files).filter(([name]) => name.endsWith('Test.java')).every(([, code]) => !/void\s+test\d*\s*\(/.test(code)), 'When `test3` is red, nobody knows what’s broken. `opensAgainWhenTheTimeIsOver` tells you before you’ve looked.'],
    ),
  ],
  hints: [
    'If a check says that your tests don’t notice something, make that mistake yourself: change the class, and run your tests. When one of them turns red, you’ve got it. Change it back afterwards.',
    'If your tests are red on the gate that’s right, one of them expects something else than the comment says. Look at the list “Your tests, one by one”, and read the numbers aloud: at which time, how many sacks, and what does the comment say about it?',
    'If the filter does nothing, look at what the mocks were told. `sluice.ask("/mill/bucket/boat", "127.0.0.1")` only fits if both texts are the same, letter by letter. If it doesn’t fit, the answer is `null`, and you get a NullPointerException.',
  ],
  takeaway: 'You’ve built the thing that stands in front of every big app, and you’ve built it backwards: first what it should do, then how. Thirty-seven mistakes were hidden in it, and your tests have found them all. From now on, you can change any line of it, and one second later you know if it still holds.',
  ideas: [
    '**One gate for ten servers.** At the moment, each server counts for itself, so with ten of them, everybody has ten times as many. Put the bucket into Redis, and do reading, counting and writing in one step, with a small Lua script. Your tests stay the same: only the constructor is another one.',
    '**Good customers first.** The baker pays, so they should have a bucket of 100. Give each customer a rule of their own, from the table. Write the test first: what happens to somebody whose rule changes while their bucket is half empty?',
    '**The cheap window.** Cloudflare counts millions of visitors with two numbers for each of them: the fixed window of now, and the one before. If a quarter of this one is over, three quarters of the last one still count. It’s nearly exact. Build it as a fourth gate, and let your tests for the sliding window tell you where it isn’t.',
  ],
  interview: [
    ['Which kinds of rate limiters do you know, and which one would you take?', 'A fixed window is the simplest, one counter for each visitor, but at the edge, twice as many get through. A sliding log is exact, but it remembers every request. A token bucket has two numbers, allows short bursts, and keeps to the average. I’d take the bucket for an API. For “five wrong passwords in 15 minutes”, I’d take the sliding log, because five entries are nothing.'],
    ['Show me the problem with the fixed window.', 'Three in ten seconds: three come at 9.9, and three more at 10.0. That’s six in a tenth of a second, and each window was fine. I have a test for exactly this. It’s red with the fixed window, and green with the sliding one.'],
    ['Doesn’t the bucket leak as well?', 'It lets more through than the limit, but on purpose. With ten tokens and a new one each second, a full bucket gives ten at once, and nine more in the next nine seconds. So in ten seconds, it’s up to nineteen. The difference is how they come: after the first ten, only one each second. If the app can’t take the first ten at once, the bucket has to be smaller.'],
    ['Your app runs on ten servers. Does your limiter still work?', 'Each one counts for itself, so everybody gets up to ten times as many. Either I live with that and divide the limit by ten, or the counter goes into Redis. Then reading and writing have to be one step there, for example with a Lua script, or two servers give away the last place.'],
    ['And if that Redis is down?', 'I have to decide that before it happens. For most addresses, I’d let people through: a mill without a gate is better than no mill at all. For logins, I’d rather keep the gate shut, or count on each server for the time being. In any case, somebody has to hear about it.'],
    ['How do you know who’s asking?', 'By the key or the login, if there is one. Otherwise by the address. A whole office can share one address, so that limit has to be higher. I don’t believe `X-Forwarded-For` unless it comes from my own proxy, because everybody can write into it what they like.'],
    ['What does a client get when it’s too much?', 'A 429, with `Retry-After` in seconds, rounded up. If I round down, everybody comes back a moment too early, and gets another 429. The good answers say how many are left, so a good client slows down before it’s refused.'],
    ['How do you test something that depends on time?', 'I never wait for it. The class asks a `Watch`, and in the test, that’s a lambda that says what I want. So I can stand at 9,999 ms and at 10,000 ms, and the test takes no time. With a `sleep`, it would be slow, and red on some days.'],
    ['When do you use a mock, and when a real object?', 'If it’s quick and has no side effects, I take the real one: `Rule` and `Verdict` are never mocked. In the test of the filter, the gate is a mock, because I want to decide if it’s shut. And the pager is a mock, because it’s the only way to ask how often it rang.'],
    ['Did you really write the tests first?', 'For the gates, yes, and it has changed the design. I couldn’t test with the real clock, so the watch came in from outside. That’s the best about it: what’s hard to test is mostly hard to use, too, and I find out before it’s built.'],
  ],
  readme: NOTES,
  home: HOME,
}
