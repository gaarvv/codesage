import * as engine from './interviewEngine.js'
import { listen } from './listen.js'
import { joinCourse } from '../content/course.js'

listen(engine, new Map(), async () => joinCourse('design', (await import('../content/courses/design/index.js')).design))
