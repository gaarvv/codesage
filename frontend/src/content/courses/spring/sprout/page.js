// The page of the learner's own container: every part is a leaf, and grows out of those it needs.
import { page } from '../../design/page.js'

export default page({
  title: 'Sprout',
  style: String.raw`
:root { --main: #1c6a43; --ground: #e4eff5; --ink: #13261c; --soil: #3e2c22; --sun: #f2b632; }
body { color: var(--ink); }
main { max-width: 62rem; }
header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .4rem 1.2rem; margin-bottom: 1rem; }
header p { margin: 0; }
h2 { margin: 0 0 .35rem; font-size: 1rem; }
.two { display: grid; grid-template-columns: 13.5rem minmax(0, 1fr); gap: 1.2rem; align-items: start; }
#apps { display: grid; gap: .25rem; }
#apps button { display: block; width: 100%; padding: .45rem .8rem; border-radius: .3rem; background: none; color: var(--ink); text-align: left; line-height: 1.3; }
#apps button span { display: block; font-weight: 400; font-size: .88rem; }
#apps button:hover { background: #d0e2ea; }
#apps button[aria-pressed=true] { background: var(--main); color: #fff; }
.house { border-radius: 5rem 5rem .5rem .5rem; overflow: hidden; background: linear-gradient(#fafdff, #cfe6df); }
#bed { position: relative; min-height: 12rem; margin: 2.2rem .6rem 0; }
#bed svg { position: absolute; inset: 0; width: 100%; height: 100%; }
#bed path { fill: none; stroke: #4e8a5f; stroke-width: 4; stroke-linecap: round; vector-effect: non-scaling-stroke; animation: come .4s backwards; }
.leaf { position: absolute; display: grid; place-items: center; min-width: 5.2rem; padding: .35rem .9rem .4rem; transform: translate(-50%, 50%); border-radius: 0 1.7rem 0 1.7rem; background: var(--main); color: #fff; font-weight: 650; font-size: .95rem; line-height: 1.2; white-space: nowrap; animation: grow .45s cubic-bezier(.2, 1.5, .5, 1) backwards; }
.leaf small { font-weight: 400; font-size: .8rem; }
.leaf.stand { background: var(--sun); color: #2a1c00; }
@keyframes grow { from { opacity: 0; transform: translate(-50%, 50%) scale(.2); } }
@keyframes come { from { opacity: 0; } }
.soil { min-height: 3.6rem; padding: .8rem 1.1rem 1rem; background: var(--soil); color: #f7ece2; }
.soil p { margin: 0; }
.soil ul { display: flex; flex-wrap: wrap; gap: .3rem 1.4rem; margin: .2rem 0 0; padding: 0; list-style: none; }
#problem { margin: 1rem 0 0; padding: .7rem 1rem; border-radius: .4rem; background: #a3260f; color: #fff; font-weight: 600; overflow-wrap: anywhere; }
#problem:empty { display: none; }
.told { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1rem 1.6rem; margin-top: 1.1rem; }
.told ul { margin: 0; padding-left: 1.1rem; }
.told > div:has(ul:empty) { display: none; }
table { margin-top: 1.8rem; border-collapse: collapse; }
caption { padding-bottom: .4rem; text-align: left; font-weight: 700; }
td, th { padding: .3rem 1.6rem .3rem 0; border-top: 1px solid #a9c2c6; text-align: left; vertical-align: top; font-weight: 400; }
code { font: .92em/1.5 ui-monospace, Menlo, Consolas, monospace; }
@media (max-width: 46rem) {
  .two { grid-template-columns: 1fr; }
  #apps { grid-template-columns: 1fr 1fr; }
  .house { border-radius: 2.5rem 2.5rem .5rem .5rem; }
  .leaf { min-width: 0; padding: .3rem .6rem .35rem; font-size: .84rem; }
}`,
  body: String.raw`
<main>
  <header>
    <h1>Sprout</h1>
    <p>Your own small Spring. Choose an app, and let it grow.</p>
  </header>
  <div class="two">
    <nav id="apps" aria-label="Apps"></nav>
    <section aria-live="polite" aria-label="The parts of this app">
      <div class="house">
        <div id="bed"></div>
        <div class="soil" id="soil"></div>
      </div>
      <p id="problem" role="alert"></p>
      <div class="told">
        <div><h2>While it ran</h2><ul id="said"></ul></div>
        <div><h2>While it stopped</h2><ul id="afterwards"></ul></div>
        <div><h2>In the diary</h2><ul id="diary"></ul></div>
      </div>
    </section>
  </div>
  <table>
    <caption>Your words, and those of Spring</caption>
    <tr><th scope="row"><code>@Part</code></th><td><code>@Component</code>, <code>@Service</code></td></tr>
    <tr><th scope="row"><code>@Preferred</code></th><td><code>@Primary</code></td></tr>
    <tr><th scope="row"><code>@Make</code></th><td><code>@Bean</code></td></tr>
    <tr><th scope="row"><code>@OnStart</code>, <code>@OnStop</code></th><td><code>@PostConstruct</code>, <code>@PreDestroy</code></td></tr>
    <tr><th scope="row">a <code>Recipe</code></th><td>a <code>BeanDefinition</code></td></tr>
    <tr><th scope="row">your <code>Container</code></th><td>the <code>ApplicationContext</code></td></tr>
    <tr><th scope="row">a <code>StandIn</code></th><td>a proxy, behind <code>@Transactional</code></td></tr>
  </table>
</main>`,
  script: String.raw`
const make = (tag, text, name) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (name) e.className = name; return e }
const and = words => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words.at(-1)
const ROW = 84

/** How far above the ground? A part that needs nothing stands right on it. */
function heights(parts) {
  const byName = Object.fromEntries(parts.map(p => [p.name, p]))
  const known = {}
  const high = (name, below = []) => known[name] ??= below.includes(name) ? 0 : Math.max(-1, ...byName[name].has.map(n => high(n, [...below, name]))) + 1
  parts.forEach(p => high(p.name))
  return known
}

function draw(parts) {
  const bed = $('bed')
  bed.replaceChildren()
  if (!parts.length) { bed.style.height = ''; return }
  const high = heights(parts)
  const rows = []
  parts.forEach(p => { (rows[high[p.name]] ??= []).push(p) })
  const height = rows.length * ROW + 24
  bed.style.height = height + 'px'
  const at = {}
  rows.forEach((row, level) => {
    // Whoever needs something should stand near it.
    const middle = p => p.has.length ? p.has.reduce((sum, n) => sum + (at[n]?.x ?? 50), 0) / p.has.length : 50
    if (level) row.sort((a, b) => middle(a) - middle(b))
    row.forEach((p, i) => {
      const own = (i + .5) / row.length * 100
      at[p.name] = { x: level && row.length === 1 ? Math.min(78, Math.max(22, middle(p) * .6 + 20 + (level % 2 ? 6 : -6))) : own, y: level * ROW + 42 }
    })
  })
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 100 ' + height)
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.setAttribute('aria-hidden', 'true')
  bed.append(svg)
  parts.forEach((p, order) => {
    const { x, y } = at[p.name]
    for (const name of p.has) {
      const from = at[name]
      const stem = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      const [a, b] = [height - from.y, height - y]
      // A stem that passes other leaves on its way goes around them.
      const bow = (high[p.name] - high[name] - 1) * (from.x < 50 ? -26 : 26)
      const inside = n => Math.max(-6, Math.min(106, n + bow))
      stem.setAttribute('d', 'M' + from.x + ' ' + a + ' C' + inside(from.x) + ' ' + (a + b) / 2 + ' ' + inside(x) + ' ' + (a + b) / 2 + ' ' + x + ' ' + b)
      stem.style.animationDelay = order * .18 + 's'
      svg.append(stem)
    }
    const leaf = make('div', p.name, p.standIn ? 'leaf stand' : 'leaf')
    leaf.append(make('small', p.standIn ? 'a stand-in' : p.has.length ? 'holds ' + p.has.length : 'made ' + (order === 0 ? 'first' : 'as number ' + (order + 1))))
    leaf.style.left = x + '%'
    leaf.style.bottom = y + 'px'
    leaf.style.animationDelay = order * .18 + 's'
    leaf.title = p.has.length ? p.name + ' holds ' + and(p.has) : p.name + ' needs nobody'
    bed.append(leaf)
  })
}

const list = (id, lines) => $(id).replaceChildren(...lines.map(l => make('li', l)))

/** Recipes that haven't become a part yet lie in the soil, like seeds. */
function plant(recipes, parts) {
  const left = recipes.filter(r => !parts.some(p => p.name === r.name))
  const soil = $('soil')
  soil.replaceChildren()
  if (!recipes.length) soil.append(make('p', 'No seeds yet. Write a recipe for every class with @Part, and they’ll lie here.'))
  else if (!left.length) soil.append(make('p', 'Made in this order: ' + and(parts.map(p => p.name)) + '.'))
  else {
    soil.append(make('p', parts.length ? 'These are still seeds:' : 'Seeds, waiting for start():'))
    const seeds = make('ul')
    left.forEach(r => seeds.append(make('li', r.name + (r.needs.length ? ' needs ' + and(r.needs) : ''))))
    soil.append(seeds)
  }
}

async function grow(id) {
  document.querySelectorAll('#apps button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id))
  let recipes = []
  try {
    recipes = await call('GET', '/api/apps/' + id + '/recipes')
    const report = await call('POST', '/api/apps/' + id + '/run')
    draw(report.parts)
    plant(recipes, report.parts)
    list('said', report.said)
    list('afterwards', report.afterwards)
    list('diary', report.diary)
    $('problem').textContent = recipes.length ? report.problem ?? '' : ''
  } catch (e) {
    draw([])
    plant(recipes, [])
    for (const id of ['said', 'afterwards', 'diary']) list(id, [])
    $('problem').textContent = 'Your container threw an exception. The log of the server says which one.'
  }
}

call('GET', '/api/apps').then(apps => {
  $('apps').replaceChildren(...apps.map(app => {
    const button = make('button', app.name)
    button.append(make('span', app.about))
    button.dataset.id = app.id
    button.onclick = () => grow(app.id)
    return button
  }))
  grow(apps[0].id)
})`,
})
