// Module 1: columns, rows, order, and values that are missing.
import { ask, careful, tidy, works } from '../../checks.js'
import { both, failing, film, keep } from '../../film.js'
import { NEAT, RAILWAY, report, rowsOf } from './parts.js'

const lessons = {
  'sql-in': {
    mode: 'write', tables: ['trains'],
    story: 'The workshop wants a list of all express and regional trains from the last decade. The first try also listed every express train ever built.',
    learn: [
      '`kind IN (\'express\', \'local\')` is short for “equal to one of these”.',
      '`built BETWEEN 2010 AND 2020` includes both ends.',
      '`AND` is stronger than `OR`, like times and plus in maths. If you mix them, put brackets around the `OR` part.',
      '`NOT` turns a test around: `kind NOT IN (\'local\')`.',
    ],
    example: "SELECT name, city, platforms\nFROM stations\nWHERE city IN ('Calder', 'Westry')\n  AND platforms BETWEEN 2 AND 5;",
    visual: film('stations', ['name', 'city', 'platforms'], rowsOf('stations'))
      .step([2], 'All eight stations, in four cities.')
      .step([3], '`IN` compares the city with each name in the list.', both(failing(r => ['Calder', 'Westry'].includes(r.city)), { hot: ['city'] }))
      .step([3], 'Four stations are in one of the two.', keep(r => ['Calder', 'Westry'].includes(r.city)))
      .step([4], '`BETWEEN 2 AND 5` keeps 2, 5 and everything in between.', both(failing(r => r.platforms >= 2 && r.platforms <= 5), { hot: ['platforms'] }))
      .step([1, 4], 'Both tests must pass, so two are left.', keep(r => r.platforms >= 2 && r.platforms <= 5)).done(),
    task: 'Show the `name`, `kind` and `built` of all `express` and `regional` trains that were built from 2010 to 2020, with both years included.',
    starter: 'SELECT name, kind, built\nFROM trains\nWHERE ',
    solution: "SELECT name, kind, built FROM trains WHERE kind IN ('express', 'regional') AND built BETWEEN 2010 AND 2020",
    also: "INSERT INTO trains VALUES (9, 'Lark', 'local', 100, 90, 2015), (10, 'Merlin', 'express', 300, 250, 2020), (11, 'Rook', 'regional', 200, 160, 2010)",
    hints: ['You need two tests, joined with `AND`.', 'The first is `kind IN (\'express\', \'regional\')`.', 'The second is `built BETWEEN 2010 AND 2020`.'],
    takeaway: 'When `AND` and `OR` are in one query, use brackets, even if you know the rule. The next reader may not.',
  },
}

const FAST = `SELECT name, top_speed, capacity
FROM trains
WHERE top_speed >= 200
ORDER BY top_speed DESC, name`
const WORST = `SELECT id, departs_at, delay_min
FROM trips
WHERE delay_min > 0
  AND status <> 'cancelled'
ORDER BY delay_min DESC, id
LIMIT 5`
const CALLS = `SELECT name, tier
FROM passengers
WHERE tier IN ('gold', 'silver')
  AND email IS NULL
ORDER BY name`

const build = {
  intro: 'Every morning, the control room asks the same three questions. You’ll write them down once, as three files that anyone can run. They’re the start of your own set of reports.',
  steps: [
    '`reports/fast-trains.sql` lists the trains that reach 200 km/h or more. Show `name`, `top_speed` and `capacity`, with the fastest first. Trains with the same speed come in order of their name.',
    '`reports/worst-delays.sql` shows the five worst delays. Show `id`, `departs_at` and `delay_min`, worst first, and the lower `id` first if two are equal. Leave out cancelled trips, and trips that weren’t late at all.',
    '`reports/call-list.sql` is for the help desk: which `gold` and `silver` passengers have no email? Show `name` and `tier`, in order of the name.',
    'The checks run each file on today’s railway, and then again after the data has changed. Below the editor, you see what the open file returns.',
  ],
  tables: RAILWAY,
  adds: {
    'reports/fast-trains.sql': '-- The fast trains, for the high-speed track.\n',
    'reports/worst-delays.sql': '-- The five worst delays.\n',
    'reports/call-list.sql': '',
  },
  solution: {
    'reports/fast-trains.sql': `-- The trains for the high-speed track, fastest first.\n${FAST};\n`,
    'reports/worst-delays.sql': `-- The five worst delays, without the trips that never ran.\n${WORST};\n`,
    'reports/call-list.sql': `-- Gold and silver passengers without an email. The help desk phones them.\n${CALLS};\n`,
  },
  checks: [
    ...works(
      report('The fast trains', 'reports/fast-trains.sql', FAST),
      report('The worst delays', 'reports/worst-delays.sql', WORST),
      report('The call list', 'reports/call-list.sql', CALLS),
    ),
    ...careful(
      report('A train with exactly 200 km/h counts as fast', 'reports/fast-trains.sql', FAST, { after: "INSERT INTO trains VALUES (9, 'Merlin', 'express', 300, 200, 2024), (10, 'Rook', 'express', 300, 199, 2024)" }),
      report('Equal speeds are in order of the name', 'reports/fast-trains.sql', FAST, { after: "UPDATE trains SET name = 'Avocet' WHERE id = 6; INSERT INTO trains VALUES (9, 'Zebra Finch', 'express', 300, 320, 2024), (10, 'Bittern', 'express', 300, 320, 2024)" }),
      report('Cancelled trips don’t count as late', 'reports/worst-delays.sql', WORST, { after: "UPDATE trips SET status = 'cancelled' WHERE id = 112" }),
      report('Equal delays are in order of the id', 'reports/worst-delays.sql', WORST, { after: 'UPDATE trips SET delay_min = 27 WHERE id IN (116, 103, 101)' }),
      report('On a good day, the list is short', 'reports/worst-delays.sql', WORST, { after: 'UPDATE trips SET delay_min = 0 WHERE id NOT IN (105, 109)' }),
      report('New passengers appear on the call list', 'reports/call-list.sql', CALLS, { after: "INSERT INTO passengers VALUES (11, 'Abel Moreau', NULL, 'gold', 1), (12, 'Zoe Lind', NULL, 'silver', 2), (13, 'Kit Rowe', NULL, 'standard', 2), (14, 'Mara Quist', 'mara@post.example', 'gold', 2)" }),
    ),
    ...tidy(...NEAT),
  ],
  hints: ['Take one file at a time. Start with `SELECT … FROM …`, check it, then add the `WHERE`, and then the order.', 'Sort by two things with a comma: `ORDER BY top_speed DESC, name`. The second one only decides when the first is equal.', 'The call list needs both tests: `tier IN (\'gold\', \'silver\') AND email IS NULL`.'],
  takeaway: 'Three questions that somebody asked every day now have an answer that takes a second. That’s what reports are for.',
}

const test = {
  questions: [
    ask('What does this return?', ['Nothing, because nothing is equal to `NULL`', 'All passengers without an email', 'All passengers', 'An error'], 'Use `IS NULL`. The wrong version is so dangerous because it doesn’t complain.', 'SELECT name\nFROM passengers\nWHERE email = NULL;'),
    ask('Which trains does this find?', ['All expresses, and the local trains with more than 100 seats', 'Expresses and local trains with more than 100 seats', 'Only trains with more than 100 seats', 'None'], '`AND` binds more tightly than `OR`. To test the seats for both, put brackets around the `OR`.', "SELECT name\nFROM trains\nWHERE kind = 'express' OR kind = 'local' AND capacity > 100;"),
    ask('You want the 3 newest trains. What’s missing?', ['`ORDER BY built DESC`', '`WHERE built = 3`', '`GROUP BY built`', 'Nothing'], '`LIMIT` on its own keeps any three rows. Without an order, “the first” means nothing.', 'SELECT name\nFROM trains\nLIMIT 3;'),
    ask('What does `WHERE name LIKE \'%on%\'` find?', ['Names with “on” anywhere', 'Names that start with “on”', 'Names that end with “on”', 'Only the name “on”'], '`%` stands for any text, even none at all.'),
    ask('Does `BETWEEN 10 AND 20` include 10 and 20?', ['Yes, both', 'Only 10', 'Only 20', 'Neither'], 'Both ends belong to it. That’s handy for whole numbers, and a trap for dates with a time.'),
    ask('In which order do these go in a query?', ['`WHERE`, `ORDER BY`, `LIMIT`', '`LIMIT`, `WHERE`, `ORDER BY`', '`ORDER BY`, `WHERE`, `LIMIT`', '`WHERE`, `LIMIT`, `ORDER BY`'], 'First choose the rows, then sort them, then cut off the rest.'),
    ask('How do you write text in SQL?', ['In single quotes: `\'express\'`', 'In double quotes: `"express"`', 'In backticks', 'Without quotes'], 'In Postgres, double quotes are for names of tables and columns.'),
    ask('Two trips have the same delay. In which order do they come with `ORDER BY delay_min`?', ['In any order, and it may change', 'In order of their id', 'In the order they were added', 'The newer one first'], 'Add a second column, like `ORDER BY delay_min, id`, if the order matters.'),
    ask('Why not write `SELECT *` in a report?', ['It changes whenever someone changes the table', 'It’s not allowed', 'It only returns the first row', 'It sorts the columns'], 'It also fetches columns that nobody needs.'),
    ask('What does `<>` mean?', ['Not equal', 'Between', 'Smaller or greater or equal', 'Swap both sides'], '`!=` means the same, and works in Postgres too.'),
    ask('What’s the shortest way to write `city = \'Calder\' OR city = \'Westry\' OR city = \'Northam\'`?', ['`city IN (\'Calder\', \'Westry\', \'Northam\')`', '`city = (\'Calder\', \'Westry\', \'Northam\')`', '`city LIKE \'Calder, Westry, Northam\'`', '`city BETWEEN \'Calder\' AND \'Westry\'`'], 'And as it’s a single test, you can add `AND` without any brackets.'),
  ],
  tasks: [
    {
      name: 'Small stations', tables: ['stations'],
      task: 'Show the `name` and `platforms` of stations outside of zone 1 with at most 4 platforms. The one with the fewest platforms comes first, and equal ones are in order of their name.',
      starter: 'SELECT \nFROM stations\n',
      solution: 'SELECT name, platforms FROM stations WHERE zone <> 1 AND platforms <= 4 ORDER BY platforms, name', ordered: true,
      also: "INSERT INTO stations VALUES (9, 'Alder Row', 'Calder', 2, 2), (10, 'Quay', 'Calder', 1, 3)",
    },
    {
      name: 'The oldest trains', tables: ['trains'],
      task: 'Show the `name`, `kind` and `built` of the 4 oldest trains, oldest first. Leave out the `local` ones.',
      starter: 'SELECT \nFROM trains\n',
      solution: "SELECT name, kind, built FROM trains WHERE kind <> 'local' ORDER BY built LIMIT 4", ordered: true,
      also: "INSERT INTO trains VALUES (9, 'Rail Bus', 'local', 40, 60, 1970), (10, 'Old Lady', 'regional', 100, 90, 1961)",
    },
    {
      name: 'A letter to some people', tables: ['passengers'],
      task: 'Show the `name` and `email` of all passengers who have an email, aren’t `standard`, and whose name contains the letter `r`, small or capital. `ILIKE` works like `LIKE`, but doesn’t care about capitals.',
      starter: 'SELECT \nFROM passengers\n',
      solution: "SELECT name, email FROM passengers WHERE email IS NOT NULL AND tier <> 'standard' AND name ILIKE '%r%'",
      also: "INSERT INTO passengers VALUES (11, 'Rosa Klein', 'rosa@post.example', 'gold', 1), (12, 'Rita Klein', NULL, 'gold', 1), (13, 'Omar Klein', 'omar@post.example', 'standard', 1)",
    },
    {
      name: 'Trouble on the line', tables: ['trips'],
      task: 'Which trips need a closer look? Show the `id`, `status` and `delay_min` of all trips that were cancelled, or that arrived more than 15 minutes late. Order them by `id`.',
      starter: 'SELECT \nFROM trips\n',
      solution: "SELECT id, status, delay_min FROM trips WHERE status = 'cancelled' OR (status = 'arrived' AND delay_min > 15) ORDER BY id", ordered: true,
      also: "UPDATE trips SET delay_min = 40 WHERE id = 113; UPDATE trips SET delay_min = 15 WHERE id = 101",
    },
  ],
}

export default { lessons, build, test }
