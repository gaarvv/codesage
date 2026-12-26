// Module 1: tables that refuse bad data.
import { ask, careful, works } from '../../checks.js'
import { film, watch } from '../../film.js'
import { check, own, rowsOf } from '../sql/parts.js'
import { CLEAN, DEMO, demoRuns, FILLED, refuses, SCHEMA } from './parts.js'

/** The stops of this module check a table by trying to put things in. */
const accepts = (t, sql, message) => t.sql(sql).catch(e => { throw new Error(`${message} Postgres said: ${e.message}`) })
const typeOf = async (t, table, column) => (await t.sql(`SELECT data_type AS type, numeric_scale AS scale, is_identity AS identity, is_nullable AS empty FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '${table}' AND column_name = '${column}'`))[0]

const CARRIAGES = [[1, 1, 1], [2, 1, 2], [3, 9, 1]].map(([id, train_id, number]) => ({ key: id, id, train_id, number }))
const lessons = {
  'pg-keys': {
    mode: 'write', tables: ['tickets', 'trips'],
    story: 'Seat 12A was sold to a ticket that doesn’t exist. And to two others that do. The seat plan needs rules.',
    learn: [
      '`REFERENCES trains(id)` is a **foreign key**. The value must exist in the other table, now and later.',
      'So Postgres also refuses to delete a train that others point to. With `ON DELETE CASCADE`, it deletes them along with it. Use that only for parts that make no sense on their own.',
      '`UNIQUE (train_id, number)` is about both columns together: each number once **per train**.',
      'Table rules like this one go on a line of their own, after the columns.',
    ],
    example: 'CREATE TABLE carriages (\n  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  train_id int NOT NULL REFERENCES trains(id) ON DELETE CASCADE,\n  number int NOT NULL,\n  UNIQUE (train_id, number)\n);',
    visual: film('carriages', ['id', 'train_id', 'number'], CARRIAGES)
      .step([1, 2, 3, 4], 'Three carriages. Two belong to train 1, and one to train 9.')
      .step([3], 'One more, for train 77? There’s no such train, so `REFERENCES` refuses it.', ({ rows }) => ({ rows: [...rows, { key: 'x', id: 4, train_id: 77, number: 1 }], bad: ['x'], hot: ['train_id'] }))
      .step([5], 'Number 1 may be there twice, but not twice on train 1. `UNIQUE` refuses this one.', { rows: [...CARRIAGES, { key: 'y', id: 5, train_id: 1, number: 1 }], bad: ['y'], hot: ['train_id', 'number'] })
      .step([3], 'Train 9 is sold. `ON DELETE CASCADE` takes its carriage along.', { rows: CARRIAGES.slice(0, 2) })
      .done({ check: "INSERT INTO trains VALUES (9, 'Lark', 'local', 100, 90, 2015); INSERT INTO carriages (train_id, number) VALUES (1, 1), (1, 2), (9, 1); DELETE FROM trains WHERE id = 9; SELECT * FROM carriages ORDER BY id" }),
    task: 'Create `seat_plan` with: `id`, an identity primary key. `ticket_id`, a required int that references `tickets(id)`, and goes away with its ticket. `trip_id`, a required int that references `trips(id)`. `seat`, required text. Each seat can be given away only once per trip.',
    starter: 'CREATE TABLE seat_plan (\n  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  \n);\n',
    solution: 'CREATE TABLE seat_plan (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ticket_id int NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, trip_id int NOT NULL REFERENCES trips(id), seat text NOT NULL, UNIQUE (trip_id, seat));',
    tests: [
      check('A seat can be given to a ticket', t => accepts(t, "INSERT INTO seat_plan (ticket_id, trip_id, seat) VALUES (1, 101, '12A'), (2, 101, '12B')", 'Two different seats were refused.')),
      check('A ticket that doesn’t exist is refused', t => t.refuses("INSERT INTO seat_plan (ticket_id, trip_id, seat) VALUES (999, 101, '12A')", 'Ticket 999 doesn’t exist, but got a seat. Make `ticket_id` reference tickets(id).')),
      check('A trip that doesn’t exist is refused', t => t.refuses("INSERT INTO seat_plan (ticket_id, trip_id, seat) VALUES (1, 999, '12A')", 'Trip 999 doesn’t exist, but got a seat. Make `trip_id` reference trips(id).')),
      check('A seat is given away once per trip', async t => {
        await accepts(t, "INSERT INTO seat_plan (ticket_id, trip_id, seat) VALUES (1, 101, '12A'), (4, 102, '12A')", 'Seat 12A on two different trips was refused, but that’s fine.')
        await t.refuses("INSERT INTO seat_plan (ticket_id, trip_id, seat) VALUES (2, 101, '12A')", 'Seat 12A was given away twice on trip 101. Add a UNIQUE rule about both columns.')
      }),
      check('The seat is free again when the ticket goes', async t => {
        await t.sql("INSERT INTO seat_plan (ticket_id, trip_id, seat) VALUES (1, 101, '12A')")
        await accepts(t, 'DELETE FROM tickets WHERE id = 1', 'The ticket couldn’t be deleted.')
        t.assert.equal(await t.sql('SELECT count(*)::int AS n FROM seat_plan'), [{ n: 0 }], 'what’s left')
      }),
      check('Nothing important may be missing', async t => {
        await t.refuses("INSERT INTO seat_plan (trip_id, seat) VALUES (101, '12A')", 'A seat without a ticket was saved. `ticket_id` should be NOT NULL.')
        await t.refuses("INSERT INTO seat_plan (ticket_id, seat) VALUES (1, '12A')", 'A seat without a trip was saved. `trip_id` should be NOT NULL.')
        await t.refuses('INSERT INTO seat_plan (ticket_id, trip_id) VALUES (1, 101)', 'A row without a seat was saved. `seat` should be NOT NULL.')
      }),
    ],
    hints: ['Write one line per column, as in the example. The ticket needs `ON DELETE CASCADE` at the end, the trip doesn’t.', '`ticket_id int NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,`', 'After the columns, add `UNIQUE (trip_id, seat)`.'],
    takeaway: 'A foreign key is a promise that holds for years: this id always leads somewhere.',
  },

  'pg-types': {
    mode: 'write', tables: [],
    story: 'At the end of the day, the till says 0.30000000000000004. The accountant is not amused.',
    learn: [
      'Use `numeric(10,2)` for money: up to 10 digits, 2 of them after the point, and always exact. `real` and `double precision` only come close.',
      '`timestamptz` is a moment in the world, whatever the clock on the wall says. `date` is a day without a time. Plain `timestamp` doesn’t know its time zone, so avoid it for things that happen.',
      '`text` is right for all text. If the length matters, or only some words are allowed, add a `CHECK`: `CHECK (class IN (\'first\', \'standard\'))`.',
      '`int` ends at about 2 billion. For ids of things that pile up fast, take `bigint`.',
    ],
    example: "SELECT\n  0.1::double precision * 3 AS as_double,\n  0.1::numeric * 3 AS as_numeric,\n  '2026-03-02 08:00+01'::timestamptz\n    = '2026-03-02 07:00+00'::timestamptz AS same_moment;",
    visual: watch(
      [[1], 'Three times 10 cents should be 30 cents.', {}],
      [[2], '`double precision` can’t store 0.1 exactly, just like you can’t write 1/3 as a decimal. The error shows after a while.', { as_double: '0.30000000000000004' }],
      [[3], '`numeric` calculates like you do on paper. That’s why money belongs in it.', { as_numeric: '0.3' }],
      [[4, 5], '8:00 in Paris and 7:00 in London are the same moment. `timestamptz` knows that.', { same_moment: 'true' }],
    ),
    task: 'Create `payments` with: `id`, an identity primary key that will never run out. `amount`, required money with 2 decimals, always above 0. `method`, required, one of `card`, `cash` or `voucher`. `paid_at`, a required moment that defaults to `now()`. `travel_day`, a required day.',
    starter: 'CREATE TABLE payments (\n  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  \n);\n',
    solution: "CREATE TABLE payments (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, amount numeric(10,2) NOT NULL CHECK (amount > 0), method text NOT NULL CHECK (method IN ('card', 'cash', 'voucher')), paid_at timestamptz NOT NULL DEFAULT now(), travel_day date NOT NULL);",
    tests: [
      check('A payment can be saved', t => accepts(t, "INSERT INTO payments (amount, method, travel_day) VALUES (84.50, 'card', '2026-03-02')", 'A good payment was refused.')),
      check('Money is exact', async t => {
        await accepts(t, "INSERT INTO payments (amount, method, travel_day) VALUES (0.10, 'cash', '2026-03-02'), (0.20, 'cash', '2026-03-02')", 'Two small payments were refused.')
        const type = await typeOf(t, 'payments', 'amount')
        t.assert.ok(type.type === 'numeric' && type.scale === 2, `The amount is stored as ${type.type}${type.scale === null ? '' : ` with ${type.scale} decimals`}. Use numeric with 2 decimals.`)
      }),
      check('An amount of 0 is refused', t => t.refuses("INSERT INTO payments (amount, method, travel_day) VALUES (0, 'cash', '2026-03-02')", 'A payment of 0 was saved. Add a CHECK to the amount.')),
      check('Only three ways to pay', async t => {
        await accepts(t, "INSERT INTO payments (amount, method, travel_day) VALUES (1, 'card', '2026-03-02'), (1, 'cash', '2026-03-02'), (1, 'voucher', '2026-03-02')", 'One of card, cash and voucher was refused.')
        await t.refuses("INSERT INTO payments (amount, method, travel_day) VALUES (1, 'shells', '2026-03-02')", 'Somebody paid with shells. Add a CHECK to the method.')
      }),
      check('The moment is the same everywhere', async t => {
        await t.sql("INSERT INTO payments (amount, method, travel_day, paid_at) VALUES (1, 'card', '2026-03-02', '2026-03-02 08:00+01')")
        t.assert.equal(await t.sql("SELECT paid_at = '2026-03-02 07:00+00'::timestamptz AS same, pg_typeof(paid_at)::text AS type FROM payments"), [{ same: true, type: 'timestamp with time zone' }], 'the moment')
      }),
      check('The day is only a day', async t => t.assert.equal((await typeOf(t, 'payments', 'travel_day')).type, 'date', 'the type of travel_day')),
      check('Nothing may be missing', async t => {
        await t.refuses("INSERT INTO payments (method, travel_day) VALUES ('card', '2026-03-02')", 'A payment without an amount was saved.')
        await t.refuses("INSERT INTO payments (amount, travel_day) VALUES (1, '2026-03-02')", 'A payment without a method was saved.')
        await t.refuses("INSERT INTO payments (amount, method) VALUES (1, 'card')", 'A payment without a travel day was saved.')
      }),
    ],
    hints: ['The money is `numeric(10,2) NOT NULL CHECK (amount > 0)`.', 'The method is `text NOT NULL CHECK (method IN (\'card\', \'cash\', \'voucher\'))`.', 'A moment is `timestamptz NOT NULL DEFAULT now()`, and a day is `date NOT NULL`.'],
    takeaway: 'Choosing the type is the first rule you give a column, and the one that’s hardest to change later.',
  },

  'pg-alter': {
    mode: 'write', tables: ['stations'],
    story: 'The app is live, and now every station needs a region. You can’t start over: the table is in use, with real rows in it.',
    learn: [
      '`ALTER TABLE … ADD COLUMN …` adds a column. The rows that exist get `NULL`, or the `DEFAULT` if there is one.',
      'A column that’s `NOT NULL` without a default can’t be added to a table with rows. So take three steps: add it, fill it, and then make it required.',
      '`ADD CONSTRAINT name CHECK (…)` adds a rule. Postgres first checks that all existing rows follow it.',
      'Teams keep such changes in numbered files, called **migrations**. Everyone runs them in the same order. Once a file has run somewhere, nobody edits it. You write the next one.',
    ],
    example: "ALTER TABLE trains ADD COLUMN depot text;\nUPDATE trains SET depot = 'North Yard' WHERE kind = 'express';\nUPDATE trains SET depot = 'Quay Shed' WHERE depot IS NULL;\nALTER TABLE trains ALTER COLUMN depot SET NOT NULL;",
    visual: film('trains', ['id', 'name', 'kind'], rowsOf('trains', [1, 2, 3, 4, 5]))
      .step([1], 'The new column is there at once, but it’s empty.', ({ rows }) => ({ cols: ['id', 'name', 'kind', 'depot'], other: ['depot'], rows: rows.map(r => ({ ...r, depot: null })) }))
      .step([2], 'Fill it for the first group…', ({ rows }) => ({ other: ['depot'], rows: rows.map(r => (r.kind === 'express' ? { ...r, depot: 'North Yard' } : r)), fresh: rows.filter(r => r.kind === 'express').map(r => r.key) }))
      .step([3], '…and for all the others. Now no row is empty.', ({ rows }) => ({ other: ['depot'], rows: rows.map(r => ({ ...r, depot: r.depot ?? 'Quay Shed' })), fresh: rows.filter(r => !r.depot).map(r => r.key) }))
      .step([4], 'Only now can you make it required. From here on, nobody can forget it.', { hot: ['depot'] })
      .done({ only: { trains: [1, 2, 3, 4, 5] }, check: 'SELECT id, name, kind, depot FROM trains ORDER BY id' }),
    task: 'Give `stations` a required text column `region`. Stations in `Port Ellis` are on the `coast`, all others are `inland`, and no other value is allowed. Also add `open`, a required boolean that’s `true` unless someone says otherwise.',
    starter: '-- Add, fill, then make it a rule\nALTER TABLE stations ADD COLUMN region text;\n',
    solution: "ALTER TABLE stations ADD COLUMN region text; UPDATE stations SET region = CASE WHEN city = 'Port Ellis' THEN 'coast' ELSE 'inland' END; ALTER TABLE stations ALTER COLUMN region SET NOT NULL; ALTER TABLE stations ADD CONSTRAINT stations_region CHECK (region IN ('coast', 'inland')); ALTER TABLE stations ADD COLUMN open boolean NOT NULL DEFAULT true;",
    tests: [
      check('Every station has the right region', async t => t.assert.equal(await t.sql('SELECT id, region FROM stations ORDER BY id'), [1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ id, region: id <= 2 ? 'coast' : 'inland' })), 'the regions')),
      check('All stations are open', async t => t.assert.equal(await t.sql('SELECT count(*)::int AS n FROM stations WHERE open'), [{ n: 8 }], 'the number of open stations')),
      check('A new station is open by default', async t => {
        await accepts(t, "INSERT INTO stations (id, name, city, zone, platforms, region) VALUES (9, 'Old Quay', 'Port Ellis', 2, 3, 'coast')", 'A good station was refused.')
        t.assert.equal(await t.sql('SELECT open FROM stations WHERE id = 9'), [{ open: true }], 'the new station')
      }),
      check('A station without a region is refused', t => t.refuses("INSERT INTO stations (id, name, city, zone, platforms) VALUES (9, 'Old Quay', 'Port Ellis', 2, 3)", 'A station without a region was saved. Make the column NOT NULL once it’s filled.')),
      check('Other regions are refused', t => t.refuses("INSERT INTO stations (id, name, city, zone, platforms, region) VALUES (9, 'Old Quay', 'Port Ellis', 2, 3, 'moon')", 'A station on the moon was saved. Add a CHECK for the region.')),
    ],
    hints: ['Fill the column with two `UPDATE` statements, like the example, or with one and a `CASE`.', 'Then `ALTER TABLE stations ALTER COLUMN region SET NOT NULL;` and `ALTER TABLE stations ADD CONSTRAINT stations_region CHECK (region IN (\'coast\', \'inland\'));`', 'The other column has a default, so it takes one step: `ALTER TABLE stations ADD COLUMN open boolean NOT NULL DEFAULT true;`'],
    takeaway: 'Add, fill, then require. This order works on a table with a billion rows, while people are using it.',
  },
}

const TABLES = `-- The trips we sell, and the people who buy them.
CREATE TABLE trips (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  origin text NOT NULL,
  destination text NOT NULL,
  departs_at timestamptz NOT NULL,
  seats int NOT NULL CHECK (seats > 0),
  seats_left int NOT NULL CHECK (seats_left >= 0),
  price numeric(8,2) NOT NULL CHECK (price >= 0),
  CHECK (origin <> destination),
  CHECK (seats_left <= seats)
);

CREATE TABLE customers (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (trim(name) <> ''),
  email text NOT NULL,
  tier text NOT NULL DEFAULT 'standard' CHECK (tier IN ('standard', 'silver', 'gold')),
  joined_at timestamptz NOT NULL DEFAULT now()
);

-- Ada@post.example and ada@post.example are the same person.
CREATE UNIQUE INDEX customers_email ON customers (lower(email));
`
const SAMPLE = `-- Some data to try things out with. It isn’t part of the database itself.
INSERT INTO trips (origin, destination, departs_at, seats, seats_left, price)
VALUES
  ('Harbour Gate', 'Northam Central', now() + interval '1 day', 3, 3, 84),
  ('Harbour Gate', 'Lakeside', now() + interval '2 days', 40, 40, 26.50),
  ('Northam Central', 'Westry Park', now() + interval '3 days', 60, 60, 33);

INSERT INTO customers (name, email)
VALUES
  ('Amara Osei', 'amara@post.example'),
  ('Ben Whitlock', 'ben@post.example');

SELECT id, origin, destination, seats_left, price
FROM trips
ORDER BY departs_at;
`

const TRIP = (part = {}) => {
  const row = { origin: "'Mill Lane'", destination: "'Lakeside'", departs_at: "'2030-03-02 08:00+00'", seats: 50, seats_left: 50, price: 12, ...part }
  const names = Object.keys(row).filter(k => row[k] !== undefined)
  return `INSERT INTO trips (${names.join(', ')}) VALUES (${names.map(k => row[k]).join(', ')})`
}
const PERSON = (name, email, tier) => `INSERT INTO customers (name, email${tier ? ', tier' : ''}) VALUES (${name}, ${email}${tier ? `, ${tier}` : ''})`

const build = {
  intro: 'You’re opening a ticket office, and it starts with an empty database. Today you create the first two tables. Whoever writes the app later, these tables will refuse everything that makes no sense.',
  steps: [
    'Write everything into `db/1-tables.sql`. The files in `db/` run in the order of their number, and together they are your database.',
    'Create `trips` with an identity `id`, and these required columns: `origin` and `destination` (text, never the same), `departs_at` (a moment in time), `seats` (at least 1), `seats_left` (never below 0, never more than `seats`) and `price` (exact, 2 decimals, not negative).',
    'Create `customers` with an identity `id`, a required `name` that isn’t blank, a required `email`, a `tier` that’s `standard`, `silver` or `gold`, and `joined_at`. A new customer is `standard` and joined right now, unless you say otherwise.',
    'Each email belongs to one customer, and `Ada@post.example` is the same address as `ada@post.example`.',
    '`demo.sql` has some data to try things out. Open it to see what it returns.',
  ],
  railway: false,
  adds: { [SCHEMA]: '-- The trips we sell, and the people who buy them.\nCREATE TABLE trips (\n  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  \n);\n', [DEMO]: SAMPLE },
  solution: { [SCHEMA]: TABLES, [DEMO]: SAMPLE },
  checks: [
    ...works(
      check('A trip can be saved', async t => { await t.sql(TRIP()); t.assert.equal(await t.sql('SELECT id, origin, destination, seats, seats_left, price FROM trips'), [{ id: 1, origin: 'Mill Lane', destination: 'Lakeside', seats: 50, seats_left: 50, price: 12 }], 'the trip') }),
      check('A customer can be saved', async t => { await t.sql(PERSON("'Ada Byron'", "'ada@post.example'")); t.assert.equal(await t.sql('SELECT id, name, email FROM customers'), [{ id: 1, name: 'Ada Byron', email: 'ada@post.example' }], 'the customer') }),
      check('A new customer is standard, and joined just now', async t => { await t.sql(PERSON("'Ada Byron'", "'ada@post.example'")); t.assert.equal(await t.sql("SELECT tier, joined_at > now() - interval '1 minute' AS fresh FROM customers"), [{ tier: 'standard', fresh: true }], 'the customer') }),
      check('The price is exact, with 2 decimals', async t => { const type = await typeOf(t, 'trips', 'price'); t.assert.ok(type, 'There’s no column called price.'); t.assert.ok(type.type === 'numeric' && type.scale === 2, `The price is stored as ${type.type}. Use numeric with 2 decimals.`) }),
      check('Times know their time zone', async t => { for (const [table, column] of [['trips', 'departs_at'], ['customers', 'joined_at']]) t.assert.equal((await typeOf(t, table, column))?.type, 'timestamp with time zone', `the type of ${table}.${column}`) }),
      demoRuns,
    ),
    ...careful(
      refuses('A trip needs two different stations', TRIP({ destination: "'Mill Lane'" }), 'A trip from Mill Lane to Mill Lane was saved.', { good: TRIP() }),
      refuses('There are no trips without seats', TRIP({ seats: 0, seats_left: 0 }), 'A trip with 0 seats was saved.', { good: TRIP({ seats: 1, seats_left: 0 }) }),
      refuses('You can’t sell more seats than there are', TRIP({ seats_left: -1 }), 'A trip has -1 seats left.', { good: TRIP({ seats_left: 0 }) }),
      refuses('There can’t be more seats left than there are', TRIP({ seats_left: 51 }), 'A trip with 50 seats has 51 left.', { good: TRIP() }),
      refuses('A price can’t be negative', TRIP({ price: -1 }), 'A trip that costs -1 was saved.', { good: TRIP({ price: 0 }) }),
      check('Nothing may be missing from a trip', async t => { await t.sql(TRIP()); for (const c of ['origin', 'destination', 'departs_at', 'seats', 'seats_left', 'price']) await t.refuses(TRIP({ [c]: undefined }), `A trip without ${c} was saved.`) }),
      refuses('An email belongs to one customer, however it’s written', PERSON("'Ada B.'", "'ADA@post.example'"), 'ada@post.example and ADA@post.example are two customers now.', { good: PERSON("'Ada Byron'", "'ada@post.example'") }),
      check('Customers have a name and an email', async t => { await t.sql(FILLED); await t.refuses(PERSON("'  '", "'x@post.example'"), 'A customer with a blank name was saved.'); await t.refuses(PERSON('NULL', "'x@post.example'"), 'A customer without a name was saved.'); await t.refuses(PERSON("'Ada'", 'NULL'), 'A customer without an email was saved.') }),
      refuses('Only the three tiers', PERSON("'Ada Byron'", "'ada@post.example'", "'emperor'"), 'A customer is an emperor now.', { good: PERSON("'Bo Rask'", "'bo@post.example'", "'gold'") }),
    ),
    ...CLEAN(['Ids come from the database', code => (code.match(/generated\s+(always|by default)\s+as\s+identity/gi) ?? []).length >= 2, 'Use `GENERATED ALWAYS AS IDENTITY` for the ids, so that nobody has to invent numbers.']),
  ],
  hints: ['Write one column on each line: name, type, `NOT NULL`, then a `CHECK` if it has a rule. Check often: the messages tell you which rule is missing.', 'Rules about two columns go on a line of their own: `CHECK (origin <> destination)`, `CHECK (seats_left <= seats)`. A name that isn’t blank is `CHECK (trim(name) <> \'\')`.', 'For the email, make a unique index on the small letters: `CREATE UNIQUE INDEX customers_email ON customers (lower(email));`'],
  takeaway: 'Two tables, and about twenty ways to get them wrong that Postgres now refuses. Every app that ever connects gets this for free.',
}

const LOST = own('found_items', 'What people left on trains', [['id', 'int primary key'], ['what', 'text not null'], ['train_id', 'int not null']], [[1, 'Umbrella', 1], [2, 'Left shoe', 3], [3, 'Tuba', 3]])

const test = {
  questions: [
    ask('Which type is right for a price?', ['`numeric(8,2)`', '`real`', '`double precision`', '`text`'], '`real` and `double precision` can’t store 0.1 exactly, and small errors add up.'),
    ask('What does `REFERENCES trains(id)` do?', ['The value must exist in `trains`', 'It copies the train', 'It makes the column faster', 'It creates the train if it’s missing'], 'It also stops anyone from deleting a train that’s still in use.'),
    ask('A table has `UNIQUE (trip_id, seat)`. Which pair is refused?', ['`(101, \'12A\')` and `(101, \'12A\')`', '`(101, \'12A\')` and `(102, \'12A\')`', '`(101, \'12A\')` and `(101, \'12B\')`', 'All of them'], 'The rule is about both columns together.'),
    ask('Why does this fail on a table with rows?', ['The rows that exist would have no value', '`ADD COLUMN` needs a new table', '`text` can’t be `NOT NULL`', 'It doesn’t fail'], 'Add the column first, fill it, then `SET NOT NULL`. Or give it a `DEFAULT`.', 'ALTER TABLE stations\nADD COLUMN region text NOT NULL;'),
    ask('A migration has already run on the live database, and you find a mistake in it. What do you do?', ['Write a new migration that fixes it', 'Edit the file', 'Delete the file', 'Run it again'], 'The live database won’t run the old file again, so an edit would never arrive there.'),
    ask('What’s the best type for “when was this booked”?', ['`timestamptz`', '`timestamp`', '`date`', '`text`'], 'It’s a moment in the world. `timestamptz` keeps it right in every time zone.'),
    ask('What does `ON DELETE CASCADE` mean?', ['When the parent is deleted, these rows go too', 'Deleting is forbidden', 'The value becomes `NULL`', 'The parent is deleted when the last child goes'], 'Good for parts, like the lines of an order. Dangerous for things that matter on their own.'),
    ask('Does `CHECK (severity > 0)` refuse `NULL`?', ['No, you need `NOT NULL` too', 'Yes', 'Only in new tables', 'Only for numbers'], 'A check only refuses what’s clearly false, and `NULL > 0` is unknown.'),
    ask('What does `RETURNING id` do after an `INSERT`?', ['It hands back the id of the new row', 'It undoes the insert', 'It returns the last id of the table', 'It checks the id'], 'Without a second query, and without the risk that someone else added a row in between.'),
    ask('What does `GENERATED ALWAYS AS IDENTITY` give you?', ['A new number for each row, from the database', 'The id of the user', 'A random text', 'A copy of the primary key'], 'Two people adding rows at the same moment never get the same number.'),
    ask('The app checks that an email is unique before saving. Why also have a unique index?', ['Two people can sign up at the same moment', 'The app is slower', 'Postgres requires it', 'It isn’t needed'], 'Both checks say “free”, and then both save. Only the database sees both.'),
  ],
  tasks: [
    {
      name: 'The lost property office', tables: ['stations'],
      task: 'Create `lost_items` with: `id`, an identity primary key. `station_id`, a required int that references `stations(id)`. `what`, required text. `found_on`, a required day that defaults to `current_date`. `state`, required, `waiting` by default, and only `waiting`, `returned` or `sold`.',
      starter: 'CREATE TABLE lost_items (\n  \n);\n',
      solution: "CREATE TABLE lost_items (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, station_id int NOT NULL REFERENCES stations(id), what text NOT NULL, found_on date NOT NULL DEFAULT current_date, state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'returned', 'sold')));",
      tests: [
        check('An item can be saved, with its defaults', async t => { await t.sql("INSERT INTO lost_items (station_id, what) VALUES (1, 'Tuba')"); t.assert.equal(await t.sql('SELECT id, state, found_on = current_date AS today FROM lost_items'), [{ id: 1, state: 'waiting', today: true }], 'the item') }),
        check('Unknown stations are refused', t => t.refuses("INSERT INTO lost_items (station_id, what) VALUES (99, 'Tuba')", 'Station 99 doesn’t exist, but the item was saved.')),
        check('Unknown states are refused', t => t.refuses("INSERT INTO lost_items (station_id, what, state) VALUES (1, 'Tuba', 'eaten')", 'An item can be eaten now.')),
        check('Nothing may be missing', async t => { await t.refuses('INSERT INTO lost_items (station_id) VALUES (1)', 'An item without a name was saved.'); await t.refuses("INSERT INTO lost_items (what) VALUES ('Tuba')", 'An item without a station was saved.'); await t.refuses("INSERT INTO lost_items (station_id, what, state) VALUES (1, 'Tuba', NULL)", 'An item without a state was saved.') }),
      ],
    },
    {
      name: 'Platforms with numbers', tables: ['stations'],
      task: 'Create `platforms` with `station_id`, a required int that references `stations(id)`, `number`, a required int above 0, and `length_m`, a required int above 0. A station can’t have the same number twice. If a station is deleted, its platforms go too.',
      starter: 'CREATE TABLE platforms (\n  \n);\n',
      solution: 'CREATE TABLE platforms (station_id int NOT NULL REFERENCES stations(id) ON DELETE CASCADE, number int NOT NULL CHECK (number > 0), length_m int NOT NULL CHECK (length_m > 0), PRIMARY KEY (station_id, number));',
      tests: [
        check('Two stations can both have a platform 1', async t => { await t.sql('INSERT INTO platforms (station_id, number, length_m) VALUES (1, 1, 200), (2, 1, 180), (1, 2, 200)') }),
        check('One station can’t', async t => { await t.sql('INSERT INTO platforms (station_id, number, length_m) VALUES (1, 1, 200)'); await t.refuses('INSERT INTO platforms (station_id, number, length_m) VALUES (1, 1, 150)', 'Station 1 has two platforms with the number 1.') }),
        check('The numbers make sense', async t => { await t.refuses('INSERT INTO platforms (station_id, number, length_m) VALUES (1, 0, 200)', 'There’s a platform 0.'); await t.refuses('INSERT INTO platforms (station_id, number, length_m) VALUES (1, 1, 0)', 'A platform is 0 metres long.'); await t.refuses('INSERT INTO platforms (station_id, number, length_m) VALUES (99, 1, 200)', 'Station 99 doesn’t exist, but has a platform.') }),
        check('A closed station takes its platforms along', async t => { await t.sql("INSERT INTO stations VALUES (9, 'Old Quay', 'Port Ellis', 2, 3); INSERT INTO platforms (station_id, number, length_m) VALUES (9, 1, 200), (1, 1, 200); DELETE FROM stations WHERE id = 9"); t.assert.equal(await t.sql('SELECT station_id FROM platforms'), [{ station_id: 1 }], 'what’s left') }),
      ],
    },
    {
      name: 'A code for each find', tables: ['trains'], ...LOST,
      task: 'Give `found_items` a required text column `code`. The rows that are there get `F-` and their id, like `F-1`. No two items may ever have the same code. In SQL, `||` joins texts.',
      starter: 'ALTER TABLE found_items ',
      solution: "ALTER TABLE found_items ADD COLUMN code text; UPDATE found_items SET code = 'F-' || id; ALTER TABLE found_items ALTER COLUMN code SET NOT NULL; ALTER TABLE found_items ADD CONSTRAINT found_items_code UNIQUE (code);",
      tests: [
        check('The old rows have their code', async t => t.assert.equal(await t.sql('SELECT id, code FROM found_items ORDER BY id'), [{ id: 1, code: 'F-1' }, { id: 2, code: 'F-2' }, { id: 3, code: 'F-3' }], 'the codes')),
        check('A new item needs one', async t => { await t.sql("INSERT INTO found_items (id, what, train_id, code) VALUES (4, 'Kite', 1, 'F-4')"); await t.refuses("INSERT INTO found_items (id, what, train_id) VALUES (5, 'Kite', 1)", 'An item without a code was saved.') }),
        check('Codes don’t repeat', t => t.refuses("INSERT INTO found_items (id, what, train_id, code) VALUES (4, 'Kite', 1, 'F-1')", 'Two items have the code F-1.')),
      ],
    },
    {
      name: 'Dearer, and show me', tables: ['tickets'],
      task: 'Add 10 percent to the `price` of all `first` class tickets that cost less than 80, rounded to 2 decimals. In the same statement, return their `id` and new `price`.',
      starter: 'UPDATE tickets\n',
      solution: "UPDATE tickets SET price = ROUND(price * 1.1, 2) WHERE class = 'first' AND price < 80 RETURNING id, price",
      tests: [
        check('It returns the right tickets', async t => { t.assert.equal(t.returned.map(r => [r.id, r.price]).sort((a, b) => a[0] - b[0]), [[10, 78.1], [16, 63.8], [18, 78.1], [23, 78.1]], 'the tickets'); t.assert.equal(Object.keys(t.returned[0]), ['id', 'price'], 'the columns') }),
        check('The table has the new prices', async t => t.assert.equal((await t.sql('SELECT sum(price) AS total FROM tickets'))[0].total, 1202.1, 'all prices together')),
      ],
    },
  ],
}

export default { lessons, build, test }
