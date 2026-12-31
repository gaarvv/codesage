// The page of Carousel: a luggage belt from above. Whatever waits goes round, three porters stand in the middle, and
// what they've taken is in their hands. Below: who waits for whom, the lost property, what's done, and the timetable.
import { page } from '../../design/page.js'

export default page({
  title: 'Carousel',
  style: String.raw`
:root { --main: #1d5166; --ground: #dfe5e4; --ink: #1c2529; --dim: #4b585e; --line: #c3cdcd; --sign: #ffc72c; --rubber: #2f3539; --alert: #a62a1c; --paper: #fbfcfa;
  --scan: #0b7268; --load: #b0472b; --gate: #365b9d; --sweep: #7a4d8f; }
body { color: var(--ink); font-family: Frutiger, 'Frutiger Next', 'Myriad Pro', 'Segoe UI', 'Noto Sans', 'Helvetica Neue', system-ui, sans-serif; }
main { max-width: 64rem; padding: 0 0 2rem; }
h1 { font-size: 2.1rem; font-weight: 700; letter-spacing: -.01em; }
h2 { margin: 0; font-size: 1.1rem; line-height: 1.3; }
p { margin: 0; }
button:hover:not(:disabled) { background: #153d4e; }
button.quiet:hover:not(:disabled) { background: #e3ecee; }
[hidden] { display: none !important; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.dim { color: var(--dim); }

/* The sign above the belt, as in every airport. */
.sign { display: flex; align-items: center; gap: 1rem; padding: .9rem 1.25rem; background: var(--sign); }
.sign svg { flex: none; width: 3.1rem; height: 3.1rem; }

.desk { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem .6rem; padding: .9rem 1.25rem; background: var(--paper); border-bottom: 1px solid var(--line); }
.desk button { padding: .5rem .85rem; }
.desk .trouble { display: flex; align-items: center; gap: .8rem; margin-left: auto; }
.desk label { display: inline-flex; align-items: center; gap: .4rem; min-height: 2.2rem; cursor: pointer; }
.desk input { width: 1.1rem; height: 1.1rem; margin: 0; accent-color: var(--main); }
#said { padding: .5rem 1.25rem; background: #f6e3df; color: var(--alert); font-weight: 600; }

/* The belt. Everything on it has its place from the script. */
.hall { position: relative; height: 19.5rem; overflow: hidden; background: var(--ground); }
.hall > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
#edge { fill: none; stroke: #8b979b; stroke-width: 66; stroke-linecap: round; }
#rubber { fill: none; stroke: var(--rubber); stroke-width: 58; }
#ribs { fill: none; stroke: #4a5257; stroke-width: 58; stroke-dasharray: 2 20; }
.fog { position: absolute; z-index: 6; inset: 0; pointer-events: none; opacity: 0; transition: opacity .8s; background: radial-gradient(closest-side, rgba(246, 249, 249, .9), rgba(246, 249, 249, 0)) 10% 25% / 60% 80% no-repeat, radial-gradient(closest-side, rgba(246, 249, 249, .85), rgba(246, 249, 249, 0)) 85% 70% / 70% 90% no-repeat, linear-gradient(rgba(240, 245, 245, .5), rgba(240, 245, 245, .5)); }
.foggy .fog { opacity: 1; }

.porters { position: absolute; z-index: 1; display: flex; justify-content: space-around; }
.porter { width: 6.4rem; text-align: center; font-size: .85rem; line-height: 1.25; }
.porter svg { display: block; width: 2.9rem; height: 3.9rem; margin: 0 auto .1rem; }
.porter strong { display: block; font-size: .95rem; }
.banana { position: absolute; z-index: 2; width: 2rem; height: 1.5rem; }

.case { position: absolute; z-index: 3; left: 0; top: 0; width: 3.1rem; height: 2.5rem; padding: 0; border-radius: .35rem; background: none; will-change: transform; }
.case:hover:not(:disabled) { background: none; }
.case svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.case b { position: absolute; inset: .72rem 0 0; color: #fff; font-size: .92rem; font-variant-numeric: tabular-nums; }
.case em { position: absolute; left: 50%; bottom: 2.35rem; padding: 0 .35rem; transform: translateX(-50%); border-radius: .2rem; background: var(--paper); color: var(--ink); font-size: .8rem; font-style: normal; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.case.held em { background: var(--sign); }
.case.late svg { opacity: .55; }
.case.chosen { outline: 3px solid var(--sign); outline-offset: 2px; }
.case.gone { z-index: 1; opacity: 0; transition: opacity .7s; pointer-events: none; }
#more { position: absolute; z-index: 4; right: .7rem; bottom: .5rem; padding: .1rem .5rem; background: var(--paper); font-weight: 600; }
#empty { position: absolute; z-index: 4; left: 0; right: 0; bottom: .75rem; color: #fff; font-weight: 600; text-align: center; }

#about { padding: .8rem 1.25rem; background: var(--paper); border-block: 1px solid var(--line); }
#about dl { display: grid; grid-template-columns: max-content 1fr; gap: .15rem 1rem; margin: .4rem 0 0; }
#about dt { color: var(--dim); }
#about dd { margin: 0; overflow-wrap: anywhere; }

.rooms { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem 1.25rem 0; }
.room { min-width: 0; padding: .9rem 1.05rem 1rem; background: var(--paper); border-top: 4px solid var(--rubber); }
.room.lost { border-top-color: var(--alert); }
ul { margin: .45rem 0 0; padding: 0; list-style: none; }
li { display: flex; align-items: baseline; gap: .6rem; padding: .4rem 0; border-top: 1px solid var(--line); }
li > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
li small { display: block; color: var(--dim); font-size: .88rem; }
li button { flex: none; padding: .3rem .7rem; }
.tag { flex: none; min-width: 2.3rem; padding: .05rem .4rem; border-radius: .25rem; color: #fff; font-weight: 700; font-variant-numeric: tabular-nums; text-align: center; }
.scan { background: var(--scan); } .load { background: var(--load); } .gate { background: var(--gate); } .sweep { background: var(--sweep); } .other { background: #59656b; }

/* The board with the flaps. */
.board { grid-column: 1 / -1; min-width: 0; padding: .95rem 1.05rem 1.05rem; background: #20282c; color: #f3f5f2; }
.board .dim { color: #b9c4c7; }

.board table { width: 100%; margin: .5rem 0 .8rem; border-collapse: separate; border-spacing: 0 .3rem; }
.board th { padding: 0 .6rem; color: #b9c4c7; font-weight: 400; text-align: left; }
.board tbody td { padding: .35rem .6rem; background: linear-gradient(#353f44 50%, #2d363a 50%); color: var(--sign); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.board tbody td:last-child:not(:first-child) { width: 1%; background: none; padding-right: 0; }
.board td button { padding: .2rem .6rem; background: transparent; color: #f3f5f2; box-shadow: inset 0 0 0 1px #8d9a9f; font-weight: 500; }
.board button { background: var(--sign); color: var(--ink); }
.board button:hover:not(:disabled) { background: #ffd65f; color: var(--ink); }
.board :focus-visible { outline-color: var(--sign); }
form { display: flex; flex-wrap: wrap; align-items: end; gap: .6rem; }
form label { display: grid; gap: .15rem; font-size: .92rem; }
form input { width: 10.5rem; max-width: 100%; color: var(--ink); }

.all { padding: 1rem 1.25rem 0; }
summary { cursor: pointer; color: var(--main); font-weight: 600; }
.all table { width: 100%; margin-top: .5rem; border-collapse: collapse; background: var(--paper); font-variant-numeric: tabular-nums; }
.all th, .all td { padding: .35rem .6rem; border-bottom: 1px solid var(--line); text-align: left; font-weight: 400; vertical-align: top; }
.all thead th { color: var(--dim); }
.scroll { position: relative; overflow-x: auto; }

@media (max-width: 40rem) {
  .sign { padding: .7rem .85rem; gap: .7rem; } .sign svg { width: 2.6rem; height: 2.6rem; } h1 { font-size: 1.7rem; } .sign p { font-size: .95rem; line-height: 1.35; }
  .desk { padding: .75rem .85rem; } .desk .trouble { margin-left: 0; width: 100%; }
  .porter { width: 4.6rem; font-size: .8rem; } .porter svg { width: 2.3rem; height: 3.1rem; }
  .case { width: 2.6rem; height: 2.1rem; } .case b { inset: .58rem 0 0; font-size: .84rem; } .case em { bottom: 1.95rem; }
  .rooms { grid-template-columns: 1fr; gap: .8rem; padding: .8rem .85rem 0; } .room, .board { padding: .8rem .85rem .9rem; }
  #about, #said, .all { padding-left: .85rem; padding-right: .85rem; }
  form label { flex: 1 1 8rem; } form input { width: 100%; }
}
`,
  body: String.raw`
<main>
  <header class="sign">
    <svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="5" fill="#1c2529"/><path d="M17 15v-3a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3h5a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3Zm3.5 0h7v-3h-7Z" fill="#ffc72c"/></svg>
    <div><h1>Carousel</h1><p>Every suitcase is a job. It goes round until somebody has time for it.</p></div>
  </header>
  <div class="desk">
    <button id="flight">Let a flight depart</button>
    <button class="quiet" data-type="scan">One suitcase</button>
    <button class="quiet" data-type="scan" data-what="a snake">One with a snake in it</button>
    <button class="quiet" data-type="sweep" data-what="the hall">Sweep the hall</button>
    <div class="trouble"><label><input type="checkbox" id="fog"> Fog</label><button class="quiet" id="banana">Drop a banana peel</button></div>
  </div>
  <p id="said" role="alert" hidden></p>
  <section class="hall" id="hall" aria-label="The belt">
    <svg aria-hidden="true"><path id="edge"/><path id="rubber"/><path id="ribs"/></svg>
    <div class="porters" id="porters"></div>
    <div id="cases"></div>
    <p id="empty">Nothing on the belt. Let a flight depart.</p>
    <p id="more" hidden></p>
    <div class="fog"></div>
  </section>
  <section id="about" aria-live="polite" hidden></section>
  <div class="rooms">
    <section class="room"><h2>They wait for others</h2><ul id="blocked"></ul></section>
    <section class="room lost"><h2>Lost property</h2><ul id="lost"></ul></section>
    <section class="board">
      <h2>Timetable</h2>
      <div class="scroll"><table><thead><tr><th scope="col">What</th><th scope="col">When</th><th scope="col">Next time</th><td></td></tr></thead><tbody id="repeats"></tbody></table></div>
      <form id="plan">
        <label>Name<input id="name" required value="Sweep the hall"></label>
        <label>Minute, hour, day, month, weekday<input id="cron" required value="* * * * *" spellcheck="false" autocomplete="off"></label>
        <button>Put it on the board</button>
      </form>
    </section>
    <section class="room" style="grid-column: 1 / -1"><h2>Done</h2><ul id="done"></ul></section>
  </div>
  <details class="all"><summary>All jobs in a table</summary><div class="scroll" tabindex="0" role="region" aria-label="All jobs"><table>
    <thead><tr><th scope="col">Job</th><th scope="col">What</th><th scope="col">State</th><th scope="col">Tries</th><th scope="col">Porter</th><th scope="col">Last error</th></tr></thead><tbody id="table"></tbody></table></div>
  </details>
</main>
`,
  script: String.raw`
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const KINDS = ['scan', 'load', 'gate', 'sweep']
const NAMES = ['Ada', 'Ben', 'Cleo']
const WORDS = { scan: 'reads the label of', load: 'loads', gate: 'calls the gate for', sweep: 'sweeps' }
const kind = job => (KINDS.includes(job.type) ? job.type : 'other')
const MOST = 18
let hall = { counts: [], belt: [], done: [], repeats: [] }
let chosen = null
let ahead = 0 // How far the server's clock is ahead of ours.
const cases = new Map()

function el(tag, attributes, ...children) {
  const it = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes || {})) if (value !== null && value !== false) it.setAttribute(name, value)
  it.append(...children)
  return it
}
const picture = text => { const it = document.createElement('div'); it.innerHTML = text; return it.firstChild }
const inSeconds = at => Math.ceil((Date.parse(at) - Date.now() - ahead) / 1000)
const clock = at => { const day = new Date(at); return (day.toDateString() === new Date().toDateString() ? '' : day.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ', ') + day.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
const what = job => job.type + ' ' + job.payload

// ---- Where things are ----
let way = { length: 1, at: () => [0, 0], middle: [0, 0] }
function measure() {
  const [width, height] = [$('hall').clientWidth, $('hall').clientHeight]
  const radius = height / 2 - 46
  const [left, right, top, bottom] = [46 + radius, width - 46 - radius, 46, height - 46]
  const line = Math.max(1, right - left)
  const bow = Math.PI * radius
  way = {
    length: 2 * (line + bow), porters: { left: 80, right: 80, top: 80 },
    at(distance) {
      let d = ((distance % way.length) + way.length) % way.length
      if (d < line) return [left + d, top]
      d -= line
      if (d < bow) return [right + radius * Math.sin(d / radius), height / 2 - radius * Math.cos(d / radius)]
      d -= bow
      if (d < line) return [right - d, bottom]
      d -= line
      return [left - radius * Math.sin(d / radius), height / 2 + radius * Math.cos(d / radius)]
    },
  }
  const path = 'M' + left + ' ' + top + 'H' + right + 'A' + radius + ' ' + radius + ' 0 0 1 ' + right + ' ' + bottom + 'H' + left + 'A' + radius + ' ' + radius + ' 0 0 1 ' + left + ' ' + top + 'Z'
  for (const id of ['edge', 'rubber', 'ribs']) $(id).setAttribute('d', path)
  Object.assign($('porters').style, { left: '84px', right: '84px', top: (height / 2 - 62) + 'px' })
}
const handsOf = name => {
  const it = $('porters').querySelector('[data-name="' + name + '"]')
  const box = $('hall').getBoundingClientRect()
  if (!it) return [box.width / 2, box.height / 2]
  const place = it.getBoundingClientRect()
  return [place.left - box.left + place.width / 2, place.top - box.top + 34]
}

// ---- The suitcases ----
const suitcase = job => {
  const it = el('button', { type: 'button', class: 'case' }, picture('<svg viewBox="0 0 50 40" aria-hidden="true"><path d="M17 9V5a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v4" fill="none" stroke="#1c2529" stroke-width="3"/><rect y="8" width="50" height="32" rx="5" fill="var(--' + kind(job) + ', #59656b)"/><path d="M9 8v32M41 8v32" stroke="#fff" stroke-opacity=".32" stroke-width="3"/></svg>'), el('span', { class: 'sr' }, 'Job '), el('b', {}, String(job.id)), el('span', { class: 'sr' }), el('em', { hidden: '' }))
  it.onclick = () => { chosen = chosen === job.id ? null : job.id; draw() }
  $('cases').append(it)
  return { it, x: null, y: null }
}
let turned = 0
let before = 0
function move(now) {
  const passed = Math.min(.1, (now - before) / 1000)
  before = now
  if (!calm) turned += passed * 34
  $('ribs').setAttribute('stroke-dashoffset', String(-turned))
  const waiting = hall.belt.filter(job => job.state === 'WAITING').slice(0, MOST)
  const held = {}
  for (const [id, one] of cases) {
    if (one.gone) continue
    const job = hall.belt.find(j => j.id === id)
    let to
    if (job.state === 'RUNNING') {
      const n = held[job.porter] = (held[job.porter] || 0) + 1
      const [x, y] = handsOf(job.porter)
      to = [x + (n - 1) * 12, y - (n - 1) * 26]
    } else to = way.at(turned + waiting.indexOf(job) * Math.min(66, way.length / Math.max(1, waiting.length)))
    if (one.x === null) [one.x, one.y] = job.state === 'RUNNING' ? to : [to[0], to[1] - 30]
    const near = calm ? 1 : 1 - Math.exp(-passed * 7)
    one.x += (to[0] - one.x) * near
    one.y += (to[1] - one.y) * near
    one.it.style.transform = 'translate(' + (one.x - one.it.offsetWidth / 2) + 'px,' + (one.y - one.it.offsetHeight / 2) + 'px)'
    const seconds = job.state === 'RUNNING' ? inSeconds(job.heldUntil) : inSeconds(job.runAt)
    const said = job.state !== 'RUNNING' ? (seconds > 0 ? 'in ' + seconds + ' s' : '') : seconds > 4 ? '' : seconds > 0 ? seconds + ' s left' : 'time’s up'
    const flag = one.it.querySelector('em')
    if (flag.textContent !== said) flag.textContent = said
    flag.hidden = !said
    one.it.classList.toggle('held', job.state === 'RUNNING')
    one.it.classList.toggle('late', job.state === 'WAITING' && seconds > 0)
  }
  requestAnimationFrame(move)
}

// ---- Everything else ----
const row = (job, text, small, button) => el('li', {}, el('i', { class: 'tag ' + kind(job), style: 'font-style: normal' }, String(job.id)), el('span', {}, text, el('small', {}, small)), ...(button ? [button] : []))
const fill = (id, items, otherwise) => $(id).replaceChildren(...(items.length ? items : [el('li', { class: 'dim' }, otherwise)]))
let drawn = ''
function draw() {
  const news = JSON.stringify([hall.belt, hall.done, hall.repeats, hall.bananas, chosen])
  if (news === drawn) return
  drawn = news
  const waiting = hall.belt.filter(job => job.state === 'WAITING')
  const here = new Set([...waiting.slice(0, MOST), ...hall.belt.filter(job => job.state === 'RUNNING')].map(job => job.id))
  for (const job of hall.belt) if (here.has(job.id) && (!cases.has(job.id) || cases.get(job.id).gone)) { cases.get(job.id)?.it.remove(); cases.set(job.id, suitcase(job)) }
  for (const [id, one] of cases) {
    if (!here.has(id) && !one.gone) { one.gone = true; one.it.classList.add('gone'); one.it.disabled = true; setTimeout(() => { if (cases.get(id) === one) cases.delete(id); one.it.remove() }, calm ? 0 : 700) }
    const job = hall.belt.find(j => j.id === id)
    if (job) { one.it.querySelector('b + .sr').textContent = ', ' + what(job) + (job.state === 'RUNNING' ? ', in the hands of ' + job.porter : ', waiting') + ' '; one.it.setAttribute('aria-pressed', String(chosen === id)); one.it.classList.toggle('chosen', chosen === id) }
  }
  $('empty').hidden = here.size > 0
  const rest = waiting.length - Math.min(waiting.length, MOST)
  $('more').hidden = !rest
  $('more').textContent = 'and ' + rest + ' more'

  for (const job of hall.belt) if (job.state === 'RUNNING' && !NAMES.includes(job.porter)) { NAMES.push(job.porter); hire() } // From another copy of the app.
  NAMES.forEach(name => {
    const jobs = hall.belt.filter(job => job.state === 'RUNNING' && job.porter === name)
    const now = jobs.at(-1)
    $('porters').querySelector('[data-name="' + name + '"] span').textContent = now ? (WORDS[now.type] || 'does') + ' ' + now.payload : 'waits'
  })
  document.querySelectorAll('.banana').forEach(it => it.remove())
  for (let i = 0; i < Math.min(4, hall.bananas || 0); i++) {
    const it = el('div', { class: 'banana', style: 'left: calc(50% + ' + (i * 44 - 100) + 'px); top: calc(50% + 44px)' }, picture('<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 6c2 9 9 14 20 13 3 0 5-2 6-4-9 1-16-2-20-10Z" fill="#ffc72c" stroke="#6b4d00" stroke-width="1.5"/><path d="M3 6 6 2l3 3Z" fill="#6b4d00"/></svg>'))
    $('hall').append(it)
  }

  fill('blocked', hall.belt.filter(job => job.state === 'BLOCKED').map(job => row(job, what(job), 'waits for ' + job.after.filter(id => hall.belt.some(j => j.id === id)).join(', '))), 'Nobody has to wait for anybody.')
  fill('lost', hall.belt.filter(job => job.state === 'LOST').map(job => {
    const button = el('button', { class: 'quiet' }, 'Put back', el('span', { class: 'sr' }, ' job ' + job.id))
    button.onclick = () => tell(() => call('POST', '/jobs/' + job.id + '/back'))
    return row(job, what(job), job.lastError + ' (after ' + job.attempt + (job.attempt === 1 ? ' try)' : ' tries)'), button)
  }), 'Nothing here. That’s how it should be.')
  fill('done', hall.done.map(job => row(job, what(job), (job.result && job.result !== job.payload ? job.result + ', ' : '') + 'by ' + job.porter + (job.attempt > 1 ? ', at attempt ' + job.attempt : ''))), 'Nothing yet.')
  $('repeats').replaceChildren(...(hall.repeats.length ? hall.repeats.map(it => {
    const button = el('button', { type: 'button' }, 'Take off', el('span', { class: 'sr' }, ' ' + it.name))
    button.onclick = () => tell(() => call('DELETE', '/repeats/' + it.id))
    return el('tr', {}, el('td', {}, it.name), el('td', {}, it.cron), el('td', {}, clock(it.nextAt)), el('td', {}, button))
  }) : [el('tr', {}, el('td', { colspan: 4 }, 'Nothing planned'))]))
  $('table').replaceChildren(...[...hall.belt, ...hall.done].map(job => el('tr', {}, el('td', {}, String(job.id)), el('td', {}, what(job)), el('td', {}, job.state.toLowerCase()), el('td', {}, String(job.attempt)), el('td', {}, job.porter || ''), el('td', {}, job.lastError || ''))))

  const job = [...hall.belt, ...hall.done].find(j => j.id === chosen)
  $('about').hidden = !job
  if (job) {
    const facts = [['State', job.state.toLowerCase() + (job.porter ? ', last taken by ' + job.porter : '')], ['Tries so far', String(job.attempt)], ['Priority', String(job.priority)]]
    if (job.lastError) facts.push(['Last error', job.lastError])
    if (job.result) facts.push(['Result', job.result])
    $('about').replaceChildren(el('h2', {}, 'Job ' + job.id + ': ' + what(job)), el('dl', {}, ...facts.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])))
  }
}

async function tell(work) {
  try { await work(); $('said').hidden = true } catch (e) { $('said').textContent = e.message; $('said').hidden = false }
  await look()
}
let asking = false
async function look() {
  if (asking) return
  asking = true
  try {
    hall = await call('GET', '/hall')
    ahead = Date.parse(hall.now) - Date.now()
    $('fog').checked = hall.fog
    $('hall').classList.toggle('foggy', hall.fog)
    draw()
  } catch (e) { $('said').textContent = 'The server doesn’t answer: ' + e.message; $('said').hidden = false }
  asking = false
}

const hire = () => $('porters').replaceChildren(...NAMES.map((name, i) => el('div', { class: 'porter', 'data-name': name }, picture('<svg viewBox="0 0 48 64" aria-hidden="true"><path d="M8 64V44a16 16 0 0 1 32 0v20Z" fill="#1d5166"/><path d="M24 30v34" stroke="#ffc72c" stroke-width="3"/><circle cx="24" cy="18" r="11" fill="' + ['#8d5a3b', '#e9bd97', '#c98f63'][i % 3] + '"/><path d="M12 15a12 12 0 0 1 24 0Z" fill="#1c2529"/><path d="M12 15h28v3H12Z" fill="#ffc72c"/></svg>'), el('strong', {}, name), el('span', { class: 'dim' }, 'waits'))))
hire()

let flights = 0
let suitcases = 0
const stamp = () => String(Date.now()).slice(-4)
$('flight').onclick = () => tell(() => call('POST', '/flights/LF' + stamp().slice(-2) + (++flights) + '?suitcases=4'))
document.querySelectorAll('[data-type]').forEach(button => {
  button.onclick = () => tell(() => call('POST', '/jobs', { type: button.dataset.type, payload: button.dataset.what || 'suitcase ' + (++suitcases) }))
})
$('fog').onchange = () => tell(() => call('POST', '/trouble/fog'))
$('banana').onclick = () => tell(() => call('POST', '/trouble/banana'))
$('plan').onsubmit = event => {
  event.preventDefault()
  tell(() => call('POST', '/repeats', { name: $('name').value, cron: $('cron').value, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, type: 'sweep', payload: 'the hall' }))
}
addEventListener('resize', measure)
measure()
look()
setInterval(look, 600)
requestAnimationFrame(now => { before = now; move(now) })
`,
})
