// The finished web page beside the editor. It runs in a frame of its own, and its
// requests go to the learner's code, which keeps running in a worker.
import { askApp, flipApp, openApp } from './client.js'

// Stands in front of the page, and takes the place of fetch().
const BRIDGE = String.raw`(() => {
  const waiting = new Map()
  let last = 0
  addEventListener('message', ({ source, data }) => {
    // A service was switched on or off. For the page, that's like coming back to its tab after a while.
    if (source === parent && data && data.type === 'look') return document.dispatchEvent(new Event('visibilitychange'))
    const job = source === parent && data && data.type === 'answer' && waiting.get(data.id)
    if (!job) return
    waiting.delete(data.id)
    if (job.raw) return job.resolve(data)
    if (data.failed) return job.reject(new Error(data.failed))
    try { job.resolve(new Response([204, 304].includes(data.status) ? null : data.text, { status: data.status, headers: data.headers })) } catch (error) { job.reject(error) }
  })
  const ask = more => new Promise(resolve => { waiting.set(++last, { resolve, raw: true }); parent.postMessage({ type: 'ask', id: last, ...more }, '*') })
  // The browser's own EventSource can't reach the code either. This one asks a few times a second for what's new.
  window.EventSource = class extends EventTarget {
    constructor(url) { super(); Object.assign(this, { url: String(url), readyState: 0, pause: 3000, last: '', onopen: null, onmessage: null, onerror: null }); this.begin() }
    say(event) { this['on' + event.type] && this['on' + event.type](event); this.dispatchEvent(event) }
    lost(final) { if (this.readyState === 2) return; this.readyState = final ? 2 : 0; this.say(new Event('error')); if (!final) setTimeout(() => this.begin(), this.pause) }
    async begin() {
      if (this.readyState === 2) return
      const answer = await ask({ method: 'GET', url: this.url, headers: { accept: 'text/event-stream', ...(this.last && { 'last-event-id': this.last }) } })
      if (this.readyState === 2) return answer.line && ask({ left: answer.line })
      if (answer.failed || answer.status !== 200 || !answer.line) return this.lost(answer.status !== 502 && !answer.failed)
      this.line = answer.line
      this.readyState = 1
      this.say(new Event('open'))
      this.hear(answer)
    }
    async hear({ events = [], open, failed }) {
      for (const { event = 'message', id, data, retry } of events) {
        if (retry) this.pause = Number(retry)
        if (id !== undefined) this.last = id
        if (data !== undefined && this.readyState === 1) this.say(new MessageEvent(event, { data: typeof data === 'string' ? data : JSON.stringify(data), lastEventId: this.last }))
      }
      if (this.readyState !== 1) return
      if (!open || failed) return this.lost(false)
      setTimeout(async () => { if (this.readyState === 1) this.hear(await ask({ line: this.line })) }, 250)
    }
    close() { if (this.line && this.readyState === 1) ask({ left: this.line }); this.readyState = 2 }
  }
  window.EventSource.CONNECTING = 0; window.EventSource.OPEN = 1; window.EventSource.CLOSED = 2
  window.fetch = (target, { method = 'GET', headers, body } = {}) => new Promise((resolve, reject) => {
    waiting.set(++last, { resolve, reject })
    parent.postMessage({ type: 'ask', id: last, method: method.toUpperCase(), url: String(target), headers: Object.fromEntries(new Headers(headers)), body: body == null ? undefined : String(body) }, '*')
  })
})()`

export const framed = page => page.replace('<head>', () => `<head>\n<script>${BRIDGE}</script>`)

/**
 * One open app. If its engine had to start again, because a check had an endless loop,
 * the app is opened anew and has forgotten everything. `onLost` hears about that.
 */
export function openWindow(kind, id, files, onLost) {
  let opening = openApp(kind, id, files)
  const sure = work => async what => {
    const mine = opening
    await mine
    const answer = await work(kind, what)
    if (!answer.gone) return answer
    if (opening === mine) { opening = openApp(kind, id, files); onLost() } // The first to notice opens it for everybody.
    await opening
    return work(kind, what)
  }
  return {
    /** Resolves to { ok } or { ok: false, error }. Several services also give their { states }. */
    ready: opening,
    ask: sure(askApp),
    flip: sure(flipApp),
  }
}
