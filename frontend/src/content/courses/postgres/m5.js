// Module 5: keep it fast, and keep a history.
import { ask, careful, works } from '../../checks.js'
import { film, watch } from '../../film.js'
import { check, own, rowsFrom, rowsOf, stationOf, trainOf, written } from '../sql/parts.js'
import m4 from './m4.js'
import { CLEAN, DEMO, demoRuns, FILLED } from './parts.js'

const MEMBERS = {
  setup: "create table members (id int primary key, name text not null, email text not null); insert into members select n, 'Member ' || n, case when n % 3 = 0 then 'M' else 'm' end || n || '@post.example' from generate_series(1, 5000) n; create index members_email_idx on members (email); analyze members;",
  extraTables: { members: { about: '5,000 members of the points club. First rows shown', columns: [['id', 'int primary key'], ['name', 'text not null'], ['email', 'text not null']], rows: [[1, 'Member 1', 'm1@post.example'], [2, 'Member 2', 'm2@post.example'], [3, 'Member 3', 'M3@post.example'], [4, 'Member 4', 'm4@post.example']] } },
}
const REPAIRS = own('repairs', 'Trains in the workshop', [['id', 'int generated always as identity primary key'], ['train', 'text not null'], ['done', 'boolean not null default false']], [[1, 'Kestrel', true], [2, 'Kestrel', false], [3, 'Heron', true], [4, 'Wren', false]], "alter table repairs alter column id restart with 5;")
const HOLDS = own('holds', 'Seats that somebody is about to buy', [['id', 'int generated always as identity primary key'], ['seat', 'text not null'], ['passenger', 'text not null'], ['released_at', 'timestamp']], [[1, '12A', 'Amara', '2026-03-02 09:15'], [2, '12A', 'Ben', null], [3, '12B', 'Chiara', '2026-03-02 09:20'], [4, '7C', 'Dev', null]], 'alter table holds alter column id restart with 5;')
const FARES = own('fares', 'What a seat costs on each route', [['route', 'text primary key'], ['price', 'numeric(8,2) not null'], ['note', 'text']], [['Harbour – Northam', 38, null], ['Harbour – Calder', 26, null], ['Northam – Westry', 33, 'Slow in winter']])
FARES.setup += ' create table fare_changes (id int generated always as identity primary key, route text not null, old_price numeric(8,2) not null, new_price numeric(8,2) not null, changed_at timestamptz not null default now());'
FARES.extraTables.fare_changes = { about: 'Empty. Your trigger fills it', columns: [['id', 'identity primary key'], ['route', 'text not null'], ['old_price', 'numeric(8,2) not null'], ['new_price', 'numeric(8,2) not null'], ['changed_at', 'timestamptz, now by default']], rows: [] }
const DELAY_LOG = own('delay_log', 'Every change to a delay', [['trip_id', 'int not null'], ['was', 'int not null'], ['is_now', 'int not null']], [])

const readsAll = plan => /seq scan/i.test(plan)
const lookup = "SELECT * FROM members WHERE lower(email) = 'm42@post.example'"
const changes = t => t.sql('SELECT route, old_price, new_price FROM fare_changes ORDER BY id')

const lessons = {
  'pg-explain': {
    mode: 'write', tables: [], ...MEMBERS,
    story: 'There’s an index on `email`. Logging in is slow anyway. Somebody suggests a bigger server. You suggest asking Postgres.',
    learn: [
      '`EXPLAIN` shows the plan: each line is a step, and the deepest one runs first. `cost=0.00..117.00` is what Postgres thinks the step takes. Only compare the numbers with each other.',
      '`EXPLAIN ANALYZE` really runs the query, and adds the true times. Careful: a `DELETE` really deletes.',
      'An index on `email` can’t help with `lower(email)`, because it’s sorted by something else. Put the same expression into the index: `ON members (lower(email))`.',
      'A `Seq Scan` isn’t always bad. If a query needs half the table, or the table is tiny, reading everything is the fastest way.',
    ],
    example: "EXPLAIN\nSELECT * FROM members\nWHERE lower(email) = 'm42@post.example';",
    visual: film('the plan', ['step', 'cost'], [{ key: 1, step: 'Seq Scan on members', cost: 117 }])
      .step([1], '`EXPLAIN` doesn’t run the query. It shows what Postgres would do.')
      .step([2], '`Seq Scan`: it would read all 5,000 members to find one.', { hot: ['step'] })
      .step([3], 'The index is sorted by `email`. You ask for `lower(email)`, so it’s no use here.', { hot: ['step'] })
      .step([3], 'With an index on `lower(email)`, it goes straight to the right place, for a fraction of the cost.', { rows: [{ key: 2, step: 'Index Scan on members', cost: 8 }], fresh: [2] }).done({ loose: true }),
    task: 'Members log in with `WHERE lower(email) = …`. Create the index that makes this fast, and then `EXPLAIN` the lookup for `m42@post.example` to see the new plan.',
    starter: "-- 1. The right index\n\n\n-- 2. The new plan\nEXPLAIN\nSELECT * FROM members\nWHERE lower(email) = 'm42@post.example';\n",
    solution: "CREATE INDEX members_lower_email_idx ON members (lower(email));\nEXPLAIN SELECT * FROM members WHERE lower(email) = 'm42@post.example';",
    tests: [
      { ...check('Postgres no longer reads every member', async t => t.assert.ok(!readsAll(await t.plan(lookup)), 'The plan still says Seq Scan. The index has to be on lower(email), exactly as the query has it.')), shows: [{ in: `EXPLAIN ${lookup}`, out: 'a plan without Seq Scan' }] },
      check('The members are as they were', async t => t.assert.equal(await t.sql("SELECT count(*) AS members, count(*) FILTER (WHERE email LIKE 'M%') AS capitals FROM members"), [{ members: 5000, capitals: 1666 }], 'the members')),
      written('You looked at the plan', /\bexplain\b/i, 'End with EXPLAIN and the query.'),
    ],
    hints: ['An index can be on an expression: `ON members (lower(email))`.', 'It needs a name, such as `members_lower_email_idx`.', '`CREATE INDEX members_lower_email_idx ON members (lower(email));`'],
    takeaway: 'Don’t guess why a query is slow. Postgres will tell you, if you ask.',
  },

  'pg-partial': {
    mode: 'write', tables: [], ...HOLDS, setup: `${REPAIRS.setup} ${HOLDS.setup}`, extraTables: { ...HOLDS.extraTables, ...REPAIRS.extraTables },
    story: 'While somebody pays, their seat is on hold. Seat 12A was once on hold for two people, and both of them paid.',
    learn: [
      '`CREATE UNIQUE INDEX` refuses doubles, and makes the lookup fast as well.',
      'With a `WHERE`, only some rows are in the index: a **partial index**. The rule then holds just for them.',
      'That’s how you say “only one open one”, while any number of old ones may stay.',
      'It’s good for speed too. If 3 of a million orders are open, an index on just those is tiny.',
    ],
    example: "CREATE UNIQUE INDEX one_open_repair\nON repairs (train)\nWHERE NOT done;\n\nINSERT INTO repairs (train) VALUES ('Heron');",
    visual: film('repairs', ['id', 'train', 'done'], rowsFrom(REPAIRS, 'repairs'))
      .step([1, 2], 'A train should have only one open repair. But Kestrel is in the table twice, so `UNIQUE (train)` won’t do.', { hot: ['train'] })
      .step([3], 'With `WHERE NOT done`, the finished ones don’t count.', { off: [1, 3], hot: ['done'] })
      .step([1, 2, 3], 'In what’s left, every train is there once. The rule holds.', { off: [1, 3], hot: ['train'] })
      .step([5], 'Heron comes in again. Its old repair is done, so this is fine.', ({ rows }) => ({ rows: [...rows, { key: 5, id: 5, train: 'Heron', done: false }], fresh: [5], off: [1, 3] }))
      .step([5], 'A second open repair for Heron would now be refused.', {})
      .done({ check: 'SELECT id, train, done FROM repairs ORDER BY id' }),
    task: 'A hold is open as long as `released_at` is empty. Make sure that each `seat` in `holds` has at most one open hold. Call the index `one_open_hold`.',
    starter: 'CREATE UNIQUE INDEX one_open_hold\n',
    solution: 'CREATE UNIQUE INDEX one_open_hold ON holds (seat) WHERE released_at IS NULL;',
    tests: [
      check('A seat on hold can’t be held again', async t => { await t.refuses("INSERT INTO holds (seat, passenger) VALUES ('12A', 'Elin')", 'Seat 12A is on hold for Ben and Elin.'); await t.refuses('UPDATE holds SET released_at = NULL WHERE id = 1', 'Seat 12A is on hold for Amara and Ben.') }),
      check('A released seat can', async t => { await t.sql("INSERT INTO holds (seat, passenger) VALUES ('12B', 'Elin'); UPDATE holds SET released_at = now() WHERE seat = '12A'; INSERT INTO holds (seat, passenger) VALUES ('12A', 'Farid')"); t.assert.equal(await t.sql('SELECT seat, passenger FROM holds WHERE released_at IS NULL ORDER BY seat'), [{ seat: '12A', passenger: 'Farid' }, { seat: '12B', passenger: 'Elin' }, { seat: '7C', passenger: 'Dev' }], 'the open holds') }),
      check('The same seat can be released many times', async t => { await t.sql("INSERT INTO holds (seat, passenger, released_at) VALUES ('12A', 'Elin', '2026-03-02 09:15'), ('12A', 'Amara', '2026-03-02 09:15')") }),
      check('It’s called one_open_hold', async t => t.assert.equal(await t.sql("SELECT indexname FROM pg_indexes WHERE tablename = 'holds' AND indexname = 'one_open_hold'"), [{ indexname: 'one_open_hold' }], 'the index')),
    ],
    hints: ['The index is on one column: `ON holds (seat)`.', 'Only open holds count. Those have no time in `released_at`.', 'Finish with `WHERE released_at IS NULL;`.'],
    takeaway: 'One open cart, one active plan, one main address: whenever you hear “only one at a time”, think of this index.',
  },

  'pg-views': {
    mode: 'write', tables: ['trips', 'trains', 'stations'],
    story: 'The boards, the app and the call centre all show the same list of trips. That’s one query, copied three times, and one of them is out of date.',
    learn: [
      'A **view** is a query with a name. You use it like a table, but it holds no data. Every time you ask, it looks at the real tables.',
      'So a fix in one place reaches everyone. And you can leave out what others shouldn’t see, like emails.',
      'Inside a view, columns need names of their own. Two stations can’t both be `name`.',
      'If the query is heavy, `CREATE MATERIALIZED VIEW` stores the result. It’s fast, but stays as it was until you `REFRESH` it.',
    ],
    example: 'CREATE VIEW late_trips AS\nSELECT t.id, n.name AS train, t.delay_min\nFROM trips t\nJOIN trains n ON n.id = t.train_id\nWHERE t.delay_min > 15;\n\nUPDATE trips SET delay_min = 30 WHERE id = 102;\nSELECT * FROM late_trips;',
    visual: film('trips', ['id', 'train_id', 'delay_min'], rowsOf('trips', [102, 105, 109, 112]))
      .step([1, 2, 3, 4], 'The view stores the question, not the answer.')
      .step([5], 'Right now, three trips fit.', { off: [102], hot: ['delay_min'] })
      .step([7], 'Then trip 102 gets later. Nobody tells the view.', ({ rows }) => ({ rows: rows.map(r => (r.id === 102 ? { ...r, delay_min: 30 } : r)), fresh: [102], hot: ['delay_min'] }))
      .step([8], 'You ask, and it looks at the tables now. So trip 102 is there.', ({ rows }) => ({ title: 'late_trips', cols: ['id', 'train', 'delay_min'], other: ['train'], rows: rows.map(r => ({ ...r, train: trainOf(r.train_id) })), fresh: [102] })).done(),
    task: 'Create the view `trip_board` with one row for each trip that isn’t `cancelled`: the trip’s `id`, the name of the train as `train`, the names of the two stations as `origin` and `destination`, `departs_at`, and `delay_min`.',
    starter: 'CREATE VIEW trip_board AS\nSELECT t.id, \nFROM trips t\n',
    solution: "CREATE VIEW trip_board AS SELECT t.id, n.name AS train, o.name AS origin, d.name AS destination, t.departs_at, t.delay_min FROM trips t JOIN trains n ON n.id = t.train_id JOIN stations o ON o.id = t.origin_id JOIN stations d ON d.id = t.destination_id WHERE t.status <> 'cancelled';",
    tests: [
      check('It has the right columns', async t => t.assert.equal((await t.table('SELECT * FROM trip_board')).columns, ['id', 'train', 'origin', 'destination', 'departs_at', 'delay_min'], 'the columns')),
      check('The names are right', async t => t.assert.equal(await t.sql('SELECT id, train, origin, destination, delay_min FROM trip_board WHERE id IN (104, 112) ORDER BY id'), [{ id: 104, train: trainOf(5), origin: stationOf(5), destination: stationOf(6), delay_min: 0 }, { id: 112, train: trainOf(4), origin: stationOf(7), destination: stationOf(4), delay_min: 41 }], 'trips 104 and 112')),
      check('Cancelled trips aren’t on the board', async t => t.assert.equal(await t.sql('SELECT count(*) AS trips FROM trip_board'), [{ trips: 14 }], 'the number of trips')),
      check('It follows every change', async t => { await t.sql("UPDATE trips SET status = 'cancelled' WHERE id = 116; UPDATE trips SET delay_min = 99 WHERE id = 114; UPDATE stations SET name = 'Westry Gardens' WHERE id = 7"); t.assert.equal(await t.sql('SELECT id, destination, delay_min FROM trip_board WHERE id IN (114, 116)'), [{ id: 114, destination: 'Westry Gardens', delay_min: 99 }], 'trips 114 and 116, after a change') }),
    ],
    hints: ['Join `stations` twice, with two short names: `JOIN stations o ON o.id = t.origin_id` and `JOIN stations d ON d.id = t.destination_id`.', 'Give each name its own: `n.name AS train, o.name AS origin, d.name AS destination`.', 'The filter is `WHERE t.status <> \'cancelled\'`.'],
    takeaway: 'Give a query a name as soon as a second place needs it.',
  },

  'pg-trigger': {
    mode: 'write', tables: [], ...FARES, setup: `${FARES.setup} ${DELAY_LOG.setup}`,
    story: 'Yesterday, Calder cost 26. Today it’s 260. Nobody knows who did it, or what it was before.',
    learn: [
      'A **trigger** calls a function by itself, each time rows are added, changed or deleted.',
      'Inside, `OLD` is the row as it was, and `NEW` is the row as it is now. The function `RETURNS trigger`, and ends with `RETURN NEW`.',
      '`WHEN (OLD.price IS DISTINCT FROM NEW.price)` skips changes that don’t matter. It works like `<>`, but also with `NULL`.',
      'Triggers work in silence, and that can surprise people. Use them for records like this one, and not for the main work.',
    ],
    example: 'CREATE FUNCTION log_delay() RETURNS trigger\nLANGUAGE plpgsql AS $$\nBEGIN\n  INSERT INTO delay_log (trip_id, was, is_now)\n  VALUES (NEW.id, OLD.delay_min, NEW.delay_min);\n  RETURN NEW;\nEND\n$$;\n\nCREATE TRIGGER trips_delay\nAFTER UPDATE ON trips\nFOR EACH ROW\nWHEN (OLD.delay_min IS DISTINCT FROM NEW.delay_min)\nEXECUTE FUNCTION log_delay();\n\nUPDATE trips SET delay_min = 40 WHERE id = 105;',
    visual: watch(
      [[16], 'Somebody changes a delay. They don’t know about the trigger, and don’t have to.', { 'trip 105': 40 }],
      [[11, 12], '`AFTER UPDATE … FOR EACH ROW`: it wakes up for every row that was changed.', { 'OLD.delay_min': 27, 'NEW.delay_min': 40 }],
      [[13], 'Did the delay really change? 27 isn’t 40, so on it goes.', {}],
      [[4, 5], 'The function writes down what it was, and what it is now.', { 'delay_log': '105: 27 → 40' }],
      [[6], 'All of this is part of the same change. If one fails, neither happens.', {}],
    ),
    task: 'Write a trigger on `fares` that adds a row to `fare_changes` each time a `price` changes: the `route`, the `old_price` and the `new_price`. If something else changes, or the price stays the same, it writes nothing.',
    starter: 'CREATE FUNCTION log_fare() RETURNS trigger\nLANGUAGE plpgsql AS $$\nBEGIN\n  \n  RETURN NEW;\nEND\n$$;\n\nCREATE TRIGGER fares_price\n',
    solution: 'CREATE FUNCTION log_fare() RETURNS trigger\nLANGUAGE plpgsql AS $$\nBEGIN\n  INSERT INTO fare_changes (route, old_price, new_price)\n  VALUES (NEW.route, OLD.price, NEW.price);\n  RETURN NEW;\nEND\n$$;\n\nCREATE TRIGGER fares_price\nAFTER UPDATE ON fares\nFOR EACH ROW\nWHEN (OLD.price IS DISTINCT FROM NEW.price)\nEXECUTE FUNCTION log_fare();',
    tests: [
      check('A new price is recorded, with the old one', async t => { await t.sql("UPDATE fares SET price = 29 WHERE route = 'Harbour – Calder'; UPDATE fares SET price = 31 WHERE route = 'Harbour – Calder'"); t.assert.equal(await changes(t), [{ route: 'Harbour – Calder', old_price: 26, new_price: 29 }, { route: 'Harbour – Calder', old_price: 29, new_price: 31 }], 'the changes') }),
      check('One update of three fares makes three records', async t => { await t.sql('UPDATE fares SET price = price + 1'); t.assert.equal((await changes(t)).map(r => r.new_price - r.old_price), [1, 1, 1], 'the differences') }),
      check('Other changes aren’t recorded', async t => { await t.sql("UPDATE fares SET note = 'Nice view'; UPDATE fares SET price = price"); t.assert.equal(await changes(t), [], 'the changes') }),
      check('The new price is saved too', async t => { await t.sql('UPDATE fares SET price = 40'); t.assert.equal(await t.sql('SELECT DISTINCT price FROM fares'), [{ price: 40 }], 'the prices') }),
    ],
    hints: ['In the function: `INSERT INTO fare_changes (route, old_price, new_price) VALUES (NEW.route, OLD.price, NEW.price);`', 'The trigger is `AFTER UPDATE ON fares FOR EACH ROW EXECUTE FUNCTION log_fare();`.', 'Between `FOR EACH ROW` and `EXECUTE`, add `WHEN (OLD.price IS DISTINCT FROM NEW.price)`.'],
    takeaway: 'A history that writes itself can’t be forgotten. Not by a new app, and not by somebody with a database tool at midnight.',
  },
}

const SPEED = 'db/5-speed.sql'
const HISTORY = 'db/6-history.sql'
const INDEXES = `-- Indexes for the questions we ask all day, and one more rule.

-- A customer looks at their own bookings.
CREATE INDEX bookings_customer ON bookings (customer_id);

-- Only one open booking per customer and trip. Also finds everyone on a trip.
CREATE UNIQUE INDEX one_open_booking ON bookings (trip_id, customer_id)
WHERE cancelled_at IS NULL;

-- The next trains on a route, already in the right order.
CREATE INDEX trips_route ON trips (origin, destination, departs_at);

-- The search over places and notes.
CREATE INDEX trips_search ON trips USING gin (search);
`
const CHANGE_LOG = `-- What a trip used to cost. It fills itself.
CREATE TABLE price_changes (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id int NOT NULL REFERENCES trips(id),
  old_price numeric(8,2) NOT NULL,
  new_price numeric(8,2) NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION log_price() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO price_changes (trip_id, old_price, new_price)
  VALUES (NEW.id, OLD.price, NEW.price);
  RETURN NEW;
END
$$;

CREATE TRIGGER trips_price
AFTER UPDATE ON trips
FOR EACH ROW
WHEN (OLD.price IS DISTINCT FROM NEW.price)
EXECUTE FUNCTION log_price();
`
/** A busy year: 5,000 trips, 2,000 customers and 6,000 bookings. New words wait in a list before they go into a gin index, so that's emptied too. */
const BUSY = `INSERT INTO customers (name, email) SELECT 'Person ' || n, n || '@post.example' FROM generate_series(1, 2000) n;
INSERT INTO trips (origin, destination, departs_at, seats, seats_left, price, notes)
  SELECT 'Town ' || n % 50, 'City ' || n % 70, now() + n * interval '1 hour', 100, 100, 20, CASE WHEN n % 1000 = 7 THEN 'Lantern festival' ELSE repeat('Bring a book, a coat and a friend. ', 5) END FROM generate_series(1, 5000) n;
INSERT INTO bookings (trip_id, customer_id, price) SELECT n % 4999 + 1, n % 1999 + 1, 20 FROM generate_series(1, 6000) n;
SELECT gin_clean_pending_list(c.oid) FROM pg_class c JOIN pg_am a ON a.oid = c.relam WHERE a.amname = 'gin' AND c.relkind = 'i';
ANALYZE;`
const fast = (name, sql, message, more) => check(name, async t => {
  await t.sql(BUSY)
  const plan = await t.plan(sql)
  if (!readsAll(plan) && !(more && more.test(plan))) return
  t.show('The plan', { columns: ['plan'], rows: plan.split('\n').map(l => [l]) })
  throw new Error(message)
})
const history = t => t.sql('SELECT trip_id, old_price, new_price FROM price_changes ORDER BY trip_id, id')
const FINALE = `${m4.build.solution[DEMO].split('\nSELECT id, origin')[0]}
-- The first train is popular, so it gets dearer. The history notices.
UPDATE trips SET price = price + 6 WHERE id = 1;

SELECT t.origin, t.destination, p.old_price, p.new_price
FROM price_changes p
JOIN trips t ON t.id = p.trip_id
ORDER BY p.id;
`

const build = {
  intro: 'Everything works with three trips. Next week there’ll be five thousand. In this last build you make it fast, close one more gap, and keep a history. Then the database is ready to open.',
  steps: [
    'In `db/5-speed.sql`, add an index for each question that’s asked all day. First: all bookings of one customer. A foreign key does **not** get an index by itself.',
    'Next: everyone with an open booking on one trip. Combine it with a rule: a customer can have only one open booking for the same trip. After cancelling, they may book again.',
    'Then: the next trips from one place to another, the first to leave first. One index can cover all three columns, so that Postgres doesn’t even have to sort.',
    'And the search. A `tsvector` needs an index of the type `gin`: `USING gin (search)`.',
    'In `db/6-history.sql`, create `price_changes` with an identity `id`, `trip_id`, `old_price`, `new_price` and `changed_at`, all required. A trigger adds a row each time the price of a trip changes, and only then.',
    'Change a price in `demo.sql`, and show the history.',
  ],
  railway: false,
  adds: { [SPEED]: '-- Indexes for the questions we ask all day, and one more rule.\n\n', [HISTORY]: '-- What a trip used to cost. It fills itself.\nCREATE TABLE price_changes (\n  \n);\n' },
  solution: { ...m4.build.solution, [SPEED]: INDEXES, [HISTORY]: CHANGE_LOG, [DEMO]: FINALE },
  checks: [
    ...works(
      fast('A customer’s bookings are found fast', 'SELECT * FROM bookings WHERE customer_id = 77', 'With 6,000 bookings, Postgres reads all of them to find those of one customer. Add an index on customer_id.'),
      fast('Everyone on a trip is found fast', 'SELECT * FROM bookings WHERE trip_id = 77 AND cancelled_at IS NULL', 'With 6,000 bookings, Postgres reads all of them to find those of one trip. The index should start with trip_id.'),
      fast('The next trips on a route are found fast', "SELECT * FROM trips WHERE origin = 'Town 7' AND destination = 'City 7' AND departs_at > now() ORDER BY departs_at LIMIT 5", 'With 5,000 trips, Postgres reads all of them to find one route. Add an index on trips that starts with the origin and the destination.'),
      fast('The search is fast', "SELECT id FROM trips WHERE search @@ websearch_to_tsquery('english', 'lantern')", 'With 5,000 trips, Postgres reads all of them for each search. Add an index with USING gin (search).'),
      check('A new price is recorded', async t => { await t.sql(`${FILLED} UPDATE trips SET price = 90 WHERE id = 1; UPDATE trips SET price = 79.5 WHERE id = 1`); t.assert.equal(await history(t), [{ trip_id: 1, old_price: 84, new_price: 90 }, { trip_id: 1, old_price: 90, new_price: 79.5 }], 'the history'); t.assert.equal(await t.sql("SELECT count(*) AS fresh FROM price_changes WHERE changed_at > now() - interval '1 minute'"), [{ fresh: 2 }], 'the changes with the right time') }),
      demoRuns,
    ),
    ...careful(
      check('Nobody books the same trip twice', async t => {
        await t.sql(`${FILLED} SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT book_seat(2, 1)`)
        await t.refuses('SELECT book_seat(1, 1)', 'Amara has two open bookings for the same trip.')
        t.assert.equal(await t.sql('SELECT seats_left FROM trips WHERE id = 1'), [{ seats_left: 1 }], 'the seats left, after the second try was refused')
      }),
      check('After cancelling, you can book again', async t => { await t.sql(`${FILLED} SELECT book_seat(1, 1); SELECT cancel_booking(1); SELECT book_seat(1, 1); SELECT cancel_booking(2); SELECT book_seat(1, 1)`); t.assert.equal(await t.sql('SELECT count(*) AS bookings, count(cancelled_at) AS cancelled FROM bookings'), [{ bookings: 3, cancelled: 2 }], 'Amara’s bookings') }),
      fast('The next trips come out in order, without sorting', "SELECT * FROM trips WHERE origin = 'Town 7' AND destination = 'City 7' AND departs_at > now() ORDER BY departs_at LIMIT 5", 'Postgres finds the trips, but then has to sort them. Add departs_at to the end of the index on the route.', /\bsort\b/i),
      fast('Your search function uses the index too', "SELECT * FROM search_trips('lantern', '{}')", 'Called through search_trips, Postgres still reads all trips. It needs the gin index, and LANGUAGE sql STABLE in db/4-extras.sql, so that it may look inside the function.', /function scan/i),
      check('No two indexes do the same job', async t => t.assert.equal(await t.sql("SELECT indrelid::regclass::text AS on_table, count(*) AS indexes FROM pg_index WHERE indrelid::regclass::text IN ('trips', 'bookings', 'customers') GROUP BY indrelid, indkey::text, pg_get_expr(indexprs, indrelid), pg_get_expr(indpred, indrelid) HAVING count(*) > 1"), [], 'the doubles')),
      check('Selling a seat isn’t a price change', async t => { await t.sql(`${FILLED} SELECT book_seat(1, 1); UPDATE trips SET notes = 'New seats.'; UPDATE trips SET price = price`); t.assert.equal(await history(t), [], 'the history') }),
      check('A change to all trips is recorded for each', async t => { await t.sql(`${FILLED} UPDATE trips SET price = price * 2`); t.assert.equal(await history(t), [{ trip_id: 1, old_price: 84, new_price: 168 }, { trip_id: 2, old_price: 26.5, new_price: 53 }, { trip_id: 3, old_price: 33, new_price: 66 }], 'the history') }),
      check('The history has no gaps', async t => { await t.sql(FILLED); for (const [columns, values] of [['trip_id, old_price', '1, 5'], ['trip_id, new_price', '1, 5'], ['old_price, new_price', '5, 6']]) await t.refuses(`INSERT INTO price_changes (${columns}) VALUES (${values})`, `A change with only ${columns.replace(', ', ' and ')} was saved.`); await t.refuses('INSERT INTO price_changes (trip_id, old_price, new_price) VALUES (99, 5, 6)', 'There’s a price change for trip 99, which doesn’t exist.') }),
    ),
    ...CLEAN(['The indexes say what they’re for', (code, files, raw) => (raw[SPEED]?.match(/^\s*--/gm) ?? []).length >= 3, 'Write a comment above each index: which question does it answer? Otherwise nobody will dare to remove it later.']),
  ],
  hints: ['The first is `CREATE INDEX bookings_customer ON bookings (customer_id);`. The rule is a partial unique index: `ON bookings (trip_id, customer_id) WHERE cancelled_at IS NULL`.', 'For the route, use one index with three columns, in this order: `(origin, destination, departs_at)`. First what you compare with `=`, then what you sort by.', 'The history works like `fare_changes` in the last stops: a function that returns `trigger`, and `CREATE TRIGGER … AFTER UPDATE ON trips FOR EACH ROW WHEN (OLD.price IS DISTINCT FROM NEW.price)`.'],
  takeaway: 'You’ve built a whole ticket office: tables that refuse nonsense, seats that sell exactly once, reports, a search, and a history. Any app in any language can sit on top of it.',
}

const TAPS = {
  setup: "create table taps (id int primary key, card text not null, gate int not null, tapped_at timestamp not null); insert into taps select n, 'C' || lpad((n * 7919 % 400)::text, 3, '0'), n % 40, timestamp '2026-03-01' + n * interval '7 seconds' from generate_series(1, 20000) n; analyze taps;",
  extraTables: { taps: { about: '20,000 taps at the gates. First rows shown', columns: [['id', 'int primary key'], ['card', 'text not null'], ['gate', 'int not null'], ['tapped_at', 'timestamp not null']], rows: [[1, 'C319', 1, '2026-03-01 00:00:07'], [2, 'C238', 2, '2026-03-01 00:00:14'], [3, 'C157', 3, '2026-03-01 00:00:21']] } },
}
const PASSES = own('passes', 'Season tickets', [['id', 'int primary key'], ['owner', 'text not null'], ['status', 'text not null']], [[1, 'Amara', 'expired'], [2, 'Amara', 'active'], [3, 'Ben', 'expired'], [4, 'Ben', 'expired'], [5, 'Chiara', 'active']])
const OLD_EMAILS = own('old_emails', 'Empty. Your trigger fills it', [['passenger_id', 'int not null'], ['email', 'text not null'], ['changed_at', 'timestamptz not null default now()']], [])
const LAST_TAP = "SELECT * FROM taps WHERE card = 'C042' ORDER BY tapped_at DESC LIMIT 1"
const SPOTTED = t => t.sql('SELECT passenger_id, email FROM old_emails ORDER BY passenger_id, changed_at')

const test = {
  questions: [
    ask('What does an index cost you?', ['Space, and a little time on every write', 'Nothing', 'Time on every read', 'It locks the table while it exists'], 'Each `INSERT` has to update every index of the table. So add the ones you need, and no more.'),
    ask('There’s an index on `email`. Which search can use it?', ['`WHERE email = \'dev@post.example\'`', '`WHERE lower(email) = \'dev@post.example\'`', '`WHERE email LIKE \'%post.example\'`', 'All of them'], 'An index is sorted by the start of the value. It can’t help if you change the value first, or don’t know how it starts.'),
    ask('What’s the difference between `EXPLAIN` and `EXPLAIN ANALYZE`?', ['`ANALYZE` really runs the query', '`ANALYZE` is more careful', '`ANALYZE` creates an index', 'There’s none'], 'So be careful with `EXPLAIN ANALYZE DELETE`.'),
    ask('A table has 12 rows and an index. The plan says `Seq Scan`. What’s wrong?', ['Nothing, that’s the fastest way here', 'The index is broken', 'The statistics are old', 'The query needs a hint'], 'Reading one small page is quicker than going through an index first.'),
    ask('Which index fits this query best?', ['`(kind, built)`', '`(built, kind)`', '`(kind)` and `(built)`', '`(name)`'], 'First the columns you compare with `=`, then the one you sort by. The rows then come out in order.', "SELECT * FROM trains\nWHERE kind = 'express'\nORDER BY built;"),
    ask('What does this make sure of?', ['Each owner has at most one active pass', 'Each owner has one pass', 'Each pass is active', 'Only active passes can be saved'], 'Only active rows are in the index, so only they have to be unique.', "CREATE UNIQUE INDEX ON passes (owner)\nWHERE status = 'active';"),
    ask('When does a normal view get new data?', ['Every time you ask it', 'When you refresh it', 'Once a day', 'When you create it again'], 'It holds no data at all. A materialized view does, and that one needs a refresh.'),
    ask('What’s `OLD` in a trigger?', ['The row before the change', 'The last trigger that ran', 'The oldest row of the table', 'The table before the change'], '`NEW` is the row after it. An `INSERT` has no `OLD`, and a `DELETE` has no `NEW`.'),
    ask('Why `IS DISTINCT FROM` instead of `<>`?', ['It also notices a change from or to `NULL`', 'It’s faster', '`<>` isn’t allowed in triggers', 'It ignores capitals'], '`NULL <> 5` is `NULL`, which counts as no. So the change would slip through.'),
    ask('An `AFTER UPDATE` trigger fails with an error. What about the update?', ['It’s undone too', 'It stays', 'Postgres tries again', 'Only the trigger’s part is lost'], 'Both belong to the same transaction.'),
    ask('`bookings.customer_id` references `customers(id)`. Is there an index on it?', ['No, you have to add one', 'Yes, always', 'Only if the table is large', 'Only on `customers(name)`'], 'The other side, `customers(id)`, has one, because it’s the primary key. People often forget this one.'),
    ask('What fits a `tsvector` column?', ['An index `USING gin`', 'A normal index', 'A unique index', 'No index works'], 'A `gin` index has an entry for each word, like the index of a book.'),
  ],
  tasks: [
    {
      name: 'The last tap', tables: [], ...TAPS,
      task: 'The gates ask all day: “When was this card tapped last?” They use `WHERE card = … ORDER BY tapped_at DESC LIMIT 1`. Create one index that answers it without reading everything, and without sorting.',
      starter: 'CREATE INDEX ',
      solution: 'CREATE INDEX taps_card_time ON taps (card, tapped_at);',
      tests: [
        check('Postgres doesn’t read the whole table', async t => t.assert.ok(!readsAll(await t.plan(LAST_TAP)), 'The plan says Seq Scan. The index should start with the column that’s compared with =.')),
        check('Postgres doesn’t have to sort', async t => t.assert.ok(!/\bsort\b/i.test(await t.plan(LAST_TAP)), 'The plan has a Sort. Add the column you sort by to the end of the index.')),
        check('It’s one index', async t => t.assert.equal(await t.sql("SELECT count(*) AS indexes FROM pg_indexes WHERE tablename = 'taps'"), [{ indexes: 2 }], 'the indexes, with the one of the primary key')),
      ],
    },
    {
      name: 'One active pass each', tables: [], ...PASSES,
      task: 'Make sure that each `owner` has at most one pass with the `status` `active`. Any number of others is fine.',
      starter: 'CREATE ',
      solution: "CREATE UNIQUE INDEX one_active_pass ON passes (owner) WHERE status = 'active';",
      tests: [
        check('A second active pass is refused', async t => { await t.refuses("INSERT INTO passes VALUES (6, 'Amara', 'active')", 'Amara has two active passes.'); await t.refuses("UPDATE passes SET status = 'active' WHERE id = 1", 'Amara has two active passes.') }),
        check('The first one is fine', async t => { await t.sql("INSERT INTO passes VALUES (6, 'Ben', 'active')") }),
        check('Old passes can pile up', async t => { await t.sql("INSERT INTO passes VALUES (6, 'Amara', 'expired'), (7, 'Amara', 'expired'), (8, 'Chiara', 'paused'), (9, 'Chiara', 'paused')") }),
      ],
    },
    {
      name: 'Who’s on board', tables: ['trips', 'trains', 'tickets'],
      task: 'Create the view `trip_load` with a row for **every** trip: the trip’s `id`, the name of the train as `train`, the number of `tickets`, and `seats_free`, which is the train’s capacity without the tickets.',
      starter: 'CREATE VIEW trip_load AS\n',
      solution: 'CREATE VIEW trip_load AS SELECT t.id, n.name AS train, COUNT(k.id) AS tickets, n.capacity - COUNT(k.id) AS seats_free FROM trips t JOIN trains n ON n.id = t.train_id LEFT JOIN tickets k ON k.trip_id = t.id GROUP BY t.id, n.id;',
      tests: [
        check('The numbers are right', async t => t.assert.equal(await t.sql('SELECT id, train, tickets, seats_free FROM trip_load WHERE id IN (101, 104) ORDER BY id'), [{ id: 101, train: 'Kestrel', tickets: 3, seats_free: 417 }, { id: 104, train: 'Wren', tickets: 1, seats_free: 119 }], 'trips 101 and 104')),
        check('An empty trip is there too', async t => t.assert.equal(await t.sql('SELECT id, tickets, seats_free FROM trip_load WHERE id = 115'), [{ id: 115, tickets: 0, seats_free: 240 }], 'trip 115')),
        check('It follows every sale', async t => { await t.sql("INSERT INTO tickets VALUES (25, 115, 2, 'standard', 20)"); t.assert.equal(await t.sql('SELECT tickets, seats_free FROM trip_load WHERE id = 115'), [{ tickets: 1, seats_free: 239 }], 'trip 115, after a sale') }),
      ],
    },
    {
      name: 'The address before', tables: ['passengers'], ...OLD_EMAILS,
      task: 'Each time a passenger’s `email` changes, a trigger should save the one they had before in `old_emails`, with their id as `passenger_id`. If they had none, or it’s still the same, it saves nothing.',
      starter: 'CREATE FUNCTION keep_email() RETURNS trigger\nLANGUAGE plpgsql AS $$\nBEGIN\n  \nEND\n$$;\n\nCREATE TRIGGER ',
      solution: 'CREATE FUNCTION keep_email() RETURNS trigger\nLANGUAGE plpgsql AS $$\nBEGIN\n  INSERT INTO old_emails (passenger_id, email) VALUES (OLD.id, OLD.email);\n  RETURN NEW;\nEND\n$$;\n\nCREATE TRIGGER passengers_email AFTER UPDATE ON passengers FOR EACH ROW\nWHEN (OLD.email IS NOT NULL AND OLD.email IS DISTINCT FROM NEW.email)\nEXECUTE FUNCTION keep_email();',
      tests: [
        check('The old address is kept', async t => { await t.sql("UPDATE passengers SET email = 'amara@new.example' WHERE id = 1"); t.assert.equal(await SPOTTED(t), [{ passenger_id: 1, email: 'amara@post.example' }], 'the old addresses') }),
        check('Also when they remove it', async t => { await t.sql('UPDATE passengers SET email = NULL WHERE id = 2'); t.assert.equal(await SPOTTED(t), [{ passenger_id: 2, email: 'ben@post.example' }], 'the old addresses') }),
        check('A first address leaves nothing behind', async t => { await t.sql("UPDATE passengers SET email = 'chiara@post.example' WHERE id = 3"); t.assert.equal(await SPOTTED(t), [], 'the old addresses') }),
        check('Other changes don’t count', async t => { await t.sql("UPDATE passengers SET tier = 'gold'"); t.assert.equal(await SPOTTED(t), [], 'the old addresses') }),
      ],
    },
  ],
}

export default { lessons, build, test }
