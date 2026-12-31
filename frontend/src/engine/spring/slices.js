// What Spring puts around a test: an app of its own, whole or only a part of it, that several tests
// share. Fields are filled, somebody can be made up who asks, and the database forgets at the end.
import { JavaError } from '../java/parser.js'
import { called, Native, Thrown } from '../java/values.js'

export const SLICE_ANNOTATIONS = ['ActiveProfiles', 'SpringBootTest', 'WebMvcTest', 'DataJpaTest', 'AutoConfigureMockMvc', 'MockitoBean', 'MockitoSpyBean', 'Import', 'TestConfiguration', 'WithMockUser', 'WithAnonymousUser', 'TestPropertySource', 'DirtiesContext']
export const SLICE_TYPES = ['TestEntityManager']
const KINDS = { SpringBootTest: 'whole', WebMvcTest: 'web', DataJpaTest: 'data' }
const FULL = { MockMvc: 'org.springframework.test.web.servlet.MockMvc', TestEntityManager: 'org.springframework.boot.jpa.test.autoconfigure.TestEntityManager' }

const mark = (x, ...names) => x?.annotations?.find(a => names.includes(a.name)) ?? null
const listed = v => (v === undefined ? [] : v.t === 'array' ? v.items : [v])

/** `start` starts the learner's app again, with only what a slice needs. */
export function createContexts(rt, { constant, readSettings, junit, start }) {
  /** What the annotations of a test class ask for. Null if it doesn't need Spring. */
  function sliceOf(cls) {
    const family = rt.chain(cls).filter(c => !c.native)
    const find = (...names) => family.map(c => mark(c, ...names)).find(Boolean) ?? null
    const kind = find(...Object.keys(KINDS))
    if (!kind) return null
    const classes = (a, ...keys) => (a ? keys.flatMap(k => listed(a.args[k])) : []).map(v => v.name)
    const texts = a => listed(a?.args.properties).map(constant).join('\n')
    const profiles = find('ActiveProfiles')
    const active = listed(profiles?.args.value ?? profiles?.args.profiles).map(constant)
    const inside = c => [c, ...c.nested.filter(n => mark(n, 'Nested')).flatMap(inside)]
    const mocks = [...family, ...inside(cls).slice(1)].flatMap(c => c.fields).filter(f => mark(f, 'MockitoBean', 'MockitoSpyBean')).map(f => {
      const a = mark(f, 'MockitoBean', 'MockitoSpyBean')
      return { type: f.type.name, name: constant(a.args.value ?? a.args.name) ?? f.name, spy: a.name === 'MockitoSpyBean', line: f.line }
    })
    return {
      kind: KINDS[kind.name], mvc: kind.name === 'WebMvcTest' || Boolean(find('AutoConfigureMockMvc')), controllers: classes(kind, 'value', 'controllers'), mocks,
      imports: [...family.flatMap(c => classes(mark(c, 'Import'), 'value')), ...family.flatMap(c => c.nested.filter(n => mark(n, 'TestConfiguration')).map(n => n.name))],
      settings: { ...readSettings(`${texts(kind)}\n${texts(find('TestPropertySource'))}`), ...(active.length && { 'spring.profiles.active': active.join() }) }, typed: family.flatMap(c => classes(mark(c, 'EnableConfigurationProperties'), 'value')), forgets: kind.name === 'DataJpaTest' || Boolean(find('Transactional')), leaves: Boolean(find('DirtiesContext')),
    }
  }

  const contexts = new Map()
  const keyOf = ({ kind, mvc, controllers, mocks, imports, settings, typed }) => JSON.stringify([kind, mvc, controllers, mocks.map(m => [m.type, m.name, m.spy]), imports, settings, typed])
  /** Tests that ask for the same share one. */
  function contextFor(slice) {
    const key = keyOf(slice)
    if (!contexts.has(key)) try { contexts.set(key, { app: start(slice) }) } catch (e) {
      if (!(e instanceof JavaError || e instanceof Thrown)) throw e
      contexts.set(key, { broken: e, tried: false })
    }
    return contexts.get(key)
  }
  /** The app didn't start, so no test of the class can run. JUnit gives the reason once, and then only says that it won't try again. */
  function refuse(context, cls) {
    const { broken, tried } = context
    context.tried = true
    const why = broken instanceof JavaError ? [broken.message, broken.hint] : [rt.str(broken.obj), broken.obj.hint]
    rt.raise('IllegalStateException', tried ? `ApplicationContext failure threshold (1) exceeded: skipping repeated attempt to load context for [${called(cls)}]` : `Failed to load ApplicationContext for [${called(cls)}]`, `The reason is further down in the log: ${why.filter(Boolean).join('. ')}`)
  }

  function run(cls) {
    const slice = sliceOf(cls)
    if (!slice) return junit.runClass(cls)
    const context = contextFor(slice)
    if (context.broken) return junit.runClass(cls, { bench: { fill: () => refuse(context, cls), around: (_, m, test) => test() } })
    const { app } = context
    const results = app.junit.runClass(app.rt.classes.get(cls.name), { bench: benchOf(app, slice) })
    if (slice.leaves) { app.stop(); contexts.delete(keyOf(slice)) }
    return results
  }

  /** What stands around each test of a class. */
  function benchOf(app, slice) {
    const { rt, db, security } = app
    installEntities(rt, db.store)
    const missing = (f, cls, type = FULL[f.type.name] ?? f.type.name) => rt.raise('UnsatisfiedDependencyException', `Error creating bean with name '${called(cls)}': Unsatisfied dependency expressed through field '${f.name}': No qualifying bean of type '${type}' available: expected at least 1 bean which qualifies as autowire candidate. Dependency annotations: {@org.springframework.beans.factory.annotation.Autowired(required=true)}`, hintFor(f))
    const hintFor = f => (f.type.name === 'MockMvc' ? 'There is no MockMvc in here. Add @AutoConfigureMockMvc above the test class.' : slice.kind === 'data' ? 'A @DataJpaTest only starts the repositories.' : slice.kind === 'web' ? `A @WebMvcTest only starts controllers. Put a stand-in here: @MockitoBean private ${f.type.name} ${f.name};` : `Spring has no ${f.type.name}. Is there an annotation such as @Service above it?`)
    function valueFor(f, cls) {
      const { name } = f.type
      if (name === 'MockMvc') return slice.mvc ? app.mvc : missing(f, cls)
      if (name === 'TestEntityManager') return slice.kind === 'data' ? entities : missing(f, cls)
      try { return app.inject({ ...f, annotations: f.annotations.filter(a => !/^Mockito/.test(a.name)) }, called(cls), f.line) } catch (e) {
        if (!(e instanceof JavaError)) throw e
        return /has no bean of that type/.test(e.message) ? missing(f, cls) : rt.raise('UnsatisfiedDependencyException', `Error creating bean with name '${called(cls)}': Unsatisfied dependency expressed through field '${f.name}': ${e.message}`, e.hint)
      }
    }
    return {
      fill(self) {
        for (const c of [...rt.chain(self.cls)].reverse()) for (const f of c.native ? [] : c.fields) if (mark(f, 'Autowired', 'Value', 'MockitoBean', 'MockitoSpyBean')) self.f[f.name] = valueFor(f, self.cls)
      },
      around(cls, m, test) {
        const asked = [m, ...rt.chain(cls)].map(x => mark(x, 'WithMockUser', 'WithAnonymousUser')).find(Boolean)
        const forgets = slice.forgets || mark(m, 'Transactional')
        const inAll = () => (forgets ? db.transaction(() => { db.current.joins = true; try { return test() } finally { db.current.given = true } }, { undoes: () => true }) : test())
        try { return asked?.name === 'WithMockUser' ? security.as(madeUp(asked), inAll) : inAll() } finally { rt.mocks.clear(app.mocks()) }
      },
    }
    function madeUp({ args }) {
      const [roles, names] = [listed(args.roles).map(constant), listed(args.authorities).map(constant)]
      const odd = roles.find(r => r.startsWith('ROLE_'))
      if (odd) rt.raise('IllegalArgumentException', `roles cannot start with ROLE_ Got ${odd}`)
      return security.named(constant(args.username ?? args.value) ?? 'user', names.length ? names : (roles.length ? roles : ['USER']).map(r => `ROLE_${r}`))
    }
  }
  return { run }
}

/** The way to the database that a test for it gets on top of the repositories. */
const entities = new Native('TestEntityManager')
/** @param db the session, see session.js */
function installEntities(rt, db) {
  const save = v => { db.persist(v); return v }
  const flushed = v => { save(v); db.flush(); return v }
  rt.extraMethods.TestEntityManager = {
    persist: (_, v) => save(v), persistAndFlush: (_, v) => flushed(v), persistAndGetId: (_, v) => db.idOf(save(v)), persistFlushFind: (_, v) => { flushed(v); db.detach(v); return db.find(v.cls, db.idOf(v)) },
    find: (_, type, id) => db.find(type.cls, id), flush: () => db.flush(), clear: () => db.clear(), detach: (_, v) => db.detach(v), remove: (_, v) => db.remove(v), getId: (_, v) => db.idOf(v),
  }
}
