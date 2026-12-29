// The bank that some builds pay at. It isn't ours, so it's given: it keeps cards and payments, and the same key
// is always the same payment.
import { either } from '../../language.js'
import { database, refusal, start } from './service.js'

/** `port` is where it listens at home. */
export const bankFiles = port => [
  either({ name: 'bank/Payment.java', code: `/** Somebody's card, and what's on it, in cents. */
@Entity
@Table(name = "cards")
class Card {
  @Id
  private String name;
  private int cents;

  protected Card() {}

  Card(String name, int cents) {
    this.name = name;
    this.cents = cents;
  }

  public String getName() { return name; }
  public int getCents() { return cents; }
}

interface Cards extends JpaRepository<Card, String> {
  List<Card> findAllByOrderByName();

  @Modifying
  @Query("update Card c set c.cents = c.cents - :cents where c.name = :name and c.cents >= :cents")
  int take(@Param("name") String name, @Param("cents") int cents);

  @Modifying
  @Query("update Card c set c.cents = c.cents + :cents where c.name = :name")
  int give(@Param("name") String name, @Param("cents") int cents);
}

/** A payment. Its id is the key that it came with. The state is "paid", "refused" or "refunded". */
@Entity
@Table(name = "payments")
class Payment {
  @Id
  private String id;
  private String card;
  private int cents;
  private String state;

  protected Payment() {}

  Payment(String id, String card, int cents, String state) {
    this.id = id;
    this.card = card;
    this.cents = cents;
    this.state = state;
  }

  public String getId() { return id; }
  public String getCard() { return card; }
  public int getCents() { return cents; }
  public String getState() { return state; }
}

interface Payments extends JpaRepository<Payment, String> {
  /** Gives back 1, or 0 if it isn't paid, or if the money is back already. */
  @Modifying(clearAutomatically = true)
  @Query("update Payment p set p.state = 'refunded' where p.id = :id and p.state = 'paid'")
  int refund(@Param("id") String id);
}
` }, { name: 'bank/schema.sql', code: `-- Somebody’s card, and what’s on it, in cents.
CREATE TABLE IF NOT EXISTS cards (
  name text PRIMARY KEY,
  cents int NOT NULL CHECK (cents >= 0)
);

-- A payment. Its id is the key that it came with.
CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY,
  card text NOT NULL,
  cents int NOT NULL,
  state text NOT NULL CHECK (state IN ('paid', 'refused', 'refunded'))
);

INSERT INTO cards VALUES ('Ann', 20000), ('Ben', 500) ON CONFLICT DO NOTHING;
` }),
  either({ name: 'bank/Bank.java', code: `/** Takes money, and gives it back. The same key is the same payment, whatever happened to the answer. */
@Service
class Bank implements CommandLineRunner {
  private final Cards cards;
  private final Payments payments;

  Bank(Cards cards, Payments payments) {
    this.cards = cards;
    this.payments = payments;
  }

  @Override
  public void run(String... args) {
    if (cards.count() == 0) cards.saveAll(List.of(new Card("Ann", 20000), new Card("Ben", 500)));
  }

  /** A no is written down as well. So it's still a no if the same payment comes again. */
  @Transactional
  Payment pay(String key, String card, int cents) {
    Payment known = payments.findById(key).orElse(null);
    if (known != null && (!known.getCard().equals(card) || known.getCents() != cents)) {
      throw new Refusal(HttpStatus.BAD_REQUEST, "This key belongs to another payment");
    }
    if (known != null) return known;
    boolean enough = cards.take(card, cents) == 1;
    return payments.save(new Payment(key, card, cents, enough ? "paid" : "refused"));
  }

  @Transactional
  Payment refund(String key) {
    boolean owed = payments.refund(key) == 1;
    Payment payment = payments.findById(key).orElseThrow(() -> new Refusal(HttpStatus.NOT_FOUND, "Nobody has paid with this key"));
    if (owed) cards.give(payment.getCard(), payment.getCents());
    return payment;
  }
}

record NewPayment(String card, int cents) {}

/** Turns requests into calls to the bank. */
@RestController
class BankController {
  private final Bank bank;
  private final Cards cards;
  private final Payments payments;

  BankController(Bank bank, Cards cards, Payments payments) {
    this.bank = bank;
    this.cards = cards;
    this.payments = payments;
  }

  @GetMapping("/cards")
  List<Card> cards() {
    return cards.findAllByOrderByName();
  }

  @GetMapping("/payments")
  List<Payment> payments() {
    return payments.findAll();
  }

  @PostMapping("/payments")
  @ResponseStatus(HttpStatus.CREATED)
  Payment pay(@RequestHeader("Idempotency-Key") String key, @RequestBody NewPayment sent) {
    Payment payment = bank.pay(key, sent.card(), sent.cents());
    if (payment.getState().equals("refused")) throw new Refusal(HttpStatus.PAYMENT_REQUIRED, "There isn't enough money on this card");
    return payment;
  }

  @PostMapping("/payments/{key}/refund")
  Payment refund(@PathVariable String key) {
    return bank.refund(key);
  }
}
` }, { name: 'bank/bank.js', code: `const { Refusal } = require('./refusal')

/** Takes money, and gives it back. The same key is the same payment, whatever happened to the answer. */
class Bank {
  #transaction

  constructor(transaction) {
    this.#transaction = transaction
  }

  /** A no is written down as well. So it’s still a no if the same payment comes again. */
  pay(key, card, cents) {
    return this.#transaction(async one => {
      const { rows: [known] } = await one.query('SELECT * FROM payments WHERE id = $1', [key])
      if (known && (known.card !== card || known.cents !== cents)) throw new Refusal(400, 'This key belongs to another payment')
      if (known) return known
      const { rowCount } = await one.query('UPDATE cards SET cents = cents - $2 WHERE name = $1 AND cents >= $2', [card, cents])
      const { rows: [payment] } = await one.query('INSERT INTO payments VALUES ($1, $2, $3, $4) RETURNING *', [key, card, cents, rowCount ? 'paid' : 'refused'])
      return payment
    })
  }

  refund(key) {
    return this.#transaction(async one => {
      const { rows: [owed] } = await one.query("UPDATE payments SET state = 'refunded' WHERE id = $1 AND state = 'paid' RETURNING *", [key])
      if (owed) {
        await one.query('UPDATE cards SET cents = cents + $2 WHERE name = $1', [owed.card, owed.cents])
        return owed
      }
      const { rows: [payment] } = await one.query('SELECT * FROM payments WHERE id = $1', [key])
      if (!payment) throw new Refusal(404, 'Nobody has paid with this key')
      return payment
    })
  }
}

module.exports = { Bank }
` }),
  either(undefined, { name: 'bank/app.js', code: `const express = require('express')
const { Bank } = require('./bank')
const { db, prepare, transaction } = require('./db')
const { Refusal, refusals } = require('./refusal')

const bank = new Bank(transaction)

/** Turns requests into calls to the bank. */
const app = express()
app.use(express.json())
app.get('/cards', async (req, res) => res.json((await db.query('SELECT * FROM cards ORDER BY name')).rows))
app.get('/payments', async (req, res) => res.json((await db.query('SELECT * FROM payments')).rows))

app.post('/payments', async (req, res) => {
  const key = req.get('Idempotency-Key')
  if (!key) throw new Refusal(400, 'A payment needs a key, in the header Idempotency-Key')
  const payment = await bank.pay(key, req.body.card, req.body.cents)
  if (payment.state === 'refused') throw new Refusal(402, 'There isn’t enough money on this card')
  res.status(201).json(payment)
})
app.post('/payments/:key/refund', async (req, res) => res.json(await bank.refund(req.params.key)))
app.use(refusals)

${start(port, `  await prepare()
`)}` }),
  database('bank'),
  refusal('bank'),
]
