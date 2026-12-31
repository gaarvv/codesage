// The build of module 14: a Kafka of one's own. Which partition a key belongs to was measured with a real Kafka.
import { asks, careful, step, tidy, works } from '../../../checks.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const say = (topic, key, value, more = {}) => [`POST /topics/${topic}/events`, { send: { key, value, ...more }, status: 201 }]
const says = (topic, key, value, partition, offset, more) => [say(topic, key, value, more)[0], { ...say(topic, key, value, more)[1], has: { partition, offset } }]
const topic = (name, partitions = 1, compacted = false) => ['POST /topics', { send: { name, partitions, compacted }, status: 201 }]
const CRASH = ['POST /box/crash']
const wait = seconds => [`POST /box/clock/${seconds}`]
const sweep = gone => ['POST /box/sweep', { that: ({ body }) => (body === gone ? null : `${gone} events should have gone, but the answer is ${body}.`) }]
const join = list => (list.length ? list.join(', ') : 'nothing')
/** What you hear from this place on: the values, and if wanted the offsets. */
const hears = (path, values, offsets) => [`GET /topics/${path}`, { that: ({ body, status }) => {
  if (status !== 200) return `GET /topics/${path} should be answered with 200, but it’s ${status}.`
  const got = body.map(e => e.value)
  if (JSON.stringify(got) !== JSON.stringify(values)) return `GET /topics/${path} should give ${join(values)}, but it gives ${join(got)}.`
  const places = body.map(e => e.offset)
  return !offsets || JSON.stringify(places) === JSON.stringify(offsets) ? null : `The offsets should be ${join(offsets)}, but they’re ${join(places)}.`
} }]
const outside = path => [`GET /topics/${path}`, { status: 416 }]
/** The same event so many times. With a key of 3 letters and a text of 40, each takes 91 bytes in the file, so 23 of them fill one. */
const TEXT = 'It’s one for my baby, and one more'.padEnd(38, '.')
const fill = (name, times, more = {}) => [`POST /topics/${name}/events/${times}`, { send: { key: 'NL7', value: TEXT, partition: 0, ...more }, status: 201 }]
const partition = (name, look, number = 0) => ['GET /topics', { that: ({ body }) => { const found = body?.find?.(t => t.name === name)?.partitions?.[number]; return found ? look(found) : `There’s no partition ${number} of ${name} in GET /topics.` } }]
const ends = (name, start, end, number) => partition(name, p => (p.start === start && p.end === end ? null : `${name} should go from ${start} to ${end}, but it goes from ${p.start} to ${p.end}.`), number)
const files = (name, ...firsts) => partition(name, p => {
  const got = p.files.map(f => Number(f.slice(-24, -4)))
  return JSON.stringify(got) === JSON.stringify(firsts) ? null : `The files of ${name} should begin with the events ${join(firsts)}, but there are files for ${join(got)}.`
})
/** Forgets what has been read so far, so that the next look counts from here. */
const COUNT = ['GET /box/read']
const readAtMost = most => ['GET /box/read', { that: ({ body }) => (body <= most ? null : `That should take no more than ${most} bytes from the disc, but ${body} were read.`) }]

const joins = (group, member, topics, places, session) => [`POST /groups/${group}/members`, {
  send: { member, topics, session }, status: 200, keep: (kept, { body }) => { kept[member] = body?.generation },
  that: ({ body }) => { const got = body?.places?.map(p => `${p.topic}-${p.partition}`) ?? []; return !places || JSON.stringify(got) === JSON.stringify(places) ? null : `${member} should get ${join(places)}, but gets ${join(got)}.` },
}]
const beats = (group, member, status = 200) => [kept => `POST /groups/${group}/members/${member}/heartbeat?generation=${kept[member]}`, { status }]
const moves = (group, name, number, offset, member, status = 200) => [`POST /groups/${group}/needles`, { send: kept => ({ topic: name, partition: number, offset, ...(member && { member, generation: kept[member] }) }), status }]
const needles = (group, ...want) => [`GET /groups/${group}`, { that: ({ body }) => {
  const got = (body?.needles ?? []).map(n => `${n.topic}-${n.partition} at ${n.offset}, ${n.lag} behind`)
  return JSON.stringify(got) === JSON.stringify(want) ? null : `The needles of ${group} should be: ${want.join('; ') || 'none'}. They are: ${got.join('; ') || 'none'}.`
} }]
const seats = (group, want) => [`GET /groups/${group}`, { that: ({ body }) => {
  const got = Object.fromEntries((body?.members ?? []).map(m => [m.member, m.places.map(p => `${p.topic}-${p.partition}`)]))
  return JSON.stringify(got) === JSON.stringify(want) ? null : `The seats in ${group} should be ${JSON.stringify(want)}, but they are ${JSON.stringify(got)}.`
} }]
const NEXT = ['POST /senders', { keep: (kept, { body }) => { kept.sender = body } }]
const numbered = (name, number, value, offset, more = {}) => [`POST /topics/${name}/events`, { send: kept => ({ key: 'a', value, sender: kept.sender, number, ...more }), ...(offset === null ? { status: 409 } : { status: 201, has: { offset } }) }]

/** Two do something at the same moment, with a topic that has one partition. */
const both = (name, before, first, second, judge) => ({
  name, hereOnly: true,
  run: t => t.together({
    start: async own => { await own.request('POST', '/topics', { body: { name: 'music', partitions: 1 } }); await before?.(own); return own },
    callers: [['Ada', first], ['Bo', second]],
    judge: async (replies, own) => judge(replies, async path => (await own.request('GET', path)).body),
  }),
})
const tell = value => own => own.request('POST', '/topics/music/events', { body: { key: 'a', value } })

export default {
  page,
  looks: /^GET |heartbeat|needles/,
  intro: 'In this module, your apps have talked through Kafka. But what is it, really? A file that you only ever write to at the end, and a finger for everybody who reads it. That’s the whole secret, and today you build it. It’s called **Jukebox**, like the machine in the diner on the page beside your code: each topic is a record, each partition a groove, and each group has its needles. Events survive a power cut, thousands of them are found without searching, members share the work and take over from each other, and nothing counts twice. At home, it even **speaks Kafka’s own language**: the real `kafka-console-consumer`, and the Spring apps that you’ve built in this module, will take your Jukebox for a real Kafka. You write five classes: `Segment`, `Log`, `Topic`, `Needles` and `Group`. The rest is there: `Discs` stands for the disc, `Event` makes bytes of itself, and the `Watch` can be turned forward.',
  steps: [
    'One file. A `Segment` writes each event at the end of its `disc`: first **4 bytes with the length**, then **4 bytes with a checksum** (`CRC32`), and then the bytes from `event.toBytes()`. `read(from, max)` gives at most `max` events, beginning with the offset `from`, and `next()` says which offset comes next. When a `Segment` is made, look through the file once. If the power went in the middle of writing, the last event is only there in part, or there are zeros in its place: then **cut it off**.',
    'Many files. One file that grows for years is no good: you can’t throw away the old part, and searching takes ages. So once a file has `most` bytes or more, `Log` begins a new one for the next event. `Discs.name(name, first)` gives its name, with the first offset in it. When the app starts, `discs.names(name + "/")` tells which ones there are. To find an event, don’t open them all: a `TreeMap` says which file it’s in. And inside a file, set a **mark** every 512 bytes or so, so that you don’t have to read it from the beginning. If somebody asks for an event behind the end, throw `OutOfRange`.',
    'Grooves. A topic has several partitions, so that several members can work on it. `choose(key)` says where an event belongs. The same key always gets the same partition, for only there does the order hold. `Keys.hash` is exactly what Kafka uses, but it can be negative: Kafka takes away the minus with `& Integer.MAX_VALUE`, and then divides by the number of partitions and keeps the rest. Do it like that, and **your events land where Kafka’s would**. Without a key, the partitions take turns, beginning with 0.',
    'Needles. For each group, topic and partition, `Needles` remembers an offset: everything before it is done. After a crash, the group goes on right there. Where do you keep that? In a log, of course, like Kafka in its topic `__consumer_offsets`: write each move as an event, with the needle’s name as the key and the offset as the value. When the app starts, read the log, and the last move of each needle counts.',
    'Wait for the music. Whoever has heard everything asks again and again, a thousand times a second, for nothing. It’s better if the question **waits**: `read` with a `wait` holds on for up to so many milliseconds if there’s nothing after `from` yet, and answers at once when something comes. Java has `wait` and `notifyAll` for that. And since many people use the box at the same time now, only one may write to a log at any moment, or two events get the same offset.',
    'Share the work. `join` lets a member into the group and deals the partitions: topic by topic, by the alphabet, and each partition goes to the member that has the fewest so far (the first by name, if there are several). Only those get one who want this topic. Whenever somebody comes, goes, or wants other topics, everything is dealt anew, and the **generation** goes up by one. With `beat`, a member shows that it’s alive. Whoever was silent for longer than its `session` is out, as soon as anybody asks. And whoever knocks with an old generation, or isn’t in the group any more, gets a `JoinAgain`. That stops the ones who were thought dead and don’t know it yet.',
    'Clear up. `dropBefore(time)` throws away the oldest **files**, as long as their newest event is older than `time`, but never the last file. After that, the log begins later, and whoever asks for something before that gets an `OutOfRange`. `compact()` is for topics where only the last word on each key counts, like addresses: from all files but the last, it takes out the events that have a newer one with the same key, wherever that is. The others **keep their offsets**, even if there are gaps now. Use it for your needles as well.',
    'Not twice. A sender doesn’t get an answer, and sends the event again. Did it arrive the first time? The sender can’t know, but the log can: each sender has a number, `event.sender()`, and numbers its events with `event.number()`. If the log knows this very number as the sender’s last one, it writes nothing and answers with the **old offset**. If the number is even older, the answer is `KNOWN`. If a number was skipped, something got lost on the way: throw `Skipped`. A sender that the log doesn’t know may begin with any number, and `Event.NOBODY` isn’t a sender at all. After a crash, the log must still know all that.',
  ],
  tips: [
    'Write a helper `look(at)` that reads the event at this place in the file, and gives `null` if there isn’t a whole one: too few bytes, a length of 0, or a checksum that’s wrong. A small record can hold the event together with the place where the next one begins. With that, reading and looking through are both one short loop. `ByteBuffer.wrap(head).getInt()` reads a number, and `ByteBuffer.allocate(8 + bytes.length).putInt(…).putInt(…).put(bytes).array()` writes it all. The checksum: `CRC32 sum = new CRC32(); sum.update(bytes); (int) sum.getValue()`.',
    'Keep a `TreeMap<Long, Segment>` in `Log`, with the first offset as the key. `lastEntry()` is the file to write to, `floorKey(from)` the one where `from` is, and `tailMap(…)` gives that one and all after it: you need more than one if `max` goes beyond the file. The marks in `Segment` are the same trick once more: a `TreeMap<Long, Integer>` from offsets to places, and `floorEntry(from)` is where you begin to read. Set the marks both when you write and when you look through the file.',
    '`(hash & Integer.MAX_VALUE) % partitions.size()`. `Math.abs` would also make it positive, but it gives another number, and so another partition than Kafka. For the turns, an `AtomicInteger` is good, since many ask at once. If you send it through the same formula, it doesn’t matter that it runs over one day.',
    'You need a map in memory, to answer quickly, and the log, to survive. `move` changes both. `Event.of(watch.millis(), key, value)` makes an event of two texts, and `event.keyText()` gives one back. For the key, choose a sign between the parts that can’t be in the name of a topic, like `/`. Otherwise two needles can get the same name: the topic `late-orders` of the group `kitchen`, and the topic `orders` of the group `kitchen-late`.',
    'Make `append` and `read` `synchronized`, and `start` and `end` as well. In `read`: work out until when you wait, and then `while (from == end())`, see how much time is left, give an empty list if it’s none, and otherwise `wait(left)`. While somebody waits, the lock is free for others. `append` calls `notifyAll()`. Take `while`, not `if`: Java may wake you for no reason, and then you look again.',
    'Give each member a small class of its own: its topics, its session, when it was last seen, and its places. Two private methods do the work: `lookAround()` throws out who has been silent for too long, and `deal()` clears all places, counts up the generation and deals. Begin `join`, `beat`, `leave` and `members` with `lookAround()`. Take care that a member who joins once more, and wants the same as before, changes nothing. Otherwise two members would send each other back to `join` for ever.',
    'For `dropBefore`, each `Segment` must know the time of its newest event: note it down where you set the marks. For `compact`, go over all files first and collect the last offset of each key. A `byte[]` is no good as a key in a map, since two of them are never equal. `ByteBuffer.wrap(key)` is. Then let `Segment.keep(…)` write each file anew: collect what stays in a `ByteArrayOutputStream`, call `disc.replace(…)`, and look through the file again for the marks.',
    'A map from the sender to its last number and the offset of that is enough. Fill it in two places: when you append, and when the log is opened. For the second one, read all segments in the constructor. Check the number before you begin a new file, so that a second try really changes nothing.',
  ],
  given: GIVEN,
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        asks('Three songs, and the next one gets the number 3', topic('music'), says('music', 'a', 'Rosalie', 0, 0), says('music', 'b', 'Moonlight', 0, 1), says('music', 'a', 'Diana', 0, 2), hears('music/0/events', ['Rosalie', 'Moonlight', 'Diana'], [0, 1, 2]), ends('music', 0, 3)),
        asks('From the middle, and not more than you want', topic('music'), ...['one', 'two', 'three', 'four'].map(v => say('music', 'a', v)), hears('music/0/events?from=2', ['three', 'four'], [2, 3]), hears('music/0/events?from=1&max=2', ['two', 'three'])),
        asks('The power goes, and everything is still there', topic('music'), say('music', 'a', 'Rosalie'), say('music', 'b', 'Moonlight'), CRASH, hears('music/0/events', ['Rosalie', 'Moonlight'], [0, 1]), says('music', 'a', 'Diana', 0, 2)),
      ),
      ...careful(
        asks('Half an event is cut off', topic('music'), say('music', 'a', 'Rosalie'), say('music', 'b', 'Moonlight'), ['POST /box/crash?lost=5'], hears('music/0/events', ['Rosalie']), says('music', 'a', 'Diana', 0, 1), CRASH, hears('music/0/events', ['Rosalie', 'Diana'], [0, 1])),
        asks('As many bytes as there should be, but some are zeros', topic('music'), say('music', 'a', 'Rosalie'), say('music', 'b', 'Moonlight'), ['POST /box/crash?lost=9&zeros=9'], hears('music/0/events', ['Rosalie']), says('music', 'a', 'Diana', 0, 1), CRASH, hears('music/0/events', ['Rosalie', 'Diana'])),
        asks('Nothing but zeros at the end', topic('music'), say('music', 'a', 'Rosalie'), ['POST /box/crash?zeros=64'], hears('music/0/events', ['Rosalie']), says('music', 'a', 'Diana', 0, 1), CRASH, hears('music/0/events', ['Rosalie', 'Diana'])),
        asks('Even the length is torn', topic('music'), say('music', 'a', 'Rosalie'), ['POST /box/crash?zeros=3'], hears('music/0/events', ['Rosalie']), says('music', 'a', 'Diana', 0, 1), CRASH, hears('music/0/events', ['Rosalie', 'Diana'])),
        asks('No key, no text, and letters from everywhere', topic('music'), say('music', null, 'Zoë 🎷'), say('music', 'a', null), say('music', '', ''), CRASH, ['GET /topics/music/0/events', { that: ({ body }) => (JSON.stringify(body?.map(e => [e.key, e.value])) === '[[null,"Zoë 🎷"],["a",null],["",""]]' ? null : `There should be [null, Zoë 🎷], [a, null] and two empty texts, but there is ${JSON.stringify(body?.map(e => [e.key, e.value]))}.`) }]),
      ),
    ),
    ...step(2,
      ...works(
        asks('When a file is full, the next one begins', topic('music'), fill('music', 23), files('music', 0), fill('music', 1), files('music', 0, 23), fill('music', 40), files('music', 0, 23, 46), ends('music', 0, 64)),
        asks('You don’t notice where one ends and the next begins', topic('music'), fill('music', 22), ...['one', 'two', 'three'].map(v => say('music', 'a', v)), hears('music/0/events?from=22', ['one', 'two', 'three'], [22, 23, 24]), files('music', 0, 23)),
        asks('With a thousand events, reading one takes only a moment', topic('music'), fill('music', 990), ...Array.from({ length: 10 }, (_, i) => say('music', 'a', `song ${i}`)), COUNT, hears('music/0/events?from=995&max=1', ['song 5'], [995]), readAtMost(1100), hears('music/0/events?from=985&max=1', [TEXT], [985]), readAtMost(1100)),
      ),
      ...careful(
        asks('After a crash, it goes on with all files', topic('music'), fill('music', 50), CRASH, files('music', 0, 23, 46), ends('music', 0, 50), says('music', 'a', 'Diana', 0, 50), hears('music/0/events?from=49', [TEXT, 'Diana'], [49, 50])),
        asks('The marks are there after a crash as well', topic('music'), fill('music', 200), CRASH, COUNT, hears('music/0/events?from=182&max=1', [TEXT], [182]), readAtMost(1100)),
        asks('The only event of a new file gets torn', topic('music'), fill('music', 24), files('music', 0, 23), ['POST /box/crash?lost=20'], ends('music', 0, 23), says('music', 'a', 'Diana', 0, 23), hears('music/0/events?from=22', [TEXT, 'Diana'], [22, 23])),
        asks('Partition 1 has nothing to do with partition 10', topic('music', 11), fill('music', 30, { partition: 10 }), CRASH, ends('music', 0, 30, 10), ends('music', 0, 0, 1)),
        asks('Behind the end, there’s nothing', topic('music'), outside('music/0/events?from=1'), say('music', 'a', 'Rosalie'), hears('music/0/events?from=1', []), outside('music/0/events?from=2')),
      ),
    ),
    ...step(3,
      ...works(
        asks('Each key lands where Kafka would put it', topic('music', 3), ...[['0', 2], ['42', 1], ['4711', 1], ['a', 1], ['ab', 2], ['abc', 0], ['abcde', 1], ['order-2', 0]].map(([key, p]) => ['POST /topics/music/events', { send: { key, value: 'x' }, status: 201, that: ({ body }) => (body?.partition === p ? null : `With three partitions, Kafka puts the key ${key} into partition ${p}. Here it’s ${body?.partition}.`) }])),
        asks('Without a key, they take turns', topic('music', 3), ...[0, 1, 2, 0, 1].map((p, i) => says('music', null, `song ${i}`, p, Math.floor(i / 3)))),
      ),
      ...careful(
        asks('With seven, and with keys from everywhere', topic('music', 7), ...[['0', 3], ['42', 3], ['4711', 6], ['a', 5], ['abc', 4], ['order-17', 6], ['ö', 1], ['東京', 2], ['😀', 0], ['', 2]].map(([key, p]) => ['POST /topics/music/events', { send: { key, value: 'x' }, status: 201, that: ({ body }) => (body?.partition === p ? null : `With seven partitions, Kafka puts the key “${key}” into partition ${p}. Here it’s ${body?.partition}.`) }])),
        asks('Keys don’t disturb the turns, and each partition counts for itself', topic('music', 3), says('music', null, 'x', 0, 0), says('music', 'ab', 'x', 2, 0), says('music', null, 'x', 1, 0), says('music', 'ab', 'x', 2, 1), says('music', null, 'x', 2, 2), CRASH, ends('music', 0, 3, 2), ends('music', 0, 1, 0)),
      ),
    ),
    ...step(4,
      ...works(
        asks('A group goes on where it was', topic('music'), ...['one', 'two', 'three'].map(v => say('music', 'a', v)), needles('dancers'), moves('dancers', 'music', 0, 2), needles('dancers', 'music-0 at 2, 1 behind'), CRASH, needles('dancers', 'music-0 at 2, 1 behind'), needles('sleepers')),
        asks('The last move counts, also after a crash', topic('music'), ...['one', 'two', 'three'].map(v => say('music', 'a', v)), moves('dancers', 'music', 0, 1), moves('dancers', 'music', 0, 3), moves('dancers', 'music', 0, 2), moves('cooks', 'music', 0, 0), needles('dancers', 'music-0 at 2, 1 behind'), CRASH, needles('dancers', 'music-0 at 2, 1 behind'), needles('cooks', 'music-0 at 0, 3 behind')),
      ),
      ...careful(
        asks('Two needles never have the same name', topic('orders'), topic('late-orders'), topic('orders-1', 2), say('orders', 'a', 'x'), say('late-orders', 'a', 'x'), moves('kitchen', 'late-orders', 0, 1), needles('kitchen-late'), moves('kitchen-late', 'orders', 0, 0), needles('kitchen', 'late-orders-0 at 1, 0 behind'), needles('kitchen-late', 'orders-0 at 0, 1 behind')),
        asks('A name can have slashes and spaces', topic('music'), say('music', 'a', 'x'), moves('table 5', 'music', 0, 1), CRASH, needles('table%205', 'music-0 at 1, 0 behind')),
      ),
    ),
    ...step(5,
      ...works(
        { name: 'Whoever waits hears it at once', run: async t => {
          await t.http('POST', '/topics', { body: { name: 'music', partitions: 1 } })
          const [heard] = await t.meanwhile(['GET', '/topics/music/0/events?from=0&wait=4000'], [['POST', '/topics/music/events', { body: { key: 'a', value: 'Diana' } }]])
          t.assert.equal(heard.status, 200, 'the status for the one who waits')
          t.assert.ok(heard.body?.[0]?.value === 'Diana', `Diana was played while somebody was waiting, but they got ${JSON.stringify(heard.body)}.`)
          t.assert.ok(heard.ms < 3000, 'It was heard, but only at the very end. Wake them as soon as something comes.')
        } },
        { name: 'If nothing comes, the answer is empty, but not too early', run: async t => {
          await t.http('POST', '/topics', { body: { name: 'music', partitions: 1 } })
          const heard = await t.http('GET', '/topics/music/0/events?wait=1500')
          t.assert.equal(heard.status, 200, 'the status after waiting for nothing')
          t.assert.ok(heard.body?.length === 0, `Nothing was played, so there should be an empty list, but it’s ${JSON.stringify(heard.body)}.`)
          t.assert.ok(heard.ms >= 1400, `It should wait for 1500 milliseconds, but the answer came after ${Math.round(heard.ms)}.`)
        } },
        both('Two songs at the same moment', null, tell('Rosalie'), tell('Moonlight'), async (_, look) => { const got = await look('/topics/music/0/events'); return got?.length === 2 && got[0].offset === 0 && got[1].offset === 1 ? null : `two songs were played, but the log has ${JSON.stringify(got?.map(e => [e.offset, e.value]))}` }),
      ),
      ...careful(
        { name: 'All who wait hear it, not only one', run: async t => {
          await t.http('POST', '/topics', { body: { name: 'music', partitions: 1 } })
          const waiting = ['GET', '/topics/music/0/events?from=0&wait=3000']
          const heard = await t.meanwhile(waiting, [waiting, ['POST', '/topics/music/events', { body: { key: 'a', value: 'Diana' } }]])
          t.assert.ok(heard.slice(0, 2).every(r => r.body?.[0]?.value === 'Diana' && r.ms < 2900), 'Two were waiting for Diana, but only one of them heard it in time.')
        } },
        asks('Whoever has something to hear doesn’t wait', topic('music'), say('music', 'a', 'Diana'), ['GET /topics/music/0/events?wait=4000', { that: ({ body, ms }) => (body?.length === 1 && ms < 1000 ? null : 'There was a song already, so the answer should come at once.') }]),
      ),
    ),
    ...step(6,
      ...works(
        asks('One gets all, two share', topic('music', 3), joins('band', 'ann', ['music'], ['music-0', 'music-1', 'music-2']), joins('band', 'bo', ['music'], ['music-1']), beats('band', 'ann', 409), joins('band', 'ann', ['music'], ['music-0', 'music-2']), beats('band', 'ann'), beats('band', 'bo')),
        asks('Somebody leaves, and the others take over', topic('music', 3), joins('band', 'ann', ['music']), joins('band', 'bo', ['music'], ['music-1']), ['DELETE /groups/band/members/ann'], beats('band', 'bo', 409), joins('band', 'bo', ['music'], ['music-0', 'music-1', 'music-2']), seats('band', { bo: ['music-0', 'music-1', 'music-2'] })),
        asks('Whoever is silent for too long is out', topic('music', 2), joins('band', 'ann', ['music'], undefined, 10000), joins('band', 'bo', ['music'], undefined, 10000), joins('band', 'ann', ['music'], ['music-0'], 10000), wait(6), beats('band', 'bo'), wait(6), beats('band', 'bo', 409), joins('band', 'bo', ['music'], ['music-0', 'music-1']), beats('band', 'ann', 409)),
      ),
      ...careful(
        asks('As long as the heart beats, you’re in', topic('music'), joins('band', 'ann', ['music'], ['music-0'], 5000), ...[1, 2, 3].flatMap(() => [wait(4), beats('band', 'ann')]), wait(6), beats('band', 'ann', 409), seats('band', {})),
        asks('Joining once more disturbs nobody', topic('music', 2), joins('band', 'ann', ['music']), joins('band', 'bo', ['music'], ['music-1']), joins('band', 'ann', ['music'], ['music-0']), joins('band', 'bo', ['music'], ['music-1']), beats('band', 'ann'), ['DELETE /groups/band/members/nobody'], beats('band', 'ann'), beats('band', 'bo')),
        asks('Whoever was thought dead can’t move the needle', topic('music'), say('music', 'a', 'x'), say('music', 'a', 'y'), joins('band', 'ann', ['music'], ['music-0'], 5000), moves('band', 'music', 0, 1, 'ann'), wait(6), joins('band', 'bo', ['music'], ['music-0']), moves('band', 'music', 0, 2, 'bo'), moves('band', 'music', 0, 1, 'ann', 409), needles('band', 'music-0 at 2, 0 behind')),
        asks('Each gets only what it wants, and as fairly as possible', topic('music', 3), topic('news', 2), joins('band', 'ann', ['news', 'music']), joins('band', 'bo', ['music']), joins('band', 'cy', ['news'], ['news-0', 'news-1']), seats('band', { ann: ['music-0', 'music-2'], bo: ['music-1'], cy: ['news-0', 'news-1'] })),
        asks('More members than partitions: somebody gets nothing', topic('music'), joins('band', 'ann', ['music']), joins('band', 'bo', ['music'], []), beats('band', 'bo'), joins('band', 'ann', ['music', 'nothing'], ['music-0'])),
        asks('Whoever wants other topics is dealt in anew', topic('music', 2), topic('news'), joins('band', 'ann', ['music']), joins('band', 'bo', ['music'], ['music-1']), joins('band', 'bo', ['news'], ['news-0']), beats('band', 'ann', 409), joins('band', 'ann', ['music'], ['music-0', 'music-1'])),
      ),
    ),
    ...step(7,
      ...works(
        asks('What’s older than an hour goes, file by file', topic('music'), fill('music', 60), wait(3700), say('music', 'a', 'Diana'), sweep(46), files('music', 46), ends('music', 46, 61), outside('music/0/events?from=45'), hears('music/0/events?from=60', ['Diana'], [60])),
        asks('Of each key, the last word stays', topic('faces', 1, true), ...['Rosalie', 'Moonlight'].flatMap(v => [say('faces', 'ann', v), say('faces', 'bo', v)]), fill('faces', 23), say('faces', 'ann', 'Diana'), sweep(23), hears('faces/0/events?max=1', ['Moonlight'], [3]), hears('faces/0/events?from=26', [TEXT, 'Diana'], [26, 27])),
      ),
      ...careful(
        asks('A file stays whole as long as one event in it is young', topic('music'), fill('music', 10), wait(3700), fill('music', 14), sweep(0), files('music', 0, 23), wait(3700), sweep(23), ends('music', 23, 24), sweep(0), ends('music', 23, 24)),
        asks('It’s gone for good, and the numbers go on', topic('music'), fill('music', 50), wait(3700), sweep(46), CRASH, ends('music', 46, 50), says('music', 'a', 'Diana', 0, 50), outside('music/0/events?from=0')),
        asks('Gaps don’t matter', topic('faces', 1, true), say('faces', 'ann', 'Rosalie'), fill('faces', 60), sweep(45), hears('faces/0/events?from=1&max=2', [TEXT, TEXT], [46, 47]), CRASH, ends('faces', 0, 61), hears('faces/0/events?max=2', ['Rosalie', TEXT], [0, 46]), says('faces', 'ann', 'Diana', 0, 61), sweep(1), hears('faces/0/events?max=1', [TEXT], [46])),
        asks('You still find everything at once', topic('faces', 1, true), say('faces', 'ann', 'Rosalie'), fill('faces', 15), say('faces', 'bo', 'Moonlight'), fill('faces', 30), sweep(22), hears('faces/0/events?from=16&max=1', ['Moonlight'], [16])),
        asks('Nothing is a word, too, and no key is no key', topic('faces', 1, true), say('faces', 'ann', 'Rosalie'), say('faces', 'ann', null), say('faces', null, 'one'), say('faces', null, 'two'), fill('faces', 30), sweep(22), hears('faces/0/events?max=3', [null, 'one', 'two'], [1, 2, 3])),
        asks('The needles are cleared up as well', topic('music'), say('music', 'a', 'Rosalie'), say('music', 'a', 'Diana'), ...Array.from({ length: 40 }, (_, i) => moves('dancers', 'music', 0, i % 2)), moves('cooks', 'music', 0, 0), ['POST /box/sweep', { that: ({ body }) => (body > 10 ? null : `Forty moves of the same needle take up space for nothing, but only ${body} of them have gone.`) }], CRASH, needles('dancers', 'music-0 at 1, 1 behind'), needles('cooks', 'music-0 at 0, 2 behind')),
      ),
    ),
    ...step(8,
      ...works(
        asks('Sent twice, there once', topic('music'), NEXT, numbered('music', 0, 'Rosalie', 0), numbered('music', 1, 'Diana', 1), numbered('music', 1, 'Diana', 1), hears('music/0/events', ['Rosalie', 'Diana'])),
        asks('After a crash, it still knows', topic('music'), NEXT, numbered('music', 0, 'Rosalie', 0), numbered('music', 1, 'Diana', 1), CRASH, numbered('music', 1, 'Diana', 1), numbered('music', 2, 'Moonlight', 2), ends('music', 0, 3)),
        asks('A number is missing', topic('music'), NEXT, numbered('music', 0, 'Rosalie', 0), numbered('music', 2, 'Moonlight', null), numbered('music', 1, 'Diana', 1), numbered('music', 2, 'Moonlight', 2), ends('music', 0, 3)),
      ),
      ...careful(
        asks('An even older one is known, too', topic('music'), NEXT, ...['Rosalie', 'Diana', 'Moonlight'].map((v, i) => numbered('music', i, v, i)), numbered('music', 0, 'Rosalie', -1), numbered('music', 1, 'Diana', -1), numbered('music', 3, 'Rosalie', 3), ends('music', 0, 4)),
        asks('Each sender and each partition counts for itself', topic('music', 2), ['POST /topics/music/events', { send: { key: 'a', value: 'x', partition: 0, sender: 7, number: 0 }, status: 201, has: { offset: 0 } }], ['POST /topics/music/events', { send: { key: 'a', value: 'x', partition: 0, sender: 8, number: 5 }, status: 201, has: { offset: 1 } }], ['POST /topics/music/events', { send: { key: 'a', value: 'x', partition: 1, sender: 7, number: 0 }, status: 201, has: { offset: 0 } }], ['POST /topics/music/events', { send: { key: 'a', value: 'x', partition: 0, sender: 7, number: 1 }, status: 201, has: { offset: 2 } }]),
        asks('Whoever has no number may say the same thing twice', topic('music'), says('music', 'a', 'Diana', 0, 0), says('music', 'a', 'Diana', 0, 1), CRASH, says('music', 'a', 'Diana', 0, 2)),
        asks('A second try doesn’t even begin a new file', topic('music'), NEXT, fill('music', 22), numbered('music', 0, TEXT, 22, { key: 'NL7' }), numbered('music', 0, TEXT, 22, { key: 'NL7' }), files('music', 0), ends('music', 0, 23)),
      ),
    ),
    ...tidy(
      ['Nobody stands at the door and asks', (_, own) => !/Thread\.sleep|\.sleep\(/.test(own['Log.java'] ?? ''), 'In `Log`, somebody sleeps and looks again. Use `wait` and `notifyAll`, and the news is there at once.'],
      ['Finding a file isn’t searching', (_, own) => /floor(Key|Entry)|headMap|tailMap/.test(own['Log.java'] ?? ''), 'Let the `TreeMap` find the file with `floorKey`. With a hundred thousand files, a loop over all of them takes too long.'],
      ['Every time comes from the watch', (_, own) => !/currentTimeMillis|Instant\.now/.test((own['Group.java'] ?? '') + (own['Needles.java'] ?? '')), 'In `Group` and `Needles`, ask `watch.millis()` for the time. Otherwise nobody can turn it forward.'],
    ),
  ],
  hints: [
    'Watch the page. Each record shows its grooves, and the needles show where the groups are. Play a few songs, pull the plug, and see whether everything comes back in its place.',
    'If an event is missing or there twice, write a line of log in `Segment` for each `look(at)`: the place, the length, and the offset. You’ll see at once where it goes off the track. Most often, one place is 8 bytes too early, because the head was forgotten.',
    'If something is only wrong after a crash, compare what you do when you append with what you do when you open the file. The marks, the next offset, the newest time, the senders: whatever is noted on the one way has to be noted on the other as well. It’s best if both go through the same method.',
  ],
  takeaway: 'A log is a very simple thing, and a mighty one: write at the end, number everything, and let each reader keep its own place. You’ve built files, partitions, groups and safe repeats on top of it, and so you know what Kafka does when it’s in trouble at three in the morning.',
  ideas: [
    'Keep no more than so many bytes: `jukebox.keep-bytes`. It’s like `dropBefore`, only that you add up the sizes from the end. Kafka does it with `retention.bytes`, and most people who run it are glad about it one day.',
    'Ring a bell when a group falls behind: every few seconds, look at the lag of each needle, and if it has grown three times in a row, write a warning into the log. That’s the number that people really watch with Kafka.',
    'Two boxes are better than one. Let a second Jukebox read all topics of the first, like an ordinary group, and write them down with the same offsets. When the first one breaks, you go on with the second. You’ll soon find the hard question: what about the events that it hadn’t read yet?',
    'Press the files. Instead of one event at a time, write twenty as a parcel, and run it through a `GZIPOutputStream`. Kafka does the same, and saves two thirds of the space with ordinary JSON.',
  ],
  interview: [
    ['What is Kafka, in your own words?', 'A log that several computers share. You write events at the end, each gets a number, and nothing is changed any more. Readers keep only one number, namely how far they’ve got. That’s why ten groups can read the same events without disturbing each other, and why you can go back and read them again. In a classical queue, an event is gone once somebody has taken it.'],
    ['Why is Kafka so fast, though it writes everything to disk?', 'It only writes at the end and mostly reads in order, and discs are very good at that. Whatever was written a moment ago is still in the memory of the system, so readers who keep up don’t touch the disk at all. On top of that, it sends events in parcels, and passes them on without looking inside.'],
    ['How does it find event 5,000,000 without searching?', 'A partition is cut into files, and each file’s name is the first offset in it. So a look at a sorted map says which file it is. Beside each file, there’s an index with a mark every 4 kilobytes. From the nearest mark on, it reads a few events and it’s there. The index is so small that it stays in memory.'],
    ['In which order do events arrive?', 'Within a partition, in the order they were written. Between partitions, there’s no order at all. So whatever belongs together needs the same key, for example the number of the order. The price is that one key can’t be spread over several members, and that the number of partitions shouldn’t change later, as keys move then.'],
    ['What happens when a member of a group dies?', 'It doesn’t send heartbeats any more. After the session timeout, the group throws it out, deals the partitions anew, and counts up the generation. The new owner begins at the last committed offset, so it may do some events a second time. If the old one was only asleep and wakes up, its commits are refused because it still has the old generation.'],
    ['How does an idempotent producer avoid duplicates?', 'It gets an id and numbers its events for each partition. The broker remembers the last numbers. If one comes again, it answers as if all was well, but writes nothing. If one is missing, it refuses. That covers repeats by the producer itself. If your app sends the same thing twice, it gets two numbers, and you still need a unique id in the event.'],
    ['When would you use compaction, and when retention?', 'Retention throws away what’s old, and suits things that have happened: clicks, orders, measurements. Compaction keeps the last event for each key and suits a state: the current address, the current price. A new service can read such a topic from the start and knows everything it needs. To delete a key, you send it with no value, a tombstone.'],
  ],
  readme: NOTES,
  home: HOME,
}
