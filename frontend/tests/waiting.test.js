// wait(), notify() and notifyAll(): somebody waits inside a lock, and somebody else calls.
import { describe, expect, it } from 'vitest'
import { grade, run } from '../src/engine/springEngine.js'

const BOX = `@RestController
class Box {
  private final List<String> songs = new ArrayList<>();

  @PostMapping("/songs/{title}")
  synchronized void put(@PathVariable String title) {
    songs.add(title);
    notifyAll();
  }

  @GetMapping("/songs")
  synchronized List<String> take(@RequestParam long wait) throws InterruptedException {
    long until = System.currentTimeMillis() + wait;
    while (songs.isEmpty()) {
      long left = until - System.currentTimeMillis();
      if (left <= 0) {
        return List.of();
      }
      wait(left);
    }
    return List.copyOf(songs);
  }
}`
const level = (code, ...tests) => ({ level: { id: 'x', kind: 'spring', file: 'Box.java', solution: code, tests }, code })
const ok = async (code, ...tests) => { const r = await grade(level(code, ...tests)); return r.tests.map(t => t.message ?? 'ok') }
const complaint = async code => (await run({ code })).error

describe('waiting for a signal', () => {
  it('ends as soon as somebody calls', async () => {
    expect(await ok(BOX, { name: 'a', run: async t => {
      const [first, second] = await t.meanwhile(['GET', '/songs?wait=5000'], [['POST', '/songs/Diana']])
      t.assert.equal([first.status, first.body, second.status], [200, ['Diana'], 200])
      if (first.ms > 1000) return Promise.reject(new Error(`took ${first.ms} ms`))
    } })).toEqual(['ok'])
  })
  it('ends when time is up', async () => {
    expect(await ok(BOX, { name: 'a', run: async t => {
      const r = await t.http('GET', '/songs?wait=5000')
      t.assert.equal([r.body, r.ms], [[], 5000])
    } })).toEqual(['ok'])
  })
  it('gives the lock back meanwhile, in every order', async () => {
    const heard = []
    const two = { name: 'a', run: async t => t.together({
      start: own => own,
      callers: [['The reader', async own => own.http('GET', '/songs?wait=1000')], ['The writer', async own => own.http('POST', '/songs/Diana')]],
      judge: ([a]) => { heard.push(a.value.ms < 1000 ? a.value.body.join() : 'too late'); return null },
    }) }
    expect(await ok(BOX, two)).toEqual(['ok'])
    expect(new Set(heard)).toEqual(new Set(['Diana', 'too late']))
    expect(heard.filter(h => h === 'Diana').length).toBeGreaterThan(2)
  })
  it('needs the lock', async () => {
    const r = await ok(BOX.replace('  synchronized void put', '  void put'), { name: 'a', run: async t => { const r = await t.http('POST', '/songs/Diana'); t.assert.equal(r.status, 200) } })
    expect(r[0]).toMatch(/IllegalMonitorStateException: current thread is not owner/)
  })
  it('says so if nobody ever calls', async () => {
    const r = await ok(BOX.replace('wait(left)', 'wait()'), { name: 'a', run: async t => { await t.http('GET', '/songs?wait=10') } })
    expect(r[0]).toMatch(/waits for a notifyAll\(\) that never comes/)
  })
  it('can be interrupted, and Java wants that dealt with', async () => {
    expect((await complaint(BOX.replace(' throws InterruptedException', ''))).message).toMatch(/wait\(\) can throw InterruptedException, and nobody deals with it here/)
  })
})

it('a method of your own may be called notify, too', async () => {
  const r = await run({ code: 'class Main { void notify(String who) { System.out.println("hello " + who); } public static void main(String[] args) { new Main().notify("Ann"); CRC32 sum = new CRC32(); sum.update("123456789".getBytes()); System.out.println(Long.toHexString(sum.getValue())); } }' })
  expect(r.error).toBeUndefined()
  expect(r.logs.map(l => l.text)).toEqual(['hello Ann', 'cbf43926'])
})
