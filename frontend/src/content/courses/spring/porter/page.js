// The page of Porter: a motel by the road. Three doors to knock at, the keys in your pocket, and a thief
// who tries eight ways to get in, all of them against the learner's own server.
import { page } from '../../design/page.js'

export default page({
  title: 'Porter',
  style: String.raw`
:root { --main: #b2381f; --ground: #eef4f2; --ink: #1f2d33; --dim: #4c5d63; --wall: #cfe5e1; --mustard: #e2a72e; --line: #b9ccc8; --good: #1d6b43; --bad: #a3231c; --mono: ui-monospace, Menlo, Consolas, monospace; }
body { color: var(--ink); }
main { max-width: 62rem; }
h2 { margin: 0 0 .6rem; font-size: 1.2rem; }
h3 { margin: 1.2rem 0 .4rem; font-size: 1rem; }
p { margin: .4rem 0; }
button { transition: background .15s; }
button:hover:not(:disabled) { background: #96301b; }
button.quiet:hover:not(:disabled) { background: #f7e3dd; }
button:disabled { opacity: .5; cursor: default; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.dim { color: var(--dim); }
p + .row, p + button { margin-top: .8rem; }
.unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
section { padding: 1.1rem 1.2rem 1.2rem; border-radius: .8rem; background: #fff; }

/* The motel. The sky knows what time it is. */
#motel { margin: 0; padding: 0; overflow: hidden; background: #a9d3e6; transition: background .8s; }
#motel.night { background: #22344f; }
.sky { overflow: hidden; display: flex; align-items: flex-start; justify-content: space-between; min-height: 5.6rem; padding: 0 1.2rem; }
.sign { position: relative; margin: .8rem 0 0; padding: .35rem 1.1rem .45rem; border-radius: 1.4rem 1.4rem 1.4rem .3rem; background: var(--mustard); color: var(--ink); font: 800 1.75rem/1.1 ui-rounded, 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif; }
.sign::after { content: ''; position: absolute; left: 1.4rem; top: 100%; width: .5rem; height: 4rem; background: var(--ink); }
.sky time { margin-top: 1rem; font-size: 1.05rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.night time { color: #fff; }
.roof { position: relative; height: .9rem; background: var(--main); box-shadow: 0 .35rem 0 #fff; }
.doors { display: grid; grid-template-columns: repeat(3, 1fr); gap: .5rem 1.4rem; margin: 0; padding: 1.7rem 1.4rem 0; background: var(--wall); list-style: none; }
.doors li { display: flex; flex-direction: column; align-items: center; min-width: 0; text-align: center; }
.door { position: relative; display: block; width: min(8.2rem, 100%); aspect-ratio: 5 / 8; max-height: 13rem; padding: 0; border: .4rem solid #fff; border-bottom: 0; border-radius: .3rem .3rem 0 0; background: #17120e; perspective: 70rem; perspective-origin: 50% 100%; }
.door:hover:not(:disabled) { background: #17120e; }
.inside { position: absolute; inset: 0; display: grid; place-content: center; padding: .45rem .45rem .45rem 1.35rem; background: linear-gradient(#ffe5a3, #ffcf66); color: var(--ink); font-size: .85rem; font-weight: 600; line-height: 1.3; visibility: hidden; }
.leaf { position: absolute; inset: 0; border-radius: .1rem; background: linear-gradient(var(--main), var(--main)); transform-origin: left; transition: transform .55s cubic-bezier(.3, 1.3, .6, 1); }
.leaf::before, .leaf::after { content: ''; position: absolute; left: 17%; right: 17%; border: 2px solid #8a2a16; border-radius: .15rem; }
.leaf::before { top: 9%; height: 34%; }
.leaf::after { bottom: 9%; height: 34%; }
.leaf i { position: absolute; z-index: 1; right: 7%; top: 49%; width: .7rem; height: .7rem; border-radius: 50%; background: var(--mustard); }
.open .inside { visibility: visible; }
.open .leaf { transform: rotateY(-78deg); }
.shut .leaf { animation: rattle .35s; }
@keyframes rattle { 25% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 75% { transform: translateX(-2px); } }
.walk { width: 100%; min-height: 4.7rem; padding: .5rem 0 .7rem; font-size: .92rem; line-height: 1.35; }
.walk b { display: block; font-size: 1rem; }
.walk span { display: block; }
.walk .got { font-weight: 700; color: var(--good); }
.walk .no { font-weight: 700; color: var(--bad); }
.street { height: 1.1rem; background: #3d4a4f repeating-linear-gradient(90deg, transparent 0 2.4rem, #fff 2.4rem 4.2rem) center / 100% 3px no-repeat; }

.time { justify-content: flex-end; margin: .7rem 0 1.2rem; }
.time span { margin-right: auto; }
.time button { padding: .35rem .8rem; font-size: .93rem; }
.halves { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); gap: 1.2rem; align-items: start; }

/* At the desk */
form { display: grid; gap: .6rem; margin: 0; }
label { display: grid; gap: .2rem; font-weight: 600; }
label input { width: 100%; font-weight: 400; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
.known button { padding: .3rem .75rem; border-radius: 2rem; font-size: .92rem; }
#note { min-height: 1.5rem; margin: .7rem 0 0; }
#note.no { color: var(--bad); font-weight: 600; }

/* What's in your pocket. The three parts of a token have three inks. */
.token { margin: .3rem 0; padding: .7rem .8rem; border-radius: .5rem; background: #f3f6f5; font: .84rem/1.5 var(--mono); overflow-wrap: anywhere; }
.token .head, .inks .head { color: #a3341d; }
.token .body, .inks .body { color: #14616b; }
.token .seal, .inks .seal { color: #7a5300; }
.inks { display: flex; flex-wrap: wrap; gap: .1rem 1rem; margin: 0 0 .5rem; font-size: .9rem; font-weight: 600; }
.claims { margin: .5rem 0; }
.claims dt { float: left; clear: left; width: 4.4rem; color: var(--dim); }
.claims dd { margin: 0 0 .15rem 4.4rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.left { height: .5rem; margin: .5rem 0 .2rem; border-radius: 1rem; background: #dbe5e3; overflow: hidden; }
.left i { display: block; height: 100%; border-radius: inherit; background: var(--mustard); transition: width 1s linear; }
.itself { display: flex; align-items: center; gap: .5rem; margin: .8rem 0; font-weight: 400; }
.itself input { width: 1.15rem; height: 1.15rem; margin: 0; accent-color: var(--main); }

/* The codes, and a phone for those who have none at hand */
.codes { display: flex; flex-wrap: wrap; align-items: center; gap: .8rem 1rem; margin: .8rem 0; }
#qr { width: 10.6rem; height: 10.6rem; margin-left: -.9rem; image-rendering: pixelated; }
.phone { display: grid; justify-items: center; align-content: center; gap: .3rem; width: 8rem; height: 10.6rem; padding: .7rem; border: .4rem solid var(--ink); border-radius: 1.3rem; background: #f3f6f5; }
.phone output { font: 700 1.4rem/1.2 var(--mono); letter-spacing: .04em; }
.phone .left { width: 100%; }
.phone button { padding: .3rem .8rem; }
.secret { font: .86rem/1.5 var(--mono); overflow-wrap: anywhere; }

/* The thief */
#thief { background: #263238; color: #edf3f1; }
#thief .dim { color: #b9c9c6; }
#thief button { background: var(--mustard); color: var(--ink); }
#thief button:hover:not(:disabled) { background: #f2c157; }
#thief :focus-visible { outline-color: #fff; }
#ways { margin: .9rem 0 0; padding: 0; list-style: none; }
#ways li { display: grid; grid-template-columns: 1fr auto; gap: .1rem .8rem; align-items: center; padding: .7rem 0; border-top: 1px solid #47565c; }
#ways button { padding: .35rem .85rem; }
#ways b { display: block; }
#ways p { grid-column: 1 / -1; margin: .25rem 0 0; font-size: .95rem; }
#ways p:empty { display: none; }
#ways strong { margin-right: .35rem; }
.held strong { color: #8fdcb0; }
.broke strong { color: #ffab9b; }
.later strong { color: #f2d38f; }
#score { min-height: 1.5rem; font-weight: 600; }
[hidden] { display: none !important; }
@media (max-width: 30rem) {
  main { padding: .8rem; }
  .time { justify-content: flex-start; }
  .time span { width: 100%; }
  section { padding: 1rem; }
  .doors { gap: .4rem .7rem; padding: 1.4rem .7rem 0; }
  .walk { font-size: .85rem; }
  .inside { font-size: .74rem; padding: .2rem .2rem .2rem .9rem; }
  .sky { padding: 0 .8rem; }
}
`,
  body: String.raw`
<main>
  <section id="motel" aria-label="The motel">
    <div class="sky"><h1 class="sign">Porter</h1><time id="clock"></time></div>
    <div class="roof"></div>
    <ul class="doors" id="doors"></ul>
    <div class="street"></div>
  </section>
  <div class="row time"><span id="day" class="dim">Turn the clock, and see what still works.</span>
    <button class="quiet" data-later="300">5 minutes later</button>
    <button class="quiet" data-later="3600">1 hour later</button>
    <button class="quiet" data-later="2678400">31 days later</button>
  </div>
  <div class="halves">
    <div>
      <section id="desk">
        <h2>At the desk</h2>
        <form id="login">
          <div class="row known" id="known"></div>
          <div class="two">
            <label>Name <input id="name" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20"></label>
            <label>Password <input id="password" type="password" autocomplete="off" maxlength="72"></label>
          </div>
          <div class="row"><button id="in">Log in</button><button type="button" id="new" class="quiet">I’m new here</button></div>
        </form>
        <form id="second" hidden>
          <p>The password was right. Now the six digits from your phone.</p>
          <label>Code <input id="code" inputmode="numeric" autocomplete="off" maxlength="6"></label>
          <div id="here"></div>
          <div class="row"><button>Send the code</button><button type="button" id="back" class="quiet">Start again</button></div>
        </form>
        <div id="pocket" hidden>
          <p id="who"></p>
          <h3>Your key</h3>
          <div class="token" id="token" tabindex="0" role="group" aria-label="Your access token"></div>
          <p class="inks"><span class="head">Header</span><span class="body">Claims</span><span class="seal">Signature</span></p>
          <dl class="claims" id="claims"></dl>
          <div class="left"><i id="left"></i></div>
          <p id="over" class="dim"></p>
          <div id="pass">
            <h3>Your pass for the next one</h3>
            <div class="token" id="refresh"></div>
            <div class="row"><button id="next">Get the next key</button></div>
            <label class="itself"><input type="checkbox" id="itself"> Do that by itself when the key is over, like an app</label>
          </div>
          <div class="row"><button id="out" class="quiet">Log out</button><button id="everywhere" class="quiet">Log out everywhere</button></div>
        </div>
        <p id="note" role="status"></p>
      </section>
      <section id="steps" hidden style="margin-top: 1.2rem">
        <h2>Codes from your phone</h2>
        <div id="offer"><p>With a code from your phone, a stolen password is worth nothing.</p><button id="start">Turn the codes on</button></div>
        <div id="setup" hidden>
          <p id="scan">Scan this with an app like Google Authenticator. If your phone isn’t here, take the one on the page.</p>
          <div class="codes">
            <canvas id="qr" width="45" height="45" role="img" aria-label="A picture with the secret for your app"></canvas>
            <div class="phone" id="phone"><span class="dim">Porter</span><output id="digits">······</output><div class="left"><i id="half"></i></div><button type="button" id="take" class="quiet">Use it</button></div>
          </div>
          <p class="secret" id="secret"></p>
          <form id="confirm"><label>The code that you see now <input id="first" inputmode="numeric" autocomplete="off" maxlength="6"></label><div class="row"><button>It works, turn them on</button></div></form>
        </div>
      </section>
    </div>
    <section id="thief">
      <h2>Somebody wants to get in</h2>
      <p class="dim">They know eight ways, and try them on your server. The guests that they go for are made up, so nobody loses anything.</p>
      <div class="row"><button id="all">Let them try all of them</button></div>
      <p id="score" role="status"></p>
      <ul id="ways"></ul>
    </section>
  </div>
</main>
`,
  script: String.raw`
let me = null // whoever is logged in: { name, access, refresh }
let half = null // half a ticket, and for whom
let phone = null // the secret on the phone of this page: { name, secret }
let ahead = 0 // how many seconds the clock of the motel is ahead of yours
const now = () => Math.floor(Date.now() / 1000) + ahead

async function ask(method, url, body, token) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await fetch(url, { method, headers, body: body && JSON.stringify(body) })
  const text = await response.text()
  let answer = null
  try { answer = JSON.parse(text) } catch { /* Some answers are empty. */ }
  return { status: response.status, answer, ok: response.ok }
}
const post = (url, body, token) => ask('POST', url, body, token)

function make(tag, words, parent, name) {
  const it = document.createElement(tag)
  if (words) it.textContent = words
  if (name) it.className = name
  parent.append(it)
  return it
}
const tell = (words, bad) => { $('note').textContent = words || ''; $('note').className = bad ? 'no' : '' }
/** Why it didn't work, in words. */
const reason = ({ status, answer }) => status === 500 ? 'The server broke (500). Is this step written already?' : status === 403 && !me ? 'The desk is shut (403). It needs a rule in step 2.' : (answer && answer.detail) || 'The server answered ' + status + '.'

// ---- Tokens ----
const inside = token => { try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) } catch { return null } }
const packed = value => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')

// ---- The six digits: HMAC-SHA1, as in every authenticator ----
function sha1(bytes) {
  const all = [...bytes, 128]
  while (all.length % 64 !== 56) all.push(0)
  for (let i = 7; i >= 0; i--) all.push(Math.floor(bytes.length * 8 / 2 ** (8 * i)) & 255)
  const turn = (x, n) => x << n | x >>> 32 - n
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  for (let at = 0; at < all.length; at += 64) {
    const w = Array.from({ length: 16 }, (_, i) => all[at + 4 * i] << 24 | all[at + 4 * i + 1] << 16 | all[at + 4 * i + 2] << 8 | all[at + 4 * i + 3])
    for (let i = 16; i < 80; i++) w.push(turn(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1))
    let [a, b, c, d, e] = h
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [b & c | ~b & d, 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [b & c | b & d | c & d, 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6]
      const next = turn(a, 5) + f + e + k + w[i] | 0
      ;[a, b, c, d, e] = [next, a, turn(b, 30), c, d]
    }
    ;[a, b, c, d, e].forEach((x, i) => { h[i] = h[i] + x | 0 })
  }
  return h.flatMap(x => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255])
}
function hmac(key, bytes) {
  const pad = x => Array.from({ length: 64 }, (_, i) => (key[i] || 0) ^ x)
  return sha1([...pad(0x5c), ...sha1([...pad(0x36), ...bytes])])
}
function codeOf(secret, number) {
  const bits = [...secret].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => parseInt(bits.slice(8 * i, 8 * i + 8), 2))
  const hash = hmac(key, Array.from({ length: 8 }, (_, i) => Math.floor(number / 2 ** (8 * (7 - i))) & 255))
  const at = hash[19] & 15
  return String(((hash[at] & 127) << 24 | hash[at + 1] << 16 | hash[at + 2] << 8 | hash[at + 3]) % 1000000).padStart(6, '0')
}

// ---- The picture for the phone: a QR code of 37 by 37, for up to 106 letters ----
function picture(text) {
  const size = 37
  const bits = []
  const put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push(value >> i & 1) }
  const letters = new TextEncoder().encode(text)
  put(4, 4)
  put(letters.length, 8)
  letters.forEach(letter => put(letter, 8))
  put(0, 4)
  const data = []
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2))
  for (let filler = 0xec; data.length < 108; filler ^= 0xfd) data.push(filler)
  // 26 bytes more, so that a scratched picture can still be read.
  const times = (a, b) => { let p = 0; for (let i = 7; i >= 0; i--) { p = p << 1 ^ (p >> 7) * 0x11d; p ^= (b >> i & 1) * a } return p }
  const factors = Array(26).fill(0)
  factors[25] = 1
  for (let i = 0, root = 1; i < 26; i++, root = times(root, 2)) for (let j = 0; j < 26; j++) factors[j] = times(factors[j], root) ^ (factors[j + 1] || 0)
  const rest = Array(26).fill(0)
  for (const byte of data) { const by = byte ^ rest.shift(); rest.push(0); factors.forEach((f, i) => { rest[i] ^= times(f, by) }) }

  const dots = Array.from({ length: size }, () => Array(size).fill(false))
  const fixed = Array.from({ length: size }, () => Array(size).fill(false))
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < size && y < size) { dots[y][x] = on; fixed[y][x] = true } }
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const ring = Math.max(Math.abs(dx), Math.abs(dy)); set(x + dx, y + dy, ring !== 2 && ring !== 4) }
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(30 + dx, 30 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2]
  const label = mask => {
    let left = 8 | mask
    for (let i = 0; i < 10; i++) left = left << 1 ^ (left >> 9) * 0x537
    const text = (8 | mask) << 10 | left
    const bit = i => ((text ^ 0x5412) >> i & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
    set(8, size - 8, true)
  }
  label(0)
  const stream = [...data, ...rest]
  let at = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j
      const y = (right + 1 & 2) === 0 ? size - 1 - step : step
      if (!fixed[y][x] && at < stream.length * 8) { dots[y][x] = (stream[at >> 3] >> 7 - (at & 7) & 1) === 1; at++ }
    }
  }
  // Of the eight patterns that can be laid over it, take the one with the fewest lines and blocks.
  const over = mask => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) dots[y][x] = !dots[y][x] }
  const ugly = () => {
    let sum = 0
    for (let y = 0; y < size; y++) for (const get of [i => dots[y][i], i => dots[i][y]]) for (let i = 1, run = 1; i <= size; i++) { if (i < size && get(i) === get(i - 1)) run++; else { if (run >= 5) sum += run - 2; run = 1 } }
    for (let y = 1; y < size; y++) for (let x = 1; x < size; x++) if (dots[y][x] === dots[y - 1][x] && dots[y][x] === dots[y][x - 1] && dots[y][x] === dots[y - 1][x - 1]) sum += 3
    return sum
  }
  let best = 0
  let least = Infinity
  for (let mask = 0; mask < 8; mask++) { over(mask); label(mask); const sum = ugly(); if (sum < least) { least = sum; best = mask } over(mask) }
  over(best)
  label(best)
  return dots
}
function paint(text) {
  const pen = $('qr').getContext('2d')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, 45, 45)
  pen.fillStyle = '#000'
  picture(text).forEach((line, y) => line.forEach((on, x) => { if (on) pen.fillRect(x + 4, y + 4, 1, 1) }))
}

// ---- The doors ----
const DOORS = [['lobby', 'The lobby', 'For everybody'], ['room', 'Your room', 'For guests'], ['office', 'The office', 'For the desk']]
const SAYS = { 401: 'Who are you?', 403: 'Not for you.', 404: 'There’s no such door.', 500: 'The server broke.' }
const doors = {}
for (const [id, name, who] of DOORS) {
  const place = make('li', '', $('doors'))
  const door = make('button', '', place, 'door')
  door.type = 'button'
  make('span', 'Knock at ' + name.toLowerCase(), door, 'unseen')
  const words = make('span', '', door, 'inside')
  words.setAttribute('aria-hidden', 'true')
  make('i', '', make('span', '', door, 'leaf'))
  const walk = make('div', '', place, 'walk')
  make('b', name, walk)
  make('span', who, walk, 'dim')
  const sign = make('span', '', walk)
  sign.setAttribute('role', 'status')
  doors[id] = { place, words, sign }
  door.onclick = () => knock(id)
}
function shut(id) { doors[id].place.className = ''; doors[id].sign.textContent = '' }
async function knock(id) {
  shut(id)
  if (me && $('itself').checked && me.refresh && inside(me.access).exp <= now()) await next()
  const { status, answer, ok } = await ask('GET', '/api/' + id, null, me && me.access)
  const { place, words, sign } = doors[id]
  void place.offsetWidth // Lets the door rattle again.
  place.className = ok ? 'open' : 'shut'
  words.textContent = (answer && answer.says) || ''
  if (ok) sign.replaceChildren('200, come in')
  else sign.textContent = status + ', ' + (SAYS[status] || 'no').toLowerCase()
  if (ok) make('span', words.textContent, sign, 'unseen')
  sign.className = ok ? 'got' : 'no'
}

// ---- The desk ----
const KNOWN = [['ada', 'blue-train-7'], ['bo', 'red-signal-3'], ['dora', 'open-the-gates']]
for (const [name, password] of KNOWN) {
  const it = make('button', name === 'dora' ? 'Dora, from the desk' : name[0].toUpperCase() + name.slice(1), $('known'), 'quiet')
  it.type = 'button'
  it.onclick = () => { $('name').value = name; $('password').value = password; $('in').focus() }
}
function come(name, keys) {
  me = { name, access: keys.access, refresh: keys.refresh }
  half = null
  $('password').value = ''
  show()
}
function leave(words) {
  me = half = null
  tell(words)
  show()
}
function show() {
  DOORS.forEach(([id]) => shut(id))
  $('login').hidden = !!(me || half)
  $('second').hidden = !half
  $('pocket').hidden = $('steps').hidden = !me
  if (half) { $('here').append($('phone')); $('here').hidden = !phone || phone.name !== half.name; $('code').value = ''; $('code').focus() }
  else $('qr').after($('phone'))
  if (!me) return
  const claims = inside(me.access) || {}
  $('who').textContent = 'Welcome, ' + me.name + '. Now knock at the doors.'
  $('token').replaceChildren()
  me.access.split('.').forEach((part, i) => { if (i) $('token').append('.'); make('span', part, $('token'), ['head', 'body', 'seal'][i]) })
  $('claims').replaceChildren()
  for (const [name, value] of [['sub', claims.sub], ['use', claims.use], ['role', claims.role]]) { make('dt', name, $('claims')); make('dd', value, $('claims')) }
  $('pass').hidden = !me.refresh
  $('everywhere').hidden = !me.refresh
  $('refresh').textContent = me.refresh ? me.refresh.slice(0, 14) + ' … ' + me.refresh.slice(-6) : ''
  const mine = phone && phone.name === me.name
  $('offer').hidden = mine
  $('setup').hidden = !mine
  $('confirm').hidden = mine && phone.on
  $('scan').textContent = mine && phone.on ? 'The codes are on. Log out, and log in again: now it takes two steps.' : 'Scan this with an app like Google Authenticator. If your phone isn’t here, take the one on the page.'
  tick()
}
/** Everything that changes with the time. */
function tick() {
  const time = new Date((Date.now() / 1000 + ahead) * 1000)
  $('clock').textContent = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  $('clock').dateTime = time.toISOString()
  $('motel').classList.toggle('night', time.getHours() < 7 || time.getHours() >= 19)
  if (me) {
    const { exp, iat } = inside(me.access) || {}
    const left = Math.max(0, exp - now())
    $('left').style.width = 100 * left / (exp - iat) + '%'
    $('over').textContent = left ? 'Good for ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ' more.' : 'This key is over.' + (me.refresh ? ' Get the next one with your pass.' : '')
  }
  if (phone) {
    $('digits').textContent = codeOf(phone.secret, Math.floor(now() / 30))
    $('half').style.width = 100 * (30 - now() % 30) / 30 + '%'
  }
}
/** Runs one job at a time for a button or a form, and says what went wrong. */
const job = work => async event => {
  if (event) event.preventDefault()
  tell('')
  try { await work() } catch (problem) { tell(problem.message, true) }
}
const good = reply => { if (!reply.ok) throw new Error(reason(reply)); return reply.answer }

$('login').onsubmit = job(async () => {
  const name = $('name').value.trim()
  const keys = good(await post('/api/login', { name, password: $('password').value }))
  if (!keys) throw new Error('The answer was empty.')
  if (keys.half && !keys.access) { half = { name, ticket: keys.half }; show(); return }
  if (!inside(keys.access || '')) throw new Error('There should be a token in “access”.')
  come(name, keys)
})
$('new').onclick = job(async () => {
  const name = $('name').value.trim()
  const reply = await post('/api/guests', { name, password: $('password').value })
  if (reply.status === 400) throw new Error('A name has 2 to 20 small letters or digits, and a password at least 8 letters.')
  good(reply)
  tell('Welcome, ' + name + '. Now log in.')
})
$('second').onsubmit = job(async () => {
  const { name, ticket } = half
  come(name, good(await post('/api/login/code', { half: ticket, code: $('code').value.trim() })))
})
$('back').onclick = () => leave('')
async function next() {
  const reply = await post('/api/refresh', { refresh: me.refresh })
  if (reply.status === 401) { leave('Your pass isn’t good any more. Please log in again.'); return }
  me = { ...me, ...good(reply) }
  show()
}
$('next').onclick = job(next)
$('out').onclick = job(async () => { if (me.refresh) good(await post('/api/logout', { refresh: me.refresh })); leave('You’re out.') })
$('everywhere').onclick = job(async () => { good(await post('/api/logout/everywhere', null, me.access)); leave('You’re out, on all your phones and computers.') })
$('start').onclick = job(async () => {
  const { secret, link } = good(await post('/api/codes', null, me.access))
  phone = { name: me.name, secret, on: false }
  $('secret').textContent = 'Or type this into the app: ' + secret.replace(/(.{4})(?=.)/g, '$1 ')
  paint(link)
  show()
})
$('take').onclick = () => { const field = half ? $('code') : $('first'); field.value = $('digits').textContent; field.focus() }
$('confirm').onsubmit = job(async () => {
  good(await post('/api/codes/confirm', { code: $('first').value.trim() }, me.access))
  phone.on = true
  $('first').value = ''
  show()
})
async function forward(seconds) {
  const reply = await post('/play/clock/' + seconds)
  if (reply.ok) ahead = reply.answer - Math.floor(Date.now() / 1000)
  tick()
}
for (const button of document.querySelectorAll('[data-later]')) button.onclick = job(async () => { DOORS.forEach(([id]) => shut(id)); await forward(Number(button.dataset.later)) })

// ---- The thief ----
/** Thrown if there's nothing to attack yet. */
class NotYet extends Error {}
const PASSWORD = 'sleeping-very-well'
const need = (reply, step) => { if (!reply.ok) throw new NotYet('There’s nothing to attack yet. That comes in step ' + step + '.'); return reply.answer }
async function victim() {
  const name = 'guest-' + Math.random().toString(36).slice(2, 10)
  need(await post('/api/guests', { name, password: PASSWORD }), 3)
  return { name, ...need(await post('/api/login', { name, password: PASSWORD }), 3) }
}
const logs = (guest, password) => post('/api/login', { name: guest.name, password: password || PASSWORD })
const opens = async (door, token) => (await ask('GET', '/api/' + door, null, token)).ok
/** A guest with codes on their phone, and the number of the code that comes next. */
async function careful() {
  const guest = await victim()
  const { secret } = need(await post('/api/codes', null, guest.access), 7)
  await forward(30 - now() % 30)
  const number = Math.floor(now() / 30)
  need(await post('/api/codes/confirm', { code: codeOf(secret, number) }, guest.access), 7)
  await forward(30)
  const { half: ticket } = need(await logs(guest), 8)
  if (!ticket) throw new NotYet('There’s nothing to attack yet. That comes in step 8.')
  return { ...guest, ticket, code: codeOf(secret, number + 1) }
}
const held = words => ({ held: true, words })
const broke = words => ({ held: false, words })
const WAYS = [
  ['Write DESK into a key', 'Everybody can read a token. So why not change it?', async () => {
    const guest = await victim()
    const [head, , seal] = guest.access.split('.')
    return await opens('office', [head, packed({ ...inside(guest.access), role: 'DESK' }), seal].join('.')) ? broke('They’re in the office. Nobody has looked at the signature.') : held('The signature doesn’t fit any more.')
  }],
  ['Say that no signature is needed', 'The header says “alg: none”. Many servers have believed that.', async () => {
    const guest = await victim()
    const token = packed({ alg: 'none', typ: 'JWT' }) + '.' + packed({ ...inside(guest.access), role: 'DESK' }) + '.'
    return await opens('office', token) ? broke('They’re in the office, with a token that they’ve made themselves.') : held('Your server doesn’t believe what a header says.')
  }],
  ['Use a key from an hour ago', 'It was in an old log file.', async () => {
    const guest = await victim()
    await forward(3600)
    return await opens('room', guest.access) ? broke('It still opens the room. Look at exp.') : held('It was only good for five minutes.')
  }],
  ['Ask who lives here', 'If a wrong name sounds different from a wrong password, they can collect names.', async () => {
    const guest = await victim()
    const [real, made] = [await logs(guest, 'wrong-password'), await logs({ name: 'no-such-guest' }, 'wrong-password')]
    if (real.status === 500 || made.status === 500) throw new NotYet('One of the answers was a 500. That comes in step 3.')
    return JSON.stringify([real.status, real.answer]) === JSON.stringify([made.status, made.answer]) ? held('Both answers are the same.') : broke('The two answers are different, so now they know who has a room.')
  }],
  ['Guess the password', 'They have a list with thirty of them. The last one is right.', async () => {
    const guest = await victim()
    for (let i = 1; i < 30; i++) await logs(guest, 'password-' + i)
    const last = await logs(guest)
    return last.ok ? broke('The 30th guess was right, and nobody has stopped them.') : held('After five tries it was shut, so the right one didn’t help.')
  }],
  ['Copy a pass', 'They’ve copied it from the guest’s computer, and use it first.', async () => {
    const guest = await victim()
    if (!guest.refresh) throw new NotYet('There’s no pass to copy yet. That comes in step 5.')
    const thief = need(await post('/api/refresh', { refresh: guest.refresh }), 5)
    const own = await post('/api/refresh', { refresh: guest.refresh })
    const again = await post('/api/refresh', { refresh: thief.refresh })
    return again.ok ? broke('The guest came back with ' + (own.ok ? 'the same pass, and nobody noticed.' : 'the old pass, but the thief is still in.')) : held('When the guest came back with the same pass, it was over for both.')
  }],
  ['Guess the code', 'They have the password. Before the last try, they log in again.', async () => {
    const guest = await careful()
    if (await opens('room', guest.ticket)) return broke('They didn’t even need a code. Half a ticket opens the room.')
    const wrong = String((Number(guest.code) + 1) % 1000000).padStart(6, '0')
    let ticket = guest.ticket
    for (let i = 0; i < 12; i++) {
      await post('/api/login/code', { half: ticket, code: wrong })
      if (i % 4 === 3) { const more = await logs(guest); if (more.ok) ticket = more.answer.half }
    }
    return (await post('/api/login/code', { half: ticket, code: guest.code })).ok ? broke('After twelve wrong codes, the right one still worked. With enough time, they guess it.') : held('Wrong codes count, too, and logging in again doesn’t help.')
  }],
  ['Read a code over somebody’s shoulder', 'They have the password, and they type the same six digits ten seconds later.', async () => {
    const guest = await careful()
    const second = need(await logs(guest), 8)
    need(await post('/api/login/code', { half: guest.ticket, code: guest.code }), 8)
    return (await post('/api/login/code', { half: second.half, code: guest.code })).ok ? broke('The same code worked twice.') : held('Each code works once.')
  }],
]
const results = WAYS.map(() => null)
const rows = WAYS.map(([name, what], i) => {
  const row = make('li', '', $('ways'))
  const text = make('div', '', row)
  make('b', name, text)
  make('span', what, text, 'dim')
  const button = make('button', 'Try it', row)
  button.type = 'button'
  button.setAttribute('aria-label', 'Try it: ' + name)
  button.onclick = () => run([i])
  return { row, button, said: make('p', '', row) }
})
async function attack(i) {
  const { row, said } = rows[i]
  row.className = ''
  said.textContent = 'Trying …'
  let result
  try { result = await WAYS[i][2]() } catch (problem) { result = { held: null, words: problem instanceof NotYet ? problem.message : 'It broke: ' + problem.message } }
  results[i] = result.held
  row.className = result.held === null ? 'later' : result.held ? 'held' : 'broke'
  said.replaceChildren()
  make('strong', result.held === null ? 'Not yet.' : result.held ? 'Held.' : 'They’re in!', said)
  said.append(result.words)
}
async function run(which) {
  const buttons = [$('all'), ...rows.map(row => row.button)]
  buttons.forEach(button => { button.disabled = true })
  for (const i of which) await attack(i)
  buttons.forEach(button => { button.disabled = false })
  const count = value => results.filter(result => result === value).length
  const tried = results.length - results.filter(result => result === null).length
  $('score').textContent = !tried ? 'There’s nothing to attack yet. Come back after step 3.' : count(true) === WAYS.length ? 'All eight ways are shut. Nobody gets past your porter.' : count(true) + ' of ' + WAYS.length + ' ways are shut' + (count(false) ? ', and ' + count(false) + (count(false) === 1 ? ' is' : ' are') + ' open.' : ' so far.')
}
$('all').onclick = () => run(WAYS.map((_, i) => i))

show()
tick()
forward(0)
setInterval(tick, 1000)
`,
})
