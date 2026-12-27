// The league of the train spotters: every row is a train, and as long as its points.
import { page } from '../page.js'

export default page({
  title: 'The spotters’ league',
  style: String.raw`
:root { --main: #14406b; --ground: #cfe3ee; --ink: #10273d; --mine: #ffd447; --rail: #7f98a8; }
body { color: var(--ink); }
main { display: grid; gap: 1.2rem; max-width: 46rem; }
h1 { font: 800 clamp(1.9rem, 7vw, 2.7rem)/1 system-ui, sans-serif; letter-spacing: -.035em; }
h2 { margin: 0; font-size: 1.15rem; }
.seen { display: grid; gap: .8rem; padding: 1rem 1.1rem 1.1rem; border-radius: .4rem; background: #fff; }
.seen label { font-weight: 600; }
.seen input { display: block; width: min(16rem, 100%); margin-top: .3rem; }
.seen p { margin: 0; }
.trains { display: flex; flex-wrap: wrap; gap: .6rem; }
.trains button { display: grid; justify-items: start; line-height: 1.25; text-align: left; }
.trains b { font-size: 1.15rem; }
.display { min-height: 1.5rem; margin: 0; font-weight: 600; }
.display.no { color: #a3210f; }
.track { display: grid; gap: .55rem; margin: .6rem 0 0; padding: 0; list-style: none; }
.track li { display: grid; grid-template-columns: 2.2rem 1fr; align-items: center; gap: .6rem; }
.place { font: 800 1.35rem/1 system-ui, sans-serif; text-align: right; font-variant-numeric: tabular-nums; }
.line { border-bottom: 3px solid var(--rail); }
.train { display: flex; align-items: center; justify-content: space-between; gap: .8rem; width: max(9.5rem, var(--long)); padding: .4rem 1.1rem .4rem .8rem; border-radius: .3rem 1.4rem .2rem .3rem; background: var(--main); color: #fff; transition: width .5s ease-out; }
.train span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.train b { font-variant-numeric: tabular-nums; }
.mine .train { background: var(--mine); color: var(--ink); }
.empty { margin: 0; padding: 1.4rem 1rem; border: 2px dashed var(--main); border-radius: .4rem; text-align: center; }
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem 1.5rem; }
.foot p { margin: 0; }
[hidden] { display: none !important; }
@media (max-width: 30rem) { .trains { display: grid; grid-template-columns: 1fr 1fr; } }`,
  body: String.raw`
<main>
  <h1>The spotters’ league</h1>
  <section class="seen">
    <label>Your name<input id="name" maxlength="20" autocomplete="off" value="Ann"></label>
    <p id="what">What did you see today?</p>
    <div class="trains" id="trains" role="group" aria-labelledby="what"></div>
  </section>
  <p class="display" id="display" role="status"></p>
  <section>
    <h2>The best ten</h2>
    <ol class="track" id="track"></ol>
    <p class="empty" id="empty" hidden>Nobody has seen anything yet. Go and stand by the track.</p>
  </section>
  <div class="foot">
    <button class="quiet" id="others">Let the others watch, too</button>
    <p>The database was asked <b id="asked">0</b> times.</p>
  </div>
</main>`,
  script: String.raw`
const TRAINS = [['Steam engine', 50], ['Night train', 25], ['Freight train', 10], ['Tram', 3]]
const OTHERS = ['Ben', 'Cem', 'Dee', 'Eva', 'Fay', 'Gus', 'Hal', 'Ida', 'Jon', 'Kim', 'Lou', 'Mia']
const me = () => $('name').value.trim()

function say(text, no = false) {
  $('display').textContent = text
  $('display').classList.toggle('no', no)
}

/** "Ann is in place 3, with 45 points. 12 more, and Ben is caught." */
function told({ place, name, points, next }) {
  const start = name + ' is in place ' + place + ', with ' + points + (points === 1 ? ' point. ' : ' points. ')
  return start + (next ? next.points - points + ' more, and ' + next.name + ' is caught.' : 'Nobody is in front.')
}

function row({ place, name, points }, most) {
  const li = document.createElement('li')
  if (name === me()) li.className = 'mine'
  const number = document.createElement('span')
  number.className = 'place'
  number.textContent = place
  const line = document.createElement('div')
  line.className = 'line'
  const train = document.createElement('div')
  train.className = 'train'
  train.style.setProperty('--long', (100 * points) / most + '%')
  const who = document.createElement('span')
  who.textContent = name
  const count = document.createElement('b')
  count.textContent = points
  train.append(who, count)
  line.append(train)
  li.append(number, line)
  return li
}

async function draw() {
  const top = await call('GET', '/top')
  $('empty').hidden = top.length > 0
  $('track').replaceChildren(...top.map(p => row(p, top[0].points)))
  $('asked').textContent = (await call('GET', '/ledger')).asked
}

/** Does something, and draws the league afterwards. */
async function act(work) {
  try {
    await work()
    await draw()
  } catch (error) {
    say(error.message, true)
  }
}

$('trains').append(...TRAINS.map(([train, points]) => {
  const button = document.createElement('button')
  const name = document.createElement('b')
  name.textContent = train
  button.append(name, points + ' points')
  button.onclick = () => act(async () => {
    await call('POST', '/scores', { name: me(), points })
    say(told(await call('GET', '/players/' + encodeURIComponent(me()))))
  })
  return button
}))
$('others').onclick = () => act(async () => {
  await Promise.all(OTHERS.map(name => call('POST', '/scores', { name, points: TRAINS[Math.floor(Math.random() * TRAINS.length)][1] })))
  say(OTHERS.length + ' others have seen something as well.')
})
$('name').onchange = () => act(async () => say(''))

act(async () => {})`,
})
