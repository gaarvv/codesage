// The page for the desk that announces delays: four phones, and a clock that turns day into night.
import { page } from '../page.js'

export default page({
  title: 'Delay desk',
  style: String.raw`
:root { --main: #0b5a72; --ground: #e4edf0; --ink: #0f2733; --line: #b6c9d1; }
body { color: var(--ink); }
main { max-width: 60rem; }
.sky { --night: #14233f; margin: 1rem 0 1.25rem; padding: 1rem 1.1rem .9rem; border-radius: .9rem; color: #fff;
  background: linear-gradient(to right, var(--night) 0 18%, #8a4b63 25%, #27708f 34% 70%, #a3563d 80%, var(--night) 90%); }
.sky label { display: flex; justify-content: space-between; align-items: baseline; font-weight: 600; }
.sky output { font-size: 1.7rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.sky input { display: block; width: 100%; height: 1.6rem; margin: .4rem 0 0; padding: 0; border: 0; background: none; accent-color: #fff; cursor: pointer; }
.sky :focus-visible { outline-color: #fff; }
.desk { display: grid; gap: 1rem; align-items: end; padding: 1.1rem; border-radius: .9rem; background: #fff; }
.row { display: flex; flex-wrap: wrap; align-items: end; gap: .8rem; }
.desk label, legend { font-size: .95rem; font-weight: 600; }
.desk .row > label { flex: 1 1 7rem; }
.desk .row input, .desk .row select { display: block; width: 100%; margin-top: .25rem; font-weight: 400; }
fieldset { margin: 0; padding: 0; border: 0; }
legend { padding: 0; }
fieldset label { display: inline-flex; align-items: center; gap: .4rem; margin: .25rem 1.2rem 0 0; font-weight: 400; }
fieldset input { margin: 0; accent-color: var(--main); }
@media (max-width: 30rem) { .desk .row button { flex: 1 1 100%; } }
#say { min-height: 3em; margin: 1rem 0; font-weight: 600; }
#say.no { color: #a8321c; }
.phones { display: grid; grid-template-columns: repeat(auto-fit, minmax(12.5rem, 1fr)); gap: 1rem; margin: 0; padding: 0; list-style: none; }
.phone { display: flex; flex-direction: column; gap: .5rem; min-height: 15rem; padding: 1rem .8rem .9rem; border: .35rem solid var(--ink); border-radius: 1.5rem; background: #fff; transition: background .4s, color .4s; }
.phone h2 { margin: 0; font-size: 1.15rem; }
.phone p { margin: 0; font-size: .9rem; }
.phone .state { font-weight: 600; }
.phone.asleep { color: #fff; background: #14233f; }
.phone ol { display: grid; align-content: end; flex: 1; gap: .4rem; margin: 0; padding: 0; list-style: none; }
.phone ol li { padding: .45rem .65rem; border-radius: .8rem .8rem .8rem .2rem; color: var(--ink); background: #d3e6ec; font-size: .95rem; line-height: 1.35; }
.phone ol .new { animation: ring .5s; }
@keyframes ring { 25% { transform: translateX(-.25rem) rotate(-1deg); } 60% { transform: translateX(.25rem) rotate(1deg); } }`,
  body: String.raw`
<main>
  <h1>Delay desk</h1>
  <div class="sky">
    <label for="hour">What time is it? <output id="clock" for="hour"></output></label>
    <input id="hour" type="range" min="0" max="23" value="10">
  </div>
  <form class="desk" id="new">
    <div class="row">
      <label>Train <select id="train"><option value="12">Train 12</option><option value="7">Train 7</option></select></label>
      <label>Minutes late <input id="minutes" type="number" min="1" max="600" value="8" required></label>
      <button>Announce it</button>
      <button type="button" class="quiet" id="morning">Send what waited</button>
    </div>
    <fieldset id="network">
      <legend>The mobile network</legend>
      <label><input type="radio" name="lost" value="0" checked> Works</label>
      <label><input type="radio" name="lost" value="2"> Loses the next two</label>
      <label><input type="radio" name="lost" value="1000000"> Is down</label>
    </fieldset>
  </form>
  <p id="say" role="status"></p>
  <ul class="phones" id="phones"></ul>
</main>`,
  script: String.raw`
let seen = null

const hour = () => Number($('hour').value)

function make(tag, text, className) {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  if (className) element.className = className
  return element
}

function say(text, no = false) {
  $('say').textContent = text
  $('say').classList.toggle('no', no)
}

/** Ann, Ann and Ben, or Ann, Ben and Cleo. */
function together(names) {
  return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
}

function tell(report, nobody) {
  const parts = []
  if (report.told.length) parts.push(together(report.told) + (report.told.length > 1 ? ' were' : ' was') + ' told.')
  if (report.waiting.length) parts.push(together(report.waiting) + (report.waiting.length > 1 ? ' sleep' : ' sleeps') + ', and will hear about it later.')
  if (report.failed.length) parts.push(together(report.failed) + ' couldn’t be reached.')
  say(parts.join(' ') || nobody)
}

function draw(desk) {
  $('phones').replaceChildren(...desk.people.map(person => {
    const phone = make('li', undefined, person.asleep ? 'phone asleep' : 'phone')
    phone.append(
      make('h2', person.name),
      make('p', 'Train ' + person.train + ', from ' + person.minutes + (person.minutes === 1 ? ' minute' : ' minutes') + ' on, by ' + person.by),
      make('p', person.asleep ? 'Is asleep' : 'Is awake', 'state'),
    )
    const list = make('ol')
    const mine = desk.messages.map((message, i) => ({ ...message, isNew: seen !== null && i >= seen })).filter(message => message.to === person.name)
    list.append(...mine.slice(-3).map(message => make('li', message.text, message.isNew ? 'new' : '')))
    phone.append(list)
    return phone
  }))
  seen = desk.messages.length
}

async function show() {
  $('clock').textContent = String(hour()).padStart(2, '0') + ':00'
  draw(await call('GET', '/api/desk?hour=' + hour()))
}

/** Does something, and shows the phones afterwards, whether it worked or not. */
async function act(work) {
  try { await work() } catch (error) { say(error.message, true) }
  try { await show() } catch (error) { say(error.message, true) }
}

$('hour').oninput = () => act(async () => {})

$('new').onsubmit = event => {
  event.preventDefault()
  act(async () => tell(await call('POST', '/api/delays', { train: Number($('train').value), minutes: Number($('minutes').value), hour: hour() }), 'Nobody wanted to know about that.'))
}

$('morning').onclick = () => act(async () => tell(await call('POST', '/api/morning', {}), 'Nothing was waiting.'))

$('network').onchange = event => act(async () => {
  await call('PUT', '/api/network', { lost: Number(event.target.value) })
  say(event.target.value === '0' ? 'The network works again.' : event.target.value === '2' ? 'The next two text messages will get lost.' : 'No text message gets through now.')
})

act(async () => say('Announce a delay, and watch the four phones.'))`,
})
