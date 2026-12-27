// The build of module 2: friends on a trip, and who owes what to whom.
import { asks, survives, works } from '../../../checks.js'
import { either } from '../../../language.js'
import { bodyOf, check, code, drawn, file, neat } from '../parts.js'
import page from './page.js'

const PEOPLE = ['Ann', 'Ben', 'Cleo']
const open = ({ make }, people = PEOPLE) => make('Group', people)
const total = balances => Object.values(balances).reduce((a, b) => a + b, 0)

/** Pays everything that settle() asks for, and complains unless that makes everybody even. */
async function settled(t, group, people) {
  const open = { ...await group.balances() }
  const payments = await group.settle()
  for (const payment of payments) {
    const [from, to, cents] = [await t.read(payment, 'from'), await t.read(payment, 'to'), await t.read(payment, 'cents')]
    if (!(cents > 0)) throw new Error(`${from} should pay ${to} ${cents} cents. A payment has to be more than zero.`)
    if (!(from in open) || !(to in open)) throw new Error(`A payment goes from ${from} to ${to}. One of them isn’t in the group.`)
    open[from] += cents
    open[to] -= cents
  }
  const left = Object.entries(open).filter(([, cents]) => cents !== 0)
  if (left.length) throw new Error(`After all payments, everybody should be even. But ${left.map(([name, cents]) => `${name} is at ${cents}`).join(', and ')}.`)
  if (payments.length >= people.length) throw new Error(`${people.length} people should need ${people.length - 1} payments at most, but there are ${payments.length}.`)
}
/** What sharesOf gives, where whoever pays nothing may be missing. */
const shares = async (split, cents, people) => { const given = await split.sharesOf(cents, people); return Object.fromEntries(people.map(p => [p, given[p] ?? 0])) }
const CARELESS = file('CarelessSplit.java careless-split.js', `
/** Rounds each share for itself, so that a cent gets lost. */
class CarelessSplit implements Split {
  @Override
  public Map<String, Integer> sharesOf(int cents, List<String> people) {
    Map<String, Integer> shares = new LinkedHashMap<>();
    people.forEach(person -> shares.put(person, cents / people.size()));
    return shares;
  }
}
`, `
const { Split } = require('./split')

/** Rounds each share for itself, so that a cent gets lost. */
class CarelessSplit extends Split {
  sharesOf(cents, people) {
    return Object.fromEntries(people.map(person => [person, Math.floor(cents / people.length)]))
  }
}

module.exports = { CarelessSplit }
`)

export default {
  open: ({ load }) => load('app.js'),
  page,
  intro: 'Ann, Ben, Cleo and Dirk are on a trip to Ghent. Ann pays for the train, Ben for dinner, and by Sunday nobody knows who owes what. The page on Ann’s phone is finished. The sums behind it aren’t, and four friends count on you.',
  steps: [
    '`EqualSplit` divides an amount equally. The cents that are left go to the first people in the list: 1000 cents for three is 334, 333 and 333. Like every `Split`, it has `sharesOf(cents, people)`.',
    '`ExactSplit` is made with the amounts that everybody agreed on, such as «a map with Ann 700 and Ben 300¦`{ Ann: 700, Ben: 300 }`», and simply gives those.',
    '`Expense` remembers `what` it was, the `cents`, the `payer`, and the `shares`. It never changes.',
    '`Group` is made with a list of names. `add(what, cents, payer, split)` asks the split for the shares and gives back the new `Expense`. It trusts nobody: the amount has to be more than zero, the payer and everybody with a share must be in the group, and the shares must add up to the amount. Otherwise it refuses, and remembers nothing.',
    '`expenses()` lists them all. `balances()` gives everybody’s cents: what they paid, less their shares. Plus means they get money back. `settle()` gives a list of `Payment`, after which everybody is even. With four people, three payments have to be enough.',
  ],
  given: [
    file('Split.java split.js', `
/** Decides who pays how much of an amount. */
interface Split {
  /**
   * @return the cents for each person, by name. They add up to the whole amount.
   *     Whoever pays nothing may be missing.
   */
  Map<String, Integer> sharesOf(int cents, List<String> people);
}
`, `
/** Decides who pays how much of an amount. Every way to split extends this class. */
class Split {
  /**
   * Gives an object with the cents for each person, such as { Ann: 700, Ben: 300 }.
   * They add up to the whole amount. Whoever pays nothing may be missing.
   */
  sharesOf(cents, people) {
    throw new Error('Every split needs a sharesOf of its own')
  }
}

module.exports = { Split }
`),
    file('Payment.java payment.js', `
/** One person gives another one some cents, and then they're even. */
record Payment(String from, String to, int cents) {}
`, `
/** One person gives another one some cents, and then they’re even. */
class Payment {
  constructor(from, to, cents) {
    this.from = from
    this.to = to
    this.cents = cents
    Object.freeze(this)
  }
}

module.exports = { Payment }
`),
    file('GroupController.java app.js', `
@Configuration
class TripConfig {
  static final List<String> PEOPLE = List.of("Ann", "Ben", "Cleo", "Dirk");

  @Bean
  Group group() {
    return new Group(PEOPLE);
  }
}

/** Turns requests from the web page into calls to the group. One at a time: that's what synchronized is for. */
@RestController
@RequestMapping("/api")
class GroupController {
  private final Group group;

  GroupController(Group group) {
    this.group = group;
  }

  /** \`amounts\` is only there if the friends agreed on exact amounts. */
  record NewExpense(String what, int cents, String payer, Map<String, Integer> amounts) {
    Split split() {
      return amounts == null ? new EqualSplit() : new ExactSplit(amounts);
    }
  }

  @GetMapping("/group")
  synchronized Map<String, Object> show() {
    return Map.of("people", TripConfig.PEOPLE, "expenses", group.expenses(), "balances", group.balances(), "payments", group.settle());
  }

  @PostMapping("/expenses")
  @ResponseStatus(HttpStatus.CREATED)
  synchronized Expense add(@RequestBody NewExpense expense) {
    return group.add(expense.what(), expense.cents(), expense.payer(), expense.split());
  }

  /** Whatever the group refuses comes out here. */
  @ExceptionHandler(RuntimeException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> refused(RuntimeException e) {
    return Map.of("error", String.valueOf(e.getMessage()));
  }
}
`, `
const path = require('node:path')
const express = require('express')
const { Group } = require('./group')
const { EqualSplit } = require('./equal-split')
const { ExactSplit } = require('./exact-split')

// Turns requests from the web page into calls to the group.
const PEOPLE = ['Ann', 'Ben', 'Cleo', 'Dirk']
const group = new Group(PEOPLE)

const app = express()
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

app.get('/api/group', (req, res) => {
  res.json({ people: PEOPLE, expenses: group.expenses(), balances: group.balances(), payments: group.settle() })
})

app.post('/api/expenses', (req, res) => {
  // \`amounts\` is only there if the friends agreed on exact amounts.
  const { what, cents, payer, amounts } = req.body
  const split = amounts ? new ExactSplit(amounts) : new EqualSplit()
  res.status(201).json(group.add(what, cents, payer, split))
})

// Whatever the group refuses comes out here.
app.use((err, req, res, next) => {
  res.status(409).json({ error: err.message })
})

module.exports = app
`),
  ],
  adds: either({
    'EqualSplit.java': `class EqualSplit implements Split {

  @Override
  public Map<String, Integer> sharesOf(int cents, List<String> people) {
    return Map.of();
  }
}
`,
    'ExactSplit.java': `class ExactSplit implements Split {

  ExactSplit(Map<String, Integer> amounts) {
    // What does it have to remember?
  }

  @Override
  public Map<String, Integer> sharesOf(int cents, List<String> people) {
    return Map.of();
  }
}
`,
    'Expense.java': `record Expense() {
  // What does an expense remember?
}
`,
    'Group.java': `class Group {

  Group(List<String> people) {
    // What does a group have?
  }

  Expense add(String what, int cents, String payer, Split split) {
    return new Expense();
  }

  List<Expense> expenses() {
    return List.of();
  }

  /** Plus: this person gets money back. Minus: they owe it. */
  Map<String, Integer> balances() {
    return Map.of();
  }

  /** The payments after which everybody is even. */
  List<Payment> settle() {
    return List.of();
  }
}
`,
  }, {
    'equal-split.js': `const { Split } = require('./split')

class EqualSplit extends Split {
  sharesOf(cents, people) {
    return {}
  }
}

module.exports = { EqualSplit }
`,
    'exact-split.js': `const { Split } = require('./split')

class ExactSplit extends Split {
  constructor(amounts) {
    super()
    // What does it have to remember?
  }

  sharesOf(cents, people) {
    return {}
  }
}

module.exports = { ExactSplit }
`,
    'expense.js': `class Expense {
  // What does an expense remember?
}

module.exports = { Expense }
`,
    'group.js': `const { Expense } = require('./expense')
const { Payment } = require('./payment')

class Group {
  constructor(people) {
    // What does a group have?
  }

  add(what, cents, payer, split) {
    return new Expense()
  }

  expenses() {
    return []
  }

  /** Plus: this person gets money back. Minus: they owe it. */
  balances() {
    return {}
  }

  /** The payments after which everybody is even. */
  settle() {
    return []
  }
}

module.exports = { Group }
`,
  }),
  solution: either({
    'EqualSplit.java': `class EqualSplit implements Split {

  @Override
  public Map<String, Integer> sharesOf(int cents, List<String> people) {
    int each = cents / people.size();
    int left = cents % people.size();
    Map<String, Integer> shares = new LinkedHashMap<>();
    for (String person : people) {
      shares.put(person, left > 0 ? each + 1 : each);
      left--;
    }
    return shares;
  }
}
`,
    'ExactSplit.java': `class ExactSplit implements Split {
  private final Map<String, Integer> amounts;

  ExactSplit(Map<String, Integer> amounts) {
    this.amounts = Map.copyOf(amounts);
  }

  @Override
  public Map<String, Integer> sharesOf(int cents, List<String> people) {
    return amounts;
  }
}
`,
    'Expense.java': `record Expense(String what, int cents, String payer, Map<String, Integer> shares) {}
`,
    'Group.java': `class Group {
  private final List<String> people;
  private final List<Expense> expenses = new ArrayList<>();

  Group(List<String> people) {
    this.people = List.copyOf(people);
  }

  Expense add(String what, int cents, String payer, Split split) {
    if (cents <= 0) {
      throw new IllegalArgumentException("An expense has to be more than zero");
    }
    checkMember(payer);
    Map<String, Integer> shares = Map.copyOf(split.sharesOf(cents, people));
    shares.keySet().forEach(this::checkMember);
    int sum = shares.values().stream().mapToInt(Integer::intValue).sum();
    if (sum != cents) {
      throw new IllegalArgumentException("The shares add up to " + sum + " cents, not to " + cents);
    }
    Expense expense = new Expense(what, cents, payer, shares);
    expenses.add(expense);
    return expense;
  }

  List<Expense> expenses() {
    return List.copyOf(expenses);
  }

  /** Plus: this person gets money back. Minus: they owe it. */
  Map<String, Integer> balances() {
    Map<String, Integer> balances = new LinkedHashMap<>();
    people.forEach(person -> balances.put(person, 0));
    for (Expense expense : expenses) {
      balances.merge(expense.payer(), expense.cents(), Integer::sum);
      expense.shares().forEach((person, cents) -> balances.merge(person, -cents, Integer::sum));
    }
    return balances;
  }

  /** Who owes most pays whoever is owed most. Each payment makes at least one of them even. */
  List<Payment> settle() {
    Map<String, Integer> open = balances();
    List<Payment> payments = new ArrayList<>();
    while (open.values().stream().anyMatch(cents -> cents != 0)) {
      String from = Collections.min(people, Comparator.comparing(open::get));
      String to = Collections.max(people, Comparator.comparing(open::get));
      int cents = Math.min(-open.get(from), open.get(to));
      payments.add(new Payment(from, to, cents));
      open.merge(from, cents, Integer::sum);
      open.merge(to, -cents, Integer::sum);
    }
    return payments;
  }

  private void checkMember(String person) {
    if (!people.contains(person)) {
      throw new IllegalArgumentException(person + " isn't in this group");
    }
  }
}
`,
  }, {
    'equal-split.js': `const { Split } = require('./split')

class EqualSplit extends Split {
  sharesOf(cents, people) {
    const each = Math.floor(cents / people.length)
    const left = cents % people.length
    return Object.fromEntries(people.map((person, i) => [person, i < left ? each + 1 : each]))
  }
}

module.exports = { EqualSplit }
`,
    'exact-split.js': `const { Split } = require('./split')

class ExactSplit extends Split {
  #amounts

  constructor(amounts) {
    super()
    this.#amounts = { ...amounts }
  }

  sharesOf(cents, people) {
    return { ...this.#amounts }
  }
}

module.exports = { ExactSplit }
`,
    'expense.js': `class Expense {
  constructor(what, cents, payer, shares) {
    this.what = what
    this.cents = cents
    this.payer = payer
    this.shares = Object.freeze({ ...shares })
    Object.freeze(this)
  }
}

module.exports = { Expense }
`,
    'group.js': `const { Expense } = require('./expense')
const { Payment } = require('./payment')

class Group {
  #people
  #expenses = []

  constructor(people) {
    this.#people = [...people]
  }

  add(what, cents, payer, split) {
    if (!(cents > 0)) throw new Error('An expense has to be more than zero')
    this.#checkMember(payer)
    const shares = split.sharesOf(cents, [...this.#people])
    Object.keys(shares).forEach(person => this.#checkMember(person))
    const sum = Object.values(shares).reduce((a, b) => a + b, 0)
    if (sum !== cents) throw new Error(\`The shares add up to \${sum} cents, not to \${cents}\`)
    const expense = new Expense(what, cents, payer, shares)
    this.#expenses.push(expense)
    return expense
  }

  expenses() {
    return [...this.#expenses]
  }

  /** Plus: this person gets money back. Minus: they owe it. */
  balances() {
    const balances = Object.fromEntries(this.#people.map(person => [person, 0]))
    for (const { cents, payer, shares } of this.#expenses) {
      balances[payer] += cents
      for (const [person, share] of Object.entries(shares)) balances[person] -= share
    }
    return balances
  }

  /** Who owes most pays whoever is owed most. Each payment makes at least one of them even. */
  settle() {
    const open = this.balances()
    const payments = []
    while (Object.values(open).some(cents => cents !== 0)) {
      const sorted = [...this.#people].sort((a, b) => open[a] - open[b])
      const [from, to] = [sorted[0], sorted.at(-1)]
      const cents = Math.min(-open[from], open[to])
      payments.push(new Payment(from, to, cents))
      open[from] += cents
      open[to] -= cents
    }
    return payments
  }

  #checkMember(person) {
    if (!this.#people.includes(person)) throw new Error(\`\${person} isn’t in this group\`)
  }
}

module.exports = { Group }
`,
  }),
  hints: [
    'Do the two splits first. `EqualSplit` is what you wrote for the last stop, this time with names: what everybody pays, and one cent more as long as there are some left.',
    'For `balances()`, start with 0 for every person. Then go through the expenses: the payer gets the whole amount added, and everybody in `shares` gets their share taken off. Go through the shares, not through the people, because somebody may be missing.',
    'For `settle()`, work on the balances. As long as somebody isn’t at 0: whoever owes most pays whoever is owed most, and the smaller of the two amounts moves. That makes one of them even, every time.',
  ],
  checks: [
    ...works(
      check('`EqualSplit` divides equally', async ({ make, assert }) => {
        const split = await make('EqualSplit')
        assert.equal(await shares(split, 900, PEOPLE), { Ann: 300, Ben: 300, Cleo: 300 }, 'the shares of 900 cents')
        assert.equal(await shares(split, 1000, PEOPLE), { Ann: 334, Ben: 333, Cleo: 333 }, 'the shares of 1000 cents')
        assert.equal(await shares(split, 1100, PEOPLE), { Ann: 367, Ben: 367, Cleo: 366 }, 'the shares of 1100 cents')
      }),
      check('`ExactSplit` gives what was agreed', async ({ make, assert }) => assert.equal(await shares(await make('ExactSplit', { Ann: 700, Ben: 300 }), 1000, PEOPLE), { Ann: 700, Ben: 300, Cleo: 0 }, 'the shares of 1000 cents')),
      check('An expense remembers all four things', async t => {
        const group = await open(t)
        const dinner = await group.add('Dinner', 900, 'Ben', await t.make('EqualSplit'))
        t.assert.equal([await t.read(dinner, 'what'), await t.read(dinner, 'cents'), await t.read(dinner, 'payer'), await t.read(dinner, 'shares')], ['Dinner', 900, 'Ben', { Ann: 300, Ben: 300, Cleo: 300 }], 'what, cents, payer and shares of the dinner')
        t.assert.equal((await group.expenses()).length, 1, 'the number of expenses')
      }),
      check('The balance is what you paid, less your share', async t => {
        const group = await open(t)
        t.assert.equal(await group.balances(), { Ann: 0, Ben: 0, Cleo: 0 }, 'the balances before anybody paid')
        await group.add('Train', 900, 'Ann', await t.make('EqualSplit'))
        t.assert.equal(await group.balances(), { Ann: 600, Ben: -300, Cleo: -300 }, 'the balances after Ann paid 900')
        await group.add('Dinner', 1000, 'Ben', await t.make('ExactSplit', { Ben: 400, Cleo: 600 }))
        t.assert.equal(await group.balances(), { Ann: 600, Ben: 300, Cleo: -900 }, 'the balances after Ben paid 1000, with 400 for himself and 600 for Cleo,')
      }),
      check('No cent gets lost', async t => {
        const group = await open(t, ['Ann', 'Ben', 'Cleo', 'Dirk', 'Eva', 'Finn', 'Gina'])
        for (const [cents, payer] of [[1000, 'Ann'], [1, 'Cleo'], [9999, 'Gina'], [123, 'Ben']]) await group.add('Something', cents, payer, await t.make('EqualSplit'))
        t.assert.equal(total(await group.balances()), 0, 'all balances of seven friends together')
      }),
      check('After settling, everybody is even', async t => {
        const group = await open(t)
        await group.add('Train', 900, 'Ann', await t.make('EqualSplit'))
        await settled(t, group, PEOPLE)
        await group.add('Dinner', 2500, 'Ben', await t.make('EqualSplit'))
        await settled(t, group, PEOPLE)
      }),
      check('It never takes more payments than people, less one', async t => {
        const people = ['Ann', 'Ben', 'Cleo', 'Dirk', 'Eva', 'Finn']
        for (const list of [[[4000, 'Ann'], [1700, 'Ben'], [350, 'Eva']], [[6000, 'Finn']], [[100, 'Ann'], [200, 'Ben'], [300, 'Cleo'], [400, 'Dirk'], [500, 'Eva'], [600, 'Finn']]]) {
          const group = await open(t, people)
          for (const [cents, payer] of list) await group.add('Something', cents, payer, await t.make('EqualSplit'))
          await settled(t, group, people)
        }
      }),
      check('Who’s even needs no payments', async t => {
        const group = await open(t)
        t.assert.equal(await group.settle(), [], 'the payments before anybody paid')
        for (const payer of PEOPLE) await group.add('Coffee', 900, payer, await t.make('EqualSplit'))
        t.assert.equal(await group.settle(), [], 'the payments after everybody paid 900 for all')
      }),
      check('It refuses strangers, and amounts of zero or less', async t => {
        const group = await open(t)
        const equal = await t.make('EqualSplit')
        await t.refusal(() => group.add('Dinner', 900, 'Zoe', equal), 'A dinner paid by Zoe, who isn’t in the group,')
        const strange = await t.make('ExactSplit', { Ann: 500, Zoe: 400 })
        await t.refusal(() => group.add('Dinner', 900, 'Ann', strange), 'A share for Zoe, who isn’t in the group,')
        await t.refusal(() => group.add('Dinner', 0, 'Ann', equal), 'A dinner for 0 cents')
        await t.refusal(() => group.add('Dinner', -900, 'Ann', equal), 'A dinner for -900 cents')
        t.assert.equal([await group.balances(), (await group.expenses()).length], [{ Ann: 0, Ben: 0, Cleo: 0 }, 0], 'the balances and the number of expenses after four refusals')
      }),
      check('It refuses shares that don’t add up, whoever made them', async t => {
        const group = await open(t)
        const wrong = await t.make('ExactSplit', { Ann: 500, Ben: 300 })
        await t.refusal(() => group.add('Dinner', 900, 'Ann', wrong), 'Splitting 900 cents into 500 and 300')
        const careless = await t.make('CarelessSplit')
        await t.refusal(() => group.add('Dinner', 1000, 'Ann', careless), 'Our CarelessSplit, which turns 1000 cents into three times 333,')
        t.assert.equal(await group.balances(), { Ann: 0, Ben: 0, Cleo: 0 }, 'the balances after two refusals')
      }, { with: [CARELESS] }),
      asks('The app works with your classes',
        ['GET /api/group', { has: { people: ['Ann', 'Ben', 'Cleo', 'Dirk'], expenses: [], balances: { Ann: 0 }, payments: [] } }],
        ['POST /api/expenses', { send: { what: 'Train', cents: 4000, payer: 'Ann' }, status: 201, has: { what: 'Train', cents: 4000, payer: 'Ann', shares: { Dirk: 1000 } } }],
        ['POST /api/expenses', { send: { what: 'Waffles', cents: 900, payer: 'Ben', amounts: { Ben: 400, Cleo: 500 } }, status: 201 }],
        ['GET /api/group', { has: { balances: { Ann: 3000, Ben: -500, Cleo: -1500, Dirk: -1000 } } }],
        ['POST /api/expenses', { send: { what: 'Boat', cents: 900, payer: 'Ben', amounts: { Ben: 400 } }, status: 409 }],
      ),
    ),
    ...survives(
      check('Ann ate twice as much, and pays twice as much', async t => {
        const group = await open(t)
        await group.add('Dinner', 1000, 'Ben', await t.make('SharesSplit', { Ann: 2, Ben: 1, Cleo: 1 }))
        t.assert.equal(await group.balances(), { Ann: -500, Ben: 750, Cleo: -250 }, 'the balances after a dinner of 1000 cents, split 2 : 1 : 1,')
        await settled(t, group, PEOPLE)
      }),
      check('Cleo stayed at the hotel, and pays nothing', async t => {
        const group = await open(t)
        await group.add('Dinner', 1000, 'Ann', await t.make('SharesSplit', { Ann: 2, Ben: 1 }))
        t.assert.equal(await group.balances(), { Ann: 333, Ben: -333, Cleo: 0 }, 'the balances after a dinner of 1000 cents, split 2 : 1,')
        await settled(t, group, PEOPLE)
      }),
      check('All three ways work together', async t => {
        const group = await open(t)
        await group.add('Train', 1000, 'Ann', await t.make('EqualSplit'))
        await group.add('Waffles', 900, 'Ben', await t.make('ExactSplit', { Ben: 400, Cleo: 500 }))
        await group.add('Dinner', 1000, 'Cleo', await t.make('SharesSplit', { Ann: 1, Ben: 1, Cleo: 3 }))
        t.assert.equal(await group.balances(), { Ann: 466, Ben: -33, Cleo: -433 }, 'the balances after three expenses, each split in another way,')
        await settled(t, group, PEOPLE)
      }),
    ),
    ...neat(
      { name: 'The group doesn’t know any way to split', look: all => { const group = bodyOf(all, 'Group'); return group !== '' && !/\b(EqualSplit|ExactSplit|instanceof)\b/.test(group) }, tip: '`Group` should only call `sharesOf` on whatever it was given.' },
      drawn('Every split is a `Split`', ({ links }) => ['EqualSplit', 'ExactSplit'].every(name => links.some(l => l.type === 'is' && l.from === name && l.to === 'Split')), 'Write «`implements Split`¦`extends Split`» behind the names of both.'),
      check('Nobody can change an expense', async t => t.closed(await (await open(t)).add('Dinner', 900, 'Ben', await t.make('EqualSplit')))),
      check('Nobody can change what the group keeps', async t => {
        const group = await open(t)
        await group.add('Dinner', 900, 'Ben', await t.make('EqualSplit'))
        await t.closed(group)
        await t.meddle(group, 'expenses')
        await t.meddle(group, 'balances')
      }),
      { name: 'Every class has its own file', look: (all, own) => Object.values(own).every(text => (text.match(/^\s*(?:\w+\s+)*(?:class|record|interface|enum)\s+[A-Z]\w*/gm) ?? []).length <= 1), tip: 'Give each class a file with its name.' },
    ),
  ],
  rule: {
    name: 'Split by shares',
    story: 'The sums are right, and nobody argues any more. Until the restaurant on Saturday. Ann had two main courses, and thinks it’s fair to pay two parts, with one part for everybody else. We’ve written `SharesSplit` for that. It’s a `Split` like yours, and whoever wasn’t there is simply missing in it.',
    files: [
      file('SharesSplit.java shares-split.js', `
/** Some take more parts than others: made with Ann 2 and Ben 1, Ann pays two thirds. */
class SharesSplit implements Split {
  private final Map<String, Integer> parts;

  SharesSplit(Map<String, Integer> parts) {
    this.parts = parts;
  }

  @Override
  public Map<String, Integer> sharesOf(int cents, List<String> people) {
    int partsLeft = parts.values().stream().mapToInt(Integer::intValue).sum();
    int centsLeft = cents;
    Map<String, Integer> shares = new HashMap<>();
    for (String person : people) {
      if (parts.containsKey(person)) {
        // Everybody pays their parts of what's still open, so nothing gets lost.
        int share = (centsLeft * parts.get(person) + partsLeft - 1) / partsLeft;
        shares.put(person, share);
        centsLeft -= share;
        partsLeft -= parts.get(person);
      }
    }
    return shares;
  }
}
`, `
const { Split } = require('./split')

/** Some take more parts than others: with { Ann: 2, Ben: 1 }, Ann pays two thirds. */
class SharesSplit extends Split {
  #parts

  constructor(parts) {
    super()
    this.#parts = parts
  }

  sharesOf(cents, people) {
    let partsLeft = Object.values(this.#parts).reduce((a, b) => a + b, 0)
    let centsLeft = cents
    const shares = {}
    for (const person of people.filter(p => p in this.#parts)) {
      // Everybody pays their parts of what’s still open, so nothing gets lost.
      shares[person] = Math.ceil(centsLeft * this.#parts[person] / partsLeft)
      centsLeft -= shares[person]
      partsLeft -= this.#parts[person]
    }
    return shares
  }
}

module.exports = { SharesSplit }
`),
    ],
  },
  home: [
    file('GroupTest.java group.test.js', `
class GroupTest {
  private final Group group = new Group(List.of("Ann", "Ben", "Cleo"));

  @Test
  void theBalanceIsWhatYouPaidLessYourShare() {
    group.add("Train", 900, "Ann", new EqualSplit());
    assertEquals(Map.of("Ann", 600, "Ben", -300, "Cleo", -300), group.balances());
  }

  @Test
  void noCentGetsLost() {
    group.add("Taxi", 1000, "Ben", new EqualSplit());
    assertEquals(0, group.balances().values().stream().mapToInt(Integer::intValue).sum());
  }

  @Test
  void twoPaymentsAreEnoughForThreePeople() {
    group.add("Train", 900, "Ann", new EqualSplit());
    group.add("Dinner", 2500, "Ben", new EqualSplit());
    assertTrue(group.settle().size() <= 2);
  }

  @Test
  void sharesThatDoNotAddUpAreRefused() {
    Split wrong = new ExactSplit(Map.of("Ann", 500, "Ben", 300));
    assertThrows(RuntimeException.class, () -> group.add("Dinner", 900, "Ann", wrong));
    assertEquals(0, group.expenses().size());
  }

  @Test
  void theGroupCopesWithAnotherWayToSplit() {
    group.add("Dinner", 1000, "Ben", new SharesSplit(Map.of("Ann", 2, "Ben", 1, "Cleo", 1)));
    assertEquals(-500, group.balances().get("Ann"));
  }
}
`, `
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Group } = require('./group')
const { EqualSplit } = require('./equal-split')
const { ExactSplit } = require('./exact-split')
const { SharesSplit } = require('./shares-split')

const open = () => new Group(['Ann', 'Ben', 'Cleo'])

test('the balance is what you paid, less your share', () => {
  const group = open()
  group.add('Train', 900, 'Ann', new EqualSplit())
  assert.deepEqual(group.balances(), { Ann: 600, Ben: -300, Cleo: -300 })
})

test('no cent gets lost', () => {
  const group = open()
  group.add('Taxi', 1000, 'Ben', new EqualSplit())
  assert.equal(Object.values(group.balances()).reduce((a, b) => a + b, 0), 0)
})

test('two payments are enough for three people', () => {
  const group = open()
  group.add('Train', 900, 'Ann', new EqualSplit())
  group.add('Dinner', 2500, 'Ben', new EqualSplit())
  assert.ok(group.settle().length <= 2)
})

test('shares that do not add up are refused', () => {
  const group = open()
  assert.throws(() => group.add('Dinner', 900, 'Ann', new ExactSplit({ Ann: 500, Ben: 300 })))
  assert.equal(group.expenses().length, 0)
})

test('the group copes with another way to split', () => {
  const group = open()
  group.add('Dinner', 1000, 'Ben', new SharesSplit({ Ann: 2, Ben: 1, Cleo: 1 }))
  assert.equal(group.balances().Ann, -500)
})
`),
  ],
  live: [
    ['GET /api/group', undefined, 200, '"people":["Ann","Ben","Cleo","Dirk"]'],
    ['POST /api/expenses', { what: 'Train', cents: 4000, payer: 'Ann' }, 201, '"payer":"Ann"'],
    ['POST /api/expenses', { what: 'Boat', cents: 900, payer: 'Ben', amounts: { Ben: 400 } }, 409, 'add up'],
    ['GET /api/group', undefined, 200, '"to":"Ann"'],
  ],
  interview: [
    ['Why does `Group` check the shares, and not each split?', 'So that the rule stands in one place. A split that somebody writes next year is checked as well, even if they forget. You saw it with our careless one: it lost a cent, and the group noticed.'],
    ['Is three payments for four people always the fewest?', 'No. If Ann owes Ben exactly what Cleo owes Dirk, two are enough. Finding the fewest for any group is a hard problem, where you’d have to try all combinations. Say that openly: at most one payment fewer than people is quick to work out, and good enough for a trip.'],
    ['Why keep all expenses, and not only the balances?', 'Balances can be worked out from expenses, but not the other way round. Somebody will ask “why do I owe 15 euros?”. And a wrong expense can be taken back without guessing.'],
    ['With 10,000 expenses, `balances()` gets slow. What now?', 'Measure first: adding up 10,000 numbers takes a millisecond or so. If it’s really too slow, keep a running balance and update it in `add`. Then two things have to match, so both must happen together, or neither.'],
    ['Some of the friends pay in pounds. What changes?', 'An amount needs a currency, so `cents` becomes a value such as `Money`. Keep the rate of the day with each expense. Otherwise last week’s balances change with today’s rate.'],
    ['How would you add “split by what each of us ordered”?', 'As another `Split`: made with the items and who had them, it adds up everybody’s items, and spreads the tip in the same proportion. `Group` doesn’t change. If a new wish does need changes in `Group`, the interface was drawn in the wrong place.'],
  ],
  takeaway: 'The group knows the rules, each split knows one way to divide. A new way to divide is a new file, and the rules still hold.',
}
