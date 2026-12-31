// Running in production, in the small Spring: settings with a type, profiles, health, numbers and notes in the log.
// tests/spring-boot compares the same things with the real one, see production-probes.mjs there.
import { describe, expect, it } from 'vitest'
import { STEPS } from '../src/engine/spring/metrics.js'
import { gather, readSettings, secondsOf, suitsProfile } from '../src/engine/spring/settings.js'
import { startApp } from '../src/engine/spring/app.js'

const files = (code, settings = '', more = {}) => [{ name: 'App.java', code }, { name: 'application.properties', code: settings }, ...Object.entries(more).map(([name, text]) => ({ name, code: text }))]
const start = (code, settings, { more, ...options } = {}) => startApp(files(code, settings, more), options)
const refusal = (...args) => { try { start(...args) } catch (e) { return e } return null }
const get = (app, url) => app.request('GET', url)
const ON = '@Configuration @ConfigurationPropertiesScan class On {}\n'
const HARBOUR = `${ON}@Validated @ConfigurationProperties("harbour") record Harbour(@NotBlank String name, @Positive @DefaultValue("4") int maxBerths, @DefaultValue("30s") Duration patience) {}
@RestController class Web { private final Harbour harbour; Web(Harbour harbour) { this.harbour = harbour; } @GetMapping("/h") Harbour h() { return harbour; } }`

describe('settings', () => {
  it('reads lines, and leaves out remarks', () => expect(readSettings('# no\na = 1\nb: 2\n\nc=x=y')).toEqual({ a: '1', b: '2', c: 'x=y' }))
  it('puts profiles over the usual file, and the machine over both', () => {
    const texts = [{ name: 'application-prod.properties', code: 'harbour.name=prod\nharbour.max-berths=2', line: 9 }, { name: 'application.properties', code: 'harbour.name=usual\nharbour.max-berths=1\nharbour.other=x', line: 1 }]
    expect(gather(texts).find('harbour.name')).toBe('usual')
    const told = gather(texts, { SPRING_PROFILES_ACTIVE: 'prod', HARBOUR_MAXBERTHS: '3' })
    expect([told.active, told.find('harbour.name'), told.find('harbour.max-berths'), told.find('harbour.maxBerths'), told.find('harbour.other')]).toEqual([['prod'], 'prod', '3', '3', 'x'])
    expect(told.origin('harbour.name')).toEqual({ file: 'application-prod.properties', line: 9 })
  })
  it('only finds other ways to write a name if it is asked in small letters', () => {
    const told = gather([{ name: 'application.properties', code: 'porter.key=${PORTER_KEY:open}\nferryLine.size=5', line: 1 }], { FARE_MAX_ZONES: '9' })
    expect([told.look('PORTER_KEY'), told.look('ferry-line.size'), told.look('ferryLine.size'), told.look('fare.max-zones')]).toEqual([undefined, '5', '5', '9'])
  })
  it('knows when a profile counts', () => {
    expect(['prod', '!prod', 'prod & eu', 'prod & !eu', '(dev | prod) & !eu', 'default'].map(t => suitsProfile(t, ['prod']))).toEqual([true, false, false, true, true, false])
    expect([suitsProfile('default', []), suitsProfile(['a', 'b'], ['b'])]).toEqual([true, true])
    expect(() => suitsProfile('a & b | c', ['a'])).toThrow(/Malformed/)
  })
  it('reads times', () => expect(['30s', '5m', '1500', '2h', '1d', '250ms', 'soon'].map(t => secondsOf(t))).toEqual([30, 300, 1.5, 7200, 86400, 0.25, null]))
  it('gives a record all it asks for', () => expect(get(start(HARBOUR, 'harbour.name=Calder\nharbour.maxBerths=7'), '/h').body).toEqual({ name: 'Calder', maxBerths: 7, patience: 'PT30S' }))
  it('says at the start what is wrong, and in which line', () => {
    const e = refusal(HARBOUR, 'harbour.name=Calder\nharbour.max-berths=0')
    expect(e.message).toBe('Binding to target Harbour failed: harbour.max-berths must be greater than 0, but it is 0')
    expect(e.line).toBe(HARBOUR.split('\n').length + 2)
    expect(refusal(HARBOUR, 'harbour.name=C\nharbour.max-berths=many').message).toMatch(/Failed to bind properties under 'harbour.max-berths' to int/)
    expect(refusal(HARBOUR).message).toMatch(/harbour.name must not be blank/)
  })
  it('tells whoever forgot something', () => {
    expect(refusal(HARBOUR.replace(ON, ''), 'harbour.name=C').hint).toMatch(/@ConfigurationPropertiesScan/)
    expect(start(HARBOUR.replace('@Validated ', ''), 'harbour.max-berths=-1').logs.some(l => /do nothing yet/.test(l.text))).toBe(true)
    expect(start(HARBOUR, 'harbour.name=${NOWHERE}').logs.some(l => /Nobody has set NOWHERE/.test(l.text))).toBe(true)
  })
})

describe('profiles', () => {
  const SENDER = 'interface Sender { String who(); }\n@Component @Profile("prod") class Real implements Sender { public String who() { return "real"; } }\n@Component @Profile("!prod") class Fake implements Sender { public String who() { return "fake"; } }\n@RestController class Web { private final Sender sender; @Value("${size}") int size; Web(Sender sender) { this.sender = sender; } @GetMapping("/") String who() { return sender.who() + size; } }'
  it('choose what is there', () => {
    const more = { 'application-prod.properties': 'size=2' }
    expect(get(start(SENDER, 'size=1', { more }), '/').body).toBe('fake1')
    expect(get(start(SENDER, 'size=1', { more, settings: { SPRING_PROFILES_ACTIVE: 'prod' } }), '/').body).toBe('real2')
  })
  it('explain who is missing', () => expect(refusal(SENDER.replace(/@Component @Profile\("!prod"\).*\n/, ''), 'size=1').hint).toBe('Real is only there with @Profile("prod"), and no profile is active.'))
})

describe('health', () => {
  const CRANE = '@Component class CraneHealthIndicator implements HealthIndicator { static boolean ok = true; public Health health() { return ok ? Health.up().withDetail("cranes", 3).build() : Health.down().build(); } }\n@RestController class Web { @PostMapping("/break") void broken() { CraneHealthIndicator.ok = false; } }'
  it('is only there if somebody wants it', () => expect(get(start('@RestController class Web { @GetMapping("/a") int a() { return 1; } }'), '/actuator/health').status).toBe(404))
  it('goes down with one part, but liveness doesn’t', () => {
    const app = start(CRANE)
    expect(get(app, '/actuator/health').body).toEqual({ status: 'UP', groups: ['liveness', 'readiness'] })
    app.request('POST', '/break')
    expect(['', '/liveness', '/readiness'].map(p => get(app, `/actuator/health${p}`).status)).toEqual([503, 200, 200])
  })
  it('takes down whatever group it’s in', () => {
    const app = start(CRANE, 'management.endpoint.health.group.liveness.include=livenessState,crane')
    app.request('POST', '/break')
    expect(get(app, '/actuator/health/liveness').status).toBe(503)
    expect(refusal(CRANE, 'management.endpoint.health.group.liveness.include=krane').message).toBe("Included health contributor 'krane' in group 'liveness' does not exist")
  })
})

describe('numbers', () => {
  const BOATS = '@RestController class Web { private final MeterRegistry registry; Web(MeterRegistry registry) { this.registry = registry; } @PostMapping("/boats/{kind}") void boat(@PathVariable String kind) { registry.counter("boats", "kind", kind).increment(); registry.timer("unload").record(Duration.ofMillis(120)); } }'
  const OPEN = 'management.endpoints.web.exposure.include=prometheus,metrics'
  it('read the way Prometheus wants them', () => {
    const app = start(BOATS, OPEN)
    for (const kind of ['tug', 'ferry', 'tug']) app.request('POST', `/boats/${kind}`)
    expect(get(app, '/actuator/prometheus?includedNames=boats,unload_seconds').body).toBe('# HELP boats_total  \n# TYPE boats_total counter\nboats_total{kind="ferry"} 1.0\nboats_total{kind="tug"} 2.0\n# HELP unload_seconds  \n# TYPE unload_seconds summary\nunload_seconds_count 3\nunload_seconds_sum 0.36\n')
    expect(get(app, '/actuator/prometheus').body).toMatch(/http_server_requests_seconds_count\{error="none",exception="none",method="POST",outcome="SUCCESS",status="200",uri="\/boats\/\{kind\}"\} 3/)
  })
  it('forget their highest value after a while', () => {
    const app = start(BOATS, OPEN)
    app.request('POST', '/boats/tug')
    const max = () => get(app, '/actuator/metrics/unload').body.measurements.find(m => m.statistic === 'MAX').value
    expect(max()).toBe(0.12)
    app.rt.pass(150_000)
    expect(max()).toBe(0)
  })
  it('have the steps of Micrometer in a histogram', () => expect([STEPS.length, STEPS[0], STEPS.at(-1)]).toEqual([68, 1e6, 3e10]))
  it('belong to a learner’s own class of that name, if there is one', () => expect(get(start('class Counter { int n; int next() { return ++n; } }\nclass Health { int ok = 7; }\n@RestController class Web { private final Counter counter = new Counter(); @GetMapping("/n") int n() { return counter.next() + new Health().ok; } }'), '/n').body).toBe(8))
})

describe('notes for the log', () => {
  const NOTES = '@RestController class Web { private static final Logger log = LoggerFactory.getLogger(Web.class); @GetMapping("/{id}") void a(@PathVariable String id) { MDC.put("request", id); try { log.info("hello"); } finally { MDC.clear(); } log.info("bye"); } }'
  it('stand in each line where the pattern says', () => {
    const app = start(NOTES, 'logging.pattern.level=%5p [%X{request:-}]')
    get(app, '/r-17')
    expect(app.logs.filter(l => l.level === 'log').map(l => l.text)).toEqual(['[r-17] hello', '[] bye'])
  })
  it('don’t show without a pattern', () => { const app = start(NOTES); get(app, '/r-17'); expect(app.logs.map(l => l.text)).toEqual(['hello', 'bye']) })
})
