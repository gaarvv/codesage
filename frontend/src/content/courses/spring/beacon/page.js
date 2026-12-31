// The page of Beacon: a lighthouse at night, with one ship for each app. After every round, the beam goes over all of
// them. Below lie the keeper's papers: two curves, the bell, and a field for questions.
import { page } from '../../design/page.js'

export default page({
  title: 'Beacon',
  style: String.raw`
:root { --main: #1c4e80; --ground: #e9eef2; --ink: #16222e; --dim: #4a5a69; --line: #cbd5dd; --alert: #b3211b; --wait: #8a5a00; }
body { color: var(--ink); font-family: 'Avenir Next', Avenir, 'Segoe UI', 'Helvetica Neue', system-ui, sans-serif; }
main { max-width: 70rem; padding: 0 0 2rem; }
h1, h2, legend, .name { font-family: Rockwell, 'Rockwell Nova', 'Roboto Slab', 'DejaVu Serif', 'Sitka Small', Georgia, serif; font-weight: 600; }
h1 { font-size: 2.3rem; color: #fff; }
h2 { margin: 0; font-size: 1.15rem; line-height: 1.3; }
p { margin: 0; }
button:hover:not(:disabled) { background: #143b61; }
button.quiet:hover:not(:disabled) { background: #dfe9f2; }
[hidden] { display: none !important; }
.dim { color: var(--dim); }

/* The night. The tower stands on the left, and the ships lie in a row on the right. */
.night { position: relative; overflow: hidden; height: 17rem; background: linear-gradient(#0f1c36 0, #1f3a5f 58%, #41658a 66%, #1b3d59 66.2%, #12293f 100%); }
.stars { position: absolute; inset: 0 0 45%; background-image: radial-gradient(#fff 1px, transparent 1.6px), radial-gradient(#b9cbe0 1px, transparent 1.5px), radial-gradient(#fff .8px, transparent 1.3px); background-size: 173px 97px, 109px 131px, 241px 71px; background-position: 20px 10px, 70px 44px, 130px 60px; opacity: .8; }
.night header { position: absolute; z-index: 4; left: 11rem; top: 1rem; right: 1.25rem; color: #dbe6f0; }
.tower { position: absolute; z-index: 3; left: 0; bottom: 0; height: 100%; width: 10rem; }
.tower svg { position: absolute; left: 0; bottom: 0; width: 10rem; height: 16.25rem; }
#lamp { fill: #6d7a88; transition: fill .3s; }
.lit #lamp { fill: #ffe08a; }
.beam { position: absolute; z-index: 1; width: 80rem; height: 13rem; margin-top: -6.5rem; transform-origin: 0 50%; background: linear-gradient(90deg, rgba(255, 233, 160, .85), rgba(255, 233, 160, .28) 45%, rgba(255, 233, 160, 0)); clip-path: polygon(0 49%, 100% 0, 100% 100%, 0 51%); opacity: 0; }
.fleet { position: absolute; z-index: 2; left: 10rem; right: 0; bottom: 2.1rem; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
.ship { position: relative; height: 7rem; }
.ship svg { position: absolute; left: 50%; bottom: 0; width: 9.5rem; height: 6.4rem; margin-left: -4.75rem; overflow: visible; transition: transform 1.4s ease-in; }
.ship .window { fill: #ffd878; }
.ship .smoke, .ship .flag { display: none; }
.ship.failing .smoke { display: block; }
.ship.waiting .flag, .ship.ringing .flag { display: block; fill: #f2b233; }
.ship.ringing .flag { fill: #ff5a4e; }
.ship.slow svg { transform: translateY(.75rem); }
.ship.gone svg { transform: translateY(2.8rem) rotate(-22deg); }
.ship.gone .window { fill: #1a2431; }
.ship.unknown { opacity: .45; }
.water { position: absolute; z-index: 3; left: 0; right: 0; bottom: 0; height: 2.6rem; background: linear-gradient(#24506f, #12293f); -webkit-mask: radial-gradient(circle at 50% -.35rem, transparent .75rem, #000 .8rem) 0 0 / 1.6rem 100%; mask: radial-gradient(circle at 50% -.35rem, transparent .75rem, #000 .8rem) 0 0 / 1.6rem 100%; }

/* One panel under each ship. */
.panels { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; margin-left: 10rem; background: #fff; }
.under { position: relative; background: #fff; border-bottom: 1px solid var(--line); }
#keeper { position: absolute; left: 1rem; top: .9rem; width: 8.4rem; font-size: .92rem; line-height: 1.4; }
.panel { padding: .8rem 1rem 1rem; border-left: 1px solid var(--line); }
.name { display: flex; align-items: center; gap: .45rem; font-size: 1.1rem; }
.name i, .key { flex: none; width: .8rem; height: .8rem; border-radius: .2rem; background: var(--own); }
.state { min-height: 2.9rem; margin: .15rem 0 .5rem; }
.state.ringing { color: var(--alert); font-weight: 600; }
.state.waiting { color: var(--wait); font-weight: 600; }
fieldset { margin: 0; padding: 0; border: 0; }
legend { padding: 0; }
.panel label { display: inline-flex; align-items: center; gap: .35rem; min-height: 1.75rem; margin-right: .8rem; cursor: pointer; }
.panel input { width: 1.05rem; height: 1.05rem; margin: 0; accent-color: var(--main); }
.panel button { margin-top: .5rem; padding: .35rem .7rem; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.papers { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem 1rem 0; }
.paper { min-width: 0; padding: .95rem 1.1rem 1.1rem; background: #fff; border: 1px solid var(--line); }
.wide { grid-column: 1 / -1; }
.chart { position: relative; height: 11rem; margin-top: .5rem; }
.chart svg { display: block; width: 100%; height: 100%; overflow: visible; }
.chart text { font-size: 12px; fill: var(--dim); font-variant-numeric: tabular-nums; }
.chart .who { fill: var(--ink); font-size: 13px; }
.grid { stroke: #e1e7ec; stroke-width: 1; }
.curve { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.empty { display: grid; place-content: center; height: 100%; padding: 0 1rem; color: var(--dim); text-align: center; }
.tip { position: absolute; z-index: 5; top: .2rem; padding: .35rem .6rem; border: 1px solid #aab7c2; background: #fff; font-size: .88rem; font-variant-numeric: tabular-nums; pointer-events: none; white-space: nowrap; }
.tip div { display: flex; align-items: center; gap: .4rem; }
.tip strong { margin-left: auto; padding-left: .8rem; }
summary { cursor: pointer; color: var(--main); font-weight: 600; }

ul { margin: .5rem 0 0; padding: 0; list-style: none; }
li { padding: .45rem 0; border-top: 1px solid var(--line); }
li.row { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .7rem; }
li.row button { margin-left: auto; padding: .3rem .7rem; }
.tag { padding: .05rem .5rem; border-radius: .2rem; color: #fff; font-weight: 600; }
.tag.WAITING { background: var(--wait); }
.tag.RINGING { background: var(--alert); }
time { color: var(--dim); font-variant-numeric: tabular-nums; }

form { display: flex; gap: .6rem; margin: .6rem 0; }
#q { flex: 1; min-width: 0; font: .95rem ui-monospace, Menlo, Consolas, monospace; }
.tries { display: flex; flex-wrap: wrap; gap: .4rem; }
.tries button { max-width: 100%; padding: .3rem .6rem; font-weight: 500; text-align: left; overflow-wrap: anywhere; }
#wrong { margin-top: .7rem; color: var(--alert); font-weight: 600; }
.scroll { margin-top: .6rem; overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: .4rem .9rem .4rem 0; border-top: 1px solid var(--line); text-align: left; font-weight: 400; vertical-align: middle; }
thead th { border-top: 0; color: var(--dim); font-weight: 600; }
.number { text-align: right; }
.spark { display: block; width: 8rem; height: 1.7rem; }
.spark path { fill: none; stroke: var(--main); stroke-width: 2; stroke-linejoin: round; }

@media (max-width: 46rem) {
  .papers { grid-template-columns: 1fr; gap: .8rem; padding: .8rem .8rem 0; }
}
@media (max-width: 40rem) {
  .night { height: 21rem; }
  .night header { left: 7.6rem; top: .8rem; right: .8rem; font-size: .95rem; }
  h1 { font-size: 1.9rem; }
  .tower { width: 7rem; }
  .tower svg { width: 7.4rem; height: 12rem; bottom: 7rem; }
  .fleet { left: 0; }
  .ship svg { width: 6.6rem; height: 4.45rem; margin-left: -3.3rem; }
  .ship.gone svg { transform: translateY(2.1rem) rotate(-22deg); }
  .panels { margin-left: 0; grid-auto-flow: row; }
  .panel { border-left: 0; border-top: 1px solid var(--line); }
  .state { min-height: 0; }
  #keeper { position: static; width: auto; padding: .8rem 1rem; }
  .paper { padding: .8rem .85rem .95rem; }
}
`,
  body: String.raw`
<main>
  <div class="night" id="night">
    <div class="stars"></div>
    <header><h1>Beacon</h1><p>Each app is a ship. If one is in trouble, the bell rings.</p></header>
    <div class="beam" id="beam"></div>
    <div class="tower" aria-hidden="true"><svg viewBox="0 0 160 260">
      <path d="M0 176 24 168 52 172 70 166 104 172 118 190 126 214 150 236 156 260H0Z" fill="#0b1524"/>
      <path d="M50 172 58 84H94L102 172Z" fill="#eef1f3"/>
      <path d="M56.2 104 57.6 88 94.4 88 95.8 104ZM53.1 138 54.9 118 97.1 118 98.9 138ZM50 172 51.7 154 100.3 154 102 172Z" fill="#c8372d"/>
      <path d="M50 78H102V84H50Z" fill="#0b1524"/><path d="M60 52H92V78H60Z" fill="#33475c"/><circle id="lamp" cx="76" cy="65" r="10"/>
      <path d="M54 52 76 34 98 52Z" fill="#c8372d"/><path d="M75 24H77V36H75Z" fill="#eef1f3"/>
      <path d="M71 126H81V138H71ZM71 158H81V172H71Z" fill="#22364b"/>
    </svg></div>
    <div class="fleet" id="fleet"></div>
    <div class="water"></div>
  </div>
  <section class="under" aria-label="The apps">
    <p id="keeper" role="status">Nobody has gone round yet.</p>
    <div class="panels" id="panels"></div>
  </section>
  <div class="papers">
    <section class="paper"><h2>Requests per second</h2><p class="dim">How much there is to do</p><div class="chart" id="busy"></div></section>
    <section class="paper"><h2>How long the slowest 5 % wait</h2><p class="dim">The p95, in seconds</p><div class="chart" id="wait"></div></section>
    <details class="paper wide"><summary>The two curves as a table</summary><div class="scroll" tabindex="0" role="group" aria-label="The two curves as a table"><table>
      <thead><tr><th scope="col">App</th><th scope="col" class="number">Requests per second now</th><th scope="col" class="number">Most in two minutes</th><th scope="col" class="number">p95 now</th><th scope="col" class="number">Longest in two minutes</th></tr></thead><tbody id="numbers"></tbody>
    </table></div></details>
    <section class="paper"><h2>Alarms</h2><ul id="alarms"></ul></section>
    <section class="paper"><h2>What the pager has said</h2><ul id="calls"></ul></section>
    <section class="paper wide"><h2><label for="q">Ask Beacon</label></h2>
      <form id="ask"><input id="q" autocomplete="off" autocapitalize="off" spellcheck="false" value="up"><button>Ask</button></form>
      <div class="tries" id="tries" role="group" aria-label="Questions to try"></div>
      <p id="wrong" role="alert"></p>
      <div class="scroll" id="answer" tabindex="0" role="group" aria-label="The answer" hidden><table>
        <thead><tr><th scope="col">Labels</th><th scope="col" class="number">Now</th><th scope="col">The last two minutes</th></tr></thead><tbody id="answers"></tbody>
      </table></div>
    </section>
  </div>
</main>
`,
  script: String.raw`
const COLOURS = ['#c2500f', '#1f6fc4', '#0d8a63', '#a03aa8'] // one for each app, always the same
const SPAN = 120000 // The curves show two minutes.
const PAUSE = 2000
const TROUBLES = { none: 'Fine', slow: 'Slow', failing: 'Fails', stopped: 'Gone' }
const CURVES = {
  busy: { q: 'sum by (app) (rate(http_server_requests_seconds_count[30s]))', show: v => v.toFixed(1), lines: {} },
  wait: { q: 'p95 by (app) (http_server_requests_seconds[30s])', show: v => v.toFixed(2) + ' s', lines: {} }
}
const TRIES = ['up == 0', 'jvm_threads_live_threads', 'sum by (status) (rate(http_server_requests_seconds_count[30s]))', 'p99(http_server_requests_seconds[1m])', 'increase(http_server_requests_seconds_count{outcome="SUCCESS"}[1m])']
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const apps = {} // name -> { colour, ship, panel, state, up }
let beam = null

function make(tag, name, parent, words) {
  const it = document.createElement(tag)
  if (name) it.className = name
  if (words !== undefined) it.textContent = words
  parent.append(it)
  return it
}
const safe = text => String(text).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';')
const get = url => call('GET', url)
const ask = q => get('/ask?q=' + encodeURIComponent(q))
const curve = q => get('/curve?minutes=2&steps=30&q=' + encodeURIComponent(q))
const spoken = labels => Object.entries(labels).map(([k, v]) => k + ' = ' + v).join(', ') || 'all together'
const short = n => (Math.abs(n) >= 100 || Number.isInteger(n) ? String(Math.round(n * 10) / 10) : n.toPrecision(3))
const clock = at => new Date(at).toLocaleTimeString('en-GB')

// ---- The ships ----
const HULL = '<path d="M8 74H142L128 98H24Z" fill="COLOUR"/><path d="M8 74H142L140.5 77.5H10Z" fill="#fff"/>'
const LOOKS = {
  crane: '<path d="M30 74V58H60V74Z" fill="#eef1f3"/><path d="M84 74 90 16H96L102 74ZM60 20 128 10V15L60 25Z" fill="#f0b63c"/><path d="M124 14V44H126V14Z" fill="#dbe6f0"/><path d="M118 44H132V54H118Z" fill="#c8d3dc"/><path class="window" d="M35 62H42V68H35ZM47 62H54V68H47Z"/>',
  ferry: '<path d="M22 74V56H126L132 74ZM36 56V40H108L114 56Z" fill="#eef1f3"/><path d="M78 40V22H92V40Z" fill="#c8372d"/><path class="window" d="M30 61H38V68H30ZM44 61H52V68H44ZM58 61H66V68H58ZM72 61H80V68H72ZM86 61H94V68H86ZM100 61H108V68H100ZM44 45H52V51H44ZM58 45H66V51H58Z"/>',
  kiosk: '<path d="M38 74V44H108V74Z" fill="#eef1f3"/><path d="M32 44 38 28H108L114 44Z" fill="#c8372d"/><path d="M50 44 53 28H65L63.5 44ZM77 44V28H89L91 44Z" fill="#fff"/><path class="window" d="M46 50H100V64H46Z"/><path d="M62 54H76V61Q69 66 62 61ZM76 55H80V59H76Z" fill="#5a3b22"/>',
  other: '<path d="M44 74V50H96V74ZM56 50V36H84V50Z" fill="#eef1f3"/><path class="window" d="M50 58H58V65H50ZM66 58H74V65H66ZM82 58H90V65H82ZM62 40H78V46H62Z"/>'
}
const drawing = (name, colour) => '<svg viewBox="0 0 150 100" aria-hidden="true"><g class="smoke" fill="#8d97a1"><circle cx="86" cy="12" r="9"/><circle cx="100" cy="-2" r="12"/><circle cx="118" cy="-14" r="9"/></g><path class="flag" d="M17 74V36H40L34 43 40 50H19V74Z"/>' + (LOOKS[name] || LOOKS.other) + HULL.replace('COLOUR', colour) + '</svg>'

function welcome(name) {
  const colour = COLOURS[Object.keys(apps).length] || '#66717c'
  const app = apps[name] = { colour, ship: make('div', 'ship unknown', $('fleet')), panel: make('section', 'panel', $('panels')) }
  app.ship.innerHTML = drawing(name, colour)
  app.panel.style.setProperty('--own', colour)
  const title = make('h2', 'name', app.panel)
  make('i', '', title)
  title.append(name)
  app.state = make('p', 'state', app.panel, 'Not visited yet')
  fetch('/trouble/' + name).then(async r => { if (r.ok) offer(name, await r.text()) })
}

/** The buttons to make trouble. If it runs with real apps, there are none. */
function offer(name, now) {
  const box = make('fieldset', '', apps[name].panel)
  make('legend', 'sr', box, 'What’s wrong with ' + name + '?')
  for (const [what, words] of Object.entries(TROUBLES)) {
    const label = make('label', '', box)
    const it = make('input', '', label)
    Object.assign(it, { type: 'radio', name, checked: what === now, onchange: () => call('POST', '/trouble/' + name + '/' + what) })
    label.append(words)
  }
  const again = make('button', 'quiet', box, 'Start again')
  again.type = 'button'
  again.setAttribute('aria-label', 'Start again: ' + name)
  again.onclick = async () => { await call('POST', '/trouble/' + name + '/restart'); box.querySelector('input').checked = true }
}

/** What the ship looks like, and the sentence below it. */
function report(name, up, alarms) {
  const app = apps[name]
  const own = alarms.filter(a => a.labels.app === name)
  const loud = own.some(a => a.state === 'RINGING')
  const mood = loud ? 'ringing' : own.length ? 'waiting' : ''
  app.ship.className = ['ship', up === null ? 'unknown' : '', up === false ? 'gone' : '', mood].concat(own.map(a => a.name)).join(' ')
  app.state.className = 'state ' + mood
  const words = own.map(a => a.name).join(' and ')
  const said = up === null ? 'Not visited yet' : own.length ? (loud ? 'Rings: ' : 'Being watched: ') + words : up ? 'It answers. All is well.' : 'No answer'
  if (app.state.textContent !== said) app.state.textContent = said
}

/** The beam goes over all the ships, from the nearest one to the last. */
function sweep() {
  const night = $('night').getBoundingClientRect()
  const lamp = $('lamp').getBoundingClientRect()
  const [x, y] = [lamp.left + lamp.width / 2, lamp.top + lamp.height / 2]
  const it = $('beam')
  it.style.left = x - night.left + 'px'
  it.style.top = y - night.top + 'px'
  const angles = Object.values(apps).map(({ ship }) => { const s = ship.getBoundingClientRect(); return Math.atan2(s.top + s.height * .6 - y, s.left + s.width / 2 - x) * 180 / Math.PI }).sort((a, b) => b - a)
  if (still || !it.animate || !angles.length) return
  if (beam) beam.cancel()
  const turn = a => 'rotate(' + a + 'deg)'
  beam = it.animate([
    { transform: turn(angles[0] + 30), opacity: 0 },
    { transform: turn(angles[0]), opacity: 1, offset: .2 },
    { transform: turn(angles.at(-1)), opacity: 1, offset: .75 },
    { transform: turn(angles.at(-1) - 6), opacity: 0 }
  ], { duration: 1500, easing: 'ease-in-out' })
}

// ---- The curves ----
const shown = () => Object.keys(apps).slice(0, COLOURS.length)

/** The next point of every line. Whatever is older than two minutes goes. */
function grow(id, answers, now) {
  const { lines } = CURVES[id]
  for (const { labels, value } of answers) (lines[labels.app] = lines[labels.app] || []).push({ at: now, value })
  for (const name in lines) lines[name] = lines[name].filter(p => now - p.at <= SPAN)
}
/** A round number above the largest value. */
function roof(most) {
  const ten = Math.pow(10, Math.floor(Math.log10(most || 1)))
  return [1, 2, 4, 5, 10].map(n => n * ten).find(n => n >= most) || 1
}

function draw(id, now) {
  const box = $(id)
  const { lines, wrong } = CURVES[id]
  const names = shown().filter(name => lines[name] && lines[name].length)
  if (wrong || !names.length) {
    box.innerHTML = '<p class="empty"></p>'
    box.firstChild.textContent = wrong ? 'Beacon doesn’t understand this question yet: ' + wrong : 'There are no numbers yet.'
    return
  }
  const [w, h] = [box.clientWidth, box.clientHeight]
  const [left, right, top, bottom] = [34, 62, 8, 22]
  const most = roof(Math.max(...names.flatMap(n => lines[n].map(p => p.value))))
  const x = at => left + (w - left - right) * (1 - (now - at) / SPAN)
  const y = value => top + (h - top - bottom) * (1 - value / most)
  CURVES[id].x = x
  const rows = [0, .5, 1].map(part => '<path class="grid" d="M' + left + ' ' + y(part * most) + 'H' + (w - right) + '"/><text x="' + (left - 6) + '" y="' + (y(part * most) + 4) + '" text-anchor="end">' + Number((part * most).toPrecision(3)) + '</text>').join('')
  const times = [[2, 'start', '2 min ago'], [1, 'middle', '1 min ago'], [0, 'end', 'now']].map(([ago, anchor, words]) => '<text x="' + x(now - ago * 60000) + '" y="' + (h - 5) + '" text-anchor="' + anchor + '">' + words + '</text>').join('')
  const ends = names.map(name => ({ name, last: lines[name].at(-1) })).map(e => ({ ...e, at: y(e.last.value) })).sort((a, b) => a.at - b.at)
  ends.forEach((e, i) => { if (i && e.at < ends[i - 1].at + 16) e.at = ends[i - 1].at + 16 })
  const over = Math.max(0, ends.at(-1).at - (h - bottom))
  const curves = names.map(name => {
    let before = null // Where there are no numbers for a while, the line has a gap.
    const path = lines[name].map(p => { const go = before && p.at - before.at < 5 * PAUSE + 1000 ? 'L' : 'M'; before = p; return go + x(p.at).toFixed(1) + ' ' + y(p.value).toFixed(1) }).join('')
    return '<path class="curve" stroke="' + apps[name].colour + '" d="' + path + '"/>'
  }).join('')
  const labels = ends.map(e => '<circle cx="' + x(e.last.at) + '" cy="' + y(e.last.value) + '" r="4" fill="' + apps[e.name].colour + '" stroke="#fff" stroke-width="2"/><text class="who" x="' + (w - right + 9) + '" y="' + (e.at - over + 4) + '">' + safe(e.name) + '</text>').join('')
  box.innerHTML = '<svg role="img" aria-label="' + (id === 'busy' ? 'Requests per second' : 'The p95') + ' over the last two minutes. The table below has the numbers.">' + rows + times + '<path class="grid cross" style="stroke:#7d8b98" d=""/>' + curves + labels + '</svg>'
  if (CURVES[id].at) point(id, CURVES[id].at)
}

/** Under the mouse: a line, and what everybody had at that moment. */
function point(id, where) {
  const box = $(id)
  const { lines, x, show } = CURVES[id]
  const old = box.querySelector('.tip')
  if (old) old.remove()
  const cross = box.querySelector('.cross')
  if (!cross) return
  const all = shown().flatMap(name => (lines[name] || []).map(p => p.at))
  const at = where === null ? null : all.reduce((best, t) => (best === null || Math.abs(x(t) - where) < Math.abs(x(best) - where) ? t : best), null)
  if (at === null) { cross.setAttribute('d', ''); return }
  cross.setAttribute('d', 'M' + x(at) + ' 8V' + (box.clientHeight - 22))
  const tip = make('div', 'tip', box)
  make('time', '', tip, clock(at))
  for (const name of shown()) {
    const p = (lines[name] || []).find(it => Math.abs(it.at - at) < PAUSE / 2)
    if (!p) continue
    const line = make('div', '', tip)
    make('i', 'key', line).style.setProperty('--own', apps[name].colour)
    make('span', '', line, name)
    make('strong', '', line, show(p.value))
  }
  const right = x(at) + tip.offsetWidth + 14 > box.clientWidth
  tip.style.left = (right ? x(at) - tip.offsetWidth - 10 : x(at) + 10) + 'px'
}

function fillNumbers() {
  $('numbers').textContent = ''
  for (const name of Object.keys(apps)) {
    const row = make('tr', '', $('numbers'))
    make('th', '', row, name).scope = 'row'
    for (const { lines, show } of Object.values(CURVES)) {
      const values = (lines[name] || []).map(p => p.value)
      make('td', 'number', row, values.length ? show(values.at(-1)) : 'none')
      make('td', 'number', row, values.length ? show(Math.max(...values)) : 'none')
    }
  }
}

// ---- The bell ----
function list(id, items, nothing, fill) {
  $(id).textContent = ''
  if (!items.length) make('li', 'dim', $(id), nothing)
  for (const item of items) fill(make('li', 'row', $(id)), item)
}
let alarmsBefore = null
function bell(alarms, calls, now) {
  const all = JSON.stringify([alarms.map(a => [a.name, a.labels, a.state]), calls.length, calls[0]])
  for (const it of document.querySelectorAll('[data-since]')) it.textContent = 'for ' + Math.max(0, Math.round((now - it.dataset.since) / 1000)) + ' s'
  if (all === alarmsBefore) return // Or a button would vanish under somebody's finger.
  alarmsBefore = all
  list('alarms', alarms, 'All is quiet.', (row, a) => {
    make('span', 'tag ' + a.state, row, a.state === 'RINGING' ? 'Rings' : 'Waits')
    make('strong', '', row, a.name)
    make('span', '', row, spoken(a.labels))
    make('time', '', row, 'for ' + Math.max(0, Math.round((now - a.since) / 1000)) + ' s').dataset.since = a.since
    if (a.state === 'RINGING') return
    const quiet = make('button', 'quiet', row, 'Quiet for 5 minutes')
    quiet.onclick = async () => { await call('POST', '/alarms/' + encodeURIComponent(a.name) + '/quiet?minutes=5'); quiet.disabled = true; quiet.textContent = 'It won’t ring' }
  })
  list('calls', calls.slice(0, 6), 'Nobody has been woken up.', (row, c) => { make('time', '', row, clock(c.at)); make('strong', '', row, c.over ? 'It’s over:' : 'Ring!'); make('span', '', row, c.text) })
}

// ---- Questions ----
let question = null
let past = {} // the labels -> the points of the last two minutes
const key = labels => JSON.stringify(Object.entries(labels).sort())
async function answer(first) {
  if (!question) return
  const mine = question
  try {
    if (first) past = Object.fromEntries((await curve(mine)).map(c => [key(c.labels), c.points]))
    const answers = await ask(mine)
    if (mine !== question) return
    const now = Date.now()
    $('wrong').textContent = ''
    $('answer').hidden = false
    $('answers').textContent = ''
    if (!answers.length) make('td', 'dim', make('tr', '', $('answers')), 'Nothing. Either there’s no such number, or it isn’t true for anybody.').colSpan = 3
    for (const { labels, value } of answers.slice(0, 20)) {
      const points = past[key(labels)] = (past[key(labels)] || []).concat({ at: now, value }).filter(p => now - p.at <= SPAN)
      const row = make('tr', '', $('answers'))
      make('th', '', row, spoken(labels)).scope = 'row'
      make('td', 'number', row, short(value))
      const most = Math.max(...points.map(p => p.value), 1e-9)
      make('td', '', row).innerHTML = '<svg class="spark" viewBox="0 0 128 27" aria-hidden="true"><path d="' + points.map((p, i) => (i ? 'L' : 'M') + (126 - 124 * (now - p.at) / SPAN).toFixed(1) + ' ' + (24 - 21 * Math.max(0, p.value) / most).toFixed(1)).join('') + '"/></svg>'
    }
    if (answers.length > 20) make('td', 'dim', make('tr', '', $('answers')), 'And ' + (answers.length - 20) + ' more').colSpan = 3
  } catch (e) {
    if (mine !== question) return
    question = null
    $('answer').hidden = true
    $('wrong').textContent = e.message
  }
}
$('ask').onsubmit = e => { e.preventDefault(); question = $('q').value.trim(); answer(true) }
for (const q of TRIES) make('button', 'quiet', $('tries'), q).onclick = () => { $('q').value = q; question = q; answer(true) }

// ---- Every two seconds ----
let turns = 0
async function look() {
  const [lights, alarms, calls] = await Promise.all([get('/lights'), get('/alarms'), get('/calls')])
  const now = Date.now()
  for (const { app } of lights) if (!apps[app]) welcome(app)
  const seen = lights.some(l => l.up !== null)
  $('night').classList.toggle('lit', seen)
  if (seen) sweep()
  for (const { app, up } of lights) report(app, up, alarms)
  const down = lights.filter(l => l.up === false).length
  const said = !seen ? (turns > 1 ? 'The lamp is dark. Nobody goes round yet.' : 'Nobody has gone round yet.') : down ? down + ' of ' + lights.length + (down === 1 ? ' doesn’t answer.' : ' don’t answer.') : 'All ' + lights.length + ' answer.'
  if ($('keeper').textContent !== said) $('keeper').textContent = said
  bell(alarms, calls, now)
  for (const [id, it] of Object.entries(CURVES)) {
    try {
      if (!turns) for (const { labels, points } of await curve(it.q)) it.lines[labels.app] = points
      else grow(id, await ask(it.q), now)
      it.wrong = null
    } catch (e) { it.wrong = e.message }
    draw(id, Date.now())
  }
  fillNumbers()
  await answer(false)
  turns++
}
for (const id in CURVES) {
  const move = e => { CURVES[id].at = e.clientX - $(id).getBoundingClientRect().left; point(id, CURVES[id].at) }
  $(id).addEventListener('pointermove', move)
  $(id).addEventListener('pointerdown', move)
  $(id).addEventListener('pointerleave', () => { CURVES[id].at = null; point(id, null) })
}
addEventListener('resize', () => { for (const id in CURVES) draw(id, Date.now()) })
;(async function round() {
  try { await look() } catch (e) { $('keeper').textContent = 'Beacon itself doesn’t answer: ' + e.message }
  setTimeout(round, PAUSE)
})()
`,
})
