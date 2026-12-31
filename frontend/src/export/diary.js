// The diary of a course: one repository for all of it. It holds the answers from the module tests,
// each with tests of its own, what every module was about, and the errors that were solved on the way.
import { bare } from '../engine/sources.js'
import { chapters } from '../game/errors.js'
import { code } from './readme.js'
import { APPLICATION, declared, dependencies, FOR_PROFILE, hasMain, javaFile, PARENT } from './spring.js'

const plainText = text => text.replace(/’/g, '\'').replace(/[“”]/g, '"')
const words = text => plainText(text).replace(/'/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean)
const squashed = text => words(text).join('').toLowerCase()
const Capital = w => w[0].toUpperCase() + w.slice(1)
/** "Late fee" as the name of a class: LateFee. */
const className = text => words(text).map(Capital).join('')
/** "7 days is free" as the name of a method. Java wants a letter first. */
const methodName = text => { const [first, ...rest] = words(text).slice(0, 9); return [/^\d/.test(first) ? `with${first}` : first.toLowerCase(), ...rest.map(Capital)].join('') }
const quoted = text => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`
export const folderOf = m => `module-${m.number}-${words(m.name).join('-').toLowerCase()}`

// ---- Tests, made from what happened when the answer was checked ----
const isWhole = v => v !== null && typeof v === 'object'
/**
 * Only what's the same every time. `again` is what a second try gave back: a hash or an id by chance is another one there.
 * `today` stands for dates that are only right on the day the diary is made.
 */
function lasting(v, again, today) {
  if (Array.isArray(v)) return v.map((x, i) => lasting(x, again?.[i], today)).filter(x => x !== undefined)
  if (isWhole(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'timestamp' ? undefined : lasting(x, again?.[k], today)]).filter(([, x]) => x !== undefined))
  return v === again && !(typeof v === 'string' && v.includes(today)) ? v : undefined
}
/** Text blocks take care of the quotes. A backslash still needs a second one. */
const block = (text, pad) => `"""\n${text.replace(/\\/g, '\\\\').split('\n').map(l => `${pad}${l}`).join('\n')}\n${pad}"""`
const pretty = v => JSON.stringify(v, null, 2)
/** The same, with 5.0 instead of 5 wherever Java has a double. */
function asJava(v, doubles = []) {
  const all = structuredClone(v)
  for (const path of doubles) {
    const last = path.at(-1)
    const inside = path.slice(0, -1).reduce((x, key) => x?.[key], all)
    if (Number.isInteger(inside?.[last])) inside[last] = `double ${inside[last]}.0`
  }
  return pretty(all).replace(/"double (-?\d+\.0)"/g, '$1')
}

/** A single value, as Java writes it, and its type. */
const javaOf = v => (typeof v === 'string' ? ['String', quoted(v)] : typeof v === 'boolean' ? ['Boolean', v] : !Number.isInteger(v) ? ['Double', v] : Math.abs(v) < 2 ** 31 ? ['Integer', v] : ['Long', `${v}L`])

const VERBS = { GET: 'get', POST: 'post', PUT: 'put', PATCH: 'patch', DELETE: 'delete' }
function step({ wait, method, url, body, headers = {}, status, reply: said, quoted: inQuotes, doubles }, again, today) {
  if (wait) return `    Thread.sleep(${wait + 100});`
  const reply = lasting(said, again?.reply, today)
  // An address with a % in it is ready to be sent. Others are still tidied up on the way.
  const address = /[%{}"]/.test(url) ? `URI.create("http://localhost:" + port + ${quoted(url)})` : quoted(url)
  // A text goes as it is, without a line break at its end: a signature may depend on each letter.
  const kind = Object.entries(headers).find(([k]) => /^content-type$/i.test(k))?.[1]
  const sent = body === undefined ? [] : [`.contentType(${!kind || kind === 'application/json' ? 'MediaType.APPLICATION_JSON' : `MediaType.parseMediaType(${quoted(/^text\/[^;]+$/.test(kind) ? `${kind};charset=UTF-8` : kind)})`})`, `.body(${typeof body === 'string' ? quoted(body) : block(pretty(body), '            ')})`]
  const lines = [
    ...Object.entries(headers).filter(([k]) => !/^content-type$/i.test(k)).map(([k, v]) => `.header(${quoted(k)}, ${quoted(String(v))})`),
    ...sent, '.exchange()', `.expectStatus().isEqualTo(${status})`,
  ]
  // What Spring itself says in an error differs from version to version, so there only the status counts.
  const own = status < 400 || (isWhole(said) && !('path' in said && 'timestamp' in said))
  const [type, value] = doubles?.length && !isWhole(reply) ? ['Double', `${reply}.0`] : javaOf(reply)
  if (own && reply !== undefined && reply !== '') lines.push(isWhole(reply) ? `.expectBody().json(${block(asJava(reply, doubles), '            ')})` : `.expectBody(${type}.class).isEqualTo(${inQuotes ? quoted(JSON.stringify(reply)) : value})`)
  return `    client.${VERBS[method]}().uri(${address})\n${lines.map(l => `        ${l}`).join('\n')};`
}

/** What a check did, as a JUnit test. Only requests can be told: whatever else a check looks at stays on CodeSage. */
const asked = t => (t?.trace ?? []).filter(x => !x.start) // How the app was started stands above the class.
const isTold = t => t.ok && asked(t).some(x => x.url) && asked(t).every(x => (x.wait ? x.wait <= 5000 : VERBS[x.method] && x.status !== undefined && x.reply !== null))

function testFile({ task, tests, again, name, given, today }) {
  const told = tests.filter(isTold)
  if (!told.length) return null
  const changes = told.some(t => asked(t).some(x => x.wait || x.method !== 'GET'))
  const linesOf = list => list.flatMap(g => g.code.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')))
  const texts = given.filter(g => g.name.endsWith('.properties'))
  const settings = linesOf(texts.filter(g => !FOR_PROFILE.test(g.name)))
  /** What comes on top where a check starts the app with a profile. */
  const ofProfiles = own => String(own['spring.profiles.active'] ?? '').split(',').flatMap(p => linesOf(texts.filter(g => FOR_PROFILE.exec(g.name)?.[1] === p.trim())))
  const used = new Set()
  const unique = wanted => { let n = wanted; for (let i = 2; used.has(n); i++) n = `${wanted}${i}`; used.add(n); return n }
  const settingsOf = t => (task.tests ?? []).find(x => x.name === t.name)?.settings
  const usual = told.filter(t => !settingsOf(t))
  const special = told.filter(settingsOf)
  const method = t => `  @Test\n  @DisplayName(${quoted(plainText(t.name))})\n  void ${unique(methodName(t.name))}()${asked(t).some(s => s.wait) ? ' throws InterruptedException' : ''} {\n${asked(t).map((s, i) => step(s, asked(again.find(x => x.name === t.name))[i], today)).join('\n')}\n  }`
  const start = list => `@SpringBootTest(${['webEnvironment = WebEnvironment.RANDOM_PORT', list.length > 0 && `properties = {${list.map(quoted).join(', ')}}`].filter(Boolean).join(', ')})`
  const body = (type, list, own) => `${start(own)}
${changes ? '// Every test starts with an app of its own, because they change what it remembers.\n@DirtiesContext(classMode = ClassMode.BEFORE_EACH_TEST_METHOD)\n' : ''}class ${type} {

  @LocalServerPort
  private int port;

  private RestTestClient client;

  @BeforeEach
  void connect() {
    client = RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
  }

${list.map(method).join('\n\n')}
}
`
  return [
    ...(usual.length ? [{ name: `${name}Test`, code: `/** Checks the answer to “${task.name}”, from the outside. */\n${body(`${name}Test`, usual, settings)}` }] : []),
    // A setting belongs to a whole class of tests.
    ...special.map((t, i) => ({ name: `${name}Settings${i + 1}Test`, code: body(`${name}Settings${i + 1}Test`, [t], [...settings, ...ofProfiles(settingsOf(t)), ...Object.entries(settingsOf(t)).map(([k, v]) => `${k}=${v}`)]) })),
  ]
}

// ---- The files ----
const PROJECT = (parent, own) => `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
${parent}
${own}
</project>
`
const rootPom = (repo, folders) => PROJECT(PARENT, `
  <groupId>com.example</groupId>
  <artifactId>${repo}</artifactId>
  <version>1.0.0</version>
  <packaging>pom</packaging>

  <properties>
    <java.version>21</java.version>
  </properties>

  <modules>
${folders.map(f => `    <module>${f}</module>`).join('\n')}
  </modules>`)
const modulePom = (repo, folder, written) => PROJECT(`  <parent>
    <groupId>com.example</groupId>
    <artifactId>${repo}</artifactId>
    <version>1.0.0</version>
  </parent>
`, `  <artifactId>${folder}</artifactId>

  <dependencies>
${dependencies(written)}
  </dependencies>`)

const NO_SECURITY = 'spring.autoconfigure.exclude=org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration,org.springframework.boot.security.autoconfigure.web.servlet.SecurityFilterAutoConfiguration,org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration'
const secured = text => /\bHttpSecurity\b|\bSecurityFilterChain\b/.test(text)

/** The files of one answer: a small app in a package of its own. */
function answerFiles({ task, code: text, tests, again }, { folder, today, guarded }) {
  const home = squashed(task.name)
  const name = className(task.name)
  const types = declared(text)
  const main = task.file ?? `${/^\s*public\s+(?:\w+\s+)*?(?:class|interface|record|enum)\s+(\w+)/m.exec(bare(text))?.[1] ?? types[0] ?? name}.java`
  const given = task.given ?? []
  const all = [...given.filter(g => g.name.endsWith('.java')), { name: main, code: text }]
  const own = new Set(all.flatMap(f => declared(f.code)))
  const settings = guarded && !secured(all.map(f => f.code).join('\n')) ? [{ name: 'x.properties', code: NO_SECURITY }] : []
  const out = {}
  const put = (f, isTest) => { out[`${folder}/src/${isTest ? 'test' : 'main'}/java/${home}/${f.name.split('/').pop().replace(/(\.java)?$/, '.java')}`] = javaFile(`${f.name.replace(/\.java$/, '')}.java`, f.code, own, home) }
  for (const f of all) put(f, /@Test\b/.test(bare(f.code)))
  if (!own.has('Application') && !all.some(f => hasMain(f.code))) out[`${folder}/src/main/java/${home}/Application.java`] = APPLICATION(home)
  for (const f of testFile({ task, tests, again, name, given: [...given, ...settings], today }) ?? []) put(f, true)
  return { files: out, home }
}

const about = (m, { course, progress, answers, repo, link }) => {
  const done = m.levels.filter(l => progress.done[l.id])
  const { seen = [], best } = progress.tests[m.test.id] ?? {}
  const questions = course.get(m.test.id).questions.filter(q => seen.includes(q.id))
  const project = m.own && progress.builds[m.build.id] && m.project
  return `${[
    `# ${m.name}`, m.about,
    ...(best === undefined ? [] : [`Module test: **${best} of 100**.`]),
    ...(project ? ['## What I built', `**${project.name}**${repo ? ` (${link(repo)})` : ''}: ${project.about}`] : []),
    ...(done.length ? ['## What I learned', done.map(l => `- **${l.name}.** ${course.get(l.id).takeaway}`).join('\n')] : []),
    ...(answers.length ? ['## What I wrote in the test', answers.map(a => `- [${a.task.name}](src/main/java/${squashed(a.task.name)}): ${a.task.task}`).join('\n')] : []),
    ...(questions.length ? ['## Questions I’ve met', questions.map(q => `**${q.question}**\n${q.code ? `\n${code(q.code, 'java')}\n` : ''}\n${q.options[0]}\n\n${q.why}`).join('\n\n---\n\n')] : []),
  ].join('\n\n')}\n`
}

const errorBook = list => `${['# My error book', 'Every error in here was in the log of a broken server that I repaired. I look here first when I see one again.',
  ...list.flatMap(c => [`## ${c.stop.title}`, ...c.errors.flatMap(e => [`### ${e.name}`, code(e.says, 'text'), `**What it means:** ${e.means}`, `**What to do:** ${e.fix}`])])].join('\n\n')}\n`

/**
 * @param answers  what the learner wrote in module tests: `[{ task, code, tests, again }]`. `tests` is how the checks went, with their traces, and `again` is a second try
 * @param projects where the learner's own projects are on GitHub, by module: `{ 'spring-m1': 'ada/lantern' }`
 * @returns `{ path: text }`
 */
export function diaryProject({ line, course, progress, answers, projects = {}, site, today = new Date().toISOString().slice(0, 10) }) {
  const { name, about: what, repo } = line.diary
  const link = r => `[${r}](https://github.com/${r})`
  const mine = m => answers.filter(a => a.task.module === m.id)
  const begun = line.modules.filter(m => mine(m).length || progress.tests[m.test.id] || progress.builds[m.build.id] || m.levels.some(l => progress.done[l.id]))
  const solved = chapters(line, course, progress).filter(c => c.solved)
  const out = {}
  const coded = []
  for (const m of begun) {
    const folder = folderOf(m)
    const list = mine(m)
    out[`${folder}/README.md`] = about(m, { course, progress, answers: list, repo: projects[m.id], link })
    if (!list.length) continue
    const guarded = list.some(a => secured(a.code + (a.task.given ?? []).map(g => g.code).join('\n')))
    const files = Object.assign({}, ...list.map(a => answerFiles(a, { folder, today, guarded }).files))
    Object.assign(out, files, { [`${folder}/pom.xml`]: modulePom(repo, folder, Object.values(files).join('\n')) })
    coded.push(folder)
  }
  if (solved.length) out['ERRORS.md'] = errorBook(solved)
  const cell = v => v ?? '–'
  return {
    'README.md': `${[
      `# ${name}`, what,
      '## Where I am', `| Module | Build | Test | What I made |\n| --- | --- | --- | --- |\n${line.modules.map(m => { const at = projects[m.id]; const built = progress.builds[m.build.id]; return `| ${begun.includes(m) ? `[${m.number}. ${m.name}](${folderOf(m)})` : `${m.number}. ${m.name}`} | ${cell(built?.best)} | ${cell(progress.tests[m.test.id]?.best)} | ${!built || !m.own ? '' : at ? `${m.project.name}: ${link(at)}` : m.project.name} |` }).join('\n')}`,
      '## What’s in here',
      [`Every module has a folder with what I learned${coded.length ? ', and with the code I wrote in its test' : ''}.`, coded.length && 'Each answer is a small app in a package of its own, with tests that ask it over HTTP.', solved.length && `[My error book](ERRORS.md) explains the ${solved.reduce((n, c) => n + c.errors.length, 0)} errors I’ve repaired or learned to read.`].filter(Boolean).join(' '),
      ...(coded.length ? ['## Run the tests', 'You need Java 21 and [Maven](https://maven.apache.org).', code('mvn test')] : []),
      '## About', `I’m learning on [CodeSage](${site}). This diary grows with every module.`,
    ].join('\n\n')}\n`,
    ...(coded.length && { '.gitignore': 'target/\n.idea/\n.vscode/\n', 'pom.xml': rootPom(repo, coded) }),
    ...out,
  }
}
