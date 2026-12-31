// Runs an example that needs other services around it. `exampleIn` says which:
// { file, given, peers: { name: routes }, slow: { name: ms }, lose: { name: count } }. Lines like
// `// POST /orders {"dish": "Soup"}` are sent as requests once it's up, and `// WAIT 2s` lets some time pass.
import { openDatabase } from '../../src/engine/node/pg.js'
import { startServices as startNode } from '../../src/engine/node/services.js'
import { createSources } from '../../src/engine/sources.js'
import { startServices as startSpring } from '../../src/engine/spring/services.js'
import { worldTools } from '../../src/engine/world/tools.js'

const REQUEST = /^\s*\/\/\s*(GET|POST|PUT|PATCH|DELETE|WAIT)\s+(\/\S*|\d+s)[ \t]*(.*)$/gm

/** Gives back what it printed, and the answers to the requests. */
export async function runExample({ language, kind, example, exampleIn: { file, given = [], peers = {}, slow = {}, lose = {}, database } }) {
  const [home, ...rest] = file.split('/')
  const all = [{ name: file, code: example }, ...given]
  const names = [...new Set(all.map(f => f.name.split('/')[0]))]
  const more = { peers: Object.keys(peers) }
  const world = kind === 'spring' || language === 'java'
    ? await startSpring(names, createSources(all).list, more)
    : await startNode(names, Object.fromEntries(all.map(f => [f.name, f.code])), { ...more, db: database && await openDatabase() })
  const trace = []
  const t = worldTools(world, trace)
  for (const [name, routes] of Object.entries(peers)) await t.service(name, routes)
  for (const [name, ms] of Object.entries(slow)) t.slow(name, ms)
  for (const [name, count] of Object.entries(lose)) t.lose(name, count)
  const { app, program } = world.find(home).app
  if (/static void main/.test(example)) await world.run(() => app.main())
  else if (program && rest[0] !== 'app.js') { await world.run(() => program.load(rest.join('/'))); await world.forward(20_000) }
  for (const [, method, url, body] of example.matchAll(REQUEST)) if (method === 'WAIT') await t.forward(parseInt(url) * 1000); else await t.http(method, url, body ? { rawBody: body } : {})
  await t.settle()
  world.hear?.forEach(f => f())
  const { logs, talk } = world
  await world.close?.()
  const upset = trace.find(s => s.thrown ?? s.upset)
  if (upset) throw new Error(upset.thrown ?? upset.upset)
  return { logs, talk, trace }
}
