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
/** The app must refuse to start with these settings. */
export const refuses = (name, settings, why, more) => ({ name, settings, refuses: why, ...more })
