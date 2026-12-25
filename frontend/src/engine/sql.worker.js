import * as engine from './sqlEngine.js'
import { listen } from './listen.js'
import { LEVELS } from '../content/sqlLevels.js'

listen(engine, LEVELS)
