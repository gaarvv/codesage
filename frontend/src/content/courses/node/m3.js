// Module 3: an API in Express.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'
import m2 from './m2.js'

const TRIPS = [{ id: 1, to: 'Calder', zones: 2 }, { id: 2, to: 'Westry', zones: 4 }, { id: 3, to: 'Calder', zones: 5 }, { id: 4, to: 'Lakeside', zones: 1 }]
const open = `const express = require('express')
const app = express()
`

const lessons = {
  'node-query': {
    mode: 'write',
    story: 'The list of trips fills three screens. Most people want one town, and preferably not a six-hour ride.',
    learn: [
      'Everything after the `?` in an address ends up in `req.query`. For `/trips?to=Calder` that’s `{ to: \'Calder\' }`.',
      'What isn’t in the address is `undefined`. So first ask whether there’s a filter at all.',
      'The values are always **text**. Turn `\'3\'` into a number with `Number(…)` before you compare.',
      'People type `calder`. Compare both sides in small letters, with `.toLowerCase()`.',
    ],
    example: `const express = require('express')
const app = express()

const books = [
  { title: 'Rails', pages: 90 },
  { title: 'Roads', pages: 300 },
]

app.get('/books', (req, res) => {
  const { minPages } = req.query
  let found = books
  if (minPages) {
    found = found.filter(b => b.pages >= Number(minPages))
  }
  res.json(found)
})

module.exports = app`,
    visual: travel(['browser', 'req.query', 'your route'],
      [9, 0, '/books?minPages=100', 'The address carries a filter.'],
      [10, 1, '{ minPages: "100" }', 'Express cuts it up for you. The value is text.'],
      [[11, 12], 2, 'minPages is there', 'All books at first. There’s a filter, so go into the block.'],
      [13, 2, '300 >= 100', '`Number` turns the text into 100. Only the long book passes.'],
      [15, 0, '[{ title: "Roads" }]', 'One book goes back.', { tone: 'good' }],
      [[9, 11], 0, '/books', 'Without a filter, the block is skipped, and all books go back.', { tone: 'good' }],
    ),
    task: 'Let `GET /trips` understand two filters. `?to=calder` keeps the trips to that town, whatever the capitals. `?maxZones=3` keeps the trips of at most 3 zones. Both can be used together.',
    starter: `${open}
const trips = [
  { id: 1, to: 'Calder', zones: 2 },
  { id: 2, to: 'Westry', zones: 4 },
  { id: 3, to: 'Calder', zones: 5 },
  { id: 4, to: 'Lakeside', zones: 1 },
]

app.get('/trips', (req, res) => {
  res.json(trips)
})

module.exports = app
`,
    solution: `${open}
const trips = [
  { id: 1, to: 'Calder', zones: 2 },
  { id: 2, to: 'Westry', zones: 4 },
  { id: 3, to: 'Calder', zones: 5 },
  { id: 4, to: 'Lakeside', zones: 1 },
]

app.get('/trips', (req, res) => {
  const { to, maxZones } = req.query
  let found = trips
  if (to) {
    found = found.filter(t => t.to.toLowerCase() === to.toLowerCase())
  }
  if (maxZones) {
    found = found.filter(t => t.zones <= Number(maxZones))
  }
  res.json(found)
})

module.exports = app
`,
    tests: [
      gives('Without filters you get all trips', 'GET /trips', TRIPS),
      gives('Trips to Calder', 'GET /trips?to=Calder', [TRIPS[0], TRIPS[2]]),
      gives('Capitals don’t matter', 'GET /trips?to=wESTRY', [TRIPS[1]]),
      gives('Trips of at most 2 zones', 'GET /trips?maxZones=2', [TRIPS[0], TRIPS[3]]),
      gives('Both filters together', 'GET /trips?to=calder&maxZones=4', [TRIPS[0]]),
      gives('Nothing found is an empty list', 'GET /trips?to=Atlantis', []),
    ],
    hints: ['Take both out: `const { to, maxZones } = req.query`. Then start with `let found = trips`.', '`if (to) { found = found.filter(t => t.to.toLowerCase() === to.toLowerCase()) }`', 'The second filter works on `found`, not on `trips`. That’s how they add up.'],
    takeaway: 'An empty list is a fine answer, with status 200. A 404 is for one thing that should be there and isn’t.',
  },

  'node-change': {
    mode: 'write',
    story: 'The Kestrel moves to platform 4, and the night train is cancelled. The dispatcher can only look at the board, not change it.',
    learn: [
      'The method says what you want: `GET` reads, `POST` adds, `PATCH` changes a part, and `DELETE` removes.',
      '`app.use(express.json())` reads the JSON that comes along with a request, and puts it in `req.body`.',
      'Answer a change with the new version. After a delete there’s nothing to show: `res.status(204).end()`, which means “done, nothing to say”.',
      'If it isn’t there, answer 404, for changing and for deleting.',
    ],
    example: `const express = require('express')
const app = express()
app.use(express.json())

const lamps = [{ id: 1, on: false }, { id: 2, on: true }]

app.patch('/lamps/:id', (req, res) => {
  const lamp = lamps.find(l => l.id === Number(req.params.id))
  if (!lamp) return res.status(404).json({ error: 'No such lamp' })
  lamp.on = req.body.on
  res.json(lamp)
})

app.delete('/lamps/:id', (req, res) => {
  const index = lamps.findIndex(l => l.id === Number(req.params.id))
  if (index === -1) return res.status(404).json({ error: 'No such lamp' })
  lamps.splice(index, 1)
  res.status(204).end()
})

module.exports = app`,
    visual: travel(['browser', 'express.json', 'your route', 'lamps'],
      [7, 0, 'PATCH /lamps/1 { "on": true }', 'Someone wants lamp 1 on.'],
      [3, 1, 'req.body', 'The JSON is read, and becomes `req.body`.'],
      [[8, 9], 2, 'lamp 1', 'The lamp is found, so there’s no 404.'],
      [[10, 11], 3, '{ id: 1, on: true }', 'Change the one field, and answer with the whole lamp.', { tone: 'good' }],
      [[14, 15], 2, 'DELETE /lamps/1', '`findIndex` gives the place in the list, or -1.'],
      [[17, 18], 0, '204', '`splice` takes it out. There’s nothing left to send.', { tone: 'good' }],
    ),
    task: 'Handle `PATCH /trips/:id` with a body like `{ "platform": 4 }`: change the platform and answer with the trip. Handle `DELETE /trips/:id`: remove it and answer 204. For an unknown trip, both answer 404 with `{ error: \'No such trip\' }`.',
    starter: `${open}app.use(express.json())

let trips = [
  { id: 1, train: 'Kestrel', platform: 2 },
  { id: 2, train: 'Night Owl', platform: 7 },
]

app.get('/trips', (req, res) => res.json(trips))

module.exports = app
`,
    solution: `${open}app.use(express.json())

let trips = [
  { id: 1, train: 'Kestrel', platform: 2 },
  { id: 2, train: 'Night Owl', platform: 7 },
]
const find = req => trips.find(t => t.id === Number(req.params.id))

app.get('/trips', (req, res) => res.json(trips))

app.patch('/trips/:id', (req, res) => {
  const trip = find(req)
  if (!trip) return res.status(404).json({ error: 'No such trip' })
  trip.platform = req.body.platform
  res.json(trip)
})

app.delete('/trips/:id', (req, res) => {
  const trip = find(req)
  if (!trip) return res.status(404).json({ error: 'No such trip' })
  trips = trips.filter(t => t !== trip)
  res.status(204).end()
})

module.exports = app
`,
    tests: [
      asks('The Kestrel moves to platform 4', ['PATCH /trips/1', { send: { platform: 4 }, body: { id: 1, train: 'Kestrel', platform: 4 } }], ['GET /trips', { has: [{ id: 1, platform: 4 }, { id: 2, platform: 7 }] }]),
      asks('The train keeps its name', ['PATCH /trips/2', { send: { platform: 1, train: 'Ghost' }, body: { id: 2, train: 'Night Owl', platform: 1 } }]),
      asks('A cancelled trip is gone', ['DELETE /trips/2', { status: 204 }], ['GET /trips', { body: [{ id: 1, train: 'Kestrel', platform: 2 }] }]),
      asks('You can’t cancel it twice', ['DELETE /trips/2', { status: 204 }], ['DELETE /trips/2', { status: 404, body: { error: 'No such trip' } }]),
      asks('You can’t move a trip that doesn’t exist', ['PATCH /trips/9', { send: { platform: 4 }, status: 404, body: { error: 'No such trip' } }]),
    ],
    hints: ['Both routes begin by finding the trip: `trips.find(t => t.id === Number(req.params.id))`, and a 404 if there’s none.', 'For the change: `trip.platform = req.body.platform`, then `res.json(trip)`. Copy only the field you allow.', 'For the delete: `trips = trips.filter(t => t.id !== trip.id)`, then `res.status(204).end()`.'],
    takeaway: 'Same address, different method, different meaning. Anyone who knows HTTP can guess how your API works.',
  },

  'node-router': {
    mode: 'write', file: 'stations.js', open: t => t.load('app.js'),
    story: 'Your `app.js` has trips, stations, tickets and lost umbrellas in it. It’s 900 lines long, and two people keep breaking each other’s work.',
    learn: [
      'A **router** is a small app for one subject: `const router = express.Router()`. It has `get`, `post` and the rest.',
      'Put each one in its own file, and export it with `module.exports = router`.',
      'The main file plugs it in at an address: `app.use(\'/lamps\', require(\'./lamps\'))`.',
      'Inside the router, the addresses are what comes **after** that. `/lamps` itself is just `/`.',
    ],
    example: `const express = require('express')
const router = express.Router()

const shops = [{ id: 1, sells: 'coffee' }, { id: 2, sells: 'maps' }]

router.get('/', (req, res) => {
  res.json(shops)
})

router.get('/:id', (req, res) => {
  const shop = shops.find(s => s.id === Number(req.params.id))
  if (!shop) return res.status(404).json({ error: 'No such shop' })
  res.json(shop)
})

module.exports = router`,
    visual: travel(['browser', 'app.js', 'shops.js'],
      [2, 1, "app.use('/shops', shops)", 'In `app.js`, this router was plugged in at `/shops`.'],
      [10, 0, 'GET /shops/2', 'A request comes in.'],
      [10, 1, '/shops', 'The app sees the first part, and passes the request on.'],
      [[10, 11], 2, '/2', 'The router only sees the rest: `/2`. That fits `/:id`.'],
      [13, 0, '{ id: 2, sells: "maps" }', 'It answers, as any app would.', { tone: 'good' }],
      [[6, 7], 2, 'GET /shops', 'For `/shops` itself, there’s nothing left, and that’s `/`.', { tone: 'good' }],
    ),
    task: 'Write the router for stations. `app.js` plugs it in at `/stations`. Answer `GET /stations` with all of them, and `GET /stations/CAL` with that one. An unknown code is a 404 with `{ error: \'No such station\' }`.',
    starter: `const express = require('express')

const stations = [
  { code: 'CAL', name: 'Calder' },
  { code: 'WES', name: 'Westry' },
]

`,
    solution: `const express = require('express')
const router = express.Router()

const stations = [
  { code: 'CAL', name: 'Calder' },
  { code: 'WES', name: 'Westry' },
]

router.get('/', (req, res) => res.json(stations))

router.get('/:code', (req, res) => {
  const station = stations.find(s => s.code === req.params.code)
  if (!station) return res.status(404).json({ error: 'No such station' })
  res.json(station)
})

module.exports = router
`,
    given: [file('app.js', `const express = require('express')
const stations = require('./stations')

const app = express()
app.use('/stations', stations)
app.use((req, res) => res.status(404).json({ error: 'Nothing here' }))

module.exports = app
`)],
    tests: [
      gives('GET /stations lists them all', 'GET /stations', [{ code: 'CAL', name: 'Calder' }, { code: 'WES', name: 'Westry' }]),
      gives('GET /stations/WES finds Westry', 'GET /stations/WES', { code: 'WES', name: 'Westry' }),
      status('An unknown station is a 404', 'GET /stations/XXX', 404, { body: { error: 'No such station' } }),
      status('Other addresses belong to the app', 'GET /CAL', 404, { body: { error: 'Nothing here' } }),
    ],
    hints: ['Start with `const router = express.Router()`, and end with `module.exports = router`.', 'The list is `router.get(\'/\', …)`. Don’t repeat `/stations`, since the app has already dealt with that part.', 'The single one is `router.get(\'/:code\', …)`. The code is text already, so there’s no `Number` here.'],
    takeaway: 'One file per subject. When something about stations breaks, you know where to look.',
  },
}

const store = `// Keeps the trips in memory. When the server stops, they're gone.
let trips = [
  { id: 1, from: 'Calder', to: 'Northam', zones: 2, seats: 40 },
  { id: 2, from: 'Westry', to: 'Calder', zones: 4, seats: 60 },
  { id: 3, from: 'Northam', to: 'Lakeside', zones: 5, seats: 30 },
]
let nextId = 4

function list({ to, maxZones } = {}) {
  return trips.filter(trip =>
    (!to || trip.to.toLowerCase() === to.toLowerCase()) &&
    (!maxZones || trip.zones <= Number(maxZones)))
}

function find(id) {
  return trips.find(trip => trip.id === id)
}

function add({ from, to, zones, seats }) {
  const trip = { id: nextId++, from, to, zones, seats }
  trips.push(trip)
  return trip
}

function cancel(id) {
  const before = trips.length
  trips = trips.filter(trip => trip.id !== id)
  return trips.length < before
}

module.exports = { list, find, add, cancel }
`
const routes = `const express = require('express')
const { quote } = require('../fares')
const store = require('../store')

const router = express.Router()
const missing = (req, res) => res.status(404).json({ error: \`No trip with number \${req.params.id}\` })

router.get('/', (req, res) => {
  res.json(store.list(req.query))
})

router.get('/:id', (req, res) => {
  const trip = store.find(Number(req.params.id))
  if (!trip) return missing(req, res)
  res.json(trip)
})

router.post('/', (req, res) => {
  const trip = store.add(req.body)
  res.status(201).location(\`/trips/\${trip.id}\`).json(trip)
})

router.delete('/:id', (req, res) => {
  if (!store.cancel(Number(req.params.id))) return missing(req, res)
  res.status(204).end()
})

router.get('/:id/quote', (req, res) => {
  const trip = store.find(Number(req.params.id))
  if (!trip) return missing(req, res)
  const ages = (req.query.ages ?? '').split(',').filter(Boolean).map(Number)
  try {
    res.json(quote(trip.zones, ages))
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

module.exports = router
`
const app = `const express = require('express')
const trips = require('./routes/trips')

const app = express()
app.use(express.json())

app.use('/trips', trips)

app.use((req, res) => {
  res.status(404).json({ error: 'Nothing here' })
})

module.exports = app
`

const NEW = { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }
const START = [{ id: 1, from: 'Calder', to: 'Northam', zones: 2, seats: 40 }, { id: 2, from: 'Westry', to: 'Calder', zones: 4, seats: 60 }, { id: 3, from: 'Northam', to: 'Lakeside', zones: 5, seats: 30 }]

const build = {
  intro: 'The ticket office opens its window. Anyone can now ask for trips and prices over the web, and the fares you wrote in the first module do the sums.',
  steps: [
    '`store.js` keeps the trips in a list, and hands out ids. It already has three trips. Write and export `list({ to, maxZones })`, `find(id)`, `add(trip)` and `cancel(id)`.',
    'In `routes/trips.js`, write a router. `GET /trips` lists them, with the filters `?to=` (whatever the capitals) and `?maxZones=`. `GET /trips/2` gives one. An unknown trip is a 404 with `{ "error": "No trip with number 99" }`.',
    '`POST /trips` adds a trip. Answer 201 with the trip and its new `id`, and set the address of the new trip with `res.location(\'/trips/4\')`.',
    '`DELETE /trips/2` cancels a trip and answers 204, or 404 if there’s no such trip.',
    '`GET /trips/1/quote?ages=40,10` uses your `quote` from `fares.js`. When it throws, answer 400 with the message as `error`.',
    '`app.js` reads JSON, plugs in the router at `/trips`, answers every other address with a 404 and `{ "error": "Nothing here" }`, and exports the app.',
  ],
  adds: {
    'app.js': 'const express = require(\'express\')\n\nconst app = express()\n\nmodule.exports = app\n',
    'routes/trips.js': 'const express = require(\'express\')\nconst { quote } = require(\'../fares\')\nconst store = require(\'../store\')\n\nconst router = express.Router()\n\nmodule.exports = router\n',
    'store.js': `${store.split('\n').slice(0, 8).join('\n')}\n`,
  },
  solution: { ...m2.build.solution, 'app.js': app, 'routes/trips.js': routes, 'store.js': store },
  open: t => t.load('app.js'),
  checks: [
    ...works(
      gives('GET /trips lists the trips', 'GET /trips', START),
      gives('Filters work, also together', 'GET /trips?to=calder&maxZones=4', [START[1]]),
      gives('GET /trips/2 gives one trip', 'GET /trips/2', START[1]),
      asks('A new trip is added', ['POST /trips', { send: NEW, status: 201, body: { id: 4, ...NEW } }], ['GET /trips/4', { body: { id: 4, ...NEW } }]),
      asks('A cancelled trip is gone', ['DELETE /trips/2', { status: 204 }], ['GET /trips/2', { status: 404 }], ['GET /trips', { body: [START[0], START[2]] }]),
      gives('A quote for a family', 'GET /trips/1/quote?ages=40,10', { zones: 2, people: 2, kinds: { adult: 1, child: 1 }, total: 15 }),
    ),
    ...careful(
      asks('An unknown trip explains itself', ['GET /trips/99', { status: 404, body: { error: 'No trip with number 99' } }], ['DELETE /trips/99', { status: 404, body: { error: 'No trip with number 99' } }], ['GET /trips/99/quote?ages=30', { status: 404 }]),
      asks('A bad quote is a 400 with a reason', ...['', '?ages=', '?ages=30,-1', '?ages=forty'].map(q => [`GET /trips/1/quote${q}`, { status: 400, that: r => (typeof r.body?.error === 'string' ? null : 'Send the message as "error"') }])),
      asks('The new trip says where it lives', ['POST /trips', { send: NEW, status: 201, that: r => (r.headers.location === '/trips/4' ? null : `The Location header should be /trips/4, but it’s ${r.headers.location}`) }]),
      asks('Nobody picks their own id', ['POST /trips', { send: { ...NEW, id: 1, secret: true }, status: 201, body: { id: 4, ...NEW } }]),
      asks('An id is never used twice', ['POST /trips', { send: NEW, status: 201 }], ['DELETE /trips/4', { status: 204 }], ['POST /trips', { send: NEW, status: 201, has: { id: 5 } }]),
      status('Every other address is a 404 in JSON', 'GET /umbrellas', 404, { body: { error: 'Nothing here' } }),
    ),
    ...tidy(
      ['app.js only connects the parts', (code, files) => !/app\.(get|post|patch|delete)\(/.test(files['app.js'] ?? '') && /app\.use\(\s*'\/trips'/.test(files['app.js'] ?? ''), 'Move everything about trips to `routes/trips.js`, and plug it in with `app.use(\'/trips\', …)`.'],
      ['Only the store knows how trips are kept', (code, files) => !/\.push\(|\.splice\(|\bnextId\b/.test(files['routes/trips.js'] ?? ''), 'Let the routes call `store.add(…)` and `store.cancel(…)`. In module 5 a database takes over, and then only `store.js` has to change.'],
      ['The fares are worked out in one place', (code, files) => /quote\(/.test(files['routes/trips.js'] ?? '') && !/\* ?4|0\.9/.test(files['routes/trips.js'] ?? ''), 'Use `quote` from `fares.js`. The routes shouldn’t know any prices.'],
    ),
  ],
  hints: ['Start with `store.js` and one route, `GET /`. Then plug the router into `app.js`, and check. Add the rest one by one.', '`add` should pick its fields: `({ from, to, zones, seats }) => …`. That way, a sent `id` or anything else is simply ignored.', 'The ages: `(req.query.ages ?? \'\').split(\',\').filter(Boolean).map(Number)`. A text like `forty` becomes `NaN`, and your `price` already refuses that.'],
  takeaway: 'That’s a real API. The routes speak HTTP, the store keeps things and the fares do the sums, and none of them knows how the others work.',
}

const counter = `${open}
let count = 0

module.exports = app
`

const test = {
  questions: [
    ask('A request for `/trips?max=3` comes in. What is `req.query.max`?', ['`\'3\'`, a text', '`3`, a number', '`[3]`, a list', '`undefined`'], 'An address is text, so everything in it is text as well.'),
    ask('What does `req.params` hold for `GET /trips/7?to=Calder`?', ['`{ id: \'7\' }`', '`{ to: \'Calder\' }`', '`{ id: 7, to: \'Calder\' }`', '`\'7\'`'], '`params` are the parts of the path with a colon. What follows the `?` is in `req.query`.', 'app.get(\'/trips/:id\', (req, res) => { … })'),
    ask('Nothing fits the filter in `GET /trips?to=Atlantis`. What do you answer?', ['200 with an empty list', '404', '204', '400'], 'The list of trips exists. It just happens to be empty for this filter.'),
    ask('`req.body` is `undefined`, although the client sends JSON. What’s missing?', ['`app.use(express.json())` before the routes', '`await` in front of `req.body`', '`JSON.stringify(req.body)`', 'A `GET` instead of a `POST`'], 'Express doesn’t read bodies by itself. The order matters too: it must come before your routes.'),
    ask('What does status 204 mean?', ['Done, and there’s nothing to send back', 'Not found', 'Created', 'Try again later'], 'It’s the usual answer to a successful delete.'),
    ask('Which one answers `GET /lamps/3`, if the router is plugged in with `app.use(\'/lamps\', router)`?', ['`router.get(\'/:id\', …)`', '`router.get(\'/lamps/:id\', …)`', '`app.get(\'/:id\', …)`', '`router.use(\'/3/lamps\', …)`'], 'The router only sees what comes after `/lamps`.'),
    ask('What happens here for an unknown train?', ['An error: the headers were already sent', 'The client gets a 404', 'The client gets both answers', 'The client gets `null`'], 'Without `return`, the code goes on after the 404 and answers a second time.', 'if (!train) res.status(404).json({ error: \'Not found\' })\nres.json(train)'),
    ask('A client wants to change only the platform of a trip. Which request fits best?', ['`PATCH /trips/4`', '`GET /trips/4?platform=2`', '`POST /trips`', '`DELETE /trips/4`'], '`PATCH` changes a part. A `GET` should never change anything, because browsers may repeat it at will.'),
    ask('Where does a handler for “nothing fits” go?', ['After all other routes', 'Before all other routes', 'In every router', 'In `package.json`'], 'Express tries them from top to bottom. The last one gets what nobody else wanted.', 'app.use((req, res) => res.status(404).json({ error: \'Nothing here\' }))'),
    ask('A `GET` request hangs forever. What did the route forget?', ['To answer, with something like `res.json(…)`', 'To `return` a number', 'To export itself', 'To close the browser'], 'Express doesn’t answer for you. Every path through a route must send something or call `next()`.'),
    ask('Which status goes with a trip that was just added?', ['201', '200', '302', '404'], '201 means created. Add a `Location` header with its address, and the client knows where to find it.'),
  ],
  tasks: [
    {
      name: 'The visitor counter',
      task: 'Handle three requests. `GET /count` answers `{ count }`. `POST /count` adds one, and answers 201 with the new `{ count }`. `DELETE /count` sets it back to 0, and answers 204.',
      starter: counter,
      solution: counter.replace('let count = 0\n', 'let count = 0\n\napp.get(\'/count\', (req, res) => res.json({ count }))\n\napp.post(\'/count\', (req, res) => {\n  count++\n  res.status(201).json({ count })\n})\n\napp.delete(\'/count\', (req, res) => {\n  count = 0\n  res.status(204).end()\n})\n'),
      tests: [gives('It starts at 0', 'GET /count', { count: 0 }), asks('Each visit counts', ['POST /count', { status: 201, body: { count: 1 } }], ['POST /count', { status: 201, body: { count: 2 } }], ['GET /count', { body: { count: 2 } }]), asks('It can be set back', ['POST /count', { status: 201 }], ['DELETE /count', { status: 204 }], ['GET /count', { body: { count: 0 } }])],
    },
    {
      name: 'Lost property',
      task: '`GET /items` lists what was found. `?colour=red` keeps only that colour, whatever the capitals. `GET /items/2` gives one item, or a 404 with `{ error: \'Not found\' }`.',
      starter: `${open}\nconst items = [\n  { id: 1, what: 'umbrella', colour: 'Black' },\n  { id: 2, what: 'scarf', colour: 'Red' },\n  { id: 3, what: 'umbrella', colour: 'Red' },\n]\n\nmodule.exports = app\n`,
      solution: `${open}\nconst items = [\n  { id: 1, what: 'umbrella', colour: 'Black' },\n  { id: 2, what: 'scarf', colour: 'Red' },\n  { id: 3, what: 'umbrella', colour: 'Red' },\n]\n\napp.get('/items', (req, res) => {\n  const { colour } = req.query\n  res.json(colour ? items.filter(i => i.colour.toLowerCase() === colour.toLowerCase()) : items)\n})\n\napp.get('/items/:id', (req, res) => {\n  const item = items.find(i => i.id === Number(req.params.id))\n  if (!item) return res.status(404).json({ error: 'Not found' })\n  res.json(item)\n})\n\nmodule.exports = app\n`,
      tests: [asks('All items', ['GET /items', { that: r => (r.body?.length === 3 ? null : 'There are 3 items') }]), gives('Only the red ones', 'GET /items?colour=red', [{ id: 2, what: 'scarf', colour: 'Red' }, { id: 3, what: 'umbrella', colour: 'Red' }]), gives('One item', 'GET /items/1', { id: 1, what: 'umbrella', colour: 'Black' }), status('An unknown item is a 404', 'GET /items/9', 404, { body: { error: 'Not found' } })],
    },
    {
      name: 'The guest book',
      task: '`POST /guests` with `{ "name": "Ada" }` adds a guest and answers 201 with `{ id, name }`. Ids count up from 1. `GET /guests` lists them, and `DELETE /guests/1` removes one with a 204, or a 404 if there’s no such guest.',
      starter: `${open}\nlet guests = []\n\nmodule.exports = app\n`,
      solution: `${open}app.use(express.json())\n\nlet guests = []\nlet nextId = 1\n\napp.get('/guests', (req, res) => res.json(guests))\n\napp.post('/guests', (req, res) => {\n  const guest = { id: nextId++, name: req.body.name }\n  guests.push(guest)\n  res.status(201).json(guest)\n})\n\napp.delete('/guests/:id', (req, res) => {\n  const id = Number(req.params.id)\n  if (!guests.some(g => g.id === id)) return res.status(404).json({ error: 'No such guest' })\n  guests = guests.filter(g => g.id !== id)\n  res.status(204).end()\n})\n\nmodule.exports = app\n`,
      tests: [asks('Guests are added', ['POST /guests', { send: { name: 'Ada' }, status: 201, body: { id: 1, name: 'Ada' } }], ['POST /guests', { send: { name: 'Bo' }, status: 201, body: { id: 2, name: 'Bo' } }], ['GET /guests', { body: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bo' }] }]), asks('A guest can leave', ['POST /guests', { send: { name: 'Ada' }, status: 201 }], ['DELETE /guests/1', { status: 204 }], ['GET /guests', { body: [] }]), status('An unknown guest can’t leave', 'DELETE /guests/7', 404)],
    },
    {
      name: 'A router for lockers', file: 'lockers.js', open: t => t.load('app.js'),
      task: 'Write the router that `app.js` plugs in at `/lockers`. `GET /lockers` lists all lockers. `PATCH /lockers/2` with `{ "taken": true }` changes `taken`, and answers with the locker. An unknown locker is a 404.',
      starter: 'const express = require(\'express\')\n\nconst lockers = [\n  { id: 1, taken: true },\n  { id: 2, taken: false },\n]\n\n',
      solution: 'const express = require(\'express\')\nconst router = express.Router()\n\nconst lockers = [\n  { id: 1, taken: true },\n  { id: 2, taken: false },\n]\n\nrouter.get(\'/\', (req, res) => res.json(lockers))\n\nrouter.patch(\'/:id\', (req, res) => {\n  const locker = lockers.find(l => l.id === Number(req.params.id))\n  if (!locker) return res.status(404).json({ error: \'No such locker\' })\n  locker.taken = req.body.taken\n  res.json(locker)\n})\n\nmodule.exports = router\n',
      given: [file('app.js', 'const express = require(\'express\')\n\nconst app = express()\napp.use(express.json())\napp.use(\'/lockers\', require(\'./lockers\'))\n\nmodule.exports = app\n')],
      tests: [gives('All lockers', 'GET /lockers', [{ id: 1, taken: true }, { id: 2, taken: false }]), asks('Locker 2 is taken', ['PATCH /lockers/2', { send: { taken: true }, body: { id: 2, taken: true } }], ['GET /lockers', { body: [{ id: 1, taken: true }, { id: 2, taken: true }] }]), asks('An unknown locker is a 404', ['PATCH /lockers/8', { send: { taken: true }, status: 404 }])],
    },
  ],
}

export default { lessons, build, test }
