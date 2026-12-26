// Talks to the real MongoDB: in the language of the shell, and through the driver.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parser } from '@lezer/javascript'
import { startMongo } from '../mongodb.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
export function install() { if (!existsSync(join(here, 'node_modules/mongodb'))) spawnSync('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund'], { cwd: here, stdio: 'inherit' }) }

/** The shell gives back the value of the last line. In a file, it has to be kept by hand. */
export function keepLast(code) {
  let last = parser.parse(code).topNode.lastChild
  while (last && /Comment/.test(last.name)) last = last.prevSibling
  if (last?.name !== 'ExpressionStatement') return code
  const text = code.slice(last.from, last.to).replace(/;\s*$/, '')
  // A cursor has to be read right here: in another file, it comes out empty.
  return `${code.slice(0, last.from)}{ const __r = (${text}\n); globalThis.__result = __r && typeof __r.toArray === 'function' ? __r.toArray() : __r }${code.slice(last.to)}`
}

/** ObjectIds are new every time, so only that there is one is compared. */
export const OID = /^[0-9a-f]{24}$/
export function plain(v) {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') return OID.test(v) ? '(an ObjectId)' : v
  if (typeof v !== 'object') return typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v
  if (v instanceof Date) return Number.isNaN(+v) ? '(no date)' : v.toISOString()
  if ('$oid' in v) return '(an ObjectId)'
  if ('$date' in v) return new Date(v.$date.$numberLong ? Number(v.$date.$numberLong) : v.$date).toISOString()
  if ('$numberLong' in v || '$numberInt' in v || '$numberDouble' in v) return Number(Object.values(v)[0])
  if (v._bsontype === 'ObjectId') return '(an ObjectId)'
  if (Array.isArray(v)) return v.map(plain)
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, plain(x)]))
}

export async function openReal() {
  install()
  const server = await startMongo()
  const need = createRequire(join(here, 'package.json'))
  const { MongoClient, ObjectId } = need('mongodb')
  const client = await new MongoClient(server.url('app'), { monitorCommands: true }).connect()
  const orders = mkdtempSync(join(tmpdir(), 'codesage-shell-'))
  let shell = null
  let said = ''
  let n = 0
  async function reset(name, data) {
    const db = client.db(name)
    await db.dropDatabase()
    for (const [collection, docs] of Object.entries(data)) if (docs.length) await db.collection(collection).insertMany(docs.map(d => ({ ...d })), { ignoreUndefined: true }); else await db.createCollection(collection)
    return db
  }
  return {
    client, ObjectId, driver: need('mongodb'), reset, url: server.url,
    /** Runs code in mongosh, on the database "app". */
    async run(code) {
      if (!shell) {
        mkdirSync(join(orders, 'home'))
        shell = spawn(process.execPath, [join(here, 'node_modules/mongosh/bin/mongosh.js'), server.url('app'), '--quiet', '--norc', '--file', join(here, 'shell.js')], { env: { ...process.env, ORDERS: orders, HOME: join(orders, 'home') } })
        for (const s of [shell.stdout, shell.stderr]) s.on('data', d => { said += d })
      }
      const file = join(orders, `${n}.js`)
      writeFileSync(file, keepLast(code))
      writeFileSync(`${file}.ready`, '')
      const answer = join(orders, `${n++}.json`)
      for (let i = 0; !existsSync(answer); i++) { if (i > 6000 || shell.exitCode !== null) throw new Error(`mongosh gave no answer. ${said.slice(-600)}`); await new Promise(r => setTimeout(r, 3)) }
      const out = JSON.parse(readFileSync(answer, 'utf8'))
      if (out.error !== undefined) throw Object.assign(new Error(out.error), { code: out.code })
      return out.nothing ? undefined : out.value
    },
    async stop() { writeFileSync(join(orders, 'stop'), ''); if (shell && shell.exitCode === null) { const gone = new Promise(r => shell.once('exit', r)); shell.kill(); await gone } await client.close(); await server.stop(); rmSync(orders, { recursive: true, force: true }) },
  }
}
