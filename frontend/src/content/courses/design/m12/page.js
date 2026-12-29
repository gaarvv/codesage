// The hall at night: a lamp on the stage lights up the seats. Below it, what somebody has ordered, with the
// tickets to tear off, and the entrance with its signal.
import { page } from '../page.js'

export default page({
  title: 'The Night Trains',
  style: String.raw`
:root { --main: #3d4ec4; --ground: #20285a; --ink: #f3f5ff; --quiet: #b9c2ee; --wall: #2b3570; --lamp: #ffd447; --night: #161c42; --stop: #ff9d9d; }
body { color: var(--ink); }
input, select { color: var(--night); }
main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2rem; max-width: 68rem; }
h1 { font-size: clamp(2rem, 9vw, 3rem); font-weight: 900; line-height: .95; letter-spacing: -.04em; }
h2 { margin: 0 0 .7rem; font-size: 1.15rem; }
ul { display: grid; gap: .8rem; margin: 0; padding: 0; list-style: none; }
p { margin: 0; }
.when { margin-top: .6rem; color: var(--quiet); }
.hall { position: relative; margin-top: 1.4rem; padding: 4.6rem .6rem 1rem; border-radius: .8rem; background: radial-gradient(ellipse 80% 105% at 50% 2rem, rgb(255 212 71 / .42), rgb(255 212 71 / 0)), var(--night); overflow: hidden; }
.stage { position: absolute; top: 0; left: 50%; width: 8.5rem; height: 3.6rem; margin-left: -4.25rem; border-radius: 0 0 1.8rem 1.8rem; background: var(--wall); }
.stage::before { content: ''; position: absolute; top: 1.1rem; left: calc(50% - .85rem); width: 1.7rem; height: 1.7rem; border-radius: 50%; background: var(--lamp); box-shadow: 0 0 0 .3rem var(--night), 0 0 2.2rem .7rem rgb(255 212 71 / .55); }
.stage::after { content: ''; position: absolute; inset: auto 1.1rem .45rem; height: .2rem; border-radius: 1rem; background: linear-gradient(90deg, var(--quiet) 0 28%, transparent 28% 72%, var(--quiet) 72%); }
#seats { display: grid; gap: .45rem; }
.row { display: grid; grid-template-columns: 1.1rem repeat(4, minmax(0, 2.7rem)) .3rem repeat(4, minmax(0, 2.7rem)); justify-content: center; align-items: center; gap: .35rem; }
.row > span { color: var(--quiet); font-weight: 700; }
.row button { aspect-ratio: 1; padding: 0; border-radius: .55rem .55rem .25rem .25rem; background: #ccd4ff; color: var(--night); font-size: .85rem; font-variant-numeric: tabular-nums; box-shadow: inset 0 -.3rem 0 #97a5ee; }
.row button:nth-child(6) { grid-column: 7; }
.row button:hover:enabled { background: #fff; }
.row button[aria-pressed=true] { background: var(--lamp); box-shadow: inset 0 -.3rem 0 #c79a00; }
.row button:disabled { cursor: not-allowed; }
.row button[data-state=held] { background: repeating-linear-gradient(135deg, #5a67b0 0 .3rem, #46539c .3rem .6rem); color: #fff; box-shadow: none; }
.row button[data-state=sold] { background: transparent; color: #a3aee2; box-shadow: inset 0 0 0 .1rem #59659f; }
.key { display: flex; flex-wrap: wrap; justify-content: center; gap: .2rem 1.1rem; margin-top: .9rem; color: var(--quiet); font-size: .9rem; }
.key i { display: inline-block; width: .8rem; height: .8rem; margin-right: .4rem; border-radius: .2rem; background: #ccd4ff; }
.key i.held { background: #5a67b0; }
.key i.sold { background: transparent; box-shadow: inset 0 0 0 .1rem #7884c4; }
.buy { display: flex; flex-wrap: wrap; align-items: end; gap: .8rem; margin-top: 1.1rem; }
.buy label { font-weight: 600; }
.buy select { display: block; margin-top: .2rem; }
.buy button { flex: 1 1 13rem; min-height: 2.7rem; background: var(--lamp); color: var(--night); font-weight: 800; }
.buy button:disabled { background: #4a5592; color: #dfe4ff; cursor: default; }
:focus-visible { outline-color: var(--lamp); }
.no { min-height: 1.5rem; margin-top: .7rem; color: var(--stop); font-weight: 600; }
.none { color: var(--quiet); }
.order { padding: .8rem 1rem 1rem; border-radius: .7rem; background: var(--wall); }
.order header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; font-weight: 700; }
.order header span { color: var(--lamp); }
.order[data-state=refused] header span { color: var(--stop); }
.order > p { margin-top: .3rem; color: var(--quiet); }
.tickets { gap: .5rem; margin-top: .7rem; }
.ticket { display: grid; grid-template-columns: minmax(0, 1fr) auto; min-height: 5.4rem; border-radius: .4rem; background: radial-gradient(circle at calc(100% - 6.2rem) 0, var(--wall) .45rem, transparent .5rem), radial-gradient(circle at calc(100% - 6.2rem) 100%, var(--wall) .45rem, transparent .5rem), var(--lamp); color: var(--night); }
.ticket > div { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: .1rem .9rem; padding: .6rem .9rem; }
.ticket svg { width: 3.9rem; height: 3.9rem; }
.ticket b { display: block; font-size: 1.7rem; font-weight: 900; line-height: 1; }
.ticket button { width: 6.2rem; padding: .4rem; border-radius: 0 .4rem .4rem 0; background: transparent; color: var(--night); border-left: .15rem dashed rgb(22 28 66 / .55); line-height: 1.25; }
.ticket button:hover { background: rgb(255 255 255 / .35); }
.ticket :focus-visible { outline-color: var(--night); outline-offset: -4px; }
.gate { padding: 1rem; border-radius: .7rem; background: var(--night); }
.gate form { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: .6rem; }
.gate label { font-weight: 600; }
.gate input { display: block; width: 100%; margin-top: .2rem; font-family: ui-monospace, monospace; font-size: .9rem; }
.signal { display: grid; grid-template-columns: 1.5rem minmax(0, 1fr); align-items: center; gap: .7rem; min-height: 3rem; margin-top: .8rem; font-weight: 600; }
.signal::before { content: ''; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--wall); }
.signal[data-says=go]::before { background: #5fe39a; box-shadow: 0 0 1rem #5fe39a; }
.signal[data-says=stop]::before { background: #ff6b6b; box-shadow: 0 0 1rem #ff6b6b; }
.right { display: grid; align-content: start; gap: 2rem; }
[hidden] { display: none !important; }
@media (min-width: 46rem) { main { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); } }`,
  body: String.raw`
<main>
  <section>
    <h1>The Night Trains</h1>
    <p class="when">Friday at eight, in the old engine shed. Every seat is 45.00.</p>
    <div class="hall">
      <div class="stage"></div>
      <div id="seats" role="group" aria-label="Seats"></div>
      <p class="key"><span><i></i>free</span><span><i class="held"></i>held for somebody</span><span><i class="sold"></i>sold</span></p>
    </div>
    <div class="buy">
      <label>Who pays?<select id="guest"><option>Ann</option><option>Ben</option></select></label>
      <button id="buy" disabled>Pick your seats</button>
    </div>
    <p class="no" id="no" role="alert"></p>
  </section>
  <div class="right">
    <section>
      <h2>Orders and tickets</h2>
      <p class="none" id="nothing">Nobody has bought a ticket yet.</p>
      <ul id="orders"></ul>
    </section>
    <section>
      <h2>At the entrance</h2>
      <div class="gate">
        <form id="gate">
          <label>What stands on the ticket<input id="code" autocomplete="off" spellcheck="false" required></label>
          <button>Let me in</button>
        </form>
        <p class="signal" id="signal" role="status">Nobody is at the door.</p>
        <p class="none" id="inside"></p>
      </div>
    </section>
  </div>
</main>`,
  script: String.raw`
const PRICE = 4500
const MOST = 6
const SAYS = { open: 'Asking for the seats', held: 'Seats held, waiting for the bank', paid: 'Paid, nearly there', done: 'Yours', refused: 'Refused' }
const euro = cents => (cents / 100).toFixed(2)
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' })
const picked = new Set()
const seats = new Map() // seat → its button
const pocket = new Map() // number of the order → its tickets. What’s on paper stays as it is.
const cards = new Map() // who → how much is left
let waiting = null // a basket that nobody has answered yet

function showChoice() {
  for (const [name, button] of seats) button.setAttribute('aria-pressed', picked.has(name))
  const { size } = picked
  $('buy').disabled = !size
  $('buy').textContent = size ? 'Buy ' + [...picked].join(', ') + ' for ' + euro(size * PRICE) : 'Pick your seats'
}

function pick(name) {
  $('no').textContent = ''
  if (picked.has(name)) picked.delete(name)
  else if (picked.size < MOST) picked.add(name)
  else $('no').textContent = 'Not more than ' + MOST + ' seats at once.'
  showChoice()
}

function addSeat({ seat }) {
  const button = make('button', '', seat.slice(1))
  button.type = 'button'
  button.onclick = () => pick(seat)
  seats.set(seat, button)
  let row = document.getElementById('row-' + seat[0])
  if (!row) {
    row = make('div', 'row')
    row.id = 'row-' + seat[0]
    row.append(make('span', '', seat[0]))
    $('seats').append(row)
  }
  row.append(button)
}

async function showHall() {
  let all
  try {
    all = await call('GET', '/api/seats/hall')
  } catch (e) {
    if (!seats.size) $('no').textContent = e.message
    return
  }
  for (const one of all) {
    if (!seats.has(one.seat)) addSeat(one)
    const button = seats.get(one.seat)
    button.dataset.state = one.state
    button.disabled = one.state !== 'free'
    button.setAttribute('aria-label', one.seat + ', ' + one.state)
    if (one.state !== 'free') picked.delete(one.seat)
  }
  showChoice()
}

/** A basket keeps its number until there is an answer. So another click after an error is not another order. */
$('buy').onclick = async () => {
  const wish = { guest: $('guest').value, seats: [...picked].sort() }
  if (!waiting || waiting.guest !== wish.guest || waiting.seats.join() !== wish.seats.join()) waiting = { ...wish, basket: crypto.getRandomValues(new Uint32Array(3)).join('-') }
  $('no').textContent = ''
  $('buy').disabled = true
  try {
    await call('POST', '/api/orders/orders', waiting)
    waiting = null
    picked.clear()
  } catch (e) {
    $('no').textContent = e.message
  }
  await look()
}

/** The signs of a code as black and white squares. It only looks like the ones that phones can read. */
function pattern(code) {
  const N = 13
  let path = ''
  for (let i = 0; i < N * N; i++) {
    const [x, y] = [i % N, Math.floor(i / N)]
    if ((code.charCodeAt((i * 7) % code.length) >> (i % 5)) & 1) path += 'M' + x + ' ' + y + 'h1v1h-1z'
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 13 13')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = '<path fill="currentColor" d="' + path + '"/>'
  return svg
}

function ticketOf({ seat, guest, code }) {
  const line = make('li', 'ticket')
  const paper = make('div')
  const words = make('p', '', guest)
  words.prepend(make('b', '', seat))
  paper.append(pattern(code), words)
  const go = make('button', '', 'Show it at the entrance')
  go.setAttribute('aria-label', 'Show the ticket for ' + seat + ' at the entrance')
  go.onclick = () => {
    $('code').value = code
    enter()
  }
  line.append(paper, go)
  return line
}

async function showOrders() {
  let all
  try {
    all = await call('GET', '/api/orders/orders')
  } catch (e) {
    $('nothing').hidden = false
    $('nothing').textContent = e.message
    return null
  }
  let busy = false
  for (const { id, state } of all) {
    if (state === 'done' && !pocket.has(id)) {
      const own = await call('GET', '/api/tickets/tickets/' + id).catch(() => [])
      if (own.length) pocket.set(id, own)
      else busy = true
    }
    if (['open', 'held', 'paid'].includes(state)) busy = true
  }
  $('nothing').hidden = all.length > 0
  $('nothing').textContent = 'Nobody has bought a ticket yet.'
  $('orders').replaceChildren(...all.map(order => {
    const line = make('li', 'order')
    line.dataset.state = order.state
    const head = make('header', '', order.seats.join(', ') + ' for ' + order.guest)
    head.append(make('span', '', SAYS[order.state] || order.state))
    line.append(head)
    if (order.why) line.append(make('p', '', order.why))
    if (order.state !== 'done') return line
    if (!pocket.has(order.id)) line.append(make('p', '', 'Your tickets are on their way.'))
    else {
      const list = make('ul', 'tickets')
      list.append(...pocket.get(order.id).map(ticketOf))
      line.append(list)
    }
    return line
  }))
  return busy
}

async function enter() {
  const signal = $('signal')
  try {
    const { seat, guest } = await call('POST', '/api/tickets/entrance', { code: $('code').value })
    signal.dataset.says = 'go'
    signal.textContent = 'Welcome, ' + guest + '! Your seat is ' + seat + '.'
  } catch (e) {
    signal.dataset.says = 'stop'
    signal.textContent = e.message
  }
  await showInside()
}
$('gate').onsubmit = event => {
  event.preventDefault()
  enter()
}

async function showInside() {
  try {
    const all = await call('GET', '/api/tickets/inside')
    $('inside').textContent = all.length ? 'Inside: ' + all.join(', ') : 'The hall is still empty.'
  } catch (e) {
    $('inside').textContent = e.message
  }
}

async function showCards() {
  for (const { name, cents } of await call('GET', '/api/bank/cards').catch(() => [])) cards.set(name, cents)
  for (const option of $('guest').options) {
    option.value = option.value || option.textContent
    if (cards.has(option.value)) option.textContent = option.value + ', with ' + euro(cards.get(option.value))
  }
}

let next
async function look() {
  clearTimeout(next)
  const [busy] = await Promise.all([showOrders(), showHall(), showCards(), showInside()])
  clearTimeout(next)
  if (busy !== false) next = setTimeout(look, 2000)
}

/** Whoever comes back to this page sees what’s new. */
document.addEventListener('visibilitychange', () => { if (!document.hidden) look() })
look()`,
})
