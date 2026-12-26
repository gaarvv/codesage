import originals from './originals.js'
import m1 from './m1.js'
import m2 from './m2.js'
import m3 from './m3.js'
import m4 from './m4.js'
import pg1 from '../postgres/m1.js'
import pg2 from '../postgres/m2.js'
import pg3 from '../postgres/m3.js'
import pg4 from '../postgres/m4.js'
import pg5 from '../postgres/m5.js'

export const sql = { originals, modules: [m1, m2, m3, m4] }
export const postgres = { originals, modules: [pg1, pg2, pg3, pg4, pg5] }
