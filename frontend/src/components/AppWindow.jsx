import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { framed, openWindow } from '../engine/window.js'
import { pin, Spots } from './fault.js'
import { Logs, Problem } from './Output.jsx'
import Switches from './services/Switches.jsx'
import Talk from './services/Talk.jsx'

const PORTS = { spring: 8080, node: 3000 }
const LINES = 40 // of what the app printed
const SAME_CLICK = 500 // Requests that follow this quickly, in milliseconds, belong to the same click.

/**
 * Puts one more request to what the last click made them say. A page that only looks again, by itself,
 * doesn’t push a click away. What the services did meanwhile, because of a timer, does.
 */
function told(all, request, meanwhile, fresh) {
  if (meanwhile.length) return [{ talk: meanwhile }, request]
  if (request.looks && all.some(s => !s.looks)) return all
  return fresh ? [request] : [...all, request]
}

/**
 * The finished web page, run by the learner's code. The app keeps running until it's
 * started again. That happens by itself when somebody comes back to it with new code.
 */
export default function AppWindow({ build, files, loses, active }) {
  const frame = useRef(null)
  const [app, setApp] = useState(null) // { number, files, link, state: 'starting' | 'open' | 'broken', error }
  const [logs, setLogs] = useState([])
  const [lost, setLost] = useState(false)
  const count = useRef(0)
  const services = build.services
  const [said, setSaid] = useState([]) // { looks, talk } for each request of the last click
  const click = useRef({ open: 0, ended: 0 })
  const light = useRef()
  const spots = use(Spots)
  useEffect(() => { light.current = spots?.light })
  const lit = useRef(new Set()) // A page that keeps asking lights each line up only once.
  /** The line that an error in the running app leads to, lit up in the editor. `ran` is the code that it runs. */
  const point = useCallback((spot, ran) => {
    const at = spot && pin(spot, ran)
    if (!at) return undefined
    const key = `${at.file} ${at.line}`
    if (!lit.current.has(key)) light.current?.(at)
    lit.current.add(key)
    return at
  }, [])

  const start = useCallback(async () => {
    const number = ++count.current
    const mine = change => setApp(a => (a?.number === number ? { ...a, ...change } : a))
    const link = openWindow(build.kind, build.id, files, () => { if (count.current === number) setLost(true) })
    setApp({ number, files, link, state: 'starting' })
    setLogs([])
    setLost(false)
    setSaid([])
    lit.current.clear()
    try {
      const { ok, error, states } = await link.ready
      mine(ok ? { state: 'open', states } : { state: 'broken', error: { ...error, spot: point(error?.spot, files) } })
    } catch (e) {
      mine({ state: 'broken', error: { message: e.message } })
    }
  }, [build, files, point])

  const old = app && app.files !== files
  const wanted = active && (!app || old)
  const seen = useRef(false)
  useEffect(() => {
    if (wanted && !seen.current) start()
    seen.current = active
  }, [active, wanted, start])

  useEffect(() => {
    const answer = async ({ source, data }) => {
      if (!frame.current || source !== frame.current.contentWindow || data?.type !== 'ask') return // Only our own page gets an answer.
      const print = lines => { if (lines?.length) setLogs(all => [...all, ...lines].slice(-LINES)) }
      const now = click.current
      // Some pages keep looking by themselves. That's not a click, and it doesn't make the next one part of the last.
      const byItself = Boolean(data.line || data.left) || build.looks?.test(`${data.method} ${data.url}`)
      const fresh = byItself || (!now.open++ && performance.now() - now.ended > SAME_CLICK)
      try {
        const { status, headers, text, line, events, open, thrown, spot, logs: printed = [], talk: words, meanwhile = [], states } = await app.link.ask(data)
        if (states && (words.length || meanwhile.length || !data.line)) { setSaid(all => told(all, { looks: byItself ?? data.method === 'GET', talk: words }, meanwhile, fresh)); setApp(a => (a.number === app.number ? { ...a, states } : a)) }
        print([...printed, ...(thrown ? [{ level: 'error', text: thrown, spot: point(spot, app.files) }] : [])])
        source.postMessage({ type: 'answer', id: data.id, status, headers, text, line, events, open }, '*')
      } catch (e) {
        print([{ level: 'error', text: `${data.method} ${data.url}: ${e.message}` }])
        source.postMessage({ type: 'answer', id: data.id, failed: e.message }, '*')
      } finally {
        if (!byItself) { now.open--; now.ended = performance.now() }
      }
    }
    addEventListener('message', answer)
    return () => removeEventListener('message', answer)
  }, [app, build, point])

  // A page that has done something looks at everything again. That isn’t what the click was about.
  const talk = useMemo(() => { const acts = said.filter(s => !s.looks); return (acts.length ? acts : said).flatMap(s => s.talk) }, [said])

  const flip = async (service, state) => {
    setApp(a => ({ ...a, states: { ...a.states, [service]: state } })) // At once. The engine says it again.
    try {
      const { talk: words, states, logs: printed, thrown, spot } = await app.link.flip({ service, state })
      setSaid([{ talk: words }])
      click.current.ended = performance.now() // What the page asks now still belongs to the switch.
      frame.current?.contentWindow.postMessage({ type: 'look' }, '*')
      setApp(a => (a.number === app.number ? { ...a, states } : a))
      setLogs(all => [...all, ...printed, ...(thrown ? [{ level: 'error', text: thrown, spot: point(spot, app.files) }] : [])].slice(-LINES))
    } catch (e) {
      setLogs(all => [...all, { level: 'error', text: e.message }].slice(-LINES))
    }
  }

  return (
    <div className="window" data-services={services ? true : undefined}>
      <div className="window-bar">
        {services && app?.state === 'open' && app.states ? <Switches states={app.states} loses={loses} onFlip={flip} /> : <span className="window-address">localhost:{services ? 8080 : PORTS[build.kind]}</span>}
        <button className={`btn ${old ? 'btn-main' : 'btn-quiet'}`} onClick={start} disabled={app?.state === 'starting'}>{old ? 'Start with your new code' : 'Start again'}</button>
      </div>
      {app?.state === 'broken' ? <div className="window-broken"><p>Your app doesn’t start yet. Here’s why.</p><Problem error={app.error} /></div>
        : app?.state === 'open' ? <iframe key={app.number} ref={frame} title={`${build.name}, run by your code`} sandbox="allow-scripts allow-forms" srcDoc={framed(build.page)} />
        : <p className="window-wait">Starting your app…</p>}
      {services && app?.state === 'open' && (
        <div className="window-talk" tabIndex={0} role="region" aria-label="What the last click made them say">
          {talk.length ? <Talk talk={talk} services={services} states={app.states} /> : <p className="stage-empty">Click something in the page, and you see here who asks whom.</p>}
        </div>
      )}
      <div role="status">{lost && app?.state === 'open' && <p className="window-lost">Your app had to start again, so it has forgotten everything.</p>}</div>
      <Logs logs={logs} as="h2" />
    </div>
  )
}
