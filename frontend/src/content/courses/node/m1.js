// Module 1: the JavaScript that servers are made of.
import { ask, careful, tidy, works } from '../../checks.js'
import { film, travel, watch } from '../../film.js'
import { calls, check, refuses } from './parts.js'

const lessons = {
  'node-values': {
    mode: 'write', file: 'fare.js',
    story: 'Before anyone buys a ticket, they want to know what it costs. The machine on platform 1 is waiting for you to tell it.',
    learn: [
      '`const` gives a value a name that never points to anything else. Use `let` only when the name must change later.',
      'A **function** takes values in, and hands one back with `return`. After `return`, it stops.',
      '`if (age < 16) { … }` runs its block only when the test is true. Compare with `===`, never with `==`, which mixes up texts and numbers.',
      'Numbers can have a point: `7 / 2` is `3.5`. `Math.floor(3.5)` rounds down to `3`.',
    ],
    example: `function parking(hours, member) {
  const full = hours * 3 + 1
  if (member) {
    return Math.floor(full / 2)
  }
  return full
}

console.log(parking(4, false))
console.log(parking(4, true))`,
    visual: watch(
      [9, 'Somebody parks for 4 hours, and isn’t a member.', { hours: '4', member: 'false' }],
      [2, 'Work out the full price, and give it a name.', { full: '13' }],
      [3, '`member` is false, so the block is skipped.'],
      [6, 'The function hands back the full price.', { answer: '13' }],
      [10, 'The same call for a member starts afresh.', { member: 'true', answer: undefined }],
      [4, 'Half of 13 is 6.5. Rounded down, that’s 6, and the function stops here.', { answer: '6' }],
    ),
    task: 'Finish `fare(zones, age)`. The full fare is 4 for each zone plus 2 for booking. Under 16 pays half, rounded down.',
    starter: `function fare(zones, age) {

}

// This lets the checks use your function. You'll learn how it works soon.
module.exports = { fare }
`,
    solution: `function fare(zones, age) {
  const full = zones * 4 + 2
  if (age < 16) {
    return Math.floor(full / 2)
  }
  return full
}

module.exports = { fare }
`,
    tests: [
      calls('An adult pays 14 for 3 zones', 'fare', [[3, 40], 14]),
      calls('A child of 15 pays 7', 'fare', [[3, 15], 7]),
      calls('At 16 you pay the full fare', 'fare', [[2, 16], 10]),
      check('It gives the price back, and doesn’t only print it', ({ exports, assert }) => assert.equal(typeof exports.fare(1, 30), 'number', 'the type of what comes back')),
    ],
    hints: ['Work out the full fare first: `const full = zones * 4 + 2`.', 'Then ask `if (age < 16)`, and return half of it from inside the block.', 'Round down with `Math.floor(full / 2)`. After the block, `return full`.'],
    takeaway: 'Small functions that take values in and hand one back are the easiest code there is to test.',
  },

  'node-objects': {
    mode: 'write', file: 'ticket.js',
    story: 'A ticket is more than a price. It has a passenger, a train and maybe a seat, and the inspector wants it all on one line.',
    learn: [
      'An **object** keeps values together under names: `{ train: \'Kestrel\', seat: \'12A\' }`. Read one with `ticket.train`.',
      'Take several out at once: `const { train, seat } = ticket`. That also works right in the brackets of a function.',
      '`ticket.passenger?.name` gives `undefined` instead of crashing when there’s no passenger. `value ?? \'none\'` fills in for `null` and `undefined`.',
      '`{ ...ticket, seat: \'4C\' }` makes a copy with one thing changed. The old object stays as it was.',
    ],
    example: `const dog = { name: 'Rex', owner: { city: 'Westry' } }
const cat = { name: 'Tom' }

function tag({ name, owner }) {
  return \`\${name} from \${owner?.city ?? 'nowhere'}\`
}

console.log(tag(dog))
console.log(tag(cat))

const older = { ...dog, name: 'Old Rex' }
console.log(older.name, dog.name)`,
    visual: watch(
      [1, 'An object can hold another object.', { dog: '{ name, owner }' }],
      [[4, 8], '`tag` takes `name` and `owner` out of the dog, right in its brackets.', { name: 'Rex', owner: '{ city }' }],
      [5, 'The owner is there, so `?.city` reads the city.', { answer: 'Rex from Westry' }],
      [[4, 9], 'The cat has no owner.', { name: 'Tom', owner: 'undefined', answer: undefined }],
      [5, '`?.` stops politely, and `??` fills the gap.', { answer: 'Tom from nowhere' }],
      [11, 'The copy has a new name. The first object doesn’t notice.', { older: 'Old Rex', dog: 'Rex', name: undefined, owner: undefined, answer: undefined }],
    ),
    task: 'Write `line(ticket)`, which returns text like `Ada on Kestrel, seat 12A`. Without a seat, it ends in `no seat`, and without a passenger it starts with `Guest`. Then write `upgrade(ticket)`, which returns a copy where `class` is `first`.',
    starter: `// A ticket: { train: 'Kestrel', seat: '12A', passenger: { name: 'Ada' }, class: 'standard' }

function line(ticket) {

}

function upgrade(ticket) {

}

module.exports = { line, upgrade }
`,
    solution: `function line({ train, seat, passenger }) {
  const name = passenger?.name ?? 'Guest'
  const place = seat ? \`seat \${seat}\` : 'no seat'
  return \`\${name} on \${train}, \${place}\`
}

function upgrade(ticket) {
  return { ...ticket, class: 'first' }
}

module.exports = { line, upgrade }
`,
    tests: [
      calls('A full ticket fits on one line', 'line', [[{ train: 'Kestrel', seat: '12A', passenger: { name: 'Ada' } }], 'Ada on Kestrel, seat 12A']),
      calls('A ticket without a seat', 'line', [[{ train: 'Wren', passenger: { name: 'Bo' } }], 'Bo on Wren, no seat'], [[{ train: 'Wren', seat: null, passenger: { name: 'Bo' } }], 'Bo on Wren, no seat']),
      calls('A ticket without a passenger', 'line', [[{ train: 'Wren', seat: '3B' }], 'Guest on Wren, seat 3B']),
      calls('An upgraded ticket keeps the rest', 'upgrade', [[{ train: 'Wren', class: 'standard' }], { train: 'Wren', class: 'first' }]),
      check('The old ticket isn’t changed', ({ exports, assert }) => { const ticket = { train: 'Wren', class: 'standard' }; exports.upgrade(ticket); assert.equal(ticket.class, 'standard', 'the class of the old ticket') }),
    ],
    hints: ['`const name = ticket.passenger?.name ?? \'Guest\'` covers both cases.', 'For the seat, a short choice helps: ``const place = ticket.seat ? `seat ${ticket.seat}` : \'no seat\'``.', 'The upgrade is one line: `return { ...ticket, class: \'first\' }`. The new value goes after the dots.'],
    takeaway: 'Copy, then change. Objects are shared, so if you change one, everybody who holds it sees the change.',
  },

  'node-reduce': {
    mode: 'write', file: 'takings.js',
    story: 'It’s six o’clock and the manager wants today’s takings: one total, and how much came from each class.',
    learn: [
      '`list.reduce((total, item) => total + item.price, 0)` walks through a list and carries a total along. It starts at `0`.',
      '`for (const item of list) { … }` does the same in more lines, and is often easier to read.',
      'An object can count things for you. `counts[kind]` reads by a name that’s in a variable.',
      'The first time, there’s nothing there yet: `counts[kind] = (counts[kind] ?? 0) + 1`.',
    ],
    example: `const letters = [
  { to: 'Calder', stamps: 2 },
  { to: 'Westry', stamps: 1 },
  { to: 'Calder', stamps: 3 },
]

const stamps = letters.reduce((sum, l) => sum + l.stamps, 0)

const perCity = {}
for (const l of letters) {
  perCity[l.to] = (perCity[l.to] ?? 0) + l.stamps
}
console.log(stamps, perCity)`,
    visual: film('letters', ['to', 'stamps'], [{ key: 1, to: 'Calder', stamps: 2 }, { key: 2, to: 'Westry', stamps: 1 }, { key: 3, to: 'Calder', stamps: 3 }])
      .step([1, 5], 'Three letters are waiting.')
      .step([7], '`reduce` starts at 0 and adds: 0 + 2 + 1 + 3 = 6.', { hot: ['stamps'] })
      .step([10, 11], 'The loop takes them one at a time. Calder is new, so `?? 0` gives a start: 0 + 2.', { off: [2, 3] })
      .step([11], 'Westry is new as well: 0 + 1.', { off: [1, 3] })
      .step([11], 'Calder is already there with 2, so this one makes 5.', { off: [1, 2] })
      .step([13], 'One total, and one number for each city.', { title: 'perCity', rows: [{ key: 1, to: 'Calder', stamps: 5 }, { key: 2, to: 'Westry', stamps: 1 }], into: { 3: 1 } }).done(),
    task: 'Write `takings(tickets)`. Return `{ total, byClass }`, where `byClass` has the sum of the prices for each class, like `{ first: 90, standard: 40 }`.',
    starter: `// A ticket: { class: 'first', price: 45 }

function takings(tickets) {

}

module.exports = { takings }
`,
    solution: `function takings(tickets) {
  const total = tickets.reduce((sum, t) => sum + t.price, 0)
  const byClass = {}
  for (const t of tickets) {
    byClass[t.class] = (byClass[t.class] ?? 0) + t.price
  }
  return { total, byClass }
}

module.exports = { takings }
`,
    tests: [
      calls('It adds up all prices', 'takings', [[[{ class: 'first', price: 45 }, { class: 'first', price: 45 }, { class: 'standard', price: 40 }]], { total: 130, byClass: { first: 90, standard: 40 } }]),
      calls('It works for a class nobody told you about', 'takings', [[[{ class: 'sleeper', price: 70 }]], { total: 70, byClass: { sleeper: 70 } }]),
      calls('A day without tickets is fine', 'takings', [[[]], { total: 0, byClass: {} }]),
    ],
    hints: ['The total is `tickets.reduce((sum, t) => sum + t.price, 0)`. The `0` at the end matters: without it, an empty list crashes.', 'Start with `const byClass = {}`, then loop: `for (const t of tickets) { … }`.', 'Inside the loop: `byClass[t.class] = (byClass[t.class] ?? 0) + t.price`.'],
    takeaway: 'Adding up and grouping is half of all reports. Later, you’ll let the database do it, with exactly the same idea.',
  },
}

const fares = `const PER_ZONE = 4
const BOOKING = 2
const MAX_ZONES = 9
const GROUP_SIZE = 5

const isWhole = (n, from, to) => Number.isInteger(n) && n >= from && n <= to

function kindOf(age) {
  if (age < 6) return 'free'
  if (age < 16) return 'child'
  return 'adult'
}

function price(zones, age) {
  if (!isWhole(zones, 1, MAX_ZONES)) {
    throw new Error(\`Zones must be a whole number from 1 to \${MAX_ZONES}.\`)
  }
  if (!isWhole(age, 0, 120)) {
    throw new Error('An age must be a whole number from 0 to 120.')
  }
  const full = zones * PER_ZONE + BOOKING
  const kind = kindOf(age)
  if (kind === 'free') return 0
  if (kind === 'child') return Math.floor(full / 2)
  return full
}

function quote(zones, ages) {
  if (ages.length === 0) {
    throw new Error('Somebody has to travel.')
  }
  const sum = ages.reduce((total, age) => total + price(zones, age), 0)
  const total = ages.length >= GROUP_SIZE ? Math.floor(sum * 0.9) : sum
  const kinds = {}
  for (const age of ages) {
    const kind = kindOf(age)
    kinds[kind] = (kinds[kind] ?? 0) + 1
  }
  return { zones, people: ages.length, kinds, total }
}

module.exports = { price, quote }
`

const build = {
  intro: 'This is the start of your own ticket office. By the end of the course it’s a complete server, and you can put it on GitHub. It begins with the most important question of all: what does it cost?',
  steps: [
    'In `fares.js`, write `price(zones, age)`. The full fare is 4 for each zone plus 2 for booking. Under 6 is free, and under 16 pays half, rounded down.',
    'Write `quote(zones, ages)`. It returns `{ zones, people, kinds, total }`. For ages 40, 38, 10 and 3, `kinds` is `{ adult: 2, child: 1, free: 1 }`: how many travel of each kind.',
    'A group of 5 or more gets 10% off the total, rounded down.',
    'Refuse nonsense. `throw new Error(\'…\')` stops the function and tells whoever called it what’s wrong. Do that when `zones` isn’t a whole number from 1 to 9, when an age isn’t a whole number from 0 to 120, and when nobody travels.',
    'Export both functions.',
  ],
  adds: { 'fares.js': 'function price(zones, age) {\n\n}\n\nfunction quote(zones, ages) {\n\n}\n' },
  solution: { 'fares.js': fares },
  checks: [
    ...works(
      calls('An adult pays 4 for each zone, plus 2', 'fares.js price', [[3, 40], 14], [[1, 16], 6]),
      calls('A child of 15 pays half', 'fares.js price', [[3, 15], 7]),
      calls('A child of 5 travels for free', 'fares.js price', [[3, 5], 0]),
      calls('A quote adds up a family', 'fares.js quote', [[2, [40, 38, 10, 3]], { zones: 2, people: 4, kinds: { adult: 2, child: 1, free: 1 }, total: 25 }]),
      calls('Five people get 10% off', 'fares.js quote', [[2, [30, 30, 30, 30, 30]], { zones: 2, people: 5, kinds: { adult: 5 }, total: 45 }]),
    ),
    ...careful(
      refuses('0 and 10 zones are refused', 'fares.js price', [[0, 30], [10, 30]]),
      refuses('Half a zone, or a zone as text, is refused', 'fares.js price', [[1.5, 30], ['3', 30], [undefined, 30]]),
      refuses('Impossible ages are refused', 'fares.js price', [[3, -1], [3, 121], [3, 7.5], [3, 'forty']]),
      refuses('One bad age spoils the whole quote', 'fares.js quote', [[2, [30, -1]], [2, [30, null]]]),
      refuses('A quote for nobody is refused', 'fares.js quote', [[2, []]]),
      check('The list of ages isn’t changed', t => { const ages = [40, 3, 10]; t.load('fares.js').quote(2, ages); t.assert.equal(ages, [40, 3, 10], 'the list you were given') }),
    ),
    ...tidy(
      ['quote() uses price()', code => /function quote[\s\S]*\bprice\(|quote\s*=[\s\S]*\bprice\(/.test(code), 'Don’t work the fare out twice. Let `quote` call `price`, so a new price changes in one place.'],
      ['The important numbers have names', /const [A-Z][A-Z_]+ = 4\b/, 'What is 4? Give it a name at the top of the file: `const PER_ZONE = 4`.'],
      ['It uses const and ===', code => !/\bvar\b|[^=!<>]==[^=]|!=[^=]/.test(code), 'Use `const` or `let` instead of `var`, and `===` instead of `==`.'],
    ),
  ],
  hints: ['`Number.isInteger(n)` is only true for whole numbers, and false for texts. So `!Number.isInteger(zones) || zones < 1 || zones > 9` finds every bad zone.', 'Put these tests at the top of `price`. `quote` calls `price` for every age, so it gets them for free.', 'A small `kindOf(age)` that returns `\'free\'`, `\'child\'` or `\'adult\'` helps both functions. In `quote`, count with `kinds[kind] = (kinds[kind] ?? 0) + 1`.'],
  takeaway: 'Rules like these are the heart of every server. Keeping them in plain functions, away from the web, makes them easy to read, test and change.',
}

const test = {
  questions: [
    ask('What does this print?', ['`Wren`', '`Kestrel`', '`undefined`', 'It crashes'], '`copy` and `train` are two names for the same object. To get a copy, write `{ ...train }`.', 'const train = { name: \'Kestrel\' }\nconst copy = train\ncopy.name = \'Wren\'\nconsole.log(train.name)'),
    ask('What does `7 / 2` give in JavaScript?', ['3.5', '3', '4', 'An error'], 'JavaScript doesn’t round by itself. Use `Math.floor` to round down.'),
    ask('What is in `name` here?', ['`Guest`', '`null`', '`undefined`', 'An error'], '`??` fills in for `null` and `undefined`.', 'const user = { name: null }\nconst name = user.name ?? \'Guest\''),
    ask('What does `ticket.seat?.coach` give when the ticket has no seat?', ['`undefined`', 'An error', '`null`', 'An empty text'], '`?.` stops when there’s nothing on its left, and gives `undefined`.'),
    ask('What does this give?', ['`[20, 30]`', '`[1, 2, 3]`', '`[10, 20, 30]`', '`[2, 3]`'], 'The filter keeps 2 and 3. Then each one is multiplied by 10.', '[1, 2, 3]\n  .filter(n => n > 1)\n  .map(n => n * 10)'),
    ask('What does this function give for `half(9)`?', ['`undefined`', '4.5', '9', 'An error'], 'There’s no `return`, so the result is thrown away.', 'function half(n) {\n  n / 2\n}'),
    ask('Another file does `const { price } = require(\'./fares\')`. What must `fares.js` contain?', ['`module.exports = { price }`', '`return price`', '`const price = exports`', '`require(\'price\')`'], '`require` gives you whatever the other file put on `module.exports`.'),
    ask('Which one is true?', ['`\'5\' == 5`', '`\'5\' === 5`', '`null === undefined`', '`\'5\' + 5 === 10`'], '`==` turns the text into a number first. That’s why `===` is safer: it also compares the type.'),
    ask('What does this give?', ['`{ a: 1, b: 5 }`', '`{ b: 5 }`', '`{ a: 1, b: 2 }`', '`{ a: 1, b: 2, b: 5 }`'], 'All values are copied first. Then `b` is written again.', 'const old = { a: 1, b: 2 }\nconst now = { ...old, b: 5 }'),
    ask('Why does this crash for an empty list?', ['`reduce` has no value to start with', '`reduce` doesn’t work on numbers', 'The arrow function needs a `return`', '`total` must be a `let`'], 'With `, 0` at the end, an empty list simply gives 0.', 'prices.reduce((total, p) => total + p)'),
    ask('What happens to a `const` list when you call `list.push(4)`?', ['The list grows: `const` only fixes the name', 'It throws an error', 'Nothing at all', 'You get a new list'], '`const` stops you from pointing the name at something else. What’s inside can still change.'),
  ],
  tasks: [
    {
      name: 'Late fee', file: 'fee.js',
      task: 'Write `fee(days)` for a lost property office. Up to 7 days is free. After that, each extra day costs 2, but it’s never more than 20.',
      starter: 'function fee(days) {\n\n}\n\nmodule.exports = { fee }\n',
      solution: 'function fee(days) {\n  if (days <= 7) return 0\n  return Math.min((days - 7) * 2, 20)\n}\n\nmodule.exports = { fee }\n',
      tests: [calls('7 days is free', 'fee', [[7], 0]), calls('8 days costs 2', 'fee', [[8], 2]), calls('12 days costs 10', 'fee', [[12], 10]), calls('30 days costs 20', 'fee', [[30], 20])],
    },
    {
      name: 'Longest trip', file: 'longest.js',
      task: 'Write `longest(trips)`. It returns the `name` of the trip with the most `km`. For an empty list it returns `null`.',
      starter: 'function longest(trips) {\n\n}\n\nmodule.exports = { longest }\n',
      solution: 'function longest(trips) {\n  let best = null\n  for (const trip of trips) {\n    if (best === null || trip.km > best.km) best = trip\n  }\n  return best?.name ?? null\n}\n\nmodule.exports = { longest }\n',
      tests: [calls('It finds the longest', 'longest', [[[{ name: 'Lake', km: 40 }, { name: 'Coast', km: 95 }, { name: 'Hill', km: 12 }]], 'Coast']), calls('One trip is always the longest', 'longest', [[[{ name: 'Hill', km: 12 }]], 'Hill']), calls('No trips give null', 'longest', [[[]], null])],
    },
    {
      name: 'Name badges', file: 'badges.js',
      task: 'Write `badges(staff)`. Leave out everyone whose `active` is `false`. For the others, return texts like `Ada, driver`. Somebody without a `role` is a `trainee`.',
      starter: '// Staff: [{ name: \'Ada\', role: \'driver\', active: true }]\n\nfunction badges(staff) {\n\n}\n\nmodule.exports = { badges }\n',
      solution: 'function badges(staff) {\n  return staff\n    .filter(p => p.active !== false)\n    .map(p => `${p.name}, ${p.role ?? \'trainee\'}`)\n}\n\nmodule.exports = { badges }\n',
      tests: [calls('A badge has a name and a role', 'badges', [[[{ name: 'Ada', role: 'driver', active: true }]], ['Ada, driver']]), calls('Who left gets no badge', 'badges', [[[{ name: 'Bo', role: 'guard', active: false }, { name: 'Cy', role: 'guard', active: true }]], ['Cy, guard']]), calls('No role means trainee', 'badges', [[[{ name: 'Di', active: true }]], ['Di, trainee']])],
    },
    {
      name: 'Passengers per day', file: 'days.js',
      task: 'Write `perDay(rides)`. It returns how many `people` travelled on each `day`, like `{ mon: 5, tue: 2 }`.',
      starter: '// Rides: [{ day: \'mon\', people: 3 }]\n\nfunction perDay(rides) {\n\n}\n\nmodule.exports = { perDay }\n',
      solution: 'function perDay(rides) {\n  const days = {}\n  for (const { day, people } of rides) {\n    days[day] = (days[day] ?? 0) + people\n  }\n  return days\n}\n\nmodule.exports = { perDay }\n',
      tests: [calls('It adds up each day', 'perDay', [[[{ day: 'mon', people: 3 }, { day: 'tue', people: 2 }, { day: 'mon', people: 2 }]], { mon: 5, tue: 2 }]), calls('One ride', 'perDay', [[[{ day: 'sun', people: 1 }]], { sun: 1 }]), calls('No rides give an empty object', 'perDay', [[[]], {}])],
    },
  ],
}

export default { lessons, build, test }
