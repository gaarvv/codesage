// Module 6: a database that refuses nonsense, and answers quickly.
import { ask, careful, works } from '../../checks.js'
import { both, failing, film, travel } from '../../film.js'
import m5 from './m5.js'
import { APP, appData, appWith, check, CLEAN, docsOf, keyed, NOTHING, on, refuses } from './parts.js'

const PLACES = ['Lakeside', 'Mill Lane', 'Harbour Gate', 'Westry Park', 'Calder Bridge', 'Abbey Fields', 'Northam Central', 'Port Ellis']
/** 2,000 tickets, scanned one minute after another. */
const scans = () => ({ scans: Array.from({ length: 2000 }, (_, i) => ({ _id: i + 1, ticket: `T${i + 1}`, station: PLACES[(i * 5 + (i >> 4)) % 8], at: new Date(Date.UTC(2026, 2, 1, 6, i)) })) })
const ACCOUNTS = [
  { _id: 1, name: 'Amara', email: 'amara@post.example' },
  { _id: 2, name: 'Ben', email: 'ben@post.example' },
  { _id: 3, name: 'Chiara' },
  { _id: 4, name: 'Dev' },
]
const SEATS = [{ _id: 1, tripId: 107, seat: '4A' }, { _id: 2, tripId: 107, seat: '4B' }]
const BOATS = [{ _id: 107, to: 'Harbour Gate', status: 'scheduled', seatsLeft: 3 }, { _id: 108, to: 'Lakeside', status: 'scheduled', seatsLeft: 1 }]
const LAST_AT = "(() => { const e = db.scans.find({ station: 'Lakeside' }).sort({ at: -1 }).limit(5).explain('executionStats'); return { read: e.executionStats.totalDocsExamined, sorts: JSON.stringify(e.queryPlanner.winningPlan).includes('SORT') } })()"

const lessons = {
  'mongo-rules': {
    mode: 'write', data: { ratings: [{ _id: 1, tripId: 101, stars: 4 }] },
    story: 'Somebody rated a trip with `stars: \'loads\'`. MongoDB saved it without a word, and now the average is broken.',
    learn: [
      'A collection can have rules. You give them when you create it: `createCollection(name, { validator: { $jsonSchema: { … } } })`.',
      '`required` lists the fields that must be there. `properties` describes each one: its `bsonType`, a `minimum` and `maximum`, or an `enum` of allowed values.',
      'Common types are `string`, `int` for whole numbers, `number` for any number, `bool`, `date`, `array` and `object`.',
      'If the collection exists already, use `db.runCommand({ collMod: name, validator: { … } })`. Old documents stay as they are, and the rules count from the next change.',
    ],
    example: "db.createCollection('lockers', {\n  validator: { $jsonSchema: {\n    required: ['code'],\n    properties: {\n      code: { bsonType: 'string' },\n      size: { enum: ['small', 'large'] }\n    }\n  } }\n})\ndb.lockers.insertOne({ code: 'B-12', size: 'small' })",
    visual: travel(['Your code', 'Rules', 'Collection'],
      [[10], 0, "{ code: 'B-12', size: 'small' }", 'Your code wants to save a locker.'],
      [[3, 5, 6], 1, "{ code: 'B-12', size: 'small' }", 'Is there a `code`, and is it a text? Is `size` one of the two? Yes to all.'],
      [[10], 2, "{ code: 'B-12', size: 'small' }", 'So it’s saved.', { tone: 'good' }],
      [[3], 1, "{ size: 'huge' }", 'This one has no `code`, and there’s no such size.', { tone: 'bad' }],
      [[1], 0, 'Document failed validation', 'MongoDB refuses it, and your code gets an error. It doesn’t matter which app sent it.', { tone: 'bad' }]),
    task: 'Create the collection `reviews`, with rules. Each review needs a `tripId` and `stars`. Both are whole numbers, and `stars` goes from 1 to 5. A `text` is optional, but if it’s there, it must be a string.',
    starter: "db.createCollection('reviews', {\n  validator: { $jsonSchema: {\n    required: [],\n    properties: {\n      \n    }\n  } }\n})\n",
    solution: "db.createCollection('reviews', { validator: { $jsonSchema: { required: ['tripId', 'stars'], properties: { tripId: { bsonType: 'int' }, stars: { bsonType: 'int', minimum: 1, maximum: 5 }, text: { bsonType: 'string' } } } } })",
    tests: [
      check('Good reviews are saved', async t => {
        await t.accepts("db.reviews.insertOne({ tripId: 101, stars: 5, text: 'Kind driver' })", 'A review with everything was refused.')
        await t.accepts('db.reviews.insertOne({ tripId: 101, stars: 1 })', 'A review without a text was refused.')
      }),
      check('A review needs a trip and stars', async t => {
        await t.refuses('db.reviews.insertOne({ stars: 5 })', 'A review without a tripId was saved.')
        await t.refuses('db.reviews.insertOne({ tripId: 101 })', 'A review without stars was saved.')
      }),
      check('Stars go from 1 to 5', async t => {
        for (const stars of [0, 6, 4.5]) await t.refuses(`db.reviews.insertOne({ tripId: 101, stars: ${stars} })`, `A review with ${stars} stars was saved.`)
      }),
      check('Texts and numbers aren’t mixed up', async t => {
        await t.refuses("db.reviews.insertOne({ tripId: 101, stars: 'loads' })", 'A review with the stars “loads” was saved.')
        await t.refuses("db.reviews.insertOne({ tripId: '101', stars: 5 })", 'A review with a text as tripId was saved.')
        await t.refuses('db.reviews.insertOne({ tripId: 101, stars: 5, text: 12 })', 'A review with a number as text was saved.')
      }),
    ],
    hints: ['`required: [\'tripId\', \'stars\']`. Leave `text` out, because it’s optional.', 'A line for each field: `tripId: { bsonType: \'int\' }` and `text: { bsonType: \'string\' }`.', '`stars: { bsonType: \'int\', minimum: 1, maximum: 5 }`'],
    takeaway: 'Your app checks, so people get a friendly message. The database checks too, because one day another app will write into it.',
  },
  'mongo-unique': {
    mode: 'write', data: { accounts: ACCOUNTS, seats: SEATS },
    story: 'Ben has two accounts with the same email. He gets every message twice, and half his points are always in the other one.',
    learn: [
      '`createIndex({ email: 1 }, { unique: true })` makes MongoDB refuse a second document with the same value. The error has the code `11000`.',
      'With two fields, the pair must be unique: `{ tripId: 1, seat: 1 }`.',
      'A missing field counts as `null`. So with a plain unique index, only **one** account may be without an email!',
      'The answer is a partial index. It only holds documents that fit a filter: `{ unique: true, partialFilterExpression: { email: { $type: \'string\' } } }`.',
    ],
    example: 'db.seats.createIndex(\n  { tripId: 1, seat: 1 },\n  { unique: true }\n)',
    visual: film('seats', ['tripId', 'seat'], keyed(SEATS))
      .step([2], 'The index looks at `tripId` and `seat` together. The trip may appear many times, and so may the seat.')
      .step([2], 'Seat 4A on trip 108? This pair is new, so it goes in.', ({ rows }) => ({ rows: [...rows, { key: 3, tripId: 108, seat: '4A' }], fresh: [3] }))
      .step([3], 'Seat 4A on trip 107 again? That pair exists already. MongoDB answers with error 11000, whoever was faster.', ({ rows }) => ({ rows: [...rows, { key: 4, tripId: 107, seat: '4A' }], bad: [4, 1] })).done({ loose: true }),
    task: 'Make sure two `accounts` can’t have the same `email`. Accounts without an email are fine, and there may be many of them.',
    starter: 'db.accounts.createIndex(\n  { email: 1 },\n  { unique: true }\n)\n',
    solution: "db.accounts.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } })",
    tests: [
      check('A second account with the same email is refused', async t => {
        await t.refuses("db.accounts.insertOne({ _id: 5, name: 'Ben again', email: 'ben@post.example' })", 'Now there are two accounts with ben@post.example.')
        await t.refuses("db.accounts.updateOne({ _id: 1 }, { $set: { email: 'ben@post.example' } })", 'Amara could change her email to the one Ben has.')
      }),
      check('A new email is fine', async t => { await t.accepts("db.accounts.insertOne({ _id: 5, name: 'Elin', email: 'elin@post.example' })", 'An account with a new email was refused.') }),
      check('Many accounts can be without one', async t => { await t.accepts("db.accounts.insertMany([{ _id: 5, name: 'Elin' }, { _id: 6, name: 'Grace' }])", 'Another account without an email was refused.') }),
    ],
    hints: ['Run the starter. Chiara and Dev both have no email, so for MongoDB they both have `null`.', 'The index should only hold accounts whose email is a text. That’s the `partialFilterExpression`.', '`{ unique: true, partialFilterExpression: { email: { $type: \'string\' } } }`'],
    takeaway: '“Look first, then insert” fails when two people click at once. A unique index can’t be outrun.',
  },
  'mongo-index': {
    mode: 'write', data: scans,
    story: 'Every ticket that passes a gate is saved in `scans`. The board shows the last five of each station, and reads all 2,000 documents each time.',
    learn: [
      '`.explain(\'executionStats\')` tells you how MongoDB found something. `totalDocsExamined` is how many documents it had to read.',
      '`createIndex({ ticket: 1 })` makes a sorted list of all tickets that points to the documents. Then only the right one is read.',
      'One index can also have the order ready. First comes the field you compare, then the field you sort by: `{ kind: 1, built: -1 }`.',
      'An index takes space, and a moment on every write. Make them for searches you really have.',
    ],
    example: "db.scans.createIndex({ ticket: 1 })\ndb.scans.find({ ticket: 'T1372' })\n  .explain('executionStats')\n  .executionStats.totalDocsExamined",
    visual: { kind: 'cells', title: 'scans, 10 documents in each square', all: '2,000 documents read', one: '1 document read', frames: [
      { on: [2], say: 'You want ticket T1372. It could be any of 2,000 documents.', read: 0 },
      { on: [2], say: 'Without an index, MongoDB reads every one of them. That’s a `COLLSCAN`.', read: 'all' },
      { on: [1, 4], say: 'An index is a sorted list, like the one at the back of a book. Three jumps and you’re there: an `IXSCAN`.', read: 'index' },
    ] },
    task: 'The board runs this: `db.scans.find({ station: \'Lakeside\' }).sort({ at: -1 }).limit(5)`. Create **one** index, so that MongoDB reads exactly 5 documents for it, and doesn’t have to sort.',
    starter: 'db.scans.createIndex({  })\n\n// See how many documents it reads:\ndb.scans.find({ station: \'Lakeside\' }).sort({ at: -1 }).limit(5)\n  .explain(\'executionStats\').executionStats.totalDocsExamined\n',
    solution: 'db.scans.createIndex({ station: 1, at: -1 })',
    tests: [
      check('Only 5 documents are read', async t => { const { read } = await t.run(LAST_AT); t.assert.ok(read === 5, `MongoDB still reads ${read} documents for the last five scans.${read > 5 && read < 2000 ? ' It finds the station quickly, but then has to look at all its scans to find the latest.' : ''}`) }, { shows: [{ in: 'db.scans.find({ station: \'Lakeside\' }).sort({ at: -1 }).limit(5).explain(\'executionStats\')', out: '5 documents read' }] }),
      check('Nothing has to be sorted', async t => { const { sorts } = await t.run(LAST_AT); t.assert.ok(!sorts, 'The plan has a SORT. Put `at` into the same index, after `station`, so the scans are in order already.') }, { shows: [{ in: 'db.scans.find({ station: \'Lakeside\' }).sort({ at: -1 }).limit(5).explain(\'executionStats\')', out: 'no SORT in the plan' }] }),
      check('One index is enough', async t => t.assert.equal((await t.run('db.scans.getIndexes().map(i => i.name)')).length, 2, 'the number of indexes, with the one that every collection has for _id,')),
    ],
    hints: ['Which field is compared with a value? That one comes first: `station`.', 'After it comes the field you sort by, in the same direction: `at: -1`.', '`db.scans.createIndex({ station: 1, at: -1 })`'],
    takeaway: 'Compare first, then sort. That one rule gets most indexes right.',
  },
  'mongo-guard': {
    mode: 'write', data: { trips: BOATS }, collections: ['passengers'],
    story: 'Elin has 95 points and a free coffee costs 100. She clicks twice, quickly. The till checked her points first and then took them, both times.',
    learn: [
      'Between “look” and “change”, somebody else can change it. So put the condition **into the filter** of the update.',
      '`{ _id: 5, points: { $gte: 100 } }` finds Elin only if she has enough. Otherwise nothing matches, and nothing changes.',
      'The answer tells you which it was: `matchedCount` is 1 or 0. `findOneAndUpdate` gives the document, or `null`.',
    ],
    example: 'db.passengers.findOneAndUpdate(\n  { _id: 6, points: { $gte: 600 } },\n  { $inc: { points: -600 } },\n  { returnDocument: \'after\' }\n)',
    visual: film('passengers', ['_id', 'name', 'points'], docsOf('passengers', [5, 6]), 'docs')
      .step([2], 'Is there a passenger 6 with at least 600 points? Yes, Grace has 640.', both(failing(d => d._id === 6), { hot: ['points'] }))
      .step([3], 'So 600 go off, in the same step. Nobody can get in between.', ({ rows }) => ({ rows: rows.map(d => (d._id === 6 ? { ...d, points: 40 } : d)), off: [5], fresh: [6] }))
      .step([2], 'She clicks again. Now the filter wants 600, and she has 40. Nobody matches, so nothing happens, and the answer is `null`.', { off: [5, 6], hot: ['points'] }).done({ loose: true }),
    task: 'Somebody books 2 seats on trip 107. Take 2 off `seatsLeft`, but only if at least 2 are left, and the `status` is still `scheduled`.',
    starter: 'db.trips.updateOne(\n  { _id: 107 },\n  { $inc: { seatsLeft: -2 } }\n)\n',
    solution: "db.trips.updateOne({ _id: 107, status: 'scheduled', seatsLeft: { $gte: 2 } }, { $inc: { seatsLeft: -2 } })",
    verify: 'db.trips.find().sort({ _id: 1 })',
    also: [
      { trips: [{ _id: 107, status: 'scheduled', seatsLeft: 1 }] },
      { trips: [{ _id: 107, status: 'cancelled', seatsLeft: 30 }] },
      { trips: [{ _id: 107, status: 'scheduled', seatsLeft: 2 }] },
    ],
    rules: [{ test: /^(?![\s\S]*\bfindOne\()/, message: 'This works here. But between `findOne` and `updateOne`, somebody else can take the seats. Put the conditions into the filter of the update.' }],
    hints: ['The change is right already. The filter needs two more conditions.', '`seatsLeft: { $gte: 2 }`', '`{ _id: 107, status: \'scheduled\', seatsLeft: { $gte: 2 } }`'],
    takeaway: 'Condition and change in one command: that’s how you sell the last seat exactly once.',
  },
}

const setup = `const RULES = {
  passengers: {
    required: ['name', 'tier', 'points'],
    properties: {
      name: { bsonType: 'string', minLength: 1 },
      email: { bsonType: ['string', 'null'] },
      tier: { enum: ['standard', 'silver', 'gold'] },
      points: { bsonType: 'int', minimum: 0 },
    },
  },
  trips: {
    required: ['from', 'to', 'status', 'seatsLeft'],
    properties: {
      status: { enum: ['scheduled', 'arrived', 'cancelled'] },
      seatsLeft: { bsonType: 'int', minimum: 0 },
    },
  },
}
const ALREADY_THERE = 48

/** Creates a collection with its rules, or gives the rules to the one that's there. */
async function setRules(db, name, rules) {
  const validator = { $jsonSchema: rules }
  try {
    await db.createCollection(name, { validator })
  } catch (err) {
    if (err.code !== ALREADY_THERE) throw err
    await db.command({ collMod: name, validator })
  }
}

/** Gets the database ready. It can run again at every start. */
async function prepare(db) {
  for (const [name, rules] of Object.entries(RULES)) await setRules(db, name, rules)

  // One account per email. Several people without one are fine.
  await db.collection('passengers').createIndex(
    { email: 1 },
    { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
  )
  // One open booking per passenger and trip.
  await db.collection('bookings').createIndex(
    { tripId: 1, passengerId: 1 },
    { unique: true, partialFilterExpression: { status: 'open' } },
  )
  // For the page of a passenger, and for the search.
  await db.collection('bookings').createIndex({ passengerId: 1, status: 1 })
  await db.collection('trips').createIndex({ from: 1, departsAt: 1 })
}

module.exports = { prepare }
`
const bookings = `const TAKEN = 11000

/** Takes one seat, but only if there is one, and the trip is still on. */
async function takeSeat(db, tripId) {
  return await db.collection('trips').findOneAndUpdate(
    { _id: { $eq: tripId }, status: 'scheduled', seatsLeft: { $gte: 1 } },
    { $inc: { seatsLeft: -1 } },
  )
}

async function giveBackSeat(db, tripId) {
  await db.collection('trips').updateOne({ _id: tripId }, { $inc: { seatsLeft: 1 } })
}

/** Books a trip, and returns the booking. */
async function bookTrip(db, { tripId, passengerId, fareClass }) {
  const passenger = await db.collection('passengers').findOne({ _id: { $eq: passengerId } })
  if (!passenger) throw new Error('There is no such passenger.')

  const trip = await takeSeat(db, tripId)
  if (!trip) throw new Error('This trip is sold out, or not on sale.')

  // From here on, a seat is taken. Whatever goes wrong, it must go back.
  try {
    const fare = trip.fares.find(f => f.class === fareClass)
    if (!fare) throw new Error(\`This trip has no \${fareClass} class.\`)
    const booking = {
      tripId,
      passengerId,
      passengerName: passenger.name,
      class: fareClass,
      price: fare.price,
      status: 'open',
    }
    const { insertedId } = await db.collection('bookings').insertOne(booking)
    return { ...booking, _id: insertedId }
  } catch (err) {
    await giveBackSeat(db, tripId)
    if (err.code === TAKEN) throw new Error('This passenger has already booked this trip.')
    throw err
  }
}

/** Cancels an open booking, and frees the seat. Only the first call does it. */
async function cancelBooking(db, bookingId) {
  const booking = await db.collection('bookings').findOneAndUpdate(
    { _id: { $eq: bookingId }, status: 'open' },
    { $set: { status: 'cancelled' } },
  )
  if (!booking) return false
  await giveBackSeat(db, booking.tripId)
  return true
}

module.exports = { bookTrip, cancelBooking }
`
const before = m5.build.solution['profile.js']
const profile = before
  .replace('const START =', 'const TAKEN = 11000\nconst START =')
  .replace(`  const { insertedId } = await db.collection('passengers').insertOne(passenger)
  return insertedId
}
`, `  try {
    const { insertedId } = await db.collection('passengers').insertOne(passenger)
    return insertedId
  } catch (err) {
    if (err.code === TAKEN) throw new Error('This email is already taken.')
    throw err
  }
}
`)
  .replace(`/** Saves a station once,`, `/** Spends points, and returns what's left. Or null, if there aren't enough. */
async function spendPoints(db, id, points) {
  if (!Number.isInteger(points) || points < 1) {
    throw new Error('Points must be a whole number above 0.')
  }
  const passenger = await db.collection('passengers').findOneAndUpdate(
    { _id: { $eq: id }, points: { $gte: points } },
    { $inc: { points: -points } },
    { returnDocument: 'after' },
  )
  return passenger?.points ?? null
}

/** Saves a station once,`)
  .replace('addPoints, saveFavourite,', 'addPoints, spendPoints, saveFavourite,')

const ready = t => t.call('setup.js prepare').catch(e => { throw new Error(`prepare(db) failed: ${e.message}`) })
const seats = async (t, id) => (await t.one('trips', { _id: id })).seatsLeft
/** What the learner's function answers: 'ok', or the message of its error. */
const outcome = async work => { try { await work(); return 'ok' } catch (e) { if (/^(Reference|Type|Syntax)Error$/.test(e.name)) throw e; return e.message } }
/** An error for people to read, not one straight from the database. */
const inWords = (t, said, when) => t.assert.ok(!/failed validation|E11000/.test(said), `${when}, bookTrip passes on MongoDB’s own error: “${said}”. Let the filter ask for a free seat, and say in plain words why it didn’t work.`)
const saves = async (t, name, doc, message) => { try { await t.insert(name, doc) } catch (e) { throw new Error(`${message} MongoDB said: ${e.message}`) } }
const blocks = async (t, name, doc, message) => { let error; try { await t.insert(name, doc) } catch (e) { error = e } if (!error) throw new Error(message) }
const NEW = { name: 'Jo Marsh', tier: 'standard', points: 0 }
const TRIP = { trainId: 1, from: 'Lakeside', to: 'Mill Lane', status: 'scheduled', seatsLeft: 5, departsAt: new Date('2026-03-09T08:00:00Z'), fares: [{ class: 'standard', price: 12 }] }
const MANY = () => ({ ...appData(), bookings: Array.from({ length: 400 }, (_, i) => ({ _id: `X${i}`, tripId: 1000 + i, passengerId: 100 + (i % 80), passengerName: 'Somebody', class: 'standard', price: 20, status: i % 2 ? 'open' : 'travelled' })), trips: Array.from({ length: 400 }, (_, i) => ({ ...TRIP, _id: i + 1, from: PLACES[i % 8] })) })

const build = {
  ...APP,
  intro: 'Tomorrow the app opens to everyone. Today you make its data safe: rules, unique emails, indexes, and bookings that never sell a seat twice.',
  steps: [
    'In `setup.js`, write `prepare(db)`. The app calls it at every start, so it must work on an empty database, and twice in a row.',
    'It gives `passengers` rules: `name`, `tier` and `points` are required. The name is a text with at least one character, the tier is `standard`, `silver` or `gold`, and the points are a whole number from 0 up. An `email` may be a text or `null`.',
    'And `trips`: `from`, `to`, `status` and `seatsLeft` are required. The status is `scheduled`, `arrived` or `cancelled`, and `seatsLeft` is a whole number from 0 up. If a collection already exists, `createCollection` fails with the code 48. Then use `db.command({ collMod: name, validator })`.',
    'It also creates indexes. Each email exists only once, but many passengers may have none. Each passenger has at most one `open` booking per trip. Finding the open bookings of a passenger is fast, and so is finding the trips from a station.',
    'In `profile.js`, let `signUp` throw an error with the word “taken” when the email exists: the code of MongoDB’s error is 11000. And add `spendPoints(db, id, points)`. It returns what’s left, or `null` if there aren’t enough points or nobody has this id. Don’t forget to export it.',
    'In `bookings.js`, write `bookTrip(db, { tripId, passengerId, fareClass })`. It takes one off `seatsLeft`, and saves a booking with `tripId`, `passengerId`, `passengerName`, `class`, `price` and the `status` `open`. Return the booking, with its `_id`. Throw an error if the trip isn’t `scheduled`, is full, or doesn’t have this class, or if there’s no such passenger.',
    'If the booking can’t be saved after the seat was taken, give the seat back. (A transaction would do that for you, but MongoDB only has them on a server with copies.) The `sales` in a trip come from the ticket machines, so leave them alone.',
    '`cancelBooking(db, bookingId)` sets the status of an open booking to `cancelled`, and frees the seat. It returns `true`, or `false` if there’s no open booking with this id. Two clicks must free only one seat.',
  ],
  adds: {
    'setup.js': 'async function prepare(db) {\n\n}\n\nmodule.exports = { prepare }\n',
    'bookings.js': 'async function bookTrip(db, { tripId, passengerId, fareClass }) {\n\n}\n\nasync function cancelBooking(db, bookingId) {\n\n}\n\nmodule.exports = { bookTrip, cancelBooking }\n',
  },
  solution: { ...m5.build.solution, 'profile.js': profile, 'setup.js': setup, 'bookings.js': bookings },
  checks: [
    ...works(
      check('Bad passengers and trips are refused', async t => {
        await ready(t)
        const { name: _, ...nameless } = NEW
        for (const [doc, what] of [[nameless, 'without a name'], [{ ...NEW, name: '' }, 'with an empty name'], [{ ...NEW, tier: 'platinum' }, 'with the tier “platinum”'], [{ ...NEW, points: -5 }, 'with -5 points'], [{ ...NEW, points: '10' }, 'with a text as points'], [{ ...NEW, email: 12 }, 'with a number as email']]) await blocks(t, 'passengers', { _id: 50, ...doc }, `A passenger ${what} was saved.`)
        const { seatsLeft: __, ...seatless } = TRIP
        for (const [doc, what] of [[seatless, 'without seatsLeft'], [{ ...TRIP, seatsLeft: -1 }, 'with -1 seats left'], [{ ...TRIP, status: 'maybe' }, 'with the status “maybe”']]) await blocks(t, 'trips', { _id: 500, ...doc }, `A trip ${what} was saved.`)
        await saves(t, 'passengers', { _id: 50, ...NEW, email: null }, 'A good passenger was refused.')
        await saves(t, 'trips', { _id: 500, ...TRIP }, 'A good trip was refused.')
      }),
      check('An email can’t be used twice', async t => {
        await ready(t)
        await blocks(t, 'passengers', { _id: 50, ...NEW, email: 'ben@post.example' }, 'Two passengers have ben@post.example now.')
      }),
      check('A booking takes a seat', async t => {
        await ready(t)
        const booking = await t.call('bookings.js bookTrip', { tripId: 109, passengerId: 3, fareClass: 'first' })
        const { _id, ...saved } = (await t.all('bookings', { tripId: 109, passengerId: 3 }))[0] ?? {}
        t.assert.equal(saved, { tripId: 109, passengerId: 3, passengerName: 'Chiara Romano', class: 'first', price: 95, status: 'open' }, 'the saved booking')
        t.assert.equal(booking, { _id, ...saved }, 'what bookTrip returns')
        t.assert.equal(await seats(t, 109), 39, 'the seats left on trip 109, which had 40,')
      }),
      check('Cancelling frees the seat', async t => {
        await ready(t)
        t.assert.equal(await t.call('bookings.js cancelBooking', 'B1'), true, 'what cancelBooking returns')
        t.assert.equal([(await t.one('bookings', { _id: 'B1' })).status, await seats(t, 107)], ['cancelled', 3], 'the status of the booking, and the seats left on trip 107, which had 2')
      }),
      check('Points can be spent', async t => {
        await ready(t)
        t.assert.equal(await t.call('profile.js spendPoints', 2, 300), 10, 'spendPoints(db, 2, 300), for somebody with 310 points,')
      }),
      check('Every search has its index', async t => {
        await ready(t)
        for (const [name, filter, most] of [['bookings', { passengerId: 101, status: 'open' }, 5], ['trips', { status: 'scheduled', from: 'Lakeside' }, 50]]) {
          const { executionStats: { totalDocsExamined: read, nReturned } } = await t.db.collection(name).find(filter).explain('executionStats')
          t.assert.ok(read <= most, `To find ${nReturned} ${name} with ${JSON.stringify(filter)}, MongoDB reads ${read} documents. It needs an index that starts with ${name === 'trips' ? 'from' : 'passengerId'}.`)
        }
      }, { data: MANY }),
    ),
    ...careful(
      check('prepare can run again', async t => {
        await ready(t)
        await t.call('setup.js prepare').catch(e => { throw new Error(`The second prepare(db) failed: ${e.message}`) })
        t.assert.equal((await t.all('passengers')).length, 7, 'the number of passengers afterwards')
      }),
      on(NOTHING, check('It also works on an empty database', async t => {
        await ready(t)
        await blocks(t, 'passengers', { _id: 1, ...NEW, points: -5 }, 'A passenger with -5 points was saved.')
        await saves(t, 'passengers', { _id: 1, ...NEW }, 'A good passenger was refused.')
      })),
      check('Many passengers can be without an email', async t => {
        await ready(t)
        for (const doc of [{ _id: 50, ...NEW }, { _id: 51, ...NEW }, { _id: 52, ...NEW, email: null }, { _id: 53, ...NEW, email: null }]) await saves(t, 'passengers', doc, 'Another passenger without an email was refused.')
      }),
      check('signUp says that an email is taken', async t => {
        await ready(t)
        const said = await outcome(() => t.call('profile.js signUp', { name: 'Ben Again', email: 'Ben@post.example' }))
        t.assert.ok(/taken/i.test(said), said === 'ok' ? 'signUp accepted an email that somebody else has.' : `The message should say that the email is taken, but it says “${said}”`)
      }),
      check('The last seat is sold once', async t => {
        await ready(t)
        const results = await Promise.all([1, 2, 3, 4, 5].map(passengerId => outcome(() => t.call('bookings.js bookTrip', { tripId: 108, passengerId, fareClass: 'standard' }))))
        t.assert.equal([results.filter(r => r === 'ok').length, await seats(t, 108), (await t.all('bookings', { tripId: 108 })).length], [1, 0, 1], 'the successful calls, the seats left and the bookings, after five people wanted the one seat on trip 108 at once')
        results.forEach(said => inWords(t, said, 'When the last seat has just gone'))
      }),
      check('A booking that fails gives its seat back', async t => {
        await ready(t)
        for (const [order, why] of [[{ tripId: 107, passengerId: 1, fareClass: 'standard' }, 'passenger 1 has already booked trip 107'], [{ tripId: 107, passengerId: 3, fareClass: 'sleeper' }, 'trip 107 has no sleeper class'], [{ tripId: 107, passengerId: 99, fareClass: 'standard' }, 'there’s no passenger 99']]) {
          t.assert.ok(await outcome(() => t.call('bookings.js bookTrip', order)) !== 'ok', `bookTrip should throw an error, because ${why}.`)
          t.assert.equal([await seats(t, 107), (await t.all('bookings', { tripId: 107 })).length], [2, 2], `the seats left and the bookings of trip 107, after a booking failed because ${why},`)
        }
      }),
      check('Only trips on sale can be booked', async t => {
        await ready(t)
        for (const [tripId, why] of [[106, 'was cancelled'], [102, 'has arrived'], [110, 'is full'], [999, 'doesn’t exist']]) {
          const said = await outcome(() => t.call('bookings.js bookTrip', { tripId, passengerId: 3, fareClass: 'standard' }))
          t.assert.ok(said !== 'ok', `Trip ${tripId} ${why}, but bookTrip sold a seat on it.`)
          inWords(t, said, `Trip ${tripId} ${why}. For this`)
        }
        t.assert.equal([await seats(t, 106), await seats(t, 102), await seats(t, 110), (await t.all('bookings')).length], [50, 4, 0, 7], 'the seats left on trips 106, 102 and 110, and the number of bookings')
      }),
      check('Two clicks free one seat', async t => {
        await ready(t)
        const results = await Promise.all(['B1', 'B1', 'B1', 'B3', 'nothing'].map(id => t.call('bookings.js cancelBooking', id)))
        t.assert.equal([results.filter(Boolean).length, await seats(t, 107), (await t.one('bookings', { _id: 'B3' })).status], [1, 3, 'travelled'], 'the calls that returned true, the seats left on trip 107, and the status of the old booking B3')
      }),
      check('Nobody spends more than they have', async t => {
        await ready(t)
        t.assert.equal([await t.call('profile.js spendPoints', 5, 96), await t.call('profile.js spendPoints', 99, 1)], [null, null], 'spending 96 of 95 points, and the points of somebody who doesn’t exist')
        const results = await Promise.all(Array.from({ length: 5 }, () => t.call('profile.js spendPoints', 5, 40)))
        t.assert.equal([results.filter(r => r !== null).length, (await t.one('passengers', { _id: 5 })).points], [2, 15], 'the successful calls and the points left, after spending 40 of 95 points five times at once')
      }),
      refuses('Odd amounts are refused', 'profile.js spendPoints', [[2, -50], [2, 0], [2, 1.5], [2, '10']], undefined, async t => t.assert.equal((await t.one('passengers', { _id: 2 })).points, 310, 'the points afterwards')),
      on(appWith({ passengers: { 2: { name: 'Ben Whitlock' } } }), check('Everything from before still works', async t => {
        await ready(t)
        t.assert.equal(await t.call('profile.js addPoints', 2, 5), 315, 'addPoints(db, 2, 5)')
        t.assert.equal(await t.call('profile.js saveFavourite', 2, 'Lakeside'), ['Lakeside'], 'saveFavourite(db, 2, "Lakeside")')
        const id = await t.call('profile.js signUp', { name: 'Jo Marsh', email: 'jo@post.example' })
        t.assert.equal((await t.one('passengers', { email: 'jo@post.example' }))?._id, id, 'the _id that signUp returns')
      })),
    ),
    ...CLEAN(
      ['Rules and indexes have one home', (code, files) => Object.entries(files).every(([name, text]) => name === 'setup.js' || !/createIndex|createCollection|collMod/.test(text)), 'Keep everything that prepares the database in `setup.js`. Then there’s one place to look.'],
      ['Codes have names', (code, files) => /const [A-Z_]+ = 11000/.test(files['bookings.js'] ?? '') && /const [A-Z_]+ = 11000/.test(files['profile.js'] ?? ''), 'What is 11000? Give it a name at the top of the file: `const TAKEN = 11000`. And check the code of an error, not its text.'],
    ),
  ],
  hints: [
    'For `prepare`, write a helper `setRules(db, name, rules)`. It tries `db.createCollection(name, { validator: { $jsonSchema: rules } })`, and in the `catch`, if `err.code` is 48, runs `db.command({ collMod: name, validator: { $jsonSchema: rules } })`. `createIndex` can run twice without any trouble.',
    'The two unique indexes are partial: `partialFilterExpression: { email: { $type: \'string\' } }` for passengers, and `partialFilterExpression: { status: \'open\' }` on `{ tripId: 1, passengerId: 1 }` for bookings. The other two are plain: `{ passengerId: 1, status: 1 }` and `{ from: 1, departsAt: 1 }`.',
    'In `bookTrip`, find the passenger first. Then take the seat with a `findOneAndUpdate` whose filter wants `status: \'scheduled\'` and `seatsLeft: { $gte: 1 }`. Everything after that goes into `try`, and the `catch` adds the seat again before it throws. In `cancelBooking`, the filter wants `status: \'open\'`, so only one click can win.',
  ],
  takeaway: 'That’s a data layer you can build a real app on. It keeps out nonsense, survives a crowd, and never sells the same seat twice. Put it on GitHub: you’ve earned it.',
}

const PARKING = [{ _id: 1, plate: 'AB 12', level: 1 }, { _id: 2, plate: 'CD 34', level: 1 }, { _id: 3, level: 2 }, { _id: 4, level: 2 }]
const TAPS = () => ({ taps: Array.from({ length: 1500 }, (_, i) => ({ _id: i + 1, card: `C${(i * 7919) % 300}`, day: Math.floor(i / 100) })) })
const CARD = "(() => { const e = db.taps.find({ card: 'C42' }).sort({ day: -1 }).limit(1).explain('executionStats'); return { read: e.executionStats.totalDocsExamined, sorts: JSON.stringify(e.queryPlanner.winningPlan).includes('SORT') } })()"
const SHELF = [{ _id: 1, what: 'Umbrella', left: 3 }, { _id: 2, what: 'Map', left: 1 }]

const test = {
  questions: [
    ask('What does a validator do?', ['It refuses documents that break its rules', 'It repairs documents', 'It deletes bad documents', 'It warns you in the log'], 'Whoever writes the document, and from whichever app, gets an error.'),
    ask('You add a validator to a collection that already has bad documents. What happens to those?', ['They stay, until somebody changes them', 'They’re deleted', 'The command fails', 'They’re corrected'], 'The rules count from the next change. So look for old mistakes yourself.'),
    ask('`properties: { stars: { bsonType: \'int\' } }`, and nothing in `required`. Is a document without `stars` allowed?', ['Yes', 'No', 'Only if it’s empty', 'Only with `stars: null`'], '`properties` says what a field looks like if it’s there. `required` says that it must be.'),
    ask('A unique index on `email`. How many documents may have no email?', ['One', 'As many as you like', 'None', 'Two'], 'A missing field counts as `null`, and `null` may appear once. A partial index solves it.'),
    ask('What does the error code `11000` tell you?', ['A unique index already has this value', 'The document is too large', 'The server is busy', 'The filter found nothing'], 'Check the code, not the text of the message. Texts change between versions.'),
    ask('Two people sign up with the same email at the same moment. What protects you?', ['A unique index', 'A `findOne` before the `insertOne`', 'A validator', '`await`'], 'Both can look, find nothing, and then insert. Only the index can’t be outrun.'),
    ask('What does `COLLSCAN` in a plan mean?', ['MongoDB reads every document of the collection', 'It uses an index', 'It scans several collections', 'It’s collecting the results'], 'With 20 documents, that’s fine. With 20 million, it isn’t.'),
    ask('Which index is best for this?', ['`{ from: 1, departsAt: 1 }`', '`{ departsAt: 1, from: 1 }`', '`{ departsAt: 1 }`', '`{ to: 1 }`'], 'First the field you compare, then the one you sort by.', "db.trips.find({ from: 'Lakeside' })\n  .sort({ departsAt: 1 })"),
    ask('Why not simply create an index on every field?', ['Each one takes space, and slows down every write', 'MongoDB allows only one', 'Reading gets slower', 'Indexes make documents bigger'], 'Every insert has to update all of them. Make the ones your searches need.'),
    ask('What’s wrong with this?', ['Somebody else can spend the points between the two lines', '`$inc` can’t take points away', '`findOne` is too slow', 'Nothing'], 'Put the condition into the filter of the update: `{ _id: id, points: { $gte: 100 } }`.', "const p = await passengers.findOne({ _id: id })\nif (p.points >= 100)\n  await passengers.updateOne({ _id: id }, { $inc: { points: -100 } })"),
    ask('An `updateOne` returns `matchedCount: 0`. What happened?', ['No document fitted the filter, so nothing changed', 'The update failed with an error', 'The document already had this value', 'The collection was deleted'], 'With a guard in the filter, that means “not allowed right now”. Your code should check it.'),
  ],
  tasks: [
    {
      name: 'One car, one place', data: { parking: PARKING },
      task: 'No two documents in `parking` may have the same `plate`. Empty places have no plate, and there may be many of them.',
      starter: 'db.parking.createIndex(\n  \n)\n',
      solution: "db.parking.createIndex({ plate: 1 }, { unique: true, partialFilterExpression: { plate: { $type: 'string' } } })",
      tests: [
        check('The same plate is refused', async t => { await t.refuses("db.parking.insertOne({ _id: 5, plate: 'AB 12', level: 3 })", 'The car AB 12 is parked twice now.') }),
        check('Another plate is fine', async t => { await t.accepts("db.parking.insertOne({ _id: 5, plate: 'EF 56', level: 3 })", 'A new car was refused.') }),
        check('There can be many empty places', async t => { await t.accepts('db.parking.insertMany([{ _id: 5, level: 3 }, { _id: 6, level: 3 }])', 'Another empty place was refused.') }),
      ],
    },
    {
      name: 'Rules for the canteen', data: { menu: [{ _id: 1, dish: 'Soup', price: 4 }] },
      task: 'Create a collection `dishes` with rules. `dish` and `price` are required. The `dish` is a string, and the `price` is a `number` from 0 up. If there’s a `size`, it must be `small` or `large`.',
      starter: "db.createCollection('dishes', {\n  \n})\n",
      solution: "db.createCollection('dishes', { validator: { $jsonSchema: { required: ['dish', 'price'], properties: { dish: { bsonType: 'string' }, price: { bsonType: 'number', minimum: 0 }, size: { enum: ['small', 'large'] } } } } })",
      tests: [
        check('Good dishes are saved', async t => { await t.accepts("db.dishes.insertMany([{ dish: 'Soup', price: 4.5 }, { dish: 'Water', price: 0, size: 'large' }])", 'A good dish was refused.') }),
        check('Nothing is missing', async t => { await t.refuses("db.dishes.insertOne({ dish: 'Soup' })", 'A dish without a price was saved.'); await t.refuses('db.dishes.insertOne({ price: 4 })', 'A price without a dish was saved.') }),
        check('Odd values are refused', async t => { await t.refuses("db.dishes.insertOne({ dish: 'Soup', price: -1 })", 'A dish for -1 was saved.'); await t.refuses("db.dishes.insertOne({ dish: 'Soup', price: '4' })", 'A dish with a text as price was saved.'); await t.refuses("db.dishes.insertOne({ dish: 'Soup', price: 4, size: 'huge' })", 'A huge soup was saved.') }),
      ],
    },
    {
      name: 'The last tap', data: TAPS,
      task: 'The gates run `db.taps.find({ card: \'C42\' }).sort({ day: -1 }).limit(1)` all day. Create one index, so that MongoDB reads only 1 document for it, and doesn’t sort.',
      starter: 'db.taps.createIndex(\n  \n)\n',
      solution: 'db.taps.createIndex({ card: 1, day: -1 })',
      tests: [
        check('Only 1 document is read', async t => { const { read } = await t.run(CARD); t.assert.ok(read === 1, `MongoDB reads ${read} documents to find the last tap.`) }),
        check('Nothing has to be sorted', async t => { const { sorts } = await t.run(CARD); t.assert.ok(!sorts, 'The plan has a SORT. The order should be ready in the index.') }),
        check('It’s one index', async t => t.assert.equal((await t.run('db.taps.getIndexes().map(i => i.name)')).length, 2, 'the number of indexes, with the one for _id,')),
      ],
    },
    {
      name: 'The last map', data: { shelf: SHELF },
      task: 'Sell one `Map` from the `shelf`: take 1 off its `left`, but only if there’s at least 1. Do it in a single command.',
      starter: 'db.shelf.updateOne(\n  \n)\n',
      solution: "db.shelf.updateOne({ what: 'Map', left: { $gte: 1 } }, { $inc: { left: -1 } })",
      verify: 'db.shelf.find().sort({ _id: 1 })',
      also: [{ shelf: [{ _id: 1, what: 'Map', left: 0 }] }, { shelf: [{ _id: 1, what: 'Map', left: 9 }, { _id: 2, what: 'Umbrella', left: 0 }] }],
    },
  ],
}

export default { lessons, build, test }
