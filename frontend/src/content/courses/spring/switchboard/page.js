// The page of Switchboard: a telephone exchange from the time when somebody still plugged each call in by hand. Every
// line has a jack and a lamp, every passenger a cord. X-Line says where a cord goes, and the tape has the answers.
import { page } from '../../design/page.js'

export default page({
  title: 'Switchboard',
  style: String.raw`
:root { --main: #23423a; --ground: #35574c; --ink: #221a14; --wood: #5b2a20; --edge: #3f1b14; --face: #211f1d; --brass: #d3ac54; --ivory: #f4ecd6; --chalk: #f1eee6; --paper: #f6e7a9;
  --red: #d8432f; --green: #3f9b6a; --white: #ece2c8; --blue: #5a95d6; }
body { color: var(--chalk); font-family: 'Gill Sans', 'Gill Sans Nova', 'Gill Sans MT', Calibri, Carlito, 'Trebuchet MS', 'Segoe UI', sans-serif; font-size: 1.0625rem; }
main { max-width: 60rem; padding: 0 0 2rem; }
h2 { margin: 0; font-size: 1.2rem; line-height: 1.25; font-weight: 600; }
p { margin: 0; }
[hidden] { display: none !important; }
:focus-visible { outline-color: var(--paper); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* The cabinet: mahogany outside, black inside. */
.cabinet { position: relative; padding: .8rem .9rem 0; background: repeating-linear-gradient(91deg, #ffffff08 0 3px, transparent 3px 11px, #00000012 11px 13px, transparent 13px 24px), var(--wood); box-shadow: 0 .5rem 1.1rem #0006; }
.plate { width: max-content; margin: 0 auto .8rem; padding: .3rem 2.2rem .35rem; position: relative; border-radius: .25rem; background: linear-gradient(#e8cb84, #c39a41); color: var(--ink); font-size: 1.55rem; font-weight: 600; box-shadow: 0 1px 0 #fff6 inset, 0 2px 3px #0007; }
.plate::before, .plate::after { content: ''; position: absolute; top: 50%; width: .55rem; height: .55rem; margin-top: -.27rem; border-radius: 50%; background: linear-gradient(35deg, transparent 43%, #59431a 43% 57%, transparent 57%), #dfc078; box-shadow: 0 0 0 1px #8b6a2a; }
.plate::before { left: .7rem; } .plate::after { right: .7rem; }
.field { display: grid; grid-template-columns: 1fr 3fr; gap: 0 .6rem; min-height: 19.5rem; padding: 1rem .8rem 0; align-content: start; background: var(--face); border-radius: .3rem .3rem 0 0; box-shadow: 0 0 0 3px var(--edge), 0 6px 14px #000a inset; }
.office h2 { padding-bottom: .5rem; margin-bottom: 1rem; border-bottom: 2px solid #6d5a33; text-align: center; }
.lines { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: .4rem; margin: 0; padding: 0; list-style: none; }
.lines li { display: grid; justify-items: center; gap: .55rem; text-align: center; line-height: 1.25; }
.lamp { width: 1.15rem; height: 1.15rem; border-radius: 50%; border: 3px solid #a98438; background: #4b463f; transition: background .15s, box-shadow .15s; }
.IN .lamp { background: #ffe9a8; box-shadow: 0 0 .9rem .15rem #ffd97a88; }
.OUT .lamp { background: #ff4d35; box-shadow: 0 0 1rem .25rem #ff4d3599; }
.TRYING .lamp { background: #ffab2e; box-shadow: 0 0 1rem .2rem #ffab2e88; }
.jack { width: 2.6rem; height: 2.6rem; border-radius: 50%; background: radial-gradient(circle, #050505 0 32%, #7d5f25 33% 38%, #e6c575 40% 58%, #b48c3b 60% 68%, #3a2f1b 70%); }
.gone .jack { filter: saturate(.25) brightness(.6); }
.lines b { display: block; padding: .05rem .45rem; border-radius: .15rem; background: var(--ivory); color: var(--ink); font-weight: 600; white-space: nowrap; }
.gone b { background: #8d887c; }
.lines small { display: block; min-height: 2.6em; font-size: .9375rem; color: #d9d2c2; }
.none { padding: 1.2rem .5rem; text-align: center; color: #d9d2c2; text-wrap: balance; }

/* The shelf, with a plug for each passenger. A chosen one stands on a brass strip. */
.shelf { display: grid; grid-template-columns: repeat(8, 1fr); margin: 0 -.9rem; padding: 0 1.3rem; background: linear-gradient(#7a3b2c, #4b2118); box-shadow: 0 -4px 8px #0008, 0 2px 0 #8d4a38 inset; }
.shelf button { position: relative; display: grid; justify-items: center; align-content: end; height: 6.1rem; margin-top: -3.1rem; padding: 0 0 .55rem; border-radius: 0; background: none; color: var(--chalk); font-weight: 600; }
.shelf button::after { content: ''; position: absolute; inset: auto 12% .3rem; height: 3px; border-radius: 2px; }
.shelf button[aria-pressed="true"]::after { background: var(--brass); }
.shelf button:hover::after { background: #b99a5c; }
.cords { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }

/* The desk in front of it. */
.desk { display: grid; gap: 1.5rem; padding: 1.3rem 1.1rem 0; }
.keys { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }
.keys p { flex: 1 0 100%; font-size: 1.2rem; font-weight: 600; }
.keys button, .key button { padding: .55rem .95rem; border-radius: .35rem; background: var(--ivory); color: var(--ink); box-shadow: 0 3px 0 #a9a083; }
.keys button:hover:not(:disabled) { background: #fffaf0; }
.keys button:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 1px 0 #a9a083; }
.keys button.many { background: var(--brass); box-shadow: 0 3px 0 #8b6a2a; }
.keys button.many:hover:not(:disabled) { background: #e6c67c; }
button:disabled { opacity: .55; cursor: default; }
.lever { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .35rem 1.4rem; align-items: center; }
.lever input[type="range"] { width: 100%; height: 2rem; margin: 0; padding: 0; background: none; accent-color: var(--brass); cursor: pointer; }
.lever label { display: block; }
.lever .secret input { width: 12rem; max-width: 100%; margin-top: .2rem; border-color: #0000; background: var(--ivory); color: var(--ink); }
.lever output { font-weight: 600; }
.tape { margin: 0; padding: .4rem 0; list-style: none; color: var(--ink); background: var(--paper); box-shadow: 0 2px 6px #0005; font-family: 'Courier New', Courier, 'Liberation Mono', monospace; font-size: 1rem; line-height: 1.4; }
.tape li { display: grid; grid-template-columns: 3.6rem minmax(0, 1fr) auto; gap: .1rem .8rem; padding: .45rem 1rem; border-bottom: 2px dotted #c9b05a; }
.tape li:last-child { border: 0; }
.tape strong { font-size: 1.1rem; }
.tape .bad strong { color: #9c1f10; }
.tape span { overflow-wrap: anywhere; }
.tape em { font-style: normal; text-align: right; }
@media (max-width: 36rem) {
  .cabinet { padding: .6rem .5rem 0; } .field { padding: .8rem .35rem 0; gap: 0 .3rem; min-height: 19rem; }
  .shelf { margin: 0 -.5rem; padding: 0 .4rem; } .shelf button { font-size: .95rem; }
  .lines { gap: .1rem; } .lines b { padding: .05rem .25rem; font-size: .95rem; } .lines small { font-size: .875rem; }
  .lever { grid-template-columns: 1fr; }
  .tape li { grid-template-columns: 3rem minmax(0, 1fr); } .tape em { grid-column: 2; text-align: left; }
}`,
  body: String.raw`
<main>
  <section class="cabinet" id="cabinet" aria-label="The board">
    <h1 class="plate">Switchboard</h1>
    <div class="field" id="field"></div>
    <div class="shelf" id="shelf" role="group" aria-label="Who is calling?"></div>
    <svg class="cords" id="cords" aria-hidden="true"></svg>
  </section>
  <div class="desk">
    <section class="keys" aria-label="Make a call">
      <p id="who"></p>
      <button id="price">What does NL7 cost?</button>
      <button id="free">Is there a berth left?</button>
      <button id="book">Book me one, please</button>
      <button id="rush" class="many">Everybody calls at once</button>
      <button id="mad" class="many">Somebody who won’t stop</button>
    </section>
    <section class="lever" aria-labelledby="bird">
      <div>
        <h2 id="bird">The canary</h2>
        <label for="percent">So many of a hundred passengers get the new version of the berths office:</label>
        <input id="percent" type="range" min="0" max="100" step="5" value="0" aria-describedby="birds">
        <output id="birds" for="percent"></output>
      </div>
      <label class="secret">Only for whoever has the key:<br><input id="key" value="only-for-trying-out" autocomplete="off" spellcheck="false"></label>
    </section>
    <section aria-labelledby="said">
      <h2 id="said">What came back</h2>
      <div role="log" aria-labelledby="said"><ol class="tape" id="tape"><li><strong></strong><span>Nobody has called yet.</span></li></ol></div>
    </section>
  </div>
</main>`,
  script: String.raw`
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const PEOPLE = ['Ida', 'Bo', 'Cleo', 'Dev', 'Eve', 'Finn', 'Gil', 'Hana']
const COLORS = ['var(--red)', 'var(--green)', 'var(--white)', 'var(--blue)']
const STATES = { IN: 'all is well', OUT: 'out for now', TRYING: 'one may try', gone: 'gone' }
const SHOWN = 9 // lines on the tape
let caller = PEOPLE[0]
let offices = {}
const seen = {} // Lines that were there once: berths-1 to { office, version }

function el(tag, attributes, ...children) {
  const it = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes || {})) it.setAttribute(name, value)
  it.append(...children)
  return it
}
const drawn = (tag, attributes, parent) => { const it = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [name, value] of Object.entries(attributes)) it.setAttribute(name, value); parent.append(it); return it }

// ---- The board ----
let shown = ''
function drawBoard() {
  for (const [office, lines] of Object.entries(offices)) for (const line of lines) seen[line.name] = { office, version: line.version }
  const names = [...new Set(['fares', 'berths', ...Object.keys(offices)])]
  const now = names.map(office => [office, Object.keys(seen).filter(name => seen[name].office === office).sort().map(name => ({ name, version: seen[name].version, fuse: 'gone', ...(offices[office] || []).find(line => line.name === name) }))])
  const news = JSON.stringify(now)
  if (news === shown) return
  shown = news
  $('field').style.gridTemplateColumns = now.map(([, lines]) => Math.max(1, lines.length) + 'fr').join(' ').replace(/^1fr 1fr$/, '1fr 3fr')
  $('field').replaceChildren(...now.map(([office, lines]) => el('section', { class: 'office' }, el('h2', {}, office),
    lines.length ? el('ul', { class: 'lines' }, ...lines.map(line => el('li', { class: line.fuse, 'data-line': line.name },
      el('i', { class: 'lamp' }), el('i', { class: 'jack' }), el('b', {}, line.name),
      el('small', {}, STATES[line.fuse] || line.fuse, el('br'), line.open ? line.open + ' on the line' : line.version > 1 ? 'version ' + line.version : ''))))
      : el('p', { class: 'none' }, office === 'berths' ? 'Nobody here yet. The three lines of this office show up when your registry listens to them.' : 'Nobody here.'))))
  const versions = new Set((offices.berths || []).map(line => line.version))
  $('percent').disabled = versions.size < 2
  $('birds').textContent = versions.size < 2 ? 'There’s only one version right now.' : words()
}
const words = () => { const n = Number($('percent').value); return n === 0 ? 'Nobody' : n === 100 ? 'Everybody' : n + ' of a hundred' }

// ---- The cords ----
const plugs = PEOPLE.map((name, i) => {
  const button = el('button', { type: 'button', 'aria-pressed': String(i === 0) }, name)
  button.onclick = () => { caller = name; choose() }
  $('shelf').append(button)
  const color = COLORS[i % COLORS.length]
  const cord = drawn('path', { fill: 'none', stroke: color, 'stroke-width': 7, 'stroke-linecap': 'round' }, $('cords'))
  const weave = drawn('path', { fill: 'none', stroke: '#0005', 'stroke-width': 7, 'stroke-dasharray': '2 6' }, $('cords'))
  const it = drawn('g', {}, $('cords'))
  it.innerHTML = '<path d="M-3 -34h6v9h-6z" fill="#f0d692"/><path d="M-4.5 -26h9v8h-9z" fill="#c39a41"/><rect x="-8" y="-19" width="16" height="27" rx="4" style="fill:' + color + '"/><path d="M-8 -11h16M-8 -4h16" stroke="#0004" stroke-width="2"/>'
  return { name, button, cord, weave, it, x: 0, y: 0, to: null, until: 0, waits: [] }
})
function choose() {
  for (const p of plugs) p.button.setAttribute('aria-pressed', String(p.name === caller))
  $('who').textContent = caller + ' picks up the phone.'
}
/** The next stop of this cord: the jack of a line, or nowhere. Then it only jumps, and falls back. */
const plug = (name, line) => { const p = plugs.find(it => it.name === name); p.waits.push(line || ''); if (p.waits.length > 12) p.waits.shift() }
let box = null
const middle = it => { const r = it.getBoundingClientRect(); return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2] }
let before = 0
function move(now) {
  const passed = Math.min(.05, (now - before) / 1000)
  before = now
  box = $('cabinet').getBoundingClientRect()
  for (const p of plugs) {
    if (p.waits.length && now > p.until - (p.waits.length > 1 ? 750 : 0)) { p.to = p.waits.shift(); p.until = now + (p.to ? 950 : 180) } else if (now > p.until) p.to = null
    const [x, y] = middle(p.button)
    const home = [x, y - 2]
    const jack = p.to && document.querySelector('[data-line="' + CSS.escape(p.to) + '"] .jack')
    const [gx, gy] = jack ? middle(jack) : p.to === '' ? [home[0], home[1] - 46] : home
    const goal = [gx, jack ? gy + 33 : gy]
    const near = calm || !p.x ? 1 : 1 - Math.exp(-passed * 16)
    p.x += (goal[0] - p.x) * near
    p.y += (goal[1] - p.y) * near
    p.it.setAttribute('transform', 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ')')
    const high = home[1] - p.y
    const from = home[1] + 9
    const path = high < 3 ? '' : 'M' + home[0] + ' ' + from + 'C' + home[0] + ' ' + (from - high * .2) + ' ' + p.x.toFixed(1) + ' ' + (p.y + 24 + high * .55).toFixed(1) + ' ' + p.x.toFixed(1) + ' ' + (p.y + 8).toFixed(1)
    p.cord.setAttribute('d', path)
    p.weave.setAttribute('d', path)
  }
  requestAnimationFrame(move)
}

// ---- The calls ----
const tape = []
function print(entry) {
  const like = entry.many && tape.find(it => it.same === entry.same && it.many === entry.many) // Out of the same crowd, with the same answer.
  if (like) like.count++
  else tape.unshift({ ...entry, count: 1 })
  tape.length = Math.min(tape.length, SHOWN)
  $('tape').replaceChildren(...tape.map(it => el('li', { class: it.status < 400 ? 'good' : 'bad' }, el('strong', {}, String(it.status || '?')), el('span', {}, it.count > 1 ? it.count + ' times: ' + it.text : it.who + ': ' + it.text), el('em', {}, it.from))))
}
const TEXTS = {
  price: it => it.train + ' costs ' + (it.cents / 100).toFixed(2) + ' ' + it.currency,
  free: it => it.free + ' berths are free' + (it.lower === undefined ? '' : ', ' + it.lower + ' of them below and ' + it.upper + ' above'),
  book: it => 'Booked, the number is ' + it.booking,
}
const CALLS = { price: ['GET', '/call/fares/prices/NL7'], free: ['GET', '/call/berths/trains/NL7'], book: ['POST', '/call/berths/trains/NL7/bookings'] }
async function ring(what, who, many) {
  const [method, url] = CALLS[what]
  try {
    const answer = await fetch(url, { method, headers: { 'X-Passenger': who } })
    const it = await answer.json().catch(() => ({}))
    const line = answer.headers.get('X-Line')
    const wait = answer.headers.get('Retry-After')
    const text = answer.ok ? TEXTS[what](it) : (it.detail || it.error || 'No reason was given') + (wait ? ' (again in ' + wait + ' s)' : '')
    plug(who, line)
    print({ who, status: answer.status, text, from: line ? 'from ' + line : answer.ok ? 'from somebody' : 'from the board', same: answer.status + (line || '') + what, many })
  } catch (e) {
    plug(who, null)
    print({ who, status: 0, text: e.message, from: 'no answer', same: 'none', many })
  }
}
let crowds = 0 // Each crowd has a number of its own.
const keys = ['price', 'free', 'book', 'rush', 'mad']
async function busy(work) {
  crowds++
  for (const id of keys) $(id).disabled = true
  try { await work() } finally { for (const id of keys) $(id).disabled = false; look() }
}
for (const what of ['price', 'free', 'book']) $(what).onclick = () => ring(what, caller).then(look)
$('rush').onclick = () => busy(() => Promise.all(Array.from({ length: 40 }, (_, i) => ring(i % 5 === 4 ? 'price' : 'free', PEOPLE[i % PEOPLE.length], crowds))))
$('mad').onclick = () => busy(() => Promise.all(Array.from({ length: 150 }, () => ring('price', caller, crowds))))

$('percent').oninput = () => { $('birds').textContent = words() }
$('percent').onchange = async () => {
  const answer = await fetch('/offices/berths/canary', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Board-Key': $('key').value }, body: JSON.stringify({ percent: Number($('percent').value) }) })
  if (!answer.ok) { const it = await answer.json().catch(() => ({})); $('birds').textContent = 'The board says no: ' + (it.detail || answer.status) }
}

let looking = false
async function look() {
  if (looking || document.hidden) return
  looking = true
  try { offices = await call('GET', '/offices'); drawBoard() } catch (e) { /* It'll be there again soon. */ } finally { looking = false }
}
choose()
drawBoard()
look()
setInterval(look, 2000)
document.addEventListener('visibilitychange', look)
requestAnimationFrame(move)`,
})
