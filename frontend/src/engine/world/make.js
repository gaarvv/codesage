// A world with everything in it that services share: Kafka and Redis.
import { createRedis } from '../redis/server.js'
import { createKafka } from './kafka.js'
import { scripted } from './peers.js'
import { createWorld, PORT } from './world.js'

/** @param peers  services that only a check brings. Until then, nobody answers there. */
export function newWorld({ peers = [], topics = [], ...options } = {}) {
  const world = createWorld(options)
  world.kafka = createKafka(world)
  world.redis = createRedis({ now: () => world.now })
  world.logs = []
  world.thrown = [] // { service, error } for each exception that nobody caught
  for (const name of peers) world.add(name, () => scripted({}))
  topics.forEach(t => world.kafka.create(t))
  return world
}

/** The settings that say where everybody is: MENU_URL, and so on. */
export const addresses = names => Object.fromEntries(names.map(n => [`${n.toUpperCase().replaceAll('-', '_')}_URL`, `http://${n}:${PORT}`]))
/** Every folder in these files is a service. Those that the level names come first. */
export const servicesIn = (level, names) => [...new Set([...level.services, ...names.filter(n => n.includes('/') && !n.startsWith('public/')).map(n => n.split('/')[0])])].filter(n => !level.copies?.[n])
/**
 * Who plays along in a check. Where only some services are `judged`, the others aren't started,
 * and the check says what they answer. `everybody` is for the window beside the editor.
 */
export function castOf(level, names, everybody) {
  if (!level.judged || everybody) return { names: servicesIn(level, names), peers: level.peers }
  return { names: level.judged, peers: [...(level.peers ?? []), ...level.services.filter(n => !level.judged.includes(n))] }
}
/** Where the learner is at work: the service whose classes the checks can use directly. */
export const homeOf = level => (level.file?.includes('/') ? level.file.split('/')[0] : level.services[0])
/** Only the files of one service. */
export const folder = (name, files) => Object.fromEntries(Object.entries(files).filter(([f]) => f.startsWith(`${name}/`)))
