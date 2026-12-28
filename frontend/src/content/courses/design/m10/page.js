// The station kitchen: the menu on the left, the orders in the middle, and the kitchen’s tickets on the right.
import { page } from '../page.js'

export default page({
  title: 'The station kitchen',
  style: String.raw`
:root { --main: #b3301a; --ground: #cfe2e8; --ink: #0f2a33; --steel: #7f98a2; --paper: #fff; --quiet: #45606a; }
body { color: var(--ink); }
main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.5rem; max-width: 74rem; }
h1 { font: 800 clamp(1.8rem, 7vw, 2.6rem)/1 system-ui, sans-serif; letter-spacing: -.03em; }
h2 { margin: 0 0 .6rem; font-size: 1.15rem; }
ul { display: grid; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.top { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .5rem 1.5rem; }
.points { margin: 0; padding: .3rem .8rem .25rem; border-radius: 2rem; background: #ffd24d; font-weight: 700; }
.who { display: grid; grid-template-columns: minmax(0, 1fr) 5.5rem; gap: .7rem; margin-bottom: .8rem; }
.who label { font-weight: 600; }
.who input { display: block; width: 100%; margin-top: .2rem; }
.dish { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: .8rem; padding: .45rem .5rem .45rem 1rem; border-radius: .6rem; background: var(--paper); }
.dish b { font-weight: 600; }
.dish span { font-variant-numeric: tabular-nums; }
#dearer { margin-top: .7rem; }
.order { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 .8rem; padding: .55rem 1rem; border-radius: .6rem; background: var(--paper); }
.order small { color: var(--quiet); font-size: .9rem; }
.order i { grid-row: span 2; align-self: center; padding: .15rem .7rem .1rem; border-radius: 1rem; background: #ffe3b0; color: #5e3a00; font-style: normal; font-weight: 700; }
.order.ready i { background: #c9ecd0; color: #0c4a21; }
.rail { padding-top: .9rem; border-top: .7rem solid var(--steel); border-radius: .35rem .35rem 0 0; }
.rail ul { grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); align-items: start; gap: .9rem; margin-top: -1.2rem; }
.ticket { padding: 1rem .9rem 1.4rem; background: var(--paper); font: 600 .95rem/1.45 ui-monospace, monospace; clip-path: polygon(0 0, 100% 0, 100% calc(100% - .6rem), 87.5% 100%, 75% calc(100% - .6rem), 62.5% 100%, 50% calc(100% - .6rem), 37.5% 100%, 25% calc(100% - .6rem), 12.5% 100%, 0 calc(100% - .6rem)); overflow-wrap: anywhere; }
.ticket p { margin: 0 0 .7rem; }
.ticket button { padding: .35rem .8rem; }
.none, .away { margin: 0; color: var(--quiet); }
.away, .no { color: #96230f; font-weight: 600; }
.rail .none, .rail .away { padding-top: .6rem; }
.no { min-height: 1.5rem; margin: .6rem 0 0; }
[hidden] { display: none !important; }
@media (min-width: 40rem) { main { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .top, .rail { grid-column: 1 / -1; } }
@media (min-width: 64rem) { main { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.15fr); } .rail { grid-column: auto; } }`,
  body: String.raw`
<main>
  <div class="top">
    <h1>The station kitchen</h1>
    <p class="points" id="points" hidden></p>
  </div>
  <section>
    <h2>Order on the train</h2>
    <div class="who">
      <label>Your name<input id="guest" value="Ann" maxlength="30" autocomplete="off"></label>
      <label>How many?<input id="count" type="number" min="1" max="9" value="1"></label>
    </div>
    <ul id="dishes"></ul>
    <button class="quiet" id="dearer">Raise all prices</button>
    <p class="no" id="no" role="alert"></p>
  </section>
  <section>
    <h2>Orders</h2>
    <ul id="orders"></ul>
  </section>
  <section class="rail">
    <h2>Kitchen</h2>
    <ul id="tickets"></ul>
  </section>
</main>`,
  script: String.raw`
const euro = cents => (cents / 100).toFixed(2)
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' })
const button = (text, work) => { const b = make('button', '', text); b.onclick = work; return b }
let dishes = []

/** Fills one part of the page. If its service is away, only this part says so. */
async function fill(id, url, none, item) {
  let lines
  try {
    const all = await call('GET', url)
    lines = all.length ? all.map(item) : [make('li', 'none', none)]
  } catch (e) {
    lines = [make('li', 'away', e.message)]
  }
  $(id).replaceChildren(...lines)
}

const showMenu = () => fill('dishes', '/api/menu/dishes', 'There is nothing to eat today.', dish => {
  dishes = dishes.filter(d => d.id !== dish.id).concat(dish)
  const line = make('li', 'dish')
  const order = button('Order', () => act('POST', '/api/orders/orders', { guest: $('guest').value, dish: dish.id, count: Number($('count').value) }))
  order.setAttribute('aria-label', 'Order ' + dish.name)
  line.append(make('b', '', dish.name), make('span', '', euro(dish.price)), order)
  return line
})

const showOrders = () => fill('orders', '/api/orders/orders', 'Nobody is hungry yet.', order => {
  const line = make('li', 'order ' + order.state)
  line.append(make('b', '', order.count + ' × ' + order.dish), make('i', '', order.state === 'ready' ? 'ready' : 'on its way'), make('small', '', 'No. ' + order.id + ' for ' + order.guest + ', ' + euro(order.total)))
  return line
})

const showTickets = () => fill('tickets', '/api/kitchen/tickets', 'No tickets. Time to clean up.', ticket => {
  const line = make('li', 'ticket')
  const ready = button('Ready', () => act('POST', '/api/kitchen/tickets/' + ticket.id + '/ready'))
  ready.setAttribute('aria-label', 'Number ' + ticket.id + ' is ready')
  line.append(make('p', '', 'No. ' + ticket.id + ' ' + ticket.guest + ': ' + ticket.count + ' × ' + ticket.dish), ready)
  return line
})

/** Points come with a service of their own. Before it’s there, nobody misses it. */
async function showPoints() {
  const { points } = await call('GET', '/api/rewards/points/' + encodeURIComponent($('guest').value)).catch(() => ({}))
  $('points').hidden = points === undefined
  $('points').textContent = $('guest').value + ' has ' + points + (points === 1 ? ' point' : ' points')
}

/** Does something, and looks at everything again once the news has got round. */
async function act(method, url, body) {
  $('no').textContent = ''
  try {
    await call(method, url, body)
  } catch (e) {
    $('no').textContent = e.message
  }
  await new Promise(done => setTimeout(done, 250))
  await Promise.all([showOrders(), showTickets(), showPoints()])
}

/** Whoever comes back to this page sees what’s new. */
const look = () => { showMenu(); showOrders(); showTickets() }
document.addEventListener('visibilitychange', () => { if (!document.hidden) look() })

$('dearer').onclick = async () => {
  for (const dish of dishes) await call('PUT', '/api/menu/dishes/' + dish.id, { price: dish.price + 50 }).catch(() => {})
  showMenu()
}
look()`,
})
