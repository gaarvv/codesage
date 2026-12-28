import { describe, expect, it } from 'vitest'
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
