// What every service that sends or hears events starts with. In Java, that's the setup of
// Spring's own Kafka classes. In JavaScript, it's a small file with two functions.
import { either } from '../../language.js'
import { file } from './parts.js'

const SETUP = `
@Configuration
class KafkaSetup {
  /** Events are JSON. Each listener says itself which record it wants. */
  @Bean
  RecordMessageConverter converter() {
    return new StringJacksonJsonMessageConverter();
  }
}
`

const SETTINGS = `# Where Kafka is
spring.kafka.bootstrap-servers=\${KAFKA:localhost:9092}
# Events are sent as JSON, without the names of our classes
spring.kafka.producer.value-serializer=org.springframework.kafka.support.serializer.JacksonJsonSerializer
spring.kafka.producer.properties.spring.json.add.type.headers=false
# Who listens for the first time hears everything from the beginning
spring.kafka.consumer.auto-offset-reset=earliest
`

const events = service => `
const { Kafka } = require('@confluentinc/kafka-javascript').KafkaJS

const kafka = new Kafka({ kafkaJS: { clientId: '${service}', brokers: [process.env.KAFKA ?? 'localhost:9092'] } })
let producer = null
const consumers = []

/** Tells everybody what has happened. */
async function publish(topic, key, value) {
  if (!producer) {
    producer = kafka.producer()
    await producer.connect()
  }
  await producer.send({ topic, messages: [{ key: String(key), value: JSON.stringify(value) }] })
}

/** Calls \`work(value, key)\` for each event, one after the other. If it throws an error, the event comes again. */
async function listen(groupId, topic, work) {
  // Who listens to a topic that nobody has made yet would hear nothing for minutes. So this makes it first.
  const admin = kafka.admin()
  await admin.connect()
  await admin.createTopics({ topics: [{ topic }] })
  await admin.disconnect()

  // A new topic takes a moment to get round. So this also looks for it every second.
  const consumer = kafka.consumer({ kafkaJS: { groupId, fromBeginning: true }, 'topic.metadata.refresh.interval.ms': 1000 })
  await consumer.connect()
  await consumer.subscribe({ topics: [topic] })
  await consumer.run({ eachMessage: async ({ message }) => work(JSON.parse(message.value.toString()), message.key?.toString()) })
  // Without a goodbye, Kafka waits for this service to come back before it lets another one take over.
  consumers.push(consumer)
  if (consumers.length === 1) process.once('SIGTERM', async () => {
    await Promise.all(consumers.map(c => c.disconnect()))
    process.exit(0)
  })
}

module.exports = { publish, listen }
`

/** The addresses of others, as settings: urls({ menu: 8082 }). The number is the port at home. */
const urls = others => Object.entries(others).map(([name, port]) => `${name}.url=\${${name.toUpperCase()}_URL:http://localhost:${port}}\n`).join('')

/** The files of a service that uses Kafka, for `given`. `others` are the services it asks, and `more` are further settings. */
export const kafkaFiles = (service, others = {}, more = '') => [
  file(`${service}/KafkaSetup.java ${service}/events.js`, SETUP, events(service)),
  either({ name: `${service}/application.properties`, code: `${Object.keys(others).length ? `# Who else is there\n${urls(others)}` : ''}${more}${SETTINGS}` }, undefined),
]
/** The settings of a service that only asks others. */
export const settingsFile = (service, others) => either({ name: `${service}/application.properties`, code: `# Who else is there\n${urls(others)}` }, undefined)
