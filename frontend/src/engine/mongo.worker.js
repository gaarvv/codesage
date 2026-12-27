import * as engine from './mongoEngine.js'
import { listen } from './listen.js'
import { joinCourse } from '../content/course.js'
import { mongo } from '../content/courses/mongo/index.js'

listen(engine, joinCourse('mongo', mongo), async () => joinCourse('design', (await import('../content/courses/design/index.js')).design))
