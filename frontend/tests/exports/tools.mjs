// How to test the projects of each course, and how to read what the tool says.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { startMongo } from '../mongodb.mjs'
import { startPostgres } from '../postgres.mjs'
import { startRedis } from '../redis/real.mjs'
import { startCompose } from './compose.mjs'

let postgres
let mongo
export const stopTools = async () => { postgres?.stop(); await (await mongo)?.stop() }
// The projects would download a MongoDB. Here they take the one that's installed.
if (process.env.MONGOD) Object.assign(process.env, { MONGOMS_SYSTEM_BINARY: process.env.MONGOD, MONGOMS_SYSTEM_BINARY_VERSION_CHECK: 'false' })

/** Runs a command to its end. */
export const run = (command, folder, env = {}) => new Promise(done => {
  const child = spawn('sh', ['-c', command], { cwd: folder, env: { ...process.env, CI: '1', ...env } })
  let said = ''
  child.stdout.on('data', d => { said += d })
  child.stderr.on('data', d => { said += d })
  child.on('close', code => done({ ok: code === 0, said }))
})
const must = (ok, what) => { if (!ok) throw new Error(what) }

/** An empty database in a real Postgres. */
async function database(id, folder) {
  postgres ??= startPostgres()
  const name = id.replace(/-/g, '_')
  const made = await run(`psql "${postgres.url('postgres')}" -c "CREATE DATABASE ${name}"`, folder)
  must(made.ok, made.said)
  return postgres.url(name)
}

/** Prints all reports, and loads the railway into a real Postgres as the README says. */
async function runReports(folder, id) {
  const all = await run('npm run -s report', folder)
  must(all.ok && all.said.includes('reports/worst-delays.sql\nid ') && all.said.includes('2026-03-03 11:20:00  41'), `npm run report: ${all.said}`)
  const url = await database(id, folder)
  const real = await run(`psql "${url}" -v ON_ERROR_STOP=1 -q -f railway.sql && for f in reports/*.sql; do psql "${url}" -v ON_ERROR_STOP=1 -f "$f" || exit 1; done`, folder)
  must(real.ok, `psql: ${real.said}`)
  return 'prints its reports, and runs in a real Postgres'
}

/** Runs the demo, and brings a real Postgres up to date twice. */
async function runOffice(folder, id) {
  const demo = await run('npm run -s demo', folder)
  must(demo.ok && demo.said.includes('Northam Central'), `npm run demo: ${demo.said}`)
  const env = { DATABASE_URL: await database(id, folder) }
  const [one, two] = await Promise.all([run('npm run -s migrate', folder, env), run('npm run -s migrate', folder, env)])
  must(one.ok && two.ok && [one, two].filter(x => /up to date/.test(x.said)).length === 1 && [one, two].filter(x => /nothing to do/.test(x.said)).length === 1, `npm run migrate, twice at once: ${one.said} ${two.said}`)
  const real = await run(`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f demo.sql`, folder, env)
  must(real.ok, `psql: ${real.said}`)
  return 'has its demo, and brings a real Postgres up to date'
}

/** Runs the demo, and fills a real MongoDB, but only when it's empty. */
async function runApp(folder, id) {
  const demo = await run('npm run -s demo', folder)
  must(demo.ok && demo.said.includes('Dev Malhotra'), `npm run demo: ${demo.said}`)
  mongo ??= startMongo() // The promise, so projects that run at the same time share one.
  const env = { MONGODB_URL: (await mongo).url(id) }
  const first = await run('npm run -s fill', folder, env)
  must(first.ok && /is in/.test(first.said), `npm run fill: ${first.said}`)
  const second = await run('npm run -s fill', folder, env)
  must(!second.ok && /already: trains, trips, passengers, bookings/.test(second.said), `The second npm run fill should refuse: ${second.said}`)
  const again = await run('npm run -s fill -- --reset', folder, env)
  must(again.ok, `npm run fill -- --reset: ${again.said}`)
  return 'has its demo, and fills a real MongoDB'
}

/** Creates the tables in a database of their own, as the README says, and puts its address into `env`. */
async function tables(folder, id, env) {
  env.DATABASE_URL = await database(id, folder)
  const first = await run('npm run -s setup', folder, env)
  must(first.ok && /ready/.test(first.said), `npm run setup: ${first.said}`)
  const second = await run('npm run -s setup', folder, env)
  must(!second.ok && /already/.test(second.said), `The second npm run setup should refuse: ${second.said}`)
  const again = await run('npm run -s setup -- --reset', folder, env)
  must(again.ok, `npm run setup -- --reset: ${again.said}`)
}

/** Follows the README of a Node.js project: creates the tables, starts it, asks it something, stops it. */
async function startNode(folder, id, port) {
  if (!existsSync(join(folder, 'server.js'))) return 'no server yet'
  const env = { PORT: String(port) }
  if (existsSync(join(folder, 'schema.sql'))) await tables(folder, id, env)
  const server = spawn('node', ['server.js'], { cwd: folder, env: { ...process.env, ...env } })
  let said = ''
  server.stdout.on('data', d => { said += d })
  server.stderr.on('data', d => { said += d })
  const ended = new Promise(done => server.on('close', (code, signal) => done(code ?? signal)))
  try {
    let answer
    for (let i = 0; i < 60 && !answer; i++) { answer = await fetch(`http://localhost:${port}/trips`).catch(() => new Promise(r => setTimeout(r, 100))) }
    must(answer?.status === 200 && (await answer.json()).length === 3, `GET /trips: ${answer?.status} ${said}`)
  } finally { server.kill('SIGTERM') }
  return `started, answered and ended with ${await ended}`
}

/** Plays the evening of a drawing in all the ways its README names. */
async function playEvening(folder) {
  const all = await run('node rush-hour.js', folder)
  must(all.ok && /^19:40 .* 100% /m.test(all.said) && all.said.includes('  yes  ') && !all.said.includes('  no   '), `node rush-hour.js: ${all.said}`)
  const ways = [...readFileSync(join(folder, 'README.md'), 'utf8').matchAll(/^node rush-hour\.js (--.+)$/gm)].map(m => m[1])
  for (const way of ways) { const one = await run(`node rush-hour.js ${way}`, folder); must(one.ok && /^19:55 /m.test(one.said), `node rush-hour.js ${way}: ${one.said}`) }
  const wrong = await run('node rush-hour.js --without queue', folder)
  must(!wrong.ok && wrong.said.includes('There’s no part called queue.'), wrong.said)
  return `plays its evening in ${ways.length + 1} ways`
}

/** Starts a project of system design as its README says, opens its page, and asks what the build asks (`live`). */
const startDesign = (command, setting) => async (folder, id, port, { live }) => {
  const env = { [setting]: String(port) }
  const stored = existsSync(join(folder, 'schema.sql'))
  if (stored) {
    await tables(folder, id, env)
    const tests = await run('npm test', folder, env)
    must(tests.ok && /^(?:#|ℹ) skipped 0$/m.test(tests.said), `npm test, with a database: ${tests.said}`)
  }
  // Its own tests ran without a Redis. The app gets a real one, until that goes away.
  const redis = existsSync(join(folder, 'compose.yaml')) && /image: redis/.test(readFileSync(join(folder, 'compose.yaml'), 'utf8')) && await startRedis()
  if (redis) Object.assign(env, { REDIS_URL: redis.url, REDIS_PORT: String(redis.port) })
  const server = spawn('sh', ['-c', `exec ${command}`], { cwd: folder, env: { ...process.env, ...env } })
  let said = ''
  server.stdout.on('data', d => { said += d })
  server.stderr.on('data', d => { said += d })
  const ended = new Promise(done => server.on('close', (code, signal) => done(code ?? signal)))
  const ask = async (method, url, body) => {
    const answer = await fetch(`http://localhost:${port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), redirect: 'manual' })
    return { status: answer.status, type: answer.headers.get('content-type'), text: await answer.text() }
  }
  try {
    let page
    for (let i = 0; i < 300 && !page && server.exitCode === null; i++) page = await ask('GET', '/').catch(() => new Promise(r => setTimeout(r, 100)))
    must(page?.status === 200 && /text\/html/.test(page.type) && page.text.includes('</html>'), `The page: ${page?.status} ${page?.type} ${said.slice(-3000)}`)
    const answers = async list => { for (const [line, body, status, part] of list) {
      const [method, url] = line.split(' ')
      const answer = await ask(method, url, body)
      must(answer.status === status && answer.text.includes(part), `${line} should answer ${status} with ${part}: ${answer.status} ${answer.text}`)
    } }
    await answers(live)
    if (redis) {
      must((await redis.look.keys('*')).length > 0, 'There’s nothing in Redis.')
      await redis.stop()
      await answers(live.filter(([line]) => line.startsWith('GET ')))
    }
  } finally { server.kill('SIGTERM'); await redis?.end?.() }
  await ended
  return `${stored ? 'passes with a real Postgres, ' : ''}opens its page, and answers ${live.length} requests${redis ? ', also after Redis is gone' : ''}`
}

const MAVEN = { test: 'mvn -B -ntp package', count: said => /Tests run: (\d+), Failures: 0, Errors: 0, Skipped: 0\s*$/m.exec(said.split('Results:')[1] ?? '')?.[0].trim() }
const NPM = { test: 'npm install --silent --no-audit --no-fund && npm test', count: said => /^# fail 0$|^ℹ fail 0$/m.test(said) && `${/^(?:#|ℹ) pass (\d+)$/m.exec(said)?.[1]} tests` }
/** The same for a project with a folder for each service: all their tests, and then Docker, if there is one. */
const each = (test, summary, passed) => ({
  test: `for d in */; do (cd "$d" && ${test}) || exit 1; done`,
  count: said => {
    const found = said.split(summary).slice(1).map(part => Number(passed.exec(part)?.[1] ?? NaN))
    return found.length > 1 && !found.includes(NaN) && `${found.reduce((sum, n) => sum + n, 0)} tests in ${found.length} services`
  },
  live: async (folder, id, port, { live }) => ((await run('docker info', folder)).ok ? startCompose(folder, id, live) : 'not started, as there’s no Docker here'),
})
export const TOOLS = {
  spring: { ...MAVEN, test: 'mvn -B -ntp test' },
  'design-java': { ...MAVEN, live: startDesign('java -jar target/*.jar', 'SERVER_PORT') },
  'design-js': { ...NPM, live: startDesign('node server.js', 'PORT') },
  'services-java': each(MAVEN.test, 'Results:', /Tests run: (\d+), Failures: 0, Errors: 0, Skipped: 0\s*$/m),
  'services-js': each(NPM.test, /^[#ℹ] tests /m, /^[#ℹ] pass (\d+)\n(?:[#ℹ] .*\n)*?[#ℹ] fail 0$/m),
  traffic: { ...NPM, live: playEvening },
  node: { ...NPM, live: startNode },
  sql: { ...NPM, live: runReports },
  postgres: { ...NPM, live: runOffice },
  mongo: { ...NPM, live: runApp },
}
