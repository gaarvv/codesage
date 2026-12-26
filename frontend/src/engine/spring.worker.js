import * as engine from './springEngine.js'
import { listen } from './listen.js'
import { joinCourse } from '../content/course.js'
import { spring } from '../content/courses/spring/index.js'

listen(engine, joinCourse('spring', spring))
