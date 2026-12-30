// Module 8: settings, logs, limits, caching and closing nicely.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel, watch } from '../../film.js'
import { calls, check, file, refuses } from './parts.js'
import m7 from './m7.js'
import { expect, person } from './m6.js'

const PING = file('db.js', `// Only for this lesson: a database that can be fine, broken or stuck.
const db = {
  mode: 'fine',
  async ping() {
    if (db.mode === 'broken') throw new Error('connection refused')
    if (db.mode === 'stuck') await new Promise(() => {})
  },
}

module.exports = db
`)

/** The lines of the log that are JSON, as objects. */
const lines = t => t.logs.flatMap(({ text }) => { try { const line = JSON.parse(text); return line && typeof line === 'object' ? [line] : [] } catch { return [] } })
/** An app with nothing but this middleware in it. */
const behind = (t, middleware) => { const app = t.express(); app.use(middleware); app.get('/', (req, res) => res.json({ ok: true })); return app }

const lessons = {
  'node-config': {
    mode: 'write', file: 'config.js',
    story: 'The new server started without a problem. Three hours later, the first booking came in, and only then did it notice that nobody had told it where the database is.',
    learn: [
      'What differs between your computer and the real server belongs in **environment variables**: addresses, keys, the port. Your code reads them from `process.env`.',
      'They’re always text, or `undefined`. `PORT` is `\'3000\'`, so turn it into a number, and check it.',
      'Read and check them all in **one place**, when the server starts. If something’s wrong, stop right there, and say what.',
      'Name everything that’s wrong at once. Nobody likes to fix one thing, only to hear about the next. But never print a value, as it may be a secret.',
    ],
    example: `function readKitchen(env) {
  const problems = []

  const ovens = Number(env.OVENS ?? 2)
  if (!Number.isInteger(ovens) || ovens < 1) {
    problems.push('OVENS must be a whole number above 0')
  }
  if (!env.GAS_KEY) problems.push('GAS_KEY is missing')

  if (problems.length > 0) throw new Error(problems.join('. '))
  return { ovens, gasKey: env.GAS_KEY }
}

console.log(readKitchen({ GAS_KEY: 'k-1' }))
try {
  readKitchen({ OVENS: 'many' })
} catch (err) {
  console.log(err.message)
}`,
    visual: watch(
      [14, 'Only the key is given. The kitchen has to manage without `OVENS`.', { env: "{ GAS_KEY: 'k-1' }" }],
      [4, 'Nothing there, so it’s 2, and that’s fine.', { ovens: '2' }],
      [[8, 11], 'The key is there too. No problems, so you get tidy values.', { problems: '[]' }],
      [16, 'Next one: `OVENS` is a word, and there’s no key.', { env: "{ OVENS: 'many' }", ovens: '', problems: '' }],
      [[4, 6], '`Number(\'many\')` is `NaN`. That’s the first problem.', { ovens: 'NaN', problems: '1' }],
      [8, 'It doesn’t stop there, but looks for the key as well.', { problems: '2' }],
      [10, 'Now it stops, and names both at once.', { error: 'OVENS must be … GAS_KEY is missing' }],
    ),
    task: 'Write `readConfig(env)`. It returns `{ port, databaseUrl, production }`. `PORT` is 3000 if it isn’t set, and must be a whole number from 1 to 65535. `DATABASE_URL` must be there. `production` is `true` if `NODE_ENV` is `production`. If anything’s wrong, throw one error that names every variable to fix.',
    starter: `function readConfig(env) {

}

module.exports = { readConfig }
`,
    solution: `function readConfig(env) {
  const problems = []

  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push('PORT must be a whole number from 1 to 65535')
  }
  if (!env.DATABASE_URL) problems.push('DATABASE_URL is missing')

  if (problems.length > 0) throw new Error(\`Please check the settings. \${problems.join('. ')}.\`)
  return { port, databaseUrl: env.DATABASE_URL, production: env.NODE_ENV === 'production' }
}

module.exports = { readConfig }
`,
    tests: [
      calls('All set', 'readConfig', [[{ PORT: '8080', DATABASE_URL: 'postgres://db/railway', NODE_ENV: 'production' }], { port: 8080, databaseUrl: 'postgres://db/railway', production: true }]),
      calls('The port and the mode may be missing', 'readConfig', [[{ DATABASE_URL: 'postgres://db/railway' }], { port: 3000, databaseUrl: 'postgres://db/railway', production: false }]),
      refuses('A bad port stops it', 'readConfig', [[{ PORT: 'http', DATABASE_URL: 'postgres://db/railway' }], [{ PORT: '70000', DATABASE_URL: 'postgres://db/railway' }], [{ PORT: '80.5', DATABASE_URL: 'postgres://db/railway' }], [{ PORT: '0', DATABASE_URL: 'postgres://db/railway' }]], /PORT/),
      refuses('A missing database stops it', 'readConfig', [[{}], [{ DATABASE_URL: '' }]], /DATABASE_URL/),
      refuses('It names everything at once', 'readConfig', [[{ PORT: 'http' }]], /PORT[\s\S]*DATABASE_URL|DATABASE_URL[\s\S]*PORT/),
    ],
    hints: ['Start with `const problems = []`, and push a sentence for each thing that’s wrong.', '`const port = Number(env.PORT ?? 3000)`, then `Number.isInteger(port)` and the two borders.', 'At the end: `if (problems.length > 0) throw new Error(problems.join(\'. \'))`. After that, return the object with `production: env.NODE_ENV === \'production\'`.'],
    takeaway: 'A server that refuses to start is a small problem, right away, with somebody watching. The other kind comes at 3 am.',
  },

  'node-logs': {
    mode: 'write', file: 'log.js', open: t => t.load('app.js'),
    story: '“It didn’t work last night.” Which request? When? What did they get? The log says “here”, “here 2” and “aaaa”.',
    learn: [
      'Write one line for each request, when it’s done: what was asked, what came back, how long it took.',
      '`res.on(\'finish\', () => { … })` runs after the answer has gone out. Only then do you know the status.',
      'Print it as JSON. A program can then find all lines with status 500, or everything slower than a second.',
      'Use `req.originalUrl`, as `req.path` gets shorter inside a router. And cut off everything from the `?`. Emails and keys end up there, and they don’t belong in a log.',
    ],
    example: `const express = require('express')
const app = express()

app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    console.log(JSON.stringify({ took: Date.now() - start < 1000 ? 'ok' : 'slow' }))
  })
  next()
})

app.get('/tea', (req, res) => {
  console.log('The kettle is on')
  res.json({ tea: 'mint' })
})

module.exports = app`,
    visual: travel(['browser', 'your log', 'the route'],
      [[4, 5], 1, 'GET /tea', 'The request comes in, and the middleware remembers when.', { notes: { 1: 'start 12:00:00.000' } }],
      [[6, 9], 2, "on('finish', …)", 'It leaves a function for later, and lets the request through.'],
      [[12, 14], 0, '{ tea: "mint" }', 'The route answers.', { tone: 'good' }],
      [6, 1, 'finish', 'The answer is out, so your function runs.'],
      [7, 1, '{"took":"ok"}', 'One line, after everything’s done. The route knows nothing about it.', { tone: 'good' }],
    ),
    task: 'Write the middleware `logRequests`. When a request is done, it prints one line of JSON with `method`, `path`, `status` and `ms`. The path is the whole one, but without the `?` and what follows. `ms` is a whole number.',
    starter: `function logRequests(req, res, next) {
  console.log('here')
  next()
}

module.exports = { logRequests }
`,
    solution: `function logRequests(req, res, next) {
  const start = Date.now()
  res.on('finish', () => {
    console.log(JSON.stringify({
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: Date.now() - start,
    }))
  })
  next()
}

module.exports = { logRequests }
`,
    given: [file('app.js', `const express = require('express')
const { logRequests } = require('./log')

const app = express()
app.use(logRequests)

const trips = express.Router()
trips.get('/slow', (req, res) => setTimeout(() => res.json([]), 60))
trips.get('/:id', (req, res) => res.json({ id: Number(req.params.id) }))
app.use('/trips', trips)

module.exports = app
`)],
    tests: [
      check('One line for each request', async t => { await t.http('GET', '/trips/1'); await t.http('GET', '/trips/2'); await t.wait(30); const seen = lines(t); t.assert.equal(t.logs.length, 2, 'the number of lines after two requests'); t.assert.equal(seen.map(l => [l.method, l.status]), [['GET', 200], ['GET', 200]], 'method and status of the lines') }),
      check('The path is complete', async t => { await t.http('GET', '/trips/1'); await t.wait(30); t.assert.equal(lines(t)[0]?.path, '/trips/1', 'the path') }),
      check('The status is the one that was sent', async t => { await t.http('GET', '/nowhere'); await t.wait(30); const [line] = lines(t); t.assert.equal([line?.path, line?.status], ['/nowhere', 404], 'path and status of the line') }),
      check('Nothing after the ? gets into the log', async t => { await t.http('GET', '/trips/1?email=ada@example.com'); await t.wait(30); t.assert.equal(lines(t)[0]?.path, '/trips/1', 'the path'); t.assert.ok(!t.logs.some(l => l.text.includes('ada@')), 'The email is in the log') }),
      check('It says how long it took', async t => { await t.http('GET', '/trips/slow'); await t.wait(30); const ms = lines(t)[0]?.ms; t.assert.ok(Number.isInteger(ms) && ms >= 50 && ms < 1500, `This request takes about 60 ms, but the line says ${ms}`) }),
    ],
    hints: ['First remember the time with `const start = Date.now()`, then `res.on(\'finish\', () => { … })`, then `next()`.', 'Inside: `console.log(JSON.stringify({ method: req.method, path: …, status: res.statusCode, ms: Date.now() - start }))`.', 'The path is `req.originalUrl.split(\'?\')[0]`.'],
    takeaway: 'Write logs for a tired person at 3 am who has never seen your code. It may well be you.',
  },

  'node-limit': {
    mode: 'write', file: 'limit.js', open: t => t.load('app.js'),
    story: 'Someone is trying passwords for Ada’s account. They’re at number 14,000, and your server politely answers each one.',
    learn: [
      'A **rate limit** counts how often someone asks, and says stop when it’s too much. The status is 429.',
      '`req.ip` is the visitor’s address. A `Map` keeps a count and an end time for each one.',
      'When the time is over, the count starts again from the beginning.',
      '`Retry-After` tells the client how many seconds to wait. And take the clock from outside, as in the last module, so that tests don’t have to wait.',
    ],
    example: `function createBell({ most, seconds, now = Date.now }) {
  let rings = 0
  let until = 0
  return () => {
    if (now() >= until) {
      rings = 0
      until = now() + seconds * 1000
    }
    rings++
    return rings <= most ? 'ding' : 'enough!'
  }
}

let clock = 0
const ring = createBell({ most: 2, seconds: 10, now: () => clock })
console.log(ring(), ring(), ring())
clock = 10_000
console.log(ring())`,
    visual: watch(
      [15, 'Two rings are allowed in ten seconds. The clock is a pretend one.', { clock: '0', rings: '0', until: '0' }],
      [[5, 8], 'First ring. The time is over, or rather never began, so a new one starts.', { until: '10000' }],
      [[9, 10], 'One ring, and that’s allowed.', { rings: '1', back: 'ding' }],
      [[9, 10], 'The second one too.', { rings: '2', back: 'ding' }],
      [[9, 10], 'The third is too much.', { rings: '3', back: 'enough!' }],
      [17, 'Ten seconds go by, without anyone waiting.', { clock: '10000' }],
      [[5, 10], 'The time is over, so the count starts again.', { rings: '1', until: '20000', back: 'ding' }],
    ),
    task: 'Write `limit({ most, seconds, now })`, which makes a middleware. Each `req.ip` may ask `most` times within `seconds`. After that, answer 429 with an `error`, and with `Retry-After` in whole seconds, rounded up. When the time is over, they may ask again.',
    starter: `function limit({ most, seconds, now = Date.now }) {
  return (req, res, next) => {
    next()
  }
}

module.exports = { limit }
`,
    solution: `function limit({ most, seconds, now = Date.now }) {
  const visitors = new Map()

  return (req, res, next) => {
    let visitor = visitors.get(req.ip)
    if (!visitor || now() >= visitor.until) {
      visitor = { count: 0, until: now() + seconds * 1000 }
      visitors.set(req.ip, visitor)
    }
    visitor.count++
    if (visitor.count > most) {
      res.set('Retry-After', String(Math.ceil((visitor.until - now()) / 1000)))
      return res.status(429).json({ error: 'Too many tries. Please wait a moment.' })
    }
    next()
  }
}

module.exports = { limit }
`,
    given: [file('app.js', `const express = require('express')
const { limit } = require('./limit')

const app = express()
app.post('/login', limit({ most: 3, seconds: 60 }), (req, res) => {
  res.status(401).json({ error: 'Wrong password' })
})
app.get('/trips', (req, res) => res.json([]))

module.exports = app
`)],
    tests: [
      asks('Three tries, then it’s enough', ...[401, 401, 401, 429, 429].map(want => ['POST /login', { status: want }])),
      check('It says how long to wait', async t => { let time = 5000; const app = behind(t, t.exports.limit({ most: 1, seconds: 30, now: () => time })); await t.request(app, 'GET', '/'); time += 9500; const r = await t.request(app, 'GET', '/'); t.assert.equal([r.status, r.headers['retry-after']], [429, '21'], 'the status and Retry-After, 9.5 of 30 seconds later,') }, { given: 'One request in 30 seconds is allowed. The second one comes after 9.5 seconds.' }),
      check('Afterwards, you may try again', async t => { let time = 5000; const app = behind(t, t.exports.limit({ most: 2, seconds: 30, now: () => time })); const go = async () => (await t.request(app, 'GET', '/')).status; t.assert.equal([await go(), await go(), await go()], [200, 200, 429], 'the first three answers'); time += 30_000; t.assert.equal([await go(), await go(), await go()], [200, 200, 429], 'the three answers after 30 seconds') }, { given: 'Two requests in 30 seconds are allowed. The last three come when those 30 seconds are over.' }),
      check('Everyone has their own count', async t => { const app = behind(t, t.exports.limit({ most: 1, seconds: 30 })); const go = async ip => (await t.request(app, 'GET', '/', { ip })).status; t.assert.equal([await go('127.0.0.2'), await go('127.0.0.3'), await go('127.0.0.2'), await go('127.0.0.3')], [200, 200, 429, 429], 'the answers for two visitors in turn') }, { given: 'One request in 30 seconds is allowed. Two visitors take turns.' }),
      check('Each limit counts for itself', async t => { const [a, b] = [1, 1].map(most => behind(t, t.exports.limit({ most, seconds: 30 }))); const go = async app => (await t.request(app, 'GET', '/')).status; t.assert.equal([await go(a), await go(b)], [200, 200], 'the first answers of two separate limits') }, { given: 'Two apps, each with a limit of one request in 30 seconds.' }),
    ],
    hints: ['Put `const visitors = new Map()` in `limit`, but outside of the middleware. Then each limit has its own.', 'Look up `visitors.get(req.ip)`. If there’s nobody, or `now() >= visitor.until`, put in a new `{ count: 0, until: now() + seconds * 1000 }`. Then add 1.', 'Too many? `res.set(\'Retry-After\', String(Math.ceil((visitor.until - now()) / 1000)))`, then the 429. Otherwise `next()`.'],
    takeaway: 'This counts within one server. If you run several, let them count together, in Redis for example.',
  },

  'node-cache': {
    mode: 'write', file: 'cache.js',
    story: 'Ten thousand people look at the departures board each minute. Each time, the database works it out from scratch, and each time the answer is the same.',
    learn: [
      'A **cache** keeps an answer for a while, so the next one who asks gets it at once.',
      'Decide how old it may be. Ten seconds are fine for a board. For the seats left while someone pays, even one is too many.',
      'Keep the **promise**, not only the result. Then a hundred people who ask at the same moment share one query, and wait for it together.',
      'Don’t keep failures. If the promise is rejected, forget it, so that the next one tries again.',
    ],
    example: `let asked = 0
async function weather() {
  asked++
  return 'sunny'
}

let kept = null
function board() {
  kept ??= weather()
  return kept
}

async function demo() {
  const all = await Promise.all([board(), board(), board()])
  console.log(all, asked)
  console.log(await board(), asked)
}

demo()`,
    visual: travel(['three visitors', 'board()', 'weather()'],
      [14, 1, 'board() × 3', 'Three people ask at the same moment.'],
      [9, 2, 'weather()', 'For the first one, nothing’s kept, so the board asks.', { notes: { 2: 'asked 1' } }],
      [9, 1, 'a promise', 'The promise itself is kept, before there’s an answer.', { notes: { 1: 'kept' } }],
      [10, 0, 'the same promise', 'The other two get the same promise, and wait for the same answer.'],
      [15, 0, "'sunny' × 3", 'Three answers, one question.', { tone: 'good' }],
      [16, 1, "'sunny'", 'Whoever comes later gets it at once.', { tone: 'good' }],
    ),
    task: 'Write `remember(work, { seconds, now })`. It returns a function that takes a `key`, calls `work(key)` and keeps the promise for `seconds`. Each key has its own answer. Afterwards, it asks again. A failure isn’t kept.',
    starter: `function remember(work, { seconds, now = Date.now }) {
  return key => work(key)
}

module.exports = { remember }
`,
    solution: `function remember(work, { seconds, now = Date.now }) {
  const kept = new Map()

  return key => {
    const known = kept.get(key)
    if (known && now() < known.until) return known.answer

    const answer = work(key)
    kept.set(key, { answer, until: now() + seconds * 1000 })
    answer.catch(() => kept.delete(key))
    return answer
  }
}

module.exports = { remember }
`,
    tests: [
      check('The second time, it doesn’t ask', async ({ exports, assert }) => { let asked = 0; const f = exports.remember(async key => { asked++; return `${key}!` }, { seconds: 10 }); assert.equal([await f('Calder'), await f('Calder')], ['Calder!', 'Calder!'], 'the two answers'); assert.equal(asked, 1, 'the number of calls to work') }),
      check('Each key has its own answer', async ({ exports, assert }) => { const f = exports.remember(async key => `${key}!`, { seconds: 10 }); assert.equal([await f('Calder'), await f('Westry'), await f('Calder')], ['Calder!', 'Westry!', 'Calder!'], 'the answers') }),
      check('When the time is over, it asks again', async ({ exports, assert }) => { let asked = 0, time = 1000; const f = exports.remember(async () => ++asked, { seconds: 10, now: () => time }); const seen = [await f('a')]; time += 9999; seen.push(await f('a')); time += 1; seen.push(await f('a')); assert.equal(seen, [1, 1, 2], 'the answers at the start, after 9.999 seconds and after 10') }, { given: 'The second call comes after 9.999 seconds, and the third after 10.' }),
      check('A hundred at once share one call', async ({ exports, assert, wait }) => { let asked = 0; const f = exports.remember(async () => { asked++; await wait(20); return 'ok' }, { seconds: 10 }); await Promise.all(Array.from({ length: 100 }, () => f('a'))); assert.equal(asked, 1, 'the number of calls to work') }, { given: 'All hundred calls start at the same moment.' }),
      check('Failures aren’t kept', async ({ exports, assert }) => { let asked = 0; const f = exports.remember(async () => { if (++asked === 1) throw new Error('no connection'); return 'ok' }, { seconds: 10 }); let error; try { await f('a') } catch (e) { error = e } assert.equal(error?.message, 'no connection', 'the first error'); assert.equal(await f('a'), 'ok', 'the second answer') }),
    ],
    hints: ['Keep a `Map` in `remember`, outside of the function you return. For each key, it holds `{ answer, until }`.', 'Don’t `await` in there. `const answer = work(key)` is a promise. Put that in the map, and return it.', 'For the failures: `answer.catch(() => kept.delete(key))`. The caller still gets the error, as you return `answer` itself.'],
    takeaway: 'The hard part isn’t keeping an answer, it’s knowing when it’s too old. When in doubt, keep it for less time.',
  },

  'node-health': {
    mode: 'write',
    story: 'The server is running, says the control room. It is. It’s been answering every request with an error since yesterday, but it’s definitely running.',
    learn: [
      'Hosting services ask your server every few seconds whether it’s well, usually at `/health`. 200 means yes. After a few times 503, they send visitors elsewhere, or start it again.',
      'So check what it can’t work without: the database. A tiny question will do.',
      'It may also not answer at all. Give it a limit, with `Promise.race([ask(), tooLate(300)])`.',
      'Before a new version starts, the old one gets a `SIGTERM`: “please finish”. Then `server.close()` lets nobody new in, and waits for everyone who’s still being served.',
    ],
    example: `const express = require('express')
const app = express()
app.get('/', (req, res) => res.json({ open: true }))

const server = app.listen(3000, () => console.log('Open'))

process.on('SIGTERM', () => {
  console.log('Closing. Nobody new, please.')
  server.close(() => console.log('Everyone has left.'))
})

// The host does this in real life.
setTimeout(() => process.emit('SIGTERM'), 50)`,
    visual: travel(['the host', 'your server', 'a visitor'],
      [5, 1, 'listen(3000)', 'The server opens.', { tone: 'good' }],
      [7, 0, 'a new version', 'You publish a new version. The host starts it next to the old one.'],
      [7, 1, 'SIGTERM', 'Then it tells the old one to finish.'],
      [9, 2, 'server.close()', 'Nobody new gets in, but whoever’s still waiting gets their answer.', { tone: 'good' }],
      [9, 1, 'Everyone has left.', 'When the last one is done, your function runs. Close the database there.'],
      [13, 0, 'the end', 'Nothing’s left to do, so Node ends by itself. No visitor noticed a thing.', { tone: 'good' }],
    ),
    task: 'Write `GET /health`. It asks `db.ping()`. If that works, answer 200 with `{ ok: true }`. If it fails, or takes longer than 300 ms, answer 503 with `{ ok: false }`. Print the reason in the log, but don’t send it.',
    starter: `const express = require('express')
const db = require('./db')

const app = express()

app.get('/health', (req, res) => {
  res.json({ ok: true })
})

module.exports = app
`,
    solution: `const express = require('express')
const db = require('./db')

const app = express()

const tooLate = ms => new Promise((resolve, reject) => {
  setTimeout(() => reject(new Error(\`no answer within \${ms} ms\`)), ms)
})

app.get('/health', async (req, res) => {
  try {
    await Promise.race([db.ping(), tooLate(300)])
    res.json({ ok: true })
  } catch (err) {
    console.error('The database is not well:', err.message)
    res.status(503).json({ ok: false })
  }
})

module.exports = app
`,
    given: [PING],
    tests: [
      gives('All is well', 'GET /health', { ok: true }),
      check('A broken database is a 503', async t => { t.load('db.js').mode = 'broken'; const r = await t.http('GET', '/health'); t.assert.equal([r.status, r.body], [503, { ok: false }], 'the answer') }, { given: 'The database throws an error at once.' }),
      check('A database that’s stuck is a 503 too', async t => { t.load('db.js').mode = 'stuck'; const r = await t.http('GET', '/health'); t.assert.equal([r.status, r.body], [503, { ok: false }], 'the answer') }, { given: 'The database never answers.' }),
      check('The reason is in the log', async t => { t.load('db.js').mode = 'broken'; await t.http('GET', '/health'); t.assert.ok(t.logs.some(l => l.text.includes('connection refused')), 'Print the reason with console.error, so that you can find out what’s wrong') }),
      check('It recovers', async t => { const db = t.load('db.js'); db.mode = 'broken'; await t.http('GET', '/health'); db.mode = 'fine'; const r = await t.http('GET', '/health'); t.assert.equal([r.status, r.body], [200, { ok: true }], 'the answer after the database came back') }, { given: 'The database is broken at first, and works again for the second request.' }),
    ],
    hints: ['Make the route `async`, and put `await db.ping()` in a `try`. In `catch`, print `err.message` and answer 503.', 'The limit: `const tooLate = ms => new Promise((resolve, reject) => { setTimeout(() => reject(new Error(\'no answer\')), ms) })`.', 'Then `await Promise.race([db.ping(), tooLate(300)])`. Whichever is first, wins.'],
    takeaway: 'Two small things, a health check and a polite end, are why you can publish on a Tuesday at noon and nobody notices.',
  },
}

// ---- The build ----
const before = m7.build.solution
const swap = (name, ...changes) => changes.reduce((text, [from, to]) => { if (!text.includes(from)) throw new Error(`${name} has no ${from}`); return text.replace(from, to) }, before[name])

const solution = {
  ...before,
  'config.js': `/** Reads and checks all settings. This is the only file that looks at process.env. */
function readConfig(env) {
  const problems = []

  const whole = (name, otherwise, min, max) => {
    const value = Number(env[name] ?? otherwise)
    if (!Number.isInteger(value) || value < min || value > max) {
      problems.push(\`\${name} must be a whole number from \${min} to \${max}\`)
    }
    return value
  }

  const port = whole('PORT', 3000, 1, 65535)
  const proxies = whole('PROXIES', 0, 0, 10)
  if (!env.DATABASE_URL) problems.push('DATABASE_URL is missing')

  if (problems.length > 0) throw new Error(\`Please check the settings. \${problems.join('. ')}.\`)
  return { port, proxies, databaseUrl: env.DATABASE_URL, timetableUrl: env.TIMETABLE_URL || null }
}

module.exports = { readConfig }
`,
  'log.js': `const { randomUUID } = require('node:crypto')

const write = (level, message, more) => {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, message, ...more }))
}
const log = {
  info: (message, more) => write('info', message, more),
  error: (message, err, more) => write('error', message, { ...more, reason: err.message, stack: err.stack }),
}

/** One line for each request. Its id is also sent along, so that a customer can tell us which one. */
function logRequests(req, res, next) {
  const start = Date.now()
  req.id = randomUUID()
  res.set('X-Request-Id', req.id)
  res.on('finish', () => {
    log.info('request', {
      id: req.id,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: Date.now() - start,
      account: req.account?.id,
    })
  })
  next()
}

module.exports = { log, logRequests }
`,
  'limit.js': `/** Everyone may ask \`most\` times within \`seconds\`. This counts within one server. */
function limit({ most, seconds, now = Date.now }) {
  const visitors = new Map()

  const forgetOld = () => {
    for (const [ip, visitor] of visitors) if (now() >= visitor.until) visitors.delete(ip)
  }

  return (req, res, next) => {
    if (visitors.size > 1000) forgetOld()
    let visitor = visitors.get(req.ip)
    if (!visitor || now() >= visitor.until) {
      visitor = { count: 0, until: now() + seconds * 1000 }
      visitors.set(req.ip, visitor)
    }
    visitor.count++
    if (visitor.count > most) {
      res.set('Retry-After', String(Math.ceil((visitor.until - now()) / 1000)))
      return res.status(429).json({ error: 'Too many tries. Please wait a moment.', fields: {} })
    }
    next()
  }
}

module.exports = { limit }
`,
  'cache.js': lessons['node-cache'].solution,
  'db.js': swap('db.js',
    ["const { Pool } = require('pg')\n\nconst pool = new Pool({ connectionString: process.env.DATABASE_URL })", "const { Pool } = require('pg')\nconst { readConfig } = require('./config')\n\nconst pool = new Pool({ connectionString: readConfig(process.env).databaseUrl })"]),
  'errors.js': swap('errors.js',
    ['/** An error that knows', "const { log } = require('./log')\n\n/** An error that knows"],
    ['/** The only place', 'class Unavailable extends AppError {\n  constructor(message) {\n    super(503, message)\n  }\n}\n\n/** The only place'],
    ['console.error(err)', "log.error('request failed', err, { id: req.id })"],
    ['Forbidden, handleErrors }', 'Forbidden, Unavailable, handleErrors }']),
  'store.js': swap('store.js',
    ['async function change(', `/** Adds all of these trips, or none. */
async function addAll(trips) {
  await db.transaction(async client => {
    for (const { from, to, zones, seats } of trips) {
      await client.query(
        'INSERT INTO trips (from_city, to_city, zones, seats) VALUES ($1, $2, $3, $4)',
        [from, to, zones, seats],
      )
    }
  })
  return trips.length
}

/** The five trips that most people booked. */
async function popular() {
  const { rows } = await db.query(
    \`SELECT t.id, t.from_city AS "from", t.to_city AS "to", sum(b.people)::int AS people
     FROM trips t JOIN bookings b ON b.trip_id = t.id
     GROUP BY t.id
     ORDER BY people DESC, t.id
     LIMIT 5\`,
  )
  return rows
}

async function change(`],
    ['{ list, find, add, change, cancel }', '{ list, find, add, addAll, popular, change, cancel }']),
  'routes/home.js': `const express = require('express')
const { remember } = require('../cache')
const db = require('../db')
const { log } = require('../log')
const store = require('../store')

const router = express.Router()
const popular = remember(() => store.popular(), { seconds: 10 })

const tooLate = ms => new Promise((resolve, reject) => {
  setTimeout(() => reject(new Error(\`no answer within \${ms} ms\`)), ms).unref()
})

router.get('/popular', async (req, res) => {
  res.json(await popular())
})

router.get('/health', async (req, res) => {
  try {
    await Promise.race([db.query('SELECT 1'), tooLate(1000)])
    res.json({ ok: true })
  } catch (err) {
    log.error('the database is not well', err, { id: req.id })
    res.status(503).json({ ok: false })
  }
})

module.exports = router
`,
  'routes/accounts.js': swap('routes/accounts.js',
    ["const { Unauthorized } = require('../errors')\n", "const { Unauthorized } = require('../errors')\nconst { limit } = require('../limit')\n"],
    ["router.post('/sessions', async", "router.post('/sessions', limit({ most: 10, seconds: 60 }), async"]),
  'routes/trips.js': swap('routes/trips.js',
    ["const bookings = require('../bookings')\n", "const bookings = require('../bookings')\nconst { readConfig } = require('../config')\nconst { Unavailable } = require('../errors')\n"],
    ["const store = require('../store')\n", "const store = require('../store')\nconst { Timetable } = require('../timetable')\n"],
    ["router.patch('/:id'", `router.post('/import', only('staff'), async (req, res) => {
  const url = readConfig(process.env).timetableUrl
  if (!url) throw new Unavailable('No timetable is set up.')
  const trips = await new Timetable({ url }).load().catch(err => { throw new Unavailable(err.message) })
  res.status(201).json({ added: await store.addAll(trips) })
})

router.patch('/:id'`]),
  'app.js': swap('app.js',
    ["const { identify } = require('./auth')\n", "const { identify } = require('./auth')\nconst { readConfig } = require('./config')\n"],
    ["const accounts = require('./routes/accounts')\nconst bookings = require('./routes/bookings')\n", "const { logRequests } = require('./log')\nconst accounts = require('./routes/accounts')\nconst bookings = require('./routes/bookings')\nconst home = require('./routes/home')\n"],
    ['const app = express()\napp.use(express.json())\n\n', "const app = express()\napp.set('trust proxy', readConfig(process.env).proxies)\napp.use(logRequests)\napp.use(express.json())\n\napp.use(home)\n"]),
  'server.js': `const { readConfig } = require('./config')

let config
try {
  config = readConfig(process.env)
} catch (err) {
  console.error(err.message)
  process.exit(1)
}

const app = require('./app')
const db = require('./db')
const { log } = require('./log')

const server = app.listen(config.port, err => {
  if (err) throw err
  log.info('open', { port: config.port })
})

function close(signal) {
  log.info('closing', { signal })
  server.close(async () => {
    await db.close()
    log.info('closed')
  })
  // Whoever takes longer than ten seconds has to be cut off.
  setTimeout(() => process.exit(1), 10_000).unref()
}
process.once('SIGTERM', close)
process.once('SIGINT', close)
`,
}

const PASSWORD = 'mango-42-lamp'
const login = (t, email, password, more) => t.http('POST', '/sessions', { body: { email, password }, ...more })
/** The timetable of the railway, for our own checks. */
async function railway(t, answer) {
  const app = t.express()
  app.get('/', answer)
  t.env.TIMETABLE_URL = await t.serve(app)
}
const ROWS = [{ dep_city: 'Calder', arr_city: 'Lakeside', zones: 1, seats_total: 60, running: true }, { dep_city: 'Westry', arr_city: 'Quarry', zones: 2, seats_total: 40, running: false }, { dep_city: 'Lakeside', arr_city: 'Westry', zones: 4, seats_total: 90, running: true }]

const build = {
  intro: 'This is the last module. After it, the ticket office can open to strangers. It gets settings, logs, limits and a polite way to close, and then it goes to GitHub.',
  steps: [
    'In `config.js`, `readConfig(env)` returns the settings, or throws an error that names everything to fix: `PORT` (3000 if not set), `DATABASE_URL` (needed) and `TIMETABLE_URL` (may be missing). `PROXIES` is how many machines sit in front of yours, 0 if not set. Use it for `app.set(\'trust proxy\', …)`, or `req.ip` is always the host’s own machine. No other file reads names from `process.env`.',
    'In `log.js`, write a middleware that prints one line of JSON for each request, with `id`, `method`, `path`, `status` and `ms`. The `id` is new each time, and also goes out as `X-Request-Id`. When something breaks, `handleErrors` logs one line with that `id`, and with the error’s message as `reason`.',
    'Use your `limit` for `POST /sessions`: 10 tries per address in 60 seconds, then a 429 with `Retry-After`.',
    '`GET /popular` lists the five trips that most people booked, as `[{ id, from, to, people }]`, with the most people first. Every home page asks for it, so keep the answer for 10 seconds with `remember`.',
    '`POST /trips/import`, for staff only, loads the trips from `TIMETABLE_URL` with your `Timetable` from module 2, adds them all and answers 201 with `{ added: 2 }`. If there’s no such setting, or the timetable doesn’t answer, that’s a 503.',
    '`GET /health` answers `{ ok: true }`, or 503 with `{ ok: false }` when the database is gone. `server.js` checks the settings, and then opens the app on the port. On `SIGTERM`, it stops listening and closes the database.',
  ],
  adds: {
    'config.js': 'function readConfig(env) {\n\n}\n\nmodule.exports = { readConfig }\n',
    'log.js': 'const { randomUUID } = require(\'node:crypto\')\n\nfunction logRequests(req, res, next) {\n  next()\n}\n\nmodule.exports = { logRequests }\n',
    'limit.js': 'function limit({ most, seconds, now = Date.now }) {\n  return (req, res, next) => {\n    next()\n  }\n}\n\nmodule.exports = { limit }\n',
    'cache.js': 'function remember(work, { seconds, now = Date.now }) {\n  return key => work(key)\n}\n\nmodule.exports = { remember }\n',
    'routes/home.js': 'const express = require(\'express\')\n\nconst router = express.Router()\n\n// GET /popular and GET /health\n\nmodule.exports = router\n',
    'server.js': 'const app = require(\'./app\')\n\napp.listen(3000)\n',
  },
  open: t => t.load('app.js'),
  database: files => files['schema.sql'] ?? '',
  solution,
  checks: [
    ...works(
      check('server.js opens the office on its port', async t => { t.env.PORT = '43101'; t.load('server.js'); await t.wait(150); let r; try { r = await t.fetch('http://localhost:43101/trips/1') } catch { throw new Error('Nobody answers on the port from PORT') } t.assert.equal([r.status, (await r.json()).id], [200, 1], 'the answer to GET /trips/1'); t.signal('SIGTERM'); await t.wait(100) }),
      check('Each request is one line in the log', async t => { const r = await t.http('GET', '/trips/1?ref=mail'); await t.wait(30); const line = lines(t).find(l => l.path); t.assert.equal([line?.method, line?.path, line?.status], ['GET', '/trips/1', 200], 'method, path and status in the log'); t.assert.ok(Number.isInteger(line.ms) && line.ms >= 0, `ms should be a whole number, but it is ${line.ms}`); t.assert.ok(line.id && line.id === r.headers['x-request-id'], `The id in the log is ${line.id}, but X-Request-Id is ${r.headers['x-request-id']}`) }),
      asks('Too many logins are stopped', ...Array.from({ length: 10 }, () => ['POST /sessions', { send: { email: 'eve@example.com', password: 'guess-guess' }, status: 401 }]), ['POST /sessions', { send: { email: 'eve@example.com', password: 'guess-guess' }, status: 429 }]),
      check('The popular trips come first', async t => { const ada = await person(t); for (const [trip, n] of [[1, 1], [3, 4], [2, 2], [1, 2]]) expect(t, await ada(`POST /trips/${trip}/bookings`, { travellers: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, age: 30 })) }), 201, 'a booking'); const r = await t.http('GET', '/popular'); expect(t, r, 200, 'GET /popular'); t.assert.equal(r.body.map(p => [p.id, p.people]), [[3, 4], [1, 3], [2, 2]], 'id and people of the popular trips'); t.assert.ok(r.body[0].from && r.body[0].to, 'Each trip needs `from` and `to` as well') }),
      check('Staff can import the timetable', async t => { await railway(t, (req, res) => res.json(ROWS)); const bo = await person(t, 'bo@example.com', 'staff'); const r = await bo('POST /trips/import'); t.assert.equal([r.status, r.body], [201, { added: 2 }], 'the answer'); const list = (await t.http('GET', '/trips')).body; t.assert.equal(list.slice(-2).map(x => [x.from, x.to, x.zones, x.seats]), [['Calder', 'Lakeside', 1, 60], ['Lakeside', 'Westry', 4, 90]], 'the new trips') }),
      asks('The office is well', ['GET /health', { body: { ok: true } }]),
    ),
    ...careful(
      check('Without a database, it doesn’t even start', async t => { t.env.DATABASE_URL = ''; t.env.PORT = 'http'; let error; try { t.load('server.js') } catch (e) { error = e } await t.wait(50); const said = `${error?.message ?? ''} ${t.logs.map(l => l.text).join(' ')}`; t.assert.ok(error || t.exits.some(code => code !== 0), 'server.js should stop when a setting is missing'); t.assert.ok(/DATABASE_URL/.test(said) && /PORT/.test(said), `Name both settings that are wrong. It said: ${said.trim().slice(0, 200)}`) }),
      check('It closes when it’s asked to', async t => { t.env.PORT = '43102'; t.load('server.js'); await t.wait(150); await t.fetch('http://localhost:43102/health'); t.signal('SIGTERM'); await t.wait(300); let open = true; try { await t.fetch('http://localhost:43102/health') } catch { open = false } t.assert.ok(!open, 'After SIGTERM, the server still lets new requests in. Call server.close().'); let ended = false; try { await t.load('db.js').query('SELECT 1') } catch { ended = true } t.assert.ok(ended, 'After SIGTERM, the database is still connected. Close it when the server has closed.') }),
      check('No secrets in the log', async t => { const ada = await person(t); await ada('GET /me'); await t.http('GET', '/trips?token=secret-in-the-address'); await t.wait(30); const all = t.logs.map(l => l.text).join('\n'); for (const [what, secret] of [['A password', PASSWORD], ['A token', ada.token], ['The part after the ?', 'secret-in-the-address']]) t.assert.ok(!all.includes(secret), `${what} is in the log`) }),
      check('What breaks is logged, but not sent', async t => { await t.http('GET', '/trips'); await t.sql('DROP TABLE trips CASCADE'); const r = await t.http('GET', '/trips'); await t.wait(30); expect(t, r, 500, 'GET /trips without a table'); t.assert.ok(!/relation|trips.*exist/.test(JSON.stringify(r.body)), 'The customer sees what’s wrong inside'); const line = lines(t).find(l => /relation|exist/.test(l.reason ?? '')); t.assert.ok(line, 'There’s no line in the log with the error’s message as `reason`'); t.assert.equal(line.id, r.headers['x-request-id'], 'the id in the line of the error') }),
      check('The limit is per address, and only for logins', async t => { for (let i = 0; i < 10; i++) await login(t, 'eve@example.com', 'guess-guess'); const stopped = await login(t, 'eve@example.com', 'guess-guess'); expect(t, stopped, 429, 'the 11th login'); const rest = Number(stopped.headers['retry-after']); t.assert.ok(rest > 0 && rest <= 60, `Retry-After should be from 1 to 60, but it is ${stopped.headers['retry-after']}`); expect(t, await login(t, 'ada@example.com', 'guess-guess', { ip: '127.0.0.7' }), 401, 'a login from another address'); expect(t, await t.http('GET', '/trips'), 200, 'GET /trips from the same address') }),
      check('Behind a proxy, it still knows who’s who', async t => { t.env.PROXIES = '1'; const from = ip => login(t, 'eve@example.com', 'guess-guess', { headers: { 'X-Forwarded-For': ip } }); for (let i = 0; i < 10; i++) await from('20.0.0.1'); expect(t, await from('20.0.0.1'), 429, 'the 11th login of one visitor'); expect(t, await from('20.0.0.2'), 401, 'the first login of another one, through the same proxy') }),
      check('Nobody can dodge the limit by lying about their address', async t => { const from = ip => login(t, 'eve@example.com', 'guess-guess', { headers: { 'X-Forwarded-For': ip } }); for (let i = 0; i < 10; i++) await from(`20.0.0.${i}`); expect(t, await from('20.0.0.99'), 429, 'the 11th login, each with another X-Forwarded-For and PROXIES not set,') }),
      check('The popular trips are remembered', async t => { const ada = await person(t); const go = () => ada('POST /trips/1/bookings', { travellers: [{ name: 'Ada', age: 40 }] }); await go(); const first = (await t.http('GET', '/popular')).body; await go(); t.assert.equal((await t.http('GET', '/popular')).body, first, 'the answer a moment later') }),
      check('Only staff can import, and only if there’s a timetable', async t => { const ada = await person(t); expect(t, await ada('POST /trips/import'), 403, 'an import by a customer'); expect(t, await t.http('POST', '/trips/import'), 401, 'an import by a stranger'); const bo = await person(t, 'bo@example.com', 'staff'); expect(t, await bo('POST /trips/import'), 503, 'an import without TIMETABLE_URL') }),
      check('A timetable that’s down is a 503', async t => { await railway(t, (req, res) => res.status(500).end()); const bo = await person(t, 'bo@example.com', 'staff'); expect(t, await bo('POST /trips/import'), 503, 'an import while the timetable is down'); t.assert.equal((await t.http('GET', '/trips')).body.length, 3, 'the number of trips afterwards') }),
      check('Without its database, it says it isn’t well', async t => { await t.http('GET', '/health'); await t.load('db.js').close(); const r = await t.http('GET', '/health'); t.assert.equal([r.status, r.body], [503, { ok: false }], 'the answer to GET /health') }),
    ),
    ...tidy(
      ['Settings are read in one place', (code, files) => /env/.test(files['config.js'] ?? '') && Object.entries(files).every(([name, text]) => name === 'config.js' || /\.test\.js$/.test(name) || !/process\.env\s*[.[]/.test(text)), 'Only `config.js` should know the names of your settings. Everywhere else, call `readConfig(process.env)`.'],
      ['server.js only starts and stops', (code, files) => files['server.js'] && !/\.(get|post|patch|delete)\(\s*['"`]\//.test(files['server.js']), 'Keep routes out of `server.js`. It reads the settings, listens and closes.'],
      ['Your own tools do the work', (code, files) => /limit\(\{/.test(files['routes/accounts.js'] ?? '') && /\bremember\(/.test(Object.entries(files).filter(([n]) => n !== 'cache.js').map(([, c]) => c).join('\n')), 'Use `limit({ … })` as a middleware for the route, and `remember(…)` around the query for the popular trips.'],
    ),
  ],
  hints: ['`config.js`, `log.js`, `limit.js` and `cache.js` are almost what you wrote in the lessons. Start with these, then put `app.use(logRequests)` first in `app.js`, before everything else.', 'Write `router.post(\'/import\', …)` in `routes/trips.js`. The timetable is `new Timetable({ url }).load()`, and if that fails, throw an error of your own with status 503.', 'In `server.js`, keep what `app.listen(…)` returns. Then `process.once(\'SIGTERM\', () => server.close(() => db.close()))`.'],
  takeaway: 'You built a complete server: prices, async code, routes, errors, a database, logins, tests, and everything it needs to run on its own. All of it is your code. Put it on GitHub, and show it to someone.',
}

// ---- The test ----
const test = {
  questions: [
    ask('When should a server notice that a setting is missing?', ['When it starts', 'At the first request', 'When someone complains', 'Once a day'], 'Then you’re still looking at it, and the old version keeps running.'),
    ask('What’s `typeof process.env.PORT` when `PORT=8080`?', ['`\'string\'`', '`\'number\'`', '`\'object\'`', '`\'undefined\'`'], 'Everything in `process.env` is text. Turn it into a number yourself.'),
    ask('Where do database passwords belong?', ['In environment variables, and never in Git', 'In `config.js`, in the repository', 'In a comment', 'In the README'], 'Git remembers everything. A secret that was committed once must be replaced, even if you delete it.'),
    ask('Why log in `res.on(\'finish\', …)`, and not right away?', ['Only then are the status and the time known', 'It’s faster', '`console.log` doesn’t work before', 'So that the lines are in order'], 'When the request comes in, nobody knows yet how it’ll end.'),
    ask('Which of these may be in a log?', ['The path and the status', 'The password, if it was wrong', 'The `Authorization` header', 'The whole body of `POST /sessions`'], 'Logs are read by many people and kept for a long time. A wrong password is often a right one with a typo.'),
    ask('Which status says “too many requests”?', ['429', '403', '503', '409'], 'Together with `Retry-After`, a good client knows how long to wait.'),
    ask('Your server runs behind a proxy, and nobody set `trust proxy`. What happens to your rate limit?', ['All visitors share one count', 'Nobody is ever stopped', 'It’s more exact', 'The server doesn’t start'], 'Then `req.ip` is the proxy’s address, for everyone. One attacker locks out all your customers.'),
    ask('What shouldn’t be cached for a minute?', ['How many seats are left while someone’s paying', 'The list of stations', 'The most popular trips', 'The opening hours'], 'Ask what happens if the answer is a minute old. For the seats, you’d sell one twice.'),
    ask('A hundred people ask at once, and nothing’s in the cache yet. How do you ask the database only once?', ['Keep the promise, not only the result', 'Use a longer time', 'Use a faster database', 'Answer 99 of them with a 429'], 'The promise is there at once. Everyone else waits for the same one.'),
    ask('What should `/health` check?', ['What the server can’t work without, like the database', 'Nothing, it just answers 200', 'Every page', 'The number of visitors'], 'A server that’s up but can’t reach its data isn’t much use to anyone.'),
    ask('The host sends `SIGTERM`. What should your server do?', ['Take no new requests, finish the running ones, then end', 'End at once', 'Ignore it', 'Start again'], 'Otherwise, someone’s booking is cut off in the middle each time you publish.'),
    ask('What happens to a cache in memory when the server restarts?', ['It’s empty', 'It’s saved on disk', 'It moves to the database', 'Nothing'], 'That’s fine for a cache, since it can be filled again. It’s not fine for bookings.'),
  ],
  tasks: [
    {
      name: 'Settings for the mail room', file: 'mail-config.js',
      task: 'Write `readMail(env)`, which returns `{ from, perHour, live }`. `MAIL_FROM` must be there and contain an `@`. `MAILS_PER_HOUR` is 100 if not set, and must be a whole number of at least 1. `live` is `true` only if `MAIL_LIVE` is `\'yes\'`. If anything’s wrong, throw one error that names every variable to fix.',
      starter: 'function readMail(env) {\n\n}\n\nmodule.exports = { readMail }\n',
      solution: 'function readMail(env) {\n  const problems = []\n  if (!env.MAIL_FROM?.includes(\'@\')) problems.push(\'MAIL_FROM must be an email address\')\n  const perHour = Number(env.MAILS_PER_HOUR ?? 100)\n  if (!Number.isInteger(perHour) || perHour < 1) problems.push(\'MAILS_PER_HOUR must be a whole number above 0\')\n  if (problems.length > 0) throw new Error(problems.join(\'. \'))\n  return { from: env.MAIL_FROM, perHour, live: env.MAIL_LIVE === \'yes\' }\n}\n\nmodule.exports = { readMail }\n',
      tests: [
        calls('Good settings', 'readMail', [[{ MAIL_FROM: 'hi@example.com', MAILS_PER_HOUR: '20', MAIL_LIVE: 'yes' }], { from: 'hi@example.com', perHour: 20, live: true }], [[{ MAIL_FROM: 'hi@example.com' }], { from: 'hi@example.com', perHour: 100, live: false }]),
        calls('Only “yes” is live', 'readMail', [[{ MAIL_FROM: 'hi@example.com', MAIL_LIVE: 'no' }], { from: 'hi@example.com', perHour: 100, live: false }]),
        refuses('A bad sender', 'readMail', [[{}], [{ MAIL_FROM: 'the office' }]], /MAIL_FROM/),
        refuses('A bad number', 'readMail', [[{ MAIL_FROM: 'hi@example.com', MAILS_PER_HOUR: '0' }], [{ MAIL_FROM: 'hi@example.com', MAILS_PER_HOUR: 'lots' }]], /MAILS_PER_HOUR/),
        refuses('Both at once', 'readMail', [[{ MAILS_PER_HOUR: '0' }]], /MAIL_FROM[\s\S]*MAILS_PER_HOUR|MAILS_PER_HOUR[\s\S]*MAIL_FROM/),
      ],
    },
    {
      name: 'A log that keeps secrets', file: 'log.js',
      task: 'Write `createLog({ write, now })`. It returns an object with `info(message, details)`, which calls `write` with one line of JSON: `time` from `now()`, `message`, and all details. If the details contain `password` or `token`, their value becomes `\'***\'`. Don’t change the object that came in.',
      starter: 'function createLog({ write = console.log, now = () => new Date().toISOString() } = {}) {\n  return {\n    info(message, details = {}) {\n\n    },\n  }\n}\n\nmodule.exports = { createLog }\n',
      solution: 'const SECRET = [\'password\', \'token\']\n\nfunction createLog({ write = console.log, now = () => new Date().toISOString() } = {}) {\n  return {\n    info(message, details = {}) {\n      const safe = { ...details }\n      for (const name of SECRET) if (name in safe) safe[name] = \'***\'\n      write(JSON.stringify({ time: now(), message, ...safe }))\n    },\n  }\n}\n\nmodule.exports = { createLog }\n',
      tests: [
        check('One line of JSON', ({ exports, assert }) => { const out = []; exports.createLog({ write: l => out.push(l), now: () => 'noon' }).info('sold', { trip: 3 }); assert.equal(out.length, 1, 'the number of lines'); assert.equal(JSON.parse(out[0]), { time: 'noon', message: 'sold', trip: 3 }, 'the line') }),
        check('Details may be missing', ({ exports, assert }) => { const out = []; exports.createLog({ write: l => out.push(l), now: () => 'noon' }).info('open'); assert.equal(JSON.parse(out[0]), { time: 'noon', message: 'open' }, 'the line') }),
        check('Secrets are hidden', ({ exports, assert }) => { const out = []; exports.createLog({ write: l => out.push(l), now: () => 'noon' }).info('login', { email: 'ada@example.com', password: 'mango', token: 'abc' }); assert.equal(JSON.parse(out[0]), { time: 'noon', message: 'login', email: 'ada@example.com', password: '***', token: '***' }, 'the line') }),
        check('What came in stays as it was', ({ exports, assert }) => { const details = { password: 'mango' }; exports.createLog({ write() {}, now: () => 'noon' }).info('login', details); assert.equal(details, { password: 'mango' }, 'the object afterwards') }),
      ],
    },
    {
      name: 'Three snacks an hour', file: 'snacks.js',
      task: 'Write `createCounter({ most, seconds, now })`. It returns a function that takes a name, and returns how many they have left after this one: with `most` 3, that’s 2, then 1, then 0. After that it returns `-1`. When `seconds` have passed since someone’s first one, they start again.',
      starter: 'function createCounter({ most, seconds, now = Date.now }) {\n  return name => {\n\n  }\n}\n\nmodule.exports = { createCounter }\n',
      solution: 'function createCounter({ most, seconds, now = Date.now }) {\n  const people = new Map()\n  return name => {\n    let person = people.get(name)\n    if (!person || now() >= person.until) {\n      person = { left: most, until: now() + seconds * 1000 }\n      people.set(name, person)\n    }\n    if (person.left === 0) return -1\n    person.left--\n    return person.left\n  }\n}\n\nmodule.exports = { createCounter }\n',
      tests: [
        check('It counts down', ({ exports, assert }) => { const take = exports.createCounter({ most: 3, seconds: 60 }); assert.equal([take('Ada'), take('Ada'), take('Ada'), take('Ada'), take('Ada')], [2, 1, 0, -1, -1], 'the results of five calls') }),
        check('Everyone counts alone', ({ exports, assert }) => { const take = exports.createCounter({ most: 1, seconds: 60 }); assert.equal([take('Ada'), take('Bo'), take('Ada')], [0, 0, -1], 'the results for Ada, Bo and Ada') }),
        check('After the time, it starts again', ({ exports, assert }) => { let time = 500; const take = exports.createCounter({ most: 1, seconds: 60, now: () => time }); const seen = [take('Ada')]; time += 59_999; seen.push(take('Ada')); time += 1; seen.push(take('Ada')); assert.equal(seen, [0, -1, 0], 'the results at the start, just before the minute is over, and right after') }),
      ],
    },
    {
      name: 'The weather, once',
      task: 'Asking `fetchWeather(city)` is slow and costs money. Change `GET /weather/:city` so that each city is asked only once within 60 seconds, even if many people want it at the same moment. If it fails, answer 503 with an `error`, and don’t keep the failure.',
      starter: 'const express = require(\'express\')\nconst { fetchWeather } = require(\'./weather\')\n\nconst app = express()\n\napp.get(\'/weather/:city\', async (req, res) => {\n  res.json(await fetchWeather(req.params.city))\n})\n\nmodule.exports = app\n',
      solution: 'const express = require(\'express\')\nconst { fetchWeather } = require(\'./weather\')\n\nconst app = express()\nconst kept = new Map()\n\nfunction weather(city) {\n  const known = kept.get(city)\n  if (known && Date.now() < known.until) return known.answer\n  const answer = fetchWeather(city)\n  kept.set(city, { answer, until: Date.now() + 60_000 })\n  answer.catch(() => kept.delete(city))\n  return answer\n}\n\napp.get(\'/weather/:city\', async (req, res) => {\n  try {\n    res.json(await weather(req.params.city))\n  } catch (err) {\n    console.error(err.message)\n    res.status(503).json({ error: \'No weather right now\' })\n  }\n})\n\nmodule.exports = app\n',
      given: [file('weather.js', '// Only for this task: it counts how often it was asked.\nconst weather = {\n  asked: 0,\n  broken: false,\n  async fetchWeather(city) {\n    weather.asked++\n    await new Promise(r => setTimeout(r, 20))\n    if (weather.broken) throw new Error(\'The weather service is down\')\n    return { city, sky: \'clear\' }\n  },\n}\n\nmodule.exports = weather\n')],
      tests: [
        gives('It still answers', 'GET /weather/Calder', { city: 'Calder', sky: 'clear' }),
        check('Each city is asked once', async t => { for (const city of ['Calder', 'Westry', 'Calder', 'Westry']) t.assert.equal((await t.http('GET', `/weather/${city}`)).body?.city, city, 'the city'); t.assert.equal(t.load('weather.js').asked, 2, 'the number of questions') }),
        check('Even when many come at once', async t => { await Promise.all(Array.from({ length: 20 }, () => t.http('GET', '/weather/Calder'))); t.assert.equal(t.load('weather.js').asked, 1, 'the number of questions') }),
        check('A failure is a 503, and isn’t kept', async t => { const w = t.load('weather.js'); w.broken = true; const r = await t.http('GET', '/weather/Calder'); t.assert.equal(r.status, 503, 'the status while it’s down'); t.assert.ok(r.body?.error, 'The answer needs an `error`'); w.broken = false; t.assert.equal((await t.http('GET', '/weather/Calder')).status, 200, 'the status afterwards') }),
      ],
    },
  ],
}

export default { lessons, build, test }
