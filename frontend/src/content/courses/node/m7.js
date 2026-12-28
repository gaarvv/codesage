// Module 7: tests, stand-ins and layers.
import { ask, asks, careful, tidy, works } from '../../checks.js'
import { travel, watch } from '../../film.js'
import { check, file } from './parts.js'
import m6, { expect, person } from './m6.js'

/** The learner's own tests must pass on the right code … */
const passes = name => ({ name, suite: 'passes' })
/** … and one of them must fail when there's a mistake in it. */
const catches = (name, swap) => ({ name, suite: 'fails', swap })

const FARE = `function fare(zones, age) {
  if (!Number.isInteger(age) || age < 0) {
    throw new Error('An age must be a whole number, 0 or more.')
  }
  const full = zones * 4 + 2
  if (age < 6) return 0
  if (age < 16) return Math.floor(full / 2)
  return full
}

module.exports = { fare }
`
const wrongFare = (from, to) => ({ 'fare.js': FARE.replace(from, to) })

const TICKETS = `const express = require('express')

const app = express()
app.use(express.json())

const tickets = [{ id: 1, to: 'Calder' }]

app.get('/tickets/:id', (req, res) => {
  const ticket = tickets.find(t => t.id === Number(req.params.id))
  if (!ticket) return res.status(404).json({ error: 'No such ticket' })
  res.json(ticket)
})

app.post('/tickets', (req, res) => {
  const to = req.body?.to
  if (!to) return res.status(400).json({ error: 'to is required' })
  const ticket = { id: tickets.length + 1, to }
  tickets.push(ticket)
  res.status(201).json(ticket)
})

module.exports = app
`
const wrongApp = (from, to) => ({ 'app.js': TICKETS.replace(from, to) })

const REMIND = `/** Reminds everyone who travels tomorrow. Returns how many mails went out. */
async function remind(bookings, sendMail) {
  let sent = 0
  for (const booking of bookings) {
    if (booking.cancelled) continue
    await sendMail(booking.email, \`Tomorrow you travel to \${booking.to}.\`)
    sent++
  }
  return sent
}

module.exports = { remind }
`
const wrongRemind = (from, to) => ({ 'remind.js': REMIND.replace(from, to) })

const lessons = {
  'node-test-first': {
    mode: 'write', file: 'fare.test.js',
    story: 'Somebody “tidied up” the fares on Friday. All weekend, children paid nothing at all, and nobody noticed until Monday.',
    learn: [
      'A **test** is code that uses your code, and complains when the result is wrong. Node has everything for it built in.',
      '`test(\'what should be true\', () => { … })` describes one thing. Its file ends in `.test.js`.',
      '`assert.equal(actual, expected)` throws if the two differ. For objects and lists, use `assert.deepEqual`.',
      'On your own computer, `node --test` runs all test files. Here, the checks do that, and then plant mistakes in `fare.js`. Your tests should notice.',
    ],
    example: `const test = require('node:test')
const assert = require('node:assert/strict')

const shout = text => text.toUpperCase() + '!'

test('it puts a mark at the end', () => {
  assert.equal(shout('go'), 'GO!')
})

test('it copes with an empty text', () => {
  assert.equal(shout(''), '!')
})`,
    visual: travel(['node --test', 'your test', 'shout()'],
      [6, 0, 'it puts a mark at the end', 'Node runs your tests one after the other.'],
      [7, 2, "shout('go')", 'The test calls the real function.'],
      [7, 1, "'GO!' = 'GO!'", '`assert.equal` compares what came back with what you expect.', { tone: 'good' }],
      [6, 0, '✔ it puts a mark at the end', 'No complaint, so the test passes.', { tone: 'good' }],
      [7, 1, "'GO' ≠ 'GO!'", 'Now somebody drops the exclamation mark. `assert` throws.', { tone: 'bad' }],
      [6, 0, '✖ it puts a mark at the end', 'And you read which sentence isn’t true any more.', { tone: 'bad' }],
    ),
    task: 'Look at `fare(zones, age)` under Files, and write tests for it: one for an adult, one for a child from 6 to 15, and one for a small child under 6. For 3 zones, they pay 14, 7 and 0.',
    starter: `const test = require('node:test')
const assert = require('node:assert/strict')
const { fare } = require('./fare')

test('an adult pays the full fare', () => {

})
`,
    solution: `const test = require('node:test')
const assert = require('node:assert/strict')
const { fare } = require('./fare')

test('an adult pays the full fare', () => {
  assert.equal(fare(3, 40), 14)
})

test('a child pays half', () => {
  assert.equal(fare(3, 10), 7)
})

test('a small child travels for free', () => {
  assert.equal(fare(3, 3), 0)
})
`,
    given: [file('fare.js', FARE)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice when adults pay too much', wrongFare('zones * 4 + 2', 'zones * 5 + 2')),
      catches('They notice when children pay the full fare', wrongFare('return Math.floor(full / 2)', 'return full')),
      catches('They notice when small children pay', wrongFare('return 0', 'return 1')),
    ],
    hints: ['Inside the first test: `assert.equal(fare(3, 40), 14)`.', 'Copy the whole `test(…)` for the child, and give it another name and another age, such as 10.', 'The last one: `test(\'a small child travels for free\', () => { assert.equal(fare(3, 3), 0) })`.'],
    takeaway: 'A test is a promise in writing. It keeps checking on Fridays, when you’re already on the train home.',
  },

  'node-test-edges': {
    mode: 'write', file: 'fare.test.js',
    story: 'All tests were green, and still the ticket machine charged a boy full price on the day before his sixteenth birthday.',
    learn: [
      'Mistakes live at the **edges**: `<` instead of `<=`, one too many, one too few. So test both sides of every border.',
      'For “under 16”, that’s 15 and 16. For “under 6”, it’s 5 and 6. Age 10 tells you nothing about the borders.',
      'A list keeps it short: `for (const [age, price] of [[5, 0], [6, 7]]) { … }`, with one `test` for each line.',
      'Refusing is worth a test too: `assert.throws(() => fare(3, -1))` passes only if the function throws.',
    ],
    example: `const test = require('node:test')
const assert = require('node:assert/strict')

function size(cm) {
  if (cm <= 0) throw new Error('That is not a suitcase.')
  return cm > 55 ? 'large' : 'cabin'
}

for (const [cm, want] of [[1, 'cabin'], [55, 'cabin'], [56, 'large']]) {
  test(\`\${cm} cm is \${want}\`, () => {
    assert.equal(size(cm), want)
  })
}

test('nothing is no suitcase', () => {
  assert.throws(() => size(0))
})`,
    visual: watch(
      [6, 'The border is at 55. It still counts as cabin.', { border: '55 | 56' }],
      [9, 'The list has the values on both sides, and the smallest one.', { cm: '1', want: 'cabin' }],
      [[10, 11], 'The loop makes a test for each line. First 1.', { result: '✔' }],
      [[10, 11], 'Then 55, right on the border.', { cm: '55', want: 'cabin', result: '✔' }],
      [[10, 11], 'And 56, just past it. Had someone written `>=`, 55 would have failed.', { cm: '56', want: 'large', result: '✔' }],
      [[15, 16], 'For 0 the function should throw. Give `assert.throws` a function, not a result.', { cm: '0', want: 'an error', result: '✔' }],
    ),
    task: 'Test `fare(3, age)` right at its edges. Under 6 is free, 6 to 15 pays 7, and from 16 it’s 14. An age below 0, or one like 7.5, must throw.',
    starter: `const test = require('node:test')
const assert = require('node:assert/strict')
const { fare } = require('./fare')

for (const [age, price] of [[40, 14], [10, 7], [3, 0]]) {
  test(\`at \${age} you pay \${price}\`, () => {
    assert.equal(fare(3, age), price)
  })
}
`,
    solution: `const test = require('node:test')
const assert = require('node:assert/strict')
const { fare } = require('./fare')

for (const [age, price] of [[0, 0], [5, 0], [6, 7], [15, 7], [16, 14], [40, 14]]) {
  test(\`at \${age} you pay \${price}\`, () => {
    assert.equal(fare(3, age), price)
  })
}

for (const age of [-1, 7.5]) {
  test(\`an age of \${age} is refused\`, () => {
    assert.throws(() => fare(3, age))
  })
}
`,
    given: [file('fare.js', FARE)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice when you pay at 5', wrongFare('age < 6', 'age < 5')),
      catches('They notice when 6 is still free', wrongFare('age < 6', 'age <= 6')),
      catches('They notice when you pay full price at 15', wrongFare('age < 16', 'age < 15')),
      catches('They notice when 16 pays half', wrongFare('age < 16', 'age <= 16')),
      catches('They notice when an age of -1 is accepted', wrongFare(' || age < 0', '')),
      catches('They notice when half years are accepted', wrongFare('!Number.isInteger(age)', "typeof age !== 'number'")),
    ],
    hints: ['Add the ages next to each border to the list: 5 and 6, and 15 and 16.', 'For the errors: `test(\'an age of -1 is refused\', () => { assert.throws(() => fare(3, -1)) })`.', 'Don’t write `assert.throws(fare(3, -1))`. Then the error flies before `assert` can catch it. It needs the `() =>`.'],
    takeaway: 'Two tests at a border are worth more than twenty in the middle.',
  },

  'node-test-api': {
    mode: 'write', file: 'app.test.js',
    story: 'Every function works on its own. But the route sends 200 where the app expects 201, so the “thank you” screen never shows.',
    learn: [
      'Test the API as its users see it: start it, send a request, look at the status and the body.',
      '`app.listen(0)` takes any free port. `server.address().port` tells you which one.',
      '`before` runs once before all tests, and `after` once at the end. Start the server in the first, and close it in the second.',
      'Tests can be `async`. Then `await fetch(…)` works as usual, and `await response.json()` gives the body.',
    ],
    example: `const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')

const app = express()
app.get('/hello', (req, res) => res.json({ hello: 'world' }))

let server, url
before(() => new Promise(ready => { server = app.listen(0, ready) }))
before(() => { url = \`http://localhost:\${server.address().port}\` })
after(() => server.close())

test('it says hello', async () => {
  const response = await fetch(\`\${url}/hello\`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { hello: 'world' })
})`,
    visual: travel(['your test', 'the network', 'your app'],
      [9, 2, 'listen(0)', 'Before the first test, the app starts on any port that’s free.', { notes: { 2: 'port 40213' } }],
      [10, 0, 'http://localhost:40213', 'The test asks which port it got, and builds the address.'],
      [14, 1, 'GET /hello', 'A real request goes out, as from a browser.'],
      [6, 2, '{ hello: "world" }', 'The app answers. It has no idea that this is a test.'],
      [[15, 16], 0, '200 { hello: "world" }', 'Status and body are both right.', { tone: 'good' }],
      [11, 2, 'closed', 'After the last test, the server closes, or the test run would never end.'],
    ),
    task: 'The server already starts and stops. Test three things: `GET /tickets/1` answers 200 with the ticket to Calder, `GET /tickets/99` answers 404, and `POST /tickets` answers 201 with an id. Then a fourth: a `POST` without `to` answers 400.',
    starter: `const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const app = require('./app')

let server, url
before(() => new Promise(ready => { server = app.listen(0, ready) }))
before(() => { url = \`http://localhost:\${server.address().port}\` })
after(() => server.close())

const post = body => fetch(\`\${url}/tickets\`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

test('it finds a ticket', async () => {
  const response = await fetch(\`\${url}/tickets/1\`)

})
`,
    solution: `const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const app = require('./app')

let server, url
before(() => new Promise(ready => { server = app.listen(0, ready) }))
before(() => { url = \`http://localhost:\${server.address().port}\` })
after(() => server.close())

const post = body => fetch(\`\${url}/tickets\`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

test('it finds a ticket', async () => {
  const response = await fetch(\`\${url}/tickets/1\`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { id: 1, to: 'Calder' })
})

test('an unknown ticket is a 404', async () => {
  const response = await fetch(\`\${url}/tickets/99\`)
  assert.equal(response.status, 404)
})

test('a new ticket is a 201, with an id', async () => {
  const response = await post({ to: 'Westry' })
  assert.equal(response.status, 201)
  const ticket = await response.json()
  assert.equal(ticket.to, 'Westry')
  assert.ok(ticket.id > 1)
})

test('a ticket to nowhere is refused', async () => {
  const response = await post({})
  assert.equal(response.status, 400)
})
`,
    given: [file('app.js', TICKETS)],
    tests: [
      passes('Your tests pass on the right app'),
      catches('They notice when the wrong ticket comes back', wrongApp("id: 1, to: 'Calder'", "id: 1, to: 'Westry'")),
      catches('They notice when an unknown ticket is a 200', wrongApp("res.status(404).json({ error: 'No such ticket' })", 'res.json({})')),
      catches('They notice when a new ticket is a 200', wrongApp('res.status(201)', 'res.status(200)')),
      catches('They notice when the id is missing', wrongApp('res.status(201).json(ticket)', 'res.status(201).json({ to })')),
      catches('They notice when anything is accepted', wrongApp("if (!to) return res.status(400).json({ error: 'to is required' })", '')),
    ],
    hints: ['In the first test: `assert.equal(response.status, 200)` and `assert.deepEqual(await response.json(), { id: 1, to: \'Calder\' })`.', 'For the new ticket, use the helper: `const response = await post({ to: \'Westry\' })`. Then look at the status, and at `(await response.json()).id`.', 'The last one is `const response = await post({})`, and the status should be 400.'],
    takeaway: 'A few tests through the front door catch what all the small ones miss: whether the parts fit together.',
  },

  'node-test-fake': {
    mode: 'write', file: 'remind.test.js',
    story: 'The tests for the reminder mails work beautifully. Sadly, they sent 400 real mails to real customers. Twice.',
    learn: [
      'Some things you don’t want in a test: mails, payments, the clock. Give the function a **stand-in** instead.',
      'That only works if the function gets its helper from outside, like `remind(bookings, sendMail)`. That’s called **dependency injection**, a big name for a parameter.',
      '`const sendMail = test.mock.fn()` makes a function that does nothing, but remembers its calls.',
      '`sendMail.mock.callCount()` says how often it was called, and `sendMail.mock.calls[0].arguments` with what.',
    ],
    example: `const test = require('node:test')
const assert = require('node:assert/strict')

function ringTwice(bell) {
  bell('ding')
  bell('dong')
}

test('it rings the bell twice', () => {
  const bell = test.mock.fn()
  ringTwice(bell)
  assert.equal(bell.mock.callCount(), 2)
  assert.deepEqual(bell.mock.calls[0].arguments, ['ding'])
})`,
    visual: travel(['your test', 'ringTwice', 'a stand-in'],
      [10, 2, 'mock.fn()', 'No real bell: this one makes no sound, but it remembers.'],
      [11, 1, 'ringTwice(bell)', 'The real function gets the stand-in. It can’t tell the difference.'],
      [5, 2, "bell('ding')", 'First call, written down.', { notes: { 2: '1 call' } }],
      [6, 2, "bell('dong')", 'Second call, written down too.', { notes: { 2: '2 calls' } }],
      [[12, 13], 0, "2 calls, first ['ding']", 'Afterwards, the test reads the notes.', { tone: 'good' }],
    ),
    task: 'Look at `remind(bookings, sendMail)` under Files. Test it with a stand-in for `sendMail`. Check that everyone gets one mail at the right address, that it names the right town, that cancelled bookings get none, and that `remind` returns the number of mails.',
    starter: `const test = require('node:test')
const assert = require('node:assert/strict')
const { remind } = require('./remind')

const bookings = [
  { email: 'ada@example.com', to: 'Calder' },
  { email: 'bo@example.com', to: 'Westry', cancelled: true },
  { email: 'cy@example.com', to: 'Lakeside' },
]

test('everyone who travels gets a mail', async () => {
  const sendMail = test.mock.fn()
  await remind(bookings, sendMail)

})
`,
    solution: `const test = require('node:test')
const assert = require('node:assert/strict')
const { remind } = require('./remind')

const bookings = [
  { email: 'ada@example.com', to: 'Calder' },
  { email: 'bo@example.com', to: 'Westry', cancelled: true },
  { email: 'cy@example.com', to: 'Lakeside' },
]

test('everyone who travels gets a mail', async () => {
  const sendMail = test.mock.fn()
  await remind(bookings, sendMail)
  const addresses = sendMail.mock.calls.map(call => call.arguments[0])
  assert.deepEqual(addresses, ['ada@example.com', 'cy@example.com'])
})

test('the mail names the town', async () => {
  const sendMail = test.mock.fn()
  await remind(bookings, sendMail)
  assert.match(sendMail.mock.calls[0].arguments[1], /Calder/)
  assert.match(sendMail.mock.calls[1].arguments[1], /Lakeside/)
})

test('it says how many mails went out', async () => {
  assert.equal(await remind(bookings, test.mock.fn()), 2)
})
`,
    given: [file('remind.js', REMIND)],
    tests: [
      passes('Your tests pass on the right code'),
      catches('They notice a mail to someone who cancelled', wrongRemind('if (booking.cancelled) continue\n', '')),
      catches('They notice when all mails go to the first customer', wrongRemind('sendMail(booking.email', 'sendMail(bookings[0].email')),
      catches('They notice the wrong town', wrongRemind('${booking.to}', '${bookings[0].to}')),
      catches('They notice when mails go out twice', wrongRemind('    sent++', '    await sendMail(booking.email, `Tomorrow you travel to ${booking.to}.`)\n    sent++')),
      catches('They notice a wrong number', wrongRemind('return sent', 'return bookings.length')),
    ],
    hints: ['All addresses at once: `sendMail.mock.calls.map(call => call.arguments[0])`. Compare that list with `assert.deepEqual`.', 'The text is the second argument: `assert.match(sendMail.mock.calls[0].arguments[1], /Calder/)`. Look at the second mail as well.', 'The number: `assert.equal(await remind(bookings, test.mock.fn()), 2)`.'],
    takeaway: 'If something is hard to test, it probably makes its own helpers. Let it ask for them instead.',
  },

  'node-layers': {
    mode: 'write', file: 'desk.js', open: t => t.load('app.js'),
    story: 'The rules for buying a ticket are inside a route. Now the ticket machine and the phone line need them too, and neither of them speaks HTTP.',
    learn: [
      'Split your server in layers. **Routes** speak HTTP, **services** know the rules, and **stores** keep the data.',
      'A service knows nothing of `req` and `res`. It takes plain values, returns plain values and throws errors.',
      'Let a function put it together: `createDesk({ trips, sendMail })` gets the helpers, and returns an object with the actions.',
      'Then a test can hand in stand-ins, and the real app the real things.',
    ],
    example: `function createKitchen({ fridge, bell }) {
  return {
    async cook(dish) {
      const food = await fridge.take(dish)
      if (!food) throw new Error(\`No \${dish} left\`)
      bell(\`\${dish} is ready\`)
      return { dish, hot: true }
    },
  }
}

const kitchen = createKitchen({
  fridge: { take: async dish => dish === 'soup' },
  bell: text => console.log(text),
})
kitchen.cook('soup').then(meal => console.log(meal))`,
    visual: travel(['a route', 'kitchen', 'fridge', 'bell'],
      [[12, 15], 1, 'createKitchen({ fridge, bell })', 'When the app starts, the kitchen gets its helpers.'],
      [16, 0, "cook('soup')", 'A route calls it with a plain text. No `req`, no `res`.'],
      [4, 2, "take('soup')", 'The kitchen asks the fridge, and doesn’t care how it stores things.'],
      [5, 1, 'soup, or an error', 'The rule lives here: no soup means an error. The route decides which status that is.'],
      [6, 3, 'soup is ready', 'Then the bell.'],
      [7, 0, '{ dish: "soup", hot: true }', 'A plain object goes back. A phone line could use this just as well.', { tone: 'good' }],
    ),
    task: 'Write `createDesk({ trips, sendMail })`. It returns an object with `async buy(tripId, email, seats)`. An unknown trip throws an error with status 404, and too few seats one with status 409. Otherwise call `trips.take(tripId, seats)`, send a mail with `sendMail(email, text)`, and return `{ to, seats }`. If only the mail fails, the ticket is still sold.',
    starter: `function createDesk({ trips, sendMail }) {
  return {
    async buy(tripId, email, seats) {
      // await trips.find(tripId) gives { id, to, seats }, or null.

    },
  }
}

module.exports = { createDesk }
`,
    solution: `const refuse = (status, message) => Object.assign(new Error(message), { status })

function createDesk({ trips, sendMail }) {
  return {
    async buy(tripId, email, seats) {
      const trip = await trips.find(tripId)
      if (!trip) throw refuse(404, 'No such trip')
      if (trip.seats < seats) throw refuse(409, 'Not enough seats')
      await trips.take(tripId, seats)
      try {
        await sendMail(email, \`\${seats} seats to \${trip.to}. Have a good trip!\`)
      } catch (err) {
        console.error('The mail could not be sent:', err.message)
      }
      return { to: trip.to, seats }
    },
  }
}

module.exports = { createDesk }
`,
    given: [
      file('app.js', `const express = require('express')
const { createDesk } = require('./desk')
const { sendMail } = require('./mail')
const trips = require('./trips')

const desk = createDesk({ trips, sendMail })
const app = express()
app.use(express.json())

app.post('/trips/:id/tickets', async (req, res) => {
  const { email, seats } = req.body
  res.status(201).json(await desk.buy(Number(req.params.id), email, seats))
})

app.use((err, req, res, next) => {
  res.status(err.status ?? 500).json({ error: err.message })
})

module.exports = app
`),
      file('trips.js', `const trips = [{ id: 1, to: 'Calder', seats: 5 }]

module.exports = {
  find: async id => trips.find(t => t.id === id) ?? null,
  take: async (id, seats) => { trips.find(t => t.id === id).seats -= seats },
}
`),
      file('mail.js', 'module.exports = {\n  sendMail: async (to, text) => console.log(`Mail to ${to}: ${text}`),\n}\n'),
    ],
    tests: [
      asks('Selling works over the web', ['POST /trips/1/tickets', { send: { email: 'ada@example.com', seats: 2 }, status: 201, body: { to: 'Calder', seats: 2 } }]),
      asks('Unknown and full trips are refused', ['POST /trips/9/tickets', { send: { email: 'ada@example.com', seats: 2 }, status: 404 }], ['POST /trips/1/tickets', { send: { email: 'ada@example.com', seats: 4 }, status: 201 }], ['POST /trips/1/tickets', { send: { email: 'ada@example.com', seats: 2 }, status: 409 }]),
      check('It works without the web, with stand-ins', async ({ exports, assert }) => {
        const taken = [], mails = []
        const desk = exports.createDesk({ trips: { find: async () => ({ id: 4, to: 'Westry', seats: 9 }), take: async (...a) => { taken.push(a) } }, sendMail: async (...a) => { mails.push(a) } })
        assert.equal(await desk.buy(4, 'bo@example.com', 3), { to: 'Westry', seats: 3 }, 'what buy() returns')
        assert.equal(taken, [[4, 3]], 'the calls to trips.take')
        assert.equal(mails.map(m => m[0]), ['bo@example.com'], 'the addresses that got a mail')
      }),
      check('A refused ticket sends no mail', async ({ exports, assert }) => {
        const mails = [], taken = []
        const desk = exports.createDesk({ trips: { find: async () => ({ id: 4, to: 'Westry', seats: 1 }), take: async () => { taken.push(1) } }, sendMail: async () => { mails.push(1) } })
        try { await desk.buy(4, 'bo@example.com', 3) } catch { /* It should. */ }
        assert.equal([taken.length, mails.length], [0, 0], 'the number of seats taken and mails sent')
      }),
      check('A failed mail doesn’t lose the ticket', async ({ exports, assert }) => {
        const desk = exports.createDesk({ trips: { find: async () => ({ id: 4, to: 'Westry', seats: 9 }), take: async () => {} }, sendMail: async () => { throw new Error('no connection') } })
        assert.equal(await desk.buy(4, 'bo@example.com', 3), { to: 'Westry', seats: 3 }, 'what buy() returns when the mail fails')
      }),
    ],
    hints: ['An error with a status: `Object.assign(new Error(\'No such trip\'), { status: 404 })`. Put that in a small helper, as you need it twice.', 'The order matters: find the trip, check the seats, take them, and only then send the mail.', 'Put only the mail in `try { … } catch (err) { console.error(err.message) }`. The seats are already taken, so go on and return the ticket.'],
    takeaway: 'Thin routes, a service with the rules, and a store with the data. Each can be read, tested and replaced on its own.',
  },
}

// ---- The build ----
const before = m6.build.solution
const office = `/** Sells trips. Everything it needs comes from outside, so a test can hand in stand-ins. */
function createOffice({ store, bookings, sendMail }) {
  return {
    async book(account, tripId, travellers) {
      const trip = await store.find(tripId)
      const booking = await bookings.book(account, trip, travellers)
      try {
        await sendMail({
          to: account.email,
          subject: \`Your trip to \${trip.to}\`,
          text: \`Booking \${booking.id} for \${booking.people} people is confirmed. Have a good trip!\`,
        })
      } catch (err) {
        // The seats are theirs, with or without a mail.
        console.error('A confirmation could not be sent:', err.message)
      }
      return booking
    },
  }
}

module.exports = { createOffice }
`
const mail = `/** Prints the mail instead of sending it. A real mail service can take over here. */
async function sendMail({ to, subject, text }) {
  console.log(\`Mail to \${to}: \${subject}. \${text}\`)
}

module.exports = { sendMail }
`
const solution = {
  ...before,
  'office.js': office,
  'mail.js': mail,
  'fares.test.js': `const test = require('node:test')
const assert = require('node:assert/strict')
const { price, quote } = require('./fares')

for (const [age, want] of [[0, 0], [5, 0], [6, 7], [15, 7], [16, 14], [40, 14], [120, 14]]) {
  test(\`at \${age} you pay \${want} for 3 zones\`, () => {
    assert.equal(price(3, age), want)
  })
}

test('one zone and nine zones are fine', () => {
  assert.equal(price(1, 40), 6)
  assert.equal(price(9, 40), 38)
})

for (const [zones, age] of [[0, 30], [10, 30], [1.5, 30], [3, -1], [3, 121], [3, 7.5]]) {
  test(\`\${zones} zones at \${age} is refused\`, () => {
    assert.throws(() => price(zones, age))
  })
}

test('a quote adds up a family', () => {
  assert.deepEqual(quote(2, [40, 38, 10, 3]), {
    zones: 2, people: 4, kinds: { adult: 2, child: 1, free: 1 }, total: 25,
  })
})

test('four people pay in full, five get 10% off', () => {
  assert.equal(quote(2, [30, 30, 30, 30]).total, 40)
  assert.equal(quote(2, [30, 30, 30, 30, 30]).total, 45)
})

test('the discount is rounded down', () => {
  assert.equal(quote(1, [30, 30, 30, 30, 10]).total, 24)
})

test('somebody has to travel', () => {
  assert.throws(() => quote(2, []))
})
`,
  'office.test.js': `const test = require('node:test')
const assert = require('node:assert/strict')
const { createOffice } = require('./office')

const ada = { id: 1, email: 'ada@example.com' }
const travellers = [{ name: 'Ada', age: 40 }]

/** An office without a database and without real mails. */
function setUp({ book, sendMail = test.mock.fn(async () => {}) } = {}) {
  const store = { find: test.mock.fn(async id => ({ id, to: 'Calder', zones: 2 })) }
  const bookings = { book: test.mock.fn(book ?? (async () => ({ id: 7, trip: 3, people: 1, total: 10 }))) }
  return { store, bookings, sendMail, office: createOffice({ store, bookings, sendMail }) }
}

test('it books the right trip, and returns the booking', async () => {
  const { office, store } = setUp()
  assert.deepEqual(await office.book(ada, 3, travellers), { id: 7, trip: 3, people: 1, total: 10 })
  assert.deepEqual(store.find.mock.calls[0].arguments, [3])
})

test('the customer gets one mail that names the town', async () => {
  const { office, sendMail } = setUp()
  await office.book(ada, 3, travellers)
  assert.equal(sendMail.mock.callCount(), 1)
  const mail = sendMail.mock.calls[0].arguments[0]
  assert.equal(mail.to, 'ada@example.com')
  assert.match(mail.subject + mail.text, /Calder/)
})

test('no booking, no mail', async () => {
  const { office, sendMail } = setUp({ book: async () => { throw new Error('sold out') } })
  await assert.rejects(office.book(ada, 3, travellers), /sold out/)
  assert.equal(sendMail.mock.callCount(), 0)
})

test('a mail that fails doesn\\'t lose the booking', async () => {
  const { office } = setUp({ sendMail: async () => { throw new Error('no connection') } })
  assert.equal((await office.book(ada, 3, travellers)).id, 7)
})
`,
  'routes/trips.js': before['routes/trips.js']
    .replace("const { quote } = require('../fares')\n", "const { quote } = require('../fares')\nconst { sendMail } = require('../mail')\nconst { createOffice } = require('../office')\n")
    .replace('const router = express.Router()\n', 'const router = express.Router()\nconst office = createOffice({ store, bookings, sendMail })\n')
    .replace(/ {2}const trip = await store\.find\(Number\(req\.params\.id\)\)\n {2}const booking = .*\n/, '  const booking = await office.book(req.account, Number(req.params.id), checkTravellers(req.body))\n'),
}

// The mistakes we plant are in our own versions of the files, as nobody's code is quite the same.
const FARES = m6.build.solution['fares.js']
const planted = (name, code, from, to) => { if (!code.includes(from)) throw new Error(`Nothing to plant in ${name}: ${from}`); return { [name]: code.replace(from, to) } }
const fares = (from, to) => planted('fares.js', FARES, from, to)
const desk = (from, to) => planted('office.js', office, from, to)

const ADA = { id: 1, email: 'ada@example.com' }
const GROUP = [{ name: 'Ada', age: 40 }]
/** The learner's office with stand-ins, and what they were called with. */
function withFakes(t, { fails, noMail } = {}) {
  const { createOffice } = t.load('office.js')
  t.assert.isFunction(createOffice, 'createOffice')
  const mails = []
  const made = createOffice({
    store: { find: async id => ({ id, from: 'Westry', to: 'Calder', zones: 2, seats: 9 }) },
    bookings: { book: async () => { if (fails) throw new Error('sold out'); return { id: 7, trip: 3, people: 1, total: 10 } } },
    sendMail: async m => { mails.push(m); if (noMail) throw new Error('no connection') },
  })
  return { office: made, mails }
}

const build = {
  intro: 'Your ticket office works. But would you dare to change it on a Friday afternoon? Today you write the tests that let you. We’ll plant mistakes in your code, and see whether they notice.',
  steps: [
    'Write `fares.test.js`. Test `price` and `quote` at all their edges: the ages 5, 6, 15 and 16, the groups of 4 and 5, and everything they refuse. The checks run all your tests, first on the right code, then with a mistake in it.',
    'Customers should get a confirmation. `mail.js` has a `sendMail({ to, subject, text })`, which only prints for now.',
    'In `office.js`, write `createOffice({ store, bookings, sendMail })`. It returns an object with `async book(account, tripId, travellers)`: find the trip with `store.find`, book it with `bookings.book`, mail `account.email` with the town in it, and return the booking. If only the mail fails, the booking stays.',
    'Let the route for `POST /trips/1/bookings` use the office. It makes one with the real `store`, `bookings` and `sendMail`.',
    'Write `office.test.js` with stand-ins. Does the right customer get one mail? Is there no mail when the booking fails? Does a failed mail leave the booking alone?',
  ],
  adds: {
    'mail.js': mail,
    'office.js': 'function createOffice({ store, bookings, sendMail }) {\n  return {\n    async book(account, tripId, travellers) {\n\n    },\n  }\n}\n\nmodule.exports = { createOffice }\n',
    'fares.test.js': 'const test = require(\'node:test\')\nconst assert = require(\'node:assert/strict\')\nconst { price, quote } = require(\'./fares\')\n\ntest(\'an adult pays the full fare\', () => {\n  assert.equal(price(3, 40), 14)\n})\n',
    'office.test.js': 'const test = require(\'node:test\')\nconst assert = require(\'node:assert/strict\')\nconst { createOffice } = require(\'./office\')\n\n',
  },
  open: t => t.load('app.js'),
  database: files => files['schema.sql'] ?? '',
  solution,
  checks: [
    ...works(
      passes('All your tests pass'),
      catches('They notice a higher price for adults', fares('PER_ZONE = 4', 'PER_ZONE = 5')),
      catches('They notice when children pay the full fare', fares('return Math.floor(full / 2)', 'return full')),
      catches('They notice when nobody gets the group discount', fares('ages.length >= GROUP_SIZE', 'false')),
      catches('They notice when no mail goes out', desk('await sendMail({', 'void ({')),
      check('A booking sends a confirmation', async t => { const ada = await person(t); const r = await ada('POST /trips/1/bookings', { travellers: GROUP }); expect(t, r, 201, 'a booking'); t.assert.equal(r.body, { id: 1, trip: 1, people: 1, total: 10 }, 'the booking'); t.assert.ok(t.logs.some(l => l.text.includes('ada@example.com') && l.text.includes('Northam')), 'No mail to ada@example.com about Northam was sent. Let the route use your office.') }),
    ),
    ...careful(
      catches('They notice when 6 is still free', fares('age < 6', 'age <= 6')),
      catches('They notice when 5 already pays', fares('age < 6', 'age < 5')),
      catches('They notice when 16 pays half', fares('age < 16', 'age <= 16')),
      catches('They notice when the discount starts at 6 people', fares('ages.length >= GROUP_SIZE', 'ages.length > GROUP_SIZE')),
      catches('They notice when impossible ages are accepted', fares('!isWhole(age, 0, 120)', 'false')),
      catches('They notice when 10 zones are accepted', fares('MAX_ZONES = 9', 'MAX_ZONES = 10')),
      catches('They notice a quote for nobody', fares('ages.length === 0', 'false')),
      catches('They notice a mail to the wrong address', desk('to: account.email', "to: 'office@example.com'")),
      catches('They notice a mail without a booking', desk('      const booking = await bookings.book(account, trip, travellers)\n', '      await sendMail({ to: account.email, subject: trip.to, text: trip.to })\n      const booking = await bookings.book(account, trip, travellers)\n')),
      catches('They notice when a failed mail breaks the booking', desk("console.error('A confirmation could not be sent:', err.message)", 'throw err')),
      check('A failed mail really doesn’t lose the booking', async t => { const { office: made, mails } = withFakes(t, { noMail: true }); t.assert.equal(await made.book(ADA, 3, GROUP), { id: 7, trip: 3, people: 1, total: 10 }, 'what book() returns'); t.assert.equal(mails.length, 1, 'the number of mails it tried to send') }),
      check('A failed booking sends no mail', async t => { const { office: made, mails } = withFakes(t, { fails: true }); let error; try { await made.book(ADA, 3, GROUP) } catch (e) { error = e } t.assert.equal(error?.message, 'sold out', 'the error of a failed booking'); t.assert.equal(mails.length, 0, 'the number of mails') }),
    ),
    ...tidy(
      ['The office gets its helpers from outside', (code, files) => files['office.js'] && !/require\(['"]\.\/(mail|store|bookings|db)/.test(files['office.js']), 'Don’t `require` the store, the bookings or the mail in `office.js`. Take them from the argument of `createOffice`.'],
      ['The route for booking is thin', (code, files) => !/bookings\.book\(|sendMail\(/.test(files['routes/trips.js'] ?? ''), 'The route only reads the request, calls `office.book(…)` and answers. The rest belongs in `office.js`.'],
      ['Each test checks one thing', code => (code.match(/\b(?:test|it)\(\s*['"`]/g) ?? []).length >= 6, 'Write several small tests with names that say what should be true. When one fails, its name tells you what broke.'],
    ),
  ],
  hints: ['For the fares, a list saves work: `for (const [age, want] of [[5, 0], [6, 7], [15, 7], [16, 14]]) { test(…) }`. A second list, with `assert.throws`, holds everything that’s refused.', 'In `office.js`, the order is the point: find, book, then mail. Only the mail goes in `try` and `catch`.', 'Stand-ins for the tests: `const store = { find: async id => ({ id, to: \'Calder\', zones: 2 }) }`, `const bookings = { book: async () => ({ id: 7 }) }` and `const sendMail = test.mock.fn(async () => {})`.'],
  takeaway: 'Now you can change anything, run the tests, and know within a second whether you broke something. That’s what makes people fast.',
}

// ---- The test ----
const PEAK = 'function isPeak(hour) {\n  if (hour < 0 || hour > 23) throw new Error(\'There is no such hour.\')\n  return (hour >= 7 && hour < 10) || (hour >= 16 && hour < 19)\n}\n\nmodule.exports = { isPeak }\n'
const wrongPeak = (from, to) => ({ 'peak.js': PEAK.replace(from, to) })
const REFUND = '/** Pays back each cancelled ticket, and returns the sum. */\nasync function refund(tickets, pay) {\n  let sum = 0\n  for (const ticket of tickets) {\n    if (!ticket.cancelled) continue\n    await pay(ticket.account, ticket.price)\n    sum += ticket.price\n  }\n  return sum\n}\n\nmodule.exports = { refund }\n'
const wrongRefund = (from, to) => ({ 'refund.js': REFUND.replace(from, to) })
const DELAY = '/** Turns minutes into words for the board. */\nfunction delayText(minutes) {\n  if (minutes === 0) return \'on time\'\n  if (minutes < 60) return `${minutes} min late`\n  const rest = minutes % 60\n  return `${Math.floor(minutes / 60)} h ${rest} min late`\n}\n\nmodule.exports = { delayText }\n'
const wrongDelay = (from, to) => ({ 'delay.js': DELAY.replace(from, to) })
const head = what => `const test = require('node:test')\nconst assert = require('node:assert/strict')\nconst ${what}\n`

const test = {
  questions: [
    ask('Children under 12 pay half. Which ages should your tests use?', ['11 and 12', '5 and 40', '12 only', '10 and 14'], 'A wrong `<` or `<=` only shows right at the border.'),
    ask('What’s wrong with this test?', ['The error is thrown before `assert.throws` can catch it', 'It needs an `await`', '`assert.throws` doesn’t exist', 'Nothing'], 'Hand over a function: `assert.throws(() => fare(3, -1))`.', 'assert.throws(fare(3, -1))'),
    ask('Which one compares two objects by what’s in them?', ['`assert.deepEqual(a, b)`', '`assert.equal(a, b)`', '`assert.ok(a, b)`', '`assert.match(a, b)`'], '`equal` asks whether both are the very same object. Two objects with the same content aren’t.'),
    ask('Why hand `sendMail` to a function, and not let it `require` the real one?', ['A test can give it a stand-in', 'It’s faster', '`require` doesn’t work in functions', 'So that mails arrive sooner'], 'What comes from outside can be replaced. That’s all there is to dependency injection.'),
    ask('What does `sendMail.mock.callCount()` tell you?', ['How often the stand-in was called', 'How many mails arrived', 'How many tests ran', 'How many arguments it had'], 'The stand-in sends nothing. It only remembers.'),
    ask('A test always passes, even after you break the code. What’s that worth?', ['Nothing, it checks nothing', 'A lot, it’s stable', 'It’s fine, as others will fail', 'It shows the code is right'], 'See every test fail once. Break the code on purpose, and check that it complains.'),
    ask('What belongs in a route?', ['Reading the request, calling a service, and answering', 'The rules for discounts', 'SQL', 'Sending the mails'], 'A thin route has little to test. The rules live where any part of the app can use them.'),
    ask('Why `app.listen(0)` in tests?', ['Any free port will do, so tests never fight over one', 'Port 0 is faster', 'Port 0 is safe from attackers', 'It doesn’t really start the app'], 'A fixed port may be taken, for example by your own running server.'),
    ask('An async function should fail. How do you test that?', ['`await assert.rejects(book())`', '`assert.throws(() => book())`', '`assert.equal(book(), Error)`', '`assert.ok(!book())`'], 'An async function doesn’t throw, it returns a promise that fails. Forget the `await`, and the test ends before it knows.'),
    ask('Which test name helps you most when it fails?', ['`a group of 5 gets 10% off`', '`test 7`', '`quote works`', '`it should be correct`'], 'You read the name first. It should tell you which promise was broken.'),
    ask('Two tests pass alone, but fail together. What’s the usual reason?', ['They share something that one of them changes', 'Node is too slow', 'They have similar names', 'Tests can’t be in one file'], 'Give each test its own fresh start. Then the order doesn’t matter.'),
  ],
  tasks: [
    {
      name: 'Rush hour', file: 'peak.test.js',
      task: 'Write tests for `isPeak(hour)`. It’s true from 7 up to 9, and from 16 up to 18. All other hours are false, and an hour like 24 throws. Your tests must pass, and notice every mistake we plant.',
      starter: `${head("{ isPeak } = require('./peak')")}\ntest('8 o\\'clock is rush hour', () => {\n  assert.equal(isPeak(8), true)\n})\n`,
      solution: `${head("{ isPeak } = require('./peak')")}\nfor (const [hour, want] of [[0, false], [6, false], [7, true], [9, true], [10, false], [15, false], [16, true], [18, true], [19, false], [23, false]]) {\n  test(\`at \${hour} it is \${want}\`, () => {\n    assert.equal(isPeak(hour), want)\n  })\n}\n\ntest('there is no hour 24, and no hour -1', () => {\n  assert.throws(() => isPeak(24))\n  assert.throws(() => isPeak(-1))\n})\n`,
      given: [file('peak.js', PEAK)],
      tests: [passes('Your tests pass on the right code'), catches('Rush hour starting at 8', wrongPeak('hour >= 7', 'hour > 7')), catches('Rush hour lasting until 10', wrongPeak('hour < 10', 'hour <= 10')), catches('An afternoon that starts late', wrongPeak('hour >= 16', 'hour > 16')), catches('An evening that ends late', wrongPeak('hour < 19', 'hour <= 19')), catches('An hour 24', wrongPeak('hour > 23', 'hour > 24'))],
    },
    {
      name: 'Money back', file: 'refund.test.js',
      task: 'Write tests for `refund(tickets, pay)`, with a stand-in for `pay`. Check who gets money and how much, that tickets that weren’t cancelled get nothing, and the sum that comes back.',
      starter: `${head("{ refund } = require('./refund')")}\nconst tickets = [\n  { account: 'ada', price: 12, cancelled: true },\n  { account: 'bo', price: 30, cancelled: false },\n  { account: 'cy', price: 7, cancelled: true },\n]\n\n`,
      solution: `${head("{ refund } = require('./refund')")}\nconst tickets = [\n  { account: 'ada', price: 12, cancelled: true },\n  { account: 'bo', price: 30, cancelled: false },\n  { account: 'cy', price: 7, cancelled: true },\n]\n\ntest('cancelled tickets are paid back', async () => {\n  const pay = test.mock.fn()\n  await refund(tickets, pay)\n  assert.deepEqual(pay.mock.calls.map(call => call.arguments), [['ada', 12], ['cy', 7]])\n})\n\ntest('it returns the sum', async () => {\n  assert.equal(await refund(tickets, test.mock.fn()), 19)\n})\n`,
      given: [file('refund.js', REFUND)],
      tests: [passes('Your tests pass on the right code'), catches('Money for tickets that weren’t cancelled', wrongRefund('if (!ticket.cancelled) continue\n', '')), catches('Money for the wrong account', wrongRefund('pay(ticket.account', 'pay(tickets[0].account')), catches('A wrong amount', wrongRefund('ticket.account, ticket.price', 'ticket.account, 10')), catches('A wrong sum', wrongRefund('return sum', 'return tickets.length')), catches('Nobody being paid at all', wrongRefund('await pay(ticket.account, ticket.price)\n', ''))],
    },
    {
      name: 'Words for the board', file: 'delay.test.js',
      task: 'Write tests for `delayText(minutes)`. 0 gives `on time`, 59 gives `59 min late`, 60 gives `1 h 0 min late` and 125 gives `2 h 5 min late`.',
      starter: `${head("{ delayText } = require('./delay')")}\n`,
      solution: `${head("{ delayText } = require('./delay')")}\nfor (const [minutes, text] of [[0, 'on time'], [1, '1 min late'], [59, '59 min late'], [60, '1 h 0 min late'], [125, '2 h 5 min late']]) {\n  test(\`\${minutes} minutes: \${text}\`, () => {\n    assert.equal(delayText(minutes), text)\n  })\n}\n`,
      given: [file('delay.js', DELAY)],
      tests: [passes('Your tests pass on the right code'), catches('0 minutes shown as a delay', wrongDelay('minutes === 0', 'minutes < 0')), catches('An hour shown as 60 minutes', wrongDelay('minutes < 60', 'minutes <= 60')), catches('A lost remainder', wrongDelay('minutes % 60', '0')), catches('Hours rounded up', wrongDelay('Math.floor(minutes / 60)', 'Math.ceil(minutes / 60)'))],
    },
    {
      name: 'A greeter you can test', file: 'greeter.js',
      task: 'This greeter reads the real clock, so a test can only check one part of the day. Write `createGreeter({ now })` instead. `now()` gives a `Date`. The greeter has a method `greet(name)`: before 12 it says `Good morning, Ada`, before 18 `Good afternoon, Ada`, and later `Good evening, Ada`. Use `getHours()`.',
      starter: 'function greet(name) {\n  const hour = new Date().getHours()\n  return hour < 12 ? `Good morning, ${name}` : `Good evening, ${name}`\n}\n\nmodule.exports = { greet }\n',
      solution: 'function createGreeter({ now }) {\n  return {\n    greet(name) {\n      const hour = now().getHours()\n      const part = hour < 12 ? \'morning\' : hour < 18 ? \'afternoon\' : \'evening\'\n      return `Good ${part}, ${name}`\n    },\n  }\n}\n\nmodule.exports = { createGreeter }\n',
      tests: [
        ...[['Morning ends at 12', [0, 11], 'morning'], ['Afternoon runs from 12 to 17', [12, 17], 'afternoon'], ['Evening starts at 18', [18, 23], 'evening']].map(([name, hours, part]) => check(name, ({ exports, assert }) => { assert.isFunction(exports.createGreeter, 'createGreeter'); for (const h of hours) assert.equal(exports.createGreeter({ now: () => new Date(2026, 5, 10, h, 30) }).greet('Ada'), `Good ${part}, Ada`, `the greeting at ${h}:30`) })),
        check('It asks the clock each time', ({ exports, assert }) => { let hour = 9; const g = exports.createGreeter({ now: () => new Date(2026, 5, 10, hour) }); g.greet('Ada'); hour = 20; assert.equal(g.greet('Ada'), 'Good evening, Ada', 'the greeting at 20:00, after one at 9:00') }),
      ],
    },
  ],
}

export default { lessons, build, test }
