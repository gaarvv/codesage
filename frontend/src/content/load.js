// Fetches a course's content the first time somebody opens it.
import { joinCourse } from './course.js'

const FILES = {
  sql: () => import('./courses/sql/index.js'),
  postgres: () => import('./courses/sql/index.js'),
  mongo: () => import('./courses/mongo/index.js'),
  node: () => import('./courses/node/index.js'),
  spring: () => import('./courses/spring/index.js'),
  design: () => import('./courses/design/index.js'),
}
const loading = {}

/** A promise of a Map from id to stop, build, test or task. The same promise every time, so React can wait for it. */
export const loadCourse = line => (loading[line] ??= FILES[line]().then(
  m => joinCourse(line, m[line]),
  e => { delete loading[line]; throw e }, // so the next visit tries again
))
