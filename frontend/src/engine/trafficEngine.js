// Marks a drawing of the traffic game by sending an hour of traffic through it.
import { player } from '../traffic/goals.js'
import { FILE } from '../traffic/drawing.js'
import { study as examine } from '../traffic/study.js'
import { inOrder } from './sources.js'

const UNREADABLE = { ok: false, error: { message: 'This drawing can’t be read any more. “Start again” gives you a new one.', hint: null }, logs: [] }

const ORDER = ['works', 'rule', 'tidy']

export const warm = async () => true

/** One hour, just to look at. Nothing is marked. An example may have people of its own. */
export async function run({ level, code, broken, example }) {
  const t = player(code, (example && level.visual?.scene) || level.scene)
  return t ? { play: t.rush({ broken }) } : UNREADABLE
}

export async function grade({ level, code, files, beat = () => {} }) {
  const t = player(files ? files[FILE] : code, level.scene)
  if (!t) return UNREADABLE
  const checks = level.checks ?? level.tests
  const tests = await inOrder(checks, async ({ name, group, options, run: check }) => {
    try { return { name, group, options, ok: true, chip: check(t) } } catch (e) { return { name, group, options, ok: false, chip: e.chip, message: e.message } }
  }, beat)
  // What went wrong first is what they see and read about: the same hour for both.
  const worst = ORDER.map(group => tests.find(x => !x.ok && !x.waiting && (x.group ?? 'works') === group)).find(Boolean)
  return { ok: !worst, missed: worst?.group ?? (worst && 'works'), message: worst?.message ?? null, tests, usual: t.rush(), play: t.rush(worst?.options), logs: [] }
}

/** The numbers for the design document of a build: see src/traffic/study.js. */
export const study = async ({ level, files }) => examine(files[FILE], level.scene, level.checks)
