// Module 14: events between services. The stops are in three files, in this order.
import build from './jukebox/build.js'
import test from './events-test.js'
import { lessons as start } from './events-start.js'
import { lessons as safe } from './events-safe.js'
import { lessons as grow } from './events-grow.js'

export default { lessons: { ...start, ...safe, ...grow }, build, test }
