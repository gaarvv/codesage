// The app beside the editor: the learner's code keeps running, and answers one page.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { inLanguage } from '../src/content/language.js'
import { loadCourse } from '../src/content/load.js'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'
import { inOrder } from '../src/engine/sources.js'
import { framed } from '../src/engine/window.js'

const course = await loadCourse('design')
const park = language => inLanguage(course.get('design-m1-build'), language)
const send = (engine, method, url, body) => engine.ask({ method, url, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
const read = answer => ({ ...answer, body: answer.text && JSON.parse(answer.text) })

describe.each([['Java', spring, 'java'], ['JavaScript', node, 'js']])('an open app in %s', (_, engine, language) => {
  const level = park(language)
  const files = level.solution
  const get = async (...request) => read(await send(engine, ...request))

  it('remembers what happened between two requests', async () => {
    expect(await engine.open({ level, files })).toEqual({ ok: true })
    expect(await get('POST', '/api/cars', { plate: 'AB-12' })).toMatchObject({ status: 201, body: { number: 1, plate: 'AB-12', since: 8 } })
    const now = await get('GET', '/api/park')
    expect(now).toMatchObject({ status: 200, body: { free: 11 }, logs: [] })
    expect(now.headers['content-type']).toMatch(/^application\/json/)
    expect(await get('POST', '/api/cars', { plate: 'AB-12' })).toMatchObject({ status: 409, body: { error: 'AB-12 is inside already' } })
  })
  it('isn’t disturbed by checks that run in between, and forgets everything when it’s opened again', async () => {
    await engine.open({ level, files })
    await get('POST', '/api/cars', { plate: 'AB-12' })
    expect(await engine.grade({ level, files })).toMatchObject({ ok: true })
    expect((await get('GET', '/api/park')).body.free).toBe(11)
    await engine.open({ level, files })
    expect((await get('GET', '/api/park')).body.free).toBe(12)
  })
  it('says why code doesn’t start, and then has no app', async () => {
    const [name] = Object.keys(files).filter(f => /ticket/i.test(f))
    const outcome = await engine.open({ level, files: { ...files, [name]: 'class {' } })
    expect(outcome).toMatchObject({ ok: false, error: { file: name, message: expect.stringMatching(/\w/) } })
    expect(await send(engine, 'GET', '/api/park')).toEqual({ gone: true })
  })
  it('hands over what the code prints, once', async () => {
    const [name] = Object.keys(files).filter(f => /car-?park/i.test(f))
    const loud = { ...files, [name]: files[name].replace(/(free\(\) \{\n)/, `$1    ${language === 'java' ? 'System.out.println("counting");' : 'console.log("counting")'}\n`) }
    await engine.open({ level, files: loud })
    expect((await send(engine, 'GET', '/api/park')).logs.map(l => l.text)).toEqual(['counting'])
    expect((await send(engine, 'GET', '/api/nothing')).logs).toEqual([])
  })
  it('answers 404 for a path that isn’t there', async () => {
    await engine.open({ level, files })
    expect(await send(engine, 'GET', '/api/nothing')).toMatchObject({ status: 404 })
  })
})

it('leaves out what is only there for the checks, like a clock that stands still', async () => {
  const time = { name: 'Time.java', code: 'interface Time { long now(); }\n\n@Component\nclass RealTime implements Time {\n  public long now() { return 7; }\n}\n' }
  const judge = { name: 'Judge.java', code: '@Component\n@Primary\nclass Still implements Time {\n  public long now() { return 0; }\n}\n', forChecks: true }
  const files = { 'App.java': '@RestController\nclass App {\n  private final Time time;\n  App(Time time) { this.time = time; }\n  @GetMapping("/time")\n  long time() { return time.now(); }\n}\n' }
  const tests = [{ name: 'The judge is there', run: async t => { if ((await t.http('GET', '/time')).body !== 0) throw new Error('It isn’t') } }]
  expect(await spring.grade({ level: { given: [time, judge], tests }, files })).toMatchObject({ ok: true })
  await spring.open({ level: { given: [time, judge] }, files })
  expect(await send(spring, 'GET', '/time')).toMatchObject({ status: 200, text: '7' })
})

it('gives up on a request that gets no answer, and answers the next one', async () => {
  const level = { kind: 'node', given: [{ name: 'app.js', code: 'const app = require("express")()\napp.get("/slow", () => {})\napp.get("/quick", (req, res) => res.json(1))\nmodule.exports = app' }] }
  await node.open({ level, files: {} })
  await expect(send(node, 'GET', '/slow')).rejects.toThrow('GET /slow never got a response')
  expect(await send(node, 'GET', '/quick')).toMatchObject({ status: 200, text: '1' })
}, 10_000)

describe('the page side', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules() })

  /** A worker made of a function. A message it doesn't answer is an endless loop. */
  async function withWorker(answer) {
    const made = []
    vi.stubGlobal('Worker', class {
      constructor() { this.seen = []; made.push(this) }
      postMessage(message) {
        this.seen.push(message.action)
        const result = answer(message, made.length, this)
        if (result !== undefined) queueMicrotask(() => this.onmessage({ data: { id: message.id, result } }))
      }
      terminate() { this.ended = true }
    })
    return { made, ...await import('../src/engine/client.js'), ...await import('../src/engine/window.js') }
  }

  it('stops an app that hangs, says so, and starts it again for the next click', async () => {
    vi.useFakeTimers()
    const { made, openWindow } = await withWorker((m, number, worker) => {
      if (m.action === 'open') worker.open = true
      if (m.action !== 'ask') return m.action === 'open' ? { ok: true } : true
      if (m.url === '/loop') return undefined
      return worker.open ? { status: 200, text: String(number) } : { gone: true }
    })
    let lost = 0
    const app = openWindow('spring', 'design-m1-build', {}, () => { lost++ })
    expect(await app.ready).toEqual({ ok: true })
    expect(await app.ask({ method: 'GET', url: '/' })).toEqual({ status: 200, text: '1' })

    const hangs = expect(app.ask({ method: 'GET', url: '/loop' })).rejects.toThrow('ran for too long')
    await vi.advanceTimersByTimeAsync(6100)
    await hangs
    expect(made).toHaveLength(1)
    expect(made[0].ended).toBe(true)

    // Two clicks at once: one of them opens the app again, for both.
    expect(await Promise.all([app.ask({ url: '/' }), app.ask({ url: '/' })])).toEqual([{ status: 200, text: '2' }, { status: 200, text: '2' }])
    expect(made[1].seen.filter(a => a === 'open')).toHaveLength(1)
    expect(lost).toBe(1)
  })
  it('keeps the results so far when a check never ends, and says which one it was', async () => {
    vi.useFakeTimers()
    const checks = ['The sum is right', 'Everybody is even', 'It says no'].map(name => ({ name, group: 'works' }))
    const { grade, made } = await withWorker((m, number, worker) => {
      if (m.action !== 'grade') return true
      const beat = halfway => worker.onmessage({ data: { id: m.id, beat: halfway } })
      inOrder(checks, async c => (c === checks[1] ? new Promise(() => {}) : { name: c.name, group: c.group, ok: false, message: 'Not 5.' }), beat)
      return undefined
    })
    const result = grade('node', 'design-m2-build', {})
    await vi.advanceTimersByTimeAsync(20_000)
    expect((await result).tests).toMatchObject([
      { name: 'The sum is right', ok: false, message: 'Not 5.' },
      { name: 'Everybody is even', ok: false, message: expect.stringContaining('This never ended') },
      { name: 'It says no', ok: false, waiting: true },
    ])
    expect(made[0].ended).toBe(true)
  })
  it('answers a page that numbers its requests itself', async () => {
    const { openWindow } = await withWorker(m => (m.action === 'ask' ? { status: 200, text: Object.keys(m).sort().join() } : m.action === 'open' ? { ok: true } : true))
    const app = openWindow('node', 'design-m1-build', {}, () => {})
    const answer = await Promise.race([app.ask({ type: 'ask', id: 1, action: 'open', method: 'GET', url: '/', headers: {}, body: undefined }), new Promise(r => setTimeout(r, 500, 'no answer'))])
    expect(answer).toEqual({ status: 200, text: 'action,body,headers,id,method,url' })
  })
  it('puts its own fetch in front of everything else on the page', () => {
    const html = framed(park('js').page)
    expect(html.indexOf('window.fetch =')).toBeGreaterThan(0)
    expect(html.indexOf('window.fetch =')).toBeLessThan(html.indexOf('<style>'))
    expect(html).toContain(park('js').page.split('<head>')[1])
  })
})
