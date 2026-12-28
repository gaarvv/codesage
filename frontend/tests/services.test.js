import { describe, expect, it } from 'vitest'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'
import { java, js, level } from './services/example.js'

const ENGINES = { spring: [spring, java], node: [node, js] }
const wish = { dish: 7, count: 2 }

describe.each(['spring', 'node'])('several services with %s', kind => {
  const [engine, example] = ENGINES[kind]
  const files = change => ({ ...example, ...change })
  const check = async (run, { change, ...more } = {}) => {
    const out = await engine.grade({ level: level(kind, [{ name: 'it', group: 'works', run }], more), files: files(change) })
    if (out.error) throw new Error(out.error.message)
    return out.tests[0]
  }
  const passes = async (run, more) => { const { ok, message } = await check(run, more); expect(message).toBeUndefined(); expect(ok).toBe(true) }
  const order = (t, body = wish) => t.http('POST', '/api/orders/orders', { body })

  it('ask each other', () => passes(async t => {
    const { status, body } = await order(t)
    t.assert.equal(status, 201)
    t.assert.equal(body, { id: 1, dish: 'Soup', price: 900 })
    t.assert.equal((await order(t, { dish: 9, count: 1 })).status, 404)
    t.assert.equal(t.calls('menu').map(c => `${c.from} ${c.path} ${c.status}`), ['orders /dishes/7 200', 'orders /dishes/9 404'])
  }))

  it('live without each other', () => passes(async t => {
    await t.stop('menu')
    const off = await order(t)
    t.assert.equal([off.status, off.body], [503, { error: 'The menu doesn\'t answer' }])
    await t.start('menu')
    t.slow('menu', 5000)
    const late = await order(t)
    t.assert.equal(late.status, 503)
    t.assert.ok(late.ms > 1000 && late.ms < 1100, `It took ${late.ms} ms`)
    t.slow('menu', 0)
    t.lose('menu')
    t.assert.equal((await order(t)).status, 503)
    t.assert.equal((await order(t)).status, 201)
    await t.stop('orders')
    t.assert.equal((await order(t)).body, { error: 'Nobody answers' })
  }))

  it('hear events, also those from when they were off', () => passes(async t => {
    await order(t)
    await t.settle()
    t.assert.equal((await t.at('kitchen').http('GET', '/tickets')).body, ['1 Soup'])
    await t.stop('kitchen')
    await order(t)
    await t.settle()
    await t.start('kitchen')
    await t.settle()
    t.assert.equal((await t.http('GET', '/api/kitchen/tickets')).body, ['2 Soup']) // Its list was only in its memory.
    await t.again('kitchen', 'orders')
    t.assert.equal((await t.http('GET', '/api/kitchen/tickets')).body.length, 3)
    t.assert.equal(t.events('orders').map(e => [e.key, e.value.price, e.from]), [['1', 900, 'orders'], ['2', 900, 'orders']])
  }))

  it('keep their database when they start again', () => passes(async t => {
    await order(t)
    await t.restart('orders')
    await order(t)
    t.assert.equal((await t.at('orders').http('GET', '/orders')).body.map(o => o.id), [1, 2])
  }))

  it('can die in the middle of something', () => passes(async t => {
    t.dies('orders', { telling: 'orders' })
    t.assert.equal((await order(t)).status, 503)
    t.assert.equal(t.events('orders'), [])
    await t.start('orders')
    t.assert.equal((await t.at('orders').http('GET', '/orders')).body.length, 1)
    t.dies('orders', { asking: 'menu' })
    t.assert.equal((await order(t)).status, 503)
    t.assert.equal(t.calls('menu').length, 2)
    await t.start('orders')
    t.dies('orders', { asking: 'menu', before: true })
    await order(t)
    t.assert.equal(t.talk.at(-3).kind, 'dies')
  }))

  it('get a stand-in from a check', () => passes(async t => {
    const menu = await t.service('menu', { 'GET /dishes/:id': ({ params }) => ({ id: Number(params.id), name: 'Stew', price: 100 }) })
    t.assert.equal((await order(t, { dish: 3, count: 3 })).body.price, 300)
    t.assert.equal(menu.calls.map(c => c.path), ['/dishes/3'])
    await menu.stop()
    t.assert.equal((await order(t)).status, 503)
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
    expect(back.talk.map(s => s.kind)).toEqual(['hears'])
  })
})
