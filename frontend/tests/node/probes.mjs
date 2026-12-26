// Small programs that must print and answer the same with the stand-in and with real Node.js.
// Each is { name, code, files, requests, database }.

/** Runs one: what it prints, and what it answers. */
export async function probe(t, requests = []) {
  const app = await t.exports
  await t.wait(200)
  const answers = []
  for (const [method, url, options] of requests) {
    const r = await t.http(method, url, options)
    const page = typeof r.body === 'string' && /^<(!DOCTYPE|pre)/.test(r.body)
    answers.push([method, url, r.status, page ? '<page>' : r.body ?? null, r.headers['content-type'] ?? null, r.headers.location ?? null, r.headers['x-seen'] ?? null])
  }
  await t.wait(30)
  return { kind: typeof app, logs: t.logs.map(l => `${l.level}: ${l.text.split('\n    at ')[0]}`), answers }
}

const EXPRESS = `const express = require('express')\nconst app = express()\nmodule.exports = app\n`

export const PROBES = [
  {
    name: 'what finish knows',
    code: `${EXPRESS}app.use((req, res, next) => { res.on('finish', () => console.log(req.method, req.originalUrl, req.path, res.statusCode)); next() })
      const inner = express.Router(); inner.get('/ok', (req, res) => res.status(201).json({})); inner.get('/bad', () => { throw Object.assign(new Error('x'), { status: 418 }) }); app.use('/in', inner)`,
    requests: [['GET', '/in/ok?a=1'], ['GET', '/nowhere?b=2'], ['GET', '/in/bad'], ['POST', '/in/ok']],
  },
  ...[0, 1, 2, true].map(hops => ({
    name: `trust proxy ${hops}`,
    code: `${EXPRESS}app.set('trust proxy', ${hops})\napp.get('/', (req, res) => res.json({ ip: req.ip }))`,
    requests: [['GET', '/', {}], ['GET', '/', { headers: { 'X-Forwarded-For': '1.1.1.1' } }], ['GET', '/', { headers: { 'X-Forwarded-For': '3.3.3.3, 2.2.2.2, 1.1.1.1' }, ip: '127.0.0.9' }]],
  })),
  {
    name: 'console',
    code: `
      console.log('a', 1, true, null, undefined, 2n, -0, NaN)
      console.log({ a: 1, 'b-c': 'x', d: [1, 2, { e: { f: { g: 1 } } }] }, [], {}, [[]], ['it\\'s'])
      console.log('%s is %d, %i, %j and %%', 'Ada', '4', 4.5, { a: 1 }, 'rest')
      console.log(new Map([['a', 1]]), new Set([1, 'b']), new Date(0), /x/g, function work() {}, class Train {}, () => {})
      class Trip { constructor() { this.id = 1; this.to = 'Calder' } }
      console.log(new Trip(), [new Trip()], Object.create(null), Symbol('s'))
      console.log(Array.from({ length: 6 }, (_, i) => ({ id: i, name: 'Station number ' + i })))
      console.log(Buffer.from('hi'), new Error('x').message, [undefined, null], { a: undefined })
      console.warn('careful'); console.error('broken')
      const loop = { name: 'loop' }; console.log(JSON.stringify({ a: [1, { b: 2 }] }, null, 2), 'text\\nwith lines')
      setTimeout(() => console.log('later'), 20); Promise.resolve().then(() => console.log('soon')); process.nextTick(() => console.log('next')); console.log('now')`,
  },
  {
    name: 'crypto',
    code: `
      const { createHash, createHmac, scryptSync, scrypt, timingSafeEqual, randomBytes, randomUUID, randomInt } = require('node:crypto')
      const { promisify } = require('node:util')
      console.log(createHash('sha256').update('secret').digest('hex'))
      console.log(createHash('sha256').update('a').update('b').digest('base64url'), createHash('sha1').update('x').digest('base64'))
      console.log(createHmac('sha256', 'key').update('text').digest('hex'))
      console.log(scryptSync('mango-42', 'salt', 64).toString('hex'))
      const a = Buffer.from('abcd', 'hex'), b = Buffer.from('abce', 'hex')
      console.log(timingSafeEqual(a, a), timingSafeEqual(a, b), a.length, a.toString('hex'), a.toString('base64'), Buffer.from('aGk=', 'base64').toString(), Buffer.byteLength('é'))
      try { timingSafeEqual(a, Buffer.from('ab', 'hex')) } catch (e) { console.log(e.name, e.code, e.message) }
      console.log(randomBytes(32).toString('hex').length, randomBytes(16).length, randomUUID().length, randomInt(5) < 5, randomInt(3, 4))
      promisify(scrypt)('pw', 'salt', 32).then(k => console.log(k.toString('hex'), Buffer.isBuffer(k)))
      try { createHash('sha256').update(5) } catch (e) { console.log(e.name, e.code) }
      promisify(scrypt)(undefined, 'salt', 32).catch(e => console.log(e.name, e.code))`,
  },
  {
    name: 'events',
    code: `
      const EventEmitter = require('node:events')
      const { once } = require('node:events')
      const bell = new EventEmitter()
      bell.on('ring', (n, who) => console.log('one', n, who)); bell.once('ring', n => console.log('two', n))
      console.log(bell.emit('ring', 1, 'Ada'), bell.emit('ring', 2), bell.emit('nothing'), bell.listenerCount('ring'))
      try { bell.emit('error', new Error('loud')) } catch (e) { console.log(e.message) }
      class Station extends EventEmitter { open() { this.emit('open', this === arguments[0]); return this } }
      const s = new Station(); s.on('open', function (x) { console.log(x, this === s) }); s.open()
      once(s, 'arrival').then(([a]) => console.log('arrived', a)); s.emit('arrival', 'T1')`,
  },
  {
    name: 'modules',
    files: { 'lib/fares.js': 'exports.price = n => n * 2\nconsole.log(\'loaded once\')', 'data.json': '{"a": [1]}', 'lib/index.js': 'module.exports = { ...require(\'./fares\'), name: \'lib\' }' },
    code: `
      const fares = require('./lib/fares'); const again = require('./lib/fares.js')
      console.log(fares === again, fares.price(4), require('./data.json').a, require('./data').a[0], require('./lib'))
      try { require('./nothing') } catch (e) { console.log(e instanceof Error, /Cannot find module/.test(e.message)) }
      const { readFileSync } = require('node:fs'); const path = require('node:path')
      console.log(readFileSync(path.join(__dirname, 'data.json'), 'utf8'), path.basename('/a/b.js', '.js'), path.extname('x.test.js'), path.dirname('/a/b/c.js'))
      try { readFileSync('/app-nothing/x') } catch (e) { console.log(e.code) }
      console.log(typeof module, this === module.exports, process.env.NODE_ENV, process.env.NOTHING, typeof process.uptime())`,
  },
  {
    name: 'assert',
    code: `
      const assert = require('node:assert/strict')
      const what = fn => { try { fn(); console.log('fine') } catch (e) { console.log(e.name, e.code) } }
      what(() => assert.equal(1, 1)); what(() => assert.equal(1, '1')); what(() => assert.deepEqual({ a: [1] }, { a: [1] })); what(() => assert.deepEqual({ a: 1 }, { a: 1, b: undefined }))
      what(() => assert.deepEqual([1, 2], [2, 1])); what(() => assert(0)); what(() => assert.ok('x')); what(() => assert.notEqual(1, 1)); what(() => assert.match('abc', /b/)); what(() => assert.match('abc', /x/))
      what(() => assert.throws(() => { throw new TypeError('no') })); what(() => assert.throws(() => {})); what(() => assert.throws(() => { throw new Error('no') }, /yes/)); what(() => assert.throws(() => { throw new Error('no') }, { message: 'no' })); what(() => assert.throws(() => { throw new Error('no') }, { message: /n/, name: 'Error' })); what(() => assert.throws(() => { throw new Error('no') }, { message: 'yes' }))
      what(() => assert.throws(() => { throw new Error('no') }, TypeError)); what(() => assert.throws(() => { throw new TypeError('no') }, TypeError)); what(() => assert.deepEqual(new Date(1), new Date(1))); what(() => assert.deepEqual(new Map([[1, 2]]), new Map([[1, 3]]))); what(() => assert.equal(NaN, NaN)); what(() => assert.deepEqual([], {})); what(() => assert.fail('x'))
      assert.rejects(Promise.reject(new Error('x')), /x/).then(() => console.log('ok1')); assert.rejects(async () => {}).catch(e => console.log(e.name, 'ok2')); assert.rejects(async () => { throw Object.assign(new Error('a'), { status: 404 }) }, { status: 404 }).then(() => console.log('ok3'))
      const loose = require('node:assert'); loose.equal(1, '1'); loose.deepEqual({ a: 1 }, { a: '1' }); console.log('loose')`,
  },
  {
    name: 'timers and signals',
    code: `
      const { setTimeout: sleep } = require('node:timers/promises')
      const t = setInterval(() => console.log('tick'), 30); setTimeout(() => clearInterval(t), 100).unref()
      sleep(10, 'value').then(v => console.log(v))
      const c = new AbortController(); setTimeout(() => c.abort(), 5)
      fetch('http://localhost:1/').catch(e => console.log(e.name, e.message))
      const s = AbortSignal.timeout(45); s.addEventListener('abort', () => console.log(s.reason.name, c.signal.aborted))
      setTimeout(() => { c.signal.throwIfAborted }, 1); setImmediate(() => console.log('immediate'))`,
  },
  {
    name: 'express answers',
    code: `${EXPRESS}
      app.get('/text', (req, res) => res.send('hello')); app.get('/json', (req, res) => res.json({ a: 1 })); app.get('/list', (req, res) => res.send([1, 2])); app.get('/null', (req, res) => res.json(null)); app.get('/none', (req, res) => res.send())
      app.get('/number', (req, res) => res.json(5)); app.get('/undefined', (req, res) => res.json({ a: undefined, b: new Date(0) })); app.get('/status', (req, res) => res.sendStatus(403)); app.get('/end', (req, res) => res.status(204).end()); app.get('/204', (req, res) => res.status(204).json({ a: 1 }))
      app.get('/move', (req, res) => res.redirect('/text')); app.get('/move2', (req, res) => res.redirect(301, '/json')); app.get('/made', (req, res) => res.status(201).location('/trips/4').json({ id: 4 })); app.get('/type', (req, res) => res.type('text').send('plain')); app.get('/header', (req, res) => res.set('X-Seen', 'yes').set({ 'X-Other': '1' }).json(res.get('x-seen')))
      app.get('/twice', (req, res) => { res.json(1); try { res.json(2) } catch (e) { console.log(e.code, e.message) } }); app.get('/bad', (req, res) => { try { res.status('x') } catch (e) { console.log(e.name, e.message) } try { res.status(42) } catch (e) { console.log(e.name) } res.end('x') })
      app.get('/finish', (req, res) => { res.on('finish', () => console.log('finished', res.statusCode, res.headersSent)); res.status(202).json({}) })`,
    requests: ['/text', '/json', '/list', '/null', '/none', '/number', '/undefined', '/status', '/end', '/204', '/move', '/move2', '/made', '/type', '/header', '/twice', '/bad', '/finish', '/nothing'].map(u => ['GET', u]).concat([['HEAD', '/json'], ['POST', '/json'], ['DELETE', '/nothing']]),
  },
  {
    name: 'express paths',
    code: `${EXPRESS}
      app.get('/trips/:id', (req, res) => res.json({ ...req.params, path: req.path, url: req.url, original: req.originalUrl }))
      app.get('/a/:from/to/:to', (req, res) => res.json(req.params)); app.get('/files/*rest', (req, res) => res.json(req.params)); app.get('/maybe{/:id}', (req, res) => res.json({ ...req.params }))
      app.get('/q', (req, res) => res.json({ ...req.query, has: 'a' in req.query })); app.get(['/one', '/two'], (req, res) => res.json(req.path))
      const r = express.Router({ mergeParams: true }); r.get('/', (req, res) => res.json({ ...req.params, base: req.baseUrl, path: req.path })); r.get('/:seat', (req, res) => res.json({ ...req.params, base: req.baseUrl })); app.use('/t/:trip/seats', r)
      const plain = express.Router(); plain.route('/x').get((req, res) => res.json({ ...req.params, m: 'get' })).post((req, res) => res.json('post')); app.use('/p/:id', plain)
      app.all('/any', (req, res) => res.json(req.method)); app.use('/mount', (req, res) => res.json({ path: req.path, url: req.originalUrl, base: req.baseUrl }))`,
    requests: ['/trips/7', '/trips/7/', '/TRIPS/7', '/trips/a%20b?x=1', '/trips/%zz', '/trips', '/a/x/to/y', '/files/a/b.txt', '/maybe', '/maybe/4', '/q?a=1&b=2&a=3', '/q?name=Ada+L&e=', '/q', '/one', '/two/', '/t/4/seats', '/t/4/seats/12A', '/p/3/x', '/any', '/mount', '/mount/deep/er?x=1', '/mounted'].filter(u => !u.includes('%zz')).map(u => ['GET', u]).concat([['POST', '/p/3/x'], ['PUT', '/any'], ['PATCH', '/p/3/x']]),
  },
  {
    name: 'express bodies',
    code: `${EXPRESS}
      app.post('/before', (req, res) => res.json({ body: req.body === undefined }))
      app.use(express.json({ limit: '100b' }))
      app.post('/echo', (req, res) => res.json({ got: req.body ?? 'nothing', type: typeof req.body, is: req.is('json') }))
      app.use((err, req, res, next) => res.status(err.status ?? 500).json({ type: err.type, name: err.name, status: err.status }))`,
    requests: [['POST', '/before', { body: {} }], ['POST', '/echo', { body: { a: 1 } }], ['POST', '/echo', { body: [1] }], ['POST', '/echo'], ['POST', '/echo', { rawBody: '{"a":' }], ['POST', '/echo', { rawBody: '"text"' }], ['POST', '/echo', { rawBody: '5' }], ['POST', '/echo', { rawBody: '{}', headers: { 'content-type': 'text/plain' } }], ['POST', '/echo', { rawBody: '{}', headers: { 'content-type': 'application/json; charset=utf-8' } }], ['POST', '/echo', { body: { long: 'x'.repeat(200) } }], ['POST', '/echo', { rawBody: ' {"a": 1} ' }]],
  },
  {
    name: 'express order and errors',
    code: `${EXPRESS}
      app.use((req, res, next) => { req.seen = [req.path]; console.log(req.method, req.url); next() })
      app.use('/admin', (req, res, next) => { req.seen.push('admin ' + req.path); next() }, (req, res, next) => (req.get('X-Key') === 'k' ? next() : res.status(401).json({ error: 'key' })))
      app.get('/admin/ok', (req, res) => res.json(req.seen)); app.get('/throw', () => { throw new Error('sync') }); app.get('/reject', async () => { throw Object.assign(new Error('async'), { status: 409 }) }); app.get('/next', (req, res, next) => next(new Error('next')))
      app.get('/route', (req, res, next) => next('route'), (req, res) => res.json('no')); app.get('/route', (req, res) => res.json('second')); app.get('/text', (req, res, next) => next('a text'))
      app.get('/many', [(req, res, next) => { res.locals.a = 1; next() }], (req, res) => res.json(res.locals))
      app.get('/late', (req, res) => { res.json(1); throw new Error('after') })
      app.use((req, res) => res.status(404).json({ error: 'no route' }))
      app.use((err, req, res, next) => (err.message === 'next' ? next(err) : res.status(err.status || 500).json({ error: err.message ?? err })))
      app.use((err, req, res, next) => { console.log(err.message); res.status(500).json({ last: true }) })`,
    requests: [['GET', '/admin/ok'], ['GET', '/admin/ok', { headers: { 'X-Key': 'k' } }], ['GET', '/throw'], ['GET', '/reject'], ['GET', '/next'], ['GET', '/route'], ['GET', '/text'], ['GET', '/many'], ['GET', '/nowhere']],
  },
  {
    name: 'errors without a handler',
    code: `${EXPRESS}
      app.get('/a', () => { throw new Error('a') }); app.get('/b', async () => { throw Object.assign(new Error('b'), { status: 418 }) }); app.get('/c', async () => { throw Object.assign(new Error('c'), { statusCode: 503 }) }); app.get('/d', (req, res, next) => { res.status(422); next(new Error('d')) }); app.get('/e', async () => { throw undefined })`,
    requests: ['/a', '/b', '/c', '/d', '/e'].map(u => ['GET', u]),
  },
  {
    name: 'listen and fetch',
    code: `${EXPRESS}
      app.use(express.json()); app.get('/hi', (req, res) => res.json({ host: typeof req.get('host'), agent: req.ip.includes('127.0.0.1') })); app.post('/hi', (req, res) => res.status(201).json(req.body))
      app.get('/slow', () => {})
      const server = app.listen(0, async () => {
        const at = 'http://localhost:' + server.address().port
        const r = await fetch(at + '/hi'); console.log(r.status, r.ok, r.headers.get('content-type'), await r.json())
        const p = await fetch(at + '/hi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 1 }) }); console.log(p.status, await p.json())
        const n = await fetch(at + '/none'); console.log(n.status, n.ok)
        try { await fetch(at + '/slow', { signal: AbortSignal.timeout(20) }) } catch (e) { console.log(e.name) }
        server.close(() => console.log('closed')); server.closeAllConnections()
      })`,
  },
  {
    name: 'pg',
    database: 'CREATE TABLE trips (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, train text NOT NULL UNIQUE, seats int NOT NULL CHECK (seats >= 0), price numeric(6,2), at timestamptz, tags text[], info jsonb); INSERT INTO trips (train, seats, price, at, tags, info) VALUES (\'Comet\', 4, 12.50, \'2026-01-02T03:04:05Z\', \'{a,b}\', \'{"x": 1}\');',
    code: `
      const { Pool } = require('pg')
      const pool = new Pool({ connectionString: process.env.DATABASE_URL })
      const look = async work => { try { const r = await work(); console.log(r.command, r.rowCount, JSON.stringify(r.rows)) } catch (e) { console.log(e.code, e.message, e.constraint, e.detail, e.table, e.column) } }
      module.exports = (async () => {
        await look(() => pool.query('SELECT * FROM trips')); await look(() => pool.query('SELECT * FROM trips WHERE id = $1', ['1'])); await look(() => pool.query('SELECT count(*), sum(seats), count(*)::int AS n, avg(price) FROM trips'))
        await look(() => pool.query('INSERT INTO trips (train, seats) VALUES ($1, $2) RETURNING id, train', ['Arrow', 3])); await look(() => pool.query('INSERT INTO trips (train, seats) VALUES ($1, $2)', ['Arrow', 3])); await look(() => pool.query('UPDATE trips SET seats = seats - 9')); await look(() => pool.query('INSERT INTO trips (seats) VALUES (1)'))
        await look(() => pool.query('UPDATE trips SET seats = seats - 1 WHERE seats > $1', [2])); await look(() => pool.query('DELETE FROM trips WHERE id = 99')); await look(() => pool.query('SELEC 1')); await look(() => pool.query('SELECT * FROM nothing')); await look(() => pool.query('SELECT * FROM trips WHERE id = $1', ['x']))
        await look(() => pool.query('SELECT $1::text AS a, $2::int AS b, $3::jsonb AS c, $4::text[] AS d', [null, 5, { a: 1 }, ['x', 'y "z"']])); await look(() => pool.query('SELECT id FROM trips WHERE id = ANY($1)', [[1, 2]])); await look(() => pool.query({ text: 'SELECT $1::int AS n', values: [4] })); await look(() => pool.query('SELECT true AS t, 1.5::float8 AS f, 5::bigint AS big, null AS n, now() IS NOT NULL AS now'))
        const client = await pool.connect(); await client.query('BEGIN'); await client.query('UPDATE trips SET seats = 0'); await look(() => client.query('SELECT sum(seats)::int AS s FROM trips')); await client.query('ROLLBACK'); client.release(); await look(() => pool.query('SELECT sum(seats)::int AS s FROM trips'))
        const c2 = await pool.connect(); await c2.query('BEGIN'); try { await c2.query('BAD') } catch {} await look(() => c2.query('SELECT 1')); await look(() => c2.query('COMMIT')); try { c2.release(); c2.release() } catch (e) { console.log(e.message) }
        await look(() => pool.query('WITH x AS (SELECT 1 AS a) SELECT * FROM x')); await look(() => pool.query('INSERT INTO trips (train, seats) VALUES ($1, 1) ON CONFLICT (train) DO NOTHING', ['Arrow']))
        await pool.end(); await look(() => pool.query('SELECT 1'))
      })()`,
  },
]
