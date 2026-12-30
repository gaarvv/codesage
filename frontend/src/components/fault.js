// The line of the learner's code that an error leads to. The engines say where it is (`spot`: { file, line, note }), and
// the editor lights it up for as long as the line reads as it did when the code ran.
import { createContext } from 'react'

/**
 * For everything that can point at a line of the learner's code: { show, light, named }.
 * `show` goes there, because somebody asked for it. `light` only lights it up. `named` is true where the file has to be said too.
 */
export const Spots = createContext(null)

/** Notes down how the line reads that a spot leads to. `code` is one text, or a text for each file. Null if there's no such line. */
export function pin(spot, code) {
  const text = (typeof code === 'string' ? code : code[spot?.file])?.split('\n')[spot?.line - 1]
  return text === undefined ? null : { ...spot, text: text.trim() }
}

/** The same result, with each spot pinned, and in `fault` the one to light up: the error, or else that of the first test case that failed. */
export function withFault(outcome, code) {
  if (!outcome) return outcome
  const pinned = x => (x?.spot ? { ...x, spot: pin(x.spot, code) ?? undefined } : x)
  const { error, tests, trace, outputs } = outcome
  const out = {
    ...outcome,
    ...(error && { error: pinned(error) }), ...(tests && { tests: tests.map(pinned) }), ...(trace && { trace: trace.map(pinned) }),
    ...(outputs && { outputs: Object.fromEntries(Object.entries(outputs).map(([name, o]) => [name, o.error ? { ...o, error: pinned(o.error) } : o])) }),
  }
  const failed = out.tests?.find(t => !t.ok && !t.waiting)
  return { ...out, fault: out.error?.spot ?? failed?.spot ?? out.trace?.find(t => t.spot)?.spot ?? null }
}

/** The number of the line now, even if others above it have come or gone. Null if it has been changed. */
export function lineNow(fault, code) {
  if (!fault) return null
  const lines = code.split('\n').map(l => l.trim())
  if (lines[fault.line - 1] === fault.text) return fault.line
  const same = lines.flatMap((l, i) => (l === fault.text ? [i + 1] : []))
  return fault.text && same.length === 1 ? same[0] : null
}
