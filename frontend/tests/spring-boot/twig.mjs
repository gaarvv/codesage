// Is Twig, the project of module 7, really a Git? Plays the same random history with its solution
// and with the real Git, and compares every hash, log, file, comparison, merge and conflict.
//
//   node tests/spring-boot/twig.mjs [seed] [rounds]     (needs git)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GIVEN, SOLUTION } from '../../src/content/courses/spring/twig/java.js'
import { startApp } from '../../src/engine/spring/app.js'

let seed = Number(process.argv[2] ?? 7)
const rounds = Number(process.argv[3] ?? 60)
const chance = n => { seed = (seed * 48271) % 2147483647; return seed % n }
const one = list => list[chance(list.length)]

const app = startApp([...GIVEN, ...Object.entries(SOLUTION).map(([name, code]) => ({ name, code }))])
const folder = mkdtempSync(join(tmpdir(), 'twig-'))
const stop = (what, real, ours) => { console.log(`✗ ${what}\n  Git:  ${real}\n  Twig: ${ours}`); rmSync(folder, { recursive: true }); process.exit(1) }
const compare = (what, real, ours) => { if (real !== ours) stop(what, real, ours) }
const twig = (method, url, body, ...fine) => {
  const reply = app.request(method, url, body && { body })
  if (reply.status >= 300 && !fine.includes(reply.status)) stop(`${method} ${url} answers ${reply.status}`, '', JSON.stringify(reply.body))
  return reply
}
const git = (args, more = {}) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: folder, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', ...more }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const by = (name, time) => Object.fromEntries(['AUTHOR', 'COMMITTER'].flatMap(who => [[`GIT_${who}_NAME`, name], [`GIT_${who}_EMAIL`, `${name.toLowerCase()}@twig.example`], [`GIT_${who}_DATE`, `${time} +0000`]]))
/** Puts these files into the folder, and nothing else. */
const lay = files => {
  for (const f of readdirSync(folder)) if (f !== '.git') rmSync(join(folder, f))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text)
  git(['add', '-A'])
}
const PEOPLE = ['Ada', 'Bo', 'Cleo']
const WORDS = 'moss fern bark leaf root twig seed pine rain wind'.split(' ')
const line = () => `${one(WORDS)} ${one(WORDS)} ${chance(50)}\n`
const changed = text => {
  const lines = text.split(/(?<=\n)/).filter(Boolean)
  for (let n = chance(3); n >= 0; n--) {
    const at = chance(lines.length + 1)
    lines.splice(at, chance(3) ? 1 : 0, ...(chance(3) ? [line()] : []))
  }
  return lines.join('')
}

const branches = {} // name → { file: text }
const seen = { commits: 0, merges: {} }
let time = 1772000000
const sameHeads = what => compare(`the branches after ${what}`,
  git(['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads']).trim().split('\n').sort().join('\n        '),
  twig('GET', '/api/branches').body.map(b => `${b.name} ${b.head}`).sort().join('\n        '))

function commit(branch, files) {
  const author = one(PEOPLE)
  const message = `Change ${seen.commits}`
  time += 60
  if (twig('POST', '/api/commits', { branch, author, message, files, time }, 409).status === 409) return // Nothing has changed.
  if (seen.commits) git(['checkout', '-q', '-f', branch])
  lay(files)
  git(['commit', '-q', '-m', message], by(author, time))
  branches[branch] = files
  seen.commits++
  sameHeads(`the commit “${message}”`)
}

function merge(into, from) {
  // Where histories have crossed, there are several common ancestors. The real Git merges those first, and Twig doesn't.
  if (git(['merge-base', '--all', into, from]).trim().includes('\n')) return
  time += 60
  git(['checkout', '-q', '-f', into])
  let stuck = []
  try { git(['merge', '-q', '-m', `Merge branch '${from}'`, '-X', 'no-renames', '-X', 'diff-algorithm=minimal', from], by('Ada', time)) } catch { stuck = git(['diff', '--name-only', '--diff-filter=U']).trim().split('\n') }
  const { body } = twig('POST', '/api/merges', { into, from, author: 'Ada', time }, 409)
  compare(`files in conflict after merging ${from} into ${into}`, stuck.join(), Object.keys(body.conflicts).join())
  seen.merges[body.outcome] = (seen.merges[body.outcome] ?? 0) + 1
  if (stuck.length) {
    git(['reset', '-q', '--hard'])
    if (chance(2)) return
    // Somebody decides that the others are right.
    time += 60
    git(['merge', '-q', '--no-commit', '-s', 'ours', from], by('Bo', time))
    lay(branches[from])
    git(['commit', '-q', '--allow-empty', '-m', 'Solved'], by('Bo', time))
    twig('POST', '/api/commits', { branch: into, author: 'Bo', message: 'Solved', files: branches[from], merges: from, time })
  }
  sameHeads(`merging ${from} into ${into}`)
  branches[into] = twig('GET', `/api/commits/${into}/files`).body
}

git(['init', '-q', '-b', 'main'])
commit('main', { 'a.txt': Array.from({ length: 14 }, line).join(''), 'b.txt': 'one\n', 'c.md': 'no line break at the end' })
for (let n = 0; n < rounds; n++) {
  const names = Object.keys(branches)
  const at = one(names)
  const what = chance(10)
  if (what < 6) {
    const files = { ...branches[at] }
    const name = one(Object.keys(files))
    files[name] = changed(files[name])
    if (!chance(6)) files[`new${chance(5)}.txt`] = line()
    if (!chance(9) && Object.keys(files).length > 2) delete files[Object.keys(files).at(-1)]
    commit(at, files)
  } else if (what < 7 && names.length < 5) {
    const name = `side${names.length}`
    twig('POST', '/api/branches', { name, at })
    git(['branch', name, at])
    branches[name] = branches[at]
    sameHeads(`the new branch ${name}`)
  } else {
    const from = one(names)
    if (from !== at) merge(at, from)
  }
}

const EMPTY = '4b825dc642cb6eb9a060e54bf8d69288fbee4904' // what Git calls a folder with nothing in it
for (const name of Object.keys(branches)) {
  const log = []
  for (let page = 0, pages = 1; page < pages; page++) {
    const { body } = twig('GET', `/api/commits/${name}/log?page=${page}&size=20`)
    pages = body.pages
    log.push(...body.commits)
  }
  compare(`the log of ${name}`, git(['log', '--format=%H %an %at %s|%P', name]).trim(), log.map(c => `${c.hash} ${c.author} ${Date.parse(c.madeAt) / 1000} ${c.message}|${c.parents.join(' ')}`).join('\n'))
  for (const c of log.slice(0, 40)) {
    const { body } = twig('GET', `/api/commits/${c.hash.slice(0, 8)}/changes`)
    const count = (f, kind) => f.lines.filter(l => l.kind === kind).length
    compare(`what ${c.hash} has changed`, git(['diff', '--numstat', '--minimal', '--no-renames', c.parents[0] ?? EMPTY, c.hash]).trim(), body.map(f => `${count(f, 'NEW')}\t${count(f, 'GONE')}\t${f.path}`).join('\n'))
  }
  for (const [file, text] of Object.entries(twig('GET', `/api/commits/${name}/files`).body)) compare(`${file} in ${name}`, git(['show', `${name}:${file}`]), text)
}
rmSync(folder, { recursive: true })
console.log(`✓ Twig and Git agree: ${seen.commits} commits, ${Object.keys(branches).length} branches, merges: ${Object.entries(seen.merges).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ') || 'none'}`)
