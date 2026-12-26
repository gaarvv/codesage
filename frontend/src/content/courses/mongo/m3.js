// Module 3: change documents, one safe step at a time.
import { ask, careful, works } from '../../checks.js'
import { both, failing, film, keep } from '../../film.js'
import m2 from './m2.js'
import { APP, appData, appWith, calls, check, CLEAN, keyed, on, refuses } from './parts.js'

const RIDERS = [
  { _id: 1, name: 'Amara', favourites: ['Harbour Gate', 'Lakeside'], muted: ['Heron', 'Wren'], recent: ['Calder Bridge', 'Westry Park', 'Lakeside'] },
  { _id: 2, name: 'Ben', favourites: ['Lakeside'], muted: ['Wren'], recent: ['Mill Lane', 'Abbey Fields'] },
]
const VISITS = [
  { _id: 1, station: 'Lakeside', day: 4, views: 12, goal: 50 },
  { _id: 2, station: 'Mill Lane', day: 3, views: 7, goal: 80 },
]
const FORGET = {
  passengers: [{ _id: 1, name: 'Amara Osei' }, { _id: 2, name: 'Ben Whitlock' }],
  searches: [{ _id: 1, passengerId: 2, text: 'cheap tickets', day: 2 }, { _id: 2, passengerId: 1, text: 'lake', day: 3 }, { _id: 3, passengerId: 2, text: 'is it windy', day: 6 }, { _id: 4, passengerId: 1, text: 'tuba allowed', day: 8 }],
  bookings: [{ _id: 1, passengerId: 2, name: 'Ben Whitlock', tripId: 101, price: 38 }, { _id: 2, passengerId: 1, name: 'Amara Osei', tripId: 101, price: 84 }, { _id: 3, passengerId: 2, name: 'Ben Whitlock', tripId: 104, price: 9 }],
}
const change = (id, how) => ({ rows }) => ({ rows: rows.map(d => (d._id === id ? { ...d, ...how } : d)), fresh: [id] })

const lessons = {
  'mongo-push': {
    mode: 'write', data: { riders: RIDERS },
    story: 'People tap the heart next to a station. Some tap it five times, and now their list says Lakeside, Lakeside, Lakeside.',
    learn: [
      '`$addToSet: { favourites: \'Lakeside\' }` adds an item only if it isn’t in the list yet.',
      '`$pull: { muted: \'Wren\' }` takes out every item with this value.',
      '`$push` can also trim the list: `$push: { recent: { $each: [\'Lakeside\'], $slice: -5 } }` adds one, then keeps the last 5.',
      'Trim lists that grow with every click. One document can hold 16 megabytes at most, and it gets slow long before that.',
    ],
    example: "db.riders.updateOne(\n  { _id: 2 },\n  {\n    $addToSet: { favourites: 'Lakeside' },\n    $pull: { muted: 'Wren' },\n    $push: { recent: { $each: ['Calder Bridge'], $slice: -2 } }\n  }\n)",
    visual: film('riders', ['favourites', 'muted', 'recent'], keyed(RIDERS.slice(1)), 'docs')
      .step([2], 'This is Ben, with his three lists.')
      .step([4], '`$addToSet` looks first. Lakeside is there already, so nothing happens.', { hot: ['favourites'] })
      .step([5], '`$pull` takes Wren out.', both(change(2, { muted: [] }), { hot: ['muted'] }))
      .step([6], '`$push` puts Calder Bridge at the end…', both(change(2, { recent: ['Mill Lane', 'Abbey Fields', 'Calder Bridge'] }), { hot: ['recent'] }))
      .step([6], '…and `$slice: -2` keeps the last two. Mill Lane drops out.', both(change(2, { recent: ['Abbey Fields', 'Calder Bridge'] }), { hot: ['recent'] })).done({ check: 'db.riders.find({ _id: 2 })' }),
    task: 'For the rider with `_id` 1: put `Lakeside` into `favourites`, but never twice. Take `Heron` out of `muted`. Add `Mill Lane` to the end of `recent`, and keep only the last 3.',
    starter: 'db.riders.updateOne(\n  { _id: 1 },\n  {\n    \n  }\n)\n',
    solution: "db.riders.updateOne({ _id: 1 }, { $addToSet: { favourites: 'Lakeside' }, $pull: { muted: 'Heron' }, $push: { recent: { $each: ['Mill Lane'], $slice: -3 } } })",
    verify: 'db.riders.find().sort({ _id: 1 })',
    also: [{ riders: [{ _id: 1, name: 'Amara', favourites: [], muted: ['Heron', 'Swift', 'Heron'], recent: ['Lakeside'] }] }],
    hints: ['Three operators, one after the other, with commas between them: `$addToSet`, `$pull` and `$push`.', '`$addToSet: { favourites: \'Lakeside\' }` and `$pull: { muted: \'Heron\' }`', '`$push: { recent: { $each: [\'Mill Lane\'], $slice: -3 } }`'],
    takeaway: 'The database changes the list itself. You never have to fetch it, edit it and send it back, and two taps at once can’t get in each other’s way.',
  },
  'mongo-upsert': {
    mode: 'write', data: { visits: VISITS },
    story: 'How often is each station page opened? There’s one document per station and day. But who creates the first one each morning?',
    learn: [
      'With `{ upsert: true }` as the third part, an update that finds nothing **inserts** a document instead.',
      'The new document gets the fields from your filter, and then your change. `$inc` starts from 0.',
      '`$setOnInsert: { … }` counts only when the document is new. An old one keeps its value.',
    ],
    example: "db.visits.updateOne(\n  { station: 'Lakeside', day: 5 },\n  { $inc: { views: 1 }, $setOnInsert: { goal: 60 } },\n  { upsert: true }\n)",
    visual: film('visits', ['station', 'day', 'views', 'goal'], keyed(VISITS), 'docs')
      .step([2], 'Is there a document for Lakeside on day 5? No, only one for day 4.', { off: [1, 2], hot: ['station', 'day'] })
      .step([4], 'Without `upsert`, that would be the end. With it, a new document starts from the filter.', ({ rows }) => ({ rows: [...rows, { key: 9, station: 'Lakeside', day: 5 }], fresh: [9] }))
      .step([3], '`$inc` starts at 0, so there’s 1 view.', ({ rows }) => ({ rows: rows.map(d => (d.key === 9 ? { ...d, views: 1 } : d)), fresh: [9], hot: ['views'] }))
      .step([3], 'It’s new, so `$setOnInsert` counts too. The next visit will only add 1 to `views`.', ({ rows }) => ({ rows: rows.map(d => (d.key === 9 ? { ...d, goal: 60 } : d)), fresh: [9], hot: ['goal'] })).done({ check: 'db.visits.find({}, { _id: 0 })' }),
    task: 'Count one visit to `Mill Lane` on day 4: add 1 to `views`. If that document doesn’t exist yet, create it, with a `goal` of 50.',
    starter: "db.visits.updateOne(\n  { station: 'Mill Lane', day: 4 },\n  {  }\n)\n",
    solution: "db.visits.updateOne({ station: 'Mill Lane', day: 4 }, { $inc: { views: 1 }, $setOnInsert: { goal: 50 } }, { upsert: true })",
    verify: 'db.visits.find({}, { _id: 0 }).sort({ station: 1, day: 1 })',
    also: [{ visits: [{ _id: 1, station: 'Mill Lane', day: 4, views: 9, goal: 90 }] }],
    hints: ['The change needs two operators: `$inc` for the visit, and `$setOnInsert` for the goal.', '`{ $inc: { views: 1 }, $setOnInsert: { goal: 50 } }`', 'After the change comes a third part: `{ upsert: true }`.'],
    takeaway: 'One command for “add to it, or create it”. No need to look first, so nobody can slip in between.',
  },
  'mongo-delete': {
    mode: 'write', data: FORGET,
    story: 'Ben is moving to an island without trains, and wants the app to forget him. The accountants still need to know which tickets were sold.',
    learn: [
      '`deleteOne(filter)` removes the first match, and `deleteMany(filter)` all of them. The answer says how many: `{ deletedCount: 3 }`.',
      '**`deleteMany({})` removes everything.** So run the filter with `find` first, and look at what you’re about to lose.',
      '`$unset: { name: \'\' }` takes a field out of a document. The rest stays.',
      'Nothing is connected by itself. If you delete a passenger, their other documents stay until you deal with them.',
    ],
    example: 'db.searches.deleteMany({\n  day: { $lt: 5 }\n})',
    visual: film('searches', ['passengerId', 'text', 'day'], keyed(FORGET.searches), 'docs')
      .step([1], 'Nobody needs old searches. `deleteMany` takes a filter, just like `find`.')
      .step([2], 'Two of them are from before day 5.', both(failing(d => d.day < 5), { hot: ['day'] }))
      .step([1, 3], 'They’re gone. There’s no undo.', keep(d => d.day >= 5)).done({ check: 'db.searches.find()' }),
    task: 'Forget the passenger with `_id` 2. Delete all their `searches`. Keep their `bookings`, but `$unset` the fields `passengerId` and `name` there. Then delete the passenger.',
    starter: '// 1. Their searches\n\n// 2. Their bookings: updateMany with $unset\n\n// 3. The passenger\n\n',
    solution: "db.searches.deleteMany({ passengerId: 2 })\ndb.bookings.updateMany({ passengerId: 2 }, { $unset: { passengerId: '', name: '' } })\ndb.passengers.deleteOne({ _id: 2 })",
    verify: '({ passengers: db.passengers.find().sort({ _id: 1 }).toArray(), searches: db.searches.find().sort({ _id: 1 }).toArray(), bookings: db.bookings.find().sort({ _id: 1 }).toArray() })',
    hints: ['In `searches` and `bookings`, the filter is `{ passengerId: 2 }`. In `passengers` it’s `{ _id: 2 }`.', '`db.bookings.updateMany({ passengerId: 2 }, { $unset: { passengerId: \'\', name: \'\' } })`', '`db.searches.deleteMany({ passengerId: 2 })` and `db.passengers.deleteOne({ _id: 2 })`'],
    takeaway: 'Delete the person last. If something breaks halfway, you still know whom you were forgetting, and can simply start again.',
  },
}

const profile = `const START = { tier: 'standard', points: 0, favourites: [] }

/** Saves a new passenger, and returns the _id. Only the fields we know are used. */
async function signUp(db, { name, email, home, interests } = {}) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error('A passenger needs a name.')
  }
  if (typeof email !== 'string' || !email.includes('@')) {
    throw new Error('That is not an email address.')
  }
  const passenger = {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    ...START,
    interests: interests ?? [],
  }
  if (home) passenger.home = home
  const { insertedId } = await db.collection('passengers').insertOne(passenger)
  return insertedId
}

/** Changes one passenger, and returns them as they are now. Or null. */
async function change(db, id, how) {
  return await db.collection('passengers')
    .findOneAndUpdate({ _id: { $eq: id } }, how, { returnDocument: 'after' })
}

/** Adds points, and returns the new total. */
async function addPoints(db, id, points) {
  if (!Number.isInteger(points) || points < 1) {
    throw new Error('Points must be a whole number above 0.')
  }
  const passenger = await change(db, id, { $inc: { points } })
  return passenger?.points ?? null
}

/** Saves a station once, however often it's tapped. */
async function saveFavourite(db, id, station) {
  const passenger = await change(db, id, { $addToSet: { favourites: station } })
  return passenger?.favourites ?? null
}

async function removeFavourite(db, id, station) {
  const passenger = await change(db, id, { $pull: { favourites: station } })
  return passenger && (passenger.favourites ?? [])
}

/** Forgets a passenger. Their bookings stay, without the person. */
async function closeAccount(db, id) {
  await db.collection('bookings').updateMany(
    { passengerId: { $eq: id } },
    { $unset: { passengerId: '', passengerName: '' } },
  )
  const { deletedCount } = await db.collection('passengers').deleteOne({ _id: { $eq: id } })
  return deletedCount === 1
}

module.exports = { signUp, addPoints, saveFavourite, removeFavourite, closeAccount }
`
const visits = `/** Counts a visit to a page, and returns how many there are now. */
async function countVisit(db, page) {
  const visit = await db.collection('visits').findOneAndUpdate(
    { _id: { $eq: page } },
    { $inc: { views: 1 } },
    { upsert: true, returnDocument: 'after' },
  )
  return visit.views
}

module.exports = { countVisit }
`
const JO = { name: 'Jo Marsh', email: 'jo@post.example' }

const build = {
  ...APP,
  intro: 'So far, your app only reads. Now it learns to write: new passengers, points, hearts and goodbyes. Many people do that at the same moment, so every change must be a single step.',
  steps: [
    'In `profile.js`, write `signUp(db, { name, email, home, interests })`. It saves a passenger and returns the new `_id`, which `insertOne` gives you as `insertedId`. Everyone starts with the `tier` `standard`, 0 `points` and an empty list of `favourites`. `interests` is an empty list if nobody gives one. Trim the name, and save the email in small letters.',
    'Without a `name`, or with an `email` that has no `@`, throw an error. If there’s no `home`, leave the field out. And save only these fields: whoever sends `tier: \'gold\'` still starts as `standard`.',
    '`addPoints(db, id, points)` adds the points and returns the new total. Refuse anything that isn’t a whole number above 0.',
    '`findOneAndUpdate(filter, change, { returnDocument: \'after\' })` changes a document and gives it back in the same step. Without `returnDocument`, you’d get it as it was before.',
    '`saveFavourite(db, id, station)` and `removeFavourite(db, id, station)` return the list as it is now. A station is never in there twice.',
    '`closeAccount(db, id)` forgets a passenger. Their `bookings` stay, but without `passengerId` and `passengerName`. It returns `true`, or `false` if there was nobody with this id.',
    'In `visits.js`, `countVisit(db, page)` adds 1 to the `views` of that page and returns the new number. Use the page as the `_id`. An `_id` is always unique, so there can only ever be one document per page.',
    'If there’s nobody with the id, `addPoints`, `saveFavourite` and `removeFavourite` return `null`.',
  ],
  adds: {
    'profile.js': 'async function signUp(db, { name, email, home, interests } = {}) {\n\n}\n\nasync function addPoints(db, id, points) {\n\n}\n\nasync function saveFavourite(db, id, station) {\n\n}\n\nasync function removeFavourite(db, id, station) {\n\n}\n\nasync function closeAccount(db, id) {\n\n}\n\nmodule.exports = { signUp, addPoints, saveFavourite, removeFavourite, closeAccount }\n',
    'visits.js': 'async function countVisit(db, page) {\n\n}\n\nmodule.exports = { countVisit }\n',
  },
  solution: { ...m2.build.solution, 'profile.js': profile, 'visits.js': visits },
  checks: [
    ...works(
      check('A new passenger is saved', async t => {
        const id = await t.call('profile.js signUp', { ...JO, home: { city: 'Westry', zone: 2 }, interests: ['cafe'] })
        const { _id, ...saved } = await t.one('passengers', { name: 'Jo Marsh' }) ?? {}
        t.assert.ok(_id !== undefined, 'After signUp, there’s no passenger called Jo Marsh in the collection.')
        t.assert.equal(saved, { ...JO, tier: 'standard', points: 0, favourites: [], interests: ['cafe'], home: { city: 'Westry', zone: 2 } }, 'the new passenger')
        t.assert.equal(id, _id, 'what signUp returns')
      }),
      calls('Points are added, and the total comes back', 'profile.js addPoints', [[2, 40], 350], [[2, 10], 360]),
      calls('A favourite is saved, but never twice', 'profile.js saveFavourite', [[1, 'Lakeside'], ['Harbour Gate', 'Lakeside']], [[1, 'Lakeside'], ['Harbour Gate', 'Lakeside']]),
      calls('A favourite can be removed', 'profile.js removeFavourite', [[3, 'Lakeside'], ['Harbour Gate']], [[3, 'Mill Lane'], ['Harbour Gate']]),
      check('Closing an account forgets the person, but not the sale', async t => {
        t.assert.equal(await t.call('profile.js closeAccount', 1), true, 'what closeAccount returns')
        t.assert.equal(await t.one('passengers', { _id: 1 }), null, 'the passenger')
        const mine = appData().bookings.filter(b => b.passengerId === 1).map(({ passengerId: _, passengerName: __, ...rest }) => rest)
        t.assert.equal(await t.all('bookings', { _id: { $in: mine.map(b => b._id) } }), mine, 'their bookings')
      }),
      check('Visits are counted from 1', async t => {
        t.assert.equal(await t.call('visits.js countVisit', 'home'), 1, 'countVisit(db, "home")')
        t.assert.equal(await t.call('visits.js countVisit', 'home'), 2, 'the second countVisit(db, "home")')
        t.assert.equal(await t.call('visits.js countVisit', 'trips'), 1, 'countVisit(db, "trips")')
      }),
    ),
    ...careful(
      check('Nobody can sign up as gold', async t => {
        await t.call('profile.js signUp', { ...JO, tier: 'gold', points: 99999, admin: true })
        const { _id, ...saved } = await t.one('passengers', { email: JO.email }) ?? {}
        t.assert.equal(saved, { ...JO, tier: 'standard', points: 0, favourites: [], interests: [] }, 'a passenger who sent tier, points and admin, but no home')
      }),
      check('Names and emails are tidied up', async t => {
        await t.call('profile.js signUp', { name: '  Jo Marsh ', email: ' Jo@Post.example ' })
        const saved = (await t.all('passengers')).find(p => !appData().passengers.some(a => a._id === p._id)) ?? {}
        t.assert.equal({ name: saved.name, email: saved.email }, JO, 'the saved name and email')
      }),
      refuses('A passenger without a name or email is refused', 'profile.js signUp', [[{ email: JO.email }], [{ name: '   ', email: JO.email }], [{ name: 'Jo Marsh' }], [{ name: 'Jo Marsh', email: 'jo.example' }]], undefined, async t => t.assert.equal((await t.all('passengers')).length, appData().passengers.length, 'the number of passengers afterwards')),
      refuses('Odd points are refused', 'profile.js addPoints', [[2, -5], [2, 0], [2, 1.5], [2, '10'], [2, undefined]], undefined, async t => t.assert.equal((await t.one('passengers', { _id: 2 })).points, 310, 'the points afterwards')),
      check('Twenty changes at once all count', async t => {
        await Promise.all(Array.from({ length: 20 }, () => t.call('profile.js addPoints', 5, 1)))
        t.assert.equal((await t.one('passengers', { _id: 5 })).points, 115, 'the points of passenger 5 after adding 1 twenty times at once, to 95,')
        await Promise.all(Array.from({ length: 20 }, () => t.call('visits.js countVisit', 'home')))
        t.assert.equal(await t.all('visits'), [{ _id: 'home', views: 20 }], 'the visits after 20 at once')
      }),
      check('An unknown id changes nothing', async t => {
        t.assert.equal(await t.call('profile.js addPoints', 99, 10), null, 'addPoints(db, 99, 10)')
        t.assert.equal(await t.call('profile.js saveFavourite', 99, 'Lakeside'), null, 'saveFavourite(db, 99, "Lakeside")')
        t.assert.equal(await t.call('profile.js removeFavourite', 99, 'Lakeside'), null, 'removeFavourite(db, 99, "Lakeside")')
        t.assert.equal(await t.call('profile.js closeAccount', 99), false, 'closeAccount(db, 99)')
        t.assert.equal((await t.all('passengers')).length, appData().passengers.length, 'the number of passengers afterwards')
      }),
      check('An id that is really a filter changes nobody', async t => {
        await t.call('profile.js closeAccount', { $ne: null }).catch(() => {})
        t.assert.equal([(await t.all('passengers')).length, (await t.all('bookings', { passengerName: { $exists: true } })).length], [appData().passengers.length, appData().bookings.length], 'the passengers and the bookings with a name, after closeAccount(db, { $ne: null })')
      }),
      on(appWith({ passengers: { 6: { favourites: undefined } } }), check('A passenger without a list gets one', async t => {
        t.assert.equal(await t.call('profile.js removeFavourite', 6, 'Lakeside'), [], 'removeFavourite for somebody without favourites')
        t.assert.equal(await t.call('profile.js saveFavourite', 6, 'Lakeside'), ['Lakeside'], 'saveFavourite for somebody without favourites')
      })),
    ),
    ...CLEAN(
      ['What everyone starts with has a name', (code, files) => /const [A-Z][A-Z_]+ = \{/.test(files['profile.js'] ?? ''), 'Put what everyone starts with at the top: `const START = { tier: \'standard\', points: 0, favourites: [] }`. Then it’s easy to find and to change.'],
      ['The shared step is written once', (code, files) => (files['profile.js']?.match(/findOneAndUpdate\(/g) ?? []).length <= 2, 'Three functions change a passenger and want the result. Write that `findOneAndUpdate` once, in a small function of its own, like `change(db, id, how)`.'],
    ),
  ],
  hints: [
    'In `signUp`, build the passenger field by field: `const passenger = { name: name.trim(), email: …, ...START, interests: interests ?? [] }`. Then `if (home) passenger.home = home`. Never write `...input`, or strangers decide what you save.',
    'A helper makes the rest short: `const change = (db, id, how) => db.collection(\'passengers\').findOneAndUpdate({ _id: { $eq: id } }, how, { returnDocument: \'after\' })`. `addPoints` uses it with `{ $inc: { points } }`. It gives `null` when nobody has the id, and `passenger?.points ?? null` passes that on.',
    '`closeAccount` is your code from “Forget me”, with the bookings first. `deleteOne` tells you `deletedCount`. `countVisit` is a `findOneAndUpdate` on `{ _id: { $eq: page } }` with `{ upsert: true, returnDocument: \'after\' }`.',
  ],
  takeaway: 'None of your functions reads first and writes later. That’s why twenty people at once can’t break them.',
}

const KIOSKS = [{ _id: 1, city: 'Calder', cups: 12 }, { _id: 2, city: 'Westry', cups: 80 }, { _id: 3, city: 'Calder', cups: 0 }]
const TOURS = [{ _id: 1, name: 'Lake tour', guests: ['Ada', 'Bo'], waiting: ['Cy', 'Di'] }, { _id: 2, name: 'Night tour', guests: ['Cy'], waiting: ['Eva'] }]
const SCORES = [{ _id: 1, player: 'Bo', points: 30, level: 4 }]
const ATTIC = [{ _id: 1, what: 'Lamp', days: 120, broken: false }, { _id: 2, what: 'Radio', days: 10, broken: true }, { _id: 3, what: 'Clock', days: 90, broken: false }, { _id: 4, what: 'Hat stand', days: 400, broken: true }]

const test = {
  questions: [
    ask('What does this do to the trains?', ['It changes the first express train it finds', 'It changes all express trains', 'It replaces a whole document', 'It adds a new train'], '`updateOne` stops after the first match. For all of them, use `updateMany`.', "db.trains.updateOne(\n  { kind: 'express' },\n  { $set: { checked: true } }\n)"),
    ask('Two requests add 10 points at the same moment. Which way loses points?', ['Read the points, add 10 in your code, and write them back', '`{ $inc: { points: 10 } }`', 'Both', 'Neither'], 'Both requests read the same old number, so the second one writes over the first. `$inc` adds inside the database.'),
    ask('`favourites` is `[\'Lakeside\']`. What is it after `{ $addToSet: { favourites: \'Lakeside\' } }`?', ["`['Lakeside']`", "`['Lakeside', 'Lakeside']`", '`[]`', 'It’s an error'], '`$addToSet` adds only what isn’t there yet.'),
    ask('What does `{ upsert: true }` change?', ['If nothing matches, a new document is inserted', 'All matches are changed', 'The change is undone when it fails', 'You get the document back'], 'It’s “update or insert” in one word.'),
    ask('When does `$setOnInsert` count?', ['Only when the upsert creates a new document', 'Every time', 'Only when the document was already there', 'Only the second time'], 'That makes it right for starting values. An existing document keeps what it has.'),
    ask('What does `db.trips.deleteMany({})` do?', ['It deletes all trips', 'Nothing, because the filter is empty', 'It asks you first', 'It deletes the first trip'], 'An empty filter fits everything. Try your filter with `find` before you delete.'),
    ask('What is in `list` afterwards?', ['`[3, 4, 5]`', '`[1, 2, 3]`', '`[2, 3, 4]`', '`[5]`'], 'The 5 goes to the end, and then only the last three stay.', '// list is [1, 2, 3, 4]\n{ $push: { list: { $each: [5], $slice: -3 } } }'),
    ask('What does `findOneAndUpdate` give you by default?', ['The document as it was **before** the change', 'The document after the change', 'How many documents were changed', 'Nothing'], 'For the new one, add `{ returnDocument: \'after\' }`.'),
    ask('You save `{ ...request.body }` as a new passenger. What’s the danger?', ['Somebody can send `tier: \'gold\'` or `admin: true`', 'It’s slow', 'The name could be too short', 'MongoDB refuses unknown fields'], 'Pick the fields you expect, one by one. MongoDB saves whatever you give it.'),
    ask('You delete a passenger. What happens to their bookings?', ['Nothing. They stay, and point to nobody', 'They’re deleted too', 'MongoDB refuses to delete the passenger', 'They move to another passenger'], 'MongoDB doesn’t connect documents by itself. Looking after that is your job.'),
    ask('How do you remove the field `phone` from a document, but keep the document?', ["`{ $unset: { phone: '' } }`", '`{ $pull: { phone: 1 } }`', '`deleteOne({ phone: 1 })`', '`{ $set: { phone: undefined } }`'], 'With `$set` and `null`, the field would still be there.'),
  ],
  tasks: [
    {
      name: 'More cups', data: { kiosks: KIOSKS },
      task: 'A lorry brings paper cups to Calder. For **all** `kiosks` in the `city` `Calder`, add 50 to `cups`, and set `checked` to `true`.',
      starter: 'db.kiosks.\n',
      solution: "db.kiosks.updateMany({ city: 'Calder' }, { $inc: { cups: 50 }, $set: { checked: true } })",
      verify: 'db.kiosks.find().sort({ _id: 1 })',
    },
    {
      name: 'Off the waiting list', data: { tours: TOURS },
      task: 'On the `Lake tour`, `Di` gets a place. In that one document of `tours`, take `Di` out of `waiting` and put the name into `guests`, but never twice.',
      starter: "db.tours.updateOne(\n  { name: 'Lake tour' },\n  \n)\n",
      solution: "db.tours.updateOne({ name: 'Lake tour' }, { $pull: { waiting: 'Di' }, $addToSet: { guests: 'Di' } })",
      verify: 'db.tours.find().sort({ _id: 1 })',
      also: [{ tours: [{ _id: 1, name: 'Lake tour', guests: ['Di'], waiting: ['Di', 'Eva'] }] }],
    },
    {
      name: 'High score', data: { scores: SCORES },
      task: 'The `player` `Ada` wins 5 `points`. Add them to her document in `scores`. If she has none yet, create it, and let her start at `level` 1.',
      starter: 'db.scores.updateOne(\n  \n)\n',
      solution: "db.scores.updateOne({ player: 'Ada' }, { $inc: { points: 5 }, $setOnInsert: { level: 1 } }, { upsert: true })",
      verify: 'db.scores.find({}, { _id: 0 }).sort({ player: 1 })',
      also: [{ scores: [{ _id: 1, player: 'Ada', points: 10, level: 3 }] }],
    },
    {
      name: 'Clear the attic', data: { attic: ATTIC },
      task: 'From `attic`, delete everything that’s `broken`, and everything that has been there for more than 90 `days`.',
      starter: '// Try your filter with find first.\ndb.attic.find({\n  \n})\n',
      solution: 'db.attic.deleteMany({ $or: [{ broken: true }, { days: { $gt: 90 } }] })',
      verify: 'db.attic.find().sort({ _id: 1 })',
    },
  ],
}

export default { lessons, build, test }
