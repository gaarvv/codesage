// Files that several Spring lessons share.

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
