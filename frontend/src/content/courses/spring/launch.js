// Module 15: the big launch, and the end of the course. The festival, the very last stop, is in originals.js.
import build from './pumpkin/build.js'
import test from './launch-test.js'
import { lessons as doors } from './launch-doors.js'
import { lessons as change } from './launch-change.js'
import { lessons as night } from './launch-night.js'

export default { lessons: { ...doors, ...change, ...night }, build, test }
