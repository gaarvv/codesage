// Short ways to write the checks behind lessons, builds and tests.
import { createBrowser } from '../engine/browser.js'

const show = v => (typeof v === 'string' ? `“${v}”` : JSON.stringify(v))

/** Is everything in `part` also in `whole`? Lists must match item by item. */
export function contains(whole, part) {
  if (part === null || typeof part !== 'object') return Object.is(whole, part)
  if (whole === null || typeof whole !== 'object') return false
  if (Array.isArray(part)) return Array.isArray(whole) && whole.length === part.length && part.every((p, i) => contains(whole[i], p))
  return Object.entries(part).every(([k, v]) => contains(whole[k], v))
}

/**
 * A check made of requests, sent in order. Each is ['GET /trips', what we want],
 * where "what we want" can have:
 *   send     the JSON to send, or a function of what was kept
 *   as       [name, password] to log in with
 *   headers  extra headers
 *   bearer   a token to send along, or a function of what was kept
 *   form     the fields of a form, sent the way a web page does
 *   status   the status that must come back (200 if left out)
 *   goes     the address it must send the browser on to
 *   body     the exact answer
 *   has      something the answer must contain
 *   that     a function that looks at the reply (and at what was kept) and returns a complaint, or nothing
 *   keep     a function that remembers something from the reply for later requests
 * An address can be a function of what was kept. ['WAIT 2s'] lets time pass between two requests.
 */
export const asks = (name, ...calls) => sends(name, calls, http => http)
/** Adds a sentence that explains what a check does, for the list of test cases. */
export const telling = (given, check) => ({ ...check, given })
/** Like `asks`, but sent by a browser that keeps its cookies (see engine/browser.js). A call can also have `from` and `token`. */
export const browses = (name, ...calls) => sends(name, calls, http => createBrowser(http).send)
const sends = (name, calls, by) => ({
  name,
  run: async ({ http: request, assert, forward }) => {
    const kept = {}
    const http = by(request)
    for (const [line, want = {}] of calls) {
      const [method, url] = (typeof line === 'function' ? line(kept) : line).split(/ (.*)/)
      if (method === 'WAIT') { await forward(parseFloat(url) * 1000); continue }
      const { as, bearer, form, from, token, goes, status = 200, that, keep } = want
      const send = typeof want.send === 'function' ? want.send(kept) : want.send
      const headers = { ...(typeof want.headers === 'function' ? want.headers(kept) : want.headers), ...(as && { Authorization: `Basic ${btoa(as.join(':'))}` }), ...(bearer && { Authorization: `Bearer ${typeof bearer === 'function' ? bearer(kept) : bearer}` }) }
      const reply = await http(method, url, { ...(send !== undefined && (typeof send === 'string' ? { rawBody: send } : { body: send })), ...(form && { form }), ...(from && { from }), ...(token && { token }), headers })
      const fine = [status].flat()
      assert.compared(fine.includes(reply.status), `the status of ${method} ${url}`, reply.status, fine.length > 1 && fine.includes(reply.status) ? reply.status : fine[0], `${method} ${url} should answer ${fine.join(' or ')}, but answered ${reply.status}`)
      if (goes) assert.compared(reply.headers.location === goes, `where ${method} ${url} sends the browser`, reply.headers.location, goes, `${method} ${url} should send the browser on to ${goes}, but ${reply.headers.location ? `it sent it to ${reply.headers.location}` : 'it didn’t send it anywhere'}`)
      if ('body' in want) assert.equal(reply.body, want.body, `the answer to ${method} ${url}`)
      if ('has' in want) assert.compared(contains(reply.body, want.has), `the answer to ${method} ${url}`, reply.body, want.has, `The answer to ${method} ${url} should contain ${show(want.has)}, but it was ${reply.body === undefined ? 'empty' : show(reply.body)}`, true)
      const complaint = that?.(reply, kept)
      if (complaint) throw new Error(complaint)
      keep?.(kept, reply)
    }
  },
})

/** One request, one answer. The most common check of all. */
export const gives = (name, line, body, more) => asks(name, [line, { body, ...more }])
/** One request that must be answered with this status. */
export const status = (name, line, code, more) => asks(name, [line, { status: code, ...more }])

// The groups a build is judged on.
const group = id => (...checks) => checks.map(c => ({ ...c, group: id }))
export const works = group('works')
export const careful = group('careful')
/** These bring a class that the learner has never seen, and only run once the rest works. */
export const survives = group('rule')
/** For a build whose steps are ticked off one by one: these checks belong to step `n`. */
export const step = (n, ...checks) => checks.map(c => ({ ...c, step: n }))
/** [name, what to look for in the code, what to do about it]. The test gets all code without comments, and each file. */
export const tidy = (...rules) => rules.map(([name, look, tip]) => ({ name, look, tip, group: 'tidy' }))

/** One question of a module test. The right answer is written first, and shuffled later. */
export const ask = (question, options, why, code) => ({ question, options, why, code })
