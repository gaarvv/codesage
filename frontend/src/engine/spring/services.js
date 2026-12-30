// Several Spring apps in one small world. Each has a folder of its own, and can't see the others.
import { startApp } from './app.js'
import { addresses, newWorld } from '../world/make.js'

/** What a request gave back, as text with a type. */
function sent({ status, body, headers, quoted }) {
  const [type, text] = body === undefined ? [] : typeof body === 'string' && !quoted ? ['text/plain;charset=UTF-8', body] : ['application/json', JSON.stringify(body)]
  return { status, headers: { ...(type && { 'content-type': type }), ...headers }, text: text ?? '' }
}

/**
 * @param names   the folders with a program in them. The first one shows the page and gets its requests.
 * @param list    all files, with the line each begins at (see engine/sources.js)
 */
export async function startServices(names, list, { page, settings = {}, peers = [], topics } = {}) {
  const world = newWorld({ peers, topics })
  world.front = names[0]
  const { logs } = world
  for (const name of names) {
    world.add(name, kept => {
      const files = list.filter(f => f.name.startsWith(`${name}/`))
      const app = startApp(files, { settings: { ...addresses([...names, ...peers]), ...settings }, page: name === names[0] ? page : undefined, redis: world.redis, world, name, kept })
      const heard = () => logs.push(...app.logs.splice(0).map(l => ({ ...l, from: name })))
      heard()
      return {
        app,
        timers: app.timers.map(t => ({ ...t, run() { const error = t.run(); if (error) world.thrown.push({ service: name, error }); heard() } })),
        handle({ method, path, headers, body }) {
          const res = app.request(method, path, { rawBody: body === '' ? undefined : body, headers })
          if (res.thrown) world.thrown.push({ service: name, error: res.thrown })
          heard()
          return sent(res)
        },
        stop() { app.leave(); heard(); return app.db.dump() },
      }
    })
  }
  for (const name of names) await world.start(name)
  return world
}
