// Keeps this browser's progress and the learner's account in step. The game
// always writes to the browser first, so it never waits for the network.
//
// We remember a small record of the account: the version we last agreed on with
// the server, and the progress at that point (`base`). If progress differs from
// `base`, there is something to save. If the server's version differs from
// ours, another device has saved, and the two copies are joined. We also keep
// saves that got no answer, so we recognise them if they did arrive.
import { merge, same } from './merge.js'

export class Trouble extends Error {}
const SIGNED_OUT = 401
const CONFLICT = 409

/** Runs jobs one after another. In a browser, a lock shared by all tabs is used instead. */
export function queue() {
  let last = Promise.resolve()
  return job => {
    const run = last.then(job)
    last = run.catch(() => {})
    return run
  }
}

/**
 * @param store   the game's progress: get, replace, complete, subscribe
 * @param record  where the account record is kept: get, set
 * @param call    (method, path, body, options) => Promise<{ status, data }>
 */
export function createSync({ store, record, call, lock = queue(), saveAfter = 5000, retryAfter = 30000 }) {
  const listeners = new Set()
  // status: guest, in or expired. save: saved, saving or stuck.
  let view = { status: 'guest', name: null, save: 'saved', checked: false }
  let timer = null

  function show(change = {}) {
    const account = record.get()
    view = { ...view, status: !account ? 'guest' : account.expired ? 'expired' : 'in', name: account?.name ?? null, ...change }
    listeners.forEach(fn => fn())
  }
  // Another tab may have signed out while we waited for an answer. Then there's nothing to update.
  const update = change => { if (record.get()) record.set({ ...record.get(), ...change }) }

  function later(ms) {
    timer ??= setTimeout(() => { timer = null; save() }, ms)
  }

  /** Asks the server, and turns every failure into something we can show. */
  async function ask(method, path, body, options) {
    const { status, data } = await call(method, path, body, options)
    // When signing in, this status means Google said no. Otherwise our session has ended.
    if (status === SIGNED_OUT && method !== 'POST' && record.get()) { update({ expired: true }); show() }
    if (status !== 200 && status !== CONFLICT) throw new Trouble(data?.error ?? 'CodeSage didn’t answer. Try again in a moment.')
    return { status, data }
  }

  /** Takes in the server's copy, joining it with ours if both have changed. */
  function receive({ progress, version, save_id }) {
    // If the server's copy is one of our own saves, only its answer got lost.
    const arrived = record.get().unanswered.find(u => u.save === save_id)
    if (arrived) update({ version, base: arrived.progress })
    const { base, version: ours } = record.get()
    if (version !== ours) {
      const theirs = store.complete(progress)
      const mine = store.get()
      store.replace(same(mine, base) ? theirs : merge(base, mine, theirs))
      update({ version, base: theirs })
    }
    // Saves based on an older version can't succeed any more.
    if (arrived || version !== ours) update({ unanswered: [] })
  }

  /** Saves our copy. If another device saved first, joins the two and tries again. */
  async function send(options) {
    for (let tries = 0; tries < 5; tries++) {
      const { base, version, unanswered } = record.get()
      const mine = store.get()
      if (same(mine, base)) return show({ save: 'saved' })
      let attempt = unanswered.find(u => same(u.progress, mine))
      if (!attempt) {
        attempt = { save: crypto.randomUUID(), progress: mine }
        update({ unanswered: [...unanswered.slice(-4), attempt] })
      }
      const { status, data } = await ask('PUT', 'progress', { ...attempt, version }, options)
      if (status === CONFLICT) { receive(data); continue }
      update({ version: data.version, base: mine, unanswered: [] })
      // Anything that changed while we waited has already set the timer again.
      if (same(store.get(), mine)) show({ save: 'saved' })
      return
    }
    throw new Trouble('Another device is saving at the same time. Try again in a moment.')
  }

  const active = () => record.get() && !record.get().expired

  /** Runs in the background, so problems are shown rather than thrown. */
  const quietly = job => lock(async () => {
    try { await job() } catch (error) {
      if (!(error instanceof Trouble)) throw error
      show({ save: 'stuck' })
      if (active()) later(retryAfter)
    }
  })

  const save = () => quietly(async () => { if (active()) await send() })

  function welcome(learner) {
    // Someone else's progress is still here, and it's safe in their account.
    if (record.get() && record.get().id !== learner.id) { record.set(null); store.replace({}) }
    // Other tabs see each change to the record, so it's never written half finished.
    const account = record.get() ?? { id: learner.id, version: null, base: store.complete({}), unanswered: [] }
    record.set({ ...account, name: learner.name, expired: false })
    receive(learner)
    show()
  }

  store.subscribe(() => {
    if (!active() || same(store.get(), record.get().base)) return
    if (view.save === 'saved') show({ save: 'saving' })
    later(saveAfter)
  })
  show()

  return {
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) },
    view: () => view,
    refresh: () => show(),
    save,

    /** The page may be closing, so this sends right now, without waiting for its turn. */
    leave() { if (active()) send({ leaving: true }).catch(() => {}) },

    /** Fetches what other devices saved. `mayBeSignedIn` says a session might exist without a record. */
    async check(mayBeSignedIn = false) {
      await quietly(async () => {
        if (!active() && !mayBeSignedIn) return
        const { data } = await ask('GET', 'session')
        welcome(data)
        await send()
      })
      show({ checked: true })
    },

    signIn: credential => lock(async () => {
      const { data } = await ask('POST', 'session', { credential })
      welcome(data)
      // Signed in either way. If this first save fails, it's tried again.
      await send().catch(() => { show({ save: 'stuck' }); later(retryAfter) })
    }),

    /** Saves, then leaves nothing behind for the next person at this computer. */
    signOut: () => lock(async () => {
      await send()
      await ask('DELETE', 'session')
      record.set(null)
      store.replace({})
      show()
    }),

    /** Progress stays in this browser. */
    deleteAccount: () => lock(async () => {
      await ask('DELETE', 'account')
      record.set(null)
      show()
    }),

    async erase() {
      // Signed out, so the account can't be reached. Forget it, and erase only this copy.
      if (record.get()?.expired) record.set(null)
      store.replace({})
      show()
      await save()
    },
  }
}
