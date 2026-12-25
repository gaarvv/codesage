<img src="frontend/public/icon-192.png" width="72" alt="">

# CodeSage

A game that teaches backend development. You run a railway, and the trains only move when your SQL, Postgres, MongoDB and Node.js code works.

**Play it:** https://codesage-gaarvv.vercel.app

![The network map: four coloured lines, where each stop is a level](docs/map.png)

## What's in it

- **39 levels on four lines.** SQL, Postgres, MongoDB and Node.js. Early levels give you tiles to put in order, later ones ask you to type, and each line ends with a harder "terminus" job.
- **Feedback on every run.** Your result is shown next to the expected one, with a sentence on what differs. Any correct solution passes, not only ours.
- **Help when you're stuck.** Three written hints per level, the full answer, and Sage, an AI tutor that gives a nudge based on your code.
- **An arcade.** Signal Rush (a 60-second quiz), Loop Line (predict what Node prints) and Coupling Yard (rebuild a broken query).
- **A sandbox** for all three engines, and a **logbook** with ranks, streaks and stamps.

![A level: the lesson on the left, the editor and result on the right](docs/level.png)

## How it works

Learner code never reaches a server. It runs in the browser, inside Web Workers, so an endless loop can be stopped without freezing the page.

| Line | Engine |
|---|---|
| SQL, Postgres | [PGlite](https://pglite.dev): real Postgres compiled to WebAssembly (about 5 MB on the first visit) |
| MongoDB | [mingo](https://github.com/kofrasa/mingo), which implements Mongo's query language in memory. It isn't a MongoDB server, so indexes and transactions aren't available |
| Node.js | A small CommonJS loader with compact versions of `express` and `events`. There are no files or network ports |

To grade a level, the engine runs your code and the level's model solution on identical fresh data and compares the two. Node levels run a list of checks instead.

### Where things are

```
frontend/src/content/   Levels, map positions, quiz questions and puzzles
frontend/src/engine/    Runs and grades learner code
frontend/src/game/      XP, ranks, streaks, saved progress, sound
frontend/src/pages/     One file per screen
frontend/tests/         Solves every level and checks every puzzle
backend/                FastAPI service that talks to the AI model on Groq
```

To add a level, add an object to one of the `content/*Levels.js` files and a position for it in `content/map.js`. The tests then check that its solution passes and its starting code doesn't.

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
