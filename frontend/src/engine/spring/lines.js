// An open line to the browser: SseEmitter. The answer begins, and goes on for as long as both sides want.
// How it behaves was measured with a real Spring Boot: see LINES in tests/spring-boot/line-probes.mjs.
import { Native } from '../java/values.js'

export const LINE_TYPES = ['SseEmitter', 'SseEventBuilder']

const COMMIT = 'ServletResponse failed to flushBuffer: java.io.IOException: Broken pipe'

/**
 * @param world   its clock and its agenda
 * @param json    writes a value of the learner's as JSON
 * @param setting a setting, or undefined
 */
export function installLines(rt, { world, name, json, setting }) {
  const open = new Set()
  const written = v => (typeof v === 'string' ? v : json(v))
  const inLines = (field, text) => text.split('\n').map(l => `${field}${l}\n`).join('')
  const call = (list, ...args) => { for (const f of list) rt.fn(f)(...args) }

  rt.extraConstruct.SseEmitter = (timeout = null) => new Native('SseEmitter', { timeout, text: '', line: null, over: false, broken: false, error: null, ends: [], fails: [], lates: [], show: () => 'SseEmitter' })
  rt.extraStatics.SseEmitter = { event: () => new Native('SseEventBuilder', { text: '', show: () => 'SseEventBuilder' }) }
  const part = write => (b, ...args) => { b.text += write(...args); return b }
  rt.extraMethods.SseEventBuilder = {
    id: part(id => `id:${id}\n`), name: part(n => `event:${n}\n`), reconnectTime: part(ms => `retry:${ms}\n`), comment: part(c => inLines(':', String(c))),
    data: part(v => inLines('data: ', written(v))),
  }

  /** The line is over, for whatever reason. Whoever wanted to know about it hears of it a moment later. */
  function over(e, { error } = {}) {
    const { line } = e
    if (e.timer) world.drop(e.timer)
    e.over = true
    if (!line || line.told) return
    line.told = true
    open.delete(e)
    world.at(rt.now(), () => {
      if (error) call(e.fails, error)
      call(e.ends)
      line.after.splice(0).forEach(f => f())
    }, name)
  }
  const finish = e => { if (e.broken || e.over) return; if (e.line) e.line.open = false; over(e) }
  function send(e, what) {
    const text = what instanceof Native && what.type === 'SseEventBuilder' ? what.text : inLines('data: ', written(what))
    if (e.over) rt.raise('IllegalStateException', `ResponseBodyEmitter has already completed${e.error ? ` with error: ${rt.fullName(e.error)}${rt.messageOf(e.error) === null ? '' : `: ${rt.messageOf(e.error)}`}` : ''}`, 'Whoever is through must leave the list: line.onCompletion(() -> lines.remove(line)).')
    const { line } = e
    // The first thing that's sent to somebody who has left still seems to go through. Only after it, the network says no.
    if (line?.left === 1) { line.left = 2; return }
    if (line?.left) {
      const error = rt.makeException('AsyncRequestNotUsableException', COMMIT, { hint: 'This person has gone. That’s nothing bad, so catch the IOException, and go on with the others.' })
      e.broken = true
      over(e, { error })
      rt.throwObject(error, rt.line)
    }
    e.text += `${text}\n`
    if (line) line.text = e.text
  }
  rt.extraMethods.SseEmitter = {
    send, complete: finish,
    completeWithError: (e, error) => { if (e.broken || e.over) return; e.error = error; finish(e) },
    onCompletion: (e, f) => { e.ends.push(f) }, onTimeout: (e, f) => { e.lates.push(f) }, onError: (e, f) => { e.fails.push(f) },
    getTimeout: e => e.timeout,
  }

  /** A method has given back this SseEmitter. What follows is what the browser gets. */
  function begin(e, { status, headers }) {
    if (e.over && e.error && !e.text) rt.throwObject(e.error, rt.line)
    const line = e.line = { text: e.text, open: !e.over, left: 0, after: [], told: false, leave() { if (line.open) { line.open = false; line.left = 1 } } }
    if (e.over) over(e)
    else {
      open.add(e)
      const patience = e.timeout ?? Number(setting('spring.mvc.async.request-timeout') ?? 30_000)
      if (patience > 0) e.timer = world.at(rt.now() + patience, () => { line.open = false; call(e.lates); if (!e.over) over(e) }, name)
    }
    return { status, headers: { 'content-type': 'text/event-stream', ...headers }, body: line.text || undefined, line }
  }
  const busy = () => [...open].filter(e => e.line.open)
  return {
    begin,
    /** An app that stops politely waits until nobody is in the middle of an answer any more, and an open line is one. */
    close() {
      if (busy().length && setting('server.shutdown') !== 'immediate') {
        const patience = setting('spring.lifecycle.timeout-per-shutdown-phase')
        rt.log('log', 'Commencing graceful shutdown. Waiting for active requests to complete')
        rt.pass(patience ? Number(/^\d+/.exec(patience)[0]) * (/ms$/.test(patience) ? 1 : 1000) : 30_000)
        if (busy().length) rt.log('log', 'Graceful shutdown aborted with one or more requests still active')
      }
      for (const e of open) { e.line.open = false; e.over = true }
      open.clear()
    },
  }
}
