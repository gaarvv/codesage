// The page of the Battleships server: a sea chart. Everything on it was said by the server.
import { page } from '../../design/page.js'

export default page({
  title: 'Battleships',
  style: String.raw`
:root { --main: #17405e; --ground: #e4edf0; --sea: #bcd9e4; --deep: #a5c9d8; --ink: #17303f; --red: #c0322b; }
body { color: var(--ink); }
main { max-width: 60rem; }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem 1.2rem; }
form { display: flex; align-items: center; gap: .5rem; }
#number { width: 6.5rem; }
#say { min-height: 3rem; margin: .8rem 0; padding: .7rem 1rem; border-radius: .6rem; background: var(--main); color: #fff; font-weight: 600; }
#say.no { background: var(--red); }
#say.win { background: #176b3e; }
.seas { display: grid; grid-template-columns: 1.35fr 1fr; gap: 1.4rem; align-items: start; }
h2 { display: flex; justify-content: space-between; gap: 1rem; margin: 0 0 .4rem; font-size: 1.05rem; }
h2 span { font-weight: 500; }
.sea { display: grid; grid-template-columns: 1.3rem repeat(10, 1fr); gap: 2px; padding: .4rem .5rem .5rem .2rem; border-radius: .6rem; background: #fff; }
.sea i { display: grid; place-items: center; font: 600 .75rem/1 system-ui, sans-serif; }
.sea .cell { position: relative; aspect-ratio: 1; min-width: 0; padding: 0; border-radius: 3px; background: var(--sea); }
.sea button.cell:hover { background: #ffd977; }
.sea .cell.ship { background: #5b7485; }
.sea .cell.miss::after { content: ''; position: absolute; inset: 38%; border-radius: 50%; background: var(--main); }
.sea .cell.hit::after, .sea .cell.sunk::after { content: ''; position: absolute; inset: 14%; background: var(--red); clip-path: polygon(20% 0, 50% 30%, 80% 0, 100% 20%, 70% 50%, 100% 80%, 80% 100%, 50% 70%, 20% 100%, 0 80%, 30% 50%, 0 20%); }
.sea .cell.last { outline: 3px solid var(--red); outline-offset: -1px; z-index: 1; }
.sea .cell.last::after { animation: land .35s ease-out; }
@keyframes land { from { transform: scale(2.6); opacity: 0; } }
.log { margin: .9rem 0 0; }
.log fieldset { display: flex; flex-wrap: wrap; gap: .3rem 1rem; margin: 0; padding: 0; border: 0; }
.log p { margin: .4rem 0 0; min-height: 1.5rem; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
@media (max-width: 40rem) { .seas { grid-template-columns: 1fr; } .mine .sea { max-width: 17rem; } }`,
  body: String.raw`
<main>
  <header>
    <h1>Battleships</h1>
    <form id="start">
      <label for="number">Game number</label>
      <input id="number" type="number" min="0" max="999999" required>
      <button>New game</button>
      <button type="button" class="quiet" id="up">Give up</button>
    </form>
  </header>
  <p id="say" role="status">Start a game. With the same number, a friend gets the same ships. Who needs fewer shots?</p>
  <div class="seas">
    <section>
      <h2>The robot’s sea <span id="theirs"></span></h2>
      <div class="sea" id="target"></div>
      <div class="log">
        <fieldset id="which">
          <legend>Your shots</legend>
          <label><input type="radio" name="result" value="" checked> All</label>
          <label><input type="radio" name="result" value="hit"> Hits</label>
          <label><input type="radio" name="result" value="sunk"> Sunk</label>
          <label><input type="radio" name="result" value="miss"> Misses</label>
        </fieldset>
        <p id="shots"></p>
      </div>
    </section>
    <section class="mine">
      <h2>Your fleet <span id="ours"></span></h2>
      <div class="sea" id="home"></div>
    </section>
  </div>
</main>`,
  script: String.raw`
const ROWS = 'ABCDEFGHIJ'
let game = null
let busy = false
let last = []

function say(text, tone = '') { $('say').textContent = text; $('say').className = tone }
const ships = n => (n === undefined ? '' : n + (n === 1 ? ' ship left' : ' ships left'))

/** Draws one sea. In the robot's, every square without a shot is a button. */
function draw(id, shots, own, aim) {
  const cells = [document.createElement('i')]
  for (let c = 1; c <= 10; c++) cells.push(Object.assign(document.createElement('i'), { textContent: c }))
  for (const row of ROWS) {
    cells.push(Object.assign(document.createElement('i'), { textContent: row }))
    for (let c = 1; c <= 10; c++) {
      const square = row + c
      const shot = shots.find(s => s.square === square)
      const cell = document.createElement(aim && !shot ? 'button' : 'span')
      cell.className = 'cell' + (shot ? ' ' + shot.result : '') + (own.includes(square) ? ' ship' : '') + (last.includes(id + square) ? ' last' : '')
      if (aim && !shot) { cell.onclick = () => shoot(square); cell.setAttribute('aria-label', 'Shoot at ' + square); cell.dataset.square = square }
      else if (shot) { cell.setAttribute('role', 'img'); cell.setAttribute('aria-label', square + ', ' + shot.result) }
      cells.push(cell)
    }
  }
  $(id).replaceChildren(...cells)
}

async function show() {
  draw('target', game ? game.yourShots : [], [], game && !game.winner)
  draw('home', game ? game.robotShots : [], game ? game.yours.flatMap(s => s.squares) : [], false)
  $('theirs').textContent = game ? ships(game.robotsLeft) : ''
  $('ours').textContent = game ? ships(game.yoursLeft) : ''
  $('up').disabled = !game
  if (!game) { $('shots').textContent = ''; return }
  const result = document.querySelector('[name=result]:checked').value
  const shots = await call('GET', '/api/games/' + game.id + '/shots' + (result && '?result=' + result)).catch(() => null)
  $('shots').textContent = !shots ? 'The list of your shots comes with step 5.' : shots.length ? shots.map(s => s.square).join(', ') : 'None yet'
}

async function begin(number) {
  try {
    const started = await call('POST', '/api/games', { number })
    if (!started.yours) throw new Error('The server started a game, but didn’t say what it looks like. That’s for step 2.')
    game = started
    last = []
    say('Game ' + number + '. Your turn: click a square in the robot’s sea.')
  } catch (error) { game = null; say(/404/.test(error.message) ? 'The server can’t start games yet. That’s step 2.' : error.message, 'no') }
  show()
}

const told = shot => shot.square + ' is a ' + (shot.result === 'miss' ? 'miss' : 'hit') + (shot.result === 'sunk' ? ', and the ship is sunk' : '')

async function shoot(square) {
  if (busy) return
  busy = true
  try {
    const round = await call('POST', '/api/games/' + game.id + '/shots', { square })
    last = ['target' + round.yours.square, ...(round.robots ? ['home' + round.robots.square] : [])]
    game = await call('GET', '/api/games/' + game.id)
    if (game.winner === 'you') say('You’ve won with ' + game.yourShots.length + ' shots! Send a friend the number ' + game.number + '.', 'win')
    else if (game.winner) say('The robot has won. It needed ' + game.robotShots.length + ' shots.', 'no')
    else say(told(round.yours) + '. ' + (round.robots ? 'The robot shoots at ' + round.robots.square + ': ' + (round.robots.result === 'miss' ? 'a miss.' : 'it hits' + (round.robots.result === 'sunk' ? ', and sinks a ship!' : '!')) : ''))
  } catch (error) { say(/404|405/.test(error.message) ? 'The server doesn’t know what to do with a shot yet. That’s step 3.' : error.message, 'no') }
  await show()
  busy = false
  const next = document.querySelector('[data-square]')
  if (document.activeElement === document.body && next) next.focus({ preventScroll: true })
}

$('start').onsubmit = event => { event.preventDefault(); begin(Number($('number').value)) }
$('up').onclick = async () => {
  try { await call('DELETE', '/api/games/' + game.id); game = null; last = []; say('You’ve given up. The robot is very pleased.') } catch { say('Giving up comes with step 5.', 'no') }
  show()
}
$('which').onchange = show
$('number').value = Math.floor(Math.random() * 10000)
show()`,
})
