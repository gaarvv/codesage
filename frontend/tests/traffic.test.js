// The traffic game: is an hour of traffic what the theory of waiting lines says, and does every odd drawing get an answer?
import { describe, expect, it } from 'vitest'
import { add, change, describe as inWords, EMPTY, isJoined, join, MOST, nameOf, ofKind, plan, readDrawing, remove, writeDrawing } from '../src/traffic/drawing.js'
import { atMost, breaking, fast, fresh, needed, player, roomy, soon, working } from '../src/traffic/goals.js'
import { bestMinute, lanesOf, layout, pathOf, trains } from '../src/traffic/look.js'
import { can, PARTS, price, priceOf } from '../src/traffic/parts.js'
import { rushHour } from '../src/traffic/simulate.js'
import { grade, run } from '../src/engine/trafficEngine.js'

const LINKS = {
  people: 5800,
  asks: [{ id: 'open', name: 'Open a link', share: 0.95, reads: 1 }, { id: 'make', name: 'Make a link', share: 0.05, writes: 1 }],
  things: { count: 2e6, skew: 1.1, kb: 1 },
}
const FOUR = ['balancer', 'server', 'server', 'server', 'server', 'database']
const near = (got, want, off) => { expect(got).toBeGreaterThan(want * (1 - off)); expect(got).toBeLessThan(want * (1 + off)) }

/** Erlang's formula: how likely it is that somebody has to wait at all, with `c` places and `load` of them needed. */
function erlang(c, load) {
  let term = 1
  let sum = 1
  for (let k = 1; k < c; k++) { term *= load / k; sum += term }
  const last = (term * load) / c / (1 - load / c)
  return last / (sum + last)
}

describe('waiting lines', () => {
  /** One server that needs nothing else, with nobody far away. */
  const alone = (people, work = 1) => rushHour(plan('server'), { people, asks: [{ id: 'a', name: 'A', share: 1, work }], distance: 0 }, { flat: true, slice: 1, minutes: 60, seed: 3 })

  it.each([[0.5], [0.7], [0.8], [0.9]])('are as long as the formula says at %f of what a server can do', part => {
    const [c, mean] = [8, 0.0032]
    const { total } = alone((c / mean) * part)
    const wait = (erlang(c, c * part) * mean) / (c * (1 - part))
    near(total.mean / 1000, mean + wait, 0.05)
    expect(total.works).toBe(1)
  })
  it('stay short for one half, and grow fast near the end', () => {
    const [half, most, nearly] = [0.5, 0.9, 0.97].map(p => alone(2500 * p).total.p95)
    expect(most).toBeLessThan(half * 2)
    expect(nearly).toBeGreaterThan(half * 2)
  })
  it('lose half of the people at twice of what a server can do', () => near(alone(5000).total.works, 0.5, 0.05))
  it('are the same every time, and others with another seed', () => {
    const [a, b, c] = [1, 1, 2].map(seed => JSON.stringify(rushHour(plan(...FOUR), LINKS, { seed })))
    expect(a).toBe(b)
    expect(a).not.toBe(c)
  })
  it('are quick to work out', () => {
    const start = performance.now()
    rushHour(plan(...FOUR, 'cache'), LINKS)
    expect(performance.now() - start).toBeLessThan(3000)
  })
})

describe('what the parts do', () => {
  const hour = (parts, options, scene = LINKS) => rushHour(plan(...parts), scene, options)
  const asked = (r, id, m = 30) => r.minutes[m].parts[id].asked
  const all = (r, id) => r.minutes.reduce((n, m) => n + m.parts[id].asked, 0)

  it('a database that’s too small is the jam', () => {
    const r = hour(FOUR)
    expect(r.jam.id).toBe('database-1')
    near(asked(r, 'database-1', 40), 1500, 0.15)
    expect(r.total.works).toBeLessThan(0.5)
  })
  it('a cache answers as often as Zipf’s law says', () => {
    // With room for the 1,000 most wanted of 100,000 things, and for ever: the share of those in all wishes.
    const scene = { ...LINKS, asks: [LINKS.asks[0]], things: { count: 1e5, skew: 1, kb: 1000 } }
    const { total } = hour([...FOUR, ['cache', { keep: 3600 }]], {}, { ...scene, people: 4000 })
    near(total.hits['cache-1'], Math.log(1001) / Math.log(100001), 0.02)
  })
  it('the longer a cache keeps something, the less the database has to do, and the older the answers get', () => {
    const scene = { ...LINKS, people: 2000, asks: [LINKS.asks[0], { ...LINKS.asks[1], changes: true }] }
    const [short, long] = [1, 600].map(keep => hour([...FOUR, ['cache', { keep }]], {}, scene))
    expect(all(short, 'database-1')).toBeGreaterThan(all(long, 'database-1') * 1.5)
    expect(long.total.stale).toBeGreaterThan(short.total.stale * 2)
    const forgets = hour([...FOUR, ['cache', { keep: 600, forget: 1 }]], {}, scene)
    expect(forgets.total.stale).toBeLessThan(long.total.stale / 20)
  })
  it('new things never make an answer old', () => expect(hour([...FOUR, 'cache']).total.stale).toBe(0))
  it('when something popular runs out, one asks and the others wait', () => {
    const scene = { ...LINKS, asks: [{ ...LINKS.asks[0], share: 1, readWork: 4 }], things: { count: 60, skew: 0.8, kb: 1 }, people: 3500 }
    const [many, one] = [0, 1].map(alone => hour([...FOUR, ['cache', { keep: 1, alone }]], {}, scene))
    expect(all(many, 'database-1')).toBeGreaterThan(all(one, 'database-1') * 1.8)
    near(all(one, 'database-1') / 60, 60, 0.15) // sixty things, each asked for once a second
    expect(one.total.works).toBe(1)
  })
  it('a cache that dies leaves everything to the database', () => {
    const r = hour([...FOUR, 'cache'], { broken: 'cache' })
    expect(r.broken).toBe('cache-1')
    expect(asked(r, 'database-1', 40)).toBeGreaterThan(asked(r, 'database-1', 30) * 1.3)
    expect(r.jam.id).toBe('database-1')
  })
  it('a server that breaks is skipped, and only what it was doing is lost', () => {
    const { total, minutes } = hour([...FOUR, 'cache'], { broken: 'server' })
    expect(total.works).toBeGreaterThan(0.999)
    expect(minutes[34].parts['server-1'].broken).toBeUndefined()
    expect(minutes[40].parts['server-1']).toMatchObject({ broken: true, asked: 0 })
    near(minutes[40].parts['server-2'].asked, (minutes[34].parts['server-2'].asked * 4) / 3, 0.15)
  })
  it('a copy only helps the database that it copies', () => {
    const both = plan(...FOUR, 'database', 'copy', 'copy')
    const works = drawing => rushHour(drawing, LINKS, { broken: 'database' }).total.works
    expect(works(change(both, 'copy-2', 'of', 'database-1'))).toBeLessThan(works(both) - 0.02)
  })
  it('breaks the database that has the fewest copies', () => expect(hour([...FOUR, 'database', 'copy'], { broken: 'database' }).broken).toBe('database-2'))
  it('without a balancer, one broken server is the end', () => expect(hour(['server', 'database'], { broken: 'server' }, { ...LINKS, people: 500 }).total.works).toBeLessThan(0.65))
  it('a copy takes over from a dead database, and without one, nothing can be written', () => {
    const [without, with_] = [[], ['copy']].map(more => hour([...FOUR, 'cache', ...more], { broken: 'database' }).total.works)
    expect(without).toBeLessThan(0.95)
    expect(with_).toBeGreaterThan(0.985)
  })
  it('copies share the reading, but every one of them has to write everything', () => {
    const scene = { ...LINKS, people: 2500, asks: [{ ...LINKS.asks[0], share: 0.2 }, { ...LINKS.asks[1], share: 0.8 }] }
    const [one, four] = [['copy'], ['copy', 'copy', 'copy', 'copy']].map(more => hour([...FOUR, ...more], {}, scene))
    expect(one.jam.id).toBe('database-1')
    expect(four.jam.id).toBe('database-1')
    expect(four.total.p95).toBeGreaterThan(1000)
    near(four.total.p95, one.total.p95, 0.15)
    const shards = hour([...FOUR, 'database'], {}, scene)
    expect(shards.total.p95).toBeLessThan(150)
    near(asked(shards, 'database-1'), asked(shards, 'database-2'), 0.15)
  })
  it('files come from next door, and no server hears of them', () => {
    const scene = { ...LINKS, people: 3000, distance: 150, asks: [{ id: 'picture', name: 'See a picture', share: 0.9, file: true, work: 2 }, { ...LINKS.asks[0], share: 0.1 }] }
    const [without, with_] = [[], ['cdn']].map(more => hour([...FOUR, ...more], {}, scene))
    expect(without.total.p50).toBeGreaterThan(150)
    expect(with_.total.p50).toBeLessThan(60)
    expect(asked(with_, 'server-1')).toBeLessThan(asked(without, 'server-1') / 5)
  })

  const ORDERS = { people: 600, asks: [{ id: 'order', name: 'Order', share: 1, writes: 1, later: true }], outside: { name: 'Mail service', can: 500, ms: 200 }, distance: 40 }
  const SHOP = ['balancer', 'server', 'server', 'database']
  it('work for somebody slow holds everybody up, and a queue lets them go', () => {
    const inline = hour([...SHOP, 'outside'], {}, ORDERS)
    expect(inline.jam.id).toBe('outside-1')
    expect(inline.total.p95).toBeGreaterThan(400)
    const queue = hour([...SHOP, 'outside', 'queue', 'worker', 'worker', 'worker', 'worker', 'worker'], {}, ORDERS)
    expect(queue.total.p95).toBeLessThan(120)
    expect(queue.total.jobs.lost).toBe(0)
    expect(queue.total.jobs.slowest).toBeGreaterThan(1)
    expect(queue.total.jobs.done).toBe(queue.total.jobs.made)
  })
  it('without a worker, the queue only grows', () => {
    const { total, minutes } = hour([...SHOP, 'outside', 'queue'], {}, ORDERS)
    expect(total.jobs.done).toBe(0)
    expect(minutes[59].parts['queue-1'].waiting).toBeGreaterThan(minutes[30].parts['queue-1'].waiting)
  })
  it('a worker that dies loses nothing', () => {
    const { total } = hour([...SHOP, 'outside', 'queue', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker'], { broken: 'worker' }, ORDERS)
    expect(total.jobs.made).toBe(total.jobs.done)
  })
  it('a mail service that is away for ten minutes stops everybody who waits for it, but not a queue', () => {
    const inline = hour([...SHOP, 'outside'], { broken: 'outside' }, ORDERS)
    expect(inline.broken).toBe('outside-1')
    expect(inline.total.works).toBeLessThan(0.85)
    const { total, minutes } = hour([...SHOP, 'outside', 'queue', 'worker', 'worker', 'worker', 'worker', 'worker'], { broken: 'outside' }, ORDERS)
    expect(total.works).toBeGreaterThan(0.999)
    expect(total.jobs.lost).toBe(0)
    expect(minutes.map(m => Boolean(m.parts['outside-1'].broken)).flatMap((b, m) => (b ? [m] : []))).toEqual([35, 36, 37, 38, 39, 40, 41, 42, 43, 44])
    const waits = m => minutes[m].parts['queue-1'].waiting
    expect(waits(44)).toBeGreaterThan(waits(34) * 2)
    expect(waits(59)).toBeLessThan(waits(44))
    expect(minutes[50].parts['worker-1'].busy).toBeGreaterThan(0.8)
  })
  it('something that everybody suddenly wants brings more people', () => {
    const r = hour([...FOUR, 'cache'], {}, { ...LINKS, hot: { from: 25, more: 0.5 } })
    near(r.minutes[30].parts['balancer-1'].asked, 8700, 0.1)
    expect(r.total.hits['cache-1']).toBeGreaterThan(0.88)
  })
})

describe('drawings', () => {
  it('new parts join those they usually talk to', () => {
    const d = plan('server', 'database')
    expect(d.tracks).toEqual([['people', 'server-1'], ['server-1', 'database-1']])
    const more = plan('server', 'database', 'server')
    expect(isJoined(more, 'people', 'server-2')).toBe(false) // People know one address.
    expect(isJoined(more, 'server-2', 'database-1')).toBe(true)
    const all = plan('server', 'database', 'server', 'balancer', 'cdn', 'cache', 'copy')
    expect(all.tracks.filter(([a]) => a === 'people')).toEqual([['people', 'cdn-1']])
    for (const [a, b] of [['cdn-1', 'balancer-1'], ['balancer-1', 'server-1'], ['balancer-1', 'server-2'], ['server-2', 'cache-1'], ['server-1', 'copy-1']]) expect(isJoined(all, a, b), `${a} ${b}`).toBe(true)
    expect(plan('server', 'balancer', 'cdn').tracks).toEqual(expect.arrayContaining([['people', 'cdn-1'], ['cdn-1', 'balancer-1'], ['balancer-1', 'server-1']]))
  })
  it('what’s taken away leaves the way open', () => {
    const all = plan('server', 'database', 'balancer', 'cdn', 'copy')
    const without = remove(remove(all, 'cdn-1'), 'balancer-1')
    expect(without.tracks).toContainEqual(['people', 'server-1'])
    expect(ofKind(remove(all, 'database-1'), 'copy')).toEqual([])
    expect(remove(all, 'people')).toBe(all)
  })
  it('people know one address, and a server many', () => {
    const d = plan('server', 'server', 'database')
    const moved = join(d, 'people', 'server-2')
    expect(moved.tracks.filter(([a]) => a === 'people')).toEqual([['people', 'server-2']])
    expect(isJoined(join(moved, 'people', 'server-2'), 'people', 'server-2')).toBe(false)
    expect(join(d, 'database-1', 'server-1')).toBe(d)
  })
  it('cost what the cards say', () => {
    expect(priceOf(plan('balancer', 'server', 'server', 'server', 'database'))).toBe(310)
    const strong = change(plan('database', 'copy'), 'database-1', 'size', 4)
    expect(strong.parts.map(p => price(p, strong.parts))).toEqual([0, 450, 450])
    expect(can(strong.parts[2], strong.parts, LINKS)).toBe(6000)
  })
  it('survive being saved, and leave out what makes no sense', () => {
    const d = plan('balancer', 'server', 'database', ['cache', { keep: 60, alone: 1 }], 'copy')
    expect(readDrawing(writeDrawing(d))).toEqual(d)
    for (const text of ['', '{', 'null', '[]', '{"parts":[]}', '{"parts":[{"id":"server-1","kind":"server"}],"tracks":[]}', '{"parts":3,"tracks":[]}']) expect(readDrawing(text), text).toBe(null)
    const odd = readDrawing(JSON.stringify({ parts: [{ id: 'people', kind: 'people' }, { id: 'cache-1', kind: 'cache', keep: 'for ever', room: 99 }, { id: 'copy-1', kind: 'copy', of: 'database-9' }, { id: 'x', kind: 'constructor' }, { id: '<b>', kind: 'server' }, null], tracks: [['people', 'cache-1'], ['people'], null, ['cache-1', 'nobody']] }))
    expect(odd).toEqual({ parts: [{ id: 'people', kind: 'people' }, { id: 'cache-1', kind: 'cache', keep: 600, room: 1, forget: 0, alone: 0 }], tracks: [] })
  })
  it('have an end', () => {
    let d = EMPTY
    for (let i = 0; i < 40; i++) d = add(d, 'server')
    expect(d.parts).toHaveLength(MOST)
    expect(writeDrawing(plan(...Array(9).fill('server'), ...Array(9).fill('cache'), ...Array(5).fill('database'))).length).toBeLessThan(10_000)
  })
  it('can be read out', () => {
    const d = plan('balancer', 'server', 'server', 'database', 'cache')
    expect(nameOf(d, 'server-2')).toBe('Server 2')
    expect(inWords(d)).toContain('Server 1 asks Database, Cache. Machine: Normal.')
  })
})

describe('goals', () => {
  const mark = (parts, tests, scene = LINKS) => grade({ level: { scene, tests }, code: writeDrawing(typeof parts === 'object' && !Array.isArray(parts) ? parts : plan(...parts)) })
  const SKETCH = [fast(95, 200), working(999), atMost(500), breaking('server')]

  it('are those of the sketch: too slow at first, and then a cache and one more server', async () => {
    const before = await mark(FOUR.slice(1), SKETCH) // no balancer
    expect(before.ok).toBe(false)
    const first = await mark(['balancer', 'server', 'server', 'server', 'database'], SKETCH)
    expect(first.tests.map(t => t.ok)).toEqual([false, false, true, false])
    expect(first.tests[0].message).toMatch(/The jam is at the database: it can do 1,500 a second/)
    const three = await mark(['balancer', 'server', 'server', 'server', 'database', 'cache'], SKETCH)
    expect(three.tests.map(t => t.ok)).toEqual([true, true, true, false])
    expect(three.play.broken).toBe('server-1') // This is the hour worth looking at.
    const good = await mark([...FOUR, 'cache'], SKETCH)
    expect(good.ok, JSON.stringify(good.tests)).toBe(true)
    expect(good.tests.map(t => t.chip)).toEqual([expect.stringMatching(/^\d\d ms$/), expect.stringMatching(/^(999|1000)$/), '$415', '999'])
    const rich = await mark([...FOUR, 'copy', 'copy', 'copy', 'copy', 'cache'], SKETCH)
    expect(rich.tests.find(t => !t.ok).message).toMatch(/too much/)
  })
  it('have an answer for every odd drawing', async () => {
    const says = async (d, scene, tests = [working(999), breaking('server'), needed(), roomy(80), fresh(10)]) => (await mark(d, tests, scene)).tests.map(t => t.message).join(' | ')
    expect(await says(EMPTY)).toMatch(/No track leads from People to a server/)
    expect(await says(['server'])).toMatch(/no track to a database/)
    expect(await says(['balancer', 'database'])).toMatch(/No track leads from People to a server/)
    expect(await says(['cache', 'copy', 'worker', 'queue'])).toMatch(/no server in your drawing/)
    expect(await says(['balancer', 'server', 'database', 'server', 'queue'])).toMatch(/Nobody asked Queue/)
    expect(await says(join(plan('cdn', 'server', 'database'), 'cdn-1', 'server-1'))).toMatch(/No track/)
    const ORDERS = { people: 100, asks: [{ id: 'order', name: 'Order', share: 1, writes: 1, later: true }], outside: { name: 'Mail service', can: 500, ms: 200 } }
    const mail = [soon('e-mail', 10)]
    expect(await says(['server', 'database'], ORDERS, mail)).toMatch(/never sent, as nobody was told to/)
    expect(await says(['server', 'database', 'outside', 'queue'], ORDERS, mail)).toMatch(/nobody takes them out/)
    expect(await says(['outside'], ORDERS, mail)).toMatch(/Not one e-mail/)
  })
  it('say so if a drawing can’t be read', async () => {
    expect((await grade({ level: { scene: LINKS, tests: SKETCH }, code: 'oops' })).error.message).toMatch(/can’t be read/)
    expect(player('{', LINKS)).toBe(null)
  })
  it('can be left out, to look at an hour with something broken', async () => {
    const { play } = await run({ level: { scene: LINKS }, code: writeDrawing(plan(...FOUR, 'cache')), broken: 'server-3' })
    expect(play.broken).toBe('server-3')
    expect(play.minutes).toHaveLength(60)
  })
})

describe('the picture', () => {
  const [big] = [plan('balancer', ...Array(8).fill('server'), 'database', 'copy', 'copy', 'cache', 'queue', 'worker', 'worker', 'cdn')]
  const ALL = { ...LINKS, asks: [...LINKS.asks, { id: 'mail', name: 'Send a mail', share: 0.1, later: true }] }

  it.each([[false], [true]])('has a place for every part, and no two at the same one (on a phone: %s)', upright => {
    for (const d of [EMPTY, plan('server'), plan(...FOUR, 'cache'), big]) {
      const at = layout(d, upright)
      const spots = d.parts.map(p => at.places[p.id])
      for (const { x, y } of spots) {
        expect(Math.min(x, y)).toBeGreaterThan(0)
        expect(x + at.w).toBeLessThan(at.width)
        expect(y + at.h).toBeLessThan(at.height)
      }
      for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) expect(Math.abs(a.x - b.x) >= at.w || Math.abs(a.y - b.y) >= at.h).toBe(true)
      for (const [a, b] of d.tracks) expect(pathOf(at, a, b, 1, 2)).toMatch(/^M[\d.-]+ [\d.-]+C([\d.-]+ ){5}[\d.-]+$/)
    }
  })
  it('fits on a phone', () => expect(layout(big, true).width).toBeLessThan(400))
  it('reads from the people to the data', () => {
    const at = layout(big)
    const row = ['people', 'cdn-1', 'balancer-1', 'server-1', 'cache-1', 'worker-1'].map(id => at.places[id].x)
    expect(row).toEqual([...row].sort((a, b) => a - b))
  })
  it('only has rails for what really runs there', () => {
    const lanes = (a, b) => lanesOf(big, ALL, [a, b])
    expect(lanes('people', 'cdn-1')).toEqual([0, 1, 2])
    expect(lanes('server-1', 'cache-1')).toEqual([0])
    expect(lanes('server-1', 'database-1')).toEqual([0, 1])
    expect(lanes('server-1', 'queue-1')).toEqual([2])
  })
  it('shows more trains where more is going on, and none where nothing is', () => {
    expect([0, 1, 100, 1000, 5000].map(n => trains(n, 5000))).toEqual([0, 1, 1, 2, 4])
  })
  it('stops at the minute with the longest line, or in the middle of rush hour', () => {
    const jam = rushHour(plan(...FOUR), LINKS)
    const minute = bestMinute(jam)
    const line = m => jam.minutes[m].parts['database-1'].waiting
    expect(line(minute)).toBeGreaterThan(Math.max(...jam.minutes.map((_, m) => line(m))) * 0.96)
    expect(minute).toBeGreaterThan(30)
    expect(bestMinute(rushHour(plan(...FOUR, 'cache'), LINKS))).toBe(40)
  })
  it('has a price and a word for every part', () => {
    for (const [kind, p] of Object.entries(PARTS)) if (!['people', 'outside'].includes(kind)) expect(p, kind).toMatchObject({ name: expect.any(String), about: expect.any(String), price: expect.any(Number) })
  })
})

describe('what they see after an evening', () => {
  const level = { scene: LINKS, checks: [{ ...fast(95, 200), group: 'works' }, { ...breaking('server'), group: 'works' }, { ...roomy(20), group: 'tidy' }, { ...working(999, { hot: { from: 25, more: 1 } }), name: 'hot', group: 'rule' }] }
  const marks = (...parts) => grade({ level, files: { 'system.json': writeDrawing(plan(...parts)) } })

  it('is the evening that went wrong, and what they read is about the same one', async () => {
    const jam = await marks(...FOUR)
    expect(jam).toMatchObject({ ok: false, missed: 'works' })
    expect(jam.play).toEqual(jam.usual)
    expect(jam.tests.filter(t => t.waiting).map(t => t.name)).toEqual(['hot'])
    const alone = await marks('balancer', 'server', 'server', 'server', 'database', 'cache')
    expect(alone).toMatchObject({ missed: 'works', message: expect.stringMatching(/2,500 a second|worked/) })
    expect(alone.play.broken).toMatch(/^server-/)
    const printed = await marks(...FOUR, 'cache')
    expect(printed).toMatchObject({ missed: 'rule' })
    expect(printed.play.minutes[40].people).toBeGreaterThan(printed.usual.minutes[40].people * 1.8)
    // Only once everything else is fine, it’s about the points for tidiness.
    expect(await marks(...FOUR, 'server', 'server', ['cache', { keep: 3600 }])).toMatchObject({ ok: false, missed: 'tidy', play: { broken: null } })
  })
  it('may be about other people than the lesson’s own', async () => {
    const lesson = { scene: { ...LINKS, people: 10 }, visual: { scene: { ...LINKS, people: 3000 } } }
    const code = writeDrawing(plan('server'))
    expect((await run({ level: lesson, code })).play.minutes[40].people).toBeLessThan(20)
    expect((await run({ level: lesson, code, example: true })).play.minutes[40].people).toBeGreaterThan(2500)
  })
})
