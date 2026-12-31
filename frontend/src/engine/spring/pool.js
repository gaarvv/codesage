// The connections to the database. There are only a few, ten if nobody says otherwise, and whoever
// needs one while all are taken has to wait. HikariCP does it in a real app, and says so in the same words.
import { JavaError } from '../java/parser.js'

/** Somebody waits for a connection, and will get one in time. See meanwhile() in crowd.js. */
export class Later extends Error {}

export function createPool(rt, settings) {
  const setting = (name, start) => {
    const said = settings[`spring.datasource.hikari.${name}`]
    if (said === undefined) return start
    if (!/^\d+$/.test(said) || Number(said) < 1) throw new JavaError(`Failed to bind 'spring.datasource.hikari.${name}': ${said} isn’t a number above 0`, null)
    return Number(said)
  }
  const most = setting('maximum-pool-size', 10)
  const patience = setting('connection-timeout', 30_000)
  let used = 0
  const lock = { type: 'Semaphore', ofPool: true, most, get permits() { return most - used } } // as java/turns.js sees it

  /** @param begins whether a transaction wants it, or a single question */
  function take(begins) {
    if (used < most) { used++; rt.turns?.holds(lock); return }
    rt.turns?.without(lock)
    if (rt.wakes !== undefined && rt.wakes < rt.now() + patience) throw new Later()
    rt.pass(patience)
    const said = `HikariPool-1 - Connection is not available, request timed out after ${patience}ms (total=${most}, active=${most}, idle=0, waiting=0)`
    const full = `Unable to acquire JDBC Connection [${said}] [n/a]`
    const cause = rt.makeException('JDBCConnectionException', full, { cause: rt.makeException('SQLTransientConnectionException', said) })
    const hint = `All ${most} connections to the database are taken. Look for whoever keeps one while waiting for something else.`
    rt.throwObject(begins ? rt.makeException('CannotCreateTransactionException', 'Could not open JPA EntityManager for transaction', { cause, hint }) : rt.makeException('DataAccessResourceFailureException', full, { cause, hint }))
  }
  return { take, give: () => { used--; rt.turns?.gives(lock) }, get used() { return used } }
}
