// Files and checks that several Spring lessons share.
import { asks } from '../../checks.js'

/** A given controller around the learner's own code, so that a check can be a real request. */
export const desk = (...methods) => [{ name: 'Desk.java', code: `@RestController\nclass Desk {\n${methods.map(m => (m ? `  ${m}` : '')).join('\n')}\n}\n` }]
export const file = (name, code) => ({ name, code })
/** Fills a table when the app starts: seed('Station', 'StationRepository', 'stations', ['"Calder", 3', …]). */
export const seed = (name, repo, field, lines) => file('Seed.java', `@Component
class Seed implements CommandLineRunner {
  private final ${repo} ${field};

  Seed(${repo} ${field}) {
    this.${field} = ${field};
  }

  public void run(String... args) {
${lines.map(l => `    ${field}.save(new ${name}(${l}));`).join('\n')}
  }
}
`)
/** What’s written in the middle part of a token. */
export const inside = token => { try { return JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) } catch { return null } }
/** The same token with other claims in it, and the old signature. */
export const forged = (token, change) => { const [head, , sign] = token.split('.'); return [head, btoa(JSON.stringify({ ...inside(token), ...change })).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''), sign].join('.') }
/** Checks that look at the log. Only the browser version hands it over. */
export const logged = (name, calls, look, more) => ({ name, hereOnly: true, ...more, run: async t => { await asks(name, ...calls).run(t); const complaint = look(t.logs.filter(l => l.level !== 'hint')); if (complaint) throw new Error(complaint) } })
/**
 * A check with neighbours: `neighbours` says what each of them answers. If they count something, it’s a function, so that
 * they begin anew each time somebody runs the check. Then come the requests to the first service.
 * A step that is a function gets the tools for services (slow, stop, calls, …), and says what's wrong, if anything is.
 */
export const among = (name, neighbours, steps, more) => ({
  name, ...more,
  run: async t => {
    for (const [who, routes] of Object.entries(typeof neighbours === 'function' ? neighbours() : neighbours)) await t.service(who, routes)
    for (const s of steps) {
      if (typeof s !== 'function') { await asks(name, s).run(t); continue }
      const complaint = await s(t)
      if (typeof complaint === 'string') throw new Error(complaint)
    }
  },
})
/** How often somebody was asked so far, for a step of `among`. */
export const askedOnly = (who, count, wanted = '') => t => t.assert.equal(t.calls(who, wanted).length, count, `how often ${who} was asked`)
/** The app must refuse to start with these settings. */
export const refuses = (name, settings, why, more) => ({ name, settings, refuses: why, ...more })
