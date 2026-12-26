// Module 2: documents hold documents and lists. Search those as well.
import { ask, careful, works } from '../../checks.js'
import { both, failing, film, keep } from '../../film.js'
import m1 from './m1.js'
import { APP, appData, appWith, bodyOf, calls, check, CLEAN, docsOf, keyed, on } from './parts.js'

const MEMBERS = [
  { _id: 1, name: 'Ama Boateng', cards: ['student', 'bike'] },
  { _id: 2, name: 'Bram Visser', cards: ['bike'] },
  { _id: 3, name: 'Clara Holm', cards: ['bike', 'student'] },
  { _id: 4, name: 'Dario Conti', cards: ['student', 'family', 'bike'] },
  { _id: 5, name: 'Edith Moore', cards: [] },
]
const ORDERS = [
  { _id: 1, items: [{ what: 'tea', n: 1 }, { what: 'bun', n: 4 }] },
  { _id: 2, items: [{ what: 'tea', n: 3 }] },
  { _id: 3, items: [{ what: 'bun', n: 2 }] },
]
const PROFILES = [
  { _id: 1, name: 'Ama', phone: '0301 22', nickname: 'Ace' },
  { _id: 2, name: 'Bram', phone: null },
  { _id: 3, name: 'Clara', nickname: null },
  { _id: 4, name: 'Dario', phone: '', nickname: 'Dash' },
  { _id: 5, name: 'Edith', phone: '0302 71', nickname: 'Edie' },
]
const STATIONS = [
  { _id: 1, name: 'Calder Bridge', open: true },
  { _id: 2, name: 'Local Street', open: true },
  { _id: 3, name: 'calver moor', open: true },
  { _id: 4, name: 'Caledon Road', open: false },
  { _id: 5, name: 'Westry Park', open: true },
  { _id: 6, name: 'CALLOW HILL', open: true },
]
const FULL = d => d.tags.includes('wifi') && d.tags.includes('quiet')

const lessons = {
  'mongo-lists': {
    mode: 'write', data: { members: MEMBERS },
    story: 'Students with a bike travel free this weekend. The card desk has a list of cards for every member, and a very long queue.',
    learn: [
      '`cards: \'bike\'` fits when the list **contains** a bike card. You know that one already.',
      '`cards: { $all: [\'bike\', \'family\'] }` wants every one of them, in any order. More cards don’t matter.',
      '`cards: { $size: 1 }` wants a list with exactly that many items. It only takes a number, so “more than 1” doesn’t work here.',
      'Careful: `cards: [\'bike\', \'family\']` means exactly this list, in this order, and nothing else.',
    ],
    example: "db.trains.find({\n  tags: { $all: ['quiet', 'wifi'] }\n})",
    visual: film('trains', ['name', 'tags'], docsOf('trains', [1, 2, 3, 6]), 'docs')
      .step([1], 'Each train has a list of tags.')
      .step([2], 'Does the list hold `quiet`? Two trains are out.', both(failing(d => d.tags.includes('quiet')), { hot: ['tags'] }))
      .step([2], 'And `wifi` as well? Both still fit. Kestrel’s cafe is no problem, and neither is the order.', both(failing(FULL), { hot: ['tags'] }))
      .step([1, 3], 'Two trains have both.', keep(FULL)).done({ only: { trains: [1, 2, 3, 6] } }),
    task: 'Find the `members` who have both a `student` and a `bike` card, and no other cards.',
    starter: 'db.members.find({\n  \n})\n',
    solution: "db.members.find({ cards: { $all: ['student', 'bike'], $size: 2 } })",
    also: [{ members: [{ _id: 1, cards: ['student', 'student'] }, { _id: 2, cards: ['bike', 'student'] }, { _id: 3, cards: ['student', 'bike', 'senior'] }, { _id: 4 }] }],
    hints: ['Two things must be true of the same field: `$all` and `$size`. Both go into the same brackets after `cards:`.', '`$all: [\'student\', \'bike\']` finds everyone with both cards. Dario has a third one.', '`cards: { $all: [\'student\', \'bike\'], $size: 2 }`'],
    takeaway: 'One value means “contains”, `$all` means “contains all of these”, and a whole list means “is exactly this”.',
  },
  'mongo-elem': {
    mode: 'write', collections: ['trips'], data: { orders: ORDERS },
    story: 'The office wants all trips that sold a first class ticket for less than 80. The first try also found a trip whose only cheap ticket was in standard class.',
    learn: [
      'With a dot you look at **all** items at once: `\'items.what\': \'tea\', \'items.n\': { $gte: 3 }` fits if some item is tea, and some item has 3 or more. They don’t have to be the same item!',
      '`items: { $elemMatch: { what: \'tea\', n: { $gte: 3 } } }` wants **one** item that fits both.',
      'So as soon as two rules are about the same item, use `$elemMatch`.',
    ],
    example: "db.orders.find({\n  items: {\n    $elemMatch: { what: 'tea', n: { $gte: 3 } }\n  }\n})",
    visual: film('orders', ['_id', 'items'], keyed(ORDERS), 'docs')
      .step([1], 'Three orders from the station cafe. Who wants three teas or more?')
      .step([3], 'Order 1 has a tea, and it has a 4. But the 4 belongs to the buns. No single item fits both rules.', { off: [1] })
      .step([3], 'In order 2, one item is tea **and** has 3. That’s a match.', { off: [1], hot: ['items'] })
      .step([3], 'Order 3 has no tea at all.', { off: [1, 3] })
      .step([1, 5], 'One order is left.', keep(d => d._id === 2)).done(),
    task: 'Find the trips with at least one ticket in `sales` that was `first` class **and** had a `price` below 80.',
    starter: "// This finds too many.\ndb.trips.find({\n  'sales.class': 'first',\n  'sales.price': { $lt: 80 }\n})\n",
    solution: "db.trips.find({ sales: { $elemMatch: { class: 'first', price: { $lt: 80 } } } })",
    also: [{ trips: [{ _id: 1, sales: [{ class: 'first', price: 80 }, { class: 'standard', price: 10 }] }, { _id: 2, sales: [{ class: 'standard', price: 10 }, { class: 'first', price: 79 }] }, { _id: 3, sales: [] }] }],
    hints: ['Run the starter first, and look at trip 101. Its first class ticket cost 84.', 'Now there’s only one field in the filter: `sales: { $elemMatch: { … } }`.', 'Inside, write the two rules without `sales.` in front: `class: \'first\', price: { $lt: 80 }`.'],
    takeaway: 'Two rules for the same item need `$elemMatch`. Without it you get wrong results that look right, and that’s the worst kind.',
  },
  'mongo-exists': {
    mode: 'write', data: { profiles: PROFILES },
    story: 'Tonight the last train is cancelled, and the app sends a text to everyone. First, find out whom it can’t reach.',
    learn: [
      'Documents don’t need the same fields. A field can be **missing**, be `null`, or hold an empty text. Those are three different things.',
      '`{ nickname: null }` finds the first two: those where it’s `null`, and those where it’s missing.',
      '`{ nickname: { $exists: false } }` finds only the missing ones.',
      '`{ nickname: { $ne: null } }` finds everyone who has a value there, even if that’s an empty text.',
    ],
    example: 'db.profiles.find({\n  nickname: { $exists: false }\n})',
    visual: film('profiles', ['name', 'nickname'], keyed(PROFILES).slice(0, 4), 'docs')
      .step([1], 'Four profiles. Bram has never seen the box for a nickname, so his document has no such field.')
      .step([2], 'Ama and Dario have the field, with a value. They’re out.', { off: [1, 4], hot: ['nickname'] })
      .step([2], 'Clara emptied hers again. The field is still there, and holds `null`. So for `$exists`, it exists.', { off: [1, 3, 4], hot: ['nickname'] })
      .step([1, 3], 'Only Bram is left. `{ nickname: null }` would have found Clara as well.', keep(d => d._id === 2)).done({ only: { profiles: [1, 2, 3, 4] } }),
    task: 'Find all `profiles` without a usable `phone`. For some the field is missing, for some it’s `null`, and for some it’s an empty text.',
    starter: 'db.profiles.find({\n  \n})\n',
    solution: "db.profiles.find({ phone: { $in: [null, ''] } })",
    also: [{ profiles: [{ _id: 1, phone: ' ' }, { _id: 2, phone: 0 }, { _id: 3 }, { _id: 4, phone: '' }, { _id: 5, phone: null }] }],
    hints: ['`{ phone: null }` already gets two of the three cases.', 'You want `null` or an empty text. For several good values of one field, there’s `$in`.', '`phone: { $in: [null, \'\'] }`'],
    takeaway: 'Decide what “empty” means before you ask for it. `null` finds missing fields too, and an empty text is neither.',
  },
  'mongo-regex': {
    mode: 'write', data: { stations: STATIONS },
    story: 'The search box in the app should help after three letters. Somebody just typed “cal”, and is looking at you.',
    learn: [
      'Between slashes, you write a **pattern**: `{ name: /bridge/ }` finds every name with `bridge` in it.',
      '`^` stands for the start and `$` for the end: `/^West/` starts with West, `/Park$/` ends with Park.',
      'An `i` after the pattern ignores capitals: `/bridge/i` also finds `Calder Bridge`.',
      'If the text is in a variable, write `{ name: { $regex: text, $options: \'i\' } }`.',
    ],
    example: 'db.stations.find({\n  name: /ca/i,\n  open: false\n})',
    visual: film('stations', ['name', 'open'], keyed(STATIONS), 'docs')
      .step([1], 'Six stations, and nobody agreed on capitals.')
      .step([2], 'Which names have `ca` somewhere? With `i`, `CA` counts too. Local Street has it in the middle.', both(failing(d => /ca/i.test(d.name)), { hot: ['name'] }))
      .step([3], 'And of those, only the ones that aren’t open.', both(failing(d => /ca/i.test(d.name) && !d.open), { hot: ['open'] }))
      .step([1, 4], 'One station is left.', keep(d => /ca/i.test(d.name) && !d.open)).done(),
    task: 'Find the `stations` that are `open` and whose `name` **starts** with `cal`, in small letters or capitals.',
    starter: 'db.stations.find({\n  \n})\n',
    solution: 'db.stations.find({ open: true, name: /^cal/i })',
    also: [{ stations: [{ _id: 1, name: 'Old Calder', open: true }, { _id: 2, name: 'cAlm Bay', open: true }, { _id: 3, name: 'Cal', open: false }] }],
    hints: ['Start with `open: true`. That’s a normal field.', 'Local Street has `cal` in it, but doesn’t start with it. For the start there’s `^`.', '`name: /^cal/i`'],
    takeaway: 'A pattern searches inside texts. If users type it, make sure their dots and brackets are just dots and brackets. You’ll do that in the build.',
  },
}

const search = `const MOST = 20
const TRIP = { from: 1, to: 1, departsAt: 1, seatsLeft: 1 }

/** Puts a backslash before every character with a meaning in patterns. */
const plain = text => text.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&')

/** The trips on sale that fit a filter, soonest first. */
async function tripsOnSale(db, filter) {
  return await db.collection('trips')
    .find({ status: 'scheduled', ...filter }, { projection: TRIP })
    .sort({ departsAt: 1, _id: 1 })
    .toArray()
}

/** Searches by whatever was filled in: from, to, and how many seats are needed. */
async function searchTrips(db, { from, to, seats } = {}) {
  const filter = {}
  if (from) filter.from = { $eq: from }
  if (to) filter.to = { $eq: to }
  if (seats) filter.seatsLeft = { $gte: seats }
  return await tripsOnSale(db, filter)
}

/** Trips with a fare of that class, for that price or less. */
async function tripsWithFare(db, fareClass, mostPrice) {
  return await tripsOnSale(db, {
    fares: { $elemMatch: { class: fareClass, price: { $lte: mostPrice } } },
  })
}

/** Passengers with this text anywhere in their name. */
async function searchPassengers(db, text) {
  const words = text.trim()
  if (words === '') return []
  return await db.collection('passengers')
    .find({ name: { $regex: plain(words), $options: 'i' } }, { projection: { name: 1, tier: 1 } })
    .sort({ name: 1 })
    .limit(MOST)
    .toArray()
}

/** Passengers who like all of these things. */
async function passengersWhoLike(db, interests) {
  return await db.collection('passengers')
    .find({ interests: { $all: interests } }, { projection: { name: 1 } })
    .sort({ name: 1 })
    .toArray()
}

/** Passengers without an email or without a home. null also finds missing fields. */
async function incompleteProfiles(db) {
  return await db.collection('passengers')
    .find({ $or: [{ email: null }, { home: null }] }, { projection: { name: 1 } })
    .sort({ name: 1 })
    .toArray()
}

module.exports = { searchTrips, tripsWithFare, searchPassengers, passengersWhoLike, incompleteProfiles }
`

const trip = id => { const { _id, from, to, departsAt, seatsLeft } = appData().trips.find(t => t._id === id); return { _id, from, to, departsAt, seatsLeft } }
const who = (id, tier) => { const p = appData().passengers.find(x => x._id === id); return { _id: id, name: p.name, ...(tier && { tier: p.tier }) } }

const build = {
  ...APP,
  intro: 'People type half a name, fill in one box of three, and expect an answer. Your search has to cope with all of it, and with brackets in names.',
  steps: [
    'Everything goes into `search.js`. Start with `searchTrips(db, { from, to, seats })`. It gives the trips that are `scheduled`, the soonest first, with `_id`, `from`, `to`, `departsAt` and `seatsLeft`. `seats` is how many must be left, at least.',
    'All three are optional. So build the filter piece by piece: `if (from) filter.from = …`. Don’t just pass on `{ from }`. When it’s `undefined`, the driver sends `null`, and that finds trips without a `from`.',
    '`tripsWithFare(db, fareClass, mostPrice)` finds the scheduled trips that have a fare of this class for this price or less. It gives the same fields, in the same order.',
    '`searchPassengers(db, text)` finds names that contain the text, in small letters or capitals. Give `_id`, `name` and `tier`, sorted by name, and never more than 20. For an empty text, or one with only spaces, return an empty list.',
    'In a pattern, `.` `(` and `+` have a meaning. So put a backslash before each of them: `text.replace(/[.*+?^${}()|[\\]\\\\]/g, \'\\\\$&\')`. Then a search for `(rob` finds Bo (Robert) Rask, instead of crashing.',
    '`passengersWhoLike(db, interests)` finds passengers who like **all** things in that list. `incompleteProfiles(db)` finds those without an `email` or without a `home`. Both give `_id` and `name`, sorted by name.',
  ],
  adds: { 'search.js': 'async function searchTrips(db, { from, to, seats } = {}) {\n  const filter = { status: \'scheduled\' }\n\n}\n\nasync function tripsWithFare(db, fareClass, mostPrice) {\n\n}\n\nasync function searchPassengers(db, text) {\n\n}\n\nasync function passengersWhoLike(db, interests) {\n\n}\n\nasync function incompleteProfiles(db) {\n\n}\n\nmodule.exports = { searchTrips, tripsWithFare, searchPassengers, passengersWhoLike, incompleteProfiles }\n' },
  solution: { ...m1.build.solution, 'search.js': search },
  checks: [
    ...works(
      calls('Trips from one station to another', 'search.js searchTrips', [[{ from: 'Harbour Gate', to: 'Northam Central' }], [trip(109)]]),
      calls('Trips with enough seats', 'search.js searchTrips', [[{ from: 'Northam Central', seats: 2 }], [trip(107)]], [[{ from: 'Northam Central', seats: 3 }], []]),
      calls('Trips with a cheap fare in one class', 'search.js tripsWithFare', [['first', 90], [trip(107)]], [['standard', 24], [trip(108), trip(110)]]),
      calls('Passengers by a part of their name', 'search.js searchPassengers', [['ara'], [who(1, true), who(3, true)]], [['ROMANO'], [who(3, true)]]),
      calls('Passengers who like all of these', 'search.js passengersWhoLike', [[['cafe', 'quiet']], [who(1), who(7)]], [['bikes'].map(x => [x]), [who(4), who(6)]]),
      calls('Profiles that aren’t complete', 'search.js incompleteProfiles', [[], [who(3), who(5), who(6)]]),
    ),
    ...careful(
      calls('Boxes left empty don’t count', 'search.js searchTrips', [[{}], [107, 108, 109, 110].map(trip)], [[{ to: 'Harbour Gate' }], [trip(107), trip(108)]], [[{ from: '', to: 'Harbour Gate' }], [trip(107), trip(108)]]),
      check('A search field can’t bring its own operator', async t => {
        const found = await t.call('search.js searchTrips', { from: { $ne: 'Harbour Gate' } }).catch(() => [])
        t.assert.ok(found.map(d => d._id).join() !== '107,108,110', 'searchTrips(db, { from: { $ne: \'Harbour Gate\' } }) used the $ne that came from outside. Write filter.from = { $eq: from }, so it’s compared as a plain value.')
      }),
      calls('Dots and brackets are just characters', 'search.js searchPassengers', [['(rob'], [who(7, true)]], [['.'], []], [['b.n'], []]),
      calls('An empty search finds nobody', 'search.js searchPassengers', [[''], []], [['   '], []]),
      on({ passengers: Array.from({ length: 30 }, (_, i) => ({ _id: i + 1, name: `Traveller ${String(i + 1).padStart(2, '0')}`, tier: 'standard' })) }, check('There are never more than 20 passengers', async t => {
        const found = await t.call('search.js searchPassengers', 'travel')
        t.assert.equal(found.length, 20, 'the number of passengers found for “travel”')
        t.assert.equal(found[0].name, 'Traveller 01', 'the first of them')
      })),
      on(appWith({ trips: { 107: { fares: [{ class: 'first', price: 95 }, { class: 'standard', price: 40 }] } } }), calls('Class and price belong to the same fare', 'search.js tripsWithFare', [['first', 90], []])),
      calls('An empty list of interests finds nobody', 'search.js passengersWhoLike', [[[]], []]),
    ),
    ...CLEAN(
      ['The filter is built, not copied', (code, files) => (bodyOf(files['search.js'], 'searchTrips').match(/\.find\(/g) ?? []).length <= 1, 'Don’t write a `find` for each case. Start with one filter, and add a field to it when that box is filled in.'],
      ['The database does the searching', (code, files) => !/\.filter\(/.test(files['search.js'] ?? ''), 'Don’t fetch documents to throw some away with `.filter(…)`. Put it into the question instead.'],
    ),
  ],
  hints: [
    'In `searchTrips`, start with `const filter = { status: \'scheduled\' }`. Then add lines like `if (from) filter.from = { $eq: from }` and `if (seats) filter.seatsLeft = { $gte: seats }`. At the end, one `find(filter, …)`.',
    'For the fares, two rules must fit one item: `fares: { $elemMatch: { class: fareClass, price: { $lte: mostPrice } } }`. For the interests it’s `{ $all: interests }`.',
    'In `searchPassengers`, begin with `const words = text.trim()` and `if (words === \'\') return []`. Then look for `{ name: { $regex: plain(words), $options: \'i\' } }`, where `plain` is the function that adds the backslashes.',
  ],
  takeaway: 'Searching looks easy until real people do it. Yours handles empty boxes, odd characters and nosy visitors, and always leaves the work to the database.',
}

const PARCELS = [{ _id: 1, from: { city: 'Calder' }, stickers: ['cold', 'fragile'] }, { _id: 2, from: { city: 'Calder' }, stickers: ['cold'] }, { _id: 3, from: { city: 'Westry' }, stickers: ['fragile', 'cold'] }, { _id: 4, from: { city: 'Calder' }, stickers: ['fragile', 'heavy', 'cold'] }]
const REPORTS = [{ _id: 1, train: 'Kestrel', votes: [{ about: 'noise', stars: 4 }, { about: 'seats', stars: 1 }] }, { _id: 2, train: 'Heron', votes: [{ about: 'noise', stars: 2 }] }, { _id: 3, train: 'Wren', votes: [{ about: 'seats', stars: 5 }, { about: 'noise', stars: 1 }] }, { _id: 4, train: 'Swift', votes: [] }]
const LETTERS = [{ _id: 1, day: 14, about: 'Lost scarf', answer: 'Found it' }, { _id: 2, day: 3, about: 'Cold tea' }, { _id: 3, day: 9, about: 'Loud geese', answer: null }, { _id: 4, day: 1, about: 'Nice driver', answer: 'Thank you' }]
const LOCKERS = [{ _id: 1, code: 'B-12', items: [] }, { _id: 2, code: 'AB-3', items: [] }, { _id: 3, code: 'B-40', items: ['umbrella'] }, { _id: 4, code: 'b-7', items: [] }, { _id: 5, code: 'B-9', items: [] }]

const test = {
  questions: [
    ask('Which filter finds passengers who live in Calder?', ["`{ 'home.city': 'Calder' }`", "`{ home.city: 'Calder' }`", "`{ home: 'Calder' }`", "`{ city: 'Calder' }`"], 'A name with a dot needs quotes, because JavaScript wouldn’t understand it without them.'),
    ask('A train has `tags: [\'wifi\', \'cafe\']`. Which filter does **not** find it?', ["`{ tags: ['cafe', 'wifi'] }`", "`{ tags: 'cafe' }`", "`{ tags: { $all: ['cafe', 'wifi'] } }`", "`{ tags: { $size: 2 } }`"], 'A whole list must be exactly the same, order included. `$all` doesn’t care about the order.'),
    ask('Does this filter find the order below it?', ['Yes: some item is tea, and some item has 3 or more', 'No, because the tea has only 1', 'No, dots don’t work in lists', 'Only if the tea comes first'], 'The two rules may be met by two different items. To want both in one item, use `$elemMatch`.', "{ 'items.what': 'tea', 'items.n': { $gte: 3 } }\n\n{ items: [{ what: 'tea', n: 1 },\n          { what: 'bun', n: 4 }] }"),
    ask('Who does `{ email: null }` find?', ['Those with `null`, and those without the field', 'Only those with `null`', 'Only those without the field', 'Those with an empty text'], 'For MongoDB, a missing field counts as `null` here.'),
    ask('How do you find only documents that don’t have the field `email` at all?', ['`{ email: { $exists: false } }`', '`{ email: null }`', '`{ email: undefined }`', "`{ email: '' }`"], 'The second one also finds documents where the email is `null`.'),
    ask('What does `/^Mill/` find?', ['Texts that start with Mill', 'Texts that end with Mill', 'Texts that don’t contain Mill', 'Only the text Mill'], '`^` stands for the start of the text, and `$` for its end.'),
    ask('Somebody searches for `b.n`. You use it as a pattern without changing it. What happens?', ['It also finds Ben, because `.` stands for any character', 'It finds only names with a dot', 'It crashes', 'It finds nothing'], 'A `(` would even crash. So put a backslash before the special characters first.'),
    ask('`from` is `undefined`. What does this do in Node.js?', ['It finds trips where `from` is missing or `null`', 'It finds all trips', 'It crashes', 'It ignores the filter'], 'The driver sends `null` instead. So add a field to the filter only when you have a value for it.', "db.collection('trips').find({ from: from })"),
    ask('Which passengers does `{ interests: { $size: 0 } }` find?', ['Those with an empty list', 'Those without the field', 'Both', 'Those whose list holds a 0'], 'A missing field isn’t an empty list.'),
    ask('What does `{ interests: { $in: [\'cafe\', \'wifi\'] } }` mean when `interests` is a list?', ['It contains at least one of them', 'It contains both', 'It’s exactly this list', 'It contains neither'], 'For both, use `$all`.'),
    ask('How do you ignore capitals in a pattern?', ['`/calder/i`', '`/Calder/`', '`/calder/g`', '`/^calder$/`'], 'With `$regex`, the same thing is written `$options: \'i\'`.'),
  ],
  tasks: [
    {
      name: 'Handle with care', data: { parcels: PARCELS },
      task: 'Find the `parcels` whose `from` has the `city` `Calder`, and whose `stickers` include both `fragile` and `cold`.',
      starter: 'db.parcels.find({\n  \n})\n',
      solution: "db.parcels.find({ 'from.city': 'Calder', stickers: { $all: ['fragile', 'cold'] } })",
      also: [{ parcels: [{ _id: 1, from: { city: 'Calder' }, stickers: ['fragile'] }, { _id: 2, from: { city: 'Calder' }, stickers: ['cold', 'fragile', 'gift'] }, { _id: 3, from: { city: 'Northam' }, stickers: ['cold', 'fragile'] }] }],
    },
    {
      name: 'Too noisy', data: { reports: REPORTS },
      task: 'Each document in `reports` has a list of `votes`. Find the reports with a vote `about` `noise` that gave 2 `stars` or fewer.',
      starter: 'db.reports.find({\n  \n})\n',
      solution: "db.reports.find({ votes: { $elemMatch: { about: 'noise', stars: { $lte: 2 } } } })",
      also: [{ reports: [{ _id: 1, votes: [{ about: 'noise', stars: 3 }, { about: 'food', stars: 1 }] }, { _id: 2, votes: [{ about: 'noise', stars: 2 }] }] }],
    },
    {
      name: 'Still waiting', data: { letters: LETTERS },
      task: 'Find the `letters` that have no `answer` yet: it’s missing, or it’s `null`. Show only `day` and `about`, with the lowest `day` first.',
      starter: 'db.letters.find()\n',
      solution: 'db.letters.find({ answer: null }, { _id: 0, day: 1, about: 1 }).sort({ day: 1 })',
      ordered: true,
      also: [{ letters: [{ _id: 1, day: 5, about: 'A', answer: '' }, { _id: 2, day: 4, about: 'B' }, { _id: 3, day: 2, about: 'C', answer: null }] }],
    },
    {
      name: 'Empty lockers', data: { lockers: LOCKERS },
      task: 'Find the `lockers` whose `code` starts with a capital `B`, and whose list of `items` is empty.',
      starter: 'db.lockers.find({\n  \n})\n',
      solution: 'db.lockers.find({ code: /^B/, items: { $size: 0 } })',
      also: [{ lockers: [{ _id: 1, code: 'CB', items: [] }, { _id: 2, code: 'B', items: [] }, { _id: 3, code: 'B1' }, { _id: 4, code: 'b2', items: [] }] }],
    },
  ],
}

export default { lessons, build, test }
