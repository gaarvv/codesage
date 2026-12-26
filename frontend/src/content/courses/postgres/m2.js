// Module 2: many people changing the same rows at the same time.
import { ask, careful, works } from '../../checks.js'
import { film, watch } from '../../film.js'
import { check, own, rowsFrom, together, written } from '../sql/parts.js'
import m1 from './m1.js'
import { CLEAN, complains, DEMO, demoRuns, FILLED } from './parts.js'

const SEATS = own('seats', 'The seats of trip 101', [['seat', 'text primary key'], ['taken_by', 'text']], [['12A', null], ['12B', 'Ben'], ['12C', null]])
const SNACKS = own('snacks', 'What’s left on the snack trolley', [['name', 'text primary key'], ['stock', 'int not null']], [['Tea', 1], ['Soup', 0], ['Crisps', 6]])
const TRIP_SEATS = own('trip_seats', 'Free seats per trip', [['trip_id', 'int primary key'], ['seats_left', 'int not null']], [[112, 0], [113, 5], [114, 1]])
const WALLETS = together(
  own('wallets', 'Points per passenger', [['owner', 'text primary key'], ['points', 'int not null']], [['Amara', 1240], ['Dev', 480]]),
  own('transfers', 'A record of every move', [['id', 'int generated always as identity primary key'], ['sender', 'text not null'], ['receiver', 'text not null'], ['points', 'int not null']], []),
)
const BEGINS = written('It’s one transaction', /\b(begin|start\s+transaction)\b[\s\S]*\bcommit\b/i, 'Put everything between BEGIN and COMMIT.')

const bar = (lane, from, to, label, more) => ({ lane, from, to, label, ...more })
const LOCKED = bar(0, 2, 24, 'locks row 5')
const CHANGED = bar(0, 24, 50, 'changes it')

const lessons = {
  'pg-lock': {
    mode: 'write', tables: [], ...SEATS,
    story: 'Two people, one seat, the same second. Both looked, both saw that 12A was free, and both got it. Now they’re arguing in the aisle.',
    learn: [
      'Between looking and changing, someone else can be faster. It’s called a **race**, and it only shows up when many people are around.',
      '`SELECT … FOR UPDATE` reads a row and locks it. Anyone else who wants to change or lock it has to wait until your transaction ends.',
      'So the lock only makes sense between `BEGIN` and `COMMIT`. Keep that part short, because others are waiting.',
      'If two transactions wait for each other, that’s a **deadlock**, and Postgres stops one of them. Lock rows in the same order everywhere, and it won’t happen.',
    ],
    example: 'BEGIN;\nSELECT capacity FROM trains WHERE id = 5 FOR UPDATE;\nUPDATE trains SET capacity = capacity - 10 WHERE id = 5;\nCOMMIT;',
    visual: { kind: 'lanes', span: 100, lanes: ['You', 'Ben'], frames: [
      { on: [1, 2], now: 24, bars: [LOCKED], say: '`FOR UPDATE` reads the row, and locks it for you.' },
      { on: [3], now: 50, bars: [LOCKED, CHANGED, bar(1, 30, 50, 'waits', { soft: true })], say: 'Ben wants to change the same row. He has to wait. All other rows are free.' },
      { on: [4], now: 64, bars: [LOCKED, CHANGED, bar(0, 50, 64, 'commits', { tone: 'good' }), bar(1, 30, 64, 'waits', { soft: true })], say: '`COMMIT` makes your change final, and opens the lock.' },
      { on: [2], now: 96, bars: [LOCKED, CHANGED, bar(0, 50, 64, 'commits', { tone: 'good' }), bar(1, 30, 64, 'waits', { soft: true }), bar(1, 64, 94, 'reads 110', { tone: 'good' })], say: 'Ben gets the row with your change in it. Nobody works with an old number.' },
    ] },
    task: 'In one transaction: read `seat` and `taken_by` of seat `12A` and lock it. Then give it to `Amara`, but only if nobody has it yet. Finish with a commit.',
    starter: 'BEGIN;\n\n-- look and lock\n\n-- give it to Amara, if it’s free\n\n',
    solution: "BEGIN; SELECT seat, taken_by FROM seats WHERE seat = '12A' FOR UPDATE; UPDATE seats SET taken_by = 'Amara' WHERE seat = '12A' AND taken_by IS NULL; COMMIT;",
    tests: [
      check('Amara has seat 12A, for good', async t => { await t.sql('ROLLBACK'); t.assert.equal(await t.sql('SELECT seat, taken_by FROM seats ORDER BY seat'), [{ seat: '12A', taken_by: 'Amara' }, { seat: '12B', taken_by: 'Ben' }, { seat: '12C', taken_by: null }], 'the seats') }),
      check('If Chiara was faster, she keeps it', async t => { await t.sql('ROLLBACK'); t.assert.equal(await t.sql("SELECT taken_by FROM seats WHERE seat = '12A'"), [{ taken_by: 'Chiara' }], 'seat 12A') }, "UPDATE seats SET taken_by = 'Chiara' WHERE seat = '12A';"),
      written('The row is locked while you look', /\bfor\s+update\b/i, 'Add FOR UPDATE to the end of the SELECT.'),
      BEGINS,
    ],
    hints: ['The first line is `SELECT seat, taken_by FROM seats WHERE seat = \'12A\' FOR UPDATE;`.', 'Then `UPDATE seats SET taken_by = \'Amara\'`, with two conditions: the right seat, and `taken_by IS NULL`.', 'Without `COMMIT;` at the end, nothing is saved.'],
    takeaway: 'When you read something and then decide what to write, lock it in between. Or do both in one statement, which is the next stop.',
  },

  'pg-guard': {
    mode: 'write', tables: [], ...together(TRIP_SEATS, SNACKS),
    story: 'Trip 112 has -3 free seats, says the board. Three people are now sitting on their suitcases.',
    learn: [
      'Put the condition into the `UPDATE` itself: `WHERE name = \'Tea\' AND stock > 0`. Checking and changing are then one step, and nobody fits in between.',
      'If two people do this at once, Postgres lets the second wait, and then checks the condition again with the new number.',
      '`RETURNING` tells you how it went. A row came back: sold. No row: there was nothing left.',
      'A `CHECK (stock >= 0)` on the table is your second line of defence, for the code that forgets.',
    ],
    example: "UPDATE snacks\nSET stock = stock - 1\nWHERE name = 'Tea' AND stock > 0\nRETURNING stock;",
    visual: film('snacks', ['name', 'stock'], rowsFrom(SNACKS, 'snacks').map(r => ({ ...r, id: r.key })))
      .step([1], 'There’s one tea left on the trolley.')
      .step([3], 'Is it the tea, and is there any? Both are checked while the row is locked.', { off: ['Soup', 'Crisps'], hot: ['name', 'stock'] })
      .step([2], 'Yes, so the number goes down, in the same step.', ({ rows }) => ({ rows: rows.map(r => (r.key === 'Tea' ? { ...r, stock: 0 } : r)), fresh: ['Tea'] }))
      .step([4], '`RETURNING` gives a row back, so the tea is yours. Next time there’s no row: sold out.', ({ rows }) => ({ title: 'what comes back', cols: ['stock'], rows: rows.filter(r => r.key === 'Tea') })).done(),
    task: 'Sell 2 seats on trip 113: take 2 off its `seats_left`, but only if there are at least 2. Return the new `seats_left`.',
    starter: 'UPDATE trip_seats\nSET \nWHERE trip_id = 113\n',
    solution: 'UPDATE trip_seats SET seats_left = seats_left - 2 WHERE trip_id = 113 AND seats_left >= 2 RETURNING seats_left',
    tests: [
      check('2 seats are sold, and 3 are left', async t => { t.assert.equal(t.returned, [{ seats_left: 3 }], 'what comes back'); t.assert.equal(await t.sql('SELECT trip_id, seats_left FROM trip_seats ORDER BY trip_id'), [{ trip_id: 112, seats_left: 0 }, { trip_id: 113, seats_left: 3 }, { trip_id: 114, seats_left: 1 }], 'the table') }),
      check('The last 2 can be sold too', async t => t.assert.equal(t.returned, [{ seats_left: 0 }], 'what comes back'), 'UPDATE trip_seats SET seats_left = 2 WHERE trip_id = 113;'),
      check('With only 1 left, nothing happens', async t => { t.assert.equal(t.returned, [], 'what comes back'); t.assert.equal(await t.sql('SELECT seats_left FROM trip_seats WHERE trip_id = 113'), [{ seats_left: 1 }], 'trip 113') }, 'UPDATE trip_seats SET seats_left = 1 WHERE trip_id = 113;'),
    ],
    hints: ['The new value uses the old one: `SET seats_left = seats_left - 2`.', 'Add the condition: `AND seats_left >= 2`.', 'End with `RETURNING seats_left`.'],
    takeaway: 'Never read a number, calculate in your app, and write it back. Let the database do all three at once.',
  },

  'pg-function': {
    mode: 'write', tables: [], ...WALLETS,
    story: 'Four apps move points around, and each does it a little differently. One of them forgot to check the balance.',
    learn: [
      'A **function** lives in the database, so every app uses the same rules. You call it with `SELECT add_delay(105, 10)`.',
      '`DECLARE` lists its variables, and `RETURNING … INTO total` puts a result into one. `IF NOT FOUND` is true when the last statement touched no row.',
      '`RAISE EXCEPTION \'…\'` stops with an error. Everything the function has changed until then is undone.',
      'Give the inputs other names than your columns. In `WHERE owner = owner`, Postgres doesn’t know which one you mean.',
    ],
    example: "CREATE FUNCTION add_delay(trip int, minutes int) RETURNS int\nLANGUAGE plpgsql AS $$\nDECLARE\n  total int;\nBEGIN\n  UPDATE trips SET delay_min = delay_min + minutes\n  WHERE id = trip\n  RETURNING delay_min INTO total;\n\n  IF NOT FOUND THEN\n    RAISE EXCEPTION 'No such trip';\n  END IF;\n  RETURN total;\nEND\n$$;\n\nSELECT add_delay(105, 10);",
    visual: watch(
      [[1, 17], 'You call it like any other function. Trip 105 is 27 minutes late already.', { trip: 105, minutes: 10 }],
      [[6, 7], 'It adds the minutes, right in the table.', { 'delay_min of 105': 37 }],
      [[8], '`RETURNING … INTO` keeps the new number in `total`.', { total: 37 }],
      [[10, 11, 12], 'A row was found, so there’s nothing to complain about.', {}],
      [[13], '`RETURN` hands the number back to whoever called.', { answer: 37 }],
    ),
    task: 'Write `move_points(sender text, receiver text, amount int)`, which moves points between two wallets, adds a row to `transfers`, and returns the points the sender has left. It stops with `Not enough points` if the sender doesn’t have them, and with `No such passenger` if there’s no receiver.',
    starter: 'CREATE FUNCTION move_points(sender text, receiver text, amount int) RETURNS int\nLANGUAGE plpgsql AS $$\nDECLARE\n  points_left int;\nBEGIN\n  -- take, give, record\n\n  RETURN points_left;\nEND\n$$;\n',
    solution: "CREATE FUNCTION move_points(sender text, receiver text, amount int) RETURNS int\nLANGUAGE plpgsql AS $$\nDECLARE\n  points_left int;\nBEGIN\n  UPDATE wallets SET points = points - amount\n  WHERE owner = sender AND points >= amount\n  RETURNING points INTO points_left;\n  IF NOT FOUND THEN\n    RAISE EXCEPTION 'Not enough points';\n  END IF;\n\n  UPDATE wallets SET points = points + amount\n  WHERE owner = receiver;\n  IF NOT FOUND THEN\n    RAISE EXCEPTION 'No such passenger';\n  END IF;\n\n  INSERT INTO transfers (sender, receiver, points) VALUES (sender, receiver, amount);\n  RETURN points_left;\nEND\n$$;",
    tests: [
      check('The points move, and it says what’s left', async t => { t.assert.equal(await t.sql("SELECT move_points('Amara', 'Dev', 300) AS left_over"), [{ left_over: 940 }], 'what it returns'); t.assert.equal(await t.sql('SELECT owner, points FROM wallets ORDER BY owner'), [{ owner: 'Amara', points: 940 }, { owner: 'Dev', points: 780 }], 'the wallets') }),
      check('Every move is recorded', async t => { await t.sql("SELECT move_points('Amara', 'Dev', 300); SELECT move_points('Dev', 'Amara', 5)"); t.assert.equal(await t.sql('SELECT sender, receiver, points FROM transfers ORDER BY id'), [{ sender: 'Amara', receiver: 'Dev', points: 300 }, { sender: 'Dev', receiver: 'Amara', points: 5 }], 'the transfers') }),
      check('You can spend the very last point', async t => t.assert.equal(await t.sql("SELECT move_points('Dev', 'Amara', 480) AS left_over"), [{ left_over: 0 }], 'what it returns')),
      check('Too many points are refused', t => complains(t, "SELECT move_points('Dev', 'Amara', 481)", 'Not enough points', 'Dev sent 481 points, but only had 480.')),
      check('Points can’t vanish', t => complains(t, "SELECT move_points('Amara', 'Nobody', 10)", 'No such passenger', 'Amara sent 10 points to nobody, and they’re gone.')),
    ],
    hints: ['Take the points with a guarded update: `WHERE owner = sender AND points >= amount RETURNING points INTO points_left;`', 'After each `UPDATE`, ask `IF NOT FOUND THEN RAISE EXCEPTION \'…\'; END IF;`. You don’t have to give anything back: the error undoes it all.', 'Then `INSERT INTO transfers (sender, receiver, points) VALUES (sender, receiver, amount);`, and `RETURN points_left;` at the end.'],
    takeaway: 'Rules that must always hold belong where the data is. Then there’s only one place that can get them wrong.',
  },
}

const BOOKINGS = 'db/2-bookings.sql'
const SELL = `-- Bookings, and the only two ways to make and cancel one.
CREATE TABLE bookings (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id int NOT NULL REFERENCES trips(id),
  customer_id int NOT NULL REFERENCES customers(id),
  price numeric(8,2) NOT NULL CHECK (price >= 0),
  booked_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz
);

-- Sells one seat and returns the number of the booking.
CREATE FUNCTION book_seat(trip int, customer int) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  wanted trips;
  booking int;
BEGIN
  -- The lock keeps everyone else waiting until this booking is done.
  SELECT * INTO wanted FROM trips WHERE id = trip FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No such trip';
  END IF;
  IF wanted.departs_at <= now() THEN
    RAISE EXCEPTION 'This trip has left';
  END IF;
  IF wanted.seats_left = 0 THEN
    RAISE EXCEPTION 'Sold out';
  END IF;

  UPDATE trips SET seats_left = seats_left - 1 WHERE id = trip;
  INSERT INTO bookings (trip_id, customer_id, price)
  VALUES (trip, customer, wanted.price)
  RETURNING id INTO booking;
  RETURN booking;
END
$$;

-- Gives the seat back. The booking stays, so that we know what happened.
CREATE FUNCTION cancel_booking(booking int) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  trip int;
BEGIN
  UPDATE bookings SET cancelled_at = now()
  WHERE id = booking AND cancelled_at IS NULL
  RETURNING trip_id INTO trip;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No open booking with this number';
  END IF;
  UPDATE trips SET seats_left = seats_left + 1 WHERE id = trip;
END
$$;
`
const sold = `${m1.build.solution[DEMO].split('\nSELECT')[0]}
-- Amara and Ben both take the first train. Then Ben changes his mind.
SELECT book_seat(1, 1);
SELECT book_seat(1, 2);
SELECT cancel_booking(2);

SELECT id, origin, destination, seats_left, price
FROM trips
ORDER BY departs_at;
`
const left = async (t, trip) => (await t.sql(`SELECT seats_left FROM trips WHERE id = ${trip}`))[0].seats_left

const build = {
  intro: 'Now you sell tickets. When a popular train goes on sale, hundreds of people press the button in the same second. Your function has to give each seat to exactly one of them.',
  steps: [
    'In `db/2-bookings.sql`, create `bookings`: an identity `id`, a required `trip_id` and `customer_id` that point to their tables, the required `price` that was paid (exact, 2 decimals), `booked_at` (required, now by default), and `cancelled_at` (empty as long as the booking is open).',
    'Write `book_seat(trip int, customer int)`, which returns the number of the new booking. It takes one seat off the trip, and copies the price of today into the booking.',
    'It stops with one of these errors when it has to: `No such trip`, `This trip has left` or `Sold out`.',
    'Write `cancel_booking(booking int)`, which sets `cancelled_at` and gives the seat back. It returns `void`, which means nothing. If the booking doesn’t exist or is cancelled already, it stops with `No open booking with this number`.',
    'Try both in `demo.sql`, for example with `SELECT book_seat(1, 1);`.',
  ],
  railway: false,
  adds: { [BOOKINGS]: '-- Bookings, and the only two ways to make and cancel one.\nCREATE TABLE bookings (\n  \n);\n' },
  solution: { ...m1.build.solution, [BOOKINGS]: SELL, [DEMO]: sold },
  checks: [
    ...works(
      check('A booking has everything it needs', async t => {
        await t.sql(FILLED)
        t.assert.equal(await t.sql('SELECT book_seat(1, 2) AS id'), [{ id: 1 }], 'what book_seat returns')
        t.assert.equal(await t.sql("SELECT id, trip_id, customer_id, price, booked_at > now() - interval '1 minute' AS fresh, cancelled_at FROM bookings"), [{ id: 1, trip_id: 1, customer_id: 2, price: 84, fresh: true, cancelled_at: null }], 'the booking')
      }),
      check('The trip has one seat less', async t => { await t.sql(`${FILLED} SELECT book_seat(1, 1)`); t.assert.equal([await left(t, 1), await left(t, 2)], [2, 40], 'the seats left on both trips') }),
      check('Cancelling gives the seat back', async t => {
        await t.sql(`${FILLED} SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT cancel_booking(1)`)
        t.assert.equal(await left(t, 1), 2, 'the number of seats left')
        t.assert.equal(await t.sql('SELECT id, cancelled_at IS NOT NULL AS cancelled FROM bookings ORDER BY id'), [{ id: 1, cancelled: true }, { id: 2, cancelled: false }], 'the bookings')
      }),
      demoRuns,
    ),
    ...careful(
      check('Nobody gets a seat that isn’t there', async t => {
        await t.sql(`${FILLED} SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT book_seat(1, 3)`)
        t.assert.equal(await left(t, 1), 0, 'the number of seats left')
        await complains(t, 'SELECT book_seat(1, 4)', 'Sold out', 'The fourth person got a seat on a train with three.')
      }),
      check('Two people at the same moment can’t get the same seat', async t => {
        // One connection can't have a race, so this looks at how it's written. `npm run check:sql` has a real one.
        const body = Object.values(t.files).join('\n').replace(/--.*$/gm, '').match(/function\s+book_seat[\s\S]*?\$\$[\s\S]*?\$\$/i)?.[0] ?? ''
        t.assert.ok(/for\s+(no\s+key\s+)?update/i.test(body) || /update\s+trips[\s\S]*?where[\s\S]*?seats_left\s*(>\s*0|>=\s*1|<>\s*0)/i.test(body), 'Between looking at the trip and taking the seat, someone else can be faster. Read the trip with FOR UPDATE, or put seats_left > 0 into the WHERE of the UPDATE.')
      }),
      check('There’s no seat on a trip that doesn’t exist', async t => { await t.sql(FILLED); await complains(t, 'SELECT book_seat(99, 1)', 'No such trip', 'Somebody booked trip 99, which doesn’t exist.') }),
      check('A train that has left is gone', async t => { await t.sql(`${FILLED} UPDATE trips SET departs_at = now() - interval '1 minute' WHERE id = 2`); await complains(t, 'SELECT book_seat(2, 1)', 'has left', 'Somebody booked a seat on a train that left a minute ago.') }),
      check('Only customers can book', async t => { await t.sql(FILLED); await t.refuses('SELECT book_seat(1, 99)', 'Customer 99 doesn’t exist, but has a booking.') }),
      check('A booking keeps its price', async t => { await t.sql(`${FILLED} SELECT book_seat(1, 1); UPDATE trips SET price = 999 WHERE id = 1`); t.assert.equal(await t.sql('SELECT price FROM bookings'), [{ price: 84 }], 'what Amara paid') }),
      check('Cancelling twice gives back one seat', async t => {
        await t.sql(`${FILLED} SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT cancel_booking(1)`)
        await complains(t, 'SELECT cancel_booking(1)', 'No open booking', 'The same booking was cancelled twice.')
        await complains(t, 'SELECT cancel_booking(77)', 'No open booking', 'Booking 77 doesn’t exist, but was cancelled.')
        t.assert.equal(await left(t, 1), 2, 'the number of seats left')
      }),
      check('A seat that was given back can be sold again', async t => { await t.sql(`${FILLED} SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT book_seat(1, 3); SELECT cancel_booking(2); SELECT book_seat(1, 4)`); await complains(t, 'SELECT book_seat(1, 2)', 'Sold out', 'The train has three seats, but a fourth was sold.') }),
    ),
    ...CLEAN(['The functions say what went wrong', code => (code.match(/raise\s+exception/gi) ?? []).length >= 4, 'Use `RAISE EXCEPTION` with a clear message for each of the four problems.']),
  ],
  hints: ['Start with the table and the plain case: `UPDATE trips SET seats_left = seats_left - 1`, then `INSERT INTO bookings … RETURNING id INTO booking;`, then `RETURN booking;`.', 'To know the price and the time, read the whole trip into a variable first: `DECLARE wanted trips;` and `SELECT * INTO wanted FROM trips WHERE id = trip FOR UPDATE;`. Then you can use `wanted.price` and `wanted.departs_at`.', 'For cancelling, one guarded update does most of it: `UPDATE bookings SET cancelled_at = now() WHERE id = booking AND cancelled_at IS NULL RETURNING trip_id INTO trip;`. If it’s `NOT FOUND`, raise the error.'],
  takeaway: 'You can put a thousand buyers in front of this function, and three seats will go to three people. That’s the heart of every shop.',
}

const VISITS = own('visits', 'People through the main gate', [['day', 'date primary key'], ['people', 'int not null']], [['2026-03-01', 410], ['2026-03-02', 388]])
const RENTALS = own('rentals', 'Things to borrow at the desk', [['item', 'text primary key'], ['in_stock', 'int not null']], [['umbrella', 4], ['charger', 1]])

const test = {
  questions: [
    ask('Two apps read `seats_left = 1` at the same moment. Both then write 0 and sell a ticket. What happened?', ['A race: one seat was sold twice', 'A deadlock', 'Nothing, the seat was sold once', 'Postgres refused the second'], 'Each step was fine on its own. The problem is the gap between reading and writing.'),
    ask('What does `FOR UPDATE` do?', ['It locks the rows that were read, until the transaction ends', 'It updates the rows', 'It locks the whole table', 'It makes the query faster'], 'Others can still read them. They just can’t change or lock them.'),
    ask('No row comes back from this. What does it mean?', ['There was no tea left, or no such snack', 'The tea was sold', 'There was an error', 'The stock is now 0'], 'If the condition isn’t met, no row is changed, and nothing is returned.', "UPDATE snacks SET stock = stock - 1\nWHERE name = 'Tea' AND stock > 0\nRETURNING stock;"),
    ask('A transaction made three changes, and the fourth statement fails. What’s saved after `ROLLBACK`?', ['Nothing', 'Three changes', 'The first change', 'All but the last'], 'All of it or none of it. That’s the whole point.'),
    ask('What’s `EXCLUDED` in an upsert?', ['The row you tried to insert', 'The row that’s already there', 'All other rows', 'The columns you left out'], 'The row that’s already there goes by the name of the table.'),
    ask('A waits for a row that B has locked, and B waits for a row that A has locked. What does Postgres do?', ['It notices, and stops one of them with an error', 'Both wait forever', 'It stops both', 'It opens all locks'], 'That’s a deadlock. If everyone locks in the same order, for example by id, it can’t happen.'),
    ask('A function changes two tables and then hits `RAISE EXCEPTION`. What about its changes?', ['They’re undone', 'They stay', 'Only the first stays', 'You have to undo them yourself'], 'A function always runs inside a transaction, even if you didn’t start one.'),
    ask('Which one is safe when many people press “like” at once?', ['`SET likes = likes + 1`', 'Read `likes`, add 1 in the app, and write it back', 'Both', 'Neither'], 'In the second version, two people can both read 7 and both write 8.'),
    ask('Why keep transactions short?', ['Others may be waiting for your locks', 'Long ones cost more', 'They stop after a second', 'They fill the disk'], 'So never wait for an email or a payment provider in the middle of one.'),
    ask('Which upsert ignores doubles without changing anything?', ['`ON CONFLICT DO NOTHING`', '`ON CONFLICT DO UPDATE`', '`INSERT OR SKIP`', '`ON CONFLICT ROLLBACK`'], 'Handy when a message may arrive twice.'),
    ask('What does `SELECT … FOR UPDATE SKIP LOCKED LIMIT 1` do?', ['It takes the next row that nobody else is working on', 'It waits for the first row', 'It locks one table', 'It removes the lock of others'], 'That’s how several workers share one list of jobs without getting in each other’s way.'),
  ],
  tasks: [
    {
      name: 'Count the visitors', tables: [], ...VISITS,
      task: 'In a single statement, report 12 people for `2026-03-02` and 5 for `2026-03-03`. If the day is there already, add them to its `people`. If not, create it.',
      starter: 'INSERT INTO visits (day, people)\n',
      solution: "INSERT INTO visits (day, people) VALUES ('2026-03-02', 12), ('2026-03-03', 5) ON CONFLICT (day) DO UPDATE SET people = visits.people + EXCLUDED.people",
      tests: [
        check('Both days have the right number', async t => t.assert.equal(await t.sql('SELECT day::text AS day, people FROM visits ORDER BY day'), [{ day: '2026-03-01', people: 410 }, { day: '2026-03-02', people: 400 }, { day: '2026-03-03', people: 5 }], 'the visits')),
        check('It also works when both days are new', async t => t.assert.equal(await t.sql('SELECT day::text AS day, people FROM visits ORDER BY day'), [{ day: '2026-03-02', people: 12 }, { day: '2026-03-03', people: 5 }], 'the visits'), 'DELETE FROM visits;'),
        written('It’s one statement', /on\s+conflict/i, 'Use ON CONFLICT.'),
      ],
    },
    {
      name: 'Everyone onto the next train', tables: ['trips', 'tickets'],
      task: 'Trip 113 can’t run. In one transaction, move all its tickets to trip 116, and set the `status` of trip 113 to `cancelled`.',
      starter: 'BEGIN;\n\n',
      solution: "BEGIN; UPDATE tickets SET trip_id = 116 WHERE trip_id = 113; UPDATE trips SET status = 'cancelled' WHERE id = 113; COMMIT;",
      tests: [
        check('The tickets are for trip 116', async t => { await t.sql('ROLLBACK'); t.assert.equal(await t.sql('SELECT id FROM tickets WHERE trip_id = 116 ORDER BY id'), [{ id: 21 }, { id: 22 }, { id: 24 }], 'the tickets for trip 116') }),
        check('Trip 113 is cancelled, and no other', async t => { await t.sql('ROLLBACK'); t.assert.equal(await t.sql("SELECT id FROM trips WHERE status = 'cancelled' ORDER BY id"), [{ id: 107 }, { id: 113 }, { id: 115 }], 'the cancelled trips') }),
        BEGINS,
      ],
    },
    {
      name: 'Two umbrellas, please', tables: [], ...RENTALS,
      task: 'Lend 2 of the item `umbrella`, but only if there are at least 2 `in_stock`. Return the `item` and what’s left `in_stock`. It has to be a single statement.',
      starter: 'UPDATE rentals\n',
      solution: "UPDATE rentals SET in_stock = in_stock - 2 WHERE item = 'umbrella' AND in_stock >= 2 RETURNING item, in_stock",
      tests: [
        check('2 of 4 are left', async t => { t.assert.equal(t.returned, [{ item: 'umbrella', in_stock: 2 }], 'what comes back'); t.assert.equal(await t.sql("SELECT in_stock FROM rentals WHERE item = 'charger'"), [{ in_stock: 1 }], 'the chargers') }),
        check('The last 2 can go', async t => t.assert.equal(t.returned, [{ item: 'umbrella', in_stock: 0 }], 'what comes back'), "UPDATE rentals SET in_stock = 2 WHERE item = 'umbrella';"),
        check('One isn’t enough', async t => { t.assert.equal(t.returned, [], 'what comes back'); t.assert.equal(await t.sql("SELECT in_stock FROM rentals WHERE item = 'umbrella'"), [{ in_stock: 1 }], 'the umbrellas') }, "UPDATE rentals SET in_stock = 1 WHERE item = 'umbrella';"),
      ],
    },
    {
      name: 'Money back', tables: ['tickets'],
      task: 'Write the function `refund(ticket int)`. It sets the `price` of that ticket to 0, and returns what it cost before, as `numeric`. If there’s no such ticket, it stops with `No such ticket`. If the price is 0 already, it stops with `Already refunded`.',
      starter: 'CREATE FUNCTION refund(ticket int) RETURNS numeric\nLANGUAGE plpgsql AS $$\nDECLARE\n  paid numeric;\nBEGIN\n  \nEND\n$$;\n',
      solution: "CREATE FUNCTION refund(ticket int) RETURNS numeric\nLANGUAGE plpgsql AS $$\nDECLARE\n  paid numeric;\nBEGIN\n  SELECT price INTO paid FROM tickets WHERE id = ticket FOR UPDATE;\n  IF NOT FOUND THEN\n    RAISE EXCEPTION 'No such ticket';\n  END IF;\n  IF paid = 0 THEN\n    RAISE EXCEPTION 'Already refunded';\n  END IF;\n  UPDATE tickets SET price = 0 WHERE id = ticket;\n  RETURN paid;\nEND\n$$;",
      tests: [
        check('It returns what the ticket cost', async t => t.assert.equal(await t.sql('SELECT refund(12) AS paid'), [{ paid: 45 }], 'what it returns')),
        check('The ticket is free now, and the others aren’t', async t => { await t.sql('SELECT refund(12)'); t.assert.equal(await t.sql('SELECT id FROM tickets WHERE price = 0'), [{ id: 12 }], 'the free tickets') }),
        check('An unknown ticket is refused', t => complains(t, 'SELECT refund(99)', 'No such ticket', 'Ticket 99 doesn’t exist, but was paid back.')),
        check('Nobody gets their money twice', async t => { await t.sql('SELECT refund(12)'); await complains(t, 'SELECT refund(12)', 'Already refunded', 'Ticket 12 was paid back twice.') }),
      ],
    },
  ],
}

export default { lessons, build, test }
