// Several Node.js programs in one small world. Each has a folder of its own, and can't see the others.
import { createClock } from '../world/clock.js'
import { addresses, folder, newWorld } from '../world/make.js'
import { PORT } from '../world/world.js'
import { startProgram } from './program.js'

/** One database for each service. They're schemas of the same Postgres, but nobody can tell. */
const FRESH = n => `drop schema if exists "${n}" cascade; create schema "${n}"`
export async function emptyDatabases(db, names) {
  await db.exec('rollback').catch(() => {})
  await db.exec(`reset all; ${names.map(FRESH).join('; ')}`)
}

/**
 * @param names  the folders with a program in them. The first one shows the page and gets its requests.
 * @param files  every file by name
 */
export async function startServices(names, files, { env = {}, db, peers = [], topics } = {}) {
  const world = newWorld({ clock: createClock, peers, topics })
  world.front = names[0]
  world.hear = []
  const shared = {}
  if (db) await emptyDatabases(db, names)
  for (const name of names) {
    const service = world.add(name, async () => {
      const program = startProgram(folder(name, files), { env: { ...env, ...addresses([...names, ...peers]), PORT: String(PORT), KAFKA: 'kafka:9092', DATABASE_URL: `postgres://localhost/${name}` }, db, redis: world.redis, world, name, home: name, shared })
      const heard = () => { world.logs.push(...program.logs.splice(0).map(l => ({ ...l, from: name }))); world.thrown.push(...program.unhandled.splice(0).map(error => ({ service: name, error }))) }
      world.hear.push(heard)
      const stop = async () => { await program.stop(); heard() }
      if (!(`${name}/app.js` in files)) return { program, stop, handle: async () => ({ status: 404, headers: { 'content-type': 'text/plain' }, text: `${name} has no app.js that could answer.` }) }
      try {
        const { start } = program.load('app.js')
        if (typeof start !== 'function') throw new Error(`${name}/app.js should share a function that starts everything: module.exports = { start }`)
        await world.run(start)
        await world.clock.pass(50)
        if (!program.listens) throw new Error(`${name} has started, but doesn’t listen. Does start() call app.listen( … )?`)
      } catch (e) { await stop(); throw Object.assign(e, { service: name }) }
      heard()
      return {
        program,
        async handle({ method, path, headers, body }) {
          try { return await program.answer({ method, url: path, headers, rawBody: body === '' ? undefined : body }) } finally { heard() }
        },
        stop,
      }
    })
    if (db) service.forget = () => db.exec(FRESH(name))
  }
  for (const name of names) await world.start(name)
  return world
}
