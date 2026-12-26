// A real Postgres in a temporary folder, for the checks that compare with it.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export function startPostgres() {
  const versions = existsSync('/usr/lib/postgresql') ? readdirSync('/usr/lib/postgresql').sort((a, b) => b - a) : []
  const bin = versions.length ? `/usr/lib/postgresql/${versions[0]}/bin/` : ''
  const data = mkdtempSync(join(tmpdir(), 'codesage-pg-'))
  const port = 5500 + Math.floor(Math.random() * 400)
  // Postgres refuses to run as root, so then it runs as the user that came with it.
  const root = process.getuid?.() === 0
  const as = (...command) => { const r = root ? spawnSync('su', ['postgres', '-s', '/bin/sh', '-c', command.map(c => `'${c}'`).join(' ')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) : spawnSync(command[0], command.slice(1), { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${command.join(' ')}\n${r.stdout}${r.stderr}`) }
  if (root) spawnSync('chown', ['postgres', data])
  as(`${bin}initdb`, '-D', `${data}/db`, '-U', 'postgres', '-A', 'trust', '--no-sync')
  as(`${bin}pg_ctl`, '-D', `${data}/db`, '-o', `-p ${port} -k ${data} -c fsync=off`, '-l', `${data}/log`, '-w', 'start')
  return { url: name => `postgres://postgres@127.0.0.1:${port}/${name}`, stop() { as(`${bin}pg_ctl`, '-D', `${data}/db`, '-m', 'immediate', 'stop'); rmSync(data, { recursive: true, force: true }) } }
}
