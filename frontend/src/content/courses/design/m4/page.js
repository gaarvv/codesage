// The page for the cinema: a dark hall, a bright screen, and three people who want the same seats.
import { page } from '../page.js'

export default page({
  title: 'Cinema seats',
  style: String.raw`
:root { --main: #ffcf6b; --ground: #2a1424; --ink: #fbeef2; --line: #7d5a72; }
body { color: var(--ink); background: var(--ground); }
main { max-width: 46rem; }
header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .3rem 1.5rem; }
fieldset { margin: 0; padding: 0; border: 0; }
legend { padding: 0; font-weight: 600; }
#people legend { float: left; margin: .3rem 1rem 0 0; }
fieldset label { display: inline-flex; align-items: center; gap: .4rem; margin: .3rem 1.2rem 0 0; }
fieldset input { width: auto; margin: 0; accent-color: var(--main); }
.hall { margin: .8rem 0 0; padding: 0 0 1rem; border-radius: 1rem; background: #1b0b17; overflow: hidden; }
.screen { width: 74%; height: 1.7rem; margin: 0 auto; border-radius: 0 0 50% 50% / 0 0 34% 34%; background: #fff6df; }
.beam { height: 1rem; background: linear-gradient(#fff6df33, transparent); clip-path: polygon(13% 0, 87% 0, 100% 100%, 0 100%); }
.row { display: grid; grid-template-columns: 1.1rem repeat(3, minmax(0, 3.2rem)) minmax(.6rem, 1.6rem) repeat(3, minmax(0, 3.2rem)) 1.1rem; justify-content: center; align-items: center; gap: .45rem; margin-top: .5rem; padding: 0 .5rem; }
.row > span { text-align: center; color: #d9bccb; }
.seat { min-width: 0; height: 2.7rem; padding: 0; border: 2px solid transparent; border-radius: .8rem .8rem .3rem .3rem; color: #fff; background: #b02a48; font: inherit; font-weight: 600; cursor: pointer; transition: transform .12s, background .2s; }
.seat[aria-pressed=false]:hover { background: #c43657; }
.seat[aria-pressed=true] { color: #2a1424; background: var(--main); transform: translateY(-.2rem); }
.seat:disabled { color: #c3a5b6; background: none; border-color: #6b4a60; cursor: default; opacity: 1; }
.seat.mine:disabled { color: var(--main); border-color: var(--main); }
button { color: #2a1424; background: var(--main); }
button.quiet { color: var(--main); background: none; border-color: var(--main); }
button:disabled { opacity: .55; }
:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.act { display: flex; flex-wrap: wrap; gap: .7rem; }
.act.main { position: sticky; bottom: 0; padding: .8rem 0; background: var(--ground); }
#say { min-height: 3em; margin: .2rem 0 1rem; font-weight: 600; }
#say.no { color: #ffb3a1; }
#holds { display: grid; gap: .6rem; margin: 0 0 1.2rem; padding: 0; list-style: none; }
#holds li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1rem; padding: .7rem .7rem .7rem 1rem; border-radius: .8rem; background: #432338; }
#holds b { font-variant-numeric: tabular-nums; }
.back { display: grid; gap: 1rem; padding: 1rem 1.1rem; border-radius: 1rem; background: #38202f; }
@media (max-width: 30rem) { .act button { flex: 1 1 40%; } .row { gap: .3rem; } #people legend { float: none; } }`,
  body: String.raw`
<main>
  <header>
    <h1>Cinema seats</h1>
    <fieldset id="people">
      <legend>Who are you?</legend>
      <label><input type="radio" name="who" value="Ann" checked> Ann</label>
      <label><input type="radio" name="who" value="Ben"> Ben</label>
      <label><input type="radio" name="who" value="Cleo"> Cleo</label>
    </fieldset>
  </header>
  <div class="hall">
    <div class="screen"></div>
    <div class="beam"></div>
    <div id="rows" role="group" aria-label="Seats"></div>
  </div>
  <div class="act main"><button id="hold" disabled>Pick a seat first</button><button class="quiet" id="rush" disabled>All three at once</button></div>
  <p id="say" role="status"></p>
  <ul id="holds"></ul>
  <div class="back">
    <fieldset id="bank">
      <legend>The bank</legend>
      <label><input type="radio" name="mood" value="quick" checked> Says yes at once</label>
      <label><input type="radio" name="mood" value="strict"> Refuses every card</label>
      <label><input type="radio" name="mood" value="slow"> Thinks for 15 minutes</label>
    </fieldset>
    <div class="act"><button class="quiet" id="later">Turn the clock 5 minutes forward</button></div>
  </div>
</main>`,
  script: String.raw`
let hall = null
let picked = []
let holds = []
let sold = {}
let gap = 0

const me = () => document.querySelector('[name=who]:checked').value
const now = () => Math.floor(Date.now() / 1000) + gap
const dollars = cents => '$' + (cents / 100).toFixed(2).replace('.00', '')

function make(tag, text, className) {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  if (className) element.className = className
  return element
}

function say(text, no = false) {
  $('say').textContent = text
  $('say').classList.toggle('no', no)
  if (hall) $('say').scrollIntoView({ block: 'nearest' })
}

/** Who has this seat, as far as this page knows. */
function owner(seat) {
  return sold[seat] ?? holds.find(hold => hold.seats.includes(seat))?.who
}

function drawSeat(name) {
  const seat = make('button', name.slice(1), 'seat')
  const free = hall.free.includes(name)
  const mine = !free && owner(name) === me()
  seat.type = 'button'
  seat.disabled = !free
  seat.classList.toggle('mine', mine)
  seat.setAttribute('aria-label', 'Seat ' + name + (free ? '' : mine ? ', yours' : ', taken'))
  if (free) seat.setAttribute('aria-pressed', String(picked.includes(name)))
  seat.onclick = () => {
    picked = picked.includes(name) ? picked.filter(p => p !== name) : [...picked, name]
    draw()
    document.querySelector('[aria-label="Seat ' + name + '"]')?.focus()
  }
  return seat
}

function draw() {
  picked = picked.filter(seat => hall.free.includes(seat))
  const rows = [...new Set(hall.seats.map(seat => seat[0]))]
  $('rows').replaceChildren(...rows.map(letter => {
    const row = make('div', undefined, 'row')
    const seats = hall.seats.filter(seat => seat[0] === letter).map(drawSeat)
    row.append(make('span', letter), ...seats.slice(0, 3), make('span'), ...seats.slice(3), make('span', letter))
    return row
  }))
  $('hold').disabled = $('rush').disabled = !picked.length
  $('hold').textContent = picked.length ? 'Hold ' + picked.length + (picked.length > 1 ? ' seats for ' : ' seat for ') + me() : 'Pick a seat first'
  $('holds').replaceChildren(...holds.map(hold => {
    const item = make('li')
    const text = make('span', hold.who + ' holds ' + hold.seats.join(', ') + ', ')
    text.append(make('b', left(hold)), ' left')
    const pay = make('button', 'Pay ' + dollars(hold.seats.length * 1200))
    pay.setAttribute('aria-label', pay.textContent + ' for ' + hold.who)
    pay.onclick = () => act(() => settle(hold))
    item.append(text, pay)
    return item
  }))
}

function left(hold) {
  const seconds = Math.max(0, hold.until - now())
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

async function settle(hold) {
  const ticket = await call('POST', '/api/holds/' + hold.id + '/payment', {})
  holds = holds.filter(h => h !== hold)
  for (const seat of ticket.seats) sold[seat] = ticket.who
  say(ticket.who + ' paid ' + dollars(ticket.cents) + ', and has ' + ticket.seats.join(', ') + '. Enjoy the film!')
}

async function show() {
  hall = await call('GET', '/api/cinema')
  gap = hall.now - Math.floor(Date.now() / 1000)
  holds = holds.filter(hold => hold.until > now())
  draw()
}

/** Does something, and shows the hall afterwards, whether it worked or not. */
async function act(work) {
  try { await work() } catch (error) { say(error.message, true) }
  try { await show() } catch (error) { say(error.message, true) }
}

$('people').onchange = () => { picked = []; if (hall) draw() }

$('hold').onclick = () => act(async () => {
  const hold = await call('POST', '/api/holds', { who: me(), seats: picked })
  holds.push(hold)
  picked = []
  say(hold.who + ' has ten minutes to pay for ' + hold.seats.join(', ') + '.')
})

/** Ann, Ben and Cleo press the button at the same moment, for the same seats. */
$('rush').onclick = () => act(async () => {
  const people = ['Ann', 'Ben', 'Cleo'].sort(() => Math.random() - 0.5)
  const seats = picked
  const answers = await Promise.allSettled(people.map(who => call('POST', '/api/holds', { who, seats })))
  const lucky = answers.filter(answer => answer.status === 'fulfilled').map(answer => answer.value)
  holds.push(...lucky)
  picked = []
  if (!lucky.length) say('Nobody got ' + seats.join(', ') + '. ' + answers[0].reason.message, true)
  else if (lucky.length > 1) say(lucky.map(hold => hold.who).join(' and ') + ' all got the same seats. That must never happen.', true)
  else say(lucky[0].who + ' was first, and has ten minutes to pay for ' + seats.join(', ') + '. The other two were refused.')
})

$('bank').onchange = event => act(async () => {
  await call('PUT', '/api/bank', { mood: event.target.value })
  say({ quick: 'The bank says yes at once.', strict: 'The bank refuses every card now.', slow: 'The bank thinks for 15 minutes now. That’s longer than a hold lasts.' }[event.target.value])
})

$('later').onclick = () => act(async () => {
  const before = holds.length
  await call('POST', '/api/clock', { minutes: 5 })
  await show()
  say(holds.length < before ? 'Five minutes later. Somebody took too long, and the seats are free again.' : 'Five minutes later.')
})

setInterval(() => {
  if (!hall) return
  if (holds.some(hold => hold.until <= now())) return void act(async () => say('Time is up, and the seats are free again.'))
  document.querySelectorAll('#holds b').forEach((b, i) => { b.textContent = left(holds[i]) })
}, 1000)

act(async () => say('Pick some seats, for one person or for all three at once.'))`,
})
