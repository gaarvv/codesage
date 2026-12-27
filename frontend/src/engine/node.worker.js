import * as engine from './nodeEngine.js'
import { listen } from './listen.js'
import { joinCourse } from '../content/course.js'
import { node } from '../content/courses/node/index.js'
import { speakIn } from '../content/language.js'

listen(engine, joinCourse('node', node), async () => speakIn(joinCourse('design', (await import('../content/courses/design/index.js')).design), 'js'))
