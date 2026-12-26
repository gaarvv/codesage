// Module 4: checking what comes in, and answering well when something's wrong.
import { ask, asks, careful, tidy, works } from '../../checks.js'
import { travel, watch } from '../../film.js'
import { calls, check } from './parts.js'
import m3 from './m3.js'

const open = `const express = require('express')
const app = express()
app.use(express.json())
`
const safe = (r, secret) => (JSON.stringify(r.body ?? '').includes(secret) ? 'The details of the error went out to the client. Log them, and send a general message.' : null)

const lessons = {
  'node-all-errors': {
    mode: 'write',
    story: 'Somebody fills in the form, gets “400”, fixes one thing, gets “400” again. After the fourth try they buy a bus ticket.',
    learn: [
      'Don’t stop at the first problem. Collect them all in an object, from field to message, and send them together.',
      '`Object.keys(fields).length > 0` tells you whether anything went wrong.',
      'Check the type first. `typeof text === \'string\'` and `Number.isInteger(n)` are false for anything missing, so nothing can crash.',
      '`text.trim()` takes the spaces off both ends. A name of three spaces isn’t a name.',
    ],
    example: `function problemsOf(review) {
  const fields = {}
  if (typeof review.text !== 'string' || !review.text.trim()) {
    fields.text = 'please write something'
  }
  if (!Number.isInteger(review.stars) || review.stars < 1 || review.stars > 5) {
    fields.stars = 'choose 1 to 5 stars'
  }
  return fields
}

console.log(problemsOf({ text: 'Lovely!', stars: 5 }))
console.log(problemsOf({ text: '  ', stars: 9 }))`,
    visual: watch(
      [13, 'A review with two mistakes.', { text: '“  ”', stars: '9' }],
      [2, 'No problems yet.', { fields: '{ }' }],
      [[3, 4], 'Without its spaces, the text is empty. Write that down, and go on.', { fields: '{ text }' }],
      [[6, 7], '9 stars is a whole number, but too many. Write that down too.', { fields: '{ text, stars }' }],
      [9, 'Both problems come back at once.', { answer: '{ text: …, stars: … }' }],
      [12, 'For a good review, the object stays empty.', { text: '“Lovely!”', stars: '5', fields: '{ }', answer: '{ }' }],
    ),
    task: 'Check the orders. `email` must be a text with an `@`, or else `we need your email`. `seats` must be a whole number from 1, or else `choose at least 1 seat`. Answer 400 with `{ error: \'Please check your order\', fields: { … } }`, and list every problem.',
    starter: `${open}
app.post('/orders', (req, res) => {
  const { email, seats } = req.body
  res.status(201).json({ id: 1, email, seats })
})

module.exports = app
`,
    solution: `${open}
function problemsOf({ email, seats }) {
  const fields = {}
  if (typeof email !== 'string' || !email.includes('@')) {
    fields.email = 'we need your email'
  }
  if (!Number.isInteger(seats) || seats < 1) {
    fields.seats = 'choose at least 1 seat'
  }
  return fields
}

app.post('/orders', (req, res) => {
  const { email, seats } = req.body
  const fields = problemsOf({ email, seats })
  if (Object.keys(fields).length > 0) {
    return res.status(400).json({ error: 'Please check your order', fields })
  }
  res.status(201).json({ id: 1, email, seats })
})

module.exports = app
`,
    tests: [
      asks('A good order still works', ['POST /orders', { send: { email: 'ada@example.com', seats: 2 }, status: 201, body: { id: 1, email: 'ada@example.com', seats: 2 } }]),
      asks('One problem is listed', ['POST /orders', { send: { email: 'ada@example.com', seats: 0 }, status: 400, body: { error: 'Please check your order', fields: { seats: 'choose at least 1 seat' } } }]),
      asks('Two problems come back together', ['POST /orders', { send: {}, status: 400, body: { error: 'Please check your order', fields: { email: 'we need your email', seats: 'choose at least 1 seat' } } }]),
      asks('Strange types don’t crash it', ['POST /orders', { send: { email: 42, seats: '2' }, status: 400, body: { error: 'Please check your order', fields: { email: 'we need your email', seats: 'choose at least 1 seat' } } }]),
    ],
    hints: ['Write a function that starts with `const fields = {}`, adds to it, and returns it.', 'For the email: `if (typeof email !== \'string\' || !email.includes(\'@\')) fields.email = \'we need your email\'`.', 'In the route: `if (Object.keys(fields).length > 0) return res.status(400).json({ error: \'Please check your order\', fields })`.'],
    takeaway: 'A good error tells people what to change, for everything at once. It costs you ten lines, once.',
  },

  'node-error-class': {
    mode: 'write',
    story: 'Every route has the same five lines for “not found”, “sold out” and “closed”, and no two of them look the same.',
    learn: [
      'Make your own error: `class Closed extends Error`. Set `this.status` in its constructor, after `super(message)`.',
      'Now `throw` it anywhere, even deep inside a helper. The route stops, and Express catches it. That also works in `async` routes.',
      'An **error handler** is an `app.use` with four parameters: `(err, req, res, next)`. It goes after all routes.',
      'There you turn any error into an answer, in one place: `res.status(err.status ?? 500)`.',
    ],
    example: `const express = require('express')
const app = express()

class Closed extends Error {
  constructor(shop) {
    super(\`\${shop} is closed today\`)
    this.status = 409
  }
}

app.get('/shops/:name', (req, res) => {
  if (req.params.name === 'bakery') throw new Closed('The bakery')
  res.json({ open: true })
})

app.use((err, req, res, next) => {
  res.status(err.status ?? 500).json({ error: err.message })
})

module.exports = app`,
    visual: travel(['browser', 'your route', 'Closed', 'error handler'],
      [11, 0, 'GET /shops/bakery', 'Somebody wants bread.'],
      [12, 1, 'throw', 'Not today. The route throws, and nothing after this line runs.', { tone: 'bad' }],
      [[4, 9], 2, 'The bakery is closed today', 'The error knows its own message, and its own status.'],
      [16, 3, 'err', 'Express skips everything up to the next function with four parameters.'],
      [17, 0, '409 { error: … }', 'One place decides what all errors look like.', { tone: 'good' }],
    ),
    task: 'Write `class SoldOut extends Error` with the message `Only 3 seats left` and the status 409. Throw it in `take` when there are too few seats. Then write the error handler, which answers with the status and `{ error }`.',
    starter: `${open}
let left = 3

function take(seats) {
  left = left - seats
  return left
}

app.post('/seats', (req, res) => {
  res.json({ left: take(req.body.seats) })
})

module.exports = app
`,
    solution: `${open}
let left = 3

class SoldOut extends Error {
  constructor(left) {
    super(\`Only \${left} seats left\`)
    this.status = 409
  }
}

function take(seats) {
  if (seats > left) throw new SoldOut(left)
  left = left - seats
  return left
}

app.post('/seats', (req, res) => {
  res.json({ left: take(req.body.seats) })
})

app.use((err, req, res, next) => {
  res.status(err.status ?? 500).json({ error: err.message })
})

module.exports = app
`,
    tests: [
      asks('Taking 2 of 3 seats leaves 1', ['POST /seats', { send: { seats: 2 }, body: { left: 1 } }]),
      asks('Taking 5 is a 409', ['POST /seats', { send: { seats: 5 }, status: 409, body: { error: 'Only 3 seats left' } }]),
      asks('The message has the right number', ['POST /seats', { send: { seats: 1 } }], ['POST /seats', { send: { seats: 3 }, status: 409, body: { error: 'Only 2 seats left' } }]),
      asks('A refused request takes nothing', ['POST /seats', { send: { seats: 5 }, status: 409 }], ['POST /seats', { send: { seats: 3 }, body: { left: 0 } }]),
    ],
    rules: [{ test: /class\s+SoldOut\s+extends\s+Error/, message: 'It works. Now give the error its own class: `class SoldOut extends Error`.' }],
    hints: ['The class needs a constructor: call `super(…)` with the message, then set `this.status = 409`.', 'In `take`, look first: `if (seats > left) throw new SoldOut(left)`. Only then change `left`.', 'After the routes: `app.use((err, req, res, next) => { res.status(err.status ?? 500).json({ error: err.message }) })`. All four parameters must be there.'],
    takeaway: 'Check first, change after. If you throw before anything has changed, there’s nothing to clean up.',
  },

  'node-badjson': {
    mode: 'write',
    story: 'A phone loses its signal halfway through a message. Your server gets half a sentence of JSON, and answers with a page of HTML.',
    learn: [
      'When a body can’t be read, `express.json()` passes on an error, and your route never runs. The error has a `status` and a `type`.',
      'Broken JSON has the type `entity.parse.failed` and status 400. A body over the limit has `entity.too.large` and 413.',
      'The limit is 100 kB. Set your own with `express.json({ limit: \'10kb\' })`.',
      'If nothing was sent, or something that isn’t JSON, then `req.body` is `undefined`. Protect yourself: `req.body ?? {}`.',
    ],
    example: `const express = require('express')
const app = express()
app.use(express.json({ limit: '1kb' }))

app.post('/letters', (req, res) => {
  const { to = 'everyone' } = req.body ?? {}
  res.json({ sent: to })
})

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Please write less' })
  }
  next(err)
})

module.exports = app`,
    visual: travel(['browser', 'express.json', 'your route', 'error handler'],
      [[1, 3], 0, 'a very long letter', 'Somebody sends 5 kB of text.'],
      [3, 1, '5 kB > 1 kB', 'That’s more than the limit, so it isn’t read at all.', { tone: 'bad' }],
      [5, 1, 'your route is skipped', 'The route never runs. The error goes straight on.'],
      [[10, 11], 3, 'entity.too.large', 'The handler recognises the `type`.'],
      [12, 0, '413 { error: … }', 'A clear answer, in JSON.', { tone: 'good' }],
      [14, 3, 'next(err)', 'Any other error isn’t yours to judge here, so pass it on.'],
    ),
    task: 'Accept at most 1 kB. For broken JSON, answer 400 with `{ error: \'Please send valid JSON\' }`. For too much, answer 413 with `{ error: \'Please send less\' }`. And when nothing is sent at all, answer 400 with `{ error: \'name is required\' }` instead of crashing.',
    starter: `const express = require('express')
const app = express()
app.use(express.json())

app.post('/guests', (req, res) => {
  const { name } = req.body
  if (!name) return res.status(400).json({ error: 'name is required' })
  res.status(201).json({ name })
})

module.exports = app
`,
    solution: `const express = require('express')
const app = express()
app.use(express.json({ limit: '1kb' }))

app.post('/guests', (req, res) => {
  const { name } = req.body ?? {}
  if (!name) return res.status(400).json({ error: 'name is required' })
  res.status(201).json({ name })
})

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Please send valid JSON' })
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Please send less' })
  }
  next(err)
})

module.exports = app
`,
    tests: [
      asks('A guest with a name is welcome', ['POST /guests', { send: { name: 'Ada' }, status: 201, body: { name: 'Ada' } }]),
      asks('Half a message gets a clear answer', ['POST /guests', { send: '{ "name": "Ad', status: 400, body: { error: 'Please send valid JSON' } }]),
      asks('A novel is too much', ['POST /guests', { send: { name: 'x'.repeat(2000) }, status: 413, body: { error: 'Please send less' } }]),
      asks('Sending nothing doesn’t crash it', ['POST /guests', { status: 400, body: { error: 'name is required' } }]),
    ],
    hints: ['Set the limit where the body is read: `express.json({ limit: \'1kb\' })`.', 'After the routes, write a handler with four parameters, and look at `err.type`: `entity.parse.failed` or `entity.too.large`.', 'For the empty request: `const { name } = req.body ?? {}`.'],
    takeaway: 'What reaches your server is whatever anyone cares to send. Decide what each kind of nonsense gets as an answer, before it arrives.',
  },
}

const before = m3.build.solution
const errors = `/** An error that knows its status, and is safe to show to anyone. */
class AppError extends Error {
  constructor(status, message, fields = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

class NotFound extends AppError {
  constructor(message) {
    super(404, message)
  }
}

class Invalid extends AppError {
  constructor(message, fields) {
    super(400, message, fields)
  }
}

/** The only place that decides what an error looks like. */
function handleErrors(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, fields: err.fields })
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Please send valid JSON.', fields: {} })
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'That is too much at once.', fields: {} })
  }
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on our side.', fields: {} })
}

module.exports = { AppError, NotFound, Invalid, handleErrors }
`
const validate = `const { Invalid } = require('./errors')

const isText = value => typeof value === 'string' && value.trim() !== '' && value.length <= 60
const isWhole = (value, from, to) => Number.isInteger(value) && value >= from && value <= to

function stopIfAny(fields) {
  if (Object.keys(fields).length > 0) throw new Invalid('Please check what you sent.', fields)
}

function checkTrip(sent) {
  const { from, to, zones, seats } = sent ?? {}
  const fields = {}
  if (!isText(from)) fields.from = 'must be the name of a town'
  if (!isText(to)) fields.to = 'must be the name of a town'
  if (!isWhole(zones, 1, 9)) fields.zones = 'must be a whole number from 1 to 9'
  if (!isWhole(seats, 1, 500)) fields.seats = 'must be a whole number from 1 to 500'
  stopIfAny(fields)
  if (from.trim().toLowerCase() === to.trim().toLowerCase()) {
    throw new Invalid('A trip has to go somewhere else.')
  }
  return { from: from.trim(), to: to.trim(), zones, seats }
}

function checkTravellers(sent) {
  const list = sent?.travellers
  if (!Array.isArray(list) || list.length < 1 || list.length > 10) {
    throw new Invalid('Please check what you sent.', { travellers: 'must be a list of 1 to 10 people' })
  }
  const good = list.every(person => isText(person?.name) && isWhole(person.age, 0, 120))
  if (!good) stopIfAny({ travellers: 'each one needs a name, and an age from 0 to 120' })
  return list.map(({ name, age }) => ({ name: name.trim(), age }))
}

module.exports = { checkTrip, checkTravellers }
`
const store = before['store.js']
  .replace('// Keeps', 'const { NotFound } = require(\'./errors\')\n\n// Keeps')
  .replace(/function find\(id\) \{[\s\S]*?\n\}\n/, `function find(id) {
  const trip = trips.find(trip => trip.id === id)
  if (!trip) throw new NotFound(\`No trip with number \${id}\`)
  return trip
}
`)
  .replace(/function cancel\(id\) \{[\s\S]*?\n\}\n/, `function change(id, { from, to, zones, seats }) {
  return Object.assign(find(id), { from, to, zones, seats })
}

function cancel(id) {
  const trip = find(id)
  trips = trips.filter(other => other !== trip)
}
`)
  .replace('add, cancel }', 'add, change, cancel }')
const routes = `const express = require('express')
const { quote } = require('../fares')
const store = require('../store')
const { checkTrip, checkTravellers } = require('../validate')

const router = express.Router()

router.get('/', (req, res) => {
  res.json(store.list(req.query))
})

router.get('/:id', (req, res) => {
  res.json(store.find(Number(req.params.id)))
})

router.post('/', (req, res) => {
  const trip = store.add(checkTrip(req.body))
  res.status(201).location(\`/trips/\${trip.id}\`).json(trip)
})

router.patch('/:id', (req, res) => {
  const trip = store.find(Number(req.params.id))
  res.json(store.change(trip.id, checkTrip({ ...trip, ...req.body })))
})

router.delete('/:id', (req, res) => {
  store.cancel(Number(req.params.id))
  res.status(204).end()
})

router.get('/:id/quote', (req, res) => {
  const trip = store.find(Number(req.params.id))
  const ages = (req.query.ages ?? '').split(',').filter(Boolean).map(Number)
  res.json(quote(trip.zones, ages))
})

router.post('/:id/quote', (req, res) => {
  const trip = store.find(Number(req.params.id))
  const travellers = checkTravellers(req.body)
  res.json(quote(trip.zones, travellers.map(person => person.age)))
})

module.exports = router
`
const app = `const express = require('express')
const { NotFound, handleErrors } = require('./errors')
const trips = require('./routes/trips')

const app = express()
app.use(express.json())

app.use('/trips', trips)

app.use(() => {
  throw new NotFound('Nothing here')
})
app.use(handleErrors)

module.exports = app
`

const TRIP = { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }
const shaped = r => (typeof r.body?.error === 'string' && r.body.fields !== null && typeof r.body.fields === 'object' ? null : 'Every error should look like { "error": "…", "fields": { … } }')
const trip = (change, field) => ['POST /trips', { send: { ...TRIP, ...change }, status: 400, that: r => shaped(r) ?? (field && typeof r.body.fields[field] !== 'string' ? `"fields" should say what’s wrong with ${field}` : null) }]
const people = (...ages) => ({ travellers: ages.map((age, i) => ({ name: `Traveller ${i + 1}`, age })) })
/** Breaks the store in a way that nobody expected. */
const broken = check('A surprise doesn’t give anything away', async t => {
  t.load('store.js').list = () => { throw new Error('password=hunter2 rejected') }
  const r = await t.http('GET', '/trips')
  t.assert.equal(r.status, 500, 'the status when something unexpected breaks')
  const complaint = safe(r, 'hunter2') ?? shaped(r)
  if (complaint) throw new Error(complaint)
  t.assert.ok(t.logs.some(l => l.text.includes('hunter2')), 'You can’t find out what happened. Print the error with console.error(err) before you answer.')
})

const build = {
  intro: 'Your API believes anything: trips from nowhere to nowhere, with minus twenty seats. Today it learns to say no, and to say why.',
  steps: [
    'Every error of this API looks like `{ "error": "…", "fields": { … } }`. In `errors.js`, write the classes `NotFound` (404) and `Invalid` (400), and `handleErrors(err, req, res, next)`, which turns them into answers. `app.js` uses it last.',
    'In `validate.js`, write `checkTrip(body)`. `from` and `to` are texts that aren’t blank, `zones` goes from 1 to 9, and `seats` from 1 to 500. Throw `Invalid` with a message in `fields` for every bad one, or return a clean trip. From Calder to `calder` is `Invalid` too.',
    'Let `store.find` throw `NotFound` with `No trip with number 99`. Now the routes don’t need to check that any more. Let `fares.js` throw `Invalid` as well.',
    '`PATCH /trips/2` changes some fields of a trip, and answers with the whole trip. The result must be as good as a new trip: check `{ ...trip, ...req.body }`.',
    '`POST /trips/1/quote` takes `{ "travellers": [{ "name": "Ada", "age": 40 }] }`: 1 to 10 people, each with a name and an age from 0 to 120. The answer is a quote, as before.',
    'Broken JSON is a 400, and an unknown address a 404, in the same shape. Any other error is a 500 that says nothing about the details. Print those with `console.error(err)`.',
  ],
  adds: {
    'errors.js': 'class NotFound extends Error {\n\n}\n\nclass Invalid extends Error {\n\n}\n\nfunction handleErrors(err, req, res, next) {\n\n}\n\nmodule.exports = { NotFound, Invalid, handleErrors }\n',
    'validate.js': 'const { Invalid } = require(\'./errors\')\n\nfunction checkTrip(sent) {\n\n}\n\nfunction checkTravellers(sent) {\n\n}\n\nmodule.exports = { checkTrip, checkTravellers }\n',
  },
  open: t => t.load('app.js'),
  solution: { ...before, 'app.js': app, 'errors.js': errors, 'validate.js': validate, 'store.js': store, 'routes/trips.js': routes, 'fares.js': `const { Invalid } = require('./errors')\n\n${before['fares.js'].replaceAll('new Error(', 'new Invalid(')}` },
  checks: [
    ...works(
      asks('A good trip is still accepted', ['POST /trips', { send: TRIP, status: 201, body: { id: 4, ...TRIP } }]),
      asks('A trip without a start is refused', trip({ from: '' }, 'from')),
      asks('Two mistakes come back together', trip({ to: ' ', seats: 0 }, 'to'), trip({ to: ' ', seats: 0 }, 'seats')),
      asks('An unknown trip explains itself', ['GET /trips/99', { status: 404, body: { error: 'No trip with number 99', fields: {} } }]),
      asks('A trip can be changed', ['PATCH /trips/2', { send: { seats: 80 }, body: { id: 2, from: 'Westry', to: 'Calder', zones: 4, seats: 80 } }], ['GET /trips/2', { has: { seats: 80 } }]),
      asks('A quote for named travellers', ['POST /trips/1/quote', { send: people(40, 10), body: { zones: 2, people: 2, kinds: { adult: 1, child: 1 }, total: 15 } }]),
      asks('Broken JSON gets a clear answer', ['POST /trips', { send: '{ "from": ', status: 400, that: shaped }]),
    ),
    ...careful(
      asks('Zones and seats have limits', trip({ zones: 0 }, 'zones'), trip({ zones: 10 }, 'zones'), trip({ zones: '3' }, 'zones'), trip({ seats: 501 }, 'seats'), trip({ seats: 2.5 }, 'seats')),
      asks('Towns must be texts', trip({ from: 7 }, 'from'), trip({ to: { name: 'Calder' } }, 'to'), ['POST /trips', { status: 400, that: shaped }]),
      asks('A trip to where you already are is refused', ['POST /trips', { send: { ...TRIP, to: 'CALDER ' }, status: 400, that: shaped }], ['PATCH /trips/2', { send: { to: 'westry' }, status: 400, that: shaped }]),
      asks('A refused change changes nothing', ['PATCH /trips/2', { send: { seats: -1, zones: 1 }, status: 400 }], ['GET /trips/2', { body: { id: 2, from: 'Westry', to: 'Calder', zones: 4, seats: 60 } }]),
      asks('Nobody can change an id', ['PATCH /trips/2', { send: { id: 7 }, has: { id: 2 } }], ['GET /trips/7', { status: 404 }]),
      asks('Travellers are checked', ...[people(), people(...Array(11).fill(30)), people(-1), people(121), { travellers: 'Ada' }, { travellers: [{ name: ' ', age: 30 }] }, { travellers: [null] }, {}].map(send => ['POST /trips/1/quote', { send, status: 400, that: shaped }])),
      asks('The old quote still works', ['GET /trips/1/quote?ages=40,10', { has: { total: 15 } }], ['GET /trips/1/quote?ages=', { status: 400, that: shaped }], ['GET /trips/99/quote?ages=30', { status: 404 }]),
      asks('Other addresses get the same shape', ['GET /umbrellas', { status: 404, that: shaped }]),
      broken,
    ),
    ...tidy(
      ['All errors are answered in one place', (code, files) => !Object.entries(files).some(([name, text]) => name !== 'errors.js' && /status\([45]\d\d\)/.test(text)), 'Throw `NotFound` and `Invalid` from the routes and helpers, and let `handleErrors` do all the answering.'],
      ['The routes don’t check fields themselves', (code, files) => !/isInteger|typeof/.test(files['routes/trips.js'] ?? '') && /checkTrip\(/.test(files['routes/trips.js'] ?? ''), 'Move the rules to `validate.js`. In the route, one call is enough: `store.add(checkTrip(req.body))`.'],
      ['No route needs try and catch', (code, files) => !/\bcatch\b/.test(files['routes/trips.js'] ?? ''), 'Let errors fly. Express hands them to `handleErrors`.'],
    ),
  ],
  hints: ['Start with `errors.js`. A small parent class helps: `class AppError extends Error` with `status` and `fields`. Then `handleErrors` begins with `if (err instanceof AppError)`.', '`checkTrip` looks like the lesson “Say it once”: collect `fields`, then `if (Object.keys(fields).length > 0) throw new Invalid(\'Please check what you sent.\', fields)`.', 'In the routes, everything becomes one line, such as `res.json(store.find(Number(req.params.id)))`. For the unknown address: `app.use(() => { throw new NotFound(\'Nothing here\') })`, just before `app.use(handleErrors)`.'],
  takeaway: 'Anyone can now build on your API without asking you what went wrong. That’s worth more than another feature.',
}

const test = {
  questions: [
    ask('How does Express know that this is an error handler?', ['It has four parameters', 'It’s called `err`', 'It’s the last one', 'It returns JSON'], 'Express counts them. Leave out `next`, and it becomes an ordinary handler that never sees an error.', 'app.use((err, req, res, next) => { … })'),
    ask('Which status means “you sent something wrong”?', ['400', '500', '404', '201'], 'Numbers from 400 are the sender’s mistake, from 500 the server’s. 400 is Bad Request.'),
    ask('Two people want the last seat, and the second one is too late. Which status fits?', ['409', '400', '500', '204'], 'The request itself was fine. It only doesn’t fit how things are now, and that’s 409 Conflict.'),
    ask('A route throws an error, and there’s no error handler. What does the client get?', ['A page with status 500', 'Nothing, the request hangs', 'An empty 200', 'The server stops'], 'Express answers with its own HTML page. In development it even shows the stack trace.'),
    ask('In Express 5, an `async` route throws. What do you need to do?', ['Nothing, it reaches the error handler', 'Wrap every route in `try` and `catch`', 'Call `process.exit()`', 'Return `null`'], 'Express 5 awaits the route and passes the error on. In Express 4 you had to do that yourself.'),
    ask('What’s the trouble with this check?', ['`0` is refused too', 'It accepts texts', 'It crashes when `age` is missing', 'Nothing'], '`!0` is true. Ask what you really mean: `Number.isInteger(age)`.', 'if (!age) return res.status(400).json({ error: \'age is required\' })'),
    ask('A customer sees the text of a database error, with table names. What’s the problem?', ['It helps nobody, and tells attackers how your app is built', 'Nothing, it’s useful information', 'The message should be shorter', 'The status should be 200'], 'Log the details for yourself. Tell the customer only what they can act on.'),
    ask('Someone sends broken JSON. Where does the error come from?', ['From `express.json()`, before your route runs', 'From your route', 'From the browser', 'From `res.json()`'], 'The body is read first. Your route never sees this request.'),
    ask('Where should the error handler be?', ['After all routes', 'Before `express.json()`', 'Inside each route', 'In a file of its own that nobody requires'], 'Express goes on from where the error happened, so the handler must come later.'),
    ask('The browser already checks the form. Why check again on the server?', ['Anyone can send a request without your form', 'The browser is slower', 'JSON loses its types', 'There’s no need to'], 'A request can come from anywhere: another app, a script, an attacker. The server is the only place you control.'),
    ask('What is `this.status` here?', ['409', '`undefined`', '500', '`\'Sold out\'`'], '`super` sets the message, and then the constructor adds the status.', 'class SoldOut extends Error {\n  constructor() {\n    super(\'Sold out\')\n    this.status = 409\n  }\n}\nconst err = new SoldOut()'),
  ],
  tasks: [
    {
      name: 'Check a passenger', file: 'passenger.js',
      task: 'Write `problemsOf(passenger)`. A `name` that isn’t a text or is blank gives `name: \'is missing\'`. An `age` that isn’t a whole number from 0 to 120 gives `age: \'is not possible\'`. Without problems, return an empty object.',
      starter: 'function problemsOf(passenger) {\n\n}\n\nmodule.exports = { problemsOf }\n',
      solution: 'function problemsOf({ name, age }) {\n  const fields = {}\n  if (typeof name !== \'string\' || name.trim() === \'\') fields.name = \'is missing\'\n  if (!Number.isInteger(age) || age < 0 || age > 120) fields.age = \'is not possible\'\n  return fields\n}\n\nmodule.exports = { problemsOf }\n',
      tests: [calls('A baby and a grandmother are fine', 'problemsOf', [[{ name: 'Bo', age: 0 }], {}], [[{ name: 'Ada', age: 97 }], {}]), calls('A blank name', 'problemsOf', [[{ name: '  ', age: 30 }], { name: 'is missing' }]), calls('Impossible ages', 'problemsOf', [[{ name: 'Bo', age: -1 }], { age: 'is not possible' }], [[{ name: 'Bo', age: '30' }], { age: 'is not possible' }], [[{ name: 'Bo', age: 121 }], { age: 'is not possible' }]), calls('Everything wrong at once', 'problemsOf', [[{}], { name: 'is missing', age: 'is not possible' }])],
    },
    {
      name: 'The closed gate',
      task: 'Write `class GateClosed extends Error` with status 409 and the message `Gate 7 has closed`. Throw it when somebody arrives with fewer than 10 `minutes` left. Write the error handler, which answers with the status and `{ error }`.',
      starter: `${open}\napp.post('/gates/:gate', (req, res) => {\n  res.json({ welcome: true })\n})\n\nmodule.exports = app\n`,
      solution: `${open}\nclass GateClosed extends Error {\n  constructor(gate) {\n    super(\`Gate \${gate} has closed\`)\n    this.status = 409\n  }\n}\n\napp.post('/gates/:gate', (req, res) => {\n  if (req.body.minutes < 10) throw new GateClosed(req.params.gate)\n  res.json({ welcome: true })\n})\n\napp.use((err, req, res, next) => {\n  res.status(err.status ?? 500).json({ error: err.message })\n})\n\nmodule.exports = app\n`,
      tests: [asks('In time', ['POST /gates/7', { send: { minutes: 10 }, body: { welcome: true } }]), asks('Too late', ['POST /gates/7', { send: { minutes: 9 }, status: 409, body: { error: 'Gate 7 has closed' } }]), asks('The message knows the gate', ['POST /gates/12', { send: { minutes: 0 }, status: 409, body: { error: 'Gate 12 has closed' } }])],
    },
    {
      name: 'Safe answers',
      task: 'Write the error handler. An error with a `status` below 500 is answered with that status and its own message as `error`. Everything else gets status 500 and `{ error: \'Something went wrong\' }`, and is printed with `console.error`.',
      starter: `${open}\napp.get('/closed', () => {\n  throw Object.assign(new Error('We are closed'), { status: 403 })\n})\n\napp.get('/crash', async () => {\n  throw new Error('no route to 10.0.0.7')\n})\n\nmodule.exports = app\n`,
      solution: `${open}\napp.get('/closed', () => {\n  throw Object.assign(new Error('We are closed'), { status: 403 })\n})\n\napp.get('/crash', async () => {\n  throw new Error('no route to 10.0.0.7')\n})\n\napp.use((err, req, res, next) => {\n  if (err.status < 500) return res.status(err.status).json({ error: err.message })\n  console.error(err)\n  res.status(500).json({ error: 'Something went wrong' })\n})\n\nmodule.exports = app\n`,
      tests: [asks('An expected error is explained', ['GET /closed', { status: 403, body: { error: 'We are closed' } }]), asks('A surprise gives nothing away', ['GET /crash', { status: 500, body: { error: 'Something went wrong' } }]), check('But you can read about it', async t => { await t.http('GET', '/crash'); t.assert.ok(t.logs.some(l => l.level === 'error' && l.text.includes('10.0.0.7')), 'Print the error with console.error(err)') })],
    },
    {
      name: 'A table for eight',
      task: 'Handle `POST /tables` in the dining car, with `{ name, people }`. `name` must not be blank, and `people` is a whole number from 1 to 8. List every problem: 400 with `{ fields: { name: \'is missing\', people: \'must be 1 to 8\' } }`. Otherwise answer 201 with the name, without spaces around it, and `people`.',
      starter: `${open}\napp.post('/tables', (req, res) => {\n  res.status(201).json(req.body)\n})\n\nmodule.exports = app\n`,
      solution: `${open}\napp.post('/tables', (req, res) => {\n  const { name, people } = req.body ?? {}\n  const fields = {}\n  if (typeof name !== 'string' || !name.trim()) fields.name = 'is missing'\n  if (!Number.isInteger(people) || people < 1 || people > 8) fields.people = 'must be 1 to 8'\n  if (Object.keys(fields).length > 0) return res.status(400).json({ fields })\n  res.status(201).json({ name: name.trim(), people })\n})\n\nmodule.exports = app\n`,
      tests: [asks('A good table', ['POST /tables', { send: { name: ' Ada ', people: 8 }, status: 201, body: { name: 'Ada', people: 8 } }]), asks('Nine is too many', ['POST /tables', { send: { name: 'Ada', people: 9 }, status: 400, body: { fields: { people: 'must be 1 to 8' } } }]), asks('Both problems at once', ['POST /tables', { send: { name: ' ', people: '2' }, status: 400, body: { fields: { name: 'is missing', people: 'must be 1 to 8' } } }]), asks('An empty request', ['POST /tables', { status: 400, body: { fields: { name: 'is missing', people: 'must be 1 to 8' } } }])],
    },
  ],
}

export default { lessons, build, test }
