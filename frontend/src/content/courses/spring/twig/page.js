// The page of Twig: a branch against a winter sky. Every commit is a leaf, and a merge is a berry.
import { page } from '../../design/page.js'

export default page({
  title: 'Twig',
  style: String.raw`
:root { --main: #2c6e49; --ground: #f7fafb; --sky: #dcebf2; --bark: #4a3b32; --leaf: #2f8f57; --berry: #b3313f; --ink: #1f2a30; --soft: #4c5c66; --line: #c3d3dc; }
body { color: var(--ink); }
.sky { padding: 1.1rem 1.25rem 0; background: var(--sky); }
.sky > *, main { max-width: 66rem; margin-inline: auto; }
main { padding: 1.25rem; }
header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .8rem 1.5rem; }
label { display: grid; gap: .2rem; font-weight: 600; }
input, select, textarea { width: 100%; font-weight: 400; }
.who { display: flex; flex-wrap: wrap; gap: .8rem; }
.who label { width: 10rem; }
#tree { overflow-x: auto; padding-top: .4rem; scrollbar-color: var(--bark) transparent; }
#tree svg { display: block; min-width: 100%; }
.wood { fill: none; stroke: var(--bark); stroke-linecap: round; }
.leaf { cursor: pointer; }
.leaf .blade { fill: var(--leaf); }
.leaf .vein { fill: none; stroke: var(--sky); stroke-width: 1.3; }
.leaf .berry { fill: var(--berry); }
.leaf .shine { fill: #fff; opacity: .75; }
.leaf .ring { fill: none; stroke: none; stroke-width: 3; }
.leaf[aria-pressed=true] .ring { stroke: var(--ink); }
.leaf:focus { outline: 0; }
.leaf:focus-visible .ring { stroke: var(--main); stroke-width: 4; }
.leaf.fresh .grow { animation: grow .7s cubic-bezier(.3, 1.5, .5, 1) backwards; }
@keyframes grow { from { transform: scale(0); } }
#tree text { font: 600 15px system-ui, sans-serif; fill: var(--ink); stroke: var(--sky); stroke-width: 6; stroke-linejoin: round; paint-order: stroke; }
#empty { margin: 0; padding: 2.4rem 0 2.8rem; font-size: 1.15rem; }
.desk { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.8rem; align-items: start; }
h2 { margin: 0 0 .7rem; font-size: 1.25rem; line-height: 1.25; overflow-wrap: anywhere; }
.tabs { display: flex; flex-wrap: wrap; gap: .2rem; }
.tabs button { padding: .4rem .8rem; border-radius: .4rem .4rem 0 0; background: none; color: var(--ink); font-weight: 500; }
.tabs button[aria-pressed=true] { background: var(--sky); font-weight: 700; }
.tabs .stuck { color: var(--berry); }
#text { display: block; height: 15rem; padding: .8rem; border: 0; border-radius: 0 0 .4rem .4rem; background: var(--sky); color: inherit; font: .95rem/1.55 ui-monospace, Menlo, Consolas, monospace; white-space: pre; resize: vertical; }
.row { display: flex; flex-wrap: wrap; align-items: end; gap: .7rem; margin-top: .9rem; }
.row label { flex: 1 1 9rem; }
.link { padding: .4rem .2rem; background: none; color: var(--main); text-decoration: underline; text-underline-offset: 3px; }
.told { min-height: 1.5rem; margin: .7rem 0 0; font-weight: 600; }
.told.no { color: var(--berry); }
.note { margin: .2rem 0 0; color: var(--soft); overflow-wrap: anywhere; }
.file { margin: 1rem 0 0; }
.file h3 { margin: 0 0 .3rem; font-size: 1rem; }
.diff { margin: 0; padding: .5rem 0; border-radius: .4rem; background: #fff; border: 1px solid var(--line); font: .95rem/1.55 ui-monospace, Menlo, Consolas, monospace; overflow-x: auto; }
.diff div { min-width: max-content; padding: 0 .8rem 0 .4rem; white-space: pre; }
.diff .NEW { background: #d9f0e0; }
.diff .GONE { background: #f7dde0; }
.diff .far { color: var(--soft); }
hr { margin: 1.8rem 0 1.4rem; border: 0; border-top: 3px solid var(--bark); border-radius: 2px; }
@media (max-width: 46rem) { .desk { grid-template-columns: minmax(0, 1fr); } .who, .who label { width: 100%; } }`,
  body: String.raw`
<div class="sky">
  <header>
    <div>
      <h1>Twig</h1>
      <p id="count" class="note">Every commit is a leaf.</p>
    </div>
    <div class="who">
      <label>Your name <input id="author" maxlength="40" value="Ada" autocomplete="off"></label>
      <label>Branch <select id="branch"><option>main</option></select></label>
    </div>
  </header>
  <div id="tree" tabindex="-1"></div>
</div>
<main>
  <div class="desk">
    <form id="work">
      <h2 id="on">Your files</h2>
      <div class="tabs" id="tabs"></div>
      <textarea id="text" spellcheck="false" autocapitalize="off" aria-label="The text of this file"></textarea>
      <div class="row"><label>Another file <input id="name" maxlength="100" value="tea.txt" autocomplete="off"></label><button type="button" class="quiet" id="add">Add it</button><button type="button" class="link" id="drop">Delete this file</button></div>
      <div class="row"><label>What have you changed? <input id="message" maxlength="2000" autocomplete="off"></label><button id="go">Commit</button></div>
      <p id="told" class="told" role="status"></p>
      <hr>
      <div class="row" style="margin:0"><label>New branch <input id="fresh" maxlength="100" value="ideas" autocomplete="off"></label><button type="button" class="quiet" id="make">Let it grow</button></div>
      <div class="row"><label><span id="into">Merge into main</span> <select id="from"></select></label><button type="button" class="quiet" id="merge">Merge</button></div>
      <p id="joined" class="told" role="status"></p>
    </form>
    <section>
      <h2 id="title">What’s in a commit?</h2>
      <p id="facts" class="note">Write something on the left, and commit it. Then you’ll see here what it has changed.</p>
      <div id="changes"></div>
    </section>
  </div>
</main>`,
  script: String.raw`
const START = { 'soup.txt': '4 potatoes\n1 onion\n1 l water\nsalt\n' }
let on = 'main'
let files = { ...START }
let open = 'soup.txt'
let branches = []
let commits = []
let chosen = null
let merging = null
let stuck = new Set()
let seen = new Set()

/** Like call, but a refusal is an answer as well: { ok, status, body }. */
async function ask(method, url, body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const text = await response.text()
  let answer = null
  try { answer = JSON.parse(text) } catch { /* not everything is JSON */ }
  return { ok: response.ok, status: response.status, body: answer }
}
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e }
const tell = (id, text, tone = '') => { $(id).textContent = text; $(id).className = 'told ' + tone }
const why = ({ status, body }, later) => (status >= 500 ? later : (body && (body.detail || body.title || body.error)) || 'The server answered ' + status)
const safe = text => text.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';')

/** All commits of all branches, the oldest first. Each remembers which branch had it first. */
async function load() {
  const list = await ask('GET', '/api/branches')
  branches = Array.isArray(list.body) ? list.body : []
  if (!branches.length) {
    const main = await ask('GET', '/api/commits/main')
    if (main.ok && main.body) branches = [{ name: 'main', head: main.body.hash }]
  }
  branches.sort((a, b) => (b.name === 'main') - (a.name === 'main'))
  const all = new Map()
  for (const b of branches) {
    const log = await ask('GET', '/api/commits/' + encodeURIComponent(b.name) + '/log?size=60')
    const found = log.ok && log.body && Array.isArray(log.body.commits) ? log.body.commits : [(await ask('GET', '/api/commits/' + encodeURIComponent(b.name))).body].filter(Boolean)
    for (const c of found) if (!all.has(c.hash)) all.set(c.hash, c)
  }
  commits = [...all.values()].reverse().sort((a, b) => Date.parse(a.madeAt) - Date.parse(b.madeAt))
  choices()
  draw()
}

function choices() {
  const names = branches.length ? branches.map(b => b.name) : ['main']
  $('branch').replaceChildren(...names.map(n => make('option', { textContent: n, selected: n === on })))
  $('from').replaceChildren(...names.filter(n => n !== on).map(n => make('option', { textContent: n })))
  $('into').textContent = 'Merge into ' + on
  $('on').textContent = merging ? 'Solve it, then commit' : 'Your files on ' + on
  $('merge').disabled = names.length < 2
}

/** Who sits on which height: the first branch in the middle, the others above and below. */
function heights() {
  const lane = new Map()
  const by = new Map(commits.map(c => [c.hash, c]))
  branches.forEach((b, i) => { for (let c = by.get(b.head); c && !lane.has(c.hash); c = by.get(c.parents && c.parents[0])) lane.set(c.hash, i) })
  commits.forEach(c => { if (!lane.has(c.hash)) lane.set(c.hash, branches.length) })
  const y = i => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 58
  const used = [...lane.values()].map(y)
  return { of: hash => y(lane.get(hash)), top: Math.min(0, ...used), low: Math.max(0, ...used) }
}

function draw() {
  $('count').textContent = commits.length ? commits.length + (commits.length === 1 ? ' commit' : ' commits') + ' on ' + branches.length + (branches.length === 1 ? ' branch' : ' branches') : 'Every commit is a leaf.'
  if (!commits.length) { $('tree').replaceChildren(make('p', { id: 'empty', textContent: 'Nothing grows here yet. Make your first commit.' })); return }
  const { of, top, low } = heights()
  const gap = Math.max(58, Math.min(96, 760 / commits.length))
  const x = new Map(commits.map((c, i) => [c.hash, 70 + i * gap]))
  const base = 62 - top
  const wide = Math.max(980, 70 + commits.length * gap + 130)
  const high = base + low + 62
  const at = hash => [x.get(hash), base + of(hash)]
  const wood = []
  for (const c of commits) {
    const [cx, cy] = at(c.hash)
    const parents = (c.parents || []).filter(p => x.has(p))
    if (!parents.length) wood.push('<path class="wood" stroke-width="9" d="M-10 ' + (cy + 12) + ' Q ' + cx / 2 + ' ' + (cy + 8) + ' ' + cx + ' ' + cy + '"/>')
    parents.forEach((p, i) => {
      const [px, py] = at(p)
      const bend = py === cy ? (px + cx) / 2 : i ? cx - 26 : px + 26
      const thick = Math.max(3.5, 9 - commits.indexOf(c) * .35) * (i ? .6 : 1)
      wood.push('<path class="wood" stroke-width="' + thick.toFixed(1) + '" d="M' + px + ' ' + py + (py === cy ? ' Q ' + bend + ' ' + (cy + (commits.indexOf(c) % 2 ? 4 : -4)) + ' ' : ' C ' + (px + gap * .55) + ' ' + py + ' ' + (cx - gap * .55) + ' ' + cy + ' ') + cx + ' ' + cy + '"/>')
    })
  }
  const leaves = commits.map((c, i) => {
    const [cx, cy] = at(c.hash)
    const up = i % 2 === 0
    const joined = (c.parents || []).length > 1
    const inside = joined
      ? '<circle class="berry" r="13"/><circle class="shine" cx="-4" cy="-5" r="3.2"/>'
      : '<g transform="rotate(' + (up ? -58 : 52) + ')"><path class="blade" d="M0 0 C 8 -15 28 -16 40 0 C 28 14 8 13 0 0 Z"/><path class="vein" d="M3 0 L 33 0 M12 0 L 18 -6 M12 0 L 18 6 M21 0 L 26 -5 M21 0 L 26 5"/></g>'
    const ring = joined ? '<circle class="ring" r="19"/>' : '<ellipse class="ring" rx="26" ry="18" transform="rotate(' + (up ? -58 : 52) + ') translate(20 0)"/>'
    return '<g class="leaf' + (seen.size && !seen.has(c.hash) ? ' fresh' : '') + '" role="button" tabindex="0" aria-pressed="' + (chosen === c.hash) + '" data-hash="' + c.hash + '" transform="translate(' + cx + ' ' + cy + ')" aria-label="' + safe(c.message + ', by ' + c.author + (joined ? ', a merge' : '')) + '"><title>' + safe(c.message) + '</title><circle r="24" fill="transparent"/><g class="grow">' + inside + '</g>' + ring + '</g>'
  })
  const tips = new Map()
  for (const b of branches) if (x.has(b.head)) tips.set(b.head, [...(tips.get(b.head) || []), b.name])
  const names = [...tips].map(([hash, all]) => { const [tx, ty] = at(hash); const last = ![...x.values()].some(v => v > tx && commits.some(c => x.get(c.hash) === v && of(c.hash) === of(hash))); return '<text x="' + (tx + (last ? 34 : -8)) + '" y="' + (ty + (last ? 5 : 40)) + '">' + safe(all.join(', ')) + '</text>' })
  $('tree').innerHTML = '<svg width="' + wide + '" height="' + high + '" viewBox="0 0 ' + wide + ' ' + high + '" role="group" aria-label="All commits, the oldest on the left">' + wood.join('') + leaves.join('') + names.join('') + '</svg>'
  if (commits.some(c => !seen.has(c.hash))) $('tree').scrollLeft = wide
  seen = new Set(commits.map(c => c.hash))
  $('tree').querySelectorAll('.leaf').forEach(leaf => {
    leaf.onclick = () => look(leaf.dataset.hash)
    leaf.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); look(leaf.dataset.hash) } }
  })
}

/** Only the lines around a change. What's far away is one line with dots. */
function near(lines) {
  const close = lines.map((_, i) => lines.slice(Math.max(0, i - 2), i + 3).some(l => l.kind !== 'SAME'))
  const out = []
  lines.forEach((l, i) => {
    const sign = { NEW: '+ ', GONE: '- ', SAME: '  ' }[l.kind]
    if (close[i]) out.push(make('div', { className: l.kind, textContent: sign + l.text.replace(/\n$/, '') + (l.text.endsWith('\n') ? '' : ' ⟨no line break⟩') }))
    else if (i === 0 || close[i - 1]) out.push(make('div', { className: 'far', textContent: '  …' }))
  })
  return out
}

async function look(hash) {
  chosen = hash
  $('tree').querySelectorAll('.leaf').forEach(l => l.setAttribute('aria-pressed', String(l.dataset.hash === hash)))
  const c = commits.find(k => k.hash === hash)
  $('title').textContent = c.message
  $('facts').textContent = c.author + ', ' + new Date(c.madeAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) + '. Its hash is ' + c.hash + '.'
  const found = await ask('GET', '/api/commits/' + hash + '/changes')
  if (chosen !== hash) return
  if (!found.ok || !Array.isArray(found.body)) { $('changes').replaceChildren(make('p', { className: 'note', textContent: 'What it has changed comes with step 6.' })); return }
  $('changes').replaceChildren(...found.body.map(f => {
    const all = f.lines || []
    const what = all.length && all.every(l => l.kind === 'NEW') ? ' is new' : all.length && all.every(l => l.kind === 'GONE') ? ' is gone' : ''
    return make('div', { className: 'file' }, make('h3', { textContent: f.path + what }), make('div', { className: 'diff' }, ...near(all)))
  }))
  if (!found.body.length) $('changes').replaceChildren(make('p', { className: 'note', textContent: 'It has changed no file.' }))
}

function tabs() {
  const names = Object.keys(files).sort()
  if (!names.includes(open)) open = names[0]
  $('tabs').replaceChildren(...names.map(n => { const b = make('button', { type: 'button', textContent: n, className: stuck.has(n) ? 'stuck' : '', onclick: () => { open = n; tabs() } }); b.setAttribute('aria-pressed', String(n === open)); return b }))
  $('text').value = open ? files[open] : ''
  $('text').disabled = !open
  $('drop').disabled = names.length < 2
}
$('text').oninput = () => { if (open) files[open] = $('text').value }
$('add').onclick = () => {
  const name = $('name').value.trim()
  if (!name) { $('name').focus(); return }
  open = name
  files[open] = files[open] || ''
  $('name').value = ''
  tabs()
  $('text').focus()
}
$('drop').onclick = () => { delete files[open]; tabs() }

async function checkout(name) {
  on = name
  merging = null
  stuck = new Set()
  const found = await ask('GET', '/api/commits/' + encodeURIComponent(name) + '/files')
  if (found.ok && found.body) files = { ...found.body }
  choices()
  tabs()
}
$('branch').onchange = async () => { await checkout($('branch').value); tell('told', '') ; tell('joined', '') }

$('work').onsubmit = async event => {
  event.preventDefault()
  if (Object.values(files).some(t => /^(<<<<<<<|=======|>>>>>>>)/m.test(t))) { tell('told', 'There are still marks in the text. Decide what stays, and take them out.', 'no'); return }
  const sent = await ask('POST', '/api/commits', { branch: on, author: $('author').value, message: $('message').value, files, merges: merging || undefined })
  if (!sent.ok || !sent.body || !sent.body.hash) { tell('told', sent.ok ? 'The server made a commit without a hash.' : sent.status === 400 ? 'A commit needs your name, a message and at least one file.' : why(sent, 'Something broke on the server. Commits come with step 2.'), 'no'); return }
  tell('told', 'It has the hash ' + sent.body.hash.slice(0, 7) + '.')
  $('message').value = ''
  merging = null
  stuck = new Set()
  await load()
  tabs()
  if (commits.some(c => c.hash === sent.body.hash)) look(sent.body.hash)
}
$('make').onclick = async () => {
  const sent = await ask('POST', '/api/branches', { name: $('fresh').value, at: on })
  if (!sent.ok) { tell('joined', sent.status === 400 ? 'A name has letters, digits, _ and -.' : why(sent, 'Branches come with step 7.'), 'no'); return }
  await load()
  await checkout(sent.body.name)
  tell('joined', 'You’re on ' + sent.body.name + ' now. It begins where you were.')
}
$('merge').onclick = async () => {
  const from = $('from').value
  tell('told', '')
  const sent = await ask('POST', '/api/merges', { into: on, from, author: $('author').value })
  const outcome = sent.body && sent.body.outcome
  if (!outcome) { tell('joined', why(sent, 'Merging comes with step 7.'), 'no'); return }
  if (outcome === 'CONFLICT') {
    files = { ...(await ask('GET', '/api/commits/' + encodeURIComponent(on) + '/files')).body, ...sent.body.conflicts }
    merging = from
    stuck = new Set(Object.keys(sent.body.conflicts))
    open = [...stuck][0]
    choices()
    tabs()
    $('message').value = 'Merge branch \'' + from + '\''
    tell('joined', 'Both have changed the same place. Look for the marks in the text, decide what stays, and commit it.', 'no')
    return
  }
  await load()
  await checkout(on)
  tell('joined', { UP_TO_DATE: 'There’s nothing new on ' + from + '.', FORWARD: 'Only ' + from + ' had gone on, so ' + on + ' has moved along.', MERGED: 'Merged. It has two commits before it, so it’s a berry.' }[outcome])
  if (sent.body.commit) look(sent.body.commit.hash)
}

load().then(() => (commits.length ? checkout(on) : null)).then(tabs)`,
})
