// A real server with a number of places: whoever comes later waits in line. Each piece of work takes
// a random time around its average, and may need another machine afterwards.
//   node machine.mjs <places> <ms> [address of the next machine]
import { Agent, createServer, get } from 'node:http'

const [places, ms, next] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]]
const agent = new Agent({ keepAlive: true })
const line = []
let busy = 0
const took = { count: 0, ms: 0 } // The clock isn't exact, so this is what the work really took.
const work = job => {
  busy++
  const from = performance.now()
  setTimeout(() => { took.count++; took.ms += performance.now() - from; busy--; if (line.length) work(line.shift()); job() }, Math.round(-Math.log(1 - Math.random()) * ms))
}
process.on('message', () => process.send(took))
createServer((request, response) => {
  const answer = () => {
    if (!next) return response.end('done')
    get(next, { agent }, r => { r.resume(); r.on('end', () => response.end('done')) }).on('error', () => { response.statusCode = 503; response.end() })
  }
  if (busy < places) work(answer); else line.push(answer)
}).listen(0, '127.0.0.1', function () { process.send(this.address().port) })
