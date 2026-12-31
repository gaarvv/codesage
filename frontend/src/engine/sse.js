// Server-sent events: an answer that doesn't end, in lines of text. This is what a browser makes of them,
// and what a check gets to see of a line that somebody keeps open.

/** Spring sends nothing at all, not even the status, before there's something to say. */
export const SILENT = 'Nothing arrives, not even a status. The browser can’t tell if the line is open. Send something at once, before you return the SseEmitter.'

/** What has been sent so far, event by event. Nobody hears of one that isn't finished with an empty line. */
export function eventsIn(text) {
  return text.replace(/\r\n?/g, '\n').split('\n\n').slice(0, -1).map(block => {
    const event = {}
    const data = []
    for (const line of block.split('\n')) {
      const [, field, value] = /^([^:]*)(?::[ ]?(.*))?$/s.exec(line)
      if (field === 'data') data.push(value ?? '')
      else if (field === '') event.comment = value ?? ''
      else event[field] = value ?? ''
    }
    if (data.length) { const whole = data.join('\n'); try { event.data = JSON.parse(whole) } catch { event.data = whole } }
    return event
  })
}

const short = (text, most = 160) => (text.length > most ? `${text.slice(0, most - 2)} …` : text)
/** Events in words: ride 7 {"state":"DRIVING"}, still here */
const inWords = events => (events.length ? events.map(e => ('data' in e || e.event ? [e.event, e.id && `(${e.id})`, 'data' in e && JSON.stringify(e.data)].filter(Boolean).join(' ') : e.comment !== undefined ? `a comment: ${e.comment || 'nothing'}` : `retry after ${e.retry} ms`)).join(', then ') : 'nothing')

/** `t.listen` for a check. `ask` sends the request, and gives back a reply that has a `line` if the answer goes on. */
export const listener = (ask, trace, calm) => async (url, { headers = {} } = {}) => {
  const { line, status, headers: own } = await ask('GET', url, { headers: { accept: 'text/event-stream', ...headers } })
  if (!line) return lineTo({ status, headers: own, text: '', open: false, leave() {} })
  if (line.open && !line.text) throw new Error(SILENT)
  let seen = 0
  const it = lineTo(Object.assign(line, { status, headers: own }), { calm, said: events => { trace.push({ call: `what came over ${url}${seen ? ', from the beginning' : ''}`, gave: short(inWords(events)) }); seen = events.length } })
  return { ...it, leave() { trace.push({ call: `the one at ${url} closes the page` }); return it.leave() } }
}

/** What a page beside the editor keeps open. Each line has a number, and the page asks again and again for what's new. */
export function keepLines() {
  const lines = new Map()
  let last = 0
  const news = (id, l) => { const all = eventsIn(l.line.text); const fresh = all.slice(l.seen); l.seen = all.length; if (!l.line.open) lines.delete(id); return { line: id, events: fresh, open: l.line.open } }
  return {
    keep(line) { const l = { line, seen: 0 }; lines.set(++last, l); return news(last, l) },
    look: id => (lines.has(id) ? news(id, lines.get(id)) : { line: id, events: [], open: false }),
    leave(id) { lines.get(id)?.line.leave(); lines.delete(id) },
  }
}

/**
 * What a check does with an open line.
 * @param line { status, headers, text, open, leave }
 * @param calm waits until everything that's on its way has arrived
 */
export const lineTo = (line, { calm = async () => {}, said = () => {} } = {}) => ({
  status: line.status, headers: line.headers,
  /** Every event so far: { event, id, data, retry, comment }, each only if it was sent. */
  async heard() { await calm(); const events = eventsIn(line.text); said(events); return events },
  async isOpen() { await calm(); return line.open },
  async leave() { line.leave(); await calm() },
})
