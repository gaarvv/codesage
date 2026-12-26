// Module 2: many rows into few numbers.
import { ask, careful, tidy, works } from '../../checks.js'
import { both, failing, film, keep, pile, sortBy } from '../../film.js'
import m1 from './m1.js'
import { NEAT, own, RAILWAY, report, rowsOf } from './parts.js'

const TRIP_COLUMNS = 'INSERT INTO trips (id, train_id, origin_id, destination_id, departs_at, delay_min, status) VALUES'
const paceOf = r => (r.top_speed >= 250 ? 'fast' : r.top_speed >= 150 ? 'medium' : 'slow')
const SALES = own('sales', 'Every sale at the ticket desk, with the time', [['id', 'int primary key'], ['sold_at', 'timestamp not null'], ['amount', 'numeric(8,2) not null']], [
  [1, '2026-03-01 17:20', 45], [2, '2026-03-02 08:05', 84], [3, '2026-03-02 12:40', 38], [4, '2026-03-04 09:15', 26], [5, '2026-03-04 09:50', 9], [6, '2026-03-04 18:30', 71],
  [7, '2026-03-07 10:00', 33], [8, '2026-03-08 09:10', 58], [9, '2026-03-08 23:45', 22], [10, '2026-03-09 00:00', 92],
])

const lessons = {
  'sql-having': {
    mode: 'write', tables: ['tickets'],
    story: 'Marketing wants to send flowers to the best customers. Everyone who ever bought a ticket would be too many flowers.',
    learn: [
      'There are two filters. `WHERE` tests single rows, **before** they’re put into groups. `HAVING` tests whole groups, **after** counting.',
      'So “tickets over 20 euros” belongs in `WHERE`, and “at least 3 tickets” in `HAVING`.',
      'The order is always `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`.',
    ],
    example: "SELECT origin_id, COUNT(*) AS trips\nFROM trips\nWHERE status <> 'cancelled'\nGROUP BY origin_id\nHAVING COUNT(*) >= 3;",
    visual: film('trips', ['id', 'origin_id', 'status'], rowsOf('trips', [101, 102, 103, 104, 105, 106, 107, 108]))
      .step([2], 'Eight trips. One of them was cancelled.', { hot: ['status'] })
      .step([3], '`WHERE` looks at each trip on its own, and drops that one.', failing(r => r.status !== 'cancelled'))
      .step([4], 'The others go into piles, one for each station.', both(keep(r => r.status !== 'cancelled'), n => sortBy('origin_id')(n), { tint: 'origin_id' }))
      .step([1, 4], 'Each pile becomes a row with its count.', both(pile('origin_id', items => ({ trips: items.length })), { cols: ['origin_id', 'trips'], tint: 'origin_id' }))
      .step([5], '`HAVING` looks at the piles. One has only a single trip.', both(failing(r => r.trips >= 3), { hot: ['trips'] }))
      .step([5], 'Two stations are busy enough.', keep(r => r.trips >= 3)).done({ only: { trips: [101, 102, 103, 104, 105, 106, 107, 108] } }),
    task: 'Look only at tickets that cost 20 or more. Show each `passenger_id` with at least 3 of them, together with their number as `tickets` and their total as `spent`.',
    starter: 'SELECT passenger_id, \nFROM tickets\n',
    solution: 'SELECT passenger_id, COUNT(*) AS tickets, SUM(price) AS spent FROM tickets WHERE price >= 20 GROUP BY passenger_id HAVING COUNT(*) >= 3',
    also: "INSERT INTO tickets VALUES (25, 114, 2, 'standard', 20), (26, 114, 6, 'standard', 19)",
    hints: ['The price belongs to a single ticket, so test it in `WHERE price >= 20`.', 'Then `GROUP BY passenger_id`, with `COUNT(*) AS tickets` and `SUM(price) AS spent`.', 'The number of tickets only exists after grouping: `HAVING COUNT(*) >= 3`.'],
    takeaway: 'If you can say it about one row, it’s `WHERE`. If you have to count first, it’s `HAVING`.',
  },

  'sql-case': {
    mode: 'write', tables: ['trips'],
    story: '“27” means nothing to the minister. “Very late” does. The press office needs words, not minutes.',
    learn: [
      '`CASE WHEN … THEN … ELSE … END` picks a value for each row. The first test that’s true wins, so the order matters.',
      'Name the result with `AS`. In Postgres, you can then use that name in `GROUP BY` and `ORDER BY`.',
      'To count only some of the rows, there’s an even shorter way: `COUNT(*) FILTER (WHERE delay_min > 15)`.',
    ],
    example: "SELECT name, top_speed,\n  CASE\n    WHEN top_speed >= 250 THEN 'fast'\n    WHEN top_speed >= 150 THEN 'medium'\n    ELSE 'slow'\n  END AS pace\nFROM trains;",
    visual: film('trains', ['name', 'top_speed'], rowsOf('trains'))
      .step([7], 'Eight trains, and a number for each.', { hot: ['top_speed'] })
      .step([3], 'The first test: 250 or more? For three trains that’s true, so they’re “fast”.', ({ rows }) => ({ cols: ['name', 'top_speed', 'pace'], other: ['pace'], rows: rows.map(r => ({ ...r, pace: r.top_speed >= 250 ? 'fast' : '…' })), off: rows.filter(r => r.top_speed < 250).map(r => r.key) }))
      .step([4], 'The others go on to the next test: 150 or more?', ({ rows }) => ({ other: ['pace'], rows: rows.map(r => ({ ...r, pace: r.top_speed >= 150 ? paceOf(r) : '…' })), off: rows.filter(r => r.top_speed < 150).map(r => r.key) }))
      .step([5], 'Whoever is still left gets the `ELSE`.', ({ rows }) => ({ other: ['pace'], rows: rows.map(r => ({ ...r, pace: paceOf(r) })) }))
      .step([6], '`END AS pace` closes it, and gives the new column its name.', { hot: ['pace'] }).done(),
    task: 'Take all trips that have `arrived`. A delay of up to 5 minutes is `on time`, up to 15 is `late`, and more is `very late`. Show each `verdict`, and how many `trips` got it.',
    starter: "SELECT\n  CASE\n    WHEN delay_min <= 5 THEN 'on time'\n    \n  END AS verdict,\n  \nFROM trips\n",
    solution: "SELECT CASE WHEN delay_min <= 5 THEN 'on time' WHEN delay_min <= 15 THEN 'late' ELSE 'very late' END AS verdict, COUNT(*) AS trips FROM trips WHERE status = 'arrived' GROUP BY verdict",
    also: `${TRIP_COLUMNS} (201, 1, 1, 3, '2026-03-04 07:15', 5, 'arrived'), (202, 1, 1, 3, '2026-03-04 08:15', 15, 'arrived'), (203, 1, 1, 3, '2026-03-04 09:15', 16, 'arrived')`,
    hints: ['Add a second `WHEN delay_min <= 15 THEN \'late\'`, and then `ELSE \'very late\'`.', 'Count with `COUNT(*) AS trips`, and keep only `WHERE status = \'arrived\'`.', 'One group for each word: `GROUP BY verdict`.'],
    takeaway: 'Rules like “late means more than 5 minutes” belong in one place. A query is often a good one.',
  },

  'sql-dates': {
    mode: 'write', tables: [], ...SALES,
    story: 'Finance wants the takings for the week, day by day. Last month’s report forgot everything that was sold on the last evening.',
    learn: [
      'A `timestamp` is a day **and** a time. `sold_at::date` cuts off the time, so you can group by day.',
      'For a whole week, ask for “from this day, and before that day”: `sold_at >= \'2026-03-02\' AND sold_at < \'2026-03-09\'`.',
      '`BETWEEN` is a trap here. `\'2026-03-08\'` means midnight at the start of that day, so everything later on the 8th is missing.',
      '`EXTRACT(hour FROM sold_at)` gives a single part, and `date_trunc(\'month\', sold_at)` the first day of the month.',
    ],
    example: "SELECT departs_at::date AS day, COUNT(*) AS trips\nFROM trips\nWHERE departs_at >= '2026-03-02'\n  AND departs_at < '2026-03-04'\nGROUP BY day\nORDER BY day;",
    visual: film('trips', ['id', 'departs_at'], rowsOf('trips', [104, 105, 106, 107, 108, 109, 110]))
      .step([2], 'Each trip has a day and a time.', { hot: ['departs_at'] })
      .step([3, 4], 'From the start of 2 March to just before the 4th: all of these are in it.', { hot: ['departs_at'] })
      .step([1], '`::date` cuts off the time. Now trips of the same day have the same value.', ({ rows }) => ({ cols: ['id', 'departs_at', 'day'], other: ['day'], rows: rows.map(r => ({ ...r, day: r.departs_at.slice(0, 10) })), tint: 'day' }))
      .step([5], 'So they can go into one pile for each day.', both(pile('day', items => ({ trips: items.length })), { cols: ['day', 'trips'], tint: 'day' }))
      .step([6], 'And the days come in order.', sortBy('day')).done({ only: { trips: [104, 105, 106, 107, 108, 109, 110] } }),
    task: 'For the week from 2 to 8 March 2026, show each `day` with sales, and the sum of its amounts as `takings`. The first day comes first.',
    starter: 'SELECT \nFROM sales\n',
    solution: "SELECT sold_at::date AS day, SUM(amount) AS takings FROM sales WHERE sold_at >= '2026-03-02' AND sold_at < '2026-03-09' GROUP BY day ORDER BY day", ordered: true,
    hints: ['Cut off the time with `sold_at::date AS day`, and add `SUM(amount) AS takings`.', 'The week ends before the 9th begins: `sold_at >= \'2026-03-02\' AND sold_at < \'2026-03-09\'`.', 'Finish with `GROUP BY day` and `ORDER BY day`.'],
    takeaway: '“From, and before the next” works for days, months and years, and never forgets the last evening.',
  },
}

const CLASSES = `SELECT class, COUNT(*) AS tickets, SUM(price) AS revenue, ROUND(AVG(price), 2) AS average
FROM tickets
GROUP BY class
ORDER BY revenue DESC, class`
const DAYS = `SELECT
  departs_at::date AS day,
  COUNT(*) AS trips,
  COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
  ROUND(AVG(delay_min) FILTER (WHERE status <> 'cancelled'), 1) AS average_delay
FROM trips
GROUP BY day
ORDER BY day`
const VERDICTS = `SELECT
  CASE
    WHEN delay_min <= 5 THEN 'on time'
    WHEN delay_min <= 15 THEN 'late'
    ELSE 'very late'
  END AS verdict,
  COUNT(*) AS trips
FROM trips
WHERE status = 'arrived'
GROUP BY verdict
ORDER BY MIN(delay_min)`

const build = {
  intro: 'The morning sheet was a success, so now the managers want numbers. How much did we earn? Which days were bad? Three more files, and each turns many rows into a few.',
  steps: [
    '`reports/earnings.sql` has one row for each ticket class: `class`, `tickets` (how many), `revenue` (the sum) and `average` (the average price, rounded to 2 decimals with `ROUND(…, 2)`). The class that earns the most comes first.',
    '`reports/days.sql` has one row for each day: `day`, `trips` (all that were planned), `cancelled` (how many of them were), and `average_delay` of the trips that weren’t cancelled, rounded to 1 decimal. The first day comes first.',
    '`reports/punctuality.sql` has a row for each `verdict`, and how many `trips` got it. It counts trips that have arrived: up to 5 minutes is `on time`, up to 15 `late`, more is `very late`. They come in this order, from good to bad.',
  ],
  tables: RAILWAY,
  adds: { 'reports/earnings.sql': '', 'reports/days.sql': '', 'reports/punctuality.sql': '' },
  solution: {
    ...m1.build.solution,
    'reports/earnings.sql': `-- What each ticket class earns.\n${CLASSES};\n`,
    'reports/days.sql': `-- How each day went: planned, cancelled, and how late the others were.\n${DAYS};\n`,
    'reports/punctuality.sql': `-- How many trips were on time, late and very late.\n${VERDICTS};\n`,
  },
  checks: [
    ...works(
      report('What each class earns', 'reports/earnings.sql', CLASSES),
      report('How each day went', 'reports/days.sql', DAYS),
      report('How many were on time', 'reports/punctuality.sql', VERDICTS),
    ),
    ...careful(
      report('A new ticket class appears by itself', 'reports/earnings.sql', CLASSES, { after: "INSERT INTO tickets VALUES (25, 101, 5, 'sleeper', 500), (26, 101, 6, 'sleeper', 400.55), (27, 101, 7, 'sleeper', 300)" }),
      report('A day on which nothing ran still shows up', 'reports/days.sql', DAYS, { after: `${TRIP_COLUMNS} (201, 1, 1, 3, '2026-03-01 23:59', 0, 'cancelled'), (202, 1, 1, 3, '2026-03-01 00:00', 7, 'cancelled')` }),
      report('The delay of a cancelled trip doesn’t count', 'reports/days.sql', DAYS, { after: "UPDATE trips SET delay_min = 90 WHERE status = 'cancelled'" }),
      report('5 and 15 minutes are on the better side', 'reports/punctuality.sql', VERDICTS, { after: `${TRIP_COLUMNS} (201, 1, 1, 3, '2026-03-04 07:15', 5, 'arrived'), (202, 1, 1, 3, '2026-03-04 08:15', 15, 'arrived'), (203, 1, 1, 3, '2026-03-04 09:15', 16, 'arrived'), (204, 1, 1, 3, '2026-03-04 10:15', 6, 'arrived')` }),
      report('From good to bad, whatever the numbers', 'reports/punctuality.sql', VERDICTS, { after: "UPDATE trips SET delay_min = 30 WHERE id IN (101, 103, 104, 106, 108)" }),
      report('The reports of module 1 still work', 'reports/worst-delays.sql', m1.build.solution['reports/worst-delays.sql'], { after: "UPDATE trips SET status = 'cancelled' WHERE id = 112" }),
    ),
    ...tidy(...NEAT, ['The names tell you what’s in the columns', code => !/\?column\?/.test(code) && (code.match(/\b(count|sum|round)\s*\(/gi) ?? []).length <= (code.match(/\bas\s+\w+/gi) ?? []).length * 2, 'Give every calculated column a name with `AS`.']),
  ],
  hints: ['`earnings.sql` is `GROUP BY class` with three calculations after `SELECT`. Give each one its name with `AS`.', 'For `days.sql`, count only some rows with `COUNT(*) FILTER (WHERE status = \'cancelled\')`. `FILTER` works after `AVG(delay_min)` too, inside of `ROUND(…, 1)`.', 'To sort words from good to bad, sort by the smallest delay in each group: `ORDER BY MIN(delay_min)`.'],
  takeaway: 'You turned 24 tickets and 16 trips into eight rows that a manager can read over coffee. With 24 million, the queries would be the same.',
}

const test = {
  questions: [
    ask('What’s the difference between `WHERE` and `HAVING`?', ['`WHERE` tests rows before grouping, `HAVING` tests groups after it', 'They’re the same', '`HAVING` is faster', '`WHERE` only works with text'], 'So a count can only be tested in `HAVING`, because it doesn’t exist before.'),
    ask('What’s wrong with this query?', ['Postgres doesn’t know which `name` to show for a kind', '`COUNT(*)` needs a column', '`GROUP BY` must come first', 'Nothing'], 'There are several trains of each kind. Group by `name` as well, or use something like `MIN(name)`.', 'SELECT kind, name, COUNT(*)\nFROM trains\nGROUP BY kind;'),
    ask('10 passengers, 3 of them without an email. What’s `COUNT(email)`?', ['7', '10', '3', '`NULL`'], '`COUNT(*)` counts rows. `COUNT(email)` counts only the ones that have a value.'),
    ask('What’s the average of 10, 20 and `NULL`?', ['15', '10', '`NULL`', '0'], '`AVG` skips missing values. If they should count as 0, you have to say so.'),
    ask('A delay of 30 minutes. What does this give?', ['`late`', '`very late`', 'Both', 'An error'], 'The first test that’s true wins, and 30 is more than 5. Put the strictest test first.', "CASE\n  WHEN delay_min > 5 THEN 'late'\n  WHEN delay_min > 15 THEN 'very late'\nEND"),
    ask('A `CASE` has no `ELSE`, and no test is true. What do you get?', ['`NULL`', 'An error', 'An empty text', 'The last value'], 'So write an `ELSE`, even if it can never happen.'),
    ask('Which one finds all sales in March 2026?', ['`sold_at >= \'2026-03-01\' AND sold_at < \'2026-04-01\'`', '`sold_at BETWEEN \'2026-03-01\' AND \'2026-03-31\'`', '`sold_at = \'2026-03\'`', '`sold_at LIKE \'2026-03%\'`'], 'With `BETWEEN`, everything after midnight on the 31st is missing.'),
    ask('What does `sold_at::date` do?', ['It cuts off the time', 'It changes the table', 'It adds a day', 'It turns text into a number'], '`::` changes the type of a value, only in the result.'),
    ask('How do you count only the cancelled trips, next to the count of all?', ['`COUNT(*) FILTER (WHERE status = \'cancelled\')`', '`COUNT(status = \'cancelled\')`', '`COUNT(*) WHERE status = \'cancelled\'`', '`COUNT(cancelled)`'], '`COUNT(status = \'cancelled\')` looks right, but counts every row, because `false` is a value too.'),
    ask('`SUM(price)` over no rows at all gives …', ['`NULL`', '0', 'An error', 'An empty text'], 'That surprises many people. `COUNT(*)` gives 0, but `SUM` gives `NULL`.'),
    ask('In which order does the database work?', ['`WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`', '`GROUP BY`, `WHERE`, `ORDER BY`, `HAVING`', '`HAVING`, `WHERE`, `GROUP BY`, `ORDER BY`', '`ORDER BY`, `GROUP BY`, `WHERE`, `HAVING`'], 'You also write them in this order.'),
  ],
  tasks: [
    {
      name: 'Seats per kind', tables: ['trains'],
      task: 'For each `kind` of train, show the number of `trains`, and all their `seats` together. Keep only kinds with more than 300 seats, and start with the most seats.',
      starter: 'SELECT kind, \nFROM trains\n',
      solution: 'SELECT kind, COUNT(*) AS trains, SUM(capacity) AS seats FROM trains GROUP BY kind HAVING SUM(capacity) > 300 ORDER BY seats DESC', ordered: true,
      also: "INSERT INTO trains VALUES (9, 'Lark', 'local', 100, 90, 2015), (10, 'Night Owl', 'sleeper', 300, 200, 2015)",
    },
    {
      name: 'Morning, noon and night', tables: ['trips'],
      task: 'Trips that leave before 10:00 are `morning`, before 16:00 `day`, and later ones `evening`. Show each `part`, and its number of `trips`.',
      starter: 'SELECT\n  \nFROM trips\n',
      solution: "SELECT CASE WHEN EXTRACT(hour FROM departs_at) < 10 THEN 'morning' WHEN EXTRACT(hour FROM departs_at) < 16 THEN 'day' ELSE 'evening' END AS part, COUNT(*) AS trips FROM trips GROUP BY part",
      also: `${TRIP_COLUMNS} (201, 1, 1, 3, '2026-03-04 09:59', 5, 'arrived'), (202, 1, 1, 3, '2026-03-04 10:00', 15, 'arrived'), (203, 1, 1, 3, '2026-03-04 16:00', 16, 'arrived')`,
    },
    {
      name: 'Busy stations', tables: ['trips'],
      task: 'For each `destination_id`, show the number of trips as `arrivals` and the longest delay as `worst`. Count only trips with status `arrived`, and keep stations with at least 2. Order them by `destination_id`.',
      starter: 'SELECT destination_id, \nFROM trips\n',
      solution: "SELECT destination_id, COUNT(*) AS arrivals, MAX(delay_min) AS worst FROM trips WHERE status = 'arrived' GROUP BY destination_id HAVING COUNT(*) >= 2 ORDER BY destination_id", ordered: true,
      also: "UPDATE trips SET status = 'arrived' WHERE id = 114; UPDATE trips SET delay_min = 99, status = 'cancelled' WHERE id = 109",
    },
    {
      name: 'First day of the month', tables: [], ...SALES,
      task: 'For each `day` with sales, show how many there were as `sales`, and the largest amount as `largest`. Keep only days with more than one sale, and start with the last day.',
      starter: 'SELECT \nFROM sales\n',
      solution: 'SELECT sold_at::date AS day, COUNT(*) AS sales, MAX(amount) AS largest FROM sales GROUP BY day HAVING COUNT(*) > 1 ORDER BY day DESC', ordered: true,
      also: "INSERT INTO sales VALUES (11, '2026-03-09 23:59', 5), (12, '2026-03-07 23:59', 100)",
    },
  ],
}

export default { lessons, build, test }
