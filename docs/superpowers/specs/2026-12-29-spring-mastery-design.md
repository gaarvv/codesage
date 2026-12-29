# Spring Boot, from nothing to mastery

Date: 29 December 2026. Follows [the full courses](2026-12-26-full-courses-design.md). It covers Spring Boot only; other courses can follow the same pattern later.

## What was asked for

- Somebody who finishes the course can write any service in Spring Boot, and split one into microservices.
- Every concept is in it, checked against the Spring Boot documentation.
- Concepts are learnt by writing small useful features of big software, not by reading.
- Every module has a debugging session: understand an error, fix it, avoid it, and handle it in production.
- Projects that are useful, interesting and hard. No generic CRUD: an own Redis, an own compiler, memory management.
- Good practice is taught through the projects.
- Projects and module tests can go to the learner's GitHub, with unit tests.
- A smooth curve, from no experience to mastery.

## What is there today

8 modules with 42 stops, all checked against a real Spring Boot. The lessons are sound and stay. What's missing:

- One project for the whole course, a ticket office. It is CRUD, which is exactly what nobody wants to show.
- No debugging. A learner never sees a stack trace that isn't their own.
- Java stops at streams: no objects with state, generics, recursion, memory or threads.
- Not in it at all: profiles and typed settings, bean lifecycle, aspects, filters, events, background work, retries, metrics and health, tokens, mocks and slice tests, migrations, N+1 queries, and everything between services.

## Approaches

1. **Add modules, keep the ticket office.** Least work, but the projects stay what they are.
2. **A new course next to the old one.** Clean, but two Spring courses confuse, and progress is lost.
3. **Chosen: one course, rebuilt around its lessons.** All 42 stops keep their ids. New modules go in between where the curve needs them. Every module gets a project of its own, a debugging session, and a page beside the editor. Whoever has a ticket office keeps it and can download it.

## The course

Five parts, 15 modules. New modules and stops are marked with +.

| # | Module | Learns | Project |
| --- | --- | --- | --- |
| | **Java, from nothing** | | |
| 1 | Java for servers | values, decisions, records, lists, maps, streams | **A search engine**: index, search, ranking, snippets |
| 2 | Your first API | GET, JSON, paths, filters, POST, change and delete | **Battleships**: the server of a real game, against a robot |
| 3 + | Objects that work together | state, enums, exceptions, generics, reading text, recursion, sealed types | **A programming language**: tokens, tree, compiler and a machine that runs it |
| | **Inside Spring** | | |
| 4 | Services and beans | services, Optional, interfaces, beans, settings, + lifecycle and scopes, + aspects | **A small Spring**: a container that wires classes, finds loops and starts things in order |
| 5 | Validation and errors | validation, exceptions, problem details, + filters | **A code judge**: takes programs in the learner's own language, runs them against tests, stops endless ones |
| 6 + | Under the hood | references, equals and hashCode, a hash map by hand, a cache that forgets, threads, locks | **An own Redis**: commands, expiry, eviction, a log that survives a crash. At home the real `redis-cli` talks to it |
| | **Data** | | |
| 7 | Data that lasts | entities, repositories, relations, pages, DTOs, + N+1 queries, + migrations | **A small Git**: content by hash, commits, branches, history, differences |
| 8 | Rules and transactions | transactions, states, dirty checking, versions, + rollback rules | **A stock exchange**: an order book where money and shares always add up |
| | **Safe and sure** | | |
| 9 | Logins and security | hashes, filter chain, users, roles, ownership, + tokens, + other sites | **A sign-in server**: signed tokens, refresh tokens, codes from an authenticator app |
| 10 | Tests you can trust | tests, edges, stand-ins, + mocks, + testing an endpoint | **A rate limiter**, tests first: planted bugs have to be caught |
| | **Production** | | |
| 11 + | Running in production | logs, + profiles and typed settings, + health, + metrics, + containers | **A watchtower**: collects numbers, works out percentiles, wakes somebody up |
| 12 + | Fast and in the background | caching, + several at once, + schedules, + events, + retries | **A job queue**: retries, backoff, dead letters, schedules |
| 13 + | Microservices | + calling a service, + timeouts, + circuit breakers, + finding services, + safe repeats | **An API gateway**: routes, limits, breakers, spreading the load |
| 14 + | Events between services | + sending, + listening, + twice the same, + outbox, + dead letters | **An own Kafka**: partitions, offsets, consumer groups |
| 15 + | The big launch | the festival, + three incidents in one night | **A ride app**: nearest driver, trip states, payment, live events |

Modules are written and released in this order. Until a module is rewritten, its old build stays.

### The documentation, topic by topic

Taught by writing it: configuration classes, auto-configuration (module 4 builds one), beans and injection, external configuration, profiles, logging, AOP, JSON, task execution and scheduling, web MVC with validation and problem details, API versions, graceful shutdown, SQL databases and JPA, transactions, caching, REST clients and HTTP interfaces, Kafka, WebSecurity and tokens, testing with slices and mocks, containers, health, metrics, tracing by request id.

Taught by reading and choosing, in lessons and tests: build systems, dev tools, OAuth 2 login, Testcontainers, migrations with Flyway, native images, reactive web, GraphQL, gRPC, RabbitMQ.

Named, not taught: JMS, Pulsar, RSocket, Hazelcast, Quartz, JTA, SAML, web services, Cloud Foundry, Kotlin. They are rare in job adverts, and the documentation is enough once the rest is known.

## Parts of a module

1. **Stops.** As today, plus one line, “In big software”, that says where this very feature is used.
2. **An incident.** The debugging session, always the last stop before the build. See below.
3. **The project.** A build with a page beside the editor. Its steps are ticked off one by one as their checks pass, so a hard project is a row of small wins.
4. **The test.** Questions and coding tasks, as today.

### Incidents

A stop of its own kind, `mode: 'incident'`. It always goes the way it goes at work:

1. **The alarm.** What people see, and the log. Text and stack traces come from a real Spring Boot.
2. **Read it.** The learner clicks the line of the log that says where to look. Wrong lines say what they are good for.
3. **Fix it.** The editor opens at the broken code. The checks begin with the request that failed.
4. **Afterwards.** What to do first when this happens in production, and how to stop it from ever coming back.

Next to it stands a short list of the errors of this module: the text, what it means, what to do. All of these together are the learner's **error book**, a page of its own.

## GitHub

- **Each project** is a repository of its own, with a README, a `pom.xml`, the page and JUnit tests.
- **The course diary** is one repository for the whole course. After a module test, the learner's answers go in there, with JUnit tests made from the very requests that CodeSage sent.
- Both work with a direct upload once the GitHub App is registered, and with a ZIP file until then.

## Nothing gets lost

- Stop ids and test ids stay. A module's id no longer depends on its place: new ones get names.
- New projects have new ids, so an old score never stands under work that was never done. XP stays.
- An old ticket office stays on the projects page, and can be downloaded.

## How it's checked

- Every solution passes and every starter fails, in the browser engine and in a real Spring Boot with Maven.
- Every project is taken home and its own tests run with Maven.
- Every page is played in a real browser, wide and on a phone, with an accessibility scan.
