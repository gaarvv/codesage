// The build of module 6: a Redis of one's own. Each check is a talk with it, written the way redis-cli
// shows it, so that `npm run check:spring -- ember` can have the same talk with the real one.
import { asks, careful, step, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

/** Types these lines, and compares what comes back: ['GET ada', '"36"']. Anything else is a request of its own. */
const talk = lines => lines.map(([line, says, more]) => (/^(GET|POST) \//.test(line) ? [line, says ?? {}] : ['POST /api/command', { send: { line }, that: ({ body }) => (body?.says === says ? null : `After “${line}”, it should say ${says}, but it says ${body?.says ?? 'nothing'}.${more ? ` ${more}` : ''}`) }]))
const chat = (name, ...lines) => asks(name, ...talk(lines))
const wait = seconds => [`POST /api/clock/${seconds}`]
const CRASH = ['POST /api/crash']
const OK = 'OK'
const NOTHING = '(nil)'
const whole = n => `(integer) ${n}`
const text = t => `"${t}"`
const list = (...all) => all.map((t, i) => `${i + 1}) "${t}"`).join('\n')
const no = why => `(error) ${why}`
const WRONG = no('WRONGTYPE Operation against a key holding the wrong kind of value')
const NUMBER = no('ERR value is not an integer or out of range')
const few = name => no(`ERR wrong number of arguments for '${name}' command`)

const size = t => new TextEncoder().encode(t).length
/** A command as it goes over the cable. */
const wire = (...words) => `*${words.length}\r\n${words.map(w => `$${size(w)}\r\n${w}\r\n`).join('')}`
const plain = t => t.replaceAll('\r\n', '⏎')
/** Sends exactly this, and compares exactly what comes back. */
const sends = (raw, back) => ['POST /api/wire', { send: { raw }, that: ({ body }) => (body?.raw === back ? null : `For ${plain(raw)} there should come back ${back ? plain(back) : 'nothing'}, but it was ${body?.raw ? plain(body.raw) : 'nothing'}. (⏎ stands for \\r\\n.)`) }]

const table = (put, remove, want) => ['POST /api/table', { send: { put, remove }, has: want }]
const many = (n, name = i => `key-${i}`) => Array.from({ length: n }, (_, i) => name(i))
const fill = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => [`SET k${from + i} ${from + i}`, OK])
/** Which keys are in the memory, the last used first. */
const keys = (...want) => ['GET /api/memory', { that: ({ body }) => { const has = body?.items?.map(i => i.key).join(' ') ?? ''; return has === want.join(' ') ? null : `From the last used to the longest unused, there should be: ${want.join(' ') || 'nothing'}. There is: ${has || 'nothing'}.` } }]
const down = (from, to) => Array.from({ length: from - to + 1 }, (_, i) => `k${from - i}`)
const inMemory = n => ['GET /api/memory', { that: ({ body }) => (body?.items?.length === n ? null : `There should be ${n} in the memory now, but there ${body?.items?.length === 1 ? 'is 1' : `are ${body?.items?.length}`}.`) }]
const onPaper = raw => ['GET /api/paper', { that: ({ body }) => (body?.raw === raw ? null : `On the paper, there should be ${raw ? plain(raw) : 'nothing'}, but there is ${body?.raw ? plain(body.raw) : 'nothing'}.`) }]

/** Two of them give a command to one Ember at the same moment. */
const both = (name, before, first, second, judge) => ({
  name, hereOnly: true,
  run: t => t.together({
    start: async ({ make }) => { const ember = await make('Ember', await make('MemoryPaper'), await make('Watch'), 24); for (const words of before) await ember.run(words); return ember },
    callers: [['Ada', e => e.run(first)], ['Bo', e => (second ? e.run(second) : e.items())]],
    judge: async (_, ember) => judge(async (...words) => (await ember.run(words)).shown()),
  }),
})

export default {
  page,
  intro: 'Nearly every big website keeps something in Redis: logins, baskets, counters, whatever has to be there at once. It’s so fast because everything is in the memory, and it doesn’t lose it when the power goes. Today you build your own. It’s called Ember, and by the end, the real `redis-cli` can talk to it and won’t notice the difference. On the page, every key is a coal. It glows when it’s used, and cools down while others are.',
  steps: [
    'Build the table. `HashTable` works like the drawers that you know, but for values of any type, and it **grows**. It begins with 8 drawers. If there are as many keys as drawers when a new key comes in, it takes twice as many drawers first, and everybody moves. `remove` takes a key out, and gives back its value. `values()` gives all of them.',
    'Texts and numbers. First let `Store` find, put, remove and list its items with your table. Then teach `Ember` these commands: `SET key text`, `GET key`, `DEL key …`, `EXISTS key …`, `INCR key`, `INCRBY key number`, `APPEND key text`, `STRLEN key`, `KEYS pattern` and `DBSIZE`. `DEL` and `EXISTS` say how many there were. `INCR` begins at 0, and `APPEND` with nothing. It says how long the text is now, in bytes, just like `STRLEN`. `KEYS` sorts by name, and a `*` at the end stands for anything.',
    'Let things burn out. `SET key text EX 10` keeps it for ten seconds. `EXPIRE key 10` does that for a key that’s there already (1, or 0 if it isn’t), and `PERSIST key` takes the time away again. `TTL key` says how many seconds are left, rounded: -1 if it stays for ever, -2 if it’s not there. Whatever is over is gone, for every command. `sweep()` also finds those that nobody asks about. A new `SET` forgets the old time, while `INCR` and `APPEND` keep it.',
    'Lists. `LPUSH key text …` and `RPUSH` put something on at the left or right, and say how long the list is now. `LPOP` and `RPOP` take one off. `LLEN` counts, and `LRANGE key first last` shows a part: 0 is the first, and -1 the last. A list that has become empty is gone. `TYPE key` says `string`, `list` or `none`. If a command doesn’t fit the kind, it’s a `WRONGTYPE Operation against a key holding the wrong kind of value`.',
    'One after the other. Five hundred visitors come at the same moment, and each of them is an `INCR`. Then the counter has to say 500. The real Redis does one command after the other, and never two at once. So let Ember do that, too.',
    'Make room. There are never more than `most` keys. When a new one would be too many, the one goes that nobody has used for the longest time. Don’t search for it. Keep a **queue** instead: every `Item` knows its two neighbours, and whatever is used moves to the front. `items()` walks along the queue, from the last used to the longest unused.',
    'Speak Redis. `Wire.write` makes bytes of a reply: `+OK`, `-ERR …`, `:42`, `$3` and then the three bytes, `$-1` for nothing, and `*2` for two replies that follow. Each line ends with `\\r\\n`. `Wire.command` does it for a command, which is a `*` with a `$` for each word. `Wire.read` reads one: `null` if nothing comes any more, and an `EOFException` if it breaks off in the middle. If something else comes, throw a `WireException`: `expected \'$\', got \'x\'` or `invalid bulk length`. A command without words is skipped.',
    'Survive a crash. Whatever has changed something goes onto the `paper`, as `Wire.command` writes it. When Ember starts, it does all of that again. If the last command was cut off, that half is thrown away, and the paper is cut there. “In ten seconds” means nothing tomorrow, so write down the moment: `SET key text PXAT 1767…` and `PEXPIREAT key 1767…`. Ember has to understand both. And whatever the store throws out **by itself** is written down as a `DEL`.',
    'Write it anew. After a thousand `INCR`, there are a thousand lines on the paper for a single number. `BGREWRITEAOF` takes a fresh paper, with only what it takes to get to where things are now. It answers `Background append only file rewriting started`.',
  ],
  tips: [
    'Take your `Drawers` from this module, and put a `V` where the number was. The array is `private Entry<V>[] drawers = array(8);`, with `array` returning `(Entry<V>[]) new Entry[size]`. When it grows, remember `at.next` before you hang `at` somewhere else, or you’ll lose the rest of the chain. For `remove`, walk with two names: `before` and `at`.',
    'Add each command in two places: in `WORDS` and in the `switch`. Two helpers save a lot of work: `number(text)`, which throws `new CommandException("ERR value is not an integer or out of range")`, and `text(item)`, which gives the text or `null`. `DEL` is `words.stream().skip(1).filter(this::delete).count()`.',
    'One method in `Store` is enough: `isOver(item)`. In `find`, look, and if it’s over, remove it and answer `null`. Let every command get its items through `find`, and all of them are right at once. Milliseconds to seconds, rounded: `(item.until - watch.millis() + 500) / 1000`. `KEYS` and `DBSIZE` can simply sweep first.',
    '`Row` is there already, with a `LinkedList` in it: `addFirst`, `addLast`, `removeFirst`, `removeLast`. Write a helper `row(item)`, like the one for texts, that throws for the wrong kind. For `LRANGE`, add the size to negative places, then don’t go below 0 or beyond the end, and only then take `subList(from, to + 1)`.',
    'One word in front of `run` does it. But `items()`, `sweep()` and `drawers()` also look into the table while others are changing it, so they need the same lock.',
    'Give `Item` two fields, `newer` and `older`, and `Store` the two ends, `newest` and `oldest`. Write two small methods: `hook(item)` puts it at the front, and `unhook(item)` takes it out and lets its neighbours take each other’s hands. Draw it on paper, with one, two and three items. Then `find` is unhook and hook, and making room is one look at `oldest`.',
    'Write to a `ByteArrayOutputStream`. A helper `line(out, text)` adds the `\\r\\n`. In `$3`, the number counts bytes, so make the bytes first. For reading: one character says what comes, then a helper `length(in)` reads digits up to `\\r`, and swallows the `\\n`. `readNBytes` tells you with a shorter array that the stream has ended.',
    'A helper `note(String... words)` appends to the paper, and each command that changes something calls it at the end. Read the paper in the constructor with `Wire.read` and `run`. While reading, `note` must be silent, and the store must not throw out anything by itself. All of that is on the paper already, at the right place. `all.length - in.available()` tells you how far you’ve got.',
    'Sweep first. Then go through `store.items()`, and write one `SET` or one `RPUSH` for each, with its time. Begin with the oldest, so that the queue is the same after a crash. Collect it all in a `ByteArrayOutputStream`, and give it to `paper.replace` at once.',
  ],
  given: GIVEN,
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        asks('Three keys go in, and one comes out again', table(['ada', 'bo', 'cleo'], ['bo', 'dan'], { size: 2, removed: ['1', 'null'], found: ['0', 'null', '2'], values: [0, 2] })),
        asks('It grows with its keys', table(many(8), [], { size: 8, drawers: 8 }), table(many(9), [], { size: 9, drawers: 16 }), table(many(100), [], { size: 100, drawers: 128, found: many(100, String), values: many(100, i => i) })),
      ),
      ...careful(
        asks('Four keys in one drawer', table(['AaAa', 'BBBB', 'AaBB', 'BBAa'], ['BBBB'], { size: 3, removed: ['1'], found: ['0', 'null', '2', '3'] }), table(['AaAa', 'BBBB', 'AaBB', 'BBAa'], ['AaAa', 'BBAa', 'AaAa'], { size: 2, removed: ['0', '3', 'null'], found: ['null', '1', '2', 'null'] })),
        asks('The same key again isn’t a new one', table(['a', 'b', 'a'], [], { size: 2, found: ['2', '1', '2'], values: [1, 2] }), table([...many(8), 'key-3'], [], { size: 8, drawers: 8 })),
        asks('Even the smallest number of all finds its drawer', table(['polygenelubricants', 'ada'], ['polygenelubricants'], { size: 1, removed: ['0'], found: ['null', '1'] })),
      ),
    ),
    ...step(2,
      ...works(
        chat('What you SET, you GET', ['SET name "Ada Lovelace"', OK], ['GET name', text('Ada Lovelace')], ['GET nobody', NOTHING]),
        chat('A new text takes the place of the old one', ['SET a 1', OK], ['SET a 2', OK], ['GET a', text(2)], ['DBSIZE', whole(1)]),
        chat('DEL and EXISTS count', ['SET a 1', OK], ['SET b 2', OK], ['EXISTS a b c', whole(2)], ['DEL a c', whole(1)], ['EXISTS a', whole(0)], ['GET a', NOTHING], ['DBSIZE', whole(1)]),
        chat('Counting', ['INCR visits', whole(1)], ['INCR visits', whole(2)], ['INCRBY visits 40', whole(42)], ['INCRBY visits -2', whole(40)], ['GET visits', text(40)]),
        chat('Adding to a text', ['APPEND log one', whole(3)], ['APPEND log ,two', whole(7)], ['GET log', text('one,two')], ['STRLEN log', whole(7)]),
        chat('KEYS finds them by how they begin', ['SET user:2 Bo', OK], ['SET user:1 Ada', OK], ['SET queue 3', OK], ['KEYS user:*', list('user:1', 'user:2')], ['KEYS *', list('queue', 'user:1', 'user:2')], ['KEYS queue', list('queue')], ['KEYS x*', '(empty array)']),
      ),
      ...careful(
        chat('You can’t count a name', ['SET name Ada', OK], ['INCR name', NUMBER], ['INCRBY name 5', NUMBER], ['INCRBY visits many', NUMBER], ['GET name', text('Ada')], ['EXISTS visits', whole(0)]),
        chat('A length is in bytes', ['SET name Zoë', OK], ['STRLEN name', whole(4)], ['APPEND name 🚂', whole(8)], ['STRLEN nobody', whole(0)]),
        chat('Small letters are fine', ['set a 1', OK], ['Get a', text(1)], ['get A', NOTHING]),
        chat('A word too many, or one too few', ['SET a', few('set')], ['GET', few('get')], ['GET a b', few('get')], ['DBSIZE a', few('dbsize')], ['DEL', few('del')], ['INCRBY a', few('incrby')]),
        chat('An empty text is a text, too', ['SET a ""', OK], ['GET a', text('')], ['EXISTS a', whole(1)], ['EXISTS a a', whole(2)], ['DEL a a', whole(1)]),
      ),
    ),
    ...step(3,
      ...works(
        chat('After ten seconds, it’s gone', ['SET code 4711 EX 10', OK], wait(8), ['GET code', text(4711)], wait(3), ['GET code', NOTHING], ['EXISTS code', whole(0)]),
        chat('TTL counts down', ['SET a 1 EX 10', OK], ['TTL a', whole(10)], wait(4), ['TTL a', whole(6)], ['SET b 1', OK], ['TTL b', whole(-1)], ['TTL nobody', whole(-2)]),
        chat('EXPIRE and PERSIST', ['SET a 1', OK], ['EXPIRE a 10', whole(1)], ['TTL a', whole(10)], ['PERSIST a', whole(1)], ['PERSIST a', whole(0)], ['TTL a', whole(-1)], ['EXPIRE nobody 10', whole(0)], ['PERSIST nobody', whole(0)]),
        chat('The broom finds what nobody asks about', ['SET a 1 EX 5', OK], ['SET b 1 EX 5', OK], ['SET c 1', OK], wait(6), inMemory(3), ['POST /api/sweep', { body: 2 }], inMemory(1), ['POST /api/sweep', { body: 0 }]),
      ),
      ...careful(
        chat('A new SET forgets the time, INCR and APPEND don’t', ['SET a 1 EX 10', OK], ['INCR a', whole(2)], ['APPEND a 0', whole(2)], ['TTL a', whole(10)], ['SET a 1', OK], ['TTL a', whole(-1)]),
        chat('For every command, what’s over is gone', ['SET n 5 EX 5', OK], ['SET t hi EX 5', OK], ['SET a 1', OK], wait(6), ['KEYS *', list('a')], ['DBSIZE', whole(1)], ['TTL n', whole(-2)], ['INCR n', whole(1)], ['TTL n', whole(-1)], ['APPEND t you', whole(3)], ['DEL t', whole(1)]),
        chat('One question is enough to throw it out', ['SET a 1 EX 5', OK], ['SET b 1', OK], wait(6), inMemory(2), ['GET a', NOTHING], inMemory(1)),
        chat('A time that makes no sense', ['SET a 1', OK], ['SET a 2 EX 0', no('ERR invalid expire time in \'set\' command')], ['SET a 2 EX -5', no('ERR invalid expire time in \'set\' command')], ['SET a 2 EX soon', NUMBER], ['SET a 2 EX', no('ERR syntax error')], ['SET a 2 FOR 10', no('ERR syntax error')], ['EXPIRE a soon', NUMBER], ['GET a', text(1)]),
        chat('EXPIRE with a time that’s already over', ['SET a 1', OK], ['EXPIRE a -1', whole(1)], ['EXISTS a', whole(0)]),
      ),
    ),
    ...step(4,
      ...works(
        chat('First come, first served', ['RPUSH queue ada bo', whole(2)], ['RPUSH queue cleo', whole(3)], ['LPOP queue', text('ada')], ['LLEN queue', whole(2)], ['LRANGE queue 0 -1', list('bo', 'cleo')]),
        chat('The last one on top', ['LPUSH pile 1 2 3', whole(3)], ['LRANGE pile 0 -1', list(3, 2, 1)], ['LPOP pile', text(3)], ['RPOP pile', text(1)], ['LRANGE pile 0 -1', list(2)]),
        chat('Parts of a list', ['RPUSH l a b c d e', whole(5)], ['LRANGE l 0 1', list('a', 'b')], ['LRANGE l 1 3', list('b', 'c', 'd')], ['LRANGE l -2 -1', list('d', 'e')]),
        chat('Of which kind is it?', ['RPUSH l a', whole(1)], ['SET t a', OK], ['TYPE l', 'list'], ['TYPE t', 'string'], ['TYPE nobody', 'none']),
      ),
      ...careful(
        chat('Beyond the ends, there’s nothing', ['RPUSH l a b c', whole(3)], ['LRANGE l 0 100', list('a', 'b', 'c')], ['LRANGE l -100 0', list('a')], ['LRANGE l 5 10', '(empty array)'], ['LRANGE l 2 1', '(empty array)'], ['LRANGE nobody 0 -1', '(empty array)'], ['LRANGE l one 2', NUMBER]),
        chat('An empty list is no list', ['RPUSH l a', whole(1)], ['RPOP l', text('a')], ['EXISTS l', whole(0)], ['LPOP l', NOTHING], ['LLEN l', whole(0)], inMemory(0)),
        chat('A text isn’t a list, and a list isn’t a text', ['SET t hi', OK], ['LPUSH t a', WRONG], ['LPOP t', WRONG], ['LLEN t', WRONG], ['LRANGE t 0 -1', WRONG], ['GET t', text('hi')], ['RPUSH l a', whole(1)], ['GET l', WRONG], ['INCR l', WRONG], ['APPEND l a', WRONG], ['STRLEN l', WRONG], ['LRANGE l 0 -1', list('a')]),
        chat('A list can be replaced, deleted, and burn out', ['RPUSH l a', whole(1)], ['EXPIRE l 5', whole(1)], ['RPUSH l b', whole(2)], ['TTL l', whole(5)], wait(6), ['LLEN l', whole(0)], ['RPUSH l c', whole(1)], ['SET l text', OK], ['TYPE l', 'string'], ['DEL l', whole(1)]),
      ),
    ),
    ...step(5,
      ...works(
        chat('500 visitors at once are 500', ['POST /api/rush/500', { body: { says: text(500) } }]),
        both('Two visitors come at the same moment', [], ['INCR', 'visits'], ['INCR', 'visits'], async say => { const now = await say('GET', 'visits'); return now === '"2"' ? null : `two visitors came, but the counter says ${now}` }),
      ),
      ...careful(
        both('Two people take the last one from a list', [['RPUSH', 'q', 'a', 'b']], ['LPOP', 'q'], ['LPOP', 'q'], async say => { const left = await say('LLEN', 'q'); return left === '(integer) 0' ? null : `both took one of two, but LLEN says ${left}` }),
        both('The page looks while somebody writes', [['SET', 'a', '1']], ['SET', 'b', '1'], null, async say => { const n = await say('DBSIZE'); return n === '(integer) 2' ? null : `there should be two keys, but DBSIZE says ${n}` }),
      ),
    ),
    ...step(6,
      ...works(
        chat('With 24 places, the 25th takes the oldest one’s', ...fill(1, 24), inMemory(24), ['SET k25 25', OK], inMemory(24), ['GET k1', NOTHING], ['GET k2', text(2)], ['GET k25', text(25)]),
        chat('Whoever is used stays', ...fill(1, 24), ['GET k1', text(1)], ['INCR k2', whole(3)], ['SET k25 25', OK], ['SET k26 26', OK], ['EXISTS k1 k2', whole(2)], ['EXISTS k3 k4', whole(0)]),
        chat('The queue, from the last used to the longest unused', ...fill(1, 5), keys('k5', 'k4', 'k3', 'k2', 'k1'), ['GET k3', text(3)], keys('k3', 'k5', 'k4', 'k2', 'k1'), ['GET k1', text(1)], keys('k1', 'k3', 'k5', 'k4', 'k2'), ['GET k1', text(1)], keys('k1', 'k3', 'k5', 'k4', 'k2')),
      ),
      ...careful(
        chat('A new text for an old key throws nobody out', ...fill(1, 24), ['SET k5 new', OK], ['APPEND k6 !', whole(2)], inMemory(24), ['EXISTS k1', whole(1)]),
        chat('Somebody leaves at the front, at the end and in the middle', ...fill(1, 5), ['DEL k5', whole(1)], ['DEL k1', whole(1)], ['DEL k3', whole(1)], keys('k4', 'k2'), ['DEL k2', whole(1)], ['DEL k4', whole(1)], keys(), ['SET a 1', OK], ['SET b 1', OK], keys('b', 'a')),
        chat('Whatever was over leaves the queue as well', ['SET a 1 EX 5', OK], ...fill(1, 3), ['EXPIRE k2 5', whole(1)], wait(6), ['POST /api/sweep', { body: 2 }], keys('k3', 'k1'), ['SET b 1', OK], keys('b', 'k3', 'k1')),
        chat('Lists take up a place, too', ...fill(1, 24), ['RPUSH q a', whole(1)], ['RPUSH q b', whole(2)], inMemory(24), ['EXISTS k1', whole(0)], ['EXISTS k2', whole(1)]),
      ),
    ),
    ...step(7,
      ...works(
        asks('PING, over the cable', sends(wire('PING'), '+PONG\r\n')),
        asks('Every kind of reply', sends(wire('SET', 'ada', '36'), '+OK\r\n'), sends(wire('GET', 'ada'), '$2\r\n36\r\n'), sends(wire('GET', 'nobody'), '$-1\r\n'), sends(wire('INCR', 'ada'), ':37\r\n'), sends(wire('RPUSH', 'q', 'a', 'bcd'), ':2\r\n'), sends(wire('LRANGE', 'q', '0', '-1'), '*2\r\n$1\r\na\r\n$3\r\nbcd\r\n'), sends(wire('LRANGE', 'q', '7', '8'), '*0\r\n'), sends(wire('INCR', 'q'), '-WRONGTYPE Operation against a key holding the wrong kind of value\r\n')),
        asks('Several commands in one go', sends(wire('SET', 'a', '1') + wire('INCR', 'a') + wire('GET', 'a'), '+OK\r\n:2\r\n$1\r\n2\r\n')),
      ),
      ...careful(
        asks('Bytes, not letters', sends(wire('SET', 'name', 'Zoë 🚂'), '+OK\r\n'), sends(wire('GET', 'name') + wire('PING'), '$9\r\nZoë 🚂\r\n+PONG\r\n')),
        asks('In a text, there can be anything', sends(wire('SET', 'a', 'one\r\ntwo $5\r\n*1'), '+OK\r\n'), sends(wire('GET', 'a'), '$15\r\none\r\ntwo $5\r\n*1\r\n'), sends(wire('ECHO', ''), '$0\r\n\r\n')),
        asks('A command without words gets no answer', sends(`*0\r\n${wire('PING')}`, '+PONG\r\n'), sends('', '')),
        asks('Whoever hangs up in the middle gets none either', ...['*', '*2', '*2\r\n$3\r\nGET\r\n', '*1\r\n$4\r\nPI', '*1\r\n$4\r\nPING', '*1\r\n$4\r\nPING\r'].map(raw => sends(raw, '')), sends(`${wire('PING')}*1\r\n$4`, '+PONG\r\n')),
        asks('Whoever doesn’t keep to the rules is told so', sends('*1\r\nPING\r\n', '-ERR Protocol error: expected \'$\', got \'P\'\r\n'), sends('*1\r\n$four\r\nPING\r\n', '-ERR Protocol error: invalid bulk length\r\n'), sends('*1\r\n$-4\r\nPING\r\n', '-ERR Protocol error: invalid bulk length\r\n')),
      ),
    ),
    ...step(8,
      ...works(
        chat('After a crash, everything is back', ['SET name Ada', OK], ['INCR visits', whole(1)], ['INCR visits', whole(2)], ['RPUSH q a b c', whole(3)], ['LPOP q', text('a')], ['APPEND name !', whole(4)], ['SET old 1', OK], ['DEL old', whole(1)], CRASH, ['GET name', text('Ada!')], ['GET visits', text(2)], ['LRANGE q 0 -1', list('b', 'c')], ['EXISTS old', whole(0)], ['DBSIZE', whole(3)]),
        chat('Half a command at the end is thrown away', ['SET a 1', OK], ['SET b 2', OK], ['POST /api/crash?lost=5'], ['GET a', text(1)], ['GET b', NOTHING], ['SET c 3', OK], CRASH, ['GET a', text(1)], ['GET c', text(3)], ['DBSIZE', whole(2)]),
        chat('Time goes on while the power is out', ['SET a 1 EX 10', OK], ['SET b 1', OK], ['EXPIRE b 20', whole(1)], wait(4), CRASH, ['TTL a', whole(6)], ['TTL b', whole(16)], wait(7), CRASH, ['GET a', NOTHING], ['TTL b', whole(9)]),
      ),
      ...careful(
        chat('Only what changes something is written down', ['SET a 1', OK], onPaper(wire('SET', 'a', '1')), ['GET a', text(1)], ['EXISTS a', whole(1)], ['TTL a', whole(-1)], ['INCR nothing extra', few('incr')], ['LPUSH a b', WRONG], ['DEL nobody', whole(0)], ['LPOP nobody', NOTHING], ['PERSIST a', whole(0)], ['EXPIRE nobody 5', whole(0)], onPaper(wire('SET', 'a', '1'))),
        chat('Reading the paper doesn’t write on it', ['SET a 1', OK], ['INCR a', whole(2)], CRASH, CRASH, ['GET a', text(2)], ['GET /api/paper', { that: ({ body }) => (body?.raw?.split('SET').length === 2 ? null : 'SET was typed once, so it should be on the paper once, however often the power goes.') }]),
        chat('Nothing that was over comes back to life', ['SET a x EX 5', OK], ['APPEND a y', whole(2)], ['SET n 5 EX 5', OK], wait(6), ['INCR n', whole(1)], CRASH, ['GET a', NOTHING], ['GET n', text(1)], ['TTL n', whole(-1)]),
        chat('Whoever had to go stays away', ...fill(1, 24), ['GET k1', text(1)], ['SET k25 25', OK], CRASH, ['EXISTS k1 k25', whole(2)], ['EXISTS k2', whole(0)], ['DBSIZE', whole(24)]),
        chat('Cut off after the text, but before its time', ['SET a 1', OK], ['SET a 2 EX 10', OK], ['POST /api/crash?lost=1'], ['GET a', text(1)], ['TTL a', whole(-1)]),
      ),
    ),
    ...step(9,
      ...works(
        chat('Thirty visitors, one line', ...Array.from({ length: 30 }, (_, i) => ['INCR visits', whole(i + 1)]), ['BGREWRITEAOF', 'Background append only file rewriting started'], ['GET /api/paper', { that: ({ body }) => (body?.raw?.length <= 40 ? null : `For one number, 35 bytes are enough, but there are ${body?.raw?.length}.`) }], CRASH, ['GET visits', text(30)]),
        chat('Everything is on the new paper', ['SET a 1 EX 100', OK], ['RPUSH q x y z', whole(3)], ['LPOP q', text('x')], ['SET b "two words"', OK], ['DEL b', whole(1)], ['SET c "two words"', OK], ['BGREWRITEAOF', 'Background append only file rewriting started'], CRASH, ['GET a', text(1)], ['TTL a', whole(100)], ['LRANGE q 0 -1', list('y', 'z')], ['GET c', text('two words')], ['DBSIZE', whole(3)]),
      ),
      ...careful(
        chat('The queue is the same afterwards', ...fill(1, 5), ['GET k2', text(2)], ['BGREWRITEAOF', 'Background append only file rewriting started'], keys('k2', 'k5', 'k4', 'k3', 'k1'), CRASH, keys('k2', 'k5', 'k4', 'k3', 'k1')),
        chat('And it goes on from there', ['SET a 1', OK], ['BGREWRITEAOF', 'Background append only file rewriting started'], ['INCR a', whole(2)], ['SET b 1', OK], CRASH, ['GET a', text(2)], ['GET b', text(1)]),
        chat('What’s over doesn’t get onto it', ['SET a 1 EX 5', OK], ['SET b 1', OK], wait(6), ['BGREWRITEAOF', 'Background append only file rewriting started'], onPaper(wire('SET', 'b', '1'))),
      ),
    ),
    ...tidy(
      ['The table is your own', (_, files) => !/\b\w*(Map|Set)\b/.test((files['HashTable.java'] ?? '').replace(/HashTable/g, '')), 'In `HashTable`, there’s still a map or a set from Java. Do it with an array and chains.'],
      ['Making room takes one look', (_, files) => !/Comparator|\.sorted\(|\.min\(|\.max\(/.test(files['Store.java'] ?? ''), 'Don’t search for the oldest one. With a million keys, each `SET` would look at all of them. At the end of your queue, it’s waiting already.'],
      ['Every time comes from the watch', code => !/currentTimeMillis|Instant\.now|LocalDateTime\.now/.test(code.replace(/class Watch[\s\S]*?\n}/, '')), 'Ask `watch.millis()` for the time. Otherwise nobody can turn it forward, and a test for an hour takes an hour.'],
    ),
  ],
  hints: [
    'Watch the page. A coal that should be gone but still glows, or a crash that puts out too much, shows you which step isn’t right yet. The paper on the right shows what was written down.',
    'If a check complains about a command, type the same lines into Ember yourself. After each, look at the hearth and at the paper. The mistake is in the first line where one of them isn’t what you expect.',
    'If something is lost after a crash, compare the paper with what you did. Is a command missing? Then nobody calls `note`. Is it there twice? Then it was written again while reading. Is it there, but has no effect? Then the store threw it out while reading.',
  ],
  takeaway: 'A table, a queue, a clock and a sheet of paper: that’s a database. You’ve seen all its secrets now, and PostgreSQL and Kafka keep a paper like yours as well.',
  ideas: [
    'Teach it `SET key text NX`: only if there’s no such key yet. That’s how several servers agree on who may do something. It’s three lines, and a very popular interview question.',
    'Add a third kind of value: `HSET ada city Calder`, `HGET ada city`, `HGETALL ada`. Since `Stored` is sealed, Java shows you every place that has to know about it.',
    'Let people listen: `SUBSCRIBE news` keeps the line open, and whoever says `PUBLISH news hello` reaches all of them. With that, you can build a chat.',
  ],
  interview: [
    ['How does a hash map find something so quickly?', 'It makes a number out of the key, and the number says which drawer to open. There are only one or two keys in it, and it compares them with equals. So it doesn’t matter whether there are ten keys or ten million. When it gets crowded, it takes twice as many drawers and moves everybody. That one insert is slow, but it hardly ever happens.'],
    ['How would you build a cache that throws out what was used the longest time ago?', 'A hash map to find things, and a doubly linked list for the order. The map leads to the item, and the item knows its neighbours. So it can be moved to the front without searching, and the one to throw out is always at the end. Both take the same time, however big the cache is. In Java, a LinkedHashMap with access order does the same.'],
    ['Redis does only one command at a time. Why is it so fast anyway?', 'Everything is in the memory, so a command takes about a microsecond. Waiting for the network takes far longer, and it does that for all connections at once. In return, it needs no locks, and INCR can’t lose a visitor. The price: one slow command, like KEYS on ten million keys, keeps everybody waiting.'],
    ['How does a database survive a power cut?', 'It writes each change to the end of a file before it says OK, and does everything again after the start. Writing at the end is quick, and if the last entry is cut off, you notice and drop it. In Redis that’s the append-only file, in PostgreSQL the write-ahead log. How much can be lost depends on how often the file is really forced onto the disk: after each command, or once per second.'],
    ['Why must the log not say “expires in 10 seconds”?', 'Because nobody knows when it will be read. After a crash, each key would get another ten seconds. So the log has the moment itself. In general, a log must lead to the same result whenever it’s played: no relative times, no random numbers, and what the server decided by itself has to be in it as well.'],
    ['A key has expired. When does it really leave the memory?', 'Either when somebody asks for it, because then we look at the clock first. Or when the sweeper comes by, since there are keys that nobody ever asks for again. With only the first, the memory fills up with dead keys. With only the second, people would see things that are already over.'],
  ],
  readme: NOTES,
  home: HOME,
}
