<img src="frontend/public/icon-192.png" width="72" alt="">

# CodeSage

Learn backend development by building it. You run a railway, and the trains only move when your SQL, Postgres, MongoDB, Node.js and Spring Boot code works. Each course ends with a project of your own that you can put on GitHub, and system design brings one with every module.

**Play it:** https://codesage-gaarvv.vercel.app

![A course: its modules on the left, your score and your project on the right](docs/map.png)

## What's in it

Six courses, 50 modules and 323 lessons:

| Course | Modules | What you build |
|---|---|---|
| SQL | 4 | A set of reports for the railway's managers |
| Postgres | 5 | The database behind a ticket office: tables, rules, functions, migrations |
| MongoDB | 6 | The data layer of a passenger app |
| Node.js | 8 | A ticket shop's API with Express and Postgres: accounts, bookings, tests |
| Spring Boot | 15 | Hard and playful things: a search engine, a Battleships server with a robot, a programming language of your own, a small Spring that connects the parts of an app, a judge that runs the programs of strangers, a Redis of your own that survives a power cut, a small Git that the real `git clone` can talk to, a stock exchange that never loses a cent, a sign-in server that checks the codes from your phone, a rate limiter written tests first, with 37 planted mistakes for those tests to find, a monitoring server that reads the numbers of real Spring Boot apps, as Prometheus does, a job queue that loses nothing, even if a worker is gone in the middle of a job, an API gateway that notices within a few calls that a service is ill, and puts nobody through to it until it's well again, a Kafka of your own that Kafka's real programs can talk to, and a ride app that finds the nearest coach, shows it coming, and gets the money exactly once |
| System design | 12 | Twelve projects: a car park, a bill splitter, delay alerts, cinema seats, short links, the same for millions of people, a leaderboard, a news feed, a shop whose e-mails always arrive, food orders on a train, split into four services, a kiosk that takes money without ever taking it twice, and a ticket platform that survives the loss of a database |

System design is written twice, in Java with Spring Boot and in JavaScript with Node.js, and you can switch at any time. Part 1 is about code: classes with one job, SOLID, patterns, and many people at once. Part 2 is about big systems: APIs and tables, estimates, caches with Redis, data on many machines, queues and failures. Part 3 is about microservices: where to cut, what to do when another service is away, events with Kafka, money and promises, and what a system needs so that somebody can look after it at night. You can switch a service off, or let it lose its data, and see what breaks. It ends with an interview, where you're the one who's asked.

Every module has three parts:

1. **Lessons.** Short ones, with one idea each. A lesson starts with an explainer you click through, which shows what each line does to the data or the request. Then you write the code. You see your result next to the expected one, with a sentence on what differs, and any correct solution passes, not only ours.
2. **A build.** You add a real feature to your own project, using what the lessons taught. It's judged out of 100: 60 for whether it works, 25 for how it handles bad input and 15 for how it's organised. You see every check and why it failed.
3. **A test.** Five questions and two pieces of code, without hints. 70 of 100 points open the next module. You can take it again as often as you like, and get questions you haven't seen.

The score of a course is half builds, half tests.

**Your project is real.** Download it as a ZIP, or send it to a GitHub repository. It comes with a README, tests, and everything needed to run it on your own computer, with nothing of CodeSage inside.

**Things break here, on purpose.** Every module of the Spring Boot course has an incident: a broken server and its real log. You find the line that matters, repair the cause, and learn what to do when it happens at work. When your own code breaks, the line that caused it lights up in the editor, with the error right below it. The errors you've solved go into your **error book**, which you can search by pasting a line from your own log.

**A diary for GitHub.** What you write in the module tests of the Spring Boot course becomes a repository that grows with you, with real JUnit tests.

There's also:

- **Help when you're stuck.** Three written hints per lesson, the full answer, and Sage, an AI tutor that gives a nudge based on your code.
- **A train of your own.** Stars and daily jobs earn coins for engines, paint and spare tickets, which save your streak if you miss a day.
- **An arcade.** Switchyard (send each request down the right track), Signal Rush (a 60-second quiz), Loop Line (predict what Node prints) and Coupling Yard (put broken code back together).
- **A new rule.** Each system design project ends with a class your code has never seen, such as a longer pass or a slow bank. Your design has to cope without a change.
- **Rush hour.** You draw a system, with servers, databases, caches and queues, and then an evening's traffic runs through it. You see where it jams, what it costs, and what's left when a part breaks.
- **A drawing of your classes** that changes while you type, and your web app running beside the editor.
- **A sandbox** for every engine, and a **logbook** with scores, ranks, streaks and stamps.
- **A profile** with your settings: 2, 4 or 8 spaces for each step of the code, light or dark, tiles or writing.

![A build: the job on the left, the project's files and the checks on the right](docs/build.png)

![Rush hour: a drawn system after its first evening, with a jam at the database](docs/rush-hour.png)

## How it works

Learner code runs in the browser, inside Web Workers, so an endless loop can be stopped without freezing the page. It's only sent to a server if you ask Sage for help or a review.

| Line | Engine |
|---|---|
| SQL, Postgres | [PGlite](https://pglite.dev): real Postgres compiled to WebAssembly (about 5 MB on the first visit) |
| MongoDB | A small store with rules, unique indexes and query plans, on top of [mingo](https://github.com/kofrasa/mingo), which implements Mongo's query language. There are no transactions |
| Node.js | A small CommonJS loader with compact versions of `express`, `pg` and the parts of Node's own library that the lessons teach. The database behind `pg` is PGlite. There are no files or network ports |
| Spring Boot | A small Java interpreter and a stand-in for the parts of Spring the lessons teach. See below |
| System design | The Java and Node.js engines above. Where two people come at the same moment, they play both calls in many orders, so a race is found every time and not only now and then. Redis is a small server of our own, with commands that run one at a time. Rush hour is a simulation: every part has a number of places, a time per request and a line in front of it. Several services run in a small world of their own, with a network, a clock and a stand-in for Kafka |

To grade a lesson, the engine runs your code and the lesson's own solution on identical fresh data and compares the two, or runs a list of checks. Builds and tests always run checks.

### Kept honest by the real thing

Most of these engines are imitations, and an imitation that's wrong teaches something wrong. So each one is compared with what it stands for:

| Command | What it does |
|---|---|
| `npm run cases` | Writes down again which input each test case gives and which output it expects, by running the solutions. The lessons show it below the example. Do this after you change a lesson; the tests notice if you forget |
| `npm run check:sql` | Runs every SQL and Postgres solution in a real Postgres server |
| `npm run check:mongo` | Runs every MongoDB solution, and 292 tricky pieces of code, in a real MongoDB with the real shell and driver |
| `npm run check:node` | Runs every Node.js solution with real Node, Express and Postgres |
| `npm run check:spring` | Starts real Spring Boot apps, sends the same requests to both, and compares every status and body |
| `npm run check:design` | Runs every system design solution with real Java and real Node.js. Where two people come at the same moment, that's two real threads, up to 2,000 times. It also makes the usual mistakes on purpose, to see that they go wrong for real as well |
| `npm run check:redis` | Sends thousands of random commands to a real Redis and to ours, and compares every answer |
| `npm run check:traffic` | Starts real servers, sends them requests at random moments, and compares how long people wait with what the simulation says |
| `node tests/spring-boot/twig.mjs` | Plays the same random history with the small Git of the Spring Boot course and with the real one, and compares every hash, comparison, merge and conflict |
| `npm run check:exports` | Takes every project home after each module, installs it and runs its tests, as a learner would. Projects of several services are started with Docker, if there is one, and some services are switched off on the way |
| `npm run check:services` | Runs the same checks with real Spring Boot, real Node.js and a real Kafka, named by `KAFKA_HOME`, and compares every answer |

Three differences between real Java and ours are worth knowing:

- It knows the classes that the lessons need, and many of their neighbours. For any other, you get a message saying so, not a wrong answer.
- A `long` is exact up to 9,007,199,254,740,991. Beyond that you get an error, not a wrong number.
- Threads take turns, and never run at the very same moment. Where it matters, the checks call your code from two at once, in many orders.

### Accounts

Signing in is optional. It keeps progress in Postgres, so it follows you to other devices.

1. Google's button gives the browser a signed token. `POST /api/session` checks the signature and that the token was made for this app, then sets a session cookie that scripts can't read. The database holds only a hash of it.
2. The game always saves in the browser first. A few seconds later, `game/sync.js` sends the change, along with the version it was based on.
3. If another device saved in between, the server refuses and sends its copy. `game/merge.js` joins the two without paying for the same stop twice, and the browser tries again.

The API is a handful of plain functions in `frontend/server/api.js` that take a web `Request` and return a `Response`. The tests run it on a real Postgres with several simulated browsers. The [design notes](docs/superpowers/specs/2026-12-26-google-sign-in-design.md) explain the choices.

### Putting a project on GitHub

`frontend/src/export` adds a README, tests and the build files to a learner's code. For the upload, the learner connects a GitHub App, which only reaches the repositories they allow. `frontend/server/github.js` keeps GitHub's key in an encrypted cookie that scripts can't read, for eight hours at most. It's never stored. An upload is one normal commit on top of what's there, and files that the learner added on GitHub stay.

### Where things are

```
frontend/src/content/     Courses, explainers, countries, quiz questions, puzzles and depot prices
frontend/src/engine/      Runs and grades learner code
frontend/src/export/      Turns a learner's files into a project that runs anywhere
frontend/src/game/        Scores, XP, coins, ranks, streaks, daily jobs, saved progress, accounts, sound
frontend/src/components/  Scenery, trains, the explainer player, the editor
frontend/src/pages/       One file per screen
frontend/server/          Sign-in, saved progress and uploads: the API, its tables and the local version
frontend/api/             The addresses Vercel serves that API at
frontend/tests/           Solves every lesson, build and test, and checks every puzzle and explainer
backend/                  FastAPI service that talks to the AI model on Groq
```

A course is a list of modules in `content/outline.js`, and each module is one file in `content/courses/<course>/`, with its lessons, build and test. The tests check that every solution passes with full marks, that the starting code doesn't, and that every explainer shows what its example really returns.

## Run it locally

You need Node.js 22. Everything except the AI tutor works without the backend.

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The sign-in API runs there too, with its own small Postgres in `frontend/.dev-database`, so there's nothing to set up. The button shows once `src/config.js` has a [Google client ID](DEPLOYMENT.md#sign-in-with-google).

For the AI tutor you also need Python 3.12 and a [Groq API key](https://console.groq.com). In a second terminal:

```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env          # then add your GROQ_API_KEY
uvicorn main:app --reload --port 8001
```

## Tests

```bash
cd frontend && npm test
```

```bash
cd backend && python -m unittest
```

The comparisons with the real thing need the real thing: Postgres' own programs for `check:sql` and `check:node`, `mongod` for `check:mongo` (in your `PATH`, or its place in `MONGOD`), `redis-server` for `check:redis` and `check:design`, and Java 21 with Maven for `check:spring` and `check:design`, which share a folder, so run them one after the other. `check:exports` needs all of them. Each takes the name of a course or module, if you don't want to wait for everything:

```bash
cd frontend && npm run check:exports -- mongo-m6
```

## API

| Endpoint | Request body |
|---|---|
| `POST /mentor` | `language`, `task`, `code`, `problem` |
| `POST /analyze` | `code`, `language` |
| `POST /explain` | `code`, `language` |
| `POST /convert` | `code`, `from_language`, `to_language` |

They share one limit: 5 requests a minute and 50 a day for each visitor, then the answer is 429. With a [Cloudflare Turnstile](DEPLOYMENT.md#protect-the-ai-tutor) key they also want an `X-Turnstile-Token` header, and answer 403 without a good one.

The game uses `/mentor` and `/analyze`. Sign-in runs on the site itself:

| Endpoint | What it does |
|---|---|
| `GET /api/session` | Who is signed in, and their progress |
| `POST /api/session` | Signs in with a Google `credential` |
| `DELETE /api/session` | Signs out |
| `PUT /api/progress` | Saves `progress`, if `version` is still the latest |
| `DELETE /api/account` | Deletes the account and everything in it |
| `GET /api/github` | Connects GitHub (`?go=<course>`), or says who is connected |
| `POST /api/github` | Creates a repository with a project in it, or updates it |
| `DELETE /api/github` | Forgets the connection |

## Limits

- Without signing in, progress stays in one browser.
- Scores and progress are worked out in the browser, so people can fake their own. Don't build a leaderboard or a certificate on them.
- Sage uses a small language model and can be wrong.
- The solutions ship with the page, so anyone who looks can find them. Fine for learning, not for exams.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md).
