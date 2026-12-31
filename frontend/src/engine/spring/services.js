// Several Spring apps in one small world. Each has a folder of its own, and can't see the others.
import { startApp } from './app.js'
import { addresses, newWorld } from '../world/make.js'

/** What a request gave back, as text with a type. */
function sent({ status, body, headers, quoted, line }) {
  const [type, text] = body === undefined ? [] : typeof body === 'string' && !quoted ? ['text/plain;charset=UTF-8', body] : ['application/json', JSON.stringify(body)]
  return { status, headers: { ...(type && { 'content-type': type }), ...headers }, text: text ?? '', line }
}

/**
 * @param names   the folders with a program in them. The first one shows the page and gets its requests.
 * @param copies  { folder: { name: settings } } for programs that run several times, each time under another name
 * @param murmurs  see createWorld in world/world.js
 * @param list    all files, with the line each begins at (see engine/sources.js)
 */
export async function startServices(names, list, { page, settings = {}, peers = [], topics, copies = {}, murmurs } = {}) {
  const world = newWorld({ peers, topics, murmurs })
  world.front = names[0]
  const { logs } = world
  for (const name of names) {
    const home = Object.keys(copies).find(f => name in copies[f]) ?? name
    world.add(name, kept => {
      const files = list.filter(f => f.name.startsWith(`${home}/`))
      const app = startApp(files, { settings: { ...addresses([...names, ...peers]), SELF_NAME: name, ...copies[home]?.[name], ...settings }, page: name === names[0] ? page : undefined, redis: world.redis, world, name, kept })
      const heard = () => logs.push(...app.logs.splice(0).map(l => ({ ...l, from: name })))
      heard()
      app.hear(error => { if (error) world.thrown.push({ service: name, error }); heard() })
      return {
        app,
        ticks: app.ticks,
        skipTo: now => app.stage.skipTo(now),
        handle({ method, path, headers, body }) {
          const res = app.request(method, path, { rawBody: body === '' ? undefined : body, headers })
          if (res.thrown) world.thrown.push({ service: name, error: res.thrown })
          heard()
          return sent(res)
        },
        /** Politely, it may finish what it's doing. Without power, nobody asks it. */
        stop(died) { if (!died) app.stop(); app.leave(); heard(); return app.db.dump() },
      }
    })
  }
  for (const name of names) await world.start(name)
  return world
}
