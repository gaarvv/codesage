// The build of module 13: an API gateway, after the model of Spring Cloud Gateway and Envoy. The checks start only the
// board itself. What the offices behind it answer, and when they don't, is up to them.
import { careful, step, telling, tidy, works } from '../../../checks.js'
import { among, askedOnly, file } from '../parts.js'
import { catches, passes } from '../trust.js'
import { HOME, NOTES } from './home.js'
import { COPIES, GIVEN, SECRET, SOLUTION, START } from './java.js'
import page from './page.js'

const KEY = { 'X-Board-Key': SECRET }
/** An office that answers whatever comes, and says who it is. */
const office = (name, more) => ({ 'GET /echo': name, 'POST /echo': name, 'PUT /echo': ({ body }) => `${name}: ${body}`, 'DELETE /echo': name, 'GET /trains/:train': ({ params }) => ({ train: params.train, free: 14 }), 'POST /trains/:train/bookings': ({ params }) => ({ status: 201, body: { booking: `${name}-1`, train: params.train } }), ...more })
const FARES = office('fares', {
  'GET /prices/:train': ({ params }) => (params.train === 'NL99' ? { status: 404, body: { detail: 'No train is called NL99' } } : { train: params.train, cents: 7900, currency: 'EUR' }),
  'POST /quotes': ({ body }) => ({ status: 201, body: { ...body, cents: 8100 } }),
})
const ONE = { fares: FARES }
const THREE = { 'berths-1': office('berths-1'), 'berths-2': office('berths-2'), 'berths-3': office('berths-3') }
const TWO = { 'berths-1': THREE['berths-1'], 'berths-2': THREE['berths-2'] }

/** What an office tells the board about itself. In a check, somebody else says it for them. */
const beat = async (t, name, more) => (await t.http('POST', '/lines', { headers: KEY, body: { office: name.split('-')[0], name, url: t.address(name), version: 1, ...more } })).status
/** These offices announce themselves. `name:2` is one with version 2. */
const here = (...names) => async t => {
  for (const which of names) {
    const [name, version = 1] = which.split(':')
    const status = await beat(t, name, { version: Number(version) })
    if (status >= 300) return `${name} wanted to announce itself with the right key, but POST /lines answered ${status}.`
  }
}
const lineOf = r => r.headers['x-line']
/** Rings so many times, and gives the names of the lines that answered to `look`. */
const ring = (count, look, { path = '/call/berths/echo', headers = () => ({}), method = 'GET' } = {}) => async t => {
  const replies = []
  for (let i = 0; i < count; i++) replies.push(await t.http(method, path, { headers: headers(i) }))
  const bad = replies.find(r => r.status >= 400)
  return bad && !look.any ? `${method} ${path} should have worked all ${count} times, but one answer was ${bad.status}.` : look(replies.map(lineOf), t, replies)
}
const tally = lines => lines.reduce((all, l) => ({ ...all, [l]: (all[l] ?? 0) + 1 }), {})
const inWords = lines => Object.entries(tally(lines)).map(([l, n]) => `${l} ${n} times`).join(', ')
/** Two bookings, so that each line has a turn. Only berths-2 can take them. */
const BOOKED = [1, 2].map(() => ['POST /call/berths/trains/NL7/bookings', { status: 201, has: { booking: 'berths-2-1' } }])
/** Something that happens to the offices: [verb, name, …]. */
const does = (what, ...a) => async t => { await t[what](...a) }
/** So many calls that all have the same status, and whether each of them is quick. */
const calls = (count, status, { path = '/call/fares/echo', headers, within, method = 'GET' } = {}) => async t => {
  for (let i = 0; i < count; i++) {
    const r = await t.http(method, path, { headers })
    if (r.status !== status) return `${method} ${path} should answer ${status}, but answered ${r.status}.`
    if (within && r.ms > within) return `The answer took ${(r.ms / 1000).toFixed(1)} s. It should be there after ${within / 1000} s at the latest.`
  }
}
/** Which headers `who` was sent with its last call, each as text, a pattern, or null for none. */
const sent = (who, wanted) => t => {
  const got = t.calls(who).at(-1)?.headers
  if (!got) return `${who} wasn’t asked at all.`
  return unlike(got, wanted, `${who} was sent`)
}
const unlike = (got, wanted, whose) => {
  for (const [name, want] of Object.entries(wanted)) {
    const has = got[name.toLowerCase()]
    if (want === null ? has !== undefined : want instanceof RegExp ? !want.test(has ?? '') : has !== want) return `The header ${name} that ${whose} should ${want === null ? 'not be there' : want instanceof RegExp ? 'have a sensible value' : `be “${want}”`}, but it ${has === undefined ? 'is missing' : `is “${has}”`}.`
  }
  return undefined
}
const back = (headers, wanted) => ({ headers, that: r => unlike(r.headers, wanted, 'comes back') ?? null })
const refused = (status, look) => ({ status, that: ({ body, headers }) => (headers['x-line'] ? 'This answer comes from the board itself, so there should be no X-Line.' : typeof body?.detail === 'string' && (!look || look.test(body.detail)) ? null : 'The answer should say in `detail` what went wrong. `throw new Refused(status, why)` does that for you.') })
const again = { ...refused(503), that: r => (Number(r.headers['retry-after']) > 0 ? refused(503).that(r) : 'The answer should say in Retry-After when it makes sense to ask again. Refused can do that.') }
/** With each call that arrives at `who`, the next one comes, until so many are open at the same time. Then `last` is called. Whatever it asks after an `await` comes too late, when the others are through. */
const nested = (who, depth, one, last) => t => {
  const go = left => { t.during(who, () => (left > 1 ? go(left - 1) : last(t))); return one(t) }
  return go(depth)
}
/** Do the learner’s own tests notice this mistake in our fuse? */
const FUSE = 'board/Fuse.java'
const mistaken = (name, was, is) => catches(name, { [FUSE]: SOLUTION[FUSE].replace(was, is) }, { only: ['FuseTest'], right: { [FUSE]: SOLUTION[FUSE] } })
const board = (settings, ...a) => ({ ...among(...a), settings })

export default {
  services: ['board', 'fares', 'berths-1', 'berths-2', 'berths-3'],
  judged: ['board'], // The checks play the offices themselves.
  copies: COPIES,
  ports: { board: 8080, fares: 8081, berths: 8082 }, // at home
  finds: { board: ['berths'] }, // Their addresses stand in no setting. They announce themselves.
  murmurs: /^(POST|DELETE) \/lines|^GET \/offices$/, // The offices and the page say it every two seconds. Nobody wants to see that in the drawing.
  looks: /^GET \/offices/, // Everything else that the page asks belongs to a click.
  page,
  intro: 'Behind a big website, there are often hundreds of services: one knows the prices, one the seats, one the parcels. The app on your phone knows none of them. It knows a single address, and behind that stands a **gateway**, which passes each call on to the right place. Netflix and Zalando have built their own, and now you do, too. It’s called Switchboard, after the wooden wall with brass jacks on which people used to plug calls together by hand. And then the offices behind it begin to misbehave. One hangs up in the middle of a sentence. One takes its time. One comes in three copies, and the third has a brand-new program that nobody quite trusts yet. And the caller? **Shouldn’t notice any of it.** The offices and the page are there. You write the board.',
  steps: [
    '**Put them through.** `/call/fares/prices/NL7` becomes `/prices/NL7` at the office `fares`, with the same method, the same words behind the question mark, and the same body. Whatever comes back goes to the caller as it is: the status, the body, and even a “no”. If there’s no such office, it’s a 404 from the board. If nobody picks up, it’s a 502. And if the office says “we’ve moved, ask over there”, the caller hears that, and decides for themselves.',
    '**The envelope.** So far, only one header goes along. From now on, it’s all of them, but not those that are only about this one cable: `Connection`, `Keep-Alive`, `TE`, `Transfer-Encoding`, `Proxy-Authorization` and a few more, and whatever else `Connection` names. In return, the board writes down what the office can’t see any more: `X-Forwarded-For` says who has called, and `X-Forwarded-Proto`, `-Host` and `-Prefix` say where. If the caller has written such things themselves, they go into the bin. And each call has a number, `X-Request-Id`, for the office and for the caller. If the caller brings a sensible one, it’s kept.',
    '**Patience has an end.** Nobody waits longer than a second for an answer, and half a second until somebody picks up. If an office takes longer to answer, it’s 504. If it hangs up in the middle of the sentence, or doesn’t pick up at all, it’s 502. And if somebody wants to push more than `board.max-body` bytes through the cable, it’s 413, before the office has even heard of it.',
    '**Who’s there?** Offices come and go, and nobody wants to write down their addresses by hand. So they announce themselves: each of them calls the board every two seconds. Your `Registry` remembers when it last heard from whom. After six seconds of silence, a line is gone, and after a goodbye, at once. If we know an office, but nobody is there right now, the caller gets a 503. And only whoever knows the key may announce anything.',
    '**Share the work.** `Operator.pick` gives the call to the line with the fewest open calls, and if several have equally few, they take turns. The header `X-Line` tells who has answered. If a line fails, another one gets a chance, but never more than two for one call. And careful: what if the office did its work, and only the answer got lost? You can ask for a price twice. A booking that’s asked for twice is two bookings. But if nobody has picked up, nobody has heard it, and then even a booking may go to another line.',
    '**A fuse for each line.** A line that fails three times in a row is out for five seconds. Nobody gets through to it, the caller hears 503 at once, and the office has some peace. Then a single call may try. If that works, everything is as before, and if not, it’s five more seconds. No answer counts as a failure, and so do 502, 503 and 504. A 500 doesn’t: it says something about the question, and not about the line. In `FuseTest`, you write the tests for it. Afterwards, we put five mistakes into a fuse, and your tests should notice each of them.',
    '**Nobody gets everything.** There are two limits. Each caller has a bucket with `board.burst` tokens, and `board.rate` of them grow back each second. If it’s empty, the answer is 429, and `Retry-After` says when to come back. And each office has `board.at-once` places: if the fares office gets slow, its calls pile up, and one day, they’d have used up everything that the board has, also for the berths. So whoever finds no free place hears 503 at once.',
    '**The canary.** Miners used to take a small bird down with them. It noticed bad air before they did. `berths-3` has a new program, version 2, and before everybody gets it, a few passengers try it: after `PUT /offices/berths/canary` with `{"percent": 10}`, it’s ten in a hundred. Who they are stands in `X-Passenger`, or else it’s the caller. The same passenger always gets the same version, and with more percent, nobody loses it again. If none of the lines that they belong to is free, the others help out.',
  ],
  tips: [
    '`registry.lines(office)` has the address. `request.getRequestURI()` is the path exactly as it came in, with every `%20`, so cut off the beginning, and hang `getQueryString()` behind it. Then give it to the client as `URI.create(…)`: a `String` would be encoded once more, and `%20` would become `%2520`. `client.method(method).uri(uri).headers(h -> h.addAll(out)).exchange((sent, answer) -> …)` gives you every answer. `retrieve()` would throw at a 404. The body is a `byte[]` on both ways, from `request.getInputStream().readAllBytes()` and `answer.getBody().readAllBytes()`. And in `application.properties`, `spring.http.clients.redirects=dont-follow` stops the client from running after every `Location`.',
    '`headers.forEach((name, values) -> …)` goes through all of them. An `HttpHeaders` doesn’t mind `TE` or `te`, but your `Set.contains` does, so compare in small letters. `add` puts one more beside the others, and `set` replaces them: with two cookies, that’s the difference between two and one. And `Connection: X-Hop` means that `X-Hop` stays here as well. The way back needs the same rules. A sensible number fits `[A-Za-z0-9-]{1,64}`, and otherwise you make up one with `UUID.randomUUID()`. This isn’t pedantry: with a line break in it, a stranger could write lines into your log.',
    '`spring.http.clients.read-timeout=1s`, and a `connect-timeout` as well. Everything that goes wrong on the way is a `ResourceAccessException`, and `getCause()` knows what it was. A `ConnectException`: the program isn’t running. An `HttpConnectTimeoutException`: the whole computer is gone, and can’t even say that nobody’s there. An `HttpTimeoutException`: the answer takes too long. The second is also a kind of the third, so ask for it first. For the size, `request.getInputStream().readNBytes(max + 1)` reads one byte more than allowed. If you get it, that’s too much, and you never had more than that in your memory. Don’t trust `Content-Length`: it can be missing, and it can lie.',
    '`Reception` takes the calls, and asks your `Registry`. Keep a small `record Heard(Line line, Instant at)` for each name, in a `ConcurrentHashMap`. You don’t need a timer that sweeps up: whenever somebody asks for `lines`, compare with `clock.instant()`. Whoever may announce an office gets all of its calls. That’s why there’s a key, compared with `MessageDigest.isEqual`, and why you look at the address, too: `http://berths-1:8080`, and nothing behind it. Otherwise 400.',
    'Count the open calls in a map from `Line` to `AtomicInteger`: up in `pick`, down in `done`. So `done` belongs into a `finally`. For the turns, `Collections.rotate(lines, -turn)`, and then `sort` by open calls: Java’s `sort` leaves those that are equal in their order. In the switchboard, go round in a loop with a `Set<Line> tried`. When to ask again? If nobody picked up, always, as nobody has heard the question. Otherwise only for the methods that do no harm the second time (`GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE`), or if there’s an `Idempotency-Key`.',
    'You know it from the soup in this module, only in pieces: `enter` before the call, `worked` or `failed` after it. All of them are `synchronized`, and the call itself never is. In `pick`, ask `fuse(line).enter()` only when you’re about to take that line: whoever hears yes after the rest is the one who tries. And a call that began long ago can still end while the fuse is out. That doesn’t count, neither way. In your tests, `clock.turn(Duration.ofSeconds(5))` is five seconds without waiting.',
    'You’ve built the bucket before, in Sluice: how many tokens there were, and when that was. The rest is arithmetic. One per caller, in a `ConcurrentHashMap` with `computeIfAbsent`. `callers.nameOf(request)` says who it is. For the places, Java has the `Semaphore`: `tryAcquire()` says yes or no, and never waits. Give it back in a `finally`, but only if you’ve got one. And ask in this order: first the bucket, then whether the office exists, then the body, and the place at the very end.',
    'Make a number between 0 and 99 out of the office and the name of the passenger. Whoever is below the percentage gets the new one. Then nobody drops out when it grows. `hashCode()` is a start, but for `p-1` and `p-2`, it’s almost the same. So multiply it by a big odd number, and take the upper bits: `(hash * 0x9E3779B1 >>> 16) % 100`. And beware of `Math.abs`: there’s one `int` for which it’s still negative. In `order`, put the lines of “their” version first, and the others behind. `pick` goes through them in this order, so the others help out by themselves.',
  ],
  given: GIVEN,
  before: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        among('A call goes through', ONE, [['GET /call/fares/prices/NL7', { body: { train: 'NL7', cents: 7900, currency: 'EUR' } }], askedOnly('fares', 1, 'GET /prices/NL7')]),
        among('Whatever comes behind the question mark goes along', ONE, [['GET /call/fares/echo?from=Calder&to=Rye%20Bay&max=50', { body: 'fares' }], askedOnly('fares', 1, 'GET /echo?from=Calder&to=Rye%20Bay&max=50')]),
        among('Somebody sends something', ONE, [['POST /call/fares/quotes', { send: { train: 'NL7', guests: 2 }, status: 201, body: { train: 'NL7', guests: 2, cents: 8100 } }], ['DELETE /call/fares/echo', { body: 'fares' }]]),
      ),
      ...careful(
        among('If the office says no, the caller hears that no', ONE, [['GET /call/fares/prices/NL99', { status: 404, body: { detail: 'No train is called NL99' } }]]),
        among('An office that doesn’t exist', ONE, [['GET /call/moon/echo', refused(404, /moon/)]]),
        among('Nobody picks up', ONE, [does('stop', 'fares'), ['GET /call/fares/echo', refused(502)]]),
        among('Blanks and foreign letters', ONE, [['GET /call/fares/prices/Caf%C3%A9%20Express', { has: { train: 'Café Express' } }], askedOnly('fares', 1, 'GET /prices/Caf%C3%A9%20Express')]),
        telling('The office has moved, and says where to: 302, with a `Location`.', among('Being sent somewhere else is up to the caller', { fares: office('fares', { 'GET /old': { status: 302, headers: { location: '/echo' } } }) }, [['GET /call/fares/old', { status: 302, that: r => (r.headers.location === '/echo' ? null : 'The header Location should come back as well') }], askedOnly('fares', 1)])),
      ),
    ),
    ...step(2,
      ...works(
        among('What the caller has written arrives', ONE, [['GET /call/fares/echo', { headers: { 'Accept-Language': 'de', Authorization: 'Bearer abc', 'X-Coupon': 'spring' } }], sent('fares', { 'Accept-Language': 'de', Authorization: 'Bearer abc', 'X-Coupon': 'spring' })]),
        among('The office learns who’s behind the board', ONE, [['GET /call/fares/echo', {}], sent('fares', { 'X-Forwarded-For': /^(127\.0\.0\.1|0:0:0:0:0:0:0:1)$/, 'X-Forwarded-Proto': 'http', 'X-Forwarded-Host': /./, 'X-Forwarded-Prefix': '/call/fares' })]),
        among('Each call has a number', ONE, [['GET /call/fares/echo', back({ 'X-Request-Id': 'ida-7' }, { 'X-Request-Id': 'ida-7' })], sent('fares', { 'X-Request-Id': 'ida-7' }), ['GET /call/fares/echo', back({}, { 'X-Request-Id': /^[A-Za-z0-9-]{8,64}$/ })], sent('fares', { 'X-Request-Id': /^[A-Za-z0-9-]{8,64}$/ })]),
        among('What the office has written comes back', { fares: office('fares', { 'GET /map': { status: 200, body: { map: 1 }, headers: { 'cache-control': 'max-age=60', etag: '"v7"', 'x-pages': '3' } } }) }, [['GET /call/fares/map', back({}, { 'Cache-Control': 'max-age=60', ETag: '"v7"', 'X-Pages': '3' })]]),
      ),
      ...careful(
        among('What’s about this one cable stays here', { fares: office('fares', { 'GET /map': { status: 200, body: { map: 1 }, headers: { 'proxy-authenticate': 'Basic', 'x-pages': '3' } } }) }, [['GET /call/fares/map', back({ TE: 'trailers', 'Proxy-Authorization': 'Basic c2VjcmV0' }, { 'Proxy-Authenticate': null, 'X-Pages': '3' })], sent('fares', { TE: null, 'Proxy-Authorization': null })]),
        telling('A caller sends `Connection: close, X-Hop`, and also `X-Hop` and `X-Coupon`.', among('What Connection names stays here, too', ONE, [['GET /call/fares/echo', { headers: { Connection: 'close, X-Hop', 'X-Hop': '1', 'X-Coupon': 'spring' } }], sent('fares', { 'X-Hop': null, 'X-Coupon': 'spring' })])),
        telling('A caller says that they come from 10.0.0.1, and that they’re the boss.', among('Nobody can pretend to be somebody else', ONE, [['GET /call/fares/echo', { headers: { 'X-Forwarded-For': '10.0.0.1', 'x-FORWARDED-User': 'boss', Forwarded: 'for=10.0.0.1' } }], sent('fares', { 'X-Forwarded-For': /^(127\.0\.0\.1|0:0:0:0:0:0:0:1)$/, 'X-Forwarded-User': null, Forwarded: null })])),
        among('A number that isn’t one', ONE, [['GET /call/fares/echo', { headers: { 'X-Request-Id': `7${' bottles'.repeat(20)}` } }], sent('fares', { 'X-Request-Id': /^[A-Za-z0-9-]{8,64}$/ })]),
        among('Two cookies stay two cookies', { fares: office('fares', { 'GET /login': { status: 200, body: 'hello', headers: { 'set-cookie': ['a=1', 'b=2'] } } }) }, [['GET /call/fares/login', { that: r => (/^a=1[\n|]b=2$/.test([r.headers['set-cookie']].flat().join('|')) ? null : `There should be the cookies a=1 and b=2, but what came is ${JSON.stringify(r.headers['set-cookie'] ?? null)}`) }]]),
      ),
    ),
    ...step(3,
      ...works(
        telling('The office takes the call, and then nothing happens for five seconds.', among('Nobody waits longer than a second', ONE, [does('slow', 'fares', 5000), ['GET /call/fares/echo', { ...refused(504), that: r => (r.ms > 2500 ? `The answer took ${(r.ms / 1000).toFixed(1)} s` : refused(504).that(r)) }]])),
        among('A body that’s too big', ONE, [['POST /call/fares/quotes', { ...refused(413), headers: { 'content-type': 'text/plain' }, send: 'x'.repeat(65537) }], askedOnly('fares', 0)]),
      ),
      ...careful(
        among('A bit slow is still all right', ONE, [does('slow', 'fares', 400), ['GET /call/fares/echo', { body: 'fares' }]]),
        telling('It’s 502 and not 504: they didn’t take too long, they were cut off.', among('Hung up in the middle of the sentence', ONE, [does('lose', 'fares', 9), ['POST /call/fares/echo', refused(502)]])),
        telling('The computer of the fares office has lost its power. Whoever knocks there hears nothing at all.', among('Nobody waits a whole second in front of a dark window', ONE, [does('unplug', 'fares'), ['GET /call/fares/echo', { ...refused(502), that: r => (r.ms > 900 ? `The answer took ${(r.ms / 1000).toFixed(1)} s. After half a second, it’s clear that nobody will pick up. A connect-timeout does that.` : refused(502).that(r)) }]])),
        among('Exactly as much as allowed', ONE, [['POST /call/fares/echo', { headers: { 'content-type': 'text/plain' }, send: 'x'.repeat(65536), body: 'fares' }], t => (t.calls('fares')[0].body.length === 65536 ? undefined : 'Not all of it has arrived.')]),
        among('Answers may be long', { fares: office('fares', { 'GET /book': 'y'.repeat(200_000) }) }, [['GET /call/fares/book', { that: r => (r.body?.length === 200_000 ? null : `The answer has 200,000 letters, but only ${r.body?.length ?? 0} came back.`) }]]),
      ),
    ),
    ...step(4,
      ...works(
        among('An office announces itself', TWO, [['GET /call/berths/trains/NL7', { status: 404 }], here('berths-1'), ['GET /call/berths/trains/NL7', { body: { train: 'NL7', free: 14 } }], ['GET /offices', { that: ({ body }) => (body.berths?.map(l => l.name).join() === 'berths-1' ? null : `GET /offices should show the line berths-1, but it shows ${JSON.stringify(body)}`) }]]),
        telling('One heartbeat, and then silence.', { ...among('Whoever falls silent is gone', TWO, [here('berths-1'), t => t.forward(5000), ['GET /call/berths/echo', { body: 'berths-1' }], t => t.forward(2000), ['GET /call/berths/echo', again]]), hereOnly: true }),
        among('Whoever says goodbye is gone at once', TWO, [here('berths-1'), ['DELETE /lines/berths-1', { headers: KEY, status: 204 }], ['GET /call/berths/echo', again], askedOnly('berths-1', 0)]),
        { ...telling('Now with the real offices. Each of them calls the board every two seconds.', { name: 'The real ones do it by themselves', run: async t => { await t.forward(2500); const { body } = await t.http('GET', '/offices'); const names = body.berths?.map(l => l.name).join() ; if (names !== 'berths-1,berths-2,berths-3') throw new Error(`berths-1, berths-2 and berths-3 should have announced themselves, but the board knows ${names || 'none of them'}.`) } }), everybody: true, hereOnly: true },
      ),
      ...careful(
        among('Not without the key', TWO, [...[undefined, 'wrong', `${SECRET}!`].map(key => async t => { const { status } = await t.http('POST', '/lines', { headers: key ? { 'X-Board-Key': key } : {}, body: { office: 'berths', name: 'berths-1', url: t.address('berths-1'), version: 1 } }); return status === 403 ? undefined : `Somebody has ${key ? 'the wrong key' : 'no key'}, and still, the answer was ${status} and not 403.` }), here('berths-2'), ['DELETE /lines/berths-2', { status: 403 }], ['GET /call/berths/echo', { body: 'berths-2' }]]),
        { ...among('Whoever keeps calling stays', TWO, [here('berths-1'), ...[1, 2, 3].flatMap(() => [t => t.forward(4000), here('berths-1')]), t => t.forward(4000), ['GET /call/berths/echo', { body: 'berths-1' }]]), hereOnly: true },
        { ...among('The one from the settings doesn’t need to call', ONE, [t => t.forward(3600_000), ['GET /call/fares/echo', { body: 'fares' }]]), hereOnly: true },
        among('Moved, with the same name', TWO, [here('berths-1'), async t => { await beat(t, 'berths-1', { url: t.address('berths-2') }) }, ring(3, lines => (lines.every(l => l === 'berths-1' || l === undefined) ? undefined : 'There should be a single line with the name berths-1')), askedOnly('berths-1', 0), askedOnly('berths-2', 3)]),
        among('Not everything is an address', TWO, [async t => { for (const more of [{ url: 'file:///etc/passwd' }, { url: 'berths-1' }, { url: '' }, { url: null }, { name: '' }, { office: ' ' }]) { const status = await beat(t, 'berths-1', more); if (status !== 400) return `Somebody announced an office with ${JSON.stringify(more)}. That makes no sense, so the answer should be 400, but it was ${status}.` } }]),
      ),
    ),
    ...step(5,
      ...works(
        among('Everybody gets a turn', THREE, [here('berths-1', 'berths-2', 'berths-3'), ring(9, lines => (lines.includes(undefined) ? 'The header X-Line should say which line has answered' : Object.values(tally(lines)).join() === '3,3,3' ? undefined : `Of nine calls, each of the three should get three, but it was: ${inWords(lines)}.`))]),
        telling('`berths-1` is dead, but the board hasn’t noticed yet.', among('If one doesn’t pick up, somebody else does', TWO, [here('berths-1', 'berths-2'), does('stop', 'berths-1'), ring(4, lines => (lines.every(l => l === 'berths-2') ? undefined : `berths-2 should have answered each time, but it was: ${inWords(lines)}`)), async t => { const r = await t.http('POST', '/call/berths/echo'); return r.status === 200 ? undefined : `When nobody picks up, nobody has heard the question. So even a POST may go to the next one, but the answer was ${r.status}.` }])),
        telling('`berths-1` is still busy with the first call when two more come in.', among('Whoever is less busy goes first', TWO, [here('berths-1', 'berths-2'), async t => { const others = t.during('berths-1', () => t.http('GET', '/call/berths/echo'), () => t.http('GET', '/call/berths/echo')); await t.http('GET', '/call/berths/echo'); await t.http('GET', '/call/berths/echo'); const lines = others.map(lineOf); return lines.join() === 'berths-2,berths-2' ? undefined : `berths-2 had nothing to do and should have got both calls, but it was: ${inWords(lines)}.` }])),
      ),
      ...careful(
        telling('The booking is made, but the line breaks before the answer is here. If the board asks again, there are two bookings.', among('A booking isn’t made twice', TWO, [here('berths-1', 'berths-2'), does('lose', 'berths-1', 9), does('lose', 'berths-2', 9), ['POST /call/berths/trains/NL7/bookings', refused(502)], t => { const n = ['berths-1', 'berths-2'].flatMap(x => t.calls(x, 'POST')).length; return n === 1 ? undefined : `The offices were asked to book ${n} times.` }])),
        telling('`berths-1` is dead, and two bookings come in, without a key.', among('Nobody has heard it, so even a booking may go on', TWO, [here('berths-1', 'berths-2'), does('stop', 'berths-1'), ...BOOKED])),
        telling('The computer of `berths-1` has lost its power, and two bookings come in, without a key.', among('No power is the same as nobody there', TWO, [here('berths-1', 'berths-2'), does('unplug', 'berths-1'), ...BOOKED])),
        among('With a key, it may be asked again', TWO, [here('berths-1', 'berths-2'), does('lose', 'berths-1', 1), ['POST /call/berths/trains/NL7/bookings', { headers: { 'Idempotency-Key': 'ida-7' }, status: 201 }], t => { const keys = ['berths-1', 'berths-2'].flatMap(x => t.calls(x, 'POST')).map(c => c.headers['idempotency-key']); return keys.join() === 'ida-7,ida-7' ? undefined : `There should be two tries, both with the key ida-7, but there was: ${keys.join(', ') || 'none'}.` }]),
        among('Two tries, and no storm', THREE, [here('berths-1', 'berths-2', 'berths-3'), ...['berths-1', 'berths-2', 'berths-3'].map(n => does('lose', n, 9)), ['GET /call/berths/echo', refused(502)], t => { const n = Object.keys(THREE).flatMap(x => t.calls(x)).length; return n === 2 ? undefined : `For one call, the offices were asked ${n} times. There should be two tries at most, and to two different lines.` }]),
        among('The second one gets the whole question', TWO, [here('berths-1', 'berths-2'), does('lose', 'berths-1', 1), ['PUT /call/berths/echo', { headers: { 'content-type': 'text/plain' }, send: 'a window, please', that: r => (/: a window, please$/.test(r.body) ? null : `The office should have been sent the text again, but it answered ${JSON.stringify(r.body)}`) }], ['PUT /call/berths/echo', { headers: { 'content-type': 'text/plain' }, send: 'a window, please', status: 200 }]]),
        telling('A call to the fares, a call to the berths, and so on.', among('Two offices don’t get in each other’s way', { ...TWO, ...ONE }, [here('berths-1', 'berths-2'), async t => { const lines = []; for (let i = 0; i < 6; i++) { lines.push(lineOf(await t.http('GET', '/call/berths/echo'))); await t.http('GET', '/call/fares/echo') } return Object.values(tally(lines)).join() === '3,3' ? undefined : `Of six calls to the berths, each line should get three, but it was: ${inWords(lines)}.` }])),
      ),
    ),
    ...step(6,
      ...works(
        among('Three times in a row, and the line is out', ONE, [does('lose', 'fares', 3), calls(3, 502), calls(5, 503, { within: 100 }), askedOnly('fares', 3), ['GET /call/fares/echo', again], ['GET /offices', { that: ({ body }) => (body.fares?.[0]?.fuse === 'OUT' ? null : 'GET /offices should show the fuse of fares as OUT. The operator has to keep one fuse for each line.') }]]),
        among('After a rest, one call may try', ONE, [does('lose', 'fares', 3), calls(3, 502), t => t.forward(5100), calls(4, 200), askedOnly('fares', 7)], { hereOnly: true }),
        passes('Your fuse passes your own tests', { only: ['FuseTest'] }),
      ),
      ...careful(
        telling('berths-1 always hangs up, and berths-2 is well.', among('The others don’t notice anything', TWO, [here('berths-1', 'berths-2'), does('lose', 'berths-1', 99), ring(12, () => undefined), askedOnly('berths-1', 3)])),
        among('Only in a row', ONE, [...[1, 2, 3].flatMap(() => [does('lose', 'fares', 2), calls(2, 502), calls(1, 200)]), calls(3, 200)]),
        telling('While the first call after the rest is still open, another one comes in.', { ...among('Only one of them tries', ONE, [does('lose', 'fares', 3), calls(3, 502), t => t.forward(5100), async t => { const [other] = [t.during('fares', () => t.http('GET', '/call/fares/echo'))]; const first = await t.http('GET', '/call/fares/echo'); return first.status !== 200 ? `The first one should get through, but got ${first.status}.` : other[0]?.status === 503 ? undefined : `The second one should hear 503 for now, but got ${other[0]?.status}.` }, calls(2, 200)]), hereOnly: true }),
        telling('A call is still open when three others fail. Then the answer to it comes after all, and it’s fine.', among('An old answer doesn’t let anybody in again', ONE, [async t => { const ask = () => t.http('GET', '/call/fares/echo'); t.during('fares', () => { t.lose('fares', 3); return Promise.all([ask(), ask(), ask()]) }); const old = await ask(); return old.status === 200 ? undefined : `The old call should still get its answer, but got ${old.status}.` }, calls(1, 503), askedOnly('fares', 4)])),
        { ...among('If it fails, the rest begins anew', ONE, [does('lose', 'fares', 4), calls(3, 502), t => t.forward(5100), calls(1, 502), calls(2, 503), t => t.forward(4000), calls(1, 503), t => t.forward(1200), calls(2, 200)]), hereOnly: true },
        telling('Somebody has asked a strange question five times, and the office stumbles over it: 500. And somebody looks for a train that doesn’t exist.', among('A strange question doesn’t put the line out', { fares: office('fares', { 'GET /strange': { status: 500, body: { detail: 'Oh no' } }, 'GET /none': { status: 404, body: { detail: 'Nothing here' } }, 'GET /closed': { status: 503, body: { detail: 'We’re counting the money' } } }) }, [calls(5, 500, { path: '/call/fares/strange' }), calls(5, 404, { path: '/call/fares/none' }), calls(1, 200), calls(3, 503, { path: '/call/fares/closed' }), async t => { const { status } = await t.http('GET', '/call/fares/echo'); return status === 503 ? undefined : `But if the office itself says 503 three times, that counts. The fourth call should get a 503 from the board, but got ${status}.` }])),
        mistaken('Your tests notice if it takes one failure too many', 'failures >= limit', 'failures > limit'),
        mistaken('They notice if old failures count for ever', '      failures = 0;\n', ''),
        mistaken('They notice if everybody may try at once', '      state = State.TRYING;\n', ''),
        mistaken('They notice if it’s never let in again', 'if (state == State.OUT && !clock', 'if (false && !clock'),
        mistaken('They notice if a failed try isn’t followed by a rest', 'state == State.TRYING || failures', 'failures - 9'),
      ),
    ),
    ...step(7,
      ...works(
        telling('Three calls in one go, and one more each second.', board({ 'board.rate': '1', 'board.burst': '3' }, 'Whoever wants too much has to wait', ONE, [calls(3, 200), ['GET /call/fares/echo', { ...refused(429), that: r => (r.headers['retry-after'] === '1' ? refused(429).that(r) : `Retry-After should be 1, as there’s a new token in a second. It’s ${r.headers['retry-after'] ?? 'missing'}.`) }], askedOnly('fares', 3), t => t.forward(1100), calls(1, 200), calls(1, 429)])),
        telling('Two people are waiting for the fares office. A third one wants to go there, and a fourth one to the berths.', board({ 'board.at-once': '2' }, 'One slow office doesn’t hold up the others', { ...ONE, ...TWO }, [here('berths-1'), async t => {
          let third, fourth
          await nested('fares', 2, x => x.http('GET', '/call/fares/echo'), async x => { [third, fourth] = await Promise.all(['fares', 'berths'].map(to => x.http('GET', `/call/${to}/echo`))) })(t)
          return third?.status !== 503 ? `With two calls open, the third one to the fares should hear 503 at once, but got ${third?.status}.` : third.ms > 200 ? `The third one should hear 503 at once, but it took ${(third.ms / 1000).toFixed(1)} s. Whoever waits takes up a place on the board.` : !(third.headers['retry-after'] > 0) ? 'The 503 should say in Retry-After when it makes sense to ask again.' : fourth?.status === 200 ? undefined : `The berths office has nothing to do, but the call there got ${fourth?.status}.`
        }])),
      ),
      ...careful(
        board({ 'board.rate': '1', 'board.burst': '2' }, 'The website doesn’t eat the calls of the phone app', ONE, [calls(2, 200, { headers: { 'X-Api-Key': 'k-website' } }), calls(1, 429, { headers: { 'X-Api-Key': 'k-website' } }), calls(2, 200, { headers: { 'X-Api-Key': 'k-phone' } })]),
        telling('Each call comes with another key, and nobody knows any of them.', board({ 'board.rate': '1', 'board.burst': '2' }, 'Making up new keys doesn’t help', ONE, [...['a', 'b'].map(k => calls(1, 200, { headers: { 'X-Api-Key': k } })), calls(1, 429, { headers: { 'X-Api-Key': 'c' } })])),
        board({ 'board.rate': '1', 'board.burst': '3' }, 'Nobody saves up for ever', ONE, [calls(3, 200), t => t.forward(3600_000), calls(3, 200), calls(1, 429)], { hereOnly: true }),
        telling('Whoever is turned away again and again still gets the next token.', board({ 'board.rate': '1', 'board.burst': '1' }, 'Knocking doesn’t cost anything', ONE, [calls(1, 200), ...[1, 2, 3, 4].flatMap(() => [t => t.forward(200), calls(1, 429)]), t => t.forward(250), calls(1, 200)], { hereOnly: true })),
        board({ 'board.at-once': '1', 'board.failures': '99' }, 'A place becomes free again, whatever happens', ONE, [does('lose', 'fares', 3), calls(3, 502), calls(2, 200)]),
      ),
    ),
    ...step(8,
      ...works(
        telling('`berths-3` has the new version. It’s there, and nobody has tried it yet.', among('A new version gets nobody at first', THREE, [here('berths-1', 'berths-3:2'), ring(12, lines => (lines.every(l => l === 'berths-1') ? undefined : `Nobody has opened the canary yet, so all calls belong to berths-1. But it was: ${inWords(lines)}.`), { headers: i => ({ 'X-Passenger': `p-${i}` }) })])),
        telling('300 passengers call, once each.', board({ 'board.burst': '1000' }, 'A quarter of the passengers try it', THREE, [here('berths-1', 'berths-3:2'), ['PUT /offices/berths/canary', { headers: KEY, send: { percent: 25 }, status: 204 }], ring(300, lines => { const n = tally(lines)['berths-3'] ?? 0; return n >= 45 && n <= 105 ? undefined : `With 25 percent, about 75 of 300 passengers should get the new version. It was ${n}.` }, { headers: i => ({ 'X-Passenger': `passenger-${i}` }) })])),
        telling('First with 20 percent, then with 60.', board({ 'board.burst': '1000' }, 'Whoever is in stays in', THREE, [here('berths-1', 'berths-3:2'), async t => {
          const newOnes = async percent => { await t.http('PUT', '/offices/berths/canary', { headers: KEY, body: { percent } }); const got = []; for (let i = 0; i < 60; i++) if (lineOf(await t.http('GET', '/call/berths/echo', { headers: { 'X-Passenger': `p-${i}` } })) === 'berths-3') got.push(i); return got }
          const [first, same, more] = [await newOnes(20), await newOnes(20), await newOnes(60)]
          return first.join() !== same.join() ? 'The same passengers got different versions when they called again. For them, the page would look different with each click.' : more.length <= first.length ? `With 60 percent, there should be more than with 20, but it was ${more.length} and ${first.length}.` : first.every(i => more.includes(i)) ? undefined : 'With more percent, somebody lost the new version again. Whoever is in should stay in.'
        }])),
      ),
      ...careful(
        among('All or nobody', THREE, [here('berths-1', 'berths-3:2'), ...[[100, 'berths-3'], [0, 'berths-1']].flatMap(([percent, who]) => [['PUT /offices/berths/canary', { headers: KEY, send: { percent }, status: 204 }], ring(20, lines => (lines.every(l => l === who) ? undefined : `With ${percent} percent, all calls belong to ${who}. But it was: ${inWords(lines)}.`), { headers: i => ({ 'X-Passenger': `p-${i}` }) })])]),
        telling('Everybody should get the new version, but it crashes.', among('If the new one falls over, the old one is still there', THREE, [here('berths-1', 'berths-3:2'), ['PUT /offices/berths/canary', { headers: KEY, send: { percent: 100 }, status: 204 }], does('stop', 'berths-3'), ring(6, lines => (lines.every(l => l === 'berths-1') ? undefined : `berths-1 should have helped out, but it was: ${inWords(lines)}`))])),
        among('When everybody has the new version', THREE, [here('berths-1:2', 'berths-2:2'), ring(8, lines => (Object.values(tally(lines)).join() === '4,4' ? undefined : `Both have the same version, so each should get four calls, but it was: ${inWords(lines)}.`))]),
        among('Not without the key, and not 101 percent', THREE, [here('berths-1', 'berths-3:2'), ['PUT /offices/berths/canary', { send: { percent: 100 }, status: 403 }], ...[-1, 101].map(percent => ['PUT /offices/berths/canary', { headers: KEY, send: { percent }, status: 400 }]), ['GET /offices/berths/canary', { body: { percent: 0 } }]]),
      ),
    ),
    ...tidy(
      ['Nobody waits inside a lock', (_, files) => !/synchronized[^{]*\{[^}]*\b(client|forward|exchange|retrieve|sleep)\b/.test(Object.values(files).join('\n')) && !/synchronized[^;{}]*\b(call|connect|forward)\s*\(/.test(files['board/Switchboard.java'] ?? ''), 'If a lock is held while an office thinks about its answer, all other callers wait behind it. Lock only for the moment in which you look at a state and change it.'],
      ['Shared lists are made for many threads', (_, files) => ['Registry', 'Operator', 'Limits', 'Canary'].every(n => !/private\s+(final\s+)?(Map|Set|List)<[^;=]*=\s*new\s+(HashMap|TreeMap|HashSet|TreeSet|ArrayList|LinkedHashMap)\b/.test(files[`board/${n}.java`] ?? '')), 'Two hundred threads use these classes at the same time, and a `HashMap` can’t stand that. Take a `ConcurrentHashMap`, and `ConcurrentHashMap.newKeySet()` for a set.'],
      ['Whoever counts is alone while counting', (_, files) => Object.values(files).every(code => !/\btokens?\b|\bclass\s+Fuse\s*\{/.test(code) || /\bsynchronized\b|\bnew\s+\w*Lock\b|\bAtomic|\.compute\s*\(/.test(code)), 'Look, count, write it down: with two threads at the same time, both see the last token, and both take it. Put `synchronized` in front of the methods of the bucket and the fuse, but never around the call itself.'],
      ['Only one clock', (_, files) => Object.entries(files).every(([name, code]) => name === 'board/FuseTest.java' || !/System\s*\.\s*(currentTimeMillis|nanoTime)|\bInstant\s*\.\s*now\s*\(\s*\)/.test(code)), 'Ask the `clock` that you were given. Otherwise, a test has to wait for real seconds.'],
      ['The key is compared without a hint', (_, files) => /MessageDigest\s*\.\s*isEqual/.test(files['board/Registry.java'] ?? ''), '`equals` stops at the first wrong letter, so the time that it takes gives something away. `MessageDigest.isEqual` always takes the same time.'],
      ['The names of the tests say what they’re about', (_, files) => !/void\s+test\d*\s*\(/.test(files['board/FuseTest.java'] ?? ''), 'When `test3` is red, nobody knows what’s broken. `restsForFiveSeconds` tells you before you’ve looked.'],
    ),
  ],
  hints: [
    'Is a check red that belongs to an earlier step? Begin with that one. In this project, each step stands on the shoulders of the last. In the open app, the drawing shows every call between the board and the offices, and `GET /offices` says what the board thinks of its lines.',
    'If the answers are right for one call, but not for many, look for what isn’t given back. Whoever takes a line, a place or a try has to return it, also when something goes wrong in between. So there’s a `try` right behind it, and a `finally`.',
    'If an office is asked too often or not often enough, go through a single call with your finger: which line does `pick` give, what comes back, who is told `done`, and does the loop go round again? In the `catch`, there are three cases: nobody picked up, it took too long, it was cut off. Only the first one is harmless for a booking.',
  ],
  takeaway: 'You’ve built what stands in front of almost every big system: one address for everybody, and behind it, offices that may come, go, fall over and be replaced in the middle of the day. The callers hear a clear answer within a second or so, whatever happens. And the whole module is in it: calls with patience, fuses, places for each neighbour, finding and choosing a service, safe repeats, versions side by side, and one number that goes through everything.',
  ideas: [
    '**Ask a second one, just in case.** Most calls take ten milliseconds, and one in a hundred takes a second. If a `GET` hasn’t been answered after 300 ms, send it to another line as well, and take whichever answer comes first. Google calls that a hedged request. How many more calls does it cost, and what do you do with the slower one?',
    '**Remember answers.** If an office says `Cache-Control: max-age=60`, the board could give the same answer for a minute, without asking anybody. But two people with different `Authorization` must never get each other’s. And what if a hundred of them ask while the first answer is still on its way?',
    '**Two calls in one.** The page wants to know the price and the free berths. Give it `/trip/NL7`, which asks both offices at the same time and sews one answer out of them. What does the traveller see if only one of the two picks up?',
    '**A canary that jumps back by itself.** Count how often the new version fails, and how often the old one does. If the new one is clearly worse, the board sets the percentage to 0, and writes a line in the log that wakes somebody up. How many calls do you need before you may say “clearly”?',
  ],
  interview: [
    ['What does an API gateway do, and what doesn’t belong into it?', 'It’s the one address for everybody outside: it finds the right service, checks who’s calling, sets limits, gives each call a number, and hides that a service has moved or been split. What doesn’t belong there is business logic. If the gateway knows how a price is made, every team has to change it, and it becomes the big program that you wanted to get rid of.'],
    ['What’s the difference between 502, 503 and 504?', '502: I asked somebody behind me, and got nothing sensible, for example because nobody picked up or the line broke. 503: right now, this can’t be done, come back later, and it’s nice to say when in `Retry-After`. 504: I asked, and it took too long. For whoever looks for the fault, these are three different places to look.'],
    ['When may a gateway send a call again?', 'If the connection was never made, always, as nobody has heard anything. If it broke or timed out, I don’t know whether the work was done. Then only for methods that are idempotent, such as GET, PUT and DELETE, or for a POST with an idempotency key. And with a limit: if every layer tries three times, three layers turn one click into 27 calls.'],
    ['You have a timeout. Why a circuit breaker as well?', 'The timeout protects a single call. But if the service is down, every caller still waits for the whole second, and my threads and connections wait with them. The breaker says no at once, and gives the service the peace that it needs to get up again. After a pause, a single call tests whether it’s back.'],
    ['Round robin, or the one with the fewest open calls?', 'Round robin is fine if all calls and all machines are alike. If one copy is slow, it still gets as many as the others, and they pile up there. With the fewest open calls, the slow one gets less by itself. The danger is a copy that fails quickly: it always looks free, and attracts everything. So it needs a fuse beside it.'],
    ['How does the gateway know where the services are?', 'They register, and send a heartbeat every few seconds. If it’s missing for a while, the line is gone. Consul and Eureka work like that. In Kubernetes, the platform does it: it knows which pods run, asks their readiness probe, and gives me one name for all of them. In both cases, the list is always a little out of date, so I still need the second try.'],
    ['One service gets slow. Why can that take down everything, and what do you do about it?', 'Its calls pile up in the gateway, each with a thread, a connection and memory. At some point, there’s nothing left for the calls to healthy services. So each service gets a limited number of places, and whoever finds none is turned away at once. That’s a bulkhead, as in a ship: one chamber may fill up, and it still swims. With virtual threads, threads are cheap, but connections and memory still aren’t.'],
    ['Can you trust `X-Forwarded-For`?', 'Only the part that my own machines wrote. Anybody can send that header, so at the outermost door, I throw away what came in, and write the address of the connection. If there’s a load balancer of my own before the gateway, I trust exactly that one. Otherwise, somebody gets round my limits with a new made-up address for each call.'],
    ['Isn’t the gateway a single point of failure?', 'If there’s only one, yes. So there are at least two, behind a load balancer. Mine keeps the fuses, the counts and the buckets in memory, so each copy has its own. For the fuses, that’s fine, and even good. For the limits, it means that a caller gets twice as much with two copies. If that matters, the buckets belong into Redis.'],
    ['How do you bring a new version to the people without fear?', 'Beside the old one, and first for one percent. The same person always gets the same version, otherwise the page changes with every click. I compare the errors and the times of both, and go on to 10, 50 and 100. If something looks wrong, it goes back to 0 in a second, without a deployment. The database has to fit both versions for as long as that takes.'],
    ['Would you build your own at work?', 'No. I’d take Spring Cloud Gateway if the team knows Java, and Envoy, NGINX or a service of the cloud otherwise. They can do streaming, WebSockets and HTTP/2, and thousands of people have found their mistakes already. But now I know what all their settings mean, and which of them are dangerous: retries, above all.'],
  ],
  home: HOME,
  // For check:exports: what the project answers at home. [request, body, status, part of the answer]
  live: [
    ['GET /call/fares/prices/NL7', undefined, 200, '"cents":7900'],
    ['GET /call/fares/prices/NL99', undefined, 404, 'NL99'],
    ['GET /call/berths/trains/NL7', undefined, 200, '"free":14'],
    ['POST /call/berths/trains/NL7/bookings', {}, 201, '"booking":"berths-'],
    ['stop fares'],
    ['GET /call/fares/prices/NL7', undefined, 502, 'pick up'],
    ['GET /call/berths/trains/NL7', undefined, 200, '"free":14'],
    ['start fares'],
    ['GET /call/fares/prices/NL7', undefined, 200, '"cents":7900'],
    ['stop berths-1 berths-2'],
    ['GET /call/berths/trains/NL7', undefined, 200, '"upper":8'], // Only the new version is left.
    ['start berths-1'],
    ['GET /offices', undefined, 200, '"berths-1"'],
  ],
  readme: NOTES,
}
