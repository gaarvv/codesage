// Module 1: ask for documents by example.
import { ask, careful, works } from '../../checks.js'
import { both, failing, film, keep, watch } from '../../film.js'
import { APP, bodyOf, calls, check, CLEAN, docsOf, on } from './parts.js'

const lessons = {
  'mongo-in': {
    mode: 'write', collections: ['trips'],
    story: 'A storm warning for the coast. Control wants every trip that’s in trouble, but the crew at Northam Central can look after themselves.',
    learn: [
      '`$or` takes a **list of filters**. A document gets in when at least one of them fits: `$or: [{ tier: \'gold\' }, { points: { $gte: 700 } }]`.',
      'For one field with several good values, `$in` is shorter: `status: { $in: [\'arrived\', \'cancelled\'] }`.',
      '`$ne` means “not this”, and `$nin` means “none of these”.',
      'Everything next to `$or` still has to be true as well.',
    ],
    example: "db.passengers.find({\n  $or: [\n    { tier: 'gold' },\n    { points: { $gte: 700 } }\n  ],\n  name: { $ne: 'Dev Malhotra' }\n})",
    visual: film('passengers', ['name', 'tier', 'points'], docsOf('passengers'), 'docs')
      .step([3], 'The first filter in the list lets in everyone with gold.', both(failing(d => d.tier === 'gold'), { hot: ['tier'] }))
      .step([2, 4], 'The second one looks at the points. Chiara isn’t gold, but she has 720, so `$or` lets her in too.', both(failing(d => d.tier === 'gold' || d.points >= 700), { hot: ['points'] }))
      .step([6], '`$ne` stands outside the list, so it counts for everyone. Dev has to go.', both(failing(d => (d.tier === 'gold' || d.points >= 700) && d.name !== 'Dev Malhotra'), { hot: ['name'] }))
      .step([1, 7], 'Two passengers are left.', keep(d => (d.tier === 'gold' || d.points >= 700) && d.name !== 'Dev Malhotra')).done(),
    task: 'Find the trips that were `cancelled`, or have a `delayMin` of more than 15. Leave out those that start `from` `Northam Central`.',
    starter: 'db.trips.find({\n  $or: [\n    \n  ],\n  \n})\n',
    solution: "db.trips.find({ $or: [{ status: 'cancelled' }, { delayMin: { $gt: 15 } }], from: { $ne: 'Northam Central' } })",
    hints: ['Put two filters in the list, with a comma between them: one about `status`, one about `delayMin`.', '`{ status: \'cancelled\' }, { delayMin: { $gt: 15 } }`', 'After the list, add `from: { $ne: \'Northam Central\' }`.'],
    takeaway: 'Fields in one filter mean “and”. For “or” you need `$or`, and for a list of values `$in`.',
  },
  'mongo-count': {
    mode: 'write', collections: ['trips', 'passengers'],
    story: 'The morning briefing takes one minute, so nobody will read a list of trips. Give them two facts.',
    learn: [
      '`countDocuments({ … })` counts the matches and gives you only a number. The documents stay where they are.',
      '`distinct(\'tier\')` lists the different values of a field, each one once. If the field holds a list, it looks inside.',
      '`distinct` takes a filter as its second part: `distinct(\'tier\', { points: { $gt: 500 } })`.',
      'Don’t fetch documents to count them with `.length`. With a million of them, that’s a million documents over the network for one number.',
    ],
    example: "({\n  gold: db.passengers.countDocuments({ tier: 'gold' }),\n  wishes: db.passengers.distinct('interests', { tier: 'gold' })\n})",
    visual: watch(
      [[1, 4], 'The brackets around `{ … }` make one object, with a name for each fact.', {}],
      [[2], 'Two passengers have gold, Amara and Dev. Only the number 2 travels to you.', { gold: 2 }],
      [[3], 'Now the same two again, but only their `interests`. Those are lists, so `distinct` looks inside.', { Amara: "['quiet', 'cafe']", Dev: "['bikes', 'wifi']" }],
      [[3], 'Each value once, in the order of the alphabet.', { Amara: undefined, Dev: undefined, wishes: "['bikes', 'cafe', 'quiet', 'wifi']" }],
    ),
    task: 'Give the briefing its two facts. `late` is how many trips have a `delayMin` of more than 10. `stations` lists where exactly those trips came `from`, each station once.',
    starter: '({\n  late: db.trips.countDocuments({ }),\n  stations: db.trips.distinct()\n})\n',
    solution: "({ late: db.trips.countDocuments({ delayMin: { $gt: 10 } }), stations: db.trips.distinct('from', { delayMin: { $gt: 10 } }) })",
    also: [{ trips: [{ _id: 1, from: 'Lakeside', delayMin: 11 }, { _id: 2, from: 'Lakeside', delayMin: 90 }, { _id: 3, from: 'Mill Lane', delayMin: 10 }] }],
    rules: [{ test: /^(?![\s\S]*\.length\b)/, message: 'The number is right. But this fetches every late trip, only to count them. Use `countDocuments`.' }],
    hints: ['Both need the same filter: `{ delayMin: { $gt: 10 } }`.', '`distinct` first wants the name of the field, as a text: `distinct(\'from\', …)`.', '`stations: db.trips.distinct(\'from\', { delayMin: { $gt: 10 } })`'],
    takeaway: 'Ask for the answer, not for the documents that contain it.',
  },
}

const passengers = `const MOST = 50
const USUAL = 10

/** How many people use the app. */
async function countPassengers(db) {
  return await db.collection('passengers').countDocuments({})
}

/** One passenger, or null. $eq makes sure the id is only ever a value, never an operator. */
async function findPassenger(db, id) {
  return await db.collection('passengers').findOne({ _id: { $eq: id } })
}

/** The passengers with the most points, highest first. */
async function leaderboard(db, limit = USUAL) {
  const fits = Number.isInteger(limit) && limit >= 1 && limit <= MOST
  return await db.collection('passengers')
    .find({}, { projection: { _id: 0, name: 1, points: 1 } })
    .sort({ points: -1, name: 1 })
    .limit(fits ? limit : USUAL)
    .toArray()
}

module.exports = { countPassengers, findPassenger, leaderboard }
`
const trips = `/** Trips that arrived more than this many minutes late, the worst first. */
async function lateTrips(db, minutes = 10) {
  return await db.collection('trips')
    .find(
      { status: 'arrived', delayMin: { $gt: minutes } },
      { projection: { from: 1, to: 1, delayMin: 1 } },
    )
    .sort({ delayMin: -1, _id: 1 })
    .toArray()
}

/** Every station that trips leave from or go to, from A to Z. */
async function stationNames(db) {
  const from = await db.collection('trips').distinct('from')
  const to = await db.collection('trips').distinct('to')
  return [...new Set([...from, ...to])].sort()
}

module.exports = { lateTrips, stationNames }
`
const LEADERS = [['Dev Malhotra', 1980], ['Amara Osei', 1240], ['Chiara Romano', 720], ['Bo (Robert) Rask', 640], ['Grace Nakamura', 640], ['Ben Whitlock', 310], ['Elin Strand', 95]].map(([name, points]) => ({ name, points }))
const CROWD = Array.from({ length: 60 }, (_, i) => ({ _id: i + 1, name: `Passenger ${i + 1}`, points: 1000 - i, tier: 'standard' }))

const build = {
  ...APP,
  intro: 'The passenger app needs somebody who knows how to ask for its data. You write the functions, and its screens will call them. By the end of the course, that’s a complete data layer that works with a real MongoDB.',
  steps: [
    'Your code runs in Node.js now, and there, three things differ from the shell. Write `db.collection(\'passengers\')` instead of `db.passengers`. Put `await` in front, because the database is somewhere else. And end a `find` with `.toArray()`. `countPassengers` shows how that looks, and how a file hands out its functions with `module.exports`.',
    'In `passengers.js`, write `findPassenger(db, id)`. It returns the whole document of that passenger, or `null`.',
    'Write `leaderboard(db, limit)`: only the `name` and `points` of the passengers with the most points, highest first. If two have the same points, sort them by name. In Node.js, the fields go into `find({}, { projection: { … } })`.',
    'The `limit` is 10 if nobody gives one, or if it isn’t a whole number from 1 to 50.',
    'In `trips.js`, write `lateTrips(db, minutes)`: the trips that have `arrived` more than that many minutes late, the worst first. Give `_id`, `from`, `to` and `delayMin`. Without `minutes`, use 10.',
    'Write `stationNames(db)`: the name of every station that trips go `from` or `to`, each one once, from A to Z.',
  ],
  adds: {
    'passengers.js': "/** How many people use the app. */\nasync function countPassengers(db) {\n  return await db.collection('passengers').countDocuments({})\n}\n\nasync function findPassenger(db, id) {\n\n}\n\nasync function leaderboard(db, limit) {\n\n}\n\nmodule.exports = { countPassengers, findPassenger, leaderboard }\n",
    'trips.js': 'async function lateTrips(db, minutes) {\n\n}\n\nasync function stationNames(db) {\n\n}\n\nmodule.exports = { lateTrips, stationNames }\n',
  },
  solution: { 'passengers.js': passengers, 'trips.js': trips },
  checks: [
    ...works(
      calls('It finds a passenger by id', 'passengers.js findPassenger', [[2], { _id: 2, name: 'Ben Whitlock', email: 'ben@post.example', tier: 'standard', points: 310, home: { city: 'Northam', zone: 1 }, interests: ['wifi'], favourites: [] }]),
      calls('The leaderboard shows the best three', 'passengers.js leaderboard', [[3], LEADERS.slice(0, 3)]),
      calls('With the same points, names decide', 'passengers.js leaderboard', [[5], LEADERS.slice(0, 5)]),
      calls('Trips that came more than 10 minutes late, the worst first', 'trips.js lateTrips', [[10], [{ _id: 105, from: 'Northam Central', to: 'Westry Park', delayMin: 27 }, { _id: 102, from: 'Northam Central', to: 'Harbour Gate', delayMin: 12 }]], [[20], [{ _id: 105, from: 'Northam Central', to: 'Westry Park', delayMin: 27 }]]),
      calls('Every station once, from A to Z', 'trips.js stationNames', [[], ['Calder Bridge', 'Harbour Gate', 'Lakeside', 'Northam Central', 'Westry Park']]),
    ),
    ...careful(
      calls('Nobody found gives null', 'passengers.js findPassenger', [[99], null], [['2'], null]),
      check('An id that is really a filter finds nobody', async t => {
        const found = await t.call('passengers.js findPassenger', { $ne: null })
        t.assert.ok(found === null || found === undefined, `findPassenger(db, { $ne: null }) gave the profile of ${found?.name}. An id that comes from the web can be an object, and then it works as a filter. Write { _id: { $eq: id } }, so it’s compared as a plain value.`)
      }),
      calls('Trips that didn’t arrive aren’t late', 'trips.js lateTrips', [[30], []]),
      calls('Without a number, more than 10 minutes counts as late', 'trips.js lateTrips', [[], [{ _id: 105, from: 'Northam Central', to: 'Westry Park', delayMin: 27 }, { _id: 102, from: 'Northam Central', to: 'Harbour Gate', delayMin: 12 }]]),
      check('A strange limit gives the usual 10', async t => {
        for (const limit of [undefined, 0, -3, 2.5, 51, 'all']) {
          const { length } = await t.call('passengers.js leaderboard', limit)
          t.assert.ok(length === 10, `leaderboard(db, ${JSON.stringify(limit)}) gave ${length} passengers instead of 10.${limit === 0 ? ' For MongoDB, limit(0) means no limit at all!' : ''}`)
        }
        t.assert.equal((await t.call('passengers.js leaderboard', 50)).length, 50, 'the number of passengers for a limit of 50')
      }, { data: { passengers: CROWD } }),
      check('An empty database is fine', async t => {
        t.assert.equal(await t.call('passengers.js leaderboard', 3), [], 'the leaderboard')
        t.assert.equal(await t.call('trips.js lateTrips', 10), [], 'the late trips')
        t.assert.equal(await t.call('trips.js stationNames'), [], 'the stations')
      }, { data: { passengers: [], trips: [] } }),
      on({ trips: [{ _id: 1, from: 'Mill Lane', to: 'Abbey Fields' }] }, calls('A new station shows up by itself', 'trips.js stationNames', [[], ['Abbey Fields', 'Mill Lane']])),
    ),
    ...CLEAN(
      ['The database sorts and limits', (code, files) => { const text = bodyOf(files['passengers.js'], 'leaderboard'); return /\.sort\(\s*\{/.test(text) && /\.limit\(/.test(text) && !/\.slice\(/.test(text) }, 'Let MongoDB do it: `.sort({ … }).limit(…)`. Otherwise all passengers travel to your app, and most of them for nothing.'],
      ['It fetches only the fields it needs', (code, files) => /projection/.test(files['passengers.js'] ?? '') && /projection/.test(files['trips.js'] ?? ''), 'Use `projection` to pick the fields, instead of fetching everything and picking them in JavaScript.'],
    ),
  ],
  hints: [
    '`findPassenger` is one line: `return await db.collection(\'passengers\').findOne({ _id: { $eq: id } })`. `lateTrips` is your filter from “Later than ten minutes”, with `minutes` in place of the number.',
    'For the leaderboard: `.find({}, { projection: { _id: 0, name: 1, points: 1 } }).sort({ points: -1, name: 1 }).limit(…).toArray()`. A test for the limit is `Number.isInteger(limit) && limit >= 1 && limit <= 50`.',
    'For the stations, ask `distinct(\'from\')` and `distinct(\'to\')`. `[...new Set([...from, ...to])]` puts them together and drops the doubles, and `.sort()` brings them in order.',
  ],
  takeaway: 'These are functions that any Node.js server can use. And you closed a hole that real apps have been robbed through: an id that isn’t just an id.',
}

const GUESTS = [{ _id: 1, name: 'Ada', table: 4, meal: 'fish' }, { _id: 2, name: 'Bo', table: 2, meal: 'soup' }, { _id: 3, name: 'Cy', table: 4, meal: 'pasta' }, { _id: 4, name: 'Di', table: 7, meal: 'fish' }]
const LOST = [{ _id: 1, what: 'Umbrella', found: 'Mill Lane', days: 3 }, { _id: 2, what: 'Tuba', found: 'Lakeside', days: 40 }, { _id: 3, what: 'Left shoe', found: 'Mill Lane', days: 95 }, { _id: 4, what: 'Umbrella', found: 'Westry Park', days: 12 }]

const test = {
  questions: [
    ask('What does `db.trains.find({})` return?', ['Every train', 'Nothing', 'An error', 'The first train'], 'An empty filter asks for nothing special, so everything fits.'),
    ask('Which filter finds trips with a delay of 10 minutes or more?', ['`{ delayMin: { $gte: 10 } }`', '`{ delayMin: { $gt: 10 } }`', '`{ delayMin >= 10 }`', '`{ $gte: { delayMin: 10 } }`'], 'The operator goes inside the field. `$gt` would leave out exactly 10.'),
    ask('Who does this find?', ['Gold passengers from zone 2 only', 'Everyone with gold, and everyone from zone 2', 'Nobody', 'It’s an error: a filter has one field'], 'All fields in one filter must fit.', "db.passengers.find({\n  tier: 'gold',\n  zone: 2\n})"),
    ask('You want trips that are `arrived` or `cancelled`. What’s the shortest filter?', ["`{ status: { $in: ['arrived', 'cancelled'] } }`", "`{ status: 'arrived', status: 'cancelled' }`", "`{ status: ['arrived', 'cancelled'] }`", "`{ status: 'arrived' || 'cancelled' }`"], 'The second one has the same field twice, and in JavaScript the last one wins. So it only finds cancelled trips.'),
    ask('What comes back?', ['`name` and `_id`', 'Only `name`', 'Everything but `name`', 'An error'], '`_id` always comes along, unless you say `_id: 0`.', 'db.trains.find({}, { name: 1 })'),
    ask('How do you get the five most expensive tickets?', ['`.sort({ price: -1 }).limit(5)`', '`.sort({ price: 1 }).limit(5)`', '`.limit(5)`', '`.find({ price: 5 })`'], '`-1` puts the highest first. MongoDB always sorts before it limits.'),
    ask('What does `db.trips.distinct(\'status\')` give?', ['A list like `[\'arrived\', \'cancelled\']`', 'The number of trips for each status', 'All trips, sorted by status', 'The first status'], 'Each value once. For the numbers, you’ll use a pipeline later.'),
    ask('You need the number of late trips. Why is `countDocuments` better than `find(…).toArray()` and `.length`?', ['Only a number travels over the network', 'It’s more exact', '`.length` doesn’t work on lists of documents', 'It isn’t better'], 'The other way fetches every late trip, only to throw it away.'),
    ask('A web page sends an id, and somebody sends `{ $ne: null }` instead. What does this find?', ['The first passenger with any id at all', 'Nothing', 'The passenger with the id `$ne`', 'An error, always'], 'The object works as a filter. `{ _id: { $eq: id } }` compares it as a plain value.', 'db.collection(\'passengers\').findOne({ _id: id })'),
    ask('Which documents does `{ kind: { $ne: \'express\' } }` find?', ['Those of another kind, and those without a kind', 'Only those of another kind', 'Only those without a kind', 'All of them'], 'A field that isn’t there isn’t `express` either.'),
    ask('What does `.limit(0)` do?', ['There’s no limit: everything comes back', 'Nothing comes back', 'It’s an error', 'One document comes back'], 'For MongoDB, 0 means “no limit”. That’s a surprise when the number comes from outside.'),
  ],
  tasks: [
    {
      name: 'Table plan', data: { guests: GUESTS },
      task: 'From `guests`, find everyone who sits at table 4 or 7 and doesn’t eat `pasta`.',
      starter: 'db.guests.find({\n  \n})\n',
      solution: "db.guests.find({ table: { $in: [4, 7] }, meal: { $ne: 'pasta' } })",
      also: [{ guests: [{ _id: 1, table: 7, meal: 'pasta' }, { _id: 2, table: 4, meal: 'fish' }, { _id: 3, table: 5, meal: 'fish' }] }],
    },
    {
      name: 'Oldest find', data: { lost: LOST },
      task: 'Things in `lost` that have been there for more than 30 `days` may be sold. Show only their `what` and `days`, the oldest first.',
      starter: 'db.lost.find()\n',
      solution: 'db.lost.find({ days: { $gt: 30 } }, { _id: 0, what: 1, days: 1 }).sort({ days: -1 })',
      ordered: true,
      also: [{ lost: [{ _id: 1, what: 'Hat', days: 30 }, { _id: 2, what: 'Kite', days: 31 }, { _id: 3, what: 'Oar', days: 60 }] }],
    },
    {
      name: 'Umbrella report', data: { lost: LOST },
      task: 'Return one object. `umbrellas` is how many documents in `lost` are an `Umbrella`, and `places` lists where those were `found`, each place once.',
      starter: '({\n  \n})\n',
      solution: "({ umbrellas: db.lost.countDocuments({ what: 'Umbrella' }), places: db.lost.distinct('found', { what: 'Umbrella' }) })",
      also: [{ lost: [{ _id: 1, what: 'Umbrella', found: 'Lakeside' }, { _id: 2, what: 'Umbrella', found: 'Lakeside' }, { _id: 3, what: 'Hat', found: 'Mill Lane' }] }],
    },
    {
      name: 'Rush or rest', data: { guests: GUESTS },
      task: 'From `guests`, find those who eat `fish`, or sit at a table with a number below 3. Sort them by `name`, from Z to A, and show only their `name`.',
      starter: 'db.guests.find({\n  \n})\n',
      solution: "db.guests.find({ $or: [{ meal: 'fish' }, { table: { $lt: 3 } }] }, { _id: 0, name: 1 }).sort({ name: -1 })",
      ordered: true,
      also: [{ guests: [{ _id: 1, name: 'Eva', table: 3, meal: 'soup' }, { _id: 2, name: 'Fay', table: 1, meal: 'soup' }, { _id: 3, name: 'Gus', table: 9, meal: 'fish' }] }],
    },
  ],
}

export default { lessons, build, test }
