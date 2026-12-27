// Short ways to write lessons that are drawings: see src/traffic.
import { plan, writeDrawing } from '../../../traffic/drawing.js'

/** A drawing from its parts, in the order in which somebody would add them: draw('balancer', 'server', ['cache', { keep: 60 }]). */
export const draw = (...parts) => writeDrawing(plan(...parts))

/**
 * The pictures of a lesson: each step is [drawing, what to say, { at, broken }]. With `at`, it shows
 * that minute of an evening, which is really played. `scene` is only there if it differs from the lesson's.
 */
export const evenings = (scene, ...steps) => ({ kind: 'traffic', scene, frames: steps.map(([system, say, more]) => ({ on: [], system, say, ...more })) })

/** Which part of the score a goal counts for, in a build. */
export const counts = (group, ...goals) => goals.map(g => ({ ...g, group }))
