# System design course, part 3 (microservices): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modules 10 to 12 of the system design line: from one program that's cut in two, to a ticket platform of four services that the learner built, can run at home and can defend in an interview.

**Architecture:** Each service is a folder of files and runs as a program of its own, in the engines we have. All of them live in one small world (`src/engine/world/`): a network that finds them by name, a clock that only moves while somebody waits, a Kafka, and a list of everything they said to each other. The checks can switch a service off, slow it down, let its answer get lost, or end it halfway. The web page shows the same list as a drawing.

**Tech stack:** as before. No new packages in the site. For checks only: a real Kafka, `@confluentinc/kafka-javascript`, and Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-27-system-design-course-design.md`

**Execution:** natively, in order, in one session. Every task ends with a commit on `claude/great-wright-g6qtfl`. Nothing goes live without the owner's word.

## Global constraints
- “In part 3 there are several services, and you can switch one off to see what breaks.” “From part 3 that includes Docker Compose.”
- “Every coding exercise exists in Java (Spring Boot) and JavaScript (Node.js).” “One set of checks marks both languages.”
- “Every stand-in is compared with the real thing”: the calls with `RestClient` of a real Spring Boot and `fetch` of a real Node.js, the events with a real Kafka and the real clients.
- Build score: 60, 25 for the new rule, 15.
- “Nobody loses progress, and the other five courses don't change.” The first load of the site grows by 5 KB at most.
- Not included: practice with AWS or Kubernetes. The course says so.
- Text: short plain sentences, railway stories, British spelling, `say` lines under 150 characters, three hints for every lesson, ten questions and four tasks for every test.
- Every page works at 360 px width, in the dark theme, with a keyboard and without motion.
- What modules 1 to 9 teach isn't taught again: retries, breakers, “never twice” and the outbox are used here, not explained from scratch.

## Decisions
- **Kafka's client for Node.js** is `@confluentinc/kafka-javascript`. `kafkajs` works with Kafka 4.4 too, but had its last release in 2023. Both are written the same way, and the lesson says so.
- **A service that times out has still done its work.** That's how it is in real life, and module 11 is about it.
- **Off means gone.** What a service kept in memory is lost, what it kept in its database stays, and events wait for it.
- **Each service has its own database.** In Node.js they are schemas of one Postgres in the browser, so a transaction that's open while a service asks another one is refused, with a message that says why. It's a mistake in real life as well.
- **Services share nothing.** A file of another folder can't be imported.

## Review focus
1. **A service that never answers, or calls itself in a circle**: the check ends quickly and says who waits for whom. (Task 1)
2. **An event whose handler always fails**: it's tried a few times and then named, without an endless run. (Task 2)
3. **Switching services off and on while the page sends requests**: no request is lost without a word, and the switches show the truth. (Task 3)
4. **The same names in two services** (both have an `Order`): each keeps its own, and errors name the right file. (Task 1)
5. **A project whose services start in the wrong order at home**: Compose waits for Kafka, and a service that finds nobody tries again. (Task 7)

---

### Task 1: A world for services

**Files:** create `src/engine/world/{world,clock,peers}.js`, `src/engine/spring/{rest,services}.js`, `src/engine/node/services.js`; modify `src/engine/{springEngine,nodeEngine}.js`, `src/engine/spring/{app,data}.js`, `src/engine/node/{program,pg,express}.js`, `src/engine/java/{time,library}.js`; test `tests/services.test.js`, `tests/services/compare.mjs` (`npm run check:services`).

**Produces**, for the checks of both languages:
```js
level.services          // ['door', 'orders', …], the first one gets the requests of the page; folders of files
t.http(method, url, options)            // to the first service. The answer has `ms`, how long it took on the clock of this world
t.at('orders').http(…)                  // to one service
t.stop('menu'), t.start('menu'), t.restart('menu')
t.slow('menu', 5000), t.lose('menu')    // an answer that comes late, or is lost after the work is done
t.dies('shop', { asking: 'bank' })      // the shop ends for good while it waits for that answer
t.talk()                                // [{ from, to, what, back, bad }], everything they said
t.service('menu', { 'GET /dishes/7': { … } })   // for lessons: a service of ours, with url, calls and the same switches
t.forward(ms)                           // the clock
```
Java: `RestClient` with `baseUrl`, `requestFactory` and its time limits, `get/post/put/delete/method`, `uri` with variables, `header`, `body`, `retrieve`, `onStatus`, `body(X.class)`, `toEntity`, `toBodilessEntity`, and its exceptions; `HttpMethod`, `{*path}` and a request body that may be missing. JavaScript: `fetch` with names of services, `AbortSignal.timeout`, `Date` and timers on the world's clock.

- [ ] Tests: ask, 404, 500, switched off, too slow with and without a limit, an answer that got lost after the work was done; the same in both languages from one set of checks.
- [ ] Tests: two services with the same class names; an error names the file of the right service; what's in the database survives a restart, and what's in memory doesn't.
- [ ] Tests: a handler that never answers and services that call each other in a circle end with a message; time stands still while nobody waits.
- [ ] `check:services`: 60 calls and more against a real Spring Boot and a real Node.js, with the same results and the same exceptions as in the browser.
- [ ] Implement. Commit.

### Task 2: A Kafka

**Files:** create `src/engine/world/kafka.js`, `src/engine/spring/kafka.js`, `src/engine/node/kafka.js`; modify `src/engine/spring/names.js`, `src/export/spring.js` (`PACKAGES`); test in `tests/services.test.js`, `tests/services/kafka.mjs` (part of `check:services`).

**Produces:** topics with three partitions, keys that always go to the same one (as the real client counts), groups with their own place in each partition, delivery again after an error. `KafkaTemplate`, `@KafkaListener(topics, groupId)` and `@Header`; `new Kafka({ kafkaJS: … })` with `producer`, `consumer`, `subscribe`, `run({ eachMessage })`. For checks: `t.settle()` delivers until it's quiet, `t.events('orders')`, `t.tell('orders', key, value)`, `t.again('orders')` delivers the last ones once more, `t.replay('orders')` starts a group from the beginning.

- [ ] Tests: two groups both get it, two of one group share; the order within a key; what was sent while a listener was off arrives later; a handler that fails gets it again, and the one after it waits.
- [ ] Against a real Kafka with both real clients: partitions of 200 keys, groups, order, delivery after an error.
- [ ] Implement. Commit.

### Task 3: The screens

**Files:** create `src/components/services/{Talk,Services}.jsx`, `src/styles/services.css`, `src/content/talk.js`; modify `src/components/{AppWindow,FileTabs,GivenFiles}.jsx`, `src/pages/{Build,Play,Test}.jsx`, `src/engine/{client,window}.js`.

- [ ] Files stand below the name of their service. The one that's open decides which files are shown.
- [ ] Below the web page: a switch for each service (on, slow, off), and what the last click made them say to each other: a column for each service, an arrow for each call, a dashed one for each event.
- [ ] `talk(…)` in lessons draws the same picture step by step.
- [ ] Checks that fail show the talk instead of a list of calls.
- [ ] Tests in a browser: switch off, order, switch on; phone width; keyboard; less motion. Commit.

### Task 4: Module 10, Split it up → “Food orders”

| Lesson | What they do |
|---|---|
| Where to cut | Orders keep their own copy of a price, so the menu can go its own way |
| Ask somebody else | A client for another service, and what each status means |
| And if nobody answers? | A time limit, and an answer without the part that's missing |
| Don't break the others | Change an API while old readers still use it |
| One door | A gateway that passes requests on, with a number for each |
| Tell it to everyone | An event instead of three calls |

Build: `door` and `menu` are given; `orders` asks the menu, keeps copies, and tells everybody; `kitchen` listens and says when a meal is ready. With the kitchen off, orders wait; with the menu off, old orders can still be read. New rule: `rewards`, a service nobody has thought of, listens to the orders and gives points, without asking anybody.

### Task 5: Module 11, Money and promises → “A checkout”

| Lesson | What they do |
|---|---|
| Pay once | An idempotency key, also when two come at once |
| No answer isn't a no | Ask what became of a payment, before anybody says it failed |
| Undo what you did | A saga: steps, and the way back |
| Where was I? | Write down each step, and go on after a crash |
| In the right order | Keys, partitions, and versions for what comes late |
| Count it up at night (Postgres) | Compare the bank's list with our own |

Build: `shop` leads, `stock` keeps the goods, `bank` is given. Whatever breaks: nobody pays for nothing, nothing is held for ever, and after a crash the shop goes on where it was. New rule: `courier`, a step the checkout has never seen, which says no at the very end.

### Task 6: Module 12, The interview → “A ticket platform”

| Lesson | What they do |
|---|---|
| Follow one request | Who was slow? Work it out from the notes of five services |
| Are you well? | Alive and ready are two questions |
| Show your ticket | Signed tokens that everybody can check, and nobody can make |
| The queue outside | A waiting room, first come, first served |
| From an empty board (game) | Draw the ticket platform for the morning of the sale |
| Your turn | A whole interview: eight moments, and what to say in each |

Build: `door` (given, with the learner's waiting room), `seats`, `orders`, `tickets`; the bank from module 11 is outside. New rule: `tickets` loses its database, and everything is told again from the beginning. The tickets in people's pockets have to stay good.

### Task 7: Take-home projects
A folder for each service with its Dockerfile, and a `compose.yaml` with Kafka and Postgres; `docker compose up --build` starts everything, and the page is on port 8080. Without Docker, each service starts by itself. Every project, in both languages, is started with a real Compose here, ordered through, and loses a service on the way. Tests of the learner's classes as before.

### Task 8: Everything together
All tests and comparisons; every lesson, build and test played in a real browser in both languages; accessibility in both themes at three widths; first load within 5 KB of part 2; README, home page and map; private preview; ask before anything goes live.

---

## Where it stands (29 December 2026)

- [x] **Task 1 to 3**, the world for services, Kafka and the screens. Left over: `partitionOf` compared with the real clients for a few hundred keys; a hint in the log if a service asks another one inside an open Java transaction; `check:spring`, `check:node` and `check:design` once more before part 3 goes live, as the Java engine changed.
- [x] **Task 4**, module 10. Played in a real browser in both languages, wide and on a phone; 44 accessibility scans without a finding.
- [x] **Task 5**, module 11.
- [x] **Task 6**, module 12. Its sixth lesson is a conversation, and not code: `kind: 'interview'` with `moments`, played by `src/engine/interviewEngine.js` and shown by `Dialogue.jsx`. A service can also lose its data now (`t.wipe`, and `loses` in the build for the window).
- [x] **Task 7**, for all three modules, started with Docker in both languages. `src/export/services.js` reads from the code who asks whom and which topics there are, so a module needs no more than `services`, `ports`, `home` and `live` in its `build.js`. A script beside the code (`.sh`) comes along, and a variable that ends in `_SECRET` goes into `compose.yaml` with a value that's only there for trying out.
- [ ] **Task 8**, everything together.

### How to write the next module
1. Take `src/content/courses/design/m10/` as the pattern, and `kafka.js` beside it for the files that every service gets.
2. While writing, use the benches in `tests/lab/`: `lessons.mjs`, `build.mjs`, `test.mjs`, `mutants.mjs` and `home.mjs`, each with the name of the module (`m11`).
3. Add the module to `src/content/outline.js`, take it out of `soon`, and make the part one bigger.
4. `npx vitest run`, then `npm run check:exports -- design-m11` with Docker, then play it in a browser.

### What the real thing taught us
- All services share one Postgres in the browser, with a schema each. Work that's left over from one check must not run in the next one: `LINES` in `src/engine/node/pg.js` keeps one line for each connection, and not for each program.
- If a row is there already, `INSERT … ON CONFLICT DO NOTHING` still uses up a number of its `serial`. So don't count on numbers without gaps, also not in `live`.
- Jackson sorts the fields of an entity by name, and Node.js doesn't. What `live` looks for in an answer must be right for both.
- Kafka says that a topic is made a moment before it knows that itself. A Node.js listener that subscribes in that moment hears nothing, for good. That's why `events.js` looks for new topics every second.
- With Docker, a Java service needs ten seconds more than the door. Until then, the door answers 503, and the README says so.
- A page should look at everything again when a service is switched. In the browser, the window tells it with `visibilitychange`; at home, that's what coming back to the tab does.
