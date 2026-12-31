// Turns a project of several services into a folder for each, and one file that starts them all.
import { bare } from '../engine/sources.js'
import { FOR_TESTS, routes as nodeRoutes, VERSIONS } from './node.js'
import { code, readme } from './readme.js'
import { routes as springRoutes, springFiles } from './spring.js'

const NODE_IMAGE = `# Everything this service needs, in one box
FROM node:24-slim
WORKDIR /app
COPY package.json .
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
USER node
CMD ["node", "app.js"]
`
const JAVA_IMAGE = `# First, a box with Maven that builds the program
FROM maven:3-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src src
RUN mvn -B -ntp -DskipTests package

# Then a smaller one that only runs it
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
USER 1000
CMD ["java", "-jar", "app.jar"]
`
const KAFKA = `  # Keeps every event, so that nobody misses one
  kafka:
    image: apache/kafka:4.4.0
    environment:
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: broker,controller
      KAFKA_LISTENERS: PLAINTEXT://:9092,CONTROLLER://:9093
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka:9092
      KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT
      KAFKA_CONTROLLER_QUORUM_VOTERS: 1@localhost:9093
      KAFKA_NUM_PARTITIONS: 3
      # There's only one Kafka here. A real one has at least three, and a copy of everything on each.
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1
      KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: 0
      KAFKA_LOG_DIRS: /var/lib/kafka/data
      # Kafka usually throws away what's older than a week. Here, everything stays.
      KAFKA_LOG_RETENTION_MS: -1
    volumes:
      - events:/var/lib/kafka/data
    healthcheck:
      test: ["CMD", "/opt/kafka/bin/kafka-topics.sh", "--bootstrap-server", "localhost:9092", "--list"]
      interval: 5s
      timeout: 10s
      retries: 20
`
const DATABASE = `  # One Postgres, with a database for each service. Nobody looks into another one's
  database:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: postgres
    volumes:
      - data:/var/lib/postgresql/data
      - ./databases.sql:/docker-entrypoint-initdb.d/databases.sql:ro
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "localhost", "-U", "postgres"]
      interval: 2s
      retries: 30
`

/** The text behind a name such as PLACED, if that's what somebody used for a topic. */
const topicsIn = (text, look) => [...text.matchAll(look)].map(([, said, name]) => said ?? new RegExp(`\\b${name}\\s*=\\s*["']([\\w.-]+)["']`).exec(text)?.[1]).filter(Boolean)
const TOPIC = String.raw`(?:["']([\w.-]+)["']|([A-Z][A-Z_]*)\b)`
const SAYS = new RegExp(String.raw`\b(?:publish|\w*[kK]afka\w*\.send)\(\s*${TOPIC}`, 'g')
const HEARS = new RegExp(String.raw`(?:\blisten\(\s*["'][^"']*["']\s*,|\btopics\s*=\s*\{?)\s*${TOPIC}`, 'g')

const settingOf = name => name.toUpperCase().replaceAll('-', '_')
/** What a service needs from the outside, read from its code. */
function needsOf(files, names) {
  const text = Object.entries(files).filter(([f]) => !/\.test\.js$|Tests?\.java$/.test(f)).map(([f, t]) => (/\.(js|java)$/.test(f) ? bare(t) : t)).join('\n')
  return {
    asks: names.filter(n => new RegExp(`\\b${settingOf(n)}_URL\\b`).test(text)),
    kafka: /process\.env\.KAFKA\b|\$\{KAFKA:/.test(text),
    stores: /process\.env\.DATABASE_URL\b|@Entity\b/.test(text),
    secrets: [...new Set(text.match(/\b[A-Z]+_SECRET\b/g))],
    says: [...new Set(topicsIn(text, SAYS))], hears: [...new Set(topicsIn(text, HEARS))],
  }
}

/** @param copy with several copies of one folder: the name of this one, and its own settings */
const inCompose = (name, { asks, kafka, stores, secrets }, java, ports, copy) => {
  const settings = [
    copy && `SELF_NAME: ${copy.name}`,
    ...Object.entries(copy?.settings ?? {}).map(([n, value]) => `${n}: "${value}"`),
    ...asks.map(n => `${settingOf(n)}_URL: http://${n}:${ports[n]}`),
    kafka && 'KAFKA: kafka:9092',
    ...secrets.map(s => `${s}: \${${s}:-only-for-trying-out}`),
    ...(!stores ? [] : java
      ? [`SPRING_DATASOURCE_URL: jdbc:postgresql://database:5432/${name}`, 'SPRING_DATASOURCE_USERNAME: postgres', 'SPRING_DATASOURCE_PASSWORD: postgres', 'SPRING_JPA_HIBERNATE_DDL_AUTO: update']
      : [`DATABASE_URL: postgres://postgres:postgres@database:5432/${name}`]),
  ].filter(Boolean)
  const waits = [stores && 'database', kafka && 'kafka'].filter(Boolean)
  return [
    `  ${copy?.name ?? name}:`, `    build: ${name}`,
    // Without this, Node.js doesn't hear that it should stop, and Docker waits for ten seconds.
    !java && '    init: true',
    ports[name] === 8080 && '    ports:\n      - "127.0.0.1:8080:8080"',
    settings.length && `    environment:\n${settings.map(s => `      ${s}`).join('\n')}`,
    waits.length && `    depends_on:\n${waits.map(w => `      ${w}:\n        condition: service_healthy`).join('\n')}`,
  ].filter(Boolean).join('\n')
}

function nodeService(files, { repo }, name) {
  const text = Object.entries(files).filter(([f]) => f.endsWith('.js')).map(([, t]) => bare(t)).join('\n')
  const uses = list => Object.fromEntries(Object.entries(list).filter(([n]) => text.includes(`require('${n}')`) || text.includes(`require("${n}")`)))
  const forTests = uses(FOR_TESTS)
  return {
    'package.json': `${JSON.stringify({
      name: `${repo}-${name}`, version: '1.0.0', private: true, type: 'commonjs', main: 'app.js',
      engines: { node: '>=22.9' }, scripts: { start: 'node app.js', test: 'node --test' },
      dependencies: uses(VERSIONS), ...(Object.keys(forTests).length && { devDependencies: forTests }),
    }, null, 2)}\n`,
    ...files,
  }
}

/** Who asks whom, and who hears what from whom. */
const drawing = (names, needs, front, finds = {}) => ['flowchart LR', `  you([You]) --> ${front}`,
  ...names.flatMap(n => [...needs[n].asks, ...(finds[n] ?? [])].map(other => `  ${n} --> ${other}`)),
  ...names.flatMap(n => needs[n].says.flatMap(topic => names.filter(o => needs[o].hears.includes(topic)).map(o => `  ${n} -. ${topic} .-> ${o}`))),
].join('\n')

/**
 * @param build `services` are its names, and `ports` where each of them listens. The one at 8080 has the page.
 *              `copies` are folders that run several times: { folder: { name: settings } }
 *              `finds` says who else asks whom, without an address in the settings: { asker: [names] }
 * @param more  what the README says at the end
 */
export function servicesProject({ files, given, build, project, stage, site, page, home, more = [] }) {
  const java = (build.language ?? (build.kind === 'spring' && 'java')) === 'java'
  const all = { ...Object.fromEntries(given.map(g => [g.name, g.code])), ...files }
  const names = Object.keys(build.ports).filter(n => Object.keys(all).some(f => f.startsWith(`${n}/`)))
  const parts = Object.fromEntries(names.map(n => [n, Object.fromEntries(Object.entries(all).filter(([f]) => f.startsWith(`${n}/`)).map(([f, t]) => [f.slice(n.length + 1), t]))]))
  const needs = Object.fromEntries(names.map(n => [n, needsOf(parts[n], names)]))
  const copiesOf = n => Object.entries(build.copies?.[n] ?? {}).map(([name, settings]) => ({ name, settings }))
  const stores = names.filter(n => needs[n].stores)
  const events = names.some(n => needs[n].kafka)
  const out = {}
  for (const name of names) {
    const front = build.ports[name] === 8080 && page
    const settings = parts[name]['application.properties'] ?? ''
    const inside = java
      ? springFiles({ all: { ...parts[name], 'application.properties': `server.port=\${PORT:${build.ports[name]}}\n${settings}` }, project: { repo: `${project.repo}-${name}`, about: `${name}, a service of ${project.name}` }, page: front, home, service: true }).files
      : { ...nodeService(parts[name], project, name), ...(front && { 'public/index.html': page }) }
    const scripts = Object.fromEntries(Object.entries(parts[name]).filter(([f]) => f.endsWith('.sh')))
    Object.assign(out, Object.fromEntries(Object.entries({ ...scripts, Dockerfile: java ? JAVA_IMAGE : NODE_IMAGE, '.dockerignore': java ? 'target/\n' : 'node_modules/\n', ...inside }).map(([f, t]) => [`${name}/${f}`, t])))
  }
  const answers = n => (java ? springRoutes : nodeRoutes)(parts[n]).map(r => `\`${r.verb} ${r.path}\``).join(', ')
  const last = names.at(-1)
  const [away, tested] = [build.services.findLast(n => needs[n]?.hears.length) ?? copiesOf(last)[0]?.name ?? last, names.filter(n => Object.keys(out).some(f => f.startsWith(`${n}/`) && /Test\.java$|\.test\.js$/.test(f)))]
  const topic = names.flatMap(n => needs[n].says)[0]
  const secrets = [...new Set(names.flatMap(n => needs[n].secrets))]
  return {
    'README.md': readme({
      project, stage, site,
      run: [
        'You need [Docker](https://docs.docker.com/get-docker/). It gets everything else by itself. The first start takes a few minutes.',
        code('docker compose up --build'),
        'Then open http://localhost:8080 in your browser. Each service needs a few seconds until it’s there.',
        '### Switch one off', `They don’t all have to be there. Stop one, use the page, and start it again:`, code(`docker compose stop ${away}`), code(`docker compose start ${away}`),
        ...(topic ? ['### Listen in', `This shows every event in \`${topic}\`, from the beginning:`, code(`docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic ${topic} --from-beginning`)] : []),
        ...secrets.flatMap(s => ['### Before you show it to anybody', `\`${s}\` is only there for trying out, and everybody can read it here. Put one of your own into a file with the name \`.env\`. Git leaves that file out.`, code(`echo "${s}=$(openssl rand -hex 32)" >> .env`)]),
        ...given.filter(g => g.readme).flatMap(g => [`### ${g.readme[0]}`, g.readme[1], code(`sh ${g.name}`)]),
        '### Clean up', stores.length || events ? 'This stops everything. With `-v`, it also deletes the data:' : 'This stops everything:', code('docker compose down'),
      ],
      test: tested.map(n => `(cd ${n} && ${java ? 'mvn test' : 'npm install && npm test'})`).join('\n'),
      more: [
        '## How it fits together', 'A line is a question that waits for an answer. A dotted line is an event: whoever sends it doesn’t wait for anybody.', code(drawing(names, needs, names.find(n => build.ports[n] === 8080), build.finds), 'mermaid'),
        `| Service | What it answers | Its data |\n| --- | --- | --- |\n${names.map(n => `| \`${n}\`${copiesOf(n).length ? `, which runs as ${copiesOf(n).map(c => `\`${c.name}\``).join(', ')}` : ''} | ${answers(n) || 'passes everything on'} | ${needs[n].stores ? `the database \`${n}\`` : 'none'} |`).join('\n')}`,
        ...more,
      ],
    }),
    '.gitignore': java ? 'target/\n.env\n.idea/\n.vscode/\n' : 'node_modules/\n.env\n',
    'compose.yaml': `# Starts everything: docker compose up --build\nservices:\n${[...names.flatMap(n => (copiesOf(n).length ? copiesOf(n) : [undefined]).map(copy => inCompose(n, needs[n], java, build.ports, copy))), stores.length && DATABASE.trimEnd(), events && KAFKA.trimEnd()].filter(Boolean).join('\n\n')}\n${stores.length || events ? `\nvolumes:\n${[stores.length && '  data:', events && '  events:'].filter(Boolean).join('\n')}\n` : ''}`,
    ...(stores.length && { 'databases.sql': `-- Postgres runs this once, when it starts for the first time.\n${stores.map(n => `CREATE DATABASE ${n};\n`).join('')}` }),
    ...out,
  }
}
