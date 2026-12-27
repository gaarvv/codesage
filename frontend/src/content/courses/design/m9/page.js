// The museum shop: orders on the left, the outbox in the middle, and what arrived on the right.
import { page } from '../page.js'

export default page({
  title: 'The museum shop',
  style: String.raw`
:root { --main: #a3231c; --ground: #fcd34d; --ink: #2a1710; --card: #fffdf5; --line: #7a4a12; --shade: #f3b91d; }
body { color: var(--ink); }
main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.3rem; max-width: 62rem; }
h1 { font: 800 clamp(1.9rem, 7vw, 2.7rem)/1 system-ui, sans-serif; letter-spacing: -.035em; }
h2 { margin: 0; font-size: 1.15rem; }
.top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem 1.5rem; }
.time { margin: 0; padding: .35rem .8rem .3rem; border-radius: .4rem; background: var(--ink); color: #fff; font: 700 1.35rem/1.2 ui-monospace, monospace; }
form { display: grid; gap: .8rem; padding: 1rem 1.1rem 1.1rem; border-radius: .5rem; background: var(--card); }
form label { font-weight: 600; }
form input, form select { display: block; width: 100%; margin-top: .3rem; }
.row { display: grid; grid-template-columns: 1fr; gap: .8rem; }
.no { min-height: 1.5rem; margin: 0; color: var(--main); font-weight: 600; }
.desk { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; padding: .9rem 1.1rem; border-radius: .5rem; background: var(--shade); }
.desk p { flex: 1 1 14rem; margin: 0; }
.lists { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.3rem; }
.lists ul { display: grid; gap: .5rem; margin: .6rem 0 0; padding: 0; list-style: none; }
.order { display: grid; grid-template-columns: 1fr auto; gap: .1rem .8rem; padding: .6rem .9rem; border-radius: .4rem; background: var(--card); }
.order span { overflow: hidden; text-overflow: ellipsis; }
.how { align-self: center; grid-row: span 2; padding: .2rem .6rem .15rem; border-radius: .3rem; font-weight: 700; }
.waiting .how { background: #ffe9a8; color: #5c3a00; }
.sent .how { background: #d5efd9; color: #0c4a21; }
.failed .how { background: #f9d3cf; color: #7d1610; }
.letter { position: relative; padding: .8rem 3.4rem .7rem 1rem; background: var(--card); border: 1px solid var(--line); overflow-wrap: anywhere; }
.letter::after { content: ''; position: absolute; top: .6rem; right: .7rem; width: 1.7rem; height: 2rem; border: 3px dotted var(--card); background: var(--main); }
.letter b { display: block; }
.none { margin: .6rem 0 0; padding: 1.2rem 1rem; border: 2px dashed var(--line); border-radius: .4rem; text-align: center; }
[hidden] { display: none !important; }
@media (min-width: 40rem) { .row { grid-template-columns: 1.2fr 1.2fr 6.5rem; } }
@media (min-width: 48rem) { .lists { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }`,
  body: String.raw`
<main>
  <div class="top">
    <h1>The museum shop</h1>
    <p class="time" id="time" aria-label="Time in the shop">–</p>
  </div>
  <form id="form">
    <div class="row">
      <label>Your e-mail<input id="email" value="ann@example.com" autocomplete="off"></label>
      <label>What would you like?<select id="item"><option>Model train</option><option>Conductor’s cap</option><option>Whistle</option><option>Postcard</option></select></label>
      <label>How many?<input id="count" type="number" min="1" max="10" value="1"></label>
    </div>
    <label>A note for us<input id="note" maxlength="140" placeholder="Please wrap it" autocomplete="off"></label>
    <div><button>Order</button></div>
    <p class="no" id="no" role="alert"></p>
  </form>
  <div class="desk">
    <button id="ring">Ring for the worker</button>
    <button class="quiet" id="later">One minute later</button>
    <button class="quiet" id="service" aria-pressed="false">Put the mail service out of order</button>
    <p id="said" role="status">Mails wait here until the worker makes a round.</p>
  </div>
  <div class="lists">
    <section>
      <h2>Orders</h2>
      <ul id="orders"></ul>
      <p class="none" id="noorders">Nobody has ordered anything yet.</p>
    </section>
    <section>
      <h2>What arrived</h2>
      <ul id="letters"></ul>
      <p class="none" id="noletters">No mail has arrived yet.</p>
    </section>
  </div>
</main>`,
  script: String.raw`
const HOW = { waiting: 'on its way', sent: 'sent', failed: 'gave up' }
let down = false

function part(tag, text, className = '') {
  const element = document.createElement(tag)
  element.textContent = text
  element.className = className
  return element
}

async function draw() {
  const [orders, office] = await Promise.all([call('GET', '/orders'), call('GET', '/office')])
  down = office.mood === 'down'
  $('time').textContent = new Date(office.now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  $('service').textContent = down ? 'Repair the mail service' : 'Put the mail service out of order'
  $('service').setAttribute('aria-pressed', down)
  $('orders').replaceChildren(...orders.map(o => {
    const li = part('li', '', 'order ' + o.mail)
    li.append(part('b', o.count + ' × ' + o.item), part('span', HOW[o.mail] ?? 'no mail', 'how'), part('span', 'Order ' + o.id + ', ' + o.email))
    return li
  }))
  $('letters').replaceChildren(...office.letters.map(l => {
    const li = part('li', '', 'letter')
    li.append(part('b', 'To ' + l.to), part('span', l.text))
    return li
  }).reverse())
  $('noorders').hidden = orders.length > 0
  $('noletters').hidden = office.letters.length > 0
}

/** Does something, says what came of it, and draws everything again. */
async function act(work) {
  $('no').textContent = ''
  try {
    const said = await work()
    if (said) $('said').textContent = said
    await draw()
  } catch (error) {
    $('no').textContent = error.message
  }
}

$('form').onsubmit = event => {
  event.preventDefault()
  act(async () => {
    const order = await call('POST', '/orders', { email: $('email').value, item: $('item').value, count: Number($('count').value), ...($('note').value && { note: $('note').value }) })
    $('note').value = ''
    return 'Order ' + order.id + ' is taken. Its mail is in the outbox.'
  })
}
$('ring').onclick = () => act(async () => {
  const { sent } = await call('POST', '/rounds')
  return sent ? 'The worker has sent ' + sent + (sent === 1 ? ' mail.' : ' mails.') : 'The worker has sent nothing.'
})
$('later').onclick = () => act(() => call('POST', '/clock', { minutes: 1 }).then(() => 'A minute goes by.'))
$('service').onclick = () => act(() => call('PUT', '/office', { mood: down ? 'fine' : 'down' }).then(() => (down ? 'The mail service is fine again.' : 'The mail service is out of order.')))

act(async () => {})`,
})
