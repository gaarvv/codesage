import { LEVELS as SQL } from './sqlLevels.js'
import { LEVELS as MONGO } from './mongoLevels.js'
import { LEVELS as NODE } from './nodeLevels.js'

export const LINES = [
  { id: 'sql', letter: 'S', name: 'SQL', about: 'Ask questions of any database. Start here if you’re new.', levels: SQL.filter(l => l.line === 'sql') },
  { id: 'postgres', letter: 'P', name: 'Postgres', about: 'Rules, indexes, transactions and JSON in the database most teams choose.', levels: SQL.filter(l => l.line === 'postgres') },
  { id: 'mongo', letter: 'M', name: 'MongoDB', about: 'Store data as documents and process it in pipelines.', levels: MONGO },
  { id: 'node', letter: 'N', name: 'Node.js', about: 'Write the server itself: async code, routes, validation and errors.', levels: NODE },
]

export const lineOf = id => LINES.find(l => l.id === id)
export const ALL_LEVELS = LINES.flatMap(l => l.levels)
export const levelById = id => ALL_LEVELS.find(l => l.id === id)

/** The stop after this one on the same line, if there is one. */
export function nextOnLine(level) {
  const { levels } = lineOf(level.line)
  return levels[levels.findIndex(l => l.id === level.id) + 1] ?? null
}

/** The first unfinished stop on a line. */
export const nextStop = (line, done) => line.levels.find(l => !done[l.id]) ?? null
