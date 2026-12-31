// Module 15: the night of the launch. Three alarms, at seven past nine, at twenty to twelve, and at three.
import { asks, telling } from '../../checks.js'
import { file } from './parts.js'

const programme = ['GET /programme', { body: ['The Foxgloves', 'Moth and Lantern'] }]

export const lessons = {
  'spring-fault-lines': {
    mode: 'incident',
    home: 'festival',
    wholeLog: true, crowd: 10, threads: 5,
    alarm: [['GET /live'], ['GET /programme']],
    story: 'It’s seven minutes past nine. The tickets have been on sale since nine, and at first everything was fine. Now nobody gets through any more. The page with the programme hangs for half a minute, and then shows an error. The processor has nothing to do. And ten big screens in the town show the same number, and haven’t moved for minutes.',
    log: `$ kubectl logs festival-1
2027-03-27T18:02:07.576+01:00  INFO 1 --- [festival] [           main] com.zaxxer.hikari.HikariDataSource       : HikariPool-1 - Start completed.
2027-03-27T18:02:09.805+01:00  WARN 1 --- [festival] [           main] JpaBaseConfiguration$JpaWebConfiguration : spring.jpa.open-in-view is enabled by default. Therefore, database queries may be performed during view rendering. Explicitly configure spring.jpa.open-in-view to disable this warning
2027-03-27T18:02:12.412+01:00  INFO 1 --- [festival] [           main] o.s.boot.tomcat.TomcatWebServer          : Tomcat started on port 8080 (http) with context path '/'
2027-03-27T18:02:12.435+01:00  INFO 1 --- [festival] [           main] com.example.festival.Application         : Started Application in 8.524 seconds (process running for 9.08)

(three hours without a single line)

2027-03-27T21:07:18.036+01:00  WARN 1 --- [festival] [nio-8080-exec-9] org.hibernate.orm.jdbc.error             : HHH000247: ErrorCode: 0, SQLState: null
2027-03-27T21:07:18.037+01:00  WARN 1 --- [festival] [nio-8080-exec-9] org.hibernate.orm.jdbc.error             : HikariPool-1 - Connection is not available, request timed out after 30001ms (total=10, active=10, idle=0, waiting=0)
2027-03-27T21:07:18.046+01:00 ERROR 1 --- [festival] [nio-8080-exec-9] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] in context with path [] threw exception [Request processing failed: org.springframework.transaction.CannotCreateTransactionException: Could not open JPA EntityManager for transaction] with root cause

java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30001ms (total=10, active=10, idle=0, waiting=0)
    at com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:714)
    at com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:184)
    ... 20 more lines of Java, Spring and Tomcat
    at com.example.festival.$Proxy142.findAll(Unknown Source)
    at com.example.festival.Shop.programme(Shop.java:13)
    at java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
    at java.base/java.lang.reflect.Method.invoke(Method.java:580)
    ... 44 more lines of Java, Spring and Tomcat

$ kubectl exec festival-1 -- jcmd 1 Thread.print | grep -c 'at com.example.festival'
0`,
    find: {
      ask: 'All ten connections to the database are lent out. But at the end, somebody asked how many threads are working in your code, and the answer is 0. So who has the connections? The app has told you, before anything went wrong. Click that line.',
      line: 3,
      leads: 4,
      right: 'Yes! Every app with a database says this when it starts, and hardly anybody ever reads it. **open-in-view** means: a request keeps its connection until its whole answer has been sent. Ten screens have an open line, and the answer of an open line never ends.',
      wrong: {
        2: 'That’s the pool, and it’s ready. So far, so good. How do ten connections get lost afterwards?',
        '4-5': 'The server is up. Just before, it said something that sounds harmless.',
        '9-11': 'That’s the consequence. All ten are gone (`active=10`), and somebody has waited 30 seconds in vain. Who has them, and why?',
        13: 'Right, that’s what’s wrong. But it doesn’t say who has the ten connections.',
        '14-17': 'Those lines belong to the pool and to Spring. They only wait.',
        18: 'The programme only wants to read two rows. It’s the victim. Who is sitting on the ten connections?',
        '19-21': 'That’s how every request gets to your code. Nothing special.',
        '23-24': 'That’s an important clue: no thread is doing anything in your code. So it isn’t a slow method. Something keeps the connections although nobody works any more. Which setting does that?',
      },
      otherwise: 'Go right to the top, to when the app was started. One of those lines is a warning.',
    },
    learn: [
      'In the last incident with a pool, a thread stood in line 18 and waited for the bank. This time, there’s no thread at all. `/live` has asked for the number, has sent it, and has finished. Only its line is still open.',
      'By default, Spring keeps the session with the database open until the answer has been sent. That’s **open-in-view**. It’s meant kindly: you can still open lazy lists when the page is already being written.',
      'But a session that has asked something keeps its **connection**. And the answer of a line that stays open is never finished. Ten screens, ten connections, and then nobody gets one any more.',
      'So nearly every bigger app has the line `spring.jpa.open-in-view=false`. Then a connection goes back as soon as the transaction is over.',
      'It has a price. Whoever looked at a lazy list outside of a transaction now gets a `LazyInitializationException`. That’s a good thing: you see where you ask the database without meaning to. Load the list in the query, with `JOIN FETCH`, or do it inside of `@Transactional`.',
      'And a bigger pool? With 20 connections, 20 screens are enough. It would only have taken until ten past nine.',
    ],
    errors: [
      { name: 'SQLTransientConnectionException', says: 'HikariPool-1 - Connection is not available, request timed out after 30001ms (total=10, active=10, idle=0, waiting=0)', means: 'All connections are lent out. Either somebody works slowly while having one, or somebody keeps one without working.', fix: 'Take a thread dump. If threads stand in your code, make that part shorter. If there are none, look for open lines, and switch `spring.jpa.open-in-view` off.' },
      { name: 'LazyInitializationException', says: 'Cannot lazily initialize collection of role \'com.example.Evening.tickets\' with key \'7\' (no session)', means: 'Somebody opens a lazy list after the session is over. That often shows up right after open-in-view was switched off.', fix: 'Load what you need while the transaction is running, best with `JOIN FETCH`, and give a record to the outside instead of the entity.' },
      { name: 'AsyncRequestNotUsableException', says: 'ServletResponse failed to flushBuffer: java.io.IOException: Broken pipe', means: 'You’ve sent something over a line, and nobody is there any more. A laptop was closed, or a train went into a tunnel.', fix: 'Nothing to repair. Catch the `IOException`, and take the line off your list.' },
      { name: 'AsyncRequestTimeoutException', says: 'Resolved [org.springframework.web.context.request.async.AsyncRequestTimeoutException]', means: 'An open line has reached its limit. With `new SseEmitter()`, that’s 30 seconds.', fix: 'The browser calls again by itself. If you want the line to stay open, write `new SseEmitter(0L)`.' },
    ],
    task: 'Repair it in `application.properties`, so that an open line doesn’t keep a connection. It has to work for sixty screens as well, and the pool stays as small as it is.',
    file: 'application.properties',
    starter: `spring.application.name=festival

# Every question to the database borrows one of these, and gives it back
spring.datasource.hikari.maximum-pool-size=10
`,
    solution: `spring.application.name=festival

# Every question to the database borrows one of these, and gives it back
spring.datasource.hikari.maximum-pool-size=10

# Without this, a request keeps its connection until the whole answer is sent. A line that stays open never gets there.
spring.jpa.open-in-view=false
`,
    given: [file('V1__evenings.sql', `CREATE TABLE evening (
  id bigint PRIMARY KEY,
  band varchar(60) NOT NULL,
  seats int NOT NULL
);

INSERT INTO evening (id, band, seats) VALUES (1, 'The Foxgloves', 300), (2, 'Moth and Lantern', 112);
`), file('Evening.java', `@Entity
class Evening {
  @Id
  private Long id;
  private String band;
  private int seats;

  protected Evening() {}

  void sell(int count) {
    seats -= count;
  }

  String band() {
    return band;
  }

  int seats() {
    return seats;
  }
}

interface EveningRepository extends JpaRepository<Evening, Long> {}
`), file('Screens.java', `/** The big screens in the town, and everybody who has the page open. They show how many tickets are left. */
@RestController
class Screens {
  private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();
  private final EveningRepository evenings;

  Screens(EveningRepository evenings) {
    this.evenings = evenings;
  }

  @GetMapping("/live")
  SseEmitter open() {
    SseEmitter line = new SseEmitter(0L);
    line.onCompletion(() -> lines.remove(line));
    send(line, left());
    lines.add(line);
    return line;
  }

  void show() {
    int left = left();
    lines.forEach(line -> send(line, left));
  }

  private int left() {
    return evenings.findAll().stream().mapToInt(Evening::seats).sum();
  }

  private void send(SseEmitter line, int left) {
    try {
      line.send(SseEmitter.event().name("left").data(left));
    } catch (IOException e) {
      lines.remove(line);
    }
  }
}
`), file('Shop.java', `@RestController
class Shop {
  private final EveningRepository evenings;
  private final Screens screens;

  Shop(EveningRepository evenings, Screens screens) {
    this.evenings = evenings;
    this.screens = screens;
  }

  @GetMapping("/programme")
  List<String> programme() {
    return evenings.findAll().stream().map(Evening::band).toList();
  }

  @PostMapping("/evenings/{id}/tickets")
  void buy(@PathVariable Long id, @RequestParam int count) {
    Evening evening = evenings.findById(id).orElseThrow();
    evening.sell(count);
    evenings.save(evening);
    screens.show();
  }
}
`)],
    tests: [
      telling('Ten screens are open. Somebody wants to see the programme.', { name: 'The programme comes, with ten screens open', run: async t => {
        for (let i = 0; i < 10; i++) await t.listen('/live')
        await asks('', programme).run(t)
      } }),
      telling('Sixty screens are open. Then somebody buys two tickets, and the first and the last screen are compared.', { name: 'Sixty screens show each sale', run: async t => {
        const lines = await Promise.all(Array.from({ length: 60 }, () => t.listen('/live')))
        await asks('', ['POST /evenings/2/tickets?count=2', {}], programme).run(t)
        for (const line of [lines[0], lines[59]]) t.assert.equal((await line.heard()).filter(e => e.event === 'left').map(e => String(e.data)), ['412', '410'], 'what the screen has shown')
      } }),
      telling('Nobody has a screen. Three people buy tickets.', asks('Without any screens, all is as before', ['POST /evenings/1/tickets?count=100', {}], ['POST /evenings/2/tickets?count=12', {}], ['POST /evenings/2/tickets?count=1', {}], programme)),
    ],
    rules: [{ test: /open-in-view/, message: 'A bigger pool is only full a bit later. Switch off what keeps the connections: the warning in the log tells you the name of the setting.' }],
    hints: ['The warning says it all: “Explicitly configure spring.jpa.open-in-view”. That’s the name of a setting.', 'It’s on by default. You want it off, so its value is `false`.', 'Add this line: `spring.jpa.open-in-view=false`.'],
    takeaway: 'Read the warnings at the start of your app, all of them, once. They’re few, and each is there because somebody had a bad night.',
    after: {
      first: 'All connections gone, but a thread dump shows nobody at work: then something keeps them without needing them. Look for open lines, for long downloads, and for `open-in-view`.',
      never: 'Put `spring.jpa.open-in-view=false` into every new app, on its first day. Then it costs nothing. And let a lamp turn red when more than eight of ten connections are lent out for a minute: `hikaricp.connections.active` is the number.',
    },
  },

  'spring-fault-rollout': {
    mode: 'incident',
    home: 'festival',
    story: 'It’s twenty to twelve. The rush is over, and the team has brought out the next version: from now on, tickets are sold at the counter as well. The first of the three copies is new, and it runs perfectly. The other two haven’t been touched, for six days. But since 23:36, two out of three customers can’t buy anything.',
    log: `$ kubectl get pods
NAME             READY   STATUS    RESTARTS   AGE
festival-old-2   1/1     Running   0          6d
festival-old-3   1/1     Running   0          6d
festival-new-1   1/1     Running   0          4m

$ kubectl logs festival-old-2 --since 5m
2027-03-27T23:36:31.754+01:00  WARN 1 --- [nio-8080-exec-2] org.hibernate.orm.jdbc.error             : HHH000247: ErrorCode: 23502, SQLState: 23502
2027-03-27T23:36:31.754+01:00  WARN 1 --- [nio-8080-exec-2] org.hibernate.orm.jdbc.error             : NULL not allowed for column "CHANNEL"; SQL statement:
insert into ticket (guest,id) values (?,default) [23502-252]
2027-03-27T23:36:31.779+01:00 ERROR 1 --- [nio-8080-exec-2] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] in context with path [] threw exception [Request processing failed: org.springframework.dao.DataIntegrityViolationException: could not execute statement [NULL not allowed for column "CHANNEL"; SQL statement:
insert into ticket (guest,id) values (?,default) [23502-252]] [insert into ticket (guest,id) values (?,default)]; SQL [insert into ticket (guest,id) values (?,default)]; constraint [CHANNEL]] with root cause

org.h2.jdbc.JdbcSQLIntegrityConstraintViolationException: NULL not allowed for column "CHANNEL"; SQL statement:
insert into ticket (guest,id) values (?,default) [23502-252]
    at org.h2.message.DbException.getJdbcSQLException(DbException.java:520)
    at org.h2.message.DbException.getJdbcSQLException(DbException.java:489)
    ... 72 more lines of Java, Spring and Tomcat
    at com.example.festival.$Proxy143.save(Unknown Source)
    at com.example.festival.OldShop.buy(OldVersion.java:33)
    at java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
    at java.base/java.lang.reflect.Method.invoke(Method.java:580)
    ... 44 more lines of Java, Spring and Tomcat

(318 more of these in four minutes)

$ kubectl logs festival-new-1
2027-03-27T23:36:02.204+01:00  INFO 1 --- [           main] o.f.core.internal.command.DbMigrate      : Current version of schema "PUBLIC": 6
2027-03-27T23:36:02.235+01:00  INFO 1 --- [           main] o.f.core.internal.command.DbMigrate      : Migrating schema "PUBLIC" to version "7 - channel"
2027-03-27T23:36:02.259+01:00  INFO 1 --- [           main] o.f.core.internal.command.DbMigrate      : Successfully applied 1 migration to schema "PUBLIC", now at version v7 (execution time 00:00.018s)
2027-03-27T23:36:06.812+01:00  INFO 1 --- [           main] com.example.festival.Application         : Started Application in 6.337 seconds (process running for 6.9)`,
    find: {
      ask: 'The two old copies fail. Yet nobody has touched them, and they’ve been fine for six days. So something **around** them must have changed. Click the line that says what.',
      line: [29, 30],
      leads: 2,
      right: 'Exactly. The new copy has started, and has run its script `V7` first. Since that moment, `channel` must not be empty. But all three copies share one table, and the old ones have never heard of a `channel`.',
      wrong: {
        '2-5': 'Look at the ages. Two copies are six days old, one is four minutes old. What did the new one do, when it started?',
        '8-10': 'That’s what breaks. The old version leaves `channel` out, as it has always done. But last week, that was fine. Since when isn’t it any more?',
        '11-12': 'That’s the same thing once more, just longer. What has changed at 23:36?',
        '14-15': 'The table refuses the row. Look at the time of the first error, and then at the other log.',
        '16-19': 'Those lines belong to the database and to Spring.',
        20: 'That’s the line that fails. But it’s the same line as last week, letter by letter. So the reason isn’t here.',
        '21-23': 'That’s how every request gets to your code. Nothing special.',
        28: 'Nearly. Here it only looks which scripts have run already. And then?',
        31: 'The new version is up, and it’s fine. But before that, it did something that concerns everybody.',
      },
      otherwise: 'The first error is from 23:36:31. What happened half a minute earlier, in the other log?',
    },
    learn: [
      'When a new version comes out, the copies are replaced one after the other. For a few minutes, old and new ones run **at the same time**. They have one thing in common: the table.',
      'The scripts are run by the first new copy, when it starts. From then on, the old ones work with a table that nobody has told them about.',
      '`V7` was tested, and with the new version it’s perfect. That’s the trap: the test never tried the **old** version with the **new** table. So ask about every script: does last week’s version still work with it?',
      'What an old version can live with: a new table, a new column that may be empty, a new column with a `DEFAULT`. What it can’t: a column that’s renamed or gone, or a new one with `NOT NULL` and nothing else.',
      'Going back wouldn’t have helped here. The old version is what’s broken, and the table stays as it is. So the only way is forward, with one more script. A `DEFAULT` is used whenever an `INSERT` doesn’t mention the column.',
      'And don’t touch `V7`. It has run, and Flyway remembers what it looked like. With a single letter changed, the next copy wouldn’t start at all.',
    ],
    errors: [
      { name: 'DataIntegrityViolationException', says: 'could not execute statement [NULL not allowed for column "CHANNEL"; …', means: 'A row has nothing in a column that needs something. If the code hasn’t changed, the table has.', fix: 'Give the column a `DEFAULT` with a new script. Remove it again when no old copy is running any more.' },
      { name: 'JdbcSQLSyntaxErrorException', says: 'Column "T1_0.PRICE" not found', means: 'A script has renamed or removed a column, and an old copy still asks for it.', fix: 'Bring the column back with a new script. Then do it in small steps: add, write both, fill in, read the new one, and remove the old one at the very end.' },
      { name: 'FlywayValidateException', says: 'Migration checksum mismatch for migration version 7', means: 'Somebody has changed a script that has run already.', fix: 'Put it back to how it was, letter by letter. What you wanted to change goes into the next script.' },
      { name: 'SchemaManagementException', says: 'Schema validation: missing column [channel] in table [ticket]', means: 'The new version has started before its script has run, or the script is missing in the package.', fix: 'Let the scripts run first, either by the app itself or in a step of its own before the new version starts.' },
    ],
    task: 'Write `V8`, so that the old version can sell tickets again. It has only ever sold them on the web, and that’s what the new version should read in those rows. What the new version writes itself stays as it is.',
    alarm: [['POST /tickets?guest=Ada&channel=counter'], ['POST /old/tickets?guest=Bo']],
    file: 'V8__both_versions.sql',
    starter: `-- V7 has run, so nobody may change it any more. This is the script that comes next.
-- Make the table fit for the new version and for the old one:
`,
    solution: `-- V7 has run, so nobody may change it any more. This is the script that comes next.
-- Make the table fit for the new version and for the old one:
ALTER TABLE ticket ALTER COLUMN channel SET DEFAULT 'web';
`,
    given: [file('V1__tickets.sql', `CREATE TABLE ticket (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  guest varchar(60) NOT NULL
);
`), file('V7__channel.sql', `-- Where was a ticket sold? Up to now there was only the web.
ALTER TABLE ticket ADD COLUMN channel varchar(10);
UPDATE ticket SET channel = 'web';
ALTER TABLE ticket ALTER COLUMN channel SET NOT NULL;
`), file('OldVersion.java', `/** Last week's version. Two of the three copies are still running it. */
@Entity
@Table(name = "ticket")
class OldTicket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;

  protected OldTicket() {}

  OldTicket(String guest) {
    this.guest = guest;
  }

  Long id() {
    return id;
  }
}

interface OldTicketRepository extends JpaRepository<OldTicket, Long> {}

@RestController
class OldShop {
  private final OldTicketRepository tickets;

  OldShop(OldTicketRepository tickets) {
    this.tickets = tickets;
  }

  @PostMapping("/old/tickets")
  Long buy(@RequestParam String guest) {
    return tickets.save(new OldTicket(guest)).id();
  }
}
`), file('Shop.java', `/** The new version. */
@Entity
class Ticket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String guest;
  private String channel;

  protected Ticket() {}

  Ticket(String guest, String channel) {
    this.guest = guest;
    this.channel = channel;
  }

  Long id() {
    return id;
  }

  String channel() {
    return channel;
  }
}

interface TicketRepository extends JpaRepository<Ticket, Long> {}

@RestController
class Shop {
  private final TicketRepository tickets;

  Shop(TicketRepository tickets) {
    this.tickets = tickets;
  }

  @PostMapping("/tickets")
  Long buy(@RequestParam String guest, @RequestParam String channel) {
    return tickets.save(new Ticket(guest, channel)).id();
  }

  /** How many were sold where. */
  @GetMapping("/channels")
  Map<String, Long> channels() {
    return tickets.findAll().stream().collect(Collectors.groupingBy(t -> String.valueOf(t.channel()), Collectors.counting()));
  }
}
`)],
    tests: [
      telling('The old version sells two tickets.', asks('The old version can sell again', ['POST /old/tickets?guest=Bo', { body: 1 }], ['POST /old/tickets?guest=Cy', { body: 2 }])),
      telling('The old version has sold a ticket. The new one reads where.', asks('The new version reads “web” for what the old one has sold', ['POST /old/tickets?guest=Bo', {}], ['GET /channels', { body: { web: 1 } }])),
      telling('The new version sells one ticket at the counter, and one on the web.', asks('What the new version writes stays as it is', ['POST /tickets?guest=Ada&channel=counter', {}], ['POST /tickets?guest=Di&channel=web', {}], ['GET /channels', { body: { counter: 1, web: 1 } }])),
      telling('Old and new take turns, as on the night itself.', asks('Both work side by side', ['POST /old/tickets?guest=Bo', {}], ['POST /tickets?guest=Ada&channel=counter', {}], ['POST /old/tickets?guest=Cy', {}], ['GET /channels', { body: { counter: 1, web: 2 } }])),
    ],
    hints: ['The old version doesn’t mention `channel` in its `INSERT`. So the table itself has to know what goes there.', 'A column can get a default afterwards: `ALTER TABLE … ALTER COLUMN … SET DEFAULT …`.', 'The whole line: `ALTER TABLE ticket ALTER COLUMN channel SET DEFAULT \'web\';`.'],
    takeaway: 'Test each script with the version that’s running now, not only with the one that’s coming.',
    after: {
      first: 'If something breaks that nobody has touched, ask what it shares with others: a table, a topic, a server. And compare the time of the first error with everything that happened in the minute before.',
      never: 'Bring out a script and the code that needs it in two steps: first the table that suits both, and the new code a day later. In the build, let last week’s tests run against this week’s table.',
    },
  },

  'spring-fault-clock': {
    mode: 'incident',
    home: 'festival',
    story: 'It’s three in the morning, and only a few people are still up buying tickets. Ada has picked seat 12, and has ten minutes to pay for it. She takes one minute to find her card. “You don’t hold this seat”, says the page. Bo’s is gone, too, and so is Cy’s. On all other nights, this has never happened.',
    log: `2027-03-28T01:59:55.834+01:00  INFO 1 --- [nio-8080-exec-1] com.example.festival.Holds               : Seat 12 is held for Ada until 2027-03-28T02:09:55
2027-03-28T01:59:55.884+01:00  INFO 1 --- [nio-8080-exec-3] com.example.festival.Holds               : Seat 13 is held for Bo until 2027-03-28T02:09:55
2027-03-28T01:59:55.904+01:00  INFO 1 --- [nio-8080-exec-2] com.example.festival.Holds               : Seat 41 is held for Cy until 2027-03-28T02:09:55
2027-03-28T03:00:00.993+02:00  INFO 1 --- [   scheduling-1] com.example.festival.Holds               : 3 seats are free again, as nobody has paid in time
2027-03-28T03:00:02.920+02:00  WARN 1 --- [nio-8080-exec-4] com.example.festival.Seats               : Ada wants to pay for seat 12, but doesn't hold it`,
    find: {
      ask: 'One of these lines names a moment that has never existed. Not on this night, and not in Berlin. Click it.',
      line: [1, 2, 3],
      leads: 39,
      right: 'Yes. On this night, the clocks in Berlin were put forward: after 01:59:59 came 03:00:00. There was no 02:09:55. Five seconds later, the clock on the wall says 03:00:00, and that’s later than 02:09:55. So the ten minutes are over.',
      wrong: {
        4: 'That’s the one that does the damage, but it does what it was told. It’s 03:00:00, and the seats were held until 02:09:55. Is that really more than ten minutes later? Look at what’s behind the time: +01:00, and then +02:00.',
        5: 'Poor Ada. She’s right, and it hasn’t even been ten seconds. Who said until when her seat is held?',
      },
      otherwise: 'Compare the time at the start of each line with the one at its end.',
    },
    learn: [
      'Twice a year, the clock on the wall jumps. In spring, an hour is missing: after 01:59 comes 03:00. In autumn, an hour comes twice: after 02:59 comes 02:00 again.',
      '`LocalDateTime` is what a clock on some wall shows. It doesn’t say **which** wall, and it doesn’t know about any jumps. So 01:59 plus ten minutes is 02:09 for it, every day of the year.',
      '`Instant` is a **moment**. At the same moment, it’s the same one everywhere on earth, and it never jumps. `clock.instant().plus(Duration.ofMinutes(10))` is ten minutes later, on every night.',
      'So: save and compare with `Instant`. Only when a human being is going to read it, turn it into the time on their wall: `endsAt.atZone(clock.getZone())`. Then it says 03:09, and that’s right.',
      'In autumn, the same mistake goes the other way. A seat that’s held from 02:55 until 03:05 is held for an hour and ten minutes. Nobody complains then, so nobody finds out.',
      'There’s one exception. “The concert begins on 12 June at eight, in Berlin” is a time on a wall. Save it as a `LocalDateTime` together with the zone. If the rules for summer time change until then, it still begins at eight.',
    ],
    errors: [
      { name: 'UnsupportedTemporalTypeException', says: 'Unsupported unit: Months', means: 'You’ve asked an `Instant` for something that needs a calendar, such as a month or an hour of the day. A month isn’t always the same length.', fix: 'Go to a place first: `instant.atZone(zone).plusMonths(1).toInstant()`.' },
      { name: 'DateTimeParseException', says: 'Text \'2027-03-28T02:10\' could not be parsed at index 16', means: 'Somebody has sent a time on a wall, and you want a moment. At the end, a `Z` or an offset is missing.', fix: 'Ask for times such as `2027-03-28T00:10:00Z` or `2027-03-28T01:10:00+01:00`. If you know the place, read a `LocalDateTime` and add the zone.' },
      { name: 'ZoneRulesException', says: 'Unknown time-zone ID: Europe/Berln', means: 'There’s no such zone, or it has a typo. It’s always a continent and a city.', fix: 'Read the zone when the app starts, and not only when somebody needs it. Then a typo shows at once.' },
    ],
    task: 'Repair `Holds`: a seat is held for ten minutes, on every night of the year. Keep moments, not times on a wall. But `hold` still gives back what the clock on the wall will show, such as `03:09`.',
    alarm: [['POST /seats/12/hold?guest=Ada'], ['POST /seats/13/hold?guest=Bo'], ['POST /seats/41/hold?guest=Cy'], ['WAIT 10s'], ['POST /seats/12/pay?guest=Ada']],
    file: 'Holds.java',
    starter: `@Entity
class Hold {
  @Id
  private Integer seat;
  private String guest;
  private LocalDateTime endsAt;

  protected Hold() {}

  Hold(Integer seat, String guest, LocalDateTime endsAt) {
    this.seat = seat;
    this.guest = guest;
    this.endsAt = endsAt;
  }

  String guest() {
    return guest;
  }
}

interface HoldRepository extends JpaRepository<Hold, Integer> {
  List<Hold> findByEndsAtBefore(LocalDateTime now);
}

/** Whoever has picked a seat has ten minutes to pay for it. */
@Service
class Holds {
  private static final Logger log = LoggerFactory.getLogger(Holds.class);
  private final HoldRepository holds;
  private final Clock clock;

  Holds(HoldRepository holds, Clock clock) {
    this.holds = holds;
    this.clock = clock;
  }

  /** Gives back until when, as the clock on the wall will show it. */
  String hold(int seat, String guest) {
    LocalDateTime endsAt = LocalDateTime.now(clock).plusMinutes(10);
    holds.save(new Hold(seat, guest, endsAt));
    log.info("Seat {} is held for {} until {}", seat, guest, endsAt.truncatedTo(ChronoUnit.SECONDS));
    return endsAt.toLocalTime().truncatedTo(ChronoUnit.MINUTES).toString();
  }

  Optional<String> holderOf(int seat) {
    return holds.findById(seat).map(Hold::guest);
  }

  @Scheduled(fixedRate = 1000)
  @Transactional
  void giveBack() {
    List<Hold> late = holds.findByEndsAtBefore(LocalDateTime.now(clock));
    if (!late.isEmpty()) {
      holds.deleteAll(late);
      log.info("{} seats are free again, as nobody has paid in time", late.size());
    }
  }
}
`,
    solution: `@Entity
class Hold {
  @Id
  private Integer seat;
  private String guest;
  private Instant endsAt;

  protected Hold() {}

  Hold(Integer seat, String guest, Instant endsAt) {
    this.seat = seat;
    this.guest = guest;
    this.endsAt = endsAt;
  }

  String guest() {
    return guest;
  }
}

interface HoldRepository extends JpaRepository<Hold, Integer> {
  List<Hold> findByEndsAtBefore(Instant now);
}

/** Whoever has picked a seat has ten minutes to pay for it. */
@Service
class Holds {
  private static final Logger log = LoggerFactory.getLogger(Holds.class);
  private final HoldRepository holds;
  private final Clock clock;

  Holds(HoldRepository holds, Clock clock) {
    this.holds = holds;
    this.clock = clock;
  }

  /** Gives back until when, as the clock on the wall will show it. */
  String hold(int seat, String guest) {
    Instant endsAt = clock.instant().plus(Duration.ofMinutes(10));
    holds.save(new Hold(seat, guest, endsAt));
    log.info("Seat {} is held for {} until {}", seat, guest, endsAt.truncatedTo(ChronoUnit.SECONDS));
    return endsAt.atZone(clock.getZone()).toLocalTime().truncatedTo(ChronoUnit.MINUTES).toString();
  }

  Optional<String> holderOf(int seat) {
    return holds.findById(seat).map(Hold::guest);
  }

  @Scheduled(fixedRate = 1000)
  @Transactional
  void giveBack() {
    List<Hold> late = holds.findByEndsAtBefore(clock.instant());
    if (!late.isEmpty()) {
      holds.deleteAll(late);
      log.info("{} seats are free again, as nobody has paid in time", late.size());
    }
  }
}
`,
    given: [file('Seats.java', `@RestController
@RequestMapping("/seats/{seat}")
class Seats {
  private static final Logger log = LoggerFactory.getLogger(Seats.class);
  private final Holds holds;
  private final SaleRepository sales;

  Seats(Holds holds, SaleRepository sales) {
    this.holds = holds;
    this.sales = sales;
  }

  @PostMapping("/hold")
  Map<String, String> hold(@PathVariable int seat, @RequestParam String guest) {
    if (sales.existsById(seat) || holds.holderOf(seat).isPresent()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "This seat is taken");
    }
    return Map.of("until", holds.hold(seat, guest));
  }

  @PostMapping("/pay")
  void pay(@PathVariable int seat, @RequestParam String guest) {
    if (!holds.holderOf(seat).equals(Optional.of(guest))) {
      log.warn("{} wants to pay for seat {}, but doesn't hold it", guest, seat);
      throw new ResponseStatusException(HttpStatus.CONFLICT, "You don't hold this seat");
    }
    sales.save(new Sale(seat, guest));
  }
}

@Entity
class Sale {
  @Id
  private Integer seat;
  private String guest;

  protected Sale() {}

  Sale(Integer seat, String guest) {
    this.seat = seat;
    this.guest = guest;
  }
}

interface SaleRepository extends JpaRepository<Sale, Integer> {}
`), file('Time.java', `@Configuration
@EnableScheduling
class Time {
  /** The festival is in Berlin, so all times on the page are Berlin's. */
  @Bean
  Clock clock() {
    return Clock.system(ZoneId.of("Europe/Berlin"));
  }
}
`)],
    brokenBy: { 'Time.java': `@Configuration
@EnableScheduling
class Time {
  @Bean
  Clock clock() {
    return Clock.offset(Clock.system(ZoneId.of("Europe/Berlin")), Duration.between(Instant.now(), Instant.parse("2027-03-28T00:59:52Z")));
  }
}
` },
    tests: [
      { ...telling('It’s 01:59:55 on 28 March 2027 in Berlin. Ada picks seat 12. Ten seconds later, the clocks have been put forward, and she pays.', asks('In spring, ten minutes are ten minutes', ['POST /seats/12/hold?guest=Ada', { body: { until: '03:09' } }], ['WAIT 10s'], ['POST /seats/12/pay?guest=Ada', {}])), at: '2027-03-28T00:59:55Z', hereOnly: true },
      { ...telling('It’s 02:55 on 31 October 2027 in Berlin, and in five minutes it will be 02:00 again. Ada picks seat 12, and falls asleep. Eleven minutes later, Bo wants it.', asks('In autumn, too', ['POST /seats/12/hold?guest=Ada', { body: { until: '02:05' } }], ['WAIT 540s'], ['POST /seats/12/hold?guest=Bo', { status: 409 }], ['WAIT 120s'], ['POST /seats/12/hold?guest=Bo', { body: { until: '02:16' } }])), at: '2027-10-31T00:55:00Z', hereOnly: true },
      { ...telling('It’s a normal evening. Ada picks seat 12, and doesn’t pay. Ten minutes later, Bo wants it.', asks('On all other days, nothing changes', ['POST /seats/12/hold?guest=Ada', { body: { until: '21:10' } }], ['WAIT 590s'], ['POST /seats/12/hold?guest=Bo', { status: 409 }], ['WAIT 15s'], ['POST /seats/12/hold?guest=Bo', {}], ['POST /seats/12/pay?guest=Ada', { status: 409 }])), at: '2027-06-12T19:00:00Z', hereOnly: true },
      telling('Ada picks seat 12, and Bo wants it as well. She pays, and he tries again.', asks('A seat belongs to one person', ['POST /seats/12/hold?guest=Ada', {}], ['POST /seats/12/hold?guest=Bo', { status: 409 }], ['POST /seats/12/pay?guest=Bo', { status: 409 }], ['POST /seats/12/pay?guest=Ada', {}], ['POST /seats/12/hold?guest=Bo', { status: 409 }], ['POST /seats/13/hold?guest=Bo', {}])),
    ],
    hints: ['`endsAt` becomes an `Instant`: in the field, in the constructor, and in `findByEndsAtBefore`.', 'Now is `clock.instant()`, and ten minutes later is `clock.instant().plus(Duration.ofMinutes(10))`.', 'For the human being: `endsAt.atZone(clock.getZone()).toLocalTime().truncatedTo(ChronoUnit.MINUTES).toString()`.'],
    takeaway: 'Think in moments, and only speak in times on a wall.',
    after: {
      first: 'Something goes wrong at two or three in the morning, on a Sunday at the end of March or October: think of the clocks before you think of your code. And look at the offsets in the log.',
      never: '`Instant` in every entity, and no `LocalDateTime.now()` anywhere. As the clock is a bean, a test can be put into this very night: `Clock.fixed(Instant.parse("2027-03-28T00:59:55Z"), berlin)`. Write that test once, and it guards every year.',
    },
  },
}

export default { lessons }
