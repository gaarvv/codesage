// Small programs that talk to Redis through a StringRedisTemplate. Real Spring Boot with a
// real Redis, and the browser version with its small one, must answer the same.

/** One request runs all steps, and gives back what each of them gave or threw. */
const program = (steps, more = '') => `${more}
@RestController
class Probe {
  private final StringRedisTemplate redis;
  private final List<String> out = new ArrayList<>();
  Probe(StringRedisTemplate redis) { this.redis = redis; }
  private void step(Supplier<Object> work) {
    try { out.add(String.valueOf(work.get())); }
    catch (Exception e) { out.add(e.getClass().getSimpleName() + ": " + e.getMessage()); }
  }
  private void sorted(Supplier<Collection<String>> work) { step(() -> work.get().stream().sorted().toList()); }
  @GetMapping("/go") List<String> go() {
    out.clear();
${steps.map(s => `    ${s.startsWith('!') ? s.slice(1) : `step(() -> ${s});`}`).join('\n')}
    return out;
  }
}`
const [v, h, l, s, z] = ['Value', 'Hash', 'List', 'Set', 'ZSet'].map(k => `redis.opsFor${k}()`)
const quiet = x => `{ ${x}; return "done"; }`
const go = [['GET', '/go']]

export const REDIS = [
  { name: 'texts and counters', code: program([
    `${v}.get("a")`, quiet(`${v}.set("a", "x")`), `${v}.get("a")`, `${v}.setIfAbsent("a", "y")`, `${v}.setIfAbsent("b", "y")`, `${v}.setIfPresent("none", "y")`, `${v}.setIfPresent("b", "z")`, `${v}.get("b")`,
    `${v}.increment("n")`, `${v}.increment("n", 10)`, `${v}.decrement("n")`, `${v}.decrement("n", 3)`, `${v}.get("n")`, `${v}.increment("a")`, `${v}.multiGet(List.of("a", "none", "n"))`, `${v}.getAndDelete("a")`, `${v}.getAndDelete("a")`, `${v}.getAndSet("b", "new")`, `${v}.size("b")`,
    quiet(`${v}.set("a", null)`), quiet(`${v}.set(null, "a")`), `${v}.get(null)`, `redis.hasKey("b")`, `redis.hasKey("none")`, `redis.delete("b")`, `redis.delete("b")`, `redis.delete(List.of("n", "none"))`, `redis.delete(new ArrayList<>())`, `redis.keys("*")`,
  ]), requests: go },
  { name: 'time', code: program([
    quiet(`${v}.set("a", "x", Duration.ofMinutes(5))`), `redis.getExpire("a")`, quiet(`${v}.set("a", "y")`), `redis.getExpire("a")`, `redis.getExpire("none")`, `redis.expire("a", Duration.ofSeconds(30))`, `redis.getExpire("a")`, `redis.persist("a")`, `redis.getExpire("a")`, `redis.expire("none", Duration.ofSeconds(30))`,
    `${v}.setIfAbsent("lock", "me", Duration.ofSeconds(10))`, `${v}.setIfAbsent("lock", "you", Duration.ofSeconds(20))`, `redis.getExpire("lock")`, `${v}.get("lock")`, quiet(`${v}.set("ms", "x", Duration.ofMillis(90500))`), `redis.getExpire("ms") >= 90`, `redis.expire("a", Duration.ZERO)`, `redis.hasKey("a")`, quiet(`${v}.set("c", "x", Duration.ofSeconds(0))`),
    `Duration.ofMillis(1500)`, `Duration.ofMillis(1500).toMillis()`, `Duration.ofMillis(1500).toSeconds()`,
  ]), requests: go },
  { name: 'hashes', code: program([
    quiet(`${h}.put("h", "f", "v")`), `${h}.get("h", "f")`, `${h}.get("h", "none")`, quiet(`${h}.putAll("h", Map.of("a", "1"))`), `new TreeMap<>(${h}.entries("h"))`, `${h}.entries("none")`, `${h}.putIfAbsent("h", "a", "2")`, `${h}.putIfAbsent("h", "b", "2")`, `${h}.increment("h", "a", 5)`, `${h}.increment("h", "f", 5)`,
    `${h}.hasKey("h", "a")`, `${h}.size("h")`, `${h}.delete("h", "a", "none")`, `${h}.multiGet("h", List.of("f", "none"))`, `${h}.keys("h").size()`, `${h}.values("h").size()`, `${v}.get("h")`, quiet(`${h}.putAll("h", Map.of())`),
  ]), requests: go },
  { name: 'lists and sets', code: program([
    `${l}.leftPush("l", "a")`, `${l}.rightPush("l", "z")`, `${l}.leftPushAll("l", "b", "c")`, `${l}.rightPushAll("l", List.of("x", "y"))`, `${l}.range("l", 0, -1)`, `${l}.range("l", 1, 2)`, `${l}.index("l", 0)`, `${l}.index("l", 99)`, quiet(`${l}.trim("l", 0, 3)`), `${l}.size("l")`, `${l}.leftPop("l")`, `${l}.rightPop("l")`, `${l}.remove("l", 0, "b")`, `${l}.range("l", 0, -1)`, `${l}.leftPop("none")`,
    `${s}.add("s", "a", "b", "a")`, `${s}.add("s", "a")`, `${s}.isMember("s", "a")`, `${s}.isMember("s", "q")`, `${s}.size("s")`, `${s}.remove("s", "a", "q")`, `${s}.members("s")`, `${s}.members("none")`, `${s}.add("l", "a")`,
  ]), requests: go },
  { name: 'a leaderboard', code: program([
    `${z}.add("z", "ann", 5)`, `${z}.add("z", "ann", 6)`, `${z}.add("z", "ben", 7.5)`, `${z}.addIfAbsent("z", "ann", 100)`, `${z}.addIfAbsent("z", "cy", 7.5)`, `${z}.incrementScore("z", "ann", 4)`, `${z}.incrementScore("z", "dee", 1)`, `${z}.score("z", "ann")`, `${z}.score("z", "none")`, `${z}.score("z", "ann", "none")`,
    `${z}.rank("z", "ann")`, `${z}.reverseRank("z", "ann")`, `${z}.reverseRank("z", "none")`, `${z}.zCard("z")`, `${z}.size("z")`, `${z}.count("z", 7.5, 100)`, `${z}.count("z", Double.NEGATIVE_INFINITY, Double.POSITIVE_INFINITY)`, `${z}.count("z", 8, Double.MAX_VALUE)`,
    `${z}.range("z", 0, -1)`, `${z}.reverseRange("z", 0, 1)`, `${z}.rangeWithScores("z", 0, 1)`, `${z}.reverseRangeWithScores("z", 0, -1)`, `${z}.rangeByScore("z", 1, 8)`, `${z}.rangeByScore("z", 1, 8, 1, 1)`, `${z}.reverseRangeByScore("z", 1, 8)`, `${z}.rangeByScoreWithScores("z", 2, 100, 0, 1)`, `${z}.reverseRangeByScoreWithScores("z", 1, 8)`, `${z}.reverseRangeWithScores("none", 0, -1)`,
    '!for (TypedTuple<String> t : redis.opsForZSet().reverseRangeWithScores("z", 0, 1)) out.add(t.getValue() + "=" + t.getScore() + "/" + t.getScore().intValue() + "/" + t.getScore().longValue());',
    `${z}.reverseRangeWithScores("z", 0, -1).stream().map(t -> t.getValue() + t.getScore().longValue()).toList()`,
    `${z}.add("many", Set.of(TypedTuple.of("a", 1.0), TypedTuple.of("b", 2.0)))`, `${z}.addIfAbsent("many", Set.of(TypedTuple.of("a", 9.0), new DefaultTypedTuple<>("c", 3.0)))`, `${z}.rangeWithScores("many", 0, -1)`, `${z}.add("many", new HashSet<>())`, `TypedTuple.of("a", 1.0).equals(TypedTuple.of("a", 1.0))`, `TypedTuple.of("a", null)`,
    `${z}.popMax("many")`, `${z}.popMin("many")`, `${z}.popMin("none")`, `${z}.removeRange("z", 0, 0)`, `${z}.removeRangeByScore("z", 0, 7.5)`, `${z}.remove("z", "ann", "none")`, `redis.hasKey("z")`, `${z}.add("z", null, 1)`, quiet(`redis.rename("many", "less")`), `${z}.range("less", 0, -1)`, quiet(`redis.rename("many", "less")`),
    quiet(`${v}.set("t", "x")`), `${z}.add("t", "a", 1)`,
  ]), requests: go },
  { name: 'who catches what', code: program([
    quiet(`${v}.set("t", "x")`), '!try { redis.opsForValue().increment("t"); } catch (DataAccessException e) { out.add("caught " + e.getClass().getSimpleName() + ": " + e.getMessage()); }',
    '!try { redis.opsForValue().increment("t"); } catch (RedisSystemException e) { out.add("caught " + (e instanceof DataAccessException) + (e instanceof RuntimeException)); }',
  ]), requests: go },
  { name: 'Redis is away', away: 'after', code: program([`${v}.get("a")`, quiet(`${v}.set("a", "1")`), `redis.hasKey("a")`]), requests: [...go, ...go] },
  { name: 'Redis was never there', away: 'before', code: program([`${v}.get("a")`, '!try { redis.opsForValue().get("a"); } catch (DataAccessException e) { out.add("caught " + e.getClass().getSimpleName()); }']), requests: go },
  { name: 'nobody catches it', away: 'after', code: program([`${v}.get("a")`], '') + `\n@RestController class Bare { private final StringRedisTemplate redis; Bare(StringRedisTemplate redis) { this.redis = redis; } @GetMapping("/bare") String bare() { return redis.opsForValue().get("a"); } }`, requests: [...go, ['GET', '/bare']] },
]
