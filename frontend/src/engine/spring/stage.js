// Work in the background: @Async, @Scheduled and the pools of threads behind them. A task runs until it has
// to wait. Then somebody else gets a turn, and it goes on when its time has come (see java/steps.js for how a
// method can stop in the middle, and world/world.js for the clock and the agenda). So a request can answer
// before its mail is sent, and a task doesn't see what another one hasn't saved yet.
import { JavaError } from '../java/parser.js'
import { JArray, Native, num, showType, Thrown } from '../java/values.js'
import { nextMoment, readCron } from './cron.js'
import { secondsOf } from './settings.js'

export const STAGE_TYPES = ['TaskExecutor', 'AsyncTaskExecutor', 'ThreadPoolTaskExecutor', 'SimpleAsyncTaskExecutor', 'TaskDecorator', 'CallerRunsPolicy', 'AbortPolicy', 'DiscardPolicy', 'DiscardOldestPolicy']
/** Types that learners implement, written in Java. */
export const STAGE_PRELUDE = {
  AsyncUncaughtExceptionHandler: 'interface AsyncUncaughtExceptionHandler {\n  void handleUncaughtException(Throwable ex, Method method, Object... params);\n}',
  AsyncConfigurer: 'interface AsyncConfigurer {\n  default Executor getAsyncExecutor() { return null; }\n  default AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() { return null; }\n}',
}
const UNITS = { NANOSECONDS: 1e-6, MICROSECONDS: 1e-3, MILLISECONDS: 1, SECONDS: 1000, MINUTES: 60_000, HOURS: 3_600_000, DAYS: 86_400_000 }
const MOST_ROUNDS = 60
const NO_END = 2147483647
const mark = (it, name) => it?.annotations?.find(a => a.name === name)

/**
 * @param name     what the world calls this app
 * @param fresh    runs something as a thread that nobody has signed in on
 * @param after    is called after each turn, and gets the exception if a task has failed
 */
export function createStage(rt, { world, name, db, settings, constant, setting, fresh, after = () => {} }) {
  const at = (ms, run) => world.at(rt.now() + Math.max(0, ms), () => { run(); after(null) }, name)
  const thread = title => rt.extraConstruct.Thread(null, title)
  const open = new Set() // all work that has begun and isn't over
  rt.later = at
  rt.waitUntil = world.waitUntil

  /** How work ends that nobody asked for: with a line in the log. */
  function failed(e, text) {
    rt.log('error', `${text}\n${rt.str(e.obj)}`, { line: e.line })
    after({ text: rt.str(e.obj), hint: e.obj.hint, line: e.line })
  }

  /**
   * Work in steps, on a thread. `steps` is a generator that says what it waits for: a number of milliseconds, or
   * { sign, limit } where sign(wake) calls back when it's there. `done` gets the exception and what came of it.
   */
  function perform(steps, worker, done) {
    const own = {}
    const job = {}
    let { line } = rt
    open.add(job)
    function turn(how) {
      const [began, before] = [rt.now(), rt.line]
      let step = null
      let error = null
      rt.line = line
      rt.began = began
      try { step = rt.onThread(worker, () => fresh(() => db.apart(own, how))) } catch (e) { if (!(e instanceof Thrown)) throw e; error = e }
      line = rt.line
      rt.line = before
      if (error || step.done) {
        const end = () => { open.delete(job); rt.onThread(worker, () => done(error, step?.value)) }
        job.going = null
        if (rt.now() > began) job.going = at(0, end); else end()
        return
      }
      const wants = step.value
      const go = late => turn(() => steps.next(late))
      if (typeof wants === 'number') { job.going = at(wants, () => go(false)); return }
      let there = false
      const wake = late => { if (there) return; there = true; world.drop(patience); job.going = at(0, () => go(late)) }
      const patience = wants.limit === undefined ? null : at(wants.limit, () => wake(true))
      wants.sign(() => wake(false))
    }
    /** What shutdownNow() does to a thread that sleeps. */
    job.interrupt = () => {
      if (!job.going) return
      world.drop(job.going)
      turn(() => { try { rt.raise('InterruptedException', 'sleep interrupted') } catch (e) { return steps.throw(e) } })
    }
    turn(() => steps.next())
    return job
  }
  /** Runs work in steps in one go, for somebody who stands there and waits for it. */
  function drive(steps) {
    for (let step = steps.next(); ; ) {
      if (step.done) return step.value
      const wants = step.value
      let late = false
      if (typeof wants === 'number') rt.sleep(wants)
      else { let there = false; wants.sign(() => { there = true }); late = !world.waitUntil(() => there, wants.limit); if (late && wants.limit === undefined) throw new JavaError('This waits for something that never comes', rt.line) }
      step = steps.next(late)
    }
  }
  rt.sleep = ms => { rt.turns?.pause(ms); rt.whileWaiting?.(ms); rt.pass(ms) }

  // ---- Pools ----
  const pool = more => new Native('ThreadPoolTaskExecutor', { prefix: null, core: 1, max: NO_END, room: NO_END, keep: 60, coreMayGo: false, workers: [], queue: [], count: 0, decorator: null, refuse: 'AbortPolicy', waits: false, patience: 0, closed: false, start: null, ...more })
  const make = more => { const p = pool(more); p.start = work => { const f = rt.futures.pending(); submit(p, { what: 'a task', steps: () => rt.steps.call(work), done: finish(f) }); return f }; return p }
  /** Completes a future with what a task gave back. An exception is wrapped, as it comes from another thread. */
  const finish = f => (e, value) => { rt.futures.settle(f, e ? { error: rt.futures.inside(e.obj) } : { value: value ?? null }) }
  const idle = p => p.workers.filter(w => !w.busy).sort((a, b) => a.free - b.free || a.n - b.n)
  function work(p, w, job) {
    w.busy = true
    const now = perform(job.steps(), w.thread, (e, value) => {
      w.job = null
      job.done(e, value)
      at(0, () => { const next = p.queue.shift(); if (next) work(p, w, next); else { w.busy = false; w.free = rt.now() } })
    })
    now.pool = p
    if (open.has(now)) w.job = now // it may be done already
  }
  const hire = (p, job) => { const n = ++p.count; const w = { n, thread: thread(`${p.prefix ?? 'ThreadPoolTaskExecutor-'}${n}`), busy: true, free: 0 }; p.workers.push(w); at(0, () => work(p, w, job)) }
  /** The rules of Java's own pool: first the core, then the queue, then more threads up to the most, and then no more. */
  function submit(p, job) {
    const now = rt.now()
    const { core, max, room } = p
    if (p.decorator) { const { steps } = job; const inner = Object.assign(() => drive(steps()), { steps }); const outer = rt.fn(p.decorator)(inner); job.steps = () => rt.steps.call(outer) }
    if (p.closed) return refuse(p, job, 'has been shut down')
    if (p.each) return p.limit && p.workers.length >= p.limit ? p.queue.push(job) : hireOnce(p, job)
    for (const w of idle(p)) if (now - w.free >= p.keep * 1000 && (p.coreMayGo || p.workers.length > core)) p.workers.splice(p.workers.indexOf(w), 1)
    if (p.workers.length < core) return hire(p, job)
    const waiting = idle(p).length
    if (room ? p.queue.length < room : p.queue.length < waiting) {
      p.queue.push(job)
      if (!p.workers.length) hire(p, p.queue.pop())
      else at(0, () => { for (const w of idle(p)) { const next = p.queue.shift(); if (!next) return; work(p, w, next) } })
      return undefined
    }
    if (p.workers.length < max) return hire(p, job)
    return refuse(p, job, 'in active state')
  }
  /** A new thread for each task, as SimpleAsyncTaskExecutor and virtual threads do it. */
  function hireOnce(p, job) {
    const w = { n: ++p.count, thread: Object.assign(thread(`${p.prefix}${p.count}`), { virtual: p.virtual }) }
    p.workers.push(w)
    at(0, () => { w.job = perform(job.steps(), w.thread, (e, value) => { p.workers.splice(p.workers.indexOf(w), 1); job.done(e, value); const next = p.queue.shift(); if (next) hireOnce(p, next) }) })
  }
  function refuse(p, job, why) {
    if (p.refuse === 'DiscardPolicy' && !p.closed) return
    if (p.refuse === 'DiscardOldestPolicy' && !p.closed) { p.queue.shift(); submit(p, job); return }
    if (p.refuse === 'CallerRunsPolicy' && !p.closed) { let value; let error = null; try { value = drive(job.steps()) } catch (e) { if (!(e instanceof Thrown)) throw e; error = e } job.done(error, value); return }
    rt.raise('TaskRejectedException', `ExecutorService ${why === 'in active state' ? why : 'in shutdown state'} did not accept task: ${job.what}`, why === 'in active state' ? `All ${p.max} threads are at work, and the queue with room for ${p.room} is full.` : 'The app is shutting down, so it takes no new work.')
  }
  const quiet = p => !p.queue.length && !p.workers.some(w => w.job || w.busy)
  function close(p) {
    if (p.closed) return
    p.closed = true
    if (p.waits) { if (p.patience) world.waitUntil(() => quiet(p), p.patience * 1000); return }
    p.queue = []
    for (const w of [...p.workers]) w.job?.interrupt()
  }
  const set = (key, read = num) => (p, v) => { p[key] = read(v) }
  const methods = {
    setCorePoolSize: set('core'), setMaxPoolSize: set('max'), setQueueCapacity: set('room'), setThreadNamePrefix: set('prefix', v => v), setKeepAliveSeconds: set('keep'), setAllowCoreThreadTimeOut: set('coreMayGo', v => v), setTaskDecorator: set('decorator', v => v),
    setWaitForTasksToCompleteOnShutdown: set('waits', v => v), setAwaitTerminationSeconds: set('patience'), setRejectedExecutionHandler: set('refuse', v => v.type), setConcurrencyLimit: set('limit'), setVirtualThreads: set('virtual', v => v),
    getCorePoolSize: p => p.core, getMaxPoolSize: p => p.max, getQueueCapacity: p => p.room, getPoolSize: p => p.workers.length, getActiveCount: p => p.workers.filter(w => w.job || w.busy).length, getQueueSize: p => p.queue.length, getThreadNamePrefix: p => p.prefix,
    initialize: () => undefined, afterPropertiesSet: () => undefined, shutdown: close, destroy: close,
    execute: (p, f) => submit(p, { what: 'a task', steps: () => rt.steps.call(f), done(e) { if (e) failed(e, `Exception in thread "${rt.thread().name}"`) } }),
    submit: (p, f) => { const out = rt.futures.pending('Future'); submit(p, { what: 'a task', steps: () => rt.steps.call(f), done: (e, value) => rt.futures.settle(out, e ? { error: e.obj } : { value: value ?? null }) }); return out },
    submitCompletable: (p, f) => p.start(f),
  }
  rt.extraConstruct.ThreadPoolTaskExecutor = () => make({})
  rt.extraConstruct.SimpleAsyncTaskExecutor = (prefix = 'SimpleAsyncTaskExecutor-') => make({ prefix, each: true })
  rt.extraMethods.ThreadPoolTaskExecutor = methods
  for (const n of ['CallerRunsPolicy', 'AbortPolicy', 'DiscardPolicy', 'DiscardOldestPolicy']) rt.extraConstruct[n] = () => new Native(n)
  Object.assign(rt.also, { ThreadPoolTaskExecutor: ['TaskExecutor', 'AsyncTaskExecutor', 'Executor', 'SimpleAsyncTaskExecutor'] })

  const virtual = settings.look('spring.threads.virtual.enabled') === 'true'
  const told = (key, otherwise) => { const v = settings.look(`spring.task.${key}`); return v === undefined ? otherwise : setting(v) }
  const count = (key, otherwise) => { const v = told(key); if (v === undefined) return otherwise; if (!/^\d+$/.test(v)) throw new JavaError(`Failed to bind 'spring.task.${key}': ${v} isn’t a whole number`, null); return Number(v) }
  /** What Spring Boot has ready if nobody brings a pool of their own. */
  let boot = null
  const bootPool = () => (boot ??= make(virtual ? { prefix: told('execution.thread-name-prefix', 'task-'), each: true, virtual: true, limit: count('execution.simple.concurrency-limit') } : {
    prefix: told('execution.thread-name-prefix', 'task-'), core: count('execution.pool.core-size', 8), max: count('execution.pool.max-size', NO_END), room: count('execution.pool.queue-capacity', NO_END), keep: secondsOf(told('execution.pool.keep-alive', '60s')), coreMayGo: told('execution.pool.allow-core-thread-timeout', 'true') === 'true',
    waits: told('execution.shutdown.await-termination') === 'true', patience: secondsOf(told('execution.shutdown.await-termination-period', '0s')),
  }))

  // ---- @Async ----
  let pools = () => []
  let configurer = () => null
  const isPool = p => p instanceof Native && (p.type === 'ThreadPoolTaskExecutor' || p.type === 'ExecutorService')
  const isPoolType = type => ['TaskExecutor', 'AsyncTaskExecutor', 'ThreadPoolTaskExecutor', 'SimpleAsyncTaskExecutor', 'Executor', 'ExecutorService'].includes(type)
  /** One of Java's own pools, made by Executors: Spring uses it just as well. */
  const asPool = p => (p.type === 'ExecutorService' ? (p.stage ??= make(p.most ? { prefix: `pool-${p.id}-thread-`, core: p.most, max: p.most, waits: true, patience: 86_400 } : { prefix: '', each: true, virtual: true, waits: true, patience: 86_400 })) : p)
  let single = null
  function poolOf(named) {
    const all = pools()
    if (named) {
      const found = all.find(p => p.name === named) ?? (['applicationTaskExecutor', 'taskExecutor'].includes(named) && !all.length ? { bean: bootPool } : null)
      if (!found) rt.raise('NoSuchBeanDefinitionException', `No bean named '${named}' available: No matching Executor bean found for qualifier '${named}' - neither qualifier match nor bean name match!`, all.length ? `These are there: ${all.map(p => p.name).join(', ')}.` : 'Give a @Configuration class a method with @Bean that makes a ThreadPoolTaskExecutor. Its name is what stands in @Async.')
      return asPool(found.bean())
    }
    const mine = configurer()
    const given = mine ? rt.invoke(mine, 'getAsyncExecutor', []) : null
    if (given) return asPool(given)
    if (!all.length) return bootPool()
    const one = all.length === 1 ? all[0] : all.find(p => p.name === 'taskExecutor')
    return one ? asPool(one.bean()) : (single ??= make({ prefix: 'SimpleAsyncTaskExecutor-', each: true }))
  }
  /** What a method gives back that says: my answer comes later. The thread waits for it. */
  function* unpacked(steps) {
    const out = yield* steps
    if (!(out instanceof Native && ['CompletableFuture', 'Future'].includes(out.type))) return out ?? null
    if (out.done === Infinity && out.waits) yield { sign: wake => out.waits.push(wake) }
    else if (out.done > rt.now()) yield out.done - rt.now()
    if (out.error) rt.throwObject(out.error.cls.name === 'CompletionException' && out.error.cause ? out.error.cause : out.error)
    return out.value
  }
  /** Hands a call over to a pool, and goes on at once. `steps` makes the work. */
  function away(a, obj, method, steps, args) {
    const { returns } = method
    const signature = `${method.mods.has('public') ? 'public ' : ''}${showType(returns)} ${obj.cls.name}.${method.name}(${method.params.map(p => showType(p.type)).join()})`
    const isVoid = returns.name === 'void'
    if (!isVoid && !['Future', 'CompletableFuture'].includes(returns.name)) rt.raise('IllegalArgumentException', `Invalid return type for async method (only Future and void supported): ${rt.isPrimitive(returns) ? returns.name : `class ${{ String: 'java.lang.String' }[returns.name] ?? returns.name}`}`, `Whoever calls ${method.name} goes on before there is a result. Give back a CompletableFuture<${showType(returns)}> instead, with CompletableFuture.completedFuture( … ).`)
    const pool = poolOf(constant(a.args.value))
    const future = isVoid ? undefined : rt.futures.pending(returns.name)
    submit(pool, {
      what: signature, steps: isVoid ? steps : () => unpacked(steps()),
      done(e, value) {
        if (future) { if (!e) rt.futures.settle(future, { value: value ?? null }); else rt.futures.settle(future, { error: future.type === 'Future' ? e.obj : rt.futures.inside(e.obj) }); return }
        if (!e) return
        const mine = configurer()
        const handler = mine ? rt.invoke(mine, 'getAsyncUncaughtExceptionHandler', []) : null
        if (!handler) { failed(e, `Unexpected exception occurred invoking async method: ${signature}`); return }
        rt.fn(handler)(e.obj, rt.asMethod(method), new JArray([...args]))
      },
    })
    return future
  }

  // ---- @Scheduled ----
  const tasks = []
  const waiting = [] // { task, at, n }
  const size = virtual ? NO_END : count('scheduling.pool.size', 1)
  const prefix = told('scheduling.thread-name-prefix', 'scheduling-')
  const lanes = []
  const plan = (task, when) => { waiting.push({ task, at: when }); world.at(Math.max(when, rt.now()), serve, name) }
  /** Whoever is due gets a thread, if one is free. Usually there's only one for all of them. */
  function serve() {
    for (;;) {
      const next = waiting.filter(w => w.at <= rt.now()).reduce((a, b) => (!a || b.at < a.at || (b.at === a.at && b.task.n < a.task.n) ? b : a), null)
      if (!next) return
      let lane = lanes.find(l => !l.busy)
      if (!lane && lanes.length < size) lanes.push(lane = { thread: Object.assign(thread(`${prefix}${lanes.length + 1}`), { virtual }), busy: false })
      if (!lane) return
      waiting.splice(waiting.indexOf(next), 1)
      const { task } = next
      lane.busy = true
      lane.job = perform(task.steps(), lane.thread, e => {
        lane.busy = false
        lane.job = null
        if (e) failed(e, `Unexpected error occurred in scheduled task ${task.name}`)
        const again = task.again(next.at)
        if (again !== null) plan(task, again)
        at(0, serve)
      })
      after(null)
    }
  }
  /** After a long break, only the last rounds of everything. Used by the window beside the editor, where hours may pass between two clicks. */
  function skipTo(now) {
    for (const w of waiting) {
      const { every = w.task.again(w.at) - w.at, table } = w.task
      const from = now - MOST_ROUNDS * every
      if (w.at < from) { w.at = table ? w.task.again(from) : from; world.at(Math.max(w.at, rt.now()), serve, name) }
    }
  }

  /** A number of milliseconds as it stands in the annotation: 5000, 5 * 1000, "5000" or "5s". */
  function amount(v, line, unit = 1) {
    const n = v?.t === 'literal' ? (typeof v.value === 'string' ? textOf(v.value, unit) : Number(v.value) * unit) : v?.t === 'double' ? Number(v.value) * unit : v?.t === 'binary' && v.op === '*' ? amount(v.left, line) * amount(v.right, line, unit) : NaN
    if (!Number.isFinite(n)) throw new JavaError('This isn’t a number of milliseconds', line, 'Write it as @Scheduled(fixedDelay = 5000).')
    return n
  }
  const textOf = (text, unit) => { const said = setting(text).trim(); return /^\d+$/.test(said) ? Number(said) * unit : Math.round((secondsOf(said) ?? NaN) * 1000) }

  /** Finds all methods with @Scheduled. `run(bean class, method)` gives the work in steps. */
  function findTasks(own, stepsOf, isOn) {
    const found = own.flatMap(cls => cls.methods.flatMap(method => method.annotations.filter(a => a.name === 'Scheduled').map(a => ({ cls, method, args: a.args, line: a.line ?? method.line }))))
    if (!found.length) return
    const all = found.map(({ cls, method, args, line }) => {
      const wrong = (why, hint) => { throw new JavaError(`Encountered invalid @Scheduled method '${method.name}': ${why}`, line, hint) }
      if (method.params.length) wrong('Only no-arg methods may be annotated with @Scheduled', 'Spring calls it, and has nothing to give it.')
      const unit = args.timeUnit ? UNITS[constant(args.timeUnit)] : 1
      const [first, delay, rate] = ['initialDelay', 'fixedDelay', 'fixedRate'].map(k => args[k] ?? args[`${k}String`])
      const cron = args.cron ? setting(constant(args.cron)).trim() : null
      if ([cron, delay, rate].filter(x => x !== null && x !== undefined).length !== 1 && !(first && !cron && !delay && !rate)) wrong('Exactly one of the \'cron\', \'fixedDelay\' or \'fixedRate\' attributes is required', 'Write @Scheduled(fixedDelay = 5000), in milliseconds, or @Scheduled(cron = "0 0 8 * * *").')
      if (cron !== null && first) wrong('\'initialDelay\' not supported for cron triggers')
      const task = { name: `${cls.name}.${method.name}`, line, steps: () => stepsOf(cls, method) }
      if (cron === '-') return null
      if (cron !== null) {
        const zone = args.zone && setting(constant(args.zone)) ? rt.extraStatics.ZoneId.of(setting(constant(args.zone))).text : Intl.DateTimeFormat().resolvedOptions().timeZone
        let table
        try { table = readCron(cron) } catch (e) { wrong(e.message, 'A timetable has six fields: second, minute, hour, day of the month, month and day of the week. "0 30 8 * * MON-FRI" is half past eight on weekdays.') }
        const next = from => { const then = nextMoment(table, from / 1000, zone); return then === null ? null : then * 1000 }
        return Object.assign(task, { kind: 0, table, first: () => next(rt.now()), again: due => next(Math.max(due, rt.now())) })
      }
      const start = first ? amount(first, line, unit) : 0
      if (!delay && !rate) return Object.assign(task, { kind: 3, first: () => rt.now() + start, again: () => null })
      const every = amount(delay ?? rate, line, unit)
      if (every < 0) wrong('Exactly one of the \'cron\', \'fixedDelay\' or \'fixedRate\' attributes is required')
      if (!every) throw new JavaError(`@Scheduled can’t call ${method.name} again and again without a pause`, line, 'Say how many milliseconds lie between two rounds, such as fixedDelay = 1000.')
      return Object.assign(task, { kind: rate ? 1 : 2, every, first: () => rt.now() + start, again: rate ? due => due + every : () => rt.now() + every })
    })
    if (!isOn) { rt.log('hint', '@Scheduled does nothing until a @Configuration class has @EnableScheduling.'); return }
    tasks.push(...all.filter(Boolean))
    tasks.sort((a, b) => a.kind - b.kind).forEach((t, n) => { t.n = n })
  }

  /**
   * The app stops. Whatever is being done may be finished, but not for ever, and nothing new begins by the timetable.
   * A pool with setWaitForTasksToCompleteOnShutdown(true) goes its own way: it only waits as long as it was told to.
   */
  function leave() {
    waiting.length = 0
    const busy = [...open].filter(job => !job.pool?.waits)
    world.waitUntil(() => !busy.some(job => open.has(job)), secondsOf(setting(settings.look('spring.lifecycle.timeout-per-shutdown-phase') ?? '30s')) * 1000)
    world.passTo(world.now)
    for (const l of lanes) l.job?.interrupt()
    if (boot) close(boot)
  }
  return {
    drive, away, bootPool, close: p => close(asPool(p)), isPool, isPoolType, findTasks, skipTo, leave,
    prepare: given => { ({ pools, configurer } = given) },
    begin: () => { for (const t of tasks) { const first = t.first(); if (first !== null) plan(t, first) } },
    get ticks() { return tasks.length > 0 },
    /** Whether a task is in the middle of its work, or waits for a thread. */
    get isBusy() { return open.size > 0 || Boolean(boot && !quiet(boot)) },
    end: () => world.drop(name),
  }
}
