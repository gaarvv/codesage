// The build of module 7: a small Git. The hashes in the checks come from the real one, and
// tests/spring-boot/twig.mjs plays whole histories with both of them.
import { asks, careful, step, tidy, works } from '../../../checks.js'
import { HOME, NOTES } from './home.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const SOUP = '4 potatoes\n1 onion\n1 l water\nsalt\n'
const ONE = { 'soup.txt': SOUP, 'shopping.txt': 'potatoes\nonions\n' }
const MORE = SOUP.replace('1 onion', '2 onions')
const TWO = { ...ONE, 'soup.txt': MORE }
const HOT = { ...TWO, 'soup.txt': `${MORE}chili\n` }
const BREAD = { ...TWO, 'shopping.txt': 'potatoes\nonions\nbread\n' }
/** The first of January 2026. */
const T = 1767225600
// What the real Git calls these five commits.
const FIRST = '9bee6e82f31a190514d41a88504c8634021ec224'
const SECOND = 'be98258a25bb690df35ac92f80814870669857e1'
const SPICY = 'becc9a7cade9e6d858274d26277d234119ffef00'
const BAKED = '350c2f7aee7cf03a48ee645132335043405926f0'
const JOINED = '17cadc197930b85188e73805812a5d59fa510b7a'

const show = v => JSON.stringify(v)
const short = hash => `${hash}`.slice(0, 7)
const commit = (branch, author, minute, message, files, want = {}, more = {}) => ['POST /api/commits', { send: { branch, author, message, files, time: T + 60 * minute, ...more }, status: 201, ...want }]
const first = want => commit('main', 'Ada', 0, 'Write down the soup', ONE, want)
const second = want => commit('main', 'Bo', 1, 'More onions', TWO, want)
const branch = (name, at, want = {}) => ['POST /api/branches', { send: { name, at }, status: 201, ...want }]
const merge = (into, from, minute, want) => ['POST /api/merges', { send: { into, from, author: 'Ada', time: T + 60 * minute }, ...want }]
/** Two branches, and both have gone on: on spicy with the soup, on main with the shopping list. */
const FORKED = [first(), second(), branch('spicy', 'main'), commit('spicy', 'Cleo', 2, 'Make it hot', HOT), commit('main', 'Ada', 3, 'Bread as well', BREAD)]
/** A commit must have exactly this hash, or something in it is different. */
const named = (hash, parents) => ({ that: ({ body }) => (show(body?.parents) !== show(parents) ? `Before this commit, there should be ${parents.length ? parents.map(short).join(' and ') : 'none'}, but parents is ${show(body?.parents?.map(short))}.` : body.hash === hash ? null : `Git calls this commit ${short(hash)}, and yours is ${short(body.hash)}. Something in it is different: the tree, the commits before it, the author, the time or the message.`) })
const files = (at, want) => [`GET /api/commits/${at}/files`, { body: want }]
const messages = (...want) => ({ that: ({ body }) => (show(body?.commits?.map(c => c.message)) === show(want) ? null : `On this page, there should be ${want.map(m => `“${m}”`).join(', ') || 'nothing'}. There is ${body?.commits?.map(c => `“${c.message}”`).join(', ') || 'nothing'}.`) })
/** How often the database may be asked. */
const few = (most, why) => ({ queries }) => (queries > most ? `This asked the database ${queries} times. ${most} are plenty. ${why}` : null)
const both = (...all) => reply => all.map(f => f(reply)).find(Boolean) ?? null

const long = (n, line = i => `line ${i}`) => Array.from({ length: n }, (_, i) => `${line(i)}\n`).join('')
const lines = text => text.split(/(?<=\n)/).filter(Boolean)
/** The most lines that two texts can share. */
function shared(a, b) {
  let row = new Array(b.length + 1).fill(0)
  for (const x of a) { const next = [0]; b.forEach((y, j) => next.push(x === y ? row[j] + 1 : Math.max(next[j], row[j + 1]))); row = next }
  return row.at(-1)
}
/** A comparison is right if both texts can be read from it, and if it keeps as many lines as possible. */
function explains(found, before, after) {
  if (!Array.isArray(found)) return `There should be a list of lines, but it’s ${show(found)}.`
  const part = (...kinds) => found.filter(l => kinds.includes(l.kind)).map(l => l.text).join('')
  if (part('SAME', 'GONE') !== before) return `SAME and GONE together should be the old text ${show(before)}, but they are ${show(part('SAME', 'GONE'))}.`
  if (part('SAME', 'NEW') !== after) return `SAME and NEW together should be the new text ${show(after)}, but they are ${show(part('SAME', 'NEW'))}.`
  const kept = found.filter(l => l.kind === 'SAME').length
  const most = shared(lines(before), lines(after))
  return kept === most ? null : `${most} lines can stay, but only ${kept} are SAME.`
}
const compared = (before, after) => ['POST /api/compare', { send: { before, after }, that: ({ body }) => explains(body, before, after) }]
/** What a commit has done: { 'soup.txt': [before, after] }, and nothing else. */
const changed = (at, want, more = () => null) => [`GET /api/commits/${at}/changes`, { that: reply => {
  const names = reply.body?.map?.(f => f.path)
  if (show(names) !== show(Object.keys(want))) return `Only ${Object.keys(want).join(' and ') || 'nothing'} should be in there, but it’s ${names?.join(', ') || 'nothing'}.`
  for (const f of reply.body) { const wrong = explains(f.lines, ...want[f.path]); if (wrong) return `${f.path}: ${wrong}` }
  return more(reply)
} }]

const MANY = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`page-${String(i + 1).padStart(2, '0')}.txt`, `This is page ${i + 1}.\n`]))
/** The same soup, changed in one line on each branch. */
const clash = (mine, theirs, before = SOUP) => [commit('main', 'Ada', 0, 'Soup', { 'soup.txt': before }), branch('other', 'main'), commit('main', 'Ada', 1, 'Mine', mine), commit('other', 'Bo', 2, 'Theirs', theirs)]
const stuck = (path, text) => ({ status: 409, body: { outcome: 'CONFLICT', commit: null, conflicts: { [path]: text } } })

export default {
  page,
  intro: 'You use Git every day, and now you’ll build it. Yours is called Twig, and it isn’t a toy: it counts as the real Git does, byte by byte. So each of your commits gets the very same hash that Git would give it. At home, the real `git clone` can fetch from your server, and won’t notice who wrote it. On the page, every commit is a leaf on a twig.',
  steps: [
    'Give a text its name. `Hash.of` makes a SHA-1 of the kind, a space, the number of bytes, a zero (`\\0`) and the content. For `hello` with a line break, that’s `blob 6\\0hello\\n`. Turn `Blob` into an entity, write its table in `V1__texts.sql` (a text has up to 100,000 characters), and finish `keep` and `text`. The same text twice is stored once. A hash that nobody knows is a `NotFound`.',
    'Make a commit. `Tree`, `Entry`, `Commit` and `Branch` get their tables in `V2__commits.sql`. The first commit makes its branch as well. Each one after that points to the one before, and moves the branch on. A branch that doesn’t exist is a `NotFound`, unless there’s no commit at all yet. If the files are the same as in the last commit, it’s `Refused`. And a tree that was there before isn’t stored again.',
    'Find it again. `find` takes the name of a branch, or the beginning of a hash with at least four characters. If two commits begin like that, it’s `Refused`, and if there’s none, `NotFound`. `files` gives back all files of a commit with their texts, and asks the database at most four times, even for a hundred files.',
    'Show how it got there: `log` gives one page of the history, the newest first. `total` is the number of all commits up to this one, and `pages` how many pages that makes. A page behind the end is empty. However long the history is, five questions to the database are enough.',
    'Compare two texts line by line. `Lines.compare` says for each line whether it’s `SAME`, `GONE` or `NEW`, in the order of the text. As many lines as possible must stay the same: that’s the difference between a good comparison and “everything has changed”.',
    'What has a commit done? `changes` compares it with the one before, and lists the files that are different, sorted by name. A new file has only `NEW` lines, a deleted one only `GONE`. The very first commit is compared with nothing. Only load texts of files that have changed.',
    'Branches. `branch` makes a new one at a commit (`Refused` if the name is taken), and `branches` lists all by name. Then `merge`. If the other branch has nothing new, it’s `UP_TO_DATE`. If only the other one has gone on, move this one along: `FORWARD`. If both have, find the last commit that they share, and look at each file: who has changed it since then? Then make a commit with **two** parents, and the message `Merge branch \'spicy\'`. For the second parent, `V3__merges.sql` adds a column.',
    'Both have changed the same file. Put it together line by line, with the shared one as the measure. If both have changed the same place, nobody but a human can decide. Then it’s a `CONFLICT`: nothing is saved, and `conflicts` has the text with the marks `<<<<<<< main`, `=======` and `>>>>>>> spicy`. If one has deleted a file that the other has changed, that’s a conflict too, with the text that’s left. Whoever has solved it sends a commit with `merges`, the name of the other branch.',
  ],
  tips: [
    '`MessageDigest.getInstance("SHA-1")` counts bytes: feed it with `update`, and finish with `digest(content)`. `HexFormat.of().formatHex(…)` makes the 40 letters. The length is `content.length`, not the length of the text: “ü” has two bytes. Without a script, or with a column that’s missing, the app doesn’t start, and says why.',
    'Column names: `madeAt` becomes `made_at`, and a link `tree` becomes `tree_hash`. The table of `Commit` should be called `commits`, as `commit` is a word of SQL: `@Table(name = "commits")`. A new number for each `Entry` is written `id bigint generated by default as identity primary key`. For the hash of the tree, sort the files in a `TreeMap` from name to blob hash, and give it to `Format.tree`.',
    'Derived queries can do it: `findTop2ByHashStartingWith(String start)`. Two are enough to know that it’s more than one. For the files, write a `@Query` with `JOIN FETCH e.blob`, so that all texts come along at once.',
    'Following `getParent()` from commit to commit is one question for each. Instead, fetch only what you need to find the way: a record `Step(String hash, String parent, String merged, Instant madeAt)`, for all commits at once. Walk through them in the memory, and then load the ones on the page with `findAllById`.',
    'Make a table: `same[i][j]` is how many lines the rest of the old text from `i` and the rest of the new one from `j` can share. Fill it from the back. If two lines are equal, it’s one more than at `[i + 1][j + 1]`, otherwise the bigger one of `[i + 1][j]` and `[i][j + 1]`. Then walk from the front, always to where the bigger number is.',
    'Take two maps from file name to blob hash, before and after. Whoever has the same hash hasn’t changed: that’s what the hashes are for. Only then fetch the texts, all in one go with `findAllById`. For a link that’s lazy, `getBlob().getHash()` asks nobody.',
    'The history of a commit now has two ways back, so use a `PriorityQueue` with the newest on top, and a `Set` of those that you’ve been to. The last shared commit is the first one in their history that’s also in yours. For each file there are three texts: `was`, `mine` and `other`. If `other` equals `was`, keep `mine`, and the other way round.',
    'Compare the old text with each of the two, and note for each old line where it stands now, or -1. A line that all three have is a safe place to stand. Between two of those, there are three pieces: old, mine and theirs. If theirs is the old one, take mine, and so on. If all three are different, it’s a conflict.',
  ],
  given: GIVEN,
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        asks('A text gets the name that Git would give it', ['POST /api/texts', { send: { text: 'hello\n' }, body: { hash: 'ce013625030ba8dba906f756967f9e9ca394464a', text: 'hello\n' } }], ['POST /api/texts', { send: { text: '' }, has: { hash: 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391' } }]),
        asks('And can be found under it', ['POST /api/texts', { send: { text: SOUP }, keep: (kept, { body }) => { kept.hash = body.hash } }], [kept => `GET /api/texts/${kept.hash}`, { has: { text: SOUP } }]),
      ),
      ...careful(
        asks('It counts bytes, not letters', ['POST /api/texts', { send: { text: 'Grüße 🌱\n' }, has: { hash: 'a65a2a0dd36d0747b1f4178639270bf0ea419700' } }], ['GET /api/texts/a65a2a0dd36d0747b1f4178639270bf0ea419700', { has: { text: 'Grüße 🌱\n' } }]),
        asks('The same text twice is fine, and a long one too', ...[1, 2].map(() => ['POST /api/texts', { send: { text: 'hello\n' }, has: { hash: 'ce013625030ba8dba906f756967f9e9ca394464a' } }]), ['POST /api/texts', { send: { text: long(2500) }, keep: (kept, { body }) => { kept.hash = body.hash } }], [kept => `GET /api/texts/${kept.hash}`, { has: { text: long(2500) } }]),
        asks('A text that nobody has kept is a 404', ['GET /api/texts/ce013625030ba8dba906f756967f9e9ca394464a', { status: 404 }]),
      ),
    ),
    ...step(2,
      ...works(
        asks('The first commit has the hash that Git would give it', first(named(FIRST, []))),
        asks('The second one points to the first', first(), second(named(SECOND, [FIRST]))),
        asks('Nothing new, no commit', first(), commit('main', 'Bo', 5, 'Nothing', ONE, { status: 409 })),
      ),
      ...careful(
        asks('Everything can go back to how it was', first(), second(), commit('main', 'Ada', 2, 'Back again', ONE, { has: { message: 'Back again', parents: [SECOND] } })),
        asks('Two files may have the same text', commit('main', 'Ada', 0, 'Twins', { 'a.txt': 'hello\n', 'b.txt': 'hello\n' }, { has: { parents: [] } })),
        asks('There’s no commit on a branch that doesn’t exist', first(), commit('mian', 'Bo', 1, 'A typo', TWO, { status: 404 })),
      ),
    ),
    ...step(3,
      ...works(
        asks('Find it by its branch', first(), second(), ['GET /api/commits/main', { has: { hash: SECOND, author: 'Bo', message: 'More onions' } }]),
        asks('Or by the beginning of its hash', first(), second(), [`GET /api/commits/${short(FIRST)}`, { has: { hash: FIRST, author: 'Ada', madeAt: '2026-01-01T00:00:00Z' } }], [`GET /api/commits/${FIRST}`, { has: { hash: FIRST } }]),
        asks('All files are there, of today and of before', first(), second(), files('main', TWO), files(short(FIRST), ONE)),
      ),
      ...careful(
        asks('Whoever isn’t there is a 404, and three letters aren’t enough', first(), ['GET /api/commits/spicy', { status: 404 }], ['GET /api/commits/abcdef', { status: 404 }], ['GET /api/commits/9be', { status: 404 }]),
        // Two hashes that begin alike: it took a search through 737,497 seconds to find this one.
        asks('Two commits that begin alike are a 409', first(), ['POST /api/commits', { send: { branch: 'main', author: 'Bo', message: 'More onions', files: TWO, time: T + 737497 }, status: 201 }], ['GET /api/commits/9bee6', { status: 409 }], ['GET /api/commits/9bee69', { has: { message: 'More onions' } }]),
        asks('Twelve files, and no more than four questions', commit('main', 'Ada', 0, 'A book', MANY), ['GET /api/commits/main/files', { body: MANY, that: few(4, 'Does each file ask for its own text?') }]),
      ),
    ),
    ...step(4,
      ...works(
        asks('The newest first', first(), second(), commit('main', 'Ada', 2, 'Bread as well', BREAD), ['GET /api/commits/main/log', { has: { page: 0, pages: 1, total: 3 }, ...messages('Bread as well', 'More onions', 'Write down the soup') }]),
        asks('From an older commit, there’s only what was before it', first(), second(), [`GET /api/commits/${FIRST}/log`, { has: { total: 1 }, ...messages('Write down the soup') }]),
        asks('Page by page', ...[0, 1, 2, 3, 4].map(i => commit('main', 'Ada', i, `Day ${i + 1}`, { 'diary.txt': long(i + 1) })), ['GET /api/commits/main/log?page=1&size=2', { has: { page: 1, pages: 3, total: 5 }, ...messages('Day 3', 'Day 2') }], ['GET /api/commits/main/log?page=2&size=2', messages('Day 1')], ['GET /api/commits/main/log?page=7&size=2', { has: { total: 5 }, ...messages() }]),
      ),
      ...careful(
        asks('A long history needs no more questions than a short one', ...Array.from({ length: 25 }, (_, i) => commit('main', 'Ada', i, `Day ${i + 1}`, { 'diary.txt': `day ${i + 1}\n` })), ['GET /api/commits/main/log?size=30', { has: { total: 25 }, that: both(messages(...Array.from({ length: 25 }, (_, i) => `Day ${25 - i}`)).that, few(5, 'Does each commit ask for the one before it?')) }]),
      ),
    ),
    ...step(5,
      ...works(
        asks('One line has changed', ['POST /api/compare', { send: { before: SOUP, after: MORE }, that: ({ body }) => explains(body, SOUP, MORE) }]),
        asks('Something new in the middle, and something gone at the end', compared('a\nb\nc\nd\n', 'a\nx\nb\nc\n'), compared('one\ntwo\nthree\n', 'three\none\ntwo\n')),
      ),
      ...careful(
        asks('With nothing, everything is new or gone', compared('', 'a\nb\n'), compared('a\nb\n', ''), compared('', '')),
        asks('A line without a break at its end is another line', compared('a\nb', 'a\nb\n')),
        asks('As many lines as possible stay', compared('a\nb\nc\na\nb\nb\na\n', 'c\nb\na\nb\na\nc\n'), compared(long(9, i => i % 3), long(11, i => i % 2))),
        asks('Long texts don’t take for ever', compared(long(70, i => `old ${i % 11}`), long(80, i => `old ${i % 7}`))),
      ),
    ),
    ...step(6,
      ...works(
        asks('What the second commit has done', first(), second(), changed('main', { 'soup.txt': [SOUP, MORE] })),
        asks('Files that come and go', first(), commit('main', 'Bo', 1, 'Only a drink', { 'soup.txt': SOUP, 'tea.txt': 'water\n' }), changed('main', { 'shopping.txt': [ONE['shopping.txt'], ''], 'tea.txt': ['', 'water\n'] })),
        asks('In the first commit, everything is new', first(), changed(short(FIRST), { 'shopping.txt': ['', ONE['shopping.txt']], 'soup.txt': ['', SOUP] })),
      ),
      ...careful(
        asks('Three of twelve files, and no more than eight questions', commit('main', 'Ada', 0, 'A book', MANY), commit('main', 'Ada', 1, 'Corrected', { ...MANY, 'page-02.txt': 'Page 2\n', 'page-05.txt': 'Page 5\n', 'page-11.txt': 'Page 11\n' }), changed('main', { 'page-02.txt': [MANY['page-02.txt'], 'Page 2\n'], 'page-05.txt': [MANY['page-05.txt'], 'Page 5\n'], 'page-11.txt': [MANY['page-11.txt'], 'Page 11\n'] }, few(8, 'Fetch all the texts that you need in one go.'))),
      ),
    ),
    ...step(7,
      ...works(
        asks('A branch goes its own way', first(), second(), branch('spicy', 'main', { body: { name: 'spicy', head: SECOND } }), commit('spicy', 'Cleo', 2, 'Make it hot', HOT, named(SPICY, [SECOND])), ['GET /api/branches', { body: [{ name: 'main', head: SECOND }, { name: 'spicy', head: SPICY }] }], files('main', TWO), files('spicy', HOT)),
        asks('Only the other one has gone on', first(), branch('spicy', 'main'), commit('spicy', 'Bo', 1, 'More onions', TWO), merge('main', 'spicy', 9, { has: { outcome: 'FORWARD', commit: { hash: SECOND } } }), files('main', TWO), merge('main', 'spicy', 10, { has: { outcome: 'UP_TO_DATE', commit: { hash: SECOND } } })),
        asks('Both have gone on, with different files', ...FORKED, merge('main', 'spicy', 4, { that: ({ body }) => (body?.outcome === 'MERGED' ? named(JOINED, [BAKED, SPICY]).that({ body: body.commit }) : `The outcome should be MERGED, but it’s ${body?.outcome}.`) }), files('main', { ...HOT, ...BREAD, 'soup.txt': HOT['soup.txt'] }), files('spicy', HOT)),
      ),
      ...careful(
        asks('After that, the history has both sides, and everybody once', ...FORKED, merge('main', 'spicy', 4, {}), ['GET /api/commits/main/log', { has: { total: 5 }, that: both(messages("Merge branch 'spicy'", 'Bread as well', 'Make it hot', 'More onions', 'Write down the soup').that, few(5, 'Does each commit ask for the one before it?')) }]),
        asks('It goes on with what they shared last', ...FORKED, merge('main', 'spicy', 4, {}), commit('spicy', 'Cleo', 5, 'Tea', { ...HOT, 'tea.txt': 'water\n' }), merge('main', 'spicy', 6, { has: { outcome: 'MERGED' } }), files('main', { ...HOT, 'shopping.txt': BREAD['shopping.txt'], 'tea.txt': 'water\n' })),
        asks('What one has deleted stays deleted', first(), branch('spicy', 'main'), commit('spicy', 'Cleo', 1, 'No list', { 'soup.txt': SOUP }), commit('main', 'Bo', 2, 'More onions', TWO), merge('main', 'spicy', 3, { has: { outcome: 'MERGED' } }), files('main', { 'soup.txt': MORE })),
        asks('Each name is there once, and from nowhere no branch grows', first(), branch('main', 'main', { status: 409 }), branch('tea', 'nowhere', { status: 404 }), merge('main', 'nowhere', 1, { status: 404 }), merge('nowhere', 'main', 1, { status: 404 })),
      ),
    ),
    ...step(8,
      ...works(
        asks('Two places in one file fit together', ...clash({ 'soup.txt': `2 carrots\n${SOUP}` }, { 'soup.txt': SOUP.replace('salt', 'salt and pepper') }), merge('main', 'other', 3, { has: { outcome: 'MERGED' } }), files('main', { 'soup.txt': `2 carrots\n${SOUP.replace('salt', 'salt and pepper')}` })),
        asks('The same place is a conflict, and nothing is saved', ...clash({ 'soup.txt': MORE }, { 'soup.txt': SOUP.replace('1 onion', '1 leek') }), merge('main', 'other', 3, stuck('soup.txt', '4 potatoes\n<<<<<<< main\n2 onions\n=======\n1 leek\n>>>>>>> other\n1 l water\nsalt\n')), files('main', { 'soup.txt': MORE }), ['GET /api/commits/main', { has: { message: 'Mine' } }]),
        asks('Solve it, and it’s merged', ...clash({ 'soup.txt': MORE }, { 'soup.txt': SOUP.replace('1 onion', '1 leek') }), merge('main', 'other', 3, { status: 409 }), commit('main', 'Ada', 4, 'Both of them', { 'soup.txt': SOUP.replace('1 onion', '2 onions\n1 leek') }, { that: ({ body }) => (body?.parents?.length === 2 ? null : `A commit with merges has two parents, but this one has ${body?.parents?.length}.`) }, { merges: 'other' }), merge('main', 'other', 5, { has: { outcome: 'UP_TO_DATE' } })),
      ),
      ...careful(
        asks('Both have done the same, so there’s nothing to argue about', ...clash({ 'soup.txt': MORE, 'tea.txt': 'water\n' }, { 'soup.txt': MORE, 'tea.txt': 'water\n', 'more.txt': 'bread\n' }), merge('main', 'other', 3, { has: { outcome: 'MERGED' } }), files('main', { 'soup.txt': MORE, 'tea.txt': 'water\n', 'more.txt': 'bread\n' })),
        asks('Two lines right next to each other are a conflict, as in Git', ...clash({ 'soup.txt': MORE }, { 'soup.txt': SOUP.replace('1 l', '2 l') }), merge('main', 'other', 3, stuck('soup.txt', '4 potatoes\n<<<<<<< main\n2 onions\n1 l water\n=======\n1 onion\n2 l water\n>>>>>>> other\nsalt\n'))),
        asks('One deletes it, the other one changes it', ...clash({ 'tea.txt': 'water\n' }, { 'soup.txt': MORE }), merge('main', 'other', 3, stuck('soup.txt', MORE))),
        asks('A file that’s new on both sides, without a line break at the end', ...clash({ 'soup.txt': SOUP, 'tea.txt': 'green' }, { 'soup.txt': SOUP, 'tea.txt': 'black' }), merge('main', 'other', 3, stuck('tea.txt', '<<<<<<< main\ngreen\n=======\nblack\n>>>>>>> other\n'))),
      ),
    ),
    ...tidy(
      ['Links wait until somebody needs them', code => (code.match(/@ManyToOne\b/g) ?? []).length === (code.match(/@ManyToOne\s*\([^)]*LAZY[^)]*\)/g) ?? []).length, 'Without `fetch = FetchType.LAZY`, each commit brings the one before it, and that one the one before… back to the very first.'],
      ['Nobody loads a whole table of texts', (_, files) => !/\b(blobs|entries|trees|commits)\.findAll\(\s*\)/i.test(files['Twig.java'] ?? ''), 'With ten thousand commits, `findAll()` fetches them all, just to show you twenty. Ask for what you need, and only for that.'],
      ['Comparing has nothing to do with the database', (_, files) => !/Repository|@Entity|@Service|@Transactional/.test(files['Lines.java'] ?? ''), '`Lines` takes two lists and gives one back. Keep it like that, and you can test it without starting Spring.'],
    ),
  ],
  hints: [
    'If the app doesn’t start, read the last lines of the log. “missing table” or “missing column” means that an entity and your script don’t fit together.',
    'If a hash is wrong, look at one thing after the other: first the hash of a text, then the tree, then the commit. The first one that’s wrong is where the mistake is.',
    'If it asks too often, look at the log below the results: it shows every question. The same line again and again, one for each file or each commit, is what you’re looking for.',
  ],
  takeaway: 'You’ve built the thing that every developer uses each day, and it speaks the same language as the original. Now you know what a commit is, what a merge does, and how to keep a history in a database without drowning it in questions.',
  ideas: [
    'Folders. In the real Git, a tree can contain other trees, with the mode `40000`. That’s why a change in one folder leaves the hashes of all the others as they are.',
    'Who wrote this line? `blame` goes back through the history, and finds the commit that brought each line of a file. You have all that you need for it.',
    'Two people commit to the same branch in the same second. One of the two gets lost! In module 8 you’ll learn how `@Version` on `Branch` finds that out.',
  ],
  interview: [
    ['Why does Git use a hash as a name, and not a number?', 'Because everybody can work it out alone, without asking a server. The same content has the same name everywhere, so it’s stored only once, and you see at once whether two things are equal. And if a single bit breaks on the way, the name no longer fits.'],
    ['Can you change an old commit?', 'No. Its hash is made of its content, and the hash of the one before is part of that. If you change something, you get another commit, and new ones for everything after it. That’s why you never rewrite a history that others already have.'],
    ['What is a branch?', 'A name for one commit, nothing else. Making one costs a single row. The commits don’t even know to which branch they belong.'],
    ['How does a merge know who has changed what?', 'With three texts: both sides, and the last commit that they share. If one side is still as it was, the other one wins. With only two texts, nobody could tell whether a line was added here or deleted there.'],
    ['What was the N+1 problem in this project?', 'Following `getParent()` from commit to commit: one question for each. For 25 commits that’s barely noticed, for 100,000 it’s the end. I fetch hashes and parents of all commits in one question, find the way in memory, and load only the page that’s shown.'],
    ['And if there are a million commits?', 'Then even that one question gets too big. A database can walk along a chain by itself, with `WITH RECURSIVE`. The real Git writes a file, the commit graph, that has only parents and dates. It’s the same idea as my `Step`, prepared in advance.'],
  ],
  readme: NOTES,
  home: HOME,
}
