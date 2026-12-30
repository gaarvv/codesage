// The page of the code judge: a contest hall. As at real contests, every solved puzzle earns a balloon.
import { page } from '../../design/page.js'

export default page({
  title: 'Verdict',
  style: String.raw`
:root { --main: #3b2a86; --ground: #eceaf6; --ink: #211a42; --paper: #fff; --no: #b3261e; --yes: #1a7346; --soft: #5b5480; }
body { color: var(--ink); }
main { max-width: 66rem; }
header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .8rem 1.5rem; }
label { display: grid; gap: .2rem; font-weight: 600; }
input, textarea { width: 100%; font-weight: 400; }
#by { width: 11rem; }
#hall { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.4rem, 1fr)); margin: 1rem 0 1.2rem; border-bottom: 4px solid var(--main); }
#hall button { display: grid; grid-template-rows: 1fr auto; justify-items: center; height: 12rem; padding: 0 .2rem .5rem; border-radius: .5rem .5rem 0 0; background: none; color: var(--ink); font-size: .92rem; line-height: 1.25; }
#hall button[aria-pressed=true] { background: var(--paper); }
#hall svg { width: 4.6rem; height: 8.6rem; overflow: visible; }
#hall g { transform: translateY(26px); transition: transform 1.1s cubic-bezier(.3, 1.4, .5, 1); }
#hall .solved g { transform: none; }
#hall .skin { fill: transparent; stroke: var(--c); stroke-width: 2.5; stroke-dasharray: 5 4; }
#hall .solved .skin { fill: var(--c); stroke-dasharray: none; }
#hall .shine { fill: none; }
#hall .solved .shine { fill: rgba(255, 255, 255, .55); }
#hall .string { fill: none; stroke: var(--soft); stroke-width: 1.5; }
#hall .low { visibility: hidden; }
#hall .solved .low { visibility: visible; }
.desk { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 1.6rem; align-items: start; }
h2 { margin: 0 0 .4rem; font-size: 1.35rem; line-height: 1.2; }
h3 { margin: 1.4rem 0 .4rem; font-size: 1rem; }
#text { margin: 0; max-width: 34rem; }
table { border-collapse: collapse; margin-top: 1rem; }
th, td { padding: .35rem 1.4rem .35rem 0; text-align: left; vertical-align: top; border-bottom: 1px solid #c9c4e2; font-variant-numeric: tabular-nums; }
td { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .95rem; overflow-wrap: anywhere; }
#secrets, .note { margin: .6rem 0 0; color: var(--soft); }
ol { margin: 0; padding: 0; list-style: none; max-width: 22rem; }
li { display: flex; justify-content: space-between; gap: 1rem; padding: .3rem 0; border-bottom: 1px solid #c9c4e2; font-variant-numeric: tabular-nums; }
li.me { font-weight: 700; }
.sheet { display: grid; grid-template-columns: 2.4rem minmax(0, 1fr); border: 2px solid var(--main); border-radius: .5rem; overflow: hidden; background: var(--paper); font: .95rem/1.55 ui-monospace, Menlo, Consolas, monospace; }
.sheet:focus-within { outline: 3px solid var(--main); outline-offset: 2px; }
#lines { margin: 0; padding: .7rem .5rem .7rem 0; text-align: right; color: var(--soft); background: #f5f3fb; font: inherit; overflow: hidden; }
#lines b { display: inline-block; min-width: 1.7rem; margin-right: -.3rem; padding: 0 .3rem; border-radius: .25rem; background: var(--no); color: #fff; }
.sheet textarea { height: 15rem; padding: .7rem; border: 0; outline: 0; resize: vertical; font: inherit; color: inherit; background: none; white-space: pre; overflow: auto; }
.go { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem 1rem; margin-top: .8rem; }
#cards { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: 1rem; perspective: 40rem; }
.card { display: grid; place-items: center; width: 2.9rem; height: 3.9rem; border-radius: .4rem; background: var(--main); color: #cfc8f3; font-size: 1.3rem; font-weight: 700; }
.card::before { content: '?'; }
.card.yes, .card.no { color: #fff; animation: turn .45s ease-out backwards; animation-delay: calc(var(--i) * .22s); }
.card.yes { background: var(--yes); }
.card.no { background: var(--no); }
.card.yes::before { content: '✓'; }
.card.no::before { content: '✗'; }
@keyframes turn { from { transform: rotateY(180deg); background: var(--main); color: transparent; } 50% { background: var(--main); color: transparent; } }
#verdict { min-height: 4.6rem; margin: .8rem 0 0; }
#verdict strong { display: block; font-size: 1.5rem; line-height: 1.25; }
#verdict.yes strong { color: var(--yes); }
#verdict.no strong { color: var(--no); }
#verdict span { overflow-wrap: anywhere; }
details { margin-top: 2rem; padding-top: 1rem; border-top: 4px solid var(--main); }
summary { font-size: 1.15rem; font-weight: 700; cursor: pointer; }
#set { display: grid; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); gap: 1rem 1.6rem; margin-top: 1rem; }
#set textarea { min-height: 6rem; padding: .5rem .7rem; border: 1px solid #6f7a88; border-radius: .5rem; font: 400 .95rem/1.5 ui-monospace, Menlo, Consolas, monospace; }
#set em { min-height: 1.4rem; color: var(--no); font-style: normal; font-weight: 500; }
#number { font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
@media (max-width: 46rem) { .desk { grid-template-columns: minmax(0, 1fr); } #hall { grid-template-columns: repeat(3, minmax(0, 1fr)); } #hall button { height: 11rem; } }`,
  body: String.raw`
<main>
  <header>
    <div>
      <h1>Verdict</h1>
      <p id="count" class="note"></p>
    </div>
    <label>Your name <input id="by" maxlength="30" value="Ada" autocomplete="off"></label>
  </header>
  <div id="hall" role="group" aria-label="The puzzles"></div>
  <div class="desk">
    <section>
      <h2 id="name"></h2>
      <p id="text"></p>
      <div id="shown"></div>
      <p id="secrets"></p>
      <h3>Fewest steps</h3>
      <ol id="best"></ol>
      <p id="nobody" class="note"></p>
    </section>
    <form id="answer">
      <div class="sheet">
        <pre id="lines" aria-hidden="true">1</pre>
        <textarea id="source" spellcheck="false" autocapitalize="off" aria-label="Your program in Newt"></textarea>
      </div>
      <div class="go"><button>Hand it in</button> <span class="note" style="margin:0">Newt knows if, while, repeat and fun.</span></div>
      <div id="cards" aria-hidden="true"></div>
      <p id="verdict" role="status"></p>
    </form>
  </div>
  <details>
    <summary>Set a puzzle for the others</summary>
    <form id="set">
      <label>Its name <input name="name" value="Square"> <em data-of="name"></em></label>
      <label>What should a program do? <input name="text" value="You get n. Print n times n."> <em data-of="text"></em></label>
      <label>Tests that everybody sees <textarea name="shown" spellcheck="false">n=3: 9</textarea> <em data-of="shown"></em></label>
      <label>Secret tests, one in each line <textarea name="secret" spellcheck="false">n=0: 0
n=-4: 16</textarea> <em data-of="secret"></em></label>
      <label>Your own program that solves it <textarea name="solution" spellcheck="false">print n * n</textarea> <em data-of="solution"></em></label>
      <div><button>Put it on the shelf</button> <p id="told" class="note" role="status"></p></div>
    </form>
  </details>
  <p id="number" class="note"></p>
</main>`,
  script: String.raw`
const COLOURS = ['#e5484d', '#e08c00', '#2f9e5f', '#0b84e0', '#d6409f', '#8a4fd0', '#0f9b9b', '#b8651b']
let puzzles = []
let now = null
const solved = new Set()
const drafts = {}

/** Like call, but a refusal is an answer as well: { ok, status, body }. */
async function ask(method, url, body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const text = await response.text()
  const id = response.headers.get('x-request-id')
  $('number').textContent = id ? 'The last request had the number ' + id + '.' : ''
  let answer = null
  try { answer = JSON.parse(text) } catch { /* not everything is JSON */ }
  return { ok: response.ok, status: response.status, body: answer }
}
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e }
const values = given => Object.entries(given).sort().map(([k, v]) => k + ' = ' + v).join(', ')

function hall() {
  $('hall').replaceChildren(...puzzles.map((p, i) => {
    const b = make('button', { type: 'button', onclick: () => open(p) })
    b.className = solved.has(p.id) ? 'solved' : ''
    b.style.setProperty('--c', COLOURS[i % COLOURS.length])
    b.setAttribute('aria-pressed', String(now && now.id === p.id))
    const lean = [-6, 5, -3, 7, -5, 4][i % 6]
    b.innerHTML = '<svg viewBox="0 0 74 138" aria-hidden="true"><path class="string low" d="M37 138 C ' + (37 - lean) + ' 118 ' + (37 + lean) + ' 118 37 108"/><g><path class="string" d="M37 82 C 34 92 40 100 37 110"/><path class="skin" d="M37 4 C 57 4 68 19 68 37 C 68 56 51 72 37 76 C 23 72 6 56 6 37 C 6 19 17 4 37 4 Z M37 76 l-5 7 h10 z"/><path class="shine" d="M20 20 C 24 13 30 11 34 11 C 28 15 23 22 21 31 C 18 28 18 24 20 20 Z"/></g></svg>'
    b.append(make('span', { textContent: p.name + (solved.has(p.id) ? ' ✓' : '') }))
    b.setAttribute('aria-label', p.name + (solved.has(p.id) ? ', solved' : ', not solved yet'))
    return b
  }))
  $('count').textContent = puzzles.length ? solved.size + ' of ' + puzzles.length + ' balloons are yours' : ''
}

function open(puzzle) {
  if (now) drafts[now.id] = $('source').value
  now = puzzle
  $('name').textContent = puzzle.name
  $('text').textContent = puzzle.text
  const shown = puzzle.shown || []
  $('shown').replaceChildren(...(shown.length ? [make('table', {}, make('tr', {}, make('th', { textContent: 'It gets' }), make('th', { textContent: 'It prints' })), ...shown.map(t => make('tr', {}, make('td', { textContent: values(t.given) }), make('td', { textContent: t.prints.join(' ') || 'nothing' }))))] : []))
  const secrets = Array.isArray(puzzle.secret) ? 'Careful: the server also sends the ' + puzzle.secret.length + ' secret tests to everybody. Look at step 1.' : puzzle.secrets === undefined ? '' : 'And ' + puzzle.secrets + (puzzle.secrets === 1 ? ' secret test.' : ' secret tests.')
  $('secrets').textContent = secrets
  $('source').value = drafts[puzzle.id] || ''
  $('cards').replaceChildren()
  verdict('', '', '')
  number()
  hall()
  ranking()
}

async function ranking() {
  const id = now.id
  const { ok, body } = await ask('GET', '/api/puzzles/' + id + '/best')
  if (!now || now.id !== id) return
  $('best').replaceChildren(...(ok && Array.isArray(body) ? body.map(p => make('li', { className: p.by === $('by').value ? 'me' : '' }, make('span', { textContent: p.by }), make('span', { textContent: p.steps + ' steps' }))) : []))
  $('nobody').textContent = !ok ? 'The ranking comes with step 7.' : body.length ? '' : 'Nobody has solved it yet.'
}

function verdict(tone, big, small) { $('verdict').className = tone; $('verdict').replaceChildren(make('strong', { textContent: big }), make('span', { textContent: small })) }
/** The numbers beside the lines. The broken one is red. */
function number(bad) {
  const many = $('source').value.split('\n').length
  $('lines').replaceChildren(...Array.from({ length: many }, (_, i) => [i + 1 === bad ? make('b', { textContent: bad }) : String(i + 1), '\n']).flat())
  $('lines').scrollTop = $('source').scrollTop
}
const reasons = problem => [problem.detail, ...Object.entries(problem.fields || {}).map(([k, v]) => k + ': ' + v)].filter(Boolean).join(' ')

$('answer').onsubmit = async event => {
  event.preventDefault()
  const { ok, status, body } = await ask('POST', '/api/puzzles/' + now.id + '/answers', { by: $('by').value, source: $('source').value })
  if (!ok || !body) { $('cards').replaceChildren(); number(); verdict('no', (body && body.title) || 'The server answered ' + status, body ? reasons(body) : ''); return }
  const all = Array.from({ length: body.tests }, (_, i) => { const c = make('div', { className: 'card' + (i < body.passed ? ' yes' : i === body.passed && body.verdict !== 'SOLVED' ? ' no' : '') }); c.style.setProperty('--i', i); return c })
  $('cards').replaceChildren(...all)
  number(body.line)
  const says = { SOLVED: 'Solved, in ' + body.steps + ' steps', WRONG: 'Wrong answer', BROKEN: body.line ? 'It breaks in line ' + body.line : 'It breaks', TOO_SLOW: 'Too slow' }[body.verdict]
  verdict('', 'The judges are thinking…', '')
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  setTimeout(() => {
    verdict(body.verdict === 'SOLVED' ? 'yes' : 'no', says, body.verdict === 'SOLVED' ? 'A balloon for you! Can you do it in fewer?' : body.message)
    if (body.verdict === 'SOLVED' && !solved.has(now.id)) { solved.add(now.id); const at = [...$('hall').children][puzzles.indexOf(now)]; at.classList.add('solved'); $('count').textContent = solved.size + ' of ' + puzzles.length + ' balloons are yours'; at.lastElementChild.textContent = now.name + ' ✓'; at.setAttribute('aria-label', now.name + ', solved') }
  }, still ? 0 : Math.min(body.passed + 1, body.tests) * 220 + 300)
  if (body.verdict === 'SOLVED') ranking()
}
$('source').oninput = () => number()
$('source').onscroll = () => { $('lines').scrollTop = $('source').scrollTop }

/** "a=2, b=3: 5" becomes { given: { a: 2, b: 3 }, prints: [5] }. */
const tests = text => text.split('\n').filter(l => l.trim()).map(l => {
  const [given, prints = ''] = l.split(':')
  return { given: Object.fromEntries(given.split(',').filter(x => x.includes('=')).map(x => x.split('=').map(y => y.trim())).map(([k, v]) => [k, Number(v)])), prints: prints.split(/[\s,]+/).filter(Boolean).map(Number) }
})
$('set').onsubmit = async event => {
  event.preventDefault()
  const f = Object.fromEntries(new FormData($('set')))
  const { ok, status, body } = await ask('POST', '/api/puzzles', { name: f.name, text: f.text, shown: tests(f.shown), secret: tests(f.secret), solution: f.solution })
  const fields = (body && body.fields) || {}
  document.querySelectorAll('[data-of]').forEach(e => { const mine = Object.entries(fields).filter(([k]) => k.replace(/[.[].*/, '') === e.dataset.of); e.textContent = mine.map(([k, v]) => v).join(', ') })
  $('told').textContent = ok ? 'It’s on the shelf. Who solves it first?' : status === 405 || status === 404 ? 'New puzzles come with step 5.' : body && body.title ? body.title + '. ' + (body.fields ? '' : body.detail || '') : 'The server answered ' + status
  if (ok) { await load(); open(puzzles.find(p => p.id === body.id) || puzzles[0]) }
}

async function load() {
  const { ok, body } = await ask('GET', '/api/puzzles')
  puzzles = ok && Array.isArray(body) ? body : []
  hall()
}
load().then(() => { if (puzzles.length) open(puzzles[0]) })`,
})
