import * as engine from './springEngine.js'
import { listen } from './listen.js'
import { joinCourse } from '../content/course.js'
import { spring } from '../content/courses/spring/index.js'
import { speakIn } from '../content/language.js'

listen(engine, joinCourse('spring', spring), async () => speakIn(joinCourse('design', (await import('../content/courses/design/index.js')).design), 'java'))
