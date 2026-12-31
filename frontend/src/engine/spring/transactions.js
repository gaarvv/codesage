// What @Transactional and TransactionTemplate say: whether to join a transaction or to begin one,
// and which exceptions undo it. The transactions themselves are in session.js.
import { JavaError } from '../java/parser.js'
import { didYouMean, Native } from '../java/values.js'

const WAYS = ['REQUIRED', 'REQUIRES_NEW', 'MANDATORY', 'SUPPORTS', 'NOT_SUPPORTED', 'NEVER', 'NESTED']
const SETS = ['readOnly', 'propagation', 'rollbackFor', 'noRollbackFor', 'rollbackForClassName', 'noRollbackForClassName', 'isolation', 'timeout', 'label', 'value', 'transactionManager']
export const TRANSACTION_TYPES = ['TransactionTemplate', 'TransactionStatus']

/** What no rule speaks of: unchecked exceptions undo the work, checked ones don’t. */
export const undoesByItself = rt => e => !e.obj || rt.isA(e.obj.cls, 'RuntimeException') || rt.isA(e.obj.cls, 'Error')

export function installTransactions(rt, db) {
  rt.extraConstants.Propagation = Object.fromEntries(WAYS.map((name, i) => [name, i + 1]))
  rt.extraConstants.Isolation = { DEFAULT: 1, READ_UNCOMMITTED: 2, READ_COMMITTED: 3, REPEATABLE_READ: 4, SERIALIZABLE: 5 }
  const byItself = undoesByItself(rt)
  const listed = v => (v === undefined ? [] : v.t === 'array' ? v.items : [v])

  /** The rules of one annotation: of all that fit an exception, the one closest to it wins. */
  function rulesOf(tx, line) {
    const rules = []
    for (const [key, undoes] of [['rollbackFor', true], ['noRollbackFor', false]]) {
      for (const v of listed(tx.args[key])) {
        const name = v.t === 'classLiteral' ? v.name : null
        if (!name) throw new JavaError(`${key} wants a class`, line, `Write it as ${key} = Exception.class, or for several ${key} = {CardRefused.class, SoldOut.class}.`)
        const cls = rt.classes.get(name)
        if (!cls || !rt.isA(cls, 'Throwable')) throw new JavaError(`${name} isn’t an exception, so ${key} can’t use it`, line)
        rules.push([c => c.name === name, undoes])
      }
      for (const v of listed(tx.args[`${key}ClassName`])) rules.push([c => c.name.includes(v.value), undoes])
    }
    if (!rules.length) return byItself
    return e => {
      if (!e.obj) return true
      const chain = rt.chain(e.obj.cls)
      const best = rules.map(([fits, undoes]) => ({ at: chain.findIndex(fits), undoes })).filter(r => r.at >= 0).sort((a, b) => a.at - b.at)[0]
      return best ? best.undoes : byItself(e)
    }
  }

  const plans = new Map()
  /** Reads an annotation once, and complains about what it doesn't know. */
  function planOf(tx, line) {
    if (plans.has(tx)) return plans.get(tx)
    const odd = Object.keys(tx.args).find(k => !SETS.includes(k))
    if (odd) throw new JavaError(`@Transactional has no setting called ${odd}`, line, didYouMean(odd, SETS))
    const way = tx.args.propagation?.name ?? 'REQUIRED'
    if (!WAYS.includes(way)) throw new JavaError(`There is no Propagation.${way}`, line, didYouMean(way, WAYS))
    const plan = { readOnly: tx.args.readOnly?.value === true, way, undoes: rulesOf(tx, line) }
    plans.set(tx, plan)
    return plan
  }

  /** Whether this way goes together with how things are. */
  function look(way) {
    const inside = db.inside
    if (way === 'MANDATORY' && !inside) rt.raise('IllegalTransactionStateException', 'No existing transaction found for transaction marked with propagation \'mandatory\'', 'This method only works as a part of something bigger. Whoever calls it needs @Transactional.')
    if (way === 'NEVER' && inside) rt.raise('IllegalTransactionStateException', 'Existing transaction found for transaction marked with propagation \'never\'')
    if (way === 'NESTED' && inside) rt.raise('NestedTransactionNotSupportedException', 'Transaction manager does not allow nested transactions by default - specify \'nestedTransactionAllowed\' property with value \'true\'', 'With JPA, use Propagation.REQUIRES_NEW, in a class of its own.')
    return inside
  }
  /** Runs `work` the way the plan says. */
  function run(work, { way, ...plan }) {
    const inside = look(way)
    if (way === 'NOT_SUPPORTED' && inside) return db.aside(work)
    if (['NOT_SUPPORTED', 'NEVER', 'SUPPORTS'].includes(way) && !inside) return work()
    return db.transaction(work, { ...plan, fresh: way === 'REQUIRES_NEW' })
  }
  /** The same for work in steps, see java/steps.js. */
  function* inSteps(work, { way, ...plan }) {
    const inside = look(way)
    if (way === 'NOT_SUPPORTED' && inside) return db.aside(() => { const w = work(); let s = w.next(); while (!s.done) { rt.pass(s.value); s = w.next() } return s.value })
    if (['NOT_SUPPORTED', 'NEVER', 'SUPPORTS'].includes(way) && !inside) return yield* work()
    return yield* db.transactionInSteps(work, { ...plan, fresh: way === 'REQUIRES_NEW' })
  }

  // ---- The same without an annotation, for a few lines in the middle of a method ----
  const plain = { way: 'REQUIRED', undoes: () => true }
  function inTemplate(t, f) {
    const around = db.current
    return run(() => rt.fn(f)(new Native('TransactionStatus', { fresh: db.current !== around, open: db.current })), { ...plain, readOnly: t.readOnly })
  }
  rt.extraConstruct.TransactionTemplate = () => { throw new JavaError('A TransactionTemplate needs Spring’s transaction manager', rt.line, 'Ask for one in your constructor. Spring has it ready: MyService(TransactionTemplate transactions).') }
  rt.extraMethods.TransactionTemplate = {
    execute: (t, f) => inTemplate(t, f) ?? null, executeWithoutResult: (t, f) => { inTemplate(t, f) }, setReadOnly: (t, v) => { t.readOnly = v },
  }
  rt.extraMethods.TransactionStatus = {
    setRollbackOnly: s => { s.open[s.fresh ? 'given' : 'spoilt'] = true }, isRollbackOnly: s => Boolean(s.open.given || s.open.spoilt), isNewTransaction: s => s.fresh,
  }
  const template = new Native('TransactionTemplate', { readOnly: false })

  return { planOf, run, inSteps, template }
}
