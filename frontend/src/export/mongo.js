// Turns the learner's functions into a project that works with a real MongoDB.
// The demo and the tests start one of their own, so nothing has to be installed.
import { sampleFile } from '../content/courses/mongo/sample.js'
import { bare } from '../engine/sources.js'
import { code, readme } from './readme.js'

const LOCAL = 'mongodb://localhost:27017/passenger-app'
const COMPOSE = `# A MongoDB for your own computer: docker compose up -d
services:
  database:
    image: mongo:8
    ports:
      - "127.0.0.1:27017:27017"
    volumes:
      - data:/data/db
volumes:
  data:
`
const DATABASE = `// Opens the database.
const { MongoClient } = require('mongodb')
const sample = require('./sample')

const LOCAL = '${LOCAL}'

/** The database in MONGODB_URL, or else one on this computer. */
async function connect() {
  const client = new MongoClient(process.env.MONGODB_URL ?? LOCAL, { serverSelectionTimeoutMS: 5000 })
  await client.connect()
  return { db: client.db(), close: () => client.close() }
}

/** A real MongoDB that only lives as long as this program, with the example data. */
async function temporary() {
  const { MongoMemoryServer } = require('mongodb-memory-server-core')
  const server = await MongoMemoryServer.create()
  const client = await new MongoClient(server.getUri('passenger-app')).connect()
  const db = client.db()
  await fill(db)
  return { db, close: async () => { await client.close(); await server.stop() } }
}

/** Puts the example data into an empty database. */
async function fill(db) {
  for (const [name, docs] of Object.entries(sample)) await db.collection(name).insertMany(docs)
}

module.exports = { connect, temporary, fill }
`
const fillFile = prepared => `// Puts the example data into your database: npm run fill
const { connect, fill } = require('./database')
const sample = require('./sample')
${prepared ? "const { prepare } = require('./setup')\n" : ''}
const COLLECTIONS = [...Object.keys(sample), 'ratings', 'visits']

async function main() {
  const { db, close } = await connect()
  try {
    const counts = await Promise.all(COLLECTIONS.map(name => db.collection(name).countDocuments()))
    const full = COLLECTIONS.filter((_, i) => counts[i] > 0)
    if (full.length > 0 && !process.argv.includes('--reset')) {
      console.error(\`There is data in these collections already: \${full.join(', ')}.\`)
      console.error('To delete it all, and start again: npm run fill -- --reset')
      process.exitCode = 1
      return
    }
    for (const name of COLLECTIONS) await db.collection(name).deleteMany({})
${prepared ? '    await prepare(db)\n' : ''}    await fill(db)
    console.log('The example data is in.')
  } finally {
    await close()
  }
}

main().catch(err => {
  console.error('That did not work:', err.message)
  process.exitCode = 1
})
`

/** What the demo shows, and what the tests try, once a module is finished. */
const STAGES = [
  {
    uses: { './passengers': ['findPassenger', 'leaderboard'], './trips': ['lateTrips', 'stationNames'] },
    demo: ["await show('The three passengers with the most points', leaderboard(db, 3))", "await show('Trips that came more than 10 minutes late', lateTrips(db, 10))"],
    test: `test('it finds passengers, and only by their real id', async () => {
  assert.equal((await findPassenger(db, 2)).name, 'Ben Whitlock')
  assert.equal(await findPassenger(db, 99), null)
  assert.equal(await findPassenger(db, { $ne: null }).catch(() => null), null)
})

test('the leaderboard starts with the most points', async () => {
  const names = (await leaderboard(db, 5)).map(p => p.name)
  assert.deepEqual(names, ['Dev Malhotra', 'Amara Osei', 'Chiara Romano', 'Bo (Robert) Rask', 'Grace Nakamura'])
  assert.equal((await leaderboard(db, 0)).length, 7)
})

test('it lists late trips, and all stations', async () => {
  assert.deepEqual((await lateTrips(db, 10)).map(t => t._id), [105, 102])
  assert.deepEqual(await stationNames(db), ['Calder Bridge', 'Harbour Gate', 'Lakeside', 'Northam Central', 'Westry Park'])
})`,
  },
  {
    uses: { './search': ['searchTrips', 'tripsWithFare', 'searchPassengers', 'passengersWhoLike', 'incompleteProfiles'] },
    demo: ["await show('Trips to Harbour Gate that are on sale', searchTrips(db, { to: 'Harbour Gate' }))"],
    test: `test('the search uses only what was filled in', async () => {
  assert.deepEqual((await searchTrips(db, { to: 'Harbour Gate' })).map(t => t._id), [107, 108])
  assert.equal((await searchTrips(db, {})).length, 4)
  assert.deepEqual((await tripsWithFare(db, 'first', 90)).map(t => t._id), [107])
})

test('it finds people by name and by what they like', async () => {
  assert.deepEqual((await searchPassengers(db, '(rob')).map(p => p._id), [7])
  assert.deepEqual(await searchPassengers(db, '  '), [])
  assert.deepEqual((await passengersWhoLike(db, ['cafe', 'quiet'])).map(p => p._id), [1, 7])
  assert.deepEqual((await incompleteProfiles(db)).map(p => p._id), [3, 5, 6])
})`,
  },
  {
    uses: { './profile': ['signUp', 'addPoints', 'saveFavourite', 'removeFavourite', 'closeAccount'], './visits': ['countVisit'] },
    demo: [],
    test: `test('a new passenger starts from zero', async () => {
  const id = await signUp(db, { name: ' Jo Marsh ', email: 'Jo@post.example', tier: 'gold' })
  const { name, email, tier, points } = await findPassenger(db, id)
  assert.deepEqual({ name, email, tier, points }, { name: 'Jo Marsh', email: 'jo@post.example', tier: 'standard', points: 0 })
  await assert.rejects(signUp(db, { name: 'Jo Marsh', email: 'nonsense' }))
})

test('changes at the same time all count', async () => {
  await Promise.all(Array.from({ length: 10 }, () => addPoints(db, 5, 1)))
  assert.equal(await addPoints(db, 5, 5), 110)
  await Promise.all(Array.from({ length: 10 }, () => countVisit(db, 'home')))
  assert.equal(await countVisit(db, 'home'), 11)
})

test('favourites come and go', async () => {
  await saveFavourite(db, 1, 'Lakeside')
  assert.deepEqual(await saveFavourite(db, 1, 'Lakeside'), ['Harbour Gate', 'Lakeside'])
  assert.deepEqual(await removeFavourite(db, 1, 'Harbour Gate'), ['Lakeside'])
})

test('closing an account keeps the bookings, without the person', async () => {
  assert.equal(await closeAccount(db, 1), true)
  assert.equal(await findPassenger(db, 1), null)
  assert.equal(await db.collection('bookings').countDocuments(), 7)
  assert.equal(await db.collection('bookings').countDocuments({ passengerName: 'Amara Osei' }), 0)
})`,
  },
  {
    uses: { './stats': ['salesPerClass', 'delayOverview', 'trainReport', 'passengerTotals', 'dashboard'] },
    demo: ["await show('The numbers of the day', dashboard(db))", "await show('Sales per class', salesPerClass(db))"],
    test: `test('the reports add up', async () => {
  assert.deepEqual((await salesPerClass(db)).map(c => c.revenue), [335, 292])
  assert.deepEqual(await delayOverview(db), { onTime: 2, late: 2, veryLate: 1 })
  assert.equal((await trainReport(db)).length, 5)
  assert.equal((await passengerTotals(db))[0].spent, 213)
  assert.equal((await dashboard(db)).takings, 627)
})`,
  },
  {
    uses: { './pages': ['tripPage', 'passengerPage', 'renamePassenger', 'addRating'] },
    demo: ["await show('The page of trip 107', tripPage(db, 107))", "await show('The page of passenger 1', passengerPage(db, 1))"],
    test: `test('a page has everything, or is null', async () => {
  const page = await tripPage(db, 107)
  assert.equal(page.train.name, 'Kestrel')
  assert.equal(page.cheapest, 40)
  assert.equal(await tripPage(db, 999), null)
  assert.deepEqual((await passengerPage(db, 1)).trips.map(t => t.bookingId), ['B1', 'B5'])
  assert.deepEqual((await passengerPage(db, 3)).trips, [])
})

test('the page shows the average and the last three ratings', async () => {
  for (const stars of [5, 4, 2, 4]) await addRating(db, 101, { stars, text: 'Hello' })
  const { rating, lastRatings } = await tripPage(db, 101)
  assert.equal(rating, 3.8)
  assert.deepEqual(lastRatings.map(r => r.stars), [4, 2, 4])
})

test('a new name reaches the open bookings only', async () => {
  await renamePassenger(db, 1, 'Amara Lind')
  const bookings = await db.collection('bookings').find({ passengerId: 1 }).sort({ _id: 1 }).toArray()
  assert.deepEqual(bookings.map(b => b.passengerName), ['Amara Lind', 'Amara Osei', 'Amara Lind'])
})`,
  },
  {
    uses: { './setup': ['prepare'], './profile': ['spendPoints'], './bookings': ['bookTrip', 'cancelBooking'] },
    demo: ["await prepare(db)", "await show('A new booking', bookTrip(db, { tripId: 109, passengerId: 3, fareClass: 'first' }))"],
    test: `test('the database refuses bad documents', async () => {
  await prepare(db)
  await prepare(db)
  await assert.rejects(db.collection('passengers').insertOne({ name: 'Jo', tier: 'standard', points: -1 }))
  await assert.rejects(signUp(db, { name: 'Ben Again', email: 'ben@post.example' }), /taken/i)
})

test('the last seat is sold once', async () => {
  await prepare(db)
  const order = passengerId => bookTrip(db, { tripId: 108, passengerId, fareClass: 'standard' })
  const results = await Promise.allSettled([1, 2, 3, 4, 5].map(order))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal((await db.collection('trips').findOne({ _id: 108 })).seatsLeft, 0)
})

test('two clicks cancel once', async () => {
  await prepare(db)
  assert.deepEqual((await Promise.all([cancelBooking(db, 'B1'), cancelBooking(db, 'B1')])).sort(), [false, true])
  assert.equal((await db.collection('trips').findOne({ _id: 107 })).seatsLeft, 3)
})

test('nobody spends points they do not have', async () => {
  assert.equal(await spendPoints(db, 5, 96), null)
  assert.equal(await spendPoints(db, 5, 95), 0)
})`,
  },
]

/** One line for each file, with the names that are used. */
function requires(stages, text) {
  const all = {}
  for (const { uses } of stages) for (const [file, names] of Object.entries(uses)) all[file] = [...(all[file] ?? []), ...names]
  return Object.entries(all).map(([file, names]) => [file, names.filter(n => new RegExp(`\\b${n}\\(`).test(text))]).filter(([, names]) => names.length)
    .map(([file, names]) => `const { ${names.join(', ')} } = require('${file}')`).join('\n')
}

function demoFile(stages) {
  const lines = stages.flatMap(s => s.demo).map(l => `    ${l}`).join('\n')
  return `// Shows what the functions give, with a MongoDB that disappears afterwards: npm run demo
const { temporary } = require('./database')
${requires(stages, lines)}

async function show(title, answer) {
  console.log(\`\\n\${title}\`)
  console.dir(await answer, { depth: null })
}

async function main() {
  const { db, close } = await temporary()
  try {
${lines}
  } finally {
    await close()
  }
}

main().catch(err => {
  console.error('That did not work:', err.message)
  process.exitCode = 1
})
`
}

function testFile(stages) {
  const tests = stages.map(s => s.test).join('\n\n')
  return `// Every test starts with the example data, in a real MongoDB.
const assert = require('node:assert/strict')
const { after, before, beforeEach, test } = require('node:test')
const { fill, temporary } = require('./database')
${requires(stages, tests)}

let db
let close
before(async () => { ({ db, close } = await temporary()) })
beforeEach(async () => { await db.dropDatabase(); await fill(db) })
after(() => close?.())

${tests}
`
}

/** What each file offers. Its last line says so. */
const contents = files => ['## What’s inside', 'Every function gets the database first, and gives a promise.', `| File | Functions |\n| --- | --- |\n${Object.entries(files).filter(([name]) => name.endsWith('.js')).sort().map(([name, text]) => `| [\`${name}\`](${name}) | ${[...(/module\.exports\s*=\s*\{([^}]*)\}/.exec(bare(text))?.[1] ?? '').matchAll(/(\w+)(?:\s*:\s*\w+)?/g)].map(m => `\`${m[1]}\``).join(', ')} |`).join('\n')}`]

const USE = `const { MongoClient } = require('mongodb')
const { findPassenger } = require('./passengers')

async function main() {
  const client = await new MongoClient(process.env.MONGODB_URL).connect()
  console.log(await findPassenger(client.db(), 2))
  await client.close()
}
main()`

export function mongoProject({ files, build, project, stage, site }) {
  const stages = STAGES.slice(0, build.number)
  const prepared = 'setup.js' in files
  return {
    'README.md': readme({
      project, stage, site,
      run: [
        'You need Node.js 22.9 or later. The demo starts a MongoDB that only lives for a moment. The first time, it downloads one, so give it a while:',
        code('npm install\nnpm run demo'),
        'For the real thing, you need a MongoDB that stays. If you have Docker, `docker compose up -d` starts one. Put its address in `.env`, and fill it with the example data:',
        code('cp .env.example .env\nnpm run fill'),
        `\`npm run fill\` leaves a database alone that already has data in it.${prepared ? ' It also sets the rules and indexes from `setup.js`.' : ''}`,
        'In your own server, use the functions like this:',
        code(USE, 'js'),
        ...(prepared ? ['Call `prepare(db)` once when your server starts.'] : []),
      ],
      test: 'npm test', more: contents(files),
    }),
    '.gitignore': 'node_modules/\n.env\n',
    '.env.example': `MONGODB_URL=${LOCAL}\n`,
    'package.json': `${JSON.stringify({
      name: project.repo, version: '1.0.0', private: true, description: project.about, type: 'commonjs',
      engines: { node: '>=22.9' },
      scripts: { demo: 'node demo.js', fill: 'node --env-file-if-exists=.env fill.js', test: 'node --test' },
      dependencies: { mongodb: '^7.9.0' },
      devDependencies: { 'mongodb-memory-server-core': '^12.1.0' },
    }, null, 2)}\n`,
    'compose.yaml': COMPOSE,
    'sample.js': sampleFile(),
    'database.js': DATABASE,
    'fill.js': fillFile(prepared),
    'demo.js': demoFile(stages),
    'app.test.js': testFile(stages),
    ...files,
  }
}
