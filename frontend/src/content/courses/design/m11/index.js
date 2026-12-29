// Module 11: money and promises. Several services, one order, and all that can go wrong in between.
import { film, watch } from '../../../film.js'
import { either } from '../../../language.js'
import { talk } from '../../../talk.js'
import { own, together } from '../../sql/parts.js'
import { kafkaFiles, settingsFile } from '../kafka.js'
import { check, code, file, lit } from '../parts.js'
import build from './build.js'
import test from './test.js'

// ---- Our own classes, for the checks ----
const TEST_CARDS = file('TestCards.java test-cards.js', `
/** Ann has 50 euros, and Ben has 5. It remembers everything that it has taken. */
class TestCards implements Cards {
  private final Map<String, Integer> money = new ConcurrentHashMap<>(Map.of("Ann", 5000, "Ben", 500));
  private final List<String> taken = new CopyOnWriteArrayList<>();
  private volatile boolean dead = false;

  void put(String card, int cents) {
    money.put(card, cents);
  }

  /** The next time, it takes the money, but nobody hears of it. */
  void linesGoDead() {
    dead = true;
  }

  @Override
  public String charge(String card, int cents) {
    try {
      Thread.sleep(300);
    } catch (InterruptedException e) {
      throw new IllegalStateException(e);
    }
    if (money.get(card) < cents) throw new NoMoney();
    money.merge(card, -cents, Integer::sum);
    taken.add(card + " " + cents);
    if (dead) {
      dead = false;
      throw new IllegalStateException("The line went dead");
    }
    return "R" + taken.size();
  }

  List<String> taken() {
    return taken;
  }
}
`, `
const { NoMoney } = require('./cards')

/** Ann has 50 euros, and Ben has 5. It remembers everything that it has taken. */
class TestCards {
  #money = new Map([['Ann', 5000], ['Ben', 500]])
  #taken = []
  #dead = false

  put(card, cents) {
    this.#money.set(card, cents)
  }

  /** The next time, it takes the money, but nobody hears of it. */
  linesGoDead() {
    this.#dead = true
  }

  async charge(card, cents) {
    await new Promise(done => setTimeout(done, 5))
    if (this.#money.get(card) < cents) throw new NoMoney()
    this.#money.set(card, this.#money.get(card) - cents)
    this.#taken.push(\`\${card} \${cents}\`)
    if (this.#dead) {
      this.#dead = false
      throw new Error('The line went dead')
    }
    return \`R\${this.#taken.length}\`
  }

  taken() {
    return [...this.#taken]
  }
}

module.exports = { TestCards }
`)

const TEST_STEP = file('TestStep.java test-step.js', `
/** Everything that was done, in the order in which it was done. */
class Diary {
  private final List<String> lines = new ArrayList<>();

  void write(String line) {
    lines.add(line);
  }

  List<String> lines() {
    return lines;
  }
}

/** A step that writes down what it does, and goes wrong when we want it to. */
class TestStep implements Step {
  private final String name;
  private final Diary diary;
  private boolean full = false;
  private boolean silent = false;
  private int stuck = 0;

  TestStep(String name, Diary diary) {
    this.name = name;
    this.diary = diary;
  }

  /** It says no, and has done nothing. */
  void isFull() {
    full = true;
  }

  /** It does its work, but nobody hears of it. */
  void isSilent() {
    silent = true;
  }

  /** The next few times, it can't be undone. */
  void isStuck(int times) {
    stuck = times;
  }

  @Override
  public String name() {
    return name;
  }

  @Override
  public void run(int trip) {
    if (full) throw new Refused("No room left: " + name);
    diary.write(name + " " + trip);
    if (silent) throw new IllegalStateException("No answer: " + name);
  }

  @Override
  public void undo(int trip) {
    if (stuck > 0) {
      stuck--;
      diary.write("tried to undo " + name);
      throw new IllegalStateException("No answer: " + name);
    }
    diary.write("undo " + name + " " + trip);
  }
}
`, `
const { Refused } = require('./step')

/** Everything that was done, in the order in which it was done. */
class Diary {
  #lines = []

  write(line) {
    this.#lines.push(line)
  }

  lines() {
    return [...this.#lines]
  }
}

/** A step that writes down what it does, and goes wrong when we want it to. */
class TestStep {
  #diary
  #full = false
  #silent = false
  #stuck = 0

  constructor(name, diary) {
    this.name = name
    this.#diary = diary
  }

  /** It says no, and has done nothing. */
  isFull() {
    this.#full = true
  }

  /** It does its work, but nobody hears of it. */
  isSilent() {
    this.#silent = true
  }

  /** The next few times, it can’t be undone. */
  isStuck(times) {
    this.#stuck = times
  }

  async run(trip) {
    await null
    if (this.#full) throw new Refused(\`No room left: \${this.name}\`)
    this.#diary.write(\`\${this.name} \${trip}\`)
    if (this.#silent) throw new Error(\`No answer: \${this.name}\`)
  }

  async undo(trip) {
    await null
    if (this.#stuck > 0) {
      this.#stuck--
      this.#diary.write(\`tried to undo \${this.name}\`)
      throw new Error(\`No answer: \${this.name}\`)
    }
    this.#diary.write(\`undo \${this.name} \${trip}\`)
  }
}

module.exports = { Diary, TestStep }
`)

// ---- What several checks start with ----
const desk = async t => {
  const cards = await t.make('TestCards')
  return { cards, desk: await t.make('PayDesk', await t.make('Ledger'), cards) }
}
const said = async answer => { const { paid, note } = await answer; return { paid, note } }

/** A bank that does as in the first lesson: the same key gets the same answer. Ben has no money left. `trouble` are the statuses it answers with first. */
const bank = async (t, trouble = []) => {
  const payments = new Map()
  const service = await t.service('bank', {
    'POST /payments': ({ headers, body }) => {
      const status = trouble.shift()
      if (status) return { status, body: { error: 'Not now' } }
      const key = headers['idempotency-key']
      if (!key) return { status: 400, body: { error: 'Which payment is this? There’s no Idempotency-Key' } }
      if (!payments.has(key)) payments.set(key, body.card === 'Ben' ? 'refused' : 'paid')
      return { status: payments.get(key) === 'paid' ? 201 : 402, body: { state: payments.get(key) } }
    },
    'GET /payments/:key': ({ params }) => {
      const status = trouble.shift()
      if (status) return { status, body: { error: 'Not now' } }
      return payments.has(params.key) ? { state: payments.get(params.key) } : { status: 404, body: { error: 'Never heard of it' } }
    },
  })
  return { payments, service, cashier: await t.make('Cashier', service.url) }
}
const sent = t => t.calls('bank', 'POST')

const trip = async (t, ...names) => {
  const diary = await t.make('Diary')
  const steps = {}
  for (const name of names) steps[name] = await t.make('TestStep', name, diary)
  return { diary, steps, saga: await t.make('Saga', Object.values(steps)) }
}
const ended = async result => { const { fine, stuck } = await result; return { fine, stuck } }

/** The three that the shop asks. `heard` is what arrived, and for each line in `trouble`, the answer is 500. */
const helpers = async t => {
  const heard = []
  const trouble = new Set()
  for (const name of ['stock', 'bank', 'packers']) {
    await t.service(name, { 'PUT /orders/:id': ({ params }) => {
      const line = `${name} ${params.id}`
      if (trouble.has(line)) return { status: 500, body: { error: 'Oh no' } }
      heard.push(line)
      return { status: 200, body: { id: Number(params.id) } }
    } })
  }
  return { heard, trouble }
}
const buys = t => t.http('POST', '/purchases', { body: { item: 'Umbrella' } })
const stateOf = async (t, id) => (await t.http('GET', `/purchases/${id}`)).body?.state

const moves = async (t, ...events) => { for (const [train, track, version] of events) await t.tell('moved', train, { train, track, version }); await t.settle() }
const signOf = async (t, train) => (await t.http('GET', `/signs/${encodeURIComponent(train)}`)).body?.track ?? null
const announced = async t => (await t.events('announce')).map(e => [e.key, e.value])

const NIGHT = together(
  own('payments', 'What our shop has written down', [['id', 'int primary key'], ['guest', 'text not null'], ['cents', 'int not null'], ['state', 'text not null']], [
    [1, 'Ann', 1900, 'paid'], [2, 'Ben', 1200, 'refused'], [3, 'Cem', 2500, 'paid'], [4, 'Dee', 900, 'paid'], [5, 'Eva', 3200, 'paid'], [6, 'Finn', 1500, 'unknown'], [7, 'Gus', 700, 'paid'],
  ]),
  own('bank_list', 'What the bank says it has taken', [['id', 'int primary key'], ['cents', 'int not null']], [[1, 1900], [4, 900], [5, 2300], [6, 1500], [7, 700], [9, 400]]),
)
const plainRows = t => t.returned.map(({ id, ours, theirs, what }) => ({ id, ours, theirs, what }))

const lessons = {
  'design-pay-once': {
    mode: 'write', file: either('PayDesk.java', 'pay-desk.js'),
    story: 'Ann buys a ticket on her phone. She presses “Pay”, the train goes into a tunnel, and nothing happens. So she presses it again. When the tunnel ends, she has one ticket, and has paid for two.',
    learn: [
      'To the shop, two clicks look like two people who want the same thing. Only the page knows that it’s one. So the page makes up a **key**, once for each thing that somebody wants, and sends it along every time. Payment services call it `Idempotency-Key`.',
      'Do you remember the points desk? It wrote down the id **after** the work, because an error meant that nothing had happened. With a card, you never know that. So here, it’s the other way round: first write down the key, then take the money, then add the answer.',
      'A table where the key is unique does that even for two at the same moment. Only one of them gets its row in. The other one finds that row. If there’s no answer in it yet, the first one is still at work.',
      'Whoever comes again gets the **same answer** as the first time, and also the same no. If the key is known, but the amount is another one, something is wrong with the page. Then don’t guess. Refuse.',
    ],
    ...lit(`
class Main {
  static final Map<String, String> answers = new ConcurrentHashMap<>();
  static int bikes = 1;

  static String rent(String key) {
    boolean isNew = answers.putIfAbsent(key, "one moment") == null; ‹1,2›
    if (!isNew) return answers.get(key); ‹3›
    String answer = bikes > 0 ? "bike " + bikes-- : "none left"; ‹1,4›
    answers.put(key, answer); ‹1,4›
    return answer;
  }

  public static void main(String[] args) {
    System.out.println("click-1: " + rent("click-1")); ‹1›
    System.out.println("click-1: " + rent("click-1")); ‹2›
    System.out.println("click-2: " + rent("click-2")); ‹4›
    bikes++; ‹5›
    System.out.println("click-2: " + rent("click-2")); ‹5›
  }
}
`, `
const answers = new Map()
let bikes = 1

function rent(key) {
  const isNew = !answers.has(key) ‹1,2›
  if (!isNew) return answers.get(key) ‹3›
  answers.set(key, 'one moment') ‹1›
  const answer = bikes > 0 ? \`bike \${bikes--}\` : 'none left' ‹1,4›
  answers.set(key, answer) ‹1,4›
  return answer
}

console.log(\`click-1: \${rent('click-1')}\`) ‹1›
console.log(\`click-1: \${rent('click-1')}\`) ‹2›
console.log(\`click-2: \${rent('click-2')}\`) ‹4›
bikes++ ‹5›
console.log(\`click-2: \${rent('click-2')}\`) ‹5›
`, on => watch(
      [on(1), 'A new key. It’s written down first, then comes the work, and then the answer.', { 'click-1': 'bike 1', bikes: 0 }],
      [on(2), 'The same click again. Its key is there already, so it isn’t new.', { 'click-1': 'bike 1' }],
      [on(3), 'So nobody does any work. It gets the answer from before.', { answer: 'bike 1' }],
      [on(4), 'Another click has another key. There’s no bike left, and that’s an answer, too.', { 'click-2': 'none left' }],
      [on(5), 'Somebody brings a bike back. The old click still gets its old answer.', { bikes: 1, 'click-2': 'none left' }],
    )),
    task: 'Write `PayDesk(ledger, cards)`. `pay(key, card, cents)` charges the card and gives back an `Answer`. Its `note` is the receipt, or `“Not enough money”` if `charge` throws `NoMoney`. The same key again gets the same answer, and never charges the card again. If it comes with another card or another amount, throw `KeyTrouble`. If there’s no answer to it yet, throw `StillBusy`. After any other error, nobody knows whether the money is gone. So let that error out, and leave the key without an answer.',
    given: [
      file('Cards.java cards.js', `
/** @param note the number of the receipt, or why it didn't work */
record Answer(boolean paid, String note) {}

interface Cards {
  /** Takes the money, and gives back the number of the receipt. With NoMoney, it has taken nothing. After any other error, nobody knows. */
  String charge(String card, int cents);
}

class NoMoney extends RuntimeException {
  NoMoney() {
    super("There isn't enough on this card");
  }
}

/** This key was for something else. */
class KeyTrouble extends RuntimeException {
  KeyTrouble(String message) {
    super(message);
  }
}

/** There's no answer yet. Come back in a moment. */
class StillBusy extends RuntimeException {
  StillBusy(String message) {
    super(message);
  }
}
`, `
/** This only shows what it can do. An Answer is { paid, note }: the note is the receipt, or why it didn’t work. */
class Cards {
  /** Takes the money, and gives back the number of the receipt. With NoMoney, it has taken nothing. After any other error, nobody knows. */
  async charge(card, cents) {
    throw new Error('All cards need a charge of their own')
  }
}

class NoMoney extends Error {
  constructor() {
    super('There isn’t enough on this card')
  }
}

/** This key was for something else. */
class KeyTrouble extends Error {}

/** There’s no answer yet. Come back in a moment. */
class StillBusy extends Error {}

module.exports = { Cards, NoMoney, KeyTrouble, StillBusy }
`),
      file('Ledger.java ledger.js', `
/** One payment, as it's written down. There's no answer until it's finished. */
record Entry(String card, int cents, Answer answer) {}

/** Stands for a table in a database. Its key is unique. */
class Ledger {
  private final Map<String, Entry> rows = new ConcurrentHashMap<>();

  /** INSERT … ON CONFLICT DO NOTHING. True if the key is new, and false if it was there already. */
  boolean begin(String key, String card, int cents) {
    return rows.putIfAbsent(key, new Entry(card, cents, null)) == null;
  }

  /** Null if there's no such key. */
  Entry find(String key) {
    return rows.get(key);
  }

  /** Adds the answer. */
  void finish(String key, Answer answer) {
    rows.computeIfPresent(key, (k, entry) -> new Entry(entry.card(), entry.cents(), answer));
  }
}
`, `
/** Stands for a table in a database. Its key is unique. An entry is { card, cents, answer }, and there’s no answer until it’s finished. */
class Ledger {
  #rows = new Map()

  /** INSERT … ON CONFLICT DO NOTHING. True if the key is new, and false if it was there already. */
  async begin(key, card, cents) {
    if (this.#rows.has(key)) return false
    this.#rows.set(key, { card, cents, answer: null })
    return true
  }

  /** Null if there’s no such key. */
  async find(key) {
    return this.#rows.get(key) ?? null
  }

  /** Adds the answer. */
  async finish(key, answer) {
    this.#rows.set(key, { ...this.#rows.get(key), answer })
  }
}

module.exports = { Ledger }
`),
    ],
    starter: code(`
class PayDesk {
  private final Ledger ledger;
  private final Cards cards;

  PayDesk(Ledger ledger, Cards cards) {
    this.ledger = ledger;
    this.cards = cards;
  }

  Answer pay(String key, String card, int cents) {
    return new Answer(true, cards.charge(card, cents));
  }
}
`, `
const { NoMoney, KeyTrouble, StillBusy } = require('./cards')

class PayDesk {
  #ledger
  #cards

  constructor(ledger, cards) {
    this.#ledger = ledger
    this.#cards = cards
  }

  async pay(key, card, cents) {
    return { paid: true, note: await this.#cards.charge(card, cents) }
  }
}

module.exports = { PayDesk }
`),
    solution: code(`
class PayDesk {
  private final Ledger ledger;
  private final Cards cards;

  PayDesk(Ledger ledger, Cards cards) {
    this.ledger = ledger;
    this.cards = cards;
  }

  Answer pay(String key, String card, int cents) {
    if (!ledger.begin(key, card, cents)) return again(key, card, cents);
    Answer answer = charge(card, cents);
    ledger.finish(key, answer);
    return answer;
  }

  private Answer charge(String card, int cents) {
    try {
      return new Answer(true, cards.charge(card, cents));
    } catch (NoMoney e) {
      return new Answer(false, "Not enough money");
    }
  }

  private Answer again(String key, String card, int cents) {
    Entry first = ledger.find(key);
    if (!first.card().equals(card) || first.cents() != cents) throw new KeyTrouble(key + " was for something else");
    if (first.answer() == null) throw new StillBusy("There's no answer to " + key + " yet");
    return first.answer();
  }
}
`, `
const { NoMoney, KeyTrouble, StillBusy } = require('./cards')

class PayDesk {
  #ledger
  #cards

  constructor(ledger, cards) {
    this.#ledger = ledger
    this.#cards = cards
  }

  async pay(key, card, cents) {
    if (!await this.#ledger.begin(key, card, cents)) return this.#again(key, card, cents)
    const answer = await this.#charge(card, cents)
    await this.#ledger.finish(key, answer)
    return answer
  }

  async #charge(card, cents) {
    try {
      return { paid: true, note: await this.#cards.charge(card, cents) }
    } catch (error) {
      if (!(error instanceof NoMoney)) throw error
      return { paid: false, note: 'Not enough money' }
    }
  }

  async #again(key, card, cents) {
    const first = await this.#ledger.find(key)
    if (first.card !== card || first.cents !== cents) throw new KeyTrouble(\`\${key} was for something else\`)
    if (!first.answer) throw new StillBusy(\`There’s no answer to \${key} yet\`)
    return first.answer
  }
}

module.exports = { PayDesk }
`),
    hints: [
      '`begin` does two things at once: it writes down the key, and says whether it’s new. So call it first, before any money moves. If it says `true`, charge the card, and write down the answer with `finish`.',
      'If `begin` says `false`, look at what’s there with `find(key)`. Compare the card and the amount first, then see whether there’s an answer.',
      'Catch only `NoMoney`, and make an `Answer` out of it, with “paid” as `false`. That one is written down with `finish` as well. «A `catch (RuntimeException e)`¦A `catch` without `if (!(error instanceof NoMoney)) throw error`» would also turn a dead line into a no.',
    ],
    tests: [
      check('Somebody pays', async t => {
        const { cards, desk: d } = await desk(t)
        t.assert.equal(await said(d.pay('click-1', 'Ann', 900)), { paid: true, note: 'R1' }, 'the answer when Ann pays 9 euros')
        t.assert.equal(await said(d.pay('click-2', 'Ann', 900)), { paid: true, note: 'R2' }, 'the answer when she buys the same thing again, with a new key,')
        t.assert.equal(await t.read(cards, 'taken'), ['Ann 900', 'Ann 900'], 'what was taken from the cards')
      }, { with: [TEST_CARDS] }),
      check('The same key pays once', async t => {
        const { cards, desk: d } = await desk(t)
        const first = await said(d.pay('click-1', 'Ann', 900))
        t.assert.equal(await said(d.pay('click-1', 'Ann', 900)), first, 'the answer to the same key again')
        t.assert.equal(await t.read(cards, 'taken'), ['Ann 900'], 'what was taken from the cards')
      }, { with: [TEST_CARDS] }),
      check('A no stays a no', async t => {
        const { cards, desk: d } = await desk(t)
        const no = { paid: false, note: 'Not enough money' }
        t.assert.equal(await said(d.pay('click-1', 'Ben', 900)), no, 'the answer when Ben has 5 euros and has to pay 9')
        await cards.put('Ben', 2000)
        t.assert.equal(await said(d.pay('click-1', 'Ben', 900)), no, 'the answer to the same key, after Ben got some money,')
        t.assert.equal(await said(d.pay('click-2', 'Ben', 900)), { paid: true, note: 'R1' }, 'the answer to a new key after that')
      }, { with: [TEST_CARDS] }),
      check('A key is for one thing', async t => {
        const { cards, desk: d } = await desk(t)
        await d.pay('click-1', 'Ann', 900)
        for (const [card, cents, what] of [['Ann', 1200, 'another amount'], ['Ben', 900, 'another card']]) {
          const { type } = await t.refusal(() => d.pay('click-1', card, cents), `A known key with ${what}`)
          t.assert.equal(type, 'KeyTrouble', `the error for a known key with ${what}`)
        }
        t.assert.equal(await t.read(cards, 'taken'), ['Ann 900'], 'what was taken from the cards')
      }, { with: [TEST_CARDS] }),
      check('The line goes dead', async t => {
        const { cards, desk: d } = await desk(t)
        await cards.linesGoDead()
        const { type: first } = await t.refusal(() => d.pay('click-1', 'Ann', 900), 'A payment where the line goes dead')
        t.assert.ok(!['KeyTrouble', 'StillBusy', 'NoMoney'].includes(first), `The line went dead, but the error was ${first}. Let the error out as it is.`)
        const { type } = await t.refusal(() => d.pay('click-1', 'Ann', 900), 'The same key, when nobody knows what became of the first try,')
        t.assert.equal(type, 'StillBusy', 'the error for a key that has no answer yet')
        t.assert.equal(await t.read(cards, 'taken'), ['Ann 900'], 'what was taken from the cards')
      }, { with: [TEST_CARDS] }),
      check('Twice at the same moment', t => t.together({
        start: x => desk(x),
        callers: [['The first click', x => x.desk.pay('click-1', 'Ann', 900)], ['The second one', x => x.desk.pay('click-1', 'Ann', 900)]],
        judge: async (results, { cards, desk: d }, x) => {
          const taken = await x.read(cards, 'taken')
          if (taken.length !== 1) return `Ann pressed “Pay” twice, for one ticket, and paid ${taken.length} times.`
          const odd = results.find(r => r.error && r.error.type !== 'StillBusy')
          if (odd) return `One of the two got ${odd.error.type}. If the other one is still at work, that’s StillBusy.`
          const { note } = await d.pay('click-1', 'Ann', 900)
          return note === 'R1' ? null : `Afterwards, the answer to the same key should be R1, but it was ${note}.`
        },
      }), { with: [TEST_CARDS] }),
    ],
    takeaway: 'Write down the key, then take the money, then write down the answer. If it stops in between, you know that something is open. What became of it is the next question.',
  },

  'design-ask-again': {
    mode: 'write', file: either('shop/Cashier.java', 'shop/cashier.js'), services: ['shop'], peers: ['bank'],
    story: 'The shop asks the bank for nine euros, and gets no answer. “Payment failed”, says the page. So Ann goes to the kiosk, and buys her umbrella there. In the evening, she looks at her account: the shop has her nine euros, too.',
    learn: [
      'If there’s no answer, three things can have happened. The question never arrived. The other one is still at work. Or it’s done, and only the answer got lost. From here, they all look the same. So the honest word is **unknown**, and never “failed”.',
      'You can **send it again**, with the same key. That says: I still want this. Then it doesn’t matter which of the three it was. Without a key, each try could be a new payment.',
      'Or you can **ask what became of it**. That changes nothing, so it’s right if nobody wants the thing any more. A question with `GET` must never change anything. Some programs even repeat it by themselves.',
      'Only what the bank really says is an answer: 201 is a yes, and 402 is a no. 503 is neither, and 409 only means that it’s still at work.',
    ],
    exampleIn: {
      file: either('shop/Main.java', 'shop/main.js'),
      peers: { taxis: { 'POST /rides': { status: 201, body: { taxi: 12 } }, 'GET /rides/:key': { taxi: 12 } } }, lose: { taxis: 1 },
    },
    ...lit(`
record Ride(int taxi) {}

class Main {
  public static void main(String[] args) {
    RestClient taxis = RestClient.create("http://taxis:8080");
    try {
      Ride ride = taxis.post().uri("/rides") ‹1›
          .header("Idempotency-Key", "ride-5").retrieve().body(Ride.class); ‹1›
      System.out.println("It's taxi " + ride.taxi());
    } catch (ResourceAccessException e) { ‹2›
      System.out.println("No answer. That isn't a no"); ‹2›
    }
    Ride ride = taxis.get().uri("/rides/{key}", "ride-5") ‹3›
        .retrieve().body(Ride.class); ‹4›
    System.out.println("Taxi " + ride.taxi() + " is on its way"); ‹4›
  }
}
`, `
const taxis = 'http://taxis:8080'

async function main() {
  try {
    const answer = await fetch(\`\${taxis}/rides\`, { ‹1›
      method: 'POST', headers: { 'Idempotency-Key': 'ride-5' }, ‹1›
    })
    console.log(\`It’s taxi \${(await answer.json()).taxi}\`)
  } catch { ‹2›
    console.log('No answer. That isn’t a no') ‹2›
  }
  const answer = await fetch(\`\${taxis}/rides/ride-5\`) ‹3›
  const { taxi } = await answer.json() ‹4›
  console.log(\`Taxi \${taxi} is on its way\`) ‹4›
}

main()
`, on => talk(['shop', 'taxis'],
      [on(1), 'We order a taxi, and give the ride a key.', 'shop -> taxis: POST /rides'],
      [on(2), 'The taxis have sent one, but the answer gets lost. We don’t know anything.', 'shop <x taxis'],
      [on(3), 'So we ask what became of ride-5. That doesn’t order a second one.', 'shop -> taxis: GET /rides/ride-5'],
      [on(4), 'It’s on its way. If we had said “failed”, somebody would walk now.', 'shop <- taxis: 200'],
    )),
    task: 'Write `Cashier(bankUrl)`. `pay(order, card, cents)` sends `{ card, cents }` to `POST /payments`, and the key for order 17 is `order-17`, in the header `Idempotency-Key`. 201 is `PAID`, and 402 is `REFUSED`. Everything else isn’t an answer, so send it again: three tries in all, and no longer than a second for each. After that, it’s `UNKNOWN`. `look(order)` only asks, with `GET /payments/order-17`. The `state` in the answer is `“paid”` or `“refused”`. With 404, it’s `MISSING`, and without an answer, it’s `UNKNOWN`.',
    given: [
      file('shop/Outcome.java shop/outcome.js', `
enum Outcome {
  PAID,
  REFUSED,
  /** The bank has never heard of it. */
  MISSING,
  /** Nobody can tell right now. */
  UNKNOWN
}

/** What we send to the bank. */
record Payment(String card, int cents) {}

/** What it says when we ask for a payment. The state is "paid" or "refused". */
record Look(String state) {}
`, `
const PAID = 'PAID'
const REFUSED = 'REFUSED'
/** The bank has never heard of it. */
const MISSING = 'MISSING'
/** Nobody can tell right now. */
const UNKNOWN = 'UNKNOWN'

module.exports = { PAID, REFUSED, MISSING, UNKNOWN }
`),
    ],
    starter: code(`
class Cashier {
  private final RestClient bank;

  Cashier(String bankUrl) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofSeconds(1));
    this.bank = RestClient.builder().baseUrl(bankUrl).requestFactory(limits).build();
  }

  Outcome pay(long order, String card, int cents) {
    try {
      bank.post().uri("/payments").body(new Payment(card, cents)).retrieve().toBodilessEntity();
      return Outcome.PAID;
    } catch (RestClientException e) {
      return Outcome.REFUSED;
    }
  }

  Outcome look(long order) {
    return Outcome.UNKNOWN;
  }
}
`, `
const { PAID, REFUSED, MISSING, UNKNOWN } = require('./outcome')

class Cashier {
  #url

  constructor(bankUrl) {
    this.#url = bankUrl
  }

  async pay(order, card, cents) {
    const answer = await fetch(\`\${this.#url}/payments\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card, cents }),
    })
    return answer.ok ? PAID : REFUSED
  }

  async look(order) {
    return UNKNOWN
  }
}

module.exports = { Cashier }
`),
    solution: code(`
class Cashier {
  private static final int TRIES = 3;

  private final RestClient bank;

  Cashier(String bankUrl) {
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofSeconds(1));
    this.bank = RestClient.builder().baseUrl(bankUrl).requestFactory(limits).build();
  }

  Outcome pay(long order, String card, int cents) {
    for (int i = 0; i < TRIES; i++) {
      try {
        bank.post().uri("/payments").header("Idempotency-Key", keyOf(order)).body(new Payment(card, cents)).retrieve().toBodilessEntity();
        return Outcome.PAID;
      } catch (HttpClientErrorException e) {
        if (e.getStatusCode() == HttpStatus.PAYMENT_REQUIRED) return Outcome.REFUSED;
      } catch (RestClientException e) {
        continue; // No answer isn't a no, and the same key makes the next try harmless.
      }
    }
    return Outcome.UNKNOWN;
  }

  Outcome look(long order) {
    try {
      Look payment = bank.get().uri("/payments/{key}", keyOf(order)).retrieve().body(Look.class);
      return payment.state().equals("paid") ? Outcome.PAID : Outcome.REFUSED;
    } catch (HttpClientErrorException.NotFound e) {
      return Outcome.MISSING;
    } catch (RestClientException e) {
      return Outcome.UNKNOWN;
    }
  }

  private String keyOf(long order) {
    return "order-" + order;
  }
}
`, `
const { PAID, REFUSED, MISSING, UNKNOWN } = require('./outcome')

const TRIES = 3
const LIMIT = 1000

class Cashier {
  #url

  constructor(bankUrl) {
    this.#url = bankUrl
  }

  async pay(order, card, cents) {
    for (let i = 0; i < TRIES; i++) {
      const status = await this.#send(order, { card, cents })
      if (status === 201) return PAID
      if (status === 402) return REFUSED
    }
    return UNKNOWN
  }

  async look(order) {
    try {
      const answer = await fetch(\`\${this.#url}/payments/order-\${order}\`, { signal: AbortSignal.timeout(LIMIT) })
      if (answer.status === 404) return MISSING
      if (!answer.ok) return UNKNOWN
      const { state } = await answer.json()
      return state === 'paid' ? PAID : REFUSED
    } catch {
      return UNKNOWN
    }
  }

  /** Gives back the status, or null without an answer. The same key makes another try harmless. */
  async #send(order, payment) {
    try {
      const answer = await fetch(\`\${this.#url}/payments\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': \`order-\${order}\` },
        body: JSON.stringify(payment),
        signal: AbortSignal.timeout(LIMIT),
      })
      return answer.status
    } catch {
      return null
    }
  }
}

module.exports = { Cashier }
`),
    hints: [
      'Go round three times. Only two things end it early: 201 and 402. «A 402 arrives as an `HttpClientErrorException`, and `e.getStatusCode() == HttpStatus.PAYMENT_REQUIRED` tells you.¦`fetch` gives you both as `answer.status`. Everything else goes on to the next round.»',
      '«`.header("Idempotency-Key", "order-" + order)` belongs between `uri` and `body`. Catch `RestClientException` for all the rest, and do nothing in there.¦Put `\'Idempotency-Key\': `order-${order}`` into the headers, and `signal: AbortSignal.timeout(1000)` next to them. If time runs out, `fetch` throws an error, so catch it.»',
      '`look` needs one try and no key in a header, as it only reads. 404 is `MISSING`, everything else that isn’t fine is `UNKNOWN`, and otherwise the `state` tells you.',
    ],
    tests: [
      check('The bank says yes', async t => {
        const { cashier } = await bank(t)
        t.assert.equal(await cashier.pay(17, 'Ann', 900), 'PAID', 'what pay says when the bank answers 201')
        const [call, ...more] = sent(t)
        t.assert.equal(call.body, { card: 'Ann', cents: 900 }, 'what was sent to the bank')
        t.assert.equal(call.headers['idempotency-key'], 'order-17', 'the Idempotency-Key for order 17')
        t.assert.equal(more.length, 0, 'how many more tries there were after a yes')
      }),
      check('The bank says no', async t => {
        const { cashier } = await bank(t)
        t.assert.equal(await cashier.pay(18, 'Ben', 900), 'REFUSED', 'what pay says when the bank answers 402')
        t.assert.equal(sent(t).length, 1, 'how often the bank was asked. A no is an answer, so that')
      }),
      check('An answer gets lost', async t => {
        const { cashier, service, payments } = await bank(t)
        service.lose(1)
        t.assert.equal(await cashier.pay(17, 'Ann', 900), 'PAID', 'what pay says when the first answer got lost')
        service.lose(2)
        t.assert.equal(await cashier.pay(18, 'Ben', 900), 'REFUSED', 'what pay says when the bank said no, and two answers got lost,')
        t.assert.equal([...payments.keys()], ['order-17', 'order-18'], 'the payments that the bank knows')
      }),
      check('503 and 409 aren’t answers', async t => {
        const { cashier } = await bank(t, [503, 409])
        t.assert.equal(await cashier.pay(17, 'Ann', 900), 'PAID', 'what pay says after a 503, a 409 and then a 201')
        t.assert.equal(sent(t).map(c => c.headers['idempotency-key']), ['order-17', 'order-17', 'order-17'], 'the keys of the three tries')
      }),
      check('Nobody knows', async t => {
        const { cashier, service } = await bank(t, [500, 500, 500])
        t.assert.equal(await cashier.pay(17, 'Ann', 900), 'UNKNOWN', 'what pay says after three times 500')
        t.assert.equal(sent(t).length, 3, 'how often pay has tried, when each answer was a 500,')
        await service.stop()
        t.assert.equal(await cashier.pay(18, 'Ann', 900), 'UNKNOWN', 'what pay says when the bank is off')
      }),
      check('It doesn’t wait for ever', async t => {
        const { cashier, service } = await bank(t)
        service.slow(20_000)
        const before = t.now()
        t.assert.equal(await cashier.pay(17, 'Ann', 900), 'UNKNOWN', 'what pay says when the bank needs 20 seconds')
        const seconds = (t.now() - before) / 1000
        t.assert.ok(seconds < 3.8, `The bank is slow today, and pay took ${Math.round(seconds)} seconds. Three tries of one second are the most.`)
      }),
      check('To look isn’t to pay', async t => {
        const { cashier, service } = await bank(t)
        await cashier.pay(17, 'Ann', 900)
        await cashier.pay(18, 'Ben', 900)
        t.assert.equal([await cashier.look(17), await cashier.look(18), await cashier.look(19)], ['PAID', 'REFUSED', 'MISSING'], 'what look says about a payment, a refused one, and one that never arrived')
        await service.stop()
        t.assert.equal(await cashier.look(17), 'UNKNOWN', 'what look says when the bank is off')
        t.assert.equal(sent(t).length, 2, 'how many payments were sent. look should send none, so that')
      }),
      check('Trouble while looking', async t => {
        const { cashier } = await bank(t, [503])
        t.assert.equal(await cashier.look(17), 'UNKNOWN', 'what look says when the bank answers 503')
      }),
    ],
    takeaway: 'There are three answers: yes, no, and nobody knows. If you mix up the last two, somebody pays for nothing.',
  },

  'design-saga': {
    mode: 'write', file: either('Saga.java', 'saga.js'),
    story: 'The travel desk books the train, then the hotel, then the boat to the island. The boat is full. “Sorry”, says the desk, and that’s it. A week later, Ann gets a bill for a train and a hotel that she can’t use.',
    learn: [
      'Inside one database, `ROLLBACK` takes everything back. But the train, the hotel and the boat belong to three companies. What’s booked there stays booked, whatever happens somewhere else.',
      'So every step gets a **way back**: cancel the hotel, refund the card. If one of them says no, undo the ones before it, and begin with the last. That’s called a **saga**.',
      'A clear no means that this step has done nothing. But without an answer, nobody knows. So undo that one, too. For that, the way back has to be harmless if there’s nothing to undo.',
      'The way back can fail as well. Try it again, and if it still doesn’t work, say so, so that a person can look into it. And what can’t be undone at all, like a parcel that has left, comes **last**.',
    ],
    ...lit(`
class Main {
  static void book(String what) {
    if (what.equals("boat")) throw new IllegalStateException("The boat is full"); ‹3›
    System.out.println("booked: " + what);
  }

  public static void main(String[] args) {
    Deque<String> done = new ArrayDeque<>(); ‹1›
    try {
      for (String what : List.of("train", "hotel", "boat")) {
        book(what); ‹1,2›
        done.push(what); ‹1,2›
      }
    } catch (IllegalStateException e) { ‹3›
      System.out.println(e.getMessage()); ‹3›
      for (String what : done) { ‹4›
        System.out.println("cancelled: " + what); ‹4,5›
      }
    }
  }
}
`, `
function book(what) {
  if (what === 'boat') throw new Error('The boat is full') ‹3›
  console.log(\`booked: \${what}\`)
}

const done = [] ‹1›
try {
  for (const what of ['train', 'hotel', 'boat']) {
    book(what) ‹1,2›
    done.push(what) ‹1,2›
  }
} catch (error) { ‹3›
  console.log(error.message) ‹3›
  for (const what of done.reverse()) { ‹4›
    console.log(\`cancelled: \${what}\`) ‹4,5›
  }
}
`, on => watch(
      [on(1), 'The train is booked. We write down that it’s done.', { done: 'train' }],
      [on(2), 'So is the hotel. The last one lies on top.', { done: 'hotel, train' }],
      [on(3), 'The boat is full. That was a clear no, so nothing was booked there.', { boat: 'no' }],
      [on(4), 'Now we go back, and begin with the last one. The hotel is cancelled.', { done: 'train' }],
      [on(5), 'Then the train. Ann stays at home, but she pays for nothing.', { done: 'nothing' }],
    )),
    task: 'Write `Saga(steps)`. `run(trip)` runs all steps, one after the other. If one of them throws `Refused`, undo the ones before it, the last one first, and don’t run the others. After any other error, nobody knows whether that step has worked, so undo it, too, before the ones before it. If `undo` throws an error, try it again, up to three times in all. If it still fails, go on with the others. At the end, give back a `Result`: `fine` if all steps have worked, and in `stuck` the names of all steps that couldn’t be undone.',
    given: [
      file('Step.java step.js', `
/** One part of a trip, at a company of its own. */
interface Step {
  String name();

  /** Throws Refused if it can't be done, and then nothing has happened. After any other error, nobody knows. */
  void run(int trip);

  /** The way back. It does no harm if there's nothing to undo. */
  void undo(int trip);
}

class Refused extends RuntimeException {
  Refused(String message) {
    super(message);
  }
}

/** @param stuck the names of the steps that couldn't be undone */
record Result(boolean fine, List<String> stuck) {}
`, `
/** One part of a trip, at a company of its own. This only shows what it can do. */
class Step {
  name = 'step'

  /** Throws Refused if it can’t be done, and then nothing has happened. After any other error, nobody knows. */
  async run(trip) {}

  /** The way back. It does no harm if there’s nothing to undo. */
  async undo(trip) {}
}

class Refused extends Error {}

module.exports = { Step, Refused }
`),
    ],
    starter: code(`
class Saga {
  private final List<Step> steps;

  Saga(List<Step> steps) {
    this.steps = List.copyOf(steps);
  }

  Result run(int trip) {
    for (Step step : steps) {
      step.run(trip);
    }
    return new Result(true, List.of());
  }
}
`, `
const { Refused } = require('./step')

class Saga {
  #steps

  constructor(steps) {
    this.#steps = [...steps]
  }

  /** Gives back { fine, stuck }. */
  async run(trip) {
    for (const step of this.#steps) {
      await step.run(trip)
    }
    return { fine: true, stuck: [] }
  }
}

module.exports = { Saga }
`),
    solution: code(`
class Saga {
  private static final int TRIES = 3;

  private final List<Step> steps;

  Saga(List<Step> steps) {
    this.steps = List.copyOf(steps);
  }

  Result run(int trip) {
    Deque<Step> done = new ArrayDeque<>();
    for (Step step : steps) {
      try {
        step.run(trip);
        done.push(step);
      } catch (Refused e) {
        return new Result(false, undo(done, trip));
      } catch (RuntimeException e) {
        done.push(step); // Nobody knows whether it has worked. To undo it is safe.
        return new Result(false, undo(done, trip));
      }
    }
    return new Result(true, List.of());
  }

  /** Gives back the names of those that are stuck. */
  private List<String> undo(Deque<Step> done, int trip) {
    List<String> stuck = new ArrayList<>();
    for (Step step : done) {
      if (!isUndone(step, trip)) stuck.add(step.name());
    }
    return stuck;
  }

  private boolean isUndone(Step step, int trip) {
    for (int i = 0; i < TRIES; i++) {
      try {
        step.undo(trip);
        return true;
      } catch (RuntimeException e) {
        // Once more. If it stays like that, its name is in the result.
      }
    }
    return false;
  }
}
`, `
const { Refused } = require('./step')

const TRIES = 3

class Saga {
  #steps

  constructor(steps) {
    this.#steps = [...steps]
  }

  /** Gives back { fine, stuck }. */
  async run(trip) {
    const done = []
    for (const step of this.#steps) {
      try {
        await step.run(trip)
        done.unshift(step)
      } catch (error) {
        // Without a clear no, nobody knows whether it has worked. To undo it is safe.
        if (!(error instanceof Refused)) done.unshift(step)
        return { fine: false, stuck: await this.#undo(done, trip) }
      }
    }
    return { fine: true, stuck: [] }
  }

  /** Gives back the names of those that are stuck. */
  async #undo(done, trip) {
    const stuck = []
    for (const step of done) {
      if (!await this.#isUndone(step, trip)) stuck.push(step.name)
    }
    return stuck
  }

  async #isUndone(step, trip) {
    for (let i = 0; i < TRIES; i++) {
      try {
        await step.undo(trip)
        return true
      } catch {
        // Once more. If it stays like that, its name is in the result.
      }
    }
    return false
  }
}

module.exports = { Saga }
`),
    hints: [
      'Keep a list of the steps that are done, with the last one in front. «`push` of an `ArrayDeque` does that, and a `for` loop then begins with the last one.¦`done.unshift(step)` does that.» If something goes wrong, go through that list and undo each of them.',
      'There are two kinds of errors. With `Refused`, the step isn’t on the list. With any other error, put it on the list first, and then go back. «Catch `Refused` before `RuntimeException`, as it’s the special case.¦`error instanceof Refused` tells you which one it is.»',
      'Put “undo one step, three tries at most” into a method of its own, which says whether it has worked. If not, add the name of the step to `stuck`, and go on with the next one.',
    ],
    tests: [
      check('All is well', async t => {
        const { diary, saga } = await trip(t, 'train', 'hotel', 'boat')
        t.assert.equal(await ended(saga.run(7)), { fine: true, stuck: [] }, 'the result when every step works')
        t.assert.equal(await t.read(diary, 'lines'), ['train 7', 'hotel 7', 'boat 7'], 'what was done')
      }, { with: [TEST_STEP] }),
      check('The boat is full', async t => {
        const { diary, steps, saga } = await trip(t, 'train', 'hotel', 'boat')
        await steps.boat.isFull()
        t.assert.equal(await ended(saga.run(7)), { fine: false, stuck: [] }, 'the result when the boat is full')
        t.assert.equal(await t.read(diary, 'lines'), ['train 7', 'hotel 7', 'undo hotel 7', 'undo train 7'], 'what was done, with a boat that’s full,')
      }, { with: [TEST_STEP] }),
      check('After a no, nobody goes on', async t => {
        const { diary, steps, saga } = await trip(t, 'train', 'hotel', 'boat')
        await steps.train.isFull()
        t.assert.equal(await ended(saga.run(7)), { fine: false, stuck: [] }, 'the result when the train is full')
        t.assert.equal(await t.read(diary, 'lines'), [], 'what was done, with a train that’s full,')
      }, { with: [TEST_STEP] }),
      check('No answer from the hotel', async t => {
        const { diary, steps, saga } = await trip(t, 'train', 'hotel', 'boat')
        await steps.hotel.isSilent()
        t.assert.equal(await ended(saga.run(7)), { fine: false, stuck: [] }, 'the result when the hotel doesn’t answer')
        t.assert.equal(await t.read(diary, 'lines'), ['train 7', 'hotel 7', 'undo hotel 7', 'undo train 7'], 'what was done, with a hotel that books a room, but doesn’t say so,')
      }, { with: [TEST_STEP] }),
      check('The way back needs a second try', async t => {
        const { diary, steps, saga } = await trip(t, 'train', 'hotel', 'boat')
        await steps.boat.isFull()
        await steps.hotel.isStuck(2)
        t.assert.equal(await ended(saga.run(7)), { fine: false, stuck: [] }, 'the result when the hotel can be cancelled at the third try')
        t.assert.equal(await t.read(diary, 'lines'), ['train 7', 'hotel 7', 'tried to undo hotel', 'tried to undo hotel', 'undo hotel 7', 'undo train 7'], 'what was done')
      }, { with: [TEST_STEP] }),
      check('One is stuck, and the others aren’t', async t => {
        const { diary, steps, saga } = await trip(t, 'train', 'hotel', 'car', 'boat')
        await steps.boat.isFull()
        await steps.hotel.isStuck(99)
        t.assert.equal(await ended(saga.run(7)), { fine: false, stuck: ['hotel'] }, 'the result when the hotel can’t be cancelled')
        const lines = await t.read(diary, 'lines')
        t.assert.equal(lines.filter(l => l.startsWith('undo')), ['undo car 7', 'undo train 7'], 'what was undone, when the hotel was stuck,')
        t.assert.equal(lines.filter(l => l.startsWith('tried')).length, 3, 'how often it tried to cancel the hotel')
      }, { with: [TEST_STEP] }),
      check('Every trip begins anew', async t => {
        const { diary, steps, saga } = await trip(t, 'train', 'hotel')
        await saga.run(7)
        await steps.hotel.isFull()
        await saga.run(8)
        t.assert.equal(await t.read(diary, 'lines'), ['train 7', 'hotel 7', 'train 8', 'undo train 8'], 'what was done, after a good trip 7 and a hotel that was full for trip 8,')
      }, { with: [TEST_STEP] }),
    ],
    takeaway: 'For every step, build the way back, too. Then a no at the end costs nobody anything.',
  },

  'design-resume': {
    mode: 'write', file: either('shop/Checkout.java', 'shop/checkout.js'), services: ['shop'], peers: ['stock', 'bank', 'packers'], database: true,
    story: 'At 12:14, the shop got an update, and started again. That took four seconds. Just before that, it had taken Ann’s money. When it came back, it didn’t remember a thing. Her umbrella is still on the shelf, with her name on it.',
    learn: [
      'A program can stop between any two lines: an update, no more memory, a cable. Whatever was only in a variable is gone. So everything that has to go on needs a place in the **database**.',
      'Write down **how far** each order is, after every step: `new`, `taken`, `paid`, `sent`. At the start, look for all that aren’t finished, and go on from there. You don’t need a second program for that. It’s the same code as the first time.',
      'Between “done” and “written down”, it can stop as well. Then the same step comes once more. That’s why the others have to know the order by its number, so that the second time does no harm. You can’t avoid “once more”, but you can avoid “never”.',
      'So write it down **after** the step. If you do it before, and then it stops, the order says “paid”, and nobody has paid.',
    ],
    exampleIn: { file: either('shop/Main.java', 'shop/main.js') },
    ...lit(`
class Main {
  static final List<String> DOORS = List.of("north", "east", "south");
  static int locked = 0; // Think of a table: this survives

  static void walk(boolean phoneRings) {
    for (String door : DOORS.subList(locked, DOORS.size())) { ‹1,4›
      System.out.println("locks the " + door + " door"); ‹1,2,4›
      if (phoneRings && door.equals("east")) return; ‹2›
      locked++; ‹1,5›
    }
    System.out.println("Good night"); ‹5›
  }

  public static void main(String[] args) {
    walk(true); ‹1›
    System.out.println("Where was I? " + locked + " is done"); ‹3›
    walk(false); ‹4›
  }
}
`, `
const doors = ['north', 'east', 'south']
let locked = 0 // Think of a table: this survives

function walk(phoneRings) {
  for (const door of doors.slice(locked)) { ‹1,4›
    console.log(\`locks the \${door} door\`) ‹1,2,4›
    if (phoneRings && door === 'east') return ‹2›
    locked++ ‹1,5›
  }
  console.log('Good night') ‹5›
}

walk(true) ‹1›
console.log(\`Where was I? \${locked} is done\`) ‹3›
walk(false) ‹4›
`, on => watch(
      [on(1), 'The night watchman locks the first door, and writes that down.', { locked: 1 }],
      [on(2), 'He locks the second one. Then the phone rings, before he can write it down.', { locked: 1, east: 'locked' }],
      [on(3), 'Where was he? In the book, there’s one door.', { locked: 1 }],
      [on(4), 'So he goes to the second door again. It’s locked already, and that does no harm.', { locked: 1, east: 'locked, twice' }],
      [on(5), 'Then the third one. No door was left open.', { locked: 3, answer: 'Good night' }],
    )),
    task: 'Write the `Checkout` of the shop. `place(item)` saves a new order, and goes as far as it can: `others.take(id)`, then `others.pay(id)`, then `others.send(id)`. After each of them, write down how far it is with `purchases.move(id, from, to)`: from `“new”` to `“taken”`, to `“paid”`, to `“sent”`. If somebody doesn’t answer, stop there, and give back the order as it is. `goOn()` is called at the start, and then every two seconds. It goes on with all orders that aren’t sent yet, each from where it was. If one of them is stuck, the others still go on.',
    given: [
      either({ name: 'shop/Purchase.java', code: `/** An order, and how far it is: "new", "taken", "paid" or "sent". */
@Entity
@Table(name = "purchases")
class Purchase {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  private String item;
  private String state = "new";

  protected Purchase() {}

  Purchase(String item) {
    this.item = item;
  }

  public Long getId() { return id; }
  public String getItem() { return item; }
  public String getState() { return state; }
}

interface Purchases extends JpaRepository<Purchase, Long> {
  /** All that aren't in this state: findByStateNotOrderById("sent"). */
  List<Purchase> findByStateNotOrderById(String state);

  /**
   * Writes down how far it is. If it isn't in \`from\` any more, somebody was faster, and nothing happens.
   * This goes straight to the table. With clearAutomatically, Spring forgets the old object, so that
   * whoever looks next sees the new state.
   */
  @Modifying(clearAutomatically = true)
  @Transactional
  @Query("update Purchase p set p.state = :to where p.id = :id and p.state = :from")
  int move(@Param("id") long id, @Param("from") String from, @Param("to") String to);
}
` }, { name: 'shop/purchases.js', code: `/** The orders, and how far they are: 'new', 'taken', 'paid' or 'sent'. An order is { id, item, state }. */
class Purchases {
  #db

  constructor(db) {
    this.#db = db
  }

  async add(item) {
    const { rows: [purchase] } = await this.#db.query('INSERT INTO purchases (item) VALUES ($1) RETURNING *', [item])
    return purchase
  }

  async find(id) {
    const { rows: [purchase] } = await this.#db.query('SELECT * FROM purchases WHERE id = $1', [id])
    return purchase ?? null
  }

  /** All that aren’t sent yet. */
  async open() {
    const { rows } = await this.#db.query("SELECT * FROM purchases WHERE state <> 'sent' ORDER BY id")
    return rows
  }

  /** Writes down how far it is. If it isn’t in \`from\` any more, somebody was faster, and nothing happens. */
  async move(id, from, to) {
    await this.#db.query('UPDATE purchases SET state = $3 WHERE id = $1 AND state = $2', [id, from, to])
  }
}

module.exports = { Purchases }
` }),
      either({ name: 'shop/Others.java', code: `/** Asks the other services. They know each order by its number, so the same one twice does no harm. */
@Component
class Others {
  private final String stock;
  private final String bank;
  private final String packers;
  private final RestClient http;

  Others(@Value("\${stock.url}") String stock, @Value("\${bank.url}") String bank, @Value("\${packers.url}") String packers) {
    this.stock = stock;
    this.bank = bank;
    this.packers = packers;
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofSeconds(1));
    this.http = RestClient.builder().requestFactory(limits).build();
  }

  void take(long id) {
    ask(stock, id);
  }

  void pay(long id) {
    ask(bank, id);
  }

  void send(long id) {
    ask(packers, id);
  }

  /** Throws a RestClientException if there's no yes. */
  private void ask(String who, long id) {
    http.put().uri(who + "/orders/{id}", id).retrieve().toBodilessEntity();
  }
}
` }, { name: 'shop/others.js', code: `const STOCK = process.env.STOCK_URL ?? 'http://localhost:8081'
const BANK = process.env.BANK_URL ?? 'http://localhost:8082'
const PACKERS = process.env.PACKERS_URL ?? 'http://localhost:8083'

/** Throws an error if there’s no yes. */
async function ask(who, id) {
  const answer = await fetch(\`\${who}/orders/\${id}\`, { method: 'PUT', signal: AbortSignal.timeout(1000) })
  if (!answer.ok) throw new Error(\`The answer was \${answer.status}\`)
}

/** Asks the other services. They know each order by its number, so the same one twice does no harm. */
const others = {
  take: id => ask(STOCK, id),
  pay: id => ask(BANK, id),
  send: id => ask(PACKERS, id),
}

module.exports = { others }
` }),
      either({ name: 'shop/ShopApi.java', code: `record NewPurchase(String item) {}

@Configuration
@EnableScheduling
class Clock {}

@RestController
class ShopApi {
  private final Checkout checkout;
  private final Purchases purchases;

  ShopApi(Checkout checkout, Purchases purchases) {
    this.checkout = checkout;
    this.purchases = purchases;
  }

  @PostMapping("/purchases")
  @ResponseStatus(HttpStatus.CREATED)
  Purchase place(@RequestBody NewPurchase sent) {
    return checkout.place(sent.item());
  }

  @GetMapping("/purchases/{id}")
  Purchase one(@PathVariable long id) {
    return purchases.findById(id).orElseThrow();
  }

  /** At the start, and then two seconds after the last round. */
  @Scheduled(fixedDelay = 2000)
  void round() {
    checkout.goOn();
  }
}
` }, { name: 'shop/app.js', code: `const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { Pool } = require('pg')
const { Checkout } = require('./checkout')
const { others } = require('./others')
const { Purchases } = require('./purchases')

const db = new Pool({ connectionString: process.env.DATABASE_URL })
const purchases = new Purchases(db)
const checkout = new Checkout(purchases, others)

const app = express()
app.use(express.json())
app.post('/purchases', async (req, res) => res.status(201).json(await checkout.place(req.body.item)))
app.get('/purchases/:id', async (req, res) => res.json(await purchases.find(req.params.id)))

/** At the start, and then two seconds after the last round. */
async function round() {
  try {
    await checkout.goOn()
  } catch (error) {
    console.error(error)
  }
  setTimeout(round, 2000)
}

async function start() {
  await db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  round()
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}
if (require.main === module) start()

module.exports = { start }
` }),
      either(undefined, { name: 'shop/schema.sql', code: `CREATE TABLE IF NOT EXISTS purchases (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item text NOT NULL,
  state text NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'taken', 'paid', 'sent'))
);
` }),
      settingsFile('shop', { stock: 8081, bank: 8082, packers: 8083 }),
    ],
    starter: code(`
@Service
class Checkout {
  private final Purchases purchases;
  private final Others others;

  Checkout(Purchases purchases, Others others) {
    this.purchases = purchases;
    this.others = others;
  }

  Purchase place(String item) {
    long id = purchases.save(new Purchase(item)).getId();
    others.take(id);
    others.pay(id);
    others.send(id);
    purchases.move(id, "new", "sent");
    return purchases.findById(id).orElseThrow();
  }

  void goOn() {
  }
}
`, `
class Checkout {
  #purchases
  #others

  constructor(purchases, others) {
    this.#purchases = purchases
    this.#others = others
  }

  async place(item) {
    const { id } = await this.#purchases.add(item)
    await this.#others.take(id)
    await this.#others.pay(id)
    await this.#others.send(id)
    await this.#purchases.move(id, 'new', 'sent')
    return this.#purchases.find(id)
  }

  async goOn() {
  }
}

module.exports = { Checkout }
`),
    solution: code(`
@Service
class Checkout {
  private final Purchases purchases;
  private final Others others;

  Checkout(Purchases purchases, Others others) {
    this.purchases = purchases;
    this.others = others;
  }

  Purchase place(String item) {
    Purchase purchase = purchases.save(new Purchase(item));
    goOn(purchase);
    return purchases.findById(purchase.getId()).orElseThrow();
  }

  void goOn() {
    for (Purchase purchase : purchases.findByStateNotOrderById("sent")) {
      goOn(purchase);
    }
  }

  /** From where it is, as far as it gets. Each step is written down once it's done. */
  private void goOn(Purchase purchase) {
    long id = purchase.getId();
    String state = purchase.getState();
    try {
      if (state.equals("new")) {
        others.take(id);
        purchases.move(id, "new", "taken");
        state = "taken";
      }
      if (state.equals("taken")) {
        others.pay(id);
        purchases.move(id, "taken", "paid");
      }
      others.send(id);
      purchases.move(id, "paid", "sent");
    } catch (RestClientException e) {
      System.out.println("Order " + id + " has to wait: " + e.getMessage());
    }
  }
}
`, `
class Checkout {
  #purchases
  #others

  constructor(purchases, others) {
    this.#purchases = purchases
    this.#others = others
  }

  async place(item) {
    const purchase = await this.#purchases.add(item)
    await this.#goOnWith(purchase)
    return this.#purchases.find(purchase.id)
  }

  async goOn() {
    for (const purchase of await this.#purchases.open()) {
      await this.#goOnWith(purchase)
    }
  }

  /** From where it is, as far as it gets. Each step is written down once it’s done. */
  async #goOnWith({ id, state }) {
    try {
      if (state === 'new') {
        await this.#others.take(id)
        await this.#purchases.move(id, 'new', 'taken')
        state = 'taken'
      }
      if (state === 'taken') {
        await this.#others.pay(id)
        await this.#purchases.move(id, 'taken', 'paid')
      }
      await this.#others.send(id)
      await this.#purchases.move(id, 'paid', 'sent')
    } catch (error) {
      console.log(\`Order \${id} has to wait: \${error.message}\`)
    }
  }
}

module.exports = { Checkout }
`),
    hints: [
      'Write one method that goes on with one order, from wherever it is. Then `place` saves a new one and calls it, and `goOn` calls it for each one that’s open: «`purchases.findByStateNotOrderById("sent")`¦`await this.#purchases.open()`».',
      'Look at the state before each step. If it’s “new”, take the goods, write down “taken”, and keep in mind that it’s “taken” now. If it’s “taken”, pay, and so on. So an order that’s “taken” skips the first step.',
      'If somebody doesn’t answer, `Others` throws «a `RestClientException`¦an error». Catch it in the method for one order, not around the loop. Then the next order still gets its turn.',
    ],
    tests: [
      check('All the way', async t => {
        const { heard } = await helpers(t)
        const { status, body } = await buys(t)
        t.assert.equal([status, body?.state], [201, 'sent'], 'the status and the state of a new order')
        t.assert.equal(heard, ['stock 1', 'bank 1', 'packers 1'], 'who was asked, and for which order')
      }),
      ...[['stock', 'the goods are taken'], ['bank', 'Ann has paid'], ['packers', 'the parcel is sent']].map(([name, what]) => check(`It dies when ${what}`, async t => {
        const { heard } = await helpers(t)
        t.dies('shop', { asking: name })
        await buys(t)
        await t.start('shop')
        await t.forward(3000)
        t.assert.equal(await stateOf(t, 1), 'sent', `the state of the order, three seconds after the shop died while it asked the service ${name} and came back,`)
        t.assert.equal(heard, ['stock 1', 'bank 1', 'packers 1'].flatMap(h => (h.startsWith(name) ? [h, h] : [h])), `who was asked, when the shop died before it heard the answer of the service ${name},`)
      })),
      check('It dies before anybody has paid', async t => {
        const { heard } = await helpers(t)
        t.dies('shop', { asking: 'bank', before: true })
        await buys(t)
        await t.start('shop')
        await t.forward(3000)
        t.assert.ok(heard.includes('bank 1'), 'The shop died just before it asked the bank. Now it’s back, but the bank has never heard of order 1. Write down “paid” after the bank has said yes, not before.')
        t.assert.equal(await stateOf(t, 1), 'sent', 'the state of the order, three seconds after the shop came back,')
      }),
      check('The bank is away for a while', async t => {
        const { heard } = await helpers(t)
        await t.stop('bank')
        const { status, body } = await buys(t)
        t.assert.equal([status, body?.state], [201, 'taken'], 'the status and the state of a new order, while the bank is off')
        await t.start('bank')
        await t.forward(3000)
        t.assert.equal(await stateOf(t, 1), 'sent', 'the state three seconds after the bank came back')
        t.assert.equal(heard, ['stock 1', 'bank 1', 'packers 1'], 'who was asked, and for which order')
      }),
      check('One is stuck, and the others go on', async t => {
        const { trouble } = await helpers(t)
        trouble.add('bank 1')
        await buys(t)
        await t.stop('packers')
        await buys(t)
        await t.start('packers')
        await t.forward(3000)
        t.assert.equal([await stateOf(t, 1), await stateOf(t, 2)], ['taken', 'sent'], 'the states of two orders, when the bank answers 500 for the first one,')
      }),
      check('What’s sent stays sent', async t => {
        const { heard } = await helpers(t)
        await buys(t)
        await t.restart('shop')
        await t.forward(5000)
        t.assert.equal(heard, ['stock 1', 'bank 1', 'packers 1'], 'who was asked, when the shop started again after the order was sent,')
      }),
    ],
    takeaway: 'Do it, write down that it’s done, and then the next step. Whoever starts again looks into the table, and goes on.',
  },

  'design-order': {
    mode: 'write', file: either('signs/Signs.java', 'signs/signs.js'), services: ['signs'], topics: ['moved', 'announce'],
    story: 'Train 12 was moved to track 4, and a minute later to track 7. The sign said 7, and then 4 again. The first message had been stuck somewhere, and came last. Sixty people were on platform 4, and watched their train leave from platform 7.',
    learn: [
      'Kafka cuts each topic into **partitions**, so that several machines can share the work. Things stay in order only within one of them. The **key** decides: the same key always goes to the same partition. So take as the key what has to stay in order. Here, that’s the train.',
      'Between two different trains, nobody promises an order. You don’t need one, and that’s what makes it fast.',
      'But something can still come late or twice, for example if a service sends it again after a crash. So each event carries a **version**, which grows with every change of that train. Whoever listens keeps the last one, and ignores everything that isn’t newer.',
      'Be careful with what’s gone. If a train is cancelled, and you forget all about it, an old event brings it back. So keep its version, even if there’s nothing left to show.',
    ],
    exampleIn: { file: either('signs/Main.java', 'signs/main.js') },
    ...lit(`
record Price(String item, int cents, int version) {}

class Main {
  static final Map<String, Price> latest = new HashMap<>();

  static void hear(Price price) {
    Price known = latest.get(price.item()); ‹2,3›
    if (known != null && known.version() >= price.version()) { ‹3,4›
      System.out.println("Too late: " + price.cents()); ‹3,4›
      return;
    }
    latest.put(price.item(), price); ‹1,2›
    System.out.println(price.item() + " is " + price.cents()); ‹1,2›
  }

  public static void main(String[] args) {
    hear(new Price("Tea", 200, 1)); ‹1›
    hear(new Price("Tea", 280, 3)); ‹2›
    hear(new Price("Tea", 250, 2)); ‹3›
    hear(new Price("Tea", 280, 3)); ‹4›
  }
}
`, `
const latest = new Map()

function hear({ item, cents, version }) {
  const known = latest.get(item) ‹2,3›
  if (known && known.version >= version) { ‹3,4›
    console.log(\`Too late: \${cents}\`) ‹3,4›
    return
  }
  latest.set(item, { cents, version }) ‹1,2›
  console.log(\`\${item} is \${cents}\`) ‹1,2›
}

hear({ item: 'Tea', cents: 200, version: 1 }) ‹1›
hear({ item: 'Tea', cents: 280, version: 3 }) ‹2›
hear({ item: 'Tea', cents: 250, version: 2 }) ‹3›
hear({ item: 'Tea', cents: 280, version: 3 }) ‹4›
`, on => watch(
      [on(1), 'The first price for tea. Nothing is known yet, so we take it.', { Tea: '200, version 1' }],
      [on(2), 'Version 3 is newer than version 1. Somewhere, there must be a version 2.', { Tea: '280, version 3' }],
      [on(3), 'Here it is, but it’s too late. We know something newer, so nothing changes.', { Tea: '280, version 3' }],
      [on(4), 'Version 3 comes a second time. It isn’t newer either, so that’s harmless, too.', { Tea: '280, version 3' }],
    )),
    task: 'Write the `Signs` at the platforms. They hear `moved`, as the group `signs`. Each event is `{ train, track, version }`, with the train as the key. If the train is cancelled, `track` is `null`. `track(train)` says what the sign shows: the track from the newest event, or `null`. Ignore every event that isn’t newer than what you know of this train. Whenever the sign of a train changes, tell the loudspeakers in `announce`, with the train as the key: `{ train, track }`. If it still shows the same, say nothing.',
    given: [
      ...kafkaFiles('signs'),
      either({ name: 'signs/SignsApi.java', code: `/** An event in \`moved\`. The track is null if the train is cancelled. */
record Moved(String train, Integer track, int version) {}

/** An event in \`announce\`. */
record Announced(String train, Integer track) {}

record Sign(Integer track) {}

/** Shows a sign, so that we can look. */
@RestController
class SignsApi {
  private final Signs signs;

  SignsApi(Signs signs) {
    this.signs = signs;
  }

  @GetMapping("/signs/{train}")
  Sign sign(@PathVariable String train) {
    return new Sign(signs.track(train));
  }
}
` }, { name: 'signs/app.js', code: `const express = require('express')
const { Signs } = require('./signs')

const signs = new Signs()

/** Shows a sign, so that we can look. */
const app = express()
app.get('/signs/:train', (req, res) => res.json({ track: signs.track(req.params.train) }))

async function start() {
  await signs.start()
  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? 8080, () => done(server))
  })
}
if (require.main === module) start()

module.exports = { start }
` }),
    ],
    starter: code(`
@Component
class Signs {
  private final Map<String, Integer> tracks = new HashMap<>();
  private final KafkaTemplate<String, Object> kafka;

  Signs(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @KafkaListener(topics = "moved", groupId = "signs")
  void hear(Moved event) {
    tracks.put(event.train(), event.track());
  }

  Integer track(String train) {
    return tracks.get(train);
  }
}
`, `
const { publish, listen } = require('./events')

class Signs {
  #tracks = new Map()

  async start() {
    await listen('signs', 'moved', event => this.hear(event))
  }

  async hear({ train, track, version }) {
    this.#tracks.set(train, track)
  }

  track(train) {
    return this.#tracks.get(train) ?? null
  }
}

module.exports = { Signs }
`),
    solution: code(`
@Component
class Signs {
  private final Map<String, Moved> latest = new ConcurrentHashMap<>();
  private final KafkaTemplate<String, Object> kafka;

  Signs(KafkaTemplate<String, Object> kafka) {
    this.kafka = kafka;
  }

  @KafkaListener(topics = "moved", groupId = "signs")
  void hear(Moved event) {
    String train = event.train();
    Moved known = latest.get(train);
    if (known != null && known.version() >= event.version()) return;
    Integer before = track(train);
    latest.put(train, event); // Also if it's cancelled. Otherwise an old event would bring it back.
    if (!Objects.equals(before, event.track())) kafka.send("announce", train, new Announced(train, event.track()));
  }

  Integer track(String train) {
    Moved known = latest.get(train);
    return known == null ? null : known.track();
  }
}
`, `
const { publish, listen } = require('./events')

class Signs {
  #latest = new Map() // train → { track, version }

  async start() {
    await listen('signs', 'moved', event => this.hear(event))
  }

  async hear({ train, track, version }) {
    const known = this.#latest.get(train)
    if (known && known.version >= version) return
    const before = this.track(train)
    this.#latest.set(train, { track, version }) // Also if it’s cancelled. Otherwise an old event would bring it back.
    if (before !== track) await publish('announce', train, { train, track })
  }

  track(train) {
    return this.#latest.get(train)?.track ?? null
  }
}

module.exports = { Signs }
`),
    hints: [
      'The track alone isn’t enough. Keep the version, too: «a `Map<String, Moved>` with the whole event¦a map from the train to `{ track, version }`».',
      'If you know the train, and the version you know is the same or higher, go back at once. Otherwise look what the sign shows now, keep the new event, and compare.',
      'Don’t take a cancelled train out of the map. Keep it, with `null` as its track. «Compare with `Objects.equals(before, event.track())`, as both of them can be `null`.¦Then `track(train)` still gives `null`.»',
    ],
    tests: [
      check('The sign shows where the train is', async t => {
        await moves(t, ['Train 12', 4, 1], ['Train 30', 2, 1], ['Train 12', 7, 2])
        t.assert.equal([await signOf(t, 'Train 12'), await signOf(t, 'Train 30'), await signOf(t, 'Train 99')], [7, 2, null], 'the signs of train 12, which was moved twice, of train 30, and of a train that nobody knows')
      }),
      check('Too late', async t => {
        await moves(t, ['Train 12', 7, 2], ['Train 12', 4, 1])
        t.assert.equal(await signOf(t, 'Train 12'), 7, 'the sign, when version 2 says track 7, and then version 1 comes and says 4,')
        t.assert.equal(await announced(t), [['Train 12', { train: 'Train 12', track: 7 }]], 'what the loudspeakers got to hear')
      }),
      check('Each change is announced once', async t => {
        await moves(t, ['Train 12', 4, 1], ['Train 12', 7, 2])
        t.assert.equal(await announced(t), [['Train 12', { train: 'Train 12', track: 4 }], ['Train 12', { train: 'Train 12', track: 7 }]], 'what was announced')
        await moves(t, ['Train 12', 7, 2])
        t.assert.equal((await announced(t)).length, 2, 'how much was announced, after the last event came once more,')
      }),
      check('The same track isn’t news', async t => {
        await moves(t, ['Train 12', 4, 1], ['Train 12', 4, 3], ['Train 12', 9, 2])
        t.assert.equal(await signOf(t, 'Train 12'), 4, 'the sign after version 1 (track 4), version 3 (track 4) and then version 2 (track 9)')
        t.assert.equal((await announced(t)).length, 1, 'how often it was announced')
      }),
      check('A cancelled train doesn’t come back', async t => {
        await moves(t, ['Train 12', 4, 1], ['Train 12', null, 3], ['Train 12', 7, 2])
        t.assert.equal(await signOf(t, 'Train 12'), null, 'the sign, when version 3 cancels the train, and then version 2 comes and says track 7,')
        t.assert.equal((await announced(t)).map(([, { track }]) => track), [4, null], 'the tracks that were announced')
        await moves(t, ['Train 12', 5, 4])
        t.assert.equal(await signOf(t, 'Train 12'), 5, 'the sign, when version 4 says that it runs after all,')
      }),
      check('A train that was never there', async t => {
        await moves(t, ['Train 12', null, 1])
        t.assert.equal(await announced(t), [], 'what was announced for a train that was cancelled before it had a track')
      }),
    ],
    takeaway: 'The key keeps the order as long as nothing goes wrong. The version does it also when something does.',
  },

  'design-nightly': {
    kind: 'sql', mode: 'write', railway: false, tables: [], ...NIGHT,
    story: 'You’ve done everything right: keys, undo, versions. Still, at the end of the month, the shop is short of 36 euros. Somebody restored a backup, somebody corrected a price by hand, and once, there was a bug. Nobody noticed, because nobody looked.',
    learn: [
      'Two systems that should say the same will say different things one day. So shops with money **compare** every night: the bank sends its list, and a program looks for the differences. That’s called **reconciliation**.',
      'The interesting rows are those that one side doesn’t have. An ordinary `JOIN` leaves out exactly those. `FULL JOIN` keeps the rows of both sides, and puts `NULL` where the other one has nothing.',
      '`NULL <> 5` isn’t true, and it isn’t false either. So `<>` misses the missing ones. `IS DISTINCT FROM` counts `NULL` as a value like any other.',
      'First choose the rows that count, and then join. With a `WHERE` after a `FULL JOIN`, you’d throw out the rows that your own side doesn’t have. And only report the differences. A person or a rule decides what to do. Never just copy the other side.',
    ],
    example: `WITH board (id, hook) AS (
  VALUES (1, 'A'), (2, 'B'), (4, 'D')
), book (id, hook) AS (
  VALUES (1, 'A'), (2, 'C'), (3, 'E')
)
SELECT id, board.hook AS board, book.hook AS book
FROM board
FULL JOIN book USING (id)
WHERE board.hook IS DISTINCT FROM book.hook
ORDER BY id;`,
    visual: film('board and book', ['id', 'board', 'book'], [{ key: 1, id: 1, board: 'A', book: 'A' }, { key: 2, id: 2, board: 'B', book: 'C' }])
      .step([1, 2, 3, 4, 5], 'Which key hangs on which hook? The board says one thing, and the book says another.', { hot: ['board', 'book'] })
      .step([7], 'A `JOIN` only finds the keys that are in both. Those are 1 and 2.')
      .step([8], 'With `FULL JOIN`, the others are there as well: 3 isn’t on the board, and 4 isn’t in the book.', ({ rows }) => ({ rows: [...rows, { key: 3, id: 3, board: null, book: 'E' }, { key: 4, id: 4, board: 'D', book: null }], fresh: [3, 4] }))
      .step([9], 'Key 1 is the same on both sides, so it isn’t interesting. A `NULL` counts as different.', { off: [1], fresh: [] })
      .step([6, 10], 'Three keys to look into, sorted by their number.', ({ rows }) => ({ title: 'what comes back', rows: rows.slice(1), off: [] })).done(),
    task: 'Compare our `payments` with the `bank_list` of last night. Both have the number of the order as `id`. Of ours, only those count that are `paid`. Give back a row for each difference, sorted by `id`, with four columns: `id`, `ours` and `theirs` with the cents of each side, and `what`. That’s `missing at the bank`, `missing with us`, or `another amount`.',
    starter: `SELECT id, payments.cents AS ours, bank_list.cents AS theirs
FROM payments
JOIN bank_list USING (id)
WHERE payments.cents <> bank_list.cents
ORDER BY id;`,
    solution: `WITH paid AS (
  SELECT id, cents
  FROM payments
  WHERE state = 'paid'
)
SELECT id, paid.cents AS ours, bank_list.cents AS theirs,
  CASE
    WHEN bank_list.cents IS NULL THEN 'missing at the bank'
    WHEN paid.cents IS NULL THEN 'missing with us'
    ELSE 'another amount'
  END AS what
FROM paid
FULL JOIN bank_list USING (id)
WHERE paid.cents IS DISTINCT FROM bank_list.cents
ORDER BY id;`,
    hints: [
      'Begin with a list of our payments that count: `WITH paid AS (SELECT id, cents FROM payments WHERE state = \'paid\')`. After that, work with `paid` instead of `payments`.',
      'Then it’s like the example: `FULL JOIN bank_list USING (id)`, and only those rows where one side `IS DISTINCT FROM` the other.',
      '`CASE WHEN bank_list.cents IS NULL THEN \'missing at the bank\' WHEN … THEN … ELSE \'another amount\' END AS what` makes the last column.',
    ],
    tests: [
      check('All differences, and nothing else', async t => t.assert.equal(plainRows(t), [
        { id: 3, ours: 2500, theirs: null, what: 'missing at the bank' },
        { id: 5, ours: 3200, theirs: 2300, what: 'another amount' },
        { id: 6, ours: null, theirs: 1500, what: 'missing with us' },
        { id: 9, ours: null, theirs: 400, what: 'missing with us' },
      ], 'the differences of last night')),
      check('A night without any trouble', async t => t.assert.equal(plainRows(t), [], 'the differences, when both lists say the same,'), { before: "DELETE FROM bank_list; INSERT INTO bank_list (id, cents) SELECT id, cents FROM payments WHERE state = 'paid';" }),
      check('The bank’s list is empty', async t => t.assert.equal(plainRows(t).map(r => `${r.id} ${r.what}`), ['1 missing at the bank', '3 missing at the bank', '4 missing at the bank', '5 missing at the bank', '7 missing at the bank'], 'the differences, when the bank’s list is empty,'), { before: 'DELETE FROM bank_list;' }),
      check('The bank took money for something that was refused', async t => t.assert.equal(plainRows(t).filter(r => r.id === 2), [{ id: 2, ours: null, theirs: 1200, what: 'missing with us' }], 'the row for order 2, which was refused here, but is on the bank’s list,'), { before: 'INSERT INTO bank_list (id, cents) VALUES (2, 1200);' }),
    ],
    takeaway: 'Build it so that nothing goes wrong. Then compare every night, as if you didn’t believe it.',
  },
}

export default { lessons, build, test }
