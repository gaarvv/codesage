// The page of the search engine: a dark library, where a question lights up the books it's in.
import { page } from '../../design/page.js'

export default page({
  title: 'Lantern',
  style: String.raw`
:root { --main: #ffc861; --ground: #171a2b; --card: #22263d; --line: #3b4163; --soft: #b3b8d6; }
body { min-height: 100vh; color: #f3f1ea; }
button { color: #1b1a12; }
button.quiet { color: var(--main); }
input, textarea { width: 100%; padding: .7rem .9rem; border: 2px solid var(--line); border-radius: .7rem; background: var(--card); color: inherit; font: inherit; }
header { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
h1 { font: 700 2rem/1 Georgia, serif; color: var(--main); }
#count { color: var(--soft); }
form.ask { display: flex; gap: .6rem; }
form.ask input { font-size: 1.15rem; }
form.ask input:focus { border-color: var(--main); outline: 0; box-shadow: 0 0 2.5rem rgb(255 200 97 / .28); }
#suggestions { display: flex; flex-wrap: wrap; gap: .4rem; min-height: 2.6rem; padding: .5rem 0; }
#suggestions button { padding: .2rem .8rem; border-radius: 1rem; background: var(--card); color: #f3f1ea; font-weight: 500; }
#suggestions b { color: var(--main); }
.shelf { display: flex; align-items: flex-end; gap: 3px; height: 5.5rem; margin: .4rem 0 1.2rem; border-bottom: 5px solid #4a3a28; }
.shelf button { flex: 1; min-width: 0; padding: 0; border-radius: 3px 3px 0 0; background: var(--colour); opacity: .3; transition: opacity .4s, box-shadow .4s, transform .4s; }
.shelf button.lit { opacity: 1; transform: translateY(-6px); box-shadow: 0 0 1.4rem var(--main), inset 0 0 0 2px var(--main); }
.shelf.idle button { opacity: .75; }
#hits { display: grid; gap: .8rem; margin: 0; padding: 0; list-style: none; }
#hits li { padding: .8rem 1rem; border-radius: .8rem; background: var(--card); }
#hits h2 { display: flex; justify-content: space-between; gap: 1rem; margin: 0; font-size: 1.1rem; }
#hits h2 button { padding: 0; background: none; color: var(--main); text-align: left; text-decoration: underline; text-underline-offset: .2em; }
#hits h2 span { flex: none; color: var(--soft); font-size: .9rem; font-weight: 500; }
#hits p { margin: .25rem 0 0; }
mark { padding: 0 .15em; border-radius: .2em; background: var(--main); color: #1b1a12; }
#said { min-height: 1.5rem; margin: 0 0 .8rem; color: var(--soft); }
details { margin-top: 1.2rem; padding: .8rem 1rem; border: 2px solid var(--line); border-radius: .8rem; }
summary { font-weight: 650; cursor: pointer; }
details form, details dl { display: grid; gap: .7rem; margin: .8rem 0 0; }
dt { color: var(--soft); }
dd { margin: 0; overflow-wrap: anywhere; }
dialog { max-width: 34rem; border: 0; border-radius: 1rem; background: #fbf6ea; color: #22201a; font: 1.05rem/1.6 Georgia, serif; }
dialog::backdrop { background: rgb(0 0 0 / .6); }
dialog h2 { margin: 0 0 .5rem; }`,
  body: String.raw`
<main>
  <header>
    <h1>Lantern</h1>
    <span id="count"></span>
  </header>
  <form class="ask" id="ask" role="search">
    <input id="q" type="search" placeholder="Try train, water, or first computer" aria-label="Search the library" autocomplete="off">
    <button>Search</button>
  </form>
  <div id="suggestions" aria-label="Suggestions" role="group"></div>
  <div class="shelf idle" id="shelf" role="group" aria-label="Every page in the library"></div>
  <p id="said" role="status"></p>
  <ol id="hits"></ol>
  <details id="inside">
    <summary>Look inside</summary>
    <dl>
      <dt>Your question, cut into words</dt><dd id="words">Search for something first.</dd>
      <dt>What the index says</dt><dd id="index">Search for something first.</dd>
    </dl>
  </details>
  <details>
    <summary>Put in a page of your own</summary>
    <form id="add">
      <input id="title" placeholder="Title" aria-label="Title" required maxlength="80">
      <textarea id="text" rows="4" placeholder="Your notes from class, a recipe, a song" aria-label="Text" required></textarea>
      <button>Add it to the library</button>
    </form>
  </details>
  <dialog id="book"><h2 id="book-title"></h2><p id="book-text"></p><form method="dialog"><button>Close</button></form></dialog>
</main>`,
  script: String.raw`
const COLOURS = ['#8c4a4a', '#4a6b8c', '#5f7d4e', '#8a6d3b', '#6b5291', '#3f7f7a']
let titles = []
let turn = 0 // An old answer must not appear after a newer one.

const make = (tag, text, more) => Object.assign(document.createElement(tag), { textContent: text }, more)

/** The text, with the searched words marked. */
function marked(text, words) {
  const line = document.createElement('p')
  for (const part of text.split(/([a-z0-9]+)/i)) line.append(words.includes(part.toLowerCase()) ? make('mark', part) : part)
  return line
}

async function open(number) {
  const page = await call('GET', '/api/pages/' + number)
  $('book-title').textContent = page.title
  $('book-text').textContent = page.text
  $('book').showModal()
}

function shelf(hits) {
  const best = hits && hits.length ? hits[0].score : 1
  $('shelf').classList.toggle('idle', !hits)
  $('shelf').replaceChildren(...titles.map((title, i) => {
    const hit = hits && hits.find(h => h.page === i)
    const book = make('button', '', { title, className: hit ? 'lit' : '', onclick: () => open(i) })
    book.setAttribute('aria-label', title)
    book.style.setProperty('--colour', COLOURS[i % COLOURS.length])
    book.style.height = 55 + ((i * 17 + i * i * 5) % 42) + '%'
    if (hit) book.style.opacity = Math.max(.55, hit.score / best)
    return book
  }))
}

async function search(question) {
  const mine = ++turn
  $('suggestions').replaceChildren()
  try {
    const answer = await call('GET', '/api/search?q=' + encodeURIComponent(question))
    if (mine !== turn) return
    const words = answer.words.map(w => w.word)
    $('said').textContent = answer.hits.length === 0 ? 'Nothing found for “' + question + '”.' : answer.hits.length + (answer.hits.length === 1 ? ' page' : ' pages') + ' for “' + question + '”, the best one first.'
    $('hits').replaceChildren(...answer.hits.map(hit => {
      const item = document.createElement('li')
      const head = document.createElement('h2')
      head.append(make('button', hit.title, { type: 'button', onclick: () => open(hit.page) }), make('span', hit.score + (hit.score === 1 ? ' point' : ' points')))
      item.append(head, marked(hit.snippet, words))
      return item
    }))
    $('words').textContent = words.length ? words.join(', ') : 'No words at all'
    $('index').textContent = answer.words.map(w => w.word + ' is on ' + w.pages + (w.pages === 1 ? ' page' : ' pages')).join(', ') || 'Nothing to look up'
    $('count').textContent = answer.pages + ' pages, ' + answer.knows + ' different words'
    shelf(answer.hits)
  } catch (error) { $('said').textContent = error.message }
}

async function suggest() {
  const mine = ++turn
  const start = $('q').value.split(' ').pop()
  const before = $('q').value.slice(0, $('q').value.length - start.length)
  try {
    const words = start ? await call('GET', '/api/suggest?q=' + encodeURIComponent(start)) : []
    if (mine !== turn) return
    $('suggestions').replaceChildren(...words.map(word => {
      const button = make('button', '', { type: 'button', onclick: () => { $('q').value = before + word; search($('q').value); $('q').focus() } })
      button.append(make('b', word.slice(0, start.length)), word.slice(start.length))
      return button
    }))
  } catch (error) { $('said').textContent = error.message }
}

$('ask').onsubmit = event => { event.preventDefault(); if ($('q').value.trim()) search($('q').value.trim()) }
$('q').oninput = suggest
$('add').onsubmit = async event => {
  event.preventDefault()
  try {
    await call('POST', '/api/pages', { title: $('title').value, text: $('text').value })
    const title = $('title').value
    $('add').reset()
    await start()
    $('said').textContent = '“' + title + '” is in the library now. Search for a word in it.'
  } catch (error) { $('said').textContent = error.message }
}

async function start() {
  try {
    titles = await call('GET', '/api/pages')
    shelf(null)
    const { pages, knows } = await call('GET', '/api/search?q=')
    $('count').textContent = pages + ' pages, ' + knows + ' different words'
  } catch (error) { $('said').textContent = error.message }
}
start()`,
})
