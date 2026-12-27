// The build of module 8: a news feed. Everybody has a list of their own, on one of four
// machines, and only what stars write isn't handed out.
import { careful, survives, tidy, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { check, file, neat } from '../parts.js'
import page from './page.js'

const text = v => typeof v === 'string' && v.trim() !== ''
const says = r => (text(r.body?.error) ? null : 'A refusal should say why, as {"error": "…"}. Throw a Refusal, and that happens by itself.')

// ---- What people do ----
const must = (reply, status, line) => { if (reply.status !== status) throw new Error(`${line} should answer ${status}, but answered ${reply.status}`); return reply }
const follow = async ({ http }, reader, ...authors) => { for (const author of authors) must(await http('PUT', `/people/${reader}/following/${author}`), 204, `PUT /people/${reader}/following/${author}`) }
const leave = async ({ http }, reader, author) => must(await http('DELETE', `/people/${reader}/following/${author}`), 204, `DELETE /people/${reader}/following/${author}`)
const write = async ({ http }, author, line) => must(await http('POST', '/posts', { body: { author, text: line } }), 201, 'POST /posts').body
/** One page of somebody’s feed, as { texts, next, posts }. */
async function feed({ http }, reader, { before, limit } = {}) {
  const query = [before && `before=${before}`, limit && `limit=${limit}`].filter(Boolean).join('&')
  const line = `/people/${reader}/feed${query && `?${query}`}`
  const { body } = must(await http('GET', line), 200, `GET ${line}`)
  if (!Array.isArray(body?.posts)) throw new Error(`GET ${line} should answer with {"posts": […], "next": …}.`)
  return { ...body, texts: body.posts.map(p => p.text) }
}
/** All pages of a feed, one after the other. `between` happens after each page. */
async function pages(t, reader, limit, between = () => {}) {
  const all = []
  let before
  for (let i = 0; i < 20; i++) {
    const { texts, next } = await feed(t, reader, { before, limit })
    all.push(texts)
    if (next === null) return all
    if (next === undefined) throw new Error('A page of the feed has no `next`. It’s the id of the last post on it if there are more, and otherwise null.')
    before = next
    await between(i)
  }
  throw new Error(`After 20 pages of ${limit}, the feed still says that there’s more, although it only has a few posts.`)
}
const machines = async ({ http }) => {
  const { status, body } = await http('GET', '/machines')
  if (status !== 200) throw new Error(`GET /machines should show what the machines are doing, but it answered ${status}. Does one of your paths catch it?`)
  return body
}
/** How many requests the machines get while something is done. */
async function requests(t, work) {
  const count = async () => (await machines(t)).reduce((n, m) => n + m.requests, 0)
  const before = await count()
  await work()
  return await count() - before
}
const range = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1))

export default {
  open: ({ load }) => load('app.js'),
  page,
  intro: 'People stand by the track and write what they see. Whoever follows them reads it, the newest first. That sounds like one small query. But there are so many posts that they’re spread over four machines, and each question to a machine is a trip through the network. So you decide what is kept where, and when the work is done: while somebody writes, or while somebody reads.',
  steps: [
    '`PUT /people/Ann/following/Ben` means that Ann follows Ben from now on. `DELETE` on the same address ends it. Both answer 204. Nobody can follow themselves: that’s a 400.',
    '`POST /posts` with `{"author": "Ben", "text": "Fog at Lakeside"}` answers 201 with the whole post, and that has an `id`. A name has 1 to 20 characters, and a text 1 to 200. Anything else is a 400.',
    '`GET /people/Ann/feed?limit=10` gives `{"posts": […], "next": 17}`: what those wrote whom Ann follows, the newest first. `next` is the id of the last post on this page if there are more, and otherwise `null`. With `before=17`, she gets the next page: only posts that are older. The limit is 1 to 50, and 10 if nobody says. Anything else is a 400.',
    'Look at `Machine` and `Machines` first. `machines.on(key)` is the machine that has this key, found on a ring. Use `post:17` for a post, `by:Ben` for the list of what Ben wrote, and `feed:Ann` for Ann’s own list. A list only holds ids.',
    'A new post goes to its own machine. Its id goes into the list of its author, and into the list of everybody who follows. So opening a feed is a look at one list.',
    'Whoever starts to follow also gets the earlier posts. Whoever stops gets rid of them.',
    'The ten posts of a page are on different machines. Ask each machine only once, for all posts that it has.',
    'On the web page, you see how often each machine is asked, for everything you do.',
  ],
  given: [
    file('Post.java ids.js', `
/** The ids go up. So the newer one of two posts has the higher id. */
record Post(long id, String author, String text) {}

/** Gives every post its number. */
@Component
class Ids {
  private final AtomicLong last = new AtomicLong();

  long next() {
    return last.incrementAndGet();
  }
}
`, `
/** Gives every post its number. They go up, so the newer one of two posts has the higher id. */
class Ids {
  #last = 0

  next() {
    return ++this.#last
  }
}

module.exports = { Ids }
`),
    file('Machine.java machine.js', `
/**
 * One of the machines that keep the data. Each call is one trip through the network, and
 * it counts them. A list has each id only once, and keeps the newest 500.
 */
class Machine {
  private static final int KEEP = 500;

  private final String name;
  private final Map<Long, Post> posts = new HashMap<>();
  private final Map<String, TreeSet<Long>> lists = new HashMap<>();
  private int requests = 0;

  Machine(String name) {
    this.name = name;
  }

  /** Keeps one post. */
  synchronized void save(Post post) {
    requests++;
    posts.put(post.id(), post);
  }

  /** Those of these posts that are here, in any order. */
  synchronized List<Post> load(List<Long> ids) {
    requests++;
    return ids.stream().filter(posts::containsKey).map(posts::get).toList();
  }

  /** Puts ids into a list. Those that it has already are fine, too. */
  synchronized void add(String list, List<Long> ids) {
    requests++;
    TreeSet<Long> all = lists.computeIfAbsent(list, l -> new TreeSet<>());
    all.addAll(ids);
    while (all.size() > KEEP) all.pollFirst();
  }

  /** Takes ids out of a list. */
  synchronized void remove(String list, List<Long> ids) {
    requests++;
    if (lists.containsKey(list)) lists.get(list).removeAll(ids);
  }

  /**
   * The newest ids of a list, at most this many. Empty if there's no such list.
   * @param before only ids that are lower than this one, or null for the very newest
   */
  synchronized List<Long> newest(String list, Long before, int count) {
    requests++;
    return lists.getOrDefault(list, new TreeSet<>()).descendingSet().stream()
        .filter(id -> before == null || id < before).limit(count).toList();
  }

  /** For the web page: what's here, and how often somebody has asked. */
  synchronized State state() {
    return new State(name, posts.size(), lists.size(), requests);
  }

  record State(String name, int posts, int lists, int requests) {}
}
`, `
const KEEP = 500

/** A trip through the network takes a moment. Meanwhile, others can come in. */
const trip = () => new Promise(done => { setImmediate(done) })

/**
 * One of the machines that keep the data. Each call is one trip through the network, and
 * it counts them. A list has each id only once, and keeps the newest 500.
 * A post is { id, author, text }.
 */
class Machine {
  #posts = new Map()
  #lists = new Map() // name -> ids, the newest one first
  #requests = 0

  constructor(name) {
    this.name = name
  }

  /** Keeps one post. */
  save(post) {
    return this.#request(() => { this.#posts.set(post.id, post) })
  }

  /** Those of these posts that are here, in any order. */
  load(ids) {
    return this.#request(() => ids.filter(id => this.#posts.has(id)).map(id => this.#posts.get(id)))
  }

  /** Puts ids into a list. Those that it has already are fine, too. */
  add(list, ids) {
    return this.#request(() => {
      const all = new Set([...this.#list(list), ...ids])
      this.#lists.set(list, [...all].sort((a, b) => b - a).slice(0, KEEP))
    })
  }

  /** Takes ids out of a list. */
  remove(list, ids) {
    return this.#request(() => {
      const gone = new Set(ids)
      if (this.#lists.has(list)) this.#lists.set(list, this.#list(list).filter(id => !gone.has(id)))
    })
  }

  /**
   * The newest ids of a list, at most this many. Empty if there’s no such list.
   * With before, only ids that are lower than this one. Null means the very newest.
   */
  newest(list, before, count) {
    return this.#request(() => this.#list(list).filter(id => before === null || id < before).slice(0, count))
  }

  /** For the web page: what’s here, and how often somebody has asked. */
  state() {
    return { name: this.name, posts: this.#posts.size, lists: this.#lists.size, requests: this.#requests }
  }

  #list(name) {
    return this.#lists.get(name) ?? []
  }

  /** The way there, the work, and the way back. */
  async #request(work) {
    this.#requests++
    await trip()
    const answer = work()
    await trip()
    return answer
  }
}

module.exports = { Machine }
`),
    file('Machines.java machines.js', `
/** All four machines, on a ring. */
@Component
class Machines {
  private static final int POINTS = 100;

  private final List<Machine> all = Stream.of("North", "East", "South", "West").map(Machine::new).toList();
  private final TreeMap<Long, Machine> ring = new TreeMap<>();

  Machines() {
    for (Machine machine : all) {
      for (int i = 0; i < POINTS; i++) {
        ring.put(hash(machine.state().name() + "#" + i), machine);
      }
    }
  }

  /** The machine that has this key: a post such as "post:17", or a list such as "feed:Ann". */
  Machine on(String key) {
    Map.Entry<Long, Machine> next = ring.ceilingEntry(hash(key));
    return (next == null ? ring.firstEntry() : next).getValue();
  }

  List<Machine> all() {
    return all;
  }

  private static long hash(String text) {
    int hash = 0x811c9dc5;
    for (char c : text.toCharArray()) {
      hash = (hash ^ c) * 0x01000193;
    }
    hash = (hash ^ (hash >>> 16)) * 0x85ebca6b;
    hash = (hash ^ (hash >>> 13)) * 0xc2b2ae35;
    return (hash ^ (hash >>> 16)) & 0xffffffffL;
  }
}

/** Shows on the web page what the machines are doing. */
@RestController
class MachineMeter {
  private final Machines machines;

  MachineMeter(Machines machines) {
    this.machines = machines;
  }

  @GetMapping("/machines")
  List<Machine.State> state() {
    return machines.all().stream().map(Machine::state).toList();
  }
}
`, `
const { Machine } = require('./machine')

const POINTS = 100

/** All four machines, on a ring. */
class Machines {
  all = ['North', 'East', 'South', 'West'].map(name => new Machine(name))
  #ring = this.all
    .flatMap(machine => Array.from({ length: POINTS }, (_, i) => ({ point: hash(\`\${machine.name}#\${i}\`), machine })))
    .sort((a, b) => a.point - b.point)

  /** The machine that has this key: a post such as "post:17", or a list such as "feed:Ann". */
  on(key) {
    const number = hash(key)
    return (this.#ring.find(({ point }) => point >= number) ?? this.#ring[0]).machine
  }
}

function hash(text) {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return (hash ^ (hash >>> 16)) >>> 0
}

module.exports = { Machines }
`),
    file('Follows.java follows.js', `
/** Knows who follows whom. */
@Component
class Follows {
  private final Map<String, Set<String>> followers = new HashMap<>();
  private final Map<String, Set<String>> followed = new HashMap<>();

  synchronized void follow(String reader, String author) {
    followers.computeIfAbsent(author, a -> new LinkedHashSet<>()).add(reader);
    followed.computeIfAbsent(reader, r -> new LinkedHashSet<>()).add(author);
  }

  synchronized void unfollow(String reader, String author) {
    followers.getOrDefault(author, new HashSet<>()).remove(reader);
    followed.getOrDefault(reader, new HashSet<>()).remove(author);
  }

  /** Everybody who follows this author. */
  synchronized List<String> followersOf(String author) {
    return List.copyOf(followers.getOrDefault(author, Set.of()));
  }

  synchronized int countFollowers(String author) {
    return followers.getOrDefault(author, Set.of()).size();
  }

  /** Everybody whom this reader follows. */
  synchronized List<String> followedBy(String reader) {
    return List.copyOf(followed.getOrDefault(reader, Set.of()));
  }
}

/** The web page asks here whom somebody follows. */
@RestController
class FollowsController {
  private final Follows follows;

  FollowsController(Follows follows) {
    this.follows = follows;
  }

  @GetMapping("/people/{name}/following")
  List<String> following(@PathVariable String name) {
    return follows.followedBy(name);
  }
}
`, `
/** Knows who follows whom. */
class Follows {
  #followers = new Map()
  #followed = new Map()

  follow(reader, author) {
    this.#followers.set(author, (this.#followers.get(author) ?? new Set()).add(reader))
    this.#followed.set(reader, (this.#followed.get(reader) ?? new Set()).add(author))
  }

  unfollow(reader, author) {
    this.#followers.get(author)?.delete(reader)
    this.#followed.get(reader)?.delete(author)
  }

  /** Everybody who follows this author. */
  followersOf(author) {
    return [...(this.#followers.get(author) ?? [])]
  }

  countFollowers(author) {
    return this.#followers.get(author)?.size ?? 0
  }

  /** Everybody whom this reader follows. */
  followedBy(reader) {
    return [...(this.#followed.get(reader) ?? [])]
  }
}

module.exports = { Follows }
`),
    file('Refusal.java refusal.js', `
/** Throw one of these to say no: new Refusal(HttpStatus.BAD_REQUEST, "A post needs a text"). */
class Refusal extends RuntimeException {
  final HttpStatus status;

  Refusal(HttpStatus status, String message) {
    super(message);
    this.status = status;
  }
}

/** Turns each Refusal into an answer that the web page can read. */
@RestControllerAdvice
class Refusals {
  @ExceptionHandler(Refusal.class)
  ResponseEntity<Map<String, String>> refused(Refusal refusal) {
    return ResponseEntity.status(refusal.status).body(Map.of("error", refusal.getMessage()));
  }
}
`, `
/** Throw one of these to say no: new Refusal(400, 'A post needs a text'). */
class Refusal extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

module.exports = { Refusal }
`),
    either(undefined, { name: 'app.js', code: `const path = require('node:path')
const express = require('express')
const { feedRoutes } = require('./feed-routes')
const { Feeds } = require('./feeds')
const { Follows } = require('./follows')
const { Ids } = require('./ids')
const { Machines } = require('./machines')
const { Refusal } = require('./refusal')

const machines = new Machines()
const follows = new Follows()
const feeds = new Feeds(machines, follows, new Ids())

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))
app.use(feedRoutes(feeds))

// The web page asks here whom somebody follows, and what the machines are doing.
app.get('/people/:name/following', (req, res) => {
  res.json(follows.followedBy(req.params.name))
})
app.get('/machines', (req, res) => {
  res.json(machines.all.map(machine => machine.state()))
})

// Turns each Refusal into an answer that the web page can read.
app.use((err, req, res, next) => {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
})

module.exports = app
` }),
  ],
  adds: either({
    'Feeds.java': `/** Who gets to see which post. Everybody has a list of their own. */
@Service
class Feeds {
  private final Machines machines;
  private final Follows follows;
  private final Ids ids;

  Feeds(Machines machines, Follows follows, Ids ids) {
    this.machines = machines;
    this.follows = follows;
    this.ids = ids;
  }

  // Follow, stop following, write a post, and one page of a feed.
}
`,
    'FeedController.java': `/** Turns requests into calls to the feeds. */
@RestController
class FeedController {
  private final Feeds feeds;

  FeedController(Feeds feeds) {
    this.feeds = feeds;
  }

  // PUT and DELETE /people/{reader}/following/{author}
  // POST /posts
  // GET /people/{reader}/feed
}
`,
  }, {
    'feeds.js': `const { Refusal } = require('./refusal')

/** Who gets to see which post. Everybody has a list of their own. */
class Feeds {
  #machines
  #follows
  #ids

  constructor(machines, follows, ids) {
    this.#machines = machines
    this.#follows = follows
    this.#ids = ids
  }

  // Follow, stop following, write a post, and one page of a feed.
}

module.exports = { Feeds }
`,
    'feed-routes.js': `const express = require('express')

/** Turns requests into calls to the feeds. */
function feedRoutes(feeds) {
  const router = express.Router()

  // PUT and DELETE /people/:reader/following/:author
  // POST /posts
  // GET /people/:reader/feed

  return router
}

module.exports = { feedRoutes }
`,
  }),
  solution: either({
    'Feeds.java': `/** Who gets to see which post. Everybody has a list of their own, but posts of stars aren't handed out. */
@Service
class Feeds {
  /** With this many followers, somebody is a star. Whoever wants to read a star comes and gets it. */
  private static final int STAR = 1_000;
  private static final int WHOLE_LIST = 500;
  private static final int LONGEST_PAGE = 50;

  private final Machines machines;
  private final Follows follows;
  private final Ids ids;

  Feeds(Machines machines, Follows follows, Ids ids) {
    this.machines = machines;
    this.follows = follows;
    this.ids = ids;
  }

  /** @param next the id to go on from, or null if this is the end */
  record FeedPage(List<Post> posts, Long next) {}

  void follow(String reader, String author) {
    checkName(reader);
    checkName(author);
    if (reader.equals(author)) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "Nobody can follow themselves");
    }
    follows.follow(reader, author); // First this. Then nothing can slip through between the two.
    List<Long> earlier = everythingBy(author);
    if (!earlier.isEmpty()) add(feedOf(reader), earlier);
  }

  void unfollow(String reader, String author) {
    follows.unfollow(reader, author);
    machines.on(feedOf(reader)).remove(feedOf(reader), everythingBy(author));
  }

  Post write(String author, String text) {
    checkName(author);
    if (text == null || text.isBlank() || text.length() > 200) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "A post has 1 to 200 characters");
    }
    Post post = new Post(ids.next(), author, text);
    List<Long> id = List.of(post.id());
    machines.on("post:" + post.id()).save(post);
    add(listOf(author), id); // Before we ask who follows: whoever comes now finds it there.
    if (!isStar(author)) {
      for (String reader : follows.followersOf(author)) {
        add(feedOf(reader), id);
      }
    }
    return post;
  }

  FeedPage page(String reader, Long before, int limit) {
    if (limit < 1 || limit > LONGEST_PAGE) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "The limit is from 1 to " + LONGEST_PAGE);
    }
    List<String> lists = new ArrayList<>(List.of(feedOf(reader)));
    follows.followedBy(reader).stream().filter(this::isStar).map(Feeds::listOf).forEach(lists::add);

    // One more than we need. If it's there, so is another page.
    List<Long> found = lists.stream()
        .flatMap(list -> machines.on(list).newest(list, before, limit + 1).stream())
        .distinct() // What a star wrote before the fame is in both lists.
        .sorted(Comparator.reverseOrder())
        .toList();
    boolean more = found.size() > limit;
    List<Long> shown = more ? found.subList(0, limit) : found;
    return new FeedPage(load(shown), more ? shown.getLast() : null);
  }

  /** Asks each machine only once, for all posts that it has. */
  private List<Post> load(List<Long> wanted) {
    Map<Machine, List<Long>> places = wanted.stream().collect(Collectors.groupingBy(id -> machines.on("post:" + id)));
    return places.entrySet().stream()
        .flatMap(place -> place.getKey().load(place.getValue()).stream())
        .sorted(Comparator.comparing(Post::id).reversed())
        .toList();
  }

  private boolean isStar(String author) {
    return follows.countFollowers(author) >= STAR;
  }

  private List<Long> everythingBy(String author) {
    return machines.on(listOf(author)).newest(listOf(author), null, WHOLE_LIST);
  }

  private void add(String list, List<Long> ids) {
    machines.on(list).add(list, ids);
  }

  private static String feedOf(String reader) {
    return "feed:" + reader;
  }

  private static String listOf(String author) {
    return "by:" + author;
  }

  private static void checkName(String name) {
    if (name == null || name.isBlank() || name.length() > 20) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "A name has 1 to 20 characters");
    }
  }
}
`,
    'FeedController.java': `/** Turns requests into calls to the feeds. */
@RestController
class FeedController {
  private final Feeds feeds;

  FeedController(Feeds feeds) {
    this.feeds = feeds;
  }

  record NewPost(String author, String text) {}

  @PutMapping("/people/{reader}/following/{author}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void follow(@PathVariable String reader, @PathVariable String author) {
    feeds.follow(reader, author);
  }

  @DeleteMapping("/people/{reader}/following/{author}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void unfollow(@PathVariable String reader, @PathVariable String author) {
    feeds.unfollow(reader, author);
  }

  @PostMapping("/posts")
  @ResponseStatus(HttpStatus.CREATED)
  Post write(@RequestBody NewPost post) {
    return feeds.write(post.author(), post.text());
  }

  @GetMapping("/people/{reader}/feed")
  Feeds.FeedPage page(@PathVariable String reader, @RequestParam(required = false) Long before, @RequestParam(defaultValue = "10") int limit) {
    return feeds.page(reader, before, limit);
  }
}
`,
  }, {
    'feeds.js': `const { Refusal } = require('./refusal')

/** With this many followers, somebody is a star. Whoever wants to read a star comes and gets it. */
const STAR = 1000
const WHOLE_LIST = 500
const LONGEST_PAGE = 50

const feedOf = reader => \`feed:\${reader}\`
const listOf = author => \`by:\${author}\`

function checkName(name) {
  if (typeof name !== 'string' || !name.trim() || name.length > 20) {
    throw new Refusal(400, 'A name has 1 to 20 characters')
  }
}

/** Who gets to see which post. Everybody has a list of their own, but posts of stars aren’t handed out. */
class Feeds {
  #machines
  #follows
  #ids

  constructor(machines, follows, ids) {
    this.#machines = machines
    this.#follows = follows
    this.#ids = ids
  }

  async follow(reader, author) {
    checkName(reader)
    checkName(author)
    if (reader === author) throw new Refusal(400, 'Nobody can follow themselves')
    this.#follows.follow(reader, author) // First this. Then nothing can slip through between the two.
    const earlier = await this.#everythingBy(author)
    if (earlier.length) await this.#add(feedOf(reader), earlier)
  }

  async unfollow(reader, author) {
    this.#follows.unfollow(reader, author)
    await this.#machines.on(feedOf(reader)).remove(feedOf(reader), await this.#everythingBy(author))
  }

  async write(author, text) {
    checkName(author)
    if (typeof text !== 'string' || !text.trim() || text.length > 200) {
      throw new Refusal(400, 'A post has 1 to 200 characters')
    }
    const post = { id: this.#ids.next(), author, text }
    await this.#machines.on(\`post:\${post.id}\`).save(post)
    await this.#add(listOf(author), [post.id]) // Before we ask who follows: whoever comes now finds it there.
    if (!this.#isStar(author)) {
      await Promise.all(this.#follows.followersOf(author).map(reader => this.#add(feedOf(reader), [post.id])))
    }
    return post
  }

  /** { posts, next }. With next, the reader can go on. It’s null if this is the end. */
  async page(reader, before, limit) {
    if (!Number.isInteger(limit) || limit < 1 || limit > LONGEST_PAGE) {
      throw new Refusal(400, \`The limit is from 1 to \${LONGEST_PAGE}\`)
    }
    if (before !== null && !Number.isInteger(before)) throw new Refusal(400, 'before is the id of a post')
    const stars = this.#follows.followedBy(reader).filter(author => this.#isStar(author))
    const lists = [feedOf(reader), ...stars.map(listOf)]

    // One more than we need. If it’s there, so is another page.
    const found = await Promise.all(lists.map(list => this.#machines.on(list).newest(list, before, limit + 1)))
    const ids = [...new Set(found.flat())].sort((a, b) => b - a) // What a star wrote before the fame is in both lists.
    const shown = ids.slice(0, limit)
    return { posts: await this.#load(shown), next: ids.length > limit ? shown.at(-1) : null }
  }

  /** Asks each machine only once, for all posts that it has. */
  async #load(wanted) {
    const places = Map.groupBy(wanted, id => this.#machines.on(\`post:\${id}\`))
    const found = await Promise.all([...places].map(([machine, ids]) => machine.load(ids)))
    return found.flat().sort((a, b) => b.id - a.id)
  }

  #isStar(author) {
    return this.#follows.countFollowers(author) >= STAR
  }

  #everythingBy(author) {
    return this.#machines.on(listOf(author)).newest(listOf(author), null, WHOLE_LIST)
  }

  #add(list, ids) {
    return this.#machines.on(list).add(list, ids)
  }
}

module.exports = { Feeds }
`,
    'feed-routes.js': `const express = require('express')

/** Turns requests into calls to the feeds. */
function feedRoutes(feeds) {
  const router = express.Router()

  router.put('/people/:reader/following/:author', async (req, res) => {
    await feeds.follow(req.params.reader, req.params.author)
    res.status(204).end()
  })

  router.delete('/people/:reader/following/:author', async (req, res) => {
    await feeds.unfollow(req.params.reader, req.params.author)
    res.status(204).end()
  })

  router.post('/posts', async (req, res) => {
    const { author, text } = req.body
    res.status(201).json(await feeds.write(author, text))
  })

  router.get('/people/:reader/feed', async (req, res) => {
    const { before, limit = 10 } = req.query
    res.json(await feeds.page(req.params.reader, before === undefined ? null : Number(before), Number(limit)))
  })

  return router
}

module.exports = { feedRoutes }
`,
  }),
  hints: [
    'Writing a post has three steps: `machines.on("post:" + id).save(post)`, then the id into `by:Ben`, and then the id into `feed:…` for each of `follows.followersOf("Ben")`. A list is on the machine for its own name, so it’s always `machines.on(list).add(list, ids)`. A small method for that saves a lot of typing.',
    'For one page, ask `feed:Ann` for `limit + 1` ids. If you get that many, there’s another page: leave out the extra one, and `next` is the last id that’s left. Then put the ids into groups by machine: «`Collectors.groupingBy(id -> machines.on("post:" + id))`¦``Map.groupBy(ids, id => machines.on(`post:${id}`))``». Ask each machine once for its group, and sort the posts again.',
    'For the star, two places change. While writing: with 1,000 followers or more, leave out the step that goes to every follower. While reading: also ask for `by:Nina`, for every star that this reader follows. Put all ids together, each only once, sort them, and take the first ones. The rest stays as it is.',
  ],
  checks: [
    ...works(
      check('Whoever follows sees what’s new', async t => {
        await follow(t, 'Ann', 'Ben')
        const post = await write(t, 'Ben', 'Fog at Lakeside')
        t.assert.equal([typeof post?.id, post?.author, post?.text], ['number', 'Ben', 'Fog at Lakeside'], 'the kind of id, the author and the text in the answer to POST /posts')
        const { posts, next } = await feed(t, 'Ann')
        t.assert.equal({ posts, next }, { posts: [post], next: null }, 'Ann’s feed')
      }),
      check('What strangers write doesn’t show', async t => {
        await follow(t, 'Ann', 'Ben')
        await write(t, 'Cem', 'Snow')
        await write(t, 'Ann', 'I wrote this myself')
        await write(t, 'Ben', 'Fog')
        t.assert.equal([(await feed(t, 'Ann')).texts, (await feed(t, 'Ben')).texts, (await feed(t, 'Zoe')).texts], [['Fog'], [], []], 'the feeds of Ann, who follows Ben, of Ben, and of Zoe, whom nobody knows,')
      }),
      check('Earlier posts come along', async t => {
        await write(t, 'Ben', 'Fog')
        await write(t, 'Cem', 'Snow')
        await write(t, 'Ben', 'Two engines')
        await follow(t, 'Ann', 'Ben')
        t.assert.equal((await feed(t, 'Ann')).texts, ['Two engines', 'Fog'], 'Ann’s feed, right after she started to follow Ben,')
        await follow(t, 'Ann', 'Cem')
        t.assert.equal((await feed(t, 'Ann')).texts, ['Two engines', 'Snow', 'Fog'], 'Ann’s feed, after she started to follow Cem as well,')
      }),
      check('Whoever stops following is rid of it', async t => {
        await follow(t, 'Ann', 'Ben', 'Cem')
        await write(t, 'Ben', 'Fog')
        await write(t, 'Cem', 'Snow')
        await leave(t, 'Ann', 'Ben')
        await write(t, 'Ben', 'Two engines')
        t.assert.equal((await feed(t, 'Ann')).texts, ['Snow'], 'Ann’s feed, after she stopped following Ben,')
        await leave(t, 'Ann', 'Dee')
        t.assert.equal((await feed(t, 'Ann')).texts, ['Snow'], 'Ann’s feed, after she stopped following Dee, whom she never followed,')
      }),
      check('The newest first, page by page', async t => {
        await follow(t, 'Ann', 'Ben', 'Cem')
        for (let i = 1; i <= 7; i++) await write(t, i % 3 ? 'Ben' : 'Cem', `Train ${i}`)
        t.assert.equal(await pages(t, 'Ann', 3), [['Train 7', 'Train 6', 'Train 5'], ['Train 4', 'Train 3', 'Train 2'], ['Train 1']], 'the pages of Ann’s feed, with three posts each,')
        t.assert.equal(await pages(t, 'Ann', 7), [range(7, i => `Train ${8 - i}`)], 'the pages with seven posts each, when there are just seven, and next is null,')
      }),
      check('New posts don’t mix up the pages', async t => {
        await follow(t, 'Ann', 'Ben')
        for (let i = 1; i <= 5; i++) await write(t, 'Ben', `Train ${i}`)
        const seen = await pages(t, 'Ann', 2, i => write(t, 'Ben', `New ${i + 1}`))
        t.assert.equal(seen, [['Train 5', 'Train 4'], ['Train 3', 'Train 2'], ['Train 1']], 'the pages, while Ben writes something new after each of them,')
      }),
      check('It’s ten, if nobody says how many', async t => {
        await follow(t, 'Ann', 'Ben')
        for (let i = 1; i <= 12; i++) await write(t, 'Ben', `Train ${i}`)
        const { posts, next } = await feed(t, 'Ann')
        t.assert.equal([posts.length, next], [10, posts.at(-1)?.id], 'the number of posts on the first of two pages, and `next`,')
      }),
    ),
    ...careful(
      check('Nonsense is refused', async t => {
        const calls = [
          ['POST', '/posts', { author: 'Ben', text: '' }], ['POST', '/posts', { author: 'Ben', text: '   ' }], ['POST', '/posts', { author: 'Ben' }], ['POST', '/posts', { author: 'Ben', text: 'x'.repeat(201) }],
          ['POST', '/posts', { author: '', text: 'Fog' }], ['POST', '/posts', { text: 'Fog' }], ['POST', '/posts', { author: 'x'.repeat(21), text: 'Fog' }],
          ['PUT', '/people/Ann/following/Ann'], ['PUT', `/people/Ann/following/${'x'.repeat(21)}`],
        ]
        await follow(t, 'Ann', 'Ben')
        for (const [method, url, body] of calls) {
          const reply = await t.http(method, url, { body })
          const line = `${method} ${url.replace(/x{9,}/, 'xxx…')}${body ? ` with ${JSON.stringify(body).replace(/x{9,}/, 'xxx…')}` : ''}`
          if (reply.status !== 400) throw new Error(`${line} should answer 400, but answered ${reply.status}.`)
          const complaint = says(reply)
          if (complaint) throw new Error(complaint)
        }
        t.assert.equal((await feed(t, 'Ann')).texts, [], 'Ann’s feed, after everything was refused,')
        await write(t, 'Ben', 'x'.repeat(200))
      }),
      check('No page is too long', async ({ http }) => {
        for (const query of ['limit=0', 'limit=-1', 'limit=51', 'limit=many', 'before=yesterday']) {
          const { status } = await http('GET', `/people/Ann/feed?${query}`)
          if (status !== 400) throw new Error(`GET /people/Ann/feed?${query} should answer 400, but answered ${status}.`)
        }
      }),
      check('Following twice is like following once', async t => {
        await follow(t, 'Ann', 'Ben')
        await write(t, 'Ben', 'Fog')
        await follow(t, 'Ann', 'Ben')
        await write(t, 'Ben', 'Snow')
        t.assert.equal((await feed(t, 'Ann')).texts, ['Snow', 'Fog'], 'Ann’s feed, after she followed Ben twice,')
        await leave(t, 'Ann', 'Ben')
        t.assert.equal((await feed(t, 'Ann')).texts, [], 'Ann’s feed, after she followed Ben twice, and stopped once,')
      }),
      check('Opening a feed doesn’t ask everybody', async t => {
        const authors = range(40, i => `Friend-${i}`)
        await follow(t, 'Ann', ...authors)
        for (const author of authors) await write(t, author, `Hello from ${author}`)
        const times = await requests(t, () => feed(t, 'Ann'))
        if (times > 12) throw new Error(`Ann follows 40 people, and opening her feed took ${times} requests to the machines. Give each post to her list while it’s written. Then opening the feed is a look at one list, and ten posts.`)
      }),
      check('Every machine has a part of the data', async t => {
        const people = range(8, i => `Person-${i}`)
        for (const reader of people) await follow(t, reader, ...people.filter(p => p !== reader))
        for (let i = 0; i < 40; i++) await write(t, people[i % 8], `Train ${i}`)
        const state = await machines(t)
        const show = what => state.map(m => `${m.name} ${m[what]}`).join(', ')
        if (state.some(m => m.posts < 2)) throw new Error(`40 posts should be spread over all four machines. Now it’s: ${show('posts')}. Ask \`machines.on(…)\` for each post, with its own key.`)
        if (state.filter(m => m.lists > 0).length < 3) throw new Error(`The lists of eight people should be spread over the machines. Now it’s: ${show('lists')}. Ask \`machines.on(…)\` for each list, with its own name.`)
      }),
      check('Ann follows just as Ben writes', t => t.together({
        start: async x => x,
        callers: [['Ann', x => x.http('PUT', '/people/Ann/following/Ben')], ['Ben', x => x.http('POST', '/posts', { body: { author: 'Ben', text: 'Fog' } })]],
        judge: async (results, x) => {
          if (!(await feed(x, 'Ann')).texts.includes('Fog')) return 'Ann started to follow Ben at the moment when he wrote something. She follows him, but she’ll never see that post. When somebody follows, first note it down, and then fetch the earlier posts. When somebody writes, first put it into the list of the author, and then ask who follows. Then one of the two always finds the other.'
        },
      })),
    ),
    ...survives(
      check('What a star writes doesn’t go to 2,000 lists', async t => {
        await t.http('POST', '/fame/Nina')
        const times = await requests(t, () => write(t, 'Nina', 'Steam in the snow'))
        if (times > 100) throw new Error(`Nina has 2,000 followers, and one post of hers took ${times.toLocaleString('en')} requests to the machines. Leave it in her own list, and let the readers come and get it.`)
      }),
      check('Her fans see it all the same', async t => {
        await follow(t, 'Ann', 'Nina', 'Ben')
        await write(t, 'Nina', 'Good morning')
        await t.http('POST', '/fame/Nina')
        await write(t, 'Ben', 'Fog')
        await write(t, 'Nina', 'Steam in the snow')
        t.assert.equal((await feed(t, 'Fan-1234')).texts, ['Steam in the snow', 'Good morning'], 'the feed of a fan who is new')
        t.assert.equal((await feed(t, 'Ann')).texts, ['Steam in the snow', 'Fog', 'Good morning'], 'the feed of Ann, who has followed Nina and Ben from the beginning,')
      }),
      check('In the right order, page by page', async t => {
        await follow(t, 'Ann', 'Nina', 'Ben')
        for (let i = 1; i <= 3; i++) await write(t, i % 2 ? 'Nina' : 'Ben', `Post ${i}`)
        await t.http('POST', '/fame/Nina')
        for (let i = 4; i <= 9; i++) await write(t, i % 2 ? 'Nina' : 'Ben', `Post ${i}`)
        t.assert.equal(await pages(t, 'Ann', 4), [range(4, i => `Post ${10 - i}`), range(4, i => `Post ${6 - i}`), ['Post 1']], 'the pages of Ann’s feed, with four posts each,')
      }),
      check('A feed with a star is still quick', async t => {
        const authors = range(30, i => `Friend-${i}`)
        await follow(t, 'Ann', 'Nina', ...authors)
        await t.http('POST', '/fame/Nina')
        for (const author of ['Nina', ...authors]) await write(t, author, `Hello from ${author}`)
        const times = await requests(t, () => feed(t, 'Ann'))
        if (times > 13) throw new Error(`Ann follows a star and 30 others, and opening her feed took ${times} requests. Only fetch what stars write. What everybody else writes still goes to each follower’s own list.`)
      }),
      check('Enough of the star', async t => {
        await follow(t, 'Ann', 'Nina', 'Ben')
        await write(t, 'Nina', 'Good morning')
        await t.http('POST', '/fame/Nina')
        await write(t, 'Nina', 'Steam in the snow')
        await write(t, 'Ben', 'Fog')
        await leave(t, 'Ann', 'Nina')
        t.assert.equal((await feed(t, 'Ann')).texts, ['Fog'], 'Ann’s feed, after she stopped following Nina,')
      }),
    ),
    ...tidy(
      ['Requests here, rules there', (all, own) => { const web = Object.entries(own).find(([f]) => /controller|routes/i.test(f))?.[1] ?? ''; return !/\b(?:Machines?|Follows|Ids)\b|\bmachines?\b|\bfollows\b/.test(web.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')) }, 'The «controller¦routes» only turn requests into calls to the `Feeds`. Which machine has what is none of their business.'],
      ['The name of a list is made in one place', all => ['feed:', 'by:'].every(name => all.split(new RegExp(`['"\`]${name}`)).length <= 2), 'You write `feed:` or `by:` in several places. One small method for each, such as `feedOf(reader)`, and nobody can mistype it.'],
      ['The border for a star has a name', all => !/[<>]=?\s*(?:1_?000|999)\b|\b(?:1_?000|999)\s*[<>]/.test(all), 'There’s a bare number in a comparison. Give it a name, such as `STAR`. Then everybody sees what it means, and you change it in one place.'],
    ),
    ...neat(
      check('Each machine is asked only once for a page', async t => {
        await follow(t, 'Ann', 'Ben')
        for (let i = 1; i <= 20; i++) await write(t, 'Ben', `Train ${i}`)
        const times = await requests(t, () => feed(t, 'Ann', { limit: 20 }))
        if (times > 6) throw new Error(`A page with 20 posts took ${times} requests. There are only four machines. Put the ids into groups, by the machine that has them, and ask each machine once. With the look at the list, that’s five.`)
      }),
    ),
  ],
  rule: {
    name: 'Nina gets famous',
    story: 'Nina has filmed a steam engine in the snow. This morning, 30 people followed her. Now it’s 2,000, and tomorrow it’ll be a million. Each line she writes goes to all of their lists. With a million, she writes the next one before the last one has arrived. So from 1,000 followers on, nothing is handed out any more. Whoever wants to read Nina comes and gets it.',
    stays: true, // it's only there to make somebody famous, and nobody wants that at home
    files: [
      file('Fame.java fame.js', `
/** Makes somebody famous: from one moment to the next, they have 2,000 more followers. */
@RestController
class Fame {
  private final Follows follows;

  Fame(Follows follows) {
    this.follows = follows;
  }

  @PostMapping("/fame/{name}")
  void comes(@PathVariable String name) {
    for (int i = 1; i <= 2000; i++) {
      follows.follow("Fan-" + i, name);
    }
  }
}
`, `
const express = require('express')

/** Makes somebody famous: from one moment to the next, they have 2,000 more followers. */
function fameRoutes(follows) {
  const router = express.Router()

  router.post('/fame/:name', (req, res) => {
    for (let i = 1; i <= 2000; i++) follows.follow(\`Fan-\${i}\`, req.params.name)
    res.end()
  })

  return router
}

module.exports = { fameRoutes }
`),
      either(undefined, { name: 'app.js', code: `const express = require('express')
const { fameRoutes } = require('./fame')
const { feedRoutes } = require('./feed-routes')
const { Feeds } = require('./feeds')
const { Follows } = require('./follows')
const { Ids } = require('./ids')
const { Machines } = require('./machines')
const { Refusal } = require('./refusal')

const machines = new Machines()
const follows = new Follows()
const feeds = new Feeds(machines, follows, new Ids())

const app = express()
app.use(express.json())
app.use(fameRoutes(follows))
app.use(feedRoutes(feeds))
app.get('/machines', (req, res) => {
  res.json(machines.all.map(machine => machine.state()))
})
app.use((err, req, res, next) => {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
})

module.exports = app
` }),
    ],
  },
  home: [
    file('FeedsTest.java feeds.test.js', `
/** These need no web server, and no other machines: they're all in memory. */
class FeedsTest {
  private final Machines machines = new Machines();
  private final Follows follows = new Follows();
  private final Feeds feeds = new Feeds(machines, follows, new Ids());

  private List<String> feed(String reader) {
    return feeds.page(reader, null, 10).posts().stream().map(Post::text).toList();
  }

  private int requests() {
    return machines.all().stream().mapToInt(m -> m.state().requests()).sum();
  }

  @Test
  void whoeverFollowsSeesIt() {
    feeds.write("Ben", "Fog");
    feeds.follow("Ann", "Ben");
    feeds.write("Ben", "Snow");
    assertEquals(List.of("Snow", "Fog"), feed("Ann"));
  }

  @Test
  void whoeverStopsIsRidOfIt() {
    feeds.follow("Ann", "Ben");
    feeds.write("Ben", "Fog");
    feeds.unfollow("Ann", "Ben");
    assertEquals(List.of(), feed("Ann"));
  }

  @Test
  void onePageAfterTheOther() {
    feeds.follow("Ann", "Ben");
    for (int i = 1; i <= 3; i++) feeds.write("Ben", "Train " + i);
    Feeds.FeedPage first = feeds.page("Ann", null, 2);
    Feeds.FeedPage second = feeds.page("Ann", first.next(), 2);
    assertEquals(List.of("Train 1"), second.posts().stream().map(Post::text).toList());
    assertNull(second.next());
  }

  @Test
  void aStarDoesntGoToEveryList() {
    feeds.follow("Ann", "Nina");
    feeds.write("Nina", "Good morning");
    for (int i = 1; i <= 2000; i++) follows.follow("Fan " + i, "Nina");
    int before = requests();
    feeds.write("Nina", "Steam in the snow");
    assertTrue(requests() - before < 10);
    assertEquals(List.of("Steam in the snow", "Good morning"), feed("Ann"));
    assertEquals(List.of("Steam in the snow", "Good morning"), feed("Fan 7"));
  }

  @Test
  void nobodyFollowsThemselves() {
    assertThrows(Refusal.class, () -> feeds.follow("Ann", "Ann"));
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { Feeds } = require('./feeds')
const { Follows } = require('./follows')
const { Ids } = require('./ids')
const { Machines } = require('./machines')

let machines
let follows
let feeds
beforeEach(() => {
  machines = new Machines()
  follows = new Follows()
  feeds = new Feeds(machines, follows, new Ids())
})

const texts = page => page.posts.map(post => post.text)
const feed = async reader => texts(await feeds.page(reader, null, 10))
const requests = () => machines.all.reduce((sum, machine) => sum + machine.state().requests, 0)

test('whoever follows sees it', async () => {
  await feeds.write('Ben', 'Fog')
  await feeds.follow('Ann', 'Ben')
  await feeds.write('Ben', 'Snow')
  assert.deepEqual(await feed('Ann'), ['Snow', 'Fog'])
})

test('whoever stops is rid of it', async () => {
  await feeds.follow('Ann', 'Ben')
  await feeds.write('Ben', 'Fog')
  await feeds.unfollow('Ann', 'Ben')
  assert.deepEqual(await feed('Ann'), [])
})

test('one page after the other', async () => {
  await feeds.follow('Ann', 'Ben')
  for (let i = 1; i <= 3; i++) await feeds.write('Ben', \`Train \${i}\`)
  const first = await feeds.page('Ann', null, 2)
  const second = await feeds.page('Ann', first.next, 2)
  assert.deepEqual(texts(second), ['Train 1'])
  assert.equal(second.next, null)
})

test('a star doesn’t go to every list', async () => {
  await feeds.follow('Ann', 'Nina')
  await feeds.write('Nina', 'Good morning')
  for (let i = 1; i <= 2000; i++) follows.follow(\`Fan \${i}\`, 'Nina')
  const before = requests()
  await feeds.write('Nina', 'Steam in the snow')
  assert.ok(requests() - before < 10)
  assert.deepEqual(await feed('Ann'), ['Steam in the snow', 'Good morning'])
  assert.deepEqual(await feed('Fan 7'), ['Steam in the snow', 'Good morning'])
})

test('nobody follows themselves', async () => {
  await assert.rejects(feeds.follow('Ann', 'Ann'), { status: 400 })
})
`),
  ],
  live: [
    ['PUT /people/Ann/following/Ben', undefined, 204, ''],
    ['POST /posts', { author: 'Ben', text: 'Fog at Lakeside' }, 201, '"author":"Ben"'],
    ['GET /people/Ann/feed', undefined, 200, 'Fog at Lakeside'],
    ['GET /people/Ann/following', undefined, 200, 'Ben'],
    ['PUT /people/Ann/following/Ann', undefined, 400, 'error'],
    ['GET /people/Ann/feed?limit=1000', undefined, 400, 'error'],
    ['DELETE /people/Ann/following/Ben', undefined, 204, ''],
    ['GET /people/Ann/feed', undefined, 200, '"next":null'],
    ['GET /machines', undefined, 200, '"name":"North"'],
    ['GET /', undefined, 200, 'Trackside'],
  ],
  interview: [
    ['Push or pull: how do you decide?', 'Count both. Push costs one write for each follower, at every post. Pull costs one question for each author that somebody follows, at every look. People look far more often than they write, so push wins for nearly everybody. Only for somebody with a million followers it’s the other way round. That’s why big feeds do both.'],
    ['Nina has 1,000 followers, and then two people leave. What happens to her posts?', 'Now she’s no star any more, so nobody fetches her list. But what she wrote as a star was never handed out, and it vanishes from all feeds. So don’t work it out again each time. Write down with the person that they’re a star, and keep it that way, also if some leave. If you ever want to take it back, hand out the missing posts first.'],
    ['Ben has 900 followers. Should he wait until his post is in 900 lists?', 'No. Save the post, answer him, and let a worker do the rest from a queue. Then a follower sees it a second later, which nobody notices. And if a server dies halfway, the worker starts again. That does no harm, as a list has each id only once.'],
    ['Your ids come from one counter. What if there are ten servers?', 'Ten counters would give the same numbers twice, and one counter for all is slow and can fail. A common way out is a number made of three parts: the time in milliseconds, the number of the server, and a small counter for each millisecond. Every server can make them alone, and they still sort by time, to within a few milliseconds. Twitter’s “Snowflake” works like this.'],
    ['Why does `before` take an id, and not the number of a page?', 'If three new posts come in while you read page 1, everything moves down by three, and page 2 begins with posts that you’ve just seen. An id is a fixed point. It’s also quicker: the machine goes straight to that place, and doesn’t have to count from the top.'],
    ['One of the four machines dies. What’s lost?', 'Here, a quarter of everything. So each key is kept on more than one machine: usually also on the next two on the ring, with two of three needed for reading and writing. The posts themselves have to be safe. The feeds are only copies: if one is gone, make a new one from the lists of those that somebody follows.'],
    ['Somebody hasn’t opened the app for a year. Do they still get every post?', 'It would be a waste. Many feeds are only kept for people who were there in the last few weeks. If somebody comes back after a year, their feed is collected once, like a pull, and after that they get everything again.'],
  ],
  takeaway: 'Do the work while writing, if people read more than they write. Do it while reading, for the few whom everybody follows. And keep the truth apart from the lists: those can always be made again.',
}
