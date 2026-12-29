// Starts a project of several services with Docker, as its README says, and switches some of them off.
import { run } from './tools.mjs'

const must = (ok, what) => { if (!ok) throw new Error(what) }
const pause = ms => new Promise(done => setTimeout(done, ms))

let last = Promise.resolve()
/** One after the other, as they all want the same port. */
export const startCompose = (...all) => (last = last.catch(() => {}).then(() => start(...all)))

/** @param live what to ask: [line, body, status, part of the answer], or ['stop kitchen'] and ['start kitchen'], or ['sh kitchen/clean.sh'] for a script of the project */
async function start(folder, id, live) {
  const compose = command => run(`docker compose -p codesage-${id} ${command}`, folder)
  const ask = async (method, url, body) => {
    const answer = await fetch(`http://localhost:8080${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
    return { status: answer.status, text: await answer.text() }
  }
  /** News needs a moment to get round, so whoever only looks may look again. */
  const answers = async (line, body, status, part) => {
    const [method, url] = line.split(' ')
    const until = Date.now() + (method === 'GET' ? 40_000 : 0)
    let answer
    do {
      answer = await ask(method, url, body).catch(e => ({ status: 0, text: e.message }))
      if (answer.status === status && answer.text.includes(part)) return
      await pause(300)
    } while (Date.now() < until)
    throw new Error(`${line} should answer ${status} with ${part}: ${answer.status} ${answer.text.slice(0, 500)}`)
  }
  const times = []
  const timed = async (what, work) => { const start = Date.now(); const out = await work(); times.push(`${what} ${((Date.now() - start) / 1000).toFixed(1)} s`); return out }
  try {
    const up = await timed('up', () => compose('up -d --build --wait'))
    must(up.ok, `docker compose up: ${up.said.slice(-3000)}`)
    await timed('page', () => answers('GET /', undefined, 200, '</html>'))
    for (const [line, ...rest] of live) {
      if (!/^(stop|start|sh) /.test(line)) { await timed(line, () => answers(line, ...rest)); continue }
      const done = await timed(line, () => (line.startsWith('sh ') ? run(`COMPOSE_PROJECT_NAME=codesage-${id} ${line}`, folder) : compose(line)))
      must(done.ok, `${line}: ${done.said}`)
    }
    if (process.env.TIMES) console.log(times.join('\n'))
    return `started with Docker, and answered ${live.length} requests and switches`
  } catch (e) {
    const { said } = await compose('logs --no-color --tail 40')
    throw new Error(`${e.message}\n${times.join('\n')}\n${said.slice(-3000)}`, { cause: e })
  } finally {
    if (!process.env.STAY) await compose('down -v --remove-orphans')
  }
}
