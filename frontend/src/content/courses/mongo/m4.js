// Module 4: pipelines, for every question that starts with "how many" or "how much".
import { ask, careful, works } from '../../checks.js'
import { both, film, pile, sortBy, watch } from '../../film.js'
import m3 from './m3.js'
import { APP, appWith, calls, check, CLEAN, docsOf, inOneCall, on } from './parts.js'

const add = make => ({ rows }) => ({ rows: rows.map(d => ({ ...d, ...make(d) })) })
const sized = d => ({ size: d.capacity >= 300 ? 'big' : 'small' })
const labelled = d => ({ label: `Train ${d._id}` })
const step = d => (d.capacity < 200 ? 0 : d.capacity < 350 ? 200 : 350)

const lessons = {
  'mongo-compute': {
    mode: 'write', collections: ['trips'],
    story: 'The departure board shows `delayMin: 12`. Passengers would prefer words.',
    learn: [
      'The stage `$set` adds fields. The new value can be worked out from the others: `{ $set: { left: { $subtract: [\'$seats\', \'$sold\'] } } }`.',
      '`$cond: [test, yes, no]` picks one of two values. In a pipeline, a comparison gets a list: `{ $gte: [\'$capacity\', 300] }`.',
      'For more than two, there’s `$switch: { branches: [{ case: …, then: … }], default: … }`. The first case that’s true wins.',
      '`$concat` glues texts together, and only texts. Turn a number into text first, with `{ $toString: \'$_id\' }`.',
    ],
    example: "db.trains.aggregate([\n  { $set: {\n    size: { $cond: [{ $gte: ['$capacity', 300] }, 'big', 'small'] },\n    label: { $concat: ['Train ', { $toString: '$_id' }] }\n  } },\n  { $project: { _id: 0, label: 1, size: 1 } }\n])",
    visual: film('trains', ['_id', 'name', 'capacity'], docsOf('trains', [1, 3, 5, 6]), 'docs')
      .step([1], 'Four trains enter the pipeline.')
      .step([2, 3], '`$cond` asks each one: 300 seats or more? Then `size` is `big`, otherwise `small`.', both(add(sized), { cols: ['_id', 'name', 'capacity', 'size'], hot: ['size'], other: ['capacity'] }))
      .step([4], '`$concat` makes a text. It needs `$toString`, because `_id` is a number.', both(add(labelled), { cols: ['_id', 'name', 'capacity', 'size', 'label'], hot: ['label'], other: ['_id'] }))
      .step([6], '`$project` keeps what the board needs.', { cols: ['label', 'size'] }).done({ only: { trains: [1, 3, 5, 6] } }),
    task: 'Make the board. Each trip gives only `to` and a `note`. The note is `Cancelled` if the `status` is `cancelled`, `On time` if `delayMin` is 0, and otherwise a text like `12 min late`.',
    starter: "db.trips.aggregate([\n  { $set: {\n    note: { $switch: {\n      branches: [\n        { case: { $eq: ['$status', 'cancelled'] }, then: 'Cancelled' },\n        \n      ],\n      default: \n    } }\n  } },\n  \n])\n",
    solution: "db.trips.aggregate([{ $set: { note: { $switch: { branches: [{ case: { $eq: ['$status', 'cancelled'] }, then: 'Cancelled' }, { case: { $eq: ['$delayMin', 0] }, then: 'On time' }], default: { $concat: [{ $toString: '$delayMin' }, ' min late'] } } } } }, { $project: { _id: 0, to: 1, note: 1 } }])",
    also: [{ trips: [{ _id: 1, to: 'Lakeside', delayMin: 30, status: 'cancelled' }, { _id: 2, to: 'Mill Lane', delayMin: 0, status: 'arrived' }, { _id: 3, to: 'Westry Park', delayMin: 1, status: 'arrived' }] }],
    hints: ['Add the second case below the first: `{ case: { $eq: [\'$delayMin\', 0] }, then: \'On time\' }`.', 'The default is `{ $concat: [{ $toString: \'$delayMin\' }, \' min late\'] }`. Mind the space before `min`.', 'The last stage is `{ $project: { _id: 0, to: 1, note: 1 } }`.'],
    takeaway: 'The database can prepare data as well as fetch it. That helps most when a later stage has to group or sort by the new field.',
  },
  'mongo-bucket': {
    mode: 'write', collections: ['trips'],
    story: 'Nobody complains about 4 minutes, and everybody complains about 27. The director wants delays in three piles.',
    learn: [
      '`$bucket` groups numbers into ranges. `boundaries: [0, 200, 350]` makes two buckets: from 0 up to 200, and from 200 up to 350. The upper end isn’t included.',
      'The `_id` of a bucket is where it starts.',
      '`output` says what to work out, just like in `$group`. Without it, you get a `count`.',
      'What fits nowhere goes to `default`. If you leave that out, a value outside the ranges stops everything with an error.',
    ],
    example: "db.trains.aggregate([\n  { $bucket: {\n    groupBy: '$capacity',\n    boundaries: [0, 200, 350],\n    default: 350,\n    output: { trains: { $sum: 1 } }\n  } }\n])",
    visual: film('trains', ['name', 'capacity'], docsOf('trains'), 'docs')
      .step([3], 'Six trains, to be sorted by their `capacity`.', { hot: ['capacity'] })
      .step([4, 5], 'Each one falls into a range. Below 200, below 350, and the big ones into the default.', both(add(d => ({ _id: step(d) })), sortBy('capacity'), { tint: '_id' }))
      .step([6], 'Every bucket becomes one document. Its `_id` is where the range starts.', both(pile('_id', items => ({ trains: items.length })), { title: 'buckets', cols: ['_id', 'trains'], tint: '_id' })).done(),
    task: 'Take the trips that have `arrived`. Sort them by `delayMin` into 0 to 4, 5 to 14, and `long` for everything from 15 on. For each bucket, give the number of `trips`, and the `worst` delay in it.',
    starter: "db.trips.aggregate([\n  { $match: { status: 'arrived' } },\n  { $bucket: {\n    groupBy: ,\n    boundaries: ,\n    default: 'long',\n    output: {  }\n  } }\n])\n",
    solution: "db.trips.aggregate([{ $match: { status: 'arrived' } }, { $bucket: { groupBy: '$delayMin', boundaries: [0, 5, 15], default: 'long', output: { trips: { $sum: 1 }, worst: { $max: '$delayMin' } } } }])",
    also: [{ trips: [0, 4, 5, 14, 15, 60].map((delayMin, i) => ({ _id: i + 1, delayMin, status: 'arrived' })) }],
    hints: ['Group by the value of the field, so with a `$`: `groupBy: \'$delayMin\'`.', 'A bucket ends just before the next number. So 0 to 4 and 5 to 14 are `boundaries: [0, 5, 15]`.', '`output: { trips: { $sum: 1 }, worst: { $max: \'$delayMin\' } }`'],
    takeaway: 'An average hides the bad days. Buckets show them.',
  },
  'mongo-facet': {
    mode: 'write', collections: ['trips'],
    story: 'The control room opens one screen with several numbers on it. Right now, each number is a question of its own, and the screen fills up like a slow advent calendar.',
    learn: [
      '`$facet` runs several small pipelines on the same documents, and puts each result under a name.',
      'You get **one** document back, with a list for each name. Even a single number arrives in a list.',
      '`{ $count: \'trips\' }` is a stage that counts what reaches it: `[{ trips: 7 }]`. If nothing reaches it, the list is empty.',
      'Put a `$match` that all of them need before the `$facet`.',
    ],
    example: "db.trains.aggregate([\n  { $match: { tags: 'wifi' } },\n  { $facet: {\n    seats: [{ $group: { _id: null, all: { $sum: '$capacity' } } }],\n    longest: [\n      { $sort: { 'specs.cars': -1, name: 1 } },\n      { $limit: 1 },\n      { $project: { _id: 0, name: 1 } }\n    ]\n  } }\n])",
    visual: watch(
      [[2], 'Four trains have wifi. They all go into the `$facet`.', { trains: 'Kestrel, Peregrine, Heron, Swift' }],
      [[4], 'The first small pipeline groups all four into one. `_id: null` means “everything together”.', { seats: '[{ _id: null, all: 1440 }]' }],
      [[5, 6, 7, 8, 9], 'The second one starts again with the same four. It sorts them, keeps the first, and picks the name.', { longest: "[{ name: 'Kestrel' }]" }],
      [[3, 10], 'Both answers come back together, in one document.', { trains: undefined }],
    ),
    task: 'For all trips that weren’t `cancelled`, give two facts at once. `total` counts them, as `trips`. `worst` holds the 2 trips with the highest `delayMin`, highest first, with only `to` and `delayMin`.',
    starter: "db.trips.aggregate([\n  { $match: { status: { $ne: 'cancelled' } } },\n  { $facet: {\n    total: [],\n    worst: []\n  } }\n])\n",
    solution: "db.trips.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $facet: { total: [{ $count: 'trips' }], worst: [{ $sort: { delayMin: -1 } }, { $limit: 2 }, { $project: { _id: 0, to: 1, delayMin: 1 } }] } }])",
    also: [{ trips: [{ _id: 1, to: 'Lakeside', delayMin: 3, status: 'arrived' }, { _id: 2, to: 'Mill Lane', delayMin: 90, status: 'cancelled' }, { _id: 3, to: 'Westry Park', delayMin: 8, status: 'arrived' }, { _id: 4, to: 'Abbey Fields', delayMin: 5, status: 'scheduled' }] }],
    hints: ['Each name gets a list of stages. For the first, one stage is enough: `[{ $count: \'trips\' }]`.', 'The second needs three: `$sort`, `$limit` and `$project`.', '`worst: [{ $sort: { delayMin: -1 } }, { $limit: 2 }, { $project: { _id: 0, to: 1, delayMin: 1 } }]`'],
    takeaway: 'One question instead of five. On a slow line, that’s the difference between a screen and a loading screen.',
  },
}

const stats = `const VERY_LATE = 15

/** Tickets and revenue for each class, the best first. */
async function salesPerClass(db) {
  return await db.collection('trips').aggregate([
    { $unwind: '$sales' },
    { $group: {
      _id: '$sales.class',
      tickets: { $sum: 1 },
      revenue: { $sum: '$sales.price' },
    } },
    { $sort: { revenue: -1, _id: 1 } },
    { $project: { _id: 0, class: '$_id', tickets: 1, revenue: 1 } },
  ]).toArray()
}

/** How many trips arrived on time, late and very late. Early is on time. */
async function delayOverview(db) {
  const buckets = await db.collection('trips').aggregate([
    { $match: { status: 'arrived' } },
    { $bucket: {
      groupBy: '$delayMin',
      boundaries: [-Infinity, 1, VERY_LATE, Infinity],
    } },
  ]).toArray()
  // A bucket that nothing fell into isn't there at all.
  const from = start => buckets.find(b => b._id === start)?.count ?? 0
  return { onTime: from(-Infinity), late: from(1), veryLate: from(VERY_LATE) }
}

/** Trips, average delay and takings of each train, for trips that arrived. */
async function trainReport(db) {
  return await db.collection('trips').aggregate([
    { $match: { status: 'arrived' } },
    // Add up the sales inside each trip first, so a trip still counts once.
    { $set: { takings: { $sum: '$sales.price' } } },
    { $group: {
      _id: '$trainId',
      trips: { $sum: 1 },
      averageDelay: { $avg: '$delayMin' },
      takings: { $sum: '$takings' },
    } },
    { $sort: { _id: 1 } },
    { $project: {
      _id: 0,
      trainId: '$_id',
      trips: 1,
      averageDelay: { $round: ['$averageDelay', 1] },
      takings: 1,
    } },
  ]).toArray()
}

/** What each passenger has booked and spent, the best customer first. */
async function passengerTotals(db) {
  return await db.collection('bookings').aggregate([
    { $match: { status: { $ne: 'cancelled' }, passengerId: { $ne: null } } },
    { $group: {
      _id: '$passengerId',
      name: { $first: '$passengerName' },
      bookings: { $sum: 1 },
      spent: { $sum: '$price' },
    } },
    { $sort: { spent: -1, _id: 1 } },
    { $project: { _id: 0, passengerId: '$_id', name: 1, bookings: 1, spent: 1 } },
  ]).toArray()
}

/** Everything for the first screen, in one question. */
async function dashboard(db) {
  const [{ total: [total], worst }] = await db.collection('trips').aggregate([
    { $facet: {
      total: [
        { $set: { takings: { $sum: '$sales.price' } } },
        { $group: { _id: null, trips: { $sum: 1 }, takings: { $sum: '$takings' } } },
      ],
      worst: [
        { $match: { status: 'arrived', delayMin: { $gt: 0 } } },
        { $sort: { delayMin: -1, _id: 1 } },
        { $limit: 3 },
        { $project: { to: 1, delayMin: 1 } },
      ],
    } },
  ]).toArray()
  return { trips: total?.trips ?? 0, takings: total?.takings ?? 0, worst }
}

module.exports = { salesPerClass, delayOverview, trainReport, passengerTotals, dashboard }
`
const TWO_TRIPS = { trips: [
  { _id: 1, trainId: 7, to: 'Lakeside', status: 'arrived', delayMin: 0, sales: [{ class: 'first', price: 50 }, { class: 'standard', price: 20 }, { class: 'standard', price: 20 }] },
  { _id: 2, trainId: 7, to: 'Lakeside', status: 'arrived', delayMin: 25, sales: [{ class: 'standard', price: 20 }] },
  { _id: 3, trainId: 7, to: 'Mill Lane', status: 'arrived', delayMin: 6, sales: [] },
] }

const build = {
  ...APP,
  intro: 'The director loves numbers, and asks for them at breakfast. You write five reports that the database works out by itself, however many trips there are.',
  steps: [
    'All of it goes into `stats.js`. `salesPerClass(db)` gives a list of `{ class, tickets, revenue }`, with the highest revenue first. `aggregate([…])` needs `.toArray()` too.',
    '`delayOverview(db)` looks at trips that have `arrived`, and returns one object: `{ onTime, late, veryLate }`. Late starts at 1 minute, and very late at 15. Some trains come early. Their delay is below 0, and that’s on time.',
    '`trainReport(db)` gives `{ trainId, trips, averageDelay, takings }` for each train, sorted by `trainId`. Count only trips that have `arrived`, and round the average to one decimal.',
    'Don’t `$unwind` for the takings, or a trip with three sales counts as three trips. In a pipeline, `$sum` can also add up a list inside one document: `{ $set: { takings: { $sum: \'$sales.price\' } } }`.',
    '`passengerTotals(db)` works on `bookings`. It gives `{ passengerId, name, bookings, spent }`, with the most spent first. Leave out what was `cancelled`, and bookings of people who closed their account.',
    '`dashboard(db)` returns `{ trips, takings, worst }`: the number of all trips, the sum of all their sales, and the 3 trips that arrived with the longest delay, as `{ _id, to, delayMin }`. It may ask the database only once.',
  ],
  adds: { 'stats.js': 'async function salesPerClass(db) {\n\n}\n\nasync function delayOverview(db) {\n\n}\n\nasync function trainReport(db) {\n\n}\n\nasync function passengerTotals(db) {\n\n}\n\nasync function dashboard(db) {\n\n}\n\nmodule.exports = { salesPerClass, delayOverview, trainReport, passengerTotals, dashboard }\n' },
  solution: { ...m3.build.solution, 'stats.js': stats },
  checks: [
    ...works(
      calls('Tickets and revenue per class', 'stats.js salesPerClass', [[], [{ class: 'first', tickets: 4, revenue: 335 }, { class: 'standard', tickets: 9, revenue: 292 }]]),
      calls('On time, late and very late', 'stats.js delayOverview', [[], { onTime: 2, late: 2, veryLate: 1 }]),
      calls('A line for every train', 'stats.js trainReport', [[], [{ trainId: 1, trips: 1, averageDelay: 0, takings: 160 }, { trainId: 2, trips: 1, averageDelay: 12, takings: 133 }, { trainId: 3, trips: 1, averageDelay: 4, takings: 52 }, { trainId: 4, trips: 1, averageDelay: 27, takings: 104 }, { trainId: 5, trips: 1, averageDelay: 0, takings: 9 }]]),
      calls('What each passenger spent', 'stats.js passengerTotals', [[], [{ passengerId: 1, name: 'Amara Osei', bookings: 3, spent: 213 }, { passengerId: 3, name: 'Chiara Romano', bookings: 1, spent: 41 }, { passengerId: 4, name: 'Dev Malhotra', bookings: 1, spent: 40 }, { passengerId: 2, name: 'Ben Whitlock', bookings: 1, spent: 38 }]]),
      calls('The first screen', 'stats.js dashboard', [[], { trips: 10, takings: 627, worst: [{ _id: 105, to: 'Westry Park', delayMin: 27 }, { _id: 102, to: 'Harbour Gate', delayMin: 12 }, { _id: 103, to: 'Calder Bridge', delayMin: 4 }] }]),
    ),
    ...careful(
      on(TWO_TRIPS, calls('A trip with three sales is still one trip', 'stats.js trainReport', [[], [{ trainId: 7, trips: 3, averageDelay: 10.3, takings: 110 }]])),
      on({ trips: [{ _id: 1, status: 'arrived', delayMin: 14 }, { _id: 2, status: 'arrived', delayMin: 1 }] }, calls('Nobody on time is 0, not a gap', 'stats.js delayOverview', [[], { onTime: 0, late: 2, veryLate: 0 }])),
      on({ trips: [{ _id: 1, status: 'arrived', delayMin: -2 }, { _id: 2, status: 'arrived', delayMin: 15 }, { _id: 3, status: 'arrived', delayMin: 400 }] }, calls('A train that came early was on time', 'stats.js delayOverview', [[], { onTime: 1, late: 0, veryLate: 2 }])),
      on(appWith({ bookings: { B3: { passengerId: undefined, passengerName: undefined }, B4: { passengerId: undefined, passengerName: undefined } } }), calls('Closed accounts aren’t a customer', 'stats.js passengerTotals', [[], [{ passengerId: 1, name: 'Amara Osei', bookings: 2, spent: 129 }, { passengerId: 3, name: 'Chiara Romano', bookings: 1, spent: 41 }, { passengerId: 4, name: 'Dev Malhotra', bookings: 1, spent: 40 }]])),
      inOneCall('The dashboard asks only once', 'stats.js dashboard', [], 'Use `$facet` to get all of it with one `aggregate`.'),
      on({ trips: [], bookings: [] }, check('An empty database gives empty reports', async t => {
        for (const [name, want] of [['salesPerClass', []], ['delayOverview', { onTime: 0, late: 0, veryLate: 0 }], ['trainReport', []], ['passengerTotals', []], ['dashboard', { trips: 0, takings: 0, worst: [] }]]) t.assert.equal(await t.call(`stats.js ${name}`), want, `${name} without any documents`)
      })),
    ),
    ...CLEAN(
      ['The database does the sums', (code, files) => !/\.reduce\(|\.filter\(|\bfor\s*\(|\.forEach\(/.test(files['stats.js'] ?? ''), 'No loops and no `reduce` here. Let stages like `$group` and `$match` do it, so only the result travels to your app.'],
      ['Pipelines are easy to read', (code, files) => (files['stats.js'] ?? '').split('\n').every(l => l.trim().length <= 100), 'Give each stage a line of its own, and keep lines shorter than 100 characters. You read a pipeline from top to bottom.'],
    ),
  ],
  hints: [
    'After a `$group`, the value you grouped by is in `_id`. Give it its real name at the end: `{ $project: { _id: 0, class: \'$_id\', tickets: 1, revenue: 1 } }`.',
    'For the delays, `boundaries: [-Infinity, 1, 15, Infinity]` covers everything. A bucket without trips is missing from the result. So look each one up, with a 0 in reserve: `buckets.find(b => b._id === 1)?.count ?? 0`.',
    'The dashboard is one `$facet` with two lists. `total` groups everything with `_id: null`, and `worst` is `$match`, `$sort`, `$limit`, `$project`. The answer is a list with one document, and `total` in it is a list as well. For an empty database, it’s empty.',
  ],
  takeaway: 'You avoided the two classics: counting a trip once for every ticket, and leaving out a zero because nothing fell into it. Many real reports get these wrong.',
}

const RIDES = [{ _id: 1, line: 'Coast', km: 40, done: true }, { _id: 2, line: 'Hill', km: 12, done: true }, { _id: 3, line: 'Coast', km: 60, done: true }, { _id: 4, line: 'Hill', km: 90, done: false }]
const CARDS = [{ _id: 1, stamps: ['bird', 'boat'] }, { _id: 2, stamps: ['bird'] }, { _id: 3, stamps: [] }, { _id: 4, stamps: ['tree', 'bird', 'boat'] }]
const DAYS = [{ _id: 1, day: 'Monday', temp: -4 }, { _id: 2, day: 'Tuesday', temp: 0 }, { _id: 3, day: 'Wednesday', temp: 9 }, { _id: 4, day: 'Thursday', temp: 10 }]
const VISITORS = [{ _id: 1, age: 4 }, { _id: 2, age: 15 }, { _id: 3, age: 16 }, { _id: 4, age: 64 }, { _id: 5, age: 65 }, { _id: 6, age: 91 }]

const test = {
  questions: [
    ask('What does `$match` do in a pipeline?', ['It lets only matching documents through to the next stage', 'It joins two collections', 'It counts the matches', 'It sorts the documents'], 'It takes the same filters as `find`. Put it first, so the rest has less to do.'),
    ask('What’s the difference between `\'kind\'` and `\'$kind\'` in a stage?', ['`\'$kind\'` is the value of the field, `\'kind\'` is just a text', 'There’s none', '`\'$kind\'` is a variable from your code', '`\'kind\'` is faster'], 'Without the `$`, all documents would land in one group, called “kind”.'),
    ask('A trip has 3 sales. How many documents come out of `{ $unwind: \'$sales\' }` for this trip?', ['3', '1', '0', '4'], 'One for each item in the list. The other fields are copied to all of them.'),
    ask('And how many for a trip with an empty list of sales?', ['0', '1', 'It’s an error', '1, with `sales: null`'], 'The trip disappears. If you want to keep it, use `preserveNullAndEmptyArrays`.'),
    ask('What does `{ $group: { _id: null, all: { $sum: 1 } } }` give?', ['One document with the number of documents', 'Nothing, because the `_id` is `null`', 'One document for every `_id`', 'An error'], '`_id: null` puts everything into one group, and `$sum: 1` adds 1 for each.'),
    ask('`boundaries: [0, 10, 20]`. In which bucket is a 10?', ['In the one that starts at 10', 'In the one that starts at 0', 'In both', 'In the default'], 'The lower end belongs to the bucket, the upper one doesn’t.'),
    ask('No trip fell into a bucket. What do you see?', ['The bucket is missing from the result', 'The bucket, with a count of 0', '`null`', 'An error'], 'If a chart needs that 0, your code has to add it.'),
    ask('Why does this give an error?', ['`$concat` takes only texts, and `delayMin` is a number', '`$concat` takes only two parts', 'The space is wrong', '`delayMin` needs no `$`'], 'Write `{ $toString: \'$delayMin\' }`.', "{ $concat: ['$delayMin', ' min late'] }"),
    ask('What does `$facet` return?', ['One document, with a list for each name', 'One document for each name', 'A list of numbers', 'Several cursors'], 'Even a single number arrives inside a list.'),
    ask('A report groups by train after `$unwind: \'$sales\'`. Why is the average delay wrong?', ['A trip with many sales counts many times', '`$avg` only works before `$unwind`', 'The delays are gone after `$unwind`', 'It isn’t wrong'], 'Each sale carries a copy of the delay. Add up the list inside the document instead.'),
    ask('You want the 5 best trains by revenue. Which order of stages is right?', ['`$group`, `$sort`, `$limit`', '`$limit`, `$group`, `$sort`', '`$sort`, `$group`, `$limit`', '`$group`, `$limit`, `$sort`'], 'You can’t sort by revenue before you have it, and you can’t cut to 5 before they’re in order.'),
  ],
  tasks: [
    {
      name: 'Kilometres per line', data: { rides: RIDES },
      task: 'From `rides`, take those that are `done`. For each `line`, give the number of `rides` and the total `km`. The `line` is the `_id`.',
      starter: 'db.rides.aggregate([\n  \n])\n',
      solution: "db.rides.aggregate([{ $match: { done: true } }, { $group: { _id: '$line', rides: { $sum: 1 }, km: { $sum: '$km' } } }])",
    },
    {
      name: 'Popular stamps', data: { cards: CARDS },
      task: 'Each document in `cards` has a list of `stamps`. Work out how many `cards` each stamp is on. The stamp is the `_id`. Sort by `cards`, the most first, and then by the `_id`, from A to Z.',
      starter: 'db.cards.aggregate([\n  \n])\n',
      solution: "db.cards.aggregate([{ $unwind: '$stamps' }, { $group: { _id: '$stamps', cards: { $sum: 1 } } }, { $sort: { cards: -1, _id: 1 } }])",
      ordered: true,
    },
    {
      name: 'Weather in words', data: { days: DAYS },
      task: 'For each document in `days`, give only the `day` and a `word`. The word is `freezing` when `temp` is below 0, `cold` when it’s below 10, and `mild` otherwise.',
      starter: 'db.days.aggregate([\n  \n])\n',
      solution: "db.days.aggregate([{ $project: { _id: 0, day: 1, word: { $switch: { branches: [{ case: { $lt: ['$temp', 0] }, then: 'freezing' }, { case: { $lt: ['$temp', 10] }, then: 'cold' }], default: 'mild' } } } }])",
      also: [{ days: [{ _id: 1, day: 'Friday', temp: -0.5 }, { _id: 2, day: 'Saturday', temp: 9.9 }, { _id: 3, day: 'Sunday', temp: 30 }] }],
    },
    {
      name: 'Visitors by age', data: { visitors: VISITORS },
      task: 'Sort the `visitors` by `age` into buckets: 0 to 15, 16 to 64, and `senior` for everyone else. For each, give the number of `people` and the age of the `oldest`.',
      starter: 'db.visitors.aggregate([\n  \n])\n',
      solution: "db.visitors.aggregate([{ $bucket: { groupBy: '$age', boundaries: [0, 16, 65], default: 'senior', output: { people: { $sum: 1 }, oldest: { $max: '$age' } } } }])",
      also: [{ visitors: [{ _id: 1, age: 0 }, { _id: 2, age: 30 }, { _id: 3, age: 31 }] }],
    },
  ],
}

export default { lessons, build, test }
