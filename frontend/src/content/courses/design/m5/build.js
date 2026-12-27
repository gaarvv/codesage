// The build of module 5: short links, with an API, a database and names that nobody has yet.
import { asks, careful, survives, tidy, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, file } from '../parts.js'
import page from './page.js'

const LONG = 'https://trains.example/tickets?from=Porto&to=Lisbon'
const isOk = url => ({ send: { url }, status: 201 })
/** Makes a link, and remembers its code as `name`. */
const made = (name, url = LONG, wanted) => ['POST /links', { send: { url, ...(wanted && { code: wanted }) }, status: 201, keep: (kept, r) => { kept[name] = r.body?.code } }]
const leadsTo = (name, url = LONG) => [kept => `GET /${kept[name]}`, { status: 302, that: r => (r.headers.location === url ? null : `The short link should lead to ${url}, but it leads to ${r.headers.location ?? 'nowhere'}.`) }]
const text = v => typeof v === 'string' && v.trim() !== ''
const says = r => (text(r.body?.error) ? null : 'A refusal should say why, as {"error": "…"}. Throw a Refusal, and that happens by itself.')

/** Makes links to page 1, 2, 3 …, and gives back their codes. */
async function several({ http }, many) {
  const codes = []
  for (let n = 1; n <= many; n++) {
    const reply = await http('POST', '/links', { body: { url: `https://trains.example/${n}` } })
    if (reply.status !== 201 || !text(reply.body?.code)) throw new Error(`POST /links should answer 201 with a code, but answered ${reply.status}`)
    codes.push(reply.body.code)
  }
  return codes
}
/** One page of the list: the numbers in the addresses of its links, and the way to the next page. */
async function listed({ http }, query) {
  const reply = await http('GET', `/links${query}`)
  if (reply.status !== 200 || !Array.isArray(reply.body?.links)) throw new Error(`GET /links${query} should answer 200 with {"links": […], "next": …}, but answered ${reply.status}`)
  return { numbers: reply.body.links.map(l => Number(/\d+$/.exec(l.url)?.[0])), next: reply.body.next ?? null }
}

const SQL = /`[^`]*\b(?:SELECT|INSERT|UPDATE|DELETE)\b[^`]*`/gi
const isJava = own => Object.keys(own).some(f => f.endsWith('.java'))
const outside = java => java.replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\])*"/g, '""')

export default {
  open: ({ load }) => load('app.js'),
  database: files => files['schema.sql'] ?? '', // Java makes its tables from the entities
  page,
  intro: 'The railway puts its offers on posters. But nobody types an address of 80 letters from a poster. So the marketing people want short ones: seven signs, and off you go. They also want to know how many came. The web page is there, and it knows which requests it sends. Everything behind it is yours: the tables, the rules and the API.',
  steps: [
    '`POST /links` with `{"url": "https://…"}` makes a short link: 201, `/` and its code in `Location`, and `{"code": "aB3xY9z", "url": "https://…", "visits": 0}` as the answer. `RandomCodes` makes the codes: seven of the 62 signs, picked at random.',
    'With `"code": "summer-sale"` in the request, people pick their own: 3 to 30 letters, digits or hyphens. If it’s taken, answer 409. `links` is taken from the start, as the list lives there.',
    '`GET /aB3xY9z` sends people on to the long address with 302, and counts the visit, also if many come at once. `GET /links/aB3xY9z` shows the link and its `visits`, without counting. A code that never was is 404.',
    '`DELETE /links/aB3xY9z` takes a link back: 204. From then on, both of its addresses answer 410, gone. Nobody else ever gets that code: somebody may still have it in an old e-mail.',
    '`GET /links?limit=20&after=…` gives `{"links": […], "next": …}`, the newest first, without those that were taken back. `next` is what goes into `after` for the next page, and `null` on the last one. `limit` is 20 if nobody says, and anything but 1 to 100 is a 400.',
    'Only what starts with `http://` or `https://` gets a link. Anything else is a 400. Throw a `Refusal` whenever you say no, and the page shows its message.',
    'Then open the app and make a few links. And think ahead: what happens if a code comes up at random that somebody has already?',
  ],
  given: [
    file('CodeMaker.java code-maker.js', `
/** Thinks of codes for new links. */
interface CodeMaker {
  /** A code such as aB3xY9z. It knows nothing about the codes that are taken. */
  String next();
}
`, `
/**
 * Thinks of codes for new links. JavaScript has no interfaces, so this class only
 * shows what every code maker can do: write \`extends CodeMaker\`, and your own next().
 */
class CodeMaker {
  /** A code such as aB3xY9z. It knows nothing about the codes that are taken. */
  next() {
    throw new Error('Every code maker needs a next of its own')
  }
}

module.exports = { CodeMaker }
`),
    file('Refusal.java refusal.js', `
/** Throw one of these to say no: new Refusal(HttpStatus.CONFLICT, "That name is taken"). */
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
/** Throw one of these to say no: new Refusal(409, 'That name is taken'). */
class Refusal extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

module.exports = { Refusal }
`),
    either(undefined, { name: 'db.js', code: `const { Pool } = require('pg')

module.exports = new Pool({ connectionString: process.env.DATABASE_URL })
` }),
    either(undefined, { name: 'app.js', code: `const path = require('node:path')
const express = require('express')
const db = require('./db')
const { LinkService } = require('./link-service')
const { linkRoutes } = require('./link-routes')
const { RandomCodes } = require('./random-codes')
const { Refusal } = require('./refusal')

const service = new LinkService(db, new RandomCodes())

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))
app.use(linkRoutes(service))

// Turns each Refusal into an answer that the web page can read.
app.use((err, req, res, next) => {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
})

module.exports = app
` }),
  ],
  adds: either({
    'Link.java': `@Entity
class Link {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  // What else does a link have? And what should the table refuse?

  protected Link() {}
}
`,
    'Links.java': `interface Links extends JpaRepository<Link, Long> {
}
`,
    'RandomCodes.java': `@Component
class RandomCodes implements CodeMaker {
  private static final String SIGNS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

  @Override
  public String next() {
    return "poster";
  }
}
`,
    'LinkService.java': `@Service
class LinkService {
  private final Links links;
  private final CodeMaker codes;

  LinkService(Links links, CodeMaker codes) {
    this.links = links;
    this.codes = codes;
  }

  // The rules: make a link, follow it, take it back, and list them.
}
`,
    'LinkController.java': `/** Turns requests into calls to the service, and its answers into statuses. */
@RestController
class LinkController {
  private final LinkService service;

  LinkController(LinkService service) {
    this.service = service;
  }

  // For the short links themselves, use @GetMapping("/{code:[0-9A-Za-z-]+}").
  // With only {code}, index.html would be taken for a short link too.
}
`,
  }, {
    'schema.sql': `CREATE TABLE links (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY
  -- What else does a link have? And what should the table refuse?
);
`,
    'random-codes.js': `const { CodeMaker } = require('./code-maker')

const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

class RandomCodes extends CodeMaker {
  next() {
    return 'poster'
  }
}

module.exports = { RandomCodes }
`,
    'link-service.js': `const { Refusal } = require('./refusal')

class LinkService {
  #db
  #codes

  /** @param codes a CodeMaker */
  constructor(db, codes) {
    this.#db = db
    this.#codes = codes
  }

  // The rules: make a link, follow it, take it back, and list them.
}

module.exports = { LinkService }
`,
    'link-routes.js': `const express = require('express')

/** Turns requests into calls to the service, and its answers into statuses. */
function linkRoutes(service) {
  const router = express.Router()

  // router.post('/links', async (req, res) => { … })

  return router
}

module.exports = { linkRoutes }
`,
  }),
  solution: either({
    'Link.java': `@Entity
class Link {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(nullable = false, unique = true, length = 30)
  private String code;

  @Column(nullable = false, length = 2000)
  private String url;

  private long visits;

  /** The row stays after a link was taken back, so that nobody else ever gets its code. */
  private boolean gone;

  protected Link() {}

  Link(String code, String url) {
    this.code = code;
    this.url = url;
  }

  Long getId() {
    return id;
  }

  String getCode() {
    return code;
  }

  String getUrl() {
    return url;
  }

  long getVisits() {
    return visits;
  }

  boolean isGone() {
    return gone;
  }
}
`,
    'Links.java': `interface Links extends JpaRepository<Link, Long> {
  Optional<Link> findByCode(String code);

  List<Link> findByGoneFalseAndIdLessThanOrderByIdDesc(long id, Pageable page);

  /** The database does the adding, so many visits at once all count. */
  @Transactional
  @Modifying
  @Query("UPDATE Link l SET l.visits = l.visits + 1 WHERE l.id = :id")
  void countVisit(long id);

  /** Only touches this one column, so no visit gets lost that comes at the same moment. */
  @Transactional
  @Modifying
  @Query("UPDATE Link l SET l.gone = true WHERE l.id = :id")
  void takeBack(long id);
}
`,
    'RandomCodes.java': `@Component
class RandomCodes implements CodeMaker {
  private static final String SIGNS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  private static final int LENGTH = 7;

  @Override
  public String next() {
    StringBuilder code = new StringBuilder();
    for (int i = 0; i < LENGTH; i++) {
      code.append(SIGNS.charAt(ThreadLocalRandom.current().nextInt(SIGNS.length())));
    }
    return code.toString();
  }
}
`,
    'LinkService.java': `@Service
class LinkService {
  private static final int TRIES = 10;
  private static final int MOST_ON_A_PAGE = 100;

  private final Links links;
  private final CodeMaker codes;

  LinkService(Links links, CodeMaker codes) {
    this.links = links;
    this.codes = codes;
  }

  /** @param next goes into "after" for the next page, and is null on the last one */
  record LinkPage(List<Link> links, Long next) {}

  /** @param wanted the code that somebody has picked, or null */
  Link make(String url, String wanted) {
    if (url == null || !url.matches("https?://\\\\S+") || url.length() > 2000) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "The address has to start with http:// or https://");
    }
    return wanted == null ? withRandomCode(url) : withCode(wanted, url);
  }

  private Link withCode(String code, String url) {
    if (!code.matches("[0-9A-Za-z-]{3,30}")) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "A name has 3 to 30 letters, digits or hyphens");
    }
    if (code.equals("links")) throw new Refusal(HttpStatus.CONFLICT, "That name is ours");
    try {
      return links.save(new Link(code, url));
    } catch (DataIntegrityViolationException e) {
      throw new Refusal(HttpStatus.CONFLICT, "That name is taken");
    }
  }

  /** Doesn't ask whether a code is free. It tries, and the table says no if it isn't. */
  private Link withRandomCode(String url) {
    for (int i = 0; i < TRIES; i++) {
      try {
        return links.save(new Link(codes.next(), url));
      } catch (DataIntegrityViolationException e) {
        // Somebody has it already. The next one, please.
      }
    }
    throw new Refusal(HttpStatus.SERVICE_UNAVAILABLE, "We can't think of a free name right now");
  }

  Link find(String code) {
    Link link = links.findByCode(code).orElseThrow(() -> new Refusal(HttpStatus.NOT_FOUND, "There's no such link"));
    if (link.isGone()) throw new Refusal(HttpStatus.GONE, "This link was taken back");
    return link;
  }

  /** Counts a visit, and says where it goes. */
  String follow(String code) {
    Link link = find(code);
    links.countVisit(link.getId());
    return link.getUrl();
  }

  void takeBack(String code) {
    links.takeBack(find(code).getId());
  }

  LinkPage list(Long after, int limit) {
    if (limit < 1 || limit > MOST_ON_A_PAGE) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "The limit is from 1 to " + MOST_ON_A_PAGE);
    }
    long before = after == null ? Long.MAX_VALUE : after;
    List<Link> found = links.findByGoneFalseAndIdLessThanOrderByIdDesc(before, PageRequest.of(0, limit + 1));
    if (found.size() <= limit) return new LinkPage(found, null);
    List<Link> shown = found.subList(0, limit);
    return new LinkPage(shown, shown.getLast().getId());
  }
}
`,
    'LinkController.java': `/** Turns requests into calls to the service, and its answers into statuses. */
@RestController
class LinkController {
  private final LinkService service;

  LinkController(LinkService service) {
    this.service = service;
  }

  record Wish(String url, String code) {}

  record Shown(String code, String url, long visits) {
    static Shown of(Link link) {
      return new Shown(link.getCode(), link.getUrl(), link.getVisits());
    }
  }

  record ShownPage(List<Shown> links, Long next) {}

  @PostMapping("/links")
  ResponseEntity<Shown> make(@RequestBody Wish wish) {
    Link link = service.make(wish.url(), wish.code());
    return ResponseEntity.created(URI.create("/" + link.getCode())).body(Shown.of(link));
  }

  // The pattern leaves files such as index.html alone.
  @GetMapping("/{code:[0-9A-Za-z-]+}")
  ResponseEntity<Void> follow(@PathVariable String code) {
    return ResponseEntity.status(HttpStatus.FOUND).header("Location", service.follow(code)).build();
  }

  @GetMapping("/links/{code}")
  Shown one(@PathVariable String code) {
    return Shown.of(service.find(code));
  }

  @DeleteMapping("/links/{code}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void takeBack(@PathVariable String code) {
    service.takeBack(code);
  }

  @GetMapping("/links")
  ShownPage list(@RequestParam(required = false) Long after, @RequestParam(defaultValue = "20") int limit) {
    LinkService.LinkPage page = service.list(after, limit);
    return new ShownPage(page.links().stream().map(Shown::of).toList(), page.next());
  }
}
`,
  }, {
    'schema.sql': `CREATE TABLE links (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code text NOT NULL UNIQUE,
  url text NOT NULL,
  visits bigint NOT NULL DEFAULT 0,
  -- The row stays after a link was taken back, so that nobody else ever gets its code.
  gone boolean NOT NULL DEFAULT false
);
`,
    'random-codes.js': `const { randomInt } = require('node:crypto')
const { CodeMaker } = require('./code-maker')

const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const LENGTH = 7

class RandomCodes extends CodeMaker {
  next() {
    return Array.from({ length: LENGTH }, () => SIGNS[randomInt(SIGNS.length)]).join('')
  }
}

module.exports = { RandomCodes }
`,
    'link-service.js': `const { Refusal } = require('./refusal')

const TRIES = 10
const MOST_ON_A_PAGE = 100

const shown = ({ code, url, visits }) => ({ code, url, visits: Number(visits) })

class LinkService {
  #db
  #codes

  /** @param codes a CodeMaker */
  constructor(db, codes) {
    this.#db = db
    this.#codes = codes
  }

  /** @param wanted the code that somebody has picked, if any */
  async make(url, wanted) {
    if (typeof url !== 'string' || !/^https?:\\/\\/\\S+$/.test(url) || url.length > 2000) {
      throw new Refusal(400, 'The address has to start with http:// or https://')
    }
    return wanted === undefined ? this.#withRandomCode(url) : this.#withCode(wanted, url)
  }

  async #withCode(code, url) {
    if (typeof code !== 'string' || !/^[0-9A-Za-z-]{3,30}$/.test(code)) {
      throw new Refusal(400, 'A name has 3 to 30 letters, digits or hyphens')
    }
    if (code === 'links') throw new Refusal(409, 'That name is ours')
    const link = await this.#insert(code, url)
    if (!link) throw new Refusal(409, 'That name is taken')
    return link
  }

  /** Doesn’t ask whether a code is free. It tries, and the table says no if it isn’t. */
  async #withRandomCode(url) {
    for (let i = 0; i < TRIES; i++) {
      const link = await this.#insert(this.#codes.next(), url)
      if (link) return link
    }
    throw new Refusal(503, 'We can’t think of a free name right now')
  }

  /** Gives back the new link, or undefined if somebody has that code. */
  async #insert(code, url) {
    const { rows } = await this.#db.query(
      'INSERT INTO links (code, url) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING RETURNING *',
      [code, url],
    )
    return rows[0] && shown(rows[0])
  }

  async find(code) {
    const { rows: [link] } = await this.#db.query('SELECT * FROM links WHERE code = $1', [code])
    if (!link) throw new Refusal(404, 'There’s no such link')
    if (link.gone) throw new Refusal(410, 'This link was taken back')
    return shown(link)
  }

  /** Counts a visit, and says where it goes. The database does the adding, so many at once all count. */
  async follow(code) {
    const { url } = await this.find(code)
    await this.#db.query('UPDATE links SET visits = visits + 1 WHERE code = $1', [code])
    return url
  }

  async takeBack(code) {
    await this.find(code)
    await this.#db.query('UPDATE links SET gone = true WHERE code = $1', [code])
  }

  /** @param after the \`next\` of the page before, if there was one */
  async list(after, limit) {
    if (!Number.isInteger(limit) || limit < 1 || limit > MOST_ON_A_PAGE) {
      throw new Refusal(400, \`The limit is from 1 to \${MOST_ON_A_PAGE}\`)
    }
    if (after !== undefined && !/^\\d{1,18}$/.test(after)) throw new Refusal(400, 'There’s no such page')
    const { rows } = await this.#db.query(
      'SELECT * FROM links WHERE NOT gone AND ($1::bigint IS NULL OR id < $1) ORDER BY id DESC LIMIT $2',
      [after ?? null, limit + 1],
    )
    const next = rows.length > limit ? String(rows[limit - 1].id) : null
    return { links: rows.slice(0, limit).map(shown), next }
  }
}

module.exports = { LinkService }
`,
    'link-routes.js': `const express = require('express')

/** Turns requests into calls to the service, and its answers into statuses. */
function linkRoutes(service) {
  const router = express.Router()

  router.post('/links', async (req, res) => {
    const { url, code } = req.body
    const link = await service.make(url, code)
    res.status(201).location(\`/\${link.code}\`).json(link)
  })

  router.get('/links', async (req, res) => {
    const { after, limit = '20' } = req.query
    res.json(await service.list(after, Number(limit)))
  })

  router.get('/links/:code', async (req, res) => {
    res.json(await service.find(req.params.code))
  })

  router.delete('/links/:code', async (req, res) => {
    await service.takeBack(req.params.code)
    res.status(204).end()
  })

  router.get('/:code', async (req, res) => {
    res.redirect(302, await service.follow(req.params.code))
  })

  return router
}

module.exports = { linkRoutes }
`,
  }),
  hints: [
    'Begin with the «entity¦table»: `code` and `url`, both never missing, `code` never twice. `visits` starts at 0, and `gone` at false. A link that was taken back keeps its row. Then nobody else can get its code.',
    'Don’t ask first whether a code is free. Two people can ask at the same moment, and both hear yes. Just «save it, and catch the `DataIntegrityViolationException`¦insert it with `ON CONFLICT (code) DO NOTHING RETURNING *`, and see whether a row comes back». For a name that somebody picked, that’s a 409. For a random one, try the next.',
    'Counting is one step in the database: «`@Modifying @Query("UPDATE Link l SET l.visits = l.visits + 1 WHERE l.id = :id")`, with `@Transactional`¦`UPDATE links SET visits = visits + 1 WHERE code = $1`». For the pages, take the links with a smaller id than the last one you showed, and one more than `limit`.',
  ],
  checks: [
    ...works(
      asks('A long address gets a short link',
        ['POST /links', { send: { url: LONG }, status: 201, has: { url: LONG, visits: 0 }, that: r => (!/^[0-9A-Za-z]{7}$/.test(r.body.code ?? '') ? `The code should have seven letters and digits, but it’s ${JSON.stringify(r.body.code)}.` : r.headers.location !== `/${r.body.code}` ? `Location should be /${r.body.code}, but it’s ${r.headers.location ?? 'missing'}.` : null), keep: (kept, r) => { kept.a = r.body.code } }],
        leadsTo('a'),
        made('b', 'https://trains.example/map'),
        leadsTo('b', 'https://trains.example/map'), leadsTo('a')),
      asks('People can pick the name', made('own', LONG, 'summer-sale'), ['GET /summer-sale', { status: 302 }], ['GET /links/summer-sale', { has: { code: 'summer-sale', url: LONG } }]),
      asks('A name that’s taken stays with its owner',
        made('own', LONG, 'summer-sale'),
        ['POST /links', { send: { url: 'https://elsewhere.example', code: 'summer-sale' }, status: 409, that: says }],
        ['POST /links', { send: { url: LONG, code: 'links' }, status: 409, that: says }],
        leadsTo('own')),
      asks('Visits are counted, and looking isn’t a visit',
        made('a'), made('b'), leadsTo('a'), leadsTo('a'), leadsTo('b'), leadsTo('a'),
        [kept => `GET /links/${kept.a}`, { has: { visits: 3 } }],
        [kept => `GET /links/${kept.a}`, { has: { visits: 3 } }],
        [kept => `GET /links/${kept.b}`, { has: { visits: 1 } }]),
      asks('A code that never was is 404', ['GET /nothing', { status: 404 }], ['GET /links/nothing', { status: 404, that: says }], ['DELETE /links/nothing', { status: 404 }]),
      asks('A link that was taken back is gone',
        made('a'), made('b'),
        [kept => `DELETE /links/${kept.a}`, { status: 204 }],
        [kept => `GET /${kept.a}`, { status: 410 }],
        [kept => `GET /links/${kept.a}`, { status: 410, that: says }],
        leadsTo('b')),
      check('The list comes in pages, the newest first', async t => {
        await several(t, 5)
        const first = await listed(t, '?limit=2')
        t.assert.equal(first.numbers, [5, 4], 'the first page of five links')
        const second = await listed(t, `?limit=2&after=${encodeURIComponent(first.next)}`)
        const third = await listed(t, `?limit=2&after=${encodeURIComponent(second.next)}`)
        t.assert.equal([second.numbers, third.numbers, third.next], [[3, 2], [1], null], 'pages two and three, and what comes after them,')
      }),
    ),
    ...careful(
      check('Only web addresses get a link', async ({ http }) => {
        for (const url of ['trains.example', 'javascript:alert(1)', 'ftp://trains.example', '', undefined]) {
          const { status } = await http('POST', '/links', { body: { url } })
          if (status !== 400) throw new Error(`The address ${url === undefined ? 'that is missing' : JSON.stringify(url)} should be refused with 400, but the answer was ${status}.`)
        }
        const { body } = await http('GET', '/links')
        if (body?.links?.length !== 0) throw new Error('An address was refused, but it’s in the list now.')
      }),
      check('Names that wouldn’t work are refused', async ({ http }) => {
        for (const name of ['a/b', 'two words', 'ab', 'x'.repeat(31), 'índice']) {
          const { status } = await http('POST', '/links', { body: { url: LONG, code: name } })
          if (status !== 400) throw new Error(`The name ${JSON.stringify(name)} should be refused with 400, but the answer was ${status}.`)
        }
      }),
      asks('Nobody else gets the name of a link that’s gone', made('own', LONG, 'summer-sale'), ['DELETE /links/summer-sale', { status: 204 }], ['POST /links', { send: { url: LONG, code: 'summer-sale' }, status: 409 }], ['GET /summer-sale', { status: 410 }]),
      check('Twenty at the same moment are twenty visits', async t => {
        const [link] = await several(t, 1)
        await Promise.all(Array.from({ length: 20 }, () => t.http('GET', `/${link}`)))
        t.assert.equal((await t.http('GET', `/links/${link}`)).body?.visits, 20, 'the visits, after twenty people came at once,')
      }),
      check('The pages stay right while links come and go', async t => {
        const codes = await several(t, 6)
        const one = await listed(t, '?limit=2')
        await t.http('DELETE', `/links/${codes[4]}`) // the last one on page one
        await t.http('DELETE', `/links/${codes[2]}`)
        for (const n of [7, 8, 9]) await t.http('POST', '/links', { body: { url: `https://trains.example/${n}` } })
        const two = await listed(t, `?limit=2&after=${encodeURIComponent(one.next)}`)
        t.assert.equal([one.numbers, two.numbers], [[6, 5], [4, 2]], 'pages one and two, with three new links and two deleted ones in between,')
      }),
      asks('The web page still gets through', ['GET /', { that: r => (/<title>Short links/.test(r.body) ? null : 'The web page should be at /, but something else answered. Does one of your paths catch index.html?') }]),
      check('The list never gets too long', async t => {
        await several(t, 21)
        const { numbers, next } = await listed(t, '')
        t.assert.equal([numbers.length, next === null], [20, false], 'how many of 21 links are on a page if nobody says, and whether that’s all,')
        for (const limit of [0, -1, 101, 'many']) {
          const { status } = await t.http('GET', `/links?limit=${limit}`)
          if (status !== 400) throw new Error(`GET /links?limit=${limit} should answer 400, but answered ${status}.`)
        }
      }),
    ),
    ...survives(
      check('Every link gets a code of its own', async t => {
        const codes = await several(t, 5)
        t.assert.equal(new Set(codes).size, 5, 'how many different codes five links have')
      }),
      check('No link leads to somebody else’s address', async t => {
        const codes = await several(t, 4)
        for (const [i, link] of codes.entries()) {
          const { headers } = await t.http('GET', `/${link}`)
          t.assert.equal(headers.location, `https://trains.example/${i + 1}`, `where link number ${i + 1} leads, after three more were made,`)
        }
      }),
      check('A code that’s gone doesn’t come back', async t => {
        const [first] = await several(t, 1)
        await t.http('DELETE', `/links/${first}`)
        const [second] = await several(t, 1)
        t.assert.equal([second === first, (await t.http('GET', `/${first}`)).status], [false, 410], 'whether a new link has the code of one that’s gone, and what the old one answers,')
      }),
      check('Names that people picked are left alone', async t => {
        const { body } = await t.http('POST', '/links', { body: { url: LONG, code: 'tired-1' } })
        const codes = await several(t, 2)
        t.assert.equal([body?.code, codes.includes('tired-1')], ['tired-1', false], 'the name that somebody picked, and whether a random link has it too,')
      }),
    ),
    ...tidy(
      ['The table itself refuses a code that’s there', (all, own) => (isJava(own) ? /@Column\([^)]*unique\s*=\s*true/.test(all) || /uniqueConstraints/.test(all) : /\bcode\b[^,]*\b(?:UNIQUE|PRIMARY\s+KEY)\b|UNIQUE\s*\(\s*code\s*\)|UNIQUE\s+INDEX/i.test(own['schema.sql'] ?? '')), '«Put `@Column(nullable = false, unique = true)` above the code.¦Make `code` `NOT NULL UNIQUE`.» Looking first isn’t enough: between looking and writing, somebody else can come along.'],
      ['The database does the counting', (all, own) => (isJava(own) ? !/visits\s*(?:\+\+|\+=)|(?:\+\+|--)\s*(?:this\.)?visits|visits\(\)\s*\+\s*1|visits\s*\+\s*1/i.test(outside(all)) || /@Lock|@Version/.test(all) : /visits\s*=\s*(?:\w+\.)?visits\s*\+\s*1/i.test(all) || /INSERT\s+INTO\s+\w*visits?/i.test(all)), 'Two people read 41, and both write 42. Let the database add one, with a single «`@Modifying` query¦`UPDATE`»: `SET visits = visits + 1`.'],
      ['The service takes any CodeMaker', all => { const service = bodyOf(all, 'LinkService'); return /codes/i.test(service) && !/\bRandomCodes\b/.test(service) }, 'The service should get a `CodeMaker` from outside, and not know `RandomCodes` by name. Then we can give it another one.'],
      ['Requests here, rules there', (all, own) => (isJava(own) ? !/\bLinks\b|Repository/.test(outside(bodyOf(all, 'LinkController'))) : !/\b(?:SELECT|INSERT|UPDATE|DELETE)\s+(?:\*|INTO|FROM|links)|require\(['"]\.\/db['"]\)/i.test(own['link-routes.js'] ?? '')), 'The «controller¦routes» only turn requests into calls. What’s allowed and what stands in the table belongs to `LinkService`.'],
      ['Nobody’s text gets into the SQL', (all, own) => isJava(own) || !(all.match(SQL) ?? []).some(q => /\$\{(?!\s*[A-Z_]+\s*\})/.test(q)), '«¦Write `$1` in the query, and give the value separately. A name like `x\'; DROP TABLE links` is then only a name.»'],
    ),
  ],
  rule: {
    name: 'A tired code maker',
    story: 'It works, and the posters are printed. But seven signs at random can come up twice. With millions of links, that will happen one day, and nobody will be watching. So we don’t wait for it: `TiredCodes` says every code four times before it thinks of a new one.',
    stays: true, // it takes the place of RandomCodes, and nobody wants that at home
    files: [
      file('TiredCodes.java tired-codes.js', `
/** Says every code four times: tired-1, tired-1, tired-1, tired-1, tired-2 … Spring uses this one now. */
@Component
@Primary
class TiredCodes implements CodeMaker {
  private final AtomicInteger calls = new AtomicInteger();

  @Override
  public String next() {
    return "tired-" + (calls.getAndIncrement() / 4 + 1);
  }
}
`, `
const { CodeMaker } = require('./code-maker')

/** Says every code four times: tired-1, tired-1, tired-1, tired-1, tired-2 … */
class TiredCodes extends CodeMaker {
  #calls = 0

  next() {
    return \`tired-\${Math.floor(this.#calls++ / 4) + 1}\`
  }
}

module.exports = { TiredCodes }
`),
      either(undefined, { name: 'app.js', code: `const express = require('express')
const db = require('./db')
const { LinkService } = require('./link-service')
const { linkRoutes } = require('./link-routes')
const { Refusal } = require('./refusal')
const { TiredCodes } = require('./tired-codes')

const service = new LinkService(db, new TiredCodes())

const app = express()
app.use(express.json())
app.use(linkRoutes(service))
app.use((err, req, res, next) => {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
})

module.exports = app
` }),
    ],
  },
  home: [
    file('LinkServiceTest.java link-service.test.js', `
@SpringBootTest
class LinkServiceTest {
  @Autowired
  private Links links;

  private LinkService service;

  /** Says every code twice. */
  private static CodeMaker stutter() {
    AtomicInteger calls = new AtomicInteger();
    return () -> "code-" + calls.getAndIncrement() / 2;
  }

  @BeforeEach
  void startEmpty() {
    links.deleteAll();
    service = new LinkService(links, stutter());
  }

  @Test
  void aCodeThatIsTakenIsNeverUsedAgain() {
    Link first = service.make("https://example.com/1", null);
    Link second = service.make("https://example.com/2", null);
    assertNotEquals(first.getCode(), second.getCode());
    assertEquals("https://example.com/1", service.find(first.getCode()).getUrl());
  }

  @Test
  void aNameBelongsToWhoeverCameFirst() {
    service.make("https://example.com/1", "sale");
    assertThrows(Refusal.class, () -> service.make("https://example.com/2", "sale"));
    assertEquals("https://example.com/1", service.find("sale").getUrl());
  }

  @Test
  void onlyVisitsCount() {
    service.make("https://example.com", "sale");
    service.follow("sale");
    service.follow("sale");
    assertEquals(2, service.find("sale").getVisits());
  }

  @Test
  void aLinkThatWasTakenBackIsGone() {
    service.make("https://example.com", "sale");
    service.takeBack("sale");
    Refusal refusal = assertThrows(Refusal.class, () -> service.follow("sale"));
    assertEquals(HttpStatus.GONE, refusal.status);
  }
}
`, `
const { test, after } = require('node:test')
const assert = require('node:assert/strict')

// These tests need a database. Without one, they’re skipped, and say so.
const skip = process.env.DATABASE_URL ? false : 'Set DATABASE_URL to run these'
const db = require('./db')
const { LinkService } = require('./link-service')

// All links that are made here begin with this. So your own links are left alone.
const mine = \`test-\${Date.now()}\`

/** Says every code twice. */
let calls = 0
const service = new LinkService(db, { next: () => \`\${mine}-\${Math.floor(calls++ / 2)}\` })

after(async () => {
  if (!skip) await db.query('DELETE FROM links WHERE code LIKE $1', [\`\${mine}%\`])
  await db.end()
})

test('a code that is taken is never used again', { skip }, async () => {
  const first = await service.make('https://example.com/1')
  const second = await service.make('https://example.com/2')
  assert.notEqual(first.code, second.code)
  assert.equal((await service.find(first.code)).url, 'https://example.com/1')
})

test('a name belongs to whoever came first', { skip }, async () => {
  await service.make('https://example.com/1', \`\${mine}-sale\`)
  await assert.rejects(service.make('https://example.com/2', \`\${mine}-sale\`), { status: 409 })
  assert.equal((await service.find(\`\${mine}-sale\`)).url, 'https://example.com/1')
})

test('only visits count, and all at once count too', { skip }, async () => {
  await service.make('https://example.com', \`\${mine}-party\`)
  await Promise.all(Array.from({ length: 20 }, () => service.follow(\`\${mine}-party\`)))
  assert.equal((await service.find(\`\${mine}-party\`)).visits, 20)
})

test('a link that was taken back is gone', { skip }, async () => {
  await service.make('https://example.com', \`\${mine}-winter\`)
  await service.takeBack(\`\${mine}-winter\`)
  await assert.rejects(service.follow(\`\${mine}-winter\`), { status: 410 })
})
`),
  ],
  live: [
    ['POST /links', { url: 'https://example.com/a', code: 'poster' }, 201, '"code":"poster"'],
    ['POST /links', { url: 'https://example.com/b', code: 'poster' }, 409, 'error'],
    ['GET /poster', undefined, 302, ''],
    ['GET /links/poster', undefined, 200, '"visits":1'],
    ['GET /links', undefined, 200, '"next":null'],
    ['DELETE /links/poster', undefined, 204, ''],
    ['GET /poster', undefined, 410, 'error'],
    ['GET /', undefined, 200, 'Short links'],
  ],
  interview: [
    ['How long do the codes have to be?', 'Seven signs out of 62 give 3.5 trillion codes. With 100 million links a year, that lasts for ages. More important: they stay mostly empty, so a random code is nearly always free at the first try. After ten billion links, 1 in 350 is taken, and then it takes a second one.'],
    ['Why not simply count up and write the number in base 62?', 'That never clashes, and the codes are shorter. But everybody can see how many links there are, and try the ones next to theirs. And all servers need numbers from one place. Many systems give each server a block of a thousand numbers for that.'],
    ['301 or 302: which one, and why?', '301 means “moved for good”. Browsers remember that and don’t ask again, which saves work. But then you can’t count visits any more, and can’t take the link back for those people. With 302, everybody comes past every time.'],
    ['Two people want the name “sale” at the same moment. What happens?', 'Both inserts reach the database, and its unique index lets one in. The other gets an error, which we turn into a 409. If we’d asked first whether it’s free, both might have heard yes.'],
    ['Somebody shortens the address of a site that steals passwords. What can you do?', 'Check addresses against a list of known bad sites, when the link is made and again later, as sites change. Let people report links, and take them back: 410 for everybody at once, as nobody has cached a 302. And limit how many links one visitor can make per hour.'],
    ['The table has a billion rows, and 100,000 people a second open links. What gets slow first?', 'Finding a link stays fast, thanks to the index on the code. But one database can’t answer that often. Most people want the same few links, so a cache in front takes nearly all of it. Counting is the next problem: collect visits, and write them down every few seconds. You’ll draw exactly that in the next module.'],
    ['Why is the cursor better than page numbers here?', 'New links come in at the top all the time. With page numbers, everything moves down, and people see links twice. With “everything before this id”, the place stays the same. And the database doesn’t have to walk past all the rows before it.'],
  ],
  takeaway: 'An API that says what happened, a table that refuses nonsense, and a program that tries again when it’s told no. That holds up when many come at once.',
}
