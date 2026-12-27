// Marks a drawing of the traffic game by sending an hour of traffic through it.
import { number, player } from '../traffic/goals.js'
import { inOrder } from './sources.js'

export const FILE = 'system.json' // where a build keeps its drawing
const UNREADABLE = { ok: false, error: { message: 'This drawing can’t be read any more. “Start again” gives you a new one.', hint: null }, logs: [] }

export const warm = async () => true

/** One hour, just to look at. Nothing is marked. */
export async function run({ level, code, broken }) {
  const t = player(code, level.scene)
  return t ? { play: t.rush({ broken }) } : UNREADABLE
}

export async function grade({ level, code, files, beat = () => {} }) {
  const t = player(files ? files[FILE] : code, level.scene)
  if (!t) return UNREADABLE
  const checks = level.checks ?? level.tests
  const tests = await inOrder(checks, async ({ name, group, options, run: check }) => {
    try { return { name, group, options, ok: true, chip: check(t) } } catch (e) { return { name, group, options, ok: false, chip: e.chip, message: e.message } }
  }, beat)
  const failed = tests.filter(x => !x.ok)
  // The hour to look at: the usual one, unless only another one went wrong.
  const worth = failed.find(x => !x.waiting && (x.options?.broken || x.options?.hot) && tests.every(y => y.ok || y.waiting || y.options?.broken || y.options?.hot))
  return {
    ok: !failed.length, message: failed.length ? `${number(failed.length)} of ${number(tests.length)} goals missed.` : null,
    tests, play: t.rush(worth?.options), logs: [],
  }
}
