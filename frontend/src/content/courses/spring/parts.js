// Files that several Spring lessons share.

/** A given controller around the learner's own code, so that a check can be a real request. */
export const desk = (...methods) => [{ name: 'Desk.java', code: `@RestController\nclass Desk {\n${methods.map(m => (m ? `  ${m}` : '')).join('\n')}\n}\n` }]
export const file = (name, code) => ({ name, code })
