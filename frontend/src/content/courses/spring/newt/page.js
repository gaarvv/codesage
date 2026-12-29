// The page of the learner's own language: squared paper, a pen, and a look into the machine.
import { page } from '../../design/page.js'

export default page({
  title: 'Newt',
  style: String.raw`
:root { --main: #b03a0a; --ground: #eef2ea; --ink: #1f2b24; --grid: #d4e2ee; --leaf: #2f5d45; }
body { color: var(--ink); }
main { max-width: 64rem; }
header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .6rem 1.2rem; margin-bottom: .9rem; }
header p { margin: .1rem 0 0; }
.two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 1rem; align-items: stretch; }
.write { display: flex; flex-direction: column; gap: .6rem; }
.sheet { position: relative; display: grid; grid-template-columns: 2.4rem 1fr; flex: 1; min-height: 18rem; border-radius: .5rem; background: #fff; box-shadow: inset 0 0 0 1px #9fb0a5; overflow: hidden; }
.sheet pre, .sheet textarea { margin: 0; padding: .7rem .5rem; font: .95rem/1.5 ui-monospace, Menlo, Consolas, monospace; }
#lines { overflow: hidden; border-right: 2px solid #e2a29a; color: #5d6b62; text-align: right; }
#lines b { display: block; margin: 0 -.5rem; padding-right: .5rem; background: #b3261e; color: #fff; }
#source { width: 100%; border: 0; border-radius: 0; background: none; color: inherit; resize: none; white-space: pre; overflow: auto; }
#source:focus-visible { outline-offset: -3px; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
#problem { margin: 0; padding: .6rem .8rem; border-radius: .5rem; background: #b3261e; color: #fff; font-weight: 600; }
#problem:empty { display: none; }
.paper { position: relative; min-height: 18rem; border-radius: .5rem; background: linear-gradient(var(--grid) 1px, transparent 1px) 0 0 / 20px 20px, linear-gradient(90deg, var(--grid) 1px, transparent 1px) 0 0 / 20px 20px, #fff; box-shadow: inset 0 0 0 1px #9fb0a5; }
.paper svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.paper line { stroke-width: 2; stroke-linecap: round; vector-effect: non-scaling-stroke; }
#printed { position: absolute; left: .8rem; bottom: .6rem; right: .8rem; margin: 0; max-height: 45%; overflow: auto; font: 600 1.05rem/1.5 ui-monospace, Menlo, Consolas, monospace; overflow-wrap: anywhere; }
#printed span { padding: 0 .3rem; background: #ffffffd9; }
nav { display: flex; flex-wrap: wrap; gap: .3rem 1.1rem; margin: 1.1rem 0 .6rem; }
nav button { padding: .3rem 0; border-radius: 0; background: none; color: var(--leaf); }
nav button[aria-pressed=true] { color: var(--ink); box-shadow: 0 3px 0 var(--main); }
#inside { min-height: 9rem; }
.words { display: flex; flex-wrap: wrap; gap: .35rem; }
.words span { padding: .1rem .5rem; border-radius: .3rem; background: #fff; font: .92rem/1.6 ui-monospace, Menlo, Consolas, monospace; box-shadow: inset 0 0 0 1px #9fb0a5; }
.words .NUMBER { background: #fbe3d6; } .words .SIGN { background: #dbe8f6; }
.words hr { flex-basis: 100%; height: 0; margin: 0; border: 0; }
.tree ul { margin: 0; padding-left: 1.4rem; list-style: none; }
.tree > ul { padding-left: 0; }
.tree li { position: relative; padding: .12rem 0; }
.tree ul ul li::before { content: ''; position: absolute; left: -.8rem; top: -.35rem; width: .6rem; height: 1.15rem; border: solid #7d9486; border-width: 0 0 2px 2px; border-radius: 0 0 0 .35rem; }
.tree ul ul li:not(:last-child)::after { content: ''; position: absolute; left: -.8rem; top: .7rem; bottom: -.5rem; border-left: 2px solid #7d9486; }
.tree code, .code li { font: .95rem/1.5 ui-monospace, Menlo, Consolas, monospace; }
.machine { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 1.2rem; }
.code { max-height: 17rem; margin: 0; padding: .3rem 0 .3rem 2.8rem; overflow: auto; border-radius: .5rem; background: #fff; box-shadow: inset 0 0 0 1px #9fb0a5; }
.code li[aria-current] { background: #ffd9a8; font-weight: 700; }
.stack { display: flex; flex-direction: column-reverse; align-items: center; min-height: 6.5rem; margin: .5rem 0; border-bottom: 4px solid var(--leaf); }
.stack span { width: 6rem; padding: .1rem; margin-bottom: 2px; border-radius: .3rem; background: var(--leaf); color: #fff; text-align: center; font-weight: 700; }
.machine p { margin: 0 0 .5rem; }
@media (max-width: 44rem) { .two, .machine { grid-template-columns: 1fr; } }`,
  body: String.raw`
<main>
  <header>
    <div>
      <h1>Newt</h1>
      <p>A small language with a pen.</p>
    </div>
    <div class="row">
      <label for="example">Look at a program</label>
      <select id="example"></select>
    </div>
  </header>
  <div class="two">
    <section class="write" aria-label="Your program">
      <div class="sheet">
        <pre id="lines" aria-hidden="true"></pre>
        <textarea id="source" aria-label="Program" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
      </div>
      <p id="problem" role="alert"></p>
      <div class="row">
        <button id="run">Run it</button>
        <span id="count" role="status"></span>
      </div>
    </section>
    <section class="paper" aria-label="What it drew and printed">
      <svg id="drawing" role="img" aria-label="Nothing drawn yet"></svg>
      <p id="printed"></p>
    </section>
  </div>
  <nav aria-label="How it got there">
    <button data-view="words" aria-pressed="false">The words</button>
    <button data-view="tree" aria-pressed="false">The tree</button>
    <button data-view="machine" aria-pressed="false">The machine, step by step</button>
  </nav>
  <section id="inside"><p>Pick one of the three to see what your code makes of this program.</p></section>
</main>`,
  script: String.raw`
const PROGRAMS = {
  'A sum': 'print 2 + 3 * 4\nprint (2 + 3) * 4',
  'A square': 'forward 100\nturn 90\nforward 100\nturn 90\nforward 100\nturn 90\nforward 100',
  'Counting down': 'left = 5\nwhile left > 0 {\n  print left\n  left = left - 1\n}',
  'A spiral': 'size = 2\nhue = 0\nrepeat 90 {\n  color hue\n  forward size\n  turn 91\n  size = size + 2\n  hue = hue + 4\n}',
  'A flower': 'repeat 12 {\n  color 320\n  repeat 6 {\n    forward 45\n    turn 60\n  }\n  turn 30\n}',
  'A tree': 'fun tree(size) {\n  if size > 5 {\n    color 130 - size\n    forward size\n    turn -25\n    tree(size * 3 / 4)\n    turn 50\n    tree(size * 3 / 4)\n    turn -25\n    forward -size\n  }\n}\n\ntree(60)',
  'A snowflake': 'fun side(size, depth) {\n  if depth == 0 {\n    forward size\n  } else {\n    side(size / 3, depth - 1)\n    turn -60\n    side(size / 3, depth - 1)\n    turn 120\n    side(size / 3, depth - 1)\n    turn -60\n    side(size / 3, depth - 1)\n  }\n}\n\ncolor 205\nturn 30\nrepeat 3 {\n  side(243, 4)\n  turn 120\n}',
  'A dragon': 'fun dragon(depth, way) {\n  if depth == 0 {\n    forward 6\n  } else {\n    dragon(depth - 1, 1)\n    turn 90 * way\n    dragon(depth - 1, 0 - 1)\n  }\n}\n\ncolor 15\ndragon(9, 1)',
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
let view = null
let turn = 0

const make = (tag, props, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside); return el }

/** Sends the program to one of the addresses. The body says what's wrong, if something is. */
async function send(path) {
  const response = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: $('source').value }) })
  const body = await response.json().catch(() => null)
  if (response.ok) return { body }
  return { problem: body && body.message && body.line ? body : { line: 0, message: 'Your server answered ' + response.status + '. The log beside the tests says why.' } }
}

function number(problem) {
  const bad = problem ? problem.line : 0
  const all = $('source').value.split('\n')
  $('lines').replaceChildren(...all.map((_, i) => make(i + 1 === bad ? 'b' : 'span', { textContent: (i + 1) + (i + 1 === bad ? '' : '\n') })))
  $('problem').textContent = problem ? (bad ? 'Line ' + bad + ': ' : '') + problem.message : ''
  $('lines').scrollTop = $('source').scrollTop
}

function draw(lines) {
  const svg = $('drawing')
  const mine = ++turn
  svg.replaceChildren()
  svg.setAttribute('aria-label', lines.length ? 'A drawing of ' + lines.length + (lines.length === 1 ? ' line' : ' lines') : 'Nothing drawn')
  const xs = lines.flatMap(l => [l.x1, l.x2]).concat(0)
  const ys = lines.flatMap(l => [l.y1, l.y2]).concat(0)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const room = Math.max(12, Math.max(width, height) * 0.08)
  svg.setAttribute('viewBox', [left - room, top - room, Math.max(width, 60) + 2 * room, Math.max(height, 60) + 2 * room].join(' '))
  let done = 0
  const more = many => {
    for (const l of lines.slice(done, done + many)) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line')
      for (const key of ['x1', 'y1', 'x2', 'y2']) line.setAttribute(key, l[key])
      line.setAttribute('stroke', 'hsl(' + l.color + ' 65% 38%)')
      svg.append(line)
    }
    done += many
  }
  if (calm || lines.length < 2) return more(lines.length)
  const each = Math.ceil(lines.length / 90)
  const tick = () => { if (mine !== turn) return; more(each); if (done < lines.length) requestAnimationFrame(tick) }
  tick()
}

async function run() {
  const { body, problem } = await send('run')
  number(problem || body.problem)
  draw(body ? body.lines : [])
  $('printed').replaceChildren(...(body ? body.printed : []).flatMap(n => [make('span', { textContent: n }), ' ']))
  $('count').textContent = body ? body.steps.toLocaleString('en') + ' steps' : ''
  look()
}

const branch = node => make('li', {}, make('code', { textContent: node.label }), ...(node.parts.length ? [make('ul', {}, ...node.parts.map(branch))] : []))

function machine(code, moments) {
  let now = 0
  const list = make('ol', { className: 'code', start: 0, tabIndex: 0 }, ...code.map(c => make('li', { textContent: c })))
  list.setAttribute('aria-label', 'Instructions')
  const stack = make('div', { className: 'stack' })
  const names = make('p', {})
  const where = make('p', {})
  const show = to => {
    now = Math.max(0, Math.min(moments.length - 1, to))
    const moment = moments[now]
    ;[...list.children].forEach((li, i) => (i === moment.at ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current')))
    const at = list.children[moment.at]
    if (at) list.scrollTop = at.offsetTop - list.offsetTop - list.clientHeight / 2
    stack.replaceChildren(...[...moment.stack].reverse().map(v => make('span', { textContent: v })))
    const known = Object.entries(moment.names)
    names.textContent = known.length ? 'Names: ' + known.map(([k, v]) => k + ' = ' + v).join(', ') : 'No names yet'
    where.textContent = 'After ' + now + (now === 1 ? ' step' : ' steps') + (moments.length === 400 && now === 399 ? '. The rest isn’t shown.' : '')
    back.disabled = now === 0
    next.disabled = now === moments.length - 1
  }
  const back = make('button', { className: 'quiet', textContent: 'Back', onclick: () => show(now - 1) })
  const next = make('button', { textContent: 'Next step', onclick: () => show(now + 1) })
  $('inside').replaceChildren(make('div', { className: 'machine' }, list, make('div', {}, make('div', { className: 'row' }, next, back), stack, names, where)))
  show(0)
}

async function look() {
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view))
  if (!view) return
  const say = text => $('inside').replaceChildren(make('p', { textContent: text }))
  const { body, problem } = await send(view === 'machine' ? 'code' : view)
  if (problem) return say(problem.message)
  if (view === 'words') {
    let line = 1
    $('inside').replaceChildren(make('div', { className: 'words' }, ...body.filter(w => w.kind !== 'END').flatMap(w => {
      const word = make('span', { className: w.kind, textContent: w.text })
      const fresh = w.line > line
      line = w.line
      return fresh ? [make('hr', {}), word] : [word]
    })))
  } else if (view === 'tree') {
    $('inside').replaceChildren(make('div', { className: 'tree' }, make('ul', {}, ...body.map(branch))))
  } else {
    const seen = await send('watch')
    if (seen.problem) return say(seen.problem.message)
    machine(body, seen.body)
  }
}

$('example').append(...Object.keys(PROGRAMS).map(name => make('option', { textContent: name })))
$('example').onchange = () => { $('source').value = PROGRAMS[$('example').value]; run() }
$('source').oninput = () => number()
$('source').onscroll = () => { $('lines').scrollTop = $('source').scrollTop }
$('source').onkeydown = event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); run() } }
$('run').onclick = run
document.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { view = b.dataset.view; look() } })
$('source').value = PROGRAMS['A sum']
run()`,
})
