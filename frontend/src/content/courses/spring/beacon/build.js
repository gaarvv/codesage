// The build of module 11: a server that watches other apps, after the model of Prometheus. The judge has a clock that
// can be turned, apps that show whatever page they're told to, and a pager that remembers who was woken up.
import { asks, careful, step, telling, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { catches, passes } from '../trust.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const JUDGE = {
  ...file('Judge.java', `// Only for the checks: a clock that you can turn, apps that show what they're told, and a pager that remembers.
@Component
@Primary
class HandWatch implements Watch {
  static final long START = 1_800_000_000_000L;
  private final AtomicLong now = new AtomicLong(START);

  @Override
  public long millis() {
    return now.get();
  }

  void forward(long seconds) {
    now.addAndGet(seconds * 1000);
  }
}

@Component
@Primary
class Harbour implements Source {
  final Map<String, String> pages = new ConcurrentHashMap<>();

  @Override
  public String read(String address) {
    String page = pages.get(address);
    if (page == null) {
      throw new IllegalStateException("Connection refused");
    }
    return page;
  }
}

@Component
@Primary
class Bell implements Pager {
  final List<String> calls = new CopyOnWriteArrayList<>();
  volatile boolean broken;

  @Override
  public void ring(String text) {
    call("Ring! " + text);
  }

  @Override
  public void over(String text) {
    call("Over: " + text);
  }

  private void call(String text) {
    if (broken) {
      throw new IllegalStateException("No signal");
    }
    calls.add(text);
  }
}

@RestController
@RequestMapping("/judge")
class Judge {
  record Seen(String name, Map<String, String> labels, String value) {}
  record Line(String name, Map<String, String> labels, List<Double> values) {}
  record Kept(Map<String, String> labels, Double now, List<List<Double>> points) {}

  private final HandWatch watch;
  private final Harbour harbour;
  private final Bell bell;
  private final BeaconSettings settings;
  private final TextFormat format;
  private final Store store;
  private final Rounds rounds;
  private final Alarms alarms;

  Judge(HandWatch watch, Harbour harbour, Bell bell, BeaconSettings settings, TextFormat format, Store store, Rounds rounds, Alarms alarms) {
    this.watch = watch;
    this.harbour = harbour;
    this.bell = bell;
    this.settings = settings;
    this.format = format;
    this.store = store;
    this.rounds = rounds;
    this.alarms = alarms;
  }

  @GetMapping("/settings")
  BeaconSettings settings() {
    return settings;
  }

  @PostMapping("/clock/{seconds}")
  void forward(@PathVariable long seconds) {
    watch.forward(seconds);
  }

  @PostMapping("/read")
  List<Seen> read(@RequestBody String page) {
    return format.read(page).stream().map(it -> new Seen(it.name(), it.labels(), String.valueOf(it.value()))).toList();
  }

  /** The values lie ten seconds apart, and the last one is from now. */
  @PostMapping("/add")
  void add(@RequestBody Line line) {
    int last = line.values().size() - 1;
    for (int i = 0; i <= last; i++) {
      store.add(new Reading(line.name(), line.labels(), line.values().get(i)), watch.millis() - (last - i) * 10_000L);
    }
  }

  /** What the store has under this name. The times are in seconds since the start. */
  @GetMapping("/kept/{name}")
  List<Kept> kept(@PathVariable String name, @RequestParam(defaultValue = "") String kind, @RequestParam(defaultValue = "-100000") long from, @RequestParam(defaultValue = "100000") long to) {
    return store.find(name, kind.isEmpty() ? Map.of() : Map.of("kind", kind)).stream()
        .map(it -> new Kept(it.labels(), it.at(Math.min(watch.millis(), at(to))).map(Point::value).orElse(null),
            it.between(at(from), at(to)).stream().map(p -> List.of((p.at() - HandWatch.START) / 1000.0, p.value())).toList()))
        .toList();
  }

  private static long at(long seconds) {
    return HandWatch.START + seconds * 1000;
  }

  @PostMapping("/forget")
  int forget() {
    store.forget(watch.millis());
    return store.size();
  }

  @GetMapping("/size")
  int size() {
    return store.size();
  }

  @PostMapping("/page/{app}")
  void page(@PathVariable String app, @RequestBody String page) {
    harbour.pages.put("http://" + app + ":8080/actuator/prometheus", page);
  }

  @PostMapping("/sink/{app}")
  void sink(@PathVariable String app) {
    harbour.pages.remove("http://" + app + ":8080/actuator/prometheus");
  }

  @PostMapping("/round")
  void round() {
    rounds.visit();
  }

  /** The points lie ten seconds apart. */
  @PostMapping("/increase")
  String increase(@RequestBody List<Double> values) {
    return shown(Rates.increase(points(values)));
  }

  @PostMapping("/rate")
  String rate(@RequestBody List<Double> values) {
    return shown(Rates.rate(points(values)));
  }

  private static List<Point> points(List<Double> values) {
    List<Point> points = new ArrayList<>();
    for (int i = 0; i < values.size(); i++) {
      points.add(new Point(HandWatch.START + i * 10_000L, values.get(i)));
    }
    return points;
  }

  @PostMapping("/quantile/{percent}")
  String quantile(@PathVariable int percent, @RequestBody Map<String, Double> buckets) {
    SortedMap<Double, Double> sorted = new TreeMap<>();
    buckets.forEach((limit, count) -> sorted.put(limit.equals("+Inf") ? Double.POSITIVE_INFINITY : Double.parseDouble(limit), count));
    return shown(Histogram.quantile(percent / 100.0, sorted));
  }

  private static String shown(OptionalDouble number) {
    return number.isEmpty() ? "nobody knows" : String.valueOf(number.getAsDouble());
  }

  @PostMapping("/look")
  void look() {
    alarms.look();
  }

  @GetMapping("/bell")
  List<String> bell() {
    return bell.calls;
  }

  @PostMapping("/bell/{state}")
  void bell(@PathVariable String state) {
    bell.broken = state.equals("broken");
  }

  @ExceptionHandler(IllegalArgumentException.class)
  ResponseEntity<String> refused(IllegalArgumentException e) {
    return ResponseEntity.badRequest().body(e.getMessage());
  }
}
`), forChecks: true }

// ---- Words for the checks ----
/** With the judge, a round is every ten seconds, and only when they say so. */
const judged = (name, ...calls) => ({ ...asks(name, ...calls), settings: { 'beacon.every': '10s' } })
/** The same, with other settings on top. */
const set = (settings, check) => ({ ...check, settings: { ...check.settings, ...settings } })
const refuses = (name, settings, why, given) => ({ name, settings, refuses: why, ...(given && { given }) })

const near = (a, b) => a === b || Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b))
const labelled = labels => `{${Object.entries(labels ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(', ')}}`
const short = n => (typeof n === 'number' ? String(Math.round(n * 1e6) / 1e6) : String(n))
const listed = all => (all.length ? all.map(([labels, value]) => `${labelled(labels)} ${short(value)}`).sort().join(' and ') : 'nothing')

const later = seconds => [`POST /judge/clock/${seconds}`, {}]
const adds = (name, labels, ...values) => ['POST /judge/add', { send: { name, labels, values } }]
/** In any order: a map has none. */
const same = (got, want) => got.length === want.length && want.every(([labels, value]) => got.some(([l, v]) => labelled(l) === labelled(labels) && near(v, value)))
/** Asks Beacon a question. `want` is a list of [labels, value]. */
const asked = (q, ...want) => [`GET /ask?q=${encodeURIComponent(q)}`, { that: ({ body }) => { const got = (body ?? []).map(a => [a.labels, a.value]); return same(got, want) ? null : `${q} should be ${listed(want)}, but it’s ${listed(got)}` } }]
const notUnderstood = q => [`GET /ask?q=${encodeURIComponent(q)}`, { status: 400, that: ({ body }) => (body?.detail ? null : 'The answer should say in `detail` what’s wrong with the question') }]

/** One series in the store. `points` is a list of [second, value]. */
const kept = (name, want, query = '') => [`GET /judge/kept/${name}${query}`, { that: ({ body }) => {
  const got = body ?? []
  if (got.length !== want.length) return `The store should have ${want.length} series called ${name}${query && ' that fit'}, but it has ${got.length}: ${got.map(s => labelled(s.labels)).join(' and ') || 'none'}`
  for (const [labels, { now, points } = {}] of want) {
    const it = got.find(s => labelled(s.labels) === labelled(labels))
    if (!it) return `There should be a series ${name}${labelled(labels)}, but there’s only ${got.map(s => labelled(s.labels)).join(' and ')}`
    if (now !== undefined && it.now !== now) return `${name}${labelled(labels)} should be ${now ?? 'unknown'} at this time, but it’s ${it.now ?? 'unknown'}`
    if (points && JSON.stringify(it.points) !== JSON.stringify(points)) return `${name}${labelled(labels)} should have the points ${JSON.stringify(points)}, but it has ${JSON.stringify(it.points)}`
  }
  return null
} }]
const size = n => ['GET /judge/size', { body: n }]
const forgets = n => ['POST /judge/forget', { body: n }]

/** What stands on a page, one [name, labels, value] after the other. */
const reads = (text, ...want) => ['POST /judge/read', { send: text, that: ({ body }) => {
  const said = list => list.map(([name, labels, value]) => `${name}${labelled(labels)} ${value}`).join(', ') || 'nothing'
  const got = (body ?? []).map(r => [r.name, r.labels, r.value])
  return said(got) === said(want) ? null : `It should read ${said(want)}, but it reads ${said(got)}`
} }]
const nonsense = (text, line) => ['POST /judge/read', { send: text, status: 400, that: ({ body }) => (new RegExp(`\\b${line}\\b`).test(String(body)) ? null : `The message should say that it’s line ${line}, but it says “${body}”`) }]

const shows = (app, text) => [`POST /judge/page/${app}`, { send: text }]
const sinks = app => [`POST /judge/sink/${app}`, {}]
const round = ['POST /judge/round', {}]
const ALL_THREE = [shows('crane', 'containers_total 7.0\n'), shows('ferry', 'ships_total{kind="big"} 3.0\nships_total{kind="small"} 40.0\n'), shows('kiosk', 'coffees_total 12.0\n')]
const own = (series, want) => ['GET /actuator/prometheus', { that: ({ body }) => { const line = String(body).split('\n').find(l => l.startsWith(`${series} `)); return Number(line?.split(' ').at(-1)) === want ? null : `On Beacon’s own page, there should be ${series} ${want}.0, but there’s ${line ?? 'no such line'}` } }]

const number = (address, send, want) => [`POST /judge/${address}`, { send, that: ({ body }) => (want === null ? body === 'nobody knows' : near(Number(body), want)) ? null : `${JSON.stringify(send)} should give ${want === null ? 'no answer at all' : want}, but it gives ${body === 'nobody knows' ? 'no answer' : body}` }]
const rates = { only: ['RatesTest'], right: { 'Rates.java': SOLUTION['Rates.java'] } }
const wrongRates = (from, to) => { if (!SOLUTION['Rates.java'].includes(from)) throw new Error(`Rates.java has no ${from}`); return { 'Rates.java': SOLUTION['Rates.java'].replace(from, to) } }
const notices = (said, from, to) => catches(said, wrongRates(from, to), rates)

/** The alarm of the checks: berths_taken is above 8, for 30 seconds. The three of the usual settings have nothing to say. */
const WATCHED = { 'beacon.alarms.full.when': 'berths_taken > 8', 'beacon.alarms.full.lasting': '30s' }
const alarming = (name, ...calls) => set(WATCHED, judged(name, ...calls))
const taken = (n, app = 'calder') => adds('berths_taken', { app }, n)
/** Ten seconds later, so many berths are taken, and somebody looks. */
const looks = (...apps) => [later(10), ...apps.map(([n, app]) => taken(n, app)), ['POST /judge/look', {}]]
const on = (...want) => ['GET /alarms', { that: ({ body }) => { const said = l => l.map(([app, state]) => `${app} ${state}`).sort().join(' and ') || 'no alarm at all'; const got = said((body ?? []).map(a => [a.labels.app, a.state])); return got === said(want) ? null : `There should be ${said(want)}, but there’s ${got}` } }]
const calls = (...want) => ['GET /judge/bell', { that: ({ body }) => (body.length === want.length && want.every((w, i) => w.every(part => body[i].includes(part))) ? null : `The pager should have been used ${want.length === 1 ? 'once' : `${want.length} times`}${want.length ? ` (${want.map(w => w.join(' … ')).join(', ')})` : ''}, but it was: ${body.length ? body.join(', ') : 'never'}`) }]

export default {
  page,
  intro: 'On a cliff above the harbour stands a lighthouse. The keeper looks at every ship, writes down what they see, and rings the bell if something’s wrong. **You’ll build that for apps.** Every few seconds, Beacon visits each of them, reads its numbers, and keeps them. You can ask it things like “how slow are the slowest 5 % of the ferry?”, and it wakes you up at night, once and not forty times. In the real world, this is called Prometheus, and nearly every company with servers has one. The best part: at home, yours will watch **real Spring Boot apps**, and itself.',
  steps: [
    '**The settings.** Whoever sets up Beacon should hear about a mistake right away, and not when the first ship has sunk. Look at the `.properties` files, and make `BeaconSettings` strict: `every` is at least a second, `keep` isn’t shorter than `every`, `maxSeries` is at least 1, and each alarm has a question in `when`. An alarm without `lasting` waits for a minute.',
    '**Reading the page.** Every app with Actuator shows its numbers at `/actuator/prometheus`, one on each line. How such a line looks stands above `TextFormat`. Write `read` and `number`. It looks harmless, until an app has a label like `uri="/trips/{day}"`. If a line makes no sense, throw an `IllegalArgumentException` with its number in it.',
    '**A ring for each number.** Beacon keeps the last ten minutes, and it should still run in a year. So write `Series` as a ring with a fixed size: when it’s full, the newest point takes the place of the oldest. The `Store` has one series for each name with its labels, and at most `maxSeries` of them. An app that puts the numbers of its customers into a label can then harm only itself. A point is fresh for four rounds.',
    '**Going round.** Write `Rounds.visit`: for each target, get the page from the `source`, read it, and store everything with the label `app`. One more number for each: `up` is 1 or 0. If one of the apps is gone, or only shows nonsense, the others still get their visit. Beacon has numbers of its own, too: count `beacon.visits`, with the label `outcome`, `ok` or `failed`. And if no round has happened for longer than three times `every`, `RoundsHealthIndicator` says `DOWN`. Then open the app: from now on, the lamp turns.',
    '**How fast does it go up?** An app only says “4,711 requests so far”. What you want to know is how many there are each second right now. When the app is started again, its counter begins from zero, and suddenly the difference is negative. Write the tests first, in `RatesTest`, and then `Rates`. We’ll plant mistakes for your tests to find.',
    '**Asking questions.** Now Beacon gets a language of its own. What it can do stands above `Questions`, all but the last line, which is for the next step. You’ve already built a language, so you know how it goes: a method for each kind of thing, and each one calls the next. `Words` cuts the text for you. The trick this time: don’t work anything out while you’re reading. Give back a `Question`, a small function that can be asked again and again, for any time.',
    '**How slow are the slowest?** An average hides them: 95 people wait for 0.1 seconds, 5 wait for 10, and on average, it’s a harmless 0.6. So apps count how many waited for at most 0.1, 0.25 or 0.5 seconds. Write `Histogram.quantile`, which works out from these how long the slowest 5 % wait at least. Then teach `Questions` the words `p50`, `p95` and `p99`. The numbers lie under the name with `_bucket` behind it, and the limit is in the label `le`.',
    '**Wake somebody up.** Write `Alarms`, as it’s described above the class. Rules that nobody understands should stop the app at the start. During a repair, somebody can keep an alarm `quiet` for a while. And the pager can be broken as well: then try it again after the next round, and don’t lose the alarm. When you’re done, open the app, slow down the ferry, and wait for the bell.',
  ],
  tips: [
    'Above the record: `@Validated`. For the rules inside of the map, Spring only looks if you tell it to: `Map<String, @Valid Rule>`. For two times that have to fit, there’s no annotation. A compact constructor can do it: `BeaconSettings { if (…) throw new IllegalArgumentException("…"); }`.',
    'Go through the line letter by letter, with a number `at` that says where you are. In quotes, only `"` ends the text, and after a `\\`, the next letter is taken as it is. Around everything goes one `try` for each line: then a line that ends too early is caught as well.',
    'Two arrays, `long[]` and `double[]`, and a `next` that says where the next point goes: `next = (next + 1) % times.length`. The one that’s `back` places older lies at `Math.floorMod(next - 1 - back, times.length)`. In the `Store`, a `Map<String, Map<Map<String, String>, Series>>` finds a series in two steps. It needs room for `keep` divided by `every` points.',
    'Read the whole page first, and only then store it, or you’ll have half a page if line 40 is broken. If an app says itself that it’s called `app="ferry"`, don’t believe it: `labels.put("app", …)` comes last. For the numbers of its own, ask for a `MeterRegistry` in the constructor. Remember when the last round was, and at the start, that’s now.',
    'Step by step: what’s the difference between each point and the one before it? If it’s negative, there was a restart, and all that the new point says has come since then. For `rate`, divide by the seconds between the first point and the last one. `OptionalDouble.of(…)` is an answer, and `OptionalDouble.empty()` is none.',
    'Four methods are enough: `compared` calls `divided`, `divided` calls `part`, and `part` looks at the first word. In brackets, it starts again with `compared`. All of them give back a `Question`: `return time -> …;`. For `sum by`, `Collectors.groupingBy` with a map of only those labels does most of the work. At the end, `words.done()` has to be true.',
    '100 waited, so you’re looking for number 95. Go through the buckets until one has at least so many. With 90 up to 0.5 seconds and 98 up to 1.0, it’s five eighths of the way from 0.5 to 1.0. For the question, take the `increase` of each bucket, make groups, and add up those with the same `le`: `counts.merge(limit, value, Double::sum)`.',
    'A `Map<Key, Alarm>` with a `record Key(String name, Map<String, String> labels)` remembers what’s on. After each round: which ones are there now, and which ones are missing? Read the questions once, in the constructor. And `synchronized` helps, since the page asks for `all` while the keeper is just looking.',
  ],
  given: [...GIVEN, JUDGE],
  before: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        asks('Everything in the file arrives', ['GET /judge/settings', { has: { every: 'PT2S', keep: 'PT10M', maxSeries: 2000, targets: { ferry: 'http://ferry:8080/actuator/prometheus' }, alarms: { gone: { when: 'up == 0', lasting: 'PT10S' } } } }]),
        refuses('Without a break between two rounds, it doesn’t start', { 'beacon.every': '0s' }, /every/),
        refuses('An alarm without a question: neither', { 'beacon.alarms.storm.when': ' ' }, /when/),
      ),
      ...careful(
        refuses('Half a second is too short', { 'beacon.every': '500ms' }, /every/),
        refuses('It can’t keep less than one round', { 'beacon.keep': '1s' }, /keep/),
        refuses('No room at all is a mistake, too', { 'beacon.max-series': '0' }, /max-series/),
        { ...asks('An alarm without a time waits for a minute', ['GET /judge/settings', { has: { alarms: { storm: { when: 'wind > 9', lasting: 'PT1M' } } } }]), settings: { 'beacon.alarms.storm.when': 'wind > 9' } },
      ),
    ),
    ...step(2,
      ...works(
        judged('A name and a number', reads('jvm_threads_live_threads 31.0\nships_total 7.0', ['jvm_threads_live_threads', {}, '31.0'], ['ships_total', {}, '7.0'])),
        judged('A name with labels', reads('ships_total{kind="ferry",berth="4"} 12.0\nships_total{kind="tug"} 3.0', ['ships_total', { kind: 'ferry', berth: '4' }, '12.0'], ['ships_total', { kind: 'tug' }, '3.0'])),
        judged('Some lines are only for people', reads('# HELP wind How strong it is\n# TYPE wind gauge\n\nwind 6.5\n', ['wind', {}, '6.5'])),
      ),
      ...careful(
        judged('Very small, very large, and nothing at all', reads('a 1.5E-4\nb +Inf\nc -Inf\nd NaN\ne -3\nf{le="+Inf"} 2.5E8', ['a', {}, '1.5E-4'], ['b', {}, 'Infinity'], ['c', {}, '-Infinity'], ['d', {}, 'NaN'], ['e', {}, '-3.0'], ['f', { le: '+Inf' }, '2.5E8'])),
        telling('This is what a Spring Boot app shows if it has an address like `/trips/{day}`.', judged('In quotes, there can be brackets and commas', reads('requests_total{method="GET",uri="/trips/{day}"} 5.0\nrequests_total{uri="/a,b=c} 9"} 1.0', ['requests_total', { method: 'GET', uri: '/trips/{day}' }, '5.0'], ['requests_total', { uri: '/a,b=c} 9' }, '1.0']))),
        judged('Quotes in quotes', reads(String.raw`errors_total{text="Can't find \"Swan\"",path="C:\\boats"} 2.0` + '\n' + String.raw`errors_total{text="one\ntwo"} 1.0`, ['errors_total', { text: 'Can\'t find "Swan"', path: 'C:\\boats' }, '2.0'], ['errors_total', { text: 'one\ntwo' }, '1.0'])),
        judged('Other writers do it a little differently', reads('ships_total{kind="ferry",} 12.0\n  wind   6.5  \nwaves{at="pier"} 1.2 1798689143219', ['ships_total', { kind: 'ferry' }, '12.0'], ['wind', {}, '6.5'], ['waves', { at: 'pier' }, '1.2'])),
        judged('If a line makes no sense, it says which one', ...[['wind 6.5\nwaves', 2], ['a 1\nb 2\nc three', 3], ['ships_total{kind="ferry} 1.0', 1], ['a 1\nships_total{kind=ferry} 1.0', 2], ['a 1\n\n{kind="ferry"} 1.0', 3], ['ships_total{kind="ferry"', 1]].map(([text, line]) => nonsense(text, line))),
        telling('Somebody has put the app behind a login. Now there’s a web page where the numbers were.', judged('A login page has no numbers', nonsense('<!DOCTYPE html>\n<html><head><title>Please log in</title></head></html>', 1))),
        judged('An empty page is fine', reads('# Nothing to say yet\n')),
      ),
    ),
    ...step(3,
      ...works(
        judged('What comes in can be found again', adds('wind', { app: 'calder' }, 4, 6.5), kept('wind', [[{ app: 'calder' }, { now: 6.5, points: [[-10, 4], [0, 6.5]] }]])),
        judged('Other labels are another series', adds('ships', { kind: 'ferry' }, 1), adds('ships', { kind: 'tug' }, 2), later(10), adds('ships', { kind: 'ferry' }, 3), kept('ships', [[{ kind: 'ferry' }, { now: 3, points: [[0, 1], [10, 3]] }], [{ kind: 'tug' }, { now: 2, points: [[0, 2]] }]]), size(2)),
        judged('You can look for one of the labels', adds('ships', { app: 'a', kind: 'ferry' }, 1), adds('ships', { app: 'b', kind: 'ferry' }, 2), adds('ships', { app: 'a', kind: 'tug' }, 3), kept('ships', [[{ app: 'a', kind: 'ferry' }, { now: 1 }], [{ app: 'b', kind: 'ferry' }, { now: 2 }]], '?kind=ferry'), kept('boats', [])),
      ),
      ...careful(
        judged('What was it a while ago?', adds('wind', {}, 1, 2, 3, 4, 5), kept('wind', [[{}, { now: 3, points: [[-40, 1], [-30, 2], [-20, 3]] }]], '?to=-20'), kept('wind', [[{}, { now: 2 }]], '?to=-21'), kept('wind', [[{}, { now: null, points: [] }]], '?to=-41')),
        judged('After its beginning, and up to its end', adds('wind', {}, 1, 2, 3, 4, 5), kept('wind', [[{}, { points: [[-20, 3], [-10, 4]] }]], '?from=-30&to=-10')),
        telling('`every` is 10 seconds and `keep` is 10 minutes, so there’s room for about 60 points. 500 come in.', judged('A ring doesn’t grow', adds('wind', {}, ...Array.from({ length: 500 }, (_, i) => i)), ['GET /judge/kept/wind', { that: ({ body }) => { const { points = [], now } = body?.[0] ?? {}; return now !== 499 ? `The newest one is 499, but it says ${now ?? 'nothing'}` : points.length < 60 || points.length > 62 ? `It should keep about 60 points, but it has ${points.length}` : points.every(([, v], i) => v === 500 - points.length + i) ? null : 'The points are in the wrong order. The oldest one comes first.' } }])),
        judged('After four rounds without news, nobody knows', adds('wind', {}, 5), later(40), kept('wind', [[{}, { now: 5 }]]), later(1), kept('wind', [[{}, { now: null, points: [[0, 5]] }]])),
        judged('What has been quiet for ten minutes is thrown out', adds('ships', { kind: 'ferry' }, 1), later(300), adds('ships', { kind: 'tug' }, 2), later(300), forgets(2), later(1), forgets(1), kept('ships', [[{ kind: 'tug' }]]), later(300), forgets(0)),
        telling('There’s room for 3 series, and an app makes a new one for every customer.', set({ 'beacon.max-series': '3' }, judged('Too many labels only harm the newcomers', ...[1, 2, 3, 4, 5].map(n => adds('visits', { customer: String(n) }, n)), adds('wind', {}, 5), size(3), kept('wind', []), later(10), adds('visits', { customer: '2' }, 20), kept('visits', [[{ customer: '1' }], [{ customer: '2' }, { now: 20 }], [{ customer: '3' }]]), later(595), forgets(1), adds('wind', {}, 6), kept('wind', [[{}, { now: 6 }]])))),
        { name: 'Two new points at the same moment are one series', settings: { 'beacon.every': '10s' }, hereOnly: true, run: t => t.together({
          start: u => u,
          callers: ['one visit', 'another one'].map((who, i) => [who, u => u.http('POST', '/judge/add', { body: { name: 'wind', labels: { app: 'calder' }, values: [i + 1] } })]),
          judge: (_, u) => { const found = u.http('GET', '/judge/kept/wind').body; const n = found.flatMap(s => s.points).length; return found.length === 1 && n === 2 && u.http('GET', '/judge/size').body === 1 ? null : `There should be one series with two points, but there ${found.length === 1 ? 'is one' : `are ${found.length}`} with ${n}, and size() says ${u.http('GET', '/judge/size').body}.` },
        }) },
      ),
    ),
    ...step(4,
      ...works(
        judged('Everybody is visited, and every number says whose it is', ...ALL_THREE, round, kept('containers_total', [[{ app: 'crane' }, { now: 7 }]]), kept('ships_total', [[{ app: 'ferry', kind: 'big' }, { now: 3 }], [{ app: 'ferry', kind: 'small' }, { now: 40 }]]), kept('coffees_total', [[{ app: 'kiosk' }, { now: 12 }]])),
        judged('Who’s there is up, and who isn’t is down', ...ALL_THREE, sinks('kiosk'), round, kept('up', [[{ app: 'crane' }, { now: 1 }], [{ app: 'ferry' }, { now: 1 }], [{ app: 'kiosk' }, { now: 0 }]])),
        judged('One that has sunk doesn’t stop the others', shows('kiosk', 'coffees_total 12.0\n'), round, kept('coffees_total', [[{ app: 'kiosk' }, { now: 12 }]]), later(10), shows('ferry', 'ships_total 1.0\n'), sinks('kiosk'), round, kept('ships_total', [[{ app: 'ferry' }, { now: 1 }]]), kept('up', [[{ app: 'crane' }, { now: 0 }], [{ app: 'ferry' }, { points: [[0, 0], [10, 1]] }], [{ app: 'kiosk' }, { points: [[0, 1], [10, 0]] }]])),
      ),
      ...careful(
        judged('Of a broken page, nothing is believed', ...ALL_THREE, shows('ferry', 'ships_total 3.0\nwind 6.5\nwaves are high\n'), round, kept('ships_total', []), kept('wind', []), kept('up', [[{ app: 'crane' }, { now: 1 }], [{ app: 'ferry' }, { now: 0 }], [{ app: 'kiosk' }, { now: 1 }]])),
        telling('The page of the crane has a line that says `app="ferry"`.', judged('Nobody can pretend to be somebody else', ...ALL_THREE, shows('crane', 'ships_total{app="ferry",kind="big"} 999.0\n'), round, kept('ships_total', [[{ app: 'crane', kind: 'big' }, { now: 999 }], [{ app: 'ferry', kind: 'big' }, { now: 3 }], [{ app: 'ferry', kind: 'small' }, { now: 40 }]]))),
        judged('Beacon has numbers of its own', ...ALL_THREE, sinks('kiosk'), round, later(10), round, own('beacon_visits_total{outcome="ok"}', 4), own('beacon_visits_total{outcome="failed"}', 2)),
        judged('After a round, the old ones are thrown out', shows('ferry', 'ships_total{captain="ada"} 1.0\n'), round, size(4), later(601), shows('ferry', 'ships_total{captain="bo"} 1.0\n'), round, size(4), kept('ships_total', [[{ app: 'ferry', captain: 'bo' }]])),
        judged('A beacon that stands still wants to be started again', ['GET /actuator/health/liveness', { status: 200 }], later(30), ['GET /actuator/health/liveness', { status: 200 }], later(1), ['GET /actuator/health/liveness', { status: 503 }], round, ['GET /actuator/health/liveness', { status: 200 }]),
        judged('Apps that have sunk are no reason for that', round, later(10), round, kept('up', [[{ app: 'crane' }, { now: 0 }], [{ app: 'ferry' }, { now: 0 }], [{ app: 'kiosk' }, { now: 0 }]]), ['GET /actuator/health/liveness', { status: 200 }], ['GET /actuator/health', { status: 200 }]),
      ),
    ),
    ...step(5,
      ...works(
        passes('Your tests agree with rates that are right', rates),
        notices('They notice when a restart is forgotten', ': now;', ': now - before;'),
        passes('Your own rates pass your tests', { only: rates.only }),
        judged('By how much, and how fast', number('increase', [10, 25, 25, 50], 40), number('rate', [10, 25, 50], 2)),
        judged('After a restart, it begins from zero', number('increase', [100, 120, 5, 8], 28), number('rate', [100, 4], 0.4)),
      ),
      ...careful(
        notices('They notice when a restart costs something', ': now;', ': 0;'),
        notices('They notice when only the last step counts', 'sum += now', 'sum = now'),
        notices('They notice a rate for each minute', '(millis / 1000.0)', '(millis / 60000.0)'),
        notices('They notice an answer that’s made up', 'points.size() < 2', 'points.isEmpty()'),
        judged('From one point, nobody can tell', number('increase', [], null), number('increase', [3], null), number('rate', [3], null)),
        judged('Standing still is an answer as well', number('increase', [7, 7, 7], 0), number('rate', [0, 0], 0)),
        judged('It can be started again more than once', number('increase', [5, 2, 4, 1, 0, 3], 8), number('rate', [6, 0, 6, 0, 6], 0.3)),
      ),
    ),
    ...step(6,
      ...works(
        judged('What is it right now?', adds('ships', { app: 'calder', kind: 'ferry' }, 1, 5), adds('ships', { app: 'calder', kind: 'tug' }, 2), adds('ships', { app: 'dover', kind: 'ferry' }, 9), asked('ships{kind="ferry"}', [{ app: 'calder', kind: 'ferry' }, 5], [{ app: 'dover', kind: 'ferry' }, 9]), asked('ships{app="calder", kind="tug"}', [{ app: 'calder', kind: 'tug' }, 2]), asked('ships{kind="raft"}')),
        judged('How fast does it go up?', adds('ships_total', { app: 'calder' }, 0, 10, 20, 50, 80), asked('rate(ships_total[20s])', [{ app: 'calder' }, 3]), asked('increase(ships_total{app="calder"}[1m])', [{ app: 'calder' }, 80])),
        judged('All together', adds('ships', { app: 'calder', kind: 'ferry' }, 5), adds('ships', { app: 'calder', kind: 'tug' }, 2), adds('ships', { app: 'dover', kind: 'ferry' }, 9), asked('sum(ships)', [{}, 16]), asked('sum by (app) (ships)', [{ app: 'calder' }, 7], [{ app: 'dover' }, 9]), asked('sum by (kind) (ships{app="calder"})', [{ kind: 'ferry' }, 5], [{ kind: 'tug' }, 2])),
      ),
      ...careful(
        judged('One thing in another', adds('ships_total', { app: 'calder', kind: 'ferry' }, 0, 40), adds('ships_total', { app: 'calder', kind: 'tug' }, 100, 20), adds('ships_total', { app: 'dover', kind: 'tug' }, 0, 10), asked('sum by (app) (rate(ships_total[1m]))', [{ app: 'calder' }, 6], [{ app: 'dover' }, 1]), asked('sum(sum by (app) (rate(ships_total[1m])))', [{}, 7]), asked('sum by (app, kind) (ships_total)', [{ app: 'calder', kind: 'ferry' }, 40], [{ app: 'calder', kind: 'tug' }, 20], [{ app: 'dover', kind: 'tug' }, 10])),
        judged('Only what’s true is left', adds('up', { app: 'crane' }, 1), adds('up', { app: 'ferry' }, 0), adds('wind', {}, 6.5), asked('up == 0', [{ app: 'ferry' }, 0]), asked('wind > 6.5'), asked('wind > 6', [{}, 6.5]), asked('wind < 7', [{}, 6.5]), asked('sum(up) < 1')),
        judged('One divided by the other', adds('late', { app: 'crane' }, 3), adds('all', { app: 'crane' }, 12), adds('late', { app: 'ferry' }, 1), adds('all', { app: 'ferry' }, 10), asked('late / all', [{ app: 'crane' }, 0.25], [{ app: 'ferry' }, 0.1]), asked('late / all > 0.2', [{ app: 'crane' }, 0.25]), asked('sum(late) / sum(all)', [{}, 4 / 22]), asked('(late / all) / all', [{ app: 'crane' }, 0.25 / 12], [{ app: 'ferry' }, 0.01])),
        telling('The kiosk is closed, so it has 0 visitors. And of the crane, nobody knows how many there are.', judged('Nobody divides by zero, or by nothing', adds('late', { app: 'crane' }, 3), adds('late', { app: 'kiosk' }, 0), adds('all', { app: 'kiosk' }, 0), adds('late', { app: 'ferry' }, 1), adds('all', { app: 'ferry' }, 10), asked('late / all', [{ app: 'ferry' }, 0.1]))),
        judged('Whoever lacks a label has a group of their own', adds('ships', { app: 'calder', kind: 'ferry' }, 5), adds('ships', { app: 'calder' }, 1), adds('ships', { app: 'dover' }, 2), asked('sum by (kind) (ships)', [{ kind: 'ferry' }, 5], [{}, 3])),
        judged('The same question at another time', adds('wind', { app: 'calder' }, 1, 2, 3, 4, 5, 6, 7), ['GET /curve?q=wind&minutes=1&steps=6', { that: ({ body }) => (JSON.stringify(body?.[0]?.points.map(p => p.value)) === '[1,2,3,4,5,6,7]' ? null : `Over the last minute, it should be 1, 2, 3, 4, 5, 6 and 7, but it’s ${body?.[0]?.points.map(p => p.value).join(', ') ?? 'nothing'}`) }]),
        judged('Whoever asks nonsense gets a 400 and a reason', adds('ships', { app: 'calder' }, 3), asked('sum(ships)', [{}, 3]), ...['', 'rate(ships)', 'rate(ships[1m]', 'ships{app=calder}', 'ships )', 'sum by app (ships)', 'ships >', 'rate(ships[soon])', '7', 'ships ferry'].map(notUnderstood)),
      ),
    ),
    ...step(7,
      ...works(
        judged('Between two limits', number('quantile/50', { 0.1: 50, 0.5: 90, '1.0': 98, '+Inf': 100 }, 0.1), number('quantile/70', { 0.1: 50, 0.5: 90, '1.0': 98, '+Inf': 100 }, 0.3), number('quantile/95', { 0.1: 50, 0.5: 90, '1.0': 98, '+Inf': 100 }, 0.8125)),
        judged('The first one begins at zero', number('quantile/50', { 0.2: 100, 0.5: 100, '+Inf': 100 }, 0.1)),
        judged('Asked in a question', ...[['0.1', 0, 50], ['0.5', 0, 90], ['1.0', 0, 98], ['+Inf', 0, 100]].map(([le, ...values]) => adds('wait_seconds_bucket', { app: 'ferry', le }, ...values)), asked('p95 by (app) (wait_seconds[1m])', [{ app: 'ferry' }, 0.8125]), asked('p50(wait_seconds[1m])', [{}, 0.1])),
      ),
      ...careful(
        judged('Above the last limit, nobody knows how far', number('quantile/99', { 0.1: 50, 0.5: 90, '+Inf': 100 }, 0.5), number('quantile/50', { 0.1: 0, 0.5: 0, '+Inf': 10 }, 0.5)),
        judged('Nobody waited, so there’s no answer', number('quantile/95', { 0.1: 0, 0.5: 0, '+Inf': 0 }, null), number('quantile/95', {}, null)),
        judged('Empty buckets in between', number('quantile/95', { 0.1: 10, 0.25: 10, 0.5: 10, '1.0': 110, '+Inf': 110 }, 0.9725), number('quantile/50', { 0.1: 0, 0.5: 0, '1.0': 4, '+Inf': 4 }, 0.75)),
        telling('Two addresses of the ferry have the same limits. For an answer about the whole ferry, they have to be added up first.', judged('Buckets with the same limit are one', ...[['/a', '0.1', 90], ['/a', '1.0', 90], ['/a', '+Inf', 90], ['/b', '0.1', 0], ['/b', '1.0', 10], ['/b', '+Inf', 10]].map(([uri, le, n]) => adds('wait_seconds_bucket', { app: 'ferry', uri, le }, 0, n)), asked('p95 by (app) (wait_seconds[1m])', [{ app: 'ferry' }, 0.55]), asked('p95 by (uri) (wait_seconds[1m])', [{ uri: '/a' }, 0.095], [{ uri: '/b' }, 0.955]), asked('p99(wait_seconds{uri="/a"}[1m])', [{}, 0.099]))),
        judged('Only what has happened since then counts', ...[['0.1', 1000, 1000], ['1.0', 1000, 1010], ['+Inf', 1000, 1010]].map(([le, ...values]) => adds('wait_seconds_bucket', { le }, ...values)), asked('p50(wait_seconds[1m])', [{}, 0.55])),
        judged('All of it can be compared as well', ...[['0.1', 0, 50], ['0.5', 0, 90], ['+Inf', 0, 90]].flatMap(([le, ...values]) => [adds('wait_seconds_bucket', { app: 'ferry', le }, ...values), adds('wait_seconds_bucket', { app: 'kiosk', le }, 0, 70)]), asked('p95 by (app) (wait_seconds[1m]) > 0.3', [{ app: 'ferry' }, 0.455]), notUnderstood('p95 by (app) (wait_seconds)')),
      ),
    ),
    ...step(8,
      ...works(
        alarming('First it waits, and then it rings, once', ...looks([9, 'calder']), on(['calder', 'WAITING']), ...looks([9, 'calder']), ...looks([10, 'calder']), calls(), ...looks([9, 'calder']), on(['calder', 'RINGING']), calls(['Ring!', 'full', 'calder']), ...looks([9, 'calder']), ...looks([9, 'calder']), calls(['Ring!'])),
        alarming('When it’s over, the pager says so', ...[9, 9, 9, 9].flatMap(n => looks([n, 'calder'])), calls(['Ring!']), ...looks([8, 'calder']), on(), calls(['Ring!'], ['Over:', 'full', 'calder']), ...looks([7, 'calder']), calls(['Ring!'], ['Over:'])),
        alarming('A short peak wakes nobody up', ...[9, 9, 9, 8, 9, 9, 9, 2].flatMap(n => looks([n, 'calder'])), on(), calls()),
      ),
      ...careful(
        alarming('Every app has an alarm of its own', ...looks([9, 'calder'], [3, 'dover']), ...looks([9, 'calder'], [9, 'dover']), ...looks([9, 'calder'], [9, 'dover']), ...looks([9, 'calder'], [9, 'dover']), on(['calder', 'RINGING'], ['dover', 'WAITING']), calls(['Ring!', 'calder']), ...looks([1, 'calder'], [9, 'dover']), on(['dover', 'RINGING']), ['GET /judge/bell', { that: ({ body }) => (body.length === 3 && body.filter(c => /^Ring!.*dover/.test(c)).length === 1 && body.filter(c => /^Over:.*calder/.test(c)).length === 1 ? null : `It should ring for calder, ring for dover, and be over for calder, but it was: ${body.join(', ') || 'never'}`) }]),
        telling('`beacon.alarms.storm.when` is `rate(wind`. There’s something missing.', refuses('A question that nobody understands stops the start', { 'beacon.alarms.storm.when': 'rate(wind' }, /There should be|nothing more/)),
        alarming('While it’s quiet, nobody is woken up', ['POST /alarms/full/quiet?minutes=1', {}], ...[9, 9, 9, 9, 9].flatMap(n => looks([n, 'calder'])), calls(), on(['calder', 'WAITING']), ...looks([9, 'calder']), calls(['Ring!', 'calder']), ...looks([9, 'calder']), calls(['Ring!'])),
        set({ ...WATCHED, 'beacon.alarms.windy.when': 'wind > 9', 'beacon.alarms.windy.lasting': '10s' }, judged('Quiet is only for the one that you mean', ['POST /alarms/full/quiet?minutes=5', {}], ...[1, 2, 3, 4, 5].flatMap(() => [later(10), taken(9), adds('wind', {}, 11), ['POST /judge/look', {}]]), calls(['Ring!', 'windy']))),
        alarming('If the pager is broken, it’s tried again', ['POST /judge/bell/broken', {}], ...[9, 9, 9, 9, 9].flatMap(n => looks([n, 'calder'])), calls(), ['POST /judge/bell/mended', {}], ...looks([9, 'calder']), calls(['Ring!', 'calder']), ['POST /judge/bell/broken', {}], ...looks([1, 'calder']), ['POST /judge/bell/mended', {}], ...looks([1, 'calder']), on(), calls(['Ring!'], ['Over:', 'calder'])),
        alarming('Since when, and how bad is it now?', later(5), ...looks([9, 'calder']), ...looks([10, 'calder']), ...looks([12, 'calder']), ['GET /alarms', { has: [{ name: 'full', since: 1_800_000_015_000, value: 12 }] }]),
        { name: 'Somebody opens the page while the keeper is looking', settings: { ...WATCHED, 'beacon.every': '10s' }, hereOnly: true, run: t => t.together({
          start: u => { u.http('POST', '/judge/add', { body: { name: 'berths_taken', labels: { app: 'calder' }, values: [9] } }); return u },
          callers: [['the keeper', u => u.http('POST', '/judge/look')], ['the page', u => u.http('GET', '/alarms')]],
          judge: (_, u) => { const n = u.http('GET', '/alarms').body.length; return n === 1 ? null : `Afterwards, there should be one alarm, but there ${n === 1 ? 'is' : 'are'} ${n}.` },
        }) },
        telling('In between, the app itself was gone, so there’s no number for a minute.', alarming('An app that has sunk isn’t full any more', ...[9, 9, 9, 9].flatMap(n => looks([n, 'calder'])), calls(['Ring!']), later(60), ['POST /judge/look', {}], on(), calls(['Ring!'], ['Over:']))),
      ),
    ),
    ...tidy(
      ['Only the watch knows the time', (_, files) => Object.entries(files).every(([name, code]) => ['Watch.java', 'Judge.java', 'RatesTest.java'].includes(name) || !/System\s*\.\s*(currentTimeMillis|nanoTime)|Instant\s*\.\s*now|LocalDateTime\s*\.\s*now/.test(code)), 'If a class looks at another clock, nobody can test what happens in ten minutes. Ask `watch.millis()`.'],
      ['All settings come from one place', code => !/@Value\s*\(/.test(code), 'With a `@Value` here and there, nobody checks it, and nobody finds it. Everything about the settings is in `BeaconSettings`.'],
      ['Whatever goes wrong is written down', (_, files) => ['Rounds.java', 'Alarms.java'].every(name => (files[name] ?? '').split(/\bcatch\s*\(/).slice(1).every(rest => /\blog\s*\.\s*(warn|error)/.test(rest.slice(0, rest.indexOf('}'))))), 'There’s a `catch` that says nothing. When an app is down at night, somebody will want to know why: `log.warn("No numbers from {}: {}", app, e.getMessage())`.'],
      ['It speaks through the log', code => !/System\s*\.\s*(out|err)\s*\.|printStackTrace/.test(code), '`System.out` has no time, no level, and no class. Use a `Logger`.'],
      ['The names of the tests say what they’re about', (_, files) => !/void\s+test\d*\s*\(/.test(files['RatesTest.java'] ?? ''), 'When `test3` is red, nobody knows what’s broken. `beginsFromZeroAfterARestart` tells you before you’ve looked.'],
    ),
  ],
  hints: [
    'Is a check red that belongs to an earlier step? Begin with that one. In this project, each step stands on the shoulders of the last: without `Series.between`, no rate is right.',
    'If a question gives nothing, ask for its parts, from the inside out: first `ships_total`, then `rate(ships_total[1m])`, and then the `sum`. In the open app, you can type each of them into the field and see where it gets lost.',
    'If an alarm rings too often or never, write down for each round what’s in your map: the name, the labels, the state, and since when. Is the key really the same in the next round? Labels with the number in them would be another key each time.',
  ],
  takeaway: 'You’ve built the thing that everybody else’s things are watched with. It reads the same pages as Prometheus, it survives restarts, it knows the slowest 5 %, and it lets people sleep. And you’ve used everything from this module at once: typed settings, profiles, health, numbers, and an alarm that knows the difference between a peak and a problem.',
  ideas: [
    '**Everybody at the same moment.** Right now, one app that takes two seconds to answer makes all the others wait. With 50 apps, a round takes longer than the time between two rounds. Give each visit a virtual thread of its own, and wait for all of them at the end. In the next module, you’ll learn how to do that properly.',
    '**A real pager.** Write a `Pager` for the profile `prod` that sends a message to your phone. With [ntfy](https://ntfy.sh), it’s a single request, and you need no account. Then slow down one of your own apps, and see how long it takes until your phone rings.',
    '**Remember it for a year.** Ten minutes at two-second steps, but also a month at five-minute steps: when a point falls out of the ring, add it to a second ring, with the smallest, the largest and the sum of 150 points. That’s how you can see whether it’s always like this in autumn.',
  ],
  interview: [
    ['Why does Prometheus fetch the numbers, and not wait for the apps to send them?', 'Then it knows who’s missing. If an app stops sending, that looks the same as an app with nothing to say. When I fetch and nobody answers, `up` is 0, and that’s already the most important alarm. Also, a slow monitoring server can’t slow down the apps that way.'],
    ['An app counts requests. How do you get requests per second from that?', 'From the difference between two readings, divided by the time in between. The trap is a restart: the counter goes back to zero, and the difference is negative. So I add up the steps, and if one goes down, I count the new value from zero. What came between the last reading and the restart is lost, but that’s only a few seconds.'],
    ['Why not simply have the app send its requests per second?', 'Because then a missed reading is lost for ever. With a counter that only goes up, the next reading has everything in it again. And I can decide later whether I want to know it for ten seconds or for an hour.'],
    ['What’s a p95, and why not the average?', 'The time that 95 of 100 people didn’t wait longer than. If 95 wait 0.1 seconds and 5 wait 10, the average is 0.6, and it looks harmless. The p95 to p99 show what it’s like for the unlucky ones, and with many requests per page, almost everybody is unlucky once.'],
    ['Three servers have a p95 of 0.2, 0.3 and 0.9. What’s the p95 of all three?', 'You can’t know from those numbers. The average of percentiles is no percentile. That’s why apps send buckets: how many waited at most 0.1, 0.5, 1 second. Those can be added up over all servers, and only then I work out the percentile.'],
    ['How exact is that?', 'As exact as the buckets. Within a bucket, I pretend that everybody is spread evenly. If the limits are 0.5 and 5 seconds, the answer can be off by a lot. So I put a limit right where my promise is, for example at 0.3 seconds if that’s what we’ve promised.'],
    ['Somebody puts the customer’s number into a label. What happens?', 'Each value is a series of its own, and stays in the memory. A million customers are a million rings, in the app and in the monitoring server. Mine has a limit: old series go on, new ones are refused, and it says so in the log. The right place for a customer’s number is the log.'],
    ['When should an alarm wake somebody up?', 'When people feel it, and somebody can do something about it. Not “the processor is at 90 %”, but “5 % of all bookings fail”. And only if it lasts: my alarms wait first, so a short peak wakes nobody. If an alarm rings and nobody has to act, I delete it, or people stop listening.'],
    ['Who watches the monitoring server?', 'It has a health address of its own. If it hasn’t gone round for three rounds, it’s down, and the platform starts it again. But apps that are down don’t count for that, because a restart wouldn’t help them. And at home, I have two of them that watch each other.'],
    ['What would you do differently for a thousand apps?', 'Visit them at the same time, with virtual threads and a timeout. Write the points to a disk, compressed, because neighbours are nearly the same: Prometheus needs about one and a half bytes for each. And split the work: several servers, each with its own part of the apps. At that point, I’d take the real Prometheus, and I’d know what it does.'],
  ],
  readme: NOTES,
  home: HOME,
}
