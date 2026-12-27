# System design course: code design, big systems and microservices

## Why
The five courses teach one tool each. Nobody learns there how to decide: which classes,
which services, what happens when a million people come. Employers ask for exactly that,
in interviews and at work. The goal is a course that starts at “what is a class for” and
ends with a system of several services that the learner designed, built and can defend.

## What
A sixth line, **D, System design**, in a new country, Grand Junction, where all lines meet.
Twelve modules. Each has about five lessons, one small project and a scored test.

| Part | Modules | Projects |
|---|---|---|
| 1. Code design (LLD) | 1 Classes with one job, 2 Change without breaking, 3 Patterns, 4 Many people at once | Car park, bill splitter, notifications, cinema seats |
| 2. Big systems (HLD) | 5 APIs and data, 6 How big is it, 7 Remember the answer, 8 Data on many machines, 9 Queues and failures | Short links, the same at huge scale, leaderboard, news feed, order emails |
| 3. Microservices | 10 Split it up, 11 Money and promises, 12 The interview | Food orders, checkout, a ticket platform of four services |

Every coding exercise exists in **Java (Spring Boot) and JavaScript (Node.js)**. The learner
picks, and can switch at any time. Data parts use SQL, Postgres and MongoDB.

Each part goes live by itself, after the owner says so. The map shows what is still to come.

## What makes it different
- **The new rule.** When a build works, the rules change: we add a class that the code has
  never seen, and the design has to cope without an edit. That is what interviewers try too.
- **A drawing of your classes**, made from the code while you type.
- **Real apps.** Each project has a finished web page, and the learner's code is its server.
  In part 3 there are several services, and you can switch one off to see what breaks.
- **Rush hour** (part 2). You draw a system from parts that cost money, and traffic runs
  through it until something jams.

## Scores
- A build: it works (60), it survives a new rule (25), it's well organised (15).
- A drawing in the simulator: goals for speed, for the share of requests that work, for the
  cost, and for surviving a broken server.
- Tests and the course score work as in the other courses.

## The projects
Every module has its own small project, instead of one that grows through the course. Each
can be downloaded or uploaded as a repository of its own, with its page, tests and a README.
From part 3 that includes Docker Compose. A project is kept once for each language.

## Constraints
- Learner code keeps running in the browser, in the engines we have. What they can't do for
  real (threads, Redis, Kafka) gets a small stand-in, and every stand-in is compared with
  the real thing.
- One set of checks marks both languages, so that both are asked the same.
- Nobody loses progress, and the other five courses don't change.

## Approaches considered
- **One course that spans the frameworks (chosen)**, or a module at the end of each of the
  five courses. The second repeats the same theory five times, and leaves no place for
  services that work together.
- **Building and simulating (chosen)**, or reading and quizzes only. Reading would be quick
  to make, but it's free everywhere, and nobody learns to design by reading.
- **Two languages, chosen by the learner (chosen)**, or one. One would halve the work, but
  the owner asked for each framework, and people learn design best in the language they know.

## Not included
Front-end lessons (the pages are given), practice with AWS or Kubernetes (they can't run in
a browser), certificates. The course says plainly that running a system for real users
teaches what no course can.

## Left to the builder
Exact lessons, wording, screen layouts, file formats, how the stand-ins work.
