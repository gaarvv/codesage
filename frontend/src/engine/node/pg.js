// The `pg` package, on top of a Postgres that runs in the browser. There is only
// one real connection, so whoever is in a transaction has it to themselves.
import { EventEmitter } from './events.js'

let ready
// pg sends every value as text, and lets Postgres work out what it is.
const asText = new Proxy({}, { get: () => v => v, has: () => true })
/** pg reads big and exact numbers as texts, so that no digit is lost. */
const PARSERS = {
  20: v => v, 1700: v => v,
  1082: v => new Date(`${v}T00:00:00`), 1114: v => new Date(v.replace(' ', 'T')),
}
export const openDatabase = () => (ready ??= import('@electric-sql/pglite').then(({ PGlite }) => PGlite.create({ parsers: PARSERS, serializers: asText })))

const listText = list => `{${list.map(v => (v === null || v === undefined ? 'NULL' : Array.isArray(v) ? listText(v) : `"${String(toText(v)).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)).join(',')}}`
function toText(v) {
  if (v === undefined || v === null) return null
  if (Array.isArray(v)) return listText(v)
  if (v instanceof Date) return v.toISOString()
  if (v instanceof Uint8Array) return v
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

const shape = r => ({ command: r.command ?? null, rows: r.rows, rowCount: r.rowCount ?? null, fields: r.fields })

export async function resetDatabase(db, setup = '') {
  await db.exec('rollback').catch(() => {})
  await db.exec('reset all; drop schema if exists public cascade; create schema public')
  await db.exec(setup) // on its own, so that an error's position fits the file
}

async function ask(db, query, values) {
  const { text, values: own } = typeof query === 'string' ? { text: query } : query ?? {}
  if (typeof text !== 'string') throw new TypeError('Client was passed a null or undefined query')
  const params = values ?? own
  try {
    if (params?.length) return shape(await db.query(text, params.map(toText)))
    const all = (await db.exec(text)).map(shape)
    return all.length === 1 ? all[0] : all.length ? all : shape({ rows: [], fields: [] })
  } catch (e) {
    // pg doesn't complain when COMMIT turns out to be a ROLLBACK. The answer only says so.
    if (e.name === 'TransactionAbortedError' || e.constructor?.name === 'TransactionAbortedError') return shape({ command: 'ROLLBACK', rows: [], fields: [] })
    // The same error as from pg, with the line of the learner's own code in its stack.
    throw Object.assign(new Error(e.message), { name: 'error', severity: e.severity, code: e.code, detail: e.detail, hint: e.hint, position: e.position, schema: e.schema, table: e.table, column: e.column, constraint: e.constraint, dataType: e.dataType, where: e.where })
  }
}

const PATIENCE = 1200
const OPEN = 'A query waited in vain, because a transaction is still open. End every transaction with COMMIT or ROLLBACK, and use the client for everything inside it, not the pool.'

/**
 * @param pause  the way to the database. While two callers are played, others can come in here.
 * @param busy   gets each query as long as it runs, so that nobody takes it for somebody who waits
 * @param timer  whose clock says when somebody has waited too long
 * @param shared what several programs with the same connection have to know of each other
 * @param schema where the tables of this program are. It thinks it has a database of its own.
 */
export function createPg(db, { pause = null, busy = work => work, timer: clock = globalThis, shared = {}, schema = null } = {}) {
  shared.waiting ??= []
  shared.holder ??= null // The client that is in a transaction.
  let stopped = false
  const mine = new Set()
  const free = client => { if (shared.holder !== client) return; shared.holder = null; const all = shared.waiting; shared.waiting = []; all.forEach(go => go()) }
  const patience = (message, sign) => new Promise((resolve, reject) => { const timer = clock.setTimeout(() => reject(new Error(message)), PATIENCE); sign(() => { clock.clearTimeout(timer); resolve() }) })
  const turn = async client => { while (shared.holder && shared.holder !== client) await patience(OPEN, go => shared.waiting.push(go)) }
  /** With several programs, one query after the other, each in its own tables. */
  async function inPlace(work) {
    if (!schema) return work()
    const before = shared.last
    let done
    shared.last = new Promise(r => { done = r })
    try {
      await before
      if (shared.path !== schema) { await db.exec(`set search_path to "${schema}"`); shared.path = schema }
      return await work()
    } finally { done() }
  }

  async function send(client, query, values) {
    if (pause) await pause()
    await turn(client)
    if (stopped) return new Promise(() => {}) // A program that has ended doesn't touch the database again.
    const text = typeof query === 'string' ? query : query?.text ?? ''
    if (/^\s*(begin|start\s+transaction)\b/i.test(text)) { shared.holder = client; mine.add(client) }
    try { return await busy(inPlace(() => ask(db, query, values))) } finally { if (/^\s*(commit|rollback(?!\s+to)|end)\b/i.test(text)) free(client) }
  }

  class Pool extends EventEmitter {
    #max; #out = 0; #queue = []; #ended = false
    constructor(options = {}) { super(); this.options = options; this.#max = options.max ?? 10 }
    get totalCount() { return this.#out }
    get waitingCount() { return this.#queue.length }
    async query(text, values) {
      if (this.#ended) throw new Error('Cannot use a pool after calling end on the pool')
      return send({}, text, values)
    }
    async connect() {
      if (this.#ended) throw new Error('Cannot use a pool after calling end on the pool')
      while (this.#out >= this.#max) await patience(`All ${this.#max} connections are taken. Does every client get released, also after an error?`, go => this.#queue.push(go))
      this.#out++
      let gone = false
      const client = {
        query: (text, values) => send(client, text, values),
        release: () => {
          if (gone) throw new Error('Release called on client which has already been released to the pool.')
          gone = true
          this.#out--
          this.#queue.shift()?.()
        },
        on() { return client },
      }
      return client
    }
    async end() { this.#ended = true }
  }
  return { module: { Pool, Client: Pool, types: { setTypeParser() {} } },
    /** Whoever stops in the middle of a transaction has never done any of it. */
    async stop() { stopped = true; if (mine.has(shared.holder)) { await inPlace(() => db.exec('rollback')); free(shared.holder) } },
  }
}

/** `@electric-sql/pglite` itself, which the project's own tests use as a fresh database. */
export const createPglite = db => ({
  PGlite: class {
    static async create() { await resetDatabase(db); return new this() }
    query(text, params) { return db.query(text, params?.map(toText)) }
    exec(text) { return db.exec(text) }
    async close() {}
  },
})
