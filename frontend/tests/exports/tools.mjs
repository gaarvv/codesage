// How to test the projects of each course, and how to read what the tool says.
export const TOOLS = {
  spring: { test: 'mvn -B -ntp test', count: said => /Tests run: (\d+), Failures: 0, Errors: 0, Skipped: 0\s*$/m.exec(said.split('Results:')[1] ?? '')?.[0].trim() },
}
