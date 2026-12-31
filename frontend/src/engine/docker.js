// A small Docker for Dockerfiles that pack a Java app: which layers are built again after a change,
// what ends up in the image, who the app runs as, how much memory it takes, and whether it hears that
// it should stop. tests/docker compares what it says with a real Docker.
import { didYouMean } from './java/values.js'

/** What went wrong, and in which line of the Dockerfile. */
export class DockerError extends Error { constructor(message, line, hint = null) { super(message); Object.assign(this, { line, hint }) } }

const WORDS = ['FROM', 'COPY', 'RUN', 'WORKDIR', 'USER', 'ENV', 'ARG', 'EXPOSE', 'LABEL', 'CMD', 'ENTRYPOINT', 'ADD', 'VOLUME', 'HEALTHCHECK', 'STOPSIGNAL', 'SHELL']
/** The images to start from, as docker images shows them. Alpine is a smaller Linux with a different shell. */
const JAVA = { jre: ['java'], jdk: ['java', 'javac', 'jar'], maven: ['java', 'javac', 'jar', 'mvn'] }
const IMAGES = {
  'eclipse-temurin:21-jre': [462, JAVA.jre], 'eclipse-temurin:21-jre-alpine': [296, JAVA.jre], 'eclipse-temurin:21-jdk': [729, JAVA.jdk], 'eclipse-temurin:21-jdk-alpine': [557, JAVA.jdk], 'eclipse-temurin:21': [729, JAVA.jdk],
  'maven:3.9-eclipse-temurin-21': [814, JAVA.maven], 'maven:3.9-eclipse-temurin-21-alpine': [585, JAVA.maven], 'alpine:3': [13, []], 'ubuntu:24.04': [119, []], 'debian:stable-slim': [117, []],
}
const LIBRARIES = 26 // MB, of the app itself
const LOADED = 110 // MB, in Maven's own folder

/** Reads a Dockerfile into its stages. Each step knows its line. */
export function readDockerfile(text) {
  const rows = text.split('\n')
  const stages = []
  const args = {}
  for (let i = 0; i < rows.length; i++) {
    const line = i + 1
    let row = rows[i].trim()
    if (!row || row.startsWith('#')) continue
    while (row.endsWith('\\') && i + 1 < rows.length) { const next = rows[++i].trim(); if (!next.startsWith('#')) row = `${row.slice(0, -1).trim()} ${next}` }
    const [, first, rest = ''] = /^(\S+)\s*(.*)$/s.exec(row)
    const word = first.toUpperCase()
    if (!WORDS.includes(word)) throw new DockerError(`unknown instruction: ${first}`, line, didYouMean(word, WORDS))
    if (word === 'ARG' && !stages.length) { const [name, value = ''] = rest.split('='); args[name] = value; continue }
    if (word === 'FROM') {
      const [, image, , name] = /^(\S+)(\s+as\s+(\S+))?$/i.exec(rest.replace(/^--platform=\S+\s+/, '').replace(/\$\{?(\w+)\}?/g, (all, n) => args[n] ?? '')) ?? []
      if (!image) throw new DockerError('FROM requires either one or three arguments', line, 'Write FROM image, or FROM image AS name.')
      stages.push({ image, name: name?.toLowerCase(), line, steps: [] })
      continue
    }
    if (!stages.length) throw new DockerError('no build stage in current context', line, 'A Dockerfile begins with FROM: the image to start from.')
    if (!rest) throw new DockerError(`${word} requires at least one argument`, line)
    const flags = {}
    const words = rest.replace(/^(--[\w-]+(=\S+)?\s+)+/, all => { for (const f of all.trim().split(/\s+/)) { const [k, v = true] = f.slice(2).split('='); flags[k] = v } return '' })
    stages.at(-1).steps.push({ word, text: words, flags, line, whole: `${word} ${rest}`, list: listIn(words) })
  }
  if (!stages.length) throw new DockerError('the Dockerfile cannot be empty', 1, 'It begins with FROM: the image to start from.')
  return stages
}
/** ["java", "-jar", "app.jar"] as a list, or null. With ' instead of ", it isn't one, and a shell gets it. */
const listIn = text => { if (!text.startsWith('[')) return null; try { const v = JSON.parse(text); return Array.isArray(v) && v.every(x => typeof x === 'string') ? v : null } catch { return null } }

/** ./src/ and src are the same place. */
const tidy = (at, base = '/') => { const out = []; for (const part of (at.startsWith('/') ? at : `${base}/${at}`).split('/')) if (part === '..') out.pop(); else if (part && part !== '.') out.push(part); return `/${out.join('/')}` }
const inside = (path, folder) => path === folder || path.startsWith(folder === '/' ? '/' : `${folder}/`)
const matches = (path, pattern) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`).test(path)

/** What lies beside the Dockerfile. */
const PROJECT = { 'pom.xml': 0.01, 'src/main/java/App.java': 0.01, 'src/main/resources/application.properties': 0.01, 'src/test/java/AppTest.java': 0.01, 'README.md': 0.01, '.env': 0.01, '.git/history': 4 }

/**
 * @param text the Dockerfile
 * @param project what lies beside it: { path: MB }
 */
export function createDocker(text, { project = PROJECT, jar = 'app', trace = [] } = {}) {
  const versions = Object.fromEntries(Object.keys(project).map(p => [p, 1]))
  const cache = new Map() // the key of a step, to what it made

  function build(note = 'docker build .') {
    const stages = readDockerfile(text)
    const steps = []
    const made = []
    const fail = (message, step, hint) => { throw new DockerError(message, step.line, hint) }
    for (const stage of stages) {
      const before = made.findLast(m => m.name && m.name === stage.image.toLowerCase())
      const known = IMAGES[stage.image]
      if (!before && !known) throw new DockerError(`${stage.image}: failed to resolve source metadata`, stage.line, `${didYouMean(stage.image, Object.keys(IMAGES)) ?? `Here, there are ${Object.keys(IMAGES).slice(0, 6).join(', ')}.`}`)
      const now = before ? { ...before, files: new Map(before.files), users: new Set(before.users), env: { ...before.env }, name: stage.name } : { name: stage.name, base: stage.image, size: known[0], tools: known[1], alpine: /alpine/.test(stage.image), files: new Map(), users: new Set(['root', '0']), user: 'root', env: {}, dir: '/', start: null, words: null, key: stage.image, layers: [] }
      made.push(now)
      for (const step of stage.steps) {
        const work = () => play(step, now, { made, fail })
        const content = step.word === 'COPY' || step.word === 'ADD' ? copied(step, now, { made, fail }).map(([to, f]) => `${to}@${f.key}`).join() : ''
        const key = `${now.key}|${step.whole}|${content}`
        const cached = cache.has(key)
        const { seconds = 0, mb = 0, after } = cache.get(key) ?? work()
        // What a step does to the image is the same each time, so it can be done again without counting.
        if (cached) work()
        cache.set(key, { seconds, mb, after })
        now.key = key
        now.size += mb
        if (mb) now.layers.push({ text: step.whole, mb })
        steps.push({ text: step.whole, line: step.line, stage: stage.name ?? null, cached, seconds: cached ? 0 : seconds, mb })
      }
    }
    const last = made.at(-1)
    const again = steps.filter(s => !s.cached && s.seconds > 0)
    const seconds = Math.round(steps.reduce((sum, s) => sum + s.seconds, 0))
    const image = { steps, seconds, size: Math.round(last.size), holds: at => [...last.files.keys()].some(p => inside(p, tidy(at, last.dir)) || matches(p, tidy(at, last.dir))), finds: name => [...last.files.keys()].some(p => p.split('/').includes(name)), has: tool => last.tools.includes(tool), run: more => run(last, more), again }
    trace.push({ call: note, gave: `${seconds} s, an image of ${image.size} MB` })
    return image
  }

  /** What a COPY takes along: [where it goes, the file]. */
  function copied(step, now, { made, fail }) {
    const words = step.list ?? step.text.split(/\s+/)
    if (words.length < 2) fail(`${step.word} requires at least two arguments, but only one was provided`, step, 'Write what to copy, and where to: COPY pom.xml .')
    const to = words.at(-1)
    const from = step.flags.from
    const other = from && (made.slice(0, -1).findLast(m => m.name === String(from).toLowerCase()) ?? made.slice(0, -1)[from])
    if (from && !other) fail(`${from}: failed to resolve source metadata`, step, `There is no stage called ${from}. A stage gets its name in its first line: FROM image AS ${from}.`)
    const all = other ? [...other.files] : Object.keys(project).map(p => [`/${p}`, { ...(typeof project[p] === 'number' ? { mb: project[p] } : project[p]), key: `${p}#${versions[p]}` }])
    const target = tidy(to, now.dir)
    const out = []
    for (const word of words.slice(0, -1)) {
      const at = tidy(word)
      const single = all.filter(([p]) => p === at || (/\*/.test(at) && matches(p, at)))
      const folder = single.length ? [] : all.filter(([p]) => inside(p, at))
      if (!single.length && !folder.length) fail(`"${at}": not found`, step, other ? `The stage ${from} has ${[...new Set(all.map(([p]) => p).filter(p => !p.startsWith('/root')))].slice(0, 4).join(', ') || 'no files'}.` : `Beside the Dockerfile there are ${[...new Set(Object.keys(project).map(p => p.split('/')[0]).filter(p => !p.startsWith('.')))].join(', ')}.`)
      const many = /\/$|^\.$/.test(to) || words.length > 2 || single.length > 1 || now.files.size && [...now.files.keys()].some(p => p !== target && inside(p, target))
      for (const [p, f] of single) out.push([many ? tidy(p.split('/').at(-1), target) : target, f])
      // Of a folder, Docker copies what's in it, and not the folder itself.
      for (const [p, f] of folder) out.push([tidy(p.slice(at === '/' ? 1 : at.length + 1), target), f])
    }
    return out
  }

  /** What one step does to the image. */
  function play(step, now, tools) {
    const { word, text: said } = step
    const { fail } = tools
    if (word === 'WORKDIR') { now.dir = tidy(filled(said, now), now.dir); return {} }
    if (word === 'USER') { now.user = said.split(':')[0]; return {} }
    if (word === 'ENV' || word === 'ARG') {
      const pairs = [...said.matchAll(/(\w+)=("[^"]*"|\S*)/g)]
      if (pairs.length) for (const [, k, v] of pairs) now.env[k] = v.replace(/^"|"$/g, '')
      else if (word === 'ENV') { const [k, ...v] = said.split(/\s+/); now.env[k] = v.join(' ') }
      return {}
    }
    if (word === 'CMD') { now.words = step; return {} }
    if (word === 'ENTRYPOINT') { now.start = step; now.words = null; return {} }
    if (word === 'COPY' || word === 'ADD') {
      const list = copied(step, now, tools)
      for (const [to, f] of list) now.files.set(to, f)
      return { seconds: 0.2, mb: list.reduce((sum, [, f]) => sum + f.mb, 0) }
    }
    if (word !== 'RUN') return {}
    let seconds = 0
    let mb = 0
    for (const one of (step.list ? [step.list.join(' ')] : said.split(/&&|;/)).map(c => c.trim()).filter(Boolean)) {
      const [s, m] = command(one, now, (message, hint) => fail(message, step, hint), step)
      seconds += s
      mb += m
    }
    return { seconds, mb }
  }
  const filled = (text, now) => text.replace(/\$\{?(\w+)\}?/g, (all, n) => now.env[n] ?? '')

  /** One command of a RUN: how long it takes, and how much it adds. */
  function command(one, now, fail) {
    const words = one.split(/\s+/)
    const [name] = words
    const here = at => tidy(filled(at, now), now.dir)
    const broken = (code, hint) => fail(`process "/bin/sh -c ${one}" did not complete successfully: exit code: ${code}`, hint)
    const missing = hint => broken(127, hint)
    if (now.user !== 'root' && /^(useradd|adduser|groupadd|addgroup|apt-get|apk)$/.test(name)) broken(1, `Only root may do that. Put it above USER ${now.user}.`)
    if (/^(\.\/)?mvnw?$/.test(name)) {
      if (name !== 'mvn') missing('There is no mvnw beside the Dockerfile. Use mvn, from an image that has it.')
      if (!now.tools.includes('mvn')) missing(`mvn: not found. There is no Maven in ${now.base}. Build in a stage that starts FROM maven:3.9-eclipse-temurin-21.`)
      const [pom, sources] = [now.files.get(here('pom.xml')), [...now.files].filter(([p]) => inside(p, here('src')))]
      if (!pom) broken(1, `Maven finds no pom.xml in ${now.dir}. Copy it there first.`)
      const libraries = '/root/.m2/libraries'
      let [seconds, mb] = [0, 0]
      if (!now.files.has(libraries)) { now.files.set(libraries, { mb: LOADED, key: pom.key }); seconds += 95; mb += LOADED }
      if (/\b(package|verify|install)\b/.test(one)) {
        if (!sources.some(([p]) => inside(p, here('src/main')))) broken(1, `Maven finds nothing in ${here('src')}, so there is no app in the jar. COPY src . only copies what is in it. Write COPY src src.`)
        seconds += /skipTests|maven\.test\.skip/.test(one) ? 9 : 24
        const key = [pom, ...sources.map(([, f]) => f)].map(f => f.key).join('+')
        now.files.set(here(`target/${jar}.jar`), { mb: LIBRARIES, key, jar: 'whole', pom: pom.key })
        mb += LIBRARIES
      }
      return [seconds, mb]
    }
    if (name === 'java' && /-Djarmode=tools/.test(one)) {
      const [, source] = /-jar\s+(\S+)/.exec(one) ?? []
      const file = source && ([...now.files].find(([p]) => p === here(source) || matches(p, here(source)))?.[1])
      if (!file) broken(1, `There is no ${source ?? 'jar'} in ${now.dir}.`)
      if (!/\bextract\b/.test(one)) return [1, 0]
      const own = source.split('/').at(-1).replace('*', jar)
      const to = here(/--destination\s+(\S+)/.exec(one)?.[1] ?? own.replace(/\.jar$/, ''))
      const [lib, app] = /--layers\b/.test(one) ? [`${to}/dependencies/lib`, `${to}/application`] : [`${to}/lib`, to]
      now.files.set(`${lib}/libraries`, { mb: LIBRARIES, key: `lib:${file.pom}` })
      now.files.set(`${app}/${own}`, { mb: 0.01, key: file.key, jar: 'thin' })
      return [1, LIBRARIES]
    }
    if (/^(useradd|groupadd)$/.test(name) && now.alpine) missing(`${name}: not found. On Alpine, it’s adduser -S beacon.`)
    if (/^(useradd|adduser)$/.test(name)) { now.users.add(words.at(-1)); if (words.length > 2) words.slice(1).filter(w => !w.startsWith('-')).forEach(w => now.users.add(w)); return [0.4, 0] }
    if (/^(groupadd|addgroup)$/.test(name)) return [0.4, 0]
    if (name === 'rm') { for (const w of words.slice(1).filter(w => !w.startsWith('-'))) for (const p of [...now.files.keys()]) if (inside(p, here(w)) || matches(p, here(w))) now.files.delete(p); return [0.2, 0] } // What was in a layer stays in it, so the image gets no smaller.
    if (name === 'apt-get' && now.alpine) missing('apt-get: not found. On Alpine, it’s apk add.')
    if (name === 'apk' && !now.alpine) missing('apk: not found. On this Linux, it’s apt-get install.')
    if (name === 'apt-get' || name === 'apk') return [12, 30]
    if (/^(java|javac|jar)$/.test(name)) { if (!now.tools.includes(name)) missing(`${name}: not found. ${now.base} has no ${name}.`); return [1, 0] }
    if (/^(mkdir|chown|chmod|echo|touch|cp|mv|ls|cd|true|set|export|ln|cat)$/.test(name)) return [0.2, 0]
    return missing(`${name}: not found`)
  }

  // ---- A container ----
  /** Starts the image. `memory` is how much it may take, in MB. */
  function run(image, { memory = 512 } = {}) {
    const step = image.start ?? image.words
    const note = `docker run -m ${memory}m harbour`
    const refuse = (message, hint) => { trace.push({ call: note, gave: message }); throw new DockerError(message, step?.line, hint) }
    if (!step) refuse('no command specified', 'End with an ENTRYPOINT: what to start.')
    if (!image.users.has(image.user) && !/^\d+$/.test(image.user)) refuse(`unable to find user ${image.user}: no matching entries in passwd file`, `Create ${image.user} first: RUN useradd --system ${image.user}.`)
    const more = image.start && image.words ? image.words.list ?? ['/bin/sh', '-c', image.words.text] : []
    const list = step.list ? [...step.list, ...more] : null
    const viaShell = !list || /^(\/bin\/)?(ba)?sh$/.test(list[0])
    const line = filled(list ? (viaShell ? list.slice(list.indexOf('-c') + 1).join(' ') : list.join(' ')) : step.text, viaShell ? image : { env: {} })
    if (!list && step.text.startsWith('[')) refuse(`/bin/sh: ${step.text.split(' ')[0].replace(/['"]/g, '')}: not found`, 'The list only counts with double quotes: ["java", "-jar", "app.jar"].')
    const own = line.replace(/^.*(&&|;)\s*/, '').trim()
    const program = own.replace(/^exec\s+/, '')
    if (!/^(\S*\/)?java\b/.test(program)) refuse(`${program.split(' ')[0]}: not found`, 'Start the app with java -jar.')
    if (!image.tools.includes('java')) refuse('java: not found', `There is no Java in ${image.base}.`)
    const [, source] = /-jar\s+(\S+)/.exec(program) ?? []
    const at = source && tidy(source, image.dir)
    const file = at && image.files.get(at)
    if (!file?.jar) refuse(`Error: Unable to access jarfile ${source ?? ''}`.trim(), `In ${image.dir}, there is ${[...image.files.keys()].filter(p => p.endsWith('.jar')).join(', ') || 'no jar'}.`)
    if (file.jar === 'thin' && ![...image.files.keys()].some(p => p.startsWith(`${at.replace(/\/[^/]*$/, '')}/lib/`))) refuse('NoClassDefFoundError: org/springframework/boot/SpringApplication', 'The jar is only the app now. Its libraries belong into the folder lib beside it.')
    const options = `${image.env.JAVA_TOOL_OPTIONS ?? ''} ${image.env.JDK_JAVA_OPTIONS ?? ''} ${program}`
    const [, share] = /-XX:MaxRAMPercentage=([\d.]+)/.exec(options) ?? []
    const [, fixed, unit] = /-Xmx(\d+)([mg])/i.exec(options) ?? []
    const heap = fixed ? fixed * (/g/i.test(unit) ? 1024 : 1) : Math.floor(memory * (share ?? 25) / 100)
    // The shell of Alpine steps aside for a single command. The other one stays, and keeps the signal to itself.
    const hears = !viaShell || /^exec\s/.test(own) || (image.alpine && own === line.trim())
    trace.push({ call: note, gave: `runs as ${image.user === '0' ? 'root' : image.user}, with a heap of ${heap} MB` })
    return {
      user: image.user === '0' ? 'root' : image.user, heap, memory, first: hears ? 'java' : 'sh',
      /** docker stop asks nicely, and after ten seconds it doesn't ask any more. */
      stop: () => { const end = hears ? { seconds: 0.3, code: 143, finished: true } : { seconds: 10, code: 137, finished: false }; trace.push({ call: 'docker stop harbour', gave: hears ? '0.3 s, and the last requests get their answer' : '10 s, then the app is killed in the middle of its work' }); return end },
    }
  }

  return {
    build: () => build(),
    /** Changes a file beside the Dockerfile, and builds again. */
    change(path) {
      if (!(path in versions)) throw new Error(`There is no ${path}`)
      versions[path]++
      return build(`docker build . after a change in ${path}`)
    },
  }
}
