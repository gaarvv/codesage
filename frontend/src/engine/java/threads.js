// Threads, pools and futures, without threads. Whatever is started runs to its end at
// once, but on its own time: the clock is turned back afterwards, and only whoever
// waits for the result moves on to when it was ready. So three tasks of 300 ms take
// 300 ms together, as they do in real life. What two of them can break when they use
// the same thing is for turns.js to find.
import { JavaError } from './parser.js'
import { msOf } from './steps.js'
import { JList, Native, num, Thrown } from './values.js'

export const THREAD_TYPES = ['Thread', 'ThreadBuilder', 'ExecutorService', 'Executor', 'Future', 'CompletableFuture', 'CountDownLatch', 'TimeUnit', 'ThreadLocal']
const UNITS = { NANOSECONDS: 1e-6, MICROSECONDS: 1e-3, MILLISECONDS: 1, SECONDS: 1000, MINUTES: 60_000, HOURS: 3_600_000, DAYS: 86_400_000 }
const DEEP = 40 // Tasks that start tasks that start tasks.

export function installThreads(rt) {
  const { raise, library } = rt
  const call = (f, ...a) => rt.fn(f)(...a)
  const main = new Native('Thread', { name: 'http-nio-8080-exec-1', done: Infinity })
  let current = main
  rt.thread = () => current
  let count = 0
  let deep = 0

  /** Runs it from `start` on, and gives back when it was done and what came of it. */
  function away(work, start, thread) {
    if (deep >= DEEP) throw new JavaError('Tasks start tasks without end here', rt.line)
    const [now, before] = [rt.now(), current]
    const out = { done: start, value: null, error: null }
    rt.setTime(start)
    current = thread
    deep++
    try { out.value = work() ?? null } catch (e) { if (!(e instanceof Thrown)) throw e; out.error = e.obj; out.line = e.line } finally {
      out.done = rt.now()
      rt.setTime(now)
      current = before
      deep--
    }
    return out
  }
  /** This work is on a time of its own, which says nothing about the time of the others. */
  rt.isApart = () => deep > 0
  rt.away = away
  rt.onThread = (thread, work) => { const before = current; current = thread; try { return work() } finally { current = before } }
  const waitFor = at => { if (at === Infinity) throw new JavaError('This waits for something that never comes', rt.line); if (at > rt.now()) rt.pass(at - rt.now()) }
  const wrapped = (name, cause) => rt.throwObject(rt.makeException(name, rt.str(cause), { cause }))
  const ms = (n, unit) => num(n) * UNITS[unit?.name ?? 'MILLISECONDS']

  // ---- Threads ----
  const thread = (more = {}) => new Native('Thread', { name: '', virtual: false, daemon: false, done: null, ...more })
  function start(t) {
    if (t.done !== null) raise('IllegalThreadStateException')
    const out = away(() => (t.work ? call(t.work) : undefined), rt.now(), t)
    t.done = out.done
    if (out.error) rt.log('error', `Exception in thread "${t.name}" ${rt.str(out.error)}`)
    return t
  }
  const builder = virtual => new Native('ThreadBuilder', { virtual, title: null })
  const built = (b, work) => thread({ work, virtual: b.virtual, name: b.title ?? (b.virtual ? '' : `Thread-${count++}`), daemon: b.virtual })
  rt.extraConstruct.Thread = (work = null, name = null) => (typeof work === 'string' ? thread({ name: work }) : thread({ work, name: name ?? `Thread-${count++}` }))
  rt.extraStatics.Thread = {
    ...library.statics.Thread, sleep: ms => library.statics.Thread.sleep(msOf(ms)), currentThread: () => current, ofVirtual: () => builder(true), ofPlatform: () => builder(false),
    startVirtualThread: work => start(thread({ work, virtual: true, daemon: true })), onSpinWait: () => undefined, yield: () => undefined,
  }
  rt.extraMethods.ThreadBuilder = {
    name: (b, title, from) => { b.title = from === undefined ? title : title + from; return b }, daemon: b => b,
    start: (b, work) => start(built(b, work)), unstarted: built,
  }
  rt.extraMethods.Thread = {
    start: t => { start(t) }, run: t => { if (t.work) call(t.work) },
    join: (t, limit) => { if (t.done !== null) waitFor(limit === undefined ? t.done : Math.min(t.done, rt.now() + num(limit))) },
    getName: t => t.name, setName: (t, name) => { t.name = name }, isVirtual: t => t.virtual ?? false, isDaemon: t => t.daemon ?? false, setDaemon: (t, on) => { t.daemon = on },
    isAlive: t => t.done !== null && t.done > rt.now(), interrupt: () => undefined, isInterrupted: () => false, threadId: t => (t.id ??= ++count + 20),
  }
  rt.extraConstruct.ThreadLocal = () => new Native('ThreadLocal', { values: new Map(), first: null })
  rt.extraStatics.ThreadLocal = { withInitial: first => new Native('ThreadLocal', { values: new Map(), first }) }
  rt.extraMethods.ThreadLocal = {
    get: l => { if (!l.values.has(current)) l.values.set(current, l.first ? call(l.first) : null); return l.values.get(current) },
    set: (l, v) => { l.values.set(current, v) }, remove: l => { l.values.delete(current) },
  }

  // ---- Futures ----
  const future = (out, more = {}) => new Native('Future', { ...out, ...more })
  function get(f, limit, unit) {
    if (limit !== undefined && f.done > rt.now() + ms(limit, unit)) { rt.pass(ms(limit, unit)); raise('TimeoutException', null) }
    waitFor(f.done)
    if (f.cancelled) raise('CancellationException')
    if (f.error) wrapped('ExecutionException', f.error)
    return f.value
  }
  const isDone = f => f.done <= rt.now()
  const plain = {
    get, isDone, isCancelled: f => Boolean(f.cancelled), cancel: f => { if (isDone(f)) return false; Object.assign(f, { cancelled: true, done: rt.now() }); return true },
    resultNow: f => (isDone(f) && !f.error ? f.value : raise('IllegalStateException', isDone(f) ? 'Task completed with exception' : 'Task has not completed')),
  }
  rt.extraMethods.Future = plain

  // ---- Pools ----
  /** `most` threads. Whoever comes later waits until one of them is free. */
  const pool = (most, naming) => new Native('ExecutorService', { most, lanes: [], closed: false, last: 0, naming, id: most ? ++pools : 0 })
  let pools = 0
  function submit(p, work, isCall = true) {
    if (p.pool) return p.pool.atOnce(() => { const v = call(work); return isCall ? v : null }) // Spring’s own, see spring/stage.js
    if (p.closed) raise('RejectedExecutionException', 'Task rejected, the executor has been shut down')
    let lane = p.lanes.findIndex(at => at <= rt.now())
    if (lane < 0 && (!p.most || p.lanes.length < p.most)) lane = p.lanes.push(0) - 1
    if (lane < 0) lane = p.lanes.indexOf(Math.min(...p.lanes))
    const worker = thread({ virtual: !p.most, name: p.most ? `pool-${p.id}-thread-${lane + 1}` : '', done: Infinity })
    const out = away(() => { const v = call(work); return isCall ? v : null }, Math.max(rt.now(), p.lanes[lane]), worker)
    p.lanes[lane] = out.done
    p.last = Math.max(p.last, out.done)
    return out
  }
  const shut = p => { p.closed = true }
  rt.extraStatics.Executors = {
    newFixedThreadPool: n => (num(n) > 0 ? pool(num(n)) : raise('IllegalArgumentException')), newSingleThreadExecutor: () => pool(1), newCachedThreadPool: () => pool(10_000), newVirtualThreadPerTaskExecutor: () => pool(0),
  }
  rt.extraMethods.ExecutorService = {
    submit: (p, work, value) => { const out = submit(p, work); return future(value === undefined ? out : { ...out, value }) },
    execute: (p, work) => { const out = submit(p, work, false); if (out.error) rt.log('error', `Exception in thread "${p.most ? `pool-${p.id}-thread-1` : ''}" ${rt.str(out.error)}`) },
    invokeAll: (p, all) => { const made = library.itemsOf(all).map(work => future(submit(p, work))); waitFor(Math.max(rt.now(), ...made.map(f => f.done))); return new JList(made, false, 'ArrayList') },
    shutdown: shut, shutdownNow: p => { shut(p); return new JList([], false, 'ArrayList') }, isShutdown: p => p.closed, isTerminated: p => p.closed && p.last <= rt.now(),
    awaitTermination: (p, n, unit) => { const until = rt.now() + ms(n, unit); waitFor(Math.min(until, Math.max(p.last, rt.now()))); return p.last <= until },
    close: p => { shut(p); waitFor(Math.max(p.last, rt.now())) },
  }

  // ---- Futures that go on by themselves ----
  const next = out => new Native('CompletableFuture', out)
  const ran = (work, by) => next(by ? submit(by, work) : away(() => call(work), rt.now(), thread({ name: 'ForkJoinPool.commonPool-worker-1', daemon: true, done: Infinity })))
  /** In a chain, the first exception is wrapped once, and then handed on as it is. */
  const inside = e => (e.cls.name === 'CompletionException' ? e : rt.makeException('CompletionException', rt.str(e), { cause: e }))
  const then = (f, work) => next(f.error ? { ...f, error: inside(f.error) } : away(() => work(f.value), f.done, current))
  const either = (f, work) => next(away(() => work(f.error ? null : f.value, f.error ? f.error : null), f.done, current))
  const join = f => { waitFor(f.done); if (f.error) rt.throwObject(inside(f.error)); return f.value }
  const unwrap = f => (f.error?.cls.name === 'CompletionException' && f.error.cause ? { ...f, error: f.error.cause } : f)
  const also = (f, other, work) => (f.error || other.error ? next({ done: Math.max(f.done, other.done), value: null, error: inside(f.error ?? other.error) }) : next(away(() => work(f.value, other.value), Math.max(f.done, other.done), current)))
  rt.extraConstruct.CompletableFuture = () => next({ done: Infinity, value: null, error: null })
  rt.extraStatics.CompletableFuture = {
    supplyAsync: ran, runAsync: (work, by) => { const f = ran(work, by); f.value = null; return f }, completedFuture: value => next({ done: rt.now(), value, error: null }), failedFuture: error => next({ done: rt.now(), value: null, error }),
    allOf: (...all) => { const list = all.flatMap(f => f.items ?? [f]); const bad = list.find(f => f.error); return next({ done: Math.max(rt.now(), ...list.map(f => f.done)), value: null, error: bad ? inside(bad.error) : null }) },
    anyOf: (...all) => { const list = all.flatMap(f => f.items ?? [f]); return next({ ...list.reduce((a, b) => (b.done < a.done ? b : a)) }) },
  }
  const settle = (f, more) => { if (isDone(f)) return false; Object.assign(f, { done: rt.now() }, more); return true }
  rt.extraMethods.CompletableFuture = {
    ...plain, get: (f, n, unit) => { try { return get(f, n, unit) } catch (e) { if (e instanceof Thrown && e.obj.cls.name === 'ExecutionException') wrapped('ExecutionException', unwrap(f).error); throw e } },
    join, getNow: (f, other) => (isDone(f) ? join(f) : other), isCompletedExceptionally: f => isDone(f) && Boolean(f.error),
    copy: f => next({ ...f }), complete: (f, value) => settle(f, { value }), completeExceptionally: (f, error) => settle(f, { error }),
    thenApply: (f, g) => then(f, v => call(g, v)), thenApplyAsync: (f, g) => then(f, v => call(g, v)), thenAccept: (f, g) => then(f, v => { call(g, v) }), thenRun: (f, g) => then(f, () => { call(g) }),
    thenCompose: (f, g) => { const first = then(f, v => call(g, v)); return first.error ? first : next({ ...first.value, done: Math.max(first.done, first.value.done) }) },
    thenCombine: (f, other, g) => also(f, other, (a, b) => call(g, a, b)),
    exceptionally: (f, g) => (f.error ? next(away(() => call(g, f.error), f.done, current)) : f), handle: (f, g) => either(f, (v, e) => call(g, v, e)),
    whenComplete: (f, g) => { const out = either(f, (v, e) => { call(g, v, e) }); return next({ ...f, done: out.done, error: f.error ?? out.error }) },
    orTimeout: (f, n, unit) => { const until = rt.now() + ms(n, unit); if (f.done <= until) return f; return next({ done: until, value: null, error: rt.makeException('TimeoutException') }) },
    completeOnTimeout: (f, value, n, unit) => { const until = rt.now() + ms(n, unit); return f.done <= until ? f : next({ done: until, value, error: null }) },
  }

  // ---- Small helpers ----
  const unit = name => new Native('TimeUnit', { name, show: () => name })
  rt.extraConstants.TimeUnit = Object.fromEntries(Object.keys(UNITS).map(name => [name, unit(name)]))
  const into = to => (u, n) => Math.trunc((num(n) * UNITS[u.name]) / UNITS[to])
  rt.extraMethods.TimeUnit = { toMillis: into('MILLISECONDS'), toSeconds: into('SECONDS'), toMinutes: into('MINUTES'), toNanos: into('NANOSECONDS'), sleep: (u, n) => library.statics.Thread.sleep(ms(n, u)), name: u => u.name }
  rt.extraConstruct.CountDownLatch = n => new Native('CountDownLatch', { left: num(n), at: rt.now() })
  rt.extraMethods.CountDownLatch = {
    countDown: l => { if (l.left > 0) { l.left--; l.at = Math.max(l.at, rt.now()) } }, getCount: l => l.left,
    await: (l, n, unit) => {
      const until = n === undefined ? Infinity : rt.now() + ms(n, unit)
      const ready = l.left ? Infinity : l.at
      waitFor(Math.max(rt.now(), Math.min(ready, until)))
      return n === undefined ? undefined : ready <= until
    },
  }
}
