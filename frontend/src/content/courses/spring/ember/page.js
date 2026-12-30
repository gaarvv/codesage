// The page of Ember: a hearth. Every key is a coal. It glows when it's used, and cools down while others are.
import { page } from '../../design/page.js'

export default page({
  title: 'Ember',
  style: String.raw`
:root { --main: #ffb765; --ground: #241b19; --text: #f6e8d8; --dim: #c9b3a1; --dark: #150f0e; --paper: #efe3cb; --ink: #36281d; }
body { color: var(--text); }
main { max-width: 64rem; }
header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .2rem 1.5rem; }
h2 { margin: 0; font-size: 1.15rem; }
button { background: var(--main); color: #2a1609; }
button.quiet { color: var(--main); }
button:disabled { opacity: .45; cursor: default; }
#state { margin: 0; color: var(--dim); font-variant-numeric: tabular-nums; }
#hearth { display: grid; grid-template-columns: repeat(var(--across), minmax(0, 1fr)); gap: .5rem; margin: 1rem 0; padding: .9rem; border-radius: 1.2rem; background: var(--dark); list-style: none; }
#hearth li { height: 4.7rem; }
/* 24 places, in full rows. */
:root { --across: 3; }
@media (min-width: 26rem) { :root { --across: 4; } }
@media (min-width: 38rem) { :root { --across: 6; } }
@media (min-width: 46rem) { :root { --across: 8; } }
.coal, .cold { width: 100%; height: 100%; border-radius: var(--shape); }
.cold { border: 2px solid #3a2c28; }
.coal { position: relative; display: grid; align-content: center; gap: .1rem; padding: .3rem .55rem; overflow: hidden; color: var(--on); background: radial-gradient(ellipse at 45% 35%, var(--hot), var(--rim)); box-shadow: 0 0 var(--glow) var(--rim); line-height: 1.2; text-align: center; transition: box-shadow .5s, transform .5s; }
.coal:hover { transform: scale(1.04); }
.coal.new { animation: flare .7s ease-out; }
.coal.ash { color: #dcd4cf; background: repeating-linear-gradient(115deg, #57504d 0 5px, #4b4542 5px 10px); box-shadow: none; }
.coal b, .coal span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.coal b { font-size: .95rem; }
.coal span { font: .8rem/1.3 ui-monospace, Menlo, Consolas, monospace; }
.coal i { font-style: normal; font-size: .78rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.dark .coal { animation: out .5s ease-in both; animation-delay: calc(var(--i) * 18ms); }
.back .coal { animation: lit .6s ease-out both; animation-delay: calc(var(--late) * 60ms); }
@keyframes flare { from { filter: brightness(1.9); transform: scale(1.1); } }
@keyframes out { to { filter: brightness(.12) saturate(0); } }
@keyframes lit { from { filter: brightness(.12) saturate(0); } 60% { filter: brightness(1.6); } }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.below { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap: 1.2rem; margin-top: 1.2rem; }
.screen { display: flex; flex-direction: column; height: 19rem; margin-top: .5rem; border-radius: .7rem; background: var(--dark); font: .93rem/1.5 ui-monospace, Menlo, Consolas, monospace; }
#said { flex: 1; margin: 0; padding: .7rem .9rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
#said b { font-weight: 400; color: var(--main); }
#said em { font-style: normal; color: #ff9d85; }
.screen form { display: flex; align-items: center; gap: .5rem; padding: .5rem .9rem; border-top: 1px solid #44332d; color: var(--main); }
.screen form:focus-within { outline: 3px solid var(--main); outline-offset: 2px; border-radius: 0 0 .7rem .7rem; }
.screen input { flex: 1; min-width: 0; padding: .3rem 0; border: 0; outline: 0; background: none; color: var(--text); }
#chips { margin-top: .6rem; }
#chips button { padding: .35rem .7rem; font: .86rem/1.4 ui-monospace, Menlo, Consolas, monospace; }
.sheet { height: 19rem; margin: .5rem 0 .6rem; padding: .7rem .9rem; overflow: auto; border-radius: .2rem; background: var(--paper); color: var(--ink); font: .86rem/1.55 ui-monospace, Menlo, Consolas, monospace; }
.sheet p { margin: 0; padding-left: 1.2rem; text-indent: -1.2rem; overflow-wrap: anywhere; }
.sheet b { color: #8c2f10; }
.sheet .empty { padding: 0; text-indent: 0; font: 1rem/1.5 system-ui, sans-serif; }
.pair { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .7rem; }
label { display: flex; align-items: center; gap: .4rem; }
label input { width: 1.1rem; height: 1.1rem; accent-color: var(--main); }
#note { min-height: 1.5rem; margin: .7rem 0 0; }
`,
  body: String.raw`
<main>
  <header><h1>Ember</h1><p id="state">Lighting the fire …</p></header>
  <ul id="hearth" aria-label="What’s in the memory, last used first"></ul>
  <div class="row">
    <button id="wait" class="quiet">Wait 10 seconds</button>
    <button id="sweep" class="quiet">Sweep the ashes</button>
    <button id="rush" class="quiet">500 visitors at once</button>
    <span class="pair"><button id="plug">Pull the plug</button>
    <label><input type="checkbox" id="torn"> while it’s writing</label></span>
  </div>
  <p id="note" role="status"></p>
  <div class="below">
    <section aria-labelledby="ask">
      <h2 id="ask">Give it a command</h2>
      <div class="screen">
        <pre id="said" tabindex="0" aria-label="What was said so far" aria-live="polite"></pre>
        <form id="type"><label for="line">ember&gt;</label><input id="line" autocomplete="off" autocapitalize="off" spellcheck="false"></form>
      </div>
      <div class="row" id="chips"></div>
    </section>
    <section aria-labelledby="log">
      <h2 id="log">What’s on the paper</h2>
      <div class="sheet" id="paper" tabindex="0" role="group" aria-labelledby="log"></div>
      <button id="anew" class="quiet">Write it anew</button>
    </section>
  </div>
</main>
`,
  script: String.raw`
// From a coal that was used just now to one that nobody has touched for a long time.
const HEAT = [['#ffe9a8', '#ff9a2e', '#2a1206', '26px'], ['#ffcf73', '#f27a1c', '#2a1206', '18px'], ['#ffae56', '#d9531a', '#250d04', '11px'], ['#c4481f', '#8e2a14', '#fff3e6', '6px'], ['#8a2f1c', '#5b1c13', '#ffe8d8', '3px'], ['#5e2a20', '#3c1b16', '#f5d9c8', '0px']]
const SHAPES = ['46% 54% 50% 50% / 58% 48% 52% 42%', '55% 45% 42% 58% / 48% 56% 44% 52%', '42% 58% 56% 44% / 50% 44% 56% 50%', '52% 48% 45% 55% / 44% 58% 42% 56%']
const shapeOf = key => SHAPES[[...key].reduce((sum, c) => sum + c.charCodeAt(0), 0) % SHAPES.length]
const past = []
let back = 0
let now = null
let shown = new Set()

function make(tag, words, parent) {
  const it = document.createElement(tag)
  it.textContent = words
  parent.append(it)
  return it
}

function draw(look) {
  now = look
  const places = Math.max(look.most, look.items.length)
  $('state').textContent = look.items.length + ' of ' + look.most + ' places taken, ' + look.drawers + ' drawers, ' + look.paper + ' bytes on the paper'
  const had = document.activeElement && document.activeElement.dataset.key
  $('hearth').replaceChildren()
  for (let i = 0; i < places; i++) {
    const place = make('li', '', $('hearth'))
    const item = look.items[i]
    const it = make(item ? 'button' : 'div', '', place)
    it.className = item ? 'coal' : 'cold'
    if (!item) { it.style.setProperty('--shape', SHAPES[i % 4]); continue }
    const over = item.left !== null && item.left <= 0
    const [hot, rim, on, glow] = HEAT[Math.min(HEAT.length - 1, Math.floor(i / Math.max(4, look.most / HEAT.length)))]
    for (const [name, value] of Object.entries({ shape: shapeOf(item.key), hot, rim, on, glow, i, late: look.items.length - i })) it.style.setProperty('--' + name, value)
    if (over) it.classList.add('ash')
    if (i === 0 && !shown.has(item.key)) it.classList.add('new')
    it.dataset.key = item.key
    it.title = over ? item.key + ' is over, but still takes up room' : (item.kind === 'list' ? 'LRANGE ' + item.key + ' 0 -1' : 'GET ' + item.key)
    make('b', item.key, it)
    make('span', item.kind === 'list' ? '[' + item.value + ']' : item.value, it)
    if (item.left !== null) make('i', over ? 'over' : item.left + ' s left', it)
    it.onclick = () => say(item.kind === 'list' ? 'LRANGE ' + quoted(item.key) + ' 0 -1' : 'GET ' + quoted(item.key))
    if (had === item.key) it.focus()
  }
  shown = new Set(look.items.slice(0, 1).map(item => item.key))
}

const quoted = word => /[\s"]/.test(word) || word === '' ? '"' + word + '"' : word

async function look() {
  draw(await call('GET', '/api/memory'))
  const { raw } = await call('GET', '/api/paper')
  const sheet = $('paper')
  sheet.replaceChildren()
  // Each command begins with a star at the beginning of a line.
  const commands = raw.split(/(?=^\*\d+\r\n\$)/m).filter(Boolean)
  if (commands.length > 60) make('p', '… and ' + (commands.length - 60) + ' more before', sheet)
  for (const command of commands.slice(-60)) {
    const line = make('p', '', sheet)
    for (const part of command.split('\r\n').slice(0, -1)) {
      make(/^[*$]-?\d+$/.test(part) ? 'span' : 'b', part, line)
      line.append(' ')
    }
    if (!command.endsWith('\r\n')) make('b', command.split('\r\n').pop() + ' ✂', line)
  }
  if (!raw) make('p', 'Nothing yet. In step 8, every command that changes something ends up here.', sheet).className = 'empty'
  sheet.scrollTop = sheet.scrollHeight
}

/** Whatever goes wrong is said below the hearth. */
const tell = words => { $('note').textContent = words }
const job = work => async () => { tell(''); try { await work(); await look() } catch (problem) { tell(problem.message) } }

async function say(line) {
  if (!line.trim()) return
  past.push(line)
  back = past.length
  await job(async () => {
    const { says } = await call('POST', '/api/command', { line })
    make('b', 'ember> ' + line + '\n', $('said'))
    make(says.startsWith('(error)') ? 'em' : 'span', says + '\n', $('said'))
    $('said').scrollTop = $('said').scrollHeight
  })()
}

$('type').onsubmit = event => { event.preventDefault(); const line = $('line').value; $('line').value = ''; say(line) }
// The arrow keys bring back what was typed before, as in every terminal.
$('line').onkeydown = event => {
  const way = { ArrowUp: -1, ArrowDown: 1 }[event.key]
  if (!way) return
  event.preventDefault()
  back = Math.max(0, Math.min(past.length, back + way))
  $('line').value = past[back] || ''
}
const NAMES = ['ada', 'bo', 'cleo', 'dan', 'eva', 'finn', 'gus', 'hana', 'ivo', 'jun', 'kai', 'lea', 'max', 'nia', 'otto', 'pia', 'quin', 'rosa', 'sam', 'tea', 'uma', 'vic', 'wim', 'xena', 'yara', 'zoe']
let next = 0
const CHIPS = [
  ['SET', () => { const name = NAMES[next % NAMES.length]; next++; return 'SET ' + name + ' ' + (18 + next * 7 % 60) }],
  ['SET … EX', () => 'SET code:' + (1000 + next++ * 37 % 9000) + ' secret EX ' + (10 + next % 3 * 10)],
  ['INCR', () => 'INCR visitors'], ['LPUSH', () => 'LPUSH queue ' + NAMES[next++ % NAMES.length]], ['KEYS', () => 'KEYS *'], ['PING', () => 'PING'],
]
for (const [name, line] of CHIPS) { const chip = make('button', name, $('chips')); chip.className = 'quiet'; chip.onclick = () => say(line()) }

$('wait').onclick = job(() => call('POST', '/api/clock/10'))
$('sweep').onclick = job(async () => { const many = await call('POST', '/api/sweep'); tell(many === 1 ? 'One was over, and is gone now.' : many + ' were over, and are gone now.') })
$('rush').onclick = job(async () => { const { says } = await call('POST', '/api/rush/500'); tell('500 more visitors have come. The counter says ' + says.replace(/"/g, '') + '.') })
$('anew').onclick = () => say('BGREWRITEAOF')
const pause = ms => new Promise(done => setTimeout(done, ms))
$('plug').onclick = job(async () => {
  const hearth = $('hearth')
  const before = now.items.length
  $('plug').disabled = true
  try {
    hearth.className = 'dark'
    await pause(1100)
    draw(await call('POST', '/api/crash?lost=' + ($('torn').checked ? 3 : 0)))
    hearth.className = 'back'
    const after = now.items.length
    tell(before === 0 ? 'It was empty, and it still is.' : after === 0 ? 'The power is back, but everything is gone.' : 'The power is back, and so ' + (after === 1 ? 'is one key' : 'are ' + after + ' keys') + '. Before, it was ' + before + '.')
    await pause(700 + after * 60)
  } finally { hearth.className = ''; $('plug').disabled = false }
})
job(async () => {})()
// Where time is running out, it can be seen.
setInterval(async () => { if (now && !document.hidden && !$('hearth').className && now.items.some(item => item.left > 0)) draw(await call('GET', '/api/memory')) }, 1000)
`,
})
