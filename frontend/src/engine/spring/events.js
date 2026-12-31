// Events inside one app: ApplicationEventPublisher, @EventListener and @TransactionalEventListener. A listener is
// called at once, on the same thread, unless it's @Async or waits for the end of a transaction.
import { JavaError } from '../java/parser.js'
import { JArray, JList, Native, showType } from '../java/values.js'
import { namesOf } from './spel.js'

const OWN = ['ContextRefreshedEvent', 'ApplicationStartedEvent', 'ApplicationReadyEvent', 'ContextClosedEvent']
export const EVENT_TYPES = ['ApplicationEventPublisher', 'TransactionPhase', ...OWN]
export const EVENT_PRELUDE = {
  ApplicationEvent: `abstract class ApplicationEvent {
  protected transient Object source;
  private final long timestamp = System.currentTimeMillis();
  public ApplicationEvent(Object source) {
    if (source == null) throw new IllegalArgumentException("null source");
    this.source = source;
  }
  public Object getSource() { return source; }
  public final long getTimestamp() { return timestamp; }
}`,
  ApplicationListener: 'interface ApplicationListener<E> {\n  void onApplicationEvent(E event);\n}',
}
const PHASES = ['BEFORE_COMMIT', 'AFTER_COMMIT', 'AFTER_ROLLBACK', 'AFTER_COMPLETION']
const mark = (it, name) => it?.annotations?.find(a => a.name === name)

export function installEvents(rt, { own, constant, get, isBean, placeOf, evaluate, db }) {
  rt.extraConstants.TransactionPhase = Object.fromEntries(PHASES.map((n, i) => [n, new Native('TransactionPhase', { name: n, rank: i, show: () => n })]))
  const signature = (cls, m) => `${m.mods.has('public') ? 'public ' : m.mods.has('private') ? 'private ' : m.mods.has('protected') ? 'protected ' : ''}${showType(m.returns)} ${cls.name}.${m.name}(${m.params.map(p => showType(p.type)).join()})`
  const listeners = []
  for (const cls of own.filter(isBean)) for (const method of cls.methods) {
    const late = mark(method, 'TransactionalEventListener')
    const a = late ?? mark(method, 'EventListener')
    if (!a) continue
    const line = a.line ?? method.line
    const given = a.args.classes ?? a.args.value
    const types = given ? (given.items ?? [given]).map(v => v.name) : method.params.map(p => p.type.name)
    if (method.params.length > 1) throw new JavaError(`Maximum one parameter is allowed for event listener method: ${signature(cls, method)}`, line, 'The event is the only thing that Spring has for it. What else it needs belongs in the constructor of its class.')
    if (!types.length) throw new JavaError(`Event parameter is mandatory for event listener method: ${signature(cls, method)}`, line, 'Say which event it waits for, as its parameter, or as @EventListener(Sold.class).')
    const tx = late && (mark(method, 'Transactional') ?? mark(cls, 'Transactional'))
    if (tx && !['REQUIRES_NEW', 'NOT_SUPPORTED'].includes(constant(tx.args.propagation))) throw new JavaError(`@TransactionalEventListener method must not be annotated with @Transactional unless when declared as REQUIRES_NEW or NOT_SUPPORTED: ${signature(cls, method)}`, line, 'When it runs, the transaction is over. For a new one, write @Transactional(propagation = Propagation.REQUIRES_NEW).')
    const condition = constant(a.args.condition)
    listeners.push({ cls, method, types, place: placeOf(method), line, condition, late: late && { phase: constant(late.args.phase) ?? 'AFTER_COMMIT', anyway: constant(late.args.fallbackExecution) === true } })
  }
  for (const cls of own.filter(c => isBean(c) && rt.isA(c, 'ApplicationListener'))) for (const method of rt.findMethods(cls, 'onApplicationEvent').filter(m => m.body)) listeners.push({ cls, method, types: [method.params[0].type.name], place: placeOf(cls), line: method.line, late: null })
  const inOrder = listeners.map((l, i) => [l, i]).sort(([a, i], [b, j]) => (a.place === b.place ? i - j : a.place - b.place)).map(([l]) => l)

  let ready = false
  const early = new Set()
  const typed = name => ({ name, args: [], dims: 0 })
  const isOwn = e => e instanceof Native && OWN.includes(e.type)
  const wants = (l, event) => l.types.some(t => (isOwn(event) ? t === event.type || t === 'ApplicationEvent' : rt.fits(event, typed(t))))
  function passes(l, event) {
    if (!l.condition) return true
    const { method } = l
    // Behind #root.event stands Spring's own wrapper, if the event is a plain object. The event is its payload.
    const whole = event?.cls && rt.isA(event.cls, 'ApplicationEvent') ? event : new Native('org.springframework.context.PayloadApplicationEvent', { parts: { payload: event } })
    return evaluate(l.condition, { given: namesOf(method, [event]), root: new Native('EventExpressionRootObject', { parts: { event: whole, args: new JArray([event]) } }) }) === true
  }
  function call(l, event) {
    const out = rt.passThrough(get(l.cls), l.method, l.method.params.length ? [event] : [])
    if (out === undefined || out === null || l.method.returns.name === 'void') return
    for (const next of out instanceof JList || out instanceof JArray ? out.items : [out]) if (next !== null) { if (next.type === 'CompletableFuture') rt.futures.from([next], () => { if (!next.error && next.value !== null) publish(next.value); return next }); else publish(next) }
  }
  let told = false
  function publish(event) {
    if (event === null) rt.raise('IllegalArgumentException', 'Payload must not be null')
    if (!ready) { if (!early.has(rt.line)) { early.add(rt.line); if (listeners.some(l => wants(l, event))) rt.log('hint', `Nobody hears ${rt.str(event)} yet: while Spring is still making its beans, no @EventListener is ready. Publish it later, for example when an ApplicationReadyEvent comes.`) } return }
    for (const l of inOrder) {
      if (!wants(l, event) || !passes(l, event)) continue
      const { late } = l
      if (!late) { call(l, event); continue }
      if (db.inside && !db.current.isOver) { db.current.later.push({ phase: late.phase, place: l.place, name: `${l.cls.name}.${l.method.name}`, run: () => call(l, event) }); continue }
      if (late.anyway) { call(l, event); continue }
      if (!told) { told = true; rt.log('hint', `${l.cls.name}.${l.method.name} waits for the end of a transaction, but there is none here, so it isn’t called. Put @Transactional on the method that publishes the event.`) }
    }
  }
  rt.extraMethods.ApplicationEventPublisher = { publishEvent: (_, event) => { publish(event) } }
  return {
    publisher: new Native('ApplicationEventPublisher'), publish,
    /** From now on, somebody listens. */
    begin: () => { ready = true },
    tell: type => publish(new Native(type, { show: () => type })),
  }
}
