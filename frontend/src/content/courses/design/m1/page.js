// The page at the barrier of the car park.
import { page } from '../page.js'

export default page({
  title: 'Station car park',
  style: String.raw`
:root { --main: #1f5f8b; --ground: #dfe5e8; --road: #4b535d; --paint: #f4f6f7; }
body { transition: background 1s; }
body.evening { --ground: #26304a; --road: #353c47; --main: #8fc7f0; color: #eef2f7; }
body.evening button:not(.car) { color: #14202c; }
body.evening button.quiet { color: var(--main); }
body.evening input { color: #1d2430; }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1rem; }
.sign { margin: 0; padding: .3rem .9rem; border-radius: .4rem; background: #11181f; color: #6df0a0; font: 700 1.1rem ui-monospace, monospace; }
.sign.full { color: #ff8a80; }
.park { position: relative; display: grid; grid-template-columns: repeat(6, 1fr); row-gap: 4.5rem; margin: 1rem 0; padding: 0 .75rem; border-radius: 1rem; background: var(--road); }
.park::after { content: ''; position: absolute; inset: calc(50% - 2px) 1rem auto; border-top: 4px dashed #f4c430; opacity: .75; }
.bay { display: grid; justify-items: center; height: 8rem; padding: .7rem 8%; border-left: 3px solid var(--paint); }
.bay:nth-child(6n) { border-right: 3px solid var(--paint); }
.car { position: relative; display: grid; align-items: end; width: 100%; max-width: 4rem; height: 100%; padding: 0 0 .5rem; border-radius: 1.1rem 1.1rem .7rem .7rem; background: var(--colour); }
.car::before, .car::after { content: ''; position: absolute; left: 14%; right: 14%; border-radius: .4rem; background: #1b2530; opacity: .8; }
.car::before { top: 24%; height: 17%; }
.car::after { top: 62%; height: 9%; }
.car b { justify-self: center; padding: 0 .25rem; border-radius: .2rem; background: #ffd84d; color: #14181d; font: 700 .68rem/1.35 ui-monospace, monospace; white-space: nowrap; }
.car.new { animation: arrive .7s ease-out; }
@keyframes arrive { from { transform: translate(-9rem, var(--from)) rotate(60deg); opacity: 0; } 60% { transform: translate(0, var(--from)); opacity: 1; } }
.display { margin: 0 0 1rem; padding: .75rem 1rem; border-radius: .5rem; background: #11181f; color: #ffd84d; font: 600 1rem/1.4 ui-monospace, monospace; }
.display.no { color: #ff9d94; }
form { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }
#plate { width: 8rem; text-transform: uppercase; }
#clock { margin-left: auto; font-weight: 700; font-variant-numeric: tabular-nums; }`,
  body: String.raw`
<main>
  <header>
    <h1>Station car park</h1>
    <p class="sign" id="sign">…</p>
  </header>
  <section class="park" id="park" aria-label="Parking places"></section>
  <p class="display" id="display" role="status" tabindex="-1">Welcome. Take a ticket, please.</p>
  <form id="barrier">
    <label for="plate">Number plate</label>
    <input id="plate" maxlength="8" autocomplete="off" required>
    <button>Take a ticket</button>
    <button type="button" class="quiet" id="later">One hour later</button>
    <span id="clock"></span>
  </form>
</main>`,
  script: String.raw`
const COLOURS = ['#d1495b', '#2e7da8', '#e09f3e', '#3f8f6b', '#7a5aa6', '#8a939e']
const LETTERS = 'BDFGHJKLNPRSTVXZ'
const bays = new Map() // ticket number -> the bay its car stands in

const two = n => String(n).padStart(2, '0')
const time = hour => 'Day ' + (Math.floor(hour / 24) + 1) + ', ' + two(hour % 24) + ':00'
const euros = cents => '€' + (cents / 100).toFixed(2)
const any = list => list[Math.floor(Math.random() * list.length)]

function say(text, no = false) {
  $('display').textContent = text
  $('display').classList.toggle('no', no)
}

function draw({ hour, places, free, cars }) {
  for (const number of [...bays.keys()]) if (!cars.some(car => car.number === number)) bays.delete(number)
  const fresh = cars.filter(car => !bays.has(car.number))
  for (const car of fresh) {
    let bay = 0
    while ([...bays.values()].includes(bay)) bay++
    bays.set(car.number, bay)
  }
  $('sign').textContent = free > 0 ? free + ' free' : 'FULL'
  $('sign').classList.toggle('full', free <= 0)
  $('clock').textContent = time(hour)
  document.body.classList.toggle('evening', hour % 24 >= 18 || hour % 24 < 6)

  $('park').replaceChildren(...Array.from({ length: places }, (_, i) => {
    const bay = document.createElement('div')
    bay.className = 'bay'
    const car = cars.find(c => bays.get(c.number) === i)
    if (car) bay.append(drawCar(car, i, fresh.includes(car)))
    return bay
  }))
}

function drawCar(car, bay, isNew) {
  const button = document.createElement('button')
  button.className = isNew ? 'car new' : 'car'
  button.style.setProperty('--colour', COLOURS[car.number % COLOURS.length])
  button.style.setProperty('--from', bay < 6 ? '7rem' : '-7rem')
  button.title = 'Ticket ' + car.number + ', here since ' + time(car.since) + '. Click to drive out.'
  button.setAttribute('aria-label', car.plate + '. ' + button.title)
  const plate = document.createElement('b')
  plate.textContent = car.plate
  button.append(plate)
  button.onclick = () => act(async () => {
    const { cents } = await call('POST', '/api/cars/' + car.number + '/leave')
    say(car.plate + ' pays ' + euros(cents) + '. Goodbye!')
    $('display').focus()
  })
  return button
}

/** Does something, and shows the car park afterwards, whether it worked or not. */
async function act(work) {
  try { await work() } catch (error) { say(error.message, true) }
  try { draw(await call('GET', '/api/park')) } catch (error) { say(error.message, true) }
}

function nextPlate() {
  $('plate').value = any(LETTERS) + any(LETTERS) + '-' + two(Math.floor(Math.random() * 100))
}

$('barrier').onsubmit = event => {
  event.preventDefault()
  act(async () => {
    const plate = $('plate').value.trim().toUpperCase()
    const ticket = await call('POST', '/api/cars', { plate })
    say('Welcome, ' + plate + '. Your ticket has number ' + ticket.number + '.')
    nextPlate()
  })
}
$('later').onclick = () => act(async () => {
  const { hour } = await call('POST', '/api/clock')
  say('An hour later. It’s ' + two(hour % 24) + ':00 now.')
})

nextPlate()
act(async () => {})`,
})
