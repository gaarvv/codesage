import * as engine from './trafficEngine.js'
import { listen } from './listen.js'

listen(engine, new Map(), async () => { const [{ joinCourse }, { design }] = await Promise.all([import('../content/course.js'), import('../content/courses/design/index.js')]); return joinCourse('design', design) })
