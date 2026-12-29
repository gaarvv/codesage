// The kiosk: the goods on the left, and the purchases beside it. Each purchase is a small railway line,
// and its train goes back if somebody says no.
import { page } from '../page.js'

export default page({
  title: 'Forgot something?',
  style: String.raw`
:root { --main: #b01c48; --ground: #cbd7e4; --ink: #14243b; --paper: #fff; --quiet: #4a5a70; --rail: #9fb0c3; }
body { color: var(--ink); }
main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.6rem; max-width: 68rem; }
h1 { font: 800 clamp(1.7rem, 7vw, 2.3rem)/1.05 ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif; letter-spacing: -.02em; }
h2 { margin: 0 0 .7rem; font-size: 1.15rem; }
ul, ol { margin: 0; padding: 0; list-style: none; }
.kiosk { align-self: start; }
.awning { position: relative; z-index: 1; height: 2.1rem; margin: 0 -.45rem; border-radius: .5rem .5rem 0 0; background: linear-gradient(90deg, var(--main) 50%, var(--paper) 50%) 0 0 / 4rem 100% round; }
.awning::after { content: ''; position: absolute; inset: 100% 0 auto; height: 1rem; background: radial-gradient(25% 100% at 25% 0, var(--main) 96%, transparent) 0 0 / 4rem 1rem round, radial-gradient(25% 100% at 75% 0, var(--paper) 96%, transparent) 0 0 / 4rem 1rem round; filter: drop-shadow(0 2px 1px rgb(20 36 59 / .25)); }
.counter { padding: 2rem 1rem .4rem; border-radius: 0 0 .6rem .6rem; background: #f3f7fb; }
.who { display: grid; grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr)); gap: .7rem; margin: 1rem 0; }
.who label { font-weight: 600; }
.who select { display: block; width: 100%; margin-top: .2rem; }
#goods { display: grid; gap: .4rem; }
#goods button { display: grid; grid-template-columns: minmax(0, 1fr) auto 3.4rem; align-items: baseline; gap: .8rem; width: 100%; padding: .6rem .9rem; background: var(--paper); color: inherit; text-align: left; box-shadow: inset 0 0 0 1px var(--rail); }
#goods button:hover { box-shadow: inset 0 0 0 2px var(--main); }
#goods button:disabled { cursor: progress; }
#goods small { color: var(--quiet); font-size: .9rem; font-weight: 400; }
#goods span { text-align: right; font-variant-numeric: tabular-nums; }
.no { min-height: 1.5rem; margin: .6rem 0 0; }
.no, .away { color: #96173a; font-weight: 600; }
.none, .away { margin: 0; }
.none { color: var(--quiet); }
.lines { display: grid; gap: .7rem; }
.line { --tone: #1c56b0; padding: .8rem 1rem .9rem; border-radius: .6rem; background: var(--paper); }
.line.undoing { --tone: #8f4700; }
.line.done { --tone: #17663a; }
.line.refused { --tone: #55616f; }
.line header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; }
.line header span { color: var(--quiet); font-weight: 400; }
.line i { color: var(--tone); font-style: normal; font-weight: 700; }
.track { position: relative; margin-top: .8rem; }
.track ol { display: grid; grid-template-columns: repeat(var(--stops), minmax(0, 1fr)); }
.track ol::before { content: ''; position: absolute; top: .5rem; right: calc(50% / var(--stops)); left: calc(50% / var(--stops)); height: .25rem; background: var(--rail); }
.track li { position: relative; padding: 1.5rem .2rem 0; color: var(--quiet); font-size: .85rem; line-height: 1.25; text-align: center; }
.track li::before { content: ''; position: absolute; top: .075rem; left: calc(50% - .55rem); box-sizing: border-box; width: 1.1rem; height: 1.1rem; border: .2rem solid var(--rail); border-radius: 50%; background: var(--paper); }
.track li.reached { color: var(--ink); font-weight: 600; }
.track li.reached::before { border-color: var(--tone); }
.train { position: absolute; top: 0; left: calc((var(--at) + .5) / var(--stops) * 100%); width: 2.1rem; height: 1.25rem; margin-left: -1.05rem; border-radius: .35rem .8rem .3rem .3rem; background: var(--tone); transition: left .6s ease-in-out, background .3s; }
.train::before { content: ''; position: absolute; top: .25rem; right: .3rem; width: .55rem; height: .4rem; border-radius: .1rem .35rem .1rem .1rem; background: var(--paper); box-shadow: -.75rem 0 0 -.02rem var(--paper); }
.undoing .train { scale: -1 1; }
.why { margin: .6rem 0 0; color: var(--tone); }
#payments { display: grid; gap: .3rem; }
#payments li:not(.none, .away) { display: grid; grid-template-columns: minmax(0, 1fr) auto 5.2rem; gap: .8rem; padding: .45rem 1rem; border-radius: .5rem; background: #dfe8f1; font-variant-numeric: tabular-nums; }
#payments b { text-align: right; }
.right { display: grid; align-content: start; gap: 1.6rem; }
[hidden] { display: none !important; }
@media (min-width: 46rem) { main { grid-template-columns: minmax(17rem, 2fr) minmax(0, 3fr); } }`,
  body: String.raw`
<main>
  <section class="kiosk">
    <div class="awning"></div>
    <div class="counter">
      <h1>Forgot something?</h1>
      <div class="who">
        <label>Who pays?<select id="card"><option>Ann</option><option>Ben</option></select></label>
        <label>Where are you?<select id="place"><option>Platform 3</option><option>Hotel Astoria</option><option>The lighthouse</option></select></label>
      </div>
      <ul id="goods"></ul>
      <p class="no" id="no" role="alert"></p>
    </div>
  </section>
  <div class="right">
    <section>
      <h2>Purchases</h2>
      <p class="none" id="nothing">Nobody has bought anything yet.</p>
      <ul class="lines" id="lines"></ul>
    </section>
    <section>
      <h2>At the bank</h2>
      <ul id="payments"></ul>
    </section>
  </div>
</main>`,
  script: String.raw`
const SAYS = { open: 'Under way', undoing: 'On the way back', done: 'Done', refused: 'Refused' }
const euro = cents => (cents / 100).toFixed(2)
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' })
const left = new Map() // item → where it says how many are left
const lines = new Map() // number of the purchase → its line
let waiting = null // a basket that nobody has answered yet

/** A basket keeps its number until there is an answer. So another click after an error is not another purchase. */
async function buy(item) {
  const wish = { item, count: 1, card: $('card').value, place: $('place').value }
  const same = waiting && Object.keys(wish).every(key => waiting[key] === wish[key])
  if (!same) waiting = { ...wish, basket: crypto.getRandomValues(new Uint32Array(3)).join('-') }
  $('no').textContent = ''
  const buttons = [...$('goods').querySelectorAll('button')]
  buttons.forEach(b => { b.disabled = true })
  try {
    await call('POST', '/api/shop/purchases', waiting)
    waiting = null
  } catch (e) {
    $('no').textContent = e.message
  }
  buttons.forEach(b => { b.disabled = false })
  buttons.find(b => b.dataset.item === item).focus()
  await look()
}

async function showGoods() {
  try {
    const offers = await call('GET', '/api/shop/offers')
    $('goods').replaceChildren(...offers.map(({ item, price }) => {
      const line = make('li')
      const button = make('button')
      button.dataset.item = item
      button.onclick = () => buy(item)
      left.set(item, make('small'))
      button.append(item, left.get(item), make('span', '', euro(price)))
      line.append(button)
      return line
    }))
  } catch (e) {
    $('no').textContent = e.message
  }
}

async function showShelf() {
  const shelf = await call('GET', '/api/stock/shelf').catch(() => [])
  for (const [item, place] of left) {
    const good = shelf.find(g => g.item === item)
    place.textContent = good ? good.pieces + ' left' : 'how many?'
  }
}

async function showBank() {
  try {
    for (const { name, cents } of await call('GET', '/api/bank/cards')) {
      const option = [...$('card').options].find(o => o.value === name)
      option.textContent = name + ' has ' + euro(cents)
      option.value = name
    }
    const payments = await call('GET', '/api/bank/payments')
    $('payments').replaceChildren(...payments.length ? payments.map(p => {
      const line = make('li')
      line.append(p.id + ', ' + p.card, make('span', '', euro(p.cents)), make('b', '', p.state))
      return line
    }) : [make('li', 'none', 'No payments yet.')])
  } catch (e) {
    $('payments').replaceChildren(make('li', 'away', e.message))
  }
}

/** One purchase as a railway line. Its train stands at the last step that is done. */
function lineOf(purchase, stops) {
  const line = make('li')
  const header = make('header')
  const title = make('b', '', purchase.item + ' ')
  title.append(make('span', '', 'No. ' + purchase.id + ' for ' + purchase.card + ', ' + euro(purchase.total)))
  const track = make('div', 'track')
  track.style.setProperty('--stops', stops.length)
  const list = make('ol')
  list.append(...stops.map(name => make('li', '', name)))
  track.append(list, make('div', 'train'))
  header.append(title, make('i'))
  line.append(header, track, make('p', 'why'))
  return line
}

async function showPurchases() {
  let purchases
  try {
    purchases = await call('GET', '/api/shop/purchases')
    const stops = ['Ordered', ...await call('GET', '/api/shop/steps')]
    for (const purchase of purchases) {
      const { id, step, state, why } = purchase
      if (!lines.has(id)) lines.set(id, lineOf(purchase, stops))
      const line = lines.get(id)
      line.className = 'line ' + state
      line.querySelector('i').textContent = SAYS[state]
      line.querySelector('.track').style.setProperty('--at', step)
      line.querySelectorAll('li').forEach((stop, i) => { stop.className = i <= step ? 'reached' : '' })
      line.querySelector('.why').textContent = why ?? ''
      line.querySelector('.why').hidden = !why
    }
    const now = purchases.map(p => lines.get(p.id))
    if (now.some((line, i) => $('lines').children[i] !== line)) $('lines').replaceChildren(...now)
    $('nothing').hidden = purchases.length > 0
    $('nothing').className = 'none'
    $('nothing').textContent = 'Nobody has bought anything yet.'
  } catch (e) {
    $('nothing').hidden = false
    $('nothing').className = 'away'
    $('nothing').textContent = e.message
  }
  return purchases
}

/** Looks at everything. As long as something is under way, it looks again after a moment. */
let next
async function look() {
  clearTimeout(next)
  const [purchases] = await Promise.all([showPurchases(), showShelf(), showBank()])
  clearTimeout(next)
  if (!purchases || purchases.some(p => p.state === 'open' || p.state === 'undoing')) next = setTimeout(look, 2000)
}

/** Whoever comes back to this page sees what’s new. */
document.addEventListener('visibilitychange', () => { if (!document.hidden) look() })
showGoods().then(look)`,
})
