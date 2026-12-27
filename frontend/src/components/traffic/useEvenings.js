import { useState } from 'react'
import { tryOut } from '../../engine/client.js'
import { nameOf, readDrawing } from '../../traffic/drawing.js'

/** What came of an evening, in a sentence. The first goal that was missed says most. */
function speak({ marks, tried, play, of }, { scene, rule }, won) {
  if (marks?.failure || marks?.error) return { tone: 'bad', text: marks.failure ?? marks.error.message }
  if (marks) {
    if (play === marks.usual && marks.missed === 'rule') return { tone: 'good', text: 'It does everything it has to do on a usual evening.' }
    if (marks.ok) return { tone: 'good', text: won }
    if (marks.missed === 'tidy') return { tone: 'good', text: `It works, and there are still points to win. ${marks.message}` }
    return { tone: 'bad', text: marks.missed === 'rule' ? `${rule.name}: ${marks.message}` : marks.message }
  }
  const works = Math.floor(play.total.works * 1000)
  const name = nameOf(readDrawing(of), tried, scene)
  return works >= 995 && play.total.p95 < 300 ? { tone: 'good', text: `${name} broke at 19:35, and hardly anybody noticed.` } : { tone: 'bad', text: `${name} broke at 19:35. ${works >= 995 ? `The others went on, but 95 of 100 answers took up to ${Math.round(play.total.p95).toLocaleString('en-US')} ms.` : `Only ${works} of 1,000 requests worked in that hour.`}` }
}

/**
 * Opens the line for a drawing, and remembers which drawing the evening belongs to: as
 * soon as something is changed, it doesn't count any more.
 * @param known   whether they have heard of the evening that nobody had planned for. If not, they see the usual one.
 * @param onMark  hears the marks at once, so that nobody loses them by leaving
 * @param onTold  hears them when the evening has been played, or was skipped
 */
export function useEvenings({ item, value, grader, work = value, known = true, onMark, onTold, won = 'It does everything it has to do. Nice work.' }) {
  const [evening, setEvening] = useState(null)
  const show = (now, marks) => { setEvening({ ...now, of: value, over: !now.play }); if (!now.play && marks) onTold?.(marks) }
  const open = async () => {
    if (grader.busy) return
    const marks = await grader.check(item.id, work, { as: 'traffic' })
    if (!marks) return
    onMark?.(marks)
    show({ marks, play: known ? marks.play : marks.usual }, marks)
  }
  const hit = async part => {
    if (grader.busy) return
    const out = await grader.check(item.id, value, { as: 'traffic', how: (kind, id, code) => tryOut(kind, id, code, { broken: part }) })
    if (out) show(out.play ? { tried: part, play: out.play } : { marks: out })
  }
  const now = evening?.of === value ? evening : null
  return {
    playing: Boolean(now?.play) && !now.over, isNew: !now,
    board: {
      busy: grader.busy, play: now?.play, says: now ? speak(now, item, won) : null, onRun: open, onTry: hit,
      onOver: () => { setEvening(e => ({ ...e, over: true })); if (evening?.marks && !evening.over) onTold?.(evening.marks) },
    },
  }
}
