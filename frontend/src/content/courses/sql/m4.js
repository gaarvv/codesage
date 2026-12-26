// Module 4: changing data, and proving that it was the right data.
import { ask, careful, tidy, works } from '../../checks.js'
import { both, failing, film, keep, sortBy } from '../../film.js'
import m3 from './m3.js'
import { check, NEAT, own, RAILWAY, report, rowsFrom, rowsOf } from './parts.js'

const TRIP = 'INSERT INTO trips (id, train_id, origin_id, destination_id, departs_at, delay_min, status) VALUES'
const SCANS = own('gate_scans', 'Every tap at a ticket gate', [['id', 'int primary key'], ['card', 'text not null'], ['scanned_at', 'timestamp not null'], ['disputed', 'boolean not null']], [
  [1, 'C-1042', '2026-01-14 08:02', false], [2, 'C-2210', '2026-01-30 17:41', true], [3, 'C-1042', '2026-02-11 08:05', false], [4, 'C-0093', '2026-02-28 23:59', false],
  [5, 'C-2210', '2026-03-01 00:00', false], [6, 'C-1042', '2026-03-02 08:01', false], [7, 'C-0093', '2026-03-02 19:26', true],
])
const BOARD = own('board', 'What the departure board knows right now', [['id', 'int primary key'], ['destination', 'text not null'], ['platform', 'text'], ['minutes', 'int not null'], ['delay', 'int']], [
  [1, 'Harbour Gate', '4', 3, null], [2, 'Westry Park', null, 12, 25], [3, 'Lakeside', '1', 15, 0], [4, 'Calder Bridge', '2', 21, 4], [5, 'Mill Lane', null, 34, null],
])
const STAFF = own('staff', 'Everybody who works for the railway', [['id', 'int primary key'], ['name', 'text not null'], ['email', 'text not null']], [
  [1, 'Otto Lind', 'otto@railway.example'], [2, 'Dev Malhotra', 'dev@post.example'], [3, 'Mara Quist', 'mara@railway.example'],
])

const lessons = {
  'sql-delete': {
    mode: 'write', tables: [], ...SCANS,
    story: 'Old gate scans have to go, because nobody may keep them for longer than needed. But two of them are part of a complaint.',
    learn: [
      '`DELETE FROM table WHERE …` removes the rows that match. Without `WHERE`, it removes **all** of them, and doesn’t ask.',
      'So write a `SELECT` with the same `WHERE` first, and look at what it finds. Then change `SELECT …` to `DELETE`.',
      'Postgres refuses to delete a row that others still point to. A passenger with tickets can’t go before the tickets do.',
      'There’s no way back once it’s done, only a backup.',
    ],
    example: 'DELETE FROM tickets\nWHERE trip_id = 101\n  AND price < 50;',
    visual: film('tickets', ['id', 'trip_id', 'price'], rowsOf('tickets', [1, 2, 3, 4, 5]))
      .step([1], 'Five tickets, for two trips.')
      .step([2], 'The first test finds the tickets for trip 101.', both(failing(r => r.trip_id === 101), { hot: ['trip_id'] }))
      .step([3], 'The second leaves out the one that cost more.', { off: [1, 4, 5], bad: [2, 3], hot: ['price'] })
      .step([1, 2, 3], 'Two rows are gone for good. The others never noticed.', keep(r => r.trip_id !== 101 || r.price >= 50))
      .done({ only: { tickets: [1, 2, 3, 4, 5] }, check: 'SELECT id, trip_id, price FROM tickets ORDER BY id' }),
    task: 'Delete all scans from before 1 March 2026, but keep the ones that are `disputed`.',
    starter: '-- Look first, then delete\nSELECT * FROM gate_scans\nWHERE ;\n',
    solution: "DELETE FROM gate_scans WHERE scanned_at < '2026-03-01' AND NOT disputed;",
    verify: 'SELECT id, card, scanned_at, disputed FROM gate_scans ORDER BY id',
    hints: ['“Before 1 March” is `scanned_at < \'2026-03-01\'`.', '`disputed` is true or false already, so the second test is just `AND NOT disputed`.', 'Once the `SELECT` finds scans 1, 3 and 4, replace `SELECT *` with `DELETE`.'],
    takeaway: 'Everyone who works with databases has a story about a `DELETE` without a `WHERE`. Look first, and you won’t have one.',
  },

  'sql-coalesce': {
    mode: 'write', tables: [], ...BOARD,
    story: 'The new departure board shows holes where the platform should be. And for some trains, it doesn’t know the time any more.',
    learn: [
      '`COALESCE(platform, \'?\')` gives the first value that isn’t `NULL`. You can list as many as you like.',
      'Calculating with `NULL` gives `NULL`: 3 + unknown is unknown. So fill the hole **before** you add: `minutes + COALESCE(delay, 0)`.',
      'The same goes for sums. `SUM` over no rows is `NULL`, and `COALESCE(SUM(price), 0)` turns that into 0.',
      'Only fill in what’s true. “No delay reported” can be 0, but an unknown age isn’t.',
    ],
    example: "SELECT name, COALESCE(email, 'ask at the desk') AS contact\nFROM passengers\nWHERE tier = 'silver'\n   OR home_station_id IS NULL;",
    visual: film('passengers', ['name', 'email'], rowsOf('passengers', [3, 7, 10]))
      .step([2, 3, 4], 'Three passengers, and two of them have no email.', { hot: ['email'] })
      .step([1], '`COALESCE` looks at the first value. If there is one, that’s the answer.', ({ rows }) => ({ cols: ['name', 'email', 'contact'], other: ['contact'], rows: rows.map(r => ({ ...r, contact: r.email ?? '…' })), off: [3, 10] }))
      .step([1], 'If it’s `NULL`, it goes on to the next.', ({ rows }) => ({ other: ['contact'], rows: rows.map(r => ({ ...r, contact: r.email ?? 'ask at the desk' })), off: [7] }))
      .step([1], 'No holes left. The table itself hasn’t changed.', { cols: ['name', 'contact'] }).done(),
    task: 'Show the `destination`, the `platform` (or `wait` where there is none yet), and `due_in`, which is the minutes plus the delay. No reported delay means no delay.',
    starter: 'SELECT destination,\n  \nFROM board\n',
    solution: "SELECT destination, COALESCE(platform, 'wait') AS platform, minutes + COALESCE(delay, 0) AS due_in FROM board",
    also: "INSERT INTO board VALUES (6, 'Foxglove Halt', NULL, 40, 3), (7, 'Abbey Fields', '9', 41, NULL)",
    hints: ['`COALESCE(platform, \'wait\') AS platform` fills the first hole.', 'Before adding the delay, turn a missing one into 0: `COALESCE(delay, 0)`.', 'Together: `minutes + COALESCE(delay, 0) AS due_in`.'],
    takeaway: 'One `NULL` makes a whole calculation `NULL`. Decide what missing means, and write it down with `COALESCE`.',
  },

  'sql-union': {
    mode: 'write', tables: ['passengers'], ...STAFF,
    story: 'There’s cake for the best passengers and for everyone who works here. One guest is both, and would like only one invitation.',
    learn: [
      '`UNION` puts the rows of two queries below each other. A join adds columns, a union adds rows.',
      'Both queries need the same number of columns, with the same types. The names come from the first one.',
      '`UNION` drops rows that are exactly the same. `UNION ALL` keeps everything, and it’s faster, because it doesn’t have to compare.',
      'There’s one `ORDER BY`, at the very end. It sorts the whole list.',
    ],
    example: "SELECT name, 'station' AS what\nFROM stations\nWHERE city = 'Westry'\nUNION ALL\nSELECT name, 'train'\nFROM trains\nWHERE kind = 'local'\nORDER BY name;",
    visual: film('stations', ['name'], rowsOf('stations', [7, 8]))
      .step([2, 3], 'The first query finds two stations.')
      .step([1], 'It adds a column that says what they are.', ({ rows }) => ({ cols: ['name', 'what'], other: ['what'], rows: rows.map(r => ({ ...r, what: 'station' })) }))
      .step([4, 5, 6, 7], '`UNION ALL` puts the trains from the second query below them.', ({ rows }) => ({ title: 'both together', other: ['what'], rows: [...rows, ...rowsOf('trains', [5, 7]).map(r => ({ key: `t${r.id}`, name: r.name, what: 'train' }))], fresh: ['t5', 't7'] }))
      .step([8], 'And `ORDER BY` sorts all four.', sortBy('name')).done(),
    task: 'Make one guest list with `name` and `email`: all `gold` passengers who have an email, and all `staff`. Nobody appears twice. Sort it by `name`.',
    starter: "SELECT name, email\nFROM passengers\nWHERE tier = 'gold'\n  AND email IS NOT NULL\n",
    solution: "SELECT name, email FROM passengers WHERE tier = 'gold' AND email IS NOT NULL UNION SELECT name, email FROM staff ORDER BY name", ordered: true,
    hints: ['The second half is `SELECT name, email FROM staff`.', 'Between the two, write `UNION`. With `UNION ALL`, one guest is on the list twice.', 'Put a single `ORDER BY name` at the very end.'],
    takeaway: 'Use `UNION ALL` unless you really need to remove doubles. It’s faster, and it never hides a row from you.',
  },
}

const TRAINS = `SELECT
  n.name AS train,
  n.kind,
  COUNT(DISTINCT t.id) AS trips,
  COUNT(k.id) AS tickets,
  COALESCE(SUM(k.price), 0) AS revenue
FROM trains n
LEFT JOIN trips t ON t.train_id = n.id AND t.status <> 'cancelled'
LEFT JOIN tickets k ON k.trip_id = t.id
GROUP BY n.id
ORDER BY revenue DESC, train`
const AUDIT = `SELECT
  n.name AS train,
  COALESCE(SUM(k.price) FILTER (WHERE t.status <> 'cancelled'), 0) AS earned,
  COALESCE(SUM(k.price) FILTER (WHERE t.status = 'cancelled'), 0) AS to_refund
FROM trains n
LEFT JOIN trips t ON t.train_id = n.id
LEFT JOIN tickets k ON k.trip_id = t.id
GROUP BY n.id
ORDER BY to_refund DESC, earned DESC, train`
const ATTENTION = `SELECT 'no email' AS problem, p.id, p.name
FROM passengers p
WHERE p.email IS NULL
UNION ALL
SELECT 'no trips', n.id, n.name
FROM trains n
WHERE NOT EXISTS (SELECT 1 FROM trips t WHERE t.train_id = n.id)
UNION ALL
SELECT 'no trips', s.id, s.name
FROM stations s
WHERE NOT EXISTS (SELECT 1 FROM trips t WHERE s.id IN (t.origin_id, t.destination_id))
ORDER BY problem, name`
const REFUND = `UPDATE tickets
SET price = 0
WHERE trip_id IN (SELECT id FROM trips WHERE status = 'cancelled');`
const CLOSE = `DELETE FROM passengers p
WHERE p.email IS NULL
  AND NOT EXISTS (SELECT 1 FROM tickets k WHERE k.passenger_id = p.id);`
const PROOF = `SELECT
  (SELECT SUM(price) FROM tickets) AS revenue,
  (SELECT COUNT(*) FROM tickets) AS tickets,
  (SELECT COUNT(*) FROM passengers) AS passengers`

const CLEAN = 'changes/clean-up.sql'
const everything = async t => ({
  tickets: await t.sql('SELECT id, trip_id, passenger_id, class, price FROM tickets ORDER BY id'),
  passengers: await t.sql('SELECT id, name, email, tier FROM passengers ORDER BY id'),
  trips: await t.sql('SELECT id, status, delay_min FROM trips ORDER BY id'),
})
/** The clean-up has to leave the data exactly as Sage's would. */
const cleaned = (name, after = '', times = 1) => check(name, async t => {
  if (after) await t.sql(after)
  const before = await everything(t)
  for (let i = 0; i < times; i++) await t.file(CLEAN)
  const now = await everything(t)
  const off = new Set((await t.sql("SELECT id FROM trips WHERE status = 'cancelled'")).map(r => r.id))
  const buyers = new Set(before.tickets.map(k => k.passenger_id))
  for (const k of before.tickets) {
    const mine = now.tickets.find(x => x.id === k.id)
    if (!mine) throw new Error(`Ticket ${k.id} is gone. Tickets are proof of a sale, so set the price to 0 instead of deleting them.`)
    if (off.has(k.trip_id) ? mine.price !== 0 : mine.price !== k.price) throw new Error(off.has(k.trip_id) ? `Ticket ${k.id} is for a cancelled trip, but still costs ${mine.price}.` : `Ticket ${k.id} is for a trip that wasn’t cancelled, but its price changed from ${k.price} to ${mine.price}.`)
  }
  for (const p of before.passengers) {
    const there = now.passengers.some(x => x.id === p.id)
    const goes = p.email === null && !buyers.has(p.id)
    if (goes && there) throw new Error(`${p.name} has no email and never bought a ticket, but the account is still there.`)
    if (!goes && !there) throw new Error(`${p.name} was deleted, but ${p.email === null ? 'has bought a ticket' : 'has an email'}.`)
  }
  t.assert.equal(now.trips, before.trips, 'the trips')
})

const build = {
  intro: 'The auditors are here. They want one last report and a list of loose ends, and they found something: we took money for trips that never ran. Now you’ll change data, not only read it.',
  steps: [
    'In `reports/trains.sql`, add `revenue` as the last column: what the tickets of the train cost together, and 0 for a train without any. Sort by it, highest first, then by name.',
    '`reports/audit.sql` has a row for every train: its name as `train`, `earned` (from trips that weren’t cancelled) and `to_refund` (from trips that were). Show 0 instead of blanks. The most to refund comes first, then the most earned, then the name.',
    '`reports/attention.sql` is one list of loose ends, with `problem`, `id` and `name`: passengers without an email (`no email`), and trains and stations that no trip uses, from or to (`no trips`). Sort it by `problem`, then `name`.',
    '`changes/clean-up.sql` puts things right. It sets the `price` of tickets for cancelled trips to 0, and deletes passengers who have no email **and** never bought a ticket.',
    'As the last thing in that file, prove it: one row with the `revenue` that’s left, and how many `tickets` and `passengers` there are now.',
  ],
  tables: RAILWAY,
  adds: { 'reports/audit.sql': '', 'reports/attention.sql': '', [CLEAN]: '-- After the audit of March 2026.\n-- 1. Tickets for cancelled trips are paid back.\n\n-- 2. Accounts that nobody can use are closed.\n\n-- 3. The proof.\n' },
  solution: {
    ...m3.build.solution,
    'reports/trains.sql': `-- What every train did and earned, with the ones that stood still.\n${TRAINS};\n`,
    'reports/audit.sql': `-- For the auditors: what each train earned, and what we have to pay back.\n${AUDIT};\n`,
    'reports/attention.sql': `-- Loose ends that a person should look at.\n${ATTENTION};\n`,
    [CLEAN]: `-- After the audit of March 2026.\n-- 1. Tickets for cancelled trips are paid back.\n${REFUND}\n\n-- 2. Accounts that nobody can use are closed.\n${CLOSE}\n\n-- 3. The proof.\n${PROOF};\n`,
  },
  checks: [
    ...works(
      report('The trains, now with their revenue', 'reports/trains.sql', TRAINS),
      report('The audit', 'reports/audit.sql', AUDIT),
      report('The loose ends', 'reports/attention.sql', ATTENTION, { ordered: false }),
      cleaned('The clean-up changes the right rows'),
      check('The clean-up ends with its proof', async t => {
        const mine = await t.file(CLEAN)
        const expected = await t.table(PROOF)
        t.assert.equal(mine?.columns.join(', '), expected.columns.join(', '), 'the columns')
        t.assert.equal(mine.rows.flat().map(Number), expected.rows.flat().map(Number), 'the numbers')
      }),
    ),
    ...careful(
      report('No blanks, even if nothing was sold', 'reports/trains.sql', TRAINS, { after: 'DELETE FROM tickets' }),
      report('The audit has no blanks either', 'reports/audit.sql', AUDIT, { after: 'DELETE FROM tickets WHERE trip_id IN (107, 110, 116)' }),
      report('A train that only had cancelled trips is in the audit', 'reports/audit.sql', AUDIT, { after: "UPDATE trips SET status = 'cancelled' WHERE train_id IN (4, 5)" }),
      report('A station where trips only end isn’t a loose end', 'reports/attention.sql', ATTENTION, { ordered: false, after: `${TRIP} (201, 8, 1, 8, '2026-03-04 07:15', 5, 'arrived')` }),
      report('The loose ends are in order', 'reports/attention.sql', ATTENTION, { after: "INSERT INTO passengers VALUES (11, 'Abel Moreau', NULL, 'gold', 1); INSERT INTO trains VALUES (9, 'Avocet', 'local', 90, 90, 2024)" }),
      cleaned('Somebody without an email but with a ticket stays', "INSERT INTO passengers VALUES (11, 'Abel Moreau', NULL, 'gold', 1), (12, 'Zoe Lind', NULL, 'gold', 1); INSERT INTO tickets VALUES (25, 107, 11, 'first', 90)"),
      cleaned('Running the clean-up twice changes nothing more', '', 2),
    ),
    ...tidy(...NEAT, ['The clean-up is about rules, not about ids', (code, files) => !/\bid\s*(=|in\s*\()\s*\d/i.test(files[CLEAN] ?? '') && /update/i.test(files[CLEAN] ?? ''), 'Don’t write ids like 107 into the clean-up. Describe which rows you mean, and it’s right next month too.']),
  ],
  hints: ['`COALESCE(SUM(k.price), 0)` fills the blanks. For the audit, sum only some rows: `SUM(k.price) FILTER (WHERE t.status = \'cancelled\')`.', 'The loose ends are three queries with `UNION ALL` between them. For stations: `NOT EXISTS (SELECT 1 FROM trips t WHERE s.id IN (t.origin_id, t.destination_id))`.', 'In the clean-up, find the tickets with `trip_id IN (SELECT id FROM trips WHERE status = \'cancelled\')`, and the passengers with `email IS NULL AND NOT EXISTS (…)`. For the proof, you can put three small queries in brackets after one `SELECT`.'],
  takeaway: 'Your set is complete: eleven reports and a clean-up that proves what it did. Download it, or put it on GitHub, and show how you think with data.',
}

const test = {
  questions: [
    ask('What does this do?', ['It deletes every ticket', 'It asks which ones to delete', 'It deletes the table', 'Nothing, because there’s no `WHERE`'], 'The empty table is still there. Whether that’s a comfort depends on your backup.', 'DELETE FROM tickets;'),
    ask('What’s the safest first step before a big `UPDATE`?', ['A `SELECT` with the same `WHERE`', 'Running it at night', 'Running it twice', 'Removing the `WHERE`'], 'You see exactly which rows it would touch, and how many.'),
    ask('You delete a passenger who has tickets. What happens?', ['Postgres refuses, because the tickets point to them', 'The tickets are deleted too', 'The tickets point to nobody', 'Postgres asks you'], 'That’s the foreign key at work. You can tell it to delete the tickets too, but only on purpose.'),
    ask('What’s `10 + NULL`?', ['`NULL`', '10', '0', 'An error'], 'Unknown plus ten is still unknown.'),
    ask('What does `COALESCE(NULL, NULL, 7, 9)` give?', ['7', '9', '`NULL`', '16'], 'The first value that isn’t `NULL`.'),
    ask('What’s the difference between `UNION` and `UNION ALL`?', ['`UNION` drops rows that are the same', '`UNION ALL` adds columns', '`UNION` sorts by name', '`UNION ALL` works with more tables'], 'If you don’t need that, `UNION ALL` is faster.'),
    ask('What’s wrong here?', ['The two parts have a different number of columns', '`UNION` needs `ALL`', 'The names must be the same', 'There’s no `WHERE`'], 'Add a second column to the lower part, even if it’s only `NULL`.', 'SELECT name, email FROM passengers\nUNION\nSELECT name FROM trains;'),
    ask('How many rows does this change?', ['All of them', 'One', 'None', 'Only the local trains'], 'There’s no `WHERE`, so every train gets 20 more seats.', 'UPDATE trains SET capacity = capacity + 20;'),
    ask('Why write `INSERT INTO trips (id, train_id, …)` with the column names?', ['It still works when someone adds a column', 'Postgres requires it', 'It’s faster', 'It checks for doubles'], 'Without the names, the values must match all columns in their exact order.'),
    ask('A script says `UPDATE … SET price = price - 5`. Somebody runs it twice by accident. What about `SET price = 0`?', ['The first goes wrong, the second doesn’t matter', 'Both go wrong', 'Neither matters', 'The second goes wrong'], 'A change you can repeat without harm is worth a lot when something stops halfway.'),
    ask('Where does `ORDER BY` go when you use `UNION`?', ['Once, at the very end', 'In each part', 'Before the `UNION`', 'It isn’t allowed'], 'It sorts the whole list, by a column name of the first part.'),
  ],
  tasks: [
    {
      name: 'A new summer timetable', tables: ['trips'],
      task: 'All trips from station 3 that are still `scheduled` leave 10 minutes later. Add 10 to their `delay_min`.',
      starter: 'UPDATE trips\n',
      solution: "UPDATE trips SET delay_min = delay_min + 10 WHERE origin_id = 3 AND status = 'scheduled'",
      verify: 'SELECT id, origin_id, status, delay_min FROM trips ORDER BY id',
    },
    {
      name: 'Trips nobody wanted', tables: ['trips', 'tickets'],
      task: 'Delete all `cancelled` trips that have no tickets.',
      starter: 'DELETE FROM trips\n',
      solution: "DELETE FROM trips WHERE status = 'cancelled' AND NOT EXISTS (SELECT 1 FROM tickets k WHERE k.trip_id = trips.id)",
      verify: 'SELECT id, status FROM trips ORDER BY id',
      also: "UPDATE trips SET status = 'cancelled' WHERE id = 116; INSERT INTO trips VALUES (201, 8, 1, 8, '2026-03-04 07:15', 5, 'cancelled'), (202, 8, 1, 8, '2026-03-04 07:15', 5, 'arrived')",
    },
    {
      name: 'What passengers spent', tables: ['passengers', 'tickets'],
      task: 'Show the `name` of every passenger and what they `spent` on tickets, with 0 for the ones who never bought any. The most comes first, and equal ones are in order of their name.',
      starter: 'SELECT p.name, \nFROM passengers p\n',
      solution: 'SELECT p.name, COALESCE(SUM(k.price), 0) AS spent FROM passengers p LEFT JOIN tickets k ON k.passenger_id = p.id GROUP BY p.id ORDER BY spent DESC, p.name', ordered: true,
      also: "INSERT INTO passengers VALUES (11, 'Abel Moreau', NULL, 'gold', 1), (12, 'Jonah Pike', NULL, 'gold', 1); INSERT INTO tickets VALUES (25, 107, 12, 'first', 90)",
    },
    {
      name: 'Everything called something', tables: ['stations', 'trains'],
      task: 'The search box needs one list. Show the `name` of all stations with the word `station` as `kind`, and the `name` and `kind` of all trains below them. Sort the whole list by `name`.',
      starter: "SELECT name, 'station' AS kind\nFROM stations\n",
      solution: "SELECT name, 'station' AS kind FROM stations UNION ALL SELECT name, kind FROM trains ORDER BY name", ordered: true,
      also: "INSERT INTO trains VALUES (9, 'Avocet', 'local', 90, 90, 2024), (10, 'Osprey', 'regional', 90, 90, 2024)",
    },
  ],
}

export default { lessons, build, test }
