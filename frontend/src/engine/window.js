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
    if (data.failed) return job.reject(new Error(data.failed))
    try { job.resolve(new Response([204, 304].includes(data.status) ? null : data.text, { status: data.status, headers: data.headers })) } catch (error) { job.reject(error) }
  })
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
