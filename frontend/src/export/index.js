// What a learner takes home: their files, plus everything needed to run them
// outside of CodeSage.
import { mongoProject } from './mongo.js'
import { nodeProject } from './node.js'
import { springProject } from './spring.js'
import { postgresProject, sqlProject } from './sql.js'

const MAKERS = { node: nodeProject, spring: springProject, sql: sqlProject, postgres: postgresProject, mongo: mongoProject }

/** Files of the build that aren't the learner's own, but that their code needs. */
const partsOf = build => (build?.given ?? []).filter(g => !g.forChecks)

/**
 * @param line    the course
 * @param build   the build the files belong to
 * @param files   the learner's files, by name
 * @returns `{ path: text }`
 */
export function takeHome({ line, build, files, site }) {
  const total = line.modules.length
  const stage = build.number === total ? `It’s finished: all ${total} modules are in here.` : `So far it holds module 1${build.number > 1 ? ` to ${build.number}` : ''} of ${total}.`
  return MAKERS[line.id]({ files, given: partsOf(build), build, project: line.project, stage, site })
}
