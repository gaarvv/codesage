// The build of module 7: a leaderboard. Redis keeps the order, the database keeps the truth.
import { asks, careful, survives, tidy, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, drawn, file, neat } from '../parts.js'
import page from './page.js'

const SCHEMA = `CREATE TABLE players (
  name text PRIMARY KEY,
  points bigint NOT NULL
);

-- So that the best ones are found quickly, also without Redis.
CREATE INDEX players_by_points ON players (points DESC);
`

const text = v => typeof v === 'string' && v.trim() !== ''
const says = r => (text(r.body?.error) ? null : 'A refusal should say why, as {"error": "…"}. Throw a Refusal, and that happens by itself.')
/** Somebody sees something. `more` is what the answer should have. */
const saw = (name, points, more) => ['POST /scores', { send: { name, points }, has: { name, ...more } }]

/** Several players at once. The names say who, and the numbers how many points. */
async function crowd({ http }, players) {
  for (const [name, points] of Object.entries(players)) {
    for (let left = points; left > 0; left -= 100) {
      const reply = await http('POST', '/scores', { body: { name, points: Math.min(left, 100) } })
      if (reply.status !== 200) throw new Error(`POST /scores should answer 200, but answered ${reply.status}`)
    }
  }
}
/** The league as [place, name, points]. Whoever shares a place may come in any order. */
async function league({ http }, limit = 100) {
  const reply = await http('GET', `/top?limit=${limit}`)
  if (reply.status !== 200 || !Array.isArray(reply.body)) throw new Error(`GET /top?limit=${limit} should answer 200 with a list, but answered ${reply.status}`)
  const rows = reply.body.map(p => [p.place, p.name, p.points])
  if (rows.some(([, , points], i) => i && points > rows[i - 1][2])) throw new Error('The league should begin with the most points, but it isn’t in order.')
  return rows.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))
}
const asked = async ({ http }) => {
  const { status, body } = await http('GET', '/ledger')
  if (status !== 200) throw new Error(`GET /ledger should say how often the database was asked, but it answered ${status}. Does one of your paths catch it?`)
  return body.asked
}
const SOME = { Ann: 40, Ben: 70, Cem: 20, Dee: 90, Eva: 55 }
const IN_ORDER = [[1, 'Dee', 90], [2, 'Ben', 70], [3, 'Eva', 55], [4, 'Ann', 40], [5, 'Cem', 20]]
const EVA = { place: 3, name: 'Eva', points: 55, next: { place: 2, name: 'Ben', points: 70 } }

/** Whether a file speaks to Redis itself. */
const REDIS = /StringRedisTemplate|opsFor(?:ZSet|Value|Hash|List|Set)|require\(['"](?:\.\/)?redis['"]\)|\bz(?:Add|IncrBy|Range\w*|Score|Count|Card|RevRank|Rank|Rem)\s*\(/
const others = (own, name) => Object.entries(own).filter(([f]) => !f.toLowerCase().replace(/\W/g, '').startsWith(name)).map(([, code]) => code).join('\n')

export default {
  open: ({ load }) => load('app.js'),
  database: SCHEMA, // Java makes its table from the entity
  page,
  intro: 'People stand by the track, watch trains, and get points for them: 3 for a tram, 50 for a steam engine. Now they want a league. A million of them, and every one wants to know: which place am I? The database knows the points, but it’s slow at places. So Redis gets a copy that’s always in order. You connect the two. Redis may go away at any time, and nobody should notice.',
  steps: [
    '`POST /scores` with `{"name": "Ann", "points": 50}` adds points, and answers with `{"place": 1, "name": "Ann", "points": 50}`: all her points, and the place she has now. A name has 1 to 20 characters, and there are 1 to 100 points at a time. Anything else is a 400.',
    '`GET /top?limit=10` is the list of the best, each with `place`, `name` and `points`. It’s 10 if nobody says, and anything but 1 to 100 is a 400. Whoever has the same points shares a place, and then some are left out: 1, 2, 2, 4.',
    '`GET /players/Eva` is one player, and `next` is who’s just ahead: `{"place": 3, "name": "Eva", "points": 55, "next": {"place": 2, "name": "Ben", "points": 70}}`. For the best one, `next` is `null`. Whoever isn’t in the league is a 404.',
    'Look at `Board` first: five questions about the league. `Ledger` answers them from the database, and it’s always right. Your `RedisBoard` answers the same questions from a sorted set, only faster. No other class talks to Redis.',
    'New points go to the database first. That’s where the truth is. Then Redis gets the new total.',
    'If Redis is empty, it gets everybody from the database, all in one go. Whoever gets points in the meantime keeps the newer total.',
    'If Redis doesn’t answer, the `Ledger` does. Slower, but right.',
    'The web page shows how often the database was asked. Once Redis has everybody, that number should stand still.',
  ],
  given: [
    file('Board.java board.js', `
/** How many points somebody has. */
record Score(String name, long points) {}

/** Whoever can answer questions about the league. */
interface Board {
  /** The n best ones, the most points first. */
  List<Score> best(int n);

  /** Empty for somebody who isn't in the league. */
  Optional<Long> pointsOf(String name);

  /** How many players have more points than this. */
  long better(long points);

  /** Whoever has the fewest points among those who have more than this. */
  Optional<Score> next(long points);
}
`, `
/**
 * Whoever can answer questions about the league. JavaScript has no interfaces, so
 * this class only shows what every board can do. A score is { name, points }.
 */
class Board {
  /** The n best ones, the most points first. */
  async best(n) {
    throw new Error('Every board needs a best of its own')
  }

  /** Null for somebody who isn’t in the league. */
  async pointsOf(name) {
    throw new Error('Every board needs a pointsOf of its own')
  }

  /** How many players have more points than this. */
  async better(points) {
    throw new Error('Every board needs a better of its own')
  }

  /** Whoever has the fewest points among those who have more than this, or null. */
  async next(points) {
    throw new Error('Every board needs a next of its own')
  }
}

module.exports = { Board }
`),
    file('Ledger.java ledger.js', `
@Entity
class Player {
  @Id
  @GeneratedValue
  private Long id;
  @Column(unique = true) // Two at the same moment, and the second one is refused.
  private String name;
  private long points;

  protected Player() {}

  Player(String name, long points) {
    this.name = name;
    this.points = points;
  }

  String getName() {
    return name;
  }

  long getPoints() {
    return points;
  }
}

interface Players extends JpaRepository<Player, Long> {
  Optional<Player> findByName(String name);

  /** The database does the adding, so nothing gets lost. Says how many rows it changed. */
  @Transactional
  @Modifying
  @Query("UPDATE Player p SET p.points = p.points + :more WHERE p.name = :name")
  int add(String name, long more);

  List<Player> findAllByOrderByPointsDesc(Pageable page);

  long countByPointsGreaterThan(long points);

  Optional<Player> findFirstByPointsGreaterThanOrderByPoints(long points);
}

/** The league in the database. It's always right, but with a million players it's slow. */
@Component
class Ledger implements Board {
  private final Players players;
  private final AtomicInteger asked = new AtomicInteger();

  Ledger(Players players) {
    this.players = players;
  }

  /** Adds points, and says how many there are now. Whoever is new starts with these. */
  long add(String name, int points) {
    if (players.add(name, points) == 0) {
      try {
        players.saveAndFlush(new Player(name, points));
      } catch (DataIntegrityViolationException e) {
        players.add(name, points); // Somebody else was quicker to add the name.
      }
    }
    return players.findByName(name).orElseThrow().getPoints();
  }

  /** The whole league. With a million players, you don't want to do that often. */
  List<Score> everybody() {
    asked.incrementAndGet();
    return players.findAll().stream().map(p -> new Score(p.getName(), p.getPoints())).toList();
  }

  @Override
  public List<Score> best(int n) {
    asked.incrementAndGet();
    return players.findAllByOrderByPointsDesc(PageRequest.of(0, n)).stream().map(p -> new Score(p.getName(), p.getPoints())).toList();
  }

  @Override
  public Optional<Long> pointsOf(String name) {
    asked.incrementAndGet();
    return players.findByName(name).map(Player::getPoints);
  }

  @Override
  public long better(long points) {
    asked.incrementAndGet();
    return players.countByPointsGreaterThan(points);
  }

  @Override
  public Optional<Score> next(long points) {
    asked.incrementAndGet();
    return players.findFirstByPointsGreaterThanOrderByPoints(points).map(p -> new Score(p.getName(), p.getPoints()));
  }

  /** How many questions it had to answer so far. */
  int asked() {
    return asked.get();
  }
}

/** Shows on the web page how often the database was asked. */
@RestController
class LedgerMeter {
  private final Ledger ledger;

  LedgerMeter(Ledger ledger) {
    this.ledger = ledger;
  }

  @GetMapping("/ledger")
  Map<String, Integer> asked() {
    return Map.of("asked", ledger.asked());
  }
}
`, `
const { Board } = require('./board')

// Postgres counts further than JavaScript can, so it gives us its numbers as text.
const score = ({ name, points }) => ({ name, points: Number(points) })

/** The league in the database. It’s always right, but with a million players it’s slow. */
class Ledger extends Board {
  #db

  /** How many questions it had to answer so far. */
  asked = 0

  constructor(db) {
    super()
    this.#db = db
  }

  /** Adds points, and says how many there are now. Whoever is new starts with these. */
  async add(name, points) {
    const { rows: [player] } = await this.#db.query(
      \`INSERT INTO players (name, points) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET points = players.points + excluded.points
       RETURNING *\`,
      [name, points],
    )
    return score(player).points
  }

  /** The whole league. With a million players, you don’t want to do that often. */
  async everybody() {
    return this.#ask('SELECT * FROM players')
  }

  async best(n) {
    return this.#ask('SELECT * FROM players ORDER BY points DESC LIMIT $1', [n])
  }

  async pointsOf(name) {
    const [player] = await this.#ask('SELECT * FROM players WHERE name = $1', [name])
    return player?.points ?? null
  }

  async better(points) {
    this.asked++
    const { rows } = await this.#db.query('SELECT count(*) AS many FROM players WHERE points > $1', [points])
    return Number(rows[0].many)
  }

  async next(points) {
    const [player] = await this.#ask('SELECT * FROM players WHERE points > $1 ORDER BY points LIMIT 1', [points])
    return player ?? null
  }

  async #ask(sql, values) {
    this.asked++
    const { rows } = await this.#db.query(sql, values)
    return rows.map(score)
  }
}

module.exports = { Ledger }
`),
    file('Refusal.java refusal.js', `
/** Throw one of these to say no: new Refusal(HttpStatus.NOT_FOUND, "There's no such player"). */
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
/** Throw one of these to say no: new Refusal(404, 'There’s no such player'). */
class Refusal extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

module.exports = { Refusal }
`),
    either(undefined, { name: 'redis.js', code: `const { createClient } = require('redis')

// Usually, commands wait until Redis is back. That can take long, and people are waiting
// with them. With disableOfflineQueue, a command fails at once, and we can ask somebody else.
const redis = createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })

// Without this line, the whole program would end when Redis goes away.
// The client keeps trying to reach it, all by itself.
redis.on('error', () => {})
redis.connect().catch(() => {})

module.exports = redis
` }),
    either(undefined, { name: 'schema.sql', code: SCHEMA }),
    either(undefined, { name: 'db.js', code: `const { Pool } = require('pg')

module.exports = new Pool({ connectionString: process.env.DATABASE_URL })
` }),
    either(undefined, { name: 'app.js', code: `const path = require('node:path')
const express = require('express')
const db = require('./db')
const { League } = require('./league')
const { leagueRoutes } = require('./league-routes')
const { Ledger } = require('./ledger')
const redis = require('./redis')
const { RedisBoard } = require('./redis-board')
const { Refusal } = require('./refusal')

const ledger = new Ledger(db)
const league = new League(ledger, new RedisBoard(redis))

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))
app.use(leagueRoutes(league))

// Shows on the web page how often the database was asked.
app.get('/ledger', (req, res) => {
  res.json({ asked: ledger.asked })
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
    'RedisBoard.java': `/** The league in Redis: a sorted set. It's quick, but only a copy. */
@Component
class RedisBoard {
  private static final String KEY = "league";

  private final StringRedisTemplate redis;

  RedisBoard(StringRedisTemplate redis) {
    this.redis = redis;
  }

  // First make it "implements Board", with the four questions from there.
  // Then: is it empty? Fill it with everybody. And write down one new total.
}
`,
    'League.java': `/** The rules of the league. The ledger has the truth, and Redis is quick. */
@Service
class League {
  private final Ledger ledger;
  private final RedisBoard redis;

  League(Ledger ledger, RedisBoard redis) {
    this.ledger = ledger;
    this.redis = redis;
  }

  // Add points, the best ones, and one player with whoever is next.
}
`,
    'LeagueController.java': `/** Turns requests into calls to the league. */
@RestController
class LeagueController {
  private final League league;

  LeagueController(League league) {
    this.league = league;
  }

  // POST /scores, GET /top and GET /players/{name}
}
`,
  }, {
    'redis-board.js': `const { Board } = require('./board')

const KEY = 'league'

/** The league in Redis: a sorted set. It’s quick, but only a copy. */
class RedisBoard extends Board {
  #redis

  constructor(redis) {
    super()
    this.#redis = redis
  }

  // First the four questions from Board.
  // Then: is it empty? Fill it with everybody. And write down one new total.
}

module.exports = { RedisBoard }
`,
    'league.js': `const { Refusal } = require('./refusal')

/** The rules of the league. The ledger has the truth, and Redis is quick. */
class League {
  #ledger
  #redis

  constructor(ledger, redis) {
    this.#ledger = ledger
    this.#redis = redis
  }

  // Add points, the best ones, and one player with whoever is next.
}

module.exports = { League }
`,
    'league-routes.js': `const express = require('express')

/** Turns requests into calls to the league. */
function leagueRoutes(league) {
  const router = express.Router()

  // POST /scores, GET /top and GET /players/:name

  return router
}

module.exports = { leagueRoutes }
`,
  }),
  solution: either({
    'RedisBoard.java': `/** The league in Redis: a sorted set. It's quick, but only a copy. No other class talks to Redis. */
@Component
class RedisBoard implements Board {
  private static final String KEY = "league";
  private static final double NO_END = Double.POSITIVE_INFINITY;

  private final StringRedisTemplate redis;

  RedisBoard(StringRedisTemplate redis) {
    this.redis = redis;
  }

  boolean isEmpty() {
    return !redis.hasKey(KEY);
  }

  /**
   * Brings in everybody with one command, so nobody ever sees half a league.
   * Whoever is there already has a newer total, and keeps it.
   */
  void fill(List<Score> everybody) {
    if (everybody.isEmpty()) return;
    Set<TypedTuple<String>> all = new HashSet<>();
    for (Score score : everybody) {
      all.add(TypedTuple.of(score.name(), (double) score.points()));
    }
    redis.opsForZSet().addIfAbsent(KEY, all);
  }

  void put(String name, long points) {
    redis.opsForZSet().add(KEY, name, points);
  }

  @Override
  public List<Score> best(int n) {
    return scores(redis.opsForZSet().reverseRangeWithScores(KEY, 0, n - 1));
  }

  @Override
  public Optional<Long> pointsOf(String name) {
    return Optional.ofNullable(redis.opsForZSet().score(KEY, name)).map(Double::longValue);
  }

  @Override
  public long better(long points) {
    return redis.opsForZSet().count(KEY, points + 1, NO_END);
  }

  @Override
  public Optional<Score> next(long points) {
    return scores(redis.opsForZSet().rangeByScoreWithScores(KEY, points + 1, NO_END, 0, 1)).stream().findFirst();
  }

  private static List<Score> scores(Set<TypedTuple<String>> found) {
    return found.stream().map(t -> new Score(t.getValue(), t.getScore().longValue())).toList();
  }
}
`,
    'League.java': `/** The rules of the league. The ledger has the truth, and Redis is quick. */
@Service
class League {
  private static final int MOST_POINTS = 100;
  private static final int MOST_IN_A_LIST = 100;

  private final Ledger ledger;
  private final RedisBoard redis;

  League(Ledger ledger, RedisBoard redis) {
    this.ledger = ledger;
    this.redis = redis;
  }

  record Place(long place, String name, long points) {}

  /** @param next whoever is just ahead, or null for the best one */
  record Standing(long place, String name, long points, Place next) {}

  Place add(String name, int points) {
    if (name == null || name.isBlank() || name.length() > 20) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "A name has 1 to 20 characters");
    }
    if (points < 1 || points > MOST_POINTS) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "There are 1 to " + MOST_POINTS + " points at a time");
    }
    long total = ledger.add(name, points); // The truth first. If this fails, nothing has happened.
    return ask(board -> {
      if (board == redis) redis.put(name, total);
      return placed(board, new Score(name, total));
    });
  }

  List<Place> top(int limit) {
    if (limit < 1 || limit > MOST_IN_A_LIST) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "The limit is from 1 to " + MOST_IN_A_LIST);
    }
    List<Place> places = new ArrayList<>();
    for (Score score : ask(board -> board.best(limit))) {
      boolean shared = !places.isEmpty() && places.getLast().points() == score.points();
      places.add(new Place(shared ? places.getLast().place() : places.size() + 1, score.name(), score.points()));
    }
    return places;
  }

  Standing find(String name) {
    return ask(board -> board.pointsOf(name).map(points -> {
      Place me = placed(board, new Score(name, points));
      Place next = board.next(points).map(score -> placed(board, score)).orElse(null);
      return new Standing(me.place(), name, points, next);
    })).orElseThrow(() -> new Refusal(HttpStatus.NOT_FOUND, "There's no such player"));
  }

  private static Place placed(Board board, Score score) {
    return new Place(board.better(score.points()) + 1, score.name(), score.points());
  }

  /** Asks Redis, and fills it first if it's empty. If Redis doesn't answer, the ledger does. */
  private <T> T ask(Function<Board, T> question) {
    try {
      if (redis.isEmpty()) redis.fill(ledger.everybody());
      return question.apply(redis);
    } catch (DataAccessException e) {
      return question.apply(ledger);
    }
  }
}
`,
    'LeagueController.java': `/** Turns requests into calls to the league. */
@RestController
class LeagueController {
  private final League league;

  LeagueController(League league) {
    this.league = league;
  }

  record Sighting(String name, int points) {}

  @PostMapping("/scores")
  League.Place add(@RequestBody Sighting sighting) {
    return league.add(sighting.name(), sighting.points());
  }

  @GetMapping("/top")
  List<League.Place> top(@RequestParam(defaultValue = "10") int limit) {
    return league.top(limit);
  }

  @GetMapping("/players/{name}")
  League.Standing one(@PathVariable String name) {
    return league.find(name);
  }
}
`,
  }, {
    'redis-board.js': `const { Board } = require('./board')

const KEY = 'league'

/** The league in Redis: a sorted set. It’s quick, but only a copy. No other class talks to Redis. */
class RedisBoard extends Board {
  #redis

  constructor(redis) {
    super()
    this.#redis = redis
  }

  async isEmpty() {
    return await this.#redis.exists(KEY) === 0
  }

  /**
   * Brings in everybody with one command, so nobody ever sees half a league.
   * Whoever is there already has a newer total, and keeps it.
   */
  async fill(everybody) {
    if (!everybody.length) return
    await this.#redis.zAdd(KEY, everybody.map(({ name, points }) => ({ value: name, score: points })), { condition: 'NX' })
  }

  async put(name, points) {
    await this.#redis.zAdd(KEY, { value: name, score: points })
  }

  async best(n) {
    const found = await this.#redis.zRangeWithScores(KEY, 0, n - 1, { REV: true })
    return found.map(({ value, score }) => ({ name: value, points: score }))
  }

  async pointsOf(name) {
    return this.#redis.zScore(KEY, name)
  }

  async better(points) {
    return this.#redis.zCount(KEY, points + 1, '+inf')
  }

  async next(points) {
    const [first] = await this.#redis.zRangeWithScores(KEY, points + 1, '+inf', { BY: 'SCORE', LIMIT: { offset: 0, count: 1 } })
    return first ? { name: first.value, points: first.score } : null
  }
}

module.exports = { RedisBoard }
`,
    'league.js': `const { Refusal } = require('./refusal')

const MOST_POINTS = 100
const MOST_IN_A_LIST = 100

const placed = async (board, { name, points }) => ({ place: await board.better(points) + 1, name, points })

/** The rules of the league. The ledger has the truth, and Redis is quick. */
class League {
  #ledger
  #redis

  constructor(ledger, redis) {
    this.#ledger = ledger
    this.#redis = redis
  }

  async add(name, points) {
    if (typeof name !== 'string' || !name.trim() || name.length > 20) {
      throw new Refusal(400, 'A name has 1 to 20 characters')
    }
    if (!Number.isInteger(points) || points < 1 || points > MOST_POINTS) {
      throw new Refusal(400, \`There are 1 to \${MOST_POINTS} points at a time\`)
    }
    const total = await this.#ledger.add(name, points) // The truth first. If this fails, nothing has happened.
    return this.#ask(async board => {
      if (board === this.#redis) await this.#redis.put(name, total)
      return placed(board, { name, points: total })
    })
  }

  async top(limit) {
    if (!Number.isInteger(limit) || limit < 1 || limit > MOST_IN_A_LIST) {
      throw new Refusal(400, \`The limit is from 1 to \${MOST_IN_A_LIST}\`)
    }
    const best = await this.#ask(board => board.best(limit))
    return best.map(({ name, points }) => ({ place: best.findIndex(other => other.points === points) + 1, name, points }))
  }

  async find(name) {
    const found = await this.#ask(async board => {
      const points = await board.pointsOf(name)
      if (points === null) return null
      const next = await board.next(points)
      return { ...await placed(board, { name, points }), next: next && await placed(board, next) }
    })
    if (!found) throw new Refusal(404, 'There’s no such player')
    return found
  }

  /** Asks Redis, and fills it first if it’s empty. If Redis doesn’t answer, the ledger does. */
  async #ask(question) {
    try {
      if (await this.#redis.isEmpty()) await this.#redis.fill(await this.#ledger.everybody())
      return await question(this.#redis)
    } catch {
      return question(this.#ledger)
    }
  }
}

module.exports = { League }
`,
    'league-routes.js': `const express = require('express')

/** Turns requests into calls to the league. */
function leagueRoutes(league) {
  const router = express.Router()

  router.post('/scores', async (req, res) => {
    const { name, points } = req.body
    res.json(await league.add(name, points))
  })

  router.get('/top', async (req, res) => {
    res.json(await league.top(Number(req.query.limit ?? 10)))
  })

  router.get('/players/:name', async (req, res) => {
    res.json(await league.find(req.params.name))
  })

  return router
}

module.exports = { leagueRoutes }
`,
  }),
  hints: [
    'Begin with `RedisBoard`. Its sorted set has the names as members and the points as scores. `best` is «`reverseRangeWithScores(KEY, 0, n - 1)`¦`zRangeWithScores(KEY, 0, n - 1, { REV: true })`». `better` counts the scores from `points + 1` up, with «`count`¦`zCount`». And somebody’s place is `better(points) + 1`. That’s also right if some share a place.',
    '`Ledger` and `RedisBoard` answer the same questions. So `League` needs one small method that takes a question and asks Redis. If that goes wrong, it asks the ledger the very same thing: «`private <T> T ask(Function<Board, T> question)` with a `catch (DataAccessException e)`¦`async #ask(question)` with `try { return await question(this.#redis) } catch { return question(this.#ledger) }`».',
    'Before every question, and before every new total, look whether Redis is empty. If so, fill it with `ledger.everybody()`, in **one** «`addIfAbsent` with a whole `Set<TypedTuple<String>>`¦`zAdd` with the whole list and `{ condition: \'NX\' }`». If you only add the new total to an empty set, the league has exactly one player from then on, and nobody notices that it isn’t complete.',
  ],
  checks: [
    ...works(
      asks('Points add up, and you hear your place',
        saw('Ann', 40, { place: 1, points: 40 }), saw('Ben', 70, { place: 1, points: 70 }), saw('Cem', 10, { place: 3, points: 10 }), saw('Ann', 50, { place: 1, points: 90 }), saw('Ben', 5, { place: 2, points: 75 })),
      check('The best come first', async t => {
        await crowd(t, SOME)
        t.assert.equal(await league(t), IN_ORDER, 'the league, as place, name and points,')
        t.assert.equal(await league(t, 2), IN_ORDER.slice(0, 2), 'the best two')
      }),
      check('It’s ten, if nobody says how many', async t => {
        await crowd(t, Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`Player ${i + 1}`, i + 1])))
        const { status, body } = await t.http('GET', '/top')
        t.assert.equal([status, body?.length, body?.[0]?.name], [200, 10, 'Player 12'], 'the status of GET /top, how many of twelve players are in it, and who’s first,')
      }),
      check('Whoever has the same points shares a place', async t => {
        await crowd(t, { Ann: 50, Ben: 30, Cem: 50, Dee: 80, Eva: 30 })
        t.assert.equal(await league(t), [[1, 'Dee', 80], [2, 'Ann', 50], [2, 'Cem', 50], [4, 'Ben', 30], [4, 'Eva', 30]], 'the league, when some have the same points,')
        const { body } = await t.http('GET', '/players/Eva')
        t.assert.equal(body?.place, 4, 'the place of Eva, who has as many points as Ben,')
      }),
      check('You see your place, and who’s next', async t => {
        await crowd(t, SOME)
        t.assert.equal((await t.http('GET', '/players/Eva')).body, EVA, 'the answer to GET /players/Eva')
        t.assert.equal((await t.http('GET', '/players/Dee')).body, { place: 1, name: 'Dee', points: 90, next: null }, 'the answer for the best one')
      }),
      asks('A stranger is a 404', ['GET /players/Zoe', { status: 404, that: says }], saw('Ann', 5), ['GET /players/Zoe', { status: 404, that: says }]),
      check('Redis answers, and the database can rest', async t => {
        await crowd(t, SOME)
        await league(t)
        const before = await asked(t)
        for (const name of ['Ann', 'Ben', 'Cem', 'Dee', 'Eva']) { await league(t); await t.http('GET', `/players/${name}`) }
        t.assert.equal(await asked(t) - before, 0, 'how often the database was asked for five lists and five players')
      }),
    ),
    ...careful(
      check('Only real scores count', async t => {
        await crowd(t, { Ann: 40 })
        for (const send of [{ name: 'Ann', points: 0 }, { name: 'Ann', points: -5 }, { name: 'Ann', points: 101 }, { name: '', points: 5 }, { name: '   ', points: 5 }, { name: 'x'.repeat(21), points: 5 }, { points: 5 }]) {
          const reply = await t.http('POST', '/scores', { body: send })
          if (reply.status !== 400) throw new Error(`${JSON.stringify(send)} should be refused with 400, but the answer was ${reply.status}.`)
          const complaint = says(reply)
          if (complaint) throw new Error(complaint)
        }
        t.assert.equal(await league(t), [[1, 'Ann', 40]], 'the league, after seven scores that were refused,')
      }),
      check('The list never gets too long', async ({ http }) => {
        for (const limit of [0, -1, 101, 'many']) {
          const { status } = await http('GET', `/top?limit=${limit}`)
          if (status !== 400) throw new Error(`GET /top?limit=${limit} should answer 400, but answered ${status}.`)
        }
      }),
      check('Twenty at the same moment, and no point gets lost', async t => {
        await crowd(t, { Ben: 90 })
        await Promise.all(Array.from({ length: 20 }, () => t.http('POST', '/scores', { body: { name: 'Ann', points: 7 } })))
        await crowd(t, { Ann: 1 }) // Two that come at once may reach Redis in the wrong order. After this one, it knows.
        t.assert.equal(await league(t), [[1, 'Ann', 141], [2, 'Ben', 90]], 'the league, after Ann got 7 points twenty times at once, and then one more,')
      }),
      check('Nobody notices that Redis is away', async t => {
        await crowd(t, SOME)
        await t.redis.stop()
        t.assert.equal(await league(t), IN_ORDER, 'the league while Redis is away')
        const { status, body } = await t.http('GET', '/players/Eva')
        t.assert.equal([status, body], [200, EVA], 'the answer to GET /players/Eva while Redis is away')
        const added = await t.http('POST', '/scores', { body: { name: 'Cem', points: 60 } })
        t.assert.equal([added.status, added.body], [200, { place: 2, name: 'Cem', points: 80 }], 'the answer to 60 more points for Cem while Redis is away')
        const stranger = await t.http('GET', '/players/Zoe')
        t.assert.equal(stranger.status, 404, 'the status for a stranger while Redis is away')
      }),
      check('When Redis is back, it knows what it missed', async t => {
        await crowd(t, SOME)
        await t.redis.stop()
        await crowd(t, { Cem: 60, Fay: 30 })
        await t.redis.start()
        t.assert.equal(await league(t), [[1, 'Dee', 90], [2, 'Cem', 80], [3, 'Ben', 70], [4, 'Eva', 55], [5, 'Ann', 40], [6, 'Fay', 30]], 'the league, after Redis was away and came back empty,')
      }),
      check('Somebody gets points while Redis is being filled', t => t.together({
        start: async x => { await crowd(x, { Ann: 40, Ben: 42 }); await x.redis.empty(); return x },
        callers: [['Cem', x => x.http('GET', '/top')], ['Ann', x => x.http('POST', '/scores', { body: { name: 'Ann', points: 5 } })]],
        judge: async (results, x) => {
          const [first] = await league(x)
          if (first?.[1] !== 'Ann') return `Cem looked at the league while Ann got 5 points. She has 45 points now, and Ben has 42. But the league says that ${first?.[1] ?? 'nobody'} is first. Whoever fills Redis may have read an older total. So only add those who aren’t there yet.`
        },
      })),
      check('Nobody ever sees half a league', async t => {
        await crowd(t, SOME)
        await t.redis.restart()
        await t.redis.trips()
        await league(t)
        const trips = await t.redis.trips()
        if (trips > 5) throw new Error(`Redis was empty, and it took ${trips} commands to bring five players back and list them. While you add them one by one, others already see a league with only some of them. Add everybody with one command.`)
      }),
    ),
    ...survives(
      check('In the morning, everybody is still there', async t => {
        await crowd(t, SOME)
        await t.http('POST', '/night')
        t.assert.equal(await league(t), IN_ORDER, 'the league after the night')
      }),
      check('The first score of the day', async t => {
        await crowd(t, SOME)
        await t.http('POST', '/night')
        const { body } = await t.http('POST', '/scores', { body: { name: 'Cem', points: 40 } })
        t.assert.equal(body, { place: 3, name: 'Cem', points: 60 }, 'the answer to the first score after the night')
        t.assert.equal(await league(t), [[1, 'Dee', 90], [2, 'Ben', 70], [3, 'Cem', 60], [4, 'Eva', 55], [5, 'Ann', 40]], 'the league, after the first score of the day,')
      }),
      check('Everybody is brought back only once', async t => {
        await crowd(t, SOME)
        await t.http('POST', '/night')
        const before = await asked(t)
        for (let i = 0; i < 10; i++) { await league(t); await t.http('GET', '/players/Eva') }
        const times = await asked(t) - before
        if (times < 1 || times > 4) throw new Error(times ? `After the night, ten people looked at the league, and the database was asked ${times} times. Once should be enough: bring everybody back into Redis, and then Redis answers.` : 'Redis was empty after the night, and nobody asked the database for the league.')
      }),
      check('A player that Redis doesn’t know yet', async t => {
        await crowd(t, SOME)
        await t.http('POST', '/night')
        const [old, stranger] = [await t.http('GET', '/players/Eva'), await t.http('GET', '/players/Zoe')]
        t.assert.equal([old.status, old.body, stranger.status], [200, EVA, 404], 'Eva and a stranger, right after the night,')
      }),
    ),
    ...tidy(
      ['Only one class talks to Redis', (all, own) => !REDIS.test(others(own, 'redisboard')), 'Keep everything about Redis in `RedisBoard`: the key, the commands, and how a score is stored. Then the day you change it, you change one file.'],
      ['Requests here, rules there', (all, own) => { const web = Object.entries(own).find(([f]) => /controller|routes/i.test(f))?.[1] ?? ''; return !/\b(?:Ledger|RedisBoard)\b|ledger|redis/i.test(web.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')) }, 'The «controller¦routes» only turn requests into calls to the `League`. Where the answers come from is none of their business.'],
      ['Redis picks the players, not your code', all => !/\b0,\s*-1\b/.test(all) && !/everybody\(\)[\s\S]{0,40}(?:sort|sorted|filter)\b/.test(all), 'From 0 to -1 means everybody. With a million players, that’s a lot to carry for a list of ten. Ask only for those you want to show.'],
    ),
    ...neat(
      drawn('RedisBoard can stand in for the ledger', ({ links }) => links.some(l => l.from === 'RedisBoard' && l.to === 'Board'), 'Let `RedisBoard` be a `Board`: «`class RedisBoard implements Board`¦`class RedisBoard extends Board`». Then `League` can ask either of them the same question.'),
      check('One player takes a few commands, not a thousand', async t => {
        await crowd(t, SOME)
        await t.redis.trips()
        await t.http('GET', '/players/Eva')
        const trips = await t.redis.trips()
        if (trips > 8) throw new Error(`One look at Eva needed ${trips} commands to Redis. Her points, her place, who’s next and their place: with a look whether it’s empty, that’s five.`)
      }),
    ),
  ],
  rule: {
    name: 'The night shift',
    story: 'It works, and the spotters love it. Then you hear that each night, somebody restarts Redis to update it. It’s back after a second, but it wakes up with nothing in it. And at five in the morning, the first person sees a steam engine.',
    stays: true, // it's only there to empty Redis, and nobody wants that at home
    files: [
      file('NightShift.java night-shift.js', `
/** Restarts Redis every night. Afterwards, it's empty. */
@RestController
class NightShift {
  private final StringRedisTemplate redis;

  NightShift(StringRedisTemplate redis) {
    this.redis = redis;
  }

  @PostMapping("/night")
  void work() {
    redis.delete(redis.keys("*"));
  }
}
`, `
const express = require('express')
const redis = require('./redis')

/** Restarts Redis every night. Afterwards, it’s empty. */
const nightShift = express.Router()

nightShift.post('/night', async (req, res) => {
  await redis.flushAll()
  res.end()
})

module.exports = { nightShift }
`),
      either(undefined, { name: 'app.js', code: `const express = require('express')
const db = require('./db')
const { League } = require('./league')
const { leagueRoutes } = require('./league-routes')
const { Ledger } = require('./ledger')
const { nightShift } = require('./night-shift')
const redis = require('./redis')
const { RedisBoard } = require('./redis-board')
const { Refusal } = require('./refusal')

const ledger = new Ledger(db)
const league = new League(ledger, new RedisBoard(redis))

const app = express()
app.use(express.json())
app.use(nightShift)
app.use(leagueRoutes(league))
app.get('/ledger', (req, res) => {
  res.json({ asked: ledger.asked })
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
    file('LeagueTest.java league.test.js', `
/** They also run without Redis. Then they show that the league doesn't need it. */
@SpringBootTest
class LeagueTest {
  @Autowired
  private League league;

  @Autowired
  private Players players;

  @Autowired
  private StringRedisTemplate redis;

  @BeforeEach
  void startEmpty() {
    players.deleteAll();
    emptyRedis();
  }

  private void emptyRedis() {
    try {
      redis.delete("league");
    } catch (DataAccessException e) {
      // There's no Redis here.
    }
  }

  @Test
  void pointsAddUp() {
    league.add("Ann", 40);
    league.add("Ben", 70);
    assertEquals(new League.Place(1, "Ann", 90), league.add("Ann", 50));
  }

  @Test
  void theSamePointsAreTheSamePlace() {
    league.add("Ann", 50);
    league.add("Ben", 30);
    league.add("Cem", 50);
    assertEquals(List.of(1L, 1L, 3L), league.top(10).stream().map(League.Place::place).toList());
  }

  @Test
  void youSeeWhoIsNext() {
    league.add("Ann", 40);
    league.add("Ben", 70);
    assertEquals(new League.Place(1, "Ben", 70), league.find("Ann").next());
    assertNull(league.find("Ben").next());
  }

  @Test
  void anEmptyRedisIsFilledAgain() {
    league.add("Ann", 40);
    league.add("Ben", 70);
    emptyRedis();
    league.add("Ann", 5);
    assertEquals(List.of("Ben", "Ann"), league.top(10).stream().map(League.Place::name).toList());
  }

  @Test
  void strangersAreRefused() {
    Refusal refusal = assertThrows(Refusal.class, () -> league.find("Zoe"));
    assertEquals(HttpStatus.NOT_FOUND, refusal.status);
  }
}
`, `
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { Board } = require('./board')
const { League } = require('./league')

/** A league in memory. It can play the ledger and Redis, so these tests need neither of them. */
class MemoryBoard extends Board {
  scores = new Map()
  isAway = false

  #all() {
    if (this.isAway) throw new Error('Nobody answers')
    return [...this.scores].map(([name, points]) => ({ name, points })).sort((a, b) => b.points - a.points)
  }

  async add(name, points) {
    this.scores.set(name, (this.scores.get(name) ?? 0) + points)
    return this.scores.get(name)
  }

  async everybody() { return this.#all() }
  async isEmpty() { return this.#all().length === 0 }
  async fill(everybody) { for (const { name, points } of everybody) if (!this.scores.has(name)) this.scores.set(name, points) }
  async put(name, points) { this.#all(); this.scores.set(name, points) }
  async best(n) { return this.#all().slice(0, n) }
  async pointsOf(name) { return this.#all().find(s => s.name === name)?.points ?? null }
  async better(points) { return this.#all().filter(s => s.points > points).length }
  async next(points) { return this.#all().findLast(s => s.points > points) ?? null }
}

let redis
let league
beforeEach(() => {
  redis = new MemoryBoard()
  league = new League(new MemoryBoard(), redis)
})

test('points add up', async () => {
  await league.add('Ann', 40)
  await league.add('Ben', 70)
  assert.deepEqual(await league.add('Ann', 50), { place: 1, name: 'Ann', points: 90 })
})

test('the same points are the same place', async () => {
  await league.add('Ann', 50)
  await league.add('Ben', 30)
  await league.add('Cem', 50)
  assert.deepEqual((await league.top(10)).map(p => p.place), [1, 1, 3])
})

test('you see who is next', async () => {
  await league.add('Ann', 40)
  await league.add('Ben', 70)
  assert.deepEqual((await league.find('Ann')).next, { place: 1, name: 'Ben', points: 70 })
  assert.equal((await league.find('Ben')).next, null)
})

test('an empty Redis is filled again', async () => {
  await league.add('Ann', 40)
  await league.add('Ben', 70)
  redis.scores.clear()
  await league.add('Ann', 5)
  assert.deepEqual((await league.top(10)).map(p => p.name), ['Ben', 'Ann'])
})

test('it goes on without Redis', async () => {
  await league.add('Ann', 40)
  redis.isAway = true
  assert.deepEqual(await league.add('Ben', 70), { place: 1, name: 'Ben', points: 70 })
  assert.deepEqual((await league.top(10)).map(p => p.name), ['Ben', 'Ann'])
})

test('strangers are refused', async () => {
  await assert.rejects(league.find('Zoe'), { status: 404 })
})
`),
  ],
  live: [
    ['POST /scores', { name: 'Ann', points: 40 }, 200, '"points":40'],
    ['POST /scores', { name: 'Ben', points: 70 }, 200, '"place":1'],
    ['GET /top', undefined, 200, '"place":2'],
    ['GET /players/Ann', undefined, 200, '"next":{'],
    ['GET /players/Zoe', undefined, 404, 'error'],
    ['POST /scores', { name: 'Ann', points: 1000 }, 400, 'error'],
    ['GET /ledger', undefined, 200, 'asked'],
    ['GET /', undefined, 200, 'The spotters’ league'],
  ],
  interview: [
    ['Redis has every player and all the points. Why do you still need the database?', 'Redis keeps everything in memory. After a restart it can be empty, or miss the last second, depending on how it’s set up. So the points are written to the database first, and Redis is a copy that can be made again at any time. It’s the same data in a shape that’s quick to ask.'],
    ['How long does it take to find somebody’s place among a million players?', 'In the sorted set about 20 steps, as each step halves what’s left. In the database, counting everybody who has more points means walking along the index past all of them: for somebody in the middle, that’s half a million entries, at every look.'],
    ['Redis goes away at rush hour. Does your system survive that?', 'It gives the right answers, but now every question reaches the database. If that’s too much, it falls over as well. So plan for it: have a second Redis that takes over, keep the best ten in the memory of each server for a few seconds, and leave out the exact place for a while. Also set a short timeout, or everybody waits for Redis before they get to ask the database.'],
    ['Ann gets points on two servers at the same moment. Can Redis end up with the older total?', 'Yes. One server hears 45, the other one 52, and they reach Redis in the wrong order. The database is right, but Redis says 45 until she plays again. Points only ever go up here, so `ZADD` with `GT` solves it: Redis then only takes a total that’s higher than the one it has.'],
    ['Redis couldn’t be reached for ten seconds, but it kept its data. What’s wrong now?', 'It isn’t empty, so nobody fills it again. But all totals from those ten seconds are missing. You can remember that a write failed, and empty the league as soon as Redis is back. Or build a new one from the database every night under another key, and swap them with `RENAME`. That happens in one step.'],
    ['Why don’t you simply let the league expire every ten minutes?', 'There’s a gap. One server looks and sees that the league is there. Then it expires. Then that server writes its new total, and there’s a league with one single player. It isn’t empty, so nobody fills it. If you want it to expire, looking and writing have to be one step, for example in a small Lua script that runs inside Redis.'],
    ['And with 100 million players?', 'One sorted set would need around 10 GB, and all the work would be on one machine. So split it up: by country, or into leagues of a few thousand players each, which is more fun as well. Hardly anybody needs to know that they’re exactly in place 48,210,377. “Among the best 40 percent” can be worked out every hour.'],
  ],
  takeaway: 'The truth in one place, and a quick copy in the right shape next to it. If the copy is gone, make a new one. If it doesn’t answer, ask the truth.',
}
