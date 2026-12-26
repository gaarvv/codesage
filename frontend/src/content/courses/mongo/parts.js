// Short ways to write the lessons and checks that several MongoDB modules share.
import { tidy } from '../../checks.js'
import { seedCollections } from '../../railway.js'
import { appData } from './sample.js'

export { appData }

/** Documents of the railway, ready for a picture. */
export const docsOf = (name, ids) => seedCollections()[name].filter(d => !ids || ids.includes(d._id)).map(d => ({ key: d._id, ...d }))
export const keyed = docs => docs.map((d, i) => ({ key: d._id ?? i + 1, ...d }))

/** All builds work on the data of the app, not on that of the stops. */
export const APP = { onlyOwnData: true, data: appData }
/** A database in which nothing has been created yet. */
export const NOTHING = Object.fromEntries(Object.keys(appData()).map(name => [name, null]))
/** The data of the app with some documents changed: { trips: { 101: { status: 'late' } } }, or null to leave one out. */
export const appWith = changes => Object.fromEntries(Object.entries(changes).map(([name, edits]) => [name, [
  ...appData()[name].filter(d => edits[d._id] !== null).map(d => ({ ...d, ...edits[d._id] })),
  ...Object.entries(edits).filter(([id, d]) => d && !appData()[name].some(x => String(x._id) === id)).map(([, d]) => d),
]]))

const show = v => (v === undefined ? 'undefined' : JSON.stringify(v))
/** A check with a body of its own. */
export const check = (name, run, more) => ({ name, run, ...more })
/** Calls 'trips.js lateTrips', once for each [arguments, what must come back]. */
export const calls = (name, fn, ...cases) => ({
  name,
  run: async t => { for (const [args, want] of cases) t.assert.equal(await t.call(fn, ...args), want, `${fn.split(' ')[1]}(${['db', ...args.map(show)].join(', ')})`) },
})
/** The same check, but on other data. */
export const on = (data, one) => ({ ...one, data })
/** Calls that must throw an Error whose message matches. */
export const refuses = (name, fn, cases, like, after) => ({
  name,
  run: async t => {
    const called = fn.split(' ')[1]
    for (const args of cases) {
      let error
      try { await t.call(fn, ...args) } catch (e) { error = e }
      const what = `${called}(${['db', ...args.map(show)].join(', ')})`
      if (!error) throw new Error(`${what} should throw an error, but it went through`)
      if (/^(Reference|Type|Syntax)Error$/.test(error.name)) throw error
      if (like && !like.test(error.message)) throw new Error(`The error of ${what} should say something like “${like.source}”, but it says “${error.message}”`)
    }
    await after?.(t)
  },
})
/** The commands that a call sends. Each one is a trip over the network. */
export const inOneCall = (name, fn, args, tip) => check(name, async t => {
  const asked = await t.asked(() => t.call(fn, ...args))
  t.assert.ok(asked.length === 1, `${fn.split(' ')[1]} asked the database ${asked.length} times. ${tip}`)
})

/** One function of a file, for checks that look at how it's written. */
export const bodyOf = (text = '', name) => new RegExp(`(?:function\\s+${name}\\b|const\\s+${name}\\s*=)[\\s\\S]*?(?=\\n(?:async\\s+)?function\\s|\\nconst\\s+\\w+\\s*=|\\nmodule\\.exports|$)`).exec(text)?.[0] ?? ''
export const CLEAN = (...more) => tidy(
  ...more,
  ['It uses const and ===', code => !/\bvar\b|[^=!<>]==[^=]|!=[^=]/.test(code), 'Use `const` or `let` instead of `var`, and `===` instead of `==`.'],
  ['Nothing is left over from trying things out', code => !/console\.log/.test(code), 'Take out the `console.log` lines. Whoever uses your functions doesn’t want to read your notes.'],
)
