// Runs the API inside `npm run dev` and `npm run preview`, with a Postgres
// kept in a folder. Set DATABASE_URL to use a real one instead.
import { Readable } from 'node:stream'
import { PGlite } from '@electric-sql/pglite'
import { GOOGLE_CLIENT_ID } from '../src/config.js'
import { createApi } from './api.js'
import { SCHEMA } from './schema.js'

export async function localDatabase(folder) {
  const db = new PGlite(folder)
  for (const statement of SCHEMA) await db.query(statement)
  return async (text, params) => (await db.query(text, params)).rows
}

/** Lets a Node server answer with handlers that speak Request and Response. */
export const serve = api => async (req, res, next) => {
  const name = new URL(req.url, 'http://localhost').pathname.match(/^\/api\/(\w+)$/)?.[1]
  if (!name) return next()
  const handler = (await api())[name]?.[req.method]
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req)
  const answer = handler ? await handler(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body, duplex: 'half' })) : new Response('Not found', { status: 404 })
  res.statusCode = answer.status
  answer.headers.forEach((value, key) => { if (key !== 'set-cookie') res.setHeader(key, value) })
  if (answer.headers.getSetCookie().length) res.setHeader('Set-Cookie', answer.headers.getSetCookie())
  res.end(Buffer.from(await answer.arrayBuffer()))
}

async function build() {
  const live = await import('./live.js')
  const accounts = process.env.DATABASE_URL ? live.api : createApi({ query: await localDatabase('.dev-database'), keys: live.googleKeys, clientId: GOOGLE_CLIENT_ID })
  return { ...accounts, github: live.github }
}

export default function devApi() {
  let api
  const use = server => { server.middlewares.use(serve(() => (api ??= build()))) }
  return { name: 'codesage-api', configureServer: use, configurePreviewServer: use }
}
