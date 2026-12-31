// The page of Jukebox: a diner. The chosen record lies on the turntable, seen from above: each groove is a partition, each
// light an event, and the pins show how far the dancers have got. The dancers are real members of a group, played by the page.
import { page } from '../../design/page.js'

export default page({
  title: 'Jukebox',
  style: String.raw`
:root { --main: #a80f2b; --ground: #bfe0d5; --ink: #1b2325; --dim: #47565a; --line: #b4c3c3; --vinyl: #16171b; --chrome: #e9eef0; --paper: #fdfefd; --mint: #8fe3c8; --cherry: #c5122f;
  --ann: #c23a5e; --bo: #2a6fb5; --cy: #8a5a00; }
body { color: var(--ink); font-family: 'Avenir Next', Avenir, 'Century Gothic', 'URW Gothic', Futura, 'Trebuchet MS', system-ui, sans-serif; }
main { max-width: 62rem; padding: 0 0 2rem; }
h1 { font-size: 2.3rem; font-weight: 700; letter-spacing: -.02em; }
h2 { margin: 0; font-size: 1.1rem; line-height: 1.3; }
p { margin: 0; }
button:hover:not(:disabled) { background: #870a20; }
button.quiet:hover:not(:disabled) { background: #f6e4e7; }
button:disabled { opacity: .45; cursor: default; }
[hidden] { display: none !important; }
.dim { color: var(--dim); }

/* The front of the box: chrome, and tubes with bubbles. */
.box { position: relative; padding: 1.1rem 1.4rem 1.2rem; background: linear-gradient(#fbfdfd, #c9d3d6 45%, #f3f7f8 55%, #aebabe); border-bottom: 5px solid var(--cherry); transition: filter .3s; }
.tube { position: absolute; top: 0; bottom: 0; width: 16px; overflow: hidden; background: linear-gradient(90deg, #d9482b, #ffb45e 45%, #d9482b); }
.tube.left { left: 0; } .tube.right { right: 0; background: linear-gradient(90deg, #167a68, #8fe3c8 45%, #167a68); }
.tube i { position: absolute; left: 4px; bottom: -10px; width: 7px; height: 7px; border-radius: 50%; background: rgba(255, 255, 255, .75); animation: rise 3.4s linear infinite; }
.tube i:nth-child(2) { left: 6px; animation-delay: 1.1s; } .tube i:nth-child(3) { left: 3px; animation-delay: 2.3s; }
@keyframes rise { to { transform: translateY(-13rem); } }
.dark .box, .dark .deck { filter: brightness(.25) saturate(.3); }

/* The strips with the titles, as in every jukebox. */
.strips { display: flex; flex-wrap: wrap; gap: .55rem; margin-top: .8rem; }
.strip { display: grid; min-width: 9.5rem; padding: .3rem .8rem; border: 1px solid #8d9a9e; border-left: 6px solid var(--cherry); border-radius: 3px; background: var(--paper); color: var(--ink); font-weight: 600; text-align: left; }
.strip:hover:not(:disabled) { background: #fff3f4; }
.strip small { color: var(--dim); font-weight: 400; }
.strip[aria-pressed=true] { background: var(--ink); color: #fff; } .strip[aria-pressed=true] small { color: #cfd8da; }

.deck { display: grid; grid-template-columns: minmax(0, 11fr) minmax(0, 10fr); gap: 1.4rem; align-items: start; padding: 1.2rem 1.4rem 1rem; transition: filter .3s; }
#record { display: block; width: 100%; height: auto; }
#record .dot { cursor: pointer; }
#label { transform-origin: 210px 210px; }
.spin { animation: spin .9s ease-out; }
@keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }
.side { display: grid; gap: 1rem; min-width: 0; }
.side form { display: grid; gap: .6rem; }
.pick { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
label { display: grid; gap: .15rem; min-width: 0; font-size: .92rem; }
select, input[type=text] { width: 100%; min-width: 0; }
.row { display: flex; flex-wrap: wrap; gap: .5rem; }
.row button { padding: .45rem .8rem; }
#card { min-height: 3.4rem; padding: .6rem .8rem; background: var(--paper); border-left: 4px solid var(--mint); }
#said { padding: .55rem 1.4rem; background: #fbe6e9; color: #8c0d24; font-weight: 600; }

.floor { padding: 1rem 1.4rem 1.2rem; background: conic-gradient(#1b2325 25%, #eef3f2 0 50%, #1b2325 0 75%, #eef3f2 0) 0 0 / 28px 28px; }
.dancers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .8rem; }
.dancer { display: grid; justify-items: center; align-content: start; gap: .25rem; padding: .7rem .6rem .8rem; background: var(--paper); text-align: center; }
.dancer svg { width: 3.2rem; height: 4.2rem; }
.dancer strong { color: var(--who); font-size: 1.1rem; }
.dancer p { min-height: 3rem; font-size: .92rem; line-height: 1.35; }
.dancer.here svg { animation: sway 1.1s ease-in-out infinite alternate; transform-origin: 50% 100%; }
.dancer.asleep svg { transform: rotate(16deg); opacity: .65; } .dancer.away svg { opacity: .22; }
@keyframes sway { from { transform: rotate(-6deg); } to { transform: rotate(6deg); } }
.dancer .row { justify-content: center; } .dancer button { padding: .35rem .7rem; }

.rest { display: grid; gap: 1rem; padding: 1.1rem 1.4rem 0; }
.panel { min-width: 0; padding: .9rem 1.05rem 1rem; background: var(--paper); }
.scroll { position: relative; overflow-x: auto; }
table { width: 100%; margin-top: .4rem; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: .35rem .8rem .35rem 0; border-top: 1px solid var(--line); text-align: left; font-weight: 400; vertical-align: top; }
thead th { border-top: 0; color: var(--dim); }
.file { display: inline-block; margin: 0 .3rem .15rem 0; padding: 0 .45rem; border: 1px solid #8d9a9e; border-radius: 2px; background: #eef3f3; }
.file:last-child { border-color: #167a68; background: #d9f2ea; }
#press { display: flex; flex-wrap: wrap; align-items: end; gap: .7rem; margin-top: .5rem; }
#press label:first-child { flex: 1 1 9rem; } #press .tick { display: flex; align-items: center; gap: .45rem; min-height: 2.6rem; }
#press input[type=checkbox] { width: 1.1rem; height: 1.1rem; margin: 0; accent-color: var(--main); }
summary { cursor: pointer; color: var(--main); font-weight: 600; }

@media (max-width: 40rem) {
  .box { padding: .9rem 1.5rem 1rem; } h1 { font-size: 1.9rem; }
  .deck { grid-template-columns: 1fr; gap: .9rem; padding: .9rem .85rem; } #said { padding-inline: .85rem; }
  .floor { padding: .8rem .6rem; } .dancers { gap: .45rem; } .dancer { padding: .5rem .3rem .6rem; } .dancer p { font-size: .85rem; min-height: 3.6rem; } .dancer button { padding: .3rem .45rem; font-size: .88rem; }
  .rest { padding: .85rem .85rem 0; }
}
`,
  body: String.raw`
<main id="diner">
  <header class="box">
    <div class="tube left" aria-hidden="true"><i></i><i></i><i></i></div><div class="tube right" aria-hidden="true"><i></i><i></i><i></i></div>
    <h1>Jukebox</h1>
    <p>Whatever is played here stays on the record. Each dancer hears it when they’re ready.</p>
    <div class="strips" id="strips"></div>
  </header>
  <p id="said" role="alert" hidden></p>
  <section class="deck" aria-label="The turntable">
    <svg id="record" viewBox="0 0 420 420" aria-hidden="true"></svg>
    <div class="side">
      <form id="play">
        <div class="pick">
          <label>Table<select id="table"></select></label>
          <label>Song<select id="song"></select></label>
        </div>
        <div class="row"><button>Play it</button><button type="button" class="quiet" id="busy">A busy evening</button><button type="button" class="quiet" id="twice">Send one twice</button></div>
      </form>
      <p id="card" aria-live="polite">Tap a light on the record to see which song it is, and what else that table has wished for.</p>
      <div class="row"><button class="quiet" id="crash">Pull the plug</button><button class="quiet" id="tear">Pull it while it’s writing</button><button class="quiet" id="hour">Two hours pass</button><button class="quiet" id="sweep">Clear up</button></div>
    </div>
  </section>
  <section class="floor" aria-label="The dancers"><div class="dancers" id="dancers"></div></section>
  <div class="rest">
    <section class="panel"><h2>Grooves and files</h2><div class="scroll" tabindex="0" role="region" aria-label="Grooves and files"><table>
      <thead><tr><th scope="col">Groove</th><th scope="col">Songs</th><th scope="col">Files, by their first song</th></tr></thead><tbody id="grooves"></tbody></table></div></section>
    <section class="panel"><h2>How far behind are the groups?</h2><div class="scroll" tabindex="0" role="region" aria-label="Groups"><table>
      <thead><tr><th scope="col">Group</th><th scope="col">Record</th><th scope="col">Groove</th><th scope="col">Goes on with</th><th scope="col">Still to hear</th></tr></thead><tbody id="needles"></tbody></table></div></section>
    <section class="panel"><h2>Press a new record</h2>
      <form id="press"><label>Name<input type="text" id="name" required pattern="[a-zA-Z0-9._\-]+" value="wishes" autocomplete="off" spellcheck="false"></label>
        <label>Grooves<select id="count"><option>1</option><option>2</option><option selected>3</option><option>4</option></select></label>
        <label class="tick"><input type="checkbox" id="compacted">Only each table’s last wish counts</label><button>Press it</button></form></section>
    <details class="panel"><summary>All songs on this record in a table</summary><div class="scroll" tabindex="0" role="region" aria-label="All songs"><table>
      <thead><tr><th scope="col">Groove</th><th scope="col">Number</th><th scope="col">Table</th><th scope="col">Song</th></tr></thead><tbody id="all"></tbody></table></div></details>
  </div>
</main>
`,
  script: String.raw`
const SONGS = ['Rosalie', 'Moonlight on Main', 'Cherry Soda', 'Two More Miles', 'Blue Umbrella', 'Hey, Ruth', 'The Last Bus', 'Sugar Shaker']
const TABLES = [1, 2, 3, 4, 5, 6, 7, 8].map(n => 'table-' + n)
const SHOWN = 40 // So many of the latest songs fit onto one groove.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
let topics = []
let groups = []
let chosen = 'songs'
let lights = [] // The songs of each groove, as far as they're shown.
let marked = null
let me = null // Who the page is when it sends something twice, and its next number on each record.
const dancers = ['Ann', 'Bo', 'Cy'].map(name => ({ name, who: 'var(--' + name.toLowerCase() + ')', state: 'away', seat: null, words: 'Isn’t here yet.' }))

function el(tag, attributes, ...children) {
  const it = document.createElementNS(/^(svg|g|circle|path|text|line)$/.test(tag) ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag)
  for (const [name, value] of Object.entries(attributes || {})) if (value !== null && value !== false) it.setAttribute(name, value)
  it.append(...children)
  return it
}
const tell = words => { $('said').textContent = words; $('said').hidden = !words }
const note = words => { $('card').textContent = words }
const nice = key => (key ? key.replace('table-', 'Table ') : 'Nobody')
const topic = () => topics.find(t => t.name === chosen)
const job = work => async event => { if (event) event.preventDefault(); tell(''); try { await work() } catch (problem) { tell(problem.message) } await look() }

// ---- The record ----
const radius = (i, count) => 186 - (i + .5) * (104 / count)
const spot = (r, slot) => { const a = (slot + .5) / (SHOWN + 1) * 2 * Math.PI - Math.PI / 2; return [210 + r * Math.cos(a), 210 + r * Math.sin(a), a] }
const base = groove => Math.max(groove.start, groove.end - SHOWN)

function drawRecord() {
  const now = topic()
  const svg = $('record')
  if (!now) return svg.replaceChildren()
  const parts = [el('circle', { cx: 210, cy: 210, r: 206, fill: '#c3ced1' }), el('circle', { cx: 210, cy: 210, r: 200, fill: 'var(--vinyl)' })]
  for (let r = 74; r < 198; r += 4) parts.push(el('circle', { cx: 210, cy: 210, r, fill: 'none', stroke: '#24262c' }))
  const needles = (groups.find(g => g.name === 'dancers') || { needles: [] }).needles.filter(n => n.topic === chosen)
  now.partitions.forEach((groove, i) => {
    const r = radius(i, now.partitions.length)
    const needle = needles.find(n => n.partition === i)
    parts.push(el('circle', { cx: 210, cy: 210, r, fill: 'none', stroke: '#3a3d45', 'stroke-width': 2 }))
    for (const song of lights[i] || []) {
      const [x, y] = spot(r, song.offset - base(groove))
      const heard = needle && song.offset < needle.offset
      const same = marked && marked.key !== null && marked.key === song.key
      const dot = el('circle', { class: 'dot', cx: x, cy: y, r: same ? 6 : 4.4, fill: heard ? '#6d747d' : 'var(--mint)', stroke: same ? '#ffd24a' : 'transparent', 'stroke-width': same ? 2.5 : 8 })
      dot.onclick = () => { marked = song; note(nice(song.key) + ' wished for “' + song.value + '”. It’s number ' + song.offset + ' in groove ' + i + (song.key ? ', and so is everything else from this table.' : '.')); draw() }
      parts.push(dot)
    }
    if (needle) {
      const holder = dancers.find(d => d.seat && d.state === 'here' && d.seat.places.some(p => p.topic === chosen && p.partition === i))
      const slot = Math.min(SHOWN, Math.max(0, needle.offset - base(groove))) - .5
      const [x1, y1, a] = spot(r - 9, slot)
      const [x2, y2] = spot(r + 9, slot)
      parts.push(el('line', { x1, y1, x2, y2, stroke: '#fff', 'stroke-width': 2.5 }), el('circle', { cx: 210 + (r + 11) * Math.cos(a), cy: 210 + (r + 11) * Math.sin(a), r: 8, fill: holder ? holder.who : '#59656b', stroke: '#fff', 'stroke-width': 1.5 }))
      if (holder) parts.push(el('text', { x: 210 + (r + 11) * Math.cos(a), y: 210 + (r + 11) * Math.sin(a) + 3.8, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#fff' }, holder.name[0]))
    }
  })
  const label = el('g', { id: 'label' }, el('circle', { cx: 210, cy: 210, r: 66, fill: 'var(--cherry)' }), el('circle', { cx: 210, cy: 210, r: 60, fill: 'none', stroke: '#f3a9b5' }))
  label.append(el('text', { x: 210, y: 192, 'text-anchor': 'middle', 'font-size': chosen.length > 11 ? 12 : 18, 'font-weight': 700, fill: '#fff' }, chosen.length > 16 ? chosen.slice(0, 15) + '…' : chosen),
    el('text', { x: 210, y: 240, 'text-anchor': 'middle', 'font-size': 12, fill: '#fff' }, now.partitions.reduce((sum, p) => sum + p.end - p.start, 0) + ' songs'), el('circle', { cx: 210, cy: 210, r: 7, fill: 'var(--chrome)' }))
  svg.replaceChildren(...parts, label)
}
const spin = () => { const label = $('label'); if (label && !calm) label.classList.add('spin') }

// ---- Everything else ----
const cells = (...all) => el('tr', {}, ...all.map(c => el('td', {}, ...[].concat(c))))
const rows = (id, all, columns, otherwise) => $(id).replaceChildren(...(all.length ? all : [el('tr', {}, el('td', { colspan: columns, class: 'dim' }, otherwise))]))

function draw() {
  const focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.record
  $('strips').replaceChildren(...topics.map(t => {
    const strip = el('button', { type: 'button', class: 'strip', 'aria-pressed': String(t.name === chosen), 'data-record': t.name }, t.name, el('small', {}, t.partitions.length + (t.partitions.length === 1 ? ' groove' : ' grooves') + (t.compacted ? ', last wishes only' : '')))
    strip.onclick = job(async () => { chosen = t.name; marked = null; for (const d of dancers) if (d.state === 'here') d.seat = null })
    return strip
  }))
  if (focused) { const strip = [...$('strips').children].find(s => s.dataset.record === focused); if (strip) strip.focus() }
  drawRecord()
  const now = topic()
  rows('grooves', (now ? now.partitions : []).map(p => cells(String(p.number), p.end === p.start ? 'none' : p.start + ' to ' + (p.end - 1), p.files.map(f => el('span', { class: 'file' }, String(Number(f.slice(-24, -4))))))), 3, 'No record yet.')
  rows('needles', groups.flatMap(g => g.needles.map(n => cells(g.name, n.topic, String(n.partition), 'number ' + n.offset, String(n.lag)))), 5, 'No needle has been put down yet. Let somebody come in to dance.')
  rows('all', lights.flatMap((songs, i) => songs.map(s => cells(String(i), String(s.offset), nice(s.key), s.value === null ? 'nothing any more' : s.value))), 4, 'It’s still empty.')
  for (const d of dancers) {
    d.it.className = 'dancer ' + d.state
    d.it.querySelector('p').textContent = d.words
    const [come, nap] = d.it.querySelectorAll('button')
    come.textContent = d.state === 'away' ? 'Come in' : 'Go home'
    nap.textContent = d.state === 'asleep' ? 'Wake up' : 'Fall asleep'
    nap.disabled = d.state === 'away'
  }
}

let looking = false
async function look() {
  if (looking) return
  looking = true
  try {
    topics = await call('GET', '/topics')
    if (!topic() && topics.length) chosen = topics[0].name
    const now = topic()
    lights = now ? await Promise.all(now.partitions.map(p => (p.end > p.start ? call('GET', '/topics/' + now.name + '/' + p.number + '/events?from=' + base(p) + '&max=' + SHOWN).catch(() => []) : []))) : []
    groups = await call('GET', '/groups')
    draw()
  } catch (problem) { tell(problem.message) } finally { looking = false }
}

// ---- The dancers. Each of them does what a real consumer does: join, show that it's alive, read, put the needle down. ----
async function dance(d) {
  if (d.state !== 'here' || !topic() || d.busy) return
  d.busy = true
  const at = '/groups/dancers/members'
  try {
    if (!d.seat) {
      d.seat = await call('POST', at, { member: d.name, topics: [chosen], session: 5000 })
      const mine = d.seat.places.map(p => p.partition)
      d.words = mine.length ? 'Dances to ' + (mine.length === 1 ? 'groove ' : 'grooves ') + mine.join(' and ') + '.' : 'There’s no groove left.'
    }
    const { generation, places } = d.seat
    const answer = await fetch(at + '/' + d.name + '/heartbeat?generation=' + generation, { method: 'POST' })
    if (!answer.ok) { d.seat = null; d.words = 'The grooves are dealt anew.'; return }
    for (const place of places) {
      const group = await call('GET', '/groups/dancers')
      const needle = group.needles.find(n => n.topic === place.topic && n.partition === place.partition)
      const groove = topics.find(t => t.name === place.topic).partitions[place.partition]
      const from = needle ? needle.offset : groove.start
      const songs = await call('GET', '/topics/' + place.topic + '/' + place.partition + '/events?from=' + Math.max(from, groove.start) + '&max=2')
      if (from < groove.start) d.words = 'Missed ' + (groove.start - from) + ' songs. They were cleared away.'
      if (!songs.length) continue
      const last = songs[songs.length - 1]
      d.words = 'Groove ' + place.partition + ': “' + last.value + '”'
      await call('POST', '/groups/dancers/needles', { topic: place.topic, partition: place.partition, offset: last.offset + 1, member: d.name, generation })
    }
  } catch (problem) { d.seat = null; d.words = 'Lost the beat.' } finally { d.busy = false }
}

for (const d of dancers) {
  const figure = el('svg', { viewBox: '0 0 48 64', 'aria-hidden': 'true' }, el('circle', { cx: 24, cy: 10, r: 7.5, fill: d.who }), el('path', { d: 'M17 24a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v17H17Z', fill: d.who }), el('path', { d: 'M20 40l-5 20M28 40l6 10-3 10M18 23 6 14M30 23l12-8', stroke: d.who, 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }))
  const come = el('button', { type: 'button' }, 'Come in')
  const nap = el('button', { type: 'button', class: 'quiet' }, 'Fall asleep')
  come.onclick = job(async () => {
    if (d.state === 'away') { d.state = 'here'; d.words = 'Looks for a place.'; await dance(d); return }
    d.state = 'away'; d.seat = null; d.words = 'Has gone home.'
    await call('DELETE', '/groups/dancers/members/' + d.name)
  })
  nap.onclick = job(async () => { if (d.state === 'asleep') { d.state = 'here'; d.words = 'Is awake again.' } else { d.state = 'asleep'; d.words = 'Zzz. After five seconds, the others take over.' } })
  d.it = el('div', { class: 'dancer away', style: '--who: ' + d.who }, figure, el('strong', {}, d.name), el('p', {}), el('div', { class: 'row' }, come, nap))
  $('dancers').append(d.it)
}

// ---- The buttons ----
$('table').append(...TABLES.map(t => el('option', { value: t }, nice(t))))
$('song').append(...SONGS.map(s => el('option', {}, s)))
const wish = (key, value, more) => call('POST', '/topics/' + chosen + '/events', { key, value, ...more })
const any = list => list[Math.floor(Math.random() * list.length)]
/** Whether the box has really written it down, or only said so. */
const isThere = async ({ partition, offset }) => (await call('GET', '/topics')).find(t => t.name === chosen).partitions[partition].end > offset
const EMPTY = 'The box said number 0, but there’s nothing on the record yet. That’s what your Segment is for.'
$('play').onsubmit = job(async () => {
  const { partition, offset } = await wish($('table').value, $('song').value)
  if (!await isThere({ partition, offset })) return note(EMPTY)
  marked = { key: $('table').value }
  note(nice($('table').value) + ' gets number ' + offset + ' in groove ' + partition + '. Every wish from this table ends up there, one after the other.')
  setTimeout(spin, 60)
})
$('busy').onclick = job(async () => { for (let i = 0; i < 40; i++) await wish(any(TABLES), any(SONGS)); note('Forty songs in one go. The dancers need a while.') })
$('twice').onclick = job(async () => {
  if (!me) me = { sender: await call('POST', '/senders'), next: {} }
  const number = me.next[chosen] || 0
  const sent = [$('song').value, { sender: me.sender, number }]
  const first = await wish(TABLES[4], ...sent)
  const second = await wish(TABLES[4], ...sent)
  me.next[chosen] = number + 1
  if (!await isThere(second)) return note(EMPTY)
  marked = { key: TABLES[4] }
  note(first.offset === second.offset ? 'Table 5 didn’t hear an answer, and sent “' + sent[0] + '” again. Both times, the box said number ' + first.offset + ': it’s on the record once.' : 'Table 5 sent “' + sent[0] + '” again, and now it’s on the record twice: number ' + first.offset + ' and ' + second.offset + '.')
})
const plug = (query, words) => job(async () => {
  $('diner').classList.add('dark')
  try { await call('POST', '/box/crash' + query); await new Promise(done => setTimeout(done, 700)); for (const d of dancers) d.seat = null; note(words) } finally { $('diner').classList.remove('dark') }
})
$('crash').onclick = plug('', 'The power was gone, and it’s back. Is everything still on the record?')
$('tear').onclick = plug('?lost=9&zeros=9', 'The power went while the box was writing. The last thing it wrote is broken, and nothing else should be.')
$('hour').onclick = job(async () => { await call('POST', '/box/clock/7200'); note('It’s two hours later. Songs older than one hour may go now, when you clear up.') })
$('sweep').onclick = job(async () => { const gone = await call('POST', '/box/sweep'); note(gone ? gone + ' events have been cleared away, some of them old places of needles.' : 'There was nothing to clear away. The file that’s being written to always stays.') })
$('press').onsubmit = job(async () => {
  const name = $('name').value
  await call('POST', '/topics', { name, partitions: Number($('count').value), compacted: $('compacted').checked })
  chosen = name; marked = null
  for (const d of dancers) if (d.state === 'here') d.seat = null
})

async function start() {
  await look()
  if (!topics.length) { try { await call('POST', '/topics', { name: 'songs', partitions: 3 }) } catch (problem) { tell(problem.message) } await look() }
  let turn = 0
  setInterval(async () => { const d = dancers[turn++ % 3]; await dance(d); if (turn % 3 === 0 || d.state === 'here') look() }, 400)
}
start()
`,
})
