// What the services of a build are made of: a door that everybody comes in through, a way to
// say no, a database, and the end of each app.js.
import { either } from '../../language.js'
import { settingsFile } from './kafka.js'
import { file } from './parts.js'

/** A way to say no. Services share nothing, so each has its own. */
export const refusal = service => file(`${service}/Refusal.java ${service}/refusal.js`, `
/** Throw one of these to say no: new Refusal(HttpStatus.NOT_FOUND, "There's no ticket 7"). */
class Refusal extends RuntimeException {
  final HttpStatus status;

  Refusal(HttpStatus status, String message) {
    super(message);
    this.status = status;
  }
}

/** Turns each Refusal into an answer that the web page can read. */
@RestControllerAdvice
class Refusals {
  @ExceptionHandler(Refusal.class)
  ResponseEntity<Map<String, String>> refused(Refusal refusal) {
    return ResponseEntity.status(refusal.status).body(Map.of("error", refusal.getMessage()));
  }
}
`, `
/** Throw one of these to say no: new Refusal(404, 'There’s no ticket 7'). */
class Refusal extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Turns each Refusal into an answer that the web page can read. */
function refusals(err, req, res, next) {
  if (!(err instanceof Refusal)) return next(err)
  res.status(err.status).json({ error: err.message })
}

module.exports = { Refusal, refusals }
`)
/** A database, and all or nothing. Services share nothing, so each has its own. */
export const database = service => either(undefined, { name: `${service}/db.js`, code: `const fs = require('node:fs')
const path = require('node:path')
const { Pool } = require('pg')

const db = new Pool({ connectionString: process.env.DATABASE_URL })

/** Creates the tables, if they aren’t there yet. */
const prepare = () => db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))

/** Does all of it or nothing: transaction(async one => { await one.query('…'); await one.query('…') }) */
async function transaction(work) {
  const one = await db.connect()
  try {
    await one.query('BEGIN')
    const answer = await work(one)
    await one.query('COMMIT')
    return answer
  } catch (error) {
    await one.query('ROLLBACK')
    throw error
  } finally {
    one.release()
  }
}

module.exports = { db, prepare, transaction }
` })

/** The end of every app.js: it starts everything, and then takes requests. */
export const start = (port, steps) => `/** Starts everything this service needs, and then takes requests. */
async function start() {
${steps}  return new Promise(done => {
    const server = app.listen(process.env.PORT ?? ${port}, () => done(server))
  })
}
if (require.main === module) start()

module.exports = { start }
`

/** The service in front of all others. `ports` says who is behind it, and where at home. */
export function doorFiles(ports, example) {
  const names = Object.keys(ports)
  return [
    either({ name: 'door/Door.java', code: `/** The only way in. ${example}, and so on. */
@RestController
class Door {
  private final Map<String, String> addresses;
  private final RestClient http;

  Door(${names.map(n => `@Value("\${${n}.url}") String ${n}`).join(', ')}) {
    addresses = Map.of(${names.map(n => `"${n}", ${n}`).join(', ')});
    var limits = new JdkClientHttpRequestFactory();
    limits.setReadTimeout(Duration.ofSeconds(3));
    http = RestClient.builder().requestFactory(limits).build();
  }

  @RequestMapping("/api/{service}/{*path}")
  ResponseEntity<String> pass(@PathVariable String service, @PathVariable String path, HttpServletRequest sent, @RequestBody(required = false) String body) {
    String address = addresses.get(service);
    if (address == null) return no(HttpStatus.NOT_FOUND, "There is nothing here");
    var call = http.method(HttpMethod.valueOf(sent.getMethod())).uri(address + path);
    if (body != null) call = call.contentType(MediaType.APPLICATION_JSON).body(body);
    try {
      return call.exchange((request, answer) -> ResponseEntity.status(answer.getStatusCode()).contentType(MediaType.APPLICATION_JSON).body(answer.bodyTo(String.class)));
    } catch (ResourceAccessException e) {
      return no(HttpStatus.SERVICE_UNAVAILABLE, "The service “" + service + "” doesn't answer. Try again in a moment.");
    }
  }

  private ResponseEntity<String> no(HttpStatus status, String why) {
    return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body("{\\"error\\": \\"" + why + "\\"}");
  }
}
` }, { name: 'door/app.js', code: `const express = require('express')
const path = require('node:path')

const app = express()
app.use(express.static(path.join(__dirname, 'public')))
app.use(express.text({ type: 'application/json' }))

/** The only way in. ${example}, and so on. */
const addresses = {
${names.map(n => `  ${n}: process.env.${n.toUpperCase()}_URL ?? 'http://localhost:${ports[n]}',\n`).join('')}}

app.all('/api/:service/*path', async (req, res) => {
  const { service, path } = req.params
  const address = addresses[service]
  if (!address) return res.status(404).json({ error: 'There is nothing here' })
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req.body
  try {
    const answer = await fetch(\`\${address}/\${path.map(encodeURIComponent).join('/')}\`, { method: req.method, headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(3000) })
    res.status(answer.status).type('json').send(await answer.text())
  } catch {
    res.status(503).json({ error: \`The service “\${service}” doesn’t answer. Try again in a moment.\` })
  }
})

${start(8080, '')}` }),
    settingsFile('door', ports),
  ]
}
