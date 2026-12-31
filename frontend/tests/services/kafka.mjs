// A real Kafka in a temporary folder, for the checks that compare with it.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort } from '../redis/real.mjs'

const HOME = process.env.KAFKA_HOME
const wait = ms => new Promise(done => { setTimeout(done, ms) })

/** Mostly JSON. But a text that isn't can come along as well, and an event without any value. */
const read = value => { if (value === null) return null; try { return JSON.parse(value.toString()) } catch { return value.toString() } }

/** @param require  finds kafkajs, which looks after the topics from outside. The services themselves use other clients. */
export async function startKafka(require = createRequire(import.meta.url)) {
  if (!HOME || !existsSync(join(HOME, 'bin/kafka-server-start.sh'))) throw new Error('Download Kafka from kafka.apache.org, unpack it, and say where it is: KAFKA_HOME=/path/to/kafka npm run check:services')
  const { AssignerProtocol, Kafka, logLevel } = require('kafkajs')
  const data = mkdtempSync(join(tmpdir(), 'codesage-kafka-'))
  const [port, own] = [await freePort(), await freePort()]
  const settings = join(data, 'server.properties')
  writeFileSync(settings, Object.entries({
    'process.roles': 'broker,controller', 'node.id': 1, 'controller.quorum.voters': `1@localhost:${own}`, listeners: `PLAINTEXT://localhost:${port},CONTROLLER://localhost:${own}`,
    'advertised.listeners': `PLAINTEXT://localhost:${port}`, 'controller.listener.names': 'CONTROLLER', 'log.dirs': join(data, 'data'), 'num.partitions': 3, 'offsets.topic.num.partitions': 1,
    'offsets.topic.replication.factor': 1, 'transaction.state.log.replication.factor': 1, 'transaction.state.log.min.isr': 1, 'group.initial.rebalance.delay.ms': 0, 'group.min.session.timeout.ms': 500,
  }).map(([k, v]) => `${k}=${v}`).join('\n'))
  const env = { ...process.env, LOG_DIR: join(data, 'logs'), KAFKA_HEAP_OPTS: '-Xmx384m' }
  const made = spawnSync(join(HOME, 'bin/kafka-storage.sh'), ['format', '-t', 'MkU3OEVBNTcwNTJENDM2Qg', '-c', settings], { env, encoding: 'utf8' })
  if (made.status !== 0) throw new Error(made.stderr || made.stdout)
  const begin = () => spawn(join(HOME, 'bin/kafka-server-start.sh'), [settings], { env, stdio: 'ignore' })
  let server = begin()
  const end = () => { server.kill('SIGKILL'); rmSync(data, { recursive: true, force: true }) }
  process.on('exit', end)

  const kafka = new Kafka({ clientId: 'check', brokers: [`localhost:${port}`], logLevel: logLevel.NOTHING, retry: { retries: 40, initialRetryTime: 200, maxRetryTime: 400 } })
  const admin = kafka.admin()
  await admin.connect()
  const producer = kafka.producer()
  await producer.connect()
  // The part of Kafka that looks after the groups is only loaded when the first one is asked for. Until then, it refuses.
  const ready = async () => { for (let i = 0; ; i++) { try { await admin.describeGroups(['reader']); break } catch (e) { if (i > 100) throw e; await wait(150) } } }
  await ready()
  let off = false

  const topics = async () => (await admin.listTopics()).filter(t => !t.startsWith('__'))
  /** Every group with somebody in it, and how many events it hasn't dealt with yet. */
  async function behind(wanted) {
    const ids = (await admin.listGroups()).groups.map(g => g.groupId).filter(id => id !== 'reader')
    const { groups } = ids.length ? await admin.describeGroups(ids) : { groups: [] }
    let count = 0
    let ready = true
    const ends = Object.fromEntries(await Promise.all((await topics()).map(async t => [t, await admin.fetchTopicOffsets(t)])))
    for (const g of groups) {
      if (g.state === 'Empty' || g.state === 'Dead') continue
      if (g.state !== 'Stable') { ready = false; continue }
      for (const { topic, partitions } of await admin.fetchOffsets({ groupId: g.groupId, topics: Object.keys(ends) })) for (const { partition, offset } of partitions) {
        const last = Number(ends[topic].find(e => e.partition === partition)?.offset ?? 0)
        if (Number(offset) >= 0 || listens(g, topic)) count += last - Math.max(0, Number(offset))
      }
    }
    return { count, ready: ready && groups.filter(g => g.state === 'Stable').length >= wanted }
  }
  /** Whether a group has asked for this topic. Its members say so in what they send when they join. */
  const listens = (g, topic) => g.members.some(m => AssignerProtocol.MemberMetadata.decode(m.memberMetadata)?.topics.includes(topic))

  return {
    port, admin, producer, topics, stop: async () => { await producer.disconnect(); await admin.disconnect(); end() },
    /** Pulls the plug. What was said until then is still there when it's back. */
    async down() { if (off) return; off = true; const gone = new Promise(done => { server.once('exit', done) }); server.kill('SIGKILL'); await gone },
    async up() { if (!off) return; server = begin(); await ready(); off = false },
    create: list => admin.createTopics({ topics: list.map(topic => ({ topic, numPartitions: 3 })) }),
    /** Waits until everybody has heard everything, or until nobody gets any further. @param wanted how many groups there should be: a service joins a moment after it starts */
    async settle(wanted = 0, patience = 8000) {
      const until = Date.now() + patience
      for (let quiet = 0, last = -1; Date.now() < until && quiet < 2; await wait(120)) {
        const { count, ready } = await behind(wanted)
        quiet = ready && count === 0 && last === 0 ? quiet + 1 : 0
        last = ready ? count : -1
      }
    },
    async send(topic, key, value, headers) { await producer.send({ topic, messages: [{ key, value, headers }] }) },
    /** What was said in a topic, the oldest first. */
    async read(topic) {
      if (!(await topics()).includes(topic)) return []
      const size = (await admin.fetchTopicOffsets(topic)).reduce((n, p) => n + Number(p.offset) - Number(p.low), 0)
      if (!size) return []
      const out = []
      const consumer = kafka.consumer({ groupId: 'reader' })
      await consumer.connect()
      await consumer.subscribe({ topics: [topic], fromBeginning: true })
      await new Promise(done => { consumer.run({ autoCommit: false, eachMessage: async ({ partition, message }) => { out.push({ partition, message }); if (out.length >= size) done() } }) })
      await consumer.disconnect()
      return out.sort((a, b) => a.message.timestamp - b.message.timestamp).map(({ partition, message: m }) => ({ key: m.key?.toString() ?? null, value: read(m.value), headers: Object.fromEntries(Object.entries(m.headers).map(([k, v]) => [k, v.toString()])), partition }))
    },
    /** Goes back by so many events, in every partition. Nobody of the group may be there. */
    async back(groupId, topic, count) {
      const [{ partitions }] = await admin.fetchOffsets({ groupId, topics: [topic] })
      await admin.setOffsets({ groupId, topic, partitions: partitions.map(p => ({ partition: p.partition, offset: String(Math.max(0, Number(p.offset) - count)) })) })
    },
    async groups(topic) { const ids = (await admin.listGroups()).groups.map(g => g.groupId).filter(id => id !== 'reader'); return (await admin.describeGroups(ids)).groups.map(g => ({ id: g.groupId, empty: g.state === 'Empty', hears: listens(g, topic) })) },
    /** Nothing is left of the last check. All services have to be off. */
    async fresh() {
      await this.up()
      // A group whose service was killed only ends when its session does.
      for (let i = 0; i < 100; i++) {
        const { groups } = await admin.listGroups()
        if (!groups.length || await admin.deleteGroups(groups.map(g => g.groupId)).then(() => true, () => false)) break
        await wait(50)
      }
      const old = await topics()
      if (old.length) await admin.deleteTopics({ topics: old })
      while ((await topics()).length) await wait(50)
    },
  }
}
