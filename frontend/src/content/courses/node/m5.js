// Module 5: Postgres from Node.js.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { film, travel } from '../../film.js'
import { calls, check, file } from './parts.js'
import m4 from './m4.js'

export const DB = file('db.js', `const { Pool } = require('pg')

// A pool keeps a few connections open, and lends them out.
module.exports = new Pool({ connectionString: process.env.DATABASE_URL })
`)
/** A lesson with a database of its own. */
export const withDb = (schema, ...more) => ({ given: [file('schema.sql', schema), DB, ...more], database: files => files['schema.sql'] })
/** Makes every insert into this table fail, whatever its columns are. */
const jam = async (t, table) => {
  await t.sql("CREATE FUNCTION jam() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'printer jam'; END $$ LANGUAGE plpgsql")
  await t.sql(`CREATE TRIGGER jam BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION jam()`)
}

const lessons = {
  'node-pg-query': {
    mode: 'write',
    story: 'Someone typed a strange town into the search box, and ten seconds later the table with all trips was gone. It was a very long night.',
    learn: [
      '`await db.query(sql)` sends SQL to Postgres. The answer has the rows in `result.rows`, as a list of objects.',
      'Never glue a value into the SQL yourself. What the user typed could then become a part of your command. That’s called **SQL injection**.',
      'Write `$1` and `$2` where values go, and give them in a list: `db.query(\'… WHERE id = $1\', [id])`.',
      'Postgres gets the command and the values separately. A value stays a value, whatever is in it.',
    ],
    example: `const db = require('./db')

async function booksBy(author) {
  const result = await db.query(
    'SELECT title, year FROM books WHERE author = $1',
    [author],
  )
  return result.rows
}`,
    exampleOnly: true,
    visual: travel(['booksBy()', 'Postgres', 'books'],
      [3, 0, "O'Hara", 'The author has a quote mark in the name. Glued into SQL, that would break it.'],
      [5, 1, '… WHERE author = $1', 'The command goes first. It has a gap, called `$1`.'],
      [6, 1, "$1 = O'Hara", 'The value travels next to it, and is never read as SQL.'],
      [5, 2, 'author = O\'Hara', 'Postgres compares it with the column, letter by letter.'],
      [8, 0, '[{ title, year }, …]', 'The rows come back as ordinary objects.', { tone: 'good' }],
    ),
    task: 'The search works for `Calder`, but breaks for `King\'s Lake`, and worse things can happen. Send the town as a value, with `$1`. The answer stays the same: a list of `{ id, train }`, sorted by `id`.',
    starter: `const express = require('express')
const db = require('./db')

const app = express()

app.get('/search', async (req, res) => {
  const town = req.query.town ?? ''
  const result = await db.query(\`SELECT id, train FROM trips WHERE town = '\${town}' ORDER BY id\`)
  res.json(result.rows)
})

module.exports = app
`,
    solution: `const express = require('express')
const db = require('./db')

const app = express()

app.get('/search', async (req, res) => {
  const town = req.query.town ?? ''
  const result = await db.query('SELECT id, train FROM trips WHERE town = $1 ORDER BY id', [town])
  res.json(result.rows)
})

module.exports = app
`,
    ...withDb(`CREATE TABLE trips (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  train text NOT NULL,
  town  text NOT NULL
);

INSERT INTO trips (train, town) VALUES
  ('Kestrel', 'Calder'),
  ('Wren', 'King''s Lake'),
  ('Night Owl', 'Calder');
`),
    tests: [
      gives('Trips to Calder', 'GET /search?town=Calder', [{ id: 1, train: 'Kestrel' }, { id: 3, train: 'Night Owl' }]),
      gives('A town with a quote mark', "GET /search?town=King's Lake", [{ id: 2, train: 'Wren' }]),
      gives('A trick doesn’t open the whole table', "GET /search?town=' OR 1=1 --", []),
      asks('Nobody can drop the table', ["GET /search?town='; DROP TABLE trips; --", { body: [] }], ['GET /search?town=Calder', { has: [{ id: 1 }, { id: 3 }] }]),
    ],
    hints: ['Use plain quotes around the SQL, not backticks. Then you can’t glue anything in by accident.', 'Replace `\'${town}\'`, with its quotes, by `$1`. Postgres adds the quotes itself.', 'The values go in a list, as the second argument: `db.query(\'… WHERE town = $1 ORDER BY id\', [town])`.'],
    takeaway: 'Commands are yours, values are theirs. Keep them apart in every single query, and this whole class of attacks is gone.',
  },

  'node-pg-repo': {
    mode: 'write', file: 'trips.js',
    story: 'There’s SQL in eleven files. The table got a new column name, and now nobody knows where to change it.',
    learn: [
      'Keep all queries about one subject in one file. The rest of your code calls functions, and never sees any SQL. This is often called a **repository**.',
      'One row or none? Take `rows[0]`. If nothing was found it’s `undefined`, so return `rows[0] ?? null`.',
      '`rowCount` tells you how many rows a `DELETE` or `UPDATE` touched.',
      'Give columns better names on the way out: `SELECT seats_total AS seats`.',
    ],
    example: `const db = require('./db')

async function find(id) {
  const { rows } = await db.query(
    'SELECT id, full_name AS name FROM drivers WHERE id = $1',
    [id],
  )
  return rows[0] ?? null
}

async function rename(id, name) {
  const { rowCount } = await db.query(
    'UPDATE drivers SET full_name = $2 WHERE id = $1',
    [id, name],
  )
  return rowCount === 1
}

module.exports = { find, rename }`,
    exampleOnly: true,
    visual: travel(['a route', 'drivers.js', 'Postgres'],
      [3, 0, 'find(4)', 'The route only wants driver 4. It doesn’t know about tables.'],
      [[4, 7], 1, 'SELECT …', 'This file knows the table, and calls the column `name` on the way out.'],
      [8, 1, 'rows[0]', 'One row came back, so return that. Without one, it would be `null`.'],
      [8, 0, '{ id: 4, name: "Ada" }', 'The route gets a neat object.', { tone: 'good' }],
      [[12, 15], 2, 'UPDATE …', 'A change gives no rows, but Postgres counts how many it touched.'],
      [16, 0, 'true', 'Exactly one row means it worked.', { tone: 'good' }],
    ),
    task: 'Write the three functions. `list()` returns all trips as `{ id, train, seats }`, sorted by `id`. `find(id)` returns one, or `null`. `remove(id)` deletes one, and returns whether there was one. The column is called `seats_total`, but nobody outside this file should know.',
    starter: `const db = require('./db')

async function list() {

}

async function find(id) {

}

async function remove(id) {

}

module.exports = { list, find, remove }
`,
    solution: `const db = require('./db')

const COLUMNS = 'id, train, seats_total AS seats'

async function list() {
  const { rows } = await db.query(\`SELECT \${COLUMNS} FROM trips ORDER BY id\`)
  return rows
}

async function find(id) {
  const { rows } = await db.query(\`SELECT \${COLUMNS} FROM trips WHERE id = $1\`, [id])
  return rows[0] ?? null
}

async function remove(id) {
  const { rowCount } = await db.query('DELETE FROM trips WHERE id = $1', [id])
  return rowCount === 1
}

module.exports = { list, find, remove }
`,
    ...withDb(`CREATE TABLE trips (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  train       text NOT NULL,
  seats_total int NOT NULL
);

INSERT INTO trips (train, seats_total) VALUES ('Kestrel', 240), ('Wren', 90), ('Night Owl', 60);
`),
    tests: [
      calls('list() gives all trips', 'list', [[], [{ id: 1, train: 'Kestrel', seats: 240 }, { id: 2, train: 'Wren', seats: 90 }, { id: 3, train: 'Night Owl', seats: 60 }]]),
      calls('find(2) gives Wren', 'find', [[2], { id: 2, train: 'Wren', seats: 90 }]),
      calls('find(99) gives null', 'find', [[99], null]),
      check('remove(3) deletes the Night Owl', async ({ exports, assert }) => { assert.equal(await exports.remove(3), true, 'remove(3)'); assert.equal((await exports.list()).map(t => t.id), [1, 2], 'the ids that are left') }),
      calls('Removing nothing gives false', 'remove', [[99], false]),
    ],
    hints: ['Each function awaits one `db.query(…)`. Take what you need out of the result: `const { rows } = await …`.', 'For the names: `SELECT id, train, seats_total AS seats FROM trips`.', '`find` ends with `return rows[0] ?? null`, and `remove` with `return rowCount === 1`.'],
    takeaway: 'One file knows the tables. When a column changes, so does one file.',
  },

  'node-pg-insert': {
    mode: 'write',
    story: 'A booking is saved, and the customer asks for its number. You don’t have one. Postgres does.',
    learn: [
      'Postgres hands out the ids. With `RETURNING id` at the end of an `INSERT`, it tells you which one it gave.',
      '`RETURNING *`, or a list of columns, gives you the whole new row, with everything Postgres filled in.',
      'Name the columns: `INSERT INTO notes (text, author) VALUES ($1, $2)`. The order of the values must fit.',
      'Checks in the table, like `CHECK (seats > 0)`, are your last line of defence. Check in your code as well, so that people get a good message.',
    ],
    example: `const db = require('./db')

async function addNote({ text, author }) {
  const { rows } = await db.query(
    \`INSERT INTO notes (text, author)
     VALUES ($1, $2)
     RETURNING id, text, author\`,
    [text, author],
  )
  return rows[0]
}`,
    exampleOnly: true,
    visual: film('notes', ['id', 'text', 'author'], [{ key: 1, id: 1, text: 'Lamp broken', author: 'Bo' }], 'table')
      .step([5], 'There’s one note already. The command names the columns it will fill.', { hot: ['text', 'author'] })
      .step([6, 8], '`$1` gets the text, and `$2` the author.', { rows: [{ key: 1, id: 1, text: 'Lamp broken', author: 'Bo' }, { key: 2, id: '', text: 'Tap drips', author: 'Ada' }], off: [1] })
      .step([5], 'Nobody sent an id. Postgres takes the next one.', { rows: [{ key: 1, id: 1, text: 'Lamp broken', author: 'Bo' }, { key: 2, id: 2, text: 'Tap drips', author: 'Ada' }], off: [1], hot: ['id'] })
      .step([7, 10], '`RETURNING` sends the new row back, id and all.', { rows: [{ key: 2, id: 2, text: 'Tap drips', author: 'Ada' }] }).done(),
    task: 'Handle `POST /bookings` with `{ email, seats }`. Save it, and answer 201 with `{ id, email, seats, paid }`. Nobody sends `paid`: the table fills it in. If `email` is missing, answer 400 with an `error`, and save nothing.',
    starter: `const express = require('express')
const db = require('./db')

const app = express()
app.use(express.json())

app.post('/bookings', async (req, res) => {

})

module.exports = app
`,
    solution: `const express = require('express')
const db = require('./db')

const app = express()
app.use(express.json())

app.post('/bookings', async (req, res) => {
  const { email, seats } = req.body ?? {}
  if (!email) return res.status(400).json({ error: 'email is required' })
  const { rows } = await db.query(
    \`INSERT INTO bookings (email, seats)
     VALUES ($1, $2)
     RETURNING id, email, seats, paid\`,
    [email, seats],
  )
  res.status(201).json(rows[0])
})

module.exports = app
`,
    ...withDb(`CREATE TABLE bookings (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  seats int NOT NULL CHECK (seats > 0),
  paid  boolean NOT NULL DEFAULT false
);

INSERT INTO bookings (email, seats) VALUES ('bo@example.com', 1);
`),
    tests: [
      asks('The answer has everything', ['POST /bookings', { send: { email: 'ada@example.com', seats: 2 }, status: 201, body: { id: 2, email: 'ada@example.com', seats: 2, paid: false } }]),
      check('It’s really in the table', async t => { await t.http('POST', '/bookings', { body: { email: 'ada@example.com', seats: 2 } }); t.assert.equal(await t.sql('SELECT email, seats FROM bookings WHERE id = 2'), [{ email: 'ada@example.com', seats: 2 }], 'booking 2 in the table') }),
      asks('Nobody books for free by saying they paid', ['POST /bookings', { send: { email: 'eve@example.com', seats: 1, paid: true }, status: 201, has: { paid: false } }]),
      check('Without an email nothing is saved', async t => { const r = await t.http('POST', '/bookings', { body: { seats: 2 } }); t.assert.equal(r.status, 400, 'the status'); t.assert.equal(await t.sql('SELECT count(*)::int AS n FROM bookings'), [{ n: 1 }], 'the number of bookings') }),
    ],
    hints: ['Check first: `if (!email) return res.status(400).json({ error: \'email is required\' })`.', 'The command: `INSERT INTO bookings (email, seats) VALUES ($1, $2) RETURNING id, email, seats, paid`.', 'The new row is `rows[0]`. Send it with `res.status(201).json(rows[0])`.'],
    takeaway: 'Never work out the next id yourself with “the highest plus one”. Two customers at the same time would get the same one.',
  },

  'node-pg-tx': {
    mode: 'write', file: 'book.js',
    story: 'The power went out for a second. Forty seats were taken off the Kestrel, but there are only thirty-nine tickets.',
    learn: [
      'Two changes that belong together go in a **transaction**. After `BEGIN`, nothing is final until `COMMIT`. `ROLLBACK` undoes all of it.',
      'A transaction needs one connection from start to end: `const client = await db.connect()`. Use `client.query` for everything in it, never `db.query`.',
      'Give it back in `finally` with `client.release()`. Forget that, and after ten bookings all connections are gone.',
      '`UPDATE trips SET seats = seats - $2 WHERE id = $1 AND seats >= $2` checks and takes in one go. If `rowCount` is 0, there weren’t enough.',
    ],
    example: `async function pay(from, to, amount) {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      'UPDATE wallets SET coins = coins - $2 WHERE id = $1',
      [from, amount],
    )
    await client.query(
      'UPDATE wallets SET coins = coins + $2 WHERE id = $1',
      [to, amount],
    )
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}`,
    exampleOnly: true,
    visual: film('wallets', ['id', 'coins'], [{ key: 1, id: 1, coins: 50 }, { key: 2, id: 2, coins: 10 }])
      .step([2, 4], 'Borrow a connection, and `BEGIN`. From here on, it’s all or nothing.')
      .step([5, 8], 'Take 20 from wallet 1. Only this connection can see it so far.', { rows: [{ key: 1, id: 1, coins: 30 }, { key: 2, id: 2, coins: 10 }], hot: ['coins'], off: [2] })
      .step([9, 12], 'Now the second change. Suppose it fails.', { rows: [{ key: 1, id: 1, coins: 30 }, { key: 2, id: 2, coins: 10 }], off: [1] })
      .step([14, 16], '`ROLLBACK` puts the 20 coins back, and the error goes on up.', { rows: [{ key: 1, id: 1, coins: 50 }, { key: 2, id: 2, coins: 10 }], hot: ['coins'] })
      .step([13], 'If both work, `COMMIT` makes them final together.', { rows: [{ key: 1, id: 1, coins: 30 }, { key: 2, id: 2, coins: 30 }], hot: ['coins'] })
      .step([17, 19], 'Either way, the connection goes back to the pool.').done(),
    task: 'Write `book(tripId, email, seats)`. In one transaction, take the seats off the trip and add a row to `bookings`. Return the new booking’s `id`. If there aren’t enough seats, throw an error with the message `Not enough seats`. If anything fails, nothing may change.',
    starter: `const db = require('./db')

async function book(tripId, email, seats) {
  await db.query('UPDATE trips SET seats = seats - $2 WHERE id = $1', [tripId, seats])
  const { rows } = await db.query(
    'INSERT INTO bookings (trip_id, email, seats) VALUES ($1, $2, $3) RETURNING id',
    [tripId, email, seats],
  )
  return rows[0].id
}

module.exports = { book }
`,
    solution: `const db = require('./db')

async function book(tripId, email, seats) {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const taken = await client.query(
      'UPDATE trips SET seats = seats - $2 WHERE id = $1 AND seats >= $2',
      [tripId, seats],
    )
    if (taken.rowCount === 0) throw new Error('Not enough seats')
    const { rows } = await client.query(
      'INSERT INTO bookings (trip_id, email, seats) VALUES ($1, $2, $3) RETURNING id',
      [tripId, email, seats],
    )
    await client.query('COMMIT')
    return rows[0].id
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

module.exports = { book }
`,
    ...withDb(`CREATE TABLE trips (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  train text NOT NULL,
  seats int NOT NULL
);
CREATE TABLE bookings (
  id      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id int NOT NULL REFERENCES trips,
  email   text NOT NULL,
  seats   int NOT NULL
);

INSERT INTO trips (train, seats) VALUES ('Kestrel', 40), ('Wren', 2);
`),
    tests: [
      check('A booking takes its seats', async t => { t.assert.equal(await t.exports.book(1, 'ada@example.com', 3), 1, 'the id of the booking'); t.assert.equal(await t.sql('SELECT seats FROM trips WHERE id = 1'), [{ seats: 37 }], 'the seats left on the Kestrel'); t.assert.equal(await t.sql('SELECT trip_id, email, seats FROM bookings'), [{ trip_id: 1, email: 'ada@example.com', seats: 3 }], 'the bookings') }),
      check('Too many seats is an error', async t => { let error; try { await t.exports.book(2, 'ada@example.com', 3) } catch (e) { error = e } t.assert.equal(error?.message, 'Not enough seats', 'the message of the error'); t.assert.equal(await t.sql('SELECT seats FROM trips WHERE id = 2'), [{ seats: 2 }], 'the seats left on the Wren') }),
      check('If the ticket fails, the seats come back', async t => { let failed = false; try { await t.exports.book(1, null, 3) } catch { failed = true } t.assert.ok(failed, 'A booking without an email should fail'); t.assert.equal(await t.sql('SELECT seats FROM trips WHERE id = 1'), [{ seats: 40 }], 'the seats left on the Kestrel') }),
      check('Every connection is given back', async t => { for (let i = 0; i < 12; i++) { try { await t.exports.book(2, 'ada@example.com', 9) } catch (e) { if (e.message !== 'Not enough seats') throw e } } t.assert.equal(await t.exports.book(1, 'ada@example.com', 1), 1, 'the booking after 12 failed ones') }),
    ],
    hints: ['Take the frame from the example: `connect`, then `try` with `BEGIN` and `COMMIT`, `catch` with `ROLLBACK` and `throw err`, and `finally` with `client.release()`.', 'Add `AND seats >= $2` to the `UPDATE`, and look at its result: `if (taken.rowCount === 0) throw new Error(\'Not enough seats\')`.', 'All queries inside use `client.query`. Return `rows[0].id` after the `COMMIT`.'],
    takeaway: 'Whenever you change two things that must agree, ask yourself what happens if the power goes out in between.',
  },

  'node-pg-conflict': {
    mode: 'write',
    story: 'Two tabs, one impatient customer, one double click. Now there are two accounts with the same email, although your code looked first.',
    learn: [
      'Looking first isn’t enough. Between your look and your `INSERT`, someone else can get in. Only the database can be sure.',
      'A `UNIQUE` column refuses the second one. `pg` then throws an error with a `code`.',
      '`23505` means “that already exists”, `23503` “it points to something that isn’t there”, and `23514` “a check said no”.',
      'Turn the ones you expect into a good answer, and throw all others on.',
    ],
    example: `app.post('/teams', async (req, res) => {
  try {
    const { rows } = await db.query(
      'INSERT INTO teams (name) VALUES ($1) RETURNING id, name',
      [req.body.name],
    )
    res.status(201).json(rows[0])
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'That name is taken' })
    }
    throw err
  }
})`,
    exampleOnly: true,
    visual: travel(['browser', 'your route', 'Postgres'],
      [1, 0, '{ "name": "Owls" }', 'Somebody wants to call their team Owls.'],
      [[3, 6], 1, 'INSERT …', 'The route doesn’t look first. It simply tries.'],
      [4, 2, 'Owls already exists', 'The column is `UNIQUE`, so Postgres refuses.', { tone: 'bad' }],
      [8, 1, 'code: 23505', '`await` throws, and the error carries a code.'],
      [[9, 10], 0, '409 That name is taken', 'You expected this one, so it gets a good answer.', { tone: 'good' }],
      [12, 1, 'throw err', 'If the database were down, that’s another story. Throw it on.'],
    ),
    task: 'Handle `POST /accounts` with `{ email }`. Save the email in small letters, and answer 201 with `{ id, email }`. If it’s taken, answer 409 with `{ error: \'That email is taken\' }`. Any other error must go on.',
    starter: `const express = require('express')
const db = require('./db')

const app = express()
app.use(express.json())

app.post('/accounts', async (req, res) => {
  const email = req.body.email
  const { rows } = await db.query('INSERT INTO accounts (email) VALUES ($1) RETURNING id, email', [email])
  res.status(201).json(rows[0])
})

module.exports = app
`,
    solution: `const express = require('express')
const db = require('./db')

const app = express()
app.use(express.json())

app.post('/accounts', async (req, res) => {
  const email = req.body.email?.toLowerCase()
  try {
    const { rows } = await db.query('INSERT INTO accounts (email) VALUES ($1) RETURNING id, email', [email])
    res.status(201).json(rows[0])
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'That email is taken' })
    }
    throw err
  }
})

module.exports = app
`,
    ...withDb(`CREATE TABLE accounts (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);

INSERT INTO accounts (email) VALUES ('bo@example.com');
`),
    tests: [
      asks('A new account', ['POST /accounts', { send: { email: 'ada@example.com' }, status: 201, body: { id: 2, email: 'ada@example.com' } }]),
      asks('A taken email is a 409', ['POST /accounts', { send: { email: 'bo@example.com' }, status: 409, body: { error: 'That email is taken' } }]),
      asks('Capitals don’t make it another email', ['POST /accounts', { send: { email: 'BO@Example.com' }, status: 409 }]),
      check('Of two at the same moment, one wins', async t => { const sent = { body: { email: 'eve@example.com' } }; const both = await Promise.all([t.http('POST', '/accounts', sent), t.http('POST', '/accounts', sent)]); t.assert.equal(both.map(r => r.status).sort(), [201, 409], 'the two statuses') }),
      asks('Other errors aren’t hidden', ['POST /accounts', { send: { name: 'no email' }, status: 500 }]),
    ],
    hints: ['Make the email small before you save it: `req.body.email?.toLowerCase()`.', 'Put the query and the answer in a `try` block, and look at `err.code` in `catch`.', '`if (err.code === \'23505\') return res.status(409).json({ error: \'That email is taken\' })`, and after it `throw err`.'],
    takeaway: 'Let the database guard what must never happen. It’s the only one that sees everybody at once.',
  },
}

// ---- The build ----
const before = m4.build.solution
const schema = `CREATE TABLE trips (
  id        int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  from_city text NOT NULL,
  to_city   text NOT NULL,
  zones     int NOT NULL CHECK (zones BETWEEN 1 AND 9),
  seats     int NOT NULL CHECK (seats >= 0)
);

CREATE TABLE bookings (
  id      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id int NOT NULL REFERENCES trips,
  email   text NOT NULL,
  people  int NOT NULL CHECK (people > 0),
  total   int NOT NULL CHECK (total >= 0)
);

INSERT INTO trips (from_city, to_city, zones, seats) VALUES
  ('Calder', 'Northam', 2, 40),
  ('Westry', 'Calder', 4, 60),
  ('Northam', 'Lakeside', 5, 30);
`
const db = `const { Pool } = require('pg')

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

/** Runs all of \`work\`, or none of it. \`work\` gets a client, and uses it for every query. */
async function transaction(work) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

module.exports = {
  query: (text, values) => pool.query(text, values),
  transaction,
  close: () => pool.end(),
}
`
const store = `// All SQL about trips.
const db = require('./db')
const { Conflict, NotFound } = require('./errors')

const COLUMNS = 'id, from_city AS "from", to_city AS "to", zones, seats'
const isId = id => Number.isInteger(id) && id > 0 && id < 2 ** 31

async function list({ to, maxZones } = {}) {
  const most = Number.parseInt(maxZones, 10)
  const { rows } = await db.query(
    \`SELECT \${COLUMNS} FROM trips
     WHERE ($1::text IS NULL OR lower(to_city) = lower($1))
       AND ($2::int IS NULL OR zones <= $2)
     ORDER BY id\`,
    [to || null, Number.isNaN(most) ? null : most],
  )
  return rows
}

async function find(id) {
  if (isId(id)) {
    const { rows } = await db.query(\`SELECT \${COLUMNS} FROM trips WHERE id = $1\`, [id])
    if (rows.length > 0) return rows[0]
  }
  throw new NotFound(\`No trip with number \${id}\`)
}

async function add({ from, to, zones, seats }) {
  const { rows } = await db.query(
    \`INSERT INTO trips (from_city, to_city, zones, seats)
     VALUES ($1, $2, $3, $4) RETURNING \${COLUMNS}\`,
    [from, to, zones, seats],
  )
  return rows[0]
}

async function change(id, { from, to, zones, seats }) {
  const { rows } = await db.query(
    \`UPDATE trips SET from_city = $2, to_city = $3, zones = $4, seats = $5
     WHERE id = $1 RETURNING \${COLUMNS}\`,
    [id, from, to, zones, seats],
  )
  return rows[0]
}

async function cancel(id) {
  await find(id)
  try {
    await db.query('DELETE FROM trips WHERE id = $1', [id])
  } catch (err) {
    if (err.code === '23503') throw new Conflict('This trip has bookings.')
    throw err
  }
}

module.exports = { list, find, add, change, cancel }
`
const bookings = `// All SQL about bookings.
const db = require('./db')
const { Conflict, NotFound } = require('./errors')
const { quote } = require('./fares')

const COLUMNS = 'id, trip_id AS trip, email, people, total'
const isId = id => Number.isInteger(id) && id > 0 && id < 2 ** 31

async function book(trip, { email, travellers }) {
  const { people, total } = quote(trip.zones, travellers.map(person => person.age))
  return db.transaction(async client => {
    const taken = await client.query(
      'UPDATE trips SET seats = seats - $2 WHERE id = $1 AND seats >= $2',
      [trip.id, people],
    )
    if (taken.rowCount === 0) throw new Conflict('There are not enough seats left.')
    const { rows } = await client.query(
      \`INSERT INTO bookings (trip_id, email, people, total)
       VALUES ($1, $2, $3, $4) RETURNING \${COLUMNS}\`,
      [trip.id, email, people, total],
    )
    return rows[0]
  })
}

async function find(id) {
  if (isId(id)) {
    const { rows } = await db.query(\`SELECT \${COLUMNS} FROM bookings WHERE id = $1\`, [id])
    if (rows.length > 0) return rows[0]
  }
  throw new NotFound(\`No booking with number \${id}\`)
}

async function cancel(id) {
  await find(id)
  await db.transaction(async client => {
    const { rows } = await client.query('DELETE FROM bookings WHERE id = $1 RETURNING trip_id, people', [id])
    if (rows.length === 0) return
    await client.query('UPDATE trips SET seats = seats + $2 WHERE id = $1', [rows[0].trip_id, rows[0].people])
  })
}

module.exports = { book, find, cancel }
`
const tripRoutes = `const express = require('express')
const bookings = require('../bookings')
const { quote } = require('../fares')
const store = require('../store')
const { checkBooking, checkTrip, checkTravellers } = require('../validate')

const router = express.Router()

router.get('/', async (req, res) => {
  res.json(await store.list(req.query))
})

router.get('/:id', async (req, res) => {
  res.json(await store.find(Number(req.params.id)))
})

router.post('/', async (req, res) => {
  const trip = await store.add(checkTrip(req.body))
  res.status(201).location(\`/trips/\${trip.id}\`).json(trip)
})

router.patch('/:id', async (req, res) => {
  const trip = await store.find(Number(req.params.id))
  res.json(await store.change(trip.id, checkTrip({ ...trip, ...req.body })))
})

router.delete('/:id', async (req, res) => {
  await store.cancel(Number(req.params.id))
  res.status(204).end()
})

router.get('/:id/quote', async (req, res) => {
  const trip = await store.find(Number(req.params.id))
  const ages = (req.query.ages ?? '').split(',').filter(Boolean).map(Number)
  res.json(quote(trip.zones, ages))
})

router.post('/:id/quote', async (req, res) => {
  const trip = await store.find(Number(req.params.id))
  const travellers = checkTravellers(req.body)
  res.json(quote(trip.zones, travellers.map(person => person.age)))
})

router.post('/:id/bookings', async (req, res) => {
  const trip = await store.find(Number(req.params.id))
  const booking = await bookings.book(trip, checkBooking(req.body))
  res.status(201).location(\`/bookings/\${booking.id}\`).json(booking)
})

module.exports = router
`
const bookingRoutes = `const express = require('express')
const bookings = require('../bookings')

const router = express.Router()

router.get('/:id', async (req, res) => {
  res.json(await bookings.find(Number(req.params.id)))
})

router.delete('/:id', async (req, res) => {
  await bookings.cancel(Number(req.params.id))
  res.status(204).end()
})

module.exports = router
`
const solution = {
  ...before,
  'schema.sql': schema,
  'db.js': db,
  'store.js': store,
  'bookings.js': bookings,
  'routes/trips.js': tripRoutes,
  'routes/bookings.js': bookingRoutes,
  'errors.js': before['errors.js']
    .replace('/** The only place', `class Conflict extends AppError {
  constructor(message) {
    super(409, message)
  }
}

/** The only place`)
    .replace('Invalid, handleErrors }', 'Invalid, Conflict, handleErrors }'),
  'validate.js': before['validate.js']
    .replace('module.exports = { checkTrip, checkTravellers }', `function checkBooking(sent) {
  const email = typeof sent?.email === 'string' ? sent.email.trim().toLowerCase() : ''
  if (!/^\\S+@\\S+\\.\\S+$/.test(email)) {
    throw new Invalid('Please check what you sent.', { email: 'must be an email address' })
  }
  return { email, travellers: checkTravellers(sent) }
}

module.exports = { checkTrip, checkTravellers, checkBooking }`),
  'app.js': before['app.js']
    .replace('const trips = require(\'./routes/trips\')', 'const bookings = require(\'./routes/bookings\')\nconst trips = require(\'./routes/trips\')')
    .replace('app.use(\'/trips\', trips)', 'app.use(\'/trips\', trips)\napp.use(\'/bookings\', bookings)'),
}

const TRIPS = [{ id: 1, from: 'Calder', to: 'Northam', zones: 2, seats: 40 }, { id: 2, from: 'Westry', to: 'Calder', zones: 4, seats: 60 }, { id: 3, from: 'Northam', to: 'Lakeside', zones: 5, seats: 30 }]
const booking = (...ages) => ({ email: 'ada@example.com', travellers: ages.map((age, i) => ({ name: `Traveller ${i + 1}`, age })) })
const seats = async (t, id) => (await t.http('GET', `/trips/${id}`)).body?.seats

const build = {
  intro: 'Restart your server, and every trip that people added is gone. Today the trips move into Postgres, and customers can finally book.',
  steps: [
    'In `schema.sql`, create two tables. `trips` has `id`, `from_city`, `to_city`, `zones` and `seats`. `bookings` has `id`, `trip_id`, `email`, `people` and `total`, and `trip_id` points to `trips`. Seats never go below 0. Insert the three trips from `store.js`. The checks run this file on an empty database.',
    'Rewrite `store.js` with SQL. Its functions become `async`, so the routes must `await` them, but every answer stays exactly as it was.',
    'In `db.js`, write `transaction(work)`. It borrows a client, runs `BEGIN`, `await work(client)` and `COMMIT`, or `ROLLBACK` when something throws, and always gives the client back.',
    '`POST /trips/1/bookings` takes `{ "email": "…", "travellers": [ … ] }` and answers 201 with `{ id, trip, email, people, total }`. The seats go down at the same time. When there aren’t enough, that’s a 409: write a `Conflict` in `errors.js`.',
    '`GET /bookings/1` shows a booking. `DELETE /bookings/1` cancels it, answers 204, and gives the seats back.',
    'A trip with bookings can’t be cancelled: Postgres refuses with code `23503`. Turn that into a 409 as well.',
  ],
  adds: {
    'schema.sql': '-- CREATE TABLE trips ( … );\n-- CREATE TABLE bookings ( … );\n-- INSERT INTO trips ( … ) VALUES ( … );\n',
    'db.js': `const { Pool } = require('pg')

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function transaction(work) {

}

module.exports = {
  query: (text, values) => pool.query(text, values),
  transaction,
  close: () => pool.end(),
}
`,
    'bookings.js': 'const db = require(\'./db\')\nconst { quote } = require(\'./fares\')\n\n',
    'routes/bookings.js': 'const express = require(\'express\')\nconst bookings = require(\'../bookings\')\n\nconst router = express.Router()\n\nmodule.exports = router\n',
  },
  open: t => t.load('app.js'),
  database: files => files['schema.sql'] ?? '',
  solution,
  checks: [
    ...works(
      gives('The trips come from Postgres', 'GET /trips', TRIPS),
      check('A new trip is in the table', async t => { const r = await t.http('POST', '/trips', { body: { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 } }); t.assert.equal(r.status, 201, 'the status'); t.assert.equal(await t.sql('SELECT from_city, to_city, zones, seats FROM trips WHERE id = 4'), [{ from_city: 'Calder', to_city: 'Lakeside', zones: 1, seats: 60 }], 'trip 4 in the table') }),
      asks('Filters, changes and deletes still work', ['GET /trips?to=calder&maxZones=4', { body: [TRIPS[1]] }], ['PATCH /trips/2', { send: { seats: 80 }, has: { seats: 80, from: 'Westry' } }], ['DELETE /trips/3', { status: 204 }], ['GET /trips/3', { status: 404, body: { error: 'No trip with number 3', fields: {} } }]),
      asks('A family books a trip', ['POST /trips/1/bookings', { send: booking(40, 10), status: 201, body: { id: 1, trip: 1, email: 'ada@example.com', people: 2, total: 15 } }], ['GET /bookings/1', { body: { id: 1, trip: 1, email: 'ada@example.com', people: 2, total: 15 } }]),
      check('Their seats are taken', async t => { await t.http('POST', '/trips/1/bookings', { body: booking(40, 10) }); t.assert.equal(await seats(t, 1), 38, 'the seats left on trip 1') }),
      check('Cancelling gives the seats back', async t => { await t.http('POST', '/trips/1/bookings', { body: booking(40, 10) }); t.assert.equal((await t.http('DELETE', '/bookings/1')).status, 204, 'the status'); t.assert.equal(await seats(t, 1), 40, 'the seats left on trip 1'); t.assert.equal((await t.http('GET', '/bookings/1')).status, 404, 'the status of a cancelled booking') }),
    ),
    ...careful(
      check('Five groups of ten at once don’t oversell', async t => { const all = await Promise.all(Array.from({ length: 5 }, () => t.http('POST', '/trips/1/bookings', { body: booking(...Array(10).fill(30)) }))); t.assert.equal(all.map(r => r.status).sort(), [201, 201, 201, 201, 409], 'the five statuses'); t.assert.equal(await seats(t, 1), 0, 'the seats left on trip 1') }),
      check('If a booking fails halfway, the seats come back', async t => { await jam(t, 'bookings'); const r = await t.http('POST', '/trips/1/bookings', { body: booking(30) }); t.assert.equal(r.status, 500, 'the status when Postgres can’t save the booking'); t.assert.equal(await seats(t, 1), 40, 'the seats left on trip 1') }),
      check('Every connection is given back', async t => { for (let i = 0; i < 4; i++) await t.http('POST', '/trips/3/bookings', { body: booking(...Array(10).fill(30)) }); for (let i = 0; i < 10; i++) t.assert.equal((await t.http('POST', '/trips/3/bookings', { body: booking(30) })).status, 409, 'the status for a full trip'); t.assert.equal((await t.http('POST', '/trips/1/bookings', { body: booking(30) })).status, 201, 'the status of a booking after 11 failed ones') }),
      asks('Nobody can smuggle in SQL', ["GET /trips?to=' OR 1=1 --", { body: [] }], ["GET /trips?to='; DROP TABLE bookings; --", { body: [] }], ['GET /trips', { body: TRIPS }]),
      asks('A booking is checked first', ['POST /trips/1/bookings', { send: { ...booking(30), email: 'ada' }, status: 400 }], ['POST /trips/1/bookings', { send: { email: 'ada@example.com', travellers: [] }, status: 400 }], ['POST /trips/99/bookings', { send: booking(30), status: 404 }]),
      asks('A trip with bookings stays', ['POST /trips/1/bookings', { send: booking(30), status: 201 }], ['DELETE /trips/1', { status: 409 }], ['GET /trips/1', { has: { id: 1 } }]),
      asks('Strange numbers are simply not found', ['GET /trips/abc', { status: 404 }], ['GET /bookings/abc', { status: 404 }], ['GET /bookings/7', { status: 404 }], ['DELETE /bookings/7', { status: 404 }]),
    ),
    ...tidy(
      ['The routes contain no SQL', (code, files) => !Object.entries(files).some(([name, text]) => name.startsWith('routes/') && /\b(SELECT|INSERT|UPDATE|DELETE FROM)\b|db\.query/.test(text)), 'Move the queries to `store.js` and `bookings.js`. The routes only call functions.'],
      ['No value is glued into SQL', code => !/=\s*'?\$\{|\(\s*'?\$\{(?!COLUMNS)/.test((code.match(/`[^`]*\b(?:SELECT|INSERT|UPDATE|DELETE)\b[^`]*`/g) ?? []).join('\n')), 'Use `$1`, `$2` and so on for every value, and pass the values in a list.'],
      ['The database guards the rules too', (code, files) => /references/i.test(files['schema.sql'] ?? '') && /check/i.test(files['schema.sql'] ?? ''), 'Add `REFERENCES trips` to `trip_id`, and a `CHECK (seats >= 0)`. Your code can have a bug, and then this still holds.'],
    ),
  ],
  hints: ['Go in this order: `schema.sql`, then `store.js`, then `await` in the routes. When the old checks pass again, start with bookings.', 'To keep the old names: `SELECT id, from_city AS "from", to_city AS "to", zones, seats FROM trips`. The quotes are needed, as `from` and `to` are SQL words.', 'In `bookings.js`: `return db.transaction(async client => { … })`. Inside, take the seats with `UPDATE … WHERE id = $1 AND seats >= $2`, throw `Conflict` when `rowCount` is 0, then insert with `RETURNING`.'],
  takeaway: 'Your data now survives restarts, crashes and crowds. From here on, everything you add stands on solid ground.',
}

const members = `CREATE TABLE members (
  id     int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name   text NOT NULL UNIQUE,
  points int NOT NULL DEFAULT 0 CHECK (points >= 0)
);

INSERT INTO members (name, points) VALUES ('Ada', 100), ('Bo', 20), ('Cy', 0);
`
const base = `const express = require('express')
const db = require('./db')

const app = express()
app.use(express.json())
`

const test = {
  questions: [
    ask('What can go wrong here?', ['Someone can send SQL that runs in your database', 'The query is too slow', '`rows` will be empty', 'Backticks don’t work in SQL'], 'The name becomes a part of the command. With `$1`, it stays a value.', 'db.query(`SELECT * FROM users WHERE name = \'${req.query.name}\'`)'),
    ask('A query finds nothing. What is `result.rows`?', ['An empty list', '`null`', '`undefined`', 'An error is thrown'], 'Finding nothing isn’t an error. So `rows[0]` is `undefined`, and that’s what to check for.'),
    ask('How do you find out which id Postgres gave to a new row?', ['Add `RETURNING id` to the `INSERT`', 'Ask for the highest id afterwards', 'Count the rows', 'Choose the id yourself'], 'Between your insert and your question, someone else may have added a row.'),
    ask('Why must a transaction use `client.query`, and not `pool.query`?', ['The pool may use another connection each time', '`pool.query` is slower', '`pool.query` can’t change data', 'It’s only a matter of style'], 'A transaction lives on one connection. A query on another one isn’t part of it.'),
    ask('What happens if you never call `client.release()`?', ['After a while, requests hang waiting for a connection', 'The transaction is undone', 'Nothing', 'Postgres deletes the client'], 'The pool lends out a fixed number of connections, 10 by default. Put `release` in `finally`.'),
    ask('What does `ROLLBACK` do?', ['It undoes everything since `BEGIN`', 'It undoes the last query', 'It deletes the table', 'It tries again'], 'All or nothing: that’s what a transaction promises.'),
    ask('An insert fails with the code `23505`. What does it mean?', ['The value already exists in a `UNIQUE` column', 'The table doesn’t exist', 'The database is down', 'The SQL has a typo'], 'Turn it into a 409, so that the customer knows what to change.'),
    ask('You check that an email is free, and then insert it. Why isn’t that enough?', ['Someone else can take it in between', 'The check is too slow', 'Emails can’t be compared', '`SELECT` doesn’t see new rows'], 'Two requests can both see “free”. Only a `UNIQUE` column stops the second one.'),
    ask('What does `count(*)` give in `pg`, for a table with 5 rows?', ['The text `\'5\'`', 'The number `5`', '`[5]`', '`true`'], 'Counts can grow beyond what a JavaScript number holds exactly, so `pg` keeps them as text. `count(*)::int` gives a number.'),
    ask('What does this return when there were only 2 seats left?', ['`rowCount` is 0, and nothing changed', '`rowCount` is 1, and -1 seats are left', 'An error is thrown', '`rowCount` is 2'], 'The condition doesn’t hold, so no row is touched. Look and take happen in one step.', 'db.query(\'UPDATE trips SET seats = seats - 3 WHERE id = 1 AND seats >= 3\')'),
    ask('What is a pool for?', ['It keeps connections open, so that each query doesn’t need a new one', 'It stores the results of queries', 'It makes a backup', 'It hides the password'], 'Opening a connection takes longer than most queries. So keep a few, and share them.'),
  ],
  tasks: [
    {
      name: 'Rich members', file: 'members.js',
      task: 'Write `richest(least)`. It returns the members with at least that many points, as `{ name, points }`, the richest first.',
      starter: 'const db = require(\'./db\')\n\nasync function richest(least) {\n\n}\n\nmodule.exports = { richest }\n',
      solution: 'const db = require(\'./db\')\n\nasync function richest(least) {\n  const { rows } = await db.query(\'SELECT name, points FROM members WHERE points >= $1 ORDER BY points DESC\', [least])\n  return rows\n}\n\nmodule.exports = { richest }\n',
      ...withDb(members),
      tests: [calls('At least 10 points', 'richest', [[10], [{ name: 'Ada', points: 100 }, { name: 'Bo', points: 20 }]]), calls('At least 100 points', 'richest', [[100], [{ name: 'Ada', points: 100 }]]), calls('Nobody has 500', 'richest', [[500], []])],
    },
    {
      name: 'A new member',
      task: 'Handle `POST /members` with `{ name }`. Answer 201 with `{ id, name, points }`: the table fills in the points. When the name is taken, answer 409.',
      starter: `${base}\napp.post('/members', async (req, res) => {\n\n})\n\nmodule.exports = app\n`,
      solution: `${base}\napp.post('/members', async (req, res) => {\n  try {\n    const { rows } = await db.query('INSERT INTO members (name) VALUES ($1) RETURNING id, name, points', [req.body.name])\n    res.status(201).json(rows[0])\n  } catch (err) {\n    if (err.code === '23505') return res.status(409).json({ error: 'That name is taken' })\n    throw err\n  }\n})\n\nmodule.exports = app\n`,
      ...withDb(members),
      tests: [asks('Di joins', ['POST /members', { send: { name: 'Di' }, status: 201, body: { id: 4, name: 'Di', points: 0 } }]), asks('Another Ada can’t', ['POST /members', { send: { name: 'Ada' }, status: 409 }]), check('Points can’t be sent along', async t => { await t.http('POST', '/members', { body: { name: 'Eve', points: 999 } }); t.assert.equal(await t.sql('SELECT points FROM members WHERE name = $1', ['Eve']), [{ points: 0 }], 'Eve’s points') })],
    },
    {
      name: 'Give points away', file: 'give.js',
      task: 'Write `give(from, to, points)`. In one transaction, it moves points from one member id to another. If the giver has too few, throw an error, and nothing changes. Give the client back in every case.',
      starter: 'const db = require(\'./db\')\n\nasync function give(from, to, points) {\n\n}\n\nmodule.exports = { give }\n',
      solution: 'const db = require(\'./db\')\n\nasync function give(from, to, points) {\n  const client = await db.connect()\n  try {\n    await client.query(\'BEGIN\')\n    const { rowCount } = await client.query(\'UPDATE members SET points = points - $2 WHERE id = $1 AND points >= $2\', [from, points])\n    if (rowCount === 0) throw new Error(\'Not enough points\')\n    const got = await client.query(\'UPDATE members SET points = points + $2 WHERE id = $1\', [to, points])\n    if (got.rowCount === 0) throw new Error(\'No such member\')\n    await client.query(\'COMMIT\')\n  } catch (err) {\n    await client.query(\'ROLLBACK\')\n    throw err\n  } finally {\n    client.release()\n  }\n}\n\nmodule.exports = { give }\n',
      ...withDb(members),
      tests: [
        check('Ada gives Bo 30', async t => { await t.exports.give(1, 2, 30); t.assert.equal(await t.sql('SELECT points FROM members ORDER BY id'), [{ points: 70 }, { points: 50 }, { points: 0 }], 'the points of Ada, Bo and Cy') }),
        check('Bo can’t give 30', async t => { let failed = false; try { await t.exports.give(2, 1, 30) } catch { failed = true } t.assert.ok(failed, 'Throw an error when there are too few points'); t.assert.equal(await t.sql('SELECT points FROM members ORDER BY id'), [{ points: 100 }, { points: 20 }, { points: 0 }], 'the points of Ada, Bo and Cy') }),
        check('It still works after 12 failures', async t => { for (let i = 0; i < 12; i++) await t.exports.give(3, 1, 5).catch(() => {}); await t.exports.give(1, 3, 5); t.assert.equal(await t.sql('SELECT points FROM members WHERE id = 3'), [{ points: 5 }], 'Cy’s points') }),
      ],
    },
    {
      name: 'Close an account',
      task: 'Handle `GET /members/:id`, which answers `{ name, points }`, and `DELETE /members/:id`, which answers 204. Both answer 404 when there’s no such member.',
      starter: `${base}\n\nmodule.exports = app\n`,
      solution: `${base}\napp.get('/members/:id', async (req, res) => {\n  const { rows } = await db.query('SELECT name, points FROM members WHERE id = $1', [req.params.id])\n  if (!rows[0]) return res.status(404).json({ error: 'No such member' })\n  res.json(rows[0])\n})\n\napp.delete('/members/:id', async (req, res) => {\n  const { rowCount } = await db.query('DELETE FROM members WHERE id = $1', [req.params.id])\n  if (rowCount === 0) return res.status(404).json({ error: 'No such member' })\n  res.status(204).end()\n})\n\nmodule.exports = app\n`,
      ...withDb(members),
      tests: [gives('Member 2 is Bo', 'GET /members/2', { name: 'Bo', points: 20 }), status('Member 9 isn’t there', 'GET /members/9', 404), asks('Cy leaves', ['DELETE /members/3', { status: 204 }], ['GET /members/3', { status: 404 }], ['DELETE /members/3', { status: 404 }], ['GET /members/1', { has: { name: 'Ada' } }])],
    },
  ],
}

export default { lessons, build, test }
