// Work in the background: what happens to it when an app stops, and that it can pause in the middle of anything.
import { describe, expect, it } from 'vitest'
import { startApp } from '../src/engine/spring/app.js'

const POOLS = `@Configuration @EnableAsync @EnableScheduling class Conf {
  @Bean ThreadPoolTaskExecutor one() { return pool(false, 0); }
  @Bean ThreadPoolTaskExecutor two() { return pool(true, 0); }
  @Bean ThreadPoolTaskExecutor three() { return pool(true, 30); }
  @Bean ThreadPoolTaskExecutor four() { return pool(false, 30); }
  static ThreadPoolTaskExecutor pool(boolean waits, int seconds) {
    ThreadPoolTaskExecutor p = new ThreadPoolTaskExecutor();
    p.setCorePoolSize(1);
    p.setMaxPoolSize(1);
    p.setQueueCapacity(5);
    p.setWaitForTasksToCompleteOnShutdown(waits);
    p.setAwaitTerminationSeconds(seconds);
    return p;
  }
}
@Component class Jobs {
  private long began = 0;
  void say(String s) { System.out.println((System.currentTimeMillis() - began) / 100 + " " + s); }
  void begin() { began = System.currentTimeMillis(); }
  void work(String n) { say(n + " begins"); try { Thread.sleep(500); } catch (InterruptedException e) { say(n + " interrupted"); return; } say(n + " ends"); }
  @Async("one") public void one(int i) { work("job " + i); }
  @Async("two") public void two(int i) { work("job " + i); }
  @Async("three") public void three(int i) { work("job " + i); }
  @Async("four") public void four(int i) { work("job " + i); }
  @Scheduled(initialDelay = 300, fixedDelay = 100000) void timed() { work("timed"); }
  @PreDestroy void bye() { say("PreDestroy"); }
}
@RestController class Web {
  private final Jobs jobs;
  Web(Jobs jobs) { this.jobs = jobs; }
  @PostMapping("/{which}") void go(@PathVariable String which) {
    jobs.begin();
    for (int i = 1; i <= 3; i++) switch (which) { case "one" -> jobs.one(i); case "two" -> jobs.two(i); case "three" -> jobs.three(i); case "four" -> jobs.four(i); default -> {} }
  }
}`

/** What the log says from the moment the app is asked to stop, 200 ms after the work was handed over. */
function stopped(which, after = 200) {
  const app = startApp([{ name: 'App.java', code: POOLS }], {})
  app.request('POST', `/${which}`)
  app.forward(after)
  const before = app.logs.length
  app.stop()
  return app.logs.slice(before).map(l => l.text)
}

// Measured with a real Spring Boot 4.2.1: the same app, closed 0.2 s after three jobs of half a second were handed over.
describe('an app that stops', () => {
  it('finishes the job that has begun, and throws away the others', () => {
    expect(stopped('one')).toEqual(['5 job 1 ends', '5 job 2 begins', '5 job 2 interrupted', '5 PreDestroy'])
    expect(stopped('four')).toEqual(['5 job 1 ends', '5 job 2 begins', '5 job 2 interrupted', '5 PreDestroy'])
  })
  it('finishes all of them if the pool was told to wait, and for how long', () => {
    expect(stopped('three')).toEqual(['5 job 1 ends', '5 job 2 begins', '10 job 2 ends', '10 job 3 begins', '15 job 3 ends', '15 PreDestroy'])
  })
  it('doesn’t wait for a pool that has no patience', () => {
    expect(stopped('two')).toEqual(['2 PreDestroy'])
  })
  it('lets a timetable finish its round', () => {
    expect(stopped('nothing', 400)).toEqual(['8 timed ends', '8 PreDestroy'])
  })
})

describe('a pause in the middle of', () => {
  const run = (body, more = '') => {
    const app = startApp([{ name: 'App.java', code: `@Configuration @EnableAsync class Conf {}
class Door implements AutoCloseable { public void close() { System.out.println("closed"); } }
record Pair(int a, String b) {}
@Component class Worker {
  private int sum = 1;
  private long began;
  int slow(int n) { try { Thread.sleep(100); } catch (InterruptedException e) { return -1; } return n; }
  void say(Object o) { System.out.println((System.currentTimeMillis() - began) / 100 + ": " + o); }
  @Async public void go() { began = System.currentTimeMillis(); ${body} }
  void add(int n) { sum += n; }
  int sum() { return sum; }
}
@RestController class Web {
  private final Worker worker;
  Web(Worker worker) { this.worker = worker; }
  @PostMapping("/go") void go() { worker.go(); }
  @PostMapping("/add/{n}") void add(@PathVariable int n) { worker.add(n); }
  @GetMapping("/sum") int sum() { return worker.sum(); }
  ${more}
}` }], {})
    app.request('POST', '/go')
    return app
  }
  const says = body => { const app = run(body); app.forward(3000); return app.logs.map(l => l.text) }
  it('sums, comparisons and choices', () => {
    expect(says('int x = 1; x += slow(2) * slow(3); say(x); double d = 1.5; d *= slow(2); say(d);')).toEqual(['2: 7', '3: 3.0'])
    expect(says('say(slow(1) == 1 && slow(2) == 3 || slow(3) == 3); say(slow(1) == 2 && slow(2) == 2); say(slow(1) > 0 ? "yes" + slow(4) : "no" + slow(5));')).toEqual(['3: true', '4: false', '6: yes4'])
  })
  it('new objects, arrays, casts and switches', () => {
    expect(says('say(new Pair(slow(4), "q" + slow(5))); int[] many = { slow(1), slow(2) }; say(many[slow(1)]); say((long) slow(3)); say(-slow(2));')).toEqual(['2: Pair[a=4, b=q5]', '5: 2', '6: 3', '7: -2'])
    expect(says('String w = switch (slow(2)) { case 1 -> "one"; case 2 -> { int k = slow(20); yield "two" + k; } default -> "many"; }; say(w); switch (slow(3)) { case 1 -> slow(1); case 3 -> say("three " + slow(3)); default -> say("?"); }')).toEqual(['2: two20', '4: three 3'])
  })
  it('try with something to close, and what is thrown', () => {
    expect(says('try (Door door = new Door()) { slow(1); throw new IllegalStateException("no" + slow(2)); } catch (IllegalStateException e) { say(e.getMessage()); }')).toEqual(['closed', '2: no2'])
  })
  it('sum += …: whatever is added by somebody else meanwhile is lost, as in real Java', () => {
    const app = run('sum += slow(5);')
    app.forward(50)
    app.request('POST', '/add/100')
    expect(app.request('GET', '/sum').body).toBe(101)
    app.forward(100)
    expect(app.request('GET', '/sum').body).toBe(6)
  })
})
