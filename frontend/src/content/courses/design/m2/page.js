// The page for a group of friends on a trip.
import { page } from '../page.js'

export default page({
  title: 'Weekend in Ghent',
  style: String.raw`
:root { --main: #7a2e4d; --ground: #f1ddd0; --ink: #3a1626; --plus: #1f6b4a; --minus: #b3361f; }
body { color: var(--ink); }
h1 { font: 700 2rem/1.1 Georgia, 'Times New Roman', serif; }
h2 { margin: 0 0 .6rem; font: 700 1.15rem/1.2 Georgia, 'Times New Roman', serif; }
main { display: grid; gap: 1.5rem; max-width: 56rem; }
.friends { display: grid; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.friends li { display: grid; grid-template-columns: 4rem 1fr 5.5rem; align-items: center; gap: .6rem; font-weight: 600; }
.scale { position: relative; height: 1.6rem; border-radius: .3rem; background: linear-gradient(to right, transparent calc(50% - 1px), var(--ink) 0 calc(50% + 1px), transparent 0), #fff8; }
.scale i { position: absolute; top: .3rem; bottom: .3rem; width: var(--size); border-radius: .2rem; transition: width .5s; }
.scale .plus { left: 50%; background: var(--plus); }
.scale .minus { right: 50%; background: var(--minus); }
.friends b { text-align: right; font-variant-numeric: tabular-nums; }
.pay { margin: .9rem 0 0; padding: 0; list-style: none; }
.pay li { padding: .15rem 0; }
form { display: grid; gap: .8rem; padding: 1.1rem; border-radius: .9rem; background: #fff; }
.row { display: flex; flex-wrap: wrap; gap: .8rem; }
.row > label { flex: 1 1 8rem; }
label, legend { font-weight: 600; font-size: .95rem; }
label input, label select { display: block; width: 100%; margin-top: .25rem; font-weight: 400; }
fieldset { margin: 0; padding: 0; border: 0; }
fieldset label { display: inline-flex; align-items: center; gap: .4rem; margin: .25rem 1.2rem 0 0; font-weight: 400; }
fieldset input { width: auto; margin: 0; accent-color: var(--main); }
.exact { display: grid; grid-template-columns: repeat(auto-fit, minmax(6rem, 1fr)); gap: .6rem; }
.exact[hidden] { display: none; }
form button { justify-self: start; }
.say { min-height: 1.5em; margin: 0; font-weight: 600; }
.say.no { color: var(--minus); }
.till { margin: 0; padding: 1.2rem 1.1rem 1.6rem; background: #fffdf8; font: 400 .95rem/1.5 ui-monospace, 'Courier New', monospace; list-style: none;
  mask: conic-gradient(from -45deg at 50% 100%, #000 90deg, #0000 0) 50% / 14px 100%, linear-gradient(#000 0 0) top / 100% calc(100% - 7px) no-repeat; }
.till li { padding: .35rem 0; border-bottom: 1px dashed #b9a59a; }
.till li:last-child { border: 0; }
.till span { display: flex; justify-content: space-between; gap: 1rem; font-weight: 700; }
.till small { font-size: .85rem; }
@media (min-width: 46rem) { main { grid-template-columns: 1fr 1fr; } header { grid-column: 1 / -1; } .right { grid-row: 2 / span 2; grid-column: 2; } }`,
  body: String.raw`
<main>
  <header>
    <h1>Weekend in Ghent</h1>
  </header>
  <section aria-labelledby="who">
    <h2 id="who">Who gets money back</h2>
    <ul class="friends" id="friends"></ul>
    <ul class="pay" id="pay" aria-label="How to settle up"></ul>
  </section>
  <form id="new">
    <h2>Somebody paid</h2>
    <div class="row">
      <label>What for <input id="what" maxlength="24" autocomplete="off" required></label>
      <label>Euros <input id="euros" inputmode="decimal" autocomplete="off" required></label>
      <label>Who paid <select id="payer"></select></label>
    </div>
    <fieldset>
      <legend>How do you split it?</legend>
      <label><input type="radio" name="way" value="equal" checked> Equally</label>
      <label><input type="radio" name="way" value="exact"> Exact amounts</label>
    </fieldset>
    <div class="exact" id="exact" hidden></div>
    <button>Add it</button>
    <p class="say" id="say" role="status"></p>
  </form>
  <section class="right" aria-labelledby="list">
    <h2 id="list">What you spent</h2>
    <ol class="till" id="till"></ol>
  </section>
</main>`,
  script: String.raw`
const IDEAS = [['Train tickets', '84.00'], ['Waffles', '13.50'], ['Boat trip', '38.00'], ['Dinner', '92.75'], ['Museum', '46.00'], ['Coffee', '11.90']]
let next = 0
let people = []

const euros = cents => (cents < 0 ? '−' : '') + '€' + (Math.abs(cents) / 100).toFixed(2)
const cents = text => Math.round(Number(text.trim().replace(',', '.')) * 100)
const isExact = () => document.querySelector('[name=way]:checked').value === 'exact'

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

function draw(group) {
  if (!people.length) {
    people = group.people
    $('payer').append(...people.map(name => make('option', name)))
    $('exact').append(...people.map(name => {
      const label = make('label', name + ' ')
      const input = make('input')
      input.inputMode = 'decimal'
      input.dataset.name = name
      label.append(input)
      return label
    }))
  }
  const most = Math.max(1, ...people.map(name => Math.abs(group.balances[name] || 0)))
  $('friends').replaceChildren(...people.map(name => {
    const balance = group.balances[name] || 0
    const row = make('li')
    const scale = make('div', undefined, 'scale')
    const bar = make('i', undefined, balance < 0 ? 'minus' : 'plus')
    bar.style.setProperty('--size', Math.abs(balance) / most * 48 + '%')
    scale.append(bar)
    row.append(make('span', name), scale, make('b', euros(balance)))
    return row
  }))
  $('pay').replaceChildren(...group.payments.map(p => make('li', p.from + ' pays ' + p.to + ' ' + euros(p.cents) + '.')))
  if (!group.payments.length) $('pay').append(make('li', 'Everybody is even.'))
  $('till').replaceChildren(...group.expenses.map(e => {
    const item = make('li')
    const line = make('span')
    line.append(make('b', e.what), make('b', euros(e.cents)))
    const shares = people.filter(name => e.shares[name]).map(name => name + ' ' + euros(e.shares[name]))
    item.append(line, make('small', 'Paid by ' + e.payer + '. ' + shares.join(', ')))
    return item
  }))
  if (!group.expenses.length) $('till').append(make('li', 'Nothing yet.'))
}

/** Does something, and shows the group afterwards, whether it worked or not. */
async function act(work) {
  try { await work() } catch (error) { say(error.message, true) }
  try { draw(await call('GET', '/api/group')) } catch (error) { say(error.message, true) }
}

function suggest() {
  const [what, amount] = IDEAS[next % IDEAS.length]
  $('what').value = what
  $('euros').value = amount
  if (people.length) $('payer').value = people[next % people.length]
  for (const input of $('exact').querySelectorAll('input')) input.value = ''
  next++
}

for (const way of document.querySelectorAll('[name=way]')) way.onchange = () => { $('exact').hidden = !isExact() }

$('new').onsubmit = event => {
  event.preventDefault()
  act(async () => {
    const expense = { what: $('what').value.trim(), cents: cents($('euros').value), payer: $('payer').value }
    if (!Number.isFinite(expense.cents)) throw new Error('Type the euros as a number, for example 12.50')
    if (isExact()) {
      expense.amounts = {}
      for (const input of $('exact').querySelectorAll('input')) if (input.value.trim()) expense.amounts[input.dataset.name] = cents(input.value) || 0
    }
    await call('POST', '/api/expenses', expense)
    say(expense.what + ': ' + euros(expense.cents) + ', paid by ' + expense.payer + '.')
    suggest()
  })
}

suggest()
act(async () => {})`,
})
