// Two callers at the same moment. Each language has its own way to let one of
// them in while the other is halfway. What they share is in here: judging how
// it ended, and telling what happened.

/** How long one check may go on trying orders. The simplest ones come first. */
export const PATIENCE = 2200
const HOW = 'This is how:'
const capital = s => s[0].toUpperCase() + s.slice(1)

/** What one caller got: { value } or { error: { type, message } }. An accident in the learner's code is a complaint. */
export async function outcome(work, name, refused, tell) {
  try { return { value: await work } } catch (e) {
    const told = refused(e)
    if (!told) throw e
    if (told.accident) return { error: told, broke: `${name}’s call broke: ${tell(e).replace(/([^.!?])$/, '$1.').replace(/^Line/, 'line')}` }
    return { error: { type: told.type, message: told.message ?? '' } }
  }
}

/**
 * Looks at one order that has been played to its end. Gives back a complaint, or null.
 * `judge` is the check's own: it gets what both got, and complains with a text or an error.
 */
export async function verdict({ results, thing, judge, story }) {
  const broke = results.find(r => r.broke)?.broke
  let complaint = broke
  if (!complaint) {
    try { complaint = await judge(results, thing) } catch (e) { complaint = e.message }
  }
  return complaint ? `${capital(complaint).replace(/([^.!?…])$/, '$1.')} ${HOW} ${story}` : null
}

export const together = {
  inTurn: (a, b) => `${a} came first, then ${b}.`,
  between: (a, b, line) => `${a} was at ${line} when ${b} came, and was done. Then ${a} went on.`,
  waited: (a, b, line, wait) => `${a} was at ${line} when ${b} came. ${b} had to wait (${wait}) until ${a} was done, and went on from there.`,
  rows: (a, b, lineA, lineB) => `Nobody can move any more. ${a} has one row and waits for a second one (${lineA}). ${b} has that one, and waits for ${a}’s (${lineB}). Always take the rows in the same order, whoever asks.`,
  stuck: (a, b, lineA, lineB) => `Nobody can move any more. ${a} has one lock and waits for a second one (${lineA}). ${b} has that one, and waits for ${a}’s (${lineB}). Always take the locks in the same order, whoever asks.`,
  circle: (a, b, lineA, lineB) => `Nobody can move any more. ${a} has a lock and waits for a connection to the database (${lineA}). ${b} has the last connection, and waits for that lock (${lineB}). Ask the database before you take the lock, or after you’ve given it back.`,
  crossed: (a, b, lineA, lineB) => `${a} and ${b} can get stuck for good. Both need the same two locks, but each of them begins with the other one (${lineA === lineB ? lineA : `${lineA} and ${lineB}`}). Always take the locks in the same order, whoever asks.`,
  kept: (who, fix) => `${who} is done, but never gave the lock back, so nobody gets in any more. ${fix}`,
  shutOut: (a, b, line) => `${b} can’t get in, because ${a} keeps the lock while waiting for something slow (${line}). Give the lock back before that, and take it again afterwards.`,
  HOW,
}
