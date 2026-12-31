// The page of Pumpkin: the town at two minutes past midnight, cut out of dark paper, with lamps behind it. The page is
// the phone of the guest and those of all eight coachmen, so it has to do what they do: report once a second, and answer.
import { page } from '../../design/page.js'

export default page({
  title: 'Pumpkin',
  style: String.raw`
:root { --main: #a8480f; --ground: #1c3745; --ink: #15232d; --street: #7fa3ab; --block: #35596a; --cut: #13242f; --lamp: #ffd277; --pumpkin: #f08a2c; --rib: #c9611a; --glass: #dff4fb; --moon: #e3edee; }
body { color: var(--moon); font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, 'URW Palladio L', 'Book Antiqua', 'TeX Gyre Pagella', Georgia, serif; font-size: 1.0625rem; }
main { max-width: 60rem; padding: 0 0 1.5rem; }
h1 { padding: .7rem 1rem .6rem; font-size: 1.75rem; font-weight: 600; }
h2 { margin: 0 0 .6rem; font-size: 1.25rem; line-height: 1.25; }
p { margin: 0; }
[hidden] { display: none !important; }
:focus-visible { outline-color: var(--lamp); }
.guest :focus-visible { outline-color: var(--main); }
.map { display: block; width: 100%; height: auto; background: var(--street); cursor: crosshair; }
.map text { font-family: inherit; font-weight: 600; fill: var(--ink); stroke: var(--street); stroke-linejoin: round; paint-order: stroke; text-anchor: middle; }
.map .place { fill: var(--moon); stroke: var(--block); }
.map .far { display: none; }
.lit { fill: var(--lamp); }
.cut { fill: var(--cut); }
.mine .shell { fill: #ffb04f; }
.below { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
.guest { padding: 1.1rem 1.1rem 1.4rem; background: var(--moon); color: var(--ink); }
.men { padding: 1.1rem 1.1rem 1.4rem; display: grid; gap: .9rem; align-content: start; }
.men h2 { margin: 0; }
.where { display: grid; grid-template-columns: 1fr 1fr; gap: .8rem; }
label { display: grid; gap: .2rem; }
select { width: 100%; min-width: 0; padding-right: .4rem; color: var(--ink); }
.price { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 .7rem; margin: 1rem 0; min-height: 3.6rem; align-content: center; }
.price strong { font-size: 2rem; line-height: 1.2; font-variant-numeric: lining-nums tabular-nums; }
button { border-radius: .3rem; }
button:hover:not(:disabled) { background: #8a3a0b; }
button:disabled { opacity: .55; cursor: default; }
button.quiet { background: none; }
.guest button.quiet:hover:not(:disabled) { background: #a8480f18; }
.men button { background: var(--lamp); color: var(--ink); }
.men button:hover:not(:disabled) { background: #ffe1a2; }
.men button.quiet { background: none; color: var(--lamp); box-shadow: inset 0 0 0 2px var(--lamp); }
.men button.quiet:hover:not(:disabled) { background: #ffd27722; }
.row { display: flex; flex-wrap: wrap; gap: .6rem; }
.way { display: grid; grid-template-columns: repeat(5, 1fr); margin: 1rem 0; padding: 0; list-style: none; text-align: center; font-size: 1rem; line-height: 1.2; }
.way li { position: relative; padding-top: 1.6rem; }
.way li::before { content: ''; position: absolute; left: 50%; top: 0; width: 1.05rem; height: 1.05rem; transform: translateX(-50%); border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #6b7f88; z-index: 1; }
.way li + li::after { content: ''; position: absolute; right: 50%; top: .46rem; width: 100%; height: 2px; background: #6b7f88; }
.way .past::before { background: #6b7f88; }
.way [aria-current]::before { width: 1.5rem; height: 1.3rem; top: -.13rem; border-radius: 50% 50% 46% 46%; background: linear-gradient(90deg, var(--rib) 22%, var(--pumpkin) 22% 40%, var(--rib) 40% 60%, var(--pumpkin) 60% 78%, var(--rib) 78%); box-shadow: none; }
.way [aria-current] { font-weight: 700; }
.news { min-height: 3em; }
.wire { margin-top: 1rem; }
.no { min-height: 1.5em; color: #ffc9a8; }
.sorry { min-height: 1.5em; margin-top: .6rem; color: #9b1c1c; }
@media (max-width: 40rem) {
  .below { grid-template-columns: 1fr; }
  .guest, .men { padding: 1rem; }
  .way { font-size: .9375rem; }
}`,
  body: String.raw`
<main>
  <h1>Pumpkin</h1>
  <svg class="map" id="map" viewBox="0 0 2000 1400" role="img" aria-label="Map of the town, with eight coaches on the streets"><g id="town"></g><g id="spots"></g><g id="crowd"></g><g id="coaches"></g></svg>
  <div class="below">
    <section class="guest" aria-labelledby="ride">
      <h2 id="ride">Where do you want to go?</h2>
      <div id="wish">
        <div class="where">
          <label>From<select id="from"></select></label>
          <label>To<select id="to"></select></label>
        </div>
        <p class="price"><strong id="cents"></strong><span id="why"></span></p>
        <button id="order">Order a coach</button>
      </div>
      <div id="trip" hidden>
        <ol class="way" id="way"></ol>
        <p class="news"><span id="news" role="status"></span> <span id="metres"></span></p>
        <div class="row"><button id="cancel" class="quiet">Cancel the ride</button><button id="again">Order another one</button></div>
        <p class="wire" id="wire"></p>
      </div>
      <p class="sorry" id="sorry" role="alert"></p>
    </section>
    <section class="men" aria-labelledby="men">
      <h2 id="men">The coachmen</h2>
      <p>Most of them say yes after a moment. Bert always says no, and Moth has fallen asleep.</p>
      <label>Whose reins do you take?<select id="reins"></select></label>
      <p id="job" role="status"></p>
      <div class="row" id="answers" hidden><button id="yes">Yes, I’ll go</button><button id="refuse" class="quiet">No, thanks</button></div>
      <button id="ball" class="quiet">Eight more guests want to go home</button>
      <p class="no" id="no" role="alert"></p>
    </section>
  </div>
</main>`,
  script: String.raw`
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const SPEED = 85 // metres in a second. These are no ordinary mice.
const PLACES = { 'The palace': [1000, 700], 'The gingerbread house': [200, 300], 'The high tower': [1800, 300], 'The windmill': [200, 1100], 'The three bears': [600, 1300], 'The wishing well': [1400, 900], 'The harbour': [1800, 1300] }
const STEPS = [['ASKED', 'Asked for'], ['ACCEPTED', 'On its way'], ['ARRIVED', 'At the door'], ['RIDING', 'Riding'], ['DONE', 'Home']]
const NAMES = ['Gus', 'Nib', 'Bert', 'Moth', 'Hazel', 'Crumb', 'Pip', 'Olive']
const START = [[900, 540], [1240, 700], [1100, 860], [700, 660], [300, 700], [1500, 300], [1700, 1000], [560, 1100]]
const drawn = (tag, attributes, parent, inside) => { const it = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [name, value] of Object.entries(attributes)) it.setAttribute(name, value); if (inside) it.innerHTML = inside; if (parent) parent.append(it); return it }
const far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
const euros = cents => (cents / 100).toFixed(2)
const asPlace = ([x, y]) => ({ x: Math.round(x), y: Math.round(y) })

// ---- The town. There's a street every 200 metres. ----
let dice = 7 // The same houses each time
const roll = () => (dice = (dice * 16807) % 2147483647) / 2147483647
function house(x, y, w, h) {
  const roof = h * (.45 + roll() * .35)
  let all = '<path class="cut" d="M' + x + ' ' + y + 'v' + -(h - roof) + 'h-5L' + (x + w / 2) + ' ' + (y - h) + 'L' + (x + w + 5) + ' ' + (y - h + roof) + 'h-5v' + (h - roof) + 'z"/>'
  if (roll() < .35) all += '<path class="cut" d="M' + (x + w * .7) + ' ' + (y - h + roof * .7) + 'v' + -roof * .75 + 'h9v' + roof * .8 + 'z"/>'
  for (let i = 0; i < 2; i++) if (roll() < .4) all += '<rect class="lit" x="' + (x + w * (.2 + i * .38)) + '" y="' + (y - (h - roof) * .75) + '" width="' + w * .2 + '" height="' + (h - roof) * .42 + '"/>'
  return all
}
const SIGHTS = {
  'The palace': '<path class="cut" d="M-86 0v-74h10v-52l14 -34 14 34v30h16v-60l18 -48 18 48v60h16v-30l14 -34 14 34v52h10v74z"/><circle class="lit" cy="-112" r="13"/><path d="M0 -112v-10M0 -112l1.500 -8" stroke="#13242f" stroke-width="3"/><path class="lit" d="M-14 0v-26a14 14 0 0 1 28 0v26zM-68 -40h10v18h-10zM58 -40h10v18h-10zM-66 -112h8v14h-8zM58 -112h8v14h-8zM-40 -58h10v18h-10zM30 -58h10v18h-10z"/>',
  'The gingerbread house': '<path class="cut" d="M-46 0v-48h-14l60 -62 60 62h-14v48z"/><path d="M-52 -50q8 12 15 0q8 12 15 0q8 12 15 0q8 12 15 0q8 12 15 0q8 12 15 0q8 12 14 0" fill="none" stroke="#dff4fb" stroke-width="5"/><path class="lit" d="M-10 0v-26h20v26zM-34 -32h14v14h-14zM20 -32h14v14h-14z"/>',
  'The high tower': '<path class="cut" d="M-20 0l5 -96h-12v-12h54v12h-12l5 96zM-24 -108l24 -48 24 48z"/><path class="lit" d="M-7 -72h14v18h-14z"/><path d="M4 -56c10 14 -4 26 6 40s0 12 4 16" fill="none" stroke="#ffd277" stroke-width="5"/>',
  'The windmill': '<path class="cut" d="M-28 0l10 -84h36l10 84zM-20 -84q20 -28 40 0z"/><path d="M-46 -132L46 -40M46 -132L-46 -40" stroke="#13242f" stroke-width="7"/><path d="M-46 -132l12 -8 28 30M46 -40l-12 8 -28 -30M46 -132l8 12 -30 28M-46 -40l-8 -12 30 -28" fill="none" stroke="#13242f" stroke-width="4"/><path class="lit" d="M-7 -34h14v16h-14z"/>',
  'The three bears': '<path class="cut" d="M-80 0v-58h-6l36 -42 36 42h-6v58zM-10 0v-42h-6l28 -34 28 34h-6v42zM46 0v-26h-5l21 -24 21 24h-5v26z"/><path class="lit" d="M-58 -44h16v20h-16zM5 -32h13v14h-13zM57 -19h10v10h-10z"/>',
  'The wishing well': '<path class="cut" d="M-34 0v-34h68v34zM-30 -34v-46h7v46zM23 -34v-46h7v46zM-44 -78l44 -34 44 34z"/><path d="M0 -80v34" stroke="#13242f" stroke-width="4"/><path class="lit" d="M-6 -56h12v12h-12z"/>',
  'The harbour': '<path class="cut" d="M-76 -26h152l-22 26h-110zM-8 -26v-116h7v116z"/><path d="M4 -136q54 34 48 92h-48zM-13 -122q-44 34 -44 78h44z" fill="#13242f"/><circle class="lit" cx="58" cy="-36" r="6"/>',
}
{
  let all = ''
  for (let x = 0; x <= 2000; x += 200) for (let y = 0; y <= 1400; y += 200) {
    all += '<rect x="' + (x - 78) + '" y="' + (y - 78) + '" width="156" height="156" rx="10" fill="#35596a"/>'
    if (Object.values(PLACES).some(p => p[0] === x && p[1] === y + 100)) continue
    for (const down of [-6, 68]) for (let left = x - 66 + roll() * 14; left < x + 34;) { const w = 30 + roll() * 22; if (roll() < .8) all += house(left, y + down, w, 40 + roll() * 22); else all += '<path d="M' + (left + 12) + ' ' + (y + down) + 'v-12h-12l16 -34 16 34h-12v12z" fill="#1d3f45"/>'; left += w + 6 }
  }
  for (const [name, [x, y]] of Object.entries(PLACES)) all += '<g transform="translate(' + x + ' ' + (y - 24) + ')">' + SIGHTS[name] + '</g>'
  $('town').innerHTML = all
}

/** How many metres of the town are one pixel. So letters are as big on a phone as on a desk. */
let scale = 1
const signs = Object.entries(PLACES).map(([name, [x, y]]) => ({ name, x, y, it: drawn('text', { class: 'place', 'aria-hidden': 'true' }, $('spots')) }))
function measure() {
  scale = 2000 / ($('map').clientWidth || 700)
  for (const s of signs) {
    const size = 14 * scale
    s.it.textContent = s.name
    const wide = s.name.length * size * .25
    s.it.setAttribute('x', Math.max(wide + 10, Math.min(1990 - wide, s.x)))
    s.it.setAttribute('y', s.y - 190 < size ? s.y + 26 + size * .9 : s.y - (s.name === 'The palace' ? 240 : 182))
    s.it.setAttribute('font-size', size)
    s.it.setAttribute('stroke-width', size * .3)
  }
  signpost()
  coaches.forEach(draw)
  drawCrowd()
}

// ---- From here to there, along the streets ----
const onStreet = n => Math.abs(((n - 100) % 200 + 200) % 200) < .5
/** The crossings at both ends of the piece of street that somebody stands on. */
function ends([x, y]) {
  const [a, b] = [n => 100 + 200 * Math.max(0, Math.min(9, Math.floor((n - 100) / 200))), n => 100 + 200 * Math.max(0, Math.ceil((n - 100) / 200))]
  const top = Math.min(1300, b(y)); const right = Math.min(1900, b(x))
  if (onStreet(y)) return [[a(x), y], [right, y]]
  return [[x, Math.min(1300, a(y))], [x, top]]
}
function path(a, b) {
  if ((a[0] === b[0] && onStreet(a[0])) || (a[1] === b[1] && onStreet(a[1]))) return [b]
  let best = null
  for (const p of ends(a)) for (const q of ends(b)) { const way = far(a, p) + far(p, q) + far(q, b); if (!best || way < best.way) best = { way, p, q } }
  const { p, q } = best
  const all = [p, Math.random() < .5 ? [q[0], p[1]] : [p[0], q[1]], q, b]
  return all.filter((it, i) => far(it, i ? all[i - 1] : a) > .5)
}
/** The nearest spot on a street, for a click anywhere. */
function nearStreet(x, y) {
  const near = (n, most) => Math.max(100, Math.min(most, 100 + 200 * Math.round((n - 100) / 200)))
  const [sx, sy] = [near(x, 1900), near(y, 1300)]
  return Math.abs(sx - x) < Math.abs(sy - y) ? [sx, Math.round(Math.max(20, Math.min(1380, y)))] : [Math.round(Math.max(20, Math.min(1980, x))), sy]
}

// ---- The coaches ----
const SHAPE = '<g class="turn"><path d="M34 6q14 -4 26 0" stroke="#13242f" stroke-width="3" fill="none"/><path d="M52 10q0 -13 14 -13q12 0 17 9q-5 5 -14 5z" class="cut"/><circle cx="70" cy="-5" r="5" class="cut"/><path d="M53 9q-9 2 -9 -7" stroke="#13242f" stroke-width="2.500" fill="none"/>' +
  '<ellipse class="shell" cx="0" cy="-8" rx="38" ry="27" fill="#f08a2c"/><ellipse cx="0" cy="-8" rx="25" ry="27" fill="#c9611a"/><ellipse class="shell" cx="0" cy="-8" rx="12" ry="27" fill="#f08a2c"/><path d="M-3 -34q-2 -13 9 -14l3 5q-6 2 -5 9z" fill="#3f6b3a"/><path d="M-20 -16h12v13h-12zM8 -16h12v13h-12z" class="lit"/><g fill="none" stroke="#13242f" stroke-width="4"><circle cx="-21" cy="18" r="11"/><circle cx="21" cy="18" r="11"/><path d="M-21 7v22M-32 18h22M21 7v22M10 18h22" stroke-width="2"/></g></g>'
const coaches = NAMES.map((name, i) => {
  const it = drawn('g', {}, $('coaches'), SHAPE + '<text y="0" aria-hidden="true"></text>')
  it.querySelector('text').textContent = name
  return { name, at: START[i], way: [], goal: '', job: {}, plan: null, it, left: false, busy: false }
})
function draw(c) {
  const big = Math.max(1, scale / 3.1)
  c.it.setAttribute('transform', 'translate(' + c.at[0].toFixed(1) + ' ' + c.at[1].toFixed(1) + ')')
  c.it.querySelector('.turn').setAttribute('transform', 'scale(' + (c.left ? -big : big) + ' ' + big + ')')
  const label = c.it.querySelector('text')
  const size = 14 * scale
  label.setAttribute('font-size', size); label.setAttribute('stroke-width', size * .32); label.setAttribute('y', 31 * big + size * .85)
  c.it.classList.toggle('mine', Boolean(trip && trip.coach === c.name && !isOver()))
}
function drive(c, metres) {
  while (metres > 0 && c.way.length) {
    const [next] = c.way
    const left = far(c.at, next)
    const part = left <= metres ? 1 : metres / left
    if (Math.abs(next[0] - c.at[0]) > 1) c.left = next[0] < c.at[0]
    c.at = part === 1 ? next : [c.at[0] + (next[0] - c.at[0]) * part, c.at[1] + (next[1] - c.at[1]) * part]
    if (part === 1) c.way.shift()
    metres -= left
  }
}
function goTo(c, point) {
  const goal = point.join()
  if (c.goal === goal) return c.way.length === 0
  c.goal = goal
  c.way = path(c.at, point)
  return false
}
const spot = p => [p.x, p.y]

/** What a coachman does once a second: say where they are, hear what there is, and do the next thing. */
async function report(c) {
  if (c.busy || document.hidden) return
  c.busy = true
  try {
    c.job = await call('PUT', '/coaches/' + c.name, asPlace(c.at))
    say('')
    const { offer, trip: mine } = c.job
    const step = what => call('POST', '/trips/' + mine.id + '/' + what + '?coach=' + c.name)
    if (mine) {
      gone(mine)
      if (mine.state === 'ACCEPTED' && goTo(c, spot(mine.from))) { await step('arrive'); c.leaves = Date.now() + 1500 }
      if (mine.state === 'ARRIVED' && Date.now() > (c.leaves || 0)) await step('start')
      if (mine.state === 'RIDING' && goTo(c, spot(mine.to))) await step('finish')
    } else {
      if (c.goal && c.way.length === 0) c.goal = ''
      if (!c.goal && !offer) goTo(c, [100 + 200 * Math.floor(Math.random() * 10), 100 + 200 * Math.floor(Math.random() * 7)])
      if (offer && c.name !== $('reins').value) await answer(c, offer)
    }
  } catch (e) { if (e instanceof TypeError || /answered 50|doesn’t answer/.test(e.message)) say('The app doesn’t answer. The coachmen keep trying.') } finally { c.busy = false }
  if (c.name === $('reins').value) showJob(c)
}
async function answer(c, offer) {
  if (c.plan?.id !== offer.id) c.plan = { id: offer.id, at: Date.now() + 900 + Math.random() * 1800 }
  if (c.name === 'Moth' || Date.now() < c.plan.at) return
  await call('POST', '/trips/' + offer.id + '/' + (c.name === 'Bert' ? 'refuse' : 'accept') + '?coach=' + c.name)
}

// ---- Your own reins ----
$('reins').append(new Option('Nobody’s', ''), ...NAMES.map(n => new Option(n + '’s', n)))
const words = p => Object.keys(PLACES).find(n => PLACES[n].join() === spot(p).join())?.replace(/^The/, 'the') || 'a street corner'
function showJob(c) {
  const { offer, trip: mine } = c?.job || {}
  const anyway = !offer && !mine && trip?.state === 'ASKED'
  $('answers').hidden = !c || (!offer && !anyway)
  $('yes').textContent = anyway ? 'Take trip ' + trip.id + ' without an offer' : 'Yes, I’ll go'
  $('refuse').hidden = anyway
  const text = !c ? '' : offer ? offer.guest + ' wants to go from ' + words(offer.from) + ' to ' + words(offer.to) + ', for ' + euros(offer.cents) + '. You have ' + Math.max(0, Math.ceil((Date.parse(c.job.until) - Date.now()) / 1000)) + ' seconds.'
    : mine ? c.name + ' is on a trip with ' + mine.guest + '.' : c.name + ' has no offer right now.'
  if ($('job').textContent !== text) $('job').textContent = text
}
const mineNow = () => coaches.find(c => c.name === $('reins').value)
$('reins').onchange = () => showJob(mineNow())
const reply = what => async () => {
  const c = mineNow()
  const id = c.job.offer?.id ?? trip?.id
  try { await call('POST', '/trips/' + id + '/' + what + '?coach=' + c.name); say('', true) } catch (e) { say(e.message, true) }
  c.job.offer = null
  await report(c)
}
$('yes').onclick = reply('accept')
$('refuse').onclick = reply('refuse')

// ---- Other guests ----
const crowd = new Map() // The trip and since when they've been waiting
const gone = t => { if (t.state === 'RIDING' && crowd.delete(t.id)) drawCrowd() }
function drawCrowd() {
  const big = Math.max(1, scale / 3.1)
  $('crowd').innerHTML = [...crowd.keys()].map((_, i) => '<g transform="translate(' + (1000 + (i % 2 ? 1 : -1) * (24 + 26 * Math.floor(i / 2)) * big) + ' 706) scale(' + big + ')">' + GUEST + '</g>').join('')
}
const GUEST = '<path d="M0 -40l15 40h-30z" fill="#dff4fb" stroke="#13242f" stroke-width="3" stroke-linejoin="round"/><circle cy="-45" r="7" fill="#dff4fb" stroke="#13242f" stroke-width="3"/>'
let guests = 0
$('ball').onclick = async () => {
  $('ball').disabled = true
  const homes = Object.values(PLACES).slice(1)
  await Promise.all(Array.from({ length: 8 }, async (_, i) => {
    try { const t = await call('POST', '/trips', { guest: 'Guest ' + ++guests, from: asPlace(PLACES['The palace']), to: asPlace(homes[(guests + i) % homes.length]) }); crowd.set(t.id, Date.now()); drawCrowd() } catch (e) { say(e.message, true) }
  }))
  $('ball').disabled = false
  quote()
}

// ---- Your wish ----
let clicked = [1300, 340]
const pointOf = id => PLACES[$(id).value] || clicked
for (const id of ['from', 'to']) $(id).append(...Object.keys(PLACES).map(n => new Option(n, n)), new Option('Where I click on the map', ''))
$('to').value = 'The gingerbread house'
let price = null
let asking = 0
async function quote() {
  if (trip || document.hidden) return
  const mine = ++asking
  const [a, b] = [pointOf('from'), pointOf('to')]
  try {
    const q = await call('GET', '/quote?fromX=' + a[0] + '&fromY=' + a[1] + '&toX=' + b[0] + '&toY=' + b[1])
    if (mine !== asking) return
    price = q
    $('cents').textContent = euros(q.cents)
    $('why').textContent = 'for ' + far(a, b).toLocaleString('en') + ' metres' + (q.surge > 100 ? '. Coaches are rare around there right now, so it’s ' + q.surge + '% of the usual price' : '')
  } catch (e) { price = null; $('cents').textContent = ''; $('why').textContent = e.message }
}
const marks = { from: drawn('g', {}, $('spots'), GUEST), to: drawn('g', {}, $('spots'), '<path d="M0 0v-52" stroke="#13242f" stroke-width="5"/><path d="M-13 -82h26l-4 32h-18z" fill="#ffd277" stroke="#13242f" stroke-width="4" stroke-linejoin="round"/><circle r="6" class="cut"/>'), coach: drawn('circle', { fill: 'none', stroke: '#ffd277' }, $('spots')) }
function signpost() {
  const big = Math.max(1, scale / 3.1)
  for (const id of ['from', 'to']) {
    const [x, y] = trip ? spot(trip[id]) : pointOf(id)
    marks[id].setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + big + ')')
  }
  marks.from.style.display = trip && !['ASKED', 'ACCEPTED', 'ARRIVED'].includes(trip.state) ? 'none' : ''
  const used = trip ? [spot(trip.from).join(), spot(trip.to).join()] : [pointOf('from').join(), pointOf('to').join()]
  for (const s of signs) s.it.classList.toggle('far', scale > 4 && !used.includes(s.x + ',' + s.y))
  marks.coach.style.display = place && trip && !isOver() ? '' : 'none'
  if (place) { marks.coach.setAttribute('cx', place.x); marks.coach.setAttribute('cy', place.y); marks.coach.setAttribute('r', 62 * big); marks.coach.setAttribute('stroke-width', 5 * big) }
}
for (const id of ['from', 'to']) $(id).onchange = () => { signpost(); quote() }
$('map').onclick = e => {
  if (trip) return
  const box = $('map').getBoundingClientRect()
  clicked = nearStreet((e.clientX - box.left) / box.width * 2000, (e.clientY - box.top) / box.height * 1400)
  if ($('from').value !== '') $('to').value = ''
  signpost(); quote()
}

// ---- Your ride ----
let trip = null
let place = null // where the line says that the coach is
let line = null
let asks = 0 // the timer of a page without a line
const isOver = () => ['CANCELLED', 'NOBODY'].includes(trip.state) || (trip.state === 'DONE' && trip.payment !== 'OPEN')
const NEWS = {
  ASKED: () => 'Somebody is being asked whether they want to drive you.',
  ACCEPTED: () => trip.coach + ' is coming.',
  ARRIVED: () => trip.coach + ' stands at the door. Mind the step.',
  RIDING: () => 'You’re sitting in ' + trip.coach + '’s coach.',
  DONE: () => ({ OPEN: 'You’re home. The bank hasn’t taken the money yet.', PAID: 'You’re home, and ' + euros(trip.cents) + ' are paid.', REFUSED: 'You’re home, but there’s only straw in your account.' })[trip.payment],
  CANCELLED: () => 'The ride is cancelled.',
  NOBODY: () => 'Nobody had time for you. Try again in a moment.',
}
function show() {
  $('wish').hidden = Boolean(trip); $('trip').hidden = !trip
  $('ride').textContent = trip ? 'Your ride to ' + words(trip.to) : 'Where do you want to go?'
  if (trip) {
    const now = STEPS.findIndex(([state]) => state === trip.state)
    $('way').hidden = now < 0
    $('way').replaceChildren(...STEPS.map(([, text], i) => { const li = document.createElement('li'); li.textContent = text; if (i < now) li.className = 'past'; if (i === now) li.setAttribute('aria-current', 'step'); return li }))
    const news = NEWS[trip.state]()
    if ($('news').textContent !== news) $('news').textContent = news
    // Not in the line above, or else a screen reader would read it out once a second.
    const next = { ACCEPTED: trip.from, RIDING: trip.to }[trip.state]
    $('metres').textContent = place && next ? far(spot(place), spot(next)).toLocaleString('en') + ' metres to go.' : ''
    $('cancel').hidden = !['ASKED', 'ACCEPTED', 'ARRIVED'].includes(trip.state)
    $('again').hidden = !isOver()
  }
  signpost()
  coaches.forEach(draw)
  if (mineNow()) showJob(mineNow())
}
const wire = text => { $('wire').textContent = text }
function heard(news) {
  trip = news
  if (isOver()) { line?.close(); clearInterval(asks); wire('') }
  show()
}
function follow(id) {
  line = new EventSource('/trips/' + id + '/live')
  line.onopen = () => wire('The app tells you by itself when something happens.')
  line.addEventListener('trip', e => heard(JSON.parse(e.data)))
  line.addEventListener('coach', e => { place = JSON.parse(e.data); show() })
  line.addEventListener('bye', () => wire('The app is being replaced by a new one. The page calls again in a moment.'))
  line.onerror = () => {
    if (!trip || isOver()) return
    if (line.readyState !== EventSource.CLOSED) return wire('The line is broken. The page calls again in a moment.')
    wire('There’s no line yet that stays open, so the page asks every two seconds.')
    clearInterval(asks)
    asks = setInterval(async () => { try { heard(await call('GET', '/trips/' + id)) } catch (e) { /* It'll be there again soon. */ } }, 2000)
  }
}
$('order').onclick = async () => {
  $('order').disabled = true
  try {
    const mine = await call('POST', '/trips', { guest: 'Ada', from: asPlace(pointOf('from')), to: asPlace(pointOf('to')), quote: price && price.seal ? price : null })
    place = null
    heard(mine)
    follow(mine.id)
    sorry('')
  } catch (e) { sorry(e.message); quote() } finally { $('order').disabled = false }
}
$('cancel').onclick = async () => { try { heard(await call('POST', '/trips/' + trip.id + '/cancel')); sorry('') } catch (e) { sorry(e.message) } }
$('again').onclick = () => { trip = null; place = null; show(); quote(); $('order').focus() }
const tell = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text }
const sorry = text => tell('sorry', text)
/** What went wrong with a click stays for a while. The coachmen report every moment, and would wipe it away. */
let stays = 0
const say = (text, clicked) => { if (!clicked && Date.now() < stays) return; stays = clicked && text ? Date.now() + 6000 : 0; tell('no', text) }

// ---- And off they go ----
measure()
show()
quote()
addEventListener('resize', measure)
coaches.forEach((c, i) => setTimeout(() => { report(c); setInterval(() => report(c), 1000) }, i * 125))
setInterval(quote, 5000)
setInterval(() => { for (const [id, since] of crowd) if (Date.now() - since > 75000) crowd.delete(id); drawCrowd() }, 5000)
let before = performance.now()
const move = seconds => { for (const c of coaches) { drive(c, SPEED * seconds); draw(c) } }
if (calm) setInterval(() => move(1), 1000)
else requestAnimationFrame(function go(now) { move(Math.min(.1, (now - before) / 1000)); before = now; requestAnimationFrame(go) })`,
})
