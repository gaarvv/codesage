// Short ways to write the checks that several Node.js modules share.
export const file = (name, code) => ({ name, code })

const show = v => (v instanceof Error ? String(v) : typeof v === 'function' ? 'a function' : JSON.stringify(v))
const written = args => args.map(show).join(', ')

/** Finds a function by name: in the learner's file, or as 'fares.js price' in a file of a project. */
export function find(t, name) {
  const [first, second] = name.split(' ')
  if (!second) { t.assert.isFunction(t.exports?.[first], first); return [t.exports[first], first] }
  const found = t.load(first)?.[second]
  if (typeof found !== 'function') throw new Error(`${first} should export a function called ${second}: module.exports = { ${second} }`)
  return [found, second]
}

/** Calls a function, once for each [arguments, what must come back]. */
export const calls = (name, fn, ...cases) => ({
  name,
  run: async t => {
    const [work, called] = find(t, fn)
    for (const [args, want] of cases) t.assert.equal(await work(...args), want, `${called}(${written(args)})`)
  },
})

/** Calls that must throw an Error, or reject with one. `like` is what its message must match. */
export const refuses = (name, fn, cases, like) => ({
  name,
  run: async t => {
    const [work, called] = find(t, fn)
    for (const args of cases) {
      let error
      try { await work(...args) } catch (e) { error = e }
      if (!error) throw new Error(`${called}(${written(args)}) should throw an error, but it went through`)
      if (typeof error.message !== 'string') throw new Error(`Throw a real error: throw new Error('…'). You threw ${show(error)}`)
      if (/^(Reference|Type|Syntax)Error$/.test(error.name)) throw error
      if (like && !like.test(error.message)) throw new Error(`The error should say something like ${like.source}, but it says “${error.message}”`)
    }
  },
})

/** A check with a body of its own. */
export const check = (name, run, more) => ({ name, run, ...more })
