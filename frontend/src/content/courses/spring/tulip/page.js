// The page of Tulip. It takes a buyer and a seller to make a trade, so each trade is a tulip: a green stem and
// a crimson flower, as high as its price, and the bigger the more shares it was.
import { page } from '../../design/page.js'

export default page({
  title: 'Tulip',
  style: String.raw`
:root { --main: #4b2456; --ground: #fbfafd; --sky: #ebe6f4; --soil: #2c1733; --ink: #2c1733; --soft: #604f69; --line: #d6cce2; --leaf: #399660; --stem: #1f6a40; --flower: #a80f38; }
body { color: var(--ink); }
main, .sky > *, .soil > * { max-width: 66rem; margin-inline: auto; }
main { padding: 1.4rem 1.25rem 2rem; }
.sky { padding: 1.1rem 1.25rem 0; background: var(--sky); }
header { display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: .6rem 1.5rem; }
.price { display: flex; flex-wrap: wrap; align-items: baseline; gap: .1rem .8rem; margin: .15rem 0 0; }
.price strong:empty { display: none; }
.price strong { font-size: 2.6rem; line-height: 1.1; font-weight: 700; font-variant-numeric: tabular-nums; }
select, input { width: 100%; font-weight: 400; }
label { display: grid; gap: .2rem; font-weight: 600; }
#symbol { width: auto; }
#lamp { display: flex; align-items: center; gap: .5rem; padding: .35rem 0; background: none; color: var(--ink); font-weight: 600; text-align: left; }
#lamp svg { flex: none; }
#bed { position: relative; min-height: 12rem; touch-action: pan-y; }
#bed svg { display: block; width: 100%; }
#bed text { font: 500 13px system-ui, sans-serif; fill: var(--soft); font-variant-numeric: tabular-nums; }
.level { stroke: #cfc4df; stroke-width: 1; }
.stem { fill: none; stroke: var(--stem); stroke-linecap: round; }
.blade { fill: var(--leaf); }
.cup { fill: var(--flower); stroke: var(--sky); stroke-width: 1.5; }
.fold { fill: none; stroke: #e58aa3; stroke-width: 1.4; stroke-linecap: round; }
.tulip { transition: opacity .15s; }
.looking .tulip:not(.this) { opacity: .28; }
.fresh { animation: grow .8s cubic-bezier(.25, 1.35, .5, 1) backwards; transform-box: fill-box; transform-origin: 50% 100%; }
@keyframes grow { from { transform: scaleY(0); } }
.nothing { position: absolute; inset: auto 0 1.6rem; display: grid; justify-items: start; gap: .9rem; }
.nothing p { margin: 0; max-width: 34rem; font-size: 1.15rem; }
.nothing .no { color: var(--flower); font-size: 1rem; font-weight: 600; }
.soil { padding: .7rem 1.25rem; background: var(--soil); color: #f4eefa; }
.soil p { margin: 0 0 .25rem; display: flex; flex-wrap: wrap; justify-content: space-between; gap: .1rem 1.5rem; min-height: 1.5rem; }
.soil summary { cursor: pointer; }
.soil :focus-visible { outline-color: #f4eefa; }
.soil details[open] { padding-bottom: .4rem; }
.trades { max-height: 16rem; overflow: auto; margin-top: .5rem; }
.desk { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.6rem 2.4rem; align-items: start; }
h2 { margin: 0 0 .6rem; font-size: 1.25rem; line-height: 1.25; }
h3 { margin: 1.3rem 0 .3rem; font-size: 1rem; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: .28rem .5rem .28rem 0; text-align: right; font-weight: 400; }
th:first-child, td:first-child { text-align: left; }
thead th { color: var(--soft); }
.own td, .own th, .trades td { border-top: 1px solid var(--line); }
.own thead * { border-top: 0; }
.own td + td { white-space: nowrap; }
.trades td { border-color: #59405f; }
.trades thead th { color: #d9cbe2; }
.book { table-layout: fixed; }
.book td { padding: .1rem 0; }
.book th { padding-right: 0; }
.book th:first-child { width: 5.6rem; }
.book th:last-child { width: 4.2rem; }
.book button { width: 100%; padding: .22rem 0; background: none; color: var(--ink); font-weight: 600; text-align: left; font-variant-numeric: tabular-nums; }
.book button:hover { text-decoration: underline; text-underline-offset: 3px; }
.bar { display: flex; align-items: center; gap: .5rem; }
.bar i { flex: none; height: 1.05rem; min-width: 3px; border-radius: 0 4px 4px 0; }
.asks i { background: var(--flower); }
.bids i { background: var(--leaf); }
.book .middle td { padding: .5rem 0; color: var(--soft); text-align: left; }
.sides { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; margin: 0 0 .9rem; padding: 0; border: 0; }
.sides label { position: relative; display: block; }
.sides input { position: absolute; opacity: 0; }
.sides span { display: block; padding: .5rem; border-radius: .5rem; box-shadow: inset 0 0 0 2px var(--line); text-align: center; cursor: pointer; }
.sides input:checked + .buy { background: var(--stem); box-shadow: none; color: #fff; }
.sides input:checked + .sell { background: var(--flower); box-shadow: none; color: #fff; }
.sides input:focus-visible + span { outline: 3px solid var(--main); outline-offset: 3px; }
.row { display: flex; flex-wrap: wrap; align-items: end; gap: .7rem; margin-top: .8rem; }
.row label { flex: 1 1 7rem; }
.tick { display: flex; align-items: center; gap: .5rem; margin-top: .7rem; font-weight: 400; }
.tick input { width: 1.1rem; height: 1.1rem; accent-color: var(--main); }
button:disabled { opacity: .45; cursor: default; }
input:disabled { background: #efebf4; border-color: var(--line); color: var(--soft); }
.link { padding: .1rem 0; background: none; color: var(--main); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.told { min-height: 1.5rem; margin: .7rem 0 0; font-weight: 600; }
.told.no { color: var(--flower); }
.note { margin: 0; color: var(--soft); }
.more { margin-top: 1.8rem; padding-top: 1.2rem; border-top: 3px solid var(--sky); }
.scroll { overflow-x: auto; }
@media (max-width: 44rem) { .desk { grid-template-columns: minmax(0, 1fr); } }`,
  body: String.raw`
<section class="sky" aria-label="The market">
  <header>
    <div>
      <h1>Tulip</h1>
      <p class="price"><strong id="last"></strong> <span id="what">Nothing is traded here yet.</span> <select id="symbol" aria-label="Which share" hidden></select></p>
    </div>
    <button id="lamp" type="button" title="Ask the audit again"></button>
  </header>
  <div id="bed"></div>
</section>
<section class="soil" aria-label="The trades">
  <p id="read"><span>It takes a buyer and a seller to make a tulip.</span></p>
  <details id="list" hidden><summary>All of these trades in a table</summary><div class="trades" tabindex="0" role="group" aria-label="The last trades"><table><thead><tr><th>Price</th><th>Shares</th><th>Buyer</th><th>Seller</th></tr></thead><tbody id="trades"></tbody></table></div></details>
</section>
<main>
  <div class="desk">
    <section>
      <h2>Who’s waiting</h2>
      <table class="book">
        <thead><tr><th>Price</th><th style="text-align:left">Shares</th><th>Orders</th></tr></thead>
        <tbody class="asks" id="asks"></tbody>
        <tbody><tr class="middle"><td colspan="3" id="middle">The book is empty.</td></tr></tbody>
        <tbody class="bids" id="bids"></tbody>
      </table>
      <div class="row"><button type="button" class="quiet" id="robots" aria-pressed="false">Let the robots trade</button></div>
      <p id="busy" class="note" style="margin-top:.6rem">All of them trade at random, faster than you can click.</p>
    </section>
    <section>
      <h2 id="mine">Your orders</h2>
      <form id="form">
        <div class="row" style="margin:0 0 .9rem"><label>You are <select id="me"></select></label></div>
        <fieldset class="sides"><legend class="note" hidden>What do you want to do?</legend>
          <label><input type="radio" name="side" value="BUY" checked><span class="buy">Buy</span></label>
          <label><input type="radio" name="side" value="SELL"><span class="sell">Sell</span></label>
        </fieldset>
        <div class="row"><label>Shares <input id="shares" type="number" min="1" max="1000000" value="5" required></label><label>Price in euros <input id="cents" type="number" min="0.01" max="10000" step="0.01" value="10.00" required></label></div>
        <label class="tick"><input type="checkbox" id="any"> At any price</label>
        <div class="row"><button id="go">Send the order</button></div>
        <p id="told" class="told" role="status"></p>
      </form>
      <div class="own"><h3 id="has">What you have</h3><table><thead><tr><td></td><th>Free</th><th>Set aside</th></tr></thead><tbody id="purse"></tbody></table></div>
    </section>
  </div>
  <div class="desk more">
    <section class="own">
      <h2>Your orders</h2>
      <div class="scroll"><table><tbody id="orders"></tbody></table></div>
    </section>
    <section class="own">
      <h2>Your last lines in the books</h2>
      <div class="scroll"><table><tbody id="lines"></tbody></table></div>
    </section>
  </div>
  <div class="desk more">
    <form id="join">
      <h2>Somebody new</h2>
      <div class="row" style="margin:0"><label>Name <input id="name" maxlength="40" required autocomplete="off"></label><label>Money, in euros <input id="brings" type="number" min="0" max="1000000" step="0.01" value="1000" required></label></div>
      <div class="row"><button class="quiet">Let them in</button></div>
      <p id="joined" class="told" role="status"></p>
    </form>
    <form id="found">
      <h2>A new company, founded by you</h2>
      <div class="row" style="margin:0"><label>Symbol <input id="short" maxlength="5" pattern="[A-Za-z]{2,5}" title="2 to 5 letters" placeholder="ROSE" required autocomplete="off"></label><label>Name <input id="long" maxlength="60" required autocomplete="off"></label><label>Shares <input id="many" type="number" min="1" max="1000000" value="100" required></label></div>
      <div class="row"><button class="quiet">Go public</button></div>
      <p id="founded" class="told" role="status"></p>
    </form>
  </div>
</main>`,
  script: String.raw`
let people = []
let listings = []
let trades = []
let symbol = null
let me = null
let seen = null
let key = null
let robots = null
let trouble = ''

/** Like call, but a refusal is an answer as well: { ok, status, body }. */
async function ask(method, url, body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const answer = await response.json().catch(() => null)
  return { ok: response.ok, status: response.status, body: answer }
}
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e }
const row = (...cells) => make('tr', {}, ...cells.map(c => make('td', {}, c)))
const tell = (id, text, tone = '') => { $(id).textContent = text; $(id).className = 'told ' + tone }
const why = ({ status, body }, later) => (status >= 500 ? later : (body && (body.detail || body.title || body.error)) || 'The server answered ' + status)
const euros = cents => (cents / 100).toFixed(2)
const amount = (n, asset) => (asset === 'EUR' ? euros(n) : String(n))
const listed = answer => (answer.ok && Array.isArray(answer.body) ? answer.body : [])
const name = id => (people.find(p => p.id === id) || { name: id === 0 ? 'the world' : 'number ' + id }).name
const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

async function load() {
  people = listed(await ask('GET', '/api/traders'))
  listings = listed(await ask('GET', '/api/listings'))
  if (!people.some(p => p.id === me)) me = people.length ? people[0].id : null
  if (!listings.some(l => l.symbol === symbol)) symbol = listings.length ? listings[0].symbol : null
  $('me').replaceChildren(...people.map(p => make('option', { value: p.id, textContent: p.name, selected: p.id === me })))
  $('symbol').replaceChildren(...listings.map(l => make('option', { value: l.symbol, textContent: l.symbol, selected: l.symbol === symbol })))
  $('symbol').hidden = listings.length < 2
  for (const id of ['go', 'robots']) $(id).disabled = !people.length || !symbol
  await look()
}

/** Everything that can change with a trade. */
async function look() {
  await Promise.all([market(), own()])
}

async function market() {
  if (!symbol) { bed(); return }
  const wanted = symbol
  const [found, book] = await Promise.all([ask('GET', '/api/trades/' + wanted), ask('GET', '/api/book/' + wanted)])
  if (symbol !== wanted) return
  trades = listed(found).reverse()
  const company = listings.find(l => l.symbol === symbol)
  const newest = trades[trades.length - 1]
  $('last').textContent = newest ? euros(newest.cents) : ''
  $('what').textContent = 'euros for one share of ' + company.name
  if (!newest) $('what').textContent = 'Nobody has traded ' + company.name + ' yet.'
  waiting(book)
  bed()
}

function waiting({ ok, body }) {
  const bids = (ok && body && body.bids) || []
  const asks = (ok && body && body.asks) || []
  const most = Math.max(1, ...[...bids, ...asks].map(l => l.shares))
  const line = (l, side) => {
    const price = make('button', { type: 'button', textContent: euros(l.cents), title: 'Take this price', onclick: () => { $('any').checked = false; free(); $('cents').value = euros(l.cents); document.querySelector('[name=side][value=' + side + ']').checked = true } })
    price.setAttribute('aria-label', euros(l.cents) + ', take this price')
    const bar = make('div', { className: 'bar' }, make('i'), String(l.shares))
    bar.firstChild.style.width = 'calc((100% - 3.2rem) * ' + l.shares / most + ')'
    return row(price, bar, String(l.orders))
  }
  $('asks').replaceChildren(...asks.slice(0, 6).reverse().map(l => line(l, 'BUY')))
  $('bids').replaceChildren(...bids.slice(0, 6).map(l => line(l, 'SELL')))
  $('middle').textContent = !ok ? 'The book comes with step 3.' : !bids.length && !asks.length ? 'The book is empty. Send an order, and it waits here.' : (asks.length ? 'Above: wants to sell. ' : 'Nobody wants to sell. ') + (bids.length ? 'Below: wants to buy.' : 'Nobody wants to buy.')
}

async function own() {
  $('mine').textContent = me === null ? 'Your order' : 'Your order, ' + name(me)
  if (me === null) { $('purse').replaceChildren(row('Euros', '–', '–')); $('orders').replaceChildren(row('Nobody trades here yet.')); $('lines').replaceChildren(row('The books are empty.')); return }
  const wanted = me
  const [purse, orders, lines] = await Promise.all(['', '/orders', '/entries'].map(part => ask('GET', '/api/traders/' + wanted + part)))
  if (me !== wanted) return
  const has = purse.ok && purse.body ? purse.body : null
  $('purse').replaceChildren(...(has ? [row('Euros', euros(has.cash), euros(has.cashHeld)), ...(has.shares || []).map(s => row(s.symbol, String(s.free), String(s.held)))] : [row('Euros', '–', '–')]))
  $('orders').replaceChildren(...listed(orders).sort((a, b) => (b.state === 'OPEN') - (a.state === 'OPEN')).slice(0, 8).map(o => {
    const text = (o.side === 'BUY' ? 'Buy ' : 'Sell ') + o.shares + ' ' + o.symbol + (o.cents ? ' at ' + euros(o.cents) : ' at any price')
    const state = { OPEN: o.remaining === o.shares ? 'waits' : o.remaining + ' wait', FILLED: 'done', CANCELLED: o.remaining === o.shares ? 'taken back' : 'done, but for ' + o.remaining }[o.state]
    const back = make('button', { type: 'button', className: 'link', textContent: 'Take back', onclick: () => cancel(o.id) })
    back.setAttribute('aria-label', 'Take back: ' + text)
    return row(text, state, o.state === 'OPEN' ? back : '')
  }))
  if (!$('orders').children.length) $('orders').replaceChildren(row('You haven’t sent any order yet.'))
  $('lines').replaceChildren(...listed(lines).slice(0, 8).map(l => row(l.why, l.pocket === 'HELD' ? 'set aside' : 'free', (l.amount > 0 ? '+' : '−') + amount(Math.abs(l.amount), l.asset) + ' ' + l.asset)))
  if (!$('lines').children.length) $('lines').replaceChildren(row('There’s nothing about you in the books.'))
}

/** The bed: one tulip for each trade, the newest on the right. */
function bed() {
  $('list').hidden = !trades.length
  $('trades').replaceChildren(...[...trades].reverse().map(t => row(euros(t.cents), String(t.shares), name(t.buyer), name(t.seller))))
  const wide = $('bed').clientWidth || 640
  const high = 236
  if (!trades.length) {
    const open = make('button', { type: 'button', textContent: 'Open the market', onclick: begin })
    $('bed').replaceChildren(make('div', { className: 'nothing' }, ...(trouble ? [make('p', { className: 'no', textContent: trouble })] : []), make('p', { textContent: symbol ? 'Nothing grows here yet. As soon as somebody buys what somebody else sells, the first tulip comes up.' : 'Nothing grows here yet. Shall four people and a company come in?' }), ...(symbol ? [] : [open])))
    read()
    return
  }
  const left = 52
  const shown = trades.slice(-Math.max(8, Math.floor((wide - left) / 15)))
  const prices = shown.map(t => t.cents)
  let [low, top] = [Math.min(...prices), Math.max(...prices)]
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 50000, 100000].find(s => s * 3 >= top - low) || Math.ceil((top - low) / 3)
  low = Math.floor(low / step) * step
  top = Math.max(Math.ceil(top / step) * step, low + step)
  const y = cents => 166 - (cents - low) / (top - low) * 118
  const gap = Math.min(54, (wide - left - 14) / shown.length)
  const most = Math.max(...shown.map(t => t.shares))
  const size = t => Math.max(.55, Math.sqrt(t.shares / most)) * Math.min(1, gap / 26 + .12)
  const lines = []
  for (let c = low; c <= top; c += step) lines.push('<line class="level" x1="' + left + '" x2="' + wide + '" y1="' + y(c) + '" y2="' + y(c) + '"/><text x="0" y="' + (y(c) + 4) + '">' + euros(c) + '</text>')
  const all = shown.map((t, i) => {
    const x = left + gap * (i + .5)
    const k = size(t)
    const lean = ((t.id * 7) % 5 - 2) * 1.6
    const at = y(t.cents)
    const side = t.id % 2 ? 1 : -1
    const foot = high
    const leaf = 13 * k + 3
    return '<g class="tulip" data-i="' + i + '"><g class="' + (seen && !seen.has(t.id) ? 'fresh' : '') + '">'
      + '<path class="stem" stroke-width="' + (1.6 + 1.8 * k).toFixed(1) + '" d="M' + x + ' ' + foot + ' Q ' + (x + lean) + ' ' + (foot + at) / 2 + ' ' + x + ' ' + (at + 10 * k) + '"/>'
      + '<path class="blade" d="M' + x + ' ' + foot + ' Q ' + (x + side * leaf * 1.35) + ' ' + (foot - 16 * k - 8) + ' ' + (x + side * leaf) + ' ' + (foot - 40 * k - 8) + ' Q ' + (x + side * 1) + ' ' + (foot - 26 * k) + ' ' + x + ' ' + foot + ' Z"/>'
      + '<g transform="translate(' + x + ' ' + at + ') scale(' + k.toFixed(2) + ')"><path class="cup" d="M0 15 C -13 15 -15 2 -12 -13 L -5.5 -5 L 0 -16 L 5.5 -5 L 12 -13 C 15 2 13 15 0 15 Z"/><path class="fold" d="M-5 9 C -7.5 4 -7 0 -5.5 -3 M5 9 C 7.5 4 7 0 5.5 -3"/></g></g></g>'
  })
  const words = shown.length + (shown.length === 1 ? ' trade' : ' trades') + ', from ' + euros(Math.min(...prices)) + ' to ' + euros(Math.max(...prices)) + '. The last one was at ' + euros(prices[prices.length - 1]) + '.'
  $('bed').innerHTML = '<svg role="img" aria-label="' + words + '" height="' + high + '" viewBox="0 0 ' + wide + ' ' + high + '">' + lines.join('') + all.join('') + '</svg>'
  seen = new Set(trades.map(t => t.id))
  read()
  const picture = $('bed').firstChild
  const near = e => { const i = Math.max(0, Math.min(shown.length - 1, Math.floor((e.clientX - picture.getBoundingClientRect().left - left) / gap))); picture.classList.add('looking'); picture.querySelectorAll('.tulip').forEach((g, n) => g.classList.toggle('this', n === i)); read(shown[i]) }
  picture.onpointermove = near
  picture.onpointerdown = near
  picture.onpointerleave = () => { picture.classList.remove('looking'); read() }
}

/** What’s written on the soil: about one trade, or how to read the bed. */
function read(trade) {
  if (!trade) { $('read').replaceChildren(make('span', { textContent: 'It takes a buyer and a seller to make a tulip.' }), ...(trades.length ? [make('span', { textContent: 'The higher, the dearer. The bigger, the more shares.' })] : [])); return }
  const at = new Date(trade.madeAt)
  $('read').replaceChildren(make('span', {}, make('strong', { textContent: euros(trade.cents) }), ' for each of ' + trade.shares + (trade.shares === 1 ? ' share' : ' shares')), make('span', { textContent: 'from ' + name(trade.seller) + ' to ' + name(trade.buyer) + (isNaN(at) ? '' : ', ' + at.toLocaleTimeString('en-GB')) }))
}

/** The lamp: does the audit find anything? */
async function audit() {
  const { ok, body } = await ask('GET', '/api/audit')
  const wrong = ok && body && Array.isArray(body.wrong) ? body.wrong : null
  const [colour, sign, text] = !wrong ? ['#604f69', '<path d="M7 11h8" />', 'Nobody checks the books yet'] : wrong.length ? ['#a80f38', '<path d="M7.5 7.5l7 7m0-7l-7 7"/>', wrong[0] + (wrong.length > 1 ? ' And ' + (wrong.length - 1) + ' more.' : '')] : ['#1f6a40', '<path d="M6.5 11.5l3 3 6-6.5"/>', 'The books are right']
  $('lamp').innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="11" fill="' + colour + '"/><g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + sign + '</g></svg>'
  $('lamp').append(make('span', { textContent: text }))
}
$('lamp').onclick = audit

/** Four people, a company, and the first few orders. */
async function begin() {
  trouble = ''
  const send = async (url, body, later) => { const got = await ask('POST', url, body); if (!got.ok) throw new Error(why(got, later)); return got.body }
  try {
    const all = []
    for (const who of ['Ada', 'Bo', 'Cleo', 'Dev']) all.push((await send('/api/traders', { name: who, cents: 100000 }, 'Something broke on the server. Joining comes with step 1.')).id)
    const [ada, bo, cleo, dev] = all
    me = ada
    await load()
    await send('/api/listings', { symbol: 'TULP', name: 'the Tulip Company', founder: bo, shares: 400 }, 'The four are here. A company comes with step 2.')
    symbol = 'TULP'
    await load()
    const orders = [[bo, 'SELL', 1040, 20], [bo, 'SELL', 1000, 12], [bo, 'SELL', 1010, 8], [cleo, 'BUY', 1000, 6], [dev, 'BUY', 1010, 9], [ada, 'BUY', 980, 10], [cleo, 'BUY', 1040, 14], [dev, 'SELL', 980, 4], [cleo, 'BUY', 1020, 6], [bo, 'SELL', 1020, 15], [dev, 'BUY', 990, 7], [bo, 'SELL', 1060, 25], [cleo, 'BUY', 970, 12]]
    for (const [trader, side, cents, shares] of orders) await send('/api/orders', { trader, symbol, side, cents, shares, key: newKey() }, 'The company is here. Orders come with step 3.')
  } catch (problem) {
    trouble = problem.message
  }
  await load()
  await audit()
}

const free = () => { $('cents').disabled = $('any').checked }
$('any').onchange = free
$('me').onchange = () => { me = Number($('me').value); tell('told', ''); own() }
$('symbol').onchange = () => { symbol = $('symbol').value; seen = null; market() }
$('form').oninput = () => { key = null }

$('form').onsubmit = async event => {
  event.preventDefault()
  // The key stays the same until an answer comes, so sending again can’t make a second order.
  key = key || newKey()
  const side = document.querySelector('[name=side]:checked').value
  const any = $('any').checked
  let sent
  try { sent = await ask('POST', '/api/orders', { trader: me, symbol, side, shares: Number($('shares').value), cents: any ? null : Math.round(Number($('cents').value) * 100), key }) } catch { tell('told', 'No answer. Send it again, it can’t be counted twice.', 'no'); return }
  key = null
  if (!sent.ok || !sent.body) tell('told', sent.status === 400 ? 'An order needs a number of shares and a price.' : why(sent, 'Something broke on the server. Orders come with step 3.'), 'no')
  else {
    const o = sent.body
    const done = o.shares - o.remaining
    tell('told', o.state === 'FILLED' ? 'Done. All ' + o.shares + ' found somebody.' : o.state === 'CANCELLED' ? (done ? done + ' found somebody. The rest came back.' : 'Nobody was there, so all of it came back.') : done ? done + ' found somebody. The other ' + o.remaining + ' wait in the book.' : 'Your order waits in the book.')
  }
  await look()
  await audit()
}

async function cancel(id) {
  const sent = await ask('DELETE', '/api/orders/' + id)
  tell('told', sent.ok ? 'You’ve taken it back.' : why(sent, 'Something broke on the server. Taking back comes with step 6.'), sent.ok ? '' : 'no')
  await look()
  await audit()
}

$('join').onsubmit = async event => {
  event.preventDefault()
  const sent = await ask('POST', '/api/traders', { name: $('name').value, cents: Math.round(Number($('brings').value) * 100) })
  if (!sent.ok || !sent.body) { tell('joined', sent.status === 400 ? 'They need a name, and not more than a million.' : why(sent, 'Something broke on the server. Joining comes with step 1.'), 'no'); return }
  me = sent.body.id
  $('name').value = ''
  await load()
  tell('joined', 'You’re ' + sent.body.name + ' now.')
  audit()
}

$('found').onsubmit = async event => {
  event.preventDefault()
  if (me === null) { tell('founded', 'Somebody has to be there first.', 'no'); return }
  const sent = await ask('POST', '/api/listings', { symbol: $('short').value.toUpperCase(), name: $('long').value, founder: me, shares: Number($('many').value) })
  if (!sent.ok || !sent.body) { tell('founded', why(sent, 'Something broke on the server. Companies come with step 2.'), 'no'); return }
  symbol = sent.body.symbol
  seen = null
  await load()
  tell('founded', 'All ' + sent.body.shares + ' shares are yours. Offer some of them.')
  $('short').value = $('long').value = ''
  audit()
}

/** The robots send orders around the last price, one after the other. */
$('robots').onclick = () => {
  robots = robots ? null : {}
  $('robots').textContent = robots ? 'Stop the robots' : 'Let the robots trade'
  $('robots').setAttribute('aria-pressed', String(!!robots))
  if (robots) run(robots)
}
async function run(turn) {
  const die = n => Math.floor(Math.random() * n)
  let [sent, no] = [0, 0]
  while (robots === turn) {
    const last = trades.length ? trades[trades.length - 1].cents : 1000
    const side = die(2) ? 'BUY' : 'SELL'
    const cents = die(8) ? Math.max(1, last + Math.round(last / 200) * (die(9) - 4 + (side === 'BUY' ? 0 : 1))) : null
    const got = await ask('POST', '/api/orders', { trader: people[die(people.length)].id, symbol, side, cents, shares: 1 + die(10), key: newKey() })
    if (got.status >= 500) { $('busy').textContent = 'The robots have stopped: something broke on the server.'; $('robots').click(); return }
    sent++
    if (!got.ok) no++
    $('busy').textContent = sent + ' orders from the robots, ' + no + ' refused.'
    await look()
    if (sent % 4 === 0) await audit()
    await new Promise(done => setTimeout(done, 420))
  }
  audit()
}

let width = 0
new ResizeObserver(() => { if ($('bed').clientWidth !== width) { width = $('bed').clientWidth; bed() } }).observe($('bed'))
load().then(audit)`,
})
