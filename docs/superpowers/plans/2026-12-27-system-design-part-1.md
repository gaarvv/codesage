# System design course, part 1 (code design): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modules 1 to 4 of the sixth line: code design in Java and JavaScript, with four small apps, each marked by one set of checks.

**Architecture:** Course content holds both languages side by side (`both(java, js)`), and is turned into one language before anything reads it, so pages and engines keep working with plain lessons. Checks talk to the learner's classes through handles (`make('CarPark', 12)`), and each engine supplies a driver behind them. The drawing, the app window and the races are separate units that only meet in the Build page.

**Tech stack:** React 19, Vite 8, vitest 5, hand-written CSS, the existing Java interpreter and Node.js runner, `@lezer/javascript`. No new packages in the site.

**Spec:** `docs/superpowers/specs/2026-12-27-system-design-course-design.md`

**Execution:** natively, in order, in one session. Every task ends with a commit on `claude/great-wright-g6qtfl`. Nothing goes live.

## Global constraints
- “Every coding exercise exists in Java (Spring Boot) and JavaScript (Node.js). The learner picks, and can switch at any time.”
- “One set of checks marks both languages, so that both are asked the same.”
- “Every stand-in is compared with the real thing”: a real JDK 21 with real threads, real Node.js.
- “Nobody loses progress, and the other five courses don't change.” Stars, scores and tests count once, whatever the language. Code and projects are kept once for each language.
- Build score: it works 60, it survives a new rule 25, it's well organised 15.
- Text: short plain sentences, railway stories, British spelling, `say` lines under 150 characters, three hints for every lesson, ten questions and four tasks for every test.
- Every page works at 360 px width, in the dark theme and with a keyboard.

## Review focus
1. **Switching the language halfway** through a lesson, build or test: each language keeps its own code, and nothing is overwritten. (Tasks 2 and 7)
2. **Code that's half typed**: the drawing keeps the last picture that could be read, and never goes blank or breaks the page. (Task 4)
3. **The interface was changed, renamed or deleted** before our new class arrives: the message says what our class needs, not a stack trace. (Task 3)
4. **Saved progress from before this course**, on the device and on the server: it loads, keeps its stamps, and an older tab can't erase the new fields. (Task 2)
5. **An app that hangs** (endless loop, no answer) in the app window: the page says so, and checking still works afterwards. (Task 5)

---

### Task 1: The Java engine learns what code design needs

**Files:** modify `src/engine/java/{parser,check,runtime,library,values}.js`, `src/engine/spring/names.js`, `src/export/spring.js` (`PACKAGES`), `tests/spring-boot/probes.mjs`; test `tests/spring.test.js`.

**Produces:** Java programs may use: `synchronized` blocks, `ArrayDeque`, `Deque`, `Queue`, `PriorityQueue`, `Iterator`, `EnumMap`, `AtomicBoolean`, `AtomicReference`, `ReentrantLock`, `Lock`, `Map.compute`, `TreeMap` neighbours (`firstKey`, `lastKey`, `floorKey`, `ceilingKey`, `firstEntry`, `lastEntry`), `removeIf`, `removeAll`, `retainAll` on lists and sets, anonymous classes, type and record patterns in `switch`, `sealed … permits`, constructor chaining between abstract classes.

- [ ] Write probes, one for each group: `queues`, `more maps`, `anonymous classes see their surroundings`, `a method with a record inside runs twice`, `patterns in switch`, `abstract methods must be written` (`fails: true`), `an unfinished switch over a sealed type` (`fails: true`), `locks and atomics`, `a list changed in its own loop` (answers with the exception's name).
- [ ] Run `npm run check:spring -- probes`. Expected: the new ones differ.
- [ ] Implement until all agree. `ConcurrentModificationException` replaces today's `IllegalStateException`.
- [ ] A type the engine doesn't have, such as `BigDecimal`, says so and names what to use: “BigDecimal isn’t available here. Count whole cents in a long.”
- [ ] `npm run check:spring` (all) and `npm test` pass. Commit.

### Task 2: Two languages in one course

**Files:** create `src/content/language.js`, `src/content/courses/design/index.js`; modify `src/content/{outline,lines,load,course,film,regions,depot}.js`, `src/game/{store,merge,scores,rules}.js`, `server/{progress,github}.js`, `src/engine/{listen,node.worker,spring.worker}.js`, `tests/courses/check.js`; test `tests/language.test.js`, `tests/account.test.js`, `tests/game.test.js`, `tests/github.test.js`.

**Produces:**
```js
// language.js
both(java, js)                      // a value that differs by language, anywhere in an item, also inside lists
LANGUAGES                           // [{ id: 'java', name: 'Java', kind: 'spring', ending: '.java' }, { id: 'js', name: 'JavaScript', kind: 'node', ending: '.js' }]
inLanguage(item, 'java' | 'js')     // the item in one language, with its `language` and `kind`; always the same object for the same input
speakIn(items, language)            // a Map like joinCourse's, in one language
// store.js
languageOf(progress)                // 'java' | 'js'; the choice, or else the language of the course they did more of, or else 'java'
setLanguage(id)
workKey(item)                       // where its code is kept: 'design-race-java'; for other courses the id, as before
projectKey(m, language)             // 'design-m1-java'; for other courses the line, as before
```
Outline: the design line has `languages: true`, no `project`, and `soon: [{ name, modules: [[name, about, project]] }]` for modules 5 to 12. Each of its modules has `project: { name, repo, about }`.

- [ ] Tests: `inLanguage` resolves values inside lists and objects, leaves functions and regular expressions alone, returns the same object twice, and gives items without two languages back unchanged.
- [ ] Tests: a draft in Java survives writing one in JavaScript; stars from one language count once; a project per module and language; `cleanProgress` keeps `language`, `design-m1-java` and drafts named `design-race-js`, and drops `design-m1-python`; `merge` settles `language`.
- [ ] Tests: progress saved before this course loads with all stamps; `allDone` needs only lines without `soon`; `courseFinished` is false for a line with `soon`; the daily pool has no design stops.
- [ ] Test: `/api/github?go=design-m1` comes back to `/project/design-m1`.
- [ ] Implement. The workers load the design course only when one of its items is asked for. `checkCourse` runs every item in both languages. `npm test` passes. Commit.

### Task 3: Checks that don't care about the language

**Files:** create `src/engine/objects.js`, `src/engine/node/objects.js`, `src/engine/spring/objects.js`, `src/content/courses/design/parts.js`; modify `src/engine/{nodeEngine,springEngine,sources}.js`, `src/content/checks.js`, `src/game/scores.js`; test `tests/objects.test.js`.

**Produces:** every check gets, besides what it has now,
```js
await make('CarPark', 12, prices)   // a handle; its methods take and give plain values, or handles
await park.enter('AB-12', 9)        // lists, maps and records arrive as JSON; “nothing” is null in both languages
await refusal(() => park.enter(…))  // { type, message }; complains if nothing was thrown, or if it was an accident such as a null
await meddle(card, 'trips')         // asks for the list, and tries to change it from outside
```
`check.with` (files) puts extra files behind the learner's for that check. A build has `rule: { name, story, files }`; checks made with `survives(…)` (group `rule`, 25 points, “It survives a new rule”) get those files, and only run once everything under “It works” passes. Item field `with` does the same for all checks of an item.

- [ ] Tests, each in both languages with the same check: numbers, text, lists, maps, records, enums and “nothing” go in and come out the same; an object made here can be handed to another; a missing class, constructor or method is named in plain words; an exception arrives with its message; a `NullPointerException` or `TypeError` counts as an accident; `meddle` finds a list that's shared, and accepts a copy or a locked one.
- [ ] Tests for the rule: a design made of parts passes, one long `if` fails; if “It works” isn't complete the rule waits and says so; if our file doesn't fit because the interface was changed or deleted, the message starts “Our new class can’t work with your code:” and names the missing method or type.
- [ ] Implement, `npm test` passes, commit.

### Task 4: The drawing

**Files:** create `src/diagram/{read,layout}.js`, `src/components/Diagram.jsx`, `src/styles/design.css`; modify `src/components/Visual.jsx`, `src/engine/sources.js`; test `tests/diagram.test.js`.

**Produces:**
```js
readClasses(files, language)  // { classes: [{ name, kind, file, fields: [{ name, type, hidden, fixed }], methods: [{ name, params, returns, hidden, open }] }], links: [{ from, to, type: 'is' | 'has', many }] }, or null if it can't be read
layOut(model, width)          // { width, height, boxes: [{ name, x, y, w, h }], lines: [{ link, points }] }
<Diagram files language extra lit />   // `extra`: names drawn dashed, as added by us
```
`look` checks get the model as their fourth argument. Lesson visuals get the kind `classes`: frames `{ on, say, show: [names], fresh: [names] }`, drawn from the lesson's own example.

- [ ] Tests: Java and JavaScript versions of the same three classes give the same names and links; `List<Ticket>`, `Map<String, Ticket>` and `this.tickets.push(new Ticket())` count as many; a class that only mentions another in a method isn't linked; half-typed code gives null in Java, and the component keeps its last picture.
- [ ] Tests: no two boxes overlap and no line crosses a box, for each project's solution and for ten classes; parents are above their children.
- [ ] Implement. On narrow screens the drawing scrolls sideways in its own box. Commit.

### Task 5: The app window

**Files:** create `src/components/AppWindow.jsx`, `src/content/courses/design/page.js`; modify `src/engine/{client,nodeEngine,springEngine}.js`; test `tests/app-window.test.js`.

**Produces:**
```js
openApp(kind, id, files)      // { ok } or { ok: false, error }: starts it in the worker, and keeps it running
askApp(kind, { method, url, body, headers })   // { status, headers, text, logs }
page({ title, style, body, script })           // one HTML file that works in the window and from a real server
```
The page runs in `<iframe sandbox="allow-scripts allow-forms" srcdoc>`, with a `fetch` that goes to the worker through `postMessage`. Only messages from that frame are answered.

- [ ] Tests: state survives between two requests; opening again starts fresh; grading in between doesn't disturb the open app; an app that never answers gives a message after 6 s, and the next check works.
- [ ] Implement, commit.

### Task 6: Many callers at once

**Files:** create `src/engine/turns.js`, `src/engine/java/turns.js`, `src/engine/node/turns.js`; modify `src/engine/java/{runtime,library}.js`, `src/engine/node/program.js`, `src/engine/objects.js`; test `tests/turns.test.js`.

**Produces:**
```js
await together({
  start: async t => t.make('Seats'),                       // fresh for every order
  callers: [['Ann', s => s.book('A1', 'Ann')], ['Ben', s => s.book('A1', 'Ben')]],   // one call each
  judge: async (results, seats) => complaint or nothing,   // results: [{ value } or { error }]
})
```
- **Java:** the second caller runs to its end at each step of the first where shared data is read or written, once for every step and for both callers as first. If it needs a lock that the first one holds, that order is dropped, but if the first then needs a lock of the second, it's a deadlock. Plain maps and lists that two callers use without a common lock are reported too, because they can lose entries (not `final` values, `volatile` fields, atomics or concurrent collections).
- **JavaScript:** short timers become gates, and are opened in every order (200 at most). A caller that never ends is a deadlock.
- Messages say who did what when: “Ann looked if A1 is free. Before Ann could book it, Ben booked it. Both were told it’s theirs.”

- [ ] Tests, in both languages where they apply: check-then-act, lost update, two locks in opposite order, a lock held while waiting for the payment; each correct version passes: `synchronized` method and block, `ReentrantLock`, `putIfAbsent` on a `ConcurrentHashMap`, locks in a fixed order, a `Lock` made of promises. `putIfAbsent` on a plain `HashMap` is reported.
- [ ] Implement, commit.

### Task 7: The screens

**Files:** create `src/components/{LanguageSwitch,NewRule,Interview,BuildFrame}.jsx`; modify `src/pages/{Play,Build,Test,Project,MapPage,Home,Sandbox}.jsx`, `src/components/{Scene,Journey,Publish,FileTabs,Logo}.jsx` as needed, `src/styles/{base,home,map,course,design}.css`, `src/App.jsx`.

- [ ] Grand Junction: letter D, line colour `#6b46b8`, wash `#efeaf8`, dark versions with at least 4.5:1 contrast; scene, five props for the track, livery “Junction violet”, stamp “System design terminus”. Six lines fit the map's bar and the home page's posters at 360, 768 and 1280 px.
- [ ] Map: the four modules, then “Still to come” with parts 2 and 3, which can't be opened. A card to pick the language. “My projects” instead of one project. One line says what the course can't teach: running a system for real users.
- [ ] Lesson and build: switch at the right end above the editor. Changing it never asks, because nothing is lost. A test keeps the language it was started in.
- [ ] Build: above the editor a panel with two tabs, “Your classes” and “The app”. The yellow card “The rules just changed” appears the first time everything under “It works” passes, with our class to read. The brief says from the start that the rules will change. After the build works, a tab “Interview” with follow-up questions and short answers (`interview: [[question, answer]]`).
- [ ] `/project/design` lists the module projects, `/project/design-m1` shows one, in the chosen language, with ZIP and GitHub.
- [ ] Browser check with a stand-in module: switch language halfway in a lesson, a build and a test, and reload. Both versions are still there. Commit.

### Tasks 8 to 11: The modules

**Files, for each module N:** create `src/content/courses/design/mN/{index,build,test,page}.js`; test `tests/courses/design-N.test.js` (`checkCourse('design', n => n === N)`).

**Steps for each module:** lessons with solution, starter, three hints and picture in both languages → `checkCourse` passes → build with page, rule, interview questions → test → `check:design` (Task 12) passes → play it in the browser in both languages → commit.

**Task 8, module 1: Classes with one job** (project “Station car park”, `station-car-park`)

| Id | Name | Title | The learner writes |
|---|---|---|---|
| `design-words` | From words to classes | The left luggage office | `Luggage`: `store(owner, item)` gives a number, `collect(number)` gives the item back once |
| `design-private` | Keep your data to yourself | The card that went below zero | `TravelCard`: `topUp`, `pay`, `balance`, `trips`; wrong amounts are refused, the list can't be changed from outside |
| `design-parts` | Has a, or is a | A train is not an engine | `Train` made of an `Engine` and `Carriage`s: `add`, `seats`; too heavy is refused |
| `design-one-job` | One reason to change | The machine that did it all | `PriceList`, `Receipt` and `TicketMachine` out of one class |
| `design-values` | Values that never change | Ten cents too many | `Money`: `plus`, `times`, equal by value, shown as `€4.50` |

Build: `Ticket`, `HourlyPrices` (first hour €2.00, each started hour after it €1.50, at most €12.00 a day), `CarPark(places, prices)` with `enter(plate, hour)`, `leave(number, hour)`, `free()`, `inside()`. Given: the interface `Prices`: `priceFor(from, to)`. New rule: `EveningPrices`, a flat price after 18:00.

**Task 9, module 2: Change without breaking** (“Split the bill”, `split-the-bill`)

| Id | Name | Title | The learner writes |
|---|---|---|---|
| `design-strategy` | Swap the rule, not the code | Another discount, another if | `Till(discounts)`, `StudentDiscount`, `GroupDiscount`; a discount we add must work |
| `design-interfaces` | Small, honest interfaces | The ticket you can’t refund | `Refundable` split off from `Ticket`, `RefundDesk` |
| `design-injection` | Ask for what you need | The sign that broke at midnight | `WelcomeSign(clock)`, no clock of its own |
| `design-factory` | One place that chooses | What would you like to eat? | `Menu`: names to makers, unknown names are refused with the ones it knows |
| `design-cents` | Money that adds up | The cent nobody wanted | `Shares.of(cents, people)`: differ by one cent at most, and always add up |

Build: `EqualSplit`, `ExactSplit`, `Expense`, `Group` with `add`, `balances()`, `settle()` (at most one payment fewer than people). Given: the interface `Split`: `sharesOf(cents, people)`. New rule: `SharesSplit` (Ann ate twice as much).

**Task 10, module 3: Patterns** (“Delay alerts”, `delay-alerts`)

| Id | Name | Title | The learner writes |
|---|---|---|---|
| `design-observer` | Tell everyone who asked | Train 12 is late | `DelayBoard`: `subscribe`, `unsubscribe`, `announce`; one listener that fails doesn't stop the rest |
| `design-decorator` | Wrap it | Try that again | `RetrySender(sender, times)`; works around any sender, also around itself |
| `design-adapter` | A plug that fits | Their code, your words | `PagerSender` around an old pager library that answers with codes |
| `design-state` | What may happen next | The life of a ticket | `Ticket`: `pay`, `use`, `cancel`; every state knows its next ones |
| `design-undo` | Do it, and undo it | Who deleted platform 4? | commands with `run` and `undo`, an `Editor` with `undo` and `redo` |
| `design-simple` | When to leave it out | Eleven classes for one sum | the same behaviour with two classes |

Build: `Subscriber`, `QuietHours`, `RetryChannel`, `Alerts` with `subscribe`, `announce(train, minutes, hour)`, `morning()` for what was held back. Given: the interface `Channel`: `name()`, `send(to, text)`, and an e-mail and an SMS channel. New rule: `ScreenChannel`, which takes 20 characters at most and sometimes refuses.

**Task 11, module 4: Many people at once** (“Cinema seats”, `cinema-seats`)

| Id | Name | Title | The learner writes |
|---|---|---|---|
| `design-race` | Two buyers, one seat | Both of them got A1 | `Seats.book(seat, name)`, one step instead of two |
| `design-locks` | Locks, always in order | Nobody can move | `Bank.transfer(from, to, cents)` without a deadlock |
| `design-hold` | Hold it for ten minutes | Still thinking about it | `Holds(clock)`: `hold`, `isFree`; time runs out without a timer |
| `design-lru` | Keep what’s used | The drawer with three maps | `RecentCache(size)`: `get`, `put` |
| `design-limiter` | Not so fast | A hundred clicks a second | `RateLimiter(limit, seconds, clock)`: `allows(who)` |

Build: `Cinema` with `hold(who, seats)` (all or none), `pay(holdId)`, `free()`. Given: the interface `Payments`: `charge(who, cents)`, `refund(who, cents)`, and `Clock`. Nobody waits while somebody else pays. New rule: `SlowPayments`, which answers after the hold has run out: the money goes back, or the seats are still theirs, but never neither.

### Task 12: Take it home, and compare with the real thing

**Files:** modify `src/export/{index,node,spring,readme}.js`, `tests/exports/{run,tools}.mjs`, `tests/spring-boot/{compare.mjs,src/main/java/host/Host.java}`, `tests/node/{compare,child}.mjs`, `package.json` (`check:design`).

- [ ] A project has the learner's files, the given ones, `public/index.html` or `src/main/resources/static/index.html`, the tests that came with the build, our new class, and a README that names both the course and the module.
- [ ] `check:exports -- design` builds and tests all eight projects with Maven and npm, starts each, and gets its page and one answer.
- [ ] `check:design` runs every check of the course with a real JDK (objects by reflection, `together` with two real threads, 2,000 rounds) and real Node.js. Solutions never fail. Every starter that our engine calls a race shows it with real threads within 20,000 rounds.
- [ ] Commit.

### Task 13: Everything together

- [ ] `npm test`, `check:spring`, `check:node`, `check:exports`, `check:design`, `vite build`: all pass, and the first page load didn't grow by more than 5 KB.
- [ ] Play all four modules in the browser in both languages with the solutions: 100 points each. axe finds nothing on the new pages, in both themes. Look at 360, 768 and 1280 px.
- [ ] README, a private preview on Vercel, then ask the owner before anything goes live.
