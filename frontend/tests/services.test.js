import { describe, expect, it } from 'vitest'
import { createPg, openDatabase } from '../src/engine/node/pg.js'
import { emptyDatabases } from '../src/engine/node/services.js'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'
import { CHECKS, java, js, level, order, wish } from './services/example.js'

const ENGINES = { spring: [spring, java], node: [node, js] }

describe.each(['spring', 'node'])('several services with %s', kind => {
  const [engine, example] = ENGINES[kind]
  const files = change => ({ ...example, ...change })
  const check = async (run, { change, ...more } = {}) => {
    const out = await engine.grade({ level: level(kind, [{ name: 'it', group: 'works', run }], more), files: files(change) })
    if (out.error) throw new Error(out.error.message)
    return out.tests[0]
  }
  const passes = async (run, more) => { const { ok, message } = await check(run, more); expect(message).toBeUndefined(); expect(ok).toBe(true) }

  it.each(CHECKS)('$name', ({ run }) => passes(run))

  it('can lose what they know, and hear all of it again', () => passes(async t => {
    await order(t)
    await order(t)
    await t.settle()
    const cooked = async () => (await t.at('kitchen').http('GET', '/tickets')).body
    const before = await cooked()
    t.assert.equal(before.length, 2)
    await t.wipe('kitchen')
    t.assert.equal(await cooked(), before)
    await t.wipe('orders') // Nobody tells it anything, so it begins with nothing.
    t.assert.equal((await t.at('orders').http('GET', '/orders')).body, [])
  }))

  it('start with nothing for the next check', async () => {
    const run = async t => { t.assert.equal((await order(t)).body.id, 1) }
    const out = await engine.grade({ level: level(kind, ['one', 'two'].map(name => ({ name, group: 'works', run }))), files: files() })
    expect(out.ok).toBe(true)
  })

  it('say which file is wrong, and what they said to each other', async () => {
    const [file, from, to] = kind === 'node' ? ['orders/app.js', 'found.price * req.body.count', 'found.cost.total'] : ['orders/Orders.java', 'dish.price() * wish.count()', '1 / (wish.count() - 2)']
    const { ok, message, talk } = await check(async t => { t.assert.equal((await order(t)).status, 201) }, { change: { [file]: example[file].replace(from, to) } })
    expect(ok).toBe(false)
    expect(message).toMatch(kind === 'node' ? /^orders\/app\.js, line \d+: TypeError: / : /^orders\/Orders\.java, line \d+: ArithmeticException: /)
    expect(talk.map(s => `${s.kind} ${s.from} ${s.to}`)).toEqual(['ask you door', 'ask door orders', 'ask orders menu', 'reply menu orders', 'reply orders door', 'reply door you'])
  })

  it('say what went wrong with an event', async () => {
    const [file, from, to] = kind === 'node' ? ['kitchen/app.js', 'order.dish}', 'order.meal.name}'] : ['kitchen/Kitchen.java', 'order.dish().equals("Stone")', 'order.dish().length() > 0']
    const { message } = await check(async t => {
      await order(t)
      await t.settle()
      t.assert.equal((await t.at('kitchen').http('GET', '/tickets')).body.length, 1, 'the number of tickets')
    }, { change: { [file]: example[file].replace(from, to) } })
    expect(message).toMatch(/^Expected the number of tickets to be 1, but got 0\. kitchen\/\w+\.\w+, line \d+: /)
  })

  it('share no files, and can’t start with a mistake', async () => {
    const change = kind === 'node' ? { 'orders/app.js': `require('../menu/app')\n${example['orders/app.js']}` } : { 'orders/Orders.java': `${example['orders/Orders.java']}\nclass Spy { Kitchen kitchen; }` }
    const out = await engine.grade({ level: level(kind, [{ name: 'it', group: 'works', run() {} }]), files: files(change) })
    expect(out.error.message).toMatch(kind === 'node' ? /That belongs to another service/ : /Kitchen/)
  })

  it('notice when they ask in a circle', async () => {
    const [file, from, to] = kind === 'node' ? ['menu/app.js', 'app.get(\'/dishes/:id\', (req, res) => {', 'app.get(\'/dishes/:id\', async (req, res) => {\n  await fetch(`${process.env.MENU_URL}/dishes/1`)'] : ['menu/Menu.java', 'Dish dish = dishes.get(id);', 'Dish dish = RestClient.create("http://menu:8080").get().uri("/dishes/1").retrieve().body(Dish.class);']
    const { ok, message } = await check(async t => { t.assert.equal((await order(t)).status, 201) }, { change: { [file]: example[file].replace(from, to) } })
    expect(ok).toBe(false)
    expect(message).toMatch(/menu is asked again and again.*Somebody has to answer without asking/)
  })

  it('stay open in the window, with switches', async () => {
    const opened = await engine.open({ level: level(kind, []), files: files() })
    expect(opened).toEqual({ ok: true, states: { door: 'on', orders: 'on', menu: 'on', kitchen: 'on' } })
    const send = () => engine.ask({ method: 'POST', url: '/api/orders/orders', headers: { 'content-type': 'application/json' }, body: JSON.stringify(wish) })
    const first = await send()
    expect(first.status).toBe(201)
    expect(JSON.parse(first.text).id).toBe(1)
    expect(first.talk.map(s => s.kind)).toEqual(['ask', 'ask', 'ask', 'reply', 'event', 'reply', 'reply', 'hears'])
    expect((await engine.flip({ service: 'menu', state: 'off' })).states.menu).toBe('off')
    expect((await send()).status).toBe(503)
    await engine.flip({ service: 'menu', state: 'slow' })
    const slow = await send()
    expect(slow.status).toBe(503)
    expect(slow.ms).toBeGreaterThan(1000)
    await engine.flip({ service: 'menu', state: 'on' })
    await engine.flip({ service: 'kitchen', state: 'off' })
    expect((await send()).status).toBe(201)
    const back = await engine.flip({ service: 'kitchen', state: 'on' })
    expect(back.talk.map(s => s.kind)).toEqual(['starts', 'hears'])
  })
})

describe('timers in Java', () => {
  const app = scheduled => ({ 'shop/Shop.java': `@Configuration @EnableScheduling class Clock {}\n@RestController class Shop {\n  private int rounds = 0;\n  ${scheduled}\n  void round() { rounds++; }\n  @GetMapping("/rounds") int rounds() { return rounds; }\n}` })
  const count = async (scheduled, ms) => {
    let rounds
    const out = await spring.grade({ level: { kind: 'spring', services: ['shop'], given: [], checks: [{ name: 'it', async run(t) { await t.forward(ms); rounds = (await t.http('GET', '/rounds')).body } }] }, files: app(scheduled) })
    return out.error?.message ?? out.tests[0].message ?? rounds
  }
  it.each([
    ['@Scheduled(fixedDelay = 1000)', 5100, 6], ['@Scheduled(fixedRate = 2 * 1000)', 5100, 3], ['@Scheduled(fixedDelayString = "${every:1000}", initialDelay = 3000)', 5100, 3], ['', 5000, 0],
  ])('%s, for %d ms', async (scheduled, ms, rounds) => expect(await count(scheduled, ms)).toBe(rounds))
  it.each([['@Scheduled', /Exactly one of the/], ['@Scheduled(cron = "0 3 * * *")', /must consist of 6 fields \(found 5/]])('complains about %s', async (scheduled, message) => expect(await count(scheduled, 10)).toMatch(message))

  it('goes on after an exception, and says so', async () => {
    const out = await spring.grade({ level: { kind: 'spring', services: ['shop'], given: [], checks: [{ name: 'it', async run(t) { await t.forward(2500); t.assert.equal((await t.http('GET', '/rounds')).body, 3) } }] }, files: { 'shop/Shop.java': app('@Scheduled(fixedDelay = 1000)')['shop/Shop.java'].replace('rounds++;', 'rounds++; throw new IllegalStateException("Oh no");') } })
    expect(out.ok).toBe(true)
    expect(out.logs.filter(l => l.level === 'error')).toHaveLength(3)
  })

  it('brings several beans of one type in the order of @Order', async () => {
    const code = `interface Step { String name(); }\n@Component @Order(3) class C implements Step { public String name() { return "c"; } }\n@Component class Z implements Step { public String name() { return "z"; } }\n@Component @Order(1) class A implements Step { public String name() { return "a"; } }\n@Component @Order(2) class B implements Step { public String name() { return "b"; } }\n@RestController class Steps { private final List<Step> steps; Steps(List<Step> steps) { this.steps = steps; } @GetMapping("/steps") List<String> all() { return steps.stream().map(Step::name).toList(); } }`
    const out = await spring.grade({ level: { kind: 'spring', given: [], checks: [{ name: 'it', async run(t) { t.assert.equal((await t.http('GET', '/steps')).body, ['a', 'b', 'c', 'z']) } }] }, files: { 'App.java': code } })
    expect(out.error?.message ?? out.tests[0].message).toBeUndefined()
  })
})

describe('one Postgres for all the services', () => {
  const start = async () => {
    const db = await openDatabase()
    await emptyDatabases(db, ['seats', 'orders'])
    return ['seats', 'orders'].map(schema => { const { module, stop } = createPg(db, { schema }); return { pool: new module.Pool(), stop } })
  }
  it('mixes nothing up, also if somebody from the last check isn’t done yet', async () => {
    const old = await start()
    await Promise.all(old.map(({ pool }) => pool.query('CREATE TABLE things (id int)')))
    const late = Array.from({ length: 20 }, (_, i) => old[i % 2].pool.query('INSERT INTO things VALUES (1)'))
    for (const s of old) s.stop()
    const [seats, orders] = await start()
    await seats.pool.query('CREATE TABLE seats (id int)')
    await orders.pool.query('CREATE TABLE orders (id int)')
    const work = Array.from({ length: 20 }, () => [seats.pool.query('INSERT INTO seats VALUES (1)'), orders.pool.query('INSERT INTO orders VALUES (1)')]).flat()
    await Promise.all(work)
    expect((await seats.pool.query('SELECT * FROM seats')).rowCount).toBe(20)
    expect((await orders.pool.query('SELECT * FROM orders')).rowCount).toBe(20)
    expect(late.length).toBe(20)
  })
  it('lets nobody else into a transaction', async () => {
    const [seats, orders] = await start()
    await Promise.all([seats.pool.query('CREATE TABLE things (id int)'), orders.pool.query('CREATE TABLE things (id int)')])
    const one = await seats.pool.connect()
    // They ask in the same moment. What `orders` does must not be undone together with the others.
    const both = await Promise.allSettled([one.query('BEGIN'), orders.pool.query('INSERT INTO things VALUES (1)'), orders.pool.query('INSERT INTO things VALUES (2)')].concat([one.query('INSERT INTO things VALUES (3)').then(() => one.query('ROLLBACK'))]))
    expect(both.map(b => b.status)).toEqual(Array(4).fill('fulfilled'))
    expect((await orders.pool.query('SELECT * FROM things ORDER BY id')).rows).toEqual([{ id: 1 }, { id: 2 }])
    expect((await seats.pool.query('SELECT * FROM things')).rowCount).toBe(0)
  })
})
