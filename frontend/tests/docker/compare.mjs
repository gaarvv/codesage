// Compares the small Docker of the lessons (src/engine/docker.js) with a real one: npm run check:docker
// It needs Docker and Java. The Java app in here only waits, and says goodbye when it's asked to stop.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createDocker, DockerError } from '../../src/engine/docker.js'

const folder = fileURLToPath(new URL('./target/', import.meta.url))
const JRE = 'FROM eclipse-temurin:21-jre\n'
const ALPINE = 'FROM eclipse-temurin:21-jre-alpine\n'
const EXEC = 'ENTRYPOINT ["java", "-jar", "app.jar"]'

const RUNS = {
  'started directly': `${JRE}WORKDIR /app\nCOPY app.jar .\n${EXEC}`,
  'started by a shell': `${JRE}WORKDIR /app\nCOPY app.jar .\nCMD java -jar app.jar`,
  'started by a shell that steps aside': `${JRE}COPY app.jar .\nCMD exec java -jar app.jar`,
  'started by a shell, after something else': `${JRE}COPY app.jar .\nCMD echo hello && java -jar app.jar`,
  'started by a shell in a list': `${JRE}COPY app.jar .\nENTRYPOINT ["sh", "-c", "java -jar app.jar"]`,
  'started by a shell in a list that steps aside': `${JRE}COPY app.jar .\nENTRYPOINT ["sh", "-c", "exec java -jar app.jar"]`,
  'started by the shell of Alpine': `${ALPINE}COPY app.jar .\nCMD java -jar app.jar`,
  'somebody of its own': `${JRE}WORKDIR /app\nRUN useradd --system beacon\nCOPY app.jar .\nUSER beacon\n${EXEC}`,
  'somebody of its own, on Alpine': `${ALPINE}WORKDIR /app\nRUN adduser -S beacon\nCOPY app.jar .\nUSER beacon\n${EXEC}`,
  'more memory': `${JRE}COPY app.jar .\nENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]`,
  'memory from the environment': `${JRE}ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=50"\nCOPY app.jar .\n${EXEC}`,
  'a fixed heap': `${JRE}COPY app.jar .\nENTRYPOINT ["java", "-Xmx200m", "-jar", "app.jar"]`,
  'a command with its options apart': `${JRE}COPY app.jar .\nENTRYPOINT ["java", "-jar"]\nCMD ["app.jar"]`,
  'in two stages': `${JRE.trim()} AS first\nWORKDIR /first\nCOPY app.jar sources/ ./\nRUN mkdir out && mv app.jar x.jar && cp x.jar app.jar\n\n${JRE}WORKDIR /app\nCOPY --from=first /first/app.jar .\n${EXEC}`,
  'a folder into a folder': `${JRE}WORKDIR /app\nCOPY . .\n${EXEC}`,
}
const REFUSED = {
  'nobody by that name': `${JRE}COPY app.jar .\nUSER beacon\n${EXEC}`,
  'no such jar': `${JRE}WORKDIR /app\nCOPY app.jar /other/\n${EXEC}`,
  'a list with the wrong quotes': `${JRE}COPY app.jar .\nCMD ['java', '-jar', 'app.jar']`,
}
const BROKEN = {
  'no Maven': `${JRE}RUN mvn package`, 'no such file': `${JRE}COPY nothing.txt .`, 'no such word': `${JRE}COPPY app.jar .`, 'no such stage': `${JRE}COPY --from=built app.jar .`,
  'useradd on Alpine': `${ALPINE}RUN useradd beacon`, 'too few words': `${JRE}COPY app.jar`, 'no FROM': 'COPY app.jar .',
}
const CACHED = {
  'the usual order': ['sources/a.txt', `${JRE}WORKDIR /app\nCOPY app.jar .\nRUN mkdir one\nCOPY sources sources\nRUN mkdir two`],
  'everything at once': ['sources/a.txt', `${JRE}WORKDIR /app\nCOPY . .\nRUN mkdir one`],
  'nothing that matters': ['notes.txt', `${JRE}WORKDIR /app\nCOPY app.jar .\nRUN mkdir one`],
  'only what changed goes on to the next stage': ['sources/a.txt', `${JRE.trim()} AS first\nWORKDIR /first\nCOPY app.jar .\nCOPY sources sources\nRUN mkdir one\n\n${JRE}WORKDIR /app\nCOPY --from=first /first/app.jar .\nCOPY --from=first /first/sources/a.txt .\nRUN mkdir two`],
}

const project = { 'app.jar': { mb: 0.01, jar: 'whole' }, 'sources/a.txt': 0.01, 'notes.txt': 0.01 }
rmSync(folder, { recursive: true, force: true })
mkdirSync(`${folder}context/sources`, { recursive: true })
writeFileSync(`${folder}Main.java`, `import java.lang.management.ManagementFactory;
public class Main { public static void main(String[] args) throws Exception {
  Runtime.getRuntime().addShutdownHook(new Thread(() -> System.out.println("goodbye")));
  var vm = ManagementFactory.getPlatformMXBean(com.sun.management.HotSpotDiagnosticMXBean.class);
  System.out.println("ready " + System.getProperty("user.name") + " " + Long.parseLong(vm.getVMOption("MaxHeapSize").getValue()) / 1024 / 1024);
  Thread.sleep(60_000);
} }
`)
execFileSync('javac', ['Main.java'], { cwd: folder, stdio: 'ignore' })
execFileSync('jar', ['--create', '--file', 'context/app.jar', '--main-class', 'Main', ...['Main.class']], { cwd: folder, stdio: 'ignore' })
const change = name => writeFileSync(`${folder}context/${name}`, `${Math.random()}`)
change('sources/a.txt')
change('notes.txt')

const docker = (...args) => { const r = spawnSync('docker', args, { cwd: `${folder}context`, encoding: 'utf8' }); return { code: r.status, out: `${r.stdout}${r.stderr}`.trim() } }
const wait = ms => new Promise(go => setTimeout(go, ms))
let id = 0
const build = (text, ...more) => { const name = `codesage-check:${++id}`; writeFileSync(`${folder}Dockerfile`, text); return { name, ...docker('build', '--progress=plain', '-f', `${folder}Dockerfile`, '-t', name, ...more, '.') } }

let bad = 0
let count = 0
const report = (what, real, ours) => { count++; if (JSON.stringify(real) !== JSON.stringify(ours)) { bad++; console.log(`✗ ${what}\n    real: ${JSON.stringify(real)}\n    ours: ${JSON.stringify(ours)}`) } }
const refusal = work => { try { work(); return null } catch (e) { if (!(e instanceof DockerError)) throw e; return e.message } }
const mine = text => createDocker(text, { project })

if (docker('info').code) { console.log('There is no Docker here.'); process.exit(1) }
await Promise.all(Object.entries(RUNS).map(async ([what, text]) => {
  const { name, code, out } = build(text)
  if (code) { report(what, out.slice(-300), 'built'); return }
  const container = docker('run', '-d', '-m', '512m', name).out
  let said = ''
  for (let i = 0; i < 60 && !said.includes('ready'); i++) { await wait(250); said = docker('logs', container).out }
  const [, user, heap] = /ready (\S+) (\d+)/.exec(said) ?? []
  const began = Date.now()
  docker('stop', container)
  const real = { user, heap: Number(heap), code: Number(docker('inspect', '-f', '{{.State.ExitCode}}', container).out), quick: Date.now() - began < 6000, goodbye: docker('logs', container).out.includes('goodbye') }
  docker('rm', container)
  const ours = mine(text).build().run()
  const end = ours.stop()
  report(what, real, { user: ours.user, heap: ours.heap, code: end.code, quick: end.seconds < 6, goodbye: end.finished })
}))
for (const [what, text] of Object.entries(REFUSED)) {
  const { name } = build(text)
  const { out } = docker('run', '--rm', name)
  const said = refusal(() => mine(text).build().run())
  report(what, said && out.includes(said.replace(/^(\/bin\/sh): (\S+): /, '$2: ')) ? said : out, said)
}
for (const [what, text] of Object.entries(BROKEN)) {
  const { code, out } = build(text)
  const said = refusal(() => mine(text).build())
  report(what, code && said && out.includes(said) ? said : out.split('\n').at(-1), said)
}
for (const [what, [file, text]] of Object.entries(CACHED)) {
  build(text)
  change(file)
  const { out } = build(text)
  const numbers = new Map([...out.matchAll(/^#(\d+) \[(?:\S+ )?\s*\d+\/\d+\] (.*)$/gm)].map(m => [m[1], m[2]]))
  const real = [...numbers].filter(([n, step]) => !step.startsWith('FROM') && new RegExp(`^#${n} CACHED$`, 'm').test(out)).map(([, step]) => step).sort()
  const own = mine(text)
  own.build()
  report(what, real, own.change(file).steps.filter(s => s.cached).map(s => s.text).sort())
}
for (let i = 1; i <= id; i++) docker('rmi', '-f', `codesage-check:${i}`)
console.log(bad ? `${bad} of ${count} checks differ.` : `All ${count} checks agree with real Docker.`)
process.exit(bad ? 1 : 0)
