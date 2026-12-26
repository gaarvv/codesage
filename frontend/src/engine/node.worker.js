import * as engine from './nodeEngine.js'
import { listen } from './listen.js'
import { joinCourse } from '../content/course.js'
import { node } from '../content/courses/node/index.js'

listen(engine, joinCourse('node', node))
