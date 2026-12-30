// Module 2: waiting, failing, trying again and giving up.
import { ask, careful, tidy, works } from '../../checks.js'
import { travel, watch } from '../../film.js'
import { check } from './parts.js'
import m1 from './m1.js'

/** Work that fails a few times first, and remembers when it was called. */
const shaky = (failures, value) => {
  const at = []
  const work = async () => { at.push(performance.now()); if (at.length <= failures) throw new Error(`failure ${at.length}`); return value }
  return { work, at }
}

const lessons = {
  'node-catch': {
    mode: 'write', file: 'screen.js',
    story: 'The weather service is down. That’s a pity, but now the whole departure screen is blank, and nobody can find their train.',
    learn: [
      'An error travels up through every `await` until somebody catches it. If nobody does, the whole request fails.',
      'So ask yourself: can we go on without this? If yes, catch it right there and use something else: `getWeather().catch(() => null)`.',
      'If not, let it go up, but say what you were doing: `throw new Error(\'No menu today\', { cause: err })`. The first error stays inside, as `cause`.',
      'A `finally` block after `try` always runs, whether it worked or not. Use it to tidy up.',
    ],
    example: `async function openShop(shop) {
  const music = shop.playMusic().catch(() => 'silence')
  try {
    return { bread: await shop.bake(), music: await music }
  } catch (err) {
    throw new Error('We can’t open today', { cause: err })
  }
}

const shop = {
  playMusic: async () => { throw new Error('no speakers') },
  bake: async () => 'rolls',
}
openShop(shop).then(day => console.log(day))`,
    visual: travel(['openShop', 'music', 'bakery', 'customers'],
      [2, 1, 'playMusic()', 'The music starts. It would be nice, but nobody needs it.'],
      [2, 1, 'no speakers', 'It fails, and is caught right here.', { tone: 'bad' }],
      [2, 0, 'silence', 'So `music` becomes `silence`, and the shop goes on.'],
      [4, 2, 'bake()', 'Without bread there’s no shop. This one isn’t caught on its own.'],
      [4, 3, '{ bread: rolls, music: silence }', 'It works, so the shop opens.', { tone: 'good' }],
      [[5, 6], 3, 'We can’t open today', 'Had the baking failed, this would say so, with the first error inside as `cause`.', { tone: 'bad' }],
    ),
    task: 'Write `loadScreen(api)`. It returns `{ trains, weather }` from `api.getTrains()` and `api.getWeather()`. When the weather fails, `weather` is `null`. When the trains fail, throw an error that says `No trains to show`, with the first error as its `cause`.',
    starter: `async function loadScreen(api) {
  const trains = await api.getTrains()
  const weather = await api.getWeather()
  return { trains, weather }
}

module.exports = { loadScreen }
`,
    solution: `async function loadScreen(api) {
  const weather = api.getWeather().catch(() => null)
  try {
    return { trains: await api.getTrains(), weather: await weather }
  } catch (err) {
    throw new Error('No trains to show', { cause: err })
  }
}

module.exports = { loadScreen }
`,
    tests: [
      check('On a good day you see both', async ({ exports, assert }) => assert.equal(await exports.loadScreen({ getTrains: async () => ['Kestrel'], getWeather: async () => 'fog' }), { trains: ['Kestrel'], weather: 'fog' }, 'the screen')),
      check('Without weather, the trains are still there', async ({ exports, assert }) => assert.equal(await exports.loadScreen({ getTrains: async () => ['Kestrel'], getWeather: async () => { throw new Error('storm') } }), { trains: ['Kestrel'], weather: null }, 'the screen')),
      check('Without trains, the error says so', async ({ exports, assert }) => {
        const first = new Error('connection lost')
        let error
        try { await exports.loadScreen({ getTrains: async () => { throw first }, getWeather: async () => 'fog' }) } catch (e) { error = e }
        assert.ok(error, 'Nothing was thrown. A screen without trains is no use to anyone.')
        assert.equal(error.message, 'No trains to show', 'the message')
        assert.ok(error.cause === first, 'Keep the first error: new Error(\'…\', { cause: err })')
      }),
    ],
    hints: ['The weather gets its own small catch: `api.getWeather().catch(() => null)`.', 'Put the trains in `try { … }`, and catch the error as `err`.', 'In the `catch` block: `throw new Error(\'No trains to show\', { cause: err })`.'],
    takeaway: 'Decide for each call: can we live without it? Catch the nice-to-haves close by, and let the must-haves fail loudly.',
  },

  'node-retry': {
    mode: 'write', file: 'retry.js',
    story: 'The timetable service drops every third call. Try again a moment later and it works. So let the server do that, not the passenger.',
    learn: [
      'Many failures are over in a second. Trying again often helps, but only a few times, and never without a pause.',
      '`const { setTimeout: sleep } = require(\'node:timers/promises\')` gives you a wait you can `await`: `await sleep(200)`.',
      'Double the pause each time: 200, 400, 800. A service that’s struggling gets time to recover.',
      'After the last try, throw the error you got. Don’t hide that it failed.',
    ],
    example: `const { setTimeout: sleep } = require('node:timers/promises')

async function knock(door) {
  let pause = 50
  for (let i = 1; i <= 3; i++) {
    if (door.answers(i)) return \`open after \${i}\`
    await sleep(pause)
    pause = pause * 2
  }
  return 'nobody home'
}

knock({ answers: i => i === 3 }).then(text => console.log(text))`,
    visual: watch(
      [4, 'Start with a short pause.', { pause: '50' }],
      [[5, 6], 'First knock. Nobody comes.', { i: '1' }],
      [[7, 8], 'Wait 50 milliseconds, then double the pause.', { pause: '100' }],
      [[5, 6], 'Second knock. Still nothing.', { i: '2' }],
      [[7, 8], 'Wait 100, and double again.', { pause: '200' }],
      [[5, 6], 'The third time, the door opens, and `return` ends it all.', { i: '3', answer: 'open after 3' }],
    ),
    task: 'Write `retry(work, tries, pause)`. Call `work()` until it succeeds, at most `tries` times, and return what it gives. Wait `pause` milliseconds before the second try, and twice as long before each one after that. If the last try fails too, throw its error.',
    starter: `const { setTimeout: sleep } = require('node:timers/promises')

async function retry(work, tries, pause) {
  return await work()
}

module.exports = { retry }
`,
    solution: `const { setTimeout: sleep } = require('node:timers/promises')

async function retry(work, tries, pause) {
  for (let i = 1; ; i++) {
    try {
      return await work()
    } catch (err) {
      if (i === tries) throw err
      await sleep(pause)
      pause = pause * 2
    }
  }
}

module.exports = { retry }
`,
    tests: [
      check('Work that succeeds runs once', async ({ exports, assert }) => { const s = shaky(0, 'fine'); assert.equal(await exports.retry(s.work, 3, 5), 'fine', 'the result'); assert.equal(s.at.length, 1, 'the number of tries') }, { given: '`work` succeeds the first time.' }),
      check('Two failures, then it works', async ({ exports, assert }) => { const s = shaky(2, 'fine'); assert.equal(await exports.retry(s.work, 3, 5), 'fine', 'the result'); assert.equal(s.at.length, 3, 'the number of tries') }, { given: '`work` fails twice, and succeeds the third time.' }),
      check('After the last try, the error comes out', async ({ exports, assert }) => {
        const s = shaky(99)
        let error
        try { await exports.retry(s.work, 4, 2) } catch (e) { error = e }
        assert.equal(s.at.length, 4, 'the number of tries')
        assert.equal(error?.message, 'failure 4', 'the message of the error')
      }, { given: '`work` fails every time, with `failure 1`, `failure 2` and so on.' }),
      check('The pause doubles', async ({ exports, assert }) => {
        const s = shaky(2, 'fine')
        await exports.retry(s.work, 3, 40)
        const [first, second] = [s.at[1] - s.at[0], s.at[2] - s.at[1]]
        assert.ok(first >= 36, `The first pause should be 40 milliseconds, but was ${Math.round(first)}`)
        assert.ok(second >= 76, `The second pause should be 80 milliseconds, but was ${Math.round(second)}`)
      }, { given: '`work` fails twice. The first pause must be 40 ms, and the second 80 ms.' }),
      check('It doesn’t wait after the last try', async ({ exports, assert }) => {
        const start = performance.now()
        try { await exports.retry(shaky(99).work, 1, 700) } catch { /* That's fine. */ }
        assert.ok(performance.now() - start < 500, 'With one try there’s nothing to wait for. Throw the error at once.')
      }, { given: '`work` always fails, and has only one try. The error must come at once, not after 700 ms.' }),
    ],
    hints: ['Loop with a counter, and put `return await work()` in a `try` block. When it works, `return` ends the loop.', 'In the `catch` block, look first: `if (i === tries) throw err`.', 'Otherwise `await sleep(pause)` and `pause = pause * 2`, and the loop goes round again.'],
    takeaway: 'Only repeat what is safe to do twice. Reading is. Charging a card isn’t, unless the other side can tell it’s the same payment.',
  },

  'node-timeout': {
    mode: 'write', file: 'forecast.js',
    story: 'Worse than a service that says no is one that says nothing. The screen has been waiting for the forecast since breakfast.',
    learn: [
      '`fetch(url)` sends a request to another server. `await response.json()` reads the answer.',
      '`fetch` only fails when nothing answers. A 404 or 500 counts as an answer, so check `response.ok` yourself.',
      'It also waits for ages. `fetch(url, { signal: AbortSignal.timeout(200) })` gives up after 200 milliseconds, and throws.',
      'Every call to another server needs a limit. Without one, their problem becomes yours.',
    ],
    example: `async function joke(url) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(300),
    })
    if (!response.ok) return 'No joke today'
    const data = await response.json()
    return data.joke
  } catch (err) {
    return \`No joke: \${err.name}\`
  }
}`,
    visual: travel(['joke()', 'the network', 'joke service'],
      [3, 1, 'GET /joke', 'The question leaves your server.'],
      [4, 1, '300 ms', 'A stopwatch starts along with it.', { notes: { 0: 'waiting' } }],
      [6, 2, '500', 'If the service answers with a 500, `fetch` doesn’t mind. `response.ok` tells you.', { tone: 'bad' }],
      [[7, 8], 0, '{ joke: … }', 'If all is well, read the body and return what you need.', { tone: 'good' }],
      [[4, 9], 1, 'no answer', 'If nothing comes for 300 milliseconds, the signal ends the wait.', { tone: 'bad' }],
      [10, 0, 'TimeoutError', '`await` throws, `catch` takes over, and life goes on.'],
    ),
    exampleOnly: true,
    task: 'Write `forecast(url)`. Ask the weather service, and return the `text` from its answer. Give up after 200 milliseconds. When it’s too late, can’t be reached or doesn’t answer with an ok, return `Forecast unavailable`.',
    starter: `async function forecast(url) {
  const response = await fetch(url)
  const data = await response.json()
  return data.text
}

module.exports = { forecast }
`,
    solution: `async function forecast(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(200) })
    if (!response.ok) return 'Forecast unavailable'
    const data = await response.json()
    return data.text
  } catch {
    return 'Forecast unavailable'
  }
}

module.exports = { forecast }
`,
    tests: [
      check('It returns the forecast', async t => { const app = t.express(); app.get('/', (req, res) => res.json({ text: 'Fog in the valley' })); t.assert.equal(await t.exports.forecast(await t.serve(app)), 'Fog in the valley', 'the forecast') }, { given: 'The weather service answers `{ "text": "Fog in the valley" }`.' }),
      check('An error page isn’t a forecast', async t => { const app = t.express(); app.get('/', (req, res) => res.status(503).json({ text: 'We are down' })); t.assert.equal(await t.exports.forecast(await t.serve(app)), 'Forecast unavailable', 'the forecast') }, { given: 'The weather service answers with a 503.' }),
      check('It gives up when nothing comes back', async t => {
        const app = t.express()
        app.get('/', () => {})
        const answer = await Promise.race([t.exports.forecast(await t.serve(app)), t.wait(900).then(() => 'still waiting')])
        t.assert.equal(answer, 'Forecast unavailable', 'the forecast after 900 milliseconds')
      }, { given: 'The weather service never answers.' }),
      check('A service that’s gone is no disaster', async t => t.assert.equal(await t.exports.forecast('http://localhost:9'), 'Forecast unavailable', 'the forecast'), { given: 'Nobody is listening at this address.' }),
    ],
    hints: ['Give `fetch` a second argument: `{ signal: AbortSignal.timeout(200) }`.', 'Right after it: `if (!response.ok) return \'Forecast unavailable\'`.', 'Put everything in `try { … }`, and let `catch` return the same text.'],
    takeaway: 'A limit on every call to the outside. It’s one line, and it’s what keeps one slow service from stopping all the others.',
  },
}

const timetable = `const EventEmitter = require('node:events')
const { setTimeout: sleep } = require('node:timers/promises')

const toTrip = row => ({
  from: row.dep_city,
  to: row.arr_city,
  zones: row.zones,
  seats: row.seats_total,
})

/** Fetches the trips from the railway's own timetable, which isn't always awake. */
class Timetable extends EventEmitter {
  constructor({ url, tries = 3, pause = 100, limit = 500 }) {
    super()
    this.url = url
    this.tries = tries
    this.pause = pause
    this.limit = limit
  }

  async load() {
    let pause = this.pause
    for (let attempt = 1; ; attempt++) {
      try {
        const rows = await this.ask()
        return rows.filter(row => row.running).map(toTrip)
      } catch (err) {
        if (err.final || attempt === this.tries) {
          throw new Error(\`The timetable is not available: \${err.message}\`, { cause: err })
        }
        this.emit('retry', { attempt, reason: err.message })
        await sleep(pause)
        pause = pause * 2
      }
    }
  }

  /** One try. An error with \`final\` means that asking again won't help. */
  async ask() {
    const response = await fetch(this.url, { signal: AbortSignal.timeout(this.limit) })
    if (!response.ok) {
      const err = new Error(\`it answered \${response.status}\`)
      err.final = response.status < 500
      throw err
    }
    return response.json()
  }
}

module.exports = { Timetable }
`

const ROWS = [
  { nr: 7, dep_city: 'Calder', arr_city: 'Northam', zones: 2, seats_total: 40, running: true, note: 'driver: Bo' },
  { nr: 8, dep_city: 'Westry', arr_city: 'Calder', zones: 4, seats_total: 60, running: false },
  { nr: 9, dep_city: 'Northam', arr_city: 'Lakeside', zones: 5, seats_total: 30, running: true },
]
const TRIPS = [{ from: 'Calder', to: 'Northam', zones: 2, seats: 40 }, { from: 'Northam', to: 'Lakeside', zones: 5, seats: 30 }]

/** A timetable service that gives these answers, one after the other. The last one stays. */
async function service(t, answers, options) {
  let asked = 0
  const app = t.express()
  app.get('/', (req, res) => {
    const answer = answers[Math.min(asked++, answers.length - 1)]
    if (answer === 'nothing') return
    if (typeof answer === 'number') return res.status(answer).json({ error: 'sorry' })
    if (typeof answer === 'string') return res.send(answer)
    res.json(answer)
  })
  const { Timetable } = t.load('timetable.js')
  if (typeof Timetable !== 'function') throw new Error('timetable.js should export the class: module.exports = { Timetable }')
  const timetable = new Timetable({ url: await t.serve(app), pause: 5, limit: 80, ...options })
  const retries = []
  if (typeof timetable.on !== 'function') throw new Error('Timetable should be an EventEmitter: class Timetable extends EventEmitter')
  timetable.on('retry', r => retries.push(r))
  const fails = async () => { try { await timetable.load() } catch (e) { return e } throw new Error('load() should throw an error here, but it didn’t') }
  return { timetable, retries, fails, count: () => asked }
}
const twice = [1, 2]

const build = {
  intro: 'The railway publishes its trips on an old server. Sometimes it’s asleep, sometimes it’s slow, and it calls things by strange names. Your ticket office needs those trips anyway.',
  steps: [
    'In `timetable.js`, write `class Timetable extends EventEmitter`. Its constructor takes `{ url, tries = 3, pause = 100, limit = 500 }`. Begin it with `super()`, which sets up the EventEmitter.',
    '`async load()` fetches `url` and returns the trips. The service sends rows like `{ "nr": 7, "dep_city": "Calder", "arr_city": "Northam", "zones": 2, "seats_total": 40, "running": true }`. Turn each into `{ from, to, zones, seats }`, and leave out the ones that aren’t running.',
    'Give up on a try after `limit` milliseconds. When a try fails, wait and try again, at most `tries` times in all. The pause starts at `pause` and doubles.',
    'Before each new try, emit `retry` with `{ attempt, reason }`: the number of the try that failed, and the message of its error.',
    'A status from 400 to 499 means that you asked wrongly, so asking again is no use: give up at once.',
    'When it’s over, throw an error that starts with `The timetable is not available`, with the last error as its `cause`.',
  ],
  adds: { 'timetable.js': 'const EventEmitter = require(\'node:events\')\nconst { setTimeout: sleep } = require(\'node:timers/promises\')\n\nclass Timetable extends EventEmitter {\n\n}\n\nmodule.exports = { Timetable }\n' },
  solution: { ...m1.build.solution, 'timetable.js': timetable },
  checks: [
    ...works(
      check('It loads the trips, with better names', async t => { const s = await service(t, [ROWS]); t.assert.equal(await s.timetable.load(), TRIPS, 'the trips') }),
      check('It tries again when the service fails', async t => { const s = await service(t, [503, 500, ROWS]); t.assert.equal(await s.timetable.load(), TRIPS, 'the trips'); t.assert.equal(s.count(), 3, 'the number of tries') }),
      check('It tells you about each new try', async t => { const s = await service(t, [503, 500, ROWS]); await s.timetable.load(); t.assert.equal(s.retries.map(r => r.attempt), twice, 'the "attempt" of each retry'); t.assert.ok(s.retries.every(r => typeof r.reason === 'string' && r.reason), 'Each retry needs a "reason": the message of the error') }),
      check('It gives up after the last try', async t => { const s = await service(t, [503], { tries: 4 }); const e = await s.fails(); t.assert.equal(s.count(), 4, 'the number of tries'); t.assert.ok(/^The timetable is not available/.test(e.message), `The error should start with “The timetable is not available”, but it says “${e.message}”`) }),
    ),
    ...careful(
      check('It never waits forever', async t => { const s = await service(t, ['nothing', ROWS]); const trips = await Promise.race([s.timetable.load(), t.wait(1000).then(() => 'still waiting')]); t.assert.equal(trips, TRIPS, 'what came back after a silent try') }),
      check('A 404 isn’t tried again', async t => { const s = await service(t, [404]); await s.fails(); t.assert.equal(s.count(), 1, 'the number of tries'); t.assert.equal(s.retries.length, 0, 'the number of retry events') }),
      check('An answer that isn’t JSON counts as a failure', async t => { const s = await service(t, ['<h1>Welcome</h1>', ROWS]); t.assert.equal(await s.timetable.load(), TRIPS, 'the trips') }),
      check('The first error isn’t lost', async t => { const s = await service(t, [500], { tries: 1 }); const e = await s.fails(); t.assert.ok(e.cause instanceof Error, 'Keep the last error: new Error(\'…\', { cause: err })') }),
      check('The pause doubles', async t => { const s = await service(t, [500, 500, ROWS], { pause: 40 }); const at = [performance.now()]; s.timetable.on('retry', () => at.push(performance.now())); await s.timetable.load(); const end = performance.now(); t.assert.ok(end - at[2] >= 76, `The second pause should be 80 milliseconds, but the last try came after ${Math.round(end - at[2])}`) }),
    ),
    ...tidy(
      ['Asking and trying again are separate', (code, files) => (files['timetable.js']?.match(/\basync\s+(function\s+)?#?\w+\s*\(/g) ?? []).length >= 2, 'Write one small method that asks once, and let `load` decide what happens when it fails.'],
      ['Renaming happens in one place', (code, files) => (files['timetable.js']?.match(/dep_city/g) ?? []).length === 1, 'Use `dep_city` only once, in a small function like `toTrip(row)`. The rest of your code should never see the old names.'],
      ['It awaits instead of chaining', (code, files) => !/\.then\(/.test(files['timetable.js'] ?? ''), 'Use `await` instead of `.then(…)`. It reads from top to bottom.'],
    ),
  ],
  hints: ['Take your `retry` from the lesson “Third time lucky” as the skeleton of `load`. The body of its `try` becomes `const rows = await this.ask()`.', '`ask()` fetches once and checks `response.ok`. For a status below 500, mark the error, for example with `err.final = true`, and look at that in `load`.', 'Names and filter together: `rows.filter(row => row.running).map(row => ({ from: row.dep_city, … }))`. The last error becomes `new Error(\'The timetable is not available: \' + err.message, { cause: err })`.'],
  takeaway: 'You now have what many real servers lack: a client that survives bad days on the other side. And the odd names stop at the door.',
}

const test = {
  questions: [
    ask('What does this print?', ['A promise', '`Kestrel`', '`undefined`', 'It crashes'], 'Without `await`, you hold the promise, not the train. That’s why nothing seems to be in it.', 'const train = findTrain(1) // async, gives "Kestrel"\nconsole.log(train)'),
    ask('Each call takes 100 milliseconds. How long does this take?', ['About 100 milliseconds', 'About 300 milliseconds', 'About 33 milliseconds', 'No time at all'], 'All three start before anyone waits, so they overlap.', 'await Promise.all([a(), b(), c()])'),
    ask('One of three promises in `Promise.all` fails. What happens?', ['`await` throws that error', 'You get the other two results', 'The failed one becomes `null`', 'It’s tried again'], '`Promise.all` is all or nothing. Give a call its own `.catch` if you can live without it.'),
    ask('Does `fetch` throw when the other server answers 500?', ['No, check `response.ok` yourself', 'Yes, always', 'Only for `POST`', 'Only when the body is empty'], '`fetch` throws when it gets no answer. A 500 is an answer.'),
    ask('Why double the pause between tries?', ['A struggling service gets time to recover', 'It makes the code faster', '`setTimeout` needs even numbers', 'So that nobody notices the error'], 'If thousands of clients keep hammering, a service that stumbled never gets up again.'),
    ask('Which call should you not simply repeat after a timeout?', ['Charging a credit card', 'Reading the timetable', 'Asking for the weather', 'Loading a picture'], 'A timeout only means that you didn’t hear back. The payment may well have gone through.'),
    ask('What does `finally` do?', ['It runs whether or not there was an error', 'It runs only after an error', 'It ends the program', 'It catches what `catch` missed'], 'That makes it the right place to close files and give back connections.'),
    ask('What does this print?', ['`one`, then `two`', '`two`, then `one`', 'Only `one`', 'Nothing'], '`emit` calls all listeners at once, in the order they were added.', 'bell.on(\'ring\', () => console.log(\'one\'))\nbell.on(\'ring\', () => console.log(\'two\'))\nbell.emit(\'ring\')'),
    ask('An `EventEmitter` emits `error`, and nobody listens for it. What happens?', ['The error is thrown', 'Nothing', 'It waits for a listener', 'It becomes a warning'], '`error` is special: if nobody listens, Node throws it, so that it can’t go unnoticed.'),
    ask('What’s wrong here?', ['The errors are hidden, and nobody will ever know', 'Nothing, it’s safe now', '`catch` needs a `finally`', '`save` can’t be awaited'], 'An empty `catch` is how bugs live for years. At least log it, or let it go up.', 'try {\n  await save(ticket)\n} catch {}'),
    ask('While one request awaits the database, what does Node do?', ['It handles other requests', 'It stands still', 'It starts a second program', 'It cancels the request after a second'], 'That’s the whole point of `await`: one thread can look after thousands of waiting requests.'),
  ],
  tasks: [
    {
      name: 'Who’s on duty', file: 'duty.js',
      task: 'Write `onDuty(ids, find)`. Look up all ids at the same time with `find(id)`, which returns a promise. Return the results in the same order, and simply leave out the ones that fail.',
      starter: 'async function onDuty(ids, find) {\n\n}\n\nmodule.exports = { onDuty }\n',
      solution: 'async function onDuty(ids, find) {\n  const found = await Promise.all(ids.map(id => find(id).catch(() => null)))\n  return found.filter(person => person !== null)\n}\n\nmodule.exports = { onDuty }\n',
      tests: [
        check('Everybody is found', async ({ exports, assert }) => assert.equal(await exports.onDuty([1, 2], async id => `person ${id}`), ['person 1', 'person 2'], 'the list')),
        check('Who can’t be found is left out', async ({ exports, assert }) => assert.equal(await exports.onDuty([1, 2, 3], async id => { if (id === 2) throw new Error('no such person'); return `person ${id}` }), ['person 1', 'person 3'], 'the list')),
        check('The lookups overlap, and the order stays', async ({ exports, assert, wait }) => { let now = 0, most = 0; const list = await exports.onDuty([30, 20, 10], async ms => { most = Math.max(most, ++now); await wait(ms); now--; return ms }); assert.equal(list, [30, 20, 10], 'the list'); assert.equal(most, 3, 'the number of lookups at the same time') }),
      ],
    },
    {
      name: 'One at a time', file: 'printer.js',
      task: 'The printer can only do one ticket at a time. Write `printAll(tickets, print)`: await `print(ticket)` for each one, in order. When one fails, go on with the next. Return `{ printed, failed }`, two numbers.',
      starter: 'async function printAll(tickets, print) {\n\n}\n\nmodule.exports = { printAll }\n',
      solution: 'async function printAll(tickets, print) {\n  let printed = 0\n  let failed = 0\n  for (const ticket of tickets) {\n    try {\n      await print(ticket)\n      printed++\n    } catch {\n      failed++\n    }\n  }\n  return { printed, failed }\n}\n\nmodule.exports = { printAll }\n',
      tests: [
        check('All tickets are printed in order', async ({ exports, assert, wait }) => { const seen = []; const r = await exports.printAll(['a', 'b', 'c'], async x => { await wait(x === 'a' ? 20 : 1); seen.push(x) }); assert.equal(seen, ['a', 'b', 'c'], 'the order'); assert.equal(r, { printed: 3, failed: 0 }, 'the result') }),
        check('Never two at once', async ({ exports, assert, wait }) => { let now = 0, most = 0; await exports.printAll([1, 2, 3], async () => { most = Math.max(most, ++now); await wait(5); now-- }); assert.equal(most, 1, 'the number of tickets in the printer') }),
        check('A paper jam doesn’t stop the rest', async ({ exports, assert }) => assert.equal(await exports.printAll([1, 2, 3], async n => { if (n === 1) throw new Error('jam') }), { printed: 2, failed: 1 }, 'the result')),
      ],
    },
    {
      name: 'The lift', file: 'lift.js',
      task: 'Write a class `Lift` that extends `EventEmitter`. A new lift is at `floor` 0. `goTo(floor)` emits `arrived` with the new floor, after setting `this.floor`. If it’s already there, nothing is emitted.',
      starter: 'const EventEmitter = require(\'node:events\')\n\nclass Lift {\n\n}\n\nmodule.exports = { Lift }\n',
      solution: 'const EventEmitter = require(\'node:events\')\n\nclass Lift extends EventEmitter {\n  constructor() {\n    super()\n    this.floor = 0\n  }\n\n  goTo(floor) {\n    if (floor === this.floor) return\n    this.floor = floor\n    this.emit(\'arrived\', floor)\n  }\n}\n\nmodule.exports = { Lift }\n',
      tests: [
        check('It starts on the ground floor', ({ exports, assert }) => assert.equal(new exports.Lift().floor, 0, 'the floor')),
        check('It announces where it stops', ({ exports, assert }) => { const lift = new exports.Lift(); const seen = []; lift.on('arrived', f => seen.push([f, lift.floor])); lift.goTo(3); lift.goTo(1); assert.equal(seen, [[3, 3], [1, 1]], 'the event and the floor') }),
        check('Going nowhere is silent', ({ exports, assert }) => { const lift = new exports.Lift(); let n = 0; lift.on('arrived', () => n++); lift.goTo(0); lift.goTo(2); lift.goTo(2); assert.equal(n, 1, 'the number of events') }),
      ],
    },
    {
      name: 'Wait for the signal', file: 'signal.js',
      task: 'Write `waitForGreen(look, tries, pause)`. `await look()` gives `\'red\'` or `\'green\'`. Look again every `pause` milliseconds, at most `tries` times. Return `true` as soon as it’s green, and `false` if it never is.',
      starter: 'const { setTimeout: sleep } = require(\'node:timers/promises\')\n\nasync function waitForGreen(look, tries, pause) {\n\n}\n\nmodule.exports = { waitForGreen }\n',
      solution: 'const { setTimeout: sleep } = require(\'node:timers/promises\')\n\nasync function waitForGreen(look, tries, pause) {\n  for (let i = 1; i <= tries; i++) {\n    if (await look() === \'green\') return true\n    if (i < tries) await sleep(pause)\n  }\n  return false\n}\n\nmodule.exports = { waitForGreen }\n',
      tests: [
        check('Green at once', async ({ exports, assert }) => { let n = 0; assert.equal(await exports.waitForGreen(async () => { n++; return 'green' }, 5, 1), true, 'the answer'); assert.equal(n, 1, 'the number of looks') }),
        check('Green the third time', async ({ exports, assert }) => { let n = 0; assert.equal(await exports.waitForGreen(async () => (++n === 3 ? 'green' : 'red'), 5, 1), true, 'the answer'); assert.equal(n, 3, 'the number of looks') }),
        check('Never green', async ({ exports, assert }) => { let n = 0; assert.equal(await exports.waitForGreen(async () => { n++; return 'red' }, 4, 1), false, 'the answer'); assert.equal(n, 4, 'the number of looks') }),
        check('It pauses between looks', async ({ exports, assert }) => { const at = []; await exports.waitForGreen(async () => { at.push(performance.now()); return 'red' }, 2, 40); assert.ok(at[1] - at[0] >= 36, 'Wait `pause` milliseconds before you look again') }),
      ],
    },
  ],
}

export default { lessons, build, test }
