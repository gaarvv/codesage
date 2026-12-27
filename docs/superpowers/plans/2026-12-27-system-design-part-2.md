# System design course, part 2 (big systems): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modules 5 to 9 of the system design line: from the plan of an API to a system that keeps running when a machine dies, with a game in which real traffic runs through the learner's drawing.

**Architecture:** The game is a simulation of single requests, written as plain functions without a browser (`src/traffic/`), so that the worker, the tests, the comparison with the theory and the take-home project all use the same code. A drawing is a small JSON text, kept where code is kept. Lessons, builds and tests that are drawings have the kind `traffic`, lessons in SQL and MongoDB keep the kinds they have in the other courses, and everything else is written in Java and JavaScript as in part 1. Redis gets one stand-in with two faces: `StringRedisTemplate` and the `redis` package.

**Tech stack:** as before. No new packages in the site. For checks only: `redis`, and a real Redis.

**Spec:** `docs/superpowers/specs/2026-12-27-system-design-course-design.md`

**Execution:** natively, in order, in one session. Every task ends with a commit on `claude/great-wright-g6qtfl`. Nothing goes live without the owner's word.

## Global constraints
- “You draw a system from parts that cost money, and traffic runs through it until something jams.”
- “A drawing in the simulator: goals for speed, for the share of requests that work, for the cost, and for surviving a broken server.” In the approved sketch: 95 of 100 answers in 200 ms, 999 of 1,000 requests work, at most $500 a month, 5,800 requests a second, a database that can do 1,500.
- “Every coding exercise exists in Java (Spring Boot) and JavaScript (Node.js).” “One set of checks marks both languages.” Data parts use SQL, Postgres and MongoDB.
- “Every stand-in is compared with the real thing”: Redis with a real Redis, the simulation with the formulas of queueing theory and with a real server under load.
- Build score: 60, 25 for the new rule, 15. For a drawing: 60 for the goals, 25 for the new rule, 15 for the price.
- “Nobody loses progress, and the other five courses don't change.” The first load of the site grows by 5 KB at most.
- Text: short plain sentences, railway stories, British spelling, `say` lines under 150 characters, three hints for every lesson, ten questions and four tasks for every test.
- Every page works at 360 px width, in the dark theme, with a keyboard and without motion. Nothing in the game needs dragging.

## Review focus
1. **A drawing that makes no sense** (nothing joined, a queue nobody empties, servers without a database): it runs, and the message says what's missing, without a crash or an endless run. (Task 1)
2. **The same drawing gets the same score everywhere**: seeded, and with enough room between a right answer and the limit that rounding can't tip it. (Task 1)
3. **A saved drawing that can't be read** (cut off, edited by hand, from an older version): the lesson starts with its own drawing again. (Task 2)
4. **Leaving or switching while a rush hour plays**: no sound, reward or message on another page; the score counts from the moment the result is there. (Task 2)
5. **Redis that's empty or away** in the leaderboard: the answer is still right, only slower. (Task 5)

---

### Task 1: The simulation

**Files:** create `src/traffic/{parts,drawing,simulate,goals}.js`, `src/engine/trafficEngine.js`, `src/engine/traffic.worker.js`; modify `src/engine/client.js`; test `tests/traffic.test.js`, `tests/traffic/compare.mjs` (`npm run check:traffic`).

**Produces:**
```js
// parts.js: what there is to buy
PARTS   // { cache: { name, about, price, can, places, settings, asks: ['database', …] }, … }
// drawing.js
readDrawing(text)          // { parts: [{ id, kind, …settings }], tracks: [[from, to]] }, or null
add(drawing, kind), remove(drawing, id), join(drawing, a, b), change(drawing, id, setting, value), priceOf(drawing)
mayJoin(a, b)              // the kinds of two parts
// simulate.js
rushHour(drawing, scene, { broken, seed })   // { minutes: [{ parts, tracks, slow, lost }], total: { p50, p95, p99, works, … }, jam }
// goals.js
fast(95, 200), working(999), atMost(500), breaking('server'), …   // checks: { name, group, run }
```
A request is simulated one by one. A part has places; a request takes one for a random time around the part's average, or waits in line. A line has an end, and people give up after three seconds. An hour is played as a short piece of each minute.

- [ ] Tests: one place and many places give the waiting times that Erlang's formula gives, within 5%; twice the load of a part's limit loses half of the requests; the same seed gives the same result.
- [ ] Tests: hits of a cache as Zipf's law says; a server that breaks is skipped by the balancer; a copy takes over from a dead database; copies don't help with writing; two databases share the keys; a queue takes work away from the answer, and grows without a worker.
- [ ] Tests: every odd drawing in the first line of the review focus gives a sentence that names the missing part.
- [ ] `check:traffic`: a real Node.js server with the same places and times under a real load, next to the simulation. The slowest 5% differ by 15% at most.
- [ ] Implement. 5,800 requests a second take less than a second to simulate. Commit.

### Task 2: The screens of the game

**Files:** create `src/components/traffic/{Board,Canvas,Shop,Inspector,Goals}.jsx`, `src/styles/traffic.css`; modify `src/pages/{Play,Build,Test,Project}.jsx`, `src/content/{course,language,lines}.js`, `src/engine/{listen,sql.worker,mongo.worker}.js`, `src/game/{store,sage,scores}.js`, `server/progress.js`, `tests/courses/check.js`.

**Produces:** `<Board item value onChange result />`, which plays the hour before it shows the result. Items keep their own kind (`traffic`, `sql`, `mongo`) inside the design line; the ones without a kind are in two languages as before. A project without a language is kept under `design-m6`.

- [ ] As in the sketch: goals on the left with what came out last time, the drawing on the right with a clock, bars that say how busy each part is, trains on the tracks, and a red bubble at the jam. Below, the cards of what can be added, with their prices.
- [ ] Tap a part to see its settings and to join it to others. A part that's new joins the ones it usually talks to. Undo.
- [ ] After the run, a slider goes back to any minute. With less motion, the result comes at once.
- [ ] On a phone, the tracks run from top to bottom.
- [ ] Tests: joining, undo and prices; drafts that can't be read; design items of every kind in `checkCourse`. Commit.

### Task 3: Module 5, APIs and data → “Short links”

| Lesson | What they do |
|---|---|
| Plan the requests | Names, verbs and statuses for a lost property office |
| Short names for long numbers | Base 62, there and back |
| Tables that refuse nonsense (Postgres) | Keys, checks and an index for tickets |
| The next page | A cursor instead of page numbers |
| Two servers, one truth | Nothing that matters stays in the server's memory |

Build: an API with a database: shorten a link, follow it (302, 404, 410), own names (409), visits, a list with a cursor. New rule: `TiredCodes`, which hands out codes that are taken already.

### Task 4: Module 6, How big is it? → “Short links for everyone”

| Lesson | What they do |
|---|---|
| Numbers on a napkin | Requests a second and disks a year, from one sentence |
| What jams first (game) | Find the jam, and take it away |
| Taking turns | A balancer that skips the sick |
| The slowest in a hundred | Percentiles, and why the average lies |
| Nothing stands alone (game) | Every part may break |
| Closer to people (game) | Files from next door |

Build (game): 5,800 requests a second, as in the sketch. New rule: a newspaper prints one of the links.

### Task 5: Module 7, Remember the answer → “Leaderboard”

| Lesson | What they do |
|---|---|
| Look there first | Read through a cache |
| How old may it be? | Time to live, and forgetting after a change |
| Everybody misses at once | One asks, the others wait |
| First of a million | A sorted set in Redis |
| How big, how long? (game) | Size, time and hot keys |

Build: scores, top ten, own rank with neighbours, from Redis, with the database behind it. New rule: somebody restarts Redis, and it's empty.
The Redis stand-in: `src/engine/redis.js` with a face for each language, compared with a real Redis through the real libraries.

### Task 6: Module 8, Data on many machines → “News feed”

| Lesson | What they do |
|---|---|
| Copies that lag behind | Read your own writes |
| Which machine has it? | A ring, so that a new machine moves little |
| Put it together, or apart (MongoDB) | What belongs in one document |
| Write it often, or read it often | Push, pull, and who gets which |
| Two of three | Quorums and versions |
| Cut it in pieces (game) | Copies for reading, shards for writing |

Build: follow, post, read your feed page by page, over several machines that count what you ask of them. New rule: a star with a million followers.

### Task 7: Module 9, Queues and failures → “Order e-mails”

| Lesson | What they do |
|---|---|
| Do it later | Answer now, work afterwards |
| Again, but slower | Retries with longer and longer breaks, and an end |
| Never twice | The same message comes again |
| In one breath (Postgres) | The outbox, and workers that don't take the same row |
| Stop asking | A circuit breaker |
| The line outside (game) | A queue for the peak, and workers to empty it |

Build: an order writes its e-mail into an outbox, and a worker sends it once, whatever breaks. New rule: a mail service that sends, and then says it didn't.

### Task 8: Take-home projects and comparisons
Every project as its own repository, in both languages, with its page, tests and README. A drawing goes home as a design document with its picture, its numbers and the simulation itself, which runs with `node rush-hour.js` and has tests. `check:exports`, `check:design`, `check:traffic` and the mutation checks cover the new modules.

### Task 9: Everything together
All tests and comparisons; every lesson, build and test played in a real browser in both languages; accessibility in both themes at three widths; first load within 5 KB of today's 129.11 + 18.10; README, home page and share picture; private preview; ask before anything goes live.
