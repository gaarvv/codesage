# Full courses: modules, builds, tests and GitHub upload

## Why
Each line had 9 or 10 stops: an introduction. The goal is that someone starts from
nothing and ends with a backend they built, understand, and can show to an employer.

## What
Every line becomes a course made of modules. A module has three parts:

1. **Lessons**: about five short stops with one idea each. The 49 original stops keep
   their ids, so nobody loses progress.
2. **Build**: the learner adds a real feature to their own project, using what the
   lessons taught. The project grows from module to module.
3. **Test**: five questions and two coding tasks, no hints, 100 points. 70 passes and
   opens the next module. Retakes draw what you haven't seen yet. The best score counts.
   You may take a test early, to skip what you already know.

| Course | Modules | The project |
|---|---|---|
| Spring Boot | 8 | A ticket office API: trips, bookings, accounts, tests |
| Node.js | 8 | The same product, in Express and Postgres |
| SQL | 4 | A set of reports for the railway's managers |
| Postgres | 5 | The ticket office's database: tables, rules, functions |
| MongoDB | 6 | The passenger app's data layer |

Order of work: Spring Boot, Node.js, SQL and Postgres, MongoDB.

## Scores
- A build has checks in three groups: it works (60), it handles bad input (25), it's
  well organised (15). All of the first group must pass to finish the build.
- A test gives 8 points per question and 30 per coding task, shared over its checks.
- The course score is the average of every module's build and test, so half and half.
- Checks run in the learner's browser. Scores are for learning and can be faked, so
  they're not certificates.

## The project
- Stored as named files with the rest of the progress. Each build starts from the
  learner's own files. "Use Sage's files" swaps in a working version of the part before.
- It must run outside CodeSage. The download and the upload add what's missing (a build
  file, a README, tests), and we run that same export with real Spring Boot, Node,
  Postgres and MongoDB.
- ZIP download needs no account. GitHub upload uses a GitHub App, which only reaches
  repositories it created or was given. The token stays in an encrypted, HttpOnly
  cookie for at most 8 hours. We never store it.

## Approaches considered
- **One growing project per course (chosen)** or a separate one per module. Separate
  projects are easier to grade, but they never teach what it's like to change code that
  already exists.
- **Our own runtime in the browser (chosen, extended)** or real servers that run
  learners' code. Servers would be exact, but cost money per run and need sandboxing. We
  keep the stand-in honest by comparing it with the real thing.
- **GitHub App (chosen)** or OAuth App. An OAuth App would ask for write access to all of
  someone's public repositories.

## Not included
Certificates, leaderboards, AI grading, teams, paid plans.

## Left to the builder
Exact lessons, wording, screen layouts, file formats.
