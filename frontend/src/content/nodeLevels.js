// Each test gets { exports, logs, request, assert, wait } from nodeEngine.js.

const TICKET = { from: 'Harbour Gate', to: 'Northam Central' }

const levels = [
  {
    id: 'node-1', name: 'Modules', mode: 'build', xp: 20,
    title: 'Export your first function',
    story: 'The announcement system is a Node.js app. It needs a function that writes the platform message.',
    learn: [
      'Node runs JavaScript outside the browser. Code is split into files called **modules**.',
      'Whatever you put on `module.exports` is what other files get when they `require` yours.',
      'Text in backticks can include values: `` `Platform ${number}` ``.',
    ],
    example: "function double(n) {\n  return n * 2\n}\n\nmodule.exports = { double }",
    task: 'Build a function `announce(train, platform)` that returns text like `Kestrel is now at platform 4`, and export it.',
    tiles: ['function announce(train, platform) {', 'return `${train} is now at platform ${platform}`', '}', 'module.exports = { announce }', 'console.log(`${train} is now at platform ${platform}`)', 'return `train is now at platform`'],
    joiner: '\n',
    solution: 'function announce(train, platform) {\nreturn `${train} is now at platform ${platform}`\n}\nmodule.exports = { announce }',
    tests: [
      { name: 'announce is exported', run: ({ exports, assert }) => assert.isFunction(exports.announce, 'announce') },
      { name: 'It names the train and platform', run: ({ exports, assert }) => assert.equal(exports.announce('Kestrel', 4), 'Kestrel is now at platform 4', 'the message') },
      { name: 'It works for any train', run: ({ exports, assert }) => assert.equal(exports.announce('Wren', '1A'), 'Wren is now at platform 1A', 'the message') },
    ],
    hints: ['Open the function first, and close it with `}`.', 'The function must hand the text back, so use `return`, not `console.log`.', 'The export goes last, after the closing `}`.'],
    takeaway: 'Return values from functions and log at the edges. Returned values can be tested; logs can’t.',
  },
  {
    id: 'node-2', name: 'Shape data', mode: 'write', xp: 30,
    title: 'Clean up the response',
    story: 'The database returns more than passengers should see, including staff notes. Tidy it before it leaves the server.',
    learn: [
      '`filter` keeps the items that pass a test. `map` turns each item into something new. Both return a new list.',
      'Building a new object field by field means nothing leaks out by accident.',
    ],
    example: "const names = trains\n  .filter(t => t.capacity > 200)\n  .map(t => ({ label: t.name }))",
    task: 'Finish `toBoard(trips)`: drop trips whose `status` is `cancelled`, and return the rest as `{ id, to, delayed }`, where `delayed` is true if `delayMin` is above 0.',
    starter: 'function toBoard(trips) {\n  return trips\n}\n\nmodule.exports = { toBoard }\n',
    solution: "function toBoard(trips) { return trips.filter(t => t.status !== 'cancelled').map(t => ({ id: t.id, to: t.to, delayed: t.delayMin > 0 })) }\nmodule.exports = { toBoard }",
    tests: [
      { name: 'Cancelled trips are left out', run: ({ exports, assert }) => { assert.isFunction(exports.toBoard, 'toBoard'); assert.equal(exports.toBoard([{ id: 1, to: 'Calder', delayMin: 0, status: 'cancelled' }]), [], 'the board') } },
      { name: 'Staff notes never leak', run: ({ exports, assert }) => assert.equal(exports.toBoard([{ id: 2, to: 'Westry', delayMin: 5, status: 'scheduled', staffNote: 'driver late' }]), [{ id: 2, to: 'Westry', delayed: true }], 'the board') },
      { name: 'On-time trips are not delayed', run: ({ exports, assert }) => assert.equal(exports.toBoard([{ id: 3, to: 'Northam', delayMin: 0, status: 'arrived' }]), [{ id: 3, to: 'Northam', delayed: false }], 'the board') },
    ],
    hints: ["Start with `.filter(t => t.status !== 'cancelled')`.", 'Then `.map(t => ({ … }))`. The extra brackets make it return an object.', '`delayed: t.delayMin > 0` is already true or false.'],
    takeaway: 'Never send database rows straight to the client. Choose the fields yourself.',
  },
  {
    id: 'node-3', name: 'Async and await', mode: 'write', xp: 40,
    title: 'Wait for the database',
    story: 'Looking up a train takes time. The server mustn’t freeze while it waits, and mustn’t crash when the train doesn’t exist.',
    learn: [
      'Slow work returns a **promise**: a value that arrives later. Inside an `async` function, `await` waits for it without blocking other requests.',
      'If the promise fails, `await` throws. Catch it with `try` and `catch`.',
    ],
    example: "async function load(db) {\n  try {\n    return await db.fetchAll()\n  } catch (err) {\n    return []\n  }\n}",
    task: 'Write `describe(db, id)`. Await `db.findTrain(id)` and return text like `Kestrel (express)`. If it fails, return `Unknown train`.',
    starter: 'async function describe(db, id) {\n  \n}\n\nmodule.exports = { describe }\n',
    solution: 'async function describe(db, id) { try { const t = await db.findTrain(id); return `${t.name} (${t.kind})` } catch { return "Unknown train" } }\nmodule.exports = { describe }',
    tests: [
      { name: 'It waits for the train', run: async ({ exports, assert, wait }) => { assert.isFunction(exports.describe, 'describe'); assert.equal(await exports.describe({ findTrain: async id => { await wait(20); return { id, name: 'Kestrel', kind: 'express' } } }, 1), 'Kestrel (express)', 'the text') } },
      { name: 'It passes the id along', run: async ({ exports, assert }) => { let seen; await exports.describe({ findTrain: async id => { seen = id; return { name: 'Wren', kind: 'local' } } }, 5); assert.equal(seen, 5, 'the id sent to findTrain') } },
      { name: 'A failed lookup is handled', run: async ({ exports, assert }) => assert.equal(await exports.describe({ findTrain: async () => { throw new Error('no such train') } }, 99), 'Unknown train', 'the text') },
    ],
    hints: ['`const train = await db.findTrain(id)`', 'Return `` `${train.name} (${train.kind})` ``.', 'Wrap both lines in `try { … } catch { return \'Unknown train\' }`.'],
    takeaway: 'Forgetting `await` is the classic bug: you get a promise where you expected a value.',
  },
  {
    id: 'node-4', name: 'Run in parallel', mode: 'write', xp: 40,
    title: 'Three calls at once',
    story: 'The station screen loads trains, then weather, then alerts, one after another. It takes three times longer than it should.',
    learn: [
      'Two `await`s in a row run one after the other. If the calls don’t depend on each other, start them together.',
      '`await Promise.all([a(), b()])` waits for all of them and returns the results in the same order.',
    ],
    example: 'const [user, orders] = await Promise.all([\n  getUser(id),\n  getOrders(id),\n])',
    task: 'Rewrite `loadScreen(api)` so `getTrains`, `getWeather` and `getAlerts` run at the same time. Return `{ trains, weather, alerts }`.',
    starter: 'async function loadScreen(api) {\n  const trains = await api.getTrains()\n  const weather = await api.getWeather()\n  const alerts = await api.getAlerts()\n  return { trains, weather, alerts }\n}\n\nmodule.exports = { loadScreen }\n',
    solution: 'async function loadScreen(api) { const [trains, weather, alerts] = await Promise.all([api.getTrains(), api.getWeather(), api.getAlerts()]); return { trains, weather, alerts } }\nmodule.exports = { loadScreen }',
    tests: [
      { name: 'Everything is returned', run: async ({ exports, assert }) => { assert.isFunction(exports.loadScreen, 'loadScreen'); assert.equal(await exports.loadScreen({ getTrains: async () => [1], getWeather: async () => 'fog', getAlerts: async () => [] }), { trains: [1], weather: 'fog', alerts: [] }, 'the screen') } },
      { name: 'The calls overlap', run: async ({ exports, assert, wait }) => {
        let running = 0, most = 0
        const call = value => async () => { running++; most = Math.max(most, running); await wait(40); running--; return value }
        await exports.loadScreen({ getTrains: call([]), getWeather: call(''), getAlerts: call([]) })
        assert.ok(most === 3, `Only ${most} call${most === 1 ? '' : 's'} ran at a time. Start all three before waiting.`)
      } },
    ],
    hints: ['Put the three calls, without `await`, in a list.', 'Wait for the list: `await Promise.all([ … ])`.', 'Unpack it: `const [trains, weather, alerts] = await Promise.all([ … ])`.'],
    takeaway: 'This is often the cheapest speed-up in a backend: same work, a third of the wait.',
  },
  {
    id: 'node-5', name: 'Events', mode: 'write', xp: 40,
    title: 'Ring the bell',
    story: 'When a train arrives, the board, the lights and the speakers all need to know. The train shouldn’t have to know about any of them.',
    learn: [
      'An `EventEmitter` lets one part of an app announce something, and any number of others listen.',
      '`.on(name, fn)` listens. `.emit(name, data)` announces. A lot of Node itself is built this way.',
    ],
    example: "const EventEmitter = require('events')\nconst bell = new EventEmitter()\n\nbell.on('ring', who => console.log(who))\nbell.emit('ring', 'Front door')",
    task: 'Finish the `Station` class. `arrive(train)` should add the train to `this.platform` and then emit `arrival` with the train.',
    starter: "const EventEmitter = require('events')\n\nclass Station extends EventEmitter {\n  constructor() {\n    super()\n    this.platform = []\n  }\n\n  arrive(train) {\n    \n  }\n}\n\nmodule.exports = { Station }\n",
    solution: "const EventEmitter = require('events')\nclass Station extends EventEmitter { constructor() { super(); this.platform = [] } arrive(train) { this.platform.push(train); this.emit('arrival', train) } }\nmodule.exports = { Station }",
    tests: [
      { name: 'The train is on the platform', run: ({ exports, assert }) => { assert.isFunction(exports.Station, 'Station'); const s = new exports.Station(); s.arrive('Heron'); assert.equal(s.platform, ['Heron'], 'this.platform') } },
      { name: 'Listeners hear about it', run: ({ exports, assert }) => { const s = new exports.Station(); const heard = []; s.on('arrival', t => heard.push(`board: ${t}`)); s.on('arrival', t => heard.push(`lights: ${t}`)); s.arrive('Heron'); assert.equal(heard, ['board: Heron', 'lights: Heron'], 'what the listeners heard') } },
      { name: 'It’s on the platform before the bell rings', run: ({ exports, assert }) => { const s = new exports.Station(); let count; s.on('arrival', () => { count = s.platform.length }); s.arrive('Heron'); assert.equal(count, 1, 'trains on the platform when the event fires') } },
    ],
    hints: ['The class already is an emitter, so use `this`.', 'First `this.platform.push(train)`.', "Then `this.emit('arrival', train)`."],
    takeaway: 'Events let you add a new listener later without touching the code that announces.',
  },
  {
    id: 'node-6', name: 'First route', mode: 'write', xp: 40,
    title: 'Answer a request',
    story: 'Time to open the ticket office to the internet. The first endpoint tells the monitoring system the server is alive.',
    learn: [
      '**Express** is the most used web framework for Node. You tell it which function answers which address.',
      '`req` is what the client sent. `res` is how you answer: `res.json({ … })` sends JSON.',
    ],
    example: "const express = require('express')\nconst app = express()\n\napp.get('/hello', (req, res) => {\n  res.json({ message: 'Hi there' })\n})\n\nmodule.exports = app",
    task: 'Answer `GET /health` with `{ status: \'ok\' }`, and `GET /trains` with the `trains` list.',
    starter: "const express = require('express')\nconst app = express()\n\nconst trains = [\n  { id: 1, name: 'Kestrel' },\n  { id: 5, name: 'Wren' },\n]\n\n\nmodule.exports = app\n",
    solution: "const express = require('express')\nconst app = express()\nconst trains = [{ id: 1, name: 'Kestrel' }, { id: 5, name: 'Wren' }]\napp.get('/health', (req, res) => res.json({ status: 'ok' }))\napp.get('/trains', (req, res) => res.json(trains))\nmodule.exports = app",
    tests: [
      { name: 'GET /health answers ok', run: async ({ exports, request, assert }) => { const r = await request(exports, 'GET', '/health'); assert.equal(r.status, 200, 'the status'); assert.equal(r.body, { status: 'ok' }, 'the body') } },
      { name: 'GET /trains lists the trains', run: async ({ exports, request, assert }) => assert.equal((await request(exports, 'GET', '/trains')).body, [{ id: 1, name: 'Kestrel' }, { id: 5, name: 'Wren' }], 'the body') },
      { name: 'Unknown addresses still give a 404', run: async ({ exports, request, assert }) => assert.equal((await request(exports, 'GET', '/ghost-train')).status, 404, 'the status') },
    ],
    hints: ["Follow the example: `app.get('/health', (req, res) => { … })`.", "`res.json({ status: 'ok' })`", "The second route is just `res.json(trains)`."],
    takeaway: 'Hosting services poll a route like `/health` to decide whether your app needs restarting.',
  },
  {
    id: 'node-7', name: 'Params and 404', mode: 'write', xp: 40,
    title: 'One train, please',
    story: 'The app asks for a single train by its id. Sometimes that train doesn’t exist, and the app needs to be told clearly.',
    learn: [
      '`/trains/:id` matches any id. The value is in `req.params.id`, and it’s always **text**, so convert it with `Number()`.',
      'Set a status code before the body: `res.status(404).json({ … })`. 200 means fine, 404 means not found.',
    ],
    example: "app.get('/stations/:code', (req, res) => {\n  res.json({ code: req.params.code })\n})",
    task: 'Answer `GET /trains/:id` with the matching train. If there isn’t one, send status 404 with `{ error: \'Train not found\' }`.',
    starter: "const express = require('express')\nconst app = express()\n\nconst trains = [\n  { id: 1, name: 'Kestrel' },\n  { id: 5, name: 'Wren' },\n]\n\napp.get('/trains/:id', (req, res) => {\n  \n})\n\nmodule.exports = app\n",
    solution: "const express = require('express')\nconst app = express()\nconst trains = [{ id: 1, name: 'Kestrel' }, { id: 5, name: 'Wren' }]\napp.get('/trains/:id', (req, res) => { const t = trains.find(t => t.id === Number(req.params.id)); if (!t) return res.status(404).json({ error: 'Train not found' }); res.json(t) })\nmodule.exports = app",
    tests: [
      { name: 'GET /trains/5 finds Wren', run: async ({ exports, request, assert }) => { const r = await request(exports, 'GET', '/trains/5'); assert.equal(r.status, 200, 'the status'); assert.equal(r.body, { id: 5, name: 'Wren' }, 'the body') } },
      { name: 'GET /trains/99 gives a 404', run: async ({ exports, request, assert }) => { const r = await request(exports, 'GET', '/trains/99'); assert.equal(r.status, 404, 'the status'); assert.equal(r.body, { error: 'Train not found' }, 'the body') } },
    ],
    hints: ['Find it: `trains.find(t => t.id === Number(req.params.id))`.', 'If nothing was found, `return` early with the 404.', "`if (!train) return res.status(404).json({ error: 'Train not found' })`"],
    takeaway: 'Status codes are for machines, messages are for people. A good API sends both.',
  },
  {
    id: 'node-8', name: 'Post and validate', mode: 'write', xp: 50,
    title: 'Sell a ticket',
    story: 'Passengers can now buy tickets online. Someone has already tried to buy minus four seats.',
    learn: [
      'A `POST` request creates something. Its data is in `req.body`, but only after you turn on `app.use(express.json())`.',
      'Never trust what arrives. Check it, and answer 400 (bad request) if it’s wrong. Answer 201 (created) when you’ve saved it.',
    ],
    example: "app.use(express.json())\n\napp.post('/notes', (req, res) => {\n  if (!req.body.text) {\n    return res.status(400).json({ error: 'text is required' })\n  }\n  res.status(201).json({ id: 1, text: req.body.text })\n})",
    task: 'Handle `POST /tickets` with a body of `{ from, to, seats }`. `from` and `to` are required, and `seats` must be a whole number of at least 1. If anything is wrong, answer 400 with an `error`. Otherwise answer 201 with `{ id, from, to, seats }`, numbering tickets from 1.',
    starter: "const express = require('express')\nconst app = express()\napp.use(express.json())\n\nconst tickets = []\n\napp.post('/tickets', (req, res) => {\n  \n})\n\nmodule.exports = app\n",
    solution: "const express = require('express')\nconst app = express()\napp.use(express.json())\nconst tickets = []\napp.post('/tickets', (req, res) => { const { from, to, seats } = req.body ?? {}; if (!from || !to) return res.status(400).json({ error: 'from and to are required' }); if (!Number.isInteger(seats) || seats < 1) return res.status(400).json({ error: 'seats must be at least 1' }); const ticket = { id: tickets.length + 1, from, to, seats }; tickets.push(ticket); res.status(201).json(ticket) })\nmodule.exports = app",
    tests: [
      { name: 'A good ticket is created', run: async ({ exports, request, assert }) => { const r = await request(exports, 'POST', '/tickets', { body: { ...TICKET, seats: 2 } }); assert.equal(r.status, 201, 'the status'); assert.equal(r.body, { id: 1, ...TICKET, seats: 2 }, 'the body') } },
      { name: 'Ids count up', run: async ({ exports, request, assert }) => { await request(exports, 'POST', '/tickets', { body: { ...TICKET, seats: 1 } }); const r = await request(exports, 'POST', '/tickets', { body: { ...TICKET, seats: 1 } }); assert.equal(r.body?.id, 2, 'the second id') } },
      { name: 'A missing destination is refused', run: async ({ exports, request, assert }) => { const r = await request(exports, 'POST', '/tickets', { body: { from: 'Harbour Gate', seats: 1 } }); assert.equal(r.status, 400, 'the status'); assert.ok(r.body?.error, 'Send an error message with the 400.') } },
      { name: 'Minus four seats is refused', run: async ({ exports, request, assert }) => assert.equal((await request(exports, 'POST', '/tickets', { body: { ...TICKET, seats: -4 } })).status, 400, 'the status') },
      { name: 'Half a seat is refused', run: async ({ exports, request, assert }) => assert.equal((await request(exports, 'POST', '/tickets', { body: { ...TICKET, seats: 1.5 } })).status, 400, 'the status') },
    ],
    hints: ['Unpack it: `const { from, to, seats } = req.body`.', '`Number.isInteger(seats)` is false for text, halves and missing values.', 'Save with `tickets.push(ticket)`, using `tickets.length + 1` as the id, then `res.status(201).json(ticket)`.'],
    takeaway: 'Checks in the browser are for convenience. Checks on the server are the ones that protect you.',
  },
  {
    id: 'node-9', name: 'Middleware', mode: 'write', xp: 50,
    title: 'Check the pass',
    story: 'Anyone who finds the admin address can stop the trains. Staff should need a key.',
    learn: [
      '**Middleware** is a function that runs before the route. It can answer the request itself, or call `next()` to let it through.',
      'Read a header with `req.get(\'x-api-key\')`. Keep secrets in `process.env`, never in the code. 401 means “we don’t know who you are”.',
    ],
    example: "function logger(req, res, next) {\n  console.log(req.method, req.path)\n  next()\n}\n\napp.use(logger)",
    task: 'Write `requireKey`: if the `x-api-key` header isn’t equal to `process.env.API_KEY`, answer 401 with `{ error: \'Staff only\' }`. Use it on every `/admin` route, and leave `/health` open.',
    starter: "const express = require('express')\nconst app = express()\n\nfunction requireKey(req, res, next) {\n  \n}\n\napp.get('/health', (req, res) => res.json({ status: 'ok' }))\n\napp.get('/admin/stop', (req, res) => res.json({ stopped: true }))\n\nmodule.exports = app\n",
    solution: "const express = require('express')\nconst app = express()\nfunction requireKey(req, res, next) { if (req.get('x-api-key') !== process.env.API_KEY) return res.status(401).json({ error: 'Staff only' }); next() }\napp.get('/health', (req, res) => res.json({ status: 'ok' }))\napp.use('/admin', requireKey)\napp.get('/admin/stop', (req, res) => res.json({ stopped: true }))\nmodule.exports = app",
    tests: [
      { name: 'No key, no entry', run: async ({ exports, request, assert }) => { const r = await request(exports, 'GET', '/admin/stop'); assert.equal(r.status, 401, 'the status'); assert.equal(r.body, { error: 'Staff only' }, 'the body') } },
      { name: 'A wrong key is refused', run: async ({ exports, request, assert }) => assert.equal((await request(exports, 'GET', '/admin/stop', { headers: { 'x-api-key': 'guess' } })).status, 401, 'the status') },
      { name: 'The right key gets through', run: async ({ exports, request, assert }) => assert.equal((await request(exports, 'GET', '/admin/stop', { headers: { 'x-api-key': 'signal-box-7' } })).body, { stopped: true }, 'the body') },
      { name: '/health stays open', run: async ({ exports, request, assert }) => assert.equal((await request(exports, 'GET', '/health')).status, 200, 'the status') },
    ],
    rules: [{ test: /process\.env/, message: 'It works, but the key is written in the code. Read it from process.env.API_KEY.' }],
    hints: ["Compare `req.get('x-api-key')` with `process.env.API_KEY`.", '`return` after sending the 401, and call `next()` otherwise.', "Add `app.use('/admin', requireKey)` **above** the admin route. Order matters."],
    takeaway: 'Login checks, logging and rate limits are all middleware: written once, used on every route.',
  },
  {
    id: 'node-10', name: 'Terminus: go live', mode: 'write', boss: true, xp: 150,
    title: 'Open the ticket office',
    story: 'It’s opening night. The full API goes live, the database will fail at some point, and passengers must never see a crash.',
    learn: [
      'An error handler is middleware with **four** arguments: `(err, req, res, next)`. Put it last. Errors from `async` routes land there.',
      'Log the real error for yourself. Send the client something safe and vague.',
    ],
    example: "app.use((err, req, res, next) => {\n  console.error(err)\n  res.status(500).json({ error: 'Something went wrong' })\n})",
    task: 'Finish `createApp(db)`, which returns an app. `GET /tickets/:id` awaits `db.find(id)` with a number, and answers 404 if it returns null. `DELETE /tickets/:id` awaits `db.remove(id)`, then answers 204 with no body. If anything throws, answer 500 with `{ error: \'Something went wrong\' }`, and never include the real message.',
    starter: "const express = require('express')\n\nfunction createApp(db) {\n  const app = express()\n\n  \n\n  return app\n}\n\nmodule.exports = { createApp }\n",
    solution: "const express = require('express')\nfunction createApp(db) { const app = express(); app.get('/tickets/:id', async (req, res) => { const t = await db.find(Number(req.params.id)); if (!t) return res.status(404).json({ error: 'Ticket not found' }); res.json(t) }); app.delete('/tickets/:id', async (req, res) => { await db.remove(Number(req.params.id)); res.status(204).end() }); app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Something went wrong' }) }); return app }\nmodule.exports = { createApp }",
    tests: [
      { name: 'GET finds a ticket', run: async ({ exports, request, assert }) => { assert.isFunction(exports.createApp, 'createApp'); const app = exports.createApp({ find: async id => (id === 7 ? { id: 7, ...TICKET } : null) }); assert.equal((await request(app, 'GET', '/tickets/7')).body, { id: 7, ...TICKET }, 'the body') } },
      { name: 'GET gives a 404 for a missing ticket', run: async ({ exports, request, assert }) => { const app = exports.createApp({ find: async () => null }); const r = await request(app, 'GET', '/tickets/8'); assert.equal(r.status, 404, 'the status'); assert.ok(r.body?.error, 'Send an error message with the 404.') } },
      { name: 'DELETE removes it and answers 204', run: async ({ exports, request, assert }) => { let removed; const app = exports.createApp({ remove: async id => { removed = id } }); const r = await request(app, 'DELETE', '/tickets/7'); assert.equal(r.status, 204, 'the status'); assert.equal(removed, 7, 'the id passed to db.remove'); assert.ok(!r.body, 'A 204 has no body. Use .end().') } },
      { name: 'A broken database gives a safe 500', run: async ({ exports, request, assert }) => { const app = exports.createApp({ find: async () => { throw new Error('password=hunter2 rejected') } }); const r = await request(app, 'GET', '/tickets/7'); assert.ok(!r.unhandled, 'The error reached Express with no handler. Add app.use((err, req, res, next) => …) after your routes.'); assert.equal(r.status, 500, 'the status'); assert.equal(r.body, { error: 'Something went wrong' }, 'the body') } },
    ],
    hints: ['Make both routes `async (req, res) => { … }` and convert the id with `Number(req.params.id)`.', '`res.status(204).end()` sends an empty reply.', 'The error handler needs all four arguments and must come after the routes.'],
    takeaway: 'Passing `db` in, instead of importing it, is what let these tests use a fake one. Real teams do exactly this.',
  },
]

export const LEVELS = levels.map(l => ({ ...l, line: 'node', kind: 'node' }))
