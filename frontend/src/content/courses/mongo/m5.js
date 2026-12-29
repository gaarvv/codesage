// Module 5: decide what belongs in one document, and join the rest.
import { ask, careful, works } from '../../checks.js'
import { both, failing, film } from '../../film.js'
import m4 from './m4.js'
import { APP, appData, appWith, calls, check, CLEAN, docsOf, inOneCall, keyed, on, refuses } from './parts.js'

const RATED = {
  trips: [
    { _id: 101, to: 'Northam Central', ratings: 3, lastRatings: [{ stars: 4, text: 'On time' }, { stars: 2, text: 'Cold tea' }, { stars: 5, text: 'Great view' }] },
    { _id: 102, to: 'Harbour Gate', ratings: 0, lastRatings: [] },
  ],
  ratings: [{ _id: 1, tripId: 101, stars: 4, text: 'On time' }, { _id: 2, tripId: 101, stars: 2, text: 'Cold tea' }, { _id: 3, tripId: 101, stars: 5, text: 'Great view' }],
}
const NOTICES = {
  stations: [{ _id: 1, name: 'Lakeside', notices: 4, latest: 'Geese on platform 2' }, { _id: 2, name: 'Mill Lane', notices: 0, latest: null }],
  notices: [{ _id: 1, station: 'Lakeside', text: 'Geese on platform 2' }],
}
const DEPARTURES = [
  { _id: 1, trainId: 5, trainName: 'Wren', gone: true },
  { _id: 2, trainId: 5, trainName: 'Wren', gone: false },
  { _id: 3, trainId: 3, trainName: 'Heron', gone: false },
]
const TICKETS = {
  passengers: [{ _id: 1, name: 'Amara Osei' }, { _id: 3, name: 'Chiara Romano' }],
  bookings: [
    { _id: 1, passengerId: 3, name: 'Chiara Romano', to: 'Harbour Gate', status: 'travelled' },
    { _id: 2, passengerId: 3, name: 'Chiara Romano', to: 'Lakeside', status: 'open' },
    { _id: 3, passengerId: 1, name: 'Amara Osei', to: 'Lakeside', status: 'open' },
    { _id: 4, passengerId: 3, name: 'Chiara Romano', to: 'Mill Lane', status: 'open' },
  ],
}
const BASKETS = [
  { _id: 1, items: [{ what: 'tea', price: 2, n: 3 }, { what: 'bun', price: 4, n: 0 }, { what: 'map', price: 6, n: 1 }] },
  { _id: 2, items: [{ what: 'bun', price: 4, n: 2 }] },
  { _id: 3, items: [] },
]
const NEXT = { 1: [{ to: 'Harbour Gate' }], 2: [], 6: [] }

const lessons = {
  'mongo-embed': {
    mode: 'write', data: { ...RATED, ...NOTICES },
    story: 'Passengers can rate their trip now. The first idea was to keep all ratings inside the trip. Then the coast line got famous, and one document received 90,000 of them.',
    learn: [
      '**Put it inside** when you always read it together, and it can’t grow forever: a home address, or the fares of a trip.',
      '**Give it its own collection** when it keeps growing, like ratings, or when many documents share it, like a train.',
      'You can also do both. The collection holds everything, and the document keeps a small copy for the screen: a number, or the last three.',
    ],
    example: "db.notices.insertOne({ station: 'Lakeside', text: 'Lift is broken' })\ndb.stations.updateOne(\n  { name: 'Lakeside' },\n  {\n    $inc: { notices: 1 },\n    $set: { latest: 'Lift is broken' }\n  }\n)",
    visual: film('stations', ['name', 'notices', 'latest'], keyed(NOTICES.stations), 'docs')
      .step([1], 'Every notice is saved in a collection of its own. That one may grow as long as it likes.')
      .step([2, 3], 'The page of a station shows only two things: how many there are, and the latest one.', { off: [2], hot: ['notices', 'latest'] })
      .step([5], 'So these two live in the station itself. `$inc` counts…', ({ rows }) => ({ rows: rows.map(d => (d._id === 1 ? { ...d, notices: 5 } : d)), fresh: [1], hot: ['notices'] }))
      .step([6], '…and `$set` replaces the latest. Now the page needs one document, and no counting.', ({ rows }) => ({ rows: rows.map(d => (d._id === 1 ? { ...d, latest: 'Lift is broken' } : d)), fresh: [1], hot: ['latest'] })).done({ check: 'db.stations.find()' }),
    task: 'Trip 101 gets 5 stars. Save `{ tripId: 101, stars: 5, text: \'Kind driver\' }` in the collection `ratings`. Then, in the trip, add 1 to `ratings`, and push `{ stars: 5, text: \'Kind driver\' }` onto `lastRatings`, keeping only the last 3.',
    starter: 'db.ratings.insertOne({  })\ndb.trips.updateOne(\n  { _id: 101 },\n  {\n    \n  }\n)\n',
    solution: "db.ratings.insertOne({ tripId: 101, stars: 5, text: 'Kind driver' })\ndb.trips.updateOne({ _id: 101 }, { $inc: { ratings: 1 }, $push: { lastRatings: { $each: [{ stars: 5, text: 'Kind driver' }], $slice: -3 } } })",
    verify: '({ trips: db.trips.find().sort({ _id: 1 }).toArray(), ratings: db.ratings.find({}, { _id: 0 }).sort({ tripId: 1, text: 1 }).toArray() })',
    also: [{ trips: [{ _id: 101, to: 'Northam Central', ratings: 0, lastRatings: [] }], ratings: [] }],
    hints: ['First the full rating: `db.ratings.insertOne({ tripId: 101, stars: 5, text: \'Kind driver\' })`.', 'In the trip, you need `$inc: { ratings: 1 }` and a `$push`.', '`$push: { lastRatings: { $each: [{ stars: 5, text: \'Kind driver\' }], $slice: -3 } }`'],
    takeaway: 'Design documents for the screens that read them. What a page shows together can live together, as long as it stays small.',
  },
  'mongo-lookup-pipe': {
    mode: 'write', collections: ['trains', 'trips'],
    story: 'The workshop wants a list of trains, each with its late trips. A plain `$lookup` brings back all trips, on time or not, with everything in them.',
    learn: [
      '`$lookup` can take a `pipeline`. It runs on the matches it found, before they come back to you.',
      'So you can filter, sort and pick fields in there, with the stages you know.',
      'If nothing is left, the list is empty: `[]`. To drop those documents afterwards, use `{ $match: { next: { $ne: [] } } }`.',
    ],
    example: "db.trains.aggregate([\n  { $match: { kind: 'express' } },\n  { $lookup: {\n    from: 'trips', localField: '_id', foreignField: 'trainId',\n    pipeline: [\n      { $match: { status: 'scheduled' } },\n      { $project: { _id: 0, to: 1 } }\n    ],\n    as: 'next'\n  } },\n  { $project: { _id: 0, name: 1, next: 1 } }\n])",
    visual: film('trains', ['_id', 'name', 'kind'], docsOf('trains', [1, 2, 6]), 'docs')
      .step([2], 'Three express trains.', { hot: ['kind'] })
      .step([4, 9], '`$lookup` finds the trips of each train. Kestrel has two.', ({ rows }) => ({ cols: ['_id', 'name', 'next'], hot: ['next'], rows: rows.map(d => ({ ...d, next: ({ 1: '2 trips', 2: '1 trip', 6: '1 trip' })[d._id] })) }))
      .step([6], 'Before they come back, the small pipeline keeps only those that are `scheduled`…', { hot: ['next'] })
      .step([7], '…and only `to`. Two trains have nothing coming up, so their list is empty.', ({ rows }) => ({ rows: rows.map(d => ({ ...d, next: NEXT[d._id] })), hot: ['next'] }))
      .step([11], 'At the end, the name and the list.', { cols: ['name', 'next'] }).done(),
    task: 'For each train, give its `name` and a list called `late`: its trips with a `delayMin` over 10, only with `to` and `delayMin`. Leave out trains without any late trips.',
    starter: "db.trains.aggregate([\n  { $lookup: {\n    from: 'trips', localField: '_id', foreignField: 'trainId',\n    pipeline: [\n      \n    ],\n    as: 'late'\n  } },\n  \n])\n",
    solution: "db.trains.aggregate([{ $lookup: { from: 'trips', localField: '_id', foreignField: 'trainId', pipeline: [{ $match: { delayMin: { $gt: 10 } } }, { $project: { _id: 0, to: 1, delayMin: 1 } }], as: 'late' } }, { $match: { late: { $ne: [] } } }, { $project: { _id: 0, name: 1, late: 1 } }])",
    hints: ['Inside `pipeline`: `{ $match: { delayMin: { $gt: 10 } } }`, then `{ $project: { _id: 0, to: 1, delayMin: 1 } }`.', 'After the `$lookup`, keep only trains with something in the list: `{ $match: { late: { $ne: [] } } }`.', 'Last stage: `{ $project: { _id: 0, name: 1, late: 1 } }`.'],
    takeaway: 'Filter next door, not at home. What you never fetch, you never have to throw away.',
  },
  'mongo-copy': {
    mode: 'write', data: { ...TICKETS, departures: DEPARTURES },
    story: 'Chiara Romano got married, and is Chiara Vale from today. Her old tickets say Romano, and so did her passport at the time.',
    learn: [
      'Many apps **copy** a value on purpose: a booking keeps the name of the passenger. So the list of bookings needs no `$lookup`.',
      'The price is that you have to look after the copies. When the original changes, `updateMany` changes them too.',
      'Ask for each copy: should it follow, or stay as it was? What somebody paid, or a name on a used ticket, is history. It never changes.',
    ],
    example: "db.trains.updateOne(\n  { _id: 5 }, { $set: { name: 'Linnet' } }\n)\ndb.departures.updateMany(\n  { trainId: 5, gone: false },\n  { $set: { trainName: 'Linnet' } }\n)",
    visual: film('departures', ['trainId', 'trainName', 'gone'], keyed(DEPARTURES), 'docs')
      .step([1, 2], 'Train 5 gets a new name: Linnet. But three departures hold a copy of a train’s name.', { hot: ['trainName'] })
      .step([5], 'Two of them are about train 5.', both(failing(d => d.trainId === 5), { hot: ['trainId'] }))
      .step([5], 'One has already gone. It ran as Wren, and that stays true.', both(failing(d => d.trainId === 5 && !d.gone), { hot: ['gone'] }))
      .step([6], 'Only the one that’s still to come gets the new name.', ({ rows }) => ({ rows: rows.map(d => (d._id === 2 ? { ...d, trainName: 'Linnet' } : d)), fresh: [2] })).done({ check: 'db.departures.find()' }),
    task: 'Change the `name` of the passenger with `_id` 3 to `Chiara Vale`. Then change the `name` in their `bookings` too, but only where the `status` is `open`.',
    starter: 'db.passengers.updateOne(\n  \n)\ndb.bookings.updateMany(\n  \n)\n',
    solution: "db.passengers.updateOne({ _id: 3 }, { $set: { name: 'Chiara Vale' } })\ndb.bookings.updateMany({ passengerId: 3, status: 'open' }, { $set: { name: 'Chiara Vale' } })",
    verify: '({ passengers: db.passengers.find().sort({ _id: 1 }).toArray(), bookings: db.bookings.find().sort({ _id: 1 }).toArray() })',
    hints: ['Both changes are the same: `{ $set: { name: \'Chiara Vale\' } }`.', 'The filters differ. For the passenger it’s `{ _id: 3 }`.', 'For the bookings: `{ passengerId: 3, status: \'open\' }`.'],
    takeaway: 'A copy is fine if you know why it’s there, and who keeps it up to date. Write that down next to the code.',
  },
  'mongo-transform': {
    mode: 'write', data: { baskets: BASKETS },
    story: 'The café’s baskets arrive as raw lists: prices, amounts, and things people took out again. The receipt needs clean lines, and a total.',
    learn: [
      '`$filter` keeps some items of a list: `{ $filter: { input: \'$items\', as: \'i\', cond: { $lt: [\'$$i.price\', 5] } } }`. Your own names, like `i`, get two dollar signs.',
      '`$map` makes something new out of each item: `{ $map: { input: \'$items\', as: \'i\', in: \'$$i.what\' } }`.',
      '`{ $sum: \'$items.n\' }` adds up one field of all items in a list. `{ $multiply: [a, b] }` multiplies.',
      'None of this needs `$unwind`. The document stays in one piece.',
    ],
    example: "db.trips.aggregate([\n  { $match: { _id: { $lte: 102 } } },\n  { $project: {\n    first: { $filter: {\n      input: '$sales', as: 's',\n      cond: { $eq: ['$$s.class', 'first'] }\n    } },\n    prices: { $map: { input: '$sales', as: 's', in: '$$s.price' } },\n    takings: { $sum: '$sales.price' }\n  } }\n])",
    visual: film('trips', ['_id', 'sales'], docsOf('trips', [101, 102]), 'docs')
      .step([2], 'Two trips, each with a list of sales.')
      .step([4, 5, 6], '`$filter` looks at each sale, calls it `s`, and keeps it if its class is `first`.', both({ cols: ['_id', 'first'], hot: ['first'] }, ({ rows }) => ({ rows: rows.map(d => ({ ...d, first: d.sales.filter(s => s.class === 'first') })) })))
      .step([8], '`$map` turns each sale into its price. The list stays as long as before.', both({ cols: ['_id', 'first', 'prices'], hot: ['prices'] }, ({ rows }) => ({ rows: rows.map(d => ({ ...d, prices: d.sales.map(s => s.price) })) })))
      .step([9], 'And `$sum` adds them up.', both({ cols: ['_id', 'first', 'prices', 'takings'], hot: ['takings'] }, ({ rows }) => ({ rows: rows.map(d => ({ ...d, takings: d.sales.reduce((n, s) => n + s.price, 0) })) }))).done(),
    task: 'Make a receipt for each document in `baskets`. `lines` has `{ what, cost }` for each item with an `n` above 0, where the cost is `price` times `n`. `total` adds up all costs. Keep the `_id`.',
    starter: "db.baskets.aggregate([\n  { $set: { items: { $filter: {  } } } },\n  { $project: { lines: { $map: {  } } } },\n  { $set: { total:  } }\n])\n",
    solution: "db.baskets.aggregate([{ $set: { items: { $filter: { input: '$items', as: 'i', cond: { $gt: ['$$i.n', 0] } } } } }, { $project: { lines: { $map: { input: '$items', as: 'i', in: { what: '$$i.what', cost: { $multiply: ['$$i.price', '$$i.n'] } } } } } }, { $set: { total: { $sum: '$lines.cost' } } }])",
    hints: ['First stage: `{ $filter: { input: \'$items\', as: \'i\', cond: { $gt: [\'$$i.n\', 0] } } }`.', 'In the `$map`, `in` can be a document: `{ what: \'$$i.what\', cost: { $multiply: [\'$$i.price\', \'$$i.n\'] } }`.', 'The lines exist by the last stage, so `total: { $sum: \'$lines.cost\' }`.'],
    takeaway: '`$filter` and `$map` do inside a document what they do in JavaScript. Use `$unwind` only when you want to group across documents.',
  },
}

const pages = `const LAST = 3

/** Everything the page of a trip shows, in one question. Or null. */
async function tripPage(db, id) {
  const [page] = await db.collection('trips').aggregate([
    { $match: { _id: { $eq: id } } },
    { $lookup: {
      from: 'trains', localField: 'trainId', foreignField: '_id',
      pipeline: [{ $project: { _id: 0, name: 1, tags: 1 } }],
      as: 'train',
    } },
    { $project: {
      from: 1, to: 1, departsAt: 1, status: 1, seatsLeft: 1,
      train: 1,
      cheapest: { $min: '$fares.price' },
      rating: { $round: [{ $divide: ['$starSum', '$ratings'] }, 1] },
      lastRatings: { $ifNull: ['$lastRatings', []] },
    } },
  ]).toArray()
  if (!page) return null
  // The train arrives as a list. It's empty if there's no such train.
  return { ...page, train: page.train[0] ?? null }
}

/** A passenger and the trips they still have to look forward to. Or null. */
async function passengerPage(db, id) {
  const [page] = await db.collection('passengers').aggregate([
    { $match: { _id: { $eq: id } } },
    { $lookup: {
      from: 'bookings', localField: '_id', foreignField: 'passengerId',
      pipeline: [
        { $match: { status: 'open' } },
        { $lookup: { from: 'trips', localField: 'tripId', foreignField: '_id', as: 'trip' } },
        { $unwind: '$trip' },
        { $sort: { 'trip.departsAt': 1, _id: 1 } },
        { $project: {
          _id: 0, bookingId: '$_id', class: 1, price: 1,
          from: '$trip.from', to: '$trip.to', departsAt: '$trip.departsAt',
        } },
      ],
      as: 'trips',
    } },
    { $project: { name: 1, tier: 1, points: 1, trips: 1 } },
  ]).toArray()
  return page ?? null
}

/** A new name, also on open bookings. Used tickets keep the name they had. */
async function renamePassenger(db, id, name) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error('A passenger needs a name.')
  }
  const clean = name.trim()
  const { matchedCount } = await db.collection('passengers')
    .updateOne({ _id: { $eq: id } }, { $set: { name: clean } })
  if (matchedCount === 0) return false
  await db.collection('bookings')
    .updateMany({ passengerId: id, status: 'open' }, { $set: { passengerName: clean } })
  return true
}

/** Every rating has its own document. The trip keeps the sum, the number and the last few. */
async function addRating(db, tripId, { stars, text = '' }) {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    throw new Error('Stars must be a whole number from 1 to 5.')
  }
  const { matchedCount } = await db.collection('trips').updateOne(
    { _id: { $eq: tripId } },
    {
      $inc: { ratings: 1, starSum: stars },
      $push: { lastRatings: { $each: [{ stars, text }], $slice: -LAST } },
    },
  )
  if (matchedCount === 0) return false
  await db.collection('ratings').insertOne({ tripId, stars, text })
  return true
}

module.exports = { tripPage, passengerPage, renamePassenger, addRating }
`
const pageOf = (id, more) => { const { _id, from, to, departsAt, status, seatsLeft, trainId, fares } = appData().trips.find(t => t._id === id); const { name, tags } = appData().trains.find(t => t._id === trainId); return { _id, from, to, departsAt, status, seatsLeft, train: { name, tags }, cheapest: Math.min(...fares.map(f => f.price)), rating: null, lastRatings: [], ...more } }
const comingUp = id => { const b = appData().bookings.find(x => x._id === id); const { from, to, departsAt } = appData().trips.find(t => t._id === b.tripId); return { bookingId: id, class: b.class, price: b.price, from, to, departsAt } }

const build = {
  ...APP,
  intro: 'Two screens show almost everything the app knows: the page of a trip, and the page of a passenger. Each has to arrive in one go. And you decide where ratings live.',
  steps: [
    'All of it goes into `pages.js`. `tripPage(db, id)` gives `_id`, `from`, `to`, `departsAt`, `status` and `seatsLeft` of a trip, and four things more.',
    'They are: `train` with its `name` and `tags`, `cheapest` with the lowest price in `fares`, `rating` with the average stars to one decimal, and `lastRatings` with the last three. A trip nobody rated has `null` and `[]` there.',
    '`addRating(db, tripId, { stars, text })` saves each rating as its own document in `ratings`, with `tripId`, `stars` and `text`. The trip itself keeps the last three, and what you need for the average: their number and the sum of the stars. Return `true`, or `false` if there’s no such trip. Stars are whole numbers from 1 to 5.',
    '`passengerPage(db, id)` gives `_id`, `name`, `tier`, `points`, and `trips`. That’s a list of their `open` bookings, with the soonest trip first, as `{ bookingId, class, price, from, to, departsAt }`. A `$lookup` may have another `$lookup` in its pipeline.',
    'Both pages return `null` for an unknown id, and ask the database only once.',
    '`renamePassenger(db, id, name)` changes the name, and the `passengerName` in their bookings that are still `open`. Trim it, and refuse an empty one. Return `true`, or `false` if there’s nobody with this id.',
  ],
  adds: { 'pages.js': 'async function tripPage(db, id) {\n\n}\n\nasync function passengerPage(db, id) {\n\n}\n\nasync function renamePassenger(db, id, name) {\n\n}\n\nasync function addRating(db, tripId, { stars, text }) {\n\n}\n\nmodule.exports = { tripPage, passengerPage, renamePassenger, addRating }\n' },
  solution: { ...m4.build.solution, 'pages.js': pages },
  checks: [
    ...works(
      calls('The page of a trip', 'pages.js tripPage', [[107], pageOf(107)], [[110], pageOf(110)]),
      calls('The page of a passenger', 'pages.js passengerPage', [[1], { _id: 1, name: 'Amara Osei', tier: 'gold', points: 1240, trips: [comingUp('B1'), comingUp('B5')] }]),
      check('Ratings show up on the page of the trip', async t => {
        for (const [stars, text] of [[5, 'Kind driver'], [4, 'Good tea'], [2, 'Too warm'], [4, 'Great view']]) t.assert.equal(await t.call('pages.js addRating', 101, { stars, text }), true, 'what addRating returns')
        const { rating, lastRatings } = await t.call('pages.js tripPage', 101)
        t.assert.equal(rating, 3.8, 'the rating after 5, 4, 2 and 4 stars')
        t.assert.equal(lastRatings, [{ stars: 4, text: 'Good tea' }, { stars: 2, text: 'Too warm' }, { stars: 4, text: 'Great view' }], 'the last ratings')
      }),
      check('Every rating is kept in its own collection', async t => {
        for (const stars of [1, 2, 3, 4, 5]) await t.call('pages.js addRating', 102, { stars, text: `Number ${stars}` })
        const saved = (await t.all('ratings')).map(({ tripId, stars, text }) => ({ tripId, stars, text })).sort((a, b) => a.stars - b.stars)
        t.assert.equal(saved, [1, 2, 3, 4, 5].map(stars => ({ tripId: 102, stars, text: `Number ${stars}` })), 'the documents in ratings')
      }),
      check('A new name reaches the open bookings, and only those', async t => {
        t.assert.equal(await t.call('pages.js renamePassenger', 1, 'Amara Lind'), true, 'what renamePassenger returns')
        t.assert.equal((await t.one('passengers', { _id: 1 })).name, 'Amara Lind', 'the name of the passenger')
        t.assert.equal(Object.fromEntries((await t.all('bookings', { passengerId: { $in: [1, 2] } })).map(b => [b._id, b.passengerName])), { B1: 'Amara Lind', B3: 'Amara Osei', B4: 'Ben Whitlock', B5: 'Amara Lind', B7: 'Ben Whitlock' }, 'the names on the bookings')
      }),
    ),
    ...careful(
      check('Unknown ids are no problem', async t => {
        t.assert.equal(await t.call('pages.js tripPage', 999), null, 'tripPage(db, 999)')
        t.assert.equal(await t.call('pages.js passengerPage', 99), null, 'passengerPage(db, 99)')
        t.assert.equal(await t.call('pages.js renamePassenger', 99, 'Nobody'), false, 'renamePassenger(db, 99, "Nobody")')
        t.assert.equal(await t.call('pages.js addRating', 999, { stars: 5, text: 'Ghost train' }), false, 'addRating for trip 999')
        t.assert.equal(await t.all('ratings'), [], 'the ratings after rating a trip that doesn’t exist')
      }),
      on(appWith({ trips: { 107: { trainId: 99 } } }), calls('A trip without a train still has a page', 'pages.js tripPage', [[107], pageOf(107, { train: null })])),
      calls('A passenger without plans has an empty list', 'pages.js passengerPage', [[3], { _id: 3, name: 'Chiara Romano', tier: 'silver', points: 720, trips: [] }]),
      refuses('Odd stars are refused', 'pages.js addRating', [0, 6, 4.5, '5', undefined].map(stars => [101, { stars, text: 'Hm' }]), undefined, async t => t.assert.equal([(await t.all('ratings')).length, (await t.call('pages.js tripPage', 101)).lastRatings], [0, []], 'the number of saved ratings, and the last ones of the trip')),
      check('Ten ratings at once all count', async t => {
        await Promise.all(Array.from({ length: 10 }, (_, i) => t.call('pages.js addRating', 103, { stars: i < 5 ? 5 : 2, text: `Number ${i}` })))
        const { rating, lastRatings } = await t.call('pages.js tripPage', 103)
        t.assert.equal([rating, lastRatings.length], [3.5, 3], 'the rating after five times 5 and five times 2 stars, and the number of last ratings')
      }),
      check('A name is trimmed, and never empty', async t => {
        await t.call('pages.js renamePassenger', 2, '  Ben Lind ')
        t.assert.equal([(await t.one('passengers', { _id: 2 })).name, (await t.one('bookings', { _id: 'B7' })).passengerName], ['Ben Lind', 'Ben Whitlock'], 'the names of passenger 2, and on their cancelled booking')
        let refused = false
        try { await t.call('pages.js renamePassenger', 2, '   ') } catch { refused = true }
        t.assert.ok(refused, 'renamePassenger(db, 2, "   ") should throw an error, but it went through')
      }),
      check('An id that is really a filter finds nothing', async t => t.assert.equal([await t.call('pages.js tripPage', { $ne: null }).catch(() => null), await t.call('pages.js passengerPage', { $ne: null }).catch(() => null)], [null, null], 'both pages for the id { $ne: null }')),
      inOneCall('The page of a trip is one question', 'pages.js tripPage', [107], 'Fetch the train with `$lookup`.'),
      inOneCall('The page of a passenger is one question', 'pages.js passengerPage', [1], 'Fetch the bookings with `$lookup`, and their trips with another `$lookup` inside its pipeline.'),
    ),
    ...CLEAN(
      ['Only what the page shows leaves the database', (code, files) => (files['pages.js']?.match(/\$project/g) ?? []).length >= 2, 'End both pipelines with a `$project` that names the fields of the page. Then nobody’s email travels along by accident.'],
      ['Pipelines are easy to read', (code, files) => (files['pages.js'] ?? '').split('\n').every(l => l.trim().length <= 100), 'Give each stage a line of its own, and keep lines shorter than 100 characters.'],
    ),
  ],
  hints: [
    'Start `tripPage` with `{ $match: { _id: { $eq: id } } }` and a `$lookup` for the train. Then one `$project` does the rest: `cheapest: { $min: \'$fares.price\' }` and `lastRatings: { $ifNull: [\'$lastRatings\', []] }`. The train arrives as a list, so finish in JavaScript: `train: page.train[0] ?? null`.',
    'In `addRating`, change the trip first: `$inc: { ratings: 1, starSum: stars }`, and a `$push` with `$slice: -3`. Its `matchedCount` tells you whether the trip exists. Only then insert the rating. The average is `{ $divide: [\'$starSum\', \'$ratings\'] }`, which is `null` while both are missing.',
    'For `passengerPage`, look up `bookings` with a pipeline: `$match` the open ones, `$lookup` the trip, `$unwind` it, `$sort` by `\'trip.departsAt\'`, and `$project` with `from: \'$trip.from\'`. Mind that `$unwind` belongs inside the pipeline. Outside, it would drop passengers without bookings.',
  ],
  takeaway: 'You just made the most important decision in MongoDB four times: what lives inside a document, what lives next door, and which copies follow along.',
}

const NOTES = { notes: [{ _id: 1, authorId: 11, text: 'Door sticks' }, { _id: 2, authorId: 12, text: 'Lamp out' }, { _id: 3, authorId: 11, text: 'All good' }], staff: [{ _id: 11, name: 'Ada', role: 'driver' }, { _id: 12, name: 'Bo', role: 'guard' }] }
const SHOPS = { shops: [{ _id: 1, name: 'North' }, { _id: 2, name: 'South' }], jobs: [{ _id: 1, shopId: 1, what: 'Brakes', done: false }, { _id: 2, shopId: 1, what: 'Paint', done: true }, { _id: 3, shopId: 2, what: 'Seats', done: true }, { _id: 4, shopId: 1, what: 'Doors', done: false }] }
const SHIFTS = { crew: [{ _id: 1, name: 'Ada', phone: '100' }, { _id: 2, name: 'Bo', phone: '200' }], shifts: [{ _id: 1, crewId: 1, phone: '100', over: true }, { _id: 2, crewId: 1, phone: '100', over: false }, { _id: 3, crewId: 2, phone: '200', over: false }] }
const MENUS = [{ _id: 1, place: 'Lakeside', items: [{ what: 'tea', price: 2 }, { what: 'pie', price: 7 }] }, { _id: 2, place: 'Mill Lane', items: [{ what: 'cake', price: 5 }] }]

const test = {
  questions: [
    ask('Where do you store the home address of a passenger?', ['Inside the passenger', 'In a collection `addresses`', 'In both', 'In a file'], 'Everyone has one, it’s small, and you read it together with the passenger.'),
    ask('A busy trip gets thousands of ratings. Where do they go?', ['In a collection of their own', 'In a list inside the trip', 'In a list inside each passenger', 'In the name of the trip'], 'A list that never stops growing makes the document slow, and at 16 megabytes it’s full.'),
    ask('What does `$lookup` put into the field named by `as`?', ['Always a list', 'The first match', 'The `_id` of the match', 'A list, but only if there are several'], 'Even one match arrives as a list, and no match as an empty one.'),
    ask('A trip points to a train that doesn’t exist any more. What happens to it?', ['The trip disappears from the result', 'The trip stays, with `train: null`', 'It’s an error', 'You get another train'], '`$unwind` makes one document per item, and here there are none. `preserveNullAndEmptyArrays: true` keeps the trip.', "{ $lookup: { from: 'trains', localField: 'trainId',\n    foreignField: '_id', as: 'train' } },\n{ $unwind: '$train' }"),
    ask('Why put a `$match` into the `pipeline` of a `$lookup`?', ['So only the matches you need are collected', 'Because `$match` isn’t allowed anywhere else', 'To sort the result', 'So you get one document instead of a list'], 'Otherwise everything is fetched first, and thrown away later.'),
    ask('A booking keeps the price that was paid. Later the fare goes up. What should happen to the booking?', ['Nothing. It’s what the passenger paid', 'It gets the new price', 'It’s deleted', 'It should have used `$lookup`'], 'Some copies are history. They must not follow the original.'),
    ask('A booking copies the passenger’s name. What’s the price of that?', ['You must change the copies when the name changes', 'Reading gets slower', 'MongoDB doesn’t allow it', 'Names can’t be searched any more'], 'In return, a list of bookings needs no `$lookup`.'),
    ask('What does this give for `items: [{ n: 2 }, { n: 5 }]`?', ['7', '`[2, 5]`', '2', 'An error'], 'In `$project` and `$set`, `$sum` adds up a list inside one document.', "{ $project: { all: { $sum: '$items.n' } } }"),
    ask('Why two dollar signs in `\'$$i.price\'`?', ['`i` is a name you gave with `as`, not a field of the document', 'It’s the price in dollars', 'It makes the value a number', 'It’s a mistake'], 'One `$` reads a field of the document, and two read a variable.'),
    ask('What’s the difference between `$map` and `$filter`?', ['`$map` changes each item, `$filter` leaves some out', '`$filter` changes each item, `$map` leaves some out', '`$map` works on documents, `$filter` on lists', 'There is none'], 'So after `$map` the list is as long as before.'),
    ask('What’s a good reason to keep two values in one document?', ['One update changes both or neither', 'One document can’t be read by two people', 'Documents with more fields are faster', 'MongoDB has no other way'], 'MongoDB never leaves a document half changed. Across several documents, you’d need a transaction.'),
  ],
  tasks: [
    {
      name: 'Who wrote it?', data: NOTES,
      task: 'Each document in `notes` has an `authorId`, which is the `_id` of somebody in `staff`. Give only the `text` of each note, and the author’s name as `author`.',
      starter: 'db.notes.aggregate([\n  \n])\n',
      solution: "db.notes.aggregate([{ $lookup: { from: 'staff', localField: 'authorId', foreignField: '_id', as: 'found' } }, { $unwind: '$found' }, { $project: { _id: 0, text: 1, author: '$found.name' } }])",
    },
    {
      name: 'Open jobs', data: SHOPS,
      task: 'Give the `name` of each of the `shops`, and a list `open` of its `jobs` that aren’t `done`. Each job shows only `what`, sorted from A to Z. A job belongs to the shop in its `shopId`. Leave out the `_id`.',
      starter: 'db.shops.aggregate([\n  \n])\n',
      solution: "db.shops.aggregate([{ $lookup: { from: 'jobs', localField: '_id', foreignField: 'shopId', pipeline: [{ $match: { done: false } }, { $sort: { what: 1 } }, { $project: { _id: 0, what: 1 } }], as: 'open' } }, { $project: { _id: 0, name: 1, open: 1 } }])",
    },
    {
      name: 'A new number', data: SHIFTS,
      task: 'Ada, with `_id` 1, has a new `phone`: `\'155\'`. Change it in `crew`. Then change the copies in `shifts` too, for the `crewId` 1, but only for shifts that aren’t `over`.',
      starter: '\n',
      solution: "db.crew.updateOne({ _id: 1 }, { $set: { phone: '155' } })\ndb.shifts.updateMany({ crewId: 1, over: false }, { $set: { phone: '155' } })",
      verify: '({ crew: db.crew.find().sort({ _id: 1 }).toArray(), shifts: db.shifts.find().sort({ _id: 1 }).toArray() })',
    },
    {
      name: 'Double price', data: { menus: MENUS },
      task: 'On match days, everything costs twice as much. For each of the `menus`, give the `place`, and `items` with the same `what` and the doubled `price`. Leave out the `_id`.',
      starter: 'db.menus.aggregate([\n  \n])\n',
      solution: "db.menus.aggregate([{ $project: { _id: 0, place: 1, items: { $map: { input: '$items', as: 'i', in: { what: '$$i.what', price: { $multiply: ['$$i.price', 2] } } } } } }])",
      also: [{ menus: [{ _id: 1, place: 'Westry Park', items: [] }, { _id: 2, place: 'Abbey Fields', items: [{ what: 'soup', price: 4, hot: true }] }] }],
    },
  ],
}

export default { lessons, build, test }
