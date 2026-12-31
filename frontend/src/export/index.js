// What a learner takes home: their files, plus everything needed to run them
// outside of CodeSage.
import { moduleById } from '../content/lines.js'
import { mermaid } from '../diagram/mermaid.js'
import { readClasses } from '../diagram/read.js'
import { mongoProject } from './mongo.js'
import { nodeProject } from './node.js'
import { code } from './readme.js'
import { servicesProject } from './services.js'
import { springProject } from './spring.js'
import { postgresProject, sqlProject } from './sql.js'
import { trafficProject } from './traffic.js'

const MAKERS = { node: nodeProject, spring: springProject, sql: sqlProject, postgres: postgresProject, mongo: mongoProject }

/** Files of the build that aren't the learner's own, but that their code needs. */
const partsOf = build => (build?.given ?? []).filter(g => !g.forChecks)

/** Which project a build belongs to: the one of its course, or in system design the one of its module. */
export const projectFor = build => moduleById(build.module).project

/** In system design, every module is a project of its own, with our class, its own tests and a drawing. */
function designProject({ build, files, project, ...rest }) {
  const given = [...partsOf(build), ...(build.rule?.stays ? [] : build.rule?.files ?? []), ...(build.home ?? [])]
  const own = { files, given, build, project, page: build.page, home: project.repo.replace(/\W/g, ''), ...rest }
  if (build.services) return servicesProject(own)
  const model = readClasses({ ...Object.fromEntries(given.map(g => [g.name, g.code])), ...files }, build.language)
  const drawing = model?.classes.length > 1 && ['## How it fits together', code(mermaid(model), 'mermaid')]
  return MAKERS[build.kind]({ ...own, more: drawing || [] })
}

/** The one project a course used to have, before its modules got their own. Only Spring Boot has changed so far. */
export const formerProject = ({ line, files, site }) => springProject({ files, given: [], project: line.former, stage: 'It’s from an earlier version of the course, where one project grew over all of the modules.', site })

/** A module's own project, in a course with one language. The package is named after it. */
function ownProject({ build, files, project, ...rest }) {
  const more = build.ideas && [...(build.readme ?? []), '## What could come next', build.ideas.map(x => `- ${x}`).join('\n')]
  const own = { files, given: [...partsOf(build), ...(build.home ?? [])], project, page: build.page, home: project.repo.replace(/\W/g, ''), more, ...rest }
  return build.services ? servicesProject({ ...own, build }) : MAKERS[build.kind](own)
}

/**
 * @param line    the course
 * @param build   the build the files belong to
 * @param files   the learner's files, by name
 * @param traffic only for a drawing: its numbers (`facts`, see src/traffic/study.js) and the files of the simulation (`simulator`)
 * @returns `{ path: text }`
 */
export function takeHome({ line, build, files, site, traffic }) {
  const total = line.modules.length
  const project = projectFor(build)
  if (moduleById(build.module).own) {
    const own = { files, build, project, site, stage: `It’s the project of the module “${moduleById(build.module).name}”, in the ${line.name} course.` }
    return build.kind === 'traffic' ? trafficProject({ ...own, ...traffic }) : line.languages ? designProject(own) : ownProject(own)
  }
  const stage = build.number === total ? `It’s finished: all ${total} modules are in here.` : `So far it holds module 1${build.number > 1 ? ` to ${build.number}` : ''} of ${total}.`
  return MAKERS[line.id]({ files, given: partsOf(build), build, project, stage, site })
}
