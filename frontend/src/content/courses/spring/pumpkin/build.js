// The build of module 15: a ride app. The checks play the coachmen, the guests and the bank.
import { asks, careful, step, telling, tidy, works } from '../../../checks.js'
import { among, askedOnly } from '../parts.js'
import { catches, passes } from '../trust.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const at = ([x, y]) => ({ x, y })
/** A bank that takes everything. */
const OPEN = { bank: { 'POST /payments': { status: 201, body: {} } } }

// ---- What a coachman's phone does ----
/** Reports where they are. `look` gets what the app has for them, and says what's wrong with it. */
const here = (coach, place, look = () => null) => [`PUT /coaches/${coach}`, { send: at(place), that: ({ body }) => look(body ?? {}) }]
const offered = (coach, place, id) => here(coach, place, ({ offer }) => (id === null ? (offer ? `${coach} shouldn’t have an offer now, but got trip ${offer.id}.` : null) : offer?.id === id ? null : `Trip ${id} should be offered to ${coach} now, but ${offer ? `it was trip ${offer.id}` : 'there’s no offer for them'}.`))
const says = (coach, what, id = 1, more = {}) => [`POST /trips/${id}/${what}?coach=${coach}`, more]
/** Some coaches stay where they are for so many seconds, and keep reporting. */
const stay = (seconds, coaches) => async t => { for (let s = 0; s < seconds; s++) { await t.forward(1000); for (const [coach, place] of Object.entries(coaches)) await t.http('PUT', `/coaches/${coach}`, { body: at(place) }) } }
/** From the yes to the last step. */
const drives = (coach, id, ...until) => (until.length ? until : ['accept', 'arrive', 'start', 'finish']).map(what => says(coach, what, id))

// ---- What a guest does ----
const PALACE = [1000, 700]
const wants = (guest, from = PALACE, more = {}, to = [200, 200]) => ['POST /trips', { send: { guest, from: at(from), to: at(to) }, status: 201, ...more }]
const cancels = (id, status = 200) => [`POST /trips/${id}/cancel`, { status }]
const stands = (id, has) => [`GET /trips/${id}`, { has }]
const pause = (ms = 1200) => t => t.forward(ms)

// ---- What comes over an open line ----
const states = async line => (await line.heard()).filter(e => e.event === 'trip').map(e => e.data.payment === 'OPEN' ? e.data.state : e.data.payment)
const places = async line => (await line.heard()).filter(e => e.event === 'coach').map(e => `${e.data.x}/${e.data.y}`)
const heard = async (t, line, want, who = 'the guest') => t.assert.equal(await states(line), want, `what ${who} has heard about the trip, one after the other`)
const follow = (t, id = 1, last) => t.listen(`/trips/${id}/live`, last === undefined ? {} : { headers: { 'Last-Event-ID': String(last) } })
/** The number of the last event with one. */
const lastId = async line => (await line.heard()).filter(e => e.id !== undefined && e.id !== '').at(-1)?.id
const go = (...steps) => asks('', ...steps)

// ---- Prices ----
const WAY = 'fromX=1000&fromY=700&toX=200&toY=300' // 1200 metres
const quoted = has => [`GET /quote?${WAY}`, { has }]
const withQuote = (change = q => q, to = [200, 300], status = 201, has) => ['POST /trips', { send: kept => ({ guest: 'Ada', from: at(PALACE), to: at(to), quote: change(kept.quote) }), status, ...(has && { has }) }]
const takeQuote = [`GET /quote?${WAY}`, { keep: (kept, r) => { kept.quote = r.body } }]
const crowd = (count, from = PALACE) => Array.from({ length: count }, (_, i) => wants(`Guest ${i + 1}`, from))

/** Do the learner’s own tests notice this mistake in our town? */
const TOWN = 'rides/Town.java'
const mistaken = (name, was, is) => catches(name, { [TOWN]: SOLUTION[TOWN].replace(was, is) }, { only: ['TownTest'], right: { [TOWN]: SOLUTION[TOWN] } })
const later = check => ({ ...check, hereOnly: true })
const near = (metres, moves, body) => [`POST /compare/near?metres=${metres}`, { send: moves.map(([coach, ...place]) => ({ coach, place: place.length ? at(place) : null })), body }]
const compare = (count, most) => [`POST /compare?count=${count}`, { that: ({ body }) => (body.wrong ? `Of 20 searches among ${count} coaches, ${body.wrong} didn’t find the nearest one.` : most && body.measured > most ? `Among ${count} coaches, you’ve measured ${body.measured} ways for a single search. ${most} should be more than enough.` : null) }]
const theBank = look => t => look(t.calls('bank', 'POST /payments'))

export default {
  services: ['rides', 'bank'],
  judged: ['rides'], // The checks play the bank themselves.
  database: true,
  ports: { rides: 8080, bank: 8081 }, // at home
  murmurs: /^PUT \/coaches\/|^GET \/town$/, // The coaches report every second. Nobody wants to see that in the drawing.
  looks: /^GET \/town|^PUT \/coaches\/|^GET \/quote/, // Everything else that the page asks is a step of a trip.
  page,
  intro: 'It’s two minutes past midnight, and the ball at the palace is over. Hundreds of guests stand on the steps in thin shoes, and all of them want to go home at once. In this town, coaches are made of pumpkins, and mice pull them. What’s missing is the app. You build it now, and it’s the same thing that Uber, Lyft and Bolt have built: find the nearest free coach among thousands, offer it the trip, give the next one a chance if it doesn’t answer, let the guest watch it come nearer, agree on a price that holds, and get the money, exactly once, even if the bank has fallen asleep. All that you’ve learned in fifteen modules is in here. Open the app while you’re building: on the map, the coaches are waiting for you already.',
  steps: [
    '**Who’s nearest?** Every coach reports once a second where it is. `Town` remembers that, and `nearest` finds the closest one that passes a test. You could measure all the ways, but with five thousand coaches and a thousand guests, that’s five million each time. So cut the town into squares, and note for each square who’s in it. Search in the guest’s own square first, then in the frame of squares around it, then in the next frame. And mind the trap: **the nearest one may stand right across the border**, in the next square. `within` gives you all that are at most so many metres away. In `TownTest`, write your own tests. They’ll be tried on a few towns with mistakes in them.',
    '**What a trip may do.** `ASKED`, `ACCEPTED`, `ARRIVED`, `RIDING`, `DONE`: one after the other, and never backwards. The guest may cancel as long as she isn’t sitting in the coach. Nobody was found: `NOBODY`. Write down in `State` what may follow what, and let `Trips` stick to it. What’s not possible is a `NotNow`, and whoever isn’t on this trip gets a `NotYours`. But when a phone asks for the same step **twice**, that’s fine, and nothing changes: its answer got lost in a tunnel. After each change, publish a `TripChanged`.',
    '**One after the other.** `Dispatcher` offers a trip to the nearest coach that’s free, and only to that one. It has ten seconds to say yes. If it says no, or nothing at all, it’s the next one’s turn, and nobody is asked twice for the same trip. No coach ever has two offers, or an offer during a trip, not even if two guests ask at the very same moment. If there’s nobody, look again each second. After one minute, the trip becomes `NOBODY`. Which trips are waiting is in the database, so ask there, and don’t keep a list of your own.',
    '**Watch it come.** `GET /trips/7/live` is a line that stays open. For each change, `Live` sends an event `trip` with a `TripView`, and for each report of its coach, an event `coach` with the place. As number, use the `version` of the trip. Whoever opens the line hears at once where things stand. If they come back with a `Last-Event-ID`, they only hear about it if something has changed. When the trip is over, the line ends. And only tell what’s **certain**: before the commit, everything may still be taken back.',
    '**A price that holds.** 2.50 to begin with, and 20 cents for each 100 metres that have begun. When there are more guests than coaches, it gets dearer: within 500 metres, count the trips that are waiting, plus the one that’s just being asked for, minus the free coaches. Each one too many makes 25 percent, up to 250 percent in all. Then round up to 10 cents. `GET /quote` gives this price, and it holds for two minutes. The guest’s phone brings it along with the wish. So how do you know that nobody has written down their own price? Put a **seal** on it, made of the way, the cents and the time.',
    '**The money.** When a trip is `DONE`, `Till` asks the bank for the money: `POST /payments` with the guest and the cents, and an `Idempotency-Key`, `trip-7`. The guest shouldn’t have to wait for that, so do it in the background, every two seconds, for all that aren’t paid yet. If the bank is slow or closed, try again later, for as long as it takes. If it says 402, there’s only straw in the account: `REFUSED`, and don’t ask again. Nobody ever pays twice.',
    '**A new version, in the middle of the night.** Up to now, whoever stops your app has to pull the plug, because of the open lines. So say `bye` to all of them as soon as the app is asked to go. And then see what you’ve got: after a restart, the coaches on the road are still on the road, the waiting guests get their offers, and the unpaid trips are paid. If you’ve asked the database all the time, you have nothing left to do.',
  ],
  tips: [
    '`new Square(place.x() / SIDE, place.y() / SIDE)` as a key, and a `Set` of names for each. If a coach moves, it leaves its old square first. In the frame number 3, everybody is more than two squares away. So you may stop when your best one is nearer than that: `shortest <= (frame - 1) * SIDE`. The town is used by many threads, so all its methods are `synchronized`. Only measure with `Place.to`.',
    'A `switch` over `this` in `mayBecome`, with one line for each state. In `move`, there’s an order: first whose trip it is, then whether it’s the state that it has already, and then whether it’s allowed. `Trip` has a `@Version`, so if two change it at the same moment, the second one gets a 409 by itself. For `of`, `waiting` and `unpaid`, the repository has everything you need.',
    'Two maps are enough: the offer for each trip, and who’s been asked for it. `look()` throws out what’s over, and then goes through `trips.waiting()`. Give it a `@Scheduled(fixedRate = 1000)`, and call it from `refuse` as well. All methods that touch the maps are `synchronized`: otherwise, two guests look at the same free coach at the same time. And throw away what belongs to trips that aren’t waiting any more, or else the maps grow for ever.',
    '`@TransactionalEventListener` above the method that hears `TripChanged`: it’s called after the commit. For `CoachMoved`, a plain `@EventListener` is enough. Remember for each line which version it has seen, so that nothing comes twice or in the wrong order. `trip.isOver()` tells you when to `complete()`. If there’s nothing left to tell to somebody who comes back, give back `Optional.empty()`: it becomes a 204, and then the browser stops calling. And there’s a trap that only snaps shut on a busy night. Whoever changes a trip still has their connection to the database while they wait for your lock. If you ask the database **inside** of the lock, you wait for a connection, and in the end, everybody waits for everybody. So first put the line on the list, then look the trip up without the lock, and only take the lock again to send.',
    'Only whole numbers. Work with percent until the very end, and round once: `(normal * surge + 999) / 1000 * 10`. The seal is an HMAC, as with the links that nobody can change in module 7: `Mac`, `SecretKeySpec`, `HexFormat`. Anything that the guest could change has to be in the text that you seal. Compare with `MessageDigest.isEqual`. A wrong seal is an `IllegalArgumentException`, and one that’s too old is a `NotNow`.',
    'The trips in the table **are** your list of what’s to do, so you don’t need a second one. Nobody holds a transaction while waiting for the bank: ask first, and then call `trips.settle`. A `ResourceAccessException` or an `HttpServerErrorException` means: later, and for all of them. Any other `HttpClientErrorException` only concerns this one bill, so go on with the next.',
    '`@EventListener(ContextClosedEvent.class)` comes before everything else. Send each line an event `bye` with a `reconnectTime`, different for each, and `complete()` it. If something is missing after the restart, ask yourself: what did I only have in my head?',
  ],
  given: GIVEN,
  before: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        telling('300 coaches all over the town. Twenty guests look for theirs, and somebody measures all the ways to compare.', asks('It always finds the nearest', compare(300))),
        telling('Gus is 100 metres away from the palace, Nib is 300, and Bert is 301.', asks('Who’s within 300 metres?', near(300, [['Gus', 950, 750], ['Nib', 700, 700], ['Bert', 1000, 399]], ['Gus', 'Nib']))),
        passes('Your town passes your own tests', { only: ['TownTest'] }),
      ),
      ...careful(
        asks('With 5,000 coaches, it only looks at a few', compare(5000, 1000)),
        telling('Three coaches, all of them far away.', asks('In an empty town, it looks further', compare(3))),
        telling('Gus drives across the border from one square into the next. Nib goes home.', asks('Everybody is only in one place', near(400, [['Gus', 990, 700], ['Nib', 1100, 700], ['Gus', 1210, 700], ['Gus', 1010, 700], ['Nib']], ['Gus']))),
        mistaken('Your tests notice if it stops at the first square', 'shortest > (frame - 1) * SIDE', 'best == null'),
        mistaken('They notice if busy coaches are found as well', ' && test.test(coach)', ''),
        mistaken('They notice if somebody is in two places', '    remove(coach);\n    places.put', '    places.put'),
      ),
    ),
    ...step(2,
      ...works(
        among('From the wish to the last step', OPEN, [here('Gus', [900, 700]), wants('Ada', PALACE, { has: { id: 1, state: 'ASKED' } }), says('Gus', 'accept', 1, { has: { state: 'ACCEPTED', coach: 'Gus' } }), says('Gus', 'arrive', 1, { has: { state: 'ARRIVED' } }), says('Gus', 'start', 1, { has: { state: 'RIDING' } }), says('Gus', 'finish', 1, { has: { state: 'DONE' } }), stands(1, { state: 'DONE', coach: 'Gus', guest: 'Ada' })]),
        among('The guest changes her mind', OPEN, [wants('Ada'), [`POST /trips/1/cancel`, { has: { state: 'CANCELLED' } }], stands(1, { state: 'CANCELLED' })]),
        telling('Gus’s phone was off for a moment. Now it asks what it was that he was doing.', among('Whoever is on a trip finds it again', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept'), here('Gus', [950, 700], ({ trip }) => (trip?.id === 1 && trip.state === 'ACCEPTED' ? null : 'Gus is on his way to Ada, but the app doesn’t tell him about any trip.'))])),
      ),
      ...careful(
        among('Nothing happens out of order', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept'), ...['start', 'finish'].map(s => says('Gus', s, 1, { status: 409 })), says('Gus', 'arrive'), says('Gus', 'finish', 1, { status: 409 }), says('Gus', 'start'), says('Gus', 'arrive', 1, { status: 409 }), stands(1, { state: 'RIDING' })]),
        telling('Ada wants to cancel, but she’s in the coach already. Later, she’s at home, and tries once more.', among('From inside of the coach, nobody can cancel', OPEN, [here('Gus', [900, 700]), wants('Ada'), ...drives('Gus', 1, 'accept', 'arrive', 'start'), cancels(1, 409), says('Gus', 'finish'), cancels(1, 409), stands(1, { state: 'DONE' })])),
        telling('Gus is on his way when Ada finds her other shoe. Then he stands in front of the palace, and Bo changes his mind as well.', among('Until she gets in, she can still cancel', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept'), cancels(1), stands(1, { state: 'CANCELLED' }), says('Gus', 'arrive', 1, { status: 409 }), wants('Bo'), ...drives('Gus', 2, 'accept', 'arrive'), cancels(2), stands(2, { state: 'CANCELLED' })])),
        among('Only the coachman of this trip', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept'), says('Nib', 'arrive', 1, { status: 403 }), stands(1, { state: 'ACCEPTED', coach: 'Gus' })]),
        telling('Gus is in a tunnel. His phone hears no answer, and asks once more.', among('Asked twice, done once', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept'), says('Gus', 'arrive'), says('Gus', 'arrive', 1, { has: { state: 'ARRIVED' } }), says('Gus', 'start'), stands(1, { state: 'RIDING' })])),
        among('A trip that doesn’t exist', OPEN, [['GET /trips/99', { status: 404 }], says('Gus', 'arrive', 99, { status: 404 })]),
      ),
    ),
    ...step(3,
      ...works(
        telling('Gus is 100 metres away from Ada, and Nib is 600.', among('The nearest one gets the offer', OPEN, [here('Nib', [1000, 100]), here('Gus', [900, 700]), wants('Ada'), offered('Gus', [900, 700], 1), offered('Nib', [1000, 100], null)])),
        among('If one says no, it’s the next one’s turn', OPEN, [here('Nib', [1000, 100]), here('Gus', [900, 700]), wants('Ada'), says('Gus', 'refuse'), offered('Gus', [900, 700], null), offered('Nib', [1000, 100], 1), says('Nib', 'accept', 1, { has: { coach: 'Nib' } })]),
        later(telling('Gus has fallen asleep. After eleven seconds, he wakes up, and wants to say yes.', among('Ten seconds to say yes', OPEN, [here('Nib', [1000, 100]), here('Gus', [900, 700]), wants('Ada'), stay(9, { Gus: [900, 700], Nib: [1000, 100] }), offered('Gus', [900, 700], 1), stay(2, { Gus: [900, 700], Nib: [1000, 100] }), offered('Nib', [1000, 100], 1), says('Gus', 'accept', 1, { status: 409 }), says('Nib', 'accept')]))),
      ),
      ...careful(
        telling('Gus is on his way to Ada when Bo asks. There’s no other coach. Then Ada’s trip is over.', among('Nobody drives two trips at once', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept'), wants('Bo'), offered('Gus', [900, 700], null), ...drives('Gus', 1, 'arrive', 'start', 'finish'), pause(), offered('Gus', [900, 700], 2)])),
        among('Only whoever has the offer may say yes', OPEN, [here('Nib', [1000, 100]), here('Gus', [900, 700]), wants('Ada'), says('Nib', 'accept', 1, { status: 409 }), says('Gus', 'accept'), says('Gus', 'accept', 1, { has: { state: 'ACCEPTED', coach: 'Gus' } })]),
        telling('Ada asks in the middle of the night. Then Gus gets up.', among('A coach that comes along later', OPEN, [wants('Ada'), here('Gus', [900, 700]), pause(), offered('Gus', [900, 700], 1)])),
        telling('Ada cancels while Gus is still thinking about it. Then Bo asks.', among('An offer for a trip that isn’t there any more', OPEN, [here('Gus', [900, 700]), wants('Ada'), cancels(1), says('Gus', 'accept', 1, { status: 409 }), wants('Bo'), offered('Gus', [900, 700], 2)])),
        telling('Two guests, two coaches. Gus is the nearest one for both of them.', among('An offer keeps a coach busy', OPEN, [here('Nib', [1000, 100]), here('Gus', [900, 700]), wants('Ada'), wants('Bo'), offered('Gus', [900, 700], 1), offered('Nib', [1000, 100], 2)])),
        later(telling('Nobody is on the road, for more than a minute.', among('After a minute, it gives up', OPEN, [wants('Ada'), t => t.forward(58_000), stands(1, { state: 'ASKED' }), t => t.forward(4000), stands(1, { state: 'NOBODY' })]))),
        {
          ...telling('There’s only Gus. Ada and Bo ask at the very same moment, and Gus says yes to both.', { name: 'At the same moment, only one of them gets him', run: t => t.together({
            start: async own => { await own.request('PUT', '/coaches/Gus', { body: at([900, 700]) }); return own },
            callers: ['Ada', 'Bo'].map(guest => [guest, async own => (await own.request('POST', '/trips', { body: { guest, from: at(PALACE), to: at([200, 200]) } })).body.id]),
            judge: async (_, own) => { const yes = []; for (const id of [1, 2]) if ((await own.request('POST', `/trips/${id}/accept?coach=Gus`)).status === 200) yes.push(id); return yes.length === 1 ? null : yes.length ? 'Gus has two trips now' : 'Nobody has got a coach' },
          }) }), hereOnly: true,
        },
      ),
    ),
    ...step(4,
      ...works(
        telling('Ada keeps the page open, from the wish to her front door.', { name: 'The guest hears each step', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada')]).run(t)
          const line = await follow(t)
          await go(...drives('Gus', 1)).run(t)
          await heard(t, line, ['ASKED', 'ACCEPTED', 'ARRIVED', 'RIDING', 'DONE'])
        } }),
        telling('Gus comes nearer, one report after the other.', { name: 'And sees the coach come', run: async t => {
          await among('', OPEN, [here('Gus', [800, 700]), wants('Ada')]).run(t)
          const line = await follow(t)
          await go(says('Gus', 'accept'), here('Gus', [850, 700]), here('Gus', [900, 700]), here('Gus', [950, 700])).run(t)
          t.assert.equal((await places(line)).slice(-3), ['850/700', '900/700', '950/700'], 'the places that came over the line')
        } }),
      ),
      ...careful(
        telling('Ada only opens the page when Gus is on his way already.', { name: 'Whoever comes later knows at once', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept')]).run(t)
          const line = await follow(t)
          await heard(t, line, ['ACCEPTED'])
          t.assert.equal(await places(line), ['900/700'], 'the places that came over the line')
        } }),
        telling('Ada’s phone goes through a tunnel, twice. The first time, nothing happens meanwhile. The second time, Gus arrives and she gets in.', { name: 'Back from a tunnel', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept')]).run(t)
          const first = await follow(t)
          const id = await lastId(first)
          first.leave()
          const second = await follow(t, 1, id)
          await heard(t, second, [], 'Ada after the first tunnel')
          second.leave()
          await go(...drives('Gus', 1, 'arrive', 'start')).run(t)
          await heard(t, await follow(t, 1, id), ['RIDING'], 'Ada after the second tunnel')
        } }),
        telling('Ada cancels. Then her browser calls again, with the number of the last event.', { name: 'When it’s over, the line ends', run: async t => {
          await among('', OPEN, [wants('Ada')]).run(t)
          const line = await follow(t)
          await go(cancels(1)).run(t)
          await heard(t, line, ['ASKED', 'CANCELLED'])
          t.assert.equal(await line.isOpen(), false, 'whether the line is still open')
          await go(['GET /trips/1/live', { headers: { 'Last-Event-ID': await lastId(line) }, status: 204 }]).run(t)
        } }),
        telling('Ada and Bo have a page open, each for their own trip. Gus takes Ada’s.', { name: 'Everybody only hears about their own trip', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada'), wants('Bo')]).run(t)
          const [ada, bo] = [await follow(t, 1), await follow(t, 2)]
          await go(says('Gus', 'accept'), here('Gus', [950, 700])).run(t)
          await heard(t, ada, ['ASKED', 'ACCEPTED'], 'Ada')
          await heard(t, bo, ['ASKED'], 'Bo')
          t.assert.equal(await places(bo), [], 'the places that Bo has heard')
        } }),
        telling('Ada has the page open twice, on her phone and on her laptop. She closes the laptop.', { name: 'A closed page doesn’t disturb the others', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada')]).run(t)
          const [laptop, phone] = [await follow(t), await follow(t)]
          laptop.leave()
          await go(...drives('Gus', 1, 'accept', 'arrive', 'start')).run(t)
          await heard(t, phone, ['ASKED', 'ACCEPTED', 'ARRIVED', 'RIDING'], 'the phone')
        } }),
        {
          ...telling('Ada opens the page at the very moment when Gus arrives.', { name: 'Nothing falls through the crack', run: t => t.together({
            start: async own => { await own.request('PUT', '/coaches/Gus', { body: at([900, 700]) }); await own.request('POST', '/trips', { body: { guest: 'Ada', from: at(PALACE), to: at([200, 200]) } }); await own.request('POST', '/trips/1/accept?coach=Gus'); return { own } },
            callers: [['The page', async x => { x.line = await x.own.listen('/trips/1/live') }], ['Gus', async x => (await x.own.request('POST', '/trips/1/arrive?coach=Gus')).status]],
            judge: async (_, { line }) => { const all = await states(line); return all.at(-1) === 'ARRIVED' ? null : `Gus stands at the door, but the last thing that the page has heard is ${all.at(-1) ?? 'nothing'}` },
          }) }), hereOnly: true,
        },
        {
          ...telling('It’s busy, and only one connection to the database is left. Gus arrives at the very moment when Ada opens the page.', { name: 'Nobody waits in a circle', settings: { 'spring.datasource.hikari.maximum-pool-size': '1' }, run: t => t.together({
            start: async own => { await own.request('PUT', '/coaches/Gus', { body: at([900, 700]) }); await own.request('POST', '/trips', { body: { guest: 'Ada', from: at(PALACE), to: at([200, 200]) } }); await own.request('POST', '/trips/1/accept?coach=Gus'); await own.listen('/trips/1/live'); return { own } },
            callers: [['The page', x => x.own.listen('/trips/1/live')], ['Gus', async x => (await x.own.request('POST', '/trips/1/arrive?coach=Gus')).status]],
            judge: async ([page, gus]) => page.error ?? gus.error ?? null,
          }) }), hereOnly: true,
        },
        among('A line for a trip that doesn’t exist', OPEN, [['GET /trips/99/live', { status: 404 }]]),
      ),
    ),
    ...step(5,
      ...works(
        telling('A ride of 1,200 metres, and a free coach is around the corner.', among('What a ride costs', OPEN, [here('Gus', [900, 700]), quoted({ cents: 490, surge: 100 }), wants('Ada', PALACE, { has: { cents: 490 } }, [200, 300])])),
        telling('No coach is near. Then two guests are waiting, and Ada asks what it costs.', among('When many want to go, it gets dearer', OPEN, [quoted({ cents: 620, surge: 125 }), ...crowd(2), quoted({ cents: 860, surge: 175 })])),
        telling('Ada sees the price. While she’s looking for her other shoe, four more guests come. Then she says yes.', asks('The price that she saw is the price that she pays', here('Gus', [900, 700]), takeQuote, ...crowd(4), withQuote(q => q, [200, 300], 201, { cents: 490 }))),
      ),
      ...careful(
        asks('Somebody has written down their own price', here('Gus', [900, 700]), takeQuote, withQuote(q => ({ ...q, cents: 10 }), [200, 300], 400), withQuote(q => ({ ...q, until: '2099-01-01T00:00:00Z' }), [200, 300], 400), withQuote(q => ({ ...q, seal: null }), [200, 300], 400), withQuote(q => ({ ...q, seal: '' }), [200, 300], 400), ['GET /trips/1', { status: 404 }]),
        telling('The price is for 1,200 metres. With it, somebody asks for a ride to the other end of the town.', asks('A price is for this way only', here('Gus', [900, 700]), takeQuote, withQuote(q => q, [2000, 1400], 400))),
        later(asks('After two minutes, it’s too old', takeQuote, ['WAIT 115s'], withQuote(), ['WAIT 10s'], withQuote(q => q, [200, 300], 409))),
        telling('Nine guests are waiting, and there’s no coach.', among('Never more than two and a half times', OPEN, [...crowd(9), quoted({ cents: 1230, surge: 250 })])),
        telling('Five free coaches for one guest.', among('And never less than the normal price', OPEN, [...[1, 2, 3, 4, 5].map(n => here(`Gus ${n}`.replace(' ', '-'), [900, 600 + n])), quoted({ cents: 490, surge: 100 })])),
        telling('Gus is on a trip, and Nib has an offer. Bert is free, but he’s 501 metres away.', among('Only who’s free and near counts', OPEN, [here('Gus', [900, 700]), wants('Ada'), says('Gus', 'accept'), here('Nib', [800, 700]), wants('Bo', [900, 700]), here('Bert', [1000, 199]), quoted({ surge: 150 })])),
        telling('Three guests are waiting at the other end of the town.', among('A crowd somewhere else doesn’t matter', OPEN, [here('Gus', [900, 700]), ...crowd(3, [1900, 1300]), here('Nib', [950, 700]), here('Bert', [990, 700]), quoted({ surge: 100 })])),
        telling('Rides of 0, 1, 100 and 101 metres.', among('Each 100 metres that have begun', OPEN, [here('Gus', [900, 700]), ...[[0, 250], [1, 270], [100, 270], [101, 290]].map(([way, cents]) => [`GET /quote?fromX=1000&fromY=700&toX=${1000 + way}&toY=700`, { has: { cents } }])])),
      ),
    ),
    ...step(6,
      ...works(
        among('A moment later, it’s paid', OPEN, [here('Gus', [900, 700]), wants('Ada', PALACE, {}, [200, 300]), ...drives('Gus', 1), pause(2500), stands(1, { state: 'DONE', payment: 'PAID' }), theBank(calls => { const [one, ...more] = calls; return !one ? 'The bank wasn’t asked for anything.' : more.length ? `The bank was asked ${calls.length} times for one trip.` : one.headers['idempotency-key'] !== 'trip-1' ? `The Idempotency-Key should be trip-1, but it was ${one.headers['idempotency-key'] ?? 'missing'}.` : one.body?.guest !== 'Ada' || one.body?.cents !== 490 ? `The bill should be for Ada, over 490 cents, but it was ${JSON.stringify(one.body)}.` : undefined })]),
        telling('The bank is closed when the trip ends. A few seconds later, it opens again.', among('Later, if the bank is closed', OPEN, [here('Gus', [900, 700]), wants('Ada'), ...drives('Gus', 1), t => t.stop('bank'), pause(2400), pause(2100), stands(1, { state: 'DONE', payment: 'OPEN' }), t => t.start('bank'), pause(2800), stands(1, { payment: 'PAID' })])),
      ),
      ...careful(
        telling('The bank takes the money, but its answer gets lost on the way.', among('Nobody pays twice', OPEN, [here('Gus', [900, 700]), wants('Ada'), ...drives('Gus', 1), t => t.lose('bank', 1), pause(2800), pause(2500), stands(1, { payment: 'PAID' }), theBank(calls => { const keys = calls.map(c => c.headers['idempotency-key']); return keys.length === 2 && keys.every(k => k === 'trip-1') ? undefined : `The bank should have been asked twice, both times with the key trip-1, but the keys were: ${keys.join(', ') || 'none'}.` })])),
        telling('There’s only straw in Rumpel’s account.', among('If the bank says no, that’s an answer', { bank: { 'POST /payments': { status: 402 } } }, [here('Gus', [900, 700]), wants('Rumpel'), ...drives('Gus', 1), pause(2800), stands(1, { payment: 'REFUSED' }), pause(2800), askedOnly('bank', 1)])),
        telling('The bank doesn’t understand Ada’s bill, and answers 422. Then it’s Bo’s turn.', among('One bad bill doesn’t hold up the others', { bank: { 'POST /payments': ({ body }) => ({ status: body.guest === 'Ada' ? 422 : 201, body: {} }) } }, [here('Gus', [900, 700]), wants('Ada'), ...drives('Gus', 1), wants('Bo'), ...drives('Gus', 2), pause(2800), stands(2, { payment: 'PAID' }), stands(1, { payment: 'OPEN' })])),
        later(telling('Three trips aren’t paid yet, and the bank stands still for five seconds with each question.', among('Not everybody waits in front of a closed counter', OPEN, [here('Gus', [900, 700]), t => t.slow('bank', 5000), ...['Ada', 'Bo', 'Cy'].flatMap((guest, i) => [wants(guest), ...drives('Gus', i + 1)]), t => t.forward(5000), theBank(calls => (calls.length <= 2 ? undefined : `Within five seconds, the bank was asked ${calls.length} times, although it doesn’t answer. After the first time, leave it alone until the next round.`))]))),
        telling('Ada still has the page open.', { name: 'The guest hears about it, and then it’s over', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada')]).run(t)
          const line = await follow(t)
          await go(...drives('Gus', 1)).run(t)
          await t.forward(2800)
          await heard(t, line, ['ASKED', 'ACCEPTED', 'ARRIVED', 'RIDING', 'DONE', 'PAID'])
          t.assert.equal(await line.isOpen(), false, 'whether the line is still open')
        } }),
        later(telling('The bank is asleep, and Bo wants a coach. Gus says nothing, so after ten seconds it’s Nib’s turn.', among('A slow bank doesn’t hold up the coaches', OPEN, [here('Gus', [900, 700]), wants('Ada'), ...drives('Gus', 1), t => t.slow('bank', 60_000), here('Nib', [1000, 100]), wants('Bo'), stay(12, { Gus: [900, 700], Nib: [1000, 100] }), offered('Nib', [1000, 100], 2)]))),
      ),
    ),
    ...step(7,
      ...works(
        telling('Ada and Bo have a page open. Then a new version comes, and this copy has to go.', { name: 'All lines are told goodbye, and nobody pulls the plug', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada'), wants('Bo')]).run(t)
          const pages = [await follow(t, 1), await follow(t, 2)]
          const from = t.now()
          await t.stop('rides')
          const seconds = (t.now() - from) / 1000
          t.assert.ok(seconds < 8, `It took ${Math.round(seconds)} seconds until the app was gone. After 30, somebody pulls the plug.`)
          for (const p of pages) { t.assert.equal((await p.heard()).at(-1)?.event, 'bye', 'the name of the last event'); t.assert.equal(await p.isOpen(), false, 'whether the line is still open') }
        } }),
        telling('Ada sits in Gus’s coach, and Bo is waiting. Then the app is restarted, and the phones report again.', among('After the restart, all goes on', OPEN, [here('Gus', [900, 700]), wants('Ada'), ...drives('Gus', 1, 'accept', 'arrive', 'start'), wants('Bo'), t => t.restart('rides'), here('Gus', [700, 700], ({ trip }) => (trip?.id === 1 && trip.state === 'RIDING' ? null : 'Gus is driving Ada home, but the app has forgotten about it.')), here('Nib', [1000, 100]), pause(), offered('Gus', [600, 700], null), offered('Nib', [1000, 100], 2), says('Gus', 'finish'), stands(1, { state: 'DONE' })])),
      ),
      ...careful(
        telling('The bank is closed, and then the app is restarted as well. Then the bank opens.', among('What wasn’t paid is paid after the restart', OPEN, [here('Gus', [900, 700]), wants('Ada'), t => t.stop('bank'), ...drives('Gus', 1), t => t.restart('rides'), t => t.start('bank'), pause(2400), pause(2100), stands(1, { payment: 'PAID' })])),
        telling('Ada’s page has heard that Gus has arrived. Her browser calls the new copy, with the number from the old one.', { name: 'The numbers still fit after the restart', run: async t => {
          await among('', OPEN, [here('Gus', [900, 700]), wants('Ada'), ...drives('Gus', 1, 'accept', 'arrive')]).run(t)
          const id = await lastId(await follow(t))
          await t.restart('rides')
          const line = await follow(t, 1, id)
          await heard(t, line, [], 'the page')
          await go(says('Gus', 'start')).run(t)
          await heard(t, line, ['RIDING'], 'the page')
        } }),
      ),
    ),
    ...tidy(
      ['Nobody holds on to anything while waiting for the bank', (_, files) => !/@Transactional|\bsynchronized\b/.test(files['rides/Till.java'] ?? ''), 'The bank may take a second, or ten. Whoever holds a transaction or a lock meanwhile holds up everybody else. Ask first, and write down the answer afterwards.'],
      ['Money is counted in whole cents', (_, files) => !/\b(double|float|Double|Float)\b/.test(files['rides/Fares.java'] ?? ''), 'With `double`, 0.1 and 0.2 don’t make 0.3. Stay with `int`, multiply first, and round once at the end.'],
      ['The guest only hears what’s certain', (_, files) => /@TransactionalEventListener/.test(files['rides/Live.java'] ?? ''), 'With a plain `@EventListener`, the page hears about a change before the commit. If it’s then taken back, the guest waits for a coach that nobody sends.'],
      ['The seal is compared without a hint', (_, files) => /MessageDigest\s*\.\s*isEqual/.test(files['rides/Fares.java'] ?? ''), '`equals` stops at the first wrong letter, so the time that it takes gives something away. `MessageDigest.isEqual` always takes the same time.'],
      ['Shared maps are made for many threads', (_, files) => ['Town', 'Dispatcher', 'Live'].every(n => { const code = files[`rides/${n}.java`] ?? ''; return !/new\s+(HashMap|TreeMap|HashSet|LinkedHashMap)\b/.test(code) || /\bsynchronized\b|\bnew\s+\w*Lock\b/.test(code) }), 'Two hundred threads use these maps at the same time. Make the methods `synchronized`, or take a `ConcurrentHashMap` where looking and writing is one step.'],
      ['Only one clock', (_, files) => Object.values(files).every(code => !/System\s*\.\s*(currentTimeMillis|nanoTime)|\bInstant\s*\.\s*now\s*\(\s*\)/.test(code)), 'Ask the `clock` that you were given. Otherwise, a test has to wait for real seconds.'],
      ['The names of the tests say what they’re about', (_, files) => !/void\s+test\d*\s*\(/.test(files['rides/TownTest.java'] ?? ''), 'When `test3` is red, nobody knows what’s broken. `whoeverGoesHomeIsGone` tells you before you’ve looked.'],
    ),
  ],
  hints: [
    'Is a check red that belongs to an earlier step? Begin with that one. In this project, each step stands on the shoulders of the last. In the open app, you can order a coach yourself, and watch in the log and on the map how far it gets.',
    'If something works once, but not the second time, look for what isn’t cleaned up: a coach that’s still in its old square, an offer for a trip that nobody wants any more, a line that’s still in the list. If something is forgotten after a restart, it was only in the memory. Ask the database instead.',
    'If a coach gets two trips, or a guest hears something twice, go through it with two fingers, one for each thread. Which line has looked, and which one writes? Between these two, somebody else can come in. In `Dispatcher` and in `Live`, looking and writing belong into the same `synchronized` method.',
  ],
  takeaway: 'This is what you came for. A search that doesn’t look at everything, a trip that can’t go backwards, offers under a lock, a line that stays open, a price with a seal, money that moves exactly once, and an app that you can restart at midnight without anybody noticing. Fifteen modules ago, you wrote your first class. Now you’ve built the thing that others found companies for.',
  ideas: [
    '**Two copies of the app.** Now `synchronized` isn’t enough any more: each copy has its own offers, and Gus gets two of them. Move the offers into a table, and lock the row of the coach with `@Lock(PESSIMISTIC_WRITE)`, or let the database refuse the second one with a unique column. And how does a guest at copy 1 hear about a coach that reports to copy 2? In module 14, you’ve built what’s missing.',
    '**Who are you?** Right now, anybody may say that they’re Gus, and may look at Ada’s trip. Add logins from module 7: a token for each coachman and each guest, and nobody opens a line for somebody else’s trip.',
    '**Ten coaches, ten guests.** Whoever asks first gets the nearest coach, even if it would have been the only one for the next guest. Uber waits for two seconds, collects all wishes, and then finds the best pairs for all of them together. Try it: how many metres do the mice save in one night?',
    '**A coach breaks down.** Gus has said yes, and then a wheel comes off. The trip has to go back to `ASKED`, Gus isn’t asked again, and Ada hears about it. Which arrows do you have to add in `State`, and what happens to the price that she was promised?',
    '**Stars.** After the ride, both give each other one to five stars, and only once. Then `nearest` isn’t just about metres any more. But be careful: whoever has no stars yet must get a chance as well.',
  ],
  interview: [
    ['How do you find the nearest driver among a million?', 'I don’t measure all distances. I cut the map into cells, and note who’s in which one, so I only look at the cell of the guest and the ones around it. The trap is the border: the nearest driver may be in the next cell, so I have to search on until nobody outside can be nearer than my best one. In a real system, the cells are geohashes, or Uber’s hexagons called H3, and the index is in memory, for example in Redis with `GEOSEARCH`, split up by city.'],
    ['A driver reports every second. Where do you store that?', 'Not in the database of the trips. A million drivers would be a million writes a second, and nobody needs the place of five seconds ago. The current one goes into memory, and each report replaces the last. If a copy crashes, all of them have reported again a second later. If I need the way of a trip, for the bill or a complaint, I send the reports into a topic, and somebody else writes them down in bulk.'],
    ['How do you make sure that no driver gets two trips at once?', 'Looking whether a driver is free and giving them the offer has to be one step. With one copy, a lock in the process does it. With several, I let the database decide: a row for each driver, and `UPDATE … SET trip = 7 WHERE driver = \'Gus\' AND trip IS NULL`. If that changes one row, the driver is mine, and if it changes none, somebody else was faster. An offer has an end, so that a dead phone doesn’t block anybody.'],
    ['Why is a trip a state machine?', 'Because otherwise, each method has its own idea of what’s allowed, and sooner or later somebody pays for a trip that was cancelled. With one table of allowed steps, there’s a single place to look at. And as phones repeat their questions, the same step twice has to be harmless. With a version in the row, two changes at the same moment can’t overwrite each other.'],
    ['SSE, WebSockets or polling, for the coach on the map?', 'The guest only listens, so server-sent events are enough: plain HTTP, the browser reconnects by itself, and it says what it heard last. WebSockets are worth it if both sides talk a lot, such as in a chat or a game. Polling is the simplest, and it’s fine for a few hundred people. But with a million, most of the answers are “nothing new”.'],
    ['The guest’s connection breaks for ten seconds. What do they miss?', 'Nothing that matters. I send states and not steps: each event holds the whole trip, with its version as the number. Whoever comes back gets the current one if it’s newer than theirs. So I don’t have to keep any old events, and it even works after a restart, or on another copy.'],
    ['How do you charge exactly once, if the bank’s answer gets lost?', 'I can’t know whether the money has moved, so I have to ask again. That’s only safe with an idempotency key which is the same each time, such as the number of the trip. The bank recognises it, and gives me the first answer once more. The trip in the table says that it isn’t paid yet, and a job in the background goes on until it is. So it’s at least once on my side, and only once at the bank.'],
    ['Why isn’t the payment in the request that ends the trip?', 'Because then the driver waits for the bank, and if it’s closed, the trip can’t end. Ending the trip and noting that it has to be paid is one transaction in my own database. Everything else can happen a few seconds later. That’s the idea of the outbox: the row is the task.'],
    ['How do you keep a price for two minutes, without storing it?', 'I send it to the guest with a signature: an HMAC over the way, the amount and the end. When it comes back, I compute the signature again. If anything has been changed, it doesn’t fit. I don’t have to store millions of prices that nobody accepts, and any copy can check it. What I can’t do is take one back, so it doesn’t hold for long.'],
    ['What breaks first if ten times as many people use this?', 'The lock in the dispatcher: all cities wait for each other in one queue. So I’d split by city, as nobody in Paris wants a coach from Rome. Then the open lines: each of them costs memory and a socket, so they get servers of their own, and hear about changes over Kafka or Redis. The database comes last, as there are only a few writes for each trip.'],
    ['The app stands still. No thread is working, and no connection is free. What’s your guess?', 'Everybody waits for everybody. Ten requests hold the ten connections, and all of them wait for a lock. Whoever has the lock waits for a connection. I’d take a thread dump, for example with `jstack`, and look at what each thread holds and what it waits for. The cure is an order: ask the database before taking the lock, or after giving it back, but never in between. A bigger pool only makes it rarer.'],
    ['You bring out a new version while people are riding. What happens?', 'The old copy gets a signal, and first says goodbye to all open lines, or else it would hang until it’s killed. The phones call again, with a random pause, and reach a new copy. All that matters is in the database, so the new one knows who’s riding with whom. And during those minutes, the old and the new version use the same tables, so I only change them in small steps.'],
    ['`application.properties` or YAML?', 'Both say the same thing, and Spring reads both. YAML saves you from writing the same beginning on every line, and lists look nicer. In return, the spaces matter, and some words mean more than they seem: `no`, `off` and `yes` are true or false, and `08` may become a number. So I put texts between quotes. A project should only use one of the two.'],
    ['How does “Sign in with Google” work?', 'My app sends the browser to Google, with a random number in its luggage. There, the person signs in, and Google sends the browser back with a code. My server swaps this code for a token, directly and with its own secret. For OpenID Connect, there’s an ID token as well: a signed note about who it is. In Spring Security, I add `oauth2Login()`, the client id and the secret. I never see a password.'],
    ['When do you test with a real database instead of H2?', 'As soon as a question uses something that only Postgres can do, or if it’s about locks and isolation, as each database does that differently. Testcontainers starts a real one in Docker for the tests, and throws it away afterwards. With `@ServiceConnection`, Spring connects to it by itself. The tests of the business rules don’t need any database, so most of them stay fast.'],
    ['What’s a native image, and what does it cost?', 'GraalVM turns the whole app into a program for one kind of computer, without a JVM. It starts in a tenth of a second and needs far less memory, which is nice for functions that are only called now and then. In return, building takes minutes, and everything has to be known by then: classes that are only found by reflection have to be announced. Spring does that for its own things. And a server that runs for weeks is often faster on a normal JVM.'],
    ['WebFlux or virtual threads?', 'Both let a few real threads look after many requests that mostly wait. With virtual threads, I write normal code, line after line, and switch on `spring.threads.virtual.enabled`. With WebFlux, everything becomes a `Mono` or a `Flux`: that’s strong for long streams where the reader decides how fast it goes, but hard to debug, and one call that blocks spoils it. For a normal app with a database, I’d take virtual threads today. The pool of connections stays the limit in both.'],
    ['REST, GraphQL or gRPC?', 'REST between my server and the world: everybody knows it, and it can be cached. GraphQL if many different pages need very different parts of the same data, and want to choose for themselves. Then I have to watch out for expensive questions, and for asking the database once per row. gRPC between my own services, if they talk a lot: small binary messages, streams, and a contract from which both sides generate their code. Browsers can’t speak it directly.'],
    ['RabbitMQ or Kafka?', 'RabbitMQ is a post office: it gives each letter to one worker, can sort them by rules, tries again, and throws them away when they’re done. That fits tasks. Kafka is a diary: everybody reads at their own speed, nothing is taken away, and you can start at the front again. That fits events that several services want to hear. Many companies have both.'],
  ],
  home: HOME,
  // For check:exports: what the project answers at home. [request, body, status, part of the answer]
  live: [
    ['PUT /coaches/Gus', { x: 900, y: 700 }, 200, '"offer":null'],
    ['GET /quote?fromX=1000&fromY=700&toX=200&toY=300', undefined, 200, '"cents":490'],
    ['POST /trips', { guest: 'Ada', from: { x: 1000, y: 700 }, to: { x: 200, y: 300 } }, 201, '"state":"ASKED"'],
    ['POST /trips/1/accept?coach=Gus', undefined, 200, '"coach":"Gus"'],
    ['POST /trips/1/arrive?coach=Gus', undefined, 200, '"ARRIVED"'],
    ['stop bank'],
    ['POST /trips/1/start?coach=Gus', undefined, 200, '"RIDING"'],
    ['POST /trips/1/finish?coach=Gus', undefined, 200, '"DONE"'],
    ['GET /trips/1', undefined, 200, '"payment":"OPEN"'],
    ['start bank'],
  ],
  readme: NOTES,
}
