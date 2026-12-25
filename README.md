<img src="frontend/public/icon-192.png" width="72" alt="">

# CodeSage

A game that teaches backend development. You run a railway, and the trains only move when your SQL, Postgres, MongoDB, Node.js and Spring Boot code works.

**Play it:** https://codesage-gaarvv.vercel.app

![The map: one line winding through its own country, where each stop is a level](docs/map.png)

## What's in it

- **49 levels on five lines.** SQL, Postgres, MongoDB, Node.js and Spring Boot. Each line crosses its own country. Early levels give you tiles to put in order, later ones ask you to type, and each line ends with a harder "terminus" job.
- **See it, then do it.** Every level starts with a short explainer you click through. It plays an example one line at a time and shows what each line does to the data or the request.
- **Feedback on every run.** Your result is shown next to the expected one, with a sentence on what differs. Any correct solution passes, not only ours.
- **Help when you're stuck.** Three written hints per level, the full answer, and Sage, an AI tutor that gives a nudge based on your code.
- **A train of your own.** Stars and daily jobs earn coins. Spend them in the depot on engines, paint and spare tickets, which save your streak if you miss a day. Every eight stops add a carriage.
- **An arcade.** Switchyard (send each request down the right track), Signal Rush (a 60-second quiz), Loop Line (predict what Node prints) and Coupling Yard (put broken code back together).
- **A sandbox** for every engine, and a **logbook** with ranks, streaks and stamps.

![A level: the explainer on the left, the code, the train and the checks on the right](docs/level.png)

## How it works

Learner code runs in the browser, inside Web Workers, so an endless loop can be stopped without freezing the page. It's only sent to a server if you ask Sage for help or a review.

| Line | Engine |
|---|---|
| SQL, Postgres | [PGlite](https://pglite.dev): real Postgres compiled to WebAssembly (about 5 MB on the first visit) |
| MongoDB | [mingo](https://github.com/kofrasa/mingo), which implements Mongo's query language in memory. It isn't a MongoDB server, so indexes and transactions aren't available |
| Node.js | A small CommonJS loader with compact versions of `express` and `events`. There are no files or network ports |
| Spring Boot | A small Java interpreter and a stand-in for the parts of Spring the levels teach. See below |

To grade a level, the engine runs your code and the level's model solution on identical fresh data and compares the two. Node and Spring levels run a list of checks instead.

### Spring Boot without a JVM

Java and Spring don't run in a browser, so `frontend/src/engine/java` parses and runs a subset of Java, and `frontend/src/engine/spring` does the work Spring would do: creating beans, injecting them, matching routes, reading JSON, validating it, saving entities and rolling back transactions.

To keep it honest, `npm run check:spring` starts a real Spring Boot app, sends the same requests to both, and compares every status and body. It covers all ten levels, their examples and a set of extra programs.

It isn't a Java compiler, and three differences are worth knowing:

- Wrong types and unhandled checked exceptions aren't reported up front. A wrong type shows up when that line runs.
- `HashMap` and `HashSet` keep the order you added things in. Real Java doesn't promise any order.
- Classes the levels don't use are mostly missing. You get a message saying so, not a wrong answer.

### Where things are

```
frontend/src/content/     Levels, explainers, countries, quiz questions, puzzles and depot prices
frontend/src/engine/      Runs and grades learner code
frontend/src/game/        XP, coins, ranks, streaks, daily jobs, saved progress, sound
frontend/src/components/  Scenery, trains, the explainer player, the editor
frontend/src/pages/       One file per screen
frontend/tests/           Solves every level, checks every puzzle and explainer
backend/                  FastAPI service that talks to the AI model on Groq
```

To add a level, add an object to one of the `content/*Levels.js` files and an explainer with the same id to `content/visuals.js`. The tests then check that the solution passes, that the starting code doesn't, and that a SQL or MongoDB explainer ends with what its example really returns.

## Run it locally

You need Node.js 22. Everything except the AI tutor works without the backend.

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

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

This one compares the Spring line with real Spring Boot. It needs Java 21 and Maven:

```bash
cd frontend && npm run check:spring
```

## API

| Endpoint | Request body |
|---|---|
| `POST /mentor` | `language`, `task`, `code`, `problem` |
| `POST /analyze` | `code`, `language` |
| `POST /explain` | `code`, `language` |
| `POST /convert` | `code`, `from_language`, `to_language` |

The game uses `/mentor` and `/analyze`.

## Limits

- Progress is saved in one browser. There are no accounts, so it doesn't follow you to another device.
- Sage uses a small language model and can be wrong.
- The solutions ship with the page, so anyone who looks can find them. Fine for learning, not for exams.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md).
