// Answers that don't end: server-sent events, in checks, between services, and in the page beside the editor.
// How SseEmitter behaves is compared with a real Spring Boot: npm run check:spring -- lines
import { describe, expect, it } from 'vitest'
import * as engine from '../src/engine/springEngine.js'
import { eventsIn, listener, SILENT } from '../src/engine/sse.js'
import { LINES } from './spring-boot/line-probes.mjs'
import { startApp } from '../src/engine/spring/app.js'

const RADIO = `@RestController class Radio {
  private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();
  @GetMapping("/live") SseEmitter live(@RequestHeader(value = "Last-Event-ID", required = false) String last) throws IOException {
    SseEmitter line = new SseEmitter(0L);
    line.onCompletion(() -> lines.remove(line));
    if (!"quiet".equals(last)) line.send(SseEmitter.event().comment("since " + last));
    lines.add(line);
    return line;
  }
  @PostMapping("/news") int news(@RequestBody String text) {
    for (SseEmitter line : lines) {
      try { line.send(SseEmitter.event().id("7").name("news").data(text)); } catch (IOException e) { System.out.println("gone"); }
    }
    return lines.size();
  }
  @EventListener(ContextClosedEvent.class) void bye() { lines.forEach(SseEmitter::complete); }
}`
const files = { 'Radio.java': RADIO }
const graded = async (run, level = {}) => (await engine.grade({ level: { tests: [{ name: 'it', run }], ...level }, files: level.services ? { 'radio/Radio.java': RADIO } : files })).tests[0]

describe('what arrives', () => {
  it('is read as a browser does it', () => {
    expect(eventsIn(':hi\n\nid:7\nevent:news\ndata: {"a":1}\n\ndata: two\ndata: lines\nretry:3000\n\ndata: not finished')).toEqual([
      { comment: 'hi' }, { id: '7', event: 'news', data: { a: 1 } }, { data: 'two\nlines', retry: '3000' },
    ])
  })
  it('is known to a program with every probe that real Spring Boot was asked', async () => {
    for (const p of LINES) {
      const app = startApp([{ name: 'App.java', code: p.code }], { settings: p.settings })
      const said = []
      await p.play({ http: async (...a) => app.request(...a), listen: listener(async (...a) => app.request(...a), []), forward: ms => app.forward(ms), stop: () => app.stop(), say: (...x) => said.push(x) }).catch(e => said.push([`It breaks off: ${e.message}`]))
      expect(said.length, p.name).toBeGreaterThan(0)
      expect(said.flat().filter(s => /breaks off/.test(s)), p.name).toEqual([])
    }
  })
})

describe('a check that listens', () => {
  it('hears each event, and the learner sees them', async () => {
    const outcome = await graded(async t => {
      const line = await t.listen('/live', { headers: { 'Last-Event-ID': '3' } })
      await t.http('POST', '/news', { rawBody: 'hello' })
      t.assert.equal(await line.heard(), [{ comment: 'since 3' }, { id: '7', event: 'news', data: 'hello' }], 'what came')
    })
    expect(outcome).toMatchObject({ ok: true })
    expect(outcome.trace.map(s => s.gave ?? s.reply)).toContain('a comment: since 3, then news (7) "hello"')
  })
  it('complains if nothing is sent at once, because the browser would wait for ever', async () => {
    expect(await graded(t => t.listen('/live', { headers: { 'Last-Event-ID': 'quiet' } }))).toMatchObject({ ok: false, message: expect.stringContaining(SILENT.slice(0, 40)) })
  })
  it('can close the page, and then the app finds out a little later', async () => {
    expect(await graded(async t => {
      const line = await t.listen('/live')
      await line.leave()
      const counts = []
      for (const n of [1, 2, 3]) { counts.push((await t.http('POST', '/news', { rawBody: `${n}` })).body); await t.forward(50) }
      t.assert.equal(counts, [1, 1, 0], 'how many lines there are after each piece of news')
    })).toMatchObject({ ok: true })
  })
  it('works between services as well, and a service that stops says goodbye', async () => {
    expect(await graded(async t => {
      const line = await t.listen('/live')
      await t.http('POST', '/news', { rawBody: 'hello' })
      t.assert.equal((await line.heard()).map(e => e.data ?? e.comment), ['since null', 'hello'], 'what came')
      await t.stop('radio')
      t.assert.equal(await line.isOpen(), false, 'whether the line is open')
    }, { services: ['radio'] })).toMatchObject({ ok: true })
  })
})

describe('the page beside the editor', () => {
  const sse = { accept: 'text/event-stream' }
  it.each([['one app', {}, files], ['services', { services: ['radio'] }, { 'radio/Radio.java': RADIO }]])('keeps a line open to %s, and asks for what’s new', async (_, level, all) => {
    expect(await engine.open({ level, files: all })).toMatchObject({ ok: true })
    const opened = await engine.ask({ method: 'GET', url: '/live', headers: sse })
    expect(opened).toMatchObject({ status: 200, line: 1, open: true, events: [{ comment: 'since null' }] })
    await engine.ask({ method: 'POST', url: '/news', headers: {}, body: 'hello' })
    expect((await engine.ask({ line: 1 })).events).toEqual([{ id: '7', event: 'news', data: 'hello' }])
    expect((await engine.ask({ line: 1 })).events).toEqual([])
    await engine.ask({ left: 1 })
    expect(await engine.ask({ line: 1 })).toMatchObject({ events: [], open: false })
    for (let n = 0; n < 3; n++) await engine.ask({ method: 'POST', url: '/news', headers: {}, body: 'x' })
    expect((await engine.ask({ method: 'POST', url: '/news', headers: {}, body: 'x' })).text).toBe('0')
  })
})
