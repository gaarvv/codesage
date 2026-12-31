// Programs with a line that stays open (SseEmitter). Each plays the same scene with real Spring Boot and with ours,
// and everything it says must be the same. A play gets { http, listen, forward, stop, say }.
const BASE = more => `
record News(int number, String text) {}
@RestController class Radio {
  private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();
  private final List<String> diary = new CopyOnWriteArrayList<>();
  @GetMapping("/live") SseEmitter live(@RequestHeader(value = "Last-Event-ID", required = false) String last) throws IOException {
    SseEmitter line = new SseEmitter(0L);
    line.onCompletion(() -> { diary.add("completed"); lines.remove(line); });
    line.onError(e -> diary.add("error " + e.getClass().getSimpleName()));
    line.onTimeout(() -> diary.add("timeout"));
    if (!"none".equals(last)) line.send(SseEmitter.event().comment("since " + last));
    lines.add(line);
    return line;
  }
  @PostMapping("/news") List<String> news(@RequestBody News news) {
    List<String> out = new ArrayList<>();
    for (SseEmitter line : lines) {
      try { line.send(SseEmitter.event().id("" + news.number()).name("news").data(news)); out.add("sent"); }
      catch (IOException e) { out.add(e.getClass().getSimpleName() + ": " + e.getMessage()); }
      catch (IllegalStateException e) { out.add("ISE " + e.getMessage()); }
    }
    return out;
  }
  @PostMapping("/end") void end() { lines.forEach(SseEmitter::complete); }
  @PostMapping("/break") void broken() { lines.forEach(l -> l.completeWithError(new IllegalStateException("Broken"))); }
  @GetMapping("/diary") List<String> diary() { return List.of(String.join(",", diary), "lines " + lines.size()); }
  @GetMapping("/short") SseEmitter short_() throws IOException { SseEmitter l = new SseEmitter(900L); l.onTimeout(() -> diary.add("timeout")); l.onCompletion(() -> diary.add("completed")); l.send("hello"); return l; }
  @GetMapping("/once") SseEmitter once() throws IOException {
    SseEmitter l = new SseEmitter();
    l.send("plain"); l.send(new News(1, "Größe")); l.send(12); l.send("two\\nlines"); l.send(List.of("a", "b"));
    l.send(SseEmitter.event().comment("still here")); l.send(SseEmitter.event().reconnectTime(3000).data("x")); l.send(SseEmitter.event().name("n").data("a").data("b"));
    l.send(SseEmitter.event().id("7").name("bare"));
    l.send(new News(2, "json"), MediaType.APPLICATION_JSON);
    l.complete();
    return l;
  }
  @GetMapping("/after") String after() throws IOException { SseEmitter l = new SseEmitter(); l.complete(); try { l.send("x"); return "sent"; } catch (IllegalStateException e) { return e.getMessage(); } }
  @GetMapping("/afterError") String afterError() throws IOException { SseEmitter l = new SseEmitter(); l.completeWithError(new IllegalArgumentException("No")); try { l.send("x"); return "sent"; } catch (IllegalStateException e) { return e.getMessage(); } }
  @GetMapping("/entity") ResponseEntity<SseEmitter> entity() throws IOException { SseEmitter l = new SseEmitter(); l.send("x"); l.complete(); return ResponseEntity.ok().header("X-Way", "in").body(l); }
  @GetMapping("/throws") SseEmitter thrown() { throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No such line"); }
  @GetMapping("/erronce") SseEmitter erronce() throws IOException { SseEmitter l = new SseEmitter(); l.send("x"); l.completeWithError(new IllegalStateException("Broken")); return l; }
  @GetMapping("/errempty") SseEmitter errempty() throws IOException { SseEmitter l = new SseEmitter(); l.completeWithError(new IllegalStateException("Broken")); return l; }
  @GetMapping("/str") String str() { return new SseEmitter(5L).getTimeout() + " " + new SseEmitter().getTimeout(); }
  ${more}
}`
export const LINES = [
  { name: 'silent', code: BASE(''), play: async t => { try { await t.listen('/live', { headers: { 'Last-Event-ID': 'none' } }); t.say('open') } catch (e) { t.say(String(e.message ?? e)) } } },
  { name: 'sending', code: BASE(''), play: async t => {
    const l = await t.listen('/live')
    t.say(l.status, l.headers['content-type'])
    t.say((await t.http('POST', '/news', { body: { number: 1, text: 'Hi' } })).body, await l.heard())
    const m = await t.listen('/live', { headers: { 'Last-Event-ID': '1' } })
    t.say((await t.http('POST', '/news', { body: { number: 2, text: 'Ho' } })).body, await l.heard(), await m.heard())
    await m.leave(); await t.forward(100)
    for (const n of [3, 4, 5, 6]) { t.say((await t.http('POST', '/news', { body: { number: n, text: 'x' } })).body); await t.forward(80) }
    t.say((await t.http('GET', '/diary')).body)
    await t.http('POST', '/end')
    t.say(await l.isOpen(), (await t.http('GET', '/diary')).body)
  } },
  { name: 'nobody is taken off the list', code: BASE('').replace('lines.remove(line);', ''), play: async t => {
    const l = await t.listen('/live'); await l.leave(); await t.forward(100)
    for (const n of [1, 2, 3, 4]) { t.say((await t.http('POST', '/news', { body: { number: n, text: 'x' } })).body); await t.forward(80) }
    t.say((await t.http('GET', '/diary')).body)
  } },
  { name: 'at once', code: BASE(''), play: async t => {
    const l = await t.listen('/once'); t.say(l.status, await l.heard(), await l.isOpen())
    const p = await t.http('GET', '/once'); t.say(p.status, p.headers['content-type'], p.body)
    for (const u of ['/after', '/afterError', '/str', '/throws']) { const r = await t.http('GET', u); t.say(u, r.status, r.body?.error ?? r.body) }
    for (const u of ['/entity', '/erronce', '/errempty', '/throws']) { try { const r = await t.listen(u); t.say(u, r.status, r.headers['content-type'], r.headers['x-way'], await r.heard(), await r.isOpen()) } catch (e) { t.say(u, 'failed', e.message) } }
    const s = await t.listen('/short'); t.say(await s.heard(), await s.isOpen()); await t.forward(2500); t.say(await s.isOpen(), await s.heard(), (await t.http('GET', '/diary')).body)
  } },
  { name: 'error and stop', code: BASE(''), play: async t => {
    const l = await t.listen('/live'); await t.http('POST', '/break'); t.say(await l.isOpen(), await l.heard(), (await t.http('GET', '/diary')).body)
    const k = await t.listen('/live'); const ms = await t.stop(); t.say('stopped at once', ms < 1500, 'after 30 s', ms > 25_000, await k.isOpen())
  } },
  { name: 'stop politely', code: BASE('@EventListener void bye(ContextClosedEvent e) { lines.forEach(l -> { try { l.send(SseEmitter.event().name("bye").data("Back soon")); } catch (IOException x) {} l.complete(); }); }'), play: async t => {
    const k = await t.listen('/live'); const ms = await t.stop(); t.say('stopped at once', ms < 1500, 'after 30 s', ms > 25_000, await k.isOpen(), await k.heard())
  } },
  { name: 'stop too late', settings: { 'spring.lifecycle.timeout-per-shutdown-phase': '3s' }, code: BASE('@PreDestroy void bye() { lines.forEach(l -> { try { l.send(SseEmitter.event().name("bye").data("Back soon")); } catch (Exception x) {} l.complete(); }); }'), play: async t => {
    const k = await t.listen('/live'); const ms = await t.stop(); t.say('stopped at once', ms < 1500, 'after 30 s', ms > 25_000, await k.isOpen(), await k.heard())
  } },
  ...[['true'], ['false']].map(([view]) => ({ name: 'pool, open-in-view=' + view, settings: { 'spring.jpa.open-in-view': view, 'spring.datasource.hikari.maximum-pool-size': 2, 'spring.datasource.hikari.connection-timeout': 500 }, code: `
@Entity class Band { @Id Long id; String name; }
interface Bands extends JpaRepository<Band, Long> {}
@RestController class Radio {
  private final Bands bands; private final List<SseEmitter> lines = new CopyOnWriteArrayList<>();
  Radio(Bands bands) { this.bands = bands; }
  @GetMapping("/live") SseEmitter live() throws IOException { SseEmitter l = new SseEmitter(0L); l.send(bands.count()); lines.add(l); return l; }
  @GetMapping("/bands") long count() { return bands.count(); }
  @PostMapping("/end") void end() { lines.forEach(SseEmitter::complete); }
}`, play: async t => {
    const a = await t.listen('/live'); t.say((await t.http('GET', '/bands')).status)
    const b = await t.listen('/live'); t.say((await t.http('GET', '/bands')).status); t.say(await b.heard())
    let c; try { c = await t.listen('/live'); t.say('third', c.status, await c.heard()) } catch (e) { t.say(e.message) }
    await a.leave(); await t.forward(300); t.say((await t.http('GET', '/bands')).status)
    await t.http('POST', '/end'); await t.forward(200); t.say((await t.http('GET', '/bands')).status)
  } })),
]
