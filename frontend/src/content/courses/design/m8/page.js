// The web page of the news feed: a signal box with four cabinets that blink when they're
// asked, and telegrams from those you follow.
import { page } from '../page.js'

export default page({
  title: 'Trackside',
  style: String.raw`
:root { --main: #1d5c46; --ground: #dfe9e3; --ink: #14251d; --lamp: #ffb52e; --steel: #20342b; }
body { color: var(--ink); }
main, section { grid-template-columns: minmax(0, 1fr); }
main { display: grid; gap: 1.3rem; max-width: 46rem; }
h1 { font: 800 clamp(1.9rem, 7vw, 2.7rem)/1 system-ui, sans-serif; letter-spacing: -.035em; }
h2 { margin: 0; font-size: 1.15rem; }
.head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .8rem; }
.head select { margin-left: .4rem; font-weight: 600; }
.box { display: grid; gap: .8rem; padding: 1rem; border-radius: .5rem; background: var(--steel); color: #fff; }
.box p { margin: 0; min-height: 1.5rem; }
.cabinets { display: grid; grid-template-columns: repeat(4, 1fr); gap: .6rem; margin: 0; padding: 0; list-style: none; }
.cabinets li { display: grid; gap: .1rem; padding: .7rem .8rem; border-radius: .3rem; background: #2f4a3e; }
.cabinets b { display: flex; align-items: center; justify-content: space-between; }
.lamp { width: .95rem; height: .95rem; border-radius: 50%; background: #17261f; box-shadow: inset 0 0 0 2px #6d8a7c; }
.on .lamp { background: var(--lamp); box-shadow: 0 0 .9rem var(--lamp); }
.cabinets span { font-size: .9rem; }
.people { display: flex; flex-wrap: wrap; gap: .5rem; }
.people button[aria-pressed=true]::before { content: "✓ "; }
.new { display: flex; gap: .5rem; }
.new input { flex: 1; min-width: 0; }
.feed { display: grid; gap: .6rem; margin: 0; padding: 0; list-style: none; }
.feed li { padding: .7rem 1rem; border-left: .5rem solid var(--main); border-radius: .2rem; background: #fff; }
.feed b { display: block; font-size: .92rem; color: var(--main); }
.feed span { overflow-wrap: anywhere; }
.empty { margin: 0; padding: 1.4rem 1rem; border: 2px dashed var(--main); border-radius: .4rem; text-align: center; }
section { display: grid; gap: .7rem; }
.no { color: #a3210f; font-weight: 600; margin: 0; }
[hidden] { display: none !important; }
@media (max-width: 34rem) { .cabinets { grid-template-columns: 1fr 1fr; } }`,
  body: String.raw`
<main>
  <div class="head">
    <h1>Trackside</h1>
    <label>You are<select id="me"></select></label>
  </div>
  <section class="box" aria-label="The four machines">
    <ul class="cabinets" id="cabinets"></ul>
    <p id="trips" role="status">Here you see which machines are asked.</p>
  </section>
  <section>
    <h2>Whom do you follow?</h2>
    <div class="people" id="people"></div>
  </section>
  <section>
    <h2>Write something</h2>
    <form class="new" id="new">
      <input id="text" aria-label="What do you see?" placeholder="What do you see?" autocomplete="off">
      <button>Send</button>
    </form>
    <div><button class="quiet" id="others">Let the others write something</button></div>
  </section>
  <p class="no" id="no" role="alert" hidden></p>
  <section>
    <h2>Your feed</h2>
    <ul class="feed" id="feed"></ul>
    <p class="empty" id="empty">Nothing yet. Follow somebody, and what they write shows up here.</p>
    <div><button class="quiet" id="more" hidden>Show older ones</button></div>
  </section>
</main>`,
  script: String.raw`
const PEOPLE = ['Ann', 'Ben', 'Cem', 'Dee', 'Eva', 'Fay']
const SEEN = ['Fog at Lakeside', 'Two engines on one train', 'The night train is on time', 'Snow on the pass', 'A heron on platform 2', 'Steam at Mill Lane', 'The old clock works again', 'Forty freight wagons']
const at = name => '/people/' + encodeURIComponent(name)
let next = null
let before = []

function cabinet({ name, posts, lists, requests }, more) {
  const li = document.createElement('li')
  if (more) li.className = 'on'
  const title = document.createElement('b')
  title.textContent = name
  const lamp = document.createElement('i')
  lamp.className = 'lamp'
  title.append(lamp)
  const holds = document.createElement('span')
  holds.textContent = posts + (posts === 1 ? ' post, ' : ' posts, ') + lists + (lists === 1 ? ' list' : ' lists')
  const asked = document.createElement('span')
  asked.textContent = 'asked ' + requests + (requests === 1 ? ' time' : ' times')
  li.append(title, holds, asked)
  return li
}

/** Shows which machines had to work since the last look. */
async function look(what) {
  const state = await call('GET', '/machines')
  const more = state.map((m, i) => m.requests - (before[i] ? before[i].requests : 0))
  before = state
  $('cabinets').replaceChildren(...state.map((m, i) => cabinet(m, what && more[i])))
  const all = more.reduce((a, b) => a + b, 0)
  if (what) $('trips').textContent = what + ': ' + (all === 1 ? '1 request.' : all + ' requests.')
}

async function draw(older = false) {
  const page = await call('GET', at($('me').value) + '/feed?limit=5' + (older ? '&before=' + next : ''))
  const rows = page.posts.map(({ author, text }) => {
    const li = document.createElement('li')
    const who = document.createElement('b')
    who.textContent = author
    const line = document.createElement('span')
    line.textContent = text
    li.append(who, line)
    return li
  })
  if (older) $('feed').append(...rows)
  else $('feed').replaceChildren(...rows)
  next = page.next
  $('more').hidden = next === null
  $('empty').hidden = $('feed').children.length > 0
}

async function people() {
  const me = $('me').value
  const following = await call('GET', at(me) + '/following')
  $('people').replaceChildren(...PEOPLE.filter(name => name !== me).map(name => {
    const button = document.createElement('button')
    const yes = following.includes(name)
    button.className = yes ? '' : 'quiet'
    button.setAttribute('aria-pressed', yes)
    button.textContent = name
    button.onclick = async () => {
      await act(yes ? 'Not following ' + name + ' any more' : 'Following ' + name, () => call(yes ? 'DELETE' : 'PUT', at(me) + '/following/' + name))
      await people()
      const again = [...$('people').children].find(b => b.textContent === name)
      if (again) again.focus()
    }
    return button
  }))
}

/** Does something, counts what it costs, and draws the feed afterwards. */
async function act(what, work) {
  $('no').hidden = true
  try {
    await work()
    await look(what)
    await draw()
    before = await call('GET', '/machines')
  } catch (error) {
    $('trips').textContent = ''
    $('no').textContent = error.message
    $('no').hidden = false
  }
}

$('me').append(...PEOPLE.map(name => new Option(name)))
$('me').onchange = async () => {
  await people()
  await act('Opening the feed', draw)
}
$('new').onsubmit = event => {
  event.preventDefault()
  act('Writing a post', async () => {
    await call('POST', '/posts', { author: $('me').value, text: $('text').value })
    $('text').value = ''
  })
}
$('others').onclick = () => act('Five posts from the others', async () => {
  for (const author of PEOPLE.filter(name => name !== $('me').value)) {
    await call('POST', '/posts', { author, text: SEEN[Math.floor(Math.random() * SEEN.length)] })
  }
})
$('more').onclick = async () => {
  await draw(true)
  await look('Five older posts')
}

people().then(() => act('', async () => {}))`,
})
