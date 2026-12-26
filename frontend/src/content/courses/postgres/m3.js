// Module 3: questions that need more than one step.
import { ask, careful, works } from '../../checks.js'
import { film, keep } from '../../film.js'
import { check, own, rowsFrom, rowsOf, together } from '../sql/parts.js'
import m2 from './m2.js'
import { CLEAN, demoRuns, FILLED } from './parts.js'

const TAKINGS = own('takings', 'What the ticket desk took, day by day', [['day', 'date primary key'], ['amount', 'int not null']], [
  ['2026-02-26', 310], ['2026-02-27', 420], ['2026-02-28', 515], ['2026-03-01', 280], ['2026-03-02', 505], ['2026-03-03', 390],
])
const TRACKS = own('tracks', 'Which station comes next, and how far it is', [['id', 'int primary key'], ['from_station', 'text not null'], ['to_station', 'text not null'], ['minutes', 'int not null']], [
  [1, 'Harbour Gate', 'Mill Lane', 4], [2, 'Mill Lane', 'Calder Bridge', 31], [3, 'Calder Bridge', 'Lakeside', 12], [4, 'Calder Bridge', 'Westry Park', 26], [5, 'Northam Central', 'Abbey Fields', 9],
])
const CREW = own('crew', 'Who works for whom', [['id', 'int primary key'], ['name', 'text not null'], ['boss_id', 'int']], [
  [1, 'Ines', null], [2, 'Otto', 1], [3, 'Mara', 1], [4, 'Kit', 2], [5, 'Bo', 4],
])

const lessons = {
  'pg-running': {
    mode: 'write', tables: [], ...TAKINGS,
    story: 'The director asks every morning: “How much this month, so far?” The answer changes with every row.',
    learn: [
      '`SUM(price) OVER (ORDER BY id)` adds up everything from the first row to this one. With an order, a window grows row by row.',
      '`PARTITION BY` starts again from zero for each group.',
      'Without `ORDER BY`, every row gets the full total. That’s how you work out a share: `price / SUM(price) OVER ()`.',
      'Rows with the same value in `ORDER BY` are added at once. If you want them one by one, order by something unique.',
    ],
    example: 'SELECT id, trip_id, price,\n  SUM(price) OVER (\n    PARTITION BY trip_id ORDER BY id\n  ) AS so_far\nFROM tickets\nWHERE trip_id IN (101, 102);',
    visual: film('tickets', ['id', 'trip_id', 'price'], rowsOf('tickets', [1, 2, 3, 4, 5]))
      .step([5, 6], 'Five tickets, for two trips.', { tint: 'trip_id' })
      .step([2, 3], 'The first ticket of a trip starts the sum.', ({ rows }) => ({ cols: ['id', 'trip_id', 'price', 'so_far'], other: ['so_far'], tint: 'trip_id', rows: rows.map(r => ({ ...r, so_far: r.id === 1 ? 84 : '…' })) }))
      .step([3], 'Each next one adds its own price to what was there.', ({ rows }) => ({ other: ['so_far'], tint: 'trip_id', rows: rows.map(r => ({ ...r, so_far: { 1: 84, 2: 122, 3: 160 }[r.id] ?? '…' })) }))
      .step([3], 'A new trip starts from zero again, because of `PARTITION BY`.', ({ rows }) => ({ other: ['so_far'], tint: 'trip_id', rows: rows.map(r => ({ ...r, so_far: { 1: 84, 2: 122, 3: 160, 4: 92, 5: 133 }[r.id] })) })).done(),
    task: 'Show each `day`, its `amount`, and as `month_so_far` everything taken in the same month up to and including that day.',
    starter: 'SELECT day, amount,\n  \nFROM takings;\n',
    solution: "SELECT day, amount, SUM(amount) OVER (PARTITION BY date_trunc('month', day) ORDER BY day) AS month_so_far FROM takings",
    also: "INSERT INTO takings VALUES ('2026-03-04', 100), ('2025-03-01', 7), ('2026-04-01', 1)",
    hints: ['Start with `SUM(amount) OVER ( … ) AS month_so_far`.', 'A month is `date_trunc(\'month\', day)`, which gives its first day. Use it in `PARTITION BY`.', 'Inside the brackets: `PARTITION BY date_trunc(\'month\', day) ORDER BY day`.'],
    takeaway: 'Bank balances, stock levels, points: all of them are running totals. You never have to store them.',
  },

  'pg-lag': {
    mode: 'write', tables: [], ...TAKINGS,
    story: '505 on Monday. Is that good? You only know once you put it next to the day before.',
    learn: [
      '`LAG(amount) OVER (ORDER BY day)` gets the value from the row before. `LEAD` looks at the next one.',
      'You can calculate with it right away: `amount - LAG(amount) OVER (ORDER BY day)`.',
      'The first row has nothing before it, so it gets `NULL`.',
      'The row before isn’t always yesterday. If a day is missing from the table, you’re comparing with an older one.',
    ],
    example: 'SELECT id, delay_min,\n  LAG(delay_min) OVER (ORDER BY departs_at) AS trip_before\nFROM trips\nWHERE train_id = 3;',
    visual: film('trips', ['id', 'delay_min'], rowsOf('trips', [103, 109, 115]))
      .step([3, 4], 'The three trips of train 3, in the order they leave.')
      .step([2], 'For the first one, there’s nothing to look back at.', ({ rows }) => ({ cols: ['id', 'delay_min', 'trip_before'], other: ['trip_before'], rows: rows.map(r => ({ ...r, trip_before: r.id === 103 ? null : '…' })), off: [109, 115] }))
      .step([2], 'The second one sees the 4 from the row above.', ({ rows }) => ({ other: ['trip_before'], rows: rows.map(r => ({ ...r, trip_before: { 103: null, 109: 4 }[r.id] ?? (r.id === 103 ? null : '…') })), off: [115], hot: ['delay_min'] }))
      .step([2], 'And the third sees 18. Every row now knows the one before it.', ({ rows }) => ({ other: ['trip_before'], rows: rows.map(r => ({ ...r, trip_before: { 103: null, 109: 4, 115: 18 }[r.id] })), hot: ['delay_min'] })).done(),
    task: 'Show each `day`, its `amount`, and as `change` how much more or less it was than on the day before in the table. The first day comes first.',
    starter: 'SELECT day, amount,\n  \nFROM takings\n',
    solution: 'SELECT day, amount, amount - LAG(amount) OVER (ORDER BY day) AS change FROM takings ORDER BY day', ordered: true,
    also: "INSERT INTO takings VALUES ('2026-02-20', 100), ('2026-03-04', 390)",
    hints: ['The amount of the day before is `LAG(amount) OVER (ORDER BY day)`.', 'Take it off the amount of the day: `amount - LAG(amount) OVER (ORDER BY day) AS change`.', 'The order inside `OVER` is for the calculation. For the result, add `ORDER BY day` at the end.'],
    takeaway: 'Without `LAG`, you’d join the table to itself. It works, but nobody enjoys reading it.',
  },

  'pg-recursive': {
    mode: 'write', tables: [], ...together(TRACKS, CREW),
    story: 'Each track only knows which station comes next. A passenger in Harbour Gate wants to know everything they can reach.',
    learn: [
      '`WITH RECURSIVE` lets a query build on its own result. It fits trees and chains, where you don’t know how deep they go.',
      'The first part finds the start. After `UNION ALL`, the second part looks for what comes next, again and again, until it finds nothing new.',
      'You can carry a value along, such as the minutes so far, and add to it at every step.',
      'If the data goes in a circle, it never ends. `UNION` instead of `UNION ALL` drops rows that were there already, or you can count the steps and stop.',
    ],
    example: "WITH RECURSIVE team AS (\n  SELECT id, name FROM crew WHERE name = 'Otto'\n  UNION ALL\n  SELECT c.id, c.name\n  FROM crew c\n  JOIN team t ON c.boss_id = t.id\n)\nSELECT name FROM team;",
    visual: film('crew', ['id', 'name', 'boss_id'], rowsFrom(CREW, 'crew'))
      .step([2], 'Who works under Otto, directly or not? The first part finds Otto.', { off: [1, 3, 4, 5], fresh: [2] })
      .step([4, 5, 6], 'The second part asks: whose boss is Otto? That’s Kit.', { off: [1, 3, 5], fresh: [4], hot: ['boss_id'] })
      .step([4, 5, 6], 'It runs again with Kit, and finds Bo.', { off: [1, 3], fresh: [5], hot: ['boss_id'] })
      .step([4, 5, 6], 'Nobody works for Bo. Nothing new, so it stops.', keep(r => [2, 4, 5].includes(r.id)))
      .step([8], '`team` now holds everyone it found.', { title: 'team', cols: ['name'] }).done(),
    task: 'Show every `station` that can be reached from `Harbour Gate` in the table `tracks`, and how many `minutes` it takes from there.',
    starter: "WITH RECURSIVE route AS (\n  SELECT to_station AS station, minutes\n  FROM tracks\n  WHERE from_station = 'Harbour Gate'\n  UNION ALL\n  \n)\nSELECT station, minutes FROM route;\n",
    solution: "WITH RECURSIVE route AS (SELECT to_station AS station, minutes FROM tracks WHERE from_station = 'Harbour Gate' UNION ALL SELECT k.to_station, r.minutes + k.minutes FROM tracks k JOIN route r ON k.from_station = r.station) SELECT station, minutes FROM route",
    also: "INSERT INTO tracks VALUES (6, 'Westry Park', 'Foxglove Halt', 8), (7, 'Foxglove Halt', 'Old Quay', 3), (8, 'Abbey Fields', 'Moor End', 5)",
    rules: [{ test: /with\s+recursive/i, message: 'The result is right for this line. Now write it with WITH RECURSIVE, so that it works for a longer one too.' }],
    hints: ['The second part starts from the tracks again, joined to what was found so far: `FROM tracks k JOIN route r ON …`.', 'A track fits if it starts where the route has arrived: `k.from_station = r.station`.', 'Select the next station and add up the time: `SELECT k.to_station, r.minutes + k.minutes`.'],
    takeaway: 'Comment threads, folders, family trees, parts of parts: whenever a row points to another row of the same table, think of this.',
  },
}

const REPORTS = 'db/3-reports.sql'
const VIEWS = `-- How sales are going. Cancelled bookings never count.
CREATE VIEW daily_sales AS
WITH per_day AS (
  SELECT booked_at::date AS day, COUNT(*) AS bookings, SUM(price) AS revenue
  FROM bookings
  WHERE cancelled_at IS NULL
  GROUP BY 1
)
SELECT
  day,
  bookings,
  revenue,
  SUM(revenue) OVER (ORDER BY day) AS so_far,
  revenue - LAG(revenue) OVER (ORDER BY day) AS change
FROM per_day;

-- Every route we offer, from the best to the one nobody wants.
CREATE VIEW route_ranking AS
WITH per_route AS (
  SELECT t.origin, t.destination, COUNT(b.id) AS bookings, COALESCE(SUM(b.price), 0) AS revenue
  FROM trips t
  LEFT JOIN bookings b ON b.trip_id = t.id AND b.cancelled_at IS NULL
  GROUP BY t.origin, t.destination
)
SELECT
  RANK() OVER (ORDER BY revenue DESC) AS place,
  origin,
  destination,
  bookings,
  revenue
FROM per_route;
`
/** Bookings on three days. The third is cancelled. */
const SALES = `${FILLED} INSERT INTO bookings (trip_id, customer_id, price, booked_at, cancelled_at) VALUES
  (1, 1, 84, '2026-03-02 08:00+00', NULL), (2, 1, 26.5, '2026-03-02 23:59+00', NULL), (1, 2, 84, '2026-03-03 09:00+00', '2026-03-03 10:00+00'),
  (2, 3, 26.5, '2026-03-03 11:00+00', NULL), (1, 3, 80, '2026-03-05 00:00+00', NULL), (1, 4, 80, '2026-03-05 12:00+00', NULL);`
const daily = (t, columns) => t.sql(`SELECT day::text AS day, ${columns} FROM daily_sales ORDER BY day`)
const ranking = t => t.sql('SELECT place, origin, destination, bookings, revenue FROM route_ranking ORDER BY place, origin, destination')

const build = {
  intro: 'Tickets are selling, and the questions begin. Which day was best? Which route is worth another train? You’ll answer them with two views, so that nobody has to write these queries again.',
  steps: [
    'A **view** is a query with a name: write `CREATE VIEW daily_sales AS` in front of it, and then use `daily_sales` like a table. Both go into `db/3-reports.sql`.',
    '`daily_sales` has a row for each `day` (of `booked_at`) with its number of `bookings` and their `revenue`. Cancelled bookings don’t count.',
    'Add two columns that look across the days: `so_far` is all revenue up to and including that day, and `change` is the difference to the day before in the list. It’s empty for the first day.',
    '`route_ranking` has a row for every `origin` and `destination` in `trips`, even if nobody ever booked it: its `place` (1 for the most revenue, equal ones share a place), `bookings` and `revenue`. No blanks: a route without bookings has 0.',
  ],
  railway: false,
  adds: { [REPORTS]: '-- How sales are going. Cancelled bookings never count.\nCREATE VIEW daily_sales AS\n\n' },
  solution: { ...m2.build.solution, [REPORTS]: VIEWS },
  checks: [
    ...works(
      check('Each day has its bookings and revenue', async t => { await t.sql(SALES); t.assert.equal(await daily(t, 'bookings, revenue'), [{ day: '2026-03-02', bookings: 2, revenue: 110.5 }, { day: '2026-03-03', bookings: 1, revenue: 26.5 }, { day: '2026-03-05', bookings: 2, revenue: 160 }], 'the days') }),
      check('The total grows from day to day', async t => { await t.sql(SALES); t.assert.equal(await daily(t, 'so_far'), [{ day: '2026-03-02', so_far: 110.5 }, { day: '2026-03-03', so_far: 137 }, { day: '2026-03-05', so_far: 297 }], 'the running total') }),
      check('Each day knows the one before', async t => { await t.sql(SALES); t.assert.equal(await daily(t, 'change'), [{ day: '2026-03-02', change: null }, { day: '2026-03-03', change: -84 }, { day: '2026-03-05', change: 133.5 }], 'the change') }),
      check('The routes are ranked by revenue', async t => { await t.sql(SALES); t.assert.equal((await ranking(t)).slice(0, 2), [{ place: 1, origin: 'Harbour Gate', destination: 'Northam Central', bookings: 3, revenue: 244 }, { place: 2, origin: 'Harbour Gate', destination: 'Lakeside', bookings: 2, revenue: 53 }], 'the first two routes') }),
      demoRuns,
    ),
    ...careful(
      check('A route that nobody booked is last, with 0', async t => { await t.sql(SALES); t.assert.equal((await ranking(t)).at(-1), { place: 3, origin: 'Northam Central', destination: 'Westry Park', bookings: 0, revenue: 0 }, 'the last route') }),
      check('Two trips on the same route count together', async t => { await t.sql(`${SALES} INSERT INTO trips (origin, destination, departs_at, seats, seats_left, price) VALUES ('Harbour Gate', 'Lakeside', now(), 10, 10, 500); INSERT INTO bookings (trip_id, customer_id, price) VALUES (4, 1, 500)`); t.assert.equal((await ranking(t))[0], { place: 1, origin: 'Harbour Gate', destination: 'Lakeside', bookings: 3, revenue: 553 }, 'the best route') }),
      check('Equal routes share a place', async t => { await t.sql(`${FILLED} INSERT INTO bookings (trip_id, customer_id, price) VALUES (1, 1, 50), (2, 1, 50)`); t.assert.equal((await ranking(t)).slice(0, 2).map(r => r.place), [1, 1], 'the first two places') }),
      check('There and back are different routes', async t => { await t.sql(`${SALES} INSERT INTO trips (origin, destination, departs_at, seats, seats_left, price) VALUES ('Lakeside', 'Harbour Gate', now(), 10, 10, 500)`); t.assert.equal((await ranking(t)).length, 4, 'the number of routes') }),
      check('Cancelling a booking changes the reports', async t => {
        await t.sql(`${FILLED} SELECT book_seat(1, 1); SELECT book_seat(1, 2); SELECT cancel_booking(1)`)
        t.assert.equal(await t.sql('SELECT bookings, revenue, so_far, change FROM daily_sales'), [{ bookings: 1, revenue: 84, so_far: 84, change: null }], 'today')
        t.assert.equal((await ranking(t))[0].revenue, 84, 'the revenue of the best route')
      }),
      check('Nothing sold yet is fine too', async t => { await t.sql(FILLED); t.assert.equal(await t.sql('SELECT * FROM daily_sales'), [], 'the days'); t.assert.equal((await ranking(t)).map(r => [r.place, r.revenue]), [[1, 0], [1, 0], [1, 0]], 'the routes') }),
    ),
    ...CLEAN(['The steps have names', code => /\bwith\s+\w+\s+as\s*\(/i.test(code), 'First group the rows in a CTE with a clear name, and then use the window functions on the result. It reads like a recipe.']),
  ],
  hints: ['Do it in two steps. `WITH per_day AS (…)` groups the bookings by `booked_at::date`. The query below it adds `SUM(revenue) OVER (ORDER BY day)` and `LAG(revenue) OVER (ORDER BY day)`.', 'For the routes, start from `trips` and use `LEFT JOIN bookings b ON b.trip_id = t.id AND b.cancelled_at IS NULL`. In `WHERE`, that condition would remove the routes without bookings.', 'Then `COALESCE(SUM(b.price), 0)` fills the blanks, and `RANK() OVER (ORDER BY revenue DESC) AS place` gives the places.'],
  takeaway: 'Anyone on the team can now write `SELECT * FROM daily_sales`. The hard part is inside, tested, and only there once.',
}

const test = {
  questions: [
    ask('What’s the difference between `GROUP BY` and a window function?', ['A window function keeps every row', 'A window function is slower', '`GROUP BY` can’t count', 'There’s none'], '`GROUP BY` makes one row out of many. A window looks at many rows, and writes the answer next to each one.'),
    ask('What does this give for each ticket?', ['The total of all tickets so far, in order of the id', 'The total of all tickets', 'The price of the ticket before', 'One row with the total'], 'With an `ORDER BY` inside, the window ends at the current row.', 'SELECT id,\n  SUM(price) OVER (ORDER BY id)\nFROM tickets;'),
    ask('And without anything in the brackets, `SUM(price) OVER ()`?', ['The total of all tickets, on every row', 'The same as before', 'An error', 'The price itself'], 'No order and no partition: the window is the whole result.'),
    ask('Three trains are equally fast. `RANK()` gives them all 1. What does the next one get?', ['4', '2', '1', '3'], '`RANK` leaves a gap after a tie. `DENSE_RANK` would go on with 2.'),
    ask('What does `LAG(price) OVER (ORDER BY id)` give for the first row?', ['`NULL`', '0', 'Its own price', 'An error'], 'You can set another value for this case: `LAG(price, 1, 0)`.'),
    ask('Why does this fail?', ['Window functions are worked out after `WHERE`', '`RANK` needs a partition', '`<=` doesn’t work with ranks', 'It doesn’t fail'], 'Put the query with the rank into a CTE, and filter in the query after it.', 'SELECT name FROM trains\nWHERE RANK() OVER (ORDER BY top_speed DESC) <= 3;'),
    ask('What’s a CTE?', ['A query with a name, for use in the same statement', 'A table on the disk', 'A kind of index', 'A function'], '`WITH name AS (…)`. It’s gone when the statement ends.'),
    ask('When does a recursive query stop?', ['When a step finds no new rows', 'After 100 steps', 'When it finds a `NULL`', 'You have to stop it'], 'If the data goes in a circle, there’s always something new. Then use `UNION`, or count the steps.'),
    ask('Which data calls for `WITH RECURSIVE`?', ['Comments that answer other comments', 'Sales per month', 'The three fastest trains', 'Passengers without an email'], 'You don’t know how deep the answers go, so you can’t write a fixed number of joins.'),
    ask('How do you get the sum per month in a running total?', ['`PARTITION BY date_trunc(\'month\', day)`', '`GROUP BY day`', '`WHERE month = day`', '`ORDER BY month`'], 'Each partition starts again from zero.'),
    ask('What’s the share of one day in the whole month?', ['`amount / SUM(amount) OVER (PARTITION BY month)`', '`amount / SUM(amount)`', '`SUM(amount) / amount`', '`LAG(amount) / amount`'], 'If both are whole numbers, multiply by `100.0` first, or the result is 0.'),
  ],
  tasks: [
    {
      name: 'Faster than its own kind', tables: ['trains'],
      task: 'Show the `name`, `kind` and `top_speed` of all trains that are faster than the average of their own `kind`.',
      starter: 'WITH compared AS (\n  SELECT name, kind, top_speed,\n    \n  FROM trains\n)\nSELECT name, kind, top_speed\nFROM compared\n',
      solution: 'WITH compared AS (SELECT name, kind, top_speed, AVG(top_speed) OVER (PARTITION BY kind) AS usual FROM trains) SELECT name, kind, top_speed FROM compared WHERE top_speed > usual',
      also: "INSERT INTO trains VALUES (9, 'Lark', 'local', 90, 200, 2020), (10, 'Merlin', 'express', 300, 400, 2024)",
    },
    {
      name: 'The two roomiest', tables: ['trains'],
      task: 'For each `kind`, show the 2 trains with the most seats: `kind`, `name` and `capacity`.',
      starter: 'WITH ranked AS (\n  \n)\nSELECT kind, name, capacity\nFROM ranked\n',
      solution: 'WITH ranked AS (SELECT kind, name, capacity, ROW_NUMBER() OVER (PARTITION BY kind ORDER BY capacity DESC) AS n FROM trains) SELECT kind, name, capacity FROM ranked WHERE n <= 2',
      also: "INSERT INTO trains VALUES (9, 'Lark', 'local', 115, 200, 2020), (10, 'Night Owl', 'sleeper', 300, 200, 2024)",
    },
    {
      name: 'First class, so far', tables: ['tickets'],
      task: 'For all `first` class tickets, show the `id`, the `price`, and as `so_far` the sum of all first class prices up to that `id`. Lowest `id` first.',
      starter: 'SELECT id, price,\n  \nFROM tickets\n',
      solution: "SELECT id, price, SUM(price) OVER (ORDER BY id) AS so_far FROM tickets WHERE class = 'first' ORDER BY id", ordered: true,
      also: "INSERT INTO tickets VALUES (0, 101, 3, 'first', 5), (25, 101, 3, 'standard', 7)",
    },
    {
      name: 'Everyone under Ines', tables: [], ...CREW,
      task: 'Show the `name` of everyone who works under `Ines`, directly or not, and their `level`: 1 if Ines is their boss, 2 if it’s the boss of their boss, and so on.',
      starter: 'WITH RECURSIVE team AS (\n  \n)\nSELECT name, level FROM team;\n',
      solution: "WITH RECURSIVE team AS (SELECT c.id, c.name, 1 AS level FROM crew c JOIN crew boss ON boss.id = c.boss_id WHERE boss.name = 'Ines' UNION ALL SELECT c.id, c.name, t.level + 1 FROM crew c JOIN team t ON c.boss_id = t.id) SELECT name, level FROM team",
      also: "INSERT INTO crew VALUES (6, 'Ravi', 5), (7, 'Zoe', NULL), (8, 'Finn', 7)",
    },
  ],
}

export default { lessons, build, test }
