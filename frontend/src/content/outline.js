// The table of contents of every course. This is all the map needs, so the
// lessons themselves (in courses/) load only when somebody opens one.
//
// A stop is [id, name, title, xp]. The id never changes: progress is saved under it.
// 'last' marks the big stop that ended a line before there were modules.
//
// A line with `languages` is taught in Java and JavaScript, and each of its modules has a
// project of its own. `soon` lists the parts that aren't written yet: [name, about, project].
export const OUTLINE = [
  {
    id: 'sql', letter: 'S', name: 'SQL', about: 'Ask questions of any database. Start here if you’re new.',
    project: { name: 'Railway reports', repo: 'railway-reports', about: 'A set of reports that answer real questions from the railway’s managers, each in one SQL file.' },
    modules: [
      {
        name: 'Ask for what you want', about: 'Pick columns, filter rows, sort them, and deal with values that are missing.', build: ['The morning sheet', 'Write the first three reports: the fast trains, the worst delays, and who to phone.'],
        stops: [['sql-1', 'Select', 'Read the station list', 20], ['sql-2', 'Where', 'Find the fast trains', 20], ['sql-in', 'And, or, in', 'Two cities, one list', 25], ['sql-3', 'Order and limit', 'The worst delays board', 30], ['sql-4', 'Null and like', 'Passengers we can’t email', 30]],
      },
      {
        name: 'Count and compare', about: 'Turn thousands of rows into the few numbers someone needs.', build: ['The money report', 'Show what each ticket class earns, and which days are busiest.'],
        stops: [['sql-5', 'Count and sum', 'Count the takings', 30], ['sql-6', 'Group by', 'Which trains run late?', 40], ['sql-having', 'Having', 'Only the busy ones', 35], ['sql-case', 'Case', 'On time, late or very late', 40], ['sql-dates', 'Dates', 'Takings day by day', 40]],
      },
      {
        name: 'Connect tables', about: 'Real answers live in more than one table. Join them without losing or doubling rows.', build: ['The full picture', 'Report on every train and every passenger, including the quiet ones.'],
        stops: [['sql-7', 'Join', 'Put names on the board', 40], ['sql-8', 'Left join', 'Trains that never left', 40], ['sql-three', 'Three tables', 'Who sat on which train?', 45], ['sql-subquery', 'Subqueries', 'Longer than average', 45], ['sql-exists', 'Exists', 'Passengers who never travelled', 45]],
      },
      {
        name: 'Change data safely', about: 'Add, change and remove rows, then prove you changed the right ones.', build: ['The audit', 'Finish the set with the report the auditors asked for.'],
        stops: [['sql-9', 'Insert and update', 'Change the timetable', 40], ['sql-delete', 'Delete', 'Clear out old scans', 40], ['sql-coalesce', 'Coalesce', 'No blanks on the board', 40], ['sql-union', 'Union', 'One list from two tables', 45], ['sql-10', 'The audit', 'The missing revenue', 120, 'last']],
      },
    ],
  },
  {
    id: 'postgres', letter: 'P', name: 'Postgres', about: 'Rules, indexes, transactions and JSON in the database most teams choose.',
    project: { name: 'Ticket office database', repo: 'ticket-office-db', about: 'The database behind a ticket office: tables that refuse bad data, functions that sell seats safely, and fast reports.' },
    modules: [
      {
        name: 'Tables that protect themselves', about: 'Design tables so that wrong data can’t get in, whoever writes the app.', build: ['The first tables', 'Create the trips and customers tables, with every rule they need.'],
        stops: [['pg-1', 'Create table', 'A table that protects itself', 30], ['pg-keys', 'Foreign keys', 'No ticket without a passenger', 40], ['pg-types', 'Pick the right type', 'The price that didn’t add up', 40], ['pg-alter', 'Alter table', 'Change a table people use', 45], ['pg-2', 'Returning', 'Save it and see it', 20]],
      },
      {
        name: 'Many people at once', about: 'Keep data right when hundreds of people buy at the same second.', build: ['Sell a seat', 'Write the function that books a seat, and never sells one twice.'],
        stops: [['pg-3', 'Upsert', 'Insert, or update if it’s there', 40], ['pg-8', 'Transactions', 'All of it or none of it', 50], ['pg-lock', 'Row locks', 'Two people, one seat', 50], ['pg-guard', 'Guarded updates', 'Never below zero', 45], ['pg-function', 'Functions', 'One call that does it all', 50]],
      },
      {
        name: 'Harder questions', about: 'Name your steps, rank, compare with the row before, and walk a tree.', build: ['Sales reports', 'Add views that show running totals and the best routes.'],
        stops: [['pg-4', 'With (CTEs)', 'Name your steps', 40], ['pg-5', 'Window functions', 'Rank without grouping', 50], ['pg-running', 'Running totals', 'Money so far', 50], ['pg-lag', 'Lag', 'Better or worse than yesterday?', 50], ['pg-recursive', 'Recursive queries', 'Every stop down the line', 55]],
      },
      {
        name: 'JSON, lists and search', about: 'When the shape isn’t fixed, Postgres can still find things fast.', build: ['Extras and search', 'Let customers add extras, and search trips by word.'],
        stops: [['pg-6', 'JSONB', 'Look inside the event log', 40], ['pg-json-build', 'Build JSON', 'One row per screen', 45], ['pg-arrays', 'Arrays', 'Trains with wifi', 45], ['pg-search', 'Text search', 'Search like a person', 50], ['pg-generated', 'Generated columns', 'Work it out once', 45]],
      },
      {
        name: 'Fast and looked after', about: 'Find out why a query is slow, fix it, and keep a history of what changed.', build: ['Ready to open', 'Add the indexes and the change log, and finish the database.'],
        stops: [['pg-7', 'Indexes', 'The slow gate', 50], ['pg-explain', 'Explain', 'Ask Postgres for its plan', 50], ['pg-partial', 'Partial and unique indexes', 'One open booking each', 50], ['pg-views', 'Views', 'A query with a name', 45], ['pg-trigger', 'Triggers', 'Who changed that?', 55], ['pg-9', 'The storm', 'The worst arrivals', 140, 'last']],
      },
    ],
  },
  {
    id: 'mongo', letter: 'M', name: 'MongoDB', about: 'Store data as documents and process it in pipelines.',
    project: { name: 'Passenger app data', repo: 'passenger-app-data', about: 'The data layer of a passenger app: profiles, trips and points, as functions any Node.js server can use.' },
    modules: [
      {
        name: 'Find documents', about: 'Ask for documents by example, then narrow, sort and count them.', build: ['Look things up', 'Write the first functions: find a passenger, and list the late trips.'],
        stops: [['mongo-1', 'Find', 'Open the first document', 20], ['mongo-2', 'Compare', 'Later than ten minutes', 30], ['mongo-3', 'Shape and sort', 'The leaderboard', 30], ['mongo-in', 'In, or, not', 'Any of these', 30], ['mongo-count', 'Count and distinct', 'How many, and which?', 30]],
      },
      {
        name: 'Look inside', about: 'Documents hold other documents and lists. Search those too.', build: ['Search the app', 'Find passengers by what’s inside their profile.'],
        stops: [['mongo-4', 'Nested fields', 'Look inside the document', 30], ['mongo-lists', 'Lists', 'Anyone with a railcard', 35], ['mongo-elem', 'Match one item', 'The same ticket, both rules', 40], ['mongo-exists', 'Missing fields', 'Never filled it in', 35], ['mongo-regex', 'Search text', 'Starts with “cal”', 35]],
      },
      {
        name: 'Change documents', about: 'Update exactly what you mean to, in one safe step.', build: ['Keep it up to date', 'Sign people up, add points, and save their favourite stations.'],
        stops: [['mongo-5', 'Insert', 'A new passenger signs up', 30], ['mongo-6', 'Update', 'Points, please', 40], ['mongo-push', 'Push and pull', 'Favourite stations', 40], ['mongo-upsert', 'Upsert', 'Count the visits', 40], ['mongo-delete', 'Delete', 'Forget me', 35]],
      },
      {
        name: 'Pipelines', about: 'Send documents through steps that filter, group and reshape them.', build: ['The numbers', 'Work out sales per class and each passenger’s totals.'],
        stops: [['mongo-7', 'Group', 'Build a pipeline', 40], ['mongo-8', 'Unwind', 'Unpack the sales', 50], ['mongo-compute', 'Work out new fields', 'Minutes into words', 45], ['mongo-bucket', 'Buckets', 'Short, medium, long', 45], ['mongo-facet', 'Several answers at once', 'One trip to the database', 50]],
      },
      {
        name: 'Design your documents', about: 'Decide what belongs together, and join the rest.', build: ['The trip page', 'Load everything a screen needs in one call.'],
        stops: [['mongo-9', 'Lookup', 'Fetch from next door', 50], ['mongo-embed', 'Embed or refer', 'One document or two?', 45], ['mongo-lookup-pipe', 'Lookup with rules', 'Only the late ones', 55], ['mongo-copy', 'Copy on purpose', 'The name on the ticket', 45], ['mongo-transform', 'Reshape lists', 'Tidy the basket', 50]],
      },
      {
        name: 'Safe and fast', about: 'Make the database refuse bad documents, and find good ones quickly.', build: ['Ready to launch', 'Add rules and indexes, and finish the data layer.'],
        stops: [['mongo-rules', 'Validation', 'Documents with rules', 50], ['mongo-unique', 'Unique indexes', 'One account per email', 45], ['mongo-index', 'Indexes', 'Stop reading everything', 50], ['mongo-guard', 'Guarded updates', 'Spend points once', 50], ['mongo-10', 'Launch day', 'The app’s first screen', 140, 'last']],
      },
    ],
  },
  {
    id: 'node', letter: 'N', name: 'Node.js', about: 'Write the server itself: async code, routes, databases, logins and tests.',
    project: { name: 'Ticket office', repo: 'ticket-office-node', about: 'A complete booking API in Express and Postgres, with logins, tests and logs.' },
    modules: [
      {
        name: 'JavaScript for servers', about: 'The part of the language that servers are made of.', build: ['Work out a fare', 'Write the module that prices every ticket.'],
        stops: [['node-values', 'Values and functions', 'What does it cost?', 20], ['node-objects', 'Objects', 'Take a ticket apart', 25], ['node-1', 'Modules', 'Export your first function', 20], ['node-2', 'Shape data', 'Clean up the response', 30], ['node-reduce', 'Totals and groups', 'Takings per class', 35]],
      },
      {
        name: 'Async code', about: 'Servers spend their day waiting. Learn to wait without standing still.', build: ['Load the trips', 'Fetch the timetable from a shaky service, and never hang.'],
        stops: [['node-3', 'Async and await', 'Wait for the database', 40], ['node-4', 'Run in parallel', 'Three calls at once', 40], ['node-catch', 'When it fails', 'The weather is down', 40], ['node-retry', 'Try again', 'Third time lucky', 45], ['node-timeout', 'Give up in time', 'Don’t wait forever', 45], ['node-5', 'Events', 'Ring the bell', 40]],
      },
      {
        name: 'Express APIs', about: 'Answer requests with the right data and the right status.', build: ['The trips API', 'Open the ticket office: list, find, add and cancel trips.'],
        stops: [['node-6', 'First route', 'Answer a request', 40], ['node-7', 'Params and 404', 'One train, please', 40], ['node-query', 'Filters', 'Trips to Calder', 35], ['node-change', 'Change and delete', 'Move it, cancel it', 40], ['node-router', 'Routers', 'One file per subject', 40]],
      },
      {
        name: 'Validation and errors', about: 'Never trust a request, and never crash because of one.', build: ['Refuse bad requests', 'Check every request, and give all errors the same shape.'],
        stops: [['node-8', 'Post and validate', 'Sell a ticket', 50], ['node-all-errors', 'List every problem', 'Say it once', 45], ['node-error-class', 'Your own errors', 'Errors with a status', 45], ['node-badjson', 'Broken JSON', 'Half a message', 40], ['node-10', 'Go live', 'Open the ticket office', 150, 'last']],
      },
      {
        name: 'Postgres from Node.js', about: 'Keep data after a restart, and keep attackers out of your queries.', build: ['Save it for good', 'Move the trips and bookings into Postgres.'],
        stops: [['node-pg-query', 'Query safely', 'The search box that dropped a table', 45], ['node-pg-repo', 'A place for SQL', 'Keep queries together', 45], ['node-pg-insert', 'Insert and return', 'Save a booking', 45], ['node-pg-tx', 'Transactions', 'Seat and ticket together', 55], ['node-pg-conflict', 'Read database errors', 'That email is taken', 50]],
      },
      {
        name: 'Logins and security', about: 'Know who is asking, and what they may do.', build: ['Accounts', 'Let customers sign up and log in, and see only their own bookings.'],
        stops: [['node-hash', 'Hash passwords', 'Never store a password', 50], ['node-tokens', 'Session tokens', 'A pass nobody can guess', 50], ['node-9', 'Middleware', 'Check the pass', 50], ['node-own', 'Only your own', 'Someone else’s ticket', 50], ['node-roles', 'Roles', 'Staff only', 45]],
      },
      {
        name: 'Tests and structure', about: 'Change code without fear, because something checks it.', build: ['Test the office', 'Write tests that catch the bugs we planted.'],
        stops: [['node-test-first', 'A first test', 'Prove it works', 45], ['node-test-edges', 'Test the edges', 'Catch the planted bugs', 50], ['node-test-api', 'Test an API', 'Ask your own server', 50], ['node-test-fake', 'Stand-ins', 'No real emails, please', 50], ['node-layers', 'Layers', 'Thin routes', 50]],
      },
      {
        name: 'Ready for production', about: 'What a server needs before strangers use it.', build: ['Ready to open', 'Add settings, logs, limits and a health check. Then publish it.'],
        stops: [['node-config', 'Settings', 'Fail before you start', 45], ['node-logs', 'Useful logs', 'What happened at 3 am?', 45], ['node-limit', 'Rate limits', 'Too many guesses', 55], ['node-cache', 'Caching', 'Ask once, answer often', 55], ['node-health', 'Health checks', 'Are you all right?', 45]],
      },
    ],
  },
  {
    id: 'spring', letter: 'B', name: 'Spring Boot', about: 'Build servers in Java the way big companies do: from your first class to a secure, tested API.', own: true,
    diary: { name: 'My Spring Boot diary', repo: 'spring-boot-diary', about: 'What I learned about Java and Spring Boot, module by module, with the code I wrote in the tests at the end of each.' },
    former: { name: 'Ticket office', repo: 'ticket-office-spring', about: 'A booking API in Java and Spring Boot, with a database, logins and tests.' },
    modules: [
      {
        name: 'Java for servers', about: 'The part of Java that servers are made of. No experience needed.', build: ['Your own search engine', 'Index a library, rank the pages, and find the right one in a blink.'], buildId: 'spring-search',
        project: { name: 'Lantern', repo: 'lantern-search', about: 'A search engine in plain Java: it indexes a library of texts, ranks what it finds, shows where the words are, and finishes them while you type.' },
        stops: [['spring-values', 'Values and methods', 'What does it cost?', 20], ['spring-if', 'Decisions', 'Children ride for less', 25], ['spring-records', 'Records', 'One ticket, all its facts', 25], ['spring-loops', 'Lists and loops', 'Add up the basket', 30], ['spring-text', 'Text', 'Tidy up a typed name', 30], ['spring-maps', 'Maps', 'How many of each?', 30], ['spring-streams', 'Streams', 'Say what you want', 35], ['spring-fault-null', 'Read an error', 'The counter that said 500', 40, 'incident']],
      },
      {
        name: 'Your first API', about: 'Answer requests with the right data and the right status.', build: ['Battleships', 'A game server that keeps the ships secret, and a robot that shoots back.'], buildId: 'spring-ships',
        project: { name: 'Battleships', repo: 'battleships-server', about: 'A game server for Battleships, with a sea chart in the browser and a robot that shoots back.' },
        stops: [['spring-1', 'First controller', 'Is the line open?', 20], ['spring-2', 'Records to JSON', 'Send a train as JSON', 30], ['spring-3', 'Paths and queries', 'What does a ticket cost?', 30], ['spring-filter', 'Filters', 'Trips to Calder', 35], ['spring-post', 'Create with POST', 'A new trip', 40], ['spring-change', 'Change and delete', 'Move it, cancel it', 40], ['spring-fault-400', 'Whose mistake is it?', 'Four warnings, one culprit', 45, 'incident']],
      },
      {
        id: 'spring-objects', name: 'Objects that work together', about: 'Classes that remember, types that can only be a few things, and methods that call themselves.', build: ['Your own programming language', 'Words, a tree, a compiler, and a machine that draws what you write.'], buildId: 'spring-newt',
        project: { name: 'Newt', repo: 'newt-language', about: 'A small programming language in plain Java: a lexer, a parser, a compiler and a stack machine, with a pen to draw pictures.' },
        stops: [['spring-object', 'Objects that remember', 'Who’s on the ferry?', 35], ['spring-enum', 'Enums', 'Red, green, yellow', 35], ['spring-generic', 'Generics', 'One pile for everything', 40], ['spring-throw', 'Throw and catch', 'There is no 25 o’clock', 40], ['spring-read', 'Reading letter by letter', 'Find the numbers', 45], ['spring-sealed', 'Sealed types', 'Late, cancelled or moved', 45], ['spring-recursion', 'Recursion', 'A method that calls itself', 50], ['spring-fault-overflow', 'Round and round', 'The page that never ends', 55, 'incident']],
      },
      {
        id: 'spring-m3', was: 3, name: 'Services and beans', about: 'Split your code into parts, let Spring connect them, and find out how it does that.', build: ['Your own small Spring', 'Find the parts, make them, connect them, and stand in front of them.'], buildId: 'spring-sprout',
        project: { name: 'Sprout', repo: 'sprout-container', about: 'A small dependency injection container in plain Java: labels, recipes, circles, start and stop, and proxies. It’s how Spring works inside.' },
        stops: [['spring-4', 'Services', 'Let Spring connect the parts', 40], ['spring-5', 'Optional and 404', 'No such train', 40], ['spring-interfaces', 'Interfaces', 'Two ways to pay', 45], ['spring-beans', 'Your own beans', 'What time is it?', 45], ['spring-settings', 'Settings', 'Change the price without changing code', 45], ['spring-lifecycle', 'Born and gone', 'The first call and the last', 50], ['spring-scope', 'One for all, or one each', 'Who moved my tour?', 50], ['spring-labels', 'How does Spring know?', 'Labels that a program can read', 55], ['spring-aspect', 'Around every call', 'Try again, forty times at once', 55], ['spring-fault-start', 'It won’t even start', 'Two of a kind at the till', 55, 'incident']],
      },
      {
        id: 'spring-m4', was: 4, name: 'Validation and errors', about: 'Refuse bad requests politely, give every error the same shape, and be surprised by nothing.', build: ['Your own code judge', 'Run the programs of strangers, find what’s wrong with them, and never crash.'], buildId: 'spring-judge',
        project: { name: 'Verdict', repo: 'verdict-judge', about: 'A judge for programming puzzles in Java and Spring Boot: it runs programs against open and secret tests, stops those that never end, and ranks the solutions by how few steps they need.' },
        stops: [['spring-6', 'Post and validate', 'Sell a ticket', 50], ['spring-nested', 'Check what’s inside', 'A group booking', 45], ['spring-own-rule', 'A rule of your own', 'The ticket with a typo', 50], ['spring-exceptions', 'Your own exceptions', 'Say what went wrong', 45], ['spring-8', 'Handle errors', 'One place for every error', 50], ['spring-problems', 'List every problem', 'Say it once', 50], ['spring-problem-detail', 'One shape for all errors', 'What went wrong? 90 lines later', 50], ['spring-doorman', 'At the door', 'Every request gets a number', 55], ['spring-fault-cause', 'Read it from the bottom', 'Import failed, forty times', 55, 'incident']],
      },
      {
        id: 'spring-memory', name: 'Under the hood', about: 'What happens below your code: how a map finds things, what Java throws away, and many threads at once.', build: ['Your own Redis', 'Keep millions of things in the memory, forget them on time, and survive a power cut.'],
        project: { name: 'Ember', repo: 'ember-redis', about: 'A small Redis in Java and Spring Boot: a hash map of its own, keys that expire, lists, eviction, the real protocol, and a log that brings everything back after a crash.' },
        stops: [['spring-references', 'Names and objects', 'The seat in two plans', 45], ['spring-equals', 'equals and hashCode', 'In the map, but not found', 50], ['spring-drawers', 'Inside a hash map', 'Sixteen drawers', 55], ['spring-forget', 'What stays, what goes', 'Fine for eleven days', 50], ['spring-threads', 'Several things at once', 'Four slow thermometers', 55], ['spring-race', 'Who eats the votes?', 'The ugliest coat', 55], ['spring-bytes', 'Letters and bytes', 'A cable between two servers', 55], ['spring-fault-memory', 'Out of memory', 'Down every Thursday', 60, 'incident']],
      },
      {
        id: 'spring-m5', was: 5, name: 'Data that lasts', about: 'Save to a real database, ask it good questions, and change its tables without losing a row.', build: ['Your own Git', 'Commits, branches, merges and conflicts, byte for byte as the real one makes them.'], buildId: 'spring-twig',
        project: { name: 'Twig', repo: 'twig-git', about: 'A small Git in Java and Spring Boot: commits with the same hashes as the real one, branches, line by line comparisons, three-way merges, and a server that git clone can talk to.' },
        stops: [['spring-entities', 'Entities', 'Remember it after a restart', 45], ['spring-7', 'Repositories', 'A query with no SQL', 50], ['spring-relations', 'Relationships', 'Whose ticket is it?', 50], ['spring-children', 'Lists that belong to it', 'A stop in the middle of a lake', 55], ['spring-pages', 'Pages', 'Not all of them at once', 50], ['spring-queries', 'Queries of your own', 'One number for each city', 55], ['spring-nplus', 'Too many questions', 'Forty-one for one list', 55], ['spring-dto', 'Hide the inside', 'Too much information', 45], ['spring-migrations', 'When tables change', 'Nine thousand phone numbers', 55], ['spring-fault-data', 'The release that wouldn’t start', 'Friday, a quarter past four', 60, 'incident']],
      },
      {
        id: 'spring-m6', was: 6, name: 'Rules and transactions', about: 'Keep data right when things fail, and when two people click at once.', build: ['Your own stock exchange', 'An order book, the best price first, and books in which not a single cent gets lost.'], buildId: 'spring-tulip',
        project: { name: 'Tulip', repo: 'tulip-exchange', about: 'A small stock exchange in Java and Spring Boot: double-entry books, an order book with price and time priority, partial fills, orders at any price, idempotent requests, and row locks that hold when everybody clicks at once.' },
        stops: [['spring-9', 'Transactions', 'The vanishing points', 50],
          ['spring-dirty', 'Changes that save themselves', 'Where did save go?', 45],
          ['spring-rollback', 'What gets undone', 'Fully booked, and half empty', 55],
          ['spring-propagation', 'A transaction of its own', 'The 41 other codes', 55],
          ['spring-states', 'Allowed steps', 'You can’t board twice', 50],
          ['spring-version', 'Two people, one seat', 'The last window seat', 55],
          ['spring-turns', 'Wait your turn', 'The pancake boat', 55],
          ['spring-once', 'Once is enough', 'A tunnel at the wrong moment', 55],
          ['spring-ledger', 'Money that adds up', 'Where are the 41.20?', 55],
          ['spring-fault-pool', 'Nobody gets through', 'Monday, five past eight', 60, 'incident']],
      },
      {
        id: 'spring-m7', was: 7, name: 'Logins and security', about: 'Know who is asking, and what they may do.', build: ['Your own sign-in server', 'Keys that nobody can forge, passes that notice a thief, and the six digits from your phone.'], buildId: 'spring-porter',
        project: { name: 'Porter', repo: 'porter-sign-in', about: 'A sign-in server in Java and Spring Boot, with everything written by hand: signed tokens, refresh tokens that work once and notice a thief, accounts that shut after five wrong tries, and two-step login with a QR code.' },
        stops: [['spring-hash', 'Hash passwords', 'Never store a password', 50], ['spring-lock', 'Lock the doors', 'Who may come in?', 55], ['spring-users', 'Your own users', 'Log in from the database', 55], ['spring-roles', 'Roles', 'Staff only', 50], ['spring-own', 'Only your own', 'Someone else’s ticket', 50],
          ['spring-guard', 'Rules on methods', 'The page for the printer', 55],
          ['spring-cookie', 'Logins in a browser', 'Win a weekend by the sea', 60],
          ['spring-cors', 'Other websites', 'The beautiful, empty shop', 50],
          ['spring-signed', 'Links nobody can change', 'Ticket 41, 42, 43', 55],
          ['spring-token', 'Tokens', 'The password in three log files', 60],
          ['spring-fault-401', 'The 401 that’s a lie', 'Every night at about eleven', 60, 'incident']],
      },
      {
        id: 'spring-m8', was: 8, name: 'Tests you can trust', about: 'Change code without fear, because something tells you at once what broke.', build: ['Your own rate limiter', 'First the test, then the code: three gates in front of an app, and 37 mistakes that your tests have to find.'], buildId: 'spring-sluice',
        project: { name: 'Sluice', repo: 'sluice-rate-limiter', about: 'A rate limiter in Java and Spring Boot, written tests first: a fixed window, a sliding window and a token bucket, polite 429 answers with the right headers, and an alarm that rings once. Tested with JUnit, Mockito and MockMvc.' },
        stops: [['spring-test-first', 'A first test', 'Prove it works', 45], ['spring-test-edges', 'Test the edges', 'Catch the planted bugs', 50],
          ['spring-test-many', 'One test, many cases', 'The same four lines, 95 times', 50],
          ['spring-test-fake', 'Stand-ins', 'A clock you control', 50],
          ['spring-mock', 'Mocks', 'Make a bank say no', 55],
          ['spring-test-web', 'Test an endpoint', '200 green tests, and a 404', 60],
          ['spring-test-data', 'Test your queries', '82 names for 80 seats', 55],
          ['spring-fault-flaky', 'Red on the 31st', 'Green again on Sunday', 60, 'incident']],
      },
      {
        id: 'spring-production', name: 'Running in production', about: 'What an app needs once people depend on it: eyes, ears, and somebody who’s woken up at the right time.', build: ['Your own monitoring server', 'It visits other apps, remembers their numbers, answers questions about them, and wakes you up once, not forty times.'], buildId: 'spring-beacon',
        project: { name: 'Beacon', repo: 'beacon-monitoring', about: 'A monitoring server in Java and Spring Boot, after the model of Prometheus: it reads the numbers of real Spring Boot apps, keeps them in rings, survives restarts of what it watches, works out rates and percentiles, answers a small query language, and rings an alarm once.' },
        stops: [['spring-logs', 'Useful logs', 'What happened at 3 am?', 45],
          ['spring-request-id', 'A number for each request', 'Forty lines at 18:04', 50],
          ['spring-typed', 'Settings with a type', 'Full, says the empty harbour', 50],
          ['spring-profiles', 'One app, three places', 'STORM! asdf test', 50],
          ['spring-health', 'How are you?', 'All lamps are green', 55],
          ['spring-metrics', 'Count and time', 'Is it slow today?', 55],
          ['spring-container', 'Into a container', 'The box that weighed 950 MB', 60],
          ['spring-fault-restart', 'Restarted all night', 'An hour off, as announced', 65, 'incident']],
      },
      {
        id: 'spring-background', name: 'Fast and in the background', about: 'Remember answers, ask several at once, and do the slow work while nobody waits for it.', build: ['Your own job queue', 'A luggage belt for work: porters fall over, the power goes out, and still nothing gets lost.'], buildId: 'spring-carousel',
        project: { name: 'Carousel', repo: 'carousel-jobs', about: 'A job queue in Java and Spring Boot with nothing but a database: porters take jobs with one atomic update, a dead one loses its job after a while, failures wait longer each time, jobs wait for other jobs, and a cron of its own puts new ones on the belt.' },
        stops: [['spring-cache', 'Caching', 'Ask once, answer often', 50],
          ['spring-cache-old', 'Answers grow old', 'Gate 3, says the board', 55],
          ['spring-parallel', 'Several at once', 'Three questions in a row', 50],
          ['spring-async', 'Don’t let them wait', 'Your suitcase is in Reykjavik', 55],
          ['spring-pool', 'A queue with an end', 'Four thousand labels', 55],
          ['spring-happened', 'Something has happened', 'We’ve rebooked you', 60],
          ['spring-timetable', 'A timetable for your code', 'Every morning at six', 50],
          ['spring-copies', 'Three copies, three alarm clocks', 'Good morning, good morning, good morning', 60],
          ['spring-retry', 'Once more, please', 'The customs office is busy', 55],
          ['spring-long-work', 'Come back later', 'The report that took four minutes', 60],
          ['spring-fault-night', 'Quiet since two', 'Since 02:00, nothing moves', 65, 'incident']],
      },
      {
        id: 'spring-services', name: 'Many small services', about: 'Programs that ask each other, and what to do when one of them is slow, new, or gone.', build: ['Your own API gateway', 'An old telephone exchange for a whole company: you connect every call, and nobody notices what breaks behind the board.'], buildId: 'spring-switchboard',
        project: { name: 'Switchboard', repo: 'switchboard-gateway', about: 'An API gateway in Java and Spring Boot, after the model of Spring Cloud Gateway and Envoy: services announce themselves, calls go to the least busy copy, sick lines are cut and tried again, callers and services have limits, and a canary brings a new version to a few people first.' },
        stops: [['spring-ask', 'Ask another service', 'What does Calder to Rye cost?', 50],
          ['spring-exchange', 'A neighbour as an interface', 'The telephone in three lines', 50],
          ['spring-patience', 'Don’t wait for ever', 'Sunny, after one minute', 50],
          ['spring-breaker', 'A fuse', 'Fire in the dining car', 60],
          ['spring-bulkhead', 'Walls inside the ship', 'Two pans left', 55],
          ['spring-discovery', 'Who’s there?', 'A phone book that writes itself', 55],
          ['spring-balance', 'Share the calls', 'One sweats, two play cards', 55],
          ['spring-twice', 'Asked twice, done once', 'Two beds for Ida', 60],
          ['spring-versions', 'Old and new side by side', 'Three thousand phones', 60],
          ['spring-relay', 'One number through all', 'Nine thousand lines', 55],
          ['spring-fault-storm', 'A storm of second tries', 'Back for one second', 65, 'incident']],
      },
      {
        id: 'spring-events', name: 'Events between services', about: 'Say what has happened, and let others hear it when they’re ready. With Kafka, and without losing anything.', build: ['Your own Kafka', 'A jukebox in a diner: each topic is a record, nothing on it is ever lost, and Kafka’s real programs can play on it at home.'], buildId: 'spring-jukebox',
        project: { name: 'Jukebox', repo: 'jukebox-log', about: 'A small Kafka in Java: a log in segments with checksums and a sparse index, partitions by murmur2, consumer groups with generations, long polling, retention, compaction and idempotent producers. It speaks Kafka’s own protocol, so the real clients work with it.' },
        stops: [['spring-letter', 'Say that it has happened', 'Adam and Eve on a raft', 50],
          ['spring-listen', 'Ears for the kitchen', 'It’s quiet behind the hatch', 50],
          ['spring-order', 'What belongs together', 'Printed: 0.00', 55],
          ['spring-again', 'The same event twice', 'Twelve points too many', 55],
          ['spring-acks', 'Tick it off when it’s done', 'Two bags in the van', 60],
          ['spring-outbox', 'Database and event, both or none', 'The pie ran out at eight', 65],
          ['spring-dead', 'What nobody can deal with', 'A Dinosaur Steak', 60],
          ['spring-retry-topic', 'Later, and out of the way', 'Ann’s receipt', 55],
          ['spring-shape', 'Events change, too', 'A second house in Paris', 55],
          ['spring-replay', 'Read it all once more', 'The best-loved plates of the year', 60],
          ['spring-pill', 'A quiet kitchen', 'The last slip came at 19:02', 65, 'incident']],
      },
      {
        id: 'spring-launch', name: 'The big launch', about: 'The tickets go on sale at nine. Keep everybody up to date, let them in one after the other, change the running app, and get through the night.', build: ['Your own ride app', 'It’s midnight in a small town, and everybody wants to go home by pumpkin. Find the nearest coach, let the guest watch it come, and get the money exactly once.'], buildId: 'spring-pumpkin',
        project: { name: 'Pumpkin', repo: 'pumpkin-rides', about: 'A ride app like Uber, in Java: a grid that finds the nearest driver, offers with a deadline, a state machine for each trip, live positions over server-sent events that survive a restart, surge prices with an HMAC seal, and payments that go through exactly once.' },
        stops: [['spring-live', 'An open line', '412 tickets left', 60],
          ['spring-room', 'A waiting room', 'Forty thousand at nine o’clock', 60],
          ['spring-flag', 'Switch it on for a few', 'The new checkout', 55],
          ['spring-expand', 'Change a table while it’s in use', 'Euros and cents', 65],
          ['spring-goodbye', 'Leave politely', 'Thirty seconds', 60],
          ['spring-fault-lines', 'Ten screens', '21:07. Nobody gets through', 70, 'incident'],
          ['spring-fault-rollout', 'Old and new', '23:40. The new version is fine', 70, 'incident'],
          ['spring-fault-clock', 'An hour that never was', '03:00. All seats are free again', 70, 'incident'],
          ['spring-10', 'The festival', 'Open the booking office', 150, 'last']],
      },
    ],
  },
  {
    id: 'design', letter: 'D', name: 'System design', about: 'Decide which classes and which services a program needs, and defend it. In Java or JavaScript.', languages: true, own: true,
    parts: [{ id: 'design-1', name: 'Code design', about: 'How to split a program into classes, so that the next wish isn’t a disaster.', size: 4 }, { id: 'design-2', name: 'Big systems', about: 'From one server to millions of people, and what breaks on the way.', size: 5 }, { id: 'design-3', name: 'Microservices', about: 'Several small programs that need each other, and what to do when one of them is away.', size: 3 }],
    modules: [
      {
        name: 'Classes with one job', about: 'Find the classes in a story, and give each of them one job.', build: ['The car park', 'One class each for the tickets, the prices and the places.'],
        project: { name: 'Station car park', repo: 'station-car-park', about: 'A car park with a page for the barrier: drivers take a ticket, and pay for the hours they stayed.' },
        stops: [['design-words', 'From words to classes', 'The left luggage office', 35], ['design-private', 'Keep it private', 'The card that went below zero', 40], ['design-parts', 'Has a, or is a', 'A train is not an engine', 40], ['design-one-job', 'One reason to change', 'The machine that did it all', 45], ['design-values', 'Values that never change', 'Ten cents too many', 45]],
      },
      {
        name: 'Change without breaking', about: 'Add new rules without touching the code that works.', build: ['Split the bill', 'Friends on a trip, three ways to divide a bill, and who pays whom.'],
        project: { name: 'Split the bill', repo: 'split-the-bill', about: 'Friends on a trip write down who paid for what, split it in different ways, and settle up with as few payments as possible.' },
        stops: [['design-strategy', 'Swap the rule, not the code', 'Another discount, another if', 45], ['design-interfaces', 'Small, honest interfaces', 'The ticket you can’t refund', 45], ['design-injection', 'Ask for what you need', 'The sign that broke at midnight', 45], ['design-factory', 'One place that chooses', 'What would you like to eat?', 50], ['design-cents', 'Money that adds up', 'The cent nobody wanted', 50]],
      },
      {
        name: 'Patterns', about: 'Six ways out of a mess that others have found before you.', build: ['Delay alerts', 'E-mails and text messages about late trains, but never at night.'],
        project: { name: 'Delay alerts', repo: 'delay-alerts', about: 'Passengers sign up for their train, and hear about delays by e-mail or text message, except during their quiet hours.' },
        stops: [['design-observer', 'Tell everyone who asked', 'Train 12 is late', 45], ['design-decorator', 'Wrap it', 'Try that again', 50], ['design-adapter', 'A plug that fits', 'Their code, your words', 45], ['design-state', 'What may happen next', 'The life of a ticket', 50], ['design-undo', 'Do it, and undo it', 'Who deleted platform 4?', 55], ['design-simple', 'When to leave it out', 'Eleven classes for one sum', 45]],
      },
      {
        name: 'Many people at once', about: 'What goes right in every test, and wrong on the first busy evening.', build: ['Cinema seats', 'A hundred people want the same seats, and nobody gets one twice.'],
        project: { name: 'Cinema seats', repo: 'cinema-seats', about: 'Pick seats, hold them for ten minutes, and pay, while everybody else does the same.' },
        stops: [['design-race', 'Two buyers, one seat', 'Both of them got A1', 50], ['design-locks', 'Locks, always in order', 'Nobody can move', 55], ['design-hold', 'Hold it for ten minutes', 'Still thinking about it', 50], ['design-lru', 'Keep what’s used', 'The drawer with three maps', 50], ['design-limiter', 'Not so fast', 'A hundred clicks a second', 55]],
      },
      {
        name: 'APIs and data', about: 'Plan the requests and the tables before the code.', build: ['Short links', 'An API that makes long links short, and never gives out the same one twice.'],
        project: { name: 'Short links', repo: 'short-links', about: 'Long links become short ones. With names of your own, a count of the visits, and a list page by page.' },
        stops: [['design-api', 'Plan the requests', 'The lost property office', 45], ['design-names', 'Short names for long numbers', 'Seven letters for everything', 45], ['design-tables', 'Tables that refuse nonsense', 'A ticket for nobody', 50], ['design-cursor', 'The next page', 'The row that came twice', 50], ['design-stateless', 'Two servers, one truth', 'The basket that was empty', 50]],
      },
      {
        name: 'How big is it?', about: 'Work out how much traffic is coming, and what jams first.', build: ['Short links for everyone', 'Draw the system, and send 5,800 requests a second through it.', 'traffic'],
        project: { name: 'Short links for everyone', repo: 'short-links-at-scale', about: 'The plan for a system that opens thousands of short links a second, even while a server is broken. With the simulation that proves it.' },
        stops: [['design-napkin', 'Numbers on a napkin', 'Will one disk do?', 45], ['design-jam', 'What jams first', 'Buy more servers!', 50], ['design-turns', 'Taking turns', 'One of them is sick', 50], ['design-slowest', 'The slowest in a hundred', 'But the average is fine', 50], ['design-spare', 'Nothing stands alone', 'The night the server died', 55], ['design-closer', 'Closer to people', 'A picture from far away', 50]],
      },
      {
        name: 'Remember the answer', about: 'Caches: what to keep, how long, and when it’s wrong.', build: ['The spotters’ league', 'A leaderboard that a million people look at, and that doesn’t mind when Redis is away.'],
        project: { name: 'The spotters’ league', repo: 'spotters-league', about: 'A leaderboard with a place for everybody. Redis keeps the order, the database keeps the truth, and it goes on when Redis is away.' },
        stops: [['design-cache', 'Look there first', 'Forty steps down to the cellar', 45], ['design-ttl', 'How old may it be?', 'Three days of the old price', 50], ['design-stampede', 'Everybody misses at once', 'Eight o’clock sharp', 50], ['design-sorted-set', 'First of a million', 'Which place am I?', 50], ['design-cache-size', 'How big, how long?', 'The platform that was wrong', 50]],
      },
      {
        name: 'Data on many machines', about: 'Copies, shards, and what happens when a machine dies.', build: ['The news feed', 'Posts on four machines, and everybody gets what they follow, without waiting.'],
        project: { name: 'The news feed', repo: 'news-feed', about: 'A feed like in a social network. The data is spread over four machines, posts are handed out while they’re written, and somebody with two thousand fans doesn’t slow anybody down.' },
        stops: [['design-lag', 'Copies that lag behind', 'I’ve just changed that!', 50], ['design-ring', 'Which machine has it?', 'A fifth cellar', 55], ['design-together', 'Keep it together, or apart', 'Eleven questions for ten posts', 45], ['design-push', 'Write it often, or read it often', 'Forty looks for one post', 50], ['design-quorum', 'Two of three', 'Which one do you believe?', 60], ['design-pieces', 'Cut it in pieces', 'Three copies, and no help', 55]],
      },
      {
        name: 'Queues and failures', about: 'Do it later, do it again, and never do it twice.', build: ['Order e-mails', 'A shop whose customers get their mail once, even if the power goes out in between.'],
        project: { name: 'The museum shop', repo: 'museum-shop', about: 'A shop that takes orders in a moment, and sends the e-mails later. Whatever breaks on the way, each order gets its mail, and none gets two.' },
        stops: [['design-later', 'Do it later', 'Two books for Ann', 50], ['design-again', 'Again, but slower', '400 machines, all at once', 50], ['design-once', 'Never twice', 'The “thank you” that got lost', 55], ['design-outbox', 'In one breath', 'An order without a mail', 55], ['design-breaker', 'Stop asking', 'No tickets, because of the weather', 55], ['design-outside', 'The line outside', 'The evening of the big sale', 55]],
      },
      {
        name: 'Split it up', about: 'Where to cut one program into services, and where not to.', build: ['Food orders', 'Four services for hungry people on a train. When one of them is away, the others go on.'],
        project: { name: 'The station kitchen', repo: 'station-kitchen', about: 'People on the train order food, and the kitchen at the next station cooks it. Each service has its own data, and they tell each other what has happened.' },
        stops: [['design-cut', 'Where to cut', 'The price that changed overnight', 50], ['design-client', 'Ask another service', 'How much is a soup?', 50], ['design-alone', 'And if nobody answers?', 'Half a minute for one line', 55], ['design-contract', 'Don’t break the others', 'One field fewer', 50], ['design-door', 'One door', 'Which counter was it?', 55], ['design-events', 'Tell it to everyone', 'Three calls after every order', 55]],
      },
      {
        name: 'Money and promises', about: 'Keep an order right when half of it fails.', build: ['A checkout', 'A kiosk where nobody pays for nothing, even if the power goes out in the middle.'],
        project: { name: 'Forgot something?', repo: 'station-kiosk', about: 'A kiosk for what people have left at home. A shop, a shelf, a bank and a courier work on each purchase. If one of them says no, or doesn’t answer, everybody gets back what they had.' },
        stops: [['design-pay-once', 'Pay once', 'One ticket, paid twice', 55], ['design-ask-again', 'No answer isn’t a no', 'Nine euros for nothing', 55], ['design-saga', 'Undo what you did', 'A hotel, but no boat', 55], ['design-resume', 'Where was I?', 'Four seconds without a memory', 60], ['design-order', 'In the right order', 'Sixty people on platform 4', 55], ['design-nightly', 'Count it up at night', '36 euros too few', 50]],
      },
      {
        name: 'The interview', about: 'From an empty board to a system you can defend.', build: ['The ticket platform', 'Four services sell tickets for a big concert. Nobody gets a seat twice, and even a deleted database comes back.'],
        project: { name: 'The Night Trains', repo: 'night-trains', about: 'A ticket platform. Services for the seats, the orders and the tickets sell a hall together, and a bank takes the money. Each part can go down in the middle of it, and the tickets can even be made again from what has happened.' },
        stops: [['design-trace', 'Follow one request', 'A second, and nobody did it', 55], ['design-health', 'Are you there? Are you ready?', 'One minute to ten', 55], ['design-token', 'A ticket nobody can forge', 'Two thousand people in the rain', 60], ['design-waiting', 'A waiting room', 'A million people, 20,000 seats', 60], ['design-sale', 'An empty board', 'Friday at ten', 60], ['design-interview', 'You’re the one who’s asked', 'The other side of the table', 60, 'last']],
      },
    ],
  },
]
