// A short animation for every level. Each one plays that level's *example*, step
// by step, never the task's answer. `on` lists the example lines to light up.
//
//   table: rows and columns that move, fade and merge (docs are drawn as documents)
//   flow:  a card travelling between stations, e.g. a request on its way to a route
//   lanes: bars on a clock, for work that overlaps in time
//   cells: how many rows get read, for indexes
import { seedCollections, TABLES } from './railway.js'

const rowsOf = (table, ids) => TABLES[table].rows
  .filter(r => !ids || ids.includes(r[0]))
  .map(r => ({ key: r[0], ...Object.fromEntries(TABLES[table].columns.map(([c], i) => [c, r[i]])) }))
const docsOf = (name, ids) => seedCollections()[name].filter(d => !ids || ids.includes(d._id)).map(d => ({ key: d._id, ...d }))

/** Builds the frames of a table animation. Each step says what changes. */
function film(title, cols, rows, as = 'table') {
  let now = { title, cols, rows }
  const frames = []
  const api = {
    step(on, say, change = {}) {
      const { title: t, cols: c, rows: r, ...marks } = typeof change === 'function' ? change(now) : change
      now = { title: t ?? now.title, cols: c ?? now.cols, rows: r ?? now.rows }
      frames.push({ on, say, ...now, ...marks })
      return api
    },
    done: extra => ({ kind: 'table', as, frames, ...extra }),
  }
  return api
}
const failing = test => ({ rows }) => ({ off: rows.filter(r => !test(r)).map(r => r.key) })
const keep = test => ({ rows }) => ({ rows: rows.filter(test) })
const sortBy = (field, way = 1) => ({ rows }) => ({ rows: [...rows].sort((a, b) => (a[field] > b[field] ? way : a[field] < b[field] ? -way : 0)), hot: [field] })
const both = (...changes) => now => changes.reduce((all, c) => ({ ...all, ...(typeof c === 'function' ? c({ ...now, ...all }) : c) }), {})

/** Rows that share a value slide together into one. */
function pile(field, make) {
  return ({ rows }) => {
    const groups = new Map()
    for (const r of rows) groups.set(r[field], [...(groups.get(r[field]) ?? []), r])
    const into = {}
    const merged = [...groups].map(([value, items]) => {
      items.slice(1).forEach(r => { into[r.key] = items[0].key })
      return { key: items[0].key, [field]: value, ...make(items, value) }
    })
    return { rows: merged, into }
  }
}
const sum = (rows, f) => rows.reduce((n, r) => n + r[f], 0)
const flow = (stations, frames, extra) => ({ kind: 'flow', stations, frames, ...extra })

const cityOf = id => TABLES.stations.rows.find(s => s[0] === id)?.[2]
const personOf = id => TABLES.passengers.rows.find(p => p[0] === id)?.[1]

export const VISUALS = {
  // ---- SQL ----
  'sql-1': film('trains', ['id', 'name', 'kind', 'capacity', 'built'], rowsOf('trains'))
    .step([2], '`FROM trains` opens the trains table. Every row is one train.')
    .step([1], '`SELECT` says which columns you want: here, `name` and `capacity`.', { hot: ['name', 'capacity'] })
    .step([1], 'The rest drop away. That’s your result.', { cols: ['name', 'capacity'] }).done(),

  'sql-2': film('stations', ['name', 'city', 'zone', 'platforms'], rowsOf('stations'))
    .step([2], 'Start with every row in `stations`.')
    .step([3], '`WHERE` tests each row: is `platforms` more than 4?', both(failing(r => r.platforms > 4), { hot: ['platforms'] }))
    .step([3], 'Rows that fail the test are left behind.', keep(r => r.platforms > 4))
    .step([1], 'Then `SELECT` picks the columns to show.', { cols: ['name', 'platforms'] }).done(),

  'sql-3': film('trains', ['name', 'kind', 'built'], rowsOf('trains'))
    .step([1, 2], 'Take the trains, in no particular order.', { cols: ['name', 'built'] })
    .step([3], '`ORDER BY built DESC` sorts them, with the newest at the top.', sortBy('built', -1))
    .step([4], '`LIMIT 2` keeps the first two rows and drops the rest.', ({ rows }) => ({ rows: rows.slice(0, 2) })).done(),

  'sql-4': film('passengers', ['name', 'email', 'tier'], rowsOf('passengers'))
    .step([2], 'Ten passengers. Some have no email, and that shows as `null`.', { hot: ['email'] })
    .step([3], '`IS NOT NULL` keeps the ones who have an email.', both(failing(r => r.email !== null), { hot: ['email'] }))
    .step([3], 'Three people are gone.', keep(r => r.email !== null))
    .step([4], '`LIKE \'E%\'` means “starts with E, then anything”.', both(failing(r => r.name.startsWith('E')), { hot: ['name'] }))
    .step([1], 'One name passes both tests.', both(keep(r => r.name.startsWith('E')), { cols: ['name'] })).done(),

  'sql-5': film('trains', ['name', 'capacity'], rowsOf('trains'))
    .step([2], 'Eight trains, each with a number of seats.', { hot: ['capacity'] })
    .step([1], '`COUNT(*)` counts the rows, and `AVG(capacity)` finds their average.', { hot: ['capacity'] })
    .step([1], 'Eight rows become one. `AS` names each result.', ({ rows }) => ({ cols: ['fleet', 'average_seats'], rows: [{ key: 1, fleet: rows.length, average_seats: sum(rows, 'capacity') / rows.length }], into: Object.fromEntries(rows.slice(1).map(r => [r.key, 1])) })).done(),

  'sql-6': film('trips', ['id', 'status'], rowsOf('trips', [101, 102, 103, 107, 113, 114, 115, 116]))
    .step([2], 'Here are a few trips. Each has a status.')
    .step([3], '`GROUP BY status` puts trips with the same status into one pile.', both(sortBy('status'), { tint: 'status' }))
    .step([1, 3], 'Each pile becomes one row, and `COUNT(*)` says how many were in it.', both(pile('status', items => ({ trips: items.length })), { cols: ['status', 'trips'], tint: 'status' }))
    .step([4], '`HAVING` tests the piles. This one has only 2 trips.', both(failing(r => r.trips > 2), { hot: ['trips'] }))
    .step([4], 'So it’s left out.', keep(r => r.trips > 2)).done({ only: { trips: [101, 102, 103, 107, 113, 114, 115, 116] } }),

  'sql-7': film('tickets', ['id', 'passenger_id', 'price'], rowsOf('tickets', [1, 2, 4, 5, 6, 9]))
    .step([2], 'A ticket stores a `passenger_id`, not a name.', { hot: ['passenger_id'] })
    .step([3], '`JOIN` looks each id up in the passengers table, and brings that row alongside.', ({ rows }) => ({ title: 'tickets, joined to passengers', cols: ['id', 'passenger_id', 'p.id', 'p.name'], other: ['p.id', 'p.name'], hot: ['passenger_id', 'p.id'], rows: rows.map(r => ({ ...r, 'p.id': r.passenger_id, 'p.name': personOf(r.passenger_id) })) }))
    .step([1], 'Now you can pick columns from both tables.', ({ rows }) => ({ cols: ['id', 'name'], other: ['name'], rows: rows.map(r => ({ key: r.key, id: r.id, name: r['p.name'] })) })).done({ only: { tickets: [1, 2, 4, 5, 6, 9] } }),

  'sql-8': film('stations', ['name', 'city'], rowsOf('stations', [4, 5, 6, 7, 8]))
    .step([2], 'Five stations. Which of them is nobody’s home station?')
    .step([3], '`LEFT JOIN` adds the passengers who live there. With no match, it fills in `null`.', ({ rows }) => ({ title: 'stations, joined to passengers', cols: ['name', 'p.id', 'p.name'], other: ['p.id', 'p.name'], rows: rows.map(r => { const p = TABLES.passengers.rows.find(x => x[4] === r.id); return { ...r, 'p.id': p?.[0] ?? null, 'p.name': p?.[1] ?? null } }) }))
    .step([4], 'So the empty stations are the rows where `p.id` is null.', both(failing(r => r['p.id'] === null), { hot: ['p.id'], other: ['p.id', 'p.name'] }))
    .step([1, 4], 'Keep those, and show the station’s name.', both(keep(r => r['p.id'] === null), { cols: ['name'] })).done({ only: { stations: [4, 5, 6, 7, 8] } }),

  'sql-9': film('trains', ['id', 'name', 'capacity'], rowsOf('trains', [4, 5, 6]))
    .step([1], '`UPDATE` changes rows that already exist. `WHERE id = 5` finds the one to change.', { hot: ['id'], off: [4, 6] })
    .step([1], '`SET` writes the new value. Wren now has 130 seats.', ({ rows }) => ({ rows: rows.map(r => (r.id === 5 ? { ...r, capacity: 130 } : r)), fresh: [5] }))
    .step([3], '`INSERT INTO` adds a row to a table. This is `stations`.', { title: 'stations', cols: ['id', 'name', 'city', 'zone', 'platforms'], rows: rowsOf('stations', [7, 8]).map(r => ({ ...r, key: `s${r.id}` })) })
    .step([3, 4], 'The values go in the same order as the columns you listed.', ({ rows }) => ({ rows: [...rows, { key: 's9', id: 9, name: 'Old Quay', city: 'Port Ellis', zone: 2, platforms: 3 }], fresh: ['s9'] })).done({ check: 'SELECT * FROM stations WHERE id >= 7 ORDER BY id' }),

  'sql-10': film('trips', ['id', 'origin_id'], rowsOf('trips', [101, 102, 103, 104, 105, 107]))
    .step([2], 'Start from the trips.')
    .step([3], 'Join the stations to turn each `origin_id` into a city.', ({ rows }) => ({ title: 'trips, joined to stations', cols: ['id', 'origin_id', 'city'], other: ['city'], rows: rows.map(r => ({ ...r, city: cityOf(r.origin_id) })) }))
    .step([1, 4], 'Group by city and count each pile.', both(pile('city', items => ({ departures: items.length })), { cols: ['city', 'departures'], tint: 'city' }))
    .step([5], 'Sort by the count, busiest first.', sortBy('departures', -1)).done({ only: { trips: [101, 102, 103, 104, 105, 107] } }),

  // ---- Postgres ----
  'pg-1': film('depots', ['id', 'name', 'bays', 'open'], [])
    .step([1, 2, 3, 4, 5, 6], '`CREATE TABLE` makes an empty table. Each line describes one column.')
    .step([2, 5], 'Add a depot with just a name and 4 bays. Postgres fills in the `id`, and `open` gets its default.', { rows: [{ key: 1, id: 1, name: 'North Yard', bays: 4, open: true }], fresh: [1], hot: ['id', 'open'] })
    .step([4], 'Now try one with 0 bays. `CHECK (bays > 0)` refuses it.', ({ rows }) => ({ rows: [...rows, { key: 2, id: 2, name: 'Quay Shed', bays: 0, open: true }], bad: [2] }))
    .step([4], 'Bad data never gets in, whichever app sent it.', ({ rows }) => ({ rows: rows.slice(0, 1) })).done({ check: "INSERT INTO depots (name, bays) VALUES ('North Yard', 4); SELECT * FROM depots" }),

  'pg-2': film('trips', ['id', 'train_id', 'delay_min', 'status'], rowsOf('trips', [112, 113, 114]))
    .step([2], '`WHERE id = 113` finds the trip to change.', { off: [112, 114] })
    .step([1], '`SET` changes its status.', ({ rows }) => ({ rows: rows.map(r => (r.id === 113 ? { ...r, status: 'arrived' } : r)), fresh: [113] }))
    .step([3], '`RETURNING` hands back the changed row, so you don’t have to ask for it again.', both(keep(r => r.id === 113), { title: 'what comes back', cols: ['id', 'status'] })).done(),

  'pg-3': film('settings', ['key', 'value'], [{ key: 'theme', value: 'light' }, { key: 'language', value: 'en' }].map(r => ({ ...r, id: r.key })))
    .step([1], 'The settings table already has a `theme`.')
    .step([2], 'Here comes another `theme`. But `key` is the primary key, so it can’t appear twice.', ({ rows }) => ({ rows: [...rows, { key: 'incoming', value: 'dark', shown: 'theme' }], bad: ['incoming'] }))
    .step([3], '`ON CONFLICT (key)` catches the clash instead of failing.', ({ rows }) => ({ rows, bad: ['incoming'], hot: ['key'] }))
    .step([4], 'Then `EXCLUDED.value`, the value you tried to insert, replaces the old one.', ({ rows }) => ({ rows: rows.slice(0, 2).map(r => (r.key === 'theme' ? { ...r, value: 'dark' } : r)), into: { incoming: 'theme' }, fresh: ['theme'] })).done({ keyCol: 'key' }),

  'pg-4': film('trips', ['id', 'origin_id'], rowsOf('trips', [101, 102, 103, 104, 105, 107, 108]))
    .step([2, 3], 'The query in the brackets runs first.')
    .step([2, 4], 'It counts the trips from each station.', both(pile('origin_id', items => ({ trips: items.length })), { cols: ['origin_id', 'trips'], tint: 'origin_id' }))
    .step([1], '`WITH busy AS` gives that result a name. Now `busy` works like a table.', { title: 'busy' })
    .step([6], 'So the last line can filter it.', both(keep(r => r.trips > 3), { hot: ['trips'] })).done({ only: { trips: [101, 102, 103, 104, 105, 107, 108] } }),

  'pg-5': film('stations', ['name', 'city', 'platforms'], rowsOf('stations'))
    .step([5], 'Eight stations in four cities.')
    .step([3], '`PARTITION BY city` splits them by city, without squashing any rows.', both(sortBy('city'), { tint: 'city' }))
    .step([3], 'Inside each city, `ORDER BY platforms DESC` puts the biggest first.', ({ rows }) => ({ rows: [...rows].sort((a, b) => a.city.localeCompare(b.city) || b.platforms - a.platforms), hot: ['platforms'], tint: 'city' }))
    .step([1, 2, 4], '`ROW_NUMBER()` counts down each city and starts again at the next. Every row is still here.', ({ rows }) => {
      const seen = {}
      return { cols: ['name', 'city', 'size_order'], tint: 'city', hot: ['size_order'], rows: rows.map(r => ({ ...r, size_order: (seen[r.city] = (seen[r.city] ?? 0) + 1) })) }
    }).done(),

  'pg-6': film('signal_events', ['id', 'body'], [[1, '{"signal":"NC-14","type":"power","volts":11,…}'], [2, '{"signal":"HG-02","type":"lamp","colour":"amber",…}'], [3, '{"signal":"NC-09","type":"power","volts":24,…}'], [4, '{"signal":"CB-31","type":"power","volts":9,…}']].map(([id, body]) => ({ key: id, id, body })))
    .step([2], 'Each `body` is a whole JSON document in one column.')
    .step([3], '`@>` asks: does this JSON contain `{"type":"lamp"}`?', both(failing(r => r.id === 2), { hot: ['body'] }))
    .step([1], '`->>\'signal\'` opens the JSON and takes one field out as text.', { cols: ['signal'], rows: [{ key: 2, signal: 'HG-02' }] }).done(),

  'pg-7': { kind: 'cells', frames: [
    { on: [1], say: 'You want card `C00042`. The table has 20,000 rows, and it could be any of them.', read: 0 },
    { on: [1], say: 'Without an index, Postgres reads every row until the end. That’s a `Seq Scan`.', read: 'all' },
    { on: [1], say: 'An index is a sorted list, like the one at the back of a book. Three jumps and you’re there: an `Index Scan`.', read: 'index' },
  ] },

  'pg-8': film('trains', ['id', 'name', 'capacity'], rowsOf('trains', [1, 2]))
    .step([1], '`BEGIN` starts a transaction. Both trains have their usual seats.')
    .step([2], 'Take 10 seats from Kestrel. It’s only pencilled in: nobody else can see it yet.', ({ rows }) => ({ rows: rows.map(r => (r.id === 1 ? { ...r, capacity: 410 } : r)), soft: [1] }))
    .step([3], 'Give them to Peregrine. If the power failed now, both changes would vanish together.', ({ rows }) => ({ rows: rows.map(r => (r.id === 2 ? { ...r, capacity: 390 } : r)), soft: [1, 2] }))
    .step([4], '`COMMIT` makes both final in the same instant.', { fresh: [1, 2] }).done({ check: 'SELECT id, name, capacity FROM trains WHERE id <= 2 ORDER BY id' }),

  'pg-9': film('stations', ['name', 'city', 'platforms'], [...rowsOf('stations')].sort((a, b) => a.city.localeCompare(b.city) || b.platforms - a.platforms))
    .step([2, 3, 4], 'Inside the brackets: number the stations in each city, biggest first.', ({ rows }) => {
      const seen = {}
      return { cols: ['name', 'city', 'n'], tint: 'city', rows: rows.map(r => ({ ...r, n: (seen[r.city] = (seen[r.city] ?? 0) + 1) })) }
    })
    .step([1], 'Call that `ranked`. Now `n` is an ordinary column.', { title: 'ranked', hot: ['n'], tint: 'city' })
    .step([6], '`WHERE n = 1` keeps the top one in each city.', both(failing(r => r.n === 1), { hot: ['n'], tint: 'city' }))
    .step([6], 'One row per city, and you still know which station it was.', both(keep(r => r.n === 1), { cols: ['city', 'name'] })).done(),

  // ---- MongoDB ----
  'mongo-1': film('passengers', ['name', 'tier', 'points'], docsOf('passengers'), 'docs')
    .step([1], '`db.passengers` is a collection. Each passenger is a document.')
    .step([1], '`find` checks every document against your filter, `tier: \'gold\'`.', both(failing(d => d.tier === 'gold'), { hot: ['tier'] }))
    .step([1], 'You get back the ones that match.', keep(d => d.tier === 'gold')).done(),

  'mongo-2': film('trains', ['name', 'kind', 'capacity'], docsOf('trains'), 'docs')
    .step([2], '`$lt` means “less than”. Who has fewer than 250 seats?', both(failing(d => d.capacity < 250), { hot: ['capacity'] }))
    .step([3], '`$in` means “any of these”. Their `kind` must be local or regional.', both(failing(d => d.capacity < 250 && ['local', 'regional'].includes(d.kind)), { hot: ['kind'] }))
    .step([1, 2, 3], 'Both tests have to pass.', keep(d => d.capacity < 250)).done(),

  'mongo-3': film('trains', ['_id', 'name', 'kind', 'capacity'], docsOf('trains'), 'docs')
    .step([1, 2], '`{}` is an empty filter, so every train matches.')
    .step([2], 'The second part picks the fields. `_id` comes along unless you say `_id: 0`.', { cols: ['name', 'capacity'] })
    .step([3], '`.sort({ capacity: 1 })` puts the smallest first.', sortBy('capacity'))
    .step([4], '`.limit(2)` keeps the first two.', ({ rows }) => ({ rows: rows.slice(0, 2) })).done(),

  'mongo-4': film('trains', ['name', 'specs', 'tags'], docsOf('trains'), 'docs')
    .step([1], 'A field can hold another document, like `specs`, or a list, like `tags`.')
    .step([1], 'A dot reaches inside: `\'specs.cars\': 8`.', both(failing(d => d.specs.cars === 8), { hot: ['specs'] }))
    .step([1], 'On a list, `tags: \'cafe\'` asks whether the list contains it.', both(failing(d => d.specs.cars === 8 && d.tags.includes('cafe')), { hot: ['tags'] }))
    .step([1], 'One train has 8 cars and a cafe.', keep(d => d.specs.cars === 8 && d.tags.includes('cafe'))).done(),

  'mongo-5': film('trains', ['_id', 'name', 'kind', 'specs', 'tags'], docsOf('trains', [5, 6]), 'docs')
    .step([1], 'Here are the last two trains in the collection.')
    .step([2, 3, 4, 5, 6], '`insertOne` adds your document exactly as you wrote it.', ({ rows }) => ({ rows: [...rows, { key: 9, _id: 9, name: 'Linnet', kind: 'local', specs: { topSpeed: 110, cars: 2 }, tags: ['bikes'] }], fresh: [9] }))
    .step([4], 'Notice there’s no `capacity`, and Mongo didn’t mind. Checking is your app’s job.', { hot: ['name'] }).done({ check: 'db.trains.find({ _id: { $gte: 5 } })' }),

  'mongo-6': film('trains', ['name', 'kind', 'capacity'], docsOf('trains', [4, 5, 6]), 'docs')
    .step([2], 'The first part finds the document to change.', { off: [4, 6], hot: ['name'] })
    .step([3], '`$set` replaces a value.', ({ rows }) => ({ rows: rows.map(d => (d._id === 5 ? { ...d, kind: 'heritage' } : d)), fresh: [5] }))
    .step([3], '`$inc` adds to a number. Adding -10 takes 10 away.', ({ rows }) => ({ rows: rows.map(d => (d._id === 5 ? { ...d, capacity: 110 } : d)), fresh: [5], hot: ['capacity'] })).done({ check: 'db.trains.find({ _id: { $in: [4, 5, 6] } })' }),

  'mongo-7': film('trains', ['name', 'kind', 'capacity'], docsOf('trains'), 'docs')
    .step([1], 'All the trains enter the pipeline.')
    .step([2], 'Stage one, `$match`, lets through trains with more than 200 seats.', both(keep(d => d.capacity > 200), { hot: ['capacity'] }))
    .step([3], 'Stage two, `$group`, collects them by `kind`…', both(sortBy('kind'), { tint: 'kind' }))
    .step([3], '…and `$sum` adds up the seats in each pile.', both(pile('kind', (items, kind) => ({ _id: kind, seats: sum(items, 'capacity') })), { cols: ['_id', 'seats'], tint: '_id' })).done(),

  'mongo-8': film('trains', ['name', 'tags'], docsOf('trains', [1, 2, 3]), 'docs')
    .step([1], 'Three trains, and each has a list of tags.', { hot: ['tags'] })
    .step([2], '`$unwind` unpacks the list: one document for every tag.', ({ rows }) => ({ rows: rows.flatMap(d => d.tags.map((tag, i) => ({ key: i ? `${d.key}.${i}` : d.key, name: d.name, tags: tag, from: d.key }))) }))
    .step([3], 'Now each tag is a single value, so you can group by it.', both(sortBy('tags'), { tint: 'tags' }))
    .step([3], '`$sum: 1` adds one for each document in the pile.', both(pile('tags', (items, tag) => ({ _id: tag, trains: items.length })), { cols: ['_id', 'trains'], tint: '_id' })).done({ only: { trains: [1, 2, 3] } }),

  'mongo-9': film('trips', ['_id', 'trainId', 'to'], docsOf('trips', [101, 102, 103]), 'docs')
    .step([1], 'A trip stores the train’s id, not its name.', { hot: ['trainId'] })
    .step([2, 3, 4], '`$lookup` takes each `trainId` and finds the train with that `_id`.', ({ rows }) => ({ cols: ['_id', 'trainId', 'train'], hot: ['trainId', 'train'], other: ['train'], rows: rows.map(d => ({ ...d, train: [{ _id: d.trainId, name: docsOf('trains', [d.trainId])[0].name }] })) }))
    .step([4], 'Look at the square brackets: the match arrives as a list, even when there’s only one.', { hot: ['train'], other: ['train'] }).done({ loose: true }),

  'mongo-10': film('trains', ['name', 'kind', 'capacity'], docsOf('trains'), 'docs')
    .step([1], 'Each stage passes its documents to the next, like stations on a line.')
    .step([2], 'Stage one sorts them, biggest first.', sortBy('capacity', -1))
    .step([3], 'Stage two keeps two.', ({ rows }) => ({ rows: rows.slice(0, 2) }))
    .step([4], 'Stage three shapes what’s left.', { cols: ['name'] }).done(),

  // ---- Node.js ----
  'node-1': flow(['math.js', 'app.js'], [
    { on: [1, 2, 3], at: 0, card: 'double', say: 'A file keeps its functions to itself. Nobody outside can see `double` yet.' },
    { on: [5], at: 0, card: '{ double }', tone: 'good', say: '`module.exports` puts it on the platform, ready for other files.' },
    { on: [5], at: 1, card: '{ double }', tone: 'good', notes: { 1: 'double(4) is 8' }, say: 'Another file calls `require(\'./math\')` and gets exactly what you exported.' },
  ]),
  'node-2': film('trains', ['name', 'kind', 'capacity'], docsOf('trains'), 'docs')
    .step([1], '`trains` is a list of objects.')
    .step([2], '`filter` runs your test on each one: more than 200 seats?', both(failing(t => t.capacity > 200), { hot: ['capacity'] }))
    .step([2], 'Items that fail are dropped.', keep(t => t.capacity > 200))
    .step([3], '`map` turns each item into something new. Here, an object with only a `label`.', ({ rows }) => ({ cols: ['label'], rows: rows.map(r => ({ key: r.key, label: r.name })) })).done(),
  'node-3': { kind: 'lanes', span: 100, lanes: ['load()', 'the database', 'other requests'], frames: [
    { on: [1, 2, 3], now: 14, bars: [{ lane: 0, from: 0, to: 14, label: 'asks' }], say: '`load` asks the database for something. That takes a while.' },
    { on: [3], now: 64, bars: [{ lane: 0, from: 0, to: 14, label: 'asks' }, { lane: 0, from: 14, to: 64, label: 'await', soft: true }, { lane: 1, from: 14, to: 64, label: 'fetchAll()' }, { lane: 2, from: 22, to: 38, label: 'served' }, { lane: 2, from: 42, to: 60, label: 'served' }], say: '`await` pauses only this function. Node keeps serving everyone else.' },
    { on: [3], now: 90, bars: [{ lane: 0, from: 0, to: 14, label: 'asks' }, { lane: 0, from: 14, to: 64, label: 'await', soft: true }, { lane: 1, from: 14, to: 64, label: 'fetchAll()' }, { lane: 2, from: 22, to: 38, label: 'served' }, { lane: 2, from: 42, to: 60, label: 'served' }, { lane: 0, from: 64, to: 90, label: 'returns', tone: 'good' }], say: 'When the answer arrives, `load` carries on from the same line.' },
    { on: [4, 5], now: 90, bars: [{ lane: 0, from: 0, to: 14, label: 'asks' }, { lane: 0, from: 14, to: 50, label: 'await', soft: true }, { lane: 1, from: 14, to: 50, label: 'fails', tone: 'bad' }, { lane: 0, from: 50, to: 90, label: 'returns []', tone: 'good' }], say: 'If the database fails instead, `await` throws, and `catch` gives a safe answer.' },
  ] },
  'node-4': { kind: 'lanes', span: 100, lanes: ['getUser', 'getOrders'], frames: [
    { on: [], now: 92, bars: [{ lane: 0, from: 2, to: 44, label: '400 ms' }, { lane: 1, from: 44, to: 92, label: '450 ms' }], say: 'With one `await` after another, the second call waits for the first. 850 ms in all.' },
    { on: [2, 3], now: 50, bars: [{ lane: 0, from: 2, to: 44, label: '400 ms', tone: 'good' }, { lane: 1, from: 2, to: 50, label: '450 ms', tone: 'good' }], say: 'Inside `Promise.all`, both start at the same moment.' },
    { on: [1], now: 50, bars: [{ lane: 0, from: 2, to: 44, label: 'user', tone: 'good' }, { lane: 1, from: 2, to: 50, label: 'orders', tone: 'good' }], say: 'It finishes with the slowest one, after 450 ms. The results come back in the order you listed them.' },
  ] },
  'node-5': flow(['bell', 'listener'], [
    { on: [2], at: 0, card: null, say: '`bell` can announce things. So far, nobody is listening.' },
    { on: [4], at: 0, card: null, notes: { 1: 'waiting for ring' }, say: '`.on(\'ring\', …)` signs up a function to be called later.' },
    { on: [5], at: 0, card: 'Front door', notes: { 1: 'waiting for ring' }, say: '`.emit(\'ring\', \'Front door\')` makes the announcement.' },
    { on: [4], at: 1, card: 'Front door', tone: 'good', notes: { 1: 'prints Front door' }, say: 'Every listener gets the data. The bell doesn’t know or care who they are.' },
  ]),
  'node-6': flow(['browser', 'app', 'your route'], [
    { on: [2], at: 0, card: 'GET /hello', say: 'A browser asks your server for `/hello`.' },
    { on: [4], at: 1, card: 'GET /hello', say: 'Express looks for a route with that method and address.' },
    { on: [4, 5], at: 2, card: 'GET /hello', say: 'It matches, so your function runs, with `req` and `res`.' },
    { on: [5], at: 0, card: '{ message }', tone: 'good', say: '`res.json` sends the answer back. Status 200, all good.' },
  ]),
  'node-7': flow(['browser', '/stations/:code', 'your route'], [
    { on: [1], at: 0, card: '/stations/NTH', say: 'Someone asks for the station `NTH`.' },
    { on: [1], at: 1, card: '/stations/NTH', notes: { 1: 'code is NTH' }, say: '`:code` is a blank to fill in. It takes whatever stands in that place.' },
    { on: [2], at: 2, card: 'code: "NTH"', notes: { 1: 'code is NTH' }, say: 'Your function reads it from `req.params.code`. It’s always text, even if it looks like a number.' },
    { on: [2], at: 0, card: '{ code: "NTH" }', tone: 'good', say: 'One route answers for every station.' },
  ]),
  'node-8': flow(['browser', 'express.json', 'your check', 'saved'], [
    { on: [3], at: 0, card: '{"text":"Hi"}', say: 'A `POST` request carries data, as text.' },
    { on: [1], at: 1, card: '{ text: "Hi" }', say: '`express.json()` turns that text into an object, on `req.body`.' },
    { on: [4, 7], at: 3, card: '201 Created', tone: 'good', say: 'It passes your check, so save it and answer 201.' },
    { on: [3], at: 0, card: '{}', say: 'Now somebody forgets the text.' },
    { on: [4, 5], at: 2, card: '400 Bad request', tone: 'bad', say: 'Your check stops it right there. Nothing bad gets saved.' },
  ]),
  'node-9': flow(['browser', 'logger', 'your route'], [
    { on: [6], at: 0, card: 'GET /trains', say: '`app.use(logger)` puts a function in front of every route.' },
    { on: [1, 2], at: 1, card: 'GET /trains', notes: { 1: 'logs it' }, say: 'So the request stops there first, and the logger writes it down.' },
    { on: [3], at: 2, card: 'GET /trains', tone: 'good', say: '`next()` waves it through to the route.' },
    { on: [3], at: 1, card: 'GET /trains', tone: 'bad', notes: { 1: 'no next()' }, say: 'Without `next()`, and without an answer, the browser would wait forever.' },
  ]),
  'node-10': flow(['browser', 'your route', 'error handler'], [
    { on: [], at: 1, card: 'GET /tickets/7', say: 'A request reaches your route.' },
    { on: [], at: 1, card: 'database is down', tone: 'bad', say: 'Something throws.' },
    { on: [1, 2], at: 2, card: 'database is down', tone: 'bad', notes: { 2: 'logs the details' }, say: 'Express sends the error to the function with four arguments. You log the real reason there.' },
    { on: [3], at: 0, card: '500 Something went wrong', tone: 'good', say: 'The visitor gets a safe, vague message. Your secrets stay on the server.' },
  ]),

  // ---- Spring Boot ----
  'spring-1': flow(['browser', 'Spring', 'HelloController'], [
    { on: [1, 2], at: 1, card: null, notes: { 1: 'starting up' }, say: 'When the app starts, Spring looks for classes marked `@RestController`.' },
    { on: [4], at: 1, card: null, notes: { 1: 'GET /hello → hello()' }, say: 'It reads `@GetMapping("/hello")` and remembers which method answers that address.' },
    { on: [4], at: 0, card: 'GET /hello', notes: { 1: 'GET /hello → hello()' }, say: 'A browser asks for `/hello`.' },
    { on: [5, 6], at: 2, card: 'GET /hello', say: 'Spring calls your method. You never call it yourself.' },
    { on: [6], at: 0, card: 'Hi there', tone: 'good', say: 'Whatever it returns goes back to the browser.' },
  ]),
  'spring-2': flow(['browser', 'Spring', 'your method'], [
    { on: [6], at: 0, card: 'GET /stations/main', say: 'Someone asks for the main station.' },
    { on: [1, 7, 8], at: 2, card: 'Station[id=1, name=Calder]', say: 'Your method creates a `Station` record. That’s a Java object, and browsers don’t speak Java.' },
    { on: [1], at: 1, card: '{"id":1,"name":"Calder"}', notes: { 1: 'turns it into JSON' }, say: 'So Spring turns it into JSON, with a field for each part of the record.' },
    { on: [1], at: 0, card: '{"id":1,"name":"Calder"}', tone: 'good', say: 'Any app, in any language, can read that.' },
  ]),
  'spring-3': flow(['browser', 'Spring', 'box()'], [
    { on: [6], at: 0, card: '/boxes/3?height=2', say: 'This address carries two values: 3 in the path, and 2 after the question mark.' },
    { on: [6, 7], at: 1, card: 'width = 3', notes: { 1: 'path' }, say: '`{width}` marks a blank in the path. `@PathVariable` picks up what’s there, as an `int`.' },
    { on: [8], at: 1, card: 'height = 2', notes: { 1: 'query' }, say: '`@RequestParam` reads `height` from after the question mark. Left out, it would be 1.' },
    { on: [9], at: 2, card: 'box(3, 2)', say: 'Then Spring calls your method with both.' },
    { on: [9], at: 0, card: '{"width":3,"height":2,"area":6}', tone: 'good', say: 'You wrote no code to split the address or convert the numbers.' },
  ]),
  'spring-4': flow(['GreetingService', 'Spring', 'GreetingController'], [
    { on: [1, 2], at: 0, card: 'a service', say: '`@Service` tells Spring: please create one of these.' },
    { on: [1], at: 1, card: 'a service', notes: { 1: 'keeps it ready' }, say: 'Spring makes one when the app starts, and keeps it. That object is a bean.' },
    { on: [12, 13], at: 1, card: 'a service', notes: { 1: 'keeps it ready', 2: 'needs one' }, say: 'The controller’s constructor says it needs a `GreetingService`.' },
    { on: [12, 13], at: 2, card: 'a service', tone: 'good', say: 'So Spring passes it in. Nobody wrote `new`.' },
    { on: [18], at: 2, card: 'greet("Ada")', tone: 'good', say: 'The controller can now use it for every request.' },
  ]),
  'spring-5': flow(['browser', 'room()', 'rooms'], [
    { on: [5, 7], at: 2, card: 'room 1', say: 'Look up room 1.' },
    { on: [8, 9], at: 1, card: 'Optional[Waiting room]', say: 'The `Optional` is a box with something in it, so `isPresent()` is true.' },
    { on: [9], at: 0, card: '200 Waiting room', tone: 'good', say: 'Send what’s in the box, with status 200.' },
    { on: [7], at: 2, card: 'room 9', say: 'Now look up room 9, which doesn’t exist.' },
    { on: [7, 8], at: 1, card: 'Optional.empty', tone: 'bad', say: 'The box is empty. Opening it with `get()` would crash.' },
    { on: [11], at: 0, card: '404 Not Found', tone: 'bad', say: 'So answer 404: a clear “no”, not a crash.' },
  ]),
  'spring-6': flow(['browser', '@Valid', 'add()'], [
    { on: [8, 10], at: 0, card: '{"text":"Hi"}', say: 'The browser posts a note.' },
    { on: [1, 10], at: 1, card: '{"text":"Hi"}', notes: { 1: 'text is not blank' }, say: 'Spring builds a `NewNote` from it. `@Valid` checks the rules you put on its fields.' },
    { on: [11], at: 2, card: 'Note 1', say: 'It passes, so your method runs.' },
    { on: [9], at: 0, card: '201 Created', tone: 'good', say: '`@ResponseStatus` makes the answer a 201: created.' },
    { on: [1], at: 1, card: '{"text":""}', tone: 'bad', notes: { 1: 'must not be blank' }, say: 'An empty note breaks `@NotBlank`.' },
    { on: [10], at: 0, card: '400 Bad Request', tone: 'bad', say: 'Spring answers 400 for you. Your method never even runs.' },
  ]),
  'spring-7': film('book', ['title', 'pages'], [['Dune', 612], ['Emma', 474], ['Kim', 368], ['Persuasion', 249], ['Middlemarch', 880]].map(([title, pages], i) => ({ key: i, title, pages })))
    .step([1, 2], 'Each `Book` object is stored as a row.')
    .step([14], 'You only write an interface. Spring writes the code behind it, by reading the method’s name.')
    .step([15], '`findBy` `Pages` `LessThan`: keep books with fewer pages than the number you pass, say 500.', both(failing(r => r.pages < 500), { hot: ['pages'] }))
    .step([15], 'Those are the matches.', keep(r => r.pages < 500))
    .step([15], '`OrderBy` `Title` `Asc`: sort by title, from A to Z.', sortBy('title')).done({ loose: true }),
  'spring-8': flow(['browser', 'a controller', 'GateErrors'], [
    { on: [], at: 1, card: 'GET /gates/north', say: 'A request reaches one of your controllers.' },
    { on: [1, 2, 3], at: 1, card: 'GateClosedException', tone: 'bad', say: 'The gate is closed, so the code throws. It doesn’t think about statuses at all.' },
    { on: [7, 8, 10], at: 2, card: 'GateClosedException', tone: 'bad', say: 'Spring finds the `@ExceptionHandler` that takes this kind of exception.' },
    { on: [11, 12, 13], at: 2, card: '{"error":"north is closed"}', say: 'That method decides what the answer looks like.' },
    { on: [11], at: 0, card: '409 {"error":"north is closed"}', tone: 'good', say: 'Every controller in the app now fails in the same tidy way.' },
  ]),
  'spring-9': film('wallets', ['owner', 'points'], [{ key: 'a', owner: 'Amara', points: 1240 }, { key: 'd', owner: 'Dev', points: 480 }])
    .step([], 'Moving 300 points takes two steps: take them from one wallet, then add them to the other.')
    .step([], 'Without a transaction, step one is saved at once. If step two fails, 300 points are gone.', ({ rows }) => ({ rows: [{ ...rows[0], points: 940 }, rows[1]], bad: ['a'] }))
    .step([5, 6], 'With `@Transactional`, changes are only pencilled in while the method runs.', ({ rows }) => ({ rows, soft: ['a'] }))
    .step([7, 8], 'If it throws, Spring rubs everything out. Nothing was lost.', ({ rows }) => ({ rows: [{ ...rows[0], points: 1240 }, rows[1]], fresh: ['a'] }))
    .step([5, 6], 'If it reaches the end, both changes become final together.', ({ rows }) => ({ rows: [{ ...rows[0], points: 940 }, { ...rows[1], points: 780 }], fresh: ['a', 'd'] })).done({ loose: true }),
  'spring-10': flow(['controller', 'rent()', 'lockers'], [
    { on: [6], at: 1, card: 'rent(1)', say: 'Someone wants locker 1.' },
    { on: [7], at: 2, card: 'locker 1', notes: { 2: 'empty' }, say: 'It exists, and it’s empty.' },
    { on: [12, 13], at: 0, card: 'Locker 1 is yours', tone: 'good', say: 'So mark it as taken and say yes.' },
    { on: [9, 10], at: 1, card: 'rent(2)', tone: 'bad', notes: { 2: 'taken' }, say: 'Locker 2 is taken. Throwing a `CONFLICT` answers 409, and nothing is changed.' },
    { on: [7, 8], at: 1, card: 'rent(9)', tone: 'bad', notes: { 2: 'no such locker' }, say: 'There is no locker 9. `orElseThrow` answers 404 before the rest of the method runs.' },
  ]),
}
