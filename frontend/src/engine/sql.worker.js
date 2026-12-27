import * as engine from './sqlEngine.js'
import { listen } from './listen.js'
import { joinCourse } from '../content/course.js'
import { postgres, sql } from '../content/courses/sql/index.js'

listen(engine, new Map([...joinCourse('sql', sql), ...joinCourse('postgres', postgres)]), async () => joinCourse('design', (await import('../content/courses/design/index.js')).design))
