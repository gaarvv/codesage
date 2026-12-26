// Module 3: answers that live in more than one table.
import { ask, careful, tidy, works } from '../../checks.js'
import { both, failing, film, keep } from '../../film.js'
import m2 from './m2.js'
import { NEAT, RAILWAY, report, rowsOf, stationOf } from './parts.js'

const TRIP = 'INSERT INTO trips (id, train_id, origin_id, destination_id, departs_at, delay_min, status) VALUES'

const lessons = {
  'sql-three': {
    mode: 'write', tables: ['tickets', 'trips', 'trains', 'passengers'],
    story: 'A hat was found in first class. Now the lost property office wants to know who sat on which train.',
    learn: [
      'Each `JOIN` adds one more table. Follow the ids like a trail: the ticket knows its trip, and the trip knows its train.',
      'You can join the same table twice, under two short names. A trip needs that for where it starts and where it ends.',
      'A join repeats rows. A trip with three tickets shows up three times, so `COUNT(*)` counts tickets. `COUNT(DISTINCT t.id)` counts each trip once.',
    ],
    example: 'SELECT t.id, a.name AS origin, b.name AS destination\nFROM trips t\nJOIN stations a ON a.id = t.origin_id\nJOIN stations b ON b.id = t.destination_id\nWHERE t.delay_min > 15;',
    visual: film('trips', ['id', 'origin_id', 'destination_id'], rowsOf('trips', [105, 109, 112]))
      .step([2, 5], 'Three trips were very late. Each has two station ids.', { hot: ['origin_id', 'destination_id'] })
      .step([3], 'The first join looks up `origin_id`, and calls that station `a`.', ({ rows }) => ({ cols: ['id', 'origin_id', 'destination_id', 'a.name'], other: ['a.name'], hot: ['origin_id'], rows: rows.map(r => ({ ...r, 'a.name': stationOf(r.origin_id) })) }))
      .step([4], 'The second looks up `destination_id` in the same table, and calls it `b`.', ({ rows }) => ({ cols: ['id', 'origin_id', 'destination_id', 'a.name', 'b.name'], other: ['a.name', 'b.name'], hot: ['destination_id'], rows: rows.map(r => ({ ...r, 'b.name': stationOf(r.destination_id) })) }))
      .step([1], '`AS` gives both columns a name that makes sense.', ({ rows }) => ({ cols: ['id', 'origin', 'destination'], rows: rows.map(r => ({ key: r.key, id: r.id, origin: r['a.name'], destination: r['b.name'] })) })).done(),
    task: 'For every `first` class ticket, show the name of the passenger as `passenger`, and the name of the train as `train`.',
    starter: 'SELECT p.name AS passenger, \nFROM tickets k\nJOIN passengers p ON p.id = k.passenger_id\n',
    solution: "SELECT p.name AS passenger, n.name AS train FROM tickets k JOIN passengers p ON p.id = k.passenger_id JOIN trips t ON t.id = k.trip_id JOIN trains n ON n.id = t.train_id WHERE k.class = 'first'",
    also: `${TRIP} (201, 8, 1, 3, '2026-03-04 07:15', 5, 'arrived'); INSERT INTO tickets VALUES (25, 201, 3, 'first', 80), (26, 201, 5, 'standard', 40)`,
    hints: ['The ticket doesn’t know its train, but the trip does. So join `trips t ON t.id = k.trip_id` first.', 'Then `JOIN trains n ON n.id = t.train_id`, and show `n.name AS train`.', 'At the end, keep only `WHERE k.class = \'first\'`.'],
    takeaway: 'Four tables, three joins. If you can draw the trail from one id to the next, you can write the query.',
  },

  'sql-subquery': {
    mode: 'write', tables: ['trips', 'stations'],
    story: 'Everyone says Northam is always late. Is it? Compare its trips with the average.',
    learn: [
      'A query in brackets can stand in for a value: `delay_min > (SELECT AVG(delay_min) FROM trips)`. It runs first, and gives one number.',
      'It can also stand in for a list: `origin_id IN (SELECT id FROM stations WHERE …)`.',
      'You can’t write `WHERE delay_min > AVG(delay_min)`. `WHERE` looks at one row at a time, and an average needs them all.',
    ],
    example: 'SELECT name, capacity\nFROM trains\nWHERE capacity > (\n  SELECT AVG(capacity) FROM trains\n);',
    visual: film('trains', ['name', 'capacity'], rowsOf('trains'))
      .step([4], 'The query in the brackets runs first, over all eight trains.', { hot: ['capacity'] })
      .step([4], 'It gives a single number.', { title: 'the average', cols: ['avg'], rows: [{ key: 'avg', avg: 268.75 }] })
      .step([3], 'Now the outer query is simply `capacity > 268.75`.', now => both({ title: 'trains', cols: ['name', 'capacity'], rows: rowsOf('trains') }, failing(r => r.capacity > 268.75), { hot: ['capacity'] })(now))
      .step([1, 3], 'Three trains have more seats than the average train.', keep(r => r.capacity > 268.75)).done(),
    task: 'Show the `id` and `delay_min` of all trips that start in the city `Northam`, and that have a longer delay than the average of **all** trips.',
    starter: "SELECT id, delay_min\nFROM trips\nWHERE origin_id IN (\n  SELECT id FROM stations WHERE \n)\n",
    solution: "SELECT id, delay_min FROM trips WHERE origin_id IN (SELECT id FROM stations WHERE city = 'Northam') AND delay_min > (SELECT AVG(delay_min) FROM trips)",
    also: `${TRIP} (201, 1, 4, 3, '2026-03-04 07:15', 90, 'arrived'), (202, 1, 3, 1, '2026-03-04 09:15', 11, 'arrived')`,
    hints: ['The first brackets need the stations of the city: `WHERE city = \'Northam\'`.', 'Add a second test: `AND delay_min > ( … )`.', 'In those brackets: `SELECT AVG(delay_min) FROM trips`.'],
    takeaway: 'Write the inner query first and run it on its own. Once it’s right, put brackets around it.',
  },

  'sql-exists': {
    mode: 'write', tables: ['passengers', 'tickets', 'trips'],
    story: 'Some people have an account, but never got anywhere. Marketing wants to send them a voucher, and nobody else.',
    learn: [
      '`EXISTS (SELECT …)` asks whether the inner query finds anything at all. It’s a yes or no for each row, so nothing gets repeated.',
      'The inner query can use the outer row: `k.passenger_id = p.id`. What it selects doesn’t matter, so people write `SELECT 1`.',
      '`NOT EXISTS` finds the ones without a match. `NOT IN` looks similar, but if the list has a single `NULL`, it finds nothing.',
      '`LEFT JOIN … WHERE x.id IS NULL` works as well. Any other condition then has to go into the `ON`, or it throws out the rows you’re looking for.',
    ],
    example: 'SELECT s.name\nFROM stations s\nWHERE EXISTS (\n  SELECT 1\n  FROM trips t\n  WHERE t.destination_id = s.id\n    AND t.delay_min > 15\n);',
    visual: film('stations', ['id', 'name'], rowsOf('stations'))
      .step([2], 'Which stations had to wait more than 15 minutes for a train?')
      .step([4, 5, 6, 7], 'For each station, Postgres looks for one late trip that ends there.', ({ rows }) => ({ cols: ['id', 'name', 'late trip?'], other: ['late trip?'], rows: rows.map(r => ({ ...r, 'late trip?': [1, 4, 7].includes(r.id) ? 'found one' : 'none' })) }))
      .step([3], '`EXISTS` only cares whether there was one. Two or ten make no difference.', both(failing(r => r['late trip?'] === 'found one'), { hot: ['late trip?'], other: ['late trip?'] }))
      .step([1, 3], 'So every station appears once at most.', both(keep(r => r['late trip?'] === 'found one'), { cols: ['name'] })).done(),
    task: 'Show the `name` of every passenger who never travelled: there’s no ticket of theirs for a trip with the status `arrived`.',
    starter: 'SELECT p.name\nFROM passengers p\nWHERE NOT EXISTS (\n  SELECT 1\n  FROM tickets k\n  JOIN trips t ON t.id = k.trip_id\n  \n);\n',
    solution: "SELECT p.name FROM passengers p WHERE NOT EXISTS (SELECT 1 FROM tickets k JOIN trips t ON t.id = k.trip_id WHERE k.passenger_id = p.id AND t.status = 'arrived')",
    also: "UPDATE trips SET status = 'cancelled' WHERE id IN (103, 104); INSERT INTO passengers VALUES (11, 'Kit Rowe', NULL, 'standard', NULL)",
    hints: ['Inside, you need two conditions: the ticket belongs to this passenger, and the trip has arrived.', 'Connect it to the outer row with `WHERE k.passenger_id = p.id`.', 'Then add `AND t.status = \'arrived\'`.'],
    takeaway: 'Joins bring columns together. `EXISTS` answers a question. If you don’t need the other table’s columns, ask the question.',
  },
}

const TRAINS = `SELECT
  n.name AS train,
  n.kind,
  COUNT(DISTINCT t.id) AS trips,
  COUNT(k.id) AS tickets
FROM trains n
LEFT JOIN trips t ON t.train_id = n.id AND t.status <> 'cancelled'
LEFT JOIN tickets k ON k.trip_id = t.id
GROUP BY n.id
ORDER BY tickets DESC, train`
const PASSENGERS = `SELECT
  p.name,
  p.tier,
  s.name AS home,
  COUNT(t.id) AS journeys
FROM passengers p
LEFT JOIN stations s ON s.id = p.home_station_id
LEFT JOIN tickets k ON k.passenger_id = p.id
LEFT JOIN trips t ON t.id = k.trip_id AND t.status = 'arrived'
GROUP BY p.id, s.id
ORDER BY journeys DESC, p.name`
const ROUTES = `SELECT
  a.name AS origin,
  b.name AS destination,
  COUNT(*) AS trips,
  ROUND(AVG(t.delay_min), 1) AS average_delay
FROM trips t
JOIN stations a ON a.id = t.origin_id
JOIN stations b ON b.id = t.destination_id
WHERE t.status <> 'cancelled'
GROUP BY a.id, b.id
ORDER BY trips DESC, origin, destination`

const build = {
  intro: 'So far, every report looked into one table. The next three put the pieces together. The hard part is the quiet ones: trains that never moved and people who never travelled must be on the list too.',
  steps: [
    '`reports/trains.sql` has a row for **every** train: its name as `train`, its `kind`, the number of `trips` it made, and the number of `tickets` sold for them. Cancelled trips don’t count. Most tickets first, then in order of the name.',
    '`reports/passengers.sql` has a row for **every** passenger: `name`, `tier`, the name of their home station as `home` (empty if they have none), and their `journeys`, which are tickets for trips that have `arrived`. Most journeys first, then in order of the name.',
    '`reports/routes.sql` has a row for each route: the names of its stations as `origin` and `destination`, the number of `trips`, and the `average_delay` rounded to 1 decimal. Leave out cancelled trips. Most trips first, then in order of `origin` and `destination`.',
  ],
  tables: RAILWAY,
  adds: { 'reports/trains.sql': '', 'reports/passengers.sql': '', 'reports/routes.sql': '' },
  solution: {
    ...m2.build.solution,
    'reports/trains.sql': `-- What every train did, with the ones that stood still.\n${TRAINS};\n`,
    'reports/passengers.sql': `-- Every passenger, and how often they really travelled.\n${PASSENGERS};\n`,
    'reports/routes.sql': `-- Which routes are used most, and how late they run.\n${ROUTES};\n`,
  },
  checks: [
    ...works(
      report('Every train', 'reports/trains.sql', TRAINS),
      report('Every passenger', 'reports/passengers.sql', PASSENGERS),
      report('Every route', 'reports/routes.sql', ROUTES),
    ),
    ...careful(
      report('A trip with many tickets is still one trip', 'reports/trains.sql', TRAINS, { after: "INSERT INTO tickets SELECT 100 + n, 111, 1 + n % 10, 'standard', 9 FROM generate_series(1, 30) n" }),
      report('A train whose trips were all cancelled stays on the list', 'reports/trains.sql', TRAINS, { after: "UPDATE trips SET status = 'cancelled' WHERE train_id = 5" }),
      report('A trip without any tickets counts as a trip', 'reports/trains.sql', TRAINS, { after: `${TRIP} (201, 8, 1, 3, '2026-03-04 07:15', 5, 'arrived'), (202, 8, 1, 3, '2026-03-04 09:15', 5, 'arrived')` }),
      report('Two trains with the same name stay apart', 'reports/trains.sql', TRAINS, { after: `INSERT INTO trains VALUES (9, 'Kestrel', 'regional', 100, 100, 2020); ${TRIP} (201, 9, 1, 3, '2026-03-04 07:15', 5, 'arrived')` }),
      report('A ticket for a cancelled trip isn’t a journey', 'reports/passengers.sql', PASSENGERS, { after: "UPDATE trips SET status = 'cancelled' WHERE id IN (101, 108)" }),
      report('A new passenger appears right away', 'reports/passengers.sql', PASSENGERS, { after: "INSERT INTO passengers VALUES (11, 'Abel Moreau', NULL, 'gold', NULL)" }),
      report('There and back are two routes', 'reports/routes.sql', ROUTES, { after: `${TRIP} (201, 1, 3, 1, '2026-03-04 07:15', 55, 'arrived'), (202, 1, 3, 1, '2026-03-04 09:15', 5, 'arrived'), (203, 1, 8, 1, '2026-03-04 09:15', 5, 'cancelled')` }),
    ),
    ...tidy(...NEAT, ['Tables are connected with JOIN', code => !/\bfrom\s+\w+(\s+\w+)?\s*,/i.test(code), 'Write `JOIN … ON …` instead of a comma between the tables. Then nobody can forget the condition.']),
  ],
  hints: ['Start from the table that must be complete, and use `LEFT JOIN` for everything after it.', 'A condition on the second table goes into its `ON`: `LEFT JOIN trips t ON t.train_id = n.id AND t.status <> \'cancelled\'`. In `WHERE`, it would remove the trains without trips.', 'Count what you mean: `COUNT(DISTINCT t.id)` for trips, `COUNT(k.id)` for tickets. Both skip empty rows, so quiet trains get 0. Group by the id, because two trains can share a name.'],
  takeaway: 'Most wrong reports have the right columns and lost or doubled rows. Now you know both traps, and how to check for them.',
}

const test = {
  questions: [
    ask('Tickets has 24 rows. A trip can’t be missing. How many rows does this give?', ['24', '16', '40', '384'], 'Each ticket finds exactly one trip, so the number of tickets decides.', 'SELECT *\nFROM tickets k\nJOIN trips t ON t.id = k.trip_id;'),
    ask('Which join keeps trains that have no trips?', ['`FROM trains LEFT JOIN trips`', '`FROM trains JOIN trips`', '`FROM trips LEFT JOIN trains`', 'None of them'], '`LEFT JOIN` keeps every row of the table that’s written on its left.'),
    ask('This should list all trains with their trips from March. Why are quiet trains missing?', ['The `WHERE` throws out rows where the trip is empty', '`LEFT JOIN` needs `DISTINCT`', '`trains` must be second', 'They aren’t missing'], 'For a train without trips, `t.departs_at` is `NULL`, and `NULL >= …` isn’t true. Put the condition into the `ON`.', "SELECT n.name, t.id\nFROM trains n\nLEFT JOIN trips t ON t.train_id = n.id\nWHERE t.departs_at >= '2026-03-01';"),
    ask('A trip has 3 tickets. After joining trips to tickets, what does `COUNT(*)` say for this trip?', ['3', '1', '4', '0'], 'The join repeats the trip for each ticket. For trips, use `COUNT(DISTINCT t.id)`.'),
    ask('For a train without trips, `LEFT JOIN trips t` gives one row. What does `COUNT(t.id)` say?', ['0', '1', '`NULL`', 'An error'], '`t.id` is `NULL` there, and `COUNT` of a column skips `NULL`. `COUNT(*)` would say 1.'),
    ask('How do you show both station names of a trip?', ['Join `stations` twice, with two short names', 'Join `stations` once, and it finds both', 'It needs two queries', 'With `UNION`'], 'Like `JOIN stations a …` and `JOIN stations b …`.'),
    ask('What’s wrong with `WHERE price > AVG(price)`?', ['`WHERE` sees one row at a time, so there’s no average yet', '`AVG` only works on whole numbers', '`>` can’t compare prices', 'Nothing'], 'Write `price > (SELECT AVG(price) FROM tickets)`.'),
    ask('One home station in the inner list is `NULL`. What does this return?', ['Nothing at all', 'All stations without a passenger', 'All stations', 'An error'], 'Is 8 different from an unknown value? Postgres can’t say yes, so no row passes. `NOT EXISTS` doesn’t have this problem.', 'SELECT name\nFROM stations\nWHERE id NOT IN (\n  SELECT home_station_id FROM passengers\n);'),
    ask('What does `EXISTS (SELECT 1 …)` give back?', ['True or false', 'The number 1', 'All rows that were found', 'The first row'], 'It stops looking as soon as it finds one.'),
    ask('Why does a ticket store `trip_id` instead of the time and the train?', ['So that a change to the trip is made in one place', 'Because text isn’t allowed there', 'To make queries shorter', 'Because joins are free'], 'If the time was copied to every ticket, some copies would be wrong sooner or later.'),
    ask('What happens if you forget the `ON` and write `FROM trains, trips`?', ['Every train is paired with every trip', 'Postgres guesses the right column', 'You only get trains', 'You get no rows'], '8 trains and 16 trips make 128 rows, and most of them are nonsense.'),
  ],
  tasks: [
    {
      name: 'The departure board', tables: ['trips', 'trains', 'stations'],
      task: 'For all trips with the status `scheduled`, show the `id`, the name of the train as `train`, and the name of the station it goes to as `destination`. The first to leave comes first.',
      starter: 'SELECT t.id, \nFROM trips t\n',
      solution: "SELECT t.id, n.name AS train, s.name AS destination FROM trips t JOIN trains n ON n.id = t.train_id JOIN stations s ON s.id = t.destination_id WHERE t.status = 'scheduled' ORDER BY t.departs_at", ordered: true,
      also: `${TRIP} (99, 8, 1, 8, '2026-03-05 07:15', 0, 'scheduled')`,
    },
    {
      name: 'The end of the line', tables: ['stations', 'trips'],
      task: 'Show the `name` and `city` of all stations where no trip ends.',
      starter: 'SELECT s.name, s.city\nFROM stations s\n',
      solution: 'SELECT s.name, s.city FROM stations s WHERE NOT EXISTS (SELECT 1 FROM trips t WHERE t.destination_id = s.id)',
      also: 'UPDATE trips SET destination_id = 1 WHERE destination_id = 6',
    },
    {
      name: 'Big spenders', tables: ['passengers', 'tickets'],
      task: 'Show the `name` of every passenger who has a ticket that cost more than the average ticket. Each name appears only once.',
      starter: 'SELECT p.name\nFROM passengers p\n',
      solution: 'SELECT p.name FROM passengers p WHERE EXISTS (SELECT 1 FROM tickets k WHERE k.passenger_id = p.id AND k.price > (SELECT AVG(price) FROM tickets))',
      also: "INSERT INTO tickets VALUES (25, 101, 10, 'first', 900)",
    },
    {
      name: 'Who buys what', tables: ['passengers', 'tickets'],
      task: 'For each `tier`, show how many `people` have it, and how many `tickets` they bought together. A passenger without tickets still counts as a person.',
      starter: 'SELECT p.tier, \nFROM passengers p\n',
      solution: 'SELECT p.tier, COUNT(DISTINCT p.id) AS people, COUNT(k.id) AS tickets FROM passengers p LEFT JOIN tickets k ON k.passenger_id = p.id GROUP BY p.tier',
      also: "INSERT INTO passengers VALUES (11, 'Kit Rowe', NULL, 'platinum', NULL)",
    },
  ],
}

export default { lessons, build, test }
