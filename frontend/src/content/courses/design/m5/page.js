// The page of the marketing people: long addresses go in, posters come out.
import { page } from '../page.js'

export default page({
  title: 'Short links',
  style: String.raw`
:root { --main: #0c5b52; --ground: #f7c548; --ink: #14322e; --paper: #fffdf6; }
body { color: var(--ink); }
h1 { font: 800 2.4rem/1 system-ui, sans-serif; letter-spacing: -.03em; }
main { display: grid; gap: 1.25rem; max-width: 54rem; }
form { display: grid; grid-template-columns: 1fr 12rem auto; align-items: end; gap: .7rem; padding: 1.1rem; border-radius: .9rem; background: var(--main); color: #fff; }
form label { font-weight: 600; font-size: .95rem; }
form input { display: block; width: 100%; margin-top: .3rem; border-color: transparent; color: var(--ink); font-weight: 400; }
form button { background: var(--ground); color: var(--ink); }
form :focus-visible { outline-color: #fff; }
.display { min-height: 1.5rem; margin: 0; font-weight: 600; }
.display.no { color: #a3210f; }
.wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 1rem; margin: 0; padding: 0; list-style: none; }
.wall li { display: grid; grid-template-rows: auto auto 1fr auto; gap: .35rem; padding: 1rem; border-top: .6rem solid var(--main); border-radius: .25rem; background: var(--paper); box-shadow: 0 3px 0 #0002; }
.wall li.new { animation: hang .5s ease-out; }
@keyframes hang { from { transform: rotate(-4deg) translateY(-1.5rem); opacity: 0; } }
.wall a { overflow-wrap: anywhere; color: var(--main); font: 800 1.45rem/1.15 system-ui, sans-serif; text-decoration: none; }
.wall a:hover { text-decoration: underline; }
.wall p { margin: 0; }
.long { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; font-size: .88rem; }
.visits { align-self: end; font-variant-numeric: tabular-nums; }
.visits b { font-size: 1.5rem; }
.wall button { padding: .35rem .7rem; font-size: .9rem; }
.empty { padding: 2rem 1rem; border: 2px dashed var(--ink); border-radius: .5rem; text-align: center; }
[hidden] { display: none !important; }
@media (max-width: 40rem) { form { grid-template-columns: 1fr; } }`,
  body: String.raw`
<main>
  <h1>Short links for long journeys</h1>
  <form id="make">
    <label>Long address<input id="url" type="text" autocomplete="off" required></label>
    <label>Name, if you like<input id="code" maxlength="40" autocomplete="off" placeholder="summer-sale"></label>
    <button>Make it short</button>
  </form>
  <p class="display" id="display" role="status"></p>
  <ul class="wall" id="wall" aria-label="Short links"></ul>
  <p class="empty" id="empty" hidden>No posters yet. Make your first short link.</p>
  <p><button class="quiet" id="more" hidden>Older links</button></p>
</main>`,
  script: String.raw`
const OFFERS = ['https://trains.example/offers/summer?from=Porto&to=Lisbon&class=first&bike=yes', 'https://trains.example/night-trains/valley-to-harbour?month=8&cabin=2', 'https://trains.example/museum/steam/tickets?day=sunday&family=1', 'https://trains.example/jobs/driver?start=autumn&training=paid']
const PAGE = 6
let links = [] // what is on the wall
let next = null // the way to the older ones
let fresh = null // the code that was just made
let offer = 0

function say(text, no = false) {
  $('display').textContent = text
  $('display').classList.toggle('no', no)
}

const older = async after => call('GET', '/links?limit=' + PAGE + (after ? '&after=' + encodeURIComponent(after) : ''))

/** Back to the newest ones. */
async function newest() {
  const page = await older()
  links = page.links
  next = page.next
}

function draw() {
  $('empty').hidden = links.length > 0
  $('more').hidden = next === null || next === undefined
  $('wall').replaceChildren(...links.map(poster))
}

function poster({ code, url, visits }) {
  const li = document.createElement('li')
  if (code === fresh) li.className = 'new'

  const short = document.createElement('a')
  short.href = '/' + code
  short.target = '_blank'
  short.rel = 'noopener'
  short.textContent = '/' + code
  short.onclick = event => {
    if (self === top) return setTimeout(() => act(() => look(code)), 600)
    event.preventDefault() // In here, no new window can open. So we only see where it leads.
    act(async () => {
      const reply = await fetch('/' + code, { redirect: 'manual' })
      const to = reply.headers.get('Location')
      if (reply.status !== 302 || !to) throw new Error('/' + code + ' should send people on with 302, but answered ' + reply.status)
      await look(code)
      say('Somebody opened /' + code + ', and went on to ' + to)
    })
  }

  const long = document.createElement('p')
  long.className = 'long'
  long.textContent = url
  const count = document.createElement('p')
  count.className = 'visits'
  const number = document.createElement('b')
  number.textContent = visits
  count.append(number, visits === 1 ? ' visit' : ' visits')

  const back = document.createElement('button')
  back.className = 'quiet'
  back.textContent = 'Take it back'
  back.setAttribute('aria-label', 'Take back ' + code)
  back.onclick = () => act(async () => {
    await call('DELETE', '/links/' + code)
    links = links.filter(l => l.code !== code)
    say('/' + code + ' is gone, for good.')
  })
  const foot = document.createElement('p')
  foot.append(back)
  li.append(short, long, count, foot)
  return li
}

/** Gets the newest number of visits for one link. */
async function look(code) {
  const now = await call('GET', '/links/' + code)
  links = links.map(l => (l.code === code ? now : l))
}

/** Does something, and draws the wall afterwards, whether it worked or not. */
async function act(work) {
  try { await work() } catch (error) { say(error.message, true) }
  draw()
  fresh = null
}

$('make').onsubmit = event => {
  event.preventDefault()
  act(async () => {
    const code = $('code').value.trim()
    const made = await call('POST', '/links', { url: $('url').value.trim(), ...(code && { code }) })
    links = [made, ...links]
    fresh = made.code
    say('/' + made.code + ' is ready for the poster.')
    $('code').value = ''
    $('url').value = OFFERS[++offer % OFFERS.length]
    await newest()
  })
}
$('more').onclick = () => act(async () => {
  const page = await older(next)
  links = [...links, ...page.links]
  next = page.next
})

$('url').value = OFFERS[0]
act(newest)`,
})
