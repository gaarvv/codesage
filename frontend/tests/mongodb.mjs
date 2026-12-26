// A real MongoDB in a temporary folder, for the checks that compare with it.
// Needs its server program: `mongod` on the PATH, or its place in MONGOD.
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export async function startMongo() {
  const program = process.env.MONGOD || 'mongod'
  if (spawnSync(program, ['--version']).status !== 0) throw new Error('This check needs MongoDB’s server. Install it, or set MONGOD to where the program is: https://www.mongodb.com/try/download/community')
  const data = mkdtempSync(join(tmpdir(), 'codesage-mongo-'))
  const port = 27100 + Math.floor(Math.random() * 400)
  const log = join(data, 'log')
  const server = spawn(program, ['--dbpath', data, '--port', String(port), '--bind_ip', '127.0.0.1', '--logpath', log, '--wiredTigerCacheSizeGB', '0.25', '--nounixsocket'], { stdio: 'ignore' })
  const ready = () => { try { return /Waiting for connections/.test(readFileSync(log, 'utf8')) } catch { return false } }
  for (let i = 0; !ready(); i++) {
    if (server.exitCode !== null || i > 300) { rmSync(data, { recursive: true, force: true }); throw new Error('MongoDB did not start') }
    await new Promise(r => setTimeout(r, 50))
  }
  return {
    port, url: name => `mongodb://127.0.0.1:${port}/${name}`,
    async stop() { const gone = new Promise(r => server.once('exit', r)); server.kill('SIGKILL'); await gone; rmSync(data, { recursive: true, force: true }) },
  }
}
