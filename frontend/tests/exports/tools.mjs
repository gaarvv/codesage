// How to test the projects of each course, and how to read what the tool says.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { startPostgres } from '../postgres.mjs'

let postgres
export const stopTools = () => postgres?.stop()

/** Runs a command to its end. */
export const run = (command, folder, env = {}) => new Promise(done => {
  const child = spawn('sh', ['-c', command], { cwd: folder, env: { ...process.env, CI: '1', ...env } })
  let said = ''
  child.stdout.on('data', d => { said += d })
  child.stderr.on('data', d => { said += d })
  child.on('close', code => done({ ok: code === 0, said }))
})
const must = (ok, what) => { if (!ok) throw new Error(what) }

/** Follows the README of a Node.js project: creates the tables, starts it, asks it something, stops it. */
async function startNode(folder, id, port) {
  if (!existsSync(join(folder, 'server.js'))) return 'no server yet'
  const env = { PORT: String(port) }
  if (existsSync(join(folder, 'schema.sql'))) {
    postgres ??= startPostgres()
    const name = id.replace('-', '_')
    const made = await run(`psql "${postgres.url('postgres')}" -c "CREATE DATABASE ${name}"`, folder)
    must(made.ok, made.said)
    env.DATABASE_URL = postgres.url(name)
    const first = await run('npm run -s setup', folder, env)
    must(first.ok && /ready/.test(first.said), `npm run setup: ${first.said}`)
    const second = await run('npm run -s setup', folder, env)
    must(!second.ok && /already/.test(second.said), `The second npm run setup should refuse: ${second.said}`)
    const again = await run('npm run -s setup -- --reset', folder, env)
    must(again.ok, `npm run setup -- --reset: ${again.said}`)
  }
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

export const TOOLS = {
  spring: { test: 'mvn -B -ntp test', count: said => /Tests run: (\d+), Failures: 0, Errors: 0, Skipped: 0\s*$/m.exec(said.split('Results:')[1] ?? '')?.[0].trim() },
  node: { test: 'npm install --silent --no-audit --no-fund && npm test', count: said => /^# fail 0$|^ℹ fail 0$/m.test(said) && `${/^(?:#|ℹ) pass (\d+)$/m.exec(said)?.[1]} tests`, live: startNode },
}
