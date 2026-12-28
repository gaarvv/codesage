// Turns the learner's files into a project that runs with Node.js, Express and Postgres.
import { bare } from '../engine/sources.js'
import { COMPOSE, LOCAL } from './postgres.js'
import { address, code, readme } from './readme.js'
import { REDIS_HERE, withRedis } from './redis.js'

export const VERSIONS = { express: '^5.3.0', pg: '^8.23.1', redis: '^6.4.0', '@confluentinc/kafka-javascript': '^1.11.1' }
/** Only for tests: a small Postgres in memory, so nobody’s real database is touched. */
export const FOR_TESTS = { '@electric-sql/pglite': '^0.6.4' }

const SERVER = `const app = require('./app')

const port = Number(process.env.PORT ?? 3000)
app.listen(port, err => {
  if (err) throw err
  console.log(\`Open on http://localhost:\${port}\`)
})
`

const setup = tables => `// Creates the tables in schema.sql. Run it once: npm run setup
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { Client } = require('pg')

const TABLES = ${JSON.stringify(tables).replace(/"/g, "'").replace(/,/g, ', ')}

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    const { rows } = await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1)",
      [TABLES],
    )
    if (rows.length > 0 && !process.argv.includes('--reset')) {
      console.error(\`These tables are there already: \${rows.map(r => r.tablename).join(', ')}.\`)
      console.error('To delete them with all their data, and start again: npm run setup -- --reset')
      process.exitCode = 1
      return
    }
    await client.query('BEGIN')
    for (const table of TABLES) await client.query(\`DROP TABLE IF EXISTS \${table} CASCADE\`)
    await client.query(readFileSync(join(__dirname, 'schema.sql'), 'utf8'))
    await client.query('COMMIT')
    console.log('The tables are ready.')
  } finally {
    await client.end()
  }
}

main().catch(err => {
  console.error('That did not work:', err.message || err.code)
  process.exitCode = 1
})
`

const loads = names => `const test = require('node:test')
const assert = require('node:assert/strict')

for (const name of ${JSON.stringify(names).replace(/"/g, "'").replace(/,/g, ', ')}) {
  test(\`\${name} loads\`, () => {
    assert.ok(Object.keys(require(\`./\${name}\`)).length > 0)
  })
}
`
const starts = redis => `const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')

// Nothing here touches the database, but the app wants to know where it is.
process.env.DATABASE_URL ??= '${LOCAL}'
const app = require('./app')${redis ? `
const redis = require('./${redis}')` : ''}

let server
before(() => new Promise(ready => { server = app.listen(0, ready) }))
${redis ? `after(() => {
  server.close()
  redis.destroy() // Otherwise it keeps the program running, and looks for Redis for ever.
})` : 'after(() => server.close())'}

test('the app starts, and knows what it does not have', async () => {
  const response = await fetch(\`http://localhost:\${server.address().port}/no/such/page\`)
  assert.equal(response.status, 404)
})
`

/** Every address the app answers, with the paths that its routers are mounted at. */
export function routes(files) {
  const app = bare(files['app.js'] ?? '')
  // const trips = require('./trips'), or const { tripRoutes } = require('./trips')
  const home = Object.fromEntries([...app.matchAll(/(\w+)\s*\}?\s*=\s*require\(\s*['"]\.\/([\w./-]+?)(?:\.js)?['"]\s*\)/g)].map(m => [m[1], `${m[2]}.js`]))
  const mounts = { 'app.js': '' }
  for (const [, path = '', name] of app.matchAll(/app\.use\(\s*(?:['"]([^'"]*)['"]\s*,\s*)?(\w+)\s*(?:\((?:[^()]|\([^()]*\))*\)\s*)?\)/g)) if (home[name] in files) mounts[home[name]] = path
  return Object.entries(mounts).flatMap(([file, path]) => [...bare(files[file] ?? '').matchAll(/\b(?:app|router)\.(get|post|put|patch|delete)\(\s*['"]([^'"]*)['"]\s*,/g)].map(([, verb, rest]) => address(verb.toUpperCase(), `${path}/${rest}`)))
}

/** The settings the project may have, and what happens if nobody sets them. */
const settingsOf = (text, checked) => Object.entries({
  PORT: '3000',
  DATABASE_URL: checked ? null : { text: 'it looks for Postgres on this computer' },
  REDIS_URL: { text: 'it looks for Redis on this computer' },
  TIMETABLE_URL: { text: 'timetables can’t be imported' },
  PROXIES: '0',
}).filter(([name]) => name === 'PORT' || new RegExp(`\\b${name}\\b`).test(text))

/** @param page the web page of the app, if it has one. @param more further parts of the README. */
export function nodeProject({ files, given, project, stage, site, page, more }) {
  const all = { ...Object.fromEntries(given.map(g => [g.name, g.code])), ...(page && { 'public/index.html': page }), ...files }
  const text = Object.entries(all).filter(([name]) => name.endsWith('.js')).map(([, c]) => bare(c)).join('\n')
  const uses = name => new RegExp(`require\\(\\s*['"]${name}['"]\\s*\\)`).test(text)
  const schema = all['schema.sql']
  const tables = [...(schema ?? '').replace(/--.*$/gm, '').matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?(\w+)/gi)].map(m => m[1].toLowerCase())
  const hasApp = 'app.js' in all
  const packages = Object.keys(VERSIONS).filter(uses)
  const forTests = Object.keys(FOR_TESTS).filter(uses)
  const start = 'node --env-file-if-exists=.env'
  // The file that connects to Redis, and gives the client to the others.
  const redis = packages.includes('redis') && Object.entries(all).find(([name, c]) => name.endsWith('.js') && !name.endsWith('.test.js') && /\bcreateClient\(/.test(bare(c)))?.[0].replace(/\.js$/, '')
  const own = {
    ...(hasApp && { 'server.js': SERVER, 'app.test.js': starts(redis) }),
    ...(!hasApp && { 'project.test.js': loads(Object.keys(all).filter(f => /\.js$/.test(f) && !/\.test\.js$/.test(f)).map(f => f.replace(/\.js$/, ''))) }),
    ...(tables.length && { 'setup.js': setup(tables), 'compose.yaml': redis ? withRedis(COMPOSE) : COMPOSE, '.env.example': `DATABASE_URL=${LOCAL}\n${redis ? `REDIS_URL=${REDIS_HERE}\n` : ''}PORT=3000\n` }),
    ...(redis && !tables.length && { 'compose.yaml': withRedis(), '.env.example': `REDIS_URL=${REDIS_HERE}\nPORT=3000\n` }),
  }
  const api = hasApp ? routes(all) : []
  const open = api.find(r => r.verb === 'GET' && !r.path.includes(':'))
  const asksTables = tables.length > 0 && Object.entries(all).some(([name, c]) => name.endsWith('.test.js') && /DATABASE_URL/.test(c))
  const staff = /'staff'/.test(schema ?? '')
  return {
    'README.md': readme({
      project, stage, site,
      run: [
        `You need Node.js 22.9 or later${tables.length && redis ? ', a Postgres database and a Redis. If you have Docker, `docker compose up -d` starts both' : tables.length ? ', and a Postgres database. If you have Docker, `docker compose up -d` starts one' : redis ? ', and a Redis. If you have Docker, `docker compose up -d` starts one' : ''}.`,
        ...(tables.length ? [code('npm install\ncp .env.example .env\nnpm run setup\nnpm start'), 'Put the address of your database in `.env`. `npm run setup` creates the tables, and leaves tables alone that are already there.'] : hasApp ? [code('npm install\nnpm start')] : ['There’s no server yet, only the parts for one. Try them in a terminal:', code('node -p "require(\'./fares\').price(3, 40)"')]),
        ...(page ? ['Then open http://localhost:3000 in your browser.'] : hasApp ? [`The app then listens on http://localhost:3000${open ? `. Try http://localhost:3000${open.path}` : ''}`] : []),
        ...(staff ? ['Everyone who signs up is a customer. To make someone staff, change it in the database:', code('UPDATE accounts SET role = \'staff\' WHERE email = \'you@example.com\';', 'sql')] : []),
      ],
      settings: hasApp ? settingsOf(text, 'config.js' in all) : [],
      test: 'npm test',
      api, more,
    }),
    '.gitignore': 'node_modules/\n.env\n',
    'package.json': `${JSON.stringify({
      name: project.repo, version: '1.0.0', private: true, description: project.about, type: 'commonjs',
      ...(hasApp && { main: 'server.js' }),
      engines: { node: '>=22.9' },
      scripts: { ...(hasApp && { start: `${start} server.js` }), ...(tables.length && { setup: `${start} setup.js` }), test: `${asksTables ? start : 'node'} --test` },
      ...(packages.length && { dependencies: Object.fromEntries(packages.map(p => [p, VERSIONS[p]])) }),
      ...(forTests.length && { devDependencies: Object.fromEntries(forTests.map(p => [p, FOR_TESTS[p]])) }),
    }, null, 2)}\n`,
    ...own,
    ...all,
  }
}
