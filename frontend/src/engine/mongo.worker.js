import * as engine from './mongoEngine.js'
import { listen } from './listen.js'
import { LEVELS } from '../content/mongoLevels.js'

listen(engine, LEVELS)
