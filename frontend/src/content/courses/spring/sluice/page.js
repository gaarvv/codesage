// The page of Sluice: three canals from above, with a gate at the head of each. The boats that got through drift away
// at an even speed, so the water is the timeline, and a ruler lies on the bank along the fullest ten seconds.
import { page } from '../../design/page.js'

export default page({
  title: 'Sluice',
  style: String.raw`
:root { --main: #0e5a63; --ground: #cfdfae; --ink: #17302c; --dim: #41564d; --water: #c3e4ea; --deep: #8fc4cf; --wood: #4b3527; --shut: #a3231c; --baker: #d1480f; --brewer: #2b55b8; --stranger: #8c2f6b; }
body { color: var(--ink); font-family: 'Gill Sans', 'Gill Sans MT', 'Gill Sans Nova', Seravek, 'Trebuchet MS', system-ui, sans-serif; background: var(--ground) repeating-linear-gradient(90deg, transparent 0 1.6rem, #c3d59d 1.6rem 1.75rem); }
main { max-width: 64rem; padding: 0 0 1.6rem; }
h1 { font-size: 2.1rem; font-weight: 600; letter-spacing: .01em; }
h2 { margin: 0; font-size: 1.2rem; line-height: 1.3; }
p { margin: 0; }
button { transition: background .15s; }
button:hover:not(:disabled) { background: #0a444b; }
button.quiet:hover:not(:disabled) { background: #dcebe9; }
.dim { color: var(--dim); }
[hidden] { display: none !important; }

header { padding: 1.1rem 1.25rem 1.2rem; background: #fff; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem .6rem; }
fieldset { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem 1.1rem; margin: 0; padding: 0; border: 0; }
legend { float: left; margin-right: 1rem; padding: 0; font-weight: 600; }
.asks { display: grid; gap: .5rem; margin: 1rem 0 1.1rem; }
label { display: inline-flex; align-items: center; gap: .4rem; min-height: 1.9rem; cursor: pointer; }
input[type=radio] { width: 1.1rem; height: 1.1rem; margin: 0; accent-color: var(--main); }
label i { flex: none; }

/* One canal: the gatehouse on the left, the mill on the right, and the water in between. */
.lane { padding: 1.15rem 0 0; }
.lane > .row { justify-content: space-between; padding: 0 1.25rem .45rem; }
.lane h2 + .dim { margin-top: -.1rem; }
.says { font-size: 1.05rem; font-weight: 600; text-align: right; }
.says.no { color: var(--shut); }
.canal { position: relative; display: grid; grid-template-columns: 4.6rem 1fr 4.6rem; height: 6.1rem; border-block: .28rem solid #7d6a4d; background: var(--water); }
.flow { position: relative; overflow: hidden; background: repeating-linear-gradient(180deg, transparent 0 1.45rem, #b3dbe3 1.45rem 1.55rem); }
.drift { position: absolute; inset: 0; will-change: transform; }
.boat, label i { width: 1.15rem; height: .5rem; background: var(--who); clip-path: polygon(0 12%, 68% 0, 100% 50%, 68% 100%, 0 88%); }
.boat { position: absolute; }
.boat.barge, label i.barge { width: 2.7rem; clip-path: polygon(0 0, 88% 0, 100% 50%, 88% 100%, 0 100%); }
label i.barge, label i.small { --who: var(--ink); }
.baker { --who: var(--baker); }
.brewer { --who: var(--brewer); }
.stranger { --who: var(--stranger); }

/* The two doors of the gate. They point against the stream, like in a real lock. */
.gate { position: relative; background: var(--deep); }
.gate::before { content: ''; position: absolute; z-index: 1; right: 0; top: 0; bottom: 0; width: .3rem; background: #7d6a4d; opacity: .35; }
.gate b, .gate u { position: absolute; z-index: 2; right: .1rem; width: 3.15rem; height: .42rem; border-radius: .15rem; background: var(--wood); transition: transform .18s; }
.gate b { top: 0; transform-origin: right center; transform: rotate(-66deg); }
.gate u { bottom: 0; transform-origin: right center; transform: rotate(66deg); }
.gate.open b, .gate.open u { transform: none; }
.gate.shut b, .gate.shut u { background: var(--shut); }
.gate output { position: absolute; z-index: 3; left: .55rem; top: 50%; transform: translateY(-50%); min-width: 1.9rem; padding: .05rem .3rem; border-radius: .2rem; background: #fff; text-align: center; font-size: 1.15rem; font-weight: 600; font-variant-numeric: tabular-nums; }

.mill { position: relative; overflow: hidden; background: var(--deep); }
.mill svg { position: absolute; left: 50%; top: 50%; width: 4.1rem; height: 4.1rem; margin: -2.05rem 0 0 -2.05rem; }
.mill.broken svg { transform: rotate(14deg) translate(4px, 6px); }

/* The bank: a cross for everybody who was sent away, and the ruler. */
.bank { position: relative; height: 2.7rem; margin: 0 4.6rem; overflow: hidden; }
.cross { position: absolute; top: .22rem; width: .42rem; height: .42rem; background: linear-gradient(45deg, transparent 40%, var(--shut) 40% 60%, transparent 60%), linear-gradient(-45deg, transparent 40%, var(--shut) 40% 60%, transparent 60%); }
.ruler { position: absolute; top: .95rem; height: 1.45rem; border: 2px solid var(--ink); border-top: 0; background: #f4e3a6; text-align: center; font-size: .92rem; font-weight: 600; line-height: 1.35rem; white-space: nowrap; }
.ruler.over { border-color: var(--shut); color: #7e1812; }
.under { min-height: 1.6rem; padding: 0 1.25rem; }
.under.over strong { color: #7e1812; }

.after { display: grid; gap: .8rem; margin-top: 1.4rem; padding: 1.1rem 1.25rem; background: #fff; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: .4rem .5rem .4rem 0; border-top: 1px solid #c9d4cf; text-align: left; vertical-align: top; }
thead th { border-top: 0; color: var(--dim); font-weight: 600; }
td:last-child { font: .88rem/1.45 ui-monospace, Menlo, Consolas, monospace; white-space: pre-line; overflow-wrap: anywhere; }
.scroll { overflow-x: auto; }
@media (max-width: 34rem) {
  .canal { grid-template-columns: 3.7rem 1fr 3.4rem; }
  .bank { margin: 0 3.4rem 0 3.7rem; }
  .mill svg { width: 3.1rem; height: 3.1rem; margin: -1.55rem 0 0 -1.55rem; }
  .gate b, .gate u { width: 2.9rem; }
  .gate output { left: .25rem; font-size: 1.05rem; }
  .lane > .row { display: block; }
  .says { text-align: left; }
  table { min-width: 30rem; }
  legend { float: none; width: 100%; }
  td:last-child { font-size: .8rem; }
}
`,
  body: String.raw`
<main>
  <header>
    <h1>Sluice</h1>
    <p class="dim">One rule for all three gates: ten sacks in ten seconds, for each visitor. The baker and the brewer show a key.</p>
    <div class="asks">
      <fieldset id="who"><legend>Who’s coming?</legend>
        <label><input type="radio" name="who" value="stranger" checked> <i class="stranger"></i> A stranger</label>
        <label><input type="radio" name="who" value="baker"> <i class="baker"></i> The baker</label>
        <label><input type="radio" name="who" value="brewer"> <i class="brewer"></i> The brewer</label>
      </fieldset>
      <fieldset id="what"><legend>With what?</legend>
        <label><input type="radio" name="what" value="boat" checked> <i class="small"></i> A boat, one sack</label>
        <label><input type="radio" name="what" value="barge"> <i class="barge"></i> A barge, five sacks</label>
      </fieldset>
    </div>
    <div class="row">
      <button id="one">Send one</button>
      <button id="twenty">Twenty at once</button>
      <button id="flood">Flood for 20 seconds</button>
      <button id="clear" class="quiet">Clear the canals</button>
    </div>
  </header>
  <div id="lanes"></div>
  <section class="after">
    <p id="note" role="status">Send some boats. All three canals get the same ones.</p>
    <div class="scroll" tabindex="0" role="group" aria-label="The same in numbers"><table>
      <thead><tr><th scope="col">Gate</th><th scope="col">Passed</th><th scope="col">Refused</th><th scope="col">Most in 10 s</th><th scope="col">The last answer</th></tr></thead>
      <tbody id="numbers"></tbody>
    </table></div>
  </section>
</main>
`,
  script: String.raw`
const GATES = [
  { id: 'fixed', name: 'The fixed window', how: 'Starts from zero every ten seconds' },
  { id: 'sliding', name: 'The sliding window', how: 'Always looks back ten seconds' },
  { id: 'bucket', name: 'The bucket', how: 'Ten tokens, and a new one each second' }
]
const KEYS = { baker: 'baker-7f3a91', brewer: 'brewer-c04e55' }
const SPAN = 10000 // the ten seconds of the rule
const ROWS = [5, 4, 6, 3, 7, 2, 8, 1, 9, 0] // from the middle of the canal to its banks
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const now = () => performance.now()
const began = now()
let limit = 10
let flooding = 0

function make(tag, name, parent, words) {
  const it = document.createElement(tag)
  if (name) it.className = name
  if (words) it.textContent = words
  parent.append(it)
  return it
}
const picked = name => document.querySelector('input[name=' + name + ']:checked').value

/** A wheel with eight boards, seen from the side. */
const WHEEL = '<svg viewBox="-34 -34 68 68" aria-hidden="true"><g fill="none" stroke="#4b3527" stroke-width="4"><circle r="21"/>' + Array.from({ length: 4 }, (_, i) => '<path d="M-31 0H31" transform="rotate(' + i * 45 + ')"/>').join('') + '</g><circle r="6" fill="#4b3527"/></svg>'

for (const gate of GATES) {
  Object.assign(gate, { passed: [], refused: [], most: null, last: null, turn: 0, busy: Array(10).fill(0) })
  const lane = make('section', 'lane', $('lanes'))
  lane.setAttribute('aria-label', gate.name)
  const top = make('div', 'row', lane)
  const title = make('div', '', top)
  make('h2', '', title, gate.name)
  make('p', 'dim', title, gate.how)
  gate.says = make('p', 'says', top)
  const canal = make('div', 'canal', lane)
  gate.doors = make('div', 'gate', canal)
  make('b', '', gate.doors)
  make('u', '', gate.doors)
  gate.left = make('output', '', gate.doors)
  gate.left.setAttribute('aria-label', 'Sacks left')
  gate.flow = make('div', 'flow', canal)
  gate.drift = make('div', 'drift', gate.flow)
  gate.mill = make('div', 'mill', canal)
  gate.mill.innerHTML = WHEEL
  gate.bank = make('div', 'bank', lane)
  gate.crosses = make('div', 'drift', gate.bank)
  gate.ruler = make('div', 'ruler', gate.bank)
  gate.ruler.hidden = true
  gate.under = make('p', 'under', lane)
  const line = make('tr', '', $('numbers'))
  make('th', '', line, gate.name).scope = 'row'
  gate.cells = [0, 1, 2, 3].map(() => make('td', '', line))
}

// ---- The water ----
/** So many seconds fit on the water, and one that has passed here moves on by this many pixels each millisecond. */
const width = () => GATES[0].flow.clientWidth
const seconds = () => Math.min(26, Math.max(13, width() / 26))
const speed = () => width() / seconds() / 1000

function putBoat(gate, boat) {
  const it = make('div', 'boat ' + boat.who + (boat.sacks > 1 ? ' barge' : ''), gate.drift)
  const long = (it.offsetWidth + 3) / speed()
  let row = ROWS.find(r => gate.busy[r] <= boat.at)
  if (row === undefined) row = gate.busy.indexOf(Math.min(...gate.busy))
  gate.busy[row] = boat.at + long
  it.style.top = 2 + row * 9.4 + '%'
  boat.it = it
}
const place = one => { one.it.style.right = 'calc(100% + ' + (one.at - began) * speed() + 'px)' }

/** The fullest ten seconds that one visitor has had, and when they began. An answer needs a moment to get here, and one takes longer than the other. So the ruler is a little shorter, or it would blame a gate that’s right. */
function fullest(passed) {
  let best = null
  for (const who of new Set(passed.map(b => b.who))) {
    const own = passed.filter(b => b.who === who)
    let sum = 0
    for (let from = 0, to = 0; to < own.length; to++) {
      sum += own[to].sacks
      while (own[to].at - own[from].at >= SPAN - 200) sum -= own[from++].sacks
      if (!best || sum > best.sacks) best = { sacks: sum, from: own[from].at }
    }
  }
  return best
}

function draw() {
  const time = now()
  for (const gate of GATES) {
    const pushed = 'translateX(' + (time - began) * speed() + 'px)'
    gate.drift.style.transform = pushed
    gate.crosses.style.transform = pushed
    const shut = gate.last && gate.last.status === 429 && (gate.last.wait === null || time < gate.last.at + gate.last.wait * 1000)
    gate.doors.className = 'gate' + (time < gate.openUntil ? ' open' : shut ? ' shut' : '')
    say(gate, time, shut)
    const sacks = {} // of the last ten seconds, for each visitor
    for (const b of gate.passed) if (time - b.at < SPAN) sacks[b.who] = (sacks[b.who] || 0) + b.sacks
    const recent = Object.values(sacks).reduce((a, b) => a + b, 0)
    const broken = Object.values(sacks).some(n => n > 2 * limit)
    if (gate.broken !== broken) { gate.broken = broken; gate.mill.classList.toggle('broken', broken); count(gate) }
    if (!broken && recent && !still) { gate.turn = (gate.turn + .25 + recent * .22) % 360; gate.mill.querySelector('g').setAttribute('transform', 'rotate(' + gate.turn + ')') }
    if (gate.most) {
      const end = (time - gate.most.from) * speed()
      gate.ruler.style.left = end - SPAN * speed() + 'px'
      gate.ruler.style.width = SPAN * speed() + 'px'
      gate.ruler.hidden = end - SPAN * speed() > width()
    } else gate.ruler.hidden = true
  }
}
function say(gate, time, shut) {
  const last = gate.last
  const more = last && last.wait !== null ? Math.max(1, Math.ceil((last.at + last.wait * 1000 - time) / 1000)) : null
  const words = !last ? 'Nobody has come yet' : last.status >= 500 ? 'The server broke (' + last.status + ')' : last.status === 0 ? 'No answer' : shut ? (more ? 'Shut. Come back in ' + more + ' s' : 'Shut. It doesn’t say for how long') : last.left === null ? (last.status === 429 ? 'Knock again' : 'Open') : last.status === 429 ? 'Try again now' : last.left + ' of ' + limit + ' left'
  if (gate.says.textContent !== words) { gate.says.textContent = words; gate.says.className = 'says' + (shut || last && (last.status >= 500 || last.status === 0) ? ' no' : '') }
  const left = last && last.left !== null ? String(last.left) : '?'
  if (gate.left.value !== left) gate.left.value = left
}

/** What stands below the canal, and in the table. */
function count(gate) {
  const most = gate.most ? gate.most.sacks : 0
  const over = most > limit
  gate.under.className = 'under' + (over ? ' over' : '')
  gate.under.textContent = ''
  if (most) {
    make('strong', '', gate.under, most + (most === 1 ? ' sack' : ' sacks') + ' in ten seconds, at the most. ')
    gate.under.append(gate.broken ? 'That was too much. The wheel is broken.' : !over ? 'The rule is kept.' : gate.id === 'bucket' ? 'Ten at once, and then only one each second. That’s how a bucket works.' : 'That’s more than ten!')
  }
  gate.ruler.className = 'ruler' + (over ? ' over' : '')
  gate.ruler.textContent = most ? (SPAN * speed() < 110 ? String(most) : most + ' in ten seconds') : ''
  const last = gate.last
  const lines = last ? ['HTTP ' + last.status].concat(last.limit === null ? [] : ['RateLimit-Limit: ' + last.limit], last.left === null ? [] : ['RateLimit-Remaining: ' + last.left], last.wait === null ? [] : ['Retry-After: ' + last.wait]).join('\n') : ''
  ;[gate.passed.length, gate.refused.length, most, lines].forEach((words, i) => { gate.cells[i].textContent = words })
}

// ---- The boats ----
const number = text => text === null || text === '' || isNaN(text) ? null : Number(text)
async function send(gate, who, what) {
  let last
  try {
    const response = await fetch('/mill/' + gate.id + '/' + what, { headers: KEYS[who] ? { 'X-Api-Key': KEYS[who] } : {} })
    await response.text()
    const says = name => number(response.headers.get(name))
    last = { status: response.status, limit: says('RateLimit-Limit'), left: says('RateLimit-Remaining'), wait: says('Retry-After'), at: now() }
  } catch { last = { status: 0, limit: null, left: null, wait: null, at: now() } }
  gate.last = last
  if (last.limit) limit = last.limit
  if (last.status === 200) {
    const boat = { at: last.at, who, sacks: what === 'barge' ? 5 : 1 }
    putBoat(gate, boat)
    place(boat)
    gate.passed.push(boat)
    gate.most = fullest(gate.passed)
    gate.openUntil = last.at + 450
  } else if (last.status === 429) {
    const cross = { at: last.at, who, it: make('i', 'cross', gate.crosses) }
    place(cross)
    gate.refused.push(cross)
  }
  count(gate)
  if (still) draw()
}
const sendAll = () => Promise.all(GATES.map(gate => send(gate, picked('who'), picked('what'))))

/** Says in a sentence what one could see. */
function sum() {
  const [fixed, sliding, bucket] = GATES.map(g => g.most ? g.most.sacks : 0)
  const failed = GATES.find(g => g.last && (g.last.status >= 500 || g.last.status === 0))
  const leaks = [fixed, sliding].map((most, i) => most > limit ? GATES[i].name.toLowerCase() : null).filter(Boolean)
  $('note').textContent = failed ? 'Something broke at ' + failed.name.toLowerCase() + '. Look at the log below the editor.'
    : GATES.every(g => g.broken) ? 'Nobody counts yet, so everything passes, and all three wheels are broken. Build the gates.'
    : GATES.some(g => g.broken) ? 'Where the wheel is broken, the gate is still open to everybody.'
    : fixed > limit && sliding <= limit ? 'The fixed window let ' + fixed + ' sacks through in ten seconds: it had just begun to count from zero. The sliding one never lets more than ' + limit + '.'
    : leaks.length ? 'More than ' + limit + ' sacks in ten seconds, at ' + leaks.join(' and ') + '.'
    : bucket > limit ? 'The bucket gave ten at once, and then one each second. The windows shut until enough time was over.'
    : 'The rule is kept, by all three gates.'
}

function stop() {
  clearInterval(flooding)
  flooding = 0
  $('flood').textContent = 'Flood for 20 seconds'
}
$('one').onclick = async () => { await sendAll(); if (!flooding) sum() }
$('twenty').onclick = async () => { await Promise.all(Array.from({ length: 20 }, sendAll)); if (!flooding) sum() }
$('flood').onclick = () => {
  if (flooding) { stop(); sum(); return }
  const end = now() + 20000
  $('flood').textContent = 'Stop the flood'
  $('note').textContent = 'Five boats each second, at every gate.'
  const next = () => { if (now() < end) sendAll(); else { stop(); sum() } }
  flooding = setInterval(next, 200)
  next()
}
$('clear').onclick = () => {
  if (flooding) stop()
  for (const gate of GATES) {
    gate.passed.concat(gate.refused).forEach(one => one.it.remove())
    Object.assign(gate, { passed: [], refused: [], most: null, busy: Array(10).fill(0) })
    count(gate)
  }
  $('note').textContent = 'The canals are clear. The gates still know what was before.'
}
addEventListener('resize', () => GATES.forEach(gate => { gate.passed.concat(gate.refused).forEach(place); count(gate) }))

/** Whatever has drifted out of sight is taken off the page. The numbers stay. */
setInterval(() => {
  const old = now() - (seconds() + 4) * 1000
  for (const gate of GATES) for (const one of gate.passed.concat(gate.refused)) if (one.at < old && one.it.isConnected) one.it.remove()
}, 2000)

GATES.forEach(count)
if (still) { draw(); setInterval(draw, 500) } else (function turn() { draw(); requestAnimationFrame(turn) })()
`,
})
