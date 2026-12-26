// Module 6: accounts, logins, and who may do what.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel } from '../../film.js'
import { check, file } from './parts.js'
import m5, { withDb } from './m5.js'

const LOGIN = file('login.js', `// Only for this lesson: a header says who's asking. In your project, a token does that.
const people = {
  ada: { id: 1, name: 'Ada', role: 'customer' },
  bo: { id: 2, name: 'Bo', role: 'staff' },
}

module.exports = (req, res, next) => {
  req.user = people[req.get('X-User')] ?? null
  next()
}
`)
const as = (who, more) => ({ headers: { 'X-User': who }, ...more })

const lessons = {
  'node-hash': {
    mode: 'write', file: 'passwords.js',
    story: 'A backup of the database was left on a train. If the passwords in it are readable, thieves can try them on every other site too.',
    learn: [
      'Never store a password. Store a **hash**: a fingerprint that can be made from the password, but not turned back into it.',
      'Ordinary fingerprints are too fast, as thieves can try billions a second. `scrypt` is slow on purpose.',
      'Mix in a **salt**, a few random bytes, new for each password. Then two people with the same password get different hashes. Store the salt next to the hash.',
      'To check a login, make the hash again with the same salt, and compare both with `timingSafeEqual`. Unlike `===`, it takes equally long for right and wrong ones.',
    ],
    example: `const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto')
const { promisify } = require('node:util')
const slowHash = promisify(scrypt)

async function demo() {
  const salt = randomBytes(16).toString('hex')
  const hash = await slowHash('open sesame', salt, 64)
  console.log(salt.length, hash.length)

  const stored = hash.toString('hex')
  const again = await slowHash('open sesame', salt, 64)
  console.log(timingSafeEqual(Buffer.from(stored, 'hex'), again))
}

demo()`,
    visual: travel(['password', 'scrypt', 'the database'],
      [6, 0, 'open sesame', 'First, 16 random bytes: the salt.', { notes: { 1: 'salt 9f3c…' } }],
      [7, 1, 'open sesame + 9f3c…', '`scrypt` chews on both for a moment, and gives 64 bytes.'],
      [10, 2, '9f3c… : a81d…', 'As text, salt and hash go into the database. The password doesn’t.', { tone: 'good' }],
      [11, 1, 'open sesame + 9f3c…', 'At the next login, the same salt gives the same hash.'],
      [12, 2, 'a81d… = a81d…', 'They’re equal, so the password was right. Nobody had to keep it.', { tone: 'good' }],
    ),
    task: 'Write `hash(password)`, which returns the salt and the hash as one text, like `salt:hash`, both in hex. Then write `matches(password, stored)`, which returns `true` or `false`.',
    starter: `const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto')
const { promisify } = require('node:util')
const slowHash = promisify(scrypt)

async function hash(password) {
  return password
}

async function matches(password, stored) {
  return password === stored
}

module.exports = { hash, matches }
`,
    solution: `const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto')
const { promisify } = require('node:util')
const slowHash = promisify(scrypt)

async function hash(password) {
  const salt = randomBytes(16).toString('hex')
  const key = await slowHash(password, salt, 64)
  return \`\${salt}:\${key.toString('hex')}\`
}

async function matches(password, stored) {
  const [salt, key] = stored.split(':')
  const again = await slowHash(password, salt, 64)
  return timingSafeEqual(Buffer.from(key, 'hex'), again)
}

module.exports = { hash, matches }
`,
    tests: [
      check('The hash doesn’t show the password', async ({ exports, assert }) => { const h = await exports.hash('mango-42'); assert.ok(typeof h === 'string' && !h.includes('mango'), 'The password is still readable in what you return'); assert.ok(/^[0-9a-f]{16,}:[0-9a-f]{64,}$/.test(h), `Return the salt and the hash in hex, with a colon in between. You returned ${String(h).slice(0, 60)}`) }),
      check('The right password matches', async ({ exports, assert }) => assert.equal(await exports.matches('mango-42', await exports.hash('mango-42')), true, 'the answer for the right password')),
      check('A wrong password doesn’t', async ({ exports, assert }) => assert.equal(await exports.matches('mango-43', await exports.hash('mango-42')), false, 'the answer for a wrong password')),
      check('The same password gets a new hash each time', async ({ exports, assert }) => assert.ok(await exports.hash('mango-42') !== await exports.hash('mango-42'), 'Both hashes are the same. Make a new salt for each password.')),
    ],
    hints: ['Make the salt with `randomBytes(16).toString(\'hex\')`, then `const key = await slowHash(password, salt, 64)`.', 'Return both as one text: `` `${salt}:${key.toString(\'hex\')}` ``.', 'In `matches`, take it apart with `stored.split(\':\')`, hash again with that salt, and `return timingSafeEqual(Buffer.from(key, \'hex\'), again)`.'],
    takeaway: 'If you can tell a customer their password, so can a thief. A server that’s built well simply doesn’t know it.',
  },

  'node-tokens': {
    mode: 'write', file: 'sessions.js',
    story: 'Nobody wants to type their password for every click. So after logging in, they get a pass. It had better not be “pass number 17”.',
    learn: [
      'A **token** is a long random text. Whoever shows it is logged in. `randomBytes(32).toString(\'base64url\')` makes one that nobody can guess.',
      'Treat it like a password: store only its hash. As it’s long and random, the fast `sha256` is good enough here.',
      '`createHash(\'sha256\').update(token).digest(\'hex\')` always gives the same result for the same token, so you can search for it.',
      'A pass must end some day. Store when, and only accept it while `expires_at > now()`.',
    ],
    example: `const { createHash, randomBytes } = require('node:crypto')

const code = randomBytes(12).toString('base64url')
console.log(code.length)

const print = createHash('sha256').update('hello').digest('hex')
console.log(print.slice(0, 10))

const again = createHash('sha256').update('hello').digest('hex')
console.log(again === print)`,
    visual: travel(['your server', 'the customer', 'the database'],
      [3, 0, 'randomBytes(12)', 'Twelve random bytes, written as a short text.'],
      [4, 1, 'k3J…', 'The customer gets the text itself. This is the only time you show it.', { tone: 'good' }],
      [6, 0, 'sha256', 'The hash is made from it, always in the same way.'],
      [7, 2, '2cf24dba5f…', 'Only the hash is stored. If someone steals it, they can’t log in with it.'],
      [[9, 10], 2, '2cf24dba5f… = 2cf24dba5f…', 'When the text comes back, its hash leads you to the right row.', { tone: 'good' }],
    ),
    task: 'Write the three functions. `start(accountId)` makes a token, stores its hash and returns the token. `find(token)` returns the `account_id`, or `null` if the token is unknown or has expired. `end(token)` deletes it.',
    starter: `const { createHash, randomBytes } = require('node:crypto')
const db = require('./db')

async function start(accountId) {

}

async function find(token) {

}

async function end(token) {

}

module.exports = { start, find, end }
`,
    solution: `const { createHash, randomBytes } = require('node:crypto')
const db = require('./db')

const hashOf = token => createHash('sha256').update(token).digest('hex')

async function start(accountId) {
  const token = randomBytes(32).toString('base64url')
  await db.query('INSERT INTO sessions (token_hash, account_id) VALUES ($1, $2)', [hashOf(token), accountId])
  return token
}

async function find(token) {
  const { rows } = await db.query(
    'SELECT account_id FROM sessions WHERE token_hash = $1 AND expires_at > now()',
    [hashOf(token)],
  )
  return rows[0]?.account_id ?? null
}

async function end(token) {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashOf(token)])
}

module.exports = { start, find, end }
`,
    ...withDb(`CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  account_id int NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);
`),
    tests: [
      check('A token leads back to its account', async ({ exports, assert }) => { const token = await exports.start(7); assert.equal(await exports.find(token), 7, 'the account of the token') }),
      check('Tokens are long, and never the same', async ({ exports, assert }) => { const [a, b] = [await exports.start(7), await exports.start(7)]; assert.ok(typeof a === 'string' && a.length >= 32, `A token should have at least 32 characters, but this one is ${a}`); assert.ok(a !== b, 'Two sessions got the same token') }),
      check('The token itself isn’t in the database', async t => { const token = await t.exports.start(7); const rows = await t.sql('SELECT * FROM sessions'); t.assert.equal(rows.length, 1, 'the number of sessions'); t.assert.ok(!JSON.stringify(rows).includes(token), 'The token can be read in the table. Store its hash instead.') }),
      check('An unknown token gives null', async ({ exports, assert }) => { await exports.start(7); assert.equal(await exports.find('guess'), null, 'the account of a guess') }),
      check('An expired token gives null', async t => { const token = await t.exports.start(7); await t.sql("UPDATE sessions SET expires_at = now() - interval '1 minute'"); t.assert.equal(await t.exports.find(token), null, 'the account of an old token') }),
      check('After end(), it’s over', async ({ exports, assert }) => { const [a, b] = [await exports.start(7), await exports.start(8)]; await exports.end(a); assert.equal(await exports.find(a), null, 'the account of an ended token'); assert.equal(await exports.find(b), 8, 'the account of another token') }),
    ],
    hints: ['All three need the hash, so write a helper: `const hashOf = token => createHash(\'sha256\').update(token).digest(\'hex\')`.', '`start` inserts `hashOf(token)` and `accountId`. The table fills in `expires_at`. Then return the token itself.', '`find` asks for `WHERE token_hash = $1 AND expires_at > now()`, and returns `rows[0]?.account_id ?? null`.'],
    takeaway: 'A session in your own database has one big advantage: you can end it. One delete, and a stolen pass is worthless.',
  },

  'node-own': {
    mode: 'write',
    story: 'Ada changed the number in the address from 1 to 2, and there it was: somebody else’s ticket, with name and seat.',
    learn: [
      'Being logged in isn’t enough. For everything a customer opens, ask: is it theirs?',
      'Look with both at once: the id **and** the owner. In SQL that’s `WHERE id = $1 AND account_id = $2`.',
      'If it’s someone else’s, answer 404, as if it weren’t there. A 403 would confirm that it exists.',
      'This is one of the most common holes in real APIs, since nobody notices it while testing with one account.',
    ],
    example: `const express = require('express')
const login = require('./login')

const app = express()
app.use(login)

const notes = [
  { id: 1, owner: 1, text: 'Buy stamps' },
  { id: 2, owner: 2, text: 'Surprise party!' },
]

app.get('/notes/:id', (req, res) => {
  const note = notes.find(n =>
    n.id === Number(req.params.id) && n.owner === req.user?.id)
  if (!note) return res.status(404).json({ error: 'No such note' })
  res.json(note)
})

module.exports = app`,
    exampleGiven: [LOGIN],
    visual: travel(['Ada', 'login', 'your route', 'notes'],
      [5, 1, 'X-User: ada', 'The login puts Ada in `req.user`. Her id is 1.'],
      [12, 0, 'GET /notes/2', 'Ada asks for note 2. It’s Bo’s.'],
      [[13, 14], 3, 'id 2 and owner 1', 'Is there a note with this id, which also belongs to her?'],
      [15, 2, 'nothing', 'No, there isn’t.', { tone: 'bad' }],
      [15, 0, '404', 'She gets the same answer as for a note that never existed.', { tone: 'good' }],
    ),
    task: 'Ada sees everybody’s tickets. Change all three routes: `GET /tickets` lists only your own, and `GET` and `DELETE /tickets/:id` answer 404 for someone else’s. Without a login, answer 401 everywhere.',
    starter: `const express = require('express')
const login = require('./login')

const app = express()
app.use(login)

let tickets = [
  { id: 1, owner: 1, seat: '12A' },
  { id: 2, owner: 2, seat: '4C' },
  { id: 3, owner: 1, seat: '12B' },
]

app.get('/tickets', (req, res) => {
  res.json(tickets)
})

app.get('/tickets/:id', (req, res) => {
  const ticket = tickets.find(t => t.id === Number(req.params.id))
  if (!ticket) return res.status(404).json({ error: 'No such ticket' })
  res.json(ticket)
})

app.delete('/tickets/:id', (req, res) => {
  tickets = tickets.filter(t => t.id !== Number(req.params.id))
  res.status(204).end()
})

module.exports = app
`,
    solution: `const express = require('express')
const login = require('./login')

const app = express()
app.use(login)
app.use((req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please log in' })
  next()
})

let tickets = [
  { id: 1, owner: 1, seat: '12A' },
  { id: 2, owner: 2, seat: '4C' },
  { id: 3, owner: 1, seat: '12B' },
]

const findOwn = req => tickets.find(t => t.id === Number(req.params.id) && t.owner === req.user.id)

app.get('/tickets', (req, res) => {
  res.json(tickets.filter(t => t.owner === req.user.id))
})

app.get('/tickets/:id', (req, res) => {
  const ticket = findOwn(req)
  if (!ticket) return res.status(404).json({ error: 'No such ticket' })
  res.json(ticket)
})

app.delete('/tickets/:id', (req, res) => {
  const ticket = findOwn(req)
  if (!ticket) return res.status(404).json({ error: 'No such ticket' })
  tickets = tickets.filter(t => t !== ticket)
  res.status(204).end()
})

module.exports = app
`,
    given: [LOGIN],
    tests: [
      gives('Ada sees her two tickets', 'GET /tickets', [{ id: 1, owner: 1, seat: '12A' }, { id: 3, owner: 1, seat: '12B' }], as('ada')),
      gives('She can open her own', 'GET /tickets/3', { id: 3, owner: 1, seat: '12B' }, as('ada')),
      status('Bo’s ticket isn’t there for her', 'GET /tickets/2', 404, as('ada', { body: { error: 'No such ticket' } })),
      asks('She can’t delete it either', ['DELETE /tickets/2', as('ada', { status: 404 })], ['GET /tickets/2', as('bo', { has: { seat: '4C' } })]),
      asks('Her own she can delete', ['DELETE /tickets/1', as('ada', { status: 204 })], ['GET /tickets/1', as('ada', { status: 404 })]),
      asks('Strangers get a 401', ['GET /tickets', { status: 401 }], ['GET /tickets/1', { status: 401 }], ['DELETE /tickets/1', { status: 401 }]),
    ],
    hints: ['For the 401, add a middleware after `login`: if there’s no `req.user`, answer 401, and otherwise call `next()`.', 'The list becomes `tickets.filter(t => t.owner === req.user.id)`.', 'Both single routes can share one helper: `tickets.find(t => t.id === Number(req.params.id) && t.owner === req.user.id)`.'],
    takeaway: 'Test every address with two accounts. Whatever the second one can see of the first is a leak.',
  },

  'node-roles': {
    mode: 'write',
    story: 'A customer found the page for changing trips, and moved the Kestrel to a more convenient time. More convenient for them, that is.',
    learn: [
      'A **role** says what kind of user someone is, such as `customer` or `staff`. It’s stored with the account.',
      '401 means “I don’t know who you are”. 403 means “I know who you are, and you may not”.',
      'A function can make a middleware: `const only = role => (req, res, next) => { … }`. Then `only(\'staff\')` fits any route.',
      'Put it between the address and the handler: `app.post(\'/trips\', only(\'staff\'), (req, res) => { … })`.',
    ],
    example: `const express = require('express')
const login = require('./login')

const app = express()
app.use(login)

const openFrom = hour => (req, res, next) => {
  if (Number(req.get('X-Hour')) < hour) {
    return res.status(403).json({ error: \`Closed until \${hour}\` })
  }
  next()
}

app.get('/shop', openFrom(9), (req, res) => {
  res.json({ welcome: true })
})

module.exports = app`,
    exampleGiven: [LOGIN],
    visual: travel(['browser', 'openFrom(9)', 'your route'],
      [14, 1, 'openFrom(9)', 'When the app starts, `openFrom(9)` runs once, and gives back a middleware that remembers the 9.'],
      [14, 0, 'GET /shop at 8', 'A request comes in at eight.'],
      [8, 1, '8 < 9', 'The middleware looks first.', { tone: 'bad' }],
      [9, 0, '403 Closed until 9', 'It answers, and your route never runs.'],
      [[8, 11], 1, '10 < 9? No', 'At ten, it calls `next()`.'],
      [15, 2, '{ welcome: true }', 'Now the route may answer.', { tone: 'good' }],
    ),
    task: 'Write `only(role)`, which makes a middleware. Without a login it answers 401, and with another role 403, both with an `error`. Protect `POST` and `DELETE` with `only(\'staff\')`. Everybody may still read the trips.',
    starter: `const express = require('express')
const login = require('./login')

const app = express()
app.use(express.json())
app.use(login)

let trips = [{ id: 1, to: 'Calder' }]

app.get('/trips', (req, res) => res.json(trips))

app.post('/trips', (req, res) => {
  const trip = { id: trips.length + 1, to: req.body.to }
  trips.push(trip)
  res.status(201).json(trip)
})

app.delete('/trips/:id', (req, res) => {
  trips = trips.filter(t => t.id !== Number(req.params.id))
  res.status(204).end()
})

module.exports = app
`,
    solution: `const express = require('express')
const login = require('./login')

const app = express()
app.use(express.json())
app.use(login)

let trips = [{ id: 1, to: 'Calder' }]

const only = role => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please log in' })
  if (req.user.role !== role) return res.status(403).json({ error: 'You may not do this' })
  next()
}

app.get('/trips', (req, res) => res.json(trips))

app.post('/trips', only('staff'), (req, res) => {
  const trip = { id: trips.length + 1, to: req.body.to }
  trips.push(trip)
  res.status(201).json(trip)
})

app.delete('/trips/:id', only('staff'), (req, res) => {
  trips = trips.filter(t => t.id !== Number(req.params.id))
  res.status(204).end()
})

module.exports = app
`,
    given: [LOGIN],
    tests: [
      asks('Everybody can read', ['GET /trips', { body: [{ id: 1, to: 'Calder' }] }], ['GET /trips', as('ada', { body: [{ id: 1, to: 'Calder' }] })]),
      asks('Staff can add and delete', ['POST /trips', as('bo', { send: { to: 'Westry' }, status: 201 })], ['DELETE /trips/1', as('bo', { status: 204 })], ['GET /trips', { body: [{ id: 2, to: 'Westry' }] }]),
      asks('A customer gets a 403', ['POST /trips', as('ada', { send: { to: 'Westry' }, status: 403 })], ['DELETE /trips/1', as('ada', { status: 403 })]),
      asks('A stranger gets a 401', ['POST /trips', { send: { to: 'Westry' }, status: 401 }], ['DELETE /trips/1', { status: 401 }]),
      asks('Refused requests change nothing', ['DELETE /trips/1', as('ada', { status: 403 })], ['GET /trips', { body: [{ id: 1, to: 'Calder' }] }]),
    ],
    hints: ['`const only = role => (req, res, next) => { … }`: the first arrow remembers the role, the second is the middleware.', 'Two checks, in this order: `if (!req.user)` answers 401, and `if (req.user.role !== role)` answers 403. Then `next()`.', 'Use it as `app.post(\'/trips\', only(\'staff\'), (req, res) => { … })`, and the same for the delete.'],
    takeaway: 'Hiding a button isn’t protection. The server has to say no, every time, to everyone who may not.',
  },
}

// ---- The build ----
const before = m5.build.solution
const schema = before['schema.sql']
  .replace('CREATE TABLE bookings (', `CREATE TABLE accounts (
  id            int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'staff'))
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  account_id int NOT NULL REFERENCES accounts ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE TABLE bookings (`)
  .replace('  id      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  trip_id int NOT NULL REFERENCES trips,\n  email   text NOT NULL,\n  people  int NOT NULL CHECK (people > 0),\n  total   int NOT NULL CHECK (total >= 0)', '  id         int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  trip_id    int NOT NULL REFERENCES trips,\n  account_id int NOT NULL REFERENCES accounts,\n  people     int NOT NULL CHECK (people > 0),\n  total      int NOT NULL CHECK (total >= 0)')

const solution = {
  ...before,
  'schema.sql': schema,
  'passwords.js': lessons['node-hash'].solution,
  'accounts.js': `// All SQL about accounts.
const db = require('./db')
const { Conflict } = require('./errors')
const passwords = require('./passwords')

async function create({ email, password }) {
  try {
    const { rows } = await db.query(
      \`INSERT INTO accounts (email, password_hash)
       VALUES ($1, $2) RETURNING id, email, role\`,
      [email, await passwords.hash(password)],
    )
    return rows[0]
  } catch (err) {
    if (err.code === '23505') throw new Conflict('That email is taken.')
    throw err
  }
}

// For an email that nobody has, we compare with this one. It takes just as long,
// so the time doesn't tell who has an account either.
const nobody = passwords.hash('nobody')

/** The account with this email and password, or null. */
async function check({ email, password }) {
  const { rows } = await db.query('SELECT id, password_hash FROM accounts WHERE email = $1', [email])
  const fits = await passwords.matches(password, rows[0]?.password_hash ?? await nobody)
  return fits && rows.length > 0 ? { id: rows[0].id } : null
}

module.exports = { create, check }
`,
  'sessions.js': `const { createHash, randomBytes } = require('node:crypto')
const db = require('./db')

const hashOf = token => createHash('sha256').update(token).digest('hex')

async function start(accountId) {
  const token = randomBytes(32).toString('base64url')
  await db.query('INSERT INTO sessions (token_hash, account_id) VALUES ($1, $2)', [hashOf(token), accountId])
  return token
}

/** The account that this token belongs to, or null. */
async function find(token) {
  const { rows } = await db.query(
    \`SELECT a.id, a.email, a.role
     FROM sessions s JOIN accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > now()\`,
    [hashOf(token)],
  )
  return rows[0] ?? null
}

async function end(token) {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashOf(token)])
}

module.exports = { start, find, end }
`,
  'auth.js': `const { Forbidden, Unauthorized } = require('./errors')
const sessions = require('./sessions')

/** Finds out who's asking, and puts them in req.account. Strangers are fine here. */
async function identify(req, res, next) {
  const [kind, token] = (req.get('Authorization') ?? '').split(' ')
  if (kind === 'Bearer' && token) {
    req.token = token
    req.account = await sessions.find(token)
  }
  next()
}

function needLogin(req, res, next) {
  if (!req.account) throw new Unauthorized('Please log in first.')
  next()
}

const only = role => (req, res, next) => {
  if (!req.account) throw new Unauthorized('Please log in first.')
  if (req.account.role !== role) throw new Forbidden('You may not do this.')
  next()
}

module.exports = { identify, needLogin, only }
`,
  'routes/accounts.js': `const express = require('express')
const accounts = require('../accounts')
const { needLogin } = require('../auth')
const { Unauthorized } = require('../errors')
const sessions = require('../sessions')
const { checkAccount, checkLogin } = require('../validate')

const router = express.Router()

router.post('/accounts', async (req, res) => {
  res.status(201).json(await accounts.create(checkAccount(req.body)))
})

router.post('/sessions', async (req, res) => {
  const account = await accounts.check(checkLogin(req.body))
  // The same words for both, so that nobody can find out who has an account.
  if (!account) throw new Unauthorized('That email and password don\\'t fit.')
  res.status(201).json({ token: await sessions.start(account.id) })
})

router.delete('/sessions', needLogin, async (req, res) => {
  await sessions.end(req.token)
  res.status(204).end()
})

router.get('/me', needLogin, (req, res) => {
  res.json(req.account)
})

module.exports = router
`,
  'errors.js': before['errors.js']
    .replace('/** The only place', `class Unauthorized extends AppError {
  constructor(message) {
    super(401, message)
  }
}

class Forbidden extends AppError {
  constructor(message) {
    super(403, message)
  }
}

/** The only place`)
    .replace('Conflict, handleErrors }', 'Conflict, Unauthorized, Forbidden, handleErrors }'),
  'validate.js': before['validate.js']
    .replace(/function checkBooking[\s\S]*$/, `const emailOf = sent => (typeof sent?.email === 'string' ? sent.email.trim().toLowerCase() : '')

function checkAccount(sent) {
  const email = emailOf(sent)
  const password = sent?.password
  const fields = {}
  if (!/^\\S+@\\S+\\.\\S+$/.test(email)) fields.email = 'must be an email address'
  if (typeof password !== 'string' || password.length < 10 || password.length > 200) {
    fields.password = 'must have at least 10 characters'
  }
  stopIfAny(fields)
  return { email, password }
}

function checkLogin(sent) {
  if (typeof sent?.password !== 'string') {
    throw new Invalid('Please check what you sent.', { password: 'is missing' })
  }
  return { email: emailOf(sent), password: sent.password }
}

module.exports = { checkTrip, checkTravellers, checkAccount, checkLogin }
`),
  'bookings.js': before['bookings.js']
    .replace("'id, trip_id AS trip, email, people, total'", "'id, trip_id AS trip, people, total'")
    .replace('async function book(trip, { email, travellers })', 'async function book(account, trip, travellers)')
    .replace('(trip_id, email, people, total)', '(trip_id, account_id, people, total)')
    .replace('[trip.id, email, people, total]', '[trip.id, account.id, people, total]')
    .replace('async function find(id) {\n  if (isId(id)) {\n    const { rows } = await db.query(`SELECT ${COLUMNS} FROM bookings WHERE id = $1`, [id])', 'async function list(account) {\n  const { rows } = await db.query(`SELECT ${COLUMNS} FROM bookings WHERE account_id = $1 ORDER BY id`, [account.id])\n  return rows\n}\n\n/** Only finds a booking of this account. Others don\'t exist, as far as they know. */\nasync function find(account, id) {\n  if (isId(id)) {\n    const { rows } = await db.query(`SELECT ${COLUMNS} FROM bookings WHERE id = $1 AND account_id = $2`, [id, account.id])')
    .replace('async function cancel(id) {\n  await find(id)', 'async function cancel(account, id) {\n  await find(account, id)')
    .replace('module.exports = { book, find, cancel }', 'module.exports = { book, list, find, cancel }'),
  'routes/bookings.js': `const express = require('express')
const { needLogin } = require('../auth')
const bookings = require('../bookings')

const router = express.Router()
router.use(needLogin)

router.get('/', async (req, res) => {
  res.json(await bookings.list(req.account))
})

router.get('/:id', async (req, res) => {
  res.json(await bookings.find(req.account, Number(req.params.id)))
})

router.delete('/:id', async (req, res) => {
  await bookings.cancel(req.account, Number(req.params.id))
  res.status(204).end()
})

module.exports = router
`,
  'routes/trips.js': before['routes/trips.js']
    .replace('const bookings = require(\'../bookings\')', 'const { needLogin, only } = require(\'../auth\')\nconst bookings = require(\'../bookings\')')
    .replace('checkBooking, checkTrip, checkTravellers', 'checkTrip, checkTravellers')
    .replace('router.post(\'/\', async', 'router.post(\'/\', only(\'staff\'), async')
    .replace('router.patch(\'/:id\', async', 'router.patch(\'/:id\', only(\'staff\'), async')
    .replace('router.delete(\'/:id\', async', 'router.delete(\'/:id\', only(\'staff\'), async')
    .replace('router.post(\'/:id/bookings\', async', 'router.post(\'/:id/bookings\', needLogin, async')
    .replace('bookings.book(trip, checkBooking(req.body))', 'bookings.book(req.account, trip, checkTravellers(req.body))'),
  'app.js': before['app.js']
    .replace('const { NotFound, handleErrors } = require(\'./errors\')', 'const { identify } = require(\'./auth\')\nconst { NotFound, handleErrors } = require(\'./errors\')\nconst accounts = require(\'./routes/accounts\')')
    .replace('app.use(\'/trips\', trips)', 'app.use(identify)\n\napp.use(accounts)\napp.use(\'/trips\', trips)'),
}

const PASSWORD = 'mango-42-lamp'
const people = (...ages) => ({ travellers: ages.map((age, i) => ({ name: `Traveller ${i + 1}`, age })) })
/** Signs somebody up and in. Gives back a function that sends requests as them. */
export async function person(t, email = 'ada@example.com', role) {
  const made = await t.http('POST', '/accounts', { body: { email, password: PASSWORD } })
  if (made.status !== 201) throw new Error(`POST /accounts should answer 201 for ${email}, but answered ${made.status}`)
  if (role) await t.sql('UPDATE accounts SET role = $2 WHERE email = $1', [email, role])
  const came = await t.http('POST', '/sessions', { body: { email, password: PASSWORD } })
  if (typeof came.body?.token !== 'string') throw new Error(`POST /sessions should answer 201 with { "token": "…" }, but answered ${came.status} with ${JSON.stringify(came.body)}`)
  const headers = { Authorization: `Bearer ${came.body.token}` }
  const send = (line, body) => { const [method, url] = line.split(' '); return t.http(method, url, { headers, ...(body !== undefined && { body }) }) }
  return Object.assign(send, { token: came.body.token })
}
export const expect = (t, r, want, what) => t.assert.equal(r.status, want, `the status of ${what}`)

const build = {
  intro: 'Anyone can cancel anyone’s booking, or even a whole train. Today you find out who’s asking, and what they may do.',
  steps: [
    'Add two tables to `schema.sql`. `accounts` has `id`, `email`, `password_hash` and `role`, which is `customer` unless you change it in the database. `sessions` has `token_hash`, `account_id` and `expires_at`, a week from now. In `bookings`, `account_id` takes the place of `email`.',
    '`POST /accounts` with `{ email, password }` answers 201 with `{ id, email, role }`. A password has at least 10 characters. A taken email is a 409. Store only a hash, as in the first lesson.',
    '`POST /sessions` with the same two answers 201 with `{ token }`. If they don’t fit, answer 401 with the same words for a wrong password and an unknown email. `DELETE /sessions` logs out.',
    'In `auth.js`, a middleware reads `Authorization: Bearer <token>`, and puts the account in `req.account`. `GET /me` answers with it. Without a valid token, that’s a 401.',
    'Booking needs a login, and no `email` any more. `GET /bookings` lists your own. Someone else’s booking is a 404, for reading and for cancelling.',
    'Only `staff` may add, change and cancel trips. Customers get a 403, strangers a 401. Everybody may read trips and ask for quotes.',
  ],
  adds: {
    'passwords.js': 'const { randomBytes, scrypt, timingSafeEqual } = require(\'node:crypto\')\nconst { promisify } = require(\'node:util\')\nconst slowHash = promisify(scrypt)\n\n',
    'sessions.js': 'const { createHash, randomBytes } = require(\'node:crypto\')\nconst db = require(\'./db\')\n\n',
    'accounts.js': 'const db = require(\'./db\')\nconst { Conflict } = require(\'./errors\')\nconst passwords = require(\'./passwords\')\n\n',
    'auth.js': 'const sessions = require(\'./sessions\')\n\nasync function identify(req, res, next) {\n  next()\n}\n\nmodule.exports = { identify }\n',
    'routes/accounts.js': 'const express = require(\'express\')\n\nconst router = express.Router()\n\nmodule.exports = router\n',
  },
  open: t => t.load('app.js'),
  database: files => files['schema.sql'] ?? '',
  solution,
  checks: [
    ...works(
      asks('You can sign up', ['POST /accounts', { send: { email: 'Ada@example.com', password: PASSWORD }, status: 201, body: { id: 1, email: 'ada@example.com', role: 'customer' } }]),
      check('You can log in, and the server knows you', async t => { const ada = await person(t); const me = await ada('GET /me'); expect(t, me, 200, 'GET /me'); t.assert.equal({ email: me.body?.email, role: me.body?.role }, { email: 'ada@example.com', role: 'customer' }, 'the answer to GET /me') }),
      asks('A wrong password doesn’t work', ['POST /accounts', { send: { email: 'ada@example.com', password: PASSWORD }, status: 201 }], ['POST /sessions', { send: { email: 'ada@example.com', password: 'mango-43-lamp' }, status: 401 }]),
      check('You can book, and see your bookings', async t => { const ada = await person(t); const made = await ada('POST /trips/1/bookings', people(40, 10)); expect(t, made, 201, 'a booking'); t.assert.equal(made.body, { id: 1, trip: 1, people: 2, total: 15 }, 'the booking'); t.assert.equal((await ada('GET /bookings')).body, [{ id: 1, trip: 1, people: 2, total: 15 }], 'the answer to GET /bookings') }),
      check('Staff can run the trips', async t => { const bo = await person(t, 'bo@example.com', 'staff'); expect(t, await bo('POST /trips', { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }), 201, 'a new trip'); expect(t, await bo('PATCH /trips/4', { seats: 80 }), 200, 'a change'); expect(t, await bo('DELETE /trips/4'), 204, 'a cancelled trip') }),
      check('You can log out', async t => { const ada = await person(t); expect(t, await ada('DELETE /sessions'), 204, 'DELETE /sessions'); expect(t, await ada('GET /me'), 401, 'GET /me after logging out') }),
    ),
    ...careful(
      check('No password can be read in the database', async t => { const made = await t.http('POST', '/accounts', { body: { email: 'ada@example.com', password: PASSWORD } }); expect(t, made, 201, 'POST /accounts'); const rows = await t.sql('SELECT * FROM accounts'); t.assert.ok(rows.length === 1 && !JSON.stringify(rows).includes(PASSWORD), 'The password itself is in the table. Store its hash.'); t.assert.ok(!/hash|password/.test(JSON.stringify(made.body)), 'Nothing about the password should go out, not even its hash.') }),
      check('No token can be read in the database', async t => { const ada = await person(t); t.assert.ok(!JSON.stringify(await t.sql('SELECT * FROM sessions')).includes(ada.token), 'The token itself is in the table. Store its hash.') }),
      check('Nobody can find out who has an account', async t => { await t.http('POST', '/accounts', { body: { email: 'ada@example.com', password: PASSWORD } }); const wrong = await t.http('POST', '/sessions', { body: { email: 'ada@example.com', password: 'mango-43-lamp' } }); const nobody = await t.http('POST', '/sessions', { body: { email: 'eve@example.com', password: PASSWORD } }); t.assert.equal([nobody.status, nobody.body], [wrong.status, wrong.body], 'the answer for an unknown email, compared with a wrong password,') }),
      asks('Bad sign-ups are refused', ['POST /accounts', { send: { email: 'ada', password: PASSWORD }, status: 400 }], ['POST /accounts', { send: { email: 'ada@example.com', password: 'short' }, status: 400 }], ['POST /accounts', { send: { email: 'ada@example.com', password: 1234567890 }, status: 400 }], ['POST /accounts', { status: 400 }]),
      asks('An email can only be used once', ['POST /accounts', { send: { email: 'ada@example.com', password: PASSWORD }, status: 201 }], ['POST /accounts', { send: { email: 'ADA@example.com', password: PASSWORD }, status: 409 }]),
      asks('Nobody makes themselves staff', ['POST /accounts', { send: { email: 'eve@example.com', password: PASSWORD, role: 'staff' }, status: 201, has: { role: 'customer' } }]),
      check('Someone else’s booking doesn’t exist for you', async t => { const ada = await person(t); const eve = await person(t, 'eve@example.com'); expect(t, await ada('POST /trips/1/bookings', people(40)), 201, 'Ada’s booking'); t.assert.equal((await eve('GET /bookings')).body, [], 'Eve’s bookings'); expect(t, await eve('GET /bookings/1'), 404, 'Eve reading Ada’s booking'); expect(t, await eve('DELETE /bookings/1'), 404, 'Eve cancelling Ada’s booking'); expect(t, await ada('GET /bookings/1'), 200, 'Ada reading her booking') }),
      check('Customers can’t touch the trips', async t => { const ada = await person(t); expect(t, await ada('POST /trips', { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }), 403, 'a customer adding a trip'); expect(t, await ada('PATCH /trips/1', { seats: 1 }), 403, 'a customer changing a trip'); expect(t, await ada('DELETE /trips/1'), 403, 'a customer cancelling a trip') }),
      asks('Strangers can look, but not touch', ['GET /trips/1', { has: { id: 1 } }], ['GET /trips/1/quote?ages=40', { has: { total: 10 } }], ['POST /trips/1/bookings', { send: people(40), status: 401 }], ['GET /bookings', { status: 401 }], ['DELETE /trips/1', { status: 401 }], ['GET /me', { status: 401 }]),
      check('Old and invented tokens don’t work', async t => { const ada = await person(t); expect(t, await t.http('GET', '/me', { headers: { Authorization: 'Bearer guess' } }), 401, 'GET /me with an invented token'); await t.sql("UPDATE sessions SET expires_at = now() - interval '1 minute'"); expect(t, await ada('GET /me'), 401, 'GET /me with an expired token') }),
    ),
    ...tidy(
      ['Who may do what is easy to see', (code, files) => /(post|patch|delete)\([^)]*,\s*\w+\(?/.test(files['routes/trips.js'] ?? '') && !/\.role\b/.test(files['routes/trips.js'] ?? ''), 'Use a middleware between the address and the handler: `router.post(\'/\', only(\'staff\'), async (req, res) => { … })`.'],
      ['Passwords have a file of their own', (code, files) => /scrypt/.test(files['passwords.js'] ?? '') && Object.entries(files).every(([name, text]) => name === 'passwords.js' || !/scrypt/.test(text)), 'Keep `scrypt` in `passwords.js`. Security code should be in one place, where you can check it.'],
      ['Secrets are compared safely', code => /timingSafeEqual\(/.test(code) && /randomBytes\(/.test(code) && !/Math\.random/.test(code), 'Use `randomBytes` for everything secret, and `timingSafeEqual` to compare hashes. `Math.random` can be predicted.'],
    ),
  ],
  hints: ['Your lessons are most of the work: `passwords.js` comes from “Never store a password”, and `sessions.js` from “A pass nobody can guess”. Do these first, then `POST /accounts` and `POST /sessions`.', 'Plug `identify` in with `app.use(identify)` before all routes. It never refuses anyone: it only looks who’s there. `needLogin` and `only(\'staff\')` do the refusing.', 'Give the account to your functions: `bookings.find(req.account, id)` asks `WHERE id = $1 AND account_id = $2`. If nothing comes back, throw the same `NotFound` as always.'],
  takeaway: 'You built a login from its parts, so you know what each one is for. Many people who use one every day can’t say that.',
}

const test = {
  questions: [
    ask('Why store a hash, and not the password?', ['Whoever steals the database still doesn’t have the passwords', 'It takes less space', 'It’s faster to compare', 'Postgres can’t store passwords'], 'A hash can’t be turned back. And people use the same password elsewhere, so a leak would hurt them there too.'),
    ask('What is a salt good for?', ['The same password gives a different hash for each person', 'It makes the password longer to type', 'It hides the email', 'It makes `scrypt` faster'], 'Without it, thieves could hash a list of common passwords once, and compare it with every account.'),
    ask('Why is `scrypt` better for passwords than `sha256`?', ['It’s slow on purpose, so guessing takes ages', 'It’s newer', 'Its result is longer', 'It can be undone'], 'One login may take a tenth of a second. For a thief with a billion guesses, that’s years.'),
    ask('Someone is logged in, but may not do this. Which status?', ['403', '401', '404', '400'], '401 is for “who are you?”. 403 is for “I know you, and no”.'),
    ask('What’s wrong with this route?', ['Any logged-in user can read any booking', 'It should be a `POST`', '`req.params.id` is always `undefined`', 'It needs a transaction'], 'It checks that you’re logged in, but not that the booking is yours.', 'app.get(\'/bookings/:id\', needLogin, async (req, res) => {\n  res.json(await findBooking(req.params.id))\n})'),
    ask('How should you make a session token?', ['`randomBytes(32).toString(\'base64url\')`', '`String(Math.random())`', '`String(Date.now())`', 'The account’s id'], '`Math.random` and the time can be guessed. A token must not be.'),
    ask('Why the same error for a wrong password and an unknown email?', ['Otherwise anyone can find out who has an account', 'It saves a line of code', 'The browser wants it', 'It’s easier to translate'], 'A list of real accounts is the first thing an attacker looks for.'),
    ask('What must every middleware do when all is well?', ['Call `next()`', 'Return `true`', 'Call `res.json()`', 'Nothing'], 'If it neither answers nor calls `next()`, the request hangs.'),
    ask('The “delete” button is only shown to staff. Is that enough?', ['No, anyone can send the request without the button', 'Yes, customers can’t see it', 'Yes, if the button is hidden well', 'Only on phones'], 'The browser belongs to the user. What’s allowed is decided on the server.'),
    ask('A sign-up sends `{ email, password, role: \'staff\' }`. What should happen?', ['The role is ignored', 'They become staff', 'The server crashes', 'It’s saved for later'], 'Take only the fields you expect. Otherwise, a request can fill in columns you never meant to offer.'),
    ask('What’s the point of `timingSafeEqual`?', ['Its speed doesn’t tell how much was right', 'It’s faster than `===`', 'It ignores capitals', 'It works with texts'], '`===` stops at the first difference. By measuring that, one could guess a secret piece by piece.'),
  ],
  tasks: [
    {
      name: 'Gift cards', file: 'cards.js',
      task: 'Write `create()`, which returns `{ code, hash }`: a random `code` of at least 16 characters, and its `sha256` hash in hex. Then write `isValid(code, hash)`, which returns whether they belong together.',
      starter: 'const { createHash, randomBytes } = require(\'node:crypto\')\n\nfunction create() {\n\n}\n\nfunction isValid(code, hash) {\n\n}\n\nmodule.exports = { create, isValid }\n',
      solution: 'const { createHash, randomBytes } = require(\'node:crypto\')\n\nconst hashOf = code => createHash(\'sha256\').update(code).digest(\'hex\')\n\nfunction create() {\n  const code = randomBytes(12).toString(\'base64url\')\n  return { code, hash: hashOf(code) }\n}\n\nfunction isValid(code, hash) {\n  return hashOf(code) === hash\n}\n\nmodule.exports = { create, isValid }\n',
      tests: [
        check('Codes are long and different', ({ exports, assert }) => { const [a, b] = [exports.create(), exports.create()]; assert.ok(a?.code?.length >= 16, 'A code needs at least 16 characters'); assert.ok(a.code !== b.code, 'Two cards got the same code') }),
        check('The hash is sha256, in hex', ({ exports, assert }) => { const { code, hash } = exports.create(); assert.ok(/^[0-9a-f]{64}$/.test(hash), `A sha256 hash in hex has 64 characters, but this is ${hash}`); assert.ok(!hash.includes(code), 'The code is readable in the hash') }),
        check('A card fits its own hash only', ({ exports, assert }) => { const [a, b] = [exports.create(), exports.create()]; assert.equal([exports.isValid(a.code, a.hash), exports.isValid(b.code, a.hash)], [true, false], 'isValid for the right card and another one') }),
        check('Known values work', ({ exports, assert }) => assert.equal(exports.isValid('hello', '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'), true, 'isValid for “hello” and its hash')),
      ],
    },
    {
      name: 'Who are you?',
      task: 'Write a middleware that reads `Authorization: Bearer <token>`, and looks the token up in `tokens`. If it’s there, put the name in `req.user` and go on. If not, answer 401 with an `error`. `GET /me` then answers `{ name }`. `GET /hello` stays open for everybody.',
      starter: 'const express = require(\'express\')\nconst app = express()\n\nconst tokens = { \'red-fox\': \'Ada\', \'blue-owl\': \'Bo\' }\n\napp.get(\'/hello\', (req, res) => res.json({ hello: true }))\n\nmodule.exports = app\n',
      solution: 'const express = require(\'express\')\nconst app = express()\n\nconst tokens = { \'red-fox\': \'Ada\', \'blue-owl\': \'Bo\' }\n\nfunction needLogin(req, res, next) {\n  const [kind, token] = (req.get(\'Authorization\') ?? \'\').split(\' \')\n  const name = kind === \'Bearer\' && Object.hasOwn(tokens, token) ? tokens[token] : null\n  if (!name) return res.status(401).json({ error: \'Please log in\' })\n  req.user = name\n  next()\n}\n\napp.get(\'/hello\', (req, res) => res.json({ hello: true }))\napp.get(\'/me\', needLogin, (req, res) => res.json({ name: req.user }))\n\nmodule.exports = app\n',
      tests: [gives('The red fox is Ada', 'GET /me', { name: 'Ada' }, { headers: { Authorization: 'Bearer red-fox' } }), status('An unknown token is a 401', 'GET /me', 401, { headers: { Authorization: 'Bearer grey-cat' } }), status('No token is a 401', 'GET /me', 401), gives('Everybody gets a hello', 'GET /hello', { hello: true })],
    },
    {
      name: 'My lockers only',
      task: 'Finish the routes. `GET /lockers` lists the lockers of `req.user`. `GET /lockers/:id` gives one of them, and answers 404 for somebody else’s. `PATCH /lockers/:id` with `{ note }` changes the note, under the same rule. The login is already done.',
      starter: 'const express = require(\'express\')\nconst login = require(\'./login\')\n\nconst app = express()\napp.use(express.json())\napp.use(login)\n\nconst lockers = [\n  { id: 1, owner: 1, note: \'boots\' },\n  { id: 2, owner: 2, note: \'cake\' },\n]\n\nmodule.exports = app\n',
      solution: 'const express = require(\'express\')\nconst login = require(\'./login\')\n\nconst app = express()\napp.use(express.json())\napp.use(login)\n\nconst lockers = [\n  { id: 1, owner: 1, note: \'boots\' },\n  { id: 2, owner: 2, note: \'cake\' },\n]\n\napp.get(\'/lockers\', (req, res) => {\n  res.json(lockers.filter(l => l.owner === req.user?.id))\n})\n\napp.use(\'/lockers/:id\', (req, res, next) => {\n  req.locker = lockers.find(l => l.id === Number(req.params.id) && l.owner === req.user?.id)\n  if (!req.locker) return res.status(404).json({ error: \'No such locker\' })\n  next()\n})\n\napp.get(\'/lockers/:id\', (req, res) => res.json(req.locker))\n\napp.patch(\'/lockers/:id\', (req, res) => {\n  req.locker.note = req.body.note\n  res.json(req.locker)\n})\n\nmodule.exports = app\n',
      given: [LOGIN],
      tests: [gives('Ada sees her locker', 'GET /lockers', [{ id: 1, owner: 1, note: 'boots' }], as('ada')), gives('And can open it', 'GET /lockers/1', { id: 1, owner: 1, note: 'boots' }, as('ada')), status('Bo’s locker is a 404 for her', 'GET /lockers/2', 404, as('ada')), asks('She can’t change his note', ['PATCH /lockers/2', as('ada', { send: { note: 'gone' }, status: 404 })], ['GET /lockers/2', as('bo', { has: { note: 'cake' } })]), asks('Her own she can', ['PATCH /lockers/1', as('ada', { send: { note: 'skates' }, has: { note: 'skates' } })])],
    },
    {
      name: 'The control room',
      task: 'Write a middleware `atLeast(level)`. Without a login, answer 401. If `req.user.level` is lower than `level`, answer 403. `GET /signals` needs level 1, and `POST /signals` level 3, which answers 201 with `{ changed: true }`.',
      starter: 'const express = require(\'express\')\nconst app = express()\n\n// Only for this task: a header says who\'s asking.\nconst people = { ada: { level: 1 }, bo: { level: 3 } }\napp.use((req, res, next) => {\n  req.user = people[req.get(\'X-User\')]\n  next()\n})\n\napp.get(\'/signals\', (req, res) => res.json({ signals: \'green\' }))\n\nmodule.exports = app\n',
      solution: 'const express = require(\'express\')\nconst app = express()\n\n// Only for this task: a header says who\'s asking.\nconst people = { ada: { level: 1 }, bo: { level: 3 } }\napp.use((req, res, next) => {\n  req.user = people[req.get(\'X-User\')]\n  next()\n})\n\nconst atLeast = level => (req, res, next) => {\n  if (!req.user) return res.status(401).json({ error: \'Please log in\' })\n  if (req.user.level < level) return res.status(403).json({ error: \'You may not do this\' })\n  next()\n}\n\napp.get(\'/signals\', atLeast(1), (req, res) => res.json({ signals: \'green\' }))\napp.post(\'/signals\', atLeast(3), (req, res) => res.status(201).json({ changed: true }))\n\nmodule.exports = app\n',
      tests: [asks('Ada may look', ['GET /signals', as('ada', { body: { signals: 'green' } })]), asks('Bo may change them', ['POST /signals', as('bo', { status: 201, body: { changed: true } })]), asks('Ada may not', ['POST /signals', as('ada', { status: 403 })]), asks('Strangers may do nothing', ['GET /signals', { status: 401 }], ['POST /signals', { status: 401 }])],
    },
  ],
}

export default { lessons, build, test }
