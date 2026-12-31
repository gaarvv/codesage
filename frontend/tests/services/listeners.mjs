// Programs that tell others through Kafka, and hear from them. The same events go to a real Kafka with the real
// Spring behind it, and to ours. What everybody hears, and how often, must be the same.
import { compared, program } from './clients.mjs'

/** The usual settings: events are JSON, and whoever listens says which record they want. */
const SETTINGS = `spring.kafka.bootstrap-servers=\${KAFKA:localhost:9092}
spring.kafka.producer.value-serializer=org.springframework.kafka.support.serializer.JacksonJsonSerializer
spring.kafka.producer.properties.spring.json.add.type.headers=false
spring.kafka.consumer.auto-offset-reset=earliest
`
const PLAIN = '@Configuration class Setup { @Bean RecordMessageConverter converter() { return new StringJacksonJsonMessageConverter(); } }\n'
/** The same, but what is a text already isn't turned into JSON once more. That's what happens to a dead letter otherwise. */
const SETUP = `@Configuration class Setup { @Bean RecordMessageConverter converter() { return new StringJacksonJsonMessageConverter(); }
  @Bean DefaultKafkaProducerFactoryCustomizer texts() { return f -> ((DefaultKafkaProducerFactory<Object, Object>) f).setValueSerializer(new DelegatingByTypeSerializer(Map.of(String.class, new StringSerializer(), byte[].class, new ByteArraySerializer(), Object.class, new JacksonJsonSerializer<>()), true)); } }
`
/** Whoever hears something writes it down here. */
const SEEN = `record Loaf(String kind, int grams) { }
@Component class Notes { private final List<Object> all = new CopyOnWriteArrayList<>(); void add(Object... words) { List<String> w = new ArrayList<>(); for (Object o : words) w.add(String.valueOf(o)); all.add(String.join(" ", w)); } List<Object> all() { return all; } }
@RestController class Seen { private final Notes notes; Seen(Notes notes) { this.notes = notes; } @GetMapping("/seen") Object seen() { return notes.all(); } @GetMapping("/sorted") Object sorted() { return notes.all().stream().map(String::valueOf).sorted().toList(); } }
`
const kafka = (name, code, requests, more = {}) => ({ ...program(name, `${more.setup ?? SETUP}${SEEN}${code}`, requests, { ...more, settings: `${more.whole ?? SETTINGS}${more.settings ?? ''}` }), topics: more.topics ?? ['loaves'] })

const get = (...paths) => paths.map(p => ['GET', p])
const tell = (topic, ...pairs) => pairs.map(([key, value, headers]) => ['TELL', topic, [key, value, headers]])
const HEARD = [['SETTLE'], ...get('/seen')]
const rye = grams => ({ kind: 'rye', grams })

export const PROGRAMS = [
  kafka('telling, in every way', `
@RestController class Front { private final KafkaTemplate<String, Object> kafka; Front(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; }
  String where(SendResult<String, Object> r) { return r.getRecordMetadata().topic() + "-" + r.getRecordMetadata().partition() + "@" + r.getRecordMetadata().offset() + " " + r.getProducerRecord().key() + " " + r.getProducerRecord().value(); }
  @GetMapping("/key") Object key() { return where(kafka.send("loaves", "k1", new Loaf("rye", 500)).join()); }
  @GetMapping("/part") Object part() { return where(kafka.send("loaves", 2, "k1", new Loaf("rye", 750)).join()); }
  @GetMapping("/text") Object text() { return where(kafka.send("loaves", "k1", "just text").join()); }
  @GetMapping("/number") Object number() { return where(kafka.send("loaves", "k1", 7).join()); }
  @GetMapping("/list") Object list() { return where(kafka.send("loaves", "k1", List.of(1, 2)).join()); }
  @GetMapping("/null") Object none() { return where(kafka.send("loaves", "k1", null).join()); }
  @GetMapping("/record") Object record() { ProducerRecord<String, Object> r = new ProducerRecord<>("loaves", "k1", new Loaf("oat", 1)); r.headers().add("by", "Ida".getBytes()); return where(kafka.send(r).join()); }
  @GetMapping("/message") Object message() { return where(kafka.send(MessageBuilder.withPayload(new Loaf("spelt", 2)).setHeader(KafkaHeaders.TOPIC, "loaves").setHeader(KafkaHeaders.KEY, "k1").setHeader("by", "Bo").build()).join()); }
  @GetMapping("/when") Object when() { List<String> said = new CopyOnWriteArrayList<>(); kafka.send("loaves", "k1", new Loaf("rye", 3)).whenComplete((r, e) -> said.add(e == null ? where(r) : "" + e)).join(); return said; }
  @GetMapping("/parts") Object parts() { return List.of(kafka.partitionsFor("loaves").size(), kafka.partitionsFor("many").size()); }
}
@Configuration class Topics { @Bean NewTopic many() { return TopicBuilder.name("many").partitions(6).build(); } @Bean NewTopic one() { return TopicBuilder.name("one").partitions(1).build(); } }`,
  [...get('/key', '/part', '/text', '/number', '/list', '/null', '/record', '/message', '/when', '/parts'), ['EVENTS', 'loaves']]),

  kafka('which partition a key belongs to', `
@RestController class Front { private final KafkaTemplate<String, Object> kafka; Front(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; }
  @GetMapping("/all") Object all() { Map<String, Object> out = new LinkedHashMap<>(); for (String key : List.of("a", "ab", "abc", "abcd", "abcde", "NL7", "order-1", "order-2", "order-17", "ö", "Zürich", "東京", "😀", "", " ", "a longer key with many words in it", "0", "42", "4711")) out.put(key, List.of(send("three", key), send("seven", key), send("one", key))); return out; }
  int send(String topic, String key) { return kafka.send(topic, key, "x").join().getRecordMetadata().partition(); }
  @GetMapping("/none") Object none() { Set<Integer> seen = new TreeSet<>(); for (int i = 0; i < 200; i++) seen.add(kafka.send("three", "x").join().getRecordMetadata().partition()); return seen.size(); } }
@Configuration class Topics { @Bean NewTopic three() { return TopicBuilder.name("three").partitions(3).build(); } @Bean NewTopic seven() { return TopicBuilder.name("seven").partitions(7).build(); } @Bean NewTopic one() { return TopicBuilder.name("one").partitions(1).build(); } }`,
  get('/all', '/none')),

  kafka('what a listener can ask for', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "loaf") void loaf(Loaf loaf) { notes.add("loaf", loaf); }
  @KafkaListener(topics = "loaves", groupId = "text") void text(String text) { notes.add("text", text); }
  @KafkaListener(topics = "loaves", groupId = "map") void map(Map<String, Object> map) { notes.add("map", map.get("kind"), map.get("grams")); }
  @KafkaListener(topics = "loaves", groupId = "record") void record(ConsumerRecord<String, String> r) { var by = r.headers().lastHeader("by"); notes.add("record", r.topic(), r.partition(), r.offset(), r.key(), r.value(), by == null ? "nobody" : new String(by.value())); }
  @KafkaListener(topics = "loaves", groupId = "headers") void headers(@Payload Loaf loaf, @Header(KafkaHeaders.RECEIVED_KEY) String key, @Header(KafkaHeaders.RECEIVED_PARTITION) int partition, @Header(KafkaHeaders.OFFSET) long offset, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic, @Header(name = "by", required = false) String by, @Header(KafkaHeaders.RECEIVED_TIMESTAMP) long at, @Header(KafkaHeaders.GROUP_ID) String group) { notes.add("headers", loaf.kind(), key, partition, offset, topic, by, at > 1_000_000, group); }
}`,
  [...tell('loaves', ['k1', rye(1)], ['k1', { kind: 'oat', grams: 2, extra: 'yes' }, { by: 'Ida' }], ['k1', { kind: 'half' }]), ['SETTLE'], ...get('/sorted')]),

  kafka('two groups, and two who share', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, @Header(KafkaHeaders.RECEIVED_KEY) String key) { notes.add("shop", key, loaf.grams()); }
  @KafkaListener(topics = "loaves", groupId = "bill") void bill(Loaf loaf, @Header(KafkaHeaders.RECEIVED_KEY) String key) { notes.add("bill", key, loaf.grams()); }
  @KafkaListener(topics = {"loaves", "rolls"}, groupId = "both") void both(Loaf loaf, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) { notes.add("both", topic, loaf.grams()); }
}`,
  [...tell('loaves', ['a', rye(1)], ['b', rye(2)], ['c', rye(3)], ['a', rye(4)]), ...tell('rolls', ['a', rye(5)]), ['SETTLE'], ...get('/sorted')], { topics: ['loaves', 'rolls'] }),

  kafka('one that fails, with nobody looking after it', `
@Component class Ears { private final Notes notes; private int tries; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { tries++; if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); notes.add(loaf.grams(), "after", tries); tries = 0; } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(13)], ['a', rye(2)]), ...HEARD]),

  kafka('one that works at the third try', `
@Component class Ears { private final Notes notes; private int tries; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, @Header(KafkaHeaders.OFFSET) long offset) { notes.add("try", loaf.grams(), offset); if (loaf.grams() == 13 && ++tries < 3) throw new IllegalStateException("Thirteen"); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(13)], ['a', rye(2)]), ...HEARD]),

  kafka('what doesn’t fit', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add(loaf); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', '{"kind":'], ['a', 'hello'], ['a', { kind: 'rye', grams: 'many' }], ['a', [1, 2]], ['a', 'null'], ['a', rye(2)]), ...HEARD]),

  kafka('dead letters', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) { DefaultErrorHandler e = new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(200, 2)); e.addNotRetryableExceptions(IllegalArgumentException.class); return e; } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add("try", loaf.grams()); if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); if (loaf.grams() < 0) throw new IllegalArgumentException("Less than nothing"); }
  @KafkaListener(topics = "loaves-dlt", groupId = "nurse") void nurse(ConsumerRecord<String, String> r, @Header(KafkaHeaders.DLT_ORIGINAL_TOPIC) String topic, @Header(KafkaHeaders.DLT_EXCEPTION_FQCN) String type, @Header(name = KafkaHeaders.DLT_EXCEPTION_CAUSE_FQCN, required = false) String cause, @Header(KafkaHeaders.DLT_EXCEPTION_MESSAGE) String message, @Header(KafkaHeaders.DLT_ORIGINAL_CONSUMER_GROUP) String group, @Header(KafkaHeaders.RECEIVED_KEY) String key) { notes.add("dead", r.value(), topic, type, cause, message, group, key); } }`,
  [...tell('loaves', ['a', rye(1), { by: 'Ida' }], ['a', rye(13), { by: 'Bo' }], ['a', rye(-1)], ['a', 'hello'], ['a', rye(2)]), ['SETTLE'], ['SETTLE'], ...get('/sorted'), ['EVENTS', 'loaves-dlt']], { topics: ['loaves', 'loaves-dlt'] }),

  kafka('what a dead letter says', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) { return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(0, 0)); } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { throw new IllegalStateException("No " + loaf.grams()); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n1") void n1(ConsumerRecord<String, String> r, @Header(KafkaHeaders.DLT_ORIGINAL_TOPIC) String v) { notes.add("topic", v); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n2") void n2(ConsumerRecord<String, String> r, @Header(KafkaHeaders.DLT_EXCEPTION_FQCN) String v) { notes.add("type", v); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n3") void n3(ConsumerRecord<String, String> r, @Header(name = KafkaHeaders.DLT_EXCEPTION_CAUSE_FQCN, required = false) String v) { notes.add("cause", v); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n4") void n4(ConsumerRecord<String, String> r, @Header(KafkaHeaders.DLT_EXCEPTION_MESSAGE) String v) { notes.add("message", v); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n5") void n5(ConsumerRecord<String, String> r, @Header(KafkaHeaders.DLT_ORIGINAL_CONSUMER_GROUP) String v) { notes.add("group", v); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n6") void n6(ConsumerRecord<String, String> r, @Header(KafkaHeaders.RECEIVED_KEY) String v) { notes.add("key", v, r.value()); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n7") void n7(ConsumerRecord<String, String> r) { List<String> names = new ArrayList<>(); r.headers().forEach(h -> names.add(h.key())); notes.add("all", names.stream().sorted().toList()); }
  @KafkaListener(topics = "loaves-dlt", groupId = "n8") void n8(ConsumerRecord<String, String> r, @Headers Map<String, Object> all) { notes.add("map", all.keySet().stream().filter(k -> k.startsWith("kafka_dlt")).sorted().toList(), all.get("by") instanceof byte[]); }
}`,
  [...tell('loaves', ['a', rye(1), { by: 'Ida' }], ['a', 'hello']), ['SETTLE'], ['SETTLE'], ...get('/sorted')], { topics: ['loaves', 'loaves-dlt'] }),

  kafka('dead letters, the offset and the partition', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) { return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(0, 0)); } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { throw new IllegalStateException("No " + loaf.grams()); }
  @KafkaListener(topics = "loaves-dlt", groupId = "nurse") void nurse(Loaf loaf, @Header(KafkaHeaders.DLT_ORIGINAL_PARTITION) int partition, @Header(KafkaHeaders.DLT_ORIGINAL_OFFSET) long offset, @Header(KafkaHeaders.RECEIVED_PARTITION) int here) { notes.add(loaf.grams(), partition, offset, here == partition); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(2)]), ['SETTLE'], ['SETTLE'], ...HEARD], { topics: ['loaves', 'loaves-dlt'] }),

  kafka('the others wait while one is tried again', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors() { return new DefaultErrorHandler((r, e) -> { }, new FixedBackOff(300, 2)); } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, @Header(KafkaHeaders.RECEIVED_KEY) String key) { notes.add(key, loaf.grams()); if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); } }`,
  [...tell('loaves', ['a', rye(13)], ['a', rye(1)], ['a', rye(2)]), ...HEARD]),

  kafka('a topic of its own for each try', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @RetryableTopic(attempts = "3", backOff = @BackOff(delay = 1200, multiplier = 1.5)) @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) { notes.add(topic, loaf.grams()); if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); }
  @DltHandler void dead(Loaf loaf, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic, @Header(KafkaHeaders.ORIGINAL_TOPIC) String first, @Header(KafkaHeaders.EXCEPTION_MESSAGE) String message) { notes.add("dead", topic, loaf.grams(), first, message); } }`,
  [...tell('loaves', ['a', rye(13)], ['a', rye(1)], ['a', rye(2)]), ['SETTLE'], ['WAIT', 1500], ['SETTLE'], ...HEARD, ['EVENTS', 'loaves-retry-1200'], ['EVENTS', 'loaves-retry-1800'], ['EVENTS', 'loaves-retry'], ['EVENTS', 'loaves-retry-0'], ['EVENTS', 'loaves-dlt']]),

  kafka('a text that is turned into JSON once more', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) { return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(0, 0)); } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { throw new IllegalStateException("No " + loaf.grams()); }
  @KafkaListener(topics = "loaves-dlt", groupId = "nurse") void nurse(Loaf loaf) { notes.add("fits", loaf); }
  @KafkaListener(topics = "loaves-dlt", groupId = "text") void text(String text) { notes.add("text", text); } }`,
  [...tell('loaves', ['a', rye(1)]), ['SETTLE'], ['SETTLE'], ...HEARD, ['EVENTS', 'loaves-dlt']], { setup: PLAIN, topics: ['loaves', 'loaves-dlt'] }),

  kafka('a topic of its own, without any settings', `
@Component class Ears { private final Notes notes; private int tries; Ears(Notes notes) { this.notes = notes; }
  @RetryableTopic(exclude = IllegalArgumentException.class, backOff = @BackOff(delay = 200)) @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) { notes.add(topic, loaf.grams()); if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); if (loaf.grams() < 0) throw new IllegalArgumentException("Less than nothing"); if (loaf.grams() == 7 && ++tries < 2) throw new IllegalStateException("Not yet"); }
  @DltHandler void dead(ConsumerRecord<String, String> r) { notes.add("dead", r.topic(), r.value()); } }`,
  [...tell('loaves', ['a', rye(-1)], ['a', rye(7)]), ['SETTLE'], ['WAIT', 800], ['SETTLE'], ['TELL', 'loaves', ['a', rye(13)]], ['SETTLE'], ['WAIT', 1000], ['SETTLE'], ['TELL', 'loaves', ['a', 'hello']], ['SETTLE'], ['WAIT', 300], ['SETTLE'], ...get('/sorted'), ['EVENTS', 'loaves-dlt']]),

  kafka('in a transaction', `
@Entity class Slice { @Id @GeneratedValue Long id; @Column(unique = true) String name; protected Slice() { } Slice(String name) { this.name = name; } String getName() { return name; } }
interface Slices extends JpaRepository<Slice, Long> { }
@Component class Ears { private final Notes notes; private final Slices rows; private int tries; Ears(Notes notes, Slices rows) { this.notes = notes; this.rows = rows; }
  @Transactional @KafkaListener(topics = "loaves", groupId = "shop") public void shop(Loaf loaf) { notes.add("try", loaf.grams()); rows.save(new Slice(loaf.kind() + loaf.grams())); if (loaf.grams() == 7 && ++tries < 3) throw new IllegalStateException("Not yet"); } }
@RestController class Front { private final Slices rows; Front(Slices rows) { this.rows = rows; } @GetMapping("/rows") Object rows() { return rows.findAll().stream().map(Slice::getName).sorted().toList(); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(7)], ['a', rye(1)], ['a', rye(2)]), ...HEARD, ...get('/rows')]),

  kafka('many at once', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop", batch = "true") void shop(List<Loaf> loaves) { for (Loaf l : loaves) notes.add(l.grams()); }
  @KafkaListener(topics = "rolls", groupId = "keys", batch = "true") void keys(List<Loaf> loaves, @Header(KafkaHeaders.RECEIVED_KEY) List<String> keys, @Header(KafkaHeaders.OFFSET) List<Long> offsets) { for (int i = 0; i < loaves.size(); i++) notes.add(keys.get(i), offsets.get(i), loaves.get(i).kind()); }
  @KafkaListener(topics = "buns", groupId = "raw", batch = "true") void raw(List<ConsumerRecord<String, String>> all) { for (ConsumerRecord<String, String> r : all) notes.add(r.key(), r.value()); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(2)], ['a', rye(3)]), ...tell('rolls', ['a', rye(4)], ['a', rye(5)]), ...tell('buns', ['a', rye(6)]), ['SETTLE'], ...get('/sorted')], { topics: ['loaves', 'rolls', 'buns'] }),

  kafka('one of many fails', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) { return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(100, 1)); } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop", batch = "true") void shop(List<Loaf> loaves) { for (int i = 0; i < loaves.size(); i++) { Loaf l = loaves.get(i); if (l.grams() == 13) throw new BatchListenerFailedException("Thirteen", i); notes.add(l.grams()); } } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(13)], ['a', rye(2)]), ['SETTLE'], ...HEARD, ['EVENTS', 'loaves-dlt']], { topics: ['loaves', 'loaves-dlt'] }),

  kafka('said when it’s done', `
@Component class Ears { private final Notes notes; private Acknowledgment open; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, Acknowledgment ack) { notes.add(loaf.grams()); if (loaf.grams() != 2) ack.acknowledge(); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(2)]), ['WAIT', 1500], ...get('/seen'), ['DO', t => t.restart('front')], ['WAIT', 1500], ...get('/seen'), ['TELL', 'loaves', ['a', rye(3)]], ['WAIT', 800], ...get('/seen'), ['DO', t => t.restart('front')], ['WAIT', 1500], ...get('/seen')], { settings: 'spring.kafka.listener.ack-mode=manual\n' }),

  kafka('who listens from now on', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "late") void late(Loaf loaf) { notes.add("late", loaf.grams()); }
  @KafkaListener(topics = "loaves", groupId = "early", properties = "auto.offset.reset=earliest") void early(Loaf loaf) { notes.add("early", loaf.grams()); } }`,
  [['DO', t => t.stop('front')], ['TELL', 'loaves', ['a', rye(1)]], ['DO', t => t.start('front')], ['WAIT', 2500], ['TELL', 'loaves', ['a', rye(2)]], ['WAIT', 1000], ...get('/sorted')], { whole: SETTINGS.replace(/.*auto-offset-reset.*\n/, '') }),

  kafka('nobody is there', `
@RestController class Front { private final KafkaTemplate<String, Object> kafka; Front(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; }
  @GetMapping("/send") Object send() { long t = System.currentTimeMillis(); String how; try { var f = kafka.send("loaves", "k1", new Loaf("rye", 500)); how = "returned " + f.isDone(); f.join(); } catch (Exception e) { how = e.getClass().getName() + " | " + e.getMessage() + " | " + (e.getCause() == null ? null : e.getCause().getClass().getName() + " | " + e.getCause().getMessage()); } return List.of(how, System.currentTimeMillis() - t >= 400); } }`,
  get('/send'), { settings: 'spring.kafka.producer.properties.max.block.ms=500\nspring.kafka.admin.fail-fast=false\n', whole: SETTINGS.replace('${KAFKA:localhost:9092}', 'localhost:1') }),

  kafka('with the names of our classes', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add(loaf); } }
@Configuration class Mishaps { @Bean DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) { return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka), new FixedBackOff(0, 1)); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', 'hello'], ['a', rye(2)]), ['SETTLE'], ...HEARD, ['EVENTS', 'loaves-dlt']], { setup: '', topics: ['loaves', 'loaves-dlt'], settings: `spring.kafka.consumer.value-deserializer=org.springframework.kafka.support.serializer.ErrorHandlingDeserializer
spring.kafka.consumer.properties.spring.deserializer.value.delegate.class=org.springframework.kafka.support.serializer.JacksonJsonDeserializer
spring.kafka.consumer.properties.spring.json.trusted.packages=*
spring.kafka.consumer.properties.spring.json.value.default.type=PACKAGE.Loaf
` }),

  kafka('without a word about JSON', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add("loaf", loaf); }
  @KafkaListener(topics = "loaves", groupId = "text") void text(String text) { notes.add("text", text); } }
@RestController class Front { private final KafkaTemplate<String, Object> kafka; Front(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; }
  @GetMapping("/send") Object send() { kafka.send("loaves", "k1", new Loaf("rye", 500)); return "sent"; }
  @GetMapping("/text") Object text() { return kafka.send("loaves", "k1", "just text").join().getRecordMetadata().offset(); } }`,
  [...get('/send', '/text'), ['TELL', 'loaves', ['k1', rye(1)]], ['SETTLE'], ...get('/sorted')], { setup: '', whole: SETTINGS.replace(/spring.kafka.producer.*\n/g, '') }),

  kafka('no value at all', `
@Configuration class Mishaps { private final Notes notes; Mishaps(Notes notes) { this.notes = notes; }
  @Bean DefaultErrorHandler errors() { DefaultErrorHandler e = new DefaultErrorHandler((r, x) -> notes.add("gave up", r.key(), r.value(), x.getCause().getClass().getSimpleName()), new FixedBackOff(0, 1)); e.setRetryListeners((r, x, n) -> notes.add("failed", r.key(), n)); return e; } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add("strict", loaf); }
  @KafkaListener(topics = "rolls", groupId = "calm") void calm(@Payload(required = false) Loaf loaf, @Header(KafkaHeaders.RECEIVED_KEY) String key) { notes.add("calm", key, loaf); } }
@RestController class Front { private final KafkaTemplate<String, Object> kafka; Front(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; }
  @GetMapping("/gone/{topic}") Object gone(@PathVariable String topic) { kafka.send(topic, "k1", null).join(); return "sent"; } }`,
  [...tell('loaves', ['k1', rye(1)]), ...tell('rolls', ['k1', rye(2)]), ...get('/gone/loaves', '/gone/rolls'), ...tell('loaves', ['k1', 'null']), ...tell('rolls', ['k1', 'null']), ['SETTLE'], ...get('/sorted')], { topics: ['loaves', 'rolls'] }),

  kafka('what happens to one that fails, told by Spring', `
@Configuration class Mishaps { private final Notes notes; Mishaps(Notes notes) { this.notes = notes; }
  @Bean DefaultErrorHandler errors() { DefaultErrorHandler e = new DefaultErrorHandler((r, x) -> notes.add("gave up", r.value(), x.getClass().getSimpleName(), x.getCause().getClass().getSimpleName(), x.getCause().getMessage()), new FixedBackOff(50, 2)); e.addNotRetryableExceptions(IllegalArgumentException.class); e.setRetryListeners((r, x, n) -> notes.add("failed", r.offset(), n)); return e; } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { if (loaf.grams() < 0) throw new IllegalArgumentException("Less than nothing"); if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); notes.add(loaf); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', rye(-1)], ['a', rye(13)], ['a', rye(2)]), ...HEARD]),

  kafka('longer and longer', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors() { ExponentialBackOff wait = new ExponentialBackOff(200, 2); wait.setMaxInterval(600); wait.setMaxAttempts(4); return new DefaultErrorHandler(wait); } }
@Component class Ears { private final Notes notes; private long last; private int tries; private final List<Integer> waits = List.of(0, 200, 400, 600, 600); Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { long now = System.currentTimeMillis(); notes.add(loaf.grams(), now - last >= waits.get(tries++)); last = now; if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); } }`,
  [...tell('loaves', ['a', rye(13)]), ['SETTLE'], ['WAIT', 300], ...HEARD]),

  kafka('the pill', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add(loaf); }
  @KafkaListener(topics = "loaves", groupId = "raw", properties = "value.deserializer=org.apache.kafka.common.serialization.StringDeserializer") void raw(ConsumerRecord<String, String> r) { notes.add("raw", r.value()); } }`,
  [...tell('loaves', ['a', rye(1)], ['a', 'hello'], ['a', rye(2)], ['b', rye(3)]), ['WAIT', 2500], ...get('/sorted')], { setup: '', topics: ['loaves'], settings: `spring.kafka.consumer.value-deserializer=org.springframework.kafka.support.serializer.JacksonJsonDeserializer
spring.kafka.consumer.properties.spring.json.value.default.type=PACKAGE.Loaf
` }),

  kafka('nobody says which record it is', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add(loaf); } }`,
  [...tell('loaves', ['a', rye(1)]), ['WAIT', 2500], ...get('/sorted')], { setup: '', topics: ['loaves'], settings: 'spring.kafka.consumer.value-deserializer=org.springframework.kafka.support.serializer.JacksonJsonDeserializer\n' }),

  kafka('Kafka goes away, and comes back', `
@RestController class Front { private final KafkaTemplate<String, Object> kafka; private final Notes notes; Front(KafkaTemplate<String, Object> kafka, Notes notes) { this.kafka = kafka; this.notes = notes; }
  @GetMapping("/send/{n}") Object send(@PathVariable int n) { try { return kafka.send("loaves", "k1", new Loaf("rye", n)).get().getRecordMetadata().offset(); } catch (Exception e) { return e.getClass().getSimpleName() + " | " + (e.getCause() == null ? null : e.getCause().getClass().getSimpleName() + " | " + (e.getCause().getCause() == null ? null : e.getCause().getCause().getClass().getSimpleName())); } }
  @GetMapping("/forget/{n}") Object forget(@PathVariable int n) { long t = System.currentTimeMillis(); kafka.send("loaves", "k1", new Loaf("rye", n)).whenComplete((r, e) -> notes.add(n, e == null ? "arrived" : "lost " + e.getClass().getSimpleName())); return System.currentTimeMillis() - t < 300; } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add("heard", loaf.grams()); } }`,
  [...get('/send/1'), ['SETTLE'], ['DO', t => t.stop('kafka')], ...get('/send/2', '/forget/3'), ['WAIT', 1500], ...get('/seen'), ['DO', t => t.start('kafka')], ...get('/send/4'), ['SETTLE'], ...HEARD], { settings: 'spring.kafka.producer.properties.max.block.ms=1000\nspring.kafka.producer.properties.delivery.timeout.ms=1000\nspring.kafka.producer.properties.request.timeout.ms=600\n' }),

  kafka('on which thread', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add(Thread.currentThread().getName()); }
  @KafkaListener(id = "bill", topics = "loaves") void bill(Loaf loaf, @Header(KafkaHeaders.GROUP_ID) String group) { notes.add(Thread.currentThread().getName(), group); }
  @KafkaListener(id = "sum", groupId = "adding", topics = "loaves", concurrency = "3") void sum(Loaf loaf, @Header(KafkaHeaders.GROUP_ID) String group) { notes.add(Thread.currentThread().getName().replaceAll("-\\\\d-C", "-n-C"), group); } }`,
  [...tell('loaves', ['a', rye(1)]), ['SETTLE'], ...get('/sorted')]),

  kafka('what the exceptions say', `
@Configuration class Mishaps { private final Notes notes; Mishaps(Notes notes) { this.notes = notes; }
  @Bean DefaultErrorHandler errors() { return new DefaultErrorHandler((r, x) -> { for (Throwable t = x; t != null; t = t.getCause()) { String m = t.getMessage(); notes.add(r.topic(), r.offset(), t.getClass().getName(), m == null ? null : m.split("\\n")[0].replaceAll("org.springframework.messaging.support.GenericMessage.*", "…")); if (t.getClass().getName().contains("ConversionException")) break; } }, new FixedBackOff(0, 0)); } }
@Component class Ears { 
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { if (loaf.grams() == 13) throw new IllegalStateException("Thirteen"); if (loaf.grams() == 7) throw new IllegalStateException("Seven", new IllegalArgumentException("Why")); throw new RuntimeException(); }
  @KafkaListener(topics = "buns", groupId = "shop") public Loaf buns(List<Loaf> loaf, @Header(KafkaHeaders.RECEIVED_KEY) String key) { throw new IllegalStateException("Buns"); }
  @KafkaListener(topics = "rolls", groupId = "shop") void rolls(Loaf loaf, @Header("who") String who) { } }`,
  [...tell('loaves', ['a', rye(13)], ['a', rye(7)], ['a', rye(1)], ['a', 'hello'], ['a', 'null']), ...tell('rolls', ['a', rye(1)]), ...tell('buns', ['a', [rye(1)]]), ['SETTLE'], ...get('/sorted')], { topics: ['loaves', 'rolls', 'buns'] }),

  kafka('the names of the topics for each try', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @RetryableTopic(attempts = "2", backOff = @BackOff(delay = 100)) @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic, @Header(KafkaHeaders.GROUP_ID) String group) { notes.add(topic, group); throw new IllegalStateException("No"); }
  @RetryableTopic(attempts = "5", backOff = @BackOff(delay = 100, multiplier = 2, maxDelay = 200)) @KafkaListener(topics = "rolls", groupId = "bill") void bill(Loaf loaf, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic, @Header(KafkaHeaders.GROUP_ID) String group) { notes.add(topic, group); throw new IllegalStateException("No"); }
  @RetryableTopic(attempts = "2", include = IllegalStateException.class, retryTopicSuffix = "-again", dltTopicSuffix = "-lost", numPartitions = "2") @KafkaListener(topics = "buns", groupId = "sum") void sum(Loaf loaf, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic, @Header(KafkaHeaders.GROUP_ID) String group) { notes.add(topic, group); if (loaf.grams() == 1) throw new IllegalStateException("No"); throw new UnsupportedOperationException("Never"); }
  @DltHandler void dead(ConsumerRecord<String, String> r, @Header(KafkaHeaders.GROUP_ID) String group) { notes.add("dead", r.topic(), group); } }`,
  [['TELL', 'loaves', ['a', rye(1)]], ['TELL', 'rolls', ['a', rye(1)]], ...tell('buns', ['a', rye(1)], ['a', rye(2)]), ['SETTLE'], ['WAIT', 1500], ['SETTLE'], ['SETTLE'], ...get('/sorted')], { topics: ['loaves', 'rolls', 'buns'] }),

  kafka('said, though nobody asked for it', `
@Configuration class Mishaps { private final Notes notes; Mishaps(Notes notes) { this.notes = notes; }
  @Bean DefaultErrorHandler errors() { DefaultErrorHandler e = new DefaultErrorHandler((r, x) -> notes.add("gave up", x.getCause().getClass().getSimpleName(), x.getCause().getMessage()), new FixedBackOff(0, 2)); e.setRetryListeners((r, x, n) -> notes.add("failed", n)); return e; } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf, Acknowledgment ack) { notes.add(loaf); ack.acknowledge(); } }`,
  [...tell('loaves', ['a', rye(1)]), ...HEARD]),

  kafka('a broken one among many', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop", batch = "true") void shop(List<Loaf> loaves) { for (Loaf l : loaves) notes.add(l); } }
@RestController class Front { @GetMapping("/hi") Object hi() { return "hi"; } }`,
  [...tell('loaves', ['a', rye(1)], ['a', 'hello'], ['a', rye(2)]), ['SETTLE'], ...get('/sorted')]),

  kafka('many fail as a whole', `
@Configuration class Mishaps { private final Notes notes; Mishaps(Notes notes) { this.notes = notes; }
  @Bean DefaultErrorHandler errors() { return new DefaultErrorHandler((r, x) -> notes.add("gave up", r.value(), x.getCause().getMessage()), new FixedBackOff(0, 1)); } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop", batch = "true") void shop(List<Loaf> loaves) { for (Loaf l : loaves) { notes.add(l.grams()); if (l.grams() == 2) throw new IllegalStateException("Two"); } } }`,
  [['DO', t => t.stop('front')], ...tell('loaves', ['a', rye(1)], ['a', rye(2)], ['a', rye(3)]), ['DO', t => t.start('front')], ['SETTLE'], ...get('/sorted')]),

  kafka('fewer places for the dead', `
@Configuration class Mishaps { @Bean DefaultErrorHandler errors(KafkaTemplate<String, Object> kafka) { return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(kafka, (r, x) -> new TopicPartition(r.topic() + ".dead", r.partition())), new FixedBackOff(0, 0)); }
  @Bean NewTopic many() { return TopicBuilder.name("many").partitions(6).build(); } @Bean NewTopic dead() { return TopicBuilder.name("many.dead").partitions(1).build(); } }
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "many", groupId = "shop") void shop(Loaf loaf, @Header(KafkaHeaders.RECEIVED_PARTITION) int p) { notes.add(p); throw new IllegalStateException("No"); } }
@RestController class Front { private final KafkaTemplate<String, Object> kafka; Front(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; } @GetMapping("/go") Object go() { for (String k : List.of("a", "b", "c", "d")) kafka.send("many", k, new Loaf(k, 1)).join(); return "ok"; } }`,
  [...get('/go'), ['SETTLE'], ...get('/sorted'), ['EVENTS', 'many.dead', 'by key']]),

  kafka('the name of the class travels along', `
@Component class Ears { private final Notes notes; Ears(Notes notes) { this.notes = notes; }
  @KafkaListener(topics = "loaves", groupId = "shop") void shop(Loaf loaf) { notes.add(loaf); }
  @KafkaListener(topics = "loaves", groupId = "raw", properties = "value.deserializer=org.apache.kafka.common.serialization.StringDeserializer") void raw(ConsumerRecord<String, String> r) { List<String> names = new ArrayList<>(); r.headers().forEach(h -> names.add(h.key())); notes.add("raw", r.value(), names); } }
@RestController class Front { private final KafkaTemplate<String, Object> kafka; Front(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; } @GetMapping("/go") Object go() { kafka.send("loaves", "a", new Loaf("rye", 1)).join(); return "ok"; } }`,
  [...get('/go'), ['SETTLE'], ...get('/sorted')], { setup: '', settings: 'spring.kafka.consumer.value-deserializer=org.springframework.kafka.support.serializer.JacksonJsonDeserializer\nspring.kafka.consumer.properties.spring.json.trusted.packages=*\nspring.kafka.producer.properties.spring.json.add.type.headers=true\n' }),
]

export const { answers, checks: listenerChecks } = compared(PROGRAMS, 'listener-answers.json')
