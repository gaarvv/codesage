// Two lines run on the same Postgres engine: SQL basics, then Postgres itself.
// mode 'build' = assemble from tiles. mode 'write' = type it yourself.

const sql = [
  {
    id: 'sql-1', mode: 'build', tables: ['stations'],
    story: 'First day in the control room. The announcer needs to know which stations exist and where they are.',
    learn: [
      'A database keeps information in **tables**. Each table has columns, like `name`, and one row per thing.',
      '`SELECT` says which columns you want. `FROM` says which table they live in.',
    ],
    example: 'SELECT name, capacity\nFROM trains;',
    task: 'Show the `name` and `city` of every station.',
    tiles: ['SELECT', 'name', ',', 'city', 'FROM', 'stations', 'trains', 'zone'],
    solution: 'SELECT name , city FROM stations',
    hints: ['Start with the tile that asks for data: `SELECT`.', 'List the two columns with a comma between them.', 'Finish with `FROM stations`.'],
    takeaway: 'Ask for the columns you need. `SELECT *` fetches everything, which gets slow as tables grow.',
  },
  {
    id: 'sql-2', mode: 'build', tables: ['trains'],
    story: 'The high-speed track opens at noon. Only trains that can reach 200 km/h are allowed on it.',
    learn: [
      '`WHERE` keeps only the rows that pass a test. It goes after `FROM`.',
      'Compare with `=`, `<>` (not equal), `>`, `>=`, `<` and `<=`. Text goes in single quotes: `\'express\'`.',
    ],
    example: "SELECT name, platforms\nFROM stations\nWHERE platforms > 4;",
    task: 'Show the `name` and `top_speed` of trains whose top speed is 200 or more.',
    tiles: ['SELECT', 'name', ',', 'top_speed', 'FROM', 'trains', 'WHERE', 'top_speed', '>=', '<', '200', "'fast'"],
    solution: 'SELECT name , top_speed FROM trains WHERE top_speed >= 200',
    hints: ['Build the `SELECT … FROM trains` part first, as in the last stop.', '`WHERE` needs a column, a comparison and a value.', '“200 or more” includes 200 itself, so use `>=`.'],
    takeaway: 'Filtering in the database beats fetching every row and filtering in your code.',
  },
  {
    id: 'sql-3', mode: 'write', tables: ['trips'],
    story: 'The operations manager wants the three worst delays on one screen, worst first.',
    learn: [
      '`ORDER BY` sorts the result. Add `DESC` for largest first; the default is smallest first.',
      '`LIMIT 3` keeps only the first three rows, after sorting.',
    ],
    example: 'SELECT name, built\nFROM trains\nORDER BY built DESC\nLIMIT 2;',
    task: 'Show the `id` and `delay_min` of the 3 most delayed trips, worst first.',
    starter: 'SELECT id, delay_min\nFROM trips\n-- sort by delay, then keep three\n',
    solution: 'SELECT id, delay_min FROM trips ORDER BY delay_min DESC LIMIT 3',
    ordered: true,
    hints: ['Replace the comment with two lines: one sorts, one limits.', 'Largest first means `ORDER BY delay_min DESC`.', 'Add `LIMIT 3` at the very end.'],
    takeaway: 'Without `ORDER BY`, a database may return rows in any order. Never rely on it.',
  },
  {
    id: 'sql-4', mode: 'write', tables: ['passengers'],
    story: 'A service notice is going out by email, but some accounts have no address. The help desk will phone them.',
    learn: [
      '`NULL` means “no value”. It is never equal to anything, even another `NULL`, so `= NULL` finds nothing. Use `IS NULL` or `IS NOT NULL`.',
      'Combine tests with `AND` and `OR`. Match part of some text with `LIKE`: `name LIKE \'A%\'` finds names starting with A.',
    ],
    example: "SELECT name\nFROM passengers\nWHERE email IS NOT NULL\n  AND name LIKE 'E%';",
    task: 'Show the `name` of every **standard** tier passenger with no email.',
    starter: 'SELECT name\nFROM passengers\nWHERE ',
    solution: "SELECT name FROM passengers WHERE tier = 'standard' AND email IS NULL",
    hints: ['You need two tests joined with `AND`.', 'The first test is `tier = \'standard\'`.', 'The second is `email IS NULL`, not `email = NULL`.'],
    takeaway: '`= NULL` is one of the most common SQL bugs. It raises no error; it just returns nothing.',
  },
  {
    id: 'sql-5', mode: 'write', tables: ['tickets'],
    story: 'End of the month. Finance wants one line: how many first class tickets, and what they earned.',
    learn: [
      'Aggregate functions squash many rows into one value: `COUNT(*)`, `SUM(price)`, `AVG(price)`, `MIN(price)`, `MAX(price)`.',
      '`AS` names the result column, so whoever reads it knows what it is.',
    ],
    example: 'SELECT COUNT(*) AS fleet, AVG(capacity) AS average_seats\nFROM trains;',
    task: 'For **first** class tickets, show how many were sold as `sold` and their total price as `revenue`.',
    starter: 'SELECT \nFROM tickets\n',
    solution: "SELECT COUNT(*) AS sold, SUM(price) AS revenue FROM tickets WHERE class = 'first'",
    hints: ['You need two aggregates after `SELECT`, separated by a comma.', '`COUNT(*) AS sold, SUM(price) AS revenue`', 'Filter with `WHERE class = \'first\'`.'],
    takeaway: '`WHERE` runs before the maths, so only the matching rows are counted.',
  },
  {
    id: 'sql-6', mode: 'write', tables: ['trips'],
    story: 'Complaints are up. Before anyone blames the drivers, find out which trains are late on average.',
    learn: [
      '`GROUP BY train_id` makes one pile of rows per train, then works out each aggregate per pile.',
      '`WHERE` filters rows before grouping. `HAVING` filters the groups afterwards.',
    ],
    example: 'SELECT status, COUNT(*) AS trips\nFROM trips\nGROUP BY status\nHAVING COUNT(*) > 2;',
    task: 'Show each `train_id` with its average delay as `avg_delay`, but only trains averaging more than 5 minutes.',
    starter: 'SELECT train_id, \nFROM trips\n',
    solution: 'SELECT train_id, AVG(delay_min) AS avg_delay FROM trips GROUP BY train_id HAVING AVG(delay_min) > 5',
    hints: ['Add `AVG(delay_min) AS avg_delay` to the `SELECT`.', 'Make one group per train with `GROUP BY train_id`.', 'The average only exists after grouping, so filter with `HAVING AVG(delay_min) > 5`.'],
    takeaway: 'Every column in `SELECT` must be grouped or aggregated. Otherwise the database can’t tell which row’s value to show.',
  },
  {
    id: 'sql-7', mode: 'write', tables: ['trips', 'trains'],
    story: 'The departures board shows “Train 4”. Passengers want to see “Plover”.',
    learn: [
      'Trips store a `train_id`, not a name. `JOIN` follows that id to the matching row in another table.',
      '`ON` says how the rows match. Short names like `t` for `trips` keep the query readable.',
    ],
    example: 'SELECT k.id, p.name\nFROM tickets k\nJOIN passengers p ON p.id = k.passenger_id;',
    task: 'For every trip delayed by more than 10 minutes, show the train `name` and `delay_min`.',
    starter: 'SELECT n.name, t.delay_min\nFROM trips t\nJOIN trains n ON \n',
    solution: 'SELECT n.name, t.delay_min FROM trips t JOIN trains n ON n.id = t.train_id WHERE t.delay_min > 10',
    hints: ['Match the train’s own id with the trip’s `train_id`.', 'The join is `ON n.id = t.train_id`.', 'Then add `WHERE t.delay_min > 10`.'],
    takeaway: 'Storing an id and joining on it means a train can be renamed in one place.',
  },
  {
    id: 'sql-8', mode: 'write', tables: ['trains', 'trips'],
    story: 'Two trains cost money every day and may not have run at all. Find them.',
    learn: [
      'A plain `JOIN` drops rows with no match. `LEFT JOIN` keeps every row from the left table and fills the gaps with `NULL`.',
      'So to find things with no match, left join and then look for the `NULL`.',
    ],
    example: 'SELECT s.name\nFROM stations s\nLEFT JOIN passengers p ON p.home_station_id = s.id\nWHERE p.id IS NULL;',
    task: 'Show the `name` of every train that has no trips.',
    starter: 'SELECT n.name\nFROM trains n\n',
    solution: 'SELECT n.name FROM trains n LEFT JOIN trips t ON t.train_id = n.id WHERE t.id IS NULL',
    hints: ['Keep all trains with `LEFT JOIN trips t`.', 'Match on `t.train_id = n.id`.', 'Trains with no trip have an empty trip side: `WHERE t.id IS NULL`.'],
    takeaway: '“Customers with no orders”, “users who never logged in”: this one pattern answers them all.',
  },
  {
    id: 'sql-9', mode: 'write', tables: ['trips'],
    story: 'Fog at Westry. Trip 114 will leave 25 minutes late, and a relief train has to be added.',
    learn: [
      '`UPDATE … SET … WHERE …` changes rows that already exist. Leave out the `WHERE` and it changes **every** row.',
      '`INSERT INTO table (columns) VALUES (values)` adds a row. End each statement with a semicolon.',
    ],
    example: "UPDATE trains SET capacity = 130 WHERE id = 5;\n\nINSERT INTO stations (id, name, city, zone, platforms)\nVALUES (9, 'Old Quay', 'Port Ellis', 2, 3);",
    task: 'Set `delay_min` to 25 for trip 114. Then add trip **117**: train 8, from station 3 to station 7, departing `2026-03-03 17:40`, status `scheduled`.',
    starter: 'UPDATE trips\nSET \nWHERE ;\n\nINSERT INTO trips (id, train_id, origin_id, destination_id, departs_at, status)\nVALUES ();\n',
    solution: "UPDATE trips SET delay_min = 25 WHERE id = 114; INSERT INTO trips (id, train_id, origin_id, destination_id, departs_at, status) VALUES (117, 8, 3, 7, '2026-03-03 17:40', 'scheduled');",
    verify: 'SELECT id, train_id, origin_id, destination_id, departs_at, delay_min, status FROM trips WHERE id >= 113 OR delay_min = 25 ORDER BY id',
    hints: ['The update is `SET delay_min = 25 WHERE id = 114`.', 'Values go in the same order as the column list, with text and times in quotes.', "`VALUES (117, 8, 3, 7, '2026-03-03 17:40', 'scheduled')`"],
    takeaway: 'Before a risky `UPDATE`, run a `SELECT` with the same `WHERE` to see exactly which rows it will touch.',
  },
  {
    id: 'sql-10', mode: 'write', tables: ['trips', 'trains', 'tickets'],
    story: 'Money was taken for journeys that never ran. The auditors arrive in an hour and want the real earnings of each train, without the cancelled trips.',
    learn: [
      'This stop uses everything on the line. Build it up one clause at a time and run it often.',
      'You can join more than two tables: each `JOIN` adds one more. The clause order is always `SELECT`, `FROM`, `JOIN`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`.',
    ],
    example: 'SELECT s.city, COUNT(*) AS departures\nFROM trips t\nJOIN stations s ON s.id = t.origin_id\nGROUP BY s.city\nORDER BY departures DESC;',
    task: 'For each train, show its `name`, the number of tickets sold as `tickets`, and total price as `revenue`. Ignore **cancelled** trips. Keep trains earning over 100, highest revenue first.',
    starter: '-- Start with the joins, run it, then group\nSELECT \nFROM trips t\n',
    solution: "SELECT n.name, COUNT(*) AS tickets, SUM(k.price) AS revenue FROM trips t JOIN trains n ON n.id = t.train_id JOIN tickets k ON k.trip_id = t.id WHERE t.status <> 'cancelled' GROUP BY n.name HAVING SUM(k.price) > 100 ORDER BY revenue DESC",
    ordered: true,
    hints: ['Two joins: trains on `n.id = t.train_id`, tickets on `k.trip_id = t.id`.', 'Remove cancelled trips before grouping: `WHERE t.status <> \'cancelled\'`.', 'Then `GROUP BY n.name`, `HAVING SUM(k.price) > 100`, and `ORDER BY revenue DESC`.'],
    takeaway: 'That is a real reporting query. Most dashboards at work are built from exactly this shape.',
  },
]

const postgres = [
  {
    id: 'pg-1', mode: 'write', tables: ['stations'],
    story: 'Staff log faults on paper. You’re moving it to Postgres, and bad data must be impossible to save.',
    learn: [
      'Each column has a type: `int`, `text`, `boolean`, `numeric`, `timestamptz` (a time with its time zone).',
      '**Constraints** are rules Postgres enforces for you: `PRIMARY KEY`, `NOT NULL`, `DEFAULT`, `REFERENCES` another table, and `CHECK` for any condition.',
      '`GENERATED ALWAYS AS IDENTITY` numbers rows for you.',
    ],
    example: "CREATE TABLE depots (\n  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  name text NOT NULL,\n  bays int NOT NULL CHECK (bays > 0),\n  open boolean NOT NULL DEFAULT true\n);",
    task: 'Create `faults` with: `id`, an identity primary key. `station_id`, a required int that references `stations(id)`. `severity`, a required int between 1 and 5. `note`, required text. `fixed`, a required boolean that defaults to false.',
    starter: 'CREATE TABLE faults (\n  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  \n);\n',
    solution: 'CREATE TABLE faults (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, station_id int NOT NULL REFERENCES stations(id), severity int NOT NULL CHECK (severity BETWEEN 1 AND 5), note text NOT NULL, fixed boolean NOT NULL DEFAULT false);',
    verify: "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'faults' ORDER BY column_name",
    inspect: async query => {
      const rejects = async sql => { try { await query(`BEGIN; ${sql}`); await query('ROLLBACK'); return false } catch { await query('ROLLBACK'); return true } }
      const good = "INSERT INTO faults (station_id, severity, note) VALUES (1, 3, 'Lift stuck')"
      if (await rejects(good)) return { ok: false, message: 'A valid fault was refused. Check the defaults and the identity column.' }
      if (!await rejects(good.replace('(1, 3', '(999, 3'))) return { ok: false, message: 'Station 999 doesn’t exist, but the fault was saved. Make station_id reference stations(id).' }
      if (!await rejects(good.replace('(1, 3', '(1, 9'))) return { ok: false, message: 'A severity of 9 was saved. Add a CHECK that keeps it between 1 and 5.' }
      if (!await rejects(good.replace('(1, 3', '(1, 0'))) return { ok: false, message: 'A severity of 0 was saved. Add a CHECK that keeps it between 1 and 5.' }
      const row = await query(`BEGIN; ${good} RETURNING fixed;`)
      await query('ROLLBACK')
      return row.rows[0][0] === false ? { ok: true } : { ok: false, message: 'A new fault should start with fixed set to false.' }
    },
    hints: ['Copy the shape of the example: name, type, then its rules.', '`station_id int NOT NULL REFERENCES stations(id)`', '`severity int NOT NULL CHECK (severity BETWEEN 1 AND 5)` and `fixed boolean NOT NULL DEFAULT false`'],
    takeaway: 'App code has bugs and gets rewritten. A constraint in the database holds for every app that ever connects.',
  },
  {
    id: 'pg-2', mode: 'build', tables: ['trains'],
    story: 'After a refit, the older trains get more seats. The control room wants to see the new numbers straight away.',
    learn: [
      'In Postgres, `INSERT`, `UPDATE` and `DELETE` can hand back the rows they touched. Add `RETURNING` and the columns you want.',
      'That saves a second query, and nobody can change the row in between.',
    ],
    example: "UPDATE trips SET status = 'arrived'\nWHERE id = 113\nRETURNING id, status;",
    task: 'Add 20 to the `capacity` of trains `built` before 2000, and return their `name` and new `capacity`.',
    tiles: ['UPDATE', 'trains', 'SET', 'capacity', '=', 'capacity', '+ 20', 'WHERE', 'built', '<', '2000', 'RETURNING', 'name', ',', 'capacity', 'SELECT', '>'],
    solution: 'UPDATE trains SET capacity = capacity + 20 WHERE built < 2000 RETURNING name , capacity',
    hints: ['Start with `UPDATE trains SET`.', 'The new value uses the old one: `capacity = capacity + 20`.', 'End with `RETURNING name , capacity`.'],
    takeaway: 'Every API that creates something should answer with what it created. `RETURNING` makes that one step.',
  },
  {
    id: 'pg-3', mode: 'write', tables: [],
    story: 'Platform sensors report their count every minute. The first report creates a row; later ones must update it, not crash.',
    setup: "create table platform_counts (platform text primary key, people int not null, updated int not null default 1); insert into platform_counts values ('1A', 40, 3), ('2B', 12, 1);",
    extraTables: { platform_counts: { about: 'Latest count per platform', columns: [['platform', 'text primary key'], ['people', 'int not null'], ['updated', 'int not null default 1']], rows: [['1A', 40, 3], ['2B', 12, 1]] } },
    learn: [
      'Inserting a primary key that already exists is an error. `ON CONFLICT (column) DO UPDATE SET …` turns that clash into an update.',
      'Inside it, `EXCLUDED` is the row you tried to insert. Use the table’s name for the row that is already there.',
    ],
    example: "INSERT INTO settings (key, value)\nVALUES ('theme', 'dark')\nON CONFLICT (key)\nDO UPDATE SET value = EXCLUDED.value;",
    task: 'In a single statement, report 55 people on platform `1A` and 8 on platform `3C`. If the platform exists, replace `people` and add 1 to `updated`.',
    starter: "INSERT INTO platform_counts (platform, people)\nVALUES ('1A', 55), ('3C', 8)\n",
    solution: "INSERT INTO platform_counts (platform, people) VALUES ('1A', 55), ('3C', 8) ON CONFLICT (platform) DO UPDATE SET people = EXCLUDED.people, updated = platform_counts.updated + 1",
    verify: 'SELECT platform, people, updated FROM platform_counts ORDER BY platform',
    rules: [{ test: /on\s+conflict/i, message: 'The data is right. Now do it in one statement with ON CONFLICT.' }],
    hints: ['The clash happens on the primary key: `ON CONFLICT (platform)`.', 'Take the new count from `EXCLUDED.people`.', 'Count updates with `updated = platform_counts.updated + 1`.'],
    takeaway: 'Checking first and inserting after breaks when two requests arrive together. An upsert is safe because it’s one step.',
  },
  {
    id: 'pg-4', mode: 'write', tables: ['trips', 'tickets'],
    story: 'Which trips earned more than the average trip? It takes two steps, and you’d like to be able to read it next week.',
    learn: [
      '`WITH name AS (query)` gives a query a name, so you can use it like a table in the next one. It’s called a common table expression, or CTE.',
      'A small query in brackets can stand in for a single value: `(SELECT AVG(total) FROM per_trip)`.',
    ],
    example: "WITH busy AS (\n  SELECT origin_id, COUNT(*) AS trips\n  FROM trips\n  GROUP BY origin_id\n)\nSELECT * FROM busy WHERE trips > 3;",
    task: 'Name a CTE `per_trip` with each `trip_id` and its ticket `total`. Then show the trips whose total is above the average total, highest first.',
    starter: 'WITH per_trip AS (\n  SELECT trip_id, \n  FROM tickets\n  \n)\nSELECT trip_id, total\nFROM per_trip\n',
    solution: 'WITH per_trip AS (SELECT trip_id, SUM(price) AS total FROM tickets GROUP BY trip_id) SELECT trip_id, total FROM per_trip WHERE total > (SELECT AVG(total) FROM per_trip) ORDER BY total DESC, trip_id',
    ordered: true,
    rules: [{ test: /with\s+per_trip\s+as/i, message: 'The result is right. Now write it with a CTE named per_trip.' }],
    hints: ['Inside the CTE: `SUM(price) AS total`, grouped by `trip_id`.', 'Compare each total to the average: `WHERE total > (SELECT AVG(total) FROM per_trip)`.', 'Finish with `ORDER BY total DESC`.'],
    takeaway: 'CTEs let you read a query from top to bottom, like a recipe.',
  },
  {
    id: 'pg-5', mode: 'write', tables: ['trains'],
    story: 'The fleet magazine wants every train ranked by speed within its own class: express against express, local against local.',
    learn: [
      '`GROUP BY` squashes rows together. A **window function** looks across rows but keeps every one of them.',
      '`RANK() OVER (PARTITION BY kind ORDER BY top_speed DESC)` restarts the ranking for each kind. Ties share a rank.',
    ],
    example: 'SELECT name, city,\n  ROW_NUMBER() OVER (\n    PARTITION BY city ORDER BY platforms DESC\n  ) AS size_order\nFROM stations;',
    task: 'Show each train’s `name`, `kind`, `top_speed`, and its speed rank within its kind as `place`.',
    starter: 'SELECT name, kind, top_speed,\n  \nFROM trains;\n',
    solution: 'SELECT name, kind, top_speed, RANK() OVER (PARTITION BY kind ORDER BY top_speed DESC) AS place FROM trains',
    hints: ['Use `RANK()` followed by `OVER ( … )`.', 'One ranking per kind: `PARTITION BY kind`.', 'Fastest first: `ORDER BY top_speed DESC`, then `AS place`.'],
    takeaway: 'Top 3 per category, running totals, change since yesterday: all of these are window functions.',
  },
  {
    id: 'pg-6', mode: 'write', tables: [],
    story: 'Signals send events with different details each time. They’re stored as JSON, and one of them shows a power failure.',
    setup: `create table signal_events (id int primary key, body jsonb not null); insert into signal_events values (1, '{"signal":"NC-14","type":"power","volts":11,"line":{"code":"N1"}}'), (2, '{"signal":"HG-02","type":"lamp","colour":"amber","line":{"code":"H4"}}'), (3, '{"signal":"NC-09","type":"power","volts":24,"line":{"code":"N1"}}'), (4, '{"signal":"CB-31","type":"power","volts":9,"line":{"code":"C2"}}');`,
    extraTables: { signal_events: { about: 'Raw events from the signals', columns: [['id', 'int primary key'], ['body', 'jsonb not null']], rows: [[1, '{"signal":"NC-14","type":"power","volts":11,"line":{"code":"N1"}}'], [2, '{"signal":"HG-02","type":"lamp","colour":"amber","line":{"code":"H4"}}'], [3, '{"signal":"NC-09","type":"power","volts":24,"line":{"code":"N1"}}'], [4, '{"signal":"CB-31","type":"power","volts":9,"line":{"code":"C2"}}']] } },
    learn: [
      '`jsonb` stores JSON you can search. `body->>\'signal\'` reads a field as text. `body->\'line\'->>\'code\'` goes one level deeper.',
      'The result is text, so convert it before doing maths: `(body->>\'volts\')::int`.',
      '`body @> \'{"type":"lamp"}\'` asks whether the JSON contains that piece.',
    ],
    example: "SELECT body->>'signal' AS signal\nFROM signal_events\nWHERE body @> '{\"type\":\"lamp\"}';",
    task: 'Find `power` events below 12 volts. Show the signal as `signal` and the line’s code as `line`.',
    starter: "SELECT\n  body->>'signal' AS signal,\n  \nFROM signal_events\n",
    solution: `SELECT body->>'signal' AS signal, body->'line'->>'code' AS line FROM signal_events WHERE body->>'type' = 'power' AND (body->>'volts')::int < 12`,
    hints: ['The code is nested: `body->\'line\'->>\'code\'`.', 'Filter the type with `body->>\'type\' = \'power\'`.', 'Convert before comparing: `(body->>\'volts\')::int < 12`.'],
    takeaway: 'Use normal columns for data you always have, and `jsonb` for the parts that vary.',
  },
  {
    id: 'pg-7', mode: 'write', tables: [],
    story: 'Ticket gates take seconds to open at rush hour. Each tap searches a table of 20,000 scans from start to finish.',
    setup: "create table scans (id int primary key, card text not null, gate int not null); insert into scans select n, 'C' || lpad(((n * 7919) % 20000)::text, 5, '0'), n % 40 from generate_series(1, 20000) n; analyze scans;",
    extraTables: { scans: { about: '20,000 taps at the gates. First rows shown', columns: [['id', 'int primary key'], ['card', 'text not null'], ['gate', 'int not null']], rows: [[1, 'C07919', 1], [2, 'C15838', 2], [3, 'C03757', 3], [4, 'C11676', 4]] } },
    learn: [
      'Without an index, Postgres reads every row to find yours: a **sequential scan**. An **index** is a sorted lookup, like the one at the back of a book.',
      '`EXPLAIN` in front of a query shows the plan Postgres chose, without running it. Look for `Seq Scan` or `Index Scan`.',
    ],
    example: "EXPLAIN SELECT * FROM scans WHERE card = 'C00042';",
    task: 'Create an index named `scans_card_idx` that makes looking up a `card` fast. Then `EXPLAIN` the lookup for card `C00042` to see the difference.',
    starter: "-- 1. Create the index\n\n\n-- 2. See the plan\nEXPLAIN SELECT * FROM scans WHERE card = 'C00042';\n",
    solution: "CREATE INDEX scans_card_idx ON scans (card); EXPLAIN SELECT * FROM scans WHERE card = 'C00042';",
    verify: "SELECT indexname, (SELECT string_agg(a.attname, ', ' ORDER BY k.n) FROM pg_index i, unnest(i.indkey) WITH ORDINALITY k(col, n), pg_attribute a WHERE i.indexrelid = c.oid AND a.attrelid = i.indrelid AND a.attnum = k.col) AS columns FROM pg_indexes JOIN pg_class c ON c.relname = indexname WHERE tablename = 'scans' AND indexname = 'scans_card_idx'",
    inspect: async query => {
      const plan = (await query("EXPLAIN SELECT * FROM scans WHERE card = 'C00042'")).rows.flat().join(' ')
      return /index/i.test(plan) ? { ok: true } : { ok: false, message: 'Postgres still reads the whole table for this lookup. Is the index on the card column?' }
    },
    showResult: true,
    hints: ['The form is `CREATE INDEX name ON table (column);`.', 'The gates search by `card`, so index that column.', '`CREATE INDEX scans_card_idx ON scans (card);`'],
    takeaway: 'Index the columns you search and join on. Don’t index everything: each index makes writes slower.',
  },
  {
    id: 'pg-8', mode: 'write', tables: [],
    story: 'Amara is moving 300 loyalty points to Dev. If the power fails halfway, the points must not vanish.',
    setup: "create table wallets (owner text primary key, points int not null check (points >= 0)); insert into wallets values ('Amara', 1240), ('Dev', 480); create table transfers (id int generated always as identity primary key, sender text, receiver text, points int);",
    extraTables: {
      wallets: { about: 'Points per passenger', columns: [['owner', 'text primary key'], ['points', 'int, never below 0']], rows: [['Amara', 1240], ['Dev', 480]] },
      transfers: { about: 'A record of every move', columns: [['id', 'identity primary key'], ['sender', 'text'], ['receiver', 'text'], ['points', 'int']], rows: [] },
    },
    learn: [
      '`BEGIN` starts a **transaction**. Nothing after it is final until `COMMIT`. If anything goes wrong, `ROLLBACK` undoes the lot.',
      'Other connections never see the half-finished state.',
    ],
    example: "BEGIN;\nUPDATE trains SET capacity = capacity - 10 WHERE id = 1;\nUPDATE trains SET capacity = capacity + 10 WHERE id = 2;\nCOMMIT;",
    task: 'In one transaction: take 300 points from `Amara`, give 300 to `Dev`, and record it in `transfers`. Then commit.',
    starter: "BEGIN;\n\n-- take, give, record\n\n",
    solution: "BEGIN; UPDATE wallets SET points = points - 300 WHERE owner = 'Amara'; UPDATE wallets SET points = points + 300 WHERE owner = 'Dev'; INSERT INTO transfers (sender, receiver, points) VALUES ('Amara', 'Dev', 300); COMMIT;",
    verify: "SELECT owner, points FROM wallets UNION ALL SELECT sender || ' to ' || receiver, points FROM transfers ORDER BY 1",
    inspect: async query => {
      await query('ROLLBACK')
      const left = await query("SELECT points FROM wallets WHERE owner = 'Dev'")
      return left.rows[0]?.[0] === 780 ? { ok: true } : { ok: false, message: 'The changes disappeared when the connection closed. End the transaction with COMMIT.' }
    },
    rules: [{ test: /\b(begin|start\s+transaction)\b/i, message: 'The points moved, but not safely. Wrap the steps in BEGIN and COMMIT.' }],
    hints: ['Use two `UPDATE wallets` statements: one subtracts, one adds.', "Record it with `INSERT INTO transfers (sender, receiver, points) VALUES ('Amara', 'Dev', 300);`", 'Finish with `COMMIT;`, or nothing is saved.'],
    takeaway: 'Whenever two writes only make sense together, put them in one transaction.',
  },
  {
    id: 'pg-9', mode: 'write', tables: ['trips', 'stations'],
    story: 'A storm shut half the network. The minister wants the worst arrival at each city, by tonight, in one query.',
    learn: [
      'A window function can’t go in `WHERE`, because it’s worked out later. Rank inside a CTE, then filter outside it.',
      'Use `ROW_NUMBER()` rather than `RANK()` when you want exactly one row per group.',
    ],
    example: "WITH ranked AS (\n  SELECT name, city,\n    ROW_NUMBER() OVER (PARTITION BY city ORDER BY platforms DESC) AS n\n  FROM stations\n)\nSELECT city, name FROM ranked WHERE n = 1;",
    task: 'For each destination **city**, find the single most delayed trip that wasn’t cancelled. Show `city`, the trip’s id as `trip_id`, and `delay_min`, worst first.',
    starter: 'WITH ranked AS (\n  \n)\nSELECT city, trip_id, delay_min\nFROM ranked\n',
    solution: "WITH ranked AS (SELECT s.city, t.id AS trip_id, t.delay_min, ROW_NUMBER() OVER (PARTITION BY s.city ORDER BY t.delay_min DESC, t.id) AS n FROM trips t JOIN stations s ON s.id = t.destination_id WHERE t.status <> 'cancelled') SELECT city, trip_id, delay_min FROM ranked WHERE n = 1 ORDER BY delay_min DESC",
    ordered: true,
    hints: ['Inside the CTE, join `stations s ON s.id = t.destination_id` and skip cancelled trips.', 'Number them: `ROW_NUMBER() OVER (PARTITION BY s.city ORDER BY t.delay_min DESC) AS n`.', 'Outside, keep `WHERE n = 1` and sort with `ORDER BY delay_min DESC`.'],
    takeaway: '“The top one per group” is a classic interview question. You just answered it.',
  },
]

export default [...sql, ...postgres]
