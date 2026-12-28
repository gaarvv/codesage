// The real API on a real Postgres, used by simulated browsers.
import { generateKeyPair, SignJWT } from 'jose'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi } from '../server/api.js'
import { cleanProgress } from '../server/progress.js'
import { SCHEMA } from '../server/schema.js'
import { ENGINES, LIVERIES, SPARE } from '../src/content/depot.js'
import { ALL_LEVELS } from '../src/content/lines.js'
import { merge, same } from '../src/game/merge.js'
import { createSync, Trouble } from '../src/game/sync.js'

const CLIENT = 'codesage.apps.googleusercontent.com'
const SITE = 'https://codesage.test'
let db, keys, otherKeys, api

beforeAll(async () => {
  db = new PGlite()
  for (const statement of [...SCHEMA, ...SCHEMA]) await db.query(statement) // Twice: it must be safe to repeat.
  keys = await generateKeyPair('RS256')
  otherKeys = await generateKeyPair('RS256')
  api = createApi({ query: async (text, params) => (await db.query(text, params)).rows, keys: keys.publicKey, clientId: CLIENT })
})
afterAll(() => db.close())
beforeEach(() => db.query('TRUNCATE learners CASCADE'))

const google = ({ sub = 'ada', name = 'Ada', aud = CLIENT, iss = 'https://accounts.google.com', exp = '1h', key = keys.privateKey, ...claims } = {}) =>
  new SignJWT({ given_name: name, email: 'ada@example.com', ...claims }).setProtectedHeader({ alg: 'RS256' }).setSubject(sub).setAudience(aud).setIssuer(iss).setIssuedAt().setExpirationTime(exp).sign(key)

/** Sends a request and keeps cookies, as a browser does. */
function visitor() {
  const jar = {}
  const send = async (method, path, body, headers = {}) => {
    const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
    const res = await api[path][method](new Request(`${SITE}/api/${path}`, { method, body: body && JSON.stringify(body), headers: { ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }), ...headers } }))
    const set = res.headers.getSetCookie()
    for (const c of set) { const [, k, v] = c.match(/^(\w+)=([^;]*)/); if (v) jar[k] = v; else delete jar[k] }
    return { status: res.status, data: await res.json(), set, headers: res.headers }
  }
  return { jar, send }
}
const rows = async (sql, params) => (await db.query(sql, params)).rows

/** A browser with the real game store in it. */
async function browser() {
  const box = new Map()
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) })
  const game = await import('../src/game/store.js')
  vi.unstubAllGlobals()
  const { jar, send } = visitor()
  const net = { up: true, loseAnswer: false, calls: 0 }
  let account = null
  const writes = [] // Other tabs see every one of these.
  const sync = createSync({
    store: { get: () => game.portable(), replace: game.replaceProgress, complete: game.completed, subscribe: game.subscribe },
    record: { get: () => account, set: v => { account = v && structuredClone(v); writes.push(account) } },
    call: async (...args) => {
      net.calls++
      if (!net.up) throw new Trouble('offline')
      const answer = await send(...args)
      if (net.loseAnswer) { net.loseAnswer = false; throw new Trouble('lost') }
      return answer
    },
    saveAfter: 1e6, retryAfter: 1e6,
  })
  const me = () => game.getProgress()
  return { game, sync, net, jar, me, finish: (id, result = {}) => game.finishLevel(id, { hints: 0, revealed: false, isDaily: false, ...result }), signIn: async who => sync.signIn(await google(who)), account: () => account, writes }
}

describe('the sign-in API', () => {
  it('signs someone in, remembers them, and stores no email or readable token', async () => {
    const v = visitor()
    const { status, data, set, headers } = await v.send('POST', 'session', { credential: await google() })
    expect(status).toBe(200)
    expect(data).toMatchObject({ name: 'Ada', version: 0, progress: {} })
    expect(headers.get('cache-control')).toBe('no-store')
    expect(set.find(c => c.startsWith('codesage_session='))).toMatch(/HttpOnly; Path=\/; SameSite=Strict; Max-Age=\d+; Secure$/)
    expect((await v.send('GET', 'session')).data.name).toBe('Ada')

    const stored = JSON.stringify([await rows('SELECT * FROM learners'), await rows('SELECT * FROM sessions')])
    expect(stored).not.toContain('example.com')
    expect(stored).not.toContain(v.jar.codesage_session)

    const again = visitor()
    const second = await again.send('POST', 'session', { credential: await google({ name: 'Ada L' }) })
    expect(second.data).toMatchObject({ id: data.id, name: 'Ada L' })
    expect(await rows('SELECT count(*)::int AS n FROM learners')).toEqual([{ n: 1 }])
  })

  it('refuses tokens that Google didn’t make for this app', async () => {
    const forged = [
      google({ key: otherKeys.privateKey }), google({ aud: 'another-app' }), google({ iss: 'https://evil.example' }), google({ exp: '-1h' }),
      new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('ada').setAudience(CLIENT).setIssuer('https://accounts.google.com').setExpirationTime('1h').sign(new TextEncoder().encode('a guessable secret of 32 letters')),
      'eyJhbGciOiJub25lIn0.eyJzdWIiOiJhZGEifQ.', 'nonsense',
    ]
    for (const credential of await Promise.all(forged)) {
      const { status, set } = await visitor().send('POST', 'session', { credential })
      expect(status).toBe(401)
      expect(set).toEqual([])
    }
    expect((await visitor().send('POST', 'session', {})).status).toBe(400)
    expect(await rows('SELECT * FROM learners')).toEqual([])
  })

  it('tells a broken connection to Google from a bad token', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const cut = createApi({ query: null, keys: () => { throw new TypeError('fetch failed') }, clientId: CLIENT })
    const res = await cut.session.POST(new Request(`${SITE}/api/session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: await google() }) }))
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('fetch failed')
    quiet.mockRestore()
  })

  it('refuses other sites, odd bodies and people who aren’t signed in', async () => {
    const v = visitor()
    await v.send('POST', 'session', { credential: await google() })
    const progress = cleanProgress({})
    expect((await v.send('PUT', 'progress', { progress, version: 0, save: 'a' }, { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await v.send('PUT', 'progress', { progress, version: 0, save: 'a' }, { 'content-type': 'text/plain' })).status).toBe(415)
    for (const body of [{}, { progress: [], version: 0, save: 'a' }, { progress, version: '0; DROP TABLE learners', save: 'a' }, { progress, version: 0 }]) expect((await v.send('PUT', 'progress', body)).status).toBe(400)
    expect((await v.send('PUT', 'progress', { progress: { drafts: { a: 'x'.repeat(1_600_000) } }, version: 0, save: 'a' })).status).toBe(413)

    const stranger = visitor()
    stranger.jar.codesage_session = 'made-up'
    for (const [method, path, body] of [['GET', 'session'], ['PUT', 'progress', { progress, version: 0, save: 'a' }], ['DELETE', 'account']]) expect((await stranger.send(method, path, body)).status).toBe(401)
    expect(await rows('SELECT version FROM learners')).toEqual([{ version: 0 }])
  })

  it('ends sessions on sign-out, on expiry, and when the account is deleted', async () => {
    const [a, b, c] = [visitor(), visitor(), visitor()]
    for (const v of [a, b]) await v.send('POST', 'session', { credential: await google() })
    await c.send('POST', 'session', { credential: await google({ sub: 'grace' }) })
    const stolen = a.jar.codesage_session
    await a.send('DELETE', 'session')
    expect(a.jar).toEqual({})
    a.jar.codesage_session = stolen
    expect((await a.send('GET', 'session')).status).toBe(401)
    expect((await b.send('GET', 'session')).status).toBe(200)

    await db.query(`UPDATE sessions SET expires_at = now() + interval '10 days'`)
    expect((await b.send('GET', 'session')).set).toHaveLength(2) // Half used up, so it's renewed.
    expect((await b.send('GET', 'session')).set).toHaveLength(0)
    expect((await b.send('DELETE', 'account')).status).toBe(200)
    expect(await rows('SELECT google_id FROM learners')).toEqual([{ google_id: 'grace' }])
    expect(await rows('SELECT count(*)::int AS n FROM sessions')).toEqual([{ n: 1 }])
    await db.query(`UPDATE sessions SET expires_at = now() - interval '1 second'`)
    expect((await c.send('GET', 'session')).status).toBe(401)
  })

  it('keeps everything the game saves, and nothing else', async () => {
    const b = await browser()
    ALL_LEVELS.forEach((l, i) => { b.finish(l.id, { hints: i % 3 }); b.game.saveDraft(l.id, `-- ${l.name}\nSELECT 'é 🚂';`) })
    for (const game of ['rush', 'loop', 'yard', 'switch']) b.game.finishGame(game, 30)
    for (const item of [...ENGINES, ...LIVERIES, SPARE]) b.game.buy(item)
    b.game.countSandbox()
    b.game.todaysJobs().forEach(j => b.game.claimJob(j.id))
    b.game.setLanguage('js')
    for (const key of ['node', 'design-m1-java', 'design-m12-js']) b.game.saveFiles(key, { 'app.js': 'x' }, 1)
    b.game.saveDraft('design-words-js', 'class Luggage {}')
    const full = b.game.portable()
    expect(cleanProgress(full)).toEqual(full)
    expect(Object.keys(cleanProgress({ projects: Object.fromEntries(['design', 'design-m1', 'design-m0-js', 'design-m13-js', 'design-m1-python', 'design-m1-js'].map(k => [k, {}])) }).projects)).toEqual(['design-m1-js'])
    expect(cleanProgress({ language: 'python' }).language).toBe(null)
    expect(cleanProgress(b.game.completed({}))).toEqual(b.game.completed({}))
    expect(cleanProgress({ xp: 1e99, coins: -4, done: { 'sql-1': { stars: 9 }, '<b>': { stars: 1 } }, days: ['today', '2026-01-02'], drafts: { a: 4, b: 'x\u0000y' }, admin: true, today: 'no', best: null }))
      .toMatchObject({ xp: 10_000_000, coins: 0, done: {}, days: ['2026-01-02'], drafts: { b: 'xy' }, best: { rush: 0 } })
    expect(cleanProgress({ admin: true })).not.toHaveProperty('admin')
  })
})

describe('a page that was opened before there were two languages', () => {
  it('can’t erase what it doesn’t know', async () => {
    const v = visitor()
    await v.send('POST', 'session', { credential: await google() })
    const progress = { ...cleanProgress({}), language: 'js' }
    expect((await v.send('PUT', 'progress', { progress, version: 0, save: 'new-page' })).status).toBe(200)
    const { language, ...older } = progress
    expect((await v.send('PUT', 'progress', { progress: { ...older, xp: 5 }, version: 1, save: 'older-page' })).status).toBe(200)
    expect((await v.send('GET', 'session')).data).toMatchObject({ version: 2, progress: { xp: 5, language: 'js' } })
  })
})

describe('joining two copies', () => {
  const level = i => ALL_LEVELS[i].id
  const empty = async () => (await browser()).game.completed({})

  it('changes nothing when only one side has played', async () => {
    const base = await empty()
    const b = await browser()
    b.finish(level(0)); b.finish(level(1), { hints: 1 }); b.game.finishGame('rush', 900); b.game.buy(LIVERIES[1])
    const mine = b.game.portable()
    expect(merge(base, mine, base)).toEqual(mine)
    expect(merge(base, base, mine)).toEqual(mine)
    expect(merge(mine, mine, mine)).toEqual(mine)
  })

  it('pays once for a stop finished on both, and keeps the better stars', async () => {
    const [a, b, both] = [await browser(), await browser(), await browser()]
    a.finish(level(0), { revealed: true }); a.finish(level(1))
    b.finish(level(0)); b.finish(level(2))
    ;[0, 1, 2].forEach(i => both.finish(level(i)))
    const joined = merge(await empty(), a.game.portable(), b.game.portable())
    expect(joined).toMatchObject({ xp: both.me().xp, coins: both.me().coins, done: both.me().done, days: both.me().days })
    expect(merge(await empty(), b.game.portable(), a.game.portable())).toMatchObject({ xp: joined.xp, coins: joined.coins, done: joined.done })
  })

  it('charges once for the same livery, and keeps coins that were spent spent', async () => {
    const [a, b] = [await browser(), await browser()]
    for (const x of [a, b]) { ALL_LEVELS.slice(0, 9).forEach(l => x.finish(l.id)); x.game.buy(LIVERIES[1]) }
    b.game.buy(LIVERIES[2])
    const joined = merge(await empty(), a.game.portable(), b.game.portable())
    expect(joined.coins).toBe(b.me().coins)
    expect(joined.owned.sort()).toEqual([LIVERIES[1].id, LIVERIES[2].id].sort())
  })

  it('compares by content, whatever the order of the keys', () => {
    expect(same({ a: 1, b: [1, { c: 2, d: 3 }] }, { b: [1, { d: 3, c: 2 }], a: 1 })).toBe(true)
    expect(same({ a: undefined }, { b: undefined })).toBe(false)
    expect(same([1, 2], [2, 1])).toBe(false)
    expect(same({}, [])).toBe(false)
  })
})

describe('keeping devices in step', () => {
  it('carries progress to a second device, and keeps what each did as a guest', async () => {
    const [laptop, phone] = [await browser(), await browser()]
    laptop.finish('sql-1'); laptop.game.saveDraft('sql-1', 'SELECT 1')
    phone.finish('sql-1', { hints: 2 }); phone.finish('sql-2'); phone.game.setTheme('dark')
    await laptop.signIn()
    expect(laptop.sync.view()).toMatchObject({ status: 'in', name: 'Ada', save: 'saved' })
    await phone.signIn()
    expect(phone.me()).toMatchObject({ theme: 'dark', drafts: { 'sql-1': 'SELECT 1' } })
    expect(phone.me().done['sql-1'].stars).toBe(3)
    await laptop.sync.check()
    expect(laptop.me().theme).toBeNull()
    expect(laptop.game.portable()).toEqual(phone.game.portable())
    expect(Object.keys(laptop.me().done).sort()).toEqual(['sql-1', 'sql-2'])
  })

  it('joins changes made on two devices at the same time', async () => {
    const [a, b] = [await browser(), await browser()]
    await a.signIn(); await b.signIn()
    a.finish('sql-1'); a.game.finishGame('rush', 500)
    b.finish('sql-2'); b.game.finishGame('rush', 1000)
    expect(a.sync.view().save).toBe('saving')
    await Promise.all([a.sync.save(), b.sync.save()])
    await a.sync.check(); await b.sync.check()
    expect(a.game.portable()).toEqual(b.game.portable())
    // The same play on one device. Together it reaches the next rank, which pays coins.
    const alone = await browser()
    alone.game.finishGame('rush', 500); alone.game.finishGame('rush', 1000); alone.finish('sql-1'); alone.finish('sql-2')
    expect(a.me()).toMatchObject({ xp: alone.me().xp, coins: alone.me().coins, best: { rush: 1000 } })
  })

  it('doesn’t count a save twice when its answer is lost', async () => {
    const a = await browser()
    await a.signIn()
    a.game.finishGame('rush', 1000)
    a.net.loseAnswer = true
    await a.sync.save()
    expect(a.sync.view().save).toBe('stuck')
    // The same save again, then more play while the network is down.
    a.net.loseAnswer = true
    await a.sync.save()
    a.net.up = false
    a.game.finishGame('rush', 1000)
    await a.sync.save()
    a.net.up = true
    a.game.finishGame('rush', 1000)
    const { xp } = a.me()
    await a.sync.save()
    expect(a.me().xp).toBe(xp)
    expect((await rows('SELECT progress FROM learners'))[0].progress.xp).toBe(xp)
  })

  it('never shows other tabs half an account', async () => {
    const a = await browser()
    await a.signIn()
    expect(a.writes.length).toBeGreaterThan(0)
    for (const w of a.writes) expect(w).toMatchObject({ name: 'Ada', expired: false })
  })

  it('sends at once when the page closes, even while another save is waiting', async () => {
    const a = await browser()
    await a.signIn()
    a.finish('sql-1')
    const waiting = a.sync.save()
    const before = a.net.calls
    a.sync.leave()
    expect(a.net.calls).toBe(before + 1)
    await waiting
    await a.sync.check()
    expect(a.sync.view().save).toBe('saved')
    const { xp } = a.me()
    expect((await rows('SELECT progress FROM learners'))[0].progress.xp).toBe(xp)
    a.sync.leave()
    expect(a.net.calls).toBe(before + 3) // The waiting save, the check, and nothing when all is saved.
  })

  it('leaves no trace of an account if an answer arrives after signing out', async () => {
    const a = await browser()
    await a.signIn()
    a.finish('sql-1')
    a.sync.leave()
    await a.sync.signOut()
    await new Promise(done => setTimeout(done, 50))
    expect(a.account()).toBeNull()
    expect(a.sync.view().status).toBe('guest')
  })

  it('plays on offline and saves later', async () => {
    const a = await browser()
    await a.signIn()
    a.net.up = false
    a.finish('sql-1')
    await a.sync.save()
    expect(a.sync.view()).toMatchObject({ status: 'in', save: 'stuck' })
    a.net.up = true
    await a.sync.check()
    expect(a.sync.view().save).toBe('saved')
    expect((await rows('SELECT progress FROM learners'))[0].progress.done).toHaveProperty('sql-1')
  })

  it('erases on every device', async () => {
    const [a, b] = [await browser(), await browser()]
    await a.signIn(); a.finish('sql-1'); a.game.finishGame('rush', 1000); await a.sync.save(); await b.signIn()
    b.game.toggleSound(); b.game.setSplit('result', 0.5) // Only device settings, so nothing to save.
    await a.sync.erase()
    await b.sync.check()
    for (const x of [a, b]) expect(x.game.portable()).toEqual(x.game.completed({}))
    expect(b.me()).toMatchObject({ sound: false, split: { result: 0.5 } })
  })

  it('leaves nothing behind after signing out, but never signs out with unsaved progress', async () => {
    const a = await browser()
    await a.signIn()
    a.finish('sql-1')
    a.net.up = false
    await expect(a.sync.signOut()).rejects.toThrow()
    expect(a.sync.view().status).toBe('in')
    expect(a.me().done).toHaveProperty('sql-1')
    a.net.up = true
    await a.sync.signOut()
    expect(a.sync.view().status).toBe('guest')
    expect(a.game.portable()).toEqual(a.game.completed({}))
    expect([a.account(), a.jar]).toEqual([null, {}])
    a.finish('sql-2')
    await a.signIn({ sub: 'grace', name: 'Grace' })
    expect(Object.keys(a.me().done)).toEqual(['sql-2'])
    await (await browser()).signIn()
    expect((await rows(`SELECT progress FROM learners WHERE google_id = 'ada'`))[0].progress.done).toHaveProperty('sql-1')
  })

  it('keeps unsaved progress when a session ends, and never gives it to someone else', async () => {
    const a = await browser()
    await a.signIn()
    a.finish('sql-1'); await a.sync.save()
    await db.query('DELETE FROM sessions')
    a.finish('sql-2'); await a.sync.save()
    expect(a.sync.view()).toMatchObject({ status: 'expired', name: 'Ada' })
    const calls = a.net.calls
    a.finish('sql-3'); await a.sync.save()
    expect(a.net.calls).toBe(calls)
    await a.signIn()
    expect(Object.keys(a.me().done)).toHaveLength(3)

    await db.query('DELETE FROM sessions')
    await a.sync.check()
    await a.signIn({ sub: 'grace', name: 'Grace' })
    expect(a.me().done).toEqual({})
    expect((await rows(`SELECT progress FROM learners WHERE google_id = 'ada'`))[0].progress.xp).toBeGreaterThan(0)
  })

  it('erasing while signed out leaves the account alone', async () => {
    const a = await browser()
    await a.signIn(); a.finish('sql-1'); await a.sync.save()
    await db.query('DELETE FROM sessions')
    await a.sync.check()
    await a.sync.erase()
    expect(a.sync.view().status).toBe('guest')
    await a.signIn()
    expect(a.me().done).toHaveProperty('sql-1')
  })

  it('deletes the account but keeps progress in the browser', async () => {
    const a = await browser()
    await a.signIn(); a.finish('sql-1'); await a.sync.save()
    await a.sync.deleteAccount()
    expect(await rows('SELECT * FROM learners')).toEqual([])
    expect(a.sync.view().status).toBe('guest')
    expect(a.me().done).toHaveProperty('sql-1')
  })

  it('picks up a session that this browser has no record of, and asks nothing for guests', async () => {
    const a = await browser()
    await a.sync.check(false)
    expect(a.net.calls).toBe(0)
    expect(a.sync.view().checked).toBe(true)
    await a.signIn(); a.finish('sql-1'); await a.sync.save()
    const b = await browser()
    Object.assign(b.jar, a.jar)
    await b.sync.check(true)
    expect(b.sync.view().status).toBe('in')
    expect(b.me().done).toHaveProperty('sql-1')
    const c = await browser()
    await c.sync.check(true)
    expect(c.sync.view()).toMatchObject({ status: 'guest', checked: true })
  })
})
